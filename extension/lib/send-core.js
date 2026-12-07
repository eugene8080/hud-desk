// Send to HUD Desk: the browser code shared by the desktop Chrome extension (extension/) and the Android share
// target that the bridge serves under /share/ (bridge/share/, docs/reader.md 'Share from other apps and the
// desktop extension'). Eugene, 2026-12-04: "do the side load route for chrome desktop", "do the android share
// sheet".
//
// Why this file lives in extension/lib: an unpacked extension can load only files inside its own folder, so
// the one copy must sit here. The bridge serves this same file as /share/send-core.js and imports
// setupAddress() from it (bridge/reader.mjs), and the tests import it in Node: plain ES module, no browser
// global touched at import time.
//
// What is in it:
// - the setup code (one format for both): `<bridge origin>/share/#key=<add-only key>`. The key rides in the
//   URL fragment, which a browser never sends to a server, so no server log ever holds it;
// - sharedLink(): the link and a title from an Android share payload ({ title, text, url });
// - copyPage() and showNote(): run INSIDE the page by chrome.scripting.executeScript, so each is
//   self-contained (no closure, no import): Chrome serialises the function's source;
// - the texts of the share pages and the extension, in the app's nine languages (agent translations, native
//   review pending, as the bookmark's in bridge/reader-page.mjs). Keys shared with the bookmark keep its
//   wording; tests/send-core.test.mjs checks that they stay equal.

// The same limits and cleaning as the bookmark (bridge/reader-page.mjs hudDeskSend); the bridge refuses more
// than this many bytes of HTML (MAX_PAGE_HTML_BYTES there).
export const MAX_PAGE_HTML_BYTES = 5 * 1024 * 1024;
// Removed from the page copy: scripts (but JSON-LD metadata, which Readability reads for the title and
// byline), styles, frames and media. tests/send-core.test.mjs checks that the bookmark drops the same set.
export const PAGE_DROP = 'script:not([type="application/ld+json"]),style,noscript,iframe,frame,svg,template,link,object,embed,canvas,video,audio';

// The add-only key: 24 random bytes as base64url (bridge/secrets.mjs createKeyFile).
const KEY = /^[A-Za-z0-9_-]{32}$/;
export const SETUP_PATH = '/share/';
export const BROWSER_PENDING = "fetching through your PC's Chrome";
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

// The setup code for a bridge origin (as the phone reaches it) and its add-only key.
export function setupAddress(origin, key) {
  if (!KEY.test(String(key ?? ''))) throw new Error('setup: bad key');
  const parsed = parseSetup(`${origin}${SETUP_PATH}#key=${key}`);
  if (!parsed) throw new Error('setup: bad origin');
  return `${parsed.origin}${SETUP_PATH}#key=${key}`;
}

// A pasted setup code -> { origin, key }, or null. The same origin rule as the bookmark
// (bridge/reader-page.mjs bookmarkletOrigin): https, or http on this computer; no user name, password or
// query; the path is /share/ (or /share); the fragment carries key=<32 characters> and nothing that
// would make it ambiguous (a second key).
export function parseSetup(value) {
  const text = String(value ?? '').trim();
  if (!text || text.length > 2048) return null;
  let url;
  try { url = new URL(text); } catch { return null; }
  if (url.username || url.password || url.search) return null;
  if (url.pathname !== SETUP_PATH && url.pathname !== '/share') return null;
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOOPBACK.has(url.hostname))) return null;
  const fields = new URLSearchParams(url.hash.replace(/^#/, ''));
  const keys = fields.getAll('key');
  if (keys.length !== 1 || !KEY.test(keys[0])) return null;
  return { origin: url.origin, key: keys[0] };
}

// The host permission the extension asks for: the bridge's host on any port (Chrome match patterns
// without a port match every port; the path is ignored for host permissions).
export function hostPattern(origin) {
  const url = new URL(origin);
  return `${url.protocol}//${url.hostname}/*`;
}

// ---- Share payloads ------------------------------------------------------------------------------------
// Android apps fill the share sheet's fields differently (Chrome's docs: the url field is often empty on
// Android; the link is in text, sometimes in title): Chrome shares the title and the address as text;
// news apps share 'Headline https://...'; Reddit 'Title https://reddit.com/r/x/s/AbC'. sharedLink takes
// the url field when it holds an http(s) link, else the first http(s) link in text, else in title, and
// a title: the title field when it is not itself the link, else the text around the link. Null when
// there is no link. The link is kept as shared (a gift code or a token in the query stays).
// 2026-12-04 (worker paywall-share; the bridge logged '/api/reader/link 400 host=-'): more shapes give a link
// instead of nothing. Each field is searched for a web link first (url, text, title), then for an Android deep
// link that carries one (android-app://<package>/https/<host>/<path>; intent://<host>/<path>#Intent;scheme=https;
// ...;end), then for a bare 'www.' address. An http link becomes https (`upgraded: true`): the bridge fetches
// https only, and almost every site answers both. A short link (t.co, bit.ly, a reddit /s/ link) stays as it is:
// the bridge follows its redirects. A share with none of these (only words, or an app's own deep link such as
// app-name://story/123) gives null, and the share page says no web link was found and how to share from Chrome.
const LINK = /https?:\/\/[^\s<>"'`　-〿＀-￯]+/i;
// Punctuation that ends a sentence after a link ('Read this: https://example.org/a.').
const TRAILING = /[.,;:!?'"‘’“”»]+$/;

function firstLink(value) {
  if (typeof value !== 'string') return null;
  const match = LINK.exec(value);
  return match ? webLink(match[0]) : null;
}

// A matched address -> { url } (an http(s) link, punctuation after it removed), or null.
function webLink(found) {
  let candidate = found.replace(TRAILING, '');
  // A closing bracket ends the link only when the link has no opening one ('(see https://x.org/a)' vs
  // 'https://en.wikipedia.org/wiki/Tide_(disambiguation)').
  while (/[)\]]$/.test(candidate)) {
    const close = candidate.at(-1), open = close === ')' ? '(' : '[';
    if (candidate.split(open).length >= candidate.split(close).length) break;
    candidate = candidate.slice(0, -1).replace(TRAILING, '');
  }
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return { url: url.href };
  } catch {
    return null;
  }
}

