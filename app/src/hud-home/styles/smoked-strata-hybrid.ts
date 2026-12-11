import type { HudContext, HudDesign, HudPixelFont, HudReport, HudSlot } from '../hud-pure.mjs';
import type { HudFontSpec, HudStyle, HudStyleFrame } from './types';

type Box = [left: number, top: number, right: number, bottom: number];
type Point = [x: number, y: number];
type Role = 'clock' | 'date' | 'weather' | 'meeting' | 'countdown' | 'market' | 'move' | 'usage' | 'messages' | 'coding' | 'waiting' | 'rail';
type Pane = 'time' | 'markets' | 'usage' | 'coding' | 'rail';

const name = 'Smoked Strata';
const body: HudFontSpec = { id: 'robotomono', cap: 6.6, wt: 600 };
const markets: HudFontSpec = { id: 'robotomono', cap: 7.0, wt: 600 };
const label: HudFontSpec = { id: 'robotomono', cap: 6.7, wt: 600 };
const pillText: HudFontSpec = { id: 'robotomono', cap: 7.0, wt: 700 };
const badgeHeadline: HudFontSpec = { id: 'robotomono', cap: 8.2, wt: 700 };
const headline: HudFontSpec = { id: 'robotomono', cap: 8.0, wt: 600 };
const clock: HudFontSpec = { id: 'robotomono', cap: 15.0, wt: 600 };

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
    slot('clock', 'readout', 'time.clock', 'clock', 'time', [39, 15, 108, 43], 15),
    slot('date', 'readout', 'date', 'date', 'time', [112, 15, 194, 29], 15),
    slot('temp', 'readout', 'weather.temp', 'weather', 'time', [112, 30, 134, 44], 15),
    slot('conditions', 'readout', 'weather.cond', 'weather', 'time', [135, 30, 168, 44], 15),
    slot('humidity', 'readout', 'weather.humidity', 'weather', 'time', [169, 30, 195, 44], 15),
    slot('meeting', 'readout', 'meeting.title', 'meeting', 'markets', [384, 14, 495, 33], 15),
    slot('countdown', 'readout', 'meeting.in', 'countdown', 'markets', [498, 14, 540, 33], 15),
    slot('exchange', 'readout', 'market.open', 'market', 'markets', [390, 41, 540, 54], 15, { exchange: 'NYSE' }),
    slot('index-1', 'readout', 'index.move', 'market', 'markets', [402, 54, 540, 67], 15, { index: 'SPX' }),
    slot('index-2', 'readout', 'index.move', 'market', 'markets', [414, 67, 540, 80], 15, { index: 'NDX' }),
    slot('ticker', 'readout', 'ticker.price', 'market', 'markets', [424, 80, 508, 93], 15, { ticker: 'NVDA' }),
    slot('ticker-move', 'readout', 'ticker.change', 'move', 'markets', [508, 80, 540, 93], 15, { ticker: 'NVDA' }),
    ...[
      ['claude-5h', 'claude.5h'], ['claude-week', 'claude.week'], ['codex', 'codex.week'],
      ['cursor', 'cursor.plan'], ['antigravity', 'agy.gemini.5h'],
    ].map(([id, field], i) => slot(id, 'bar', field, 'usage', 'usage', [39, 171 + 11 * i, 140, 182 + 11 * i], 15,
      {}, { h: 5, style: 'cells' })),
    slot('messages', 'list', 'feed.messages', 'messages', 'usage', [39, 231, 152, 270], 14,
      {}, { lines: 3, title: false, style: 'left' }),
    // This count also subscribes the HUD controller to its standard coding reader.
    // The coding panel's header row: 'CODING' on the left, the waiting count on the right ('1 WAITING').
    slot('waiting', 'readout', 'coding.waiting', 'waiting', 'coding', [433, 227, 540, 239], 15),
    slot('coding', 'list', 'feed.coding', 'coding', 'coding', [421, 240, 540, 268], 15,
      {}, { lines: 2, title: false, style: 'left' }),
    slot('modules', 'modules', 'modules', 'rail', 'rail', [195, 249, 381, 280], 15, {}, { style: 'rail' }),
  ],
};

