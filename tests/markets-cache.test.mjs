// Markets persistence, saved-first rendering, incremental intraday, Refresh and background top-up tests (2026-12-11).
// Invented tickers, companies and figures only; fake IndexedDB, fake HTTP/workers and temp folders (no real data).
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';
import * as cachePolicy from '../app/src/markets-cache-policy.mjs';
import { createMarkets, MarketsError } from '../bridge/markets.mjs';
import { createBloombergProvider } from '../bridge/markets-bloomberg.mjs';
import { CACHE_SCHEMA, createBridgeMarketsCache } from '../bridge/markets-cache.mjs';
import { BRIDGE_VERSION } from '../bridge/version.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const APP_VERSION = JSON.parse(readFileSync(new URL('../app/app.json', import.meta.url), 'utf8')).version;
const transpile = name => ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

const { exports: i18n, assistant } = loadI18n();
const imports = { './i18n': i18n, './assistant-name': assistant, './markets-cache-policy.mjs': cachePolicy };
const load = (name, extra = {}) => {
  const exports = {};
  vm.runInNewContext(transpile(name), {
    exports, Intl, URL, AbortSignal, TextEncoder, setTimeout, clearTimeout, __APP_VERSION__: APP_VERSION,
    require: key => {
      if (!(key in imports)) throw new Error(`markets-cache.test.mjs missing import ${key}`);
      return imports[key];
    },
    ...extra,
  });
  return exports;
};

imports['./coding-read'] = load('coding-read.ts');
const cacheMod = imports['./markets-cache'] = load('markets-cache.ts');
imports['./markets-chart-axes'] = load('markets-chart-axes.ts');
imports['./markets-intraday'] = load('markets-intraday.ts');
imports['./markets-asset-class'] = load('markets-asset-class.ts');
imports['./markets-lookup'] = load('markets-lookup.ts');
imports['./markets-voice-directory'] = load('markets-voice-directory.ts');
const twelveMod = imports['./markets-twelve-data'] = load('markets-twelve-data.ts');
const fmpMod = imports['./markets-fmp'] = load('markets-fmp.ts');
imports['./markets-combined'] = load('markets-combined.ts');
imports['./markets-read'] = load('markets-read.ts');
const marketsMod = imports['./markets'] = load('markets.ts');
imports['./phone-key-field'] = load('phone-key-field.ts');
imports['./share'] = load('share.ts');
const deskMod = imports['./markets-desk'] = load('markets-desk.ts');
const companyMod = imports['./markets-company'] = load('markets-company.ts');
imports['./phone-company'] = load('phone-company.ts');
const phoneMarketsMod = load('phone-markets.ts');

const plain = value => JSON.parse(JSON.stringify(value));
const settle = () => new Promise(resolve => setTimeout(resolve, 0));

// Fake IndexedDB matching tests/reader-offline.test.mjs.
function fakeIndexedDB({ failPut = false, dropWrites = false, failOpen = false } = {}) {
  const data = new Map();
  let created = false;
  const factory = {
    open() {
      const request = {};
      setImmediate(() => {
        if (failOpen) { request.error = new Error('denied'); request.onerror?.(); return; }
        const db = {
          objectStoreNames: { contains: () => created },
          createObjectStore() { created = true; },
          transaction() {
            const tx = {};
            const complete = () => setImmediate(() => tx.oncomplete?.());
            const store = {
              get(key) { const r = {}; setImmediate(() => { r.result = data.get(key); r.onsuccess?.(); }); return r; },
              put(value, key) {
                if (failPut) setImmediate(() => { tx.error = new Error('quota exceeded'); tx.onabort?.(); });
                else { if (!dropWrites) data.set(key, value); complete(); }
                return {};
              },
              delete(key) { data.delete(key); complete(); return {}; },
              getAllKeys() { const r = {}; setImmediate(() => { r.result = [...data.keys()]; r.onsuccess?.(); }); return r; },
            };
            tx.objectStore = () => store;
            return tx;
          },
        };
        request.result = db;
        request.onupgradeneeded?.();
        request.onsuccess?.();
      });
      return request;
    },
  };
  return { factory, data };
}

function makeMemoryStorage() {
  const map = new Map();
  return {
    map,
    get: async key => map.get(key) ?? '',
    set: async (key, value) => { map.set(key, value); },
  };
}

// ---- 1. Phone IndexedDB cache: persistence, the quota guard (no eviction of watchlist data), fallback ----
test('phone IndexedDB MarketsCache persists watchlist data across reloads; over the quota guard a write stays in memory', async () => {
  const idb = fakeIndexedDB();
  let clock = Date.UTC(2026, 11, 11, 15, 0, 0);
  const backend1 = await cacheMod.selectMarketsCacheBackend({ indexedDB: idb.factory });
  assert.equal(backend1.name, 'indexeddb');

  const cache1 = new cacheMod.MarketsCache(backend1, { limitBytes: 600, now: () => clock });
  await cache1.init();
  cache1.setWatchlists({ fmp: ['NWTQ', 'FBKM', 'RLCD'] });
  cache1.setJson('fmp:quote:NWTQ', { symbol: 'NWTQ', last: 42.5, pad: 'a'.repeat(180) });
  clock += 1000;
  cache1.setJson('fmp:quote:FBKM', { symbol: 'FBKM', last: 131.4, pad: 'b'.repeat(180) });
  clock += 1000;
  // A 3rd ~240-byte entry would pass the 600-byte guard: it is kept for this session only; no watchlist entry goes.
  cache1.setJson('fmp:quote:RLCD', { symbol: 'RLCD', last: 24.6, pad: 'c'.repeat(180) });
  assert.ok(cache1.usedBytes <= 600, `usedBytes ${cache1.usedBytes} <= 600`);
  assert.equal(cache1.getJson('fmp:quote:FBKM')?.last, 131.4, 'watchlist data is never evicted');
  assert.equal(cache1.getJson('fmp:quote:NWTQ')?.last, 42.5);
  assert.equal(cache1.getJson('fmp:quote:RLCD')?.last, 24.6, 'the new entry answers from memory');
  await cache1.flush();

  // Simulate full app reload against the same IndexedDB backing map.
  const backend2 = await cacheMod.selectMarketsCacheBackend({ indexedDB: idb.factory });
  const cache2 = new cacheMod.MarketsCache(backend2, { limitBytes: 600, now: () => clock });
  await cache2.init();
  assert.equal(cache2.getJson('fmp:quote:NWTQ')?.last, 42.5, 'persisted across reload');
  assert.equal(cache2.getJson('fmp:quote:FBKM')?.last, 131.4, 'persisted across reload');
  assert.equal(cache2.getJson('fmp:quote:RLCD'), undefined, 'the entry over the guard was not written');
  cache2.setWatchlists({ fmp: ['NWTQ', 'FBKM'] });

  // clearPrefix removes only the targeted provider's entries.
  cache2.setJson('twelve:quote:NWTQ', { symbol: 'NWTQ', last: 42.6 });
  cache2.clearPrefix('fmp:');
  await cache2.flush();
  assert.equal(cache2.getJson('fmp:quote:NWTQ'), undefined);
  assert.equal(cache2.getJson('twelve:quote:NWTQ')?.last, 42.6);

  // Fallback to memory when IndexedDB is unavailable or fails its write check.
  assert.equal((await cacheMod.selectMarketsCacheBackend({ indexedDB: null })).name, 'memory');
  assert.equal((await cacheMod.selectMarketsCacheBackend({ indexedDB: fakeIndexedDB({ failPut: true }).factory })).name, 'memory');
  assert.equal((await cacheMod.selectMarketsCacheBackend({ indexedDB: fakeIndexedDB({ dropWrites: true }).factory })).name, 'memory');
});

test('an older phone WebView can reopen a saved Markets quote without Object.hasOwn', async () => {
  const legacyObject = vm.runInNewContext('delete Object.hasOwn; Object');
  const { MarketsCache } = load('markets-cache.ts', { Object: legacyObject });
  const backend = await cacheMod.createMarketsIndexedDbBackend(fakeIndexedDB().factory);
  const key = 'fmp:quote:NWTQ';
  const quote = { symbol: 'NWTQ', last: 42.5 };
  const writer = new MarketsCache(backend);
  await writer.init();
  writer.setWatchlists({ fmp: ['NWTQ'] });
  writer.setJson(key, quote);
  await writer.flush();

  const reader = new MarketsCache(backend);
  await reader.init();
  assert.equal(reader.getJson(key)?.last, quote.last);
});

test('phone IndexedDB ignores view snapshots of other app versions and unversioned entries; provider data survives a release', async () => {
  const { factory, data } = fakeIndexedDB();
  const backend = await cacheMod.createMarketsIndexedDbBackend(factory);
  const previous = load('markets-cache.ts', { __APP_VERSION__: '0.0.0' });
  const oldCache = new previous.MarketsCache(backend);
  await oldCache.init();
  oldCache.setWatchlists({ fmp: ['NWTQ'] });
  const symbol = 'NWTQ';
  const provider = 'fmp';
  const oldView = { view: { symbol, asOf: '2026-12-11T15:00:00Z' } };
  const quote = { symbol, last: 42.5 };
  const quoteKey = `fmp:quote:${symbol}`;
  oldCache.setSecurity(provider, 'company', symbol, oldView);
  oldCache.setJson(quoteKey, quote);
  oldCache.setJson('fmp:profile:NWTQ', { companyName: 'Northwind' });
  await oldCache.flush();
  data.set(quoteKey, JSON.stringify(quote)); // The pre-versioning record shape.

  const cache = new cacheMod.MarketsCache(backend);
  await cache.init();
  cache.setWatchlists({ fmp: ['NWTQ'] });
  assert.equal(cache.getSecurity(provider, 'company', symbol), undefined);
  // Provider data carries the cache schema, not the app version: an app release keeps it (no repeat API calls).
  assert.equal(cache.getJson('fmp:profile:NWTQ')?.companyName, 'Northwind');
  assert.equal(cache.isCompanySavedToday(provider, symbol, Date.parse(oldView.view.asOf)), false);
  assert.deepEqual(plain(cache.entriesWithPrefix('fmp:quote:')), []);
  assert.ok(cache.usedBytes > 0);

  const fresh = { view: { ...oldView.view, asOf: '2026-12-11T15:05:00Z' } };
  cache.setSecurity(provider, 'company', symbol, fresh);
  await cache.flush();
  const reloaded = new cacheMod.MarketsCache(backend);
  await reloaded.init();
  assert.deepEqual(plain(reloaded.getSecurity(provider, 'company', symbol)), fresh);
  assert.equal(JSON.parse(data.get(`view:sec:${provider}:company:${symbol}`)).appVersion, APP_VERSION);
});

