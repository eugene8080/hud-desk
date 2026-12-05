// Library folders: the rows of the browser on the glasses and the phone (2026-12-05; docs/reader.md 'Library folders').
// Eugene: "instead of loading all these documents you can just navigate around this directory before selecting the PDF
// or document you want to read." The bridge lists one folder at a time (GET /api/reader/browse) and makes a document
// only when a file is opened (POST /api/reader/open); main.ts draws the screens, this module the words on them.
//
// Rows, in the menu's columns (marker | title | [right]):
//   a library folder  '  Books            [OneDrive]'   (its sync client; [Not available] when it is gone)
//   a folder          '  Fiction          [Folder]'
//   a file            '  Handbook         [PDF|2.4 MB]' (never opened), '- Handbook  [PDF|35%]' (opened, read to 35%),
//                     '  Sea book         [EPUB|1.2 MB]' (an EPUB book, 2026-12-05 with reader-navigate),
//                     '  Atlas            [PDF|Online|80 MB]' (a sync client's online-only file: opening it downloads it)
//   a recent document '- Handbook         [PDF|35%]'
// The marks follow the Reader list's: '/' never opened, '-' opened; a file that is not a document yet has none.
import type { LibraryEntry, LibraryRoot, LibrarySort, LibrarySuggestion, ReaderItem, ReaderKind } from './api';
import { intlLocale, t } from './i18n';
import { readerKindLabel, readerTitle } from './reader-module';
import type { SessionColumns } from './session-list';

// The phone's saved choices: the last folder per library folder ({ rootId: path }) and the sort.
export const BROWSE_LAST_KEY = 'reader-browse-last';
export const BROWSE_SORT_KEY = 'reader-browse-sort';

export const parseSort = (value: unknown): LibrarySort => (value === 'modified' ? 'modified' : 'name');
export const nextSort = (sort: LibrarySort): LibrarySort => (sort === 'name' ? 'modified' : 'name');
// 'Sort: Name' / 'Sort: Modified': the browser's first row on the glasses (a click switches) and the phone's toggle.
export const sortRowLabel = (sort: LibrarySort) => t(sort === 'modified' ? 'readerBrowseSortModified' : 'readerBrowseSortName');

// { rootId: relative path } from the phone's store; anything else gives {}.
export function parseLastFolders(value: string | null | undefined): Record<string, string> {
  try {
    const data = JSON.parse(value ?? '{}');
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
    return Object.fromEntries(Object.entries(data as Record<string, unknown>)
      .filter((entry): entry is [string, string] => /^[0-9a-f]{16}$/.test(entry[0]) && typeof entry[1] === 'string' && entry[1].length <= 4096));
  } catch { return {}; }
}

export const childPath = (path: string, name: string) => (path ? `${path}/${name}` : name);
export const parentPath = (path: string) => path.split('/').slice(0, -1).join('/');
// A file's title without its extension (the kind is in the right column).
export const fileTitle = (name: string) => name.replace(/\.(pdf|txt|md|markdown|epub)$/i, '') || name;

// A file size in the interface language's number format: '820 B', '12 KB', '2.4 MB', '35 MB'.
export function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  const format = (value: number, digits: number) => new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: digits }).format(value);
  if (bytes < 1024) return `${format(bytes, 0)} B`;
  if (bytes < 1024 * 1024) return `${format(Math.max(1, Math.round(bytes / 1024)), 0)} KB`;
  const mb = bytes / (1024 * 1024);
  return `${format(mb < 10 ? Math.round(mb * 10) / 10 : Math.round(mb), 1)} MB`;
}

// How far a document has been read, 0..100 (the place over the length).
export function progressOf(doc: { position: number; length: number }): number {
  if (!(doc.length > 0) || !Number.isFinite(doc.position)) return 0;
  return Math.max(0, Math.min(100, Math.round(doc.position * 100 / doc.length)));
}

const right = (...parts: (string | false | undefined)[]) => `[${parts.filter(Boolean).join('|')}]`;

// A library folder's row: its name, and its sync client ('OneDrive', 'Dropbox', 'Google Drive') or that it is missing.
export function rootColumns(root: Pick<LibraryRoot, 'label' | 'available' | 'client'>): SessionColumns {
  return { marker: '', title: root.label, right: !root.available ? right(t('readerBrowseMissing')) : root.client ? right(root.client) : '', preserveSuffix: false };
}

// A state's word, as the Reader list says it, or the read share once opened.
function docState(kind: ReaderKind, doc: { status: ReaderItem['status']; opened: boolean; position: number; length: number }): string | null {
  if (doc.status === 'converting') return right(readerKindLabel(kind), t('readerConverting'));
  if (doc.status === 'failed') return right(readerKindLabel(kind), t('readerFailedShort'));
  if (doc.status === 'waiting') return right(readerKindLabel(kind), t('readerWaitingShort'));
  return doc.opened && doc.length > 0 ? right(readerKindLabel(kind), `${progressOf(doc)}%`) : null;
}

// A folder or a file of a folder page.
export function entryColumns(entry: LibraryEntry): SessionColumns {
  if (entry.type === 'folder') return { marker: '', title: entry.name, right: right(t('readerBrowseFolder')), preserveSuffix: false };
  const kind = entry.kind ?? 'text';
  const doc = entry.doc;
  const state = doc ? docState(kind, doc) : null;
  return {
    marker: doc ? (doc.opened ? '-' : '/') : '',
    title: fileTitle(entry.name),
    right: state ?? right(readerKindLabel(kind), entry.online && t('readerBrowseOnline'), formatSize(entry.size ?? NaN)),
    busy: doc?.status === 'converting', preserveSuffix: false,
  };
}

// A row of the Recent view: the document, and how far it has been read.
export function recentColumns(item: ReaderItem): SessionColumns {
  return { marker: item.opened ? '-' : '/', title: readerTitle(item),
    right: docState(item.kind, item) ?? right(readerKindLabel(item.kind), `${progressOf(item)}%`),
    busy: item.status === 'converting', preserveSuffix: false };
}

// The folder's place as the page's title: 'Books/Fiction/Sea stories', shortened from the left to what `fits`
// ('…/Fiction/Sea stories', then '…/Sea stories', then '…a stories'), so the folder on screen stays readable.
export function shortenLeft(path: string, fits: (text: string) => boolean): string {
  if (fits(path)) return path;
  const parts = path.split('/');
  for (let keep = parts.length - 1; keep >= 1; keep--) {
    const shown = `…/${parts.slice(-keep).join('/')}`;
    if (fits(shown)) return shown;
  }
  const last = Array.from(parts.at(-1) ?? '');
  while (last.length > 1 && !fits(`…${last.join('')}`)) last.shift();
  return `…${last.join('')}`;
}
// The library folder's name, then the path below it.
export const folderTitle = (rootLabel: string, path: string) => (path ? `${rootLabel}/${path}` : rootLabel);

// A suggestion on the phone: 'Documents', 'Desktop' (in the interface language), or the sync client and the
// folder's own name ('OneDrive', 'OneDrive - Example', 'Google Drive · My Drive (G:)').
export function suggestionLabel(suggestion: Pick<LibrarySuggestion, 'kind' | 'name' | 'client'>): string {
  if (suggestion.kind === 'documents') return t('libraryDocuments');
  if (suggestion.kind === 'desktop') return t('libraryDesktop');
  const client = suggestion.client ?? '';
  return !client || suggestion.name.toLowerCase().startsWith(client.toLowerCase()) ? suggestion.name : `${client} · ${suggestion.name}`;
}
