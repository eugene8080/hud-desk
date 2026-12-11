// Rain Archive (track 2, concept 05; Eugene, 2026-12-11: "starting with rain archive, might add more"). A borderless,
// near-invisible HUD (the concept measured about 90 % clear glass): faint micro-dot rain veils down both edges, two thin
// datum threads with glowing anchors, a large blooming clock top left with the date and weather under it, the next
// meeting on a soft fog pillow top right over a markets glance, dot-matrix usage meters and the newest messages bottom
// left, coding alerts bottom right, and the module rail as a dotted horizon with a glowing raindrop under the selected
// module trailing three fading phosphor dots. Drawn procedurally (no images): smooth outline text (IBM Plex Mono
// subset 'Blex Mono' for text, Roboto Mono for the rail labels), pixel-exact dots, then bloom and fog on the finished
// pixels (post), all snapped to the G2's 16 levels by the app. Reference: docs/hud-home/track-2.md, section 05.
import type { HudContext, HudDesign, HudReport, HudSlot } from '../hud-pure.mjs';
import type { HudFontSpec, HudStyle, HudStyleFrame, ResolvedSlot } from './types';

const W = 576, H = 288;
const LEFT = 50, RIGHT = 526;          // the text columns' edges
const THREAD_L = 39, THREAD_R = 537;   // the datum threads
const TEXT: HudFontSpec['id'] = 'blexmono', RAIL: HudFontSpec['id'] = 'robotomono';

// Default layout in the design-v2 slot shape. kind: the catalogue kind the phone edits it as; role/row/order/align/
// cap/sep/label/lines/step: this style's own drawing keys (the app ignores them).
type RainSlot = HudSlot & { role: 'clock' | 'cell' | 'meter' | 'list' | 'rail'; row?: string; order?: number; align?: 'left' | 'right';
  cap: number; sep?: string; label?: boolean; lines?: number; step?: number; w?: number; upper?: boolean };
const slot = (s: Partial<RainSlot> & Pick<RainSlot, 'id' | 'kind' | 'field' | 'role' | 'x' | 'y' | 'cap' | 'brightness'>): RainSlot =>
  ({ params: {}, scale: 1, line: 0, font: '', labelFont: '', weight: 0, mirror: '', style: '', show: true, ...s }) as RainSlot;

