// Run on a fresh isolated Hermes fixture preview, with Coding open at row 0.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9902}`;
const fixture = `http://127.0.0.1:${process.env.ORCA_GLASS_SIM_PORT || 8795}`;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const json = async url => { const r = await fetch(url); assert.ok(r.ok); return r.json(); };
const input = async action => {
  const r = await fetch(`${sim}/api/input`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action }) });
  assert.ok(r.ok); await wait(350);
};
let since = 0;
const calls = async () => (await json(`${sim}/api/console`)).entries.filter(e => e.id > since && e.message.startsWith('Native call ')).map(e => JSON.parse(e.message.slice(12)));
const page = async () => (await calls()).filter(c => c.method === 'rebuildPageContainer' &&
  c.data.textObject?.some(t => t.containerName === 'body')).at(-1)?.data;
const contents = (view, name) => view?.textObject?.find(c => c.containerName === name)?.content ?? '';
const rows = async () => contents(await page(), 'body').split('\n').map(row => row.replace(/^[> ] /, '').trim());
const readerContains = async text => (await calls()).some(call =>
  call.data?.textObject?.some(c => c.content?.replace(/\s+/g, ' ').includes(text))
    || call.data?.content?.replace(/\s+/g, ' ').includes(text));
const out = '.local/hermes-filter-preview';
await mkdir(out, { recursive: true });
const snap = async name => {
  const r = await fetch(`${sim}/api/screenshot/glasses`); assert.ok(r.ok);
  await writeFile(`${out}/${name}.png`, Buffer.from(await r.arrayBuffer()));
};
const initial = await json(`${fixture}/__fixture`);
assert.equal(initial.threads.filter(t => t.agent === 'hermes').length, 7);
const originalThreads = initial.threads.filter(t => t.handle !== 'fixture-cursor');
assert.equal(originalThreads.length, 9);
assert.match(contents(await page(), 'body'), /Codex regression row/, 'Use the isolated Hermes simulator, with Coding open');
// Keep the adapter's synthetic handles and add examples of each workspace section.
const threads = originalThreads.map((thread, i) => i === 3
  ? { ...thread, workspaceId: 'hermes-bot:fixture', workspaceLabel: 'Research Bot', hermesGroup: 'bot' }
  : i === 4 ? { ...thread, workspaceId: 'hermes-job:fixture', workspaceLabel: 'Morning digest', hermesGroup: 'job' } : thread);
threads.push({ handle: 'fixture-cursor', title: 'Cursor regression row', agent: 'cursor', state: 'idle',
  workspaceId: 'fixture-orca', workspaceName: 'Orca fixture', workspaceLabel: 'Orca fixture' });
const prepared = await fetch(`${fixture}/__fixture`, { method: 'POST', body: JSON.stringify({ threads, workspaces: [
  { id: 'fixture-orca', name: 'Orca fixture', lastActivityAt: 123 },
  { id: 'fixture-other', name: 'Other project' },
] }) });
assert.ok(prepared.ok);
since = Math.max(0, ...(await json(`${sim}/api/console`)).entries.map(e => e.id));
await input('down');
await input('click');
const agents = ['Sessions: [All] Orca Panes Unattached', 'Sort: [Recent] Agent activity', 'All agents ✓', 'Claude', 'Codex', 'Cursor', 'Hermes Agent'];
assert.deepEqual(await rows(), agents);
await snap('agent-filter');
await input('double_click');
assert.match(contents(await page(), 'menu-count'), /1-7 of 10/);
await input('down');
await input('click');
assert.deepEqual((await rows()).slice(3), [
  'Recent workspaces', '[ ] Orca fixture', 'Other workspaces', '[ ] Other project', 'Bots', '[ ] Research Bot',
]);
await snap('all-agents-workspaces-1');
// Move from Done through the selectable rows on page one, then capture the remaining sections.
for (let i = 0; i < 5; i++) await input('down');
assert.ok((await rows()).includes('Sessions'));
await snap('all-agents-workspaces-2');
for (let i = 0; i < 7; i++) await input('down');
assert.ok((await rows()).includes('Scheduled jobs'));
assert.ok((await rows()).includes('[ ] Morning digest'));
await snap('all-agents-workspaces-3');
await input('double_click');
await input('up');
await input('click');
assert.deepEqual(await rows(), agents);
for (let i = 0; i < 4; i++) await input('down');
await input('click');
const view = await page();
const body = contents(view, 'body');
assert.ok(!body.includes('regression row'));
assert.match(contents(view, 'menu-count'), /1-7 of 7/);
await snap('seven-hermes-sessions');
await input('down'); await input('down'); await input('down'); await input('click'); await wait(900);
assert.ok(JSON.stringify(await calls()).includes('This is a Hermes conversation using GPT synthetic'));
await snap('reader');
await input('long_press'); await wait(250); await input('long_press_release'); await wait(600);
assert.equal((await json(`${fixture}/__fixture`)).sends.length, initial.sends.length);
await snap('review-before-confirm');
await input('click'); await wait(1000);
const after = await json(`${fixture}/__fixture`);
assert.equal(after.sends.length, initial.sends.length + 1);
assert.equal(after.sends.at(-1).handle, initial.threads.find(t => t.agent === 'hermes').handle);
assert.equal(after.sends.at(-1).text, initial.transcript);
for (let i = 0; i < 16 && !await readerContains('Synthetic reply accepted for this exact Hermes profile/session.'); i++) await wait(250);
assert.ok(await readerContains('Synthetic reply accepted for this exact Hermes profile/session.'));
await snap('confirmed-synthetic-reply');
await input('double_click');
await snap('left-open-hermes-filter');
await writeFile(`${out}/native-calls.json`, JSON.stringify(await calls(), null, 2));
console.log('Native Hermes preview passed: agent order, combined workspaces, seven Hermes sessions, saved reading and one confirmed synthetic reply.');
