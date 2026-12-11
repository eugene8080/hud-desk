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
import { anrHistoryForPeriod, brokerDateShort, brokerRatingText, chartDomain, stackColumns, targetPriceText, upsideText, type AnalystSummaryModel, type BarChartModel, type CompanyPage, type CompanyTable, type StackChartModel } from './markets-company';
import { anrDateTicks, axisNumber, dailyDateTicks, intradayTimeTicks, niceValueTicks, placePeriodLabels, seriesExtent, thinLabels, xRect, yRect, type XLabel } from './markets-chart-axes';
import { clockText, dailyFacts, dailyHeader, dateText, fixed, formatPrice, intradayFacts, intradayPrice, shortDateText } from './markets';
import type { AnalystHistoryPoint, AnalystPeriod } from './markets-contract';
import { dailyPlot, intradayPlot } from './markets-intraday';
import { readerPages } from './text';

const W = 576, H = 288, FRAME = 1, TOP = 4;
// The content box: 3 px inside the frame on each side.
const X0 = FRAME + 3, X1 = W - FRAME - 3;
const GAP_CELLS = 2;

type Inks = { ink: number; dim: number; soft: number; rule: number; buyBar: number; holdBar: number; sellBar: number };
// Brightness steps for the user's level (Extra dimming): text, estimates, segment fills, rules, and ANR 3-step bars (Buy brightest, Sell dimmest).
function inks(level: number): Inks {
  const n = Math.max(1, Math.min(INK_MAX, Math.round(level)));
  const step = (share: number, min = 1) => inkByte(Math.max(min, Math.round(n * share)));
  const buyLevel = Math.max(3, Math.round(n * 0.44));
  const holdLevel = Math.max(2, Math.min(buyLevel - 1, Math.round(n * 0.24)));
  const sellLevel = Math.max(1, Math.min(holdLevel - 1, Math.round(n * 0.12)));
  return {
    ink: inkByte(n), dim: step(0.55), soft: step(0.45), rule: step(0.3),
    buyBar: inkByte(buyLevel), holdBar: inkByte(holdLevel), sellBar: inkByte(sellLevel),
  };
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
  let last = -1;
  for (let i = pages.length - 1; i >= 0; i--) if (pages[i].kind === 'chart') { last = i; break; }
  const intraday = pages.findIndex(page => page.kind === 'intraday');
  const hints = [];
  if (at === 0 && intraday > 0) hints.push(`${t('marketsIntraday')} · ${t('pageCounter', intraday + 1, pages.length)}`);
  if (first >= 0 && at < first) {
    const range = first === last ? String(first + 1) : `${first + 1}–${last + 1}`;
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

export function anrPeriodLabel(period: AnalystPeriod): string {
  return period === '6M' ? t('marketsCoAnr6m') : period === '1Y' ? t('marketsCoAnr1y') : period === '5Y' ? t('marketsCoAnr5y') : t('marketsCoAnr2y');
}

// ---- ANR screen layout (Bloomberg ANR style: left stats column + right 2Y chart & spread panel) ----
const MIN_BROKER_FIRM_CELLS = 12;
const ANR_CHART_MIN_W = 230;
const ANR_CHART_MIN_H = 120;

type AnrStatRow = {
  label: string;
  value: string;
  swatch?: 'buy' | 'hold' | 'sell';
  arrow?: 'up' | 'down';
  rule?: boolean;
  dim?: boolean;
};

function anrStatRows(summary: AnalystSummaryModel): AnrStatRow[] {
  const rows: AnrStatRow[] = [];
  if (summary.consensus !== undefined) {
    rows.push({
      label: t('marketsCoConsensus'),
      value: `${fixed(summary.consensus, 2)}`,
      ...(summary.consensusDir === 'up' || summary.consensusDir === 'down' ? { arrow: summary.consensusDir } : {}),
    });
  }
  if (summary.hasCounts) {
    const pct = (p: number | undefined) => (p !== undefined ? `${fixed(p, 0)}%` : '');
    rows.push({ label: t('marketsCoBuy'), value: `${pct(summary.buyPct)} (${summary.buy})`, swatch: 'buy' });
    rows.push({ label: t('marketsCoHold'), value: `${pct(summary.holdPct)} (${summary.hold})`, swatch: 'hold', dim: true });
    rows.push({ label: t('marketsCoSell'), value: `${pct(summary.sellPct)} (${summary.sell})`, swatch: 'sell', dim: true });
  }
  const hasPrices = summary.targetMean !== undefined || summary.targetMedian !== undefined || summary.price !== undefined
    || summary.currency !== undefined || summary.upsidePct !== undefined || summary.ltmReturnPct !== undefined;
  let needRule = rows.length > 0 && hasPrices;
  const push = (row: AnrStatRow) => {
    if (needRule) { row.rule = true; needRule = false; }
    rows.push(row);
  };
  const tgt = summary.targetMean ?? summary.targetMedian;
  if (tgt !== undefined) {
    const ratio = summary.targetCount !== undefined && summary.targetAnalysts !== undefined
      ? ` ${summary.targetCount}/${summary.targetAnalysts}` : '';
    push({ label: t('marketsCoTgt12m'), value: `${targetPriceText(tgt, summary.currency, true)}${ratio}` });
  }
  if (summary.price !== undefined) {
    push({ label: t('marketsCoLastPx'), value: targetPriceText(summary.price, summary.currency, false) });
  }
  if (summary.currency) {
    push({ label: t('marketsCoCurrency'), value: summary.currency, dim: true });
  }
  if (summary.upsidePct !== undefined) {
    push({ label: t('marketsCoRetPot'), value: upsideText(summary.upsidePct) });
  }
  if (summary.ltmReturnPct !== undefined) {
    push({ label: t('marketsCoLtmRet'), value: upsideText(summary.ltmReturnPct) });
  }
  return rows;
}

type AnrPlan = {
  rows: AnrStatRow[];
  leftCells: number;
  leftWidthPx: number;
  points: AnalystHistoryPoint[];
  period: AnalystPeriod;
};

function planAnrPage(page: Extract<CompanyPage, { kind: 'anr' }>, font: FineFont, footerLines: string[], period: AnalystPeriod): AnrPlan | null {
  const lh = fontHeight(font), cw = unitOf(font), columns = columnsOf(font);
  const bottom = footerTop(font, footerLines.length) - 4;
  const top = TOP + lh + 3;
  const availH = bottom - top;
  const rows = anrStatRows(page.summary);
  const rules = rows.filter(r => r.rule).length;
  const rowsH = rows.length * lh + rules * 3;
  if (rowsH > availH) return null;

  const points = anrHistoryForPeriod(page.history, page.historyMonthly, period);
  const hasChart = points.length >= 2;
  const swatchCells = Math.ceil(9 / cw);
  const arrowCells = Math.ceil(7 / cw);
  const labelCells = Math.max(1, ...rows.map(r => (r.swatch ? swatchCells : 0) + fineCells(r.label, font)));
  const valueCells = Math.max(1, ...rows.map(r => fineCells(r.value, font) + (r.arrow ? arrowCells : 0)));
  const leftCells = labelCells + 1 + valueCells;
  if (leftCells > columns) return null;
  const leftWidthPx = leftCells * cw;

  if (hasChart) {
    const chartW = (X1 - X0) - leftWidthPx - 8;
    if (chartW < ANR_CHART_MIN_W || availH < ANR_CHART_MIN_H) return null;
  }
  return { rows, leftCells, leftWidthPx, points, period };
}

type BrokerRowText = { firm: string; rating: string; bucket?: 'buy' | 'hold' | 'sell'; target: string; date: string };
type AnalystsPlan = {
  rows: BrokerRowText[];
  shown: number;
  firmCells: number;
  ratingCells: number;
  targetCells: number;
  dateCells: number;
  footer: string[];
};

function planAnalystsPage(page: Extract<CompanyPage, { kind: 'analysts' }>, font: FineFont, footer: string): AnalystsPlan | null {
  const lh = fontHeight(font), columns = columnsOf(font);
  let y = TOP + lh + 3;
  y += lh + 2; // 'Analysts' title row
  y += lh + 2; // column headers + 1 px rule

  const makeFooter = (n: number) => wrapFooter([t('marketsCoAnalystsRange', n, page.totalBrokers), footer].filter(Boolean).join('\n'), font);
  let footerLines = makeFooter(page.brokers.length);
  let bottom = footerTop(font, footerLines.length) - 4;
  let shown = Math.min(page.brokers.length, Math.floor((bottom - y) / lh));
  if (shown < 1) return null;
  footerLines = makeFooter(shown);
  bottom = footerTop(font, footerLines.length) - 4;
  while (shown > 0 && y + shown * lh > bottom) {
    shown--;
    if (shown > 0) {
      footerLines = makeFooter(shown);
      bottom = footerTop(font, footerLines.length) - 4;
    }
  }
  if (shown < 1) return null;

  const rows: BrokerRowText[] = page.brokers.slice(0, shown).map(b => ({
    firm: b.firm,
    rating: brokerRatingText(b, false),
    bucket: b.bucket,
    target: b.target !== undefined ? targetPriceText(b.target, page.currency, true) : '-',
    date: brokerDateShort(b.date, page.asOf),
  }));
  const ratingCells = Math.max(fineCells(t('marketsCoRating'), font), ...rows.map(r => fineCells(r.rating, font)));
  const targetCells = Math.max(fineCells(t('marketsCoTarget'), font), ...rows.map(r => fineCells(r.target, font)));
  const dateCells = Math.max(fineCells(t('marketsCoDate'), font), ...rows.map(r => fineCells(r.date, font)));
  const firmCells = columns - ratingCells - targetCells - dateCells - 3 * GAP_CELLS;
  if (firmCells < MIN_BROKER_FIRM_CELLS) return null;
  return { rows, shown, firmCells, ratingCells, targetCells, dateCells, footer: footerLines };
}

// ---- Layout of each page, measured before drawing: which font fits ----
type Plan = { font: FineFont; footer: string[]; side?: boolean; facts?: string[]; head?: string[]; anr?: AnrPlan; analysts?: AnalystsPlan };
const footerTop = (font: FineFont, lines: number) => H - FRAME - 2 - lines * fontHeight(font);
// The height a chart needs at least: title, a plot of 120 px, the period row.
const CHART_PLOT_MIN = 120;
function planFits(page: CompanyPage, font: FineFont, footer: string, anrPeriod: AnalystPeriod = '2Y'): Plan | null {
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
  if (page.kind === 'anr') {
    const anr = planAnrPage(page, font, lines, anrPeriod);
    return anr ? { font, footer: lines, anr } : null;
  }
  if (page.kind === 'analysts') {
    const analysts = planAnalystsPage(page, font, footer);
    return analysts ? { font, footer: analysts.footer, analysts } : null;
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
export function companyPageFont(page: CompanyPage, readerFont: FineFont, footer: string, anrPeriod: AnalystPeriod = '2Y'): FineFont {
  return fitting(readerFont, font => !!planFits(page, font, footer, anrPeriod));
}
// Whether a page fits in a font (tests check every page in every language).
export const companyPageFits = (page: CompanyPage, font: FineFont, footer: string, anrPeriod: AnalystPeriod = '2Y') =>
  !!planFits(page, font, footer, anrPeriod);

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

function drawTablePage(s: Surface, page: Extract<CompanyPage, { kind: 'table' }>, plan: Plan, ink: Inks) {
  const font = plan.font, lh = fontHeight(font);
  drawTable(s, page.table, X0, TOP + lh + 3, font, ink);
  footerRows(s, plan.footer, font, ink);
}

function drawTriangle(s: Surface, x: number, y: number, dir: 'up' | 'down', level: number) {
  // Crisp 5x3 pixel triangle (up or down) for the ANR 4-week consensus direction mark.
  if (dir === 'up') {
    s.rect(x + 2, y, 1, 1, level);
    s.rect(x + 1, y + 1, 3, 1, level);
    s.rect(x, y + 2, 5, 1, level);
  } else {
    s.rect(x, y, 5, 1, level);
    s.rect(x + 1, y + 1, 3, 1, level);
    s.rect(x + 2, y + 2, 1, 1, level);
  }
}

// Draw a haloed polyline over stacked bars so bright lines read clearly over any bar brightness.
function drawHaloLine(s: Surface, pts: Array<{ x: number; y: number }>, thickness: number, dashed: boolean, ink: Inks) {
  if (pts.length < 2) return;
  let dist = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))));
    for (let j = 0; j <= steps; j++) {
      if (dashed && (dist % 5) >= 3) { dist++; continue; }
      const x = Math.round(a.x + (b.x - a.x) * j / steps);
      const y = Math.round(a.y + (b.y - a.y) * j / steps);
      s.rect(x, y - 1, 1, thickness + 2, 0);
      dist++;
    }
  }
  dist = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))));
    for (let j = 0; j <= steps; j++) {
      if (dashed && (dist % 5) >= 3) { dist++; continue; }
      const x = Math.round(a.x + (b.x - a.x) * j / steps);
      const y = Math.round(a.y + (b.y - a.y) * j / steps);
      s.rect(x, y, 1, thickness, ink.ink);
      dist++;
    }
  }
}

