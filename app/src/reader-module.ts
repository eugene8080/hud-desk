// The Reader module (Eugene, 2026-11-30: "can we just build the reader now so it's done then submit
// to evenhub with the reader included?"). Documents live on the PC (docs/super-app-task.md, R:
// Reader): web articles from a pasted link, pasted text, and PDF, text and Markdown files dropped in
// the PC's Reader folder. The bridge converts them to Markdown and keeps each reading position; the
// glasses list them like Chat and read them in the shared reader like Email.
//
// Position: a character offset into the document's text (the bridge contract). The glasses page the
// text in the current font, so a saved offset maps to "the page holding that character" and a page
// back to "the offset of its first character". Wrapping only drops or adds white space, and the
// Markdown table layout (fine-text.ts fitMarkdownTables: aligned, wrapped or in blocks) changes
// table rows but keeps one line per line; so the mapping counts non-space characters, line by line.
import { api, type ReaderCloudProxy, type ReaderConvertEngine, type ReaderDocument, type ReaderEngine, type ReaderEngines, type ReaderItem, type ReaderKind, type ReaderPdfSetting, type ReaderStructure, type ReaderMatch } from './api';
import type { ReaderNavigation } from './reader-navigate';
import { t, type Key } from './i18n';
import type { PdfProcessing, ProcessingModel } from './api';
import { chatTime, phoneTimeZone } from './chat';
import type { ReaderContent, ReaderSource } from './mail';
import type { SessionColumns } from './session-list';

const line = (value: string) => value.replace(/\s+/g, ' ').trim();
export const readerTitle = (item: { title: string }) => line(item.title) || t('readerUntitled');

const KIND_LABEL: Record<Exclude<ReaderKind, 'epub'>, Key> = { pdf: 'readerKindPdf', article: 'readerKindWeb', text: 'readerKindText', markdown: 'readerKindMd' };
export const readerKindLabel = (kind: ReaderKind) => kind === 'epub' ? 'EPUB' : t(KIND_LABEL[kind] ?? 'readerKindText');

// A list row (Eugene's brief): '/' never opened, '-' opened, as Email and Chat mark unread and read;
// the title; [kind|when] on the right, 'when' in Chat's labels (HH:MM, Yesterday, the weekday,
// DD/MM/YYYY) of the day the document was added. A converting document shows the moving dot in its
// gutter (as Email's loading row) and 'Converting…' for 'when'; a failed one shows 'Failed' (the
// reason is on the phone page and in the document).
// The method between them (Eugene, 2026-11-30: "in the reader menu can you show [pdf|maker|time] or
// [pdf|claude|time], etc. so the user knows which method made this transcription"): for a PDF the
// engine that made its text ('[PDF|Marker|20:04]', '[PDF|Text|Yesterday]', '[PDF|Claude|Friday]',
// '[PDF|Codex|29/11/2026]'), while it converts the engine running it ('[PDF|Claude|Converting…]', the
// column's short word: readerConvertingShort; the moving dot stays in the gutter), 'Waiting' for a PDF
// waiting for the user's choice of engine ('[PDF|Waiting|20:04]', the 'Ask each time' setting); for a
// web article only a source that is not the page itself ('[Web|Wayback|...]' for an archive copy,
// '[Web|Chrome|...]' for a page sent from the browser bookmark), else '[Web|20:04]'; text and Markdown
// as before. A failed document names no method (its reason is the news). An article being fetched
// again shows no source: the old one may not be the one that comes back.
// A paywalled link that kept the start of its article (2026-12-04, item.partial) shows 'Paywall' where a
// failed one shows 'Failed' ('[Web|Paywall]'): it opens on that start, and its status row says only the
// start came through.
export function readerMethod(item: Pick<ReaderItem, 'kind' | 'status' | 'engine' | 'convertingWith'>): string {
  if (item.status === 'failed') return '';
  if (item.kind === 'pdf') {
    if (item.status === 'waiting') return t('readerWaitingShort');
    const engine = item.status === 'converting' ? item.convertingWith : item.engine;
    return isConvertEngine(engine) ? pdfEngineShort(engine) : '';
  }
  if (item.kind === 'article' && item.status !== 'converting') return item.engine === 'archive' ? 'Wayback' : item.engine === 'browser' ? 'Chrome' : '';
  return '';
}
// native: the list is drawn in the glasses' native text (the Menu font 'Native'). There a row that
// names a method shows '[PDF|Marker]' without the time (or the converting word: the moving dot marks
// it): Eugene, 2026-11-30, 'if that's taking too much space then don't show the time on the native
// text menu, only in the smaller non-native text menus'; coordinator: keep the title at least the room
// today's '[kind|when]' leaves it. In all nine languages the full label is wider than the widest
// '[kind|when]' of before (de '[Web|Wayback|Donnerstag]' 237 px against '[Web|Umwandlung…]' 189 px),
// so Native drops it in every language; tests/ui-languages.test.mjs checks both. The pixel menu fonts
// always show the full '[PDF|Marker|20:04]' (all of them fit the 242 px of the native column).
export function readerColumns(item: ReaderItem, { now = Date.now(), zone = phoneTimeZone(), native = false }: { now?: number; zone?: string; native?: boolean } = {}): SessionColumns {
  const method = readerMethod(item);
  const when = item.status === 'converting' ? t(method ? 'readerConvertingShort' : 'readerConverting')
    : item.status === 'failed' ? t(item.partial ? 'readerPaywallShort' : 'readerFailedShort')
    : item.status === 'waiting' && !method ? t('readerWaitingShort') : chatTime(item.addedAt, now, zone);
  const parts = native && method ? [readerKindLabel(item.kind), method] : [readerKindLabel(item.kind), method, when];
  return { marker: item.opened ? '-' : '/', title: readerTitle(item), right: `[${parts.filter(Boolean).join('|')}]`,
    busy: item.status === 'converting', preserveSuffix: false };
}

