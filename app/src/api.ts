// 接続コードで解決した中継サーバ(bridge/server.mjs)の API クライアント。
import { demoCall } from './demo';
import { dictionaryFor, newsErrorText, type Lang } from './i18n';
import { createRelayTransport, type RelayPairing } from './relay-transport';
import type { ChatSort } from './sort';
import type { WidgetKeyAnswer } from './widget-key';
import type { DailySeriesView, MarketDetail, MarketQuotes, MarketsChange, MarketsProviderInfo, MarketsSettings, MarketsSource } from './markets';
import { parseCompanyAnswer } from './markets-company';
import { parseIntradayAnswer } from './markets-intraday';
import type { WakeAction, WakePacket } from './wake-word';
import { marketSearchTerm } from './markets-lookup';
import type { PhoneCopyAnswer, PhoneCopyUpload } from './offline-sync';
import type { IntentRequest } from './voice-intent';
import type { CompanyShareOptions, CompanyShareRequest } from './company-share';
let token = '';
let base = '';

let lang: Lang = 'en';
let demo = false;

export function setApiLang(l: Lang) {
  lang = l;
}

// デモモードでは通信せず、アプリ内の架空データを返す
export function setDemo(on: boolean) {
  demo = on;
}

let resolveBase: (() => Promise<string | null>) | null = null;
let relay: ReturnType<typeof createRelayTransport> | null = null;
let disconnected: AbortController | undefined;

export function setConnection(c: ({ base: string } &
  ({ token: string; resolve?: () => Promise<string | null> } | { relay: RelayPairing })) | null) {
  if (!c) {
    disconnected?.abort();
    disconnected = undefined;
  } else if (!disconnected && typeof AbortController !== 'undefined') disconnected = new AbortController();
  base = c?.base.replace(/\/+$/, '') ?? '';
  token = c && 'token' in c ? c.token : '';
  resolveBase = c && 'token' in c ? c.resolve ?? null : null;
  relay = c && 'relay' in c ? createRelayTransport(base, c.relay, disconnected?.signal) : null;
}

export const currentBase = () => base;

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown, timeoutMs = method === 'GET' ? 8000 : 0, keepalive = false, requestLang = lang, cancel?: AbortSignal): Promise<T> {
  if (demo) return demoCall(lang, method, path, body) as T;
  if (!base) throw new Error('Bridge is not connected');
  const binary = body instanceof Uint8Array;
  const urlPath = `${path}${path.includes('?') ? '&' : '?'}lang=${requestLang}`;
  const contentType = binary ? 'application/octet-stream' : 'application/json';
  const relayRequest = relay;
  const connectionSignal = disconnected?.signal;
  const req = () => {
    connectionSignal?.throwIfAborted();
    if (relayRequest) return relayRequest(method, urlPath,
      binary ? body : body ? new TextEncoder().encode(JSON.stringify(body)) : undefined, contentType, timeoutMs, keepalive);
    const timeout = timeoutMs && typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined;
    const signals = [cancel, timeout, connectionSignal].filter((signal): signal is AbortSignal => !!signal);
    return fetch(`${base}${urlPath}`, {
      method,
      keepalive,
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': contentType,
      },
      body: binary ? (body as BodyInit) : body ? JSON.stringify(body) : undefined,
      // A read stalled by the phone radio must not pin the glasses poll until the screen is on.
      signal: signals.length > 1 && typeof AbortSignal.any === 'function' ? AbortSignal.any(signals) : signals[0],
    });
  };
  let res: Response;
  try {
    res = await req();
  } catch (e) {
    cancel?.throwIfAborted();
    if (path.startsWith('/api/wake-intent') && e instanceof Error && e.name === 'TimeoutError') throw e;
    // A disconnected POST may already have delivered input. Never replay it.
    if (method === 'POST') throw new Error('Delivery uncertain. Reopen the thread before sending again.');
    connectionSignal?.throwIfAborted();
    // つながらない = トンネルの URL が変わった可能性。連絡板で最新を引き直して1回だけやり直す
    const next = resolveBase && (await resolveBase().catch(() => null));
    connectionSignal?.throwIfAborted();
    if (!next || next === base) throw e;
    base = next;
    res = await req();
  }
  const data = await res.json();
  cancel?.throwIfAborted();
  connectionSignal?.throwIfAborted();
  if (!res.ok) {
    const error = new Error(data.code === 'claude-panel-open' ? dictionaryFor(requestLang).closeClaudePanel : data.error || res.statusText);
    if (path.startsWith('/api/wake-intent')) Object.assign(error, { reason: 'http', status: res.status });
    if (typeof data.folderIssue === 'string') Object.assign(error, { folderIssue: data.folderIssue });
    if (path === '/api/markets/share' && Number.isInteger(data.shareProgress?.sent) && Number.isInteger(data.shareProgress?.total)) {
      Object.assign(error, { shareProgress: data.shareProgress });
    }
    throw error;
  }
  return data as T;
}

// workspaceName: the repo ('orca-glass'); worktreeName: the child worktree the session runs in
// ('phone-lists'), absent in a repo's main checkout or from an older bridge; workspaceLabel: the
// workspace picker's name ('orca-glass / phone-lists').
// needsYouAt / finishedAt (2026-12-02, Agent activity; bridge/activity.mjs agentAttention): on an Orca row whose
// agent waits for you (blocked or waiting) or finished a turn at most 30 min ago, the PC-clock time that began.
export type Thread = { handle: string; title: string; agent: string; state: 'idle' | 'busy' | 'unknown'; workspaceId?: string; workspaceName?: string; worktreeName?: string; workspaceLabel?: string; lastOutputAt?: number; unread?: boolean; activityAt?: number; hermesGroup?: 'bot' | 'session' | 'job'; readOnly?: boolean; model?: string; needsYouAt?: number; finishedAt?: number; source?: 'ide'; panelReplyBlocked?: boolean };
export type BoardCard = {
  id: string; selector: string; project: string; name: string; branch: string; status: string;
  pinned: boolean; unread: boolean; lastActivityAt: number | null; agentState: 'none' | 'idle' | 'working' | 'waiting';
  linkedPR: number | null;
};
export type BoardLane = { id: string | null; label: string; movable: boolean; cards: BoardCard[] };
export type CodingBoard = { lanes: BoardLane[] };
// AI Chat, under the same authenticated private routes as Reader, Email and Messaging.
// A POST to messages accepts one question. Poll detail for the answer or a localized error code.
export type AiEngineId = 'local' | 'claude' | 'claude-workspace' | 'codex' | 'codex-workspace' | 'cursor' | 'openrouter' | 'openrouter-phone' | 'antigravity' | 'gemini';
export type AiKeySource = 'phone' | 'file' | null;
export type AiGeminiPrice = { input: number; output: number; paidOnly?: boolean; long?: { above: number; input: number; output: number } };
export type AiGeminiPricing = { source: string; asOf: string; models: Record<string, AiGeminiPrice>;
  grounding: { perThousand: number; monthlyAllowance: number } };
export type AiEngine = { id: AiEngineId; model: string; models: string[]; available: boolean; web?: boolean; webEnabled?: boolean;
  modelNames?: Record<string, string>;
  effort?: string; efforts?: Record<string, string[]>; groups?: { id: string; label: string; variants: Record<string, string> }[];
  unavailableModels?: string[]; regionBlocked?: string[]; missingModel?: string; pricing?: AiGeminiPricing;
  // Claude and Codex (2026-12-18): the new-chat tool switches as saved (code may be on with files off: a turn runs it
  // off), and whether the working folder exists (a Files turn needs it).
  tools?: AiTools; folderReady?: boolean };
// The tool switches of Claude and Codex (2026-12-18, docs/ai-chat.md 'Tool switches'): Files (read and write in the
// working folder; off = the old locked-down engine), Run code and skills (needs Files), Web search.
export type AiTools = { files: boolean; code: boolean; web: boolean };
export type AiCatalogModel = { id: string; name: string; input?: number; output?: number; efforts?: string[] };
export type AiCatalog = { recommended: string[]; models: AiCatalogModel[] };
// kind 'page' (2026-12-18, capabilities.aiPage): Ask AI from a module list, the HUD home or a Markets company page; id
// 'messaging' | 'email' | 'reader' | 'coding' | 'hud' | 'markets:<symbol>'. The page's text goes with the new chat.
export type AiItem = { kind: 'reader' | 'chat'; id: string } | { kind: 'email'; account: string; id: string } | { kind: 'page'; id: string };
// working / unread / repliedAt (2026-12-02, bridges after beta 1.0.156): a reply is being made; a turn finished (an answer or a
// failure) after the chat was last opened on the glasses; when that turn finished (PC clock). Older bridges send none.
// calendar (2026-12-02, docs/calendar.md): the chat's Calendar switch is on (its questions carry the user's calendar).
export type AiEngineChoice = { engine: AiEngineId; model: string; effort?: string | null; modelLabel?: string };
export type AiSummary = AiEngineChoice & { id: string; item: AiItem | null; title: string; updatedAt: number;
  working?: boolean; unread?: boolean; repliedAt?: number; calendar?: true; hasFiles?: boolean;
  // mail (2026-12-15, docs/ai-chat.md 'Mail and messages'): the chat's Mail and messages switch is on.
  mail?: true;
  // tools (2026-12-18): Claude and Codex chats, the switches the next turn uses; toolsOwn: the chat has its own (else
  // it follows Settings).
  tools?: AiTools; toolsOwn?: true };
