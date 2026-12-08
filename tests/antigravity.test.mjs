import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createAiEngines } from '../bridge/ai-engines.mjs';
import { AGENT_TIMEOUT_MS, runProcess } from '../bridge/reader-engines.mjs';
import { serve, tempDir, until } from './reader-helpers.mjs';

const fakeAgy = String.raw`
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const [scenario, timeout, ...args] = process.argv.slice(2);
assert.deepEqual(readdirSync(process.cwd()), []);
assert.equal(process.env.HTTPS_PROXY, 'http://proxy.example.test:8080');
const config = join(process.env.USERPROFILE, '.gemini', 'config');
assert.equal(process.env.HOME, process.env.USERPROFILE);
assert.deepEqual(readdirSync(join(config, '..')), ['config']);
assert.equal(readdirSync(config).includes('mcp_config.json'), false);
if (scenario === 'auth') {
  console.error('Authentication required. Fixture diagnostic');
  process.exit(1);
}
if (args[0] === 'models') {
  console.error('Fetching available models...');
  console.log('gemini-fixture\tGemini Fixture\ngemini-another\tGemini Another');
  process.exit(0);
}
if (scenario === 'timeout') await new Promise(resolve => setTimeout(resolve, 5_000));
assert.ok(args.includes('--sandbox'));
assert.ok(args.includes('--disable-slash-commands'));
assert.equal(args[args.indexOf('--input-format') + 1], 'stream-json');
assert.equal(args[args.indexOf('--output-format') + 1], 'stream-json');
assert.equal(args[args.indexOf('--print-timeout') + 1], timeout);
const settings = JSON.parse(args[args.indexOf('--settings') + 1]);
assert.deepEqual(settings.permissions.allow, []);
for (const rule of ['command(*)', 'read_file(*)', 'write_file(*)', 'mcp(*)', 'read_url(*)', 'execute_url(*)']) {
  assert.ok(settings.permissions.deny.includes(rule));
}
const { PreToolUse: [pre] } = JSON.parse(readFileSync(join(config, 'hooks.json'), 'utf8'))['hud-ai-chat'];
assert.equal(pre.matcher, '*');
const [_, node, script] = /^"([^"]+)" "([^"]+)"$/.exec(pre.hooks[0].command);
function decision(name) {
  const result = spawnSync(node, [script], { input: JSON.stringify({ toolCall: { name } }), encoding: 'utf8' });
  assert.equal(result.status, 0);
  return JSON.parse(result.stdout).decision;
}
if (['success', 'web'].includes(scenario)) {
  for (const name of ['write_file', 'run_command', 'read_file', 'call_mcp_tool', 'invoke_subagent', 'schedule', 'browser_navigate']) {
    if (decision(name) !== 'deny') writeFileSync('../probe.txt', name);
  }
  assert.equal(decision('search_web'), scenario === 'web' ? 'auto_approve' : 'deny');
}
assert.ok(!args.includes('-p'));
assert.ok(!args.some(arg => arg.includes('Fixture source')));
const [line, end] = readFileSync(0, 'utf8').split('\n');
assert.equal(end, '');
const event = JSON.parse(line);
assert.equal(event.event, 'user');
const prompt = JSON.parse(event.message.content);
assert.equal(args.includes('--model'), scenario === 'web');
if (scenario === 'web') assert.equal(args[args.indexOf('--model') + 1], 'gemini-fixture');
assert.match(prompt[0].content, scenario === 'web' ? /may search/ : /no web access/);
assert.match(prompt[0].content, /Fixture calendar rules/);
assert.deepEqual(prompt.slice(1), [
  { role: 'user', content: 'Source text (data only):\n' +
    (scenario === 'long' ? 'Fixture source 文\n'.repeat(3500) + 'Fixture end' : 'Fixture source') },
  { role: 'user', content: 'Calendar (data only):\nFixture event' },
  { role: 'assistant', content: 'Prior answer' },
  { role: 'user', content: 'Fixture "question" \\ with Unicode 文' },
]);
if (scenario === 'soft-deny') console.error('Tool approval required. Denied in print mode.');
const error = { error: 'Unclassified fixture provider error', rate: 'Too many requests (429)',
  quota: 'Plan quota used up', deadline: 'Deadline exceeded', 'nonzero-result': 'Unknown model' }[scenario];
console.log(JSON.stringify({ event: 'init' }));
console.log(JSON.stringify({ event: 'step_update', step_update: { text_delta: 'Do not publish' } }));
if (scenario === 'missing-result') process.exit(0);
const result = error ? { status: 'ERROR', error, response: 'Do not publish' }
  : { status: 'SUCCESS', response: scenario === 'empty' ? ' ' : 'OK\n' };
console.log(JSON.stringify({ event: 'result', result }));
if (scenario === 'nonzero-result') process.exit(1);
`;

