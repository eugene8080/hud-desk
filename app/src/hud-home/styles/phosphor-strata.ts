import { dimLevel, emptyListText, hasCalendar, isBridgeField } from '../hud-data';
import type { HudContext, HudDesign, HudPixelFont, HudReport, HudSlot } from '../hud-pure.mjs';
import type { HudFontSpec, HudStyle, HudStyleFrame, HudTextSize, ResolvedSlot } from './types';

const WIDTH = 576;
const HEIGHT = 288;
const NAME = 'Phosphor Strata';
// Lower bars and 4-row lists use the Rain Archive recipe (Blex Mono 400, 1-pass, 4.8 px cap, L14-15)
// so lowercase and digit counters stay open on the G2 waveguide; top headers keep crisp Roboto Mono 700.
const BODY: HudFontSpec = { id: 'blexmono', cap: 4.8, wt: 400 };
const MESSAGE_PANEL = { x: 47, y: 201, w: 150, h: 60 };

export function phosphorMessageRows(size: HudTextSize = 'normal') {
  const rowH = size === 'larger' ? 16 : size === 'large' ? 15 : 12;
  const rows = size === 'normal' ? 4 : 3;
  const scale = size === 'larger' ? 1.3 : size === 'large' ? 1.15 : 1;
  return {
    x: MESSAGE_PANEL.x + 4, w: MESSAGE_PANEL.w - 8,
    firstY: 244 - (rows - 1) * rowH, rowH, rows, cap: +(BODY.cap * scale).toFixed(2),
  };
}
const BAR_FONT: HudFontSpec = { id: 'blexmono', cap: 5.0, wt: 400 };
const META: HudFontSpec = { id: 'robotomono', cap: 5.2, wt: 700 };
const PILL: HudFontSpec = { id: 'robotomono', cap: 5.6, wt: 700 };
const HEADER: HudFontSpec = { id: 'robotomono', cap: 6.2, wt: 700 };
const CLOCK: HudFontSpec = { ...HEADER, cap: 13.5 };

