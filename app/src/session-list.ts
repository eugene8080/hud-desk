import { clipBytes, fitLabel, glassTextWidth } from './text';
import { intlLocale, t } from './i18n';
declare const __APP_VERSION__: string;
export const agentLabel = (id: string) => ({ hermes: 'Hermes', codex: 'Codex', claude: 'Claude', pi: 'Pi', cursor: 'Cursor', opencode: 'OpenCode', gemini: 'Gemini', antigravity: 'Antigravity' }[id] || id);
export const sessionListTitle = (count: number) => `HUD Desk ${__APP_VERSION__} · ${t('sessionCount', count)}`;

// Preserve the handle/provider suffix inside the native 48-byte compact text-row budget.
// `marker` is the row's gutter mark (app/src/coding-read.ts readMarker): '/' unread, '-' read,
// '?' unknown, '' working, shown as '*' because the compact row has no moving dot.
export function sessionRow(title: string, handle: string, agent: string, marker: string, workspace = '', worktree = '', source?: 'ide'): string {
  const prefix = `${marker || '*'} `;
  const suffix = ` · ${handle.slice(-6)} ${sessionAgentLabel(workspace, agent, worktree, source)}`;
  const budget = Math.max(0, 48 - new TextEncoder().encode(prefix + suffix).length);
  return prefix + clipBytes(title, budget) + suffix;
}

// titleSuffix: text drawn straight after the title and never shortened, e.g. a Chat row's unread
// count '{3}' (Eugene, 2026-11-29); a long title is shortened before it.
// rightFit: the parts `right` was made from ('[repo/worktree/Agent]'), so a pixel font can fit them
// in its own widths (fine-text.ts fineListBase); `right` is the native text's fit.
export type RightFit = { parts: string[]; keep: string };
export type SessionColumns = { marker: string; title: string; right: string; busy?: boolean; handle?: string; preserveSuffix?: boolean; titleSuffix?: string; rightFit?: RightFit };
// The PDF mark on an Email or Chat row (Eugene, 2026-11-30: 'it's not obvious that the emails or WhatsApp
// have pdf attachments? maybe that a pdf indicator to next to a session name'): ' *PDF*' after the title
// and its unread count ('Sam Lee{3} *PDF*'; Eugene, same day: 'should say Sam Lee *PDF*'; the
// asterisks are literal characters on the glasses, list rows are not Markdown), part of titleSuffix, so
// a long title is shortened and the mark stays whole. Plain ASCII: the native font and every pixel font
// draw it (a paperclip or an emoji would fall back to the WebView font in the pixel fonts); the same in
// every language.
export const PDF_MARK = '*PDF*';
export const withPdfMark = (suffix: string, hasPdf?: boolean) => hasPdf ? `${suffix} ${PDF_MARK}` : suffix;
export const sessionHeading = () => `HUD Desk ${__APP_VERSION__}`;
// The glasses modules in the phone bar's order: Coding, Email, Messaging, Reader, AI Chat, Markets (2026-12-10), each
// after Coding only when the bridge offers it. A click on row 0 opens the module strip (moduleStrip below).
export type GlassModule = 'coding' | 'email' | 'chat' | 'reader' | 'ai' | 'markets';
export type ModulePosition = { page: number; cursor: number };
export function offeredModules(modules?: string[], coding = true): GlassModule[] {
  const optional = (['email', 'chat', 'reader', 'ai', 'markets'] as const).filter(id => modules?.includes(id));
  return coding ? ['coding', ...optional] : optional;
}
export const nextModule = (modules: GlassModule[], current: GlassModule) => modules[(modules.indexOf(current) + 1) % modules.length];
// One step along the strip, wrapping at both ends (also used for Shift+Tab). A module that is no longer
// offered (the bridge dropped it while the strip was open) steps from the start.
export function stepModule(modules: readonly GlassModule[], from: GlassModule, step: number): GlassModule {
  const n = modules.length;
  if (!n) return from;
  const at = Math.max(0, modules.indexOf(from));
  // ((x % n) + n) % n: JavaScript's % keeps the sign of a negative step, so wrap it back into 0..n-1.
  return modules[(((at + step) % n) + n) % n];
}
const MODULE_LABELS = { coding: 'moduleCoding', email: 'moduleEmail', chat: 'moduleChat', reader: 'moduleReader', ai: 'moduleAi', markets: 'moduleMarkets' } as const;
export const moduleLabel = (id: GlassModule) => t(MODULE_LABELS[id]);
// The strip's short forms ('Code Mail Msg Read AI Mkt'), used only for the modules whose full name does not fit.
const MODULE_SHORT_LABELS = { coding: 'moduleCodingShort', email: 'moduleEmailShort', chat: 'moduleChatShort', reader: 'moduleReaderShort',
  ai: 'moduleAiShort', markets: 'moduleMarketsShort' } as const;
