// A stand-in for bridge/markets-bloomberg.py in tests (tests/markets.test.mjs): the same JSON-lines protocol, with
// invented numbers. MODE (env MARKETS_FAKE_MODE): 'ok' answers, 'not-logged-in' refuses every request, 'hang' never
// answers (the provider's deadline), 'no-blpapi' says blpapi is missing.
import { createInterface } from 'node:readline';

const mode = process.env.MARKETS_FAKE_MODE || 'ok';
const emit = value => process.stdout.write(JSON.stringify(value) + '\n');
if (mode === 'no-blpapi') { emit({ ready: false, error: 'no-blpapi' }); process.exit(0); }
emit({ ready: true, blpapi: 'fake' });

// Invented securities and values (no real market data).
const ROWS = {
  'NWTR US Equity': { NAME: 'NORTHWIND TRAILS', LONG_COMP_NAME: 'Northwind Trails Inc', PX_LAST: 42.5, CHG_NET_1D: 0.85, CHG_PCT_1D: 2.04,
    CRNCY: 'USD', LAST_UPDATE_DT: '2026-12-09', TIME: '21:00:00', CUR_MKT_CAP: 12_300_000_000,
    ID_MIC_PRIM_EXCH: 'XNYS', TIME_ZONE_NUM: -5, PX_YEST_CLOSE: 39 },
  'CTSO HK Equity': { NAME: 'CONTOSO HOLDINGS', PX_LAST: 18.02, CHG_NET_1D: -0.4, CHG_PCT_1D: -2.17, CRNCY: 'HKD',
    LAST_UPDATE_DT: '2026-12-10', TIME: '08:08:00', CUR_MKT_CAP: 98_000_000_000 },
  // Minor-unit quote: BEST_EPS is multiplied by 100 only when the request's EQY_FUND_CRNCY is exactly GBp.
  'PENCE LN Equity': { NAME: 'PENCE EXAMPLE', LONG_COMP_NAME: 'Pence Example plc', PX_LAST: 210, CHG_NET_1D: 1, CHG_PCT_1D: 0.48,
    CRNCY: 'GBp', LAST_UPDATE_DT: '2026-12-10', TIME: '09:00:00', CUR_MKT_CAP: 3_000_000_000, EQY_FUND_CRNCY: 'GBP',
    ID_MIC_PRIM_EXCH: 'XLON', TIME_ZONE_NUM: 0, PX_YEST_CLOSE: 180 },
  // Known to reference data, with no intraday bars.
  'FLAT US Equity': { NAME: 'FLAT EXAMPLE', PX_LAST: 1, CHG_NET_1D: 0, CHG_PCT_1D: 0, CRNCY: 'USD',
    LAST_UPDATE_DT: '2026-12-10', TIME: '15:00:00', CUR_MKT_CAP: 1_000_000,
    ID_MIC_PRIM_EXCH: 'XNYS', TIME_ZONE_NUM: -5, PX_YEST_CLOSE: 1 },
  // No pricing currency. EQY_FUND_CRNCY is the label; an override on this row is a wrong request (EPS 0.01).
  'BARE XX Equity': { NAME: 'BARE EXAMPLE', LONG_COMP_NAME: 'Bare Example Co', PX_LAST: 10, CHG_NET_1D: 0.1, CHG_PCT_1D: 1,
    LAST_UPDATE_DT: '2026-12-10', TIME: '10:00:00', CUR_MKT_CAP: 2_000_000_000, EQY_FUND_CRNCY: 'EUR' },
};
const YEARS = {
  '1FY': { BEST_EPS: 2.1, BEST_SALES: 5400, BEST_EBITDA: 1200, BEST_PE_RATIO: 20.2, BEST_EV_TO_BEST_EBITDA: 11.4, BEST_FISCAL_PERIOD_DT: '12/26 Y', BEST_EPS_NUMEST: 18 },
  '2FY': { BEST_EPS: 2.45, BEST_SALES: 5900, BEST_EBITDA: 1350, BEST_PE_RATIO: 17.3, BEST_EV_TO_BEST_EBITDA: 10.1, BEST_FISCAL_PERIOD_DT: '12/27 Y', BEST_EPS_NUMEST: 16 },
  '3FY': { BEST_EPS: 2.8, BEST_SALES: 6400, BEST_FISCAL_PERIOD_DT: '12/28 Y', BEST_EPS_NUMEST: 12 },
  '4FY': { BEST_EPS: 3.1, BEST_SALES: 6900, BEST_FISCAL_PERIOD_DT: '12/29 Y', BEST_EPS_NUMEST: 9 },
  '5FY': { BEST_EPS: 3.4, BEST_SALES: 7400, BEST_FISCAL_PERIOD_DT: '12/30 Y', BEST_EPS_NUMEST: 5 },
  '6FY': { BEST_FISCAL_PERIOD_DT: '12/31 Y', BEST_EPS_NUMEST: 3 },
};
const DETAIL = { BEST_TARGET_PRICE: 50, BEST_TARGET_MEDIAN: 51, BEST_TARGET_HI: 60, BEST_TARGET_LO: 40,
  TOT_BUY_REC: 9, TOT_HOLD_REC: 5, TOT_SELL_REC: 1, TOT_ANALYST_REC: 15, EQY_REC_CONS: 4.2, BEST_ANALYST_RATING: 4.2,
  EXPECTED_REPORT_DT: '2027-02-03' };
