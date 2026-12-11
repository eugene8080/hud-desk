import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeUsage, collectUsage } from '../bridge/usage.mjs';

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
      status: 'ok', ...account, monthly: { usedPercent: 40, resetsAt },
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
  assert.equal(usage.cursor.monthly.usedPercent, 40);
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

test('Antigravity publishes both model pools and Gemini aliases with no account data', async () => {
  const resetsAt = Date.UTC(2026, 11, 11, 12);
  const account = { accountId: 'invented-account-id', email: 'fixture@example.com' };
  const bucket = (group, windowMinutes, usedPercent, reset) => ({
    group, windowMinutes, usedPercent, resetsAt: reset,
    name: account.email, windowName: account.accountId, resetDescription: account.email, ...account,
  });
  const output = await collectUsage({
    codex: { status: 'ok' },
    antigravity: { status: 'ok', ...account, usageMetadata: account,
      session: { usedPercent: 11, resetsAt, resetDescription: account.email },
      buckets: [
        bucket('Claude and GPT models', 10080, 0, null),
        bucket('Gemini Models', 10080, 58, resetsAt),
        bucket('Claude and GPT models', 300, 23, resetsAt),
        bucket(account.email, 300, 99, resetsAt),
      ],
    },
    antigravityTarget: account, antigravityAccounts: [account],
  });
  assert.deepEqual(Object.keys(output), ['claude', 'codex', 'cursor', 'antigravity']);
  const { session, weekly, groups, monthly } = output.antigravity;
  assert.equal(monthly, null);
  assert.deepEqual(groups.gemini, { session, weekly });
  assert.equal(session.usedPercent, 11);
  assert.equal(weekly.usedPercent, 58);
  assert.equal(session.resetsAt, resetsAt);
  assert.equal(groups.claudeGpt.session.usedPercent, 23);
  assert.deepEqual(groups.claudeGpt.weekly, { usedPercent: 0, resetsAt: null, resetDescription: '', computerResetDescription: '' });
  assert.doesNotMatch(JSON.stringify(output), /invented-account-id|fixture@example\.com|usageMetadata|accountId/);
});

test('Antigravity keeps the provider windows when Orca supplies only Gemini', async () => {
  const output = await collectUsage({ codex: { status: 'ok' }, antigravity: {
    status: 'ok', buckets: [{ group: 'Gemini Models', windowMinutes: 300, usedPercent: 33 }],
    weekly: { usedPercent: 41 },
  } });
  assert.equal(output.antigravity.session.usedPercent, 33);
  assert.equal(output.antigravity.weekly.usedPercent, 41);
  assert.equal(output.antigravity.groups, undefined);
});

test('Antigravity is unavailable for an error record or older Orca with no record', async () => {
  const limits = { codex: { status: 'ok' } };
  const missing = (await collectUsage(limits)).antigravity;
  const failed = (await collectUsage({ ...limits, antigravity: {
    status: 'error', error: 'fixture@example.com / invented-account-id',
    session: { usedPercent: 11 }, buckets: [{ group: 'Gemini Models', windowMinutes: 300, usedPercent: 12 }],
  } })).antigravity;
  assert.deepEqual(missing, { provider: 'antigravity', status: 'unavailable', session: null, weekly: null, monthly: null });
  assert.deepEqual(failed, missing);
  assert.doesNotMatch(JSON.stringify(failed), /fixture@example\.com|invented-account-id/);
});
