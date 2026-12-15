// Markets in Demo mode (2026-12-10; app/src/demo.ts, docs/markets.md): invented companies and invented numbers, so
// the module can be tried, reviewed and photographed with no PC and no data licence. The source is 'Demo data', never
// a real provider's name, and the delay note says the prices are invented.
//
// Company views (2026-12-10, docs/markets.md 'Company view'): every invented equity has one, so judges and screenshots
// see each page without Bloomberg. Two are written out by hand for the two shapes of Eugene's own workbook screens:
// Fabrikam Instruments, a profitable grower (fiscal year to January, a negative Corporate line in segment EBIT), and
// Relecloud Launch Systems, a loss-maker whose segments turn profitable one by one while one keeps losing more. The
// others are worked out from their quote and consensus figures (generatedView). Years are counted from the current
// year, so the pages read as a December view whenever the demo runs; every number is invented.
import type { AnalystBroker, AnalystRatingBucket, CompanyAnalysts, CompanyView, MarketDetail, MarketQuote, MarketQuotes, MarketsSettings } from './markets';
import type { DailySeriesView, IntradayView } from './markets-contract';
import { DAY_MS, syntheticAnalystHistory, syntheticDailyCloses, syntheticIntraday } from './markets-synthetic.mjs';

export const DEMO_MARKETS_PROVIDER = { id: 'demo', name: 'Demo data', source: 'Demo data', delayNote: 'Invented sample prices for the demo, not market data.',
  where: 'bridge' as const, company: true, intraday: true };
const PROVIDER = DEMO_MARKETS_PROVIDER;
const MAX = 30;

// A company's view without the parts every answer adds (symbol, name, source, time, delay, currency, units).
type DemoView = Omit<CompanyView, 'symbol' | 'name' | 'source' | 'asOf' | 'delayNote' | 'currency' | 'units'>;
type Segment = [name: string, share: number, margin: number, drift: number];
type DemoCompany = {
  name: string; last: number; change: number; currency: string; cap?: number; volatility?: number;
  years?: [number, number, number, number, number][]; // eps, revenue, ebitda, pe, ev/ebitda for FY1 and FY2
  target?: number; ratings?: [number, number, number, number]; next?: string; // next earnings 'MM-DD', next year
  // The company view: written out (view) or worked out from the figures above (fye, segments).
  fye?: number; view?: (year: number, symbol: string) => DemoView; segments?: Segment[]; basis?: 'adjusted' | 'gaap';
};

// Invented brokerage firms and analysts (public repo: never real firms or people).
const DEMO_BROKERS: ReadonlyArray<[firm: string, analyst: string]> = [
  ['Northstar Securities', 'A. Patel'],
  ['Harborview Research', 'M. Lin'],
  ['Cedar & Pine Capital', 'J. Okafor'],
  ['Bluewater Partners', 'S. Alvarez'],
  ['Meridian Equity Group', 'K. Lindqvist'],
  ['Silverline Advisory', 'R. Chen'],
  ['Canyon Ridge Markets', 'D. Kowalski'],
  ['Alderbrook Securities', 'E. Rossi'],
  ['Crestview Capital', 'T. Nakamura'],
  ['Oakridge Research', 'H. Brooks'],
  ['Sunburst Financial', 'L. Morales'],
  ['Pinnacle Coast Partners', 'P. Novak'],
  ['Redwood Street Group', 'N. Osei'],
  ['Bayside Institutional', 'C. Beaumont'],
  ['Linden Tree Markets', 'V. Singh'],
  ['Clearwater Equity', 'G. Ortega'],
];

const DEMO_RATING_WORDS: Record<AnalystRatingBucket, readonly string[]> = {
  buy: ['Buy', 'Overweight', 'Outperform', 'Strong Buy'],
  hold: ['Hold', 'Neutral', 'Equal-Weight', 'Market Perform'],
  sell: ['Sell', 'Underperform', 'Underweight', 'Reduce'],
};
const DEMO_ACTIONS = ['Maintain', 'Reiterate', 'Upgrade', 'Initiate', 'Maintain', 'Reiterate'];

