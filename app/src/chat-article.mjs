// Send to a chat: a web article's TEXT, not only its link (Eugene, 2026-12-02, beta 1.0.154: "Shared a
// article but it only send the article link. Where is the text?"). Pure helpers, no I/O: the Reader's
// Markdown to the text a chat message carries, the same text as a plain .txt file for an article too long
// for one message, and how long a message each chat takes.
//
// What Beeper does with the text (developers.beeper.com/desktop-api-reference/resources/messages/methods/send,
// and the local spec GET /v1/spec 5.0.0 on Beeper Desktop 4.3.366, POST /v1/chats/{chatID}/messages):
// "Plain text and Markdown are accepted and converted to Beeper rich text for networks that support
// formatting." So the message is Markdown, limited to what the networks render: bold, italic,
// strikethrough, inline code, code blocks, lists and quotes are 'fully supported' in the WhatsApp,
// Telegram and Signal bridges' formatting maps (github.com/mautrix/{whatsapp,telegram,signal}
// pkg/connector/capabilities.go). Headings are only 'partially supported' there and tables not at all,
// links 'partially' on WhatsApp, pictures cannot travel in a text message: those are converted here
// (a heading becomes a bold line, a table one line per row, a link 'words (address)', a picture is
// dropped). The Reader adds no Markdown escapes (bridge/reader-markdown.mjs), so the text passes through
// as it is otherwise.
//
// One file for the bridge (bridge/reader.mjs, bridge/beeper.mjs), the app (app/src/chat-share.ts) and the
// demo (app/src/demo.ts), as app/src/relay-wire.mjs: the conversion, the byte count and the caps cannot
// differ between the review and the send. Plain JavaScript that runs in Node and in the WebView (no
// Buffer, no TextEncoder); its types are in chat-article.d.mts.

