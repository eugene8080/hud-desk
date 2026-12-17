import test from 'node:test';
import assert from 'node:assert/strict';
import { activeMembers, maskEmail, memberEmails, testerDiff } from '../scripts/plus-testers.mjs';

const question = 'Your Even Realities account email';
const entry = address => ({ email: address, status: 'Active', invited_at: '2000-01-01' });

test('sync uses Even account answers verbatim, masks output and protects manual and allow-listed testers', () => {
  const members = [
    { subscription_message: `${question}: A.person@Example.com`, payer_email: 'billing@example.org' },
    { subscription_message: `${question}: existing@example.org` },
    { subscription_message: `${question}: existing@example.org` },
  ];
  const desired = memberEmails(members);
  const roster = ['existing@example.org', 'a.person@example.com', 'cancelled@example.org',
    'owner@example.org', 'manual@example.org', 'replaced@example.org'].map(entry);
  const owns = tester => !['manual@example.org', 'replaced@example.org', 'a.person@example.com'].includes(tester.email);
  assert.deepEqual(testerDiff(desired, roster, owns, new Set(['owner@example.org'])), {
    adds: ['A.person@Example.com'], removes: ['cancelled@example.org'],
  });
  assert.equal(maskEmail('a.person@example.com'), 'a***@e***.com');
  assert.equal(maskEmail('alice@sub.example.org'), 'a***@s***.org');
});

test('missing answers hold removals and a dedicated question field can supply the Even address', () => {
  const members = [
    { subscription_answers: { [question]: 'supporter@example.org' } },
    { payer_email: 'billing@example.org', subscription_message: 'A different answer' },
  ];
  const desired = memberEmails(members, 'subscription_answers');
  assert.equal(desired.missing, 1);
  assert.deepEqual(testerDiff(desired, [entry('previous@example.org')], () => true, new Set()), {
    adds: ['supporter@example.org'], removes: [],
  });
});

test('BMC pagination preserves the active filter and refuses repeated or incomplete records', async () => {
  const members = [{ subscription_id: 1 }, { subscription_id: 2 }];
  const fake = data => async (url, options) => {
    assert.equal(url.origin, 'https://developers.buymeacoffee.com');
    assert.equal(url.searchParams.get('status'), 'active');
    assert.equal(options.headers.Authorization, 'Bearer fixture-token');
    assert.equal(options.redirect, 'error');
    const page = Number(url.searchParams.get('page'));
    return { ok: true, json: async () => ({ data: [data[page - 1]], current_page: page, last_page: 2, total: 2 }) };
  };
  assert.deepEqual(await activeMembers('fixture-token', fake(members)), members);
  await assert.rejects(activeMembers('fixture-token', fake([members[0], members[0]])), /repeated memberships/);
  await assert.rejects(activeMembers('fixture-token', fake([members[0]])), /invalid or repeated memberships/);
});
