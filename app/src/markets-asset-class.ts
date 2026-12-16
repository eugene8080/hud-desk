// One normalised asset class for every Markets instrument (docs/markets.md, "Asset classes"; Eugene, 2026-12-15:
// "I don't want to create custom mappings for every random security and cryptocurrency ... it needs to be much more
// systematic"). The class comes ONLY from the provider's own metadata:
//   Bloomberg   yellow key + SECURITY_TYP / SECURITY_TYP2 + CRNCY / BASE_CRNCY (bridge/markets-bloomberg.py LOOKUP_FIELDS)
//   Twelve Data /symbol_search instrument_type ("Common Stock", "ETF", "Index", "Physical Currency", "Digital Currency")
//   FMP         the search row's exchange ("CRYPTO", "FOREX", "COMMODITY", "INDEX"; anything else is a listed security)
// There is no name -> symbol table anywhere: "bitcoin" finds XBTUSD Curncy because Bloomberg's own search ranks it and
// its reference data says CRYPTO. The symbol-suffix rules at the end are only the fallback for an entry saved before
// classes existed (an old watchlist row with no lookup behind it).

export const ASSET_CLASSES = ['equity', 'etf', 'fund', 'index', 'fx', 'crypto', 'commodity', 'bond', 'other'] as const;
export type AssetClass = typeof ASSET_CLASSES[number];
export const isAssetClass = (value: unknown): value is AssetClass =>
  typeof value === 'string' && (ASSET_CLASSES as readonly string[]).includes(value);

// What a classifier knows about one instrument. `derivative` marks futures, forwards, swaps and options: a spoken name
// prefers the spot instrument. `base` / `quote` are ISO-style currency codes of a pair (XBT/USD, EUR/USD, XAU/USD).
export type ClassFacts = { assetClass: AssetClass; derivative?: boolean; base?: string; quote?: string };

// ISO 4217 assigns X-codes to the four precious metals (XAU gold, XAG silver, XPT platinum, XPD palladium). Providers
// quote them as currency pairs; by the standard they are commodities, so a pair with one of them is a commodity.
const ISO_METALS = new Set(['XAU', 'XAG', 'XPT', 'XPD']);
const CODE = /^[A-Z0-9]{2,6}$/;
const code = (value: unknown) => typeof value === 'string' && CODE.test(value.trim().toUpperCase()) ? value.trim().toUpperCase() : undefined;
const OTHER_EQUITY_KEY = /\b(?:Option|WRT|Warrant|Right|Pref|Preferred|Private|Note|Cert|Index|Future|Bond)\b/i;
const DERIVATIVE = /\b(?:future|forward|swap|cds|option|warrant|right)s?\b/i;

function pairClass(base: string | undefined, quote: string | undefined, crypto: boolean): ClassFacts {
  const metal = (base && ISO_METALS.has(base)) || (quote && ISO_METALS.has(quote));
  return { assetClass: crypto ? 'crypto' : metal ? 'commodity' : 'fx', ...(base && { base }), ...(quote && { quote }) };
}

// A Bloomberg search row after the worker described it. Checked on the live Terminal, 2026-12-15 (docs/markets.md):
//   XBTUSD Curncy  SECURITY_TYP CROSS,   SECURITY_TYP2 CRYPTO, BASE_CRNCY XBT, CRNCY USD
//   EURUSD Curncy  CROSS / CROSS,        BASE_CRNCY EUR, CRNCY USD
//   EUR Curncy     SPOT / SPOT,          CRNCY EUR, BASE_CRNCY USD  (a SPOT row names the priced currency in CRNCY)
//   XAU Curncy     SPOT / SPOT,          CRNCY XAU, BASE_CRNCY USD
//   BTCA Curncy    "Currency future." / Future
//   SPX Index      "Equity Index" / Index;  ESA Index "Physical index future." / Future
//   GCA Comdty     "Physical commodity future." / Future;  CT10 Govt "US GOVERNMENT" / Note
//   SPY US Equity  ETP / Mutual Fund;  VFIAX US Equity "Open-End Fund" / Mutual Fund;  META Pfd PUBLIC / Preferred Stock
export function bloombergClass(row: { symbol: string; type?: string; group?: string; currency?: string; base?: string }): ClassFacts | undefined {
  const yellow = /\s(Equity|Index|Curncy|Comdty|Govt|Corp|Mtge|Muni|Pfd|M-Mkt)$/i.exec(row.symbol)?.[1]?.toLowerCase();
  if (!yellow) return;
  const type = row.type ?? '', group = row.group ?? '';
  const words = `${type} ${group}`;
  const derivative = DERIVATIVE.test(words) || undefined;
  const flag = (facts: ClassFacts): ClassFacts => derivative ? { ...facts, derivative } : facts;
  switch (yellow) {
    case 'equity':
      if (/mutual fund/i.test(group)) return { assetClass: /\bET[PFN]\b/i.test(type) ? 'etf' : 'fund' };
      if (/\bET[PFN]\b/i.test(type)) return { assetClass: 'etf' };
      // Options, warrants, rights, preferreds, private companies, notes and certificates on the equity key (the words
      // stock-lookup-3 filtered out as not the company's shares, now one class).
      if (OTHER_EQUITY_KEY.test(words)) return flag({ assetClass: 'other' });
      return { assetClass: 'equity' };
    case 'curncy': {
      // SPOT rows put the priced currency in CRNCY and the reference in BASE_CRNCY; CROSS rows the other way round.
      const spot = /^spot$/i.test(type.trim());
      const base = spot ? code(row.currency) : code(row.base), quote = spot ? code(row.base) : code(row.currency);
      return flag(pairClass(base, quote, /crypto/i.test(words)));
    }
    case 'index': return flag({ assetClass: 'index' });
    case 'comdty': return flag({ assetClass: 'commodity' });
    case 'govt': case 'corp': case 'mtge': case 'muni':
      return /swap|cds/i.test(words) ? { assetClass: 'other', derivative: true } : { assetClass: 'bond' };
    default: return { assetClass: 'other' };
  }
}

