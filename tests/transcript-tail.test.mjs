// Saved transcripts longer than the reader's limit (2026-12-01): the coordinator's Claude transcript
// reached 83 MB and the reader refused every file over 64 MiB, so the glasses showed only the terminal
// screen. A long file is now read from its last LIMIT bytes, starting at the first whole record there.
// The limit is set small here, so a few KB of synthetic records stand for a file over 64 MiB.
import test from 'node:test';
import assert from 'node:assert/strict';
import { appendFile, mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readPiSession, readTranscript, readTranscriptImageFile, setTranscriptReadLimit, TRANSCRIPT_READ_LIMIT } from '../bridge/conversation.mjs';
import { createLocalAgents } from '../bridge/local-agents.mjs';

const ID = '0b3c1a2e-5d6f-4a7b-8c9d-0e1f2a3b4c5d';
const CWD = 'D:/dev/example-repo';
const line = record => JSON.stringify(record) + '\n';

async function scratch(t, prefix) {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
// Run `fn` with the read limit set to `bytes`; the default comes back afterwards.
async function withLimit(bytes, fn) {
  const before = setTranscriptReadLimit(bytes);
  try { return await fn(); } finally { setTranscriptReadLimit(before); }
}

// A record cut by the window's start whose rest is itself a whole record: 'garbage' up to the cut, then
// a valid record. Read whole, the line is not JSON and is skipped; a reader that started parsing at
// the cut would show HALF PARSED. The limit is chosen so the window starts exactly at that record.
const cutLine = record => 'g'.repeat(500) + JSON.stringify(record) + '\n';

test('the default limit is 64 MiB and only a positive whole number of bytes can replace it', () => {
  assert.equal(TRANSCRIPT_READ_LIMIT, 64 * 1024 * 1024);
  for (const bad of [0, -1, 1.5, NaN, '1024']) assert.throws(() => setTranscriptReadLimit(bad));
  assert.equal(setTranscriptReadLimit(), TRANSCRIPT_READ_LIMIT);
});

test('a Claude transcript over the limit reads its last messages; images in the tail resolve; a cut record is skipped', async t => {
  const dir = await scratch(t, 'hud-desk-tail-claude-');
  const path = join(dir, `${ID}.jsonl`);
  const b = { id: ID, cwd: CWD, provider: 'claude' };
  const row = (type, content, uuid, extra = {}) => ({ type, sessionId: ID, cwd: CWD, uuid, message: { role: type, content }, ...extra });
  const picture = Buffer.from('synthetic tail picture bytes');
  const head = [line({ type: 'summary', summary: 'Earlier work' }), line(row('user', 'First question', 'u1')),
    line(row('assistant', [{ type: 'text', text: 'Old answer, too far back to show' }], 'a1')),
    line(row('user', 'Old pasted note '.repeat(40), 'u2'))];
  const cut = cutLine(row('user', 'HALF PARSED', 'u3'));
  // The shell moved into a subfolder later in the session: the window's records carry that cwd, and the
  // identity check still uses the session's first record (the head), as for a short file.
  const later = { cwd: `${CWD}/subfolder` };
  const tail = [line(row('user', [{ type: 'text', text: 'Recent question' },
    { type: 'image', source: { type: 'base64', media_type: 'image/png', data: picture.toString('base64') } }], 'u4', later)),
    line(row('assistant', [{ type: 'text', text: 'Recent answer' }], 'a4', { ...later, message: { role: 'assistant', model: 'claude-opus-5-5', content: [{ type: 'text', text: 'Recent answer' }] } }))];
  await writeFile(path, [...head, cut, ...tail].join(''));
  const halfStart = Buffer.byteLength(cut) - 500; // bytes from the cut to the end of the cut line
  const limit = halfStart + tail.reduce((sum, l) => sum + Buffer.byteLength(l), 0);
  await withLimit(limit, async () => {
    const read = await readTranscript(path, b);
    assert.equal(read.text, '/ Recent question\n  [Image 1]\n> Recent answer');
    assert.equal(read.limited, true);
    assert.equal(read.messageCount, 2);
    assert.doesNotMatch(read.text, /HALF PARSED|Old answer|First question/);
    // The picture's record is re-read from its absolute byte offset in the file.
    assert.deepEqual(await readTranscriptImageFile(path, b, 1), picture);
    // Incremental reads continue from the end.
    await appendFile(path, line(row('assistant', [{ type: 'text', text: 'Live reply' }], 'a5', later)));
    assert.equal((await readTranscript(path, b)).text, '/ Recent question\n  [Image 1]\n> Recent answer\n> Live reply');
    // A different session or starting folder is still refused.
    await assert.rejects(readTranscript(path, { ...b, id: '0b3c1a2e-5d6f-4a7b-8c9d-ffffffffffff' }), /identity/);
    await assert.rejects(readTranscript(path, { ...b, cwd: 'D:/dev/other' }), /identity/);
  });
});

test('a file that grows by more than the limit between reads starts again from its new tail', async t => {
  const dir = await scratch(t, 'hud-desk-tail-grow-');
  const path = join(dir, 'rollout.jsonl');
  const b = { id: ID, cwd: CWD };
  const message = (role, text) => ({ type: 'response_item', payload: { type: 'message', role, phase: role === 'assistant' ? 'final_answer' : undefined, content: [{ type: 'input_text', text }] } });
  await writeFile(path, [line({ type: 'session_meta', payload: { id: ID, cwd: CWD } }), line(message('user', 'Short start'))].join(''));
  await withLimit(1024, async () => {
    assert.equal((await readTranscript(path, b)).text, '/ Short start');
    // Growth of several limits: old turns, then a model change and the latest turn in the window.
    const filler = Array.from({ length: 30 }, (_, i) => line(message('assistant', `Filler answer ${i} `.repeat(6)))).join('');
    await appendFile(path, filler + line({ type: 'turn_context', payload: { model: 'gpt-6.2-sol', effort: 'high' } }) +
      line(message('user', 'Latest question')) + line(message('assistant', 'Latest answer')));
    const read = await readTranscript(path, b);
    assert.match(read.text, /\/ Latest question\n> Latest answer$/);
    assert.doesNotMatch(read.text, /Short start|Filler answer 0 /);
    assert.equal(read.limited, true);
    assert.ok(read.model, 'the model of the turn in the window');
  });
});

test('a Codex transcript over the limit keeps its identity from the session_meta at the start', async t => {
  const dir = await scratch(t, 'hud-desk-tail-codex-');
  const path = join(dir, 'rollout.jsonl');
  const message = (role, text) => ({ type: 'response_item', payload: { type: 'message', role, phase: role === 'assistant' ? 'final_answer' : undefined, content: [{ type: 'input_text', text }] } });
  const records = [line({ type: 'session_meta', payload: { id: ID, cwd: CWD } }),
    ...Array.from({ length: 40 }, (_, i) => line(message('assistant', `Old answer ${i}`))),
    line(message('user', 'Newest question')), line(message('assistant', 'Newest answer'))];
  await writeFile(path, records.join(''));
  await withLimit(400, async () => {
    const read = await readTranscript(path, { id: ID, cwd: CWD });
    assert.match(read.text, /\/ Newest question\n> Newest answer$/);
    assert.doesNotMatch(read.text, /Old answer 0\b/);
    assert.equal(read.source, 'codex-transcript');
    await assert.rejects(readTranscript(path, { id: ID, cwd: 'D:/dev/other' }), /identity/);
  });
});

test('a Pi session over the limit reads its header for identity and its last entries for text', async t => {
  const dir = await scratch(t, 'hud-desk-tail-pi-');
  await mkdir(dir, { recursive: true });
  const path = join(dir, `2026-12-01T00-00-00_${ID}.jsonl`);
  const entry = (id, parentId, role, text) => ({ type: 'message', id, parentId, message: { role, content: [{ type: 'text', text }] } });
  const old = Array.from({ length: 30 }, (_, i) => line(entry(`old${i}`, i ? `old${i - 1}` : null, 'assistant', `Old entry ${i}`)));
  const cut = cutLine(entry('half', 'old29', 'user', 'HALF PARSED'));
  const tail = [line(entry('n1', 'old29', 'user', 'Pi question')), line(entry('n2', 'n1', 'assistant', 'Pi answer'))];
  const content = [line({ type: 'session', id: ID }), ...old, cut, ...tail].join('');
  await writeFile(path, content);
  // The same file under another session's name: its header names ID, so it is refused.
  const other = '0b3c1a2e-5d6f-4a7b-8c9d-ffffffffffff';
  const renamed = join(dir, `2026-12-01T00-00-00_${other}.jsonl`);
  await writeFile(renamed, content);
  const limit = Buffer.byteLength(cut) - 500 + tail.reduce((sum, l) => sum + Buffer.byteLength(l), 0);
  await withLimit(limit, async () => {
    const read = await readPiSession({ id: ID, path });
    assert.equal(read.text, '/ Pi question\n> Pi answer');
    assert.equal(read.limited, true);
    await assert.rejects(readPiSession({ id: other, path: renamed }), /identity/);
  });
  // Under the limit: the whole file, as before.
  const whole = await readPiSession({ id: ID, path });
  assert.match(whole.text, /^> Old entry 0\n/);
  assert.equal(whole.limited, false);
});

test('a plain CLI session over the limit reads its last messages through the local-agents reader', async t => {
  const dir = await scratch(t, 'hud-desk-tail-local-');
  const cwd = join(dir, 'Example project');
  await mkdir(cwd);
  const root = join(dir, 'claude-home', 'projects');
  const file = join(root, 'project', `${ID}.jsonl`);
  await mkdir(join(root, 'project'), { recursive: true });
  const row = (type, text, uuid) => ({ type, sessionId: ID, cwd, entrypoint: 'cli', uuid, message: { role: type, content: [{ type: 'text', text }], ...(type === 'assistant' ? { stop_reason: 'end_turn' } : {}) } });
  await writeFile(file, [row('user', 'Opening request', 'u0'), ...Array.from({ length: 40 }, (_, i) => row('assistant', `Old reply ${i}`, `a${i}`)),
    row('user', 'Latest request', 'u1'), row('assistant', 'Latest reply', 'a99')].map(line).join(''));
  const agents = createLocalAgents({ limit: 5, claude: { root }, codex: false }, { running: async () => new Set(), records: async () => null });
  const [session] = await agents.list();
  assert.ok(session, 'the session is listed');
  await withLimit(600, async () => {
    const read = await agents.read(session.handle);
    assert.match(read.text, /\/ Latest request\n> Latest reply$/);
    assert.doesNotMatch(read.text, /Old reply 0\b|Opening request/);
    assert.equal(read.limited, true);
  });
});