function demoAnalysts(
  symbol: string, y: number, price: number, targetMean: number, ratings: [number, number, number, number], rows?: number, growthRate = 0.22,
): CompanyAnalysts {
  const [buy, hold, sell, consensus] = ratings;
  const total = buy + hold + sell;
  const targetMedian = r2(targetMean * 1.01);
  const targetHigh = r2(targetMean * 1.18);
  const targetLow = r2(targetMean * 0.82);
  const upsidePct = r2(((targetMean - price) / price) * 100);
  const count = Math.min(rows ?? Math.min(total, 14), DEMO_BROKERS.length);
  const buckets: AnalystRatingBucket[] = [];
  const sellRows = sell > 0 ? Math.max(1, Math.round(count * (sell / Math.max(1, total)))) : 0;
  const holdRows = hold > 0 ? Math.max(1, Math.round(count * (hold / Math.max(1, total)))) : 0;
  const buyRows = Math.max(0, count - holdRows - sellRows);
  for (let i = 0; i < count; i++) {
    if (i % 5 === 2 && buckets.filter(b => b === 'hold').length < holdRows) buckets.push('hold');
    else if (i % 6 === 4 && buckets.filter(b => b === 'sell').length < sellRows) buckets.push('sell');
    else if (buckets.filter(b => b === 'buy').length < buyRows) buckets.push('buy');
    else if (buckets.filter(b => b === 'hold').length < holdRows) buckets.push('hold');
    else buckets.push(sellRows > 0 ? 'sell' : 'buy');
  }
  const baseDate = Date.UTC(y, 11, 9); // Dec 9 of current demo year
  const brokers: AnalystBroker[] = buckets.map((bucket, i) => {
    const [firm, analyst] = DEMO_BROKERS[i % DEMO_BROKERS.length];
    const words = DEMO_RATING_WORDS[bucket];
    const rating = words[i % words.length];
    const score = bucket === 'buy' ? (i % 3 === 0 ? 5 : 4) : bucket === 'sell' ? (i % 2 === 0 ? 2 : 1) : 3;
    const factor = bucket === 'buy' ? 1.02 + ((i % 4) * 0.04) : bucket === 'sell' ? 0.84 + ((i % 3) * 0.03) : 0.96 + ((i % 3) * 0.03);
    const target = r2(targetMean * factor);
    const date = new Date(baseDate - i * 4 * 86_400_000).toISOString().slice(0, 10);
    const action = DEMO_ACTIONS[i % DEMO_ACTIONS.length];
    return { firm, analyst, bucket, rating, score, target, date, action };
  });
  const { history, historyMonthly } = syntheticAnalystHistory(symbol, baseDate,
    { price, target: targetMean, buy, hold, sell, consensus, growth: growthRate });
  const consensus4w = history.at(-5)?.consensus ?? r2(Math.max(1, consensus - 0.08));
  const price52w = history.at(-53)?.price ?? r2(price / (1 + growthRate));
  const ltmReturnPct = r2(((price - price52w) / price52w) * 100);
  const brokerCount = Math.max(total, brokers.length);
  const targetCount = Math.max(1, Math.round(brokerCount * 0.84));
  return {
    summary: {
      buy, hold, sell, total, consensus, consensus4w,
      targetMean, targetMedian, targetHigh, targetLow,
      targetCount, targetAnalysts: brokerCount,
      upsidePct, ltmReturnPct, price52w,
    },
    brokers,
    brokerCount,
    history,
    historyMonthly,
  };
}

