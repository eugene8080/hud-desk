// The HUD home's live data (2026-12-11; docs/hud-home/README.md 'Glasses build v1'): what the app knows, turned into
// the data object the editor's renderer reads (the same shape as the editor's sample data), and the design as drawn
// (slots without data dimmed). Pure: no clock, network or DOM; the caller passes the time and the readings.
import type { HudData, HudDesign, HudRenderer } from './hud-pure.mjs';
import { EXCHANGES, isExchange, marketState, type ExchangeId, type MarketState } from './exchanges';
import { indexInfo, isTickerField, tickerExchange, type HudCodeLabel, type HudNames } from './hud-catalog';

// The rail's labels: one short ASCII code per module (the outline fonts carry ASCII only, and the rail is an
// instrument label like the fields' short labels, the same in every language).
export const HUD_MODULE_CODES: Record<string, string> = { coding: 'CODE', email: 'MAIL', chat: 'CHAT', reader: 'READ', ai: 'AI', markets: 'MKTS' };

export type HudQuote = { price?: number; changePct?: number };
export type HudMessage = { from: string; text: string };
export type HudCodingMessage = HudMessage & { workspace?: string; session?: string };
// A Coding session that waits for you (waiting) or finished recently (done): its workspace and title.
export type HudCoding = { state: 'waiting' | 'done'; ws: string; text: string };
export type HudEvent = { title: string; startAt: number; endAt?: number };
// Weather at the phone's place (hud-weather.ts, Open-Meteo): temperatures in the unit chosen on the phone, wind in
// km/h (the renderer labels it KMH), rain = chance of rain now (%), sunrise / sunset in the phone's wall time.
export type HudWeather = { temp?: number; feels?: number; humidity?: number; cond?: 'sun' | 'cloud' | 'rain' | 'storm' | 'fog' | 'snow';
  unit?: 'c' | 'f'; code?: number; isDay?: boolean; wind?: number; rain?: number; sunrise?: string; sunset?: string };

export type HudInputs = {
  now: number;
  // The phone's offset from UTC in minutes (Date#getTimezoneOffset's sign flipped): the clock is the phone's.
  offsetMinutes: number;
  modules: string[];          // the offered modules in the bar's order (GlassModule ids)
  ball: number;               // where the rail's ball is (an index into modules)
  active?: number;            // the module last opened (bracketed); default: the ball's
  quotes?: Record<string, HudQuote | undefined>; // by the design's own ticker / index name ('NVDA', 'SPX')
  messages?: HudMessage[];
  codingMessages?: HudCodingMessage[];
  names?: HudNames;
  codeLabel?: HudCodeLabel;
  unread?: number;
  agenda?: HudEvent[];
  claude5h?: number | null;
  // Every usage meter by the renderer's key (claude5h, claudeWeek, claudeFable, codex5h, ...; hud-feed usageMeters).
  usage?: Record<string, number>;
  mailUnread?: number;
  codingWaiting?: number;
  coding?: HudCoding[];
  weather?: HudWeather | null;
  batteries?: { glasses?: number | null; phone?: number | null };
  // Text the HUD's fonts cannot draw (emoji, rare symbols) is dropped, never drawn as a box (hud-fonts hudTextFilter).
  textFilter?: (text: string) => string;
};

const pad = (n: number) => String(n).padStart(2, '0');

const eastAsian = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

export function hudInitials(label: string): string {
  const words = label.normalize('NFC').replace(/\p{Extended_Pictographic}[\uFE0E\uFE0F]?/gu, ' ')
    .replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2').match(/\p{L}[\p{L}\p{M}]*/gu) ?? [];
  const letters = (word: string) => Array.from(word.matchAll(/\p{L}\p{M}*/gu), match => match[0]);
  const first = letters(words[0] ?? '')[0];
  if (!first) return '';
  if (eastAsian.test(first)) return letters(words.join('')).filter(c => eastAsian.test(c)).slice(0, 2).join('');
  const parts = words.length === 1 ? letters(words[0]).slice(0, 2) : words.slice(0, 2).map(word => letters(word)[0] ?? '');
  return parts.join('').toUpperCase();
}