type Box = [number, number, number, number]; // x, y, width, height
type Cell = {
  id: string;
  field: string;
  box: Box;
  group: string;
  kind?: string;
  params?: Record<string, string>;
  lines?: number;
  mirror?: string;
  style?: string;
};
const CELLS: Cell[] = [
  { id: 'clock', field: 'time.clock', group: 'upperLeft:box', box: [47, 16, 78, 22] },
  { id: 'date', field: 'date', group: 'upperLeft:box', box: [47, 41, 56, 11] },
  { id: 'temperature', field: 'weather.temp', group: 'upperLeft:box', box: [103, 41, 26, 11] },
  { id: 'conditions', field: 'weather.cond', group: 'upperLeft:box', box: [129, 41, 34, 11] },
  { id: 'humidity', field: 'weather.humidity', group: 'upperLeft:box', box: [163, 41, 26, 11] },
  { id: 'meeting-in', field: 'meeting.in', group: 'upperRight:box', box: [414, 16, 34, 19] },
  { id: 'meeting-title', field: 'meeting.title', group: 'upperRight:box', box: [448, 16, 81, 19] },
  { id: 'exchange', field: 'market.open', group: 'upperRight:box', params: { exchange: 'NYSE' }, box: [477, 38, 52, 11] },
  // Five middle-left usage bars mirrored identically to five middle-right market-move bars across x = 288.
  { id: 'claude-5h', kind: 'bar', field: 'claude.5h', group: 'middleLeft:bars', box: [47, 144, 116, 9], mirror: 'market-bar-1' },
  { id: 'claude-week', kind: 'bar', field: 'claude.week', group: 'middleLeft:bars', box: [47, 155, 116, 9], mirror: 'market-bar-2' },
  { id: 'codex', kind: 'bar', field: 'codex.week', group: 'middleLeft:bars', box: [47, 166, 116, 9], mirror: 'market-bar-3' },
  { id: 'cursor', kind: 'bar', field: 'cursor.plan', group: 'middleLeft:bars', box: [47, 177, 116, 9], mirror: 'market-bar-4' },
  { id: 'antigravity', kind: 'bar', field: 'agy.gemini.5h', group: 'middleLeft:bars', box: [47, 188, 116, 9], mirror: 'market-bar-5' },
  { id: 'market-bar-1', kind: 'bar', field: 'index.move', group: 'middleRight:bars', params: { index: 'SPX' }, box: [413, 144, 116, 9], mirror: 'claude-5h' },
  { id: 'market-bar-2', kind: 'bar', field: 'index.move', group: 'middleRight:bars', params: { index: 'NDX' }, box: [413, 155, 116, 9], mirror: 'claude-week' },
  { id: 'market-bar-3', kind: 'bar', field: 'ticker.change', group: 'middleRight:bars', params: { ticker: 'NVDA' }, box: [413, 166, 116, 9], mirror: 'codex' },
  { id: 'market-bar-4', kind: 'bar', field: 'ticker.change', group: 'middleRight:bars', params: { ticker: '0700.HK' }, box: [413, 177, 116, 9], mirror: 'cursor' },
  { id: 'market-bar-5', kind: 'bar', field: 'ticker.change', group: 'middleRight:bars', params: { ticker: 'AAPL' }, box: [413, 188, 116, 9], mirror: 'antigravity' },
  // Four-row lower-left messages list mirrored identically to a four-row lower-right coding sessions list.
  { id: 'messages', kind: 'list', field: 'feed.messages', group: 'lowerLeft:list',
    box: [MESSAGE_PANEL.x, MESSAGE_PANEL.y, MESSAGE_PANEL.w, MESSAGE_PANEL.h], lines: 4, mirror: 'coding', style: 'left' },
  { id: 'coding', kind: 'list', field: 'feed.codingMessages', group: 'lowerRight:list',
    box: [WIDTH - MESSAGE_PANEL.x - MESSAGE_PANEL.w, MESSAGE_PANEL.y, MESSAGE_PANEL.w, MESSAGE_PANEL.h],
    lines: 4, mirror: 'messages', style: 'right' },
  { id: 'rail', kind: 'modules', field: 'modules', group: ':rail', box: [201, 256, 174, 19] },
];

