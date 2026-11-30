// HUD Desk Reader, 'Send to HUD Desk' (Eugene, 2026-11-30). A bookmark in the phone's Chrome sends the
// page Eugene is looking at (a New York Times gift link, an archive.today snapshot he opened after
// passing its check himself) to the Reader. The human passes any check in his own browser; the
// browser sends what it already shows. Nothing here automates, solves or routes around a CAPTCHA.
//
// The bookmark carries an ADD-ONLY key: a separate random secret (not the bridge token) that the page
// routes accept and nothing else does. A bookmark can sync to a Google account, so the key in it must
// not open anything but "add a page". It lives in the Reader library (.local/reader/page-key, mode
// 600), is made on first use (GET /api/reader/bookmarklet) and replaced on request (POST, 'New key':
// every older bookmark then stops working).
//
// The bookmark first tries fetch (CORS + Private Network Access preflights, bridge/server.mjs); a
// site whose Content-Security-Policy connect-src blocks that gets a form POST in a new tab instead
// (POST /api/reader/page-form, the result page below). A site whose CSP also sets form-action blocks
// both: the bookmark then says so and asks for the text to be pasted on the phone page.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

// The rendered page's HTML, after the bookmark drops scripts, styles and media.
export const MAX_PAGE_HTML_BYTES = 5 * 1024 * 1024;
// A JSON body: the HTML plus JSON escaping (quotes, line breaks, control characters).
export const MAX_PAGE_BODY_BYTES = 8 * 1024 * 1024;
// A form body: URL-encoding turns every non-ASCII byte into three bytes (%XX).
export const MAX_PAGE_FORM_BYTES = 20 * 1024 * 1024;
const KEY = /^[A-Za-z0-9_-]{32}$/;

