// Phone page (the Even app's WebView): connection status, the same Filter by
// Agent / Filter by Workspace selections the glasses use, and provider usage.
// Session titles and workspace names come from the PC, so every value is set with
// textContent, never innerHTML.
import { api, currentBase, type ReaderCloudProxy, type ReaderConvertEngine, type ReaderEngine, type ReaderFileAdded, type ReaderItem, type ReaderList, type ReaderPdfSetting, type Thread, type Usage, type Workspace } from './api';
import { filterAgents, agentFilterName, matchesAgent, originThreads, originLabel, SESSION_ORIGINS, workspaceScopes, workspaceSections, toggleWorkspace, workspaceSummary, type SessionOrigin, type WorkspaceScope, type WorkspaceSelections } from './filters';
import { formatReset, RESET_MODES, usageProviders, usageSectionLabel, usageSections, type ResetMode } from './usage-reset';
import { CHAT_SORTS, CODING_SORTS, sortLabel, type ChatSort, type CodingSort } from './sort';
import { extraDimmingLabel, intlLocale, LANG_NAMES, t as tr, type Key, type Lang } from './i18n';
import { accountName, mailLabelName, mailLabelUnread, matchesMailLabel, type AccountLabels } from './mail';
import { moduleLabel, type GlassModule } from './session-list';
import { phoneCodingBoard } from './phone-coding-board';
import type { BoardCard } from './api';
import { chatTime, parseChatTranslate, type ChatTranslateChoice } from './chat';
import { docActionLabel as actionLabel, docAsksFirst as asksFirst, readerKindLabel, readerTitle, choiceLabel, isConvertEngine, pdfEngineLabel, pdfProgressText, pdfSettingLabel, pdfSettingNote, cloudProxyLine, type DocAction, type LinkAction } from './reader-module';
import { createSendPages, type SendCodes } from './reader-send';
import type { MirrorRow, ReaderMirror } from './reader-mirror';
import { DEFAULT_NEWS_VIEW, NEWS_VIEW_FIELDS, NEWS_VIEW_OPTIONS } from './news-view';
import type { ReaderTab } from './reader-tabs';
import { createReaderFolder, FOLDER_ISSUES } from './reader-folder';
import { createPhoneLibrary } from './phone-library';
import { createPhoneNews } from './phone-news';
import { createPhoneMarkets } from './phone-markets';
import type { ShareCompany } from './company-share';
import type { MarketQuotaInfo, MarketQuote, MarketQuotes, MarketSecurity, MarketWatchlist, MarketsSettings, MarketsSource } from './markets';
import type { MarketThreshold } from './markets-read';
import { createPhoneOffline } from './phone-offline';
import { createPhonePaste } from './phone-paste';
import type { PasteResult } from './reader-paste';
import type { FileResult, PhoneFile } from './reader-file-phone';
import { copyPicture, copyText, openShareSheet, shareDiagLine, shareDocument, shareDocumentText, shareSupport, SHARE_FOOTER_KEY, SITE_URL, type SharePictureNote, type ShareResult } from './share';
import { chatShareMessage } from './chat-share';
import { sendToChatView } from './phone-chat';
import { aiMarker, aiEffortName, aiEfforts, aiEngineName, aiEngineRows, aiError, aiModelId, aiModelName, aiModels, aiEngineModelLabel, aiDefaultFallbackLine, resolveAiDefault } from './ai-chat';
import { createPhoneCalendar } from './phone-calendar';
import { createPhoneLocalCloudAi } from './phone-local-cloud-ai';
import { applyRegionMark, defaultPhoneAiTranscriber, isPhoneAi, PHONE_AI, PHONE_AI_KEY_URL, PHONE_AI_TRANSCRIBER_AUDIO, PHONE_AI_TRANSCRIBER_BRIDGE, PHONE_AI_TRANSCRIBER_OFF, PHONE_AI_TRANSCRIBERS, type PhoneAi, type PhoneAiTranscriber, type PhoneAiTranscriberPricing } from './ai-phone';
import type { AiCatalog, AiCatalogModel, AiEngine, AiEngineChoice, AiEngineId, AiEvent, AiSettings, AiSummary, ChatItem, ChatPage, MailAccount, NewsOverview, ReaderExported, ReaderExportFolder, ReaderExportSettings, ReaderShareSource } from './api';
import { syncPickRows, watchPickRows } from './pick-rows';
import { bindSwipeDelete, swipeDeletes, type DeleteList } from './swipe-delete';
import { createKeyField } from './phone-key-field';
import { createPhoneChesly, type PhoneCheslyDeps } from './phone-chesly';
import { createCardController } from './phone-card';

// Codex and the Codex workspace engine share the CLI's 'auto' model and its model notes (2026-12-18: one Codex).
const isCodexEngine = (id: string) => id === 'codex' || id === 'codex-workspace';

export type Connection =
  | { state: 'connected'; ms: number }
  | { state: 'demo' }
  | { state: 'offline'; error: string }
  | { state: 'unpaired'; test?: boolean }
  | { state: 'connecting' };

// The modules whose list page the phone shows as a card: Coding 'Sessions', Email 'Mail', Messaging 'Chats'.
export type ListModule = 'coding' | 'email' | 'chat';
// One row of the glasses' list page (main.ts glassesList): key = what a tap opens (none: a note row such as
// 'Loading more…'); the glasses' marker ('/' unread, '-' read, '?' unknown); the title and what the glasses
// keep after it ('{3}' unread messages, ' *PDF*'); the right column ('[orca-glass/Claude]', a date,
// '[22:17|WhatsApp]'); busy: the moving dot of a working session or a loading row; cursor: the glasses'
// cursor is on it.
export type GlassesRow = { key?: string; marker: string; title: string; suffix: string; right: string; busy: boolean; cursor: boolean };
// count: row 0's range on the glasses ('1-7 of 23').
// search: the Messaging Search row's text (Messaging only), so the phone's field shows what was typed on a keyboard or heard.
export type GlassesList = { rows: GlassesRow[]; count: string; search?: string; searchCursor?: boolean };
// Phone-only choices kept in the Even app's storage (loaded by main.ts at start; demo mode has its own).
// Fold state keys ('phone-ai-open', 'phone-closed', 'phone-open', 'phone-settings-open') are kept in the
// type union for backwards-compatible storage reads, while every card now starts closed and closes on return.
// 'phone-share-footer' (2026-12-01): 'off' leaves the HUD Desk line off shared documents (share.ts).
export type PhonePrefKey = 'phone-ai-open' | 'phone-closed' | 'phone-open' | 'phone-settings-open' | typeof SHARE_FOOTER_KEY;

export type PhoneDeps = {
  onPageChange?(): void;
  phonePref(key: PhonePrefKey): string;
  setPhonePref(key: PhonePrefKey, value: string): Promise<void>;
  // Settings > Email accounts: every mailbox the bridge has, with its state.
  mailAccounts(): Promise<MailAccount[]>;
  // Home > AI Chat > Recent chats: the newest chats, one opened on the glasses, one deleted (2026-12-01).
  aiChats(): Promise<AiSummary[]>;
  aiChatEngineOffered(): boolean;
  aiDefaultEngine?(): AiEngineId | null;
  setAiDefaultEngine?(engine: AiEngineId): Promise<void>;
  aiEngineChoices(id: string): Promise<{ engines: AiEngine[] }>;
  aiDetail(id: string): ReturnType<typeof api.ai.detail>;
  aiSettings(existing?: AiSettings): Promise<AiSettings>;
  phoneAiSettings(): boolean;
  phoneAiAvailable(): boolean;
  phoneAiCanOpen(): boolean;
  phoneAiCatalog(): ReturnType<PhoneAi['catalog']>;
  phoneAiTranscriber(): string;
  phoneAiKeyHint?(): string;
  setPhoneAiPreset(model: string, effort: string | null, transcriber?: string): Promise<void>;
  setPhoneAiWeb?(enabled: boolean): Promise<void>;
  setPhoneAiKey(key: string | null): Promise<void>;
  newAiChat(): unknown;
  changeAiChatEngine(id: string, choice: AiEngineChoice): Promise<AiSummary>;
  openAiChat(id: string): Promise<void>;
  deleteAiChat(id: string): Promise<void>;
  swipeDeleteChanged(list: DeleteList, preview?: boolean): void;
  // The glasses' list page for the module page's module (null: the glasses have not shown it yet), and a row
  // opened on the glasses (the same handler as a click there; it throws when the row is gone).
  glassesList(module: ListModule): GlassesList | null;
  openGlassesRow(module: ListModule, key: string): Promise<void>;
  // The Messaging Search field on the phone (2026-12-18): typed text filters the glasses' list too; empty clears it.
  chatSearch?(query: string): void;
  aiSupported(): boolean;
  // Google Calendar in AI Chat (2026-12-02; app/src/phone-calendar.ts): the bridge has the Calendars routes, and
  // the event the AI chat open on the glasses proposed (the same review as the glasses page: Add / Cancel).
  aiCalendarOffered(): boolean;
  // Local or cloud AI (2026-12-05; app/src/phone-local-cloud-ai.ts): capabilities.localCloudAi.
  localCloudAiOffered(): boolean;
  aiEventReview(): { event: AiEvent; sending: boolean; note: string } | null;
  addAiEvent(): Promise<void>;
  cancelAiEvent(): Promise<void>;
  updateAiEngines(engines: AiEngineId[]): void;
  modules(): { offered: readonly GlassModule[]; selected: GlassModule };
  setModule(module: GlassModule): Promise<void>;
  mailLabels(): Promise<AccountLabels[]>;
  selectedMailLabels(): ReadonlySet<string>;
  toggleMailLabel(key: string): Promise<void>;
  // Filter by email address: mailboxes switched off on both screens.
  mailAccount(): string | undefined;
  selectMailAccount(id: string): Promise<void>;
  chatNetworks(): Promise<string[]>;
  chatNetworkSelected(name: string): boolean;
  toggleChatNetwork(name: string, networks: string[]): Promise<void>;
  chatTranslate(): ChatTranslateChoice | boolean;
  chatTranslateTargets?(): readonly Lang[];
  chatTranslateAvailable(): boolean;
  setChatTranslation(target: ChatTranslateChoice): Promise<void>;
  // Messaging's order (2026-12-02; app/src/sort.ts): Recent or Unread first, one saved setting with the
  // glasses' Filter by Network sort row; offered only by a bridge that sorts (capabilities.chatSort).
  chatSort(): ChatSort;
  chatSortOffered(): boolean;
  setChatSort(sort: ChatSort): Promise<void>;
  // The glasses own these values; the phone reads and writes them through main.ts
  // so both screens stay in step (main re-renders the glasses after a phone change).
  // origin: Sessions All / Orca Panes / Unattached (2026-11-30), applied before the agent and workspace.
  filters(): WorkspaceSelections & { origin: SessionOrigin; provider: string };
  reconcileSessionFilters?(threads: Thread[], catalog?: Workspace[]): void;
  setSessionOrigin(origin: SessionOrigin): Promise<void>;
  // Coding's order (2026-12-02; app/src/sort.ts): Recent or Agent activity, one saved setting with the glasses'
  // Filter by Agent row and long-press menu row; offered while the bridge sends Orca's times (capabilities.codingSort).
  codingSort(): CodingSort;
  codingSortOffered(): boolean;
  codingBoardOffered(): boolean;
  openBoardCard(card: BoardCard): Promise<void>;
  setCodingSort(sort: CodingSort): Promise<void>;
  setProvider(id: string): Promise<void>;
  setWorkspaces(scopes: WorkspaceScope[], value: Set<string> | null): Promise<void>;
  resetMode(): ResetMode;
  setResetMode(mode: ResetMode): Promise<void>;
  agentName(id: string): string;
  // The glasses reader's display (Settings tab): the long-press menu's Font, Background with its
  // Halo switch, and Extra dimming. Lists and labels come from main.ts, as the glasses show them.
  // Menu font (2026-11-30): the module lists' own font ('list-text'), set apart from the reader font.
  reader(): ReaderSettings;
  setReaderFont(id: string): Promise<void>;
  setMenuFont(id: string): Promise<void>;
  setReaderBackground(id: string): Promise<void>;
  setReaderHalo(on: boolean): Promise<void>;
  setReaderInk(level: number): Promise<void>;
  // The Reader module's documents (Home tab, when Reader is the module): the list, a pasted link or
  // text to add, and per PDF the conversions the bridge offers; Remove for every document. main.ts
  // makes the bridge calls so the glasses' list follows.
  readerList(page: number): Promise<ReaderList>;
  readerChoices(item: ReaderItem): ReaderConvertEngine[];
  addToReader(value: string): Promise<string>;
  convertDocument(item: ReaderItem, engine: ReaderConvertEngine): Promise<void>;
  // Delete (2026-11-30): the document leaves the library (a PC folder file goes to its Recycle Bin).
  deleteDocument(item: ReaderItem): Promise<void>;
  removePhoneCopy(item: ReaderItem): Promise<void>;
  // A tap on a document's title opens it on the glasses (2026-11-30).
  openOnGlasses(item: ReaderItem): Promise<void>;
  // The Documents card's tab control (phone-mirror-reader, 2026-12-07): the glasses' Reader switches to this tab too.
  readerSelectTab?(tab: ReaderTab): Promise<void>;
  // Library folders (2026-12-05; capabilities.readerLibrary; app/src/phone-library.ts): offered, and a file read on the
  // glasses (main.ts openLibraryFromPhone).
  libraryOffered?(): boolean;
  // News feeds (2026-12-07; capabilities.readerNews; app/src/phone-news.ts): offered, and the feeds changed (the app reads the
  // capabilities again: the glasses' News row).
  newsOffered?(): boolean;
  newsChanged?(overview: NewsOverview): void;
  // Markets (app/src/phone-markets.ts): the phone card shares the watchlist and ticker reads with the glasses.
  marketsOffered?(): boolean;
  marketsNeedsPhoneKey?(): boolean;
  marketsAutomaticSource?(): boolean;
  marketsSource?(): MarketsSource;
  marketsReadWatchlist?(force?: boolean): Promise<MarketWatchlist>;
  marketsSavedWatchlist?(provider: string): MarketQuotes | undefined;
  marketsSavedSecurity?(provider: string, symbol: string, company: boolean): MarketSecurity | undefined;
  marketsSaveWatchlist?(provider: string, answer: MarketQuotes): void;
  marketsSaveSecurity?(provider: string, symbol: string, company: boolean, result: MarketSecurity): void;
  marketsDiag?(line: string): void;
  marketsChanged?(settings?: MarketsSettings): void;
  marketsKeySaved?(provider?: string): boolean;
  marketsKeyHint?(provider?: string): string;
  marketsSaveKey?(key: string, provider?: string): Promise<void>;
  marketsCreditsToday?(provider?: string): number;
  marketsQuota?(provider?: string): MarketQuotaInfo[];
  marketsMark?(provider: string, quote: MarketQuote, reading: boolean, failed: boolean): string;
  marketsThreshold?(): MarketThreshold;
  marketsSetThreshold?(value: MarketThreshold): Promise<void>;
  marketsSeenOnPhone?(provider: string, symbol: string, result: MarketSecurity): void;
  marketsChoiceSource?(): MarketsSource;
  // Settings > Markets 'Cached on your PC' (bridge/markets-watchlist-cache.mjs).
  marketsCacheStats?(where: 'pc' | 'phone'): Promise<{ securities: number; bytes: number }>;
  marketsClearCache?(where: 'pc' | 'phone'): Promise<{ securities: number; bytes: number }>;
  // A tap on a watchlist ticker opens that security on the glasses (main.ts openMarketFromPhone, 2026-12-10).
  marketsOpenOnGlasses?(symbol: string, request: Promise<MarketSecurity>): unknown;
  // Reading without the PC (2026-12-07; app/src/phone-offline.ts, main.ts): the phone copy of documents and News articles.
  // copyAvailable: not Demo mode. copyKeep(item, true) saves a document on the phone and keeps it; false removes the copy.
  copyAvailable?(): boolean;
  copyStatus?(): import('./offline-store').OfflineStatus | null;
  copyWhy?(): string;
  copySyncing?(): boolean;
  copyOpen?(): void;
  copySyncNow?(): Promise<void>;
  copyClear?(): Promise<void>;
  copySetLimitMb?(mb: number): Promise<void>;
  copyKept?(id: string): boolean;
  copyKeep?(item: ReaderItem, on: boolean): Promise<'kept' | 'removed' | 'nospace' | 'needs-pc' | 'off'>;
  // Save from Chrome without the PC (2026-12-19; phone-paste.ts, reader-paste.ts): offered = the tier switch allows it and
  // this is not Demo mode; pastePage saves the clipboard's page or text on the phone (and sends it to the PC when it is there).
  pasteOffered?(): boolean;
  pastePage?(raw: string): Promise<PasteResult>;
  // Open a file without the PC (2026-12-19; reader-file-phone.ts): a PDF with text, text, Markdown or HTML from this phone.
  openPhoneFile?(file: PhoneFile, progress?: (done: number, total: number) => void): Promise<FileResult>;
  openLibraryFile?(root: string, path: string, progress?: (note: string) => void): Promise<void>;
  // A file from this phone (2026-11-30; capabilities.readerFiles): PDF, text or Markdown, up to 50 MB.
  readerFilesOffered(): boolean;
  uploadToReader(file: { name: string; size: number; arrayBuffer(): Promise<ArrayBuffer> }): Promise<ReaderFileAdded>;
  // Link documents (2026-11-30): Fetch again, and Save to Wayback for a failed one (it publishes the
  // link: the card asks first).
  readerLinkActions(item: ReaderItem): LinkAction[];
  linkDocument(item: ReaderItem, action: LinkAction): Promise<void>;
  // 'Send to HUD Desk' (2026-11-30): offered by the bridge (capabilities.readerPage), and the bookmark's code
  // (fresh = a new add-only key; older bookmarks stop working); since 2026-12-04 also the setup address of the
  // Android share target and the desktop extension (absent from older bridges).
  readerPagesOffered(): boolean;
  readerBookmarklet(fresh: boolean): Promise<SendCodes>;
  readerBrowserSites(sites?: string[]): Promise<string[] | undefined>;
  // The 'PDF conversion' setting (2026-11-30; Settings tab), kept on the bridge: null when the bridge has
  // none. value: the saved setting (null until read); options: what the bridge takes now; choices: what
  // the list shows (the options, and a saved Claude or Codex whose CLI is gone, marked unavailable).
  // proxy (2026-11-30): the proxy the cloud runs go through; undefined from a bridge that does not say.
  pdfSetting(): { value: ReaderPdfSetting | null; options: readonly ReaderPdfSetting[]; choices: readonly ReaderPdfSetting[]; proxy?: ReaderCloudProxy } | null;
  setPdfSetting(setting: ReaderPdfSetting): Promise<void>;
  // Sharing (2026-12-01; app/src/share.ts): a Reader document's title, text and web address.
  readerDocument(id: string): Promise<{ title: string; text: string; url?: string }>;
  // Save on the PC (capabilities.readerExport): the export folder (never inside the Reader folder), a
  // document's shared text as .md and the glasses picture as .png.
  exportOffered(): boolean;
  exportFolder(): Promise<ReaderExportSettings>;
  setExportFolder(path: string | null, create: boolean): Promise<ReaderExportSettings>;
  exportText(name: string, text: string): Promise<ReaderExported>;
  exportImage(name: string, png: Uint8Array): Promise<ReaderExported>;
  // The glasses picture (glasses-shot.ts): PNG bytes of the screen over the strip's scene, and its file
  // name; null when the glasses show nothing. glassesPrivate: the sheet shows a warning before sharing
  // (mail, chats, session or AI chat text, or licensed market data). glassesShareNote: which line;
  // absent means the private-modules line when glassesPrivate is true (app/src/share.ts).
  glassesPicture(): Promise<{ png: Uint8Array; name: string } | null>;
  glassesPrivate(): boolean;
  glassesShareNote?(): SharePictureNote | null;
  // Send to a chat (2026-12-02; capabilities.chatShare, Messaging offered): the recent chats for the picker
  // (newest first, every network), what a document's message carries (its link, else the file the bridge
  // attaches), and the two sends: a document (the bridge reads its file itself) and the glasses picture.
  chatShareOffered(): boolean;
  marketsMountShare?(panel: HTMLElement, company: ShareCompany, provider: string): void;
  recentChats(page: number): Promise<ChatPage>;
  shareSource(id: string): Promise<ReaderShareSource>;
  // attach (2026-12-02): the web article's text goes as its .txt (the review named it).
  sendDocToChat(chat: ChatItem, readerId: string, text: string, sendId: string, attach: boolean): Promise<void>;
  sendPictureToChat(chat: ChatItem, png: Uint8Array, name: string, sendId: string): Promise<void>;
  // Optional Chesly phone-side Messaging & Email source (2026-12-15; docs/chesly.md).
  chesly?: PhoneCheslyDeps;
  // The optional mail signature (2026-12-01; off by default), added to mail drafts at review (main.ts).
  mailSignature(): boolean;
  setMailSignature(on: boolean): Promise<void>;
};

// font: the reader font; menuFont: the menu font. Both choose from `fonts` (Native first).
export type ReaderSettings = {
  font: string;
  menuFont: string;
  fonts: { id: string; label: string }[];
  background: string;
  backgrounds: { id: string; label: string }[];
  halo: boolean;
  ink: number;
  inks: number[];
};

// The Reader card reads its list again while shown: every 20 s, every 3 s while one converts.
export const DOCS_POLL_MS = 20_000, DOCS_CONVERTING_MS = 3000;

// Dictionary keys, looked up at render time so a language change applies at once.
// The style lab's words for the reset modes (PC time / Phone time / Time left); the glasses keep their own.
const MODE_LABEL: Record<ResetMode, Key> = { computer: 'resetPc', phone: 'resetPhone', absolute: 'resetLeft' };
const MAIL_SETUP: Readonly<Record<string, Key>> = {
  gmail: 'mailAddGmail', yahoo: 'mailAddYahoo', icloud: 'mailAddIcloud',
  aol: 'mailAddAol', fastmail: 'mailAddFastmail', imap: 'mailAddImap',
};
// The module tabs' icons (style lab; inline SVG in the text colour, static markup).
const MODULE_ICON: Record<GlassModule, string> = {
  coding: '<path d="M4 6l6 6-6 6"/><path d="M12 18h8"/>',
  email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5 12 13l8.5-6.5"/>',
  chat: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>',
  reader: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 12h7M9 16h5"/>',
  // A sparkle and a small plus, so it stays a spark at bar size and does not read as the Markets chart.
  ai: '<path d="M11 3.5 12.6 8.4 17.5 10 12.6 11.6 11 16.5 9.4 11.6 4.5 10 9.4 8.4z"/><path d="M18 14v4M16 16h4"/>',
  // Markets (2026-12-10): a rising line over an axis, arrow at the end.
  markets: '<path d="M3 20h18"/><path d="M4 16l5-5 4 3 7-8"/><path d="M14 6h6v6"/>',
};
const iconSvg = (paths: string) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
  'stroke-linejoin="round" aria-hidden="true" focusable="false">' + paths + '</svg>';
