import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isIP } from 'node:net';
import { aiRouteFile, antigravityExecutable } from './platform.mjs';

const run = promisify(execFile);
let cached;
let pending;

function resetFields(resetsAt, description = '') {
  const valid = Number.isFinite(resetsAt) && resetsAt >= 0 && resetsAt <= 8.64e15;
  return {
    resetsAt: valid ? resetsAt : null,
    // Format on the bridge, which uses the computer's local time zone. The
    // original epoch is retained for the phone and remaining-duration modes.
    computerResetDescription: valid ? new Intl.DateTimeFormat('en-US', {
      weekday: 'short', hour: 'numeric', minute: '2-digit', hour12: true,
    }).format(resetsAt).replace(',', '') : description,
  };
}

export function normalizeUsage(data, now = Date.now()) {
  const windows = [data.rate_limit?.primary_window, data.rate_limit?.secondary_window].filter(Boolean);
  const window = seconds => {
    const value = windows.find(w => w.limit_window_seconds === seconds);
    if (!value || !Number.isFinite(value.used_percent) || !Number.isFinite(value.reset_at)) return null;
    const hours = Math.max(0, Math.ceil((value.reset_at * 1000 - now) / 3600000));
    return { usedPercent: value.used_percent, ...resetFields(value.reset_at * 1000), resetDescription: hours >= 24
      ? `resets in ${Math.floor(hours / 24)}d ${hours % 24}h` : `resets in ${hours}h` };
  };
  const session = window(18000), weekly = window(604800);
  if (!session && !weekly) throw new Error('Codex returned no supported usage windows');
  return { provider: 'codex', status: 'ok', session, weekly, source: 'selected-proxy' };
}

// A proxy on this PC, or on a Tailscale address (100.64.0.0/10, Tailscale's CGNAT range); never a
// public host. A literal address used to be listed here; it named one machine on the tailnet.
const tailnetAddress = host => {
  const [a, b] = host.split('.').map(Number);
  return isIP(host) === 4 && a === 100 && b >= 64 && b <= 127;
};

export async function proxyUsage() {
  if (cached && Date.now() - cached.time < 60000) return cached.value;
  if (pending) return pending;
  pending = (async () => {
    const routeFile = aiRouteFile();
    if (!routeFile) throw new Error('Windows routing configuration is unavailable');
    const route = JSON.parse(await readFile(routeFile, 'utf8'));
    const proxy = new URL(route.proxyUrl);
    if (proxy.protocol !== 'http:' || proxy.username || proxy.password ||
        !(['127.0.0.1', 'localhost', '[::1]'].includes(proxy.hostname) || tailnetAddress(proxy.hostname)) || !isIP(route.expectedExitIp)) {
      throw new Error('Selected proxy route is invalid');
    }
    // Proxy settings apply to this read-only subprocess, not Orca or other apps.
    const env = { ...process.env };
    for (const key of ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'all_proxy']) env[key] = route.proxyUrl;
    env.NO_PROXY = env.no_proxy = 'localhost,127.0.0.1,::1';
    const { stdout } = await run(process.execPath,
      ['--use-env-proxy', fileURLToPath(new URL('./usage-worker.mjs', import.meta.url))],
      { env, windowsHide: true, timeout: 45000, maxBuffer: 65536 });
    const value = normalizeUsage(JSON.parse(stdout));
    cached = { time: Date.now(), value };
    return value;
  })();
  try { return await pending; } finally { pending = null; }
}


