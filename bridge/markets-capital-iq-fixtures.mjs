import { DAY_MS, syntheticAnalystHistory } from '../app/src/markets-synthetic.mjs';

// All figures, firms and people in this file are invented. Prices are in cents.
export const securities = new Map([
  ['MOCKNW', { name: 'Northwind Robotics', previous: 4810, close: 4924, vol: 0.44, shares: 118, netDebt: 175,
    revenue: 2240, margin: 0.18, growth: 0.13, segments: ['Automation', 'Controls', 'Service'], buy: 21, sell: 2 }],
  ['MOCKFB', { name: 'Fabrikam Materials', previous: 8260, close: 8111, vol: 0.32, shares: 84, netDebt: -92,
    revenue: 3060, margin: 0.22, growth: 0.09, segments: ['Coatings', 'Composites', 'Polymers'], buy: 18, sell: 4 }],
  ['MOCKCT', { name: 'Contoso Power', previous: 2735, close: 2735, vol: 0.25, shares: 231, netDebt: 1400,
    revenue: 3840, margin: 0.16, growth: 0.06, segments: ['Distribution', 'Storage', 'Generation'], buy: 15, sell: 5 }],
]);

const firmNames = ['Lark Vale', 'Aster Quay', 'Mica Ridge', 'Swift Hollow', 'Crane Bluff',
  'Otter Reach', 'Wren Heath', 'Flint Glen', 'Plover Point', 'Kite Marsh'];
const surnames = ['Fenwick', 'Morel', 'Ishida', 'Mensah', 'Salcedo', 'Lund', 'Qureshi', 'Sato', 'Ibarra', 'Dubois'];
const round = (value, decimals = 2) => Number(value.toFixed(decimals));
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
const isoDay = time => new Date(time).toISOString().slice(0, 10);

