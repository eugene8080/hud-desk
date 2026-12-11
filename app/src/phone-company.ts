// The Markets company view on the phone (2026-12-10; docs/markets.md 'Company view'): the same sections as the glasses'
// pages (app/src/markets-company.ts builds both), in HTML tables and SVG charts, under the watchlist row that opened it
// (app/src/phone-markets.ts).
//
// Chart rules (the dataviz method; colours are the page's theme tokens, app/index.html '.cv'):
// - every bar grows from zero; negative values below it; a value on every bar (Eugene reads his charts that way);
// - a Y axis of three to five nice values with light gridlines, and an X axis under the periods or the session times;
//   axis labels are the 12 px face scaled to about 10 px (app/index.html), smaller than the values on the bars;
// - EPS and EBIT are one series: actuals filled in the accent, estimates hollow (the accent outline on a light wash),
//   the last twelve months after a wider gap; a legend only when both kinds are shown;
// - segments are categorical: five validated hues in a fixed order (blue, aqua, violet, magenta, yellow; no orange,
//   Eugene's rule; no red, which reads as a loss beside negative EBIT) and grey for the sixth or 'Other'; a 2 px
//   surface gap between stacked pieces; a legend with each segment's latest value, the total, and the net mark when a
//   column has gains and losses; the numbers per period in a 'Numbers' table under the chart;
// - text wears the text tokens, never a series colour; each bar has a <title> (its period and value) and each chart an
//   accessible name that lists the values.
import { t } from './i18n';
import { chartDomain, companyFacts, companyPlanNote, companySource, epsChart, ebitChart, forwardTable, quarterTable, segmentChart, stackColumns, valuationTable,
  yearTable, type BarChartModel, type CompanyTable, type StackChartModel } from './markets-company';
import type { CompanyRead, DailySeriesView, IntradayView } from './markets-contract';
import { axisNumber, dailyDateTicks, intradayTimeTicks, niceValueTicks, placePeriodLabels, thinLabels, type XLabel } from './markets-chart-axes';
import { clockText, dailyFacts, dailyHeader, dailySource, dateText, formatPrice, intradayFacts, intradayMissingLine, intradayPrice, intradaySource, shortDateText, type IntradayRead } from './markets';
import { dailyPlot, intradayPlot } from './markets-intraday';

const SVG = 'http://www.w3.org/2000/svg';
const CHART_HEIGHT = 196;
// Room above and below the bars for their value labels, and under the plot for the period labels.
const LABEL_ROOM = 16, TICK_ROOM = 16;
// Widths of the 12 px value font (monospace: 0.6 em a character; a wide CJK character a full em), to decide which labels
// fit their bar's slot before drawing: a label is never clipped or run into its neighbour. Axis labels are that face
// at 0.82, so the gutter and the period row give the spare pixels to the plot.
const AXIS_SCALE = 0.82, AXIS_H = 10;
const textWidth = (text: string) => [...text].reduce((w, ch) => w + (/[\u1100-\uffff]/.test(ch) && !/[\u2000-\u206f£€¥]/.test(ch) ? 12 : 7.2), 0);
const axisWidth = (text: string) => textWidth(text) * AXIS_SCALE;
// Every `step`-th label, counted back from the last bar (the latest is always labelled): 1 when all fit their slot, else
// the smallest step whose labels fit `step` slots. The table above the charts holds every figure.
function labelStep(texts: string[], slot: number): number {
  const widest = Math.max(0, ...texts.map(textWidth));
  return Math.max(1, Math.ceil((widest + 4) / slot));
}
const shown = (i: number, count: number, step: number) => (count - 1 - i) % step === 0;
const yGutterPx = (texts: string[]) => Math.ceil(Math.max(...texts.map(axisWidth), 8) + 8);

