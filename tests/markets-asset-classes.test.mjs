// Markets lookup across every asset class (2026-12-16; app/src/markets-asset-class.ts, app/src/markets-lookup.ts,
// docs/markets.md "Asset classes"). Eugene, 2026-12-15: "I don't want to create custom mappings for every random
// security and cryptocurrency ... it needs to be much more systematic". The class comes only from provider metadata.
// Bloomberg rows: tests/fixtures/bloomberg-lookup-asset-classes.json, recorded from the live Terminal through the
// worktree's worker (public instruments). Twelve Data and FMP rows: the documented response shapes of
// /symbol_search and /stable/search-name (no key on the PC; fixture-tested only).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bloombergStockListing } from '../bridge/markets-bloomberg.mjs';
import { createJevIntent } from '../bridge/jev-intent.mjs';
import { createVoiceIntent } from '../bridge/voice-intent.mjs';
import { appLoader } from './app-loader.mjs';

const load = appLoader({ globals: { AbortSignal } });
const classes = load('markets-asset-class');
const { bloombergClass, twelveClass, fmpClass, symbolClass, priceDigits, rememberAssetClass, assetClassOf, forgetAssetClasses } = classes;
const { parseMarketLookup, resolveMarketLookup, marketSearchTerm, rankedMarketMatches } = load('markets-lookup');
const { understandStock, stockAssetClasses } = load('voice-intent');
const { instrumentPrice } = load('markets');
const { companyCandidate } = load('markets-company');
// Values made inside the app's VM have that realm's prototypes; compare their plain JSON form.
const same = (actual, expected, message) => assert.deepEqual(JSON.parse(JSON.stringify(actual)), expected, message);
const recorded = JSON.parse(readFileSync(new URL('./fixtures/bloomberg-lookup-asset-classes.json', import.meta.url), 'utf8'));

test('Bloomberg rows are classed from the yellow key, SECURITY_TYP / TYP2 and the pair currencies', () => {
  // Values as the live Terminal answered them on 2026-12-15 (docs/markets.md, "Asset classes").
  const cases = [
    [{ symbol: 'XBTUSD Curncy', type: 'CROSS', group: 'CRYPTO', base: 'XBT', currency: 'USD' }, { assetClass: 'crypto', base: 'XBT', quote: 'USD' }],
    [{ symbol: 'EURUSD Curncy', type: 'CROSS', group: 'CROSS', base: 'EUR', currency: 'USD' }, { assetClass: 'fx', base: 'EUR', quote: 'USD' }],
    // A SPOT row names the priced currency in CRNCY and the reference in BASE_CRNCY.
    [{ symbol: 'EUR Curncy', type: 'SPOT', group: 'SPOT', base: 'USD', currency: 'EUR' }, { assetClass: 'fx', base: 'EUR', quote: 'USD' }],
    // ISO 4217 metal codes make a pair a commodity: no name table.
    [{ symbol: 'XAU Curncy', type: 'SPOT', group: 'SPOT', base: 'USD', currency: 'XAU' }, { assetClass: 'commodity', base: 'XAU', quote: 'USD' }],
    [{ symbol: 'BTCA Curncy', type: 'Currency future.', group: 'Future', currency: 'USD' }, { assetClass: 'fx', derivative: true, quote: 'USD' }],
    [{ symbol: 'SPX Index', type: 'Equity Index', group: 'Index' }, { assetClass: 'index' }],
    [{ symbol: 'ESA Index', type: 'Physical index future.', group: 'Future' }, { assetClass: 'index', derivative: true }],
    [{ symbol: 'GCA Comdty', type: 'Physical commodity future.', group: 'Future' }, { assetClass: 'commodity', derivative: true }],
    [{ symbol: 'CT10 Govt', type: 'US GOVERNMENT', group: 'Note' }, { assetClass: 'bond' }],
    [{ symbol: 'GOOGL CDS USD SR 5Y D14 Corp', type: 'CREDIT DEFAULT SWAP', group: 'SINGLE NAME CDS' }, { assetClass: 'other', derivative: true }],
    [{ symbol: 'SPY US Equity', type: 'ETP', group: 'Mutual Fund' }, { assetClass: 'etf' }],
    [{ symbol: 'VFIAX US Equity', type: 'Open-End Fund', group: 'Mutual Fund' }, { assetClass: 'fund' }],
    [{ symbol: 'META Pfd', type: 'PUBLIC', group: 'Preferred Stock' }, { assetClass: 'other' }],
    [{ symbol: 'GOOGL US Equity', type: 'Common Stock', group: 'Common Stock' }, { assetClass: 'equity' }],
    [{ symbol: 'X US Equity', type: 'Equity WRT', group: 'Warrant' }, { assetClass: 'other', derivative: true }],
  ];
  for (const [row, facts] of cases) same({ ...bloombergClass(row) }, facts, row.symbol);
  assert.equal(bloombergClass({ symbol: 'AAPL' }), undefined);
});