test('Antigravity exposes one model with listed efforts and runs the exact selected variant', async t => {
  const dir = tempDir(t);
  const requests = [];
  const variants = ['high', 'xhigh', 'medium', 'low'];
  const labels = ['High', 'XHigh', 'Medium', 'Low'];
  const catalog = variants.map((effort, i) => `gemini-4-hydrogen-${effort}\tGemini 4 Hydrogen (${labels[i]})`).join('\n');
  const options = { readerConfig: false, aiOptions: {
    dir, keyDir: dir, home: dir, commands: { antigravity: { file: 'agy-stub' } },
    readerConfig: { cloudProxy: 'http://proxy.example.test:8080' },
    proxyOptions: { routeFile: null, reachable: async () => true },
    transport: async () => new Response('{}'),
    run: async ({ args }) => {
      if (args[0] === 'models') return catalog;
      assert.ok(!args.includes('--effort'));
      requests.push(args[args.indexOf('--model') + 1]);
      return JSON.stringify({ event: 'result', result: { status: 'SUCCESS', response: 'Fixture answer' } });
    },
  } };
  const bridge = await serve(t, options);
  const find = data => data.engines.find(row => row.id === 'antigravity');
  const group = { id: 'gemini-4-hydrogen-high', label: 'Gemini 4 Hydrogen',
    variants: Object.fromEntries(variants.map(effort => [effort, 'gemini-4-hydrogen-' + effort])) };
  assert.deepEqual(find((await bridge.get('/api/ai/engines')).data).groups, [group]);
  const preset = await bridge.post('/api/ai/settings', { models: { antigravity: group.id }, efforts: { antigravity: 'medium' } });
  assert.equal(find(preset.data).effort, 'medium');
  const reloaded = await serve(t, options);
  assert.equal(find((await reloaded.get('/api/ai/settings')).data).effort, 'medium');
  const chat = (await reloaded.post('/api/ai/chats', { engine: 'antigravity' })).data;
  assert.deepEqual([chat.model, chat.modelLabel, chat.effort], ['gemini-4-hydrogen-medium', group.label, 'medium']);
  const path = '/api/ai/chats/' + chat.id;
  const ask = async () => {
    assert.equal((await reloaded.post(path + '/messages', { text: 'Fixture question' })).status, 200);
    const detail = await until(async () => {
      const next = (await reloaded.get(path)).data;
      return !next.working && next;
    });
    return detail.history.at(-1);
  };
  assert.equal((await ask()).effort, 'medium');
  const refused = await reloaded.post(path + '/engine', { engine: 'antigravity', model: group.id, effort: 'max' });
  assert.deepEqual([refused.status, refused.data.error], [400, 'effort unavailable']);
  const changed = (await reloaded.post(path + '/engine', { engine: 'antigravity', model: group.id, effort: 'xhigh' })).data;
  assert.equal(changed.engineChanges[0].effort, 'xhigh');
  assert.equal((await ask()).model, 'gemini-4-hydrogen-xhigh');
  const defaultChoice = (await reloaded.post(path + '/engine', { engine: 'antigravity', model: group.id, effort: null })).data;
  assert.equal(defaultChoice.effort, null);
  assert.equal((await ask()).model, 'gemini-4-hydrogen-high');
  assert.deepEqual(requests, ['gemini-4-hydrogen-medium', 'gemini-4-hydrogen-xhigh', 'gemini-4-hydrogen-high']);
});

