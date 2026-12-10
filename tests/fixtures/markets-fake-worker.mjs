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
    CRNCY: 'USD', LAST_UPDATE_DT: '2026-12-09', TIME: '21:00:00', CUR_MKT_CAP: 12_300_000_000 },
  'CTSO HK Equity': { NAME: 'CONTOSO HOLDINGS', PX_LAST: 18.02, CHG_NET_1D: -0.4, CHG_PCT_1D: -2.17, CRNCY: 'HKD',
    LAST_UPDATE_DT: '2026-12-10', TIME: '08:08:00', CUR_MKT_CAP: 98_000_000_000 },
  // Minor-unit quote: BEST_EPS is multiplied by 100 only when the request's EQY_FUND_CRNCY is exactly GBp.
  'PENCE LN Equity': { NAME: 'PENCE EXAMPLE', LONG_COMP_NAME: 'Pence Example plc', PX_LAST: 210, CHG_NET_1D: 1, CHG_PCT_1D: 0.48,
    CRNCY: 'GBp', LAST_UPDATE_DT: '2026-12-10', TIME: '09:00:00', CUR_MKT_CAP: 3_000_000_000, EQY_FUND_CRNCY: 'GBP' },
  // No pricing currency. EQY_FUND_CRNCY is the label; an override on this row is a wrong request (EPS 0.01).
  'BARE XX Equity': { NAME: 'BARE EXAMPLE', LONG_COMP_NAME: 'Bare Example Co', PX_LAST: 10, CHG_NET_1D: 0.1, CHG_PCT_1D: 1,
    LAST_UPDATE_DT: '2026-12-10', TIME: '10:00:00', CUR_MKT_CAP: 2_000_000_000, EQY_FUND_CRNCY: 'EUR' },
};
const YEARS = {
  '1FY': { BEST_EPS: 2.1, BEST_SALES: 5400, BEST_EBITDA: 1200, BEST_PE_RATIO: 20.2, BEST_EV_TO_BEST_EBITDA: 11.4, BEST_FISCAL_PERIOD_DT: '12/26 Y' },
  '2FY': { BEST_EPS: 2.45, BEST_SALES: 5900, BEST_EBITDA: 1350, BEST_PE_RATIO: 17.3, BEST_EV_TO_BEST_EBITDA: 10.1, BEST_FISCAL_PERIOD_DT: '12/27 Y' },
};
const DETAIL = { BEST_TARGET_PRICE: 50, TOT_BUY_REC: 9, TOT_HOLD_REC: 5, TOT_SELL_REC: 1, EQY_REC_CONS: 4.2, EXPECTED_REPORT_DT: '2027-02-03' };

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
  if (request.op === 'bdp') {
    const data = {};
    for (const security of request.securities) {
      const row = ROWS[security];
      if (!row) { data[security] = { _error: 'unknown security' }; continue; }
      const year = applyCurrency({ ...(YEARS[request.overrides?.BEST_FPERIOD_OVERRIDE] ?? {}) }, row, request.overrides);
      const all = { ...row, ...year, ...DETAIL };
      data[security] = Object.fromEntries(request.fields.map(field => [field, all[field] ?? null]));
    }
    emit({ id: request.id, ok: true, data, utc: true });
    return;
  }
  emit({ id: request.id, ok: false, error: 'bad-request', message: 'unknown op' });
});
