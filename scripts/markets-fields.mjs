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
//   node scripts/markets-fields.mjs --company             # company check for IBM, NVDA and 700 HK by default
//   node scripts/markets-fields.mjs --intraday            # intraday shape check: SPX, IBM, 700 HK, EURUSD, CL1
// Python: config.local.json markets.bloomberg.python, else the first python with blpapi on PATH.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COMPANY_ACTUAL_EPS, COMPANY_ANALYST_BULK_FIELD, COMPANY_ANALYST_FIELDS, COMPANY_ESTIMATE_FIELDS,
  COMPANY_FORWARD_FIELDS, COMPANY_HEADER_FIELDS, COMPANY_HISTORY_FIELDS, COMPANY_SEGMENT_FIELDS,
  createBloombergProvider, derivedDilutedEps, DETAIL_FIELDS, estimateCurrency, exchangeDate, exchangeZone,
  fiscalHistoryRequest, QUOTE_FIELDS, YEAR_FIELDS } from '../bridge/markets-bloomberg.mjs';

const localFile = fileURLToPath(new URL('../bridge/config.local.json', import.meta.url));
const local = existsSync(localFile) ? JSON.parse(readFileSync(localFile, 'utf8')) : {};
const companyOnly = process.argv.includes('--company');
const intradayOnly = process.argv.includes('--intraday');
const args = process.argv.slice(2).filter(arg => arg !== '--company' && arg !== '--intraday');
const provider = createBloombergProvider(local.markets?.bloomberg ?? {});
const securities = args.length ? args : intradayOnly ? ['SPX Index', 'IBM US Equity', '700 HK Equity', 'EURUSD Curncy', 'CL1 Comdty']
  : companyOnly ? ['IBM US Equity', 'NVDA US Equity', '700 HK Equity']
  : ['SPX Index', 'IBM US Equity', '700 HK Equity', 'BABA US Equity'];
const codeOf = value => estimateCurrency(value) ?? 'none';
const shape = value => value === null || value === undefined ? 'empty' : typeof value;
const yesNo = value => value ? 'yes' : 'no';
const fieldsOf = (fields, data) => fields.map(field => `${field}=${shape(data?.[field])}`).join(' ');

async function checkCompany(symbol, quote) {
  const company = await provider.company(symbol, quote);
  const { currency, valuation, forward = [], quarters = [], annual = [], segments, ltm, analysts, lastReportedPeriod } = company;
  const overrides = currency ? { EQY_FUND_CRNCY: currency } : {};
  const header = await provider.reference([symbol], COMPANY_HEADER_FIELDS, { ...overrides, FUND_PER: 'Q' });
  const hist = lastReportedPeriod ? await provider.historical([symbol], COMPANY_HISTORY_FIELDS,
    fiscalHistoryRequest('YEARLY', lastReportedPeriod, currency)) : {};
  const actuals = annual.filter(row => row.kind === 'actual');
  const estimates = annual.filter(row => row.kind === 'estimate');
  const latest = Array.isArray(hist[symbol]) ? hist[symbol].at(-1) : undefined;
  const calculated = derivedDilutedEps(latest);
  const reported = latest?.IS_DILUTED_EPS;
  console.log(`${symbol}: company`);
  console.log(`  quote ${fieldsOf(['PX_LAST', 'CRNCY'], { PX_LAST: quote.last, CRNCY: quote.currency })}`);
  console.log(`  header ${fieldsOf(COMPANY_HEADER_FIELDS, header.data[symbol])}`);
  console.log(`  forward (${forward.length} rows, ${forward.filter(row => row.eps !== undefined).length} EPS, ${forward.filter(row => row.analysts !== undefined).length} analyst counts) ${fieldsOf(COMPANY_FORWARD_FIELDS, { BEST_EPS: forward[0]?.eps, BEST_EPS_NUMEST: forward[0]?.analysts })}`);
  console.log(`  quarterly (${quarters.length} rows, ${quarters.filter(row => row.estimate !== undefined).length} estimates, ${quarters.filter(row => row.basis === 'adjusted').length} adjusted actuals, ${quarters.filter(row => row.basis === 'gaap').length} GAAP actuals) ${fieldsOf(['BEST_EPS', COMPANY_ACTUAL_EPS], { BEST_EPS: quarters.find(row => row.estimate !== undefined)?.estimate, [COMPANY_ACTUAL_EPS]: quarters.find(row => row.basis === 'adjusted')?.actual })}`);
  console.log(`  FY actuals (${actuals.length} rows) ${fieldsOf(COMPANY_HISTORY_FIELDS, latest)}`);
  console.log(`  FY estimates (${estimates.length} rows) ${fieldsOf(COMPANY_ESTIMATE_FIELDS.slice(0, 3), { BEST_EPS: estimates[0]?.eps, BEST_SALES: estimates[0]?.revenueM, BEST_EBIT: estimates[0]?.ebitM })}`);
  const [revenue, ebit] = [segments?.revenue, segments?.ebit];
  console.log(`  segments ${COMPANY_SEGMENT_FIELDS[0]}=${revenue?.series.length ?? 0} (${revenue?.periods.length ?? 0} years) ${COMPANY_SEGMENT_FIELDS[1]}=${ebit?.series.length ?? 0} (${ebit?.periods.length ?? 0} years)`);
  console.log(`  LTM ${fieldsOf(['revenueM', 'ebitM', 'eps'], ltm)}`);
  const summary = analysts?.summary;
  const brokers = analysts?.brokers ?? [];
  const weekly = analysts?.history ?? [];
  const monthly = analysts?.historyMonthly ?? [];
  console.log(`  analysts summary ${fieldsOf(['buy', 'hold', 'sell', 'total', 'consensus', 'consensus4w', 'targetMean', 'targetCount', 'targetAnalysts', 'upsidePct', 'ltmReturnPct'], summary)}`);
  console.log(`  analysts history weekly=${weekly.length} (${fieldsOf(['date', 'buy', 'hold', 'sell', 'total', 'consensus', 'target', 'price'], weekly.at(-1))}) monthly=${monthly.length}`);
  console.log(`  analysts brokers (${brokers.length} kept of ${analysts?.brokerCount ?? brokers.length}, ${COMPANY_ANALYST_BULK_FIELD}) ${fieldsOf(['firm', 'analyst', 'bucket', 'rating', 'score', 'target', 'date', 'action'], brokers[0])}`);
  console.log(`  TEV equals market cap plus net debt: ${yesNo(Number.isFinite(valuation?.tevM) && valuation.tevM === valuation.marketCapM + valuation.netDebtM)}`);
  console.log(`  Latest FY EARN_FOR_COMMON / IS_SH_FOR_DILUTED_EPS within 5% of IS_DILUTED_EPS: ${yesNo(Number.isFinite(calculated) && Number.isFinite(reported) && Math.abs(calculated - reported) <= Math.abs(reported) * 0.05)}`);
}

