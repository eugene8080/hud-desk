// The Markets company view (2026-12-10; app/src/markets-company.ts, app/src/markets-company-glasses.ts,
// app/src/phone-company.ts, app/src/markets-demo.ts, docs/markets.md 'Company view'): the bridge answer checked field by
// field, the number style of Eugene's workbooks, the page models, the Demo data's company views, the glasses pages (fit
// and tile sizes in all nine languages), the phone panel, the phone's tap on a ticker and the Twelve Data terms line.
// Invented companies and numbers only. The glasses side of the tap (main.ts) is in tests/ui.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadCompanyModules } from './markets-company-load.mjs';
import { largeCompany } from './fixtures/markets-large-company.mjs';
import { hdMonoChars, monoWidth } from './hd-mono-font.mjs';
import { createCapitalIqMockProvider } from '../bridge/markets-capital-iq-mock.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const m = loadCompanyModules();
const { i18n, company: co, glasses, demo, phoneCompany, fine } = m;
const LANGS = ['en', 'zh-Hans', 'zh-Hant', 'fr', 'de', 'it', 'ja', 'ko', 'es'];
const inLang = (lang, fn) => { const before = i18n.getLang(); i18n.setLang(lang); try { return fn(); } finally { i18n.setLang(before); } };
const inLangAsync = async (lang, fn) => { const before = i18n.getLang(); i18n.setLang(lang); try { return await fn(); } finally { i18n.setLang(before); } };
const plain = value => JSON.parse(JSON.stringify(value));
const EQUITIES = ['NWTR US Equity', 'CTSO HK Equity', 'FBKM US Equity', 'RLCD US Equity', 'TLSP US Equity', 'WWIM LN Equity'];
const view = symbol => co.parseCompanyView(plain(demo.demoCompany(symbol)));

test('ANR Price and Target occupy one and two rows per sample column through the last observation', () => {
  const demoPage = co.companyPages(view('NWTR US Equity')).find(page => page.kind === 'anr');
  const steep = points => points.map((point, i) => ({ ...point, price: i % 2 ? 29 : 55, target: i % 2 ? 110 : 85 }));
  const steepPage = { ...demoPage, history: steep(demoPage.history), historyMonthly: steep(demoPage.historyMonthly) };
  for (const [name, page] of [['Demo', demoPage], ['steep', steepPage]]) {
    for (const period of co.ANR_PERIODS) {
      const { length } = co.anrHistoryForPeriod(page.history, page.historyMonthly, period);
      for (const [mode, font] of [['Native fallback', 'terminus'], ['Pixel font', 'scientifica']]) {
        const footer = 'Demo data';
        const fitted = glasses.companyPageFont(page, font, footer, period);
        const mainTop = 9 + fine.fontHeight(fitted) + fine.fontHeight('scientifica');
        for (let level = 1; level <= fine.INK_MAX; level++) {
          const tiles = glasses.renderCompanyPage(page, font, level, 8, 10, footer, 'NWTR US', 'none', false, period);
          const at = (x, y) => tiles[Math.floor(y / 144) * 2 + Math.floor(x / 288)][(y % 144) * 288 + x % 288];
          const axis = fine.scaleGlassPixel(fine.inkByte(15), level);
          const target = Math.max(fine.inkByte(5), axis);
          const price = Math.max(fine.inkByte(4), fine.scaleGlassPixel(fine.inkByte(8), level));
          assert.ok(price > fine.inkByte(3) && price < target);
          // The main plot's right axis starts at mainTop. Its bottom rule runs across the full plot.
          const right = Array.from({ length: 270 }, (_, i) => 569 - i).find(x => at(x, mainTop) === axis && at(x, mainTop + 1) === axis);
          assert.ok(right, `${name}/${period}/${mode}/${level} right axis`);
          let bottom = mainTop + 2;
          while (bottom < 240 && !Array.from({ length: 60 }, (_, i) => at(300 + i, bottom)).every(v => v === axis)) bottom++;
          assert.ok(bottom < 240, 'main plot bottom rule');
          let left = 300;
          while (at(left - 1, bottom) === axis) left--;
          const first = Math.round(left + (right - left) / length / 2);
          const last = Math.round(right - (right - left) / length / 2);
          const visibleInks = new Set();
          for (let x = left; x < right; x++) {
            const priceRows = [], targetRows = [];
            for (let y = mainTop; y < bottom; y++) {
              visibleInks.add(at(x, y));
              if (at(x, y) === price) priceRows.push(y);
              if (at(x, y) === target) targetRows.push(y);
            }
            const inTrace = x >= first && x <= last;
            const where = `${name}/${period}/${mode}/${level} x=${x}`;
            assert.equal(priceRows.length, inTrace ? 1 : 0, `Price ${where}`);
            assert.equal(targetRows.length, inTrace ? 2 : 0, `Target ${where}`);
            if (inTrace) assert.equal(targetRows[1] - targetRows[0], 1, `contiguous Target ${where}`);
          }
          assert.ok([1, 2, 3].every(bar => visibleInks.has(fine.inkByte(bar))), 'all three bar inks remain visible');
          // The initial positive spread bars meet without a blank raster column.
          const spreadTop = bottom + 3 + fine.fontHeight('scientifica');
          let spreadBottom = spreadTop + 2;
          while (spreadBottom < 270 && !Array.from({ length: 60 }, (_, i) => at(300 + i, spreadBottom)).every(v => v === axis)) spreadBottom++;
          assert.ok(spreadBottom < 270, 'spread plot bottom rule');
          const spreadEnd = Math.round(left + 5 * (right - left) / length);
          let previousRows = [];
          for (let x = left; x < spreadEnd; x++) {
            const rows = [];
            for (let y = spreadTop; y < spreadBottom; y++) if (at(x, y) === axis) rows.push(y);
            const where = `${name}/${period}/${mode}/${level} spread bar column ${x}`;
            assert.ok(rows.length, where);
            if (x > left) assert.ok(previousRows.some(y => rows.includes(y)), `joined ${where}`);
            previousRows = rows;
          }
        }
      }
    }
  }
});

test('phone ANR uses crisp one- and two-row paths with matching legends for every Demo range', () => {
  const { document } = parseHTML('<html></html>');
  const panel = phoneCompany.renderCompanyPanel(document, view('NWTR US Equity'), 'demo', 360);
  for (const chip of panel.querySelectorAll('.cv-anr-periods button')) {
    chip.click();
    const chart = panel.querySelector('.cv-anr-svg');
    for (const [kind, height] of [['px', 1], ['tgt', 2]]) {
      const line = chart.querySelector(`.cv-anr-${kind}-line`);
      assert.equal(line.getAttribute('shape-rendering'), 'crispEdges');
      const data = line.getAttribute('d');
      const columns = Array.from(data.matchAll(new RegExp(`M(\\d+) \\d+h1v${height}h-1z`, 'g')), m => +m[1]);
      assert.ok(columns.length > 200);
      assert.equal(columns.length, (data.match(/M/g) ?? []).length);
      assert.ok(columns.every((x, i) => x === columns[0] + i));
      assert.ok(panel.querySelector(`.cv-k-anr-${kind}`));
    }
    const bars = [...chart.querySelectorAll('.cv-anr-sp-pos,.cv-anr-sp-neg')];
    assert.equal(chart.querySelector('.cv-anr-sp-line').getAttribute('d').match(/M/g).length, 1);
    for (let i = 1; i < bars.length; i++) {
      assert.equal(+bars[i - 1].getAttribute('x') + +bars[i - 1].getAttribute('width'), +bars[i].getAttribute('x'));
    }
  }
});