// An event the AI proposed (bridge/calendar.mjs): checked by the bridge, added only by POST .../event after the
// user's click (glasses) or Add (phone). start/end: wall times in timeZone ('2026-12-03T15:00'), or the first and
// last day ('2026-12-10', inclusive) when allDay; startAt/endAt: the same as instants (ms) for display in the
// phone's zone (an all-day event's endAt is the start of the day after).
export type AiEventStatus = 'proposed' | 'added' | 'cancelled';
export type AiEvent = { id: string; account: string; accountShort: string; calendar: string; calendarName: string; title: string;
  allDay: boolean; start: string; end: string; timeZone: string; startAt: number; endAt: number; location?: string; notes?: string;
  status: AiEventStatus; addedAt?: number };
// GET /api/ai/calendar (Settings > Calendars on the phone): each Google account of the bridge with its state.
// state 'not connected' / 'sign in again' / 'api off' come with the command to run on the PC.
export type AiCalendarEntry = { id: string; name: string; timeZone: string | null; role: 'owner' | 'writer' | 'reader' | 'freeBusyReader';
  primary: boolean; writable: boolean; shown: boolean };
export type AiCalendarAccount = { id: string; short: string; address: string; state: 'connected' | 'not connected' | 'sign in again' | 'api off' | 'unavailable';
  canAdd: boolean; calendars: AiCalendarEntry[]; command?: string };
export type AiCalendarStatus = { accounts: AiCalendarAccount[]; default: { account: string; calendar: string } | null; newChats: boolean;
  timeZone: string; windowDays: { past: number; ahead: number } };
export type AiCalendarContext = { text: string; rules: string; zone: string; at: number; count: number };
export type AiCalendarUpdate = { shown?: Record<string, Record<string, boolean>>; default?: { account: string; calendar: string } | null; newChats?: boolean };
export type AiQuota = {
  tier?: 'free' | 'paid';
  scope?: 'webSearch' | 'requestsDay' | 'requestsMinute' | 'tokensDay' | 'tokensMinute' | 'spending';
  model?: string; limit?: number; webSearch?: boolean; retryAfter?: number;
};
// history[].calendar: that question carried the calendar; event / eventError: the answer proposed an event (or one
// the bridge refused, with its reason). pendingCalendar: the question being answered carries it.
// calendarAvailable: a calendar is connected (bridges with capabilities.aiCalendar).
export type AiDetail = AiSummary & { history: (Partial<AiEngineChoice> & { role: 'user' | 'assistant'; content: string; notice?: 'web quota fallback' | 'calendar away';
  webFallbackReason?: 'out of credits'; calendar?: true; mail?: true; event?: AiEvent; eventError?: string;
  documentMode?: 'relevant' | 'map-reduce'; autoModel?: true })[];
  engineChanges?: (AiEngineChoice & { after: number })[];
  working: boolean; elapsedSeconds: number | null; pending?: string; pendingCalendar?: true; pendingMail?: true; error?: string; errorDetail?: string; errorModel?: string; quota?: AiQuota;
  size?: { sourceTokens: number; sourceCharacters?: number; unit: 'tokens' | 'characters'; limit: number;
    maxCalls?: number; alternative?: { engine: AiEngineId; model: string } };
  progress?: { done: number; total: number };
  // python / command / skill (2026-12-15): Claude (workspace) with Run code and skills on.
  toolStatus?: { kind: 'read' | 'web' | 'connector' | 'python' | 'command' } | { kind: 'write'; file: string } | { kind: 'skill'; name: string };
  // scratch, moved (2026-12-15): the turn's scratch folder and the code files the bridge moved out of a synced folder.
  files?: { record: string; folder?: string | null; transcript?: string | null; codexTranscript?: string | null; recent?: string[]; scratch?: string; moved?: string[] };
  calendarAvailable?: boolean;
  // mailAvailable (2026-12-15, bridges with capabilities.aiMail): the bridge has mail or Beeper for the switch.
  mailAvailable?: boolean; draftSaved?: boolean };
export type AiSettings = { engines: AiEngine[]; keySources: Record<'openrouter' | 'gemini' | 'local', AiKeySource>;
  ollamaWebNeedsCredits?: boolean; claudeWorkspace?: { folder: string | null; connectors: boolean; code?: boolean; libreOffice?: string | null };
  // mail (2026-12-15): present when the bridge can search mail or Beeper; newChats = Mail and messages on in new chats.
  mail?: { available: boolean; newChats: boolean } };
export type AiSettingsUpdate = { models?: Partial<Record<AiEngineId, string>>; efforts?: Partial<Record<AiEngineId, string | null>>;
  webSearch?: Partial<Record<AiEngineId, boolean>>;
  claudeWorkspace?: { folder?: string | null; connectors?: boolean; code?: boolean }; mailNewChats?: boolean;
  // tools (2026-12-18): Files and Run code new-chat defaults of Claude and Codex (web stays in webSearch).
  tools?: Partial<Record<'claude-workspace' | 'codex-workspace', Partial<Pick<AiTools, 'files' | 'code'>>>>;
  openRouterKey?: string | null; geminiKey?: string | null; ollamaKey?: string | null };
export const isAiHandle = (handle: string) => handle.startsWith('ai:');
const aiPath = (id: string) => '/api/ai/chats/' + encodeURIComponent(id);
// kind 'ask' = Claude Code's question dialog (AskUserQuestion; bridge/choices.mjs parseAskDialog): the bridge answers
// with arrow keys and Enter, never a digit. highlighted = the option under the PC's cursor; freeText = the
// 'Type something' row (a click opens the reply flow, POST /api/choice with the reviewed text); value 'submit' =
// the multiSelect Submit/Next row. Bridges before 1.0.268 send no kind.
export type ChoiceOption = { value: string; label: string; description?: string; freeText?: boolean; checked?: boolean; submit?: boolean };
export type ChoiceMenu = { id: string; question: string; options: ChoiceOption[]; kind?: 'ask' | 'text'; highlighted?: string | null;
  multiSelect?: boolean; header?: string; tabs?: string; review?: boolean };
export type Provider = { id: string; models: string[]; ok: boolean; note: string };
export type Workspace = { id: string; name: string; lastActivityAt?: number; hermes?: 'bot' | 'session' | 'job' };
export type Activity = 'working' | 'waiting' | 'attention' | 'unknown';
export type UsageLimit = { usedPercent: number; remainingPercent?: number; resetDescription: string; resetsAt?: number | null; computerResetDescription?: string };
type Limit = UsageLimit | null;
type UsageWindows = { session?: Limit; weekly?: Limit; monthly?: Limit };
export type ProviderUsage = UsageWindows & {
  provider?: string;
  status: string;
  error?: string | null;
  fable?: Limit;
  groups?: Partial<Record<'gemini' | 'claudeGpt' | 'argon' | 'cursorModels' | 'otherModels', UsageWindows>>;
};
export type Usage = Record<string, ProviderUsage>;
// address: the mailbox address (bridges before 1.0.62 send only the short letter).
// provider (2026-12-01): 'gmail' or 'imap'; 'chesly' (2026-12-15) for phone-side Chesly email.
export type MailAccount = { id: string; short: string; address?: string; ok: boolean; error?: string; provider?: 'gmail' | 'imap' | 'chesly' };
export type MailLabel = { id: string; name: string; unread: number; unreadExact?: boolean; unreadPending?: boolean };
// hasPdf (2026-11-30): the thread has a PDF attachment (Gmail's filename:pdf list; IMAP body structures).
export type MailThread = { account: string; id: string; from: string; subject: string; date: number; unread: boolean; count: number; starred?: boolean; hasPdf?: boolean };
// Keyboard actions on a thread (2026-11-27); 'unarchive'/'untrash' undo 'archive'/'trash'.
export type MailAction = 'archive' | 'unarchive' | 'trash' | 'untrash' | 'unread' | 'read' | 'star' | 'unstar';
export type MailSend = { account: string; mode: 'new' | 'reply' | 'replyAll' | 'forward'; threadId?: string;
  to: string; cc: string; subject: string; body: string; sendId: string };
