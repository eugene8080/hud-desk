import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMarkets } from '../bridge/markets.mjs';
import { bloombergStockListing } from '../bridge/markets-bloomberg.mjs';
import { appLoader } from './app-loader.mjs';

const load = appLoader({ globals: { AbortSignal } });
const { parseMarketLookup, marketSearchTerm, rankedMarketMatches, resolveMarketLookup, spokenMarketExchange } = load('markets-lookup');
const { createVoiceMarketDirectory, phoneticMarketLookups } = load('markets-voice-directory');
const { matchWakeCommand, wakeVocabulary } = load('wake-word');

test('stock phrases keep the lookup and destination separate from ordinary paging and matching', () => {
  for (const [utterance, query, ticker, exchange, view] of [
    ['Okay Krakora, open up the stock chart for AeroVironment', 'AeroVironment', false, undefined, 'chart'],
    ['Open up the stock page for AVAV US Equity.', 'AVAV', true, 'US', 'page'],
    ['show me the stock chart for A V A V', 'AVAV', true, undefined, 'chart'],
    ['avav chart', 'AVAV', true, undefined, 'chart'],
    ['stock page for 700 HK Equity', '700', true, 'HK', 'page'],
    ['A V A V US equity', 'AVAV', true, 'US', 'page'],
    ['stock page for FAB LN', 'FAB', true, 'LN', 'page'],
    ['stock page for Ford', 'Ford', false, undefined, 'page'],
    ['Okay Krakora, bring me the stock chart for AVAV', 'AVAV', true, undefined, 'chart'],
    ['bring up the stock chart for aerovironment please', 'aerovironment', false, undefined, 'chart'],
    ['pull up stock charts for oracle', 'oracle', false, undefined, 'chart'],
    ['bring me a stock chart for ticker A. V. A. V.', 'AVAV', true, undefined, 'chart'],
    ['stock chart for G-O-O-G', 'GOOG', true, undefined, 'chart'],
    ['goog U S', 'GOOG', true, 'US', 'page'],
    ['stock chart for alpha victor alpha victor', 'AVAV', true, undefined, 'chart'],
    ['stock chart for Tencent in Hong Kong', 'Tencent', false, 'HK', 'chart'],
  ]) {
    // Typed search parses these; wake-word no longer does (navigation only, docs/jarvis-navigation.md).
    assert.equal(matchWakeCommand(utterance), undefined, utterance);
    const command = parseMarketLookup(utterance);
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
  assert.equal(parseMarketLookup('Okay Krakora, find a stock').query, '');
  assert.equal(parseMarketLookup('Tencent'), undefined);
  assert.equal(parseMarketLookup('Tencent', true).query, 'Tencent');
  assert.equal(spokenMarketExchange('Hong Kong'), 'HK');
  assert.equal(spokenMarketExchange('U. S.'), 'US');
  for (const [phrase, id] of [
    ['stock chart for Google on Bloomberg', 'bloomberg'],
    ['stock chart for Tencent from Twelve Data', 'twelve-data'],
    ['stock page for Oracle from F M P', 'fmp'],
  ]) assert.equal(parseMarketLookup(phrase).source, id, phrase);
});

test('Bloomberg instrument parse keys produce usable security IDs and prefer an exact unqualified US match', () => {
  const rows = [
    { symbol: 'AVAV US<equity>', name: 'AeroVironment Inc (U.S.)' },
    { symbol: 'AVAV UW<equity>', name: 'AeroVironment Inc (NASDAQ GS)' },
    { symbol: 'AVAV US 03/19/27 C150<equity>', name: 'Calls on AVAV US' },
    { symbol: 'ORCL US<equity>', name: 'Oracle Corp (U.S.)' },
    { symbol: 'ORCL UN<equity>', name: 'Oracle Corp (New York)' },
    { symbol: 'ORCL CN<equity>', name: 'Oracle Commodity Holding Corp (Canada)' },
    { symbol: '4716 JP<equity>', name: 'Oracle Corp Japan (Japan)' },
  ].map(bloombergStockListing).filter(Boolean);
  assert.equal(rows.length, 6);
  for (const [phrase, symbol] of [
    ['bring me the stock chart for AVAV', 'AVAV US Equity'], ['stock chart for aerovironment', 'AVAV US Equity'],
    ['stock chart for ORCL', 'ORCL US Equity'], ['stock chart for oracle', 'ORCL US Equity'],
    ['ORCL CN Equity', 'ORCL CN Equity'],
  ]) {
    assert.deepEqual([...rankedMarketMatches(parseMarketLookup(phrase), rows)].map(match => match.symbol), [symbol], phrase);
  }
});

test('the preferred source gets the first direct quote and fallback requires consent', async () => {
  const traces = [];
  const loop = [
    { id: 'bloomberg', search: async () => { throw new Error('not-entitled'); },
      verify: async symbol => { assert.equal(symbol, 'AVAV US Equity'); return undefined; } },
    { id: 'fmp', search: async () => [{ symbol: 'ZZZ', name: 'Unrelated Co' }],
      verify: async symbol => ({ symbol, name: 'AeroVironment Inc' }) },
    { id: 'twelve-data', search: async () => [] },
  ];
  const found = await resolveMarketLookup(parseMarketLookup('AVAV chart'), loop, row => traces.push(row), () => true);
  assert.equal(found.provider, 'fmp');
  assert.equal(found.fallbackFrom, 'bloomberg');
  assert.equal(found.matches[0].symbol, 'AVAV');
  assert.equal(JSON.stringify(traces.map(row => [row.provider, row.stage, row.query, row.count, row.error])), JSON.stringify([
    ['bloomberg', 'search', 'AVAV', 0, 'not-entitled'], ['bloomberg', 'direct', 'AVAV US Equity', 0, 'none'],
    ['fmp', 'search', 'AVAV', 1, 'none'], ['fmp', 'direct', 'AVAV', 1, 'none'],
    ['bloomberg', 'search', 'AVAV US', 0, 'not-entitled'],
  ]));
  traces.length = 0;
  assert.equal(await resolveMarketLookup(parseMarketLookup('stock chart for Oracle'), loop, event => traces.push(event), () => true), undefined);
  assert.ok(traces.every(({ stage }) => stage === 'search'));
});

test('desk stock fallback uses each configured phone key and preserves the selected source', async () => {
  const { createDeskMarkets } = load('markets-desk');
  const { sampleMarkets } = load('markets-demo');
  const saved = new Map([['markets-source', 'bloomberg'], ['markets-fmp-key', 'fixture-fmp'], ['markets-twelve-key', 'fixture-twelve']]);
  const calls = [], traces = [];
  let fmpMatch = true;
  const desk = createDeskMarkets({ get: async k => saved.get(k), set: async (k, v) => saved.set(k, v) }, {
    lookup: async (lookup, provider) => {
      calls.push([provider, lookup.query]);
      return [];
    },
  }, () => true, async (url, init) => {
    const request = new URL(url);
    if (request.pathname === '/stable/search-name') {
      assert.equal(request.searchParams.get('apikey'), 'fixture-fmp');
      calls.push(['fmp', request.searchParams.get('query')]);
      return Response.json(fmpMatch ? [{ symbol: 'AVAV', name: 'AeroVironment Inc', exchangeShortName: 'NASDAQ' }] : []);
    }
    assert.equal(request.pathname, '/symbol_search');
    assert.equal(new Headers(init.headers).get('authorization'), 'apikey fixture-twelve');
    calls.push(['twelve-data', request.searchParams.get('symbol')]);
    return Response.json({ data: [{ symbol: 'ORCL', instrument_name: 'Oracle Corporation', exchange: 'NYSE', mic_code: 'XNYS', instrument_type: 'Common Stock' }] });
  });
  desk.useAutomaticSource(sampleMarkets, () => [{ id: 'bloomberg' }]);
  await desk.init();
  const resolve = phrase => desk.lookupSpoken(parseMarketLookup(phrase), desk.selectedProvider(), () => true, row => traces.push(row));
  const avav = await resolve('stock chart for AeroVironment');
  assert.equal(avav.provider, 'fmp');
  assert.equal(avav.fallbackFrom, 'bloomberg');
  assert.equal(avav.matches[0].symbol, 'AVAV');
  fmpMatch = false;
  const oracle = await resolve('stock chart for Oracle');
  assert.equal(oracle.provider, 'twelve-data');
  assert.equal(oracle.fallbackFrom, 'bloomberg');
  assert.equal(oracle.matches[0].symbol, 'ORCL');
  assert.deepEqual(calls, [['bloomberg', 'AeroVironment'], ['bloomberg', 'AVAV'], ['fmp', 'AeroVironment'],
    ['bloomberg', 'Oracle'], ['bloomberg', 'ORCL'], ['fmp', 'Oracle'], ['twelve-data', 'Oracle']]);
  assert.equal(desk.stockSourceConfigured('fmp'), true);
  assert.equal(desk.stockSourceConfigured('twelve-data'), true);
  assert.equal(desk.selectedProvider(), 'bloomberg');
  assert.ok(!JSON.stringify(traces).includes('fixture-'));
});

test('search filters the spoken exchange and keeps multiple plausible listings for confirmation', () => {
  const rows = [
    { symbol: 'AVAV US Equity', name: 'AeroVironment Inc' },
    { symbol: 'AVAV LN Equity', name: 'AeroVironment Depositary Receipt' },
    { symbol: 'AVA US Equity', name: 'Avanti Industries' },
  ];
  const matches = phrase => [...rankedMarketMatches(parseMarketLookup(phrase), rows)].map(item => item.symbol);
  assert.deepEqual(matches('open stock page for AeroVironment'), ['AVAV US Equity']);
  assert.deepEqual(matches('AVAV US Equity'), ['AVAV US Equity']);
  assert.deepEqual(matches('AVAV HK Equity'), []);
  const ford = [
    { symbol: 'FORD US Equity', name: 'Forward Industries' },
    { symbol: 'F US Equity', name: 'Ford Motor Company' },
  ];
  assert.equal(rankedMarketMatches(parseMarketLookup('stock page for Ford'), ford)[0].symbol, 'F US Equity');
  assert.equal(rankedMarketMatches(parseMarketLookup('FORD US Equity'), ford)[0].symbol, 'FORD US Equity');
  const choices = [
    { symbol: 'GOOGL US Equity', name: 'Alphabet Inc Class A (U.S.)' },
    { symbol: 'GOOG US Equity', name: 'Alphabet Inc Class C (U.S.)' },
  ];
  const google = parseMarketLookup('stock chart for Alphabet');
  assert.deepEqual([...rankedMarketMatches(google, choices, { watchlist: ['GOOG US Equity'] })].map(row => row.symbol),
    ['GOOG US Equity', 'GOOGL US Equity']);
  assert.equal(rankedMarketMatches(google, choices, { recent: ['GOOG US Equity'] })[0].symbol, 'GOOG US Equity');
});

test('glued exchanges resolve before unqualified guesses, and failed repairs keep the literal', async () => {
  const rows = {
    'GOOG US': [{ symbol: 'GOOGL US Equity', name: 'Alphabet Inc A' }, { symbol: 'GOOG US Equity', name: 'Alphabet Inc C' }],
    'AAPL US': [{ symbol: 'AAPL US Equity', name: 'Apple Inc' }],
    Alphabet: [{ symbol: 'GOOG SW Equity', name: 'Alphabet Inc C' }, { symbol: 'GOOG US Equity', name: 'Alphabet Inc C' }],
    GOOGUS: [{ symbol: 'GOOGUS SW Equity', name: 'Swiss Decoy' }],
    // A name with a market searches "<name> <code>" on Bloomberg (marketSearchTerm).
    'tencent HK': [{ symbol: '700 HK Equity', name: 'Tencent Holdings Limited' }],
    FOCUS: [{ symbol: 'FOCUS LN Equity', name: 'Focus Limited' }],
  };
  const requests = [];
  const provider = { id: 'bloomberg', search: async lookup => {
    const term = marketSearchTerm(lookup, 'bloomberg');
    requests.push(term);
    return rows[term] ?? [];
  } };
  for (const [phrase, symbol] of [
    ['googus', 'GOOG US Equity'], ['GOOG US', 'GOOG US Equity'], ['aaplus chart', 'AAPL US Equity'],
    ['stock chart for tencenthk', '700 HK Equity'], ['Google', 'GOOG US Equity'], ['stock chart for focus', 'FOCUS LN Equity'],
  ]) {
    const result = await resolveMarketLookup(parseMarketLookup(phrase), [provider], () => {}, () => true);
    assert.ok(result, phrase);
    assert.equal(result.matches[0].symbol, symbol, phrase);
  }
  assert.ok(!requests.includes('GOOGUS'));
});

test('Twelve Data can discover the ticker while Bloomberg retains the open', async () => {
  const primaryCalls = [];
  let canVerify = true;
  const bloomberg = { id: 'bloomberg', search: async () => [], verify: async symbol => {
    primaryCalls.push(symbol);
    return canVerify ? { symbol, name: 'Alphabet Inc' } : undefined;
  } };
  const twelve = { id: 'twelve-data', search: async () => [{ symbol: 'GOOGL', exchange: 'NASDAQ', name: 'Alphabet Inc' }] };
  const request = parseMarketLookup('stock chart for Google');
  const resolve = () => resolveMarketLookup(request, [bloomberg, twelve], () => {}, () => true);
  const match = await resolve();
  assert.equal(match.provider, 'bloomberg');
  assert.equal(match.matches[0].symbol, 'GOOGL US Equity');
  assert.deepEqual(primaryCalls, ['GOOGL US Equity']);
  canVerify = false;
  const alternative = await resolve();
  assert.equal(alternative.fallbackFrom, 'bloomberg');
  assert.equal(alternative.provider, 'twelve-data');
});

test('phonetic names and clipped tickers are verified on the preferred provider and offered for confirmation', async () => {
  const rows = [['AVAV', 'AeroVironment, Inc.', 'US'], ['AVA', 'Avista Corp', 'US']];
  const context = [{ symbol: 'AVAV US Equity', name: 'AeroVironment' }];
  const provider = { id: 'bloomberg', search: async request => rows.filter(([ticker]) => ticker === request.query)
    .map(([ticker, name]) => ({ symbol: ticker + ' US Equity', name })) };
  for (const phrase of ['arrow environment', 'air o vironment', 'aero vironment', 'ava', 'a v a']) {
    const lookup = parseMarketLookup(`stock chart for ${phrase}`);
    const result = await resolveMarketLookup(lookup, [provider], () => {}, () => true,
      { phonetic: request => phoneticMarketLookups(request, rows, context) });
    assert.equal(result.matches[0].symbol, 'AVAV US Equity', phrase);
    assert.equal(result.phonetic, true);
  }
  // The Jarvis transcription prompt names commands and row numbers only, never securities or lookup words.
  const hint = wakeVocabulary(new Set(['markets']), 4);
  assert.doesNotMatch(hint, /Stocks:|stock chart|stock page/);
  assert.match(hint, /Numbered choices: one, two, three, four/);
});

test('the keyless directory caches by exchange, deduplicates concurrent fills, and refreshes after a month', async () => {
  const store = new Map(), calls = [];
  let now = 1;
  const directory = createVoiceMarketDirectory({
    getJson: key => store.get(key),
    setJson: (key, value) => store.set(key, value),
  }, async url => {
    const request = new URL(url);
    assert.equal(request.searchParams.get('type'), 'Common Stock');
    assert.equal(request.searchParams.has('apikey'), false);
    calls.push(request.searchParams.get('exchange'));
    return Response.json({ data: [{ symbol: '0700', name: 'Tencent Holdings Limited', type: 'Common Stock' }] });
  }, () => now);
  await Promise.all([directory.warm('HK'), directory.warm('HK')]);
  assert.deepEqual(calls, ['HKEX']);
  assert.equal(directory.rows()[0][1], 'Tencent Holdings Limited');
  await directory.warm('HK');
  assert.equal(calls.length, 1);
  now += 30 * 24 * 60 * 60 * 1000;
  await directory.warm('HK');
  assert.deepEqual(calls, ['HKEX', 'HKEX']);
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
  // Every instrument type is kept and classed from instrument_type (asset classes, 2026-12-16); the ranking narrows.
  assert.deepEqual(matches.map(match => [match.symbol, match.assetClass]), [['700:HKEX', 'equity'], ['700', 'bond']]);
  assert.equal(rankedMarketMatches(parseMarketLookup('700 HK equity'), matches).length, 1);
  assert.equal(reader.creditsToday(), 1);
});

test('company names resolve across Bloomberg, FMP and Twelve Data', async () => {
  const { createFmpReader } = load('markets-fmp');
  const { createTwelveDataReader } = load('markets-twelve-data');
  for (const [name, ticker, country, market, exchange] of [
    ['Alphabet', 'GOOG', 'United States', 'US', 'NASDAQ'], ['AeroVironment', 'AVAV', 'United States', 'US', 'NASDAQ'],
    ['Oracle', 'ORCL', 'United States', 'US', 'NYSE'], ['Tencent', '0700', 'Hong Kong', 'HK', 'HKEX'],
  ]) {
    const { query, ...lookup } = parseMarketLookup(`stock chart for ${name}`);
    const company = `${name} ${market === 'HK' ? 'Holdings Limited' : 'Inc'}`;
    const fmpSymbol = market === 'HK' ? ticker + '.HK' : ticker;
    const fmp = createFmpReader(async url => {
      const request = new URL(url);
      assert.equal(request.pathname, '/stable/search-name');
      assert.equal(request.searchParams.get('query'), name);
      return Response.json([{ symbol: fmpSymbol, name: company, exchangeShortName: exchange }]);
    });
    const twelve = createTwelveDataReader(async url => {
      assert.equal(new URL(url).searchParams.get('symbol'), name);
      return Response.json({ data: [
        { symbol: ticker, instrument_name: company, exchange, country, instrument_type: 'Common Stock' },
        ...(name === 'Tencent' ? [{ symbol: 'TCEHY', instrument_name: company, exchange: 'OTC', instrument_type: 'American Depositary Receipt' }] : []),
      ] });
    });
    const request = { ...lookup, query };
    assert.equal(rankedMarketMatches(request, await fmp.lookup(request, 'fake-fmp-key'))[0].symbol, fmpSymbol);
    assert.equal(rankedMarketMatches(request, await twelve.lookup(request, 'fake-twelve-key'))[0].symbol,
      market === 'HK' ? ticker + ':HKEX' : ticker);
    assert.equal(rankedMarketMatches(request, [bloombergStockListing({ symbol: `${ticker} ${market}<equity>`, name: company })])[0].symbol,
      `${ticker} ${market} Equity`);
  }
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
