import { allowedBrowserUrl, browserSites, isBrowserProfileId, sitePattern } from './browser-sites.js';
import { copyPage, MAX_PAGE_HTML_BYTES, PAGE_DROP } from './send-core.js';
import { bridgePost, hasAccess, readSetup } from './extension-store.js';
import { BROWSER_ROUTE, wireBrowserWake } from './browser-wake.js';

export { BROWSER_ROUTE };
export const BROWSER_ALARM = 'hud-desk-browser-jobs';
export const BROWSER_FAILURE_STORE = 'hudDeskLastBrowserFailure';
const CAPTURE_MS = 23_000;
const PROFILE_STORE = 'hudDeskBrowserProfile';
const SETTLE_MS = 1200;
const RETRY_MS = 250;
const MAX_JOBS_PER_DRAIN = 20;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// These session rules apply only to the fetch tab.
// Open about:blank first so the rules are already installed when the article or any redirect loads.
function navigationRules(tabId, sites, rules) {
  const condition = { tabIds: [tabId], resourceTypes: ['main_frame'] };
  // Tab IDs can be too large to derive rule IDs from them. Allocate three small unused IDs.
  const used = new Set(rules.map(rule => rule.id));
  let block = 1;
  while (used.has(block)) block++;
  let allow = block + 1;
  while (used.has(allow)) allow++;
  let assets = allow + 1;
  while (used.has(assets)) assets++;
  return [
    { id: block, priority: 1, action: { type: 'block' }, condition },
    { id: allow, priority: 2, action: { type: 'allow' }, condition: { ...condition,
      requestDomains: sites, requestMethods: ['get'], regexFilter: '^https://[^/:@]+/' } },
    // Preserve frames as some subscription checks and article embeds depend on them.
    { id: assets, priority: 1, action: { type: 'block' }, condition: { tabIds: [tabId], resourceTypes: ['image', 'media', 'font'] } },
  ];
}

async function hasSiteAccess(chrome, url, sites) {
  const grants = await Promise.all(sites.filter(site => allowedBrowserUrl(url, [site]))
    .map(site => chrome.permissions.contains({ origins: [sitePattern(site)] }).catch(() => false)));
  return grants.some(Boolean);
}

async function capture(chrome, url, sites, signal, delay) {
  const dnr = chrome.declarativeNetRequest;
  let opened;
  let tabId;
  let ruleIds;
  let abort;
  let step = 'open-tab';
  let timeoutCode = 'load-timeout';
  const expired = new Promise((_, reject) => {
    abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
  });
  const within = promise => Promise.race([promise, expired]);
  try {
    if (signal.aborted) throw signal.reason;
    opened = chrome.tabs.create({ url: 'about:blank', active: false });
    tabId = (await within(opened)).id;
    if (!Number.isInteger(tabId)) throw new Error('no tab');
    try {
      const rules = navigationRules(tabId, sites, await within(dnr.getSessionRules()));
      // Wait for Chrome's local rule update to settle before recycling the IDs on a later job.
      await dnr.updateSessionRules({ addRules: rules });
      ruleIds = rules.map(rule => rule.id);
    } catch {
      return { error: signal.aborted ? 'load-timeout' : 'rule-failed' };
    }
    if (signal.aborted) return { error: 'load-timeout' };
    step = 'start-navigation';
    await within(chrome.tabs.update(tabId, { url }));
    // Give the initial document time to populate and short redirects time to start.
    // The DOM itself decides when to copy, even if Chrome is still loading resources.
    step = 'read-tab';
    let tab = await within(chrome.tabs.get(tabId));
    const noteStatus = () => {
      timeoutCode = tab.status === 'loading' ? 'load-timeout:status-loading'
        : tab.status === 'complete' ? 'load-timeout:status-complete' : 'load-timeout';
    };
    noteStatus();
    if (tab.url?.startsWith('chrome-error:')) return { error: 'navigation-failed:error-page' };
    await within(delay(SETTLE_MS));
    for (;;) {
      tab = await within(chrome.tabs.get(tabId));
      noteStatus();
      if (tab.url?.startsWith('chrome-error:')) return { error: 'navigation-failed:error-page' };
      if (!tab.pendingUrl && tab.url && tab.url !== 'about:blank') {
        if (!allowedBrowserUrl(tab.url, sites)) return { error: 'navigation-blocked' };
        if (!await within(hasSiteAccess(chrome, tab.url, sites))) return { error: 'no-host-access' };
        const copied = await within(copyReadyPage(chrome, tabId, sites));
        if (copied) return copied;
      } else if (!tab.url && !tab.pendingUrl && tab.status === 'complete') {
        // Chrome can withhold the tab URL after a blocked navigation or a grant removal.
        const hasOriginalGrant = await within(hasSiteAccess(chrome, url, sites));
        return { error: hasOriginalGrant ? 'navigation-failed:url-unavailable' : 'no-host-access' };
      }
      await within(delay(RETRY_MS));
    }
  } catch (error) {
    if (signal.aborted) return { error: timeoutCode };
    return { error: /\bERR_BLOCKED_BY_CLIENT\b/.test(error?.message ?? '') ? 'navigation-blocked' : `navigation-failed:${step}` };
  } finally {
    signal.removeEventListener('abort', abort);
    if (Number.isInteger(tabId)) {
      await chrome.tabs.remove(tabId).catch(() => {});
      if (ruleIds) await dnr.updateSessionRules({ removeRuleIds: ruleIds }).catch(() => {});
    } else if (opened) {
      void opened.then(tab => Number.isInteger(tab.id) && chrome.tabs.remove(tab.id)).catch(() => {});
    }
  }
}