function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
function svg(doc: Document, tag: string, attrs: Record<string, string | number>, text = ''): SVGElement {
  const node = doc.createElementNS(SVG, tag) as SVGElement;
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text) node.textContent = text;
  return node;
}
// A bar from the baseline y0 to the data end y1, its data end rounded (4 px, less on a short bar), square at the base.
export function barPath(x: number, w: number, y0: number, y1: number, radius = 4): string {
  const h = Math.abs(y1 - y0), r = Math.max(0, Math.min(radius, w / 2, h));
  // The rounded corners sit at the data end: above the base for a positive bar, below it for a negative one.
  const end = y1 < y0 ? y1 + r : y1 - r;
  const f = (n: number) => Math.round(n * 100) / 100;
  return `M${f(x)},${f(y0)}V${f(end)}Q${f(x)},${f(y1)} ${f(x + r)},${f(y1)}H${f(x + w - r)}Q${f(x + w)},${f(y1)} ${f(x + w)},${f(end)}V${f(y0)}Z`;
}

// ---- Tables ----
function table(doc: Document, model: CompanyTable, id: string, className = ''): HTMLElement {
  const section = el(doc, 'section', 'cv-block');
  const heading = el(doc, 'h5', '', model.title);
  heading.id = `${id}-h`;
  const node = el(doc, 'table', `cv-table${className ? ` ${className}` : ''}`);
  node.setAttribute('aria-labelledby', heading.id);
  if (model.columns.some(c => c.label)) {
    const head = el(doc, 'thead'), row = el(doc, 'tr');
    model.columns.forEach((column, i) => {
      const th = el(doc, 'th', column.align === 'right' ? 'num' : '', column.label);
      th.setAttribute('scope', 'col');
      if (i === 0 && !column.label) th.setAttribute('aria-label', t('marketsCoNumbers'));
      row.append(th);
    });
    head.append(row);
    node.append(head);
  }
  const body = el(doc, 'tbody');
  for (const r of model.rows) {
    const tr = el(doc, 'tr', [r.estimate ? 'cv-est' : '', r.rule ? 'cv-rule' : '', r.total ? 'cv-total' : ''].filter(Boolean).join(' '));
    r.cells.forEach((cell, i) => {
      const tone = cell.tone === 'beat' ? 'cv-beat' : cell.tone === 'miss' ? 'cv-miss' : '';
      const td = i === 0 ? el(doc, 'th', tone, cell.text) : el(doc, 'td', [model.columns[i]?.align === 'right' ? 'num' : '', tone].filter(Boolean).join(' '), cell.text);
      if (i === 0) td.setAttribute('scope', 'row');
      tr.append(td);
    });
    body.append(tr);
  }
  node.append(body);
  section.append(heading, node);
  return section;
}

// ---- Charts ----
function chartFrame(doc: Document, title: string, id: string): { figure: HTMLElement; caption: HTMLElement } {
  const figure = el(doc, 'figure', 'cv-chart');
  const caption = el(doc, 'figcaption');
  const heading = el(doc, 'h5', '', title);
  heading.id = `${id}-h`;
  caption.append(heading);
  figure.append(caption);
  return { figure, caption };
}
// A row legend (head: the period its values are for) for the stacked charts; keys in a line for the bar charts.
function legend(doc: Document, items: Array<{ swatch: string; name: string; value?: string }>, head?: string): HTMLElement {
  const list = el(doc, 'ul', head ? 'cv-legend cv-legend-rows' : 'cv-legend');
  if (head) list.append(el(doc, 'li', 'cv-legend-head', head));
  for (const item of items) {
    const li = el(doc, 'li');
    const key = el(doc, 'span', `cv-key ${item.swatch}`);
    key.setAttribute('aria-hidden', 'true');
    li.append(key, el(doc, 'span', 'cv-name', item.name));
    if (item.value !== undefined) li.append(el(doc, 'span', 'cv-lv', item.value));
    list.append(li);
  }
  return list;
}
// The vertical scale: zero always in range; labels get their room above the top and (with negatives) below the bottom.
function yScale(domain: [number, number], top: number, bottom: number) {
  const [lo, hi] = domain;
  const span = hi - lo || 1;
  return (v: number) => top + (hi - v) / span * (bottom - top);
}

