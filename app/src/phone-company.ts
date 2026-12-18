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
import { ANR_PERIODS, analystSummaryModel, anrHistoryForPeriod, anrLinePixels, brokerRatingText, chartDomain, companyFacts, companyPlanNote, companySource, epsChart, ebitChart, forwardTable, quarterTable, segmentChart, stackColumns, targetPriceText, upsideText, valuationTable,
  yearTable, type AnalystSummaryModel, type BarChartModel, type CompanyTable, type StackChartModel } from './markets-company';
import type { AnalystBroker, AnalystHistoryPoint, AnalystPeriod, CompanyRead, DailySeriesView, IntradayView } from './markets-contract';
import { anrDateTicks, axisNumber, dailyDateTicks, intradayTimeTicks, niceValueTicks, placePeriodLabels, seriesExtent, thinLabels, type XLabel } from './markets-chart-axes';
import { clockText, dailyFacts, dailyHeader, dailySource, dateText, fixed, formatPrice, intradayFacts, intradayMissingLine, intradayPrice, intradaySource, shortDateText, type IntradayRead } from './markets';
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

// ---- ANR screen (Bloomberg ANR style: left stats column + right 2Y stacked bars, target/price lines & spread panel) ----
function anrPeriodWord(period: AnalystPeriod): string {
  return period === '6M' ? t('marketsCoAnr6m') : period === '1Y' ? t('marketsCoAnr1y') : period === '5Y' ? t('marketsCoAnr5y') : t('marketsCoAnr2y');
}