test('Twelve Data instrument_type and FMP venue fields give the same classes', () => {
  same({ ...twelveClass('Digital Currency', 'BTC/USD') }, { assetClass: 'crypto', base: 'BTC', quote: 'USD' });
  same({ ...twelveClass('Physical Currency', 'EUR/USD') }, { assetClass: 'fx', base: 'EUR', quote: 'USD' });
  same({ ...twelveClass('Physical Currency', 'XAU/USD') }, { assetClass: 'commodity', base: 'XAU', quote: 'USD' });
  for (const [type, expected] of [['Common Stock', 'equity'], ['American Depositary Receipt', 'equity'], ['ETF', 'etf'],
    ['Mutual Fund', 'fund'], ['Index', 'index'], ['Bond', 'bond'], ['Preferred Stock', 'other'], ['Warrant', 'other']]) {
    assert.equal(twelveClass(type, 'X').assetClass, expected, type);
  }
  assert.equal(twelveClass(undefined, 'X'), undefined);
  same({ ...fmpClass('CRYPTO', 'BTCUSD', 'USD') }, { assetClass: 'crypto', base: 'BTC', quote: 'USD' });
  same({ ...fmpClass('FOREX', 'EURUSD', 'USD') }, { assetClass: 'fx', base: 'EUR', quote: 'USD' });
  same({ ...fmpClass('FOREX', 'XAUUSD', 'USD') }, { assetClass: 'commodity', base: 'XAU', quote: 'USD' });
  assert.equal(fmpClass('COMMODITY', 'GCUSD', 'USD').assetClass, 'commodity');
  assert.equal(fmpClass('INDEX', '^GSPC', 'USD').assetClass, 'index');
  assert.equal(fmpClass('NASDAQ', 'AAPL', 'USD').assetClass, 'equity');
});

test('an entry saved without a class falls back to its symbol form; a provider class wins once learned', () => {
  forgetAssetClasses();
  for (const [symbol, expected] of [['XBTUSD Curncy', 'fx'], ['XAU Curncy', 'fx'], ['XAU/USD', 'commodity'], ['EURUSD=X', 'fx'],
    ['SPX Index', 'index'], ['^GSPC', 'index'], ['GCA Comdty', 'commodity'], ['CT10 Govt', 'bond'], ['AAPL', 'equity'],
    ['BTCUSD', 'equity'], ['IBM US Equity', 'equity']]) {
    assert.equal(symbolClass(symbol), expected, symbol);
  }
  // FMP's BTCUSD has no suffix that says crypto: the class its search reported decides the company view.
  assert.equal(companyCandidate('BTCUSD'), true);
  rememberAssetClass('BTCUSD', 'crypto');
  rememberAssetClass('SPY US Equity', 'etf');
  assert.equal(assetClassOf('BTCUSD'), 'crypto');
  assert.equal(companyCandidate('BTCUSD'), false);
  assert.equal(companyCandidate('SPY US Equity'), false);
  assert.equal(companyCandidate('AAPL'), true);
  assert.equal(companyCandidate('SPX Index'), false);
  forgetAssetClasses();
});