const ANALYST_BULK_ROWS = [
  { 'Firm Name': 'Northstar Securities', Analyst: 'A. Patel', Recommendation: 'Overweight', Rating: 5, 'Action Code': 'Maintain', 'Target Price': 58, Date: '2026-12-08' },
  { 'Firm Name': 'Harborview Research', Analyst: 'M. Lin', Recommendation: 'Neutral', Rating: 3, 'Action Code': 'Reiterate', 'Target Price': 48, Date: '2026-12-02' },
  { 'Firm Name': 'Cedar & Pine Capital', Analyst: 'J. Okafor', Recommendation: 'Underperform', Rating: 2, 'Action Code': 'Downgrade', 'Target Price': 40, Date: '2026-12-09' },
  { 'Firm Name': 'Bluewater Partners', Analyst: 'S. Alvarez', Recommendation: 'Buy', Rating: 5, 'Action Code': 'Upgrade', 'Target Price': 60, Date: '2026-11-20' },
];
const COMPANY_HEADER = { EQY_FISCAL_YR_END: '12/2025', LATEST_PERIOD_END_DT_FULL_RECORD: '2026-09-30', BS_SH_OUT: 500, NET_DEBT: -350 };
const COMPANY_FORECASTS = {
  '1BF': { BEST_EPS: 2.25, BEST_EPS_NUMEST: 6 },
  '1CY': { BEST_EPS: 2.125, BEST_EPS_NUMEST: 8 },
  '2CY': { BEST_EPS: -2.25, BEST_EPS_NUMEST: 7 },
  '2025Q1': { BEST_EPS: 1, BEST_FISCAL_PERIOD_DT: '3/25 Q1' },
  '2026Q1': { BEST_EPS: 1.125, BEST_FISCAL_PERIOD_DT: '3/26 Q1' },
  '2026Q2': { BEST_EPS: 1.625, BEST_FISCAL_PERIOD_DT: '6/26 Q2' },
  '2026Q3': { BEST_EPS: 1.5, BEST_FISCAL_PERIOD_DT: '6/26 Q2' },
};
const REVENUE_ROWS = [
  { 'Metric Name': 'Equipment / Services', 'Product Geographic Hierarchy Level': 1, 'Period 1 Value': 50, 'Period 3 Value': 30, 'Period 5 Value': 10 },
  { 'Metric Name': 'Equipment', 'Product Geographic Hierarchy Level': 2, 'Period 1 Value': 40 },
  { 'Metric Name': 'Other', 'Product Geographic Hierarchy Level': 1, 'Period 1 Value': 0 },
];
const EBIT_ROWS = [{ ...REVENUE_ROWS[0], 'Period 1 Value': -12 }];

