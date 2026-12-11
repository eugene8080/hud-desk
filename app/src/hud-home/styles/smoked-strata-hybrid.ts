import type { HudContext, HudDesign, HudPixelFont, HudReport, HudSlot } from '../hud-pure.mjs';
import type { HudFontSpec, HudStyle, HudStyleFrame } from './types';

type Box = [left: number, top: number, right: number, bottom: number];
type Point = [x: number, y: number];
type Role = 'clock' | 'date' | 'weather' | 'meeting' | 'countdown' | 'market' | 'move' | 'usage' | 'messages' | 'coding' | 'waiting' | 'rail';
type Pane = 'time' | 'markets' | 'usage' | 'coding' | 'rail';

const name = 'Smoked Strata';
const body: HudFontSpec = { id: 'blexmono', cap: 6.5 };
const markets: HudFontSpec = { id: 'blexmono', cap: 6.25 };
const label: HudFontSpec = { id: 'robotomono', cap: 6.5, wt: 500 };
const headline: HudFontSpec = { id: 'robotomono', cap: 8, wt: 600 };
const clock: HudFontSpec = { id: 'robotomono', cap: 14.5, wt: 500 };

function slot(id: string, kind: string, field: string, role: Role, pane: Pane, box: Box, brightness: number,
  params: HudSlot['params'] = {}, extra: Partial<HudSlot> = {}): HudSlot {
  const [left, top, right, bottom] = box;
  return { id, kind, field, params, role, pane, box, x: (left + right) / 2, y: (top + bottom) / 2, w: right - left,
    scale: 1, line: 0, font: '', labelFont: '', weight: 0, mirror: '', style: 'plain', brightness, show: true, ...extra };
}

const design: HudDesign = {
  version: 2, name, canvas: { w: 576, h: 288 },
  global: { ink: '#00ff00', render: 'smooth', line: 1, font: 'robotomono', fontSize: 8, weight: 500,
    labelFont: 'blexmono', labelSize: 6.5, labelWeight: 400, glow: false, glowSize: 0, safe: 6,
    keepClear: { w: 180, h: 110 } },
  slots: [
    slot('clock', 'readout', 'time.clock', 'clock', 'time', [43, 16, 108, 42], 15),
    slot('date', 'readout', 'date', 'date', 'time', [112, 17, 188, 30], 13),
    slot('temp', 'readout', 'weather.temp', 'weather', 'time', [112, 30, 133, 43], 11),
    slot('conditions', 'readout', 'weather.cond', 'weather', 'time', [134, 30, 164, 43], 11),
    slot('humidity', 'readout', 'weather.humidity', 'weather', 'time', [166, 30, 190, 43], 11),
    slot('meeting', 'readout', 'meeting.title', 'meeting', 'markets', [388, 16, 491, 33], 14),
    slot('countdown', 'readout', 'meeting.in', 'countdown', 'markets', [494, 16, 532, 33], 15),
    slot('exchange', 'readout', 'market.open', 'market', 'markets', [392, 43, 532, 55], 12, { exchange: 'NYSE' }),
    slot('index-1', 'readout', 'index.move', 'market', 'markets', [404, 55, 532, 67], 13, { index: 'SPX' }),
    slot('index-2', 'readout', 'index.move', 'market', 'markets', [416, 67, 532, 79], 13, { index: 'NDX' }),
    slot('ticker', 'readout', 'ticker.price', 'market', 'markets', [423, 79, 501, 91], 13, { ticker: 'NVDA' }),
    slot('ticker-move', 'readout', 'ticker.change', 'move', 'markets', [502, 79, 532, 91], 13, { ticker: 'NVDA' }),
    ...[
      ['claude-5h', 'claude.5h'], ['claude-week', 'claude.week'], ['codex', 'codex.week'],
      ['cursor', 'cursor.plan'], ['antigravity', 'agy.gemini.5h'],
    ].map(([id, field], i) => slot(id, 'bar', field, 'usage', 'usage', [43, 173 + 11 * i, 142, 184 + 11 * i], 13,
      {}, { h: 5, style: 'cells' })),
    slot('messages', 'list', 'feed.messages', 'messages', 'usage', [43, 231, 151, 270], 14,
      {}, { lines: 3, title: false, style: 'left' }),
    // This count also subscribes the HUD controller to its standard coding reader.
    // The coding panel's header row: 'CODING' on the left, the waiting count on the right ('1 WAITING'). It used to be a
    // bare 'W 1' in a 27 px box that read as a stray mark (coordinator review, 2026-12-11).
    slot('waiting', 'readout', 'coding.waiting', 'waiting', 'coding', [438, 229, 535, 240], 13),
    slot('coding', 'list', 'feed.coding', 'coding', 'coding', [431, 240, 535, 266], 14,
      {}, { lines: 2, title: false, style: 'left' }),
    slot('modules', 'modules', 'modules', 'rail', 'rail', [198, 250, 378, 280], 15, {}, { style: 'rail' }),
  ],
};

