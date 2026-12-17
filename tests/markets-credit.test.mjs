// Data credits on the glasses (2026-12-18; app/src/markets.ts dataCredit, docs/markets.md 'Data credits'). Invented data only.
// Invented tickers, companies and prices only (no real market data or live API calls).
import assert from 'node:assert/strict';
import * as cachePolicy from '../app/src/markets-cache-policy.mjs';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const transpile = file => ts.transpileModule(readFileSync(new URL(`../app/src/${file}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const load = (file, context = {}) => {
  const exports = {};
  vm.runInNewContext(transpile(file), { exports, Intl, URL, AbortSignal, ...context });
  return exports;
};

const { exports: i18n } = loadI18n();
const text = load('text.ts', { TextEncoder });
const ARIAL = JSON.parse(readFileSync(new URL('./fixtures/arial-21px-advances.json', import.meta.url), 'utf8')).advances;
const isWide = c => (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) ||
  (c >= 0xfe30 && c <= 0xfe4f) || (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6);
const canvasWidth = value => [...value].reduce((sum, ch) => sum + (isWide(ch.codePointAt(0)) ? 21 : ARIAL[ch.codePointAt(0).toString(16)] ?? 21), 0);
const canvas = { createElement: () => ({ getContext: () => ({ font: '', measureText: value => ({ width: canvasWidth(value) }) }) }) };
const list = load('session-list.ts', { __APP_VERSION__: '1.0.263', TextEncoder, document: canvas, require: name => (name === './i18n' ? i18n : text) });

const axes = load('markets-chart-axes.ts', { require: name => (name === './i18n' ? i18n : undefined) });
const intraday = load('markets-intraday.ts', { require: () => axes });
const twelve = load('markets-twelve-data.ts', { require: name => (name === './markets-cache-policy.mjs' ? cachePolicy : intraday) });
const fmp = load('markets-fmp.ts', { require: name => (name === './markets-cache-policy.mjs' ? cachePolicy : intraday) });
const imports = {
  './markets-asset-class': load('markets-asset-class.ts', {}), './i18n': i18n, './markets-chart-axes': axes, './markets-intraday': intraday,
  './markets-twelve-data': twelve, './markets-fmp': fmp,
};
imports['./markets-combined'] = load('markets-combined.ts', { require: name => imports[name] });
imports['./coding-read'] = load('coding-read.ts');
imports['./markets-read'] = load('markets-read.ts', { require: name => imports[name] });
const markets = imports['./markets'] = load('markets.ts', { require: name => imports[name] });
imports['./phone-key-field'] = load('phone-key-field.ts', {});
const desk = load('markets-desk.ts', { require: name => imports[name] });
const companyMod = imports['./markets-company'] = load('markets-company.ts', { require: name => imports[name] });
imports['./phone-company'] = load('phone-company.ts', { require: name => imports[name] });
const share = load('share.ts', { require: name => (name === './i18n' ? i18n : {}) });
imports['./share'] = share;

const LANGS = ['en', 'zh-Hans', 'zh-Hant', 'fr', 'de', 'it', 'ja', 'ko', 'es'];
const inLang = (lang, fn) => { const before = i18n.getLang(); i18n.setLang(lang); try { return fn(); } finally { i18n.setLang(before); } };
const inLangAsync = async (lang, fn) => { const before = i18n.getLang(); i18n.setLang(lang); try { return await fn(); } finally { i18n.setLang(before); } };
const settle = async () => { for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve)); };
const plain = value => JSON.parse(JSON.stringify(value));
const hm = ms => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms);

const NOW = Date.UTC(2026, 11, 10, 15, 30);
const ASOF = new Date(NOW - 3600e3).toISOString();
const envelope = (provider, source, delayNote = '') => ({ ok: true, provider, source, delayNote, asOf: ASOF });
const detailOf = (provider, source, quoteProvider) => ({
  ...envelope(provider, source), symbol: 'NWTQ',
  quote: { symbol: 'NWTQ', name: 'Northwind Devices Inc.', last: 120.5, currency: 'USD', asOf: ASOF, time: ASOF, ...(quoteProvider && { provider: quoteProvider }) },
  estimates: undefined,
});
const SOURCES = [
  ['Bloomberg', 'bloomberg', 'Bloomberg'], ['Twelve Data', 'twelve-data', 'Twelve Data'], ['Demo', 'demo', 'Demo data'],
  ['Yahoo', 'yahoo', 'Yahoo Finance'], ['Combined, Twelve Data answered', 'twelve-fmp', 'Twelve Data'],
];

test('the data credit names FMP only where FMP supplied the data (glasses footers)', () => {
  inLang('en', () => {
    assert.equal(markets.dataCredit('fmp', 'FMP'), 'Data powered by FMP');
    assert.equal(markets.dataCredit('twelve-fmp', 'FMP'), 'Data powered by FMP', 'a combined read that only FMP answered');
    assert.equal(markets.dataCredit('twelve-fmp', 'Twelve Data, FMP'), 'Data: Twelve Data, FMP');
    for (const [name, provider, source] of SOURCES) {
      assert.equal(markets.dataCredit(provider, source), '', `${name}: no credit`);
      const line = markets.sourceLine(envelope(provider, source, 'x'), NOW, true);
      assert.ok(!/FMP/.test(line), `${name}: no FMP word in '${line}'`);
      assert.equal(line, markets.sourceLine(envelope(provider, source, 'x'), NOW), `${name}: footer unchanged by the credit flag`);
    }
    assert.match(markets.sourceLine(envelope('fmp', 'FMP'), NOW, true), new RegExp(`^Data powered by FMP · data ${hm(Date.parse(ASOF))} · delay depends on your FMP plan$`));
    // The phone keeps 'Source: FMP' (docs/markets.md 'Data credits').
    assert.match(markets.sourceLine(envelope('fmp', 'FMP'), NOW), /^Source: FMP · /);
    assert.match(markets.sourceLine(envelope('twelve-fmp', 'Twelve Data, FMP'), NOW), /^Source: Twelve Data, FMP · /);
    assert.match(markets.sourceLine(envelope('twelve-fmp', 'Twelve Data, FMP'), NOW, true), /^Data: Twelve Data, FMP · /);
  });
});

test('quote page lines: FMP credit on FMP and mixed pages, none on Bloomberg, Twelve Data, Yahoo, Demo', () => {
  inLang('en', () => {
    const last = d => markets.detailLines(d, NOW, true).at(-1);
    assert.match(last(detailOf('fmp', 'FMP')), /^Data powered by FMP · /);
    assert.match(last(detailOf('twelve-fmp', 'Twelve Data, FMP', 'fmp')), /^Data: Twelve Data, FMP · /);
    assert.match(last(detailOf('twelve-fmp', 'FMP', 'fmp')), /^Data powered by FMP · /);
    for (const [name, provider, source] of SOURCES.filter(row => row[1] !== 'twelve-data')) {
      assert.ok(!/FMP/.test(markets.detailLines(detailOf(provider, source), NOW, true).join('\n')), `${name}: no credit`);
    }
    // Twelve Data's own page carries its source in the footer row, not in the body, and never names FMP.
    assert.ok(!/FMP/.test(markets.detailLines(detailOf('twelve-data', 'Twelve Data'), NOW, true).join('\n')));
    // The phone's lines are unchanged.
    assert.match(markets.detailLines(detailOf('fmp', 'FMP'), NOW).at(-1), /^Source: FMP · /);
  });
});

test('chart pages (daily, intraday): credit only for FMP data', () => {
  inLang('en', () => {
    const view = source => ({ symbol: 'NWTQ', source, asOf: ASOF, delayNote: '', points: [] });
    assert.match(markets.dailySource(view('FMP'), 'fmp', undefined, true), /^Data powered by FMP · /);
    assert.match(markets.intradaySource(view('FMP'), 'twelve-fmp', undefined, true), /^Data powered by FMP · /);
    assert.match(markets.intradaySource(view('Twelve Data'), 'twelve-fmp', undefined, true), /^Source: Twelve Data · /);
    assert.match(markets.dailySource(view('Bloomberg'), 'bloomberg', undefined, true), /^Source Bloomberg · /);
    assert.match(markets.dailySource(view('FMP'), 'fmp'), /^Source: FMP · /, 'the phone line');
  });
});

test('watchlist note credits FMP by the rows shown, fits one native row in nine languages', () => {
  const fmpRow = { symbol: 'NWTQ', last: 120.5, time: ASOF, provider: 'fmp' };
  const tdRow = { symbol: 'NWTR', last: 12.5, time: ASOF, provider: 'twelve-data' };
  for (const lang of LANGS) inLang(lang, () => {
    const fmpNote = markets.twelveDataListNote([fmpRow], 'x', 'fmp');
    assert.ok(fmpNote.startsWith('Data powered by FMP · '), `${lang}: ${fmpNote}`);
    assert.ok(list.glassWidth(fmpNote) < 540, `${lang}: FMP note '${fmpNote}' ${list.glassWidth(fmpNote)} px`);
    const mixed = markets.twelveDataListNote([fmpRow, tdRow], 'x', 'twelve-fmp', 'Twelve Data, FMP');
    assert.ok(mixed.startsWith('Data: Twelve Data, FMP · '), `${lang}: ${mixed}`);
    assert.ok(list.glassWidth(mixed) < 540, `${lang}: mixed note '${mixed}' ${list.glassWidth(mixed)} px`);
    const fmpOnly = markets.twelveDataListNote([fmpRow], 'x', 'twelve-fmp', 'FMP');
    assert.ok(fmpOnly.startsWith('Data powered by FMP · '), `${lang}: ${fmpOnly}`);
    // A combined list whose rows all came from Twelve Data names no FMP; Twelve Data alone as before.
    for (const note of [markets.twelveDataListNote([tdRow], 'x', 'twelve-fmp', 'Twelve Data'), markets.twelveDataListNote([tdRow], 'x', 'twelve-data')]) {
      assert.ok(!/FMP/.test(note.replace(i18n.t('marketsFmpDelay'), '').replace(i18n.t('marketsCombinedListDelay'), '')), `${lang}: no credit '${note}'`);
    }
  });
});

test('company pages: FMP section pages credited, Twelve Data section pages not', () => {
  inLang('en', () => {
    const view = {
      symbol: 'NWTQ', source: 'Twelve Data, FMP', delayNote: '', asOf: ASOF, units: 'millions',
      sectionSources: { overview: { source: 'Twelve Data', asOf: ASOF }, quarters: { source: 'Twelve Data', asOf: ASOF }, fundamentals: { source: 'FMP', asOf: ASOF } },
    };
    const page = (kind, section) => ({ kind, section });
    assert.match(companyMod.companyPageSource(view, page('overview'), 'twelve-fmp', NOW), /^Source: Twelve Data · /);
    assert.match(companyMod.companyPageSource(view, page('table', 'quarters'), 'twelve-fmp', NOW), /^Source: Twelve Data · /);
    assert.match(companyMod.companyPageSource(view, page('table', 'years'), 'twelve-fmp', NOW), /^Data powered by FMP · /);
    assert.match(companyMod.companySource({ ...view, sectionSources: undefined }, 'twelve-fmp', NOW, true), /^Data: Twelve Data, FMP · /);
    assert.match(companyMod.companySource({ ...view, source: 'Bloomberg' }, 'bloomberg', NOW, true), /^Source Bloomberg · /);
  });
});

test('main.ts passes the credit flag on every glasses footer, the phone files do not', () => {
  const read = file => readFileSync(new URL(`../app/src/${file}`, import.meta.url), 'utf8');
  const main = read('main.ts');
  assert.ok(main.includes('sourceLine(detail, Date.now(), true)') && main.includes('detailLines(detail, Date.now(), true)'));
  assert.ok(main.includes('companySource(view, provider, Date.now(), true)'));
  const company = read('markets-company.ts');
  for (const call of ['dailySource(result.daily, provider, result.dailyError, true)', 'intradaySource(result.intraday, provider, result.intradayError, true)',
    'intradaySource(result.standIn.series, provider, result.standInError, true)']) assert.ok(company.includes(call), call);
  assert.ok(!/FMP_CREDIT|COMBINED_CREDIT|dataCredit/.test(read('phone-company.ts') + read('phone-markets.ts')), 'the phone card keeps Source FMP');
});
