// POST /api/diag/page (worker page-limits, 2026-12-08): the app reports a page the glasses rejected as one line of sizes.
// The route sits behind the pairing token and logs '[app] <line>'; unexpected characters are replaced, the line is capped.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request as httpRequest } from 'node:http';
import test from 'node:test';
import { createBridge } from '../bridge/server.mjs';

function post(port, body, token) {
  return new Promise((resolve, reject) => {
    const req = httpRequest({ host: '127.0.0.1', port, path: '/api/diag/page', method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) } }, async response => {
      let raw = '';
      for await (const chunk of response) raw += chunk;
      resolve({ status: response.statusCode, data: raw ? JSON.parse(raw) : null });
    });
    req.on('error', reject);
    req.end(JSON.stringify(body));
  });
}

test('the page-rejected route needs the token, logs one sanitized line and answers ok', async t => {
  const server = createBridge({ token: 'bridge-fixture', mailConfig: null, beeperConfig: {}, privateHosts: ['127.0.0.1'] }).listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const port = server.address().port;
  const logged = [];
  const original = console.log;
  console.log = (...args) => { logged.push(args.join(' ')); };
  try {
    assert.equal((await post(port, { line: 'page rejected kind=voice text:body=10B' })).status, 401);
    const answer = await post(port, { line: 'page rejected kind=voice text:body=10B | menu name bytes 32>24\n<script>secret text</script>' }, 'bridge-fixture');
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.data, { ok: true });
    const long = await post(port, { line: 'x'.repeat(5000) }, 'bridge-fixture');
    assert.equal(long.status, 200);
    const stock = await post(port, { line: 'Stock decision chosen raw=[騰訊\nHK] query=[700 HK] order=[bloomberg] listing=[700 HK Equity]' }, 'bridge-fixture');
    assert.equal(stock.status, 200);
  } finally { console.log = original; }
  const lines = logged.filter(line => line.startsWith('[app] '));
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^\[app\] page rejected kind=voice text:body=10B \| menu name bytes 32>24\?\?script>secret text\?\/script>$/);
  assert.ok(lines[1].length <= 6 + 600);
  assert.equal(lines[2], '[app] Stock decision chosen raw=[騰訊?HK] query=[700 HK] order=[bloomberg] listing=[700 HK Equity]');
});
