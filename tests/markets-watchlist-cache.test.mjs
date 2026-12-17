// The Markets cache for watchlist securities (bridge/markets-watchlist-cache.mjs) and the Bloomberg provider's
// incremental company read (docs/markets.md 'Markets cache'). Invented securities and numbers only: no real market data.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { CACHE_VOLATILE_TTL_MS, createBloombergProvider, lastAnchor, latestValues } from '../bridge/markets-bloomberg.mjs';
import { cacheKey, createWatchlistCache, historyCutoff, pruneRows } from '../bridge/markets-watchlist-cache.mjs';
import { createMarkets } from '../bridge/markets.mjs';

const SYMBOL = 'NWTR US Equity';
const DAY = 86_400_000;
const iso = ms => new Date(ms).toISOString().slice(0, 10);
const compact = date => date.replaceAll('-', '');
const fromCompact = text => `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`;

async function tempDir(t, prefix) {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 5 }));
  return dir;
}

// ---- A fake Bloomberg worker that answers the JSON-lines protocol from `state` and records every request ----
function fakeBloomberg(state) {
  const requests = [];
  function answer(msg) {
    const overrides = msg.overrides ?? {};
    if (msg.op === 'bdp') {
      const period = overrides.BEST_FPERIOD_OVERRIDE;
      const row = period ? state.consensus(period)
        : overrides.FUND_PER === 'Q' ? state.header
        : msg.fields.includes('TOT_BUY_REC') ? { TOT_BUY_REC: 9, TOT_HOLD_REC: 5, TOT_SELL_REC: 1, TOT_ANALYST_REC: 15, EQY_REC_CONS: 4.2,
          BEST_TARGET_PRICE: state.target, BEST_TARGET_MEDIAN: state.target }
          : { NAME: 'NORTHWIND TRAILS', PX_LAST: state.price, CRNCY: 'USD', LAST_UPDATE_DT: iso(state.clock), TIME: '15:00:00' };
      return { data: { [SYMBOL]: Object.fromEntries(msg.fields.map(field => [field, row?.[field] ?? null])) }, utc: true };
    }
    if (msg.op === 'bds') {
      if (msg.fields.includes('BEST_ANALYST_RECS_BULK')) {
        return { data: { [SYMBOL]: { BEST_ANALYST_RECS_BULK: [{ 'Firm Name': 'Invented Research', Analyst: 'A. Example',
          Recommendation: 'Buy', Rating: 5, 'Action Code': 'Maintain', 'Target Price': state.target, Date: iso(state.clock) }] } } };
      }
      return { data: { [SYMBOL]: { PG_REVENUE: [{ 'Metric Name': 'Widgets', 'Product Geographic Hierarchy Level': 1, 'Period 1 Value': 70 }],
        PG_OPERATING_INCOME: [{ 'Metric Name': 'Widgets', 'Product Geographic Hierarchy Level': 1, 'Period 1 Value': 9 }] } } };
    }
    if (msg.op === 'bdh') {
      const start = fromCompact(msg.start), end = fromCompact(msg.end);
      let rows;
      if (msg.period === 'YEARLY' || msg.period === 'QUARTERLY') {
        rows = (msg.period === 'YEARLY' ? state.years : state.quarters).filter(row => row.date >= start && row.date <= end);
      } else {
        // ACTUAL periodicity: points anchored on the end date, stepping back by a week, a month or a day.
        rows = [];
        const endMs = Date.parse(`${end}T00:00:00Z`);
        for (let k = 0; k < 400; k++) {
          const date = msg.period === 'DAILY' ? iso(endMs - k * DAY) : msg.period === 'WEEKLY' ? iso(endMs - 7 * k * DAY)
            : iso(Date.UTC(new Date(endMs).getUTCFullYear(), new Date(endMs).getUTCMonth() - k, new Date(endMs).getUTCDate()));
          if (date < start) break;
          rows.unshift({ date, TOT_BUY_REC: 9, TOT_HOLD_REC: 5, TOT_SELL_REC: 1, TOT_ANALYST_REC: 15, EQY_REC_CONS: 4.2,
            BEST_TARGET_PRICE: state.target, PX_LAST: state.price });
        }
      }
      return { data: { [SYMBOL]: rows } };
    }
    return null;
  }
  function spawn(_python, args) {
    const child = new EventEmitter();
    child.stdin = new PassThrough();
    child.stdout = new PassThrough();
    child.kill = () => {};
    if (args.includes('-c')) { setImmediate(() => child.emit('close', 0)); return child; }
    setImmediate(() => child.stdout.write(JSON.stringify({ ready: true }) + '\n'));
    let buffer = '';
    child.stdin.on('data', chunk => {
      buffer += chunk.toString('utf8');
      for (let nl = buffer.indexOf('\n'); nl >= 0; nl = buffer.indexOf('\n')) {
        const msg = JSON.parse(buffer.slice(0, nl));
        buffer = buffer.slice(nl + 1);
        requests.push(msg);
        const body = answer(msg);
        child.stdout.write(JSON.stringify(body ? { id: msg.id, ok: true, ...body } : { id: msg.id, ok: false, error: 'bad-request' }) + '\n');
      }
    });
    return child;
  }
  return { spawn, requests };
}