function shortenLabel(label: string, max = 24): string {
  const chars = Array.from(label);
  return chars.length <= max ? label : chars.slice(0, max - 1).join('').trimEnd() + '…';
}

function codingFeed(messages: HudCodingMessage[], source: HudCodeLabel | undefined, names: HudNames | undefined,
  clean: (text: string) => string): HudMessage[] {
  const pairs = new Map<string, { label: string; text: string }>();
  for (const message of messages) {
    const workspace = message.workspace || message.from;
    const label = clean(source === 'session' ? message.session || workspace : workspace);
    const text = clean(message.text);
    const key = JSON.stringify([label, text]);
    if (!pairs.has(key)) pairs.set(key, { label, text });
  }
  const rows = [...pairs.values()].map(({ label, text }) => ({
    from: names === 'initials' ? clean(hudInitials(label)) : shortenLabel(label), text,
  }));
  const reserved = new Set(rows.map(row => row.from));
  const used = new Set<string>();
  for (const row of rows) {
    const label = row.from;
    let number = 1;
    while (used.has(row.from) || (number > 1 && reserved.has(row.from))) {
      // Lists clip long labels at the right edge, so put the distinguishing number first.
      row.from = shortenLabel(`${++number} ${label}`.trim());
    }
    used.add(row.from);
  }
  return rows;
}

// The phone's wall clock at now (the offset is the phone's at that instant).
export function phoneWall(now: number, offsetMinutes: number) {
  const local = new Date(now + offsetMinutes * 60_000);
  return { y: local.getUTCFullYear(), mo: local.getUTCMonth() + 1, d: local.getUTCDate(), h: local.getUTCHours(), mi: local.getUTCMinutes(), s: local.getUTCSeconds() };
}

// The exchanges the design's countdown slots name.
export function designExchanges(design: HudDesign): ExchangeId[] {
  const out = new Set<ExchangeId>();
  for (const s of design.slots) if ((s.field === 'market.open' || s.field === 'market.close') && isExchange(s.params.exchange)) out.add(s.params.exchange);
  return [...out];
}
// The markets the design's slots read: one entry per ticker name or index id (a price box and its change bar share
// one read). params: the slot's own (a ticker chosen on the phone carries its source symbol); exchange: whose hours
// decide when it moves.
export type MarketEntry = { name: string; index: boolean; params: Record<string, string>; exchange: ExchangeId };
export function designMarkets(design: HudDesign): MarketEntry[] {
  const out = new Map<string, MarketEntry>();
  for (const s of design.slots) {
    if (!s.show) continue;
    if (isTickerField(s.field) && s.params.ticker) {
      const name = s.params.ticker;
      if (!out.has(`t:${name}`) || s.params.symbol) out.set(`t:${name}`, { name, index: false, params: s.params, exchange: tickerExchange(name, s.params.symbol) });
    }
    if (s.field === 'index.move' && s.params.index) {
      const name = s.params.index;
      out.set(`i:${name}`, { name, index: true, params: s.params, exchange: indexInfo(name)?.exchange ?? 'NYSE' });
    }
  }
  return [...out.values()];
}
export function designSymbols(design: HudDesign) {
  const all = designMarkets(design);
  return { tickers: all.filter(m => !m.index).map(m => m.name), indices: all.filter(m => m.index).map(m => m.name) };
}
// The bridge reads the design needs (the feed reads nothing a slot does not show).
export function designNeeds(design: HudDesign) {
  const fields = new Set(design.slots.filter(s => s.show).map(s => s.field));
  const has = (re: RegExp) => [...fields].some(f => re.test(f));
  return {
    messages: has(/^(feed\.messages|messages\.unread)$/),
    codingMessages: fields.has('feed.codingMessages'),
    agenda: has(/^(feed\.agenda|meeting\.)/),
    usage: has(/^(claude|codex|cursor|agy)\./),
    mail: fields.has('mail.unread'),
    coding: fields.has('coding.waiting') || fields.has('coding.done') || fields.has('feed.coding'),
    weather: has(/^(weather\.|sun\.(next|progress)$|day\.rose$)/),
    battery: has(/^battery\./),
  };
}