export const moduleShortLabel = (id: GlassModule) => t(MODULE_SHORT_LABELS[id]);
export const MENU_HEAD = { xPosition: 28, width: 548, height: 28 };
// ---- The module strip (Eugene, 2026-12-10: "click the module at the top left of each page ... the entire top row
// clears ... and instead shows the same row of modules in the phone app in the same order ... the user SWIPES left and
// right and clicks once to select the new module. if the text does not fit the top row, we can do short form too") ----
// Row 0 while the strip is open: every offered module in the phone bar's order (Settings is a phone page, never a
// glasses module), the one under the strip's cursor bracketed as row 0's button is ('[Email]'). The others stand in
// one space each side where the brackets would be, so a label keeps its place when the brackets move to another one
// (a space is 5 px in the glasses' font, a bracket 7 px: a label moves 2 px at most; in a monospace pixel font not at
// all). The width is the same for every cursor position. No unread counts: the phone bar shows none, a count that
// changes while the strip is open would move every label after it, and row 0's button shows the module's count again
// once it is on screen.
export function stripText(labels: readonly string[], cursor: number): string {
  return labels.map((label, i) => i === cursor ? `[${label}]` : ` ${label} `).join(' ');
}
// The labels the strip shows when `fits` measures row 0 (native text: stripFitsNative; a pixel font: its own widths,
// main.ts): every full name when the strip fits with them, else the widest full names are replaced by their short form
// one at a time, widest first, until it fits ("shorten only when needed"). When even every short form is too wide (no
// language and font does that, tests/ui-languages.test.mjs), the all-short strip is returned and the row clips it.
export function stripLabels(modules: readonly GlassModule[], fits: (text: string) => boolean, measure?: (text: string) => number): string[] {
  const labels = modules.map(moduleLabel);
  const short = modules.map(moduleShortLabel);
  // Every cursor position has the same width by construction, but measure each: cheap, and safe if a font's bracket
  // and space advances ever differ per position (kerning).
  const fitsAll = () => labels.every((_, i) => fits(stripText(labels, i)));
  const width = measure ?? ((text: string) => text.length);
  while (!fitsAll()) {
    // The full name whose short form saves the most width goes first; the first in bar order on a tie.
    let best = -1, saving = 0;
    labels.forEach((label, i) => {
      if (label === short[i]) return;
      const gain = width(label) - width(short[i]);
      if (gain > saving) { best = i; saving = gain; }
    });
    if (best < 0) break; // nothing left to shorten
    labels[best] = short[best];
  }
  return labels;
}
// Row 0's room in native text: the head container (MENU_HEAD, 548 px from x 28) less nativeRight's 6 px slack (a
// container whose text reaches its last pixels wraps the last word onto a second, clipped line).
export const STRIP_ROOM = MENU_HEAD.width - 6;
export const stripFitsNative = (text: string) => glassWidth(text) <= STRIP_ROOM;
// The strip as native text with the cursor on `cursor`.
export function moduleStrip(modules: readonly GlassModule[], cursor: GlassModule): string {
  return stripText(stripLabels(modules, stripFitsNative, glassWidth), modules.indexOf(cursor));
}
export const MENU_COUNT = { containerID: 3, containerName: 'menu-count', xPosition: 300, yPosition: 0, width: 276, height: 28 };
// A count as the interface language writes numbers (Eugene, 2026-11-30: '16,454'; German 16.454,
// French 16 454). Intl's thousands separator in French is U+202F, a narrow no-break space the
// glasses' font and several pixel fonts do not have: every space-like separator becomes a plain
// space, which every font draws.
export function formatCount(value: number): string {
  const n = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  let text: string;
  try { text = new Intl.NumberFormat(intlLocale('en-GB'), { maximumFractionDigits: 0 }).format(n); }
  catch { text = String(n); } // an engine without that locale
  return text.replace(/[    ]/g, ' ');
}
// The most unread items row 0 counts on its button; more show as '9,999+' (true: at least that
// many). Keeps '[Coding {9,999+}]' inside the space left of the centred version in every language
// (tests/ui-languages.test.mjs).
export const UNREAD_SHOWN_MAX = 9999;
// The unread count in braces (Eugene, 2026-12-02: "for each of the modules for the unread messages it
// should be in a {} ie. [Messaging {4}]"), the same mark as a Messaging row's '{3}' (chat.ts
// chatUnreadBadge). Only an unread count gets braces; a total or a position ('1-8 of 56') never does.
export const unreadBraces = (count: string) => `{${count}}`;
// Row 0 on the glasses: brackets mark the module name as a button ("[Email]"), because a
// click there switches module. The module's unread count follows the name in braces (Eugene,
// 2026-11-30: "put the number of unread at the left next to email/chat/sessions/reader"; braces from
// 2026-12-02: '[Email {388}]'); none when nothing is unread or the count is not known yet. What each
// module counts: Coding the sessions marked '/' (finished, output not yet read), Email the unread
// threads of the filter, Messaging the chats with unread messages, Reader the documents never opened,
// AI Chat the chats with a reply not yet opened.
export function moduleButton(label: string, unread = 0): string {
  if (!Number.isFinite(unread) || unread < 1) return `[${label}]`;
  const count = unread > UNREAD_SHOWN_MAX ? `${formatCount(UNREAD_SHOWN_MAX)}+` : formatCount(unread);
  return `[${label} ${unreadBraces(count)}]`;
}
// Row 0's right label: the items on this page and how many there are (Eugene, 2026-11-30: "show at
// the right top corner the group of sessions/emails currently shown i.e. 1-10 of 56"). first: the
// index of the page's first item (0-based); shown: items on this page (the module's own rows, not the
// Filter rows above them). total: every item the list can page through. When the bridge cannot give
// it, an older bridge with no total or one still counting (exact false: total is only what it has
// counted so far), the label reads '1-8 of many' (Eugene, 2026-11-30, asked and chose, in place of
// '1-8' or '1-8 of 120+'). Nothing on the page: blank.
export function rangeLabel(first: number, shown: number, total?: number, exact = true): string {
  if (!Number.isFinite(first) || !Number.isFinite(shown) || shown < 1) return '';
  const from = Math.max(0, Math.floor(first)) + 1, to = from + Math.floor(shown) - 1;
  const range = [formatCount(from), formatCount(to)] as const;
  if (typeof total !== 'number' || !Number.isFinite(total) || !exact) return t('rangeOfMany', ...range);
  return t('rangeOf', ...range, formatCount(Math.max(total, to)));
}
// Row 0 in native text: the button, then the version centred on the screen (MENU_HEAD), with the right
// label in its own container (MENU_COUNT, right-aligned, ending at x 570). right: that label, so the
// version is left out when the row is too full for all three: a button reaching the centre, or a
// right label running into the version (a deep page of a long list in German, '9.991-9.999 von 9.999').
// The pixel-font row 0 does the same (fine-text.ts fineListBase).
export function moduleHeading(label: string, versionTitle = sessionHeading(), unread = 0, right = ''): string {
  const button = moduleButton(label, unread);
  const space = glassWidth(' ');
  const centre = (576 - glassWidth(versionTitle)) / 2 - MENU_HEAD.xPosition;
  const versionEnd = (576 + glassWidth(versionTitle)) / 2;
  const rightStart = MENU_COUNT.xPosition + MENU_COUNT.width - 6 - glassWidth(right);
  if (glassWidth(button) + space > centre || (right && versionEnd + space > rightStart)) return button;
  const spaces = Math.max(1, Math.round((centre - glassWidth(button)) / space));
  return button + ' '.repeat(spaces) + versionTitle;
}
// Titles span to the right edge and sit under the right-label column; each row's
// title is fitted to end before its own label, so short labels leave more title.
export const MENU_LEFT = { containerID: 2, containerName: 'body', xPosition: 28, yPosition: 28, width: 548, height: 260 };
const TITLE_LABEL_GAP = 8;
const TITLE_BYTES = 60;
export const MENU_RIGHT = { xPosition: 328, width: 248 };
// Width of native list text: measured firmware advances for ASCII, Arial for the rest.
export function glassWidth(text: string): number {
  const ctx = document.createElement('canvas').getContext('2d');
  if (ctx) ctx.font = '21px Arial';
  return glassTextWidth(text, ch => ctx ? ctx.measureText(ch).width : 21);
}
// The right label of a Coding row: the repo, the worktree when the session runs in a child worktree,
// then the agent: '[orca-glass/Claude]' in the main checkout, '[orca-glass/phone-lists/Claude]' in a
// child worktree (Eugene, 2026-12-01: "shouldn't it show the repo name and embedded worktree name?").
// The bridge names both (Thread.workspaceName, Thread.worktreeName), the same way for Orca panes and
// for unattached CLI sessions. Too wide for the right column (nativeRight keeps 6 px slack): the
// worktree is shortened first, to one character and '...', then the repo; the agent never is. Three
// full stops, not U+2026: the label is drawn in the pixel fonts too, and Sony 8x16 and Cronyx 17 have
// no '…' (fine-text.ts ellipsisFor). A pixel font fits the same parts in its own widths (rightFit).
export const RIGHT_ROOM = MENU_RIGHT.width - 6;
const sessionAgent = (agent: string, source?: 'ide') => agentLabel(agent) + (source === 'ide' ? ' IDE' : '');
export function sessionAgentFit(workspace: string, agent: string, worktree = '', source?: 'ide'): RightFit | undefined {
  return workspace ? { parts: worktree ? [workspace, worktree] : [workspace], keep: sessionAgent(agent, source) } : undefined;
}
export function sessionAgentLabel(workspace: string, agent: string, worktree = '', source?: 'ide'): string {
  const fit = sessionAgentFit(workspace, agent, worktree, source);
  return fit ? fitLabel(fit.parts, fit.keep, text => glassWidth(text) <= RIGHT_ROOM) : `[${sessionAgent(agent, source)}]`;
}
// The Filter by Agent row's right label under Sessions Orca Panes or Unattached (2026-11-30): the
// setting, then the agent when one is chosen: '[Orca Panes]', '[Unattached · Claude]'. The setting's name is
// never shortened; a long agent name is, with '…', so the label fits the right column (nativeRight
// keeps 6 px slack).
export function originAgentLabel(origin: string, agent: string): string {
  if (!agent) return `[${origin}]`;
  const label = (name: string) => `[${origin} · ${name}${name === agent ? '' : '…'}]`;
  let name = agent;
  while (name.length > 1 && glassWidth(label(name)) > MENU_RIGHT.width - 6) name = name.slice(0, -1);
  return label(name);
}
export const MENU_CURSOR = { containerID: 4, containerName: 'menu-cursor', xPosition: 0, yPosition: 0, width: 32, height: 288 };
// Keep arrow plus three marker cells inside the gutter, including selected rows.
// An extra separator can wrap one row and displace every later marker.
// The dot moves in the existing cursor gutter. Session titles never get rewritten
// during animation, and there is no trailing text padding before the title column.
export const MENU_DOTS = ['·  ', ' · ', '  ·'];
export function menuNativeText(rows: SessionColumns[]): string {
  return rows.map(row => ' ' + menuTitle(row.title, MENU_LEFT.width - 4 - (row.right ? glassWidth(row.right) + TITLE_LABEL_GAP : 0), row.preserveSuffix, row.titleSuffix)).join('\n');
}
export function menuCursorText(rows: SessionColumns[], selected: number, frame = 0): string {
  return [{ marker: '', title: '', right: '' }, ...rows].map((row, i) => `${i === selected ? '>' : ' '}${row.busy ? MENU_DOTS[frame % MENU_DOTS.length] : row.marker || ' '}`).join('\n');
}
// Native text has no alignment flag. Pad a dedicated right column using measured
// proportional text widths; no labels are rasterized or transferred as images.
// G2: 'Page 20 of 21' at 277px was cut in a 280px hint while 273px fit; keep 6px slack.
export function nativeRight(text: string, width: number): string {
  return ' '.repeat(Math.max(0, Math.floor((width - 6 - glassWidth(text)) / glassWidth(' ')))) + text;
}
// Shorten the title head and keep any ' · handle' suffix so rows stay distinguishable.
// keep: text after the title that stays whole too (SessionColumns.titleSuffix).
export function menuTitle(text: string, maxWidth = MENU_LEFT.width - 4, preserveSuffix = true, keep = ''): string {
  const cut = preserveSuffix ? text.lastIndexOf(' · ') : -1;
  const suffix = (cut > 0 ? text.slice(cut) : '') + keep;
  let head = clipBytes(cut > 0 ? text.slice(0, cut) : text, TITLE_BYTES - new TextEncoder().encode(suffix).length);
  // Drop whole code points: a chat title's emoji is two UTF-16 units, and half of one would be
  // sent to the glasses as a replacement character.
  while (head.length > 1 && glassWidth(' ' + head + suffix) > maxWidth) head = Array.from(head.replace(/…$/, '')).slice(0, -1).join('') + '…';
  return head + suffix;
}
// A row of the compact menu (one text container, 48 bytes a row, cut at the end; see
// compatibilityText in main.ts): shorten the title, never the kept suffix or the right label.
export const COMPACT_ROW_BYTES = 48;
export function compactRow(row: SessionColumns): string {
  const bytes = (value: string) => new TextEncoder().encode(value).length;
  const head = `${row.marker || ' '} `;
  const tail = `${row.titleSuffix ?? ''}${row.right ? ` ${row.right}` : ''}`;
  return head + clipBytes(row.title, Math.max(4, COMPACT_ROW_BYTES - bytes(head) - bytes(tail))) + tail;
}
export function compactSessionTitle(title: string, handle: string): string {
  const suffix = ` · ${handle.slice(-6)}`;
  return clipBytes(title, TITLE_BYTES - new TextEncoder().encode(suffix).length) + suffix;
}
export const cursorText = (count: number, selected: number) => Array.from({ length: count }, (_, i) => i === selected ? '>' : ' ').join('\n');
