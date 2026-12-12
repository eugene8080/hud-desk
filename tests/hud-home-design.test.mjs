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
  const calls = { fillRect: 0, stroke: 0, fillText: 0 };
  const target = { fillRect() { calls.fillRect++; }, stroke() { calls.stroke++; }, fillText() { calls.fillText++; } };
  const ctx = new Proxy(target, {
    get: (t, k) => (k in t ? t[k] : () => {}),
    set: (t, k, v) => { t[k] = v; return true; },
  });
  return { ctx, calls };
}

// A preset's data with every list feed padded to 10 items: each list draws all the lines it can show.
const full = (id) => HUD_SAMPLES.fillLists(HUD_SAMPLES.presetData(id));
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
      const R = HUD.drawHud(ctx, full(p.id), D);
      assert.deepEqual(R.warnings, [], `${d.name}/${p.id}: ${R.warnings.join('; ')}`);
      assert.equal(R.slots.length, D.slots.filter((s) => s.show).length);
      for (const s of R.slots) {
        assert.equal(hits(s.box, kb), false, `${d.name}/${p.id}: ${s.id} enters the keep-clear box`);
        if (s.kind !== 'arc') assert.ok(s.box[0] >= sf && s.box[1] >= sf && s.box[2] <= 576 - sf && s.box[3] <= 288 - sf, `${d.name}/${p.id}: ${s.id} crosses the safe edge ${s.box.map(Math.round)}`);
      }
      assert.ok(calls.stroke + calls.fillText > 20, `${d.name}/${p.id} drew`);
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
      const data = full(p.id), masks = D.slots.map((s) => slotMask(D, s, data));
      for (let a = 0; a < masks.length; a++) for (let b = a + 1; b < masks.length; b++) {
        const hit = nearPixel(masks[a], masks[b], 4);
        assert.equal(hit, null, `${d.name}/${p.id}: ${D.slots[a].id} and ${D.slots[b].id} touch near ${hit}`);
      }
    }
  }
});

// A starting design switched to crisp pixel rendering with pixel fonts.
const pixelDesign = (d) => HUD.validateDesign({ ...d, global: { ...d.global, render: 'pixel', font: 'terminus', labelFont: 'scientifica' } });

test('starting designs render smooth (anti-aliased) with outline fonts by default', () => {
  for (const d of designs) {
    const D = HUD.validateDesign(d);
    assert.equal(D.global.render, 'smooth', d.name);
    assert.ok(HUD.isVector(D.global.font) && HUD.isVector(D.global.labelFont), `${d.name} uses outline fonts`);
    let texts = 0;
    const ctx = new Proxy({ fillText() { texts++; } }, { get: (t, k) => (k in t ? t[k] : () => {}), set: () => true });
    HUD.drawHud(ctx, HUD_SAMPLES.presetData('busy-day'), D);
    assert.ok(texts > 10, `${d.name} draws its text with fillText`);
  }
});

test('the outline fonts are the Garmin faces\' OFL fonts, each with its licence text', () => {
  for (const id of ['chakra', 'chivo', 'robotomono', 'blexmono', 'doto']) {
    assert.ok(HUD.VFONTS[id], id);
    const lic = readFileSync(fileURLToPath(new URL(`../docs/hud-home/fonts/${id}-OFL.txt`, import.meta.url)), 'utf8');
    assert.match(lic, /SIL OPEN FONT LICENSE Version 1\.1/, `${id}-OFL.txt`);
  }
  assert.equal(/Plex/.test(HUD.VFONTS.blexmono.family + HUD.VFONTS.blexmono.name.split('(')[0]), false, 'the subset does not carry the Reserved Font Name');
  assert.ok(HUD.isVariable('chivo') && !HUD.isVariable('chakra'));
});

