export type MarketLookup = { query: string; ticker: boolean; exchange?: string; view: 'chart' | 'page' };
export type MarketMatch = { symbol: string; name: string; exchange?: string };
export type MarketLookupTrace = { provider: string; query: string; count: number; error: string; stage: 'search' | 'direct' };
export type MarketLookupProvider = {
  id: string;
  search: (lookup: MarketLookup) => Promise<MarketMatch[]>;
  verify?: (symbol: string) => Promise<MarketMatch | undefined>;
};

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
    .replace(/\s+/g, ' ').replace(/[.!?]+$/, '').replace(/(?:,? please| for me)+$/i, '').trim();
  const action = /^(?:(?:open|show|bring|pull)(?: up)?(?: me)?(?: up)? |take me to |let me see )(?:the |a )?/i;
  const body = text.replace(action, '');
  const requested = /^(stock charts?|stock pages?|charts?)(?: for| of| on) (.+)$/i.exec(body);
  const stock = body !== text ? /^stock (?:for )?(.+)$/i.exec(body) : null;
  const tail = /^(.+?) (?:stock )?chart$/i.exec(body);
  const equity = /^([a-z0-9./ -]+) equity$/i.exec(text);
  let query = (requested?.[2] ?? stock?.[1] ?? tail?.[1] ?? (equity ? text : undefined))
    ?.replace(/^(?:the )?(?:(?:ticker|symbol|company)(?: symbol)? )/i, '').trim();
  if (!query || !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .'’/&-]{0,78}$/u.test(query)) return;
  query = query.replace(/\s+/g, ' ');
  const yellow = / equity$/i.test(query);
  query = query.replace(/ equity$/i, '');
  const parts = query.split(' ');
  const suffix = parts.length > 1 ? exchangeCode(parts.at(-1)!.toUpperCase()) : '';
  const exchange = Object.hasOwn(venues, suffix) ? suffix : undefined;
  if (exchange) query = parts.slice(0, -1).join(' ');
  const spelled = /^(?:[a-z0-9][ .]+){1,7}[a-z0-9]$/i.test(query);
  if (spelled) query = query.replace(/[ .]/g, '');
  // Speech recognition often lowercases short tickers. Longer single words
  // keep name search unless the user actually dictated ticker form.
  const named = !!(requested || stock) && /^\p{Lu}\p{Ll}+$/u.test(query);
  const ticker = spelled || yellow || !!exchange || !named && /^[a-z0-9]{1,5}$/i.test(query)
    || /^[a-z\d]+[.-][a-z\d]{1,3}$/i.test(query);
  if (!requested && !stock && !equity && !ticker) return;
  if (!requested && !stock && !equity && !/^[a-z0-9.\- ]{1,20}$/i.test(query)) return;
  return { query: ticker ? query.toUpperCase() : query, ticker, exchange,
    view: tail || /charts?$/i.test(requested?.[1] ?? '') ? 'chart' : 'page' };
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
    if (typeof match?.symbol !== 'string' || typeof match.name !== 'string') continue;
    const [base] = match.symbol.split(/[ :]/);
    const listed = / (\w+) Equity$/i.exec(match.symbol)?.[1];
    const suffix = /\.[A-Z]+$/.exec(base)?.[0];
    if (venue && !(listed === lookup.exchange || venue.names.test(match.exchange ?? '')
      || (suffix && suffix === venue.fmp))) continue;
    const ticker = tickerKey(base), root = tickerKey(suffix ? base.slice(0, -suffix.length) : base);
    const name = normalize(match.name);
    const exactTicker = ticker === wantedTicker || root === wantedTicker;
    const issuer = normalize(match.name.replace(/\s*\([^()]+\)$/, '')
      .replace(/(?:\s+(?:inc\.?|corp\.?|corporation|company|ltd\.?|limited))+$/i, ''));
    const usComposite = !venue && listed === 'US' &&
      (lookup.ticker && exactTicker || issuer === wanted && /\(U\.S\.\)$/i.test(match.name));
    const score = usComposite ? 112 : lookup.ticker && exactTicker ? 100 : name === wanted ? 98 : name.startsWith(wanted) ? 90
      : exactTicker ? 80 : name.includes(wanted) ? 75 : ticker.startsWith(wanted) ? 65 : 0;
    if (score && score > (unique.get(match.symbol)?.score ?? 0)) unique.set(match.symbol, { match, score });
  }
  const ranked = [...unique.values()].sort((a, b) => b.score - a.score);
  // Bloomberg can return the same US stock on the composite and several US
  // venues. Preserve distinct issuers and foreign listings.
  const listingKey = (match: MarketMatch) => match.symbol.split(' ')[0] + ':' + normalize(match.name.replace(/\s*\([^()]+\)$/, ''));
  const us = new Set(ranked.filter(({ match }) => / US Equity$/.test(match.symbol)).map(({ match }) => listingKey(match)));
  return ranked.filter(({ match, score }) => score >= (ranked[0]?.score ?? 0) - 9
    && !(/ U[NWQAPV] Equity$/.test(match.symbol) && us.has(listingKey(match))))
    .slice(0, 3).map(({ match }) => match);
}

