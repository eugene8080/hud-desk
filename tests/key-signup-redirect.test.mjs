// The short sign-up addresses (2026-12-18): site/fmp and site/twelve-data redirect to the app's sign-up constants, are
// generated from them (so one constant change switches the redirect), and carry no script of ours.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { redirectPage, REDIRECTS } from '../scripts/build-site-redirects.mjs';
import { appLoader } from './app-loader.mjs';

const load = appLoader();
const repo = fileURLToPath(new URL('../', import.meta.url));
const read = path => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
const fmp = load('markets-fmp.ts');
const twelve = load('markets-twelve-data.ts');
const site = 'https://eugene8080.github.io/hud-desk/';

test('the short addresses sit on our site', () => {
  assert.equal(fmp.FMP_SHORT_URL, `${site}fmp`);
  assert.equal(twelve.TWELVE_DATA_SHORT_URL, `${site}twelve-data`);
});

for (const [dir, constant] of [['fmp', () => fmp.FMP_SIGNUP_URL], ['twelve-data', () => twelve.TWELVE_DATA_SIGNUP_URL]]) {
  test(`site/${dir}/index.html redirects to the sign-up constant, with a visible fallback`, () => {
    const page = read(join(repo, 'site', dir, 'index.html'));
    const target = constant();
    assert.ok(page.includes(`<meta http-equiv="refresh" content="0; url=${target}">`), 'instant redirect');
    assert.ok(page.includes(`<a href="${target}">`), 'visible fallback link');
    assert.doesNotMatch(page, /<script/i, 'no scripts, no tracking of our own');
    // Up to date with the generator: a changed constant that was not regenerated fails here.
    const entry = REDIRECTS.find(item => item.dir === dir);
    assert.equal(page, redirectPage({ ...entry, target }));
  });
}

test('the redirect generator refuses a target that is not https', () => {
  assert.throws(() => redirectPage({ title: 'x', label: 'x', target: 'http://example.org/' }), /https/);
  assert.throws(() => redirectPage({ title: 'x', label: 'x', target: 'javascript:alert(1)' }), /https/);
});
