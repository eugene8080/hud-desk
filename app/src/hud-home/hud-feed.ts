// When the HUD home reads its data (2026-12-11; docs/hud-home/README.md 'Glasses build v1'). Everything here runs
// only while the HUD is on the glasses; the caller starts it on show and stops it when another page opens. Only the
// data the shown design needs is read (designNeeds / designMarkets, after the phone's overrides).
//
// - Clock and countdowns: drawn from the phone's clock at every minute boundary; no read at all.
// - Markets: through the user's selected Markets source (the readers keep their own saved-first caches and credit
//   counters). A symbol is read at most every 5 minutes (FMP alone: every 15 minutes, its free plan has 250 calls a
//   day), only while its exchange is open, plus once after each close; never while the source's daily credits are
//   80 % used or more (the rest stays for the Markets module) or its daily limit is reached.
// - Messages, unread mail and Coding messages and alerts: every 60 s (chat text only for a chat whose newest message
//   changed). Agenda: every 5 minutes. Usage meters: every 2 minutes. These need the PC bridge.
// - Weather: every 30 minutes from the phone (Open-Meteo; hud-weather.ts). Batteries: every minute, on the phone.
// A failed read keeps the last value; a source that has nothing draws a dim dash.
import { lastClose, marketState, type ExchangeId } from './exchanges';
import { indexInfo, indexSymbol, tickerExchange, tickerSymbol } from './hud-catalog';
import type { HudCoding, HudEvent, HudMessage, HudQuote, HudWeather, MarketEntry } from './hud-data';

export const MINUTE = 60_000;
export const MARKET_EVERY_MS = 5 * MINUTE;
export const FMP_EVERY_MS = 15 * MINUTE;
export const MESSAGES_EVERY_MS = MINUTE;
export const COUNTS_EVERY_MS = MINUTE;
export const AGENDA_EVERY_MS = 5 * MINUTE;
export const USAGE_EVERY_MS = 2 * MINUTE;
export const WEATHER_EVERY_MS = 30 * MINUTE;
export const BATTERY_EVERY_MS = MINUTE;
export const QUOTA_SHARE = 0.8;

// The exchange whose hours decide when a HUD symbol moves: an index's own, else the ticker's suffix (.HK = HKEX).
export const symbolExchange = (name: string): ExchangeId => indexInfo(name)?.exchange ?? tickerExchange(name);
// The provider's form of a HUD symbol (hud-catalog.ts): null when that source cannot give it.
export const providerSymbol = (name: string, provider: string, index: boolean, params: Record<string, string> = {}) =>
  (index ? indexSymbol(name, provider) : tickerSymbol({ ...params, ticker: params.ticker ?? name }, provider));

export type QuotaLike = { used: number; limit: number | null; dailyLimited?: boolean };
export const minMarketInterval = (provider: string) => (provider === 'fmp' ? FMP_EVERY_MS : MARKET_EVERY_MS);
// Whether the source's daily credits leave room for the HUD (the Markets module keeps the last 20 %).
export const quotaRoom = (quotas: readonly QuotaLike[]) =>
  !quotas.some(q => q.dailyLimited || (q.limit !== null && q.limit > 0 && q.used >= q.limit * QUOTA_SHARE));

// Is a new read of a symbol trading on `exchange` due? lastRead: when it was last read (any outcome), undefined: never.
export function marketDue(exchange: ExchangeId, now: number, lastRead: number | undefined, provider: string, quotas: readonly QuotaLike[]): boolean {
  if (lastRead === undefined) return quotaRoom(quotas);
  if (!quotaRoom(quotas)) return false;
  if (marketState(now, exchange).open) return now - lastRead >= minMarketInterval(provider);
  const closed = lastClose(now, exchange);
  // Closed: one read after the latest close (the closing price), then nothing until the next session.
  return closed !== null && lastRead < closed && now - lastRead >= minMarketInterval(provider);
}

export type HudNeeds = { messages: boolean; codingMessages: boolean; agenda: boolean; usage: boolean; mail: boolean; coding: boolean; weather: boolean; battery: boolean };
export type HudBatteries = { glasses?: number | null; phone?: number | null };
export type HudFeedDeps = {
  now(): number;
  bridge(): boolean;
  // Optional phone-side Messaging / Email availability (e.g. Chesly without a PC bridge). Defaults to bridge().
  messagesAvailable?(): boolean;
  mailAvailable?(): boolean;
  // Demo mode: no reads at all (the caller's values are invented).
  demo?(): boolean;
  provider(): string;
  quotas(): QuotaLike[];
  // What the design (with the phone's changes) reads, asked at every tick.
  markets(): MarketEntry[];
  needs(): HudNeeds;
  // Reads the HUD markets through the selected source; one it cannot give is left out of the answer.
  readQuotes(entries: MarketEntry[]): Promise<Record<string, HudQuote>>;
  readMessages(): Promise<{ items: HudMessage[]; unread: number }>;
  readCodingMessages(): Promise<HudMessage[]>;
  readAgenda(): Promise<HudEvent[] | undefined>;
  readUsage(): Promise<Record<string, number>>;
  readMailUnread(): Promise<number | null>;
  // The Coding sessions waiting for you, then the ones finished recently (null: no answer).
  readCoding(): Promise<HudCoding[] | null>;
  readWeather(): Promise<HudWeather | null>;
  readBatteries(): Promise<HudBatteries>;
  changed(): void;
  log?(line: string): void;
  setTimer?(fn: () => void, ms: number): unknown;
  clearTimer?(handle: unknown): void;
};

