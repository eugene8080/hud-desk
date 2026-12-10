import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import ts from '../app/node_modules/typescript/lib/typescript.js';

const providerSource = await readFile(new URL('../app/src/markets-twelve-data.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(providerSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const { normalizeTwelveDataQuote, requestTwelveDataDetail } = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`
);

const quote = { name: 'Imaginary Foundry', close: '42.50', currency: 'USD', percent_change: '-1.25', timestamp: 1768500000, last_quote_at: 1768509900 };

test('Twelve Data uses the last quote time and keeps missing values unknown', () => {
  const asOf = '2026-01-15T20:46:00.000Z';
  const result = normalizeTwelveDataQuote(quote, 'DEMO', asOf);
  assert.deepEqual(result, {
    symbol: 'DEMO', name: 'Imaginary Foundry', last: 42.5, currency: 'USD',
    change: undefined, changePct: -1.25, time: new Date(quote.last_quote_at * 1000).toISOString(), asOf,
  });
  assert.equal(normalizeTwelveDataQuote({ ...quote, last_quote_at: undefined }, 'DEMO', asOf).time, undefined);
  assert.throws(() => normalizeTwelveDataQuote({ ...quote, close: '' }, 'DEMO', asOf), /price and currency/);
});

test('Twelve Data keeps the credential in the auth header and rejects redirects', async () => {
  const read = async (url, options) => {
    assert.equal(url.href, 'https://api.twelvedata.com/quote?symbol=DEMO');
    assert.equal(options.headers.Authorization, 'apikey invented-test-key');
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit');
    return Response.json(quote);
  };
  const answer = await requestTwelveDataDetail('DEMO', 'invented-test-key', read);
  assert.equal(answer.quote.last, 42.5);
  assert.equal(answer.source, 'Twelve Data');
  assert.match(answer.delayNote, /unspecified/i);
  assert.equal(answer.asOf, answer.quote.asOf);
});

test('Twelve Data recognizes both HTTP and JSON quota errors without surfacing upstream text', async () => {
  const secret = 'invented-test-key';
  for (const status of [200, 429]) {
    await assert.rejects(requestTwelveDataDetail('DEMO', secret, async () =>
      Response.json({ status: 'error', code: 429, message: secret }, { status })),
    error => /credit limit/.test(error.message) && !error.message.includes(secret));
  }
  await assert.rejects(requestTwelveDataDetail('DEMO', secret, async () => {
    throw new Error(secret);
  }), error => /Could not reach/.test(error.message) && !error.message.includes(secret));
});

test('HUD Markets has separate phone networking permissions', async () => {
  const get = name => readFile(new URL(`../app/${name}`, import.meta.url), 'utf8').then(JSON.parse);
  const [markets, desk] = await Promise.all([get('app.markets.json'), get('app.json')]);
  assert.equal(markets.package_id, 'com.eugene8080.hudmarkets');
  assert.equal(markets.entrypoint, 'markets.html');
  assert.deepEqual(markets.permissions.map(({ name, whitelist }) => [name, whitelist]), [
    ['network', ['https://api.twelvedata.com']],
  ]);
  assert.notEqual(desk.package_id, markets.package_id);
  assert.deepEqual(desk.permissions.find(permission => permission.name === 'network').whitelist, []);
});