function historyRow(date, revenue, ebit, eps, adjusted) {
  return { date, SALES_REV_TURN: revenue, EBIT: ebit, EARN_FOR_COMMON: 500 * eps,
    IS_SH_FOR_DILUTED_EPS: 500, IS_DILUTED_EPS: eps, IS_COMP_EPS_ADJUSTED: adjusted };
}

// The currency the bridge should have sent. Mirrors estimateCurrency in bridge/markets-bloomberg.mjs: a wrong or
// missing override answers BEST_EPS 0.01, so a test that expects the normal EPS fails closed. A matching minor-unit
// code scales EPS by 100, which is how the fixture stands in for Bloomberg converting into pence.
function applyCurrency(year, row, overrides) {
  const quote = typeof row.CRNCY === 'string' ? row.CRNCY.trim() : '';
  const three = /^[A-Z]{2}[a-z]$/.test(quote) ? quote : /^[A-Za-z]{3}$/.test(quote) ? quote.toUpperCase() : null;
  const sent = typeof overrides?.EQY_FUND_CRNCY === 'string' ? overrides.EQY_FUND_CRNCY : undefined;
  const out = { ...year };
  if (three) {
    if (sent !== three) out.BEST_EPS = 0.01;
    else if (/[a-z]$/.test(three) && typeof out.BEST_EPS === 'number') out.BEST_EPS = Math.round(out.BEST_EPS * 100);
  } else if (sent) out.BEST_EPS = 0.01;
  return out;
}