// ---- The two written out by hand ----
// Fabrikam Instruments: fiscal year to January; the last reported year is the current calendar year's number.
function fabrikam(y: number, symbol: string): DemoView {
  const last = y;
  const fy = (k: number) => last + k;
  const actual = [[3120, 720, 1.86], [2870, 410, 1.06], [4150, 1130, 2.92], [5610, 1620, 4.19], [6790, 1905, 4.93]];
  const estimate = [[7950, 2265, 5.86], [8880, 2560, 6.62], [9760, 2890, 7.47], [10540, 3160, 8.17], [11200, 3420, 8.85]];
  const quarters: Array<[number, number | undefined]> = [[1.05, 1.10], [1.15, 1.18], [1.29, 1.26], [1.35, 1.39], [1.31, 1.36], [1.42, 1.44], [1.52, 1.47], [1.59, undefined]];
  const periods = [-4, -3, -2, -1, 0].map(k => `FY${fy(k)}`);
  return {
    fiscalYearEndMonth: 1, lastFiscalYear: last, lastReportedPeriod: `${y}-10-31`, nextEarnings: `${y + 1}-02-24`,
    valuation: valuation(131.4, 317.35, -2450),
    forward: forward(131.4, y, [6.48, 5.80, 6.58, 7.40, 8.12, 8.80, 9.45], [38, 40, 39, 24, 12, 6, 3]),
    quarters: quarterRows(last, quarters, 'adjusted'),
    annual: [...actual.map(([revenueM, ebitM, eps], i) => ({ label: `FY${fy(i - 4)}`, fiscalYear: fy(i - 4), kind: 'actual' as const, revenueM, ebitM, eps })),
      ...estimate.map(([revenueM, ebitM, eps], i) => ({ label: `FY${fy(i + 1)}`, fiscalYear: fy(i + 1), kind: 'estimate' as const, revenueM, ebitM, eps }))],
    ltm: { revenueM: 7660, ebitM: 2175, eps: 5.66 },
    segments: {
      revenue: { periods, series: [
        { name: 'Semiconductors', values: [1150, 1020, 2010, 3190, 4120] }, { name: 'Test & measurement', values: [1380, 1250, 1370, 1480, 1530] },
        { name: 'Software', values: [340, 360, 500, 660, 840] }, { name: 'Services', values: [250, 240, 270, 280, 300] }] },
      ebit: { periods, series: [
        { name: 'Semiconductors', values: [520, 330, 900, 1380, 1640] }, { name: 'Test & measurement', values: [280, 210, 290, 310, 320] },
        { name: 'Software', values: [40, 25, 90, 130, 175] }, { name: 'Services', values: [30, 25, 30, 35, 40] },
        { name: 'Corporate', values: [-150, -180, -180, -235, -270] }] },
    },
    analysts: demoAnalysts(symbol, y, 131.4, 150, [18, 7, 0, 4.5], 16),
  };
}
// Relecloud Launch Systems: calendar fiscal year, losses narrowing; Satellite broadband turns profitable, Deep space
// loses more each year.
function relecloud(y: number, symbol: string): DemoView {
  const last = y - 1;
  const fy = (k: number) => last + k;
  const actual = [[1240, -2480, -1.42], [2050, -2190, -1.18], [3610, -1760, -0.95], [5880, -1120, -0.61], [8420, -640, -0.38]];
  const estimate = [[11300, -330, -0.22], [14900, -40, -0.05], [18600, 470, 0.18], [22400, 1100, 0.46], [26100, 1890, 0.81]];
  const quarters: Array<[number, number | undefined]> = [[-0.14, -0.12], [-0.11, -0.10], [-0.08, -0.09], [-0.08, -0.07], [-0.08, -0.07], [-0.05, -0.06], [-0.05, -0.04], [-0.05, undefined]];
  const periods = [-4, -3, -2, -1, 0].map(k => `FY${fy(k)}`);
  return {
    fiscalYearEndMonth: 12, lastFiscalYear: last, lastReportedPeriod: `${y}-09-30`, nextEarnings: `${y + 1}-02-18`,
    valuation: valuation(24.6, 1850, 3200),
    forward: forward(24.6, y, [-0.09, -0.22, -0.05, 0.18, 0.46, 0.81, 1.15], [14, 15, 15, 11, 7, 4, 2]),
    quarters: quarterRows(last, quarters, 'gaap'),
    annual: [...actual.map(([revenueM, ebitM, eps], i) => ({ label: `FY${fy(i - 4)}`, fiscalYear: fy(i - 4), kind: 'actual' as const, revenueM, ebitM, eps })),
      ...estimate.map(([revenueM, ebitM, eps], i) => ({ label: `FY${fy(i + 1)}`, fiscalYear: fy(i + 1), kind: 'estimate' as const, revenueM, ebitM, eps }))],
    ltm: { revenueM: 10150, ebitM: -395, eps: -0.24 },
    segments: {
      revenue: { periods, series: [
        { name: 'Launch', values: [620, 780, 950, 1120, 1310] }, { name: 'Satellite broadband', values: [310, 820, 2060, 3950, 6150] },
        { name: 'Government', values: [280, 400, 520, 690, 820] }, { name: 'Deep space', values: [30, 50, 80, 120, 140] }] },
      ebit: { periods, series: [
        { name: 'Launch', values: [-420, -290, -180, -60, 40] }, { name: 'Satellite broadband', values: [-1310, -1150, -720, -90, 520] },
        { name: 'Government', values: [90, 120, 150, 170, 190] }, { name: 'Deep space', values: [-840, -870, -1010, -1140, -1390] }] },
    },
    analysts: demoAnalysts(symbol, y, 24.6, 28, [8, 6, 2, 3.8], 14, -0.06),
  };
}