test('large-cap Bloomberg shape fits every font and draws all seven pages with ticker bands', () => {
  const fixture = co.parseCompanyAnswer(plain({ company: largeCompany(), stale: { error: 'terminal-offline' } }));
  for (const lang of LANGS) inLang(lang, () => {
    const pages = co.companyPages(fixture);
    assert.deepEqual(Array.from(pages, page => page.kind), ['overview', 'table', 'table', 'chart', 'chart', 'chart', 'chart']);
    assert.equal(pages[0].forward.rows.length, 7);
    assert.equal(pages[0].valuation.rows.length, 5);
    assert.equal(pages[0].forward.columns.length, 3, 'missing contributor counts have no column');
    assert.equal(pages[2].table.rows.length, 11);
    const source = co.companySource(fixture, 'bloomberg', Date.parse('2026-12-10T20:00:00Z'));
    for (const font of ['native', ...fine.FINE_FONTS]) {
      const base = font === 'native' ? 'terminus' : font;
      for (const [at, page] of pages.entries()) {
        const footer = glasses.tickerCompanyFooter(pages, at, source);
        assert.equal(footer.includes('4–7'), at < 3);
        assert.ok(footer.endsWith(source));
        const fitted = glasses.companyPageFont(page, base, footer);
        assert.ok(glasses.companyPageFits(page, fitted, footer), `${lang} ${font} page ${at + 1}`);
        if (lang === 'en') {
          const tiles = glasses.renderCompanyPage(page, base, 15, at, pages.length, footer, co.companyTitle(fixture), 'ink14', true);
          assert.equal(tiles.length, 4);
          assert.ok(tiles.every(tile => tile.length === 288 * 144 && tile.some(Boolean)));
        }
      }
    }
  });
});

test('every ticker opens on the intraday chart, or one line when that series is missing', () => {
  const view = co.parseCompanyView(plain(demo.demoCompany('FBKM US Equity')));
  const series = demo.demoIntraday('FBKM US Equity', Date.parse('2026-12-10T21:00:00Z'));
  const body = co.companyPages(view);
  const opened = co.withChartFirst(body, co.chartLead(series, 'Intraday unavailable: no data', 'Demo data'));
  assert.equal(opened[0].kind, 'intraday');
  assert.equal(opened[1].kind, 'overview');
  assert.deepEqual(opened.slice(1).map(page => page.kind), body.map(page => page.kind));
  const missing = co.withChartFirst(body, co.chartLead(undefined, 'Intraday unavailable: no data'));
  assert.equal(missing[0].kind, 'quote');
  assert.deepEqual([...missing[0].lines], ['Intraday unavailable: no data']);
  assert.equal(missing[1].kind, 'overview');
  assert.ok(fine.fontHeight('scientifica') < fine.fontHeight('terminus'));
  assert.ok(fine.fontHeight('scientifica') <= Math.min(...fine.FINE_FONTS.map(font => fine.fontHeight(font))));
});

test('the phone company panel jumps to the first available chart', () => {
  const { document } = parseHTML('<html><body></body></html>');
  const panel = phoneCompany.renderCompanyPanel(document, largeCompany(), 'bloomberg');
  const first = panel.querySelector('.cv-chart');
  let focused = false, scrolled = false;
  first.focus = () => { focused = true; };
  first.scrollIntoView = options => { scrolled = options.block === 'start'; };
  assert.equal(panel.firstElementChild.textContent, 'Charts');
  panel.firstElementChild.dispatchEvent(new document.defaultView.Event('click'));
  assert.equal(focused && scrolled, true);
  const series = demo.demoIntraday('FBKM US Equity', Date.parse('2026-12-10T21:00:00Z'));
  const charted = phoneCompany.renderCompanyPanel(document, largeCompany(), 'demo', 320, Date.now(), { intraday: series });
  assert.ok(charted.children[1].classList.contains('cv-intraday'), 'the session chart is the first section');
  let jumped = false;
  const lead = charted.querySelector('.cv-intraday');
  lead.focus = () => { jumped = true; };
  lead.scrollIntoView = () => {};
  charted.firstElementChild.dispatchEvent(new document.defaultView.Event('click'));
  assert.equal(jumped, true, 'Charts jumps to the session chart when it is present');
});

test('synthetic index intraday fits every font and locale, with a previous-close line on the phone', () => {
  const series = demo.demoIntraday('DEMO500 Index', Date.parse('2026-12-10T18:00:00Z'));
  assert.equal(series.live, true);
  assert.equal(demo.demoIntraday('DEMO500 Index', Date.parse('2026-12-14T08:00:00Z')).session, '2026-12-11');
  const page = { kind: 'intraday', series };
  for (const lang of LANGS) inLang(lang, () => {
    const footer = m.markets.intradaySource(series, 'demo');
    for (const base of fine.FINE_FONTS) {
      const font = glasses.companyPageFont(page, base, footer);
      assert.ok(glasses.companyPageFits(page, font, footer), `${lang} ${base}`);
    }
    const quotes = glasses.quotePicturePages('Invented quote · data timestamp\n' + 'Wide sample '.repeat(150), 'ttyp15', footer);
    assert.ok(quotes.length > 1);
    assert.ok(quotes.every(page => glasses.companyPageFits(page, glasses.companyPageFont(page, 'ttyp15', footer), footer)));
  });
  const { document } = parseHTML('<html><body></body></html>');
  const figure = phoneCompany.renderIntradayPanel(document, series, 'demo', 320);
  assert.ok(figure.querySelector('polyline.cv-intraday-line'));
  assert.ok(figure.querySelector('line.cv-intraday-baseline'));
  assert.match(figure.querySelector('.cv-source').textContent, /Demo data/);
});

test('invented intraday, daily and analyst closes are repeatable, jagged and anchored to quotes', async () => {
  const jagged = values => {
    const moves = values.slice(1).map((value, i) => value - values[i]);
    const reversals = moves.slice(1).filter((move, i) => move * moves[i] < 0).length;
    assert.ok(reversals / (moves.length - 1) > 0.28, 'direction changes are frequent');
    const curvatures = moves.slice(1).map((move, i) => (move - moves[i]).toPrecision(2));
    assert.ok(new Set(curvatures).size > curvatures.length * 0.5, 'second differences vary');
    assert.ok(values.every(value => Number.isFinite(value) && value > 0));
  };
  const now = Date.parse('2026-12-10T21:00:00Z');
  const demoSymbol = 'FBKM US Equity';
  const equity = demo.demoMarkets('GET', '/api/markets/detail', new URLSearchParams({ symbol: demoSymbol }), {}).quote;
  const today = demo.demoIntraday(demoSymbol, now);
  assert.equal(today.points.length, 78);
  assert.equal(today.last, equity.last);
  assert.equal(((today.last - today.previousClose) / today.previousClose * 100).toFixed(2), equity.changePct.toFixed(2));
  assert.deepEqual(demo.demoIntraday(demoSymbol, now + 60_000).points, today.points);
  assert.notDeepEqual(demo.demoIntraday(demoSymbol, now + 86_400_000).points.map(point => point.close), today.points.map(point => point.close));
  jagged(today.points.map(point => point.close));

  const symbol = 'DEMO500 Index';
  const index = demo.demoMarkets('GET', '/api/markets/detail', new URLSearchParams({ symbol }), {}).quote;
  const daily = demo.demoDaily(symbol, now);
  assert.equal(daily.months, 3);
  assert.equal(daily.last, index.last);
  assert.equal(daily.points.at(-2).close, index.last - index.change);
  assert.deepEqual(demo.demoDaily(symbol, now + 60_000), daily);
  jagged(daily.points.map(point => point.close));
  const result = await co.readMarketSecurity({
    detail: async () => ({ quote: index }),
    intraday: async () => demo.demoIntraday(symbol, now),
    daily: async () => daily,
  }, symbol, 'demo', false);
  assert.deepEqual(Array.from(co.tickerLeadPages(result, 'demo'), page => page.kind), ['daily', 'intraday']);

  const mock = createCapitalIqMockProvider();
  const [quote] = await mock.quote(['MOCKNW']);
  const mockToday = await mock.intraday('MOCKNW', quote);
  assert.deepEqual(await mock.intraday('MOCKNW', quote), mockToday);
  assert.equal(mockToday.points.at(-1).close, quote.last);
  assert.equal(((mockToday.last - mockToday.previousClose) / mockToday.previousClose * 100).toFixed(2), quote.changePct.toFixed(2));
  jagged(mockToday.points.map(point => point.close));
  const mockCompany = await mock.company('MOCKNW', quote);
  const demoCompany = demo.demoCompany(demoSymbol, 2026);
  assert.deepEqual(await mock.company('MOCKNW', quote), mockCompany);
  assert.deepEqual(demo.demoCompany(demoSymbol, 2026).analysts, demoCompany.analysts);
  for (const company of [demoCompany, mockCompany]) {
    for (const points of [company.analysts.history, company.analysts.historyMonthly]) {
      assert.equal(points.at(-1).price, company.valuation.price);
      assert.equal(points.at(-1).target, company.analysts.summary.targetMean);
      jagged(points.map(point => point.price));
      jagged(points.map(point => point.target));
    }
  }
});

