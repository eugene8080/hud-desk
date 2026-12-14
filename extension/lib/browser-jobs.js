import { allowedBrowserUrl, browserSites, isBrowserProfileId, sitePattern } from './browser-sites.js';
import { copyPage, MAX_PAGE_HTML_BYTES, PAGE_DROP } from './send-core.js';
import { bridgePost, hasAccess, readSetup } from './extension-store.js';
import { BROWSER_ROUTE, wireBrowserWake } from './browser-wake.js';
import { pageAccess, partMissing } from './page-access.js';
import { appendFetchLog } from './fetch-log.js';

export { BROWSER_ROUTE };
export const BROWSER_ALARM = 'hud-desk-browser-jobs';
export const BROWSER_FAILURE_STORE = 'hudDeskLastBrowserFailure';
const CAPTURE_MS = 23_000;
const PROFILE_STORE = 'hudDeskBrowserProfile';
const SETTLE_MS = 1200;
const RETRY_MS = 250;
const MAX_JOBS_PER_DRAIN = 20;
// A declared paywall (2026-12-05, extension 1.0.6): the page's schema.org markup names a paywalled part that is not
// there yet (page-access.js partMissing, the bridge's 'part missing' rule). A subscriber's page fills that part by
// script after its subscription check; 1.0.5 sometimes copied before that and sent the teaser. The copy is held, and
// RETRY_MS readings go on, until one of these:
// - the part holds its text: copy at once ('appeared');
// - Chrome reports the tab 'complete' and the part has not changed for QUIET_MS: copy what is there ('quiet'), so a
//   profile that is not signed in hands the job on soon;
// - COPY_RESERVE_MS before the capture budget ends: copy what is there ('budget').
// Why QUIET_MS is 4 seconds: extension 1.0.4 copied 1.2 s after 'complete' and got this site's full text, so the
// fill usually lands within about a second of the load event. The fetch tab is a background tab, where Chrome runs
// a page's timers at most once a second, so each timer step in the site's own script can take a second longer.
// 4 s leaves room for about three such steps. It is also small against the 23 s capture budget and the job's 90 s,
// so a profile without the subscription still leaves the other profiles their time.
// A page without a declared paywall is copied as early as in 1.0.5 (no added wait).
const QUIET_MS = 4000;
// A loading placeholder in the article region (2026-12-05, extension 1.0.8): an element's whole visible text is
// "loading" / "loading..." / "loading…" (page-access.js). Sites fill a late credit line after the body; with the
// push wake the copy can land within about 2 s of navigation, before that script runs. The same hold state and
// copyBy clock as the paywall wait run both checks in parallel (they do not stack), until:
// - the placeholder is gone: copy at once ('filled');
// - the tab is 'complete' and the placeholder has stayed for PLACEHOLDER_QUIET_MS: copy what is there ('quiet');
// - PLACEHOLDER_MAX_MS from the first reading that saw it, whatever the tab status: copy what is there ('cap');
// - COPY_RESERVE_MS before the capture budget ends: copy what is there ('budget').
// Why PLACEHOLDER_QUIET_MS is 2.5 seconds: the known fill lands about 1.5 s after the body is ready; a background
// tab's timers tick at most once a second, so 2.5 s covers two ticks with a little margin. Shorter than the
// paywall's 4 s because this is one late line, not a subscription check.
// Why PLACEHOLDER_MAX_MS is 5 seconds: quiet only starts once Chrome says 'complete', and news tabs often stay
// 'loading' or return to it (resources, analytics, ads). Without a status-independent cap, a placeholder that
// never fills would hold until the capture budget (~20 s) on every such article. 5 s from the first sighting
// still covers the known ~1.5 s fill with room for a few background-timer ticks, and leaves most of the budget
// for upload. A page with no such element is copied with no added wait (toolbar / bookmark paths never wait).
const PLACEHOLDER_QUIET_MS = 2500;
const PLACEHOLDER_MAX_MS = 5000;
// Why COPY_RESERVE_MS is 3 seconds: the copy, the upload and the bridge's reading of the page share the capture
// budget's abort signal; a page of a few MB takes a second or two for the three on this PC.
const COPY_RESERVE_MS = 3000;
// A News front-page / Chrome-feed job (2026-12-07, extension 1.0.10 / 1.0.11): the home page often never
// reaches readyState 'complete' (ads, players) and its article list loads only when scrolled into view.
// Once interactive, scroll down in steps. Copy when the same-site https link count has been quiet for
// LINKS_QUIET_MS (2 s), or COPY_RESERVE_MS before the capture budget ends. After any scroll step, once
// at the bottom, wait LINKS_BOTTOM_QUIET_MS (4 s) instead: a lazy list can still be fetching after the
// last scroll (Sportsnet Canucks overview, live 2026-12-07: links=391 then items=0). When the page
// height grows at the bottom, scroll to the new bottom and restart that quiet window. A short page that
// never scrolled stays on the 2 s quiet. An XML feed (links job for a refused RSS) skips the scroll and
// copies as soon as the document is complete (send-core.js).
const LINKS_QUIET_MS = 2000;
const LINKS_BOTTOM_QUIET_MS = 4000;
const REDDIT_LISTING_QUIET_MS = 8000;
const REDDIT_SCROLL_PAUSE_MS = 1500;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// Injected into the fetch tab for a links job. One scroll step + the current same-site link count.
// Returns { loading }, { xml, complete }, or { links, scrolled, atBottom, height }.
export function linksProbe(sites, reddit, previousCount, scrolls, retryScroll = false) {
  if (document.readyState === 'loading') return { loading: true };
  if (/xml/i.test(String(document.contentType || ''))) {
    return { xml: true, complete: document.readyState === 'complete', links: 0 };
  }
  if (reddit && /json/i.test(String(document.contentType || ''))) {
    return { json: true, complete: document.readyState === 'complete' };
  }
  if (reddit === 'thread') {
    const complete = document.readyState === 'complete';
    const links = document.querySelectorAll('shreddit-comment, .commentarea .thing.comment').length;
    const expected = Number(document.querySelector('shreddit-post[comment-count]')?.getAttribute('comment-count'));
    return { links, more: links === 0 && expected > 0, complete };
  }
  if (reddit === 'listing') {
    // Reddit can put its next-page loader after the cards. Reach the last card even if it has no cursor.
    const posts = Array.from(document.querySelectorAll('shreddit-post[permalink]:not([is-promoted]), #siteTable > .thing.link[data-permalink]'));
    const tail = posts.at(-1);
    // Let Reddit finish its ordinary JavaScript check before copying a verification page.
    const mayFill = document.querySelector('shreddit-feed, shreddit-feed, input[name="js_challenge"]');
    const more = posts.length < 25 && (!!tail || !!mayFill);
    const advanced = previousCount !== posts.length;
    const scrolled = more && !!tail && scrolls < 3 && (advanced || retryScroll);
    if (scrolled) {
      if (advanced) {
        // Leave the card in view across frames so an intersection observer can see it.
        tail.scrollIntoView({ block: 'end' });
      } else {
        // A separate loader can sit below the card, past the bottom of the viewport.
        window.scrollBy(0, Math.max(window.innerHeight || 0, 400));
      }
    }
    return { links: posts.length, more, scrolled, complete: document.readyState === 'complete' };
  }
  var count = 0;
  var anchors = document.querySelectorAll('a[href]');
  for (var i = 0; i < anchors.length; i++) {
    try {
      var href = new URL(anchors[i].href, location.href);
      if (href.protocol !== 'https:' || href.port || href.username || href.password) continue;
      if (sites.some(site => href.hostname === site || href.hostname.endsWith('.' + site))) count++;
    } catch { /* bad href */ }
  }
  var root = document.scrollingElement || document.documentElement || document.body;
  var view = window.innerHeight || root?.clientHeight || 800;
  var max = Math.max(root?.scrollHeight || 0, document.body?.scrollHeight || 0, document.documentElement?.scrollHeight || 0);
  var y = window.scrollY || root?.scrollTop || 0;
  var atBottom = y + view + 40 >= max;
  if (!atBottom) {
    window.scrollBy(0, Math.max(view, 400));
  } else {
    // Stick to the bottom so a late height growth (lazy list) is scrolled into view on the next probe.
    if (typeof window.scrollTo === 'function') window.scrollTo(0, Math.max(0, max - view));
    else if (root) root.scrollTop = Math.max(0, max - view);
  }
  return { links: count, scrolled: !atBottom, atBottom: atBottom, height: max };
}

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

