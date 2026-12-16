import { bloombergClass, listedClass, symbolClass, type AssetClass, type ClassFacts } from './markets-asset-class';

export type SpokenMarketProvider = 'bloomberg' | 'twelve-data' | 'fmp';
// `guessed`: the ticker reading came only from the word's shortness ("gold", "ether": speech recognition lowercases
// tickers, so a short lowercase word may be one). Such a lookup also ranks instruments whose names match.
export type MarketLookup = { query: string; ticker: boolean; exchange?: string; source?: SpokenMarketProvider; view: 'chart' | 'page';
  guessed?: boolean };
// type / group / company / primary / composite / currency / base come from Bloomberg's description of a search row
// (bridge/markets-bloomberg.py LOOKUP_FIELDS: SECURITY_TYP, SECURITY_TYP2, ID_BB_COMPANY, the primary security's
// ticker and composite exchange, COMPOSITE_EXCH_CODE, CRNCY, BASE_CRNCY). `inferred` marks a listing kept only because
// the provider ranked it high although its name does not contain the spoken words (Facebook -> Meta Platforms): it is
// never opened unasked. assetClass / derivative / pairBase / pairQuote: the normalised class (markets-asset-class.ts),
// set by the Twelve Data and FMP adapters from their own metadata and by the ranking for Bloomberg rows.
export type MarketMatch = { symbol: string; name: string; exchange?: string; depositary?: boolean; type?: string; group?: string;
  company?: string; primary?: string; composite?: string; inferred?: boolean; currency?: string; base?: string;
  assetClass?: AssetClass; derivative?: boolean; pairBase?: string; pairQuote?: string };

// A row's class facts: what its provider adapter set, else Bloomberg's description, else the symbol's form.
export function matchFacts(match: MarketMatch): ClassFacts {
  if (match.assetClass) return { assetClass: match.assetClass, ...(match.derivative && { derivative: true }),
    ...(match.pairBase && { base: match.pairBase }), ...(match.pairQuote && { quote: match.pairQuote }) };
  return bloombergClass(match) ?? { assetClass: symbolClass(match.symbol) };
}

// The row with its class facts written on it (what the glasses, the watchlist and the Understanding labels read).
export function classifiedMatch(match: MarketMatch): MarketMatch {
  const facts = matchFacts(match);
  return { ...match, assetClass: facts.assetClass, ...(facts.derivative && { derivative: true }),
    ...(facts.base && { pairBase: facts.base }), ...(facts.quote && { pairQuote: facts.quote }) };
}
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
// A spoken source at the end of a lookup: "on Bloomberg", "from Twelve Data", "with FMP", "using the Bloomberg
// terminal" (2026-12-16: "with", "using", "via", "in", "through" and Whisper's spellings of Bloomberg were read as
// part of the company name). The source is a provider choice, never a search word.
const sourcePhrase = /(?:[, ]+)(?:on|from|with|using|via|in|through) (?:the )?(bloomberg|blumberg|bloomburg|blumburg|bloom berg|twelve ?data|12 ?data|f[ .-]*m[ .-]*p|financial modell?ing prep)(?: terminal| api| data)?$/i;
// A preposition left at the end when the source itself was cut off ("Stock chart for Google on...").
const danglingSource = /^(.*\S)[, ]+(?:on|from|with|using|via|in|through)$/i;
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

// The app's own screens and lists, which "open X" means before any instrument (voice-commands.ts and wake-word.ts
// own those commands; a misheard one must not become a market lookup).
const APP_WORDS = /\b(?:a\.? ?i\.?|ai|chats?|coding|code|e-?mails?|mail|inbox|messag\w*|reader|news|markets?|menu|settings?|watchlists?|home|history|help|commands?|screens?|modules?|lists?|workspaces?|sessions?|pages?|options?|targets?|numbers?)\b/i;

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