// ---- Shared pieces ----
const r2 = (v: number) => Math.round(v * 100) / 100;
// Shares x price = market cap; + net debt (negative: net cash) = TEV.
function valuation(price: number, sharesM: number, netDebtM: number): DemoView['valuation'] {
  const marketCapM = Math.round(sharesM * price);
  return { price, sharesM, marketCapM, netDebtM, tevM: marketCapM + netDebtM };
}
// NTM, then CY of this year and the five after; P/E only on a positive EPS, as the bridge answers it.
function forward(price: number, y: number, eps: number[], analysts: number[]): DemoView['forward'] {
  return eps.map((value, i) => ({ label: i === 0 ? 'NTM' : `CY${y + i - 1}`, period: i === 0 ? '1BF' : `${i}CY`, eps: value,
    ...(value > 0 && { pe: r2(price / value) }), analysts: analysts[i] }));
}
// Eight quarters, Q1 of the last reported year to Q4 of the next; a quarter without an actual is not yet reported.
function quarterRows(last: number, rows: Array<[number, number | undefined]>, basis: 'adjusted' | 'gaap'): DemoView['quarters'] {
  return rows.map(([estimate, actual], i) => ({ label: `${last + Math.floor(i / 4)}Q${i % 4 + 1}`, estimate,
    ...(actual !== undefined && { actual, surprise: r2(actual - estimate) }), basis }));
}

