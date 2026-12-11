import { MarketsError, priceCompany } from './markets-bloomberg.mjs';

// Each mnemonic has one record per security. The transport can batch or fan out
// requests as long as it returns these named columns to the mapper.
const fields = {
  MOCK_COMPANY: 'GDSP',
  MOCK_SHARES_OUT: 'GDSP',
  MOCK_NET_DEBT: 'GDSP',
  IQ_TOTAL_REV: 'GDSHE',
  IQ_EBIT: 'GDSHE',
  IQ_DILUT_EPS_EXCL: 'GDSHE',
  IQ_EPS_EST: 'GDSP',
  IQ_EPS_NUM_EST: 'GDSP',
  IQ_REVENUE_EST: 'GDSP',
  IQ_EBIT_EST: 'GDSP',
  MOCK_SEGMENT_REVENUE: 'GDSPV',
  MOCK_SEGMENT_EBIT: 'GDSPV',
  IQ_AVG_BROKER_REC: 'GDSP',
  IQ_PRICE_TARGET: 'GDSP',
  MOCK_BROKER_DETAIL: 'GDSPV',
  MOCK_ANR_HISTORY: 'GDST',
};

export const companyRequests = identifier => Object.entries(fields).map(([mnemonic, fn]) =>
  ({ function: fn, identifier, mnemonic }));

export function responseRows(response, headers) {
  if (response?.ErrMsg !== '' || !Array.isArray(response.Headers) || !Array.isArray(response.Rows)) return [];
  const columns = headers.map(header => response.Headers.indexOf(header));
  if (columns.some(column => column < 0)) return [];
  return response.Rows.filter(item => Array.isArray(item?.Row)).map(({ Row }) => columns.map(column => Row[column]));
}

export const number = value => {
  const parsed = typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : undefined;
};

const date = value => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value) ? value : undefined;
const count = value => {
  const parsed = number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : undefined;
};