// ---- 2. FMP phone persistence across reload, UTC-day expiry, incremental intraday, call counters & Refresh ----
test('FMP persists quotes, profiles, fundamentals, daily and incremental intraday across reload; day expiry, counters & Refresh', async () => {
  const idb = fakeIndexedDB();
  let clock = Date.UTC(2026, 11, 10, 15, 0, 0); // 10:00 EST (session live)
  let rateSaved = '';
  const rateStorage = { load: async () => rateSaved, save: async v => { rateSaved = v; } };
  const calls = [];
  let quotePrice = 120.5;
  let intradayBars = [
    { date: '2026-12-10 09:30:00', open: 119.0, high: 120.0, low: 118.5, close: 119.5 },
    { date: '2026-12-10 09:55:00', open: 119.5, high: 121.0, low: 119.2, close: 120.5 },
    { date: '2026-12-09 15:55:00', open: 117.0, high: 118.2, low: 116.8, close: 118.0 },
  ];

  const fakeFetch = async url => {
    const path = url.pathname;
    calls.push({ path, from: url.searchParams.get('from'), sym: url.searchParams.get('symbol') ?? url.searchParams.get('symbols') });
    if (path === '/stable/quote') {
      const sym = url.searchParams.get('symbol');
      return Response.json([{ symbol: sym, name: 'Northwind Devices', price: quotePrice, previousClose: 118.0, exchange: 'NASDAQ', timestamp: Math.floor(clock / 1000) }]);
    }
    if (path === '/stable/profile') {
      return Response.json([{ symbol: 'NWTQ', companyName: 'Northwind Devices', currency: 'USD', exchange: 'NASDAQ', marketCap: quotePrice * 1e9, price: quotePrice }]);
    }
    if (path === '/stable/income-statement') {
      const period = url.searchParams.get('period');
      if (period === 'quarter') {
        return Response.json([
          { date: '2026-09-26', reportedCurrency: 'USD', fiscalYear: '2026', revenue: 13e9, operatingIncome: 4e9, epsDiluted: 3.1, weightedAverageShsOutDil: 1e9 },
          { date: '2026-06-27', reportedCurrency: 'USD', fiscalYear: '2026', revenue: 12e9, operatingIncome: 3.7e9, epsDiluted: 2.9, weightedAverageShsOutDil: 1e9 },
          { date: '2026-03-28', reportedCurrency: 'USD', fiscalYear: '2026', revenue: 11.5e9, operatingIncome: 3.5e9, epsDiluted: 2.7, weightedAverageShsOutDil: 1e9 },
          { date: '2025-12-27', reportedCurrency: 'USD', fiscalYear: '2026', revenue: 11e9, operatingIncome: 3.2e9, epsDiluted: 2.5, weightedAverageShsOutDil: 1e9 },
        ]);
      }
      return Response.json([
        { date: '2026-09-26', reportedCurrency: 'USD', fiscalYear: '2026', revenue: 47.5e9, operatingIncome: 14.4e9, epsDiluted: 11.2, weightedAverageShsOutDil: 1e9 },
      ]);
    }
    if (path === '/stable/balance-sheet-statement') return Response.json([{ date: '2026-09-26', reportedCurrency: 'USD', netDebt: -5e9 }]);
    if (path === '/stable/analyst-estimates') return Response.json([{ date: '2027-09-25', revenueAvg: 52e9, ebitAvg: 16e9, ebitdaAvg: 18e9, epsAvg: 12.5, numAnalystsEps: 20 }]);
    if (path === '/stable/earnings') return Response.json([{ date: '2026-10-29', epsActual: 3.15, epsEstimated: 3.05 }]);
    if (path === '/stable/revenue-product-segmentation') return Response.json([{ date: '2026-09-26', fiscalYear: 2026, data: { Hardware: 30e9, Cloud: 17.5e9 } }]);
    if (path === '/stable/historical-chart/5min') return Response.json(intradayBars);
    if (path === '/stable/historical-price-eod/light') {
      return Response.json([
        { date: '2026-12-09', price: 4200 },
        { date: '2026-12-10', price: 4220 },
      ]);
    }
    return Response.json([]);
  };

  // Session 1: cold loads populate IndexedDB.
  const cache1 = new cacheMod.MarketsCache(await cacheMod.selectMarketsCacheBackend({ indexedDB: idb.factory }), { now: () => clock });
  await cache1.init();
  cache1.setWatchlists({ fmp: ['NWTQ', '^INX1'] });
  const r1 = fmpMod.createFmpReader(fakeFetch, () => clock, rateStorage, cache1);
  const co1 = await r1.company('NWTQ', 'invented-fmp');
  assert.equal(co1.valuation.price, 120.5);
  const intra1 = await r1.intraday('NWTQ', 'invented-fmp');
  assert.equal(intra1.live, true);
  assert.equal(intra1.points.length, 2);
  assert.equal(intra1.previousClose, 118.0);
  const daily1 = await r1.daily('^INX1', 'invented-fmp');
  assert.equal(daily1.points.length, 2);
  const callsSession1 = calls.length;
  assert.equal(r1.callsToday(), callsSession1, 'counter matches exact cold API calls');
  await cache1.flush();

  // Session 2: simulated WebView reload on the same UTC day (30 s later -> quote still fresh too!).
  clock += 30_000;
  const cache2 = new cacheMod.MarketsCache(await cacheMod.selectMarketsCacheBackend({ indexedDB: idb.factory }), { now: () => clock });
  await cache2.init();
  const r2 = fmpMod.createFmpReader(fakeFetch, () => clock, rateStorage, cache2);
  const co2 = await r2.company('NWTQ', 'invented-fmp');
  const intra2 = await r2.intraday('NWTQ', 'invented-fmp');
  const daily2 = await r2.daily('^INX1', 'invented-fmp');
  assert.equal(calls.length, callsSession1, '0 API calls after reload while caches are fresh');
  assert.equal(r2.callsToday(), callsSession1, 'call counter stays unchanged on cache hits');
  assert.equal(co2.valuation.price, 120.5);
  assert.equal(intra2.points.length, 2);
  assert.equal(daily2.points.length, 2);

  // Advance 65 s -> incremental intraday fetch uses `from = saved.session` (1-day range) and appends only the new bar.
  clock += 65_000;
  quotePrice = 122.0;
  intradayBars = [
    { date: '2026-12-10 10:00:00', open: 120.5, high: 122.5, low: 120.4, close: 122.0 },
  ];
  const callsBeforeInc = calls.length;
  const intra3 = await r2.intraday('NWTQ', 'invented-fmp');
  assert.equal(calls.length, callsBeforeInc + 1);
  assert.equal(calls.at(-1).from, '2026-12-10', 'incremental fetch starts from saved session date, not 5 days back');
  assert.equal(intra3.points.length, 3, 'new bar appended to the 2 saved bars');
  assert.equal(intra3.open, 119.0, 'original session open preserved');
  assert.equal(intra3.high, 122.5, 'session high updated with appended bar');
  assert.equal(intra3.previousClose, 118.0, 'previousClose preserved');

  // Reopen company after 65 s on same UTC day: 0 FMP calls (reuses saved quote + profile + fundamentals)!
  const callsBeforeCo = calls.length;
  const co3 = await r2.company('NWTQ', 'invented-fmp');
  assert.equal(calls.length, callsBeforeCo, '0 FMP calls on same-day company reopen');
  assert.equal(co3.valuation.price, 120.5);
  assert.equal(r2.callsToday(), calls.length);

  // Forced Refresh bypasses UTC-day cache for company and daily!
  const callsBeforeRefresh = calls.length;
  await r2.company('NWTQ', 'invented-fmp', { refresh: true });
  assert.equal(calls.length, callsBeforeRefresh + 12, 'Refresh forces fresh quote, profile, 6 fundamentals and 4 analyst endpoints');
  const callsBeforeDailyRefresh = calls.length;
  await r2.daily('^INX1', 'invented-fmp', { refresh: true });
  assert.equal(calls.length, callsBeforeDailyRefresh + 1, 'Refresh forces fresh daily history');

  // After market close on the same exchange day (> 30 min past last bar): closed session is final -> 0 calls!
  clock = Date.UTC(2026, 11, 10, 21, 30, 0); // 16:30 EST, 6.5 h after 10:00 EST bar
  intradayBars = [];
  const closedView = await r2.intraday('NWTQ', 'invented-fmp');
  assert.equal(closedView.live, false);
  assert.equal(closedView.points.length, 3, 'empty incremental response keeps saved session bars');
  const callsAfterClosed = calls.length;
  clock += 30 * 60_000; // 17:00 EST, same exchange day
  const closedAgain = await r2.intraday('NWTQ', 'invented-fmp');
  assert.equal(calls.length, callsAfterClosed, 'closed session today is final -> 0 calls');
  assert.equal(closedAgain.points.length, 3);

  // Next UTC day: fundamentals and daily expire; daily counter resets to 0 before counting new calls.
  clock = Date.UTC(2026, 11, 11, 14, 0, 0);
  assert.equal(r2.callsToday(), 0);
  const callsBeforeNextDay = calls.length;
  await r2.daily('^INX1', 'invented-fmp');
  assert.equal(calls.length, callsBeforeNextDay + 1, 'daily expires on next UTC day');
  assert.equal(r2.callsToday(), 1);
});