// Y labels in the gutter (class cv-y, so period labels stay cv-tick) and the two axis lines.
function appendAxes(doc: Document, root: SVGElement, plotLeft: number, plotRight: number, scaleTop: number, axisBottom: number, labelY: number,
  yTicks: Array<{ y: number; text: string }>, xLabels: XLabel[]) {
  const height = AXIS_H;
  const clampBottom = Math.min(axisBottom + height / 2, labelY - 1);
  const labelled = thinLabels(yTicks, tick => {
    const width = axisWidth(tick.text);
    let top = tick.y - height / 2;
    if (top < scaleTop) top = scaleTop;
    if (top + height > clampBottom) top = Math.max(scaleTop, clampBottom - height);
    return { left: plotLeft - 6 - width, right: plotLeft - 6, top, bottom: top + height, text: tick.text };
  }, 1, (tick, index) => index === 0 || index === yTicks.length - 1 || tick.text === '0');
  root.append(svg(doc, 'line', { x1: plotLeft, x2: plotLeft, y1: scaleTop, y2: axisBottom, class: 'cv-axis' }));
  root.append(svg(doc, 'line', { x1: plotLeft, x2: plotRight, y1: axisBottom, y2: axisBottom, class: 'cv-axis' }));
  for (const tick of labelled) {
    root.append(svg(doc, 'line', { x1: plotLeft - 4, x2: plotLeft, y1: tick.y, y2: tick.y, class: 'cv-axis' }));
    root.append(svg(doc, 'text', { x: plotLeft - 6, y: tick.y, 'text-anchor': 'end', 'dominant-baseline': 'middle', class: 'cv-y' }, tick.text));
  }
  for (const label of xLabels) {
    root.append(svg(doc, 'text', {
      x: label.x, y: labelY, 'text-anchor': label.anchor, class: 'cv-tick',
    }, label.text));
  }
}

function barChart(doc: Document, chart: BarChartModel, width: number, id: string): HTMLElement {
  const { figure, caption } = chartFrame(doc, chart.title, id);
  const kinds = new Set(chart.points.map(p => p.kind === 'ltm' ? 'actual' : p.kind));
  if (kinds.size > 1) caption.append(legend(doc, [{ swatch: 'cv-k-actual', name: t('marketsCoActual') }, { swatch: 'cv-k-est', name: t('marketsCoEstimate') }]));
  const domain = chartDomain(chart);
  const axis = niceValueTicks(domain[0], domain[1], true);
  const yTexts = axis.values.map(v => axisNumber(v, axis.step));
  const plotLeft = yGutterPx(yTexts), plotRight = width - 2;
  const root = svg(doc, 'svg', { viewBox: `0 0 ${width} ${CHART_HEIGHT}`, role: 'img', class: 'cv-svg',
    'aria-label': t('marketsCoChart', chart.title, chart.points.map(p => `${p.label} ${p.text}`).join(', ')) });
  const ltm = chart.points.some(p => p.kind === 'ltm');
  const slot = (plotRight - plotLeft) / (chart.points.length + (ltm ? 0.5 : 0));
  const barW = Math.min(24, Math.max(4, slot * 0.6));
  const centre = (i: number) => plotLeft + slot * (i + 0.5 + (ltm && chart.points[i].kind === 'ltm' ? 0.5 : 0));
  const plotBottom = CHART_HEIGHT - TICK_ROOM;
  const y = yScale([axis.min, axis.max], LABEL_ROOM, plotBottom - (axis.min < 0 ? LABEL_ROOM : 0));
  const zero = y(0);
  const yTicks = axis.values.map(v => ({ y: y(v), text: axisNumber(v, axis.step), value: v }));
  for (const tick of yTicks) if (Math.abs(tick.value) > 1e-9) {
    root.append(svg(doc, 'line', { x1: plotLeft, x2: plotRight, y1: tick.y, y2: tick.y, class: 'cv-grid' }));
  }
  // The value labels: with the currency's mark when every one fits its bar, else without it, else on every other bar.
  const marked = labelStep(chart.points.map(p => p.text), slot) === 1;
  const texts = chart.points.map(p => marked ? p.text : p.bare);
  const valueStep = labelStep(texts, slot);
  chart.points.forEach((p, i) => {
    const x = centre(i) - barW / 2, end = y(p.value);
    const estimate = p.kind === 'estimate';
    const bar = svg(doc, 'path', { d: estimate ? barPath(x + 0.75, barW - 1.5, zero, end + (p.value >= 0 ? 0.75 : -0.75)) : barPath(x, barW, zero, end),
      class: estimate ? 'cv-bar cv-bar-est' : 'cv-bar' });
    bar.append(svg(doc, 'title', {}, `${p.label} ${estimate ? t('marketsCoEstimate') : t('marketsCoActual')}: ${p.text}`));
    root.append(bar);
    if (shown(i, chart.points.length, valueStep)) {
      root.append(svg(doc, 'text', { x: centre(i), y: p.value >= 0 ? end - 4 : end + 13, 'text-anchor': 'middle', class: estimate ? 'cv-val cv-val-est' : 'cv-val' }, texts[i]));
    }
  });
  root.append(svg(doc, 'line', { x1: plotLeft, x2: plotRight, y1: zero, y2: zero, class: 'cv-zero' }));
  const periods = placePeriodLabels(chart.points.map(p => p.short), chart.points.map((_, i) => centre(i)), axisWidth, AXIS_H, 2);
  appendAxes(doc, root, plotLeft, plotRight, LABEL_ROOM, plotBottom, CHART_HEIGHT - 5, yTicks, periods);
  figure.append(root);
  return figure;
}