export type HudFeedState = {
  quotes: Record<string, HudQuote>;
  messages?: HudMessage[];
  codingMessages?: HudMessage[];
  unread?: number;
  agenda?: HudEvent[];
  usage?: Record<string, number>;
  mailUnread?: number | null;
  coding?: HudCoding[] | null;
  weather?: HudWeather | null;
  batteries?: HudBatteries;
};

// A market's read key: a ticker chosen again with another source symbol reads again.
const marketKey = (m: MarketEntry) => `${m.index ? 'i' : 't'}:${m.name}:${m.params.symbol ?? ''}:${m.params.provider ?? ''}`;

export function createHudFeed(deps: HudFeedDeps) {
  const state: HudFeedState = { quotes: {} };
  const lastMarket = new Map<string, number>();
  const last: Record<string, number | undefined> = {};
  let timer: unknown, running = false, busy = false;
  let revision = 0;
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

  // One pass: every read that is due, in parallel; changed() once when anything new arrived. Returns the reads made.
  async function tick(): Promise<string[]> {
    if (busy) return [];
    busy = true;
    const connection = revision;
    const now = deps.now(), made: string[] = [];
    try {
      if (deps.demo?.()) return made;
      const reads: Promise<boolean>[] = [];
      const provider = deps.provider();
      const due = deps.markets().filter(m => marketDue(m.exchange, now, lastMarket.get(marketKey(m)), provider, deps.quotas()));
      if (due.length) {
        for (const m of due) lastMarket.set(marketKey(m), now);
        made.push(`markets:${due.map(m => m.name).join(',')}`);
        reads.push(deps.readQuotes(due).then(got => {
          let change = false;
          for (const m of due) if (got[m.name] && !same(got[m.name], state.quotes[m.name])) { state.quotes[m.name] = got[m.name]; change = true; }
          return change;
        }, () => false));
      }
      const needs = deps.needs();
      const every = (name: string, ms: number) => {
        if (last[name] !== undefined && now - last[name]! < ms) return false;
        last[name] = now; made.push(name);
        return true;
      };
      const keep = <K extends keyof HudFeedState>(key: K) => (got: HudFeedState[K]) => { const change = !same(got, state[key]); state[key] = got; return change; };
      if (needs.weather && every('weather', WEATHER_EVERY_MS)) reads.push(deps.readWeather().then(got => (got ? keep('weather')(got) : false), () => false));
      if (needs.battery && every('battery', BATTERY_EVERY_MS)) reads.push(deps.readBatteries().then(keep('batteries'), () => false));
      const bridgeUp = deps.bridge();
      const canReadMessages = deps.messagesAvailable ? deps.messagesAvailable() : bridgeUp;
      const canReadMail = deps.mailAvailable ? deps.mailAvailable() : bridgeUp;
      if (canReadMessages && needs.messages && every('messages', MESSAGES_EVERY_MS)) {
        reads.push(deps.readMessages().then(got => {
          const change = !same(got.items, state.messages) || got.unread !== state.unread;
          state.messages = got.items; state.unread = got.unread;
          return change;
        }, () => false));
      }
      if (canReadMail && needs.mail && every('mail', COUNTS_EVERY_MS)) {
        reads.push(deps.readMailUnread().then(keep('mailUnread'), () => false));
      }
      if (bridgeUp) {
        if (needs.codingMessages && every('codingMessages', MESSAGES_EVERY_MS)) reads.push(deps.readCodingMessages().then(keep('codingMessages'), () => false));
        if (needs.agenda && every('agenda', AGENDA_EVERY_MS)) {
          const update = (agenda?: HudEvent[]) => connection === revision && keep('agenda')(agenda);
          reads.push(deps.readAgenda().then(update, () => update()));
        }
        if (needs.usage && every('usage', USAGE_EVERY_MS)) reads.push(deps.readUsage().then(keep('usage'), () => false));
        if (needs.coding && every('coding', COUNTS_EVERY_MS)) reads.push(deps.readCoding().then(keep('coding'), () => false));
      }
      const changes = await Promise.all(reads);
      if (changes.some(Boolean)) deps.changed();
      if (made.length) deps.log?.(`HUD reads: ${made.join(' ')}`);
      return made;
    } finally { busy = false; }
  }

  // The clock: a redraw at every minute boundary (the time and the countdowns change), then any due reads.
  function schedule() {
    if (!running) return;
    const now = deps.now();
    const wait = MINUTE - (now % MINUTE) + 50;
    timer = setTimer(() => {
      if (!running) return;
      deps.changed();
      void tick().finally(schedule);
    }, wait);
  }

  return {
    state,
    tick,
    start() {
      if (running) return;
      running = true;
      void tick();
      schedule();
    },
    stop() { running = false; if (timer !== undefined) clearTimer(timer); timer = undefined; },
    running: () => running,
    // A new source or a reconnect: forget the read times so the next tick reads again (still within the limits).
    reset() {
      revision++;
      lastMarket.clear();
      for (const k of Object.keys(last)) delete last[k];
      state.quotes = {};
      delete state.agenda;
    },
    // The phone changed a slot: read what it needs now (the limits still apply per symbol).
    forget(name: 'weather' | 'battery' | 'messages' | 'agenda' | 'usage' | 'mail' | 'coding') { delete last[name]; },
  };
}
