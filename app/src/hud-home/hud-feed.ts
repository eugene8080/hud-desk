// When the HUD home reads its data (2026-12-11; docs/hud-home/README.md 'Glasses build v1'). Everything here runs
// only while the HUD is on the glasses; the caller starts it on show and stops it when another page opens.
//
// - Clock and countdowns: drawn from the phone's clock at every minute boundary; no read at all.
// - Markets: through the user's selected Markets source (the readers keep their own saved-first caches and credit
//   counters). A symbol is read at most every 5 minutes (FMP alone: every 15 minutes, its free plan has 250 calls a
//   day), only while its exchange is open, plus once after each close; never while the source's daily credits are
//   80 % used or more (the rest stays for the Markets module) or its daily limit is reached.
// - Messages: every 60 s (the bridge's chat list; message text only for a chat whose newest message changed).
// - Agenda: every 5 minutes. Claude 5-hour usage: every 2 minutes.
// A failed read keeps the last value; a source that has nothing draws a dim dash.
import { lastClose, marketState, type ExchangeId } from './exchanges';
import type { HudEvent, HudMessage, HudQuote } from './hud-data';

export const MINUTE = 60_000;
export const MARKET_EVERY_MS = 5 * MINUTE;
export const FMP_EVERY_MS = 15 * MINUTE;
export const MESSAGES_EVERY_MS = MINUTE;
export const AGENDA_EVERY_MS = 5 * MINUTE;
export const USAGE_EVERY_MS = 2 * MINUTE;
export const QUOTA_SHARE = 0.8;

// The exchange whose hours decide when a HUD symbol moves. Indices by name; tickers by suffix (.HK = HKEX).
const INDEX_EXCHANGE: Record<string, ExchangeId> = { SPX: 'NYSE', NDX: 'NASDAQ', DJI: 'NYSE', HSI: 'HKEX', UKX: 'LSE', N225: 'TSE' };
export function symbolExchange(name: string): ExchangeId {
  if (INDEX_EXCHANGE[name]) return INDEX_EXCHANGE[name];
  if (/\.HK$/i.test(name)) return 'HKEX';
  if (/\.(L|LN)$/i.test(name)) return 'LSE';
  if (/\.(T|JP)$/i.test(name)) return 'TSE';
  return 'NYSE';
}

// The provider's form of a HUD symbol. Bloomberg: yellow keys ('SPX Index', '700 HK Equity'); FMP and Twelve Data +
// FMP: FMP's forms ('^GSPC', '0700.HK'); Twelve Data: its own ('SPX', '700:HKEX'). null: not asked of that source.
const BLOOMBERG_INDEX: Record<string, string> = { SPX: 'SPX Index', NDX: 'NDX Index', DJI: 'INDU Index', HSI: 'HSI Index', UKX: 'UKX Index', N225: 'NKY Index' };
const FMP_INDEX: Record<string, string> = { SPX: '^GSPC', NDX: '^NDX', DJI: '^DJI', HSI: '^HSI', UKX: '^FTSE', N225: '^N225' };
const TWELVE_INDEX: Record<string, string> = { SPX: 'SPX', NDX: 'NDX', DJI: 'DJI', HSI: 'HSI', UKX: 'UKX', N225: 'N225' };
export function providerSymbol(name: string, provider: string, index: boolean): string | null {
  const upper = name.trim().toUpperCase();
  const hk = /^0*(\d+)\.HK$/.exec(upper);
  if (provider === 'bloomberg') {
    if (index) return BLOOMBERG_INDEX[upper] ?? `${upper} Index`;
    if (hk) return `${hk[1]} HK Equity`;
    return `${upper.replace(/\.[A-Z]+$/, '')} US Equity`;
  }
  if (provider === 'twelve-data') {
    if (index) return TWELVE_INDEX[upper] ?? null;
    return hk ? `${hk[1]}:HKEX` : upper;
  }
  if (provider === 'fmp' || provider === 'twelve-fmp') return index ? FMP_INDEX[upper] ?? null : upper;
  return null;
}

export type QuotaLike = { used: number; limit: number | null; dailyLimited?: boolean };
export const minMarketInterval = (provider: string) => (provider === 'fmp' ? FMP_EVERY_MS : MARKET_EVERY_MS);
// Whether the source's daily credits leave room for the HUD (the Markets module keeps the last 20 %).
export const quotaRoom = (quotas: readonly QuotaLike[]) =>
  !quotas.some(q => q.dailyLimited || (q.limit !== null && q.limit > 0 && q.used >= q.limit * QUOTA_SHARE));

