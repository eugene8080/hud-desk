// Chart axes (2026-12-11; app/src/markets-chart-axes.ts). Invented series only: nice steps, a flat
// line, one point, a loss that turns into a profit, and labels that do not sit on each other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { loadCompanyModules } from './markets-company-load.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const m = loadCompanyModules();
const { axes, company: co, demo, phoneCompany, glasses, markets, fine } = m;
const plain = value => JSON.parse(JSON.stringify(value));
const overlap = (boxes, gap = 0) => boxes.some((a, i) => boxes.slice(i + 1).some(b =>
  a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap));
const xBoxes = labels => labels.map(label => axes.xRect(label));

test('intraday price ticks light three adjacent pixels on the same row as their gridline', t => {
  const rules = [];
  const rect = fine.Surface.prototype.rect;
  t.mock.method(fine.Surface.prototype, 'rect', function (x, y, w, h, level) {
    // Record full plot-width gridlines so the check follows the chart when its layout changes.
    if (x > 10 && w > 400 && h === 1 && level === 85) rules.push({ x, y });
    return rect.call(this, x, y, w, h, level);
  });
  const series = demo.demoIntraday('FBKM US Equity', Date.parse('2026-12-10T21:00:00Z'));
  const tiles = glasses.renderCompanyPage({ kind: 'intraday', series }, 'terminus', 15, 0, 1, 'Demo data');
  const pixel = (x, y) => tiles[2 * Math.floor(y / 144) + Math.floor(x / 288)][(y % 144) * 288 + x % 288];
  assert.ok(rules.length >= 3, 'the fixture draws intermediate prices between the extremes');
  for (const { x, y } of rules) {
    assert.deepEqual([3, 2, 1].map(dx => pixel(x - dx, y)), [255, 255, 255], `tick at ${x},${y}`);
  }
});

test('nice steps cover the range in three to five labels', () => {
  const prices = axes.niceValueTicks(180, 190);
  assert.ok(prices.values.length >= 3 && prices.values.length <= 5);
  assert.ok(prices.values[0] <= 180 && prices.values.at(-1) >= 190);
  assert.deepEqual([...prices.values], [180, 185, 190]);
  for (let i = 1; i < prices.values.length; i++) assert.equal(prices.values[i] - prices.values[i - 1], prices.step);

  const flat = axes.niceValueTicks(180, 180);
  assert.ok(flat.values.length >= 3 && flat.values.length <= 5);
  assert.ok(flat.values.includes(180));
  assert.ok(new Set(flat.values).size === flat.values.length);

  const point = axes.seriesExtent([42]);
  assert.ok(point.values.length >= 3 && point.values.length <= 5);
  assert.ok(point.min <= 42 && point.max >= 42);

  const eps = axes.niceValueTicks(-1.42, 0.81, true);
  assert.ok(eps.values.length >= 3 && eps.values.length <= 5);
  assert.ok(eps.values.includes(0));
  assert.ok(eps.values[0] <= -1.42 && eps.values.at(-1) >= 0.81);
  assert.deepEqual([...eps.values.map(v => axes.axisNumber(v, eps.step))], ['-2', '-1', '0', '1']);
});

test('intraday times keep the open and the last bar and put two or three clocks between a long session', () => {
  const first = Date.parse('2026-12-10T14:30:00Z');
  const last = Date.parse('2026-12-10T20:55:00Z');
  const ticks = axes.intradayTimeTicks(first, last);
  assert.equal(ticks[0], first);
  assert.equal(ticks.at(-1), last);
  assert.ok(ticks.length >= 4 && ticks.length <= 5, ticks.map(t => new Date(t).toISOString()).join(' '));
  assert.ok(ticks.every((t, i) => i === 0 || t > ticks[i - 1]));
  const utc = ms => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms);
  assert.deepEqual([...ticks.map(utc)], ['14:30', '16:00', '18:00', '20:00', '20:55']);
  assert.deepEqual([...axes.intradayTimeTicks(first, first)], [first]);
  const now = Date.now();
  assert.equal(markets.clockText(now), markets.dataTime(new Date(now).toISOString(), now));
});

test('period labels shorten, then drop, and the boxes do not overlap', () => {
  assert.equal(axes.tighterPeriod('FY24'), '24');
  assert.equal(axes.tighterPeriod('26Q1'), 'Q1');
  assert.equal(axes.tighterPeriod('LTM'), 'LTM');
  const labels = ['FY22', 'FY23', 'FY24', 'FY25', 'FY26'];
  const centers = labels.map((_, i) => 20 + i * 24);
  const placed = axes.placePeriodLabels(labels, centers, () => 28, 12, 2);
  assert.ok(placed.length >= 2 && placed.length < labels.length);
  assert.equal(overlap(xBoxes(placed), 1), false);
  const wide = axes.placePeriodLabels(labels, labels.map((_, i) => 40 + i * 48), () => 28, 12, 2);
  assert.equal(wide.length, labels.length);
  assert.deepEqual(wide.map(label => label.text), labels);
  assert.equal(overlap(xBoxes(wide), 1), false);
});