// ---- Worked out from the quote and the two consensus years ----
// The demo reads as of December: a quarter that ended by October is reported, as is a fiscal year that did.
const monthIndex = (year: number, month: number) => year * 12 + month;
const reported = (y: number, year: number, month: number) => monthIndex(year, month) <= monthIndex(y, 10);
function generatedView(c: DemoCompany, y: number, symbol: string): DemoView | null {
  if (!c.years || !c.cap || !c.fye || !c.segments) return null;
  const fye = c.fye, shares = c.cap / c.last / 1e6;
  const last = reported(y, y, fye) ? y : y - 1;
  const [[eps1, rev1], [eps2, rev2]] = c.years;
  const gR = rev2 / rev1 - 1, gE = eps2 / eps1 - 1;
  // FY(last + k): estimates for k = 1..6 from the consensus years, actuals for k = 0..-4 back from FY1.
  const revenue = new Map<number, number>([[1, rev1 / 1e6], [2, rev2 / 1e6]]), eps = new Map<number, number>([[1, eps1], [2, eps2]]);
  for (let k = 3; k <= 6; k++) {
    revenue.set(k, revenue.get(k - 1)! * (1 + gR * 0.85 ** (k - 2)));
    eps.set(k, eps.get(k - 1)! * (1 + gE * 0.85 ** (k - 2)));
  }
  const WOBBLE = [1, 0.985, 1.02, 0.97, 1.01];
  for (let k = 0; k >= -4; k--) {
    revenue.set(k, revenue.get(k + 1)! / (1 + gR * 1.05) * WOBBLE[-k]);
    eps.set(k, eps.get(k + 1)! / (1 + gE * 0.9) * WOBBLE[(4 + k) % 5]);
  }
  // EBIT from EPS: after a 22 % tax, so the three figures agree.
  const ebit = (k: number) => Math.round(eps.get(k)! * shares / 0.78);
  const annual = [-4, -3, -2, -1, 0, 1, 2, 3, 4, 5].map(k => ({ label: `FY${last + k}`, fiscalYear: last + k, kind: (k <= 0 ? 'actual' : 'estimate') as 'actual' | 'estimate',
    revenueM: Math.round(revenue.get(k)!), ebitM: ebit(k), eps: r2(eps.get(k)!) }));
  // Quarters: the last year's actuals and the next year's reported ones, each a share of its year; small beats and misses.
  const WEIGHTS = [0.235, 0.245, 0.255, 0.265], SURPRISE = [0.04, 0.02, -0.03, 0.03, 0.02, -0.02, 0.03];
  const quarterEnd = (year: number, q: number) => { const m = monthIndex(year, fye) - 3 * (4 - q); return [Math.floor((m - 1) / 12), (m - 1) % 12 + 1]; };
  const quarters: Array<[number, number | undefined]> = [];
  let lastEnd: [number, number] = quarterEnd(last, 4) as [number, number];
  for (let i = 0; i < 8; i++) {
    const year = last + Math.floor(i / 4), q = i % 4 + 1, k = Math.floor(i / 4);
    const value = r2(eps.get(k)! * WEIGHTS[q - 1]);
    const [ey, em] = quarterEnd(year, q);
    if (k === 0 || reported(y, ey, em)) {
      let surprise = r2(value * SURPRISE[i % SURPRISE.length]);
      if (surprise === 0) surprise = SURPRISE[i % SURPRISE.length] > 0 ? 0.01 : -0.01;
      quarters.push([r2(value - surprise), value]);
      lastEnd = [ey, em];
    } else quarters.push([value, undefined]);
  }
  const reportedNext = quarters.slice(4).filter(([, actual]) => actual !== undefined).length;
  const share = reportedNext / 4;
  // Calendar years: a fiscal year to month m holds m months of its own calendar year.
  const cy = (c0: number) => { const w = fye / 12; const k = c0 - last; return w * eps.get(k)! + (1 - w) * eps.get(Math.min(6, k + 1))!; };
  const cyEps = [0, 1, 2, 3, 4, 5].map(i => r2(cy(y + i)));
  const base = c.ratings ? c.ratings[0] + c.ratings[1] + c.ratings[2] : 10;
  const periods = [-4, -3, -2, -1, 0].map(k => `FY${last + k}`);
  // Segments: shares of revenue drifting over the years, margins scaled so the segments add up to the year's EBIT.
  const segRevenue = c.segments.map(() => [] as number[]), segEbit = c.segments.map(() => [] as number[]);
  [-4, -3, -2, -1, 0].forEach((k, p) => {
    const raw = c.segments!.map(([, s, , drift]) => Math.max(0.01, s * (1 + drift * k)));
    const sum = raw.reduce((a, b) => a + b, 0);
    const total = Math.round(revenue.get(k)!);
    const parts = raw.map(v => Math.round(total * v / sum));
    parts[0] += total - parts.reduce((a, b) => a + b, 0);
    const profit = parts.map((v, i) => v * c.segments![i][2]);
    const scale = ebit(k) / profit.reduce((a, b) => a + b, 0);
    const ebits = profit.map(v => Math.round(v * scale));
    ebits[0] += ebit(k) - ebits.reduce((a, b) => a + b, 0);
    parts.forEach((v, i) => { segRevenue[i][p] = v; segEbit[i][p] = ebits[i]; });
  });
  const pad = (n: number) => String(n).padStart(2, '0');
  const lastDay = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    fiscalYearEndMonth: fye, lastFiscalYear: last, lastReportedPeriod: `${lastEnd[0]}-${pad(lastEnd[1])}-${pad(lastDay(lastEnd[0], lastEnd[1]))}`,
    ...(c.next && { nextEarnings: `${y + 1}-${c.next}` }),
    valuation: valuation(c.last, r2(shares), -Math.round(c.cap / 1e6 * 0.06)),
    forward: forward(c.last, y, [r2(cyEps[0] * 0.1 + cyEps[1] * 0.9), ...cyEps],
      [base, base + 1, base, Math.round(base * 0.6), Math.round(base * 0.3), Math.max(1, Math.round(base * 0.15)), Math.max(1, Math.round(base * 0.07))]),
    quarters: quarterRows(last, quarters, c.basis ?? 'adjusted'),
    annual,
    ltm: { revenueM: Math.round(revenue.get(0)! + share * (revenue.get(1)! - revenue.get(0)!)),
      ebitM: Math.round(ebit(0) + share * (ebit(1) - ebit(0))), eps: r2(eps.get(0)! + share * (eps.get(1)! - eps.get(0)!)) },
    segments: {
      revenue: { periods, series: c.segments.map(([name], i) => ({ name, values: segRevenue[i] })) },
      ebit: { periods, series: c.segments.map(([name], i) => ({ name, values: segEbit[i] })) },
    },
    ...(c.target && c.ratings && { analysts: demoAnalysts(symbol, y, c.last, c.target, c.ratings, 10) }),
  };
}