export function hudData(design: HudDesign, inputs: HudInputs): HudData {
  const wall = phoneWall(inputs.now, inputs.offsetMinutes);
  const markets: Record<string, MarketState> = {};
  for (const id of designExchanges(design)) markets[id] = marketState(inputs.now, id);
  const { tickers, indices } = designSymbols(design);
  const quotes = inputs.quotes ?? {};
  const tickerData: Record<string, { price?: number; chg?: number }> = {};
  for (const name of tickers) {
    const q = quotes[name];
    tickerData[name] = { ...(isNum(q?.price) && { price: q!.price }), ...(isNum(q?.changePct) && { chg: q!.changePct }) };
  }
  const indexData: Record<string, number> = {};
  for (const name of indices) { const q = quotes[name]; if (isNum(q?.changePct)) indexData[name] = q!.changePct!; }
  const n = inputs.modules.length;
  const ball = n ? Math.max(0, Math.min(n - 1, Math.round(inputs.ball))) : 0;
  return {
    time: `${pad(wall.h)}:${pad(wall.mi)}`,
    seconds: wall.s,
    date: `${wall.y}-${pad(wall.mo)}-${pad(wall.d)}`,
    utcOffset: inputs.offsetMinutes / 60,
    modules: inputs.modules.map(id => HUD_MODULE_CODES[id] ?? id.slice(0, 4).toUpperCase()),
    module: inputs.active ?? ball,
    ball,
    markets,
    tickers: tickerData,
    indices: indexData,
    ...(inputs.messages && { feed: inputs.messages.map(m => ({ from: clean(inputs.names === 'initials' ? hudInitials(m.from) : m.from), text: clean(m.text) })) }),
    ...(inputs.codingMessages && { codingFeed: codingFeed(inputs.codingMessages, inputs.codeLabel, inputs.names, clean) }),
    counts: { ...(isNum(inputs.unread) && { messages: inputs.unread }), ...(isNum(inputs.mailUnread) && { mail: inputs.mailUnread }) },
    ...(inputs.coding ? { coding: inputs.coding.map(c => ({ state: c.state, ws: clean(c.ws), text: clean(c.text) })) }
      : isNum(inputs.codingWaiting) && { coding: Array.from({ length: Math.max(0, Math.round(inputs.codingWaiting)) }, () => ({ state: 'waiting', ws: '', text: '' })) }),
    ...(inputs.agenda && { meetings: inputs.agenda.filter(e => e.startAt >= inputs.now - 60_000 || (isNum(e.endAt) && e.endAt! > inputs.now)).map(e => ({
      title: clean(e.title),
      inMin: Math.round((e.startAt - inputs.now) / 60_000),
      ...(isNum(e.endAt) && { durMin: Math.max(0, Math.round((e.endAt! - e.startAt) / 60_000)) }),
    })) }),
    usage: { ...inputs.usage, ...(isNum(inputs.claude5h) && { claude5h: inputs.claude5h }) },
    ...(inputs.weather && { weather: { ...inputs.weather } }),
    battery: {
      ...(isNum(inputs.batteries?.glasses) && { glasses: inputs.batteries!.glasses }),
      ...(isNum(inputs.batteries?.phone) && { phone: inputs.batteries!.phone }),
    },
  };
  function clean(text: string) { return (inputs.textFilter ?? ((t: string) => t))(String(text ?? '')).replace(/\s+/g, ' ').trim(); }
}
function isNum(v: unknown): v is number { return typeof v === 'number' && Number.isFinite(v); }

// The countdown fields read the real exchange calendar (data.markets, from hudData) instead of the editor's sample
// maths. Installed once on the renderer's field table: resolveField looks get up by id on every draw.
export function useRealMarketHours(hud: HudRenderer) {
  const state = (d: HudData, p: Record<string, string>) => (d.markets as Record<string, MarketState> | undefined)?.[p.exchange];
  hud.FIELD['market.open'].get = (d, p) => { const m = state(d, p); return !m ? null : m.open ? { value: null, text: 'OPEN' } : m.toOpen; };
  hud.FIELD['market.close'].get = (d, p) => { const m = state(d, p); return !m ? null : m.open ? m.toClose : { value: null, text: 'SHUT' }; };
  // The countdowns' label: the exchange's short name (PARIS for Euronext Paris).
  const short = (p: Record<string, string>) => (isExchange(p.exchange) ? EXCHANGES[p.exchange].short : String(p.exchange ?? ''));
  hud.FIELD['market.open'].short = short;
  hud.FIELD['market.close'].short = short;
}