// Twelve Data's instrument_type values (its /symbol_search and /stocks, /etfs, /forex_pairs, /cryptocurrencies lists).
export function twelveClass(instrumentType: unknown, symbol: string): ClassFacts | undefined {
  if (typeof instrumentType !== 'string' || !instrumentType.trim()) return;
  const type = instrumentType.trim();
  const [base, quote] = /^([A-Z0-9]{2,6})\/([A-Z0-9]{2,6})(?::|$)/.exec(symbol.toUpperCase())?.slice(1) ?? [];
  if (/digital currency|crypto/i.test(type)) return pairClass(base, quote, true);
  if (/physical currency|forex|currency/i.test(type)) return pairClass(base, quote, false);
  if (/commodit/i.test(type)) return { assetClass: 'commodity' };
  if (/\bET[FPN]\b/i.test(type)) return { assetClass: 'etf' };
  if (/fund/i.test(type)) return { assetClass: 'fund' };
  if (/index/i.test(type)) return { assetClass: 'index' };
  if (/bond/i.test(type)) return { assetClass: 'bond' };
  if (/preferred|warrant|right|structured/i.test(type)) return { assetClass: 'other', ...(/warrant|right/i.test(type) && { derivative: true }) };
  if (/stock|equity|adr|gdr|depositary|reit|unit|trust|partnership/i.test(type)) return { assetClass: 'equity' };
  return { assetClass: 'other' };
}

// FMP's search rows carry the venue in `exchange` (stable API) or `exchangeShortName` (legacy). Its non-listed
// instruments sit on pseudo-exchanges: CRYPTO (BTCUSD), FOREX (EURUSD), COMMODITY (GCUSD), INDEX (^GSPC). A pair's quote
// currency is the row's `currency`; the base is the symbol without it.
export function fmpClass(exchange: unknown, symbol: string, currency?: unknown): ClassFacts {
  const venue = typeof exchange === 'string' ? exchange.trim().toUpperCase() : '';
  const quote = code(currency);
  const base = quote && symbol.toUpperCase().endsWith(quote) && symbol.length > quote.length
    ? code(symbol.slice(0, -quote.length)) : undefined;
  if (venue === 'CRYPTO' || venue === 'CCC') return pairClass(base, quote, true);
  if (venue === 'FOREX') return pairClass(base, quote, false);
  if (venue === 'COMMODITY') return { assetClass: 'commodity' };
  if (venue === 'INDEX' || symbol.startsWith('^')) return { assetClass: 'index' };
  return { assetClass: 'equity' };
}

