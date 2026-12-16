export type SpokenMarketProvider = 'bloomberg' | 'twelve-data' | 'fmp';
export type MarketLookup = { query: string; ticker: boolean; exchange?: string; source?: SpokenMarketProvider; view: 'chart' | 'page' };
// type / group / company / primary / composite come from Bloomberg's description of a search row
// (bridge/markets-bloomberg.py LOOKUP_FIELDS: SECURITY_TYP, SECURITY_TYP2, ID_BB_COMPANY, the primary security's
// ticker and composite exchange, COMPOSITE_EXCH_CODE). `inferred` marks a listing kept only because the provider ranked
// it high although its name does not contain the spoken words (Facebook -> Meta Platforms): it is never opened unasked.
export type MarketMatch = { symbol: string; name: string; exchange?: string; depositary?: boolean; type?: string; group?: string;
  company?: string; primary?: string; composite?: string; inferred?: boolean };
export type MarketLookupTrace = { provider: string; query: string; count: number; error: string; stage: 'search' | 'direct' };
export type MarketLookupResult = {
  provider: string;
  matches: MarketMatch[];
  lookup: MarketLookup;
  fallbackFrom?: string;
  phonetic?: boolean;
  preferences?: MarketPreferences;
  // Every collapsed listing of the accepted search, best first (at most STOCK_CANDIDATE_LIMIT). The understanding
  // call chooses among these; `matches` is the close-score shortlist the glasses picker shows.
  candidates?: MarketMatch[];
};
export type MarketPreferences = { watchlist?: readonly string[]; recent?: readonly string[] };
export const STOCK_CHOICE_LIMIT = 12;
// TypeSafe's Choice takes up to 255 options and its docs advise the full list over a shortlist. 30 collapsed issuers
// is more than one Bloomberg search of 50 rows yields, and keeps the local Ollama prompt inside its 2048-token context.
export const STOCK_CANDIDATE_LIMIT = 30;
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
  NA: { fmp: '.AS', twelve: 'XAMS', names: /^(NA|AMS|XAMS|EURONEXT AMSTERDAM|NETHERLANDS)$/i },
  SW: { fmp: '.SW', twelve: 'SIX', names: /^(SW|SIX|XSWX|SWITZERLAND|SIX SWISS EXCHANGE)$/i },
  CT: { fmp: '.TO', twelve: 'TSX', names: /^(CT|TSX|XTSE|TORONTO)$/i },
  SP: { fmp: '.SI', twelve: 'SGX', names: /^(SP|SGX|XSES|SINGAPORE)$/i },
  CH: { fmp: '.SS', twelve: 'SSE', names: /^(CH|SSE|XSHG|SHANGHAI)$/i },
  KS: { fmp: '.KS', twelve: 'KRX', names: /^(KS|KRX|XKRX|SOUTH KOREA)$/i },
  TT: { fmp: '.TW', twelve: 'TWSE', names: /^(TT|TWSE|XTAI|TAIWAN)$/i },
};
const exchangeCode = (raw: string) => ({ UK: 'LN', CA: 'CN' })[raw] ?? raw;
const normalize = (text: string) => text.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');
const tickerKey = (text: string) => /^\d+$/.test(text) ? String(Number(text)) : normalize(text);
export const spokenMarketSources = { bloomberg: 'Bloomberg', 'twelve-data': 'Twelve Data', fmp: 'FMP' } as const;
const sourcePhrase = /(?:[, ]+)(?:on|from) (bloomberg|twelve data|12 data|f[ .-]*m[ .-]*p)$/i;
const exchangeNames: Record<string, string> = {
  'UNITED STATES': 'US', 'U S A': 'US', USA: 'US', NASDAQ: 'US', NYSE: 'US', 'HONG KONG': 'HK', HKEX: 'HK',
  'UNITED KINGDOM': 'LN', LONDON: 'LN', LSE: 'LN', TSX: 'CN', SIX: 'SW',
  JAPAN: 'JP', CANADA: 'CN', GERMANY: 'GR', FRANCE: 'FP', NETHERLANDS: 'NA', SWITZERLAND: 'SW', AUSTRALIA: 'AU',
  // Cities and "Swiss" (2026-12-15: "Google Swiss" should open the Swiss line). Other nationality adjectives stay out:
  // they end real company names ("Royal Dutch"), and the last word of a query is read as its market.
  SWISS: 'SW', 'SWISS EXCHANGE': 'SW', ZURICH: 'SW', TOKYO: 'JP', FRANKFURT: 'GR', XETRA: 'GR', PARIS: 'FP',
  AMSTERDAM: 'NA', TORONTO: 'CN', SINGAPORE: 'SP', SHANGHAI: 'CH', KOREA: 'KS', TAIWAN: 'TT', SYDNEY: 'AU',
};
// The market codes the understanding call may answer (voice-intent.ts STOCK_MARKETS), each with a spoken description.
export const stockMarketNames: Record<string, string> = {
  US: 'United States (NYSE, Nasdaq)', HK: 'Hong Kong', LN: 'London, United Kingdom', JP: 'Tokyo, Japan',
  CN: 'Canada (Toronto)', AU: 'Australia', GR: 'Germany (Xetra, Frankfurt)', FP: 'Paris, France', NA: 'Amsterdam, Netherlands',
  SW: 'Switzerland (SIX Swiss Exchange)', SP: 'Singapore', CH: 'Shanghai, China', KS: 'South Korea', TT: 'Taiwan',
};
// A query made only of command words is a cut-off sentence ("Open the stock chart for ..."), not a company: Bloomberg
// answered [chart for] with a private company and it opened unasked (2026-12-15). Single words that are real tickers
// (ON, OPEN, ME, A) stay searchable; only the words below count when spoken alone.
const COMMAND_WORDS = new Set('a an the me my for of on in stock stocks share shares chart charts page pages open show quote price ticker symbol company up please'.split(' '));
const COMMAND_ALONE = new Set('the for of stock stocks chart charts page pages quote price ticker symbol company'.split(' '));

