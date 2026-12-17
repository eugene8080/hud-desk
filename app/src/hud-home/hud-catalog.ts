// What a HUD home slot can show, and the phone's changes to the bundled design (2026-12-11, worker
// hud-complications; Eugene after his G2 check of 1.0.275: "when I go to settings there's no way to change these
// complications. I want to be able to swap the stocks or change the stock exchange"). Pure: no DOM, clock or network.
//
// - FIELD_GROUPS: the fields the app fills (and the ones not available yet, listed greyed on the phone).
// - fieldsForKind(): the fields a slot kind can draw (the renderer's own KINDS[kind].accepts types).
// - INDICES: index.move choices with each source's symbol (null: the source cannot give it).
// - Overrides: per-phone changes over the design, keyed by slot id: { field, params }. Only field and params change;
//   position, size, look and mirror partner stay the design's, so a mirror pair keeps its layout but each side
//   shows its own field.
import { EXCHANGE_IDS, isExchange, type ExchangeId } from './exchanges';
import { privateHudStyles } from './styles/private-registry';
import type { HudDesign, HudRenderer, HudSlot } from './hud-pure.mjs';

// ---- Fields ----
// The fields HUD Desk fills, in the phone's order. The usage meters come from the bridge's /api/usage (the Coding
// Usage page's data), the counts from the Messaging and Email lists and the Coding session list.
export const FILLABLE_FIELDS = [
  'time.clock', 'date',
  'market.open', 'market.close', 'index.move', 'ticker.price', 'ticker.change', 'ticker.quote',
  'claude.5h', 'claude.week', 'claude.fable', 'codex.5h', 'codex.week', 'cursor.plan', 'cursor.auto', 'cursor.api',
  'agy.gemini.5h', 'agy.gemini.week', 'agy.other.week',
  'messages.unread', 'mail.unread', 'coding.waiting', 'coding.done', 'meeting.in', 'meeting.title',
  'feed.messages', 'feed.codingMessages', 'feed.agenda', 'feed.coding', 'day.rose',
  'weather.temp', 'weather.feels', 'weather.humidity', 'weather.cond', 'weather.summary', 'weather.cluster', 'weather.wind', 'weather.rain', 'sun.next', 'sun.progress',
  'battery.glasses', 'battery.phone',
] as const;
export const isTickerField = (field: string) => field === 'ticker.price' || field === 'ticker.change' || field === 'ticker.quote';
// The standard complications are the same for every design (Eugene, 2026-12-11: "we should always be able to select
// standard things no matter the style we choose"); only the slot's kind filters them. A field this phone cannot
// fill (no battery API in its WebView) is passed in `unavailable` and listed greyed.
export const NOT_YET_FIELDS = [] as readonly string[];
export type FillableField = typeof FILLABLE_FIELDS[number];
const FILLABLE = new Set<string>(FILLABLE_FIELDS);
export const isFillable = (field: string) => FILLABLE.has(field) || privateHudStyles.some(style => style.fields?.some(item => item.id === field));

// The fields a kind can draw: the renderer's field types against KINDS[kind].accepts. modules: only the rail.
export function fieldsForKind(hud: HudRenderer, kind: string, unavailable: ReadonlySet<string> = new Set()): { field: string; available: boolean }[] {
  const accepts = (hud.KINDS[kind] as { accepts?: string[] } | undefined)?.accepts ?? [];
  const fits = (id: string) => !!hud.FIELD[id] && accepts.includes(hud.FIELD[id].type);
  return [...FILLABLE_FIELDS.filter(fits).map(field => ({ field, available: !unavailable.has(field) })),
    ...NOT_YET_FIELDS.filter(fits).map(field => ({ field, available: false }))];
}

