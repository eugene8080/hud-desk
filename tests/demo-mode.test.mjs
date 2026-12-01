// Demo mode keeps the pairing (Eugene, 2026-12-01, beta 1.0.146: the 'Try the demo' button cleared his
// pairing code and bridge address). app/src/demo-mode.ts against a Map that stands in for the Even
// app's phone storage. Synthetic values only.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';

const demo = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/demo-mode.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: demo, JSON });

// The SDK returns '' for a key never set.
function store(initial = {}) {
  const map = new Map(Object.entries(initial));
  const writes = [];
  return {
    map, writes,
    get: async key => map.get(key) ?? '',
    set: async (key, value) => { writes.push([key, value]); map.set(key, value); return true; },
  };
}

// Codes and addresses with characters a careless copy would change: quotes, backslashes, spaces at the
// ends, non-ASCII, a line break, JSON-looking text.
const ODD = [
  { code: 'eho3.aHR0cHM6Ly9wYy5leGFtcGxlLnRlc3Q6ODQ0Mw.tok_-123', origin: 'https://pc.example.test:8443' },
  { code: 'eho2.' + 'A'.repeat(42) + 'Q.' + 'B'.repeat(42) + 'g', origin: '' },
  { code: ' eho1.topic.token ', origin: 'https://ünïcode.example.test' },
  { code: 'a"b\\c\'d\n{"v":1}', origin: '\\\\server\\"x"' },
  { code: '', origin: '' },
];

test('a delayed demo preference write stays in demo after exit, with Appearance shared', async () => {
  const physical = store({ code: 'eho1.fixture.code', 'mail-labels': '["fixture:INBOX"]', 'phone-theme': 'dark' });
  const real = demo.preferenceStore(physical, false);
  await demo.enterDemo(physical);
  const samples = demo.preferenceStore(physical, true);
  assert.equal(await samples.get('mail-labels'), '');
  assert.equal(await samples.get('phone-theme'), 'dark');
  await samples.set('phone-theme', 'light');
  await demo.leaveDemo(physical);
  await samples.set('mail-labels', '["home:INBOX"]');
  assert.equal(await real.get('mail-labels'), '["fixture:INBOX"]');
  assert.equal(await real.get('phone-theme'), 'light');
  assert.equal(await samples.get('mail-labels'), '["home:INBOX"]');
});

test('on, then off: the code and the address come back byte for byte and the slot is cleared', async () => {
  for (const pairing of ODD) {
    const s = store({ code: pairing.code, 'bridge-origin': pairing.origin });
    assert.equal(await demo.enterDemo(s), 'entered');
    assert.equal(s.map.get('code'), 'demo');
    assert.equal(s.map.get('bridge-origin'), pairing.origin, 'the address is not touched while demo is on');
    assert.deepEqual({ ...await demo.readSlot(s) }, pairing);
    // The slot is written (and read back) before the code changes.
    assert.deepEqual(s.writes.map(([key]) => key), ['demo-saved-pairing', 'code']);
    assert.equal(await demo.leaveDemo(s), 'restored');
    assert.equal(s.map.get('code'), pairing.code);
    assert.equal(s.map.get('bridge-origin'), pairing.origin);
    assert.equal(Buffer.compare(Buffer.from(s.map.get('code')), Buffer.from(pairing.code)), 0);
    assert.equal(s.map.get('demo-saved-pairing'), '', 'cleared after the restore');
    assert.equal(await demo.inDemo(s), false);
  }
});

test('on twice keeps the first slot; off when demo is not on does nothing', async () => {
  const s = store({ code: 'eho1.first.code', 'bridge-origin': 'https://a.example.test' });
  await demo.enterDemo(s);
  const slot = s.map.get('demo-saved-pairing');
  assert.equal(await demo.enterDemo(s), 'already');
  assert.equal(s.map.get('demo-saved-pairing'), slot);
  await demo.leaveDemo(s);
  const writes = s.writes.length;
  assert.equal(await demo.leaveDemo(s), 'not-demo');
  assert.equal(s.writes.length, writes);
});

test('a slot that does not read back stops the switch before the code is replaced', async () => {
  const s = store({ code: 'eho1.keep.me', 'bridge-origin': 'https://a.example.test' });
  const lossy = { ...s, set: async (key, value) => s.set(key, key === 'demo-saved-pairing' ? value.slice(0, 5) : value) };
  await assert.rejects(demo.enterDemo(lossy), /could not be saved/);
  assert.equal(s.map.get('code'), 'eho1.keep.me');
});

test('a restore that does not read back keeps the slot (Off can be tried again)', async () => {
  const s = store({ code: 'eho1.keep.me', 'bridge-origin': 'https://a.example.test' });
  await demo.enterDemo(s);
  const slot = s.map.get('demo-saved-pairing');
  const failing = { ...s, set: async (key, value) => s.set(key, key === 'code' ? 'demo' : value) };
  await assert.rejects(demo.leaveDemo(failing), /could not be restored/);
  assert.equal(s.map.get('demo-saved-pairing'), slot);
  assert.equal(await demo.leaveDemo(s), 'restored');
  assert.equal(s.map.get('code'), 'eho1.keep.me');
});

test('Save and reconnect while demo is on: the typed pairing replaces the kept one, only then', async () => {
  const s = store({ code: 'eho1.old.code', 'bridge-origin': 'https://old.example.test' });
  await demo.enterDemo(s);
  assert.equal(await demo.leaveDemo(s, { code: 'eho1.new.code', origin: '' }), 'replaced');
  assert.equal(s.map.get('code'), 'eho1.new.code');
  assert.equal(s.map.get('bridge-origin'), '');
  assert.equal(s.map.get('demo-saved-pairing'), '');
  // The demo code itself is never written back as a pairing.
  await demo.enterDemo(s);
  await assert.rejects(demo.leaveDemo(s, { code: 'demo', origin: '' }), /not a pairing/);
  assert.equal(s.map.get('code'), 'demo');
});

test('an older version\'s demo (no slot): Off clears the code, keeps the address, reports no-slot', async () => {
  const s = store({ code: 'demo', 'bridge-origin': 'https://kept.example.test' });
  assert.equal(await demo.readSlot(s), null);
  assert.equal(await demo.leaveDemo(s), 'no-slot');
  assert.equal(s.map.get('code'), '');
  assert.equal(s.map.get('bridge-origin'), 'https://kept.example.test');
});

test('slots that are not version 1 JSON, or hold the demo code, are not restored', () => {
  for (const text of ['', 'eho1.a.b', '{}', '{"v":2,"code":"x","origin":""}', '{"v":1,"code":1,"origin":""}', '{"v":1,"code":"demo","origin":""}', 'null', '[1]']) {
    assert.equal(demo.decodeSlot(text), null, text);
  }
  assert.deepEqual({ ...demo.decodeSlot(demo.encodeSlot({ code: 'x', origin: 'y' })) }, { code: 'x', origin: 'y' });
});