export const RAIN_SLOTS: RainSlot[] = [
  slot({ id: 'time', kind: 'readout', field: 'time.clock', role: 'clock', x: LEFT, y: 34, cap: 20, brightness: 15 }),
  slot({ id: 'date', kind: 'readout', field: 'date', role: 'cell', row: 'date', x: LEFT, y: 54, cap: 5.5, brightness: 10 }),
  slot({ id: 'wx1', kind: 'readout', field: 'weather.temp', role: 'cell', row: 'wx', order: 0, x: LEFT, y: 65, cap: 5, brightness: 10, sep: ' · ' }),
  slot({ id: 'wx2', kind: 'readout', field: 'weather.cond', role: 'cell', row: 'wx', order: 1, x: LEFT + 20, y: 65, cap: 5, brightness: 10, sep: ' · ' }),
  slot({ id: 'wx3', kind: 'readout', field: 'weather.humidity', role: 'cell', row: 'wx', order: 2, x: LEFT + 50, y: 65, cap: 5, brightness: 10, sep: ' · ' }),
  slot({ id: 'mtg1', kind: 'readout', field: 'meeting.title', role: 'cell', row: 'mtg', order: 0, align: 'right', x: RIGHT - 40, y: 30, cap: 5.5, brightness: 12, sep: ' · ', upper: true }),
  slot({ id: 'mtg2', kind: 'readout', field: 'meeting.in', role: 'cell', row: 'mtg', order: 1, align: 'right', x: RIGHT, y: 30, cap: 5.5, brightness: 12, sep: ' · ' }),
  slot({ id: 'mkt', kind: 'readout', field: 'market.open', params: { exchange: 'NYSE' }, role: 'cell', row: 'm1', align: 'right', x: RIGHT, y: 52, cap: 6, brightness: 12, label: true }),
  slot({ id: 'ix1', kind: 'readout', field: 'index.move', params: { index: 'SPX' }, role: 'cell', row: 'm2', align: 'right', x: RIGHT, y: 63, cap: 4.5, brightness: 10, label: true }),
  slot({ id: 'ix2', kind: 'readout', field: 'index.move', params: { index: 'NDX' }, role: 'cell', row: 'm3', align: 'right', x: RIGHT, y: 72, cap: 4.5, brightness: 10, label: true }),
  slot({ id: 'tk1', kind: 'readout', field: 'ticker.price', params: { ticker: 'NVDA' }, role: 'cell', row: 'm4', order: 0, align: 'right', x: RIGHT - 25, y: 81, cap: 4.5, brightness: 10, label: true, sep: ' ' }),
  slot({ id: 'tk2', kind: 'readout', field: 'ticker.change', params: { ticker: 'NVDA' }, role: 'cell', row: 'm4', order: 1, align: 'right', x: RIGHT, y: 81, cap: 4.5, brightness: 10, label: true, sep: ' ' }),
  ...['claude.5h', 'claude.week', 'codex.week', 'cursor.plan', 'agy.gemini.week'].map((field, i) =>
    slot({ id: `u${i + 1}`, kind: 'bar', field, role: 'meter', x: LEFT, y: Math.round(181 + i * 9.25), cap: 4.5, brightness: 11 })),
  slot({ id: 'msgs', kind: 'list', field: 'feed.messages', role: 'list', x: LEFT, y: 239, cap: 4.5, brightness: 10, lines: 3, step: 9.5, w: 140 }),
  slot({ id: 'code', kind: 'list', field: 'feed.coding', role: 'list', align: 'right', x: RIGHT, y: 243, cap: 4.5, brightness: 10, lines: 2, step: 14, w: 150 }),
  slot({ id: 'modules', kind: 'modules', field: 'modules', role: 'rail', x: 288, y: 259, cap: 4.5, brightness: 12, w: 160 }),
];

export const RAIN_DESIGN: HudDesign = {
  version: 2, name: 'Rain Archive', canvas: { w: W, h: H },
  global: { ink: '#4dff7a', render: 'smooth', line: 1, font: TEXT, fontSize: 5, weight: 400, labelFont: TEXT, labelSize: 4.5, labelWeight: 400,
    glow: false, glowSize: 0, safe: 3, keepClear: { w: 300, h: 140 } },
  slots: RAIN_SLOTS,
};

// The concept's meter labels for the usage fields; other fields use the catalogue's short label.
const METER_LABEL: Record<string, string> = {
  'claude.5h': 'CL 5H', 'claude.week': 'CL 1W', 'claude.fable': 'CL FA', 'codex.5h': 'CX 5H', 'codex.week': 'CX',
  'cursor.plan': 'CR', 'cursor.auto': 'CR AU', 'cursor.api': 'CR API', 'agy.gemini.5h': 'AG 5H', 'agy.gemini.week': 'AG', 'agy.other.week': 'AG CG',
};

// A fixed pseudo-random hash (the same picture every frame: the veils do not flicker).
const hash = (x: number, y: number) => { let h = (x * 374761393 + y * 668265263) >>> 0; h = ((h ^ (h >>> 13)) * 1274126177) >>> 0; return (h ^ (h >>> 16)) / 4294967296; };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lv = (b: number, d: number) => clamp(Math.round(b + d), 1, 15);

type Piece = { text: string; level: number };

export function rainArchive(): HudStyle {
  return { id: 'rain-archive', name: 'Rain Archive', track: 2, design: RAIN_DESIGN, resetLabel: 'Rain Archive', draw, post };
}