export type WeatherClusterArea = readonly [number, number, number, number];
// Actual space in the rendered design. Many readouts share a row or a projected plane, so the
// nominal slot width alone does not establish room for two lines. Vector Ledger uses the Investor design.
const CLUSTER_AREAS: Record<string, Record<string, WeatherClusterArea>> = {
  Investor: { time: [66, 2, 118, 19], nyse: [460, 2, 512, 19], nvda: [15, 135, 85, 156], tcnt: [491, 135, 561, 156] },
  'Capital Maven': { time: [16, 2, 68, 19], nyse: [496, 2, 548, 19],
    stk_1: [496, 29, 566, 52], stk_2: [496, 58, 566, 81], stk_3: [496, 87, 566, 110],
    stk_4: [496, 116, 566, 139], stk_5: [496, 145, 566, 168], stk_6: [496, 174, 566, 197] },
  'Archival Index': { time: [46, 19, 98, 36] },
  'Smoked Optics': { clock: [34, 19, 86, 36] },
  'Phosphor Strata': { clock: [47, 16, 125, 38], 'meeting-title': [448, 16, 529, 35] },
  'Veil Meridian': { time: [262, 12, 314, 29] },
  'Prism Chassis': { time: [24, 20, 76, 37] },
};
export const weatherClusterArea = (design: HudDesign, slot: HudSlot): WeatherClusterArea | undefined =>
  slot.kind === 'readout' ? CLUSTER_AREAS[design.name]?.[slot.id] : undefined;

export function fieldsForSlot(hud: HudRenderer, design: HudDesign, slot: HudSlot, unavailable?: ReadonlySet<string>, styleId?: string) {
  const fields = fieldsForKind(hud, slot.kind, unavailable);
  const accepts = (hud.KINDS[slot.kind] as { accepts?: string[] } | undefined)?.accepts ?? [];
  for (const field of privateHudStyles.find(style => style.id === styleId)?.fields ?? []) {
    if (accepts.includes(field.type)) fields.push({ field: field.id, available: !unavailable?.has(field.id) });
  }
  return fields.filter(({ field }) => field !== 'weather.cluster' || weatherClusterArea(design, slot));
}

// ---- Indices ----
export type IndexInfo = { id: string; name: string; exchange: ExchangeId; bloomberg: string; fmp: string | null; twelve: string | null };
// Twelve Data's free plan lists few indices; only the US ones are offered for it (others are marked on the phone and
// dim on the glasses). FMP forms are Yahoo-style caret symbols; Bloomberg's are yellow-key forms.
export const INDICES: IndexInfo[] = [
  { id: 'SPX', name: 'S&P 500', exchange: 'NYSE', bloomberg: 'SPX Index', fmp: '^GSPC', twelve: 'SPX' },
  { id: 'NDX', name: 'Nasdaq 100', exchange: 'NASDAQ', bloomberg: 'NDX Index', fmp: '^NDX', twelve: 'NDX' },
  { id: 'DJI', name: 'Dow Jones Industrial Average', exchange: 'NYSE', bloomberg: 'INDU Index', fmp: '^DJI', twelve: 'DJI' },
  { id: 'RTY', name: 'Russell 2000', exchange: 'NYSE', bloomberg: 'RTY Index', fmp: '^RUT', twelve: 'RUT' },
  { id: 'VIX', name: 'VIX', exchange: 'NYSE', bloomberg: 'VIX Index', fmp: '^VIX', twelve: 'VIX' },
  { id: 'UKX', name: 'FTSE 100', exchange: 'LSE', bloomberg: 'UKX Index', fmp: '^FTSE', twelve: null },
  { id: 'DAX', name: 'DAX', exchange: 'XETRA', bloomberg: 'DAX Index', fmp: '^GDAXI', twelve: null },
  { id: 'CAC', name: 'CAC 40', exchange: 'EURONEXT', bloomberg: 'CAC Index', fmp: '^FCHI', twelve: null },
  { id: 'N225', name: 'Nikkei 225', exchange: 'TSE', bloomberg: 'NKY Index', fmp: '^N225', twelve: null },
  { id: 'HSI', name: 'Hang Seng', exchange: 'HKEX', bloomberg: 'HSI Index', fmp: '^HSI', twelve: null },
  { id: 'HSTECH', name: 'Hang Seng Tech', exchange: 'HKEX', bloomberg: 'HSTECH Index', fmp: null, twelve: null },
  { id: 'CSI300', name: 'CSI 300', exchange: 'SSE', bloomberg: 'SHSZ300 Index', fmp: null, twelve: null },
  { id: 'SHCOMP', name: 'Shanghai Composite', exchange: 'SSE', bloomberg: 'SHCOMP Index', fmp: '000001.SS', twelve: null },
  { id: 'KOSPI', name: 'KOSPI', exchange: 'KRX', bloomberg: 'KOSPI Index', fmp: '^KS11', twelve: null },
  { id: 'AS51', name: 'S&P/ASX 200', exchange: 'ASX', bloomberg: 'AS51 Index', fmp: '^AXJO', twelve: null },
  { id: 'TSX', name: 'S&P/TSX Composite', exchange: 'TSX', bloomberg: 'SPTSX Index', fmp: '^GSPTSE', twelve: null },
];
const INDEX = new Map(INDICES.map(i => [i.id, i]));
export const indexInfo = (id: string) => INDEX.get(id.toUpperCase());