// Eugene's chosen designs (docs/hud-home/designs/README.md), as exported. They must stay importable as they are:
// a change to keys, field ids or kinds needs an upgrade path in validateDesign().
const chosen = (file) => JSON.parse(readFileSync(fileURLToPath(new URL(`../docs/hud-home/designs/${file}`, import.meta.url)), 'utf8'));
// Imports unchanged, then draws with every preset, lists full; returns the problems found.
function checkChosen(raw) {
  const notes = [], D = HUD.validateDesign(raw, notes), problems = new Set();
  assert.deepEqual(D, raw, 'validateDesign leaves the file as it is');
  assert.deepEqual(notes, [], 'no upgrade notes');
  assert.deepEqual(HUD.validateDesign(JSON.parse(HUD.designText(D))), D, 'export -> import round trip');
  const kb = keepBox(D), sf = D.global.safe;
  for (const p of HUD_SAMPLES.PRESETS) {
    const data = full(p.id), { ctx } = recorder();
    const R = HUD.drawHud(ctx, data, D);
    for (const w of R.warnings) problems.add(w.replace(/text ".*" leaves/, 'text leaves'));
    assert.equal(R.slots.length, D.slots.filter((s) => s.show).length, `${p.id}: every slot drew`);
    for (const r of R.slots) {
      if (hits(r.box, kb)) problems.add(`${r.id}: enters the keep-clear box`);
      if (r.kind !== 'arc' && (r.box[0] < sf || r.box[1] < sf || r.box[2] > 576 - sf || r.box[3] > 288 - sf)) problems.add(`${r.id}: outside the safe edge`);
    }
    const masks = D.slots.map((s) => slotMask(D, s, data));
    for (let a = 0; a < masks.length; a++) for (let b = a + 1; b < masks.length; b++) {
      if (nearPixel(masks[a], masks[b], 4)) problems.add(`${D.slots[a].id} and ${D.slots[b].id} within 4 px`);
    }
  }
  return [...problems].sort();
}

test('the chosen v1 design (docs/hud-home/designs/v1-investor.json) imports unchanged; its only problem is the known one', () => {
  // Found on the G2 (beta 1.0.275): with four messages the lists' last line runs off the bottom of the screen.
  assert.deepEqual(checkChosen(chosen('v1-investor.json')), [
    'agenda: crosses the screen edge', 'agenda: outside the safe edge', 'agenda: text leaves the canvas',
    'msgs: crosses the screen edge', 'msgs: outside the safe edge', 'msgs: text leaves the canvas',
  ]);
});

test('v1.1 (docs/hud-home/designs/v1.1-investor.json) is v1 with only the two lists moved up, and draws clean', () => {
  const v1 = chosen('v1-investor.json'), v11 = chosen('v1.1-investor.json');
  const diff = [];
  for (const [i, s] of v11.slots.entries()) for (const k of Object.keys({ ...s, ...v1.slots[i] })) if (JSON.stringify(s[k]) !== JSON.stringify(v1.slots[i][k])) diff.push(`${s.id}.${k}`);
  assert.deepEqual(diff, ['msgs.y', 'agenda.y'], 'only the lists\' y changed');
  assert.deepEqual({ ...v11, slots: null }, { ...v1, slots: null }, 'name and global unchanged');
  assert.deepEqual(checkChosen(v11), [], 'no errors or warnings, centre clear, inside the safe edge, nothing within 4 px');
});

test('v1.2 (docs/hud-home/designs/v1.2-investor.json) removes Lower right list and draws wide mirrored 7-row bottom lists cleanly', () => {
  const v12 = chosen('v1.2-investor.json');
  assert.equal(v12.slots.find(s => s.id === 'coding'), undefined, 'Lower right list removed');
  const msgs = v12.slots.find(s => s.id === 'msgs');
  const br = v12.slots.find(s => s.id === 'agenda');
  const mod = v12.slots.find(s => s.id === 'modules');
  assert.equal(v12.global.fontSize, 5.5);
  assert.equal(mod.scale, 1);
  assert.equal(mod.w, 240);
  assert.equal(msgs.y, 240);
  assert.equal(msgs.w, 178);
  assert.equal(msgs.lines, 7);
  assert.equal(br.y, 240);
  assert.equal(br.w, 178);
  assert.equal(br.lines, 7);
  assert.equal(br.field, 'feed.codingMessages');
  assert.equal(msgs.mirror, 'agenda');
  assert.equal(br.mirror, 'msgs');
  assert.deepEqual(checkChosen(v12), [], 'every slot (including shrunk 5.5px rail and wide 7-row lists) stays inside safe edge, centre clear, nothing within 4 px');
});

