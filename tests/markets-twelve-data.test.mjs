import assert from 'node:assert/strict';
import * as cachePolicy from '../app/src/markets-cache-policy.mjs';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import ts from '../app/node_modules/typescript/lib/typescript.js';

async function load(file, require) {
  const source = await readFile(new URL('../app/src/' + file, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const exports = {};
  vm.runInThisContext('(function (exports, require) {' + outputText + '\n})')(exports, require);
  return exports;
}
const axes = await load('markets-chart-axes.ts', () => ({ intlLocale: () => 'en-GB' }));
const intraday = await load('markets-intraday.ts', () => axes);
const { normalizeTwelveDataQuote, requestTwelveDataDetail, createTwelveDataReader } = await load('markets-twelve-data.ts', name => (name === './markets-cache-policy.mjs' ? cachePolicy : intraday));

const quote = { name: 'Imaginary Foundry', close: '42.50', currency: 'USD', percent_change: '-1.25', timestamp: 1768500000, last_quote_at: 1768509900 };

test('Twelve Data uses the last quote time and keeps missing values unknown', () => {
  const asOf = '2026-01-15T20:46:00.000Z';
  const result = normalizeTwelveDataQuote(quote, 'DEMO', asOf);
  assert.deepEqual(result, {
    symbol: 'DEMO', name: 'Imaginary Foundry', last: 42.5, currency: 'USD',
    change: undefined, changePct: -1.25, time: new Date(quote.last_quote_at * 1000).toISOString(), asOf,
  });
  assert.equal(normalizeTwelveDataQuote({ ...quote, last_quote_at: undefined }, 'DEMO', asOf).time, undefined);
  assert.throws(() => normalizeTwelveDataQuote({ ...quote, close: '' }, 'DEMO', asOf), /price and currency/);
});

test('Twelve Data uses the latest exchange session, prior close and one credit in the shared window', async () => {
  let now = Date.parse('2026-01-16T13:00:00Z');
  const sent = [];
  const read = async (url, options) => {
    sent.push(url.pathname);
    assert.equal(options.headers.Authorization, 'apikey invented-test-key');
    if (url.pathname === '/quote') return Response.json(Object.fromEntries(url.searchParams.get('symbol').split(',').map(symbol => [symbol, quote])));
    assert.equal(url.searchParams.get('interval'), '5min');
    assert.equal(url.searchParams.get('timezone'), 'UTC');
    return Response.json({ meta: { currency: 'USD', exchange_timezone: 'America/New_York' }, values: [
      { datetime: '2026-01-15 21:00:00', open: '43', high: '44', low: '42', close: '43.50' },
      { datetime: '2026-01-15 20:55:00', open: '41', high: '43', low: '40', close: '42' },
      { datetime: '2026-01-14 21:00:00', close: '40.50' },
    ] });
  };
  const reader = createTwelveDataReader(read, () => now);
  const key = 'invented-test-key';
  await reader.quotes(Array.from({ length: 7 }, (_, i) => 'TEST' + i), key);
  const view = await reader.intraday('TEST0', key);
  assert.equal(view.session, '2026-01-15');
  assert.equal(view.live, false);
  assert.equal(view.previousClose, 40.5);
  assert.deepEqual(view.points.map(bar => bar.close), [42, 43.5]);
  assert.deepEqual([view.open, view.high, view.low, view.last], [41, 44, 40, 43.5]);
  assert.equal(await reader.intraday('TEST0', key), view);
  await assert.rejects(reader.intraday('TEST1', key), /twelve-limit/);
  assert.deepEqual(sent, ['/quote', '/time_series']);
  now += 60_000;
  await reader.intraday('TEST1', key);
  assert.deepEqual(sent, ['/quote', '/time_series', '/time_series']);
});

test('Twelve Data keeps the credential in the auth header and rejects redirects', async () => {
  const read = async (url, options) => {
    assert.equal(url.href, 'https://api.twelvedata.com/quote?symbol=DEMO');
    assert.equal(options.headers.Authorization, 'apikey invented-test-key');
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit');
    return Response.json(quote);
  };
  const answer = await requestTwelveDataDetail('DEMO', 'invented-test-key', read);
  assert.equal(answer.quote.last, 42.5);
  assert.equal(answer.source, 'Twelve Data');
  assert.match(answer.delayNote, /unspecified/i);
  assert.equal(answer.asOf, answer.quote.asOf);
});

test('Twelve Data recognizes both HTTP and JSON quota errors without surfacing upstream text', async () => {
  const secret = 'invented-test-key';
  for (const status of [200, 429]) {
    await assert.rejects(requestTwelveDataDetail('DEMO', secret, async () =>
      Response.json({ status: 'error', code: 429, message: secret }, { status })),
    error => /credit limit/.test(error.message) && !error.message.includes(secret));
  }
  await assert.rejects(requestTwelveDataDetail('DEMO', secret, async () => {
    throw new Error(secret);
  }), error => /Could not reach/.test(error.message) && !error.message.includes(secret));
});

test('HUD Markets has separate phone networking permissions', async () => {
  const get = name => readFile(new URL(`../app/${name}`, import.meta.url), 'utf8').then(JSON.parse);
  const [markets, desk] = await Promise.all([get('app.markets.json'), get('app.json')]);
  assert.equal(markets.package_id, 'com.eugene8080.hudmarkets');
  assert.equal(markets.entrypoint, 'markets.html');
  assert.deepEqual(markets.permissions.map(({ name, whitelist }) => [name, whitelist]), [
    ['network', ['https://api.twelvedata.com']],
  ]);
  assert.notEqual(desk.package_id, markets.package_id);
  // HUD Desk keeps [] (coordinator 2026-12-10): a non-empty list may block each user's own bridge origin.
  assert.deepEqual(desk.permissions.find(permission => permission.name === 'network').whitelist, []);
});

test('batched quote carries price, session and 52-week fields, and isolates the bad ticker', async () => {
  const reader = createTwelveDataReader(async url => {
    assert.deepEqual(url.searchParams.get('symbol').split(','), ['NWTQ', 'FNDX']);
    return Response.json({
      NWTQ: { ...quote, previous_close: '43', open: '41', high: '44', low: '40', volume: '1200',
        fifty_two_week: { low: '13.01', high: '61.05' } },
      FNDX: { status: 'error', code: 404, message: 'invented provider error' },
    });
  });
  const [data, error] = await reader.quotes(['NWTQ', 'FNDX'], 'invented-key');
  assert.deepEqual([data.previousClose, data.open, data.high, data.low, data.volume, data.yearLow, data.yearHigh],
    [43, 41, 44, 40, 1200, 13.01, 61.05]);
  assert.equal(error.error, 'unknown symbol');
});

test('concurrent lists and details share the rolling eight-symbol budget across reloads', async () => {
  let now = Date.UTC(2026, 0, 15, 21);
  const calls = [];
  const fake = async url => {
    const symbols = url.searchParams.get('symbol').split(',');
    calls.push({ time: now, symbols });
    return Response.json(symbols.length === 1 ? quote : Object.fromEntries(symbols.map(s => [s, quote])));
  };
  let rate = '';
  const storage = { load: async () => rate, save: async value => { rate = value; } };
  const list = Array.from({ length: 8 }, (_, i) => `NWTQ${i}`);
  let reader = createTwelveDataReader(fake, () => now, storage);
  const key = 'invented-key';
  const [rows, detail, blocked] = await Promise.all([reader.quotes(list, key), reader.quotes([list[2]], key), reader.quotes(['FNDX'], key)]);
  assert.equal(rows.length, 8);
  assert.deepEqual(detail[0], rows[2]);
  assert.equal(blocked[0].retrySeconds, 60);
  assert.deepEqual(calls[0].symbols, list);
  assert.equal(calls.length, 1);
  reader = createTwelveDataReader(fake, () => now, storage);
  now += 59_999;
  assert.equal((await reader.quotes(list, key))[0].retrySeconds, 1);
  now++;
  assert.equal((await reader.quotes(['FNDX'], key))[0].last, 42.5);
  await reader.quotes(list, key);
  for (const { time } of calls) {
    assert.ok(calls.filter(call => call.time <= time && time - call.time < 60_000)
      .reduce((credits, call) => credits + call.symbols.length, 0) <= 8);
  }
});

test('HTTP and in-batch credit errors cool down all requests and keep the last quote and time', async () => {
  for (const batched of [false, true]) {
    let clock = Date.UTC(2026, 0, 15, 20, 46);
    let calls = 0;
    const key = 'invented-private-key';
    const reader = createTwelveDataReader(async () => {
      calls++;
      if (calls === 1) return Response.json(quote);
      const error = { status: 'error', code: 429, message: key };
      return batched ? Response.json({ NWTQ: error, FNDX: quote }, { headers: { 'Retry-After': '90' } })
        : Response.json(error, { status: 429, headers: { 'Retry-After': '90' } });
    }, () => clock);
    const [old] = await reader.quotes(['NWTQ'], key);
    clock += 60_000;
    const [row] = await reader.quotes(batched ? ['NWTQ', 'FNDX'] : ['NWTQ'], key);
    assert.deepEqual(row, { ...old, retrySeconds: 90, cached: true });
    assert.ok(!JSON.stringify(row).includes(key));
    clock += 30_000;
    const [waiting] = await reader.quotes(['NWTQ'], key);
    assert.equal(waiting.retrySeconds, 60);
    assert.equal(waiting.time, old.time);
    assert.equal(calls, 2);
  }
});

test('daily 429 sets dailyLimitReset to next 00:00 UTC across reloads and clears after UTC midnight', async () => {
  let clock = Date.UTC(2026, 11, 10, 14, 30);
  const nextMidnight = new Date(Date.UTC(2026, 11, 11, 0, 0)).toISOString();
  let calls = 0;
  let rate = '';
  const storage = { load: async () => rate, save: async value => { rate = value; } };
  const key = 'invented-daily-key';
  const seenPaths = [];
  const fake = async url => {
    seenPaths.push(url.pathname);
    calls++;
    if (calls === 1) return Response.json(quote);
    if (calls === 2) {
      return Response.json({
        status: 'error',
        code: 429,
        message: 'You have run out of API credits for the current day. 800 API credits were used, with the current limit being 800.',
      }, { status: 429 });
    }
    return Response.json(quote);
  };
  let reader = createTwelveDataReader(fake, () => clock, storage);
  const [first] = await reader.quotes(['NWTQ'], key);
  assert.equal(first.last, 42.5);
  clock += 60_000;
  const [hit, uncached] = await reader.quotes(['NWTQ', 'FNDX'], key);
  assert.equal(hit.dailyLimitReset, nextMidnight);
  assert.equal(hit.retrySeconds, undefined);
  assert.equal(hit.cached, true);
  assert.equal(hit.last, 42.5);
  assert.equal(uncached.dailyLimitReset, nextMidnight);
  assert.equal(uncached.retrySeconds, undefined);
  assert.equal(uncached.last, undefined);
  await assert.rejects(reader.intraday('NWTQ', key), error => error.message === `twelve-daily:${nextMidnight}`);
  // After a WebView reload, the daily reset stays active without fetching until 00:00 UTC.
  reader = createTwelveDataReader(fake, () => clock, storage);
  clock += 300_000;
  const [reloaded] = await reader.quotes(['NWTQ'], key);
  assert.equal(reloaded.dailyLimitReset, nextMidnight);
  assert.equal(calls, 2);
  // Past 00:00 UTC, daily limit clears and fetching resumes.
  clock = Date.UTC(2026, 11, 11, 0, 0, 1);
  const [fresh] = await reader.quotes(['NWTQ'], key);
  assert.equal(fresh.dailyLimitReset, undefined);
  assert.equal(fresh.last, 42.5);
  assert.equal(calls, 3);
  assert.ok(!seenPaths.includes('/api_usage'), '/api_usage costs 1 credit and must not be called');
});

test('per-minute 429 with Retry-After over 90 s stays a per-minute retrySeconds, not a daily limit', async () => {
  let clock = Date.UTC(2026, 11, 10, 15, 0);
  const reader = createTwelveDataReader(async () => Response.json(
    { status: 'error', code: 429, message: 'You have run out of API credits for the current minute.' },
    { status: 429, headers: { 'Retry-After': '180' } },
  ), () => clock);
  const [row] = await reader.quotes(['NWTQ'], 'invented-key');
  assert.equal(row.retrySeconds, 180);
  assert.equal(row.dailyLimitReset, undefined);
});

test('daily credit counter counts quote symbols and intraday calls, survives reloads and resets at UTC midnight', async () => {
  let clock = Date.UTC(2026, 11, 10, 23, 58);
  let rate = '';
  const storage = { load: async () => rate, save: async value => { rate = value; } };
  const paths = [];
  const fake = async url => {
    paths.push(url.pathname);
    if (url.pathname === '/time_series') {
      return Response.json({ meta: { currency: 'USD', exchange_timezone: 'UTC' }, values: [{ datetime: '2026-12-10 23:55:00', close: '42.50' }] });
    }
    const symbols = url.searchParams.get('symbol').split(',');
    return Response.json(symbols.length === 1 ? quote : Object.fromEntries(symbols.map(s => [s, quote])));
  };
  let reader = createTwelveDataReader(fake, () => clock, storage);
  await reader.load();
  assert.equal(reader.creditsToday(), 0);
  // 4 symbols in one /quote batch = 4 credits.
  await reader.quotes(['NWTQ', 'FNDX', 'RLCD', 'FBKM'], 'invented-key');
  assert.equal(reader.creditsToday(), 4);
  // Cached within 60 s: 0 additional credits.
  await reader.quotes(['NWTQ', 'FNDX'], 'invented-key');
  assert.equal(reader.creditsToday(), 4);
  // 1 /time_series call = +1 credit (total 5).
  await reader.intraday('NWTQ', 'invented-key');
  assert.equal(reader.creditsToday(), 5);
  // Cached intraday: 0 additional credits.
  await reader.intraday('NWTQ', 'invented-key');
  assert.equal(reader.creditsToday(), 5);
  // WebView reload on the same UTC day keeps 5 credits immediately after load().
  reader = createTwelveDataReader(fake, () => clock, storage);
  await reader.load();
  assert.equal(reader.creditsToday(), 5);
  // Cross UTC midnight: creditsToday() drops to 0 before any fetch, and new requests count from 0.
  clock = Date.UTC(2026, 11, 11, 0, 0, 5);
  assert.equal(reader.creditsToday(), 0);
  await reader.quotes(['NWTQ', 'FNDX'], 'invented-key');
  assert.equal(reader.creditsToday(), 2);
  assert.ok(!paths.includes('/api_usage'));
});

test('batch with one bad or malformed symbol isolates it, does not cache no-price errors, and accepts minor-unit currencies', async () => {
  let clock = Date.UTC(2026, 11, 10, 16, 0);
  let attempt = 0;
  const reader = createTwelveDataReader(async url => {
    attempt++;
    const symbols = url.searchParams.get('symbol').split(',');
    if (attempt === 1) {
      assert.deepEqual(symbols, ['NWTQ', 'FNDX', 'LSE1', 'BADX']);
      return Response.json({
        NWTQ: quote,
        FNDX: { ...quote, close: '99.10' },
        LSE1: { ...quote, close: '210.50', currency: 'GBp' },
        BADX: { name: 'Missing Price Co', close: '', currency: 'USD' },
      });
    }
    // Second call within 60 s: only BADX is eligible (valid quotes are cached; BADX's 'no price' was NOT cached).
    assert.deepEqual(symbols, ['BADX']);
    return Response.json({ ...quote, name: 'Recovered Co', close: '12.34' });
  }, () => clock);
  const first = await reader.quotes(['NWTQ', 'FNDX', 'LSE1', 'BADX'], 'invented-key');
  assert.equal(first[0].last, 42.5);
  assert.equal(first[1].last, 99.1);
  assert.equal(first[2].currency, 'GBp');
  assert.equal(first[3].error, 'no price');
  // Retry 10 seconds later: BADX retries immediately instead of staying stuck on 'no price' for a minute.
  clock += 10_000;
  const second = await reader.quotes(['NWTQ', 'FNDX', 'LSE1', 'BADX'], 'invented-key');
  assert.equal(second[3].last, 12.34);
  assert.equal(second[3].error, undefined);
  assert.equal(attempt, 2);
});