// All fills stop at the pane edges. The four cut corners face the open glass.
const panes: Record<Pane, Point[]> = {
  time: [[40, 8], [193, 8], [198, 11], [200, 16], [200, 34], [184, 51], [40, 51], [34, 47], [33, 43], [33, 16], [35, 11]],
  markets: [[383, 8], [537, 8], [542, 11], [544, 16], [544, 89], [541, 94], [536, 96], [434, 96], [429, 93], [378, 43],
    [376, 38], [376, 16], [378, 11]],
  usage: [[40, 168], [132, 168], [137, 170], [157, 196], [159, 201], [159, 266], [156, 271], [151, 273], [40, 273],
    [35, 270], [33, 265], [33, 176], [35, 171]],
  coding: [[434, 228], [537, 228], [542, 231], [544, 236], [544, 263], [541, 268], [536, 270], [423, 270],
    [418, 267], [416, 262], [416, 245], [419, 240], [429, 230]],
  rail: [[198, 247], [378, 247], [383, 250], [385, 254], [385, 263], [382, 268], [377, 269], [198, 269],
    [193, 266], [191, 262], [191, 254], [194, 249]],
};

function polygon(ctx: HudContext, points: Point[]) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
}

function frost(ctx: HudContext, frame: HudStyleFrame, points: Point[]) {
  polygon(ctx, points);
  ctx.fillStyle = frame.ink(2);
  ctx.fill();
  ctx.strokeStyle = frame.ink(5);
  ctx.lineWidth = 0.85;
  ctx.stroke();

  const [first, second] = points;
  ctx.fillStyle = frame.ink(7);
  ctx.fillRect(first[0] + 1, first[1], second[0] - first[0] - 2, 1);

  // Trace the pane's scanline intersections so the sparse grain follows the chamfers.
  const top = first[1];
  const bottom = Math.max(...points.map(p => p[1]));
  for (let y = top + 2; y < bottom - 1; y++) {
    const edges = points.flatMap(([x0, y0], i) => {
      const [x1, y1] = points[(i + 1) % points.length];
      return (y0 <= y && y < y1) || (y1 <= y && y < y0) ? [x0 + (x1 - x0) * (y - y0) / (y1 - y0)] : [];
    });
    const left = Math.ceil(Math.min(...edges)) + 2, right = Math.floor(Math.max(...edges)) - 2;
    const sheen = y - top < (bottom - top) * 0.26;
    if (sheen) {
      ctx.fillStyle = frame.ink(3);
      ctx.fillRect(left, y, Math.max(0, right - left), 1);
    }
    ctx.fillStyle = frame.ink(sheen ? 2 : 3);
    const phase = (Math.imul(y, y * 109 + 67) >>> 0) % 43;
    for (let x = left + phase; x < right; x += 43) ctx.fillRect(x, y, 1, 1);
  }
}

type Glyph = { advance: number; w: number; h: number; x: number; y: number; rows: string };
const glyphTables = new WeakMap<HudPixelFont, Map<string, Glyph>>();