test('pixel mode draws with fillRect only (whole pixels, no anti-aliased paths)', () => {
  const D = pixelDesign(designs[0]);
  const { ctx, calls } = recorder();
  HUD.drawHud(ctx, HUD_SAMPLES.presetData('busy-day'), D);
  assert.equal(calls.stroke, 0);
  const smooth = recorder();
  HUD.drawHud(smooth.ctx, HUD_SAMPLES.presetData('busy-day'), HUD.validateDesign(designs[0]));
  assert.ok(smooth.calls.stroke > 0, 'smooth mode strokes paths');
});

test('line weight: global and per slot; pixel mode draws it in whole pixels', () => {
  // Record every 1-pixel-thick rectangle a straight scale line makes, by its thickness.
  const widths = (D) => {
    const seen = [];
    const ctx = new Proxy({ fillRect(x, y, w, h) { seen.push(Math.min(w, h)); } }, { get: (t, k) => (k in t ? t[k] : () => {}), set: () => true });
    HUD.drawHud(ctx, HUD_SAMPLES.presetData('busy-day'), D);
    return seen;
  };
  const one = { version: 2, slots: [{ id: 't', kind: 'tape', field: 'claude.5h', x: 100, y: 144 }] };
  const thick = HUD.validateDesign({ ...one, global: { line: 3, render: 'pixel' } });
  assert.ok(widths(thick).includes(3), 'global line 3 draws 3 px lines');
  const slot = HUD.validateDesign({ version: 2, global: { line: 1, render: 'pixel' }, slots: [{ ...one.slots[0], line: 4 }] });
  assert.ok(widths(slot).includes(4), 'a slot line of 4 overrides the global 1');
  assert.equal(HUD.validateDesign({ version: 2, global: { line: 2.6 }, slots: [] }).global.line, 2.5, 'half-pixel steps');
});