test('intraday answer validation thins evenly and retains the latest bar and minor-unit currency', () => {
  const raw = demo.demoIntraday('DEMO500 Index', Date.parse('2026-12-10T18:00:00Z'));
  const start = Date.parse(raw.session + 'T00:00:00Z');
  const points = Array.from({ length: 180 }, (_, i) => ({ t: new Date(start + i * 300_000).toISOString(), close: 5100 + i }));
  const parsed = m.intraday.parseIntradayAnswer({ intraday: { ...raw, currency: 'GBp', points: [...points].reverse() } });
  assert.equal(parsed.currency, 'GBp');
  assert.equal(parsed.points.length, 120);
  assert.equal(parsed.points[0].t, points[0].t);
  assert.equal(parsed.points.at(-1).t, points.at(-1).t);
});
const pageLimits = (() => {
  const exports = {};
  const text = m.imports['./text'];
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/page-limits.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports, TextEncoder, structuredClone, require: () => text });
  return exports;
})();

test('parse: a valid answer passes unchanged; malformed fields are dropped, never shown', () => {
  const fbkm = plain(demo.demoCompany('FBKM US Equity'));
  assert.deepEqual(plain(co.parseCompanyView(fbkm)), fbkm);
  assert.deepEqual(plain(co.parseCompanyAnswer({ company: fbkm })), fbkm);
  const messy = {
    symbol: 'ZZZ US Equity', source: 'Bloomberg', asOf: '2026-12-10T08:00:00Z', units: 'millions', name: 'Invented\u0007 Corp\n',
    currency: 'usd', fiscalYearEndMonth: 13, lastFiscalYear: 2026, nextEarnings: '2027-2-3', lastReportedPeriod: '2026-09-30',
    valuation: { price: '12.5', sharesM: 100, netDebtM: -20, tevM: null },
    forward: [{ label: 'NTM', period: '1BF', eps: 1.2, pe: 'x' }, { period: '1CY', eps: 1 }, { label: 'x'.repeat(13), period: '2CY' }],
    quarters: [{ label: '2026Q1', estimate: 0.3, actual: 0.31, basis: 'weird' }, { label: '2026Q2', estimate: 0.32, basis: 'gaap' }],
    annual: [{ label: 'FY2026', fiscalYear: 2026, kind: 'actual', revenueM: 900 }, { label: 'FY2025', fiscalYear: 2025, kind: 'actual', eps: 1 },
      { label: 'FY2027', fiscalYear: 2027, kind: 'forecast', eps: 2 }, { label: 'FY2028', fiscalYear: 2028.5, kind: 'estimate' }],
    ltm: { revenueM: 'n/a' },
    segments: { revenue: { periods: ['FY2025', 'FY2026'], series: [{ name: 'A', values: [1, 'x', 3] }, { name: 'Empty', values: [null, null] }, { values: [1, 2] }] },
      ebit: { periods: ['FY2025', 42], series: [{ name: 'A', values: [1, 2] }] } },
  };
  const view = plain(co.parseCompanyView(messy));
  assert.equal(view.name, 'Invented Corp');
  for (const key of ['currency', 'fiscalYearEndMonth', 'nextEarnings', 'ltm']) assert.ok(!(key in view), key);
  assert.equal(view.lastReportedPeriod, '2026-09-30');
  assert.deepEqual(view.valuation, { sharesM: 100, netDebtM: -20 });
  assert.deepEqual(view.forward, [{ label: 'NTM', period: '1BF', eps: 1.2 }]);
  assert.deepEqual(view.quarters, [{ label: '2026Q1', estimate: 0.3, actual: 0.31 }, { label: '2026Q2', estimate: 0.32, basis: 'gaap' }]);
  // Oldest first; a wrong kind or a fractional year is dropped.
  assert.deepEqual(view.annual.map(y => y.label), ['FY2025', 'FY2026']);
  // One value per period: malformed values are null; an all-empty or unnamed series is dropped; a bad period drops the set.
  assert.deepEqual(view.segments, { revenue: { periods: ['FY2025', 'FY2026'], series: [{ name: 'A', values: [1, null] }] } });
  assert.equal(co.parseCompanyView({ ...messy, currency: 'GBp' }).currency, 'GBp', "Bloomberg's minor-unit spelling");
  // Unusable: no symbol, source or time, or a unit other than millions.
  for (const broken of [{ ...messy, units: 'thousands' }, { ...messy, units: undefined }, { ...messy, symbol: '' }, { ...messy, source: 7 },
    { ...messy, asOf: 'yesterday' }, null, [], 'x']) assert.throws(() => co.parseCompanyView(broken), /bad data/);
  assert.throws(() => co.parseCompanyAnswer({}), /bad data/);
  // A kept view (the provider failed just now): the footer says it is old and why.
  const kept = co.parseCompanyAnswer({ company: fbkm, stale: { error: 'terminal-offline' } });
  assert.deepEqual(plain(kept.stale), { error: 'terminal-offline' });
  inLang('en', () => assert.match(co.companySource(kept, 'bloomberg'), /^Source Demo data · data .* · delay per Terminal entitlement · old: Bloomberg Terminal not running$/));
  assert.equal(co.parseCompanyAnswer({ company: fbkm, stale: 'x' }).stale, undefined);
  // Over-long arrays are cut: at most 12 forward rows.
  assert.equal(co.parseCompanyView({ ...messy, forward: Array.from({ length: 40 }, (_, i) => ({ label: `CY${i}`, period: `${i}CY` })) }).forward.length, 12);
});

test("numbers in his workbooks' style: millions with separators, brackets, the currency's mark, multiples, n.m.", () => {
  inLang('en', () => {
    assert.deepEqual([co.amountM(-3505), co.amountM(41700), co.amountM(0), co.amountM(4.2), co.amountM(-0.4), co.amountM(undefined)],
      ['(3,505)', '41,700', '0', '4.2', '(0.4)', '-']);
    assert.deepEqual([co.epsText(4.9, 'USD'), co.epsText(-0.38, 'USD'), co.epsText(1.35, 'HKD'), co.epsText(0.48, 'GBP'), co.epsText(2, 'CHF'), co.epsText(1)],
      ['$4.90', '($0.38)', 'HK$1.35', '£0.48', 'CHF 2.00', '1.00']);
    assert.deepEqual([co.multipleText(13.47), co.multipleText(9.5), co.multipleText(-5), co.multipleText(1500), co.multipleText(undefined, -0.2), co.multipleText(undefined)],
      ['13.5x', '9.5x', 'n.m.', 'n.m.', 'n.m.', '-']);
    assert.deepEqual([co.sharesM(317.35), co.sharesM(42.125)], ['317', '42.13']);
    assert.deepEqual([co.shortPeriod('FY2022'), co.shortPeriod('2026Q1'), co.shortPeriod('LTM')], ['FY22', '26Q1', 'LTM']);
    assert.equal(co.monthName(1), 'Jan');
  });
  inLang('de', () => {
    assert.deepEqual([co.amountM(-3505), co.epsText(4.9, 'USD'), co.multipleText(13.47)], ['(3.505)', '$4,90', '13,5x']);
  });
});

