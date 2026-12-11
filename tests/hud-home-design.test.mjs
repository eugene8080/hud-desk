// HUD home editor (docs/hud-home): the pure renderer block, the default design and the presets.
// Runs the page's HUD-PURE and HUD-SAMPLES blocks in Node with a recording canvas context, so the
// suite needs no browser. scripts/check-hud-home-editor.mjs does the in-browser checks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../docs/hud-home/', import.meta.url);
const html = readFileSync(fileURLToPath(new URL('hud-home-editor.html', root)), 'utf8');
const jsonc = readFileSync(fileURLToPath(new URL('hud-home-design.jsonc', root)), 'utf8');

function block(name) {
  const a = html.indexOf(`/* BEGIN ${name}`);
  const b = html.indexOf(`/* END ${name}`);
  assert.ok(a >= 0 && b > a, `block ${name} is marked in the page`);
  return html.slice(a, b);
}
const pure = block('HUD-PURE');
// eslint-disable-next-line no-new-func
const { HUD, HUD_SAMPLES } = new Function(`${pure}\n${block('HUD-SAMPLES')}\nreturn { HUD, HUD_SAMPLES };`)();

// A context that accepts every call the renderer makes and counts strokes.
function recorder() {
  const calls = { stroke: 0, fill: 0 };
  const target = { stroke() { calls.stroke++; }, fill() { calls.fill++; } };
  const ctx = new Proxy(target, {
    get: (t, k) => (k in t ? t[k] : () => {}),
    set: (t, k, v) => { t[k] = v; return true; },
  });
  return { ctx, calls };
}

const embedded = JSON.parse(/<script type="application\/json" id="hud-default-design">([\s\S]*?)<\/script>/.exec(html)[1]);

test('the renderer block touches no DOM or clock', () => {
  for (const word of [/document\./, /window\./, /localStorage/, /Date\.now/, /new Date\(\)/, /fetch\(/, /XMLHttpRequest/, /requestAnimationFrame/]) {
    assert.equal(word.test(pure), false, `HUD-PURE must not use ${word}`);
  }
});

test('the .jsonc default design matches the page default and validates unchanged', () => {
  const fromFile = JSON.parse(HUD.stripJsonComments(jsonc));
  assert.deepEqual(fromFile, embedded);
  assert.deepEqual(HUD.validateDesign(embedded), embedded);
});

test('the default design has at least four dials, two tapes, one module tape and a clear centre', () => {
  const kinds = embedded.slots.map((s) => s.kind);
  assert.ok(kinds.filter((k) => k === 'dial').length >= 4);
  assert.ok(kinds.filter((k) => k === 'tape').length >= 2);
  assert.equal(kinds.filter((k) => k === 'modules').length, 1);
  const D = HUD.validateDesign(embedded);
  const { ctx } = recorder();
  const R = HUD.drawHud(ctx, HUD_SAMPLES.presetData('busy-day'), D);
  const kc = D.global.keepClear;
  const box = [288 - kc.w / 2, 144 - kc.h / 2, 288 + kc.w / 2, 144 + kc.h / 2];
  for (const s of R.slots) {
    if (s.kind === 'ladder') continue;
    const hit = s.box[0] < box[2] && s.box[2] > box[0] && s.box[1] < box[3] && s.box[3] > box[1];
    assert.equal(hit, false, `${s.id} enters the keep-clear box`);
  }
});

test('every preset renders every slot with no text off the canvas', () => {
  for (const p of HUD_SAMPLES.PRESETS) {
    const D = HUD.validateDesign(HUD_SAMPLES.presetDesign(p.id, HUD.validateDesign(embedded)));
    const { ctx, calls } = recorder();
    const R = HUD.drawHud(ctx, HUD_SAMPLES.presetData(p.id), D);
    assert.deepEqual(R.warnings, [], `${p.id}: ${R.warnings.join('; ')}`);
    assert.equal(R.slots.length, D.slots.filter((s) => s.show).length);
    assert.ok(calls.stroke > 100, `${p.id} drew strokes`);
  }
});

test('long text is clipped with an ellipsis inside its slot', () => {
  const D = HUD.validateDesign(embedded);
  const { ctx } = recorder();
  const R = HUD.drawHud(ctx, HUD_SAMPLES.presetData('long-text'), D);
  const clipped = R.texts.filter((t) => t.clipped);
  assert.ok(clipped.some((t) => t.slot === 'msgs'), 'message lines are clipped');
  assert.ok(clipped.every((t) => t.text.endsWith('…') || t.text === ''));
  for (const t of R.texts.filter((x) => x.slot === 'msgs' || x.slot === 'code')) {
    const s = D.slots.find((x) => x.id === t.slot);
    assert.ok(t.x0 >= s.x - s.w / 2 - 0.01 && t.x1 <= s.x + s.w / 2 + 0.01, `${t.slot} "${t.text}" stays in its width`);
  }
});

test('every catalogue field resolves on the sample data and every kind draws', () => {
  const data = HUD_SAMPLES.presetData('busy-day');
  for (const f of HUD.FIELDS) {
    const r = HUD.resolveField(f.id, {}, data);
    assert.equal(typeof r.short, 'string', f.id);
    if (!['list', 'rose', 'modules', 'none'].includes(f.type)) assert.notEqual(r.text, '--', `${f.id} has a sample value`);
  }
  const slots = Object.entries(HUD.KINDS).map(([kind, K], i) => ({ id: `k${i}`, kind, field: K.defField, x: 288, y: 144 }));
  const D = HUD.validateDesign({ version: 1, slots });
  for (const kind of Object.keys(HUD.KINDS)) assert.ok(D.slots.some((s) => s.kind === kind));
  const { ctx } = recorder();
  const R = HUD.drawHud(ctx, data, D);
  assert.equal(R.slots.length, slots.length);
});

test('market countdowns follow the exchange calendar of the sample time', () => {
  // Friday 2026-12-11 21:10 at UTC+8 = 08:10 in New York: NYSE opens in 80 minutes.
  const d = HUD_SAMPLES.presetData('investor-morning');
  assert.equal(HUD.resolveField('market.open', { exchange: 'NYSE' }, d).text, '1H20');
  assert.equal(HUD.resolveField('market.open', { exchange: 'HKEX' }, d).text, '2D12'); // Friday evening -> Monday 09:30
  assert.equal(HUD.resolveField('market.close', { exchange: 'LSE' }, d).text, '3H20'); // 13:10 in London, closes 16:30
  assert.equal(HUD.resolveField('market.open', { exchange: 'LSE' }, d).text, 'OPEN');
});

test('validateDesign refuses bad input and round-trips its own text', () => {
  assert.throws(() => HUD.validateDesign({ version: 2, slots: [] }), /version/);
  assert.throws(() => HUD.validateDesign({ version: 1, slots: [{ kind: 'pie' }] }), /kind/);
  assert.throws(() => HUD.validateDesign({ version: 1, slots: [{ kind: 'dial', field: 'feed.messages' }] }), /cannot show/);
  assert.throws(() => HUD.validateDesign({ version: 1, slots: [{ kind: 'modules' }, { kind: 'modules' }] }), /one modules/);
  assert.throws(() => HUD.validateDesign({ version: 1, slots: [{ kind: 'dial', x: 'left' }] }), /number/);
  const D = HUD.validateDesign(embedded);
  assert.deepEqual(HUD.validateDesign(JSON.parse(HUD.designText(D))), D);
});
