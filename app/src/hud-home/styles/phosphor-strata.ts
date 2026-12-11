import { dimLevel, isBridgeField } from '../hud-data';
import type { HudContext, HudDesign, HudPixelFont, HudReport, HudSlot } from '../hud-pure.mjs';
import type { HudFontSpec, HudStyle, HudStyleFrame, ResolvedSlot } from './types';

const WIDTH = 576;
const HEIGHT = 288;
const NAME = 'Phosphor Strata';
const BODY: HudFontSpec = { id: 'robotomono', cap: 7, wt: 600 };
const META: HudFontSpec = { id: 'robotomono', cap: 6.4, wt: 600 };
const PILL: HudFontSpec = { id: 'robotomono', cap: 7.4, wt: 700 };
const HEADER: HudFontSpec = { id: 'robotomono', cap: 8.5, wt: 700 };
const CLOCK: HudFontSpec = { ...HEADER, cap: 13.5 };

type Box = [number, number, number, number]; // x, y, width, height
type Cell = { id: string; field: string; box: Box; kind?: string; params?: Record<string, string>; lines?: number };
const CELLS: Cell[] = [
  { id: 'clock', field: 'time.clock', box: [49, 20, 132, 22] },
  { id: 'date', field: 'date', box: [49, 45, 65, 14] },
  { id: 'temperature', field: 'weather.temp', box: [114, 45, 29, 14] },
  { id: 'conditions', field: 'weather.cond', box: [143, 45, 40, 14] },
  { id: 'humidity', field: 'weather.humidity', box: [183, 45, 30, 14] },
  { id: 'meeting-in', field: 'meeting.in', box: [383, 20, 42, 22] },
  { id: 'meeting-title', field: 'meeting.title', box: [425, 20, 102, 22] },
  { id: 'exchange', field: 'market.open', params: { exchange: 'NYSE' }, box: [445, 45, 82, 14] },
  { id: 'claude-5h', kind: 'bar', field: 'claude.5h', box: [49, 105, 104, 12] },
  { id: 'claude-week', kind: 'bar', field: 'claude.week', box: [49, 120, 104, 12] },
  { id: 'codex', kind: 'bar', field: 'codex.week', box: [49, 135, 104, 12] },
  { id: 'cursor', kind: 'bar', field: 'cursor.plan', box: [49, 150, 104, 12] },
  { id: 'antigravity', kind: 'bar', field: 'agy.gemini.5h', box: [49, 165, 104, 12] },
  { id: 'messages', kind: 'list', field: 'feed.messages', box: [49, 184, 127, 44], lines: 3 },
  { id: 'index-1', field: 'index.move', params: { index: 'SPX' }, box: [422, 112, 105, 14] },
  { id: 'index-2', field: 'index.move', params: { index: 'NDX' }, box: [412, 126, 115, 14] },
  { id: 'ticker', field: 'ticker.price', params: { ticker: 'NVDA' }, box: [396, 140, 84, 14] },
  { id: 'ticker-move', field: 'ticker.change', params: { ticker: 'NVDA' }, box: [480, 140, 47, 14] },
  { id: 'coding', kind: 'list', field: 'feed.coding', box: [390, 161, 113, 32], lines: 2 },
  { id: 'coding-waiting', field: 'coding.waiting', box: [504, 161, 23, 16] },
  { id: 'rail', kind: 'modules', field: 'modules', box: [187, 254, 202, 25] },
];

const design: HudDesign = {
  version: 2, name: NAME, canvas: { w: WIDTH, h: HEIGHT },
  global: {
    ink: '#00ff00', render: 'smooth', line: 1, font: 'robotomono', fontSize: 7, weight: 600,
    labelFont: 'robotomono', labelSize: 6.3, labelWeight: 600, glow: false, glowSize: 0,
    safe: 5, keepClear: { w: 180, h: 110 },
  },
  slots: CELLS.map(({ id, field, box: [x, y, w, h], kind = 'readout', params = {}, lines }): HudSlot => ({
    id, field, kind, params, x, y, w, h, ...(lines !== undefined && { lines }), show: true,
    scale: 1, line: 1, font: 'robotomono', labelFont: 'robotomono', weight: 600, mirror: '',
    brightness: 15,
    style: kind === 'bar' ? 'solid' : kind === 'list' ? 'left' : kind === 'modules' ? 'rail' : 'plain',
  })),
};