createInterface({ input: process.stdin }).on('line', line => {
  const request = JSON.parse(line);
  if (mode === 'hang') return;
  if (mode === 'not-logged-in') { emit({ id: request.id, ok: false, error: 'not-logged-in', message: 'the reference data service did not open' }); return; }
  if (request.op === 'bdh' || request.op === 'bds') {
    const [symbol] = request.securities;
    const overrides = request.overrides;
    const data = {};
    const currency = ROWS[symbol]?.CRNCY;
    if (request.op === 'bdh' && (request.period === 'WEEKLY' || request.period === 'MONTHLY')) {
      const count = request.period === 'WEEKLY' ? 105 : 60;
      const stepDays = request.period === 'WEEKLY' ? 7 : 30;
      const baseMs = Date.UTC(2026, 11, 10);
      data[symbol] = Array.from({ length: count }, (_, i) => {
        const back = count - 1 - i;
        return {
          date: new Date(baseMs - back * stepDays * 86_400_000).toISOString().slice(0, 10),
          TOT_BUY_REC: 9 + (i % 3 === 0 ? 1 : 0),
          TOT_HOLD_REC: 5,
          TOT_SELL_REC: 1,
          TOT_ANALYST_REC: 15,
          BEST_TARGET_PRICE: 46 + (i / count) * 4,
          PX_LAST: 15 + (i / count) * 3.02,
          EQY_REC_CONS: back >= 4 ? 4.1 : 4.2,
        };
      });
    } else if (request.op === 'bdh' && overrides?.FILING_STATUS === 'MR' && overrides?.EQY_FUND_CRNCY === currency && request.currency === currency) {
      data[symbol] = request.period === 'YEARLY'
        ? Array.from({ length: 5 }, (_, i) => historyRow(`${2021 + i}-12-31`, 600 + 100 * i, 40 + 10 * i, i))
        : [historyRow('2025-03-31', 210, 10, 1, 0.875), historyRow('2025-12-31', 250, 25, 1.25, 1.5),
          historyRow('2026-03-31', 300, 30, 1.5, 1.375),
          ...(mode === 'company-gap' ? [] : [historyRow('2026-06-30', 350, 45, 1.75)]),
          historyRow('2026-09-30', 400, 50, 1.875, 2), historyRow('2026-12-31', 999, 999, 99, 99)];
    }
    if (request.op === 'bds' && request.fields.includes('BEST_ANALYST_RECS_BULK')) {
      const bulkRows = mode === 'many-brokers'
        ? Array.from({ length: 55 }, (_, i) => ({
          'Firm Name': `Invented Broker ${String(i + 1).padStart(2, '0')}`,
          Analyst: `Analyst ${i + 1}`,
          Recommendation: i % 5 === 0 ? 'Neutral' : i % 7 === 0 ? 'Sell' : 'Buy',
          Rating: i % 5 === 0 ? 3 : i % 7 === 0 ? 1 : 5,
          'Action Code': 'Maintain',
          'Target Price': 45 + (i % 15),
          Date: new Date(Date.UTC(2026, 11, 10) - i * 86_400_000).toISOString().slice(0, 10),
        }))
        : ANALYST_BULK_ROWS;
      data[symbol] = { BEST_ANALYST_RECS_BULK: bulkRows };
    }
    if (request.op === 'bds' && overrides?.FUND_PER === 'Y' && overrides?.EQY_FUND_YEAR === '2025' && overrides?.PRODUCT_GEO_OVERRIDE === 'P' && overrides?.EQY_FUND_CRNCY === currency) {
      data[symbol] = { PG_REVENUE: REVENUE_ROWS, PG_OPERATING_INCOME: EBIT_ROWS };
    }
    emit({ id: request.id, ok: true, data });
    return;
  }
  if (request.op === 'intraday') {
    const end = Date.parse(request.end), start = Date.parse(request.start);
    if (request.interval !== 5 || !Number.isFinite(end) || end - start !== 4 * 24 * 60 * 60 * 1000) {
      emit({ id: request.id, ok: false, error: 'bad-request', message: 'bad intraday window' });
      return;
    }
    if (!ROWS[request.security]) {
      emit({ id: request.id, ok: true, data: { _error: 'unknown security', bars: [], eventType: 'TRADE', tried: ['TRADE'] }, utc: true });
      return;
    }
    if (request.security === 'FLAT US Equity') {
      emit({ id: request.id, ok: true, data: { bars: [], eventType: 'TRADE', tried: ['TRADE', 'BID', 'BEST_BID'] }, utc: true });
      return;
    }
    // Invented bars: one on the previous UTC day, then six five-minute bars ending five minutes before `end`.
    const bar = (ms, close) => ({ time: new Date(ms).toISOString(), open: close - 0.5, high: close + 0.5, low: close - 1, close, volume: 100 });
    const bars = [bar(end - 24 * 60 * 60 * 1000, 10)];
    for (let i = 6; i >= 1; i--) bars.push(bar(end - i * 5 * 60 * 1000, 10 + i));
    emit({ id: request.id, ok: true, data: { bars, eventType: 'TRADE', tried: ['TRADE'] }, utc: true });
    return;
  }
  if (request.op === 'bdp') {
    const data = {};
    for (const security of request.securities) {
      const row = ROWS[security];
      if (!row) { data[security] = { _error: 'unknown security' }; continue; }
      const period = request.overrides?.BEST_FPERIOD_OVERRIDE;
      const forecast = mode === 'blank-cy-counts' && COMPANY_FORECASTS[period]
        ? { ...COMPANY_FORECASTS[period], BEST_EPS_NUMEST: null }
        : COMPANY_FORECASTS[period];
      const year = applyCurrency({ ...YEARS[period], ...forecast }, row, request.overrides);
      const company = request.overrides?.FUND_PER === 'Q' && row.CRNCY === request.overrides.EQY_FUND_CRNCY ? COMPANY_HEADER : {};
      const all = { ...row, ...year, ...DETAIL, ...company };
      if (request.fields.includes('BEST_EBIT')) all.BEST_EBIT = 125;
      data[security] = Object.fromEntries(request.fields.map(field => [field, all[field] ?? null]));
    }
    emit({ id: request.id, ok: true, data, utc: true });
    return;
  }
  emit({ id: request.id, ok: false, error: 'bad-request', message: 'unknown op' });
});