// loading: the bridge's cold-start wait ran out and the page is incomplete (bridges before 1.0.65 omit it).
// total: the threads the list can page through (the filter's threads in the bridge's mail.windowDays
// window); totalExact false while the bridge is still loading its id lists, when total is a lower
// bound. Bridges before 2026-11-30 send neither (row 0 then shows the range alone).
// stale (2026-12-04): a complete page served from a kept id list while the bridge reloads it; the app reads it
// once more (like loading, without the moving-dot row). Bridges before it omit the field.
export type MailPage = { items: MailThread[]; hasMore: boolean; unread: number; size?: number; loading?: boolean; stale?: boolean; total?: number; totalExact?: boolean; ignored?: string[] };
export type MailConversation = { subject: string; messages: { id: string; from: string; to: string; cc: string; date: number; text: string;
  images?: { part?: string; remote?: number; name: string }[];
  // PDF attachments (2026-11-30): '[PDF: name]' in the reader; part opens it in the Reader (api.mail.pdf).
  pdfs?: { part: string; name: string }[] }[] };
// A picture for the glasses (2026-11-27): 576x288, two 4-bit panel levels a byte, base64; mean
// brightness 0..1 (the app shows a mostly white picture in negative by default).
// style: 'graphic' (charts, screenshots) or 'photo', from the bridge's Original Picture test.
// AI Labels answers add the chart's labels and the picture's background and ink levels (0..15).
export type ChartLabelAnswer = { text: string; role: string; align: 'left' | 'center' | 'right'; x: number; y: number };
export type GlassImage = { width: number; height: number; data: string; mean: number; view?: string; regions?: number; region?: number; negative?: boolean;
  style?: string; labels?: ChartLabelAnswer[]; background?: number; ink?: number };
// The viewer asks for a view (fit, labels, zoom, read) and, in zoom, a section; read answers with text.
// negative: 'on'/'off', or left out for automatic (the bridge decides; 1.0.84).
export type PictureEngine = Extract<AiEngineId, 'local' | 'claude' | 'codex' | 'gemini' | 'openrouter'>;
// null means the CLI picks its default. An omitted model is unknown or does not apply.
export type ProcessingModel = { model?: string | null; modelLabel?: string };
export type PdfProcessing = ProcessingModel & { engine: ReaderConvertEngine; gpu?: boolean };
// expectedModel compares the last known ID, with '' for the default or '*' to request the target first.
export type ImageRequest = { view?: 'fit' | 'labels' | 'zoom' | 'read'; region?: number; negative?: 'on' | 'off';
  expectedEngine?: PictureEngine; expectedModel?: string };
// labelCount: printed lines the AI found in the picture, once its AI Labels reading is done (bridges
// from 2026-11-28; absent before the reading or on older bridges).
// engineChanged carries the current bridge choice and asks the viewer to retry before any read runs.
export type ImageAnswer = GlassImage & ProcessingModel & { text?: string; labelCount?: number; engine?: PictureEngine; engineChanged?: true };
const viewQuery = (request: ImageRequest) => ({ ...(request.view && { view: request.view }), ...(request.region !== undefined && { region: String(request.region) }),
  ...(request.negative && { negative: request.negative }), ...(request.expectedEngine && { expectedEngine: request.expectedEngine }),
  ...(request.expectedModel !== undefined && { expectedModel: request.expectedModel }) });
// Optional Chat features the bridge PC can serve; a bridge before 1.0.72 omits this (both offered).
export type ChatFeatures = { transcribe: boolean; translate: boolean };
// network: the chat app (WhatsApp, Signal, ...); bridges before 1.0.86 do not send it.
// unreadCount: Beeper's count of unread messages, an integer >= 0 (bridges from 2026-11-29; older
// ones send none, and the row shows no '{N}').
// hasPdf (2026-11-30): the chat's last message, or the messages the bridge last read for it, hold a PDF.
// shareLimit (2026-12-02, bridges after beta 1.0.154): how long a shared text may be in this chat, in UTF-8
// bytes: text alone, and caption = the text that goes with a file (app/src/chat-article.mjs shareLimits).
export type ChatShareLimit = { text: number; caption: number };
// selfName (2026-12-02, bridges after beta 1.0.156): the owner's own chat (WhatsApp's 'Message yourself'), titled by
// Beeper with the owner's phone number: the owner's name, shown with ' (You)' (chat.ts chatSelfTitle).
export type ChatItem = { id: string; title: string; date: number; unread: boolean; last?: string; readOnly?: boolean; network?: string; unreadCount?: number; hasPdf?: boolean; shareLimit?: ChatShareLimit;
  selfName?: string };
// Bridges from beta 1.0.113 until their next restart also send timeZone (the PC's zone); the app
// ignores it: the time labels use the phone's zone (Eugene, 2026-11-29).
// total: the chats matching the network filter; totalExact false while the bridge is still reading
// Beeper's chat list (total is then the count read so far). Bridges before 2026-11-30 send neither.
export type ChatPage = { items: ChatItem[]; hasMore: boolean; unread: number; size?: number; total?: number; totalExact?: boolean };
export type ChatMessage = {
  id?: string;
  from: string;
  own: boolean;
  date: number;
  text: string;
  media?: 'Voice' | 'Audio' | 'Photo' | 'Video' | 'Sticker' | 'File' | 'Location';
  voice?: { id?: string; duration?: number; transcript?: string; language?: string };
  image?: boolean;
  // PDF attachments (2026-11-30): '[PDF: name]'; the n-th opens in the Reader (api.chat.pdf).
  pdfs?: { name: string }[];
};
export type ChatConversation = { messages: ChatMessage[] };
// textLines (1.0.89): the English for each line of the message text, null where none is needed.
export type ChatTranslation = { id: string; text?: string | null; textLines?: (string | null)[] | null; voice?: string | null };

// ---- Reader (2026-11-30): documents on the PC, the bridge contract shared with the reader-bridge
// worker (do not change it without the coordinator). Articles from a pasted link, pasted text, and
// files dropped in the PC's Reader folder (PDF, text, Markdown).
export type ReaderKind = 'article' | 'pdf' | 'text' | 'markdown' | 'epub';
// How the text was made: readability/archive for web articles, text = a PDF's text layer, marker,
// claude, codex = a PDF converted by that engine, plain = a text or Markdown file as it is; browser
// (2026-11-30) = a page sent from the phone's Chrome with the 'Send to HUD Desk' bookmark.
export type ReaderEngine = 'readability' | 'archive' | 'browser' | 'text' | 'marker' | 'claude' | 'codex' | 'plain';
// The engines a PDF can be converted with again (POST /api/reader/convert).
export type ReaderConvertEngine = 'text' | 'marker' | 'claude' | 'codex';
// position: the character offset into the document text where the reader was; length: characters.
// error: a short English reason when status is 'failed' (or why the last conversion failed).
// source chat, mail, upload (2026-11-30): a PDF from a Chat or Email attachment, a file from the phone.
// status waiting (2026-11-30, the 'Ask each time' setting): a PDF not converted until the user picks an
// engine (POST /api/reader/convert). convertingWith: while a PDF converts, the engine running it.
// source library (2026-12-05): a file in a library folder, opened from Browse (bridge/reader-library.mjs).
export type ReaderItem = { id: string; title: string; kind: ReaderKind; source: 'link' | 'text' | 'folder' | 'chat' | 'mail' | 'upload' | 'library'; addedAt: number;
  status: 'ready' | 'converting' | 'failed' | 'waiting'; engine: ReaderEngine | null; opened: boolean; position: number; length: number; error?: string;
  convertingWith?: ReaderConvertEngine; processing?: PdfProcessing;
  // versions (2026-11-30): documents sharing this one's source, itself included, when more than one (a
  // conversion of a PDF that has text adds a version; Delete takes one; a folder file goes to the Recycle
  // Bin only with the last).
  versions?: number;
  // partial (2026-12-04): a failed link that kept the start of its article (a paywall teaser, error 'paywalled,
  // no archive copy'); the list says 'Paywall' instead of 'Failed'. Bridges before then do not send it.
  partial?: boolean;
  // chromeRetry (2026-12-05): a link from a site on the 'Fetch through the PC's Chrome' list, saved as a preview or a
  // failure while no Chrome profile was there; the bridge asks that Chrome again when it next checks in (within 24 h).
  chromeRetry?: boolean;
  // Library documents (2026-12-05): openedAt, when it was last opened or read (the Recent view's order); upgrading, the
  // better engine converting it in the background while its text layer can be read; downloading, while it converts,
  // the sync client an online-only file is downloading from ('' when not known).
  openedAt?: number; upgrading?: ReaderConvertEngine; downloading?: string };
