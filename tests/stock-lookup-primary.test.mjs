// Spoken stock lookup against Bloomberg rows shaped like the live Terminal's (2026-12-15, docs/voice-commands.md
// "Stock lookup"): instrument search rows described by SECURITY_TYP, SECURITY_TYP2, ID_BB_COMPANY, the primary
// security's ticker and composite exchange, and COMPOSITE_EXCH_CODE. The companies, row order and type words are the
// ones the Terminal returned for these queries; the company ids are invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bloombergStockListing } from '../bridge/markets-bloomberg.mjs';
import { appLoader } from './app-loader.mjs';

const load = appLoader({ globals: { AbortSignal } });
const { parseMarketLookup, marketSearchTerm, rankedMarketMatches, resolveMarketLookup, defaultStockMarket, commandWordsOnly } = load('markets-lookup');
const { matchWakeCommand } = load('wake-word');

const ALPHABET = '9000001', META = '9000002', STAN = '9000003', CHARTER = '9000004', CHART_IND = '9000005';
// [parse key, description, SECURITY_TYP, SECURITY_TYP2, company, primary, composite]
const row = ([symbol, name, type, group, company, primary, composite]) =>
  bloombergStockListing({ symbol, name, type, group, company, primary, composite });
const equity = (symbol, name, company, primary, composite) => [symbol, name, 'Common Stock', 'Common Stock', company, primary, composite];
const etp = (symbol, name, company) => [symbol, name, 'ETP', 'Mutual Fund', company, symbol.replace('<equity>', ''), 'LN'];
const searches = {
  // [Alphabet]: GOOGL US first, then US venues, then the foreign lines that the old top-12 offered alone.
  Alphabet: [
    equity('GOOGL US<equity>', 'Alphabet Inc Class A Common Shares (U.S.)', ALPHABET, 'GOOGL US', 'US'),
    equity('GOOG US<equity>', 'Alphabet Inc Class C Common Shares (U.S.)', ALPHABET, 'GOOG US', 'US'),
    equity('GOOGL UW<equity>', 'Alphabet Inc Class A Common Shares (NASDAQ GS)', ALPHABET, 'GOOGL US', 'US'),
    equity('ABEA TH<equity>', 'Alphabet Inc (Tradegate)', ALPHABET, 'GOOGL US', 'TH'),
    equity('ABEA GY<equity>', 'Alphabet Inc (Xetra)', ALPHABET, 'GOOGL US', 'GR'),
    ['GOOG CN<equity>', 'Alphabet Inc (Canada) - Depositary Receipt', 'Canadian DR', 'Depositary Receipt', ALPHABET, 'GOOG CN', 'CN'],
    equity('ABEA GR<equity>', 'Alphabet Inc (Germany)', ALPHABET, 'GOOGL US', 'GR'),
    ['GOOGL US 12/31/26 P250<equity>', 'December 26 Puts on GOOGL US Strike 250.', 'Equity Option', 'Option', ALPHABET],
    ['GMIX US<equity>', 'iShares Macro AlphaBeta Active ETF Class', 'ETP', 'Mutual Fund', '9000100', 'GMIX US', 'US'],
    etp('GOO3 LN<equity>', 'Leverage Shares 3x Alphabet ETP (London)', '9000101'),
  ],
  // [Alphabet SW]: the Swiss lines first; warrants on the same company follow.
  'Alphabet SW': [
    equity('GOOGL SW<equity>', 'Alphabet Inc (Switzerland)', ALPHABET, 'GOOGL US', 'SW'),
    ['SNRBUU SW<equity>', 'Alphabet Inc (Switzerland)', 'Equity WRT', 'Warrant', ALPHABET, undefined, 'SW'],
    equity('GOOG SW<equity>', 'Alphabet Inc (Switzerland)', ALPHABET, 'GOOG US', 'SW'),
    equity('GOOGLUSD SW<equity>', 'Alphabet Inc (Switzerland)', ALPHABET, 'GOOGL US', 'SW'),
  ],
  // [Facebook]: META US first, then leveraged ETPs, a PAC with no type, and private companies.
  Facebook: [
    equity('META US<equity>', 'Meta Platforms Inc Class A (U.S.)', META, 'META US', 'US'),
    etp('3FB LN<equity>', 'Leverage Shares 3x Facebook ETP (London)', '9000102'),
    equity('META UW<equity>', 'Meta Platforms Inc Class A (NASDAQ GS)', META, 'META US', 'US'),
    etp('FB3S LN<equity>', 'Leverage Shares -3x Short Facebook META', '9000103'),
    etp('3FBA QX<equity>', 'Leverage Shares 3x Facebook ETP (Aquis E', '9000102'),
    ['0591504D US<equity>', 'Facebook Inc PAC (U.S.)', undefined, undefined, '9000104', '0591504D US', 'US'],
    ['1057581D FP<equity>', 'Facebook France Sarlu - Private Company', 'Private Comp', undefined, '9000105', '1057581D FP', 'FP'],
  ],
  // [chart for]: the cut-off sentence that opened a private company unasked.
  'chart for': [['2338041D LN<equity>', 'Chart Forte Holdings Ltd - Private Company', 'Private Comp', undefined, '9000106', '2338041D LN', 'LN']],
  CHART: [
    equity('STAN LN<equity>', 'Standard Chartered PLC (London)', STAN, 'STAN LN', 'LN'),
    equity('CHTR US<equity>', 'Charter Communications Inc Class A Commo', CHARTER, 'CHTR US', 'US'),
    equity('2888 HK<equity>', 'Standard Chartered PLC (Hong Kong)', STAN, 'STAN LN', 'HK'),
    equity('GTLS US<equity>', 'Chart Industries Inc (U.S.)', CHART_IND, 'GTLS US', 'US'),
  ],
  'Standard Chartered': [
    equity('STAN LN<equity>', 'Standard Chartered PLC (London)', STAN, 'STAN LN', 'LN'),
    equity('2888 HK<equity>', 'Standard Chartered PLC (Hong Kong)', STAN, 'STAN LN', 'HK'),
    ['SCBFY US<equity>', 'Standard Chartered PLC (U.S.) - Depositary Receipt', 'ADR', 'Depositary Receipt', STAN, 'SCBFY US', 'US'],
  ],
};
// "<name> <code>" searches return that market's lines first (live: [Alphabet SW]); the fixture keeps only those.
for (const [name, code] of [['Alphabet', 'US'], ['Facebook', 'US'], ['Standard Chartered', 'LN']]) {
  searches[`${name} ${code}`] = searches[name].filter(item => item[6] === code || !item[6]);
}
const rows = Object.fromEntries(Object.entries(searches).map(([term, list]) => [term, list.map(row).filter(Boolean)]));

