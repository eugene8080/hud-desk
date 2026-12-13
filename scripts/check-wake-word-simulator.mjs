// Set ORCA_GLASS_SIM_SCENARIO=wake-word before running scripts/simulator-fixture.mjs.
// Use the official simulator pointed at the fixture with ?code=demo.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';

const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT ?? 9906}`;
const fixture = `http://127.0.0.1:${process.env.ORCA_GLASS_SIM_PORT ?? 8797}`;
const output = '.local/wake-word/simulator';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function shot(name) {
  const response = await fetch(`${sim}/api/screenshot/glasses`);
  assert.ok(response.ok);
  await writeFile(`${output}/${name}.png`, Buffer.from(await response.arrayBuffer()));
}
async function logs() {
  const response = await fetch(`${sim}/api/console`);
  assert.ok(response.ok);
  return (await response.json()).entries.map(entry => entry.message);
}
async function until(check, label) {
  for (let i = 0; i < 60; i++) {
    if (check(await logs())) return;
    await wait(200);
  }
  assert.fail(`Simulator did not show ${label}`);
}

await mkdir(output, { recursive: true });
await until(lines => lines.some(line => /Native call.*"method":"audioControl".*true/.test(line)), 'the wake mic opening');
await wait(700);
await shot('01-listening');
const trigger = await fetch(`${fixture}/__fixture/wake`, { method: 'POST' });
assert.equal(trigger.status, 204);
await until(lines => lines.some(line => /Native call.*Say a command/.test(line)), 'the wake cue');
await shot('02-command-cue');
await until(lines => lines.some(line => /Native call.*Archive retrieval/.test(line)), 'the Coding list');
await wait(500);
await shot('03-coding-opened');
console.log('Verified wake mic, command cue and Coding navigation.');