const noWindow = error => /^(?:No current window\.?|No window with id: \d+\.)$/i.test(error?.message ?? '');
const tabsBusy = error => /^Tabs cannot be edited right now\b/i.test(error?.message ?? '');

async function openInactiveTab(chrome, signal, delay) {
  const options = { url: 'about:blank', active: false };
  let windowId;
  let busyRetries = 0;
  for (;;) {
    signal.throwIfAborted();
    try {
      return await chrome.tabs.create(windowId === undefined ? options : { ...options, windowId });
    } catch (error) {
      if (noWindow(error) && windowId === undefined) {
        // The service worker can be awake without a current window. Use an existing
        // regular window belonging to this Chrome profile, without opening or focusing one.
        const windows = await chrome.windows.getAll({ windowTypes: ['normal'] });
        windowId = windows.find(window => !window.incognito && Number.isInteger(window.id))?.id;
        if (windowId === undefined) throw error;
      } else if (tabsBusy(error) && busyRetries < 2) {
        // The tab strip can temporarily reject edits during a drag.
        busyRetries++;
        await delay(RETRY_MS);
      } else {
        throw error;
      }
    }
  }
}

// budgetMs: the time this capture may take (the abort signal fires then); now: the clock of the paywall wait.
// links: a front-page / Chrome-feed job (extension 1.0.10); see LINKS_QUIET_MS.
async function capture(chrome, url, sites, signal, delay, { now, budgetMs, links = false, reddit }) {
  const dnr = chrome.declarativeNetRequest;
  // One hold for both waits (paywall + loading placeholder): shared copyBy so they run in parallel on one clock.
  // Paywall: since / partChars / quietSince. Placeholder: placeholderSince / placeholderQuietSince.
  // Links: linkCount / quietSince / firstLinks / scrolledGrew / everScrolled / bottomHeight (front page only).
  const hold = { now, copyBy: now() + budgetMs - COPY_RESERVE_MS, since: null, partChars: null, quietSince: null,
    placeholderSince: null, placeholderQuietSince: null, complete: false, links, reddit,
    linkCount: null, firstLinks: null, scrolledGrew: false, everScrolled: false, bottomHeight: null, redditScrolls: 0 };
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
    opened = openInactiveTab(chrome, signal, delay);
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
        hold.complete = tab.status === 'complete';
        const copied = await within(links ? copyLinksPage(chrome, tabId, sites, hold)
          : copyReadyPage(chrome, tabId, sites, hold));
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
    if (step === 'open-tab' && noWindow(error)) return { error: 'navigation-failed:no-window' };
    if (step === 'open-tab' && tabsBusy(error)) return { error: 'navigation-failed:tabs-busy' };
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

// One reading of the page's declared paywall -> null (hold the copy for now), {} (copy; nothing declared), or the
// fields for the bridge's log: { paywall, paywallWaitMs }, paywall one of
//   'present'   the page declares a paywalled part and it already held its text at the first reading
//   'appeared'  the part was missing and filled during the wait (or the page stopped declaring it missing)
//   'quiet'     still missing; copied after QUIET_MS of a complete tab and an unchanged part
//   'budget'    still missing; copied when the capture budget was nearly spent
// No URL, text or selector leaves this function: a word and a number.
function paywallStep(access, hold) {
  // The in-page reading failed (Chrome gives no result for a script that threw): copy as 1.0.5 did.
  if (!access || typeof access !== 'object') return {};
  // The document is still being parsed: its JSON-LD may not be there yet.
  if (access.loading === true) return null;
  const at = hold.now();
  const waited = () => Math.max(0, Math.round(at - hold.since));
  if (!partMissing(access)) {
    if (hold.since !== null) return { paywall: 'appeared', paywallWaitMs: waited() };
    return access.notFree && Number.isFinite(access.partChars) ? { paywall: 'present', paywallWaitMs: 0 } : {};
  }
  hold.since ??= at;
  // The quiet period restarts when the part changes and stops while Chrome is loading again.
  if (!hold.complete) hold.quietSince = null;
  else if (access.partChars !== hold.partChars || hold.quietSince === null) hold.quietSince = at;
  hold.partChars = access.partChars;
  if (hold.quietSince !== null && at - hold.quietSince >= QUIET_MS) return { paywall: 'quiet', paywallWaitMs: waited() };
  if (at >= hold.copyBy) return { paywall: 'budget', paywallWaitMs: waited() };
  return null;
}

// One reading of a loading placeholder in the article region -> null (hold), {} (none seen; no fields), or
// { placeholder, placeholderWaitMs }, placeholder one of
//   'filled'  was present and then gone (the site's script replaced it)
//   'quiet'   still present; copied after PLACEHOLDER_QUIET_MS of a complete tab
//   'cap'     still present; copied after PLACEHOLDER_MAX_MS from the first sighting (any tab status)
//   'budget'  still present; copied when the capture budget was nearly spent
function placeholderStep(access, hold) {
  if (!access || typeof access !== 'object') return {};
  if (access.loading === true) return null;
  const at = hold.now();
  const waited = () => Math.max(0, Math.round(at - hold.placeholderSince));
  if (!access.placeholder) {
    if (hold.placeholderSince !== null) return { placeholder: 'filled', placeholderWaitMs: waited() };
    return {};
  }
  hold.placeholderSince ??= at;
  if (!hold.complete) hold.placeholderQuietSince = null;
  else if (hold.placeholderQuietSince === null) hold.placeholderQuietSince = at;
  if (hold.placeholderQuietSince !== null && at - hold.placeholderQuietSince >= PLACEHOLDER_QUIET_MS) {
    return { placeholder: 'quiet', placeholderWaitMs: waited() };
  }
  if (at - hold.placeholderSince >= PLACEHOLDER_MAX_MS) return { placeholder: 'cap', placeholderWaitMs: waited() };
  if (at >= hold.copyBy) return { placeholder: 'budget', placeholderWaitMs: waited() };
  return null;
}

// Front-page settle: null = keep waiting, {} = copy now (XML complete, or links quiet / budget).
// Exported for tests (extension 1.0.11): bottom quiet and height-growth re-scroll.
export function linksStep(probe, hold) {
  if (!probe || typeof probe !== 'object') return {};
  if (probe.loading === true) return null;
  // RSS/Atom through Chrome: no lazy list; copy as soon as the XML document is complete.
  if (probe.xml) return probe.complete ? {} : null;
  if (probe.json) return probe.complete ? {} : null;
  const at = hold.now();
  const count = Number.isFinite(probe.links) ? probe.links : 0;
  if (hold.reddit && count === 0 && probe.complete !== true && at < hold.copyBy) return null;
  if (hold.reddit === 'listing' && probe.scrolled) {
    hold.redditScrolls++;
    hold.redditLastScrollAt = at;
  }
  const height = Number.isFinite(probe.height) ? probe.height : 0;
  const atBottom = probe.atBottom === true;
  if (probe.scrolled === true) hold.everScrolled = true;
  hold.firstLinks ??= count;
  if (hold.linkCount === null || count > hold.linkCount) {
    if (hold.linkCount !== null && count > hold.firstLinks) hold.scrolledGrew = true;
    hold.linkCount = count;
    hold.quietSince = at;
  }
  if (atBottom) {
    if (hold.bottomHeight === null) {
      // First time at the bottom after scrolling: start the bottom quiet from now (do not inherit a mid-scroll quiet).
      hold.bottomHeight = height;
      hold.quietSince = at;
    } else if (height > hold.bottomHeight) {
      // Lazy content appended below: the next linksProbe sticks to the new bottom; wait again.
      hold.bottomHeight = height;
      hold.quietSince = at;
      hold.everScrolled = true;
      if (count > hold.firstLinks) hold.scrolledGrew = true;
    }
  } else {
    hold.bottomHeight = null;
  }
  // After a scroll (or a height growth at the bottom), require the longer quiet so a late list can land.
  const quietMs = hold.reddit && probe.more ? REDDIT_LISTING_QUIET_MS
    : atBottom && hold.everScrolled ? LINKS_BOTTOM_QUIET_MS : LINKS_QUIET_MS;
  if (hold.quietSince !== null && at - hold.quietSince >= quietMs) return {};
  if (at >= hold.copyBy) return {};
  return null;
}

function copyResult(shot, extra = {}) {
  if (typeof shot?.result?.html === 'string') return { ...shot.result, ...extra };
  switch (shot?.result?.error) {
    case 'not ready': return null;
    case 'error page': return { error: 'navigation-failed:error-page' };
    case 'login or challenge': return { error: 'login-or-challenge' };
    case 'big': return { error: 'page-too-large' };
    case 'https':
    case 'refused': return { error: 'navigation-blocked' };
    default: return { error: 'script-failed' };
  }
}

function scriptError(error) {
  const message = error?.message ?? '';
  if (/chrome-error:|showing error page/i.test(message)) return { error: 'navigation-failed:error-page' };
  if (/frame (?:was removed|with ID \d+ (?:was removed|does not exist))/i.test(message)) return null;
  const noAccess = /Cannot access (?:contents of|a chrome)/i.test(message);
  return { error: noAccess ? 'no-host-access' : 'script-failed' };
}

// A navigation can replace the main frame between the tab lookup and the injection.
async function copyReadyPage(chrome, tabId, sites, hold) {
  try {
    // First the declared paywall and any loading placeholder (pageAccess, run in the page), then the copy.
    // Both waits share hold.copyBy and update on every reading so they run in parallel (they do not stack).
    const [probe] = await chrome.scripting.executeScript({ target: { tabId }, func: pageAccess, args: [null, PAGE_DROP] });
    const paywall = paywallStep(probe?.result, hold);
    const placeholder = placeholderStep(probe?.result, hold);
    if (paywall === null || placeholder === null) return null;
    const [shot] = await chrome.scripting.executeScript({ target: { tabId }, func: copyPage,
      args: [MAX_PAGE_HTML_BYTES, PAGE_DROP, sites] });
    return copyResult(shot, { ...paywall, ...placeholder });
  } catch (error) {
    return scriptError(error);
  }
}

// Front page / Chrome-feed job: scroll lazy lists, settle on same-site link count, then copy.
async function copyLinksPage(chrome, tabId, sites, hold) {
  try {
    const retryScroll = hold.redditScrolls === 1 && hold.now() - hold.redditLastScrollAt >= REDDIT_SCROLL_PAUSE_MS;
    const args = hold.reddit ? [sites, hold.reddit, hold.linkCount, hold.redditScrolls, retryScroll] : [sites];
    const [probe] = await chrome.scripting.executeScript({ target: { tabId }, func: linksProbe, args });
    if (linksStep(probe?.result, hold) === null) return null;
    const [shot] = await chrome.scripting.executeScript({ target: { tabId }, func: copyPage,
      args: [MAX_PAGE_HTML_BYTES, PAGE_DROP, sites, true] });
    const linkCount = hold.linkCount ?? 0;
    return copyResult(shot, { linkCount, linksGrew: hold.scrolledGrew === true, redditScrolls: hold.redditScrolls });
  } catch (error) {
    return scriptError(error);
  }
}

// The bridge only queues an asset after its own read was refused. Read it through this Chrome's granted
// host permission and keep the reply within the existing Chrome page endpoint's body budget.
async function copyRedditAsset(fetch, url, signal) {
  const response = await fetch(url, { signal, redirect: 'error', credentials: 'omit' }).catch(() => null);
  const type = response?.headers.get('content-type') ?? '';
  if (!response?.ok || !response.body || !/^(?:image\/(?:png|jpeg|gif|webp|avif)|video\/mp4)(?:\s*;|$)/i.test(type)) {
    return { error: 'navigation-failed' };
  }
  const limit = Math.floor(MAX_PAGE_HTML_BYTES / 4) * 3;
  const reader = response.body.getReader();
  let length = 0;
  const chunks = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) { await reader.cancel(); return { error: 'page-too-large' }; }
      for (let i = 0; i < value.length; i += 16384) chunks.push(String.fromCharCode(...value.subarray(i, i + 16384)));
    }
  } finally { reader.releaseLock(); }
  return length ? { url, type, data: btoa(chunks.join('')) } : { error: 'script-failed' };
}