// The same mapper handles fixture or future live transport records. The transport
// is responsible for resolving live field names, period requests and units.
export function mapCapitalIqCompany(records, { symbol, source, delayNote, quote }) {
  const byMnemonic = new Map(records.filter(row => row?.Identifier === `${symbol}:` &&
    Object.hasOwn(fields, row.Mnemonic) && row.Function === fields[row.Mnemonic]).map(row => [row.Mnemonic, row]));
  const header = byMnemonic.get('MOCK_COMPANY');
  if (header?.ErrMsg === 'Invalid Identifier') throw new MarketsError('unknown symbol', 404);
  const read = (mnemonic, ...headers) => responseRows(byMnemonic.get(mnemonic), headers);
  const [name, currency, asOf, fiscalMonth, reported, next] =
    read('MOCK_COMPANY', 'Name', 'Currency', 'AsOf', 'FiscalMonth', 'LastReported', 'NextEarnings')[0] ?? [];
  if (typeof asOf !== 'string' || !Number.isFinite(Date.parse(asOf)) || typeof currency !== 'string' || !currency) {
    throw new MarketsError('no data', 502);
  }
  const fiscalYearEndMonth = count(fiscalMonth);
  const values = (mnemonic, parse = number) => new Map(read(mnemonic, 'Period', 'Value')
    .map(([period, value]) => [period, parse(value)]));
  const revenue = values('IQ_TOTAL_REV'), ebit = values('IQ_EBIT'), eps = values('IQ_DILUT_EPS_EXCL');
  const revenueEst = values('IQ_REVENUE_EST'), ebitEst = values('IQ_EBIT_EST'), epsEst = values('IQ_EPS_EST');
  const contributors = values('IQ_EPS_NUM_EST', count);
  const yearLabels = (...metrics) => [...new Set(metrics.flatMap(metric => [...metric.keys()]))]
    .filter(period => /^FY\d{4}$/.test(period)).sort();
  const actualYears = yearLabels(revenue, ebit, eps);
  const estimates = yearLabels(revenueEst, ebitEst, epsEst);
  const lastFiscalYear = actualYears.length ? Number(actualYears.at(-1).slice(2)) : undefined;
  const financials = (label, rev, op, perShare) => ({ revenueM: rev.get(label), ebitM: op.get(label), eps: perShare.get(label) });
  const annualRow = (label, kind, data) => ({ label, fiscalYear: Number(label.slice(2)), kind, ...data });
  const annual = [
    ...actualYears.map(label => annualRow(label, 'actual', financials(label, revenue, ebit, eps))),
    ...estimates.map(label => annualRow(label, 'estimate', financials(label, revenueEst, ebitEst, epsEst))),
  ];
  const ltm = financials('LTM', revenue, ebit, eps);
  const forwardLabels = [...epsEst.keys()].filter(period => /^CY\d{4}$/.test(period)).sort();
  const forward = ['NTM', ...forwardLabels].map((label, i) => ({
    label, period: label === 'NTM' ? '1BF' : `${i}CY`,
    eps: epsEst.get(label), analysts: contributors.get(label),
  })).filter(row => row.eps !== undefined || row.analysts !== undefined);
  const quarters = [...new Set([...epsEst.keys(), ...eps.keys()])].filter(period => /^\d{4}Q[1-4]$/.test(period)).sort().map(label => {
    const estimate = epsEst.get(label), actual = eps.get(label);
    return { label, estimate, actual, basis: 'adjusted',
      surprise: actual !== undefined && estimate !== undefined ? actual - estimate : undefined };
  });

  function segments(mnemonic) {
    const rows = read(mnemonic, 'Segment', 'Period', 'Value');
    const periods = [...new Set(rows.map(([, period]) => period))].filter(period => /^FY\d{4}$/.test(period)).sort();
    const groups = new Map();
    for (const [segment, period, value] of rows) {
      if (!segment) continue;
      if (!groups.has(segment)) groups.set(segment, new Map());
      groups.get(segment).set(period, number(value));
    }
    return periods.length && groups.size ? { periods, series: [...groups].map(([name, data]) =>
      ({ name, values: periods.map(period => data.get(period) ?? null) })) } : undefined;
  }

  const brokers = read('MOCK_BROKER_DETAIL', 'Firm', 'Analyst', 'Rating', 'Bucket', 'Score', 'Target', 'Date')
    .filter(([firm]) => typeof firm === 'string' && firm)
    .map(([firm, analyst, rating, bucket, score, target, time]) =>
      ({ firm, analyst, rating, bucket, score: number(score), target: number(target), date: date(time) }))
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  const historyRows = read('MOCK_ANR_HISTORY', 'Frequency', 'Date', 'Buy', 'Hold', 'Sell', 'Consensus', 'Target', 'Price');
  const historyFor = frequency => historyRows.filter(([interval, time]) => interval === frequency && date(time))
    .map(([, time, buy, hold, sell, consensus, target, price]) => ({
      date: time, buy: count(buy), hold: count(hold), sell: count(sell),
      total: [buy, hold, sell].every(value => count(value) !== undefined) ? count(buy) + count(hold) + count(sell) : undefined,
      consensus: number(consensus), target: number(target), price: number(price),
    })).sort((a, b) => a.date.localeCompare(b.date));
  const history = historyFor('Weekly'), historyMonthly = historyFor('Monthly');
  const [buy, hold, sell, total, consensus] = read('IQ_AVG_BROKER_REC', 'Buy', 'Hold', 'Sell', 'Total', 'Consensus')[0] ?? [];
  const [targetMean, targetMedian, targetHigh, targetLow, targetCount] =
    read('IQ_PRICE_TARGET', 'Mean', 'Median', 'High', 'Low', 'Count')[0] ?? [];
  const brokerCount = Math.max(brokers.length, count(total) ?? 0);
  const summary = { buy: count(buy), hold: count(hold), sell: count(sell), total: count(total), consensus: number(consensus),
    consensus4w: history.at(-5)?.consensus, price52w: history.at(-53)?.price,
    targetMean: number(targetMean), targetMedian: number(targetMedian), targetHigh: number(targetHigh), targetLow: number(targetLow),
    targetCount: count(targetCount), targetAnalysts: count(total) };
  const revenueSegments = segments('MOCK_SEGMENT_REVENUE'), ebitSegments = segments('MOCK_SEGMENT_EBIT');
  const single = mnemonic => number(read(mnemonic, 'Value')[0]?.[0]);
  return priceCompany({
    symbol, name, source, asOf: new Date(asOf).toISOString(), delayNote, currency, units: 'millions',
    fiscalYearEndMonth: fiscalYearEndMonth >= 1 && fiscalYearEndMonth <= 12 ? fiscalYearEndMonth : undefined,
    lastFiscalYear, lastReportedPeriod: date(reported), nextEarnings: date(next),
    valuation: { sharesM: single('MOCK_SHARES_OUT'), netDebtM: single('MOCK_NET_DEBT') },
    ...(forward.length && { forward }), ...(quarters.length && { quarters }), ...(annual.length && { annual }),
    ...(Object.values(ltm).some(value => value !== undefined) && { ltm }),
    ...((revenueSegments || ebitSegments) && { segments: { revenue: revenueSegments, ebit: ebitSegments } }),
    ...((brokerCount || history.length || historyMonthly.length || Object.values(summary).some(value => value !== undefined)) && {
      analysts: { summary, brokers: brokers.slice(0, 40), brokerCount, history, historyMonthly },
    }),
  }, quote);
}