// Eight items a page, newest added first; unread = documents never opened.
export type ReaderList = { ok?: boolean; items: ReaderItem[]; hasMore: boolean; size?: number; total: number; unread: number };
// url (2026-12-01): a web article's address (bridges before then do not send it).
export type ReaderStructure = {
  pages: number[];
  contents: { title: string; level: number; offset: number }[];
  contentsSource?: 'outline' | 'printed' | 'headings';
  links: { title?: string; offset: number; target: number }[];
};
export type ReaderBookmark = { id: string; offset: number; label: string };
export type ReaderMatch = { offset: number; snippet: string; page?: number; section?: string };
export type ReaderDocument = { ok?: boolean; id: string; title: string; text: string; engine: ReaderEngine | null; position: number; kind: ReaderKind;
  url?: string; structure?: ReaderStructure; redditImages?: number; redditThread?: boolean };
// Save on the PC (2026-12-01; capabilities.readerExport): the export folder and where the choice came from.
export type ReaderExportFolder = { path: string; source: 'phone' | 'config' | 'default'; exists: boolean };
export type ReaderExportSettings = { ok?: boolean; folder: ReaderExportFolder };
export type ReaderExported = { ok: boolean; path: string; name: string; folder: string };
// Send to a chat (2026-12-02): a document's link (web articles), else the file that goes with its message.
// body and textFile (bridges after beta 1.0.154): a web article's text as a chat shows it, and the .txt
// that goes instead when the message would be too long for the chat. Older bridges send neither: the
// message is then the title and the link, as in 1.0.154.
export type ReaderShareFile = { name: string; type: string; size: number };
export type ReaderShareSource = { ok?: boolean; id: string; title: string; url?: string; body?: string; textFile?: ReaderShareFile; file?: ReaderShareFile };
// marker: a configured Marker that runs; claude/codex: the CLI the bridge found on the PC.
export type ReaderEngines = { text: boolean; marker: boolean; claude: boolean; codex: boolean };
// A file added to the Reader (2026-11-30): its document, new or (existing: true) the one it already was.
export type ReaderFileAdded = { ok: boolean; id: string; status: ReaderItem['status']; title: string; existing?: boolean };
// A pasted link, or pasted text with an optional title.
export type ReaderAdd = { url: string } | { text: string; title?: string };
// The 'PDF conversion' setting (2026-11-30), kept on the bridge: how a NEW PDF is converted. local =
// Marker, else the text layer; text = the text layer only; ask = the PDF waits for the user's choice;
// claude / codex = sent to Anthropic / OpenAI through the PC's CLI login (only offered when the bridge
// has that CLI). options: what the bridge takes now (capabilities.readerPdfEngines too).
export type ReaderPdfSetting = 'local' | 'text' | 'ask' | 'claude' | 'codex';
// cloudProxy (2026-11-30): the proxy Claude and Codex runs go through ('host:port', never credentials),
// null for direct; invalid when reader.cloudProxy is not an http(s) URL (then they do not run).
export type ReaderCloudProxy = { proxy: string | null; from: 'config' | 'claude-settings' | 'none'; invalid?: boolean };
export type ReaderFolder = { path: string | null; exists: boolean; watching: boolean; fileCount: number;
  source: 'config' | 'phone' | 'default'; suggestions: string[] };
export type ReaderSettings = { ok?: boolean; pdfEngine: ReaderPdfSetting; options: ReaderPdfSetting[]; cloudProxy?: ReaderCloudProxy;
  folder?: ReaderFolder; accepted?: string[]; browserSites?: string[] };
// Library folders (2026-12-05; capabilities.readerLibrary; bridge/reader-library.mjs, docs/reader.md 'Library folders').
// A root: its id, the name the glasses show, its full path on the PC, whether it is there now, and the sync client it
// belongs to ('OneDrive', 'Dropbox', 'Google Drive'). A suggestion: Documents, Desktop or a sync client's folder.
export type LibraryRoot = { id: string; label: string; path: string; available: boolean; client?: string };
export type LibrarySuggestion = { kind: 'documents' | 'desktop' | 'cloud'; path: string; name: string; client?: string; added: boolean };
export type LibraryRoots = { ok?: boolean; roots: LibraryRoot[]; suggestions: LibrarySuggestion[]; max: number };
export type LibraryChange = { add: { path: string; label?: string } } | { remove: string } | { rename: { id: string; label: string } };
// One entry of a folder: a folder, or a supported file (its kind, size, modified time, online: a sync client's online-only
// file, doc: the document it already is).
export type LibraryDoc = Pick<ReaderItem, 'id' | 'status' | 'engine' | 'opened' | 'position' | 'length' | 'openedAt' | 'processing' | 'convertingWith' | 'upgrading'>;
export type LibraryEntry = { name: string; type: 'folder' | 'file'; modifiedAt: number; kind?: ReaderKind; size?: number; online?: boolean; doc?: LibraryDoc };
export type LibrarySort = 'name' | 'modified';
// path: '' at the root, else names joined with '/'; parent: null at the root. truncated: the folder has more entries
// than the bridge lists in one request (2,000).
export type LibraryPage = { ok?: boolean; root: { id: string; label: string }; path: string; name: string; parent: string | null; sort: LibrarySort;
  page: number; size: number; items: LibraryEntry[]; total: number; folders: number; files: number; hasMore: boolean; truncated?: boolean };
export type LibraryOpened = { ok: boolean; id: string; status: ReaderItem['status']; title: string; kind: ReaderKind; existing?: boolean;
  downloading?: string; upgrading?: ReaderConvertEngine };
export type LibraryRecent = { ok?: boolean; items: ReaderItem[]; hasMore: boolean; total: number; size?: number };

// News feeds (2026-12-07; capabilities.readerNews = the number of feeds set; bridge/reader-news.mjs, docs/reader.md
// 'News feeds'). A headline's state: ready (the article is on the PC), fetching, failed, partial (only a teaser from the
// PC's own fetch), subscriber (the PC's Chrome got only a teaser: shown only with 'Only articles I can read' off), new (no
// document yet). id: the Reader document, once there is one. chrome false: the articles' site is not on the Chrome list.
// summary: the feed has no readable article, so the row opens the feed's description (the Preview document).
export type NewsState = 'ready' | 'fetching' | 'failed' | 'partial' | 'subscriber' | 'new' | 'summary' | 'unopened';
// opened: the article's Reader record was opened (older bridges send none: treated as unopened).
export type RedditHeadline = { subreddit: string; score: number | null; comments: number | null; image: boolean; video?: boolean };
export type RedditLabels = { comments: string; image: string; video: string; articleUnavailable: string; postUnavailable: string; moreReplies?: string };
export type NewsHeadline = { key: string; title: string; state: NewsState; publishedAt?: number; id?: string; free?: boolean; opened?: boolean; reddit?: RedditHeadline };
export type RedditSort = 'hot' | 'new' | 'top';
export type NewsKind = 'rss' | 'page' | 'reddit' | 'reddit-private';
// 'ahead': the preload; 'open': nothing is fetched until a headline is opened (metered sites).
export type NewsPreloadMode = 'ahead' | 'open';
// Access type (2026-12-07): subscription | metered (monthly allowance) | free-stories | free.
export type NewsAccess = 'subscription' | 'metered' | 'free-stories' | 'free';
export type NewsMeter = { used: number; total?: number; source: 'site' | 'count'; seenAt?: number; exhausted?: boolean };
export type NewsFeed = { id: string; name: string; url: string; kind?: NewsKind; sort?: RedditSort; preset?: string; onlyReadable: boolean; refreshedAt: number; items: number;
  ready: number; unread?: number; subscriber: number; failed: number; fetching: number; error: string; chrome?: boolean; summary?: boolean; preloadMode?: NewsPreloadMode;
  access?: NewsAccess; allowance?: number; meter?: NewsMeter; teaserPaused?: boolean; site?: string; chromeGranted?: boolean };
export type NewsPreset = { id: string; name: string; site?: string; kind?: NewsKind; paper?: string; paywall?: boolean; mode?: NewsPreloadMode; access?: NewsAccess };
// unread: ready articles not yet opened across feeds (Reader tab row; older bridges omit it).
export type NewsOverview = { ok?: boolean; preload: number; feeds: NewsFeed[]; presets: NewsPreset[]; unread?: number; canAddFreePapers?: boolean; canMoveFeeds?: boolean; canAddReddit?: boolean };
export type NewsList = { ok?: boolean; feed: { id: string; name: string; kind?: NewsKind; access?: NewsAccess; allowance?: number; meter?: NewsMeter; teaserPaused?: boolean };
  items: NewsHeadline[]; hasMore: boolean; total: number; refreshedAt: number; error?: string; viewApplied?: true };