function bloomberg(requests = []) {
  return { id: 'bloomberg', search: async request => {
    const term = marketSearchTerm(request, 'bloomberg');
    requests.push(term);
    return rows[term] ?? [];
  } };
}
const lookup = (phrase, preferences = {}) => {
  const parsed = parseMarketLookup(phrase);
  assert.ok(parsed, phrase);
  return resolveMarketLookup(parsed, [bloomberg()], () => {}, () => true, { preferences: () => preferences });
};

test('the bridge keeps Bloomberg\'s description of each row and drops options and malformed fields', () => {
  const described = row(equity('ABEA GY<equity>', 'Alphabet Inc (Xetra)', ALPHABET, 'GOOGL US', 'GR'));
  assert.deepEqual(described, { symbol: 'ABEA GY Equity', name: 'Alphabet Inc (Xetra)', type: 'Common Stock', group: 'Common Stock',
    company: ALPHABET, primary: 'GOOGL US Equity', composite: 'GR' });
  assert.equal(row(['GOOGL US 12/31/26 P250<equity>', 'Puts', 'Equity Option', 'Option', ALPHABET]), undefined);
  assert.deepEqual(bloombergStockListing({ symbol: 'X US<equity>', name: 'X', type: 'Common\nStock', company: 'abc',
    primary: 'X US Equity; drop', composite: 'USA' }), { symbol: 'X US Equity', name: 'X' });
});

