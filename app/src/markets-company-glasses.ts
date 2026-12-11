// The Markets company view on the glasses (2026-12-10; docs/markets.md 'Company view'). Every page is one 576x288
// picture sent as the SDK's four 288x144 image tiles (its maximum: four images, 288 wide, 144 high), the way the Usage
// and keys pages are drawn: whatever the list font, tables need columns that line up and charts need pixels, and native
// text has neither.
//
// The panel is green and 16 steps of brightness, so nothing here relies on colour:
// - estimates are dimmer than actuals in the tables (his workbooks print them in red) and hollow in the bar charts;
// - every chart has a Y axis (three to five nice values, light gridlines) and an X axis (periods, or clock times);
//   those labels are Scientifica, the smallest picture font, at every page-font setting;
// - the last twelve months (LTM) is a half-lit bar set apart by a gap;
// - stacked segments differ by fill with a 1 px black gap
//   between neighbours (solid, rising hatch, dim, dots, falling hatch, outline: the two hatches are three apart, as
//   rising and falling lines read alike at 4 px when they meet), and the legend repeats each fill beside the segment's
//   name and latest value;
// - a miss is in brackets, a beat is not.
// Values are written on the bars (Eugene likes numbers on bars) in the largest monospace font in which every label
// fits its bar's slot; when none does the labels are left out rather than cut. Every page ends with the source, the
// data time and the delay (Even's Finance track rules).
import { t } from './i18n';
import { drawTickerHeading, fineCells, fineMeasure, fitting, fontHeight, inkByte, INK_MAX, Surface, unitOf, type FineFont, type TurnBackground } from './fine-text';
import { chartDomain, stackColumns, type BarChartModel, type CompanyPage, type CompanyTable, type StackChartModel } from './markets-company';
import { axisNumber, dailyDateTicks, intradayTimeTicks, niceValueTicks, placePeriodLabels, thinLabels, yRect, type XLabel } from './markets-chart-axes';
import { clockText, dailyFacts, dailyHeader, dateText, intradayFacts, intradayPrice, shortDateText } from './markets';
import { dailyPlot, intradayPlot } from './markets-intraday';
import { readerPages } from './text';

const W = 576, H = 288, FRAME = 1, TOP = 4;
// The content box: 3 px inside the frame on each side.
const X0 = FRAME + 3, X1 = W - FRAME - 3;
const GAP_CELLS = 2;

type Inks = { ink: number; dim: number; soft: number; rule: number };
// Brightness steps for the user's level (Extra dimming): text, estimates, the dim segment fill, rules and the zero line.
function inks(level: number): Inks {
  const n = Math.max(1, Math.min(INK_MAX, Math.round(level)));
  const step = (share: number) => inkByte(Math.max(1, Math.round(n * share)));
  return { ink: inkByte(n), dim: step(0.55), soft: step(0.45), rule: step(0.3) };
}
const columnsOf = (font: FineFont) => Math.floor((X1 - X0) / unitOf(font));
const px = (text: string, font: FineFont) => fineCells(text, font) * unitOf(font);
// The longest start of `text` that fits `cells`.
function cutCells(text: string, cells: number, font: FineFont): string {
  let out = '';
  for (const ch of text) { if (fineCells(out + ch, font) > cells) break; out += ch; }
  return out.trimEnd();
}

// ---- Text helpers ----
// The footer (source · data time · delay) on as few rows as fit: whole parts where they fit, a part longer than a row
// broken by characters. Never cut: the delay note is a rule of the Finance track.
export function wrapFooter(text: string, font: FineFont): string[] {
  if (text.includes('\n')) return text.split('\n').flatMap(line => wrapFooter(line, font));
  const columns = columnsOf(font);
  const lines: string[] = [];
  let line = '';
  for (const part of text.split(' · ')) {
    const joined = line ? `${line} · ${part}` : part;
    if (fineCells(joined, font) <= columns) { line = joined; continue; }
    if (line) lines.push(line);
    line = '';
    let piece = '';
    for (const ch of part) {
      if (fineCells(piece + ch, font) > columns) { lines.push(piece); piece = ''; }
      piece += ch;
    }
    line = piece;
  }
  if (line) lines.push(line);
  return lines;
}

