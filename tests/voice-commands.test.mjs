// The '?' page, page 2: voice commands (2026-12-15, app/src/voice-commands.ts, docs/voice-commands.md).
// Drift guards: every wake-word parser command has a row whose phrase the parser matches back to it, and every Hey
// Even phrase (page and help reply) is one bridge/even-agent.mjs recognises. Layout: every row fits its column in
// every reader font and language, and the page draws every row (none cut off at the bottom of column two).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createEvenAgent, evenIntent, EVEN_EXAMPLES } from '../bridge/even-agent.mjs';
import { appLoader } from './app-loader.mjs';

const load = appLoader();
const i18n = load('i18n.ts');
const { WAKE_COMMANDS, WAKE_NUMBER_PHRASES, WAKE_SECRET_COMMANDS, matchWakeCommand } = load('wake-word');
const { VOICE_JARVIS_ORDER, EVEN_PHRASES, jarvisPhrase, voiceCommandRows } = load('voice-commands');
const fine = load('fine-text');

function inLang(lang, fn) {
  const before = i18n.getLang();
  i18n.setLang(lang);
  try { return fn(i18n.dictionaryFor(lang)); } finally { i18n.setLang(before); }
}

test('both glasses help pages omit the power level shortcuts', () => {
  for (const lang of i18n.LANGS) inLang(lang, dict => {
    const rows = voiceCommandRows().join('\n');
    for (const alias of Object.values(WAKE_SECRET_COMMANDS).flat()) {
      assert.ok(!rows.includes(alias), `${lang}: ${alias}`);
    }
    assert.doesNotMatch(dict.keysAll, /Ctrl\s*\+\s*(?:Shift\s*\+\s*)?9\b/i, lang);
  });
});

test('every Okay Krakora command has exactly one row, and its phrase matches back to it', () => {
  const ids = [...Object.keys(WAKE_COMMANDS), ...Object.keys(WAKE_NUMBER_PHRASES)].sort();
  assert.deepEqual([...VOICE_JARVIS_ORDER].sort(), ids, 'VOICE_JARVIS_ORDER lists each parser command once');
  for (const id of Object.keys(WAKE_COMMANDS)) {
    const [first, ...more] = jarvisPhrase(id).split(' · ');
    assert.equal(first, WAKE_COMMANDS[id][0], `${id} shows the parser's first alias`);
    for (const phrase of [first, ...more]) assert.equal(matchWakeCommand(phrase), id, `'${phrase}' matches ${id}`);
  }
  // The numbered forms, with N filled in.
  assert.equal(matchWakeCommand('four')?.select, 4);
  assert.equal(matchWakeCommand('select 4')?.select, 4);
  assert.equal(matchWakeCommand(WAKE_NUMBER_PHRASES.page.replace('<N>', '12'))?.page, 12);
  assert.equal(matchWakeCommand(WAKE_NUMBER_PHRASES.percent.replace('<N>', '40'))?.percent, 40);
  // The page itself says how to leave it by voice (2026-12-16).
  assert.equal(jarvisPhrase('back'), 'back · exit');
});

test('every Hey Even phrase on the page and in the help reply is one the bridge recognises', () => {
  const kinds = new Set();
  for (const phrase of EVEN_PHRASES) {
    const spoken = phrase.replaceAll('<name>', 'Sam');
    // 'and from <name>' is a follow-up: it needs the previous read's source.
    const intent = evenIntent(spoken, spoken.startsWith('and from') ? 'chat' : undefined);
    assert.ok(!['help', 'write'].includes(intent.kind), `'${spoken}' is recognised (got ${intent.kind})`);
    kinds.add(`${intent.kind}${intent.source ? '-' + intent.source : ''}${spoken.startsWith('and from') ? '-follow' : ''}`);
  }
  // Every question the pilot answers today is listed.
  assert.deepEqual([...kinds].sort(), ['from-chat', 'from-chat-follow', 'from-mail', 'hello', 'last-chat', 'unread-chat',
    'unread-mail'].sort());
  for (const example of EVEN_EXAMPLES) {
    assert.ok(!['help', 'write'].includes(evenIntent(example).kind), `help example '${example}' is recognised`);
  }
});

