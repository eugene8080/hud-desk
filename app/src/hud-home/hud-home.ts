// The HUD home page on the glasses (2026-12-11; docs/hud-home/README.md 'Glasses build v1'): the bundled design
// (docs/hud-home/designs/), drawn by the editor's renderer with live data, as four image tiles, with this phone's
// changes to what each slot shows (Settings > HUD home; hud-catalog.ts overrides).
// main.ts owns the page (its screen object, the tile sends, navigation); this controller owns the design, the rail's
// ball, the data and the frames. Eugene's decisions of 2026-12-11: the HUD is the start screen (Settings can start on
// the module list instead), the module rail is the way in (a swipe moves the ball, a click opens that module) and a
// double-click at a module's top level comes back here.
import type { HudDesign, HudRenderer } from './hud-pure.mjs';
import { createHudFeed, providerSymbol, type HudBatteries, type HudFeedDeps, type QuotaLike } from './hud-feed';
import { designMarkets, designNeeds, hudData, withTempUnit, type HudCoding, type HudCodingMessage, type HudEvent, type HudInputs, type HudMessage, type HudQuote, type HudWeather, type MarketEntry } from './hud-data';
import { hudRenderer, renderStyleFrame, softCanvas, type HudCanvas, type HudFrame } from './hud-render';
import { DEFAULT_HUD_STYLE, OFFERED_HUD_STYLES, PREMIUM_HUD_STYLES, hudStyles, type HudStyle, type HudStyleId } from './styles';
import { paintHudJarvisTiles, spinPrismJarvisTile, type HudJarvisState } from './styles/jarvis-panel';
import { hudTextFilter } from './hud-fonts';
import { applyOverrides, bandOrderOf, DEFAULT_HUD_NIGHT_MODE, DEFAULT_HUD_TEXT_SIZE, isHudNightAt, isTickerField, jarvisLookOf, localMinutesOf, parseHudNightMode, parseHudTextSize, textPerspectiveOf, type HudCodeLabel, type HudNames, type HudNightMode, type HudOverrides, type HudTextSize } from './hud-catalog';
import { privateHudStyle, type BandJarvisFrame } from './styles/private-registry';
import { HUD_DESIGN } from './hud-design';

// The start-screen preference: 'off' starts on the module list; anything else (unset included) on the HUD.
export const HUD_START_KEY = 'hud-start';
export const hudStartOn = (saved: string | null | undefined) => saved !== 'off';

// Demo mode shows only invented securities, the ones Markets' Demo source has (app/src/markets-demo.ts; the Finance
// rules ask for demo or synthetic data: a real ticker with an invented price would read as real market data). Each
// index dial and ticker slot of the shown design is mapped, in drawing order, to a Demo security; exchange countdowns
// keep their real exchanges (their hours are facts, not market data). Outside Demo mode nothing is mapped.
// [HUD name, last, change] as markets-demo.ts has them (tests/hud-complications.test.mjs checks they agree).
export const HUD_DEMO_INDICES: [string, number, number][] = [['DEMO500', 5123.4, 18.9], ['DEMOTECH', 18240.6, 146.2], ['DEMOASIA', 7310.8, -38.4]];
export const HUD_DEMO_TICKERS: [string, number, number][] = [
  ['FBKM US', 131.4, 2.66], ['CTSO HK', 18.02, -0.4], ['NWTR US', 42.5, 0.85], ['RLCD US', 24.6, 1.12], ['TLSP US', 9.87, -0.21], ['WWIM LN', 6.214, 0],
];
const demoQuote = ([, last, change]: [string, number, number], index: boolean): HudQuote =>
  ({ ...(!index && { price: last }), changePct: Math.round(change / (last - change) * 10000) / 100 });

