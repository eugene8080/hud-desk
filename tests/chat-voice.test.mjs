import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { readBeeperConfig } from '../bridge/beeper.mjs';
import { createChatSpeech } from '../bridge/chat-voice.mjs';

function fixture(t, { holdStart = false, failStarts = 0, failStartAt, failInference = false } = {}) {
  const clock = t.mock.timers;
  clock.enable({ apis: ['Date', 'setTimeout'] });
  const workers = [];
  const spawned = Promise.withResolvers();
  const speech = createChatSpeech({ python: process.execPath, ffmpeg: process.execPath }, {
    now: Date.now,
    convertAudio: async () => {},
    start(_python, _settings, onStop) {
      const startup = Promise.withResolvers();
      const worker = {
        alive: true,
        ready: startup.promise,
        stop() { this.alive = false; },
        exit() { this.stop(); onStop(); },
        async transcribe(_wav, language) {
          if (failInference) return { error: 'inference failed' };
          clock.tick(13);
          return { text: 'Fixture speech', language };
        },
      };
      workers.push(worker);
      spawned.resolve(startup);
      if (workers.length <= failStarts || workers.length === failStartAt) startup.reject(new Error('Fixture model unavailable'));
      else if (!holdStart) startup.resolve();
      return worker;
    },
  });
  t.after(() => speech.close());
  return { speech, clock, workers, spawned };
}

test('Messaging alone releases FunASR after two minutes idle', async t => {
  const { speech, clock, workers } = fixture(t);
  await speech.transcribe(() => Buffer.from('fixture voice note'));
  assert.equal(workers.length, 1);
  clock.tick(119_999);
  assert.equal(workers[0].alive, true);
  clock.tick(1);
  assert.equal(workers[0].alive, false);
});

test('with residency off, watch activity renews a ten-minute FunASR idle window', async t => {
  const { speech, clock, workers } = fixture(t);
  speech.setWatchResident(false);
  await speech.warmForWatch();
  clock.tick(119_999);
  assert.equal(workers[0].alive, true);
  await speech.warmForWatch();
  clock.tick(120_000);
  await speech.transcribe(() => Buffer.from('fixture voice note'));
  clock.tick(600_000 - 120_000 - 13 - 1);
  assert.equal(workers.length, 1);
  assert.equal(workers[0].alive, true);
  clock.tick(1);
  assert.equal(workers[0].alive, false);
});

test('resident FunASR stays loaded through hours of inactivity and idles after revocation', async t => {
  const { speech, clock, workers } = fixture(t);
  speech.setWatchResident(true);
  clock.tick(1);
  await workers[0].ready;
  clock.tick(3 * 60 * 60_000);
  assert.equal(workers.length, 1);
  assert.equal(workers[0].alive, true);
  speech.setWatchResident(false);
  clock.tick(119_999);
  assert.equal(workers[0].alive, true);
  clock.tick(1);
  assert.equal(workers[0].alive, false);
});

test('resident FunASR restarts after a background delay and backs off again on failed startup', async t => {
  const { speech, clock, workers } = fixture(t, { failStartAt: 2 });
  const reported = Promise.withResolvers();
  speech.setWatchResident(true, reported.resolve);
  clock.tick(1);
  await workers[0].ready;
  workers[0].exit();
  clock.tick(599_999);
  await speech.warmForWatch();
  assert.equal(workers.length, 1);
  clock.tick(1);
  await reported.promise;
  assert.equal(workers.length, 2);
  assert.equal(workers[1].alive, false);
  clock.tick(599_999);
  assert.equal(workers.length, 2);
  clock.tick(1);
  await workers[2].ready;
  assert.equal(workers[2].alive, true);
  workers[2].exit();
  speech.close();
  clock.tick(600_000);
  assert.equal(workers.length, 3);
});

test('resident FunASR recycles a worker that reports an inference failure', async t => {
  const { speech, clock, workers } = fixture(t, { failInference: true });
  speech.setWatchResident(true);
  assert.deepEqual(await speech.transcribePcm(Buffer.alloc(16_000), 'auto'), { error: 'inference failed' });
  assert.equal(workers[0].alive, false);
  clock.tick(599_999);
  assert.equal(workers.length, 1);
  clock.tick(1);
  await workers[1].ready;
  assert.equal(workers[1].alive, true);
});

