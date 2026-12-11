// HUD home editor (docs/hud-home): the pure renderer block, the starting designs and the presets.
// Runs the page's HUD-FONTS, HUD-PURE and HUD-SAMPLES blocks in Node with a recording canvas
// context, so the suite needs no browser. scripts/check-hud-home-editor.mjs does the in-browser
// checks (keyboard, every control, round trips, previews).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../docs/hud-home/', import.meta.url);
const html = readFileSync(fileURLToPath(new URL('hud-home-editor.html', root)), 'utf8');
const jsonc = readFileSync(fileURLToPath(new URL('hud-home-design.jsonc', root)), 'utf8');
const v1 = readFileSync(fileURLToPath(new URL('./fixtures/hud-home-design-v1.jsonc', import.meta.url)), 'utf8');

function block(name) {
  const a = html.indexOf(`/* BEGIN ${name}`);
  const b = html.indexOf(`/* END ${name}`);
  assert.ok(a >= 0 && b > a, `block ${name} is marked in the page`);
  return html.slice(a, b);
}
const pure = block('HUD-PURE');
// eslint-disable-next-line no-new-func
const { HUD, HUD_SAMPLES } = new Function(`${block('HUD-FONTS')}\n${pure}\n${block('HUD-SAMPLES')}\nreturn { HUD, HUD_SAMPLES };`)();

// A context that accepts every call the renderer makes and counts fills and strokes.
function recorder() {
  const calls = { fillRect: 0, stroke: 0 };
  const target = { fillRect() { calls.fillRect++; }, stroke() { calls.stroke++; } };
  const ctx = new Proxy(target, {
    get: (t, k) => (k in t ? t[k] : () => {}),
    set: (t, k, v) => { t[k] = v; return true; },
  });
  return { ctx, calls };
}

const designs = JSON.parse(/<script type="application\/json" id="hud-default-designs">([\s\S]*?)<\/script>/.exec(html)[1]);
const keepBox = (D) => { const kc = D.global.keepClear; return [288 - kc.w / 2, 144 - kc.h / 2, 288 + kc.w / 2, 144 + kc.h / 2]; };
const hits = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

test('the renderer block touches no DOM or clock', () => {
  for (const word of [/document\./, /window\./, /localStorage/, /Date\.now/, /new Date\(\)/, /fetch\(/, /XMLHttpRequest/, /requestAnimationFrame/]) {
    assert.equal(word.test(pure), false, `HUD-PURE must not use ${word}`);
  }
});

test('the page carries the fonts the font generator writes from the app tables', () => {
  execFileSync(process.execPath, ['scripts/build-hud-home-fonts.mjs', '--check'], { cwd: fileURLToPath(new URL('..', import.meta.url)), stdio: 'pipe' });
  const fine = readFileSync(fileURLToPath(new URL('../app/src/fine-text.ts', import.meta.url)), 'utf8');
  for (const id of ['scientifica', 'terminus', 'departure', 'helv17', 'galmuri14']) {
    assert.ok(fine.includes(`${id}:`), `${id} is an app font`);
    assert.ok(HUD.FONTS[id], `${id} is in the editor`);
  }
});

test('the .jsonc design equals the first starting design, and every starting design validates unchanged', () => {
  assert.deepEqual(JSON.parse(HUD.stripJsonComments(jsonc)), designs[0]);
  assert.ok(designs.length >= 4 && designs.length <= 6, `${designs.length} starting designs`);
  assert.equal(new Set(designs.map((d) => d.name)).size, designs.length, 'names are distinct');
  for (const d of designs) assert.deepEqual(HUD.validateDesign(d), d, d.name);
});

test('every starting design draws every slot with every preset: no text off the canvas, centre clear, inside the safe edge', () => {
  for (const d of designs) {
    const D = HUD.validateDesign(d), kb = keepBox(D), sf = D.global.safe;
    for (const p of HUD_SAMPLES.PRESETS) {
      const { ctx, calls } = recorder();
      const R = HUD.drawHud(ctx, HUD_SAMPLES.presetData(p.id), D);
      assert.deepEqual(R.warnings, [], `${d.name}/${p.id}: ${R.warnings.join('; ')}`);
      assert.equal(R.slots.length, D.slots.filter((s) => s.show).length);
      for (const s of R.slots) {
        assert.equal(hits(s.box, kb), false, `${d.name}/${p.id}: ${s.id} enters the keep-clear box`);
        if (s.kind !== 'arc') assert.ok(s.box[0] >= sf && s.box[1] >= sf && s.box[2] <= 576 - sf && s.box[3] <= 288 - sf, `${d.name}/${p.id}: ${s.id} crosses the safe edge ${s.box.map(Math.round)}`);
      }
      assert.ok(calls.fillRect > 500, `${d.name}/${p.id} drew pixels`);
    }
  }
});

// Which pixels one slot lights (its labels included): the slot drawn alone into a recording context.
// Black fills (a readout clearing the marks under it) are not ink.
function slotMask(D, slot, data) {
  const m = new Uint8Array(576 * 288);
  let style = '';
  const ctx = new Proxy({
    fillRect(x, y, w, h) {
      if (style === '#000') return;
      for (let j = Math.max(0, y); j < Math.min(288, y + h); j++) for (let i = Math.max(0, x); i < Math.min(576, x + w); i++) m[j * 576 + i] = 1;
    },
  }, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { if (k === 'fillStyle') style = v; return true; } });
  HUD.drawHud(ctx, data, { ...D, slots: [slot] });
  return m;
}
// The first pixel of mask A that has a pixel of mask B within gap px (a square neighbourhood), or null.
function nearPixel(A, B, gap) {
  for (let y = 0; y < 288; y++) for (let x = 0; x < 576; x++) {
    if (!A[y * 576 + x]) continue;
    for (let dy = -gap; dy <= gap; dy++) for (let dx = -gap; dx <= gap; dx++) {
      const X = x + dx, Y = y + dy;
      if (X >= 0 && X < 576 && Y >= 0 && Y < 288 && B[Y * 576 + X]) return [x, y];
    }
  }
  return null;
}