function directMarketSymbol(lookup: MarketLookup, provider: string) {
  if (!lookup.ticker || !/^[A-Z0-9][A-Z0-9.\/-]{0,15}$/.test(lookup.query)) return;
  if (provider === 'bloomberg') return `${lookup.query} ${lookup.exchange ?? 'US'} Equity`;
  if (provider === 'fmp') return marketSearchTerm(lookup, 'fmp');
  if (provider === 'twelve-data') {
    const suffix = lookup.exchange && venues[lookup.exchange]?.twelve;
    return suffix ? `${lookup.query}:${suffix}` : lookup.query;
  }
}

export function marketLookupError(error: unknown) {
  const message = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
    ? error.message : '';
  const code = message.split(':')[0];
  return /^(?:fmp-(?:key-required|key-access|plan|limit|daily|unavailable|storage)|twelve-(?:key-required|key-access|plan|limit|daily|unavailable|storage)|terminal-offline|not-logged-in|not-entitled|not-supported|timeout|private-route|bad request|bad symbol|unknown provider|unknown symbol|not found|no-python|no-blpapi)$/.test(code)
    ? code : 'unavailable';
}

export async function resolveMarketLookup(lookup: MarketLookup, providers: readonly MarketLookupProvider[],
  trace: (event: MarketLookupTrace) => void, active: () => boolean) {
  const attempt = async (provider: string, query: string, stage: MarketLookupTrace['stage'],
    run: () => Promise<MarketMatch[]>) => {
    try {
      const matches = await run();
      if (!Array.isArray(matches)) throw new Error('unavailable');
      trace({ provider, query, stage, count: matches.length, error: 'none' });
      return matches;
    } catch (error) {
      trace({ provider, query, stage, count: 0, error: marketLookupError(error) });
      return [];
    }
  };
  for (const provider of providers) {
    if (!active()) return;
    const query = provider.id === 'fmp' || provider.id === 'bloomberg' ? marketSearchTerm(lookup, provider.id) : lookup.query;
    const rows = await attempt(provider.id, query, 'search', () => provider.search(lookup));
    const matches = rankedMarketMatches(lookup, rows);
    if (matches.length && active()) return { provider: provider.id, matches };
  }
  for (const provider of providers) {
    if (!active()) return;
    const symbol = directMarketSymbol(lookup, provider.id);
    const verify = provider.verify;
    if (!symbol || !verify) continue;
    const matches = await attempt(provider.id, symbol, 'direct', async () => {
      const match = await verify(symbol);
      return match ? [match] : [];
    });
    if (matches.length && active()) return { provider: provider.id, matches };
  }
}