// An invented company with a December fiscal year, last reported 2026-09-30, earnings due 2027-02-03.
function companyState(clock) {
  const history = (date, revenue, eps) => ({ date, SALES_REV_TURN: revenue, EBIT: revenue / 10, EARN_FOR_COMMON: eps * 100,
    IS_SH_FOR_DILUTED_EPS: 100, IS_DILUTED_EPS: eps, IS_COMP_EPS_ADJUSTED: eps });
  return {
    clock, price: 40, target: 50,
    header: { NAME: 'NORTHWIND TRAILS', EXPECTED_REPORT_DT: '2027-02-03', EQY_FISCAL_YR_END: '12/2025', EQY_FUND_CRNCY: 'USD',
      LATEST_PERIOD_END_DT_FULL_RECORD: '2026-09-30', BS_SH_OUT: 100, NET_DEBT: 10 },
    years: [2020, 2021, 2022, 2023, 2024, 2025].map(year => history(`${year}-12-31`, 400 + 20 * (year - 2020), 1 + (year - 2020) / 10)),
    quarters: ['2025-03-31', '2025-06-30', '2025-09-30', '2025-12-31', '2026-03-31', '2026-06-30', '2026-09-30']
      .map((date, i) => history(date, 100 + i, 0.3 + i / 100)),
    eps: 2,
    consensus(period) {
      if (/^\dFY$/.test(period)) {
        const year = 2025 + Number(period[0]);
        return { BEST_EPS: this.eps + Number(period[0]) / 10, BEST_SALES: 600, BEST_EBIT: 60, BEST_EPS_NUMEST: 10,
          BEST_FISCAL_PERIOD_DT: `12/${String(year).slice(2)} Y` };
      }
      const quarter = /^(\d{4})Q([1-4])$/.exec(period);
      if (quarter) {
        const month = Number(quarter[2]) * 3;
        return { BEST_EPS: 0.4, BEST_FISCAL_PERIOD_DT: `${month}/${quarter[1].slice(2)} Q${quarter[2]}` };
      }
      return { BEST_EPS: this.eps, BEST_EPS_NUMEST: 8 };
    },
  };
}

function kinds(requests) {
  return requests.map(msg => {
    if (msg.op === 'bdh') return `bdh ${msg.period}`;
    if (msg.op === 'bds') return msg.fields.includes('BEST_ANALYST_RECS_BULK') ? 'bds brokers' : 'bds segments';
    const period = msg.overrides?.BEST_FPERIOD_OVERRIDE;
    if (period) return /Q/.test(period) ? `quarter ${period}` : `consensus ${period}`;
    if (msg.overrides?.FUND_PER === 'Q') return 'header';
    return msg.fields.includes('TOT_BUY_REC') ? 'analyst' : 'quote';
  });
}
const HISTORICAL = new Set(['bdh YEARLY', 'bdh QUARTERLY', 'bds segments', 'bdh WEEKLY', 'bdh MONTHLY']);