// "How is gold doing", "how's Tesla trading", "what's bitcoin trading at", "how much is ether (worth)": a question about
// one named instrument, as a 'price' request. One to three words, never a pronoun, an app screen or "the market".
const ASKED = /^(?:how(?: is|'s|’s| are) (.+?) (?:doing|trading|performing|looking)|what(?: is|'s|’s) (.+?) (?:trading at|worth|doing)|how much is (?:an? |one )?(.+?)(?: worth| trading at| going for)?)(?: today| now| right now)?$/i;
const NOT_INSTRUMENTS = /\b(?:i|you|we|they|it|this|that|things?|everything|everyone|the market|markets?|stocks|my|your|our|weather|time|day|today|it all|life)\b/i;
function askedMarket(text: string): RegExpExecArray | null {
  const asked = ASKED.exec(text);
  const name = asked && (asked[1] ?? asked[2] ?? asked[3]).replace(/^the /i, '');
  if (!asked || !name || name.split(' ').length > 3 || NOT_INSTRUMENTS.test(name) || APP_WORDS.test(name)) return null;
  // Shaped as `requested`: [1] the kind (price), [2] the name.
  return Object.assign([asked[0], 'price', name], { index: 0, input: text, groups: undefined }) as unknown as RegExpExecArray;
}

// The lookup for a sentence that Understanding classed as a Markets question (voice-intent.ts MARKETS_LOOKUP): the
// grammar first, else the words left after question and command words. An empty query asks "Which company?".
const QUESTION_WORDS = new Set(("what what's whats is are was the a an how how's hows much many doing trading performing "
  + "looking worth at today now right current latest live please tell me show give get see can could would you i "
  + "like want to of for on in about and its it's price prices quote quotes chart charts stock stocks share shares "
  + "page pages ticker symbol value level market markets").split(' '));
