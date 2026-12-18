import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeUsage, collectUsage, createAntigravityUsage, parseAntigravityUsage } from '../bridge/usage.mjs';

// Public CLI format (usage --json); fixture account values and dates are invented.
const agyFixture = readFileSync(new URL('./fixtures/agy-usage.json', import.meta.url), 'utf8');

test('a weekly primary window is not incorrectly labelled as five-hour usage', () => {
  const usage = normalizeUsage({ rate_limit: { primary_window: {
    used_percent: 44, limit_window_seconds: 604800, reset_at: 3600,
  } } }, 0);
  assert.equal(usage.session, null);
  assert.equal(usage.weekly.usedPercent, 44);
  assert.equal(usage.weekly.resetDescription, 'resets in 1h');
});

test('both rate limit windows are mapped by duration regardless of order', () => {
  const usage = normalizeUsage({ rate_limit: {
    primary_window: { used_percent: 60, limit_window_seconds: 604800, reset_at: 172800 },
    secondary_window: { used_percent: 20, limit_window_seconds: 18000, reset_at: 3600 },
  } }, 0);
  assert.equal(usage.weekly.usedPercent, 60);
  assert.equal(usage.session.usedPercent, 20);
  assert.equal(usage.weekly.resetDescription, 'resets in 2d 0h');
  assert.throws(() => normalizeUsage({}), /no supported usage windows/);
});


test('usage retains Claude and Cursor windows and excludes account metadata', async () => {
  let fallbackCalls = 0;
  const usage = await collectUsage({
    codex: { provider: 'codex', status: 'ok', weekly: { usedPercent: 63, resetDescription: 'Thursday' } },
    claude: { provider: 'claude', status: 'ok', session: { usedPercent: 3, resetDescription: '9:50 AM' }, weekly: { usedPercent: 2, resetDescription: '1:00 PM' }, usageMetadata: { authProvenance: 'private' } },
    cursor: { provider: 'cursor', status: 'ok', monthly: { usedPercent: 2.02, resetDescription: 'Nov 5' }, planType: 'pro' },
  }, async () => { fallbackCalls++; });
  assert.equal(fallbackCalls, 0);
  assert.equal(usage.claude.session.usedPercent, 3);
  assert.equal(usage.claude.weekly.usedPercent, 2);
  assert.equal(usage.cursor.monthly.usedPercent, 2.02);
  assert.equal(usage.cursor.session, null);
  assert.equal(usage.claude.fable, undefined);
  assert.equal(usage.cursor.groups, undefined);
  assert.equal(usage.claude.usageMetadata, undefined);
  assert.equal(usage.cursor.planType, undefined);
});

test('Claude Fable and Cursor model pools are additive, allowlisted windows without account data', async () => {
  const resetsAt = Date.UTC(2026, 11, 14, 12);
  const account = { accountId: 'invented-account-id', email: 'fixture@example.com' };
  const window = (usedPercent, windowMinutes, reset = resetsAt) => ({
    usedPercent, windowMinutes, resetsAt: reset, resetDescription: account.email, ...account,
  });
  const usage = await collectUsage({
    codex: { status: 'ok' },
    claude: { status: 'ok', ...account, weekly: { usedPercent: 35 }, fableWeekly: window(16, 10080) },
    cursor: {
      status: 'ok', ...account, monthly: { usedPercent: 40, resetsAt, resetDescription: account.email },
      buckets: [
        { name: 'Cursor Models', ...window(99, 300) },
        { name: account.accountId, ...window(85, 44640) },
        { name: 'Other Models', ...window(0, 44640, null) },
        { name: 'Cursor Models', ...window(41, 44640) },
      ],
    },
  });
  const expected = usedPercent => ({
    usedPercent, resetsAt, resetDescription: '', computerResetDescription: usage.cursor.monthly.computerResetDescription,
  });
  assert.equal(usage.claude.weekly.usedPercent, 35);
  assert.deepEqual(usage.claude.fable, expected(16));
  assert.deepEqual(usage.cursor.monthly, expected(40));
  assert.deepEqual(usage.cursor.groups, {
    cursorModels: { monthly: expected(41) },
    otherModels: { monthly: { usedPercent: 0, resetsAt: null, resetDescription: '', computerResetDescription: '' } },
  });
  assert.doesNotMatch(JSON.stringify(usage), /invented-account-id|fixture@example\.com|accountId|email/);
});