test('vertical labels that would collide are thinned until they are clear', () => {
  const ticks = [0, 10, 20, 30, 40].map(y => ({ y, text: String(y), height: 12 }));
  const placed = axes.thinLabels(ticks, tick => axes.yRect(tick.text, tick.y, 12, 0, 20, 0, 40), 1);
  const boxes = placed.map(tick => axes.yRect(tick.text, tick.y, 12, 0, 20, 0, 40));
  assert.equal(overlap(boxes, 1), false);
  assert.ok(placed.length >= 2 && placed.length < ticks.length);
});

test('phone and glasses charts draw the axes around Demo data without covering the series labels', () => {
  const view = co.parseCompanyView(plain(demo.demoCompany('FBKM US Equity')));
  const doc = parseHTML('<html><body></body></html>').document;
  const panel = phoneCompany.renderCompanyPanel(doc, view, 'demo', 360);
  for (const svg of panel.querySelectorAll('figure.cv-chart svg')) {
    const y = [...svg.querySelectorAll('text.cv-y')];
    assert.ok(y.length >= 3 && y.length <= 5, svg.getAttribute('aria-label'));
    const frame = [...svg.querySelectorAll('line.cv-axis')];
    assert.ok(frame.some(line => line.getAttribute('x1') === line.getAttribute('x2')));
    assert.ok(frame.some(line => line.getAttribute('y1') === line.getAttribute('y2')
      && Number(line.getAttribute('x2')) - Number(line.getAttribute('x1')) > 40));
    assert.ok(svg.querySelector('line.cv-grid'));
    const ticks = [...svg.querySelectorAll('text.cv-tick')];
    assert.ok(ticks.length >= 2);
    const boxes = textBoxes(svg);
    assert.equal(overlap(boxes, 0), false, boxes.map(box => box.text).join('|'));
  }
  const anrSvg = panel.querySelector('svg.cv-anr-svg');
  assert.ok(anrSvg, 'ANR chart SVG rendered for Demo company');
  assert.ok(anrSvg.querySelectorAll('text.cv-y').length >= 4);
  assert.ok(anrSvg.querySelectorAll('text.cv-tick').length >= 2);
  assert.equal(overlap(textBoxes(anrSvg), 0), false, textBoxes(anrSvg).map(box => box.text).join('|'));
  const series = demo.demoIntraday('FBKM US Equity', Date.parse('2026-12-10T21:00:00Z'));
  const figure = phoneCompany.renderIntradayPanel(doc, series, 'demo', 360);
  assert.ok(figure.querySelector('polyline.cv-intraday-line'));
  assert.ok(figure.querySelector('line.cv-intraday-baseline'));
  const times = [...figure.querySelectorAll('text.cv-tick')].map(node => node.textContent);
  assert.ok(times.length >= 4 && times.length <= 5);
  assert.equal(overlap(textBoxes(figure.querySelector('svg')), 0), false);
  const page = { kind: 'intraday', series, footer: 'Demo data' };
  const footer = markets.intradaySource(series, 'demo');
  for (const font of ['terminus', 'ttyp0']) {
    assert.equal(glasses.companyPageFits(page, glasses.companyPageFont(page, font, footer), footer), true, font);
    const tiles = glasses.renderCompanyPage(page, font, 15, 0, 1, footer);
    assert.equal(tiles.length, 4);
    assert.ok(tiles.every(tile => tile.length === 288 * 144));
  }
  const eps = co.companyPages(view).find(item => item.kind === 'chart' && item.chart.id === 'eps');
  const source = co.companySource(view, 'demo');
  const tiles = glasses.renderCompanyPage(eps, 'terminus', 15, 3, 7, source, co.companyTitle(view));
  assert.equal(tiles.length, 4);
  assert.ok(fine.FINE_FONTS.includes('scientifica'));
});

function textBoxes(svg) {
  return [...svg.querySelectorAll('text')].map(node => {
    const axis = node.classList.contains('cv-y') || node.classList.contains('cv-tick');
    const unit = axis ? 7.2 * 0.82 : 7.2;
    const height = axis ? 10 : 12;
    const x = Number(node.getAttribute('x')), y = Number(node.getAttribute('y'));
    const w = [...node.textContent].reduce((sum, ch) => sum + unit, 0);
    const anchor = node.getAttribute('text-anchor') || 'start';
    const left = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
    const middle = node.getAttribute('dominant-baseline') === 'middle';
    const top = middle ? y - height / 2 : y - height;
    return { left, right: left + w, top, bottom: top + height, text: node.textContent };
  });
}
