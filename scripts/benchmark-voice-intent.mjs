// One sequential pass of invented transcripts, measured after transcription.
import { readFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { appLoader } from '../tests/app-loader.mjs';
import { createVoiceIntent } from '../bridge/voice-intent.mjs';

const load = appLoader({ globals: { AbortSignal } });
const { intentMessages, readIntentFailure, understandVoice, voiceIntentAutoRunScore } = load('voice-intent');
const { matchWakeCommand, wakeNumberCorrection } = load('wake-word');
const { jarvisPhrase } = load('voice-commands');
const { funnelTranscript } = load('voice-funnel');
const numberMisses = process.argv.includes('--number-misses');
const paraphrases = process.argv.includes('--paraphrases');
const rows = numberMisses
  ? JSON.parse(await readFile(new URL('../.local/voice-numbers/results-voice-number-forms.json', import.meta.url)))
    .filter(row => row.biased.trim() && !matchWakeCommand(row.biased) && !wakeNumberCorrection(row.biased, 12))
    .map(row => ['numbered', row.biased, 'select_' + row.target])
  : JSON.parse(await readFile(new URL(`../tests/fixtures/${paraphrases ? 'jarvis-paraphrases' : 'voice-intent'}.json`, import.meta.url)));
// --funnel: the speech-error funnel runs first, as in the app (voice-funnel.ts). A sure match counts as a run and skips
// the provider; a hint goes to the provider as "(likely: ...)". --offline: no provider at all, so the rows show the
// grammar alone (without --funnel) or the grammar plus the funnel (with it): `node scripts/benchmark-voice-intent.mjs
// --offline` and `... --offline --funnel` are the before/after pair of docs/voice-commands.md, "Speech errors".
const useFunnel = process.argv.includes('--funnel');
const offline = process.argv.includes('--offline');
const useRouter = process.argv.includes('--openrouter');
const useJev = process.argv.includes('--jev');
const legacyLabels = process.argv.includes('--legacy-labels');
const legacyThreshold = process.argv.includes('--legacy-threshold');
const provider = useJev ? 'jev' : useRouter ? 'jev-openrouter' : 'local';
if (useJev && useRouter) throw new Error('Choose one provider per run.');
let decide;
if (offline) {
  decide = async () => ({ reason: 'unavailable' });
} else if (useJev) {
  const { HUD_BENCHMARK_BRIDGE_HOST: host, HUD_BENCHMARK_BRIDGE_TOKEN_FILE: tokenFile } = process.env;
  if (!host || !tokenFile) throw new Error('Set HUD_BENCHMARK_BRIDGE_HOST and HUD_BENCHMARK_BRIDGE_TOKEN_FILE for the running bridge.');
  const token = (await readFile(tokenFile, 'utf8')).trim();
  const bridge = (path, body) => new Promise((resolve, reject) => {
    const payload = body === undefined ? undefined : JSON.stringify(body);
    const req = httpRequest('http://127.0.0.1:8787' + path, {
      method: payload ? 'POST' : 'GET', signal: AbortSignal.timeout(10_000),
      headers: { host, authorization: 'Bearer ' + token,
        ...(payload && { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) }) },
    }, res => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { text += chunk; });
      res.on('error', reject);
      res.on('end', () => {
        if (res.statusCode !== 200) return reject(new Error(`Bridge request failed (HTTP ${res.statusCode}).`));
        try { resolve(JSON.parse(text)); } catch (error) { reject(error); }
      });
    });
    req.on('error', reject);
    req.end(payload);
  });
  if (!(await bridge('/api/wake-intent/jev/key')).saved) throw new Error('The running bridge has no saved TypeSafe key.');
  decide = async request => {
    const answer = await bridge('/api/wake-intent/jev', request);
    return answer.result ?? readIntentFailure(answer);
  };
} else if (useRouter) {
  if (!process.env.OPENROUTER_API_KEY) throw new Error('Set OPENROUTER_API_KEY to run the paid benchmark.');
  const { PhoneAi } = load('ai-phone');
  const phone = new PhoneAi({ get: async key => key === 'ai-openrouter-phone-key' ? process.env.OPENROUTER_API_KEY : '', set: async () => false }, fetch);
  await phone.load();
  decide = request => phone.voiceIntent(request);
} else {
  const model = createVoiceIntent();
  decide = request => model({ messages: intentMessages(request), ids: request.choices.map(option => option.id) });
}
const commands = ['hud', 'markets', 'coding', 'email', 'chat', 'reader', 'ai', 'nextModule', 'previousModule',
  'recent', 'menu', 'commands', 'stop', 'refresh', 'select'];