// One section headed by the wake phrase, sub-labels Go to and Answers; Hey Even never listed (Eugene, 2026-12-18).
test('the voice page is one section with two sub-labels and no Hey Even rows', () => {
  const rows = voiceCommandRows();
  assert.equal(rows[0], '# Okay Krakora');
  assert.deepEqual([...rows.filter(row => /^# /.test(row))], ['# Okay Krakora']);
  assert.deepEqual([...rows.filter(row => /^## /.test(row))], [`## ${i18n.t('voiceGoToHeading')}`, `## ${i18n.t('voiceAnswersHeading')}`]);
  assert.equal(rows[1], `## ${i18n.t('voiceGoToHeading')}`);
  assert.ok(!rows.some(row => /Hey Even/.test(row) || EVEN_PHRASES.includes(row)));
  for (const lang of i18n.LANGS) {
    const d = i18n.dictionaryFor(lang);
    assert.ok(d.voiceGoToHeading?.trim() && d.voiceAnswersHeading?.trim() && !d.voiceAnswersHeading.includes('{'), lang);
  }
});

test('createEvenAgent reports whether a key is configured (capabilities.evenAgent)', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'even-agent-cap-'));
  try {
    const keyFile = join(dir, 'even-agent-key.sha256');
    const agent = createEvenAgent({ keyFile, privateHostAllowed: () => true, raw: async () => Buffer.alloc(0), send: () => {} });
    assert.equal(await agent.configured(), false);
    await writeFile(keyFile, 'a'.repeat(64));
    assert.equal(await agent.configured(), true);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

// renderKeysPage lays rows out in two columns of (columns - 2) / 2 cells; 'label  phrase' must fit one column.
test('the voice commands page fits every reader font in every language and draws every row', () => {
  const problems = [];
  for (const lang of i18n.LANGS) inLang(lang, () => {
    const rows = voiceCommandRows();
    for (const reader of fine.FINE_FONTS) {
      const font = fine.keysPageFont(rows, reader);
      const { columns } = fine.fineLayout(font);
      const colCells = Math.floor((columns - 2) / 2);
      for (const row of rows) {
        const [action, phrase = ''] = row.replace(/^##? /, '').split('\t');
        const cells = fine.fineCells(action, font) + (phrase ? 1 + fine.fineCells(phrase, font) : 0);
        if (cells > colCells) problems.push(`${lang} ${font}: '${row}' needs ${cells} of ${colCells} cells`);
      }
      // keysPageFont falls back to its smallest font when nothing fits: check the chosen font holds every row.
      const perColumn = Math.floor((288 - 4 - 4) / fine.fontHeight(font));
      // As fine-text.ts keysColumnBreak: a heading or sub-label at a column's foot moves to the next column.
      const columnBreak = list => { let at = perColumn; while (at > 1 && /^##? /.test(list[at - 1] ?? '')) at--; return at; };
      const firstBreak = columnBreak(rows);
      const rest = rows.slice(firstBreak);
      const secondBreak = columnBreak(rest);
      if (rest.length > secondBreak) problems.push(`${lang} ${font}: ${rows.length} rows do not fit two columns of ${perColumn}`);
      const missing = fine.missingGlyphs(rows.join(' ').replaceAll('\t', ' '), font)
        .filter(ch => !(font === 'cronyx17' && ch.codePointAt(0) >= 0xa0 && ch.codePointAt(0) <= 0x17f));
      // Keys page 1 has the same allowance: a glyph the English page also lacks in that font is drawn by the fallback.
      const english = inLang('en', () => fine.missingGlyphs(voiceCommandRows().join(' '), font));
      const unexpected = missing.filter(ch => !english.includes(ch) && !fine.missingGlyphs(i18n.dictionaryFor(lang).keysAll, font).includes(ch));
      if (unexpected.length) problems.push(`${lang} ${font}: missing ${unexpected.join('')}`);
    }
  });
  assert.deepEqual(problems, []);
});

test('the labels have one line per Okay Krakora row in every language, and keys page 1 points to page 2', () => {
  for (const lang of i18n.LANGS) {
    const d = i18n.dictionaryFor(lang);
    assert.equal(d.voiceJarvisRows.split('\n').length, VOICE_JARVIS_ORDER.length, lang);
    assert.ok(d.voiceJarvisRows.split('\n').every(label => label.trim() && !label.includes('\t')), lang);
    assert.match(d.keysAll.split('\n').at(-1), /\t\? · (?:Right|→)$/, `${lang} keys page names the turn to page 2`);
  }
});

// Navigation only (Eugene, 2026-12-16, docs/jarvis-navigation.md): the page lists no stock lookups, mail actions or
// new chat, and the "Not a navigation command" answer fits one line of the 280 px list home in every language.
test('the Okay Krakora rows are navigation only, and Not a navigation command fits the list home in every language', () => {
  const rows = voiceCommandRows().join('\n');
  assert.doesNotMatch(rows, /stock|archive|star this|new chat|ticker|Bloomberg/i);
  // One section: the navigation commands and the personal answers (2026-12-18, jarvis-answers.ts) under sub-labels.
  assert.deepEqual(JSON.parse(JSON.stringify(voiceCommandRows().filter(row => /^# /.test(row)))), ['# Okay Krakora']);
  const textExports = load('text');
  const { WAKE_HOME_LIST_NATIVE } = load('wake-targets');
  for (const lang of i18n.LANGS) {
    const text = i18n.dictionaryFor(lang).wakeNotNavigation;
    assert.ok(text && !text.includes('\n'), lang);
    assert.ok(textExports.glassTextWidth(text, () => 21) <= WAKE_HOME_LIST_NATIVE.width, `${lang}: ${text}`);
  }
});

// Idle is standby, not listening (Eugene, 2026-12-16): "Standby · say Okay Krakora", or "Krakora standby" where that
// does not fit. A label reading like "Krakora listening" made people say a navigation word without the wake word. The
// dictionaries write {phrase} and {name}; the widths are checked with the defaults (assistant-name.ts).
test('idle Jarvis labels say standby and the wake word, never listening, and fall back full -> short', () => {
  const listening = { en: /listen/i, de: /hör/i, es: /escuch/i, fr: /écout/i, it: /ascolt/i, ja: /聞/, ko: /듣/,
    'zh-Hans': /听/, 'zh-Hant': /聽/ };
  assert.deepEqual(Object.keys(listening).sort(), [...i18n.LANGS].sort());
  const textExports = load('text');
  const { standbyForRoom, WAKE_HOME_LIST_NATIVE, WAKE_HOME_TEXT_SLOT_NATIVE } = load('wake-targets');
  const width = text => textExports.glassTextWidth(text, () => 21);
  const fill = text => text.replace('{name}', 'Krakora').replace('{phrase}', 'Okay Krakora');
  for (const lang of i18n.LANGS) {
    const raw = i18n.dictionaryFor(lang);
    const d = Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, fill(value)]));
    assert.equal(d.wakeListening, undefined, `${lang}: no listening label left`);
    for (const key of ['wakeStandby', 'wakeStandbyShort', 'wakeFollowNext', 'wakeAwake']) {
      assert.ok(d[key]?.trim(), `${lang}.${key}`);
      assert.doesNotMatch(d[key], listening[lang], `${lang}.${key}: ${d[key]}`);
    }
    assert.match(raw.wakeStandby, /\{phrase\}/, `${lang}: the full label names the wake word`);
    assert.match(raw.wakeStandbyShort, /^\{name\} /, `${lang}: the short label starts with the name`);
    assert.ok(!/\[\{phrase\}\]/.test(raw.wakeStandby + raw.wakeStandbyShort), lang);
    // The short label fits the native text-page slot and the full one the native list home.
    assert.ok(width(d.wakeStandbyShort) <= WAKE_HOME_TEXT_SLOT_NATIVE.width, `${lang}: ${d.wakeStandbyShort}`);
    assert.ok(width(d.wakeStandby) <= WAKE_HOME_LIST_NATIVE.width, `${lang}: ${d.wakeStandby}`);
    // Fallback order: full, then short, then the short one with the name cut ('Krak… standby'); never the name alone.
    assert.equal(standbyForRoom(d.wakeStandby, d.wakeStandbyShort, 1000, width), d.wakeStandby);
    if (width(d.wakeStandbyShort) < width(d.wakeStandby)) {
      assert.equal(standbyForRoom(d.wakeStandby, d.wakeStandbyShort, width(d.wakeStandby) - 1, width), d.wakeStandbyShort);
    }
    const tight = standbyForRoom(d.wakeStandby, d.wakeStandbyShort, width(d.wakeStandbyShort) - 1, width);
    assert.ok(tight.includes('…') && tight !== 'Krakora' && width(tight) < width(d.wakeStandbyShort), `${lang}: ${tight}`);
  }
});
