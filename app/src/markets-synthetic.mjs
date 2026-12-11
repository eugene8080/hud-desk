// Deterministic invented price paths for the bridge mock and app Demo mode.
export const DAY_MS = 86_400_000;

export function seededMarketRandom(seed) {
  let state = 2166136261;
  for (const char of seed) state = Math.imul(state ^ char.codePointAt(0), 16777619);
  state ||= 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 2 ** 32;
  };
}

// The sum approximates a normal draw with unit variance and bounded tails.
const shock = random => (random() + random() + random() + random() - 2) * Math.sqrt(3);
const rounded = value => Number(value.toPrecision(8));

function walk(count, start, end, stepVol, random, session = false) {
  if (count === 1) return [end];
  const deviations = [0];
  for (let i = 1; i < count; i++) {
    const progress = i / (count - 1);
    const volatility = session ? 0.72 + 1.28 * (2 * progress - 1) ** 2 : 1;
    const jump = random() < (session ? 0.045 : 0.015) ? shock(random) * 2.5 : 0;
    deviations.push(deviations[i - 1] * (session ? 0.96 : 0.994) + (shock(random) + jump) * stepVol * volatility);
  }
  // Remove accumulated endpoint drift in log space so the last bar matches the quote exactly.
  const endpoint = deviations.at(-1);
  return deviations.map((deviation, i) => {
    const progress = i / (count - 1);
    const trend = start * (end / start) ** progress;
    const noise = Math.max(-0.55, Math.min(0.55, deviation - progress * endpoint));
    return i === count - 1 ? end : rounded(trend * Math.exp(noise));
  });
}

export function syntheticIntraday(seed, previousClose, last, count, annualVol) {
  const random = seededMarketRandom(seed);
  const dailyVol = annualVol / Math.sqrt(252);
  const open = previousClose * Math.exp(0.38 * Math.log(last / previousClose) + 0.42 * dailyVol * shock(random));
  return walk(count, open, last, dailyVol / Math.sqrt(78), random, true);
}

export function syntheticDailyCloses(seed, last, count, annualVol) {
  const random = seededMarketRandom(seed);
  const start = last * Math.exp((-0.08 + annualVol * shock(random)) * Math.sqrt((count - 1) / 252));
  return walk(count, start, last, annualVol / Math.sqrt(252), random);
}

// Weekly and monthly samples share an underlying daily path. Target revisions are correlated with
// price moves but smoother, and both series meet the current snapshot at the same endpoint.
export function syntheticAnalystHistory(symbol, end, { price, target, buy, hold, sell, consensus, growth = 0.16 }) {
  const date = new Date(end).toISOString().slice(0, 10);
  const endDay = Date.parse(date);
  const seed = `${symbol}|${date}|anr`;
  const days = 5 * 366;
  const prices = walk(days + 1, price / (1 + growth) ** 5, price, 0.29 / Math.sqrt(365), seededMarketRandom(seed));
  const targetOffsets = walk(days + 1, 1, 1, 0.09 / Math.sqrt(365), seededMarketRandom(`${seed}|target`));
  const total = buy + hold + sell;
  const shifts = walk(days + 1, 1, 1, 0.13 / Math.sqrt(365), seededMarketRandom(`${seed}|ratings`));
  const at = time => {
    const back = (endDay - time) / DAY_MS;
    const index = days - back;
    const priceAt = prices[index];
    const priceTrend = (1 + growth) ** (-back / 365);
    const shift = Math.round(total * (shifts[index] - 1) * 0.45);
    const buys = Math.max(0, Math.min(total - sell, buy + shift));
    return {
      date: new Date(time).toISOString().slice(0, 10),
      buy: buys, hold: total - buys - sell, sell, total,
      consensus: Number(Math.max(1, Math.min(5, consensus + (total ? (buys - buy) / total * 1.4 : 0))).toFixed(4)),
      target: back === 0 ? target : rounded(target * priceTrend * (priceAt / (price * priceTrend)) ** 0.55 * targetOffsets[index]),
      price: priceAt,
    };
  };
  const today = new Date(endDay);
  return {
    history: Array.from({ length: 105 }, (_, i) => at(endDay - (104 - i) * 7 * DAY_MS)),
    historyMonthly: Array.from({ length: 60 }, (_, i) => {
      const month = today.getUTCMonth() - (59 - i);
      const year = today.getUTCFullYear();
      const day = Math.min(today.getUTCDate(), new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
      return at(Date.UTC(year, month, day));
    }),
  };
}
