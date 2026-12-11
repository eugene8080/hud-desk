import { MarketsError } from './markets-bloomberg.mjs';

export const CAPITAL_IQ_MOCK = 'capital-iq-mock';
const SOURCE = 'CIQ Mock';
const NOTE = 'Invented snapshot. Five-minute bars are synthetic.';
const START = Date.parse('2026-01-15T14:30:00Z');
const INTERVAL_MIN = 5;
const INTERVAL_MS = INTERVAL_MIN * 60_000;
const INTERVALS = 78;
const AS_OF = new Date(START + INTERVALS * INTERVAL_MS).toISOString();

// Prices are in cents to keep the closing price and change coherent across the fixtures.
const securities = new Map([
  ['MOCKNW', { name: 'Northwind Robotics', previous: 4810, close: 4924 }],
  ['MOCKFB', { name: 'Fabrikam Materials', previous: 8260, close: 8111 }],
  ['MOCKCT', { name: 'Contoso Power', previous: 2735, close: 2735 }],
]);
export const CAPITAL_IQ_MOCK_WATCHLIST = [...securities.keys()];

const QUOTE_HEADERS = ['IQ_CLOSEPRICE', 'MOCK_PREVIOUS_CLOSE', 'MOCK_NAME', 'MOCK_CURRENCY', 'MOCK_AS_OF'];
const CHART_HEADERS = ['MOCK_TIME', 'MOCK_CLOSE'];

// GDSP and IQ_CLOSEPRICE are documented names. The extra quote columns and the
// entire five-minute request are fixture conventions, not production API claims.
function fixtureResponse({ inputRequests }) {
  return {
    GDSSDKResponse: inputRequests.map(({ function: fn, identifier, mnemonic, properties }) => {
      const reply = { Function: fn, Identifier: identifier, Mnemonic: mnemonic, ErrMsg: '', Headers: [], Rows: [] };
      const security = securities.get(identifier.slice(0, -1));
      if (!security) return { ...reply, ErrMsg: 'Invalid Identifier' };
      const { previous, close, name } = security;
      if (fn === 'GDSP' && mnemonic === 'IQ_CLOSEPRICE') {
        return { ...reply, Headers: QUOTE_HEADERS, Rows: [{ Row: [close / 100, previous / 100, name, 'USD', AS_OF].map(String) }] };
      }
      if (fn === 'MOCK_INTRADAY' && mnemonic === 'MOCK_CLOSE' && properties?.mockIntervalMinutes === INTERVAL_MIN) {
        const rows = Array.from({ length: INTERVALS + 1 }, (_, index) => {
          const progress = index / INTERVALS;
          const drift = (close - previous) * progress;
          const wave = Math.sin(progress * Math.PI) * (65 * Math.sin(index / 5) + 25 * Math.cos(index / 2));
          const cents = previous + Math.round(drift + wave);
          return { Row: [new Date(START + index * INTERVAL_MS).toISOString(), String(cents / 100)] };
        });
        return { ...reply, Headers: CHART_HEADERS, Rows: rows };
      }
      return { ...reply, ErrMsg: 'Function Mismatch' };
    }),
  };
}

const normalize = text => typeof text === 'string' && /^[A-Z][A-Z0-9]{0,11}$/i.test(text.trim()) ? text.trim().toUpperCase() : null;
const quoteRequest = symbol => ({ function: 'GDSP', identifier: `${symbol}:`, mnemonic: 'IQ_CLOSEPRICE' });
const chartRequest = symbol => ({ function: 'MOCK_INTRADAY', identifier: `${symbol}:`, mnemonic: 'MOCK_CLOSE',
  properties: { mockIntervalMinutes: INTERVAL_MIN } });
const responseKey = (fn, identifier, mnemonic) => JSON.stringify([fn, identifier, mnemonic]);

const positive = value => {
  const number = typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN;
  return Number.isFinite(number) && number > 0 ? number : undefined;
};
const timestamp = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)
  && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : undefined;

function responseRows(response, headers) {
  if (response?.ErrMsg !== '' || !Array.isArray(response.Headers) || !Array.isArray(response.Rows)) return [];
  const columns = headers.map(header => response.Headers.indexOf(header));
  if (columns.some(column => column < 0)) return [];
  return response.Rows.filter(item => Array.isArray(item?.Row)).map(({ Row }) => columns.map(column => Row[column]));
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
    normalize, available: () => true, company: false, detailUsesQuote: true,
    async quote(symbols) {
      const responses = await read(symbols.map(quoteRequest));
      return symbols.map((symbol, index) => {
        const response = responses[index];
        if (response?.ErrMsg === 'Invalid Identifier') return { symbol, error: 'unknown symbol', asOf: AS_OF };
        const [price, prior, name, currency, time] = responseRows(response, QUOTE_HEADERS)[0] ?? [];
        const last = positive(price), previousClose = positive(prior), asOf = timestamp(time);
        if (last === undefined || previousClose === undefined || !asOf) return { symbol, error: 'no data', asOf: AS_OF };
        const change = Number((last - previousClose).toFixed(2));
        return { symbol, ...(typeof name === 'string' && { name }), ...(typeof currency === 'string' && { currency }),
          last, previousClose, change, changePct: change / previousClose * 100, time: asOf, asOf };
      });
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