async function setup(t) {
  const dir = await tempDir(t, 'markets-cache-bb-');
  const clock = { now: Date.UTC(2026, 11, 17, 15, 0, 0) };
  const state = companyState(clock.now);
  const fake = fakeBloomberg(state);
  const provider = createBloombergProvider({ findPython: async () => ['python-fixture'], spawn: fake.spawn, probe: async () => true,
    now: () => clock.now });
  t.after(() => provider.close());
  const store = createWatchlistCache({ dir, now: () => clock.now });
  const handle = store.security('bloomberg', SYMBOL);
  const quote = () => ({ symbol: SYMBOL, last: state.price, currency: 'USD', asOf: new Date(clock.now).toISOString() });
  const open = async (options = {}) => {
    state.clock = clock.now;
    const before = fake.requests.length;
    const view = await provider.company(SYMBOL, quote(), { cache: handle, ...options });
    await store.idle();
    return { view, asked: kinds(fake.requests.slice(before)), raw: fake.requests.slice(before) };
  };
  return { dir, clock, state, fake, provider, store, handle, open };
}

test('grid anchors and latest values: the helpers behind incremental ANR history', () => {
  assert.equal(lastAnchor('2026-12-10', '2026-12-16', 'WEEKLY'), null);
  assert.equal(lastAnchor('2026-12-10', '2026-12-17', 'WEEKLY'), '2026-12-17');
  assert.equal(lastAnchor('2026-12-10', '2026-12-30', 'WEEKLY'), '2026-12-24');
  assert.equal(lastAnchor('2026-11-17', '2026-12-16', 'MONTHLY'), null);
  assert.equal(lastAnchor('2026-11-17', '2027-01-20', 'MONTHLY'), '2027-01-17');
  assert.equal(lastAnchor('2027-01-31', '2027-03-01', 'MONTHLY'), '2027-02-28', 'the day is clamped to the month');
  assert.deepEqual(latestValues([{ date: '2026-12-16', A: 1, B: 2 }, { date: '2026-12-17', A: 3, B: null }]), { date: '2026-12-17', A: 3, B: 2 });
  assert.equal(latestValues([]), null);
});

test('a second open of the same security makes no Bloomberg request; the first reads every block once', async t => {
  const { open, store } = await setup(t);
  const first = await open();
  assert.deepEqual(first.asked.filter(kind => HISTORICAL.has(kind)).sort(),
    ['bdh MONTHLY', 'bdh QUARTERLY', 'bdh WEEKLY', 'bdh YEARLY', 'bds segments']);
  // Header, 2 fiscal histories, 7 forward, 6 fiscal-year, 8 quarter consensus, segments, analysts, brokers, 2 ANR grids.
  assert.equal(first.asked.length, 29);
  assert.equal(first.view.annual.length, 10);
  assert.equal(first.view.analysts.history.at(-1).date, '2026-12-17');
  const second = await open();
  assert.deepEqual(second.asked, []);
  assert.deepEqual(second.view, first.view);
  assert.deepEqual((await store.list()).map(item => [item.provider, item.symbol]), [['bloomberg', SYMBOL]]);
});

test('the next day reads only the volatile blocks; closed periods and the ANR grid stay stored', async t => {
  const { open, clock, state } = await setup(t);
  const first = await open();
  clock.now += DAY;
  state.eps = 2.5;
  state.target = 55;
  const next = await open();
  assert.equal(next.asked.filter(kind => HISTORICAL.has(kind)).length, 0, `no historical request: ${next.asked.join(', ')}`);
  // Header, 7 forward, 6 fiscal-year, the one open quarter (2026Q4; the others are reported), analyst summary,
  // brokers and today's ANR point.
  assert.deepEqual(next.asked.filter(kind => kind.startsWith('quarter')), ['quarter 2026Q4']);
  assert.equal(next.asked.filter(kind => kind === 'bdh DAILY').length, 1);
  assert.equal(next.asked.length, 1 + 7 + 6 + 1 + 1 + 1 + 1);
  const tail = next.raw.find(msg => msg.period === 'DAILY');
  assert.equal(tail.end, '20261218');
  assert.equal(next.view.forward[0].eps, 2.5);
  assert.deepEqual(next.view.annual.slice(0, 5), first.view.annual.slice(0, 5));
  assert.equal(next.view.analysts.history.at(-1).date, '2026-12-18', 'today\'s point is appended to the stored grid');
  assert.equal(next.view.analysts.history.at(-1).target, 55);
  assert.equal(next.view.analysts.history.at(-2).date, '2026-12-17');
  // Within the 12-hour window nothing is read again.
  clock.now += CACHE_VOLATILE_TTL_MS - 60_000;
  assert.deepEqual((await open()).asked, []);
});

