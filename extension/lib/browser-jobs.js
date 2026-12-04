import { allowedBrowserUrl, browserSites, isBrowserProfileId, sitePattern } from './browser-sites.js';
import { copyPage, MAX_PAGE_HTML_BYTES, PAGE_DROP } from './send-core.js';
import { bridgePost, hasAccess, readSetup } from './extension-store.js';

export const BROWSER_ROUTE = '/api/reader/browser-jobs';
export const BROWSER_ALARM = 'hud-desk-browser-jobs';
const ruleIds = tabId => [tabId * 2 + 1, tabId * 2 + 2];
const CAPTURE_MS = 23_000;
const PROFILE_STORE = 'hudDeskBrowserProfile';
const SETTLE_MS = 1200;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// Only these two rules exist in this extension. They apply to the fetch tab's top-level network requests.
// Open about:blank first so the rules are already installed when the article or any redirect loads.
function navigationRules(tabId, sites) {
  const condition = { tabIds: [tabId], resourceTypes: ['main_frame'] };
  const [block, allow] = ruleIds(tabId);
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

async function capture(chrome, url, sites, signal, delay) {
  const dnr = chrome.declarativeNetRequest;
  let opened;
  let tabId;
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
    const adding = dnr.updateSessionRules({ addRules: navigationRules(tabId, sites) });
    try { await within(adding); } catch (error) {
      // If Chrome finishes installing the rules after the timeout, clean those rules up too.
      void adding.then(() => dnr.updateSessionRules({ removeRuleIds: ruleIds(tabId) })).catch(() => {});
      throw error;
    }
    await within(chrome.tabs.update(tabId, { url }));
    await within(untilLoaded(chrome, tabId, signal));
    await within(delay(SETTLE_MS));
    const tab = await within(chrome.tabs.get(tabId));
    if (tab.status !== 'complete' || !allowedBrowserUrl(tab.url, sites)) return { error: 'refused' };
    const [shot] = await within(chrome.scripting.executeScript({ target: { tabId }, func: copyPage,
      args: [MAX_PAGE_HTML_BYTES, PAGE_DROP, sites] }));
    return shot?.result;
  } finally {
    signal.removeEventListener('abort', abort);
    if (Number.isInteger(tabId)) {
      await chrome.tabs.remove(tabId).catch(() => {});
      await dnr.updateSessionRules({ removeRuleIds: ruleIds(tabId) }).catch(() => {});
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
        const fail = reason => jobRequest({ action: 'fail', jobId, claim: job.claim, reason });
        // A settings edit can remove a site between polling and claiming. Intersect with the new list.
        const stillListed = browserSites(taken.data.sites) ?? [];
        const captureSites = permitted.filter(site => stillListed.includes(site));
        if (!allowedBrowserUrl(job.url, captureSites)) return await fail('no access');
        if (!Number.isSafeInteger(job.remainingMs) || job.remainingMs <= 0) return await fail('timeout');
        const signal = timeout(Math.min(CAPTURE_MS, job.remainingMs));
        let copied;
        try {
          copied = await capture(chrome, job.url, captureSites, signal, delay);
        } catch {
          return await fail(signal.aborted ? 'timeout' : 'capture failed');
        }
        if (typeof copied?.html !== 'string') {
          return await fail(['refused', 'login or challenge'].includes(copied?.error) ? copied.error : 'capture failed');
        }
        if (!allowedBrowserUrl(copied.url, captureSites)) return await fail('refused');
        const sent = await bridgePost(fetch, setup, '/api/reader/page',
          { jobId, claim: job.claim, url: copied.url, title: copied.title, html: copied.html }, signal);
        if (!sent.ok) await fail(signal.aborted ? 'timeout' : 'capture failed');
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