export function tickerCompanyFooter(pages: CompanyPage[], at: number, source: string): string {
  const first = pages.findIndex(page => page.kind === 'chart');
  const intraday = pages.findIndex(page => page.kind === 'intraday');
  const hints = [];
  if (at === 0 && intraday > 0) hints.push(`${t('marketsIntraday')} · ${t('pageCounter', intraday + 1, pages.length)}`);
  if (first >= 0 && at < first) {
    const range = first + 1 === pages.length ? String(pages.length) : `${first + 1}–${pages.length}`;
    hints.push(t('marketsSwipeCharts', range));
  }
  return [...hints, source].filter(Boolean).join('\n');
}
// Columns of a table in cells: the widest of its label and its cells.
function tableWidths(table: CompanyTable, font: FineFont): number[] {
  return table.columns.map((column, c) => Math.max(fineCells(column.label, font), ...table.rows.map(row => fineCells(row.cells[c]?.text ?? '', font))));
}
const tableCells = (table: CompanyTable, font: FineFont) => {
  const widths = tableWidths(table, font);
  return Math.max(fineCells(table.title, font), widths.reduce((a, b) => a + b, 0) + GAP_CELLS * (widths.length - 1));
};
const hasHeader = (table: CompanyTable) => table.columns.some(c => c.label);
// A table's height in pixels: title row, the header row and its rule, a row per line, 2 px per rule.
const tableHeight = (table: CompanyTable, font: FineFont) => {
  const lh = fontHeight(font);
  return lh + 2 + (hasHeader(table) ? lh + 2 : 0) + table.rows.length * lh + table.rows.filter(r => r.rule).length * 2;
};

// ---- Layout of each page, measured before drawing: which font fits ----
type Plan = { font: FineFont; footer: string[]; side?: boolean; facts?: string[]; head?: string[] };
const footerTop = (font: FineFont, lines: number) => H - FRAME - 2 - lines * fontHeight(font);
// The height a chart needs at least: title, a plot of 120 px, the period row.
const CHART_PLOT_MIN = 120;
function planFits(page: CompanyPage, font: FineFont, footer: string): Plan | null {
  const lh = fontHeight(font), columns = columnsOf(font);
  const lines = wrapFooter(footer, font);
  const bottom = footerTop(font, lines.length) - 4;
  let y = TOP + lh + 3;
  if (page.kind === 'overview') {
    const facts = wrapFooter(page.facts.join(' · '), font);
    y += facts.length * lh + 4;
    const blocks = [page.valuation, page.forward].filter((b): b is CompanyTable => !!b);
    if (blocks.some(b => tableCells(b, font) > columns)) return null;
    const side = blocks.length === 2 && tableCells(blocks[0], font) + 4 + tableCells(blocks[1], font) <= columns;
    y += side ? Math.max(...blocks.map(b => tableHeight(b, font))) : blocks.reduce((sum, b) => sum + tableHeight(b, font) + 4, 0);
    return y <= bottom ? { font, footer: lines, side, facts } : null;
  }
  if (page.kind === 'table') {
    if (tableCells(page.table, font) > columns) return null;
    y += tableHeight(page.table, font);
    return y <= bottom ? { font, footer: lines } : null;
  }
  if (page.kind === 'quote') {
    return page.lines.every(line => fineCells(line, font) <= columns) && y + page.lines.length * lh <= bottom
      ? { font, footer: lines } : null;
  }
  if (page.kind === 'intraday') {
    const title = page.heading ?? `${t('marketsIntraday')} · ${dateText(page.series.session)}`;
    const head = wrapFooter(title, font);
    const facts = intradayFacts(page.series).flatMap(line => wrapFooter(line, font));
    const labels = head.length + (page.series.previousClose === undefined ? 1 : 2);
    return y + (facts.length + labels) * lh + CHART_PLOT_MIN <= bottom ? { font, footer: lines, facts, head } : null;
  }
  if (page.kind === 'daily') {
    const head = wrapFooter(dailyHeader(page.series), font);
    const facts = dailyFacts(page.series).flatMap(line => wrapFooter(line, font));
    return y + (facts.length + head.length + 1) * lh + CHART_PLOT_MIN <= bottom ? { font, footer: lines, facts, head } : null;
  }
  // A chart: the title row (and the bar legend when it needs its own row), the plot, the period row.
  const legendRow = page.chart.kind === 'bars' && !legendBeside(page.chart, font) ? lh + 2 : 0;
  return y + lh + 3 + legendRow + CHART_PLOT_MIN + lh <= bottom ? { font, footer: lines } : null;
}
// The largest monospace font, from the reader's font down, in which the page fits; the smallest when none does.
export function companyPageFont(page: CompanyPage, readerFont: FineFont, footer: string): FineFont {
  return fitting(readerFont, font => !!planFits(page, font, footer));
}
// Whether a page fits in a font (tests check every page in every language).
export const companyPageFits = (page: CompanyPage, font: FineFont, footer: string) => !!planFits(page, font, footer);