test('a week later only the new weekly anchor is read and appended; a month later the monthly one too', async t => {
  const { open, clock } = await setup(t);
  const first = await open();
  const weeklyBefore = first.view.analysts.history.length;
  clock.now += 7 * DAY;
  const week = await open();
  const weekly = week.raw.filter(msg => msg.period === 'WEEKLY');
  assert.equal(weekly.length, 1);
  assert.deepEqual([weekly[0].start, weekly[0].end], ['20261218', '20261224']);
  assert.equal(week.raw.filter(msg => msg.period === 'MONTHLY').length, 0);
  // The weekly grid now ends today; the monthly one does not, so today's point is still read (one short request).
  assert.equal(week.raw.filter(msg => msg.period === 'DAILY').length, 1);
  assert.equal(week.view.analysts.history.at(-1).date, '2026-12-24');
  assert.ok(week.view.analysts.history.length >= weeklyBefore);
  clock.now = Date.UTC(2027, 0, 17, 15);
  const month = await open();
  const monthly = month.raw.filter(msg => msg.period === 'MONTHLY');
  assert.equal(monthly.length, 1);
  assert.deepEqual([monthly[0].start, monthly[0].end], ['20261218', '20270117']);
  assert.equal(month.view.analysts.historyMonthly.at(-1).date, '2027-01-17');
  assert.equal(month.view.analysts.historyMonthly.at(-2).date, '2026-12-17');
});

test('a new report re-reads the last two stored periods and appends the new one; restated values replace stored ones', async t => {
  const { open, clock, state } = await setup(t);
  await open();
  clock.now += 2 * DAY;
  state.header = { ...state.header, LATEST_PERIOD_END_DT_FULL_RECORD: '2026-12-31', EXPECTED_REPORT_DT: '2027-04-28' };
  state.quarters = [...state.quarters, { ...state.quarters.at(-1), date: '2026-12-31', SALES_REV_TURN: 130 }];
  state.quarters[state.quarters.length - 2] = { ...state.quarters.at(-2), SALES_REV_TURN: 111 }; // restated
  state.years = [...state.years, { ...state.years.at(-1), date: '2026-12-31', SALES_REV_TURN: 520 }];
  const after = await open();
  const quarterly = after.raw.find(msg => msg.period === 'QUARTERLY');
  const yearly = after.raw.find(msg => msg.period === 'YEARLY');
  assert.equal(quarterly.start, '20260630', 'from the second-to-last stored quarter');
  assert.equal(yearly.start, '20241231', 'from the second-to-last stored year');
  assert.equal(after.view.lastFiscalYear, 2026);
  assert.equal(after.view.annual.find(row => row.label === 'FY2026').revenueM, 520);
  assert.equal(after.view.ltm.revenueM, 105 + 111 + 130 + 104, 'the restated quarter is in the LTM');
  assert.equal(after.raw.filter(msg => msg.op === 'bds' && msg.overrides?.EQY_FUND_YEAR === '2026').length, 1, 'segments of the new year');
  clock.now += 3 * DAY;
  assert.equal((await open()).asked.filter(kind => HISTORICAL.has(kind)).length, 0, 'read once, then stored again');
});