function checkIntraday(symbol, view) {
  const session = typeof view.session === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(view.session) ? view.session.replaceAll(/\d/g, '9') : 'empty';
  const points = Array.isArray(view.points) ? view.points.length : 'empty';
  console.log(`${symbol}: intraday bars=${view.barCount ?? 'empty'} points=${points} session=${session} live=${yesNo(view.live)} ` +
    `event=${view.eventType ?? 'empty'} tried=${Array.isArray(view.tried) ? view.tried.join(',') : 'empty'} zone=${view.zone ?? 'empty'} ` +
    `previous=${view.previousFrom ?? 'none'} interval=${view.intervalMin ?? 'empty'} ` +
    `${['open', 'high', 'low', 'last', 'previousClose', 'currency'].map(key => `${key}=${shape(view[key])}`).join(' ')}`);
  if (typeof points === 'number' && points > 120) {
    console.log('  OVER 120 points');
    process.exitCode = 1;
  }
}

try {
  if (intradayOnly) {
    const names = ['PX_YEST_CLOSE', 'TIME_ZONE_NUM', 'ID_MIC_PRIM_EXCH'];
    const started = Date.now();
    const info = await provider.fieldInfo(names);
    console.log(`Intraday field info (${Date.now() - started} ms):`);
    for (const field of names) {
      const row = info[field];
      console.log(`  ${field}: ${row?.error ? `NOT FOUND (${row.error})` : row ? `${row.datatype} | ${row.description}` : 'NOT FOUND'}`);
    }
    for (const security of securities) {
      const symbol = provider.normalize(security);
      if (!symbol) { console.log(`${security}: not a security string`); continue; }
      const t0 = Date.now();
      try {
        const [quote] = await provider.quote([symbol]);
        if (quote.error === 'unknown symbol') { console.log(`${symbol}: intraday unknown symbol`); process.exitCode = 1; continue; }
        const view = await provider.intraday(symbol, quote);
        checkIntraday(symbol, view);
        const zoneRow = (await provider.reference([symbol], ['TIME_ZONE_NUM', 'ID_MIC_PRIM_EXCH'])).data?.[symbol];
        const hours = zoneRow?.TIME_ZONE_NUM;
        const offsetOk = typeof hours === 'number' && Number.isFinite(hours) && hours >= -12 && hours <= 14;
        const mic = typeof zoneRow?.ID_MIC_PRIM_EXCH === 'string' ? zoneRow.ID_MIC_PRIM_EXCH.trim() : '';
        const micState = !mic ? 'empty' : exchangeZone(mic, undefined).source === 'mic' ? 'mapped' : 'unmapped';
        console.log(`  tz=${shape(hours)} offset=${offsetOk ? 'in-range' : 'unused'} mic=${micState}`);
        const latest = Date.parse(view.points?.at(-1)?.t ?? '');
        if (micState === 'mapped' && offsetOk && Number.isFinite(latest)) {
          const same = exchangeDate(latest, exchangeZone(mic, undefined)) === exchangeDate(latest, exchangeZone('', hours));
          console.log(`  offset date matches MIC date: ${same ? 'yes' : 'NO'}`);
        }
        console.log(`  read ${Date.now() - t0} ms`);
      } catch (error) {
        console.log(`${symbol}: intraday ${error.code ?? 'failed'} (${Date.now() - t0} ms)`);
        process.exitCode = 1;
      }
    }
  } else if (!companyOnly) {
    const started = Date.now();
    const info = await provider.fieldInfo([...new Set([...QUOTE_FIELDS, ...YEAR_FIELDS, ...DETAIL_FIELDS])]);
    console.log(`Field info (${Date.now() - started} ms):`);
    for (const [field, row] of Object.entries(info)) console.log(`  ${field}: ${row.error ? `NOT FOUND (${row.error})` : `${row.datatype} | ${row.description}`}`);
  }
  if (!intradayOnly) for (const security of securities) {
    const symbol = provider.normalize(security);
    if (!symbol) { console.log(`${security}: not a security string`); continue; }
    const t0 = Date.now();
    const [quote] = await provider.quote([symbol]);
    if (companyOnly) {
      try { await checkCompany(symbol, quote); }
      catch (error) {
        console.log(`${symbol}: company ${error.code ?? 'failed'}`);
        process.exitCode = 1;
      }
      continue;
    }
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
  console.log(`Live check failed: ${error.code ?? 'failed'}`);
  process.exitCode = 1;
} finally {
  provider.close();
}