export function quotePicturePages(text: string, base: FineFont, footer: string): CompanyPage[] {
  const font = companyPageFont({ kind: 'quote', lines: [] }, base, footer);
  const line = fontHeight(font), bottom = footerTop(font, wrapFooter(footer, font).length) - 4;
  const rows = Math.max(1, Math.floor((bottom - (TOP + line + 3)) / line));
  return readerPages(text, fineMeasure(font), columnsOf(font) * unitOf(font), rows, Infinity)
    .map(page => ({ kind: 'quote', lines: page.text.split('\n') }));
}
// ---- Drawing ----
function footerRows(s: Surface, lines: string[], font: FineFont, ink: Inks) {
  const lh = fontHeight(font), top = footerTop(font, lines.length);
  s.rect(X0, top - 3, X1 - X0, 1, ink.rule);
  lines.forEach((line, i) => s.text(line, X0, top + i * lh, columnsOf(font), ink.dim));
}
// A table at (x, y): its title, the header row with a rule under it, then the rows; an estimate row dimmer, a total with
// a rule above it. Returns the y under the table.
function drawTable(s: Surface, table: CompanyTable, x: number, y: number, font: FineFont, ink: Inks): number {
  const lh = fontHeight(font), cw = unitOf(font);
  const widths = tableWidths(table, font);
  const width = (widths.reduce((a, b) => a + b, 0) + GAP_CELLS * (widths.length - 1)) * cw;
  const starts = widths.map((_, c) => widths.slice(0, c).reduce((a, b) => a + b + GAP_CELLS, 0));
  s.text(table.title, x, y, fineCells(table.title, font), ink.ink);
  y += lh + 2;
  const cell = (text: string, c: number, level: number) => {
    const cells = fineCells(text, font);
    const left = table.columns[c].align === 'right' ? starts[c] + widths[c] - cells : starts[c];
    s.text(text, x + left * cw, y, cells, level);
  };
  if (hasHeader(table)) {
    table.columns.forEach((column, c) => cell(column.label, c, ink.dim));
    y += lh;
    s.rect(x, y, width, 1, ink.rule);
    y += 2;
  }
  for (const row of table.rows) {
    if (row.rule) { s.rect(x, y, width, 1, ink.rule); y += 2; }
    row.cells.forEach((c, i) => cell(c.text, i, c.tone === 'estimate' || row.estimate ? ink.dim : ink.ink));
    y += lh;
  }
  return y;
}

function drawOverview(s: Surface, page: Extract<CompanyPage, { kind: 'overview' }>, plan: Plan, ink: Inks) {
  const font = plan.font, lh = fontHeight(font), cw = unitOf(font);
  let y = TOP + lh + 3;
  for (const line of plan.facts ?? []) { s.text(line, X0, y, columnsOf(font), ink.dim); y += lh; }
  y += 4;
  const blocks = [page.valuation, page.forward].filter((b): b is CompanyTable => !!b);
  if (plan.side) {
    drawTable(s, blocks[0], X0, y, font, ink);
    // The forward table at the right edge, so the two read as two columns of the page.
    drawTable(s, blocks[1], X0 + (columnsOf(font) - tableCells(blocks[1], font)) * cw, y, font, ink);
  } else for (const block of blocks) y = drawTable(s, block, X0, y, font, ink) + 4;
  footerRows(s, plan.footer, font, ink);
}

function drawTablePage(s: Surface, table: CompanyTable, plan: Plan, ink: Inks) {
  const font = plan.font, lh = fontHeight(font);
  drawTable(s, table, X0, TOP + lh + 3, font, ink);
  footerRows(s, plan.footer, font, ink);
}

// ---- Charts ----
// Segment fills, in the data's segment order; neighbours always differ in kind.
type Fill = (s: Surface, x: number, y: number, w: number, h: number, ink: Inks) => void;
const outline = (s: Surface, x: number, y: number, w: number, h: number, level: number) => {
  if (w <= 0 || h <= 0) return;
  s.rect(x, y, w, 1, level); s.rect(x, y + h - 1, w, 1, level); s.rect(x, y, 1, h, level); s.rect(x + w - 1, y, 1, h, level);
};
const FILLS: Fill[] = [
  (s, x, y, w, h, ink) => s.rect(x, y, w, h, ink.ink),
  (s, x, y, w, h, ink) => { s.pattern(x, y, w, h, ink.ink, (px, py) => (px + py) % 4 === 0); outline(s, x, y, w, h, ink.ink); },
  (s, x, y, w, h, ink) => s.rect(x, y, w, h, ink.soft),
  (s, x, y, w, h, ink) => { s.pattern(x, y, w, h, ink.ink, (px, py) => px % 2 === 0 && py % 2 === 0); outline(s, x, y, w, h, ink.ink); },
  (s, x, y, w, h, ink) => { s.pattern(x, y, w, h, ink.ink, (px, py) => ((px - py) % 4 + 4) % 4 === 0); outline(s, x, y, w, h, ink.ink); },
  (s, x, y, w, h, ink) => outline(s, x, y, w, h, ink.ink),
];
export const SEGMENT_FILLS = FILLS.length;

