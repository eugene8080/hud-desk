import { spawnSync } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { evenHubCli, PLUS_PACKAGE_ID } from './plus-release.mjs';

const SUBSCRIPTIONS = 'https://developers.buymeacoffee.com/api/v1/subscriptions';
const QUESTION = 'Your Even Realities account email';
const MESSAGE_PREFIX = `${QUESTION}:`;
const STATUSES = new Set(['Invited', 'Active', 'Rejected', 'Expired']);
const email = value => typeof value === 'string' && value.length <= 200
  && /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value);

export function maskEmail(address) {
  const [local, domain] = address.split('@');
  const parts = domain.split('.');
  return `${local[0]}***@${parts[0][0]}***.${parts.at(-1)}`;
}

export function memberEmails(members, answerField) {
  const addresses = new Set();
  let missing = 0;
  for (const member of members) {
    const message = typeof member.subscription_message === 'string' ? member.subscription_message.trim() : '';
    const field = answerField ? member[answerField] : undefined;
    const raw = answerField
      ? (typeof field === 'string' ? field : field?.[QUESTION])
      : (message?.startsWith(MESSAGE_PREFIX) ? message.slice(MESSAGE_PREFIX.length) : undefined);
    const address = typeof raw === 'string' ? raw.trim() : '';
    if (email(address)) addresses.add(address);
    else missing++;
  }
  return { addresses, missing };
}

// Even Hub treats case variants as distinct. Ownership binds the exact address and invitation timestamp.
export function testerDiff({ addresses, missing }, roster, owns, allowlist) {
  const present = new Set(roster.map(tester => tester.email));
  return {
    adds: [...addresses].filter(address => !present.has(address)).sort(),
    removes: missing ? [] : roster.filter(tester => !addresses.has(tester.email)
      && !allowlist.has(tester.email.toLowerCase()) && owns(tester)).map(tester => tester.email).sort(),
  };
}