// Is a new read of this symbol due? lastRead: when it was last read (any outcome), undefined: never.
export function marketDue(name: string, now: number, lastRead: number | undefined, provider: string, quotas: readonly QuotaLike[]): boolean {
  if (lastRead === undefined) return quotaRoom(quotas);
  if (!quotaRoom(quotas)) return false;
  const ex = symbolExchange(name);
  if (marketState(now, ex).open) return now - lastRead >= minMarketInterval(provider);
  const closed = lastClose(now, ex);
  // Closed: one read after the latest close (the closing price), then nothing until the next session.
  return closed !== null && lastRead < closed && now - lastRead >= minMarketInterval(provider);
}

export type HudFeedDeps = {
  now(): number;
  bridge(): boolean;
  // Demo mode: no market reads (the caller's values are invented).
  demo?(): boolean;
  provider(): string;
  quotas(): QuotaLike[];
  // Reads the named HUD symbols through the selected source; a symbol it cannot give is left out of the answer.
  readQuotes(names: { name: string; index: boolean }[]): Promise<Record<string, HudQuote>>;
  readMessages(): Promise<{ items: HudMessage[]; unread: number }>;
  readAgenda(): Promise<HudEvent[]>;
  readClaude5h(): Promise<number | null>;
  changed(): void;
  log?(line: string): void;
  setTimer?(fn: () => void, ms: number): unknown;
  clearTimer?(handle: unknown): void;
};

export type HudFeedState = {
  quotes: Record<string, HudQuote>;
  messages?: HudMessage[];
  unread?: number;
  agenda?: HudEvent[];
  claude5h?: number | null;
};

// symbols: the design's market names (designSymbols()).
export function createHudFeed(deps: HudFeedDeps, symbols: { tickers: string[]; indices: string[] }) {
  const state: HudFeedState = { quotes: {} };
  const lastMarket = new Map<string, number>();
  let lastMessages: number | undefined, lastAgenda: number | undefined, lastUsage: number | undefined;
  let timer: unknown, running = false, busy = false;
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const all = [...symbols.indices.map(name => ({ name, index: true })), ...symbols.tickers.map(name => ({ name, index: false }))];
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

  // One pass: every read that is due, in parallel; changed() once when anything new arrived. Returns the reads made.
  async function tick(): Promise<string[]> {
    if (busy) return [];
    busy = true;
    const now = deps.now(), made: string[] = [];
    try {
      const reads: Promise<boolean>[] = [];
      const provider = deps.provider();
      const due = deps.demo?.() ? [] : all.filter(s => marketDue(s.name, now, lastMarket.get(s.name), provider, deps.quotas()));
      if (due.length) {
        for (const s of due) lastMarket.set(s.name, now);
        made.push(`markets:${due.map(s => s.name).join(',')}`);
        reads.push(deps.readQuotes(due).then(got => {
          let change = false;
          for (const s of due) if (got[s.name] && !same(got[s.name], state.quotes[s.name])) { state.quotes[s.name] = got[s.name]; change = true; }
          return change;
        }, () => false));
      }
      if (deps.bridge()) {
        if (lastMessages === undefined || now - lastMessages >= MESSAGES_EVERY_MS) {
          lastMessages = now; made.push('messages');
          reads.push(deps.readMessages().then(got => {
            const change = !same(got.items, state.messages) || got.unread !== state.unread;
            state.messages = got.items; state.unread = got.unread;
            return change;
          }, () => false));
        }
        if (lastAgenda === undefined || now - lastAgenda >= AGENDA_EVERY_MS) {
          lastAgenda = now; made.push('agenda');
          reads.push(deps.readAgenda().then(got => { const change = !same(got, state.agenda); state.agenda = got; return change; }, () => false));
        }
        if (lastUsage === undefined || now - lastUsage >= USAGE_EVERY_MS) {
          lastUsage = now; made.push('usage');
          reads.push(deps.readClaude5h().then(got => { const change = got !== state.claude5h; state.claude5h = got; return change; }, () => false));
        }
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
    reset() { lastMarket.clear(); lastMessages = lastAgenda = lastUsage = undefined; state.quotes = {}; },
  };
}
