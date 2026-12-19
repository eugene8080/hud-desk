// wake-word display, phase 3 of docs/jarvis-navigation.md (2026-12-16).
// - The shared formatter: a 40-word sentence shows its newest words; every growing word changes the visible text.
// - Every Jarvis string in all nine languages fits the popup (native glasses font and every pixel font) and each HUD
//   style's panel, unclipped.
// - HUD goldens per style x state with a full message pane: no pixel changes outside the panel, no clipped text.
// - Popup goldens on pixel surfaces (pixel list, pixel reader, Markets detail, the ? page): open, update, close and
//   exact restore. Native popups (native list and reader) are covered in tests/ui.test.mjs.
// Update the golden PNGs with: node tests/jarvis-display.test.mjs --update
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import sharp from 'sharp';
import { appLoader, registeredHudStyleIds } from './app-loader.mjs';
import { loadCompanyModules } from './markets-company-load.mjs';

const load = appLoader({ globals: { document: { createElement: () => createCanvas(1, 1) } } });
const jd = load('jarvis-display');
const fine = load('fine-text');
const { glassTextWidth } = load('text');
const { LANGS, dictionaryFor } = load('i18n');
const { WAKE_COMMAND_PHRASES } = load('wake-word');
const { createHudHome } = load('hud-home/hud-home');
const { hudJarvisRect, paintHudJarvisTiles, HUD_JARVIS_RECTS } = load('hud-home/styles/jarvis-panel');
const { SCREEN, FINE_TILES, INK_MAX } = fine;
const { width: W, height: H } = SCREEN;
const update = process.argv.includes('--update');
const goldenDir = new URL('./golden/jarvis/', import.meta.url);
const diagnostics = new URL('../.local/golden-diff/', import.meta.url);

// The glasses' native advances (text.ts GLASS_ADVANCE); characters outside the table count as a full 21 px cell.
const nativeMeasure = text => glassTextWidth(text, () => 21);
const words40 = Array.from({ length: 40 }, (_, i) => `word${i + 1}`).join(' ');

// Every string Jarvis can show, per language: states, results and the command labels (English phrases).
function jarvisStrings(lang) {
  const d = named(dictionaryFor(lang));
  return {
    states: [d.wakeSpeak, d.wakeIntentThinking, d.wakeFollowNext],
    results: [d.wakeNotNavigation, d.wakeFailed, d.wakeLastPage.replace('{0}', '9999'), ...WAKE_COMMAND_PHRASES,
      'select 99', 'page 9999', '100%'],
  };
}

const joined = lines => lines.slice(1).join(' ');

test('a 40-word sentence shows its newest words in the popup and every new word changes the text', () => {
  const fonts = [['native', nativeMeasure, jd.JARVIS_POPUP_NATIVE.maxPx], ...fine.FINE_FONTS.map(font =>
    [font, fine.fineMeasure(font), jd.JARVIS_POPUP_PIXEL_TEXT.width])];
  for (const [name, measure, maxPx] of fonts) {
    const lines = jd.jarvisPopupLines({ phase: 'heard', words: words40 }, maxPx, measure);
    assert.equal(lines.length, 3, name);
    assert.equal(lines[0], 'KRAKORA', name);
    assert.match(lines[1], /^…/, `${name}: older words give way to a left ellipsis`);
    assert.match(lines[2], /word40$/, `${name}: the newest word is last`);
    assert.ok(lines.every(line => measure(line) <= maxPx), `${name}: every line fits`);
    let previous = '';
    for (let n = 1; n <= 40; n++) {
      const shown = jd.jarvisPopupLines({ phase: 'heard', words: words40.split(' ').slice(0, n).join(' ') }, maxPx, measure).join('\n');
      assert.notEqual(shown, previous, `${name}: word ${n} changes the popup`);
      previous = shown;
    }
  }
});

test('keepEnd, wrapNewest and wrapStart never exceed the width and split words that have no spaces', () => {
  const measure = text => Array.from(text).length * 10;
  assert.equal(jd.keepEnd('alpha beta gamma', 120, measure), '…beta gamma');
  assert.equal(jd.keepEnd('alpha beta gamma', 100, measure), '…gamma');
  assert.equal(jd.keepStart('alpha beta gamma', 120, measure), 'alpha beta…');
  assert.deepEqual([...jd.wrapStart('移動コマンドではありません', 60, measure, 3)], ['移動コマンド', 'ではありませ', 'ん']);
  assert.deepEqual([...jd.wrapNewest('one two three four five six', 100, measure, 2)], ['…four', 'five six']);
  assert.deepEqual([...jd.wrapNewest('take me to the home', 100, measure, 2)], ['take me to', 'the home'], 'a sentence that fits reads from its start');
  for (const line of jd.wrapNewest('x'.repeat(50), 100, measure, 2)) assert.ok(measure(line) <= 100);
});

