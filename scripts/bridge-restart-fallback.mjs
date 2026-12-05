// Decision helpers for scripts/restart-bridge.ps1 when the HUD Desk Bridge task
// starts but /healthz never answers (common when the user has more than one logon
// session and an Interactive task launches into a Down session). Pure functions:
// PowerShell and tests call these; nothing here starts or stops processes.
//
// CLI (pick one input; do not put JSON on a native argv under Windows PowerShell 5.1):
//   node scripts/bridge-restart-fallback.mjs --decide-env
//     reads HUD_DESK_BRIDGE_FALLBACK_JSON (used by restart-bridge.ps1)
//   node scripts/bridge-restart-fallback.mjs --decide-stdin
//     reads one JSON object from stdin
//   node scripts/bridge-restart-fallback.mjs --decide '<json>'
//     argv JSON for node tests only (powershell.exe 5.1 strips the quotes)
//   output: { fallback, reason, path } as one JSON line

import { fileURLToPath } from 'node:url';

/**
 * Parse `quser` text into { id, state, user } rows. Optional username keeps only
 * that account (case-insensitive; DOMAIN\user matches the bare user column).
 */
export function parseQuserSessions(text, username) {
  const want = username
    ? String(username).replace(/^.*\\/, '').toLowerCase()
    : null;
  const sessions = [];
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.replace(/^\s*>/, ' ').trim();
    if (!line || /^USERNAME\b/i.test(line)) continue;
    const match = line.match(/^(\S+).*?\s+(\d+)\s+(Active|Disc|Down|Connected|Listen|Idle)\b/i);
    if (!match) continue;
    const user = match[1];
    if (want && user.replace(/^.*\\/, '').toLowerCase() !== want) continue;
    sessions.push({ user, id: Number(match[2]), state: match[3] });
  }
  return sessions;
}

/** Human reason when more than one session exists; otherwise null. */
export function multiSessionReason(sessions) {
  const list = Array.isArray(sessions) ? sessions : [];
  if (list.length <= 1) return null;
  const parts = list.map(s => {
    const id = s.id ?? s.Id ?? '?';
    const state = s.state ?? s.State ?? 'unknown';
    return `session ${id} ${state}`;
  });
  return `more than one logon session (${parts.join(', ')}); an Interactive task often starts in another session`;
}

/**
 * Whether restart-bridge should start the task's command in the current session.
 * Only when health failed and nothing is listening / supervising (no duplicate).
 */
export function shouldFallbackToCurrentSession({ healthy, bridgeDown }) {
  return healthy !== true && bridgeDown === true;
}

/** Label printed after a successful start: 'task' or 'this session (...reason...)'. */
export function startPathLabel({ usedFallback, reason }) {
  if (!usedFallback) return 'task';
  const detail = reason && String(reason).trim()
    ? String(reason).trim()
    : 'the scheduled task reported start but nothing answered health in this session';
  return `this session (the task did not start it: ${detail})`;
}

/** One-shot plan for the PowerShell restart script. */
export function decideSessionFallback({ healthy, bridgeDown, sessions }) {
  const fallback = shouldFallbackToCurrentSession({ healthy, bridgeDown });
  if (!fallback) {
    return { fallback: false, reason: null, path: startPathLabel({ usedFallback: false }) };
  }
  const reason = multiSessionReason(sessions)
    || 'the scheduled task reported start but nothing answered health in this session';
  return { fallback: true, reason, path: startPathLabel({ usedFallback: true, reason }) };
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

async function main(argv) {
  let raw;
  if (argv.includes('--decide-env')) {
    raw = process.env.HUD_DESK_BRIDGE_FALLBACK_JSON;
    if (!raw) {
      console.error('HUD_DESK_BRIDGE_FALLBACK_JSON is empty');
      process.exit(2);
    }
  } else if (argv.includes('--decide-stdin')) {
    raw = await readStdin();
  } else {
    const flag = argv.indexOf('--decide');
    if (flag < 0 || !argv[flag + 1]) {
      console.error('usage: node bridge-restart-fallback.mjs --decide-env | --decide-stdin | --decide \'<json>\'');
      process.exit(2);
    }
    raw = argv[flag + 1];
  }
  let input;
  try {
    input = JSON.parse(raw);
  } catch (error) {
    console.error(`invalid JSON: ${error.message}`);
    process.exit(2);
  }
  process.stdout.write(`${JSON.stringify(decideSessionFallback(input))}\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === String(process.argv[1]).toLowerCase()) {
  main(process.argv.slice(2)).catch(error => {
    console.error(error.message || error);
    process.exit(2);
  });
}