test('prices show digits by class: Bitcoin 44,281.53, EURUSD 1.0842, USDJPY 155.23, an index 2 digits', () => {
  forgetAssetClasses();
  rememberAssetClass('XBTUSD Curncy', 'crypto');
  assert.equal(instrumentPrice('XBTUSD Curncy', 44281.53), '44,281.53');
  assert.equal(instrumentPrice('EURUSD Curncy', 1.08423), '1.0842');
  assert.equal(instrumentPrice('USDJPY Curncy', 155.234), '155.23');
  assert.equal(instrumentPrice('SPX Index', 6893.456), '6,893.46');
  assert.equal(instrumentPrice('AAPL US Equity', 0.5), '0.5000');
  assert.equal(priceDigits(0.00001234, 'crypto'), 6);
  forgetAssetClasses();
});

// The recorded Bloomberg rows behind a lookup provider, as the bridge passes them to the app.
const bloombergProvider = (searched = []) => ({ id: 'bloomberg', search: async request => {
  const term = marketSearchTerm(request, 'bloomberg');
  searched.push(term);
  return (recorded.queries[term] ?? []).map(bloombergStockListing).filter(Boolean);
} });
const lookup = async (phrase, preferences = { watchlist: ['AAPL US Equity', 'MSFT US Equity'] }) => resolveMarketLookup(
  parseMarketLookup(phrase), [bloombergProvider()], () => {}, () => true, { preferences: () => preferences });

test('recorded Bloomberg rows: each spoken instrument resolves to the instrument itself, by metadata', async () => {
  for (const [phrase, symbols, assetClass, inferred] of [
    ['price of bitcoin', ['XBTUSD Curncy'], 'crypto'],
    ['open ether', ['XETUSD Curncy'], 'crypto'],
    ['price of euro dollar', ['EURUSD Curncy'], 'fx'],
    ['chart for S&P 500', ['SPX Index'], 'index'],
    ['stock chart for SPY', ['SPY US Equity'], 'etf'],
    ['Open stock chart for Google', ['GOOGL US Equity'], 'equity'],
    ['Open the stock chart for Facebook.', ['META US Equity'], 'equity', true],
  ]) {
    const result = await lookup(phrase);
    assert.ok(result, phrase);
    same(result.matches.map(match => match.symbol), symbols, phrase);
    assert.equal(result.matches[0].assetClass, assetClass, phrase);
    assert.equal(!!result.matches[0].inferred, !!inferred, phrase);
  }
});

test('ambiguous words keep every class in the candidates: gold is the metal or a company, the treasury asks', async () => {
  const gold = await lookup('chart for gold');
  // "Gold / United States Dollar Cross" is named by its base, gold: the metal priced in dollars. One pair per base
  // asset, so XAU Curncy collapses into it; Gold.com Inc and Goldman Sachs stay candidates for the Understanding call.
  same(gold.matches.map(match => [match.symbol, match.assetClass]), [['XAUUSD Curncy', 'commodity']]);
  assert.ok(!gold.candidates.some(match => match.symbol === 'XAU Curncy'));
  assert.ok(gold.candidates.some(match => match.symbol === 'GOLD US Equity' && match.assetClass === 'equity'));
  // The futures rank below spot.
  const at = symbol => gold.candidates.findIndex(match => match.symbol === symbol);
  assert.ok(at('GCA Comdty') === -1 || at('GCA Comdty') > at('XAUUSD Curncy'));
  const treasury = await lookup('price of US 10 year treasury');
  assert.ok(treasury.candidates.some(match => match.symbol === 'CT10 Govt' && match.assetClass === 'bond'));
  // Trackers found only by name never reach the candidates next to the instrument (S&P 500 -> SPX, not its ETFs).
  const spx = await lookup('chart for S&P 500');
  assert.ok(spx.candidates.every(match => match.assetClass !== 'etf'));
  // The pair quoted in USD wins over the same base in another currency.
  const bitcoin = await lookup('price of bitcoin');
  assert.ok(!bitcoin.candidates.some(match => match.symbol === 'XBTEUR Curncy'));
  // Equity candidates stay one per company, shares only (stock-lookup-3).
  const alphabet = await lookup('Open the stock chart for Alphabet.');
  same(alphabet.matches.map(match => match.symbol), ['GOOGL US Equity']);
  const listed = alphabet.candidates.filter(match => match.assetClass === 'equity');
  assert.equal(new Set(listed.map(match => match.company)).size, listed.length);
});

