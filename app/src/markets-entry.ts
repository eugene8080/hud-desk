import {
  CreateStartUpPageContainer, OsEventTypeList, RebuildPageContainer,
  StartUpPageCreateResult, TextContainerProperty, waitForEvenAppBridge,
  type EvenAppBridge,
} from '@evenrealities/even_hub_sdk';
import { parseCode } from './pairing';
import { installExternalUrls } from './external-url';
import { requestTwelveDataDetail } from './markets-twelve-data';
import type { MarketDetail, MarketEstimates, MarketQuote } from './markets-contract';

declare const __MARKETS_BRIDGE_ORIGIN__: string;

function element<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const sourceLine = element('market-source');
const watchlist = element('market-watchlist');
const detail = element('market-detail');
const statusLine = element('market-status');
const providerSelect = element<HTMLSelectElement>('market-provider');
const addForm = element<HTMLFormElement>('market-add');
const symbolInput = element<HTMLInputElement>('market-symbol');
const keyForm = element<HTMLFormElement>('market-key-form');
const keyInput = element<HTMLInputElement>('market-key');
const pairForm = element<HTMLFormElement>('market-pair-form');
const pairInput = element<HTMLInputElement>('market-pair');
const allowedBridge = __MARKETS_BRIDGE_ORIGIN__;
installExternalUrls(document);

type Source = 'demo' | 'twelve-data' | 'bloomberg';
type Provider = { label: string; detail(symbol: string): Promise<MarketDetail> };

const demoTime = '2026-01-15T20:45:00.000Z';
const demoQuotes = new Map<string, MarketQuote>([
  ['NOVA', { symbol: 'NOVA', name: 'Nova Orchard (fictional)', last: 126.54, currency: 'USD', changePct: 1.24, time: demoTime, asOf: demoTime }],
  ['VELA', { symbol: 'VELA', name: 'Vela Foundry (fictional)', last: 64.18, currency: 'USD', changePct: -0.58, time: demoTime, asOf: demoTime }],
  ['MOSS', { symbol: 'MOSS', name: 'Moss Meridian (fictional)', last: 218.07, currency: 'USD', changePct: 0.36, time: demoTime, asOf: demoTime }],
]);
const realSymbols: Record<Exclude<Source, 'demo'>, string[]> = { 'twelve-data': ['AAPL', 'MSFT', 'NVDA'], bloomberg: ['SPX Index', 'NDX Index', 'HSI Index'] };
const symbolPattern = /^[A-Z0-9][A-Z0-9./:-]{0,23}$/;
const maxSymbols = 24;
const storage = { source: 'markets-source', key: 'markets-twelve-data-key', pairing: 'markets-bridge-code', lists: 'markets-phone-watchlists' };

let sdk: EvenAppBridge;
let source: Source = 'demo';
let apiKey = '';
let bridgeToken = '';
let selected = '';
let answer: MarketDetail | null = null;
let showEstimates = false;
let message = '';
let quoteRevision = 0;
let storageBusy = false;
let glassesReady = false;
let glassesFrame = '';
let glassesPending = Promise.resolve();
const requests = new Map<string, { time: number; promise: Promise<MarketDetail> }>();

const providers: Record<Source, Provider> = {
  demo: { label: 'Demo data', detail: async symbol => ({
    ok: true, provider: 'demo', source: 'Demo data', delayNote: 'Simulated snapshot', asOf: demoTime,
    symbol, quote: demoQuotes.get(symbol)!,
  }) },
  'twelve-data': {
    label: 'Twelve Data',
    detail: async symbol => {
      if (!apiKey) throw new Error('Add your Twelve Data key on the phone.');
      return requestTwelveDataDetail(symbol, apiKey);
    },
  },
  bloomberg: {
    label: 'Bloomberg',
    detail: async symbol => {
      if (!bridgeToken) throw new Error('Pair your Bloomberg-enabled bridge on the phone.');
      return requestBloombergDetail(symbol);
    },
  },
};

function symbols(): string[] {
  return source === 'demo' ? [...demoQuotes.keys()] : realSymbols[source];
}

function button(text: string, run: () => void) {
  const node = document.createElement('button');
  node.type = 'button';
  node.textContent = text;
  node.addEventListener('click', run);
  return node;
}

function paragraph(text: string, className = '') {
  const line = document.createElement('p');
  line.textContent = text;
  line.className = className;
  return line;
}

function quoteTime(value?: string) {
  if (!value) return 'Time unavailable';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return `Date ${value} · time unavailable`;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : 'Time unavailable';
}

function priceLine(value: MarketQuote) {
  if (value.last === undefined) return 'Price unavailable';
  return new Intl.NumberFormat('en', { maximumFractionDigits: 4, minimumFractionDigits: 2 }).format(value.last)
    + (value.currency ? ` ${value.currency}` : '');
}

