// Invented numbers exercising the reported large-cap response shape.
export function largeCompany(symbol = 'FCTX US Equity') {
  const price = 315, sharesM = 10800, marketCapM = price * sharesM, netDebtM = -25431;
  const years = Array.from({ length: 10 }, (_, i) => 2022 + i);
  const periods = years.slice(0, 5).map(year => 'FY' + year);
  const segments = (names, values) => ({ periods, series: names.map((name, at) => ({ name, values: values[at] })) });
  return {
    symbol, name: 'Fictional Compute Systems', source: 'Bloomberg', asOf: '2026-12-09T20:45:00Z',
    delayNote: 'Per entitlement', units: 'millions', currency: 'USD', fiscalYearEndMonth: 1,
    lastFiscalYear: 2026, lastReportedPeriod: '2026-10-31', nextEarnings: '2027-02-24',
    valuation: { price, sharesM, marketCapM, netDebtM, tevM: marketCapM + netDebtM },
    forward: Array.from({ length: 7 }, (_, i) => ({
      period: i ? i + 'CY' : '1BF', label: i ? 'CY' + (2025 + i) : 'NTM',
      ...(i < 6 ? { eps: 12 + i * 1.75, pe: price / (12 + i * 1.75) } : {}),
    })),
    quarters: Array.from({ length: 8 }, (_, i) => ({
      label: (2026 + Math.floor(i / 4)) + 'Q' + (i % 4 + 1), estimate: 2.3 + i * 0.29,
      ...(i < 7 ? { actual: 2.42 + i * 0.29, surprise: 0.12, basis: 'adjusted' } : {}),
    })),
    annual: years.map((fiscalYear, i) => ({ fiscalYear, label: 'FY' + fiscalYear, kind: i < 5 ? 'actual' : 'estimate',
      revenueM: 42890 + 24456 * i, ebitM: 2740 + 4824 * i, eps: 0.87 + 1.35 * i })),
    ltm: { revenueM: 151932, ebitM: 23219, eps: 7.51 },
    segments: {
      revenue: segments(['Compute platforms', 'Edge devices', 'Support and licensing'],
        [[26127, 31942, 47870, 59782, 79230], [13132, 17221, 21080, 23120, 30120], [4477, 5837, 6691, 7121, 9410]]),
      ebit: segments(['Compute platforms', 'Edge devices', 'Support and licensing'],
        [[7384, 8271, 12315, 15344, 17228], [1902, 2458, 3002, 3420, 4990], [-475, -535, -501, -408, -350]]),
    },
  };
}