test('spoken forms for every class parse: price of, chart for, open; app screens stay commands', () => {
  for (const [phrase, query, view] of [['price of bitcoin', 'bitcoin', 'page'], ['chart for gold', 'GOLD', 'chart'],
    ['open ether', 'ETHER', 'page'], ['quote for EURUSD', 'EURUSD', 'page'], ['Open the stock chart for Google', 'Google', 'chart']]) {
    const parsed = parseMarketLookup(phrase);
    assert.equal(parsed?.query, query, phrase);
    assert.equal(parsed.view, view, phrase);
  }
  // A short lowercase word is a guessed ticker: names compete with exact-ticker lines.
  assert.equal(parseMarketLookup('chart for gold').guessed, true);
  assert.equal(parseMarketLookup('chart for GOLD').guessed, undefined);
  for (const phrase of ['open ai', 'open my mail', 'open the markets', 'open menu', 'Open the second numbered option',
    'Bring up the watchlist for me', 'Pull up the investments screen', 'show gold']) {
    assert.equal(parseMarketLookup(phrase), undefined, phrase);
  }
});

test('Twelve Data and FMP searches keep every instrument type and resolve bitcoin, gold and the euro', async () => {
  const { createTwelveDataReader } = load('markets-twelve-data');
  const { createFmpReader } = load('markets-fmp');
  // /symbol_search rows in Twelve Data's documented shape.
  const twelveRows = {
    bitcoin: [
      { symbol: 'BTC/USD', instrument_name: 'Bitcoin US Dollar', exchange: 'Coinbase Pro', mic_code: '', instrument_type: 'Digital Currency', country: '', currency: 'USD' },
      { symbol: 'BTC/USD', instrument_name: 'Bitcoin US Dollar', exchange: 'Binance', mic_code: '', instrument_type: 'Digital Currency', country: '', currency: 'USD' },
      { symbol: 'BTC/EUR', instrument_name: 'Bitcoin Euro', exchange: 'Kraken', mic_code: '', instrument_type: 'Digital Currency', country: '', currency: 'EUR' },
      { symbol: 'IBIT', instrument_name: 'iShares Bitcoin Trust ETF', exchange: 'NASDAQ', mic_code: 'XNAS', instrument_type: 'ETF', country: 'United States', currency: 'USD' },
    ],
    GOLD: [
      { symbol: 'XAU/USD', instrument_name: 'Gold Spot / US Dollar', exchange: 'Physical Currency', mic_code: '', instrument_type: 'Physical Currency', country: '', currency: 'USD' },
      { symbol: 'GLD', instrument_name: 'SPDR Gold Shares', exchange: 'NYSE', mic_code: 'ARCX', instrument_type: 'ETF', country: 'United States', currency: 'USD' },
    ],
    'euro dollar': [
      { symbol: 'EUR/USD', instrument_name: 'Euro / US Dollar', exchange: 'Physical Currency', mic_code: '', instrument_type: 'Physical Currency', country: '', currency: 'USD' },
      { symbol: 'EUR/GBP', instrument_name: 'Euro / British Pound', exchange: 'Physical Currency', mic_code: '', instrument_type: 'Physical Currency', country: '', currency: 'GBP' },
    ],
  };
  const twelve = createTwelveDataReader(async url => Response.json({ data: twelveRows[new URL(url).searchParams.get('symbol')] ?? [] }));
  // /stable/search-symbol and /stable/search-name rows in FMP's documented shape.
  const fmpRows = {
    'name:bitcoin': [{ symbol: 'BTCUSD', name: 'Bitcoin USD', currency: 'USD', exchangeFullName: 'CCC', exchange: 'CRYPTO' },
      { symbol: 'IBIT', name: 'iShares Bitcoin Trust ETF', currency: 'USD', exchangeFullName: 'NASDAQ Global Market', exchange: 'NASDAQ' }],
    'symbol:GOLD': [{ symbol: 'GOLD', name: 'Barrick Mining Corporation', currency: 'USD', exchangeFullName: 'New York Stock Exchange', exchange: 'NYSE' }],
    'name:GOLD': [{ symbol: 'GCUSD', name: 'Gold Futures', currency: 'USD', exchangeFullName: 'Commodity', exchange: 'COMMODITY' }],
    'name:euro dollar': [{ symbol: 'EURUSD', name: 'EUR/USD', currency: 'USD', exchangeFullName: 'Foreign Exchange', exchange: 'FOREX' }],
  };
  const fmp = createFmpReader(async url => {
    const address = new URL(url);
    return Response.json(fmpRows[`${address.pathname.endsWith('search-name') ? 'name' : 'symbol'}:${address.searchParams.get('query')}`] ?? []);
  });
  const resolve = (phrase, provider) => resolveMarketLookup(parseMarketLookup(phrase), [provider], () => {}, () => true);
  const viaTwelve = { id: 'twelve-data', search: request => twelve.lookup(request, 'fake-twelve-key') };
  const viaFmp = { id: 'fmp', search: request => fmp.lookup(request, 'fake-fmp-key') };
  const btc = await resolve('price of bitcoin', viaTwelve);
  same(btc.matches.map(match => [match.symbol, match.assetClass]), [['BTC/USD', 'crypto']]);
  assert.equal((await resolve('chart for gold', viaTwelve)).matches[0].symbol, 'XAU/USD');
  assert.equal((await resolve('chart for gold', viaTwelve)).matches[0].assetClass, 'commodity');
  same((await resolve('price of euro dollar', viaTwelve)).matches.map(match => match.symbol), ['EUR/USD']);
  same((await resolve('price of bitcoin', viaFmp)).matches.map(match => [match.symbol, match.assetClass]), [['BTCUSD', 'crypto']]);
  // A guessed ticker on FMP searches names as well: Gold Futures (COMMODITY) beside Barrick's GOLD line.
  const fmpGold = await resolve('chart for gold', viaFmp);
  assert.ok(fmpGold.candidates.some(match => match.symbol === 'GCUSD' && match.assetClass === 'commodity'));
  assert.equal((await resolve('price of euro dollar', viaFmp)).matches[0].symbol, 'EURUSD');
});