// ---- 3. Twelve Data persistence across reload, incremental start_date intraday, closed finality & Refresh ----
test('Twelve Data persists across reload, fetches incremental intraday with start_date, treats closed session as final, and honours Refresh', async () => {
  const idb = fakeIndexedDB();
  let clock = Date.UTC(2026, 11, 10, 15, 0, 0); // 10:00 EST
  let rateSaved = '';
  const rateStorage = { load: async () => rateSaved, save: async v => { rateSaved = v; } };
  const requests = [];
  let tdPrice = '50.00';
  let tsReply = () => Response.json({
    meta: { currency: 'USD', exchange_timezone: 'America/New_York' },
    values: [
      { datetime: '2026-12-10 14:55:00', open: '49.8', high: '50.2', low: '49.5', close: '50.00' },
      { datetime: '2026-12-10 14:30:00', open: '49.0', high: '49.9', low: '48.9', close: '49.80' },
      { datetime: '2026-12-09 20:55:00', close: '48.50' },
    ],
  });

  const fakeFetch = async url => {
    requests.push({ path: url.pathname, params: Object.fromEntries(url.searchParams.entries()) });
    if (url.pathname === '/quote') {
      return Response.json({ name: 'Sample Equity', close: tdPrice, currency: 'USD', percent_change: '1.0', last_quote_at: Math.floor(clock / 1000) });
    }
    if (url.pathname === '/time_series') {
      if (url.searchParams.get('interval') === '1day') {
        return Response.json({ meta: { currency: 'USD' }, values: [{ datetime: '2026-12-10', close: '50.00' }] });
      }
      return tsReply();
    }
    if (url.pathname === '/earnings') {
      return Response.json({ meta: { currency: 'USD' }, earnings: [{ date: '2026-10-25', eps_actual: '1.25', eps_estimate: '1.20' }] });
    }
    return Response.json({}, { status: 404 });
  };

  // Session 1
  const cache1 = new cacheMod.MarketsCache(await cacheMod.selectMarketsCacheBackend({ indexedDB: idb.factory }), { now: () => clock });
  await cache1.init();
  cache1.setWatchlists({ fmp: ['NWTQ', '^INX1'] });
  const td1 = twelveMod.createTwelveDataReader(fakeFetch, () => clock, rateStorage, cache1);
  const [q1] = await td1.quotes(['NWTQ'], 'invented-td');
  assert.equal(q1.last, 50);
  const i1 = await td1.intraday('NWTQ', 'invented-td');
  assert.equal(i1.live, true);
  assert.equal(i1.points.length, 2);
  assert.equal(i1.previousClose, 48.5);
  await td1.daily('NWTQ', 'invented-td');
  await td1.earnings('NWTQ', 'invented-td');
  assert.equal(td1.creditsToday(), 4);
  await cache1.flush();

  // Session 2 (reload 20 s later): all 4 are cache hits -> 0 credits!
  clock += 20_000;
  const cache2 = new cacheMod.MarketsCache(await cacheMod.selectMarketsCacheBackend({ indexedDB: idb.factory }), { now: () => clock });
  await cache2.init();
  const td2 = twelveMod.createTwelveDataReader(fakeFetch, () => clock, rateStorage, cache2);
  assert.equal((await td2.quotes(['NWTQ'], 'invented-td'))[0].last, 50);
  assert.equal((await td2.intraday('NWTQ', 'invented-td')).points.length, 2);
  await td2.daily('NWTQ', 'invented-td');
  await td2.earnings('NWTQ', 'invented-td');
  assert.equal(requests.length, 4, '0 network calls on warm reload');
  assert.equal(td2.creditsToday(), 4, 'credit counter stays 4 on cache hits');

  // Advance 65 s: incremental intraday sends start_date = last saved bar UTC time and appends new bar.
  clock += 65_000;
  tsReply = () => Response.json({
    meta: { currency: 'USD', exchange_timezone: 'America/New_York' },
    values: [{ datetime: '2026-12-10 15:00:00', open: '50.0', high: '51.5', low: '49.9', close: '51.20' }],
  });
  const i2 = await td2.intraday('NWTQ', 'invented-td');
  assert.equal(requests.at(-1).params.start_date, '2026-12-10 14:55:00');
  assert.equal(i2.points.length, 3, 'appended new bar onto 2 saved bars');
  assert.equal(i2.open, 49.0);
  assert.equal(i2.high, 51.5);
  assert.equal(i2.last, 51.2);
  assert.equal(i2.previousClose, 48.5);
  assert.equal(td2.creditsToday(), 5);

  // Market closes (> 30 min after last bar, same exchange day): 400 "no data after start_date" keeps saved bars and marks closed.
  clock = Date.UTC(2026, 11, 10, 21, 30, 0);
  tsReply = () => Response.json({ status: 'error', code: 400, message: 'No data is available on the specified dates.' });
  const closed = await td2.intraday('NWTQ', 'invented-td');
  assert.equal(closed.live, false);
  assert.equal(closed.points.length, 3);
  const reqBeforeFinal = requests.length;
  clock += 20 * 60_000;
  await td2.intraday('NWTQ', 'invented-td');
  assert.equal(requests.length, reqBeforeFinal, 'closed session today is final -> 0 calls');

  // Refresh forces fresh read of quote and intraday (no start_date).
  tdPrice = '52.00';
  const [qRefreshed] = await td2.quotes(['NWTQ'], 'invented-td', { refresh: true });
  assert.equal(qRefreshed.last, 52);
  tsReply = () => Response.json({
    meta: { currency: 'USD', exchange_timezone: 'America/New_York' },
    values: [{ datetime: '2026-12-10 15:00:00', open: '50.0', high: '52.0', low: '49.9', close: '52.00' }],
  });
  const iRefreshed = await td2.intraday('NWTQ', 'invented-td', { refresh: true });
  assert.equal(requests.at(-1).params.start_date, undefined, 'Refresh fetches full series without start_date');
  assert.equal(iRefreshed.last, 52);
});

// ---- 4. Bridge disk cache: persistence across restarts, day expiry, incremental intraday, Refresh, path safety & no value logging ----
test('bridge disk cache survives restarts, caches company/detail for UTC day, appends intraday incrementally, honours refresh=1 and logs no values', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'markets-bridge-cache-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const cacheDir = join(dir, 'markets-cache');
  // Only watchlist securities reach the disk (docs/markets.md 'Markets cache').
  await writeFile(join(dir, 'settings.json'), JSON.stringify({ version: 1, provider: 'bloomberg', watchlists: { bloomberg: ['NWTQ US EQUITY'] } }));
  const logs = [];
  let clock = Date.UTC(2026, 11, 10, 15, 0, 0); // 10:00 EST

  function makeFakeProvider(counters, state) {
    return {
      id: 'bloomberg', name: 'Bloomberg', source: 'Bloomberg', delayNote: 'Fixture delay', where: 'bridge',
      normalize: s => typeof s === 'string' && s.trim() ? s.trim().toUpperCase() : null,
      available: async () => true,
      async quote(symbols) {
        counters.quote++;
        if (state.fail) throw new MarketsError(state.fail, 503);
        const asOf = new Date(clock).toISOString();
        return symbols.map(symbol => ({ symbol, name: `Name ${symbol}`, last: state.price, currency: 'USD', asOf }));
      },
      async detail(symbol) {
        counters.detail++;
        if (state.fail) throw new MarketsError(state.fail, 503);
        const asOf = new Date(clock).toISOString();
        return {
          quote: { symbol, last: state.price, currency: 'USD', asOf },
          estimates: { currency: 'USD', years: [{ label: 'FY1', period: '2026-12', eps: 5.0, pe: state.price / 5.0 }], targetPrice: 120 },
        };
      },
      async company(symbol, quote) {
        counters.company++;
        if (state.fail) throw new MarketsError(state.fail, 503);
        return {
          symbol, units: 'millions', source: 'Bloomberg', currency: 'USD', asOf: new Date(clock).toISOString(),
          valuation: { sharesM: 100, netDebtM: -200 },
          forward: [{ label: 'NTM', period: '1BF', eps: 5 }],
        };
      },
      async intraday(symbol, quote, options = {}) {
        counters.intraday++;
        counters.intradayOptions.push({ refresh: !!options.refresh, hadSaved: !!options.saved, savedCount: options.saved?.bars?.length ?? 0 });
        if (state.fail) throw new MarketsError(state.fail, 503);
        const bars = options.saved?.bars ? [...options.saved.bars, ...state.nextBars] : [...state.initialBars];
        const last = bars.at(-1);
        return {
          symbol, source: 'Bloomberg', asOf: new Date(clock).toISOString(), currency: quote?.currency ?? 'USD',
          session: state.session, live: state.live, intervalMin: 5,
          points: bars.map(b => ({ t: b.time, close: b.close })),
          previousClose: 95, open: bars[0].open, high: Math.max(...bars.map(b => b.high)), low: Math.min(...bars.map(b => b.low)), last: last.close,
          _bars: bars, _zone: { source: 'mic', timeZone: 'America/New_York' },
        };
      },
      close() {},
    };
  }

  const counters = { quote: 0, detail: 0, company: 0, intraday: 0, intradayOptions: [] };
  const state = {
    fail: null, price: 100, session: '2026-12-10', live: true,
    initialBars: [
      { time: '2026-12-10T14:30:00.000Z', open: 98, high: 100, low: 97, close: 99 },
      { time: '2026-12-10T14:35:00.000Z', open: 99, high: 101, low: 98.5, close: 100 },
    ],
    nextBars: [
      { time: '2026-12-10T14:40:00.000Z', open: 100, high: 102, low: 99.5, close: 101.5 },
    ],
  };

  // Instance 1 (cold): fills memory + disk cache.
  const m1 = createMarkets({ dir, cacheDir, providers: [makeFakeProvider(counters, state)], now: () => clock, log: line => logs.push(line) });
  const c1 = await m1.routes['GET /api/markets/company'](new URLSearchParams({ symbol: 'NWTQ US EQUITY' }));
  assert.equal(c1.company.valuation.marketCapM, 10000);
  const d1 = await m1.routes['GET /api/markets/detail'](new URLSearchParams({ symbol: 'NWTQ US EQUITY' }));
  assert.equal(d1.estimates.targetPrice, 120);
  const i1 = await m1.routes['GET /api/markets/intraday'](new URLSearchParams({ symbol: 'NWTQ US EQUITY' }));
  assert.equal(i1.intraday.points.length, 2);
  await m1.flushCache();
  m1.close();

  // Verify flat hashed files inside cacheDir only (no raw symbols in filenames, no market prices in logs).
  const files = await readdir(cacheDir);
  // Detail and intraday: the company view lives in the Markets cache since 2026-12-18 (tests/markets-watchlist-cache.test.mjs).
  assert.ok(files.length >= 2, 'cache files written under cacheDir');
  for (const name of files) assert.match(name, /^[a-f0-9]{64}\.json$/, 'hashed filenames prevent path traversal');
  assert.ok(logs.every(line => !line.includes('10000') && !line.includes('101.5')), 'no market values logged');

  // Instance 2 (simulated bridge restart on the same UTC day, 2 minutes later):
  clock += 120_000;
  state.price = 110;
  const m2 = createMarkets({ dir, cacheDir, providers: [makeFakeProvider(counters, state)], now: () => clock, log: line => logs.push(line) });

  // Company served from disk with 0 company() calls, repriced with fresh quote (110)!
  const c2 = await m2.routes['GET /api/markets/company'](new URLSearchParams({ symbol: 'NWTQ US EQUITY' }));
  assert.equal(counters.company, 1, '0 company() calls after bridge restart on same UTC day');
  assert.equal(c2.company.valuation.price, 110);
  assert.equal(c2.company.valuation.marketCapM, 11000);

  // Detail estimates served from disk with 0 detail() calls, repriced with fresh quote (110)!
  const d2 = await m2.routes['GET /api/markets/detail'](new URLSearchParams({ symbol: 'NWTQ US EQUITY' }));
  assert.equal(counters.detail, 1, '0 detail() calls after bridge restart on same UTC day');
  assert.equal(d2.quote.last, 110);
  assert.equal(d2.estimates.years[0].pe, 22);

  // Intraday after 2 min (> 60 s live TTL): passes saved disk bars to provider for incremental append!
  const i2 = await m2.routes['GET /api/markets/intraday'](new URLSearchParams({ symbol: 'NWTQ US EQUITY' }));
  assert.equal(counters.intraday, 2);
  assert.deepEqual(counters.intradayOptions.at(-1), { refresh: false, hadSaved: true, savedCount: 2 });
  assert.equal(i2.intraday.points.length, 3);
  assert.equal(i2.intraday.last, 101.5);
  await m2.flushCache();

  // Closed session on same exchange day survives restart and makes 0 provider calls (final for today).
  clock += 120_000;
  state.live = false;
  state.nextBars = [];
  const iClosed = await m2.routes['GET /api/markets/intraday'](new URLSearchParams({ symbol: 'NWTQ US EQUITY' }));
  assert.equal(iClosed.intraday.live, false);
  await m2.flushCache();
  m2.close();

  clock += 30 * 60_000; // 30 min later, still 2026-12-10 in New York
  const m3 = createMarkets({ dir, cacheDir, providers: [makeFakeProvider(counters, state)], now: () => clock, log: line => logs.push(line) });
  const beforeClosedCheck = counters.intraday;
  const iFinal = await m3.routes['GET /api/markets/intraday'](new URLSearchParams({ symbol: 'NWTQ US EQUITY' }));
  assert.equal(counters.intraday, beforeClosedCheck, 'closed session on same exchange day is final across restart');
  assert.equal(iFinal.intraday.points.length, 3);

  // ?refresh=1 forces fresh reads of company, detail, and intraday even on same UTC day!
  await m3.routes['GET /api/markets/company'](new URLSearchParams({ symbol: 'NWTQ US EQUITY', refresh: '1' }));
  assert.equal(counters.company, 2, 'refresh=1 forces fresh company');
  await m3.routes['GET /api/markets/detail'](new URLSearchParams({ symbol: 'NWTQ US EQUITY', refresh: '1' }));
  assert.equal(counters.detail, 2, 'refresh=1 forces fresh detail');
  await m3.routes['GET /api/markets/intraday'](new URLSearchParams({ symbol: 'NWTQ US EQUITY', refresh: '1' }));
  assert.equal(counters.intraday, beforeClosedCheck + 1, 'refresh=1 forces fresh intraday');
  assert.equal(counters.intradayOptions.at(-1).refresh, true);

  // Next UTC day: company and detail expire and re-read; if provider fails, disk cache returns stale view!
  clock = Date.UTC(2026, 11, 11, 15, 0, 0);
  state.fail = 'terminal-offline';
  const cStale = await m3.routes['GET /api/markets/company'](new URLSearchParams({ symbol: 'NWTQ US EQUITY' }));
  assert.deepEqual(cStale.stale, { error: 'terminal-offline' });
  assert.equal(cStale.company.valuation.sharesM, 100);
  await m3.flushCache();
  m3.close();

  // Direct bridge cache safety: rejects oversized entry cleanly.
  const tiny = createBridgeMarketsCache({ dir: join(dir, 'tiny'), limitBytes: 10 });
  assert.equal(await tiny.set('k', { big: 'x'.repeat(100) }), false);
});

