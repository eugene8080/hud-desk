// The HUD home's live data (2026-12-11; docs/hud-home/README.md 'Glasses build v1'): what the app knows, turned into
// the data object the editor's renderer reads (the same shape as the editor's sample data), and the design as drawn
// (slots without data dimmed). Pure: no clock, network or DOM; the caller passes the time and the readings.
import type { HudData, HudDesign, HudRenderer } from './hud-pure.mjs';
import { isExchange, marketState, type ExchangeId, type MarketState } from './exchanges';

// The rail's labels: one short ASCII code per module (the outline fonts carry ASCII only, and the rail is an
// instrument label like the fields' short labels, the same in every language).
export const HUD_MODULE_CODES: Record<string, string> = { coding: 'CODE', email: 'MAIL', chat: 'CHAT', reader: 'READ', ai: 'AI', markets: 'MKTS' };

export type HudQuote = { price?: number; changePct?: number };
export type HudMessage = { from: string; text: string };
export type HudEvent = { title: string; startAt: number; endAt?: number };

export type HudInputs = {
  now: number;
  // The phone's offset from UTC in minutes (Date#getTimezoneOffset's sign flipped): the clock is the phone's.
  offsetMinutes: number;
  modules: string[];          // the offered modules in the bar's order (GlassModule ids)
  ball: number;               // where the rail's ball is (an index into modules)
  active?: number;            // the module last opened (bracketed); default: the ball's
  quotes?: Record<string, HudQuote | undefined>; // by the design's own ticker / index name ('NVDA', 'SPX')
  messages?: HudMessage[];
  unread?: number;
  agenda?: HudEvent[];
  claude5h?: number | null;
};

const pad = (n: number) => String(n).padStart(2, '0');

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
// The ticker and index names the design's market slots name: { tickers: ['NVDA', '0700.HK'], indices: ['SPX', ...] }.
export function designSymbols(design: HudDesign) {
  const tickers = new Set<string>(), indices = new Set<string>();
  for (const s of design.slots) {
    if (!s.show) continue;
    if ((s.field === 'ticker.price' || s.field === 'ticker.change') && s.params.ticker) tickers.add(s.params.ticker);
    if (s.field === 'index.move' && s.params.index) indices.add(s.params.index);
  }
  return { tickers: [...tickers], indices: [...indices] };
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
    ...(inputs.messages && { feed: inputs.messages.map(m => ({ from: m.from, text: m.text })) }),
    ...(isNum(inputs.unread) && { counts: { messages: inputs.unread } }),
    ...(inputs.agenda && { meetings: inputs.agenda.map(e => ({
      title: e.title,
      inMin: Math.round((e.startAt - inputs.now) / 60_000),
      ...(isNum(e.endAt) && { durMin: Math.max(0, Math.round((e.endAt! - e.startAt) / 60_000)) }),
    })) }),
    ...(isNum(inputs.claude5h) && { usage: { claude5h: inputs.claude5h } }),
  };
}
function isNum(v: unknown): v is number { return typeof v === 'number' && Number.isFinite(v); }

// The countdown fields read the real exchange calendar (data.markets, from hudData) instead of the editor's sample
// maths. Installed once on the renderer's field table: resolveField looks get up by id on every draw.
export function useRealMarketHours(hud: HudRenderer) {
  const state = (d: HudData, p: Record<string, string>) => (d.markets as Record<string, MarketState> | undefined)?.[p.exchange];
  hud.FIELD['market.open'].get = (d, p) => { const m = state(d, p); return !m ? null : m.open ? { value: null, text: 'OPEN' } : m.toOpen; };
  hud.FIELD['market.close'].get = (d, p) => { const m = state(d, p); return !m ? null : m.open ? m.toClose : { value: null, text: 'SHUT' }; };
}

// Fields whose data only the PC bridge has: offline (phone only) their slots dim.
const BRIDGE_FIELDS = /^(claude|codex|cursor|agy)\.|^(feed\.|meeting\.|messages\.|mail\.|coding\.)|^day\.rose$/;
export const isBridgeField = (field: string) => BRIDGE_FIELDS.test(field);
export const dimLevel = (b: number) => Math.max(1, Math.round(b * 0.4));

// The design as drawn: a slot whose data is missing (no bridge for a bridge field, a symbol the source cannot give)
// draws at a dim level, so its '--' reads as 'no data here', not as an error. The design object is not changed.
export function drawnDesign(design: HudDesign, data: HudData, hud: HudRenderer, bridge: boolean): HudDesign {
  const slots = design.slots.map(s => {
    if (!s.show || s.kind === 'modules') return s;
    let missing = !bridge && isBridgeField(s.field);
    if (!missing && /^(ticker\.|index\.)/.test(s.field)) missing = hud.resolveField(s.field, s.params, data).value === null;
    return missing ? { ...s, brightness: dimLevel(s.brightness) } : s;
  });
  return { ...design, slots };
}