// The design as Demo mode draws it: every index and ticker swapped for a Demo one (a ticker's price and change slots
// share their Demo ticker, as they share the real one).
export function demoDesign(design: HudDesign): HudDesign {
  const indexOf = new Map<string, string>(), tickerOf = new Map<string, string>();
  const pick = (map: Map<string, string>, key: string, list: [string, number, number][]) => {
    if (!map.has(key)) map.set(key, list[map.size % list.length][0]);
    return map.get(key)!;
  };
  return { ...design, slots: design.slots.map(s => {
    if (s.field === 'index.move') return { ...s, params: { index: pick(indexOf, s.params.index ?? '', HUD_DEMO_INDICES) } };
    if (isTickerField(s.field)) return { ...s, params: { ticker: pick(tickerOf, s.params.symbol || s.params.ticker || '', HUD_DEMO_TICKERS) } };
    return s;
  }) };
}

// Demo mode (no bridge, no provider): invented values for every standard complication (public repo: no real prices
// or people).
export function hudDemoInputs(now: number, markets: MarketEntry[] = []): Pick<HudInputs, 'quotes' | 'messages' | 'unread' | 'agenda' | 'claude5h' |
  'usage' | 'mailUnread' | 'coding' | 'codingMessages' | 'weather' | 'batteries'> {
  const at = (min: number) => now + min * 60_000;
  const quotes: Record<string, HudQuote> = {
  };
  for (const i of HUD_DEMO_INDICES) quotes[i[0]] = demoQuote(i, true);
  for (const t of HUD_DEMO_TICKERS) quotes[t[0]] = demoQuote(t, false);
  void markets;
  return {
    quotes,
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
    usage: { claude5h: 42, claudeWeek: 61, claudeFable: 18, codex5h: 12, codexWeek: 35, cursorPlan: 54, cursorAuto: 20, cursorApi: 8,
      agyGemini5h: 15, agyGeminiWeek: 30, agyOtherWeek: 22 },
    mailUnread: 12,
    coding: [{ state: 'waiting', ws: 'hud-home', text: 'Approve' }, { state: 'done', ws: 'markets', text: 'Tests pass' }],
    codingMessages: [
      { from: 'atlas', session: 'Data import', text: 'Import skips dupes.' },
      { from: 'beacon', session: 'Retry handling', text: 'Retries pass.' },
      { from: 'tandem', session: 'Keyboard navigation', text: 'Tab order fixed.' },
      { from: 'quartz', session: 'Mobile chart', text: 'Chart fits mobile.' },
    ],
    weather: { temp: 21, feels: 23, humidity: 78, cond: 'cloud', code: 2, wind: 14, rain: 30, sunrise: '06:52', sunset: '17:41' },
    batteries: { glasses: 76, phone: 58 },
  };
}

export type HudReaders = {
  provider(): string;
  quotas(): QuotaLike[];
  // The selected source's quotes for provider symbols (markets-desk quotesFor): { symbol, last, changePct, change, error }.
  quotesFor(symbols: string[], provider: string): Promise<{ symbol: string; last?: number; change?: number; changePct?: number; error?: string }[]>;
  readMessages(fresh?: boolean): Promise<{ items: HudMessage[]; unread: number }>;
  readCodingMessages(live?: boolean): Promise<HudCodingMessage[]>;
  readAgenda(): Promise<HudEvent[] | undefined>;
  readUsage(): Promise<Record<string, number>>;
  readMailUnread(): Promise<number | null>;
  readCoding(): Promise<HudCoding[] | null>;
  readWeather(): Promise<HudWeather | null>;
  readBatteries(): Promise<HudBatteries>;
};

export type HudHomeDeps = {
  now(): number;
  offsetMinutes(): number;
  modules(): string[];
  active(): string;
  bridge(): boolean;
  messagesAvailable?(): boolean;
  mailAvailable?(): boolean;
  phoneMessages?(): boolean;
  phoneMail?(): boolean;
  foreground?: HudFeedDeps['foreground'];
  waitForChanges?: HudFeedDeps['waitForChanges'];
  canWait?: HudFeedDeps['canWait'];
  demo(): boolean;
  inkLevel(): number;
  canvas(): HudCanvas | null;
  readers: HudReaders;
  // The data changed or the minute turned: main.ts repaints if the HUD is on the glasses.
  changed(): void;
  log?(line: string): void;
  setTimer?: HudFeedDeps['setTimer'];
  clearTimer?: HudFeedDeps['clearTimer'];
  // The weather unit chosen on the phone (temperature slots take a Fahrenheit range with 'f').
  tempUnit?(): 'c' | 'f';
  motion?(): import('../imu').MotionOffset | undefined;
};