// The label font of a chart: the largest monospace font from the page's down in which every label fits `room` px.
function labelFont(base: FineFont, texts: string[], room: number): FineFont | null {
  const fits = (f: FineFont) => texts.every(text => px(text, f) <= room);
  const font = fitting(base, fits);
  return fits(font) ? font : null;
}
// The bar legend (Actual / Estimate keys) on the title row when both kinds are shown and it fits there.
const barKeys = (chart: BarChartModel) => chart.points.some(p => p.kind === 'estimate') && chart.points.some(p => p.kind !== 'estimate')
  ? [t('marketsCoActual'), t('marketsCoEstimate')] : [];
const keyCells = (keys: string[], font: FineFont) => keys.reduce((sum, key) => sum + Math.ceil(14 / unitOf(font)) + fineCells(key, font) + GAP_CELLS, 0);
function legendBeside(chart: BarChartModel, font: FineFont): boolean {
  const keys = barKeys(chart);
  return !keys.length || fineCells(chart.title, font) + GAP_CELLS + keyCells(keys, font) <= columnsOf(font);
}
function drawKeys(s: Surface, keys: string[], x: number, y: number, font: FineFont, ink: Inks) {
  const lh = fontHeight(font), cw = unitOf(font);
  keys.forEach((key, i) => {
    const sy = y + Math.floor((lh - 8) / 2);
    if (i === 0) s.rect(x, sy, 10, 8, ink.ink); else outline(s, x, sy, 10, 8, ink.ink);
    x += Math.ceil(14 / cw) * cw;
    s.text(key, x, y, fineCells(key, font), ink.dim);
    x += (fineCells(key, font) + GAP_CELLS) * cw;
  });
}

// The plot's vertical scale: labels get their own room above the highest and below the lowest bar.
function scale(domain: [number, number], top: number, bottom: number) {
  const [lo, hi] = domain;
  const span = hi - lo || 1;
  return (v: number) => Math.round(top + (hi - v) / span * (bottom - top));
}

// Axis labels stay in the smallest picture font (Eugene, 2026-12-11: the page font was too big on the axes).
const AXIS_FONT: FineFont = 'scientifica';
function yGutter(texts: string[]): { font: FineFont; width: number } {
  return { font: AXIS_FONT, width: Math.max(8, ...texts.map(text => px(text, AXIS_FONT))) + 8 };
}

// The axis lines and their labels. Y labels sit in the gutter; X labels sit under the axis.
// Gridlines are drawn by the caller, under the series, so a bar or the line stays on top of them.
function drawAxes(s: Surface, plotLeft: number, plotRight: number, scaleTop: number, axisBottom: number, xTop: number,
  yTicks: Array<{ y: number; text: string }>, yFont: FineFont, xLabels: XLabel[], xFont: FineFont, ink: Inks) {
  const yh = fontHeight(yFont);
  // A label may hang half its height past the axis line, and stops short of the X labels.
  const clampBottom = Math.min(axisBottom + Math.ceil(yh / 2), xTop - 1);
  const labelled = thinLabels(yTicks, tick => {
    const w = px(tick.text, yFont);
    return yRect(tick.text, tick.y, yh, plotLeft - 5 - w, w, scaleTop, clampBottom);
  }, 1, (tick, index) => index === 0 || index === yTicks.length - 1 || tick.text === '0');
  s.rect(plotLeft, scaleTop, 1, Math.max(1, axisBottom - scaleTop), ink.ink);
  s.rect(plotLeft, axisBottom, Math.max(1, plotRight - plotLeft), 1, ink.ink);
  s.font = yFont;
  for (const tick of labelled) {
    const w = px(tick.text, yFont);
    const box = yRect(tick.text, tick.y, yh, plotLeft - 5 - w, w, scaleTop, clampBottom);
    s.rect(plotLeft - 3, Math.round(tick.y), 3, 1, ink.ink);
    s.text(tick.text, box.left, box.top, fineCells(tick.text, yFont), ink.ink);
  }
  s.font = xFont;
  for (const label of xLabels) {
    const w = px(label.text, xFont);
    const left = label.anchor === 'start' ? label.x : label.anchor === 'end' ? label.x - w : label.x - w / 2;
    s.text(label.text, Math.round(left), xTop, fineCells(label.text, xFont), ink.dim);
  }
}