// All fills stop at the pane edges. The four cut corners face the open glass.
const panes: Record<Pane, Point[]> = {
  time: [[39, 9], [193, 9], [198, 12], [200, 16], [200, 34], [184, 51], [39, 51], [34, 47], [33, 43], [33, 16], [35, 11]],
  markets: [[384, 9], [539, 9], [544, 12], [546, 16], [546, 89], [543, 94], [538, 96], [428, 96], [423, 93], [380, 42],
    [378, 37], [378, 16], [380, 11]],
  usage: [[39, 167], [131, 167], [136, 169], [156, 195], [158, 200], [158, 266], [155, 271], [150, 273], [39, 273],
    [34, 270], [33, 265], [33, 175], [35, 170]],
  coding: [[432, 226], [539, 226], [544, 229], [546, 234], [546, 263], [543, 268], [538, 270], [421, 270],
    [416, 267], [415, 262], [415, 244], [418, 239], [427, 228]],
  rail: [[197, 247], [379, 247], [384, 250], [386, 254], [386, 263], [383, 268], [378, 269], [197, 269],
    [192, 266], [190, 262], [190, 254], [193, 249]],
};

function polygon(ctx: HudContext, points: Point[]) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
}

// Dark smoked-glass panes: level 1 base fill with sparse level 2 grain only (never level 3 behind text),
// so every text run keeps high contrast on the physical G2 waveguide.
function frost(ctx: HudContext, frame: HudStyleFrame, points: Point[]) {
  polygon(ctx, points);
  ctx.fillStyle = frame.ink(1);
  ctx.fill();
  ctx.strokeStyle = frame.ink(4);
  ctx.lineWidth = 0.85;
  ctx.stroke();

  const [first, second] = points;
  ctx.fillStyle = frame.ink(5);
  ctx.fillRect(first[0] + 1, first[1], second[0] - first[0] - 2, 1);

  // Sparse level-2 optical grain following the chamfered interior (slightly denser near top rim).
  const top = first[1];
  const bottom = Math.max(...points.map(p => p[1]));
  ctx.fillStyle = frame.ink(2);
  for (let y = top + 2; y < bottom - 1; y++) {
    const edges = points.flatMap(([x0, y0], i) => {
      const [x1, y1] = points[(i + 1) % points.length];
      return (y0 <= y && y < y1) || (y1 <= y && y < y0) ? [x0 + (x1 - x0) * (y - y0) / (y1 - y0)] : [];
    });
    const left = Math.ceil(Math.min(...edges)) + 2, right = Math.floor(Math.max(...edges)) - 2;
    const upper = y - top < (bottom - top) * 0.24;
    const stride = upper ? 19 : 37;
    const phase = (Math.imul(y, y * 109 + 67) >>> 0) % stride;
    for (let x = left + phase; x < right; x += stride) ctx.fillRect(x, y, 1, 1);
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
        if (outlines) {
      ctx.fillText(outlines, runStart, base);
      // Reinforce knocked-out L0 lettering inside bright pills so anti-aliased stems stay sharp against G2 bloom.
      if (level === 0) ctx.fillText(outlines, runStart, base);
    }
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
    if (outlines) {
      ctx.fillText(outlines, runStart, base);
      // Reinforce knocked-out L0 lettering inside bright pills so anti-aliased stems stay sharp against G2 bloom.
      if (level === 0) ctx.fillText(outlines, runStart, base);
    }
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
  const trackStart = l + 32, trackEnd = r - 24;
  const level = f.value === null ? Math.min(5, s.brightness) : Math.max(14, s.brightness);
  const min = typeof s.min === 'number' ? s.min : f.min, max = typeof s.max === 'number' ? s.max : f.max;
  const lit = f.value === null ? 0 : Math.round(10 * Math.max(0, Math.min(1, (f.value - min) / (max > min ? max - min : 1))));
  paint(s.id, short, [l, t, trackStart - 1, b], label, level);
  paint(s.id, f.full, [trackEnd + 1, t, r, b], label, level, 'right');
  const y = Math.floor((t + b) / 2) - 2, step = (trackEnd - trackStart) / 10;
  for (let i = 0; i < 10; i++) {
    const x = trackStart + step * i;
    polygon(ctx, [[x + 2, y], [x + step - 1, y], [x + step - 3, y + 5], [x, y + 5]]);
    ctx.fillStyle = frame.ink(i < lit ? level : 3);
    ctx.fill();
  }
}

function list(ctx: HudContext, frame: HudStyleFrame, paint: PaintText, s: HudSlot, box: Box) {
  const [l, t, r, b] = box;
  const { id } = frame.resolve(s);
  const rowH = id === 'feed.coding' ? 14 : 13;
  const rows = Math.min(Number(s.lines), Math.floor((b - t) / rowH));
  const data = frame.data;
  const messages = data.feed as { from?: string; text?: string }[] | undefined;
  const coding = data.coding as { ws?: string; text?: string; state?: string }[] | undefined;
  const meetings = data.meetings as { title?: string; inMin?: number }[] | undefined;
  const items = id === 'feed.coding'
    ? (coding ?? []).slice(0, rows).map(c => ({ text: [c.ws, c.text].filter(Boolean).join(': '), status: c.state === 'waiting' ? 'WAIT' : 'DONE' }))
    : id === 'feed.agenda'
      ? (meetings ?? []).slice(0, rows).map(m => ({ text: [typeof m.inMin === 'number' ? `${m.inMin}m` : '', m.title].filter(Boolean).join('  '), status: '' }))
      : (messages ?? []).slice(0, rows).map(m => ({ text: [m.from, m.text].filter(Boolean).join(': '), status: '' }));
  if (!items.length) paint(s.id, '--', [l, t, r, t + rowH], body, Math.min(5, s.brightness));
  items.forEach(({ text, status }, i) => {
    const y = t + rowH * i;
    if (status === 'WAIT') {
      badge(ctx, frame, [l, y, l + 33, y + rowH - 1], Math.min(15, Math.max(14, s.brightness)));
      paint(s.id, status, [l, y, l + 33, y + rowH - 1], pillText, 0, 'center');
    } else if (status) {
      paint(s.id, status, [l, y, l + 33, y + rowH], label, Math.max(13, Math.min(14, s.brightness)), 'center');
    }
    if (text) paint(s.id, text, [status ? l + 37 : l, y, r, y + rowH], body, s.brightness);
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
      badge(ctx, frame, [left + 1, t, right - 1, t + 16], Math.min(15, Math.max(14, s.brightness)));
      for (const [radius, level] of [[7.5, 1], [6, 2], [4.5, 4], [3.25, 11], [2, 15]]) {
        ctx.beginPath();
        ctx.arc(x, t + 21, radius, 0, Math.PI * 2);
        ctx.fillStyle = frame.ink(Math.min(s.brightness, level));
        ctx.fill();
      }
    } else if (openLast) {
      ctx.fillStyle = frame.ink(Math.min(7, s.brightness));
      ctx.fillRect(x - 4, t + 16, 8, 1);
    }
    paint(s.id, text, [left + 1, t, right - 1, t + 16], selected ? pillText : label, selected ? 0 : Math.min(15, s.brightness), 'center');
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
    ctx.fillStyle = frame.ink(3);
    ctx.fillRect(422, 37, 120, 1);
  }
  if (shown.some(s => s.pane === 'usage')) {
    ctx.fillStyle = frame.ink(3);
    ctx.fillRect(39, 228, 114, 1);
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
    const role = s.role as Role;
    const emptyCalendar = (f.id === 'meeting.in' && f.value === null) ||
      (f.id === 'meeting.title' && !(frame.data.meetings as unknown[] | undefined)?.length);
    const missing = f.full === '--';
    // Missing readings dim to <= 5; an empty calendar ('NO MEETINGS' / 'NONE') is live status and stays legible (>= 12).
    const level = missing ? Math.min(5, s.brightness) : emptyCalendar ? Math.min(14, Math.max(13, s.brightness - 1)) : s.brightness;
    if (role === 'countdown' && f.id === 'meeting.in' && f.value !== null && level >= 10) {
      badge(ctx, frame, [l, t + 1, r, b - 1], Math.min(15, Math.max(14, level)));
      paint(s.id, f.full, [l + 2, t, r - 2, b], badgeHeadline, 0, 'center');
      continue;
    }
    if (role === 'countdown' && f.id === 'meeting.in' && f.value === null) {
      paint(s.id, f.full, box, label, level, 'right');
      continue;
    }
    if (role === 'waiting') {
      const noCoding = f.id === 'coding.waiting' && frame.data.coding === undefined;
      paint(s.id, 'CODING', box, label, noCoding ? Math.min(5, level) : Math.max(14, level - 1), 'left');
      const value = f.id === 'coding.waiting' ? `${noCoding ? '--' : f.full} WAITING` : `${f.short} ${f.full}`;
      paint(s.id, value, box, label, noCoding ? Math.min(5, level) : Math.max(15, level), 'right');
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
