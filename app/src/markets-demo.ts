// Markets in Demo mode (2026-12-10; app/src/demo.ts, docs/markets.md): invented companies and invented numbers, so
// the module can be tried, reviewed and photographed with no PC and no data licence. The source is 'Demo data', never
// a real provider's name, and the delay note says the prices are invented.
import type { MarketDetail, MarketQuote, MarketQuotes, MarketsSettings } from './markets';

const PROVIDER = { id: 'demo', name: 'Demo data', source: 'Demo data', delayNote: 'Invented sample prices for the demo, not market data.', where: 'bridge' as const };
const MAX = 30;

type DemoCompany = {
  name: string; last: number; change: number; currency: string; cap?: number;
  years?: [number, number, number, number, number][]; // eps, revenue, ebitda, pe, ev/ebitda for FY1 and FY2
  target?: number; ratings?: [number, number, number, number]; next?: string; // next earnings 'MM-DD', next year
};
// Invented: no real company, ticker data or estimate.
const COMPANIES: Record<string, DemoCompany> = {
  'NWTR US Equity': { name: 'Northwind Trails Inc', last: 42.5, change: 0.85, currency: 'USD', cap: 12.3e9,
    years: [[2.1, 5.4e9, 1.2e9, 20.2, 11.4], [2.45, 5.9e9, 1.35e9, 17.3, 10.1]], target: 50, ratings: [9, 5, 1, 4.2], next: '02-03' },
  'CTSO HK Equity': { name: 'Contoso Holdings Ltd', last: 18.02, change: -0.4, currency: 'HKD', cap: 98e9,
    years: [[1.35, 61e9, 14.2e9, 13.3, 7.8], [1.52, 66.5e9, 15.9e9, 11.9, 7.1]], target: 21.5, ratings: [14, 6, 2, 4.0], next: '03-18' },
  'FBKM US Equity': { name: 'Fabrikam Instruments', last: 131.4, change: 2.66, currency: 'USD', cap: 41.7e9,
    years: [[5.8, 9.9e9, 3.1e9, 22.7, 14.2], [6.55, 10.8e9, 3.45e9, 20.1, 12.7]], target: 150, ratings: [18, 7, 0, 4.5], next: '01-27' },
  'TLSP US Equity': { name: 'Tailspin Air Freight', last: 9.87, change: -0.21, currency: 'USD', cap: 2.1e9,
    years: [[0.42, 3.3e9, 0.41e9, 23.5, 8.9], [0.61, 3.6e9, 0.48e9, 16.2, 7.6]], target: 11, ratings: [4, 8, 3, 3.1], next: '02-19' },
  'WWIM LN Equity': { name: 'Wide World Importers plc', last: 6.214, change: 0, currency: 'GBP', cap: 5.6e9,
    years: [[0.48, 4.1e9, 0.62e9, 12.9, 8.3], [0.53, 4.3e9, 0.66e9, 11.7, 7.9]], target: 7.1, ratings: [7, 9, 2, 3.6], next: '03-05' },
  'DEMO500 Index': { name: 'Demo 500 Index', last: 5123.4, change: 18.9, currency: 'USD' },
};
const DEFAULT_LIST = ['DEMO500 Index', 'NWTR US Equity', 'CTSO HK Equity', 'FBKM US Equity', 'TLSP US Equity', 'WWIM LN Equity'];
let watchlist = [...DEFAULT_LIST];

// The same written form as the Bloomberg provider: capitals, a yellow key, Equity when none is given.
export function demoSymbol(text: unknown): string | null {
  if (typeof text !== 'string') return null;
  const clean = text.trim().replace(/\s+/g, ' ');
  if (!clean || clean.length > 48 || !/^[A-Za-z0-9 ./-]+$/.test(clean)) return null;
  const parts = clean.split(' ');
  const key = ['Equity', 'Index', 'Curncy', 'Comdty'].find(k => k.toUpperCase() === parts[parts.length - 1].toUpperCase());
  const ticker = (key ? parts.slice(0, -1) : parts).join(' ').toUpperCase();
  return ticker ? `${ticker} ${key ?? 'Equity'}` : null;
}

// A fixed data time: today at 08:00 UTC, so pictures do not change minute by minute.
const asOf = () => { const d = new Date(); d.setUTCHours(8, 0, 0, 0); return d.toISOString(); };
const tradeDay = () => { const d = new Date(); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };

function quote(symbol: string): MarketQuote {
  const company = COMPANIES[symbol];
  if (!company) return { symbol, error: 'unknown symbol', asOf: asOf() };
  const before = company.last - company.change;
  return { symbol, name: company.name, last: company.last, change: company.change,
    changePct: Math.round(company.change / before * 10000) / 100, currency: company.currency,
    time: `${tradeDay()}T21:00:00Z`, ...(company.cap && { marketCap: company.cap }), asOf: asOf() };
}

const settings = (): MarketsSettings => ({ ok: true, provider: PROVIDER.id, watchlist: [...watchlist], watchlists: { demo: [...watchlist] }, providers: [PROVIDER], max: MAX });
const envelope = () => ({ ok: true as const, provider: PROVIDER.id, source: PROVIDER.source, delayNote: PROVIDER.delayNote, asOf: asOf() });

// The demo's answers for /api/markets/* (app/src/demo.ts demoCall).
export function demoMarkets(method: string, pathname: string, query: URLSearchParams, body: Record<string, unknown>): unknown {
  switch (`${method} ${pathname}`) {
    case 'GET /api/markets/settings':
      return settings();
    case 'POST /api/markets/settings': {
      if (Array.isArray(body.watchlist)) {
        const symbols = body.watchlist.map(demoSymbol);
        if (symbols.some(symbol => !symbol)) throw new Error('bad symbol');
        watchlist = [...new Set(symbols as string[])].slice(0, MAX);
      }
      return settings();
    }
    case 'GET /api/markets/quotes':
      return { ...envelope(), items: watchlist.map(quote) } satisfies MarketQuotes;
    case 'GET /api/markets/detail': {
      const symbol = demoSymbol(query.get('symbol'));
      if (!symbol) throw new Error('bad symbol');
      const company = COMPANIES[symbol];
      const detail: MarketDetail = { ...envelope(), symbol, quote: quote(symbol) };
      if (company?.years || company?.target) {
        const [buy, hold, sell, average] = company.ratings ?? [];
        detail.estimates = { currency: company.currency,
          years: (company.years ?? []).map(([eps, revenue, ebitda, pe, evEbitda], i) => ({ label: `FY${i + 1}`, period: `${new Date().getUTCFullYear() + i}-12`, eps, revenue, ebitda, pe, evEbitda })),
          ...(company.target && { targetPrice: company.target }), ...(company.ratings && { ratings: { buy, hold, sell, average } }),
          ...(company.next && { nextEarnings: `${new Date().getUTCFullYear() + 1}-${company.next}` }) };
      }
      return detail;
    }
    default:
      return undefined;
  }
}