function drawBarChart(s: Surface, chart: BarChartModel, plan: Plan, ink: Inks) {
  const font = plan.font, lh = fontHeight(font), cw = unitOf(font);
  const keys = barKeys(chart), beside = legendBeside(chart, font);
  const titleY = TOP + lh + 3;
  const titleCells = columnsOf(font) - (beside && keys.length ? keyCells(keys, font) : 0);
  s.text(chart.title, X0, titleY, titleCells);
  if (keys.length) {
    const cells = keyCells(keys, font) - GAP_CELLS;
    drawKeys(s, keys, beside ? X0 + (columnsOf(font) - cells) * cw : X0, beside ? titleY : titleY + lh + 3, font, ink);
  }
  const areaTop = titleY + lh + 3 + (beside ? 0 : lh + 2) + 2;
  const areaBottom = footerTop(font, plan.footer.length) - 5;
  const domain = chartDomain(chart);
  const axis = niceValueTicks(domain[0], domain[1], true);
  const yLabels = axis.values.map(v => axisNumber(v, axis.step));
  const gutter = yGutter(yLabels);
  const plotLeft = X0 + gutter.width, plotRight = X1;
  // Slots: one per bar; LTM after half a slot of gap, so it reads as apart from the fiscal years.
  const ltm = chart.points.some(p => p.kind === 'ltm');
  const slot = (plotRight - plotLeft) / (chart.points.length + (ltm ? 0.5 : 0));
  const centre = (i: number) => plotLeft + slot * (i + 0.5 + (ltm && chart.points[i].kind === 'ltm' ? 0.5 : 0));
  const barW = Math.max(3, Math.min(44, Math.floor(slot * 0.6)));
  const valueFont = labelFont(font, chart.points.map(p => p.text), slot - 4);
  const tickFont = AXIS_FONT;
  const vh = valueFont ? fontHeight(valueFont) + 1 : 0, th = fontHeight(tickFont), yh = fontHeight(gutter.font);
  const tickY = areaBottom - th;
  const axisBottom = tickY - 2;
  const scaleTop = areaTop + Math.max(vh, Math.ceil(yh / 2));
  const scaleBottom = axisBottom - Math.max(domain[0] < 0 ? vh : 0, Math.ceil(yh / 2));
  const y = scale([axis.min, axis.max], scaleTop, Math.max(scaleTop + 1, scaleBottom));
  const zero = y(0);
  const yTicks = axis.values.map(v => ({ y: y(v), text: axisNumber(v, axis.step) }));
  for (const tick of yTicks) if (Math.abs(tick.y - zero) > 1) s.rect(plotLeft, tick.y, plotRight - plotLeft, 1, ink.rule);
  chart.points.forEach((p, i) => {
    const x = Math.round(centre(i) - barW / 2);
    const top = Math.min(y(p.value), zero), height = Math.max(1, Math.abs(y(p.value) - zero));
    if (p.kind === 'estimate') outline(s, x, top, barW, height, ink.ink);
    else if (p.kind === 'ltm') { s.pattern(x, top, barW, height, ink.ink, (a, b) => (a + b) % 2 === 0); outline(s, x, top, barW, height, ink.ink); }
    else s.rect(x, top, barW, height, ink.ink);
    if (valueFont) {
      const w = px(p.text, valueFont);
      const ly = p.value >= 0 ? top - vh : top + height + 1;
      s.font = valueFont;
      s.text(p.text, Math.round(centre(i) - w / 2), ly, fineCells(p.text, valueFont), p.kind === 'estimate' ? ink.dim : ink.ink);
    }
  });
  s.rect(plotLeft, zero, plotRight - plotLeft, 1, ink.rule);
  const periods = placePeriodLabels(chart.points.map(p => p.short), chart.points.map((_, i) => centre(i)), text => px(text, tickFont), th, 2);
  drawAxes(s, plotLeft, plotRight, scaleTop, axisBottom, tickY, yTicks, gutter.font, periods, tickFont, ink);
  s.font = font;
  footerRows(s, plan.footer, font, ink);
}

