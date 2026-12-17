#!/usr/bin/env node
// Measure the Bloomberg requests behind one company-view open (docs/markets.md 'Markets cache').
//
// Usage: node scripts/markets-cache-measure.mjs --watchlist <settings.json> --index <n> [--dir <state dir>]
//          [--opens 2] [--restart] [--days-later <n>] [--warm]
//   --watchlist  the bridge's .local/markets/settings.json; the security is its Bloomberg watchlist entry <n>
//                (the symbol is never printed, so the output can go into a public worklog).
//   --dir        the Markets state folder to use (default: a new temp folder, i.e. a cold cache). The
//                security is put on that folder's Bloomberg watchlist: only watchlist securities are cached.
//   --opens      how many opens to run in one bridge process (default 2).
//   --restart    after the opens, build a new createMarkets on the same folder and open once more (disk only).
//   --days-later open once more with the clock moved forward n days (same folder, new process state).
//   --warm       run the watchlist warm-up for this one security before the opens.
//
// Each open is the phone's company read: GET /api/markets/company then GET /api/markets/intraday. The script wraps
// the worker's stdin and prints each Bloomberg request as op, field names, override names and period values, and
// its time. It never prints a market value, a payload or the security.
import { spawn as nodeSpawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBloombergProvider } from '../bridge/markets-bloomberg.mjs';
import { createMarkets } from '../bridge/markets.mjs';

const args = process.argv.slice(2);
const flag = name => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1] ?? ''; };
const has = name => args.includes(name);
const watchlistFile = flag('--watchlist');
const index = Number(flag('--index') ?? 0);
if (!watchlistFile || !Number.isInteger(index) || index < 0) {
  console.error('usage: --watchlist <settings.json> --index <n> [--dir <dir>] [--opens n] [--restart] [--days-later n] [--warm]');
  process.exit(2);
}
const settings = JSON.parse(await readFile(watchlistFile, 'utf8'));
const symbol = settings?.watchlists?.bloomberg?.[index];
if (typeof symbol !== 'string') { console.error('no Bloomberg watchlist entry at that index'); process.exit(2); }
const dir = flag('--dir') || await mkdtemp(join(tmpdir(), 'markets-measure-'));
// Only watchlist securities use the Markets cache (docs/markets.md 'Markets cache'): put this one on the folder's list.
let local = {};
try { local = JSON.parse(await readFile(join(dir, 'settings.json'), 'utf8')); } catch { /* new folder */ }
const listed = Array.isArray(local?.watchlists?.bloomberg) ? local.watchlists.bloomberg : [];
if (!listed.includes(symbol)) {
  await writeFile(join(dir, 'settings.json'), JSON.stringify({ version: 1, provider: 'bloomberg',
    watchlists: { ...local?.watchlists, bloomberg: [...listed, symbol] } }));
}
const opens = Math.max(1, Number(flag('--opens') ?? 2) || 2);
const daysLater = Number(flag('--days-later') ?? 0) || 0;

// One log line per worker request. `pending` maps the request id to its start time and description.
let requests = [];
const pending = new Map();
function describe(body) {
  const overrides = body.overrides && typeof body.overrides === 'object' ? body.overrides : {};
  const shown = Object.entries(overrides).map(([key, value]) =>
    // Period overrides are labels (1FY, 2026Q1), not data; currency and years are shown as names only.
    key === 'BEST_FPERIOD_OVERRIDE' ? `${key}=${value}` : key);
  return [body.op, ...(body.period ? [body.period] : []), (body.fields ?? []).join(','),
    shown.length ? `{${shown.join(' ')}}` : ''].filter(Boolean).join(' ');
}
function spawnWrapped(command, argv, options) {
  const child = nodeSpawn(command, argv, options);
  if (!argv.includes('-c') && child.stdin) {
    const write = child.stdin.write.bind(child.stdin);
    child.stdin.write = (chunk, ...rest) => {
      try {
        const body = JSON.parse(String(chunk));
        pending.set(body.id, { at: performance.now(), what: describe(body) });
      } catch { /* not a request line */ }
      return write(chunk, ...rest);
    };
    child.stdout.on('data', data => {
      for (const line of String(data).split('\n')) {
        if (!line.trim()) continue;
        try {
          const value = JSON.parse(line);
          const started = pending.get(value.id);
          if (!started) continue;
          pending.delete(value.id);
          requests.push({ what: started.what, ms: Math.round(performance.now() - started.at), ok: value.ok === true });
        } catch { /* partial line */ }
      }
    });
  }
  return child;
}

let offsetMs = 0;
const now = () => Date.now() + offsetMs;
function build() {
  const provider = createBloombergProvider({ spawn: spawnWrapped, now, log: () => {} });
  return createMarkets({ config: { bloomberg: {} }, dir, providers: [provider], now, log: () => {} });
}
async function open(markets, label) {
  requests = [];
  const t0 = performance.now();
  let refreshing = false;
  const company = await markets.routes['GET /api/markets/company'](new URLSearchParams({ provider: 'bloomberg', symbol }))
    .then(answer => { refreshing = answer?.refreshing === true; return refreshing ? 'ok (cached, refreshing)' : 'ok'; },
      error => `error ${error?.code ?? 'failed'}`);
  const tCompany = Math.round(performance.now() - t0);
  const intraday = await markets.routes['GET /api/markets/intraday'](new URLSearchParams({ provider: 'bloomberg', symbol }))
    .then(() => 'ok', error => `error ${error?.code ?? 'failed'}`);
  const total = Math.round(performance.now() - t0);
  // A cached answer with `refreshing`: wait for the background read (as the phone does, asking again) and time it.
  let background = '';
  if (refreshing) {
    for (let i = 0; i < 120; i++) {
      await new Promise(done => setTimeout(done, 1000));
      const again = await markets.routes['GET /api/markets/company'](new URLSearchParams({ provider: 'bloomberg', symbol })).catch(() => null);
      if (again && !again.refreshing) break;
    }
    background = `; background refresh done after ${Math.round(performance.now() - t0)} ms`;
  }
  await markets.watchCache?.idle?.();
  console.log(`\n== ${label}: company ${company} in ${tCompany} ms, intraday ${intraday}, total ${total} ms${background};`
    + ` ${requests.length} Bloomberg requests (${requests.reduce((sum, r) => sum + r.ms, 0)} ms worker time)`);
  for (const request of requests) console.log(`   ${String(request.ms).padStart(6)} ms  ${request.ok ? '  ' : '! '}${request.what}`);
  return { requests: requests.length, ms: total };
}

let markets = build();
if (has('--warm')) {
  if (typeof markets.warmWatchlist !== 'function') console.log('(this bridge has no warm-up; --warm ignored)');
  else {
    requests = [];
    const t0 = performance.now();
    await markets.warmWatchlist({ symbols: [symbol] });
    console.log(`\n== warm-up: ${requests.length} requests, ${Math.round(performance.now() - t0)} ms`);
    markets.close();
    markets = build();
  }
}
for (let i = 1; i <= opens; i++) await open(markets, `open ${i}`);
markets.close();
if (has('--restart')) {
  markets = build();
  await open(markets, 'open after restart');
  markets.close();
}
if (daysLater) {
  offsetMs = daysLater * 86_400_000;
  markets = build();
  await open(markets, `open ${daysLater} day(s) later`);
  markets.close();
}
console.log(`\nstate folder: ${dir}`);