// Fields whose data only the PC bridge has: offline (phone only) their slots dim.
const BRIDGE_FIELDS = /^(claude|codex|cursor|agy)\.|^(feed\.|meeting\.|messages\.|mail\.|coding\.)/;
export const isBridgeField = (field: string) => BRIDGE_FIELDS.test(field);
export const hasCalendar = (data: HudData) => Array.isArray(data.meetings);
export const emptyListText = (field: string, data: HudData) =>
  field === 'feed.agenda' && hasCalendar(data) ? 'NO MEETINGS' : '--';
export const dimLevel = (b: number) => Math.max(1, Math.round(b * 0.4));

// The design as drawn: a slot whose data is missing (no bridge for a bridge field, a symbol the source cannot give)
// draws at a dim level, so its '--' reads as 'no data here', not as an error. The design object is not changed.
export function drawnDesign(design: HudDesign, data: HudData, hud: HudRenderer, bridge: boolean): HudDesign {
  const slots = design.slots.map(s => {
    if (!s.show || s.kind === 'modules') return s;
    let missing = !bridge && isBridgeField(s.field);
    if (/^(feed\.agenda|meeting\.)/.test(s.field)) missing = !hasCalendar(data);
    // A market, weather or battery value the source does not have: dim (a text or icon field, never).
    if (!missing && /^(ticker\.|index\.|weather\.(temp|feels|humidity|wind|rain)$|battery\.|sun\.(next|progress)$)/.test(s.field)) missing = hud.resolveField(s.field, s.params, data).value === null;
    if (!missing && s.field === 'weather.cond') missing = !(data.weather as { cond?: string } | undefined)?.cond;
    if (s.field === 'weather.summary' || s.field === 'weather.cluster') missing = hud.resolveField(s.field, s.params, data).text === '--';
    return missing ? { ...s, brightness: dimLevel(s.brightness) } : s;
  });
  return { ...design, slots };
}

// The bridge's /api/usage (the Coding Usage page's data) to the renderer's usage keys, as percentages used. Cursor:
// plan = its monthly window, Auto = the 'Cursor Models' group, API = 'Other Models' (bridge/usage.mjs). Antigravity:
// Gemini 5-hour and weekly (its Gemini group, else its own windows), Claude + GPT weekly.
type Window = { usedPercent?: number } | null | undefined;
type ProviderLike = { session?: Window; weekly?: Window; monthly?: Window; fable?: Window;
  groups?: { gemini?: { session?: Window; weekly?: Window }; claudeGpt?: { weekly?: Window }; cursorModels?: { monthly?: Window }; otherModels?: { monthly?: Window } } };
export function usageMeters(usage: Record<string, ProviderLike | undefined> | null | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  const put = (key: string, w: Window) => { if (w && isNum(w.usedPercent)) out[key] = w.usedPercent!; };
  const c = usage?.claude, x = usage?.codex, cu = usage?.cursor, a = usage?.antigravity;
  put('claude5h', c?.session); put('claudeWeek', c?.weekly); put('claudeFable', c?.fable);
  put('codex5h', x?.session); put('codexWeek', x?.weekly);
  put('cursorPlan', cu?.monthly); put('cursorAuto', cu?.groups?.cursorModels?.monthly); put('cursorApi', cu?.groups?.otherModels?.monthly);
  put('agyGemini5h', a?.groups?.gemini?.session ?? a?.session); put('agyGeminiWeek', a?.groups?.gemini?.weekly ?? a?.weekly);
  put('agyOtherWeek', a?.groups?.claudeGpt?.weekly);
  return out;
}

// Temperature fields in Fahrenheit: the renderer's range (-10..40) is Celsius, so a F reading gets the same range in F.
export function withTempUnit(design: HudDesign, unit: 'c' | 'f'): HudDesign {
  if (unit !== 'f') return design;
  return { ...design, slots: design.slots.map(s => (/^weather\.(temp|feels)$/.test(s.field) && s.min === undefined && s.max === undefined ? { ...s, min: 14, max: 104 } : s)) };
}