export const SEGMENT_CLASSES = ['cv-s0', 'cv-s1', 'cv-s2', 'cv-s3', 'cv-s4', 'cv-s5'];
function stackChart(doc: Document, chart: StackChartModel, width: number, id: string): HTMLElement {
  const { figure, caption } = chartFrame(doc, chart.title, id);
  const columns = stackColumns(chart);
  const mixed = columns.some(c => c.top > 0 && c.bottom < 0);
  // The legend lists the segments top-down as the stack reads (the last series is on top), each with the latest value.
  const items = chart.series.map((s, i) => ({ swatch: SEGMENT_CLASSES[i % SEGMENT_CLASSES.length], name: s.name, value: chart.latestText[i] })).reverse();
  items.push({ swatch: mixed ? 'cv-k-net' : 'cv-k-none', name: t('marketsCoTotal'), value: chart.totalText[chart.latest] || '-' });
  caption.append(legend(doc, items, chart.periods[chart.latest]));
  const domain = chartDomain(chart);
  const axis = niceValueTicks(domain[0], domain[1], true);
  const plotLeft = yGutterPx(axis.values.map(v => axisNumber(v, axis.step))), plotRight = width - 2;
  const root = svg(doc, 'svg', { viewBox: `0 0 ${width} ${CHART_HEIGHT}`, role: 'img', class: 'cv-svg',
    'aria-label': t('marketsCoChart', chart.title, chart.periods.map((p, i) => `${p} ${chart.totalText[i] || '-'}`).join(', ')) });
  const slot = (plotRight - plotLeft) / chart.periods.length;
  const barW = Math.min(24, Math.max(6, slot * 0.55));
  const centre = (i: number) => plotLeft + slot * (i + 0.5);
  const plotBottom = CHART_HEIGHT - TICK_ROOM;
  const y = yScale([axis.min, axis.max], LABEL_ROOM, plotBottom - (axis.min < 0 ? LABEL_ROOM : 0));
  const zero = y(0);
  const yTicks = axis.values.map(v => ({ y: y(v), text: axisNumber(v, axis.step), value: v }));
  for (const tick of yTicks) if (Math.abs(tick.value) > 1e-9) {
    root.append(svg(doc, 'line', { x1: plotLeft, x2: plotRight, y1: tick.y, y2: tick.y, class: 'cv-grid' }));
  }
  const valueStep = labelStep(chart.totalText, slot);
  columns.forEach((column, i) => {
    const x = centre(i) - barW / 2;
    const outermost = { up: column.pieces.filter(p => p.value > 0).at(-1), down: column.pieces.filter(p => p.value < 0).at(-1) };
    let firstUp = true, firstDown = true;
    for (const piece of column.pieces) {
      // The 2 px surface gap: each piece after the first in its direction starts 2 px further from zero.
      const up = piece.value > 0;
      let base = y(piece.from);
      if (up ? !firstUp : !firstDown) base += up ? -2 : 2;
      if (up) firstUp = false; else firstDown = false;
      const end = y(piece.to);
      if (up ? end >= base : end <= base) continue;
      const rounded = piece === outermost.up || piece === outermost.down;
      const name = chart.series[piece.series].name;
      const bar = svg(doc, 'path', { d: barPath(x, barW, base, end, rounded ? 4 : 0), class: `cv-seg ${SEGMENT_CLASSES[piece.series % SEGMENT_CLASSES.length]}` });
      bar.append(svg(doc, 'title', {}, `${chart.periods[i]} ${name}: ${valueText(chart, piece.series, i)}`));
      root.append(bar);
    }
    const total = chart.totals[i];
    if (total !== null && mixed && column.top > 0 && column.bottom < 0) {
      // The net mark: a short bar across the column at the net value, ringed in the surface colour.
      root.append(svg(doc, 'line', { x1: x - 4, x2: x + barW + 4, y1: y(total), y2: y(total), class: 'cv-net-ring' }));
      root.append(svg(doc, 'line', { x1: x - 4, x2: x + barW + 4, y1: y(total), y2: y(total), class: 'cv-net' }));
    }
    if (total !== null && shown(i, chart.periods.length, valueStep)) {
      root.append(svg(doc, 'text', { x: centre(i), y: total >= 0 ? y(column.top) - 4 : y(column.bottom) + 13, 'text-anchor': 'middle', class: 'cv-val' }, chart.totalText[i]));
    }
  });
  root.append(svg(doc, 'line', { x1: plotLeft, x2: plotRight, y1: zero, y2: zero, class: 'cv-zero' }));
  const periods = placePeriodLabels(chart.short, chart.short.map((_, i) => centre(i)), axisWidth, AXIS_H, 2);
  appendAxes(doc, root, plotLeft, plotRight, LABEL_ROOM, plotBottom, CHART_HEIGHT - 5, yTicks, periods);
  figure.append(root);
  // The table twin: every segment's value per period, for reading exact figures and for screen readers.
  const details = el(doc, 'details', 'cv-numbers');
  details.append(el(doc, 'summary', '', t('marketsCoNumbers')));
  const scroll = el(doc, 'div', 'cv-scroll');
  scroll.tabIndex = 0;
  scroll.setAttribute('role', 'region');
  scroll.setAttribute('aria-label', chart.title);
  const grid: CompanyTable = { title: chart.title, columns: [{ label: '', align: 'left' }, ...chart.periods.map(p => ({ label: p, align: 'right' as const }))],
    rows: [...chart.series.map((s, i) => ({ cells: [{ text: s.name }, ...chart.periods.map((_, p) => ({ text: valueText(chart, i, p) }))] })),
      { rule: true, total: true, cells: [{ text: t('marketsCoTotal') }, ...chart.totalText.map(text => ({ text: text || '-' }))] }] };
  const numbers = table(doc, grid, `${id}-n`);
  numbers.querySelector('h5')?.remove();
  numbers.querySelector('table')?.setAttribute('aria-label', chart.title);
  numbers.querySelector('table')?.removeAttribute('aria-labelledby');
  scroll.append(numbers);
  details.append(scroll);
  figure.append(details);
  return figure;
}
// One segment's value in one period, in the workbook style (the legend's and the table's text).
function valueText(chart: StackChartModel, series: number, period: number): string {
  const v = chart.series[series].values[period];
  if (v === null || v === undefined) return '-';
  const text = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(Math.abs(v));
  return v < 0 ? `(${text})` : text;
}