function buildAnrChartSvg(
  doc: Document, points: AnalystHistoryPoint[], period: AnalystPeriod, width: number, compact: boolean,
): SVGElement {
  const w = Math.max(240, Math.round(width));
  const targets = points.map(p => p.target).filter((v): v is number => v !== undefined);
  const prices = points.map(p => p.price).filter((v): v is number => v !== undefined);
  const hasLines = targets.length > 0 || prices.length > 0;
  const spreads = points.map(p => (p.target !== undefined && p.price !== undefined ? p.target - p.price : undefined));
  const validSpreads = spreads.filter((v): v is number => v !== undefined);
  const hasSpread = validSpreads.length >= 2;

  const mainH = compact ? 112 : 148;
  const spreadLabelH = hasSpread ? 16 : 0;
  const spreadH = hasSpread ? (compact ? 42 : 58) : 0;
  const totalH = 10 + mainH + (hasSpread ? 6 + spreadLabelH + spreadH : 0) + TICK_ROOM;

  const priceAxis = hasLines ? seriesExtent([...targets, ...prices], 0.05, false) : niceValueTicks(0, 100, true);
  const priceYTexts = hasLines ? priceAxis.values.map(v => axisNumber(v, priceAxis.step)) : ['0%', '50%', '100%'];
  const spreadAxis = hasSpread ? niceValueTicks(Math.min(0, ...validSpreads), Math.max(0, ...validSpreads), true) : null;
  const spreadYTexts = spreadAxis ? [axisNumber(spreadAxis.max, spreadAxis.step), '0', axisNumber(spreadAxis.min, spreadAxis.step)] : [];
  const rightGutter = yGutterPx([...priceYTexts, ...spreadYTexts]);
  const plotLeft = 4;
  const plotRight = Math.max(plotLeft + 80, w - rightGutter);
  const plotW = plotRight - plotLeft;
  const mainTop = 10;
  const mainBottom = mainTop + mainH;

  const lastTgt = targets.at(-1);
  const lastPx = prices.at(-1);
  const ariaParts = [
    `${t('marketsCoAnalysts')} ${anrPeriodWord(period)}`,
    lastTgt !== undefined ? `${t('marketsCoTarget')} ${formatPrice(lastTgt)}` : '',
    lastPx !== undefined ? `${t('marketsCoPrice')} ${formatPrice(lastPx)}` : '',
  ].filter(Boolean);
  const root = svg(doc, 'svg', { viewBox: `0 0 ${w} ${totalH}`, role: 'img', class: 'cv-svg cv-anr-svg', 'aria-label': ariaParts.join(' · ') });

  const slot = plotW / points.length;
  const barW = Math.max(1.2, slot - (slot >= 4 ? 0.8 : 0));
  const cx = (i: number) => plotLeft + (i + 0.5) * slot;

  // 1. Stacked %Buy / %Hold / %Sell vertical bars, with Buy strongest.
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    const b = pt.buy ?? 0, h = pt.hold ?? 0, sl = pt.sell ?? 0;
    const sum = b + h + sl;
    if (sum <= 0) continue;
    const bx = plotLeft + i * slot;
    const buyH = (mainH * b) / sum;
    const holdH = (mainH * h) / sum;
    const sellH = Math.max(0, mainH - buyH - holdH);
    let cy = mainBottom;
    if (buyH > 0) { cy -= buyH; root.append(svg(doc, 'rect', { x: bx.toFixed(2), y: cy.toFixed(2), width: barW.toFixed(2), height: buyH.toFixed(2), class: 'cv-anr-buy' })); }
    if (holdH > 0) { cy -= holdH; root.append(svg(doc, 'rect', { x: bx.toFixed(2), y: cy.toFixed(2), width: barW.toFixed(2), height: holdH.toFixed(2), class: 'cv-anr-hold' })); }
    if (sellH > 0) { cy -= sellH; root.append(svg(doc, 'rect', { x: bx.toFixed(2), y: Math.max(mainTop, cy).toFixed(2), width: barW.toFixed(2), height: sellH.toFixed(2), class: 'cv-anr-sell' })); }
  }

  // 2. Right-hand price Y axis + Target and Price lines.
  root.append(svg(doc, 'line', { x1: plotRight, x2: plotRight, y1: mainTop, y2: mainBottom, class: 'cv-axis' }));
  root.append(svg(doc, 'line', { x1: plotLeft, x2: plotRight, y1: mainBottom, y2: mainBottom, class: 'cv-axis' }));
  if (hasLines) {
    const yOf = yScale([priceAxis.min, priceAxis.max], mainTop + 4, mainBottom - 4);
    const yTicks = priceAxis.values.map(v => ({ y: yOf(v), text: axisNumber(v, priceAxis.step) }));
    for (const tick of yTicks) {
      root.append(svg(doc, 'line', { x1: plotRight, x2: plotRight + 4, y1: tick.y, y2: tick.y, class: 'cv-axis' }));
      root.append(svg(doc, 'text', { x: plotRight + 6, y: tick.y, 'text-anchor': 'start', 'dominant-baseline': 'middle', class: 'cv-y cv-y-right' }, tick.text));
    }
    const series = [
      { key: 'price', kind: 'px', height: 1 },
      { key: 'target', kind: 'tgt', height: 2 },
    ] as const;
    const lines = series.map(({ key, kind, height }) => ({
      kind, height, pixels: anrLinePixels(points.flatMap((p, i) => {
        const value = p[key];
        return value === undefined ? [] : [{ x: Math.round(cx(i)), y: Math.round(yOf(value)) }];
      })),
    }));
    for (const halo of [true, false]) {
      for (const { pixels, kind, height } of lines) {
        if (!pixels.length) continue;
        root.append(svg(doc, 'path', {
          d: pixels.map(({ x, y }) => `M${x} ${halo ? y + height : y}h1v${halo ? 1 : height}h-1z`).join(''),
          'shape-rendering': 'crispEdges', class: `cv-anr-${halo ? 'halo' : kind + '-line'}`,
        }));
      }
    }
  } else {
    for (const [frac, text] of [[0, '100%'], [0.5, '50%'], [1, '0%']] as const) {
      const ty = mainTop + frac * mainH;
      root.append(svg(doc, 'line', { x1: plotRight, x2: plotRight + 4, y1: ty, y2: ty, class: 'cv-axis' }));
      root.append(svg(doc, 'text', { x: plotRight + 6, y: ty, 'text-anchor': 'start', 'dominant-baseline': 'middle', class: 'cv-y cv-y-right' }, text));
    }
  }

  // 3. Price spread (Tgt - Px) area panel.
  const axisBottom = hasSpread ? mainBottom + 6 + spreadLabelH + spreadH : mainBottom;
  if (hasSpread && spreadAxis) {
    const spLabelY = mainBottom + 16;
    const lastSp = validSpreads.at(-1)!;
    root.append(svg(doc, 'text', { x: plotLeft, y: spLabelY, class: 'cv-tick', 'text-anchor': 'start' },
      `${t('marketsCoSpread')} ${lastSp >= 0 ? '+' : ''}${formatPrice(lastSp)}`));
    const spTop = mainBottom + 6 + spreadLabelH;
    const spBottom = axisBottom;
    const spY = yScale([spreadAxis.min, spreadAxis.max], spTop + 2, spBottom - 2);
    const zeroY = Math.round(spY(0));
    const spreadTop: string[] = [];
    root.append(svg(doc, 'line', { x1: plotLeft, x2: plotRight, y1: zeroY, y2: zeroY, class: 'cv-zero' }));
    // Use shared pixel boundaries for the spread bars and leave a gap when the pair is missing.
    let continues = false;
    for (let i = 0; i < points.length; i++) {
      const sv = spreads[i];
      if (sv === undefined) { continues = false; continue; }
      const bx = Math.round(plotLeft + i * slot);
      const end = Math.round(plotLeft + (i + 1) * slot);
      const vy = Math.round(spY(sv));
      root.append(svg(doc, 'rect', {
        x: bx, y: Math.min(vy, zeroY), width: end - bx, height: Math.max(1, Math.abs(vy - zeroY)),
        class: sv >= 0 ? 'cv-anr-sp-pos' : 'cv-anr-sp-neg',
      }));
      spreadTop.push(`${continues ? 'V' : `M${bx} `}${vy + 0.5}H${end}`);
      continues = true;
    }
    root.append(svg(doc, 'path', { d: spreadTop.join(' '), class: 'cv-anr-sp-line' }));
    root.append(svg(doc, 'line', { x1: plotRight, x2: plotRight, y1: spTop, y2: spBottom, class: 'cv-axis' }));
    root.append(svg(doc, 'line', { x1: plotLeft, x2: plotRight, y1: spBottom, y2: spBottom, class: 'cv-axis' }));
    for (const v of [...new Set([spreadAxis.min, 0, spreadAxis.max])].sort((a, b) => a - b)) {
      const ty = spY(v);
      root.append(svg(doc, 'line', { x1: plotRight, x2: plotRight + 4, y1: ty, y2: ty, class: 'cv-axis' }));
      root.append(svg(doc, 'text', { x: plotRight + 6, y: ty, 'text-anchor': 'start', 'dominant-baseline': 'middle', class: 'cv-y cv-y-right' }, axisNumber(v, spreadAxis.step)));
    }
  }

  // 4. Shared X axis with month ticks and year labels.
  const rawTicks = anrDateTicks(points.map(p => p.date), period);
  const labelY = totalH - 4;
  const xItems = rawTicks.map(tk => {
    const x = cx(tk.index);
    const widthPx = axisWidth(tk.text);
    const anchor = x - widthPx / 2 < plotLeft ? 'start' as const : x + widthPx / 2 > plotRight ? 'end' as const : 'middle' as const;
    return { text: tk.text, x: anchor === 'start' ? plotLeft : anchor === 'end' ? plotRight : x, width: widthPx, height: AXIS_H, anchor, major: tk.major };
  });
  const placedX = thinLabels(xItems, item => {
    const left = item.anchor === 'start' ? item.x : item.anchor === 'end' ? item.x - item.width : item.x - item.width / 2;
    return { left, right: left + item.width, top: labelY - AXIS_H, bottom: labelY, text: item.text };
  }, 4, item => item.major);
  for (const lbl of placedX) {
    root.append(svg(doc, 'text', { x: lbl.x, y: labelY, 'text-anchor': lbl.anchor, class: lbl.major ? 'cv-tick cv-tick-major' : 'cv-tick' }, lbl.text));
  }
  return root;
}