// The stacked chart: columns on the left, the legend on the right (fill, name, the latest period's value; then the
// total, and the net mark when a column has both gains and losses).
function drawStackChart(s: Surface, chart: StackChartModel, plan: Plan, ink: Inks) {
  const font = plan.font, lh = fontHeight(font), cw = unitOf(font);
  const titleY = TOP + lh + 3;
  s.text(chart.title, X0, titleY, columnsOf(font));
  const columns = stackColumns(chart);
  const mixed = columns.some(c => c.top > 0 && c.bottom < 0);
  // The legend: series listed top-down as the stack reads (the last series is on top), values right-aligned.
  const rows = chart.series.map((series, i) => ({ fill: i, name: series.name, value: chart.latestText[i] })).reverse();
  const totalText = chart.totalText[chart.latest] || '-';
  const valueCells = Math.max(fineCells(chart.periods[chart.latest], font), fineCells(totalText, font), ...rows.map(r => fineCells(r.value, font)));
  const swatchCells = Math.ceil(14 / cw);
  // At most 40 % of the width; long names give way.
  const legendCells = Math.min(Math.floor(columnsOf(font) * 0.4), swatchCells + Math.max(fineCells(t('marketsCoTotal'), font), ...rows.map(r => fineCells(r.name, font))) + GAP_CELLS + valueCells);
  const nameCells = legendCells - swatchCells - GAP_CELLS - valueCells;
  const legendX = X0 + (columnsOf(font) - legendCells) * cw;
  let ly = titleY + lh + 5;
  const period = chart.periods[chart.latest];
  s.text(period, legendX + (legendCells - fineCells(period, font)) * cw, ly, fineCells(period, font), ink.dim);
  ly += lh;
  const bottom = footerTop(font, plan.footer.length) - 5;
  for (const row of rows) {
    if (ly + lh > bottom - lh) break;
    FILLS[row.fill % FILLS.length](s, legendX, ly + Math.floor((lh - 8) / 2), 10, 8, ink);
    // A name longer than its room ends in '.', so a cut is visible (a figure is never cut: it is left out instead).
    const name = fineCells(row.name, font) <= nameCells ? row.name : `${cutCells(row.name, nameCells - 1, font)}.`;
    s.text(name, legendX + swatchCells * cw, ly, nameCells, ink.ink);
    s.text(row.value, legendX + (legendCells - fineCells(row.value, font)) * cw, ly, fineCells(row.value, font), ink.ink);
    ly += lh;
  }
  s.rect(legendX, ly + 1, legendCells * cw, 1, ink.rule);
  ly += 3;
  if (mixed) s.rect(legendX, ly + Math.floor(lh / 2) - 1, 10, 2, ink.ink);
  s.text(t('marketsCoTotal'), legendX + swatchCells * cw, ly, nameCells, ink.ink);
  s.text(totalText, legendX + (legendCells - fineCells(totalText, font)) * cw, ly, fineCells(totalText, font), ink.ink);
  // The plot: left of the legend, with the Y gutter inside that.
  const domain = chartDomain(chart);
  const axis = niceValueTicks(domain[0], domain[1], true);
  const gutter = yGutter(axis.values.map(v => axisNumber(v, axis.step)));
  const plotLeft = X0 + gutter.width;
  const plotX1 = legendX - 3 * cw;
  const slot = Math.max(4, (plotX1 - plotLeft) / chart.periods.length);
  const barW = Math.max(3, Math.min(48, Math.floor(slot * 0.6)));
  const centre = (i: number) => plotLeft + slot * (i + 0.5);
  const valueFont = labelFont(font, chart.totalText.filter(Boolean), slot - 2);
  const tickFont = AXIS_FONT;
  const vh = valueFont ? fontHeight(valueFont) + 1 : 0, th = fontHeight(tickFont), yh = fontHeight(gutter.font);
  const tickY = bottom - th;
  const axisBottom = tickY - 2;
  const scaleTop = titleY + lh + 5 + Math.max(vh, Math.ceil(yh / 2));
  const scaleBottom = axisBottom - Math.max(domain[0] < 0 ? vh : 0, Math.ceil(yh / 2));
  const y = scale([axis.min, axis.max], scaleTop, Math.max(scaleTop + 1, scaleBottom));
  const zero = y(0);
  const yTicks = axis.values.map(v => ({ y: y(v), text: axisNumber(v, axis.step) }));
  for (const tick of yTicks) if (Math.abs(tick.y - zero) > 1) s.rect(plotLeft, tick.y, Math.max(1, plotX1 - plotLeft), 1, ink.rule);
  columns.forEach((column, i) => {
    const x = Math.round(centre(i) - barW / 2);
    for (const piece of column.pieces) {
      const a = y(piece.from), b = y(piece.to);
      // 1 px of black between a piece and the next one out from zero (the surface gap).
      const top = Math.min(a, b) + (piece.value > 0 ? 1 : 0), height = Math.abs(a - b) - 1;
      if (height > 0) FILLS[piece.series % FILLS.length](s, x, top, barW, height, ink);
    }
    const total = chart.totals[i];
    if (total !== null && mixed && column.top > 0 && column.bottom < 0) {
      // The net mark: a 2 px bar across the column at the net value, with black above and below so it reads on any fill.
      const ny = y(total);
      s.rect(x - 3, ny - 2, barW + 6, 4, 0);
      s.rect(x - 3, ny - 1, barW + 6, 2, ink.ink);
    }
    if (valueFont && total !== null) {
      const text = chart.totalText[i], w = px(text, valueFont);
      const ty = total >= 0 ? y(column.top) - vh : y(column.bottom) + 1;
      s.font = valueFont;
      s.text(text, Math.round(centre(i) - w / 2), ty, fineCells(text, valueFont), ink.ink);
    }
  });
  s.rect(plotLeft, zero, Math.max(1, plotX1 - plotLeft), 1, ink.rule);
  const periods = placePeriodLabels(chart.short, chart.short.map((_, i) => centre(i)), text => px(text, tickFont), th, 2);
  drawAxes(s, plotLeft, plotX1, scaleTop, axisBottom, tickY, yTicks, gutter.font, periods, tickFont, ink);
  s.font = font;
  footerRows(s, plan.footer, font, ink);
}

