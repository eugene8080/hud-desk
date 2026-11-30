import { clipBytes, glassTextWidth } from './text';
import { t } from './i18n';
declare const __APP_VERSION__: string;
export const agentLabel = (id: string) => ({ hermes: 'Hermes', codex: 'Codex', claude: 'Claude', pi: 'Pi', cursor: 'Cursor', opencode: 'OpenCode', gemini: 'Gemini' }[id] || id);
export const sessionListTitle = (count: number) => `HUD Desk ${__APP_VERSION__} · ${t('sessionCount', count)}`;

// Preserve the handle/provider suffix inside the native 48-byte compact text-row budget.
// `marker` is the row's gutter mark (app/src/coding-read.ts readMarker): '/' unread, '-' read,
// '?' unknown, '' working, shown as '*' because the compact row has no moving dot.
export function sessionRow(title: string, handle: string, agent: string, marker: string, workspace = ''): string {
  const prefix = `${marker || '*'} `;
  const suffix = ` · ${handle.slice(-6)} ${sessionAgentLabel(workspace, agent)}`;
  const budget = Math.max(0, 48 - new TextEncoder().encode(prefix + suffix).length);
  return prefix + clipBytes(title, budget) + suffix;
}

// titleSuffix: text drawn straight after the title and never shortened, e.g. a Chat row's unread
// count '{3}' (Eugene, 2026-11-29); a long title is shortened before it.
export type SessionColumns = { marker: string; title: string; right: string; busy?: boolean; handle?: string; preserveSuffix?: boolean; titleSuffix?: string };
export const sessionHeading = () => `HUD Desk ${__APP_VERSION__}`;
// Row 0 cycles Coding, Email, Chat, Reader (the Reader, 2026-11-30), each after Coding only when the
// bridge offers it.
export type GlassModule = 'coding' | 'email' | 'chat' | 'reader';
export type ModulePosition = { page: number; cursor: number };
export function offeredModules(modules?: string[]): GlassModule[] {
  const optional = (['email', 'chat', 'reader'] as const).filter(id => modules?.includes(id));
  return ['coding', ...optional];
}
export const nextModule = (modules: GlassModule[], current: GlassModule) => modules[(modules.indexOf(current) + 1) % modules.length];
const MODULE_LABELS = { coding: 'moduleCoding', email: 'moduleEmail', chat: 'moduleChat', reader: 'moduleReader' } as const;
export const moduleLabel = (id: GlassModule) => t(MODULE_LABELS[id]);
export const MENU_HEAD = { xPosition: 28, width: 548, height: 28 };
export const MENU_COUNT = { containerID: 3, containerName: 'menu-count', xPosition: 300, yPosition: 0, width: 276, height: 28 };
// Row 0 on the glasses: brackets mark the module name as a button ("[Email]"), because a
// click there switches module.
export const moduleButton = (label: string) => `[${label}]`;
export function moduleHeading(label: string, versionTitle = sessionHeading()): string {
  const button = moduleButton(label);
  const centre = (576 - glassWidth(versionTitle)) / 2 - MENU_HEAD.xPosition;
  const spaces = Math.max(1, Math.round((centre - glassWidth(button)) / glassWidth(' ')));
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
export function sessionAgentLabel(workspace: string, agent: string): string {
  const provider = agentLabel(agent);
  if (!workspace) return `[${provider}]`;
  let name = workspace;
  while (name.length > 1 && glassWidth(`[${name}${name === workspace ? '' : '…'}/${provider}]`) > MENU_RIGHT.width) name = name.slice(0, -1);
  return `[${name}${name === workspace ? '' : '…'}/${provider}]`;
}
// The Filter by Agent row's right label under Sessions Orca or Outside Orca (2026-11-30): the
// setting, then the agent when one is chosen: '[Orca]', '[Orca · Claude]'. The setting's name is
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