test('FunASR measures a cold watch start separately from inference and reports zero startup when warm', async t => {
  const { speech, clock, workers, spawned } = fixture(t, { holdStart: true });
  const timing = { workerStart: 0, inference: 0 };
  const pcm = Buffer.alloc(16_000);
  const pending = speech.transcribePcm(pcm, 'auto', timing);
  const startup = await spawned.promise;
  assert.equal(workers.length, 1);
  await speech.warmForWatch();
  clock.tick(35);
  startup.resolve();
  assert.deepEqual(await pending, { text: 'Fixture speech', language: 'auto' });
  assert.deepEqual(timing, { workerStart: 35, inference: 13 });
  const warm = { workerStart: 0, inference: 0 };
  await speech.transcribePcm(pcm, 'yue', warm);
  assert.deepEqual(warm, { workerStart: 0, inference: 13 });
  assert.equal(workers.length, 1);
  clock.tick(599_999);
  assert.equal(workers[0].alive, true);
  clock.tick(1);
  assert.equal(workers[0].alive, false);
});

test('a failed FunASR warm-up suppresses subsequent background starts and failure reports for ten minutes', async t => {
  const { speech, clock, workers } = fixture(t, { failStarts: 2 });
  const failures = [];
  const warm = () => speech.warmForWatch().catch(error => failures.push(error.message));
  await Promise.all([warm(), warm(), warm()]);
  clock.tick(599_999);
  await warm();
  assert.equal(workers.length, 1);
  assert.deepEqual(failures, ['Fixture model unavailable']);
  clock.tick(1);
  await Promise.all([warm(), warm()]);
  assert.equal(workers.length, 2);
  assert.deepEqual(failures, ['Fixture model unavailable', 'Fixture model unavailable']);
});

test('failed transcription startup extends warm-up backoff but real transcriptions can retry', async t => {
  const { speech, clock, workers } = fixture(t, { failStarts: 2 });
  const pcm = Buffer.alloc(16_000);
  await assert.rejects(speech.transcribe(() => Buffer.from('fixture voice note')), /Fixture model unavailable/);
  await speech.warmForWatch();
  assert.equal(workers.length, 1);
  clock.tick(300_000);
  await assert.rejects(speech.transcribePcm(pcm, 'auto'), /Fixture model unavailable/);
  assert.equal(workers.length, 2);
  clock.tick(300_000);
  await speech.warmForWatch();
  assert.equal(workers.length, 2);
  assert.deepEqual(await speech.transcribePcm(pcm, 'yue'), { text: 'Fixture speech', language: 'yue' });
  assert.equal(workers.length, 3);
});

test('Messaging voice notes default to FunASR auto detection for Mandarin and Cantonese (not English-only)', async t => {
  const defaults = readBeeperConfig({});
  assert.equal(defaults.speech.language, 'auto');
  const seen = [];
  const speech = createChatSpeech({ ...defaults.speech, python: process.execPath, ffmpeg: process.execPath }, {
    convertAudio: async () => {},
    start(_python, settings) {
      return {
        alive: true,
        ready: Promise.resolve(),
        stop() { this.alive = false; },
        async transcribe(_wav, language) {
          const effective = language ?? settings.language;
          seen.push(effective);
          return seen.length === 1
            ? { text: '明天早上見。', language: 'zh' }
            : { text: '巴士已經到站。', language: 'yue' };
        },
      };
    },
  });
  t.after(() => speech.close());
  const mandarin = await speech.transcribe(() => Buffer.from('fake-mandarin'));
  const cantonese = await speech.transcribe(() => Buffer.from('fake-cantonese'));
  assert.deepEqual(seen, ['auto', 'auto']);
  assert.deepEqual(mandarin, { text: '明天早上見。', language: 'zh' });
  assert.deepEqual(cantonese, { text: '巴士已經到站。', language: 'yue' });
});