test('every Jarvis string in all nine languages fits the popup unclipped (native and every pixel font)', () => {
  const fonts = [['native', nativeMeasure, jd.JARVIS_POPUP_NATIVE.maxPx], ...fine.FINE_FONTS.map(font =>
    [font, fine.fineMeasure(font), jd.JARVIS_POPUP_PIXEL_TEXT.width])];
  for (const lang of LANGS) {
    const { states, results } = jarvisStrings(lang);
    for (const [name, measure, maxPx] of fonts) {
      for (const state of states) {
        const lines = jd.jarvisPopupLines({ phase: 'understanding', state, words: 'open email' }, maxPx, measure);
        const rest = lines.slice(0, -1).join(' ').replace(/^KRAKORA(?: · )?/, '');
        assert.equal(rest.replace(/\s/g, ''), state.replace(/\s/g, ''), `${lang} ${name}: "${state}" unclipped`);
        assert.equal(lines.at(-1), 'open email', `${lang} ${name}: the words keep a line`);
      }
      for (const result of results) {
        const lines = jd.jarvisPopupLines({ phase: 'result', result, words: words40 }, maxPx, measure);
        assert.ok(lines.length <= 3, `${lang} ${name}: "${result}"`);
        assert.equal(joined(lines).replace(/\s/g, ''), result.replace(/\s/g, ''), `${lang} ${name}: "${result}" unclipped`);
        assert.ok(lines.every(line => measure(line) <= maxPx), `${lang} ${name}: "${result}" within the popup`);
      }
    }
  }
});

test('the follow-up countdown fits the native standby slots in all nine languages', () => {
  for (const lang of LANGS) {
    const d = named(dictionaryFor(lang));
    const text = jd.followupSlotText({ phase: 'followup', state: d.wakeFollowNext, right: '15s' });
    // The list slot's narrowest room is 120 px (wakeListHomeRoom); the native reader slot is 144 px wide.
    assert.ok(nativeMeasure(text) <= 256, `${lang}: "${text}" ${nativeMeasure(text)} px`);
  }
});

// ---- HUD panel goldens ----

const home = createHudHome({
  now: () => Date.parse('2026-12-11T13:32:00Z'),
  offsetMinutes: () => 60,
  modules: () => ['coding', 'email', 'chat', 'reader', 'ai', 'markets'],
  active: () => 'coding',
  demo: () => true,
  bridge: () => false,
  inkLevel: () => INK_MAX,
  canvas: () => ({ ctx: createCanvas(W, H).getContext('2d') }),
  readers: {},
  changed() {},
}, registeredHudStyleIds(load));
for (const { id, family } of Object.values(home.hud.VFONTS)) {
  const font = new URL(`../app/src/hud-home/fonts/${id}.ttf`, import.meta.url);
  assert.ok(GlobalFonts.registerFromPath(fileURLToPath(font), family), `Failed to register HUD font ${id}`);
}

// The dictionaries write {name} and {phrase}; the app fills them (i18n.t). Here: the defaults, as a fresh install shows.
const named = d => Object.fromEntries(Object.entries(d).map(([key, value]) => [key, value.replaceAll('{name}', 'Krakora').replaceAll('{phrase}', 'Okay Krakora')]));
const en = named(dictionaryFor('en'));
// The HUD states of the brief, as the app builds them (main.ts hudStateFor over jarvis-display hudJarvisStateOf).
const hudState = view => {
  const state = jd.hudJarvisStateOf(view);
  const right = view.phase === 'followup' ? (view.right ?? '').toUpperCase() : state.mode === 'live' && !state.status ? 'LIVE' : '';
  return { ...state, right: right || undefined };
};
const HUD_STATES = {
  awake: hudState({ phase: 'awake', state: en.wakeSpeak }),
  'words-short': hudState({ phase: 'heard', words: 'Open email' }),
  'words-long': hudState({ phase: 'heard', words: words40 }),
  understanding: hudState({ phase: 'understanding', state: en.wakeIntentThinking, words: 'take me to my emails please' }),
  success: hudState({ phase: 'result', words: 'go home', result: 'go home' }),
  'not-navigation': hudState({ phase: 'result', result: en.wakeNotNavigation }),
  failed: hudState({ phase: 'result', result: en.wakeFailed }),
  retry: hudState({ phase: 'followup', dim: true, right: '6s' }),
  followup: hudState({ phase: 'followup', state: en.wakeFollowNext, right: '8s' }),
};