// Invented: no real company, ticker data or estimate.
const COMPANIES: Record<string, DemoCompany> = {
  'NWTR US Equity': { name: 'Northwind Trails Inc', last: 42.5, change: 0.85, currency: 'USD', cap: 12.3e9,
    years: [[2.1, 5.4e9, 1.2e9, 20.2, 11.4], [2.45, 5.9e9, 1.35e9, 17.3, 10.1]], target: 50, ratings: [9, 5, 1, 4.2], next: '02-03',
    fye: 12, segments: [['Footwear', 0.42, 0.19, 0.01], ['Apparel', 0.33, 0.14, -0.02], ['Equipment', 0.18, 0.09, 0], ['Digital', 0.07, -0.25, 0.08]] },
  'CTSO HK Equity': { name: 'Contoso Holdings Ltd', last: 18.02, change: -0.4, currency: 'HKD', cap: 98e9,
    years: [[1.35, 61e9, 14.2e9, 13.3, 7.8], [1.52, 66.5e9, 15.9e9, 11.9, 7.1]], target: 21.5, ratings: [14, 6, 2, 4.0], next: '03-18',
    fye: 12, segments: [['Property', 0.38, 0.32, -0.02], ['Retail', 0.27, 0.08, 0], ['Telecom', 0.22, 0.18, 0.02], ['Infrastructure', 0.13, 0.21, 0.03]] },
  'FBKM US Equity': { name: 'Fabrikam Instruments', last: 131.4, change: 2.66, currency: 'USD', cap: 41.7e9,
    years: [[5.86, 7.95e9, 2.75e9, 22.4, 14.3], [6.62, 8.88e9, 3.08e9, 19.8, 12.7]], target: 150, ratings: [18, 7, 0, 4.5], next: '02-24',
    fye: 1, view: fabrikam, volatility: 0.29 },
  'RLCD US Equity': { name: 'Relecloud Launch Systems', last: 24.6, change: 1.12, currency: 'USD', cap: 45.51e9,
    years: [[-0.22, 11.3e9, 1.07e9, NaN, 45.5], [-0.05, 14.9e9, 1.9e9, NaN, 25.6]], target: 28, ratings: [8, 6, 2, 3.8], next: '02-18',
    fye: 12, view: relecloud, volatility: 0.58 },
  'TLSP US Equity': { name: 'Tailspin Air Freight', last: 9.87, change: -0.21, currency: 'USD', cap: 2.1e9,
    years: [[0.42, 3.3e9, 0.41e9, 23.5, 8.9], [0.61, 3.6e9, 0.48e9, 16.2, 7.6]], target: 11, ratings: [4, 8, 3, 3.1], next: '02-19',
    fye: 3, basis: 'gaap', segments: [['Air cargo', 0.61, 0.06, -0.01], ['Ground', 0.24, 0.04, 0], ['Logistics software', 0.11, 0.22, 0.06], ['Drone delivery', 0.04, -0.9, 0.12]] },
  'WWIM LN Equity': { name: 'Wide World Importers plc', last: 6.214, change: 0, currency: 'GBP', cap: 5.6e9,
    years: [[0.48, 4.1e9, 0.62e9, 12.9, 8.3], [0.53, 4.3e9, 0.66e9, 11.7, 7.9]], target: 7.1, ratings: [7, 9, 2, 3.6], next: '03-05',
    fye: 6, segments: [['Wholesale', 0.55, 0.10, -0.01], ['Retail', 0.30, 0.12, 0], ['Online', 0.15, 0.05, 0.05]] },
  'DEMO500 Index': { name: 'Demo 500 Index', last: 5123.4, change: 18.9, currency: 'USD', volatility: 0.2 },
  // Two more invented indices for the HUD home's index dials in Demo mode (2026-12-11; app/src/hud-home/hud-home.ts).
  'DEMOTECH Index': { name: 'Demo Tech 100 Index', last: 18240.6, change: 146.2, currency: 'USD', volatility: 0.31 },
  'DEMOASIA Index': { name: 'Demo Asia 50 Index', last: 7310.8, change: -38.4, currency: 'USD', volatility: 0.24 },
};
const DEFAULT_LIST = ['DEMO500 Index', 'NWTR US Equity', 'CTSO HK Equity', 'FBKM US Equity', 'RLCD US Equity', 'TLSP US Equity', 'WWIM LN Equity'];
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