// ---- Engines ----
// Local engines first, then the cloud ones (2026-11-30: the choice page opens on the first local row,
// so a stray click never sends a PDF to the cloud). The phone's buttons use the same order.
export const CONVERT_ENGINES: readonly ReaderConvertEngine[] = ['marker', 'text', 'claude', 'codex'];
export const isCloudEngine = (engine: ReaderConvertEngine) => engine === 'claude' || engine === 'codex';
// Which engine made a PDF's text, and where it ran (Eugene, 2026-11-30: "It's also not clear what is
// doing the PDF transcription, whether it's the local AI, cloud, or codecs"): 'Marker (local)',
// 'Text layer (local)', 'Claude (cloud)', 'Codex (cloud)'. Shown on the phone card, in a PDF's status
// row on the glasses and on the converting page.
const ENGINE_LABEL: Record<ReaderConvertEngine, Key> = { marker: 'readerEngineMarker', text: 'readerEngineTextLocal', claude: 'readerEngineClaude', codex: 'readerEngineCodex' };
export const pdfEngineLabel = (engine: ReaderConvertEngine) => t(ENGINE_LABEL[engine]);
export function processingModelText(engine: string, target: ProcessingModel, cloud: boolean): string {
  const model = target.model === null && cloud ? t('processingDefaultModel', engine) : target.modelLabel || target.model || engine;
  return t(cloud ? 'processingCloud' : 'processingLocal', model);
}

export function pdfProgressLabel(engine?: ReaderConvertEngine | null, processing?: PdfProcessing): string | undefined {
  if (!processing) return isConvertEngine(engine) ? pdfEngineLabel(engine) : undefined;
  if (processing.engine === 'text') return t('processingLocal', t('readerPdfShortText'));
  if (processing.engine === 'marker') return t(processing.gpu ? 'processingLocalGpu' : 'processingLocal', 'Marker');
  return processingModelText(processing.engine === 'claude' ? 'Claude' : 'Codex', processing, true);
}

export function pdfProgressText(engine?: ReaderConvertEngine | null, processing?: PdfProcessing): string {
  const label = pdfProgressLabel(engine, processing);
  return label ? t('readerConvertingWith', label) : t('readerConverting');
}
// The short names in the Reader list's right column (2026-11-30): product names as they are; the text
// layer as 'Text' in the interface language.
export const pdfEngineShort = (engine: ReaderConvertEngine) =>
  engine === 'marker' ? 'Marker' : engine === 'claude' ? 'Claude' : engine === 'codex' ? 'Codex' : t('readerEngineTextShort');
export const isConvertEngine = (engine: ReaderEngine | null | undefined): engine is ReaderConvertEngine =>
  engine === 'marker' || engine === 'text' || engine === 'claude' || engine === 'codex';
