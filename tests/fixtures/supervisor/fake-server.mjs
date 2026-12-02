// Stand-in for bridge/server.mjs in tests/supervisor.test.mjs (the real server would open ports and folders).
// Each run takes the next step of FAKE_SERVER_PLAN (a JSON array; the last step repeats) and counts runs in
// the file FAKE_SERVER_COUNTER. Step fields:
//   lines / errors   lines to print on stdout / stderr
//   execArgv         print 'execArgv=<JSON>' last on stdout (the report options the supervisor passed)
//   grandchild       start a child process that only this process's 'exit' handler stops, as
//                    bridge/whisper.mjs does with whisper-server; prints 'grandchild=<pid>'
//   ignoreStop       ignore the supervisor's shutdown request, a closed IPC channel and stop signals
//   exitAfterMs/code exit with `code` after `exitAfterMs`; without exitAfterMs the process runs until stopped
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { leaveOnStop, STOP_SIGNALS } from '../../../bridge/lifecycle.mjs';

const counter = process.env.FAKE_SERVER_COUNTER;
let run = 0;
try { run = Number(readFileSync(counter, 'utf8')) || 0; } catch { /* first run */ }
writeFileSync(counter, String(run + 1));
const plan = JSON.parse(process.env.FAKE_SERVER_PLAN);
const step = plan[Math.min(run, plan.length - 1)];

if (step.ignoreStop) {
  for (const signal of STOP_SIGNALS) process.on(signal, () => {});
} else {
  leaveOnStop();
}
if (step.grandchild) {
  const grandchild = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', windowsHide: true });
  process.once('exit', () => grandchild.kill());
  console.log(`grandchild=${grandchild.pid}`);
}
console.log(`run=${run}`);
for (const line of step.lines ?? []) console.log(line);
for (const line of step.errors ?? []) console.error(line);
if (step.execArgv) console.log(`execArgv=${JSON.stringify(process.execArgv)}`);
if (step.exitAfterMs !== undefined) setTimeout(() => process.exit(step.code ?? 1), step.exitAfterMs);
else setInterval(() => {}, 1000);