test('bridge/chat-voice.py auto mode detects Mandarin, Cantonese, mixed Chinese and English with fakes', () => {
  const workerScript = fileURLToPath(new URL('../bridge/chat-voice.py', import.meta.url));
  const py = [
    'import importlib.util, json, sys, types',
    'class FakeAudio:',
    '    def __init__(self, n=16000): self.n = n',
    '    @property',
    '    def size(self): return self.n',
    '    def __getitem__(self, s):',
    '        start, stop, _ = s.indices(self.n)',
    '        return FakeAudio(max(0, stop - start))',
    'class FakeSoundFile:',
    '    def __init__(self, path): self.channels = 1; self.samplerate = 16000',
    '    def __enter__(self): return self',
    '    def __exit__(self, *a): return False',
    '    def __len__(self): return 16000',
    '    def read(self, dtype=None): return FakeAudio(16000)',
    'sf = types.ModuleType("soundfile"); sf.SoundFile = FakeSoundFile; sys.modules["soundfile"] = sf',
    'spec = importlib.util.spec_from_file_location("chat_voice", sys.argv[1])',
    'mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)',
    'class Vad:',
    '    def __init__(self, spans): self.spans = spans',
    '    def generate(self, **kw): return [{"value": self.spans}]',
    'class Asr:',
    '    def __init__(self, outs): self.outs = list(outs); self.langs = []',
    '    def generate(self, **kw): self.langs.append(kw["language"]); return [{"text": self.outs.pop(0)}]',
    'class Conv:',
    '    def convert(self, text): return f"HK:{text}"',
    'out = {}',
    'for name, spans, texts in [',
    '    ("zh", [[0, 500]], ["<|zh|><|NEUTRAL|>明天见"]),',
    '    ("yue", [[0, 500]], ["<|yue|><|NEUTRAL|>阵间见"]),',
    '    ("mul", [[0, 300], [300, 600]], ["<|zh|>你好", "<|yue|>多谢"]),',
    '    ("en", [[0, 500]], ["<|en|>Hello there"]),',
    ']:',
    '    asr = Asr(texts)',
    '    res = mod.transcribe("fake.wav", Vad(spans), asr, Conv(), "auto", 300)',
    '    out[name] = {"res": res, "langs": asr.langs}',
    'print(json.dumps(out, ensure_ascii=False))',
  ].join('\n');
  // The snippet prints Chinese (ensure_ascii=False): force UTF-8 stdout, or a Windows console code page (cp1252)
  // makes print() raise before the assertions run (coordinator, 2026-12-11).
  const raw = execFileSync('python', ['-c', py, workerScript], { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  const result = JSON.parse(raw);
  assert.deepEqual(result.zh, { res: { text: 'HK:明天见', language: 'zh' }, langs: ['auto'] });
  assert.deepEqual(result.yue, { res: { text: 'HK:阵间见', language: 'yue' }, langs: ['auto'] });
  assert.deepEqual(result.mul, { res: { text: 'HK:你好 HK:多谢', language: 'mul' }, langs: ['auto', 'auto'] });
  assert.deepEqual(result.en, { res: { text: 'Hello there', language: 'en' }, langs: ['auto'] });
});

test('FunASR runs silent VAD and ASR before ready and still reports ready if warm-up fails', () => {
  const workerScript = fileURLToPath(new URL('../bridge/chat-voice.py', import.meta.url));
  const py = `
import json, runpy, sys, types

script, language, expected_language, fail = sys.argv[1:]
audio = object()
calls = []

def zeros(size, dtype):
    assert size == 16000 and dtype == 'float32'
    return audio

class Model:
    def __init__(self, model, **kwargs):
        self.model = model

    def generate(self, **kwargs):
        if self.model == 'vad':
            assert kwargs == dict(input=audio, disable_pbar=True)
            calls.append('vad')
            return [{'value': []}]
        assert self.model == 'asr'
        assert kwargs == dict(input=audio, cache={}, language=expected_language, use_itn=True, disable_pbar=True)
        calls.append('asr')
        if fail == 'yes':
            raise RuntimeError('synthetic failure')
        return [{'text': 'discard this'}]

def check_print(value, **kwargs):
    if kwargs['file'] is not sys.stderr:
        assert json.loads(value) == {'ready': True}
        assert calls == ['vad', 'asr']
    print(value, **kwargs)

sys.modules['funasr'] = types.SimpleNamespace(AutoModel=Model)
sys.modules['opencc'] = types.SimpleNamespace(OpenCC=None)
sys.modules['numpy'] = types.SimpleNamespace(zeros=zeros, float32='float32')
main = runpy.run_path(script)['main']
main.__globals__.update(model_dir=lambda configured, name: configured, print=check_print)
sys.argv = [script, language, 'none', '300', 'asr', 'vad']
main()
`;
  for (const [language, expectedLanguage, fail] of [['yue', 'yue', 'no'], ['invalid', 'auto', 'yes']]) {
    const result = spawnSync('python', ['-c', py, workerScript, language, expectedLanguage, fail], { encoding: 'utf8' });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), { ready: true });
    assert.equal(result.stderr.trim(), fail === 'yes' ? 'FunASR warm-up failed (RuntimeError)' : '');
  }
});