// The phone's per-document buttons: 'Convert with Claude (cloud)'. Too wide for a glasses menu row
// (234 px of 210), so the glasses have one 'Convert…' row that opens the choice page instead.
const CONVERT_LABEL: Record<ReaderConvertEngine, Key> = { marker: 'readerConvertMarker', claude: 'readerConvertClaude', codex: 'readerConvertCodex', text: 'readerConvertText' };
export const convertLabel = (engine: ReaderConvertEngine) => t(CONVERT_LABEL[engine]);
// The choice page's rows (glasses) and a waiting document's buttons (phone): the engine and where it
// runs, 'Marker · local, free', 'Claude · cloud: Anthropic'. A pick there converts at once: the row
// already says where the PDF goes.
const CHOICE_LABEL: Record<ReaderConvertEngine, Key> = { marker: 'readerChooseMarker', text: 'readerChooseText', claude: 'readerChooseClaude', codex: 'readerChooseCodex' };
export const choiceLabel = (engine: ReaderConvertEngine) => t(CHOICE_LABEL[engine]);
// The phone's Convert buttons of a converted PDF: Claude and Codex send the PDF to a third party
// through the user's own login, so they ask first.
export const needsConfirmation = (engine: ReaderConvertEngine) => isCloudEngine(engine);
// A bridge before the Reader sends no readerEngines: only the text layer is assumed.
export const DEFAULT_ENGINES: ReaderEngines = { text: true, marker: false, claude: false, codex: false };
export function parseEngines(value: unknown): ReaderEngines {
  if (!value || typeof value !== 'object') return { ...DEFAULT_ENGINES };
  const v = value as Partial<Record<keyof ReaderEngines, unknown>>;
  return { text: v.text !== false, marker: v.marker === true, claude: v.claude === true, codex: v.codex === true };
}
// The engines a document can be converted with now: PDFs only, engines the bridge offers, not the
// one that made the current text, and none while a conversion runs. A waiting PDF has no text: every
// engine the bridge offers.
export function convertChoices(item: Pick<ReaderItem, 'kind' | 'engine' | 'status'>, engines: ReaderEngines): ReaderConvertEngine[] {
  if (item.kind !== 'pdf' || item.status === 'converting') return [];
  return CONVERT_ENGINES.filter(engine => engines[engine] && (item.status === 'waiting' || engine !== item.engine));
}

// ---- The 'PDF conversion' setting (2026-11-30) ----
// Kept on the bridge (GET/POST /api/reader/settings): how a NEW PDF is converted. The phone's Settings
// tab and the Reader list's long-press menu on the glasses show and change it.
export const PDF_SETTINGS: readonly ReaderPdfSetting[] = ['local', 'text', 'ask', 'claude', 'codex'];
const isPdfSetting = (value: unknown): value is ReaderPdfSetting => typeof value === 'string' && (PDF_SETTINGS as readonly string[]).includes(value);
// The setting's full name: the phone's list and the glasses' picker rows.
export function pdfSettingLabel(setting: ReaderPdfSetting): string {
  if (setting === 'claude' || setting === 'codex') return choiceLabel(setting);
  return t(setting === 'local' ? 'readerPdfLocal' : setting === 'text' ? 'readerPdfText' : 'readerPdfAsk');
}
// What the setting does, under the phone's list (and on the glasses' page before a cloud setting).
const SETTING_NOTE: Record<ReaderPdfSetting, Key> = { local: 'readerPdfLocalNote', text: 'readerPdfTextNote', ask: 'readerPdfAskNote', claude: 'readerPdfClaudeNote', codex: 'readerPdfCodexNote' };
export const pdfSettingNote = (setting: ReaderPdfSetting) => t(SETTING_NOTE[setting]);
// The glasses menu row: 'PDFs: Local', 'PDFs: Ask', 'PDFs: Claude (cloud)'.
export function pdfSettingMenuLabel(setting: ReaderPdfSetting): string {
  const name = setting === 'claude' || setting === 'codex' ? pdfEngineLabel(setting)
    : t(setting === 'local' ? 'readerPdfShortLocal' : setting === 'text' ? 'readerPdfShortText' : 'readerPdfShortAsk');
  return t('readerPdfMenu', name);
}
// capabilities.readerPdfEngines: the settings the bridge takes now; null from a bridge without the
// setting (the app then offers none).
export function parsePdfOptions(value: unknown): ReaderPdfSetting[] | null {
  if (!Array.isArray(value)) return null;
  return PDF_SETTINGS.filter(setting => value.includes(setting));
}
// The settings answer's cloudProxy (2026-11-30); undefined from a bridge without it.
export function parseCloudProxy(value: unknown): ReaderCloudProxy | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const v = value as Partial<ReaderCloudProxy>;
  const proxy = typeof v.proxy === 'string' && /^[\w.:[\]-]{1,300}$/.test(v.proxy) ? v.proxy : null;
  const from = v.from === 'config' || v.from === 'claude-settings' ? v.from : 'none';
  return { proxy, from, ...(v.invalid === true ? { invalid: true } : {}) };
}
// The phone's line under PDF conversion: 'Claude and Codex connect through proxy 127.0.0.1:18889.'
export const cloudProxyLine = (value: ReaderCloudProxy) => value.invalid ? t('readerPdfProxyInvalid')
  : value.proxy ? t('readerPdfProxy', value.proxy) : t('readerPdfDirect');