function fallbackGlyphs(font: HudPixelFont | undefined) {
  if (!font) return new Map<string, Glyph>();
  const cached = glyphTables.get(font);
  if (cached) return cached;
  // Terminus in the HUD renderer already carries the app's shared CJK bitmap glyphs.
  const glyphs = new Map<string, Glyph>();
  for (const entry of font.glyphs.split(';')) {
    const [hex, shape] = entry.split(':');
    if (!shape) continue;
    const [advance, w, h, x, y, rows] = shape.split(',');
    glyphs.set(String.fromCodePoint(parseInt(hex, 16)), { advance: +advance, w: +w, h: +h, x: +x, y: +y, rows });
  }
  glyphTables.set(font, glyphs);
  return glyphs;
}

function textPainter(ctx: HudContext, frame: HudStyleFrame, report: HudReport) {
  const fallback = fallbackGlyphs(frame.hud.FONTS.terminus);
  return (id: string, text: string, box: Box, font: HudFontSpec, level: number, align: 'left' | 'right' | 'center' = 'left') => {
    const [left, top, right, bottom] = box;
    const outline = frame.hud.VFONTS[font.id];
    const plan = (ch: string) => {
      const supported = outline.adv[ch.codePointAt(0)!.toString(16)] !== undefined;
      const glyph = supported ? undefined : fallback.get(ch);
      if (!glyph && !supported) return null;
      return { ch, glyph, w: glyph?.advance ?? frame.measure(ch, font) };
    };
    const ellipsis = plan('…');
    const runs = [];
    let width = 0, clipped = false;
    // Stop at the first overflow even if the received body is much longer than a screen.
    for (const ch of text) {
      const run = plan(ch);
      if (!run) continue;
      if (width + run.w > right - left - 1) {
        clipped = true;
        break;
      }
      runs.push(run);
      width += run.w;
    }
    if (clipped && ellipsis && ellipsis.w <= right - left - 1) {
      while (runs.length && (width + ellipsis.w > right - left - 1 || runs.at(-1)!.ch === ' ')) width -= runs.pop()!.w;
      runs.push(ellipsis);
      width += ellipsis.w;
    }
    if (!runs.length) return;

    const hasBitmap = runs.some(run => run.glyph);
    const x0 = align === 'right' ? right - width - 0.5 : align === 'center' ? (left + right - width) / 2 : left + 0.5;
    const em = font.cap * outline.upm / outline.cap;
    const rise = Math.max(font.cap + 1, hasBitmap ? 10 : 0);
    const descent = Math.max(Math.abs(outline.desc) * em / outline.upm, hasBitmap ? 2 : 0);
    const base = Math.round((top + bottom + rise - descent) / 2);
    ctx.fillStyle = frame.ink(level);
    ctx.font = frame.css(font);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fontKerning = 'none';
    let x = x0, runStart = x0, outlines = '';
    for (const { ch, glyph, w } of runs) {
      if (glyph) {
        if (outlines) ctx.fillText(outlines, runStart, base);
        outlines = '';
        const digits = Math.ceil(glyph.w / 8) * 2;
        for (let row = 0; row < glyph.h; row++) {
          const bits = parseInt(glyph.rows.slice(row * digits, (row + 1) * digits), 16);
          for (let col = 0; col < glyph.w; col++) {
            if (bits & (1 << (digits * 4 - col - 1))) {
              ctx.fillRect(Math.round(x + glyph.x) + col, base - glyph.y - glyph.h + row, 1, 1);
            }
          }
        }
        runStart = x + w;
      } else {
        outlines += ch;
      }
      x += w;
    }
    if (outlines) ctx.fillText(outlines, runStart, base);
    report.texts.push({ slot: id, text: runs.map(run => run.ch).join(''), x0, x1: x, y0: base - rise, y1: base + descent, clipped });
  };
}

type PaintText = ReturnType<typeof textPainter>;

function badge(ctx: HudContext, frame: HudStyleFrame, box: Box, level: number) {
  const [l, t, r, b] = box;
  polygon(ctx, [[l + 2, t], [r - 2, t], [r, t + 2], [r, b - 2], [r - 2, b], [l + 2, b], [l, b - 2], [l, t + 2]]);
  ctx.fillStyle = frame.ink(level);
  ctx.fill();
}

