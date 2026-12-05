import { randomBytes } from 'node:crypto';
import { allowedBrowserUrl } from '../extension/lib/browser-sites.js';

const MAX_PENDING = 20;
const MAX_PROFILES_PER_JOB = 8;
const nonce = () => randomBytes(16).toString('hex');

// Transient by design. After a bridge restart Reader's usual interrupted-link recovery fetches the link.
export function createBrowserJobs({ sites, now, log = () => {}, available = () => {},
  freshnessMs = 180_000, deadlineMs = 90_000 }) {
  const jobs = new Map();
  let lastPoll = -Infinity;

  function finish(job, page = null) {
    if (jobs.get(job.id) !== job) return false;
    jobs.delete(job.id);
    clearTimeout(job.timer);
    const { queuedAt, claimedAt, pageAt, wake = 'unknown' } = job;
    const queuedToClaimed = claimedAt === undefined ? '-' : claimedAt - queuedAt;
    const claimedToPage = pageAt === undefined ? '-' : pageAt - claimedAt;
    log(`browser timing id=${job.recordId} queued_to_claimed_ms=${queuedToClaimed} claimed_to_page_ms=${claimedToPage} wake=${wake}`);
    job.resolve(page);
    return true;
  }

  function live(job) {
    if (!job) return false;
    if (!allowedBrowserUrl(job.url, sites())) {
      finish(job);
      return false;
    }
    if (job.deadline <= now()) {
      finish(job, job.teaser);
      return false;
    }
    return true;
  }

  function canClaim(job, profileId) {
    return live(job) && !job.claim && job.attempted.size < MAX_PROFILES_PER_JOB && !job.attempted.has(profileId);
  }

  return {
    eligible: url => now() - lastPoll < freshnessMs && jobs.size < MAX_PENDING && allowedBrowserUrl(url, sites()),
    enqueue(record) {
      const id = nonce();
      const queuedAt = now();
      const job = { id, recordId: record.id, url: record.url, queuedAt, deadline: queuedAt + deadlineMs, attempted: new Set() };
      const result = new Promise(resolve => { job.resolve = resolve; });
      job.timer = setTimeout(() => finish(job, job.teaser), deadlineMs);
      job.timer.unref?.();
      jobs.set(id, job);
      available();
      return result;
    },
    hasAvailable: () => [...jobs.values()].some(job => !job.claim && job.deadline > now() &&
      job.attempted.size < MAX_PROFILES_PER_JOB && allowedBrowserUrl(job.url, sites())),
    pending: recordId => [...jobs.values()].some(job => job.recordId === recordId),
    poll(profileId) {
      lastPoll = now();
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
      return { id, claim: job.claim, url: job.url, remainingMs: job.deadline - job.claimedAt };
    },
    retry(job, teaser) {
      if (teaser && (!job.teaser || teaser.length > job.teaser.length)) job.teaser = teaser;
      job.claim = null;
      if (job.attempted.size < MAX_PROFILES_PER_JOB) available();
    },
    claimed(id, claim) {
      const job = jobs.get(id);
      return live(job) && typeof claim === 'string' && job.claim === claim ? job : null;
    },
    finish,
    prune() { for (const job of jobs.values()) live(job); },
    reset() {
      lastPoll = -Infinity;
      for (const job of jobs.values()) finish(job);
    },
  };
}