export function demoIntraday(symbol: string, now = Date.now()): IntradayView | undefined {
  const security = COMPANIES[symbol];
  if (!security) return;
  const start = new Date(now);
  start.setUTCHours(14, 30, 0, 0);
  if (+start > now) start.setUTCDate(start.getUTCDate() - 1);
  while (start.getUTCDay() === 0 || start.getUTCDay() === 6) start.setUTCDate(start.getUTCDate() - 1);
  const intervalMin = 5, interval = intervalMin * 60_000, length = Math.min(78, Math.floor((now - +start) / interval) + 1);
  const previousClose = security.last - security.change;
  const session = start.toISOString().slice(0, 10);
  const closes = syntheticIntraday(`${symbol}|${session}`, previousClose, security.last, length, security.volatility ?? 0.36);
  const points = closes.map((close, i) => ({ t: new Date(+start + i * interval).toISOString(), close }));
  return { symbol, source: PROVIDER.source, delayNote: PROVIDER.delayNote, asOf: new Date(now).toISOString(),
    currency: security.currency, session, live: now < +start + 78 * interval,
    intervalMin, points, previousClose, open: closes[0], high: Math.max(...closes), low: Math.min(...closes), last: closes.at(-1) };
}

export function demoDaily(symbol: string, now = Date.now()): DailySeriesView | undefined {
  const security = COMPANIES[symbol];
  if (!security || !symbol.endsWith(' Index')) return;
  const end = new Date(now);
  end.setUTCHours(21, 0, 0, 0);
  if (+end > now) end.setUTCDate(end.getUTCDate() - 1);
  while (end.getUTCDay() === 0 || end.getUTCDay() === 6) end.setUTCDate(end.getUTCDate() - 1);
  const start = new Date(end);
  start.setUTCDate(1);
  start.setUTCMonth(start.getUTCMonth() - 3);
  start.setUTCDate(Math.min(end.getUTCDate(), new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate()));
  const dates = [];
  for (let time = +start; time <= +end; time += DAY_MS) {
    const day = new Date(time);
    if (day.getUTCDay() % 6 !== 0) dates.push(day.toISOString().slice(0, 10));
  }
  const seed = `${symbol}|${dates.at(-1)}|daily`;
  const closes = syntheticDailyCloses(seed, security.last - security.change, dates.length - 1, security.volatility ?? 0.2);
  closes.push(security.last);
  return { symbol, name: security.name, source: PROVIDER.source, delayNote: PROVIDER.delayNote, asOf: end.toISOString(),
    currency: security.currency, months: 3, points: dates.map((t, i) => ({ t, close: closes[i] })),
    high: Math.max(...closes), low: Math.min(...closes), last: security.last };
}