function full(tiles) {
  const pixels = Buffer.alloc(W * H);
  for (const [i, tile] of FINE_TILES.entries()) {
    for (let y = 0; y < tile.height; y++) {
      for (let x = 0; x < tile.width; x++) pixels[(tile.yPosition + y) * W + tile.xPosition + x] = tiles[i][y * tile.width + x];
    }
  }
  return pixels;
}

function crop(pixels, rect) {
  const out = Buffer.alloc(rect.w * rect.h);
  for (let y = 0; y < rect.h; y++) pixels.copy(out, y * rect.w, (rect.y + y) * W + rect.x, (rect.y + y) * W + rect.x + rect.w);
  return out;
}

async function golden(name, raw, rect) {
  const reference = new URL(`${name}.png`, goldenDir);
  const png = () => sharp(raw, { raw: { width: rect.w, height: rect.h, channels: 1 } }).toColourspace('b-w').png();
  if (update) {
    await mkdir(goldenDir, { recursive: true });
    await png().toFile(fileURLToPath(reference));
    return;
  }
  const stored = await readFile(reference).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    assert.fail(`Missing tests/golden/jarvis/${name}.png. Run node tests/jarvis-display.test.mjs --update`);
  });
  const { data } = await sharp(stored).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
  if (data.equals(raw)) return;
  await mkdir(diagnostics, { recursive: true });
  await png().toFile(fileURLToPath(new URL(`jarvis-${name}-actual.png`, diagnostics)));
  let changed = 0;
  for (let i = 0; i < raw.length; i++) if (raw[i] !== data[i]) changed++;
  assert.fail(`${name}: ${changed} changed pixels. See .local/golden-diff/jarvis-${name}-actual.png`);
}

// One Demo HUD frame per style: the frame does not change between Jarvis states.
const hudBases = new Map();
function paintHud(id, state, onText, extra = {}) {
  home.setStyle(id);
  const style = home.styles().find(s => s.id === id);
  if (!hudBases.has(id)) hudBases.set(id, home.frame(INK_MAX).tiles);
  const base = hudBases.get(id);
  const ctx = createCanvas(W, H).getContext('2d');
  const tiles = paintHudJarvisTiles(base, ctx, id, state, { design: style.design, progress: 1, irisFrame: 0, onText,
    standbyLabel: en.wakeStandby, standbyShort: en.wakeStandbyShort, ...extra });
  return { base: full(base), painted: full(tiles) };
}

// The pane under test is full: every style's message rows carry the Demo HUD's messages.
for (const id of registeredHudStyleIds(load)) {
  test(`HUD Jarvis panel ${id}: each state changes only the panel, clips no text and matches its golden`, async () => {
    const rect = hudJarvisRect(id);
    const pad = { x: Math.max(0, rect.x - 2), y: Math.max(0, rect.y - 2) };
    const box = { x: pad.x, y: pad.y, w: Math.min(W - pad.x, rect.w + 4), h: Math.min(H - pad.y, rect.h + 4) };
    for (const [name, state] of Object.entries(HUD_STATES)) {
      const runs = [];
      const { base, painted } = paintHud(id, state, run => runs.push(run));
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const inside = x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
        if (!inside && base[y * W + x] !== painted[y * W + x]) assert.fail(`${id} ${name}: pixel ${x},${y} outside the panel changed`);
      }
      assert.ok(runs.length, `${id} ${name}: the panel reports its text runs`);
      for (const run of runs) {
        if (state.keepEnd && run.row === 2) {
          // Words keep their end: a left ellipsis may replace older words, the newest word is always shown.
          const last = state.text.split(' ').at(-1);
          assert.ok(run.shown.endsWith(last), `${id} ${name}: "${run.shown}" ends with the newest word`);
          if (name === 'words-long') assert.match(run.shown, /….*word40$/, `${id}: the newest words are shown`);
        } else {
          assert.equal(run.shown, run.text, `${id} ${name}: "${run.text}" is not clipped`);
        }
      }
      await golden(`${id}-${name}`, crop(painted, box), box);
    }
  });

  test(`HUD Jarvis panel ${id}: every Jarvis string in all nine languages fits unclipped`, () => {
    for (const lang of LANGS) {
      const d = named(dictionaryFor(lang));
      const { results } = jarvisStrings(lang);
      const states = [
        hudState({ phase: 'understanding', state: d.wakeIntentThinking, words: 'open email' }),
        hudState({ phase: 'awake', state: d.wakeSpeak }),
        hudState({ phase: 'followup', state: d.wakeFollowNext, right: '15s' }),
        ...results.map(result => hudState({ phase: 'result', result })),
      ];
      for (const state of states) {
        const runs = [];
        paintHud(id, state, run => runs.push(run));
        for (const run of runs) {
          if (run.row === 2 && state.keepEnd) continue;
          assert.equal(run.shown, run.text, `${id} ${lang}: "${run.text}" fits (${Math.round(run.width)} of ${Math.round(run.maxW)} px)`);
        }
      }
    }
  });
}