function changeLine(value: MarketQuote) {
  return value.changePct === undefined ? 'Change unavailable'
    : `${value.changePct > 0 ? '+' : ''}${value.changePct.toFixed(2)}% vs prior close`;
}

function estimateLines(estimates: MarketEstimates) {
  const lines = (estimates.years ?? []).flatMap(year => {
    const values = [
      year.eps === undefined ? '' : `EPS ${year.eps.toFixed(2)}`,
      year.pe === undefined ? '' : `P/E ${year.pe.toFixed(1)}x`,
    ].filter(Boolean).join('   ');
    return values ? [`${year.period ?? year.label}   ${values}`] : [];
  });
  if (estimates.targetPrice !== undefined) lines.push(`Target ${estimates.targetPrice.toFixed(2)} ${estimates.currency ?? ''}`.trim());
  return lines.length ? lines : ['No consensus figures available'];
}

function render() {
  const label = answer?.source ?? providers[source].label;
  const quote = answer?.quote;
  sourceLine.textContent = source === 'demo' ? label : `Source: ${label}`;
  providerSelect.value = source;
  addForm.hidden = source === 'demo';
  symbolInput.placeholder = source === 'bloomberg' ? 'SPX Index' : 'AAPL';
  keyForm.hidden = source !== 'twelve-data';
  pairForm.hidden = source !== 'bloomberg';
  element<HTMLButtonElement>('market-remove-key').disabled = !apiKey;
  element<HTMLButtonElement>('market-remove-pair').disabled = !bridgeToken;
  keyInput.placeholder = apiKey ? 'Key saved on this phone' : 'Paste your key';
  pairInput.placeholder = bridgeToken ? 'Bridge paired' : 'Paste your pairing code';
  const rows = symbols().map(symbol => {
    const row = document.createElement('div');
    row.className = 'row';
    const open = button(symbol, () => void selectQuote(symbol));
    open.setAttribute('aria-current', String(symbol === selected));
    row.append(open);
    if (source !== 'demo') {
      const remove = button('Remove', () => void removeSymbol(symbol));
      remove.setAttribute('aria-label', `Remove ${symbol}`);
      row.append(remove);
    }
    return row;
  });
  watchlist.replaceChildren(...rows);

  const heading = document.createElement('h2');
  heading.textContent = selected || 'Quote';
  const lines: HTMLElement[] = [heading];
  if (quote) {
    lines.push(paragraph(quote.name ?? quote.symbol), paragraph(priceLine(quote), 'quote-price'), paragraph(changeLine(quote)));
    if (quote.error) lines.push(paragraph(quote.error === 'unknown symbol' ? 'Unknown symbol' : 'Price unavailable from this source.'));
    if (answer?.stale) lines.push(paragraph('Cached quote. Refresh unavailable.'));
  } else {
    lines.push(paragraph(message));
  }
  const provenance = paragraph(source === 'demo' ? label : `Source: ${label}`);
  if (source === 'twelve-data') {
    const link = document.createElement('button');
    link.type = 'button';
    link.dataset.externalUrl = 'https://twelvedata.com/';
    link.textContent = 'Twelve Data';
    provenance.replaceChildren('Source: ', link);
  }
  lines.push(provenance);
  if (answer) lines.push(paragraph(quoteTime(quote?.time)), paragraph(answer.delayNote));
  if (answer?.estimates) {
    const heading = document.createElement('h2');
    heading.textContent = 'Consensus estimates';
    lines.push(heading, ...estimateLines(answer.estimates).map(line => paragraph(line)),
      paragraph(`Read ${quoteTime(answer.asOf)}`));
  }
  if (source !== 'demo' && selected) lines.push(button('Refresh quote', () => void selectQuote(selected, true)));
  detail.replaceChildren(...lines);
  renderGlasses();
}

