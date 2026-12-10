// Markets live field check (2026-12-10; docs/markets.md 'Live check'): asks the Bloomberg Terminal on this PC, through the
// bridge's own provider (bridge/markets-bloomberg.mjs), whether each field mnemonic the module uses exists (FLDS field
// info) and whether a reference-data request returns it for a few public securities.
//
// Prints field names, datatypes and status ONLY, never a value: Bloomberg data may not leave the Terminal's user
// (Desktop API licence), and Even's rules ask for demo data in demos. Currency codes are not values. Two checks are
// reported as yes/no without numbers: the market cap is in currency units (not millions), and the 1FY P/E matches
// price / 1FY EPS within 5 % after EQY_FUND_CRNCY has converted the estimates into the quote's currency.
//
// Usage (read only; no subscription, no order service):
//   node scripts/markets-fields.mjs                       # SPX Index, IBM US Equity, 700 HK Equity, BABA US Equity
//   node scripts/markets-fields.mjs "AAPL US Equity" ...  # other public securities
// Python: config.local.json markets.bloomberg.python, else the first python with blpapi on PATH.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createBloombergProvider, DETAIL_FIELDS, estimateCurrency, QUOTE_FIELDS, YEAR_FIELDS } from '../bridge/markets-bloomberg.mjs';

const localFile = fileURLToPath(new URL('../bridge/config.local.json', import.meta.url));
const local = existsSync(localFile) ? JSON.parse(readFileSync(localFile, 'utf8')) : {};
const provider = createBloombergProvider({ ...(local.markets?.bloomberg ?? {}), log: line => console.log(line) });
const securities = process.argv.slice(2).length ? process.argv.slice(2) : ['SPX Index', 'IBM US Equity', '700 HK Equity', 'BABA US Equity'];
const codeOf = value => estimateCurrency(value) ?? 'none';
const shape = value => value === null || value === undefined ? 'empty' : typeof value;

try {
  const started = Date.now();
  const info = await provider.fieldInfo([...new Set([...QUOTE_FIELDS, ...YEAR_FIELDS, ...DETAIL_FIELDS])]);
  console.log(`Field info (${Date.now() - started} ms):`);
  for (const [field, row] of Object.entries(info)) console.log(`  ${field}: ${row.error ? `NOT FOUND (${row.error})` : `${row.datatype} | ${row.description}`}`);
  for (const security of securities) {
    const symbol = provider.normalize(security);
    if (!symbol) { console.log(`${security}: not a security string`); continue; }
    const t0 = Date.now();
    const [quote] = await provider.quote([symbol]);
    console.log(`${symbol}: quote ${quote.error ?? 'ok'} (${Date.now() - t0} ms); fields: ${['name', 'last', 'change', 'changePct', 'currency', 'time', 'marketCap']
      .map(key => `${key}=${shape(quote[key])}`).join(' ')}${quote.time ? ` timeForm=${quote.time.replace(/\d/g, '9')}` : ''}`);
    if (quote.error) continue;
    const t1 = Date.now();
    const detail = await provider.detail(symbol);
    const e = detail.estimates ?? {};
    console.log(`  detail (${Date.now() - t1} ms): currency=${shape(e.currency)} target=${shape(e.targetPrice)} ratings=${Object.keys(e.ratings ?? {}).join('/') || 'empty'} ` +
      `nextEarnings=${shape(e.nextEarnings)}`);
    for (const year of e.years ?? []) {
      console.log(`  ${year.label}: period=${year.period ? year.period.replace(/\d/g, '9') : 'empty'} ${['eps', 'revenue', 'ebitda', 'pe', 'evEbitda'].map(key => `${key}=${shape(year[key])}`).join(' ')}`);
    }
    if (typeof quote.marketCap === 'number') console.log(`  marketCap in currency units (>= 1e6): ${quote.marketCap >= 1e6 ? 'yes' : 'NO'}`);
    // The reporting currency, with no EQY_FUND_CRNCY override, so a converted detail still shows the original code.
    const reported = await provider.reference([symbol], ['EQY_FUND_CRNCY']);
    const fundRow = reported.data?.[symbol];
    const fundCode = fundRow && !fundRow._error ? codeOf(fundRow.EQY_FUND_CRNCY) : 'none';
    console.log(`  price currency: ${codeOf(detail.quote?.currency)}; EQY_FUND_CRNCY: ${fundCode}; estimates currency: ${codeOf(e.currency)}`);
    const fy1 = e.years?.[0];
    const price = detail.quote?.last;
    if (typeof price === 'number' && typeof fy1?.eps === 'number' && fy1.eps > 0 && typeof fy1.pe === 'number') {
      const implied = price / fy1.eps;
      console.log(`  1FY P/E matches price / 1FY EPS within 5 %: ${Math.abs(implied / fy1.pe - 1) <= 0.05 ? 'yes' : 'NO'}`);
    } else console.log('  1FY P/E matches price / 1FY EPS within 5 %: n/a');
  }
} catch (error) {
  console.log(`Live check failed: ${error.code ?? error.message}`);
  process.exitCode = 1;
} finally {
  provider.close();
}