// An Android deep link that carries a web address -> { url }, or null.
// android-app://com.example.news/https/www.example.org/story/1 -> https://www.example.org/story/1
// intent://www.example.org/story/1#Intent;scheme=https;package=com.example.news;end -> https://www.example.org/story/1
const ANDROID_APP = /android-app:\/\/[^/\s]+\/(https?)\/([^\s<>"'`]+)/i;
const INTENT = /intent:\/\/([^\s#<>"'`]+)#Intent;([^\s<>"'`]*)/i;
function deepLink(value) {
  if (typeof value !== 'string') return null;
  const app = ANDROID_APP.exec(value);
  if (app) return webLink(`${app[1]}://${app[2]}`);
  const intent = INTENT.exec(value);
  const scheme = intent && /(?:^|;)scheme=(https?)(?:;|$)/i.exec(intent[2])?.[1];
  return scheme ? webLink(`${scheme}://${intent[1]}`) : null;
}

// A bare 'www.' address in words ('Read www.example.org/story') -> { url } on https, or null.
const BARE = /(?:^|[\s(\[<"'“‘])(www\.[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/?#][^\s<>"'`]*)?)/i;
function bareLink(value) {
  const match = typeof value === 'string' ? BARE.exec(value) : null;
  return match ? webLink(`https://${match[1]}`) : null;
}

// Every kind of address sharedLink reads, for taking them out of the words around them.
const ANY_LINK = new RegExp(LINK.source.replace('https?:\\/\\/', '(?:https?:\\/\\/|android-app:\\/\\/|intent:\\/\\/|www\\.)'), 'i');
const ANY_LINKS = new RegExp(ANY_LINK.source, 'gi');

const oneLine = value => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();

// An http link as https (the bridge fetches https only). -> { url, upgraded? }
export function httpsLink(href) {
  const url = new URL(href);
  if (url.protocol !== 'http:') return { url: url.href };
  url.protocol = 'https:';
  return { url: url.href, upgraded: true };
}

export function sharedLink(payload) {
  const fields = payload && typeof payload === 'object' ? payload : {};
  const pick = name => (typeof fields[name] === 'string' ? fields[name] : '');
  const order = ['url', 'text', 'title'];
  const found = order.map(name => firstLink(pick(name))).find(Boolean)
    ?? order.map(name => deepLink(pick(name))).find(Boolean)
    ?? order.map(name => bareLink(pick(name))).find(Boolean);
  if (!found) return null;
  const title = oneLine(pick('title'));
  const titleIsLink = ANY_LINK.test(title);
  let name = title && !titleIsLink ? title : '';
  if (!name) {
    // The words around the link in text (or title), without any link and without separators left at either end.
    const around = oneLine(`${pick('text')} ${titleIsLink ? '' : title}`.replace(ANY_LINKS, ' '))
      .replace(/^[\s\-–—:|·]+|[\s\-–—:|·]+$/g, '');
    name = around.length >= 3 ? around : '';
  }
  return { ...httpsLink(found.url), title: name.slice(0, 200) };
}

// ---- Run inside the page (chrome.scripting.executeScript func) ----------------------------------------
// A copy of the page's DOM without `drop`, the same as the bookmark: -> { url, title, html }, or
// { error: 'https' } for a page that is not https, { error: 'big' } for more than `max` bytes.
// links (2026-12-07, extension 1.0.10): a News front-page / Chrome-feed job. The capture already waited for
// interactive + settled same-site links (or the budget); copy without the article-text / 'complete' gate.
export function copyPage(max, drop, browserSites, links) {
  var url = String(location.href);
  if (browserSites && url.startsWith('chrome-error:')) return { error: 'error page' };
  if (!/^https:/i.test(url)) return { error: 'https' };
  if (browserSites) {
    // This function is injected by value. Check again in the document itself in case a navigation raced the tab check.
    var page = new URL(url);
    if (page.port || page.username || page.password ||
        !browserSites.some(site => page.hostname === site || page.hostname.endsWith('.' + site))) return { error: 'refused' };
    var challenge = document.querySelector('#challenge-form, [id^="cf-chl-"]');
    var password = Array.from(document.querySelectorAll('input[type="password"]')).some(field => field.checkVisibility?.());
    if (challenge || password || /^(?:just a moment|attention required|access denied|verify (?:that )?you(?: are|'re) (?:a )?human|sign in|log in|login)(?:\b|$)/i.test(document.title.trim())) {
      return { error: 'login or challenge' };
    }
    // A committed document can be readable well before its media finishes loading.
    if (document.readyState === 'loading') return { error: 'not ready' };
    // An RSS or Atom feed (2026-12-07, extension 1.0.9): an XML document has no body text to wait for; its own XML text is the copy.
    if (/xml/i.test(String(document.contentType || '')) && document.readyState === 'complete') {
      var source = document.getElementById('webkit-xml-viewer-source-xml');
      var root = source && source.firstElementChild ? source.firstElementChild : document.documentElement;
      var xml = new XMLSerializer().serializeToString(root);
      if (new Blob([xml]).size > max) return { error: 'big' };
      return { url: url, title: String(document.title || ''), html: xml };
    }
    // Front page (links): interactive is enough; the poller scrolled lazy lists before calling.
    if (links) {
      if (!(document.body?.innerText ?? document.body?.textContent)?.trim() &&
          !(document.documentElement?.innerText ?? document.documentElement?.textContent)?.trim()) {
        return { error: 'not ready' };
      }
    } else {
      var textNodes = document.querySelectorAll('article p, [role="article"] p, [itemprop~="articleBody"]');
      var articleChars = Array.from(textNodes).reduce((chars, node) => chars + (node.innerText ?? node.textContent).trim().length, 0);
      var hasArticleText = articleChars >= 100;
      if (!hasArticleText && (document.readyState !== 'complete' || !(document.body?.innerText ?? document.body?.textContent)?.trim())) {
        return { error: 'not ready' };
      }
    }
  }
  var copy = document.documentElement.cloneNode(true);
  var found = copy.querySelectorAll(drop);
  for (var i = 0; i < found.length; i++) found[i].remove();
  var html = '<!DOCTYPE html>' + copy.outerHTML;
  if (new Blob([html]).size > max) return { error: 'big' };
  return { url: url, title: String(document.title || ''), html: html };
}

// The bookmark's note at the top of the page (no alert(): a dialog would block the page). `wait`: ms
// before it goes by itself; 0 keeps it until tapped.
export function showNote(text, wait) {
  var prior = document.getElementById('hud-desk-note');
  if (prior) prior.remove();
  var note = document.createElement('div');
  note.id = 'hud-desk-note';
  note.textContent = text;
  var s = note.style;
  s.position = 'fixed'; s.left = '8px'; s.right = '8px'; s.top = '8px'; s.zIndex = '2147483647';
  s.background = 'rgb(17,17,17)'; s.color = 'white'; s.font = '16px/1.4 sans-serif'; s.padding = '12px 14px';
  s.borderRadius = '8px'; s.whiteSpace = 'pre-wrap'; s.textAlign = 'left';
  note.onclick = function () { note.remove(); };
  (document.body || document.documentElement).appendChild(note);
  if (wait) setTimeout(function () { note.remove(); }, wait);
  return true;
}

// ---- Texts ---------------------------------------------------------------------------------------------
// sending, done, https, big, failed, added, notAdded: the bookmark's own wording (bridge/reader-page.mjs).
// partial, sendPage, sendPageExt, fetchFailed, stillFetching, noLinkHint (2026-12-04): a link's waited answer
// (POST /api/reader/link with wait) and a share with no web link.
// {0}: filled by format().
const TEXT = {
  en: {
    browserTitle: "Fetch through the PC's Chrome",
    browserPending: "Your PC's Chrome will open this link in a background tab.",
    browserOptions: "Set the domains on your phone under Settings > Reader > Send to HUD Desk. Allow each site below to open shared links in this Chrome profile in background tabs.",
    browserProfileHint: "Grant access to a site only in the Chrome profile where you’re signed in to it.",
    browserRefresh: "Refresh sites",
    browserEmpty: "No sites configured.",
    browserSitesUnavailable: "Could not get the sites from the bridge.",
    accessRemovedOne: "Removed access to 1 old address.",
    accessRemoved: "Removed access to {0} old addresses.",
    browserLastFailure: "Last Chrome fetch failure at {1} — {0}",
    browserAllow: "Allow site",
    browserAllowed: "Allowed",
    sending: 'Sending to HUD Desk…', done: 'Sent to HUD Desk.', https: 'Only https pages can be sent.',
    big: 'This page is over 5 MB. Copy the article text and paste it in the Reader card instead.',
    failed: 'HUD Desk did not take the page:', added: 'Added to HUD Desk', notAdded: 'Not added to HUD Desk',
    linkSent: 'Link sent to HUD Desk. Your PC is fetching it now.', linkFailed: 'HUD Desk did not take the link:',
    already: 'Already in HUD Desk', fetching: 'Your PC is fetching it now.',
    offline: 'HUD Desk did not answer. Is the PC on and connected to Tailscale?',
    refused: 'HUD Desk fetches public https sites only.',
    noLink: 'There is no web link in what was shared.',
    partial: 'Only the start came through (paywall).', sendPage: 'Open it in Chrome and use the Send to HUD Desk bookmark, or on the PC the extension\'s toolbar button, to send the page you can see.',
    sendPageExt: 'Open the link, then click the HUD Desk toolbar button (or Alt+Shift+H) to send the page you can see.', fetchFailed: 'Your PC could not get the article:',
    stillFetching: 'Your PC is still fetching it. It will be in the Reader when it is done.', noLinkHint: 'Some apps share only their own app link. Open the article in Chrome and share it from there.',
    extKey: 'The key was replaced. Paste the new setup code in this extension\'s options.',
    shareKey: 'The key was replaced. Open the new setup address from the HUD Desk phone page.',
    notSetUp: 'Set up first: paste the setup code in this extension\'s options.',
    noKey: 'This phone is not set up yet. Open the setup address from the HUD Desk phone page.',
    menuPage: 'Send this page to HUD Desk', menuLink: 'Send this link to HUD Desk',
    title: 'Send to HUD Desk', doneButton: 'Done', closeNote: 'You can close this window.',
    setupLink: 'Set up', save: 'Save', remove: 'Remove the key', removed: 'Removed. Nothing is sent until you paste a code again.',
    codeLabel: 'Setup code', badCode: 'This is not a setup code. Copy it again from the HUD Desk phone page.',
    keyNote: "The setup key can add pages and links, and list, claim and report pending Chrome jobs. It can’t read your Reader library.",
    current: 'Set up for {0}.', none: 'Not set up yet.',
    optIntro: 'Paste the setup code from the HUD Desk phone page (Settings > Reader > Send to HUD Desk > Desktop Chrome extension), or run npm run send:code on the PC.',
    optUse: 'Send the page: the toolbar button, Alt+Shift+H, or right-click > Send this page to HUD Desk. Send a link: right-click it > Send this link to HUD Desk.',
    optDenied: 'Chrome did not allow access to the bridge. Save again and choose Allow.',
    optWorks: 'Saved. The bridge answered and the key works.',
    optRefused: 'Saved, but the bridge refused the key. Copy a new setup code from the phone page.',
    optGate: 'Saved, but the bridge refused this address. Use the address shown on the phone page.',
    optNoAnswer: 'Saved, but the bridge did not answer. Check that the PC is on and connected to Tailscale.',
    shareReady: 'This phone is set up. In any app, tap Share and choose HUD Desk.',
    shareInstall: 'Open this page in Chrome, not in the Even app. In Chrome\'s menu, tap Add to home screen, then Install.',
    shareUse: 'Then, in any app (Reddit, a news app, Chrome), tap Share and choose HUD Desk. Your PC fetches the link.',
    shareSaved: 'Saved on this phone.',
    shareOther: 'This setup address is for another bridge. Open it from that address instead.',
    sharePaste: 'Or paste the setup address here:',
  },
  'zh-Hans': {
    browserTitle: "通过电脑上的 Chrome 获取",
    browserPending: "电脑上的 Chrome 将在后台标签页中打开此链接。",
    browserOptions: "在手机的设置 > 阅读 > 发送到 HUD Desk 中设置域名。在下方允许各网站，即可在此 Chrome 个人资料的后台标签页中打开分享的链接。",
    browserProfileHint: "只在已登录该网站的 Chrome 个人资料中授予访问权限。",
    browserRefresh: "刷新网站",
    browserEmpty: "尚未设置任何网站。",
    browserSitesUnavailable: "无法从桥接服务获取网站列表。",
    accessRemovedOne: "已移除对 1 个旧地址的访问权限。",
    accessRemoved: "已移除对 {0} 个旧地址的访问权限。",
    browserLastFailure: "Chrome 上次抓取失败时间为 {1}，错误代码为 {0}",
    browserAllow: "允许网站",
    browserAllowed: "已允许",
    sending: '正在发送到 HUD Desk…', done: '已发送到 HUD Desk。', https: '只能发送 https 页面。',
    big: '此页面超过 5 MB。请改为复制文章正文，粘贴到“阅读”卡片中。',
    failed: 'HUD Desk 未接收此页面:', added: '已添加到 HUD Desk', notAdded: '未添加到 HUD Desk',
    linkSent: '链接已发送到 HUD Desk。你的 PC 正在获取它。', linkFailed: 'HUD Desk 未接收此链接:',
    already: '已在 HUD Desk 中', fetching: '你的 PC 正在获取它。',
    offline: 'HUD Desk 没有响应。PC 是否已开机并连接到 Tailscale？',
    refused: 'HUD Desk 只获取公开的 https 网站。',
    noLink: '分享的内容中没有网页链接。',
    partial: '只获取到开头部分（付费墙）。', sendPage: '请在 Chrome 中打开它，使用“发送到 HUD Desk”书签；或在 PC 上点按扩展程序的工具栏按钮，发送你看到的页面。',
    sendPageExt: '请打开该链接，然后点按 HUD Desk 工具栏按钮（或 Alt+Shift+H），发送你看到的页面。', fetchFailed: '你的 PC 无法获取这篇文章:',
    stillFetching: '你的 PC 仍在获取它，完成后会出现在“阅读”中。', noLinkHint: '有些应用只分享它们自己的应用链接。请在 Chrome 中打开文章，再从那里分享。',
    extKey: '密钥已更换。请在此扩展程序的选项中粘贴新的设置代码。',
    shareKey: '密钥已更换。请从 HUD Desk 手机页面打开新的设置地址。',
    notSetUp: '请先设置：在此扩展程序的选项中粘贴设置代码。',
    noKey: '此手机尚未设置。请从 HUD Desk 手机页面打开设置地址。',
    menuPage: '将此页面发送到 HUD Desk', menuLink: '将此链接发送到 HUD Desk',
    title: '发送到 HUD Desk', doneButton: '完成', closeNote: '可以关闭此窗口。',
    setupLink: '设置', save: '保存', remove: '删除密钥', removed: '已删除。重新粘贴代码之前不会发送任何内容。',
    codeLabel: '设置代码', badCode: '这不是设置代码。请从 HUD Desk 手机页面重新复制。',
    keyNote: "设置密钥可以添加页面和链接，也可以列出、领取并报告待处理的 Chrome 任务。它无法读取你的阅读资料库。",
    current: '已为 {0} 设置。', none: '尚未设置。',
    optIntro: '粘贴 HUD Desk 手机页面上的设置代码（设置 > 阅读 > 发送到 HUD Desk > 桌面版 Chrome 扩展程序），或在 PC 上运行 npm run send:code。',
    optUse: '发送页面：工具栏按钮、Alt+Shift+H，或右键 > 将此页面发送到 HUD Desk。发送链接：右键点击链接 > 将此链接发送到 HUD Desk。',
    optDenied: 'Chrome 未允许访问 bridge。请再次保存并选择“允许”。',
    optWorks: '已保存。bridge 已响应，密钥有效。',
    optRefused: '已保存，但 bridge 拒绝了此密钥。请从手机页面复制新的设置代码。',
    optGate: '已保存，但 bridge 拒绝了此地址。请使用手机页面上显示的地址。',
    optNoAnswer: '已保存，但 bridge 没有响应。请检查 PC 是否已开机并连接到 Tailscale。',
    shareReady: '此手机已设置。在任意应用中点按“分享”，然后选择 HUD Desk。',
    shareInstall: '请在 Chrome 中打开此页面，而不是在 Even 应用中。在 Chrome 菜单中点按“添加到主屏幕”，然后点按“安装”。',
    shareUse: '之后在任意应用（Reddit、新闻应用、Chrome）中点按“分享”并选择 HUD Desk。你的 PC 会获取该链接。',
    shareSaved: '已保存在此手机上。',
    shareOther: '此设置地址属于另一个 bridge。请改从该地址打开。',
    sharePaste: '或在此粘贴设置地址：',
  },
  'zh-Hant': {
    browserTitle: "透過電腦上的 Chrome 擷取",
    browserPending: "電腦上的 Chrome 將在背景分頁開啟此連結。",
    browserOptions: "在手機的設定 > 閱讀 > 傳送到 HUD Desk 中設定網域。在下方允許各網站，即可在此 Chrome 設定檔的背景分頁開啟分享的連結。",
    browserProfileHint: "只在已登入該網站的 Chrome 設定檔中授予存取權限。",
    browserRefresh: "重新整理網站",
    browserEmpty: "尚未設定任何網站。",
    browserSitesUnavailable: "無法從橋接服務取得網站清單。",
    accessRemovedOne: "已移除對 1 個舊地址的存取權限。",
    accessRemoved: "已移除對 {0} 個舊地址的存取權限。",
    browserLastFailure: "Chrome 上次擷取失敗時間為 {1}，錯誤代碼為 {0}",
    browserAllow: "允許網站",
    browserAllowed: "已允許",
    sending: '正在傳送到 HUD Desk…', done: '已傳送到 HUD Desk。', https: '只能傳送 https 頁面。',
    big: '此頁面超過 5 MB。請改為複製文章內文，貼到「閱讀」卡片中。',
    failed: 'HUD Desk 未接收此頁面:', added: '已新增到 HUD Desk', notAdded: '未新增到 HUD Desk',
    linkSent: '連結已傳送到 HUD Desk。你的 PC 正在擷取。', linkFailed: 'HUD Desk 未接收此連結:',
    already: '已在 HUD Desk 中', fetching: '你的 PC 正在擷取。',
    offline: 'HUD Desk 沒有回應。PC 是否已開機並連上 Tailscale？',
    refused: 'HUD Desk 只擷取公開的 https 網站。',
    noLink: '分享的內容中沒有網頁連結。',
    partial: '只取得開頭部分（付費牆）。', sendPage: '請在 Chrome 中開啟它，使用「傳送到 HUD Desk」書籤；或在 PC 上按擴充功能的工具列按鈕，傳送你看到的頁面。',
    sendPageExt: '請開啟該連結，然後按 HUD Desk 工具列按鈕（或 Alt+Shift+H），傳送你看到的頁面。', fetchFailed: '你的 PC 無法擷取這篇文章:',
    stillFetching: '你的 PC 仍在擷取，完成後會出現在「閱讀」中。', noLinkHint: '有些 App 只分享自己的 App 連結。請在 Chrome 中開啟文章，再從那裡分享。',
    extKey: '金鑰已更換。請在此擴充功能的選項中貼上新的設定代碼。',
    shareKey: '金鑰已更換。請從 HUD Desk 手機頁面開啟新的設定網址。',
    notSetUp: '請先設定：在此擴充功能的選項中貼上設定代碼。',
    noKey: '此手機尚未設定。請從 HUD Desk 手機頁面開啟設定網址。',
    menuPage: '將此頁面傳送到 HUD Desk', menuLink: '將此連結傳送到 HUD Desk',
    title: '傳送到 HUD Desk', doneButton: '完成', closeNote: '可以關閉此視窗。',
    setupLink: '設定', save: '儲存', remove: '移除金鑰', removed: '已移除。再次貼上代碼之前不會傳送任何內容。',
    codeLabel: '設定代碼', badCode: '這不是設定代碼。請從 HUD Desk 手機頁面重新複製。',
    keyNote: "設定金鑰可以新增頁面和連結，也可以列出、領取待處理的 Chrome 工作並回報結果。它無法讀取你的閱讀資料庫。",
    current: '已為 {0} 設定。', none: '尚未設定。',
    optIntro: '貼上 HUD Desk 手機頁面上的設定代碼（設定 > 閱讀 > 傳送到 HUD Desk > 桌面版 Chrome 擴充功能），或在 PC 上執行 npm run send:code。',
    optUse: '傳送頁面：工具列按鈕、Alt+Shift+H，或按右鍵 > 將此頁面傳送到 HUD Desk。傳送連結：在連結上按右鍵 > 將此連結傳送到 HUD Desk。',
    optDenied: 'Chrome 未允許存取 bridge。請再次儲存並選擇「允許」。',
    optWorks: '已儲存。bridge 已回應，金鑰有效。',
    optRefused: '已儲存，但 bridge 拒絕了此金鑰。請從手機頁面複製新的設定代碼。',
    optGate: '已儲存，但 bridge 拒絕了此網址。請使用手機頁面上顯示的網址。',
    optNoAnswer: '已儲存，但 bridge 沒有回應。請確認 PC 已開機並連上 Tailscale。',
    shareReady: '此手機已設定。在任何 App 中輕觸「分享」，然後選擇 HUD Desk。',
    shareInstall: '請在 Chrome 中開啟此頁面，而不是在 Even App 中。在 Chrome 選單中輕觸「加到主畫面」，然後輕觸「安裝」。',
    shareUse: '之後在任何 App（Reddit、新聞 App、Chrome）中輕觸「分享」並選擇 HUD Desk。你的 PC 會擷取該連結。',
    shareSaved: '已儲存在此手機上。',
    shareOther: '此設定網址屬於另一個 bridge。請改從該網址開啟。',
    sharePaste: '或在此貼上設定網址：',
  },
  fr: {
    browserTitle: "Récupérer avec Chrome sur le PC",
    browserPending: "Chrome sur votre PC ouvrira ce lien dans un onglet en arrière-plan.",
    browserOptions: "Définissez les domaines sur le téléphone dans Réglages > Lecture > Envoyer à HUD Desk. Autorisez chaque site ci-dessous pour ouvrir les liens partagés dans des onglets en arrière-plan dans ce profil Chrome.",
    browserProfileHint: "Autorisez un site uniquement dans le profil Chrome où vous y êtes connecté.",
    browserRefresh: "Actualiser les sites",
    browserEmpty: "Aucun site configuré.",
    browserSitesUnavailable: "Impossible de récupérer les sites depuis le pont.",
    accessRemovedOne: "Accès retiré pour 1 ancienne adresse.",
    accessRemoved: "Accès retiré pour {0} anciennes adresses.",
    browserLastFailure: "Dernier échec de récupération dans Chrome le {1} — {0}",
    browserAllow: "Autoriser le site",
    browserAllowed: "Autorisé",
    sending: 'Envoi à HUD Desk…', done: 'Envoyé à HUD Desk.', https: 'Seules les pages https peuvent être envoyées.',
    big: 'Cette page dépasse 5 Mo. Copiez plutôt le texte de l\'article et collez-le dans la carte Lecture.',
    failed: 'HUD Desk n\'a pas pris la page :', added: 'Ajouté à HUD Desk', notAdded: 'Non ajouté à HUD Desk',
    linkSent: 'Lien envoyé à HUD Desk. Votre PC le récupère maintenant.', linkFailed: 'HUD Desk n\'a pas pris le lien :',
    already: 'Déjà dans HUD Desk', fetching: 'Votre PC le récupère maintenant.',
    offline: 'HUD Desk n\'a pas répondu. Le PC est-il allumé et connecté à Tailscale ?',
    refused: 'HUD Desk ne récupère que des sites https publics.',
    noLink: 'Le contenu partagé ne contient aucun lien web.',
    partial: 'Seul le début est arrivé (paywall).', sendPage: 'Ouvrez-le dans Chrome et utilisez le favori Envoyer à HUD Desk, ou sur le PC le bouton de l\'extension dans la barre d\'outils, pour envoyer la page que vous voyez.',
    sendPageExt: 'Ouvrez le lien, puis cliquez sur le bouton HUD Desk de la barre d\'outils (ou Alt+Maj+H) pour envoyer la page que vous voyez.', fetchFailed: 'Votre PC n\'a pas pu récupérer l\'article :',
    stillFetching: 'Votre PC le récupère encore. Il sera dans Lecture une fois terminé.', noLinkHint: 'Certaines apps ne partagent que leur propre lien d\'app. Ouvrez l\'article dans Chrome et partagez-le depuis Chrome.',
    extKey: 'La clé a été remplacée. Collez le nouveau code de configuration dans les options de cette extension.',
    shareKey: 'La clé a été remplacée. Ouvrez la nouvelle adresse de configuration depuis la page téléphone de HUD Desk.',
    notSetUp: 'Configurez d\'abord : collez le code de configuration dans les options de cette extension.',
    noKey: 'Ce téléphone n\'est pas encore configuré. Ouvrez l\'adresse de configuration depuis la page téléphone de HUD Desk.',
    menuPage: 'Envoyer cette page à HUD Desk', menuLink: 'Envoyer ce lien à HUD Desk',
    title: 'Envoyer à HUD Desk', doneButton: 'Terminé', closeNote: 'Vous pouvez fermer cette fenêtre.',
    setupLink: 'Configurer', save: 'Enregistrer', remove: 'Supprimer la clé', removed: 'Supprimée. Rien n\'est envoyé tant que vous ne collez pas de nouveau code.',
    codeLabel: 'Code de configuration', badCode: 'Ce n\'est pas un code de configuration. Copiez-le à nouveau depuis la page téléphone de HUD Desk.',
    keyNote: "La clé de configuration permet d’ajouter des pages et des liens, de lister et de prendre en charge les tâches Chrome en attente, puis d’en signaler le résultat. Elle ne permet pas de lire votre bibliothèque.",
    current: 'Configuré pour {0}.', none: 'Pas encore configuré.',
    optIntro: 'Collez le code de configuration de la page téléphone de HUD Desk (Réglages > Lecture > Envoyer à HUD Desk > Extension Chrome pour ordinateur), ou lancez npm run send:code sur le PC.',
    optUse: 'Envoyer la page : le bouton de la barre d\'outils, Alt+Maj+H, ou clic droit > Envoyer cette page à HUD Desk. Envoyer un lien : clic droit dessus > Envoyer ce lien à HUD Desk.',
    optDenied: 'Chrome n\'a pas autorisé l\'accès au bridge. Enregistrez à nouveau et choisissez Autoriser.',
    optWorks: 'Enregistré. Le bridge a répondu et la clé fonctionne.',
    optRefused: 'Enregistré, mais le bridge a refusé la clé. Copiez un nouveau code de configuration depuis la page téléphone.',
    optGate: 'Enregistré, mais le bridge a refusé cette adresse. Utilisez l\'adresse affichée sur la page téléphone.',
    optNoAnswer: 'Enregistré, mais le bridge n\'a pas répondu. Vérifiez que le PC est allumé et connecté à Tailscale.',
    shareReady: 'Ce téléphone est configuré. Dans n\'importe quelle app, touchez Partager et choisissez HUD Desk.',
    shareInstall: 'Ouvrez cette page dans Chrome, pas dans l\'app Even. Dans le menu de Chrome, touchez Ajouter à l\'écran d\'accueil, puis Installer.',
    shareUse: 'Ensuite, dans n\'importe quelle app (Reddit, une app d\'actualités, Chrome), touchez Partager et choisissez HUD Desk. Votre PC récupère le lien.',
    shareSaved: 'Enregistré sur ce téléphone.',
    shareOther: 'Cette adresse de configuration est celle d\'un autre bridge. Ouvrez-la plutôt depuis cette adresse.',
    sharePaste: 'Ou collez l\'adresse de configuration ici :',
  },
  de: {
    browserTitle: "Abruf über Chrome auf dem PC",
    browserPending: "Chrome auf deinem PC öffnet diesen Link in einem Hintergrundtab.",
    browserOptions: "Lege die Domains auf dem Telefon unter Einstellungen > Lesen > An HUD Desk senden fest. Erlaube die Websites hier, damit geteilte Links in diesem Chrome-Profil in Hintergrundtabs geöffnet werden.",
    browserProfileHint: "Erlaube den Zugriff auf eine Website nur in dem Chrome-Profil, in dem du dort angemeldet bist.",
    browserRefresh: "Websites aktualisieren",
    browserEmpty: "Keine Websites eingerichtet.",
    browserSitesUnavailable: "Die Websites konnten nicht von der Bridge geladen werden.",
    accessRemovedOne: "Zugriff auf 1 alte Adresse entfernt.",
    accessRemoved: "Zugriff auf {0} alte Adressen entfernt.",
    browserLastFailure: "Letzter Chrome-Abruffehler am {1} — {0}",
    browserAllow: "Website erlauben",
    browserAllowed: "Erlaubt",
    sending: 'Wird an HUD Desk gesendet…', done: 'An HUD Desk gesendet.', https: 'Nur https-Seiten können gesendet werden.',
    big: 'Diese Seite ist größer als 5 MB. Kopiere stattdessen den Artikeltext und füge ihn in der Karte „Lesen“ ein.',
    failed: 'HUD Desk hat die Seite nicht angenommen:', added: 'Zu HUD Desk hinzugefügt', notAdded: 'Nicht zu HUD Desk hinzugefügt',
    linkSent: 'Link an HUD Desk gesendet. Dein PC lädt ihn jetzt.', linkFailed: 'HUD Desk hat den Link nicht angenommen:',
    already: 'Schon in HUD Desk', fetching: 'Dein PC lädt ihn jetzt.',
    offline: 'HUD Desk hat nicht geantwortet. Ist der PC an und mit Tailscale verbunden?',
    refused: 'HUD Desk lädt nur öffentliche https-Websites.',
    noLink: 'Im Geteilten ist kein Weblink.',
    partial: 'Nur der Anfang ist angekommen (Paywall).', sendPage: 'Öffne ihn in Chrome und nutze das Lesezeichen „An HUD Desk senden“ oder am PC die Symbolleisten-Schaltfläche der Erweiterung, um die Seite zu senden, die du siehst.',
    sendPageExt: 'Öffne den Link und klicke dann auf die HUD-Desk-Schaltfläche in der Symbolleiste (oder Alt+Umschalt+H), um die Seite zu senden, die du siehst.', fetchFailed: 'Dein PC konnte den Artikel nicht laden:',
    stillFetching: 'Dein PC lädt ihn noch. Er erscheint in „Lesen“, sobald er fertig ist.', noLinkHint: 'Manche Apps teilen nur ihren eigenen App-Link. Öffne den Artikel in Chrome und teile ihn von dort.',
    extKey: 'Der Schlüssel wurde ersetzt. Füge den neuen Einrichtungscode in den Optionen dieser Erweiterung ein.',
    shareKey: 'Der Schlüssel wurde ersetzt. Öffne die neue Einrichtungsadresse von der HUD Desk-Telefonseite.',
    notSetUp: 'Erst einrichten: Füge den Einrichtungscode in den Optionen dieser Erweiterung ein.',
    noKey: 'Dieses Telefon ist noch nicht eingerichtet. Öffne die Einrichtungsadresse von der HUD Desk-Telefonseite.',
    menuPage: 'Diese Seite an HUD Desk senden', menuLink: 'Diesen Link an HUD Desk senden',
    title: 'An HUD Desk senden', doneButton: 'Fertig', closeNote: 'Du kannst dieses Fenster schließen.',
    setupLink: 'Einrichten', save: 'Speichern', remove: 'Schlüssel entfernen', removed: 'Entfernt. Nichts wird gesendet, bis du wieder einen Code einfügst.',
    codeLabel: 'Einrichtungscode', badCode: 'Das ist kein Einrichtungscode. Kopiere ihn noch einmal von der HUD Desk-Telefonseite.',
    keyNote: "Der Einrichtungsschlüssel kann Seiten und Links hinzufügen und ausstehende Chrome-Aufträge auflisten, übernehmen und melden. Er kann deine Lesebibliothek nicht lesen.",
    current: 'Eingerichtet für {0}.', none: 'Noch nicht eingerichtet.',
    optIntro: 'Füge den Einrichtungscode von der HUD Desk-Telefonseite ein (Optionen > Lesen > An HUD Desk senden > Chrome-Erweiterung für den Computer) oder führe npm run send:code auf dem PC aus.',
    optUse: 'Seite senden: die Schaltfläche in der Symbolleiste, Alt+Umschalt+H oder Rechtsklick > Diese Seite an HUD Desk senden. Link senden: Rechtsklick darauf > Diesen Link an HUD Desk senden.',
    optDenied: 'Chrome hat den Zugriff auf die Bridge nicht erlaubt. Speichere noch einmal und wähle Zulassen.',
    optWorks: 'Gespeichert. Die Bridge hat geantwortet und der Schlüssel funktioniert.',
    optRefused: 'Gespeichert, aber die Bridge hat den Schlüssel abgelehnt. Kopiere einen neuen Einrichtungscode von der Telefonseite.',
    optGate: 'Gespeichert, aber die Bridge hat diese Adresse abgelehnt. Verwende die Adresse auf der Telefonseite.',
    optNoAnswer: 'Gespeichert, aber die Bridge hat nicht geantwortet. Prüfe, ob der PC an und mit Tailscale verbunden ist.',
    shareReady: 'Dieses Telefon ist eingerichtet. Tippe in einer beliebigen App auf Teilen und wähle HUD Desk.',
    shareInstall: 'Öffne diese Seite in Chrome, nicht in der Even-App. Tippe im Chrome-Menü auf Zum Startbildschirm hinzufügen und dann auf Installieren.',
    shareUse: 'Tippe dann in einer beliebigen App (Reddit, eine Nachrichten-App, Chrome) auf Teilen und wähle HUD Desk. Dein PC lädt den Link.',
    shareSaved: 'Auf diesem Telefon gespeichert.',
    shareOther: 'Diese Einrichtungsadresse gehört zu einer anderen Bridge. Öffne sie stattdessen über diese Adresse.',
    sharePaste: 'Oder füge die Einrichtungsadresse hier ein:',
  },
  it: {
    browserTitle: "Recupera con Chrome sul PC",
    browserPending: "Chrome sul tuo PC aprirà questo link in una scheda in background.",
    browserOptions: "Imposta i domini sul telefono in Impostazioni > Lettura > Invia a HUD Desk. Consenti ogni sito qui sotto per aprire i link condivisi in schede in background in questo profilo Chrome.",
    browserProfileHint: "Concedi l’accesso a un sito solo nel profilo Chrome in cui hai effettuato l’accesso al sito.",
    browserRefresh: "Aggiorna siti",
    browserEmpty: "Nessun sito configurato.",
    browserSitesUnavailable: "Impossibile ottenere i siti dal bridge.",
    accessRemovedOne: "Accesso rimosso per 1 vecchio indirizzo.",
    accessRemoved: "Accesso rimosso per {0} vecchi indirizzi.",
    browserLastFailure: "Ultimo errore di recupero in Chrome del {1} — {0}",
    browserAllow: "Consenti sito",
    browserAllowed: "Consentito",
    sending: 'Invio a HUD Desk…', done: 'Inviato a HUD Desk.', https: 'Si possono inviare solo pagine https.',
    big: 'Questa pagina supera 5 MB. Copia invece il testo dell\'articolo e incollalo nella scheda Lettura.',
    failed: 'HUD Desk non ha accettato la pagina:', added: 'Aggiunto a HUD Desk', notAdded: 'Non aggiunto a HUD Desk',
    linkSent: 'Link inviato a HUD Desk. Il tuo PC lo sta scaricando.', linkFailed: 'HUD Desk non ha accettato il link:',
    already: 'Già in HUD Desk', fetching: 'Il tuo PC lo sta scaricando.',
    offline: 'HUD Desk non ha risposto. Il PC è acceso e connesso a Tailscale?',
    refused: 'HUD Desk scarica solo siti https pubblici.',
    noLink: 'Nel contenuto condiviso non c\'è un link web.',
    partial: 'È arrivato solo l\'inizio (paywall).', sendPage: 'Aprilo in Chrome e usa il segnalibro Invia a HUD Desk, oppure sul PC il pulsante dell\'estensione nella barra degli strumenti, per inviare la pagina che vedi.',
    sendPageExt: 'Apri il link, poi fai clic sul pulsante HUD Desk nella barra degli strumenti (o Alt+Maiusc+H) per inviare la pagina che vedi.', fetchFailed: 'Il tuo PC non è riuscito a scaricare l\'articolo:',
    stillFetching: 'Il tuo PC lo sta ancora scaricando. Sarà in Lettura quando avrà finito.', noLinkHint: 'Alcune app condividono solo il proprio link interno. Apri l\'articolo in Chrome e condividilo da lì.',
    extKey: 'La chiave è stata sostituita. Incolla il nuovo codice di configurazione nelle opzioni di questa estensione.',
    shareKey: 'La chiave è stata sostituita. Apri il nuovo indirizzo di configurazione dalla pagina telefono di HUD Desk.',
    notSetUp: 'Prima configura: incolla il codice di configurazione nelle opzioni di questa estensione.',
    noKey: 'Questo telefono non è ancora configurato. Apri l\'indirizzo di configurazione dalla pagina telefono di HUD Desk.',
    menuPage: 'Invia questa pagina a HUD Desk', menuLink: 'Invia questo link a HUD Desk',
    title: 'Invia a HUD Desk', doneButton: 'Fine', closeNote: 'Puoi chiudere questa finestra.',
    setupLink: 'Configura', save: 'Salva', remove: 'Rimuovi la chiave', removed: 'Rimossa. Non viene inviato nulla finché non incolli di nuovo un codice.',
    codeLabel: 'Codice di configurazione', badCode: 'Questo non è un codice di configurazione. Copialo di nuovo dalla pagina telefono di HUD Desk.',
    keyNote: "La chiave di configurazione permette di aggiungere pagine e link, elencare e prendere in carico le attività Chrome in attesa e segnalarne l’esito. Non può leggere la tua libreria.",
    current: 'Configurato per {0}.', none: 'Non ancora configurato.',
    optIntro: 'Incolla il codice di configurazione dalla pagina telefono di HUD Desk (Opzioni > Lettura > Invia a HUD Desk > Estensione Chrome per computer), oppure esegui npm run send:code sul PC.',
    optUse: 'Inviare la pagina: il pulsante nella barra degli strumenti, Alt+Maiusc+H, oppure clic destro > Invia questa pagina a HUD Desk. Inviare un link: clic destro sul link > Invia questo link a HUD Desk.',
    optDenied: 'Chrome non ha consentito l\'accesso al bridge. Salva di nuovo e scegli Consenti.',
    optWorks: 'Salvato. Il bridge ha risposto e la chiave funziona.',
    optRefused: 'Salvato, ma il bridge ha rifiutato la chiave. Copia un nuovo codice di configurazione dalla pagina telefono.',
    optGate: 'Salvato, ma il bridge ha rifiutato questo indirizzo. Usa l\'indirizzo mostrato sulla pagina telefono.',
    optNoAnswer: 'Salvato, ma il bridge non ha risposto. Controlla che il PC sia acceso e connesso a Tailscale.',
    shareReady: 'Questo telefono è configurato. In qualsiasi app, tocca Condividi e scegli HUD Desk.',
    shareInstall: 'Apri questa pagina in Chrome, non nell\'app Even. Nel menu di Chrome, tocca Aggiungi a schermata Home, poi Installa.',
    shareUse: 'Poi, in qualsiasi app (Reddit, un\'app di notizie, Chrome), tocca Condividi e scegli HUD Desk. Il tuo PC scarica il link.',
    shareSaved: 'Salvato su questo telefono.',
    shareOther: 'Questo indirizzo di configurazione è di un altro bridge. Aprilo invece da quell\'indirizzo.',
    sharePaste: 'Oppure incolla qui l\'indirizzo di configurazione:',
  },
  ja: {
    browserTitle: "PC の Chrome で取得",
    browserPending: "PC の Chrome がこのリンクをバックグラウンドのタブで開きます。",
    browserOptions: "スマートフォンの「設定 > リーダー > HUD Desk に送る」でドメインを設定してください。この Chrome プロファイルのバックグラウンドタブで共有リンクを開くには、以下のサイトを許可してください。",
    browserProfileHint: "サイトへのアクセスは、そのサイトにログインしている Chrome プロファイルでのみ許可してください。",
    browserRefresh: "サイトを更新",
    browserEmpty: "サイトが設定されていません。",
    browserSitesUnavailable: "ブリッジからサイト一覧を取得できませんでした。",
    accessRemovedOne: "以前のアドレス 1 件へのアクセス権を削除しました。",
    accessRemoved: "以前のアドレス {0} 件へのアクセス権を削除しました。",
    browserLastFailure: "Chrome での前回の取得失敗 {1} — {0}",
    browserAllow: "サイトを許可",
    browserAllowed: "許可済み",
    sending: 'HUD Desk に送信中…', done: 'HUD Desk に送りました。', https: '送れるのは https のページだけです。',
    big: 'このページは 5 MB を超えています。代わりに記事の本文をコピーして「リーダー」カードに貼り付けてください。',
    failed: 'HUD Desk はページを受け取りませんでした:', added: 'HUD Desk に追加しました', notAdded: 'HUD Desk に追加できませんでした',
    linkSent: 'リンクを HUD Desk に送りました。PC が今取得しています。', linkFailed: 'HUD Desk はリンクを受け取りませんでした:',
    already: 'すでに HUD Desk にあります', fetching: 'PC が今取得しています。',
    offline: 'HUD Desk から応答がありません。PC の電源が入っていて Tailscale に接続されていますか？',
    refused: 'HUD Desk が取得するのは公開されている https のサイトだけです。',
    noLink: '共有された内容にウェブのリンクがありません。',
    partial: '冒頭だけが届きました（有料記事）。', sendPage: 'Chrome で開いて「HUD Desk に送る」ブックマークを使うか、PC では拡張機能のツールバーボタンで、表示しているページを送ってください。',
    sendPageExt: 'リンクを開いてから、HUD Desk のツールバーボタン（または Alt+Shift+H）で、表示しているページを送ってください。', fetchFailed: 'PC が記事を取得できませんでした:',
    stillFetching: 'PC がまだ取得しています。終わると「リーダー」に入ります。', noLinkHint: 'アプリによっては自分のアプリ用リンクしか共有しません。記事を Chrome で開いて、そこから共有してください。',
    extKey: 'キーが置き換えられました。この拡張機能のオプションに新しい設定コードを貼り付けてください。',
    shareKey: 'キーが置き換えられました。HUD Desk のスマホ画面から新しい設定アドレスを開いてください。',
    notSetUp: '先に設定してください: この拡張機能のオプションに設定コードを貼り付けます。',
    noKey: 'このスマホはまだ設定されていません。HUD Desk のスマホ画面から設定アドレスを開いてください。',
    menuPage: 'このページを HUD Desk に送る', menuLink: 'このリンクを HUD Desk に送る',
    title: 'HUD Desk に送る', doneButton: '完了', closeNote: 'このウィンドウは閉じてかまいません。',
    setupLink: '設定', save: '保存', remove: 'キーを削除', removed: '削除しました。コードを貼り付け直すまで何も送りません。',
    codeLabel: '設定コード', badCode: '設定コードではありません。HUD Desk のスマホ画面からもう一度コピーしてください。',
    keyNote: "設定キーはページやリンクの追加、Chrome の保留中の処理の一覧表示・引き受け・結果報告に使えます。リーダーのライブラリは読み取れません。",
    current: '{0} 用に設定済みです。', none: 'まだ設定されていません。',
    optIntro: 'HUD Desk のスマホ画面の設定コードを貼り付けてください（設定 > リーダー > HUD Desk に送る > パソコンの Chrome 拡張機能）。PC で npm run send:code を実行しても表示されます。',
    optUse: 'ページを送る: ツールバーのボタン、Alt+Shift+H、または右クリック > このページを HUD Desk に送る。リンクを送る: リンクを右クリック > このリンクを HUD Desk に送る。',
    optDenied: 'Chrome が bridge へのアクセスを許可しませんでした。もう一度保存して「許可」を選んでください。',
    optWorks: '保存しました。bridge が応答し、キーは有効です。',
    optRefused: '保存しましたが、bridge がキーを拒否しました。スマホ画面から新しい設定コードをコピーしてください。',
    optGate: '保存しましたが、bridge がこのアドレスを拒否しました。スマホ画面に表示されるアドレスを使ってください。',
    optNoAnswer: '保存しましたが、bridge から応答がありません。PC の電源が入っていて Tailscale に接続されているか確認してください。',
    shareReady: 'このスマホは設定済みです。どのアプリでも「共有」をタップして HUD Desk を選んでください。',
    shareInstall: 'このページは Even アプリではなく Chrome で開いてください。Chrome のメニューで「ホーム画面に追加」をタップし、「インストール」をタップします。',
    shareUse: 'あとはどのアプリ（Reddit、ニュースアプリ、Chrome）でも「共有」をタップして HUD Desk を選ぶと、PC がリンクを取得します。',
    shareSaved: 'このスマホに保存しました。',
    shareOther: 'この設定アドレスは別の bridge のものです。そのアドレスから開いてください。',
    sharePaste: 'または、ここに設定アドレスを貼り付けます:',
  },
  ko: {
    browserTitle: "PC의 Chrome으로 가져오기",
    browserPending: "PC의 Chrome이 이 링크를 백그라운드 탭에서 엽니다.",
    browserOptions: "휴대폰의 설정 > 읽기 > HUD Desk로 보내기에서 도메인을 설정하세요. 이 Chrome 프로필의 백그라운드 탭에서 공유 링크를 열려면 아래에서 각 사이트를 허용하세요.",
    browserProfileHint: "사이트에 로그인한 Chrome 프로필에서만 해당 사이트의 액세스를 허용하세요.",
    browserRefresh: "사이트 새로고침",
    browserEmpty: "설정된 사이트가 없습니다.",
    browserSitesUnavailable: "브리지에서 사이트를 가져올 수 없습니다.",
    accessRemovedOne: "이전 주소 1개에 대한 접근 권한을 삭제했습니다.",
    accessRemoved: "이전 주소 {0}개에 대한 접근 권한을 삭제했습니다.",
    browserLastFailure: "최근 Chrome 가져오기 실패 {1} — {0}",
    browserAllow: "사이트 허용",
    browserAllowed: "허용됨",
    sending: 'HUD Desk로 보내는 중…', done: 'HUD Desk로 보냈습니다.', https: 'https 페이지만 보낼 수 있습니다.',
    big: '이 페이지는 5MB를 넘습니다. 대신 기사 본문을 복사해 "읽기" 카드에 붙여 넣으세요.',
    failed: 'HUD Desk가 페이지를 받지 않았습니다:', added: 'HUD Desk에 추가했습니다', notAdded: 'HUD Desk에 추가하지 못했습니다',
    linkSent: '링크를 HUD Desk로 보냈습니다. PC가 지금 가져오고 있습니다.', linkFailed: 'HUD Desk가 링크를 받지 않았습니다:',
    already: '이미 HUD Desk에 있습니다', fetching: 'PC가 지금 가져오고 있습니다.',
    offline: 'HUD Desk가 응답하지 않았습니다. PC가 켜져 있고 Tailscale에 연결되어 있나요?',
    refused: 'HUD Desk는 공개 https 사이트만 가져옵니다.',
    noLink: '공유한 내용에 웹 링크가 없습니다.',
    partial: '앞부분만 받았습니다(유료 기사).', sendPage: 'Chrome에서 열고 \'HUD Desk로 보내기\' 북마크를 쓰거나, PC에서는 확장 프로그램의 도구 모음 버튼으로 지금 보이는 페이지를 보내세요.',
    sendPageExt: '링크를 연 다음 HUD Desk 도구 모음 버튼(또는 Alt+Shift+H)을 눌러 지금 보이는 페이지를 보내세요.', fetchFailed: 'PC가 기사를 가져오지 못했습니다:',
    stillFetching: 'PC가 아직 가져오고 있습니다. 끝나면 "읽기"에 들어갑니다.', noLinkHint: '일부 앱은 자체 앱 링크만 공유합니다. Chrome에서 기사를 열고 거기서 공유하세요.',
    extKey: '키가 바뀌었습니다. 이 확장 프로그램의 옵션에 새 설정 코드를 붙여 넣으세요.',
    shareKey: '키가 바뀌었습니다. HUD Desk 휴대폰 화면에서 새 설정 주소를 여세요.',
    notSetUp: '먼저 설정하세요: 이 확장 프로그램의 옵션에 설정 코드를 붙여 넣습니다.',
    noKey: '이 휴대폰은 아직 설정되지 않았습니다. HUD Desk 휴대폰 화면에서 설정 주소를 여세요.',
    menuPage: '이 페이지를 HUD Desk로 보내기', menuLink: '이 링크를 HUD Desk로 보내기',
    title: 'HUD Desk로 보내기', doneButton: '완료', closeNote: '이 창은 닫아도 됩니다.',
    setupLink: '설정', save: '저장', remove: '키 삭제', removed: '삭제했습니다. 코드를 다시 붙여 넣을 때까지 아무것도 보내지 않습니다.',
    codeLabel: '설정 코드', badCode: '설정 코드가 아닙니다. HUD Desk 휴대폰 화면에서 다시 복사하세요.',
    keyNote: "설정 키는 페이지와 링크를 추가하고, 대기 중인 Chrome 작업을 나열하고 맡아 결과를 보고할 수 있습니다. 읽기 라이브러리를 읽을 수는 없습니다.",
    current: '{0}용으로 설정되었습니다.', none: '아직 설정되지 않았습니다.',
    optIntro: 'HUD Desk 휴대폰 화면의 설정 코드를 붙여 넣으세요(설정 > 읽기 > HUD Desk로 보내기 > 데스크톱 Chrome 확장 프로그램). PC에서 npm run send:code를 실행해도 됩니다.',
    optUse: '페이지 보내기: 도구 모음 버튼, Alt+Shift+H, 또는 오른쪽 클릭 > 이 페이지를 HUD Desk로 보내기. 링크 보내기: 링크를 오른쪽 클릭 > 이 링크를 HUD Desk로 보내기.',
    optDenied: 'Chrome이 bridge 접근을 허용하지 않았습니다. 다시 저장하고 허용을 선택하세요.',
    optWorks: '저장했습니다. bridge가 응답했고 키가 작동합니다.',
    optRefused: '저장했지만 bridge가 키를 거부했습니다. 휴대폰 화면에서 새 설정 코드를 복사하세요.',
    optGate: '저장했지만 bridge가 이 주소를 거부했습니다. 휴대폰 화면에 표시된 주소를 사용하세요.',
    optNoAnswer: '저장했지만 bridge가 응답하지 않았습니다. PC가 켜져 있고 Tailscale에 연결되어 있는지 확인하세요.',
    shareReady: '이 휴대폰은 설정되었습니다. 어느 앱에서든 공유를 탭하고 HUD Desk를 선택하세요.',
    shareInstall: '이 페이지를 Even 앱이 아닌 Chrome에서 여세요. Chrome 메뉴에서 홈 화면에 추가를 탭한 다음 설치를 탭합니다.',
    shareUse: '그다음 어느 앱(Reddit, 뉴스 앱, Chrome)에서든 공유를 탭하고 HUD Desk를 선택하세요. PC가 링크를 가져옵니다.',
    shareSaved: '이 휴대폰에 저장했습니다.',
    shareOther: '이 설정 주소는 다른 bridge의 주소입니다. 그 주소에서 여세요.',
    sharePaste: '또는 여기에 설정 주소를 붙여 넣으세요:',
  },
  es: {
    browserTitle: "Obtener con Chrome en el PC",
    browserPending: "Chrome en tu PC abrirá este enlace en una pestaña en segundo plano.",
    browserOptions: "Configura los dominios en el teléfono en Ajustes > Lectura > Enviar a HUD Desk. Autoriza abajo cada sitio para abrir enlaces compartidos en pestañas en segundo plano en este perfil de Chrome.",
    browserProfileHint: "Concede acceso a un sitio solo en el perfil de Chrome en el que hayas iniciado sesión en ese sitio.",
    browserRefresh: "Actualizar sitios",
    browserEmpty: "No hay sitios configurados.",
    browserSitesUnavailable: "No se pudieron obtener los sitios del puente.",
    accessRemovedOne: "Se retiró el acceso a 1 dirección antigua.",
    accessRemoved: "Se retiró el acceso a {0} direcciones antiguas.",
    browserLastFailure: "Último error de recuperación en Chrome del {1} — {0}",
    browserAllow: "Autorizar sitio",
    browserAllowed: "Autorizado",
    sending: 'Enviando a HUD Desk…', done: 'Enviado a HUD Desk.', https: 'Solo se pueden enviar páginas https.',
    big: 'Esta página supera los 5 MB. Copia el texto del artículo y pégalo en la tarjeta Lectura.',
    failed: 'HUD Desk no aceptó la página:', added: 'Añadido a HUD Desk', notAdded: 'No se añadió a HUD Desk',
    linkSent: 'Enlace enviado a HUD Desk. Tu PC lo está descargando.', linkFailed: 'HUD Desk no aceptó el enlace:',
    already: 'Ya está en HUD Desk', fetching: 'Tu PC lo está descargando.',
    offline: 'HUD Desk no respondió. ¿Está el PC encendido y conectado a Tailscale?',
    refused: 'HUD Desk solo descarga sitios https públicos.',
    noLink: 'Lo que se compartió no tiene ningún enlace web.',
    partial: 'Solo llegó el principio (muro de pago).', sendPage: 'Ábrelo en Chrome y usa el marcador Enviar a HUD Desk, o en el PC el botón de la extensión en la barra de herramientas, para enviar la página que ves.',
    sendPageExt: 'Abre el enlace y luego haz clic en el botón de HUD Desk de la barra de herramientas (o Alt+Mayús+H) para enviar la página que ves.', fetchFailed: 'Tu PC no pudo obtener el artículo:',
    stillFetching: 'Tu PC todavía lo está descargando. Estará en Lectura cuando termine.', noLinkHint: 'Algunas apps solo comparten su propio enlace de app. Abre el artículo en Chrome y compártelo desde allí.',
    extKey: 'La clave se sustituyó. Pega el código de configuración nuevo en las opciones de esta extensión.',
    shareKey: 'La clave se sustituyó. Abre la dirección de configuración nueva desde la página del teléfono de HUD Desk.',
    notSetUp: 'Configura primero: pega el código de configuración en las opciones de esta extensión.',
    noKey: 'Este teléfono aún no está configurado. Abre la dirección de configuración desde la página del teléfono de HUD Desk.',
    menuPage: 'Enviar esta página a HUD Desk', menuLink: 'Enviar este enlace a HUD Desk',
    title: 'Enviar a HUD Desk', doneButton: 'Listo', closeNote: 'Puedes cerrar esta ventana.',
    setupLink: 'Configurar', save: 'Guardar', remove: 'Quitar la clave', removed: 'Quitada. No se envía nada hasta que pegues un código de nuevo.',
    codeLabel: 'Código de configuración', badCode: 'No es un código de configuración. Cópialo de nuevo desde la página del teléfono de HUD Desk.',
    keyNote: "La clave de configuración permite añadir páginas y enlaces, y listar, reclamar y notificar tareas pendientes de Chrome. No permite leer tu biblioteca de Lectura.",
    current: 'Configurado para {0}.', none: 'Aún no está configurado.',
    optIntro: 'Pega el código de configuración de la página del teléfono de HUD Desk (Ajustes > Lectura > Enviar a HUD Desk > Extensión de Chrome para ordenador), o ejecuta npm run send:code en el PC.',
    optUse: 'Enviar la página: el botón de la barra de herramientas, Alt+Mayús+H, o clic derecho > Enviar esta página a HUD Desk. Enviar un enlace: clic derecho sobre él > Enviar este enlace a HUD Desk.',
    optDenied: 'Chrome no permitió el acceso al bridge. Guarda de nuevo y elige Permitir.',
    optWorks: 'Guardado. El bridge respondió y la clave funciona.',
    optRefused: 'Guardado, pero el bridge rechazó la clave. Copia un código de configuración nuevo desde la página del teléfono.',
    optGate: 'Guardado, pero el bridge rechazó esta dirección. Usa la dirección que muestra la página del teléfono.',
    optNoAnswer: 'Guardado, pero el bridge no respondió. Comprueba que el PC esté encendido y conectado a Tailscale.',
    shareReady: 'Este teléfono está configurado. En cualquier app, toca Compartir y elige HUD Desk.',
    shareInstall: 'Abre esta página en Chrome, no en la app de Even. En el menú de Chrome, toca Añadir a pantalla de inicio y luego Instalar.',
    shareUse: 'Después, en cualquier app (Reddit, una app de noticias, Chrome), toca Compartir y elige HUD Desk. Tu PC descarga el enlace.',
    shareSaved: 'Guardado en este teléfono.',
    shareOther: 'Esta dirección de configuración es de otro bridge. Ábrela desde esa dirección.',
    sharePaste: 'O pega aquí la dirección de configuración:',
  },
};
export const LANGS = Object.keys(TEXT);
export const textFor = lang => TEXT[lang] ?? TEXT.en;
export const format = (template, ...values) => String(template).replace(/\{(\d)\}/g, (_, i) => String(values[Number(i)] ?? ''));

// The first of the browser's languages (navigator.languages, chrome.i18n.getUILanguage()) that HUD Desk
// speaks: Chinese by script or region (Hant: Taiwan, Hong Kong, Macau), the others by their first subtag.
export function pickLang(languages) {
  for (const tag of Array.isArray(languages) ? languages : [languages]) {
    const lower = String(tag ?? '').toLowerCase();
    if (lower.startsWith('zh')) return /hant|-tw|-hk|-mo/.test(lower) ? 'zh-Hant' : 'zh-Hans';
    const base = lower.split(/[-_]/)[0];
    if (TEXT[base]) return base;
  }
  return 'en';
}