function renderGlasses() {
  if (!sdk) return;
  const items = symbols();
  const index = items.indexOf(selected);
  const label = answer?.source ?? providers[source].label;
  const quote = answer?.quote;
  const estimates = showEstimates ? answer?.estimates : undefined;
  const delay = source === 'bloomberg' ? 'Feed delay by entitlement' : source === 'twelve-data' ? 'Feed delay unspecified' : 'Simulated snapshot';
  const quoteLines = quote
    ? [quote.error === 'unknown symbol' ? 'Unknown symbol' : priceLine(quote), changeLine(quote), quoteTime(quote.time), delay, ...(answer?.stale ? ['Cached quote'] : [])]
    : [message.slice(0, 100)];
  const content = [
    `HUD Markets | ${label}`,
    index >= 0 ? `${selected}   ${index + 1}/${items.length}` : 'Watchlist',
    '',
    ...(estimates ? [...estimateLines(estimates), `Read ${quoteTime(answer?.asOf)}`, delay] : quoteLines),
    '',
    answer?.estimates ? (estimates ? 'Hold for quote' : 'Hold for estimates') : items.length > 1 ? 'Swipe symbols' : '',
  ].join('\n');
  if (glassesFrame === content) return;
  glassesFrame = content;
  glassesPending = glassesPending.then(async () => {
    if (glassesFrame !== content) return;
    const page = { containerTotalNum: 1, textObject: [new TextContainerProperty({
      containerID: 1, containerName: 'markets', xPosition: 0, yPosition: 0,
      width: 576, height: 288, paddingLength: 10, isEventCapture: 1, content,
    })] };
    if (glassesReady) {
      if (!await sdk.rebuildPageContainer(new RebuildPageContainer(page))) glassesFrame = '';
    } else {
      const started = await sdk.createStartUpPageContainer(new CreateStartUpPageContainer(page));
      // Reloading the WebView can leave the native startup page mounted.
      glassesReady = started === StartUpPageCreateResult.success
        || await sdk.rebuildPageContainer(new RebuildPageContainer(page));
      if (!glassesReady) glassesFrame = '';
    }
  }).catch(() => { glassesFrame = ''; });
}

async function selectQuote(symbol: string, refresh = false) {
  const revision = ++quoteRevision;
  const currentSource = source;
  selected = symbol;
  answer = null;
  showEstimates = false;
  message = symbol ? 'Loading quote…' : 'Add a symbol on the phone.';
  if (currentSource === 'demo' && symbol) {
    const demo = await providers.demo.detail(symbol);
    if (revision !== quoteRevision) return;
    answer = demo;
  }
  render();
  if (!symbol || currentSource === 'demo') return;
  const cacheKey = `${currentSource}:${symbol}`;
  let request = requests.get(cacheKey);
  // Repeat selection reuses a short-lived quote. Refresh always shares an in-flight request.
  if (!request || (Number.isFinite(request.time) && (refresh || Date.now() - request.time >= 60_000))) {
    const entry = { time: Infinity, promise: providers[currentSource].detail(symbol) };
    requests.set(cacheKey, entry);
    void entry.promise.then(() => { entry.time = Date.now(); }, () => {
      if (requests.get(cacheKey) === entry) requests.delete(cacheKey);
    });
    request = entry;
  }
  try {
    const value = await request.promise;
    if (revision !== quoteRevision) return;
    answer = value;
  } catch (error) {
    if (revision !== quoteRevision) return;
    message = error instanceof Error ? error.message : 'Quote unavailable.';
  }
  render();
}

async function saveSetting(write: () => Promise<void>) {
  if (storageBusy) return;
  storageBusy = true;
  statusLine.textContent = '';
  try { await write(); }
  catch { statusLine.textContent = 'Unable to save this setting on the phone.'; }
  finally {
    storageBusy = false;
    render();
  }
}

async function writePreference(key: string, value: string) {
  if (!await sdk.setLocalStorage(key, value)) throw new Error('Storage write rejected.');
}