// Fallback for an entry saved without a class: the symbol's own form. Only Bloomberg yellow keys, a leading ^ (an FMP
// or Yahoo index), a Twelve Data pair (EUR/USD) and a Yahoo pair (EURUSD=X) say anything; the rest counts as equity.
export function symbolClass(symbol: string): AssetClass {
  const text = symbol.trim();
  const yellow = /\s(Equity|Index|Curncy|Comdty|Govt|Corp|Mtge|Muni|Pfd|M-Mkt)$/i.exec(text)?.[1]?.toLowerCase();
  if (yellow === 'index' || text.startsWith('^')) return 'index';
  if (yellow === 'curncy' || /^[A-Z]{3}\/[A-Z]{3}(?::|$)|^[A-Z]{6}=X$/i.test(text)) {
    const pair = /^([A-Z]{3})\/?([A-Z]{3})/i.exec(text);
    return pair && (ISO_METALS.has(pair[1].toUpperCase()) || ISO_METALS.has(pair[2].toUpperCase())) ? 'commodity' : 'fx';
  }
  if (yellow === 'comdty') return 'commodity';
  if (yellow && ['govt', 'corp', 'mtge', 'muni'].includes(yellow)) return 'bond';
  if (yellow === 'pfd' || yellow === 'm-mkt') return 'other';
  return 'equity';
}

// The classes this app learned from a provider's metadata, by symbol (a lookup row the user opened or added). It lets
// a watchlist entry keep the class its search reported (FMP's BTCUSD has no suffix that says crypto). Kept in memory
// and, when storage is available, in localStorage; at most KNOWN_LIMIT symbols, newest last.
const KNOWN_KEY = 'hud-desk:markets-asset-class:v1';
const KNOWN_LIMIT = 400;
const known = new Map<string, AssetClass>();
let loaded = false;

function store(): Storage | undefined {
  try { return typeof localStorage === 'undefined' ? undefined : localStorage; } catch { return undefined; }
}

function load() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = JSON.parse(store()?.getItem(KNOWN_KEY) ?? '[]');
    if (Array.isArray(raw)) for (const row of raw) {
      if (Array.isArray(row) && typeof row[0] === 'string' && row[0].length <= 64 && isAssetClass(row[1])) known.set(row[0], row[1]);
    }
  } catch { /* A damaged record is dropped; classes are learned again from the next lookup. */ }
}

export function rememberAssetClass(symbol: string, assetClass: AssetClass | undefined) {
  if (!assetClass || typeof symbol !== 'string' || !symbol.trim() || symbol.length > 64) return;
  load();
  if (known.get(symbol) === assetClass) return;
  known.delete(symbol);
  known.set(symbol, assetClass);
  while (known.size > KNOWN_LIMIT) known.delete(known.keys().next().value!);
  try { store()?.setItem(KNOWN_KEY, JSON.stringify([...known])); } catch { /* Memory still holds it for this session. */ }
}

export function forgetAssetClasses() {
  known.clear();
  loaded = true;
  try { store()?.removeItem(KNOWN_KEY); } catch { /* nothing to clear */ }
}

// The class of a symbol for display decisions: what a provider said about it, else its symbol form.
export function assetClassOf(symbol: string): AssetClass {
  load();
  return known.get(symbol) ?? symbolClass(symbol);
}

// Listed securities: a company view, a venue, a primary listing. Everything else is quoted without an issuer page.
export const listedClass = (assetClass: AssetClass) => assetClass === 'equity' || assetClass === 'etf' || assetClass === 'fund';

// Price digits by class and size (docs/markets.md, "Asset classes"). Equities, funds and ETFs keep the watchlist rule
// (2 digits, 4 under 1). A currency pair shows 4 digits below 100 (EURUSD 1.0842) and 2 above (USDJPY 155.23).
// A cryptocurrency shows 2 digits from 1 up (Bitcoin 44,281.53) and more below 1. An index, a commodity or a bond: 2.
export function priceDigits(value: number, assetClass: AssetClass): number {
  const size = Math.abs(value);
  if (assetClass === 'fx') return size >= 100 ? 2 : 4;
  if (assetClass === 'crypto') return size >= 1 || size === 0 ? 2 : size >= 0.01 ? 4 : 6;
  if (assetClass === 'index' || assetClass === 'bond') return 2;
  return size < 1 && size !== 0 ? 4 : 2;
}

// The words a speaker or a candidate label uses for each class (the Understanding asset_class question).
export const ASSET_CLASS_LABELS: Record<AssetClass, string> = {
  equity: 'Company shares (a listed stock)',
  etf: 'Exchange-traded fund or product (ETF, ETP, ETN)',
  fund: 'Mutual fund or other fund',
  index: 'Market index (S&P 500, Nikkei, a crypto index)',
  fx: 'Currency or currency pair (euro dollar, yen)',
  crypto: 'Cryptocurrency (bitcoin, ether)',
  commodity: 'Commodity (gold, oil, copper)',
  bond: 'Bond or government note (treasury, gilt)',
  other: 'Other instrument (option, warrant, preferred, swap)',
};
