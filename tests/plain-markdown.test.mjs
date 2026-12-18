import test from 'node:test';
import assert from 'node:assert/strict';
import { appLoader } from './app-loader.mjs';

const { plainMarkdown } = appLoader()('text');

test('plainMarkdown strips emphasis and code markers and keeps the words', () => {
  assert.equal(plainMarkdown('> Beta **1.0.436** is out, see `app/app.json` and `npm test`.'), '> Beta 1.0.436 is out, see app/app.json and npm test.');
  assert.equal(plainMarkdown('__bold__ and *italic* and _italic_ and ~~gone~~'), 'bold and italic and italic and gone');
  assert.equal(plainMarkdown('**`code`** inside bold'), 'code inside bold');
  assert.equal(plainMarkdown('`a *b* c` stays literal inside'), 'a *b* c stays literal inside');
});

test('plainMarkdown leaves snake_case, arithmetic, bullets and a lone asterisk alone', () => {
  for (const line of ['use snake_case_names here', '2 * 3 * 4 = 24', '* a bullet', '- another', 'a lone * star', 'file_name_v2.txt']) {
    assert.equal(plainMarkdown(line), line, line);
  }
});

test('plainMarkdown keeps the line count and the turn prefixes, drops fences, leaves fenced text exactly', () => {
  const text = ['/ question with **bold**', '> ```js', 'const a = `**x**` * 2;', '```', '> **done**'].join('\n');
  const out = plainMarkdown(text);
  assert.equal(out.split('\n').length, text.split('\n').length);
  assert.deepEqual(out.split('\n'), ['/ question with bold', '> ', 'const a = `**x**` * 2;', '', '> done']);
});