function draw(ctx: HudContext, f: HudStyleFrame): HudReport {
  const R: HudReport = { slots: [], texts: [], warnings: [] };
  const px = (x: number, y: number, w: number, h: number, level: number) => { ctx.fillStyle = f.ink(level); ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  // Smooth text: y is the centre of the capitals; returns the width drawn.
  const text = (s: string, x: number, y: number, font: HudFontSpec, level: number, align: 'left' | 'right' | 'center', slotId: string, maxW = 0) => {
    const shown = maxW > 0 ? f.fit(s, font, maxW) : { s, clipped: false };
    const width = f.measure(shown.s, font);
    const x0 = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
    const base = Math.round(y + font.cap / 2);
    if (shown.s) {
      ctx.fillStyle = f.ink(level); ctx.font = f.css(font); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
      ctx.fillText(shown.s, x0, base);
      R.texts.push({ slot: slotId, text: shown.s, x0, y0: base - font.cap, x1: x0 + width, y1: base + Math.ceil(font.cap * 0.3), clipped: shown.clipped });
    }
    return width;
  };
  // Pieces of one line in their own levels (a dimmed cell stays dim); right-aligned lines measure first.
  const line = (pieces: Piece[], x: number, y: number, font: HudFontSpec, align: 'left' | 'right', slotId: string, maxW: number) => {
    const widths = pieces.map(p => f.measure(p.text, font));
    let total = widths.reduce((a, b) => a + b, 0);
    // Too wide: shorten the longest piece with '…' (a long message body, a long meeting title).
    let cutAt = -1, cutRoom = 0;
    const original = pieces;
    if (total > maxW && pieces.length) {
      const k = widths.indexOf(Math.max(...widths));
      cutAt = k;
      const room = Math.max(10, maxW - (total - widths[k]));
      cutRoom = room;
      const cut = f.fit(pieces[k].text, font, room).s;
      pieces = pieces.map((p, i) => (i === k ? { ...p, text: cut } : p));
      widths[k] = f.measure(cut, font);
      total = widths.reduce((a, b) => a + b, 0);
    }
    let pen = align === 'right' ? x - total : x;
    // The shortened piece is drawn from its full text with its room, so the report marks it clipped.
    pieces.forEach((p, i) => { text(i === cutAt ? original[i].text : p.text, pen, y, font, p.level, 'left', slotId, i === cutAt ? cutRoom : 0); pen += widths[i]; });
    return [align === 'right' ? x - total : x, y - font.cap / 2 - 1, align === 'right' ? x : x + total, y + font.cap / 2 + 2] as [number, number, number, number];
  };
  const shown = f.design.slots.filter(s => s.show) as RainSlot[];
  const res = new Map<string, ResolvedSlot>(shown.map(s => [s.id, f.resolve(s)]));

  // ---- Edges: rain veils (levels 1-3, fading inward) and the datum threads with their anchors ----
  // A regular dot grid (7 px across, 9 px down) from each edge inward: brightest at the outer columns, fading inward
  // and towards the top and bottom of the band; a few dots missing so it reads as rain, not a ruler.
  for (let y = 66; y <= 228; y += 9) for (let i = 0; i < 9; i++) {
    if (hash(i, y) < 0.1) continue;
    const vertical = Math.min(1, (y - 60) / 40, (236 - y) / 40);
    const level = clamp(Math.round((4.2 - i * 0.4) * vertical), 0, 4);
    if (!level) continue;
    px(12 + i * 7, y, 1, 1, level);
    px(W - 13 - i * 7, y, 1, 1, level);
  }
  px(THREAD_L, 12, 1, 264, 3); px(THREAD_R, 12, 1, 264, 3);
  for (const y of [30, 240, 257]) { px(THREAD_L - 1, y - 1, 3, 3, 9); }
  for (const y of [30, 52, 243, 257]) { px(THREAD_R - 1, y - 1, 3, 3, 9); }

  // ---- Slots ----
  const rows = new Map<string, RainSlot[]>();
  for (const s of shown) {
    if (s.role === 'cell') { const row = s.row ?? s.id; rows.set(row, [...(rows.get(row) ?? []), s]); continue; }
    if (s.role === 'clock') {
      const r = res.get(s.id)!;
      const w = text(r.full, s.x, s.y, { id: TEXT, cap: s.cap }, s.brightness, 'left', s.id, 110);
      R.slots.push({ id: s.id, kind: s.kind, box: [s.x, s.y - s.cap / 2 - 1, s.x + w, s.y + s.cap / 2 + 3] });
    } else if (s.role === 'meter') R.slots.push({ id: s.id, kind: s.kind, box: meter(s, res.get(s.id)!) });
    else if (s.role === 'list') R.slots.push({ id: s.id, kind: s.kind, box: list(s) });
    else if (s.role === 'rail') R.slots.push({ id: s.id, kind: s.kind, box: rail(s) });
  }
  for (const cells of rows.values()) {
    cells.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const first = cells[0], font = { id: TEXT, cap: first.cap } as HudFontSpec;
    const pieces: Piece[] = [];
    let lastShort = '';
    cells.forEach((c, i) => {
      const r = res.get(c.id)!;
      let t = r.full;
      if (c.upper) t = t.toUpperCase();
      if (c.label && r.short && r.short !== lastShort) t = `${r.short} ${t}`;
      lastShort = c.label ? r.short : '';
      if (i) pieces.push({ text: c.sep ?? ' · ', level: lv(c.brightness, -3) });
      pieces.push({ text: t, level: r.warn ? 15 : c.brightness });
    });
    const box = line(pieces, first.align === 'right' ? RIGHT : LEFT, first.y, font, first.align ?? 'left', first.id, 200);
    for (const c of cells) R.slots.push({ id: c.id, kind: c.kind, box });
  }

  function meter(s: RainSlot, r: ResolvedSlot): [number, number, number, number] {
    const font = { id: TEXT, cap: s.cap } as HudFontSpec;
    const label = METER_LABEL[s.field] ?? r.short;
    text(label, s.x, s.y, font, lv(s.brightness, -1), 'left', s.id, 24);
    // A 3-row dot matrix, 16 columns at a 2 px pitch: lit up to the value, the rest faint.
    const x0 = s.x + 26, cols = 16;
    const t = r.value === null ? 0 : clamp((r.value - r.min) / ((r.max - r.min) || 1), 0, 1);
    const lit = r.value === null ? 0 : Math.max(r.value > r.min ? 1 : 0, Math.round(t * cols));
    for (let c = 0; c < cols; c++) for (let row = -1; row <= 1; row++) {
      if (c < lit) px(x0 + c * 2, s.y + row * 2, 2, 1, r.warn ? 15 : s.brightness);
      else px(x0 + c * 2, s.y + row * 2, 1, 1, 2);
    }
    text(r.full, x0 + cols * 2 + 14, s.y, font, r.warn ? 15 : s.brightness, 'right', s.id, 26);
    return [s.x, s.y - 4, x0 + cols * 2 + 14, s.y + 4];
  }

  function list(s: RainSlot): [number, number, number, number] {
    const font = { id: TEXT, cap: s.cap } as HudFontSpec;
    const items = listItems(s.field, f.data);
    const n = s.lines ?? 3, step = s.step ?? 9.5, w = s.w ?? 150, right = s.align === 'right';
    const x = right ? RIGHT : LEFT;
    if (!items.length) text('--', x, s.y, font, lv(s.brightness, -4), right ? 'right' : 'left', s.id);
    items.slice(0, n).forEach((it, i) => {
      const y = Math.round(s.y + i * step);
      const markW = it.mark ? 9 : 0;
      const pieces: Piece[] = [{ text: it.head ? `${it.head}: ` : '', level: s.brightness }, { text: it.body, level: lv(s.brightness, -2) }];
      const [bx0] = line(pieces.filter(p => p.text), right ? x : x + markW, y, font, right ? 'right' : 'left', s.id, w - markW);
      if (it.mark) mark(it.mark, (right ? bx0 - 7 : x) , y, it.mark === 'wait' ? 15 : s.brightness);
    });
    return [right ? x - w : x, s.y - s.cap / 2 - 1, right ? x : x + w, s.y + (n - 1) * step + s.cap / 2 + 3];
  }

  // A waiting diamond (filled) or a finished tick, pixel-exact, 5 px.
  function mark(kind: 'wait' | 'done', x: number, y: number, level: number) {
    if (kind === 'wait') { [[2, 1], [1, 3], [0, 5], [1, 3], [2, 1]].forEach(([dx, w], i) => px(x + dx, y - 2 + i, w, 1, level)); return; }
    [[0, 0], [1, 1], [2, 2], [3, 1], [4, 0], [5, -1], [6, -2]].forEach(([dx, dy]) => px(x + dx, y + dy, 1, 1, level));
  }

  function rail(s: RainSlot): [number, number, number, number] {
    const mods = f.rail.modules.length ? f.rail.modules : ['CODE'];
    const n = mods.length, w = s.w ?? 156, sp = w / n, x0 = s.x - w / 2;
    const at = (i: number) => Math.round(x0 + sp * (i + 0.5));
    const font = { id: RAIL, cap: s.cap, wt: 400 } as HudFontSpec;
    mods.forEach((m, i) => text(m, at(i), s.y, font, i === f.rail.ball ? 14 : i === f.rail.module ? lv(s.brightness, -3) : lv(s.brightness, -6), 'center', s.id, sp - 2));
    // The dotted horizon, interrupted under the drop.
    const ry = s.y + 12, bx = at(clamp(f.rail.ball, 0, n - 1));
    for (let x = 150; x <= 426; x += 3) if (Math.abs(x - bx) > 6) px(x, ry, 1, 1, x > bx && x < bx + 20 ? 2 : 4);
    // The raindrop: a rounded point on top, a full drop below, the brightest pixels on the HUD.
    [[0, 1], [0, 1], [-1, 3], [-1, 3], [-2, 5], [-2, 5], [-2, 5], [-1, 3]].forEach(([dx, wd], i) => px(bx + dx, ry - 5 + i, wd, 1, 15));
    // Three fading phosphor dots trailing to the right (L9 -> L5 -> L2).
    [[7, 9], [12, 5], [16, 2]].forEach(([dx, l]) => px(bx + dx, ry, 2, 2, l));
    return [x0, s.y - s.cap / 2 - 1, x0 + w, ry + 3];
  }

  for (const t of R.texts) if (t.x0 < 0 || t.y0 < 0 || t.x1 > W || t.y1 > H) R.warnings.push(`${t.slot}: text "${t.text}" leaves the canvas`);
  for (const sl of R.slots) if (sl.box[0] < -0.5 || sl.box[1] < -0.5 || sl.box[2] > W + 0.5 || sl.box[3] > H + 0.5) R.warnings.push(`${sl.id}: crosses the screen edge`);
  return R;
}

type Item = { head: string; body: string; mark?: 'wait' | 'done' };
function listItems(field: string, d: Record<string, unknown>): Item[] {
  if (field === 'feed.messages') return ((d.feed as { from: string; text: string }[]) ?? []).map(m => ({ head: String(m.from ?? ''), body: String(m.text ?? '') }));
  if (field === 'feed.coding') return ((d.coding as { state: string; ws: string; text: string }[]) ?? []).filter(c => c.ws || c.text)
    .map(c => ({ mark: c.state === 'waiting' ? 'wait' as const : 'done' as const, head: String(c.ws ?? ''), body: String(c.text ?? '') }));
  if (field === 'feed.agenda') {
    const m = /^(\d{2}):(\d{2})$/.exec(String(d.time ?? '')), now = m ? +m[1] * 60 + +m[2] : 0;
    return ((d.meetings as { title: string; inMin: number }[]) ?? []).map(e => {
      const t = ((now + (e.inMin || 0)) % 1440 + 1440) % 1440;
      return { head: `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`, body: String(e.title ?? '') };
    });
  }
  return [];
}

// Bloom and fog on the finished pixels: a soft halo around the clock and the drop, faint fog pillows behind the clock,
// the meeting line and the drop (levels 1-2), never brighter than what is drawn.
function post(rgba: Uint8ClampedArray, w: number, h: number, f: HudStyleFrame) {
  const ink = [0x4d, 0xff, 0x7a];
  const level = (i: number) => rgba[i * 4 + 1] / 255;
  const raise = (i: number, v: number) => { if (v > level(i)) for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.round(ink[c] * v); };
  const slots = f.design.slots as RainSlot[];
  const clock = slots.find(s => s.role === 'clock' && s.show);
  const fog = (cx: number, cy: number, rx: number, ry: number, peak: number) => {
    for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(h - 1, Math.ceil(cy + ry)); y++)
      for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(w - 1, Math.ceil(cx + rx)); x++) {
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        if (d < 1) raise(y * w + x, peak / 15 * (1 - d));
      }
  };
  const bloom = (x0: number, y0: number, x1: number, y1: number, r: number, k: number) => {
    x0 = clamp(Math.floor(x0), 0, w - 1); x1 = clamp(Math.ceil(x1), 0, w - 1); y0 = clamp(Math.floor(y0), 0, h - 1); y1 = clamp(Math.ceil(y1), 0, h - 1);
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, src = new Float32Array(bw * bh), tmp = new Float32Array(bw * bh);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) src[y * bw + x] = level((y0 + y) * w + x0 + x);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { let s = 0; for (let d = -r; d <= r; d++) s += src[y * bw + clamp(x + d, 0, bw - 1)]; tmp[y * bw + x] = s / (2 * r + 1); }
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { let s = 0; for (let d = -r; d <= r; d++) s += tmp[clamp(y + d, 0, bh - 1) * bw + x]; raise((y0 + y) * w + x0 + x, Math.min(0.45, s / (2 * r + 1) * k)); }
  };
  if (clock) {
    const width = f.measure(String(f.resolve(clock).full), { id: TEXT, cap: clock.cap });
    fog(clock.x + width / 2, clock.y, width / 2 + 16, clock.cap, 2);
    bloom(clock.x - 6, clock.y - clock.cap, clock.x + width + 6, clock.y + clock.cap, 3, 0.6);
  }
  const mtg = slots.filter(s => s.row === 'mtg' && s.show);
  if (mtg.length) fog(RIGHT - 52, mtg[0].y, 68, 8, 2);
  const code = slots.find(s => s.role === 'list' && s.align === 'right' && s.show);
  if (code) fog(RIGHT - 40, code.y, 46, 6, 1.2);
  const meters = slots.filter(s => s.role === 'meter' && s.show);
  if (meters.length) fog(LEFT + 38, meters[0].y + 3, 20, 6, 1.2);
  const railSlot = slots.find(s => s.role === 'rail');
  if (railSlot) {
    const n = Math.max(1, f.rail.modules.length), wd = railSlot.w ?? 156, sp = wd / n;
    const bx = Math.round(railSlot.x - wd / 2 + sp * (clamp(f.rail.ball, 0, n - 1) + 0.5)), ry = railSlot.y + 12;
    fog(bx, ry - 1, 10, 7, 2);
    bloom(bx - 6, ry - 8, bx + 6, ry + 5, 2, 0.8);
  }
}