test('bridge cache entries carry the cache schema, survive a bridge release, and ignore older schemas', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'markets-bridge-version-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const disk = createBridgeMarketsCache({ dir });
  const key = 'detail:bloomberg|NWTQ US EQUITY';
  const entry = { at: Date.UTC(2026, 11, 11, 15), value: { symbol: 'NWTQ US EQUITY', currency: 'USD' } };
  assert.equal(await disk.set(key, entry), true);
  const [name] = await readdir(dir);
  const file = join(dir, name);
  const record = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(record.schema, CACHE_SCHEMA);
  assert.equal(record.bridgeVersion, undefined, 'no bridge version: a release keeps saved bars and details');
  assert.deepEqual(await disk.get(key), entry);
  const { schema, ...unversioned } = record;
  for (const invalid of [{ ...record, schema: schema - 1 }, { ...unversioned, bridgeVersion: BRIDGE_VERSION }, unversioned]) {
    await writeFile(file, JSON.stringify(invalid));
    assert.equal(await disk.get(key), null);
  }
  assert.equal(await disk.set(key, entry), true);
  assert.ok((await disk.bytes()) > 0);
  await disk.clear();
  assert.equal(await disk.bytes(), 0);
  assert.equal(await disk.get(key), null);
});

// ---- 5. Bloomberg provider incremental intraday sends start = last saved bar & skips redundant BDP on same day ----
test('Bloomberg provider incremental intraday requests only bars from last saved bar and skips same-day BDP', async t => {
  const sentRequests = [];
  const { EventEmitter } = await import('node:events');
  const { PassThrough } = await import('node:stream');
  let clock = Date.UTC(2026, 11, 10, 15, 0, 0); // 10:00 EST

  function fakeSpawn(_py, args) {
    const child = new EventEmitter();
    child.stdin = new PassThrough();
    child.stdout = new PassThrough();
    child.kill = () => {};
    if (args.includes('-c')) {
      setImmediate(() => child.emit('close', 0));
      return child;
    }
    setImmediate(() => child.stdout.write(JSON.stringify({ ready: true }) + '\n'));
    let buf = '';
    child.stdin.on('data', chunk => {
      buf += chunk.toString('utf8');
      for (let nl = buf.indexOf('\n'); nl >= 0; nl = buf.indexOf('\n')) {
        const msg = JSON.parse(buf.slice(0, nl));
        buf = buf.slice(nl + 1);
        sentRequests.push(msg);
        if (msg.op === 'bdp') {
          child.stdout.write(JSON.stringify({
            id: msg.id, ok: true, utc: true,
            data: { 'NWTR US Equity': { PX_YEST_CLOSE: 39, ID_MIC_PRIM_EXCH: 'XNYS', CRNCY: 'USD' } },
          }) + '\n');
        } else if (msg.op === 'intraday') {
          const isInc = Date.parse(msg.end) - Date.parse(msg.start) < 2 * 3600_000;
          const bars = isInc
            ? [{ time: '2026-12-10T15:00:00Z', open: 40.5, high: 41.2, low: 40.4, close: 41.0 }]
            : [
              { time: '2026-12-10T14:30:00Z', open: 39.5, high: 40.2, low: 39.4, close: 40.0 },
              { time: '2026-12-10T14:55:00Z', open: 40.0, high: 40.6, low: 39.9, close: 40.5 },
            ];
          child.stdout.write(JSON.stringify({ id: msg.id, ok: true, utc: true, data: { bars, eventType: 'TRADE', tried: ['TRADE'] } }) + '\n');
        }
      }
    });
    return child;
  }

  const provider = createBloombergProvider({
    findPython: async () => ['python-fixture'], spawn: fakeSpawn, probe: async () => true, now: () => clock,
  });
  t.after(() => provider.close());

  const first = await provider.intraday('NWTR US Equity', { symbol: 'NWTR US Equity', currency: 'USD' });
  assert.equal(first.points.length, 2);
  assert.equal(sentRequests.filter(r => r.op === 'bdp').length, 1);

  // Incremental 5 minutes later on the same session: 0 BDP calls, start = last saved bar time!
  clock += 5 * 60_000;
  const saved = { value: first, bars: first._bars, zone: first._zone };
  const second = await provider.intraday('NWTR US Equity', { symbol: 'NWTR US Equity', currency: 'USD' }, { saved });
  assert.equal(sentRequests.filter(r => r.op === 'bdp').length, 1, 'same-day incremental skips redundant BDP');
  const lastIntra = sentRequests.filter(r => r.op === 'intraday').at(-1);
  assert.equal(lastIntra.start, '2026-12-10T14:55:00.000Z', 'requests only bars from last saved bar onward');
  assert.equal(second.points.length, 3);
  assert.equal(second.open, 39.5);
  assert.equal(second.high, 41.2);
  assert.equal(second.last, 41.0);
  assert.equal(second.previousClose, 39);
});

