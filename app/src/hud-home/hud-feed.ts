// When the HUD home reads its data (2026-12-11; docs/hud-home/README.md 'Glasses build v1'). Everything here runs
// only while the HUD is on the glasses; the caller starts it on show and stops it when another page opens. Only the
// data the shown design needs is read (designNeeds / designMarkets, after the phone's overrides).
//
// - Clock and countdowns: drawn from the phone's clock at every minute boundary; no read at all.
// - Markets: through the user's selected Markets source (the readers keep their own saved-first caches and credit
//   counters). A symbol is read at most every 5 minutes (FMP alone: every 15 minutes, its free plan has 250 calls a
//   day), only while its exchange is open, plus once after each close; never while the source's daily credits are
//   80 % used or more (the rest stays for the Markets module) or its daily limit is reached.
// - Messages, unread mail and Coding updates: one private bridge wait while the HUD and phone are active. When
//   the wait is unavailable, read every 10 s in foreground and every 60 s while the mounted HUD is inactive.
//   Chat text is read only when a chat's newest message changes. Agenda: every 5 minutes. Usage: every 2 minutes.
// - Weather: every 30 minutes from the phone (Open-Meteo; hud-weather.ts). Batteries: every minute, on the phone.
// A failed read keeps the last value; a source that has nothing draws a dim dash.
import { lastClose, marketState, type ExchangeId } from './exchanges';
import { indexInfo, indexSymbol, tickerExchange, tickerSymbol } from './hud-catalog';
import type { HudCoding, HudCodingMessage, HudEvent, HudMessage, HudQuote, HudWeather, MarketEntry } from './hud-data';