// The company view of an invented equity; null for the index (no company behind it) and unknown symbols.
export function demoCompany(symbol: string, year = new Date().getUTCFullYear()): CompanyView | null {
  const company = COMPANIES[symbol];
  const view = company?.view ? company.view(year, symbol) : company ? generatedView(company, year, symbol) : null;
  if (!company || !view) return null;
  return { symbol, name: company.name, source: PROVIDER.source, asOf: asOf(), delayNote: PROVIDER.delayNote, currency: company.currency, units: 'millions', ...view };
}

const settings = (): MarketsSettings => ({ ok: true, provider: PROVIDER.id, watchlist: [...watchlist], watchlists: { demo: [...watchlist] }, providers: [PROVIDER], max: MAX });
const envelope = () => ({ ok: true as const, provider: PROVIDER.id, source: PROVIDER.source, delayNote: PROVIDER.delayNote, asOf: asOf() });
// A consensus year: the fiscal year that ends in month fye after the last reported one; figures that are not numbers
// (no P/E on a loss) are left out.
function demoYear(company: DemoCompany, [eps, revenue, ebitda, pe, evEbitda]: [number, number, number, number, number], i: number) {
  const view = demoCompany(Object.keys(COMPANIES).find(key => COMPANIES[key] === company)!);
  const fye = company.fye ?? 12, year = (view?.lastFiscalYear ?? new Date().getUTCFullYear() - 1) + 1 + i;
  const fields = Object.entries({ eps, revenue, ebitda, pe, evEbitda }).filter(([, v]) => Number.isFinite(v));
  return { label: `FY${i + 1}`, period: `${year}-${String(fye).padStart(2, '0')}`, ...Object.fromEntries(fields) };
}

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
    case 'GET /api/markets/lookup':
      return sampleMarkets.lookup();
    case 'GET /api/markets/detail': {
      const symbol = demoSymbol(query.get('symbol'));
      if (!symbol) throw new Error('bad symbol');
      const company = COMPANIES[symbol];
      const detail: MarketDetail = { ...envelope(), symbol, quote: quote(symbol) };
      if (company?.years || company?.target) {
        const [buy, hold, sell, average] = company.ratings ?? [];
        detail.estimates = { currency: company.currency,
          years: (company.years ?? []).map((year, i) => demoYear(company, year, i)),
          ...(company.target && { targetPrice: company.target }), ...(company.ratings && { ratings: { buy, hold, sell, average } }),
          ...(company.next && { nextEarnings: `${new Date().getUTCFullYear() + 1}-${company.next}` }) };
      }
      return detail;
    }
    case 'GET /api/markets/intraday': {
      const symbol = demoSymbol(query.get('symbol'));
      if (!symbol) throw new Error('bad symbol');
      const intraday = demoIntraday(symbol);
      if (!intraday) throw new Error('unknown symbol');
      return { intraday };
    }
    case 'GET /api/markets/daily': {
      const symbol = demoSymbol(query.get('symbol'));
      if (!symbol) throw new Error('bad symbol');
      const daily = demoDaily(symbol);
      if (!daily) throw new Error('not-supported');
      return daily;
    }
    // The company view (the bridge's GET /api/markets/company answers the same shape).
    case 'GET /api/markets/company': {
      const symbol = demoSymbol(query.get('symbol'));
      if (!symbol) throw new Error('bad symbol');
      if (!COMPANIES[symbol]) throw new Error('unknown symbol');
      const company = demoCompany(symbol);
      if (!company) throw new Error('no data');
      return { company };
    }
    default:
      return undefined;
  }
}

// The real Markets module uses the fixed sample list until a usable source is available.
export const sampleMarkets = {
  lookup: () => Object.entries(COMPANIES).filter(([symbol]) => symbol.endsWith(' Equity'))
    .map(([symbol, { name }]) => ({ symbol, name })),
  watchlist: () => [...DEFAULT_LIST],
  quotes: (): MarketQuotes => ({ ...envelope(), items: DEFAULT_LIST.map(quote) }),
  detail: (symbol: string) => demoMarkets('GET', '/api/markets/detail', new URLSearchParams({ symbol }), {}) as MarketDetail,
  company: (symbol: string) => demoCompany(symbol) ?? undefined,
  intraday: demoIntraday,
  daily: demoDaily,
};