// The provider's form of an index id: null when that source cannot give it. Demo mode has its own values.
export function indexSymbol(id: string, provider: string): string | null {
  const info = indexInfo(id);
  if (!info) return null;
  if (provider === 'bloomberg') return info.bloomberg;
  if (provider === 'twelve-data') return info.twelve;
  if (provider === 'fmp' || provider === 'twelve-fmp') return info.fmp;
  return null;
}

// ---- Tickers ----
// A ticker slot's params: ticker (the short name the glasses show), and, when the user chose it on the phone,
// symbol + provider (the exact form that source answered). With another source selected later, the name is mapped.
export function tickerSymbol(params: Record<string, string>, provider: string): string | null {
  if (params.symbol && params.provider === provider) return params.symbol;
  const upper = String(params.ticker ?? '').trim().toUpperCase();
  if (!upper) return null;
  const hk = /^0*(\d+)\.HK$/.exec(upper);
  if (provider === 'bloomberg') {
    const yk = /^(.+) (US|HK|LN|JP|GR|FP|CN|AU|KS|TT|IN|SP)$/.exec(upper);
    if (yk) return `${upper} Equity`;
    if (hk) return `${hk[1]} HK Equity`;
    return `${upper.replace(/\.[A-Z]+$/, '')} US Equity`;
  }
  if (provider === 'twelve-data') return hk ? `${hk[1]}:HKEX` : upper.replace(/ (US|HK)$/, '');
  if (provider === 'fmp' || provider === 'twelve-fmp') {
    const hkKey = /^(\d+) HK$/.exec(upper);
    if (hkKey) return `${hkKey[1].padStart(4, '0')}.HK`;
    return upper.replace(/ US$/, '');
  }
  return null;
}
// The glasses' short name for a source symbol: 'NVDA US Equity' -> 'NVDA US', '700:HKEX' -> '700 HK'.
export function tickerName(symbol: string): string {
  return symbol.trim().replace(/ (Equity|Index|Curncy|Comdty)$/i, '').replace(/:HKEX$/i, ' HK').toUpperCase().slice(0, 12);
}
// The exchange whose hours decide when a ticker moves (its suffix or yellow key).
export function tickerExchange(name: string, symbol = ''): ExchangeId {
  const s = `${name} ${symbol}`.toUpperCase();
  if (/\.HK\b| HK\b|:HKEX/.test(s)) return 'HKEX';
  if (/\.L\b| LN\b/.test(s)) return 'LSE';
  if (/\.T\b| JP\b| JT\b/.test(s)) return 'TSE';
  if (/\.PA\b| FP\b/.test(s)) return 'EURONEXT';
  if (/\.DE\b| GR\b| GY\b/.test(s)) return 'XETRA';
  if (/\.SS\b| CH\b/.test(s)) return 'SSE';
  if (/\.SZ\b/.test(s)) return 'SZSE';
  if (/\.AX\b| AU\b/.test(s)) return 'ASX';
  if (/\.TO\b| CN\b/.test(s)) return 'TSX';
  if (/\.SI\b| SP\b/.test(s)) return 'SGX';
  if (/\.NS\b| IN\b/.test(s)) return 'NSE';
  if (/\.KS\b| KS\b/.test(s)) return 'KRX';
  if (/\.TW\b| TT\b/.test(s)) return 'TWSE';
  return 'NYSE';
}

// ---- Overrides ----
// Per-style text perspective setting (for styles with angled blades or curved arcs: Prism Chassis, Veil Meridian).
// Stored alongside the style's slot overrides under the reserved '_perspective' key; default is 'full' (concept look).
export type TextPerspective = 'off' | 'subtle' | 'full';
export const TEXT_PERSPECTIVES: readonly TextPerspective[] = ['off', 'subtle', 'full'];
export const DEFAULT_TEXT_PERSPECTIVE: TextPerspective = 'full';
export const TEXT_PERSPECTIVE_OVERRIDE_KEY = '_perspective';
export function parseTextPerspective(value: unknown): TextPerspective | null {
  return value === 'off' || value === 'subtle' || value === 'full' ? value : null;
}