test('unsupported and unavailable model windows are omitted independently', async () => {
  const limits = {
    codex: { status: 'ok' },
    claude: { status: 'ok', fableWeekly: { usedPercent: 15, windowMinutes: 300 } },
    cursor: { status: 'ok', monthly: { usedPercent: 36 }, buckets: [
      { name: 'Cursor Models', usedPercent: -1, windowMinutes: 44640 },
      { name: 'Other Models', usedPercent: 3, windowMinutes: 44640 },
    ] },
  };
  const usage = await collectUsage(limits);
  assert.equal(usage.claude.fable, undefined);
  assert.equal(usage.cursor.groups.cursorModels, undefined);
  assert.equal(usage.cursor.groups.otherModels.monthly.usedPercent, 3);
  const unavailable = await collectUsage({
    ...limits,
    claude: { status: 'error', fableWeekly: { usedPercent: 15, windowMinutes: 10080 } },
    cursor: { ...limits.cursor, status: 'error' },
  });
  assert.equal(unavailable.claude.fable, undefined);
  assert.equal(unavailable.cursor.groups, undefined);
});

test('Codex fallback success or failure never removes other provider usage', async () => {
  const limits = { claude: { status: 'ok', session: { usedPercent: 4 } }, cursor: { status: 'ok', monthly: { usedPercent: 12 } } };
  const recovered = await collectUsage(limits, async () => ({ provider: 'codex', status: 'ok', weekly: { usedPercent: 60 } }));
  assert.equal(recovered.codex.weekly.usedPercent, 60);
  assert.equal(recovered.claude.session.usedPercent, 4);
  const failed = await collectUsage(limits, async () => { throw new Error('private auth/error body'); });
  assert.equal(failed.codex.status, 'error');
  assert.equal(failed.cursor.monthly.usedPercent, 12);
  assert.equal(failed.claude.status, 'ok');
  assert.ok(!JSON.stringify(failed).includes('private auth'));
});