function drawIntraday(s: Surface, page: Extract<CompanyPage, { kind: 'intraday' }>, plan: Plan, ink: Inks) {
  const { series } = page, font = plan.font, lh = fontHeight(font), columns = columnsOf(font);
  const title = page.heading ?? `${t('marketsIntraday')} · ${dateText(series.session)}`;
  const head = plan.head ?? wrapFooter(title, font);
  const facts = plan.facts ?? intradayFacts(series).flatMap(line => wrapFooter(line, font));
  const extra = series.previousClose === undefined ? [] : [`${t('marketsPreviousClose')} ${intradayPrice(series, series.previousClose)}`];
  let y = TOP + lh + 3;
  for (const line of head) { s.text(line, X0, y, columns, ink.dim); y += lh; }
  for (const line of [...facts, ...extra]) { s.text(line, X0, y, columns, ink.ink); y += lh; }
  // The currency once, on the title row, when the title fits on one row and still has room.
  const unit = series.currency ?? '';
  if (unit && head.length === 1 && fineCells(head[0], font) + GAP_CELLS + fineCells(unit, font) <= columns) {
    s.text(unit, X0 + (columns - fineCells(unit, font)) * unitOf(font), TOP + lh + 3, fineCells(unit, font), ink.dim);
  }
  const axisH = fontHeight(AXIS_FONT);
  const ticks = footerTop(font, plan.footer.length) - axisH - 5;
  const yLabels = plotAxisLabels(series);
  const gutter = yGutter(yLabels);
  const plotLeft = X0 + gutter.width, plotRight = X1 - 2;
  const yh = fontHeight(gutter.font);
  const scaleTop = y + Math.ceil(yh / 2);
  const axisBottom = ticks - 2 - Math.ceil(yh / 2);
  const plot = intradayPlot(series, plotLeft + 1, scaleTop, Math.max(8, plotRight - plotLeft - 2), Math.max(8, axisBottom - scaleTop));
  const yTicks = plot.axis.values.map(v => ({ y: Math.round(plot.yAt(v)), text: axisNumber(v, plot.axis.step) }));
  for (const tick of yTicks) if (plot.baseline === undefined || Math.abs(tick.y - plot.baseline) > 1) {
    s.rect(plotLeft, Math.round(tick.y), Math.max(1, plotRight - plotLeft), 1, ink.rule);
  }
  if (plot.baseline !== undefined) {
    const baseline = Math.round(plot.baseline);
    s.pattern(plotLeft, baseline, Math.max(1, plotRight - plotLeft), 1, ink.dim, x => x % 8 < 4);
  }
  for (let i = 1; i < plot.points.length; i++) {
    const a = plot.points[i - 1], b = plot.points[i];
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))));
    for (let j = 0; j <= steps; j++) {
      const x = Math.round(a.x + (b.x - a.x) * j / steps), py = Math.round(a.y + (b.y - a.y) * j / steps);
      s.rect(x, py, 1, 2, ink.ink);
    }
  }
  const last = plot.points.at(-1)!;
  s.rect(Math.round(last.x) - 1, Math.round(last.y) - 1, 3, 3, ink.ink);
  const times = intradayTimeTicks(plot.first, plot.last);
  const timeLabels: XLabel[] = times.map((t, i) => {
    const text = clockText(t);
    const anchor = i === 0 ? 'start' as const : i === times.length - 1 ? 'end' as const : 'middle' as const;
    const x = i === 0 ? plotLeft : i === times.length - 1 ? plotRight : plot.xAt(t);
    return { text, x, width: px(text, AXIS_FONT), height: axisH, anchor };
  });
  const placed = thinLabels(timeLabels, label => {
    const left = label.anchor === 'start' ? label.x : label.anchor === 'end' ? label.x - label.width : label.x - label.width / 2;
    return { left, right: left + label.width, top: ticks, bottom: ticks + lh, text: label.text };
  }, 2);
  drawAxes(s, plotLeft, plotRight, scaleTop, axisBottom, ticks, yTicks, gutter.font, placed, AXIS_FONT, ink);
  s.font = font;
  footerRows(s, plan.footer, font, ink);
}