// ---- 6. Phone UI saved-first render, no spinner, background replace, failure keeps saved, Refresh & Diagnostics timing ----
test('phone Markets renders saved watchlist, company, and index daily at once without spinner, replaces on fresh, keeps saved on failure', async () => {
  const html = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  const { document } = parseHTML(html);
  const cache = new cacheMod.MarketsCache();
  await cache.init();

  const ASOF_OLD = '2026-12-10T08:00:00.000Z';
  const ASOF_NEW = '2026-12-10T09:15:00.000Z';
  const savedList = {
    ok: true, provider: 'fmp', source: 'FMP', delayNote: 'Delay depends on your FMP plan.', asOf: ASOF_OLD,
    items: [
      { symbol: 'NWTQ', name: 'Northwind Devices', last: 100.0, change: 1.0, changePct: 1.01, currency: 'USD', asOf: ASOF_OLD },
      { symbol: '^GSPC', name: 'S&P 500', last: 5000.0, change: 10.0, changePct: 0.2, currency: 'USD', asOf: ASOF_OLD },
    ],
  };
  cache.setWatchlist('fmp', savedList);
  const savedCo = {
    view: {
      symbol: 'NWTQ', name: 'Northwind Devices', source: 'FMP', asOf: ASOF_OLD, units: 'millions', currency: 'USD',
      valuation: { price: 100.0, sharesM: 500, marketCapM: 50000, netDebtM: -1000, tevM: 49000 },
    },
    intraday: {
      symbol: 'NWTQ', source: 'FMP', asOf: ASOF_OLD, currency: 'USD', session: '2026-12-10', live: true, intervalMin: 5,
      points: [{ t: '2026-12-10T14:30:00.000Z', close: 99.5 }, { t: '2026-12-10T14:35:00.000Z', close: 100.0 }],
      previousClose: 99.0, open: 99.5, high: 100.2, low: 99.4, last: 100.0,
    },
  };
  cache.setSecurity('fmp', 'company', 'NWTQ', savedCo);
  const savedIndex = {
    detail: {
      ok: true, provider: 'fmp', source: 'FMP', delayNote: 'Delay depends on your FMP plan.', asOf: ASOF_OLD,
      symbol: '^GSPC', quote: { symbol: '^GSPC', name: 'S&P 500', last: 5000.0, currency: 'USD', asOf: ASOF_OLD },
    },
    daily: {
      symbol: '^GSPC', name: 'S&P 500', source: 'FMP', asOf: ASOF_OLD, currency: 'USD', months: 3,
      points: [{ t: '2026-11-10', close: 4900 }, { t: '2026-12-10', close: 5000 }], high: 5020, low: 4880, last: 5000,
    },
  };
  cache.setSecurity('fmp', 'detail', '^GSPC', savedIndex);

  let resolveQuotes, rejectQuotes;
  let resolveCompany, rejectCompany;
  const quoteOpts = [];
  const companyOpts = [];
  const diagLines = [];

  const source = {
    settings: async () => ({
      ok: true, provider: 'fmp', watchlist: ['NWTQ', '^GSPC'], watchlists: { fmp: ['NWTQ', '^GSPC'] },
      providers: [{ id: 'fmp', name: 'Financial Modeling Prep', source: 'FMP', delayNote: 'Delay depends on your FMP plan.', where: 'phone', company: true, intraday: true }],
      max: 30,
    }),
    saveSettings: async () => source.settings(),
    quotes: async (_p, opts) => {
      quoteOpts.push(opts);
      return new Promise((res, rej) => { resolveQuotes = res; rejectQuotes = rej; });
    },
    company: async (_sym, _p, opts) => {
      companyOpts.push(opts);
      return new Promise((res, rej) => { resolveCompany = res; rejectCompany = rej; });
    },
    detail: async () => ({ ...savedIndex.detail, asOf: ASOF_NEW, quote: { ...savedIndex.detail.quote, last: 5050.0, asOf: ASOF_NEW } }),
    intraday: async () => ({ ...savedCo.intraday, asOf: ASOF_NEW, last: 105.0 }),
    daily: async () => ({ ...savedIndex.daily, asOf: ASOF_NEW, last: 5050.0 }),
  };

  const phone = phoneMarketsMod.createPhoneMarkets({
    offered: () => true,
    source: () => source,
    savedWatchlist: p => cache.getWatchlist(p),
    savedSecurity: (p, sym, isCo) => cache.getSecurity(p, isCo ? 'company' : 'detail', sym),
    saveWatchlist: (p, ans) => cache.setWatchlist(p, ans),
    saveSecurity: (p, sym, isCo, res) => cache.setSecurity(p, isCo ? 'company' : 'detail', sym, res),
    diag: line => diagLines.push(line),
    changed() {},
    keySaved: () => true,
  }, document);

  // Open Markets: saved watchlist renders immediately with NO spinner before quotes() resolves!
  phone.render(true, false);
  await settle();
  const listEl = document.getElementById('markets-list');
  assert.match(listEl.textContent, /100\.00/, 'saved watchlist price rendered immediately');
  assert.equal(listEl.querySelectorAll('.dot.ok').length, 0, 'no spinner while saved watchlist refreshes in background');

  // Background refresh resolves -> replaces with fresh price and emits timing line.
  resolveQuotes({
    ...savedList, asOf: ASOF_NEW,
    items: [
      { ...savedList.items[0], last: 105.0, asOf: ASOF_NEW },
      { ...savedList.items[1], last: 5050.0, asOf: ASOF_NEW },
    ],
  });
  await settle();
  assert.match(listEl.textContent, /105\.00/, 'fresh price replaced saved price');
  assert.ok(diagLines.some(line => /^Markets watchlist \(phone\): saved \d+ms \/ fresh \d+ms$/.test(line)), `got diag: ${diagLines.join('; ')}`);

  // Open company ticker: saved company panel renders immediately with NO 'Loading' text before company() resolves!
  const tickerButtons = [...listEl.querySelectorAll('button.mkt-open')];
  tickerButtons[0].click();
  const panelBefore = document.getElementById('mkt-co-nwtq');
  assert.ok(panelBefore, 'company panel opened immediately');
  assert.match(panelBefore.textContent, /50,000/, 'saved valuation shown immediately');
  assert.doesNotMatch(panelBefore.textContent, /Loading/i, 'no loading spinner when saved company exists');

  // Background company refresh fails -> keeps saved company panel with old marker!
  rejectCompany(new Error('fmp-unavailable'));
  await settle();
  const panelAfterFail = document.getElementById('mkt-co-nwtq');
  assert.match(panelAfterFail.textContent, /50,000/, 'saved valuation kept after refresh failure');
  assert.match(panelAfterFail.textContent, /old:/i, 'old marker shown on failed background refresh');

  // Clicking Refresh forces { refresh: true } on BOTH watchlist and open ticker!
  document.getElementById('markets-refresh').click();
  await settle();
  assert.equal(quoteOpts.at(-1)?.refresh, true, 'Refresh button passes { refresh: true } to quotes');
  assert.equal(companyOpts.at(-1)?.refresh, true, 'Refresh button passes { refresh: true } to company');
  // Resolve the Refresh promises cleanly:
  rejectQuotes(new Error('fmp-unavailable'));
  resolveCompany({ ...savedCo.view, asOf: ASOF_NEW, valuation: { ...savedCo.view.valuation, price: 106.0, marketCapM: 53000 } });
  await settle();
  assert.match(listEl.textContent, /105\.00/, 'failed watchlist Refresh keeps last saved prices');
  assert.match(document.getElementById('markets-source').textContent, /old:/i, 'failed watchlist Refresh shows old marker');
  assert.match(document.getElementById('mkt-co-nwtq').textContent, /53,000/, 'successful Refresh replaces company panel');

  // Open index ticker (^GSPC): saved 3-month daily chart renders immediately without Loading!
  const updatedButtons = [...listEl.querySelectorAll('button.mkt-open')];
  updatedButtons[1].click();
  const idxPanel = document.getElementById('mkt-co--gspc');
  assert.ok(idxPanel, 'index panel opened immediately');
  assert.ok(idxPanel.querySelector('polyline.cv-intraday-line'), 'saved 3-month daily chart rendered immediately');
  assert.doesNotMatch(idxPanel.textContent, /Loading/i);
  await settle();
  assert.match(document.getElementById('mkt-co--gspc').textContent, /5,050\.00/, 'fresh index detail replaced saved');
});

// ---- 7. Background top-up prefetch pacing ----
test('createMarketPrefetcher paces unsaved equities one at a time, skips saved/indices, and stops on close or rate limit', async () => {
  const scheduled = [];
  let nextId = 1;
  const timers = {
    setTimeout(fn, ms) {
      const entry = { id: nextId++, fn, ms, cleared: false };
      scheduled.push(entry);
      return entry.id;
    },
    clearTimeout(id) {
      const entry = scheduled.find(e => e.id === id);
      if (entry) entry.cleared = true;
    },
  };
  const pendingTimers = () => scheduled.filter(e => !e.cleared);

  let active = true;
  const savedToday = new Set(['SAVED']);
  const fetched = [];
  let resolvers = [];

  const prefetcher = cacheMod.createMarketPrefetcher({
    isActive: () => active,
    isSavedToday: (_p, sym) => savedToday.has(sym),
    isCandidate: sym => companyMod.companyCandidate(sym),
    fetchCompany: async (_p, sym) => {
      fetched.push(sym);
      return new Promise((resolve, reject) => { resolvers.push({ sym, resolve, reject }); });
    },
    initialDelayMs: 3_000,
    intervalMs: 20_000,
    timers,
  });

  prefetcher.start('fmp', ['^GSPC', 'SAVED', 'AAA', 'BBB', 'CCC', 'DDD']);
  assert.equal(fetched.length, 0, 'does not fetch synchronously on start');
  assert.equal(pendingTimers().length, 1);
  assert.equal(pendingTimers()[0].ms, 3_000, 'waits initialDelayMs before first ticker');

  // Fire initial timer -> fetches ONLY AAA (skips ^GSPC index and SAVED).
  const t1 = pendingTimers()[0];
  t1.cleared = true;
  t1.fn();
  assert.deepEqual(fetched, ['AAA']);
  assert.equal(pendingTimers().length, 0, 'strictly one at a time: no timer scheduled while AAA is in flight');

  // AAA finishes with a single-symbol plan error -> skips AAA and schedules BBB after 20 s (>= 20 s pacing -> <= 3/min).
  resolvers.shift().reject(new Error('fmp-plan'));
  await settle();
  assert.equal(pendingTimers().length, 1);
  assert.equal(pendingTimers()[0].ms, 20_000, 'paces at 20 s between tickers');

  // Fire timer -> fetches BBB.
  const t2 = pendingTimers()[0];
  t2.cleared = true;
  t2.fn();
  assert.deepEqual(fetched, ['AAA', 'BBB']);
  // BBB hits rate limit -> stops prefetching completely!
  resolvers.shift().reject(new Error('fmp-limit'));
  await settle();
  assert.equal(pendingTimers().length, 0, 'stops immediately on rate-limit error');
  assert.equal(prefetcher.active(), false);

  // Restart and test stopping when Markets closes.
  prefetcher.start('fmp', ['CCC', 'DDD']);
  assert.equal(pendingTimers().length, 1);
  active = false;
  const t3 = pendingTimers()[0];
  t3.cleared = true;
  t3.fn();
  await settle();
  assert.deepEqual(fetched, ['AAA', 'BBB'], 'does not fetch when Markets is no longer open');
  assert.equal(pendingTimers().length, 0);
});