// A navigation can replace the main frame between the tab lookup and the injection.
async function copyReadyPage(chrome, tabId, sites) {
  try {
    const [shot] = await chrome.scripting.executeScript({ target: { tabId }, func: copyPage,
      args: [MAX_PAGE_HTML_BYTES, PAGE_DROP, sites] });
    if (typeof shot?.result?.html === 'string') return shot.result;
    switch (shot?.result?.error) {
      case 'not ready': return null;
      case 'error page': return { error: 'navigation-failed:error-page' };
      case 'login or challenge': return { error: 'login-or-challenge' };
      case 'big': return { error: 'page-too-large' };
      case 'https':
      case 'refused': return { error: 'navigation-blocked' };
      default: return { error: 'script-failed' };
    }
  } catch (error) {
    const message = error?.message ?? '';
    if (/chrome-error:|showing error page/i.test(message)) return { error: 'navigation-failed:error-page' };
    if (/frame (?:was removed|with ID \d+ (?:was removed|does not exist))/i.test(message)) return null;
    const noAccess = /Cannot access (?:contents of|a chrome)/i.test(message);
    return { error: noAccess ? 'no-host-access' : 'script-failed' };
  }
}

export function createBrowserPoller(chrome, { fetch = (...args) => globalThis.fetch(...args),
  timeout = AbortSignal.timeout, delay = sleep } = {}) {
  let running = false;
  let pushPending = false;
  // If Chrome terminated the worker in the middle of a capture, close that tab before accepting more work.
  async function recover() {
    const dnr = chrome.declarativeNetRequest;
    const rules = await dnr.getSessionRules();
    const tabs = new Set(rules.flatMap(rule => rule.condition.tabIds ?? []));
    for (const id of tabs) await chrome.tabs.remove(id).catch(() => {});
    if (rules.length) await dnr.updateSessionRules({ removeRuleIds: rules.map(rule => rule.id) });
  }

  async function poll(wake) {
    if (running) {
      if (wake === 'push') pushPending = true;
      return;
    }
    running = true;
    try {
      await recover();
      const setup = await readSetup(chrome);
      if (!setup || !await hasAccess(chrome, setup.origin)) return;
      // Local storage keeps this copy's anonymous ID stable across alarm wakeups and separate from other profiles.
      let profileId = (await chrome.storage.local.get(PROFILE_STORE))?.[PROFILE_STORE];
      if (!isBrowserProfileId(profileId)) {
        profileId = crypto.randomUUID().replaceAll('-', '');
        await chrome.storage.local.set({ [PROFILE_STORE]: profileId });
      }
      const jobRequest = body => bridgePost(fetch, setup, BROWSER_ROUTE, body);
      const attempted = new Set();
      for (let count = 0; count < MAX_JOBS_PER_DRAIN; count++) {
        if (pushPending) wake = 'push';
        pushPending = false;
        if (!await takeOne(setup, jobRequest, profileId, wake, attempted)) break;
      }
    } finally {
      running = false;
      // A notice may arrive after the last poll's snapshot but before its response reaches Chrome.
      if (pushPending) {
        pushPending = false;
        void poll('push').catch(() => {});
      }
    }
  }

  async function takeOne(setup, jobRequest, profileId, wake, attempted) {
    const answer = await jobRequest({ action: 'poll-profile', profileId });
    if (!answer.ok || !Array.isArray(answer.data.pending) || !answer.data.pending.length) return;
    const sites = browserSites(answer.data.sites) ?? [];
    const grants = await Promise.all(sites.map(site =>
      chrome.permissions.contains({ origins: [sitePattern(site)] }).catch(() => false)));
    const permitted = sites.filter((_, i) => grants[i]);
    for (const pending of answer.data.pending) {
      const { id: jobId, host } = pending ?? {};
      if (typeof jobId !== 'string' || attempted.has(jobId) ||
        typeof host !== 'string' || !allowedBrowserUrl(`https://${host}/`, permitted)) continue;
      const taken = await jobRequest({ action: 'claim', jobId, profileId, wake });
      if (!taken.ok || taken.data.job?.id !== jobId || typeof taken.data.job.claim !== 'string') continue;
      attempted.add(jobId);
      await captureClaim(setup, jobRequest, taken.data, permitted);
      return true;
    }
  }

  async function captureClaim(setup, jobRequest, { job, sites }, permitted) {
    const jobId = job.id;
    const fail = async (reason, status) => {
      const details = status === undefined ? { reason } : { reason, status };
      await chrome.storage.local.set({ [BROWSER_FAILURE_STORE]: { ...details, at: Date.now() } }).catch(() => {});
      const report = { action: 'fail', jobId, claim: job.claim, ...details };
      const result = await jobRequest(report);
      // An older bridge only accepts its original reason strings.
      if (result.status === 400) {
        const legacy = { 'no-host-access': 'no access', 'login-or-challenge': 'login or challenge',
          'load-timeout': 'timeout', 'navigation-blocked': 'refused' };
        const base = reason.split(':', 1)[0];
        await jobRequest({ ...report, reason: legacy[base] ?? 'capture failed', status: undefined });
      }
    };
    // A settings edit can remove a site between polling and claiming. Intersect with the new list.
    const stillListed = browserSites(sites) ?? [];
    const captureSites = permitted.filter(site => stillListed.includes(site));
    if (!allowedBrowserUrl(job.url, stillListed)) return await fail('navigation-blocked');
    if (!allowedBrowserUrl(job.url, captureSites)) return await fail('no-host-access');
    if (!Number.isSafeInteger(job.remainingMs) || job.remainingMs <= 0) return await fail('load-timeout');
    const signal = timeout(Math.min(CAPTURE_MS, job.remainingMs));
    const copied = await capture(chrome, job.url, captureSites, signal, delay);
    if (copied.error) return await fail(copied.error);
    if (!allowedBrowserUrl(copied.url, captureSites)) return await fail('navigation-blocked');
    const sent = await bridgePost(fetch, setup, '/api/reader/page',
      { jobId, claim: job.claim, url: copied.url, title: copied.title, html: copied.html }, signal);
    if (sent.status === 413) await fail('page-too-large');
    else if (!sent.ok) await fail('post-failed', sent.status || undefined);
  }

  return { poll };
}

export function wireBrowserPoller(chrome, poller, wakeOptions) {
  const poll = wake => { void poller.poll(wake).catch(() => {}); };
  const refresh = wireBrowserWake(chrome, poll, wakeOptions);
  const ensureAlarm = async () => {
    if (!await chrome.alarms.get(BROWSER_ALARM)) await chrome.alarms.create(BROWSER_ALARM, { periodInMinutes: 0.5 });
  };
  const alarmWake = () => { void refresh(true); poll('alarm'); };
  chrome.alarms.onAlarm.addListener(alarm => { if (alarm.name === BROWSER_ALARM) alarmWake(); });
  chrome.runtime.onStartup.addListener(() => poll());
  chrome.runtime.onInstalled.addListener(() => poll());
  void ensureAlarm().catch(() => {});
}
