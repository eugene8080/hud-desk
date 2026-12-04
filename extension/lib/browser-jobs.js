import { allowedBrowserUrl, browserSites, isBrowserProfileId, sitePattern } from './browser-sites.js';
import { copyPage, MAX_PAGE_HTML_BYTES, PAGE_DROP } from './send-core.js';
import { bridgePost, hasAccess, readSetup } from './extension-store.js';

export const BROWSER_ROUTE = '/api/reader/browser-jobs';
export const BROWSER_ALARM = 'hud-desk-browser-jobs';
export const BROWSER_FAILURE_STORE = 'hudDeskLastBrowserFailure';
const CAPTURE_MS = 23_000;
const PROFILE_STORE = 'hudDeskBrowserProfile';
const SETTLE_MS = 1200;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// Only these two rules exist in this extension. They apply to the fetch tab's top-level network requests.
// Open about:blank first so the rules are already installed when the article or any redirect loads.
function navigationRules(tabId, sites, rules) {
  const condition = { tabIds: [tabId], resourceTypes: ['main_frame'] };
  // Tab IDs can be too large to derive rule IDs from them. Allocate two small unused IDs.
  const used = new Set(rules.map(rule => rule.id));
  let block = 1;
  while (used.has(block)) block++;
  let allow = block + 1;
  while (used.has(allow)) allow++;
  return [
    { id: block, priority: 1, action: { type: 'block' }, condition },
    { id: allow, priority: 2, action: { type: 'allow' }, condition: { ...condition,
      requestDomains: sites, requestMethods: ['get'], regexFilter: '^https://[^/:@]+/' } },
  ];
}

function untilLoaded(chrome, tabId, signal) {
  return new Promise((resolve, reject) => {
    function finish(error) {
      chrome.tabs.onUpdated.removeListener(updated);
      chrome.tabs.onRemoved.removeListener(removed);
      signal.removeEventListener('abort', aborted);
      if (error) reject(error); else resolve();
    }
    function updated(id, changes) { if (id === tabId && changes.status === 'complete') finish(); }
    function removed(id) { if (id === tabId) finish(new Error('tab closed')); }
    function aborted() { finish(signal.reason); }
    chrome.tabs.onUpdated.addListener(updated);
    chrome.tabs.onRemoved.addListener(removed);
    signal.addEventListener('abort', aborted, { once: true });
    if (signal.aborted) aborted();
    // Completion may have been delivered before chrome.tabs.update resolved.
    else chrome.tabs.get(tabId).then(tab => {
      if (tab.status === 'complete' && tab.url !== 'about:blank' && !tab.pendingUrl) finish();
    }, finish);
  });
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
    await within(chrome.tabs.update(tabId, { url }));
    await within(untilLoaded(chrome, tabId, signal));
    await within(delay(SETTLE_MS));
    const tab = await within(chrome.tabs.get(tabId));
    if (tab.status !== 'complete') return { error: 'navigation-failed' };
    if (!tab.url || tab.url.startsWith('chrome-error:')) {
      // Chrome can withhold the tab URL after a blocked navigation or a grant removal.
      const hasOriginalGrant = await within(hasSiteAccess(chrome, url, sites));
      return { error: hasOriginalGrant ? 'navigation-failed' : 'no-host-access' };
    }
    if (!allowedBrowserUrl(tab.url, sites)) return { error: 'navigation-blocked' };
    if (!await within(hasSiteAccess(chrome, tab.url, sites))) return { error: 'no-host-access' };
    try {
      const [shot] = await within(chrome.scripting.executeScript({ target: { tabId }, func: copyPage,
        args: [MAX_PAGE_HTML_BYTES, PAGE_DROP, sites] }));
      if (typeof shot?.result?.html === 'string') return shot.result;
      switch (shot?.result?.error) {
        case 'login or challenge': return { error: 'login-or-challenge' };
        case 'big': return { error: 'page-too-large' };
        case 'https':
        case 'refused': return { error: 'navigation-blocked' };
        default: return { error: 'script-failed' };
      }
    } catch (error) {
      if (signal.aborted) return { error: 'load-timeout' };
      const noAccess = /Cannot access (?:contents of|a chrome)/i.test(error?.message ?? '');
      return { error: noAccess ? 'no-host-access' : 'script-failed' };
    }
  } catch (error) {
    if (signal.aborted) return { error: 'load-timeout' };
    return { error: /\bERR_BLOCKED_BY_CLIENT\b/.test(error?.message ?? '') ? 'navigation-blocked' : 'navigation-failed' };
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

export function createBrowserPoller(chrome, { fetch = (...args) => globalThis.fetch(...args),
  timeout = AbortSignal.timeout, delay = sleep } = {}) {
  let running = false;
  // If Chrome terminated the worker in the middle of a capture, close that tab before accepting more work.
  async function recover() {
    const dnr = chrome.declarativeNetRequest;
    const rules = await dnr.getSessionRules();
    const tabs = new Set(rules.flatMap(rule => rule.condition.tabIds ?? []));
    for (const id of tabs) await chrome.tabs.remove(id).catch(() => {});
    if (rules.length) await dnr.updateSessionRules({ removeRuleIds: rules.map(rule => rule.id) });
  }

  async function poll() {
    if (running) return;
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
      const answer = await jobRequest({ action: 'poll-profile', profileId });
      if (!answer.ok || !Array.isArray(answer.data.pending) || !answer.data.pending.length) return;
      const sites = browserSites(answer.data.sites) ?? [];
      const grants = await Promise.all(sites.map(site =>
        chrome.permissions.contains({ origins: [sitePattern(site)] }).catch(() => false)));
      const permitted = sites.filter((_, i) => grants[i]);
      for (const pending of answer.data.pending) {
        const { id: jobId, host } = pending ?? {};
        if (typeof jobId !== 'string' || typeof host !== 'string' || !allowedBrowserUrl(`https://${host}/`, permitted)) continue;
        const taken = await jobRequest({ action: 'claim', jobId, profileId });
        if (!taken.ok || taken.data.job?.id !== jobId || typeof taken.data.job.claim !== 'string') continue;
        const { job } = taken.data;
        const fail = async (reason, status) => {
          const details = status === undefined ? { reason } : { reason, status };
          await chrome.storage.local.set({ [BROWSER_FAILURE_STORE]: { ...details, at: Date.now() } }).catch(() => {});
          const report = { action: 'fail', jobId, claim: job.claim, ...details };
          const result = await jobRequest(report);
          // An older bridge only accepts its original reason strings.
          if (result.status === 400) {
            const legacy = { 'no-host-access': 'no access', 'login-or-challenge': 'login or challenge',
              'load-timeout': 'timeout', 'navigation-blocked': 'refused' };
            await jobRequest({ ...report, reason: legacy[reason] ?? 'capture failed', status: undefined });
          }
        };
        // A settings edit can remove a site between polling and claiming. Intersect with the new list.
        const stillListed = browserSites(taken.data.sites) ?? [];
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
        return;
      }
    } finally { running = false; }
  }

  return { poll };
}

export function wireBrowserPoller(chrome, poller) {
  const poll = () => { void poller.poll().catch(() => {}); };
  const ensureAlarm = async () => {
    if (!await chrome.alarms.get(BROWSER_ALARM)) await chrome.alarms.create(BROWSER_ALARM, { periodInMinutes: 0.5 });
  };
  chrome.alarms.onAlarm.addListener(alarm => { if (alarm.name === BROWSER_ALARM) poll(); });
  chrome.runtime.onStartup.addListener(poll);
  chrome.runtime.onInstalled.addListener(poll);
  void ensureAlarm().catch(() => {});
}
