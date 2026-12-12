import assert from 'node:assert/strict';
import fs from 'node:fs';
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

test('two first-run callers keep the pairing token and topic created by the first writer', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'hud-first-run-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const copy = join(directory, 'secrets.mjs');
  await copyFile(new URL('../bridge/secrets.mjs', import.meta.url), copy);
  const { token, topic } = await import(pathToFileURL(copy).href);
  // The other startup process publishes its value just before this caller writes.
  const writeFile = fs.writeFileSync;
  const write = t.mock.method(fs, 'writeFileSync', (file, value, options) => {
    writeFile(file, 'fixture-first-writer', { flag: 'wx' });
    return writeFile(file, value, options);
  });
  syncBuiltinESMExports();
  t.after(() => { write.mock.restore(); syncBuiltinESMExports(); });

  assert.equal(token(), 'fixture-first-writer');
  assert.equal(topic(), 'fixture-first-writer');
  for (const name of ['.token', '.topic']) {
    assert.equal(await readFile(join(directory, name), 'utf8'), 'fixture-first-writer');
  }
});