test('provider reset instants survive sanitizing and computer labels use the bridge time zone', async () => {
  const resetsAt = Date.UTC(2026, 10, 5, 8, 12);
  const limits = Object.fromEntries(['codex', 'claude', 'cursor'].map(provider => [provider, {
    status: 'ok', weekly: { usedPercent: 42, resetsAt, resetDescription: 'Original label', privateAccount: 'hidden' },
  }]));
  const result = await collectUsage(limits);
  const expected = new Intl.DateTimeFormat('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).format(resetsAt).replace(',', '');
  for (const provider of Object.keys(limits)) {
    assert.equal(result[provider].weekly.resetsAt, resetsAt);
    assert.equal(result[provider].weekly.computerResetDescription, expected);
    assert.equal(result[provider].weekly.privateAccount, undefined);
  }
  const fallback = normalizeUsage({ rate_limit: { primary_window: { used_percent: 10, limit_window_seconds: 604800, reset_at: resetsAt / 1000 } } });
  assert.equal(fallback.weekly.resetsAt, resetsAt);
  const recovered = await collectUsage({}, async () => ({ ...fallback, account: 'hidden' }));
  assert.equal(recovered.codex.weekly.resetsAt, resetsAt);
  assert.equal(recovered.codex.account, undefined);
});

test('agy quota uses precise remaining percentages, Gemini aliases and optional ISO resets', async () => {
  const agy = parseAntigravityUsage(agyFixture);
  const { antigravity } = await collectUsage({ codex: { status: 'ok' } }, undefined, agy);
  const { session, weekly, groups } = antigravity;
  assert.deepEqual(groups.gemini, { session, weekly });
  assert.equal(session.remainingPercent, 92);
  assert.equal(weekly.remainingPercent, 74.25);
  assert.equal(weekly.usedPercent, 25.75);
  assert.equal(weekly.resetsAt, Date.UTC(2026, 11, 29, 7, 15, 31));
  assert.equal(groups.claudeGpt.weekly.remainingPercent, 0);
  assert.equal(groups.claudeGpt.weekly.resetsAt, Date.UTC(2026, 11, 29, 11, 11, 5));
  assert.deepEqual(groups.claudeGpt.session, {
    usedPercent: 0, remainingPercent: 100, resetsAt: null, resetDescription: '', computerResetDescription: '',
  });
});

test('agy quota ignores disabled and unknown buckets and keeps valid windows with malformed resets', () => {
  const input = JSON.parse(agyFixture);
  const privateValue = 'fixture@example.com';
  input.response = privateValue;
  input.command.data.groups = [null, { name: privateValue, buckets: [
    null,
    { id: 'gemini-5h', remaining_fraction: 1, disabled: true },
    { id: 'gemini-weekly', remaining_fraction: 2 },
    { id: privateValue, remaining_fraction: 0 },
    { id: 'claude-5h', remaining_fraction: 0.5, reset_time: privateValue },
    { id: 'gemini-argon-wtu-weekly', remaining_fraction: 0.25 },
  ] }];
  const result = parseAntigravityUsage(JSON.stringify(input));
  assert.equal(result.session, null);
  assert.equal(result.weekly, null);
  assert.equal(result.groups.gemini, undefined);
  assert.equal(result.groups.claudeGpt.session.remainingPercent, 50);
  assert.equal(result.groups.claudeGpt.session.resetsAt, null);
  assert.equal(result.groups.argon.weekly.remainingPercent, 25);
  assert.doesNotMatch(JSON.stringify(result), /fixture@example\.com/);
});

test('agy usage runs once for concurrent reads and refreshes after five minutes', async () => {
  let calls = 0, clock = 0, finish;
  const read = createAntigravityUsage({ now: () => clock, executable: () => 'agy-fixture',
    exec: async (file, args, options) => {
      calls++;
      assert.equal(file, 'agy-fixture');
      assert.deepEqual(args, ['usage', '--json']);
      assert.equal(options.timeout, 8000);
      if (calls === 1) await new Promise(resolve => { finish = resolve; });
      return { stdout: agyFixture };
    },
  });
  const pending = [read(), read()];
  assert.equal(calls, 1);
  finish();
  const [first, second] = await Promise.all(pending);
  assert.ok(first);
  assert.equal(first, second);
  clock = 299_999;
  assert.equal(await read(), first);
  clock++;
  assert.deepEqual(await read(), first);
  assert.equal(calls, 2);
});

test('agy usage caches missing CLI and failed reads, and omits the provider independently of Orca', async () => {
  let probes = 0, calls = 0, clock = 0;
  const read = createAntigravityUsage({ now: () => clock, executable: () => ++probes === 1 ? null : 'agy-fixture',
    exec: async () => {
      if (++calls === 1) throw new Error('timeout: fixture@example.com');
      if (calls === 2) return { stdout: 'invalid output' };
      return { stdout: agyFixture };
    },
  });
  const limits = { codex: { status: 'ok' }, cursor: { status: 'ok', monthly: { usedPercent: 60 } },
    antigravity: { status: 'ok', session: { usedPercent: 28 } } };
  for (let interval = 0; interval < 3; interval++) {
    clock = 300_000 * interval;
    const absent = await read();
    assert.equal(absent, undefined);
    assert.equal(await read(), undefined);
    const output = await collectUsage(limits, undefined, absent);
    assert.equal(output.antigravity, undefined);
    assert.equal(output.cursor.monthly.usedPercent, 60);
    assert.equal(probes, interval + 1);
    assert.equal(calls, interval);
  }
  clock = 900_000;
  assert.equal((await read()).provider, 'antigravity');
});