// Per-style two-band HUD options: band order (Fast top vs Slow top) and Jarvis presence look.
// Stored alongside slot overrides under reserved '_bandOrder' and '_jarvisLook' keys.
export type HudBandOrder = 'fast-top' | 'slow-top';
export const HUD_BAND_ORDERS: readonly HudBandOrder[] = ['fast-top', 'slow-top'];
export const DEFAULT_HUD_BAND_ORDER: HudBandOrder = 'fast-top';
export const BAND_ORDER_OVERRIDE_KEY = '_bandOrder';
export function parseHudBandOrder(value: unknown): HudBandOrder | null {
  return value === 'fast-top' || value === 'slow-top' ? value : null;
}

export type HudJarvisLook = 'iris' | 'gyro' | 'wave';
export const HUD_JARVIS_LOOKS: readonly HudJarvisLook[] = ['iris', 'gyro', 'wave'];
export const DEFAULT_HUD_JARVIS_LOOK: HudJarvisLook = 'iris';
export const JARVIS_LOOK_OVERRIDE_KEY = '_jarvisLook';
export function parseHudJarvisLook(value: unknown): HudJarvisLook | null {
  return value === 'iris' || value === 'gyro' || value === 'wave' ? value : null;
}

// One phone-wide HUD small-text size preference applying across every HUD style (Eugene, 2026-12-13).
// Normal (1.0) preserves every style's exact baseline pixels; Large (1.15) and Larger (1.30) enlarge small text only.
export type HudTextSize = 'normal' | 'large' | 'larger';
export const HUD_TEXT_SIZES: readonly HudTextSize[] = ['normal', 'large', 'larger'];
export const DEFAULT_HUD_TEXT_SIZE: HudTextSize = 'normal';
export const HUD_TEXT_SIZE_KEY = 'hud-text-size';
export const HUD_TEXT_SIZE_SCALE: Record<HudTextSize, number> = { normal: 1, large: 1.15, larger: 1.3 };
export function parseHudTextSize(value: unknown): HudTextSize {
  return value === 'large' || value === 'larger' ? value : DEFAULT_HUD_TEXT_SIZE;
}
export function hudTextSizeScale(size?: HudTextSize): number {
  return size === 'large' ? HUD_TEXT_SIZE_SCALE.large : size === 'larger' ? HUD_TEXT_SIZE_SCALE.larger : 1;
}

export type HudNames = 'full' | 'initials';
export type HudCodeLabel = 'workspace' | 'session';
export const HUD_NAMES_KEY = 'hud-chat-code-names';
export const HUD_CODE_LABEL_KEY = 'hud-code-label';
export const parseHudNames = (value: unknown): HudNames => value === 'initials' ? 'initials' : 'full';
export const parseHudCodeLabel = (value: unknown): HudCodeLabel => value === 'session' ? 'session' : 'workspace';

// One phone-wide HUD night mode preference applying across every HUD style (Eugene, 2026-12-13).
// 'off' keeps day fills/glows (default); 'on' strips panel fills/washes/grain/glows to L0 and draws thin outlines;
// 'auto' activates between local sunset and sunrise (from Open-Meteo weather place) or 19:00-07:00 phone time.
export type HudNightMode = 'off' | 'on' | 'auto';
export const HUD_NIGHT_MODES: readonly HudNightMode[] = ['off', 'on', 'auto'];
export const DEFAULT_HUD_NIGHT_MODE: HudNightMode = 'off';
export const HUD_NIGHT_MODE_KEY = 'hud-night-mode';
export const HUD_NIGHT_FALLBACK_START_MIN = 19 * 60;
export const HUD_NIGHT_FALLBACK_END_MIN = 7 * 60;

