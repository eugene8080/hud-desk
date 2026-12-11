// The HUD home page on the glasses (2026-12-11; docs/hud-home/README.md 'Glasses build v1'): the v1 design
// (docs/hud-home/designs/v1-investor.json), drawn by the editor's renderer with live data, as four image tiles.
// main.ts owns the page (its screen object, the tile sends, navigation); this controller owns the design, the rail's
// ball, the data and the frames. Eugene's decisions of 2026-12-11: the HUD is the start screen (Settings can start on
// the module list instead), the module rail is the way in (a swipe moves the ball, a click opens that module) and a
// double-click at a module's top level comes back here.
import type { HudDesign, HudRenderer } from './hud-pure.mjs';
import { createHudFeed, providerSymbol, type HudFeedDeps, type QuotaLike } from './hud-feed';
import { designSymbols, hudData, type HudEvent, type HudInputs, type HudMessage, type HudQuote } from './hud-data';
import { hudRenderer, renderHudFrame, softCanvas, type HudCanvas, type HudFrame } from './hud-render';
import { HUD_V1_DESIGN } from './v1-design';

// The start-screen preference: 'off' starts on the module list; anything else (unset included) on the HUD.
export const HUD_START_KEY = 'hud-start';
export const hudStartOn = (saved: string | null | undefined) => saved !== 'off';

// Demo mode (no bridge, no provider): invented values for every v1 slot (public repo: no real prices or people).
export function hudDemoInputs(now: number): Pick<HudInputs, 'quotes' | 'messages' | 'unread' | 'agenda' | 'claude5h'> {
  const at = (min: number) => now + min * 60_000;
  return {
    quotes: {
      SPX: { changePct: 0.42 }, NDX: { changePct: 0.87 }, HSI: { changePct: -0.63 },
      NVDA: { price: 131.2, changePct: 1.84 }, '0700.HK': { price: 412.6, changePct: -0.9 },
    },
    messages: [
      { from: 'Alex', text: 'Still on for lunch tomorrow?' },
      { from: 'Priya', text: 'Sent the deck, see page 4' },
      { from: 'Ops', text: 'Build 412 passed' },
    ],
    unread: 5,
    agenda: [
      { title: 'Design review', startAt: at(28), endAt: at(58) },
      { title: 'Supplier call', startAt: at(118), endAt: at(178) },
    ],
    claude5h: 42,
  };
}

export type HudReaders = {
  provider(): string;
  quotas(): QuotaLike[];
  // The selected source's quotes for provider symbols (markets-desk quotesFor): { symbol, last, changePct, change, error }.
  quotesFor(symbols: string[], provider: string): Promise<{ symbol: string; last?: number; change?: number; changePct?: number; error?: string }[]>;
  readMessages(): Promise<{ items: HudMessage[]; unread: number }>;
  readAgenda(): Promise<HudEvent[]>;
  readClaude5h(): Promise<number | null>;
};

export type HudHomeDeps = {
  now(): number;
  offsetMinutes(): number;
  modules(): string[];
  active(): string;
  bridge(): boolean;
  demo(): boolean;
  inkLevel(): number;
  canvas(): HudCanvas | null;
  readers: HudReaders;
  // The data changed or the minute turned: main.ts repaints if the HUD is on the glasses.
  changed(): void;
  log?(line: string): void;
  setTimer?: HudFeedDeps['setTimer'];
  clearTimer?: HudFeedDeps['clearTimer'];
};

// A quote as the HUD reads it: the price and the change in percent (worked out from the change when only that came).
export function hudQuote(q: { last?: number; change?: number; changePct?: number; error?: string } | undefined): HudQuote | undefined {
  if (!q || q.error || typeof q.last !== 'number' || !Number.isFinite(q.last)) return undefined;
  let pct = q.changePct;
  if ((typeof pct !== 'number' || !Number.isFinite(pct)) && typeof q.change === 'number' && q.last - q.change !== 0) pct = q.change / (q.last - q.change) * 100;
  return { price: q.last, ...(typeof pct === 'number' && Number.isFinite(pct) && { changePct: pct }) };
}