// The Delete page's line about a PC folder file (2026-11-30): to the Recycle Bin with the last version
// made from it; else it stays for the others.
// A library document (2026-12-05): the file stays (the bridge never changes a library folder).
export const deleteFileNote = (item: Pick<ReaderItem, 'source' | 'versions'>) => item.source === 'library' ? t('readerDeleteLibraryNote')
  : item.source !== 'folder' ? '' : (item.versions ?? 1) > 1 ? t('readerDeleteKeepsFile') : t('readerDeleteFolderNote');
// A GET or POST /api/reader/settings answer's setting; null when it is not one.
export function parsePdfSetting(value: unknown): ReaderPdfSetting | null {
  const pdfEngine = (value as { pdfEngine?: unknown } | null)?.pdfEngine;
  return isPdfSetting(pdfEngine) ? pdfEngine : null;
}

// ---- Links: Fetch again and Save to Wayback (2026-11-30) ----
// Eugene's New York Times gift links failed ('site refused the fetch, no archive copy'). Fetch again
// (POST /api/reader/refetch) tries the site and an existing Wayback snapshot again. Save to Wayback
// (POST /api/reader/archive) asks the Wayback Machine to capture the page: that PUBLISHES the link,
// gift codes and tokens included, so it is offered only for a failed link and only after a
// confirmation page (glasses) or a confirm button (phone) that says so; the app never sends it alone.
export type LinkAction = 'refetch' | 'archive';
const LINK_LABEL: Record<LinkAction, Key> = { refetch: 'readerFetchAgain', archive: 'readerSaveWayback' };
export const linkActionLabel = (action: LinkAction) => t(LINK_LABEL[action]);
// The actions a document offers: Fetch again for a link in any state but converting (the bridge
// answers 409 then), Save to Wayback for a failed one. None from a bridge without the routes
// (capabilities.readerArchive missing) or for pasted text and folder files.
export function linkActions(item: Pick<ReaderItem, 'source' | 'status'>, available: boolean): LinkAction[] {
  if (!available || item.source !== 'link' || item.status === 'converting') return [];
  return item.status === 'failed' ? ['refetch', 'archive'] : ['refetch'];
}
// A failed link with no text opens on its reason and its actions instead of an empty page.
export const opensOnActions = (item: Pick<ReaderItem, 'source' | 'status' | 'length'>, available: boolean) =>
  item.status === 'failed' && !item.length && linkActions(item, available).length > 0;

// The phone card's buttons for one document: a link's actions, a PDF's engines, Remove.
export type DocAction = ReaderConvertEngine | LinkAction | 'delete';
export const docActionLabel = (action: DocAction) => action === 'delete' ? t('readerDelete')
  : action === 'refetch' || action === 'archive' ? linkActionLabel(action) : convertLabel(action);
// Delete, Claude, Codex and Save to Wayback ask first; Fetch again, Marker and the text layer do not.
export const docAsksFirst = (action: DocAction) => action === 'delete' || action === 'archive' ||
  (action !== 'refetch' && needsConfirmation(action));

const utf8Length = (value: string) => new TextEncoder().encode(value).length;
// Rows of at most maxBytes UTF-8 bytes (the glasses' native text picker cuts a row at 48 bytes),
// broken at spaces; a word longer than a row (CJK text has no spaces) is cut between characters.
// More than maxRows rows: the last one ends in '…'.
export function byteRows(text: string, maxBytes = 48, maxRows = 4): string[] {
  const rows: string[] = [];
  let row = '';
  for (const word of line(text).split(' ').filter(Boolean)) {
    const joined = row ? `${row} ${word}` : word;
    if (utf8Length(joined) <= maxBytes) { row = joined; continue; }
    if (row) rows.push(row);
    let rest = word;
    while (utf8Length(rest) > maxBytes) {
      let cut = '';
      for (const ch of rest) { if (utf8Length(cut + ch) > maxBytes) break; cut += ch; }
      rows.push(cut);
      rest = rest.slice(cut.length);
    }
    row = rest;
  }
  if (row) rows.push(row);
  if (rows.length <= maxRows) return rows;
  const kept = rows.slice(0, maxRows);
  let last = Array.from(kept[maxRows - 1]);
  while (last.length && utf8Length(`${last.join('')}…`) > maxBytes) last.pop();
  kept[maxRows - 1] = `${last.join('').trimEnd()}…`;
  return kept;
}