export function parseHudNightMode(value: unknown): HudNightMode {
  return value === 'on' || value === 'auto' ? value : DEFAULT_HUD_NIGHT_MODE;
}
export function parseHmMinutes(hm: string | null | undefined): number | null {
  if (typeof hm !== 'string') return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(hm.trim());
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}
export function localMinutesOf(nowMs: number, offsetMinutes: number): number {
  const total = Math.floor(nowMs / 60_000) + offsetMinutes;
  return ((total % 1440) + 1440) % 1440;
}
export function isHudNightAt(opts: {
  mode: HudNightMode;
  nowMin: number;
  sunrise?: string | null;
  sunset?: string | null;
}): { night: boolean; source: 'off' | 'on' | 'sun' | 'clock' } {
  if (opts.mode === 'off') return { night: false, source: 'off' };
  if (opts.mode === 'on') return { night: true, source: 'on' };
  const min = ((Math.floor(opts.nowMin) % 1440) + 1440) % 1440;
  const sr = parseHmMinutes(opts.sunrise);
  const ss = parseHmMinutes(opts.sunset);
  if (sr !== null && ss !== null && sr !== ss) {
    const night = sr < ss ? (min < sr || min >= ss) : (min >= ss && min < sr);
    return { night, source: 'sun' };
  }
  const night = min >= HUD_NIGHT_FALLBACK_START_MIN || min < HUD_NIGHT_FALLBACK_END_MIN;
  return { night, source: 'clock' };
}

export type SlotOverride = { field: string; params: Record<string, string> };
export type HudOverrides = {
  [id: string]: SlotOverride | TextPerspective | HudBandOrder | HudJarvisLook | undefined;
  _perspective?: TextPerspective;
  _bandOrder?: HudBandOrder;
  _jarvisLook?: HudJarvisLook;
};
export const HUD_OVERRIDES_KEY = 'hud-overrides';
const PARAM = /^[\w.:^ &/+-]{1,40}$/;

const RESERVED_OVERRIDE_KEYS = new Set<string>([TEXT_PERSPECTIVE_OVERRIDE_KEY, BAND_ORDER_OVERRIDE_KEY, JARVIS_LOOK_OVERRIDE_KEY]);

export function slotOverrideOf(overrides: HudOverrides | undefined, id: string): SlotOverride | undefined {
  if (!overrides || RESERVED_OVERRIDE_KEYS.has(id)) return undefined;
  const entry = overrides[id];
  return entry && typeof entry === 'object' ? entry : undefined;
}
export function textPerspectiveOf(overrides: HudOverrides | undefined): TextPerspective {
  return parseTextPerspective(overrides?.[TEXT_PERSPECTIVE_OVERRIDE_KEY]) ?? DEFAULT_TEXT_PERSPECTIVE;
}
export function withTextPerspective(overrides: HudOverrides, next: TextPerspective): HudOverrides {
  const out: HudOverrides = { ...overrides };
  if (next === DEFAULT_TEXT_PERSPECTIVE) delete out[TEXT_PERSPECTIVE_OVERRIDE_KEY];
  else out[TEXT_PERSPECTIVE_OVERRIDE_KEY] = next;
  return out;
}
export function bandOrderOf(overrides: HudOverrides | undefined): HudBandOrder {
  return parseHudBandOrder(overrides?.[BAND_ORDER_OVERRIDE_KEY]) ?? DEFAULT_HUD_BAND_ORDER;
}
export function withBandOrder(overrides: HudOverrides, next: HudBandOrder): HudOverrides {
  const out: HudOverrides = { ...overrides };
  if (next === DEFAULT_HUD_BAND_ORDER) delete out[BAND_ORDER_OVERRIDE_KEY];
  else out[BAND_ORDER_OVERRIDE_KEY] = next;
  return out;
}
export function jarvisLookOf(overrides: HudOverrides | undefined): HudJarvisLook {
  return parseHudJarvisLook(overrides?.[JARVIS_LOOK_OVERRIDE_KEY]) ?? DEFAULT_HUD_JARVIS_LOOK;
}
export function withJarvisLook(overrides: HudOverrides, next: HudJarvisLook): HudOverrides {
  const out: HudOverrides = { ...overrides };
  if (next === DEFAULT_HUD_JARVIS_LOOK) delete out[JARVIS_LOOK_OVERRIDE_KEY];
  else out[JARVIS_LOOK_OVERRIDE_KEY] = next;
  return out;
}