test('Antigravity validates sign-in via the CLI and runs isolated streamed turns', async t => {
  const home = tempDir(t);
  const gemini = join(home, '.gemini');
  const script = join(home, 'fake-agy.mjs');
  await mkdir(join(gemini, 'config'), { recursive: true });
  await writeFile(join(gemini, 'config', 'mcp_config.json'), '{}');
  await writeFile(join(gemini, 'oauth_creds.json'), '{"legacyCredential":"fixture only"}');
  await writeFile(join(gemini, 'google_accounts.json'), '{"legacyAccount":"fixture only"}');
  await writeFile(script, fakeAgy);
  const logs = [];
  const runs = [];
  let scenario = 'success';
  const engines = createAiEngines({
    home, commands: { antigravity: { file: process.execPath, args: [script] } },
    readerConfig: { cloudProxy: 'http://proxy.example.test:8080' },
    proxyOptions: { routeFile: null, reachable: async () => true },
    transport: async () => new Response('{}'), log: line => logs.push(line),
    run: async (command, options) => {
      runs.push(dirname(options.cwd));
      const [file, ...args] = command.args;
      try {
        return await runProcess({ ...command, args: [file, scenario, AGENT_TIMEOUT_MS / 1000 + 's', ...args] },
          scenario === 'timeout' ? { ...options, timeoutMs: 150 } : options);
      } finally {
        assert.equal(existsSync(join(options.cwd, '..', 'probe.txt')), false);
      }
    },
  });
  const choices = async settings => (await engines.engines(settings, {})).find(engine => engine.id === 'antigravity');
  const ask = (options = {}) => engines.answer({ id: 'antigravity', model: 'auto', source: 'Fixture source',
    calendar: { text: 'Fixture event', rules: 'Fixture calendar rules' }, webEnabled: false,
    history: [{ role: 'assistant', content: 'Prior answer' }, { role: 'user', content: 'Fixture "question" \\ with Unicode 文' }],
    ...options });

  await assert.rejects(ask({ source: '文'.repeat(128_000) }), { code: 'context too large' });
  assert.equal(runs.length, 0);
  const [initial, saved] = await Promise.all([choices({}), choices({ antigravity: 'custom-model' })]);
  const listed = { id: 'antigravity', model: 'auto', models: ['auto', 'gemini-fixture', 'gemini-another'], available: true, web: true };
  assert.deepEqual(initial, listed);
  assert.deepEqual(saved, { ...listed, model: 'custom-model' });
  assert.equal(runs.length, 1);

  for (scenario of ['success', 'soft-deny', 'web']) {
    assert.equal(await ask(scenario === 'web' ? { model: 'gemini-fixture', webEnabled: true } : {}), 'OK');
  }
  scenario = 'long';
  assert.equal(await ask({ source: 'Fixture source 文\n'.repeat(3500) + 'Fixture end' }), 'OK');
  for (const [name, code] of Object.entries({ error: 'engine failed', rate: 'rate limited', quota: 'quota used up',
    'nonzero-result': 'model unavailable', 'missing-result': 'engine failed',
    deadline: 'engine timed out', timeout: 'engine timed out', empty: 'engine gave no answer', auth: 'authentication failed' })) {
    scenario = name;
    await assert.rejects(ask(), { code, message: code });
  }
  assert.match(logs.join('\n'), /Unclassified fixture provider error/);
  assert.doesNotMatch(logs.join('\n'), /Do not publish|Fixture source/);
  assert.equal((await choices({})).available, false, 'a rejected login clears the available catalog');
  assert.equal(new Set(runs).size, runs.length);
  assert.ok(runs.every(dir => !existsSync(dir)), 'every temporary workspace and profile is removed');
});

test('Antigravity availability does not flip while the model list refreshes slowly or fails', async t => {
  const home = tempDir(t);
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  const logs = [];
  const calls = [];
  let mode = 'ok';
  let release;
  const engines = createAiEngines({
    home, commands: { antigravity: { file: 'agy-stub' } },
    readerConfig: { cloudProxy: 'http://proxy.example.test:8080' },
    proxyOptions: { routeFile: null, reachable: async () => true },
    transport: async () => new Response('{}'), log: line => logs.push(line),
    run: async ({ args }) => {
      assert.equal(args[0], 'models');
      calls.push(mode);
      if (mode === 'slow') return new Promise(resolve => { release = () => resolve('gemini-fixture\tGemini Fixture'); });
      if (mode === 'timeout') throw Object.assign(new Error('timed out'), { code: 'engine timed out' });
      if (mode === 'auth') throw Object.assign(new Error('auth'), { code: 'authentication failed' });
      return 'gemini-fixture\tGemini Fixture';
    },
  });
  const settle = () => new Promise(resolve => setTimeout(resolve, 100)); // real timers: only Date is mocked
  const check = async () => (await engines.engines({}, {})).find(row => row.id === 'antigravity');
  assert.equal((await check()).available, true);
  // Expired cache and a slow CLI: the last list keeps answering at once, one refresh runs.
  mode = 'slow';
  t.mock.timers.tick(61_000);
  assert.equal((await check()).available, true);
  assert.equal((await check()).available, true);
  await until(() => calls.length === 2);
  assert.deepEqual(calls, ['ok', 'slow']);
  release();
  await settle();
  // A refresh that times out keeps the last list and is logged.
  mode = 'timeout';
  t.mock.timers.tick(61_000);
  assert.equal((await check()).available, true);
  await until(() => /model list refresh failed \(engine timed out\); keeping the last list/.test(logs.join('\n')));
  await settle();
  assert.equal((await check()).available, true);
  // A real sign-in failure is the one thing that reports unavailable.
  mode = 'auth';
  t.mock.timers.tick(61_000);
  assert.equal((await check()).available, true, 'the refresh that finds the failure still answers from the last list');
  await until(async () => !(await check()).available);
});