export type NewsChange = { add: { preset: string } | { url: string; name?: string; kind?: 'rss' | 'page' | 'reddit-private' }
  | { kind: 'reddit'; subreddit: string; sort: RedditSort } } | { remove: string } | { preload: number }
  | { move: { id: string; direction: 'up' | 'down' } } | { edit: { id: string; url: string } }
  | { addFreePapers: true } | { retry: string }
  | { onlyReadable: { id: string; value: boolean } } | { preloadMode: { id: string; value: NewsPreloadMode } }
  | { access: { id: string; value: NewsAccess } } | { allowance: { id: string; value: number | null } };

function localizeNewsFeed<T extends { name: string; kind?: NewsKind }>(feed: T): T {
  return feed.kind === 'reddit-private' ? { ...feed, name: dictionaryFor(lang).newsRedditPrivate } : feed;
}

const localizeNewsOverview = (answer: NewsOverview): NewsOverview => ({ ...answer, feeds: answer.feeds.map(localizeNewsFeed) });

// Content search (2026-12-02; bridge/search.mjs): Enter on a list's Ctrl+F query. Each result is the module's
// normal list item plus `snippet`, one line around the match (the results list's status row shows it).
// totalExact false: the search stopped at its cap (100 results), so more may match. searched/of (Coding and
// Reader): how many sessions or documents were read; partial: the time budget ran out before the last one.
export type SearchHit = { snippet?: string };
export type SearchPage<T> = { items: (T & SearchHit)[]; hasMore: boolean; total?: number; totalExact?: boolean; searched?: number; of?: number; partial?: boolean };
const searchQuery = (q: string, page: number, size: number, extra: Record<string, string> = {}) =>
  new URLSearchParams({ q, page: String(page), size: String(size), ...extra });

// Local or cloud AI (2026-12-05; capabilities.localCloudAi, bridge/local-cloud-ai.mjs).
export type LocalCloudPrefer = 'local' | 'cloud' | 'mixed';
export type LocalCloudTask = 'voice' | 'cantonese' | 'pdf' | 'image' | 'ai-chat';
export type LocalCloudAudioModel = {
  id: string; name: string; audio?: number; input?: number; output?: number; default?: boolean;
};
export type LocalCloudChoice = {
  id: string; available: boolean; local?: boolean; cloud?: boolean; why?: string | null;
  leaves?: string; latency?: string | null;
  modelId?: string; defaultModelId?: string; models?: LocalCloudAudioModel[];
  model?: { name: string; bytes: number; installed: boolean; downloadable?: boolean; folder?: string };
};
export type LocalCloudRow = {
  task: LocalCloudTask; value?: string | null; local?: boolean; cloud?: boolean;
  choices?: LocalCloudChoice[]; pointer?: string; note?: string;
};
export type LocalCloudGpu = {
  found: boolean; message?: string; name?: string;
  memoryTotalMiB?: number; memoryUsedMiB?: number; memoryFreeMiB?: number;
  tasks?: string[]; warning?: string | null;
  thresholds?: { voiceGpu: number; marker: number; ollamaVision: number };
};
export type LocalCloudAiSettings = {
  ok: boolean; prefer: LocalCloudPrefer; voice: string; voiceOpenRouterModel?: string; cantonese: string; image: string;
  pdf: string; pdfOptions?: string[]; rows: LocalCloudRow[]; gpu: LocalCloudGpu; fallback?: string;
};