// The params a field takes, defaulted and checked. null: not valid for that field.
export function cleanParams(field: string, params: Record<string, unknown> | undefined): Record<string, string> | null {
  const p = params ?? {};
  const str = (key: string) => (typeof p[key] === 'string' ? String(p[key]).trim() : '');
  if (field === 'market.open' || field === 'market.close') {
    const exchange = str('exchange').toUpperCase() || 'NYSE';
    return isExchange(exchange) ? { exchange } : null;
  }
  if (field === 'index.move') {
    const index = str('index').toUpperCase() || 'SPX';
    return indexInfo(index) ? { index: indexInfo(index)!.id } : null;
  }
  if (isTickerField(field)) {
    const ticker = str('ticker');
    if (!ticker || !PARAM.test(ticker)) return null;
    const out: Record<string, string> = { ticker: ticker.toUpperCase() };
    const symbol = str('symbol'), provider = str('provider');
    if (symbol && provider && PARAM.test(symbol) && /^[a-z-]{2,20}$/.test(provider)) { out.symbol = symbol; out.provider = provider; }
    return out;
  }
  return {};
}

// Stored overrides (JSON) to a clean object: entries for unknown slots, fields the slot's kind cannot draw, fields
// HUD Desk cannot fill and bad params are dropped, so a stored value can never break the HUD.
export function parseOverrides(raw: string | null | undefined, design: HudDesign, hud: HudRenderer): HudOverrides {
  let value: unknown;
  try { value = JSON.parse(raw || '{}'); } catch { return {}; }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: HudOverrides = {};
  for (const [id, entry] of Object.entries(value as Record<string, unknown>)) {
    if (id === TEXT_PERSPECTIVE_OVERRIDE_KEY) {
      const p = parseTextPerspective(entry);
      if (p) out[TEXT_PERSPECTIVE_OVERRIDE_KEY] = p;
      continue;
    }
    if (id === BAND_ORDER_OVERRIDE_KEY) {
      const b = parseHudBandOrder(entry);
      if (b) out[BAND_ORDER_OVERRIDE_KEY] = b;
      continue;
    }
    if (id === JARVIS_LOOK_OVERRIDE_KEY) {
      const j = parseHudJarvisLook(entry);
      if (j) out[JARVIS_LOOK_OVERRIDE_KEY] = j;
      continue;
    }
    const checked = checkOverride(design, hud, id, entry);
    if (checked) out[id] = checked;
  }
  return out;
}
export function checkOverride(design: HudDesign, hud: HudRenderer, id: string, entry: unknown): SlotOverride | null {
  const slot = design.slots.find(s => s.id === id);
  if (!slot || slot.kind === 'modules' || !entry || typeof entry !== 'object') return null;
  const { field, params } = entry as { field?: unknown; params?: unknown };
  if (typeof field !== 'string' || !isFillable(field)) return null;
  if (!fieldsForSlot(hud, design, slot).some(f => f.field === field)) return null;
  const clean = cleanParams(field, params as Record<string, unknown>);
  return clean ? { field, params: clean } : null;
}
export const serializeOverrides = (overrides: HudOverrides) => JSON.stringify(overrides);

// The design as this phone shows it: each overridden slot takes its field and params; nothing else changes.
export function applyOverrides(design: HudDesign, overrides: HudOverrides): HudDesign {
  return { ...design, slots: design.slots.map(s => {
    const o = slotOverrideOf(overrides, s.id);
    return o ? { ...s, field: o.field, params: { ...o.params } } : s;
  }) };
}

// ---- Slot names on the phone ----
// Four bands down (the v1 dials sit at y 28 and 81, the boxes at 145, the bars at 182) and three across.
export type SlotPosition = 'topLeft' | 'top' | 'topRight' | 'upperLeft' | 'upper' | 'upperRight' | 'lowerLeft' | 'lower' | 'lowerRight' |
  'bottomLeft' | 'bottom' | 'bottomRight';