// The whole panel. width: the room the charts have (the card's inner width), so their 12 px text stays 12 px.
export function renderIntradayPanel(doc: Document, series: IntradayView, provider: string, width: number, error?: string, heading?: string): HTMLElement {
  const figure = el(doc, 'figure', 'cv-chart cv-intraday');
  const title = heading ?? `${t('marketsIntraday')} · ${dateText(series.session)}`;
  figure.append(el(doc, 'figcaption', '', title));
  for (const fact of intradayFacts(series)) figure.append(el(doc, 'p', 'cv-facts', fact));
  const baseline = series.previousClose === undefined ? '' : `${t('marketsPreviousClose')} ${intradayPrice(series, series.previousClose)}`;
  if (baseline) figure.append(el(doc, 'p', 'muted cv-facts', baseline));
  const w = Math.max(240, width), h = 168;
  const probe = intradayPlot(series, 0, 0, 10, 10);
  const plotLeft = yGutterPx(probe.axis.values.map(v => axisNumber(v, probe.axis.step)));
  const plotRight = w - 4, scaleTop = 10, axisBottom = h - 16;
  const plot = intradayPlot(series, plotLeft + 1, scaleTop, Math.max(8, plotRight - plotLeft - 2), Math.max(8, axisBottom - scaleTop));
  const closes = series.points.map(bar => bar.close);
  const accessible = [title, ...intradayFacts(series), baseline, series.currency ?? '',
    intradayPrice(series, Math.min(...closes)) + ' – ' + intradayPrice(series, Math.max(...closes))].filter(Boolean);
  const chart = svg(doc, 'svg', { viewBox: `0 0 ${w} ${h}`, class: 'cv-svg', role: 'img', 'aria-label': accessible.join(' · ') });
  const yTicks = plot.axis.values.map(v => ({ y: plot.yAt(v), text: axisNumber(v, plot.axis.step), value: v }));
  for (const tick of yTicks) if (plot.baseline === undefined || Math.abs(tick.y - plot.baseline) > 1) {
    chart.append(svg(doc, 'line', { x1: plotLeft, x2: plotRight, y1: tick.y, y2: tick.y, class: 'cv-grid' }));
  }
  if (plot.baseline !== undefined) chart.append(svg(doc, 'line', { x1: plotLeft, x2: plotRight, y1: plot.baseline, y2: plot.baseline, class: 'cv-intraday-baseline' }));
  chart.append(svg(doc, 'polyline', { points: plot.points.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '), class: 'cv-intraday-line' }));
  const last = plot.points.at(-1)!;
  chart.append(svg(doc, 'circle', { cx: last.x, cy: last.y, r: 2.5, class: 'cv-bar' }));
  const times = intradayTimeTicks(plot.first, plot.last);
  const timeLabels: XLabel[] = times.map((t, i) => {
    const text = clockText(t);
    const anchor = i === 0 ? 'start' as const : i === times.length - 1 ? 'end' as const : 'middle' as const;
    const x = i === 0 ? plotLeft : i === times.length - 1 ? plotRight : plot.xAt(t);
    return { text, x, width: axisWidth(text), height: AXIS_H, anchor };
  });
  const placed = thinLabels(timeLabels, label => {
    const left = label.anchor === 'start' ? label.x : label.anchor === 'end' ? label.x - label.width : label.x - label.width / 2;
    return { left, right: left + label.width, top: h - 4, bottom: h + 8, text: label.text };
  }, 2);
  appendAxes(doc, chart, plotLeft, plotRight, scaleTop, axisBottom, h - 4, yTicks, placed);
  figure.append(chart, el(doc, 'p', 'note cv-source', intradaySource(series, provider, error)));
  return figure;
}

export function renderDailyPanel(doc: Document, series: DailySeriesView, provider: string, width: number, error?: string): HTMLElement {
  const figure = el(doc, 'figure', 'cv-chart cv-intraday cv-daily');
  const title = dailyHeader(series);
  figure.append(el(doc, 'figcaption', '', title));
  for (const fact of dailyFacts(series)) figure.append(el(doc, 'p', 'cv-facts', fact));
  const w = Math.max(240, width), h = 168;
  const probe = dailyPlot(series, 0, 0, 10, 10);
  const plotLeft = yGutterPx(probe.axis.values.map(v => axisNumber(v, probe.axis.step)));
  const plotRight = w - 4, scaleTop = 10, axisBottom = h - 16;
  const plot = dailyPlot(series, plotLeft + 1, scaleTop, Math.max(8, plotRight - plotLeft - 2), Math.max(8, axisBottom - scaleTop));
  const closes = series.points.map(bar => bar.close);
  const accessible = [title, ...dailyFacts(series), series.currency ?? '',
    formatPrice(Math.min(...closes)) + ' – ' + formatPrice(Math.max(...closes))].filter(Boolean);
  const chart = svg(doc, 'svg', { viewBox: `0 0 ${w} ${h}`, class: 'cv-svg', role: 'img', 'aria-label': accessible.join(' · ') });
  const yTicks = plot.axis.values.map(v => ({ y: plot.yAt(v), text: axisNumber(v, plot.axis.step), value: v }));
  for (const tick of yTicks) {
    chart.append(svg(doc, 'line', { x1: plotLeft, x2: plotRight, y1: tick.y, y2: tick.y, class: 'cv-grid' }));
  }
  chart.append(svg(doc, 'polyline', { points: plot.points.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '), class: 'cv-intraday-line' }));
  const last = plot.points.at(-1)!;
  chart.append(svg(doc, 'circle', { cx: last.x, cy: last.y, r: 2.5, class: 'cv-bar' }));
  const dates = dailyDateTicks(plot.first, plot.last);
  const dateLabels: XLabel[] = dates.map((d, i) => {
    const text = shortDateText(d);
    const anchor = i === 0 ? 'start' as const : i === dates.length - 1 ? 'end' as const : 'middle' as const;
    const x = i === 0 ? plotLeft : i === dates.length - 1 ? plotRight : plot.xAt(d);
    return { text, x, width: axisWidth(text), height: AXIS_H, anchor };
  });
  const placed = thinLabels(dateLabels, label => {
    const left = label.anchor === 'start' ? label.x : label.anchor === 'end' ? label.x - label.width : label.x - label.width / 2;
    return { left, right: left + label.width, top: h - 4, bottom: h + 8, text: label.text };
  }, 2);
  appendAxes(doc, chart, plotLeft, plotRight, scaleTop, axisBottom, h - 4, yTicks, placed);
  figure.append(chart, el(doc, 'p', 'note cv-source', dailySource(series, provider, error)));
  return figure;
}

export function renderCompanyPanel(doc: Document, view: CompanyRead, provider: string, width = 320, now = Date.now(), prices?: IntradayRead): HTMLElement {
  const panel = el(doc, 'div', 'cv');
  const id = `cv-${view.symbol.replace(/[^A-Za-z0-9]/g, '-').toLowerCase()}`;
  panel.id = id;
  const w = Math.max(240, Math.round(width));
  const eps = epsChart(view), ebit = ebitChart(view), revenue = segmentChart(view, 'revenue'), segEbit = segmentChart(view, 'ebit');
  const charts = [
    eps && barChart(doc, eps, w, `${id}-eps`),
    ebit && barChart(doc, ebit, w, `${id}-ebit`),
    revenue && stackChart(doc, revenue, w, `${id}-rs`),
    segEbit && stackChart(doc, segEbit, w, `${id}-es`),
  ].filter(chart => chart !== null);
  const intraday = prices?.intraday && renderIntradayPanel(doc, prices.intraday, provider, width, prices.intradayError);
  const firstChart = intraday || charts[0];
  if (firstChart) {
    const jump = el(doc, 'button', 'sec cv-jump', t('marketsCoCharts'));
    jump.type = 'button';
    firstChart.tabIndex = -1;
    jump.addEventListener('click', () => {
      firstChart.focus({ preventScroll: true });
      firstChart.scrollIntoView?.({ block: 'start' });
    });
    panel.append(jump);
  }
  // The session chart is the first section, for an index and for a stock. A read with no series says so in one line.
  if (prices?.intraday && intraday) panel.append(intraday);
  else if (prices) panel.append(el(doc, 'p', 'note', intradayMissingLine(prices.intradayError)));
  const facts = companyFacts(view);
  if (facts.length) panel.append(el(doc, 'p', 'cv-facts muted', facts.join(' · ')));
  const planNote = companyPlanNote(view);
  if (planNote) panel.append(el(doc, 'p', 'note', planNote));
  const valuation = valuationTable(view), forward = forwardTable(view);
  if (valuation || forward) {
    const pair = el(doc, 'div', 'cv-pair');
    if (valuation) pair.append(table(doc, valuation, `${id}-val`, 'cv-sum'));
    if (forward) pair.append(table(doc, forward, `${id}-fwd`));
    panel.append(pair);
  }
  const quarters = quarterTable(view), years = yearTable(view);
  if (quarters) panel.append(table(doc, quarters, `${id}-q`));
  if (years) panel.append(table(doc, years, `${id}-y`));
  panel.append(...charts);
  panel.append(el(doc, 'p', 'note cv-source', companySource(view, provider, now)));
  return panel;
}