// The bundled outline subset can only draw its own code points. Keep the pixel fallback on the same
// baseline and drop unsupported characters before they can reach fillText.
const pixelTables = new WeakMap<HudPixelFont, Map<number, string>>();
function pixelTable(font: HudPixelFont | undefined): Map<number, string> {
  if (!font) return new Map();
  const cached = pixelTables.get(font);
  if (cached) return cached;
  const table = new Map<number, string>();
  for (const glyph of font.glyphs.split(';')) {
    const colon = glyph.indexOf(':');
    if (colon > 0) table.set(parseInt(glyph.slice(0, colon), 16), glyph.slice(colon + 1));
  }
  pixelTables.set(font, table);
  return table;
}

function paintGlyph(ctx: HudContext, ink: string, glyph: string, x: number, baseline: number) {
  const [, width, height, xOffset, yOffset, rows] = glyph.split(',');
  const w = Number(width), h = Number(height), bits = Math.ceil(w / 8) * 8, digits = bits / 4;
  const left = Math.round(x + Number(xOffset)), top = baseline - Number(yOffset) - h;
  ctx.fillStyle = ink;
  for (let row = 0; row < h; row++) {
    const mask = parseInt(rows.slice(row * digits, (row + 1) * digits), 16);
    for (let col = 0; col < w; col++) {
      if ((mask >>> (bits - 1 - col)) & 1) ctx.fillRect(left + col, top + row, 1, 1);
    }
  }
}

type Align = 'left' | 'right' | 'center';
type FeedRow = { text: string; mark?: 'waiting' | 'done' };
function listRows(data: HudStyleFrame['data'], field: string, lines: number): FeedRow[] | undefined {
  if (field === 'feed.messages') return (data.feed as { from: string; text: string }[] | undefined)
    ?.slice(0, lines).map(({ from, text }) => ({ text: from ? `${from}: ${text}` : text }));
  if (field === 'feed.agenda') return (data.meetings as { title: string; inMin: number }[] | undefined)
    ?.slice(0, lines).map(({ title, inMin }) => ({ text: `${inMin < 0 ? 'NOW' : `${inMin}M`} ${title}` }));
  if (field === 'feed.coding') {
    const coding = data.coding as { ws: string; text: string; state: string }[] | undefined;
    if (!coding) return undefined;
    const rows: FeedRow[] = [];
    // The live waiting count can arrive as several entries with no workspace or message. The badge
    // carries their count, so show one generic row per state when the feed only knows the state.
    const anonymous = new Set<string>();
    for (const { ws, text, state } of coding) {
      const mark = state === 'waiting' ? 'waiting' : 'done';
      const message = [ws, text].filter(Boolean).join(': ');
      if (!message && anonymous.has(mark)) continue;
      if (!message) anonymous.add(mark);
      rows.push({ mark, text: message || (mark === 'waiting' ? 'Waiting' : 'Finished') });
      if (rows.length >= lines) break;
    }
    return rows;
  }
  return undefined;
}

const USAGE_LABELS: Record<string, string> = {
  'claude.5h': 'CL 5H', 'claude.week': 'CL 1W', 'codex.week': 'CX 1W',
  'cursor.plan': 'CR', 'agy.gemini.5h': 'AG 5H',
};
const fieldText = (field: ResolvedSlot) => field.type === 'chg' && field.value !== null ? `${field.text}%` : field.full;