export function companyFixture(symbol, asOf) {
  const security = securities.get(symbol);
  const price = security.close / 100;
  const snapshot = Date.parse(asOf);
  const lastFY = new Date(snapshot).getUTCFullYear() - 1;
  const financials = offset => {
    const revenue = Math.round(security.revenue * (1 + security.growth) ** offset);
    const ebit = Math.round(revenue * (security.margin + offset * 0.004));
    const earnings = (ebit - Math.max(0, security.netDebt) * 0.045) * 0.76;
    return [revenue, ebit, round(earnings / security.shares, 4)];
  };
  const actuals = Array.from({ length: 5 }, (_, i) => [`FY${lastFY - 4 + i}`, ...financials(i - 4)]);
  const forecasts = Array.from({ length: 6 }, (_, i) => [`FY${lastFY + 1 + i}`, ...financials(i + 1)]);
  // Last reported quarter is Q4. LTM therefore equals the latest fiscal year.
  const ltm = ['LTM', ...actuals.at(-1).slice(1)];
  const seasons = [0.22, 0.24, 0.25, 0.29];
  const quarterRows = (year, eps) => {
    const first = seasons.slice(0, 3).map(weight => round(eps * weight, 4));
    return [...first, round(eps - first.reduce((sum, value) => sum + value, 0), 4)]
      .map((value, i) => [`${year}Q${i + 1}`, value]);
  };
  const actualQuarters = quarterRows(lastFY, ltm[3]);
  const quarterEstimates = [
    ...actualQuarters.map(([label, eps], i) => [label, round(eps * [0.96, 1.03, 1, 0.94][i], 4)]),
    ...quarterRows(lastFY + 1, forecasts[0][3]),
  ];
  const calendarEps = forecasts.map(([, , , eps], i) => [`CY${lastFY + 1 + i}`, eps]);
  const forwardEps = [['NTM', round(calendarEps[0][1] * 0.96 + calendarEps[1][1] * 0.04, 4)], ...calendarEps];
  const annualEstimates = forecasts.slice(0, 5);
  const segmentRows = (index, weights) => actuals.flatMap(row => {
    const a = Math.round(row[index] * weights[0]), b = Math.round(row[index] * weights[1]);
    return security.segments.map((name, i) => [name, row[0], [a, b, row[index] - a - b][i]]);
  });

  const total = 30, { buy, sell } = security, hold = total - buy - sell;
  const ratings = Array.from({ length: total }, (_, i) => {
    const rank = i * 7 % total;
    return rank < buy ? ['Buy', 'buy', rank % 3 === 0 ? 5 : 4]
      : rank < buy + hold ? ['Hold', 'hold', 3] : ['Sell', 'sell', rank % 2 === 0 ? 2 : 1];
  });
  const brokers = ratings.map(([rating, bucket, score], i) => {
    const suffix = ['Securities', 'Research', 'Capital'][Math.floor(i / 10)];
    const analyst = `${['M.', 'E.', 'R.'][Math.floor(i / 10)]} ${surnames[i % 10]}`;
    const target = round(price * (0.74 + score * 0.093 + (i % 7 - 3) * 0.018));
    return [`${firmNames[i % 10]} ${suffix}`, analyst, rating, bucket, score, target, isoDay(snapshot - (i + 1) * 3 * DAY_MS)];
  });
  const targets = brokers.map(row => row[5]).sort((a, b) => a - b);
  const targetMean = round(mean(targets)), targetMedian = round(mean(targets.slice(14, 16)));
  const consensus = round(mean(ratings.map(row => row[2])), 4);
  const { history, historyMonthly } = syntheticAnalystHistory(symbol, snapshot,
    { price, target: targetMean, buy, hold, sell, consensus, growth: security.growth });
  const anrRows = (frequency, points) => points.map(point =>
    [frequency, point.date, point.buy, point.hold, point.sell, point.consensus, point.target, point.price]);
  const fiscalRows = [...actuals, ltm];
  const metric = (rows, index) => [['Period', 'Value'], rows.map(row => [row[0], row[index]])];
  return {
    MOCK_COMPANY: [['Name', 'Currency', 'AsOf', 'FiscalMonth', 'LastReported', 'NextEarnings'],
      [[security.name, 'USD', asOf, 12, `${lastFY}-12-31`, `${lastFY + 1}-04-22`]]],
    MOCK_SHARES_OUT: [['Value'], [[security.shares]]],
    MOCK_NET_DEBT: [['Value'], [[security.netDebt]]],
    IQ_TOTAL_REV: metric(fiscalRows, 1),
    IQ_EBIT: metric(fiscalRows, 2),
    IQ_DILUT_EPS_EXCL: [['Period', 'Value'], [...metric(fiscalRows, 3)[1], ...actualQuarters]],
    IQ_EPS_EST: [['Period', 'Value'], [...metric(annualEstimates, 3)[1], ...forwardEps, ...quarterEstimates]],
    IQ_EPS_NUM_EST: [['Period', 'Value'], forwardEps.map(([label], i) => [label, total - Math.max(0, i - 1) * 4])],
    IQ_REVENUE_EST: metric(annualEstimates, 1),
    IQ_EBIT_EST: metric(annualEstimates, 2),
    MOCK_SEGMENT_REVENUE: [['Segment', 'Period', 'Value'], segmentRows(1, [0.52, 0.32])],
    MOCK_SEGMENT_EBIT: [['Segment', 'Period', 'Value'], segmentRows(2, [0.61, 0.27])],
    IQ_AVG_BROKER_REC: [['Buy', 'Hold', 'Sell', 'Total', 'Consensus'], [[buy, hold, sell, total, consensus]]],
    IQ_PRICE_TARGET: [['Mean', 'Median', 'High', 'Low', 'Count'],
      [[targetMean, targetMedian, targets.at(-1), targets[0], targets.length]]],
    MOCK_BROKER_DETAIL: [['Firm', 'Analyst', 'Rating', 'Bucket', 'Score', 'Target', 'Date'], brokers],
    MOCK_ANR_HISTORY: [['Frequency', 'Date', 'Buy', 'Hold', 'Sell', 'Consensus', 'Target', 'Price'],
      [...anrRows('Weekly', history), ...anrRows('Monthly', historyMonthly)]],
  };
}