test('no two slots of a starting design draw within 4 px of each other, labels included, with any preset', () => {
  for (const d of designs) {
    const D = HUD.validateDesign(d);
    for (const p of HUD_SAMPLES.PRESETS) {
      const data = HUD_SAMPLES.presetData(p.id), masks = D.slots.map((s) => slotMask(D, s, data));
      for (let a = 0; a < masks.length; a++) for (let b = a + 1; b < masks.length; b++) {
        const hit = nearPixel(masks[a], masks[b], 4);
        assert.equal(hit, null, `${d.name}/${p.id}: ${D.slots[a].id} and ${D.slots[b].id} touch near ${hit}`);
      }
    }
  }
});

test('pixel mode draws with fillRect only (whole pixels, no anti-aliased paths)', () => {
  const D = HUD.validateDesign(designs[0]);
  const { ctx, calls } = recorder();
  HUD.drawHud(ctx, HUD_SAMPLES.presetData('busy-day'), D);
  assert.equal(calls.stroke, 0);
  const smooth = recorder();
  HUD.drawHud(smooth.ctx, HUD_SAMPLES.presetData('busy-day'), D, { mode: 'smooth' });
  assert.ok(smooth.calls.stroke > 0, 'smooth mode strokes paths');
});

test('line weight is whole pixels, global and per slot', () => {
  // Record every 1-pixel-thick rectangle a straight scale line makes, by its thickness.
  const widths = (D) => {
    const seen = [];
    const ctx = new Proxy({ fillRect(x, y, w, h) { seen.push(Math.min(w, h)); } }, { get: (t, k) => (k in t ? t[k] : () => {}), set: () => true });
    HUD.drawHud(ctx, HUD_SAMPLES.presetData('busy-day'), D);
    return seen;
  };
  const one = { version: 2, slots: [{ id: 't', kind: 'tape', field: 'claude.5h', x: 100, y: 144 }] };
  const thick = HUD.validateDesign({ ...one, global: { line: 3 } });
  assert.ok(widths(thick).includes(3), 'global line 3 draws 3 px lines');
  const slot = HUD.validateDesign({ version: 2, global: { line: 1 }, slots: [{ ...one.slots[0], line: 4 }] });
  assert.ok(widths(slot).includes(4), 'a slot line of 4 overrides the global 1');
  assert.equal(HUD.validateDesign({ version: 2, global: { line: 2.6 }, slots: [] }).global.line, 3, 'rounded to whole pixels');
});

test('text sizes are whole numbers and fonts are per slot', () => {
  const D = HUD.validateDesign({ version: 2, slots: [{ id: 'a', kind: 'readout', field: 'time.clock', scale: 2.4, font: 'departure', x: 288, y: 40 }, { id: 'b', kind: 'readout', field: 'time.clock', font: 'no-such-font', x: 288, y: 240 }] });
  assert.equal(D.slots[0].scale, 2);
  assert.equal(D.slots[1].font, '', 'an unknown font falls back to the global font');
  const { ctx } = recorder();
  const R = HUD.drawHud(ctx, HUD_SAMPLES.presetData('busy-day'), D);
  const a = R.texts.find((t) => t.slot === 'a' && t.text === '14:32'), b = R.texts.find((t) => t.slot === 'b' && t.text === '14:32');
  assert.ok(a.x1 - a.x0 > (b.x1 - b.x0) * 1.5, 'the 2x Departure clock is wider than the 1x Terminus one');
  assert.ok(Number.isInteger(a.x0) && Number.isInteger(a.y0), 'text sits on whole pixels');
});

