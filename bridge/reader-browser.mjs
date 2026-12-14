import { randomBytes } from 'node:crypto';
import { allowedBrowserUrl } from '../extension/lib/browser-sites.js';

const MAX_PENDING = 20;
const MAX_PROFILES_PER_JOB = 8;
const MAX_GRANT_PROFILES = 16;
const nonce = () => randomBytes(16).toString('hex');

// Transient by design. After a bridge restart Reader's usual interrupted-link recovery fetches the link.
// returned(how) (2026-12-05): a profile checked in after an absence (see checkIn); the Reader then retries the
// previews it saved while Chrome was away (bridge/reader.mjs chromeReturned).
export function createBrowserJobs({ sites, now, log = () => {}, available = () => {}, returned = () => {},
  freshnessMs = 180_000, deadlineMs = 90_000 }) {
  const jobs = new Map();
  const profileGrants = new Map();
  let lastPoll = -Infinity;

  function finish(job, page = null) {
    if (jobs.get(job.id) !== job) return false;
    jobs.delete(job.id);
    clearTimeout(job.timer);
    const { queuedAt, claimedAt, pageAt, wake = 'unknown' } = job;
    const queuedToClaimed = claimedAt === undefined ? '-' : claimedAt - queuedAt;
    const claimedToPage = pageAt === undefined ? '-' : pageAt - claimedAt;
    log(`browser timing id=${job.recordId} queued_to_claimed_ms=${queuedToClaimed} claimed_to_page_ms=${claimedToPage} wake=${wake}${job.tag ? ` retry=${job.tag}` : ''}`);
    // claimed: whether any profile took the job. None did: Chrome closed after its last check-in, or no profile has
    // the site's grant. The Reader then counts the fetch as made while Chrome was away (2026-12-05).
    job.resolve({ page, claimed: job.attempted.size > 0, ...(job.failure && { failure: job.failure }) });
    return true;
  }

  function live(job) {
    if (!job) return false;
    if (!allowedBrowserUrl(job.url, sites())) {
      finish(job);
      return false;
    }
    if (job.deadline <= now()) {
      finish(job, job.teaser ?? job.listingFallback);
      return false;
    }
    return true;
  }

  function canClaim(job, profileId) {
    return live(job) && !job.claim && job.attempted.size < MAX_PROFILES_PER_JOB && !job.attempted.has(profileId) &&
      (!job.listingRetry || hasGrant(job.url, profileGrants.get(profileId)));
  }

  const hasGrant = (url, report) => !!report && now() - report.at < freshnessMs && allowedBrowserUrl(url, report.granted);
  const fresh = () => now() - lastPoll < freshnessMs;

  // A profile checked in: a poll, or (2026-12-05) its wake socket authenticated (bridge/reader-browser-wake.mjs). The
  // extension (1.0.7 and later) polls right after it authenticates, so both mean a running Chrome. A check-in with
  // none in the freshnessMs before it ends an absence: Chrome was closed (it exits with its last window), the PC
  // slept, or the bridge restarted (lastPoll starts at -Infinity). Polls come every 30 s (the extension's alarm) while
  // Chrome runs, well inside the 180 s freshness, so an open Chrome never 'returns' twice.
  function checkIn(how) {
    const back = !fresh();
    lastPoll = now();
    if (back) returned(how);
  }

  return {
    eligible: url => fresh() && jobs.size < MAX_PENDING && allowedBrowserUrl(url, sites()),
    reportGrants(profileId, granted) {
      profileGrants.delete(profileId);
      profileGrants.set(profileId, { at: now(), granted });
      if (profileGrants.size > MAX_GRANT_PROFILES) profileGrants.delete(profileGrants.keys().next().value);
    },
    granted: url => [...profileGrants.values()].some(report => hasGrant(url, report)),
    fresh,
    checkIn,
    // tag (2026-12-05): why the Reader asked Chrome again ('returned', 'refetch', 'shared-again'), added to the job's
    // log lines as retry=<tag>. Resolves { page, claimed } (see finish).
    // rule / site (2026-12-07, page-scroll-2): optional News front-page link rule for the articles= log count.
    enqueue(record, { tag, links, rule, site, reddit } = {}) {
      const id = nonce();
      const queuedAt = now();
      const job = { id, recordId: record.id, url: record.url, queuedAt, deadline: queuedAt + deadlineMs, attempted: new Set(),
        ...(tag && { tag }), ...(links && { links: true }), ...(reddit && { reddit }),
        ...(typeof rule === 'string' && rule ? { rule } : {}),
        ...(typeof site === 'string' && site ? { site } : {}) };
      const result = new Promise(resolve => { job.resolve = resolve; });
      job.timer = setTimeout(() => finish(job, job.teaser ?? job.listingFallback), deadlineMs);
      job.timer.unref?.();
      jobs.set(id, job);
      available();
      return result;
    },
    hasAvailable: () => [...jobs.values()].some(job => !job.claim && job.deadline > now() &&
      job.attempted.size < MAX_PROFILES_PER_JOB && allowedBrowserUrl(job.url, sites())),
    pending: recordId => [...jobs.values()].some(job => job.recordId === recordId),
    poll(profileId) {
      checkIn('poll');
      return [...jobs.values()].filter(job => canClaim(job, profileId))
        .map(({ id, url }) => ({ id, host: new URL(url).hostname }));
    },
    claim(id, profileId, wake) {
      const job = jobs.get(id);
      if (!canClaim(job, profileId)) return null;
      job.attempted.add(profileId);
      job.claim = nonce();
      // The claiming profile's anonymous tag for the log (2026-12-05): the first 6 of the 32 random hex characters the
      // extension generated for that Chrome profile. Enough to tell a few profiles apart; it names no person or site.
      job.profile = profileId.slice(0, 6);
      job.claimedAt = now();
      job.pageAt = undefined;
      job.wake = wake === 'push' || wake === 'alarm' ? wake : undefined;
      // links (2026-12-07, extension 1.0.10): a News front page / Chrome-fetched feed. The extension scrolls
      // lazy lists and copies without waiting for readyState 'complete'. Older extensions ignore the flag.
      return { id, claim: job.claim, url: job.url, remainingMs: job.deadline - job.claimedAt,
        ...(job.links && { links: true }), ...(job.reddit && { reddit: job.reddit }) };
    },
    retry(job, teaser) {
      if (teaser && (!job.teaser || teaser.length > job.teaser.length)) job.teaser = teaser;
      job.claim = null;
      if (job.attempted.size < MAX_PROFILES_PER_JOB) available();
    },
    retryListing(job, page) {
      // A Reddit denial can depend on this profile. Keep the capture for the feed error if no other profile succeeds.
      if (job.attempted.size >= MAX_PROFILES_PER_JOB || ![...profileGrants].some(([profile, report]) =>
        !job.attempted.has(profile) && hasGrant(job.url, report))) return false;
      job.listingFallback = page ?? job.listingFallback;
      job.listingRetry = true;
      job.claim = null;
      available();
      return true;
    },
    claimed(id, claim) {
      const job = jobs.get(id);
      return live(job) && typeof claim === 'string' && job.claim === claim ? job : null;
    },
    finish,
    prune() { for (const job of jobs.values()) live(job); },
    reset() {
      lastPoll = -Infinity;
      profileGrants.clear();
      for (const job of jobs.values()) finish(job);
    },
  };
}