test('FMP and Twelve Data listings collapse per issuer by name when the issuer trades in the home market', () => {
  const rows = [
    { symbol: 'GOOGL', name: 'Alphabet Inc.', exchange: 'NASDAQ', assetClass: 'equity' },
    { symbol: 'GOOGL.DE', name: 'Alphabet Inc.', exchange: 'XETRA', assetClass: 'equity' },
    { symbol: 'GOOGL.SW', name: 'Alphabet Inc.', exchange: 'SIX', assetClass: 'equity' },
    { symbol: 'GOOG', name: 'Alphabet Inc.', exchange: 'NASDAQ', assetClass: 'equity' },
  ];
  same(rankedMarketMatches({ query: 'Alphabet', ticker: false, view: 'page' }, rows).map(match => match.symbol), ['GOOGL', 'GOOG']);
  // A spoken market keeps that market's line.
  same(rankedMarketMatches({ query: 'Alphabet', ticker: false, exchange: 'SW', view: 'page' }, rows).map(match => match.symbol), ['GOOGL.SW']);
});

test('Understanding asks asset_class in the same request and the answer narrows the candidates', async () => {
  const candidates = [
    { symbol: 'XAU Curncy', name: 'Gold United States Dollar Spot', assetClass: 'commodity' },
    { symbol: 'GOLD US Equity', name: 'Gold.com Inc (U.S.)', assetClass: 'equity', exchange: 'US' },
  ];
  same(stockAssetClasses(candidates).map(row => row.id), ['EQUITY', 'COMMODITY', 'UNSPECIFIED']);
  assert.equal(stockAssetClasses([candidates[0]]), undefined);
  let request;
  const verdict = await understandStock('chart for gold', candidates, {}, async sent => {
    request = sent;
    return { first: 'STOCK_1', second: 'STOCK_2', confidence: 96, alternative: 3, market: 'UNSPECIFIED', names_company: 99, asset_class: 'COMMODITY' };
  });
  assert.equal(verdict.assetClass, 'commodity');
  assert.equal(verdict.match.symbol, 'XAU Curncy');
  assert.match(request.choices[0].label, /XAU Curncy \| commodity \| no venue/);
  assert.match(request.namesCompany, /cryptocurrency/);
  // An id outside the offered list is ignored.
  const odd = await understandStock('chart for gold', candidates, {}, async () => ({ first: 'STOCK_1', second: 'STOCK_2',
    confidence: 60, alternative: 30, market: 'UNSPECIFIED', names_company: 99, asset_class: 'BOND' }));
  assert.equal(odd.assetClass, undefined);
});