function parseSymbol(value: string, provider: Exclude<Source, 'demo'>): string | null {
  const text = value.trim();
  if (provider === 'bloomberg') {
    return /^[a-z0-9][ a-z0-9./=:+&'-]{0,63}$/i.test(text) ? text.replace(/\s+/g, ' ') : null;
  }
  const symbol = text.toUpperCase();
  return symbolPattern.test(symbol) ? symbol : null;
}

async function writeSymbols(provider: Exclude<Source, 'demo'>, next: string[]) {
  await writePreference(storage.lists, JSON.stringify({ ...realSymbols, [provider]: next }));
  realSymbols[provider] = next;
}

async function removeSymbol(symbol: string) {
  if (source === 'demo') return;
  const provider = source;
  await saveSetting(async () => {
    const next = realSymbols[provider].filter(value => value !== symbol);
    await writeSymbols(provider, next);
    if (source === provider && selected === symbol) void selectQuote(next[0] ?? '');
  });
}

function directToken(code: string): string {
  const pairing = parseCode(code);
  if (!allowedBridge || !pairing || !('token' in pairing)) return '';
  return pairing.origin && pairing.origin !== allowedBridge ? '' : pairing.token;
}

async function requestBloombergDetail(symbol: string): Promise<MarketDetail> {
  // The pair token only goes to the origin that this package whitelists.
  const url = new URL('/api/markets/detail', allowedBridge);
  url.searchParams.set('symbol', symbol);
  url.searchParams.set('provider', 'bloomberg');
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${bridgeToken}` },
      redirect: 'error', credentials: 'omit',
      signal: typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(15_000) : undefined,
    });
    if (!response.ok) throw new Error();
    const result = await response.json() as MarketDetail;
    if (result.ok !== true || !result.quote || typeof result.source !== 'string' || typeof result.delayNote !== 'string') throw new Error();
    return result;
  } catch {
    throw new Error('Bloomberg quote unavailable. Check the paired PC bridge and its market data access.');
  }
}

async function start() {
  sdk = await waitForEvenAppBridge();
  const read = (key: string) => sdk.getLocalStorage(key).catch(() => '');
  const [savedSource, savedKey, savedCode, savedLists] = await Promise.all([
    read(storage.source), read(storage.key), read(storage.pairing), read(storage.lists),
  ]);
  apiKey = savedKey;
  bridgeToken = directToken(savedCode);
  try {
    const saved = JSON.parse(savedLists);
    for (const provider of ['twelve-data', 'bloomberg'] as const) {
      if (Array.isArray(saved?.[provider])) {
        const valid = saved[provider].map((item: unknown) => typeof item === 'string' ? parseSymbol(item, provider) : null)
          .filter((item: string | null) => item !== null);
        realSymbols[provider] = [...new Set<string>(valid)].slice(0, maxSymbols);
      }
    }
  } catch { /* default watchlists */ }
  if (savedSource === 'twelve-data' || (savedSource === 'bloomberg' && allowedBridge)) source = savedSource;
  providerSelect.querySelector<HTMLOptionElement>('[value=bloomberg]')!.hidden = !allowedBridge;
  sdk.onEvenHubEvent(event => {
    const input = event.textEvent ?? event.listEvent;
    if (!input) return;
    const items = symbols();
    if (!items.length) return;
    const type = input.eventType ?? OsEventTypeList.CLICK_EVENT;
    const step = type === OsEventTypeList.SCROLL_TOP_EVENT ? -1 : type === OsEventTypeList.SCROLL_BOTTOM_EVENT ? 1 : 0;
    if (step) void selectQuote(items[(items.indexOf(selected) + step + items.length) % items.length]);
    else if (type === OsEventTypeList.LONG_PRESS_EVENT && answer?.estimates) {
      showEstimates = !showEstimates;
      renderGlasses();
    }
    else if (type === OsEventTypeList.CLICK_EVENT && source !== 'demo' && selected) void selectQuote(selected, true);
  });
  providerSelect.onchange = () => {
    const choice = providerSelect.value as Source;
    void saveSetting(async () => {
      await writePreference(storage.source, choice);
      source = choice;
      void selectQuote(symbols()[0] ?? '');
    });
  };
  addForm.onsubmit = event => {
    event.preventDefault();
    if (source === 'demo') return;
    const provider = source;
    const list = realSymbols[provider];
    const symbol = parseSymbol(symbolInput.value, provider);
    if (!symbol) {
      statusLine.textContent = provider === 'bloomberg' ? 'Use a Bloomberg symbol such as AAPL US Equity.' : 'Enter a valid ticker.';
      return;
    }
    if (list.includes(symbol)) {
      void selectQuote(symbol);
      return;
    }
    if (list.length >= maxSymbols) {
      statusLine.textContent = `The watchlist holds up to ${maxSymbols} symbols.`;
      return;
    }
    void saveSetting(async () => {
      await writeSymbols(provider, [...list, symbol]);
      symbolInput.value = '';
      void selectQuote(symbol);
    });
  };
  keyForm.onsubmit = event => {
    event.preventDefault();
    const key = keyInput.value.trim();
    if (!key) return;
    void saveKey(key);
  };
  element('market-remove-key').onclick = () => { void saveKey(''); };
  pairForm.onsubmit = event => {
    event.preventDefault();
    const code = pairInput.value.trim();
    if (!directToken(code)) {
      statusLine.textContent = 'Use a direct pairing code for this package’s bridge origin.';
      return;
    }
    void savePairing(code);
  };
  element('market-remove-pair').onclick = () => { void savePairing(''); };
  await selectQuote(symbols()[0] ?? '');
}

async function saveKey(key: string) {
  await saveSetting(async () => {
    await writePreference(storage.key, key);
    apiKey = key;
    keyInput.value = '';
    requests.clear();
    void selectQuote(selected);
  });
}

async function savePairing(code: string) {
  await saveSetting(async () => {
    await writePreference(storage.pairing, code);
    bridgeToken = directToken(code);
    pairInput.value = '';
    requests.clear();
    void selectQuote(selected);
  });
}

void start().catch(() => { statusLine.textContent = 'Open HUD Markets in the Even Realities app.'; });