test('page models: valuation sum, forward multiples, quarters with beat and miss, fiscal years A/E and LTM, charts', () => {
  inLang('en', () => {
    const fbkm = view('FBKM US Equity');
    const valuation = co.valuationTable(fbkm);
    assert.deepEqual(plain(valuation.rows.map(r => r.cells.map(c => c.text))),
      [['Shares (m)', '317'], ['x Price', '131.40'], ['= Mkt cap', '41,700'], ['(-) Net cash', '(2,450)'], ['= TEV', '39,250']]);
    assert.deepEqual(plain(valuation.rows.map(r => !!r.rule)), [false, false, true, false, true]);
    // Missing totals are worked out from the parts.
    const parts = co.valuationTable({ ...fbkm, valuation: { price: 10, sharesM: 50, netDebtM: 120 } });
    assert.deepEqual(plain(parts.rows.map(r => r.cells[1].text)), ['50.00', '10.00', '500', '120', '620']);
    assert.equal(parts.rows[3].cells[0].text, '(+) Net debt');
    const forward = co.forwardTable(fbkm);
    assert.deepEqual(plain(forward.columns.map(c => c.label)), ['', 'EPS', 'P/E', 'Analysts']);
    assert.deepEqual(plain(forward.rows[0].cells.map(c => c.text)), ['NTM', '$6.48', '20.3x', '38']);
    // Bloomberg leaves the analyst count blank under the 1BF and CY overrides: no empty column.
    const noCounts = co.forwardTable({ ...fbkm, forward: fbkm.forward.map(({ analysts, ...row }) => row) });
    assert.deepEqual(plain(noCounts.columns.map(c => c.label)), ['', 'EPS', 'P/E']);
    const quarters = co.quarterTable(fbkm);
    assert.equal(quarters.title, 'Quarterly EPS (adjusted)');
    assert.deepEqual(plain(quarters.rows.map(r => r.cells[3].tone ?? '')), ['beat', 'beat', 'miss', 'beat', 'beat', 'beat', 'miss', '']);
    assert.deepEqual(plain(quarters.rows[2].cells.map(c => c.text).slice(1)), ['$1.29', '$1.26', '($0.03)']);
    assert.equal(quarters.rows[7].estimate, true);
    assert.deepEqual(plain(quarters.rows[7].cells.map(c => c.text).slice(1)), ['$1.59', '-', '-']);
    assert.equal(co.quarterTable(view('RLCD US Equity')).title, 'Quarterly EPS (GAAP)');
    // A GAAP actual without the bridge's surprise is no beat or miss: not worked out against an adjusted estimate.
    const gaap = co.quarterTable({ ...fbkm, quarters: [{ label: '2026Q1', estimate: 1, actual: 0.9, basis: 'gaap' }] });
    assert.deepEqual(plain(gaap.rows[0].cells[3]), { text: '-' });
    const years = co.yearTable(fbkm);
    assert.deepEqual(plain(years.columns.map(c => c.label)), ['', 'A/E', 'Revenue', 'EBIT', 'EPS']);
    assert.equal(years.rows.map(r => r.cells[1].text).join(''), 'AAAAAEEEEE');
    assert.deepEqual(plain(years.rows.at(-1).cells.map(c => c.text)), ['LTM', '', '7,660', '2,175', '$5.66']);
    assert.equal(years.rows.at(-1).rule, true);
    const eps = co.epsChart(fbkm), ebit = co.ebitChart(fbkm);
    assert.equal(eps.points.map(p => p.kind[0]).join(''), 'aaaaaeeeee');
    const reported = fbkm.annual.filter(y => y.kind === 'actual').map(y => `FY${String(y.fiscalYear).slice(2)}`);
    assert.deepEqual(plain(ebit.points.map(p => p.short)), [...reported, 'LTM'], 'GAAP EBIT: the reported years and LTM, no estimates');
    assert.equal(ebit.points.at(-1).kind, 'ltm');
    assert.deepEqual(plain(co.chartDomain(co.epsChart(view('RLCD US Equity')))), [-1.42, 0.81]);
  });
});

test('segments: more than six fold into Other; columns stack gains up and losses down; the legend shows the latest period', () => {
  inLang('en', () => {
    const base = view('RLCD US Equity');
    const seven = { periods: ['FY2025', 'FY2026'], series: Array.from({ length: 8 }, (_, i) => ({ name: `S${i}`, values: [i + 1, i === 7 ? null : -(i + 1)] })) };
    const chart = co.segmentChart({ ...base, segments: { revenue: seven } }, 'revenue');
    assert.deepEqual(plain(chart.series.map(s => s.name)), ['S0', 'S1', 'S2', 'S3', 'S4', 'Other']);
    assert.deepEqual(plain(chart.series.at(-1).values), [6 + 7 + 8, -(6 + 7)]);
    const ebit = co.segmentChart(base, 'ebit');
    assert.equal(ebit.title, 'EBIT by segment (USD m)');
    assert.equal(ebit.latest, 4);
    assert.deepEqual(plain(ebit.latestText), ['40', '520', '190', '(1,390)']);
    assert.deepEqual(plain(ebit.totalText), ['(2,480)', '(2,190)', '(1,760)', '(1,120)', '(640)']);
    const [first] = co.stackColumns(ebit);
    assert.deepEqual(plain(first), { top: 90, bottom: -2570, pieces: [
      { series: 0, from: 0, to: -420, value: -420 }, { series: 1, from: -420, to: -1730, value: -1310 },
      { series: 2, from: 0, to: 90, value: 90 }, { series: 3, from: -1730, to: -2570, value: -840 }] });
    // A trailing period with no values: the legend reads the one before.
    const gap = co.segmentChart({ ...base, segments: { revenue: { periods: ['FY2025', 'FY2026'], series: [{ name: 'A', values: [5, null] }] } } }, 'revenue');
    assert.equal(gap.latest, 0);
    // Without EBIT by segment (Bloomberg had none for some tickers) that page is left out; Demo equities include ANR (second-to-last) and Analysts broker list (last).
    assert.equal(co.companyPages(view('FBKM US Equity')).length, 9);
    assert.equal(co.companyPages({ ...base, segments: { revenue: base.segments.revenue } }).length, 8);
    assert.equal(co.companyPages({ ...base, analysts: undefined }).length, 7, 'without analysts, no ANR or broker page');
    assert.equal(co.companyPages({ symbol: 'X', source: 'Demo data', asOf: base.asOf, units: 'millions' }).length, 1, 'the overview always');
  });
});