function drawDaily(s: Surface, page: Extract<CompanyPage, { kind: 'daily' }>, plan: Plan, ink: Inks) {
  const { series } = page, font = plan.font, lh = fontHeight(font), columns = columnsOf(font);
  const head = plan.head ?? wrapFooter(dailyHeader(series), font);
  const facts = plan.facts ?? dailyFacts(series).flatMap(line => wrapFooter(line, font));
  let y = TOP + lh + 3;
  for (const line of head) { s.text(line, X0, y, columns, ink.dim); y += lh; }
  for (const line of facts) { s.text(line, X0, y, columns, ink.ink); y += lh; }
  const unit = series.currency ?? '';
  if (unit && head.length === 1 && fineCells(head[0], font) + GAP_CELLS + fineCells(unit, font) <= columns) {
    s.text(unit, X0 + (columns - fineCells(unit, font)) * unitOf(font), TOP + lh + 3, fineCells(unit, font), ink.dim);
  }
  const axisH = fontHeight(AXIS_FONT);
  const ticks = footerTop(font, plan.footer.length) - axisH - 5;
  const probe = dailyPlot(series, 0, 0, 10, 10);
  const yLabels = probe.axis.values.map(v => axisNumber(v, probe.axis.step));
  const gutter = yGutter(yLabels);
  const plotLeft = X0 + gutter.width, plotRight = X1 - 2;
  const yh = fontHeight(gutter.font);
  const scaleTop = y + Math.ceil(yh / 2);
  const axisBottom = ticks - 2 - Math.ceil(yh / 2);
  const plot = dailyPlot(series, plotLeft + 1, scaleTop, Math.max(8, plotRight - plotLeft - 2), Math.max(8, axisBottom - scaleTop));
  const yTicks = plot.axis.values.map(v => ({ y: Math.round(plot.yAt(v)), text: axisNumber(v, plot.axis.step) }));
  for (const tick of yTicks) {
    s.rect(plotLeft, Math.round(tick.y), Math.max(1, plotRight - plotLeft), 1, ink.rule);
  }
  for (let i = 1; i < plot.points.length; i++) {
    const a = plot.points[i - 1], b = plot.points[i];
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))));
    for (let j = 0; j <= steps; j++) {
      const x = Math.round(a.x + (b.x - a.x) * j / steps), py = Math.round(a.y + (b.y - a.y) * j / steps);
      s.rect(x, py, 1, 2, ink.ink);
    }
  }
  const last = plot.points.at(-1)!;
  s.rect(Math.round(last.x) - 1, Math.round(last.y) - 1, 3, 3, ink.ink);
  const dates = dailyDateTicks(plot.first, plot.last);
  const dateLabels: XLabel[] = dates.map((d, i) => {
    const text = shortDateText(d);
    const anchor = i === 0 ? 'start' as const : i === dates.length - 1 ? 'end' as const : 'middle' as const;
    const x = i === 0 ? plotLeft : i === dates.length - 1 ? plotRight : plot.xAt(d);
    return { text, x, width: px(text, AXIS_FONT), height: axisH, anchor };
  });
  const placed = thinLabels(dateLabels, label => {
    const left = label.anchor === 'start' ? label.x : label.anchor === 'end' ? label.x - label.width : label.x - label.width / 2;
    return { left, right: left + label.width, top: ticks, bottom: ticks + lh, text: label.text };
  }, 2);
  drawAxes(s, plotLeft, plotRight, scaleTop, axisBottom, ticks, yTicks, gutter.font, placed, AXIS_FONT, ink);
  s.font = font;
  footerRows(s, plan.footer, font, ink);
}

function plotAxisLabels(series: Extract<CompanyPage, { kind: 'intraday' }>['series']): string[] {
  const plot = intradayPlot(series, 0, 0, 10, 10);
  return plot.axis.values.map(v => axisNumber(v, plot.axis.step));
}
// One page as the four tiles, in the font that fits it (companyPageFont), at the user's brightness.
export function renderCompanyPage(page: CompanyPage, readerFont: FineFont, level: number, at: number, count: number, footer: string,
  heading = page.kind === 'overview' ? page.title : '', background: TurnBackground = 'none', halo = false): number[][] {
  const font = companyPageFont(page, readerFont, footer);
  const plan = planFits(page, font, footer) ?? { font, footer: wrapFooter(footer, font), side: false, facts: page.kind === 'overview' ? wrapFooter(page.facts.join(' · '), font) : [] };
  const ink = inks(level);
  const s = new Surface(font, ink.ink);
  s.frame();
  drawTickerHeading(s, heading, t('pageCounter', at + 1, count), X0, TOP, X1 - X0, background, halo);
  if (page.kind === 'overview') drawOverview(s, page, plan, ink);
  else if (page.kind === 'table') drawTablePage(s, page.table, plan, ink);
  else if (page.kind === 'intraday') drawIntraday(s, page, plan, ink);
  else if (page.kind === 'daily') drawDaily(s, page, plan, ink);
  else if (page.kind === 'quote') {
    const line = fontHeight(font);
    page.lines.forEach((text, i) => s.text(text, X0, TOP + line + 3 + i * line, columnsOf(font)));
    footerRows(s, plan.footer, font, ink);
  }
  else if (page.chart.kind === 'bars') drawBarChart(s, page.chart, plan, ink);
  else drawStackChart(s, page.chart, plan, ink);
  return s.tiles();
}