// The mailbox's provider as the lab's tag (bridges before 2026-12-01 do not say).
// A conversion engine as a short pill: local ones say so; Claude and Codex are cloud by name.
const engineShort = (engine: ReaderConvertEngine) => engine === 'text' ? tr('docLocalEngine', tr('docTextEngine'))
  : engine === 'marker' ? tr('docLocalEngine', 'Marker') : engine === 'claude' ? 'Claude' : 'Codex';
const SHARE_SVG = iconSvg('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>');
const TRASH_SVG = iconSvg('<path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 13h10l1-13"/><path d="M9 7V4h6v3"/>');
const providerTag = (account: MailAccount) => account.provider === 'imap' ? 'IMAP'
  : account.provider === 'gmail' ? 'Gmail'
    : account.provider === 'chesly' ? 'Chesly' : '';
// Keep the tapped fold / drop-down row at the same place on the screen while its body (or another body above it)
// opens or closes (Eugene, 2026-12-08: expanding AI Chat providers and Settings folds shifted the page). Measure
// the row's top, run the change, then scroll by the difference. `again` finds the row after a re-render that
// replaces it (AI Chat engine sections).
export function keepInPlace(anchor: Element, change: () => void, again?: () => Element | null | undefined): void {
  const topOf = (node: Element | null | undefined) =>
    node && typeof (node as HTMLElement).getBoundingClientRect === 'function'
      ? (node as HTMLElement).getBoundingClientRect().top
      : null;
  const before = topOf(anchor);
  const host = anchor.closest?.<HTMLElement>('main');
  change();
  if (before == null || typeof window === 'undefined') return;
  if (host) host.style.paddingBottom = '';
  const after = topOf(again ? again() : anchor);
  if (after == null) return;
  const delta = after - before;
  if (!delta) return;
  // Near the bottom, collapsing the last card or provider can shorten the page past the old
  // scroll position. Reserve only the space needed to keep the tapped row in place.
  const scroller = host?.ownerDocument.scrollingElement;
  if (host && scroller && delta > 0) {
    const shortfall = window.scrollY + delta + window.innerHeight - scroller.scrollHeight;
    if (shortfall > 0) host.style.paddingBottom = Math.ceil(shortfall) + 'px';
  }
  if (typeof window.scrollBy === 'function') window.scrollBy(0, delta);
  else if (typeof window.scrollTo === 'function') {
    const y = (typeof window.scrollY === 'number' ? window.scrollY : 0) + delta;
    window.scrollTo(0, y);
  }
}
// The phone page's two pages (2026-12-03): 'home' shows the cards of the module the glasses show (the bottom
// bar's module buttons), 'settings' the Settings page (the bar's Settings button).
export type PhonePage = 'home' | 'settings';
// The card of each module's list page: its list, the range chip in its title, its status line.
const LIST_CARDS: Record<ListModule, { card: string; list: string; count: string; status: string }> = {
  coding: { card: 'sessions-card', list: 'sessions-list', count: 'sessions-count', status: 'sessions-status' },
  email: { card: 'mail-list-card', list: 'mail-list', count: 'mail-list-count', status: 'mail-list-status' },
  chat: { card: 'chat-list-card', list: 'chat-list', count: 'chat-list-count', status: 'chat-list-status' },
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export function createPhone(deps: PhoneDeps) {
  let threads: Thread[] = [];
  let catalog: Workspace[] = [];
  let usage: Usage | null = null;
  const codingBoard = phoneCodingBoard(() => render(), card => deps.openBoardCard(card));
  let usageError = '';
  let loaded = false;
  let loading: Promise<void> | null = null;
  let workspacesOpen = false;
  let lastConnection: Connection = { state: 'connecting' };
  let bridgeUpdate = false;
  let mailGroups: AccountLabels[] | null = null;
  let mailError = false;
  let mailRequest = 0;
  let mailLoading = false;
  let networkCatalog: string[] | undefined;
  let networkError = false;
  let networkRequest: Promise<void> | undefined;
  const names = new Map<string, string>();
  // Reader card: the documents (null = not read yet), a failed read, the request in flight (a newer
  // one wins), and the Claude/Codex/Remove choice waiting for Confirm.
  let docs: ReaderItem[] | null = null;
  let docsError = '';
  // What the glasses' Reader list shows (main.ts publishes it); null until the glasses drew a Reader list. Kept while the
  // glasses are in another module: the card then shows the last Reader state.
  let mirror: ReaderMirror | null = null;
  const paperLineObserver = typeof ResizeObserver === 'undefined' ? null
    : new ResizeObserver(entries => entries.forEach(entry => fitPaperLabel(entry.target)));
  let docsRequest = 0;
  let docsLoading = false;
  let docsTimer: ReturnType<typeof setTimeout> | undefined;
  let confirming: { id: string; action: Exclude<DocAction, 'delete'> } | null = null;
  let docsBusy = false;
  let aiSettings: AiSettings | undefined;
  let aiRouterCatalog: AiCatalog | undefined;
  let phoneAiCatalog: Awaited<ReturnType<PhoneAi['catalog']>>;
  let aiRequest = false;
  let aiConnection = 0;
  // AI Chat engine sections open in the current Settings visit (all start closed, reset on leaving Settings).
  const aiOpen = new Set<AiEngineId>();
  const aiReplacing = new Set<AiEngineId>();
  // Settings > Email accounts (null = not read yet) and Home > AI Chat > Recent chats.
  let mailAccounts: MailAccount[] | null = null;
  let mailAccountsError = '';
  let mailAccountsRequest = 0;
  let mailAccountsLoading = false;
  let aiChats: AiSummary[] | null = null;
  let aiChatsError = '';
  let aiChatsRequest = 0;
  // Recent chats while a reply is being made (2026-12-02): read again every 3 s while the card shows, as the glasses'
  // AI Chat list does, so the dot stops and the '/' shows when the reply is done.
  let aiChatsPoll: ReturnType<typeof setTimeout> | undefined;
  // Shared collapsible-card controller for every card and inner fold (phone-card.ts): all start closed,
  // no fold state is persisted across reloads, and leaving a page or switching modules closes them again.
  const cards = createCardController(document, { keepInPlace });
  let lastModule: GlassModule | null = null;
  // The page shown; the bar's buttons draw from it (2026-12-03).
  let page: PhonePage = 'home';
  // Sharing (2026-12-01): the document whose share panel is open (its node is kept across list redraws, so
  // a selection in its text box survives a poll), the last try for the diagnostic line, the export folder.
  let sharing: { id: string; node: HTMLElement; doc: Promise<{ title: string; text: string; url?: string }>; busy: boolean } | null = null;
  let lastShare: { what: 'document' | 'picture'; result: ShareResult } | undefined;
  let exportInfo: ReaderExportFolder | null = null;
  let exportRequest = 0;
  let exportIssue = '';
  const deletions = swipeDeletes((list, preview) => {
    renderUndo();
    if (!list) return;
    if (list === 'reader') renderDocs(); else renderAiChats();
    deps.swipeDeleteChanged(list, preview);
  });
  byId('swipe-undo-button').addEventListener('click', deletions.undo);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') deletions.commit();
    if (document.visibilityState === 'visible') news.refresh();
  });
  window.addEventListener('pagehide', deletions.commit);
  watchPickRows();
  // Settings > Calendars and Home > Add to calendar (2026-12-02; app/src/phone-calendar.ts).
  const calendar = createPhoneCalendar({
    offered: () => (lastConnection.state === 'connected' || lastConnection.state === 'demo') && !!deps.aiSupported?.() && !!deps.aiCalendarOffered?.(),
    review: () => deps.aiEventReview?.() ?? null,
    add: () => deps.addAiEvent(),
    cancel: () => deps.cancelAiEvent(),
    settingsShown: () => !byId('page-settings').hidden,
  });
  // Settings > Local or cloud AI (2026-12-05; app/src/phone-local-cloud-ai.ts).
  const localCloudAi = createPhoneLocalCloudAi({
    offered: () => (lastConnection.state === 'connected' || lastConnection.state === 'demo') && !!deps.localCloudAiOffered?.(),
    settingsShown: () => !byId('page-settings').hidden,
    onPdfChange: () => renderPdfSetting(),
  });
  // 'Send to HUD Desk' in Settings > Reader (app/src/reader-send.ts).
  const sendPages = createSendPages({ bookmarklet: fresh => deps.readerBookmarklet(fresh), browserSites: sites => deps.readerBrowserSites(sites) }, id => byId(id));
  const folder = createReaderFolder({
    read: () => api.reader.settings(),
    save: (path, create) => api.reader.setFolder(path, create),
    changed: renderPdfSetting,
    saved: () => {
      if (deps.modules().selected === 'reader') refreshDocs();
      else refreshFolder();
    },
  });
  // Library folders (2026-12-05): Home > Reader's Library card and Settings > Reader > Library folders.
  const library = createPhoneLibrary({
    offered: () => (lastConnection.state === 'connected' || lastConnection.state === 'demo') && !!deps.libraryOffered?.(),
    openFile: async (root, path, progress) => { await deps.openLibraryFile?.(root, path, progress); },
    openDoc: item => deps.openOnGlasses(item),
  });
  // News feeds (2026-12-07): Settings > Reader > News feeds.
  const news = createPhoneNews({
    offered: () => (lastConnection.state === 'connected' || lastConnection.state === 'demo') && !!deps.newsOffered?.(),
    changed: overview => deps.newsChanged?.(overview),
    reveal: id => { revealSetting(id); },
    chromeListChanged: () => sendPages.refreshBrowserSites(),
  });
  const cheslyDeps = deps.chesly && typeof deps.chesly === 'object' ? deps.chesly : null;
  const cheslyUi = cheslyDeps ? createPhoneChesly({ ...cheslyDeps, keepInPlace }) : null;
  const mailUsable = () => lastConnection.state === 'connected' || lastConnection.state === 'demo' || !!cheslyDeps?.mailUsingChesly();
  const chatUsable = () => lastConnection.state === 'connected' || lastConnection.state === 'demo' || !!cheslyDeps?.chatUsingChesly();
  // Markets (2026-12-10): the module page's watchlist, and Settings > Markets for the source, keys and threshold.
  const markets = createPhoneMarkets({
    offered: () => !!deps.marketsOffered?.() && !!deps.marketsSource,
    needsPhoneKey: deps.marketsNeedsPhoneKey,
    automaticSource: deps.marketsAutomaticSource,
    source: () => deps.marketsSource!(),
    readWatchlist: deps.marketsReadWatchlist,
    savedWatchlist: deps.marketsSavedWatchlist,
    savedSecurity: deps.marketsSavedSecurity,
    saveWatchlist: deps.marketsSaveWatchlist,
    saveSecurity: deps.marketsSaveSecurity,
    diag: deps.marketsDiag,
    changed: settings => deps.marketsChanged?.(settings),
    keySaved: deps.marketsKeySaved,
    keyHint: deps.marketsKeyHint,
    saveKey: deps.marketsSaveKey,
    keepInPlace,
    creditsToday: deps.marketsCreditsToday,
    quota: deps.marketsQuota,
    marker: deps.marketsMark,
    threshold: deps.marketsThreshold,
    setThreshold: deps.marketsSetThreshold,
    seenOnPhone: deps.marketsSeenOnPhone,
    choiceSource: deps.marketsChoiceSource ? () => deps.marketsChoiceSource!() : undefined,
    openOnGlasses: deps.marketsOpenOnGlasses,
    mountShare: deps.marketsMountShare,
    reveal: id => { revealSetting(id); },
    cacheStats: deps.marketsCacheStats,
    clearCache: deps.marketsClearCache,
  });
  // Offline reading (2026-12-07): Settings > Reader > Offline reading.
  const offlineCopy = createPhoneOffline({
    offered: () => !!deps.copyAvailable?.(),
    status: () => deps.copyStatus?.() ?? null,
    why: () => deps.copyWhy?.() ?? '',
    syncing: () => !!deps.copySyncing?.(),
    open: () => deps.copyOpen?.(),
    syncNow: async () => { await deps.copySyncNow?.(); },
    clear: async () => { await deps.copyClear?.(); },
    setLimitMb: async mb => { await deps.copySetLimitMb?.(mb); },
  });
  // Save from Chrome (2026-12-19): the Paste article card under the Reader's cards.
  const paste = createPhonePaste({
    offered: () => !!deps.pasteOffered?.() && !!deps.pastePage,
    save: raw => deps.pastePage ? deps.pastePage(raw) : Promise.resolve({ ok: false, reason: 'no-store' } as const),
    openFile: deps.openPhoneFile ? (file, progress) => deps.openPhoneFile!(file, progress) : undefined,
    saved: () => { if (!readerAway()) void loadDocs(); else renderDocs(); },
  }, document);
  const refreshFolder = () => {
    if ((lastConnection.state === 'connected' || lastConnection.state === 'demo') && deps.modules().offered.includes('reader')) {
      void folder.refresh();
    }
  };

  function collapseHome() {
    cards.collapseAll(byId('page-home'));
    workspacesOpen = false;
  }
  function collapseSettings() {
    cards.collapseAll(byId('page-settings'));
    aiOpen.clear();
  }

  // Pages (2026-12-03; the Home / Settings tabs at the top before): the bottom bar's module buttons show the
  // module page, its Settings button the Settings page. Showing Settings changes nothing on the glasses; a
  // module button also switches the glasses to that module (bar buttons are built in renderBar).
  function setPage(next: PhonePage) {
    const changed = next !== page;
    page = next;
    byId('page-home').hidden = next !== 'home';
    byId('page-settings').hidden = next !== 'settings';
    if (changed) {
      deps.onPageChange?.();
      byId('page-home').style.paddingBottom = '';
      byId('page-settings').style.paddingBottom = '';
      collapseHome();
      collapseSettings();
    }
    if (next === 'settings' && changed) {
      refreshFolder();
      loadExportFolder();
      if (deps.aiSupported() || deps.phoneAiSettings()) void loadAiSettings();
      // The Calendars card reads the bridge again each time Settings opens (an account may have been connected).
      void calendar.load();
      void localCloudAi.load();
      if (mailAccounts === null && !mailAccountsLoading) void loadMailAccounts();
      if (deps.modules().offered.includes('chat') && !networkCatalog && !networkRequest) loadNetworks();
    }
    return changed;
  }
  // Another page or module starts at its top: the bar stays where it is, the cards above it change.
  const toTop = () => { if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') window.scrollTo(0, 0); };
  function showSettings() {
    if (setPage('settings')) toTop();
    render();
  }
  // Cold-open startup when the glasses start on the HUD (Eugene, 2026-12-14): show Settings at the top
  // with only Glasses preview expanded so the phone mirrors the HUD at launch. Leaving Settings and
  // returning follows the closed-by-default rule again.
  function showSettingsWithPreview() {
    setPage('settings');
    collapseSettings();
    cards.setOpen('set-preview-fold', true);
    toTop();
    render();
  }
  // The keyboard follows the glasses (Eugene, 2026-12-03, option 2): a draft open on the glasses is typed in its box on
  // the module page (the reply box, the mail compose fields), so a key for it while the phone shows Settings brings
  // the module page back (main.ts revealDraftBox; it then focuses the box, which scrolls it into view). Nothing
  // changes on the glasses, and the page stays where it was scrolled. Otherwise, the phone does not leave Settings
  // when the keyboard switches the glasses' module (selectModule redraws the page it is on).
  function showModulePage() {
    if (!setPage('home')) return false;
    render();
    return true;
  }
  function chooseModule(module: GlassModule) {
    const fromSettings = setPage('home');
    const sameModule = module === deps.modules().selected;
    if (!sameModule) {
      byId('page-home').style.paddingBottom = '';
      collapseHome();
    }
    // setModule switches the glasses (main.ts choosePhoneModule; nothing when it is already the module) and
    // draws the page again; the render below covers the same module chosen from Settings.
    void deps.setModule(module);
    render();
    if (fromSettings && sameModule && module === 'markets') markets.refreshWatchlist();
    if (fromSettings || !sameModule) toTop();
  }
  byId('tab-settings').addEventListener('click', showSettings);
  byId('ai-default-row').addEventListener('click', () => { void pickDefaultAi(); });
  byId('ai-new-phone').addEventListener('click', () => { void deps.newAiChat(); });
  byId('ws-toggle').addEventListener('click', () => { workspacesOpen = !workspacesOpen; renderFilters(); });
  byId('usage-refresh').addEventListener('click', () => { void load(); });
  // More dimming means a lower ink level.
  const dimmingStep = (direction: 1 | -1) => {
    const r = deps.reader();
    const next = r.ink - direction;
    if (r.inks.includes(next)) void deps.setReaderInk(next).finally(renderReader);
  };
  byId('reader-ink-down').addEventListener('click', () => dimmingStep(-1));
  byId('reader-ink-up').addEventListener('click', () => dimmingStep(1));
  byId('mail-label-search').addEventListener('input', renderMail);
  byId('chat-search').addEventListener('input', () => {
    byId('chat-search-x').hidden = !byId<HTMLInputElement>('chat-search').value;
    deps.chatSearch?.(byId<HTMLInputElement>('chat-search').value);
  });
  // The X (2026-12-18): clears the field and the glasses' filter at once, as WhatsApp's does.
  byId('chat-search-x').addEventListener('click', () => {
    const field = byId<HTMLInputElement>('chat-search');
    field.value = '';
    byId('chat-search-x').hidden = true;
    deps.chatSearch?.('');
    field.focus();
  });
  byId('docs-refresh').addEventListener('click', () => { void loadDocs(); });
  byId('docs-news-view').addEventListener('click', openNewsViewSheet);
  // ---- Sharing (2026-12-01) ----
  const footerOn = () => deps.phonePref(SHARE_FOOTER_KEY) !== 'off';
  const support = () => shareSupport(navigator, document);
  function renderShareDiag() { byId('share-diag').textContent = shareDiagLine(support(), lastShare); }
  function noteShare(what: 'document' | 'picture', result: ShareResult) { lastShare = { what, result }; renderShareDiag(); }
  const usableNow = () => lastConnection.state === 'connected' || lastConnection.state === 'demo';
  // The bridge cannot be reached but the glasses offer the Reader on the phone's copy (2026-12-11, worker reader-airplane:
  // airplane mode hid the Reader on the phone too, the bar kept only Markets). The bar keeps the Reader button and the
  // Reader page shows the glasses' offline list (the mirror); nothing is read from the bridge.
  const readerAway = () => (lastConnection.state === 'offline' || lastConnection.state === 'unpaired') && !!deps.copyAvailable?.() && deps.modules().offered.includes('reader');
  // A saved path as a lens chip with Copy (the export folder, a saved file).
  function pathRow(path: string, status: HTMLElement) {
    const row = el('div', 'folder-path-row');
    const chip = el('code', 'chip folder-path', path);
    chip.dir = 'ltr';
    const copy = el('button', 'sec', tr('readerFolderCopy'));
    copy.type = 'button';
    copy.addEventListener('click', async () => {
      const result = await copyText(navigator, document, path);
      status.textContent = tr(result === 'failed' ? 'readerFolderCopyFailed' : 'readerFolderCopied');
    });
    row.append(chip, copy);
    return row;
  }
  const saveFailure = (e: unknown) => {
    const issue = (e as { folderIssue?: string } | undefined)?.folderIssue;
    return tr('shareSaveFailed', issue && Object.hasOwn(FOLDER_ISSUES, issue) ? tr(FOLDER_ISSUES[issue]) : (e as Error)?.message || tr('readerNotDone'));
  };

  // The glasses picture's sheet: made when opened, shared from it; the picture's URL is freed on close.
  const shotSheet = byId<HTMLDialogElement>('shot-sheet');
  const shotImage = byId<HTMLImageElement>('shot-image');
  const shotStatus = byId('shot-status');
  let shot: { png: Uint8Array; name: string; url: string } | null = null;
  let shotRequest = 0;
  // A blob: URL for the picture (a data: URL where the WebView has no object URLs).
  function pictureUrl(png: Uint8Array) {
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' && typeof Blob === 'function') {
      return URL.createObjectURL(new Blob([png as BlobPart], { type: 'image/png' }));
    }
    let binary = '';
    for (let at = 0; at < png.length; at += 0x8000) binary += String.fromCharCode(...png.subarray(at, at + 0x8000));
    return `data:image/png;base64,${btoa(binary)}`;
  }
  // The sheet shows only what works here (Eugene, 2026-12-02, beta 1.0.153: "It says long press the picture
  // to save it ... But it doesn't do anything when I do that"; the Even WebView offers no long-press save,
  // and the Even Hub SDK has no share, save or open-URL call): Share… where the WebView can share a file,
  // Copy picture where it can put a PNG on the clipboard, Send to a chat where the bridge has Messaging,
  // and Save on the PC. A button the WebView refuses all the same is taken away, with the reason.
  const SHOT_BUTTONS = ['shot-share', 'shot-copy', 'shot-chat', 'shot-save'] as const;
  function closeShot() {
    shotRequest++;
    if (shot?.url.startsWith('blob:') && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(shot.url);
    shot = null;
    shotImage.removeAttribute('src');
    byId('shot-send').replaceChildren();
    if (shotSheet.open) shotSheet.close();
  }
  async function openShot() {
    if (shotSheet.open) return;
    const request = ++shotRequest;
    const can = support();
    shotStatus.textContent = tr('sharePreparing');
    byId('shot-saved').hidden = true;
    byId('shot-send').replaceChildren();
    // The same sheet for every module. Private modules keep their line; Markets uses its own while the
    // source is Bloomberg or Twelve Data (share.ts sharePictureNote). Demo shows none.
    const noted = deps.glassesShareNote?.();
    const note = noted !== undefined ? noted : (deps.glassesPrivate() ? 'shotPrivate' as const : null);
    const line = byId('shot-private');
    line.dataset.i18n = note ?? 'shotPrivate';
    line.textContent = tr(note ?? 'shotPrivate');
    line.hidden = !note;
    byId('shot-share').hidden = !can.files;
    byId('shot-copy').hidden = !can.image;
    byId('shot-chat').hidden = !usableNow() || !deps.chatShareOffered();
    byId('shot-save').hidden = !usableNow() || !deps.exportOffered();
    shotImage.alt = tr('shotAlt');
    shotSheet.showModal();
    try {
      const picture = await deps.glassesPicture();
      if (request !== shotRequest) return;
      if (!picture) { shotStatus.textContent = tr('shotEmpty'); for (const id of SHOT_BUTTONS) byId(id).hidden = true; return; }
      shot = { ...picture, url: pictureUrl(picture.png) };
      shotImage.src = shot.url;
      shotStatus.textContent = '';
    } catch (e) {
      if (request === shotRequest) shotStatus.textContent = tr('shareFailed', (e as Error).message);
    }
  }
  byId('glasses-share').addEventListener('click', () => { void openShot(); });
  byId('shot-close').addEventListener('click', closeShot);
  shotSheet.addEventListener('close', () => { if (shot) closeShot(); });
  byId('shot-share').addEventListener('click', async () => {
    const picture = shot;
    if (!picture) return;
    let file: File | null = null;
    try { file = new File([picture.png as BlobPart], `${picture.name}.png`, { type: 'image/png' }); } catch { /* no File constructor */ }
    const result = file ? await openShareSheet(navigator, { files: [file], title: 'HUD Desk' }) : 'unsupported';
    if (shot !== picture) return;
    if (result === 'sheet' || result === 'cancelled') {
      noteShare('picture', result);
      shotStatus.textContent = tr(result === 'sheet' ? 'shareShared' : 'shareCancelled');
      return;
    }
    // The WebView said it could and then did not: the button goes, the others stay.
    noteShare('picture', 'failed');
    byId('shot-share').hidden = true;
    shotStatus.textContent = tr('shareFailed', result);
  });
  byId('shot-copy').addEventListener('click', async () => {
    const picture = shot;
    if (!picture) return;
    const result = await copyPicture(navigator, picture.png);
    if (shot !== picture) return;
    noteShare('picture', result);
    if (result === 'image-failed') byId('shot-copy').hidden = true;
    shotStatus.textContent = tr(result === 'image' ? 'shotCopied' : 'shotCopyFailed');
  });
  byId('shot-chat').addEventListener('click', () => {
    const picture = shot;
    if (!picture) return;
    shotStatus.textContent = '';
    byId('shot-saved').hidden = true;
    const host = byId('shot-send');
    host.replaceChildren(sendToChatView({
      chats: page => deps.recentChats(page),
      what: async () => ({ message: '', file: { name: `${picture.name}.png`, size: picture.png.length } }),
      send: (chat, sendId) => deps.sendPictureToChat(chat, picture.png, picture.name, sendId),
      done: result => noteShare('picture', result),
      close: () => host.replaceChildren(),
    }));
  });
  byId('shot-save').addEventListener('click', async () => {
    const picture = shot;
    if (!picture) return;
    shotStatus.textContent = tr('shareSaving');
    try {
      const saved = await deps.exportImage(picture.name, picture.png);
      if (shot !== picture) return;
      noteShare('picture', 'pc');
      shotStatus.textContent = tr('shareSaved');
      byId('shot-saved-path').textContent = saved.path;
      byId('shot-saved').hidden = false;
    } catch (e) {
      if (shot !== picture) return;
      noteShare('picture', 'pc-failed');
      shotStatus.textContent = saveFailure(e);
    }
  });
  byId('shot-saved-copy').addEventListener('click', async () => {
    const result = await copyText(navigator, document, byId('shot-saved-path').textContent ?? '');
    shotStatus.textContent = tr(result === 'failed' ? 'readerFolderCopyFailed' : 'readerFolderCopied');
  });

  // Settings > Reader: the export folder ('Save on the PC'), its path with Copy, Change folder, Use the default.
  const exportForm = byId<HTMLFormElement>('export-form');
  const exportInput = byId<HTMLInputElement>('export-input');
  function loadExportFolder() {
    if (!usableNow() || !deps.exportOffered()) return;
    const request = ++exportRequest;
    void deps.exportFolder().then(answer => {
      if (request !== exportRequest || !answer?.folder) return;
      exportInfo = answer.folder;
      renderExportFolder();
      renderPdfSetting();
    }, () => { /* keep the last answer across a brief loss of connection */ });
  }
  function renderExportFolder() {
    const host = byId('export-folder');
    host.hidden = !exportInfo || !usableNow() || !deps.exportOffered();
    if (host.hidden || !exportInfo) return;
    const path = byId('export-path');
    if (path.textContent !== exportInfo.path) { path.textContent = exportInfo.path; byId('export-status').textContent = ''; }
    byId('export-state').textContent = tr(exportInfo.source === 'phone' ? 'exportStatePhone' : exportInfo.source === 'config' ? 'exportStateConfig'
      : exportInfo.exists ? 'exportStateDefault' : 'exportStateDefaultNew');
    byId('export-default').hidden = exportInfo.source !== 'phone';
    byId('export-error').textContent = exportIssue;
  }
  async function saveExportFolder(path: string | null, create: boolean) {
    const request = ++exportRequest;
    exportIssue = '';
    byId('export-status').textContent = tr('readerFolderSaving');
    try {
      const answer = await deps.setExportFolder(path, create);
      if (request !== exportRequest) return;
      exportInfo = answer.folder;
      exportForm.hidden = true;
      byId('export-status').textContent = '';
    } catch (e) {
      if (request !== exportRequest) return;
      const issue = (e as { folderIssue?: string } | undefined)?.folderIssue;
      exportIssue = issue && Object.hasOwn(FOLDER_ISSUES, issue) ? tr(FOLDER_ISSUES[issue]) : tr('readerFolderSaveFailed');
      byId('export-status').textContent = '';
    }
    renderExportFolder();
  }
  byId('export-copy').addEventListener('click', async () => {
    const result = await copyText(navigator, document, exportInfo?.path ?? '');
    byId('export-status').textContent = tr(result === 'failed' ? 'readerFolderCopyFailed' : 'readerFolderCopied');
  });
  byId('export-change').addEventListener('click', () => {
    exportInput.value = exportInfo?.path ?? '';
    byId<HTMLInputElement>('export-create').checked = false;
    exportIssue = '';
    exportForm.hidden = false;
    renderExportFolder();
  });
  byId('export-cancel').addEventListener('click', () => { exportForm.hidden = true; exportIssue = ''; renderExportFolder(); });
  byId('export-default').addEventListener('click', () => { void saveExportFolder(null, false); });
  exportForm.addEventListener('submit', ev => {
    ev.preventDefault();
    if (!exportInput.value.trim()) { exportIssue = tr('readerFolderAbsolute'); renderExportFolder(); return; }
    void saveExportFolder(exportInput.value.trim(), byId<HTMLInputElement>('export-create').checked);
  });

  // Settings > Email accounts: the optional signature (off by default).
  byId<HTMLInputElement>('mail-signature').addEventListener('change', ev => {
    void deps.setMailSignature((ev.target as HTMLInputElement).checked).finally(() => renderSettingsCards(usableNow(), deps.modules().offered));
  });
  renderShareDiag();
  // Choose file: the phone's file picker (if the WebView opens one), then the upload.
  const fileInput = byId<HTMLInputElement>('docs-file');
  byId('docs-upload').addEventListener('click', () => { fileInput.value = ''; fileInput.click(); });
  fileInput.addEventListener('change', () => { const file = fileInput.files?.[0]; if (file) void uploadDoc(file); });
  async function uploadDoc(file: { name: string; size: number; arrayBuffer(): Promise<ArrayBuffer> }) {
    if (docsBusy) return;
    docsBusy = true;
    const status = byId('docs-status');
    status.textContent = tr('readerUploading');
    try {
      const result = await deps.uploadToReader(file);
      status.textContent = result.existing ? tr('readerAlreadyAdded') : tr('readerAdded');
      void loadDocs();
    } catch (e) { status.textContent = (e as Error).message; }
    finally { docsBusy = false; fileInput.value = ''; }
  }
  // Add to Reader: a link alone is a link, anything else text (reader-module.ts parseReaderInput).
  byId('docs-form').addEventListener('submit', async ev => {
    ev.preventDefault();
    const input = byId<HTMLTextAreaElement>('docs-input');
    const status = byId('docs-status');
    if (docsBusy) return;
    docsBusy = true;
    status.textContent = tr('readerAdding');
    try {
      await deps.addToReader(input.value);
      input.value = '';
      status.textContent = tr('readerAdded');
      void loadDocs();
    } catch (e) { status.textContent = (e as Error).message; }
    finally { docsBusy = false; }
  });
  byId<HTMLSelectElement>('agent-filter').addEventListener('change', async ev => {
    const id = (ev.target as HTMLSelectElement).value;
    await deps.setProvider(id);
    renderFilters();
  });
  // Glasses reader settings: each control saves through main.ts, which redraws the glasses; the
  // card is redrawn from main's values, so a refused or failed change shows the saved one again.
  const readerControl = (id: string, set: (value: string) => Promise<void>) =>
    byId<HTMLSelectElement>(id).addEventListener('change', ev => {
      const select = ev.target as HTMLSelectElement;
      void set(select.value).finally(() => { select.blur(); renderReader(); });
    });
  readerControl('reader-font', id => deps.setReaderFont(id));
  readerControl('menu-font', id => deps.setMenuFont(id));
  readerControl('reader-background', id => deps.setReaderBackground(id));
  byId<HTMLInputElement>('reader-halo').addEventListener('change', ev => {
    void deps.setReaderHalo((ev.target as HTMLInputElement).checked).finally(renderReader);
  });
  // PDF conversion (2026-11-30): saved on the bridge at once; the note under the list says what the
  // chosen setting does (Claude and Codex: where the PDF goes and whose plan it counts against).
  byId<HTMLSelectElement>('pdf-engine').addEventListener('change', ev => {
    const select = ev.target as HTMLSelectElement;
    const status = byId('pdf-engine-status');
    status.textContent = '';
    void deps.setPdfSetting(select.value as ReaderPdfSetting)
      .then(() => { status.textContent = tr('readerPdfSaved'); }, e => { status.textContent = (e as Error).message; })
      .finally(() => { select.blur(); renderPdfSetting(); });
  });
  // Sessions: All, Orca Panes, Unattached, as on the glasses' toggle row (one saved setting).
  const origins = byId('origin-filter');
  for (const origin of SESSION_ORIGINS) {
    const button = el('button', 'seg-item', originLabel(origin));
    button.type = 'button';
    button.dataset.origin = origin;
    button.addEventListener('click', async () => { await deps.setSessionOrigin(origin); renderFilters(); });
    origins.append(button);
  }
  // Coding's sort (2026-12-02): Recent, Agent activity, as on the glasses' Filter by Agent sort row.
  const codingSorts = byId('coding-sort');
  for (const sort of CODING_SORTS) {
    const button = el('button', 'seg-item', sortLabel(sort));
    button.type = 'button';
    button.dataset.sort = sort;
    button.addEventListener('click', async () => { await deps.setCodingSort(sort); renderFilters(); });
    codingSorts.append(button);
  }
  // Messaging's sort (2026-12-02): Recent, Unread first, as on the glasses' Filter by Network sort row.
  const chatSorts = byId('chat-sort');
  for (const sort of CHAT_SORTS) {
    const button = el('button', 'seg-item', sortLabel(sort));
    button.type = 'button';
    button.dataset.sort = sort;
    button.addEventListener('click', async () => { await deps.setChatSort(sort); renderNetworks(); });
    chatSorts.append(button);
  }
  const modes = byId('reset-mode');
  for (const mode of RESET_MODES) {
    const button = el('button', 'seg-item', tr(MODE_LABEL[mode]));
    button.type = 'button';
    button.dataset.mode = mode;
    button.addEventListener('click', async () => { await deps.setResetMode(mode); renderUsage(); });
    modes.append(button);
  }

  function setConnOpen(open: boolean) {
    cards.setOpen('conn-body', open);
  }

  function renderEvenAgentUrl() {
    let origin = 'https://<pc>.<tailnet>.ts.net:8443';
    try {
      const url = new URL(currentBase());
      // The native agent is reachable on private Tailscale Serve, independent of the HUD Desk relay.
      if (url.protocol === 'https:' && url.hostname.endsWith('.ts.net')) origin = url.origin;
    } catch { /* The example remains visible before pairing. */ }
    byId('even-agent-url').textContent = origin + '/even-agent/v1/chat/completions';
  }

  // Opens every Settings fold (and any <details> disclosure) that holds the element, shows the Settings page,
  // then scrolls to the element. Anything that leads the user to a Settings element goes through here, so it is never
  // hidden in a folded card. Returns false if there is no such element.
  function revealSetting(id: string): boolean {
    const target = document.getElementById(id);
    if (!target) return false;
    if (setPage('settings')) render();
    cards.reveal(target);
    if (typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'center' });
    return true;
  }

  function revealCard(id: string): boolean {
    const target = document.getElementById(id);
    if (!target) return false;
    return cards.reveal(target);
  }

  function connection(c: Connection) {
    deletions.reset();
    markets.reset();
    codingBoard.reset();
    aiConnection++;
    threads = [];
    catalog = [];
    names.clear();
    usage = null;
    usageError = '';
    loaded = false;
    loading = null;
    byId('usage-refresh').removeAttribute('aria-busy');
    mailAccounts = null;
    mailAccountsRequest++;
    mailAccountsLoading = false;
    aiChats = null;
    aiChatsRequest++;
    collapseHome();
    collapseSettings();
    lastModule = null;
    for (const { list } of Object.values(LIST_CARDS)) delete byId(list).dataset.rows;
    aiSettings = undefined;
    aiRouterCatalog = undefined;
    phoneAiCatalog = undefined;
    aiReplacing.clear();
    aiRequest = false;
    byId('ai-settings-status').textContent = '';
    calendar.reset();
    localCloudAi.reset();
    lastConnection = c;
    if (c.state !== 'connected') bridgeUpdate = false;
    renderBridgeUpdate();
    const dot = byId('conn-dot');
    dot.className = `dot ${c.state === 'connected' || c.state === 'demo' ? 'ok' : c.state === 'offline' ? 'bad' : ''}`;
    byId('conn-text').textContent = connectionText(c);
    // Demo mode shows as a lens chip in the connection row, so sample data is never taken for real data.
    byId('conn-text').classList.toggle('chip', c.state === 'demo');
    byId('conn-meta').textContent = connectionMeta(c);
    renderEvenAgentUrl();
    const usable = c.state === 'connected' || c.state === 'demo';
    mailRequest++;
    mailGroups = null;
    mailLoading = mailError = false;
    resetNetworks();
    resetDocs();
    folder.reset();
    library.reset();
    news.reset();
    offlineCopy.reset();
    exportRequest++;
    exportInfo = null;
    exportIssue = '';
    closeShot();
    if (!usable) sendPages.reset();
    // Not paired: the app shows Settings, where the pairing form is (coordinator's default, 2026-12-03).
    // Run before opening conn-body so switching pages does not collapse the pairing form.
    if (c.state === 'unpaired' && setPage('settings')) toTop();
    if (c.state === 'unpaired' || c.state === 'offline') {
      setConnOpen(true);
      byId<HTMLDetailsElement>('conn-advanced').open = true;
    }
    if (usable) {
      setConnOpen(false);
      byId<HTMLDetailsElement>('conn-advanced').open = false;
      if (deps.modules().selected === 'coding') void load();
    }
    render();
    if (!byId('page-settings').hidden) { refreshFolder(); loadExportFolder(); }
    if (!byId('page-settings').hidden && (deps.aiSupported() || deps.phoneAiSettings())) void loadAiSettings();
  }

  function renderBridgeUpdate() {
    byId('bridge-update-notice').hidden = lastConnection.state !== 'connected' || !bridgeUpdate;
  }

  function setBridgeUpdate(available: boolean) {
    bridgeUpdate = available;
    renderBridgeUpdate();
    // The bottom-bar warn dot follows this flag; connection() already redraws the bar, but
    // capabilities can arrive after connect (applyCapabilities → setBridgeUpdate).
    const usable = lastConnection.state === 'connected' || lastConnection.state === 'demo';
    const { offered, selected } = deps.modules();
    if (lastModule !== null && lastModule !== selected) {
      byId('page-home').style.paddingBottom = '';
      collapseHome();
    }
    lastModule = selected;
    renderBar(usable, offered, selected);
  }

  // The lab's row: 'Connected to your PC', the round trip on the right.
  const connectionMeta = (c: Connection) => c.state === 'connected' ? tr('connMs', c.ms) : '';
  function connectionText(c: Connection) {
    return c.state === 'connected' ? tr('connConnected')
      : c.state === 'demo' ? tr('connDemo')
      : c.state === 'offline' ? tr('connOffline', c.error)
      : c.state === 'connecting' ? tr('connConnecting') : tr(c.test ? 'connNoPcTest' : 'connUnpaired');
  }

  // Language change: redraw every text this module wrote; data-i18n text is
  // handled by applyPage() in main.ts.
  function retranslate() {
    folder.render();
    renderExportFolder();
    if (sharing) { const id = sharing.id; sharing = null; openSharePanel(id, false); }
    byId('conn-text').textContent = connectionText(lastConnection);
    byId('conn-meta').textContent = connectionMeta(lastConnection);
    renderEvenAgentUrl();
    modes.querySelectorAll<HTMLButtonElement>('button').forEach(button => { button.textContent = tr(MODE_LABEL[button.dataset.mode as ResetMode]); });
    origins.querySelectorAll<HTMLButtonElement>('button').forEach(button => { button.textContent = originLabel(button.dataset.origin as SessionOrigin); });
    chatSorts.querySelectorAll<HTMLButtonElement>('button').forEach(button => { button.textContent = sortLabel(button.dataset.sort as ChatSort); });
    codingSorts.querySelectorAll<HTMLButtonElement>('button').forEach(button => { button.textContent = sortLabel(button.dataset.sort as CodingSort); });
    render();
  }

  async function load() {
    if (loading) return loading;
    const connection = aiConnection;
    loading = (async () => {
      byId('usage-refresh').setAttribute('aria-busy', 'true');
      const [t, w, u] = await Promise.allSettled([api.threads(), api.workspaces(), api.usage()]);
      if (connection !== aiConnection) return;
      if (t.status === 'fulfilled') threads = t.value;
      if (w.status === 'fulfilled') catalog = w.value;
      if (t.status === 'fulfilled') deps.reconcileSessionFilters?.(threads, w.status === 'fulfilled' ? catalog : undefined);
      if (u.status === 'fulfilled') { usage = u.value; usageError = ''; }
      else usageError = (u.reason as Error)?.message || '';
      for (const x of threads) if (x.workspaceId) names.set(x.workspaceId, (x.agent === 'hermes' ? x.workspaceLabel : x.workspaceName) || x.workspaceLabel || x.workspaceName || tr('workspaceFallback'));
      for (const x of catalog) names.set(x.id, x.name);
      loaded = true;
      render();
    })().finally(() => {
      if (connection !== aiConnection) return;
      loading = null;
      byId('usage-refresh').removeAttribute('aria-busy');
    });
    return loading;
  }

  // The page redraws often (polls, filters): a list's options are rebuilt only when they change (a
  // language switch), and a list in use (focused: Android's picker may be open) keeps its value.
  // rowText: a shorter text for the closed row than the option's label (pick-rows.ts pickText).
  const fill = (id: string, options: { id: string; label: string; rowText?: string }[], value: string) => {
    const select = byId<HTMLSelectElement>(id);
    const signature = JSON.stringify(options);
    if (select.dataset.options !== signature) {
      select.replaceChildren(...options.map(o => {
        const opt = el('option', '', o.label);
        opt.value = o.id;
        if (o.rowText) opt.dataset.rowText = o.rowText;
        return opt;
      }));
      select.dataset.options = signature;
    }
    if (document.activeElement !== select) select.value = value;
  };
  // The 'PDF conversion' card (2026-11-30): shown when the bridge has the setting and is connected.
  function renderPdfSetting() {
    const setting = deps.pdfSetting?.() ?? null;
    const usable = lastConnection.state === 'connected' || lastConnection.state === 'demo';
    byId('pdf-card').hidden = !setting || !usable;
    // Settings > Reader: PDF conversion and Send pages from Chrome (read only while Settings shows).
    const pages = usable && deps.readerPagesOffered();
    // The Offline reading part is also shown with no bridge (it is what the phone keeps for that).
    byId('reader-settings-card').hidden = (!usable || (!setting && !pages && !folder.offered() && !(deps.exportOffered() && exportInfo) && !library.offered() && !news.offered())) && !deps.copyAvailable?.();
    if (!pages) sendPages.show(false);
    else if (!byId('page-settings').hidden) sendPages.show(true);
    if (!setting || !usable) return;
    const options = setting.choices.map(id => ({ id,
      label: setting.options.includes(id) ? pdfSettingLabel(id) : tr('readerPdfNotAvailable', pdfSettingLabel(id)) }));
    fill('pdf-engine', options, setting.value ?? '');
    const select = byId<HTMLSelectElement>('pdf-engine');
    const shown = (document.activeElement === select ? select.value : setting.value) as ReaderPdfSetting | null;
    byId('pdf-engine-note').textContent = shown && setting.choices.includes(shown) ? pdfSettingNote(shown) : '';
    // How Claude and Codex connect (2026-11-30, Eugene: "I want it through the proxy").
    const route = byId('pdf-engine-route');
    route.hidden = !setting.proxy;
    route.textContent = setting.proxy ? cloudProxyLine(setting.proxy) : '';
    syncPickRows();
  }
  function renderReader() {
    const r = deps.reader();
    // The Menu font's Native option says it is the fastest (Eugene, 2026-12-02: "I want people to
    // understand that they will slow down the menu if they use non-native fonts"): a list in a pixel
    // font is sent as image tiles, Native as the glasses' own text. Only this picker (he named the
    // menu font): the Reader font keeps the plain label, and so do the glasses ('Font: Native ~10x27'
    // in the long-press menu; a menu row shows ~210 px, fine-text.ts NATIVE_SIZE). The closed row's
    // green chip shows the plain label too (rowText): what the glasses show, and at 360 px the longer
    // text was cut in Spanish, French and Italian (simulator WebView, 2026-12-02).
    const menuFonts = r.fonts.map(f => (f.id === 'native' ? { ...f, label: tr('menuFontNativeFastest', f.label), rowText: f.label } : f));
    fill('menu-font', menuFonts, r.menuFont);
    fill('reader-font', r.fonts, r.font);
    fill('reader-background', r.backgrounds, r.background);
    byId('reader-ink').textContent = extraDimmingLabel(r.ink);
    byId<HTMLButtonElement>('reader-ink-down').disabled = !r.inks.includes(r.ink + 1);
    byId<HTMLButtonElement>('reader-ink-up').disabled = !r.inks.includes(r.ink - 1);
    byId<HTMLInputElement>('reader-halo').checked = r.halo;
    syncPickRows();
  }

  function render() {
    renderUndo();
    renderReader();
    renderPdfSetting();
    renderAiSettings();
    calendar.render();
    localCloudAi.render();
    const usable = lastConnection.state === 'connected' || lastConnection.state === 'demo';
    const { offered, selected } = deps.modules();
    if (lastModule !== null && lastModule !== selected) {
      byId('page-home').style.paddingBottom = '';
      collapseHome();
    }
    lastModule = selected;
    renderBar(usable, offered, selected);
    const email = mailUsable() && selected === 'email';
    const chat = chatUsable() && selected === 'chat';
    const away = !usable && readerAway();
    const reading = (usable || away) && selected === 'reader';
    const ai = (usable || deps.phoneAiCanOpen()) && selected === 'ai';
    byId('mail-filters-card').hidden = !email || !!cheslyDeps?.mailUsingChesly();
    byId('mailbox-card').hidden = !email || !(mailGroups?.length);
    byId('chat-filters-card').hidden = !chat;
    byId('docs-card').hidden = !reading;
    // Adding a document needs the PC; Save from Chrome does not (2026-12-19).
    byId('docs-add-card').hidden = !reading || away;
    paste.render(reading);
    byId('ai-recent-card').hidden = !ai;
    byId('ai-new-phone').hidden = !deps.phoneAiAvailable();
    library.render(reading, !byId('page-settings').hidden);
    news.render(!byId('page-settings').hidden);
    markets.render(page !== 'settings' && selected === 'markets', page === 'settings', selected === 'markets');
    offlineCopy.render(!byId('page-settings').hidden);
    cards.sync();
    codingBoard.render(usable && selected === 'coding' && deps.codingBoardOffered());
    renderLists();
    renderSettingsCards(usable, offered);
    if (ai) {
      renderAiDefault();
      renderAiChats();
      if (aiChats === null && !aiChatsError) void loadAiChats();
      if (!aiSettings && !aiRequest && (deps.aiSupported() || deps.phoneAiSettings())) void loadAiSettings();
    }
    byId('filters-card').hidden = byId('usage-card').hidden = !usable || selected !== 'coding' || codingBoard.active();
    // The network list is kept while Messaging is offered (Settings shows it too); a new connection reads it again.
    if (!offered.includes('chat')) resetNetworks();
    if (!reading) resetDocs();
    if (reading && away) {
      renderDocs();
    } else if (reading) {
      byId('docs-upload-box').hidden = byId('docs-upload').hidden = !deps.readerFilesOffered();
      renderDocs();
      if (docs === null && !docsLoading && !docsError) void loadDocs();
    } else if (email) {
      renderMail();
      if (mailGroups === null && !mailLoading) void refreshLabels();
    } else if (chat) {
      renderNetworks();
      if (!networkCatalog && !networkRequest && !networkError) loadNetworks();
    } else if (usable) {
      if (!loaded && !loading) void load();
      renderFilters();
      renderUsage();
    }
  }

  // The bottom bar (2026-12-03): a button per module the bridge offers (only while connected, as the module
  // tabs before it), then Settings. The shown page's button is tinted: the glasses' module on the module page,
  // Settings on Settings. The module buttons are built again only when what they show changes, so a redraw
  // during a tap (a poll) never takes the button from under the finger.
  function renderBar(usable: boolean, offered: readonly GlassModule[], selected: GlassModule) {
    const bar = byId('module-switch');
    const settings = byId('tab-settings');
    const onSettings = page === 'settings';
    const shown = usable ? offered : offered.filter(module => module === 'markets' ||
      (module === 'reader' && readerAway()) || (module === 'ai' && deps.phoneAiCanOpen()) ||
      (module === 'chat' && !!cheslyDeps?.chatUsingChesly()) || (module === 'email' && !!cheslyDeps?.mailUsingChesly()));
    const signature = JSON.stringify([shown, onSettings ? '' : selected, shown.map(module => moduleLabel(module))]);
    if (bar.dataset.bar !== signature) {
      bar.dataset.bar = signature;
      bar.replaceChildren(...shown.map(module => {
        const on = !onSettings && module === selected;
        const button = el('button', `mod${on ? ' on' : ''}`);
        button.type = 'button';
        button.dataset.module = module;
        const name = moduleLabel(module);
        button.innerHTML = iconSvg(MODULE_ICON[module]); // static markup; the name is not drawn
        button.setAttribute('aria-label', name);
        button.title = name;
        button.setAttribute('aria-pressed', String(on));
        button.addEventListener('click', () => chooseModule(module));
        return button;
      }), settings);
    }
    settings.classList.toggle('on', onSettings);
    settings.setAttribute('aria-pressed', String(onSettings));
    // Red dot while the bridge is down (offline / unpaired); 'connecting' shows none so a normal start does not
    // flash it. Warn-coloured dot while a bridge update is available and connected (never in Demo). One dot:
    // red wins when down. The accessible name then names the state. The title stays the short name (the
    // long-press hint); there is no visible label (Eugene, 2026-12-10).
    const down = lastConnection.state === 'offline' || lastConnection.state === 'unpaired' && !lastConnection.test;
    const update = lastConnection.state === 'connected' && bridgeUpdate;
    const dot = byId('settings-dot');
    const settingsName = tr('tabSettings');
    settings.title = settingsName;
    dot.hidden = !(down || update);
    dot.classList.toggle('warn', update && !down);
    if (down) settings.setAttribute('aria-label', `${settingsName} · ${connectionText(lastConnection)}`);
    else if (update) settings.setAttribute('aria-label', `${settingsName} · ${tr('bridgeUpdateShort')}`);
    else settings.setAttribute('aria-label', settingsName);
  }

  async function changeAiSettings(action: () => Promise<AiSettings>, provider?: AiEngineId) {
    if (aiRequest || byId('ai-card').hidden) return;
    const connection = aiConnection;
    const status = byId('ai-settings-status');
    aiRequest = true;
    status.textContent = tr('refreshing');
    let message = '';
    try {
      const result = await action();
      if (connection !== aiConnection) return;
      if (!result || !Array.isArray(result.engines)) return;
      aiSettings = result;
      if (lastConnection.state === 'connected' || lastConnection.state === 'demo') {
        deps.updateAiEngines(result.engines.filter(engine => engine.available && engine.id !== PHONE_AI).map(engine => engine.id));
        if (provider === 'openrouter' || provider === 'gemini') void localCloudAi.load();
      }
    } catch (error) {
      message = aiError((error as Error).message);
    } finally {
      if (connection === aiConnection) {
        const redraw = () => {
          status.textContent = message;
          aiRequest = false;
          renderAiSettings();
          renderAiDefault();
        };
        const header = () => document.querySelector(`.ai-provider[data-engine="${provider}"] .prov-h`);
        const anchor = provider && header();
        if (anchor) keepInPlace(anchor, redraw, header);
        else redraw();
      }
    }
  }

  function loadAiSettings() {
    const connection = aiConnection;
    return changeAiSettings(async () => {
      const [catalog, localCatalog] = await Promise.all([
        deps.aiSupported() && (lastConnection.state === 'connected' || lastConnection.state === 'demo')
          ? api.ai.openRouterModels?.().catch(() => undefined) : undefined,
        deps.phoneAiAvailable() ? deps.phoneAiCatalog() : undefined,
      ]);
      if (connection === aiConnection && Array.isArray(catalog?.models) && Array.isArray(catalog.recommended)) aiRouterCatalog = catalog;
      if (connection === aiConnection && localCatalog) phoneAiCatalog = localCatalog;
      return deps.aiSettings();
    });
  }

  function routerModelLabel(model: AiCatalogModel, currency: Intl.NumberFormat) {
    if (model.id.endsWith(':free')) return model.name + ' · ' + tr('aiModelFree');
    const prices = [
      model.input !== undefined && tr('aiPriceInput', currency.format(model.input)),
      model.output !== undefined && tr('aiPriceOutput', currency.format(model.output)),
    ].filter(Boolean).join(' / ');
    return prices ? model.name + ' · ' + tr('aiPricePerMillion', prices) : model.name;
  }

  function transcriberPriceText(pricing: PhoneAiTranscriberPricing | undefined, currency: Intl.NumberFormat): string {
    if (!pricing) return '';
    if (pricing.kind === 'free') return tr('aiModelFree');
    if (pricing.kind === 'perMinute') return tr('aiPricePerMin', currency.format(pricing.perMinute));
    const prices = [
      tr('aiPriceInput', currency.format(pricing.input)),
      tr('aiPriceOutput', currency.format(pricing.output)),
    ].join(' / ');
    return tr('aiPricePerMillion', prices);
  }

  function applyPhoneRegionMark(engine: AiEngine, id: string, text: string): string {
    if (engine.id === PHONE_AI) {
      return applyRegionMark(id, text, engine.regionBlocked,
        value => tr('aiModelRegionBlocked', value),
        value => tr('aiModelSomeRegions', value));
    }
    return engine.regionBlocked?.includes(id) ? tr('aiModelRegionBlocked', text) : text;
  }

  function transcriberOptionLabel(model: PhoneAiTranscriber, engine: AiEngine, currency: Intl.NumberFormat): string {
    const cost = transcriberPriceText(model.pricing, currency);
    const base = cost ? `${model.name} · ${cost}` : model.name;
    return applyPhoneRegionMark(engine, model.id, base);
  }

  function renderAiSettings() {
    const card = byId('ai-card');
    card.hidden = !deps.phoneAiSettings() && !deps.aiSupported();
    if (card.hidden || aiRequest) return;
    const body = byId('ai-settings');
    if (!aiSettings) { body.replaceChildren(); return; }
    const button = (label: Key, run: () => void) => {
      const item = el('button', 'pick', tr(label));
      item.type = 'button';
      item.addEventListener('click', run);
      return item;
    };
    const option = (value: string, name: string) => {
      const item = el('option', '', name);
      item.value = value;
      return item;
    };
    const more = ':more';
    const other = ':other';
    const currency = new Intl.NumberFormat(intlLocale(), {
      style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 6,
    });
    const number = new Intl.NumberFormat(intlLocale());
    const rates = (price: { input: number; output: number }) => tr('aiPricePerMillion',
      currency.format(price.input) + ' / ' + currency.format(price.output));
    const keyFields = {
      local: ['ollamaKey', 'aiOllamaKey'], openrouter: ['openRouterKey', 'aiKey'], gemini: ['geminiKey', 'aiGeminiKey'],
    } as const;
    const settings = aiSettings;
    const savedDefault = deps.aiDefaultEngine?.() ?? null;
    const resolvedDefault = resolveAiDefault(settings.engines, savedDefault);
    const rows = settings.engines.map(saved => {
      // The catalog and settings requests run in parallel. A cold catalog can arrive
      // just after the settings response, so use its model metadata as soon as it lands.
      const engine = saved.id === 'openrouter' ? { ...saved, efforts: { ...saved.efforts,
        ...Object.fromEntries(aiRouterCatalog?.models.flatMap(model => model.efforts?.length ? [[model.id, model.efforts]] : []) ?? []) } } : saved;
      const section = el('section', 'ai-provider');
      section.dataset.engine = engine.id;
      const name = aiEngineName(engine.id);
      const cardName = engine.id === PHONE_AI ? 'OpenRouter' : name;
      const open = aiOpen.has(engine.id);
      const controls = el('div', 'ai-provider-controls prov-b');
      controls.id = 'ai-provider-' + engine.id;
      controls.hidden = !open;
      const head = el('button', 'prov-h');
      head.type = 'button';
      head.setAttribute('aria-expanded', String(open));
      head.setAttribute('aria-controls', controls.id);
      const problem = engineProblem(engine, settings);
      const isDefault = resolvedDefault.engine?.id === engine.id && (!resolvedDefault.fallback || savedDefault === engine.id);
      const badge = engine.id === 'local' ? 'aiTagLocal' : engine.id === PHONE_AI ? 'aiPhoneTag' : 'aiTagBridge';
      head.append(el('span', 'prov-n', cardName), el('span', 'prov-m', engineModelText(engine)),
        ...(problem ? [el('span', 'prov-warn', tr('aiNeedsSetup'))] : []),
        ...(isDefault ? [el('span', 'tag ai-default-tag', tr('aiDefaultTag'))] : []),
        el('span', 'tag', tr(badge)), chevron());
      head.addEventListener('click', () => {
        keepInPlace(head, () => {
          if (aiOpen.has(engine.id)) aiOpen.delete(engine.id); else aiOpen.add(engine.id);
          renderAiSettings();
        }, () => document.querySelector(`.ai-provider[data-engine="${engine.id}"] .prov-h`));
      });
      section.append(head, controls);
      let defaultBar: HTMLDivElement | null = null;
      if (isDefault) {
        defaultBar = el('div', 'ai-default-bar');
        defaultBar.append(el('p', 'ai-default-mark', tr('aiUsedForNewChats')));
        controls.append(defaultBar);
      } else if (engine.available && deps.setAiDefaultEngine) {
        defaultBar = el('div', 'ai-default-bar');
        const useDefault = el('button', 'sec ai-use-default', tr('aiUseForNewChats'));
        useDefault.type = 'button';
        useDefault.addEventListener('click', () => {
          void changeAiSettings(async () => {
            await deps.setAiDefaultEngine?.(engine.id);
            return settings;
          }, engine.id);
        });
        defaultBar.append(useDefault);
        controls.append(defaultBar);
      }
      const row = el('div', 'ai-model-row');
      controls.append(row);
      const select = el('select');
      select.id = 'ai-model-' + engine.id;
      select.setAttribute('aria-label', name + ' ' + tr('aiModel'));
      const pricing = engine.id === 'gemini' ? engine.pricing : undefined;
      const priceNote = el('p', 'note ai-gemini-price');
      const catalog = engine.id === 'openrouter' ? aiRouterCatalog : engine.id === PHONE_AI ? phoneAiCatalog : undefined;
      const routerLabels = new Map(catalog?.models.map(model => [model.id, routerModelLabel(model, currency)]));
      const supportsAuto = isCodexEngine(engine.id) || engine.id === 'cursor' || engine.id === 'antigravity';
      const ids = catalog ? [...catalog.recommended, ...(routerLabels.has(engine.model) ? [engine.model] : [])]
        : [...(supportsAuto ? ['auto'] : []), ...engine.models];
      const known = new Set(aiModels(engine, ids));
      const presetModel = aiModelId(engine, engine.model);
      // No model yet: no option is selected and the row shows 'Choose a model' (pick-rows.ts pickText);
      // a '' option would be a radio button with no model behind it in Android's picker.
      select.dataset.placeholder = tr('aiPickModel');
      for (const id of known) {
        const price = pricing?.models[id];
        let text = price ? [id, rates(price), ...(price.paidOnly ? [tr('aiGeminiPaidOnly')] : [])].join(' · ') :
          isCodexEngine(engine.id) && id === 'auto' ? tr('aiCodexAuto') :
            engine.id === 'antigravity' && id === 'auto' ? tr('aiAntigravityAuto') :
            engine.unavailableModels?.includes(id) ? tr('aiModelRejected', id) : routerLabels.get(id) ?? aiModelName(engine, id);
        text = applyPhoneRegionMark(engine, id, text);
        select.append(option(id, text));
      }
      if (catalog?.models.length) select.append(option(more, tr('aiMoreModels')));
      select.append(option(other, tr('aiOtherModel')));
      select.value = !presetModel || known.has(presetModel) ? presetModel : other;

      const custom = el('input', 'ai-model-detail');
      custom.id = select.id + '-custom';
      custom.type = 'text';
      custom.maxLength = 200;
      custom.autocomplete = 'off';
      custom.spellcheck = false;
      custom.placeholder = tr('aiCustomModel');
      custom.setAttribute('aria-label', name + ' ' + tr('aiCustomModel'));
      custom.value = engine.model;
      const rejection = el('p', 'note');
      const finder = el('div', 'ai-model-detail');
      const search = el('input');
      search.type = 'search';
      search.placeholder = tr('aiSearchModels');
      search.setAttribute('aria-label', tr('aiSearchModels'));
      const matches = el('select');
      matches.id = select.id + '-matches';
      matches.setAttribute('aria-label', name + ' · ' + tr('aiMoreModels'));
      matches.dataset.placeholder = tr('aiPickModel');
      // The search results as a row like the model row: 'Model', the pick (or 'Choose a model'), a
      // chevron, the list over the whole row; 'No models' as a note when the search finds none.
      const matchRow = el('label', 'row pick-row');
      matchRow.append(el('span', 'row-l', tr('aiModel')), Object.assign(el('span', 'row-v'), { ariaHidden: 'true' }), chevron(), matches);
      const noMatches = el('p', 'note', tr('aiNoModels'));
      finder.append(search, matchRow, noMatches);

      const selected = () => select.value === other ? custom.value.trim() : select.value === more ? matches.value : select.value;
      const effort = el('select');
      effort.setAttribute('aria-label', name + ' ' + tr('aiEffort'));
      const effortRow = el('label', 'row pick-row');
      effortRow.append(el('span', 'row-l', tr('aiEffort')), Object.assign(el('span', 'row-v'), { ariaHidden: 'true' }), chevron(), effort);
      let effortModel: string | undefined;
      const updateEffort = (model: string) => {
        if (model === effortModel) return;
        effortModel = model;
        const levels = aiEfforts(engine, model);
        effortRow.hidden = !levels.length;
        effort.replaceChildren(...(levels.length ? [option('', aiEffortName()), ...levels.map(level => option(level, aiEffortName(level)))] : []));
        effort.value = model === presetModel ? engine.effort ?? '' : '';
      };
      const changeProvider = (action: () => Promise<AiSettings>) => changeAiSettings(action, engine.id);
      const saveModel = (model: string, level: string | null) => changeProvider(async () => {
        if (engine.id === PHONE_AI) {
          await deps.setPhoneAiPreset(model, level);
          return deps.aiSettings();
        }
        return deps.aiSettings(await api.ai.setSettings({ models: { [engine.id]: model },
          ...(aiEfforts(engine, model).length && { efforts: { [engine.id]: level } }) }));
      });
      const save = button('aiSave', () => {
        const value = selected();
        if (value) void saveModel(value, effort.value || null);
      });
      const updateSave = () => {
        const value = selected();
        updateEffort(value);
        save.disabled = !value;
        const rejected = select.value === other && engine.unavailableModels?.includes(value);
        rejection.hidden = !rejected;
        if (rejected) rejection.textContent = tr('aiModelRejected', value);
        const price = known.has(value) ? pricing?.models[value] : undefined;
        priceNote.hidden = !price;
        if (price) {
          priceNote.textContent = [tr('aiGeminiStandardPrice', rates(price)),
            ...(price.long ? [tr('aiGeminiLongPrice', number.format(price.long.above), rates(price.long))] : []),
            ...(price.paidOnly ? [tr('aiGeminiPaidOnly')] : [])].join(' · ');
        }
      };
      const searchCatalog = () => {
        const query = search.value.toLowerCase().trim();
        const found = (catalog?.models ?? []).filter(model => `${model.name} ${model.id}`.toLowerCase().includes(query));
        const prior = matches.value;
        matches.replaceChildren(...found.map(model => {
          const base = routerLabels.get(model.id) ?? model.id;
          return option(model.id, applyPhoneRegionMark(engine, model.id, base));
        }));
        // Keep the earlier pick when it is still found; else no option is selected ('Choose a model').
        matches.value = found.some(model => model.id === prior) ? prior : '';
        matchRow.hidden = !found.length;
        noMatches.hidden = !!found.length;
        updateSave();
        syncPickRows(finder);
      };
      const updateMode = () => {
        custom.hidden = select.value !== other;
        finder.hidden = select.value !== more;
        // A model from the list is saved at once (as the lab's row); Other and More need Save.
        save.hidden = select.value !== other && select.value !== more;
        if (!finder.hidden && matches.options.length === 0) searchCatalog();
        updateSave();
        syncPickRows(body);
      };
      select.addEventListener('change', () => {
        updateMode();
        const value = selected();
        if (save.hidden && value && value !== presetModel) void saveModel(value, effort.value || null);
      });
      effort.addEventListener('change', () => {
        if (save.hidden && selected()) void saveModel(effort.value ? selected() : engine.model, effort.value || null);
      });
      custom.addEventListener('input', updateSave);
      search.addEventListener('input', searchCatalog);
      matches.addEventListener('change', updateSave);
      updateMode();
      // The model as a lab row: 'Model', the chosen one, a chevron; the list over the whole row.
      const pick = el('label', 'row pick-row');
      pick.append(el('span', 'row-l', tr('aiModel')), Object.assign(el('span', 'row-v'), { ariaHidden: 'true' }), chevron(), select);
      row.append(pick, custom);
      if (catalog?.models.length) row.append(finder);
      row.append(effortRow, save);
      // Claude (workspace) and Codex (workspace) (2026-12-15) share one working folder and the Run code switch
      // (settings.claudeWorkspace); each card shows them, and only Claude's has the connectors switch.
      const codexWorkspace = engine.id === 'codex-workspace';
      if ((engine.id === 'claude-workspace' || codexWorkspace) && settings.claudeWorkspace) {
        const workspace = settings.claudeWorkspace;
        const form = el('form', 'ai-model-row');
        const label = el('label', 'ai-key-label', tr('aiWorkspaceFolder'));
        const input = el('input');
        input.id = codexWorkspace ? 'ai-codex-workspace-folder' : 'ai-workspace-folder';
        input.type = 'text';
        input.value = workspace.folder ?? '';
        input.autocomplete = 'off';
        input.spellcheck = false;
        label.htmlFor = input.id;
        const saveFolder = el('button', 'sec', tr('aiSave'));
        saveFolder.type = 'submit';
        form.append(label, input, saveFolder);
        form.addEventListener('submit', event => {
          event.preventDefault();
          void changeAiSettings(async () => deps.aiSettings(await api.ai.setSettings({
            claudeWorkspace: { folder: input.value.trim() || null },
          })), engine.id);
        });
        const connectorLabel = el('label', 'check ai-web-switch');
        const toggle = el('input');
        toggle.type = 'checkbox';
        toggle.setAttribute('role', 'switch');
        toggle.checked = workspace.connectors;
        toggle.addEventListener('change', () => {
          if (aiRequest) { toggle.checked = workspace.connectors; return; }
          toggle.disabled = true;
          void changeAiSettings(async () => deps.aiSettings(await api.ai.setSettings({
            claudeWorkspace: { connectors: toggle.checked },
          })), engine.id);
        });
        connectorLabel.append(toggle, el('span', '', tr('aiWorkspaceConnectors')));
        // Run code and skills (2026-12-15): on unless turned off; an older bridge sends no field and shows no switch.
        // Tool switches (2026-12-18): a bridge that sends engine.tools gets Files and Run code per engine (Claude and
        // Codex each), the new-chat defaults; Run code needs Files and is greyed while Files is off.
        const codeControls: HTMLElement[] = [];
        const tools = engine.tools;
        const toolEngine = engine.id as 'claude-workspace' | 'codex-workspace';
        const toolSwitch = (key: 'files' | 'code', on: boolean, label: string, disabled = false) => {
          const wrap = el('label', 'check ai-web-switch');
          const box = el('input');
          box.type = 'checkbox';
          box.setAttribute('role', 'switch');
          box.setAttribute('aria-label', name + ' · ' + label);
          box.checked = on;
          box.disabled = disabled;
          box.addEventListener('change', () => {
            if (aiRequest) { box.checked = on; return; }
            box.disabled = true;
            void changeAiSettings(async () => deps.aiSettings(await api.ai.setSettings({
              tools: { [toolEngine]: { [key]: box.checked } },
            })), engine.id);
          });
          wrap.append(box, el('span', '', label));
          return wrap;
        };
        if (tools) {
          codeControls.push(el('h5', 'ai-tools-head', tr('aiToolsHeading')),
            toolSwitch('files', tools.files, tr('aiToolFiles')), el('p', 'note', tr('aiToolFilesNote')));
          if (engine.folderReady === false && tools.files) codeControls.push(el('p', 'note ai-model-missing', tr('aiToolFolderMissing')));
        }
        if (tools || workspace.code !== undefined) {
          const codeLabel = tools ? toolSwitch('code', tools.code, tr('aiWorkspaceCode'), !tools.files) : el('label', 'check ai-web-switch');
          if (!tools) {
            const codeToggle = el('input');
            codeToggle.type = 'checkbox';
            codeToggle.setAttribute('role', 'switch');
            codeToggle.checked = workspace.code !== false;
            codeToggle.addEventListener('change', () => {
              if (aiRequest) { codeToggle.checked = workspace.code !== false; return; }
              codeToggle.disabled = true;
              void changeAiSettings(async () => deps.aiSettings(await api.ai.setSettings({
                claudeWorkspace: { code: codeToggle.checked },
              })), engine.id);
            });
            codeLabel.append(codeToggle, el('span', '', tr('aiWorkspaceCode')));
          }
          codeControls.push(codeLabel, el('p', 'note', tr(codexWorkspace ? 'aiCodexWorkspaceNote' : 'aiWorkspaceCodeNote')));
          // Where the bridge found LibreOffice (Office conversions and PDF export); absent on older bridges.
          if (workspace.libreOffice !== undefined) {
            const office = el('p', 'note', workspace.libreOffice ? tr('aiWorkspaceLibreOffice', workspace.libreOffice)
              : tr('aiWorkspaceNoLibreOffice'));
            office.style.overflowWrap = 'anywhere';
            codeControls.push(office);
          }
        }
        controls.append(form, el('p', 'note', tr('aiWorkspaceFolderNote')), ...codeControls,
          ...(codexWorkspace ? [] : [connectorLabel, el('p', 'note', tr('aiWorkspaceConnectorsNote'))]));
      }
      // The saved model left the engine's catalog: the bridge uses its current model until one is picked.
      if (engine.missingModel) controls.append(el('p', 'note ai-model-missing', tr('aiModelMissing', engine.missingModel, engine.model)));
      if (engine.id === 'antigravity') controls.append(el('p', 'note', tr('aiAntigravityCatalog')));
      if (engine.web ?? engine.id !== 'local') {
        const webLabel = el('label', 'check ai-web-switch');
        const toggle = el('input');
        toggle.type = 'checkbox';
        toggle.setAttribute('role', 'switch');
        toggle.setAttribute('aria-label', name + ' · ' + tr('aiWebSearch'));
        toggle.checked = engine.webEnabled !== false;
        toggle.addEventListener('change', () => {
          if (aiRequest) { toggle.checked = engine.webEnabled !== false; return; }
          const enabled = toggle.checked;
          toggle.disabled = true;
          if (engine.id === PHONE_AI) {
            void changeProvider(async () => { await deps.setPhoneAiWeb?.(enabled); return deps.aiSettings(); });
          } else {
            void changeAiSettings(async () => deps.aiSettings(await api.ai.setSettings({ webSearch: { [engine.id]: enabled } })));
          }
        });
        webLabel.append(toggle, el('span', '', tr('aiWebSearch')));
        controls.append(webLabel);
        // Claude and Codex (2026-12-18): what the three switches do, and that a chat can set its own.
        if (engine.tools) controls.append(el('p', 'note', tr('aiToolsNote')));
      }
      if (isCodexEngine(engine.id)) controls.append(rejection, el('p', 'note', tr('aiCodexModelNote')));
      if (engine.id === 'antigravity' && !engine.available) controls.append(el('p', 'note', tr('aiAntigravitySignIn')));
      if (engine.id === 'cursor' && engine.available) {
        const refreshBtn = button('aiCursorModels', () => { void changeAiSettings(async () => deps.aiSettings(await api.ai.cursorModels())); });
        if (defaultBar) defaultBar.append(refreshBtn);
        else controls.append(refreshBtn);
      }
      if (engine.id === 'gemini' && aiSettings?.keySources.gemini) {
        const refreshBtn = button('aiGeminiModels', () => { void changeAiSettings(async () => deps.aiSettings(await api.ai.geminiModels())); });
        if (defaultBar) defaultBar.append(refreshBtn);
        else controls.append(refreshBtn);
      }
      if (pricing) {
        controls.append(priceNote, el('p', 'note ai-gemini-grounding', tr('aiGeminiGroundingPrice',
          currency.format(pricing.grounding.perThousand), number.format(1000), number.format(pricing.grounding.monthlyAllowance))));
      }
      if (engine.id === 'openrouter') controls.append(el('p', 'note', `${tr('aiOpenRouterBridgeNote')} · ${tr('aiOpenRouterWebCost')}`));
      if (engine.id === PHONE_AI) controls.append(el('p', 'note', tr('aiOpenRouterWebCost')));
      const id = engine.id;
      const focusKeyInput = (engineId: AiEngineId) => {
        const input = document.getElementById('ai-key-' + engineId) as HTMLInputElement | null;
        if (!input) return;
        try { input.focus({ preventScroll: true }); }
        catch { input.focus?.(); }
      };
      const toggleReplace = (engineId: AiEngineId, replacing: boolean) => {
        keepInPlace(head, () => {
          if (replacing) aiReplacing.add(engineId);
          else aiReplacing.delete(engineId);
          renderAiSettings();
        }, () => document.querySelector(`.ai-provider[data-engine="${engineId}"] .prov-h`));
        if (replacing) focusKeyInput(engineId);
      };
      const keyLabels = {
        saved: tr('keySaved'),
        savedOnPc: tr('keySavedOnPc'),
        save: tr('aiSave'),
        replace: tr('aiReplaceKey'),
        remove: tr('aiRemoveKey'),
        cancel: tr('cancel'),
      };
      if (id === PHONE_AI) {
        if (!engine.available) aiReplacing.delete(id);
        const keyLabel = el('label', 'ai-key-label', tr('aiKeyLabel'));
        keyLabel.htmlFor = 'ai-key-' + id;
        const keyField = createKeyField(document, {
          onSave: value => {
            void changeProvider(async () => {
              await deps.setPhoneAiKey(value);
              aiReplacing.delete(id);
              phoneAiCatalog = await deps.phoneAiCatalog();
              return deps.aiSettings();
            });
          },
          onRemove: () => {
            aiReplacing.delete(id);
            void changeProvider(async () => { await deps.setPhoneAiKey(null); return deps.aiSettings(); });
          },
          onReplace: () => toggleReplace(id, true),
          onCancel: () => toggleReplace(id, false),
        }, 'ai-key-row');
        keyField.update({
          saved: engine.available,
          replacing: engine.available && aiReplacing.has(id),
          hint: engine.available ? (deps.phoneAiKeyHint?.() ?? '') : '',
          canRemove: engine.available,
          inputId: 'ai-key-' + id,
          placeholder: tr('aiKey'),
          ariaLabel: tr('aiKey'),
          labels: keyLabels,
        });
        const link = el('button', 'key-get-link', tr('aiPhoneGetKey'));
        link.type = 'button';
        link.dataset.externalUrl = PHONE_AI_KEY_URL;
        const keyLine = el('div', 'ai-key-line');
        keyLine.append(keyLabel, keyField.root, link);
        controls.append(keyLine, el('p', 'note', tr('aiPhoneTools')));
        if (engine.available) {
          const voice = el('select');
          const label = el('label', 'row pick-row');
          voice.setAttribute('aria-label', tr('aiPhoneTranscriber'));
          const transcribers = phoneAiCatalog?.transcribers?.length ? phoneAiCatalog.transcribers : PHONE_AI_TRANSCRIBERS;
          const defaultModel = defaultPhoneAiTranscriber(transcribers, engine.regionBlocked);
          const defaultCost = transcriberPriceText(defaultModel.pricing, currency);
          const defaultBase = tr('aiPhoneTranscriberDefault', defaultCost ? `${defaultModel.name} · ${defaultCost}` : defaultModel.name);
          const defaultLabel = applyPhoneRegionMark(engine, defaultModel.id, defaultBase);
          voice.append(
            option(PHONE_AI_TRANSCRIBER_BRIDGE, tr('aiPhoneTranscriberBridge')),
            option(':default', defaultLabel),
            ...transcribers.map(model => option(model.id, transcriberOptionLabel(model, engine, currency))),
            option(PHONE_AI_TRANSCRIBER_AUDIO, tr('aiPhoneTranscriberAudio')),
            option(PHONE_AI_TRANSCRIBER_OFF, tr('aiEffortOff')),
          );
          const saved = deps.phoneAiTranscriber();
          voice.value = Array.from(voice.options).some(choice => choice.value === saved) ? saved : ':default';
          voice.addEventListener('change', () => {
            const value = voice.value === ':default' ? '' : voice.value;
            void changeProvider(async () => { await deps.setPhoneAiPreset(engine.model, engine.effort ?? null, value); return deps.aiSettings(); });
          });
          label.append(el('span', 'row-l', tr('aiPhoneTranscriber')), Object.assign(el('span', 'row-v'), { ariaHidden: 'true' }), chevron(), voice);
          pick.after(label);
        }
      }
      if (id === 'local' || id === 'openrouter' || id === 'gemini') {
        const [field, labelKey] = keyFields[id];
        const source = aiSettings?.keySources[id];
        if (!source) aiReplacing.delete(id);
        const keyName = tr(labelKey);
        const keyLabel = el('label', 'ai-key-label', tr('aiKeyLabel'));
        keyLabel.htmlFor = 'ai-key-' + id;
        const keyField = createKeyField(document, {
          onSave: value => {
            void changeProvider(async () => {
              const next = await deps.aiSettings(await api.ai.setSettings({ [field]: value }));
              aiReplacing.delete(id);
              return next;
            });
          },
          onRemove: () => {
            aiReplacing.delete(id);
            void changeProvider(async () => deps.aiSettings(await api.ai.setSettings({ [field]: null })));
          },
          onReplace: () => toggleReplace(id, true),
          onCancel: () => toggleReplace(id, false),
        }, 'ai-key-row');
        keyField.update({
          saved: !!source,
          replacing: !!source && aiReplacing.has(id),
          storedOnPc: true,
          canRemove: source === 'phone',
          inputId: 'ai-key-' + id,
          placeholder: keyName,
          ariaLabel: keyName,
          labels: { ...keyLabels, removeAria: `${tr('aiRemoveKey')} (${keyName})` },
        });
        const file = '.local/' + (id === 'local' ? 'ollama' : id) + '-key.txt';
        const sourceNote = source === 'phone' ? tr('aiKeyFromPhone', keyName) :
          source === 'file' ? tr('aiKeyFromFile', keyName, file) : tr('aiKeyMissing', keyName);
        const creditStatus = id === 'local' && source && aiSettings?.ollamaWebNeedsCredits ? ' · ' + tr('aiOllamaNoCredits') : '';
        const mergedHint = id === 'local' ? `${sourceNote}${creditStatus} · ${tr('aiOllamaWebCost')}` : `${sourceNote}${creditStatus}`;
        const keyLine = el('div', 'ai-key-line');
        keyLine.append(keyLabel, keyField.root);
        controls.append(keyLine, el('p', 'note', mergedHint));
      }
      return section;
    });
    const fallbackNote = resolvedDefault.fallback && resolvedDefault.saved && resolvedDefault.engine
      ? [el('p', 'note ai-default-fallback', aiDefaultFallbackLine(resolvedDefault.saved, resolvedDefault.engine.id))] : [];
    // Mail and messages (2026-12-15; docs/ai-chat.md): whether new standalone chats start with the switch on. Off by
    // default. Shown only when the bridge can search mail or Beeper (settings.mail); saved on the bridge.
    const mailRows: HTMLElement[] = [];
    if (settings.mail?.available) {
      const label = el('label', 'check ai-web-switch ai-mail-switch');
      const toggle = el('input');
      toggle.type = 'checkbox';
      toggle.id = 'ai-mail-new-chats';
      toggle.setAttribute('role', 'switch');
      toggle.checked = settings.mail.newChats;
      toggle.addEventListener('change', () => {
        if (aiRequest) { toggle.checked = settings.mail?.newChats === true; return; }
        toggle.disabled = true;
        void changeAiSettings(async () => deps.aiSettings(await api.ai.setSettings({ mailNewChats: toggle.checked })));
      });
      label.append(toggle, el('span', '', tr('aiMailNewChats')));
      mailRows.push(label, el('p', 'note', tr('aiMailNote')));
    }
    body.replaceChildren(...fallbackNote, ...mailRows, ...rows);
    syncPickRows(body);
  }

  function renderAiDefault() {
    const row = byId('ai-default-row');
    const value = byId('ai-default-value');
    const fallback = byId('ai-default-fallback');
    const canShow = deps.aiSupported() || deps.phoneAiSettings();
    if (!canShow || !aiSettings?.engines?.length) {
      row.hidden = true;
      fallback.hidden = true;
      return;
    }
    const saved = deps.aiDefaultEngine?.() ?? null;
    const resolved = resolveAiDefault(aiSettings.engines, saved);
    if (!resolved.engine) {
      row.hidden = false;
      value.textContent = tr('aiNoEngines');
      row.setAttribute('aria-label', `${tr('aiNewChatsUse')}: ${tr('aiNoEngines')}`);
      fallback.hidden = true;
      return;
    }
    row.hidden = false;
    const summary = [aiEngineName(resolved.engine.id), engineModelText(resolved.engine)].filter(Boolean).join(' · ');
    value.textContent = summary;
    row.setAttribute('aria-label', `${tr('aiNewChatsUse')}: ${summary}`);
    if (resolved.fallback && resolved.saved) {
      fallback.textContent = aiDefaultFallbackLine(resolved.saved, resolved.engine.id);
      fallback.hidden = false;
    } else {
      fallback.textContent = '';
      fallback.hidden = true;
    }
  }

  async function pickDefaultAi() {
    const connection = aiConnection;
    const sheet = el('dialog', 'folder-sheet ai-default-sheet');
    const title = el('h4', '', tr('aiNewChatsUse'));
    sheet.setAttribute('aria-label', title.textContent!);
    const status = el('p', 'note', tr('refreshing'));
    status.setAttribute('role', 'status');
    const buttons = el('div', 'btns');
    const save = el('button', '', tr('done'));
    const cancel = el('button', 'sec', tr('cancel'));
    save.hidden = true;
    cancel.addEventListener('click', () => sheet.close());
    buttons.append(save, cancel);
    sheet.append(title, status, buttons);
    sheet.addEventListener('close', () => sheet.remove());
    document.body.append(sheet);
    sheet.showModal();
    try {
      const [settings, catalog, localCatalog] = await Promise.all([
        deps.aiSettings(),
        !aiRouterCatalog && deps.aiSupported() && (lastConnection.state === 'connected' || lastConnection.state === 'demo')
          ? api.ai.openRouterModels?.().catch(() => undefined) : Promise.resolve(aiRouterCatalog),
        !phoneAiCatalog && deps.phoneAiAvailable() ? deps.phoneAiCatalog() : Promise.resolve(phoneAiCatalog),
      ]);
      if (!sheet.open) return;
      if (connection !== aiConnection) { sheet.close(); return; }
      if (Array.isArray(catalog?.models) && Array.isArray(catalog.recommended)) aiRouterCatalog = catalog;
      if (localCatalog) phoneAiCatalog = localCatalog;
      if (!settings?.engines?.length) { status.textContent = tr('aiNoEngines'); return; }
      aiSettings = settings;
      const saved = deps.aiDefaultEngine?.() ?? null;
      const resolved = resolveAiDefault(settings.engines, saved);
      const rows = aiEngineRows(settings.engines).map(row => row.id === 'openrouter' ? {
        ...row,
        efforts: { ...row.efforts, ...Object.fromEntries(aiRouterCatalog?.models.flatMap(m => m.efforts?.length ? [[m.id, m.efforts]] : []) ?? []) },
      } : row);
      if (!rows.length) { status.textContent = tr('aiNoEngines'); return; }
      const option = (id: string, text: string) => {
        const item = el('option', '', text);
        item.value = id;
        return item;
      };
      const pickRow = (labelKey: Key, selectEl: HTMLSelectElement) => {
        const wrap = el('label', 'row pick-row');
        wrap.append(el('span', 'row-l', tr(labelKey)), Object.assign(el('span', 'row-v'), { ariaHidden: 'true' }), chevron(), selectEl);
        return wrap;
      };
      const currency = new Intl.NumberFormat(intlLocale(), {
        style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 6,
      });
      const more = ':more';
      const other = ':other';
      const engineSelect = el('select');
      engineSelect.setAttribute('aria-label', tr('aiEngine'));
      engineSelect.replaceChildren(...rows.map(row => option(row.id, aiEngineName(row.id))));
      engineSelect.value = resolved.engine?.id ?? rows[0].id;
      const modelSelect = el('select');
      modelSelect.setAttribute('aria-label', tr('aiModel'));
      modelSelect.dataset.placeholder = tr('aiPickModel');
      const custom = el('input');
      custom.type = 'text';
      custom.maxLength = 200;
      custom.autocomplete = 'off';
      custom.spellcheck = false;
      custom.placeholder = tr('aiCustomModel');
      custom.setAttribute('aria-label', tr('aiCustomModel'));
      const finder = el('div', 'ai-model-detail');
      const search = el('input');
      search.type = 'search';
      search.placeholder = tr('aiSearchModels');
      search.setAttribute('aria-label', tr('aiSearchModels'));
      const matches = el('select');
      matches.setAttribute('aria-label', tr('aiMoreModels'));
      matches.dataset.placeholder = tr('aiPickModel');
      const matchRow = pickRow('aiModel', matches);
      const noMatches = el('p', 'note', tr('aiNoModels'));
      finder.append(search, matchRow, noMatches);
      const voiceSelect = el('select');
      voiceSelect.setAttribute('aria-label', tr('aiPhoneTranscriber'));
      const voiceRow = pickRow('aiPhoneTranscriber', voiceSelect);
      const effortSelect = el('select');
      effortSelect.setAttribute('aria-label', tr('aiEffort'));
      const effortRow = pickRow('aiEffort', effortSelect);

      let activeRow = rows.find(r => r.id === engineSelect.value) ?? rows[0];
      let activeCatalog: typeof aiRouterCatalog | typeof phoneAiCatalog;
      let routerLabels = new Map<string, string>();
      const chosenModel = () => modelSelect.value === other ? custom.value.trim()
        : modelSelect.value === more ? matches.value : modelSelect.value;

      const fillEfforts = () => {
        const model = chosenModel();
        const presetModel = aiModelId(activeRow, activeRow.model);
        const levels = aiEfforts(activeRow, model);
        effortRow.hidden = !levels.length;
        effortSelect.replaceChildren(...(levels.length ? [option('', aiEffortName()), ...levels.map(l => option(l, aiEffortName(l)))] : []));
        effortSelect.value = model === presetModel ? activeRow.effort ?? '' : '';
        save.disabled = !model;
        syncPickRows(sheet);
      };
      const searchCatalog = () => {
        const query = search.value.toLowerCase().trim();
        const found = (activeCatalog?.models ?? []).filter(m => `${m.name} ${m.id}`.toLowerCase().includes(query));
        const prior = matches.value;
        matches.replaceChildren(...found.map(m => {
          const base = routerLabels.get(m.id) ?? m.id;
          return option(m.id, applyPhoneRegionMark(activeRow, m.id, base));
        }));
        matches.value = found.some(m => m.id === prior) ? prior : '';
        matchRow.hidden = !found.length;
        noMatches.hidden = !!found.length;
        fillEfforts();
      };
      const updateMode = () => {
        custom.hidden = modelSelect.value !== other;
        finder.hidden = modelSelect.value !== more;
        if (!finder.hidden && matches.options.length === 0) searchCatalog();
        fillEfforts();
      };
      const fillEngine = () => {
        activeRow = rows.find(r => r.id === engineSelect.value) ?? rows[0];
        activeCatalog = activeRow.id === 'openrouter' ? aiRouterCatalog : activeRow.id === PHONE_AI ? phoneAiCatalog : undefined;
        routerLabels = new Map(activeCatalog?.models.map(m => [m.id, routerModelLabel(m, currency)]));
        const supportsAuto = isCodexEngine(activeRow.id) || activeRow.id === 'cursor' || activeRow.id === 'antigravity';
        const ids = activeCatalog ? [...activeCatalog.recommended, ...(routerLabels.has(activeRow.model) ? [activeRow.model] : [])]
          : [...(supportsAuto ? ['auto'] : []), ...activeRow.models];
        const known = new Set(aiModels(activeRow, ids));
        const presetModel = aiModelId(activeRow, activeRow.model);
        modelSelect.replaceChildren();
        for (const id of known) {
          let text = isCodexEngine(activeRow.id) && id === 'auto' ? tr('aiCodexAuto')
            : activeRow.id === 'antigravity' && id === 'auto' ? tr('aiAntigravityAuto')
            : activeRow.unavailableModels?.includes(id) ? tr('aiModelRejected', id) : routerLabels.get(id) ?? aiModelName(activeRow, id);
          text = applyPhoneRegionMark(activeRow, id, text);
          modelSelect.append(option(id, text));
        }
        if (activeCatalog?.models.length) modelSelect.append(option(more, tr('aiMoreModels')));
        modelSelect.append(option(other, tr('aiOtherModel')));
        modelSelect.value = !presetModel || known.has(presetModel) ? presetModel : other;
        custom.value = activeRow.model;
        search.value = '';
        matches.replaceChildren();
        voiceRow.hidden = activeRow.id !== PHONE_AI;
        if (activeRow.id === PHONE_AI) {
          const transcribers = phoneAiCatalog?.transcribers?.length ? phoneAiCatalog.transcribers : PHONE_AI_TRANSCRIBERS;
          const defModel = defaultPhoneAiTranscriber(transcribers, activeRow.regionBlocked);
          const defCost = transcriberPriceText(defModel.pricing, currency);
          const defBase = tr('aiPhoneTranscriberDefault', defCost ? `${defModel.name} · ${defCost}` : defModel.name);
          const defLabel = applyPhoneRegionMark(activeRow, defModel.id, defBase);
          voiceSelect.replaceChildren(
            option(PHONE_AI_TRANSCRIBER_BRIDGE, tr('aiPhoneTranscriberBridge')),
            option(':default', defLabel),
            ...transcribers.map(m => option(m.id, transcriberOptionLabel(m, activeRow, currency))),
            option(PHONE_AI_TRANSCRIBER_AUDIO, tr('aiPhoneTranscriberAudio')),
            option(PHONE_AI_TRANSCRIBER_OFF, tr('aiEffortOff')),
          );
          const savedVoice = deps.phoneAiTranscriber();
          voiceSelect.value = Array.from(voiceSelect.options).some(o => o.value === savedVoice) ? savedVoice : ':default';
        }
        updateMode();
      };
      engineSelect.addEventListener('change', fillEngine);
      modelSelect.addEventListener('change', updateMode);
      custom.addEventListener('input', fillEfforts);
      search.addEventListener('input', searchCatalog);
      matches.addEventListener('change', fillEfforts);
      effortSelect.addEventListener('change', () => syncPickRows(sheet));
      voiceSelect.addEventListener('change', () => syncPickRows(sheet));
      if (resolved.fallback && resolved.saved && resolved.engine) {
        sheet.insertBefore(el('p', 'note ai-default-fallback', aiDefaultFallbackLine(resolved.saved, resolved.engine.id)), status);
      }
      sheet.insertBefore(pickRow('aiEngine', engineSelect), status);
      sheet.insertBefore(pickRow('aiModel', modelSelect), status);
      sheet.insertBefore(custom, status);
      sheet.insertBefore(finder, status);
      sheet.insertBefore(voiceRow, status);
      sheet.insertBefore(effortRow, status);
      fillEngine();
      status.textContent = '';
      save.hidden = false;
      save.addEventListener('click', async () => {
        if (connection !== aiConnection) { sheet.close(); return; }
        const model = chosenModel();
        if (save.disabled || !model) return;
        save.disabled = engineSelect.disabled = modelSelect.disabled = effortSelect.disabled = voiceSelect.disabled = true;
        try {
          const effort = effortSelect.value || null;
          const presetModel = aiModelId(activeRow, activeRow.model);
          const modelId = effort ? model : model === presetModel ? activeRow.model : model;
          if (activeRow.id === PHONE_AI) {
            const voiceVal = voiceSelect.value === ':default' ? '' : voiceSelect.value;
            await deps.setPhoneAiPreset(modelId, effort, voiceVal);
            aiSettings = await deps.aiSettings();
          } else {
            const levels = aiEfforts(activeRow, modelId);
            const sameModel = modelId === activeRow.model;
            const sameEffort = !levels.length || (effort ?? null) === (activeRow.effort ?? null);
            if (!sameModel || !sameEffort) {
              aiSettings = await deps.aiSettings(await api.ai.setSettings({
                models: { [activeRow.id]: modelId },
                ...(levels.length && { efforts: { [activeRow.id]: effort } }),
              }));
            }
          }
          await deps.setAiDefaultEngine?.(activeRow.id);
          renderAiSettings();
          renderAiDefault();
          if (sheet.open) sheet.close();
        } catch (error) { status.textContent = aiError((error as Error).message); }
        finally { save.disabled = engineSelect.disabled = modelSelect.disabled = effortSelect.disabled = voiceSelect.disabled = false; }
      });
    } catch (error) { status.textContent = aiError((error as Error).message); }
  }

  // A section that needs the user: the engine is missing, its key is missing (OpenRouter, Gemini), its
  // model was refused, or Ollama's web search is out of credits.
  function engineProblem(engine: AiEngine, settings: AiSettings) {
    const keyed = engine.id === 'openrouter' || engine.id === 'gemini';
    return !engine.available || (keyed && !settings.keySources[engine.id as 'openrouter' | 'gemini']) ||
      !!engine.unavailableModels?.includes(engine.model) ||
      !!engine.regionBlocked?.includes(engine.model) ||
      (engine.id === 'local' && !!settings.ollamaWebNeedsCredits && engine.webEnabled !== false);
  }
  function engineModelText(engine: AiEngine) {
    if (!engine.model) return tr('aiPickModel');
    if (isCodexEngine(engine.id) && engine.model === 'auto') return tr('aiCodexAuto');
    if (engine.id === 'antigravity' && engine.model === 'auto') return tr('aiAntigravityAuto');
    const model = (engine.id === 'openrouter' && aiRouterCatalog?.models.find(model => model.id === engine.model)?.name) ||
      aiModelName(engine, engine.model);
    return [model, engine.effort && aiEffortName(engine.effort)].filter(Boolean).join(' · ');
  }
  function chevron() {
    const mark = el('span', 'chev');
    mark.setAttribute('aria-hidden', 'true');
    return mark;
  }

  // ---- Settings cards that follow the bridge: Email accounts, Messaging networks ----
  const mailProvider = byId<HTMLSelectElement>('mail-add-provider');
  const mailCommand = byId('mail-add-command');
  const mailCopyStatus = byId('mail-add-status');
  let mailCopyResult: Key | undefined;
  function renderMailSetup() {
    const provider = Object.hasOwn(MAIL_SETUP, mailProvider.value) ? mailProvider.value : 'gmail';
    byId('mail-add-provider-note').textContent = tr(MAIL_SETUP[provider]);
    const command = 'npm run mail:connect -- --provider ' + provider + ' --account ' + provider;
    if (mailCommand.textContent !== command) mailCommand.textContent = command;
    mailCopyStatus.textContent = mailCopyResult ? tr(mailCopyResult) : '';
  }
  mailProvider.addEventListener('change', () => {
    mailCopyResult = undefined;
    renderMailSetup();
  });
  byId('mail-add-copy').addEventListener('click', async () => {
    const command = mailCommand.textContent ?? '';
    const provider = mailProvider.value;
    let copied = false;
    try { await navigator.clipboard.writeText(command); copied = true; }
    catch {
      if (provider !== mailProvider.value) return;
      // Older WebViews can copy a selection even when the Clipboard API is unavailable.
      try {
        const selection = document.getSelection();
        const range = document.createRange();
        range.selectNodeContents(mailCommand);
        selection?.removeAllRanges();
        selection?.addRange(range);
        copied = document.execCommand('copy');
      } catch { /* The command remains selectable. */ }
    }
    if (provider !== mailProvider.value) return;
    mailCopyResult = copied ? 'mailAddCopied' : 'mailAddCopyFailed';
    renderMailSetup();
  });

  function renderSettingsCards(usable: boolean, offered: readonly GlassModule[]) {
    const demoOn = lastConnection.state === 'demo';
    const hasCheslyUi = !!cheslyUi && !demoOn;
    const mailOnChesly = !!cheslyDeps?.mailUsingChesly() && !demoOn;
    const chatOnChesly = !!cheslyDeps?.chatUsingChesly() && !demoOn;
    // The setup instructions also need to be discoverable before the first mailbox is connected (and without a PC for Chesly).
    byId('mail-accounts-card').hidden = !usable && !hasCheslyUi;
    const emailOffered = offered.includes('email');
    byId('mail-signature-row').hidden = byId('mail-signature-note').hidden = !emailOffered || mailOnChesly;
    byId<HTMLInputElement>('mail-signature').checked = deps.mailSignature();
    byId('mail-signature-note').textContent = tr('mailSignatureNote', tr('mailSignature'));
    const mailAddAdv = byId('mail-accounts-card').querySelector<HTMLElement>('.settings-advanced');
    if (mailAddAdv) mailAddAdv.hidden = !usable || mailOnChesly;
    byId('chat-settings-card').hidden = (!usable || !offered.includes('chat')) && !hasCheslyUi;
    cheslyUi?.render();
    if (byId('page-settings').hidden) return;
    if (!byId('mail-accounts-card').hidden) {
      renderMailSetup();
      renderMailAccounts();
      if (emailOffered && mailAccounts === null && !mailAccountsLoading) void loadMailAccounts();
    }
    if (!byId('chat-settings-card').hidden) {
      byId('chat-settings-list').hidden = !offered.includes('chat');
      byId('chat-settings-translation').hidden = !offered.includes('chat') || chatOnChesly;
      if (offered.includes('chat')) {
        renderNetworks();
        if (!networkCatalog && !networkRequest && !networkError) loadNetworks();
      }
    }
  }

  async function loadMailAccounts() {
    if (!mailUsable() || !deps.modules().offered.includes('email')) return;
    const request = ++mailAccountsRequest;
    mailAccountsLoading = true;
    try {
      const list = await deps.mailAccounts();
      if (request === mailAccountsRequest) { mailAccounts = Array.isArray(list) ? list : []; mailAccountsError = ''; }
    } catch (e) {
      if (request === mailAccountsRequest) { mailAccounts = []; mailAccountsError = (e as Error).message || tr('mailUnavailable'); }
    } finally {
      if (request === mailAccountsRequest) { mailAccountsLoading = false; renderMailAccounts(); }
    }
  }

  // Each mailbox: the address, Gmail or IMAP, its state; the choice is the mailbox the glasses show.
  function renderMailAccounts() {
    const list = byId('mail-accounts-list');
    const mailOnChesly = !!cheslyDeps?.mailUsingChesly() && lastConnection.state !== 'demo';
    if (!deps.modules().offered.includes('email')) {
      list.replaceChildren(...(mailOnChesly ? [] : [el('p', 'muted', tr('mailNoAccounts'))]));
      return;
    }
    if (mailAccounts === null) { list.replaceChildren(el('p', 'muted', tr('refreshing'))); return; }
    if (!mailAccounts.length) {
      list.replaceChildren(el('p', 'muted', mailAccountsError || tr(mailOnChesly ? 'cheslyNoEmailAccounts' : 'mailNoAccounts')));
      return;
    }
    const current = deps.mailAccount() ?? mailAccounts[0]?.id;
    list.replaceChildren(...mailAccounts.flatMap(account => {
      const row = choice('mail-settings-account', accountName(account), account.id === current,
        async () => { await deps.selectMailAccount(account.id); renderMailAccounts(); renderMail(); }, providerTag(account));
      const state = el('span', `account-state${account.ok ? ' ok' : ' bad'}`, account.ok ? tr('mailAccountOk')
        : account.error === 'auth' ? account.provider === 'imap' ? tr('mailImapNeedsSignIn', account.id) : tr('mailNeedsSignIn', account.id)
          : tr('mailAccountError', account.error || 'network'));
      if (account.ok) {
        const tag = row.querySelector('.tag');
        if (tag) row.insertBefore(state, tag);
        else row.append(state);
        return [row];
      }
      return [row, state];
    }));
  }

  // ---- Home: the glasses' list page (Sessions, Mail, Chats; Eugene, 2026-12-01) ----
  // The card of the module page shows the rows of the list page the glasses show (main.ts glassesList):
  // the same filter, page and order, the glasses' cursor row marked, and their marks and right column. main.ts
  // calls renderLists when the glasses change page, filter or cursor; the rows are rebuilt only when
  // something in them changed, and a focused row keeps the focus.
  function renderLists() {
    const usable = lastConnection.state === 'connected' || lastConnection.state === 'demo';
    const { selected } = deps.modules();
    for (const module of Object.keys(LIST_CARDS) as ListModule[]) {
      const ids = LIST_CARDS[module];
      const modUsable = module === 'chat' ? chatUsable() : module === 'email' ? mailUsable() : usable;
      const shown = modUsable && selected === module && (module !== 'coding' || !codingBoard.active());
      byId(ids.card).hidden = !shown;
      if (shown) renderGlassesList(module);
    }
  }

  function renderGlassesList(module: ListModule) {
    const ids = LIST_CARDS[module];
    const data = deps.glassesList(module);
    byId(ids.count).textContent = data?.count ?? '';
    if (module === 'chat') {
      // The field follows a search made on the glasses; the field being typed in keeps what is typed.
      const field = byId<HTMLInputElement>('chat-search');
      field.placeholder = tr('chatSearchPlaceholder');
      if (document.activeElement !== field && field.value !== (data?.search ?? '')) field.value = data?.search ?? '';
      const xButton = byId('chat-search-x');
      xButton.hidden = !field.value;
      xButton.setAttribute('aria-label', tr('chatSearchClear'));
      // The glasses' cursor on the Search row (the field is that row on the phone).
      byId('chat-search-row').classList.toggle('glasses-cursor', !!data?.searchCursor);
    }
    const list = byId(ids.list);
    const signature = JSON.stringify([intlLocale(), data]);
    if (list.dataset.rows === signature) return;
    list.dataset.rows = signature;
    const active = document.activeElement as HTMLElement | null;
    const focused = active && list.contains(active) ? active.dataset?.key : undefined;
    if (!data) { list.replaceChildren(el('p', 'muted', tr('refreshing'))); return; }
    if (!data.rows.length) { list.replaceChildren(el('p', 'muted', tr('listEmpty'))); return; }
    list.replaceChildren(...data.rows.map(row => row.key ? listRow(module, row, row.key) : listNote(row)));
    if (focused) Array.from(list.querySelectorAll<HTMLElement>('.glist-row')).find(node => node.dataset.key === focused)?.focus();
  }

  // A row: the glasses' cursor '>' and marker (a dot while it works), the title with what the glasses keep
  // after it (the title up to two lines), and the right column on one line under it; both shorten with an
  // ellipsis. Every value from the PC is textContent.
  function listRow(module: ListModule, row: GlassesRow, key: string) {
    const button = el('button', `glist-row${row.cursor ? ' cur' : ''}${row.marker === '/' ? ' unread' : ''}`);
    button.type = 'button';
    button.dataset.key = key;
    if (row.cursor) button.setAttribute('aria-current', 'true');
    // The name a screen reader says: the marks are the glasses' symbols, so the unread state is a word.
    button.setAttribute('aria-label', [row.title + row.suffix, row.right, row.marker === '/' ? tr('listUnread') : ''].filter(Boolean).join(' · '));
    const cursor = el('span', 'glist-c', row.cursor ? '>' : '');
    const mark = el('span', 'glist-m', row.busy ? '' : row.marker);
    if (row.busy) mark.append(el('span', 'dot ok'));
    const text = el('span', 'glist-b');
    const head = el('span', 'glist-t');
    head.append(el('span', 'glist-tt', row.title));
    if (row.suffix) head.append(el('span', 'glist-s', row.suffix));
    text.append(head);
    if (row.right) text.append(el('span', 'glist-r', row.right));
    for (const node of [cursor, mark]) node.setAttribute('aria-hidden', 'true');
    button.append(cursor, mark, text);
    button.addEventListener('click', () => { void openRow(module, key); });
    return button;
  }

  // A row without a key: what the glasses show in its place ('Loading more…' with its dot, 'Email unavailable').
  function listNote(row: GlassesRow) {
    const note = el('p', 'muted glist-note');
    if (row.busy) note.append(el('span', 'dot ok'));
    note.append(el('span', '', row.title));
    return note;
  }

  // A tap opens the row on the glasses; the status line says so, or why not.
  async function openRow(module: ListModule, key: string) {
    const status = byId(LIST_CARDS[module].status);
    status.textContent = tr('readerOpening');
    try {
      await deps.openGlassesRow(module, key);
      if (status.textContent === tr('readerOpening')) status.textContent = '';
    } catch (e) { status.textContent = (e as Error).message; }
  }

  // ---- Home > AI Chat > Recent chats ----
  async function loadAiChats() {
    const request = ++aiChatsRequest;
    try {
      const list = await deps.aiChats();
      if (request === aiChatsRequest) { aiChats = Array.isArray(list) ? list : []; aiChatsError = ''; }
    } catch (e) {
      if (request === aiChatsRequest) { aiChats = []; aiChatsError = aiError((e as Error).message); }
    } finally {
      if (request === aiChatsRequest) {
        renderAiChats();
        clearTimeout(aiChatsPoll);
        // A hidden card waits (no read) and reads when it shows again; a newer load replaces this one.
        const poll = () => { aiChatsPoll = setTimeout(() => {
          if (request !== aiChatsRequest) return;
          if (byId('ai-recent-card').hidden) poll(); else void loadAiChats();
        }, 3000); };
        if (aiChats?.some(chat => chat.working === true)) poll();
      }
    }
  }
  function bindRowHold(row: HTMLElement, onHold: () => void) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let start: { id: number; x: number; y: number } | undefined;
    let suppressClick = false;
    const clear = () => {
      if (timer !== undefined) { clearTimeout(timer); timer = undefined; }
      start = undefined;
    };
    row.addEventListener('pointerdown', ev => {
      if (!ev.isPrimary || ev.button !== 0 || ev.pointerType === 'mouse') return;
      clear();
      suppressClick = false;
      start = { id: ev.pointerId, x: ev.clientX, y: ev.clientY };
      timer = setTimeout(() => {
        timer = undefined;
        start = undefined;
        suppressClick = true;
        onHold();
      }, 500);
    });
    row.addEventListener('pointermove', ev => {
      if (!start || ev.pointerId !== start.id) return;
      if (Math.max(Math.abs(ev.clientX - start.x), Math.abs(ev.clientY - start.y)) >= 8) clear();
    });
    row.addEventListener('pointerup', clear);
    row.addEventListener('pointercancel', clear);
    row.addEventListener('lostpointercapture', clear);
    row.addEventListener('click', ev => {
      if (!suppressClick) return;
      suppressClick = false;
      if (ev.detail === 0) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
    }, true);
    row.addEventListener('contextmenu', ev => {
      ev.preventDefault();
      clear();
      onHold();
    });
  }

  function renderAiChats() {
    const list = byId('ai-recent-list');
    if (aiChats === null) { list.classList.remove('has-marks'); list.replaceChildren(el('p', 'muted', tr('refreshing'))); return; }
    const visible = aiChats.filter(chat => !deletions.hides('ai', chat.id));
    if (!visible.length) { list.classList.remove('has-marks'); list.replaceChildren(el('p', 'muted', aiChatsError || tr('aiNoChats'))); return; }
    const shown = visible.slice(0, 8);
    const hasMarks = shown.some(chat => Boolean(aiMarker(chat)) || chat.working === true);
    list.classList.toggle('has-marks', hasMarks);
    list.replaceChildren(...shown.map(chat => {
      const title = chat.title || tr('aiChatUntitled');
      const item = el('div', 'ai-chat');
      // The glasses' marks (2026-12-02, ai-chat.ts aiMarker): '/' a reply not yet opened, '-' read, a dot while a
      // reply is being made; none from an older bridge. A screen reader hears the state as a word.
      const marker = aiMarker(chat);
      const working = chat.working === true;
      const hasMark = Boolean(marker) || working;
      const row = el('button', `row pick-row${marker === '/' ? ' unread' : ''}${hasMarks && !hasMark ? ' no-mark' : ''}`);
      row.type = 'button';
      const mark = el('span', 'glist-m', working ? '' : marker);
      if (working) mark.append(el('span', 'dot ok'));
      mark.setAttribute('aria-hidden', 'true');
      const switchable = isPhoneAi(chat.id) ? deps.phoneAiAvailable() : deps.aiChatEngineOffered();
      const engine = switchable ? aiEngineModelLabel(chat) : aiEngineName(chat.engine);
      const shownEngine = isPhoneAi(chat.id)
        ? [tr('aiPhoneTag'), switchable && (chat.modelLabel || chat.model)].filter(Boolean).join(' · ')
        : engine;
      row.setAttribute('aria-label', [title, engine, working ? tr('aiThinking') : marker === '/' ? tr('listUnread') : '']
        .filter(Boolean).join(' · '));
      row.append(...(hasMark ? [mark] : []), el('span', 'row-l', title));
      row.addEventListener('click', () => { void deps.openAiChat(chat.id); });
      item.append(row);
      const hasSheet = switchable || Boolean(chat.hasFiles);
      if (hasSheet) {
        item.classList.add('ai-chat-switchable');
        const change = el('button', 'ai-chat-engine');
        change.type = 'button';
        change.append(el('span', 'ai-chat-engine-text', shownEngine), chevron());
        change.setAttribute('aria-label', switchable ? tr('aiEngineMenu', engine) : tr('aiWorkspaceDetailsFor', title));
        change.disabled = working && !chat.hasFiles;
        const openSheet = () => {
          if (switchable) void pickChatEngine(chat);
          else if (chat.hasFiles) void showAiChatFiles(chat.id);
        };
        change.addEventListener('click', openSheet);
        item.append(change);
        bindRowHold(row, openSheet);
      } else {
        row.append(el('span', 'row-v', shownEngine), chevron());
      }
      return swipeRow(item, 'ai', chat.id, title, () => deps.deleteAiChat(chat.id));
    }));
  }

  async function showAiChatFiles(id: string) {
    const connection = aiConnection;
    const sheet = el('dialog', 'folder-sheet');
    const heading = el('h4', '', tr('aiWorkspaceDetails'));
    sheet.setAttribute('aria-label', heading.textContent!);
    const status = el('p', 'note', tr('refreshing'));
    status.setAttribute('role', 'status');
    const files = el('dl');
    const close = el('button', 'sec', tr('done'));
    close.type = 'button';
    close.addEventListener('click', () => sheet.close());
    sheet.append(heading, status, files, close);
    sheet.addEventListener('close', () => sheet.remove());
    document.body.append(sheet);
    sheet.showModal();
    try {
      const chat = await deps.aiDetail(id);
      if (!sheet.open) return;
      if (connection !== aiConnection) { sheet.close(); return; }
      if (!chat.files) { status.textContent = tr('aiWorkspaceNoPaths'); return; }
      status.textContent = '';
      const add = (key: Key, value: string) => {
        const text = el('dd', 'note', value);
        text.style.overflowWrap = 'anywhere';
        text.style.userSelect = 'text';
        files.append(el('dt', '', tr(key)), text);
      };
      add('aiWorkspaceRecord', chat.files.record);
      if (chat.files.folder !== undefined) {
        add('aiWorkspaceFolder', chat.files.folder ?? tr('aiWorkspaceMissing'));
        // Each workspace engine's own session (2026-12-15): Claude's transcript folder once a Claude turn ran, Codex's
        // session file once a Codex turn ran; a chat that never used one engine does not list it.
        if (chat.engine === 'claude-workspace' || chat.files.transcript) {
          add('aiWorkspaceTranscript', chat.files.transcript ?? tr('aiWorkspaceNoTranscript'));
        }
        if (chat.files.codexTranscript !== undefined) {
          add('aiCodexWorkspaceTranscript', chat.files.codexTranscript ?? tr('aiCodexWorkspaceNoTranscript'));
        }
        add('aiWorkspaceFiles', chat.files.recent?.join('\n') || tr('aiWorkspaceNoFiles'));
        (files.lastElementChild as HTMLElement).style.whiteSpace = 'pre-line';
        if (chat.files.scratch) add('aiWorkspaceScratch', chat.files.scratch);
        if (chat.files.moved?.length) {
          add('aiWorkspaceMoved', chat.files.moved.join('\n'));
          (files.lastElementChild as HTMLElement).style.whiteSpace = 'pre-line';
        }
      }
    } catch (error) { status.textContent = aiError((error as Error).message); }
  }

  async function pickChatEngine(chat: AiSummary) {
    const connection = aiConnection;
    const sheet = el('dialog', 'folder-sheet');
    const title = el('h4', '', tr('aiEngineMenu', aiEngineModelLabel(chat)));
    sheet.setAttribute('aria-label', title.textContent!);
    const status = el('p', 'note', tr('refreshing'));
    status.setAttribute('role', 'status');
    const buttons = el('div', 'btns');
    const save = el('button', '', tr('done'));
    const cancel = el('button', 'sec', tr('cancel'));
    save.hidden = true;
    cancel.addEventListener('click', () => sheet.close());
    buttons.append(save, cancel);
    const chatTitle = chat.title || tr('aiChatUntitled');
    let filesRow: HTMLButtonElement | undefined;
    const ensureFilesRow = () => {
      if (filesRow) return;
      filesRow = el('button', 'row pick-row ai-chat-files-row');
      filesRow.type = 'button';
      filesRow.setAttribute('aria-label', tr('aiWorkspaceDetailsFor', chatTitle));
      filesRow.append(el('span', 'row-l', tr('aiWorkspaceDetails')), chevron());
      filesRow.addEventListener('click', () => {
        sheet.close();
        void showAiChatFiles(chat.id);
      });
      sheet.insertBefore(filesRow, buttons);
    };
    sheet.append(title, status, buttons);
    if (chat.hasFiles) ensureFilesRow();
    sheet.addEventListener('close', () => sheet.remove());
    document.body.append(sheet);
    sheet.showModal();
    try {
      const [{ engines }, current] = await Promise.all([deps.aiEngineChoices(chat.id), deps.aiDetail(chat.id)]);
      if (!sheet.open) return;
      if (connection !== aiConnection) { sheet.close(); return; }
      title.textContent = tr('aiEngineMenu', aiEngineModelLabel(current));
      sheet.setAttribute('aria-label', title.textContent);
      if (current.files) ensureFilesRow();
      if (current.working) {
        if (filesRow) { status.textContent = aiError('already thinking'); return; }
        throw new Error('already thinking');
      }
      const rows = aiEngineRows(engines).filter(engine => aiModels(engine).length);
      if (!rows.length) { status.textContent = tr('aiNoEngines'); return; }
      const select = (label: Key) => {
        const control = el('select');
        control.setAttribute('aria-label', tr(label));
        return control;
      };
      const option = (id: string, text: string) => {
        const item = el('option', '', text);
        item.value = id;
        return item;
      };
      const pickRow = (labelKey: Key, control: HTMLSelectElement) => {
        const wrap = el('label', 'row pick-row');
        wrap.append(el('span', 'row-l', tr(labelKey)), Object.assign(el('span', 'row-v'), { ariaHidden: 'true' }), chevron(), control);
        return wrap;
      };
      const engine = select('aiEngine');
      const model = select('aiModel');
      const effort = select('aiEffort');
      const engineRow = pickRow('aiEngine', engine);
      const modelRow = pickRow('aiModel', model);
      const effortRow = pickRow('aiEffort', effort);
      engine.replaceChildren(...rows.map(row => option(row.id, aiEngineName(row.id))));
      engine.value = rows.some(row => row.id === current.engine) ? current.engine : rows[0].id;
      const fillModels = () => {
        const row = rows.find(row => row.id === engine.value)!;
        const models = aiModels(row);
        const currentModel = aiModelId(row, current.model);
        model.replaceChildren(...models.map(id => option(id, aiModelName(row, id))));
        model.value = row.id === current.engine && models.includes(currentModel) ? currentModel : models[0];
        fillEfforts();
      };
      const fillEfforts = () => {
        const row = rows.find(row => row.id === engine.value)!;
        const levels = aiEfforts(row, model.value);
        effortRow.hidden = !levels.length;
        effort.hidden = !levels.length;
        effort.replaceChildren(...(levels.length ? [option('', aiEffortName()), ...levels.map(level => option(level, aiEffortName(level)))] : []));
        effort.value = row.id === current.engine && aiModelId(row, current.model) === model.value ? current.effort ?? ''
          : aiModelId(row, row.model) === model.value ? row.effort ?? '' : '';
        syncPickRows(sheet);
      };
      fillModels();
      engine.addEventListener('change', fillModels);
      model.addEventListener('change', fillEfforts);
      effort.addEventListener('change', () => syncPickRows(sheet));
      sheet.insertBefore(engineRow, status);
      sheet.insertBefore(modelRow, status);
      sheet.insertBefore(effortRow, status);
      status.textContent = '';
      save.hidden = false;
      save.addEventListener('click', async () => {
        if (connection !== aiConnection) { sheet.close(); return; }
        if (save.disabled) return;
        save.disabled = engine.disabled = model.disabled = effort.disabled = true;
        try {
          const row = rows.find(row => row.id === engine.value)!;
          const isCurrent = row.id === current.engine && aiModelId(row, current.model) === model.value;
          const modelId = effort.value ? model.value : isCurrent && !current.effort ? current.model
            : aiModelId(row, row.model) === model.value ? row.model : model.value;
          await deps.changeAiChatEngine(chat.id, { engine: row.id, model: modelId, effort: effort.value || null });
          if (sheet.open) sheet.close();
        } catch (error) { status.textContent = aiError((error as Error).message); }
        finally { save.disabled = engine.disabled = model.disabled = effort.disabled = false; }
      });
    } catch (error) { status.textContent = aiError((error as Error).message); }
  }

  function renderUndo() {
    const item = deletions.item();
    byId('swipe-undo').hidden = !item;
    byId('swipe-undo-label').textContent = item ? item.phoneCopy ? tr('offlineUnkept') : tr('swipeDeleted', item.title) : '';
    byId('swipe-undo-button').textContent = tr('swipeUndo');
  }

  function swipeRow(face: HTMLElement, list: DeleteList, id: string, title: string, send: () => Promise<void>, phoneCopy = false) {
    const row = el('div', 'swipe-delete');
    const reveal = el('div', 'swipe-reveal');
    if (phoneCopy) reveal.textContent = tr('offlineUnkeep');
    else reveal.innerHTML = TRASH_SVG; // static markup
    reveal.setAttribute('aria-hidden', 'true');
    face.classList.add('swipe-face');
    row.append(reveal, face);
    bindSwipeDelete(row, face, () => {
      const connection = aiConnection;
      const status = byId(list === 'reader' ? 'docs-status' : 'ai-recent-status');
      status.textContent = '';
      if (list === 'reader') {
        if (confirming?.id === id) confirming = null;
        if (sharing?.id === id) sharing = null;
      }
      deletions.start({ list, id, title, phoneCopy, send: async () => {
        try {
          await send();
          if (connection !== aiConnection) return;
          if (list === 'reader' && docs) docs = docs.filter(item => item.id !== id);
          if (list === 'ai' && aiChats) aiChats = aiChats.filter(chat => chat.id !== id);
          status.textContent = tr(phoneCopy ? 'offlineUnkept' : list === 'reader' ? 'readerDeleted' : 'aiChatDeleted');
        } catch (error) {
          if (connection === aiConnection) status.textContent = list === 'reader' ? (error as Error).message : aiError((error as Error).message);
        } finally {
          if (connection === aiConnection) {
            if (list === 'reader') void loadDocs();
            else void loadAiChats();
          }
        }
      } });
    });
    return row;
  }

  function resetNetworks() {
    networkCatalog = undefined;
    networkError = false;
    networkRequest = undefined;
  }

  function loadNetworks() {
    const request = deps.chatNetworks().then(networks => {
      if (networkRequest === request) networkCatalog = networks;
    }, () => {
      if (networkRequest === request) networkError = true;
    }).finally(() => {
      if (networkRequest === request) { networkRequest = undefined; renderNetworks(); }
    });
    networkRequest = request;
  }

  // Home > Networks and Settings > Messaging networks show the same choices (both screens save them).
  // Home's card also has the sort (2026-12-02), above the networks, while the bridge sorts.
  function renderNetworks() {
    byId('chat-sort-field').hidden = !deps.chatSortOffered();
    const sort = deps.chatSort();
    chatSorts.querySelectorAll<HTMLButtonElement>('button').forEach(button => {
      const on = button.dataset.sort === sort;
      button.classList.toggle('on', on);
      button.setAttribute('aria-pressed', String(on));
    });
    const translateTargets = deps.chatTranslateTargets?.() ?? (['en'] as const);
    const translateCurrent = parseChatTranslate(deps.chatTranslate());
    const chatOnChesly = !!cheslyDeps?.chatUsingChesly() && lastConnection.state !== 'demo';
    for (const [listId, translateId] of [['chat-network-list', 'chat-translation'], ['chat-settings-list', 'chat-settings-translation']] as const) {
      // Hidden when the bridge PC has no local translation model or Messaging uses Chesly.
      const host = byId(translateId);
      host.hidden = chatOnChesly;
      const focused = host.contains(document.activeElement);
      if (!focused && !chatOnChesly) {
        if (deps.chatTranslateAvailable()) {
          const choices: { id: ChatTranslateChoice; label: string }[] = [
            { id: 'off', label: tr('extraDimmingOff') },
            ...translateTargets.map(lang => ({ id: lang, label: LANG_NAMES[lang] })),
          ];
          const selected = choices.some(c => c.id === translateCurrent) ? translateCurrent : 'off';
          const select = el('select');
          select.setAttribute('aria-label', tr('chatTranslateLabel'));
          for (const choice of choices) {
            const opt = el('option', '', choice.label);
            opt.value = choice.id;
            select.append(opt);
          }
          select.value = selected;
          const valueSpan = el('span', 'row-v', choices.find(c => c.id === selected)?.label ?? tr('extraDimmingOff'));
          valueSpan.setAttribute('aria-hidden', 'true');
          select.addEventListener('change', () => {
            const next = parseChatTranslate(select.value);
            select.disabled = true;
            void deps.setChatTranslation(next).then(renderNetworks, () => { select.disabled = false; renderNetworks(); });
          });
          const pick = el('label', 'row pick-row');
          pick.append(el('span', 'row-l', tr('chatTranslateLabel')), valueSpan, chevron(), select);
          host.replaceChildren(pick, el('p', 'note', tr('translateNote')));
        } else {
          host.replaceChildren(el('p', 'muted', tr('chatTranslateUnavailable')));
        }
      }
      const networks = networkCatalog ?? [];
      const rows = networks.map(name => checkbox(name, deps.chatNetworkSelected(name), () => deps.toggleChatNetwork(name, networks).then(renderNetworks)));
      byId(listId).replaceChildren(...(rows.length ? rows :
        [el('p', 'muted', tr(networkError ? 'chatUnavailable' : networkCatalog ? 'chatNoNetworks' : 'refreshing'))]));
    }
  }

  // ---- Reader card ----
  function resetDocs() {
    docsRequest++;
    clearTimeout(docsTimer);
    docs = null;
    docsError = '';
    docsLoading = false;
    confirming = null;
    sharing = null;
  }

  // The newest 32 documents (four bridge pages). While the card is shown it reads them again every
  // 20 s, every 3 s while one converts (2026-11-30: new pages from the bookmark, the folder or the
  // glasses show without a tap); Refresh reads at once.
  async function loadDocs() {
    // Offline (airplane mode, 2026-12-11): the card shows the glasses' list of phone copies; no bridge read, no poll timer.
    if (deps.modules().selected !== 'reader' || readerAway() && !usableNow()) return;
    refreshFolder();
    const request = ++docsRequest;
    clearTimeout(docsTimer);
    docsLoading = true;
    try {
      const items: ReaderItem[] = [];
      for (let page = 0; page < 4; page++) {
        const result = await deps.readerList(page);
        items.push(...result.items);
        if (!result.hasMore) break;
      }
      if (request !== docsRequest) return;
      docs = items;
      docsError = '';
    } catch (e) {
      if (request === docsRequest) docsError = (e as Error).message || tr('readerUnavailable');
    } finally {
      if (request === docsRequest && deps.modules().selected === 'reader') {
        docsTimer = setTimeout(() => { void loadDocs(); }, docs?.some(item => item.status === 'converting' || item.upgrading) ? DOCS_CONVERTING_MS : DOCS_POLL_MS);
      }
      if (request === docsRequest) { docsLoading = false; renderDocs(); }
    }
  }

  function refreshDocs() { if (deps.modules().selected === 'reader') void loadDocs(); }

  // A title tapped: the document opens on the glasses; the status line says so (or why not).
  async function openOnGlasses(item: ReaderItem) {
    const status = byId('docs-status');
    status.textContent = tr('readerOpening');
    try {
      await deps.openOnGlasses(item);
      if (status.textContent === tr('readerOpening')) status.textContent = '';
    } catch (e) { status.textContent = (e as Error).message; }
  }

  // A PDF's engine with where it ran (2026-11-30): 'Marker (local)', 'Text layer (local)', 'Claude
  // (cloud)', 'Codex (cloud)'; a web page's: Readability, an archive copy, your browser.
  const ENGINE_NAME: Partial<Record<ReaderEngine, () => string>> = {
    readability: () => 'Readability', archive: () => tr('readerEngineArchive'), browser: () => tr('readerEngineBrowser'),
  };
  const engineName = (engine: ReaderEngine) => isConvertEngine(engine) ? pdfEngineLabel(engine) : ENGINE_NAME[engine]?.() ?? '';
  // The row's state: converting (with the engine running it), failed (the reason), waiting for a choice.
  function docState(item: ReaderItem) {
    if (item.status === 'converting' || item.upgrading) return pdfProgressText(item.convertingWith ?? item.upgrading, item.processing);
    // 2026-12-05: a link the bridge will ask the PC's Chrome for again when that Chrome next checks in.
    const later = item.status === 'failed' && item.chromeRetry ? ` · ${tr('readerChromeLater')}` : '';
    // A paywalled link that kept the start of its article (2026-12-04): readable, so not 'Failed'.
    if (item.status === 'failed' && item.partial) return tr('readerPartial') + later;
    if (item.status === 'failed') return tr('readerFailed', item.error || tr('readerNotDone')) + later;
    if (item.status === 'waiting') return item.error ? `${tr('readerWaitingChoice')}: ${item.error}` : tr('readerWaitingChoice');
    return '';
  }

  // The card follows the glasses' Reader list (phone-mirror-reader): title = tab and place, a tab control, the glasses' rows.
  function renderDocsHead() {
    const tabs = byId('docs-tabs');
    const range = byId('docs-range');
    const TAB_KEY: Record<ReaderTab, Key> = { saved: 'readerTabSaved', news: 'readerTabNews', metered: 'readerTabMetered', pc: 'readerTabPc' };
    const view = mirror?.newsControls;
    const viewButton = byId('docs-news-view');
    viewButton.hidden = !view;
    viewButton.classList.toggle('on', view?.fields.some(field => view.preferences[field] !== DEFAULT_NEWS_VIEW[field]) ?? false);
    byId('docs-title').textContent = mirror
      ? `${tr(TAB_KEY[mirror.tab])}${mirror.place ? ` · ${mirror.place}` : ''}`
      : tr('readerListTitle');
    // The page range, then the glasses' Location setting ('Location: Phone' while 'Only on phone' is on; unfiltered shows nothing extra).
    range.textContent = mirror ? [mirror.count, mirror.phoneOnly ? tr('readerLocationPhone') : ''].filter(Boolean).join(' · ') : '';
    range.hidden = !range.textContent;
    const offered = mirror && mirror.tabs.length > 1 ? mirror.tabs : [];
    tabs.hidden = !offered.length;
    tabs.replaceChildren(...offered.map(entry => {
      const name = tr(TAB_KEY[entry.tab]);
      const button = el('button', `seg-item${entry.tab === mirror!.tab ? ' on' : ''}`,
        `${name}${entry.allowance ? ` ${entry.allowance}` : ''}${entry.count ? ` ${entry.count}` : ''}${entry.phoneOnly ? ' |P' : ''}`);
      button.type = 'button';
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-selected', String(entry.tab === mirror!.tab));
      button.setAttribute('aria-label', entry.allowance ? `${name} ${entry.allowance}` : name);
      button.addEventListener('click', () => { void selectTab(entry.tab); });
      return button;
    }));
  }

  function openNewsViewSheet() {
    const opened = mirror;
    const view = opened?.newsControls;
    if (!view || document.querySelector('.news-view-sheet')) return;
    const sheet = el('dialog', 'folder-sheet news-view-sheet');
    sheet.setAttribute('aria-label', tr('newsSortFilter'));
    sheet.append(el('h4', '', tr('newsSortFilter')));
    const choices = view.fields.map(field => {
      const label = el('label');
      const select = el('select');
      select.name = field;
      for (const [value, key] of Object.entries(NEWS_VIEW_OPTIONS[field])) {
        const option = el('option', '', tr(key));
        option.value = value;
        select.append(option);
      }
      select.value = view.preferences[field];
      label.append(el('span', '', tr(NEWS_VIEW_FIELDS[field])), select);
      sheet.append(label);
      return [field, select] as const;
    });
    const buttons = el('div', 'btns');
    const done = el('button', '', tr('done'));
    const cancel = el('button', 'sec', tr('cancel'));
    cancel.addEventListener('click', () => sheet.close());
    done.addEventListener('click', async () => {
      sheet.close();
      if (!mirror || mirror.tab !== opened.tab || mirror.place !== opened.place || !mirror.newsControls) return;
      const changes = Object.fromEntries(choices.filter(([field, select]) => select.value !== view.preferences[field])
        .map(([field, select]) => [field, select.value]));
      if (!Object.keys(changes).length) return;
      const feedback = byId('docs-status');
      feedback.textContent = '';
      try { await mirror.newsControls.apply(changes); }
      catch (e) { feedback.textContent = (e as Error).message || tr('readerNotDone'); }
    });
    buttons.append(done, cancel);
    sheet.append(buttons);
    sheet.addEventListener('close', () => sheet.remove());
    document.body.append(sheet);
    sheet.showModal();
  }

  // A tab chosen on the phone moves the glasses' Reader to it; the glasses then publish the new list.
  async function selectTab(tab: ReaderTab) {
    if (mirror?.tab === tab) return;
    const status = byId('docs-status');
    status.textContent = '';
    try { await deps.readerSelectTab?.(tab); }
    catch (e) { status.textContent = (e as Error).message || tr('readerNotDone'); }
  }

  // The phone's form of the Coding dots: a pulsing dot with a spoken name (it is not a marker, so a screen reader needs the word).
  function workingSign() {
    const sign = el('span', 'dot ok doc-work');
    sign.setAttribute('role', 'img');
    sign.setAttribute('aria-label', tr('readerWorking'));
    return sign;
  }

  // A row with no document behind it (a paper, a headline, a folder, a library file): the glasses' marker and columns; a
  // tap does what a click does on the glasses.
  function fitPaperLabel(line: Element) {
    const name = line.querySelector<HTMLElement>('.doc-title-name');
    const label = line.querySelector<HTMLElement>('.doc-paper-access');
    if (!name || !label || !line.getBoundingClientRect().width) return;
    const full = label.dataset.full ?? '';
    label.textContent = full;
    // Let flex reserve the count and access label, then check whether the full name fits.
    if (name.scrollWidth > name.clientWidth) label.textContent = label.dataset.short ?? full;
  }

  function mirrorPlainRow(row: MirrorRow) {
    const box = el('div', row.paperLabels ? 'doc doc-paper' : 'doc');
    const label = row.title || row.right;
    if (!row.pick) { box.append(el('div', 'muted', [row.marker, label, row.title ? row.right : ''].filter(Boolean).join(' '))); return box; }
    const splitTitle = row.titleSuffix || row.paperLabels;
    const title = el('button', `doc-title doc-open${row.marker === '/' ? ' unread' : ''}`, splitTitle ? '' : row.title);
    if (splitTitle) {
      const text = el('span', 'doc-title-with-suffix');
      text.append(el('span', 'doc-title-name', row.title));
      if (row.titleSuffix) text.append(el('span', 'doc-title-suffix', row.titleSuffix));
      if (row.paperLabels) {
        const [full, short] = row.paperLabels;
        const access = el('span', 'doc-paper-access', full);
        access.dataset.full = full;
        access.dataset.short = short;
        text.append(access);
        title.setAttribute('aria-label', `${row.title}${row.titleSuffix ?? ''} ${full}`);
        paperLineObserver?.observe(text);
      }
      title.append(text);
    }
    title.type = 'button';
    title.addEventListener('click', () => {
      const status = byId('docs-status');
      status.textContent = '';
      try { row.pick?.(); } catch (e) { status.textContent = (e as Error).message || tr('readerNotDone'); }
    });
    const head = el('div', 'doc-head');
    if (row.busy) head.append(workingSign());
    head.append(title);
    if (row.paper && !readerAway()) head.append(news.moveControls(row.paper, byId('docs-status'), renderDocs));
    box.append(head);
    const meta = [row.marker, row.paperLabels ? '' : row.right].filter(Boolean).join(' ');
    if (meta) box.append(el('div', 'muted doc-mirror-meta', meta));
    const refetch = row.headline?.refetch;
    if (refetch) {
      const button = el('button', 'sec', tr('readerFetchAgain'));
      button.type = 'button';
      button.disabled = !!row.busy;
      button.addEventListener('click', async () => {
        button.disabled = true;
        const status = byId('docs-status');
        status.textContent = '';
        try { await refetch(); }
        catch (e) { status.textContent = (e as Error).message || tr('readerNotDone'); }
        finally { button.disabled = false; }
      });
      const actions = el('div', 'doc-actions');
      actions.append(button);
      box.append(actions);
    }
    if (row.headline) return swipeRow(box, 'reader', row.headline.id, row.title, row.headline.dismiss);
    return box;
  }

  // The empty Reader on the phone's copy: Paste article where it is offered, else how the PC fills it.
  const awayEmpty = () => deps.pasteOffered?.() ? 'offlineReaderPaste' : 'offlineReaderIntake';
  function renderDocs() {
    renderDocsHead();
    const list = byId('docs-list');
    paperLineObserver?.disconnect();
    const away = readerAway();
    byId('docs-swipe-hint').textContent = tr(away ? 'offlineSwipeHint' : 'swipeHint');
    byId('docs-gestures').hidden = away && !mirror?.rows.some(row => row.item || row.pick);
    if (mirror) {
      const rows = mirror.rows.filter(row => {
        const id = row.headline?.id ?? row.item?.id;
        return !id || !deletions.hides('reader', id);
      });
      if (!rows.length) { list.replaceChildren(el('p', 'muted', tr(away ? awayEmpty() : 'readerEmpty'))); return; }
      list.replaceChildren(...rows.map(row => row.item ? docRow(row.item, row) : mirrorPlainRow(row)));
      if (document.fonts?.status === 'loading' && rows.some(row => row.paperLabels)) {
        void document.fonts.ready.then(() => list.querySelectorAll('.doc-paper .doc-title-with-suffix').forEach(fitPaperLabel));
      }
      return;
    }
    if (!docs) {
      list.replaceChildren(el('p', 'muted', away ? tr(awayEmpty())
        : docsError ? `${tr('readerUnavailable')}: ${docsError}` : tr('refreshing')));
      return;
    }
    const visible = docs.filter(item => !deletions.hides('reader', item.id));
    if (!visible.length) { list.replaceChildren(el('p', 'muted', tr('readerEmpty'))); return; }
    list.replaceChildren(...visible.map(item => docRow(item)));
  }

  // One document row with its state and actions. glasses: the glasses' row, when the card mirrors them (its right column
  // - '[Web|20:04|P]' - joins the details).
  function docRow(item: ReaderItem, glasses?: MirrorRow): HTMLElement {
    {
      const row = el('div', 'doc');
      const phoneCopy = readerAway();
      const wrap = () => swipeRow(row, 'reader', item.id, readerTitle(item),
        () => phoneCopy ? deps.removePhoneCopy(item) : deps.deleteDocument(item), phoneCopy);
      // Never opened: bold, as the glasses mark it '/'. A tap opens it on the glasses (2026-11-30).
      const title = el('button', `doc-title doc-open${item.opened ? '' : ' unread'}`, readerTitle(item));
      title.type = 'button';
      title.addEventListener('click', () => { void openOnGlasses(item); });
      const head = el('div', 'doc-head');
      // The working sign: the glasses' moving dots, for a document converting or being fetched.
      if (glasses ? glasses.busy : item.status === 'converting') head.append(workingSign());
      head.append(title);
      row.append(head);
      const state = docState(item);
      const engine = item.engine && item.status !== 'waiting' ? engineName(item.engine) : '';
      row.append(el('div', 'muted', [readerKindLabel(item.kind), chatTime(item.addedAt), engine, state, glasses?.right].filter(Boolean).join(' · ')));
      // A failed conversion of a document that still has text keeps its reason here too.
      if (item.status === 'ready' && item.error) row.append(el('div', 'muted', tr('readerFailed', item.error)));
      const wait = confirming?.id === item.id ? confirming.action : null;
      // Share (2026-12-01): an icon on the title line; its panel takes the action row's place.
      const shareable = !wait && item.length > 0 && item.status !== 'converting';
      if (shareable) head.append(shareButton(item));
      if (sharing?.id === item.id && shareable) {
        row.append(sharing.node);
        return wrap();
      }
      if (sharing?.id === item.id) sharing = null;
      if (wait) {
        // Claude, Codex and Save to Wayback ask first, in place.
        const note = wait === 'archive' ? tr('readerWaybackNote') : tr(wait === 'claude' ? 'readerSendsClaude' : 'readerSendsCodex');
        const yes = el('button', 'doc-confirm', wait === 'archive' ? tr('readerSaveWaybackConfirm') : actionLabel(wait));
        yes.type = 'button';
        yes.addEventListener('click', () => { void act(item, wait); });
        const no = el('button', '', tr('cancel'));
        no.type = 'button';
        no.addEventListener('click', () => { confirming = null; renderDocs(); });
        const actions = el('div', 'doc-actions');
        actions.append(yes, no);
        row.append(el('p', 'muted', note), actions);
        return wrap();
      }
      // One action row (Eugene, 2026-12-01: "convert these buttons to one row ... you only need the 'convert w'
      // once ... you don't need to write cloud for Claude and codex"): a link's Fetch again / Save to
      // Wayback…, then 'Convert:' and a short pill per engine the bridge offers (local ones say so). One line
      // at 360 px for up to three engines in all nine languages; all four wrap once
      // (tests/phone-style.test.mjs counts the lines). Each pill's accessible name is the full action
      // ('Convert with Claude (cloud)').
      const actions = el('div', 'doc-actions doc-row');
      const waiting = item.status === 'waiting';
      const engines = phoneCopy ? [] : deps.readerChoices(item);
      const pill = (text: string, name: string, run: () => void) => {
        const button = el('button', 'doc-pill', text);
        button.type = 'button';
        button.setAttribute('aria-label', name);
        button.addEventListener('click', run);
        actions.append(button);
      };
      // A waiting PDF converts at once on a tap (the choice it waited for); a converted one asks first for
      // Claude and Codex, as before.
      const ask = (action: Exclude<DocAction, 'delete'>) => () => {
        if (!waiting && asksFirst(action)) { confirming = { id: item.id, action }; renderDocs(); }
        else void act(item, action);
      };
      for (const action of waiting || phoneCopy ? [] : deps.readerLinkActions(item)) pill(actionLabel(action), actionLabel(action), ask(action));
      if (engines.length) actions.append(el('span', 'doc-label', tr('docConvertLabel')));
      for (const engine of engines) pill(engineShort(engine), waiting ? choiceLabel(engine) : actionLabel(engine), ask(engine));
      // Keep on phone (2026-12-07; docs/reader.md 'Reading without the PC'): inline in the same action row.
      let keepNote = '';
      if (deps.copyAvailable?.() && item.status === 'ready' && item.length > 0) {
        const kept = !!deps.copyKept?.(item.id);
        const button = el('button', 'doc-pill', tr(kept ? 'phoneCopyKept' : 'phoneCopyKeep'));
        button.type = 'button';
        button.setAttribute('aria-pressed', String(kept));
        button.addEventListener('click', () => {
          keepNotes.delete(item.id);
          void Promise.resolve(deps.copyKeep?.(item, !kept)).then(result => {
            if (result === 'nospace') keepNotes.set(item.id, tr('offlineNoSpace'));
            else if (result === 'needs-pc' || result === 'off') keepNotes.set(item.id, tr(result === 'off' ? 'offlineNotOnPhone' : 'offlineNeedsPc'));
          }, e => { keepNotes.set(item.id, (e as Error).message || tr('readerNotDone')); }).then(() => renderDocs());
        });
        actions.append(button);
        keepNote = keepNotes.get(item.id) || '';
      }
      if (actions.children.length) row.append(actions);
      if (keepNote) row.append(el('div', 'muted', keepNote));
      return wrap();
    }
  }
  // Why a Keep on phone tap did not keep the document (cleared on the next tap).
  const keepNotes = new Map<string, string>();

  function shareButton(item: ReaderItem) {
    const button = el('button', 'icon-btn doc-share');
    button.type = 'button';
    button.innerHTML = SHARE_SVG; // static markup
    button.setAttribute('aria-label', tr('shareDoc'));
    button.title = tr('shareDoc');
    button.setAttribute('aria-expanded', String(sharing?.id === item.id));
    button.addEventListener('click', () => {
      if (sharing?.id === item.id) { sharing = null; renderDocs(); return; }
      openSharePanel(item.id);
    });
    return button;
  }

  // A document's share panel (2026-12-01): the footer switch (remembered on the phone) with the line it adds,
  // Share… (the share sheet, else a copy; 'Copy text' where the WebView has no share sheet), Save on the PC,
  // Close; then the status, the text to copy by hand when copying fails, and a saved file's path. The text
  // is read when the panel opens, so the Share tap opens the sheet at once (the WebView lets a page share
  // only right after a tap).
  function openSharePanel(id: string, fetch = true) {
    const item = docs?.find(row => row.id === id);
    if (!item) return;
    confirming = null;
    const node = el('div', 'share-panel');
    const doc = fetch ? deps.readerDocument(id) : Promise.reject(new Error('reopen'));
    doc.catch(() => {}); // read again on Share or Save
    sharing = { id, node, doc, busy: false };
    const state = sharing;
    const status = el('p', 'note', '');
    status.setAttribute('role', 'status');
    const extra = el('div');
    const label = el('label', 'check');
    const box = el('input');
    box.type = 'checkbox';
    box.setAttribute('role', 'switch');
    box.checked = footerOn();
    label.append(box, el('span', '', tr('shareFooterLabel')));
    const line = el('p', 'note', tr('shareFooter', SITE_URL));
    line.hidden = !box.checked;
    box.addEventListener('change', () => {
      line.hidden = !box.checked;
      void deps.setPhonePref(SHARE_FOOTER_KEY, box.checked ? 'on' : 'off');
    });
    const can = support();
    const buttons = el('div', 'btns');
    const share = el('button', '', tr(can.text || can.files ? 'shareButton' : 'shareCopyButton'));
    share.type = 'button';
    const save = el('button', 'sec', tr('shareSavePc'));
    save.type = 'button';
    save.hidden = !deps.exportOffered();
    // Send to a chat (2026-12-02): the chat picker and its review in place of the panel's extra part.
    const toChat = el('button', 'sec', tr('shareToChatHead'));
    toChat.type = 'button';
    toChat.hidden = !deps.chatShareOffered();
    const close = el('button', 'sec', tr('shareClose'));
    close.type = 'button';
    buttons.append(share, toChat, save, close);
    const text = async () => {
      let read: { title: string; text: string; url?: string };
      try { read = await state.doc; }
      catch { state.doc = deps.readerDocument(id); read = await state.doc; }
      return { title: read.title || readerTitle(item), text: shareDocumentText({ ...read, title: read.title || readerTitle(item) }, box.checked) };
    };
    share.addEventListener('click', async () => {
      if (state.busy) return;
      state.busy = true;
      status.textContent = tr('sharePreparing');
      try {
        const payload = await text();
        const result = await shareDocument(navigator, document, payload);
        noteShare('document', result);
        extra.replaceChildren();
        if (result === 'box') {
          // Copying failed: the text, selectable, to copy by hand.
          const area = el('textarea', 'share-box');
          area.readOnly = true;
          area.rows = 6;
          area.value = payload.text;
          area.setAttribute('aria-label', tr('shareCopyByHand'));
          extra.append(area);
          area.focus?.();
          area.select?.();
        }
        status.textContent = tr(result === 'sheet' ? 'shareShared' : result === 'cancelled' ? 'shareCancelled' : result === 'box' ? 'shareCopyByHand' : 'shareCopied');
      } catch (e) { status.textContent = tr('shareFailed', (e as Error).message); }
      finally { state.busy = false; }
    });
    save.addEventListener('click', async () => {
      if (state.busy) return;
      state.busy = true;
      status.textContent = tr('shareSaving');
      try {
        const payload = await text();
        const saved = await deps.exportText(payload.title, payload.text);
        noteShare('document', 'pc');
        status.textContent = tr('shareSaved');
        extra.replaceChildren(pathRow(saved.path, status));
      } catch (e) {
        noteShare('document', 'pc-failed');
        status.textContent = saveFailure(e);
      } finally { state.busy = false; }
    });
    toChat.addEventListener('click', () => {
      if (state.busy) return;
      status.textContent = '';
      // The message as reviewed: the footer switch's state when the chat is picked; the bridge attaches the
      // document's file itself (shareSource says which), so nothing but the text leaves the phone. A web
      // article's text (2026-12-02) fits the picked chat's cap or goes as its .txt (chatShareMessage, the
      // same as on the glasses); the review shows the whole message and the send carries that review.
      extra.replaceChildren(sendToChatView({
        chats: page => deps.recentChats(page),
        what: async chat => {
          const source = await deps.shareSource(id);
          const composed = chatShareMessage({ ...source, title: source.title || readerTitle(item) }, chat, box.checked);
          return { message: composed.text, file: composed.file, attach: composed.attach };
        },
        send: (chat, sendId, reviewed) => deps.sendDocToChat(chat, id, reviewed.message, sendId, reviewed.attach === true),
        done: result => noteShare('document', result),
        close: () => extra.replaceChildren(),
      }));
    });
    close.addEventListener('click', () => { if (sharing === state) sharing = null; renderDocs(); });
    node.append(label, line, buttons, status, extra);
    renderDocs();
  }

  // The status line while the bridge works on it, and after it accepted.
  const workingText = (action: Exclude<DocAction, 'delete'>) => action === 'refetch' ? tr('readerFetching')
    : action === 'archive' ? tr('readerSavingWayback') : tr('readerConverting');
  async function act(item: ReaderItem, action: Exclude<DocAction, 'delete'>) {
    if (docsBusy) return;
    docsBusy = true;
    confirming = null;
    const status = byId('docs-status');
    status.textContent = workingText(action);
    try {
      if (action === 'refetch' || action === 'archive') await deps.linkDocument(item, action);
      else await deps.convertDocument(item, action);
      status.textContent = action === 'refetch' || action === 'archive' ? workingText(action) : '';
    } catch (e) { status.textContent = (e as Error).message; }
    finally { docsBusy = false; void loadDocs(); }
  }

  async function refreshLabels(retries = 2) {
    if (deps.modules().selected !== 'email') return;
    const request = ++mailRequest;
    mailLoading = true;
    try {
      const groups = await deps.mailLabels();
      if (request === mailRequest) {
        mailGroups = groups;
        mailError = false;
        const active = groups.find(({ account }) => groups.length === 1 || account.id === deps.mailAccount());
        if (retries && active?.labels.some(label => label.unreadPending)) setTimeout(() => {
          if (request === mailRequest) void refreshLabels(retries - 1);
        }, 2000);
      }
    } catch {
      if (request === mailRequest) { mailGroups = []; mailError = true; }
    } finally {
      if (request === mailRequest) { mailLoading = false; renderMail(); }
    }
  }

  function checkbox(label: string, checked: boolean, onChange: () => Promise<void>, count?: number | string) {
    const wrap = el('label', 'check');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = checked;
    box.addEventListener('change', () => { void onChange(); });
    wrap.append(box, el('span', '', label));
    if (count !== undefined && count !== '') wrap.append(el('span', 'check-n', String(count)));
    return wrap;
  }

  function switchRow(label: string, checked: boolean, onChange: () => Promise<unknown>) {
    const wrap = el('label', 'check');
    const box = el('input');
    box.type = 'checkbox';
    box.setAttribute('role', 'switch');
    box.checked = checked;
    box.addEventListener('change', () => { void onChange(); });
    wrap.append(box, el('span', '', label));
    return wrap;
  }

  function choice(name: string, label: string, checked: boolean, onChange: () => Promise<void>, tag = '') {
    const wrap = el('label', 'check');
    const input = el('input');
    input.type = 'radio';
    input.name = name;
    input.checked = checked;
    input.addEventListener('change', () => { if (input.checked) void onChange(); });
    wrap.append(input, el('span', '', label));
    if (tag) wrap.append(el('span', 'tag', tag));
    return wrap;
  }

  function renderMail() {
    const list = byId('mail-label-list');
    const query = byId<HTMLInputElement>('mail-label-search').value.trim();
    const chosen = deps.selectedMailLabels();
    const currentAccount = deps.mailAccount();
    // One mailbox at a time: a choice per address (two or more mailboxes), and the labels of the
    // chosen one below. The glasses toggle the same choice from the row under row 0.
    const groups = mailGroups ?? [];
    const email = mailUsable() && deps.modules().selected === 'email';
    byId('mailbox-card').hidden = !email || !groups.length;
    byId('mail-account-list').replaceChildren(...groups.map(({ account }) =>
      choice('mail-account', accountName(account), account.id === currentAccount || groups.length === 1,
        async () => { await deps.selectMailAccount(account.id); renderMailAccounts(); }, providerTag(account))));
    byId<HTMLInputElement>('mail-label-search').placeholder = tr('labelsPlaceholder');
    const rows = groups.filter(({ account }) => groups.length < 2 || account.id === currentAccount).flatMap(({ account, labels }) => {
      const visible = labels.filter(label => matchesMailLabel(mailLabelName(label), query));
      if (query && !visible.length) return [];
      return [...(!account.ok ? [el('p', 'muted', tr('mailUnavailable'))] : []),
        ...visible.map(label => {
          const key = `${account.id}:${label.id}`;
          return checkbox(mailLabelName(label), chosen.has(key), async () => { await deps.toggleMailLabel(key); }, mailLabelUnread(label));
        })];
    });
    list.replaceChildren(...(rows.length ? rows : [el('p', 'muted', mailError ? tr('mailUnavailable') : mailGroups ? tr('mailNoMatches') : tr('refreshing'))]));
  }

  function renderFilters() {
    if (!loaded) return;
    const f = deps.filters();
    const hermes = f.provider === 'hermes';
    origins.querySelectorAll<HTMLButtonElement>('button').forEach(button => {
      const on = button.dataset.origin === f.origin;
      button.classList.toggle('on', on);
      button.setAttribute('aria-pressed', String(on));
    });
    // Sort (2026-12-02), while the bridge sends Orca's times; the note says what Agent activity does.
    const sorting = deps.codingSortOffered();
    const sort = deps.codingSort();
    byId('coding-sort-field').hidden = !sorting;
    byId('coding-sort-note').hidden = !sorting || sort !== 'activity';
    codingSorts.querySelectorAll<HTMLButtonElement>('button').forEach(button => {
      const on = button.dataset.sort === sort;
      button.classList.toggle('on', on);
      button.setAttribute('aria-pressed', String(on));
    });
    // Use the glasses' agent order. Counts reflect the current Sessions setting.
    // Every option is a choice: no divider or disabled placeholder (Eugene, 2026-12-01: "sometimes
    // there are selection bubbles where there is no option"; Android's picker in the Even WebView
    // draws a radio button for every <option>, the old '──────────' divider included).
    const select = byId<HTMLSelectElement>('agent-filter');
    const shown = originThreads(threads, f.origin);
    const count = (id: string) => shown.filter(t => matchesAgent(t, id)).length;
    select.replaceChildren(...filterAgents(threads, f.provider, f.origin).map(id => {
      const label = agentFilterName(id, deps.agentName);
      const option = el('option', '', `${label} (${count(id)})`);
      option.value = id;
      option.selected = id === f.provider;
      return option;
    }));
    const scopes = workspaceScopes(f.provider);
    byId('ws-label').textContent = hermes ? tr('workspaceHermesLabel') : tr('workspaceLabel');
    byId('ws-summary').textContent = workspaceSummary(f, f.provider, names);
    byId('ws-toggle').setAttribute('aria-expanded', String(workspacesOpen));
    syncPickRows();
    const list = byId('ws-list');
    list.hidden = !workspacesOpen;
    if (!workspacesOpen) return;
    // Sessions per workspace under the Sessions setting, as the lab shows them on the right.
    const inWorkspace = (id: string, scope: WorkspaceScope) => shown.filter(t => t.workspaceId === id && (t.agent === 'hermes') === (scope === 'hermes')).length;
    const save = async (scopes: WorkspaceScope[], value: Set<string> | null) => { await deps.setWorkspaces(scopes, value); renderFilters(); };
    const sections = workspaceSections(threads, catalog, f.provider, f, names, f.origin);
    list.replaceChildren(
      checkbox(tr('allWorkspaces'), scopes.every(scope => f[scope] === null), () => save(scopes, null)),
      ...sections.flatMap(({ title, rows, scope }) => [
        ...(title ? [el('div', 'section', title)] : []),
        ...rows.map(([id, name]) => checkbox(name, !!f[scope]?.has(id),
          () => save([scope], toggleWorkspace(deps.filters()[scope], id)), inWorkspace(id, scope))),
      ]),
    );
  }

  function renderUsage() {
    if (!loaded) return;
    const mode = deps.resetMode();
    byId("reset-mode").querySelectorAll<HTMLButtonElement>("button").forEach(button => button.classList.toggle('on', button.dataset.mode === mode));
    const body = byId('usage-body');
    if (!usage) { body.replaceChildren(el('p', 'muted', usageError || tr('usageUnavailable'))); return; }
    const blocks = usageProviders(usage).map(([name, v]) => {
      const block = el('div', 'provider');
      block.append(el('div', 'provider-name', deps.agentName(v.provider || name)));
      if (v.status !== 'ok') { block.append(el('p', 'muted', tr('usageStatusUnavailable'))); return block; }
      for (const section of usageSections(v, 'phone')) {
        const { rows } = section;
        const heading = usageSectionLabel(section);
        if (heading) block.append(el('div', 'provider-group', heading));
        if (!rows.length) block.append(el('p', 'muted', tr('usageNone')));
        for (const { label, limit } of rows) {
          const percent = Math.max(0, Math.min(100, Math.round((limit.remainingPercent ?? limit.usedPercent) * 10) / 10));
          const line = el('div', 'limit');
          line.append(el('span', 'pct', `${percent}%`), el('span', 'meter-l', label));
          const reset = formatReset(limit, mode);
          if (reset) line.append(el('span', 'meter-r', reset));
          const bar = el('div', 'bar');
          const fill = el('div', 'fill');
          fill.style.width = `${percent}%`;
          bar.append(fill);
          block.append(line, bar);
        }
      }
      return block;
    });
    body.replaceChildren(...(blocks.length ? blocks : [el('p', 'muted', tr('usageNone'))]));
  }

  // Absolute (time remaining) changes every minute; nothing else needs a timer.
  setInterval(() => { if (deps.resetMode() === 'absolute') renderUsage(); }, 60000);
  // Home > Reader refreshes the folder beside the library; the Settings card can be open on its own.
  setInterval(() => {
    if (!byId('page-settings').hidden && deps.modules().selected !== 'reader') refreshFolder();
  }, DOCS_POLL_MS);

  return { connection, setBridgeUpdate, load, render, retranslate, refreshLabels, refreshDocs, renderLists, showSettings, showSettingsWithPreview,
    // The glasses drew a Reader list (main.ts publishReaderMirror): the Documents card follows it.
    setReaderMirror: (next: ReaderMirror | null) => { mirror = next; if (deps.modules().selected === 'reader') renderDocs(); }, showModulePage, revealSetting, revealCard, page: () => page,
    swipeDeleteHides: deletions.hides, commitSwipeDelete: deletions.commit,
    refreshAiChats: () => { aiChats = null; aiChatsError = ''; render(); },
    refreshAiSettings: () => { aiSettings = undefined; if (deps.aiSupported() || deps.phoneAiSettings()) void loadAiSettings(); else renderAiDefault(); },
    // The phone copy changed (a sync, a keep, a clear): the Settings part and the document list draw again.
    refreshOffline: () => { offlineCopy.render(!byId('page-settings').hidden); renderDocs(); },
    // Chesly source or key changed: clear cached accounts/networks and redraw.
    refreshChesly: () => {
      mailAccounts = null; mailAccountsError = ''; mailGroups = null; mailError = false;
      resetNetworks();
      render();
    },
    // The glasses' Markets list read new quotes: the phone's card shows the same ones.
    marketsQuotes: (result: MarketWatchlist) => markets.showQuotes(result), reloadMarkets: () => markets.reload(),
    // The glasses opened a security: the card opens the same one under its row.
    marketsSecurity: (symbol: string, request: Promise<MarketSecurity>) => markets.showSecurity(symbol, request) };
}
