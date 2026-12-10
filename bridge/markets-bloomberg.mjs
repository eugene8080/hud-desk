// Markets: the 'bloomberg' provider (docs/markets.md; bridge/markets.mjs has the provider interface).
//
// The Bloomberg Terminal on the bridge PC serves its Desktop API on localhost:8194 (bbcomm). Node has no blpapi, so a
// small Python worker (bridge/markets-bloomberg.py) holds one blpapi session and runs reference-data requests (BDP)
// for the bridge, as the Chat voice worker does for speech (bridge/chat-voice.mjs): JSON lines over stdin/stdout,
// one request at a time, stopped after a few idle minutes.
//
// Before the worker is used, a TCP probe of the port answers in about a millisecond whether anything listens: with
// the Terminal closed it is refused, and the glasses say 'Bloomberg Terminal not running' at once instead of after
// blpapi's own connect attempts (measured 2026-12-10: three attempts, about 40 s in all).
//
// Python: config.local.json markets.bloomberg.python, else the first `python` / `python3` on PATH whose
// `import blpapi` works (checked once, again after a failure at most every 5 minutes).
//
// Field units (docs/markets.md 'Fields'): BEST_EPS, BEST_SALES and BEST_EBITDA come back in the fundamentals
// currency (EQY_FUND_CRNCY), which is not always the pricing currency. detail() reads the quote's CRNCY, then sets
// EQY_FUND_CRNCY on the 1FY and 2FY requests so those figures are converted into the quote's currency. A minor-unit
// quote keeps Bloomberg's spelling (GBp, ZAr, ILs): upper-casing it to the major currency would leave the price in
// minor units, and price / EPS would miss BEST_PE_RATIO. BEST_SALES and BEST_EBITDA are millions of that currency;
// this provider multiplies them to currency units, so every amount in the shapes is in plain currency units.
import { spawn as nodeSpawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createConnection } from 'node:net';
import { delimiter, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./markets-bloomberg.py', import.meta.url));

export class MarketsError extends Error {
  constructor(code, status = 500) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

// Why the Terminal is not usable, as the glasses and the phone name it (app/src/markets.ts marketsErrorText).
// 503: the provider is not ready now (the Terminal, its login, Python); 504: it did not answer in time.
const WORKER_ERRORS = {
  'terminal-offline': 503, 'not-logged-in': 503, 'not-entitled': 403, 'no-python': 503, 'no-blpapi': 503,
  timeout: 504, 'bad-request': 400, failed: 502,
};
const asError = (code, fallback = 'failed') => new MarketsError(code in WORKER_ERRORS ? code : fallback,
  WORKER_ERRORS[code in WORKER_ERRORS ? code : fallback]);

// The Bloomberg yellow keys a watchlist entry may end with; an entry without one is an equity ('IBM US' -> 'IBM US
// Equity'). Written with Bloomberg's own capitals.
const YELLOW_KEYS = ['Equity', 'Index', 'Curncy', 'Comdty', 'Govt', 'Corp', 'Mtge', 'Muni', 'Pfd', 'M-Mkt'];
const YELLOW = new Map(YELLOW_KEYS.map(key => [key.toUpperCase(), key]));
// What a security string may hold (the worker checks the same set): letters, digits, space and . / = : + & ' -.
// '/isin/US0000000000' and '/ticker/...' forms pass too.
const SECURITY_CHARS = /^[A-Za-z0-9 ./=:+&'-]+$/;
export const MAX_SECURITY_LENGTH = 48;

// A watchlist entry as Bloomberg's security string, or null when it cannot be one: spaces collapsed, the ticker part
// in capitals, the yellow key in Bloomberg's form ('ibm us' -> 'IBM US Equity', 'spx index' -> 'SPX Index').
// '/isin/...' style identifiers keep their case after the prefix.
export function bloombergSecurity(input) {
  if (typeof input !== 'string') return null;
  const text = input.trim().replace(/\s+/g, ' ');
  if (!text || text.length > MAX_SECURITY_LENGTH || !SECURITY_CHARS.test(text)) return null;
  if (text.startsWith('/')) return /^\/[a-z]+\/[A-Za-z0-9.-]+( [A-Za-z-]+)?$/i.test(text) ? text : null;
  const parts = text.split(' ');
  const last = YELLOW.get(parts[parts.length - 1].toUpperCase());
  const ticker = (last ? parts.slice(0, -1) : parts).join(' ').toUpperCase();
  if (!ticker || !/^[A-Z0-9]/.test(ticker)) return null;
  const security = `${ticker} ${last ?? 'Equity'}`;
  return security.length <= MAX_SECURITY_LENGTH ? security : null;
}

// The fields of a watchlist row (one BDP for the whole list). Checked against the live Terminal with a field search
// (FieldInfoRequest) on the date in docs/markets.md; the time of the last trade comes from LAST_UPDATE_DT + TIME,
// both in UTC through useUTCTime.
export const QUOTE_FIELDS = ['NAME', 'LONG_COMP_NAME', 'PX_LAST', 'CHG_NET_1D', 'CHG_PCT_1D', 'CRNCY', 'LAST_UPDATE_DT', 'TIME', 'CUR_MKT_CAP'];
// Consensus (BEst) for one fiscal year: the request's BEST_FPERIOD_OVERRIDE picks the year ('1FY' the current fiscal
// year, '2FY' the next). Without the override BEST_* fields answer the next fiscal QUARTER, so it is always sent.
// BEST_FISCAL_PERIOD_DT names the period Bloomberg used ('12/26 Y'), so the page can say which year it shows.
export const YEAR_FIELDS = ['BEST_EPS', 'BEST_SALES', 'BEST_EBITDA', 'BEST_PE_RATIO', 'BEST_EV_TO_BEST_EBITDA', 'BEST_FISCAL_PERIOD_DT'];
// Not tied to a fiscal year: 12-month target, analyst counts, the average rating (EQY_REC_CONS, 1 sell .. 5 buy) and
// the next expected report date.
export const DETAIL_FIELDS = ['BEST_TARGET_PRICE', 'TOT_BUY_REC', 'TOT_HOLD_REC', 'TOT_SELL_REC', 'EQY_REC_CONS', 'EXPECTED_REPORT_DT'];
export const FISCAL_YEARS = ['1FY', '2FY'];
// BEST_SALES and BEST_EBITDA are in millions; the shapes carry plain currency units.
const MILLIONS = 1e6;

const num = value => typeof value === 'number' && Number.isFinite(value) ? value : undefined;
const text = value => typeof value === 'string' && value.trim() ? value.trim().slice(0, 120) : undefined;
const day = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.slice(0, 10)) ? value.slice(0, 10) : undefined;
const clock = value => typeof value === 'string' && /^\d{2}:\d{2}(:\d{2})?$/.test(value) ? value.length === 5 ? `${value}:00` : value : undefined;
const count = value => Number.isInteger(value) && value >= 0 ? value : num(value) !== undefined && value >= 0 ? Math.round(value) : undefined;

// The last trade: 'YYYY-MM-DDTHH:MM:SSZ' when Bloomberg gave the date and the time in UTC, the date alone otherwise.
export function tradeTime(row, utc) {
  const date = day(row.LAST_UPDATE_DT);
  const time = clock(row.TIME);
  if (!date) return undefined;
  return time && utc ? `${date}T${time}Z` : date;
}

// '12/26 Y' -> '2026-12' (the fiscal year's last month). Anything else (an 'Incorrect Override Value' answer, a
// quarter) is not a fiscal year: undefined, and the page says FY1 / FY2 only.
export function fiscalPeriod(value) {
  const match = typeof value === 'string' ? /^(\d{1,2})\/(\d{2}) Y$/.exec(value.trim()) : null;
  if (!match) return undefined;
  const month = Number(match[1]);
  if (month < 1 || month > 12) return undefined;
  return `20${match[2]}-${String(month).padStart(2, '0')}`;
}

// The currency a BEst request should be converted into, or undefined when CRNCY cannot be one.
// Three letters. Already-upper codes are sent in upper case (HKD, USD). A minor-unit quote is the exception:
// Bloomberg spells the last letter in lower case (GBp pence, ZAr cents, ILs agorot) and that is a different
// currency from the major code. Sending GBP for a GBp price puts EPS in pounds while the price stays in pence,
// so price / EPS is 100 times BEST_PE_RATIO. Checked 2026-12-10 (read only, codes and yes/no): the quote's own
// code matched the P/E for VOD, HSBA, SHEL and BARC LN Equity (GBp), NPN SJ Equity (ZAr), TEVA and LUMI IT
// Equity (ILs); the major code matched only after scaling EPS by 100. The label uses this same code.
export function estimateCurrency(value) {
  if (typeof value !== 'string') return undefined;
  const code = value.trim();
  if (/^[A-Z]{2}[a-z]$/.test(code)) return code;
  if (/^[A-Za-z]{3}$/.test(code)) return code.toUpperCase();
  return undefined;
}

// One BDP row as the provider-neutral quote (docs/markets.md 'Quote').
export function toQuote(symbol, row, utc, asOf) {
  if (!row || typeof row !== 'object') return { symbol, error: 'no data', asOf };
  if (row._error) return { symbol, error: 'unknown symbol', asOf };
  const quote = {
    symbol,
    name: text(row.LONG_COMP_NAME) ?? text(row.NAME),
    last: num(row.PX_LAST), change: num(row.CHG_NET_1D), changePct: num(row.CHG_PCT_1D),
    currency: text(row.CRNCY)?.slice(0, 8), time: tradeTime(row, utc), marketCap: num(row.CUR_MKT_CAP), asOf,
  };
  if (quote.last === undefined) quote.error = 'no price';
  return Object.fromEntries(Object.entries(quote).filter(([, value]) => value !== undefined));
}

function toYear(label, row) {
  const year = {
    label, period: fiscalPeriod(row?.BEST_FISCAL_PERIOD_DT),
    eps: num(row?.BEST_EPS), revenue: num(row?.BEST_SALES) === undefined ? undefined : row.BEST_SALES * MILLIONS,
    ebitda: num(row?.BEST_EBITDA) === undefined ? undefined : row.BEST_EBITDA * MILLIONS,
    pe: num(row?.BEST_PE_RATIO), evEbitda: num(row?.BEST_EV_TO_BEST_EBITDA),
  };
  return Object.fromEntries(Object.entries(year).filter(([, value]) => value !== undefined));
}

// The detail answer's estimates block from the two BDP rows (1FY with the detail fields, 2FY).
// `currency` is the quote's CRNCY when those rows were requested with that EQY_FUND_CRNCY override (so BEST_EPS,
// BEST_SALES and BEST_EBITDA are in the quote's currency), or the answer's own EQY_FUND_CRNCY when the quote had
// no three-letter currency. It is never assumed from the price currency in that second case (docs/markets.md 'Currency').
export function toEstimates(first, second, currency) {
  const ratings = { buy: count(first?.TOT_BUY_REC), hold: count(first?.TOT_HOLD_REC), sell: count(first?.TOT_SELL_REC),
    average: num(first?.EQY_REC_CONS) };
  const kept = Object.fromEntries(Object.entries(ratings).filter(([, value]) => value !== undefined));
  const estimates = {
    currency, years: [toYear('FY1', first), toYear('FY2', second)],
    targetPrice: num(first?.BEST_TARGET_PRICE), ratings: Object.keys(kept).length ? kept : undefined,
    nextEarnings: day(first?.EXPECTED_REPORT_DT),
  };
  return Object.fromEntries(Object.entries(estimates).filter(([, value]) => value !== undefined));
}

// Every python / python3 on PATH, in PATH order (Windows: also the .exe names). The Microsoft Store stub
// (WindowsApps\python.exe) is on many PATHs; it fails `import blpapi` and is skipped by the check below.
function pathPythons(env = process.env, exists = existsSync) {
  const names = process.platform === 'win32' ? ['python.exe', 'python3.exe'] : ['python3', 'python'];
  const found = [];
  for (const dir of (env.PATH || env.Path || '').split(delimiter)) {
    const clean = dir.replace(/^"|"$/g, '');
    if (!clean) continue;
    for (const name of names) {
      const file = join(clean, name);
      if (!found.includes(file) && exists(file)) found.push(file);
    }
  }
  return found;
}

// Does `python -I -c "import blpapi"` work? (15 s: a first import can be slow on a cold disk.)
function hasBlpapi(python, spawn = nodeSpawn) {
  return new Promise(resolve => {
    let child;
    try { child = spawn(python, ['-I', '-c', 'import blpapi'], { windowsHide: true, stdio: 'ignore', timeout: 15_000 }); }
    catch { resolve(false); return; }
    child.on('error', () => resolve(false));
    child.on('close', code => resolve(code === 0));
  });
}

// The TCP probe: does anything listen on host:port? Resolves true / false, never rejects.
export function portOpen(host, port, timeoutMs = 1000) {
  return new Promise(resolve => {
    const socket = createConnection({ host, port });
    const done = open => { socket.removeAllListeners(); socket.destroy(); resolve(open); };
    socket.setTimeout(timeoutMs, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

// The JSON-lines worker. One request at a time (the caller queues); a request past its deadline stops the worker
// (its session may be wedged) and the next request starts a new one.
function startWorker({ python, host, port, connectMs, spawn }) {
  const child = spawn(python, ['-I', '-u', SCRIPT, host, String(port), String(connectMs)],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  const lines = createInterface({ input: child.stdout });
  let pending = null, stopped = false, nextId = 1;
  let readyResolve;
  const ready = new Promise((resolve, reject) => { readyResolve = { resolve, reject }; });
  // A worker that stops before anyone awaits `ready` must not raise an unhandled rejection (Node exits on one).
  ready.catch(() => {});
  function stop() {
    if (stopped) return;
    stopped = true;
    lines.close();
    try { child.kill(); } catch { /* already gone */ }
    readyResolve.reject(asError('no-blpapi'));
    if (pending) { clearTimeout(pending.timer); pending.reject(asError('failed')); pending = null; }
  }
  child.on('error', stop);
  child.on('exit', stop);
  child.stdin.on('error', stop);
  lines.on('close', stop);
  lines.on('line', line => {
    let value;
    try { value = JSON.parse(line); } catch { stop(); return; }
    if ('ready' in value) {
      if (value.ready === true) readyResolve.resolve();
      else { readyResolve.reject(asError(value.error === 'no-blpapi' ? 'no-blpapi' : 'failed')); stop(); }
      return;
    }
    if (!pending || value.id !== pending.id) return;
    const { resolve, reject, timer } = pending;
    pending = null;
    clearTimeout(timer);
    if (value.ok === true) resolve(value);
    else reject(Object.assign(asError(String(value.error)), { detail: typeof value.message === 'string' ? value.message.slice(0, 160) : '' }));
  });
  return {
    get alive() { return !stopped; },
    ready,
    async request(body, timeoutMs) {
      await ready;
      if (stopped) throw asError('failed');
      return new Promise((resolve, reject) => {
        const id = nextId++;
        const timer = setTimeout(() => { reject(asError('timeout')); pending = null; stop(); }, timeoutMs);
        pending = { id, resolve, reject, timer };
        child.stdin.write(JSON.stringify({ id, ...body }) + '\n');
      });
    },
    stop,
  };
}

export const BLOOMBERG_DELAY_NOTE = 'Bloomberg Terminal (Desktop API) on the PC: real-time or delayed by exchange, as the Terminal\'s exchange entitlements allow.';

// createBloombergProvider(options): the provider object of bridge/markets.mjs. Options (config.local.json
// markets.bloomberg; tests pass fakes): python, host ('127.0.0.1'), port (8194), connectMs (3000), requestTimeoutMs
// (12000), idleMs (10 min), and for tests spawn, probe (port check), findPython, env, log.
export function createBloombergProvider({
  python = null, host = '127.0.0.1', port = 8194, connectMs = 3000, requestTimeoutMs = 12_000, idleMs = 10 * 60_000,
  spawn = nodeSpawn, probe = portOpen, findPython = null, env = process.env, exists = existsSync, log = () => {}, now = Date.now,
} = {}) {
  if (typeof host !== 'string' || !/^[A-Za-z0-9.:-]{1,64}$/.test(host)) host = '127.0.0.1';
  if (!Number.isInteger(port) || port < 1 || port > 65535) port = 8194;
  let worker = null, idle, queue = Promise.resolve(), closed = false;
  // The Python check: { python, at } once found; a miss is remembered for 5 minutes.
  let found = null, missedAt = -Infinity;
  async function locate() {
    if (found) return found;
    if (now() - missedAt < 5 * 60_000) return null;
    const configured = typeof python === 'string' && python.trim() ? python.trim() : null;
    const candidates = findPython ? await findPython() : configured ? (exists(configured) ? [configured] : []) : pathPythons(env, exists);
    for (const candidate of candidates) {
      if (await hasBlpapi(candidate, spawn)) { found = candidate; return found; }
    }
    missedAt = now();
    log(`[markets] no Python with blpapi (${configured ? 'configured path' : `${candidates.length} on PATH`})`);
    return null;
  }
  function stopWorker() { clearTimeout(idle); worker?.stop(); worker = null; }
  // One worker request, queued behind the last one. Checks the port first so a closed Terminal answers at once.
  function run(body) {
    const work = queue.then(async () => {
      if (closed) throw asError('failed');
      const executable = await locate();
      if (!executable) throw asError('no-python');
      if (!await probe(host, port)) { stopWorker(); throw asError('terminal-offline'); }
      clearTimeout(idle);
      if (!worker?.alive) worker = startWorker({ python: executable, host, port, connectMs, spawn });
      try {
        return await worker.request(body, requestTimeoutMs);
      } catch (error) {
        // no-blpapi: the found Python lost blpapi (or another took its place on PATH): look again next time.
        if (error?.code === 'no-blpapi') found = null;
        throw error;
      } finally {
        if (worker && !closed) { idle = setTimeout(stopWorker, idleMs); idle.unref?.(); }
      }
    });
    queue = work.catch(() => {});
    return work;
  }
  async function bdp(securities, fields, overrides) {
    const answer = await run({ op: 'bdp', securities, fields, ...(overrides && { overrides }) });
    return { data: answer.data && typeof answer.data === 'object' ? answer.data : {}, utc: answer.utc === true };
  }
  const nowIso = () => new Date(now()).toISOString();
  return {
    id: 'bloomberg', name: 'Bloomberg', source: 'Bloomberg', delayNote: BLOOMBERG_DELAY_NOTE, where: 'bridge',
    normalize: bloombergSecurity,
    // Usable on this PC at all: a Python with blpapi exists (the Terminal may still be closed).
    available: async () => !!await locate(),
    async quote(symbols) {
      const { data, utc } = await bdp(symbols, QUOTE_FIELDS);
      const asOf = nowIso();
      return symbols.map(symbol => toQuote(symbol, data[symbol], utc, asOf));
    },
    // Quote first, for CRNCY. This provider does not keep a quote cache (the route cache is above it and does not
    // pass the row in), so the quote request always runs. The two fiscal years are then started together; the
    // worker still runs one request at a time. EQY_FUND_CRNCY converts BEST_EPS, BEST_SALES and BEST_EBITDA into
    // the quote currency. With no three-letter CRNCY the override is omitted and the 1FY request asks for
    // EQY_FUND_CRNCY so the label is that answer.
    async detail(symbol) {
      const quoted = await bdp([symbol], QUOTE_FIELDS);
      const asOf = nowIso();
      const row = quoted.data[symbol];
      const quote = toQuote(symbol, row, quoted.utc, asOf);
      if (quote.error === 'unknown symbol') return { quote };
      const currency = estimateCurrency(row?.CRNCY);
      const yearOverrides = year => (currency
        ? { BEST_FPERIOD_OVERRIDE: year, EQY_FUND_CRNCY: currency }
        : { BEST_FPERIOD_OVERRIDE: year });
      const firstFields = [...YEAR_FIELDS, ...DETAIL_FIELDS, ...(currency ? [] : ['EQY_FUND_CRNCY'])];
      const [first, second] = await Promise.all([
        bdp([symbol], firstFields, yearOverrides(FISCAL_YEARS[0])),
        bdp([symbol], YEAR_FIELDS, yearOverrides(FISCAL_YEARS[1])),
      ]);
      const label = currency ?? estimateCurrency(first.data[symbol]?.EQY_FUND_CRNCY);
      return { quote, estimates: toEstimates(first.data[symbol], second.data[symbol], label) };
    },
    // One reference-data read for the live field check (scripts/markets-fields.mjs). Not a route.
    async reference(securities, fields, overrides) { return bdp(securities, fields, overrides); },
    // The live field check (scripts/markets-fields.mjs, docs/markets.md): FLDS metadata for each mnemonic.
    async fieldInfo(fields) { return (await run({ op: 'fieldinfo', fields })).data ?? {}; },
    close() { closed = true; stopWorker(); },
  };
}