export const MINUTE = 60_000;
export const MARKET_EVERY_MS = 5 * MINUTE;
export const FMP_EVERY_MS = 15 * MINUTE;
export const MESSAGES_EVERY_MS = MINUTE;
export const COUNTS_EVERY_MS = MINUTE;
export const HUD_FALLBACK_MS = 10_000;
export const HUD_COALESCE_MS = 1_000;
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
type HudLiveSource = 'messages' | 'mail' | 'coding';
export type HudRevisions = Partial<Record<HudLiveSource, string>>;
export type HudFeedDeps = {
  now(): number;
  bridge(): boolean;
  // Optional phone-side Messaging / Email (Chesly). messagesAvailable/mailAvailable: readable at all (bridge or phone);
  // phoneMessages/phoneMail: the phone-side source is the selected one, so it is polled, never waited for on the bridge.
  messagesAvailable?(): boolean;
  mailAvailable?(): boolean;
  phoneMessages?(): boolean;
  phoneMail?(): boolean;
  foreground?(): boolean;
  waitForChanges?(revisions: HudRevisions, signal: AbortSignal): Promise<HudRevisions>;
  canWait?(): boolean;
  // Demo mode: no reads at all (the caller's values are invented).
  demo?(): boolean;
  provider(): string;
  quotas(): QuotaLike[];
  // What the design (with the phone's changes) reads, asked at every tick.
  markets(): MarketEntry[];
  needs(): HudNeeds;
  // Reads the HUD markets through the selected source; one it cannot give is left out of the answer.
  readQuotes(entries: MarketEntry[]): Promise<Record<string, HudQuote>>;
  readMessages(fresh?: boolean): Promise<{ items: HudMessage[]; unread: number }>;
  readCodingMessages(live?: boolean): Promise<HudCodingMessage[]>;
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
  codingMessages?: HudCodingMessage[];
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
  let fallbackTimer: unknown, paintTimer: unknown;
  let live: AbortController | undefined;
  let retryAt = 0;
  let revision = 0;
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const keep = <K extends keyof HudFeedState>(key: K, got: HudFeedState[K]) => {
    if (same(got, state[key])) return false;
    state[key] = got;
    return true;
  };
  const keepMessages = (got: { items: HudMessage[]; unread: number }) => {
    const items = keep('messages', got.items);
    return keep('unread', got.unread) || items;
  };
  // messagesEpoch (2026-12-18, read-state): bumped when the user reads a chat. A Messages read that started before
  // that (its answer still shows the chat unread) is dropped when it arrives, so it cannot bring the count back.
  let messagesEpoch = 0;
  const freshMessages = (read: Promise<{ items: HudMessage[]; unread: number }>) => {
    const started = messagesEpoch;
    return read.then(got => (started === messagesEpoch ? got : undefined));
  };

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
          if (connection !== revision) return false;
          let change = false;
          for (const m of due) if (got[m.name] && !same(got[m.name], state.quotes[m.name])) { state.quotes[m.name] = got[m.name]; change = true; }
          return change;
        }, () => false));
      }
      const needs = deps.needs();
      const fast = deps.foreground?.() ? HUD_FALLBACK_MS : MINUTE;
      const every = (name: string, ms: number) => {
        if (last[name] !== undefined && now - last[name]! < ms) return false;
        last[name] = now; made.push(name);
        return true;
      };
      const retain = <K extends keyof HudFeedState>(key: K) => (got: HudFeedState[K]) => connection === revision && keep(key, got);
      if (needs.weather && every('weather', WEATHER_EVERY_MS)) reads.push(deps.readWeather().then(got => (got ? retain('weather')(got) : false), () => false));
      if (needs.battery && every('battery', BATTERY_EVERY_MS)) reads.push(deps.readBatteries().then(retain('batteries'), () => false));
      const bridgeUp = deps.bridge();
      // Phone-side sources (Chesly) are polled whether or not a PC bridge is up; they have no change wait.
      const phoneMessages = !!deps.phoneMessages?.() || (!bridgeUp && !!deps.messagesAvailable?.());
      const phoneMail = !!deps.phoneMail?.() || (!bridgeUp && !!deps.mailAvailable?.());
      if (phoneMessages && needs.messages && every('messages', MESSAGES_EVERY_MS)) {
        reads.push(freshMessages(deps.readMessages()).then(got => connection === revision && !!got && keepMessages(got), () => false));
      }
      if (phoneMail && needs.mail && every('mail', COUNTS_EVERY_MS)) {
        reads.push(deps.readMailUnread().then(retain('mailUnread'), () => false));
      }
      if (bridgeUp) {
        if (!live) {
          if (!phoneMessages && needs.messages && every('messages', Math.min(MESSAGES_EVERY_MS, fast))) {
            reads.push(freshMessages(deps.readMessages(fast === HUD_FALLBACK_MS)).then(got => connection === revision && !!got && keepMessages(got), () => false));
          }
          if (needs.codingMessages && every('codingMessages', Math.min(MESSAGES_EVERY_MS, fast))) {
            reads.push(deps.readCodingMessages(fast === HUD_FALLBACK_MS).then(retain('codingMessages'), () => false));
          }
          if (!phoneMail && needs.mail && every('mail', Math.min(COUNTS_EVERY_MS, fast))) reads.push(deps.readMailUnread().then(retain('mailUnread'), () => false));
          if (needs.coding && every('coding', Math.min(COUNTS_EVERY_MS, fast))) reads.push(deps.readCoding().then(retain('coding'), () => false));
        }
        if (needs.agenda && every('agenda', AGENDA_EVERY_MS)) {
          const update = (agenda?: HudEvent[]) => retain('agenda')(agenda);
          reads.push(deps.readAgenda().then(update, () => update()));
        }
        if (needs.usage && every('usage', USAGE_EVERY_MS)) reads.push(deps.readUsage().then(retain('usage'), () => false));
      }
      const changes = await Promise.all(reads);
      if (connection === revision && changes.some(Boolean)) deps.changed();
      if (made.length) deps.log?.(`HUD reads: ${made.join(' ')}`);
      return made;
    } finally { busy = false; }
  }

  function queuePaint() {
    if (paintTimer !== undefined) return;
    paintTimer = setTimer(() => {
      paintTimer = undefined;
      if (running) deps.changed();
    }, HUD_COALESCE_MS);
  }

  async function watch(controller: AbortController, cursors: HudRevisions) {
    const { signal } = controller;
    try {
      while (!signal.aborted) {
        const revisions = await deps.waitForChanges!(cursors, signal);
        if (signal.aborted) break;
        const needs = deps.needs();
        const update = async <T>(key: string, read: Promise<T>, save: (got: T) => boolean) => {
          last[key] = deps.now();
          const got = await read;
          if (!signal.aborted && save(got)) queuePaint();
        };
        const reads: Promise<void>[] = [];
        if (revisions.messages && needs.messages && !deps.phoneMessages?.()) reads.push(update('messages', freshMessages(deps.readMessages()), got => !!got && keepMessages(got)));
        if (revisions.mail && needs.mail && !deps.phoneMail?.()) reads.push(update('mail', deps.readMailUnread(), got => keep('mailUnread', got)));
        if (revisions.coding && needs.codingMessages) reads.push(update('codingMessages', deps.readCodingMessages(true), got => keep('codingMessages', got)));
        if (revisions.coding && needs.coding) reads.push(update('coding', deps.readCoding(), got => keep('coding', got)));
        const results = await Promise.allSettled(reads);
        if (results.some(result => result.status === 'rejected')) throw new Error('HUD source unavailable');
        Object.assign(cursors, revisions);
      }
    } catch {
      if (!signal.aborted) retryAt = deps.now() + MINUTE;
    } finally {
      if (live === controller) { live = undefined; syncLive(); }
    }
  }

  let subscription = '';
  function syncLive() {
    const active = running && deps.foreground?.() && deps.bridge() && !deps.demo?.();
    const needs = deps.needs();
    const cursors: HudRevisions = {
      ...(needs.messages && !deps.phoneMessages?.() && { messages: '' }), ...(needs.mail && !deps.phoneMail?.() && { mail: '' }),
      ...((needs.coding || needs.codingMessages) && { coding: '' }),
    };
    const key = active && deps.waitForChanges && deps.canWait?.() ? JSON.stringify(needs) : '';
    if (live && key === subscription) return;
    live?.abort();
    live = undefined;
    subscription = key;
    if (fallbackTimer !== undefined) clearTimer(fallbackTimer);
    fallbackTimer = undefined;
    if (!active || !Object.keys(cursors).length) return;
    if (key && deps.now() >= retryAt) {
      live = new AbortController();
      void watch(live, cursors);
      return;
    }
    fallbackTimer = setTimer(() => {
      fallbackTimer = undefined;
      void tick();
      void Promise.resolve().then(syncLive);
    }, HUD_FALLBACK_MS);
  }

  // The clock stays on minute boundaries even when a source is slow or a bridge wait is in flight.
  function schedule() {
    if (!running || timer !== undefined) return;
    const now = deps.now();
    const wait = MINUTE - (now % MINUTE) + 50;
    timer = setTimer(() => {
      timer = undefined;
      if (!running) return;
      deps.changed();
      void tick();
      void Promise.resolve().then(schedule);
    }, wait);
  }

  return {
    state,
    tick,
    start() {
      if (running) return;
      running = true;
      syncLive();
      void tick();
      schedule();
    },
    stop() {
      running = false;
      syncLive();
      if (timer !== undefined) clearTimer(timer);
      if (paintTimer !== undefined) clearTimer(paintTimer);
      timer = paintTimer = undefined;
    },
    syncLive,
    running: () => running,
    // A new source or a reconnect: forget the read times so the next tick reads again (still within the limits).
    reset() {
      revision++;
      lastMarket.clear();
      for (const k of Object.keys(last)) delete last[k];
      state.quotes = {};
      delete state.agenda;
      live?.abort();
      live = undefined;
      retryAt = 0;
      syncLive();
    },
    // A chat was marked read (2026-12-18): show the lower count at once (drop that chat's line when the caller knows it),
    // discard every Messages read still in flight from before, and read again. Returns whether the HUD changed.
    chatRead(line?: HudMessage) {
      messagesEpoch++;
      let changed = false;
      if (line) {
        const at = state.messages?.findIndex(m => m.from === line.from && m.text === line.text) ?? -1;
        if (at >= 0) { state.messages = state.messages!.filter((_, i) => i !== at); changed = true; }
      }
      if (typeof state.unread === 'number' && state.unread > 0) { state.unread--; changed = true; }
      if (changed) deps.changed();
      return changed;
    },
    // The phone changed a slot: read what it needs now (the limits still apply per symbol).
    forget(name: 'weather' | 'battery' | 'messages' | 'agenda' | 'usage' | 'mail' | 'coding') {
      delete last[name];
      if (live && (name === 'messages' || name === 'mail')) {
        live.abort();
        live = undefined;
        syncLive();
      }
    },
  };
}