// ---- 8. FMP blank-row regression: every unpriced row says why + radio switch refreshes ----
test('FMP blank-row regression: every unpriced row shows ? and explicit reason on daily limit, plan, missing key, network error and radio switch', async () => {
  // Classify "Limit Reached" (and "Limit Reach") as daily limit.
  assert.deepEqual(plain(fmpMod.classifyFmpError(429, { 'Error Message': 'Limit Reached. Please upgrade your plan.' })), { kind: 'daily' });
  assert.deepEqual(plain(fmpMod.classifyFmpError(429, 'Limit Reached')), { kind: 'daily' });

  const { document } = parseHTML(readFileSync(new URL('../app/index.html', import.meta.url), 'utf8'));
  let clock = Date.UTC(2026, 11, 10, 15, 0, 0);
  let fmpMode = 'daily';
  const fetchCalls = [];
  const fakeFetch = async rawUrl => {
    const u = new URL(rawUrl);
    fetchCalls.push(u.pathname);
    if (fmpMode === 'daily') {
      return Response.json({ 'Error Message': 'Limit Reached. Please upgrade your plan.' }, { status: 429 });
    }
    if (fmpMode === 'plan') {
      return Response.json({ 'Error Message': 'Special Endpoint: not available under your current subscription.' }, { status: 402 });
    }
    if (fmpMode === 'network') throw new Error('network down');
    return Response.json([{ symbol: u.searchParams.get('symbol') || 'NWTQ', name: 'Northwind', price: 120.5, change: 1.0, changesPercentage: 0.84, timestamp: Math.floor(clock / 1000) }]);
  };

  const storage = makeMemoryStorage();
  const dm = deskMod.createDeskMarkets(storage, {}, () => false, fakeFetch, () => clock);
  await dm.init();
  await dm.saveKey('invented-fmp-key', 'fmp');
  await dm.source.saveSettings({ provider: 'fmp', watchlist: ['NWTQ', 'FNDX'] });

  let readCount = 0;
  let lastAnswer;
  const phone = phoneMarketsMod.createPhoneMarkets({
    offered: () => true,
    source: () => dm.source,
    readWatchlist: async () => {
      readCount++;
      lastAnswer = await dm.source.quotes();
      return { answer: lastAnswer };
    },
    changed: () => {},
    keySaved: dm.keySaved,
    saveKey: dm.saveKey,
    quota: dm.quota,
  }, document);

  // 1. Daily limit on FMP with no cached prices: both rows MUST show ? and the daily-limit reason (never blank!).
  phone.render(true, false);
  await settle();
  const dailyAns = await dm.source.quotes();
  phone.showQuotes({ answer: dailyAns });
  const dailyRows = [...document.querySelectorAll('#markets-list .mkt-row')].map(r => r.textContent);
  assert.equal(dailyRows.length, 2);
  for (const text of dailyRows) {
    assert.match(text, /^\?/, `row without price must have ? marker: ${text}`);
    assert.match(text, /calls used up, resets \d\d:\d\d/i, `row must show daily limit reason: ${text}`);
  }

  // 2. Plan limit (402) after daily reset passes: every row shows ? and "Not in your FMP plan".
  fmpMode = 'plan';
  clock = Date.UTC(2026, 11, 11, 15, 0, 0);
  const planAns = await dm.source.quotes();
  phone.showQuotes({ answer: planAns });
  for (const r of document.querySelectorAll('#markets-list .mkt-row')) {
    assert.match(r.textContent, /^\?.*Not in your FMP plan/);
  }

  // 3. Missing FMP key: every row shows ? and "Add your FMP key in Settings".
  await dm.saveKey('', 'fmp');
  const keyAns = await dm.source.quotes();
  phone.showQuotes({ answer: keyAns });
  for (const r of document.querySelectorAll('#markets-list .mkt-row')) {
    assert.match(r.textContent, /^\?.*Add your FMP key in Settings/);
  }

  // 4. Network error: every row shows ? and "FMP data unavailable".
  fmpMode = 'network';
  await dm.saveKey('invented-fmp-key-3', 'fmp');
  const netAns = await dm.source.quotes();
  phone.showQuotes({ answer: netAns });
  for (const r of document.querySelectorAll('#markets-list .mkt-row')) {
    assert.match(r.textContent, /^\?.*FMP data unavailable/);
  }

  // 5. Radio switch in Settings -> return to Markets with blank placeholder rows triggers immediate readWatchlist!
  fmpMode = 'ok';
  phone.render(false, true);
  await settle();
  phone.showQuotes({ answer: { ok: true, provider: 'fmp', source: 'FMP', asOf: '', delayNote: '', items: [{ symbol: 'NWTQ' }, { symbol: 'FNDX' }] } });
  const beforeReturn = readCount;
  phone.render(true, false);
  await settle();
  assert.equal(readCount, beforeReturn + 1, 'returning to Markets with blank placeholder rows triggers readWatchlist');
  assert.match(document.getElementById('markets-list').textContent, /120\.50/);
});

// ---- 9. ONE unified phone watchlist across all three phone radios (Twelve Data order first); Bloomberg separate ----
test('unified phone watchlist migrates legacy lists in Twelve Data order first, shares edits across phone radios, keeps Bloomberg separate', async () => {
  const storage = makeMemoryStorage();
  await storage.set('markets-twelve-list', JSON.stringify(['NWTQ', 'FNDX']));
  await storage.set('markets-combined-list', JSON.stringify(['FNDX', 'ACME']));
  await storage.set('markets-fmp-list', JSON.stringify(['ACME', '0001.HK', '^GSPC']));
  let bridgeList = ['IBM US Equity', 'SPX Index'];
  const bridge = {
    settings: async () => ({
      provider: 'bloomberg', watchlist: bridgeList, watchlists: { bloomberg: bridgeList }, max: 30,
      providers: [{ id: 'bloomberg', name: 'Bloomberg', source: 'Bloomberg', delayNote: '', where: 'bridge' }],
    }),
    saveSettings: async change => { if (change.watchlist) bridgeList = change.watchlist; return bridge.settings(); },
    quotes: async () => ({ ok: true, provider: 'bloomberg', source: 'Bloomberg', asOf: '2026-12-10T15:00:00.000Z', delayNote: '', items: [] }),
  };

  const tdRequested = [];
  const fakeFetch = async rawUrl => {
    const u = new URL(rawUrl);
    if (u.hostname === 'api.twelvedata.com') {
      tdRequested.push(u.searchParams.get('symbol'));
      return Response.json({
        NWTQ: { symbol: 'NWTQ', name: 'Northwind', currency: 'USD', close: '122.40', change: '1.00', percent_change: '0.82', last_quote_at: 1796914800 },
        FNDX: { symbol: 'FNDX', name: 'Foundry', currency: 'USD', close: '48.20', change: '-0.20', percent_change: '-0.41', last_quote_at: 1796914800 },
        ACME: { symbol: 'ACME', name: 'Acme', currency: 'USD', close: '75.00', change: '0.50', percent_change: '0.67', last_quote_at: 1796914800 },
        '0001.HK': { symbol: '0001.HK', name: 'Harbour', currency: 'HKD', close: '320.50', change: '2.00', percent_change: '0.63', last_quote_at: 1796914800 },
      });
    }
    return Response.json([]);
  };

  const dm = deskMod.createDeskMarkets(storage, bridge, () => true, fakeFetch, () => Date.UTC(2026, 11, 10, 15, 0));
  await dm.init();
  await dm.saveKey('invented-td', 'twelve-data');
  await dm.saveKey('invented-fmp', 'fmp');

  // Migrated union keeps Twelve Data list order first, then combined, then FMP without duplicates!
  const expectedUnion = ['NWTQ', 'FNDX', 'ACME', '0001.HK', '^GSPC'];
  for (const radio of ['twelve-fmp', 'fmp', 'twelve-data']) {
    await dm.source.saveSettings({ provider: radio });
    assert.deepEqual(plain((await dm.source.settings()).watchlist), expectedUnion, `${radio} sees unified migrated list`);
  }

  // Twelve Data reading a unified list containing FMP-style ^GSPC isolates ^GSPC without sending it to Twelve Data!
  await dm.source.saveSettings({ provider: 'twelve-data' });
  const tdQuotes = await dm.source.quotes();
  assert.equal(tdRequested.some(s => s?.includes('^GSPC')), false, 'Twelve Data never sends ^GSPC to upstream');
  assert.equal(tdQuotes.items.find(q => q.symbol === 'NWTQ')?.last, 122.4);
  assert.equal(tdQuotes.items.find(q => q.symbol === '^GSPC')?.error, 'unknown symbol');

  // Editing watchlist under FMP immediately reflects on Twelve Data and Twelve Data + FMP, but NOT Bloomberg!
  await dm.source.saveSettings({ provider: 'fmp', watchlist: ['NWTQ', '^GSPC'] });
  await dm.source.saveSettings({ provider: 'twelve-data' });
  assert.deepEqual(plain((await dm.source.settings()).watchlist), ['NWTQ', '^GSPC']);
  await dm.source.saveSettings({ provider: 'twelve-fmp' });
  assert.deepEqual(plain((await dm.source.settings()).watchlist), ['NWTQ', '^GSPC']);
  await dm.source.saveSettings({ provider: 'bloomberg' });
  assert.deepEqual(plain((await dm.source.settings()).watchlist), ['IBM US Equity', 'SPX Index']);
});