test('after an earnings date the closed periods are re-read once (restatements), then not again', async t => {
  const { open, clock, state } = await setup(t);
  state.header = { ...state.header, EXPECTED_REPORT_DT: '2026-12-18' };
  await open();
  // The report day: the header moves on to the next date; the period end has not changed yet.
  clock.now = Date.UTC(2026, 11, 18, 15);
  state.header = { ...state.header, EXPECTED_REPORT_DT: '2027-03-01' };
  const onReport = await open();
  assert.ok(onReport.asked.includes('bdh QUARTERLY') && onReport.asked.includes('bdh YEARLY'), onReport.asked.join(', '));
  assert.equal(onReport.raw.find(msg => msg.period === 'QUARTERLY').start, '20260630');
  // Inside the 36-hour settle window, the 12-hour rule applies.
  clock.now += 6 * 3_600_000;
  assert.equal((await open()).asked.filter(kind => HISTORICAL.has(kind)).length, 0);
  // Once the window has passed: one more re-read of the last two periods, then they are settled.
  clock.now = Date.UTC(2026, 11, 19, 13);
  const settled = await open();
  assert.ok(settled.asked.includes('bdh QUARTERLY'), settled.asked.join(', '));
  clock.now += DAY;
  assert.equal((await open()).asked.filter(kind => HISTORICAL.has(kind)).length, 0);
});

test('Refresh (force) reads every block again; a changed currency is not served from the store', async t => {
  const { open, store, handle } = await setup(t);
  const first = await open();
  const forced = await open({ force: true });
  assert.deepEqual(forced.asked.filter(kind => HISTORICAL.has(kind)).sort(),
    ['bdh MONTHLY', 'bdh QUARTERLY', 'bdh WEEKLY', 'bdh YEARLY', 'bds segments']);
  assert.equal(forced.asked.length, first.asked.length);
  const header = await handle.read('header');
  await handle.write('header', header.data, { ...header.meta, currency: 'EUR' });
  await store.idle();
  assert.ok((await open()).asked.includes('header'), 'a series read in another currency is read again');
});

test('cache writes are atomic, stay inside the folder, and keep no temporary files', async t => {
  const dir = await tempDir(t, 'markets-cache-files-');
  const store = createWatchlistCache({ dir, now: () => Date.UTC(2026, 11, 17) });
  const handle = store.security('bloomberg', '../../escape Equity');
  await Promise.all(Array.from({ length: 20 }, (_, i) => handle.write('years', [{ date: '2026-12-31', n: i }], { lastDate: '2026-12-31' })));
  await store.idle();
  const folder = join(dir, 'bloomberg', cacheKey('bloomberg', '../../escape Equity'));
  assert.deepEqual((await readdir(folder)).sort(), ['index.json', 'years.json']);
  const saved = JSON.parse(await readFile(join(folder, 'years.json'), 'utf8'));
  assert.equal(saved.data[0].n, 19, 'writes of one series land in order');
  assert.equal(saved.meta.lastDate, '2026-12-31');
  assert.throws(() => store.security('../x', 'A'), /invalid cache provider/);
  await assert.rejects(handle.write('../years', []), /invalid cache series/);
  // A half-written temp file left by a crash is ignored by reads and removed by Clear.
  await writeFile(join(folder, 'years.json.999.1.tmp'), '{"v":1,');
  const reread = createWatchlistCache({ dir });
  assert.equal((await reread.security('bloomberg', '../../escape Equity').read('years')).data[0].n, 19);
  // A file of another cache version is not trusted.
  await writeFile(join(folder, 'years.json'), JSON.stringify({ ...saved, v: 99 }));
  assert.equal(await createWatchlistCache({ dir }).security('bloomberg', '../../escape Equity').read('years'), null);
  assert.deepEqual(await reread.clear(), { securities: 0, bytes: 0 });
  assert.deepEqual(await readdir(join(dir, 'bloomberg')), []);
});

// ---- The route layer: warm-up, stored answers, Settings stats and Clear ----
async function routeSetup(t, watchlist = [SYMBOL, 'SPX Index'], config = {}) {
  const dir = await tempDir(t, 'markets-cache-route-');
  await writeFile(join(dir, 'settings.json'), JSON.stringify({ version: 1, provider: 'bloomberg', watchlists: { bloomberg: watchlist } }));
  const clock = { now: Date.UTC(2026, 11, 17, 21, 30) };
  const state = companyState(clock.now);
  const fake = fakeBloomberg(state);
  const provider = createBloombergProvider({ findPython: async () => ['python-fixture'], spawn: fake.spawn, probe: async () => true,
    now: () => clock.now });
  const markets = createMarkets({ config, dir, providers: [provider], now: () => clock.now, log: () => {}, sleep: async () => {} });
  t.after(async () => { await markets.flushCache(); markets.close(); });
  return { dir, clock, state, fake, markets };
}