const usageNames: Record<string, string> = {
  'claude.5h': 'CL 5H', 'claude.week': 'CL 1W', 'codex.week': 'CX', 'cursor.plan': 'CR', 'agy.gemini.5h': 'AG',
};

function meter(ctx: HudContext, frame: HudStyleFrame, paint: PaintText, s: HudSlot, box: Box) {
  const [l, t, r, b] = box;
  const f = frame.resolve(s);
  const short = usageNames[f.id] ?? f.short;
  const trackStart = l + 30, trackEnd = r - 24;
  const level = f.value === null ? Math.min(5, s.brightness) : s.brightness;
  const min = typeof s.min === 'number' ? s.min : f.min, max = typeof s.max === 'number' ? s.max : f.max;
  const lit = f.value === null ? 0 : Math.round(10 * Math.max(0, Math.min(1, (f.value - min) / (max > min ? max - min : 1))));
  paint(s.id, short, [l, t, trackStart - 1, b], label, level);
  paint(s.id, f.full, [trackEnd + 1, t, r, b], label, level, 'right');
  const y = Math.floor((t + b) / 2) - 2, step = (trackEnd - trackStart) / 10;
  for (let i = 0; i < 10; i++) {
    const x = trackStart + step * i;
    polygon(ctx, [[x + 2, y], [x + step - 1, y], [x + step - 3, y + 5], [x, y + 5]]);
    ctx.fillStyle = frame.ink(i < lit ? level : 4);
    ctx.fill();
  }
}

function list(ctx: HudContext, frame: HudStyleFrame, paint: PaintText, s: HudSlot, box: Box) {
  const [l, t, r, b] = box;
  const { id } = frame.resolve(s);
  const rows = Math.min(Number(s.lines), Math.floor((b - t) / 13));
  const data = frame.data;
  const messages = data.feed as { from?: string; text?: string }[] | undefined;
  const coding = data.coding as { ws?: string; text?: string; state?: string }[] | undefined;
  const meetings = data.meetings as { title?: string; inMin?: number }[] | undefined;
  const items = id === 'feed.coding'
    ? (coding ?? []).slice(0, rows).map(c => ({ text: [c.ws, c.text].filter(Boolean).join(': '), status: c.state === 'waiting' ? 'WAIT' : 'DONE' }))
    : id === 'feed.agenda'
      ? (meetings ?? []).slice(0, rows).map(m => ({ text: [typeof m.inMin === 'number' ? `${m.inMin}m` : '', m.title].filter(Boolean).join('  '), status: '' }))
      : (messages ?? []).slice(0, rows).map(m => ({ text: [m.from, m.text].filter(Boolean).join(': '), status: '' }));
  if (!items.length) paint(s.id, '--', [l, t, r, t + 13], body, Math.min(5, s.brightness));
  items.forEach(({ text, status }, i) => {
    const y = t + 13 * i;
    if (status === 'WAIT') badge(ctx, frame, [l, y + 1, l + 29, y + 12], s.brightness);
    if (status) paint(s.id, status, [l, y, l + 29, y + 13], label, status === 'WAIT' ? 0 : Math.min(10, s.brightness), 'center');
    if (text) paint(s.id, text, [status ? l + 33 : l, y, r, y + 13], body, s.brightness);
  });
}

function rail(ctx: HudContext, frame: HudStyleFrame, paint: PaintText, s: HudSlot, box: Box) {
  const [l, t, r] = box;
  const { modules, module, ball } = frame.rail;
  const step = (r - l) / modules.length;
  modules.forEach((text, i) => {
    const left = l + step * i, right = left + step, x = (left + right) / 2;
    const selected = i === ball, openLast = i === module;
    if (selected) {
      badge(ctx, frame, [left + 1, t + 1, right - 1, t + 15], Math.min(14, s.brightness));
      for (const [radius, level] of [[7.5, 1], [6, 2], [4.5, 4], [3.25, 11], [2, 15]]) {
        ctx.beginPath();
        ctx.arc(x, t + 20, radius, 0, Math.PI * 2);
        ctx.fillStyle = frame.ink(Math.min(s.brightness, level));
        ctx.fill();
      }
    } else if (openLast) {
      ctx.fillStyle = frame.ink(Math.min(7, s.brightness));
      ctx.fillRect(x - 4, t + 15, 8, 1);
    }
    paint(s.id, text, [left + 2, t + 1, right - 2, t + 15], label, selected ? 0 : Math.min(12, s.brightness), 'center');
  });
}

