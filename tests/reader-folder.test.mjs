// HUD Desk Reader folder intake (2026-11-30): add, change, delete, links out of the folder, files
// that cannot be read yet, size limit, PDFs, and the Documents folder default. Synthetic files only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { closeSync, existsSync, ftruncateSync, mkdirSync, openSync, readdirSync, statSync, symlinkSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createReader } from '../bridge/reader.mjs';
import { documentsFolder, expandWindowsVariables, registryValue, scanFolder } from '../bridge/reader-folder.mjs';
import { articlePdf, scannedPdf } from './pdf-fixture.mjs';
import { existingReaderDir, noEngines, tempDir } from './reader-helpers.mjs';

const q = text => new URLSearchParams(text);

function setup(t, options = {}) {
  const folder = join(tempDir(t), 'HUD Desk Reader');
  const dir = existingReaderDir(t);
  const reader = createReader({ scanSeconds: 3600 }, { dir, folder, engines: noEngines, log: () => {}, ...options });
  t.after(() => reader.close());
  const list = async () => (await reader.routes['GET /api/reader/list'](q('page=0'))).items;
  const doc = async id => reader.routes['GET /api/reader/doc'](q(`id=${id}`));
  const settle = async () => { await reader.scan(); await reader.idle(); };
  return { folder, dir, reader, list, doc, settle };
}

// Every file under a folder with its size and modification time: proof that nothing was written.
function snapshot(root) {
  const out = {};
  const walk = (dir, rel) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      const info = statSync(path, { throwIfNoEntry: false });
      if (!info) continue;
      if (info.isDirectory()) walk(path, `${rel}${name}/`);
      else out[`${rel}${name}`] = `${info.size}:${info.mtimeMs}`;
    }
  };
  walk(root, '');
  return out;
}

test('Reader folder: text and Markdown files are added, changed files converted again, deleted files hidden', async t => {
  const { folder, dir, reader, list, doc, settle } = setup(t);
  await reader.start();
  assert.ok(existsSync(folder), 'the folder is created when missing');
  writeFileSync(join(folder, 'alpha.txt'), 'Alpha first version.\r\nSecond line.');
  writeFileSync(join(folder, 'beta.md'), '# Beta heading\n\nBeta body.');
  mkdirSync(join(folder, 'sub'));
  writeFileSync(join(folder, 'sub', 'gamma.markdown'), 'Gamma in a subfolder.');
  writeFileSync(join(folder, 'ignored.docx'), 'not a reader type');
  writeFileSync(join(folder, '.hidden.txt'), 'hidden file');
  await settle();
  const items = await list();
  assert.deepEqual(items.map(item => [item.title, item.kind, item.source, item.status, item.engine]).sort(), [
    ['alpha', 'text', 'folder', 'ready', 'plain'], ['beta', 'markdown', 'folder', 'ready', 'plain'],
    ['gamma', 'markdown', 'folder', 'ready', 'plain']]);
  const alpha = items.find(item => item.title === 'alpha');
  assert.equal((await doc(alpha.id)).text, 'Alpha first version.\nSecond line.');
  await reader.routes['POST /api/reader/position'](null, { id: alpha.id, position: 10 });

  // Changed: converted again, same id, position kept in proportion.
  const before = snapshot(folder);
  writeFileSync(join(folder, 'alpha.txt'), 'Alpha second version, now a longer text than before.');
  utimesSync(join(folder, 'alpha.txt'), new Date(), new Date(Date.now() + 5000));
  await settle();
  const changed = (await list()).find(item => item.id === alpha.id);
  assert.equal((await doc(alpha.id)).text, 'Alpha second version, now a longer text than before.');
  assert.equal(changed.position, Math.round(10 * 53 / 33));

  // Deleted: hidden and its library text removed; back again: the same document, shown again.
  const beta = items.find(item => item.title === 'beta');
  unlinkSync(join(folder, 'beta.md'));
  await settle();
  assert.equal((await list()).some(item => item.id === beta.id), false);
  assert.equal(existsSync(join(dir, 'docs', `${beta.id}.md`)), false);
  writeFileSync(join(folder, 'beta.md'), '# Beta heading\n\nBeta is back.');
  await settle();
  assert.equal((await doc(beta.id)).text, '# Beta heading\n\nBeta is back.');

  // Removed by the user: stays hidden even when the file changes, and the file stays where it is.
  const gamma = items.find(item => item.title === 'gamma');
  await reader.routes['POST /api/reader/remove'](null, { id: gamma.id });
  writeFileSync(join(folder, 'sub', 'gamma.markdown'), 'Gamma edited.');
  utimesSync(join(folder, 'sub', 'gamma.markdown'), new Date(), new Date(Date.now() + 9000));
  await settle();
  assert.equal((await list()).some(item => item.id === gamma.id), false);
  assert.ok(existsSync(join(folder, 'sub', 'gamma.markdown')));

  // The bridge wrote nothing in the folder: only the test's own writes changed it.
  const after = snapshot(folder);
  assert.deepEqual(Object.keys(after).sort(), ['.hidden.txt', 'alpha.txt', 'beta.md', 'ignored.docx', 'sub/gamma.markdown']);
  assert.equal(after['ignored.docx'], before['ignored.docx']);
  await reader.close();
});

