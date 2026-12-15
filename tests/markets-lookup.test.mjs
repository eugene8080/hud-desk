import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMarkets } from '../bridge/markets.mjs';
import { appLoader } from './app-loader.mjs';

const load = appLoader({ globals: { AbortSignal } });
const { parseMarketLookup, marketSearchTerm, rankedMarketMatches } = load('markets-lookup');
const { matchWakeCommand } = load('wake-word');

test('stock phrases keep the lookup and destination separate from ordinary paging and matching', () => {
  for (const [utterance, query, ticker, exchange, view] of [
    ['Hey Jarvis, open up the stock chart for AeroVironment', 'AeroVironment', false, undefined, 'chart'],
    ['Open up the stock page for AVAV US Equity.', 'AVAV', true, 'US', 'page'],
    ['show me the stock chart for A V A V', 'AVAV', true, undefined, 'chart'],
    ['avav chart', 'AVAV', true, undefined, 'chart'],
    ['stock page for 700 HK Equity', '700', true, 'HK', 'page'],
    ['A V A V US equity', 'AVAV', true, 'US', 'page'],
    ['stock page for FAB LN', 'FAB', true, 'LN', 'page'],
    ['stock page for Ford', 'Ford', false, undefined, 'page'],
  ]) {
    const command = matchWakeCommand(utterance)?.stock;
    assert.ok(command, utterance);
    assert.equal(command.query, query);
    assert.equal(command.ticker, ticker);
    assert.equal(command.exchange, exchange);
    assert.equal(command.view, view);
  }
  assert.equal(matchWakeCommand('Next page.'), 'next');
  assert.equal(matchWakeCommand('Page 12.')?.page, 12);
  assert.equal(parseMarketLookup('Please show my hotel booking'), undefined);
  assert.equal(parseMarketLookup('read page'), undefined);
  assert.equal(marketSearchTerm(parseMarketLookup('700 HK Equity'), 'fmp'), '0700.HK');
  assert.equal(marketSearchTerm(parseMarketLookup('FAB LN Equity'), 'fmp'), 'FAB.L');
  assert.equal(marketSearchTerm(parseMarketLookup('FAB LN Equity'), 'bloomberg'), 'FAB LN');
});

test('search filters the spoken exchange and keeps multiple plausible listings for confirmation', () => {
  const rows = [
    { symbol: 'AVAV US Equity', name: 'AeroVironment Inc' },
    { symbol: 'AVAV LN Equity', name: 'AeroVironment Depositary Receipt' },
    { symbol: 'AVA US Equity', name: 'Avanti Industries' },
  ];
  const matches = phrase => [...rankedMarketMatches(parseMarketLookup(phrase), rows)].map(item => item.symbol);
  assert.deepEqual(matches('open stock page for AeroVironment'), ['AVAV US Equity', 'AVAV LN Equity']);
  assert.deepEqual(matches('AVAV US Equity'), ['AVAV US Equity']);
  assert.deepEqual(matches('AVAV HK Equity'), []);
  const ford = [
    { symbol: 'FORD US Equity', name: 'Forward Industries' },
    { symbol: 'F US Equity', name: 'Ford Motor Company' },
  ];
  assert.equal(rankedMarketMatches(parseMarketLookup('stock page for Ford'), ford)[0].symbol, 'F US Equity');
  assert.equal(rankedMarketMatches(parseMarketLookup('FORD US Equity'), ford)[0].symbol, 'FORD US Equity');
});

test('FMP name and ticker searches use quota accounting and do not fetch or write a watchlist', async () => {
  const { createFmpReader } = load('markets-fmp');
  const calls = [];
  const reader = createFmpReader(async url => {
    calls.push(new URL(url));
    return Response.json([{ symbol: 'AVAV', name: 'AeroVironment Inc', exchange: 'NASDAQ' }]);
  });
  const name = await reader.lookup(parseMarketLookup('stock chart for AeroVironment'), 'fake-fmp-key');
  const ticker = await reader.lookup(parseMarketLookup('AVAV US Equity'), 'fake-fmp-key');
  assert.equal(name[0].symbol, 'AVAV');
  assert.equal(ticker[0].symbol, 'AVAV');
  assert.deepEqual(calls.map(url => [url.pathname, url.searchParams.get('query')]), [
    ['/stable/search-name', 'AeroVironment'], ['/stable/search-symbol', 'AVAV'],
  ]);
  assert.equal(reader.callsToday(), 2);
});

test('Twelve Data symbol discovery preserves a foreign venue and debits one credit', async () => {
  const { createTwelveDataReader } = load('markets-twelve-data');
  const reader = createTwelveDataReader(async url => {
    assert.equal(new URL(url).pathname, '/symbol_search');
    return Response.json({ data: [
      { symbol: '700', instrument_name: 'Example Holdings', exchange: 'HKEX', mic_code: 'XHKG', instrument_type: 'Common Stock' },
      { symbol: '700', instrument_name: 'Unrelated Notes', exchange: 'NYSE', mic_code: 'XNYS', instrument_type: 'Bond' },
    ] });
  });
  const matches = await reader.lookup(parseMarketLookup('700 HK equity'), 'fake-twelve-key');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].symbol, '700:HKEX');
  assert.equal(rankedMarketMatches(parseMarketLookup('700 HK equity'), matches).length, 1);
  assert.equal(reader.creditsToday(), 1);
});

test('bridge lookup asks the selected provider once and leaves its watchlist unchanged', async () => {
  const calls = [];
  const dir = await mkdtemp(join(tmpdir(), 'jarvis-markets-'));
  const markets = createMarkets({ dir, providers: [{
    id: 'bloomberg', name: 'Bloomberg fixture', source: 'Demo',
    normalize: symbol => symbol,
    lookup: async query => {
      calls.push(query);
      return [{ symbol: 'AVAV US Equity', name: 'AeroVironment Inc' }];
    },
  }] });
  try {
    const settings = markets.routes['GET /api/markets/settings'];
    const lookup = markets.routes['GET /api/markets/lookup'];
    const before = await settings();
    await assert.rejects(lookup(new URLSearchParams({ q: 'invalid\nquery' })), { status: 400 });
    const matches = await lookup(new URLSearchParams({ q: 'AVAV US', provider: 'bloomberg' }));
    assert.equal(matches[0].symbol, 'AVAV US Equity');
    assert.deepEqual(calls, ['AVAV US']);
    assert.deepEqual(await settings(), before);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