export const api = {
  // A page the glasses rejected: one line of sizes, no text (bridge logs '[app] page rejected ...'). Older bridges answer 404.
  diagPage: (line: string) => call<{ ok: boolean }>('POST', '/api/diag/page', { line }, 5000),
  // search: the modules this bridge searches (capabilities.search); an older bridge omits it.
  capabilities: () => call<{ voice: boolean; wakeWord?: boolean; wakeFollowUp?: boolean; wakeWait?: boolean; wakeIntent?: boolean; wakeJev?: boolean; hudAgenda?: boolean; hudCodingMessages?: boolean; hudChanges?: boolean; bridgeVersion?: string; modules?: string[]; search?: string[]; ai?: AiEngineId[]; aiCalendar?: boolean; aiChatEngine?: boolean; aiPage?: boolean; aiTools?: boolean; chatFeatures?: ChatFeatures; chatTranslateTargets?: string[]; readerEngines?: ReaderEngines; readerArchive?: boolean; readerPage?: boolean; readerDelete?: boolean; readerFiles?: boolean; readerPdfEngines?: ReaderPdfSetting[]; readerCloudProxy?: ReaderCloudProxy; readerExport?: boolean; readerLibrary?: boolean; readerNews?: number; readerPhoneCopy?: boolean; chatShare?: boolean; chatSort?: string[]; codingSort?: string[]; codingBoard?: boolean; slashCommands?: string[]; imageRead?: boolean; imageLabels?: boolean; orca?: boolean; localAgents?: Record<string, { resume: boolean }>; widget?: boolean; localCloudAi?: boolean; markets?: { providers: MarketsProviderInfo[] } }>('GET', '/api/capabilities'),
  // Markets (2026-12-10; capabilities.markets, bridge/markets.mjs, docs/markets.md): the bridge's MarketsSource. A failure's
  // message is the bridge's code ('terminal-offline', 'bad symbol', ...): app/src/markets.ts marketsErrorText names it.
  analysisShare: {
    options: () => call<CompanyShareOptions>('GET', '/api/markets/share', undefined, 30000),
    send: (input: CompanyShareRequest) => call<{ ok: boolean }>('POST', '/api/markets/share', input, 180000),
  },
  markets: {
    settings: () => call<MarketsSettings>('GET', '/api/markets/settings', undefined, 15_000),
    // Settings > Markets 'Cached on your PC' (2026-12-18; bridge/markets-watchlist-cache.mjs). Absent on an older bridge (404).
    cacheStats: () => call<{ ok: boolean; securities: number; bytes: number }>('GET', '/api/markets/cache', undefined, 15_000),
    clearCache: () => call<{ ok: boolean; securities: number; bytes: number }>('POST', '/api/markets/cache/clear', {}, 30_000),
    saveSettings: (change: MarketsChange) => call<MarketsSettings>('POST', '/api/markets/settings', change, 15_000),
    quotes: (provider?: string, options?: { refresh?: boolean }) => {
      const q = new URLSearchParams({ ...(provider ? { provider } : {}), ...(options?.refresh ? { refresh: '1' } : {}) }).toString();
      return call<MarketQuotes>('GET', `/api/markets/quotes${q ? `?${q}` : ''}`, undefined, 20_000);
    },
    detail: (symbol: string, provider?: string, options?: { refresh?: boolean }) =>
      call<MarketDetail>('GET', `/api/markets/detail?${new URLSearchParams({ symbol, ...(provider ? { provider } : {}), ...(options?.refresh ? { refresh: '1' } : {}) })}`, undefined, 25_000),
    lookup: (lookup: import('./markets-lookup').MarketLookup, provider?: string) =>
      call<import('./markets-lookup').MarketMatch[]>('GET', `/api/markets/lookup?${new URLSearchParams({
        q: marketSearchTerm(lookup, 'bloomberg'), ...(provider ? { provider } : {}),
      })}`, undefined, 12_000),
    lookupQuote: async (symbol: string, provider: string) =>
      (await call<MarketQuotes>('GET', `/api/markets/quotes?${new URLSearchParams({ provider, symbols: symbol })}`,
        undefined, 12_000)).items[0],
    // Company support can be unknown until the first open. The caller handles an absent route and the
    // answer is checked field by field (app/src/markets-company.ts parseCompanyView).
    // 40 s: the bridge reads several Bloomberg requests for one view.
    company: async (symbol: string, provider?: string, options?: { refresh?: boolean }) => parseCompanyAnswer(
      await call<unknown>('GET', `/api/markets/company?${new URLSearchParams({ symbol, ...(provider ? { provider } : {}), ...(options?.refresh ? { refresh: '1' } : {}) })}`, undefined, 40_000)),
    intraday: async (symbol: string, provider?: string, options?: { refresh?: boolean }) => parseIntradayAnswer(
      await call<unknown>('GET', `/api/markets/intraday?${new URLSearchParams({ symbol, ...(provider ? { provider } : {}), ...(options?.refresh ? { refresh: '1' } : {}) })}`, undefined, 40_000)),
    async daily(symbol: string, provider?: string) {
      if (!demo || provider !== 'demo') throw new Error('not-supported');
      return call<DailySeriesView>('GET', `/api/markets/daily?${new URLSearchParams({ symbol })}`);
    },
  } satisfies MarketsSource,
  // The HUD home (2026-12-11; capabilities.hudAgenda, bridge/hud.mjs): today's next timed events in the phone's zone,
  // title and times only. A calendar that cannot be read answers no events with a short reason.
  hud: {
    direct: () => !relay,
    changes: (revisions: Partial<Record<'messages' | 'mail' | 'coding', string>>, signal: AbortSignal) =>
      call<{ ok: true; revisions: typeof revisions }>('GET', `/api/hud/changes?${new URLSearchParams(revisions)}`,
        undefined, 65_000, false, lang, signal),
    codingMessages: (live = false) => call<{ ok: true; items: { from: string; workspace?: string; session?: string; text: string }[] } | { ok: false; error: string }>(
      'GET', `/api/hud/coding-messages?labels=1${live ? '&live=1' : ''}`, undefined, 12_000),
    agenda: (zone: string, count = 4) => call<{ ok: boolean; zone: string; events: { title: string; startAt: number; endAt?: number }[]; error?: string }>(
      'GET', `/api/hud/agenda?${new URLSearchParams({ zone, count: String(count) })}`, undefined, 20_000),
  },
  // HUD Desk Personal (2026-12-04; capabilities.widget, app/src/widget-key.ts): the Dashboard Widget's read-only key.
  widgetKey: () => call<WidgetKeyAnswer>('GET', '/api/widget/key'),
  // Local or cloud AI (2026-12-05): phone Settings section; choices persist on the bridge.
  localCloudAi: {
    get: () => call<LocalCloudAiSettings>('GET', '/api/local-cloud-ai', undefined, 15_000),
    set: (body: { prefer?: LocalCloudPrefer; task?: LocalCloudTask; value?: string; voiceOpenRouterModel?: string; download?: string }) =>
      call<LocalCloudAiSettings>('POST', '/api/local-cloud-ai', body, 60_000),
  },
  ai: {
    engines: () => call<{ engines: AiEngine[] }>('GET', '/api/ai/engines'),
    settings: () => call<AiSettings>('GET', '/api/ai/settings'),
    setSettings: (patch: AiSettingsUpdate) => call<AiSettings>('POST', '/api/ai/settings', patch),
    cursorModels: () => call<AiSettings>('POST', '/api/ai/engines/cursor/models', {}, 40_000),
    geminiModels: () => call<AiSettings>('POST', '/api/ai/engines/gemini/models', {}, 40_000),
    openRouterModels: () => call<AiCatalog>('GET', '/api/ai/engines/openrouter/models', undefined, 10_000),
    // unread (2026-12-02): the chats of the whole list with a turn not yet opened (row 0's '[AI Chat {N}]').
    chats: (page = 0, item?: AiItem, size?: number) => call<{ items: AiSummary[]; total: number; hasMore: boolean; size?: number; unread?: number }>('GET',
      '/api/ai/chats?' + new URLSearchParams({ page: String(page), ...(item && { item: JSON.stringify(item) }),
        ...(size === undefined ? {} : { size: String(size) }) })),
    // source: the page text of a 'page' item (2026-12-18). tools: the chat's own switches from the start.
    create: (engine: AiEngineId, item: AiItem | null, title?: string, model?: string, effort?: string | null, source?: string,
      tools?: Partial<AiTools>) =>
      call<AiDetail>('POST', '/api/ai/chats', { engine, item, title, model, effort, ...(item && { calendar: false }),
        ...(item?.kind === 'page' && source !== undefined && { source }), ...(tools && { tools }) }),
    // The chat's own tool switches (2026-12-18, capabilities.aiTools): Claude and Codex chats.
    chatTools: (id: string, tools: Partial<AiTools>) => call<AiDetail>('POST', aiPath(id) + '/tools', tools),
    chatEngine: (id: string, { engine, model, effort }: AiEngineChoice) => call<AiDetail>('POST', aiPath(id) + '/engine', { engine, model, effort }),
    detail: (id: string) => call<AiDetail>('GET', aiPath(id)),
    delete: (id: string) => call<{ ok: true }>('POST', aiPath(id) + '/delete', {}, 0, true),
    // Opened on the glasses (2026-12-02): read up to upTo, the repliedAt the app was shown (none: up to now).
    read: (id: string, upTo?: number) => call<{ ok: true; working: boolean; unread: boolean; listUnread: number }>('POST', aiPath(id) + '/read', upTo === undefined ? {} : { upTo }),
    // Google Calendar (2026-12-02; capabilities.aiCalendar): Settings > Calendars, a chat's Calendar switch, and the
    // event review's Add (once per send ID) and Cancel.
    calendar: () => call<AiCalendarStatus>('GET', '/api/ai/calendar', undefined, 20_000),
    calendarContext: (zone: string) => call<AiCalendarContext>('GET', `/api/ai/calendar/context?${new URLSearchParams({ zone })}`, undefined, 20_000),
    setCalendar: (patch: AiCalendarUpdate) => call<AiCalendarStatus>('POST', '/api/ai/calendar', patch, 20_000),
    chatCalendar: (id: string, on: boolean) => call<AiDetail>('POST', aiPath(id) + '/calendar', { on }),
    // Mail and messages (2026-12-15): the chat's switch; the bridge answers 409 'mail unavailable' without mail or Beeper.
    chatMail: (id: string, on: boolean) => call<AiDetail>('POST', aiPath(id) + '/mail', { on }),
    addEvent: (id: string, event: string, sendId: string) => call<{ ok: true; event: AiEvent }>('POST', aiPath(id) + '/event', { event, action: 'add', sendId }, 30_000),
    cancelEvent: (id: string, event: string) => call<{ ok: true; event: AiEvent }>('POST', aiPath(id) + '/event', { event, action: 'cancel' }),
  },
  reader: {
    list: (page: number, size?: number) => call<ReaderList>('GET', `/api/reader/list?${new URLSearchParams({ page: String(page), ...(size === undefined ? {} : { size: String(size) }) })}`),
    // 409 { error: 'converting' } while the document converts; 404 for an unknown id.
    doc: (id: string) => call<ReaderDocument>('GET', `/api/reader/doc?${new URLSearchParams({ id })}`, undefined, 20000),
    find: (id: string, query: string, page: number, size = 40) =>
      call<{ ok: boolean; items: ReaderMatch[]; hasMore: boolean }>('GET', `/api/reader/find?${new URLSearchParams({ id, q: query, page: String(page), size: String(size) })}`, undefined, 20000),
    bookmarks: (id: string) => call<{ ok: boolean; items: ReaderBookmark[] }>('GET', `/api/reader/bookmarks?${new URLSearchParams({ id })}`),
    changeBookmark: (id: string, change: { action: 'add'; offset: number } | { action: 'delete'; bookmark: string }) =>
      call<{ ok: boolean; items: ReaderBookmark[] }>('POST', '/api/reader/bookmarks', { id, ...change }),
    add: (input: ReaderAdd) => call<{ ok: boolean; id: string }>('POST', '/api/reader/add', input, 30000),
    // A copy saved on the phone with no PC (2026-12-19; capabilities.readerPhoneCopy; offline-sync.ts uploadPhoneCopies).
    phoneCopy: (input: PhoneCopyUpload) => call<PhoneCopyAnswer>('POST', '/api/reader/phone-copy', input, 60000),
    // Also marks the document opened. length (2026-12-05): the length of the text the position was read in; a bridge
    // with readerLibrary moves it in proportion when the document's text was replaced meanwhile (older ones ignore it).
    position: (id: string, position: number, length?: number) =>
      call<{ ok: boolean }>('POST', '/api/reader/position', { id, position, ...(length !== undefined && { length }) }, 15000),
    // Library folders (2026-12-05; capabilities.readerLibrary). suggestions false: the roots only (the glasses).
    library: (suggestions = true) => call<LibraryRoots>('GET', `/api/reader/library${suggestions ? '' : '?suggestions=0'}`, undefined, 20000),
    changeLibrary: (change: LibraryChange) => call<LibraryRoots>('POST', '/api/reader/library', change, 20000),
    browse: (root: string, path: string, page: number, sort: LibrarySort, size?: number) => call<LibraryPage>('GET',
      `/api/reader/browse?${new URLSearchParams({ root, path, page: String(page), sort, ...(size === undefined ? {} : { size: String(size) }) })}`, undefined, 30000),
    // Opens a library file as a document: it answers within a few seconds, 'ready' or still 'converting' (downloading).
    open: (root: string, path: string) => call<LibraryOpened>('POST', '/api/reader/open', { root, path }, 30000),
    // News feeds (2026-12-07; capabilities.readerNews): the feeds with their status, one feed's headlines, a headline's article
    // (fetched now when it has none), the feed's description as a short document, and the settings.
    news: () => call<NewsOverview>('GET', '/api/reader/news', undefined, 20000).then(localizeNewsOverview),
    changeNews: (change: NewsChange) => call<NewsOverview>('POST', '/api/reader/news/settings', change, 20000).then(localizeNewsOverview),
    newsList: (feed: string, page: number, size?: number, view?: import('./news-view').HeadlineView) => call<NewsList>('GET',
      `/api/reader/news/list?${new URLSearchParams({ feed, page: String(page), ...(size === undefined ? {} : { size: String(size) }), ...view })}`, undefined, 20000)
      .then(answer => ({ ...answer, feed: localizeNewsFeed(answer.feed), ...(answer.error && { error: newsErrorText(answer.error, lang) }) })),
    newsOpen: (feed: string, item: string, labels?: RedditLabels) => call<{ ok: boolean; id: string; state: NewsState }>('POST', '/api/reader/news/open', { feed, item, labels }, 30000),
    newsRefetch: (feed: string, item: string, labels?: RedditLabels) => call<{ ok: boolean; id: string; state: NewsState }>('POST', '/api/reader/news/refetch', { feed, item, labels }, 30000),
    newsImage: (id: string, index: number, request: ImageRequest = {}) =>
      call<ImageAnswer>('POST', '/api/reader/news/image', { id, index, ...request }, 200000),
    newsDismiss: (feed: string, item: string) => call<{ ok: boolean }>('POST', '/api/reader/news/dismiss', { feed, item }),
    newsPreview: (feed: string, item: string, label: string) => call<{ ok: boolean; id: string }>('POST', '/api/reader/news/preview', { feed, item, label }, 15000),
    recent: (page: number, size?: number) => call<LibraryRecent>('GET', `/api/reader/recent?${new URLSearchParams({ page: String(page), ...(size === undefined ? {} : { size: String(size) }) })}`),
    // id (2026-11-30): the document converting: a NEW version when the PDF had text (the old one keeps
    // it), the same id when it had none (waiting, failed). Older bridges answer without it.
    convert: (id: string, engine: ReaderConvertEngine) => call<{ ok: boolean; status: 'converting'; id?: string }>('POST', '/api/reader/convert', { id, engine }, 30000),
    // A link document again (2026-11-30; capabilities.readerArchive): refetch = the site, then an existing
    // Wayback snapshot; archive = Save Page Now, which PUBLISHES the link: only after the user confirms.
    refetch: (id: string) => call<{ ok: boolean; status: 'converting' }>('POST', '/api/reader/refetch', { id }, 15000),
    archive: (id: string) => call<{ ok: boolean; status: 'converting' }>('POST', '/api/reader/archive', { id }, 15000),
    // 'Send to HUD Desk' (2026-11-30; capabilities.readerPage): the bookmark's code for the bridge origin
    // this app reaches, with the add-only key; newBookmarklet makes a new key (older bookmarks stop).
    // setup (2026-12-04; capabilities.readerLink): the Android share target's and the extension's setup address.
    bookmarklet: (origin: string) => call<{ ok: boolean; code: string; origin: string; setup?: string }>('GET', `/api/reader/bookmarklet?${new URLSearchParams({ origin })}`),
    newBookmarklet: (origin: string) => call<{ ok: boolean; code: string; origin: string; setup?: string }>('POST', '/api/reader/bookmarklet', { origin }, 15000),
    // Delete (2026-11-30; capabilities.readerDelete): the document leaves the library; a folder file goes
    // to the PC's Recycle Bin first (an error, and the document stays, if it cannot).
    delete: (id: string) => call<{ ok: boolean }>('POST', '/api/reader/delete', { id }, 60000, true),
    // One document's list fields (2026-11-30): the app waits on it while a new PDF converts.
    item: (id: string) => call<{ ok: boolean; item: ReaderItem }>('GET', `/api/reader/item?${new URLSearchParams({ id })}`),
    // Send to a chat (2026-12-02): what the document's message carries: a web article's link, else the
    // file the bridge attaches (name, MIME type, bytes). No bytes travel here.
    share: (id: string) => call<ReaderShareSource>('GET', `/api/reader/share?${new URLSearchParams({ id })}`, undefined, 20000),
    // A file from the phone (2026-11-30): PDF, text or Markdown, up to 50 MB, its bytes as the body.
    upload: (name: string, bytes: Uint8Array) => call<ReaderFileAdded>('POST', `/api/reader/upload?${new URLSearchParams({ name })}`, bytes, 600000),
    // Before Delete (an older bridge): hides the document; never deletes a file in the user's folder.
    remove: (id: string) => call<{ ok: boolean }>('POST', '/api/reader/remove', { id }, 15000, true),
    // The 'PDF conversion' setting (2026-11-30; capabilities.readerPdfEngines). It applies to PDFs added
    // after the change: nothing already in the Reader is converted again.
    settings: () => call<ReaderSettings>('GET', '/api/reader/settings'),
    setSettings: (pdfEngine: ReaderPdfSetting) => call<ReaderSettings>('POST', '/api/reader/settings', { pdfEngine }, 15000),
    setFolder: (folder: string, create: boolean) => call<ReaderSettings>('POST', '/api/reader/settings', { folder, create }, 20000),
    setBrowserSites: (browserSites: string[]) => call<ReaderSettings>('POST', '/api/reader/settings', { browserSites }, 15000),
    addBrowserSite: (addBrowserSite: string) => call<ReaderSettings>('POST', '/api/reader/settings', { addBrowserSite }, 15000),
    // Save on the PC (2026-12-01; capabilities.readerExport): a Reader document's shared text as <name>.md,
    // the glasses picture as <name>.png, in the export folder (never inside the Reader folder).
    exports: () => call<ReaderExportSettings>('GET', '/api/reader/exports'),
    setExportFolder: (folder: string | null, create = false) => call<ReaderExportSettings>('POST', '/api/reader/exports', { folder, create }, 20000),
    exportText: (name: string, text: string) => call<ReaderExported>('POST', '/api/reader/export', { name, text }, 30000),
    exportImage: (name: string, png: Uint8Array) => call<ReaderExported>('POST', `/api/reader/export-image?${new URLSearchParams({ name })}`, png, 30000),
  },
  chat: {
    networks: () => call<string[]>('GET', '/api/chat/networks'),
    // sort (2026-12-02): 'unread' asks a bridge that offers it (capabilities.chatSort) for the unread chats
    // first; 'recent' sends no ?sort=, the request an older bridge has always had.
    list: (networks: string[], page: number, size?: number, sort: ChatSort = 'recent', freshHud = false) => call<ChatPage>('GET', `/api/chat/list?${new URLSearchParams({ networks: networks.join(','), page: String(page), ...(size === undefined ? {} : { size: String(size) }), ...(sort === 'recent' ? {} : { sort }), ...(freshHud && { hud: '1' }) })}`),
    messages: (id: string) => call<ChatConversation>('GET', `/api/chat/messages?${new URLSearchParams({ id })}`),
    transcribe: (chatId: string, messageId: string) =>
      call<{ text: string; language: string }>('POST', '/api/chat/transcribe', { chatId, messageId }, 360000),
    translate: (chatId: string, messageIds: string[], target?: Lang) =>
      call<{ items: ChatTranslation[] }>('POST', '/api/chat/translate', { chatId, messageIds, ...(target !== undefined && { target }) }, 240000),
    send: (chatId: string, text: string) => call<{ ok: boolean }>('POST', '/api/chat/send', { chatId, text }),
    read: (chatId: string) => call<{ ok: boolean }>('POST', '/api/chat/read', { chatId }),
    image: (chatId: string, messageId: string, request: ImageRequest = {}) =>
      call<ImageAnswer>('POST', '/api/chat/image', { chatId, messageId, ...request }, 200000),
    // A PDF attachment to the Reader (2026-11-30; capabilities.readerFiles): file is its place among the
    // message's PDFs. The same attachment again answers with the existing document.
    pdf: (chatId: string, messageId: string, file: number) =>
      call<ReaderFileAdded>('POST', '/api/chat/pdf', { chatId, messageId, file }, 180000),
    // Send to a chat (2026-12-02; capabilities.chatShare): a Reader document's message (text as reviewed;
    // the bridge attaches the document's file itself, api.reader.share says which), and the glasses
    // picture (its PNG bytes, no text). One send per sendId: a repeat returns the first answer.
    // attach (2026-12-02): send the web article's text as its .txt (the review named it).
    share: (chatId: string, readerId: string, text: string, sendId: string, attach = false) =>
      call<{ ok: boolean }>('POST', '/api/chat/share', { chatId, readerId, text, sendId, ...(attach && { attach: true }) }, 180000),
    shareImage: (chatId: string, png: Uint8Array, sendId: string, name: string) =>
      call<{ ok: boolean }>('POST', `/api/chat/share-image?${new URLSearchParams({ chatId, sendId, name })}`, png, 120000),
  },
  mail: {
    accounts: () => call<MailAccount[]>('GET', '/api/mail/accounts'),
    labels: (account: string) => call<MailLabel[]>('GET', `/api/mail/labels?${new URLSearchParams({ account })}`),
    threads: (filter: string[], page: number, size = 8) => call<MailPage>('GET', `/api/mail/threads?${new URLSearchParams({ filter: filter.join(','), page: String(page), size: String(size) })}`),
    thread: (account: string, id: string) => call<MailConversation>('GET', `/api/mail/thread?${new URLSearchParams({ account, id })}`),
    read: (account: string, threadId: string) => call<{ ok: boolean }>('POST', '/api/mail/read', { account, threadId }),
    modify: (account: string, threadId: string, action: MailAction) => call<{ ok: boolean }>('POST', '/api/mail/modify', { account, threadId, action }),
    compose: (account: string, id: string, mode: 'reply' | 'replyAll' | 'forward') =>
      call<{ to: string; cc: string; subject: string }>('GET', `/api/mail/compose?${new URLSearchParams({ account, id, mode })}`),
    // The bridge sends a given sendId at most once, so a retry after a lost answer is safe.
    // ref: an attached part, or the K-th <img> the HTML links to (remote).
    image: (account: string, message: string, ref: { part?: string; remote?: number }, request: ImageRequest = {}) =>
      call<ImageAnswer>('GET', `/api/mail/image?${new URLSearchParams({ account, message,
        ...(ref.remote !== undefined ? { remote: String(ref.remote) } : { part: ref.part ?? '' }), ...viewQuery(request) })}`, undefined, 200000),
    send: (draft: MailSend) => call<{ ok: boolean; id?: string }>('POST', '/api/mail/send', draft, 30000),
    // A PDF attachment to the Reader (2026-11-30; capabilities.readerFiles).
    pdf: (account: string, messageId: string, partId: string) =>
      call<ReaderFileAdded>('POST', '/api/mail/pdf', { account, messageId, partId }, 180000),
  },
  // Read-only content searches (2026-12-02). The bridge reads at most 100 results a search and keeps them a minute
  // for the next pages; page 0 searches again. Coding reads transcripts (up to 8 s), so its timeout is longer.
  search: {
    mail: (account: string | undefined, q: string, page: number, size: number) =>
      call<SearchPage<MailThread>>('GET', `/api/mail/search?${searchQuery(q, page, size, account ? { account } : {})}`, undefined, 30000),
    chat: (networks: string[], q: string, page: number, size: number) =>
      call<SearchPage<ChatItem>>('GET', `/api/chat/search?${searchQuery(q, page, size, networks.length ? { networks: networks.join(',') } : {})}`, undefined, 20000),
    reader: (q: string, page: number, size: number) =>
      call<SearchPage<ReaderItem>>('GET', `/api/reader/search?${searchQuery(q, page, size)}`, undefined, 20000),
    ai: (q: string, page: number, size: number) =>
      call<SearchPage<AiSummary>>('GET', `/api/ai/search?${searchQuery(q, page, size)}`, undefined, 20000),
    coding: (handles: string[], q: string, page: number, size: number) =>
      call<SearchPage<{ handle: string }>>('GET', `/api/threads/search?${searchQuery(q, page, size, { handles: handles.join(',') })}`, undefined, 30000),
  },
  health: () => call<{ ok: boolean }>('GET', '/healthz'),
  threads: () => call<Thread[]>('GET', '/api/threads'),
  codingBoard: () => call<CodingBoard>('GET', '/api/coding/board'),
  moveCodingCard: (id: string, status: string) => call<{ id: string; status: string }>('POST', '/api/coding/board/move', { id, status }),
  // The '/' picker (2026-12-03; capabilities.slashCommands): a Coding session's slash commands, names and short
  // descriptions (app/src/slash.ts readCommands checks the answer).
  commands: (handle: string) => call<unknown>('GET', `/api/commands?${new URLSearchParams({ handle })}`, undefined, 15000),
  activity: (handle: string) => call<{ state: Activity; elapsedSeconds?: number | null; readOnly?: boolean; panelReplyBlocked?: boolean }>('GET', `/api/activity?handle=${encodeURIComponent(handle)}`),
  // The picture viewer closed: the bridge stops reading the chart in the background (bridges before
  // 1.0.98 answer 404; the call is fire and forget).
  imageIdle: () => call<{ ok: boolean }>('POST', '/api/image/idle', {}),
  historyImage: (handle: string, index: number, request: ImageRequest = {}) =>
    call<ImageAnswer>('GET', `/api/history/image?${new URLSearchParams({ handle, index: String(index), ...viewQuery(request) })}`, undefined, 200000),
  history: (handle: string) => call<{ text: string; model?: string; source?: string; limited?: boolean; messageCount?: number; reason?: string }>('GET', `/api/history?handle=${encodeURIComponent(handle)}`),
  thread: (handle: string) => call<{ text: string; menu?: ChoiceMenu | null; dialog?: boolean; progress?: string; model?: string }>('GET', `/api/thread?handle=${encodeURIComponent(handle)}`),
  // text: only for the freeText row of a kind 'ask' menu, after the user reviewed it.
  choice: (handle: string, menuId: string, value: string, text?: string) => call<{ sent: string }>('POST', '/api/choice', text === undefined ? { handle, menuId, value } : { handle, menuId, value, text }),
  replies: () => call<string[]>('GET', '/api/replies'),
  reply: (handle: string, index: number) => call<{ sent: string }>('POST', '/api/reply', { handle, index }),
  // options.wait: a paced wake capture's no-onset deadline in bytes (bridges after 1.0.394, capabilities.wakeWait).
  // options.model: a custom wake-word model on the PC, sent with 'start' only (assistant-name.ts WakeModelChoice).
  wakeWord: (id: string, action: WakeAction, pcm: Uint8Array, options?: { wait?: number; model?: { path: string; threshold: number } }) =>
    call<WakePacket>('POST', `/api/wake-word?id=${encodeURIComponent(id)}&action=${action}${options?.wait !== undefined ? `&wait=${options.wait}` : ''}${
      options?.model ? `&model=${encodeURIComponent(options.model.path)}&threshold=${options.model.threshold}` : ''}`,
      pcm, action === 'start' ? 7500 : 2500, action === 'stop'),
  // wake-word Understanding on the bridge's local Ollama: a choice over the navigation commands (voice-intent.ts).
  wakeIntent: (messages: { role: string; content: string }[], ids: string[]) =>
    call<unknown>('POST', '/api/wake-intent', { messages, ids }, 16_000),
  wakeJev: (request: IntentRequest) =>
    call<{ result: unknown; calls: number; reason?: string; status?: number }>('POST', '/api/wake-intent/jev', request, 10_000),
  // The speech-error funnel's local log (voice-mishearings.ts): a command that missed and what the user then did.
  voiceMishearing: (pair: { heard: string; meant: string; via: string }) => call<{ recorded: boolean }>('POST', '/api/voice-mishearing', pair, 3000),
  wakeJevKey: (key?: string | null) => call<{ saved?: boolean; calls?: number; error?: string }>(
    key === undefined ? 'GET' : 'POST', '/api/wake-intent/jev/key', key === undefined ? undefined : { key }, 5000),
  transcribe: (pcm: Uint8Array, inputLang = lang, timeout = 0, prompt?: string) =>
    call<{ text: string }>('POST', prompt ? `/api/transcribe?${new URLSearchParams({ prompt })}` : '/api/transcribe',
      pcm, timeout, false, inputLang),
  // An AI question carries the phone's time zone (2026-12-02): a calendar answer and an event use the user's zone.
  say: (handle: string, text: string) => isAiHandle(handle)
    ? call<{ sent: string }>('POST', aiPath(handle.slice(3)) + '/messages', { text, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })
    : call<{ sent: string }>('POST', '/api/say', { handle, text }),
  usage: () => call<Usage>('GET', '/api/usage'),
  providers: () => call<Provider[]>('GET', '/api/providers'),
  workspaces: () => call<Workspace[]>('GET', '/api/workspaces'),
  prompts: () => call<string[]>('GET', '/api/prompts'),
  startSession: (req: { workspaceId: string; agent: string; model: string; prompt: number }) =>
    call<{ handle: string; sent: boolean; reason?: string }>('POST', '/api/session', req),
};