// IDs from agy usage --json. Older CLI responses use claude-* for the same
// third-party pool. Match IDs instead of copying account-supplied display text.
export function parseAntigravityUsage(stdout) {
  const value = JSON.parse(stdout);
  const source = value?.command?.data?.groups;
  if (value?.status !== 'SUCCESS' || !Array.isArray(source)) return;
  const buckets = source.flatMap(group => Array.isArray(group?.buckets) ? group.buckets : []);
  const window = (...ids) => {
    for (const id of ids) {
      const bucket = buckets.find(entry => entry?.id === id && entry.disabled !== true &&
        Number.isFinite(entry.remaining_fraction) && entry.remaining_fraction >= 0 && entry.remaining_fraction <= 1);
      if (!bucket) continue;
      const reset = typeof bucket.reset_time === 'string' &&
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(bucket.reset_time)
        ? Date.parse(bucket.reset_time) : NaN;
      const remainingPercent = bucket.remaining_fraction * 100;
      // An unstarted quota window uses the Unix epoch as a sentinel.
      return {
        usedPercent: 100 - remainingPercent,
        remainingPercent,
        resetDescription: '', ...resetFields(reset > 0 ? reset : null),
      };
    }
    return null;
  };
  const gemini = { session: window('gemini-5h'), weekly: window('gemini-weekly') };
  const claudeGpt = { session: window('3p-5h', 'claude-5h'), weekly: window('3p-weekly', 'claude-weekly') };
  const argon = { weekly: window('gemini-argon-wtu-weekly') };
  const groups = Object.fromEntries(Object.entries({ gemini, claudeGpt, argon })
    .filter(([, windows]) => Object.values(windows).some(Boolean)));
  if (!Object.keys(groups).length) return;
  return { provider: 'antigravity', status: 'ok', ...gemini, monthly: null, groups };
}

export function createAntigravityUsage({ executable = antigravityExecutable, exec = run, now = Date.now } = {}) {
  let cached, pending;
  return async () => {
    if (pending) return pending;
    if (cached && now() - cached.time < 5 * 60_000) return cached.value;
    pending = (async () => {
      const file = executable();
      if (!file) return;
      const { stdout } = await exec(file, ['usage', '--json'], {
        windowsHide: true, timeout: 8000, maxBuffer: 256 * 1024,
      });
      return parseAntigravityUsage(stdout);
    })().catch(() => undefined).then(value => {
      // Cache absence too, including missing CLI, malformed output and timeout.
      cached = { time: now(), value };
      return value;
    });
    try { return await pending; } finally { pending = null; }
  };
}

export const antigravityUsage = createAntigravityUsage();

// Expose usage windows, not Orca account/auth metadata or raw provider errors.
// A failed Codex fallback must not discard the other providers' successful data.
export async function collectUsage(rateLimits = {}, codexFallback = proxyUsage, antigravity) {
  const output = {};
  const window = value => {
    if (!value || !Number.isFinite(value.usedPercent) || value.usedPercent < 0) return null;
    const resetDescription = typeof value.resetDescription === 'string' && !value.resetDescription.includes('@') ? value.resetDescription : '';
    return { usedPercent: value.usedPercent, resetDescription, ...resetFields(value.resetsAt, resetDescription) };
  };
  // New model windows use reset epochs. Keep free-form bucket labels, metadata
  // and reset descriptions off the wire.
  const modelWindow = value => window({ usedPercent: value?.usedPercent, resetsAt: value?.resetsAt });
  for (const provider of ['claude', 'codex', 'cursor']) {
    const value = rateLimits?.[provider];
    output[provider] = {
      provider, status: value?.status === 'ok' ? 'ok' : 'unavailable',
      session: window(value?.session), weekly: window(value?.weekly), monthly: window(value?.monthly),
    };
  }
  const fable = rateLimits?.claude?.fableWeekly;
  if (output.claude.status === 'ok' && fable?.windowMinutes === 10080) {
    const weekly = modelWindow(fable);
    if (weekly) output.claude.fable = weekly;
  }
  const cursor = rateLimits?.cursor;
  if (output.cursor.status === 'ok' && Array.isArray(cursor.buckets)) {
    const groups = {};
    for (const [key, name] of [['cursorModels', 'Cursor Models'], ['otherModels', 'Other Models']]) {
      const monthly = modelWindow(cursor.buckets.find(bucket => bucket?.name === name && bucket.windowMinutes === 44640));
      if (monthly) groups[key] = { monthly };
    }
    if (Object.keys(groups).length) output.cursor.groups = groups;
  }
  if (antigravity) output.antigravity = antigravity;
  if (output.codex.status !== 'ok') {
    try {
      const value = await codexFallback();
      output.codex = { provider: 'codex', status: value?.status === 'ok' ? 'ok' : 'unavailable',
        session: window(value?.session), weekly: window(value?.weekly), monthly: window(value?.monthly) };
    }
    catch { output.codex = { provider: 'codex', status: 'error', error: 'Codex usage unavailable through the selected proxy. Check routing and Codex login.' }; }
  }
  return output;
}