// A quote as the HUD reads it: the price and the change in percent (worked out from the change when only that came).
export function hudQuote(q: { last?: number; change?: number; changePct?: number; error?: string } | undefined): HudQuote | undefined {
  if (!q || q.error || typeof q.last !== 'number' || !Number.isFinite(q.last)) return undefined;
  let pct = q.changePct;
  if ((typeof pct !== 'number' || !Number.isFinite(pct)) && typeof q.change === 'number' && q.last - q.change !== 0) pct = q.change / (q.last - q.change) * 100;
  return { price: q.last, ...(typeof pct === 'number' && Number.isFinite(pct) && { changePct: pct }) };
}

export function createHudHome(deps: HudHomeDeps, styleIds?: readonly HudStyleId[]) {
  // The design is validated by the renderer itself (an invalid file fails here, at start, not on the glasses).
  const bootstrap = hudRenderer(HUD_DESIGN as HudDesign);
  const hud: HudRenderer = hudRenderer(bootstrap.validateDesign(HUD_DESIGN));
  const textFilter = hudTextFilter(Object.values(hud.FONTS));
  const installed = hudStyles(hud, styleIds ?? [...OFFERED_HUD_STYLES, ...PREMIUM_HUD_STYLES]);
  const released = styleIds ? installed : installed.slice(0, OFFERED_HUD_STYLES.length);
  const releasedIds = new Set(released.map(s => s.id));
  let available = released;
  const overridesOf = new Map<HudStyleId, HudOverrides>(installed.map(s => [s.id, {}]));
  let current: HudStyle = available.find(s => s.id === DEFAULT_HUD_STYLE) ?? available[0];
  let design = current.design;
  let textSize: HudTextSize = DEFAULT_HUD_TEXT_SIZE;
  let names: HudNames = 'full';
  let codeLabel: HudCodeLabel = 'workspace';
  let nightMode: HudNightMode = DEFAULT_HUD_NIGHT_MODE;
  let ball = 0;
  let fallback: HudCanvas | null = null;

  const feed = createHudFeed({
    now: deps.now,
    // Demo mode reads nothing (its values are invented, hudDemoInputs); the feed still runs the minute clock.
    bridge: () => !deps.demo() && deps.bridge(),
    messagesAvailable: deps.messagesAvailable ? () => !deps.demo() && deps.messagesAvailable!() : undefined,
    mailAvailable: deps.mailAvailable ? () => !deps.demo() && deps.mailAvailable!() : undefined,
    phoneMessages: deps.phoneMessages ? () => !deps.demo() && deps.phoneMessages!() : undefined,
    phoneMail: deps.phoneMail ? () => !deps.demo() && deps.phoneMail!() : undefined,
    foreground: deps.foreground,
    waitForChanges: deps.waitForChanges,
    canWait: deps.canWait,
    demo: deps.demo,
    provider: () => deps.readers.provider(),
    quotas: () => deps.readers.quotas(),
    markets: () => designMarkets(design),
    needs: () => {
      const n = designNeeds(design);
      if (deps.waitForChanges) {
        const modules = deps.modules();
        n.messages &&= modules.includes('chat');
        n.mail &&= modules.includes('email');
      }
      return nightMode === 'auto' ? { ...n, weather: true } : n;
    },
    async readQuotes(entries) {
      const provider = deps.readers.provider();
      const asked = entries.map(m => ({ ...m, symbol: providerSymbol(m.name, provider, m.index, m.params) })).filter(m => m.symbol);
      if (!asked.length) return {};
      const rows = await deps.readers.quotesFor([...new Set(asked.map(m => m.symbol!))], provider);
      const out: Record<string, HudQuote> = {};
      for (const m of asked) {
        const q = hudQuote(rows.find(row => row.symbol === m.symbol));
        if (q) out[m.name] = q;
      }
      return out;
    },
    readMessages: fresh => deps.readers.readMessages(fresh),
    readCodingMessages: live => deps.readers.readCodingMessages(live),
    readAgenda: () => deps.readers.readAgenda(),
    readUsage: () => deps.readers.readUsage(),
    readMailUnread: () => deps.readers.readMailUnread(),
    readCoding: () => deps.readers.readCoding(),
    readWeather: () => deps.readers.readWeather(),
    readBatteries: () => deps.readers.readBatteries(),
    changed: deps.changed,
    log: deps.log,
    setTimer: deps.setTimer,
    clearTimer: deps.clearTimer,
  });

  // The design as drawn now: Demo mode's invented securities in place of the real ones.
  const shown = () => (deps.demo() ? demoDesign(design) : design);
  const clampBall = () => { const n = deps.modules().length; ball = n ? Math.max(0, Math.min(n - 1, ball)) : 0; };
  const nightState = (inp?: HudInputs) => {
    const w = inp ? inp.weather : (deps.demo() ? hudDemoInputs(deps.now()).weather : feed.state.weather);
    return isHudNightAt({
      mode: nightMode,
      nowMin: localMinutesOf(deps.now(), deps.offsetMinutes()),
      sunrise: w?.sunrise,
      sunset: w?.sunset,
    });
  };

  function inputs(): HudInputs {
    const now = deps.now(), modules = deps.modules();
    clampBall();
    const active = modules.indexOf(deps.active());
    const baseInputs: HudInputs = { now, offsetMinutes: deps.offsetMinutes(), modules, ball, textFilter, names, codeLabel, ...(active >= 0 && { active }) };
    if (deps.demo()) {
      const demo = hudDemoInputs(now, designMarkets(shown()));
      const f = (c?: number) => (c === undefined ? c : Math.round(c * 9 / 5 + 32));
      if (deps.tempUnit?.() === 'f' && demo.weather) demo.weather = { ...demo.weather, unit: 'f', temp: f(demo.weather.temp), feels: f(demo.weather.feels) };
      return { ...baseInputs, ...demo };
    }
    const s = feed.state;
    const msgUp = deps.messagesAvailable ? deps.messagesAvailable() : deps.bridge();
    const mailUp = deps.mailAvailable ? deps.mailAvailable() : deps.bridge();
    return { ...baseInputs, quotes: s.quotes, weather: s.weather, batteries: s.batteries,
      ...(msgUp && { messages: s.messages, unread: s.unread }),
      ...(mailUp && { mailUnread: s.mailUnread ?? undefined }),
      ...(deps.bridge() && { codingMessages: s.codingMessages, agenda: s.agenda, usage: s.usage,
        coding: s.coding ?? undefined }) };
  }

  // The caller saves the choice and redraws after the style's overrides take effect.
  function setStyle(id: HudStyleId) {
    const next = available.find(s => s.id === id);
    if (!next || next === current) return false;
    current = next;
    design = applyOverrides(current.design, overridesOf.get(current.id) ?? {});
    if (feed.running()) { feed.syncLive(); void feed.tick(); }
    return true;
  }

  return {
    // What the HUD shows now (2026-12-18): Ask AI on the HUD home reads it (main.ts, app/src/ask-ai.ts hudInputLines).
    snapshot: (): HudInputs => inputs(),
    // The active style's default layout (its slots before this phone's overrides).
    get base() { return current.design; },
    design: () => design,
    styles: () => available,
    installedStyles: () => installed,
    premiumStyles: () => installed.filter(s => !releasedIds.has(s.id)),
    setUnlockedPremiumStyles(ids: readonly HudStyleId[]) {
      const unlocked = new Set(ids);
      available = [
        ...released,
        ...installed.filter(s => !releasedIds.has(s.id) && unlocked.has(s.id)),
      ];
      return !available.includes(current) && setStyle(DEFAULT_HUD_STYLE);
    },
    style: () => current,
    names: () => names,
    codeLabel: () => codeLabel,
    setNames(next: HudNames) { names = next; },
    setCodeLabel(next: HudCodeLabel) { codeLabel = next; },
    textSize: () => textSize,
    setTextSize(next: HudTextSize) {
      const clean = parseHudTextSize(next);
      if (clean === textSize) return false;
      textSize = clean;
      return true;
    },
    nightMode: () => nightMode,
    setNightMode(next: HudNightMode) {
      const clean = parseHudNightMode(next);
      if (clean === nightMode) return false;
      nightMode = clean;
      if (clean === 'auto' && feed.running()) void feed.tick();
      return true;
    },
    isNight: () => nightState().night,
    setStyle,
    overridesFor: (id: HudStyleId) => overridesOf.get(id) ?? {},
    // A style's overrides (loaded at start, or the phone's change); the active style redraws with them.
    setOverridesFor(id: HudStyleId, next: HudOverrides) {
      overridesOf.set(id, next);
      if (id === current.id) {
        design = applyOverrides(current.design, next);
        if (feed.running()) { feed.syncLive(); void feed.tick(); }
      }
    },
    hud,
    feed,
    inputs,
    shownDesign: () => withTempUnit(shown(), deps.tempUnit?.() ?? 'c'),
    data: () => hudData(shown(), inputs()),
    overrides: () => overridesOf.get(current.id) ?? {},
    // The active style's changes (already checked: hud-catalog parseOverrides / checkOverride). The next tick reads
    // what the new fields need; the caller redraws.
    setOverrides(next: HudOverrides) { this.setOverridesFor(current.id, next); },
    ball: () => { clampBall(); return ball; },
    // The ball on the module on screen last (the HUD opens with the ball where the user left).
    resetBall() { const i = deps.modules().indexOf(deps.active()); ball = i >= 0 ? i : 0; },
    // Ring swipes and Tab / Shift+Tab wrap through the offered modules. Return true when the ball moves.
    cycleBall(step: -1 | 1) {
      const n = deps.modules().length;
      const before = this.ball();
      if (n > 1) ball = (before + step + n) % n;
      return ball !== before;
    },
    ballModule: () => deps.modules()[(clampBall(), ball)],
    bandOrder: () => bandOrderOf(overridesOf.get(current.id)),
    jarvisLook: () => jarvisLookOf(overridesOf.get(current.id)),
    spinPrismIris(tile: readonly number[], state: HudJarvisState, userLevel: number, irisFrame: number) {
      return spinPrismJarvisTile(tile, state, { night: nightState().night, userLevel, irisFrame });
    },
    paintJarvis(baseTiles: readonly (readonly number[])[], state: HudJarvisState, progress?: number,
      userLevel = deps.inkLevel(), crisp = false, irisFrame?: number, idleAnimated?: boolean, standbyLabel?: string,
      standbyShort?: string): number[][] {
      const canvas = deps.canvas();
      const inp = inputs();
      const ov = overridesOf.get(current.id);
      return paintHudJarvisTiles(baseTiles, canvas?.ctx, current.id, state, {
        night: nightState(inp).night,
        design: shown(),
        textSize,
        perspective: textPerspectiveOf(ov),
        bandOrder: bandOrderOf(ov),
        jarvisLook: jarvisLookOf(ov),
        userLevel,
        crisp,
        progress,
        ...(irisFrame !== undefined && { irisFrame }),
        ...(idleAnimated !== undefined && { idleAnimated }),
        ...(standbyLabel !== undefined && { standbyLabel }),
        ...(standbyShort !== undefined && { standbyShort }),
      });
    },
    renderFastBox(opts: {
      jarvis: Omit<BandJarvisFrame, 'look'> & { look?: BandJarvisFrame['look'] };
      orbX?: number;
      orbTrail?: [number, number][];
      numbered?: boolean;
      userLevel?: number;
      crisp?: boolean;
    }): number[] {
      let canvas = deps.canvas();
      if (!canvas) canvas = fallback ??= softCanvas();
      const inp = inputs();
      const ov = overridesOf.get(current.id);
      const dataNow = hudData(withTempUnit(shown(), deps.tempUnit?.() ?? 'c'), inp);
      const bands = privateHudStyle(current.id)?.bands;
      if (!bands) throw new Error('Active HUD style has no fast image band');
      return bands.renderFast(canvas, {
        hud,
        order: bandOrderOf(ov),
        modules: Array.isArray(dataNow.modules) ? (dataNow.modules as string[]) : [],
        active: typeof dataNow.module === 'number' ? dataNow.module : 0,
        ball: typeof dataNow.ball === 'number' ? dataNow.ball : 0,
        orbX: opts.orbX,
        orbTrail: opts.orbTrail,
        numbered: opts.numbered,
        jarvis: { look: opts.jarvis.look ?? jarvisLookOf(ov), ...opts.jarvis },
        night: nightState(inp).night,
        crisp: opts.crisp,
        textSize,
        userLevel: opts.userLevel ?? deps.inkLevel(),
        inkHex: current.design.global.ink,
      });
    },
    previewStyle(id: HudStyleId): HudFrame | null {
      const target = installed.find(s => s.id === id);
      if (!target) return null;
      let canvas = deps.canvas();
      if (!canvas) canvas = fallback ??= softCanvas();
      const now = deps.now();
      const modules = deps.modules();
      clampBall();
      const active = modules.indexOf(deps.active());
      const demoBase = demoDesign(target.design);
      const drawn = withTempUnit(demoBase, deps.tempUnit?.() ?? 'c');
      const demo = hudDemoInputs(now, designMarkets(drawn));
      if (deps.tempUnit?.() === 'f' && demo.weather) {
        const f = (c?: number) => (c === undefined ? c : Math.round(c * 9 / 5 + 32));
        demo.weather = { ...demo.weather, unit: 'f', temp: f(demo.weather.temp), feels: f(demo.weather.feels) };
      }
      const inp: HudInputs = { now, offsetMinutes: deps.offsetMinutes(), modules, ball: 0, textFilter, names, codeLabel, ...(active >= 0 && { active }), ...demo };
      const ov = overridesOf.get(id);
      return renderStyleFrame(target, hud, canvas, drawn, hudData(drawn, inp), {
        bridge: true, demo: true, userLevel: 15, now: deps.now,
        perspective: textPerspectiveOf(ov),
        bandOrder: bandOrderOf(ov),
        jarvisLook: jarvisLookOf(ov),
        textSize,
        night: nightState(inp).night,
        crisp: false,
      });
    },
    frame(userLevel = deps.inkLevel(), crisp = false): HudFrame {
      let canvas = deps.canvas();
      if (!canvas) canvas = fallback ??= softCanvas();
      // Demo mode draws its invented data as if a bridge answered (the Demo bridge has every module).
      const inp = inputs();
      const ov = overridesOf.get(current.id);
      const drawn = withTempUnit(shown(), deps.tempUnit?.() ?? 'c');
      return renderStyleFrame(current, hud, canvas, drawn, hudData(drawn, inp), {
        bridge: deps.demo() || deps.bridge(), demo: deps.demo(), userLevel, now: deps.now,
        perspective: textPerspectiveOf(ov),
        bandOrder: bandOrderOf(ov),
        jarvisLook: jarvisLookOf(ov),
        textSize,
        night: nightState(inp).night,
        crisp,
        motion: privateHudStyle(current.id)?.motion ? deps.motion?.() : undefined,
      });
    },
    // The minute clock and the reads run only while the HUD is on screen (Demo mode: the clock only).
    start() { feed.start(); },
    stop() { feed.stop(); },
  };
}
export type HudHome = ReturnType<typeof createHudHome>;
export type { HudCanvas, HudEvent, HudMessage, HudWeather, HudBatteries };