test('Jev: asset_class is a fourth question in the same TypeSafe request, and its answer comes back', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'asset-class-jev-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const sent = [];
  const jev = createJevIntent({ keyFile: join(dir, 'typesafe-key'), transport: async (_url, init) => {
    sent.push(JSON.parse(init.body));
    return Response.json({ answers: {
      command: { type: 'choice', choice: 'STOCK_1', confidence: .97, probabilities: { STOCK_1: .97, NONE_OF_THE_ABOVE: .03 } },
      market: { type: 'choice', choice: 'UNSPECIFIED' }, names_company: { type: 'noul', noul: .99 },
      asset_class: { type: 'choice', choice: 'COMMODITY' } } });
  } });
  assert.deepEqual(await jev.save({ key: 'fixture-typesafe-key' }), { saved: true, calls: 0 });
  const request = { transcript: 'chart for gold', module: 'markets', page: 'stock lookup',
    choices: [{ id: 'STOCK_1', label: 'Gold United States Dollar Spot | XAU Curncy | commodity' }, { id: 'NONE_OF_THE_ABOVE', label: 'none' }],
    markets: [{ id: 'US', label: 'United States' }, { id: 'UNSPECIFIED', label: 'none named' }],
    assetClasses: [{ id: 'COMMODITY', label: 'Commodity' }, { id: 'EQUITY', label: 'Company shares' }, { id: 'UNSPECIFIED', label: 'not said' }] };
  const answer = await jev.decide(request);
  same(Object.keys(sent[0].questions), ['command', 'market', 'names_company', 'asset_class']);
  assert.equal(sent[0].questions.asset_class.type, 'choice');
  assert.equal(sent[0].questions.asset_class.criteria.COMMODITY, 'Commodity');
  assert.equal(answer.result.asset_class, 'COMMODITY');
  assert.equal(answer.result.first, 'STOCK_1');
  // Without the market question there is no class question; a malformed class list fails the request.
  assert.equal((await jev.decide({ ...request, assetClasses: [{ id: 'commodity', label: 'x' }] })).reason, 'invalid');
});

test('Ollama: asset_class joins the JSON format next to market and names_company', async () => {
  const calls = [];
  const transport = async (url, init) => {
    const path = new URL(url).pathname;
    calls.push([path, init?.body ? JSON.parse(init.body) : undefined]);
    if (path === '/api/tags') return Response.json({ models: [{ name: 'tiny:latest', size: 1 }] });
    if (path === '/api/show') return Response.json({ model_info: { 'general.architecture': 'llama' }, capabilities: ['completion'] });
    return Response.json({ done_reason: 'stop', message: { content: JSON.stringify({ first: 'STOCK_1', second: 'NONE_OF_THE_ABOVE',
      confidence: 97, alternative: 2, market: 'UNSPECIFIED', names_company: 99, asset_class: 'CRYPTO' }) } });
  };
  const intent = createVoiceIntent({ transport });
  const answer = await intent({ messages: [{ role: 'system', content: 'x' }, { role: 'user', content: 'y' }],
    ids: ['STOCK_1', 'NONE_OF_THE_ABOVE'], markets: ['US', 'UNSPECIFIED'], assetClasses: ['CRYPTO', 'INDEX', 'UNSPECIFIED'] });
  assert.equal(answer.asset_class, 'CRYPTO');
  const format = calls.find(([path]) => path === '/api/chat')[1].format;
  same(format.properties.asset_class.enum, ['CRYPTO', 'INDEX', 'UNSPECIFIED']);
  assert.ok(format.required.includes('asset_class'));
  same(await intent({ messages: [{ role: 'system', content: 'x' }, { role: 'user', content: 'y' }],
    ids: ['STOCK_1', 'NONE_OF_THE_ABOVE'], markets: ['US', 'UNSPECIFIED'], assetClasses: ['crypto'] }),
  { error: 'invalid intent request', reason: 'invalid' });
});