// ---- 10. Minimal quota visibility (80% warning, 100% daily limit, silent below 80% and on paid plans) ----
test('minimal quota line: silent below 80% and on paid plans, shows usage from 80% and daily limit at 100% on watchlist source line only', async () => {
  const fmpReset = '2026-12-10T20:00:00.000Z';
  const tdReset = '2026-12-11T00:00:00.000Z';
  const hm = ms => new Intl.DateTimeFormat('en-GB', { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms);

  // Pure helper checks:
  assert.equal(marketsMod.marketQuotaLine([{ provider: 'fmp', used: 199, limit: 250, resetAt: fmpReset }]), '', 'silent below 80% (199/250)');
  assert.equal(
    marketsMod.marketQuotaLine([{ provider: 'fmp', used: 200, limit: 250, resetAt: fmpReset }]),
    `FMP: 200 of 250 calls today, resets ${hm(Date.parse(fmpReset))}`,
    'shows at exactly 80% (200/250)',
  );
  assert.equal(
    marketsMod.marketQuotaLine([{ provider: 'fmp', used: 212, limit: 250, resetAt: fmpReset }]),
    `FMP: 212 of 250 calls today, resets ${hm(Date.parse(fmpReset))}`,
  );
  assert.equal(
    marketsMod.marketQuotaLine([{ provider: 'fmp', used: 250, limit: 250, resetAt: fmpReset }]),
    `FMP: today's calls used up, resets ${hm(Date.parse(fmpReset))}`,
    'shows daily-limit message at 100%',
  );
  assert.equal(marketsMod.marketQuotaLine([{ provider: 'twelve-data', used: 639, limit: 800, resetAt: tdReset }]), '', 'silent below 80% (639/800)');
  assert.equal(
    marketsMod.marketQuotaLine([{ provider: 'twelve-data', used: 640, limit: 800, resetAt: tdReset }]),
    `Twelve Data: 640 of 800 credits today, resets ${hm(Date.parse(tdReset))}`,
    'shows at exactly 80% (640/800)',
  );
  assert.equal(
    marketsMod.marketQuotaLine([{ provider: 'twelve-data', used: 800, limit: 800, resetAt: tdReset }]),
    `Twelve Data: today's credits used up, resets ${hm(Date.parse(tdReset))}`,
  );
  // Paid plans (limit: null): silent until a daily-limit answer arrives.
  assert.equal(marketsMod.marketQuotaLine([{ provider: 'fmp', used: 500, limit: null, resetAt: fmpReset, dailyLimited: false }]), '');
  assert.equal(
    marketsMod.marketQuotaLine([{ provider: 'fmp', used: 500, limit: null, resetAt: fmpReset, dailyLimited: true }]),
    `FMP: today's calls used up, resets ${hm(Date.parse(fmpReset))}`,
  );

  // Phone UI integration: #markets-source appends quota at >=80% while keeping provider link; Settings stays free of counters.
  const { document } = parseHTML(readFileSync(new URL('../app/index.html', import.meta.url), 'utf8'));
  let quotaState = [{ provider: 'fmp', used: 100, limit: 250, resetAt: fmpReset }];
  const quoteAnswer = {
    ok: true, provider: 'fmp', source: 'FMP', asOf: '2026-12-10T15:00:00.000Z', delayNote: 'Delay depends on your FMP plan.',
    items: [{ symbol: 'NWTQ', name: 'Northwind', last: 120.5, asOf: '2026-12-10T15:00:00.000Z' }],
  };
  const source = {
    settings: async () => ({
      ok: true, provider: 'fmp', watchlist: ['NWTQ'], watchlists: { fmp: ['NWTQ'] }, max: 30,
      providers: [{ id: 'fmp', name: 'FMP', source: 'FMP', delayNote: '', where: 'phone', company: true }],
    }),
    saveSettings: async () => source.settings(),
    quotes: async () => quoteAnswer,
    detail: async () => ({ ...quoteAnswer, symbol: 'NWTQ', quote: quoteAnswer.items[0] }),
  };
  const phone = phoneMarketsMod.createPhoneMarkets({
    offered: () => true, source: () => source, changed: () => {}, keySaved: () => true, quota: () => quotaState,
  }, document);
  phone.render(true, true);
  await settle();
  assert.doesNotMatch(document.getElementById('markets-source').textContent, /calls today/i, 'below 80%: no quota text');
  assert.doesNotMatch(document.getElementById('markets-settings-card').textContent, /calls today|credits today/i, 'Settings has no counter');

  quotaState = [{ provider: 'fmp', used: 212, limit: 250, resetAt: fmpReset }];
  phone.showQuotes({ answer: quoteAnswer });
  const srcEl = document.getElementById('markets-source');
  assert.match(srcEl.textContent, /FMP: 212 of 250 calls today, resets \d\d:\d\d/);
  assert.equal(srcEl.querySelector('button[data-external-url]')?.textContent, 'FMP', 'provider action stays intact when quota is appended');
  assert.doesNotMatch(document.getElementById('markets-settings-card').textContent, /212|calls today/i, 'Settings never shows quota counter');

  // Paid plan auto-detection on FMP (batch-quote succeeds -> limit becomes null).
  const clock = Date.UTC(2026, 11, 10, 15, 0);
  const fmpPaid = fmpMod.createFmpReader(async rawUrl => {
    const p = new URL(rawUrl).pathname;
    if (p === '/stable/batch-quote') {
      return Response.json([
        { symbol: 'NWTQ', price: 120.5, timestamp: Math.floor(clock / 1000) },
        { symbol: 'FNDX', price: 48.2, timestamp: Math.floor(clock / 1000) },
      ]);
    }
    return Response.json([{ symbol: 'NWTQ', currency: 'USD' }]);
  }, () => clock);
  await fmpPaid.quotes(['NWTQ', 'FNDX'], 'invented-paid-key');
  assert.equal(fmpPaid.quotaInfo().limit, null, 'paid FMP plan (batch-quote works) has unknown allowance -> no 80% warning');
});

// ---- 11. Call savings: 0 FMP calls on same-day company reopen; combined radio never calls FMP quote unless TD fails ----
test('call savings: same-day FMP company reopen costs 0 FMP calls; combined radio never calls FMP quote when Twelve Data succeeds', async () => {
  let clock = Date.UTC(2026, 11, 10, 15, 0);
  let tdDown = false;
  const fmpCalls = [];
  const fakeFetch = async rawUrl => {
    const u = new URL(rawUrl);
    if (u.hostname === 'api.twelvedata.com') {
      if (tdDown) throw new Error('td offline');
      if (u.pathname === '/quote') {
        return Response.json({ symbol: 'NWTQ', name: 'Northwind', currency: 'USD', close: '122.40', change: '1.20', percent_change: '0.99', timestamp: Math.floor(clock / 1000) });
      }
      if (u.pathname === '/earnings') return Response.json({ status: 'error', code: 403, message: 'Grow plan' }, { status: 403 });
      return Response.json({ status: 'error', code: 404 }, { status: 404 });
    }
    fmpCalls.push(u.pathname);
    if (u.pathname === '/stable/quote') return Response.json([{ symbol: 'NWTQ', name: 'Northwind', price: 120.5, timestamp: Math.floor(clock / 1000) }]);
    if (u.pathname === '/stable/profile') return Response.json([{ symbol: 'NWTQ', companyName: 'Northwind', currency: 'USD', mktCap: 60e9 }]);
    if (u.pathname === '/stable/income-statement') {
      const annual = u.searchParams.get('period') === 'annual';
      return Response.json(annual
        ? [{ date: '2025-12-31', calendarYear: '2025', period: 'FY', revenue: 20e9, operatingIncome: 4e9, epsDiluted: 8.5, weightedAverageShsOutDil: 500e6 }]
        : [{ date: '2026-09-30', calendarYear: '2026', period: 'Q3', revenue: 5e9, operatingIncome: 1e9, epsDiluted: 2.1 }]);
    }
    if (u.pathname === '/stable/balance-sheet-statement') return Response.json([{ date: '2026-09-30', cashAndShortTermInvestments: 8e9, totalDebt: 3e9 }]);
    if (u.pathname === '/stable/analyst-estimates') return Response.json([{ date: '2026-12-31', revenueAvg: 22e9, ebitdaAvg: 5e9, epsAvg: 9.2, numAnalystsEps: 25 }]);
    if (u.pathname === '/stable/earnings') return Response.json([{ date: '2026-09-30', epsActual: 2.1, epsEstimated: 2.0 }]);
    if (u.pathname === '/stable/revenue-product-segmentation') return Response.json([{ '2025-12-31': { Core: 20e9 } }]);
    if (u.pathname === '/stable/price-target-consensus') return Response.json([{ symbol: 'NWTQ', targetConsensus: 140.0 }]);
    if (u.pathname === '/stable/grades-consensus') return Response.json([{ symbol: 'NWTQ', strongBuy: 10, buy: 5, hold: 3, sell: 0, strongSell: 0 }]);
    return Response.json([]);
  };

  const storage = makeMemoryStorage();
  const idb = fakeIndexedDB();
  const backend = await cacheMod.selectMarketsCacheBackend({ indexedDB: idb.factory });
  const cache = new cacheMod.MarketsCache(backend, { now: () => clock });
  await cache.init();

  const dm = deskMod.createDeskMarkets(storage, {}, () => false, fakeFetch, () => clock);
  await dm.init(cache);
  await dm.saveKey('invented-td', 'twelve-data');
  await dm.saveKey('invented-fmp', 'fmp');
  await dm.source.saveSettings({ provider: 'twelve-fmp', watchlist: ['NWTQ'] });

  // Combined watchlist + company + detail: ZERO FMP /stable/quote or /stable/batch-quote calls!
  const list = await dm.source.quotes();
  assert.equal(list.items[0].last, 122.4);
  const co = await dm.source.company('NWTQ');
  assert.equal(co.valuation.price, 122.4);
  const det = await dm.source.detail('NWTQ');
  assert.equal(det.quote.last, 122.4);
  assert.equal(fmpCalls.filter(p => p === '/stable/quote' || p === '/stable/batch-quote').length, 0, 'combined mode never calls FMP quote when TD succeeds');

  // Reopen combined company 5 minutes later (past quote TTL) on same UTC day -> 0 FMP calls!
  const fmpBeforeReopen = fmpCalls.length;
  clock += 5 * 60_000;
  await dm.source.company('NWTQ');
  assert.equal(fmpCalls.length, fmpBeforeReopen, 'same-day combined company reopen costs 0 FMP calls');

  // When Twelve Data fails, combined mode falls back to FMP quote cleanly!
  tdDown = true;
  clock += 5 * 60_000;
  const fallbackList = await dm.source.quotes();
  assert.equal(fallbackList.items[0].last, 120.5, 'falls back to FMP quote when Twelve Data fails');
  assert.ok(fmpCalls.includes('/stable/quote'), 'FMP quote called only after Twelve Data failed');
});

// ---- 7. The shared Markets cache policy on the phone (FMP, Twelve Data; docs/markets.md 'Markets cache') ----
test('phone cache: a non-watchlist security never reaches IndexedDB; removal deletes; lists not yet known wait in memory', async () => {
  const { factory, data } = fakeIndexedDB();
  const backend = await cacheMod.createMarketsIndexedDbBackend(factory);
  const cache = new cacheMod.MarketsCache(backend, { now: () => Date.UTC(2026, 11, 18) });
  await cache.init();
  // Before the desk passes the watchlists, security data waits in memory.
  cache.setJson('fmp:quote:NWTQ', { symbol: 'NWTQ', last: 1 });
  await cache.flush();
  assert.equal(data.has('fmp:quote:NWTQ'), false);
  assert.equal(cache.getJson('fmp:quote:NWTQ')?.last, 1);
  cache.setWatchlists({ fmp: ['NWTQ'], 'twelve-data': ['NWTQ'], bloomberg: ['CTSO HK Equity'] });
  await cache.flush();
  assert.equal(data.has('fmp:quote:NWTQ'), true, 'written once its symbol is listed');
  // Not on any list: memory only, never IndexedDB.
  cache.setJson('fmp:ep:inc-a:OTHR', { data: [{ date: '2026-09-30', revenue: 1 }], asOf: 1 });
  cache.setSecurity('fmp', 'company', 'OTHR', { view: { symbol: 'OTHR', asOf: '2026-12-18T00:00:00Z' } });
  await cache.flush();
  assert.deepEqual([...data.keys()].filter(key => key.includes('OTHR')), []);
  assert.equal(cache.getJson('fmp:ep:inc-a:OTHR')?.data.length, 1, 'answered from memory for the session');
  // A bridge provider's snapshot follows that provider's own list.
  cache.setSecurity('bloomberg', 'company', 'CTSO HK Equity', { view: { symbol: 'CTSO HK Equity', asOf: '2026-12-18T00:00:00Z' } });
  await cache.flush();
  assert.equal(data.has('view:sec:bloomberg:company:CTSO HK Equity'), true);
  assert.deepEqual(plain(cache.stats()), { securities: 2, bytes: cache.usedBytes });
  // Removal from the watchlist deletes its stored entries at once.
  cache.setWatchlists({ fmp: [], 'twelve-data': [], bloomberg: ['CTSO HK Equity'] });
  await cache.flush();
  assert.equal(data.has('fmp:quote:NWTQ'), false);
  assert.equal(cache.getJson('fmp:quote:NWTQ'), undefined);
  // A provider whose list is unknown (bridge offline) keeps its snapshots untouched.
  cache.setWatchlists({ fmp: [] });
  await cache.flush();
  assert.equal(data.has('view:sec:bloomberg:company:CTSO HK Equity'), true);
  // Clear deletes the whole cache.
  cache.clearAll();
  await cache.flush();
  assert.deepEqual([...data.keys()].filter(key => key !== '__index__'), []);
  assert.deepEqual(plain(cache.stats()), { securities: 0, bytes: 0 });
});

test('phone cache: dated rows older than five years are dropped on write and at open', async () => {
  const { factory, data } = fakeIndexedDB();
  const backend = await cacheMod.createMarketsIndexedDbBackend(factory);
  let clock = Date.UTC(2026, 11, 18);
  const cache = new cacheMod.MarketsCache(backend, { now: () => clock });
  await cache.init();
  cache.setWatchlists({ fmp: ['NWTQ'] });
  const rows = [{ date: '2021-12-17', eps: 1 }, { date: '2021-12-18', eps: 2 }, { date: '2026-09-30', eps: 3 }];
  cache.setJson('fmp:ep:inc-a:NWTQ', { data: rows, asOf: clock });
  assert.deepEqual(plain(cache.getJson('fmp:ep:inc-a:NWTQ').data.map(row => row.eps)), [2, 3]);
  cache.setJson('fmp:ep:est-a:NWTQ', { data: [{ epsAvg: 4 }], asOf: clock });
  await cache.flush();
  // A year later the next open rewrites the entry without the rows that left the window.
  clock = Date.UTC(2027, 11, 19);
  const reopened = new cacheMod.MarketsCache(backend, { now: () => clock });
  await reopened.init();
  await reopened.flush();
  await settle();
  assert.deepEqual(plain(reopened.getJson('fmp:ep:inc-a:NWTQ').data.map(row => row.eps)), [3]);
  assert.deepEqual(JSON.parse(data.get('fmp:ep:inc-a:NWTQ')).value.data.map(row => row.eps), [3]);
  assert.deepEqual(plain(reopened.getJson('fmp:ep:est-a:NWTQ').data), [{ epsAvg: 4 }], 'undated current values are kept');
});

test('FMP: the next day reads only current values; statements and segments wait for an earnings date', async () => {
  let clock = Date.UTC(2026, 11, 10, 15);
  let earnings = [{ date: '2026-10-29', epsActual: 3.15, epsEstimated: 3.05 }, { date: '2027-01-28', epsEstimated: 3.3 }];
  const calls = [];
  const fakeFetch = async url => {
    calls.push(url.pathname + (url.searchParams.get('period') ? `:${url.searchParams.get('period')}` : ''));
    const path = url.pathname;
    if (path === '/stable/quote') return Response.json([{ symbol: 'NWTQ', name: 'Northwind Devices', price: 120, previousClose: 118, exchange: 'NASDAQ', timestamp: Math.floor(clock / 1000) }]);
    if (path === '/stable/profile') return Response.json([{ symbol: 'NWTQ', companyName: 'Northwind Devices', currency: 'USD', exchange: 'NASDAQ', marketCap: 120e9, price: 120 }]);
    if (path === '/stable/income-statement') return Response.json([{ date: '2026-09-26', reportedCurrency: 'USD', fiscalYear: '2026', revenue: 47e9, operatingIncome: 14e9, epsDiluted: 11, weightedAverageShsOutDil: 1e9 }]);
    if (path === '/stable/balance-sheet-statement') return Response.json([{ date: '2026-09-26', reportedCurrency: 'USD', netDebt: -5e9 }]);
    if (path === '/stable/analyst-estimates') return Response.json([{ date: '2027-09-25', revenueAvg: 52e9, epsAvg: 12.5, numAnalystsEps: 20 }]);
    if (path === '/stable/earnings') return Response.json(earnings);
    if (path === '/stable/revenue-product-segmentation') return Response.json([{ date: '2026-09-26', fiscalYear: 2026, data: { Hardware: 30e9 } }]);
    return Response.json([]);
  };
  const rate = { load: async () => '', save: async () => {} };
  const cache = new cacheMod.MarketsCache(cacheMod.createMemoryMarketsCacheBackend(), { now: () => clock });
  await cache.init();
  cache.setWatchlists({ fmp: ['NWTQ'] });
  const reader = fmpMod.createFmpReader(fakeFetch, () => clock, rate, cache);
  await reader.company('NWTQ', 'invented-fmp');
  const closed = ['/stable/income-statement:annual', '/stable/income-statement:quarter', '/stable/balance-sheet-statement:quarter',
    '/stable/revenue-product-segmentation:annual'];
  for (const call of closed) assert.ok(calls.includes(call), call);
  // Next day: quote, estimates, earnings, targets and grades again; no statement or segment call.
  clock += 86_400_000;
  calls.length = 0;
  await reader.company('NWTQ', 'invented-fmp');
  assert.deepEqual(calls.filter(call => closed.includes(call)), []);
  assert.ok(calls.includes('/stable/analyst-estimates:annual') && calls.includes('/stable/earnings'));
  // Within 12 hours of that read nothing but the quote is asked again.
  clock += 6 * 3_600_000;
  calls.length = 0;
  await reader.company('NWTQ', 'invented-fmp');
  assert.deepEqual(calls.filter(call => call !== '/stable/quote'), []);
  // The next earnings date passes: statements are read once more after it, then kept again.
  clock = Date.UTC(2027, 0, 30, 15);
  earnings = [{ date: '2027-01-28', epsActual: 3.4, epsEstimated: 3.3 }, ...earnings];
  calls.length = 0;
  await reader.company('NWTQ', 'invented-fmp');
  await reader.company('NWTQ', 'invented-fmp');
  assert.equal(calls.filter(call => call === '/stable/income-statement:annual').length, 1, calls.join(', '));
  clock += 3 * 86_400_000;
  calls.length = 0;
  await reader.company('NWTQ', 'invented-fmp');
  assert.deepEqual(calls.filter(call => closed.includes(call)), []);
});

test('phone cache size: 30 watchlist securities with five years of daily data and fundamentals fit far below the guard', async () => {
  const cache = new cacheMod.MarketsCache(cacheMod.createMemoryMarketsCacheBackend(), { now: () => Date.UTC(2026, 11, 18) });
  await cache.init();
  const symbols = Array.from({ length: 30 }, (_, i) => `INV${String(i).padStart(2, '0')}`);
  cache.setWatchlists({ fmp: symbols });
  const statement = (date, i) => Object.fromEntries([['date', date], ['symbol', 'INV00'], ['reportedCurrency', 'USD'], ['fiscalYear', '2026'],
    ...Array.from({ length: 36 }, (_, f) => [`field${f}`, 1e9 + f * 1234567.89 + i])]);
  const days = Array.from({ length: 1260 }, (_, i) => ({ date: new Date(Date.UTC(2026, 11, 18) - i * 86_400_000 * 1.45).toISOString().slice(0, 10),
    price: 100 + i / 7, volume: 1_000_000 + i }));
  for (const symbol of symbols) {
    cache.setJson(`fmp:quote:${symbol}`, { symbol, last: 120.5, change: 1.2, changePct: 1.01, currency: 'USD', asOf: '2026-12-18T15:00:00Z' });
    cache.setJson(`fmp:profile:${symbol}`, { symbol, companyName: 'Invented Company Incorporated', currency: 'USD', exchange: 'NASDAQ', description: 'x'.repeat(1500) });
    cache.setJson(`fmp:ep:inc-a:${symbol}`, { data: Array.from({ length: 5 }, (_, i) => statement(`${2025 - i}-09-30`, i)), asOf: 1 });
    cache.setJson(`fmp:ep:inc-q:${symbol}`, { data: Array.from({ length: 4 }, (_, i) => statement(`2026-0${i + 3}-30`, i)), asOf: 1 });
    cache.setJson(`fmp:ep:bs-q:${symbol}`, { data: [statement('2026-09-30', 0)], asOf: 1 });
    cache.setJson(`fmp:ep:est-a:${symbol}`, { data: Array.from({ length: 10 }, (_, i) => ({ date: `${2027 + i}-09-30`, revenueAvg: 5e10, epsAvg: 12.5, numAnalystsEps: 20, ebitAvg: 1.6e10 })), asOf: 1 });
    cache.setJson(`fmp:ep:earn:${symbol}`, { data: Array.from({ length: 12 }, (_, i) => ({ date: `2026-${String(12 - i).padStart(2, '0')}-01`, epsActual: 3.1, epsEstimated: 3 })), asOf: 1 });
    cache.setJson(`fmp:ep:seg-p:${symbol}`, { data: Array.from({ length: 5 }, (_, i) => ({ date: `${2025 - i}-09-30`, data: { Hardware: 3e10, Cloud: 1.7e10, Services: 9e9 } })), asOf: 1 });
    cache.setJson(`fmp:daily:${symbol}`, { day: '2026-12-18', view: { symbol, points: days } });
    cache.setSecurity('fmp', 'company', symbol, { view: { symbol, asOf: '2026-12-18T15:00:00Z', annual: Array.from({ length: 10 }, (_, i) => ({ label: `FY${2021 + i}`, revenueM: 47000, ebitM: 14000, eps: 11 })),
      analysts: { history: Array.from({ length: 130 }, (_, i) => ({ date: `2026-01-${String(1 + (i % 28)).padStart(2, '0')}`, buy: 9, hold: 5, sell: 1, target: 50, price: 40 })) } } });
  }
  const { securities, bytes } = cache.stats();
  console.log(`[measure] phone cache, 30 watchlist securities, 5 years daily + fundamentals: ${(bytes / 1024 / 1024).toFixed(2)} MB`);
  assert.equal(securities, 30);
  assert.ok(bytes < cacheMod.MARKETS_CACHE_LIMIT_BYTES / 4, `${bytes} bytes`);
  for (const symbol of symbols) assert.ok(cache.getJson(`fmp:daily:${symbol}`), 'nothing was moved to memory by the guard');
});