export function slotPosition(slot: Pick<HudSlot, 'x' | 'y'> & Partial<Pick<HudSlot, 'style'>>, w = 576, h = 288): SlotPosition {
  const col = slot.style === 'right' && slot.x > w / 2 ? 2 : slot.x < w / 3 ? 0 : slot.x < 2 * w / 3 ? 1 : 2;
  const row = Math.max(0, Math.min(3, Math.floor(slot.y / (h / 4))));
  return (['topLeft', 'top', 'topRight', 'upperLeft', 'upper', 'upperRight', 'lowerLeft', 'lower', 'lowerRight',
    'bottomLeft', 'bottom', 'bottomRight'] as const)[row * 3 + col];
}
// Optional explicit Settings group id carried on a style's slot (e.g. Prism Chassis' 'rightMiddlePrism').
export const slotGroupOf = (slot: Pick<HudSlot, 'x'> & { group?: unknown }): string | undefined =>
  typeof slot.group === 'string' && slot.group ? slot.group : undefined;
// Unique 1-based numbers for slots that share a named group or (position, kind) pair within one design (e.g. 'Lower left bar 1'..'5').
// Singletons get no entry so unique slots stay plain ('Lower left list', 'Top left dial').
export function slotNumbers(design: HudDesign): Map<string, number> {
  const groups = new Map<string, HudSlot[]>();
  for (const s of design.slots) {
    if (!s.show) continue;
    const grp = slotGroupOf(s);
    const key = grp ? `group:${grp}` : `${slotPosition(s, design.canvas.w, design.canvas.h)}:${s.kind}`;
    const list = groups.get(key) ?? [];
    list.push(s);
    groups.set(key, list);
  }
  const out = new Map<string, number>();
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    list.forEach((s, i) => out.set(s.id, i + 1));
  }
  return out;
}
// Grouped rows for Settings > HUD home: slots sharing a named group or (position, kind) collapse under one heading with
// compact 1..N numbers; singleton mirror partners sit side by side; remaining singletons sit on their own row.
export type SlotRow =
  | { layout: 'group'; position: SlotPosition; kind: string; group?: string; slots: HudSlot[] }
  | { layout: 'pair'; slots: [HudSlot, HudSlot] }
  | { layout: 'single'; slot: HudSlot };
export function slotRows(design: HudDesign): SlotRow[] {
  const shown = design.slots.filter(s => s.show);
  const keyOf = (s: HudSlot) => {
    const grp = slotGroupOf(s);
    return grp ? `group:${grp}` : `${slotPosition(s, design.canvas.w, design.canvas.h)}:${s.kind}`;
  };
  const groups = new Map<string, { position: SlotPosition; kind: string; group?: string; slots: HudSlot[] }>();
  for (const s of shown) {
    const key = keyOf(s);
    const g = groups.get(key);
    if (g) g.slots.push(s);
    else groups.set(key, { position: slotPosition(s, design.canvas.w, design.canvas.h), kind: s.kind, group: slotGroupOf(s), slots: [s] });
  }
  const done = new Set<string>();
  const out: SlotRow[] = [];
  for (const s of shown) {
    const key = keyOf(s);
    if (done.has(key)) continue;
    const g = groups.get(key)!;
    if (g.slots.length > 1) {
      done.add(key);
      out.push({ layout: 'group', position: g.position, kind: g.kind, ...(g.group && { group: g.group }), slots: g.slots });
      continue;
    }
    done.add(key);
    const mate = s.mirror ? shown.find(m => m.id === s.mirror) : undefined;
    const mateKey = mate ? keyOf(mate) : '';
    const mateGroup = mateKey ? groups.get(mateKey) : undefined;
    if (mate && mateGroup && mateGroup.slots.length === 1 && !done.has(mateKey)) {
      done.add(mateKey);
      out.push({ layout: 'pair', slots: s.x <= mate.x ? [s, mate] : [mate, s] });
    } else {
      out.push({ layout: 'single', slot: s });
    }
  }
  return out;
}
// Rows for the phone: mirror partners together (left one first), then the slots without one, in drawing order.
export function slotPairs(design: HudDesign): HudSlot[][] {
  const done = new Set<string>(), out: HudSlot[][] = [];
  const shown = design.slots.filter(s => s.show);
  for (const s of shown) {
    if (done.has(s.id)) continue;
    done.add(s.id);
    const mate = s.mirror ? shown.find(m => m.id === s.mirror && !done.has(m.id)) : undefined;
    if (mate) { done.add(mate.id); out.push(s.x <= mate.x ? [s, mate] : [mate, s]); } else out.push([s]);
  }
  return out;
}
export const EXCHANGE_CHOICES = EXCHANGE_IDS;