export async function activeMembers(token, fetchPage = fetch) {
  const members = new Map();
  // Keep status=active on every request. The documented next-page URL omits that filter.
  let total;
  let lastPage;
  for (let page = 1; ; page++) {
    const url = new URL(SUBSCRIPTIONS);
    url.searchParams.set('status', 'active');
    url.searchParams.set('page', String(page));
    let result;
    try {
      const response = await fetchPage(url, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        redirect: 'error', signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new Error();
      result = await response.json();
    } catch {
      throw new Error('Could not read active Buy Me a Coffee memberships. Check the token and API availability.');
    }
    total ??= result?.total;
    lastPage ??= result?.last_page;
    if (!Array.isArray(result?.data) || result.current_page !== page
      || !Number.isSafeInteger(total) || total < 0 || result.total !== total
      || !Number.isSafeInteger(lastPage) || lastPage < page || result.last_page !== lastPage) {
      throw new Error('Buy Me a Coffee returned an incomplete or changing membership list. Retry the sync.');
    }
    for (const member of result.data) {
      const id = member?.subscription_id;
      if (!Number.isSafeInteger(id) || members.has(id)) {
        throw new Error('Buy Me a Coffee returned invalid or repeated memberships. Retry the sync.');
      }
      members.set(id, member);
    }
    if (page === lastPage) break;
  }
  if (total !== members.size) throw new Error('Buy Me a Coffee membership count changed. Retry the sync.');
  return [...members.values()];
}

function runEvenHub(action, address) {
  const env = { ...process.env };
  delete env.BMC_API_TOKEN;
  const args = [evenHubCli(), 'testers', ...(action ? [action] : []), '--package-id', PLUS_PACKAGE_ID, '--json'];
  // The address is input from a membership answer. End option parsing before passing it.
  if (action) args.push('--', address);
  // Feed the CLI's arguments over stdin so Windows process-creation logs contain no addresses.
  const entrypoint = `
    import { readFileSync } from 'node:fs';
    import { pathToFileURL } from 'node:url';
    const args = JSON.parse(readFileSync(0, 'utf8'));
    process.argv = [process.execPath, ...args];
    process.execArgv = [];
    await import(pathToFileURL(args[0]).href);
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '--eval', entrypoint], {
    env, input: JSON.stringify(args), encoding: 'utf8', timeout: 60_000, maxBuffer: 8 * 1024 * 1024,
  });
  // CLI stdout/stderr and spawn errors may contain unmasked addresses.
  let reply;
  try { reply = JSON.parse(result.stdout); } catch { /* Report a fixed message below. */ }
  if (result.status !== 0 || reply?.ok !== true) {
    const exit = Number.isInteger(result.status) ? ` (exit ${result.status})` : '';
    throw new Error(`Even Hub tester request failed${exit}. Check login, app ownership and invitation limits, then rerun the dry run.`);
  }
  return reply;
}

function readRoster() {
  const { package_id, testers, total } = runEvenHub();
  if (package_id !== PLUS_PACKAGE_ID || !Array.isArray(testers) || total !== testers.length
    || !testers.every(t => email(t?.email) && STATUSES.has(t.status))
    || new Set(testers.map(t => t.email)).size !== total) {
    throw new Error('Even Hub returned an unexpected or incomplete HUD Desk+ tester roster.');
  }
  return testers;
}

function readAllowlist(file) {
  const entries = existsSync(file)
    ? readFileSync(file, 'utf8').split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#'))
    : [];
  if (!entries.every(email)) throw new Error('The local HUD Desk+ allow-list contains an invalid address.');
  return new Set(entries.map(address => address.toLowerCase()));
}

function readLedger(file) {
  if (!existsSync(file)) return { key: randomBytes(32).toString('hex'), added: {} };
  let ledger;
  try { ledger = JSON.parse(readFileSync(file, 'utf8')); } catch { /* Validate below. */ }
  const digest = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
  if (!digest(ledger?.key) || !ledger.added || typeof ledger.added !== 'object' || Array.isArray(ledger.added)
    || !Object.entries(ledger.added).every(([key, value]) => digest(key) && digest(value))) {
    throw new Error('The local HUD Desk+ tester ledger is invalid.');
  }
  return ledger;
}

async function syncTesters({ apply, directory, token, answerField }) {
  const file = join(directory, 'testers.json');
  const ledger = readLedger(file);
  const digest = value => createHmac('sha256', Buffer.from(ledger.key, 'hex')).update(value).digest('hex');
  const owns = tester => typeof tester.invited_at === 'string' && tester.invited_at !== ''
    && ledger.added[digest(tester.email)] === digest(tester.invited_at);
  const save = () => {
    const temporary = `${file}.tmp`;
    writeFileSync(temporary, JSON.stringify(ledger) + '\n', { mode: 0o600 });
    renameSync(temporary, file);
  };
  const allowlist = readAllowlist(join(directory, 'allowlist.txt'));
  const members = await activeMembers(token);
  const desired = memberEmails(members, answerField);
  const roster = readRoster();
  const { adds, removes } = testerDiff(desired, roster, owns, allowlist);
  console.log(`${apply ? 'Apply' : 'Dry run'} · ${members.length} active memberships · ${desired.addresses.size} distinct answers · ${roster.length} testers`);
  if (desired.missing) console.log(`${desired.missing} active memberships have missing or invalid answers. Removals are on hold.`);
  console.log(`Add ${adds.length}, remove ${removes.length}.`);
  for (const address of adds) console.log(`Add ${maskEmail(address)}`);
  for (const address of removes) console.log(`Remove ${maskEmail(address)}`);
  if (!apply) return;

  for (const address of adds) {
    const result = runEvenHub('add', address);
    if (!Array.isArray(result.invited) || !result.invited.includes(address)) continue;
    const invited = readRoster().find(tester => tester.email === address);
    if (!invited?.invited_at || typeof invited.invited_at !== 'string') {
      throw new Error(`Invitation submitted for ${maskEmail(address)} but its ownership could not be recorded.`);
    }
    ledger.added[digest(address)] = digest(invited.invited_at);
    save();
  }
  for (const address of removes) {
    if (!readRoster().some(tester => tester.email === address && owns(tester))) continue;
    runEvenHub('rm', address);
    delete ledger.added[digest(address)];
    save();
  }
}

async function main(args) {
  if (args.length && (args.length !== 1 || args[0] !== '--apply')) {
    throw new Error('Use npm run plus:testers for a dry run or npm run plus:testers -- --apply to change the roster.');
  }
  const token = process.env.BMC_API_TOKEN?.trim();
  if (!token) throw new Error('Set BMC_API_TOKEN in this process environment.');
  const answerField = process.env.BMC_EVEN_EMAIL_ANSWER_FIELD?.trim();
  if (answerField && (!/^[a-z][a-z_]*$/.test(answerField) || !/(^|_)(answers?|questions?)(_|$)/.test(answerField))) {
    throw new Error('BMC_EVEN_EMAIL_ANSWER_FIELD must name the dedicated subscription answer field.');
  }
  const directory = join(process.env.LOCALAPPDATA || join(homedir(), '.local', 'state'), 'HudDesk', 'plus');
  const options = { apply: args.length > 0, directory, token, answerField };
  if (!options.apply) return syncTesters(options);

  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const lock = join(directory, 'sync.lock');
  if (existsSync(lock)) throw new Error('HUD Desk+ tester sync is locked. See docs/supporters.md.');
  const handle = openSync(lock, 'wx', 0o600);
  try {
    await syncTesters(options);
  } finally {
    closeSync(handle);
    unlinkSync(lock);
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main(process.argv.slice(2)).catch(error => {
    // Unexpected I/O errors can carry raw paths or input. Keep the operational output private.
    console.error(error.code ? 'Could not access local HUD Desk+ sync files or the Even Hub CLI.' : error.message);
    process.exitCode = 1;
  });
}
