import { MarketsError } from './markets-bloomberg.mjs';
import { companyRequests, mapCapitalIqCompany, number, responseRows } from './markets-capital-iq-company.mjs';
import { companyFixture, securities } from './markets-capital-iq-fixtures.mjs';
import { syntheticIntraday } from '../app/src/markets-synthetic.mjs';

export const CAPITAL_IQ_MOCK = 'capital-iq-mock';
const SOURCE = 'Capital IQ Mock';
const NOTE = 'Invented snapshot. Five-minute bars are synthetic.';
const START = Date.parse('2026-01-15T14:30:00Z');
const INTERVAL_MIN = 5;
const INTERVAL_MS = INTERVAL_MIN * 60_000;
const INTERVALS = 78;
const AS_OF = new Date(START + INTERVALS * INTERVAL_MS).toISOString();

export const CAPITAL_IQ_MOCK_WATCHLIST = [...securities.keys()];

const QUOTE_HEADERS = ['IQ_CLOSEPRICE', 'MOCK_PREVIOUS_CLOSE', 'MOCK_NAME', 'MOCK_CURRENCY', 'MOCK_AS_OF'];
const CHART_HEADERS = ['MOCK_TIME', 'MOCK_CLOSE'];

// GDSP and IQ_CLOSEPRICE are documented names. The extra quote columns and the
// entire five-minute request are fixture conventions, not production API claims.
function fixtureResponse({ inputRequests }) {
  const companies = new Map();
  return {
    GDSSDKResponse: inputRequests.map(({ function: fn, identifier, mnemonic, properties }) => {
      const reply = { Function: fn, Identifier: identifier, Mnemonic: mnemonic, ErrMsg: '', Headers: [], Rows: [] };
      const symbol = identifier.endsWith(':') && identifier.slice(0, -1);
      const security = securities.get(symbol);
      if (!security) return { ...reply, ErrMsg: 'Invalid Identifier' };
      const { previous, close, name } = security;
      if (fn === 'GDSP' && mnemonic === 'IQ_CLOSEPRICE') {
        return { ...reply, Headers: QUOTE_HEADERS, Rows: [{ Row: [close / 100, previous / 100, name, 'USD', AS_OF].map(String) }] };
      }
      if (fn === 'MOCK_INTRADAY' && mnemonic === 'MOCK_CLOSE' && properties?.mockIntervalMinutes === INTERVAL_MIN) {
        const prices = syntheticIntraday(`${symbol}|${AS_OF.slice(0, 10)}`, previous / 100, close / 100, INTERVALS + 1, security.vol);
        const rows = prices.map((price, index) =>
          ({ Row: [new Date(START + index * INTERVAL_MS).toISOString(), price.toFixed(2)] }));
        return { ...reply, Headers: CHART_HEADERS, Rows: rows };
      }
      const companyFunction = companyFields.get(mnemonic);
      if (companyFunction === fn) {
        if (!companies.has(symbol)) companies.set(symbol, companyFixture(symbol, AS_OF));
        const [Headers, rows] = companies.get(symbol)[mnemonic];
        return { ...reply, Headers, Rows: rows.map(row => ({ Row: row.map(String) })) };
      }
      return { ...reply, ErrMsg: 'Function Mismatch' };
    }),
  };
}

const normalize = text => typeof text === 'string' && /^[A-Z][A-Z0-9]{0,11}$/i.test(text.trim()) ? text.trim().toUpperCase() : null;
const quoteRequest = symbol => ({ function: 'GDSP', identifier: `${symbol}:`, mnemonic: 'IQ_CLOSEPRICE' });
const companyFields = new Map(companyRequests('').map(request => [request.mnemonic, request.function]));
const chartRequest = symbol => ({ function: 'MOCK_INTRADAY', identifier: `${symbol}:`, mnemonic: 'MOCK_CLOSE',
  properties: { mockIntervalMinutes: INTERVAL_MIN } });
const responseKey = (fn, identifier, mnemonic) => JSON.stringify([fn, identifier, mnemonic]);

const positive = value => {
  const parsed = number(value);
  return parsed > 0 ? parsed : undefined;
};
const timestamp = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)
  && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : undefined;

function mapQuote(symbol, response) {
  if (response?.ErrMsg === 'Invalid Identifier') return { symbol, error: 'unknown symbol', asOf: AS_OF };
  const [price, prior, name, currency, time] = responseRows(response, QUOTE_HEADERS)[0] ?? [];
  const last = positive(price), previousClose = positive(prior), asOf = timestamp(time);
  if (last === undefined || previousClose === undefined || !asOf) return { symbol, error: 'no data', asOf: AS_OF };
  const change = Number((last - previousClose).toFixed(2));
  return { symbol, ...(typeof name === 'string' && { name }), ...(typeof currency === 'string' && { currency }),
    last, previousClose, change, changePct: change / previousClose * 100, time: asOf, asOf };
}

// The transport accepts the JSON request body and returns the decoded JSON response.
// The only transport registered by the bridge for this source is the in-process fixture.
export function createCapitalIqMockProvider({ request = fixtureResponse } = {}) {
  async function read(inputRequests) {
    const response = await request({ inputRequests });
    if (!Array.isArray(response?.GDSSDKResponse)) throw new MarketsError('failed', 502);
    const results = new Map(response.GDSSDKResponse.filter(row => row && typeof row === 'object')
      .map(row => [responseKey(row.Function, row.Identifier, row.Mnemonic), row]));
    return inputRequests.map(input => results.get(responseKey(input.function, input.identifier, input.mnemonic)));
  }

  return {
    id: CAPITAL_IQ_MOCK, name: 'Capital IQ Mock', source: SOURCE, delayNote: NOTE, where: 'bridge',
    normalize, available: () => true, detailUsesQuote: true,
    async quote(symbols) {
      const responses = await read(symbols.map(quoteRequest));
      return symbols.map((symbol, index) => mapQuote(symbol, responses[index]));
    },
    async company(symbol, quote) {
      const requests = companyRequests(`${symbol}:`);
      if (!quote) requests.push(quoteRequest(symbol));
      const records = await read(requests);
      const pricing = quote ?? mapQuote(symbol, records.at(-1));
      return mapCapitalIqCompany(records, { symbol, source: SOURCE, delayNote: NOTE, quote: pricing });
    },
    detail(_symbol, quote) {
      if (quote?.error) throw new MarketsError(quote.error, quote.error === 'unknown symbol' ? 404 : 502);
      return { quote };
    },
    async intraday(symbol, quote) {
      const [response] = await read([chartRequest(symbol)]);
      if (response?.ErrMsg === 'Invalid Identifier') throw new MarketsError('unknown symbol', 404);
      const points = responseRows(response, CHART_HEADERS).flatMap(([time, price]) => {
        const t = timestamp(time), close = positive(price);
        return t && close !== undefined ? [{ t, close }] : [];
      }).sort((a, b) => a.t.localeCompare(b.t));
      if (points.length < 2 || points.some((point, index) => index > 0
        && Date.parse(point.t) - Date.parse(points[index - 1].t) !== INTERVAL_MS)) throw new MarketsError('no data', 502);
      const asOf = points.at(-1).t;
      const prices = points.map(point => point.close);
      return { symbol, source: SOURCE, delayNote: NOTE, currency: quote?.currency, asOf, session: asOf.slice(0, 10),
        live: false, intervalMin: INTERVAL_MIN, points, previousClose: quote?.previousClose,
        open: prices[0], high: Math.max(...prices), low: Math.min(...prices), last: prices.at(-1) };
    },
  };
}