test('Demo data: every invented equity has a complete, self-consistent company view; the index and unknown tickers do not', () => {
  const year = new Date().getUTCFullYear();
  for (const symbol of EQUITIES) {
    const raw = demo.demoCompany(symbol), v = view(symbol);
    assert.deepEqual(plain(v), plain(raw), `${symbol}: passes the parser unchanged`);
    assert.equal(v.source, 'Demo data');
    assert.match(v.delayNote, /not market data/);
    // Ten fiscal years: five reported, five estimated, consecutive, ending at the last reported year.
    assert.equal(v.annual.length, 10, symbol);
    assert.equal(v.annual.map(y => y.kind[0]).join(''), 'aaaaaeeeee', symbol);
    v.annual.forEach((y, i) => { assert.equal(y.fiscalYear, v.annual[0].fiscalYear + i); assert.equal(y.label, `FY${y.fiscalYear}`); });
    assert.equal(v.annual[4].fiscalYear, v.lastFiscalYear, symbol);
    for (const y of v.annual) for (const key of ['revenueM', 'ebitM', 'eps']) assert.equal(typeof y[key], 'number', `${symbol} ${y.label} ${key}`);
    // Eight quarters, Q1 of the last year to Q4 of the next; reported ones first, at least one still an estimate.
    assert.deepEqual(plain(v.quarters.map(q => q.label)), [0, 1].flatMap(k => [1, 2, 3, 4].map(q => `${v.lastFiscalYear + k}Q${q}`)), symbol);
    const reported = v.quarters.filter(q => q.actual !== undefined).length;
    assert.ok(reported >= 4 && reported < 8, symbol);
    assert.ok(v.quarters.slice(0, reported).every(q => typeof q.actual === 'number' && Math.abs(q.surprise - (q.actual - q.estimate)) < 0.006), symbol);
    // NTM and the six calendar years from this one; a P/E only on a profit, and then price / EPS.
    assert.deepEqual(plain(v.forward.map(f => f.label)), ['NTM', ...[0, 1, 2, 3, 4, 5].map(i => `CY${year + i}`)], symbol);
    for (const f of v.forward) assert.ok(f.eps > 0 ? Math.abs(f.pe - v.valuation.price / f.eps) < 0.01 : f.pe === undefined, `${symbol} ${f.label}`);
    // Shares x price = market cap; + net debt = TEV.
    const val = v.valuation;
    assert.ok(Math.abs(val.marketCapM - val.sharesM * val.price) < 1.5, symbol);
    assert.equal(val.tevM, val.marketCapM + val.netDebtM, symbol);
    // Segments add up to the reported years' revenue and EBIT.
    const actual = v.annual.filter(y => y.kind === 'actual');
    for (const [kind, field] of [['revenue', 'revenueM'], ['ebit', 'ebitM']]) {
      const seg = v.segments[kind];
      assert.deepEqual(plain(seg.periods), plain(actual.map(y => y.label)), `${symbol} ${kind}`);
      seg.periods.forEach((_, p) => assert.equal(seg.series.reduce((sum, s) => sum + s.values[p], 0), actual[p][field], `${symbol} ${kind} ${seg.periods[p]}`));
    }
    assert.match(v.nextEarnings, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(v.nextEarnings > `${year}-12-31`, `${symbol}: next earnings in the coming year`);
  }
  // The two written out by hand: a profitable grower (a negative Corporate line) and a loss-maker with losing segments.
  const fbkm = view('FBKM US Equity'), rlcd = view('RLCD US Equity');
  assert.ok(fbkm.annual.every(y => y.eps > 0) && fbkm.segments.ebit.series.some(s => s.values.every(v => v < 0)));
  assert.equal(fbkm.fiscalYearEndMonth, 1);
  assert.ok(rlcd.annual.filter(y => y.kind === 'actual').every(y => y.eps < 0 && y.ebitM < 0));
  assert.ok(rlcd.segments.ebit.series.filter(s => s.values.some(v => v < 0)).length >= 3);
  assert.ok(rlcd.forward.slice(0, 3).every(f => f.pe === undefined), 'no P/E on a loss');
  // The route: the provider says company: true; the index has none; unknown and malformed tickers are named.
  const call = symbol => demo.demoMarkets('GET', '/api/markets/company', new URLSearchParams({ symbol }), {});
  assert.equal(call('fbkm us').company.symbol, 'FBKM US Equity');
  assert.throws(() => call('demo500 index'), /no data/);
  assert.throws(() => call('nope'), /unknown symbol/);
  assert.throws(() => call('<x>'), /bad symbol/);
  assert.equal(demo.DEMO_MARKETS_PROVIDER.company, true);
  assert.equal(demo.demoMarkets('GET', '/api/markets/settings', new URLSearchParams(), {}).providers[0].company, true);
  // The quote detail agrees with the company view: FY1 is the year after the last reported one, in its year-end month.
  const detail = demo.demoMarkets('GET', '/api/markets/detail', new URLSearchParams({ symbol: 'FBKM US Equity' }), {});
  assert.equal(detail.estimates.years[0].period, `${fbkm.lastFiscalYear + 1}-01`);
  assert.equal(detail.estimates.years[0].eps, fbkm.annual[5].eps);
  const loss = demo.demoMarkets('GET', '/api/markets/detail', new URLSearchParams({ symbol: 'RLCD US Equity' }), {});
  assert.ok(!('pe' in loss.estimates.years[0]), 'no P/E on a loss in the detail either');
  assert.equal(co.companyCandidate('DEMO500 Index'), false);
  assert.equal(co.companyCandidate('FBKM US Equity'), true);
  assert.equal(co.mayOfferCompany('demo', [demo.DEMO_MARKETS_PROVIDER]), true);
  assert.equal(co.mayOfferCompany('bloomberg', [{ id: 'bloomberg' }]), true);
  assert.equal(co.mayOfferCompany('bloomberg', [{ id: 'bloomberg', company: false }]), false);
  assert.equal(co.mayOfferCompany('twelve-data', []), false);
});

test('glasses: every page fits a monospace font no larger than the reader font, in all nine languages; four 288x144 tiles', () => {
  const READER_FONTS = ['scientifica', 'gohu', 'terminus', 'fixed', 'departure', 'fixed14', 'ttyp15', 'helv17', 'galmuri11'];
  const height = font => fine.fontHeight(font);
  const report = [];
  for (const lang of LANGS) inLang(lang, () => {
    for (const symbol of EQUITIES) {
      const v = view(symbol);
      const pages = co.companyPages(v), footer = co.companySource(v, 'demo');
      assert.equal(pages.length, 9, `${lang} ${symbol}`);
      assert.equal(pages.at(-2).kind, 'anr', `${lang} ${symbol} second-to-last page is ANR`);
      assert.equal(pages.at(-1).kind, 'analysts', `${lang} ${symbol} last page is Analysts broker list`);
      for (const reader of READER_FONTS) {
        pages.forEach((page, i) => {
          const pFooter = glasses.tickerCompanyFooter(pages, i, footer);
          const font = glasses.companyPageFont(page, reader, pFooter);
          assert.ok(glasses.companyPageFits(page, font, pFooter), `${lang} ${symbol} page ${i + 1} in ${reader}: nothing fits (${font})`);
          assert.ok(height(font) <= Math.max(height(reader), 11), `${lang} ${symbol} page ${i + 1}: ${font} larger than ${reader}`);
          if (reader === 'ttyp15' && font !== 'ttyp15') report.push(`${lang} ${symbol} p${i + 1} ${font}`);
        });
      }
      // Draw every page in the default reader font: four tiles of the SDK's largest image, bytes 0-255, something lit.
      // A character missing from the pixel fonts would reach the canvas fallback, which this VM has no document for.
      pages.forEach((page, i) => {
        const tiles = glasses.renderCompanyPage(page, 'terminus', 15, i, pages.length, glasses.tickerCompanyFooter(pages, i, footer));
        assert.equal(tiles.length, 4);
        for (const tile of tiles) assert.equal(tile.length, 288 * 144);
        assert.ok(tiles.some(tile => tile.some(v => v > 0)), `${lang} ${symbol} page ${i + 1} lit`);
        assert.ok(tiles.every(tile => tile.every(v => Number.isInteger(v) && v >= 0 && v <= 255)));
      });
    }
  });
  // The tiles are the reader's: within the SDK's image limits.
  for (const tile of fine.FINE_TILES) {
    assert.ok(tile.width >= pageLimits.PAGE_LIMITS.imageWidth[0] && tile.width <= pageLimits.PAGE_LIMITS.imageWidth[1]);
    assert.ok(tile.height >= pageLimits.PAGE_LIMITS.imageHeight[0] && tile.height <= pageLimits.PAGE_LIMITS.imageHeight[1]);
  }
  if (process.env.REPORT === '1') console.log(report.join('\n'));
});

test('glasses: the footer names source, data time and delay on as many rows as it needs, never cut', () => {
  for (const lang of LANGS) inLang(lang, () => {
    const v = view('RLCD US Equity');
    const footer = co.companySource(v, 'demo');
    assert.ok(footer.includes('Demo data') && footer.includes(v.delayNote));
    for (const font of ['terminus', 'ttyp15']) {
      const lines = glasses.wrapFooter(footer, font);
      assert.equal(lines.join('').replace(/ · /g, ''), footer.replace(/ · /g, ''), `${lang} ${font}: nothing lost`);
      assert.ok(lines.every(line => fine.fineCells(line, font) * fine.unitOf(font) <= 568), `${lang} ${font}`);
    }
  });
});

test('nine languages: every company-view string exists, keeps its placeholders, fits the glasses menu and holds its link', () => {
  const en = readFileSync(new URL('../app/src/i18n/en.ts', import.meta.url), 'utf8');
  const keys = [...en.matchAll(/^ {2}(marketsCo\w+|marketsTwelveTerms\w*):/gm)].map(match => match[1]);
  assert.ok(keys.length >= 30, `${keys.length} keys`);
  // No placeholder about what a source lacks (Eugene, 2026-12-10): those strings are gone from every language.
  for (const gone of ['marketsNeedBloomberg', 'marketsCoNeedsProvider', 'marketsCoOldBridge', 'marketsCoNoData']) assert.ok(!en.includes(`  ${gone}:`), gone);
  for (const lang of LANGS) {
    const dictionary = i18n.dictionaryFor(lang);
    for (const key of keys) {
      assert.equal(typeof dictionary[key], 'string', `${lang} ${key}`);
      assert.ok(dictionary[key].trim(), `${lang} ${key} empty`);
      const holes = value => [...value.matchAll(/\{\d\}/g)].map(h => h[0]).sort().join();
      assert.equal(holes(dictionary[key]), holes(i18n.dictionaryFor('en')[key]), `${lang} ${key} placeholders`);
    }
    // The long-press menu rows: at most 32 UTF-8 bytes (page-limits.ts).
    assert.ok(new TextEncoder().encode(dictionary.marketsCoDetail).length <= 32, `${lang} menu row`);
    assert.ok(new TextEncoder().encode(dictionary.marketsCoAnrPeriodMenu.replace('{0}', dictionary.marketsCoAnr2y)).length <= 32, `${lang} ANR period menu row`);
    assert.ok(dictionary.marketsTwelveTerms.includes(dictionary.marketsTwelveTermsLink), `${lang}: the linked words are in the sentence`);
  }
});

// The phone panel and card on the real page (app/index.html in linkedom).
const settle = async () => { for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve)); };
function page() { return parseHTML(readFileSync(new URL('../app/index.html', import.meta.url), 'utf8')).document; }