// The add-only key, in `file`. get() makes one if there is none; replace() makes a new one; check()
// compares in constant time and never makes one. Calls are serialised, so two quick 'New key' taps
// cannot leave the file and the memory copy apart.
export function createPageKey(file) {
  let cached; // undefined: not read yet; null: no key; a string: the key
  let queue = Promise.resolve();
  const serial = job => { const run = queue.then(job, job); queue = run.catch(() => {}); return run; };
  async function read() {
    try {
      const value = (await readFile(file, 'utf8')).trim();
      return KEY.test(value) ? value : null;
    } catch (error) {
      if (error?.code === 'ENOENT') return null;
      throw error;
    }
  }
  async function write() {
    const key = randomBytes(24).toString('base64url');
    await mkdir(dirname(file), { recursive: true });
    const temporary = `${file}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
    try {
      await writeFile(temporary, key, { mode: 0o600 });
      // rename replaces an existing key file (on Windows too): there is never a moment without one.
      await rename(temporary, file);
    } finally {
      await rm(temporary, { force: true }).catch(() => {});
    }
    return key;
  }
  const current = async () => (cached === undefined ? (cached = await read()) : cached);
  return {
    get: () => serial(async () => (await current()) ?? (cached = await write())),
    replace: () => serial(async () => (cached = await write())),
    async check(candidate) {
      if (typeof candidate !== 'string' || !KEY.test(candidate)) return false;
      const key = await serial(current);
      return !!key && timingSafeEqual(Buffer.from(candidate), Buffer.from(key));
    },
  };
}

// The bookmark's messages and the form's result page, in the app's nine languages (agent
// translations, native review pending). `reader` is the app's own name for the Reader card.
const TEXT = {
  en: { reader: 'Reader', sending: 'Sending to HUD Desk…', done: 'Sent to HUD Desk.', form: 'Sending to HUD Desk in a new tab…',
    blocked: 'This site does not let pages be sent. Select the article text, copy it, and paste it in the Reader card of the HUD Desk phone page.',
    failed: 'HUD Desk did not take the page:', key: 'This bookmark\'s key was replaced. Copy the new code from the Reader card of the HUD Desk phone page.',
    https: 'Only https pages can be sent.', big: 'This page is over 5 MB. Copy the article text and paste it in the Reader card instead.',
    added: 'Added to HUD Desk', addedNote: 'You can close this tab.', notAdded: 'Not added to HUD Desk' },
  'zh-Hans': { reader: '阅读', sending: '正在发送到 HUD Desk…', done: '已发送到 HUD Desk。', form: '正在新标签页中发送到 HUD Desk…',
    blocked: '此网站不允许发送页面。请选中文章正文，复制后粘贴到 HUD Desk 手机页面的“阅读”卡片中。',
    failed: 'HUD Desk 未接收此页面:', key: '此书签的密钥已更换。请从 HUD Desk 手机页面的“阅读”卡片复制新代码。',
    https: '只能发送 https 页面。', big: '此页面超过 5 MB。请改为复制文章正文，粘贴到“阅读”卡片中。',
    added: '已添加到 HUD Desk', addedNote: '可以关闭此标签页。', notAdded: '未添加到 HUD Desk' },
  'zh-Hant': { reader: '閱讀', sending: '正在傳送到 HUD Desk…', done: '已傳送到 HUD Desk。', form: '正在新分頁中傳送到 HUD Desk…',
    blocked: '此網站不允許傳送頁面。請選取文章內文，複製後貼到 HUD Desk 手機頁面的「閱讀」卡片中。',
    failed: 'HUD Desk 未接收此頁面:', key: '此書籤的金鑰已更換。請從 HUD Desk 手機頁面的「閱讀」卡片複製新程式碼。',
    https: '只能傳送 https 頁面。', big: '此頁面超過 5 MB。請改為複製文章內文，貼到「閱讀」卡片中。',
    added: '已新增到 HUD Desk', addedNote: '可以關閉此分頁。', notAdded: '未新增到 HUD Desk' },
  fr: { reader: 'Lecture', sending: 'Envoi à HUD Desk…', done: 'Envoyé à HUD Desk.', form: 'Envoi à HUD Desk dans un nouvel onglet…',
    blocked: 'Ce site ne permet pas d\'envoyer des pages. Sélectionnez le texte de l\'article, copiez-le et collez-le dans la carte Lecture de la page téléphone de HUD Desk.',
    failed: 'HUD Desk n\'a pas pris la page :', key: 'La clé de ce favori a été remplacée. Copiez le nouveau code depuis la carte Lecture de la page téléphone de HUD Desk.',
    https: 'Seules les pages https peuvent être envoyées.', big: 'Cette page dépasse 5 Mo. Copiez plutôt le texte de l\'article et collez-le dans la carte Lecture.',
    added: 'Ajouté à HUD Desk', addedNote: 'Vous pouvez fermer cet onglet.', notAdded: 'Non ajouté à HUD Desk' },
  de: { reader: 'Lesen', sending: 'Wird an HUD Desk gesendet…', done: 'An HUD Desk gesendet.', form: 'Wird in einem neuen Tab an HUD Desk gesendet…',
    blocked: 'Diese Website lässt das Senden nicht zu. Markiere den Artikeltext, kopiere ihn und füge ihn in der Karte „Lesen“ der HUD Desk-Telefonseite ein.',
    failed: 'HUD Desk hat die Seite nicht angenommen:', key: 'Der Schlüssel dieses Lesezeichens wurde ersetzt. Kopiere den neuen Code aus der Karte „Lesen“ der HUD Desk-Telefonseite.',
    https: 'Nur https-Seiten können gesendet werden.', big: 'Diese Seite ist größer als 5 MB. Kopiere stattdessen den Artikeltext und füge ihn in der Karte „Lesen“ ein.',
    added: 'Zu HUD Desk hinzugefügt', addedNote: 'Du kannst diesen Tab schließen.', notAdded: 'Nicht zu HUD Desk hinzugefügt' },
  it: { reader: 'Lettura', sending: 'Invio a HUD Desk…', done: 'Inviato a HUD Desk.', form: 'Invio a HUD Desk in una nuova scheda…',
    blocked: 'Questo sito non consente di inviare pagine. Seleziona il testo dell\'articolo, copialo e incollalo nella scheda Lettura della pagina telefono di HUD Desk.',
    failed: 'HUD Desk non ha accettato la pagina:', key: 'La chiave di questo segnalibro è stata sostituita. Copia il nuovo codice dalla scheda Lettura della pagina telefono di HUD Desk.',
    https: 'Si possono inviare solo pagine https.', big: 'Questa pagina supera 5 MB. Copia invece il testo dell\'articolo e incollalo nella scheda Lettura.',
    added: 'Aggiunto a HUD Desk', addedNote: 'Puoi chiudere questa scheda.', notAdded: 'Non aggiunto a HUD Desk' },
  ja: { reader: 'リーダー', sending: 'HUD Desk に送信中…', done: 'HUD Desk に送りました。', form: '新しいタブで HUD Desk に送信中…',
    blocked: 'このサイトはページの送信を許可していません。記事の本文を選択してコピーし、HUD Desk のスマホ画面の「リーダー」カードに貼り付けてください。',
    failed: 'HUD Desk はページを受け取りませんでした:', key: 'このブックマークのキーは置き換えられました。HUD Desk のスマホ画面の「リーダー」カードから新しいコードをコピーしてください。',
    https: '送れるのは https のページだけです。', big: 'このページは 5 MB を超えています。代わりに記事の本文をコピーして「リーダー」カードに貼り付けてください。',
    added: 'HUD Desk に追加しました', addedNote: 'このタブは閉じてかまいません。', notAdded: 'HUD Desk に追加できませんでした' },
  ko: { reader: '읽기', sending: 'HUD Desk로 보내는 중…', done: 'HUD Desk로 보냈습니다.', form: '새 탭에서 HUD Desk로 보내는 중…',
    blocked: '이 사이트는 페이지 보내기를 허용하지 않습니다. 기사 본문을 선택해 복사한 다음 HUD Desk 휴대폰 화면의 "읽기" 카드에 붙여 넣으세요.',
    failed: 'HUD Desk가 페이지를 받지 않았습니다:', key: '이 북마크의 키가 바뀌었습니다. HUD Desk 휴대폰 화면의 "읽기" 카드에서 새 코드를 복사하세요.',
    https: 'https 페이지만 보낼 수 있습니다.', big: '이 페이지는 5MB를 넘습니다. 대신 기사 본문을 복사해 "읽기" 카드에 붙여 넣으세요.',
    added: 'HUD Desk에 추가했습니다', addedNote: '이 탭은 닫아도 됩니다.', notAdded: 'HUD Desk에 추가하지 못했습니다' },
  es: { reader: 'Lectura', sending: 'Enviando a HUD Desk…', done: 'Enviado a HUD Desk.', form: 'Enviando a HUD Desk en una pestaña nueva…',
    blocked: 'Este sitio no permite enviar páginas. Selecciona el texto del artículo, cópialo y pégalo en la tarjeta Lectura de la página del teléfono de HUD Desk.',
    failed: 'HUD Desk no aceptó la página:', key: 'La clave de este marcador se sustituyó. Copia el código nuevo desde la tarjeta Lectura de la página del teléfono de HUD Desk.',
    https: 'Solo se pueden enviar páginas https.', big: 'Esta página supera los 5 MB. Copia el texto del artículo y pégalo en la tarjeta Lectura.',
    added: 'Añadido a HUD Desk', addedNote: 'Puedes cerrar esta pestaña.', notAdded: 'No se añadió a HUD Desk' },
};
export const PAGE_LANGS = Object.keys(TEXT);
export const pageText = lang => TEXT[lang] ?? TEXT.en;

// A JavaScript string literal of plain ASCII with no '%' and no '#': a bookmark's URL is
// percent-decoded before it runs (a literal '%41' would turn into 'A'), and Chrome may treat '#' as
// the start of a fragment. Everything else outside printable ASCII is a \u escape.
export function asciiLiteral(value) {
  let out = '"';
  for (const ch of String(value)) {
    for (let i = 0; i < ch.length; i++) {
      const code = ch.charCodeAt(i);
      if (ch[i] === '"' || ch[i] === '\\') out += `\\${ch[i]}`;
      else if (code < 0x20 || code > 0x7e || ch[i] === '%' || ch[i] === '#') out += `\\u${code.toString(16).padStart(4, '0')}`;
      else out += ch[i];
    }
  }
  return `${out}"`;
}

// The bookmark's code, as it runs in the page (sloppy mode, ES5, so any Chrome runs it). Written
// without comments and with a semicolon or a brace at every line end: bookmarkletCode() joins the
// lines into one (a bookmark URL has no line breaks). No '%' and no '#' anywhere (see asciiLiteral).
// What it does:
// - one send at a time (a double tap on the bookmark);
// - refuses a page that is not https;
// - copies the page's DOM, drops scripts (but JSON-LD metadata, which Readability reads for the title
//   and byline), styles, frames and media, and refuses more than 5 MB;
// - fetch with the key in the Authorization header; a network failure (the page's CSP connect-src,
//   no route to the PC) falls back to a form POST in a new tab, whose CSP form-action violation, if
//   the page has one, is reported as 'paste the text instead'. The tab is opened first with
//   window.open and closed again on that violation: a form with target _blank alone left an empty
//   tab behind when form-action blocked it (Chrome, local check 2026-11-30);
// - a note at the top of the page (no alert(): a dialog would block the page) says what happened.
/* eslint-disable */
function hudDeskSend(O, K, L, M) {
  var w = window, d = document;
  if (w.hudDeskSending) { return; }
  w.hudDeskSending = 1;
  var finish = function () { w.hudDeskSending = 0; };
  var old = d.getElementById('hud-desk-note');
  if (old) { old.remove(); }
  var say = function (text, wait) {
    var prior = d.getElementById('hud-desk-note');
    if (prior) { prior.remove(); }
    var n = d.createElement('div');
    n.id = 'hud-desk-note';
    n.textContent = text;
    var s = n.style;
    s.position = 'fixed'; s.left = '8px'; s.right = '8px'; s.top = '8px'; s.zIndex = '2147483647';
    s.background = 'rgb(17,17,17)'; s.color = 'white'; s.font = '16px/1.4 sans-serif'; s.padding = '12px 14px';
    s.borderRadius = '8px'; s.whiteSpace = 'pre-wrap'; s.textAlign = 'left';
    n.onclick = function () { n.remove(); };
    (d.body || d.documentElement).appendChild(n);
    if (wait) { setTimeout(function () { n.remove(); }, wait); }
  };
  var url = String(location.href);
  if (!/^https:/i.test(url)) { say(M.https, 8000); finish(); return; }
  var copy = d.documentElement.cloneNode(true);
  var drop = copy.querySelectorAll('script:not([type="application/ld+json"]),style,noscript,iframe,frame,svg,template,link,object,embed,canvas,video,audio');
  for (var i = 0; i < drop.length; i++) { drop[i].remove(); }
  var html = '<!DOCTYPE html>' + copy.outerHTML;
  var title = String(d.title || '');
  if (new Blob([html]).size > 5242880) { say(M.big); finish(); return; }
  say(M.sending);
  var viaForm = function () {
    var tab = null;
    try { tab = w.open('', 'hud-desk-send'); } catch (e) { tab = null; }
    var f = d.createElement('form');
    f.method = 'post'; f.action = O + '/api/reader/page-form'; f.target = tab ? 'hud-desk-send' : '_blank';
    f.acceptCharset = 'utf-8'; f.enctype = 'application/x-www-form-urlencoded';
    var add = function (k, v) { var x = d.createElement('input'); x.type = 'hidden'; x.name = k; x.value = v; f.appendChild(x); };
    add('key', K); add('url', url); add('title', title); add('html', html); add('lang', L);
    f.style.display = 'none';
    var blocked = function (e) {
      if (/form-action/.test(String(e.effectiveDirective || e.violatedDirective || ''))) {
        say(M.blocked);
        if (tab) { try { tab.close(); } catch (x) { tab = null; } }
      }
    };
    d.addEventListener('securitypolicyviolation', blocked);
    setTimeout(function () { d.removeEventListener('securitypolicyviolation', blocked); }, 5000);
    (d.body || d.documentElement).appendChild(f);
    say(M.form, 8000);
    try { f.submit(); } catch (e) { say(M.blocked); }
    f.remove();
    finish();
  };
  var sent;
  try {
    sent = fetch(O + '/api/reader/page', { method: 'POST', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: { authorization: 'Bearer ' + K, 'content-type': 'application/json' }, body: JSON.stringify({ url: url, title: title, html: html }) });
  } catch (e) { viaForm(); return; }
  sent.then(function (r) {
    return r.json().catch(function () { return {}; }).then(function (a) {
      if (r.ok && a.ok) { say(M.done + (a.title ? '\n' + a.title : ''), 6000); }
      else if (a.error === 'unauthorized') { say(M.key); }
      else { say(M.failed + ' ' + (a.error || r.status)); }
      finish();
    });
  }, function () { viaForm(); });
}
/* eslint-enable */

// The bookmark for a bridge `origin` (as the phone reaches it) and `key`, with its messages in
// `lang`. One line: 'javascript:(function hudDeskSend(...){...})(origin, key, lang, messages);'.
export function bookmarkletCode({ origin, key, lang }) {
  const text = pageText(lang);
  const messages = ['sending', 'done', 'form', 'blocked', 'failed', 'key', 'https', 'big']
    .map(name => `${name}:${asciiLiteral(text[name])}`).join(',');
  const source = hudDeskSend.toString().split('\n').map(row => row.trim()).join('');
  const code = `(${source})(${asciiLiteral(origin)},${asciiLiteral(key)},${asciiLiteral(TEXT[lang] ? lang : 'en')},{${messages}});`;
  if (/[%#\n\r]/.test(code) || /[^\x20-\x7e]/.test(code)) throw new Error('bookmarklet: unsafe character');
  return `javascript:${code}`;
}

const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// The small page the form fallback opens in a new tab: added (with the document's title) or not
// (with the reason). No script; its own CSP allows nothing but its inline style.
export const RESULT_PAGE_CSP = "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
export function resultPage({ ok, title = '', reason = '', lang }) {
  const text = pageText(lang);
  const heading = ok ? text.added : text.notAdded;
  const detail = ok ? [title, text.addedNote] : [reason === 'unauthorized' ? text.key : `${text.failed} ${reason}`];
  return `<!DOCTYPE html><html lang="${escapeHtml(TEXT[lang] ? lang : 'en')}"><head><meta charset="utf-8">` +
    '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>HUD Desk</title>' +
    '<style>body{font:18px/1.5 system-ui,sans-serif;background:#111;color:#eee;margin:0;padding:24px}h1{font-size:22px;margin:0 0 12px}p{color:#bbb;overflow-wrap:anywhere}</style>' +
    `</head><body><h1>${escapeHtml(heading)}</h1>${detail.filter(Boolean).map(line => `<p>${escapeHtml(line)}</p>`).join('')}</body></html>`;
}

// The bridge origin a bookmark may point at: https with no path, or http on this PC (the local
// check page). `allowedHost(host)` is the bridge's private-host gate. Null when refused.
export function bookmarkletOrigin(value, allowedHost = () => true) {
  let url;
  try { url = new URL(String(value ?? '')); } catch { return null; }
  if (url.username || url.password || url.search || url.hash || (url.pathname !== '/' && url.pathname !== '')) return null;
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) return null;
  if (!allowedHost(url.host)) return null;
  return url.origin;
}