test('watchlist warm-up caches equities only; a cold open afterwards asks Bloomberg for the quote alone', async t => {
  const { clock, fake, markets } = await routeSetup(t);
  const refreshed = await markets.warmWatchlist();
  assert.equal(refreshed, 1, 'the index is skipped');
  const warmKinds = kinds(fake.requests);
  assert.ok(warmKinds.includes('bdh YEARLY'));
  clock.now += 60_000;
  const before = fake.requests.length;
  const answer = await markets.routes['GET /api/markets/company'](new URLSearchParams({ symbol: SYMBOL }));
  assert.deepEqual(kinds(fake.requests.slice(before)), ['quote']);
  assert.equal(answer.refreshing, undefined);
  assert.equal(answer.company.annual.length, 10);
  // A second round within the fresh window reads nothing.
  const quiet = fake.requests.length;
  assert.equal(await markets.warmWatchlist(), 0);
  assert.equal(fake.requests.length, quiet);
});

test('an old stored view is answered at once and refreshed in the background with only the changed blocks', async t => {
  const { clock, fake, markets } = await routeSetup(t);
  await markets.routes['GET /api/markets/company'](new URLSearchParams({ symbol: SYMBOL }));
  clock.now += DAY;
  const before = fake.requests.length;
  const answer = await markets.routes['GET /api/markets/company'](new URLSearchParams({ symbol: SYMBOL }));
  assert.equal(answer.refreshing, true);
  assert.equal(answer.company.annual.length, 10);
  for (let i = 0; i < 100 && !(await markets.routes['GET /api/markets/company'](new URLSearchParams({ symbol: SYMBOL }))).company.asOf.startsWith('2026-12-18'); i++) {
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  const after = await markets.routes['GET /api/markets/company'](new URLSearchParams({ symbol: SYMBOL }));
  assert.equal(after.refreshing, undefined);
  assert.equal(kinds(fake.requests.slice(before)).filter(kind => HISTORICAL.has(kind)).length, 0);
});

test('Settings stats count cached securities and bytes; Clear empties the whole cache', async t => {
  const { markets } = await routeSetup(t);
  assert.deepEqual(await markets.routes['GET /api/markets/cache'](), { ok: true, securities: 0, bytes: 0 });
  await markets.routes['GET /api/markets/company'](new URLSearchParams({ symbol: SYMBOL }));
  await markets.routes['GET /api/markets/detail'](new URLSearchParams({ symbol: SYMBOL }));
  await markets.flushCache();
  const stats = await markets.routes['GET /api/markets/cache']();
  assert.equal(stats.securities, 1);
  assert.ok(stats.bytes > 1000);
  assert.deepEqual(await markets.routes['POST /api/markets/cache/clear']({}, {}), { ok: true, securities: 0, bytes: 0 });
});

// ---- Scope (Eugene, 2026-12-18): watchlist securities only, deleted on removal, a history window, Clear ----
const listFiles = async dir => {
  const out = [];
  const walk = async folder => {
    let entries;
    try { entries = await readdir(folder, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (entry.isDirectory()) await walk(join(folder, entry.name));
      else out.push(join(folder, entry.name));
    }
  };
  await walk(dir);
  return out;
};

test('a security not on the watchlist is never written to disk; it is answered from memory only', async t => {
  const { dir, fake, markets } = await routeSetup(t, ['SPX Index']);
  const first = await markets.routes['GET /api/markets/company'](new URLSearchParams({ symbol: SYMBOL }));
  await markets.routes['GET /api/markets/detail'](new URLSearchParams({ symbol: SYMBOL }));
  await markets.routes['GET /api/markets/intraday'](new URLSearchParams({ symbol: SYMBOL })).catch(() => {});
  await markets.flushCache();
  assert.equal(first.company.annual.length, 10);
  assert.deepEqual((await listFiles(join(dir, 'watchlist-cache'))), []);
  assert.deepEqual((await listFiles(join(dir, 'cache'))), []);
  assert.deepEqual(await markets.routes['GET /api/markets/cache'](), { ok: true, securities: 0, bytes: 0 });
  // The same bridge answers a second open from memory, without asking Bloomberg again.
  const before = fake.requests.length;
  await markets.routes['GET /api/markets/company'](new URLSearchParams({ symbol: SYMBOL }));
  assert.deepEqual(kinds(fake.requests.slice(before)).filter(kind => HISTORICAL.has(kind)), []);
});

test('removing a security from the watchlist deletes its cache files at once; bridge start deletes leftovers', async t => {
  const { dir, markets } = await routeSetup(t, [SYMBOL, 'OTHER US Equity']);
  await markets.routes['GET /api/markets/company'](new URLSearchParams({ symbol: SYMBOL }));
  await markets.routes['GET /api/markets/detail'](new URLSearchParams({ symbol: SYMBOL }));
  await markets.flushCache();
  assert.equal((await markets.routes['GET /api/markets/cache']()).securities, 1);
  assert.ok((await listFiles(join(dir, 'cache'))).length >= 1);
  await markets.routes['POST /api/markets/settings'](new URLSearchParams(), { watchlist: ['OTHER US Equity'] });
  await markets.flushCache();
  assert.deepEqual(await listFiles(join(dir, 'watchlist-cache', 'bloomberg')), []);
  assert.deepEqual(await listFiles(join(dir, 'cache')), []);
  // A leftover from an older run (a security on no watchlist) is deleted when the bridge starts.
  const stray = createWatchlistCache({ dir: join(dir, 'watchlist-cache') }).security('bloomberg', 'GONE US Equity');
  await stray.write('years', [{ date: '2026-12-31', n: 1 }]);
  await markets.tidyCache();
  assert.deepEqual((await markets.watchCache.list()).map(item => item.symbol), []);
});

test('dated rows older than the history window are dropped on write and on start; markets.cacheYears changes it', async t => {
  assert.equal(historyCutoff(Date.UTC(2026, 11, 17), 5), '2021-12-17');
  const rows = [{ date: '2021-12-16', n: 1 }, { date: '2021-12-17', n: 2 }, { date: '2026-12-17', n: 3 }];
  assert.deepEqual(pruneRows(rows, '2021-12-17').map(row => row.n), [2, 3]);
  assert.deepEqual(pruneRows([{ BEST_EPS: 2 }], '2021-12-17'), [{ BEST_EPS: 2 }], 'current values are not dated rows');
  const dir = await tempDir(t, 'markets-cache-years-');
  const clock = { now: Date.UTC(2026, 11, 17) };
  const cache = createWatchlistCache({ dir, now: () => clock.now });
  assert.equal(cache.historyYears, 5);
  const handle = cache.security('bloomberg', SYMBOL);
  await handle.write('anr-monthly', rows);
  assert.deepEqual((await handle.read('anr-monthly')).data.map(row => row.n), [2, 3]);
  // A year later the prune at bridge start rewrites the file without the rows that left the window.
  clock.now = Date.UTC(2027, 11, 18);
  assert.equal(await cache.prune(), 1);
  const file = JSON.parse(await readFile(join(dir, 'bloomberg', cacheKey('bloomberg', SYMBOL), 'anr-monthly.json'), 'utf8'));
  assert.deepEqual(file.data.map(row => row.n), [3]);
  // markets.cacheYears: a two-year window keeps fewer fiscal years and ANR points in the view and on disk.
  const short = await routeSetup(t, [SYMBOL], { cacheYears: 2 });
  assert.equal(short.markets.watchCache.historyYears, 2);
  const view = (await short.markets.routes['GET /api/markets/company'](new URLSearchParams({ symbol: SYMBOL }))).company;
  await short.markets.flushCache();
  const cut = historyCutoff(short.clock.now, 2);
  assert.ok(view.analysts.historyMonthly.every(point => point.date >= cut));
  const years = await short.markets.watchCache.security('bloomberg', SYMBOL).read('years');
  assert.ok(years.data.length && years.data.every(row => row.date >= cut));
  assert.equal(createWatchlistCache({ dir, historyYears: 99 }).historyYears, 5, 'out of range falls back to 5');
});