test('every offered HUD style has a Jarvis panel rectangle', () => {
  for (const id of registeredHudStyleIds(load)) assert.ok(HUD_JARVIS_RECTS[id], id);
});

// ---- Popup goldens on pixel pages ----

const { glasses: marketGlasses, demo: marketDemo } = loadCompanyModules();
const keysRows = ['Esc  Back', 'Tab  Next module', 'Ctrl+,  Menu', 'F3  Find again', '?  Keys and voice commands',
  'j / k  Next / previous row', 'Space  Next page', 'Shift+Space  Previous page'];
const PIXEL_SURFACES = {
  'pixel-list': () => fine.fineListTiles({
    head: { button: '[Coding]', title: 'HUD Desk 1.0.389', count: '1-8 of 24' },
    rows: Array.from({ length: 12 }, (_, i) => ({ title: `Fixture session ${i + 1} about the north ridge survey`, right: '[desk/Claude]' })),
  }, 'terminus', INK_MAX, 2),
  'pixel-reader': () => fine.renderFineScreen({
    text: Array.from({ length: 30 }, (_, i) => `Reader line ${i + 1}: field notes from the cedar trail and stone bridge.`).join('\n'),
    userTurns: [], firstLine: 0, lastLine: 22,
  }, 'terminus', { left: 'Ready', right: 'Pg 2/7' }),
  'markets-detail': () => marketGlasses.renderCompanyPage({ kind: 'intraday', series: marketDemo.demoIntraday('FBKM US Equity', Date.parse('2026-12-10T21:00:00Z')) },
    'terminus', 15, 0, 1, 'Demo data'),
  'keys-help': () => fine.renderKeysPage(keysRows, 'terminus'),
};
const POPUP_BOX = { x: jd.JARVIS_POPUP.x, y: jd.JARVIS_POPUP.y, w: jd.JARVIS_POPUP.width, h: jd.JARVIS_POPUP.height };
const insidePopup = (x, y) => x >= POPUP_BOX.x && x < POPUP_BOX.x + POPUP_BOX.w && y >= POPUP_BOX.y && y < POPUP_BOX.y + POPUP_BOX.h;
const popupFrame = (base, view, font = 'terminus') => jd.paintJarvisPopupTiles(base,
  jd.jarvisPopupLines(view, jd.JARVIS_POPUP_PIXEL_TEXT.width, fine.fineMeasure(font)), font, fine.inkByte(), INK_MAX, !!view.dim);

for (const [surface, render] of Object.entries(PIXEL_SURFACES)) {
  test(`Jarvis popup on ${surface}: open, update and close change only the box and restore it exactly`, async () => {
    const base = render();
    const views = {
      open: { phase: 'awake', state: en.wakeSpeak },
      words: { phase: 'heard', words: 'take me to the' },
      'words-more': { phase: 'heard', words: 'take me to the home screen when you are ready' },
      understanding: { phase: 'understanding', state: en.wakeIntentThinking, words: 'take me to the home screen when you are ready' },
      result: { phase: 'result', result: en.wakeNotNavigation },
    };
    const frames = {};
    for (const [name, view] of Object.entries(views)) {
      frames[name] = popupFrame(base, view);
      const before = full(base), after = full(frames[name]);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (!insidePopup(x, y) && before[y * W + x] !== after[y * W + x]) assert.fail(`${surface} ${name}: pixel ${x},${y} outside the box`);
      }
      await golden(`popup-${surface}-${name}`, crop(after, POPUP_BOX), POPUP_BOX);
    }
    // A transcript update rewrites only the two bottom tiles: line 1 (JARVIS and the state) sits above the seam.
    for (const i of [0, 1]) assert.deepEqual(frames['words-more'][i], frames.words[i], `${surface}: top tile ${i} is unchanged by new words`);
    assert.ok([2, 3].some(i => frames['words-more'][i].some((v, k) => v !== frames.words[i][k])), `${surface}: new words reach the glasses`);
  });
}

test('the native popup backing is black with a two-pixel border, the size of the box', () => {
  const backing = jd.jarvisPopupBacking(fine.inkByte());
  const { width, height } = jd.JARVIS_POPUP;
  assert.equal(backing.length, width * height);
  assert.equal(backing[0], 255);
  assert.equal(backing[width + 1], 255);
  assert.equal(backing[2 * width + 2], 0);
  assert.equal(backing[(height >> 1) * width + (width >> 1)], 0);
});