test('long text is clipped with an ellipsis inside its slot', () => {
  const D = HUD.validateDesign(designs[0]);
  const { ctx } = recorder();
  const R = HUD.drawHud(ctx, HUD_SAMPLES.presetData('long-text'), D);
  const clipped = R.texts.filter((t) => t.clipped);
  assert.ok(clipped.some((t) => t.slot === 'code'), 'coding lines are clipped');
  assert.ok(clipped.every((t) => t.text.endsWith('…') || t.text.endsWith('...') || t.text === ''));
  for (const t of R.texts.filter((x) => x.slot === 'code')) {
    const s = D.slots.find((x) => x.id === t.slot);
    assert.ok(t.x0 >= s.x - s.w / 2 - 0.01 && t.x1 <= s.x + s.w / 2 + 0.01, `${t.slot} "${t.text}" stays in its width`);
  }
});

test('every catalogue field resolves on the sample data; every kind draws; nothing is decoration only', () => {
  const data = HUD_SAMPLES.presetData('busy-day');
  for (const f of HUD.FIELDS) {
    const r = HUD.resolveField(f.id, {}, data);
    assert.equal(typeof r.short, 'string', f.id);
    if (!['list', 'rose', 'modules'].includes(f.type)) assert.notEqual(r.text, '--', `${f.id} has a sample value`);
  }
  assert.equal(HUD.FIELD.none, undefined, 'no "no data" field');
  assert.equal(HUD.KINDS.ladder, undefined, 'no pitch marks');
  const slots = Object.entries(HUD.KINDS).map(([kind, K], i) => ({ id: `k${i}`, kind, field: K.defField, x: 288, y: 144 }));
  const D = HUD.validateDesign({ version: 2, slots });
  const { ctx } = recorder();
  assert.equal(HUD.drawHud(ctx, data, D).slots.length, slots.length);
  // The arc is a meter for any numeric field, and still the day rose with day.rose.
  for (const field of ['claude.5h', 'index.move', 'time.clock', 'day.rose']) {
    const R = HUD.drawHud(recorder().ctx, data, HUD.validateDesign({ version: 2, slots: [{ id: 'a', kind: 'arc', field, x: 288, y: 230, r: 300, span: 50 }] }));
    assert.ok(R.texts.length >= 2, `arc ${field} draws its texts`);
  }
});

test('market countdowns follow the exchange calendar of the sample time', () => {
  // Friday 2026-12-11 21:10 at UTC+8 = 08:10 in New York: NYSE opens in 80 minutes.
  const d = HUD_SAMPLES.presetData('investor-morning');
  assert.equal(HUD.resolveField('market.open', { exchange: 'NYSE' }, d).text, '1H20');
  assert.equal(HUD.resolveField('market.open', { exchange: 'HKEX' }, d).text, '2D12'); // Friday evening -> Monday 09:30
  assert.equal(HUD.resolveField('market.close', { exchange: 'LSE' }, d).text, '3H20'); // 13:10 in London, closes 16:30
  assert.equal(HUD.resolveField('market.open', { exchange: 'LSE' }, d).text, 'OPEN');
});

test('a version 1 design imports, upgraded: pitch marks removed, geometry and line weight kept', () => {
  const notes = [];
  const D = HUD.validateDesign(JSON.parse(HUD.stripJsonComments(v1)), notes);
  assert.equal(D.version, 2);
  assert.equal(D.slots.some((s) => s.id === 'ladder'), false);
  assert.ok(notes.some((n) => /ladder/.test(n)) && notes.some((n) => /version 1/.test(n)), notes.join('; '));
  const time = D.slots.find((s) => s.id === 'time');
  assert.equal(time.scale, 2);
  assert.equal(time.w, 240, 'the old scale moved into the size');
  assert.equal(D.slots.find((s) => s.id === 'modules').style, 'rail');
  assert.equal(D.global.line, 1);
  const { ctx } = recorder();
  assert.ok(HUD.drawHud(ctx, HUD_SAMPLES.presetData('busy-day'), D).slots.length > 10);
});

test('validateDesign refuses bad input and round-trips its own text', () => {
  assert.throws(() => HUD.validateDesign({ version: 3, slots: [] }), /version/);
  assert.throws(() => HUD.validateDesign({ version: 2, slots: [{ kind: 'pie' }] }), /kind/);
  assert.throws(() => HUD.validateDesign({ version: 2, slots: [{ kind: 'dial', field: 'feed.messages' }] }), /cannot show/);
  assert.throws(() => HUD.validateDesign({ version: 2, slots: [{ kind: 'modules' }, { kind: 'modules' }] }), /one modules/);
  assert.throws(() => HUD.validateDesign({ version: 2, slots: [{ kind: 'dial', x: 'left' }] }), /number/);
  for (const d of designs) { const D = HUD.validateDesign(d); assert.deepEqual(HUD.validateDesign(JSON.parse(HUD.designText(D))), D); }
});