// A scan asked for while another runs (2026-12-04, task flaky-tests): a change made before the request must be in
// the answer. The test above failed under load when its own scan joined the watcher's debounced scan, which had
// listed the folder before the change. Deterministic here: the running scan is held inside its intake (the read of
// one new file), the change and the request happen while it is held, and no watcher runs (a no-op watch), so no
// other scan can pick the change up. Before the fix the request got the held scan and the old text stayed.
test('Reader folder: a scan asked for during a running scan sees a change made before the request', async t => {
  let readStarted, hold = null;
  const reading = new Promise(resolve => { readStarted = resolve; });
  const { folder, reader, list, doc, settle } = setup(t, {
    watch: () => ({ close() {}, on() {} }),
    readFile: async path => {
      if (hold && path.endsWith('slow.txt')) {
        readStarted();
        await hold;
      }
      return readFile(path);
    },
  });
  await reader.start();
  writeFileSync(join(folder, 'alpha.txt'), 'Alpha first version.');
  await settle();
  const alpha = (await list()).find(item => item.title === 'alpha');
  assert.equal((await doc(alpha.id)).text, 'Alpha first version.');
  let release;
  hold = new Promise(resolve => { release = resolve; });
  writeFileSync(join(folder, 'slow.txt'), 'A file whose read is held.');
  const running = reader.scan();
  // The running scan has listed the folder (alpha unchanged) and waits inside its intake.
  await reading;
  writeFileSync(join(folder, 'alpha.txt'), 'Alpha second version, written during the scan.');
  utimesSync(join(folder, 'alpha.txt'), new Date(), new Date(Date.now() + 5000));
  const asked = reader.scan();
  release();
  await Promise.all([running, asked]);
  await reader.idle();
  assert.equal((await doc(alpha.id)).text, 'Alpha second version, written during the scan.');
  assert.ok((await list()).some(item => item.title === 'slow'), 'the held file was added too');
});

test('Reader folder: links and junctions out of the folder are not followed', async t => {
  const { folder, reader, list, settle } = setup(t);
  await reader.start();
  const outside = tempDir(t, 'hud-reader-outside-');
  writeFileSync(join(outside, 'secret.txt'), 'Outside the reader folder.');
  // A directory junction (Windows) or directory link (macOS): created without admin rights.
  symlinkSync(outside, join(folder, 'linked'), process.platform === 'win32' ? 'junction' : 'dir');
  let fileLink = true;
  try { symlinkSync(join(outside, 'secret.txt'), join(folder, 'link.txt'), 'file'); } catch { fileLink = false; }
  writeFileSync(join(folder, 'inside.txt'), 'Inside.');
  await settle();
  assert.deepEqual((await list()).map(item => item.title), ['inside']);
  const { files } = await scanFolder(folder);
  assert.deepEqual([...files.keys()], ['inside.txt'], `file link created: ${fileLink}`);
  await reader.close();
});

test('Reader folder: a file that cannot be read yet (an online-only cloud file) is retried later', async t => {
  let clock = 1_000_000;
  let failures = 0;
  const readFileStub = async path => {
    if (path.endsWith('cloud.txt') && failures < 1) {
      failures++;
      throw Object.assign(new Error('The cloud operation was not completed'), { code: 'EBUSY' });
    }
    return readFile(path);
  };
  const { folder, reader, list, settle } = setup(t, { readFile: readFileStub, now: () => clock });
  await reader.start();
  writeFileSync(join(folder, 'cloud.txt'), 'Downloaded on the second try.');
  await settle();
  assert.deepEqual(await list(), [], 'no document until the file can be read');
  await settle();
  assert.deepEqual(await list(), [], 'not retried before its back-off time');
  clock += 16_000;
  await settle();
  const [item] = await list();
  assert.equal(item.title, 'cloud');
  assert.equal(item.status, 'ready');
  assert.equal(failures, 1);
  await reader.close();
});

test('Reader folder: PDFs use the text layer; a scan without text and a file over 50 MB fail with a reason', async t => {
  const { folder, reader, list, doc, settle } = setup(t);
  await reader.start();
  writeFileSync(join(folder, 'field notes.pdf'), articlePdf());
  writeFileSync(join(folder, 'scan.pdf'), scannedPdf());
  const fd = openSync(join(folder, 'huge.txt'), 'w');
  ftruncateSync(fd, 50 * 1024 * 1024 + 1);
  closeSync(fd);
  await settle();
  const items = await list();
  const by = title => items.find(item => item.title === title);
  assert.equal(by('field notes').status, 'ready');
  assert.equal(by('field notes').kind, 'pdf');
  assert.equal(by('field notes').engine, 'text');
  assert.match((await doc(by('field notes').id)).text, /^# Quarterly Field Notes\n\nThe first paragraph starts on this line and continues/);
  assert.deepEqual([by('scan').status, by('scan').error, by('scan').engine], ['failed', 'scanned PDF: no text layer', null]);
  assert.deepEqual([by('huge').status, by('huge').error], ['failed', 'file over 50 MB']);
  await reader.close();
});

test('Reader folder: the default is the Documents known folder (Windows registry, OneDrive aware) or ~/Documents', async () => {
  const output = '\r\nHKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders\r\n    Personal    REG_EXPAND_SZ    %OneDrive%\\Documents\r\n\r\n';
  assert.equal(registryValue(output, 'Personal'), '%OneDrive%\\Documents');
  assert.equal(expandWindowsVariables('%OneDrive%\\Documents', { OneDrive: 'D:\\Users\\Example\\OneDrive' }), 'D:\\Users\\Example\\OneDrive\\Documents');
  const query = async (key, name) => key.endsWith('User Shell Folders') && name === 'Personal' ? '%USERPROFILE%\\Documents' : null;
  assert.equal(await documentsFolder({ platform: 'win32', env: { USERPROFILE: 'C:\\Users\\example' }, home: 'C:\\Users\\example', query }),
    'C:\\Users\\example\\Documents');
  const unset = async () => null;
  assert.equal(await documentsFolder({ platform: 'darwin', env: {}, home: '/Users/example', query: unset }), join('/Users/example', 'Documents'));
});