test('logged phrases resolve to the primary listing, Facebook to Meta, and a spoken market to its own line', async () => {
  for (const [phrase, symbols, inferred] of [
    ['Open stock chart for Google.', ['GOOGL US Equity']],
    ['Open the stock chart for Alphabet.', ['GOOGL US Equity']],
    ['Open the stock chart for Alphabet US.', ['GOOGL US Equity']],
    ['Open the stock chart for Google Swiss.', ['GOOGL SW Equity']],
    ['Open the stock chart for Alphabet in Switzerland.', ['GOOGL SW Equity']],
    ['Open the stock chart for Facebook.', ['META US Equity'], true],
    ['Open the stock chart for Facebook US.', ['META US Equity'], true],
  ]) {
    const result = await lookup(phrase);
    assert.ok(result, phrase);
    assert.deepEqual([...result.matches].map(match => match.symbol), symbols, phrase);
    assert.equal(!!result.matches[0].inferred, !!inferred, phrase);
    // Every candidate the understanding call sees is one per company, common stock only.
    assert.ok(result.candidates.every(match => !/ETP|ETF|Warrant|Private|Option/i.test(`${match.type} ${match.group}`)), phrase);
    assert.equal(new Set(result.candidates.map(match => match.company)).size, result.candidates.length, phrase);
  }
});

test('a cut-off stock sentence asks for the company instead of searching its command words', async () => {
  for (const phrase of ['Open the stock chart for', 'Open the stock chart for.', 'Open the stock chart.', 'Open the stock chart for me',
    'Show me the stock page for', 'stock chart for the']) {
    const parsed = parseMarketLookup(phrase);
    assert.ok(parsed, phrase);
    assert.equal(parsed.query, '', phrase);
    assert.equal(matchWakeCommand(phrase), undefined, phrase);
  }
  assert.equal(parseMarketLookup('Open the stock chart for')?.view, 'chart');
  // Single words that are tickers stay searchable.
  for (const word of ['ON', 'OPEN', 'ME', 'A']) assert.equal(commandWordsOnly(word), false, word);
  assert.equal(parseMarketLookup('stock chart for ON').query, 'ON');
  // Even without the parse guard, the private company Bloomberg returned for [chart for] is never a candidate.
  assert.equal(await resolveMarketLookup({ query: 'chart for', ticker: false, view: 'chart' }, [bloomberg()], () => {}, () => true), undefined);
});

test('the watchlist\'s dominant market picks the home line; otherwise the primary listing', async () => {
  assert.equal(defaultStockMarket({}), 'US');
  assert.equal(defaultStockMarket({ watchlist: ['700 HK Equity', '5 HK Equity', 'AAPL US Equity', 'SPX Index'] }), 'HK');
  assert.equal(defaultStockMarket({ watchlist: ['AAPL', 'MSFT', '0700.HK'] }), 'US');
  assert.equal(defaultStockMarket({ watchlist: ['700 HK Equity', 'AAPL US Equity'] }), 'US');
  const hk = { watchlist: ['700 HK Equity', '5 HK Equity', '388 HK Equity'] };
  assert.deepEqual([...(await lookup('stock chart for Standard Chartered', hk)).matches].map(match => match.symbol), ['2888 HK Equity']);
  assert.deepEqual([...(await lookup('stock chart for Standard Chartered')).matches].map(match => match.symbol), ['STAN LN Equity']);
  // Alphabet has no Hong Kong line: the primary listing stays.
  assert.deepEqual([...(await lookup('stock chart for Alphabet', hk)).matches].map(match => match.symbol), ['GOOGL US Equity']);
  assert.deepEqual([...(await lookup('stock chart for Standard Chartered in London', hk)).matches].map(match => match.symbol), ['STAN LN Equity']);
});

test('a product the user names is kept, and undescribed rows rank by name as before', () => {
  const etps = rankedMarketMatches(parseMarketLookup('stock chart for Facebook 3x ETP'), rows.Facebook);
  assert.ok(etps.some(match => match.symbol === '3FB LN Equity'));
  const plain = [{ symbol: 'GOOG SW Equity', name: 'Alphabet Inc C' }, { symbol: 'GOOG US Equity', name: 'Alphabet Inc C' }];
  assert.deepEqual([...rankedMarketMatches(parseMarketLookup('stock chart for Alphabet'), plain)].map(match => match.symbol), ['GOOG US Equity']);
  // A spoken class picks that share line of the company.
  assert.deepEqual([...rankedMarketMatches(parseMarketLookup('stock chart for GOOG'), rows.Alphabet)].map(match => match.symbol), ['GOOG US Equity']);
});