export function marketLookupFromSentence(text: string): MarketLookup {
  const parsed = parseMarketLookup(text);
  if (parsed) return parsed;
  const clean = text.normalize('NFKC').replace(/[’]/g, "'").replace(/[^\p{L}\p{N}' .&-]+/gu, ' ').replace(/[.]+(?=\s|$)/g, ' ');
  const words = clean.split(/\s+/).filter(word => word && !QUESTION_WORDS.has(word.toLowerCase()));
  const view = /\bcharts?\b/i.test(text) ? 'chart' : 'page';
  return parseMarketLookup(words.slice(0, 4).join(' '), true) ?? { query: '', ticker: false, view };
}

export function parseMarketLookup(input: string, guided = false): MarketLookup | undefined {
  let text = input.normalize('NFKC').trim().replace(/^(?:hey jarvis[, ]+|please +)+/i, '')
    .replace(/\s+/g, ' ').replace(/[.!?]+$/, '').replace(/(?:,? please| for me)+$/i, '').trim();
  const sourceWords = sourcePhrase.exec(text);
  const source = sourceWords && (/^bl/i.test(sourceWords[1]) ? 'bloomberg' : /^f/i.test(sourceWords[1]) ? 'fmp' : 'twelve-data');
  if (sourceWords) text = text.slice(0, sourceWords.index);
  // "for ON" and "of IN" stay tickers: only a preposition after a name is dropped.
  const dangling = danglingSource.exec(text);
  if (dangling && !/(?:^| )(?:for|of|on|in)$/i.test(dangling[1])) text = dangling[1];
  if (/^(?:find|look up|search for) (?:a |the )?stock$/i.test(text)) return { query: '', ticker: false, view: 'page', ...(source && { source }) };
  // Lead-ins before the request itself (2026-12-16: "I want the stock chart for Google" and "Can I see the stock chart
  // for Google?" matched nothing and went to Understanding).
  // Questions too (2026-12-16: "what is the price of Bitcoin" matched nothing, went to Understanding, and AI Chat
  // started a Claude session): "what is / what's / tell me / show me (the) price of X".
  const action = /^(?:(?:can|could) (?:i|you) (?:please )?(?:see |get |have |show me |open |pull up |bring up |tell me )|i(?:'d| would) like(?: to see)? |i want(?: to see)? |give me |get me |tell me |what(?: is|'s|’s) |(?:open|show|bring|pull)(?: up)?(?: me)?(?: up)? |take me to |let me see )(?:the |a )?/i;
  const body = text.replace(action, '');
  // "price of bitcoin", "quote for EURUSD", "chart for gold": every asset class, not only stocks (2026-12-16).
  const requested = /^(?:current |latest |live |today'?s |today’s )?(stock charts?|stock pages?|charts?|prices?|quotes?)(?: for| of| on) (.+?)(?: today| now| right now)?$/i.exec(body)
    ?? askedMarket(text);
  // "open ether", "open gold": the verb open and one or two words that are not a glasses command (those matched
  // before this parser runs, wake-word.ts matchWakeCommand), not the app's own screens and not command words alone.
  // Other verbs ("show", "bring up", "pull up") stay with the screens: "Bring up the watchlist", "Pull up the
  // investments screen". Possessives and pointers ("open my mail", "open the second option") name something else.
  const opened = /^open /i.test(text) && body !== text && !/^(?:stock|chart|page|price|quote)s?\b/i.test(body)
    && !/\b(?:my|your|our|his|her|their|this|that|these|those|it|next|previous|last|first|second|third)\b/i.test(body)
    && !APP_WORDS.test(body)
    && /^[\p{L}\p{N}][\p{L}\p{N}.&'’-]*(?: [\p{L}\p{N}][\p{L}\p{N}.&'’-]*)?$/u.test(body) && !commandWordsOnly(body);
  const find = /^(?:find|look up|search for) (?:the )?stock (?:for )?(.+)$/i.exec(text);
  const stock = body !== text ? /^stock (?:for )?(.+)$/i.exec(body) : null;
  const tail = /^(.+?) (?:stock )?chart$/i.exec(body);
  const equity = /^([a-z0-9./ -]+) equity$/i.exec(text);
  const bare = /^[a-z\d./-]+ (?:[a-z][ .-]+)?[a-z]{1,2}$/i.test(text) && spokenMarketExchange(text.slice(text.indexOf(' ') + 1))
    || spelledTicker(text) || /^google$/i.test(text)
    || /^[a-z0-9]{6,8}$/i.test(text) && gluedMarketLookup({ query: text, ticker: true, view: 'page' });
  let query = (requested?.[2] ?? stock?.[1] ?? tail?.[1] ?? find?.[1] ?? (opened ? body : undefined) ?? (equity || bare || guided ? text : undefined))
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
  const named = !!(requested || stock || find || guided || opened) && /^\p{Lu}\p{Ll}+$/u.test(query);
  const shapedTicker = !!spelled || yellow || /^[a-z\d]+[.-][a-z\d]{1,3}$/i.test(query);
  const ticker = shapedTicker || !named && /^[a-z0-9]{1,5}$/i.test(query);
  // Only the word's length says ticker: a lowercase word of three to five letters ("gold", "ether") may be a name too.
  const guessed = ticker && !shapedTicker && /^[a-z]{3,5}$/.test(query);
  if (!requested && !stock && !equity && !find && !guided && !opened && !bare && !ticker && !exchange
    && normalize(query) !== 'google' && !gluedMarketLookup({ query, ticker, view: 'chart' })) return;
  if (!requested && !stock && !equity && !find && !guided && !opened && !/^[a-z0-9.\- ]{1,60}$/i.test(query)) return;
  return { query: ticker ? query.toUpperCase() : query, ticker, exchange, ...(guessed && { guessed: true }),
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

// Words that ask for a product rather than an issuer's shares or the instrument itself ("Facebook 3x ETP").
const PRODUCT_WORDS = /\b(?:etfs?|etps?|etns?|funds?|warrants?|preferreds?|prefs?|options?|futures?|leveraged|inverse|[23] ?x)\b/i;

// Which rows a lookup keeps, by class (docs/markets.md, "Asset classes"). Without product words: no options, warrants,
// preferreds, swaps or private companies (class other), and a described Bloomberg equity-key row only when its type is
// known. ETFs and funds stay, ranked as trackers below anything whose own name matches (scoredMarketMatches).
function keptRow(match: MarketMatch, facts: ClassFacts, products: boolean) {
  if (products) return true;
  if (facts.assetClass === 'other') return false;
  // An undescribed row (an older bridge, a failed BDP) is ranked by name as before.
  return !(match.company && !match.type && !match.group);
}

// The instrument a tracker or a derivative is about outranks it when the words match equally well: the index before
// its ETFs, spot gold before its futures.
const tracker = (facts: ClassFacts) => facts.assetClass === 'etf' || facts.assetClass === 'fund';

// Class nouns some providers end an instrument's name with ("S&P 500 INDEX", "Euro United States Dollar Spot"). The
// spoken name rarely says them, so they are ignored when comparing the whole name.
const CLASS_NOUNS = /(?:\s+(?:index|spot|cross|composite|price))+$/i;

// Every spoken word starts a word of the name, in the spoken order ("euro dollar" -> "Euro / United States Dollar
// Cross"): 2 in order and from the name's first word, 1 in order, 0 in any order, -1 not all present.
function wordOrder(spoken: string, name: string) {
  const words = spoken.toLowerCase().normalize('NFKD').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const named = name.toLowerCase().normalize('NFKD').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (words.length < 2) return -1;
  const at = words.map(word => named.findIndex(part => part.startsWith(word)));
  if (at.some(index => index < 0)) return -1;
  const ordered = at.every((index, i) => i === 0 || index > at[i - 1]);
  return ordered ? (at[0] === 0 ? 2 : 1) : 0;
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
    // Only listed securities collapse by issuer: Bloomberg gives every currency cross one shared ID_BB_COMPANY
    // (305221 for XBTUSD, EURUSD and XAUUSD alike), so a pair, an index or a future keeps its own row here.
    if (!match.company || !listedClass(matchFacts(match).assetClass)) out.push({ match, rank });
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
  // A guessed ticker ("gold") is scored as a name: an exact ticker counts, but no more than a name that starts with
  // the word, and Bloomberg's order breaks the tie (XAU Curncy before GOLD US for "gold").
  const tickerMode = lookup.ticker && !lookup.guessed;
  const valid = matches.filter(match => typeof match?.symbol === 'string' && typeof match.name === 'string'
    && keptRow(match, matchFacts(match), products));
  const unique = new Map<string, { match: MarketMatch; score: number; rank: number; capped: boolean }>();
  for (const { match: row, rank } of collapseListings(lookup, valid, home)) {
    const match = classifiedMatch(row);
    const facts = matchFacts(match);
    const listed = listedClass(facts.assetClass);
    const market = marketMatchExchange(match);
    if (lookup.exchange && !sameMarket(market, lookup.exchange)) continue;
    const ticker = tickerKey(match.symbol.split(/[ :]/)[0]), root = tickerKey(marketTicker(match.symbol));
    const name = normalize(match.name);
    const exactTicker = ticker === wantedTicker || root === wantedTicker;
    // A listed security's trailing parenthesis is its venue ("Alphabet Inc (Tradegate)"); on an index it is a variant
    // ("S&P 500 (TR)") and stays part of the name.
    const issuer = normalize((listed ? match.name.replace(/\s*\([^()]+\)$/, '') : match.name).replace(CLASS_NOUNS, '')
      .replace(/(?:[,\s]+(?:inc\.?|corp\.?|corporation|company|holdings?|group|ltd\.?|limited|plc))+$/i, ''));
    // A pair is named by its base before " / " ("Bitcoin / United States Dollar Cross" is bitcoin, priced in dollars).
    const pairBase = facts.base && /\s\/\s/.test(match.name) ? normalize(match.name.split(/\s\/\s/)[0]) : '';
    const depositary = match.depositary || /depositary|depository|\b[AG]DR\b|unsponsored/i.test(match.name);
    const order = wordOrder(lookup.query, match.name);
    // A domestic ordinary share is preferred to a receipt. Among equally plausible
    // equity listings, prioritize the home market, the watchlist, and then opening history.
    // Separate spoken words found as words in the same order from the name's start ("euro dollar" -> "Euro / United
    // States Dollar Cross") outrank the words run together inside a longer name ("... Eurodollar Rates").
    let named = tickerMode && exactTicker ? 105 : name === wanted || issuer === wanted || pairBase === wanted ? 104
      : name.startsWith(wanted) ? 90 : order === 2 ? 88 : exactTicker ? 87 : name.includes(wanted) ? 76
        : order === 1 ? 74 : order === 0 ? 60 : ticker.startsWith(wanted) ? 65 : 0;
    // A tracker (ETF, fund) whose name holds the words ranks below the instrument it tracks and below an inferred
    // issuer (Facebook -> META, not "Leverage Shares 3x Facebook ETP"), unless its ticker was spoken or a product was
    // asked for. A future or forward ranks below the spot instrument with the same name.
    const capped = !!named && !products && !exactTicker && tracker(facts);
    if (capped) named = Math.min(named, 40);
    if (named && !products && facts.derivative) named = Math.max(1, named - 20);
    // A described row the provider ranked high is kept even when its name differs from the words spoken
    // (Bloomberg's first row for "Facebook" is META US; for "US 10 year treasury" CT10 Govt). It scores below any
    // name match and is marked inferred. When the user named a product ("Facebook 3x ETP") the inferred rows are the
    // products, not the shares. Trackers and derivatives are never inferred.
    const described = !!(match.company || match.type || match.group || row.assetClass);
    const inferred = !named && !tickerMode && described && (products
      ? tracker(facts) || facts.assetClass === 'other'
      : !tracker(facts) && !facts.derivative && (!listed || !!match.company));
    const relevance = named || (inferred ? Math.max(1, 60 - rank) : 0);
    if (!relevance) continue;
    // An instrument without a venue (a pair, an index, a commodity, a bond) counts as being in the home market.
    const preferredHome = !lookup.exchange && (listed ? market === home && !depositary : true);
    const score = relevance + (preferredHome ? 10 : 0) + (!listed || match.symbol.endsWith(` ${home} Equity`) ? 2 : 0)
      - (depositary ? 13 : 0) + (preferences.watchlist?.includes(match.symbol) ? 5 : 0)
      + (preferences.recent?.includes(match.symbol) ? 3 : 0);
    const kept = inferred ? { ...match, inferred: true } : match;
    if (score && score > (unique.get(match.symbol)?.score ?? 0)) unique.set(match.symbol, { match: kept, score, rank, capped });
  }
  // Trackers found only by name are a last resort: with any other row they leave the candidate list too (an equity
  // lookup's candidates stay shares only, as before asset classes; "S&P 500" offers SPX, not its ETFs).
  const rows = [...unique.values()];
  const others = rows.some(row => !row.capped);
  const ranked = rows.filter(row => !others || !row.capped).sort((a, b) => b.score - a.score || a.rank - b.rank);
  // Bloomberg can return the same US stock on the composite and several US
  // venues. Preserve distinct issuers and foreign listings.
  const listingKey = (match: MarketMatch) => match.symbol.split(' ')[0] + ':' + normalize(match.name.replace(/\s*\([^()]+\)$/, ''));
  const us = new Set(ranked.filter(({ match }) => / US Equity$/.test(match.symbol)).map(({ match }) => listingKey(match)));
  return collapseByClass(lookup, ranked.filter(({ match }) => !(/ U[NWQAPV] Equity$/.test(match.symbol) && us.has(listingKey(match)))), home)
    .slice(0, STOCK_CANDIDATE_LIMIT).map(({ match, score }) => ({ match, score }));
}

// The quote currency a pair is preferred in when two pairs of one base score the same (XBTUSD over XBTEUR). Fixed at
// USD: a watchlist entry is a bare symbol, so its quote currency is not known without a lookup behind it.
const PREFERRED_QUOTE = 'USD';

// The per-class rules after scoring (docs/markets.md, "Asset classes"), one place, by metadata, never by name:
//   equity, etf, fund  one line per issuer. Bloomberg rows were collapsed by ID_BB_COMPANY (collapseListings). Rows
//                      without a company id (FMP, Twelve Data) collapse by issuer name: when the issuer has a line in
//                      the home market, its lines in other markets drop out (a spoken market keeps them).
//   fx, crypto, commodity pairs   one pair per base asset (XBT, EUR, XAU): the best score, then the pair quoted in
//                      USD, then spot over a future, then the provider's order.
//   index              the index itself: trackers and futures already rank below it (scoredMarketMatches).
type Scored = { match: MarketMatch; score: number; rank: number };
function collapseByClass(lookup: MarketLookup, ranked: Scored[], home: string): Scored[] {
  const pairKey = (match: MarketMatch) => {
    const facts = matchFacts(match);
    return facts.base && ['fx', 'crypto', 'commodity'].includes(facts.assetClass) ? `${facts.assetClass}:${facts.base}` : undefined;
  };
  const better = (a: Scored, b: Scored) => {
    if (a.score !== b.score) return a.score > b.score;
    const usd = (row: Scored) => matchFacts(row.match).quote === PREFERRED_QUOTE ? 1 : 0;
    if (usd(a) !== usd(b)) return usd(a) > usd(b);
    const spot = (row: Scored) => matchFacts(row.match).derivative ? 0 : 1;
    if (spot(a) !== spot(b)) return spot(a) > spot(b);
    return a.rank < b.rank;
  };
  const pairs = new Map<string, Scored>();
  for (const row of ranked) {
    const key = pairKey(row.match);
    if (key && (!pairs.has(key) || better(row, pairs.get(key)!))) pairs.set(key, row);
  }
  // Issuers seen in the home market, for rows without a company id.
  const issuerKey = (match: MarketMatch) => normalize(match.name.replace(/\s*\([^()]+\)$/, '')
    .replace(/(?:[,\s]+(?:inc\.?|corp\.?|corporation|company|co\.?|holdings?|group|ltd\.?|limited|plc|ag|sa|se|nv))+$/i, ''));
  const loose = (match: MarketMatch) => !match.company && listedClass(matchFacts(match).assetClass);
  // A depositary receipt in the home market does not count: the issuer's own shares abroad stay (0700:HKEX, not TCEHY).
  const atHome = new Set(lookup.exchange ? [] : ranked.filter(({ match }) => loose(match) && !match.depositary
    && marketMatchExchange(match) === home).map(({ match }) => issuerKey(match)));
  return ranked.filter(row => {
    const key = pairKey(row.match);
    if (key) return pairs.get(key) === row;
    if (loose(row.match) && atHome.has(issuerKey(row.match))) return marketMatchExchange(row.match) === home;
    return true;
  }).sort((a, b) => b.score - a.score || a.rank - b.rank);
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
      // A guessed ticker ("gold") keeps every row: the exact-ticker lines compete with instruments named by the word.
      const pool = request.ticker && (strict || exact.length) && !(request.guessed && !strict) ? exact : rows;
      const matches = rankedMarketMatches(request, pool, preferences);
      if (matches.length && (!request.ticker || exact.length || request.guessed && !matches.every(match => match.inferred))) {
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
