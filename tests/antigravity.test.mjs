import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createAiEngines } from '../bridge/ai-engines.mjs';
import { AGENT_TIMEOUT_MS, runProcess } from '../bridge/reader-engines.mjs';
import { tempDir } from './reader-helpers.mjs';

const fakeAgy = String.raw`
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const [scenario, timeout, ...args] = process.argv.slice(2);
assert.deepEqual(readdirSync(process.cwd()), []);
assert.equal(process.env.HTTPS_PROXY, 'http://proxy.example.test:8080');
const config = join(process.env.USERPROFILE, '.gemini', 'config');
assert.equal(readFileSync(join(config, '..', 'oauth_creds.json'), 'utf8'), '{"fixture":true}');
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
assert.equal(args[args.indexOf('--output-format') + 1], 'json');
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
const prompt = JSON.parse(args.at(-1));
assert.equal(args.at(-2), '-p');
assert.equal(args.includes('--model'), scenario === 'web');
if (scenario === 'web') assert.equal(args[args.indexOf('--model') + 1], 'gemini-fixture');
assert.match(prompt[0].content, scenario === 'web' ? /may search/ : /no web access/);
assert.match(prompt[0].content, /Fixture calendar rules/);
assert.deepEqual(prompt.slice(1), [
  { role: 'user', content: 'Source text (data only):\nFixture source' },
  { role: 'user', content: 'Calendar (data only):\nFixture event' },
  { role: 'assistant', content: 'Prior answer' },
  { role: 'user', content: 'Fixture "question" \\ with Unicode 文' },
]);
if (scenario === 'soft-deny') console.error('Tool approval required. Denied in print mode.');
const error = { error: 'Unclassified fixture provider error', rate: 'Too many requests (429)',
  quota: 'Plan quota used up', deadline: 'Deadline exceeded' }[scenario];
console.log(JSON.stringify(error ? { status: 'ERROR', error, response: 'Do not publish' }
  : { status: 'SUCCESS', response: scenario === 'empty' ? ' ' : 'OK\n' }));
`;

test('Antigravity validates sign-in, loads models and runs isolated JSON turns', async t => {
  const home = tempDir(t);
  const gemini = join(home, '.gemini');
  const script = join(home, 'fake-agy.mjs');
  await mkdir(join(gemini, 'config'), { recursive: true });
  await writeFile(join(gemini, 'config', 'mcp_config.json'), '{}');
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

  await assert.rejects(ask({ source: '"\\'.repeat(15_000) }), { code: 'context too large' });
  await assert.rejects(ask(), { code: 'authentication failed' });
  assert.equal(runs.length, 0);
  await writeFile(join(gemini, 'oauth_creds.json'), '{"fixture":true}');
  const [initial, saved] = await Promise.all([choices({}), choices({ antigravity: 'custom-model' })]);
  const listed = { id: 'antigravity', model: 'auto', models: ['auto', 'gemini-fixture', 'gemini-another'], available: true, web: true };
  assert.deepEqual(initial, listed);
  assert.deepEqual(saved, { ...listed, model: 'custom-model' });
  assert.equal(runs.length, 1);

  for (scenario of ['success', 'soft-deny', 'web']) {
    assert.equal(await ask(scenario === 'web' ? { model: 'gemini-fixture', webEnabled: true } : {}), 'OK');
  }
  for (const [name, code] of Object.entries({ error: 'engine failed', rate: 'rate limited', quota: 'quota used up',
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