export function createBrowserPoller(chrome, { fetch = (...args) => globalThis.fetch(...args),
  timeout = AbortSignal.timeout, delay = sleep, now = Date.now } = {}) {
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
        if (!await takeOne(setup, jobRequest, profileId, wake, attempted, count === 0)) break;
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

  async function takeOne(setup, jobRequest, profileId, wake, attempted, reportGrants) {
    const answer = await jobRequest({ action: 'poll-profile', profileId });
    if (!answer.ok || !Array.isArray(answer.data.pending)) return;
    const report = reportGrants && answer.data.acceptsGrants === true;
    if (!answer.data.pending.length && !report) return;
    const sites = browserSites(answer.data.sites) ?? [];
    const grants = await Promise.all(sites.map(site =>
      chrome.permissions.contains({ origins: [sitePattern(site)] }).catch(() => false)));
    const permitted = sites.filter((_, i) => grants[i]);
    if (report) void jobRequest({ action: 'grants', profileId, sites: permitted }).catch(() => {});
    for (const pending of answer.data.pending) {
      const { id: jobId, host } = pending ?? {};
      if (typeof jobId !== 'string' || attempted.has(jobId) ||
        typeof host !== 'string' || !allowedBrowserUrl(`https://${host}/`, permitted)) continue;
      const taken = await jobRequest({ action: 'claim', jobId, profileId, wake });
      if (!taken.ok || taken.data.job?.id !== jobId || typeof taken.data.job.claim !== 'string') continue;
      attempted.add(jobId);
      await captureClaim(setup, jobRequest, taken.data, permitted, profileId);
      return true;
    }
  }

  async function captureClaim(setup, jobRequest, { job, sites }, permitted, profileId) {
    const jobId = job.id;
    const at = now();
    let captureMs;
    let postMs;
    let waited;
    const save = ({ outcome, code, verdict, httpStatus } = {}) => {
      const data = verdict && typeof verdict === 'object' ? verdict : {};
      return appendFetchLog(chrome.storage.local, { at, url: job.url, profile: profileId.slice(0, 6),
        result: outcome ?? data.outcome, code: code ?? data.code, verdict: data.code,
        queueMs: data.queueMs, receiveMs: data.receiveMs, parseMs: data.parseMs,
        captureMs: captureMs ?? now() - at, postMs, httpStatus,
        paywall: waited?.paywall, paywallWaitMs: waited?.paywallWaitMs,
        placeholder: waited?.placeholder, placeholderWaitMs: waited?.placeholderWaitMs }).catch(() => {});
    };
    const fail = async (reason, status, httpStatus = status) => {
      const details = status === undefined ? { reason } : { reason, status };
      await chrome.storage.local.set({ [BROWSER_FAILURE_STORE]: { ...details, at: Date.now() } }).catch(() => {});
      const report = { action: 'fail', jobId, claim: job.claim, diagnostics: true, ...details };
      let result = await jobRequest(report);
      // An older bridge only accepts its original reason strings.
      if (result.status === 400) {
        const legacy = { 'no-host-access': 'no access', 'login-or-challenge': 'login or challenge',
          'load-timeout': 'timeout', 'navigation-blocked': 'refused' };
        const base = reason.split(':', 1)[0];
        result = await jobRequest({ ...report, reason: legacy[base] ?? 'capture failed', status: undefined });
      }
      await save({ outcome: 'failed', code: reason, verdict: result.data.verdict, httpStatus: httpStatus ?? result.status });
    };
    // A settings edit can remove a site between polling and claiming. Intersect with the new list.
    const stillListed = browserSites(sites) ?? [];
    const reddit = ['listing', 'thread', 'media'].includes(job.reddit) ? job.reddit : undefined;
    const captureSites = permitted.filter(site => stillListed.includes(site) && (!reddit ||
      (reddit === 'media' ? ['redd.it', 'i.imgur.com'].includes(site) : site === 'reddit.com')));
    if (!allowedBrowserUrl(job.url, stillListed)) return await fail('navigation-blocked');
    if (!allowedBrowserUrl(job.url, captureSites)) return await fail('no-host-access');
    if (!Number.isSafeInteger(job.remainingMs) || job.remainingMs <= 0) return await fail('load-timeout');
    const budgetMs = Math.min(CAPTURE_MS, job.remainingMs);
    const signal = timeout(budgetMs);
    const links = job.links === true;
    const copied = await (reddit === 'media' ? copyRedditAsset(fetch, job.url, signal) :
      capture(chrome, job.url, captureSites, signal, delay, { now, budgetMs, links, reddit })).catch(() => ({ error: 'script-failed' }));
    captureMs = now() - at;
    if (copied.error) return await fail(copied.error);
    if (!allowedBrowserUrl(copied.url, captureSites)) return await fail('navigation-blocked');
    waited = {
      ...(copied.paywall ? { paywall: copied.paywall, paywallWaitMs: copied.paywallWaitMs } : {}),
      ...(copied.placeholder ? { placeholder: copied.placeholder, placeholderWaitMs: copied.placeholderWaitMs } : {}),
      ...(links && Number.isSafeInteger(copied.linkCount) ? { linkCount: copied.linkCount,
        linksGrew: copied.linksGrew === true,
        ...(job.reddit === 'listing' && { redditScrolls: copied.redditScrolls }) } : {}),
    };
    const sent = await bridgePost(fetch, setup, '/api/reader/page',
      { jobId, claim: job.claim, url: copied.url,
        ...(reddit === 'media' ? { data: copied.data, type: copied.type } : { title: copied.title, html: copied.html }),
        diagnostics: true, ...waited }, signal);
    postMs = now() - at - captureMs;
    if (sent.status === 413) await fail('page-too-large', undefined, 413);
    else if (!sent.ok) await fail('post-failed', sent.status || undefined);
    else await save({ httpStatus: sent.status, verdict: sent.data.verdict ?? (sent.data.teaser
      ? { outcome: 'partial', code: 'teaser-legacy' } : { outcome: 'full', code: 'accepted-legacy' }) });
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
