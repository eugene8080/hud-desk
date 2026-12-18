import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const modules = ['Coding', 'Email', 'Messaging', 'Reader', 'AI Chat', 'Markets', 'HUD home and menus', 'Phone Settings'];
const agents = ['claude', 'codex', 'cursor', 'antigravity'];
const floor = 10;
const cap = 4;
const validPercent = value => Number.isFinite(value) && value >= 0 && value <= 100;

async function readUsage(command, args) {
  try {
    const { stdout } = await run(command, args, { timeout: 25000, windowsHide: true });
    return JSON.parse(stdout);
  } catch {
    // Provider output and error objects may contain account details.
    return null;
  }
}

function left(row, period) {
  const used = row?.[period]?.usedPercent;
  return row?.status === 'ok' && validPercent(used) ? 100 - used : null;
}

function remaining(values) {
  return values.length && values.every(validPercent) ? Math.min(...values) : null;
}

async function getQuotas() {
  const [orca, agy] = await Promise.all([
    readUsage(process.env.ORCA_CLI_COMMAND || 'orca', ['account', 'list', '--json']),
    readUsage('agy', ['usage', '--json']),
  ]);
  const rates = orca?.result?.rateLimits;
  const gemini = typeof agy?.response === 'string'
    ? [...agy.response.matchAll(/^\s*Gemini Models[ \t]+(?:Weekly|Five Hour) Limit Remaining[ \t]+(\d+(?:\.\d+)?)%/gim)]
      .map(match => Number(match[1])) : [];
  return {
    claude: [left(rates?.claude, 'session'), left(rates?.claude, 'weekly')],
    codex: [left(rates?.codex, 'weekly')],
    cursor: [left(rates?.cursor, 'monthly')],
    antigravity: gemini,
  };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') {
    console.log('Usage: node scripts/bug-hunt/plan.mjs [--example]\nPrints a usage-based plan only. No workers are started.');
    return;
  }
  const example = args.length === 1 && args[0] === '--example';
  if (args.length && !example) throw new Error('Use --help for usage.');
  const quotas = example ? { claude: [85, 80], codex: [40], cursor: [20], antigravity: [8] } : await getQuotas();
  const split = agents.map(agent => ({ agent, buckets: quotas[agent], weight: remaining(quotas[agent]), modules: [] }));
  const deferred = [];
  for (const module of modules) {
    // Highest averages assigns each next unit proportionally while respecting the cap.
    const next = split.filter(row => row.weight >= floor && row.modules.length < cap)
      .sort((a, b) => b.weight / (b.modules.length + 1) - a.weight / (a.modules.length + 1))[0];
    if (next) next.modules.push(module);
    else deferred.push(module);
  }
  console.log(JSON.stringify({ split, deferred }, null, 2));
}

await main().catch(error => { console.error(error.message); process.exitCode = 1; });
