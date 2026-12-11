// Opt-in live probe. Prints contract keys, row counts and a date-format check only.
import { createYahooProvider } from '../bridge/markets-yahoo.mjs';
import { MarketsError } from '../bridge/markets.mjs';

const provider = createYahooProvider();
const symbols = ['AAPL', '0700.HK', '^GSPC', '^HSI', 'EURUSD=X'];
const keys = record => Object.keys(record ?? {}).sort().join(',') || 'none';
const code = error => error instanceof MarketsError ? error.code : 'failed';

if (!process.argv.includes('--charts-only')) {
  try {
    const items = await provider.quote(symbols);
    for (const item of items) {
      console.log(item.symbol, 'quote', item.error ?? keys(item));
      if (item.error || !['AAPL', '0700.HK'].includes(item.symbol)) continue;
      try {
        const detail = await provider.detail(item.symbol, item);
        console.log(item.symbol, 'detail', keys(detail.estimates), 'years', detail.estimates?.years?.length ?? 0,
          'year fields', keys(detail.estimates?.years?.[0]));
        const view = await provider.company(item.symbol, item);
        console.log(item.symbol, 'company', keys(view), 'valuation', keys(view.valuation), 'LTM', keys(view.ltm),
          'forward', view.forward?.length ?? 0, 'quarters', view.quarters?.length ?? 0, 'annual', view.annual?.length ?? 0);
      } catch (error) { console.log(item.symbol, 'company/detail', code(error)); }
    }
  } catch (error) { console.log('quote batch', code(error)); }
}
for (const symbol of symbols) {
  try {
    const chart = await provider.intraday(symbol);
    const { barCount, previousFrom, zone, ...view } = chart;
    console.log(symbol, 'intraday', keys(view), 'points', chart.points.length,
      'session pattern', /^\d{4}-\d{2}-\d{2}$/.test(chart.session) ? 'YYYY-MM-DD' : 'invalid');
  } catch (error) { console.log(symbol, 'intraday', code(error)); }
}
provider.close();