function drawAnrPage(s: Surface, page: Extract<CompanyPage, { kind: 'anr' }>, plan: Plan, ink: Inks, period: AnalystPeriod) {
  const font = plan.font, lh = fontHeight(font), cw = unitOf(font);
  const ap = plan.anr ?? planAnrPage(page, font, plan.footer, period);
  if (!ap) { footerRows(s, plan.footer, font, ink); return; }
  const areaTop = TOP + lh + 3;
  const areaBottom = footerTop(font, plan.footer.length) - 4;
  const swatchCells = Math.ceil(9 / cw);
  const arrowCells = Math.ceil(7 / cw);

  // ---- Left column: Bloomberg ANR stats ----
  let ly = areaTop;
  const leftW = ap.leftWidthPx;
  for (const row of ap.rows) {
    if (row.rule) {
      s.rect(X0, ly + 1, leftW, 1, ink.rule);
      ly += 3;
    }
    let lx = X0;
    if (row.swatch) {
      const sy = ly + Math.floor((lh - 6) / 2);
      const col = row.swatch === 'buy' ? ink.buyBar : row.swatch === 'hold' ? ink.holdBar : ink.sellBar;
      s.rect(lx, sy, 6, 6, col);
      outline(s, lx, sy, 6, 6, row.swatch === 'buy' ? ink.ink : ink.dim);
      lx += swatchCells * cw;
    }
    s.text(row.label, lx, ly, fineCells(row.label, font), row.dim ? ink.dim : ink.ink);
    const valCells = fineCells(row.value, font);
    const arrowW = row.arrow ? arrowCells * cw : 0;
    const vx = X0 + leftW - valCells * cw - arrowW;
    s.text(row.value, vx, ly, valCells, row.dim ? ink.dim : ink.ink);
    if (row.arrow) {
      drawTriangle(s, X0 + leftW - 5, ly + Math.floor((lh - 3) / 2), row.arrow, ink.ink);
    }
    ly += lh;
  }

  // ---- Right area: stacked %B/%H/%S bars + 12M Target & Price lines + Spread panel ----
  const pts = ap.points;
  if (pts.length >= 2) {
    const chartLeft = X0 + leftW + 8;
    s.rect(chartLeft - 4, areaTop, 1, Math.max(1, areaBottom - areaTop), ink.rule);
    const axFont = AXIS_FONT;
    const ah = fontHeight(axFont);
    s.font = axFont;

    const targets = pts.map(p => p.target).filter((v): v is number => v !== undefined);
    const prices = pts.map(p => p.price).filter((v): v is number => v !== undefined);
    const hasLines = targets.length > 0 || prices.length > 0;
    const spreads = pts.map(p => (p.target !== undefined && p.price !== undefined ? p.target - p.price : undefined));
    const validSpreads = spreads.filter((v): v is number => v !== undefined);
    const hasSpread = validSpreads.length >= 2;

    const priceAxis = hasLines ? seriesExtent([...targets, ...prices], 0.05, false) : niceValueTicks(0, 100, true);
    const priceYLabels = hasLines ? priceAxis.values.map(v => axisNumber(v, priceAxis.step)) : ['0%', '50%', '100%'];
    const spreadAxis = hasSpread ? niceValueTicks(Math.min(0, ...validSpreads), Math.max(0, ...validSpreads), true) : null;
    const spreadYLabels = spreadAxis ? [axisNumber(spreadAxis.max, spreadAxis.step), '0', axisNumber(spreadAxis.min, spreadAxis.step)] : [];
    const rightGutterW = Math.max(20, ...[...priceYLabels, ...spreadYLabels].map(lbl => px(lbl, axFont))) + 6;
    const plotLeft = chartLeft + 1;
    const plotRight = Math.max(plotLeft + 24, X1 - rightGutterW);
    const plotW = plotRight - plotLeft;

    // Top mini-legend row: [2Y]  ━ Tgt $150  ┈ Px $131
    let kx = plotLeft;
    const ky = areaTop;
    const pTag = `[${anrPeriodLabel(ap.period)}]`;
    s.text(pTag, kx, ky, fineCells(pTag, axFont), ink.ink);
    kx += px(pTag, axFont) + 6;
    const lastTgt = targets.at(-1);
    const lastPx = prices.at(-1);
    if (lastTgt !== undefined) {
      s.rect(kx, ky + Math.floor(ah / 2) - 1, 8, 2, ink.ink);
      kx += 10;
      const lbl = `${t('marketsCoTarget')} ${formatPrice(lastTgt)}`;
      if (kx + px(lbl, axFont) <= X1) {
        s.text(lbl, kx, ky, fineCells(lbl, axFont), ink.ink);
        kx += px(lbl, axFont) + 7;
      }
    }
    if (lastPx !== undefined) {
      s.pattern(kx, ky + Math.floor(ah / 2), 8, 1, ink.ink, x => x % 2 === 0);
      kx += 10;
      const lbl = `${t('marketsCoPrice')} ${formatPrice(lastPx)}`;
      if (kx + px(lbl, axFont) <= X1) {
        s.text(lbl, kx, ky, fineCells(lbl, axFont), ink.dim);
      }
    }

    const xLabelY = areaBottom - ah;
    const plotAreaTop = areaTop + ah + 2;
    const plotAreaBottom = xLabelY - 2;
    const totalPlotH = Math.max(40, plotAreaBottom - plotAreaTop);
    const spreadHeaderH = hasSpread ? ah + 1 : 0;
    const spreadH = hasSpread ? Math.max(26, Math.floor((totalPlotH - spreadHeaderH - 3) * 0.28)) : 0;
    const mainTop = plotAreaTop;
    const mainBottom = hasSpread ? plotAreaBottom - spreadH - spreadHeaderH - 3 : plotAreaBottom;
    const mainH = Math.max(24, mainBottom - mainTop);

    // X coordinate of bar/point i (0..pts.length-1).
    const slot = plotW / pts.length;
    const barW = Math.max(1, Math.floor(slot) - (slot >= 4 ? 1 : 0));
    const cx = (i: number) => plotLeft + (i + 0.5) * slot;

    // 1. Stacked %Buy / %Hold / %Sell bars (three brightness levels: Buy brightest at bottom, Hold middle, Sell dimmest at top).
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      const b = pt.buy ?? 0, h = pt.hold ?? 0, sl = pt.sell ?? 0;
      const sum = b + h + sl;
      if (sum <= 0) continue;
      const bx = Math.round(plotLeft + i * slot);
      const w = Math.max(1, Math.min(barW, plotRight - bx));
      const buyH = Math.round((mainH * b) / sum);
      const holdH = Math.round((mainH * h) / sum);
      const sellH = Math.max(0, mainH - buyH - holdH);
      let cy = mainBottom;
      if (buyH > 0) { cy -= buyH; s.rect(bx, cy, w, buyH, ink.buyBar); }
      if (holdH > 0) { cy -= holdH; s.rect(bx, cy, w, holdH, ink.holdBar); }
      if (sellH > 0) { cy -= sellH; s.rect(bx, Math.max(mainTop, cy), w, Math.min(sellH, mainBottom - mainTop), ink.sellBar); }
    }

    // 2. Main plot right-hand axis & grid ticks.
    s.rect(plotRight, mainTop, 1, mainH + 1, ink.ink);
    s.rect(plotLeft, mainBottom, plotW, 1, ink.ink);
    if (hasLines) {
      const yOf = scale([priceAxis.min, priceAxis.max], mainTop + 2, mainBottom - 2);
      const yTicks = priceAxis.values.map(v => ({ y: yOf(v), text: axisNumber(v, priceAxis.step) }));
      const keptY = thinLabels(yTicks, tick => yRect(tick.text, tick.y, ah, plotRight + 4, px(tick.text, axFont), mainTop, mainBottom), 1,
        (_tick, idx) => idx === 0 || idx === yTicks.length - 1);
      for (const tick of keptY) {
        const box = yRect(tick.text, tick.y, ah, plotRight + 4, px(tick.text, axFont), mainTop, mainBottom);
        s.rect(plotRight, Math.round(tick.y), 3, 1, ink.ink);
        s.text(tick.text, box.left, box.top, fineCells(tick.text, axFont), ink.ink);
      }
      // Draw Price line (thinner/dotted) first, then 12M Target line (solid 2px bright) on top with black halo.
      const pxPts: Array<{ x: number; y: number }> = [];
      const tgtPts: Array<{ x: number; y: number }> = [];
      pts.forEach((p, i) => {
        if (p.price !== undefined) pxPts.push({ x: cx(i), y: yOf(p.price) });
        if (p.target !== undefined) tgtPts.push({ x: cx(i), y: yOf(p.target) });
      });
      drawHaloLine(s, pxPts, 1, true, ink);
      drawHaloLine(s, tgtPts, 2, false, ink);
      if (pxPts.length) {
        const last = pxPts.at(-1)!;
        s.rect(Math.round(last.x) - 1, Math.round(last.y) - 1, 3, 3, ink.ink);
      }
      if (tgtPts.length) {
        const last = tgtPts.at(-1)!;
        s.rect(Math.round(last.x) - 1, Math.round(last.y) - 1, 3, 3, ink.ink);
      }
    } else {
      // Bars-only (e.g. FMP grades-historical without targets): label 0% / 50% / 100% on right axis.
      for (const [frac, text] of [[0, '100%'], [0.5, '50%'], [1, '0%']] as const) {
        const ty = Math.round(mainTop + frac * mainH);
        const box = yRect(text, ty, ah, plotRight + 4, px(text, axFont), mainTop, mainBottom);
        s.rect(plotRight, ty, 3, 1, ink.ink);
        s.text(text, box.left, box.top, fineCells(text, axFont), ink.dim);
      }
    }

    // 3. Price spread (Tgt - Px) area panel underneath the main plot.
    if (hasSpread && spreadAxis) {
      const spLabelY = mainBottom + 2;
      const lastSpread = validSpreads.at(-1)!;
      const spTitle = `${t('marketsCoSpread')} ${lastSpread >= 0 ? '+' : ''}${formatPrice(lastSpread)}`;
      s.text(spTitle, plotLeft, spLabelY, Math.floor(plotW / unitOf(axFont)), ink.dim);
      const spTop = spLabelY + ah + 1;
      const spBottom = plotAreaBottom;
      const spY = scale([spreadAxis.min, spreadAxis.max], spTop + 1, spBottom - 1);
      const zeroY = spY(0);
      for (let i = 0; i < pts.length; i++) {
        const sv = spreads[i];
        if (sv === undefined) continue;
        const bx = Math.round(plotLeft + i * slot);
        const w = Math.max(1, Math.min(Math.max(1, Math.ceil(slot)), plotRight - bx));
        const vy = spY(sv);
        if (sv >= 0) {
          const h = Math.max(1, zeroY - vy);
          s.rect(bx, vy, w, h, ink.buyBar);
          s.rect(bx, vy, w, 1, ink.ink);
        } else {
          const h = Math.max(1, vy - zeroY);
          s.pattern(bx, zeroY, w, h, ink.dim, (px0, py0) => (px0 + py0) % 2 === 0);
          s.rect(bx, vy, w, 1, ink.ink);
        }
      }
      s.rect(plotLeft, zeroY, plotW, 1, ink.dim);
      s.rect(plotRight, spTop, 1, spBottom - spTop + 1, ink.ink);
      s.rect(plotLeft, spBottom, plotW, 1, ink.ink);
      const spTicks = [...new Set([spreadAxis.min, 0, spreadAxis.max])].sort((a, b) => a - b)
        .map(v => ({ y: spY(v), text: axisNumber(v, spreadAxis.step) }));
      const keptSp = thinLabels(spTicks, tick => yRect(tick.text, tick.y, ah, plotRight + 4, px(tick.text, axFont), spTop, spBottom), 1,
        tick => tick.text === '0');
      for (const tick of keptSp) {
        const box = yRect(tick.text, tick.y, ah, plotRight + 4, px(tick.text, axFont), spTop, spBottom);
        s.rect(plotRight, Math.round(tick.y), 3, 1, ink.ink);
        s.text(tick.text, box.left, box.top, fineCells(tick.text, axFont), ink.dim);
      }
    }

    // 4. Shared X axis with month ticks and year labels.
    const rawTicks = anrDateTicks(pts.map(p => p.date), ap.period);
    const xItems = rawTicks.map(tk => {
      const x = cx(tk.index);
      const w = px(tk.text, axFont);
      const anchor = x - w / 2 < plotLeft ? 'start' as const : x + w / 2 > plotRight ? 'end' as const : 'middle' as const;
      return { text: tk.text, x: anchor === 'start' ? plotLeft : anchor === 'end' ? plotRight : x, width: w, height: ah, anchor, major: tk.major };
    });
    const placedX = thinLabels(xItems, item => xRect(item, xLabelY), 3, item => item.major);
    for (const lbl of placedX) {
      const left = lbl.anchor === 'start' ? lbl.x : lbl.anchor === 'end' ? lbl.x - lbl.width : lbl.x - lbl.width / 2;
      s.rect(Math.round(lbl.x), plotAreaBottom, 1, 2, ink.ink);
      s.text(lbl.text, Math.round(left), xLabelY, fineCells(lbl.text, axFont), lbl.major ? ink.ink : ink.dim);
    }
    s.font = font;
  }

  footerRows(s, plan.footer, font, ink);
}

