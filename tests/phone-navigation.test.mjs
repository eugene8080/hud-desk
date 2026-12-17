import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { appLoader } from './app-loader.mjs';

test('phone templates, translations, and code cannot add navigating anchors or open a browser window', () => {
  const app = new URL('../app/', import.meta.url);
  const files = ['index.html', 'markets.html', ...readdirSync(new URL('src/', app), { recursive: true })
    .filter(path => /\.[cm]?[jt]sx?$/.test(path)).map(path => `src/${path}`)];
  for (const file of files) {
    const source = readFileSync(new URL(file.replaceAll('\\', '/'), app), 'utf8');
    // Includes static HTML, HTML embedded in strings (including locale strings),
    // and the factories used by the phone modules to create DOM elements.
    assert.equal(source.match(/<a(?=[\s/>])|\b(?:createElement|createElementNS|el)\s*\([^\n)]*?['"`]a['"`]/i)?.[0], undefined, file);
    // The one allowed navigation: openInPlace() in in-place-link.ts, for the explicit money-link list (2026-12-18).
    const navigating = source.match(/\b(?:window|globalThis)\s*\.\s*open\s*\(|\b(?:window|document|top|self|globalThis)\.location\s*=(?!=)|\blocation\s*\.\s*(?:assign\s*\(|replace\s*\(|href\s*=(?!=))/)?.[0];
    assert.equal(file === 'src/in-place-link.ts' ? navigating?.replace(/^location\s*\.\s*assign\s*\($/, '') || undefined : navigating, undefined, file);
  }
});

test('an external destination is shown as selectable text and copied without changing the page', async () => {
  const { document, window } = parseHTML(`<!doctype html><html><body>
    <button type="button" data-external-url="https://example.org/register"><span>Get a key</span></button>
  </body></html>`);
  const copied = [];
  // Use the copy-command fallback with the same document and modal as the actual UI.
  document.execCommand = command => {
    assert.equal(command, 'copy');
    copied.push(document.querySelector('textarea[aria-hidden="true"]').value);
    return true;
  };
  document.createElement('textarea').constructor.prototype.select ??= function () {};
  const { installExternalUrls } = appLoader()('external-url.ts');
  installExternalUrls(document);
  const sheet = document.querySelector('dialog');
  sheet.showModal = () => { sheet.open = true; };
  sheet.close = () => { sheet.open = false; };
  document.querySelector('span').dispatchEvent(new window.Event('click', { bubbles: true }));
  assert.equal(sheet.open, true);
  assert.equal(sheet.querySelector('h2').textContent, 'Get a key');
  assert.equal(sheet.querySelector('textarea').value, 'https://example.org/register');
  assert.equal(document.querySelector('a'), null);
  const [copy, close] = sheet.querySelectorAll('button');
  copy.click();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(copied, ['https://example.org/register']);
  assert.match(sheet.querySelector('[role="status"]').textContent, /Copied/);
  close.click();
  assert.equal(sheet.open, false);
});