export function createHudHome(deps: HudHomeDeps) {
  // The design is validated by the renderer itself (an invalid file fails here, at start, not on the glasses).
  const bootstrap = hudRenderer(HUD_V1_DESIGN as HudDesign);
  const design: HudDesign = bootstrap.validateDesign(HUD_V1_DESIGN);
  const hud: HudRenderer = hudRenderer(design);
  const symbols = designSymbols(design);
  let ball = 0;
  let fallback: HudCanvas | null = null;

  const feed = createHudFeed({
    now: deps.now,
    // Demo mode reads nothing (its values are invented, hudDemoInputs); the feed still runs the minute clock.
    bridge: () => !deps.demo() && deps.bridge(),
    demo: deps.demo,
    provider: () => deps.readers.provider(),
    quotas: () => deps.readers.quotas(),
    async readQuotes(names) {
      if (deps.demo()) return {};
      const provider = deps.readers.provider();
      const asked = names.map(n => ({ ...n, symbol: providerSymbol(n.name, provider, n.index) })).filter(n => n.symbol);
      if (!asked.length) return {};
      const rows = await deps.readers.quotesFor(asked.map(n => n.symbol!), provider);
      const out: Record<string, HudQuote> = {};
      for (const n of asked) {
        const q = hudQuote(rows.find(row => row.symbol === n.symbol));
        if (q) out[n.name] = q;
      }
      return out;
    },
    readMessages: () => deps.readers.readMessages(),
    readAgenda: () => deps.readers.readAgenda(),
    readClaude5h: () => deps.readers.readClaude5h(),
    changed: deps.changed,
    log: deps.log,
    setTimer: deps.setTimer,
    clearTimer: deps.clearTimer,
  }, symbols);

  const clampBall = () => { const n = deps.modules().length; ball = n ? Math.max(0, Math.min(n - 1, ball)) : 0; };

  function inputs(): HudInputs {
    const now = deps.now(), modules = deps.modules();
    clampBall();
    const active = modules.indexOf(deps.active());
    const base: HudInputs = { now, offsetMinutes: deps.offsetMinutes(), modules, ball, ...(active >= 0 && { active }) };
    if (deps.demo()) return { ...base, ...hudDemoInputs(now) };
    const s = feed.state;
    return { ...base, quotes: s.quotes, messages: s.messages, unread: s.unread, agenda: s.agenda, claude5h: s.claude5h };
  }

  return {
    design,
    hud,
    feed,
    inputs,
    data: () => hudData(design, inputs()),
    ball: () => { clampBall(); return ball; },
    // The ball on the module on screen last (the HUD opens with the ball where the user left).
    resetBall() { const i = deps.modules().indexOf(deps.active()); ball = i >= 0 ? i : 0; },
    // One step along the rail; it stops at the ends (the rail is a line, not a ring). true: it moved.
    moveBall(step: number) {
      const before = this.ball();
      ball = before + Math.sign(step);
      clampBall();
      return ball !== before;
    },
    // Tab on the HUD: the next module, wrapping (as Tab cycles modules on a list).
    cycleBall() { const n = deps.modules().length; if (n) ball = (this.ball() + 1) % n; },
    ballModule: () => deps.modules()[(clampBall(), ball)],
    frame(): HudFrame {
      let canvas = deps.canvas();
      if (!canvas) canvas = fallback ??= softCanvas();
      // Demo mode draws its invented data as if a bridge answered (the Demo bridge has every module).
      return renderHudFrame(hud, canvas, design, hudData(design, inputs()), deps.demo() || deps.bridge(), deps.inkLevel(), deps.now);
    },
    // The minute clock and the reads run only while the HUD is on screen (Demo mode: the clock only).
    start() { feed.start(); },
    stop() { feed.stop(); },
  };
}
export type HudHome = ReturnType<typeof createHudHome>;
export type { HudCanvas, HudEvent, HudMessage };