function anrSection(
  doc: Document, summary: AnalystSummaryModel, history: AnalystHistoryPoint[] | undefined,
  historyMonthly: AnalystHistoryPoint[] | undefined, width: number, id: string, initialPeriod: AnalystPeriod, compact: boolean,
): HTMLElement {
  const section = el(doc, 'section', 'cv-block cv-anr');
  const heading = el(doc, 'h5', '', t('marketsCoAnalysts'));
  heading.id = `${id}-h`;
  section.append(heading);

  // Left stats table (Bloomberg ANR left column).
  const stats = el(doc, 'table', 'cv-table cv-anr-stats');
  stats.setAttribute('aria-labelledby', heading.id);
  const tbody = el(doc, 'tbody');
  const addStat = (label: string, value: string, opts: { cls?: string; swatch?: string; arrow?: 'up' | 'down'; rule?: boolean } = {}) => {
    const tr = el(doc, 'tr', opts.rule ? 'cv-rule' : '');
    const th = el(doc, 'th');
    th.setAttribute('scope', 'row');
    if (opts.swatch) {
      const dot = el(doc, 'span', `cv-key ${opts.swatch}`);
      dot.setAttribute('aria-hidden', 'true');
      th.append(dot, doc.createTextNode(' '));
    }
    th.append(doc.createTextNode(label));
    const td = el(doc, 'td', ['num', opts.cls ?? ''].filter(Boolean).join(' '));
    td.append(doc.createTextNode(value));
    if (opts.arrow) {
      td.append(doc.createTextNode(' '));
      td.append(el(doc, 'span', opts.arrow === 'up' ? 'cv-beat' : 'cv-miss', opts.arrow === 'up' ? '▲' : '▼'));
    }
    tr.append(th, td);
    tbody.append(tr);
  };
  if (summary.consensus !== undefined) {
    addStat(t('marketsCoConsensus'), `${fixed(summary.consensus, 2)}/5`, {
      arrow: summary.consensusDir === 'up' || summary.consensusDir === 'down' ? summary.consensusDir : undefined,
    });
  }
  if (summary.hasCounts) {
    const pct = (p: number | undefined) => (p !== undefined ? `${fixed(p, 1)}%` : '');
    addStat(t('marketsCoBuy'), `${pct(summary.buyPct)} (${summary.buy})`, { swatch: 'cv-k-anr-buy' });
    addStat(t('marketsCoHold'), `${pct(summary.holdPct)} (${summary.hold})`, { swatch: 'cv-k-anr-hold' });
    addStat(t('marketsCoSell'), `${pct(summary.sellPct)} (${summary.sell})`, { swatch: 'cv-k-anr-sell' });
  }
  let needRule = tbody.childNodes.length > 0;
  const ruleOnce = () => { const r = needRule; needRule = false; return r; };
  const tgt = summary.targetMean ?? summary.targetMedian;
  if (tgt !== undefined) {
    const ratio = summary.targetCount !== undefined && summary.targetAnalysts !== undefined
      ? ` (${summary.targetCount}/${summary.targetAnalysts})` : '';
    addStat(t('marketsCoTgt12m'), `${targetPriceText(tgt, summary.currency)}${ratio}`, { rule: ruleOnce() });
  }
  if (summary.price !== undefined) addStat(t('marketsCoLastPx'), targetPriceText(summary.price, summary.currency), { rule: ruleOnce() });
  if (summary.currency) addStat(t('marketsCoCurrency'), summary.currency, { rule: ruleOnce() });
  if (summary.upsidePct !== undefined) {
    const cls = summary.upsidePct >= 0.05 ? 'cv-beat' : summary.upsidePct <= -0.05 ? 'cv-miss' : '';
    addStat(t('marketsCoRetPot'), upsideText(summary.upsidePct), { cls, rule: ruleOnce() });
  }
  if (summary.ltmReturnPct !== undefined) {
    const cls = summary.ltmReturnPct >= 0.05 ? 'cv-beat' : summary.ltmReturnPct <= -0.05 ? 'cv-miss' : '';
    addStat(t('marketsCoLtmRet'), upsideText(summary.ltmReturnPct), { cls, rule: ruleOnce() });
  }
  stats.append(tbody);

  const hasHistory = (history?.length ?? 0) >= 2 || (historyMonthly?.length ?? 0) >= 2;
  if (!hasHistory) {
    section.append(stats);
    return section;
  }

  let activePeriod = initialPeriod;
  const chips = el(doc, 'div', 'seg cv-anr-periods');
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', t('marketsCoAnrPeriodTitle'));
  const chartBox = el(doc, 'div', 'cv-anr-chart');
  const buttons: HTMLButtonElement[] = [];

  const drawPeriod = (period: AnalystPeriod) => {
    activePeriod = period;
    buttons.forEach((btn, idx) => {
      const on = ANR_PERIODS[idx] === period;
      btn.className = on ? 'seg-item on' : 'seg-item';
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const pts = anrHistoryForPeriod(history, historyMonthly, period);
    chartBox.replaceChildren();
    if (pts.length < 2) return;
    const lastTgt = [...pts].reverse().find(p => p.target !== undefined)?.target;
    const lastPx = [...pts].reverse().find(p => p.price !== undefined)?.price;
    const keyItems: Array<{ swatch: string; name: string }> = [
      { swatch: 'cv-k-anr-buy', name: t('marketsCoBuy') },
      { swatch: 'cv-k-anr-hold', name: t('marketsCoHold') },
      { swatch: 'cv-k-anr-sell', name: t('marketsCoSell') },
      ...(lastTgt !== undefined ? [{ swatch: 'cv-k-anr-tgt', name: `${t('marketsCoTarget')} ${targetPriceText(lastTgt, summary.currency)}` }] : []),
      ...(lastPx !== undefined ? [{ swatch: 'cv-k-anr-px', name: `${t('marketsCoPrice')} ${targetPriceText(lastPx, summary.currency)}` }] : []),
    ];
    chartBox.append(legend(doc, keyItems), buildAnrChartSvg(doc, pts, period, width, compact));
  };

  for (const period of ANR_PERIODS) {
    const btn = el(doc, 'button', period === activePeriod ? 'seg-item on' : 'seg-item', anrPeriodWord(period));
    btn.type = 'button';
    btn.setAttribute('aria-pressed', period === activePeriod ? 'true' : 'false');
    btn.dataset.period = period;
    btn.addEventListener('click', () => drawPeriod(period));
    buttons.push(btn);
    chips.append(btn);
  }
  drawPeriod(initialPeriod);
  section.append(chips, stats, chartBox);
  return section;
}

function brokerTableSection(doc: Document, brokers: AnalystBroker[], totalBrokers: number, currency: string | undefined, id: string): HTMLElement {
  const section = el(doc, 'section', 'cv-block cv-brokers');
  const heading = el(doc, 'p', 'note cv-brokers-meta', t('marketsCoAnalystsRange', brokers.length, totalBrokers));
  heading.id = `${id}-h`;
  section.append(heading);

  const hasAnalyst = brokers.some(b => !!b.analyst);
  const hasAction = brokers.some(b => !!b.action);
  const columns: CompanyTable['columns'] = [
    { label: t('marketsCoFirm'), align: 'left' },
    { label: t('marketsCoRating'), align: 'left' },
    { label: t('marketsCoTarget'), align: 'right' },
    { label: t('marketsCoDate'), align: 'right' },
    ...(hasAnalyst ? [{ label: t('marketsCoAnalyst'), align: 'left' as const }] : []),
    ...(hasAction ? [{ label: t('marketsCoAction'), align: 'left' as const }] : []),
  ];
  const rows: CompanyTable['rows'] = brokers.map(b => ({
    cells: [
      { text: b.firm },
      { text: brokerRatingText(b, true), ...(b.bucket === 'buy' ? { tone: 'beat' as const } : b.bucket === 'sell' ? { tone: 'miss' as const } : {}) },
      { text: b.target !== undefined ? targetPriceText(b.target, currency) : '-' },
      { text: b.date ? dateText(b.date) : '-' },
      ...(hasAnalyst ? [{ text: b.analyst ?? '-' }] : []),
      ...(hasAction ? [{ text: b.action ?? '-' }] : []),
    ],
  }));

  const scroll = el(doc, 'div', 'cv-scroll cv-brokers-scroll');
  scroll.tabIndex = 0;
  scroll.setAttribute('role', 'region');
  scroll.setAttribute('aria-labelledby', heading.id);
  const built = table(doc, { title: t('marketsCoAnalysts'), columns, rows }, `${id}-t`, 'cv-brokers-table');
  built.querySelector('h5')?.remove();
  const tbl = built.querySelector('table');
  tbl?.setAttribute('aria-labelledby', heading.id);
  if (tbl) scroll.append(tbl);
  section.append(scroll);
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

// Chart geometry tokens (HUD Desk Design System, docs/design-system.md 'Data visualisation'; app/src/design/tokens.mjs
// SYSTEM.chart): the page's --chart-bar-radius, --chart-bar-width (% of a slot) and --chart-labels. Read when a chart
// is drawn, clamped to the schema's range; a host without computed styles (tests, linkedom) gets the shipped values:
// Option 1 since 2026-12-18 (90 % bars, 85 % stacks, square corners, value labels above; 1.0.406 drew 60 %, 55 %, 4 px).
export type ChartStyle = { barRadius: number; barWidth: number; labels: boolean; estLine: number };
export const CHART_DEFAULTS: ChartStyle = { barRadius: 0, barWidth: 0.9, labels: true, estLine: 1.5 };
export function chartStyle(doc: Document): ChartStyle {
  let css: CSSStyleDeclaration | undefined;
  try { css = doc.defaultView?.getComputedStyle?.(doc.documentElement); } catch { css = undefined; }
  const read = (name: string) => (css?.getPropertyValue?.(name) ?? '').trim();
  const num = (name: string, fallback: number, lo: number, hi: number) => {
    const value = Number.parseFloat(read(name));
    return Number.isFinite(value) ? Math.min(hi, Math.max(lo, value)) : fallback;
  };
  return {
    barRadius: num('--chart-bar-radius', CHART_DEFAULTS.barRadius, 0, 8),
    barWidth: num('--chart-bar-width', CHART_DEFAULTS.barWidth * 100, 30, 90) / 100,
    labels: read('--chart-labels') !== 'none',
    // The estimate outline (Eugene, 2026-12-18: "can these EPS estimates outlines be made thinner").
    estLine: num('--chart-est-w', CHART_DEFAULTS.estLine, 0.5, 3),
  };
}

function barChart(doc: Document, chart: BarChartModel, width: number, id: string, height: number): HTMLElement {
  const style = chartStyle(doc);
  const { figure, caption } = chartFrame(doc, chart.title, id);
  const kinds = new Set(chart.points.map(p => p.kind === 'ltm' ? 'actual' : p.kind));
  if (kinds.size > 1) caption.append(legend(doc, [{ swatch: 'cv-k-actual', name: t('marketsCoActual') }, { swatch: 'cv-k-est', name: t('marketsCoEstimate') }]));
  const domain = chartDomain(chart);
  const axis = niceValueTicks(domain[0], domain[1], true);
  const yTexts = axis.values.map(v => axisNumber(v, axis.step));
  const plotLeft = yGutterPx(yTexts), plotRight = width - 2;
  const root = svg(doc, 'svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', class: 'cv-svg',
    'aria-label': t('marketsCoChart', chart.title, chart.points.map(p => `${p.label} ${p.text}`).join(', ')) });
  const ltm = chart.points.some(p => p.kind === 'ltm');
  const slot = (plotRight - plotLeft) / (chart.points.length + (ltm ? 0.5 : 0));
  const barW = Math.min(24, Math.max(4, slot * style.barWidth));
  const centre = (i: number) => plotLeft + slot * (i + 0.5 + (ltm && chart.points[i].kind === 'ltm' ? 0.5 : 0));
  const plotBottom = height - TICK_ROOM;
  const y = yScale([axis.min, axis.max], LABEL_ROOM, plotBottom - (axis.min < 0 ? LABEL_ROOM : 0));
  const zero = y(0);
  const yTicks = axis.values.map(v => ({ y: y(v), text: axisNumber(v, axis.step), value: v }));
  for (const tick of yTicks) if (Math.abs(tick.value) > 1e-9) {
    root.append(svg(doc, 'line', { x1: plotLeft, x2: plotRight, y1: tick.y, y2: tick.y, class: 'cv-grid' }));
  }
  // FY | LTM divider (Eugene, 2026-12-18): a hairline in the half-slot gap where the last twelve months follow the fiscal
  // years, because they are separate series. Only where an LTM bar follows FY bars. Same rule on the A4 share, the phone
  // and the glasses (docs/design-system.md 'FY | LTM divider').
  const firstLtm = chart.points.findIndex(p => p.kind === 'ltm');
  if (firstLtm > 0) {
    const dx = (plotLeft + slot * (firstLtm + 0.25)).toFixed(2);
    root.append(svg(doc, 'line', { x1: dx, x2: dx, y1: LABEL_ROOM, y2: plotBottom, class: 'cv-divider' }));
  }
  // The value labels: with the currency's mark when every one fits its bar, else without it, else on every other bar.
  const marked = labelStep(chart.points.map(p => p.text), slot) === 1;
  const texts = chart.points.map(p => marked ? p.text : p.bare);
  const valueStep = labelStep(texts, slot);
  chart.points.forEach((p, i) => {
    const x = centre(i) - barW / 2, end = y(p.value);
    const estimate = p.kind === 'estimate';
    const bar = svg(doc, 'path', { d: estimate ? barPath(x + style.estLine / 2, barW - style.estLine, zero, end + (p.value >= 0 ? style.estLine / 2 : -style.estLine / 2), style.barRadius) : barPath(x, barW, zero, end, style.barRadius),
      class: estimate ? 'cv-bar cv-bar-est' : 'cv-bar' });
    bar.append(svg(doc, 'title', {}, `${p.label} ${estimate ? t('marketsCoEstimate') : t('marketsCoActual')}: ${p.text}`));
    root.append(bar);
    if (style.labels && shown(i, chart.points.length, valueStep)) {
      root.append(svg(doc, 'text', { x: centre(i), y: p.value >= 0 ? end - 4 : end + 13, 'text-anchor': 'middle', class: estimate ? 'cv-val cv-val-est' : 'cv-val' }, texts[i]));
    }
  });
  root.append(svg(doc, 'line', { x1: plotLeft, x2: plotRight, y1: zero, y2: zero, class: 'cv-zero' }));
  const periods = placePeriodLabels(chart.points.map(p => p.short), chart.points.map((_, i) => centre(i)), axisWidth, AXIS_H, 2);
  appendAxes(doc, root, plotLeft, plotRight, LABEL_ROOM, plotBottom, height - 5, yTicks, periods);
  figure.append(root);
  return figure;
}

export const SEGMENT_CLASSES = ['cv-s0', 'cv-s1', 'cv-s2', 'cv-s3', 'cv-s4', 'cv-s5'];
function stackChart(doc: Document, chart: StackChartModel, width: number, id: string, height: number): HTMLElement {
  const style = chartStyle(doc);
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
  const root = svg(doc, 'svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', class: 'cv-svg',
    'aria-label': t('marketsCoChart', chart.title, chart.periods.map((p, i) => `${p} ${chart.totalText[i] || '-'}`).join(', ')) });
  const slot = (plotRight - plotLeft) / chart.periods.length;
  const barW = Math.min(24, Math.max(6, slot * (style.barWidth - 0.05)));
  const centre = (i: number) => plotLeft + slot * (i + 0.5);
  const plotBottom = height - TICK_ROOM;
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
      const bar = svg(doc, 'path', { d: barPath(x, barW, base, end, rounded ? style.barRadius : 0), class: `cv-seg ${SEGMENT_CLASSES[piece.series % SEGMENT_CLASSES.length]}` });
      bar.append(svg(doc, 'title', {}, `${chart.periods[i]} ${name}: ${valueText(chart, piece.series, i)}`));
      root.append(bar);
    }
    const total = chart.totals[i];
    if (total !== null && mixed && column.top > 0 && column.bottom < 0) {
      // The net mark: a short bar across the column at the net value, ringed in the surface colour.
      root.append(svg(doc, 'line', { x1: x - 4, x2: x + barW + 4, y1: y(total), y2: y(total), class: 'cv-net-ring' }));
      root.append(svg(doc, 'line', { x1: x - 4, x2: x + barW + 4, y1: y(total), y2: y(total), class: 'cv-net' }));
    }
    if (style.labels && total !== null && shown(i, chart.periods.length, valueStep)) {
      root.append(svg(doc, 'text', { x: centre(i), y: total >= 0 ? y(column.top) - 4 : y(column.bottom) + 13, 'text-anchor': 'middle', class: 'cv-val' }, chart.totalText[i]));
    }
  });
  root.append(svg(doc, 'line', { x1: plotLeft, x2: plotRight, y1: zero, y2: zero, class: 'cv-zero' }));
  const periods = placePeriodLabels(chart.short, chart.short.map((_, i) => centre(i)), axisWidth, AXIS_H, 2);
  appendAxes(doc, root, plotLeft, plotRight, LABEL_ROOM, plotBottom, height - 5, yTicks, periods);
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
export function renderIntradayPanel(doc: Document, series: IntradayView, provider: string, width: number, error?: string, heading?: string, height = 168): HTMLElement {
  const figure = el(doc, 'figure', 'cv-chart cv-intraday');
  const title = heading ?? `${t('marketsIntraday')} · ${dateText(series.session)}`;
  figure.append(el(doc, 'figcaption', '', title));
  for (const fact of intradayFacts(series)) figure.append(el(doc, 'p', 'cv-facts', fact));
  const baseline = series.previousClose === undefined ? '' : `${t('marketsPreviousClose')} ${intradayPrice(series, series.previousClose)}`;
  if (baseline) figure.append(el(doc, 'p', 'muted cv-facts', baseline));
  const w = Math.max(240, width), h = height;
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

export function renderCompanyPanel(doc: Document, view: CompanyRead, provider: string, width = 320, now = Date.now(),
  prices?: IntradayRead, anrPeriod: AnalystPeriod = '2Y', compact = false): HTMLElement {
  const panel = el(doc, 'div', 'cv');
  const id = `cv-${view.symbol.replace(/[^A-Za-z0-9]/g, '-').toLowerCase()}`;
  panel.id = id;
  const w = Math.max(240, Math.round(width));
  const chartHeight = compact ? 150 : CHART_HEIGHT;
  const eps = epsChart(view), ebit = ebitChart(view), revenue = segmentChart(view, 'revenue'), segEbit = segmentChart(view, 'ebit');
  const charts = [
    eps && barChart(doc, eps, w, `${id}-eps`, chartHeight),
    ebit && barChart(doc, ebit, w, `${id}-ebit`, chartHeight),
    revenue && stackChart(doc, revenue, w, `${id}-rs`, chartHeight),
    segEbit && stackChart(doc, segEbit, w, `${id}-es`, chartHeight),
  ].filter(chart => chart !== null);
  const intraday = prices?.intraday && renderIntradayPanel(doc, prices.intraday, provider, width, prices.intradayError, undefined, compact ? 115 : undefined);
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
  if (quarters) panel.append(table(doc, quarters, `${id}-q`, 'cv-quarters'));
  if (years) panel.append(table(doc, years, `${id}-y`, 'cv-years'));
  panel.append(...charts);
  const summary = analystSummaryModel(view);
  if (summary) panel.append(anrSection(doc, summary, view.analysts?.history, view.analysts?.historyMonthly, w, `${id}-anr`, anrPeriod, compact));
  if (view.analysts?.brokers?.length) {
    const totalBrokers = Math.max(view.analysts.brokers.length, view.analysts.brokerCount ?? 0);
    panel.append(brokerTableSection(doc, view.analysts.brokers, totalBrokers, view.currency, `${id}-br`));
  }
  panel.append(el(doc, 'p', 'note cv-source', companySource(view, provider, now)));
  return panel;
}