test('text sizes in quarter steps (pixel fonts draw them whole) and fonts per slot', () => {
  const D = HUD.validateDesign({ version: 2, slots: [{ id: 'a', kind: 'readout', field: 'time.clock', scale: 2.4, font: 'departure', x: 288, y: 40 }, { id: 'b', kind: 'readout', field: 'time.clock', font: 'no-such-font', x: 288, y: 240 }] });
  assert.equal(D.slots[0].scale, 2.5);
  assert.equal(D.slots[1].font, '', 'an unknown font falls back to the global font');
  const { ctx } = recorder();
  const R = HUD.drawHud(ctx, HUD_SAMPLES.presetData('busy-day'), D);
  const a = R.texts.find((t) => t.slot === 'a' && t.text === '14:32'), b = R.texts.find((t) => t.slot === 'b' && t.text === '14:32');
  assert.equal(a.x1 - a.x0, 5 * 7 * 3, 'the pixel font draws 2.5x as a whole 3x');
  assert.ok(a.x1 - a.x0 > (b.x1 - b.x0) * 1.5, 'the 3x Departure clock is wider than the 1x global one');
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

test('mirror pairs: the partner takes the mirrored geometry and look; links must be pairs', () => {
  const a = { id: 'L', kind: 'tape', field: 'claude.5h', x: 30, y: 150, w: 40, h: 120, scale: 1.5, line: 2, brightness: 9, style: 'left', mirror: 'R' };
  const b = { id: 'R', kind: 'tape', field: 'claude.week', x: 500, y: 100, mirror: 'L' };
  const D = HUD.validateDesign({ version: 2, slots: [a, b] });
  const m = HUD.mirrorSlot(D.slots[0], D.slots[1]);
  assert.deepEqual([m.x, m.y, m.w, m.h, m.scale, m.line, m.brightness, m.style, m.field], [546, 150, 40, 120, 1.5, 2, 9, 'right', 'claude.week']);
  const notes = [];
  const one = HUD.validateDesign({ version: 2, slots: [a, { ...b, mirror: '' }] }, notes);
  assert.equal(one.slots[0].mirror, '', 'a one-sided link is dropped');
  assert.ok(notes.some((n) => /unlinked/.test(n)));
  for (const d of designs) {
    const Dd = HUD.validateDesign(d);
    for (const s of Dd.slots.filter((x) => x.mirror)) {
      const p = Dd.slots.find((x) => x.id === s.mirror);
      assert.equal(s.x + p.x, 576, `${d.name}: ${s.id} and ${p.id} are symmetric`);
      assert.equal(s.y, p.y);
    }
  }
});

test('the keep-clear force pushes slots out of a bigger box, keeps pairs symmetric, and brings them home', () => {
  for (const d of designs) {
    const D = HUD.validateDesign(d), data = HUD_SAMPLES.presetData('busy-day');
    const homes = Object.fromEntries(D.slots.map((s) => [s.id, { x: s.x, y: s.y }]));
    // 20 px wider, then 20 px taller: as far as every starting design has room (Coder's and
    // Everything's lists sit 2 px from the box; past the room the editor's warnings name what stays in).
    for (const big of [[288 - 100, 144 - 55, 288 + 100, 144 + 55], [288 - 90, 144 - 65, 288 + 90, 144 + 65]]) {
      let pos = HUD.forceSettle(HUD.forceNodes(D, HUD.drawHud(recorder().ctx, data, D), homes), big);
      const pushed = { ...D, slots: D.slots.map((s) => ({ ...s, ...pos[s.id] })) };
      const R = HUD.drawHud(recorder().ctx, data, pushed);
      for (const r of R.slots) assert.equal(hits(r.box, big), false, `${d.name}: ${r.id} left in the bigger keep-clear box ${r.box.map(Math.round)}`);
      for (const s of pushed.slots.filter((x) => x.mirror)) assert.ok(Math.abs(s.x + pushed.slots.find((x) => x.id === s.mirror).x - 576) <= 1, `${d.name}: ${s.id} pair stays symmetric`);
      // Back to the design's own box: every slot returns to its home.
      pos = HUD.forceSettle(HUD.forceNodes(pushed, R, homes), keepBox(D));
      for (const s of D.slots) assert.ok(Math.abs(pos[s.id].x - s.x) <= 1 && Math.abs(pos[s.id].y - s.y) <= 1, `${d.name}: ${s.id} home again (${pos[s.id].x},${pos[s.id].y} vs ${s.x},${s.y})`);
    }
  }
});

test('validateDesign refuses bad input and round-trips its own text', () => {
  assert.throws(() => HUD.validateDesign({ version: 3, slots: [] }), /version/);
  assert.throws(() => HUD.validateDesign({ version: 2, slots: [{ kind: 'pie' }] }), /kind/);
  assert.throws(() => HUD.validateDesign({ version: 2, slots: [{ kind: 'dial', field: 'feed.messages' }] }), /cannot show/);
  assert.throws(() => HUD.validateDesign({ version: 2, slots: [{ kind: 'modules' }, { kind: 'modules' }] }), /one modules/);
  assert.throws(() => HUD.validateDesign({ version: 2, slots: [{ kind: 'dial', x: 'left' }] }), /number/);
  for (const d of designs) { const D = HUD.validateDesign(d); assert.deepEqual(HUD.validateDesign(JSON.parse(HUD.designText(D))), D); }
});