const screen = page => ({
  module: ({ hud: 'hud', list: 'reader', doc: 'reader', mail: 'email', numbered: 'coding' })[page],
  page: ({ hud: 'HUD home', list: 'module list', doc: 'document', mail: 'open mail', numbered: 'module list' })[page],
  commands: new Set([...commands, ...(page !== 'hud' ? ['back'] : []),
    ...(page === 'doc' ? ['next', 'previous', 'page', 'percent'] : [])]),
  targets: Array(page === 'numbered' ? 12 : page === 'doc' || page === 'mail' ? 0 : 4).fill(''),
  lastPage: page === 'doc' ? 24 : undefined,
});

// Reproduce the prior classifier input while holding the fixture, options and providers constant.
const oldBarePhrases = new Set(['nextModule', 'previousModule', 'refresh', 'menu', 'commands', 'stop']);
function withLegacyLabels(request, targets) {
  const correction = wakeNumberCorrection(request.transcript, targets.length);
  const choices = request.choices.map(choice => {
    const [kind, number] = choice.id.split('_');
    if (kind === 'select') return { ...choice,
      label: `Open numbered option ${number}` + (correction === Number(number) ? ' (possible speech recognition variant of this number)' : '') };
    if (kind === 'page' || kind === 'percent') return { ...choice, label: jarvisPhrase(kind).replace('<N>', number) };
    return oldBarePhrases.has(kind) ? { ...choice, label: jarvisPhrase(kind) } : choice;
  });
  return { ...request, choices };
}

let matches = 0, correctRuns = 0, falseRuns = 0, correctPrompts = 0, prompts = 0, retries = 0, errors = 0;
let funnelRuns = 0, funnelFalse = 0, hints = 0;
const intervals = [];
for (const [page, transcript, expected] of rows) {
  const context = screen(page);
  let first;
  const start = performance.now();
  const funnel = useFunnel ? funnelTranscript(transcript, context.commands) : {};
  if (funnel.hint) hints++;
  if (funnel.match) {
    // A sure funnel match runs as a grammar match does, before any provider (runWakeCommand).
    funnelRuns++;
    if (funnel.match.command === expected) correctRuns++;
    else { funnelFalse++; falseRuns++; }
    intervals.push(0);
    console.log(JSON.stringify({ expected, first: funnel.match.command, verdict: 'run', via: 'funnel-' + funnel.match.via,
      heard: transcript, phrase: funnel.match.phrase }));
    continue;
  }
  const verdict = await understandVoice(transcript, context, async request => {
    try {
      const answer = await decide(legacyLabels ? withLegacyLabels(request, context.targets) : request);
      first = answer?.first;
      if (!answer || answer.error || readIntentFailure(answer)) errors++;
      return answer;
    } catch {
      errors++;
      return null;
    }
  }, false, legacyThreshold ? 94 : voiceIntentAutoRunScore[provider], funnel.hint);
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
  console.log(JSON.stringify({ expected, first, verdict: verdict.kind, offered: verdict.choices?.map(choice => choice.id),
    ranking: verdict.ranking?.map(({ id, score, confirm }) => ({ id, score, confirm })), failure: verdict.failure, ms: Math.round(elapsed) }));
}
const byTime = [...intervals].sort((a, b) => a - b);
const p = n => Math.round(byTime[Math.ceil(byTime.length * n) - 1]);
console.log(JSON.stringify({ provider: offline ? 'offline' : provider, funnel: useFunnel, total: rows.length, funnelRuns, funnelFalse, hints, matches, correctRuns, falseRuns, correctPrompts, prompts, retries, errors,
  firstMs: Math.round(intervals[0]), p50Ms: p(.5), p95Ms: p(.95) }));