function draw(ctx: HudContext, frame: HudStyleFrame): HudReport {
  const report: HudReport = { slots: [], texts: [], warnings: [] };
  const shown = frame.design.slots.filter(s => s.show);
  const paint = textPainter(ctx, frame, report);
  ctx.save();
  ctx.lineJoin = 'round';
  for (const pane of new Set(shown.map(s => s.pane as Pane))) frost(ctx, frame, panes[pane]);
  if (shown.some(s => s.pane === 'markets')) {
    ctx.fillStyle = frame.ink(4);
    ctx.fillRect(428, 38, 104, 1);
  }
  if (shown.some(s => s.pane === 'usage')) {
    ctx.fillStyle = frame.ink(4);
    ctx.fillRect(43, 228, 108, 1);
  }
  const price = shown.find(s => s.id === 'ticker');
  for (const s of shown) {
    const box = s.box as Box;
    const [l, t, r, b] = box;
    report.slots.push({ id: s.id, kind: s.kind, box });
    if (s.kind === 'list') { list(ctx, frame, paint, s, box); continue; }
    if (s.kind === 'modules') { rail(ctx, frame, paint, s, box); continue; }
    if (s.kind === 'bar') { meter(ctx, frame, paint, s, box); continue; }
    const f = frame.resolve(s);
    const level = f.full === '--' || (f.id === 'meeting.in' && f.value === null) ||
      (f.id === 'meeting.title' && !(frame.data.meetings as unknown[] | undefined)?.length) ? Math.min(5, s.brightness) : s.brightness;
    const role = s.role as Role;
    if (role === 'countdown' && f.id === 'meeting.in' && f.value !== null && level >= 10) {
      badge(ctx, frame, [l, t + 2, r, b - 2], Math.min(14, level));
      paint(s.id, f.full, [l + 2, t, r - 2, b], headline, 0, 'center');
      continue;
    }
    if (role === 'waiting') {
      const missing = f.id === 'coding.waiting' && frame.data.coding === undefined;
      // The panel's title on the left, the slot's value on the right: '1 WAITING' for the default field, else the
      // field's own label and value (the slot is editable).
      paint(s.id, 'CODING', box, label, Math.min(missing ? 5 : 9, level), 'left');
      const value = f.id === 'coding.waiting' ? `${missing ? '--' : f.full} WAITING` : `${f.short} ${f.full}`;
      paint(s.id, value, box, label, missing ? Math.min(5, level) : level, 'right');
      continue;
    }
    const market = role === 'market' || role === 'move';
    const sharedTicker = role === 'move' && f.id === 'ticker.change' && price?.field === 'ticker.price' &&
      price.params.ticker === s.params.ticker;
    const value = market && f.type === 'chg' && f.value !== null ? f.text + '%' : f.full;
    const labelled = `${f.short} ${value}`;
    const text = ((market && frame.measure(labelled, markets) <= r - l - 1) || role === 'countdown') && !sharedTicker
      ? labelled : value;
    const align = market || role === 'meeting' || role === 'countdown' ? 'right' : 'left';
    const font = market ? markets : role === 'clock' ? clock : role === 'meeting' || role === 'date' ? headline : body;
    paint(s.id, role === 'meeting' ? text.toUpperCase() : text, box, font, level, align);
  }
  ctx.restore();
  return report;
}

export function smokedStrataHybrid(): HudStyle {
  return { id: 'smoked-strata-hybrid', name, track: 2, design, resetLabel: name, draw };
}