export function commandWordsOnly(query: string) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return words.length > 0 && words.every(word => COMMAND_WORDS.has(word)) && (words.length > 1 || COMMAND_ALONE.has(words[0]));
}
const nato = 'alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima mike november oscar papa quebec romeo sierra tango uniform victor whiskey xray yankee zulu'.split(' ');

export function spokenMarketExchange(text: string) {
  const clean = text.trim().toUpperCase().replace(/[.!?]+$/, '').replace(/^(?:IN|ON) /, '').replace(/ MARKET$/, '');
  const code = exchangeNames[clean] ?? exchangeCode(clean.replace(/[ .-]/g, ''));
  return Object.hasOwn(venues, code) ? code : undefined;
}

function spelledTicker(text: string) {
  const letters = text.trim().toLowerCase().split(/[ .-]+/);
  if (letters.length < 2 || letters.length > 8) return;
  if (letters.every(letter => /^[a-z0-9]$/.test(letter))) return letters.join('');
  if (letters.every(letter => nato.includes(letter))) return letters.map(letter => letter[0]).join('');
}

export function parseMarketLookup(input: string, guided = false): MarketLookup | undefined {
  let text = input.normalize('NFKC').trim().replace(/^(?:hey jarvis[, ]+|please +)+/i, '')
    .replace(/\s+/g, ' ').replace(/[.!?]+$/, '').replace(/(?:,? please| for me)+$/i, '').trim();
  const sourceWords = sourcePhrase.exec(text);
  const source = sourceWords && (/^bloomberg$/i.test(sourceWords[1]) ? 'bloomberg' : /^f/i.test(sourceWords[1]) ? 'fmp' : 'twelve-data');
  if (sourceWords) text = text.slice(0, sourceWords.index);
  if (/^(?:find|look up|search for) (?:a |the )?stock$/i.test(text)) return { query: '', ticker: false, view: 'page', ...(source && { source }) };
  const action = /^(?:(?:open|show|bring|pull)(?: up)?(?: me)?(?: up)? |take me to |let me see )(?:the |a )?/i;
  const body = text.replace(action, '');
  const requested = /^(stock charts?|stock pages?|charts?)(?: for| of| on) (.+)$/i.exec(body);
  const find = /^(?:find|look up|search for) (?:the )?stock (?:for )?(.+)$/i.exec(text);
  const stock = body !== text ? /^stock (?:for )?(.+)$/i.exec(body) : null;
  const tail = /^(.+?) (?:stock )?chart$/i.exec(body);
  const equity = /^([a-z0-9./ -]+) equity$/i.exec(text);
  const bare = /^[a-z\d./-]+ (?:[a-z][ .-]+)?[a-z]{1,2}$/i.test(text) && spokenMarketExchange(text.slice(text.indexOf(' ') + 1))
    || spelledTicker(text) || /^google$/i.test(text)
    || /^[a-z0-9]{6,8}$/i.test(text) && gluedMarketLookup({ query: text, ticker: true, view: 'page' });
  let query = (requested?.[2] ?? stock?.[1] ?? tail?.[1] ?? find?.[1] ?? (equity || bare || guided ? text : undefined))
    ?.replace(/^(?:the )?(?:(?:ticker|symbol|company)(?: symbol)? )/i, '').trim();
  // A stock command whose name was cut off: ask "Which company?" (runSpokenStock) instead of searching the words.
  if (query && (requested || stock || find || tail) && commandWordsOnly(query)) {
    return { query: '', ticker: false, ...(source && { source }), view: tail || /charts?$/i.test(requested?.[1] ?? '') || /\bcharts?\b/i.test(body) ? 'chart' : 'page' };
  }
  if (!query ||!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .'’/&-]{0,78}$/u.test(query)) return;
  query = query.replace(/\s+/g, ' ');
  const yellow = / equity$/i.test(query);
  query = query.replace(/ equity$/i, '');
  let exchange: string | undefined;
  // Prefer a full market name or two spoken letters before trying a single word.
  const parts = query.split(' ');
  for (const count of [3, 2, 1]) {
    if (parts.length <= count) continue;
    const suffix = parts.slice(-count).join(' ');
    if (count > 1 && !/^(?:[a-z][ .-]+){1,2}[a-z]$/i.test(suffix) && !Object.hasOwn(exchangeNames, suffix.toUpperCase())) continue;
    exchange = spokenMarketExchange(suffix);
    if (exchange) {
      query = parts.slice(0, -count).join(' ').replace(/ (?:in|on)$/i, '');
      break;
    }
  }
  const spelled = spelledTicker(query);
  if (spelled) query = spelled;
  // Speech recognition often lowercases short tickers. Longer single words
  // keep name search unless the user actually dictated ticker form.
  const named = !!(requested || stock || find || guided) && /^\p{Lu}\p{Ll}+$/u.test(query);
  const ticker = !!spelled || yellow || !named && /^[a-z0-9]{1,5}$/i.test(query)
    || /^[a-z\d]+[.-][a-z\d]{1,3}$/i.test(query);
  if (!requested && !stock && !equity && !find && !guided && !bare && !ticker && !exchange
    && normalize(query) !== 'google' && !gluedMarketLookup({ query, ticker, view: 'chart' })) return;
  if (!requested && !stock && !equity && !find && !guided && !/^[a-z0-9.\- ]{1,60}$/i.test(query)) return;
  return { query: ticker ? query.toUpperCase() : query, ticker, exchange,
    ...(source && { source }), view: tail || /charts?$/i.test(requested?.[1] ?? '') ? 'chart' : 'page' };
}

function gluedMarketLookup(lookup: MarketLookup): MarketLookup | undefined {
  if (lookup.exchange) return;
  const parts = /^([a-z0-9]{1,16})([a-z]{2})$/i.exec(lookup.query);
  if (!parts) return;
  const [, root, suffix] = parts;
  const exchange = spokenMarketExchange(suffix);
  if (!exchange || root.length < 2 && !/^\d$/.test(root)) return;
  const ticker = /^[a-z0-9]{1,6}$/i.test(root);
  return { ...lookup, query: ticker ? root.toUpperCase() : root, ticker, exchange };
}

export function marketLookupText(lookup: MarketLookup) {
  return [lookup.query, lookup.exchange].filter(Boolean).join(' ');
}

export function marketSearchTerm(lookup: MarketLookup, provider: 'fmp' | 'twelve' | 'bloomberg') {
  const venue = lookup.exchange ? venues[lookup.exchange] : undefined;
  if (provider === 'fmp' && lookup.ticker && venue?.fmp && !lookup.query.includes('.')) {
    const ticker = lookup.exchange === 'HK' && /^\d+$/.test(lookup.query) ? lookup.query.padStart(4, '0') : lookup.query;
    return ticker + venue.fmp;
  }
  if (provider === 'bloomberg' && lookup.ticker && lookup.exchange) {
    const ticker = lookup.exchange === 'HK' && /^\d+$/.test(lookup.query) ? String(Number(lookup.query)) : lookup.query;
    return `${ticker} ${lookup.exchange}`;
  }
  // Bloomberg's instrument search reads a trailing exchange code: [Alphabet SW] answers GOOGL SW first, while
  // [Alphabet] has no Swiss line in its first 50 rows (live Terminal, 2026-12-15).
  if (provider === 'bloomberg' && lookup.exchange) return `${lookup.query} ${lookup.exchange}`;
  return lookup.query;
}

export function twelveLookupSymbol(symbol: string, exchange: string, mic: string, country: string) {
  if (venues.US.names.test(exchange) || venues.US.names.test(mic) || venues.US.names.test(country)) return symbol;
  const venue = Object.values(venues).find(v => v.names.test(exchange) || v.names.test(mic));
  return venue?.twelve ? `${symbol}:${venue.twelve}` : /^[A-Z0-9]{2,8}$/.test(mic) ? `${symbol}:${mic}` : symbol;
}

export function marketTicker(symbol: string) {
  const base = symbol.split(/[ :]/)[0];
  const suffix = /\.[A-Z]+$/i.exec(base)?.[0]?.toUpperCase();
  const foreign = suffix && Object.values(venues).some(venue => venue.fmp === suffix);
  return foreign ? base.slice(0, -suffix.length) : base;
}

export function marketMatchExchange(match: MarketMatch) {
  const listed = / (\w{2}) Equity$/i.exec(match.symbol)?.[1]?.toUpperCase();
  if (listed) return /^U[NWQAPV]$/.test(listed) ? 'US' : listed;
  const qualifier = match.symbol.split(':')[1] ?? /\.[A-Z]+$/i.exec(match.symbol)?.[0];
  const exchange = qualifier ?? match.exchange ?? '';
  return Object.keys(venues).find(code => venues[code].names.test(exchange) ||
    venues[code].twelve === exchange && exchange !== '' || venues[code].fmp === exchange && exchange !== '');
}

function sameMarket(actual: string | undefined, wanted: string) {
  return actual === wanted || (wanted === 'CT' || wanted === 'CN') && (actual === 'CT' || actual === 'CN');
}
export const sameStockMarket = sameMarket;

// The user's home market for an unqualified spoken name: the market most of the watchlist trades in, else US.
// A plain FMP / Twelve Data ticker (AAPL) has no qualifier and counts as US.
export function defaultStockMarket(preferences: MarketPreferences = {}) {
  const counts = new Map<string, number>();
  for (const symbol of preferences.watchlist ?? []) {
    if (typeof symbol !== 'string') continue;
    const market = marketMatchExchange({ symbol, name: '' })
      ?? (/^[A-Z0-9.-]{1,12}$/.test(symbol) && !/\.[A-Z]+$/.test(symbol) ? 'US' : undefined);
    if (market) counts.set(market, (counts.get(market) ?? 0) + 1);
  }
  let best = 'US', most = 0;
  for (const [market, count] of counts) {
    if (count > most || count === most && market === 'US') { best = market; most = count; }
  }
  return best;
}

// Bloomberg's SECURITY_TYP / SECURITY_TYP2 words for lines that are not the company's shares: ETPs and leveraged
// notes ("Leverage Shares 3x Facebook ETP", group "Mutual Fund"), warrants ("Equity WRT"), options, preferreds,
// rights, private companies ("Private Comp"). Kept when the user asked for such a product.
const NON_EQUITY = /\b(?:ETP|ETF|ETN|Fund|Option|WRT|Warrant|Right|Pref|Preferred|Private|Note|Cert|Index|Future|Bond)\b/i;
const PRODUCT_WORDS = /\b(?:etfs?|etps?|etns?|funds?|warrants?|preferreds?|prefs?|options?|leveraged|inverse|[23] ?x)\b/i;

function equityLine(match: MarketMatch) {
  // An undescribed row (FMP, Twelve Data, an older bridge, a failed BDP) is ranked by name as before.
  if (!match.company) return true;
  if (!match.type && !match.group) return false;
  return !NON_EQUITY.test(`${match.type ?? ''} ${match.group ?? ''}`);
}

type Ranked = { match: MarketMatch; rank: number };

// Bloomberg rows carry the company id and the primary listing. One row per company survives: the share line of
// the company's best-ranked row (or the line the user spoke as a ticker), on its primary listing, or on its
// composite in the default market when that line trades there. With a spoken market, the company's composite in that
// market. Undescribed rows pass through unchanged.
function collapseListings(lookup: MarketLookup, rows: readonly MarketMatch[], home: string): Ranked[] {
  const wantedTicker = tickerKey(lookup.query);
  const composite = (match: MarketMatch) => match.company && match.composite
    ? `${match.symbol.split(' ')[0]} ${match.composite} Equity` : match.symbol;
  const line = (match: MarketMatch) => match.primary ?? composite(match);
  const companies = new Map<string, Ranked[]>();
  const out: Ranked[] = [];
  rows.forEach((match, rank) => {
    if (!match.company) out.push({ match, rank });
    else {
      const group = companies.get(match.company) ?? [];
      group.push({ match, rank });
      companies.set(match.company, group);
    }
  });
  for (const group of companies.values()) {
    const spoken = lookup.ticker ? group.find(({ match }) => tickerKey(match.symbol.split(' ')[0]) === wantedTicker
      || tickerKey(marketTicker(line(match))) === wantedTicker) : undefined;
    const lead = spoken ?? group[0];
    const share = line(lead.match);
    let symbol: string;
    if (lookup.exchange) {
      const local = group.filter(({ match }) => sameMarket(marketMatchExchange({ ...match, symbol: composite(match) }), lookup.exchange!));
      const pick = local.find(({ match }) => line(match) === share) ?? local[0];
      if (!pick) continue;
      symbol = composite(pick.match);
    } else {
      const primaryMarket = marketMatchExchange({ symbol: share, name: '' });
      const homeLine = primaryMarket === home ? undefined
        : group.find(({ match }) => line(match) === share && match.composite === home);
      symbol = homeLine ? composite(homeLine.match) : share;
    }
    const named = group.find(({ match }) => match.symbol === symbol)
      ?? group.find(({ match }) => composite(match) === symbol) ?? lead;
    const { inferred: _drop, ...base } = named.match;
    out.push({ match: { ...base, symbol, name: named.match.name, composite: marketMatchExchange({ symbol, name: '' }) ?? base.composite,
      ...(/Depositary/i.test(base.group ?? '') && { depositary: true }) }, rank: group[0].rank });
  }
  return out.sort((a, b) => a.rank - b.rank);
}

// Every plausible listing, best first. rankedMarketMatches keeps the close scores of this list.
export function scoredMarketMatches(lookup: MarketLookup, matches: readonly MarketMatch[], preferences: MarketPreferences = {}) {
  const wanted = normalize(lookup.query), wantedTicker = tickerKey(lookup.query);
  if (!wanted) return [];
  const home = defaultStockMarket(preferences);
  const products = PRODUCT_WORDS.test(lookup.query);
  const valid = matches.filter(match => typeof match?.symbol === 'string' && typeof match.name === 'string'
    && (products || equityLine(match)));
  const unique = new Map<string, { match: MarketMatch; score: number }>();
  for (const { match, rank } of collapseListings(lookup, valid, home)) {
    const market = marketMatchExchange(match);
    if (lookup.exchange && !sameMarket(market, lookup.exchange)) continue;
    const ticker = tickerKey(match.symbol.split(/[ :]/)[0]), root = tickerKey(marketTicker(match.symbol));
    const name = normalize(match.name);
    const exactTicker = ticker === wantedTicker || root === wantedTicker;
    const issuer = normalize(match.name.replace(/\s*\([^()]+\)$/, '')
      .replace(/(?:[,\s]+(?:inc\.?|corp\.?|corporation|company|holdings?|group|ltd\.?|limited|plc))+$/i, ''));
    const depositary = match.depositary || /depositary|depository|\b[AG]DR\b|unsponsored/i.test(match.name);
    // A domestic ordinary share is preferred to a receipt. Among equally plausible
    // equity listings, prioritize the home market, the watchlist, and then opening history.
    const named = lookup.ticker && exactTicker ? 105 : name === wanted || issuer === wanted ? 104
      : name.startsWith(wanted) ? 90 : exactTicker ? 87 : name.includes(wanted) ? 76 : ticker.startsWith(wanted) ? 65 : 0;
    // A described common stock the provider ranked high is kept even when its name differs from the words spoken
    // (Bloomberg's first row for "Facebook" is META US). It scores below any name match and is marked inferred.
    // When the user named a product ("Facebook 3x ETP") the inferred rows are the products, not the shares.
    const inferred = !named && !!match.company && !lookup.ticker && (products ? !equityLine(match) : equityLine(match));
    const relevance = named || (inferred ? Math.max(1, 60 - rank) : 0);
    if (!relevance) continue;
    const preferredHome = !lookup.exchange && market === home && !depositary;
    const score = relevance + (preferredHome ? 10 : 0) + (match.symbol.endsWith(` ${home} Equity`) ? 2 : 0)
      - (depositary ? 13 : 0) + (preferences.watchlist?.includes(match.symbol) ? 5 : 0)
      + (preferences.recent?.includes(match.symbol) ? 3 : 0);
    const kept = inferred ? { ...match, inferred: true } : match;
    if (score && score > (unique.get(match.symbol)?.score ?? 0)) unique.set(match.symbol, { match: kept, score });
  }
  const ranked = [...unique.values()].sort((a, b) => b.score - a.score);
  // Bloomberg can return the same US stock on the composite and several US
  // venues. Preserve distinct issuers and foreign listings.
  const listingKey = (match: MarketMatch) => match.symbol.split(' ')[0] + ':' + normalize(match.name.replace(/\s*\([^()]+\)$/, ''));
  const us = new Set(ranked.filter(({ match }) => / US Equity$/.test(match.symbol)).map(({ match }) => listingKey(match)));
  return ranked.filter(({ match }) => !(/ U[NWQAPV] Equity$/.test(match.symbol) && us.has(listingKey(match))))
    .slice(0, STOCK_CANDIDATE_LIMIT);
}

export function rankedMarketMatches(lookup: MarketLookup, matches: readonly MarketMatch[], preferences: MarketPreferences = {}) {
  const ranked = scoredMarketMatches(lookup, matches, preferences);
  return ranked.filter(({ score }) => score >= (ranked[0]?.score ?? 0) - 9)
    .slice(0, STOCK_CHOICE_LIMIT).map(({ match }) => match);
}

function directMarketSymbol(lookup: MarketLookup, provider: string) {
  if (!lookup.ticker || !/^[A-Z0-9][A-Z0-9.\/-]{0,15}$/.test(lookup.query)) return;
  if (provider === 'bloomberg') return marketSearchTerm({ ...lookup, exchange: lookup.exchange ?? 'US' }, 'bloomberg') + ' Equity';
  if (provider === 'fmp' || provider === 'twelve-fmp') return marketSearchTerm(lookup, 'fmp');
  if (provider === 'twelve-data') {
    const suffix = lookup.exchange && venues[lookup.exchange]?.twelve;
    const ticker = lookup.exchange === 'HK' && /^\d+$/.test(lookup.query) ? lookup.query.padStart(4, '0') : lookup.query;
    return suffix ? `${ticker}:${suffix}` : ticker;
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
  trace: (event: MarketLookupTrace) => void, active: () => boolean,
  options: {
    preferences?: (provider: string) => MarketPreferences;
    phonetic?: (lookup: MarketLookup, hasLiteral: boolean) => Promise<MarketLookup[]> | MarketLookup[];
  } = {}): Promise<MarketLookupResult | undefined> {
  const attempted = new Map<string, Promise<MarketMatch[]>>();
  const attempt = (provider: string, query: string, stage: MarketLookupTrace['stage'],
    run: () => Promise<MarketMatch[]>, kind?: boolean) => {
    const key = JSON.stringify([provider, query, stage, kind]);
    let pending = attempted.get(key);
    if (!pending) {
      pending = (async () => {
        try {
          const matches = await run();
          if (!Array.isArray(matches)) throw new Error('unavailable');
          trace({ provider, query, stage, count: matches.length, error: 'none' });
          return matches;
        } catch (error) {
          trace({ provider, query, stage, count: 0, error: marketLookupError(error) });
          return [];
        }
      })();
      attempted.set(key, pending);
    }
    return pending;
  };
  const verify = (provider: MarketLookupProvider, symbol: string | undefined) =>
    !symbol || !provider.verify || !active() ? Promise.resolve([]) : attempt(provider.id, symbol, 'direct', async () => {
      const match = await provider.verify!(symbol);
      return match && match.symbol === symbol ? [match] : [];
    });
  const search = (provider: MarketLookupProvider, request: MarketLookup) => {
    const query = provider.id === 'fmp' || provider.id === 'bloomberg' ? marketSearchTerm(request, provider.id) : request.query;
    return active() ? attempt(provider.id, query, 'search', () => provider.search(request), request.ticker) : Promise.resolve([]);
  };
  const primary = providers[0];
  if (!primary || !active() || !lookup.query) return;
  const originals = normalize(lookup.query) === 'google'
    ? [{ ...lookup, query: 'Alphabet', ticker: false }, lookup] : [lookup];
  const split = gluedMarketLookup(lookup);
  const requests = split ? [split, ...originals] : originals;
  // Exhaust the preferred source first, including a quote for a specific ticker
  // when its directory has no exact answer. A repair requires an exact ticker
  // or a company-name hit in the inferred market before we accept it.
  // The full collapsed list behind each accepted search, for the understanding call (MarketLookupResult.candidates).
  const pools = new Map<MarketLookup, MarketMatch[]>();
  for (const provider of providers) {
    if (!active()) return;
    const find = async (request: MarketLookup, strict: boolean) => {
      const rows = await search(provider, request);
      const exact = rows.filter(row => typeof row?.symbol === 'string' && (tickerKey(marketTicker(row.symbol)) === tickerKey(request.query)
        || tickerKey(row.symbol.split(/[ :]/)[0]) === tickerKey(request.query)));
      const preferences = options.preferences?.(provider.id);
      const pool = request.ticker && (strict || exact.length) ? exact : rows;
      const matches = rankedMarketMatches(request, pool, preferences);
      if (matches.length && (!request.ticker || exact.length)) {
        pools.set(request, scoredMarketMatches(request, pool, preferences).map(({ match }) => match));
        return matches;
      }
      const direct = await verify(provider, directMarketSymbol(request, provider.id));
      return direct.length ? direct.map(match => ({ ...match, exchange: marketMatchExchange(match) ?? request.exchange ?? 'US' }))
        : strict ? [] : matches;
    };
    let result: MarketLookupResult | undefined;
    for (const request of requests) {
      const matches = await find(request, request === split);
      if (!active()) return;
      if (matches.length) {
        result = { provider: provider.id, matches, lookup: request };
        break;
      }
    }
    const shortTicker = !!(result && lookup.ticker && /^[A-Z]{3}$/.test(lookup.query) && !lookup.exchange && result.lookup === lookup);
    if (!result || shortTicker) {
      const corrections = await options.phonetic?.(lookup, shortTicker) ?? [];
      const candidates = new Map<string, MarketMatch>();
      for (const correction of corrections) {
        for (const match of await find(correction, true)) candidates.set(match.symbol, match);
        if (!active()) return;
      }
      if (candidates.size) {
        for (const match of result?.matches ?? []) candidates.set(match.symbol, match);
        result = { provider: provider.id, matches: [...candidates.values()].slice(0, STOCK_CHOICE_LIMIT),
          lookup: corrections.length === 1 ? corrections[0] : lookup, phonetic: true };
      }
    }
    if (!result) continue;
    if (provider === primary) {
      const candidates = result.phonetic ? undefined : pools.get(result.lookup);
      return { ...result, preferences: options.preferences?.(provider.id), ...(candidates && { candidates }) };
    }
    const translated = new Map<string, MarketMatch>();
    for (const match of result.matches) {
      const exchange = result.lookup.exchange ?? marketMatchExchange(match);
      if (!exchange) continue;
      const request = { ...result.lookup, query: marketTicker(match.symbol).toUpperCase(), ticker: true, exchange };
      const symbol = directMarketSymbol(request, primary.id);
      const direct = await verify(primary, symbol);
      const found = direct.length ? direct : rankedMarketMatches(request, (await search(primary, request))
        .filter(row => tickerKey(marketTicker(row.symbol)) === tickerKey(request.query)));
      if (!active()) return;
      for (const item of found) translated.set(item.symbol, item);
    }
    return translated.size ? { ...result, provider: primary.id, matches: [...translated.values()].slice(0, STOCK_CHOICE_LIMIT),
      preferences: options.preferences?.(primary.id) }
      : { ...result, fallbackFrom: primary.id };
  }
}