test('phone panel: the same sections, SVG charts with values on the bars, hollow estimates, legends and the numbers table', () => {
  inLang('en', () => {
    const document = page();
    const panel = phoneCompany.renderCompanyPanel(document, view('FBKM US Equity'), 'demo', 312);
    const headings = Array.from(panel.querySelectorAll('h5'), h => h.textContent);
    assert.deepEqual(headings, ['Valuation (USD m)', 'Forward multiples', 'Quarterly EPS (adjusted)', 'Fiscal years (USD m)', 'EPS (USD)',
      'GAAP EBIT (USD m)', 'Revenue by segment (USD m)', 'EBIT by segment (USD m)', 'Analysts']);
    assert.ok(panel.querySelector('.cv-anr-stats'), 'phone panel renders ANR stats table');
    assert.ok(panel.querySelector('.cv-anr-svg'), 'phone panel renders ANR chart SVG');
    assert.equal(panel.querySelectorAll('.cv-anr-periods button').length, 4, 'phone ANR has 6M / 1Y / 2Y / 5Y chips');
    assert.equal(panel.querySelectorAll('.cv-brokers-table tbody tr').length, 16, 'phone broker table shows all kept rows');
    assert.match(panel.querySelector('.cv-brokers-meta').textContent, /16 of 25, newest first/);
    assert.match(panel.querySelector('.cv-facts').textContent, /^Next earnings \d+ Feb \d{4} · FY ends Jan · Last FY FY\d{4} · USD millions$/);
    const svgs = [...panel.querySelectorAll('figure.cv-chart svg')];
    assert.equal(svgs.length, 4);
    for (const svg of svgs) {
      assert.equal(svg.getAttribute('role'), 'img');
      assert.match(svg.getAttribute('aria-label'), /:/);
      assert.equal(svg.getAttribute('viewBox'), '0 0 312 196');
      // Text sizes come from the page's CSS (four sizes only), never an attribute here.
      assert.ok([...svg.querySelectorAll('text')].every(t => !t.getAttribute('font-size')));
    }
    const [eps] = svgs;
    assert.equal(eps.querySelectorAll('path.cv-bar').length, 10);
    assert.equal(eps.querySelectorAll('path.cv-bar-est').length, 5, 'estimates hollow');
    // A label never runs into its neighbour: at 312 px (a 360 px phone) ten bars leave 31 px each, so the labels drop the
    // currency's mark (the title names it) and go on every other bar, the latest included; at 364 px (412) on every
    // bar without the mark; on a wide card with it.
    const labels = width => Array.from(phoneCompany.renderCompanyPanel(document, view('FBKM US Equity'), 'demo', width).querySelector('svg')
      .querySelectorAll('text.cv-val'), t => t.textContent);
    assert.deepEqual(labels(312), ['1.06', '4.19', '5.86', '7.47', '8.85']);
    assert.deepEqual(labels(364), ['1.86', '1.06', '2.92', '4.19', '4.93', '5.86', '6.62', '7.47', '8.17', '8.85']);
    assert.equal(labels(640)[0], '$1.86');
    const periods = [...eps.querySelectorAll('text.cv-tick')].map(node => node.textContent);
    const yy = String(view('FBKM US Equity').annual.at(-1).fiscalYear).slice(2);
    assert.ok(periods.length >= 2 && periods.length <= 10, 'period labels stay on the axis without a pile-up');
    assert.ok(periods.at(-1) === `FY${yy}` || periods.at(-1) === yy, periods.join(' '));
    assert.ok([...eps.querySelectorAll('path')].every(path => path.querySelector('title')), 'every bar names its period and value');
    assert.deepEqual([...panel.querySelectorAll('figure')[0].querySelectorAll('.cv-legend li')].map(li => li.textContent), ['Actual', 'Estimate']);
    // Segments: a legend row per segment (top of the stack first) with the latest value, then the total; a numbers table.
    const revenue = panel.querySelectorAll('figure')[2];
    assert.deepEqual([...revenue.querySelectorAll('.cv-legend-rows li')].map(li => li.textContent),
      [`FY${view('FBKM US Equity').lastFiscalYear}`, 'Services300', 'Software840', 'Test & measurement1,530', 'Semiconductors4,120', 'Total6,790']);
    assert.equal(revenue.querySelectorAll('path.cv-seg').length, 20);
    const numbers = revenue.querySelector('details.cv-numbers table');
    assert.equal(numbers.querySelectorAll('tbody tr').length, 5);
    assert.match(panel.querySelector('.cv-source').textContent, /^Source Demo data · data .* · Invented sample prices/);
    // The loss-maker: EBIT bars below zero with bracketed labels; net marks where a column has gains and losses.
    const rlcd = phoneCompany.renderCompanyPanel(document, view('RLCD US Equity'), 'demo', 412 - 48);
    const ebitFig = rlcd.querySelectorAll('figure')[3];
    assert.ok(ebitFig.querySelectorAll('line.cv-net').length >= 4);
    assert.ok([...rlcd.querySelectorAll('figure')[1].querySelectorAll('text.cv-val')].every(t => /^\(/.test(t.textContent)));
    assert.match(rlcd.querySelector('.cv-pair').textContent, /n\.m\./);
  });
});

function phoneCard({ provider = 'demo', companyFlag = true, saveKey = false } = {}) {
  const document = page();
  const card = m.load('phone-markets.ts', { document });
  const opened = [];
  const call = (path, query = {}, body = {}) => demo.demoMarkets(path.split(' ')[0], path.split(' ')[1], new URLSearchParams(query), body);
  const info = { ...demo.DEMO_MARKETS_PROVIDER, id: provider, ...(companyFlag ? {} : { company: undefined }) };
  const calls = [];
  const source = {
    settings: async () => ({ ...call('GET /api/markets/settings'), provider, providers: [info] }),
    saveSettings: async change => call('POST /api/markets/settings', {}, change),
    quotes: async () => ({ ...call('GET /api/markets/quotes'), provider }),
    // Twelve Data's detail is the quote alone (app/src/markets-twelve-data.ts).
    detail: async symbol => {
      calls.push(['detail', symbol]);
      const answer = { ...call('GET /api/markets/detail', { symbol }), provider };
      if (provider === 'twelve-data') delete answer.estimates;
      return answer;
    },
    company: !companyFlag ? undefined : async symbol => {
      calls.push(['company', symbol]);
      return co.parseCompanyAnswer(plain(call('GET /api/markets/company', { symbol })));
    },
  };
  const phone = card.createPhoneMarkets({ offered: () => true, source: () => source, changed() {}, openOnGlasses: symbol => { opened.push(symbol); },
    ...(saveKey && { saveKey: async () => {}, keySaved: () => false }) }, document);
  const row = symbol => [...document.querySelectorAll('#markets-list .mkt-row')].find(r => r.querySelector('strong').textContent === symbol);
  return { document, phone, opened, calls, row, tap: async symbol => { row(symbol).querySelector('.mkt-open').dispatchEvent(new document.defaultView.Event('click')); await settle(); } };
}

test('phone tap on a ticker: the glasses open it and the phone shows its sections under the row; a second tap closes them', async () => {
  await inLangAsync('en', async () => {
    const { document, phone, opened, calls, row, tap } = phoneCard();
    phone.render(true);
    await settle();
    const button = row('FBKM US').querySelector('.mkt-open');
    assert.equal(button.getAttribute('aria-expanded'), 'false');
    assert.ok(!button.querySelector('.chev'), 'no chevron: at 360 px it broke tickers mid-word');
    await tap('FBKM US');
    assert.deepEqual(calls, [['company', 'FBKM US Equity']]);
    assert.deepEqual(opened, ['FBKM US Equity']);
    assert.equal(row('FBKM US').querySelector('.mkt-open').getAttribute('aria-expanded'), 'true');
    const panel = document.getElementById('mkt-co-fbkm-us-equity');
    assert.ok(panel && panel.previousElementSibling === row('FBKM US'), 'the sections sit under the row');
    assert.equal(panel.getAttribute('aria-label'), 'Company view: FBKM US');
    assert.equal(panel.querySelectorAll('figure.cv-chart svg').length, 4);
    assert.ok(panel.querySelector('.cv-anr-svg'));
    // A watchlist refresh from the glasses keeps the drawn panel and the open table.
    panel.querySelector('details').open = true;
    phone.showQuotes({ answer: demo.demoMarkets('GET', '/api/markets/quotes', new URLSearchParams(), {}) });
    assert.equal(document.getElementById('mkt-co-fbkm-us-equity'), panel);
    // Another ticker: one open at a time; tapping it again closes it (the glasses stay where they are).
    await tap('RLCD US');
    assert.deepEqual(opened, ['FBKM US Equity', 'RLCD US Equity']);
    assert.equal(document.getElementById('mkt-co-fbkm-us-equity'), null);
    assert.ok(document.getElementById('mkt-co-rlcd-us-equity'));
    await tap('RLCD US');
    assert.equal(opened.length, 2);
    assert.equal(document.getElementById('mkt-co-rlcd-us-equity'), null);
    assert.equal(row('RLCD US').querySelector('.mkt-open').getAttribute('aria-expanded'), 'false');
    await tap('RLCD US');
    assert.deepEqual(calls.slice(1), Array(2).fill(['company', 'RLCD US Equity']), 'reopening reads the ticker again');
    document.getElementById('markets-refresh').dispatchEvent(new document.defaultView.Event('click'));
    await settle();
    assert.deepEqual(calls.slice(1), Array(3).fill(['company', 'RLCD US Equity']), 'phone Refresh also reads the open ticker');
    // The index: no company behind it; the phone shows its quote detail, as the glasses' detail page does.
    await tap('DEMO500 Index');
    assert.equal(opened.at(-1), 'DEMO500 Index');
    const quote = document.getElementById('mkt-co-demo500-index');
    assert.ok(quote.classList.contains('cv-quote') && !quote.querySelector('svg'));
    assert.match(quote.textContent, /^Intraday unavailable: no data/);
    assert.match(quote.textContent, /5,123\.40 USD/);
    // The glasses opened a security themselves: the phone opens the same one.
    phone.showSecurity('WWIM LN Equity');
    await settle();
    assert.ok(document.getElementById('mkt-co-wwim-ln-equity').querySelector('svg'));
  });
});

// Eugene, 2026-12-10: "consensus data is pretty much bloomberg only ... we don't need the consensus data screens when ppl
// don't have bbg". A source without company: true shows the quote detail only, with no line about what it lacks.
test('phone tap without a company view: Twelve Data shows the quote alone, an older bridge its detail; the glasses still open it', async () => {
  for (const lang of LANGS) await inLangAsync(lang, async () => {
    const twelve = phoneCard({ provider: 'twelve-data', companyFlag: false });
    twelve.phone.render(true);
    await settle();
    await twelve.tap('FBKM US');
    assert.deepEqual(twelve.opened, ['FBKM US Equity']);
    assert.deepEqual(plain(twelve.calls), [['detail', 'FBKM US Equity']], 'no company request for Twelve Data');
    const quote = twelve.document.getElementById('mkt-co-fbkm-us-equity');
    assert.ok(quote.classList.contains('cv-quote') && !quote.querySelector('svg, table'));
    assert.ok(quote.textContent.includes('131'), `${lang}: the price`);
    assert.doesNotMatch(quote.textContent, /Bloomberg|EPS|P\/E/, `${lang}: no estimates and no placeholder`);
    assert.ok(!quote.textContent.includes(i18n.t('marketsConsensus')));
    // A Bloomberg bridge from before the company view: its detail page (consensus included), no update notice.
    const old = phoneCard({ provider: 'bloomberg', companyFlag: false });
    old.phone.render(true);
    await settle();
    await old.tap('FBKM US');
    assert.match(old.document.getElementById('mkt-co-fbkm-us-equity').textContent, /EPS/);
  });
});

test('a failed company refresh keeps the original view, source time and error without fetching quote detail', async () => {
  const old = co.parseCompanyAnswer(plain(demo.demoMarkets('GET', '/api/markets/company', new URLSearchParams({ symbol: 'FBKM US Equity' }), {})));
  let calls = 0;
  const source = {
    company: async () => { calls++; throw new Error('terminal-offline'); },
    detail: async () => { assert.fail('an available company view should stay open'); },
  };
  const result = await co.readMarketSecurity(source, old.symbol, 'demo', true, { view: old });
  assert.equal(calls, 1);
  assert.equal(result.view.asOf, old.asOf);
  assert.equal(result.view.stale.error, 'terminal-offline');
  assert.match(co.companySource(result.view, 'demo'), /old: Bloomberg Terminal not running/);
});

test('terms line: one note at the foot of Settings > Markets in all nine languages, both providers linked, no overflow at 360 px', async () => {
  const chars = hdMonoChars();
  const roboto = JSON.parse(readFileSync(new URL('./fixtures/roboto-advances.json', import.meta.url), 'utf8'));
  const rows = [];
  for (const lang of LANGS) await inLangAsync(lang, async () => {
    const { document, phone } = phoneCard({ provider: 'twelve-data', companyFlag: false, saveKey: true });
    phone.render(true, true);
    await settle();
    // No plan, limit or per-provider terms text in the card (Eugene, 2026-12-11): one line names both terms.
    assert.equal(document.getElementById('markets-terms'), null);
    const terms = document.getElementById('markets-own-keys');
    assert.equal(terms.textContent, i18n.t('marketsOwnKeysNote'));
    const links = [...terms.querySelectorAll('button[data-external-url]')];
    assert.deepEqual(links.map(link => link.dataset.externalUrl), ['https://twelvedata.com/terms', 'https://site.financialmodelingprep.com/terms-of-service']);
    assert.deepEqual(links.map(link => link.textContent), [i18n.t('marketsTwelveTermsLink'), i18n.t('marketsFmpTermsLink')]);
    assert.ok(links.every(link => link.type === 'button'));
    // The note's text size is --s1 (12 px); the card's inner width at 360 px is 312 px. No word is wider (nothing
    // overflows), and the sentence wraps to the rows below, as every note on the card does.
    const sentence = i18n.t('marketsOwnKeysNote');
    for (const viewport of [360, 412]) {
      const inner = viewport - 48;
      const words = /[぀-ヿ一-鿿]/.test(sentence) ? [...sentence] : sentence.split(' ');
      let lines = 1, line = 0;
      for (const word of words) {
        const w = monoWidth(word, 12, chars, roboto), space = monoWidth(' ', 12, chars, roboto);
        assert.ok(w <= inner, `${lang}: '${word}' wider than ${inner} px`);
        if (line && line + space + w > inner) { lines++; line = w; } else line += (line ? space : 0) + w;
      }
      rows.push(`${viewport} ${lang.padEnd(8)} ${lines} rows`);
      assert.ok(lines <= 3, `${lang} at ${viewport} px: ${lines} rows`);
    }
  });
  if (process.env.REPORT === '1') console.log(rows.join('\n'));
});

test('analysts parser limits, ANR page (6M/1Y/2Y/5Y, bars-only, summary-only) and per-broker page', () => {
  // Parser enforces MAX_BROKERS = 40, MAX_ANR_WEEKLY = 130, MAX_ANR_MONTHLY = 72, sorts newest/oldest, drops malformed.
  const base = plain(demo.demoCompany('FBKM US Equity'));
  const many = Array.from({ length: 55 }, (_, i) => ({
    firm: `Invented Firm ${i}`,
    analyst: `Analyst ${i}`,
    rating: i % 3 === 0 ? 'Overweight' : i % 3 === 1 ? 'Neutral' : 'Underperform',
    target: 140 + i,
    date: new Date(Date.UTC(2026, 0, 1) + i * 86_400_000).toISOString().slice(0, 10),
    action: 'Maintain',
  }));
  many.push({ firm: '', rating: 'Buy', target: 100 }); // empty firm dropped
  many.push({ firm: 'x'.repeat(85), rating: 'Buy', target: 100 }); // overlong firm dropped
  const manyWeekly = Array.from({ length: 160 }, (_, i) => ({
    date: new Date(Date.UTC(2023, 0, 1) + i * 7 * 86_400_000).toISOString().slice(0, 10),
    buy: 15, hold: 5, sell: 1, total: 21, consensus: 4.3, target: 150, price: 130,
  }));
  const parsed = co.parseCompanyView({
    ...base,
    analysts: {
      summary: { buy: 30.2, hold: -2, sell: 5, total: 35, consensus: 4.4, consensus4w: 4.2, targetMean: 155, targetMedian: 152, targetHigh: 185, targetLow: -10, targetCount: 61, targetAnalysts: 91, upsidePct: 18, ltmReturnPct: 24.5, price52w: 105 },
      brokers: many,
      brokerCount: 91,
      history: manyWeekly,
    },
  });
  assert.equal(parsed.analysts.summary.buy, 30);
  assert.equal(parsed.analysts.summary.hold, undefined, 'negative count dropped');
  assert.equal(parsed.analysts.summary.targetLow, undefined, 'negative target dropped');
  assert.equal(parsed.analysts.summary.targetCount, 61);
  assert.equal(parsed.analysts.summary.targetAnalysts, 91);
  assert.equal(parsed.analysts.summary.consensus4w, 4.2);
  assert.equal(parsed.analysts.brokers.length, 40, 'capped at 40 newest rows');
  assert.equal(parsed.analysts.brokerCount, 91);
  assert.equal(parsed.analysts.brokers[0].firm, 'Invented Firm 54', 'newest date first');
  assert.equal(parsed.analysts.brokers[0].bucket, 'buy', 'mapped from Overweight');
  assert.equal(parsed.analysts.brokers[0].rating, 'Overweight', 'provider word preserved');
  assert.equal(parsed.analysts.history.length, 130, 'weekly history capped at 130');

  // Out-of-range consensus is dropped; empty analysts object is omitted.
  assert.equal(co.parseCompanyView({ ...base, analysts: { summary: { consensus: 9 } } }).analysts, undefined);

  // ANR page sits second-to-last, per-broker page sits last; Quarterly EPS carries no squeezed summary.
  inLang('en', () => {
    const rlcd = view('RLCD US Equity');
    const pages = co.companyPages(rlcd);
    const source = co.companySource(rlcd, 'demo');
    assert.equal(pages.length, 9);
    assert.equal(pages.at(-2).kind, 'anr');
    assert.equal(pages.at(-1).kind, 'analysts');
    const qPage = pages.find(p => p.kind === 'table' && p.section === 'quarters');
    assert.equal(qPage.summary, undefined, 'no squeezed summary on Quarterly EPS');

    // Every ANR period (6M, 1Y, 2Y, 5Y) fits every list font (native + FINE_FONTS) and renders 4 lit tiles.
    const anrPage = pages.at(-2);
    for (const period of ['6M', '1Y', '2Y', '5Y']) {
      for (const font of ['native', ...fine.FINE_FONTS]) {
        const baseFont = font === 'native' ? 'terminus' : font;
        const fitted = glasses.companyPageFont(anrPage, baseFont, source, period);
        assert.ok(glasses.companyPageFits(anrPage, fitted, source, period), `ANR ${period} in ${font}`);
      }
      const tiles = glasses.renderCompanyPage(anrPage, 'terminus', 15, pages.length - 2, pages.length, source, co.companyTitle(rlcd), 'dimreplies', true, period);
      assert.equal(tiles.length, 4);
      assert.ok(tiles.some(tile => tile.some(v => v > 0)));
    }

    // Period slicing: 6M < 1Y < 2Y (weekly), 5Y uses monthly series.
    assert.ok(co.anrHistoryForPeriod(rlcd.analysts.history, rlcd.analysts.historyMonthly, '6M').length < 35);
    assert.ok(co.anrHistoryForPeriod(rlcd.analysts.history, rlcd.analysts.historyMonthly, '1Y').length <= 56);
    assert.equal(co.anrHistoryForPeriod(rlcd.analysts.history, rlcd.analysts.historyMonthly, '2Y').length, 105);
    assert.equal(co.anrHistoryForPeriod(rlcd.analysts.history, rlcd.analysts.historyMonthly, '5Y').length, 60);

    // Phone ANR period chips switch between 6M, 1Y, 2Y and 5Y without reloading.
    const { document } = parseHTML('<html><body></body></html>');
    const panel = phoneCompany.renderCompanyPanel(document, rlcd, 'demo', 320);
    const chips = [...panel.querySelectorAll('.cv-anr-periods button')];
    assert.equal(chips.find(b => b.getAttribute('aria-pressed') === 'true').dataset.period, '2Y');
    chips.find(b => b.dataset.period === '5Y').dispatchEvent(new document.defaultView.Event('click'));
    assert.equal(chips.find(b => b.getAttribute('aria-pressed') === 'true').dataset.period, '5Y');
    assert.match(panel.querySelector('.cv-anr-svg').getAttribute('aria-label'), /5Y/);

    // Summary-only (e.g. FMP free with 402 on grades & grades-historical): ANR page shows left column only, no broker page.
    const summaryOnly = { ...rlcd, analysts: { summary: rlcd.analysts.summary } };
    const summaryPages = co.companyPages(summaryOnly);
    assert.equal(summaryPages.at(-1).kind, 'anr', 'summary-only ends on ANR page');
    assert.ok(!summaryPages.some(p => p.kind === 'analysts'), 'no broker page without brokers');
    const sumTiles = glasses.renderCompanyPage(summaryPages.at(-1), 'terminus', 15, summaryPages.length - 1, summaryPages.length, source, co.companyTitle(summaryOnly));
    assert.ok(sumTiles.some(tile => tile.some(v => v > 0)));
    const fmpPanel = phoneCompany.renderCompanyPanel(document, summaryOnly, 'fmp', 320);
    assert.ok(fmpPanel.querySelector('.cv-anr-stats'), 'phone renders ANR left column without history');
    assert.equal(fmpPanel.querySelector('.cv-anr-svg'), null, 'no ANR chart without history');
    assert.equal(fmpPanel.querySelector('.cv-brokers'), null, 'no broker table without brokers');

    // Bars-only history (e.g. FMP grades-historical without targets/prices): renders cleanly with 0%/50%/100% axis.
    const barsOnly = {
      ...rlcd,
      analysts: {
        summary: rlcd.analysts.summary,
        historyMonthly: rlcd.analysts.historyMonthly.map(({ date, buy, hold, sell, total, consensus }) => ({ date, buy, hold, sell, total, consensus })),
      },
    };
    const barPages = co.companyPages(barsOnly);
    const barTiles = glasses.renderCompanyPage(barPages.at(-1), 'terminus', 15, barPages.length - 1, barPages.length, source, co.companyTitle(barsOnly));
    assert.ok(barTiles.some(tile => tile.some(v => v > 0)));

    // Swipe-for-charts hint stops at the last chart page (does not include ANR or Analysts broker pages).
    const qFooter = glasses.tickerCompanyFooter(pages, 1, source);
    assert.ok(qFooter.includes('4–7') && !qFooter.includes('4–9'), `chart hint stops at last chart: ${qFooter}`);
  });
});