function drawAnalystsPage(s: Surface, page: Extract<CompanyPage, { kind: 'analysts' }>, plan: Plan, ink: Inks) {
  const font = plan.font, lh = fontHeight(font), cw = unitOf(font), columns = columnsOf(font);
  const ap = plan.analysts ?? planAnalystsPage(page, font, '');
  if (!ap) { footerRows(s, plan.footer, font, ink); return; }
  let y = TOP + lh + 3;
  s.text(page.title, X0, y, columns, ink.ink);
  y += lh + 2;
  const cFirm = 0;
  const cRating = ap.firmCells + GAP_CELLS;
  const cTarget = cRating + ap.ratingCells + GAP_CELLS;
  const cDate = cTarget + ap.targetCells + GAP_CELLS;
  const drawCell = (text: string, colStart: number, colWidth: number, right: boolean, level: number) => {
    const cells = fineCells(text, font);
    const left = right ? colStart + colWidth - cells : colStart;
    s.text(text, X0 + left * cw, y, cells, level);
  };
  drawCell(t('marketsCoFirm'), cFirm, ap.firmCells, false, ink.dim);
  drawCell(t('marketsCoRating'), cRating, ap.ratingCells, false, ink.dim);
  drawCell(t('marketsCoTarget'), cTarget, ap.targetCells, true, ink.dim);
  drawCell(t('marketsCoDate'), cDate, ap.dateCells, true, ink.dim);
  y += lh;
  s.rect(X0, y, columns * cw, 1, ink.rule);
  y += 2;
  for (const row of ap.rows) {
    const firm = fineCells(row.firm, font) <= ap.firmCells ? row.firm : `${cutCells(row.firm, ap.firmCells - 1, font)}.`;
    drawCell(firm, cFirm, ap.firmCells, false, ink.ink);
    drawCell(row.rating, cRating, ap.ratingCells, false, row.bucket === 'hold' ? ink.dim : ink.ink);
    drawCell(row.target, cTarget, ap.targetCells, true, row.target === '-' ? ink.dim : ink.ink);
    drawCell(row.date, cDate, ap.dateCells, true, ink.dim);
    y += lh;
  }
  footerRows(s, ap.footer, font, ink);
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
  heading = page.kind === 'overview' ? page.title : '', background: TurnBackground = 'none', halo = false, anrPeriod: AnalystPeriod = '2Y'): number[][] {
  const font = companyPageFont(page, readerFont, footer, anrPeriod);
  const plan = planFits(page, font, footer, anrPeriod) ?? { font, footer: wrapFooter(footer, font), side: false, facts: page.kind === 'overview' ? wrapFooter(page.facts.join(' · '), font) : [] };
  const ink = inks(level);
  const s = new Surface(font, ink.ink);
  s.frame();
  drawTickerHeading(s, heading, t('pageCounter', at + 1, count), X0, TOP, X1 - X0, background, halo);
  if (page.kind === 'overview') drawOverview(s, page, plan, ink);
  else if (page.kind === 'table') drawTablePage(s, page, plan, ink);
  else if (page.kind === 'anr') drawAnrPage(s, page, plan, ink, anrPeriod);
  else if (page.kind === 'analysts') drawAnalystsPage(s, page, plan, ink);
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
