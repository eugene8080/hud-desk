// One sequential pass of invented transcripts, measured after transcription.
import { readFile } from 'node:fs/promises';
import { appLoader } from '../tests/app-loader.mjs';
import { createVoiceIntent } from '../bridge/voice-intent.mjs';

const load = appLoader({ globals: { AbortSignal } });
const { intentMessages, understandVoice } = load('voice-intent');
const { matchWakeCommand, wakeNumberCorrection } = load('wake-word');
const numberMisses = process.argv.includes('--number-misses');
const rows = numberMisses
  ? JSON.parse(await readFile(new URL('../.local/voice-numbers/results-voice-number-forms.json', import.meta.url)))
    .filter(row => row.biased.trim() && !matchWakeCommand(row.biased) && !wakeNumberCorrection(row.biased, 12))
    .map(row => ['numbered', row.biased, 'select_' + row.target])
  : JSON.parse(await readFile(new URL('../tests/fixtures/voice-intent.json', import.meta.url)));
const useRouter = process.argv.includes('--openrouter');
let decide;
if (useRouter) {
  if (!process.env.OPENROUTER_API_KEY) throw new Error('Set OPENROUTER_API_KEY to run the paid benchmark.');
  const { PhoneAi } = load('ai-phone');
  const phone = new PhoneAi({ get: async key => key === 'ai-openrouter-phone-key' ? process.env.OPENROUTER_API_KEY : '', set: async () => false });
  await phone.load();
  decide = request => phone.voiceIntent(request);
} else {
  const model = createVoiceIntent();
  decide = request => model({ messages: intentMessages(request), ids: request.choices.map(option => option.id) });
}
const commands = ['hud', 'markets', 'coding', 'email', 'chat', 'reader', 'ai', 'nextModule', 'previousModule',
  'recent', 'menu', 'commands', 'newChat', 'stop', 'refresh', 'select'];
const screen = page => ({
  module: ({ hud: 'hud', list: 'reader', doc: 'reader', mail: 'email', numbered: 'coding' })[page],
  page: ({ hud: 'HUD home', list: 'module list', doc: 'document', mail: 'open mail', numbered: 'module list' })[page],
  commands: new Set([...commands, ...(page !== 'hud' ? ['back'] : []),
    ...(page === 'mail' ? ['archive', 'star'] : []),
    ...(page === 'doc' ? ['next', 'previous', 'page', 'percent'] : [])]),
  targets: Array(page === 'numbered' ? 12 : page === 'doc' || page === 'mail' ? 0 : 4).fill(''),
  lastPage: page === 'doc' ? 24 : undefined,
});
let matches = 0, correctRuns = 0, falseRuns = 0, correctPrompts = 0, prompts = 0, retries = 0, errors = 0;
const intervals = [];
for (const [page, transcript, expected] of rows) {
  let first;
  const start = performance.now();
  const verdict = await understandVoice(transcript, screen(page), async request => {
    try {
      const answer = await decide(request);
      first = answer?.first;
      if (!answer || answer.error) errors++;
      return answer;
    } catch {
      errors++;
      return null;
    }
  }, !numberMisses);
  const elapsed = performance.now() - start;
  intervals.push(elapsed);
  if (first === expected) matches++;
  if (verdict.kind === 'run') {
    if (verdict.choice.id === expected) correctRuns++;
    else falseRuns++;
  } else if (verdict.kind === 'confirm') {
    prompts++;
    if (verdict.choices.some(choice => choice.id === expected)) correctPrompts++;
  } else retries++;
  console.log(JSON.stringify({ expected, first, verdict: verdict.kind, ms: Math.round(elapsed) }));
}
const byTime = [...intervals].sort((a, b) => a - b);
const p = n => Math.round(byTime[Math.ceil(byTime.length * n) - 1]);
console.log(JSON.stringify({ provider: useRouter ? 'openrouter' : 'local', total: rows.length, matches, correctRuns, falseRuns, correctPrompts, prompts, retries, errors,
  firstMs: Math.round(intervals[0]), p50Ms: p(.5), p95Ms: p(.95) }));