function draw(ctx: HudContext, frame: HudStyleFrame): HudReport {
  const report: HudReport = { slots: [], texts: [], warnings: [] };
  const pixels = pixelTable(frame.hud.FONTS.terminus);
  const fill = (x: number, y: number, w: number, h: number, level: number) => {
    ctx.fillStyle = frame.ink(level);
    ctx.fillRect(x, y, w, h);
  };

  function text(slot: HudSlot, value: string, box: Box, level: number, font = BODY, align: Align = 'left') {
    const [x, y, w, h] = box;
    if (w <= 0) return;
    const outline = frame.hud.VFONTS[font.id].adv;
    const clean = value.replace(/\s+/gu, ' ').trim();
    const ellipsis = outline['2026'] !== undefined ? '…' : '...';
    const ellipsisWidth = frame.measure(ellipsis, font);
    const glyphs: { ch: string; width: number; bitmap?: string }[] = [];
    let width = 0;
    let clipped = false;
    for (const ch of clean) {
      const cp = ch.codePointAt(0)!;
      const inOutline = outline[cp.toString(16)] !== undefined;
      const bitmap = inOutline ? undefined : pixels.get(cp);
      if (!bitmap && !inOutline) continue;
      if (ch === ' ' && (!glyphs.length || glyphs[glyphs.length - 1].ch === ' ')) continue;
      const advance = bitmap ? Number(bitmap.slice(0, bitmap.indexOf(','))) : frame.measure(ch, font);
      if (width + advance > w) { clipped = true; break; }
      glyphs.push({ ch, width: advance, bitmap });
      width += advance;
    }
    while (glyphs[glyphs.length - 1]?.ch === ' ') width -= glyphs.pop()!.width;
    if (clipped && ellipsisWidth <= w) {
      while (glyphs.length && width + ellipsisWidth > w) width -= glyphs.pop()!.width;
      while (glyphs[glyphs.length - 1]?.ch === ' ') width -= glyphs.pop()!.width;
      glyphs.push({ ch: ellipsis, width: ellipsisWidth });
      width += ellipsisWidth;
    }
    if (!glyphs.length) return;

    const left = x + (align === 'right' ? w - width : align === 'center' ? (w - width) / 2 : 0);
    const hasBitmap = glyphs.some(g => g.bitmap);
    const baseline = Math.round(y + (h + (hasBitmap ? 8 : font.cap)) / 2);
    const ink = frame.ink(level);
    ctx.font = frame.css(font);
    let pen = left;
    let run = '';
    let runStart = left;
    for (const { ch, width, bitmap } of glyphs) {
      if (bitmap) {
        if (run) { ctx.fillStyle = ink; ctx.fillText(run, runStart, baseline); run = ''; }
        paintGlyph(ctx, ink, bitmap, pen, baseline);
      } else {
        if (!run) runStart = pen;
        run += ch;
      }
      pen += width;
    }
    if (run) {
      ctx.fillStyle = ink;
      ctx.fillText(run, runStart, baseline);
      // Knocked-out dark lettering inside bright pills gets a second crisp pass so thin edges resist G2 waveguide bloom.
      if (level === 0) ctx.fillText(run, runStart, baseline);
    }
    report.texts.push({ slot: slot.id, text: glyphs.map(g => g.ch).join(''),
      x0: left, y0: baseline - (hasBitmap ? Math.max(10, font.cap) : font.cap),
      x1: pen, y1: baseline + (hasBitmap ? 3 : Math.ceil(font.cap / 3)), clipped });
  }

  // Small urgent knockout pill (<= 60 x 16 px): crisp bright face with dark knocked-out lettering.
  function pill(box: Box, level: number) {
    const [x, y, w, h] = box;
    fill(x, y, w, h, level);
  }

  function rail(slot: HudSlot, [x, y, w, h]: Box) {
    const { modules, ball, module } = frame.rail;
    if (!modules.length) return;
    const selected = Math.max(0, Math.min(modules.length - 1, ball));
    const step = w / modules.length;
    fill(x, y + h - 3, w, 1, 5);
    // Dark level-1 rail band with a small solid inverted pill on the active selection only.
    fill(x, y + 1, w, 15, 1);
    const sx = Math.round(x + step * selected), sw = Math.round(x + step * (selected + 1)) - sx;
    pill([sx, y + 1, sw, 15], Math.min(15, Math.max(14, slot.brightness)));
    modules.forEach((label, i) => {
      const left = Math.round(x + step * i), right = Math.round(x + step * (i + 1));
      const isSelected = i === selected;
      text(slot, label, [left + 1, y + 1, Math.max(0, right - left - 2), 14],
        isSelected ? 0 : Math.min(15, Math.max(14, slot.brightness - (i === module ? 0 : 1))),
        isSelected ? PILL : META, 'center');
    });
    const marker = Math.round(sx + sw / 2) - 1;
    fill(marker - 1, y + h - 4, 5, 4, 2);
    fill(marker, y + h - 4, 3, 3, Math.min(15, slot.brightness));
  }

  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fontKerning = 'none';
  for (const x of [37, 538]) {
    fill(x, 8, 1, 269, 2);
    for (const y of [7, 277]) {
      fill(x === 37 ? x : x - 20, y, 21, 1, 6);
      fill(x, y === 7 ? y : y - 20, 1, 21, 6);
    }
  }

  const visible = frame.design.slots.filter(slot => slot.show);
  const ticker = visible.find(slot => slot.id === 'ticker');
  for (const slot of visible) {
    const { id, x, y, brightness } = slot;
    const w = Number(slot.w), h = Number(slot.h);
    const box: Box = [x, y, w, h];
    report.slots.push({ id, kind: slot.kind, box: [x, y, x + w, y + h] });
    if (slot.kind === 'modules') { rail(slot, box); continue; }

    const field = frame.resolve(slot);
    const offline = !frame.bridge && !frame.demo && isBridgeField(slot.field);
    const meetingNow = slot.field === 'meeting.in' && field.value !== null && field.value < 0;
    const noCodingCount = slot.field === 'coding.waiting' && frame.data.coding === undefined;
    const emptyCalendar = !offline && (
      (slot.field === 'meeting.in' && field.value === null)
      || (slot.field === 'meeting.title' && !(frame.data.meetings as unknown[] | undefined)?.length)
    );
    const missing = offline || (!meetingNow && field.full === '--') || noCodingCount;
    // Empty calendar ('NO MEETINGS' / 'NONE') is live status and stays clearly readable; missing data dims.
    const light = missing ? Math.min(brightness, dimLevel(12)) : emptyCalendar ? Math.max(13, brightness - 1) : Math.max(14, brightness);
    const value = offline || noCodingCount ? '--' : meetingNow ? 'NOW' : fieldText(field);
    const pad: Box = [x + 5, y, w - 10, h - 1];

    if (slot.kind === 'list') {
      const rows = offline ? undefined : listRows(frame.data, field.id, Number(slot.lines));
      const bandHeight = Math.min(h, 2 + 14 * (rows?.length || 1));
      fill(x, y, w, bandHeight, 1);
      fill(id === 'messages' ? 37 : 534, y, 4, bandHeight, rows?.length ? 6 : 3);
      if (!rows?.length) {
        text(slot, `${field.short} --`, [x + 5, y, w - 10, 15], Math.min(brightness, 5));
        continue;
      }
      rows.forEach(({ text: row, mark }, index) => {
        const rowY = y + index * 14 + 1;
        if (mark) fill(x + 5, rowY + 6, 3, 3, mark === 'waiting' ? 15 : Math.min(brightness, 9));
        text(slot, row, [x + (mark ? 11 : 5), rowY, w - (mark ? 16 : 10), 14], Math.max(14, brightness));
      });
      continue;
    }

    if (slot.kind === 'bar') {
      fill(x, y, w, h, 1);
      fill(x, y, 1, h, Math.min(light, 6));
      fill(37, y, 4, h, Math.min(light, 6));
      text(slot, USAGE_LABELS[field.id] ?? field.short, [x + 5, y, 31, h - 1], light, META);
      const barX = x + 37, barWidth = w - 68;
      fill(barX, y + 4, barWidth, 4, missing ? 2 : 3);
      if (field.value !== null && !offline && field.max > field.min) {
        const fraction = (field.value - field.min) / (field.max - field.min);
        const length = Math.round(barWidth * Math.max(0, Math.min(1, fraction)));
        if (length) fill(barX, y + 4, length, 4, light);
      }
      text(slot, value, [x + w - 29, y, 25, h - 1], light, META, 'right');
      continue;
    }

    if (id === 'clock') {
      // Big clock header uses a dark level-1 slab with crisp structural edge rules and bright L15 numerals.
      fill(x, y, w, h, 1);
      fill(x, y, 3, h, 7);
      fill(x, y, w, 1, 4);
      fill(x, y + h - 1, w, 1, 3);
      text(slot, value, [x + 8, y, w - 12, h - 1], missing ? light : 15, CLOCK, 'left');
    } else if (id === 'meeting-in') {
      // Small urgent countdown pill (42 x 15 px): inverted knockout only when a real meeting countdown is active.
      if (!missing && !emptyCalendar && field.id === 'meeting.in' && field.value !== null) {
        fill(x, y, w, h, 1);
        pill([x + 1, y + 3, w - 2, 16], 15);
        text(slot, value, [x + 2, y + 3, w - 4, 15], 0, HEADER, 'center');
      } else {
        fill(x, y, w, h, 1);
        fill(x, y, w, 1, 3);
        text(slot, value, pad, light, META, 'center');
      }
    } else if (id === 'meeting-title') {
      fill(x, y, w, h, 1);
      fill(x, y, w, 1, 3);
      fill(x + w - 1, y, 1, h, 5);
      text(slot, field.id === 'meeting.title' ? value.toUpperCase() : value, [x + 4, y, w - 8, h - 1], light, HEADER);
    } else if (id === 'coding-waiting') {
      const urgent = !missing && field.warn;
      if (urgent) {
        pill([x, y, w, h], 15);
        text(slot, value, [x + 2, y, w - 4, h - 1], 0, HEADER, 'center');
      } else {
        fill(x, y, w, h, 1);
        text(slot, value, [x + 2, y, w - 4, h - 1], missing ? Math.min(light, 5) : light, META, 'center');
      }
    } else {
      fill(x, y, w, h, 1);
      if (id === 'exchange') fill(x + w - 1, y, 1, h, Math.min(light, 6));
      if (id.startsWith('index') || id === 'ticker' || id === 'ticker-move') fill(534, y, 4, h, Math.min(light, 6));
      const sameTicker = id === 'ticker-move' && field.id === 'ticker.change' && ticker?.field === 'ticker.price'
        && ticker.params.ticker === slot.params.ticker && ticker.params.symbol === slot.params.symbol;
      const market = id === 'exchange' || id.startsWith('index') || id.startsWith('ticker');
      const showLabel = market && !sameTicker && field.type !== 'text';
      const font = market && id !== 'exchange' && id !== 'ticker' && id !== 'ticker-move' ? BODY : META;
      if (showLabel) {
        const contentWidth = id === 'ticker' ? w - 6 : pad[2];
        const inset = id === 'ticker' ? 3 : 5;
        const valueWidth = Math.min(contentWidth, frame.measure(value, font));
        text(slot, field.short, [x + inset, y, contentWidth - valueWidth - 4, h - 1], light, font, 'right');
        text(slot, value, [x + inset, y, contentWidth, h - 1], light, font, 'right');
      } else {
        text(slot, value, pad, light, font, market ? 'right' : 'left');
      }
    }
  }
  ctx.restore();
  return report;
}

export const phosphorStrata: HudStyle = {
  id: 'phosphor-strata', name: NAME, track: 2, design, resetLabel: NAME, draw,
};