const design: HudDesign = {
  version: 2, name: NAME, canvas: { w: WIDTH, h: HEIGHT },
  global: {
    ink: '#00ff00', render: 'smooth', line: 1, font: 'blexmono', fontSize: 5, weight: 400,
    labelFont: 'blexmono', labelSize: 5, labelWeight: 400, glow: false, glowSize: 0,
    safe: 5, keepClear: { w: 180, h: 110 },
  },
  slots: CELLS.map(({ id, field, group, box: [x, y, w, h], kind = 'readout', params = {}, lines, mirror = '', style }): HudSlot => ({
    id, field, kind, params, group, x, y, w, h, ...(lines !== undefined && { lines }), show: true,
    scale: 1, line: 1, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror,
    brightness: 15,
    style: style ?? (kind === 'bar' ? 'solid' : kind === 'list' ? 'left' : kind === 'modules' ? 'rail' : 'plain'),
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
  if (field === 'feed.messages' || field === 'feed.codingMessages') {
    const feed = (field === 'feed.messages' ? data.feed : data.codingFeed) as { from: string; text: string }[] | undefined;
    return feed?.slice(0, lines).map(({ from, text }) => ({ text: from ? `${from}: ${text}` : text }));
  }
  if (field === 'feed.agenda') return (data.meetings as { title: string; inMin: number }[] | undefined)
    ?.slice(0, lines).map(({ title, inMin }) => ({ text: `${inMin < 0 ? 'NOW' : `${inMin}M`} ${title}` }));
  if (field === 'feed.coding') {
    const coding = data.coding as { ws: string; text: string; state: string }[] | undefined;
    if (!coding) return undefined;
    const rows: FeedRow[] = [];
    // When the live waiting feed only carries anonymous state placeholders, fold them into one readable count line.
    const named = coding.filter(c => (c.ws && c.ws.trim()) || (c.text && c.text.trim()));
    if (!named.length && coding.length > 0) {
      const nWait = coding.filter(c => c.state === 'waiting').length;
      const nDone = coding.length - nWait;
      if (nWait > 0) rows.push({ mark: 'waiting', text: `${nWait} ${nWait === 1 ? 'session' : 'sessions'} waiting` });
      if (nDone > 0 && rows.length < lines) rows.push({ mark: 'done', text: `${nDone} ${nDone === 1 ? 'session' : 'sessions'} finished` });
      return rows;
    }
    for (const { ws, text, state } of named) {
      const mark = state === 'waiting' ? 'waiting' : 'done';
      const message = [ws, text].filter(Boolean).join(': ');
      rows.push({ mark, text: message });
      if (rows.length >= lines) break;
    }
    return rows;
  }
  return undefined;
}

const fieldText = (field: ResolvedSlot) => field.type === 'chg' && field.value !== null ? `${field.text}%` : field.full;

function draw(ctx: HudContext, frame: HudStyleFrame): HudReport {
  const report: HudReport = { slots: [], texts: [], warnings: [] };
  const pixels = pixelTable(frame.hud.FONTS.terminus);
  const size = frame.textSize ?? 'normal';
  const night = !!frame.night;
  const k = size === 'larger' ? 1.3 : size === 'large' ? 1.15 : 1;
  const scaleFont = (f: HudFontSpec): HudFontSpec => (k === 1 ? f : { ...f, cap: +(f.cap * k).toFixed(2) });
  const bodyFont = scaleFont(BODY);
  const barFont = scaleFont(BAR_FONT);
  const metaFont = scaleFont(META);
  const pillFont = scaleFont(PILL);
  const railMetaFont: HudFontSpec = size === 'larger' ? { ...META, cap: 6.5 } : metaFont;
  const headerFont = scaleFont(HEADER);
  const fill = (x: number, y: number, w: number, h: number, level: number) => {
    ctx.fillStyle = frame.ink(level);
    ctx.fillRect(x, y, w, h);
  };
  const outline = (x: number, y: number, w: number, h: number, level: number) => {
    if (w <= 0 || h <= 0) return;
    fill(x, y, w, 1, level);
    if (h > 1) fill(x, y + h - 1, w, 1, level);
    if (h > 2) {
      fill(x, y + 1, 1, h - 2, level);
      if (w > 1) fill(x + w - 1, y + 1, 1, h - 2, level);
    }
  };

  function text(slot: HudSlot, value: string, box: Box, level: number, font = BODY, align: Align = 'left') {
    const [x, y, w, h] = box;
    if (w <= 0) return;
    const outline = frame.hud.VFONTS[font.id].adv;
    // Leave a fractional pixel for the difference between the measured run and the summed glyph advances below.
    const weather = frame.hud.fitWeatherSummary(value, w - 0.25, text => frame.measure(text, font));
    if (weather && weather.scale < 1) font = { ...font, cap: font.cap * weather.scale };
    const clean = (weather?.s ?? value).replace(/\s+/gu, ' ').trim();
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
    const isBlex = font.id === 'blexmono';
    ctx.font = frame.css(font);
    let pen = left;
    let run = '';
    let runStart = left;
    for (const { ch, width, bitmap } of glyphs) {
      if (bitmap) {
        if (run) { ctx.fillStyle = ink; ctx.fillText(run, isBlex ? runStart : Math.round(runStart), baseline); run = ''; }
        paintGlyph(ctx, ink, bitmap, pen, baseline);
      } else {
        if (!run) runStart = pen;
        run += ch;
      }
      pen += width;
    }
    if (run) {
      ctx.fillStyle = ink;
      const rx = isBlex && size === 'normal' ? runStart : Math.round(runStart);
      ctx.fillText(run, rx, baseline);
      // Knocked-out dark lettering inside bright pills gets extra passes so thin edges resist G2 bloom.
      // Single-pass Blex Mono 400 at Normal keeps golden byte-identical; at Large/Larger a subtle 0.55 alpha
      // core reinforcement lifts thin stems to >= 10 contrast while leaving interior counters 100% open.
      if (level === 0) {
        ctx.fillText(run, rx, baseline);
        if (font.cap <= (size === 'normal' ? 6.2 : 8.2)) ctx.fillText(run, rx, baseline);
      } else if (isBlex && size !== 'normal' && level >= 14) {
        const hex = /^#?([0-9a-f]{6})$/i.exec(frame.design.global.ink || '');
        const n = hex ? parseInt(hex[1], 16) : 0x00ff00;
        const rk = Math.min(15, Math.max(0, Math.round(level))) / 15;
        ctx.fillStyle = `rgba(${Math.round(((n >> 16) & 255) * rk)},${Math.round(((n >> 8) & 255) * rk)},${Math.round((n & 255) * rk)},${night ? 1 : 0.75})`;
        ctx.fillText(run, rx, baseline);
        if (night && font.cap <= 6.0) {
          ctx.fillStyle = `rgba(${Math.round(((n >> 16) & 255) * rk)},${Math.round(((n >> 8) & 255) * rk)},${Math.round((n & 255) * rk)},0.6)`;
          ctx.fillText(run, rx, baseline);
        }
      } else if (!isBlex && level >= 14 && font.cap <= (size === 'normal' ? 5.8 : 7.0)) {
        ctx.fillText(run, rx, baseline);
      }
    }
    const drawnText = glyphs.map(g => g.ch).join('');
    const hasDesc = /[gjpqy,;]/u.test(drawnText);
    report.texts.push({ slot: slot.id, text: drawnText,
      x0: left, y0: baseline - (hasBitmap ? Math.max(10, font.cap) : font.cap),
      x1: pen, y1: baseline + (hasBitmap ? 3 : hasDesc ? Math.ceil(font.cap / 3) : 0), clipped: clipped || !!weather });
  }

  // Small urgent knockout pill (<= 60 x 16 px): crisp bright face with dark knocked-out lettering.
  function pill(box: Box, level: number) {
    const [x, y, w, h] = box;
    fill(x, y, w, h, level);
  }

  function rail(slot: HudSlot, [x, y, w, h]: Box) {
    const { modules, ball } = frame.rail;
    if (!modules.length) return;
    const selected = Math.max(0, Math.min(modules.length - 1, ball));
    const step = w / modules.length;
    const bandH = 13;
    fill(x, y + h - 3, w, 1, 5);
    const sx = Math.round(x + step * selected), sw = Math.round(x + step * (selected + 1)) - sx;
    if (night) {
      // Night mode: transparent L0 rail with thin dim border and bright outlined active module box (no knockout fill).
      outline(x, y + 1, w, bandH, 4);
      outline(sx, y + 1, sw, bandH, 13);
    } else {
      // Dark level-1 rail band with a small solid inverted pill on the active selection only.
      fill(x, y + 1, w, bandH, 1);
      pill([sx, y + 1, sw, bandH], Math.min(15, Math.max(14, slot.brightness)));
    }
    modules.forEach((label, i) => {
      const left = Math.round(x + step * i), right = Math.round(x + step * (i + 1));
      const isSelected = i === selected;
      const lvl = isSelected && !night ? 0 : Math.min(15, Math.max(15, slot.brightness));
      text(slot, label, [left + 1, y + 1, Math.max(0, right - left - 2), bandH - 1],
        lvl, isSelected ? pillFont : railMetaFont, 'center');
    });
    const marker = Math.round(sx + sw / 2) - 1;
    if (!night) fill(marker - 1, y + h - 4, 5, 4, 2);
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
  // In Night mode, draw one clean unified outer outline around the contiguous upper-left date/weather strip
  // (matching its Day unified slab silhouette without double vertical seams between adjacent cells).
  const wxStripIds = new Set(['date', 'temperature', 'conditions', 'humidity']);
  if (night) {
    const stripBoxes = visible.filter(s => wxStripIds.has(s.id)).map(s => [s.x, s.y, Number(s.w), Number(s.h)] as Box);
    if (stripBoxes.length) {
      const sx0 = Math.min(...stripBoxes.map(b => b[0]));
      const sy0 = Math.min(...stripBoxes.map(b => b[1]));
      const sx1 = Math.max(...stripBoxes.map(b => b[0] + b[2]));
      const sy1 = Math.max(...stripBoxes.map(b => b[1] + b[3]));
      outline(sx0, sy0, sx1 - sx0, sy1 - sy0, 4);
    }
  }
  for (const slot of visible) {
    const { id, brightness } = slot;
    const box: Box = [slot.x, slot.y, Number(slot.w), Number(slot.h)];
    const [x, y, w, h] = box;
    report.slots.push({ id, kind: slot.kind, box: [x, y, x + w, y + h] });
    if (slot.kind === 'modules') { rail(slot, box); continue; }

    const field = frame.resolve(slot);
    const offline = !frame.bridge && !frame.demo && isBridgeField(slot.field);
    const meetingNow = slot.field === 'meeting.in' && field.value !== null && field.value < 0;
    const emptyCalendar = hasCalendar(frame.data) && (
      (slot.field === 'meeting.in' && field.value === null)
      || (slot.field === 'meeting.title' && !(frame.data.meetings as unknown[] | undefined)?.length)
    );
    const missing = offline || (!meetingNow && field.full === '--');
    const rightSide = x >= WIDTH / 2;
    const rightLower = rightSide && (slot.kind === 'bar' || slot.kind === 'list');
    // Lower-right mirrored bars & list stay as bright as the left side (L14-15 on dark L1 fill), even for '--'.
    const light = rightLower
      ? (missing ? 14 : 15)
      : missing ? Math.min(brightness, dimLevel(12)) : emptyCalendar ? Math.max(13, brightness - 1) : Math.max(14, brightness);
    const value = offline ? '--' : meetingNow ? 'NOW' : fieldText(field);
    const pad: Box = [x + 5, y, w - 10, h - 1];

    if (slot.kind === 'list') {
      const rowPitch = size === 'larger' ? 16 : size === 'large' ? 15 : 12;
      const messageLayout = id === 'messages' ? phosphorMessageRows(size) : undefined;
      const capLines = messageLayout?.rows ?? (size === 'normal' ? 4 : Math.max(1, Math.floor((h - 2) / rowPitch)));
      const firstY = messageLayout ? messageLayout.firstY - rowPitch / 2 : y + 1;
      const maxLines = Math.max(1, Math.min(capLines, Number(slot.lines) || 4));
      const rows = offline ? undefined : listRows(frame.data, field.id, maxLines);
      const bandHeight = h;
      const align: Align = rightSide ? 'right' : 'left';
      if (night) {
        outline(x, y, w, bandHeight, 4);
        fill(rightSide ? 538 : 37, y, 1, bandHeight, rightSide ? 7 : rows?.length ? 6 : 3);
      } else {
        fill(x, y, w, bandHeight, 1);
        fill(rightSide ? 535 : 37, y, 3, bandHeight, rightSide ? 7 : rows?.length ? 6 : 3);
      }
      if (!rows?.length) {
        const blank = emptyListText(slot.field, frame.data);
        text(slot, `${field.short} ${blank}`, [x + 4, firstY, w - 8, rowPitch], rightSide ? 14 : Math.min(brightness, 5), bodyFont, align);
        continue;
      }
      rows.forEach(({ text: row, mark }, index) => {
        const rowY = firstY + index * rowPitch;
        if (mark) {
          const mx = rightSide ? (x + w - 6) : (x + 4);
          fill(mx, rowY + Math.round(rowPitch / 2) - 1, 2, 2, mark === 'waiting' ? 15 : 11);
        }
        const tx = mark ? (rightSide ? x + 4 : x + 9) : x + 4;
        const tw = mark ? w - 13 : w - 8;
        text(slot, row, [tx, rowY, tw, rowPitch], 15, bodyFont, align);
      });
      continue;
    }

    if (slot.kind === 'bar') {
      const label = field.short;
      if (night) {
        outline(x, y, w, h, 3);
        fill(rightSide ? x + w - 1 : x, y, 1, h, rightSide ? 7 : Math.min(light, 6));
        fill(rightSide ? 538 : 37, y, 1, h, rightSide ? 7 : Math.min(light, 6));
      } else {
        fill(x, y, w, h, 1);
        fill(rightSide ? x + w - 1 : x, y, 1, h, rightSide ? 7 : Math.min(light, 6));
        fill(rightSide ? 535 : 37, y, 3, h, rightSide ? 7 : Math.min(light, 6));
      }

      // Compute fill fraction: signed % changes ('chg') map magnitude |v| / max (sign stays in value text).
      let fraction: number | null = null;
      if (field.value !== null && !offline) {
        if (field.type === 'chg') {
          const span = Math.max(0.01, Math.abs(field.max || 3));
          fraction = Math.max(0, Math.min(1, Math.abs(field.value) / span));
        } else if (field.max > field.min) {
          fraction = Math.max(0, Math.min(1, (field.value - field.min) / (field.max - field.min)));
        }
      }

      const barY = y + Math.round((h - 3) / 2);
      if (rightSide) {
        // Mirrored right bar: signed value on left, bar grows right-to-left from right side, right-aligned label on right.
        const valW = 27;
        const lblW = 38;
        const barX = x + valW + 5;
        const barWidth = Math.max(12, w - valW - lblW - 12);
        const valBoxW = size === 'normal' ? valW : barX - (x + 2) - 2;
        const lblBoxX = size === 'normal' ? x + w - lblW - 3 : barX + barWidth + 2;
        const lblBoxW = size === 'normal' ? lblW : (x + w - 2) - lblBoxX;
        let rVal = value;
        if (size !== 'normal' && rVal.endsWith('%') && frame.measure(rVal, barFont) > valBoxW) {
          rVal = rVal.slice(0, -1);
        }
        let rLbl = label;
        if (size !== 'normal' && rLbl.includes(' ') && frame.measure(rLbl, barFont) > lblBoxW) {
          rLbl = frame.hud.FIELD[field.id]?.group === 'LLM usage' ? rLbl.replace(/ /g, '') : rLbl.split(' ')[0];
        }
        text(slot, rVal, [size === 'normal' ? x + 3 : x + 2, y, valBoxW, h - 1], light, barFont, 'right');
        fill(barX, barY, barWidth, 3, missing ? 2 : 3);
        if (fraction !== null && fraction > 0) {
          const length = Math.max(2, Math.round(barWidth * fraction));
          fill(barX + barWidth - length, barY, length, 3, light);
        }
        text(slot, rLbl, [lblBoxX, y, lblBoxW, h - 1], light, barFont, 'right');
      } else {
        const lblW = 35;
        const valW = 25;
        const barX = x + lblW + 5;
        const barWidth = Math.max(12, w - lblW - valW - 12);
        const lblBoxW = size === 'normal' ? lblW : barX - (x + 2) - 2;
        const valBoxX = size === 'normal' ? x + w - valW - 3 : barX + barWidth + 2;
        const valBoxW = size === 'normal' ? valW : (x + w - 2) - valBoxX;
        let lLbl = label;
        if (size !== 'normal' && frame.measure(lLbl, barFont) > lblBoxW) {
          lLbl = lLbl.replace(/\s+/g, '');
        }
        let lVal = value;
        if (size !== 'normal' && lVal.endsWith('%') && frame.measure(lVal, barFont) > valBoxW) {
          lVal = lVal.slice(0, -1);
        }
        text(slot, lLbl, [size === 'normal' ? x + 3 : x + 2, y, lblBoxW, h - 1], light, barFont, 'left');
        fill(barX, barY, barWidth, 3, missing ? 2 : 3);
        if (fraction !== null && fraction > 0) {
          const length = Math.max(2, Math.round(barWidth * fraction));
          fill(barX, barY, length, 3, light);
        }
        text(slot, lVal, [valBoxX, y, valBoxW, h - 1], light, barFont, 'right');
      }
      continue;
    }

    if (id === 'clock') {
      // Big clock header stays unchanged across all HUD text sizes.
      if (night) {
        outline(x, y, w, h, 4);
        fill(x, y, 2, h, 7);
      } else {
        fill(x, y, w, h, 1);
        fill(x, y, 3, h, 7);
        fill(x, y, w, 1, 4);
        fill(x, y + h - 1, w, 1, 3);
      }
      text(slot, value, [x + 8, y, w - 12, h - 1], missing ? light : 15, CLOCK, 'left');
    } else if (id === 'meeting-in') {
      // Small urgent countdown pill: inverted knockout in day, bright outlined box with bright text at night.
      if (!missing && !emptyCalendar && field.id === 'meeting.in' && field.value !== null) {
        const pillH = 14;
        if (night) {
          outline(x + 1, y + 2, w - 2, pillH, 13);
          text(slot, value, [x + 2, y + 2, w - 4, pillH - 1], 15, headerFont, 'center');
        } else {
          fill(x, y, w, h, 1);
          pill([x + 1, y + 2, w - 2, pillH], 15);
          text(slot, value, [x + 2, y + 2, w - 4, pillH - 1], 0, headerFont, 'center');
        }
      } else {
        if (night) {
          outline(x, y, w, h, 4);
        } else {
          fill(x, y, w, h, 1);
          fill(x, y, w, 1, 3);
        }
        text(slot, value, pad, light, metaFont, 'center');
      }
    } else if (id === 'meeting-title') {
      if (night) {
        outline(x, y, w, h, 4);
        fill(x + w - 1, y, 1, h, 6);
      } else {
        fill(x, y, w, h, 1);
        fill(x, y, w, 1, 3);
        fill(x + w - 1, y, 1, h, 5);
      }
      text(slot, field.id === 'meeting.title' ? value.toUpperCase() : value, [x + 4, y, w - 8, h - 1], light, headerFont);
    } else {
      // Date stays at Normal size; weather and exchange grow with HUD text size.
      const cellFont = id === 'date' ? META : metaFont;
      if (night) {
        if (!wxStripIds.has(id)) outline(x, y, w, h, 4);
      } else {
        fill(x, y, w, h, 1);
      }
      if (id === 'exchange') fill(x + w - 1, y, 1, h, Math.min(light, 6));
      const market = id === 'exchange';
      const showLabel = market && field.type !== 'text';
      const cellPad: Box = size === 'normal' || id === 'date' ? pad : [x + 2, y, w - 4, h - 1];
      if (showLabel) {
        const gap = size === 'normal' ? 4 : 2;
        const valueWidth = Math.min(cellPad[2], frame.measure(value, cellFont));
        text(slot, field.short, [cellPad[0], y, cellPad[2] - valueWidth - gap, h - 1], light, cellFont, 'right');
        text(slot, value, [cellPad[0], y, cellPad[2], h - 1], light, cellFont, 'right');
      } else {
        text(slot, value, cellPad, light, cellFont, market ? 'right' : 'left');
      }
    }
  }
  ctx.restore();
  return report;
}

export const phosphorStrata: HudStyle = {
  id: 'phosphor-strata', name: NAME, track: 2, design, resetLabel: NAME, draw,
};