// ---- A file from the phone (2026-11-30) ----
// What the bridge takes (POST /api/reader/upload): PDF, text or Markdown by the name's extension, up
// to 50 MB. The key of the reason it is refused, or null.
export const UPLOAD_LIMIT = 50 * 1024 * 1024;
export function uploadProblem(name: string, size: number): 'readerUploadType' | 'readerUploadTooLarge' | 'readerAddEmpty' | null {
  if (!/\.(pdf|txt|md|markdown|epub)$/i.test(String(name ?? '').trim())) return 'readerUploadType';
  if (!(size > 0)) return 'readerAddEmpty';
  return size > UPLOAD_LIMIT ? 'readerUploadTooLarge' : null;
}

// ---- Phone input: a link alone, or text ----
const URL_ALONE = /^https?:\/\/\S+$/i;
export const READER_TEXT_LIMIT = 2 * 1024 * 1024; // the bridge refuses text over 2 MB
export type ReaderInput = { url: string } | { text: string; title: string } | { error: 'readerAddEmpty' | 'readerHttpsOnly' | 'readerTooLarge' };
// A URL alone (nothing else in the box) is a link; anything else is text, its first line the title.
export function parseReaderInput(value: string): ReaderInput {
  const trimmed = value.trim();
  if (!trimmed) return { error: 'readerAddEmpty' };
  if (URL_ALONE.test(trimmed)) return /^https:\/\//i.test(trimmed) ? { url: trimmed } : { error: 'readerHttpsOnly' };
  if (new TextEncoder().encode(trimmed).length > READER_TEXT_LIMIT) return { error: 'readerTooLarge' };
  const first = trimmed.split('\n').find(row => row.trim()) ?? '';
  // A Markdown heading's '#' marks are not part of its title.
  const title = Array.from(line(first.replace(/^#{1,6}\s+/, ''))).slice(0, 120).join('');
  return { text: trimmed, title };
}

// ---- Position <-> page ----
// Non-space characters, counted by code point (an emoji is one), as the loops below step.
function nonSpace(text: string): number {
  const stripped = text.replace(/\s+/gu, '');
  let n = stripped.length;
  for (let i = 0; i < stripped.length; i++) {
    const c = stripped.charCodeAt(i);
    if (c >= 0xdc00 && c <= 0xdfff) n--; // the second half of a surrogate pair
  }
  return n;
}

// A line the table layout changed (fine-text.ts: aligned, or fitted to the page with several rows
// in one line, 2026-11-30) has `shown` non-space characters for the `raw` ones of the text's own
// line. Inside it the two are matched in proportion: raw character k stands for shown character
// floor(k * shown / raw), and shown character j comes back as the first raw character that stands
// for j or later. So a page that starts inside a wrapped table row maps to an offset that opens on
// that page again, not on the page where the row began. A line that draws nothing (a table's header
// in the block layout: 0 shown) stands for its start.
const shownOf = (k: number, raw: number, shown: number) => raw ? Math.floor(k * shown / raw) : 0;
function rawOf(j: number, raw: number, shown: number): number {
  let k = Math.min(raw, Math.ceil(j * raw / shown));
  while (k > 0 && shownOf(k - 1, raw, shown) >= j) k--;
  while (k < raw && shownOf(k, raw, shown) < j) k++;
  return k;
}
// The offset in `line` of its k-th non-space character (0-based); the line's length past the last.
function nonSpaceOffset(line: string, k: number): number {
  let offset = 0;
  for (const ch of line) {
    if (!/\s/u.test(ch)) { if (k === 0) return offset; k--; }
    offset += ch.length;
  }
  return offset;
}

// The number of non-space characters of `shown` before the character at `position` of `raw`.
// shown: raw as the pages were cut from it (tables aligned or fitted); the same line count, or raw
// itself.
export function shownCount(raw: string, shown: string, position: number): number {
  const at = Math.max(0, Math.min(Number.isFinite(position) ? Math.floor(position) : 0, raw.length));
  const rawLines = raw.split('\n');
  const shownLines = shown === raw ? rawLines : shown.split('\n');
  const same = shownLines.length === rawLines.length;
  let start = 0, count = 0;
  for (let i = 0; i < rawLines.length; i++) {
    const end = start + rawLines[i].length;
    const shownLine = same ? shownLines[i] : rawLines[i];
    if (at <= end) {
      const before = nonSpace(rawLines[i].slice(0, at - start));
      return count + (shownLine === rawLines[i] ? before : shownOf(before, nonSpace(rawLines[i]), nonSpace(shownLine)));
    }
    count += nonSpace(shownLine);
    start = end + 1;
  }
  return count;
}

// The character offset into `raw` of the `count`-th non-space character of `shown` (0-based); the
// end of raw when there are fewer.
export function rawPosition(raw: string, shown: string, count: number): number {
  const rawLines = raw.split('\n');
  const shownLines = shown === raw ? rawLines : shown.split('\n');
  const same = shownLines.length === rawLines.length;
  let start = 0, seen = 0;
  for (let i = 0; i < rawLines.length; i++) {
    const rawLine = rawLines[i];
    const shownLine = same ? shownLines[i] : rawLine;
    const here = nonSpace(shownLine);
    if (seen + here > count) {
      const total = nonSpace(rawLine);
      const k = shownLine === rawLine ? count - seen : rawOf(count - seen, total, here);
      if (k < total) return start + nonSpaceOffset(rawLine, k);
      // The line's last shown characters, which no raw one stands for: the next line's first.
      count = seen + here;
    }
    seen += here;
    start += rawLine.length + 1;
  }
  return raw.length;
}

// The page holding the `count`-th non-space character (the last page when there are fewer).
export function pageAtCount(pages: readonly { text: string }[], count: number): number {
  let seen = 0;
  for (let i = 0; i < pages.length; i++) {
    seen += nonSpace(pages[i].text);
    if (count < seen) return i;
  }
  return Math.max(0, pages.length - 1);
}
// Non-space characters on the pages before `index`.
export function countBefore(pages: readonly { text: string }[], index: number): number {
  let seen = 0;
  for (let i = 0; i < Math.min(index, pages.length); i++) seen += nonSpace(pages[i].text);
  return seen;
}
export const pageForPosition = (raw: string, shown: string, pages: readonly { text: string }[], position: number) =>
  pageAtCount(pages, shownCount(raw, shown, position));
// The offset saved for a page: its first character's; page 1 is always 0.
export const positionOfPage = (raw: string, shown: string, pages: readonly { text: string }[], index: number) =>
  index <= 0 ? 0 : rawPosition(raw, shown, countBefore(pages, index));

// ---- The list and a document ----
export class Reader {
  engines: ReaderEngines = { ...DEFAULT_ENGINES };
  // capabilities.readerArchive: the bridge has refetch and archive (2026-11-30).
  links = false;
  setEngines(value: unknown) { this.engines = parseEngines(value); }
  setLinks(value: unknown) { this.links = value === true; }
  // capabilities.readerPage: the bridge takes pages from the 'Send to HUD Desk' bookmark (2026-11-30).
  pages = false;
  // True when the value changed (the phone card then draws again).
  setPages(value: unknown) { const before = this.pages; this.pages = value === true; return before !== this.pages; }
  // capabilities.readerDelete: POST /api/reader/delete (2026-11-30); an older bridge only hides.
  deletes = false;
  setDeletes(value: unknown) { this.deletes = value === true; }
  // capabilities.readerFiles: PDFs from Chat and Email, uploads from the phone (2026-11-30).
  files = false;
  // True when the value changed (the phone card then draws again).
  setFiles(value: unknown) { const before = this.files; this.files = value === true; return before !== this.files; }
  // capabilities.readerPdfEngines (2026-11-30): the 'PDF conversion' settings the bridge takes now (null:
  // a bridge without the setting), and the setting itself once read (null until then).
  pdfOptions: ReaderPdfSetting[] | null = null;
  pdfSetting: ReaderPdfSetting | null = null;
  // The proxy the cloud runs go through, from the settings answer (2026-11-30); undefined: not said.
  cloudProxy: ReaderCloudProxy | undefined = undefined;
  // True when the options changed (the phone then draws again).
  setPdfOptions(value: unknown) {
    const before = JSON.stringify(this.pdfOptions);
    this.pdfOptions = parsePdfOptions(value);
    if (!this.pdfOptions) this.pdfSetting = null;
    return before !== JSON.stringify(this.pdfOptions);
  }
  // Reads the setting from the bridge; true when it changed. A failed read keeps the last value.
  async readPdfSetting(): Promise<boolean> {
    if (!this.pdfOptions) return false;
    const before = this.pdfSetting;
    const proxy = JSON.stringify(this.cloudProxy);
    try {
      const answer = await api.reader.settings();
      this.pdfSetting = parsePdfSetting(answer) ?? this.pdfSetting;
      this.cloudProxy = parseCloudProxy(answer?.cloudProxy) ?? this.cloudProxy;
    } catch { /* kept */ }
    return before !== this.pdfSetting || proxy !== JSON.stringify(this.cloudProxy);
  }
  // Saves a new setting on the bridge; its errors ('engine not available', 'unknown setting') reject.
  async savePdfSetting(setting: ReaderPdfSetting) {
    const answer = await api.reader.setSettings(setting);
    const saved = parsePdfSetting(answer);
    if (!answer.ok || saved !== setting) throw new Error(t('readerNotDone'));
    this.pdfSetting = saved;
    const options = parsePdfOptions(answer.options);
    if (options) this.pdfOptions = options;
    this.cloudProxy = parseCloudProxy(answer.cloudProxy) ?? this.cloudProxy;
  }
  // The settings to offer: the bridge's options, and a saved one it no longer offers (its CLI is gone)
  // so the user sees what is set.
  pdfChoices(): ReaderPdfSetting[] {
    const options = this.pdfOptions ?? [];
    return PDF_SETTINGS.filter(setting => options.includes(setting) || setting === this.pdfSetting);
  }
  list(page: number, size?: number) { return api.reader.list(page, size); }
  choices(item: ReaderItem) { return convertChoices(item, this.engines); }
  linkActions(item: Pick<ReaderItem, 'source' | 'status'>) { return linkActions(item, this.links); }
  opensOnActions(item: Pick<ReaderItem, 'source' | 'status' | 'length'>) { return opensOnActions(item, this.links); }
}

// The page shown while a document converts; with the engine when the bridge says which (2026-11-30).
export const convertingText = (engine?: ReaderConvertEngine | null, processing?: PdfProcessing) => {
  const label = pdfProgressLabel(engine, processing);
  return label ? t('readerDocConvertingWith', label) : t('readerDocConverting');
};

// The 'when' of a debounced save: a page turn waits this long for the next one.
export const POSITION_SAVE_MS = 1500;

// The phone copy as a DocReader sees it (2026-12-07, docs/reader.md 'Reading without the PC'; main.ts offlineLink).
// offline(): the bridge is known to be unreachable, so a document is read from the phone with no call. read(): the stored
// document, or null. keep(): a document just read from the bridge is saved on the phone. position(): a place read; synced
// false = the bridge did not take it, so the phone queues it and sends it when the bridge is back; true = the stored place
// only moves. Returns false when the phone could not record it.
export type OfflineLink = {
  // id: a phone-only copy ('phone-' id, reader-paste.ts) is read from the phone even while the bridge is there.
  offline(id?: string): boolean;
  read(id: string): Promise<ReaderDocument | null>;
  keep(item: ReaderItem, doc: ReaderDocument): void;
  position(id: string, position: number, length: number | undefined, synced: boolean): Promise<boolean>;
  // Whether a failed call means 'the bridge is not there' (offline-store.ts isUnreachable).
  unreachable(error: unknown): boolean;
};

// A document in the shared reader. load() gives its text, or a short note while it converts or when
// it failed (no position is saved for a note). turned() is called after every page turn and saves
// the new place after POSITION_SAVE_MS; flush() saves at once (leaving the document).
export class DocReader implements ReaderSource {
  readonly title: string;
  readonly document = true;
  readonly imageWithoutReadout = true;
  redditThread = false;
  image?: ReaderSource['image'];
  // The text on screen is the document's own (not a note): positions apply.
  real = false;
  structure?: ReaderStructure;
  navigation?: ReaderNavigation;
  matches: ReaderMatch[] = [];
  matchIndex = -1;
  position: number;
  saveFailed = false;
  // The text on screen came from the phone's copy, not from the bridge (2026-12-07).
  fromPhone = false;
  // The length of the text on screen (2026-12-05): sent with each saved place, so a bridge that replaced the text
  // meanwhile (a library PDF's text layer, then Marker) moves the place in proportion.
  textLength: number | undefined;
  // A hold on the document (2026-11-30): main.ts sets it to the Delete Yes/No screen. Not hold, which
  // means voice input (Coding, Chat) and shows the hold hint in the status row.
  onHold?: () => void;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private pending: number | null = null;
  private saved: number;
  private saving: Promise<void> = Promise.resolve();

  constructor(readonly item: ReaderItem, private readonly link?: OfflineLink) {
    this.title = readerTitle(item);
    this.position = Math.max(0, Number.isFinite(item.position) ? item.position : 0);
    this.saved = item.opened ? this.position : -1; // never opened: the first save marks it opened
  }

  async load(): Promise<ReaderContent> {
    let doc: ReaderDocument;
    this.fromPhone = false;
    this.image = undefined;
    if (this.link?.offline(this.item.id)) {
      const local = await this.link.read(this.item.id);
      if (!local) { this.real = false; return { text: t('offlineNotOnPhone') }; }
      return this.take(local, true);
    }
    try {
      doc = await api.reader.doc(this.item.id);
    } catch (e) {
      const message = (e as Error).message;
      this.real = false;
      if (/converting/i.test(message)) return { text: convertingText(this.item.convertingWith, this.item.processing) };
      if (/not found|unknown/i.test(message)) return { text: t('readerDocMissing') };
      // The bridge is not there: the copy on the phone, when there is one.
      if (this.link?.unreachable(e)) {
        const local = await this.link.read(this.item.id);
        if (local) return this.take(local, true);
      }
      throw e;
    }
    if (doc.redditImages) this.image = (n, request) => api.reader.newsImage(doc.id, n, request);
    if (doc.text?.trim()) this.link?.keep(this.item, doc);
    return this.take(doc, false);
  }

  private take(doc: ReaderDocument, fromPhone: boolean): ReaderContent {
    if (!doc.text?.trim()) {
      this.real = false;
      return { text: this.item.status === 'failed' && this.item.error ? t('readerDocFailed', this.item.error) : t('readerDocEmpty') };
    }
    this.real = true;
    this.fromPhone = fromPhone;
    this.redditThread = doc.redditThread === true;
    this.textLength = doc.text.length;
    this.structure = doc.structure;
    if (Number.isFinite(doc.position) && doc.position >= 0) this.position = doc.position;
    if (doc.engine !== undefined) this.item.engine = doc.engine;
    return { text: doc.text };
  }

  // The status row (2026-11-30): a PDF's engine and where it ran ('Marker (local)', 'Claude (cloud)');
  // 'place not saved' takes its place when a save failed. A paywalled link's kept start (2026-12-04) says
  // 'Only the start (paywall)'. Other documents show nothing there.
  // A library PDF whose better engine still runs (2026-12-05, item.upgrading): 'Converting with Marker (local)…'; its text
  // replaces this one when the document is opened next.
  statusText = () => this.saveFailed ? t('readerPlaceNotSaved')
    : this.real && this.fromPhone ? t('offlineStatusOnPhone')
    : this.real && this.item.status === 'failed' && this.item.partial ? t('readerPartial')
      : this.real && this.item.upgrading ? (this.item.processing ? pdfProgressLabel(this.item.upgrading, this.item.processing)!
        : pdfProgressText(this.item.upgrading))
      : this.real && this.item.kind === 'pdf' && isConvertEngine(this.item.engine) ? pdfEngineLabel(this.item.engine) : ' ';

  // After the document is on screen: a document never opened is marked opened (with its place).
  afterDisplay = async () => {
    if (!this.real || this.item.opened) return;
    this.turned(this.position, true);
    await this.flush();
  };

  turned(position: number, now = false) {
    if (!this.real) return;
    this.position = position;
    this.pending = position;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    if (!now) this.timer = setTimeout(() => { this.timer = undefined; void this.flush(); }, POSITION_SAVE_MS);
  }

  flush(): Promise<void> {
    if (this.timer !== undefined) { clearTimeout(this.timer); this.timer = undefined; }
    const position = this.pending;
    this.pending = null;
    if (position === null || position === this.saved) return this.saving;
    this.saving = this.saving.then(async () => {
      const link = this.link;
      // The bridge is known to be away, or this copy came from the phone: the place goes to the phone's queue.
      const queue = async () => {
        if (!link || !(await link.position(this.item.id, position, this.textLength, false))) { this.saveFailed = true; return; }
        this.saved = position;
        this.item.position = position;
        this.item.opened = true;
        this.saveFailed = false;
      };
      if (link?.offline(this.item.id)) return queue();
      try {
        const result = await api.reader.position(this.item.id, position, this.textLength);
        if (!result.ok) throw new Error('not saved');
        this.saved = position;
        this.item.position = position;
        this.item.opened = true;
        this.saveFailed = false;
        void link?.position(this.item.id, position, this.textLength, true).catch(() => false);
      } catch (e) {
        if (link?.unreachable(e)) return queue();
        this.saveFailed = true;
      }
    });
    return this.saving;
  }
}