// ---- How long a message each chat takes -----------------------------------------------------------
// Every cap is counted in UTF-8 bytes. A network counts characters (Telegram: UTF-16 code units) or bytes
// (Matrix); a string's UTF-8 length is never smaller than either count, so a text within the cap in bytes
// is within it under every count. The cost: a text in CJK script switches to the attached file sooner.
// Counted per code point (1-4 bytes); a lone surrogate counts 3, as TextEncoder and Node's Buffer write
// it (U+FFFD).
export function utf8Length(text) {
  let bytes = 0;
  for (const char of String(text ?? '')) {
    const code = char.codePointAt(0) ?? 0;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

// A chat whose network is not known (and is not in the table below): a conservative cap.
export const DEFAULT_TEXT_CAP = 4000;
// The longest text a share ever sends, on any network (the largest cap below). The Beeper allowlist
// refuses anything longer before it reaches Beeper.
export const MAX_SHARE_TEXT_BYTES = 65_536;

// Per network, from the bridges Beeper runs (each connector's MaxTextLength, the 'max_text_length' room
// feature of mautrix-go event/capabilities.go), read 2026-12-02:
//   WhatsApp  65,536  github.com/mautrix/whatsapp  pkg/connector/capabilities.go
//   Signal    65,536  github.com/mautrix/signal    pkg/connector/capabilities.go (64 * 1024)
//   Slack     40,000  github.com/mautrix/slack     pkg/connector/capabilities.go
//   Instagram, Messenger 20,000  github.com/mautrix/meta  pkg/connector/capabilities.go
//   X (Twitter) 10,000  github.com/mautrix/twitter  pkg/connector/capabilities.go
//   LinkedIn   8,000  github.com/mautrix/linkedin  pkg/connector/capabilities.go
//   Telegram   4,096  github.com/mautrix/telegram  pkg/connector/capabilities.go (captions 1,024)
//   Discord    2,000  docs.discord.com/developers/resources/message ('Message contents (up to 2000
//                     characters)'; Beeper's Discord bridge publishes no capabilities file)
//   Beeper (Matrix) 24,000: spec.matrix.org client-server API 'Size limits': 'The complete event MUST NOT
//                     be larger than 65536 bytes'; a formatted message carries the text twice (body and
//                     its HTML), so a little over a third of that, leaving room for the HTML's tags.
// Not in the table, so DEFAULT_TEXT_CAP: iMessage, Google Messages (its bridge sets no MaxTextLength) and
// any other network. Beeper Desktop's own per-chat figure (Chat.capabilities.maxTextLength in the spec)
// wins over this table when Beeper sends it; on 2026-12-02 (Beeper Desktop 4.3.366, API 5.0.0) the
// accounts carried no capabilities.
const NETWORK_TEXT_CAPS = Object.freeze({
  whatsapp: 65_536, signal: 65_536, slack: 40_000, instagram: 20_000, messenger: 20_000, x: 10_000,
  linkedin: 8_000, telegram: 4_096, discord: 2_000, beeper: 24_000,
});
// A message with a file carries its text as the file's caption; only Telegram caps captions lower than
// text (MaxCaptionLength 1,024 in the same file). Every other bridge above sets MaxCaptionLength to its
// MaxTextLength.
const NETWORK_CAPTION_CAPS = Object.freeze({ telegram: 1_024 });
// A network as Beeper names it (Account.network, else its bridge type: 'discordgo', 'slackgo') to a key
// of the tables: lower case, letters and digits only, then these aliases.
const ALIASES = Object.freeze({
  discordgo: 'discord', slackgo: 'slack', facebook: 'messenger', facebookmessenger: 'messenger', meta: 'messenger',
  instagramgo: 'instagram', facebookgo: 'messenger', twitter: 'x', twitterx: 'x', xtwitter: 'x', matrix: 'beeper',
  beepermatrix: 'beeper', linkedingo: 'linkedin',
});
const networkKey = network => {
  const key = String(network ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  return ALIASES[key] ?? key;
};
const positive = value => Number.isSafeInteger(value) && value > 0 ? value : 0;

// The caps for one chat: { text, caption } in UTF-8 bytes, never above MAX_SHARE_TEXT_BYTES. Beeper's own
// per-chat figures first (Chat.capabilities: maxTextLength, attachments['m.file'].maxCaptionLength), then
// the network table, then DEFAULT_TEXT_CAP.
export function shareLimits({ network, capabilities } = {}) {
  const key = networkKey(network);
  const text = positive(capabilities?.maxTextLength) || NETWORK_TEXT_CAPS[key] || DEFAULT_TEXT_CAP;
  const caption = positive(capabilities?.attachments?.['m.file']?.maxCaptionLength) || NETWORK_CAPTION_CAPS[key] || text;
  return { text: Math.min(text, MAX_SHARE_TEXT_BYTES), caption: Math.min(caption, text, MAX_SHARE_TEXT_BYTES) };
}

// ---- The Reader's Markdown as chat text -----------------------------------------------------------

const oneLine = text => String(text ?? '').replace(/\s+/g, ' ').trim();
const FENCE = /^\s{0,3}(`{3,}|~{3,})/;
const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
const RULE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_RULE = /^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*(?::?-{3,}:?\s*)?\|?\s*$/;
// Markdown pictures and links, with an optional title: ![words](address "title"), [words](address).
const PICTURE = /!\[[^\]]*\]\((?:<[^>]*>|[^)\s]*)(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g;
const LINK = /\[([^\]]*)\]\((?:<([^>]*)>|([^)\s]*))(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g;
const AUTOLINK = /<((?:https?|mailto):[^>\s]+)>/gi;

// A link as a chat shows it: 'words (address)', the bare address when the words are the address, the
// words alone when there is no usable address (a '#fragment' within the page).
function linkText(words, address) {
  const label = oneLine(words);
  const target = String(address ?? '').trim();
  if (!/^(?:https?:|mailto:)/i.test(target)) return label;
  const bare = value => value.replace(/^(?:https?:\/\/|mailto:)/i, '').replace(/\/$/, '').toLowerCase();
  if (!label || bare(label) === bare(target)) return target;
  return `${label} (${target})`;
}

// Emphasis marks off: '**bold**', '__bold__', '*it*', '_it_' (not inside a word), '~~gone~~'. Only a mark
// next to a non-space counts, so '5 * 3 * 2' and a lone '*' stay as they are.
function plainEmphasis(text) {
  return text
    .replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, '$2')
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '$1')
    .replace(/(^|[^\w*])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?!\w)/g, '$1$2')
    .replace(/(^|[^\w])_(?=[^\s_])([^_\n]*?[^\s_])_(?!\w)/g, '$1$2');
}

// One line outside code: pictures dropped, links as words and address; in 'plain' also no emphasis
// marks. Inline code (`...`) is kept as it is in 'chat' (Beeper renders it) and loses its backticks in
// 'plain'.
function inlineText(line, plain) {
  const parts = line.split(/(`+[^`]*`+)/);
  return parts.map((part, i) => {
    if (i % 2 === 1) return plain ? part.replace(/^`+|`+$/g, '') : part;
    let out = part.replace(PICTURE, '').replace(LINK, (_m, words, angle, bare) => linkText(words, angle ?? bare))
      .replace(AUTOLINK, '$1');
    if (plain) out = plainEmphasis(out);
    return out;
  }).join('');
}

// A Markdown table's row as one line: the cells joined with ' · ' (the Reader's own way for tables it
// cannot draw as a grid), empty cells left out.
function tableLine(row, plain) {
  const cells = row.trim().replace(/^\||\|$/g, '').split('|').map(cell => oneLine(inlineText(cell, plain))).filter(Boolean);
  return cells.join(' · ');
}

function convert(markdown, { title = '', plain = false } = {}) {
  const lines = String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let fence = null;
  let first = true; // the first block that has words: a heading equal to the title is dropped
  const titleKey = plainEmphasis(oneLine(title)).toLowerCase();
  const blank = () => { if (out.length && out.at(-1) !== '') out.push(''); };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const opener = FENCE.exec(line);
    if (fence) {
      // Inside a code block: as it is. The closing fence ends it ('plain' drops the fence lines).
      if (opener && opener[1][0] === fence[0] && opener[1].length >= fence.length && !line.trim().slice(opener[1].length).trim()) {
        fence = null;
        if (!plain) out.push(line.trim());
        continue;
      }
      out.push(line);
      continue;
    }
    if (opener) {
      fence = opener[1];
      first = false;
      if (!plain) out.push(line.trim());
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      // A heading: its words on a line of their own, bold in a chat (the marks of any bold inside it
      // removed first, so they do not nest), plain in the file. The article's title heading goes: the
      // message and the file already start with the title.
      const words = oneLine(plainEmphasis(inlineText(heading[2], false)));
      const isTitle = first && words.toLowerCase() === titleKey;
      first = false;
      if (!words || isTitle) continue;
      blank();
      out.push(plain ? words : `**${words}**`);
      out.push('');
      continue;
    }
    if (RULE.test(line)) { blank(); continue; }
    if (TABLE_ROW.test(line)) {
      // A table: every row one line (the separator row '| --- |' dropped), the table a block of its own.
      blank();
      for (; i < lines.length && TABLE_ROW.test(lines[i]); i++) {
        if (TABLE_RULE.test(lines[i])) continue;
        const row = tableLine(lines[i], plain);
        if (row) out.push(row);
      }
      i--;
      out.push('');
      first = false;
      continue;
    }
    const text = inlineText(line, plain).replace(/[ \t]+$/, '');
    // A line that held only a picture is gone; a paragraph break stays one blank line.
    if (!text.trim()) { if (!line.trim()) blank(); continue; }
    first = false;
    out.push(text);
  }
  // At most one blank line in a row; none at either end.
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// The article's text for a chat message (Markdown that Beeper renders; see the top of this file).
export const articleChatText = (markdown, { title = '' } = {}) => convert(markdown, { title, plain: false });
// The same text with no marks at all, for the .txt file.
export const articlePlainText = (markdown, { title = '' } = {}) => convert(markdown, { title, plain: true });

// The file an article too long for one message goes as: its title, its link, a blank line and its plain
// text. A .txt (text/plain) opens on any phone with the system's text viewer; a .md needs a Markdown
// app on Android. One final newline.
export function articleTextFile({ title, url, markdown }) {
  const head = [oneLine(title), String(url ?? '').trim()].filter(Boolean).join('\n');
  const body = articlePlainText(markdown, { title });
  return [head, body].filter(Boolean).join('\n\n') + '\n';
}
