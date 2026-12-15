export type MarketLookup = { query: string; ticker: boolean; exchange?: string; view: 'chart' | 'page' };
export type MarketMatch = { symbol: string; name: string; exchange?: string };

const venues: Record<string, { fmp: string; twelve: string; names: RegExp }> = {
  US: { fmp: '', twelve: '', names: /^(US|NASDAQ|NYSE(?: ARCA)?|AMEX|XNAS|XNYS|ARCX|BATS|OTC|UNITED STATES)$/i },
  HK: { fmp: '.HK', twelve: 'HKEX', names: /^(HK|HKEX|HKSE|XHKG|HONG KONG)$/i },
  LN: { fmp: '.L', twelve: 'LSE', names: /^(LN|UK|LSE|XLON|UNITED KINGDOM)$/i },
  JP: { fmp: '.T', twelve: 'JPX', names: /^(JP|JPX|TSE|XTKS|JAPAN)$/i },
  CN: { fmp: '.TO', twelve: 'TSX', names: /^(CN|CA|TSX|XTSE|CANADA)$/i },
  AU: { fmp: '.AX', twelve: 'ASX', names: /^(AU|ASX|XASX|AUSTRALIA)$/i },
  GR: { fmp: '.DE', twelve: 'XETR', names: /^(GR|XETR|XETRA|GERMANY)$/i },
  FP: { fmp: '.PA', twelve: 'EURONEXT', names: /^(FP|PAR|XPAR|EURONEXT PARIS|FRANCE)$/i },
  SP: { fmp: '.SI', twelve: 'SGX', names: /^(SP|SGX|XSES|SINGAPORE)$/i },
};
const exchangeCode = (raw: string) => ({ UK: 'LN', CA: 'CN' })[raw] ?? raw;
const normalize = (text: string) => text.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');
const tickerKey = (text: string) => /^\d+$/.test(text) ? String(Number(text)) : normalize(text);

export function parseMarketLookup(input: string): MarketLookup | undefined {
  const text = input.normalize('NFKC').trim().replace(/^(?:hey jarvis[, ]+|please +)+/i, '')
    .replace(/[.!?]+$/, '').replace(/ please$/i, '').trim();
  const requested = /^(?:(?:open|show)(?: me)?(?: up)? (?:the )?)?(stock chart|stock page|chart)(?: for| of) (.+)$/i.exec(text);
  const stock = /^(?:open|show)(?: me)?(?: up)? (?:the )?stock(?: for)? (.+)$/i.exec(text);
  const tail = /^(?:open |show (?:me )?)?(.+?) (?:stock )?chart$/i.exec(text);
  const equity = /^([a-z0-9./ -]+) equity$/i.exec(text);
  let query = (requested?.[2] ?? stock?.[1] ?? tail?.[1] ?? (equity && text))?.trim();
  if (!query || !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .'’/&-]{0,78}$/u.test(query)) return;
  query = query.replace(/\s+/g, ' ');
  const yellow = / equity$/i.test(query);
  query = query.replace(/ equity$/i, '');
  const parts = query.split(' ');
  const suffix = parts.length > 1 ? exchangeCode(parts.at(-1)!.toUpperCase()) : '';
  const exchange = Object.hasOwn(venues, suffix) ? suffix : undefined;
  if (exchange) query = parts.slice(0, -1).join(' ');
  const spelled = /^(?:[a-z0-9][ .]){1,7}[a-z0-9]$/i.test(query);
  if (spelled) query = query.replace(/[ .]/g, '');
  // Speech recognition often lowercases short tickers. Longer single words
  // keep name search unless the user actually dictated ticker form.
  const named = !!(requested || stock) && /^\p{Lu}\p{Ll}+$/u.test(query);
  const ticker = spelled || yellow || !!exchange || !named && /^[a-z0-9]{1,5}$/i.test(query)
    || /^[a-z\d]+[.-][a-z\d]{1,3}$/i.test(query);
  if (!requested && !stock && !equity && !ticker) return;
  if (!requested && !stock && !equity && !/^[a-z0-9.\- ]{1,20}$/i.test(query)) return;
  return { query: ticker ? query.toUpperCase() : query, ticker, exchange,
    view: tail || /chart$/i.test(requested?.[1] ?? '') ? 'chart' : 'page' };
}

export function marketSearchTerm(lookup: MarketLookup, provider: 'fmp' | 'twelve' | 'bloomberg') {
  const venue = lookup.exchange ? venues[lookup.exchange] : undefined;
  if (provider === 'fmp' && lookup.ticker && venue?.fmp && !lookup.query.includes('.')) {
    const ticker = lookup.exchange === 'HK' && /^\d+$/.test(lookup.query) ? lookup.query.padStart(4, '0') : lookup.query;
    return ticker + venue.fmp;
  }
  if (provider === 'bloomberg' && lookup.ticker && lookup.exchange) return `${lookup.query} ${lookup.exchange}`;
  return lookup.query;
}

export function twelveLookupSymbol(symbol: string, exchange: string, mic: string, country: string) {
  if (venues.US.names.test(exchange) || venues.US.names.test(mic) || venues.US.names.test(country)) return symbol;
  const venue = Object.values(venues).find(v => v.names.test(exchange) || v.names.test(mic));
  return venue?.twelve ? `${symbol}:${venue.twelve}` : /^[A-Z0-9]{2,8}$/.test(mic) ? `${symbol}:${mic}` : symbol;
}

export function rankedMarketMatches(lookup: MarketLookup, matches: readonly MarketMatch[]) {
  const wanted = normalize(lookup.query), wantedTicker = tickerKey(lookup.query);
  const venue = lookup.exchange ? venues[lookup.exchange] : undefined;
  const unique = new Map<string, { match: MarketMatch; score: number }>();
  for (const match of matches) {
    const [base] = match.symbol.split(/[ :]/);
    const listed = / (\w+) Equity$/i.exec(match.symbol)?.[1];
    const suffix = /\.[A-Z]+$/.exec(base)?.[0];
    if (venue && !(listed === lookup.exchange || venue.names.test(match.exchange ?? '')
      || (suffix && suffix === venue.fmp))) continue;
    const ticker = tickerKey(base), root = tickerKey(suffix ? base.slice(0, -suffix.length) : base);
    const name = normalize(match.name);
    const exactTicker = ticker === wantedTicker || root === wantedTicker;
    const score = lookup.ticker && exactTicker ? 100 : name === wanted ? 98 : name.startsWith(wanted) ? 90
      : exactTicker ? 80 : name.includes(wanted) ? 75 : ticker.startsWith(wanted) ? 65 : 0;
    if (score && score > (unique.get(match.symbol)?.score ?? 0)) unique.set(match.symbol, { match, score });
  }
  const ranked = [...unique.values()].sort((a, b) => b.score - a.score);
  return ranked.filter(({ score }) => score >= (ranked[0]?.score ?? 0) - 9).slice(0, 3).map(({ match }) => match);
}
