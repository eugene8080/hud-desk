import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseHTML } from 'linkedom';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { DeviceConnectType, DeviceModel, DeviceStatus, formatEvenHubPageContainerValidationError, validateEvenHubPageContainer } from '../app/node_modules/@evenrealities/even_hub_sdk/dist/index.js';
import { loadI18n } from './load-i18n.mjs';
import { hudHomeModules } from './hud-home-modules.mjs';
import { appLoader } from './app-loader.mjs';
import { largeCompany } from './fixtures/markets-large-company.mjs';
import { createMarkets } from '../bridge/markets.mjs';
import * as synthetic from '../app/src/markets-synthetic.mjs';
import * as cachePolicy from '../app/src/markets-cache-policy.mjs';
// The shared web-article text module (2026-12-02): chat-share.ts imports it, as the bridge does.
import * as chatArticle from '../app/src/chat-article.mjs';
// Find and Search (2026-12-02): the match rule shared with the bridge, and the list's find logic.
import * as textMatch from '../app/src/text-match.mjs';
// Chat foreign-language detection (2026-12-11): shared between chat.ts and bridge/beeper.mjs.
import * as chatLang from '../app/src/chat-lang.mjs';

// The real dictionary, shared by every module below (one language state).
// i18nSandbox: the dictionary's global object; a test sets i18nSandbox.navigator for the phone's language.
const { exports: i18nExports, sandbox: i18nSandbox } = loadI18n();
const guardError = appLoader({ stubs: { i18n: i18nExports } })('guard-error');
const codingBoardExports = appLoader({ stubs: { i18n: i18nExports } })('coding-board');
const wakeTargets = appLoader()('wake-targets');
const jarvisDisplay = appLoader()('jarvis-display');
const FINE_TILES_FOR_TEST = appLoader()('fine-text').FINE_TILES;
const voiceCommandsExports = appLoader({ stubs: { i18n: i18nExports } })('voice-commands');
const voiceIntentExports = appLoader({ stubs: { i18n: i18nExports } })('voice-intent');
const voiceFunnelExports = appLoader()('voice-funnel');
const voiceMishearingsExports = appLoader()('voice-mishearings');
const glassesTransport = appLoader()('glasses-transport');
const bootJarvisExports = appLoader()('boot-jarvis');
const powerLevelSoundExports = appLoader()('power-level-sound');
const powerLevelSecretExports = appLoader()('power-level-secret');
const powerExplosionExports = appLoader()('power-level-explosion');
const powerExplosionSoundExports = appLoader()('power-level-explosion-sound');
const imu = appLoader()('imu');
const timedModules = ['wake-word', 'wake-word-battery', 'battery-log', 'screen-timeout'].map(name => [name,
  ts.transpileModule(readFileSync(new URL(`../app/src/${name}.ts`, import.meta.url), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText]);
const marketModules = Object.create(null);
marketModules['./markets-lookup'] = appLoader()('markets-lookup');
marketModules['./markets-voice-directory'] = appLoader()('markets-voice-directory');
marketModules['./markets-synthetic.mjs'] = synthetic;
marketModules['./markets-cache-policy.mjs'] = cachePolicy;
for (const name of ['markets-asset-class', 'coding-read', 'phone-key-field', 'markets-cache', 'markets-read', 'markets-chart-axes', 'markets-intraday', 'markets-twelve-data', 'markets-fmp', 'markets-combined', 'markets-desk', 'markets']) {
  const exports = {};
  const source = ts.transpileModule(readFileSync(new URL(`../app/src/${name}.ts`, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(source, { exports, URL, AbortSignal, Intl, TextEncoder, setTimeout, clearTimeout, require: key => key === './i18n' ? i18nExports : marketModules[key] });
  marketModules[`./${name}`] = exports;
}
const textExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/text.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: textExports, TextEncoder });
const pageLimitsExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/page-limits.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: pageLimitsExports, TextEncoder, structuredClone, require: () => textExports });
const readerNavigateExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/reader-navigate.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: readerNavigateExports, require: () => textExports });
const bridgeVersionExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/bridge-version.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: bridgeVersionExports });
const readerPageText = (...args) => textExports.readerPages(...args).map(page => page.text);
const nativeWrapWidth = 540; // Fitted rows at this width stay on one line in the native simulator.
const nativeWidth = row => textExports.glassTextWidth(row, () => 21);

test('the user-turn highlight covers wrapped and inner blank rows but not the gap before the reply', () => {
  const [page] = textExports.readerPages('/ first line\n\n  more from the user\n\n\n> the reply', text => text.length, 200, 10, Infinity);
  assert.deepEqual([...page.userTurns], [1, 1, 1, 0, 0, 0]);
});
const statusExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/reader-status.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: statusExports, require: () => i18nExports });
const hintExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/footer-hint.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: hintExports, require: () => i18nExports, document: { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {}, getImageData: () => ({ data: new Uint8ClampedArray(280 * 28 * 4) }) }) }) } });
const usageResetExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/usage-reset.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: usageResetExports, require: () => i18nExports });

const glyphExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/fonts/glyphs.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: glyphExports });
const propExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/fonts/proportional.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: propExports });
const fineExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/fine-text.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: fineExports, require: name => ({ './i18n': i18nExports, './text': textExports, './fonts/glyphs': glyphExports, './fonts/proportional': propExports })[name], Uint8ClampedArray });
const renderFineText = (text, ...args) => fineExports.renderFineScreen({ text, userTurns: [] }, ...args);
// The HUD home (2026-12-11): the real app/src/hud-home modules, drawing with the same font tables.
const hudModules = hudHomeModules({ fine: fineExports, glyphs: glyphExports, prop: propExports });
// The Markets company view (2026-12-10): main.ts imports its models and the glasses renderer; the Demo data answers it.
for (const name of ['markets-company', 'markets-company-glasses', 'markets-demo']) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL(`../app/src/${name}.ts`, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    { exports, Intl, require: key => ({ './i18n': i18nExports, './fine-text': fineExports, './text': textExports, ...marketModules })[key] });
  marketModules[`./${name}`] = exports;
}
const sortExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/sort.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: sortExports, require: () => i18nExports });
const filterExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/filters.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: filterExports, require: () => i18nExports });

const composeExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/compose.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: composeExports, require: () => i18nExports });
// Send to HUD Desk (2026-12-04): main.ts reads the setup address's shape (SETUP_ADDRESS) from the real module.
const sendExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/reader-send.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: sendExports, require: () => i18nExports });
// The keyboard follows the glasses and the '/' picker (2026-12-03): the real modules.
const draftKeysExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/draft-keys.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: draftKeysExports });
const slashExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/slash.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: slashExports });
// The phone header (2026-11-30): its fit needs a laid-out page, which the stub page lacks (fitHeader
// skips it); the keyboard button's classes come from it.
const phoneHeaderExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/phone-header.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: phoneHeaderExports });
// The phone page's Appearance (Light, Dark, System): the real module; on the stub page it has no
// document parts to change, and it reads and saves its choice through the stub bridge.
const themeExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/theme.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: themeExports });
// The phone page's glasses strip and value rows (2026-12-01): the real modules.
const mirrorExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/glasses-mirror.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: mirrorExports, Proxy, Reflect, Uint8Array, Uint8ClampedArray, ArrayBuffer });
const pickRowsExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/pick-rows.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: pickRowsExports });
const stripExports = {};
const scenes = JSON.parse(readFileSync(new URL('../app/src/scenes/scrims.json', import.meta.url), 'utf8'));
const previewGestureExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/preview-gestures.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: previewGestureExports });
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/glasses-strip.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: stripExports, require: name => ({ './glasses-mirror': mirrorExports, './preview-gestures': previewGestureExports, './scenes/scrims.json': { default: scenes } })[name], setTimeout, clearTimeout });
// Sharing (2026-12-01): the glasses picture and the share helpers, the real modules (the picture is drawn only
// when the phone asks; the scene pictures are URL strings in the app, stubbed here).
const shotExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/glasses-shot.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: shotExports, require: name => ({ './glasses-mirror': mirrorExports, './glasses-strip': stripExports })[name], DataView, Uint8Array });
const shareExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/share.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: shareExports, require: () => i18nExports });
// Send to a chat (2026-12-02): the message, review and error helpers, the real module.
const chatShareExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/chat-share.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: chatShareExports, require: name => ({ './i18n': i18nExports, './share': shareExports, './chat-article.mjs': chatArticle })[name] });
const companyShareExports = appLoader({ stubs: { i18n: i18nExports } })('company-share');
// Demo mode's pairing slot (2026-12-01): the real module.
const demoModeExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/demo-mode.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: demoModeExports, JSON });
const licenceExports = appLoader({ globals: { crypto: globalThis.crypto, TextDecoder } })('licence.ts');
// Keyboard keep-awake and the black cover (2026-12-02): the real modules; the stub page has no media element,
// so the video fallback is absent unless a test passes a navigator with a wake lock (options.navigator).
const keyAwakeExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/key-awake.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: keyAwakeExports });
const blackCoverExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/black-cover.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: blackCoverExports });
const codingReadExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/coding-read.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: codingReadExports });
const listExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/session-list.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: listExports, __APP_VERSION__: '1.0.12', require: name => name === './i18n' ? i18nExports : textExports, TextEncoder, document: { createElement: () => ({ getContext: () => ({ font: '', measureText: t => ({ width: t.length * 10 }) }) }) } });
// Google Calendar in AI Chat (2026-12-02): ai-calendar.ts, imported by ai-chat.ts and main.ts.
const aiCalendarExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/ai-calendar.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
{ exports: aiCalendarExports, require: () => i18nExports, Intl });
const aiExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/ai-chat.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
{ exports: aiExports, require: name => ({ './ai-calendar': aiCalendarExports, './coding-read': codingReadExports,
  './session-list': listExports, './i18n': i18nExports })[name] });
const listFindExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/list-find.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
  { exports: listFindExports, require: name => ({ './text-match.mjs': textMatch })[name] });
const mailSource = ts.transpileModule(readFileSync(new URL('../app/src/mail.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
function mailModule(api) {
  const exports = {};
  vm.runInNewContext(mailSource, { exports, require: name => ({ './i18n': i18nExports, './session-list': listExports, './api': { api } })[name] });
  return exports;
}

const chatSource = ts.transpileModule(readFileSync(new URL('../app/src/chat.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
// sandbox: extra globals, e.g. an Intl whose default zone stands in for the phone's.
function chatModule(api, sandbox = {}) {
  const exports = {};
  vm.runInNewContext(chatSource, { exports, require: name => ({ './i18n': i18nExports, './mail': mailModule(api), './api': { api }, './session-list': listExports, './filters': filterExports, './sort': sortExports, './chat-lang.mjs': chatLang })[name], ...sandbox });
  return exports;
}
const readerModuleSource = ts.transpileModule(readFileSync(new URL('../app/src/reader-module.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
// The Reader module (2026-11-30) against a stubbed bridge api; setTimeout from the harness so a
// test runs the debounced place save itself.
function readerModule(api, sandbox = {}) {
  const exports = {};
  vm.runInNewContext(readerModuleSource, { exports, TextEncoder, require: name => ({ './i18n': i18nExports, './api': { api }, './chat': chatModule(api), './session-list': listExports })[name], ...sandbox });
  return exports;
}
// Library folders (2026-12-05): the browser's rows, the real module (its kind labels from a Reader module of its own).
const readerBrowseExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/reader-browse.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
  { exports: readerBrowseExports, Intl, require: name => ({ './i18n': i18nExports, './reader-module': readerModule({}) })[name] });
// News feeds (2026-12-07): the headline rows, the real module.
// Reading without the PC (2026-12-07): the phone copy's store and sync, the real modules (no IndexedDB in the harness, so the store
// works on the stub SDK storage; a test that needs a fake IndexedDB loads the modules itself, tests/reader-offline.test.mjs).
const offlineStoreExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/offline-store.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
  { exports: offlineStoreExports, TextEncoder, URL, Intl });
const aiPhoneExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/ai-phone.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
  { exports: aiPhoneExports, TextEncoder, TextDecoder, Response, ReadableStream, AbortSignal, crypto, btoa,
    require: name => name === './phone-key-field' ? marketModules['./phone-key-field'] : name === './voice-intent' ? voiceIntentExports : offlineStoreExports });
const offlineSyncExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/offline-sync.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
  { exports: offlineSyncExports, setTimeout, require: () => offlineStoreExports });
const readerNewsExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/reader-news.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
  { exports: readerNewsExports, require: name => ({ './i18n': i18nExports, './session-list': listExports })[name] });
const newsViewExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/news-view.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
  { exports: newsViewExports, require: () => i18nExports });
// Reader list tabs (2026-12-07): '[Saved {n}]  News {n}  PC'.
const readerTabsExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/reader-tabs.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
  { exports: readerTabsExports, require: name => ({ './i18n': i18nExports, './fine-text': fineExports, './session-list': listExports })[name], document: { createElement: () => ({ getContext: () => ({ font: '', measureText: t => ({ width: t.length * 10 }) }) }) } });
// The phone card's mirror of the Reader list (phone-mirror-reader, 2026-12-07).
const readerMirrorExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/reader-mirror.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
  { exports: readerMirrorExports, require: () => ({}) });
// Intl with `zone` as its default time zone: the phone's clock in a test, whatever this PC's zone is.
// `zone` is a name, or a function read each time a formatter is made (a phone that changes zone).
const phoneIntl = zone => Object.create(Intl, { DateTimeFormat: { value: function DateTimeFormat(locale, options = {}) {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: options.timeZone ?? (typeof zone === 'function' ? zone() : zone) });
} } });

// Exercise the real controller with a simulated Even bridge: no agent input,
// microphone access, network, or hardware claims.
async function harness(count = 2, voice = false, mode = 'tap', savedView = '', startupResult = 0, rejectAlignedMenu = false, savedWorkspaces = '', savedUsage = '', savedOpen = '', options = {}) {
  const activeHudModules = options.hudModules ?? hudModules;
  const elements = new Map(Object.entries(options.elements ?? {}));
  // focused: the id of the stub element with the focus (2026-12-03: focus() and blur() fire the element's own
  // listener, as the page does; dispatchEvent runs the listener of the event's type).
  const focus = { id: null };
  const element = id => {
    const classes = new Set();
    if (!elements.has(id)) elements.set(id, { id, value: '', hidden: false, textContent: '', listeners: {},
      ...(id.startsWith('glasses-') && { style: { setProperty() {} }, dataset: {}, classList: { toggle() {} }, setAttribute() {} }),
      ...(id === 'wake-status' && { classList: { contains: name => classes.has(name),
        toggle: (name, on) => on ? classes.add(name) : classes.delete(name) } }),
      ...(id === 'glasses-canvas' && options.previewContext && { getContext: () => options.previewContext }),
      addEventListener(name, fn) { this.listeners[name] = fn; },
      focus() { if (focus.id === id) return; focus.id = id; this.listeners.focus?.({ type: 'focus' }); },
      blur() { if (focus.id !== id) return; focus.id = null; this.listeners.blur?.({ type: 'blur' }); },
      dispatchEvent(ev) { this.listeners[ev.type]?.(ev); return true; } });
    return elements.get(id);
  };
  // The phone page shown (phone.ts PhonePage): tests set 'settings' (h.phonePage); showModulePage goes 'home'.
  const pendingDeletes = new Set();
  const phoneState = { page: options.phonePage ?? 'home' };
  const threads = Array.from({ length: count }, (_, i) => ({ handle: `terminal-${i}`, title: `Session ${i}`, agent: 'codex', state: 'unknown' }));
  const pages = [], sends = [], choices = [], timers = new Map(), mic = [], upgrades = [], transcriptions = [], images = [], imageIdles = [];
  const animations = new Map();
  const intervalDelays = new Map(); // interval id -> its delay (the list font's dot step, 2026-11-30)
  const timeouts = new Map();
  // Most controller fixtures start offline in demo and specify their preferences without a prefix.
  // Explicit pairing/demo fixtures use raw SDK keys so they can verify namespace isolation.
  const fixtureDemo = !options.pairing && !options.paired && !Object.hasOwn(options.storage ?? {}, 'code');
  const fixtureKey = key => fixtureDemo && !demoModeExports.SHARED_PREF_KEYS.includes(key) ? `demo:${key}` : key;
  // The HUD home (2026-12-11) is the start screen by default; these controller tests start on the module list as before
  // (Settings > HUD home off), in both namespaces, unless a test sets 'hud-start' itself.
  const hudDefault = Object.hasOwn(options.storage ?? {}, 'hud-start') ? [] : fixtureDemo ? [['demo:hud-start', 'off']] : [['hud-start', 'off'], ['demo:hud-start', 'off']];
  // Exercise startup animation explicitly. Other controller fixtures use the supported instant-start preference.
  const bootDefault = options.bootTest ? [] : [[fixtureKey('boot-anim'), 'off']];
  const storage = new Map([...hudDefault, ...bootDefault, ...Object.entries(options.storage ?? {}).map(([key, value]) => [fixtureKey(key), value])]);
  const stored = fixtureDemo ? {
    get: key => storage.get(fixtureKey(key)),
    *[Symbol.iterator]() { for (const [key, value] of storage) yield [key.replace(/^demo:/, ''), value]; },
  } : storage;
  let exited = 0;
  let timerId = 0, event, phoneDeps, deviceStatus, statusSubscriptions = 0;
  const windowListeners = new Map();
  const captureListeners = new Map();
  // The stub page: elements by id, and the document's own listeners (visibilitychange, selectionchange) so a
  // test can hide and show the page (h.visibility).
  const documentListeners = new Map();
  const pageDocument = { getElementById: element, visibilityState: options.initialVisibility ?? 'visible', addEventListener(name, fn) {
    const previous = documentListeners.get(name);
    documentListeners.set(name, previous ? event => { previous(event); fn(event); } : fn);
  } };
  if (options.hudPhone) pageDocument.createElement = () => ({ getContext: () => null });
  const phoneCalls = [];
  const bridgeUpdates = [];
  // apiTrace (2026-12-04): startup-order tests push start/end marks while connect runs.
  const apiTrace = options.apiTrace;
  const trace = name => { apiTrace?.push(name); };
  const diagPages = [];
  const bootDiagnostics = [];
  const captureDiag = line => (line.startsWith('[diag] Opening animation') ? bootDiagnostics : diagPages).push(line);
  const stubApi = {
    diagPage: async line => { captureDiag(line); return { ok: true }; },
    activity: async () => ({ state: 'unknown' }),
    threads: async () => { trace('threads'); return threads; },
    workspaces: async () => options.workspaces ?? [],
    thread: async h => ({ text: `Content ${h}` }),
    history: async () => ({ text: 'Older terminal output' }),
    capabilities: async () => {
      trace('capabilities:start');
      if (options.capabilitiesDelay) await new Promise(resolve => setTimeout(resolve, options.capabilitiesDelay));
      trace('capabilities:end');
      return { voice, ...(options.capabilities ?? {}) };
    },
    health: async () => { trace('health'); if (options.healthError) throw options.healthError; return { ok: true }; },
    mail: options.mail,
    chat: options.chat,
    reader: options.reader,
    markets: options.markets,
    analysisShare: options.analysisShare,
    ai: options.ai,
    search: options.search,
    wakeWord: options.wakeWord,
    wakeIntent: options.wakeIntent,
    wakeJev: options.wakeJev,
    wakeJevKey: options.wakeJevKey,
    transcribe: async (pcm, lang) => { transcriptions.push(pcm); return { text: lang === 'en' && options.wakeText || 'A voice test.' }; },
    imageIdle: async () => { imageIdles.push(Date.now()); return { ok: true }; },
    say: async (handle, text) => { sends.push({ handle, text }); return { sent: text }; },
    choice: async (handle, menuId, value, text) => {
      choices.push(text === undefined ? { handle, menuId, value } : { handle, menuId, value, text }); return { sent: text ?? value };
    },
  };
  const bridgeClient = options.bridgeFetch ? {} :
    { api: stubApi, isAiHandle: handle => handle.startsWith('ai:'), setDemo: options.setDemo ?? (() => {}), setApiLang() {}, setConnection() {}, currentBase: () => '' };
  if (options.bridgeFetch) {
    const source = ts.transpileModule(readFileSync(new URL('../app/src/api.ts', import.meta.url), 'utf8'),
      { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    vm.runInNewContext(source, { exports: bridgeClient, require: key => marketModules[key] ?? {}, TextEncoder,
      Uint8Array, URLSearchParams, AbortController, AbortSignal, fetch: options.bridgeFetch });
    const requestDiagnostic = bridgeClient.api.diagPage;
    bridgeClient.api.diagPage = line => {
      if (!line.startsWith('[diag] Opening animation')) return requestDiagnostic(line);
      captureDiag(line);
      return Promise.resolve({ ok: true });
    };
  }
  const { api } = bridgeClient;
  const bridge = {
    updateImageRawData: async value => {
      images.push(value);
      if (value.containerName === 'boot-jarvis' && options.bootTest?.imageMs) {
        await new Promise(resolve => setTimeout(resolve, options.bootTest.imageMs));
      }
      return 'success';
    },
    getLocalStorage: async key => {
      const pref = fixtureDemo ? key.replace(/^demo:/, '') : key;
      return storage.get(key) ?? (key === 'code' ? 'demo' : pref === 'recording-mode' ? mode : pref === 'lang' ? 'en' : pref === 'view-provider' ? savedView : pref === 'view-workspaces' ? savedWorkspaces : pref === 'usage-reset-mode' ? savedUsage : pref === 'open-thread' ? savedOpen : '');
    },
    setLocalStorage: async (key, value) => { storage.set(key, value); return true; },
    shutDownPageContainer: async () => { exited++; },
    createStartUpPageContainer: async p => { pages.push(p); pageMarks.set(p, upgrades.length); return startupResult; },
    rebuildPageContainer: async p => { pages.push(p); pageMarks.set(p, upgrades.length); return !(rejectAlignedMenu && p.textObject.some(c => c.containerName === 'menu-right') && (rejectAlignedMenu !== 'images' || !!p.imageObject)); },
    textContainerUpgrade: async value => { upgrades.push(value); return true; },
    onEvenHubEvent: fn => { event = fn; },
    onDeviceStatusChanged: fn => { deviceStatus = fn; statusSubscriptions++; },
    getDeviceInfo: async () => options.deviceInfo?.(raw => Status.fromJson(raw)) ?? null,
    audioControl: async on => { mic.push(on); return true; },
    imuControl: options.imuControl,
  };
  class Property {
    constructor(value) { Object.assign(this, value); }
    toJson() { return { ...this }; }
    static fromJson(value) { return new this(value); }
  }
  // Scope the app's parser adjustment to each fake app instance.
  class Status extends DeviceStatus {}
  const validated = [];
  const sdk = new Proxy({
    DeviceConnectType, DeviceModel, DeviceStatus: Status, formatEvenHubPageContainerValidationError,
    validateEvenHubPageContainer: payload => { validated.push(payload); return validateEvenHubPageContainer(payload); },
    ImageRawDataUpdateResult: { success: 'success' }, waitForEvenAppBridge: async () => bridge, AudioInputSource: { Glasses: 0, Phone: 1 },
    OsEventTypeList: { CLICK_EVENT: 0, SCROLL_TOP_EVENT: 1, SCROLL_BOTTOM_EVENT: 2, DOUBLE_CLICK_EVENT: 3,
      FOREGROUND_ENTER_EVENT: 4, FOREGROUND_EXIT_EVENT: 5, SYSTEM_EXIT_EVENT: 7, ABNORMAL_EXIT_EVENT: 6, IMU_DATA_REPORT: 8,
      LONG_PRESS_EVENT: 9, LONG_PRESS_RELEASE_EVENT: 10 },
  }, { get: (target, key) => target[key] ?? Property });
  const timedImports = Object.fromEntries(timedModules.map(([name, source]) => {
    const exports = {};
    vm.runInNewContext(source, {
      exports, Uint8Array, TextEncoder, crypto: globalThis.crypto, performance,
      require: key => ({ '@evenrealities/even_hub_sdk': sdk, './glasses-mirror': mirrorExports })[key] ?? marketModules[key],
      setTimeout: (fn, delay) => { timeouts.set(++timerId, { fn, delay }); return timerId; },
      clearTimeout: id => timeouts.delete(id),
      setInterval: (fn, delay) => { timers.set(++timerId, fn); intervalDelays.set(timerId, delay); return timerId; },
      clearInterval: id => timers.delete(id),
    });
    return ['./' + name, exports];
  }));
  // Power level readings: 1 in 10 is exactly 200,000,000 and starts the explosion (power-level-explosion.ts). A test that
  // wants it passes options.powerRandom; otherwise the first draw stays above the 200M share, so no reading explodes
  // and the power level tests stay deterministic in that respect.
  const timedWake = timedImports['./wake-word'];
  timedImports['./wake-word'] = { ...timedWake, randomPowerLevel: rand => timedWake.randomPowerLevel(rand ?? options.powerRandom
    ?? (() => { let draws = 0; return () => (draws++ === 0 ? 0.1 + 0.9 * Math.random() : Math.random()); })()) };
  const imports = {
    ...timedImports,
    './power-level-sound': options.powerLevelSound ?? powerLevelSoundExports,
    './power-level-secret': powerLevelSecretExports,
    './power-level-explosion': powerExplosionExports,
    './power-level-explosion-sound': powerExplosionSoundExports,
    ...activeHudModules,
    ...(!options.storeHud && { './hud-home/hud-home': {
      ...activeHudModules['./hud-home/hud-home'],
      createHudHome: deps => activeHudModules['./hud-home/hud-home'].createHudHome(
        deps, activeHudModules['./hud-home/styles'].HUD_STYLE_FACTORIES.map(({ id }) => id),
      ),
    } }),
    ...(options.hudJarvisAnimator && { './hud-home/hud-jarvis-anim': options.hudJarvisAnimator,
      './hud-home/styles/jarvis-panel': appLoader()('hud-home/styles/jarvis-panel') }),
    ...(options.hudPhone && { './hud-home/phone-hud': { createPhoneHud: options.hudPhone } }),
    ...(options.motionStyles && { './hud-home/styles/private-registry': {
      ...activeHudModules['./hud-home/styles/private-registry'],
      privateHudStyles: options.motionStyles,
      privateHudStyle: id => options.motionStyles.find(style => style.id === id),
    } }),
    ...marketModules,
    './markets-desk': { ...marketModules['./markets-desk'], createDeskMarkets: (...args) =>
      marketModules['./markets-desk'].createDeskMarkets(...args, options.marketFetch ?? (() => { throw new Error('Unexpected fetch'); })) },
    '@evenrealities/even_hub_sdk': sdk,
    './api': bridgeClient,
    // The '?' page 2 rows (2026-12-15), against the same dictionary as the app.
    './voice-commands': voiceCommandsExports,
    './voice-intent': voiceIntentExports,
    './voice-funnel': voiceFunnelExports,
    './voice-mishearings': voiceMishearingsExports,
    './ai-chat': aiExports,
    './ai-calendar': aiCalendarExports,
    './ai-phone': options.phoneAiBackend ? {
      ...aiPhoneExports,
      PhoneAi: class extends aiPhoneExports.PhoneAi {
        constructor(prefs) { super(prefs, options.phoneAiFetch ?? (async () => Response.json({ data: [] })), async () => options.phoneAiBackend); }
      },
    } : aiPhoneExports,
    // options.paired: run as a paired (non-demo) app; the stored code must then be 'eho1.fixture.code'.
    './pairing': options.pairing ?? (options.paired
      ? { parseCode: code => code === 'eho1.fixture.code' ? { topic: 'fixture', token: 'code' } : null, resolveBase: async () => 'https://bridge.fixture.test' }
      : { parseCode: () => null }),
    // Real dictionary; the page-filling DOM step is a no-op without a document.
    './i18n': { ...i18nExports, applyPage() {} },
    './text': textExports,
    './page-limits': pageLimitsExports,
    './guard-error': guardError,
    './imu': imu,
    './head-motion-test': options.headMotionTest ?? { mountHeadMotionTest: () => undefined },
    './reader-status': statusExports,
    './footer-hint': hintExports,
    './usage-reset': usageResetExports,
    './session-list': listExports,
    './coding-read': codingReadExports,
    './coding-board': codingBoardExports,
    './mail': mailModule(api),
    './chat': chatModule(api, options.chatSandbox),
    './reader-module': readerModule(api, { setTimeout: (fn, delay) => { timeouts.set(++timerId, { fn, delay }); return timerId; }, clearTimeout: id => timeouts.delete(id) }),
    './reader-navigate': readerNavigateExports,
    './filters': filterExports,
    './sort': sortExports,
    './compose': composeExports,
    './draft-keys': draftKeysExports,
    './reader-send': sendExports,
    './reader-browse': readerBrowseExports,
    './reader-news': readerNewsExports,
    './reader-tabs': readerTabsExports,
    './reader-mirror': readerMirrorExports,
    './news-view': newsViewExports,
    './offline-store': offlineStoreExports,
    './offline-sync': offlineSyncExports,
    './slash': slashExports,
    './phone-header': phoneHeaderExports,
    './theme': themeExports,
    './demo-mode': demoModeExports,
    './licence': options.licence ?? licenceExports,
    './key-awake': keyAwakeExports,
    './black-cover': blackCoverExports,
    './glasses-mirror': mirrorExports,
    './glasses-transport': glassesTransport,
    './boot-jarvis': options.bootTest ? {
      ...bootJarvisExports,
      createBootJarvisRunner: deps => bootJarvisExports.createBootJarvisRunner({ ...deps, setTimer: setTimeout, clearTimer: clearTimeout }),
    } : bootJarvisExports,
    './glasses-strip': { ...stripExports, createGlassesStrip: deps => stripExports.createGlassesStrip({ ...deps,
      timers: { setTimeout: options.previewContext ? setImmediate : () => {} },
    }) },
    './glasses-shot': shotExports,
    './share': shareExports,
    './chat-share': chatShareExports,
    './company-share': { ...companyShareExports, companyShareReport: options.companyShareReport ?? companyShareExports.companyShareReport },
    // The phone's chat picker is DOM-only (tests/sharing.test.mjs); main.ts reads its page size.
    './phone-chat': { PHONE_CHAT_PAGE: 40 },
    './bridge-version': bridgeVersionExports,
    // What's new is DOM-only (tests/whats-new.test.mjs); the glasses tests see a no-op.
    './whats-new': { createWhatsNew: () => ({ render() {}, check: async () => false }) },
    // Help rows and the last page are DOM-only (tests/links-help.test.mjs); the glasses tests see no-ops.
    './help-links': { createHelpLinks: () => ({ render() {} }), phoneOsFromUserAgent: () => '' },
    './last-page': { createLastPage: () => ({ save() {}, restore: async () => false }) },
    './external-url': { installExternalUrls() {} },
    './scene-assets': { sceneUrl: scene => scenes[scene].file ?? undefined },
    './pick-rows': pickRowsExports,
    './fine-text': fineExports,
    './wake-targets': wakeTargets,
    './jarvis-display': jarvisDisplay,
    './list-find': listFindExports,
    './text-match.mjs': textMatch,
    // The phone page is DOM-only and checked in a browser preview; the glasses tests see a no-op.
    './phone': { createPhone: deps => { phoneDeps = deps; return { connection: c => { phoneState.connection = c; phoneCalls.push(['connection', c.state]); }, load() {}, render: () => phoneCalls.push(['render']), retranslate: () => phoneCalls.push(['retranslate']), refreshLabels() {}, refreshDocs: () => phoneCalls.push(['refreshDocs']), marketsQuotes() {}, reloadMarkets() {},
      setBridgeUpdate: available => bridgeUpdates.push(available),
      renderLists: () => phoneCalls.push(['renderLists']), refreshAiChats: () => phoneCalls.push(['refreshAiChats']),
      showModulePage: () => { const moved = phoneState.page !== 'home'; phoneState.page = 'home'; if (moved) phoneCalls.push(['showModulePage']); return moved; },
      showSettings: () => { const moved = phoneState.page !== 'settings'; phoneState.page = 'settings'; if (moved) phoneCalls.push(['showSettings']); },
      showSettingsWithPreview: () => { phoneState.page = 'settings'; phoneCalls.push(['showSettingsWithPreview']); },
      // phone-mirror-reader: what the glasses' Reader list publishes to the Documents card.
      setReaderMirror: mirror => { phoneState.mirror = mirror; },
      page: () => phoneState.page, commitSwipeDelete() {}, swipeDeleteHides: (list, id) => pendingDeletes.has(list + ':' + id) }; } },
  };
  const source = ts.transpileModule(readFileSync(new URL('../app/src/main.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(source, {
    exports: {}, require: name => imports[name], document: pageDocument, Event, performance, Date: options.Date ?? Date,
    __APP_VERSION__: '1.0.12',
    __PLUS_BUILD__: options.plusBuild,
    __PHONE_APP_NAME__: options.plusBuild ? 'HUD Desk+' : undefined,
    location: { search: '' }, window: {
      AudioContext: options.AudioContext,
      addEventListener(name, fn, capture) { (capture === true ? captureListeners : windowListeners).set(name, fn); },
    }, URLSearchParams, Uint8Array, TextEncoder, atob,
    navigator: options.navigator,
    setInterval: (fn, delay) => { (delay === 200 ? animations : timers).set(++timerId, fn); intervalDelays.set(timerId, delay); return timerId; },
    clearInterval: id => { timers.delete(id); animations.delete(id); },
    setTimeout: (fn, delay) => { timeouts.set(++timerId, { fn, delay }); return timerId; },
    clearTimeout: id => timeouts.delete(id),
  });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const keyEvent = async (type, key, extra) => {
    let stopped = false;
    const event = { type, key, target: { tagName: 'BODY' }, preventDefault() {},
      stopImmediatePropagation() { stopped = true; }, ...extra };
    captureListeners.get(type)?.(event);
    if (!stopped) windowListeners.get(type)?.(event);
    await flush();
  };
  await flush();
  const pickRow = async i => { event({ listEvent: { currentSelectItemIndex: i, eventType: 0 } }); await flush(); };
  return { api, diagPages, bootDiagnostics, bridge, elements, pages, sends, choices, threads, timers, animations, intervalDelays, mic, upgrades, images, transcriptions, imageIdles, flush, phone: () => phoneDeps, phoneCalls, bridgeUpdates, storage: stored, timeouts, exited: () => exited, pickRow,
    focused: () => focus.id, phoneState, pendingDeletes, validated,
    statusSubscriptions: () => statusSubscriptions,
    deviceStatus: async raw => { deviceStatus(Status.fromJson(raw)); await flush(); },
    debounce: async () => { for (const [id, { fn }] of timeouts) { timeouts.delete(id); fn(); } await flush(); },
    menu: async id => { event({ menuItemClickEvent: { itemID: id } }); await flush(); },
    system: async (type, data) => { event({ sysEvent: { eventType: type, ...data } }); await flush(); },
    press: () => { event({ sysEvent: { eventType: 9 } }); },
    release: () => { event({ sysEvent: { eventType: 10 } }); },
    audio: (bytes = 32000, source = 0) => { event({ audioEvent: { audioPcm: new Uint8Array(bytes), source } }); },
    // Existing Coding checks index the body rows. Selector tests use the physical row.
    pick: i => pickRow(i + (pages.at(-1).menuObject?.menuItems?.some(item => item.itemID === 1001) ? 1 : 0)),
    tap: async () => { event({ textEvent: { eventType: 0 } }); await flush(); },
    back: async () => { event({ textEvent: { eventType: 3 } }); await flush(); },
    scroll: async direction => { event({ textEvent: { eventType: direction === 'up' ? 1 : 2 } }); await flush(); },
    pagehide: () => { windowListeners.get('pagehide')?.(); },
    pageshow: () => { windowListeners.get('pageshow')?.(); },
    // The page hidden (screen off, phone locked, Even app in the background) or shown again.
    visibility: async state => { pageDocument.visibilityState = state; documentListeners.get('visibilitychange')?.(); await flush(); },
    setVisibility: state => { pageDocument.visibilityState = state; },
    focus: () => { windowListeners.get('focus')?.(); },
    blur: () => { windowListeners.get('blur')?.(); },
    // Phone input reaches the document's capture listeners before the tapped control.
    tapPage: async (target = { tagName: 'DIV' }, type = 'click') => { documentListeners.get(type)?.({ type, isTrusted: true, target }); await flush(); },
    // Bluetooth keyboard on the phone: target defaults to the page body (no text box focused).
    key: (key, extra) => keyEvent('keydown', key, extra),
    keyup: (key, extra) => keyEvent('keyup', key, extra),
  };
}

test('the Glasses display setting persists and a wake key cannot move the Coding selection', async () => {
  const h = await harness();
  const setting = h.elements.get('glasses-screen-timeout');
  assert.equal(setting.value, 'never');
  setting.value = '30s';
  await setting.listeners.change();
  assert.equal(h.storage.get('glasses-screen-timeout'), '30s');
  await h.scroll('down');
  const selected = h.upgrades.findLast(update => update.containerName === 'menu-cursor')?.content;
  assert.ok(selected?.includes('>'));
  const timer = [...h.timeouts.values()].find(timer => timer.delay === 30_000);
  assert.ok(timer);
  timer.fn();
  await h.flush();
  assert.equal(h.pages.at(-1).textObject[0].containerName, 'sleep-input');
  const writes = h.upgrades.length;
  await h.key('ArrowDown', { code: 'ArrowDown' });
  await h.key('ArrowDown', { code: 'ArrowDown', repeat: true });
  await h.keyup('ArrowDown', { code: 'ArrowDown' });
  assert.equal(h.pages.at(-1).textObject.find(text => text.containerName === 'menu-cursor')?.content, selected);
  assert.equal(h.upgrades.length, writes, 'the wake press, repeat, and release perform no navigation');
  await h.scroll('down');
  assert.notEqual(h.upgrades.findLast(update => update.containerName === 'menu-cursor')?.content, selected);
});

// The module strip (2026-12-10): a click on row 0 opens it, `steps` swipes move along it (forward = right, wrapping),
// a click picks. The list's cursor must be on row 0, as on the glasses.
async function stripTo(h, steps = 1) {
  await h.tap();
  for (let i = 0; i < Math.abs(steps); i++) await h.scroll(steps > 0 ? 'down' : 'up');
  await h.tap(); await h.debounce();
}

async function readerTabTo(h) {
  await h.pickRow(1);
  await h.scroll('down');
  await h.tap();
}

const voiceBody = h => {
  // The newest voice-body text: a later in-place update, else the voice page's own container.
  const page = h.pages.findLast(p => p.textObject.some(c => c.containerName === 'voice-body'));
  const update = h.upgrades.slice(page ? pageMarks.get(page) ?? 0 : 0).findLast(u => u.containerName === 'voice-body');
  return update?.content ?? page?.textObject.find(c => c.containerName === 'voice-body')?.content;
};
const voiceHint = h => {
  const page = h.pages.findLast(p => p.textObject.some(c => c.containerName === 'voice-hint'));
  const update = h.upgrades.slice(page ? pageMarks.get(page) ?? 0 : 0).findLast(u => u.containerName === 'voice-hint');
  return update?.content ?? page?.textObject.find(c => c.containerName === 'voice-hint')?.content;
};

const moduleHarness = options => harness(15, false, 'tap', '', 0, false, '', '', '', options);

test('No-PC test matches unpaired startup, keeps the saved pairing and reconnects when turned off', async () => {
  const requests = [];
  const bridgeFetch = async url => {
    const path = new URL(url).pathname;
    requests.push(path);
    const answers = {
      '/healthz': { ok: true },
      '/api/capabilities': { modules: ['coding', 'email', 'chat', 'reader', 'ai'], ai: ['openrouter'],
        aiCalendar: true, localCloudAi: true, readerFiles: true, readerLibrary: true, readerNews: 2 },
    };
    return Response.json(answers[path] ?? []);
  };
  const code = 'eho1.fixture.code';
  const storage = { code, module: 'ai', 'ai-openrouter-phone-key': 'invented-test-key' };
  const start = overrides => moduleHarness({ paired: true, bridgeFetch, phoneAiBackend: new Map(), storage: { ...storage, ...overrides } });
  const baseline = await start({ code: '' });
  assert.equal(requests.length, 0);
  const h = await start({});
  assert.equal(lastConnection(h), 'connected');
  assert.equal(h.elements.get('no-pc-test').checked, false);
  assert.equal(h.elements.get('no-pc-test-marker').hidden, true);
  assert.doesNotMatch(container(h, 'head').content, /No-PC test/);
  assert.ok(h.phone().modules().offered.includes('email'));
  assert.equal(h.phone().aiSupported(), true);

  const before = requests.length;
  const toggle = async (app, checked) => {
    const target = app.elements.get('no-pc-test');
    target.checked = checked;
    target.listeners.change({ target });
    await app.flush();
  };
  await toggle(h, true);
  assert.equal(lastConnection(h), 'unpaired');
  assert.equal(h.phoneState.connection.test, true);
  assert.equal(h.elements.get('conn-save').hidden, true);
  assert.match(h.elements.get('diag').textContent, /PC bridge off \(test\)/);
  assert.doesNotMatch(h.elements.get('diag').textContent, /^OK \d+ms/m);
  assert.deepEqual([...h.phone().modules().offered], ['reader', 'ai', 'markets']);
  assert.equal(h.storage.get('no-pc-test'), 'on');
  assert.equal(h.storage.get('code'), code);
  assert.equal(h.elements.get('no-pc-test-marker').hidden, false);
  assert.match(container(h, 'head').content, /No-PC test/);
  assert.equal(h.phone().modules().offered.join(','), baseline.phone().modules().offered.join(','));
  assert.equal(h.phone().aiSupported(), baseline.phone().aiSupported());
  assert.equal(container(h, 'body').content, container(baseline, 'body').content);
  await assert.rejects(h.api.health(), /Bridge is not connected/);
  await assert.rejects(h.api.reader.list(0), /Bridge is not connected/);
  await assert.rejects(h.api.say('fixture', 'Forced bridge call'), /Bridge is not connected/);
  await h.debounce();
  await h.elements.get('conn').listeners.submit({ preventDefault() {} });
  assert.equal(requests.length, before, 'zero bridge requests while on, including reconnect and direct client calls');

  const restored = await start(Object.fromEntries(h.storage));
  assert.equal(restored.elements.get('no-pc-test').checked, true);
  assert.equal(restored.elements.get('no-pc-test-marker').hidden, false);
  assert.match(container(restored, 'head').content, /No-PC test/);
  assert.equal(requests.length, before, 'zero bridge requests on reload with the switch on');
  await toggle(restored, false);
  assert.equal(restored.storage.get('no-pc-test'), 'off');
  assert.equal(lastConnection(restored), 'connected');
  assert.ok(requests.slice(before).includes('/healthz'));
  assert.equal(restored.elements.get('no-pc-test-marker').hidden, true);
  assert.doesNotMatch(container(restored, 'head').content, /No-PC test/);
});

test('glasses offer OpenRouter (phone) in New chat before pairing and when the paired bridge is away', async () => {
  for (const paired of [false, true]) {
    const h = await moduleHarness({ paired, healthError: new Error('Failed to fetch'), phoneAiBackend: new Map(),
      storage: { code: paired ? 'eho1.fixture.code' : '', module: 'ai', 'ai-openrouter-phone-key': 'invented-test-key' } });
    assert.equal(lastConnection(h), paired ? 'offline' : 'unpaired');
    assert.equal(h.phone().modules().selected, 'ai');
    assert.equal(h.phone().modules().offered.includes('reader'), true, 'Reader stays available while unpaired or offline');
    assert.match(container(h, 'body').content, /New chat/);
    await h.pickRow(1);
    assert.match(container(h, 'body').content, /OpenRouter · your key/);
    assert.doesNotMatch(container(h, 'body').content, /PC bridge/);
    assert.match(container(h, 'body').content, /Cancel/);
  }
});

test('OpenRouter (phone) voice uses PC transcription by default when connected and honors a selected cloud transcriber', async () => {
  const chatRow = {
    id: 'phone:voice-chat', item: null, title: 'Voice chat', engine: 'openrouter-phone',
    model: 'deepseek/v4-flash', modelLabel: 'DeepSeek V4 Flash', updatedAt: 1, history: [], unread: false,
  };
  const catalogJson = {
    data: [
      { id: 'deepseek/v4-flash', name: 'DeepSeek V4 Flash', architecture: { input_modalities: ['text'], output_modalities: ['text'] } },
      { id: 'google/gemini-3.1-flash-lite', name: 'Gemini Flash Lite', architecture: { input_modalities: ['text', 'audio'], output_modalities: ['text'] } },
    ],
  };

  // 1. Bridge reachable with voice -> transcribes via bridge api.transcribe, sends text to OpenRouter (phone).
  const bridgePhoneCalls = [];
  const backend1 = new Map([['chats', JSON.stringify([chatRow])]]);
  const h1 = await moduleHarness({
    paired: true,
    capabilities: { modules: ['coding', 'ai'], ai: ['claude'], voice: true },
    storage: { code: 'eho1.fixture.code', module: 'ai', 'ai-openrouter-phone-key': 'sk-or-v1-0000111122223333abcd' },
    phoneAiBackend: backend1,
    phoneAiFetch: async (url, init) => {
      bridgePhoneCalls.push({ url, body: init?.body ? JSON.parse(init.body) : null });
      if (url.endsWith('/models')) return Response.json(catalogJson);
      if (url.endsWith('/audio/transcriptions')) return Response.json({ text: 'Cloud final transcript.' });
      return Response.json({ choices: [{ message: { content: 'Got it.' } }] });
    },
  });
  await h1.phone().openAiChat(chatRow.id);
  await h1.flush();
  h1.press(); await h1.flush();
  h1.audio();
  h1.release(); await h1.flush();
  assert.equal(h1.transcriptions.length, 1, 'transcribed through reachable PC bridge');
  assert.equal(bridgePhoneCalls.some(c => c.url.endsWith('/audio/transcriptions')), false, 'did not call phone STT when bridge is reachable');
  await h1.tap(); // confirm reviewed transcript -> sends text to phone model
  await h1.flush();
  const completion = bridgePhoneCalls.find(c => c.url.endsWith('/chat/completions'));
  assert.ok(completion, 'sent transcribed text to phone chat model');
  assert.equal(completion.body.messages.at(-1).content, 'A voice test.');

  // 2. An explicit cloud transcriber uses the full recording after the PC's live preview.
  const selected = 'mistralai/voxtral-mini-transcribe-3-0';
  await h1.phone().setPhoneAiPreset(chatRow.model, null, selected);
  await h1.phone().openAiChat(chatRow.id);
  await h1.flush();
  h1.press(); await h1.flush();
  h1.audio();
  const captionTimer = [...h1.intervalDelays].find(([id, delay]) => delay === 1500 && h1.timers.has(id))?.[0];
  assert.ok(captionTimer);
  h1.timers.get(captionTimer)(); await h1.flush();
  assert.match(voiceBody(h1), /A voice test/);
  assert.equal(h1.transcriptions.at(-1).length, 32000);
  assert.equal(bridgePhoneCalls.some(c => c.url.endsWith('/audio/transcriptions')), false);
  h1.audio();
  h1.release(); await h1.flush();
  assert.equal(h1.transcriptions.length, 2, 'bridge provided a preview, with no final bridge request');
  const cloud = bridgePhoneCalls.filter(c => c.url.endsWith('/audio/transcriptions'));
  assert.equal(cloud.length, 1);
  assert.equal(cloud[0].body.model, selected);
  assert.equal(Buffer.from(cloud[0].body.input_audio.data, 'base64').length, 44 + 64000);
  assert.match(voiceBody(h1), /Cloud final transcript/);
  await h1.tap();
  assert.equal(bridgePhoneCalls.findLast(c => c.url.endsWith('/chat/completions')).body.messages.at(-1).content, 'Cloud final transcript.');

  // 3. Bridge away -> uses the phone default transcriber, even for an audio-capable chat model.
  const awayPhoneCalls = [];
  const backend2 = new Map([['chats', JSON.stringify([{ ...chatRow, model: 'google/gemini-3.1-flash-lite' }])]]);
  const h2 = await moduleHarness({
    paired: true,
    healthError: new Error('Failed to fetch'),
    storage: { code: 'eho1.fixture.code', module: 'ai', 'ai-openrouter-phone-key': 'sk-or-v1-0000111122223333abcd' },
    phoneAiBackend: backend2,
    phoneAiFetch: async (url, init) => {
      awayPhoneCalls.push({ url, body: init?.body ? JSON.parse(init.body) : null });
      if (url.endsWith('/models')) return Response.json(catalogJson);
      if (url.endsWith('/audio/transcriptions')) return Response.json({ text: 'Offline spoken text.' });
      return Response.json({ choices: [{ message: { content: 'Got it offline.' } }] });
    },
  });
  await h2.phone().openAiChat(chatRow.id);
  await h2.flush();
  h2.press(); await h2.flush();
  h2.audio();
  h2.release(); await h2.flush();
  assert.equal(h2.transcriptions.length, 0, 'did not call bridge transcribe when away');
  const stt = awayPhoneCalls.find(c => c.url.endsWith('/audio/transcriptions'));
  assert.ok(stt, 'called phone OpenRouter transcription when bridge is away');
  assert.equal(stt.body.model, 'openai/whisper-large-v3-turbo');
  assert.match(voiceBody(h2), /Offline spoken text/);
});

test('HUD Desk opens Twelve Data Markets on glasses with no paired PC or reachable bridge', async () => {
  for (const paired of [false, true]) {
    const apiTrace = [];
    const secret = 'invented-markets-credential';
    const calls = [];
    const h = await moduleHarness({ paired, apiTrace, healthError: new Error('Failed to fetch'),
      storage: { code: paired ? 'eho1.fixture.code' : '' },
      marketFetch: async (url, options) => {
        calls.push({ url: url.href, header: options.headers.Authorization });
        if (url.pathname === '/time_series') return Response.json({ meta: { currency: 'USD', exchange_timezone: 'UTC' },
          values: [{ datetime: '2026-01-15 20:45:00', close: '44.12' }] });
        const symbols = url.searchParams.get('symbol').split(',');
        const quote = { name: 'Invented Foundry', close: '44.12', currency: 'USD', last_quote_at: 1768509900 };
        return Response.json(symbols.length === 1 ? quote : Object.fromEntries(symbols.map(symbol => [symbol, quote])));
      },
    });
    const phone = h.phone();
    assert.equal(lastConnection(h), paired ? 'offline' : 'unpaired');
    assert.equal(phone.marketsOffered(), true);
    const markets = phone.marketsSource();
    await phone.marketsSaveKey(secret, 'twelve-data');
    await markets.saveSettings({ provider: 'twelve-data', watchlist: ['NWTQ', 'FNDX'] });
    phone.marketsChanged();
    await h.flush();
    await phone.setModule('markets');
    await h.flush();
    assert.equal(phone.modules().selected, 'markets');
    assert.match(container(h, 'body').content, /NWTQ.*Invented Foundry/);
    await h.pickRow(1);
    assert.equal(h.pages.at(-1).imageObject.length, 4);
    assert.ok(h.pages.at(-1).textObject.every(c => c.content === ' '), 'quotes are picture pages in Native mode');
    assert.deepEqual(calls.map(call => new URL(call.url).pathname), ['/quote', '/time_series'], 'detail reuses the list quote and adds one chart request');
    assert.equal(calls[0].header, `apikey ${secret}`);
    assert.equal(new URL(calls[0].url).origin, 'https://api.twelvedata.com');
    assert.doesNotMatch(JSON.stringify([calls[0].url, h.pages, h.upgrades, h.diagPages, apiTrace]), new RegExp(secret));
    assert.equal(apiTrace.includes('threads'), false);
    if (!paired) assert.deepEqual(apiTrace, []);
  }
});

test('switching Markets provider refreshes quotes instead of showing no-price placeholders, and daily 429 updates row 0 and rows', async () => {
  let daily = false;
  const markets = demoMarketsSource();
  const provider = { id: 'bloomberg', name: 'Bloomberg', source: 'Bloomberg', delayNote: '', where: 'bridge' };
  const h = await moduleHarness({
    paired: true,
    markets,
    capabilities: { modules: ['coding', 'markets'], markets: { providers: [provider] } },
    storage: { code: 'eho1.fixture.code', lang: 'en', module: 'markets', 'markets-twelve-key': 'invented-key', 'markets-twelve-list': '["NWTQ","FNDX"]' },
    marketFetch: async url => {
      assert.notEqual(url.pathname, '/api_usage');
      if (daily) {
        return Response.json({
          status: 'error', code: 429,
          message: 'You have run out of API credits for the current day. 800 API credits were used, with the current limit being 800.',
        }, { status: 429 });
      }
      const quote = { name: 'Invented Foundry', close: '44.12', currency: 'USD', last_quote_at: 1768509900 };
      return Response.json({ NWTQ: quote, FNDX: { ...quote, name: 'Second Foundry', close: '19.50' } });
    },
  });
  const phone = h.phone();
  const next = await phone.marketsSource().saveSettings({ provider: 'twelve-data' });
  phone.marketsChanged(next);
  await h.flush();
  const body = () => container(h, 'body').content;
  assert.doesNotMatch(body(), /no price/, 'switching provider reads quotes instead of leaving no-price placeholders');
  assert.match(body(), /NWTQ.*Invented Foundry/);
  assert.equal(phone.marketsCreditsToday(), 2);
  // Trigger a daily 429 on a newly added ticker so it is not served from the 1-minute cache.
  daily = true;
  const withNew = await phone.marketsSource().saveSettings({ watchlist: ['NWTQ', 'FNDX', 'RLCD'] });
  phone.marketsChanged(withNew);
  await h.flush();
  await h.menu(1001);
  assert.match(container(h, 'menu-count').content, /Daily limit, resets \d\d:\d\d/);
  assert.match(body(), /RLCD · Today's credits used up, resets \d\d:\d\d/);
  // Initial 2 symbols + 1 credit on newly added RLCD (hits daily 429 -> cooldown blocks extra Refresh calls) = 3 credits.
  assert.equal(phone.marketsCreditsToday(), 3);
});

test('HUD Desk opens FMP Markets without a PC bridge: company view on equities, quote+intraday on indices, plan limit on blocked rows', async () => {
  const seenPaths = [];
  const secret = 'invented-fmp-secret-key';
  const h = await moduleHarness({
    paired: false,
    healthError: new Error('Failed to fetch'),
    storage: { code: '', lang: 'en', 'markets-source': 'fmp', 'markets-fmp-key': secret, 'markets-fmp-list': '["NWTQ","^INX1","0001.XF"]' },
    marketFetch: async url => {
      const p = url.pathname;
      const sym = url.searchParams.get('symbol') ?? url.searchParams.get('symbols');
      seenPaths.push(`${p}:${sym}`);
      if (p === '/stable/batch-quote') {
        return Response.json([
          { symbol: 'NWTQ', name: 'Northwind Devices', price: 120.5, change: 2.5, changePercentage: 2.12, previousClose: 118, marketCap: 120_500_000_000, exchange: 'NASDAQ', timestamp: 1796916300 },
          { symbol: '^INX1', name: 'Broad Composite', price: 4210.5, change: -15.25, changePercentage: -0.36, previousClose: 4225.75, exchange: 'INDEX', timestamp: 1796916300 },
        ]);
      }
      if (p === '/stable/quote' && sym === '0001.XF') {
        return Response.json({ 'Error Message': 'not available under your current subscription' }, { status: 402 });
      }
      if (p === '/stable/profile') return Response.json([{ symbol: 'NWTQ', companyName: 'Northwind Devices', currency: 'USD', exchange: 'NASDAQ', marketCap: 120_500_000_000 }]);
      if (p === '/stable/income-statement') return Response.json([
        { date: '2026-09-26', fiscalYear: '2026', reportedCurrency: 'USD', revenue: 48_000_000_000, operatingIncome: 14_400_000_000, epsDiluted: 11.2, weightedAverageShsOutDil: 1_000_000_000 },
      ]);
      if (p === '/stable/balance-sheet-statement') return Response.json([{ date: '2026-09-26', reportedCurrency: 'USD', netDebt: -8_000_000_000 }]);
      if (p === '/stable/analyst-estimates') return Response.json([{ date: '2027-09-25', revenueAvg: 53_000_000_000, ebitAvg: 15_900_000_000, epsAvg: 12.4, numAnalystsEps: 32 }]);
      if (p === '/stable/earnings') return Response.json([{ date: '2027-01-28', epsActual: null, epsEstimated: 3.25 }, { date: '2026-10-29', epsActual: 3.15, epsEstimated: 3.05 }]);
      if (p === '/stable/revenue-product-segmentation') return Response.json([{ date: '2026-09-26', fiscalYear: 2026, data: { Hardware: 26_000_000_000, Cloud: 22_000_000_000 } }]);
      if (p === '/stable/historical-chart/5min') return Response.json([
        { date: '2026-12-10 10:25:00', open: 120, high: 121, low: 119.5, close: 120.5, volume: 10000 },
        { date: '2026-12-10 09:30:00', open: 119, high: 120.2, low: 118.8, close: 120.0, volume: 20000 },
      ]);
      return Response.json([]);
    },
  });
  await h.flush();
  assert.match(container(h, 'menu-count').content.trim(), /^FMP /);
  assert.match(container(h, 'body').content, /NWTQ\s+Northwind Devices/);
  assert.match(container(h, 'body').content, /0001\.XF · Not in your FMP plan/);
  assert.equal(h.phone().glassesShareNote(), 'shotMarketsLicence');
  assert.ok(h.phone().marketsCreditsToday('fmp') >= 2);
  // Pick row 1 (NWTQ): opens 4-tile company view.
  await h.pickRow(1);
  await h.flush();
  assert.equal(h.pages.at(-1).imageObject?.length, 4, 'FMP equity opens 4-tile company view');
  // Double-click back to watchlist, pick row 2 (^INX1): opens quote+intraday only (no company endpoints).
  await h.back();
  await h.flush();
  const beforeIndex = seenPaths.length;
  await h.pickRow(2);
  await h.flush();
  const indexCalls = seenPaths.slice(beforeIndex);
  assert.ok(indexCalls.some(p => p.startsWith('/stable/historical-chart/5min:^INX1')), 'index fetches intraday');
  assert.ok(!indexCalls.some(p => p.includes('income-statement') || p.includes('analyst-estimates')), 'index never calls company endpoints');
  assert.doesNotMatch(JSON.stringify([h.pages, h.upgrades, h.diagPages]), new RegExp(secret), 'FMP key never leaks into pages or diagnostics');
});

test('no-PC Markets shows labelled Demo until keys are saved and follows both add and remove transitions', async () => {
  const h = await moduleHarness({ storage: { code: '', module: 'markets', 'markets-phone-list': '["NWTQ"]' },
    marketFetch: async url => Response.json(url.hostname === 'api.twelvedata.com'
      ? { name: 'Northwind Devices', close: '123', currency: 'USD' } : [{ symbol: 'NWTQ', price: 124 }]) });
  const phone = h.phone();
  assert.ok(phone.modules().offered.includes('markets'));
  assert.equal(phone.marketsNeedsPhoneKey(), true);
  const demo = await phone.marketsSource().quotes();
  assert.equal(demo.source, 'Demo data');
  assert.ok(demo.items.some(item => typeof item.last === 'number'));
  assert.match(container(h, 'menu-count').content, /Demo data/);
  assert.match(container(h, 'body').content, /free Twelve Data or FMP key/);
  const step = async (key, provider, expected) => {
    await phone.marketsSaveKey(key, provider);
    phone.marketsChanged();
    await h.flush();
    assert.equal((await phone.marketsSource().settings()).provider, expected);
    assert.equal(phone.marketsNeedsPhoneKey(), expected === 'demo');
    assert.equal(h.storage.get('markets-source'), undefined, 'fallback never overwrites the saved choice');
  };
  await step('fmp-fixture', 'fmp', 'fmp');
  await step('twelve-fixture', 'twelve-data', 'twelve-fmp');
  await step('', 'fmp', 'twelve-data');
  await step('', 'twelve-data', 'demo');
});

test('no-PC Markets temporarily falls back from a saved Bloomberg source and restores it on reconnect', async () => {
  const provider = { id: 'bloomberg', name: 'Bloomberg', source: 'Bloomberg', where: 'bridge' };
  const h = await moduleHarness({ paired: true,
    capabilities: { modules: ['coding', 'markets'], markets: { providers: [provider] } },
    storage: { code: 'eho1.fixture.code', module: 'reader', 'markets-source': 'bloomberg', 'markets-fmp-key': 'fixture' },
    markets: { settings: async () => ({ provider: 'bloomberg', providers: [provider], watchlist: [] }) } });
  const source = async () => (await h.phone().marketsSource().settings()).provider;
  assert.equal(await source(), 'bloomberg');
  const target = h.elements.get('no-pc-test');
  target.checked = true;
  target.listeners.change({ target });
  await h.flush();
  assert.equal(await source(), 'fmp');
  assert.equal(h.storage.get('markets-source'), 'bloomberg');
  target.checked = false;
  target.listeners.change({ target });
  await h.flush();
  assert.equal(await source(), 'bloomberg');
});

test('HUD Desk glasses picker toggles Twelve Data and FMP together and key save refreshes stale fmp-key-required watchlist', async () => {
  const tdSecret = 'invented-td-ui-secret';
  const fmpSecret = 'invented-fmp-ui-secret';
  const h = await moduleHarness({
    paired: false,
    healthError: new Error('Failed to fetch'),
    storage: { code: '', lang: 'en', 'markets-source': 'fmp', 'markets-fmp-list': '["NWTQ"]', 'markets-twelve-key': tdSecret },
    marketFetch: async url => {
      if (url.origin === 'https://api.twelvedata.com') {
        if (url.pathname === '/quote') {
          return Response.json({ name: 'Northwind Devices', close: '122.40', currency: 'USD', percent_change: '3.73', last_quote_at: 1796916300 });
        }
        return Response.json({ status: 'error', code: 403, message: 'plan' }, { status: 403 });
      }
      if (url.pathname === '/stable/quote') {
        return Response.json([{ symbol: 'NWTQ', name: 'Northwind Devices', price: 120.5, change: 2.5, changePercentage: 2.12, exchange: 'NASDAQ', timestamp: 1796916300 }]);
      }
      if (url.pathname === '/stable/profile') return Response.json([{ symbol: 'NWTQ', companyName: 'Northwind Devices', currency: 'USD', exchange: 'NASDAQ' }]);
      return Response.json([]);
    },
  });
  await h.flush();
  // A saved FMP choice without a key temporarily uses the available Twelve Data source.
  assert.match(container(h, 'menu-count').content.trim(), /^Twelve Data /);

  // Save FMP key (as phone-markets.ts does: saveKey then marketsChanged(undefined)) -> watchlist refreshes immediately!
  await h.phone().marketsSaveKey(fmpSecret, 'fmp');
  h.phone().marketsChanged(undefined);
  await h.flush();
  assert.doesNotMatch(container(h, 'body').content, /Add your FMP key/);
  assert.match(container(h, 'body').content, /NWTQ\s+Northwind Devices/);
  assert.match(container(h, 'menu-right').content, /120\.50/);

  // Open Data source. One radio is marked. Choosing Twelve Data + FMP leaves the picker on that source.
  await h.menu(1150);
  await h.flush();
  const pickerBefore = container(h, 'body').content;
  assert.match(pickerBefore, /\[x\] FMP/);
  assert.match(pickerBefore, /\[ \] Twelve Data \+ FMP \(Recommended\)/);
  assert.doesNotMatch(pickerBefore, /Yahoo|Demo data/);
  const combinedRow = pickerBefore.split('\n').findIndex(line => line.includes('Twelve Data + FMP'));
  await h.pickRow(combinedRow);
  await h.flush();
  assert.match(container(h, 'menu-count').content.trim(), /^Twelve Data \+ FMP /);
  assert.match(container(h, 'menu-right').content, /122\.40/);
  assert.equal(h.phone().glassesShareNote(), 'shotMarketsLicence');
  assert.doesNotMatch(JSON.stringify([h.pages, h.upgrades, h.diagPages]), new RegExp(`${tdSecret}|${fmpSecret}`));
});

// The Markets company view (2026-12-10): a click on a ticker whose provider says company: true opens the company pages
// (pictures in four tiles); a swipe turns them; a double-click goes back to the watchlist on the same row. A tap on a
// ticker in the phone's Markets card (Eugene: "can you make them clickable so that g2 goes to that securities page?")
// switches the glasses to Markets from another module and opens that security; back lands on its row. Demo data only.
function demoMarketsSource() {
  const demo = marketModules['./markets-demo'], company = marketModules['./markets-company'];
  const call = (path, query = {}, body = {}) => demo.demoMarkets(path.startsWith('POST') ? 'POST' : 'GET', path.replace(/^(GET|POST) /, ''), new URLSearchParams(query), body);
  const calls = [];
  const failures = new Set();
  const read = (kind, symbol) => {
    calls.push(symbol ? [kind, symbol] : [kind]);
    if (failures.has(kind)) throw new Error('terminal-offline');
    return call('GET /api/markets/' + kind, symbol ? { symbol } : {});
  };
  return {
    calls, failures,
    settings: async () => call('GET /api/markets/settings'),
    saveSettings: async change => call('POST /api/markets/settings', {}, change),
    quotes: async () => read('quotes'),
    detail: async symbol => read('detail', symbol),
    company: async symbol => company.parseCompanyAnswer(JSON.parse(JSON.stringify(read('company', symbol)))),
  };
}
test('Markets company view on the glasses: click opens the pages, swipe turns them, back returns to the row; a phone tap opens a security', async () => {
  const markets = demoMarketsSource();
  const provider = marketModules['./markets-demo'].DEMO_MARKETS_PROVIDER;
  const h = await moduleHarness({ markets, capabilities: { modules: ['coding', 'markets'], markets: { providers: [provider] } }, storage: { lang: 'en' } });
  const phone = h.phone();
  const selectedRow = () => container(h, 'menu-cursor').content.split('\n').findIndex(row => row.startsWith('>'));
  await phone.setModule('markets');
  await h.flush();
  assert.deepEqual(markets.calls, [['quotes']]);
  assert.match(JSON.stringify(h.pages.at(-1)), /FBKM US/);
  const tiles = () => h.images.filter(image => image.imageData?.length === 288 * 144);
  // FBKM is the watchlist's fourth entry: row 4 under row 0.
  const before = tiles().length;
  await h.pickRow(4);
  await h.flush();
  assert.deepEqual(markets.calls.at(-1), ['company', 'FBKM US Equity']);
  const page = h.pages.at(-1);
  assert.equal(page.imageObject.length, 4, 'four image tiles');
  for (const tile of page.imageObject) assert.ok(tile.width === 288 && tile.height === 144, 'each tile within the SDK image limits');
  assert.deepEqual(Array.from(page.menuObject.menuItems, item => item.itemID), [1001, 1153, 1151, 1004, 1006, 1109, 1099]);
  const first = tiles().length;
  assert.ok(first - before >= 2, 'the first page is sent');
  // A swipe turns to page 2 (Quarterly EPS): only changed tiles are sent; past the last page nothing changes.
  await h.scroll('down');
  await h.flush();
  assert.ok(tiles().length > first, 'page 2 is sent');
  for (let i = 0; i < 8; i++) { await h.scroll('down'); await h.flush(); }
  const atEnd = tiles().length;
  await h.scroll('down');
  await h.flush();
  assert.equal(tiles().length, atEnd, 'no page after the last');
  await h.debounce();
  assert.deepEqual(markets.calls, [['quotes'], ['company', 'FBKM US Equity']], 'paging and elapsed timers do not read');
  await h.tap();
  await h.menu(1001);
  assert.deepEqual(markets.calls.slice(2), [['company', 'FBKM US Equity'], ['company', 'FBKM US Equity']], 'company click and menu refresh read once each');
  await h.menu(1151);
  assert.deepEqual(markets.calls.at(-1), ['detail', 'FBKM US Equity']);
  await h.back();
  assert.deepEqual(markets.calls.at(-1), ['detail', 'FBKM US Equity'], 'returning to the company does not read again');
  // Back: the watchlist with the cursor on FBKM.
  await h.back();
  await h.flush();
  assert.equal(selectedRow(), 4);
  assert.equal(markets.calls.length, 5, 'back to the list does not read');
  // The index has no company: its click opens the detail page.
  await h.pickRow(1);
  await h.flush();
  assert.deepEqual(markets.calls.at(-1), ['detail', 'DEMO500 Index']);
  assert.deepEqual(Array.from(h.pages.at(-1).menuObject.menuItems, item => item.itemID), [1001, 1004, 1006, 1109, 1099]);
  await h.tap();
  await h.menu(1001);
  assert.deepEqual(markets.calls.slice(5), Array(3).fill(['detail', 'DEMO500 Index']), 'detail open, click and menu refresh');
  await h.debounce();
  assert.equal(markets.calls.length, 8, 'detail has no scheduled reads');
  await h.back();
  await h.flush();
  // From the phone while the glasses show Coding: Markets first, then RLCD's company view; back lands on its row (5).
  await phone.setModule('coding');
  await h.flush();
  assert.equal(phone.modules().selected, 'coding');
  const symbol = 'RLCD US Equity';
  const panelRead = markets.company(symbol).then(view => ({ view }));
  await phone.marketsOpenOnGlasses(symbol, panelRead);
  await h.flush();
  assert.equal(phone.modules().selected, 'markets');
  assert.deepEqual(markets.calls.slice(8), [['company', symbol], ['quotes']], 'phone tap shares its one ticker read and opens Markets once');
  assert.equal(h.pages.at(-1).imageObject.length, 4);
  await h.back();
  await h.flush();
  assert.equal(selectedRow(), 5, 'back from a phone-opened security lands on its row');
  assert.equal(markets.calls.length, 10);
});

test('Markets animates kept quote rows, flags a move and records the price shown by both ticker entry points', async () => {
  const markets = demoMarketsSource();
  const provider = marketModules['./markets-demo'].DEMO_MARKETS_PROVIDER;
  const initial = await markets.quotes();
  const [index, company] = initial.items;
  const changed = { ...initial, items: [{ ...index, last: index.last * 1.02 }, { ...company, last: company.last * 1.02 }] };
  let answer = initial;
  let finish;
  markets.quotes = () => finish ? new Promise(resolve => { finish = resolve; }) : Promise.resolve(answer);
  const h = await moduleHarness({ markets, capabilities: { modules: ['coding', 'markets'], markets: { providers: [provider] } },
    storage: { lang: 'en', module: 'markets' } });
  const marks = () => container(h, 'menu-cursor').content.split('\n').slice(1).map(row => row.trim().at(-1));
  assert.deepEqual(marks().slice(0, 2), ['-', '-']);
  const previousPrices = container(h, 'menu-right').content;
  finish = true;
  await h.menu(1001);
  assert.deepEqual(marks().slice(0, 2), ['·', '·']);
  assert.equal(container(h, 'menu-right').content, previousPrices);
  finish(changed);
  finish = undefined;
  answer = changed;
  await h.flush();
  assert.deepEqual(marks().slice(0, 2), ['/', '/']);

  await h.pickRow(1);
  await h.back();
  assert.equal(marks()[0], '-');
  assert.equal(h.phone().marketsMark('demo', index, false, false), '-');
  const viewed = await markets.company(company.symbol);
  await h.phone().marketsOpenOnGlasses(company.symbol, Promise.resolve({ view: viewed }));
  await h.back();
  assert.equal(marks()[1], '-');
  assert.equal(h.phone().marketsMark('demo', company, false, false), '-');
  const persisted = JSON.parse(await h.bridge.getLocalStorage('markets-seen-prices'));
  assert.ok(persisted.some(([provider, symbol, price]) => provider === 'demo' && symbol === company.symbol && price === viewed.valuation.price));
});

test('Markets startup, module strip and keyboard each read once; failed reads wait for an explicit request', async () => {
  const markets = demoMarketsSource();
  const provider = marketModules['./markets-demo'].DEMO_MARKETS_PROVIDER;
  const h = await moduleHarness({ markets, capabilities: { modules: ['coding', 'markets'], markets: { providers: [provider] } },
    storage: { lang: 'en', module: 'markets' } });
  const phone = h.phone();
  assert.deepEqual(markets.calls, [['quotes']], 'startup on Markets');
  const count = () => markets.calls.length;
  // Simulate five minutes: each tick runs all scheduled timeouts up to 60 s and lets async work settle.
  const minutes = async () => {
    for (let i = 0; i < 5; i++) {
      for (const [id, { fn, delay }] of [...h.timeouts]) {
        if (delay <= 60_000 && h.timeouts.delete(id)) fn();
      }
      await h.flush();
    }
  };
  await minutes();
  await h.deviceStatus({ connectType: 'connected', isWearing: false, isInCase: false });
  await minutes();
  assert.equal(count(), 1, 'no watchlist reads while idle or off the face');
  const stamp = container(h, 'menu-count').content.trim();
  markets.failures.add('quotes');
  await h.menu(1001);
  assert.equal(count(), 2);
  assert.match(container(h, 'body').content, /Bloomberg Terminal not running/);
  assert.match(container(h, 'menu-count').content, /\(old\)/);
  assert.ok(container(h, 'menu-count').content.includes(stamp));
  await minutes();
  assert.equal(count(), 2, 'watchlist failure scheduled no retry');
  await h.pickRow(1);
  const fresh = createHash('sha256').update(JSON.stringify(shownTiles(h))).digest('hex');
  markets.failures.add('detail');
  await h.tap();
  assert.notEqual(createHash('sha256').update(JSON.stringify(shownTiles(h))).digest('hex'), fresh, 'the old-data marker redraws the quote');
  await minutes();
  assert.equal(count(), 4, 'detail failure scheduled no retry');
  await h.back();
  assert.equal(count(), 4);
  markets.failures.delete('quotes');
  await phone.setModule('coding');
  await stripTo(h);
  assert.equal(phone.modules().selected, 'markets');
  assert.equal(count(), 5, 'module strip');
  await phone.setModule('coding');
  await h.key('p', { ctrlKey: true, shiftKey: true });
  for (const c of 'markets') await h.key(c);
  await h.debounce();
  await h.key('Enter');
  assert.equal(phone.modules().selected, 'markets');
  assert.equal(count(), 6, 'keyboard palette');
  await h.key('r', { ctrlKey: true });
  assert.equal(count(), 7, 'keyboard refresh');
});

test('Markets large-cap company charts turn in Native and recover from slow or rejected tiles', async () => {
  const markets = demoMarketsSource(), views = marketModules['./markets-company'];
  markets.company = async symbol => {
    markets.calls.push(['company', symbol]);
    return views.parseCompanyAnswer({ company: largeCompany(symbol) });
  };
  const provider = marketModules['./markets-demo'].DEMO_MARKETS_PROVIDER;
  const h = await moduleHarness({ markets, capabilities: { modules: ['coding', 'markets'], markets: { providers: [provider] } },
    storage: { lang: 'en', module: 'markets', 'list-text': 'native', 'reader-text': 'terminus' } });
  const send = h.bridge.updateImageRawData;
  await h.pickRow(4);
  const opening = h.pages.at(-1);
  assert.equal(opening.imageObject.length, 4);
  assert.deepEqual(Array.from(opening.textObject, c => c.content), [' ', ' '], 'the company page has no scrollable text');
  await h.scroll('down');
  await h.scroll('down');
  await h.scroll('down');
  const tileMap = () => createHash('sha256').update(JSON.stringify(shownTiles(h))).digest('hex');
  const fiscal = tileMap();
  let release;
  let remaining = 2;
  const attempted = [];
  h.bridge.updateImageRawData = async value => {
    attempted.push(value.containerName);
    if (value.containerName === 'fine-0' && remaining > 0) {
      if (remaining-- === 2) await new Promise(resolve => { release = resolve; });
      return 'rejected';
    }
    return send(value);
  };
  await h.scroll('down');
  assert.equal(typeof release, 'function');
  await h.debounce();
  const status = () => h.upgrades.findLast(upgrade => upgrade.containerName === 'market-draw')?.content;
  assert.match(status(), /Drawing chart/);
  release();
  await h.flush();
  assert.match(status(), /Tap to retry/);
  assert.deepEqual(attempted, ['fine-0', 'fine-0', 'fine-1', 'fine-2', 'fine-3']);
  await h.tap();
  assert.equal(attempted.at(-1), 'fine-0', 'recover only the missing tile');
  assert.equal(status(), ' ');
  assert.notEqual(tileMap(), fiscal);
  const charts = [tileMap()];
  for (let i = 0; i < 3; i++) { await h.scroll('down'); charts.push(tileMap()); }
  assert.equal(new Set(charts).size, 4);
  await h.scroll('down');
  assert.equal(tileMap(), charts.at(-1));
  assert.deepEqual(markets.calls, [['quotes'], ['company', 'FBKM US Equity']]);

  // Choose each display option on the last chart without reopening or fetching the ticker.
  await h.menu(1004);
  await h.scroll('down');
  await h.tap();
  const pixelFont = h.storage.get('list-text');
  assert.notEqual(pixelFont, 'native');
  await h.menu(1109);
  await h.scroll('down');
  await h.tap();
  assert.notEqual(h.storage.get('reader-turn-bg'), 'dimreplies');
  await h.menu(1006);
  await h.pickRow(2);
  assert.equal(h.storage.get('reader-ink'), '14');
  assert.equal(h.pages.at(-1).imageObject.length, 4);
  const afterChoice = tileMap();
  await h.scroll('down');
  assert.equal(tileMap(), afterChoice, 'the display choices returned to the last chart');
  await h.key(',', { ctrlKey: true });
  const beforeReturn = h.images.length;
  await h.key('Escape');
  assert.equal(h.images.length - beforeReturn, 4, 'rebuilding the page after a menu sends all four tiles');
  assert.equal(tileMap(), afterChoice);
  assert.equal(markets.calls.length, 2);

  await h.menu(1151);
  assert.equal(h.pages.at(-1).imageObject.length, 4, 'quote detail in the pixel font');
  await h.menu(1004);
  await h.scroll('up');
  await h.tap();
  assert.equal(h.storage.get('list-text'), 'native');
  const native = h.pages.at(-1);
  assert.ok(native.textObject.every(c => c.content === ' '));
  assert.equal(native.imageObject.length, 4);
  assert.ok(native.imageObject.every(c => c.height === 144));
  assert.deepEqual(markets.calls.at(-1), ['detail', 'FBKM US Equity']);
  assert.equal(markets.calls.length, 3);
});

test('Markets opens a company before company capability metadata, keeps its page on a failure, and retries explicitly', async () => {
  const markets = demoMarketsSource(), model = marketModules['./markets-company'];
  const symbol = 'FBKM US Equity';
  let resolveCompany, rejectCompany;
  markets.company = async ticker => {
    markets.calls.push(['company', ticker]);
    return new Promise((resolve, reject) => { resolveCompany = resolve; rejectCompany = reject; });
  };
  const h = await moduleHarness({ markets, capabilities: { modules: ['coding', 'markets'] },
    storage: { lang: 'en', module: 'markets' } });
  const snapshot = () => createHash('sha256').update(JSON.stringify(shownTiles(h))).digest('hex');
  await h.pickRow(4);
  assert.deepEqual(markets.calls, [['quotes'], ['company', symbol]]);
  assert.equal(h.pages.at(-1).imageObject.length, 4, 'loading uses the company layout');
  const loading = snapshot();
  await h.tap();
  assert.equal(markets.calls.length, 2, 'tap joins the pending read');
  rejectCompany(new Error('timeout'));
  await h.flush();
  assert.notEqual(snapshot(), loading, 'the company layout draws the error');
  assert.equal(h.pages.at(-1).imageObject.length, 4);
  assert.equal(markets.calls.length, 2, 'a company failure is not an implicit quote request');
  const failed = snapshot();
  await h.menu(1151);
  assert.equal(h.pages.at(-1).imageObject.length, 4);
  assert.ok(!h.pages.at(-1).menuObject.menuItems.some(item => item.itemID === 1151), 'Price and consensus is the quote picture');
  assert.deepEqual(markets.calls.at(-1), ['detail', symbol]);
  await h.back();
  assert.equal(snapshot(), failed, 'Price and consensus returns to the company error');
  await h.menu(1001);
  resolveCompany(model.parseCompanyAnswer({ company: largeCompany(symbol) }));
  await h.flush();
  assert.notEqual(snapshot(), failed, 'success draws the company data');
  await h.scroll('down');
  assert.equal(markets.calls.length, 4);
});

test('Markets opens quote detail when the company endpoint explicitly has no support', async () => {
  const markets = demoMarketsSource(), symbol = 'FBKM US Equity';
  markets.company = async ticker => {
    markets.calls.push(['company', ticker]);
    throw new Error('not-supported');
  };
  const h = await moduleHarness({ markets, capabilities: { modules: ['coding', 'markets'] }, storage: { lang: 'en', module: 'markets' } });
  await h.pickRow(4);
  assert.deepEqual(markets.calls, [['quotes'], ['company', symbol], ['detail', symbol]]);
  assert.equal(h.pages.at(-1).imageObject.length, 4);
  assert.ok(!h.pages.at(-1).menuObject.menuItems.some(item => item.itemID === 1151));
});

test('Markets opens an index and a stock on the intraday chart', async () => {
  const markets = demoMarketsSource(), demo = marketModules['./markets-demo'];
  markets.intraday = async symbol => {
    markets.calls.push(['intraday', symbol]);
    return demo.demoIntraday(symbol, Date.parse('2026-12-10T18:00:00Z'));
  };
  const h = await moduleHarness({ markets, capabilities: { modules: ['coding', 'markets'], markets: { providers: [demo.DEMO_MARKETS_PROVIDER] } },
    storage: { lang: 'en', module: 'markets', 'list-text': 'native' } });
  const frames = () => createHash('sha256').update(JSON.stringify(shownTiles(h))).digest('hex');
  const page = () => h.elements.get('diag').textContent;
  await h.pickRow(1);
  assert.match(page(), /Markets page 1: rendered/);
  assert.equal(h.pages.at(-1).imageObject.length, 4);
  assert.deepEqual(markets.calls.slice(1), [['detail', 'DEMO500 Index'], ['intraday', 'DEMO500 Index']]);
  const first = frames();
  await h.scroll('down');
  assert.match(page(), /Markets page 2: rendered/);
  assert.notEqual(frames(), first);
  await h.back();
  await h.pickRow(4);
  assert.match(page(), /Markets page 1: rendered/);
  assert.equal(h.pages.at(-1).imageObject.length, 4, 'a stock opens on the chart picture');
  const stockFirst = frames();
  await h.scroll('down');
  assert.match(page(), /Markets page 2: rendered/);
  assert.notEqual(frames(), stockFirst, 'the page after the chart is a different picture');
  assert.deepEqual(markets.calls.slice(3), [['company', 'FBKM US Equity'], ['intraday', 'FBKM US Equity']]);
  await h.menu(1151);
  assert.deepEqual(markets.calls.slice(5), [['detail', 'FBKM US Equity']], 'Price and consensus uses the quote, with the chart on the company pages');
});

test('Markets share on glasses sends from the picker, remembers the optional format, and retries the same send', async () => {
  const market = marketModules['./markets-demo'];
  const sends = [];
  let options = { whatsapp: true, print: true, accounts: [{ id: 'work', address: 'work@example.test' }] };
  let fail = false;
  let pending = Promise.withResolvers();
  const h = await moduleHarness({ markets: demoMarketsSource(),
    capabilities: { modules: ['coding', 'markets', 'chat', 'email'], markets: { providers: [market.DEMO_MARKETS_PROVIDER] } },
    storage: { lang: 'en', module: 'markets', 'list-text': 'native' },
    companyShareReport: (_doc, company) => {
      assert.equal(company.view.symbol, 'FBKM US Equity');
      return { title: 'Fabrikam' };
    },
    analysisShare: {
      options: async () => options,
      send: async input => { sends.push(input); if (fail) throw new Error('fixture refusal'); await pending?.promise; return { ok: true }; },
    },
  });
  await h.pickRow(4);
  await h.menu(1153);
  assert.match(container(h, 'body').content, /Share · PDF[\s\S]*A4 images[\s\S]*Markdown[\s\S]*WhatsApp[\s\S]*work@example\.test/);
  await h.pickRow(4);
  assert.equal(sends.length, 1);
  assert.equal(sends[0].target, 'whatsapp');
  assert.equal(sends[0].format, 'pdf');
  assert.match(voiceBody(h), /WhatsApp/);
  await h.tap();
  await h.pickRow(5);
  assert.equal(sends.length, 1, 'ignores taps while the send is pending');
  pending.resolve();
  pending = undefined;
  await h.flush();
  assert.ok(container(h, 'market-draw'), 'returns to the ticker automatically');
  assert.equal(h.upgrades.findLast(update => update.containerName === 'market-draw')?.content, 'Sent');
  const toastTimer = [...h.timeouts.values()].find(timer => timer.delay === 2300);
  assert.ok(toastTimer);
  toastTimer.fn();
  await h.flush();
  assert.equal(h.upgrades.findLast(update => update.containerName === 'market-draw')?.content, ' ');

  await h.menu(1153);
  await h.pickRow(2);
  assert.match(container(h, 'body').content, /Share · A4 images/);
  assert.equal(sends.length, 1);
  await h.pickRow(5);
  assert.equal(sends.length, 2);
  assert.equal(sends[1].account, 'work');
  assert.equal(sends[1].format, 'images');
  assert.equal(h.storage.get('markets-share-format'), 'images');

  options = { ...options, whatsapp: false };
  await h.menu(1153);
  assert.doesNotMatch(container(h, 'body').content, /WhatsApp/);
  fail = true;
  await h.pickRow(4);
  assert.match(container(h, 'body').content, /fixture refusal[\s\S]*work@example\.test/);
  assert.equal(sends[2].account, 'work');
  assert.equal(sends[2].format, 'images');
  fail = false;
  await h.pickRow(4);
  assert.equal(sends.length, 4);
  assert.equal(sends[3].sendId, sends[2].sendId);
  assert.ok(container(h, 'market-draw'));
  options = { ...options, accounts: [] };
  await h.menu(1153);
  const unavailable = h.pages.at(-1).textObject.map(text => text.content).join(' ');
  assert.match(unavailable, /WhatsApp self-chat is unavailable/);
  assert.match(unavailable, /Connect a mailbox in Settings > Email/);
});

test('Markets glasses picker opens the Capital IQ mock watchlist and all company pages', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'markets-capital-iq-ui-'));
  const bridge = createMarkets({ dir, config: { bloomberg: { enabled: false }, capitalIqMock: { enabled: true } } });
  t.after(async () => {
    await bridge.flushCache();
    await rm(dir, { recursive: true, force: true });
  });
  const requests = new Map();
  const read = (path, provider, symbol) => {
    const request = bridge.routes[`GET /api/markets/${path}`](new URLSearchParams({
      ...(provider && { provider }), ...(symbol && { symbol }),
    }));
    requests.set(path, request);
    return request;
  };
  const markets = {
    settings: () => read('settings'),
    quotes: provider => read('quotes', provider),
    detail: (symbol, provider) => read('detail', provider, symbol),
    intraday: async (symbol, provider) =>
      marketModules['./markets-intraday'].parseIntradayAnswer(await read('intraday', provider, symbol)),
    company: async (symbol, provider) =>
      marketModules['./markets-company'].parseCompanyAnswer(await read('company', provider, symbol)),
  };
  await markets.settings();
  const h = await moduleHarness({ paired: true, markets, capabilities: { modules: ['coding', 'markets'], markets: await bridge.capabilities() },
    storage: { code: 'eho1.fixture.code', lang: 'en', module: 'markets', 'list-text': 'native' } });
  await h.menu(1150);
  const picker = container(h, 'body').content;
  assert.match(picker, /\[ \] Capital IQ Mock/);
  await h.pickRow(picker.split('\n').findIndex(line => line.includes('Capital IQ Mock')));
  await h.flush();
  assert.equal(h.storage.get('markets-source'), 'capital-iq-mock');
  assert.match(container(h, 'menu-count').content, /Capital IQ Mock/);
  assert.match(container(h, 'body').content, /MOCKNW.*Northwind Robotics/);
  assert.match(container(h, 'menu-right').content, /49\.24 \+2\.37%/);
  await h.pickRow(1);
  assert.ok(requests.has('company') && requests.has('intraday'));
  await Promise.all([requests.get('company'), requests.get('intraday')]);
  await h.flush();
  assert.match(h.elements.get('diag').textContent, /MOCKNW company/);
  assert.equal(h.pages.at(-1).imageObject.length, 4);
  const chart = createHash('sha256').update(JSON.stringify(shownTiles(h))).digest('hex');
  for (let page = 2; page <= 10; page++) {
    await h.scroll('down');
    assert.match(h.elements.get('diag').textContent, new RegExp(`Markets page ${page}: rendered`));
    assert.notEqual(createHash('sha256').update(JSON.stringify(shownTiles(h))).digest('hex'), chart);
  }
  assert.ok(!requests.has('detail'));
});

test('Markets glasses shows saved watchlist, company and index views at once without spinner, refreshes in background, keeps saved on failure and honours Refresh', async () => {
  const markets = demoMarketsSource(), demo = marketModules['./markets-demo'];
  const baseQuotes = markets.quotes, baseCompany = markets.company, baseDetail = markets.detail;
  const baseIntraday = async sym => demo.demoIntraday(sym, Date.parse('2026-12-10T18:00:00Z'));
  const seenOpts = [];
  let defer = false;
  let pendingQuotes, pendingDetail, pendingCompany, pendingIntraday;

  markets.quotes = async (provider, opts) => {
    seenOpts.push(['quotes', opts]);
    if (!defer) return baseQuotes(provider);
    return new Promise((resolve, reject) => { pendingQuotes = { resolve, reject }; });
  };
  markets.detail = async (symbol, provider, opts) => {
    seenOpts.push(['detail', symbol, opts]);
    if (!defer) return baseDetail(symbol, provider);
    return new Promise((resolve, reject) => { pendingDetail = { resolve, reject }; });
  };
  markets.company = async (symbol, provider, opts) => {
    seenOpts.push(['company', symbol, opts]);
    if (!defer) return baseCompany(symbol, provider);
    return new Promise((resolve, reject) => { pendingCompany = { resolve, reject }; });
  };
  markets.intraday = async (symbol, provider, opts) => {
    seenOpts.push(['intraday', symbol, opts]);
    if (!defer) return baseIntraday(symbol);
    return new Promise((resolve, reject) => { pendingIntraday = { resolve, reject }; });
  };

  const h = await moduleHarness({
    markets,
    capabilities: { modules: ['coding', 'markets'], markets: { providers: [demo.DEMO_MARKETS_PROVIDER] } },
    storage: { lang: 'en', module: 'markets', 'list-text': 'native' },
  });
  const diagText = () => h.elements.get('diag').textContent;
  const frameHash = () => createHash('sha256').update(JSON.stringify(shownTiles(h))).digest('hex');

  // Cold visits populate MarketsCache for watchlist, index detail+intraday, and company+intraday.
  assert.match(diagText(), /Markets watchlist: saved - \/ fresh \d+ms/);
  await h.pickRow(1); // DEMO500 Index
  assert.match(diagText(), /Markets DEMO500 Index intraday: saved - \/ fresh \d+ms/);
  const savedIndexFrame = frameHash();
  await h.back();
  await h.pickRow(4); // FBKM US Equity
  assert.match(diagText(), /Markets FBKM US company: saved - \/ fresh \d+ms/);
  const savedCoFrame = frameHash();
  await h.back();

  // Enable deferred fetches to prove saved-first render happens BEFORE network resolves.
  defer = true;

  // Re-enter Markets via module switch (background refresh): renders saved rows immediately with NO spinner!
  await h.phone().setModule('coding');
  const openMarkets = h.phone().setModule('markets');
  await h.flush();
  assert.match(container(h, 'body').content, /DEMO500 Index/, 'saved watchlist rendered immediately');
  assert.equal(h.timers.size, 0, 'no busy-dot spinner timer on background refresh when saved watchlist exists');
  pendingQuotes.reject(new Error('terminal-offline'));
  await openMarkets;
  await h.flush();
  assert.match(container(h, 'menu-count').content, /\(old\)/, 'failed background refresh keeps saved watchlist with (old)');
  assert.match(diagText(), /Markets watchlist: saved \d+ms \/ fresh \d+ms/);

  // Watchlist explicit Refresh (long-press menu 1001): passes { refresh: true }.
  const listRefresh = h.menu(1001);
  await h.flush();
  assert.equal(seenOpts.at(-1)[0], 'quotes');
  assert.equal(seenOpts.at(-1)[1]?.refresh, true, 'long-press Refresh passes { refresh: true }');
  pendingQuotes.resolve(await baseQuotes());
  await listRefresh;
  await h.flush();

  // Reopen index (DEMO500 Index): renders saved tiles immediately BEFORE deferred detail/intraday resolve!
  const openIdx = h.pickRow(1);
  await h.flush();
  assert.equal(h.pages.at(-1).imageObject.length, 4, 'saved index chart drawn immediately before network resolves');
  assert.equal(frameHash(), savedIndexFrame, 'rendered exact saved index frame');
  const freshIdxDetail = await baseDetail('DEMO500 Index');
  pendingDetail.resolve({ ...freshIdxDetail, quote: { ...freshIdxDetail.quote, last: 5200 } });
  pendingIntraday.resolve(await baseIntraday('DEMO500 Index'));
  await openIdx;
  await h.flush();
  assert.match(diagText(), /Markets DEMO500 Index intraday: saved \d+ms \/ fresh \d+ms/);
  // Long-press Refresh on detail passes { refresh: true }.
  const idxRefresh = h.menu(1001);
  await h.flush();
  assert.equal(seenOpts.filter(o => o[0] === 'detail').at(-1)[2]?.refresh, true);
  assert.equal(seenOpts.filter(o => o[0] === 'intraday').at(-1)[2]?.refresh, true);
  pendingDetail.resolve(freshIdxDetail);
  pendingIntraday.resolve(await baseIntraday('DEMO500 Index'));
  await idxRefresh;
  await h.back();

  // Reopen company (FBKM US Equity): renders saved company tiles immediately BEFORE deferred company/intraday resolve!
  const openCo = h.pickRow(4);
  await h.flush();
  assert.equal(h.pages.at(-1).imageObject.length, 4, 'saved company drawn immediately before network resolves');
  assert.equal(frameHash(), savedCoFrame, 'rendered exact saved company frame (not loading notice)');
  // Background refresh fails -> keeps saved company tiles with old marker!
  pendingCompany.reject(new Error('timeout'));
  pendingIntraday.reject(new Error('timeout'));
  await openCo;
  await h.flush();
  assert.match(diagText(), /Markets FBKM US company: saved \d+ms \/ fresh \d+ms/);
  // Long-press Refresh on company passes { refresh: true }.
  const coRefresh = h.menu(1001);
  await h.flush();
  assert.equal(seenOpts.filter(o => o[0] === 'company').at(-1)[2]?.refresh, true);
  assert.equal(seenOpts.filter(o => o[0] === 'intraday').at(-1)[2]?.refresh, true);
  pendingCompany.resolve(await baseCompany('FBKM US Equity'));
  pendingIntraday.resolve(await baseIntraday('FBKM US Equity'));
  await coRefresh;
});

// Startup order (2026-12-04): capabilities overlaps health; threads only when Coding is the start module;
// the diag line carries h/t/c/d step times.
async function waitDiag(h, pattern, { timeout = 1000 } = {}) {
  const started = Date.now();
  for (;;) {
    const text = h.elements.get('diag')?.textContent ?? '';
    if (pattern.test(text)) return text;
    if (Date.now() - started > timeout) throw new Error(`diag did not match ${pattern}: ${text || '(empty)'}`);
    await new Promise(resolve => setTimeout(resolve, 20));
  }
}

test('startup requests capabilities without waiting for threads; skips threads for Email', async () => {
  const apiTrace = [];
  const h = await moduleHarness({
    paired: true,
    apiTrace,
    capabilitiesDelay: 40,
    capabilities: { modules: ['coding', 'email'] },
    storage: { code: 'eho1.fixture.code', lang: 'en', module: 'email' },
  });
  const diag = await waitDiag(h, /\nh\d+ t0 c\d+ d\d+/);
  assert.ok(apiTrace.includes('capabilities:start'));
  assert.ok(apiTrace.includes('health'));
  assert.equal(apiTrace.includes('threads'), false, 'Email start must not fetch Coding threads');
  assert.ok(apiTrace.indexOf('capabilities:start') < apiTrace.indexOf('health'),
    'capabilities must start before health (overlap)');
  assert.match(diag, /\nh\d+ t0 c\d+ d\d+/);
  assert.equal(h.phoneCalls.filter(([kind]) => kind === 'connection').at(-1)?.[1], 'connected');
  assert.deepEqual(h.bridgeUpdates, [true], 'a connected bridge with no version shows the phone notice');
});

test('startup fetches threads when Coding is the start module and reports step times', async () => {
  const apiTrace = [];
  const h = await moduleHarness({
    paired: true,
    apiTrace,
    capabilitiesDelay: 40,
    capabilities: { modules: ['coding', 'email'] },
    storage: { code: 'eho1.fixture.code', lang: 'en', module: 'coding' },
  });
  const diag = await waitDiag(h, /\nThreads: 15\nh\d+ t\d+ c\d+ d\d+/);
  assert.ok(apiTrace.includes('threads'));
  assert.ok(apiTrace.indexOf('capabilities:start') < apiTrace.indexOf('threads'));
  assert.match(diag, /\nThreads: 15\nh\d+ t\d+ c\d+ d\d+/);
});

test('pasting an address-carrying code shows a read-only hint and keeps the manual override', async () => {
  const origin = 'https://pc.fixture.test:8444';
  const pairing = { parseCode: code => code === 'eho3.address.token' ? { topic: '', token: 'token', origin } : null };
  const h = await moduleHarness({ pairing, storage: { 'bridge-origin': 'https://override.fixture.test' } });
  const input = h.elements.get('code');
  const hint = h.elements.get('pair-code-origin');
  assert.equal(hint.hidden, true);
  input.value = 'eho3.address.token';
  input.listeners.input();
  assert.equal(hint.hidden, false);
  assert.match(hint.textContent, /https:\/\/pc\.fixture\.test:8444/);
  assert.equal(h.elements.get('bridge-origin').value, 'https://override.fixture.test');
  input.value = '';
  input.listeners.input();
  assert.equal(hint.hidden, true);
});
// Demo mode is a switch that keeps the pairing (Eugene, 2026-12-01, beta 1.0.146: 'Try the demo' cleared
// his pairing code and bridge address). Two synthetic codes; the stub bridge answers health and threads.
const demoPairing = () => {
  const calls = { health: 0 };
  return {
    calls,
    pairing: { parseCode: code => /^eho1\.(old|new)\.code$/.test(code) ? { topic: 'fixture', token: code } : null, resolveBase: async () => 'https://bridge.fixture.test' },
  };
};
const flipDemo = async (h, on) => {
  const toggle = h.elements.get('demo-mode');
  toggle.checked = on;
  await toggle.listeners.change();
  for (let i = 0; i < 5; i++) await h.flush();
};
const lastConnection = h => h.phoneCalls.filter(([kind]) => kind === 'connection').at(-1)?.[1];

const mailboxPrefs = (off, known) => JSON.stringify({ off, known });

test('Demo mailbox and label changes stay isolated, and exiting opens the original real Email filter', async () => {
  let demo = false;
  const { pairing } = demoPairing();
  const { fixture, requests } = mailFixture();
  const labels = fixture.labels;
  fixture.accounts = async () => ['work', demo ? 'home' : 'archive'].map(id => ({ id, short: id, ok: true }));
  fixture.labels = async id => {
    if (id === 'home' && !demo) throw new Error('400');
    return labels();
  };
  const list = fixture.threads;
  fixture.threads = (filter, page, size) => {
    if (!demo && filter.some(key => key.startsWith('home:'))) throw new Error('400');
    return list(filter, page, size);
  };
  const real = {
    module: 'email',
    'mail-labels': '["work:Label_1","archive:INBOX"]',
    'mail-accounts': mailboxPrefs(['archive'], ['work', 'archive']),
    'chat-networks': '["Signal"]',
    'view-provider': 'codex',
    'view-workspaces': '["fixture-workspace"]',
    'phone-ai-open': 'local',
  };
  const h = await moduleHarness({ pairing, setDemo: on => { demo = on; }, mail: fixture,
    capabilities: { modules: ['coding', 'email'] }, workspaces: [{ id: 'fixture-workspace' }],
    storage: { code: 'eho1.old.code', lang: 'en', ...real } });
  assert.deepEqual(requests.at(-1).filter, ['work:Label_1']);
  await flipDemo(h, true);
  await h.phone().setModule('email');
  await h.phone().selectMailAccount('home');
  await h.phone().toggleMailLabel('home:Label_1');
  await h.phone().setWorkspaces(['orca'], new Set(['demo-workspace']));
  await h.phone().setPhonePref('phone-ai-open', 'demo-provider');
  assert.deepEqual(requests.at(-1).filter, ['home:INBOX', 'home:Label_1']);
  assert.equal(h.storage.get('demo:mail-accounts'), mailboxPrefs(['work'], ['work', 'home']));
  assert.match(h.storage.get('demo:mail-labels'), /home:Label_1/);
  await flipDemo(h, false);
  assert.equal(lastConnection(h), 'connected');
  assert.deepEqual(requests.at(-1).filter, ['work:Label_1']);
  assert.match(container(h, 'body').content, /Field survey/);
  for (const [key, value] of Object.entries(real)) assert.equal(h.storage.get(key), value, key);
  assert.equal(h.phone().phonePref('phone-ai-open'), 'local');
});

test('Email recovers from 1.0.147 demo residue against a bridge that still rejects unknown accounts', async () => {
  const { fixture, requests } = mailFixture();
  fixture.accounts = async () => ['work', 'archive'].map(id => ({ id, short: id, ok: true }));
  const list = fixture.threads;
  fixture.threads = (filter, page, size) => {
    if (filter.some(key => key.startsWith('home:'))) throw new Error('400');
    return list(filter, page, size);
  };
  const h = await moduleHarness({ paired: true, mail: fixture, capabilities: { modules: ['coding', 'email'] },
    storage: { code: 'eho1.fixture.code', lang: 'en', module: 'email',
      'mail-labels': '["work:Label_demo","home:INBOX"]', 'mail-accounts': mailboxPrefs(['work'], ['work', 'home']) } });
  assert.deepEqual(requests.at(-1).filter, ['work:INBOX']);
  assert.match(container(h, 'body').content, /Field survey/);
  assert.equal(h.storage.get('mail-accounts'), mailboxPrefs(['archive'], ['work', 'archive']));
  assert.deepEqual(JSON.parse(h.storage.get('mail-labels')).sort(), ['archive:INBOX', 'work:INBOX']);
  const notice = 'Filter reset: a mailbox in it no longer exists';
  assert.equal(h.elements.get('mail-filter-reset').textContent, notice);
  const timeout = [...h.timeouts.values()].find(timer => timer.delay === 8000);
  assert(timeout);
  timeout.fn();
  await h.menu(1001);
  assert.equal(h.elements.get('mail-filter-reset').hidden, true);
});

test('A late ignored label response restores the active Inbox and revised preferences', async () => {
  const { fixture, requests } = mailFixture();
  const list = fixture.threads;
  fixture.threads = async (filter, page, size) => {
    if (filter.includes('work:Label_1')) {
      fixture.labels = async () => [{ id: 'INBOX', name: 'Inbox', unread: 0 }];
      return { size, items: [], hasMore: false, unread: 0, ignored: ['work:Label_1'] };
    }
    return list(filter, page, size);
  };
  const h = await moduleHarness({ mail: fixture, capabilities: { modules: ['coding', 'email'] },
    storage: { module: 'email', 'mail-labels': '["work:Label_1"]' } });
  assert.deepEqual(requests.at(-1).filter, ['work:INBOX']);
  assert.equal(h.storage.get('mail-labels'), '["work:INBOX"]');
  assert.equal(h.elements.get('mail-filter-reset').textContent, 'Filter reset: a label in it no longer exists');
});

test('Saved messaging networks, agents and workspaces prune retired IDs without hiding remaining rows', async () => {
  const { chat, lists } = chatFixture();
  const h = await moduleHarness({ chat, capabilities: { modules: ['coding', 'chat'] }, storage: {
    module: 'chat', 'chat-networks': '["Retired network"]',
    'view-provider': 'retired-agent', 'view-workspaces': '["retired-workspace"]',
  } });
  assert.deepEqual(lists.at(-1).picks, []);
  assert.equal(h.storage.get('chat-networks'), 'null');
  assert.match(container(h, 'body').content, /Sample group 1/);
  await h.phone().setModule('coding');
  assert.match(container(h, 'body').content, /Session 0/);
  assert.equal(h.storage.get('view-provider'), 'all');
  assert.equal(h.storage.get('view-workspaces'), 'all');
});

test('Demo mode on keeps the pairing; off restores code and address byte for byte and reconnects', async () => {
  const { pairing } = demoPairing();
  const origin = 'https://pc.fixture.test:8444';
  const h = await moduleHarness({ pairing, storage: { code: 'eho1.old.code', 'bridge-origin': origin } });
  let health = 0;
  const healthCheck = h.api.health;
  h.api.health = async () => { health++; return healthCheck(); };
  assert.equal(lastConnection(h), 'connected');
  assert.equal(h.elements.get('demo-mode').checked, false);
  assert.equal(h.elements.get('demo-note').hidden, true);

  await flipDemo(h, true);
  assert.equal(h.storage.get('code'), 'demo');
  assert.equal(h.storage.get('bridge-origin'), origin);
  assert.deepEqual(JSON.parse(h.storage.get('demo-saved-pairing')), { v: 1, code: 'eho1.old.code', origin });
  assert.equal(lastConnection(h), 'demo');
  assert.equal(h.elements.get('demo-mode').checked, true);
  // The form shows the kept pairing, never the word 'demo'; the note says it comes back.
  assert.equal(h.elements.get('code').value, 'eho1.old.code');
  assert.equal(h.elements.get('bridge-origin').value, origin);
  assert.equal(h.elements.get('demo-note').hidden, false);
  assert.match(h.elements.get('demo-note').textContent, /restore your pairing/);
  assert.equal(health, 0, 'no bridge call in demo mode');

  await flipDemo(h, false);
  assert.equal(h.storage.get('code'), 'eho1.old.code');
  assert.equal(h.storage.get('bridge-origin'), origin);
  assert.equal(h.storage.get('demo-saved-pairing'), '');
  assert.equal(health, 1, 'reconnect attempted with the restored pairing');
  assert.equal(lastConnection(h), 'connected');
  assert.equal(h.elements.get('demo-mode').checked, false);
  assert.equal(h.elements.get('demo-mode').disabled, false);
  assert.equal(h.elements.get('demo-note').hidden, true);
});

test('Save and reconnect while demo is on leaves the demo; a typed code replaces the kept one only by that press', async () => {
  const { pairing } = demoPairing();
  const h = await moduleHarness({ pairing, storage: { code: 'eho1.old.code', 'bridge-origin': '' } });
  await flipDemo(h, true);
  const slot = h.storage.get('demo-saved-pairing');
  // Typing alone changes nothing stored.
  h.elements.get('code').value = 'eho1.new.code';
  h.elements.get('code').listeners.input();
  assert.equal(h.storage.get('demo-saved-pairing'), slot);
  assert.equal(h.storage.get('code'), 'demo');
  // A bad code is refused with demo mode and the kept pairing unchanged.
  h.elements.get('code').value = 'not-a-code';
  await h.elements.get('conn').listeners.submit({ preventDefault() {} });
  await h.flush();
  assert.equal(h.storage.get('code'), 'demo');
  assert.equal(h.storage.get('demo-saved-pairing'), slot);
  // Save with the new code: demo ends, the new code is stored, the slot is gone.
  h.elements.get('code').value = 'eho1.new.code';
  await h.elements.get('conn').listeners.submit({ preventDefault() {} });
  for (let i = 0; i < 5; i++) await h.flush();
  assert.equal(h.storage.get('code'), 'eho1.new.code');
  assert.equal(h.storage.get('demo-saved-pairing'), '');
  assert.equal(lastConnection(h), 'connected');
  // 'demo' typed as the code works like the switch: the current pairing is kept.
  h.elements.get('code').value = 'demo';
  await h.elements.get('conn').listeners.submit({ preventDefault() {} });
  for (let i = 0; i < 5; i++) await h.flush();
  assert.equal(h.storage.get('code'), 'demo');
  assert.equal(JSON.parse(h.storage.get('demo-saved-pairing')).code, 'eho1.new.code');
  // Save with the kept code shown in the form, untouched: the same pairing comes back.
  assert.equal(h.elements.get('code').value, 'eho1.new.code');
  await h.elements.get('conn').listeners.submit({ preventDefault() {} });
  for (let i = 0; i < 5; i++) await h.flush();
  assert.equal(h.storage.get('code'), 'eho1.new.code');
  assert.equal(lastConnection(h), 'connected');
});

test('demo from an older version (no saved slot): Off shows the unpaired form; no pairing before: the same', async () => {
  const h = await moduleHarness({ storage: { code: 'demo', 'bridge-origin': 'https://kept.fixture.test' } });
  assert.equal(lastConnection(h), 'demo');
  assert.equal(h.elements.get('demo-mode').checked, true);
  assert.equal(h.elements.get('code').value, '');
  assert.match(h.elements.get('demo-note').textContent, /Turn off Demo mode to pair this phone/);
  await flipDemo(h, false);
  assert.equal(h.storage.get('code'), '');
  assert.equal(h.storage.get('bridge-origin'), 'https://kept.fixture.test', 'an older demo never cleared the address');
  assert.equal(lastConnection(h), 'unpaired');
  assert.equal(h.elements.get('demo-mode').checked, false);
  // Unpaired, on, off: back to unpaired, nothing invented.
  await flipDemo(h, true);
  assert.deepEqual(JSON.parse(h.storage.get('demo-saved-pairing')), { v: 1, code: '', origin: 'https://kept.fixture.test' });
  await flipDemo(h, false);
  assert.equal(h.storage.get('code'), '');
  assert.equal(lastConnection(h), 'unpaired');
});

// What the glasses show in a container: the latest page's text, or a newer in-place update of it
// (Email fills its rows in place after the loading screen).
const pageMarks = new WeakMap();
const container = (h, name) => {
  const page = h.pages.at(-1);
  const base = page.textObject.find(c => c.containerName === name);
  const update = h.upgrades.slice(pageMarks.get(page) ?? 0).findLast(u => u.containerName === name);
  return base && update && update.content !== undefined ? { ...base, content: update.content } : base;
};
// The Jarvis text on the glasses (phase 3, docs/jarvis-navigation.md): the native popup's lines joined by ' / ' while
// it is written, else the small standby slot.
const jarvisShown = h => {
  const pop = container(h, 'jarvis-pop');
  return pop?.content?.trim() ? pop.content.split('\n').join(' / ') : container(h, 'jarvis-caption')?.content ?? '';
};
const mailFixture = () => {
  const date = new Date(2026, 10, 25, 14, 5).getTime();
  const item = { account: 'work', id: 'news-1', from: 'Test Desk', subject: 'Field survey', date, unread: true, count: 2 };
  const messages = [
    { id: 'old', from: 'First Desk', date: date - 60_000, text: 'Earlier notes.' },
    { id: 'new', from: 'Second Desk', date, text: Array.from({ length: 15 }, (_, i) => `Survey line ${i + 1}.`).join('\n') },
  ];
  const requests = [];
  const fixture = {
    accounts: async () => [{ id: 'work', short: 'W', ok: true }],
    labels: async () => [{ id: 'INBOX', name: 'Inbox', unread: Number(item.unread) }, { id: 'Label_1', name: 'Bulletins', unread: Number(item.unread) }],
    threads: async (filter, page, size = 8) => {
      requests.push({ filter: [...filter], page, size });
      return { size, items: Array.from({ length: size }, (_, i) => ({ ...item, id: `page${page}-${i}`, subject: page ? `Page ${page} survey` : item.subject })), hasMore: page === 0, unread: Number(item.unread) };
    },
    thread: async () => ({ subject: item.subject, messages }),
    read: async () => { item.unread = false; return { ok: true }; },
    modify: async (account, threadId, action) => { actions.push({ account, threadId, action }); return { ok: true }; },
    compose: async (account, id, mode) => ({ to: '"Test Desk" <desk@example.test>', cc: mode === 'replyAll' ? 'team@example.test' : '', subject: mode === 'forward' ? `Fwd: ${item.subject}` : `Re: ${item.subject}` }),
    send: async draft => { sent.push(draft); return { ok: true, id: 'fixture-sent' }; },
  };
  const actions = [], sent = [];
  return { fixture, messages, requests, actions, sent };
};

function chatFixture() {
  const date = new Date(2026, 10, 25, 14, 5).getTime();
  const networks = ['Signal', 'Telegram', 'WhatsApp'];
  const rows = Array.from({ length: 10 }, (_, i) => ({
    id: `fixture-${i}`, title: `Sample group ${i + 1}`, date: date - i * 60_000, unread: i % 2 === 0,
    network: networks[i % networks.length], readOnly: i === 9,
  }));
  const messages = [
    { own: false, from: 'Fixture sender', date, text: 'Synthetic latest message.\n' + Array.from({ length: 12 }, (_, i) => `Sample line ${i + 1}.`).join('\n') },
    { own: true, from: '', date: date - 60_000, text: 'Synthetic earlier message.' },
  ];
  const sends = [], lists = [], reads = [], marked = [];
  const chat = {
    networks: async () => networks,
    // sort (2026-12-02): recorded only when not 'recent', as the app sends ?sort= only then; 'unread' sorts
    // as the bridge does (unread first, each part newest first).
    list: async (picks, page, _size, sort) => {
      lists.push({ picks: [...picks], page, ...(sort && sort !== 'recent' && { sort }) });
      const matches = rows.filter(row => !picks.length || picks.includes(row.network));
      if (sort === 'unread') matches.sort((a, b) => Number(b.unread) - Number(a.unread) || b.date - a.date);
      return { items: matches.slice(page * 8, page * 8 + 8), hasMore: matches.length > (page + 1) * 8,
        unread: matches.filter(row => row.unread).length };
    },
    messages: async id => { reads.push(id); return { messages: [...messages] }; },
    send: async (id, text) => { sends.push({ id, text }); return { ok: true }; },
    read: async id => { marked.push(id); const row = rows.find(row => row.id === id); if (row) row.unread = false; return { ok: true }; },
  };
  return { chat, sends, lists, reads, marked, messages, networks, rows };
}

// The owner's own chat (Eugene, 2026-12-02: WhatsApp shows '<his name> (you)', the glasses showed his number): the
// bridge's selfName becomes '<name> (You)' in the interface language on the glasses' list and the phone's chat
// picker (Send to a chat), and other chats keep their titles. Invented name and number.
test("Messaging shows the owner's own chat as '<name> (You)' on the glasses and in the phone's chat picker, in the menu language", async () => {
  for (const [lang, title] of [['en', 'Sam Example (You)'], ['de', 'Sam Example (Du)'], ['ja', 'Sam Example (自分)']]) {
    const fixture = chatFixture();
    Object.assign(fixture.rows[0], { title: '+1 555 0100', selfName: 'Sam Example' });
    fixture.rows[1].title = '+1 555 0199';
    const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat', lang }, chat: fixture.chat });
    const rows = container(h, 'body').content.split('\n').map(row => row.trim());
    assert.equal(rows[1].startsWith(title), true, `${lang}: '${rows[1]}'`);
    assert.equal(rows[2].startsWith('+1 555 0199'), true, `${lang}: a contact saved as a number keeps it`);
    assert.ok(!rows.some(row => row.includes('+1 555 0100')), `${lang}: the number is not shown`);
    const picker = await h.phone().recentChats(0);
    assert.deepEqual(picker.items.slice(0, 2).map(item => item.title), [title, '+1 555 0199'], lang);
    assert.equal(picker.items[0].id, 'fixture-0', 'the chat itself is unchanged');
  }
});

test('Row zero\'s module strip steps Coding, Email, Messaging, then Coding in bridge capability order', async () => {
  const { chat } = chatFixture();
  const h = await moduleHarness({ capabilities: { modules: ['chat', 'email', 'coding'] }, mail: mailFixture().fixture, chat });
  assert.deepEqual([...h.phone().modules().offered], ['coding', 'email', 'chat']);
  // Row 0's button carries the module's unread count (2026-11-30): the fixture mail is unread, five
  // of the ten chats are; no Coding session is unread.
  for (const [name, button] of [['Email', '[Email {1}]'], ['Chat', '[Messaging {5}]'], ['Coding', '[Coding]']]) {
    await stripTo(h, 1);
    assert.ok(container(h, 'head').content.startsWith(button), container(h, 'head').content);
    assert.equal(h.storage.get('module'), name.toLowerCase());
  }
});

// The phone's 'On your glasses' strip (2026-12-01): row 0's range ('1-8 of many') was missing, because
// its text is padded with spaces measured for the glasses' font. The strip now draws row 0 from its
// words: the button at the left, the version centred, the range ending 6 px inside the right edge.
test('the phone strip draws row 0 as the glasses do: button, centred version and the range', async () => {
  const { chat } = chatFixture();
  for (const module of ['coding', 'chat']) {
    const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module }, chat });
    const state = mirrorExports.emptyMirror();
    mirrorExports.applyPage(state, { textObject: h.pages.at(-1).textObject.map(c => container(h, c.containerName)) });
    const draws = [];
    const ctx = { clearRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, strokeRect() {}, putImageData() {},
      createImageData: (w, height) => ({ data: new Uint8ClampedArray(w * height * 4) }),
      measureText: s => ({ width: [...s].length * 9 }), fillText: (text, x, y) => draws.push({ text, x, y }),
      font: '', fillStyle: '', strokeStyle: '', lineWidth: 1, textBaseline: 'alphabetic' };
    mirrorExports.drawMirror(ctx, state, 'monospace');
    const row = draws.filter(d => d.y === 5 && d.x > 0); // x 0: the cursor's gutter
    const range = container(h, 'menu-count').content.trim();
    assert.ok(range, `${module}: the glasses show a range`);
    assert.deepEqual(row.map(d => d.text.replace(/\d+\.\d+\.\d+/, 'x')), [module === 'chat' ? '[Messaging {5}]' : '[Coding]', 'HUD Desk x', range], module);
    const [button, version, label] = row;
    assert.equal(button.x, 28);
    assert.equal(version.x + version.text.length * 9 / 2, 288, `${module}: version centred`);
    assert.equal(label.x + label.text.length * 9, 570, `${module}: range right-aligned`);
    assert.ok(button.x + button.text.length * 9 < version.x && version.x + version.text.length * 9 < label.x, `${module}: no overlap`);
    // Nothing of row 0 is drawn a second time as wrapped text.
    assert.equal(draws.filter(d => d.text.includes(range)).length, 1);
  }
});

test('Chat list uses eight rows, unread markers and a saved filter shared with the phone', async () => {
  const { chat, lists, networks } = chatFixture();
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat' }, chat });
  // Row 0: the unread count on the button, the page's range on the right (this fixture bridge sends
  // no total, as a bridge before 2026-11-30: 'of many').
  assert.match(container(h, 'head').content, /^\[Messaging \{5\}\]\s+HUD Desk/);
  assert.equal(container(h, 'menu-count').content.trim(), '1-8 of many');
  assert.match(container(h, 'body').content, /Sample group 8/);
  assert.doesNotMatch(container(h, 'body').content, /Sample group 9/);
  assert.match(container(h, 'menu-cursor').content.split('\n')[2], /\//);
  assert.match(container(h, 'menu-cursor').content.split('\n')[3], /^.-$/);
  for (let i = 0; i < 10; i++) await h.scroll('down');
  assert.match(container(h, 'body').content, /Sample group 9/);
  assert.equal(lists.at(-1).page, 1);
  assert.equal(container(h, 'menu-count').content.trim(), '9-10 of many');
  await h.pickRow(1);
  assert.match(container(h, 'body').content, /\[x\] Signal/);
  await h.pickRow(2);
  assert.equal(h.phone().chatNetworkSelected('Signal'), false);
  assert.equal(h.storage.get('chat-networks'), '["Telegram","WhatsApp"]');
  await h.phone().toggleChatNetwork('Telegram', networks);
  assert.match(container(h, 'body').content, /\[ \] Telegram/);
  await h.pickRow(0);
  assert.match(container(h, 'menu-right').content, /\[WhatsApp\]/);
  assert.deepEqual(lists.at(-1), { page: 0, picks: ['WhatsApp'] });
  const restored = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] },
    storage: Object.fromEntries(h.storage), chat });
  assert.equal(restored.phone().chatNetworkSelected('Signal'), false);
  assert.match(container(restored, 'menu-right').content, /\[WhatsApp\]/);
});

// Eugene, 2026-11-30: "when all networks is on, clicking on all networks should turn everything off."
test('Chat filter: All networks toggles all -> none -> all, and some -> all; a saved [] loads as none', () => {
  const { Chat } = chatModule({});
  const networks = ['Signal', 'Telegram', 'WhatsApp'];
  const on = chat => networks.filter(name => chat.isSelected(name));
  // Nothing saved: all networks. A click on All networks turns every network off and saves '[]'.
  const chat = new Chat('');
  assert.equal(chat.isAll(), true);
  assert.equal(chat.toggle(null, networks), '[]');
  assert.equal(chat.isAll(), false);
  assert.deepEqual(on(chat), []);
  // From none, All networks turns every network on again.
  assert.equal(chat.toggle(null, networks), 'null');
  assert.equal(chat.isAll(), true);
  assert.deepEqual(on(chat), networks);
  // From some, All networks turns every network on.
  const some = new Chat('["Signal"]');
  assert.equal(some.isAll(), false);
  assert.equal(some.toggle(null, networks), 'null');
  assert.equal(some.isAll(), true);
  // From none, one network click selects just that network; picking the rest collapses to all.
  const none = new Chat(new Chat('').toggle(null, networks));
  assert.equal(none.isAll(), false);
  assert.deepEqual(on(none), []);
  assert.equal(none.toggle('Telegram', networks), '["Telegram"]');
  assert.deepEqual(on(none), ['Telegram']);
  assert.equal(none.toggle('Signal', networks), '["Telegram","Signal"]');
  assert.equal(none.toggle('WhatsApp', networks), 'null');
  assert.equal(none.isAll(), true);
  // The '[]' written by the first click round-trips through the constructor as none.
  const saved = new Chat('[]');
  assert.equal(saved.isAll(), false);
  assert.deepEqual(on(saved), []);
  assert.equal(saved.toggle(null, networks), 'null');
});

test('Chat filter on the glasses: All networks while on clears every box, Done shows the empty list', async () => {
  const { chat, lists, networks } = chatFixture();
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat' }, chat });
  await h.pickRow(1); // the Filter row opens Filter by Network
  assert.match(container(h, 'body').content, /\[x\] All networks/);
  await h.pickRow(1); // '[x] All networks'
  const rows = container(h, 'body').content.split('\n');
  assert.match(rows[1], /^> \[ \] All networks$/, 'the cursor stays on the All row');
  for (const name of networks) assert.ok(rows.some(row => row.endsWith(`[ ] ${name}`)), name);
  assert.doesNotMatch(rows.join('\n'), /\[x\]/);
  assert.equal(h.storage.get('chat-networks'), '[]');
  assert.equal(h.phone().chatNetworkSelected('Signal'), false);
  // Done: the Chat list with no network has the Filter row only, [None] on its right, no unread count
  // and no range, and asks the bridge for nothing (Chat.list answers an empty selection itself).
  const listed = lists.length;
  await h.pickRow(0);
  assert.match(container(h, 'menu-right').content, /\[None\]/);
  assert.match(container(h, 'head').content, /^\[Messaging\]\s+HUD Desk/);
  assert.equal(container(h, 'menu-count').content.trim(), '');
  assert.doesNotMatch(container(h, 'body').content, /Sample group|unavailable/i);
  assert.equal(lists.length, listed);
  // Reopened with the saved '[]': still none; All networks from none turns every network on.
  const restored = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: Object.fromEntries(h.storage), chat });
  assert.match(container(restored, 'menu-right').content, /\[None\]/);
  await restored.pickRow(1);
  assert.match(container(restored, 'body').content, /\[ \] All networks/);
  await restored.pickRow(1);
  assert.match(container(restored, 'body').content.split('\n')[1], /^> \[x\] All networks$/);
  assert.equal(restored.storage.get('chat-networks'), 'null');
});

test('Chat reader opens at the newest message start and refreshes past the last page without a write', async () => {
  const { chat, messages, reads, sends, marked } = chatFixture();
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat' }, chat });
  await h.pickRow(2);
  assert.match(container(h, 'body').content, /^> Fixture sender: Synthetic latest message/);
  // Opening an unread chat marks it read once (Eugene, 2026-11-27).
  assert.deepEqual(marked, ['fixture-0']);
  await h.scroll('up');
  assert.match(h.upgrades.findLast(item => item.containerName === 'body').content, /^\/ Synthetic earlier message/);
  assert.equal(reads.length, 1);
  messages.push({ text: 'Synthetic refresh result.', date: messages[0].date + 1000, own: true, from: '' });
  for (let i = 0; i < 3; i++) await h.scroll('down');
  assert.equal(reads.length, 2);
  // A short newest message ends a full last page (2026-11-28), under the end of the long one.
  assert.match(h.upgrades.findLast(item => item.containerName === 'body').content, /Sample line 12\.\n\/ Synthetic refresh result\.$/);
  assert.equal(sends.length, 0);
  await h.back();
  assert.match(container(h, 'head').content, /^\[Messaging \{4\}\]\s+HUD Desk/);
  assert.match(container(h, 'menu-cursor').content.split('\n')[2], /-$/);
  // A read chat is not marked again.
  await h.pickRow(2);
  assert.deepEqual(marked, ['fixture-0']);
});

test('Shared reader page metadata carries Chat user turns across message continuations', () => {
  const { chatReaderText } = chatModule({});
  const { text } = chatReaderText({ messages: [
    { own: true, from: '', date: 1, text: 'Synthetic first line.\nSecond line.' },
    { own: false, from: 'Fixture sender', date: 2, text: 'Synthetic reply.\n/ Message text.' },
  ] });
  // HTML line breaks from Beeper show as line breaks (2026-11-27: "right now i see <br>").
  const broken = chatReaderText({ messages: [{ own: false, from: 'Fixture sender', date: 1, text: 'One<br>Two<BR/>Three<br />Four' }] }).text;
  assert.equal(broken, '> Fixture sender: One\n  Two\n  Three\n  Four');
  // No blank row between messages (2026-11-27).
  assert.equal(text, '/ Synthetic first line.\n  Second line.\n> Fixture sender: Synthetic reply.\n  / Message text.');
  const [page] = textExports.readerPages(text, str => str.length, 60);
  assert.deepEqual([...page.userTurns], [1, 1, 0, 0]);
});

test('Chat click transcribes voice on the visible page, shows failures and retries in place', async () => {
  const { chat, messages, sends } = chatFixture();
  messages[1] = { ...messages[1], id: 'first', text: '', media: 'Voice', voice: { id: 'first', duration: 12 } };
  messages.unshift({ ...messages[0], id: 'latest', date: messages[0].date + 1, text: '', media: 'Audio', voice: { id: 'latest' } });
  const requests = [];
  chat.transcribe = (chatId, id) => new Promise((resolve, reject) => requests.push({ chatId, id, resolve, reject }));
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat' }, chat });
  await h.pickRow(2);
  assert.match(container(h, 'body').content, /\[Audio\]/);
  for (let i = 0; i < 5; i++) await h.scroll('up');
  assert.match(container(h, 'body').content, /\[Voice 0:12\]/);
  const pageBefore = container(h, 'hint').content;
  await h.tap();
  assert.match(container(h, 'body').content, /\[Voice 0:12 · transcribing…\]/);
  assert.deepEqual(requests.map(({ id }) => id), ['first']);
  await h.tap();
  assert.equal(requests.length, 1);
  requests[0].reject(new Error('Synthetic failure'));
  await h.flush();
  assert.match(container(h, 'body').content, /\[Voice 0:12 · not transcribed\]/);
  await h.tap();
  requests[1].resolve({ text: '雨後可以看見彩虹。\n' + 'Another synthetic line.\n'.repeat(20), language: 'chinese' });
  await h.flush();
  assert.match(container(h, 'body').content, /\[Voice 0:12\] 雨後可以看見彩虹。/);
  assert.match(pageBefore, /Pg1\//);
  assert.match(container(h, 'hint').content, /Pg1\//);
  assert.notEqual(container(h, 'hint').content, pageBefore);
  assert.equal(sends.length, 0);
});

test('Chat hides Translate and ignores clicks for transcription when the bridge PC lacks the engines', async () => {
  const { chat, messages } = chatFixture();
  messages[1] = { ...messages[1], id: 'voice', text: '', media: 'Voice', voice: { id: 'voice', duration: 7 } };
  let transcribed = 0;
  chat.transcribe = async () => { transcribed++; return { text: 'Synthetic transcript.', language: 'en' }; };
  const options = { capabilities: { modules: ['coding', 'chat'], chatFeatures: { transcribe: false, translate: false } },
    storage: { module: 'chat', 'chat-translate': 'en' }, chat };
  const h = await moduleHarness(options);
  assert.equal(h.phone().chatTranslateAvailable(), false);
  await h.pickRow(2);
  assert.equal(h.pages.at(-1).menuObject.menuItems.some(({ itemID }) => itemID === 1108), false);
  await h.scroll('up');
  await h.tap(); await h.flush();
  assert.equal(transcribed, 0);
  // With the engines present, the same click transcribes and Translate is offered.
  const ready = await moduleHarness({ ...options, capabilities: { modules: ['coding', 'chat'], chatFeatures: { transcribe: true, translate: true } } });
  await ready.pickRow(2);
  assert.ok(ready.pages.at(-1).menuObject.menuItems.some(({ itemID }) => itemID === 1108));
  await ready.scroll('up');
  await ready.tap(); await ready.flush();
  assert.equal(transcribed, 1);
});

test('Chat Translate is shared with the phone, persists, offers picker and adds translations in brackets', async () => {
  const { chat, messages } = chatFixture();
  messages[0] = { ...messages[0], id: 'text', text: '雨停了。' };
  messages[1] = { ...messages[1], id: 'voice', text: '', media: 'Voice',
    voice: { id: 'voice', duration: 12, transcript: '巴士已經到站。', language: 'yue' } };
  const requests = [];
  chat.translate = async (chatId, ids, target) => {
    requests.push({ chatId, ids: [...ids], target });
    if (target === 'ja') return { items: [{ id: 'text', text: '雨が止んだ。' }, { id: 'voice', voice: 'バスが着いた。' }] };
    return { items: [{ id: 'text', text: 'The rain stopped.' }, { id: 'voice', voice: 'The bus has arrived.' }] };
  };
  const allTargets = ['en', 'zh-Hans', 'zh-Hant', 'fr', 'de', 'it', 'ja', 'ko', 'es'];
  const options = { capabilities: { modules: ['coding', 'chat'], chatTranslateTargets: allTargets }, storage: { module: 'chat' }, chat };
  const h = await moduleHarness(options);
  await h.pickRow(2);
  assert.equal(h.phone().chatTranslate(), 'off');
  assert.equal(requests.length, 0);
  assert.ok(h.pages.at(-1).menuObject.menuItems.some(({ itemName }) => itemName === 'Translate: Off'));
  // Clicking Translate opens a picker with Off + all 9 languages, current marked with '*'.
  await h.menu(1108);
  assert.deepEqual(choiceRows(h), [
    '> * Off', '  English', '  简体中文', '  繁體中文', '  Français',
    '  Deutsch', '  Italiano', '  日本語', '  한국어', '  Español',
  ]);
  await h.scroll('down'); // English
  await h.tap();
  assert.equal(h.phone().chatTranslate(), 'en');
  assert.equal(h.storage.get('chat-translate'), 'en');
  assert.ok(h.pages.at(-1).menuObject.menuItems.some(({ itemName }) => itemName === 'Translate: English'));
  assert.deepEqual(requests, [{ chatId: 'fixture-0', ids: ['text', 'voice'], target: 'en' }]);
  assert.match(container(h, 'body').content, /雨停了。 \(The rain stopped\.\)/);
  await h.scroll('up');
  assert.match(container(h, 'body').content, /\[Voice 0:12\] 巴士已經到站。 \(The bus has arrived\.\)/);
  // Switch to Japanese via the picker (current English is marked).
  await h.menu(1108);
  assert.equal(choiceRows(h)[1], '> * English');
  for (let i = 0; i < 6; i++) await h.scroll('down'); // 日本語 (row 7)
  await h.tap();
  assert.equal(h.phone().chatTranslate(), 'ja');
  assert.equal(h.storage.get('chat-translate'), 'ja');
  assert.ok(h.pages.at(-1).menuObject.menuItems.some(({ itemName }) => itemName === 'Translate: 日本語'));
  assert.deepEqual(requests.at(-1), { chatId: 'fixture-0', ids: ['text', 'voice'], target: 'ja' });
  assert.match(container(h, 'body').content, /\[Voice 0:12\] 巴士已經到站。 \(バスが着いた。\)/);
  // Persists across restart; old saved 'true' migrates to 'en'; phone sets back to 'off'.
  const restored = await moduleHarness({ ...options, storage: Object.fromEntries(h.storage) });
  await restored.pickRow(2);
  assert.equal(restored.phone().chatTranslate(), 'ja');
  assert.match(container(restored, 'body').content, /\(雨が止んだ。\)/);
  await restored.phone().setChatTranslation('off');
  assert.doesNotMatch(container(restored, 'body').content, /雨が止んだ/);
  assert.equal(restored.storage.get('chat-translate'), 'off');
  // Migration: an old saved 'true' reads as English.
  const migrated = await moduleHarness({ ...options, storage: { module: 'chat', 'chat-translate': 'true' } });
  await migrated.pickRow(2);
  assert.equal(migrated.phone().chatTranslate(), 'en');
  assert.match(container(migrated, 'body').content, /\(The rain stopped\.\)/);
});

test('Chat Translate capability gating: older bridge without chatTranslateTargets offers English only and omits target', async () => {
  const { chat, messages } = chatFixture();
  messages[0] = { ...messages[0], id: 'text', text: '雨停了。' };
  const requests = [];
  chat.translate = async (chatId, ids, target) => {
    requests.push({ chatId, ids: [...ids], target });
    return { items: [{ id: 'text', text: 'The rain stopped.' }] };
  };
  // Saved 'ja' on an older bridge: picker shows only Off and English, and does not send target:'ja'.
  const old = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat', 'chat-translate': 'ja' }, chat });
  await old.pickRow(2);
  assert.equal(old.phone().chatTranslate(), 'off');
  assert.deepEqual([...old.phone().chatTranslateTargets()], ['en']);
  assert.equal(requests.length, 0);
  await old.menu(1108);
  assert.deepEqual(choiceRows(old), ['> * Off', '  English']);
  await old.scroll('down');
  await old.tap();
  assert.equal(old.phone().chatTranslate(), 'en');
  assert.deepEqual(requests, [{ chatId: 'fixture-0', ids: ['text'], target: undefined }]);
});

test('Chat multi-action bar: fixed order Image, Transcribe, Translate, Link; choice gestures; menu transcribes all pages newest first (cap 24)', async () => {
  const { chat } = chatFixture();
  const transcribed = [];
  const openedPhotos = [];
  const translated = [];
  chat.messages = async () => ({ messages: [
    { id: 'v1', own: false, from: 'Fixture sender', date: 1, text: '', media: 'Voice', voice: { id: 'v1', duration: 6 } },
    { id: 'v2', own: false, from: 'Fixture sender', date: 2, text: '', media: 'Voice', voice: { id: 'v2', duration: 9 } },
    { id: 'p1', own: false, from: 'Fixture sender', date: 3, text: 'See https://example.org/mixed-story', media: 'Photo', image: true },
  ] });
  chat.transcribe = async (_chatId, id) => { transcribed.push(id); return { text: `今日去邊度 ${id}`, language: 'yue' }; };
  chat.translate = async (_chatId, ids, target) => {
    translated.push({ ids: [...ids], target });
    return { items: ids.map(id => ({ id, voice: `Where to go today ${id}` })) };
  };
  chat.image = async (_chatId, messageId) => { openedPhotos.push(messageId); return glassImage(10); };
  const docs = linkReader(readerFixture());
  const h = await linkHarness(chat, docs);
  await h.pickRow(2);
  // Idle bar shows short action words in fixed order: Image, Transcribe, Link.
  assert.equal(container(h, 'voice').content.trim(), 'Image Transcribe Link');
  assert.equal(container(h, 'hint').content.trim(), 'Pg1/1');
  assert.ok(h.pages.at(-1).menuObject.menuItems.some(({ itemID, itemName }) => itemID === 1125 && itemName === 'Transcribe voice notes'));
  // 1st tap opens inline choice with first highlighted: '[Image] Transcribe Link'.
  await h.tap();
  assert.equal(container(h, 'voice').content.trim(), '[Image] Transcribe Link');
  assert.deepEqual(transcribed, []);
  assert.deepEqual(openedPhotos, []);
  // Swipe moves highlight to Transcribe, tap runs it.
  await h.scroll('down');
  assert.equal(container(h, 'voice').content.trim(), 'Image [Transcribe] Link');
  await h.tap();
  await h.flush();
  assert.deepEqual(transcribed, ['v1', 'v2']);
  assert.deepEqual(openedPhotos, []);
  assert.deepEqual(docs.calls.add, []);
  // Voice notes were Cantonese (foreign to English app): Translate is now offered in fixed order.
  assert.equal(container(h, 'voice').content.trim(), 'Image Translate Link');
  // Open choice, swipe to Translate, tap translates on demand.
  await h.tap();
  assert.equal(container(h, 'voice').content.trim(), '[Image] Translate Link');
  await h.scroll('down');
  assert.equal(container(h, 'voice').content.trim(), 'Image [Translate] Link');
  await h.tap();
  await h.flush();
  assert.equal(translated.length, 1);
  assert.deepEqual(translated[0].ids.sort(), ['v1', 'v2']);
  assert.match(container(h, 'body').content, /Where to go\s+today v1/);
  // After translating, bar drops Translate -> 'Image Link'.
  assert.equal(container(h, 'voice').content.trim(), 'Image Link');
  // Tap opens '[Image] Link', tap runs Image.
  await h.tap();
  assert.equal(container(h, 'voice').content.trim(), '[Image] Link');
  await h.tap();
  await h.flush();
  assert.deepEqual(openedPhotos, ['p1']);
  assert.deepEqual(docs.calls.add, []);
  await h.back();

  // Long-press menu 'Transcribe voice notes' transcribes across all pages newest first, capped at 24.
  const many = chatFixture();
  const order = [];
  many.chat.messages = async () => ({ messages: [
    ...Array.from({ length: 26 }, (_, i) => ({
      id: `vn-${i + 1}`, own: false, from: 'Fixture sender', date: i + 1, text: '', media: 'Voice', voice: { id: `vn-${i + 1}`, duration: 5 },
    })),
    ...Array.from({ length: 10 }, (_, i) => ({
      id: `txt-${i}`, own: true, from: '', date: 100 + i, text: `Plain text line ${i} on the newest page without voice notes.`,
    })),
  ] });
  many.chat.transcribe = async (_chatId, id) => { order.push(id); return { text: `Text ${id}`, language: 'yue' }; };
  const m = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat' }, chat: many.chat });
  await m.pickRow(2);
  // Newest page has no voice notes, photo, foreign text, or link -> keeps [Tap&Hold for Input], but menu still offers Transcribe voice notes.
  assert.equal(container(m, 'voice').content.trim(), '');
  assert.match(container(m, 'hint').content, /\[Tap&Hold for Input\]/);
  assert.ok(m.pages.at(-1).menuObject.menuItems.some(({ itemID }) => itemID === 1125));
  await m.menu(1125);
  await m.flush();
  assert.equal(order.length, 24);
  assert.equal(order[0], 'vn-26');
  assert.equal(order[23], 'vn-3');
});

test('Chat status row ignores taps while working, shows failure + [Tap to retry], and retries every failure (transcribe, translate, photo, link) in native and fine text', async () => {
  const { chat } = chatFixture();
  const pendingTranscribe = [];
  const pendingTranslate = [];
  chat.messages = async () => ({ messages: [
    { id: 'v1', own: false, from: 'Fixture sender', date: 1, text: '', media: 'Voice', voice: { id: 'v1', duration: 6 } },
    { id: 'v2', own: false, from: 'Fixture sender', date: 2, text: '', media: 'Voice', voice: { id: 'v2', duration: 8 } },
    { id: 'p1', own: false, from: 'Fixture sender', date: 3, text: '', media: 'Photo', image: true },
  ] });
  chat.transcribe = (chatId, id) => new Promise((resolve, reject) => pendingTranscribe.push({ chatId, id, resolve, reject }));
  chat.translate = (chatId, ids, target) => new Promise((resolve, reject) => pendingTranslate.push({ chatId, ids: [...ids], target, resolve, reject }));
  chat.image = async () => glassImage(10);
  const h = await moduleHarness({
    capabilities: { modules: ['coding', 'chat'], chatTranslateTargets: ['en', 'ja'] },
    storage: { module: 'chat', 'chat-translate': 'ja' },
    chat,
  });
  await h.pickRow(2);
  // Open triggers background auto-translate -> 'Translating…'; taps while working are ignored.
  assert.equal(container(h, 'voice').content.trim(), 'Translating…');
  assert.equal(container(h, 'hint').content.trim(), 'Pg1/1');
  await h.tap();
  assert.equal(pendingTranscribe.length, 0, 'tap ignored while translating');
  // Translation failure shows localized reason + '[Tap to retry]'.
  pendingTranslate.shift().reject(new Error('translation-model'));
  await h.flush();
  assert.match(container(h, 'voice').content.trim(), /^Translation failed:.*\[Tap to retry\]$/);
  // Tap retries the failed translation!
  await h.tap();
  assert.equal(container(h, 'voice').content.trim(), 'Translating…');
  assert.equal(pendingTranslate.length, 1);
  pendingTranslate.shift().resolve({ items: [] });
  await h.flush();
  // With Translate: ja active (automatic), only Image and Transcribe are offered (no Translate action).
  assert.equal(container(h, 'voice').content.trim(), 'Image Transcribe');
  // Choose Transcribe: tap opens choice, swipe selects Transcribe, tap starts transcribing.
  await h.tap();
  assert.equal(container(h, 'voice').content.trim(), '[Image] Transcribe');
  await h.scroll('down');
  assert.equal(container(h, 'voice').content.trim(), 'Image [Transcribe]');
  await h.tap();
  assert.equal(container(h, 'voice').content.trim(), 'Transcribing 1 of 2…');
  // Tap while transcribing is ignored.
  await h.tap();
  assert.equal(pendingTranscribe.length, 1);
  pendingTranscribe.shift().resolve({ text: '第一句。', language: 'zh' });
  await h.flush();
  assert.equal(container(h, 'voice').content.trim(), 'Transcribing 2 of 2…');
  // Second voice note fails -> 'Transcription failed: busy [Tap to retry]', while first still auto-translates into Japanese!
  pendingTranscribe.shift().reject(new Error('voice-busy'));
  await h.flush();
  assert.equal(container(h, 'voice').content.trim(), 'Translating…');
  assert.equal(pendingTranslate.length, 1);
  assert.equal(pendingTranslate[0].target, 'ja');
  pendingTranslate.shift().resolve({ items: [{ id: 'v1', voice: '最初の文。' }] });
  await h.flush();
  // After translation succeeds, the transcription failure on v2 stays visible with [Tap to retry].
  assert.equal(container(h, 'voice').content.trim(), 'Transcription failed: busy [Tap to retry]');
  assert.match(container(h, 'body').content, /第一句。 \(最初の文。\)/);
  // Retry tap succeeds on v2 -> auto-translates -> done -> single action '[Tap for image]'.
  await h.tap();
  assert.equal(container(h, 'voice').content.trim(), 'Transcribing…');
  pendingTranscribe.shift().resolve({ text: '第二句。', language: 'zh' });
  await h.flush();
  pendingTranslate.shift().resolve({ items: [{ id: 'v2', voice: '二番目の文。' }] });
  await h.flush();
  assert.equal(container(h, 'voice').content.trim(), '[Tap for image]');
  // Photo open failure (glasses reject image page): shows 'Photo failed: … [Tap to retry]' and retry tap re-attempts.
  const origRebuild = h.bridge.rebuildPageContainer;
  h.bridge.rebuildPageContainer = async () => false;
  await h.tap();
  await h.flush();
  assert.match(container(h, 'voice').content.trim(), /^Photo failed: .*\[Tap to retry\]$/);
  h.bridge.rebuildPageContainer = origRebuild;
  await h.tap();
  await h.flush();
  assert.equal(h.pages.at(-1).imageObject?.[0]?.containerName, 'fine-0', 'retry tap opens the photo');
  await h.back();

  // Link open failure (glasses reject adding page): shows 'Link failed: … [Tap to retry]'.
  const linkChat = chatFixture();
  linkChat.chat.messages = async () => ({ messages: [{ id: 'l1', own: false, from: 'Fixture sender', date: 1, text: 'Read https://example.org/fail-link' }] });
  const l = await linkHarness(linkChat.chat, linkReader(readerFixture()));
  await l.pickRow(2);
  assert.equal(container(l, 'voice').content.trim(), '[Tap for link]');
  const origLinkRebuild = l.bridge.rebuildPageContainer;
  l.bridge.rebuildPageContainer = async () => false;
  await l.tap();
  await l.flush();
  assert.match(container(l, 'voice').content.trim(), /^Link failed: .*\[Tap to retry\]$/);
  l.bridge.rebuildPageContainer = origLinkRebuild;

  // Fine-text mode ('terminus') updates pixel status tiles cleanly without error.
  const fineChat = chatFixture();
  fineChat.chat.messages = async () => ({ messages: [
    { id: 'fv1', own: false, from: 'Fixture sender', date: 1, text: '', media: 'Voice', voice: { id: 'fv1', duration: 5 } },
  ] });
  fineChat.chat.transcribe = async () => { throw new Error('transcription-failed'); };
  const f = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat', 'reader-text': 'terminus' }, chat: fineChat.chat });
  await f.pickRow(2);
  const tilesBefore = f.images.length;
  await f.tap();
  await f.flush();
  assert.ok(f.images.length > tilesBefore, 'fine-text chat repaints status tiles on transcription and failure');
});

test('Chat single tap actions: voice in target lang stops after transcribe; foreign voice offers [Tap to translate]; foreign text (CJK & Latin) translates on demand when Translate is Off', async () => {
  // 1. Voice note in English (app lang en, Translate Off): tap 1 transcribes -> bar returns to [Tap&Hold for Input].
  const same = chatFixture();
  const sameTrans = [];
  same.chat.messages = async () => ({ messages: [
    { id: 'v-en', own: false, from: 'Fixture sender', date: 1, text: '', media: 'Voice', voice: { id: 'v-en', duration: 5 } },
  ] });
  same.chat.transcribe = async () => ({ text: 'See you tomorrow morning.', language: 'en' });
  same.chat.translate = async (_c, ids) => { sameTrans.push([...ids]); return { items: [] }; };
  const s = await moduleHarness({ capabilities: { modules: ['coding', 'chat'], chatTranslateTargets: ['en', 'fr', 'ja'] }, storage: { module: 'chat' }, chat: same.chat });
  await s.pickRow(2);
  assert.equal(container(s, 'voice').content.trim(), '[Tap to transcribe]');
  await s.tap();
  await s.flush();
  assert.equal(container(s, 'voice').content.trim(), '');
  assert.match(container(s, 'hint').content, /\[Tap&Hold for Input\]/);
  assert.deepEqual(sameTrans, []);

  // 2. Voice note in Cantonese (foreign to English app, Translate Off): tap 1 transcribes -> [Tap to translate] -> tap 2 translates.
  const foreign = chatFixture();
  const transCalls = [];
  foreign.chat.messages = async () => ({ messages: [
    { id: 'v-yue', own: false, from: 'Fixture sender', date: 1, text: '', media: 'Voice', voice: { id: 'v-yue', duration: 7 } },
  ] });
  foreign.chat.transcribe = async () => ({ text: '聽日見面。', language: 'yue' });
  foreign.chat.translate = async (_c, ids, target) => {
    transCalls.push({ ids: [...ids], target });
    return { items: [{ id: 'v-yue', voice: 'See you tomorrow.' }] };
  };
  const f = await moduleHarness({ capabilities: { modules: ['coding', 'chat'], chatTranslateTargets: ['en', 'fr', 'ja'] }, storage: { module: 'chat' }, chat: foreign.chat });
  await f.pickRow(2);
  assert.equal(container(f, 'voice').content.trim(), '[Tap to transcribe]');
  await f.tap();
  await f.flush();
  assert.equal(transCalls.length, 0, 'Translate: Off does not auto-translate after transcription');
  assert.equal(container(f, 'voice').content.trim(), '[Tap to translate]');
  await f.tap();
  await f.flush();
  assert.deepEqual(transCalls, [{ ids: ['v-yue'], target: 'en' }]);
  assert.match(container(f, 'body').content, /聽日見面。 \(See you\s+tomorrow\.\)/);
  assert.equal(container(f, 'voice').content.trim(), '');
  assert.match(container(f, 'hint').content, /\[Tap&Hold for Input\]/);

  // 3. Foreign Latin text (French while app lang is English, Translate Off) offers [Tap to translate], while switching app lang to French treats French as native and English as foreign.
  const latin = chatFixture();
  const latinCalls = [];
  latin.chat.messages = async () => ({ messages: [
    { id: 'm-fr', own: false, from: 'Fixture sender', date: 1, text: 'Bonjour, nous sommes tous dans le train pour demain.' },
  ] });
  latin.chat.translate = async (_c, ids, target) => {
    latinCalls.push({ ids: [...ids], target });
    return { items: [{ id: 'm-fr', textLines: ['Hello, we are all on the train for tomorrow.'] }] };
  };
  const l = await moduleHarness({ capabilities: { modules: ['coding', 'chat'], chatTranslateTargets: ['en', 'fr'] }, storage: { module: 'chat' }, chat: latin.chat });
  await l.pickRow(2);
  assert.equal(container(l, 'voice').content.trim(), '[Tap to translate]');
  await l.tap();
  await l.flush();
  assert.deepEqual(latinCalls, [{ ids: ['m-fr'], target: 'en' }]);
  assert.match(container(l, 'body').content, /\(Hello, we are all on the train/);
  assert.equal(container(l, 'voice').content.trim(), '');

  // Same French message with app language = French (Translate Off): not foreign -> [Tap&Hold for Input]; an English message IS foreign -> translates into 'fr'.
  const frApp = chatFixture();
  const frCalls = [];
  frApp.chat.messages = async () => ({ messages: [
    { id: 'm-fr', own: false, from: 'Fixture sender', date: 1, text: 'Bonjour, nous sommes tous dans le train pour demain.' },
  ] });
  try {
    const lf = await moduleHarness({ capabilities: { modules: ['coding', 'chat'], chatTranslateTargets: ['en', 'fr'] }, storage: { module: 'chat', lang: 'fr' }, chat: frApp.chat });
    await lf.pickRow(2);
    assert.equal(container(lf, 'voice').content.trim(), '');
    frApp.chat.messages = async () => ({ messages: [
      { id: 'm-en', own: false, from: 'Fixture sender', date: 2, text: 'Please check the schedule and tell me when you are ready tomorrow.' },
    ] });
    frApp.chat.translate = async (_c, ids, target) => {
      frCalls.push({ ids: [...ids], target });
      return { items: [{ id: 'm-en', textLines: ['Vérifie le planning pour demain.'] }] };
    };
    const le = await moduleHarness({ capabilities: { modules: ['coding', 'chat'], chatTranslateTargets: ['en', 'fr'] }, storage: { module: 'chat', lang: 'fr' }, chat: frApp.chat });
    await le.pickRow(2);
    assert.equal(container(le, 'voice').content.trim(), '[Appui: traduire]');
    await le.tap();
    await le.flush();
    assert.deepEqual(frCalls, [{ ids: ['m-en'], target: 'fr' }]);
  } finally {
    i18nExports.setLang('en');
  }
});

test('Chat 4-action choice bar: swipe moves without turning pages, double-tap cancels without leaving chat, hold closes choice and dictates, fallback list when bar does not fit', async () => {
  const { chat } = chatFixture();
  const wantedImages = [];
  const transcribed = [];
  const translated = [];
  chat.messages = async () => ({ messages: [
    ...Array.from({ length: 12 }, (_, i) => ({
      id: `old-${i}`, own: true, from: '', date: i + 1, text: `Earlier plain message line ${i} to create a previous page in this chat.`,
    })),
    { id: 'p1', own: false, from: 'Fixture sender', date: 20, text: '今晚見 https://example.org/four-actions', media: 'Photo', image: true },
    { id: 'v1', own: false, from: 'Fixture sender', date: 21, text: '', media: 'Voice', voice: { id: 'v1', duration: 6 } },
  ] });
  chat.image = async (_c, id) => { wantedImages.push(id); return glassImage(10); };
  chat.transcribe = async (_c, id) => { transcribed.push(id); return { text: 'Synthetic clip.', language: 'en' }; };
  chat.translate = async (_c, ids) => { translated.push([...ids]); return { items: [{ id: 'p1', textLines: ['See you tonight https://example.org/four-actions'] }] }; };
  const docs = linkReader(readerFixture());
  const h = await linkHarness(chat, docs, ['coding', 'chat', 'reader'], { chatTranslateTargets: ['en', 'ja'], voice: true });
  await h.pickRow(2);
  const pageHint = container(h, 'hint').content.trim();
  assert.match(pageHint, /^Pg[2-9]\/[2-9]$/, 'opened on a multi-page chat newest page');
  assert.equal(container(h, 'voice').content.trim(), 'Image Transcribe Translate Link');

  // Tap opens inline choice with first highlighted; swipe moves highlight through all 4 without turning pages.
  await h.tap();
  assert.equal(container(h, 'voice').content.trim(), '[Image] Transcribe Translate Link');
  assert.equal(container(h, 'hint').content.trim(), pageHint);
  await h.scroll('down');
  assert.equal(container(h, 'voice').content.trim(), 'Image [Transcribe] Translate Link');
  assert.equal(container(h, 'hint').content.trim(), pageHint);
  await h.scroll('down');
  assert.equal(container(h, 'voice').content.trim(), 'Image Transcribe [Translate] Link');
  await h.scroll('down');
  assert.equal(container(h, 'voice').content.trim(), 'Image Transcribe Translate [Link]');
  await h.scroll('down');
  assert.equal(container(h, 'voice').content.trim(), '[Image] Transcribe Translate Link', 'wraps forward');
  await h.scroll('up');
  assert.equal(container(h, 'voice').content.trim(), 'Image Transcribe Translate [Link]', 'wraps backward');
  assert.equal(container(h, 'hint').content.trim(), pageHint, 'swiping in choice never turned pages');

  // Double-tap cancels choice without leaving the chat.
  await h.back();
  assert.equal(container(h, 'voice').content.trim(), 'Image Transcribe Translate Link');
  assert.equal(container(h, 'hint').content.trim(), pageHint);

  // Hold while choice is open closes choice and starts dictation.
  await h.tap();
  assert.equal(container(h, 'voice').content.trim(), '[Image] Transcribe Translate Link');
  h.press();
  await h.flush();
  assert.ok(h.mic.includes(true), 'hold starts microphone dictation');
  await h.back();
  h.release();
  await h.flush();
  assert.equal(container(h, 'voice').content.trim(), 'Image Transcribe Translate Link', 'returning from dictation leaves choice closed');

  // Fallback list when action words do not fit beside the page counter: tap opens picker list, double-tap cancels, tap runs chosen action.
  const enDict = i18nExports.dictionaryFor('en');
  const savedTranscribe = enDict.chatActionTranscribe;
  const savedTranslate = enDict.chatActionTranslate;
  try {
    enDict.chatActionTranscribe = 'TranscribeVoiceNoteLongLabel';
    enDict.chatActionTranslate = 'TranslateMessageLongLabel';
    await h.tap();
    assert.deepEqual(choiceRows(h), ['> Image', '  TranscribeVoiceNoteLongLabel', '  TranslateMessageLongLabel', '  Link']);
    await h.back();
    assert.match(container(h, 'body').content, /four-actions/, 'double-tap closes fallback list back to chat');
    // Hold in the fallback list closes it and starts dictation too.
    await h.tap();
    assert.deepEqual(choiceRows(h), ['> Image', '  TranscribeVoiceNoteLongLabel', '  TranslateMessageLongLabel', '  Link']);
    const micBefore = h.mic.length;
    h.press();
    await h.flush();
    assert.ok(h.mic.slice(micBefore).includes(true), 'hold in fallback list starts microphone dictation');
    await h.back();
    h.release();
    await h.flush();
    await h.tap();
    await h.scroll('down');
    await h.scroll('down');
    await h.tap();
    await h.flush();
    assert.deepEqual(translated, [['p1']]);
    assert.match(container(h, 'body').content, /See you tonight/);
  } finally {
    enDict.chatActionTranscribe = savedTranscribe;
    enDict.chatActionTranslate = savedTranslate;
  }

  // Fine-text mode ('terminus'): choice bar opens, moves, and runs without error.
  const fineHarness = await moduleHarness({
    capabilities: { modules: ['coding', 'chat', 'reader'], chatTranslateTargets: ['en'] },
    storage: { module: 'chat', 'reader-text': 'terminus' },
    chat,
    reader: docs.reader,
  });
  await fineHarness.pickRow(2);
  const tilesBefore = fineHarness.images.length;
  await fineHarness.tap();
  await fineHarness.scroll('down');
  await fineHarness.tap();
  await fineHarness.flush();
  assert.ok(fineHarness.images.length > tilesBefore);
  assert.deepEqual(transcribed, ['v1']);
});

test('Chat transcription reflow: [Tap to translate] follows the newly transcribed foreign voice note even when reflow pushes it to the next page', async () => {
  const { chat } = chatFixture();
  const translated = [];
  chat.messages = async () => ({ messages: [
    ...Array.from({ length: 7 }, (_, i) => ({
      id: `filler-${i}`, own: true, from: '', date: i + 1, text: `Plain English line ${i} filling the top of the opening page.`,
    })),
    { id: 'v-reflow', own: false, from: 'Fixture sender', date: 20, text: '', media: 'Voice', voice: { id: 'v-reflow', duration: 18 } },
    { id: 'tail', own: true, from: '', date: 21, text: 'Okay, got it.' },
  ] });
  // Long Cantonese transcript pushes the conversation from 1 page to 2 pages so v-reflow spans/reflows onto page 2.
  chat.transcribe = async () => ({
    text: '今晚七點喺碼頭外面等大家，記住帶齊資料同埋雨傘，因為天文台話夜晚可能會落大雨，如果遲到記得早啲通知我哋一聲，多謝晒大家配合。',
    language: 'yue',
  });
  chat.translate = async (_c, ids, target) => {
    translated.push({ ids: [...ids], target });
    return { items: [{ id: 'v-reflow', voice: 'Meet outside the pier at 7pm tonight and bring umbrellas.' }] };
  };
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'], chatTranslateTargets: ['en'] }, storage: { module: 'chat' }, chat });
  await h.pickRow(2);
  assert.equal(container(h, 'hint').content.trim(), 'Pg1/1');
  assert.equal(container(h, 'voice').content.trim(), '[Tap to transcribe]');
  await h.tap();
  await h.flush();
  // Page count increased due to reflow, and [Tap to translate] follows v-reflow immediately.
  assert.match(container(h, 'hint').content.trim(), /^Pg[12]\/2$/);
  assert.equal(container(h, 'voice').content.trim(), '[Tap to translate]');
  // Even if the user flips to page 2 (where the reflowed transcript continues), [Tap to translate] is still offered.
  if (container(h, 'hint').content.trim() === 'Pg1/2') {
    await h.scroll('down');
    assert.equal(container(h, 'hint').content.trim(), 'Pg2/2');
    assert.equal(container(h, 'voice').content.trim(), '[Tap to translate]');
  }
  await h.tap();
  await h.flush();
  assert.deepEqual(translated, [{ ids: ['v-reflow'], target: 'en' }]);
  assert.match(container(h, 'body').content, /Meet outside the pier/);
});

test('Chat multiple images on a page: [Tap for image] opens the first and the viewer pages to the others', async () => {
  const { chat } = chatFixture();
  const opened = [];
  chat.messages = async () => ({ messages: [
    { id: 'img-1', own: false, from: 'Fixture sender', date: 1, text: 'First photo', media: 'Photo', image: true },
    { id: 'img-2', own: false, from: 'Fixture sender', date: 2, text: 'Second photo', media: 'Photo', image: true },
  ] });
  chat.image = async (_c, id) => { opened.push(id); return glassImage(10); };
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat' }, chat });
  await h.pickRow(2);
  assert.equal(container(h, 'voice').content.trim(), '[Tap for image]');
  await h.tap();
  await h.flush();
  assert.deepEqual(opened, ['img-1']);
  await h.scroll('down');
  await h.flush();
  assert.deepEqual(opened, ['img-1', 'img-2']);
});

test('Chat translates each new transcript and keeps the newest message visible after older translations reflow', async () => {
  const { chat, messages } = chatFixture();
  const date = messages[0].date;
  messages.splice(0, messages.length,
    ...Array.from({ length: 6 }, (_, i) => ({ id: `early-${i}`, own: true, from: '', date: date - 100 + i, text: '等一陣。' })),
    { id: 'voice-new', own: true, from: '', date, text: '', media: 'Voice', voice: { id: 'voice-new', duration: 6 } });
  const batches = [];
  chat.translate = async (_id, ids) => {
    batches.push(Array.from(ids));
    return { items: Array.from(ids, id => id === 'voice-new'
      ? (batches.length > 1 ? { id, voice: 'The lights are on.' } : { id })
      : { id, text: 'Please wait a moment while I check the synthetic timetable for today and later in the week.' }) };
  };
  chat.transcribe = async () => ({ text: '燈著咗。', language: 'yue' });
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat', 'chat-translate': 'en' }, chat });
  await h.pickRow(2);
  assert.match(container(h, 'body').content, /\[Voice 0:06\]/);
  await h.tap();
  assert.match(container(h, 'body').content, /\[Voice 0:06\] 燈著咗。 \(The lights are on\.\)/);
  assert.deepEqual(batches, [['early-0', 'early-1', 'early-2', 'early-3', 'early-4', 'early-5', 'voice-new'], ['voice-new']]);
});

test('Chat shares Coding voice review, sends once per click, and cancels with no POST', async () => {
  const { chat, sends } = chatFixture();
  const h = await harness(2, true, 'hold', '', 0, false, '', '', '',
    { capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat' }, chat });
  await h.pickRow(2);
  const review = async () => { h.press(); await h.flush(); h.audio(); h.release(); await h.flush(); };
  await review();
  assert.equal(voiceBody(h), 'A voice test.');
  assert.match(h.upgrades.findLast(item => item.containerName === 'voice-hint').content, /Tap to send \/ Double tap to cancel/);
  assert.equal(sends.length, 0);
  await h.back();
  assert.equal(sends.length, 0);
  await review();
  let complete;
  chat.send = (id, text) => { sends.push({ id, text }); return new Promise(resolve => { complete = resolve; }); };
  await h.tap(); await h.tap();
  assert.deepEqual(sends, [{ id: 'fixture-0', text: 'A voice test.' }]);
  complete({ ok: true }); await h.flush();
  assert.equal(container(h, 'voice').content, 'sent');
  await review();
  chat.send = async () => { throw new Error('Synthetic failure'); };
  await h.tap();
  assert.equal(container(h, 'voice').content, 'not sent');
  assert.equal(h.sends.length, 0);
});

test('row zero fits the centered longest release title, module labels and counts', () => {
  const { glassWidth, moduleHeading, nativeRight, MENU_HEAD, MENU_COUNT } = listExports;
  const heading = 'HUD Desk 1.0.59';
  for (const [label, count] of [['Coding', '9999 sessions'], ['Email', '99999 unread'], ['コーディング', 'セッション9999件'], ['メール', '未読99999件']]) {
    const row = moduleHeading(label, heading);
    const centre = MENU_HEAD.xPosition + glassWidth(row.slice(0, -heading.length));
    const headEnd = centre + glassWidth(heading);
    const countRow = nativeRight(count, MENU_COUNT.width);
    const countStart = MENU_COUNT.xPosition + glassWidth(countRow.slice(0, -count.length));
    assert.ok(Math.abs(centre + glassWidth(heading) / 2 - 288) <= glassWidth(' ') / 2);
    assert.ok(MENU_HEAD.xPosition + glassWidth(label) < centre);
    assert.ok(headEnd + 6 <= countStart, `${row} / ${countRow}`);
    assert.ok(MENU_COUNT.xPosition + glassWidth(countRow) <= 576);
  }
});

test('Tab debounces module loads; the module strip wraps over offered modules and restores each position', async () => {
  const { fixture, requests } = mailFixture();
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'future', 'email', 'email'] }, mail: fixture });
  assert.match(container(h, 'head').content, /^\[Coding\]\s+HUD Desk/);
  for (let i = 0; i < 10; i++) await h.scroll('down');
  const codingPage = container(h, 'body').content;
  assert.match(codingPage, /Session 7/);
  assert.match(container(h, 'menu-cursor').content.split('\n')[1], /^>/);
  await h.scroll('up');
  assert.match(h.upgrades.at(-1).content.split('\n')[0], /^>/);
  // Tab: the next module's button at once, its list 400 ms later; a Tab back before then reads nothing.
  await h.key('Tab');
  assert.match(h.upgrades.at(-1).content, /^\[Email\]\s+HUD Desk/);
  assert.ok([...h.timeouts.values()].some(t => t.delay === 400), 'the list waits 400 ms');
  assert.equal(requests.length, 0);
  await h.debounce();
  assert.equal(h.storage.get('module'), 'email');
  assert.equal(requests[0].page, 0);
  await h.key('Tab'); await h.debounce();
  assert.equal(h.storage.get('module'), 'coding');
  assert.equal(container(h, 'body').content, codingPage);
  // The strip: two modules offered ('future' unknown, 'email' once); a swipe back from Coding wraps to Email.
  await stripTo(h, -1);
  assert.equal(h.storage.get('module'), 'email');
  for (let i = 0; i < 10; i++) await h.scroll('down');
  assert.match(container(h, 'body').content, /Page 1 survey/);
  await h.scroll('up'); await stripTo(h, 1);
  assert.equal(container(h, 'body').content, codingPage);
  assert.match(container(h, 'menu-cursor').content.split('\n')[0], /^>/);
  await stripTo(h, 1);
  assert.match(container(h, 'body').content, /Page 1 survey/);
  assert.match(container(h, 'menu-cursor').content.split('\n')[0], /^>/);
  // The module list goes to the HUD even when the start switch is off.
  await h.back();
  await h.flush();
  assert.ok(isHudPage(h.pages.at(-1)));
  assert.equal(h.exited(), 0);
});

test('module lists: Shift+Tab goes back and wraps in the offered order; Tab goes forward', async () => {
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat', 'future', 'email'] },
    mail: mailFixture().fixture, chat: chatFixture().chat });
  assert.match(container(h, 'head').content, /^\[Coding\]/);
  await h.key('Tab', { shiftKey: true }); await h.debounce();
  assert.equal(h.storage.get('module'), 'chat', 'Coding wraps to Messaging');
  await h.key('Tab', { shiftKey: true }); await h.debounce();
  assert.equal(h.storage.get('module'), 'email', 'Messaging goes back to Email');
  await h.key('Tab'); await h.debounce();
  assert.equal(h.storage.get('module'), 'chat', 'Email goes forward to Messaging');
  await h.key('Tab'); await h.debounce();
  assert.equal(h.storage.get('module'), 'coding', 'Messaging wraps to Coding');
});

// The HUD home (2026-12-11; app/src/hud-home/, docs/hud-home/README.md 'Glasses build v1'), in Demo mode.
const isHudPage = page => page?.imageObject?.length === 4 && page.textObject.length === 1 && page.textObject[0].isEventCapture === 1;
test('HUD home: a saved Fast HUD trial opt-in opens normal Vector Ledger', async () => {
  const h = await moduleHarness({ storage: {
    'hud-start': 'on', 'hud-style': 'vector-ledger', 'hud-fast-trial': 'on',
  } });
  assert.ok(isHudPage(h.pages.at(-1)), 'the four-quadrant HUD is mounted');
  assert.deepEqual(h.images.slice(-4).map(image => image.containerName), ['fine-0', 'fine-1', 'fine-2', 'fine-3']);
});

test('HUD home: the start screen; swipes move the ball, a click opens that module, a double-click or Esc comes back', async () => {
  const h = await moduleHarness({ storage: { 'hud-start': 'on' }, capabilities: { modules: ['coding', 'email', 'chat'] },
    mail: mailFixture().fixture, chat: chatFixture().chat });
  const hud = h.pages.at(-1);
  assert.ok(isHudPage(hud), 'Demo mode opens on the HUD');
  const first = h.images.length;
  assert.ok(first >= 4, 'the four tiles are sent');
  assert.deepEqual([...new Set(h.images.slice(-4).map(image => image.containerName))].sort(), ['fine-0', 'fine-1', 'fine-2', 'fine-3']);
  // Esc on the HUD does nothing: the keyboard never closes the app.
  await h.key('Escape');
  assert.equal(h.exited(), 0);
  assert.equal(h.pages.at(-1), hud);
  // A swipe forward moves the ball from Coding to Email (the rail's middle, three modules): only the top tiles change.
  await h.scroll('down'); await h.flush();
  assert.deepEqual(h.images.slice(first).map(image => image.containerName), ['fine-0', 'fine-1']);
  // A swipe back at the first module repaints the rail at the last module.
  await h.scroll('up'); await h.flush();
  const atStart = h.images.length;
  await h.scroll('up'); await h.flush();
  assert.ok(h.images.length > atStart, 'the wrap repaints the rail');
  await h.scroll('down'); await h.flush();
  await h.scroll('down'); await h.flush();
  // A click opens the module under the ball.
  await h.tap(); await h.debounce();
  assert.equal(h.storage.get('module'), 'email');
  assert.ok(!isHudPage(h.pages.at(-1)), 'the Email list');
  // A double-click on the module's list: the HUD again, the ball on Email.
  await h.back(); await h.flush();
  assert.ok(isHudPage(h.pages.at(-1)));
  assert.equal(h.exited(), 0);
  // Esc on a module list and Ctrl+0 anywhere: the HUD.
  await h.tap(); await h.debounce();
  assert.ok(!isHudPage(h.pages.at(-1)));
  await h.key('Escape'); await h.flush();
  assert.ok(isHudPage(h.pages.at(-1)), 'Esc on a list');
  await h.key('Enter'); await h.debounce();
  assert.ok(!isHudPage(h.pages.at(-1)), 'Enter opens like a click');
  await h.key('0', { ctrlKey: true }); await h.flush();
  assert.ok(isHudPage(h.pages.at(-1)), 'Ctrl+0');
  // Ctrl+1 on the HUD opens Coding, also when Coding was the module open last.
  await h.key('1', { ctrlKey: true }); await h.debounce();
  assert.equal(h.storage.get('module'), 'coding');
  assert.ok(!isHudPage(h.pages.at(-1)));
  assert.equal(h.exited(), 0);
  // Inside a module a double-click returns to the HUD; on the HUD a double-click closes the app (the glasses' way out).
  await h.back(); await h.flush();
  assert.ok(isHudPage(h.pages.at(-1)));
  assert.equal(h.exited(), 0);
  await h.back(); await h.flush();
  assert.equal(h.exited(), 1, 'the HUD double-click is the exit');
});

for (const noPc of [false, true]) {
  test(`HUD home: ring swipes wrap both ways with ${noPc ? 'No-PC test on' : 'all modules offered'}`, async () => {
    const full = ['coding', 'email', 'chat', 'reader', 'ai', 'markets'];
    const first = noPc ? 'reader' : 'coding';
    const h = await moduleHarness({ paired: true, capabilities: { modules: full, ai: ['openrouter'] },
      phoneAiBackend: new Map(), storage: { code: 'eho1.fixture.code', 'hud-start': 'on', module: first,
        'ai-openrouter-phone-key': 'invented-test-key' } });
    if (noPc) {
      const target = h.elements.get('no-pc-test');
      target.checked = true;
      target.listeners.change({ target });
      await h.flush();
    }
    assert.deepEqual([...h.phone().modules().offered], noPc ? ['reader', 'ai', 'markets'] : full);
    assert.ok(isHudPage(h.pages.at(-1)));
    await h.scroll('up'); await h.flush();
    await h.tap(); await h.debounce();
    assert.equal(h.storage.get('module'), 'markets', `swipe back from ${first} opens Markets`);
    assert.ok(!isHudPage(h.pages.at(-1)));
    await h.back(); await h.flush();
    assert.ok(isHudPage(h.pages.at(-1)));
    await h.scroll('down'); await h.flush();
    await h.tap(); await h.debounce();
    assert.equal(h.storage.get('module'), first, `swipe forward from Markets opens ${first}`);
  });
}

test('HUD home: a ring swipe with one offered module sends no image updates', async () => {
  const h = await moduleHarness({ capabilities: { modules: ['coding'] }, storage: { 'hud-start': 'on' } });
  assert.deepEqual([...h.phone().modules().offered], ['coding']);
  assert.ok(isHudPage(h.pages.at(-1)));
  const images = h.images.length;
  await h.scroll('up'); await h.flush();
  await h.scroll('down'); await h.flush();
  assert.equal(h.images.length, images);
});

test('HUD home: Settings starts on the module list instead; the Start on the HUD select saves the same pref', async () => {
  const h = await moduleHarness({ storage: { 'hud-start': 'off' } });
  assert.ok(!isHudPage(h.pages.at(-1)), 'off: the module list first');
  const select = h.elements.get('hud-start');
  assert.equal(select.value, 'off');
  await h.back(); await h.flush();
  assert.ok(isHudPage(h.pages.at(-1)), 'double-click on a list with the select off');
  assert.equal(h.exited(), 0);
  await h.tap(); await h.debounce();
  assert.ok(!isHudPage(h.pages.at(-1)));
  await h.key('Escape'); await h.flush();
  assert.ok(isHudPage(h.pages.at(-1)), 'Esc on the list');
  assert.equal(h.exited(), 0);
  await h.tap(); await h.debounce();
  await h.key('0', { ctrlKey: true }); await h.flush();
  assert.ok(isHudPage(h.pages.at(-1)), 'Ctrl+0 on the list');
  await h.tap(); await h.debounce();
  const list = h.pages.at(-1);
  select.listeners.change({ target: { value: 'on' } }); await h.flush();
  assert.equal(h.storage.get('hud-start'), 'on');
  assert.equal(h.pages.at(-1), list, 'changing the startup choice leaves the current screen open');
  select.listeners.change({ target: { value: 'off' } }); await h.flush();
  assert.equal(h.storage.get('hud-start'), 'off');
  select.listeners.change({ target: { value: 'on' } }); await h.flush();
  assert.equal(h.storage.get('hud-start'), 'on');
  await h.back(); await h.flush();
  assert.ok(isHudPage(h.pages.at(-1)));
  assert.equal(h.exited(), 0);
});

for (const online of [false, true]) {
  for (const startOnHud of [false, true]) {
    test(`HUD home: ${online ? 'connected' : 'offline'} opening with the start switch ${startOnHud ? 'on' : 'off'}`, async () => {
      const h = await moduleHarness({ paired: true, capabilities: { modules: ['coding', 'reader'] },
        ...(!online && { healthError: new Error('Failed to fetch') }),
        storage: { code: 'eho1.fixture.code', 'hud-start': startOnHud ? 'on' : 'off', module: 'reader' } });
      assert.equal(lastConnection(h), online ? 'connected' : 'offline');
      assert.equal(isHudPage(h.pages.at(-1)), startOnHud);
      assert.equal(h.phoneState.page, startOnHud ? 'settings' : 'home', 'cold open follows Start on the HUD');
      assert.deepEqual(h.phoneCalls.filter(c => c[0] === 'showSettingsWithPreview'),
        startOnHud ? [['showSettingsWithPreview']] : []);
      const noPc = h.elements.get('no-pc-test');
      const toggleNoPc = async checked => {
        noPc.listeners.change({ target: Object.assign(noPc, { checked }) });
        await h.flush();
      };
      if (startOnHud) await h.tap();
      else await h.back();
      await h.debounce();
      assert.equal(isHudPage(h.pages.at(-1)), !startOnHud);
      // Returning to the HUD later never forces the phone page to change.
      if (!startOnHud) {
        assert.equal(h.phoneState.page, 'home');
        assert.deepEqual(h.phoneCalls.filter(c => c[0] === 'showSettingsWithPreview'), []);
      }
      await toggleNoPc(true);
      assert.equal(lastConnection(h), 'unpaired');
      assert.equal(isHudPage(h.pages.at(-1)), !startOnHud, 'disconnect follows the current screen');
      await toggleNoPc(false);
      assert.equal(lastConnection(h), online ? 'connected' : 'offline');
      assert.equal(isHudPage(h.pages.at(-1)), !startOnHud, 'reconnect follows the current screen');
      // Reconnect never triggers the cold-open Settings preview switch again.
      assert.equal(h.phoneCalls.filter(c => c[0] === 'showSettingsWithPreview').length, startOnHud ? 1 : 0);
    });
  }
}

test('HUD home: Tab and Shift+Tab move the rail ball and Enter opens the selected module', async () => {
  const h = await moduleHarness({ storage: { 'hud-start': 'on' }, capabilities: { modules: ['coding', 'email', 'chat'] },
    mail: mailFixture().fixture, chat: chatFixture().chat });
  await h.key('Tab');
  await h.key('Enter'); await h.debounce();
  assert.equal(h.storage.get('module'), 'email', 'Tab moved the ball right');
  await h.key('Escape');
  await h.key('Tab', { shiftKey: true });
  await h.key('Enter'); await h.debounce();
  assert.equal(h.storage.get('module'), 'coding', 'Shift+Tab moved the ball left');
});

test('Diagnostics tracks the IMU start result and counts reports even without a positive acknowledgement', async () => {
  let motion;
  const calls = [];
  const start = Promise.withResolvers();
  const h = await moduleHarness({
    storage: { 'hud-start': 'on', 'hud-style': 'vector-ledger' },
    motionStyles: [{ id: 'vector-ledger', motion: { createStream: imu.createImuHudStream } }],
    imuControl: (...args) => { calls.push(args); return start.promise; },
    hudPhone: (_doc, deps) => {
      motion = deps;
      return { render() {}, async refreshWatchlist() {} };
    },
  });
  motion.setHeadMotion(true);
  await h.flush();
  assert.deepEqual(calls, [[true, 100]]);
  const diagnostics = h.elements.get('imu-diagnostics');
  assert.equal(diagnostics.hidden, false);
  assert.equal(diagnostics.textContent, 'IMU start (P100): pending\nIMU reports received: 0');
  await h.system(8, { imuData: { x: 0, y: 0, z: 1 } });
  start.resolve(false);
  await h.flush();
  assert.equal(diagnostics.textContent, 'IMU start (P100): no positive acknowledgement\nIMU reports received: 1');
  assert.equal(motion.headMotionStatus(), 'active');
  for (let i = 0; i < 5; i++) await h.system(8, { imuData: { x: 0, y: 0, z: 1 } });
  assert.equal(h.diagPages.length, 3, 'request, first report and acknowledgement, with no per-report POST');
  motion.setHeadMotion(false);
  await h.flush();
  assert.match(h.diagPages.at(-1), /IMU reports received: 6$/);
});

test('HUD motion starts on cold open, resumes after leaving the module and follows both style pickers', async () => {
  const motion = { createStream: imu.createImuHudStream };
  const motionStyles = [{ id: 'vector-ledger', motion }, {
    id: 'rain-archive', motion,
    tiles: [
      { containerID: 2, containerName: 'band-0', xPosition: 0, yPosition: 72, width: 288, height: 144 },
      { containerID: 3, containerName: 'band-1', xPosition: 288, yPosition: 72, width: 288, height: 144 },
    ],
  }];
  const requests = [];
  let phone;
  const h = await moduleHarness({
    storage: { 'hud-start': 'on', 'hud-style': 'vector-ledger', 'hud-head-motion': 'on' },
    motionStyles,
    imuControl: async (on, pace) => { requests.push([on, pace, phone.style()]); return true; },
    hudPhone: (_doc, deps) => { phone = deps; return { render() {}, async refreshWatchlist() {} }; },
  });
  assert.equal(h.pages.at(-1).imageObject.length, 4);
  assert.deepEqual(requests, [[true, 100, 'vector-ledger']]);
  await h.deviceStatus({ connectType: 'connected', isWearing: true });
  await h.deviceStatus({ connectType: 'connected', isWearing: false });
  assert.equal(requests.length, 1, 'a wear sensor update cannot veto an acknowledged HUD');
  await h.tap();
  await h.debounce();
  assert.equal(requests.at(-1)[0], false);
  await h.back();
  assert.deepEqual(requests.at(-1), [true, 100, 'vector-ledger']);
  await phone.setStyle('rain-archive');
  await h.flush();
  assert.equal(h.pages.at(-1).imageObject.length, 2);
  assert.deepEqual(requests.slice(-2).map(([on, pace]) => [on, pace]), [[false, undefined], [true, 100]]);
  const menu = h.pages.at(-1).menuObject.menuItems.find(item => item.itemName.startsWith('HUD style'));
  await h.menu(menu.itemID);
  assert.equal(requests.at(-1)[0], false);
  await h.pickRow(1);
  assert.equal(h.pages.at(-1).imageObject.length, 4);
  assert.deepEqual(requests.at(-1), [true, 100, 'vector-ledger']);

  await h.system(5);
  assert.equal(phone.headMotionStatus(), 'paused');
  const writes = h.images.length;
  await phone.save({ nyse: { field: 'mail.unread', params: {} } });
  await h.flush();
  assert.ok(h.images.length > writes, 'the complication override repaints a HUD tile');
  assert.equal(phone.headMotionStatus(), 'waiting', 'a new HUD image acknowledgement recovers a missed foreground event');
  assert.match(h.diagPages.join('\n'), /paused: awaiting glasses foreground/);
  phone.setHeadMotion(false);
});

test('Calibrate probes the mounted HUD when the glasses missed foreground enter', async () => {
  let calibrate, phone, probeStarts = 0;
  const calibrationStatuses = [];
  const h = await moduleHarness({
    storage: { 'hud-start': 'on', 'hud-style': 'vector-ledger' },
    motionStyles: [{ id: 'vector-ledger', motion: { createStream: imu.createImuHudStream } }],
    imuControl: async () => true,
    hudPhone: (_doc, deps) => { phone = deps; return { render() {}, async refreshWatchlist() {} }; },
    headMotionTest: {
      mountHeadMotionTest(_doc, toggle) { calibrate = toggle; return { status: status => calibrationStatuses.push(status) }; },
      createHeadMotionTest(_gui, platform) {
        return { stop() {}, async start() {
          await platform.rebuildPageContainer({ containerTotalNum: 0 });
          probeStarts++;
        } };
      },
    },
  });
  await h.system(5);
  h.pagehide();
  calibrate(100);
  await h.flush();
  assert.equal(probeStarts, 1);
  assert.deepEqual(calibrationStatuses, []);
  assert.match(h.diagPages.at(-1), /calibration page accepted$/);
  calibrate(100);
  await h.flush();
  await h.system(7);
  calibrate(100);
  await h.flush();
  assert.equal(probeStarts, 1);
  assert.match(h.diagPages.at(-1), /calibration blocked: glasses app exited$/);
  assert.equal(phone.headMotionStatus(), 'off');
});

test('only HUD Desk+ unlocks installed premium styles without a licence', async () => {
  const id = 'example-premium';
  const base = hudModules['./hud-home/styles'].HUD_STYLE_FACTORIES[0];
  const modules = hudHomeModules({ fine: fineExports, glyphs: glyphExports, prop: propExports,
    privateStyles: [{ id, factory: hud => ({ ...base.factory(hud), id, name: 'Example Premium' }) }] });
  for (const plusBuild of [false, true]) {
    let phone;
    const h = await moduleHarness({ plusBuild, hudModules: modules, storeHud: true, storage: { 'hud-style': id },
      hudPhone: (_doc, deps) => { phone = deps; return { render() {}, async refreshWatchlist() {} }; } });
    assert.equal(phone.styles().some(style => style.id === id), plusBuild);
    assert.equal(phone.style(), plusBuild ? id : 'vector-ledger');
    assert.equal(phone.allStyles().find(style => style.id === id).locked ?? false, !plusBuild);
    assert.equal(phone.licence()?.status ?? null, plusBuild ? null : 'none');
    const title = plusBuild ? 'HUD Desk+ 1.0.12' : 'HUD Desk 1.0.12';
    assert.equal(h.elements.get('app-heading').textContent, title);
    assert.equal(h.elements.get('help-version').textContent, title);
  }
});

test('HUD style and Extra dimming are reachable from the HUD menu and redraw the HUD at the chosen level', async () => {
  let phoneStyle, registeredStyles;
  const h = await moduleHarness({ storage: { 'hud-start': 'on' }, hudPhone: (_doc, { style, styles }) => {
    registeredStyles = styles;
    return { render() { phoneStyle = style(); }, async refreshWatchlist() {} };
  } });
  const styles = registeredStyles();
  assert.deepEqual(Array.from(styles, style => style.id), Array.from(hudModules['./hud-home/styles'].HUD_STYLE_FACTORIES, style => style.id));
  const menuAction = label => h.pages.at(-1).menuObject.menuItems.find(action => action.itemName.startsWith(label)).itemID;
  const peaks = new Map();
  const hudStyleEntries = h => {
    const page = h.pages.at(-1);
    const right = page.textObject?.find(c => c.containerName === 'body-right');
    if (right) {
      const clean = c => c.content.split('\n').map(row => row.trim().replace(/^> ?/, '')).filter(Boolean);
      return [...clean(page.textObject.find(c => c.containerName === 'body')), ...clean(right)];
    }
    return menuItems(h).slice(1);
  };
  for (const id of ['vector-ledger', 'rain-archive']) {
    const chosen = styles.findIndex(style => style.id === id);
    await h.menu(menuAction('HUD style'));
    const shownStyles = hudStyleEntries(h);
    assert.deepEqual(shownStyles.map(label => label.slice(4)), Array.from(styles, style => style.name));
    assert.equal(shownStyles.findIndex(label => label.startsWith('[x]')), styles.findIndex(style => style.id === (h.storage.get('hud-style') ?? 'vector-ledger')));
    await h.pickRow(chosen + 1);
    assert.ok(isHudPage(h.pages.at(-1)));
    if (id === 'rain-archive') {
      assert.equal(h.storage.get('hud-style'), id);
      assert.equal(phoneStyle, id);
      assert.ok(h.pages.at(-1).menuObject.menuItems.some(action => /HUD style: Archival Index/.test(action.itemName)));
    }
    const levels = [];
    for (const [dim, expected] of [[0, 255], [7, 136], [14, 34]]) {
      await h.menu(menuAction('Extra dimming'));
      await h.pickRow(dim + 1);
      assert.ok(isHudPage(h.pages.at(-1)));
      assert.equal(h.storage.get('reader-ink'), String(15 - dim));
      const pixels = shownTiles(h).flat().reduce((a, b) => Math.max(a, b), 0);
      assert.equal(pixels, expected, `${id} at ${dim}`);
      levels.push(createHash('sha256').update(JSON.stringify(shownTiles(h))).digest('hex'));
    }
    peaks.set(id, levels);
  }
  assert.notDeepEqual(peaks.get('vector-ledger'), peaks.get('rain-archive'));
  await h.menu(menuAction('HUD style'));
  await h.scroll('up');
  await h.back();
  assert.equal(h.storage.get('hud-style'), 'rain-archive');
  await h.menu(menuAction('HUD style'));
  await h.scroll('up');
  await h.key('Escape');
  assert.ok(isHudPage(h.pages.at(-1)));
  assert.equal(h.storage.get('hud-style'), 'rain-archive');
});

test('HUD text size is reachable from the HUD long-press menu next to HUD style, persists, syncs phone UI, and redraws', async () => {
  let phoneSize = '';
  let phoneSetSize;
  const h = await moduleHarness({ storage: { 'hud-start': 'on' }, hudPhone: (_doc, { textSize, setTextSize }) => {
    phoneSetSize = setTextSize;
    return { render() { phoneSize = textSize(); }, async refreshWatchlist() {} };
  } });
  const menuItemsOf = () => h.pages.at(-1).menuObject.menuItems;
  const styleIdx = menuItemsOf().findIndex(action => action.itemName.startsWith('HUD style'));
  const sizeIdx = menuItemsOf().findIndex(action => action.itemName.startsWith('Text size'));
  assert.ok(styleIdx >= 0 && sizeIdx === styleIdx + 1, 'Text size sits right next to HUD style');
  assert.equal(menuItemsOf()[sizeIdx].itemName, 'Text size: Normal');
  assert.equal(phoneSize, 'normal');

  const normalHash = createHash('sha256').update(JSON.stringify(shownTiles(h))).digest('hex');

  // Open Text size picker from HUD long-press menu: Normal is marked [x]
  await h.menu(menuItemsOf()[sizeIdx].itemID);
  assert.deepEqual(menuItems(h).slice(1), ['[x] Normal', '[ ] Large', '[ ] Larger']);
  await h.pickRow(2); // Large
  assert.ok(isHudPage(h.pages.at(-1)), 'returns to the HUD');
  assert.equal(h.storage.get('hud-text-size'), 'large');
  assert.equal(phoneSize, 'large');
  assert.ok(menuItemsOf().some(action => action.itemName === 'Text size: Large'));
  const largeHash = createHash('sha256').update(JSON.stringify(shownTiles(h))).digest('hex');
  assert.notEqual(largeHash, normalHash, 'HUD tiles redraw when switching to Large');

  // Cancel without picking leaves Large unchanged
  const sizeIdNow = menuItemsOf().find(action => action.itemName.startsWith('Text size')).itemID;
  await h.menu(sizeIdNow);
  assert.deepEqual(menuItems(h).slice(1), ['[ ] Normal', '[x] Large', '[ ] Larger']);
  await h.scroll('down');
  await h.back();
  assert.ok(isHudPage(h.pages.at(-1)));
  assert.equal(h.storage.get('hud-text-size'), 'large');

  // Phone Settings change applies to the HUD and updates the menu label too
  await phoneSetSize('larger');
  assert.equal(h.storage.get('hud-text-size'), 'larger');
  assert.equal(phoneSize, 'larger');
  assert.ok(menuItemsOf().some(action => action.itemName === 'Text size: Larger'));

  // Fresh startup restores the saved HUD text size preference
  let restoredSize = '';
  const h2 = await moduleHarness({ storage: { 'hud-start': 'on', 'hud-text-size': 'larger' }, hudPhone: (_doc, { textSize }) => ({
    render() { restoredSize = textSize(); }, async refreshWatchlist() {},
  }) });
  assert.equal(restoredSize, 'larger');
  assert.ok(h2.pages.at(-1).menuObject.menuItems.some(action => action.itemName === 'Text size: Larger'));
});

test('HUD list label preferences repaint HUD tiles, survive startup and leave the Coding page alone', async () => {
  let settings;
  const hudPhone = (_doc, deps) => {
    settings = deps;
    return { render() {}, async refreshWatchlist() {} };
  };
  const h = await moduleHarness({ storage: { 'hud-start': 'on' }, hudPhone });
  assert.equal(settings.names(), 'full');
  assert.equal(settings.codeLabel(), 'workspace');
  const tileHash = () => createHash('sha256').update(JSON.stringify(shownTiles(h))).digest('hex');
  const full = tileHash();
  const page = h.pages.at(-1);
  await settings.setNames('initials');
  assert.equal(h.storage.get('hud-chat-code-names'), 'initials');
  assert.notEqual(tileHash(), full);
  const workspace = tileHash();
  await settings.setCodeLabel('session');
  assert.equal(h.storage.get('hud-code-label'), 'session');
  assert.notEqual(tileHash(), workspace);
  assert.equal(h.pages.at(-1), page, 'HUD remains mounted');

  await h.tap();
  const coding = h.pages.at(-1);
  assert.ok(!isHudPage(coding), 'Coding opens from the HUD rail');
  const writes = h.images.length;
  await settings.setNames('full');
  assert.equal(h.pages.at(-1), coding);
  assert.equal(h.images.length, writes, 'the Coding page receives no paint');

  await moduleHarness({ storage: { 'hud-start': 'on', 'hud-chat-code-names': 'initials', 'hud-code-label': 'session' }, hudPhone });
  assert.equal(settings.names(), 'initials');
  assert.equal(settings.codeLabel(), 'session');
});

test('HUD Night mode is reachable from the HUD long-press menu, persists, syncs phone UI, and redraws', async () => {
  let phoneNight = '';
  let phoneSetNight;
  const h = await moduleHarness({ storage: { 'hud-start': 'on', 'hud-style': 'phosphor-strata' }, hudPhone: (_doc, { nightMode, setNightMode }) => {
    phoneSetNight = setNightMode;
    return { render() { phoneNight = nightMode(); }, async refreshWatchlist() {} };
  } });
  const menuItemsOf = () => h.pages.at(-1).menuObject.menuItems;
  const sizeIdx = menuItemsOf().findIndex(action => action.itemName.startsWith('Text size'));
  const nightIdx = menuItemsOf().findIndex(action => action.itemName.startsWith('Night mode'));
  assert.ok(sizeIdx >= 0 && nightIdx === sizeIdx + 1, 'Night mode sits right after Text size');
  assert.equal(menuItemsOf()[nightIdx].itemName, 'Night mode: Off');
  assert.equal(phoneNight, 'off');

  const dayHash = createHash('sha256').update(JSON.stringify(shownTiles(h))).digest('hex');

  // Open Night mode picker from HUD long-press menu: Off is marked [x]
  await h.menu(menuItemsOf()[nightIdx].itemID);
  assert.deepEqual(menuItems(h).slice(1), ['[x] Off', '[ ] On', '[ ] Automatic after dark']);
  await h.pickRow(2); // On
  assert.ok(isHudPage(h.pages.at(-1)), 'returns to the HUD');
  assert.equal(h.storage.get('hud-night-mode'), 'on');
  assert.equal(phoneNight, 'on');
  assert.ok(menuItemsOf().some(action => action.itemName === 'Night mode: On'));
  const nightHash = createHash('sha256').update(JSON.stringify(shownTiles(h))).digest('hex');
  assert.notEqual(nightHash, dayHash, 'Phosphor Strata redraws when switching to Night mode On');

  // Cancel without picking leaves On unchanged
  const nightIdNow = menuItemsOf().find(action => action.itemName.startsWith('Night mode')).itemID;
  await h.menu(nightIdNow);
  assert.deepEqual(menuItems(h).slice(1), ['[ ] Off', '[x] On', '[ ] Automatic after dark']);
  await h.scroll('down');
  await h.back();
  assert.ok(isHudPage(h.pages.at(-1)));
  assert.equal(h.storage.get('hud-night-mode'), 'on');

  // Phone Settings change applies to the HUD and updates the menu label too
  await phoneSetNight('auto');
  assert.equal(h.storage.get('hud-night-mode'), 'auto');
  assert.equal(phoneNight, 'auto');
  assert.ok(menuItemsOf().some(action => action.itemName === 'Night mode: Auto'));

  // Fresh startup restores the saved HUD Night mode preference
  let restoredNight = '';
  const h2 = await moduleHarness({ storage: { 'hud-start': 'on', 'hud-night-mode': 'auto' }, hudPhone: (_doc, { nightMode }) => ({
    render() { restoredNight = nightMode(); }, async refreshWatchlist() {},
  }) });
  assert.equal(restoredNight, 'auto');
  assert.ok(h2.pages.at(-1).menuObject.menuItems.some(action => action.itemName === 'Night mode: Auto'));
});

test('Extra dimming reaches native lists and content pages of all six modules, including Markets chart tiles', async () => {
  const { chat } = chatFixture();
  const { reader } = readerFixture();
  const { fixture: mail } = mailFixture();
  const ai = fakeAi([chatRecord({ item: null, history: [{ role: 'assistant', content: 'Fixture AI answer.' }] })]).api;
  const markets = demoMarketsSource();
  const provider = marketModules['./markets-demo'].DEMO_MARKETS_PROVIDER;
  const modules = ['coding', 'email', 'chat', 'markets', 'ai', 'reader'];
  const h = await moduleHarness({ chat, reader, mail, ai, markets, capabilities: { modules, ai: ['local'], markets: { providers: [provider] } } });
  const phone = h.phone();
  const checkNative = (name, colour) => {
    const page = h.pages.at(-1);
    const visible = page.textObject.filter(container => container.content?.trim() && container.textColor !== 0);
    assert.ok(visible.length, name);
    for (const { textColor } of visible) assert.equal(textColor, colour, name);
    for (const { textColor } of h.upgrades.slice(pageMarks.get(page)).filter(write => write.content?.trim() && write.textColor !== 0)) {
      assert.equal(textColor, colour, name);
    }
  };
  const steps = [[15, 4], [8, 3], [1, 1]];
  for (const [module, row] of [['coding', 3], ['email', 2], ['chat', 2], ['markets', 4], ['ai', 2], ['reader', 1]]) {
    await h.key('0', { ctrlKey: true });
    await phone.setModule(module);
    await h.flush();
    for (const [ink, colour] of steps) {
      await phone.setReaderInk(ink);
      checkNative(`${module} list`, colour);
    }
    await h.pickRow(row);
    assert.ok(container(h, module === 'markets' ? 'market-draw' : 'hint'), `${module} content page`);
    let original;
    for (const [ink, colour] of steps) {
      const start = h.images.length;
      await phone.setReaderInk(ink);
      if (module !== 'markets') { checkNative(`${module} content`, colour); continue; }
      const tiles = h.images.slice(start).filter(image => /^fine-\d$/.test(image.containerName));
      assert.equal(tiles.length, 4);
      const pixels = tiles.flatMap(tile => tile.imageData);
      if (ink === 15) original = pixels;
      assert.deepEqual(pixels, fineExports.scaleGlassPixels(original, ink), 'scale finished chart exactly once');
    }
  }
});

test('Extra dimming reaches the module strip, settings and action pages, scrollable native menus and errors', async () => {
  const workspaces = Array.from({ length: 11 }, (_, i) => ({ id: `fixture-${i}`, name: `Fixture workspace ${i + 1}` }));
  const h = await moduleHarness({ storage: { 'reader-ink': '1' }, workspaces, capabilities: { modules: ['coding', 'email'] } });
  assert.ok(h.pages[0].textObject.every(c => c.textColor === 1), 'startup text uses the saved setting');
  await h.pickRow(0);
  await h.scroll('down');
  assert.equal(h.upgrades.findLast(write => write.containerName === 'head')?.textColor, 1, 'module strip');
  await h.back();
  await h.key(',', { ctrlKey: true });
  assert.equal(container(h, 'body').textColor, 1, 'app long-press actions');
  await h.back();
  await h.menu(1006);
  assert.equal(container(h, 'body').textColor, 1, 'dimming settings');
  assert.equal(h.images.findLast(image => image.containerName === 'dimming-check').imageData.reduce((a, b) => Math.max(a, b)), 51);
  await h.back();
  h.api.providers = async () => { throw new Error('Fixture unavailable'); };
  await h.menu(1002);
  assert.equal(h.pages.at(-1).listObject, undefined, 'dim firmware list using app-drawn text');
  assert.equal(container(h, 'head').textColor, 1);
  assert.match(container(h, 'body').content, /> Fixture workspace 1/);
  for (let i = 0; i < 10; i++) await h.scroll('down');
  assert.match(container(h, 'body').content, /> Fixture workspace 11/);
  assert.equal(h.upgrades.findLast(write => write.containerName === 'body')?.textColor, 1);
  await h.tap();
  assert.match(container(h, 'body').content, /Fixture unavailable/);
  assert.equal(container(h, 'head').textColor, 1, 'error heading');
  assert.equal(container(h, 'body').textColor, 1, 'error body');
});

test('missing capability modules fall back to Coding even with Email saved', async () => {
  const h = await moduleHarness({ storage: { module: 'email' } });
  assert.match(container(h, 'head').content, /^\[Coding\]/);
  const page = h.pages.at(-1);
  await h.tap(); await h.debounce();
  assert.equal(h.pages.at(-1), page);
  assert.equal(h.timeouts.size, 0);
});

test('phone and glasses use the same module and label selection in both directions', async () => {
  const { fixture, requests } = mailFixture();
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'email'] }, mail: fixture });
  const phone = h.phone();
  assert.deepEqual([...phone.modules().offered], ['coding', 'email']);
  await phone.setModule('email'); await h.flush();
  assert.equal(h.timeouts.size, 0);
  assert.match(container(h, 'head').content, /^\[Email \{1\}\]/);
  assert.equal(h.storage.get('module'), 'email');
  assert.equal(phone.selectedMailLabels().has('work:INBOX'), true);
  await phone.toggleMailLabel('work:Label_1');
  assert.match(container(h, 'menu-right').content, /Inbox, Bulletins/);
  assert.deepEqual(requests.at(-1).filter, ['work:INBOX', 'work:Label_1']);
  await h.pickRow(1);
  assert.match(container(h, 'body').content, /\[x\] Bulletins/);
  await phone.toggleMailLabel('work:INBOX');
  assert.match(container(h, 'body').content, /\[ \] Inbox/);
  await h.pickRow(2);
  assert.equal(phone.selectedMailLabels().has('work:INBOX'), true);
  assert.equal(h.storage.get('mail-labels'), '["work:Label_1","work:INBOX"]');
  await h.back(); await h.scroll('up'); await stripTo(h, 1);
  assert.equal(phone.modules().selected, 'coding');
  assert.match(container(h, 'head').content, /^\[Coding\]/);
  assert.equal(h.storage.get('module'), 'coding');
});

test('a cached module paints before its delayed refresh and applies new rows without moving the cursor', async () => {
  const { fixture } = mailFixture();
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'email'] }, mail: fixture });
  await stripTo(h, 1);
  let complete;
  h.api.threads = () => new Promise(resolve => { complete = resolve; });
  await stripTo(h, 1);
  assert.equal(typeof complete, 'function');
  assert.match(container(h, 'head').content, /^\[Coding\]/);
  assert.match(container(h, 'body').content, /Session 0/);
  const page = h.pages.at(-1);
  await h.scroll('down'); await h.scroll('down');
  assert.match(h.upgrades.at(-1).content.split('\n')[2], /^>/);
  const upgradeCount = h.upgrades.length;
  complete(h.threads.map((thread, i) => i === 0 ? { ...thread, title: 'Updated session' } : thread));
  await h.flush();
  assert.equal(h.pages.at(-1), page);
  const refresh = h.upgrades.slice(upgradeCount);
  assert.match(refresh.find(write => write.containerName === 'body').content, /Updated session/);
  assert.equal(refresh.some(write => write.containerName === 'menu-cursor'), false);
  h.api.threads = async () => h.threads;
  await h.tap();
  assert.match(container(h, 'body').content, /All workspaces/);
});

// ---- Reader module (2026-11-30): the list, reading at the saved place, the menu, the phone ----
// A stubbed bridge with synthetic documents; every call is recorded.
const readerModuleExports = readerModule({});
function readerDocText(paragraphs = 60) {
  const rows = ['# Trail maintenance handbook', '', '| Task | Tools | Crew |', '|---|:-:|---:|', '| Clear drains | Rake | 2 |', '| Repair steps | Saw, drill | 3 |', ''];
  for (let i = 1; i <= paragraphs; i++) rows.push(`## Section ${i}`, '', `Paragraph ${i}. Walk the section from the lower gate and note the drains, the steps and the signs in order.`, '');
  return rows.join('\n');
}
// archive: the bridge offers Fetch again and Save to Wayback (capabilities.readerArchive, 2026-11-30).
// pages: the bridge offers 'Send to HUD Desk' (capabilities.readerPage, 2026-11-30).
// deletes: the bridge has POST /api/reader/delete (capabilities.readerDelete, 2026-11-30); files: PDFs
// from Chat and Email and uploads (capabilities.readerFiles, 2026-11-30).
// pdfSettings: the bridge's 'PDF conversion' options (capabilities.readerPdfEngines, 2026-11-30); setting: the saved one.
// versions: the bridge answers a convert of a PDF that has text with a NEW version (2026-11-30); without
// it the fixture is an older bridge (converted in place, no id in the answer).
function readerFixture({ engines = { text: true, marker: true, claude: true, codex: false }, archive = false, pages = false, deletes = false, files = false,
  pdfSettings = null, setting = 'local', versions = false } = {}) {
  const now = Date.now();
  const handbook = readerDocText();
  const texts = { 'doc-handbook': handbook, 'doc-journal': 'Keeping a field journal\n\nWrite the date, the place and the weather first.', 'doc-scan': '' };
  const items = [
    { id: 'doc-journal', title: 'Field journal', kind: 'article', source: 'link', addedAt: now - 60_000, status: 'ready', engine: 'readability', opened: false, position: 0, length: 50 },
    { id: 'doc-handbook', title: 'Trail handbook', kind: 'pdf', source: 'folder', addedAt: now - 120_000, status: 'ready', engine: 'text', opened: true,
      position: handbook.indexOf('Paragraph 30.'), length: handbook.length },
    { id: 'doc-scan', title: 'Station logbook', kind: 'pdf', source: 'folder', addedAt: now - 180_000, status: 'failed', engine: null, opened: false,
      position: 0, length: 0, error: 'scanned PDF: no text layer' },
    ...Array.from({ length: 8 }, (_, i) => ({ id: `doc-note-${i}`, title: `Note ${i + 1}`, kind: 'text', source: 'text', addedAt: now - (i + 4) * 600_000,
      status: 'ready', engine: 'plain', opened: true, position: 0, length: 10 })),
  ];
  for (const row of items) texts[row.id] ??= `Note text for ${row.title}.`;
  const calls = { list: [], listSize: [], doc: [], add: [], position: [], convert: [], remove: [], refetch: [], archive: [], bookmarklet: [], delete: [], upload: [], settings: [] };
  const prefs = { pdfEngine: setting };
  const reader = {
    list: async (page, size = 8) => {
      calls.list.push(page);
      calls.listSize.push(size);
      const stride = Number.isInteger(size) && size > 0 ? size : 8;
      const rows = items.filter(row => !row.removed);
      return { ok: true, items: rows.slice(page * stride, page * stride + stride).map(row => ({ ...row })), hasMore: rows.length > (page + 1) * stride, total: rows.length,
        unread: rows.filter(row => !row.opened).length, size: stride };
    },
    doc: async id => {
      calls.doc.push(id);
      const row = items.find(entry => entry.id === id);
      if (!row) throw new Error('not found');
      if (row.status === 'converting') throw new Error('converting');
      return { ok: true, id, title: row.title, text: texts[id], engine: row.engine, position: row.position, kind: row.kind };
    },
    add: async input => { calls.add.push(input); return { ok: true, id: 'doc-new' }; },
    position: async (id, position) => { calls.position.push([id, position]); const row = items.find(entry => entry.id === id); row.position = position; row.opened = true; return { ok: true }; },
    convert: async (id, engine) => {
      calls.convert.push([id, engine]);
      const from = items.find(entry => entry.id === id);
      if (!versions || !from.length) { Object.assign(from, { status: 'converting', convertingWith: engine }); return { ok: true, status: 'converting', ...(versions ? { id } : {}) }; }
      const version = { ...from, id: `${id}-v${calls.convert.length}`, addedAt: Date.now(), status: 'converting', engine: null, convertingWith: engine,
        opened: false, position: 0, length: 0 };
      items.unshift(version);
      const group = items.filter(entry => entry.title === from.title && entry.source === from.source);
      for (const entry of group) entry.versions = group.length;
      return { ok: true, status: 'converting', id: version.id };
    },
    // The 'PDF conversion' setting (2026-11-30): a cloud engine the fixture's engines lack answers 409.
    settings: async () => { calls.settings.push(['get']); return { ok: true, pdfEngine: prefs.pdfEngine, options: pdfSettings ?? [] }; },
    setSettings: async value => {
      calls.settings.push(['set', value]);
      if (!(pdfSettings ?? []).includes(value)) throw new Error('engine not available');
      prefs.pdfEngine = value;
      return { ok: true, pdfEngine: value, options: pdfSettings };
    },
    remove: async id => { calls.remove.push(id); items.find(entry => entry.id === id).removed = true; return { ok: true }; },
    refetch: async id => { calls.refetch.push(id); items.find(entry => entry.id === id).status = 'converting'; return { ok: true, status: 'converting' }; },
    archive: async id => { calls.archive.push(id); items.find(entry => entry.id === id).status = 'converting'; return { ok: true, status: 'converting' }; },
    delete: async id => { calls.delete.push(id); const at = items.findIndex(entry => entry.id === id); if (at >= 0) items.splice(at, 1); return { ok: true }; },
    // 2026-11-30: one document's fields (the app waits on a new PDF), and an upload from the phone.
    item: async id => { const row = items.find(entry => entry.id === id); if (!row) throw new Error('not found'); return { ok: true, item: { ...row } }; },
    upload: async (name, bytes) => { calls.upload.push([name, bytes.length]); return { ok: true, id: 'doc-upload', status: 'converting', title: name }; },
    bookmarklet: async origin => { calls.bookmarklet.push(['get', origin]); return { ok: true, origin, code: `javascript:fixture-${calls.bookmarklet.length}` }; },
    newBookmarklet: async origin => { calls.bookmarklet.push(['new', origin]); return { ok: true, origin, code: `javascript:fixture-new-${calls.bookmarklet.length}` }; },
  };
  return { reader, calls, items, texts, engines, archive, pages, deletes, files, pdfSettings, prefs };
}
const readerHarness = (fixture, extra = {}) => moduleHarness({ capabilities: { modules: ['coding', 'reader'], readerEngines: fixture.engines, ...(fixture.archive ? { readerArchive: true } : {}), ...(fixture.pages ? { readerPage: true } : {}), ...(fixture.deletes ? { readerDelete: true } : {}), ...(fixture.files ? { readerFiles: true } : {}), ...(fixture.pdfSettings ? { readerPdfEngines: fixture.pdfSettings } : {}) },
  storage: { module: 'reader', ...(extra.storage ?? {}) }, reader: fixture.reader, ...extra.options });
const readerRows = h => container(h, 'body').content.split('\n').map(row => row.trim());
// The native reader's pages of a document, as main.ts readerLayout cuts them (no canvas in the
// harness: non-ASCII measures 21 px).
const nativeDocPages = doc => textExports.readerPages(doc, nativeWidth, nativeWrapWidth, 9);

function fakeAi(chats = []) {
  const calls = [];
  const engines = [
    { id: 'cursor', model: 'auto', available: false },
    { id: 'claude', model: 'sonnet', models: ['sonnet', 'opus'], available: true },
    { id: 'local', model: 'fixture:32k', models: ['fixture:32k'], available: true },
  ];
  const snapshot = id => {
    const record = chats.find(chat => chat.id === id);
    if (!record) throw new Error('not found');
    return structuredClone(record);
  };
  const api = {
    chats: async (page, item) => {
      calls.push(['list', page, item?.kind ?? null]);
      const rows = chats.filter(chat => !item || chat.item?.kind === item.kind && chat.item?.id === item.id);
      return { items: rows.slice(page * 8, page * 8 + 8), total: rows.length, hasMore: rows.length > (page + 1) * 8 };
    },
    engines: async () => ({ engines }),
    create: async (engine, item, title, model) => {
      calls.push(['create', engine, item?.kind ?? null]);
      const chat = chatRecord({ id: 'new', engine, item, title: title ?? '', model: model ?? engines.find(row => row.id === engine).model });
      chats.unshift(chat);
      return snapshot(chat.id);
    },
    chatEngine: async (id, choice) => {
      calls.push(['engine', id, choice.engine, choice.model, ...(choice.effort ? [choice.effort] : [])]);
      const chat = chats.find(row => row.id === id);
      Object.assign(chat, choice, { engineChanges: [{ after: chat.history.length, ...choice }] });
      return snapshot(id);
    },
    detail: async id => snapshot(id),
    delete: async id => { calls.push(['delete', id]); chats.splice(chats.findIndex(chat => chat.id === id), 1); return { ok: true }; },
  };
  return { calls, api, chats, engines };
}

function chatRecord(extra) {
  return { id: 'old', title: 'Field survey', engine: 'claude', model: 'sonnet',
    item: { kind: 'email', account: 'work', id: 'page0-0' }, updatedAt: new Date(2026, 10, 30, 14, 20).valueOf(),
    history: [], working: false, elapsedSeconds: null, ...extra };
}

test('AI Chat Engine menu marks the current choice and opens the switch note after selection', async () => {
  const fake = fakeAi([chatRecord({ history: [
    { role: 'user', content: 'Earlier question' },
    { role: 'assistant', content: 'Earlier answer', engine: 'claude', model: 'sonnet' },
  ] })]);
  fake.engines[1].efforts = { opus: ['high'] };
  const h = await moduleHarness({ capabilities: { ...aiCaps, aiChatEngine: true }, storage: { module: 'ai' }, ai: fake.api });
  await h.pickRow(3);
  assert.match(container(h, 'body').content, /Earlier answer\nClaude · sonnet/);
  assert.ok(h.pages.at(-1).menuObject.menuItems.some(action => action.itemName === 'Engine: Claude sonnet'));
  await h.menu(1132);
  assert.match(container(h, 'body').content, /> \* Claude/);
  await h.tap();
  assert.match(container(h, 'body').content, /> \* sonnet/);
  await h.scroll('down'); await h.tap();
  assert.match(container(h, 'body').content, /> Default\n.*High/);
  await h.scroll('down'); await h.tap();
  assert.deepEqual(fake.calls.find(([verb]) => verb === 'engine'), ['engine', 'old', 'claude', 'opus', 'high']);
  assert.match(container(h, 'body').content, /Now: Claude opus · High/);
  await h.scroll('up');
  assert.match(container(h, 'body').content, /Earlier answer\nClaude · sonnet/);
  await h.back();
  assert.match(container(h, 'menu-right').content, /\[Claude · opus · High\]/);
  await h.pickRow(2);
  assert.equal(fake.chats[0].model, 'fixture:32k');
});

// Antigravity effort rows (2026-12-07): live G2 failure showed 'AI chat failed' after starting a chat with
// effort separate from a model id that already carries it. Cause: Object.hasOwn (Chrome 93+) in aiEffortName.
test('AI Chat list: Antigravity effort rows from the live failure render', async () => {
  const now = Date.now();
  const chats = [
    chatRecord({ id: 'agy-new-1', item: null, title: '', engine: 'antigravity', model: 'gemini-4-hydrogen-low',
      modelLabel: 'Gemini 4 Hydrogen', effort: 'low', updatedAt: now, calendar: true, working: false, unread: false }),
    chatRecord({ id: 'agy-new-2', item: null, title: '', engine: 'antigravity', model: 'gemini-4-hydrogen-low',
      modelLabel: 'Gemini 4 Hydrogen', effort: 'low', updatedAt: now - 1, calendar: true, working: false, unread: false }),
    chatRecord({ id: 'claude-reader', item: { kind: 'reader', id: 'doc-1' }, title: 'AB', engine: 'claude', model: 'opus',
      updatedAt: now - 2, calendar: true, repliedAt: now - 2, working: false, unread: false }),
    chatRecord({ id: 'agy-reader', item: { kind: 'reader', id: 'doc-2' }, title: 'CD', engine: 'antigravity', model: 'auto',
      updatedAt: now - 3, calendar: true, repliedAt: now - 3, working: false, unread: false }),
  ];
  const fake = fakeAi(chats);
  const h = await moduleHarness({ capabilities: { ...aiCaps, aiChatEngine: true, ai: ['local', 'claude', 'antigravity'] },
    storage: { module: 'ai' }, ai: fake.api });
  assert.doesNotMatch(container(h, 'body').content, /AI chat failed/);
  assert.match(container(h, 'body').content, /New chat/);
  assert.match(container(h, 'body').content, /\n AB\n CD/);
  assert.match(container(h, 'menu-right').content, /\[Antigravity · Gemini 4 H…\]/);
  assert.match(container(h, 'menu-right').content, /\[Claude · opus\]/);
  assert.match(container(h, 'menu-right').content, /\[Antigravity · auto\]/);
});

test('AI Chat list: a throwing row keeps New chat and shows the reason', async () => {
  const fake = fakeAi([
    chatRecord({ id: 'ok', item: null, title: 'Trail plan', engine: 'claude', model: 'sonnet' }),
    chatRecord({ id: 'bad', item: null, title: 'Camp plan', engine: 'claude', model: 'sonnet' }),
  ]);
  const real = aiExports.aiColumns;
  aiExports.aiColumns = (chat, showModel) => {
    if (chat.id === 'bad') throw new Error('fixture row boom');
    return real(chat, showModel);
  };
  try {
    const h = await moduleHarness({ capabilities: { ...aiCaps, aiChatEngine: true }, storage: { module: 'ai' }, ai: fake.api });
    assert.doesNotMatch(container(h, 'body').content, /^AI chat failed$/m);
    assert.match(container(h, 'body').content, /New chat/);
    assert.match(container(h, 'body').content, /Trail plan/);
    assert.match(container(h, 'body').content, /Camp plan/);
    assert.match(h.elements.get('diag').textContent, /AI Chat row bad: fixture row boom/);
  } finally { aiExports.aiColumns = real; }
});

test('AI Chat list: a dead list fetch shows the reason and keeps New chat', async () => {
  const fake = fakeAi([]);
  fake.api.chats = async () => { throw new Error('fixture list boom'); };
  const h = await moduleHarness({ capabilities: aiCaps, storage: { module: 'ai' }, ai: fake.api });
  assert.match(container(h, 'body').content, /New chat/);
  assert.match(container(h, 'body').content, /AI chat failed: fixture list boom/);
  assert.match(h.elements.get('diag').textContent, /AI Chat list: fixture list boom/);
  await h.pickRow(1);
  assert.match(container(h, 'body').content, /Local \(Ollama\)|Claude/);
});

test('AI Chat Antigravity new-chat flow with effort reaches send', async () => {
  const group = { id: 'gemini-4-hydrogen-high', label: 'Gemini 4 Hydrogen',
    variants: { high: 'gemini-4-hydrogen-high', xhigh: 'gemini-4-hydrogen-xhigh', medium: 'gemini-4-hydrogen-medium', low: 'gemini-4-hydrogen-low' } };
  const fake = fakeAi([]);
  const messages = [];
  fake.engines.length = 0;
  fake.engines.push(
    { id: 'antigravity', model: 'auto', models: ['auto', group.id, ...Object.values(group.variants)], groups: [group], available: true },
    { id: 'local', model: 'fixture:32k', models: ['fixture:32k'], available: true },
  );
  fake.api.create = async (engine, item, title, model, effort) => {
    fake.calls.push(['create', engine, item?.kind ?? null, model, effort]);
    const chat = chatRecord({ id: 'new', engine, item, title: title ?? '',
      model: effort && group.variants[effort] ? group.variants[effort] : (model ?? 'auto'),
      ...(effort ? { modelLabel: group.label, effort } : {}),
      calendar: true, history: [], working: false, unread: false });
    fake.chats.unshift(chat);
    return structuredClone(chat);
  };
  const h = await moduleHarness({ capabilities: { ...aiCaps, aiChatEngine: true, ai: ['antigravity', 'local'], voice: true },
    storage: { module: 'ai' }, ai: fake.api });
  // api.say for AI handles posts .../messages; capture through the harness send spy after open.
  const say = h.api.say;
  h.api.say = async (handle, text) => {
    messages.push([handle, text]);
    return say(handle, text);
  };
  // Select Antigravity + Gemini 4 Hydrogen + Low via Row 1 (Select models), then 1-click Row 2 (New chat).
  fake.api.setSettings = async patch => {
    for (const [id, model] of Object.entries(patch.models ?? {})) fake.engines.find(e => e.id === id).model = model;
    for (const [id, effort] of Object.entries(patch.efforts ?? {})) fake.engines.find(e => e.id === id).effort = effort;
    return { engines: fake.engines, keySources: {} };
  };
  await h.pickRow(1);
  assert.match(container(h, 'body').content, /Antigravity/);
  await h.scroll('down'); await h.tap(); // Antigravity
  assert.match(container(h, 'body').content, /Gemini 4 Hydrogen/);
  await h.scroll('down'); await h.tap(); // group
  assert.match(container(h, 'body').content, /Default\n.*Low/);
  await h.scroll('down'); await h.tap(); // Low -> saves default & returns to AI Chat list
  await h.flush(); await h.flush();
  await h.tap(); // 1 click on Row 2 (New chat) starts chat immediately!
  await h.flush(); await h.flush();
  assert.doesNotMatch(container(h, 'body')?.content ?? '', /AI chat failed/);
  assert.deepEqual(fake.calls.find(([verb]) => verb === 'create'),
    ['create', 'antigravity', null, 'gemini-4-hydrogen-high', 'low']);
  assert.equal(fake.chats[0].model, 'gemini-4-hydrogen-low');
  assert.equal(fake.chats[0].effort, 'low');
  assert.equal(container(h, 'body').content.trim(), '');
  assert.match(container(h, 'voice').content, /Antigravity/);
  assert.match(container(h, 'voice').content, /Low|Gemini/);
  // Firmware menu names are 32 UTF-8 bytes. Before the fix, 'Engine: Antigravity Gemini 4 Hydrogen · Low'
  // was 44 bytes and the G2 rejected the chat page ('glasses rejected the screen update').
  const menu = h.pages.at(-1).menuObject.menuItems;
  assert.ok(menu.every(item => Buffer.byteLength(item.itemName) <= 32),
    menu.map(item => `${item.itemName} (${Buffer.byteLength(item.itemName)})`).join(' | '));
  const engine = menu.find(item => item.itemID === 1132);
  assert.ok(engine, 'Engine row present');
  assert.match(engine.itemName, /Antigravity/);
  assert.ok(Buffer.byteLength(engine.itemName) <= 24, `${engine.itemName} (${Buffer.byteLength(engine.itemName)} bytes; AI menu names are at most 24)`);
  h.press(); await h.flush(); h.audio(); h.release(); await h.flush();
  assert.equal(voiceBody(h), 'A voice test.');
  await h.tap();
  assert.deepEqual(h.sends, [{ handle: 'ai:new', text: 'A voice test.' }]);
  assert.deepEqual(messages, [['ai:new', 'A voice test.']]);
});

test('AI Chat glasses page: Calendar appears once in the status bar, never as a [Calendar] prefix on messages, and clears when turned off', async () => {
  const calChat = chatRecord({
    id: 'cal-chat', engine: 'claude', model: 'sonnet', title: 'Tomorrow schedule',
    calendar: true, calendarAvailable: true, updatedAt: Date.now(), working: false, unread: false,
    history: [
      { role: 'user', content: 'Can you check my calendar for tomorrow?', calendar: true },
      { role: 'assistant', content: 'You are free after 16:00.', engine: 'claude', model: 'sonnet' },
      { role: 'user', content: 'What about Friday?', calendar: true },
      { role: 'assistant', content: 'Open all morning.', engine: 'claude', model: 'sonnet' },
    ],
  });
  const fake = fakeAi([calChat]);
  fake.api.chatCalendar = async (id, on) => {
    calChat.calendar = on;
    return structuredClone(calChat);
  };
  const h = await moduleHarness({
    capabilities: { ...aiCaps, aiChatEngine: true, aiCalendar: true, ai: ['claude'], voice: true },
    storage: { module: 'ai' },
    ai: fake.api,
  });
  await h.pickRow(3); // open the calendar chat (after Select models and New chat)
  await h.flush(); await h.flush();
  assert.match(container(h, 'hint').content, /Calendar · Pg\d+\/\d+$/, 'Calendar shown once in the footer status bar');
  // Reopening jumps to the latest answer; scroll back to read the user questions too.
  const seen = [container(h, 'body').content];
  for (let i = 0; i < 3; i++) {
    await h.scroll('up');
    await h.flush();
    seen.push(container(h, 'body').content);
  }
  const allBody = seen.join('\n');
  assert.match(allBody, /\/ Can you check my calendar for tomorrow\?/);
  assert.match(allBody, /\/ What about Friday\?/);
  assert.doesNotMatch(allBody, /\[Calendar\]/, 'no [Calendar] prefix on user messages');
  assert.match(container(h, 'hint').content, /Calendar · Pg\d+\/\d+$/, 'Calendar stays in the footer status bar');
  // Toggle Calendar off via long-press menu (menuID 1130) -> removed from status bar.
  await h.menu(1130);
  await h.flush(); await h.flush();
  assert.equal(calChat.calendar, false);
  assert.doesNotMatch(container(h, 'hint').content, /Calendar/, 'Calendar clears from status bar when toggled off');
});

test('AI Chat shows the Gmail draft receipt in the glasses footer and phone reply status', async () => {
  const chat = chatRecord({ id: 'draft-chat', title: 'Quarterly packet', mail: true, mailAvailable: true,
    working: true, pending: 'Save a reply draft.' });
  const fake = fakeAi([chat]);
  const h = await moduleHarness({ capabilities: { ...aiCaps, ai: ['claude'], aiMail: true },
    storage: { module: 'ai' }, ai: fake.api });
  await h.pickRow(3);
  assert.doesNotMatch(container(h, 'hint').content, /Draft saved/);
  Object.assign(chat, { working: false, pending: undefined, draftSaved: true, history: [
    { role: 'user', content: 'Save a reply draft.' },
    { role: 'assistant', content: 'Saved in Drafts (work), unsent. To: leah@example.com. Subject: Quarterly packet.' },
  ] });
  const poll = async () => { await Promise.all([...h.timers.values()].map(fn => fn())); await h.flush(); };
  await poll();
  assert.match(container(h, 'hint').content, /Draft saved/);
  assert.match(container(h, 'body').content, /Saved in Drafts \(work\), unsent/);
  assert.equal(h.elements.get('reply-status').textContent, 'Draft saved');
  Object.assign(chat, { working: true, pending: 'Next question', draftSaved: undefined });
  await poll();
  assert.doesNotMatch(container(h, 'hint').content, /Draft saved/);
  assert.notEqual(h.elements.get('reply-status').textContent, 'Draft saved');
});

test('AI Chat: a failed start deletes the empty new chat (Claude still opens)', async () => {
  const fake = fakeAi();
  fake.engines[2].available = false;
  const h = await harness(0, true, 'hold', '', 0, false, '', '', '',
    { capabilities: { modules: ['coding', 'ai'], ai: ['claude'] }, storage: { module: 'ai' }, ai: fake.api });
  const rebuild = h.bridge.rebuildPageContainer;
  // Reject the AI chat reader page (the voice status row marks it) in all three tries show() makes (full menu,
  // short menu names, no menu), then accept again.
  let rejected = 0;
  h.bridge.rebuildPageContainer = async p => {
    if (rejected < 3 && p.textObject?.some(c => c.containerName === 'voice')) {
      rejected++;
      return false;
    }
    return rebuild(p);
  };
  await h.tap(); // 1 click on Row 2 (New chat) -> Claude (only available engine)
  await h.flush(); await h.flush();
  assert.match(container(h, 'body').content, /AI chat failed|rejected/);
  assert.deepEqual(fake.calls.filter(([verb]) => verb === 'create'), [['create', 'claude', null]]);
  assert.deepEqual(fake.calls.filter(([verb]) => verb === 'delete'), [['delete', 'new']]);
  assert.equal(fake.chats.length, 0, 'no empty row left after a failed start');
  // Claude happy path still opens (rejection was one-shot).
  await h.tap(); // dismiss notice → back to AI Chat list
  await h.tap(); // 1 click on Row 2 (New chat)
  await h.flush(); await h.flush();
  assert.doesNotMatch(container(h, 'body')?.content ?? '', /AI chat failed/);
  assert.equal(container(h, 'body').content.trim(), '');
  assert.match(container(h, 'voice').content, /Claude/);
  assert.equal(fake.chats.length, 1);
  assert.equal(fake.calls.filter(([verb]) => verb === 'delete').length, 1, 'successful open keeps the chat');
});

const aiCaps = { voice: true, modules: ['ai', 'reader', 'chat', 'email', 'coding'], ai: ['local', 'claude'] };

// Coding's marks on AI Chat rows (Eugene, 2026-12-02: "maybe AI chat should have the unread message indicator as
// well as the / and - and processing indicators just like the coding page?"): the moving dot while a reply is
// made (the list reads again every 3 s), '/' a reply not yet opened, '-' read; row 0 '[AI Chat {N}]'; opening a
// chat on the glasses marks it read up to the turn it shows. Invented chats.
test('AI Chat rows: a dot while working, / unread, - read; row 0 counts unread; opening a chat marks it read', async () => {
  const now = Date.now();
  const chats = [
    chatRecord({ id: 'busy', title: 'Trail weather', item: null, working: true, unread: false, updatedAt: now }),
    chatRecord({ id: 'fresh', title: 'Packing list', item: null, working: false, unread: true, repliedAt: now - 1000, updatedAt: now - 1000,
      history: [{ role: 'user', content: 'What to pack?' }, { role: 'assistant', content: 'Fixture packing answer' }] }),
    chatRecord({ id: 'seen', title: 'Route notes', item: null, working: false, unread: false, repliedAt: now - 5000, updatedAt: now - 5000 }),
  ];
  const reads = [], lists = [];
  const ai = {
    chats: async (page, _item, size = 8) => {
      lists.push(page);
      return { items: structuredClone(chats.slice(page * size, page * size + size)), total: chats.length, hasMore: false, size,
        unread: chats.filter(chat => chat.unread).length };
    },
    detail: async id => structuredClone(chats.find(chat => chat.id === id)),
    engines: async () => ({ engines: [] }),
    read: async (id, upTo) => {
      reads.push([id, upTo]);
      chats.find(chat => chat.id === id).unread = false;
      return { ok: true, working: false, unread: false, listUnread: chats.filter(chat => chat.unread).length };
    },
  };
  const h = await moduleHarness({ capabilities: aiCaps, storage: { module: 'ai' }, ai });
  assert.match(headText(h), /^\[AI Chat \{1\}\]\s+HUD Desk/);
  // The gutter: row 0, Select models, New chat, then the chats.
  let gutter = container(h, 'menu-cursor').content.split('\n');
  assert.ok(listExports.MENU_DOTS.includes(gutter[3].slice(1)), `moving dot: '${gutter[3]}'`);
  assert.equal(gutter[4].slice(1), '/');
  assert.equal(gutter[5].slice(1), '-');
  assert.equal(gutter[1].slice(1), ' ', 'Select models has no mark');
  assert.equal(gutter[2].slice(1), ' ', 'New chat has no mark');
  // While a reply is made the list reads again in 3 s, in place; done, the row is '/' and row 0 counts it.
  assert.ok([...h.timeouts.values()].some(({ delay }) => delay === 3000), 'a re-read is scheduled');
  Object.assign(chats[0], { working: false, unread: true, repliedAt: now });
  const listed = lists.length;
  await h.debounce();
  assert.equal(lists.length, listed + 1);
  gutter = container(h, 'menu-cursor').content.split('\n');
  assert.equal(gutter[3].slice(1), '/');
  assert.match(headText(h), /^\[AI Chat \{2\}\]\s+HUD Desk/);
  assert.ok(![...h.timeouts.values()].some(({ delay }) => delay === 3000), 'no re-read once no reply is being made');
  // Open the unread 'Packing list': read up to the turn it shows; the phone's Recent chats read again.
  await h.pickRow(4);
  for (let i = 0; i < 4; i++) await h.flush();
  assert.match(container(h, 'body').content, /Fixture packing answer/);
  assert.deepEqual(reads, [['fresh', now - 1000]]);
  assert.ok(h.phoneCalls.some(([kind]) => kind === 'refreshAiChats'));
  // Back: '-' on it, one unread left (Trail weather).
  await h.back();
  for (let i = 0; i < 4; i++) await h.flush();
  assert.match(headText(h), /^\[AI Chat \{1\}\]\s+HUD Desk/);
  gutter = container(h, 'menu-cursor').content.split('\n');
  assert.equal(gutter[4].slice(1), '-');
  assert.equal(gutter[3].slice(1), '/');
  assert.deepEqual(reads, [['fresh', now - 1000]], 'one read per opening');
});

test('AI Chat rows from an older bridge (no working or unread) have no marks and row 0 no count', async () => {
  // The list rows as a bridge before 2026-12-02 sends them: no working, unread or repliedAt.
  const older = extra => { const { working, elapsedSeconds, ...row } = chatRecord(extra); return row; };
  const fake = fakeAi([older({ history: [{ role: 'assistant', content: 'Answer' }] }), older({ id: 'second', item: null, title: 'Second' })]);
  const h = await moduleHarness({ capabilities: aiCaps, storage: { module: 'ai' }, ai: fake.api });
  assert.match(headText(h), /^\[AI Chat\]\s+HUD Desk/);
  const gutter = container(h, 'menu-cursor').content.split('\n');
  assert.deepEqual(gutter.slice(3, 5).map(row => row.slice(1)), [' ', ' ']);
  assert.ok(![...h.timeouts.values()].some(({ delay }) => delay === 3000));
});

test('AI Chat opens on the first line of the latest answer in Native, including a short answer', async () => {
  const fake = fakeAi([chatRecord({ history: [
    { role: 'user', content: 'Earlier question' },
    { role: 'assistant', content: 'Earlier answer' },
    { role: 'user', content: 'Latest question' },
    { role: 'assistant', content: 'Latest answer' },
  ] })]);
  const h = await moduleHarness({ capabilities: aiCaps, storage: { module: 'ai' }, ai: fake.api });
  await h.pickRow(3);
  assert.equal(container(h, 'body').content.trim(), '> Latest answer');
  await h.scroll('up');
  assert.match(container(h, 'body').content, /Latest question/);
  await h.scroll('down');
  assert.equal(container(h, 'body').content.trim(), '> Latest answer');
});

test('AI Chat keeps an OpenRouter phone stream at the first row through completion, including the phone preview', async () => {
  const drawn = [];
  const previewContext = {
    clearRect() { drawn.length = 0; }, createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, strokeRect() {},
    measureText: text => ({ width: text.length * 9 }), fillText: (text, x, y) => drawn.push({ text, x, y }),
  };
  const chat = chatRecord({ id: 'phone:survey', item: null, engine: 'openrouter-phone', model: 'fixture/model' });
  const backend = new Map([['chats', JSON.stringify([chat])]]);
  let stream;
  const h = await moduleHarness({ paired: false, healthError: new Error('Failed to fetch'), previewContext, phoneAiBackend: backend,
    storage: { code: '', module: 'ai', 'ai-openrouter-phone-key': 'invented-test-key' },
    phoneAiFetch: async url => url.endsWith('/chat/completions')
      ? new Response(new ReadableStream({ start(controller) { stream = controller; } }), { headers: { 'Content-Type': 'text/event-stream' } })
      : Response.json({ data: [{ id: 'fixture/model', name: 'Fixture model' }] }),
  });
  const push = content => stream.enqueue(new TextEncoder().encode('data: ' + JSON.stringify({ choices: [{ delta: { content } }] }) + '\n\n'));
  const poll = async () => { await Promise.all([...h.timers.values()].map(fn => fn())); await h.flush(); };
  const firstRows = () => {
    const body = container(h, 'body');
    return [body.content.split('\n')[0], drawn.find(row => row.x === body.xPosition && row.y === body.yPosition + 5)?.text];
  };
  const top = '> Start of the survey answer.';
  await h.phone().openAiChat(chat.id);
  h.elements.get('reply-text').value = 'Summarize the survey.';
  h.elements.get('reply-form').listeners.submit({ preventDefault() {} });
  h.elements.get('send-reply').listeners.click();
  await h.flush();
  assert.ok(stream, h.elements.get('reply-status').textContent || container(h, 'body').content);
  push(top.slice(2));
  await h.flush();
  await poll();
  assert.deepEqual(firstRows(), [top, top]);
  push('\n' + Array.from({ length: 27 }, (_, i) => 'Survey finding ' + (i + 1)).join('\n'));
  await h.flush();
  await poll();
  assert.deepEqual(firstRows(), [top, top], 'new chunks append below the visible first page');
  assert.match(statusHint(h), /Pg2\/5$/);
  stream.enqueue(new TextEncoder().encode('data: [DONE]\n\n'));
  stream.close();
  await h.flush();
  await poll();
  assert.deepEqual(firstRows(), [top, top], 'completion preserves the page');
  await h.scroll('down');
  await h.flush();
  assert.deepEqual(firstRows(), ['Survey finding 9', 'Survey finding 9']);
  assert.match(statusHint(h), /Pg3\/5$/);
  await h.back();
  await h.pickRow(3);
  await h.flush();
  assert.deepEqual(firstRows(), [top, top], 'reopening from the list starts the answer again');
});

test('AI Chat opens a whole reply at its first row and freezes earlier pages while browsing', async () => {
  const record = chatRecord({ history: [
    { role: 'user', content: 'Earlier question' },
    { role: 'assistant', content: 'Earlier answer' },
  ] });
  const h = await moduleHarness({ capabilities: aiCaps, storage: { module: 'ai' }, ai: fakeAi([record]).api });
  const reply = first => [{ role: 'user', content: 'Next question' }, { role: 'assistant', content:
    [first, ...Array.from({ length: 21 }, (_, i) => 'Detail ' + (i + 1))].join('\n') }];
  const poll = async () => { await Promise.all([...h.timers.values()].map(fn => fn())); await h.flush(); };
  await h.pickRow(3);
  record.history.push(...reply('Latest answer starts here'));
  await poll();
  assert.match(container(h, 'body').content, /^> Latest answer starts here\n/);
  await h.scroll('up');
  const earlier = container(h, 'body').content;
  const counter = statusHint(h);
  record.history.push(...reply('New answer while browsing'));
  await poll();
  assert.equal(container(h, 'body').content, earlier);
  assert.equal(statusHint(h), counter);
  record.engineChanges = [{ after: record.history.length, engine: 'local', model: 'fixture' }];
  await h.back();
  await h.pickRow(3);
  assert.match(container(h, 'body').content, /^> New answer while browsing\n/);
});

test('AI Chat Continue in Terminus opens at the start of a long reply with Markdown quotes', async () => {
  const reply = ['First line of this answer', '> Quoted material', ...Array.from({ length: 36 }, (_, i) => `Reply line ${i + 1}`)].join('\n');
  const first = 'First line of this answer';
  const entry = { role: 'assistant', content: first };
  const record = chatRecord({ working: true, history: [{ role: 'user', content: 'Earlier question' }, entry] });
  const fake = fakeAi([record]);
  const h = await moduleHarness({ capabilities: aiCaps, storage: { module: 'email', 'reader-text': 'terminus', 'reader-turn-bg': 'none' },
    mail: mailFixture().fixture, ai: fake.api });
  await h.pickRow(2);
  await h.menu(1120);
  await h.scroll('down'); await h.tap();
  const { textWidth, rows } = fineExports.fineLayout('terminus');
  const pages = textExports.readerPages('> ' + reply, fineExports.fineMeasure('terminus'), textWidth, rows, Infinity);
  const tile = data => createHash('sha256').update(Buffer.from(data)).digest('hex');
  const expected = page => tile(fineExports.renderFineScreen(page, 'terminus', { left: '', right: '' }, 15, 'none', true)[0]);
  const visible = () => tile(h.images.findLast(image => image.containerName === 'fine-0').imageData);
  assert.ok(pages.length > 1);
  assert.equal(visible(), expected({ ...pages[0], text: '> ' + first, userTurns: [0] }), 'Continue opens the partial answer');
  entry.content = reply;
  await Promise.all([...h.timers.values()].map(fn => fn())); await h.flush();
  assert.equal(visible(), expected(pages[0]), 'additional chunks fill the page from the start of the answer');
  record.working = false;
  await Promise.all([...h.timers.values()].map(fn => fn())); await h.flush();
  assert.equal(visible(), expected(pages[0]), 'completion preserves the first tile');
  await h.scroll('down');
  assert.equal(visible(), expected(pages[1]), 'a swipe continues to the next page of the answer');
});

test('AI Chat with no answer yet opens on the last page of the pending question', async () => {
  const pending = ['Question starts here', '> A quote in the question', ...Array.from({ length: 28 }, (_, i) => `Question line ${i + 1}`)].join('\n');
  const fake = fakeAi([chatRecord({ working: true, elapsedSeconds: 1, pending })]);
  const h = await moduleHarness({ capabilities: aiCaps, storage: { module: 'ai' }, ai: fake.api });
  await h.pickRow(3);
  const body = container(h, 'body').content;
  assert.match(body, /Question line 28/);
  assert.doesNotMatch(body, /Question starts here|A quote in the question/);
});

test('AI Chat follows Reader, lists Select models, New chat and titled sessions with provider and time, and opens source read-only', async () => {
  const mail = mailFixture();
  let readCalls = 0;
  mail.fixture.read = async () => { readCalls++; throw new Error('unwanted mark read'); };
  const chat = chatFixture();
  const fake = fakeAi([chatRecord({ history: [{ role: 'assistant', content: 'Source-backed answer' }] }),
    chatRecord({ id: 'standalone', item: null, title: 'How far is the trail?', engine: 'local' })]);
  const h = await moduleHarness({ capabilities: aiCaps, storage: { module: 'reader' }, reader: readerFixture().reader, mail: mail.fixture, chat: chat.chat, ai: fake.api });
  assert.deepEqual([...h.phone().modules().offered], ['coding', 'email', 'chat', 'reader', 'ai']);
  await h.pickRow(0); await h.scroll('down'); await h.tap(); await h.debounce();
  assert.equal(h.storage.get('module'), 'ai');
  assert.match(container(h, 'head').content, /^\[AI Chat\]/);
  assert.match(container(h, 'menu-count').content, /1-2 of 2/);
  assert.match(container(h, 'body').content, /Select models\n.*New chat\n.*Field survey\n.*How far is the trail\?/);
  assert.match(container(h, 'menu-right').content, /\[Ollama\]\n\s*\n\s*\[Claude\|14:20\]\n\s*\[Ollama\|14:20\]/);
  await h.pickRow(3);
  assert.match(container(h, 'body').content, /Source-backed answer/);
  await h.back();
  await h.menu(1122);
  assert.match(container(h, 'body').content, /Subject: Field survey|Survey line/);
  assert.equal(readCalls, 0);
  await h.back();
  await h.menu(1123);
  assert.match(container(h, 'body').content, /Delete this AI chat\?[\s\S]*> No/);
  await h.tap();
  assert.ok(!fake.calls.some(([verb]) => verb === 'delete'));
  await h.menu(1123);
  await h.scroll('up');
  await h.tap();
  assert.deepEqual(fake.calls.filter(([verb]) => verb === 'delete'), [['delete', 'old']]);
  assert.doesNotMatch(container(h, 'body').content, /Field survey/);
});

test('Ask AI is available in all three source readers, starting directly with the default or New and Continue', async () => {
  const email = fakeAi([chatRecord({ history: [{ role: 'user', content: 'Earlier question' }, { role: 'assistant', content: 'Earlier answer' }] })]);
  const sources = [
    ['reader', { reader: readerFixture().reader }, 1, fakeAi(), 'reader'],
    ['email', { mail: mailFixture().fixture }, 2, email, 'email'],
    ['chat', { chat: chatFixture().chat }, 2, fakeAi(), 'chat'],
  ];
  for (const [module, deps, choice, fake, kind] of sources) {
    const h = await moduleHarness({ ...deps, capabilities: { ...aiCaps, modules: ['coding', module, 'ai'] }, storage: { module }, ai: fake.api });
    await h.pickRow(choice);
    assert.ok(h.pages.at(-1).menuObject.menuItems.some(action => action.itemName === 'Ask AI…'), kind);
    const opening = container(h, 'body').content;
    await h.menu(1120);
    if (kind === 'email') {
      const picker = container(h, 'body').content;
      assert.match(picker, /New chat/);
      assert.match(picker, /Continue: Claude, 14:20/);
      await h.scroll('down'); await h.tap();
      assert.match(container(h, 'body').content, /Earlier answer/);
      await h.back();
      assert.equal(container(h, 'body').content, opening);
      await h.menu(1120); await h.tap();
    }
    // Model selection lives at module level: Ask AI starts immediately with the active default (no engine menu).
    assert.equal(container(h, 'body').content.trim(), '');
    assert.deepEqual(fake.calls.find(([verb]) => verb === 'create'), ['create', 'local', kind]);
    await h.back();
    assert.equal(container(h, 'body').content, opening);
  }
});

test('AI Chat: a new chat that fails shows the reason, then returns to the AI Chat list (never the bare title)', async () => {
  const fake = fakeAi();
  fake.engines[2].available = false;
  let reason = 'Failed to fetch';
  const create = fake.api.create;
  fake.api.create = async (...args) => { if (reason) throw new Error(reason); return create(...args); };
  const h = await harness(0, true, 'hold', '', 0, false, '', '', '',
    { capabilities: { modules: ['coding', 'ai'], ai: ['claude'] }, storage: { module: 'ai' }, ai: fake.api });
  await h.tap(); // Row 2 (New chat)
  assert.match(container(h, 'body').content, /AI chat failed: Failed to fetch/);
  await h.tap(); // dismiss notice returns to AI Chat list (where Select models is Row 1)
  assert.match(container(h, 'body').content, /Select models[\s\S]*New chat/);
  reason = 'engine unavailable';
  await h.tap();
  assert.match(container(h, 'body').content, /Engine unavailable/);
  assert.doesNotMatch(container(h, 'body').content, /^AI chat failed$/m);
  reason = '';
  await h.tap();
  await h.tap();
  assert.deepEqual(fake.calls.find(([verb]) => verb === 'create'), ['create', 'claude', null]);
});

test('AI Chat shares voice review, Bluetooth keyboard and phone composer, with working and error states in its reader', async () => {
  const fake = fakeAi();
  fake.engines[2].available = false;
  const h = await harness(0, true, 'hold', '', 0, false, '', '', '',
    { capabilities: { modules: ['coding', 'ai'], ai: ['claude'] }, storage: { module: 'ai' }, ai: fake.api });
  await h.tap(); // 1 click from AI Chat open starts Claude directly!
  assert.deepEqual(fake.calls.find(([verb]) => verb === 'create'), ['create', 'claude', null]);
  assert.equal(container(h, 'body').content.trim(), '');
  assert.match(container(h, 'voice').content, /Claude sonnet/);
  assert.equal(h.elements.get('composer').hidden, false);
  h.press(); await h.flush(); h.audio(); h.release(); await h.flush();
  assert.equal(voiceBody(h), 'A voice test.');
  assert.equal(h.sends.length, 0);
  await h.tap();
  assert.deepEqual(h.sends, [{ handle: 'ai:new', text: 'A voice test.' }]);
  const poll = async () => { await Promise.all([...h.timers.values()].map(fn => fn())); await h.flush(); };
  Object.assign(fake.chats[0], { working: true, elapsedSeconds: 5, pending: 'A voice test.' });
  await poll();
  assert.match(container(h, 'voice').content, /Thinking/);
  assert.match(container(h, 'body').content, /\/ A voice test\./);
  Object.assign(fake.chats[0], { working: false, pending: undefined, elapsedSeconds: null, history: [
    { role: 'user', content: 'A voice test.' },
    { role: 'assistant', content: 'Top of reply.\n' + Array.from({ length: 17 }, (_, i) => 'Reply line ' + (i + 1)).join('\n') },
  ] });
  await poll();
  assert.match(container(h, 'body').content, /^> Top of reply\./);
  const first = container(h, 'body').content;
  await h.scroll('down');
  const end = container(h, 'body').content;
  assert.match(end, /Reply line 17/);
  await poll();
  assert.equal(container(h, 'body').content, end, 'the same answer does not reposition a reader browsing its pages');
  await h.scroll('up');
  assert.equal(container(h, 'body').content, first);
  await h.key('r');
  await typeInto(h, 'reply-text', 'Keyboard question');
  await h.key('Enter', inField('reply-text')); await h.key('Enter');
  assert.deepEqual(h.sends.at(-1), { handle: 'ai:new', text: 'Keyboard question' });
  h.elements.get('reply-text').value = 'Phone question';
  h.elements.get('reply-form').listeners.submit({ preventDefault() {} });
  h.elements.get('send-reply').listeners.click();
  await h.flush();
  assert.deepEqual(h.sends.at(-1), { handle: 'ai:new', text: 'Phone question' });
  Object.assign(fake.chats[0], { error: 'rate limited' });
  await poll();
  assert.match(container(h, 'body').content, /Claude: Rate limited/);
  assert.doesNotMatch(container(h, 'body').content, /Phone question/);
  assert.equal(h.elements.get('reply-status').textContent, 'Claude: Rate limited');
  await h.back();
  assert.match(container(h, 'head').content, /^\[AI Chat\]/);
  assert.equal(h.elements.get('composer').hidden, true);
});

test('AI quota details reach the glasses and phone composer', async () => {
  const fake = fakeAi([chatRecord({ engine: 'gemini', error: 'rate limited',
    quota: { tier: 'free', scope: 'requestsDay', model: 'gemini-flash-lite', limit: 0, webSearch: true } })]);
  const h = await moduleHarness({ capabilities: { ...aiCaps, ai: ['gemini'] }, storage: { module: 'ai' }, ai: fake.api });
  await h.pickRow(3);
  const reason = 'Gemini: Rate limited: free tier, requests per day for gemini-flash-lite, web search quota, limit 0, billing needed for this model';
  assert.equal(h.elements.get('reply-status').textContent, reason);
  assert.match(container(h, 'body').content.replace(/\s+/g, ' '), /web search quota, limit 0, billing needed for this model/);
});

test('AI Chat opens a fallback answer with the no-web note at the top', async () => {
  const fake = fakeAi([chatRecord({ engine: 'gemini', history: [
    { role: 'user', content: 'Fixture question' },
    { role: 'assistant', content: 'Plain answer', notice: 'web quota fallback' },
  ] })]);
  const h = await moduleHarness({ capabilities: { ...aiCaps, ai: ['gemini'] }, storage: { module: 'ai' }, ai: fake.api });
  await h.pickRow(3);
  assert.match(container(h, 'body').content, /^> No web: Gemini search quota used up\nPlain answer/);
  for (const [error, reason] of [
    ['quota used up', 'Quota used up (plan or billing)'],
    ['provider overloaded', 'Model busy. Try again or pick another model.'],
  ]) {
    fake.chats[0].error = error;
    await Promise.all([...h.timers.values()].map(fn => fn()));
    await h.flush();
    assert.equal(h.elements.get('reply-status').textContent, 'Gemini: ' + reason);
  }
});

test('Local AI Chat explains when an answer used no web because Ollama needs credits', async () => {
  const fake = fakeAi([chatRecord({ engine: 'local', history: [
    { role: 'user', content: 'Fixture question' },
    { role: 'assistant', content: 'Plain answer', notice: 'web quota fallback', webFallbackReason: 'out of credits' },
  ] })]);
  const h = await moduleHarness({ capabilities: { ...aiCaps, ai: ['local'] }, storage: { module: 'ai' }, ai: fake.api });
  await h.pickRow(3);
  assert.match(container(h, 'body').content, /^> No web: Ollama needs credits on ollama\.com\nPlain answer/);
});

test('AI Chat quick start: 1 click from open starts with default; Select models shares phone default; fallback notice when unavailable; long-press overrides', async () => {
  const settingsPatches = [];
  const fake = fakeAi([chatRecord({ id: 'old', item: null, title: 'Earlier chat', engine: 'local', model: 'fixture:32k' })]);
  fake.engines[1].efforts = { opus: ['low', 'high'] };
  fake.api.setSettings = async patch => {
    settingsPatches.push(patch);
    for (const [id, model] of Object.entries(patch.models ?? {})) fake.engines.find(e => e.id === id).model = model;
    for (const [id, effort] of Object.entries(patch.efforts ?? {})) fake.engines.find(e => e.id === id).effort = effort;
    return { engines: fake.engines, keySources: {} };
  };
  fake.api.create = async (engine, item, title, model, effort) => {
    fake.calls.push(['create', engine, model, effort]);
    const row = fake.engines.find(e => e.id === engine);
    const chat = chatRecord({ id: 'new-' + fake.calls.length, engine, item, title: title ?? '', model: model ?? row.model,
      ...(effort !== undefined && { effort }), history: [], working: false, unread: false });
    fake.chats.unshift(chat);
    return structuredClone(chat);
  };
  const h = await moduleHarness({ capabilities: { ...aiCaps, aiChatEngine: true }, storage: { module: 'ai' }, ai: fake.api });
  // Opens with Row 1 = Select models [Ollama], Row 2 = > New chat (selected!).
  assert.match(container(h, 'body').content, /Select models\n.*New chat\n.*Earlier chat/);
  assert.match(container(h, 'menu-right').content, /^\s*\[Ollama\]/);
  assert.match(container(h, 'menu-cursor').content.split('\n')[2], /^>/, 'cursor lands on Row 2 (New chat)');

  // 1 click from AI Chat open starts immediately with default (no engine/model menus!).
  await h.tap();
  await h.flush();
  assert.deepEqual(fake.calls.at(-1), ['create', 'local', 'fixture:32k', undefined]);
  assert.match(container(h, 'voice').content, /Ollama fixture:32k/);

  // Long-press Engine menu still overrides this single chat.
  await h.menu(1132);
  await h.scroll('down'); await h.tap(); // Claude
  await h.tap(); // sonnet
  await h.flush();
  assert.deepEqual(fake.calls.find(([verb]) => verb === 'engine'), ['engine', fake.chats[0].id, 'claude', 'sonnet']);
  await h.back();

  // Row 1 (Select models) picks Claude -> opus -> High, persists to phone default & bridge settings, updates Row 1, lands on Row 2.
  await h.pickRow(1);
  assert.match(container(h, 'body').content, /> \* Ollama/);
  await h.scroll('down'); await h.tap(); // Claude
  await h.scroll('down'); await h.tap(); // opus
  await h.scroll('down'); await h.scroll('down'); await h.tap(); // High
  await h.flush(); await h.flush();
  assert.equal(h.storage.get('ai-default-engine'), 'claude');
  assert.deepEqual(JSON.parse(JSON.stringify(settingsPatches)), [{ models: { claude: 'opus' }, efforts: { claude: 'high' } }]);
  assert.match(container(h, 'menu-right').content, /\[Claude · opus · High\]/);
  // 1 click now starts Claude / opus / high!
  await h.tap();
  await h.flush();
  assert.deepEqual(fake.calls.at(-1), ['create', 'claude', 'opus', 'high']);
  await h.back();

  // Persisted default drives glasses across restart, and falls back with a 1-line notice when unavailable.
  fake.engines[1].available = false; // Claude unavailable
  const restored = await moduleHarness({
    capabilities: { ...aiCaps, aiChatEngine: true, ai: ['local'] },
    storage: Object.fromEntries(h.storage),
    ai: fake.api,
  });
  assert.equal(restored.phone().aiDefaultEngine(), 'claude');
  assert.match(container(restored, 'menu-right').content, /^\s*\[Ollama\]/);
  await restored.tap();
  await restored.flush();
  assert.deepEqual(fake.calls.at(-1), ['create', 'local', 'fixture:32k', undefined]);
  assert.equal(container(restored, 'voice').content, 'Claude unavailable; using Ollama');
  assert.equal(restored.elements.get('reply-status').textContent, 'Claude unavailable; using Ollama');
});

test('API maps only AI handles to the private AI message route, without replay', async () => {
  const exports = {}, requests = [];
  const source = ts.transpileModule(readFileSync(new URL('../app/src/api.ts', import.meta.url), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(source, { exports, require: () => ({}), TextEncoder, Uint8Array, AbortSignal,
    fetch: async (url, req) => { requests.push([new URL(url).pathname, JSON.parse(req.body)]); throw new Error('synthetic disconnect'); } });
  exports.setConnection({ token: 'sample', base: 'http://127.0.0.1:12345' });
  await assert.rejects(exports.api.say('ai:fixture', 'Question'), /Delivery uncertain/);
  await assert.rejects(exports.api.say('terminal-1', 'Reply'), /Delivery uncertain/);
  // An AI question carries the phone's time zone (2026-12-02: calendar answers and events use it).
  assert.deepEqual(requests, [['/api/ai/chats/fixture/messages', { text: 'Question', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }],
    ['/api/say', { handle: 'terminal-1', text: 'Reply' }]]);
});

test('Row zero\'s module strip steps Coding, Email, Messaging, Reader when the bridge offers the Reader, and skips it when not', async () => {
  const { chat } = chatFixture();
  const docs = readerFixture();
  const h = await moduleHarness({ capabilities: { modules: ['reader', 'chat', 'email', 'coding'] }, mail: mailFixture().fixture, chat, reader: docs.reader });
  assert.deepEqual([...h.phone().modules().offered], ['coding', 'email', 'chat', 'reader']);
  // Each button with its module's unread count (2026-11-30); no Coding session is unread.
  for (const [name, button] of [['Email', '[Email {1}]'], ['Chat', '[Messaging {5}]'], ['Reader', '[Reader {2}]'], ['Coding', '[Coding]']]) {
    await stripTo(h, 1);
    assert.ok(container(h, 'head').content.startsWith(button), name);
    assert.equal(h.storage.get('module'), name.toLowerCase());
  }
  assert.ok(docs.calls.list.length > 0, 'the Reader list was read');
  const without = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, chat, reader: docs.reader });
  assert.deepEqual([...without.phone().modules().offered], ['coding', 'chat']);
  // A saved Reader module the bridge no longer offers opens Coding.
  const fallback = await moduleHarness({ capabilities: { modules: ['coding'] }, storage: { module: 'reader' }, reader: docs.reader });
  assert.ok(container(fallback, 'head').content.startsWith('[Coding]'));
});

// ---- The module strip (Eugene, 2026-12-10: "i want to click the module at the top left of each page ... the entire
// top row clears ... and instead shows the same row of modules in the phone app in the same order ... the user SWIPES
// left and right and clicks once to select the new module") ----
test('Module strip: a click on row 0 lists the offered modules in the phone bar order, the one on screen bracketed; swipes move and wrap; a click switches', async () => {
  const { chat } = chatFixture();
  const docs = readerFixture();
  const mail = mailFixture();
  const h = await moduleHarness({ capabilities: { modules: ['reader', 'chat', 'email', 'coding'] }, storage: { module: 'email' }, mail: mail.fixture, chat, reader: docs.reader });
  assert.match(container(h, 'head').content, /^\[Email \{1\}\]\s+HUD Desk/);
  assert.ok(container(h, 'menu-count').content.trim(), 'a range before the strip');
  const cursor = container(h, 'menu-cursor').content;
  assert.match(cursor.split('\n')[0], /^>/);
  const pages = h.pages.length, requests = mail.requests.length, lists = docs.calls.list.length;
  await h.tap();
  // The bar's order (Coding, Email, Messaging, Reader; the bridge listed them in another), no Settings, no counts.
  assert.equal(container(h, 'head').content, ' Coding  [Email]  Messaging   Reader ');
  assert.equal(container(h, 'menu-count').content.trim(), '', 'the range is cleared: the strip has the row');
  assert.equal(h.pages.length, pages, 'no page is rebuilt');
  assert.equal(container(h, 'menu-cursor').content, cursor, "the list's cursor stays on row 0");
  await h.scroll('down');
  assert.equal(container(h, 'head').content, ' Coding   Email  [Messaging]  Reader ');
  await h.scroll('down'); await h.scroll('down');
  assert.equal(container(h, 'head').content, '[Coding]  Email   Messaging   Reader ', 'forward from Reader wraps to Coding');
  await h.scroll('up');
  assert.equal(container(h, 'head').content, ' Coding   Email   Messaging  [Reader]', 'back from Coding wraps to Reader');
  // Swipes faster than the glasses answer join one head write, drawn at the newest place.
  const heads = () => h.upgrades.filter(u => u.containerName === 'head').length;
  const writes = heads();
  await Promise.all([h.scroll('down'), h.scroll('down'), h.scroll('down')]);
  assert.equal(heads() - writes, 1, 'one write for three quick swipes');
  assert.equal(container(h, 'head').content, ' Coding   Email  [Messaging]  Reader ');
  await h.scroll('down');
  // Every cursor position is as wide as the others (the brackets take the place of two spaces).
  assert.equal(container(h, 'menu-cursor').content, cursor, 'the swipes did not move the list');
  assert.equal(h.pages.length, pages);
  assert.equal(mail.requests.length, requests, 'nothing read while the strip moves');
  assert.equal(docs.calls.list.length, lists);
  assert.equal(h.storage.get('module'), 'email', 'nothing switched yet');
  assert.equal([...h.timeouts.values()].some(t => t.delay === 400), false);
  // A click switches as the phone bar does: at once, the Reader's list with its unread count on row 0.
  await h.tap();
  assert.equal(h.storage.get('module'), 'reader');
  assert.equal(h.phone().modules().selected, 'reader');
  await h.debounce();
  assert.match(container(h, 'head').content, /^\[Reader \{2\}\]\s+HUD Desk/);
  assert.ok(container(h, 'menu-count').content.trim(), 'the Reader list draws its own range');
  assert.ok(docs.calls.list.length > lists, 'the Reader list was read after the pick');
});

test('Module strip: the module on screen, a double-click or Esc close it with no switch; Enter, arrows, j/k; Tab, Ctrl+1 and the phone close it', async () => {
  const { chat } = chatFixture();
  const mail = mailFixture();
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'email', 'chat'] }, storage: { module: 'email' }, mail: mail.fixture, chat });
  const head = container(h, 'head').content, range = container(h, 'menu-count').content;
  assert.match(head, /^\[Email \{1\}\]\s+HUD Desk/);
  const closed = what => {
    assert.equal(container(h, 'head').content, head, `${what}: row 0 as before`);
    assert.equal(container(h, 'menu-count').content, range, `${what}: the range is back`);
    assert.equal(h.storage.get('module'), 'email', `${what}: no switch`);
    assert.equal(h.exited(), 0, `${what}: the app stays open`);
  };
  await h.tap();
  assert.equal(container(h, 'head').content, ' Coding  [Email]  Messaging ');
  await h.tap(); closed('a click on the module on screen');
  // A double-click on a module list closes the app; in the strip it closes the strip only.
  await h.tap(); await h.scroll('down'); await h.back(); closed('a double-click');
  await h.tap(); await h.scroll('down'); await h.scroll('up'); await h.tap(); closed('moved back and clicked');
  // Keyboard: Enter on row 0 opens it; Right, Down and j move right; Left, Up and k move left; Esc closes.
  await h.key('Enter');
  assert.equal(container(h, 'head').content, ' Coding  [Email]  Messaging ');
  await h.key('ArrowRight'); assert.match(container(h, 'head').content, /\[Messaging\]/);
  await h.key('ArrowLeft'); await h.key('k'); assert.match(container(h, 'head').content, /^\[Coding\]/);
  await h.key('j'); await h.key('ArrowDown'); assert.match(container(h, 'head').content, /\[Messaging\]/);
  await h.key('ArrowUp'); assert.match(container(h, 'head').content, /\[Email\]/);
  await h.key('ArrowRight');
  await h.key('Escape'); closed('Esc');
  // A modifier alone leaves it open; the phone choosing the module on screen closes it.
  await h.key('Enter'); await h.key('Control', { ctrlKey: true });
  assert.match(container(h, 'head').content, /^ Coding  \[Email\]/);
  await h.phone().setModule('email'); await h.flush(); closed('the phone choosing the module on screen');
  // Enter picks the module under the brackets.
  await h.key('Enter'); await h.key('ArrowRight'); await h.key('Enter'); await h.debounce();
  assert.equal(h.storage.get('module'), 'chat');
  assert.match(container(h, 'head').content, /^\[Messaging \{5\}\]\s+HUD Desk/);
  // Tab with the strip open: the strip closes and Tab steps to the next module (Messaging -> Coding).
  await h.tap(); await h.key('Tab');
  assert.match(container(h, 'head').content, /^\[Coding\]\s+HUD Desk/);
  await h.debounce();
  assert.equal(h.storage.get('module'), 'coding');
  // Ctrl+2 with the strip open: Email.
  await h.tap(); assert.match(container(h, 'head').content, /^\[Coding\]  Email/);
  await h.key('2', { ctrlKey: true }); await h.debounce();
  assert.equal(h.storage.get('module'), 'email');
  assert.match(container(h, 'head').content, /^\[Email \{1\}\]\s+HUD Desk/);
  // The phone choosing another module with the strip open.
  await h.tap(); await h.phone().setModule('chat'); await h.flush(); await h.debounce();
  assert.equal(h.storage.get('module'), 'chat');
  assert.match(container(h, 'head').content, /^\[Messaging \{5\}\]\s+HUD Desk/);
  // The glasses back in the foreground repaint the same page: the strip stays, and a click still picks in it.
  await h.tap(); await h.scroll('down');
  await h.system(4); await settle(h);
  assert.equal(container(h, 'head').content, '[Coding]  Email   Messaging ');
  assert.equal(container(h, 'menu-count').content.trim(), '');
  await h.key('Escape');
  assert.match(container(h, 'head').content, /^\[Messaging \{5\}\]\s+HUD Desk/);
  assert.equal(h.exited(), 0);
});

test('Module strip in a pixel font: drawn on row 0 of the top tiles, swipes move it and not the cursor, Esc restores, a click switches', async () => {
  const { chat } = chatFixture();
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat', 'list-text': 'terminus' }, chat });
  await settle(h);
  const shown = () => shownTiles(h).map(tile => JSON.stringify(tile));
  const before = shown(), pages = h.pages.length;
  await h.tap(); await settle(h);
  const open = shown();
  assert.ok(open[0] !== before[0] || open[1] !== before[1], 'row 0 drawn again');
  assert.deepEqual(open.slice(2), before.slice(2), 'the rows under row 0 (the bottom tiles) are unchanged');
  // Row 0 right of the cursor's gutter holds the strip as fineListBase draws it at the button's place, nothing else
  // (no version, no range): ' Coding  [Messaging]' (Messaging on screen) fits Terminus with full names.
  const L = fineExports.fineListLayout('terminus');
  const expected = fineExports.fineListBase({ head: { button: ' Coding  [Messaging]', title: '', count: '' }, rows: [] }, 'terminus', 15);
  const drawn = new Array(576 * 288).fill(0);
  shownTiles(h).forEach((tile, i) => tile.forEach((v, p) => { drawn[(Math.floor(i / 2) * 144 + Math.floor(p / 288)) * 576 + (i % 2) * 288 + p % 288] = v; }));
  let differ = 0, ink = 0;
  for (let y = L.top; y < L.top + L.line; y++) for (let x = L.titleX; x < 576; x++) {
    if (drawn[y * 576 + x] !== expected[y * 576 + x]) differ++;
    if (expected[y * 576 + x]) ink++;
  }
  assert.ok(ink > 0, 'the expected strip has ink');
  assert.equal(differ, 0, 'row 0 is the strip');
  await h.scroll('down'); await settle(h);
  assert.notDeepEqual(shown(), open, 'the brackets moved');
  await h.scroll('down'); await settle(h);
  assert.deepEqual(shown(), open, 'two modules: two swipes come back round');
  assert.equal(h.pages.length, pages, 'no page rebuilt');
  await h.key('Escape'); await settle(h);
  assert.deepEqual(shown(), before, 'Esc: row 0 as before, the cursor still on row 0');
  await h.tap(); await h.scroll('down'); await h.tap(); await h.debounce(); await settle(h);
  assert.equal(h.storage.get('module'), 'coding');
});

test('Jarvis leaves the entire module strip clear in Native, Terminus and Scientifica in all nine languages', async () => {
  const modules = ['coding', 'email', 'chat', 'reader', 'ai', 'markets'];
  try {
    for (const lang of i18nExports.LANGS) {
      for (const font of ['native', 'terminus', 'scientifica']) {
        const label = `${lang} / ${font}`;
        const h = await moduleHarness({
          capabilities: { ...aiCaps, modules, wakeWord: true },
          storage: { lang, module: 'coding', 'list-text': font, 'wake-word-enabled': 'on' },
          wakeWord: async () => ({ detected: false }),
        });
        await settle(h);
        assert.deepEqual([...h.phone().modules().offered], modules, label);
        const standby = i18nExports.dictionaryFor(lang).wakeStandby;
        const listening = () => h.elements.get('wake-status').textContent;
        assert.equal(listening(), standby, label);
        const preview = previewGestures(h);
        if (font === 'native') {
          assert.equal(container(h, 'jarvis-caption').content.trim(), standby, label);
          const from = h.upgrades.length;
          await preview.tap([100, 10]);
          const expected = listExports.moduleStrip(modules, 'coding');
          assert.equal(container(h, 'head').content, expected, label);
          assert.ok(listExports.stripFitsNative(expected), label);
          assert.equal(container(h, 'menu-count').content.trim(), '', label);
          assert.equal(container(h, 'jarvis-caption').content.trim(), '', label);
          const writes = h.upgrades.slice(from);
          const clear = writes.findIndex(write => write.containerName === 'jarvis-caption' && !write.content.trim());
          assert.ok(clear >= 0 && clear < writes.findIndex(write => write.containerName === 'head'), label);
          await h.system(4); await settle(h);
          assert.equal(container(h, 'head').content, expected, `${label} after repaint`);
          assert.equal(container(h, 'jarvis-caption').content.trim(), '', label);
          await h.key('Escape');
          assert.equal(container(h, 'jarvis-caption').content.trim(), standby, label);
        } else {
          const L = fineExports.fineListLayout(font);
          const measure = fineExports.fineMeasure(font);
          const labels = listExports.stripLabels(modules, text => measure(text) <= L.right - L.titleX, measure);
          const text = listExports.stripText(labels, 0);
          const expected = fineExports.fineListBase({ head: { button: text, title: '', count: '' }, rows: [] }, font, 15);
          const row = ([left, right] = shownTiles(h)) => {
            return Buffer.from(Array.from({ length: L.line }, (_, y) => {
              const start = (L.top + y) * 288;
              return [...left.slice(start + L.titleX, start + 288), ...right.slice(start, start + 288)];
            }).flat());
          };
          const before = row();
          const empty = fineExports.fineListTiles({ rows: [] }, font, 15, -1);
          const marker = row(wakeTargets.paintPixelListWakeHome(empty, font, standby, 255, true));
          const { x, width } = wakeTargets.WAKE_HOME_LIST_PIXEL;
          const slot = pixels => Array.from({ length: L.line }, (_, y) => {
            const start = y * (576 - L.titleX) + x - L.titleX;
            return [...pixels.subarray(start, start + width)].map(Boolean);
          });
          assert.ok(marker.some(Boolean), label);
          assert.deepEqual(slot(before), slot(marker), `${label} starts with the steady Jarvis glyphs`);
          await preview.tap([100, L.top + 2]);
          await settle(h);
          const strip = Buffer.from(Array.from({ length: L.line }, (_, y) => {
            const start = (L.top + y) * 576;
            return Array.from(expected.slice(start + L.titleX, start + 576));
          }).flat());
          assert.ok(strip.some(Boolean), label);
          assert.deepEqual(row(), strip, `${label} contains exactly the strip label pixels`);
          assert.ok(h.pages.at(-1).textObject.every(box => !box.containerName.startsWith('jarvis-')), label);
          await h.key('Escape'); await settle(h);
          assert.deepEqual(row(), before, `${label} restores the original row`);
        }
        assert.equal(listening(), i18nExports.dictionaryFor(lang).wakeStandby, label);
      }
    }
  } finally { i18nExports.setLang('en'); }
});

test('Jarvis stays hidden while switching modules and a wake closes the strip before painting its caption', async () => {
  const h = await moduleHarness({ ...wakePaging, capabilities: { modules: ['coding', 'email'], voice: true, wakeWord: true },
    mail: mailFixture().fixture });
  const caption = () => container(h, 'jarvis-caption').content.trim();
  await h.tap();
  await h.key('Tab');
  assert.match(container(h, 'head').content, /^\[Email/);
  assert.equal(caption(), '');
  await h.debounce(); await settle(h);
  assert.equal(caption(), 'Standby · say Hey Jarvis');
  await h.tap();
  assert.match(container(h, 'head').content, /Coding\s+\[Email\]/);
  await sayWake(h, 'unmatched fixture utterance');
  assert.equal(jarvisShown(h), 'JARVIS / Not a navigation command');
  assert.match(container(h, 'head').content, /^\[Email(?: |\])/);
  assert.doesNotMatch(container(h, 'head').content, /Coding/);
});

test('Module strip in the compact menu: row 0 of the body text, the range left out; a click switches', async () => {
  const { chat } = chatFixture();
  const h = await harness(15, false, 'tap', '', 0, true, '', '', '', { capabilities: { modules: ['coding', 'chat'] }, chat });
  const first = () => container(h, 'body').content.split('\n')[0];
  assert.match(first(), /^> \[Coding\]\s+HUD Desk \S+\s+\S+/);
  await h.tap();
  assert.equal(first().trimEnd(), '> [Coding]  Messaging');
  await h.scroll('down');
  assert.equal(first().trimEnd(), '>  Coding  [Messaging]');
  await h.tap(); await h.debounce();
  assert.equal(h.storage.get('module'), 'chat');
});

test('Module strip: one module offered, a click on row 0 opens nothing', async () => {
  const h = await moduleHarness({});
  const head = container(h, 'head').content, upgrades = h.upgrades.length;
  await h.tap();
  assert.equal(container(h, 'head').content, head);
  assert.equal(h.upgrades.length, upgrades);
});

test('Reader list: eight documents a page, / never opened and - opened, [kind|when], a dot while converting', async () => {
  const docs = readerFixture();
  docs.items[0].status = 'converting';
  const h = await readerHarness(docs);
  // Row 0: the documents never opened on the button, this page of the eleven on the right.
  assert.match(container(h, 'head').content, /^\[Reader \{2\}\]\s+HUD Desk/);
  assert.equal(container(h, 'menu-count').content.trim(), '1-8 of 11');
  const rows = readerRows(h);
  assert.deepEqual(rows.slice(0, 3), ['Field journal', 'Trail handbook', 'Station logbook']);
  assert.equal(rows.length, 8, 'eight documents on page 1');
  const right = container(h, 'menu-right').content.split('\n').map(row => row.trim());
  assert.equal(right[0], '[Web|Converting…]');
  // A PDF names the engine of its text; Native text leaves the time out (2026-11-30).
  assert.equal(right[1], '[PDF|Text]');
  assert.equal(right[2], '[PDF|Failed]');
  // The gutter: row 0 then the documents; the converting row shows the moving dot, '-' opened.
  const gutter = container(h, 'menu-cursor').content.split('\n');
  assert.ok(['·  ', ' · ', '  ·'].includes(gutter[1].slice(1)), `moving dot: '${gutter[1]}'`);
  assert.equal(gutter[2].slice(1), '-');
  assert.equal(gutter[3].slice(1), '/');
  // While one converts the list is read again after three seconds, in place.
  const reads = docs.calls.list.length;
  const retry = [...h.timeouts.values()].find(({ delay }) => delay === 3000);
  assert.ok(retry, 'a re-read is scheduled');
  docs.items[0].status = 'ready';
  await h.debounce();
  assert.equal(docs.calls.list.length, reads + 1);
  assert.match(container(h, 'menu-right').content.split('\n')[0].trim(), /^\[Web\|\d\d:\d\d\]$/);
  assert.ok(![...h.timeouts.values()].some(({ delay }) => delay === 3000), 'no re-read once nothing converts');
  // Page 2 after the last row.
  for (let i = 0; i < 9; i++) await h.scroll('down');
  assert.deepEqual(docs.calls.list.slice(-1), [1]);
  assert.deepEqual(readerRows(h), ['Note 6', 'Note 7', 'Note 8']);
  assert.equal(container(h, 'menu-count').content.trim(), '9-11 of 11');
});

test('Reader: a document opens on the page holding its saved place, and opening a new one marks it opened', async () => {
  const docs = readerFixture();
  const h = await readerHarness(docs);
  const handbook = docs.texts['doc-handbook'];
  const pages = nativeDocPages(handbook);
  const at = readerModuleExports.pageForPosition(handbook, handbook, pages, docs.items[1].position);
  assert.ok(at > 0 && at < pages.length - 1, 'a page in the middle');
  await h.pickRow(2);
  assert.equal(container(h, 'body').content, pages[at].text);
  assert.match(container(h, 'body').content, /Paragraph 30\./);
  assert.match(container(h, 'hint').content, new RegExp(`Pg${at + 1}/${pages.length}$`));
  assert.deepEqual(docs.calls.position, [], 'an opened document saves nothing on open');
  // No turn backgrounds: the menu's Background stays, but the page is a document, not a chat.
  assert.ok(h.pages.at(-1).menuObject.menuItems.some(({ itemName }) => /^Background: /.test(itemName)));
  // A document never opened: its place (the start) is saved at once, which marks it opened.
  await h.back();
  await h.pickRow(1);
  assert.match(container(h, 'body').content, /^Keeping a field journal/);
  assert.deepEqual(docs.calls.position, [['doc-journal', 0]]);
  // Back on the list it reads '-' (the bridge's answer after the save).
  await h.back();
  assert.equal(container(h, 'menu-cursor').content.split('\n')[1].slice(1), '-');
});

test('Reader: the same saved place opens on its page in a pixel font (Terminus)', async () => {
  const docs = readerFixture();
  const h = await readerHarness(docs, { storage: { 'reader-text': 'terminus', 'reader-font': 'terminus' } });
  const handbook = docs.texts['doc-handbook'];
  const shown = fineExports.fitMarkdownTables(handbook, fineExports.pixelTableFit('terminus'));
  const { textWidth, rows } = fineExports.fineLayout('terminus');
  const pages = textExports.readerPages(shown, fineExports.fineMeasure('terminus'), textWidth, rows, Infinity)
    .map(page => ({ ...page, userTurns: page.userTurns.map(() => 0) }));
  const at = readerModuleExports.pageForPosition(handbook, shown, pages, docs.items[1].position);
  assert.notEqual(at, readerModuleExports.pageForPosition(handbook, handbook, nativeDocPages(handbook), docs.items[1].position), 'a different page number than native');
  await h.pickRow(2);
  // The tiles drawn are that page with the page counter, no turn background (Dim replies -> None), and
  // the PDF's engine on the left of the status row (2026-11-30).
  const expected = fineExports.renderFineScreen(pages[at], 'terminus', { left: 'Text layer (local)', right: `Pg${at + 1}/${pages.length}` }, 15, 'none', true);
  assert.equal(JSON.stringify(sentFineTiles(h)), JSON.stringify(expected));
  // A page turn saves the next page's first character after the pause; leaving saves nothing more.
  await h.scroll('down');
  assert.deepEqual(docs.calls.position, [], 'not saved before the pause');
  await h.debounce();
  assert.deepEqual(docs.calls.position, [['doc-handbook', readerModuleExports.positionOfPage(handbook, shown, pages, at + 1)]]);
  await h.back();
  assert.equal(docs.calls.position.length, 1);
});

test('Reader: page turns save the place once after a pause; leaving saves a pending place at once', async () => {
  const docs = readerFixture();
  const h = await readerHarness(docs);
  const handbook = docs.texts['doc-handbook'];
  const pages = nativeDocPages(handbook);
  const at = readerModuleExports.pageForPosition(handbook, handbook, pages, docs.items[1].position);
  await h.pickRow(2);
  await h.scroll('down');
  await h.scroll('down');
  await h.scroll('up');
  assert.deepEqual(docs.calls.position, []);
  const saves = [...h.timeouts.values()].filter(({ delay }) => delay === readerModuleExports.POSITION_SAVE_MS);
  assert.equal(saves.length, 1, 'one pending save for three turns');
  await h.debounce();
  assert.deepEqual(docs.calls.position, [['doc-handbook', readerModuleExports.positionOfPage(handbook, handbook, pages, at + 1)]]);
  // A turn, then straight back to the list: saved without waiting.
  await h.scroll('down');
  await h.back();
  assert.deepEqual(docs.calls.position.at(-1), ['doc-handbook', readerModuleExports.positionOfPage(handbook, handbook, pages, at + 2)]);
  // Reopened, it is on that page.
  await h.pickRow(2);
  assert.equal(container(h, 'body').content, pages[at + 2].text);
});

// 2026-11-30: one 'Convert…' row (the per-engine rows with '(local)' and '(cloud)' were too wide for the
// glasses menu: 'Convert with Claude (cloud)' 234 px of 210); it opens the choice page.
test('Reader navigation opens contents, goes to a physical page, returns, bookmarks and runs Find', async () => {
  const docs = readerFixture();
  const id = 'doc-handbook';
  const text = docs.texts[id];
  const second = text.indexOf('## Section 22\n');
  const third = text.indexOf('## Section 45\n');
  const structure = { pages: [0, second, third], contents: [
    { title: 'Trail handbook', level: 1, offset: 0 }, { title: 'Lower trail', level: 2, offset: second },
    { title: 'Upper trail', level: 2, offset: third },
  ], contentsSource: 'printed', links: [{ offset: second, title: 'Upper trail link', target: third }] };
  let bookmarks = [];
  const read = docs.reader.doc;
  docs.reader.doc = async key => ({ ...await read(key), ...(key === id && { structure }) });
  docs.reader.bookmarks = async () => ({ items: bookmarks });
  docs.reader.changeBookmark = async (book, change) => {
    assert.equal(book, id);
    assert.equal(change.action, 'add');
    bookmarks = [{ id: 'bookmark-1', label: 'Section 45', offset: change.offset }];
    return { items: bookmarks };
  };
  docs.reader.find = async (book, query) => {
    assert.equal(book, id);
    assert.equal(query, 'trail');
    return { items: [{ offset: second, page: 2, snippet: 'Lower trail' }, { offset: third, page: 3, snippet: 'Upper trail' }], hasMore: false };
  };
  const h = await readerHarness(docs);
  await h.pickRow(2);
  const original = container(h, 'body').content;
  await h.menu(1180);
  assert.match(container(h, 'body').content, /Contents · Printed/);
  assert.match(container(h, 'body').content, /✓ Lower trail/);
  await h.pickRow(1);
  assert.match(container(h, 'body').content, /Upper trail link/);
  await h.pickRow(0);
  assert.match(container(h, 'hint').content, /3\/3.*%/);
  await h.menu(1184);
  assert.equal(container(h, 'body').content, original);
  await h.menu(1181);
  await h.pickRow(4); // Select the digit 3, then submit it.
  await h.pickRow(0);
  assert.match(container(h, 'hint').content, /3\/3.*%/);
  await h.menu(1182);
  await h.pickRow(0);
  assert.equal(bookmarks[0].offset, third);
  assert.match(container(h, 'body').content, /Section 45/);
  await h.pickRow(1);
  await h.key('f', { ctrlKey: true });
  await type(h, 'trail');
  await h.key('Enter');
  assert.match(container(h, 'body').content, /Page 2 · Lower trail/);
  await h.pickRow(0);
  assert.match(container(h, 'hint').content, /2\/3.*%/);
  await h.key('F3');
  assert.match(container(h, 'hint').content, /3\/3.*%/);
  const menu = h.pages.at(-1).menuObject.menuItems;
  assert.ok(menu.length <= 10 && menu.every(item => Buffer.byteLength(item.itemName) <= 32));
  await h.debounce();
  assert.deepEqual(docs.calls.position.at(-1), [id, third]);
});

test('Reader shows the empty contents notice and still offers physical page jumps', async () => {
  const docs = readerFixture();
  const second = docs.texts['doc-handbook'].indexOf('## Section 45\n');
  const read = docs.reader.doc;
  docs.reader.doc = async id => ({ ...await read(id), structure: { pages: [0, second], contents: [], links: [], contentsSource: 'headings' } });
  const h = await readerHarness(docs);
  await h.pickRow(2);
  await h.menu(1180);
  assert.match(container(h, 'body').content, /No contents in this document/);
  await h.tap();
  await h.menu(1181);
  await h.pickRow(3); // Enter page 2.
  await h.pickRow(0);
  assert.match(container(h, 'hint').content, /2\/2/);
});

test('Reader voice input keeps its tap-to-finish control when a caption arrives', async () => {
  const docs = readerFixture();
  const text = docs.texts['doc-handbook'], second = text.indexOf('## Section 45\n');
  const read = docs.reader.doc;
  docs.reader.doc = async id => ({ ...await read(id), structure: { pages: [0, second], contents: [], links: [] } });
  docs.reader.find = async (id, query) => {
    assert.equal(id, 'doc-handbook');
    assert.equal(query, 'upper trail');
    return { items: [{ offset: second, page: 2, snippet: 'Upper trail' }], hasMore: false };
  };
  const h = await readerHarness(docs, { options: { capabilities: { voice: true, modules: ['coding', 'reader'] } } });
  await h.pickRow(2);
  await h.menu(1181);
  await h.pickRow(1);
  h.api.transcribe = async () => ({ text: 'two' });
  h.audio();
  const timer = [...h.intervalDelays].find(([, delay]) => delay === 1500)?.[0];
  assert.ok(timer);
  h.timers.get(timer)(); await h.flush();
  assert.equal(voiceBody(h), 'two');
  await h.tap();
  assert.match(container(h, 'hint').content, /2\/2/);
  await h.menu(1183);
  await h.pickRow(0);
  h.api.transcribe = async () => ({ text: 'upper trail' });
  h.audio(); await h.tap();
  assert.match(container(h, 'body').content, /Page 2 · Upper trail/);
});

test('Reader menu: Font, Background, Extra dimming, then Convert… for a PDF with another engine offered, then Delete', async () => {
  const labels = h => Array.from(h.pages.at(-1).menuObject.menuItems, item => item.itemName);
  const ids = h => Array.from(h.pages.at(-1).menuObject.menuItems, item => item.itemID);
  const docs = readerFixture({ engines: { text: true, marker: true, claude: true, codex: false } });
  const h = await readerHarness(docs);
  await h.pickRow(2); // the handbook: a PDF made from its text layer
  assert.deepEqual(labels(h).slice(3), ['Convert…', 'Delete', 'Keys and voice commands']);
  assert.deepEqual(ids(h).slice(3), [1110, 1114, 1099]);
  assert.match(labels(h)[0], /^Font: /);
  await h.back();
  await h.pickRow(1); // an article: Delete only
  assert.deepEqual(labels(h).slice(3), ['Delete', 'Keys and voice commands']);
  await h.back();
  await h.pickRow(3); // a failed scan: its reason as the text, Convert… offered
  assert.match(container(h, 'body').content, /^Not converted: scanned PDF: no text layer$/);
  assert.deepEqual(labels(h).slice(3), ['Convert…', 'Delete', 'Keys and voice commands']);
  // Codex offered, Marker not: the bridge's engines decide.
  const other = readerFixture({ engines: { text: true, marker: false, claude: false, codex: true } });
  const h2 = await readerHarness(other);
  await h2.pickRow(2);
  assert.deepEqual(labels(h2).slice(3), ['Convert…', 'Delete', 'Keys and voice commands']);
  // A bridge without readerEngines: the text layer only (here the current engine), so Delete alone.
  const old = readerFixture({ engines: null });
  const h3 = await readerHarness(old);
  await h3.pickRow(2);
  assert.deepEqual(labels(h3).slice(3), ['Delete', 'Keys and voice commands']);
});

// The choice page (coordinator, 2026-11-30: 'One Convert… row opening the choice page ..., the current
// engine left out, local/cloud said on each row, no second confirmation. Keep the cursor on the first
// local engine when the page opens, so a stray click never sends a PDF to the cloud.')
const choiceRows = h => container(h, 'body').content.split('\n');
test('Reader Convert…: the choice page says local or cloud on each row, the cursor on the first local engine; a click converts at once and the document opens when ready', async () => {
  const docs = readerFixture({ engines: { text: true, marker: true, claude: true, codex: true } });
  const h = await readerHarness(docs);
  await h.pickRow(2);
  await h.menu(1110); // Convert…
  assert.deepEqual(choiceRows(h), ['Trail handbook', 'Made with Text layer (local)', 'Convert this PDF with:', '',
    '> Marker · local, free', '  Claude · cloud: Anthropic', '  Codex · cloud: OpenAI']);
  // A stray click: the local engine. Double-click instead goes back to the document, nothing sent.
  await h.back();
  assert.ok(readerOpen(h), 'double-click returns to the document');
  assert.deepEqual(docs.calls.convert, []);
  // Claude: swipe down once, click. No second page: the row says where the PDF goes.
  await h.menu(1110);
  await h.scroll('down');
  await h.tap();
  await h.flush();
  assert.deepEqual(docs.calls.convert, [['doc-handbook', 'claude']]);
  // The converting page names the engine; it opens the document once ready (read every 2 s).
  assert.equal(container(h, 'head').content, 'Trail handbook');
  assert.match(container(h, 'body').content, /^Converting with Claude \(cloud\)… This document opens when it is ready\./);
  assert.ok([...h.timeouts.values()].some(({ delay }) => delay === 2000));
  Object.assign(docs.items[1], { status: 'ready', engine: 'claude', convertingWith: undefined });
  await h.debounce();
  await h.flush();
  assert.ok(readerOpen(h), 'the document is open again');
  assert.equal(container(h, 'voice').content, 'Claude (cloud)', 'its status row names the new engine');
  // Marker: the first row, a click at once.
  await h.menu(1110);
  assert.equal(choiceRows(h)[1], 'Made with Claude (cloud)');
  assert.equal(choiceRows(h)[4], '> Marker · local, free');
  await h.tap();
  await h.flush();
  assert.deepEqual(docs.calls.convert.at(-1), ['doc-handbook', 'marker']);
  assert.match(container(h, 'body').content, /^Converting with Marker \(local\)…/);
  // Delete (the menu row) asks Yes/No, cursor on No; the folder file's Recycle Bin is named; only Yes
  // deletes (an older bridge without readerDelete: through Remove).
  docs.items[1].status = 'ready';
  await h.back();
  await h.debounce();
  await h.pickRow(2);
  await h.menu(1114);
  assert.deepEqual(container(h, 'body').content.split('\n'),
    ['Delete this document?', 'Trail handbook', "The file goes to the PC's Recycle Bin.", '', '  Yes, delete', '> No']);
  assert.deepEqual(docs.calls.remove, []);
  await h.scroll('up');
  await h.tap();
  await h.flush();
  assert.deepEqual(docs.calls.remove, ['doc-handbook']);
  assert.ok(!readerRows(h).includes('Trail handbook'), 'gone from the list');
});

// The method in the list's right column (Eugene, 2026-11-30: '[pdf|maker|time] or [pdf|claude|time] ... so
// the user knows which method made this transcription'; 'don't show the time on the native text menu, only
// in the smaller non-native text menus'). Native: '[PDF|Text]', '[Web|Wayback]'; Terminus: the full labels,
// checked against the label drawn alone (fine-text.ts fineListBase) in the right column's strip of each row.
function rightLabelDrawn(h, font, screenRow, label) {
  const L = fineExports.fineListLayout(font);
  const width = fineExports.fineCells(label, font) * fineExports.unitOf(font);
  const reference = fineExports.fineListBase({ rows: [{ title: '', right: label }] }, font);
  const screen = listScreen(h);
  for (let y = 0; y < L.line; y++) for (let x = L.right - width - 2; x < L.right; x++) {
    if (screen[(L.top + screenRow * L.line + y) * 576 + x] !== reference[(L.top + y) * 576 + x]) return false;
  }
  return true;
}
test('Reader list column: the method in Native without the time, in a pixel menu font with it', async () => {
  const fixture = () => {
    const docs = readerFixture();
    const date = new Date(2026, 8, 21, 12).getTime(); // '21/09/2026' in any time zone
    Object.assign(docs.items[0], { engine: 'archive', addedAt: date });
    Object.assign(docs.items[1], { engine: 'claude', addedAt: date - 1 });
    return docs;
  };
  const native = await readerHarness(fixture());
  assert.deepEqual(container(native, 'menu-right').content.split('\n').slice(0, 3).map(row => row.trim()), ['[Web|Wayback]', '[PDF|Claude]', '[PDF|Failed]']);
  const h = await readerHarness(fixture(), { storage: { 'list-text': 'terminus' } });
  assert.ok(rightLabelDrawn(h, 'terminus', 1, '[Web|Wayback|21/09/2026]'), 'row 1: the full label');
  assert.ok(rightLabelDrawn(h, 'terminus', 2, '[PDF|Claude|21/09/2026]'), 'row 2: the full label');
  assert.ok(rightLabelDrawn(h, 'terminus', 3, '[PDF|Failed]'));
  assert.equal(rightLabelDrawn(h, 'terminus', 2, '[PDF|Claude]'), false, 'not the native label');
});

test('Reader on the phone: a link alone adds a link, anything else text; the glasses list is read again', async () => {
  const docs = readerFixture();
  const h = await readerHarness(docs);
  const reads = docs.calls.list.length;
  assert.equal(await h.phone().addToReader('  https://example.test/article  '), 'doc-new');
  assert.deepEqual({ ...docs.calls.add.at(-1) }, { url: 'https://example.test/article' });
  await h.flush();
  assert.ok(docs.calls.list.length > reads, 'the Reader list on the glasses was read again');
  await h.phone().addToReader('Packing list\n- Notebook\n- Pencil');
  assert.deepEqual({ ...docs.calls.add.at(-1) }, { text: 'Packing list\n- Notebook\n- Pencil', title: 'Packing list' });
  await assert.rejects(h.phone().addToReader('http://example.test/a'), /Links must start with https:\/\//);
  await assert.rejects(h.phone().addToReader('   '), /Paste a link or some text first\./);
  assert.equal(docs.calls.add.length, 2, 'nothing sent for refused input');
  // The phone's Convert and Delete go through the same calls; the glasses' list follows.
  const pdf = docs.items[1];
  await h.phone().convertDocument(pdf, 'marker');
  assert.deepEqual(docs.calls.convert.at(-1), ['doc-handbook', 'marker']);
  await assert.rejects(h.phone().convertDocument(pdf, 'codex'), /not available/, 'an engine the bridge does not offer');
  assert.deepEqual([...h.phone().readerChoices({ ...pdf, status: 'ready' })], ['marker', 'claude']);
  await h.phone().deleteDocument(docs.items[0]);
  assert.deepEqual(docs.calls.remove, ['doc-journal'], 'a bridge without readerDelete: Remove');
});

// ---- Reader links: Fetch again and Save to Wayback (2026-11-30) ----
// Eugene's New York Times gift links failed ('site refused the fetch, no archive copy'). Two link
// documents on top of the fixture: a failed one with no text and a failed one with a paywall teaser.
function linkFixture(options = {}) {
  const docs = readerFixture({ archive: true, ...options });
  const now = Date.now();
  docs.items.unshift(
    { id: 'doc-refused', title: 'Harbour opening times', kind: 'article', source: 'link', addedAt: now, status: 'failed', engine: null,
      opened: false, position: 0, length: 0, error: 'site refused the fetch, no archive copy' },
    { id: 'doc-teaser', title: 'Harbour notes', kind: 'article', source: 'link', addedAt: now - 1000, status: 'failed', engine: 'readability',
      opened: false, position: 0, length: 43, error: 'paywalled, no archive copy' });
  docs.texts['doc-refused'] = '';
  docs.texts['doc-teaser'] = 'The first lines of a story, then a paywall.';
  return docs;
}
const menuLabels = h => Array.from(h.pages.at(-1).menuObject.menuItems, item => item.itemName);

test('Reader links: the document menu offers Fetch again for a link, Save to Wayback… only when it failed, and neither from an older bridge', async () => {
  const docs = linkFixture();
  const h = await readerHarness(docs);
  await h.pickRow(2); // the failed link with a teaser opens as a document
  assert.match(container(h, 'body').content, /^The first lines of a story, then a paywall\.$/);
  assert.deepEqual(menuLabels(h).slice(3), ['Fetch again', 'Save to Wayback…', 'Delete', 'Keys and voice commands']);
  await h.back();
  await h.pickRow(3); // a ready link: Fetch again, no Save to Wayback
  assert.deepEqual(menuLabels(h).slice(3), ['Fetch again', 'Delete', 'Keys and voice commands']);
  await h.back();
  await h.pickRow(4); // a folder PDF: no link actions
  assert.deepEqual(menuLabels(h).slice(3), ['Convert…', 'Delete', 'Keys and voice commands']);
  // An older bridge (no readerArchive): no link actions, and a failed link opens on its old note page.
  const old = linkFixture({ archive: false });
  const h2 = await readerHarness(old);
  await h2.pickRow(2);
  assert.deepEqual(menuLabels(h2).slice(3), ['Delete', 'Keys and voice commands']);
  await h2.back();
  await h2.pickRow(1);
  assert.match(container(h2, 'body').content, /^Not converted: site refused the fetch, no archive copy$/);
  assert.deepEqual([...h2.phone().readerLinkActions(old.items[0])], []);
});

test('Reader links: a failed link with no text opens on its reason and the two actions; Fetch again runs at once', async () => {
  const docs = linkFixture();
  const h = await readerHarness(docs);
  await h.pickRow(1);
  assert.deepEqual(container(h, 'body').content.split('\n'),
    ['Harbour opening times', 'Failed: site refused the fetch, no archive copy', '', '> Fetch again', '  Save to Wayback…']);
  assert.deepEqual(docs.calls.doc, [], 'no empty document is opened');
  // A swipe past the last action stays on it; the title and reason rows cannot be picked.
  await h.scroll('down');
  await h.scroll('down');
  assert.deepEqual(container(h, 'body').content.split('\n').slice(3), ['  Fetch again', '> Save to Wayback…']);
  await h.scroll('up');
  await h.scroll('up');
  assert.deepEqual(container(h, 'body').content.split('\n').slice(3), ['> Fetch again', '  Save to Wayback…']);
  await h.tap();
  await h.flush();
  assert.deepEqual(docs.calls.refetch, ['doc-refused']);
  assert.deepEqual(docs.calls.archive, []);
  // Back on the Reader list: the document converting, 'Fetching again…' in row 0's count.
  assert.match(container(h, 'head').content, /^\[Reader( \{\d+\})?\]\s+HUD Desk/); // row 0: the button with its unread count
  assert.equal(container(h, 'menu-right').content.split('\n')[0].trim(), '[Web|Converting…]');
  assert.match(container(h, 'menu-count').content, /Fetching again…$/);
  // Double-click on the failed-link page goes back to the list without doing anything.
  docs.items[0].status = 'failed';
  await h.debounce();
  await h.pickRow(1);
  await h.back();
  assert.match(container(h, 'head').content, /^\[Reader( \{\d+\})?\]\s+HUD Desk/); // row 0: the button with its unread count
  assert.equal(docs.calls.refetch.length, 1);
});

test('Reader links: Save to Wayback… asks first and says it publishes the link; click saves, double-click goes back without sending', async () => {
  const docs = linkFixture();
  const h = await readerHarness(docs);
  await h.pickRow(1);
  await h.scroll('down');
  await h.tap(); // Save to Wayback…
  assert.equal(container(h, 'head').content, 'Save to Wayback');
  const note = container(h, 'body').content;
  assert.match(note, /publishes the link on the public Wayback Machine \(web\.archive\.org\)/);
  assert.match(note, /gift code or a share token/);
  assert.match(note, /Tap: save · Double tap: cancel$/);
  assert.deepEqual(docs.calls.archive, [], 'nothing sent before the click');
  await h.back(); // back to the failed-link page, cursor where it was
  assert.deepEqual(container(h, 'body').content.split('\n').slice(3), ['  Fetch again', '> Save to Wayback…']);
  assert.deepEqual(docs.calls.archive, []);
  await h.tap();
  await h.tap(); // confirmed
  await h.flush();
  assert.deepEqual(docs.calls.archive, ['doc-refused']);
  assert.deepEqual(docs.calls.refetch, []);
  assert.match(container(h, 'head').content, /^\[Reader( \{\d+\})?\]\s+HUD Desk/); // row 0: the button with its unread count
  assert.match(container(h, 'menu-count').content, /Saving to Wayback…$/);
  // From the long-press menu of the teaser document: the same page; double-click returns to the
  // document; Fetch again (1115) runs at once.
  await h.pickRow(2);
  await h.menu(1116);
  assert.equal(container(h, 'head').content, 'Save to Wayback');
  await h.back();
  assert.ok(readerOpen(h), 'double-click returns to the document');
  assert.deepEqual(docs.calls.archive, ['doc-refused']);
  await h.menu(1115);
  await h.flush();
  assert.deepEqual(docs.calls.refetch, ['doc-teaser']);
});

test('Reader links on the phone: the same actions per status, through the same calls; Save to Wayback asks first', async () => {
  const docs = linkFixture();
  const h = await readerHarness(docs);
  const [refused, teaser, journal, handbook] = docs.items;
  assert.deepEqual([...h.phone().readerLinkActions(refused)], ['refetch', 'archive']);
  assert.deepEqual([...h.phone().readerLinkActions(journal)], ['refetch']);
  assert.deepEqual([...h.phone().readerLinkActions(handbook)], []);
  assert.deepEqual([...h.phone().readerLinkActions({ ...refused, status: 'converting' })], []);
  await h.phone().linkDocument(teaser, 'archive');
  assert.deepEqual(docs.calls.archive, ['doc-teaser']);
  await h.phone().linkDocument(journal, 'refetch');
  assert.deepEqual(docs.calls.refetch, ['doc-journal']);
  // A ready link has no Save to Wayback: refused without a call.
  await assert.rejects(h.phone().linkDocument({ ...journal, status: 'ready' }, 'archive'), /not done/);
  assert.deepEqual(docs.calls.archive, ['doc-teaser']);
});

test('Reader on the phone: Send to HUD Desk is offered with readerPage and reads the codes for the bridge origin the app uses', async () => {
  const docs = readerFixture({ pages: true });
  const h = await readerHarness(docs);
  assert.equal(h.phone().readerPagesOffered(), true);
  // A bridge before 2026-12-04 sends no setup address: the bookmark's code only. (Spread: the app's objects come
  // from its VM realm.)
  assert.deepEqual({ ...await h.phone().readerBookmarklet(false) }, { code: 'javascript:fixture-1' });
  assert.deepEqual({ ...await h.phone().readerBookmarklet(true) }, { code: 'javascript:fixture-new-2' });
  // The origin is the one this app reaches the bridge at (the harness's base is '').
  assert.deepEqual(docs.calls.bookmarklet, [['get', ''], ['new', '']]);
  // A bridge before it: not offered. An answer that is not a bookmark is refused.
  const old = readerFixture();
  assert.equal((await readerHarness(old)).phone().readerPagesOffered(), false);
  docs.reader.bookmarklet = async () => ({ ok: true, code: 'https://not.a.bookmark' });
  await assert.rejects(h.phone().readerBookmarklet(false), /not done/);
  // The share target's and the extension's setup address (2026-12-04): passed on in its exact shape only.
  const setup = `https://device.example.test:8443/share/#key=${'k'.repeat(32)}`;
  docs.reader.bookmarklet = async () => ({ ok: true, code: 'javascript:fixture', setup });
  assert.deepEqual({ ...await h.phone().readerBookmarklet(false) }, { code: 'javascript:fixture', setup });
  for (const bad of [`${setup}x`, 'https://device.example.test/share/?key=k', 'javascript:alert(1)', 42]) {
    docs.reader.bookmarklet = async () => ({ ok: true, code: 'javascript:fixture', setup: bad });
    assert.deepEqual({ ...await h.phone().readerBookmarklet(false) }, { code: 'javascript:fixture' }, String(bad));
  }
});

// ---- Reader Delete and open from the phone (Eugene, 2026-11-30) ----
// 'delete the articles from g2 using tap and hold both from the reader menu and from the article
// itself. followed by a confirm deletion yes/no screen'; 'click on the article from the even app that
// opened the article on G2'. A hold is the SDK's LONG_PRESS_EVENT (h.press/h.release).
const hold = async h => { h.press(); await h.flush(); h.release(); await h.flush(); };
const pickerRows = h => container(h, 'body').content.split('\n');

test('Reader Delete in a document: a hold asks Yes/No with No first; double-click and No go back; Yes deletes, the list follows with the cursor on the next row', async () => {
  const docs = readerFixture({ deletes: true });
  const h = await readerHarness(docs);
  await h.pickRow(2); // the handbook, a PC folder file
  assert.ok(readerOpen(h));
  await hold(h);
  assert.deepEqual(pickerRows(h), ['Delete this document?', 'Trail handbook', "The file goes to the PC's Recycle Bin.", '', '  Yes, delete', '> No']);
  assert.equal(h.mic.length, 0, 'a hold in a document does not start voice input');
  await h.back(); // double-click: No
  assert.ok(readerOpen(h), 'back in the document');
  await hold(h);
  await h.tap(); // the cursor starts on No
  assert.ok(readerOpen(h));
  assert.deepEqual(docs.calls.delete, [], 'nothing deleted by No');
  await hold(h);
  await h.scroll('down'); // past No: stays
  assert.deepEqual(pickerRows(h).slice(-2), ['  Yes, delete', '> No']);
  await h.scroll('up');
  assert.deepEqual(pickerRows(h).slice(-2), ['> Yes, delete', '  No']);
  await h.tap();
  await h.flush();
  assert.deepEqual(docs.calls.delete, ['doc-handbook']);
  assert.ok(container(h, 'head').content.startsWith('[Reader'));
  assert.deepEqual(readerRows(h).slice(0, 2), ['Field journal', 'Station logbook']);
  assert.equal(cursorRow(h), 2, 'the cursor on the next document, now in the deleted one\'s row');
  assert.match(container(h, 'menu-count').content, /Deleted$/);
  // A failed link's reason page: a hold deletes too.
  const links = linkFixture({ deletes: true });
  const h2 = await readerHarness(links);
  await h2.pickRow(1);
  await hold(h2);
  assert.deepEqual(pickerRows(h2), ['Delete this document?', 'Harbour opening times', '', '  Yes, delete', '> No']);
  await h2.back();
  assert.equal(pickerRows(h2)[1], 'Failed: site refused the fetch, no archive copy', 'No goes back to the reason page');
});

test('Del on Reader asks about the selected row and the open document, with No first', async () => {
  const docs = readerFixture({ deletes: true });
  const h = await readerHarness(docs);
  await h.key('Delete');
  assert.match(headText(h), /^\[Reader/, 'row 0 offers no delete');
  await h.key('ArrowDown');
  await h.key('Delete');
  assert.deepEqual(pickerRows(h).slice(0, 2), ['Delete this document?', 'Field journal']);
  assert.equal(pickerRows(h).at(-1), '> No');
  await h.key('Enter');
  assert.deepEqual(docs.calls.delete, []);
  await h.key('Enter');
  assert.ok(readerOpen(h));
  await h.key('Delete');
  assert.equal(pickerRows(h).at(-1), '> No');
  await h.key('ArrowUp');
  await h.key('Enter');
  assert.deepEqual(docs.calls.delete, ['doc-journal']);
  assert.match(headText(h), /^\[Reader/);
});

test('Del on AI Chat uses the existing confirmation from the list and an open chat', async () => {
  const ai = fakeAi([chatRecord({ id: 'trail', title: 'Trail plan', item: null })]);
  const h = await moduleHarness({ capabilities: aiCaps, storage: { module: 'ai' }, ai: ai.api });
  await h.key('ArrowDown');
  await h.key('ArrowDown');
  await h.key('Delete');
  assert.deepEqual(pickerRows(h), ['Delete this AI chat?', 'Trail plan', '', '  Yes, delete', '> No']);
  await h.key('Enter');
  assert.ok(ai.chats.length);
  await h.key('Enter');
  assert.ok(readerOpen(h));
  await h.key('Delete');
  assert.equal(pickerRows(h).at(-1), '> No');
  await h.key('Enter');
  assert.ok(readerOpen(h), 'No returns to the open chat');
  await h.key('Delete');
  await h.key('ArrowUp');
  await h.key('Enter');
  assert.deepEqual(ai.calls.filter(call => call[0] === 'delete'), [['delete', 'trail']]);
  assert.match(headText(h), /^\[AI Chat/);
});

test('phone swipe hides the same Reader and AI Chat rows on the glasses and Undo restores them', async () => {
  const docs = readerFixture({ deletes: true });
  const ai = fakeAi([chatRecord({ id: 'trail', title: 'Trail plan' }), chatRecord({ id: 'camp', title: 'Camp plan' })]);
  const reader = await readerHarness(docs);
  const chat = await moduleHarness({ capabilities: aiCaps, storage: { module: 'ai' }, ai: ai.api });
  for (const [h, list, id, title] of [[reader, 'reader', 'doc-journal', 'Field journal'], [chat, 'ai', 'trail', 'Trail plan']]) {
    assert.ok(readerRows(h).includes(title));
    h.pendingDeletes.add(list + ':' + id);
    h.phone().swipeDeleteChanged(list, true);
    await h.flush();
    assert.ok(!readerRows(h).includes(title));
    h.pendingDeletes.clear();
    h.phone().swipeDeleteChanged(list, true);
    await h.flush();
    assert.ok(readerRows(h).includes(title));
  }
  assert.deepEqual(docs.calls.delete, []);
  assert.equal(ai.chats.length, 2);
});

test('Del leaves Messaging and Coding lists and open items alone', async () => {
  for (const h of [await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat' }, chat: chatFixture().chat }),
    await harness()]) {
    const before = h.pages.length;
    await h.key('Delete');
    assert.equal(h.pages.length, before);
    await h.key('ArrowDown');
    await h.key('Enter');
    const opened = h.pages.length;
    assert.ok(opened > before);
    await h.key('Delete');
    assert.equal(h.pages.length, opened);
  }
});

test('Reader Delete from the list: a hold on a row, or Delete in the long-press menu, asks about the document under the cursor', async () => {
  const docs = readerFixture({ deletes: true });
  const h = await readerHarness(docs);
  while (cursorRow(h) !== 1) await h.scroll(cursorRow(h) > 1 ? 'up' : 'down');
  await hold(h);
  assert.deepEqual(pickerRows(h), ['Delete this document?', 'Field journal', '', '  Yes, delete', '> No'], 'a link: no Recycle Bin row');
  await h.tap(); // No
  assert.ok(container(h, 'head').content.startsWith('[Reader'));
  assert.equal(cursorRow(h), 1, 'the cursor where it was');
  await h.scroll('down');
  assert.equal(h.pages.at(-1).menuObject.menuItems.find(item => item.itemID === 1117)?.itemName, 'Delete');
  await h.menu(1117);
  assert.equal(pickerRows(h)[1], 'Trail handbook');
  await h.scroll('up');
  await h.tap();
  await h.flush();
  assert.deepEqual(docs.calls.delete, ['doc-handbook']);
  assert.equal(readerRows(h)[1], 'Station logbook');
  assert.equal(cursorRow(h), 2);
  // On row 0 (the module row) a hold asks nothing.
  while (cursorRow(h) > 0) await h.scroll('up');
  await hold(h);
  assert.ok(container(h, 'head').content.startsWith('[Reader'));
  // An older bridge (no readerDelete): the same screens, through Remove.
  const old = readerFixture();
  const h3 = await readerHarness(old);
  while (cursorRow(h3) !== 1) await h3.scroll(cursorRow(h3) > 1 ? 'up' : 'down');
  await hold(h3);
  await h3.scroll('up');
  await h3.tap();
  await h3.flush();
  assert.deepEqual([old.calls.delete, old.calls.remove], [[], ['doc-journal']]);
});

test('Reader on the phone: a tap on a title opens it on the glasses at its saved place, switching to the Reader; a failed link opens on its reason', async () => {
  const docs = linkFixture({ deletes: true });
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'reader'], readerEngines: docs.engines, readerArchive: true, readerDelete: true }, reader: docs.reader });
  assert.ok(container(h, 'head').content.startsWith('[Coding'));
  const handbook = docs.items.find(item => item.id === 'doc-handbook');
  await h.phone().openOnGlasses(handbook);
  await h.flush();
  assert.ok(readerOpen(h));
  const text = docs.texts['doc-handbook'];
  const pages = nativeDocPages(text);
  assert.equal(container(h, 'body').content, pages[readerModuleExports.pageForPosition(text, text, pages, handbook.position)].text);
  assert.equal(h.storage.get('module'), 'reader');
  await h.back();
  assert.ok(container(h, 'head').content.startsWith('[Reader'), 'back on the Reader list');
  await h.phone().openOnGlasses(docs.items[0]);
  await h.flush();
  assert.equal(pickerRows(h)[1], 'Failed: site refused the fetch, no archive copy');
  // Delete from the phone goes through the bridge's delete; the glasses list follows.
  await h.back();
  await h.phone().deleteDocument(docs.items[0]);
  await h.flush();
  assert.deepEqual(docs.calls.delete, ['doc-refused']);
  assert.equal(readerRows(h).includes('Harbour opening times'), false);
});

test('Reader list: read again every 20 s (3 s while converting); a new document on top keeps the cursor on the same document; Refresh reads at once', async () => {
  const docs = readerFixture();
  const h = await readerHarness(docs);
  while (cursorRow(h) !== 2) await h.scroll(cursorRow(h) > 2 ? 'up' : 'down');
  assert.equal(readerRows(h)[1], 'Trail handbook');
  assert.ok([...h.timeouts.values()].some(({ delay }) => delay === 20000), 'the poll');
  docs.items.unshift({ id: 'doc-new', title: 'Harbour opening times', kind: 'article', source: 'link', addedAt: Date.now(), status: 'ready',
    engine: 'browser', opened: false, position: 0, length: 10 });
  docs.texts['doc-new'] = 'New text.';
  const reads = docs.calls.list.length;
  await h.debounce();
  assert.equal(docs.calls.list.length, reads + 1);
  assert.deepEqual(readerRows(h).slice(0, 3), ['Harbour opening times', 'Field journal', 'Trail handbook']);
  assert.equal(cursorRow(h), 3, 'still on Trail handbook');
  await h.menu(1001);
  assert.equal(docs.calls.list.length, reads + 2, 'Refresh reads at once');
});

const menuRowsOf = h => Array.from(h.pages.at(-1).menuObject?.menuItems ?? [], item => [item.itemID, item.itemName]);
// Versions (Eugene, 2026-11-30: "the new transcription should not overwrite the old one it should just
// add to the list of transcriptions").
test('Reader Convert… on a converted PDF: the new version opens when ready; the old one stays in the list; Delete says the PC file stays', async () => {
  const docs = readerFixture({ versions: true, deletes: true });
  const h = await readerHarness(docs);
  await h.pickRow(2); // the handbook, made by the text layer
  await h.menu(1110);
  await h.tap(); // Marker, the first row
  await h.flush();
  assert.deepEqual(docs.calls.convert, [['doc-handbook', 'marker']]);
  const version = docs.items[0];
  assert.equal(version.id, 'doc-handbook-v1');
  assert.match(container(h, 'body').content, /^Converting with Marker \(local\)…/);
  docs.texts[version.id] = 'Marker transcription of the trail handbook.';
  Object.assign(version, { status: 'ready', engine: 'marker', length: 44, convertingWith: undefined });
  await h.debounce();
  await h.flush();
  assert.ok(readerOpen(h));
  assert.equal(container(h, 'body').content, 'Marker transcription of the trail handbook.', 'the new version, not the old text');
  assert.equal(container(h, 'voice').content, 'Marker (local)');
  await h.back();
  // Both in the list, newest first, the same title; Native shows each one's method.
  assert.deepEqual(readerRows(h).slice(0, 3), ['Trail handbook', 'Field journal', 'Trail handbook']);
  assert.deepEqual(container(h, 'menu-right').content.split('\n').map(row => row.trim()).filter((_, i) => i === 0 || i === 2), ['[PDF|Marker]', '[PDF|Text]']);
  // Delete on a version of a PC folder file: the file stays for the other version.
  await h.pickRow(1);
  await h.menu(1114);
  assert.deepEqual(container(h, 'body').content.split('\n').slice(0, 3), ['Delete this document?', 'Trail handbook', 'The PC file stays for the other versions.']);
});

test('Reader Convert… on a waiting PDF converts it in place (the same id)', async () => {
  const docs = waitingFixture({ versions: true });
  const h = await readerHarness(docs);
  await h.pickRow(1);
  await h.tap();
  await h.flush();
  assert.deepEqual(docs.calls.convert, [['doc-wait', 'marker']]);
  assert.equal(docs.items.filter(item => item.title === 'Ferry timetable').length, 1, 'no second document');
});

test('Reader Convert… with no local engine left: a Cancel row first holds the cursor, so a click sends nothing', async () => {
  const docs = readerFixture({ engines: { text: true, marker: false, claude: true, codex: true } });
  const h = await readerHarness(docs);
  await h.pickRow(2); // made with the text layer; Marker is not on the PC
  await h.menu(1110);
  assert.deepEqual(choiceRows(h).slice(-3), ['> Cancel', '  Claude · cloud: Anthropic', '  Codex · cloud: OpenAI']);
  await h.tap();
  await h.flush();
  assert.deepEqual(docs.calls.convert, []);
  assert.ok(readerOpen(h), 'Cancel goes back to the document');
});

// 'Ask each time' (Eugene, 2026-11-30: "give the user the option to choose instead of just doing it.
// Some people might not want to pay tokens"): the bridge leaves a new PDF waiting.
function waitingFixture(options = {}) {
  const docs = readerFixture({ engines: { text: true, marker: true, claude: true, codex: true }, pdfSettings: ['local', 'text', 'ask', 'claude', 'codex'], setting: 'ask', ...options });
  docs.items.unshift({ id: 'doc-wait', title: 'Ferry timetable', kind: 'pdf', source: 'chat', addedAt: Date.now(), status: 'waiting', engine: null,
    opened: false, position: 0, length: 0 });
  docs.texts['doc-wait'] = '# Ferry timetable\n\nDepartures every hour from the north pier.';
  return docs;
}
test('Reader Ask each time: a waiting PDF reads Waiting; opening it shows every engine, local first; double-click leaves it waiting; Claude converts at once and it opens when ready', async () => {
  const docs = waitingFixture();
  const h = await readerHarness(docs);
  assert.equal(readerRows(h)[0], 'Ferry timetable');
  assert.equal(container(h, 'menu-right').content.split('\n')[0].trim(), '[PDF|Waiting]');
  await h.pickRow(1);
  assert.deepEqual(choiceRows(h), ['Ferry timetable', 'Waiting for a choice', 'Convert this PDF with:', '',
    '> Marker · local, free', '  Text layer · local, free', '  Claude · cloud: Anthropic', '  Codex · cloud: OpenAI']);
  assert.deepEqual(docs.calls.doc, [], 'nothing to read yet');
  // Double-click: back to the list, still waiting.
  await h.back();
  assert.ok(container(h, 'head').content.startsWith('[Reader'));
  assert.deepEqual(docs.calls.convert, []);
  assert.equal(docs.items[0].status, 'waiting');
  // Claude: two swipes down, then a click; no second confirmation.
  await h.pickRow(1);
  await h.scroll('down');
  await h.scroll('down');
  await h.tap();
  await h.flush();
  assert.deepEqual(docs.calls.convert, [['doc-wait', 'claude']]);
  assert.match(container(h, 'body').content, /^Converting with Claude \(cloud\)…/);
  docs.items[0].processing = { engine: 'claude', model: 'claude-opus-5-5', modelLabel: 'Opus 5.5' };
  await h.debounce();
  assert.match(container(h, 'body').content, /^Converting with Opus 5\.5 · cloud…/);
  Object.assign(docs.items[0], { status: 'ready', engine: 'claude', length: 60, convertingWith: undefined });
  await h.debounce();
  await h.flush();
  assert.ok(readerOpen(h));
  assert.match(container(h, 'body').content, /Departures every hour/);
  assert.equal(container(h, 'voice').content, 'Claude (cloud)');
});

test('Reader Ask each time: a waiting PDF whose cloud engine is missing says why; a hold deletes; the phone opens it on the choice page', async () => {
  const docs = waitingFixture({ deletes: true });
  docs.items[0].error = 'Claude Code is not available';
  const h = await readerHarness(docs);
  await h.pickRow(1);
  // The reason wraps at the picker's 48 bytes a row (two state rows at most).
  assert.deepEqual(choiceRows(h).slice(1, 4), ['Waiting for a choice: Claude Code is not', 'available', 'Convert this PDF with:']);
  h.press();
  await h.flush();
  assert.equal(choiceRows(h)[0], 'Delete this document?');
  await h.back();
  assert.equal(choiceRows(h)[1], 'Waiting for a choice: Claude Code is not', 'No goes back to the choice page');
  await h.back();
  // From the phone: a tap on the title opens the choice page on the glasses.
  await h.phone().openOnGlasses(docs.items[0]);
  await h.flush();
  assert.equal(choiceRows(h)[3], 'Convert this PDF with:');
});

test('Chat PDFs under Ask each time: the added PDF opens on the choice page instead of converting', async () => {
  const { chat, messages } = chatFixture();
  Object.assign(messages[0], { id: 'latest', pdfs: [{ name: 'Harbour report.pdf' }] });
  const docs = readerFixture({ files: true, pdfSettings: ['local', 'text', 'ask'], setting: 'ask' });
  chat.pdf = async () => {
    docs.items.unshift({ id: 'doc-chat', title: 'Harbour report', kind: 'pdf', source: 'chat', addedAt: Date.now(), status: 'waiting',
      engine: null, opened: false, position: 0, length: 0 });
    return { ok: true, id: 'doc-chat', status: 'waiting', title: 'Harbour report' };
  };
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat', 'reader'], readerEngines: docs.engines, readerFiles: true, readerPdfEngines: ['local', 'text', 'ask'] },
    storage: { module: 'chat' }, chat, reader: docs.reader });
  await h.pickRow(2);
  await h.menu(1118);
  await h.flush();
  assert.equal(h.storage.get('module'), 'reader');
  assert.deepEqual(choiceRows(h), ['Harbour report', 'Waiting for a choice', 'Convert this PDF with:', '',
    '> Marker · local, free', '  Text layer · local, free', '  Claude · cloud: Anthropic']);
  assert.deepEqual(docs.calls.convert, []);
});

// The 'PDF conversion' setting on the glasses (2026-11-30): the Reader list's menu shows it and opens its
// picker; the phone's Settings tab shows and changes the same bridge setting.
test('Reader PDF setting: PDFs: <setting> in the list menu; Ask saves at once; Claude shows what it sends first; an older bridge has no row', async () => {
  const docs = readerFixture({ engines: { text: true, marker: true, claude: true, codex: false }, pdfSettings: ['local', 'text', 'ask', 'claude'] });
  const h = await readerHarness(docs);
  await h.flush();
  assert.deepEqual(menuRowsOf(h).find(([id]) => id === 1119), [1119, 'PDFs: Local']);
  await h.menu(1119);
  assert.deepEqual(choiceRows(h), ['PDF conversion', '', '> Local: Marker, else text layer ✓', '  Text layer only', '  Ask each time', '  Claude · cloud: Anthropic']);
  // Ask: saved at once, back on the list with 'Saved' in row 0 and the new menu row.
  await h.scroll('down');
  await h.scroll('down');
  await h.tap();
  await h.flush();
  assert.deepEqual(docs.calls.settings.filter(([kind]) => kind === 'set'), [['set', 'ask']]);
  assert.ok(container(h, 'head').content.startsWith('[Reader'));
  assert.match(container(h, 'menu-count').content, /Saved$/);
  assert.deepEqual(menuRowsOf(h).find(([id]) => id === 1119), [1119, 'PDFs: Ask']);
  // Claude: a page says where new PDFs go and whose plan they count against; double-click saves nothing.
  await h.menu(1119);
  assert.equal(choiceRows(h)[4], '> Ask each time ✓');
  await h.scroll('down');
  await h.tap();
  await h.flush();
  assert.equal(container(h, 'head').content, 'Claude · cloud: Anthropic');
  assert.match(container(h, 'body').content, /^Sends each new PDF to Anthropic through the Claude Code login on the PC\. It counts toward that plan's usage/);
  assert.match(container(h, 'body').content, /Tap: use it · Double tap: cancel$/);
  await h.back();
  assert.deepEqual(docs.calls.settings.filter(([kind]) => kind === 'set'), [['set', 'ask']], 'nothing saved');
  await h.scroll('down');
  await h.tap();
  await h.flush();
  await h.tap();
  await h.flush();
  assert.deepEqual(docs.calls.settings.filter(([kind]) => kind === 'set').at(-1), ['set', 'claude']);
  assert.deepEqual(menuRowsOf(h).find(([id]) => id === 1119), [1119, 'PDFs: Claude (cloud)']);
  // The phone's Settings tab reads the same setting and its options.
  assert.deepEqual(JSON.parse(JSON.stringify(h.phone().pdfSetting())), { value: 'claude', options: ['local', 'text', 'ask', 'claude'], choices: ['local', 'text', 'ask', 'claude'] });
  // A bridge without the setting: no menu row, nothing for the phone.
  const old = await readerHarness(readerFixture());
  assert.equal(menuRowsOf(old).some(([id]) => id === 1119), false);
  assert.equal(old.phone().pdfSetting(), null);
  assert.deepEqual([], readerFixture().calls.settings);
});

test('Reader PDF setting from the phone: saved on the bridge, the glasses list menu follows; a missing engine is refused', async () => {
  const docs = readerFixture({ pdfSettings: ['local', 'text', 'ask'] });
  const h = await readerHarness(docs);
  await h.flush();
  await h.phone().setPdfSetting('text');
  await h.flush();
  assert.deepEqual(docs.calls.settings.filter(([kind]) => kind === 'set'), [['set', 'text']]);
  assert.deepEqual(docs.calls.settings.at(-1), ['get'], 'the list page built again reads it back');
  assert.equal(h.phone().pdfSetting().value, 'text');
  assert.deepEqual(menuRowsOf(h).find(([id]) => id === 1119), [1119, 'PDFs: Text layer']);
  await assert.rejects(h.phone().setPdfSetting('codex'), /engine not available/);
  assert.equal(h.phone().pdfSetting().value, 'text', 'the old value stays');
});

// ---- PDFs from Chat and Email to the Reader, a file from the phone (Eugene, 2026-11-30: 'if I have
// a pdf from WhatsApp, can that be shared to the even hud desk some how?') ----
// A Chat/Email/Reader harness: the Reader fixture with readerFiles, the bridge's PDF calls stubbed.
function pdfHarness({ chat, mail, docs = readerFixture({ files: true }), module = 'chat' }) {
  return moduleHarness({ capabilities: { modules: ['coding', ...(mail ? ['email'] : []), ...(chat ? ['chat'] : []), 'reader'], readerEngines: docs.engines, readerFiles: true },
    storage: { module }, chat, mail, reader: docs.reader });
}
const menuItemsOf = h => Array.from(h.pages.at(-1).menuObject?.menuItems ?? [], item => [item.itemID, item.itemName]);

test('Chat PDFs: a [PDF: name] tag; Open PDF in Reader adds the page\'s PDF, switches to the Reader and opens it once converted; the same PDF again opens it at once', async () => {
  const { chat, messages } = chatFixture();
  Object.assign(messages[0], { id: 'latest', pdfs: [{ name: 'Harbour report.pdf' }] });
  const docs = readerFixture({ files: true });
  const added = [];
  chat.pdf = async (chatId, messageId, file) => {
    added.push([chatId, messageId, file]);
    if (!docs.items.some(item => item.id === 'doc-chat')) {
      docs.items.unshift({ id: 'doc-chat', title: 'Harbour report', kind: 'pdf', source: 'chat', addedAt: Date.now(), status: 'converting',
        engine: null, opened: false, position: 0, length: 40 });
      docs.texts['doc-chat'] = 'The harbour report, converted from the PDF.';
      return { ok: true, id: 'doc-chat', status: 'converting', title: 'Harbour report' };
    }
    return { ok: true, id: 'doc-chat', status: 'ready', title: 'Harbour report', existing: true };
  };
  const h = await pdfHarness({ chat, docs });
  await h.pickRow(2);
  assert.match(container(h, 'body').content, /^> Fixture sender: \[PDF: Harbour report\.pdf\] Synthetic latest/m);
  assert.deepEqual(menuItemsOf(h).find(([id]) => id === 1118), [1118, 'Open PDF in Reader']);
  await h.menu(1118);
  await h.flush();
  assert.deepEqual(added, [['fixture-0', 'latest', 0]], 'the one PDF on the page, no picker');
  // Converting: the waiting page in the Reader module; read again every 2 s.
  assert.equal(container(h, 'head').content, 'Harbour report');
  assert.match(container(h, 'body').content, /^Converting…/);
  assert.equal(h.storage.get('module'), 'reader');
  assert.ok([...h.timeouts.values()].some(({ delay }) => delay === 2000));
  docs.items[0].status = 'ready';
  docs.items[0].engine = 'text';
  await h.debounce();
  await h.flush();
  assert.ok(readerOpen(h), 'the document is open');
  assert.match(container(h, 'body').content, /The harbour report, converted from the PDF\./);
  // Back goes to the chat page it came from (2026-12-06, as for a link), in Messaging; the same PDF from the chat
  // again opens the existing document at once.
  await h.back();
  assert.match(container(h, 'body').content, /^> Fixture sender: \[PDF: Harbour report\.pdf\] Synthetic latest/m);
  assert.equal(h.storage.get('module'), 'chat');
  await h.menu(1118);
  await h.flush();
  assert.ok(readerOpen(h));
  assert.match(container(h, 'body').content, /The harbour report, converted from the PDF\./);
  assert.equal(added.length, 2);
  // The document stays in the Reader list.
  assert.ok(docs.items.some(item => item.id === 'doc-chat' && !item.removed));
  // A bridge without readerFiles: no row.
  const old = await moduleHarness({ capabilities: { modules: ['coding', 'chat', 'reader'] }, storage: { module: 'chat' }, chat, reader: docs.reader });
  await old.pickRow(2);
  assert.equal(menuItemsOf(old).some(([id]) => id === 1118), false);
});

// ---- Links from a chat to the Reader (2026-12-06; Eugene on G2, a forwarded article in a WhatsApp group: "when
// someone sends an article link like this to my WhatsApp can I have a option in the context menu or maybe just one
// click to send over to the article fetching?"). Invented addresses on example.com / example.org / example.net. ----
const GIFT_LINK = 'https://www.Example.com/2026/12/05/travel/harbour-ferry-timetable-changes-for-the-winter-season.html?unlocked_article_code=AbC123&smid=wa-share';
const GIFT_URL = GIFT_LINK.replace('www.Example.com', 'www.example.com');

test('Chat links: each https link once at its newest line, trailing punctuation and unmatched brackets dropped, the query kept, http and translations not added', () => {
  const { chatReaderText, chatLink } = chatModule({});
  const conversation = { messages: [
    // Oldest: the gift link once, and a link that a newer message repeats.
    { id: 'old', own: false, from: 'Fixture sender', date: 1, text: `First copy ${GIFT_LINK}\nhttps://example.org/repeat.` },
    // A forwarded article: a title line, then the long address (it wraps on the glasses, one link here).
    { id: 'fwd', own: false, from: 'Fixture sender', date: 2, text: `Harbour ferry timetable changes\n${GIFT_LINK}#comments` },
    { id: 'mixed', own: true, from: '', date: 3, media: 'Photo', image: true, text: [
      'Plain http://example.org/plain is skipped; see (https://example.org/wiki/Harbour_(ferry)) and (https://example.net/brackets).',
      '"https://example.org/quoted", https://example.org/comma, https://example.org/end!',
      '睇下https://example.org/news/1。好正 https://example.net/a,https://example.net/b',
      'https://example.org/repeat', 'https:// and https://.', 'xhttps://example.org/glued'].join('\n') },
    // Windows line ends: '\r\n' is one break, a lone '\r' is another.
    { id: 'crlf', own: false, from: 'Fixture sender', date: 4, text: 'One\r\nTwo\rhttps://example.org/crlf' },
    // Translated line by line: each English row (here repeating the address) goes under its line.
    { id: 'tr', own: false, from: 'Fixture sender', date: 5, text: '巴士改時間\nhttps://example.org/bus\n詳情 https://example.org/bus-details' },
  ] };
  const translations = new Map([['tr', { id: 'tr', textLines: ['The bus changes times', 'https://example.org/bus', 'Details https://example.org/bus-details'] }]]);
  const content = chatReaderText(conversation, new Map(), translations);
  const lines = content.text.split('\n');
  const urls = [...content.links].map(link => link.url);
  assert.deepEqual(urls, [
    GIFT_URL,
    'https://example.org/wiki/Harbour_(ferry)', 'https://example.net/brackets', 'https://example.org/quoted', 'https://example.org/comma',
    'https://example.org/end', 'https://example.org/news/1', 'https://example.net/a', 'https://example.net/b', 'https://example.org/repeat',
    'https://example.org/crlf', 'https://example.org/bus', 'https://example.org/bus-details',
  ]);
  // Each line number is the reader text's line that shows the address (English rows counted, '\r' breaks counted).
  for (const link of content.links) {
    const shown = link.url.replace('www.example.com', 'www.Example.com');
    assert.ok(lines[link.line].includes(shown), `${link.url} on line ${link.line}: '${lines[link.line]}'`);
  }
  // The newest copy wins: the forwarded message's line for the gift link, the 'mixed' message's for the repeat.
  assert.match(lines[content.links[0].line], /^ {2}https:\/\/www\.Example\.com\/2026/);
  assert.equal(lines[content.links[0].line - 1], '> Fixture sender: Harbour ferry timetable changes');
  assert.equal(lines[content.links.find(link => link.url.endsWith('/repeat')).line], '  https://example.org/repeat');
  // The English rows sit between the original lines, and the address in them is not a second link.
  assert.deepEqual(lines.slice(-6), ['> Fixture sender: 巴士改時間', '  (The bus changes times)', '  https://example.org/bus',
    '  (https://example.org/bus)', '  詳情 https://example.org/bus-details', '  (Details https://example.org/bus-details)']);
  // Without translations the same links are on the lines without the English rows.
  const plain = chatReaderText(conversation);
  const plainLines = plain.text.split('\n');
  for (const link of plain.links) assert.ok(plainLines[link.line].includes(link.url.replace('www.example.com', 'www.Example.com')), link.url);
  assert.equal(plain.links.length, content.links.length);
  // Labels: the host without www., then the decoded path, no query; the address as given otherwise.
  assert.deepEqual({ ...chatLink(`${GIFT_LINK}#top`) }, { url: GIFT_URL,
    label: 'example.com/2026/12/05/travel/harbour-ferry-timetable-changes-for-the-winter-season.html' });
  assert.deepEqual({ ...chatLink('https://Example.org') }, { url: 'https://example.org/', label: 'example.org' });
  assert.deepEqual({ ...chatLink('https://example.org?ref=chat') }, { url: 'https://example.org/?ref=chat', label: 'example.org' });
  assert.deepEqual({ ...chatLink('https://example.org/%E6%B8%AF/') }, { url: 'https://example.org/%E6%B8%AF/', label: 'example.org/港' });
  assert.equal(chatLink('https://'), null);
  assert.equal(chatLink('https://...'), null);
  // A conversation with no https link has none.
  assert.deepEqual([...chatReaderText({ messages: [{ id: 'x', own: true, from: '', date: 1, text: 'http://example.org only' }] }).links], []);
});

// The Reader fixture's add: a new address becomes a converting article; the same address again answers its document.
function linkReader(docs, { status = 'converting', error } = {}) {
  docs.reader.add = async input => {
    // A copy: the app's object comes from another realm, and deepEqual compares prototypes.
    docs.calls.add.push({ ...input });
    const existing = docs.items.find(item => item.url === input.url);
    if (existing) return { ok: true, id: existing.id };
    const id = `doc-link-${docs.calls.add.length}`;
    docs.items.unshift({ id, title: `Article ${docs.calls.add.length}`, kind: 'article', source: 'link', url: input.url, addedAt: Date.now(),
      status, engine: null, opened: false, position: 0, length: 0, ...(error && { error }) });
    docs.texts[id] = `The article text of ${input.url}.`;
    return { ok: true, id };
  };
  return docs;
}
const linkHarness = (chat, docs, modules = ['coding', 'chat', 'reader'], extra = {}) => moduleHarness({
  capabilities: { modules, readerEngines: docs.engines, ...extra }, storage: { module: 'chat' }, chat, reader: docs.reader });

test('Chat links: Open link in Reader adds the page\'s link, opens it once fetched, and double-click returns to the same chat page; no row without a link or the Reader', async () => {
  const { chat, messages } = chatFixture();
  messages[0] = { ...messages[0], id: 'latest', text: `Harbour ferry timetable changes\n${GIFT_LINK}` };
  const docs = linkReader(readerFixture());
  const h = await linkHarness(chat, docs);
  await h.pickRow(2);
  const chatBody = container(h, 'body').content;
  const chatPage = container(h, 'hint').content;
  assert.match(chatBody, /Harbour ferry timetable changes/);
  assert.deepEqual(menuItemsOf(h).find(([id]) => id === 1124), [1124, 'Open link in Reader']);
  await h.menu(1124);
  await h.flush();
  assert.deepEqual(docs.calls.add, [{ url: GIFT_URL }], 'the one link on the page, no picker; the gift code kept');
  // Fetching: the waiting page in the Reader module; read again every 2 s.
  assert.equal(container(h, 'head').content, 'Article 1');
  assert.match(container(h, 'body').content, /^Converting…/);
  assert.equal(h.storage.get('module'), 'reader');
  Object.assign(docs.items[0], { status: 'ready', engine: 'readability', length: 60 });
  await h.debounce();
  await h.flush();
  assert.ok(readerOpen(h), 'the document is open');
  assert.match(container(h, 'body').content, /The article text of\s+https:\/\/www\.example\.com\/2026\/12\/05/);
  // Double-click: the chat again, on the same page, in Messaging; the document stays in the Reader.
  await h.back();
  assert.equal(container(h, 'body').content, chatBody);
  assert.equal(container(h, 'hint').content, chatPage);
  assert.equal(h.storage.get('module'), 'chat');
  assert.equal(docs.items[0].removed, undefined);
  // The same link again: the existing document at once.
  await h.menu(1124);
  await h.flush();
  assert.ok(readerOpen(h));
  assert.match(container(h, 'body').content, /The article text of/);
  assert.equal(docs.items.filter(item => item.source === 'link' && item.url).length, 1);
  // No link in the chat, or no Reader module: no row.
  const quiet = chatFixture();
  const none = await linkHarness(quiet.chat, linkReader(readerFixture()));
  await none.pickRow(2);
  assert.equal(menuItemsOf(none).some(([id]) => id === 1124), false);
  const noReader = await linkHarness(chat, docs, ['coding', 'chat']);
  await noReader.pickRow(2);
  assert.equal(menuItemsOf(noReader).some(([id]) => id === 1124), false);
});

test('Chat links: several on the page get a picker (host first, cut to the row); none on the page: the conversation\'s', async () => {
  const { chat, messages } = chatFixture();
  messages[0] = { ...messages[0], id: 'latest', text: `Two reads:\n${GIFT_LINK}\nhttps://example.net/b/second.` };
  const docs = linkReader(readerFixture());
  const h = await linkHarness(chat, docs);
  await h.pickRow(2);
  await h.menu(1124);
  const rows = choiceRows(h);
  assert.equal(rows[0], 'Which link?');
  assert.ok(rows[1].startsWith('> example.com/2026/12/05/travel/harbour-ferry-'), rows[1]);
  assert.ok(rows[1].endsWith('…') && new TextEncoder().encode(rows[1]).length <= 50, rows[1]);
  assert.equal(rows[2], '  example.net/b/second');
  // Double-click: back to the chat, nothing added.
  await h.back();
  assert.match(container(h, 'body').content, /Two reads:/);
  assert.deepEqual(docs.calls.add, []);
  await h.menu(1124);
  await h.scroll('down');
  await h.tap();
  await h.flush();
  assert.deepEqual(docs.calls.add, [{ url: 'https://example.net/b/second' }]);
  assert.match(container(h, 'body').content, /^Converting…/);
  // The opening page holds only the newest message; the older message's link is offered from the menu.
  const long = chatFixture();
  long.messages[1] = { ...long.messages[1], id: 'earlier', text: 'Older read https://example.org/older' };
  const older = linkReader(readerFixture());
  const o = await linkHarness(long.chat, older);
  await o.pickRow(2);
  assert.doesNotMatch(container(o, 'body').content, /example\.org\/older/);
  await o.menu(1124);
  await o.flush();
  assert.deepEqual(older.calls.add, [{ url: 'https://example.org/older' }]);
});

test('Chat tap: single action runs directly; 2+ actions open choice bar in fixed order; a link on another page: nothing', async () => {
  // A photo and a link on the page: 2 actions -> 'Image Link'; tap opens '[Image] Link', tap opens photo.
  const photo = chatFixture();
  const wanted = [];
  photo.chat.messages = async () => ({ messages: [{ id: 'm1', own: false, from: 'Fixture sender', date: 2, text: 'Look https://example.org/photo-story', media: 'Photo', image: true }] });
  photo.chat.image = async (chatId, messageId) => { wanted.push(messageId); return glassImage(10); };
  const photoDocs = linkReader(readerFixture());
  const p = await linkHarness(photo.chat, photoDocs);
  await p.pickRow(2);
  assert.equal(container(p, 'voice').content.trim(), 'Image Link');
  await p.tap();
  assert.equal(container(p, 'voice').content.trim(), '[Image] Link');
  await p.tap();
  await p.flush();
  assert.deepEqual(wanted, ['m1']);
  assert.deepEqual(photoDocs.calls.add, []);
  // A voice note (English) and a link on the page: 2 actions -> 'Transcribe Link'; choose Transcribe, then only '[Tap for link]' remains.
  const voice = chatFixture();
  const transcribed = [];
  voice.chat.messages = async () => ({ messages: [
    { id: 'v1', own: false, from: 'Fixture sender', date: 1, text: '', media: 'Voice', voice: { id: 'v1', duration: 9 } },
    { id: 'm2', own: false, from: 'Fixture sender', date: 2, text: 'https://example.org/voice-story' },
  ] });
  voice.chat.transcribe = async (chatId, id) => { transcribed.push(id); return { text: 'Synthetic transcript.', language: 'en' }; };
  const voiceDocs = linkReader(readerFixture());
  const v = await linkHarness(voice.chat, voiceDocs);
  await v.pickRow(2);
  assert.equal(container(v, 'voice').content.trim(), 'Transcribe Link');
  await v.tap();
  assert.equal(container(v, 'voice').content.trim(), '[Transcribe] Link');
  await v.tap();
  await v.flush();
  assert.deepEqual(transcribed, ['v1']);
  assert.deepEqual(voiceDocs.calls.add, []);
  // The English voice note transcribed: only link remains -> single tap opens the link directly.
  assert.equal(container(v, 'voice').content.trim(), '[Tap for link]');
  await v.tap();
  await v.flush();
  assert.deepEqual(voiceDocs.calls.add, [{ url: 'https://example.org/voice-story' }]);
  assert.match(container(v, 'body').content, /^Converting…/);
  // Only a link on the page: the click adds it at once; double-click from the waiting page returns to the chat.
  const one = chatFixture();
  one.messages[0] = { ...one.messages[0], id: 'latest', text: `Harbour ferry timetable changes\n${GIFT_LINK}` };
  const oneDocs = linkReader(readerFixture());
  const o = await linkHarness(one.chat, oneDocs);
  await o.pickRow(2);
  assert.equal(container(o, 'voice').content.trim(), '[Tap for link]');
  await o.tap();
  await o.flush();
  assert.deepEqual(oneDocs.calls.add, [{ url: GIFT_URL }]);
  await o.back();
  assert.match(container(o, 'body').content, /Harbour ferry timetable changes/);
  assert.equal(o.storage.get('module'), 'chat');
  // Several links on the page: the picker.
  const two = chatFixture();
  two.messages[0] = { ...two.messages[0], id: 'latest', text: 'https://example.org/one and https://example.org/two' };
  const twoDocs = linkReader(readerFixture());
  const t2 = await linkHarness(two.chat, twoDocs);
  await t2.pickRow(2);
  assert.equal(container(t2, 'voice').content.trim(), '[Tap for link]');
  await t2.tap();
  assert.deepEqual(choiceRows(t2), ['Which link?', '> example.org/one', '  example.org/two']);
  assert.deepEqual(twoDocs.calls.add, []);
  // The link is in an older message, off the opening page: the click does nothing; no Reader module: nothing either.
  const off = chatFixture();
  off.messages[1] = { ...off.messages[1], id: 'earlier', text: 'Older read https://example.org/older' };
  const offDocs = linkReader(readerFixture());
  const f = await linkHarness(off.chat, offDocs);
  await f.pickRow(2);
  const before = container(f, 'body').content;
  await f.tap();
  await f.flush();
  assert.deepEqual(offDocs.calls.add, []);
  assert.equal(container(f, 'body').content, before);
  const bare = await linkHarness(one.chat, oneDocs, ['coding', 'chat']);
  await bare.pickRow(2);
  await bare.tap();
  await bare.flush();
  assert.equal(oneDocs.calls.add.length, 1);
});

test('Chat links: the bridge\'s refusal shows its reason; a failed fetch opens on its reason and actions; double-click returns to the chat', async () => {
  const { chat, messages } = chatFixture();
  messages[0] = { ...messages[0], id: 'latest', text: 'Paywalled: https://example.com/locked-story' };
  const refused = readerFixture();
  refused.reader.add = async () => { throw new Error('address refused: public https sites only'); };
  const h = await linkHarness(chat, refused);
  await h.pickRow(2);
  await h.menu(1124);
  await h.flush();
  assert.equal(container(h, 'head').content, 'Open link in Reader');
  assert.match(container(h, 'body').content, /address refused: public https sites only/);
  await h.back();
  assert.match(container(h, 'body').content, /Paywalled: https:\/\/example\.com\/locked-story/);
  assert.equal(h.storage.get('module'), 'chat');
  // A fetch that failed with no text: the failed-link page (reason, Fetch again, Save to Wayback…); back to the chat.
  const failed = linkReader(readerFixture({ archive: true }), { status: 'failed', error: 'paywalled, no archive copy' });
  const f = await linkHarness(chat, failed, ['coding', 'chat', 'reader'], { readerArchive: true });
  await f.pickRow(2);
  await f.menu(1124);
  await f.flush();
  assert.ok(choiceRows(f).some(row => /paywalled, no archive copy/.test(row)), choiceRows(f).join(' | '));
  assert.equal(f.storage.get('module'), 'reader');
  await f.back();
  assert.match(container(f, 'body').content, /Paywalled: https:\/\/example\.com\/locked-story/);
  assert.equal(f.storage.get('module'), 'chat');
});

test('Email PDFs: [PDF: name] rows below the message; several and none on the page: a picker; a failure shows its reason', async () => {
  const { fixture, messages } = mailFixture();
  messages[1].pdfs = [{ part: '1', name: 'Survey map.pdf' }, { part: '2', name: 'Survey table.pdf' }];
  const docs = readerFixture({ files: true });
  const added = [];
  fixture.pdf = async (account, messageId, partId) => {
    added.push([account, messageId, partId]);
    if (partId === '1') throw new Error('not found');
    docs.items.unshift({ id: 'doc-mail', title: 'Survey table', kind: 'pdf', source: 'mail', addedAt: Date.now(), status: 'ready',
      engine: 'text', opened: false, position: 0, length: 30 });
    docs.texts['doc-mail'] = 'The survey table, from the mail.';
    return { ok: true, id: 'doc-mail', status: 'ready', title: 'Survey table' };
  };
  const h = await pdfHarness({ mail: fixture, docs, module: 'email' });
  await h.pickRow(2);
  assert.ok(readerOpen(h));
  await h.menu(1118);
  // The opening page holds the message's start, not its PDF rows: the whole thread's PDFs.
  assert.deepEqual(container(h, 'body').content.split('\n'), ['Which PDF?', '> Survey map.pdf', '  Survey table.pdf']);
  await h.back();
  assert.ok(readerOpen(h), 'double-click goes back to the mail');
  await h.menu(1118);
  await h.tap(); // Survey map.pdf
  await h.flush();
  assert.deepEqual(added, [['work', 'new', '1']]);
  assert.match(container(h, 'body').content, /not found/);
  await h.back();
  assert.ok(readerOpen(h), 'back in the mail');
  await h.menu(1118);
  await h.scroll('down');
  await h.tap(); // Survey table.pdf
  await h.flush();
  assert.deepEqual(added.at(-1), ['work', 'new', '2']);
  assert.ok(readerOpen(h));
  assert.match(container(h, 'body').content, /The survey table, from the mail\./);
  assert.equal(h.storage.get('module'), 'reader');
  // The tags in the mail text: below its own text, one row each.
  const { mailReaderText } = mailModule({});
  const content = mailReaderText({ subject: 'Survey', messages });
  const lines = content.text.split('\n');
  assert.deepEqual([...content.pdfs].map(pdf => lines[pdf.line]), ['[PDF: Survey map.pdf]', '[PDF: Survey table.pdf]']);
});

test('Phone upload: a file goes to the bridge as bytes with its name; wrong types and files over 50 MB are refused before sending', async () => {
  const docs = readerFixture({ files: true });
  const h = await readerHarness(docs);
  assert.equal(h.phone().readerFilesOffered(), true);
  const file = (name, size, body = 'x') => ({ name, size, arrayBuffer: async () => new TextEncoder().encode(body).buffer });
  const result = await h.phone().uploadToReader(file('Ferry timetable.pdf', 9, '%PDF-1.4 '));
  assert.equal(result.id, 'doc-upload');
  assert.deepEqual(docs.calls.upload, [['Ferry timetable.pdf', 9]]);
  await assert.rejects(h.phone().uploadToReader(file('photo.jpg', 10)), /Only PDF, text, Markdown and EPUB files can be added\./);
  await assert.rejects(h.phone().uploadToReader(file('huge.pdf', 50 * 1024 * 1024 + 1)), /Files over 50 MB cannot be added\./);
  assert.equal(docs.calls.upload.length, 1, 'nothing sent for a refused file');
  assert.equal((await readerHarness(readerFixture())).phone().readerFilesOffered(), false, 'an older bridge: no upload');
});

// ---- The PDF mark on Email and Chat rows (Eugene, 2026-11-30: 'maybe that a pdf indicator to next to
// a session name on the email and chat menus') ----
test('Chat and Email rows show ' + "'*PDF*'" + ' after the title and its unread count when the bridge says hasPdf, in the native font and a pixel font', async () => {
  const { chat, rows } = chatFixture();
  Object.assign(rows[0], { hasPdf: true, unreadCount: 3 });
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat' }, chat });
  const lines = container(h, 'body').content.split('\n').map(line => line.trim());
  assert.ok(lines.includes('Sample group 1{3} *PDF*'), lines.join(' | '));
  assert.ok(lines.includes('Sample group 2'), 'no mark without a PDF');
  assert.equal(lines.filter(line => line.endsWith(' *PDF*')).length, 1);
  // Email rows: the mark alone after 'from - subject'.
  const { fixture } = mailFixture();
  const threads = fixture.threads;
  fixture.threads = async (...args) => { const page = await threads(...args); page.items[0].hasPdf = true; return page; };
  const m = await moduleHarness({ capabilities: { modules: ['coding', 'email'] }, storage: { module: 'email' }, mail: fixture });
  const mailLines = container(m, 'body').content.split('\n').map(line => line.trim());
  assert.equal(mailLines.filter(line => line.endsWith(' *PDF*')).length, 1, mailLines.join(' | '));
  assert.match(mailLines.find(line => line.endsWith(' *PDF*')), /^Test Desk - Field survey \*PDF\*$/);
  // A pixel-font list (the Menu font) draws the mark too: the same list without it draws other pixels.
  const tiles = async hasPdf => {
    const fixtureChat = chatFixture();
    Object.assign(fixtureChat.rows[0], { hasPdf, unreadCount: 3 });
    const p = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat', 'list-text': 'terminus' }, chat: fixtureChat.chat });
    return JSON.stringify(sentFineTiles(p));
  };
  assert.notEqual(await tiles(true), await tiles(false));
});

test('Email opens on a moving-dot loading screen, then fills an incomplete page in place', async () => {
  const { fixture, requests } = mailFixture();
  const full = fixture.threads;
  let calls = 0;
  fixture.threads = async (filter, page) => {
    const result = await full(filter, page);
    // First answer: a cold bridge had one summary ready when its wait budget ran out.
    return ++calls === 1 ? { ...result, items: result.items.slice(0, 1), loading: true } : { ...result, loading: false };
  };
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'email'] }, storage: { module: 'email' }, mail: fixture });
  // The first page drawn is the loading screen: Filter, then a busy row with no thread yet.
  const loadingPage = h.pages.at(-1);
  assert.match(loadingPage.textObject.find(c => c.containerName === 'body').content, /Loading email…/);
  assert.equal(loadingPage.textObject.find(c => c.containerName === 'menu-count').content.trim(), '');
  // Its rows were then rewritten in place: one thread and a 'Loading more' row with the dot.
  const rows = () => container(h, 'body').content.split('\n');
  assert.equal(rows().length, 3);
  assert.match(rows()[2], /Loading more…/);
  const dots = [...h.timers.values()];
  assert.equal(dots.length, 1);
  dots[0](); await h.flush();
  assert.match(container(h, 'menu-cursor').content.split('\n')[3], /·/);
  const pagesBefore = h.pages.length;
  assert.deepEqual([...h.timeouts.values()].map(t => t.delay), [1500]);
  await h.debounce(); await h.flush();
  assert.equal(requests.length, 2);
  assert.equal(h.pages.length, pagesBefore); // rows rewritten in place, no page rebuild
  assert.equal(rows().length, 9);
  assert.doesNotMatch(container(h, 'body').content, /Loading/);
  assert.equal(h.timers.size, 0); // the dot stops with the last busy row
  assert.equal(h.timeouts.size, 0); // complete: no further reads
});

test('a failed first Email load replaces the loading row with Email unavailable', async () => {
  const { fixture } = mailFixture();
  fixture.threads = async () => { throw new Error('offline'); };
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'email'] }, storage: { module: 'email' }, mail: fixture });
  assert.match(container(h, 'body').content, /Email unavailable/);
  assert.doesNotMatch(container(h, 'body').content, /Loading/);
  assert.equal(h.timers.size, 0);
});

test('Email preloads in the background while Coding is on screen, then opens from the cached page', async () => {
  const { fixture, requests } = mailFixture();
  const h = await moduleHarness({ paired: true, capabilities: { modules: ['coding', 'email'] }, storage: { code: 'eho1.fixture.code' }, mail: fixture });
  assert.match(container(h, 'head').content, /^\[Coding\]/);
  assert.equal(requests.length, 0);
  // First background load two seconds after connecting.
  const first = [...h.timeouts].find(([, t]) => t.delay === 2000);
  assert.ok(first, 'preload scheduled');
  h.timeouts.delete(first[0]); first[1].fn(); await h.flush();
  assert.equal(requests.length, 1);
  assert.match(container(h, 'head').content, /^\[Coding\]/); // Coding stays on screen
  assert.ok([...h.timeouts.values()].some(t => t.delay === 180000), 'next preload in three minutes');
  // Switching to Email paints the cached threads before any new request (through the strip: no 400 ms wait).
  const pages = h.pages.length;
  await h.tap(); await h.scroll('down'); await h.tap();
  assert.equal([...h.timeouts.values()].some(t => t.delay === 400), false);
  assert.ok(h.pages.length > pages);
  assert.match(h.pages.find((page, i) => i >= pages && page.textObject.some(c => c.containerName === 'body' && /Field survey/.test(c.content))) ? 'cached' : '', /cached/);
});

test('Email rows mark unread with / and read with -, and both fit the cursor gutter', () => {
  const { mailColumns } = mailModule({});
  const base = { account: 'work', id: 't', from: 'Desk', subject: 'Notes', date: Date.now(), count: 1 };
  assert.equal(mailColumns({ ...base, unread: true }).marker, '/');
  assert.equal(mailColumns({ ...base, unread: false }).marker, '-');
  const gutter = listExports.menuCursorText([{ marker: '-', title: '', right: '' }], 1).split('\n')[1];
  assert.equal(gutter, '>-');
  assert.ok(listExports.glassWidth(gutter) <= listExports.MENU_CURSOR.width);
});

test('row zero brackets the module name so it reads as a button', () => {
  const { moduleHeading, moduleButton } = listExports;
  assert.equal(moduleButton('Email'), '[Email]');
  assert.match(moduleHeading('Coding', 'HUD Desk 1.0.62'), /^\[Coding\]\s+HUD Desk 1\.0\.62$/);
});

const twoMailboxes = fixture => {
  fixture.accounts = async () => [{ id: 'work', short: 'W', address: 'work@example.test', ok: true }, { id: 'home', short: 'H', address: 'home@example.test', ok: true }];
  const threads = fixture.threads;
  fixture.threads = async (filter, page, size) => {
    const result = await threads(filter, page, size);
    return { ...result, items: result.items.map(item => ({ ...item, account: filter.some(key => key.startsWith('home:')) ? 'home' : 'work' })) };
  };
  return fixture;
};

test('a new mailbox starts with its Inbox, and saved picks of a known mailbox stay as chosen', () => {
  const { adoptNewAccounts, parseAccountPrefs, effectiveLabels } = mailModule({});
  const accounts = [{ id: 'work', short: 'W', ok: true }, { id: 'home', short: 'H', ok: true }];
  // First run after the update: work already has a pick, so only home gets its Inbox.
  const selected = new Set(['work:Label_1']);
  const prefs = parseAccountPrefs('');
  assert.equal(adoptNewAccounts(accounts, selected, prefs), true);
  assert.deepEqual([...selected], ['work:Label_1', 'home:INBOX']);
  assert.deepEqual([...prefs.known], ['work', 'home']);
  // A mailbox seen before keeps an empty pick list; nothing is re-added.
  selected.delete('home:INBOX');
  assert.equal(adoptNewAccounts(accounts, selected, prefs), false);
  assert.deepEqual([...selected], ['work:Label_1']);
  const restored = parseAccountPrefs(JSON.stringify({ off: ['home'], known: ['work', 'home'] }));
  assert.deepEqual([...restored.off], ['home']);
  assert.deepEqual([...effectiveLabels(new Set(['work:INBOX', 'home:INBOX']), restored.off)], ['work:INBOX']);
  assert.deepEqual([...parseAccountPrefs('not json').off], []);
});

test('two mailboxes: the row under row 0 toggles one mailbox at a time, shared with the phone', async () => {
  const { fixture, requests } = mailFixture();
  // Saved state from 1.0.62-1.0.66: work picked, home not seen yet. Home gets its Inbox but only
  // one mailbox stays on (Eugene, 2026-11-27: toggle, not filter).
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'email'] }, storage: { module: 'email', 'mail-labels': '["work:INBOX"]' }, mail: twoMailboxes(fixture) });
  assert.deepEqual(requests.at(-1), { filter: ['work:INBOX'], page: 0, size: 7 });
  assert.equal(h.storage.get('mail-accounts'), '{"off":["home"],"known":["work","home"]}');
  const body = () => container(h, 'body').content.split('\n').map(row => row.trim());
  assert.deepEqual(body().slice(0, 2), ['work@example.test', 'Filter']);
  assert.equal(body().length, 9); // mailbox row, Filter, seven threads
  assert.doesNotMatch(container(h, 'menu-right').content, /\[W\]|\[H\]/);
  // Click the mailbox row: home's Inbox, rows rewritten in place, cursor kept on that row.
  const pages = h.pages.length;
  await h.scroll('down'); await h.tap(); await h.flush();
  assert.equal(h.pages.length, pages);
  assert.deepEqual(requests.at(-1), { filter: ['home:INBOX'], page: 0, size: 7 });
  assert.equal(h.storage.get('mail-accounts'), '{"off":["work"],"known":["work","home"]}');
  assert.equal(body()[0], 'home@example.test');
  assert.match(container(h, 'menu-cursor').content.split('\n')[1], /^>/);
  // The label picker lists only the mailbox on screen.
  await h.pickRow(2);
  const picker = container(h, 'body').content;
  assert.match(picker, /home@example\.test/);
  assert.doesNotMatch(picker, /work@example\.test|Unavailable/);
  await h.pickRow(0);
  // The phone shows and changes the same choice.
  const phone = h.phone();
  assert.equal(phone.mailAccount(), 'home');
  await phone.selectMailAccount('work');
  assert.deepEqual(requests.at(-1).filter, ['work:INBOX']);
  assert.equal(phone.mailAccount(), 'work');
});

test('a saved two-mailbox filter narrows to the first mailbox that was on', async () => {
  const { fixture, requests } = mailFixture();
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'email'] },
    storage: { module: 'email', 'mail-labels': '["work:INBOX","home:INBOX"]', 'mail-accounts': '{"off":[],"known":["work","home"]}' }, mail: twoMailboxes(fixture) });
  assert.deepEqual(requests.at(-1).filter, ['work:INBOX']);
  assert.equal(h.storage.get('mail-accounts'), '{"off":["home"],"known":["work","home"]}');
  // home keeps its Inbox pick for when it is switched to.
  assert.equal(h.storage.get('mail-labels'), '["work:INBOX","home:INBOX"]');
});

test('one mailbox keeps its address as a plain heading in the picker', async () => {
  const { fixture } = mailFixture();
  fixture.accounts = async () => [{ id: 'work', short: 'W', address: 'work@example.test', ok: true }];
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'email'] }, storage: { module: 'email' }, mail: fixture });
  await h.pickRow(1);
  assert.equal(container(h, 'body').content.split('\n')[1], 'work@example.test');
});

test('the Gmail category catalog preserves saved labels and reloads category picks by ID', async () => {
  const { fixture, requests } = mailFixture();
  const labels = await fixture.labels();
  const category = { id: 'CATEGORY_SOCIAL', name: 'Social', unread: 2 };
  fixture.labels = async () => [labels[0], category, ...labels.slice(1)];
  fixture.threads = async (filter, page, size) => {
    requests.push({ filter: [...filter], page, size });
    return { items: [{ account: 'work', id: 'thread', from: 'Example', subject: 'Test offer', date: Date.now(), unread: true, count: 1 }],
      unread: 1, loading: false, total: 1, totalExact: true, hasMore: false, size };
  };
  const settings = { capabilities: { modules: ['coding', 'email'] }, mail: fixture };
  const storage = { module: 'email', lang: 'fr', 'mail-labels': '["work:Label_1"]' };
  try {
    const h = await moduleHarness({ ...settings, storage });
    assert.deepEqual(requests.at(-1).filter, ['work:Label_1']);
    assert.equal(h.storage.get('mail-labels'), storage['mail-labels']);
    await h.pickRow(1);
    assert.match(container(h, 'body').content, /\[ \] Réseaux sociaux \(2\)\n.*\[x\] Bulletins/);
    await h.phone().toggleMailLabel('work:Label_1');
    await h.phone().toggleMailLabel(`work:${category.id}`);
    const saved = h.storage.get('mail-labels');
    assert.equal(saved, '["work:CATEGORY_SOCIAL"]');
    const reopened = await moduleHarness({ ...settings, storage: { ...storage, 'mail-labels': saved } });
    assert.deepEqual(requests.at(-1).filter, ['work:CATEGORY_SOCIAL']);
    assert.match(container(reopened, 'menu-right').content, /\[Réseaux sociaux\]/);
    assert.match(container(reopened, 'head').content, /^\[E-mail \{1\}\]/i);
    assert.match(container(reopened, 'menu-count').content, /1-1 sur 1/);
  } finally { i18nExports.setLang('en'); }
});

test('label search ignores case, numbering and punctuation and requires every word', () => {
  const { matchesMailLabel } = mailModule({});
  assert.equal(matchesMailLabel('6. FIELD—NOTES / Updates', 'notes, FIELD!'), true);
  assert.equal(matchesMailLabel('06. FIELD—NOTES / Updates', 'field updates'), true);
  assert.equal(matchesMailLabel('6. Field Notes', 'six field'), true);
  assert.equal(matchesMailLabel('20. Field Notes', 'twenty notes'), true);
  assert.equal(matchesMailLabel('12. Field Notes', 'two notes'), false);
  assert.equal(matchesMailLabel('6. Field Notes', 'six travel'), false);
  assert.equal(matchesMailLabel('Field Notes', 'field notes travel'), false);
});

test('label picker applies voice search on release, replaces and clears queries, and can toggle results', async () => {
  const { fixture } = mailFixture();
  fixture.labels = async () => [{ id: 'INBOX', name: 'Inbox', unread: 1 }, { id: 'Label_1', name: '6. Field Notes', unread: 2 }, { id: 'Label_2', name: '12. Field Notes', unread: 3 }];
  const h = await moduleHarness({ capabilities: { voice: true, modules: ['coding', 'email'] }, storage: { module: 'email' }, mail: fixture });
  await h.pickRow(1);
  const search = async query => {
    h.api.transcribe = async () => ({ text: query });
    h.press(); await h.flush();
    assert.match(container(h, 'voice-hint').content, /Listening/);
    h.audio(); h.release(); await h.flush();
  };
  await search('six field');
  assert.match(container(h, 'body').content, /^> Done\nSearch: six field\nW\n  \[ \] 6\. Field Notes \(2\)$/);
  await h.scroll('down'); await h.tap();
  assert.match(container(h, 'body').content, /> \[x\] 6\. Field Notes/);
  await search('twenty field');
  assert.match(container(h, 'body').content, /^> Done\nSearch: twenty field\nNo labels match$/);
  await h.back();
  assert.match(container(h, 'body').content, /12\. Field Notes/);
  await h.back();
  assert.match(container(h, 'head').content, /^\[Email \{1\}\]/);
  assert.equal(h.sends.length, 0);
  const noVoice = await moduleHarness({ capabilities: { voice: false, modules: ['coding', 'email'] }, storage: { module: 'email' }, mail: fixture });
  await noVoice.pickRow(1); noVoice.press(); noVoice.release(); await noVoice.flush();
  assert.equal(noVoice.mic.length, 0);
  assert.match(container(noVoice, 'body').content, /Field Notes/);
});

test('mail list dates use the local day, and filter summaries list every name that fits', () => {
  const { mailDate, mailFilterSummary, mailFilterColumn, mailFilterNames } = mailModule({});
  const now = new Date(2026, 10, 26, 23, 30);
  assert.equal(mailDate(new Date(2026, 10, 26, 14, 5).getTime(), now), '14:05');
  assert.equal(mailDate(new Date(2026, 10, 25, 23, 59).getTime(), now), '25 Nov');
  assert.equal(mailFilterSummary([]), 'None');
  assert.equal(mailFilterSummary(['Inbox']), 'Inbox');
  assert.equal(mailFilterSummary(['Primary', 'Newsletters']), 'Primary, Newsletters');
  const keys = ['work:Label_1', 'work:INBOX', 'work:Label_2', 'work:Label_3', 'work:Label_4'];
  const nameMap = new Map([['work:Label_1', 'A'], ['work:INBOX', 'B'], ['work:Label_2', 'C'],
    ['work:Label_3', 'D'], ['work:Label_4', 'E']]);
  const five = mailFilterNames(keys, nameMap);
  assert.equal(five.join('|'), 'A|B|C|D|E');
  // Phone / unlimited: every name. Glasses: pack until the right column is full.
  assert.equal(mailFilterSummary(five), 'A, B, C, D, E');
  assert.equal(mailFilterSummary(five, text => listExports.glassWidth(text) <= 20), 'A +4');
  assert.equal(mailFilterColumn(['Primary', 'Newsletters']), '[Primary, Newsletters]');
  assert.equal(mailFilterColumn(['A', 'B', 'C', 'D', 'E']), '[A, B, C, D, E]');
  // Many labels: keep the first that fit, then +N (native column room).
  const many = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot'];
  const packed = mailFilterColumn(many);
  assert.match(packed, /^\[Alpha, Bravo/);
  assert.match(packed, / \+\d\]$/);
  assert.ok(listExports.glassWidth(packed) <= listExports.MENU_RIGHT.width - 6);
  const long = 'Long label '.repeat(12).trim();
  const fitted = mailFilterColumn([long, 'Other', 'Third']);
  assert.match(fitted, /… \+2\]$/);
  assert.ok(listExports.glassWidth(fitted) <= listExports.MENU_RIGHT.width - 6);
  // Pixel font (Terminus): same packing against RIGHT_LABEL_ROOM.
  const terminus = fineExports.fineMeasure('terminus');
  const pixel = mailFilterColumn(['Primary', 'Newsletters'], terminus, fineExports.RIGHT_LABEL_ROOM);
  assert.equal(pixel, '[Primary, Newsletters]');
  assert.ok(terminus(pixel) <= fineExports.RIGHT_LABEL_ROOM);
  const pixelMany = mailFilterColumn(
    ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel'],
    terminus, fineExports.RIGHT_LABEL_ROOM);
  assert.match(pixelMany, /^\[Alpha/);
  assert.match(pixelMany, / \+\d\]$/);
  assert.ok(terminus(pixelMany) <= fineExports.RIGHT_LABEL_ROOM);
  // Messaging networks use the same column packing.
  assert.equal(mailFilterColumn(['Signal', 'WhatsApp']), '[Signal, WhatsApp]');
  const nets = mailFilterColumn(['BlueBubbles', 'Facebook Messenger', 'Google Messages', 'Signal', 'WhatsApp']);
  assert.match(nets, /^\[/);
  assert.ok(listExports.glassWidth(nets) <= listExports.MENU_RIGHT.width - 6);
});

test('the Email and Chat POSTs use their exact payload and never replay after a disconnect', async () => {
  const exports = {};
  const requests = [];
  let resolveCount = 0;
  const source = ts.transpileModule(readFileSync(new URL('../app/src/api.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(source, { exports, require: () => ({}), TextEncoder, Uint8Array, AbortSignal,
    fetch: async (url, req) => { requests.push({ url, req }); throw new Error('synthetic disconnect'); } });
  exports.setConnection({ token: 'sample', base: 'http://127.0.0.1:12345', resolve: async () => { resolveCount++; return 'http://127.0.0.1:12346'; } });
  for (const [send, path, expected] of [
    [() => exports.api.mail.read('work', 'thread-123'), '/api/mail/read', { account: 'work', threadId: 'thread-123' }],
    [() => exports.api.chat.send('fixture-123', 'Synthetic reply.'), '/api/chat/send', { chatId: 'fixture-123', text: 'Synthetic reply.' }],
  ]) {
    const before = requests.length;
    await assert.rejects(send(), /Delivery uncertain/);
    assert.equal(requests.length - before, 1);
    const { url, req } = requests.at(-1);
    assert.equal(new URL(url).pathname, path);
    assert.equal(req.method, 'POST');
    assert.deepEqual(JSON.parse(req.body), expected);
  }
  assert.equal(resolveCount, 0);
});

test('mail reader assembles chronological headers and opens at the newest message start', () => {
  const { mailReaderText } = mailModule({});
  const { messages } = mailFixture();
  const { text, openingOffset } = mailReaderText({ subject: 'Field survey', messages: messages.toReversed() });
  assert.match(text, /^From: First Desk\nDate: [^\n]+\nSubject: Field survey\n\nEarlier notes\.\n\nFrom: Second Desk/);
  assert.match(text.slice(openingOffset), /^From: Second Desk\nDate: [^\n]+\nSubject: Field survey\n\nSurvey line 1\./);
});

test('Email restores its saved filter, skips account headings, and retries failed mark-read on reopen', async () => {
  const { fixture, requests } = mailFixture();
  let attempts = 0, h;
  const read = fixture.read;
  fixture.read = async () => {
    attempts++;
    assert.match(container(h, 'hint').content, /Pg2\/4$/);
    assert.match(container(h, 'body').content, /^From: Second Desk/);
    if (attempts === 1) throw new Error('synthetic disconnect');
    return read();
  };
  h = await moduleHarness({ capabilities: { modules: ['coding', 'email'] }, storage: { module: 'email', 'mail-labels': '["work:Label_1"]' }, mail: fixture });
  assert.match(container(h, 'menu-right').content, /\[Bulletins\]/);
  await h.pickRow(1);
  assert.equal(container(h, 'body').content.split('\n')[1], 'W');
  await h.scroll('down');
  assert.match(h.upgrades.at(-1).content, /> \[ \] Inbox/);
  await h.tap();
  assert.equal(h.storage.get('mail-labels'), '["work:Label_1","work:INBOX"]');
  await h.back();
  assert.deepEqual(requests.at(-1).filter, ['work:Label_1', 'work:INBOX']);
  await h.pickRow(2);
  assert.equal(attempts, 1);
  assert.equal(h.upgrades.findLast(update => update.containerName === 'voice').content, 'not marked read');
  assert.deepEqual(Array.from(h.pages.at(-1).menuObject.menuItems, item => item.itemName), ['Font: Native ~10x27', 'Background: Dim replies', 'Extra dimming: Off', 'Keys and voice commands']);
  h.press(); h.release(); await h.flush();
  assert.equal(h.mic.length, 0);
  await h.scroll('up');
  assert.match(h.upgrades.findLast(update => update.containerName === 'body').content, /^From: First Desk/);
  await h.back();
  // Row 0: the unread count on the button; the range on the right ('of many': no total from this fixture).
  assert.match(container(h, 'head').content, /^\[Email \{1\}\]\s+HUD Desk/);
  assert.equal(container(h, 'menu-count').content.trim(), '1-8 of many');
  await h.pickRow(2); await h.back();
  assert.equal(attempts, 2);
  // Read: the button has no count, the version stays centred.
  assert.match(container(h, 'head').content, /^\[Email\]\s+HUD Desk/);
});
const statusHint = h => h.upgrades.findLast(u => u.containerName === 'hint').content.trim();
const menuItems = h => h.pages.at(-1).listObject?.[0].itemContainer.itemName || h.pages.at(-1).textObject.find(c => c.containerName === 'body').content.split('\n').map(row => row.trim().replace(/^> ?/, '').replace(/^[*/?+◇]\s+/, ''));

const dimmingRows = h => container(h, 'body').content.split('\n').slice(1, -1).map(row => row.trim().split(/ {5,}/));
const dimmingCursor = h => dimmingRows(h).flat().find(cell => cell.startsWith('> '))?.slice(2);
const dimmingCheck = h => h.pages.at(-1).imageObject?.find(image => image.containerName === 'dimming-check');

test('every live terminal remains reachable through session-list pages', async () => {
  const h = await harness(40);
  const seen = new Set();
  for (let page = 0; page < 20; page++) {
    const labels = menuItems(h);
    labels.filter(s => s.includes('Session ')).forEach(s => seen.add(s));
    assert.ok(!labels.some(s => /^(Next|Previous) page$/.test(s)));
    if (seen.size === 40) break;
    for (let row = 0; row < labels.length; row++) await h.scroll('down');
  }
  assert.equal(seen.size, 40);
});

test('Filter by Agent stays in the list and contextual menu gets the three moved actions', async () => {
  const h = await harness();
  // The display settings follow the module's other actions.
  assert.deepEqual([...h.pages.at(-1).menuObject.menuItems].map(i => i.itemName), ['Refresh sessions', 'New Session', 'Usage', 'Font: Native ~10x27', 'Extra dimming: Off', 'Keys and voice commands']);
  const count = h.pages.length;
  await h.menu(9999); await h.system(5);
  assert.equal(h.pages.length, count);
  assert.match(menuItems(h)[0], /Filter by Agent/);
  await h.pick(0);
  // No title row: the Sessions toggle is followed by All agents.
  assert.equal(h.pages.at(-1).textObject[0].content, ' ');
  assert.equal(menuItems(h)[0], 'Sessions: [All] Orca Panes Unattached');
  assert.equal(menuItems(h)[1], 'All agents ✓');
});

test('Filter by Agent lists All agents, Claude, Codex, discovered agents and Hermes Agent', async () => {
  const h = await harness();
  h.api.threads = async () => [
    { handle: 'codex', title: 'Codex conversation', agent: 'codex' },
    { handle: 'open', title: 'OpenCode worker', agent: 'opencode' },
    { handle: 'gemini', title: 'Gemini conversation', agent: 'gemini' },
  ];
  const saved = [];
  // Read marks are saved on every list load; these tests check the filter writes only.
  h.bridge.setLocalStorage = async (storedKey, value) => { const key = storedKey.replace(/^demo:/, ''); if (key !== 'coding-seen') saved.push([key, value]); };
  await h.pick(0);
  // No title, divider or back row; double-click returns.
  assert.equal(JSON.stringify([...menuItems(h)]),
    JSON.stringify(['Sessions: [All] Orca Panes Unattached', 'All agents ✓', 'Claude', 'Codex', 'OpenCode', 'Gemini', 'Hermes Agent']));
  // The cursor opens on the ticked row.
  await h.scroll('up');
  assert.match(h.upgrades.at(-1).content.split('\n')[0], /^> Sessions/);
  await h.scroll('down');
  assert.match(h.upgrades.at(-1).content.split('\n')[1], /^> All agents/);
  await h.pick(4);
  assert.deepEqual(saved, [['view-provider', 'opencode']]);
  let items = menuItems(h);
  assert.equal(items.length, 3);
  assert.match(items[2], /OpenCode worker/);
  await h.pick(0);
  assert.match(menuItems(h)[4], /OpenCode ✓/);
  await h.pick(1);
  items = menuItems(h);
  assert.equal(items.length, 5);
  assert.equal(h.sends.length, 0);
});

test('saved provider filter restores even with no matching live sessions', async () => {
  const h = await harness(2, false, 'tap', 'claude');
  assert.equal(menuItems(h).length, 2);
  await h.pick(0);
  assert.equal(menuItems(h)[2], 'Claude ✓');
  assert.equal(h.sends.length, 0);
});

test('Hermes mixed models share one filter and saved reader uses confirmed voice flow', async () => {
  const h = await harness(2, true, 'hold');
  const models = ['GPT', 'Claude', 'Gemini', 'Qwen', 'Local', 'Custom', 'Other'];
  h.api.threads = async () => [
    ...models.map((model, i) => ({ handle: `hermes:${i}`, title: `Hermes ${model}`, agent: 'hermes',
      workspaceId: `profile-${i % 2}`, workspaceName: `Hermes profile ${i % 2}`, workspaceLabel: `profile ${i % 2}` })),
    { handle: 'codex', title: 'Codex regression', agent: 'codex' },
    { handle: 'claude', title: 'Claude regression', agent: 'claude' },
  ];
  await h.pick(0);
  assert.deepEqual([...menuItems(h)], ['Sessions: [All] Orca Panes Unattached', 'All agents ✓', 'Claude', 'Codex', 'Hermes Agent']);
  await h.back();
  assert.ok(menuItems(h).some(s => /^Hermes GPT/.test(s)));
  await h.pick(0); await h.pick(2);
  assert.deepEqual([...menuItems(h)].slice(2).map(row => row.split(' · ')[0]), ['Claude regression']);
  await h.pick(0); await h.pick(menuItems(h).indexOf('Hermes Agent'));
  assert.equal(menuItems(h).length, 9);
  assert.ok(menuItems(h).slice(2).every(t => t.startsWith('Hermes ')));
  h.api.history = async () => ({ source: 'hermes-transcript', text: '> Exact Hermes saved answer' });
  await h.pick(2);
  assert.ok(h.pages.at(-1).textObject.some(c => c.content.includes('Exact Hermes saved answer')));
  h.press(); await h.flush(); h.audio(); h.release(); await h.flush();
  assert.equal(h.sends.length, 0);
  await h.tap();
  assert.deepEqual(h.sends, [{ handle: 'hermes:0', text: 'A voice test.' }]);
});

test('phone message requires review and cannot be sent to a newly selected session', async () => {
  const h = await harness();
  await h.pick(2);
  h.elements.get('reply-text').value = 'Please explain the change.';
  h.elements.get('reply-form').listeners.submit({ preventDefault() {} });
  await h.back();
  await h.pick(3);
  await h.elements.get('send-reply').listeners.click();
  assert.equal(h.sends.length, 0);
  h.elements.get('reply-text').value = 'A new sentence.';
  h.elements.get('reply-form').listeners.submit({ preventDefault() {} });
  await h.elements.get('send-reply').listeners.click();
  await h.elements.get('send-reply').listeners.click();
  assert.deepEqual(h.sends, [{ handle: 'terminal-1', text: 'A new sentence.' }]);
});

test('cancelling upstream microphone flow stops capture without restarting or sending', async () => {
  const h = await harness(2, true);
  await h.pick(2);
  h.press();
  await h.flush();
  assert.deepEqual(h.mic, [true]);
  await h.back();
  assert.deepEqual(h.mic, [true, false]);
  assert.equal(h.sends.length, 0);
});

test('unknown and partial glasses status keep the one-second reader cadence', async () => {
  const h = await harness();
  await h.pick(2);
  const status = h.elements.get('glasses-device-status');
  const readerTimers = () => [...h.timers.keys()].map(id => h.intervalDelays.get(id));
  assert.equal(h.statusSubscriptions(), 1);
  assert.equal(status.hidden, true);
  assert.deepEqual(readerTimers(), [1000]);
  await h.deviceStatus({ connectType: 'connected' });
  assert.equal(status.textContent, 'Glasses: connected');
  assert.deepEqual(readerTimers(), [1000], 'SDK defaults do not turn missing wearing into false');
  await h.deviceStatus({ connectType: 'none' });
  assert.equal(status.hidden, true);
  assert.deepEqual(readerTimers(), [1000]);
});

test('a wear report can slow refresh only after the SDK has reported worn in this session', async () => {
  const h = await harness(2, false, 'tap', '', 0, false, '', '', '', {
    deviceInfo: parse => ({ model: 'g2', status: parse({ connectType: 'connected', isWearing: false, batteryLevel: 80 }) }),
  });
  await h.pick(2);
  const status = h.elements.get('glasses-device-status');
  const readerTimers = () => [...h.timers.keys()].map(id => h.intervalDelays.get(id));
  assert.equal(status.textContent, 'Glasses: connected · 80%');
  assert.deepEqual(readerTimers(), [1000]);
  await h.deviceStatus({ connectType: 'connected', isWearing: false, batteryLevel: 80 });
  assert.equal(status.textContent, 'Glasses: connected · 80%');
  assert.deepEqual(readerTimers(), [1000]);
  await h.deviceStatus({ connectType: 'connected', isWearing: true, batteryLevel: 80 });
  assert.deepEqual(readerTimers(), [1000]);
  await h.deviceStatus({ connectType: 'connected', isWearing: false, batteryLevel: 80 });
  assert.equal(status.textContent, 'Glasses: connected · 80% · not worn');
  assert.deepEqual(readerTimers(), [30000, 1000]);
});

test('away glasses refresh slowly while phone reply controls keep updating, then refresh immediately on return', async () => {
  const h = await harness(2, false, 'tap', '', 0, false, '', '', '', {
    deviceInfo: parse => ({ model: 'g2', status: parse({ connectType: 'connected', isWearing: false, isInCase: true, batteryLevel: 80 }) }),
  });
  await h.pick(2);
  const status = h.elements.get('glasses-device-status');
  const timer = delay => [...h.timers].find(([id]) => h.intervalDelays.get(id) === delay)?.[1];
  assert.equal(status.textContent, 'Glasses: connected · 80% · in case');
  assert.ok(timer(30000), 'an initial in-case report slows the first poll without a prior worn report');
  let reads = 0;
  h.api.thread = async () => { reads++; return { text: 'New terminal output' }; };
  h.api.activity = async () => ({ state: 'waiting', readOnly: true });
  await timer(1000)();
  assert.equal(h.elements.get('composer').hidden, true, 'phone reply controls still learn when the session becomes read-only');
  assert.equal(reads, 0, 'the phone tick does not refresh the glasses transcript');
  await h.deviceStatus({ connectType: 'connected', isWearing: true, isInCase: true, batteryLevel: 82 });
  assert.match(status.textContent, /in case/);
  assert.ok(timer(30000));
  await h.deviceStatus({ connectType: 'disconnected' });
  assert.equal(status.textContent, 'Glasses: disconnected');
  assert.ok(timer(30000));
  await h.deviceStatus({ connectType: 'connected', isWearing: true, isInCase: false, batteryLevel: 82 });
  assert.equal(timer(30000), undefined);
  assert.ok(timer(1000));
  assert.equal(reads, 1);
  assert.match(h.upgrades.findLast(u => u.containerName === 'body').content, /New terminal output/);
  const diagnostic = h.elements.get('diag').textContent;
  assert.match(diagnostic, /disconnected/);
  assert.match(diagnostic, /battery=82, worn=true, in case=false/);
  await h.deviceStatus({ connectType: 'connected', isWearing: true, isInCase: false, batteryLevel: 82 });
  assert.equal(h.elements.get('diag').textContent, diagnostic, 'duplicate status emits no diagnostic');
});

test('a device event wins over a delayed initial SDK response', async () => {
  let finish;
  const h = await harness(2, false, 'tap', '', 0, false, '', '', '', {
    deviceInfo: parse => new Promise(resolve => {
      finish = () => resolve({ model: 'g2', status: parse({ connectType: 'disconnected' }) });
    }),
  });
  await h.deviceStatus({ connectType: 'connected', batteryLevel: 60 });
  finish();
  await h.flush();
  assert.equal(h.elements.get('glasses-device-status').textContent, 'Glasses: connected · 60%');
});

test('foreground exit and phone hiding cancel a missed release and the next hold records', async () => {
  for (const leave of [h => h.system(5), h => h.visibility('hidden')]) {
    const h = await harness(2, true);
    await h.pick(2);
    h.press();
    await h.flush();
    h.audio();
    await leave(h);
    h.release(); // A stale release cannot finalize or submit the cancelled recording.
    await h.flush();
    assert.equal(h.pages.at(-1).textObject[1].content, 'Content terminal-0');
    assert.deepEqual(h.mic, [true, false]);
    assert.deepEqual(h.transcriptions, []);
    assert.deepEqual(h.sends, []);
    assert.deepEqual(h.choices, []);
    await h.visibility('visible');
    h.press();
    await h.flush();
    assert.deepEqual(h.mic, [true, false, true]);
    await h.back();
  }
});

test('Hey Jarvis defaults off, pauses for wear and foreground changes, and yields to hold-to-talk', async () => {
  const packets = [];
  const h = await harness(2, true, 'tap', '', 0, false, '', '', '', {
    capabilities: { wakeWord: true },
    wakeWord: async (id, action, pcm) => { packets.push({ id, action, bytes: pcm.length }); return { detected: false }; },
  });
  const toggle = h.elements.get('wake-word-enabled');
  const status = h.elements.get('wake-status');
  assert.equal(toggle.checked, false);
  assert.equal(status.hidden, true);
  h.audio();
  await h.flush();
  assert.deepEqual(packets, []);
  assert.deepEqual(h.mic, []);

  await h.deviceStatus({ connectType: 'connected', isWearing: false });
  toggle.checked = true;
  toggle.dispatchEvent({ type: 'change' });
  await h.flush();
  assert.deepEqual(h.mic, [true], 'an unverified negative wear reading must not strand an enabled microphone');
  assert.equal(status.textContent, 'Standby · say Hey Jarvis');
  assert.equal(status.classList.contains('wake-alert'), false);
  await h.deviceStatus({ connectType: 'connected', isWearing: true });
  assert.deepEqual(h.mic, [true]);
  assert.equal(h.elements.get('wake-indicator').textContent, 'Standby · say Hey Jarvis');
  h.audio();
  await h.flush();
  assert.ok(packets.filter(p => p.action === 'score').every(p => p.bytes % 2560 === 0));

  await h.pick(2);
  h.press();
  await h.flush();
  assert.deepEqual(h.mic, [true, false, true], 'wake capture closes before the regular dictation opens');
  assert.equal(status.textContent, 'Listening paused: another action is in progress');
  assert.equal(status.classList.contains('wake-alert'), true);
  h.audio();
  h.release();
  await h.flush();
  assert.match(voiceBody(h), /A voice test/);
  assert.equal(h.mic.at(-1), false);
  await h.back();
  assert.equal(h.mic.at(-1), true, 'wake listening resumes after dictation review');
  await h.deviceStatus({ connectType: 'connected', isWearing: false });
  assert.equal(h.mic.at(-1), false);
  assert.equal(h.elements.get('wake-indicator').hidden, true);
  assert.equal(status.textContent, 'Listening paused: glasses are not being worn');
  await h.deviceStatus({ connectType: 'disconnected' });
  assert.equal(status.textContent, 'Listening paused: glasses not connected');
  assert.equal(status.classList.contains('wake-alert'), true);
  await h.deviceStatus({ connectType: 'connecting' });
  assert.equal(status.textContent, 'Listening paused: glasses not connected');
  assert.equal(h.mic.at(-1), false);
  await h.deviceStatus({ connectType: 'connected' });
  assert.equal(status.textContent, 'Standby · say Hey Jarvis', 'a connection report without wear data clears the stale negative');
  assert.equal(status.classList.contains('wake-alert'), false);
  assert.equal(h.mic.at(-1), true);
  await h.system(5);
  assert.equal(h.mic.at(-1), false);
  assert.equal(status.textContent, 'Listening paused: glasses are showing another screen');
  assert.equal(status.classList.contains('wake-alert'), true);
  await h.system(4);
  assert.equal(h.mic.at(-1), true);
  await h.visibility('hidden');
  assert.equal(status.textContent, 'Listening paused: the Even app is hidden on the phone');
  assert.equal(h.mic.at(-1), false);
  h.audio();
  await h.flush();
  assert.equal(h.mic.at(-1), false, 'glasses audio cannot override phone visibility');
  await h.visibility('visible');
  assert.equal(status.textContent, 'Standby · say Hey Jarvis');
  h.pagehide();
  await h.flush();
  assert.equal(status.textContent, 'Listening paused: the HUD Desk page is hidden');
  assert.equal(h.mic.at(-1), false);
  h.pageshow();
  await h.flush();
  assert.equal(status.textContent, 'Standby · say Hey Jarvis');
  h.pagehide();
  await h.visibility('visible');
  assert.equal(status.textContent, 'Standby · say Hey Jarvis', 'a visible signal can follow pagehide without a hidden signal');
  await h.visibility('hidden');
  h.pagehide();
  await h.visibility('visible');
  assert.equal(status.textContent, 'Standby · say Hey Jarvis', 'unlock can deliver visibilitychange without pageshow');
});

function hiddenWakeHarness(initialVisibility = 'hidden') {
  return harness(2, true, 'tap', '', 0, false, '', '', '', {
    initialVisibility,
    capabilities: { wakeWord: true }, storage: { 'wake-word-enabled': 'on' },
    wakeWord: async () => ({ detected: false }),
  });
}

function wakePhoneTimers(h) {
  return [...h.timers].filter(([id]) => h.intervalDelays.get(id) === 2000).map(([, fn]) => fn);
}

const phoneResumeChecks = {
  pageshow: h => h.pageshow(),
  focus: h => h.focus(),
  pointerdown: h => h.tapPage(undefined, 'pointerdown'),
  touchstart: h => h.tapPage(undefined, 'touchstart'),
  click: h => h.tapPage(),
  'status tap': h => h.tapPage(h.elements.get('wake-status')),
  FOREGROUND_ENTER: h => h.system(4),
  'paused timer': h => {
    const checks = wakePhoneTimers(h);
    assert.equal(checks.length, 1);
    checks[0]();
  },
};

for (const [cause, check] of Object.entries(phoneResumeChecks)) {
  test(`Hey Jarvis rechecks live phone visibility on ${cause} when visibilitychange is missing`, async () => {
    const h = await hiddenWakeHarness();
    const status = h.elements.get('wake-status');
    assert.equal(status.textContent, 'Listening paused: the Even app is hidden on the phone');
    await check(h);
    await h.flush();
    assert.equal(status.textContent, 'Listening paused: the Even app is hidden on the phone');
    assert.deepEqual(h.mic, [], 'the fallback cannot open the mic while the phone is hidden');

    h.setVisibility('visible');
    await check(h);
    await h.flush();
    assert.equal(status.textContent, 'Standby · say Hey Jarvis');
    assert.deepEqual(h.mic, [true]);
    assert.equal(wakePhoneTimers(h).length, 0);
    const log = `Hey Jarvis foreground: phone visible (${cause})`;
    assert.equal(h.elements.get('diag').textContent.split('\n').filter(line => line === log).length, 1);
  });
}

test('Hey Jarvis recovers from a missed pageshow with a visible edge or a visible phone interaction', async () => {
  const h = await hiddenWakeHarness('visible');
  const status = h.elements.get('wake-status');
  h.pagehide();
  await h.system(4);
  phoneResumeChecks['paused timer'](h);
  assert.equal(status.textContent, 'Listening paused: the HUD Desk page is hidden');
  assert.deepEqual(h.mic, [true, false], 'a steady visible reading or glasses entry does not undo pagehide');

  h.setVisibility('hidden');
  phoneResumeChecks['paused timer'](h);
  h.setVisibility('visible');
  phoneResumeChecks['paused timer'](h);
  await h.flush();
  assert.equal(status.textContent, 'Standby · say Hey Jarvis');

  h.pagehide();
  await h.tapPage(status);
  assert.equal(status.textContent, 'Standby · say Hey Jarvis');
  assert.match(h.elements.get('diag').textContent, /Hey Jarvis foreground: page shown \(status tap\)/);
});

test('Hey Jarvis phone recovery leaves backgrounded and exited glasses paused', async () => {
  const h = await hiddenWakeHarness();
  const status = h.elements.get('wake-status');
  await h.system(5);
  h.setVisibility('visible');
  await h.tapPage(status);
  assert.equal(status.textContent, 'Listening paused: glasses are showing another screen');
  assert.deepEqual(h.mic, []);
  await h.tap();
  assert.equal(status.textContent, 'Standby · say Hey Jarvis');

  await h.system(7);
  h.pagehide();
  await h.tapPage(status);
  h.focus();
  await h.flush();
  assert.equal(status.textContent, 'Listening paused: HUD Desk closed on the glasses');
  assert.deepEqual(h.mic, [true, false]);
});

test('Hey Jarvis stays armed until the glasses actually exit the HUD', async () => {
  const h = await harness(2, true, 'tap', '', 0, false, '', '', '', {
    capabilities: { wakeWord: true }, storage: { 'wake-word-enabled': 'on', 'hud-start': 'on' },
    wakeWord: async () => ({ detected: false }),
  });
  const status = h.elements.get('wake-status');
  await h.back();
  assert.equal(h.exited(), 1, 'double-click opens the host confirmation');
  assert.equal(status.textContent, 'Standby · say Hey Jarvis', 'confirmation alone does not mean the glasses left the HUD');
  await h.system(5);
  assert.equal(status.classList.contains('wake-alert'), true);
  assert.equal(h.mic.at(-1), false);
  await h.tap();
  assert.equal(status.textContent, 'Standby · say Hey Jarvis', 'a HUD click proves the exit confirmation did not close the app');
  await h.system(7);
  await h.tap();
  h.audio();
  await h.deviceStatus({ connectType: 'connected', isWearing: true });
  h.pageshow();
  await h.visibility('visible');
  assert.equal(status.textContent, 'Listening paused: HUD Desk closed on the glasses');
  assert.equal(h.mic.at(-1), false);
});

test('Hey Jarvis recovers from missing FOREGROUND_ENTER using glasses input only', async () => {
  const h = await harness(2, true, 'tap', '', 0, false, '', '', '', {
    capabilities: { wakeWord: true }, storage: { 'wake-word-enabled': 'on' },
    wakeWord: async () => ({ detected: false }),
  });
  const status = h.elements.get('wake-status');
  for (const input of [() => h.system(0), () => h.scroll('down'), () => h.menu(-1), () => h.pickRow(1), () => h.audio()]) {
    await h.system(5);
    await h.system(5);
    await h.system(8); // IMU report
    h.audio(32000, 1); // Phone microphone
    await h.deviceStatus({ connectType: 'connected', batteryLevel: 82, isWearing: true });
    assert.equal(status.textContent, 'Listening paused: glasses are showing another screen');
    const lines = () => h.elements.get('diag').textContent.split('\n').filter(line => line.startsWith('Hey Jarvis foreground'));
    assert.equal(lines().at(-1), 'Hey Jarvis foreground: glasses background (FOREGROUND_EXIT)');
    assert.notEqual(lines().at(-2), lines().at(-1), 'duplicate exit produces no duplicate diagnostic');
    await input();
    await h.flush();
    assert.equal(status.textContent, 'Standby · say Hey Jarvis');
    assert.match(lines().at(-1), /^Hey Jarvis foreground: glasses foreground \((?:glasses input|menu input|glasses audio)\)$/);
  }
  await h.system(6);
  await h.system(5);
  h.audio();
  await h.flush();
  assert.equal(status.textContent, 'Listening paused: HUD Desk closed on the glasses');
  assert.equal(h.mic.at(-1), false);
});

test('Hey Jarvis uses an accepted page rebuild only if it was sent after the latest exit', async () => {
  const h = await harness(2, true, 'tap', '', 0, false, '', '', '', {
    capabilities: { wakeWord: true }, storage: { 'wake-word-enabled': 'on', 'hud-start': 'on' },
    wakeWord: async () => ({ detected: false }),
  });
  const status = h.elements.get('wake-status');
  const rebuild = h.bridge.rebuildPageContainer;
  const deferred = Promise.withResolvers();
  const sent = Promise.withResolvers();
  h.bridge.rebuildPageContainer = async page => {
    sent.resolve();
    await deferred.promise;
    return rebuild(page);
  };
  await h.system(4); // Repaints the current page in response to host entry.
  await sent.promise;
  await h.system(5);
  deferred.resolve();
  await h.flush();
  assert.equal(status.textContent, 'Listening paused: glasses are showing another screen');
  h.bridge.rebuildPageContainer = rebuild;
  await h.phone().setModule('coding');
  await h.flush();
  assert.equal(status.textContent, 'Standby · say Hey Jarvis');
  assert.match(h.elements.get('diag').textContent, /Hey Jarvis foreground: glasses foreground \(page rebuild\)/);
});

test('Hey Jarvis shows an unavailable detector in the same red as the device alerts', async () => {
  const h = await harness(2, true, 'tap', '', 0, false, '', '', '', { storage: { 'wake-word-enabled': 'on' } });
  const status = h.elements.get('wake-status');
  assert.match(status.textContent, /^Wake word unavailable/);
  assert.equal(status.classList.contains('wake-alert'), true);
  assert.match(readFileSync(new URL('../app/index.html', import.meta.url), 'utf8'),
    /#wake-status\.wake-alert\s*\{\s*color:\s*var\(--bad-text\)/);
});

test('Jarvis numbers visible native rows and selects the exact row without repainting the list', async () => {
  const h = await harness(2, true, 'tap', '', 0, false, '', '', '', {
    capabilities: { wakeWord: true },
    storage: { 'wake-word-enabled': 'on' },
    wakeWord: async (_id, action) => ({ detected: action === 'score' }),
    wakeText: 'Select four.',
  });
  const pages = h.pages.length;
  h.audio(10240);
  await h.flush();
  assert.equal(h.pages.length, pages, 'native row labels need no page change');
  assert.match(container(h, 'body').content, /3\. Session 0[\s\S]+4\. Session 1/);
  assert.equal(h.transcriptions.length, 0);
  const cue = h.pages.length;
  h.audio(80000 /* COMMAND_MS 2.5 s of 16 kHz PCM16 fills the command buffer */);
  await h.flush();
  assert.deepEqual(h.transcriptions.map(pcm => pcm.length), [80000]);
  assert.equal(h.pages.length, cue + 1, 'the target follows the Jarvis cue without repainting the source list');
  assert.match(h.pages.at(-1).textObject[1].content, /Content terminal-1/);
  assert.equal(h.mic.at(-1), false);
  assert.deepEqual(h.sends, []);
});

const wakePaging = {
  storage: { 'wake-word-enabled': 'on' },
  wakeWord: async (_id, action) => action === 'score' ? { detected: true, capture: true }
    : { detected: false, ...(action === 'capture' && { endBytes: 5120 }) },
};

test('Jarvis Understanding skips exact commands and executes a valid high-confidence choice', async () => {
  const calls = [];
  const h = await harness(25, true, 'tap', '', 0, false, '', '', '', {
    ...wakePaging, capabilities: { wakeWord: true, wakeIntent: true },
    wakeIntent: async (messages, ids) => {
      calls.push({ request: JSON.parse(messages[1].content), ids: [...ids] });
      return { first: 'previous', second: 'NOT_NAVIGATION', confidence: 97, alternative: 3 };
    },
  });
  await sayWake(h, 'Next page.');
  assert.equal(calls.length, 0);
  assert.equal(h.elements.get('wake-intent-last').hidden, true);
  await sayWake(h, 'Turn back one sheet.');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].request.transcript, 'Turn back one sheet.');
  assert.ok(calls[0].ids.includes('previous'));
  assert.ok(!calls[0].ids.includes('archive'));
  assert.doesNotMatch(JSON.stringify(calls[0].request.choices), /Session 0/);
  // A navigation shows no result on the glasses (the popup closes); the phone's Last result keeps the score.
  assert.doesNotMatch(jarvisShown(h), /Ollama/);
  assert.match(h.elements.get('wake-intent-last').textContent, /Last result · .+ · Ollama · “Turn back one sheet\.” · .+ 97% · .+ 3%/);
});

// 2026-12-16, Eugene: "strip it down to the bare bones and use JARVIS only for navigation. not even to open stock
// pages" (docs/jarvis-navigation.md). Lookups, price questions, mail actions, "ask Claude ..." and new chat all end at
// "Not a navigation command": no AI Chat session, no phone AI request, no Markets lookup. With Understanding on, the
// only outbound request is the local classifier, whose choices are navigation commands plus NOT_NAVIGATION.
const NOT_NAVIGATION_SENTENCES = ["what's happening with NVIDIA", 'why is nvidia share price dropping', 'look up nvidia',
  'what is the price of bitcoin', 'ask Claude what time it is', 'archive mail', 'new chat'];
for (const understanding of ['off', 'local']) {
  test(`Jarvis: lookups, price questions, mail actions and AI requests end at Not a navigation command (Understanding ${understanding})`, async () => {
    const fake = fakeAi(), intents = [], phoneFetches = [], lookups = [];
    const markets = demoMarketsSource();
    const lookup = markets.lookup;
    markets.lookup = async (...args) => { lookups.push(args); return lookup ? lookup(...args) : []; };
    const h = await harness(25, true, 'tap', '', 0, false, '', '', '', {
      ...wakePaging, ai: fake.api, markets,
      capabilities: { wakeWord: true, wakeIntent: true, modules: ['coding', 'email', 'ai', 'markets'], ai: ['local', 'claude'] },
      // A stored 'Send unmatched questions to AI Chat' from 1.0.388 is ignored.
      storage: { ...wakePaging.storage, 'wake-understanding': understanding, 'wake-chat-fallback': 'on' },
      phoneAiBackend: new Map(),
      phoneAiFetch: async (url, init) => { phoneFetches.push([url, init?.body]); return Response.json({ data: [] }); },
      wakeIntent: async (messages, ids) => {
        intents.push({ system: messages[0].content, ids: [...ids] });
        return { first: 'NOT_NAVIGATION', second: ids[0], confidence: 97, alternative: 3 };
      },
    });
    assert.equal(h.elements.get('wake-chat-fallback'), undefined, 'the AI Chat fallback setting is gone');
    for (const text of NOT_NAVIGATION_SENTENCES) {
      await sayWake(h, text);
      assert.equal(jarvisShown(h), 'JARVIS / Not a navigation command', text);
    }
    assert.equal(fake.calls.filter(call => call[0] === 'create' || call[0] === 'send').length, 0, 'no AI Chat session or message');
    assert.deepEqual(phoneFetches.filter(([, body]) => body), [], 'no phone AI request');
    assert.deepEqual(lookups, [], 'no Markets lookup');
    assert.equal(intents.length, understanding === 'local' ? NOT_NAVIGATION_SENTENCES.length : 0);
    for (const { system, ids } of intents) {
      assert.ok(ids.includes('NOT_NAVIGATION'));
      for (const removed of ['FALLBACK_CHAT', 'MARKETS_LOOKUP', 'UNKNOWN', 'archive', 'star', 'newChat']) assert.ok(!ids.includes(removed), removed);
      assert.doesNotMatch(system, /FALLBACK_CHAT|AI Chat/);
    }
  });
}

// A repeated "Hey Jarvis" (Eugene, 2026-12-16): an acknowledgement and a fresh command window, never Understanding
// or "Not a navigation command". A wake with no speech returns to standby with nothing shown.
test('Jarvis acknowledges a repeated wake word without Understanding and re-arms; a no-speech wake shows standby', async () => {
  const intents = [], actions = [];
  let noSpeech = false;
  const acks = ['Yes?', "I'm here", 'Ready and waiting', 'At your service', 'More work, master?', 'Still here', 'Go ahead',
    'All ears', 'Listening, sir', 'Standing by'];
  const h = await harness(25, true, 'tap', '', 0, false, '', '', '', {
    ...wakePaging, capabilities: { wakeWord: true, wakeIntent: true },
    storage: { ...wakePaging.storage, 'wake-understanding': 'local', 'wake-follow-up': 'off' },
    wakeWord: async (id, action) => {
      actions.push(action);
      if (action === 'follow') return { detected: false, capture: true };
      if (action === 'capture' && noSpeech) return { detected: false, endBytes: 0, noSpeech: true };
      // In the follow-up window the bridge reports the reply's onset with the end.
      if (action === 'capture' && actions.includes('follow') && actions.at(-2) !== 'score') {
        return { detected: false, startBytes: 0, endBytes: 5120 };
      }
      return wakePaging.wakeWord(id, action);
    },
    wakeIntent: async (...args) => { intents.push(args); return { first: 'NOT_NAVIGATION', second: 'next', confidence: 97, alternative: 3 }; },
  });
  let previous;
  for (const [i, text] of ['Hey Jarvis.', 'Jarvis?', 'OK, Jarvis!'].entries()) {
    // The wake takes two packets (score, then capture); a follow-up reply ends in one packet, so a second packet would
    // be a further reply (and a further acknowledgement).
    if (i === 0) await sayWake(h, text, false);
    else {
      h.api.transcribe = async () => ({ text });
      h.audio(5120); await h.flush();
    }
    const caption = jarvisShown(h);
    const ack = acks.find(item => caption.includes(item));
    assert.ok(ack, `${text}: ${caption}`);
    assert.notEqual(ack, previous, 'never the same acknowledgement twice in a row');
    assert.doesNotMatch(caption, /Not a navigation command/);
    previous = ack;
    assert.equal(actions.at(-1), 'follow', `${text}: a fresh command window, with the follow-up window Off`);
  }
  assert.equal(intents.length, 0, 'no Understanding call for the wake word');
  // The follow-up window ends; a new wake hears nothing.
  for (const [, timer] of [...h.timeouts]) if (timer.delay > 1000) timer.fn();
  await h.flush();
  noSpeech = true;
  let transcribed = 0;
  h.api.transcribe = async () => { transcribed++; return { text: 'never' }; };
  h.audio(5120); await h.flush();
  h.audio(5120); await h.flush();
  assert.equal(transcribed, 0, 'nothing to transcribe');
  const restart = [...h.timeouts].find(([, timer]) => timer.delay === 0);
  assert.ok(restart, 'the wake listener resumes');
  h.timeouts.delete(restart[0]);
  restart[1].fn();
  await h.flush();
  assert.doesNotMatch(container(h, 'jarvis-caption').content, /Not a navigation command/);
  assert.equal(container(h, 'jarvis-caption').content.trim(), 'Standby · say Hey Jarvis', 'back to standby');
  assert.equal(intents.length, 0);
});

test('Jarvis puts both Understanding scores in the picker and shows the top score on retry', async () => {
  let answer = { first: 'previous', second: 'commands', confidence: 56, alternative: 44 };
  const h = await harness(25, true, 'tap', '', 0, false, '', '', '', {
    ...wakePaging, capabilities: { wakeWord: true, wakeIntent: true },
    wakeWord: async (id, action) => action === 'follow' ? { capture: true } : wakePaging.wakeWord(id, action),
    wakeIntent: async (_messages, ids) => {
      assert.ok(ids.includes(answer.first) && ids.includes(answer.second), ids.join(','));
      return answer;
    },
  });
  await sayWake(h, 'Next page.');
  await sayWake(h, 'Turn back one sheet.', false);
  assert.match(h.pages.at(-1).textObject.map(box => box.content).join('\n'), /1\. .+ 56%[\s\S]+2\. .+ 44%/);
  await h.tap();
  assert.doesNotMatch(jarvisShown(h), /Ollama/);
  answer = { first: 'NOT_NAVIGATION', second: 'commands', confidence: 40, alternative: 30 };
  await h.debounce();
  await sayWake(h, 'Perhaps something over there.');
  // No score badge in the popup; the phone's Last result keeps the scores.
  assert.equal(jarvisShown(h), 'JARVIS / Not a navigation command');
  assert.match(h.elements.get('wake-intent-last').textContent, /40%/);
});

function jevSettingsFixture() {
  const { document, window } = parseHTML(readFileSync(new URL('../app/index.html', import.meta.url), 'utf8'));
  const mount = document.getElementById('wake-jev-key');
  const select = document.getElementById('wake-understanding');
  Object.defineProperty(select, 'value', { value: 'local', writable: true });
  return { mount, select, window, elements: { 'wake-jev-key': mount, 'wake-understanding': select } };
}

test('Jarvis shows bridge-held TypeSafe key controls and only sends unmatched speech to Jev', async () => {
  const { mount, select, window, elements } = jevSettingsFixture();
  const writes = [], transcripts = [];
  let saved = false;
  let blocked = false;
  const h = await harness(25, true, 'tap', '', 0, false, '', '', '', {
    ...wakePaging, paired: true,
    storage: { ...wakePaging.storage, code: 'eho1.fixture.code', 'wake-understanding': 'jev' },
    elements,
    capabilities: { wakeWord: true, wakeIntent: true, wakeJev: true },
    wakeJevKey: async key => {
      if (key !== undefined) { writes.push(key); saved = key !== null; }
      return { saved, calls: transcripts.length };
    },
    wakeJev: async request => {
      transcripts.push(request.transcript);
      if (blocked) return { calls: transcripts.length, result: null, reason: 'http', status: 429 };
      return { calls: transcripts.length, result: { first: 'previous', second: 'NOT_NAVIGATION', confidence: 98, alternative: 2 } };
    },
  });
  const press = async name => {
    const button = [...mount.querySelectorAll('button')].find(item => item.textContent === name);
    assert.ok(button, name);
    button.dispatchEvent(new window.Event('click'));
    await h.flush();
  };
  assert.match(select.querySelector('option[value="jev"]').textContent, /TypeSafe Jev/);
  assert.equal(h.elements.get('wake-jev-unavailable').hidden, true);
  const fixtureKey = 'fixture-typesafe-app-key';
  mount.querySelector('input').value = fixtureKey;
  await press('Save on PC');
  assert.match(mount.textContent, /Saved on PC/);
  assert.equal(mount.querySelector('input'), null);
  assert.ok(!mount.innerHTML.includes(fixtureKey));
  assert.ok(!JSON.stringify([...h.storage]).includes(fixtureKey));
  // Key changes retire a recording and schedule the wake listener anew.
  await h.debounce();
  await sayWake(h, 'Next page.');
  assert.equal(transcripts.length, 0);
  await sayWake(h, 'Turn back one sheet.');
  assert.deepEqual(transcripts, ['Turn back one sheet.']);
  assert.doesNotMatch(jarvisShown(h), /Jev/, 'a navigation closes the popup; the phone keeps the score');
  assert.match(h.elements.get('wake-jev-status').textContent, /: 1$/);
  blocked = true;
  await sayWake(h, 'Turn back one sheet.');
  assert.match(h.elements.get('wake-intent-last').textContent, /Jev · “Turn back one sheet\.” · HTTP 429/);
  assert.match(h.elements.get('wake-jev-status').textContent, /: 2$/);
  await press('Replace');
  assert.equal(mount.querySelector('input').value, '');
  await press('Cancel');
  await press('Remove key');
  assert.deepEqual(writes, [fixtureKey, null]);
  assert.ok(mount.querySelector('input'));
});

test('Jarvis hides Jev on an unpaired phone and leaves the saved preference available for reconnect', async () => {
  const { select, elements } = jevSettingsFixture();
  const h = await harness(4, true, 'tap', '', 0, false, '', '', '', {
    storage: { code: '', 'wake-understanding': 'jev' },
    elements,
    wakeJevKey: () => assert.fail('no bridge key request on an unpaired phone'),
  });
  assert.equal(select.querySelector('option[value="jev"]'), null);
  assert.equal(h.elements.get('wake-understanding').value, 'off');
  assert.equal(h.elements.get('wake-jev-unavailable').hidden, false);
  assert.equal(h.storage.get('wake-understanding'), 'jev');
});

test('Jarvis offers Jev Router without a PC and shows the OpenRouter key hint', async () => {
  const { select, elements, window } = jevSettingsFixture();
  const requests = [];
  const h = await harness(4, true, 'tap', '', 0, false, '', '', '', {
    storage: { code: '', 'wake-understanding': 'jev-openrouter' },
    elements, phoneAiBackend: new Map(),
    phoneAiFetch: async (...args) => { requests.push(args); return Response.json({ data: [] }); },
  });
  assert.ok(select.querySelector('option[value="jev-openrouter"]'));
  assert.equal(select.value, 'jev-openrouter');
  assert.equal(h.elements.get('wake-jev-router-price').hidden, false);
  assert.equal(h.elements.get('wake-jev-unavailable').hidden, true);
  assert.equal(h.elements.get('wake-phone-talk').hidden, true);
  assert.match(h.elements.get('wake-understanding-hint').textContent, /Save an OpenRouter key under AI Chat/);
  select.value = 'off';
  select.dispatchEvent(new window.Event('change'));
  await h.flush();
  assert.equal(h.elements.get('wake-jev-router-price').hidden, true);
  assert.doesNotMatch(h.elements.get('wake-understanding-hint').textContent, /Save an OpenRouter key/);
  assert.equal(requests.length, 0);
});

test('Jarvis migrates the removed phone Understanding setting to Off even with a saved key', async () => {
  const { select, elements } = jevSettingsFixture();
  const requests = [];
  const h = await harness(25, true, 'tap', '', 0, false, '', '', '', {
    ...wakePaging, paired: true, capabilities: { wakeWord: true, wakeIntent: true, wakeJev: true }, elements,
    storage: { ...wakePaging.storage, code: 'eho1.fixture.code', 'wake-understanding': 'openrouter',
      'ai-openrouter-phone-key': 'fixture-phone-understanding-key' },
    phoneAiBackend: new Map(),
    phoneAiFetch: async (_url, init) => {
      if (init?.body) requests.push('phone');
      return Response.json({ data: [] });
    },
    wakeIntent: async () => { requests.push('local'); },
    wakeJev: async () => { requests.push('jev'); },
  });
  assert.deepEqual([...select.options].map(option => option.value), ['local', 'jev', 'jev-openrouter', 'off']);
  assert.equal(select.value, 'off');
  assert.equal(h.storage.get('wake-understanding'), 'off');
  await sayWake(h, 'Next page.');
  await sayWake(h, 'Turn back one sheet.');
  assert.match(jarvisShown(h), /Not a navigation command/);
  assert.equal(h.elements.get('wake-intent-last').hidden, true);
  assert.deepEqual(requests, []);
});

test('Jarvis Jev Router uses the AI Chat key and falls back on a timeout, invalid response, or missing key', async () => {
  const key = 'fixture-phone-understanding-key';
  for (const [failure, reason] of [['timeout', 'Timed out'], ['invalid', 'Invalid answer'], ['missing key', 'No key saved'], ['http', 'HTTP 429']]) {
    const requests = [], bridgeRequests = [];
    const h = await harness(25, true, 'tap', '', 0, false, '', '', '', {
      ...wakePaging, paired: true, capabilities: { wakeWord: true, wakeIntent: true, wakeJev: true },
      elements: jevSettingsFixture().elements,
      storage: { ...wakePaging.storage, code: 'eho1.fixture.code', 'wake-understanding': 'jev-openrouter',
        'ai-openrouter-phone-key': failure === 'missing key' ? '' : key },
      phoneAiBackend: new Map(),
      phoneAiFetch: async (url, init) => {
        if (!init?.body) return Response.json({ data: [] });
        requests.push({ url, init });
        if (failure === 'timeout') throw new DOMException(`Simulated timeout for ${key}`, 'TimeoutError');
        if (failure === 'http') return new Response(key, { status: 429 });
        return Response.json({ choices: [{ finish_reason: 'stop', message: { content: key } }] });
      },
      wakeIntent: async (...args) => { bridgeRequests.push(args); },
      wakeJev: async (...args) => { bridgeRequests.push(args); },
      wakeJevKey: async (...args) => { bridgeRequests.push(args); },
    });
    await sayWake(h, 'Next page.');
    assert.equal(requests.length, 0, 'built-in grammar runs first');
    await sayWake(h, 'Turn back one sheet.');
    assert.equal(requests.length, failure === 'missing key' ? 0 : 1, failure);
    if (requests.length) {
      assert.equal(requests[0].url, 'https://openrouter.ai/api/v1/chat/completions');
      assert.equal(requests[0].init.headers.Authorization, `Bearer ${key}`);
      assert.ok(requests[0].init.signal);
      assert.equal(JSON.parse(requests[0].init.body).model, 'typesafe/jev-router');
    }
    assert.equal(jarvisShown(h), 'JARVIS / Not a navigation command');
    const last = h.elements.get('wake-intent-last').textContent;
    assert.ok(last.includes(`Jev Router · “Turn back one sheet.” · ${reason}`), last);
    assert.deepEqual(bridgeRequests, []);
    assert.equal(JSON.stringify([last, h.elements.get('diag').textContent, h.diagPages]).includes(key), false);
  }
});

async function sayWake(h, text, restartListener = true) {
  h.api.transcribe = async () => ({ text });
  h.audio(5120); await h.flush();
  h.audio(5120); await h.flush();
  if (!restartListener) return;
  const restart = [...h.timeouts].find(([, timer]) => timer.delay === 0);
  assert.ok(restart, 'wake listener can resume');
  h.timeouts.delete(restart[0]);
  restart[1].fn();
  await h.flush();
}

test('Jarvis home fits a native line on native lists/text, omits native overlays on pixel pages, and keeps long captions on one line', async () => {
  const h = await harness(5, true, 'tap', '', 0, false, '', '', '', {
    ...wakePaging, capabilities: { wakeWord: true },
  });
  const checkNativeListHome = () => {
    const box = container(h, 'jarvis-caption');
    assert.equal(box.content.trim(), 'Standby · say Hey Jarvis', 'steady Jarvis marker in Row 0 middle');
    assert.equal(box.xPosition, 185);
    assert.equal(box.yPosition, 0);
    assert.equal(box.isEventCapture, 0);
    assert.ok(mirrorExports.NATIVE_LINE <= box.height - 2 * box.paddingLength);
    assert.ok(h.pages.at(-1).textObject.every(item => item.containerName !== 'jarvis-hint'), 'no y230 hint overlay');
  };
  checkNativeListHome();
  await sayWake(h, 'Wide words\nthat go past the available width. '.repeat(12));
  // The result is in the popup; every popup line fits its native width and the popup has at most three lines.
  const popup = container(h, 'jarvis-pop');
  assert.equal(jarvisShown(h), 'JARVIS / Not a navigation command');
  assert.ok(popup.content.split('\n').length <= 3);
  assert.ok(popup.content.split('\n').every(line => nativeWidth(line) <= popup.width - 2 * popup.paddingLength));
  assert.equal(container(h, 'jarvis-caption').content.trim(), 'Standby · say Hey Jarvis', 'the slot keeps standby');
  await h.phone().setMenuFont('terminus');
  assert.ok(h.pages.at(-1).textObject.every(box => !box.containerName.startsWith('jarvis-')), 'pixel list paints Jarvis directly in Row 0 middle');
  const toggle = h.elements.get('wake-word-enabled');
  toggle.checked = false;
  toggle.dispatchEvent({ type: 'change' });
  await h.flush();
  assert.ok(h.pages.at(-1).textObject.every(box => !box.containerName.startsWith('jarvis-')));
  await h.phone().setMenuFont('native');
  assert.ok(h.pages.at(-1).textObject.every(box => !box.containerName.startsWith('jarvis-')));
});

test('Jarvis restores the follow-up setting and double-click ends the window on the same screen', async () => {
  const h = await harness(25, true, 'tap', '', 0, false, '', '', '', {
    ...wakePaging, storage: { ...wakePaging.storage, 'wake-follow-up': '5' },
    capabilities: { wakeWord: true, wakeFollowUp: true },
    wakeWord: async (_id, action) => action === 'follow' ? { detected: false, capture: true } : wakePaging.wakeWord(_id, action),
  });
  const select = h.elements.get('wake-follow-up');
  assert.equal(select.value, '5');
  h.api.transcribe = async () => ({ text: 'Next.' });
  h.audio(5120); await h.flush();
  h.audio(5120); await h.flush();
  assert.equal(h.elements.get('wake-status').textContent, 'Next command? 5s');
  assert.deepEqual(h.mic, [true]);
  const pages = h.pages.length;
  await h.back();
  assert.equal(h.pages.length, pages);
  assert.deepEqual(h.mic, [true, false]);
  for (const value of ['off', '8', '15']) {
    select.value = value;
    select.dispatchEvent({ type: 'change' });
    await h.flush();
    assert.equal(h.storage.get('wake-follow-up'), value);
  }
});

// "Wait for a command" (Eugene, 2026-12-16): 3, 5 (default), 10 or 15 s after the cue, stored, and sent to a bridge
// that paces captures (capabilities.wakeWait) as the no-onset deadline of each wake capture.
test('Jarvis "Wait for a command" defaults to 5 s, is restored and stored, and paces the bridge capture', async () => {
  const fresh = await harness(25, true, 'tap', '', 0, false, '', '', '', { ...wakePaging, capabilities: { wakeWord: true, wakeWait: true } });
  assert.equal(fresh.elements.get('wake-wait').value, '5');
  const waits = [];
  const h = await harness(25, true, 'tap', '', 0, false, '', '', '', {
    ...wakePaging, storage: { ...wakePaging.storage, 'wake-wait': '10' },
    capabilities: { wakeWord: true, wakeWait: true },
    wakeWord: async (id, action, pcm, options) => {
      if (action === 'capture') waits.push(options?.wait);
      return wakePaging.wakeWord(id, action, pcm);
    },
  });
  const select = h.elements.get('wake-wait');
  assert.equal(select.value, '10');
  await sayWake(h, 'Next.');
  assert.ok(waits.length > 0 && waits.every(wait => Number.isInteger(wait) && wait >= 0), waits.join(','));
  const deadline = waits.at(-1);
  assert.ok(deadline >= 10_000 * 32 && deadline < 12_000 * 32, `the wait is the cue delay + 10 s: ${deadline} bytes`);
  for (const value of ['3', '15', '5']) {
    select.value = value;
    select.dispatchEvent({ type: 'change' });
    await h.flush();
    assert.equal(h.storage.get('wake-wait'), value);
  }
});

test('Jarvis ends follow-up when a hold opens dictation', async () => {
  const h = await harness(5, true, 'tap', '', 0, false, '', '', '', {
    ...wakePaging, capabilities: { wakeWord: true, wakeFollowUp: true },
    wakeWord: async (id, action) => action === 'follow' ? { detected: false, capture: true } : wakePaging.wakeWord(id, action),
  });
  await h.pick(2);
  h.api.transcribe = async () => ({ text: 'Page one.' });
  h.audio(5120); await h.flush();
  h.audio(5120); await h.flush();
  assert.equal(h.elements.get('wake-status').textContent, 'Next command? 8s');
  h.press(); await h.flush();
  assert.equal(h.elements.get('wake-status').textContent, 'Listening paused: another action is in progress');
  assert.deepEqual(h.mic, [true, false, true]);
  assert.ok(h.pages.at(-1).textObject.some(box => box.containerName === 'voice-body'));
});

test('Jarvis updates live words on top of numbered rows and confirms the exact quiet snapshot once', async () => {
  let frames = 0;
  const h = await harness(15, true, 'tap', '', 0, false, '', '', '', {
    ...wakePaging, capabilities: { wakeWord: true },
    wakeWord: async (_id, action) => {
      if (action === 'score') return { detected: true, capture: true };
      if (action !== 'capture' || ++frames === 1) return { detected: false };
      return frames === 2 ? { detected: false, previewBytes: 8320 } : { detected: false, endBytes: 8320 };
    },
  });
  const requests = [];
  h.api.transcribe = async (pcm, _lang, timeout) => { requests.push([pcm.length, timeout]); return { text: 'Page ninety-nine.' }; };
  const cursor = container(h, 'menu-cursor').content;
  const builds = h.pages.length;
  h.audio(5120); await h.flush();
  h.audio(5120); await h.flush();
  h.audio(5120); await h.flush();
  assert.equal(jarvisShown(h), 'JARVIS / Page ninety-nine.');
  assert.match(container(h, 'body').content, /3\. Session 0/);
  assert.equal(container(h, 'menu-cursor').content, cursor);
  assert.equal(h.pages.length, builds);
  h.audio(5120); await h.flush();
  assert.deepEqual(requests, [[8320, 1600]], 'identical audio is only decoded once');
  assert.equal(h.pages.length, builds + 1);
  assert.equal(jarvisShown(h), 'JARVIS / Page 3 (last page)');
  assert.match(container(h, 'body').content, /Session 14/);
});

test('Jarvis jumps to Coding reply pages in place', async () => {
  const h = await harness(5, true, 'tap', '', 0, false, '', '', '', { ...wakePaging, capabilities: { wakeWord: true } });
  const text = Array.from({ length: 45 }, (_, i) => `Reply row ${i + 1}`).join('\n');
  h.api.thread = async () => ({ text });
  await h.pick(2);
  const builds = h.pages.length;
  const last = container(h, 'hint').content.match(/\/(\d+)/)?.[1];
  assert.ok(Number(last) > 2);
  await sayWake(h, 'Page two');
  // Closing the popup it opened at wake rebuilds the native reader once, at the page Jarvis moved to (phase 3).
  assert.match(container(h, 'hint').content, new RegExp(`2/${last}`));
  assert.equal(h.pages.length, builds + 1);
  assert.equal(jarvisShown(h).trim(), 'Jarvis standby', 'the popup is closed; the slot shows standby');
  await sayWake(h, 'Page one hundred sixty five');
  assert.match(container(h, 'hint').content, new RegExp(`${last}/${last}`));
  assert.equal(jarvisShown(h), `JARVIS / Page ${last} (last page)`);
});

test('Jarvis jumps to physical and rendered Reader pages, or to an exact percent offset', async () => {
  for (const physical of [true, false]) {
    const docs = readerFixture();
    const id = 'doc-handbook', text = docs.texts[id];
    const sourcePage = text.indexOf('## Section 22\n');
    const doc = docs.reader.doc;
    docs.reader.doc = async id => ({ ...await doc(id), structure: { pages: physical ? [0, sourcePage] : [], contents: [], links: [] } });
    const h = await readerHarness(docs, { storage: wakePaging.storage, options: {
      wakeWord: wakePaging.wakeWord, capabilities: { modules: ['coding', 'reader'], readerEngines: docs.engines, voice: true, wakeWord: true },
    } });
    await h.pickRow(2);
    const builds = h.pages.length;
    const first = container(h, 'body').content;
    const savePlace = async () => {
      const entry = [...h.timeouts].find(([, timer]) => timer.delay === 1500);
      assert.ok(entry, 'the document schedules its new position');
      h.timeouts.delete(entry[0]);
      entry[1].fn();
      await h.flush();
    };
    await sayWake(h, 'Page 2');
    assert.notEqual(container(h, 'body').content, first);
    if (physical) {
      await savePlace();
      assert.match(container(h, 'hint').content, /2\/2/);
      assert.deepEqual(docs.calls.position.at(-1), [id, sourcePage]);
    }
    await sayWake(h, 'Eighty-five percent');
    // A move within the page closes the popup (no result to read): the reader is rebuilt at the new place.
    assert.doesNotMatch(jarvisShown(h), /JARVIS/);
    await savePlace();
    assert.deepEqual(docs.calls.position.at(-1), [id, Math.round(text.length * 0.85)]);
    await sayWake(h, '99%');
    await savePlace();
    assert.deepEqual(docs.calls.position.at(-1), [id, Math.round(text.length * 0.99)]);
    assert.equal(h.pages.length, builds + 3, 'one rebuild per closed popup');
  }
});

test('Jarvis jumps directly within Email, Messaging and AI Chat replies', async () => {
  const { fixture: mail } = mailFixture();
  const { chat } = chatFixture();
  const ai = fakeAi([chatRecord({ history: [{ role: 'user', content: 'Question' }, { role: 'assistant',
    content: Array.from({ length: 40 }, (_, i) => `Reply line ${i + 1}`).join('\n') }] })]).api;
  for (const module of ['email', 'chat', 'ai']) {
    const h = await moduleHarness({ ...wakePaging, capabilities: { ...aiCaps, modules: ['coding', module], voice: true, wakeWord: true },
      storage: { ...wakePaging.storage, module }, mail, chat, ai });
    await h.pickRow(module === 'ai' ? 3 : 2);
    const builds = h.pages.length;
    await sayWake(h, 'Page one');
    assert.match(container(h, 'hint').content, /1\/[2-9]/, module);
    await sayWake(h, 'Page ninety');
    const last = container(h, 'hint').content.match(/\/(\d+)/)?.[1];
    assert.match(container(h, 'hint').content, new RegExp(`${last}/${last}`), module);
    assert.match(jarvisShown(h), /last page/, module);
    // 'Page one' closed the popup it opened at wake: the native page is rebuilt once, at the same reply page.
    assert.equal(h.pages.length, builds + 1, module);
  }
});

test('Jarvis jumps directly to Markets company pages', async () => {
  const provider = marketModules['./markets-demo'].DEMO_MARKETS_PROVIDER;
  const markets = demoMarketsSource();
  const h = await moduleHarness({ ...wakePaging, markets,
    capabilities: { modules: ['coding', 'markets'], markets: { providers: [provider] }, voice: true, wakeWord: true } });
  await h.phone().setModule('markets');
  await h.pickRow(4);
  const builds = h.pages.length;
  await sayWake(h, 'Page four');
  assert.equal(h.pages.length, builds);
  await h.scroll('up');
  assert.match(h.elements.get('diag').textContent, /Markets page 3: rendered/);
  assert.deepEqual(markets.calls, [['quotes'], ['company', 'FBKM US Equity']]);
});

test('Jarvis uses saved page sizes for list jumps and finds the last page of an approximate list', async () => {
  for (const module of ['email', 'chat', 'ai', 'reader']) {
    const { fixture: mail } = mailFixture();
    const { chat } = chatFixture(), { reader } = readerFixture();
    const requests = [];
    const list = (page, size) => {
      requests.push(page);
      const total = 29, start = page * size;
      const items = Array.from({ length: Math.min(size, Math.max(0, total - start)) }, (_, i) => {
        const n = start + i + 1, title = `Fixture ${n}`;
        return { id: `id-${n}`, title, subject: title, from: 'Desk', account: 'work', network: 'Signal', date: n,
          kind: 'pdf', status: 'ready', engine: 'local', updatedAt: n, addedAt: n, opened: true };
      });
      return { items, size, total, totalExact: module !== 'chat', unread: 0, hasMore: start + size < total };
    };
    mail.threads = chat.list = async (_filter, page, size) => list(page, size);
    reader.list = async (page, size) => list(page, size);
    const ai = { chats: async (page, _item, size) => list(page, size) };
    const h = await moduleHarness({ ...wakePaging, storage: { ...wakePaging.storage, module }, mail, chat, reader, ai,
      capabilities: { ...aiCaps, modules: ['coding', module], voice: true, wakeWord: true } });
    const builds = h.pages.length;
    requests.length = 0;
    await sayWake(h, 'Page three');
    assert.equal(requests.at(-1), 2, module);
    assert.ok(requests.every(page => page === 2), 'no intermediate list page is needed');
    assert.equal(h.pages.length, builds + 1, module);
    requests.length = 0;
    await sayWake(h, 'Page 9999');
    assert.match(jarvisShown(h), /last page/, module);
    assert.equal(h.pages.length, builds + 2, module);
    if (module === 'chat') assert.ok(requests.length <= 17, 'probe the approximate total without walking every page');
  }
});

test('Hey Jarvis resumes after 30 mixed commands, including a wake during a loading list page', async () => {
  let lease, finishStop, delayStop = true, text = 'Previous page';
  const h = await harness(27, true, 'tap', '', 0, false, '', '', '', {
    capabilities: { wakeWord: true }, storage: { 'wake-word-enabled': 'on' },
    wakeWord: async (id, action) => {
      if (action === 'start') { assert.equal(lease, undefined, 'start must wait for stop acknowledgement'); lease = id; }
      if (action === 'stop') {
        if (delayStop) { delayStop = false; await new Promise(resolve => { finishStop = resolve; }); }
        assert.equal(lease, id);
        lease = undefined;
      }
      if (action === 'score') return { detected: true, capture: true };
      if (action === 'capture') return { detected: false, speechBytes: 1920, endBytes: 3840 };
      return { detected: false };
    },
  });
  h.api.transcribe = async pcm => { assert.equal(pcm.length, 3840); return { text }; };
  const pageText = () => h.pages.at(-1).textObject.map(item => item.content).join('\n');
  const runTimer = async delay => {
    const entry = [...h.timeouts].find(([, timer]) => timer.delay === delay);
    assert.ok(entry, `timer ${delay} was scheduled`);
    h.timeouts.delete(entry[0]);
    entry[1].fn();
    await h.flush();
  };
  const listening = () => assert.equal(h.elements.get('wake-indicator').textContent, 'Standby · say Hey Jarvis');
  async function cue() { h.audio(5120); await h.flush(); }
  async function dispatch() {
    const before = h.pages.length;
    h.audio(5120);
    await h.flush();
    assert.equal(h.pages.length, before + 1, `${text} should build only its target page`);
    await runTimer(0);
  }

  let load;
  h.api.threads = async () => { await new Promise(resolve => { load = resolve; }); return h.threads; };
  await h.key('PageDown');
  assert.equal(typeof load, 'function');
  await cue();
  assert.doesNotMatch(h.upgrades.at(-1)?.content ?? '', /\d+\. Session/, 'numbering waits for the in-flight list load');
  h.api.threads = async () => h.threads;
  load();
  await h.flush();
  await dispatch();
  assert.equal(h.mic.at(-1), false, 'the new mic cannot open while the detector stop is pending');
  finishStop();
  await h.flush();
  listening();

  for (let i = 0; i < 6; i++) {
    for (const phrase of ['Next page', 'Previous page', 'Back to HUD', 'Open Coding', 'Refresh']) {
      text = phrase;
      await cue();
      await dispatch();
      listening();
      assert.equal(h.mic.at(-1), true, phrase);
    }
  }

  // Both outcomes show in the centred popup (phase 3); closing it rebuilds the same native page.
  for (const [phrase, note] of [['Say hello', 'JARVIS / Not a navigation command'], ['Next page', 'JARVIS / Could not run command']]) {
    const owner = pageText();
    text = phrase;
    if (phrase === 'Next page') h.api.threads = async () => { throw new Error('fixture failure'); };
    await cue();
    h.audio(5120);
    await h.flush();
    assert.equal(jarvisShown(h), note);
    await runTimer(1500);
    assert.equal(pageText(), owner, 'failure returns to the source page');
    await runTimer(0);
    listening();
  }
});

test('Jarvis numbers the mounted HUD rail, and double-click restores the same page and rail', async () => {
  const h = await harness(3, true, 'tap', '', 0, false, '', '', '', {
    capabilities: { wakeWord: true }, storage: { 'wake-word-enabled': 'on', 'hud-start': 'on' },
    wakeWord: async (_id, action) => ({ detected: action === 'score', capture: true }),
    wakeText: 'Number one',
  });
  const before = h.pages.length;
  const imageState = () => Object.fromEntries(h.images.map(image => [image.containerName, Array.from(image.imageData)]));
  const hud = imageState();
  h.audio(5120);
  await h.flush();
  const cue = imageState();
  assert.notDeepEqual(cue, hud);
  assert.equal(h.pages.length, before);
  await h.scroll('down');
  await h.back();
  assert.equal(h.pages.length, before, 'cancelling number marks restores tiles in place');
  assert.deepEqual(imageState(), hud);
  const restart = [...h.timeouts].find(([, t]) => t.delay === 350);
  assert.ok(restart);
  h.timeouts.delete(restart[0]); restart[1].fn(); await h.flush();
  h.audio(5120); await h.flush();
  h.audio(224000 /* COMMAND_MS 7 s of 16 kHz PCM16 fills the command buffer */); await h.flush();
  assert.equal(h.pages.length, before + 1);
  assert.match(h.pages.at(-1).textObject[0].content, /Coding/);
  assert.deepEqual(h.sends, []);
});

test('HUD repaint, minute tick, Jarvis animation and battery poll share one SDK transfer', { timeout: 10_000 }, async () => {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const animator = appLoader()('hud-home/hud-jarvis-anim');
  let now = Date.parse('2026-12-14T13:31:00Z');
  let animationSubmitted = false;
  let activeImageWrites = 0, activeDeviceReads = 0;
  let peakImages = 0, peakTransfers = 0, batteryPolls = 0;
  const firstRepaint = Promise.withResolvers();
  const openingFrame = Promise.withResolvers();
  const h = await harness(3, true, 'tap', '', 0, false, '', '', '', {
    Date: class extends Date { static now() { return now; } },
    capabilities: { modules: ['coding', 'email', 'chat'], wakeWord: true },
    storage: { 'wake-word-enabled': 'on', 'hud-start': 'on', 'hud-style': 'vector-ledger' },
    wakeWord: async (_id, action) => ({ detected: action === 'score' }),
    hudJarvisAnimator: {
      createHudJarvisAnimator: deps => animator.createHudJarvisAnimator({
        ...deps, sendTile: pixels => { animationSubmitted = true; return deps.sendTile(pixels); },
      }),
    },
  });
  const send = h.bridge.updateImageRawData;
  const sizes = new Map(h.pages.at(-1).imageObject.map(i => [i.containerName, i.width * i.height]));
  const payloads = [];
  h.bridge.updateImageRawData = async image => {
    activeImageWrites++;
    peakImages = Math.max(peakImages, activeImageWrites);
    peakTransfers = Math.max(peakTransfers, activeImageWrites + activeDeviceReads);
    payloads.push(image);
    firstRepaint.resolve();
    if (animationSubmitted && image.containerName === 'fine-2') openingFrame.resolve();
    await wait(150);
    const result = await send(image);
    activeImageWrites--;
    return result;
  };
  h.bridge.getDeviceInfo = async () => {
    batteryPolls++;
    activeDeviceReads++;
    peakTransfers = Math.max(peakTransfers, activeImageWrites + activeDeviceReads);
    await wait(20);
    activeDeviceReads--;
    return null;
  };

  const minute = [...h.timeouts].find(([, timer]) => timer.delay === 60_050);
  assert.ok(minute, 'the mounted HUD schedules its minute boundary');
  await h.scroll('down');
  assert.ok(await Promise.race([firstRepaint.promise.then(() => true), wait(1000).then(() => false)]), 'the rail initiates a HUD repaint');
  h.audio(5120);
  now += 60_000;
  h.timeouts.delete(minute[0]);
  minute[1].fn();
  assert.ok(await Promise.race([openingFrame.promise.then(() => true), wait(3000).then(() => false)]),
    `the Jarvis animator starts its fine-2 transfer: ${h.elements.get('diag').textContent}`);
  const battery = h.elements.get('battery-log-enabled');
  battery.checked = true;
  battery.listeners.change();
  // Cancel during an acknowledged-paced opening. Clearing the numbered rail also writes image tiles.
  await h.back();
  const until = Date.now() + 5000;
  while ((activeImageWrites || activeDeviceReads || !batteryPolls) && Date.now() < until) {
    await wait(25);
    await h.flush();
  }
  assert.equal(batteryPolls, 1, 'the enabled battery log polls the SDK');
  assert.equal(activeImageWrites + activeDeviceReads, 0, 'all SDK transfers settled');
  assert.equal(peakImages, 1, 'only one image reaches the SDK before acknowledgement');
  assert.equal(peakTransfers, 1, 'the device poll also waits for the image acknowledgement');
  assert.ok(payloads.some(image => image.containerName === 'fine-0') && payloads.some(image => image.containerName === 'fine-2'));
  for (const image of payloads) {
    assert.equal(image.imageData.length, sizes.get(image.containerName), image.containerName);
    assert.ok(image.imageData.every(byte => Number.isInteger(byte) && byte >= 0 && byte <= 255 && byte % 17 === 0));
  }
});

for (const styleId of ['vector-ledger', 'capital-maven', 'rain-archive']) {
  test(`${styleId} Frosted Iris spins idle, interleaves HUD updates, respects the animation switch and pauses while hidden`, async () => {
    let now = Date.parse('2026-12-14T13:31:00Z');
    const h = await harness(3, true, 'tap', '', 0, false, '', '', '', {
      Date: class extends Date { static now() { return now; } },
      capabilities: { modules: ['coding', 'email', 'chat'], wakeWord: true },
      storage: { 'wake-word-enabled': 'on', 'hud-start': 'on', 'hud-style': styleId },
      wakeWord: async () => ({ detected: false }),
    });

    // 1. Default ON switch "Animate idle Jarvis mark"
    const idleSwitch = h.elements.get('wake-idle-anim');
    assert.equal(idleSwitch.checked, true, 'Animate idle Jarvis mark defaults to on');

    const findIrisTimer = () => [...h.timeouts.entries()].find(([, t]) => t.delay <= 145);
    const fireIrisTick = async () => {
      const entry = findIrisTimer();
      assert.ok(entry, 'expected scheduled Frosted Iris loop timer');
      h.timeouts.delete(entry[0]);
      entry[1].fn();
      await h.flush();
    };

    // 2. Idle Frosted Iris spins continuously on fine-2 only, changing pixels every tick.
    const beforeSpin = h.images.length;
    await fireIrisTick();
    await fireIrisTick();
    const spinWrites = h.images.slice(beforeSpin);
    assert.equal(spinWrites.length, 2, 'two idle iris ticks produce two fine-2 writes');
    assert.deepEqual(spinWrites.map(w => w.containerName), ['fine-2', 'fine-2']);
    assert.notDeepEqual(spinWrites[0].imageData, spinWrites[1].imageData, 'consecutive idle iris frames visibly advance');

    // A rail move interleaves an update within two frames without starving the iris.
    const beforeClock = h.images.length;
    const minute = [...h.timeouts.entries()].find(([, t]) => t.delay === 60_050);
    assert.ok(minute, 'minute timer is scheduled');
    now += 60_000;
    h.timeouts.delete(minute[0]);
    minute[1].fn();
    await h.flush();
    for (let k = 0; k < 2; k++) {
      const entry = findIrisTimer();
      if (entry) { h.timeouts.delete(entry[0]); entry[1].fn(); await h.flush(); }
    }
    const afterClock = h.images.slice(beforeClock).map(w => w.containerName);
    // The software canvas skips the outline-font clock used by Archival Index.
    if (styleId !== 'rain-archive') {
      assert.ok(afterClock.some(name => name !== 'fine-2'), `non-Jarvis quadrant interleaved within 2 frames (got ${afterClock.join(', ')})`);
    }
    assert.ok(afterClock.includes('fine-2'), `iris fine-2 kept spinning alongside update (got ${afterClock.join(', ')})`);

    const beforeRail = h.images.length;
    await h.scroll('down');
    await h.flush();
    for (let k = 0; k < 2; k++) {
      const entry = findIrisTimer();
      if (entry) { h.timeouts.delete(entry[0]); entry[1].fn(); await h.flush(); }
    }
    const afterRail = h.images.slice(beforeRail).map(w => w.containerName);
    const otherRailTile = styleId === 'rain-archive' ? 'fine-3' : 'fine-0';
    assert.ok(afterRail.includes(otherRailTile), `rail scroll ${otherRailTile} interleaved within 2 frames (got ${afterRail.join(', ')})`);
    assert.ok(afterRail.includes('fine-2'), `iris fine-2 kept spinning alongside rail scroll (got ${afterRail.join(', ')})`);

    // 4. Turning off "Animate idle Jarvis mark" stops the idle spin and saves 'off'.
    idleSwitch.checked = false;
    idleSwitch.listeners.change();
    await h.flush();
    assert.equal(h.storage.get('wake-idle-anim'), 'off');
    assert.equal(findIrisTimer(), undefined, 'no idle iris timer scheduled while switch is off');

    // Turning it back on resumes idle spinning and saves 'on'.
    idleSwitch.checked = true;
    idleSwitch.listeners.change();
    await h.flush();
    assert.equal(h.storage.get('wake-idle-anim'), 'on');
    assert.ok(findIrisTimer(), 'idle iris timer resumes when switch turns back on');

    // 5. Glasses screen off (FOREGROUND_EXIT = 5) pauses the spin immediately; FOREGROUND_ENTER = 4 resumes it.
    await h.system(5);
    await h.flush();
    assert.equal(findIrisTimer(), undefined, 'iris spin pauses when glasses screen goes off / background');

    await h.system(4);
    await h.flush();
    assert.ok(findIrisTimer(), 'iris spin resumes when glasses return to foreground');

    // 6. Leaving the HUD (clicking to open a module) pauses/cancels the spin immediately.
    await h.system(0);
    await h.flush();
    assert.equal(findIrisTimer(), undefined, 'iris spin stops when HUD is not shown');
  });
}

test('Prism Chassis sends the steady second tile on cue changes and spins only fine-2', async () => {
  const h = await harness(3, true, 'tap', '', 0, false, '', '', '', {
    capabilities: { modules: ['coding', 'email', 'chat'], wakeWord: true },
    storage: { 'wake-word-enabled': 'on', 'hud-start': 'on', 'hud-style': 'prism-chassis' },
    wakeWord: async (_id, action) => ({ detected: action === 'score', capture: true }),
  });
  for (const tile of ['fine-2', 'fine-3']) assert.ok(h.images.some(frame => frame.containerName === tile));
  const spin = async () => {
    const start = h.images.length;
    for (let i = 0; i < 6 && h.images.length < start + 2; i++) {
      const tick = [...h.timeouts.entries()].find(([, t]) => t.delay <= 145);
      assert.ok(tick, 'expected Prism iris timer');
      h.timeouts.delete(tick[0]);
      tick[1].fn();
      await h.flush();
    }
    const frames = h.images.slice(start);
    assert.equal(frames.map(frame => frame.containerName).join(','), 'fine-2,fine-2');
    assert.ok(frames[0].imageData.some((pixel, i) => pixel !== frames[1].imageData[i]));
  };
  await spin();
  const beforeCue = h.images.length;
  h.audio(5120);
  await h.flush();
  assert.ok(h.images.slice(beforeCue).some(frame => frame.containerName === 'fine-3'), 'cue changes the steady caption');
  await spin();
  const beforeClose = h.images.length;
  await h.back();
  await h.flush();
  assert.ok(h.images.slice(beforeClose).some(frame => frame.containerName === 'fine-3'), 'closing restores the steady caption');
});

test('Jarvis numbers the Action Menu and selects its first command', async () => {
  const h = await harness(4, true, 'tap', '', 0, false, '', '', '', {
    capabilities: { wakeWord: true }, storage: { 'wake-word-enabled': 'on' },
    wakeWord: async (_id, action) => ({ detected: action === 'score' }), wakeText: 'Select one.',
  });
  await h.key(',', { ctrlKey: true });
  const pages = h.pages.length;
  const menuNames = h.pages.at(-1).textObject.find(item => item.containerName === 'body').content;
  assert.match(menuNames, /Refresh sessions/);
  h.audio(5120); await h.flush();
  assert.match(container(h, 'body').content, /1\. Refresh se/);
  assert.equal(h.pages.length, pages);
  h.audio(224000 /* COMMAND_MS 7 s of 16 kHz PCM16 fills the command buffer */); await h.flush();
  assert.equal(h.pages.length, pages + 1);
  assert.match(h.pages.at(-1).textObject[0].content, /Coding/);
  assert.doesNotMatch(h.pages.at(-1).textObject[4].content, /1\. Refresh sessions/);
});

test('power level 200,000,000 on a list covers the glasses with the band, keeps listening, and a double-click puts the list back', async () => {
  const h = await harness(4, true, 'tap', '', 0, false, '', '', '', {
    capabilities: { wakeWord: true }, storage: { 'wake-word-enabled': 'on' },
    wakeWord: async (_id, action) => ({ detected: action === 'score', ...(action === 'follow' && { capture: true }) }),
    wakeText: 'Detect power level.', powerRandom: () => 0.05,
  });
  const list = h.pages.at(-1);
  const shape = page => JSON.stringify({ texts: page.textObject?.map(t => [t.containerName, t.xPosition, t.yPosition, t.width, t.height]),
    lists: page.listObject?.map(l => [l.containerName, l.itemContainer?.itemName]), images: page.imageObject?.map(i => i.containerName) });
  h.audio(5120); await h.flush();
  h.audio(224000 /* COMMAND_MS 7 s of 16 kHz PCM16 fills the command buffer */); await h.flush();
  await h.flush();
  const cover = h.pages.at(-1);
  assert.equal(cover.textObject[0].containerName, 'boom-input', 'the takeover page keeps a full-screen event capture');
  assert.equal(JSON.stringify(cover.imageObject.map(i => [i.containerName, i.xPosition, i.yPosition, i.width, i.height])),
    '[["band-0",0,72,288,144],["band-1",288,72,288,144]]', 'the build-up draws in the two Sodium band rectangles');
  await h.flush();
  assert.ok(h.images.some(image => image.containerName === 'band-0' && image.imageData.length === 288 * 144), 'a band tile was written');
  // The wake word restarts its listening session (a zero-delay timer) and turns it into the held cancel window.
  for (const [id, { fn, delay }] of [...h.timeouts]) if (delay === 0) { h.timeouts.delete(id); fn(); }
  await h.flush();
  assert.ok(h.mic.at(-1), 'the microphone is open again for the cancel words');
  assert.ok(h.elements.get('wake-status')?.textContent, 'the phone status still renders');
  const pages = h.pages.length;
  await h.back(); // the ring double-click
  await h.flush();
  assert.equal(h.pages.length, pages + 1, 'one rebuild puts the page back');
  assert.equal(shape(h.pages.at(-1)), shape(list), 'the list comes back with its containers');
  assert.equal(h.pages.at(-1).listObject?.[0]?.itemContainer?.itemName?.join('|'), list.listObject?.[0]?.itemContainer?.itemName?.join('|'));
  const after = h.pages.length;
  await h.back();
  assert.ok(h.pages.length >= after, 'a later double-click acts on the list again (not swallowed)');
});

test('Jarvis numbers a Terminus list without rebuilding it and clears only the changed tiles', async () => {
  const h = await harness(8, true, 'tap', '', 0, false, '', '', '', {
    capabilities: { wakeWord: true }, storage: { 'wake-word-enabled': 'on', 'list-text': 'terminus' },
    wakeWord: async (_id, action) => ({ detected: action === 'score' }),
  });
  const before = h.pages.length;
  const pixels = () => Object.fromEntries(h.images.map(image => [image.containerName, Array.from(image.imageData)]));
  const original = pixels();
  h.audio(5120); await h.flush();
  assert.notDeepEqual(pixels(), original);
  assert.equal(h.pages.length, before);
  await h.back();
  assert.equal(h.pages.length, before);
  assert.deepEqual(pixels(), original);
});

test('Jarvis home anchors in Row 0 middle on lists/Action Menu and bottom status bar on text pages without repainting outside the home', async () => {
  const h = await harness(6, true, 'tap', '', 0, false, '', '', '', {
    ...wakePaging, capabilities: { wakeWord: true },
  });
  // Native list: Row 0 middle home (x185, y0), HUD Desk version omitted, right count intact.
  const listHome = container(h, 'jarvis-caption');
  assert.equal(listHome.xPosition, 185);
  assert.equal(listHome.yPosition, 0);
  assert.equal(listHome.content.trim(), 'Standby · say Hey Jarvis');
  assert.doesNotMatch(container(h, 'head').content, /HUD Desk/);
  const countBefore = container(h, 'menu-count').content;
  const upgradesBefore = h.upgrades.length;
  await sayWake(h, 'unmatched phrase');
  const captionWrites = h.upgrades.slice(upgradesBefore);
  assert.equal(container(h, 'menu-count').content, countBefore, 'list right count is never touched');
  assert.ok(captionWrites.every(u => u.containerName !== 'menu-count'), 'menu-count never repaints during Jarvis');
  assert.equal(jarvisShown(h), 'JARVIS / Not a navigation command');
  assert.equal(listHome.content.trim(), 'Standby · say Hey Jarvis', 'the slot keeps standby while the popup shows the result');
  // Action Menu: Row 0 middle home, items shifted to y32 so row 1 is never truncated.
  await h.key(',', { ctrlKey: true });
  const actionHome = container(h, 'jarvis-caption');
  assert.equal(actionHome.xPosition, 185);
  assert.equal(actionHome.yPosition, 0);
  assert.equal(container(h, 'body').yPosition, 32);
  await h.back();
  // Native text page: bottom status bar home (y254), body untouched and Pg X/Y preserved.
  await h.pick(2);
  const textHome = container(h, 'jarvis-caption');
  assert.equal(textHome.yPosition, 254);
  assert.equal(textHome.xPosition, 16);
  const bodyBefore = container(h, 'body').content;
  const textUpgradesBefore = h.upgrades.length;
  await sayWake(h, 'unmatched phrase');
  const textWrites = h.upgrades.slice(textUpgradesBefore);
  assert.equal(container(h, 'body').content, bodyBefore, 'reader body text is 100% untouched');
  assert.ok(textWrites.every(u => u.containerName !== 'body' && u.containerName !== 'head'), 'body and head never repaint');
  // The result is in the popup; the reader footer (status and page counter) is not touched.
  assert.equal(jarvisShown(h), 'JARVIS / Not a navigation command');
  assert.ok(textWrites.every(u => u.containerName !== 'hint' && u.containerName !== 'voice'), 'footer never repaints for Jarvis');
  assert.match(container(h, 'hint').content, /Pg\d+\/\d+/);
});

test('Jarvis follow-up chatter shows dim ellipsis in the home without flashing Not a navigation command or repainting targets', async () => {
  let followOn = false;
  let chatter = false;
  const h = await harness(25, true, 'tap', '', 0, false, '', '', '', {
    ...wakePaging, capabilities: { wakeWord: true, wakeFollowUp: true },
    wakeWord: async (_id, action) => {
      if (action === 'start') { followOn = false; return { detected: false }; }
      if (action === 'score') return { detected: true, capture: true };
      if (action === 'follow') { followOn = true; return { detected: false, capture: true }; }
      if (action === 'capture') {
        if (!followOn) return { detected: false, speechBytes: 2560, endBytes: 5120 };
        if (chatter) { chatter = false; return { detected: false, startBytes: 0, speechBytes: 2560, endBytes: 5120 }; }
      }
      return { detected: false };
    },
  });
  h.api.transcribe = async () => ({ text: 'Next.' });
  h.audio(5120); await h.flush();
  h.audio(5120); await h.flush();
  assert.match(h.elements.get('wake-status').textContent, /^Next command\? \d+s$/);
  const numberedBody = container(h, 'body').content;
  assert.match(numberedBody, /\d+\. Session/, 'targets are numbered in follow-up');
  const pagesBefore = h.pages.length;
  const upgradesBefore = h.upgrades.length;
  // Unrecognised nearby chatter during follow-up:
  h.api.transcribe = async () => ({ text: 'people talking nearby in the room' });
  chatter = true;
  h.audio(5120); await h.flush();
  const chatterWrites = h.upgrades.slice(upgradesBefore);
  assert.equal(h.pages.length, pagesBefore, 'no page rebuild on follow-up chatter');
  assert.equal(container(h, 'body').content, numberedBody, 'numbered targets stay intact without flashing');
  assert.ok(chatterWrites.every(u => u.containerName === 'jarvis-caption'), 'ONLY the Jarvis home updates on follow-up chatter');
  assert.doesNotMatch(container(h, 'jarvis-caption').content, /Not a (?:navigation )?command/i, 'never flashes Not a navigation command in follow-up');
  assert.match(container(h, 'jarvis-caption').content, /…/, 'shows subtle ellipsis in the home');
});

test('Jarvis popup on pixel lists and pixel text pages changes no pixel outside the box and restores the tiles exactly', async () => {
  const h = await harness(8, true, 'tap', '', 0, false, '', '', '', {
    ...wakePaging, capabilities: { wakeWord: true },
    storage: { 'wake-word-enabled': 'on', 'list-text': 'terminus', 'reader-text': 'terminus' },
  });
  // Pixel pages mount no native Jarvis containers: the popup is painted into the four tiles.
  assert.ok(h.pages.at(-1).textObject.every(box => !box.containerName.startsWith('jarvis-')));
  await h.pick(2);
  const names = ['fine-0', 'fine-1', 'fine-2', 'fine-3'];
  const tiles = () => names.map(n => Array.from(h.images.findLast(i => i.containerName === n).imageData));
  const before = tiles();
  const builds = h.pages.length;
  await sayWake(h, 'unmatched phrase');
  const during = tiles();
  const box = jarvisDisplay.JARVIS_POPUP;
  let changedInside = 0;
  for (const [i, tile] of FINE_TILES_FOR_TEST.entries()) {
    for (let y = 0; y < tile.height; y++) for (let x = 0; x < tile.width; x++) {
      const px = tile.xPosition + x, py = tile.yPosition + y, k = y * tile.width + x;
      const inside = px >= box.x && px < box.x + box.width && py >= box.y && py < box.y + box.height;
      if (!inside) assert.equal(during[i][k], before[i][k], `pixel ${px},${py} outside the popup is unchanged`);
      else if (during[i][k] !== before[i][k]) changedInside++;
    }
  }
  assert.ok(changedInside > 500, 'the popup is drawn');
  assert.equal(h.pages.length, builds, 'a pixel popup never rebuilds the page');
  const expiry = [...h.timeouts].find(([, timer]) => timer.delay === 1500);
  assert.ok(expiry, 'the result expires');
  h.timeouts.delete(expiry[0]);
  expiry[1].fn();
  await h.flush();
  assert.deepEqual(tiles(), before, 'closing resends the underlying tiles exactly');
  assert.equal(h.pages.length, builds);
});
test('Jarvis text-page home keeps a constant x position across status texts of different lengths and progress updates (Native and pixel)', async () => {
  const longReply = Array.from({ length: 120 }, (_, i) => `Line ${i + 1}: Coding output paragraph text.`).join('\n');
  let activityReply = { state: 'waiting', elapsedSeconds: null };
  let modelName = 'Opus5.5';
  const makeHarness = async readerFont => {
    const h = await harness(4, true, 'tap', '', 0, false, '', '', '', {
      ...wakePaging,
      capabilities: { wakeWord: true },
      storage: { 'wake-word-enabled': 'on', 'reader-text': readerFont },
    });
    h.api.thread = async () => ({ text: longReply, model: modelName });
    h.api.activity = async () => activityReply;
    await h.pick(2);
    return h;
  };
  const triggerPoll = async h => {
    const fns = [...h.timers.values()];
    for (const fn of fns) await fn();
    await h.flush();
  };

  // 1. Native font Coding reader: constant Jarvis x position across waiting, rotating working labels,
  // long status/model text (clipped beside Jarvis), and page turns.
  const hNative = await makeHarness('native');
  const jarvisX = h => {
    const box = container(h, 'jarvis-caption');
    assert.equal(box.content.trim(), 'Jarvis standby');
    const lead = box.content.slice(0, box.content.indexOf('Jarvis standby'));
    return box.xPosition + Math.round(nativeWidth(lead));
  };
  const assertNoOverlapNative = (h, label) => {
    const voice = container(h, 'voice');
    const hint = container(h, 'hint');
    const jx = jarvisX(h);
    assert.ok(voice.xPosition + nativeWidth(voice.content) <= 216, `${label}: left status must clip before fixed Jarvis slot (x216), got ${voice.xPosition + nativeWidth(voice.content)}`);
    const hintTrim = hint.content.trim();
    const hintLead = hint.content.slice(0, hint.content.indexOf(hintTrim));
    const hintStart = hint.xPosition + nativeWidth(hintLead);
    assert.ok(hintStart >= 360, `${label}: right hint must stay after fixed Jarvis slot (x360), got ${hintStart}`);
    return jx;
  };

  const baseX = assertNoOverlapNative(hNative, 'native-waiting');
  const states = [
    ['native-working-1', { state: 'working', elapsedSeconds: 5 }, 'Opus5.5'],
    ['native-working-2', { state: 'working', elapsedSeconds: 65 }, 'Opus5.5'],
    ['native-long-model-working', { state: 'working', elapsedSeconds: 145 }, 'claude-opus-4-6-extended-thinking'],
    ['native-unknown', { state: 'unknown', elapsedSeconds: null }, ''],
  ];
  for (const [label, next, nextModel] of states) {
    activityReply = next;
    modelName = nextModel;
    await triggerPoll(hNative);
    const x = assertNoOverlapNative(hNative, label);
    assert.equal(x, baseX, `${label}: Native Jarvis x position must stay constant`);
    if (label === 'native-long-model-working') {
      assert.match(container(hNative, 'voice').content, /…$/, 'long status/model text is clipped with ellipsis beside Jarvis');
    }
  }
  await hNative.scroll('down');
  assert.equal(assertNoOverlapNative(hNative, 'native-page-turn'), baseX, 'Native Jarvis x position stays constant on page turn');

  // 2. Pixel font Coding reader (terminus & proportional helv14): Jarvis pixels in fixed slot stay bit-for-bit identical.
  const { pixelTextWakeSlot } = wakeTargets;
  const extractSlotPixels = (h, font) => {
    const slot = pixelTextWakeSlot(font);
    const full = new Uint8Array(576 * 288);
    for (let i = 0; i < 4; i++) {
      const img = h.images.findLast(item => item.containerName === `fine-${i}`);
      const tx = (i % 2) * 288, ty = Math.floor(i / 2) * 144;
      for (let y = 0; y < 144; y++) {
        for (let x = 0; x < 288; x++) full[(ty + y) * 576 + tx + x] = img.imageData[y * 288 + x];
      }
    }
    const patch = [];
    let minLitX = 999, maxLitX = -1;
    for (let y = slot.statusY; y < slot.statusY + slot.line; y++) {
      for (let x = slot.x; x < slot.x + slot.width; x++) {
        const v = full[y * 576 + x];
        patch.push(v);
        if (v > 0) {
          if (x < minLitX) minLitX = x;
          if (x > maxLitX) maxLitX = x;
        }
      }
    }
    return { patch, minLitX, maxLitX, slot };
  };

  for (const font of ['terminus', 'helv14']) {
    activityReply = { state: 'waiting', elapsedSeconds: null };
    modelName = 'Opus5.5';
    const hPix = await makeHarness(font);
    const base = extractSlotPixels(hPix, font);
    assert.ok(base.minLitX >= base.slot.x && base.maxLitX < base.slot.x + base.slot.width,
      `${font}: Jarvis draws inside its fixed slot`);
    for (const [label, next, nextModel] of states) {
      activityReply = next;
      modelName = nextModel;
      await triggerPoll(hPix);
      const cur = extractSlotPixels(hPix, font);
      assert.deepEqual(cur.patch, base.patch, `${font} ${label}: Jarvis pixels inside fixed slot must stay bit-for-bit identical`);
      assert.equal(cur.minLitX, base.minLitX, `${font} ${label}: Jarvis minX must stay constant`);
      assert.equal(cur.maxLitX, base.maxLitX, `${font} ${label}: Jarvis maxX must stay constant`);
    }
    await hPix.scroll('down');
    const turned = extractSlotPixels(hPix, font);
    assert.deepEqual(turned.patch, base.patch, `${font} page-turn: Jarvis pixels stay bit-for-bit identical`);
  }
});

test('foreground enter rebuilds the current reader page', async () => {
  const h = await harness();
  await h.pick(2);
  const page = h.pages.at(-1);
  const before = h.pages.length;
  await h.system(4);
  assert.equal(h.pages.length, before + 1);
  assert.deepEqual(h.pages.at(-1).textObject, page.textObject);
});

test('a new hold waits for the cancelled microphone start to shut down', async () => {
  const h = await harness(2, true);
  await h.pick(2);
  let acknowledge;
  const original = h.bridge.audioControl;
  h.bridge.audioControl = async on => {
    await original(on);
    if (on && !acknowledge) await new Promise(resolve => { acknowledge = resolve; });
    return true;
  };
  h.press();
  await h.flush();
  await h.system(5);
  h.press();
  await h.flush();
  assert.deepEqual(h.mic, [true, false]);
  acknowledge();
  await h.flush();
  assert.deepEqual(h.mic, [true, false, false, true]);
  assert.deepEqual(h.sends, []);
  await h.back();
});

test('page failures log validator details and startup fallback retains its reason', async () => {
  const h = await harness(2, true, 'tap', '', 1);
  assert.equal(h.validated.length, 1, 'successful fallback and page rebuilds incur no extra validation');
  assert.match(h.elements.get('diag').textContent, /startup \(bootstrap, result 1, needed for the glasses microphone\): the glasses rejected a page the validator accepts/);
  const rebuild = h.bridge.rebuildPageContainer;
  h.bridge.rebuildPageContainer = async payload => {
    if (!payload.textObject.some(c => c.containerName === 'voice-body')) return rebuild(payload);
    payload.textObject[0].textColor = 5;
    return false;
  };
  await h.pick(2);
  h.press();
  await h.flush();
  assert.equal(h.validated.length, 2);
  const result = validateEvenHubPageContainer(h.validated.at(-1));
  assert.equal(result.code, 'INVALID_TEXT_BRIGHTNESS');
  assert.ok(h.elements.get('diag').textContent.includes(formatEvenHubPageContainerValidationError(result)));
  assert.match(h.elements.get('diag').textContent, /rebuild \(voice\)/);
  assert.match(h.elements.get('diag').textContent, /startup \(bootstrap, result 1/);
});

test('slow polls do not overlap or overwrite a different session screen', async () => {
  const h = await harness();
  await h.pick(2);
  let finish, reads = 0;
  h.api.thread = () => { reads++; return new Promise(resolve => { finish = resolve; }); };
  const poll = [...h.timers.values()][0];
  const pending = poll();
  await h.flush();
  await poll();
  assert.equal(reads, 1);
  await h.back();
  h.api.thread = async () => ({ text: 'Other session' });
  await h.pick(3);
  finish({ text: 'Stale session output' });
  await pending;
  assert.equal(h.upgrades.length, 0);
  assert.equal(h.pages.at(-1).textObject[1].content, 'Other session');
});

test('working footer uses reported duration and animation never rewrites the conversation', async () => {
  const h = await harness();
  h.api.activity = async () => ({ state: 'working', elapsedSeconds: 812 });
  await h.pick(2);
  const pageCount = h.pages.length;
  const imagesBefore = h.images.length;
  await [...h.animations.values()][0]();
  assert.equal(h.pages.length, pageCount);
  assert.ok(h.images.length > imagesBefore);
  assert.ok(h.upgrades.every(u => ['voice', 'hint'].includes(u.containerName)));
  assert.equal(hintExports.compactDuration(812), '13m32s');
  assert.equal(hintExports.compactDuration(3725), '1h02m');
  assert.equal(hintExports.compactDuration(NaN), '');
  assert.equal(hintExports.statusRight(812, false, 'Pg7/8'), '13m32s [Tap&Hold for Input] Pg7/8');
  assert.equal(hintExports.statusRight(null, false, 'Pg7/8', t => t.length <= 12), '[T&H] Pg7/8');
  assert.equal(hintExports.statusRight(null, false, 'Pg7/8', t => t.length <= 6), 'Pg7/8');
  assert.equal(hintExports.statusRight(null, true, 'Pg1/2'), '[Click:choices] Pg1/2');
});

test('working words last five seconds and Braille patterns are distinct', () => {
  assert.match(statusExports.readerStatus('working', 0, 0), /Processing\.$/);
  assert.match(statusExports.readerStatus('working', 1, 500), /Processing\.\.$/);
  assert.match(statusExports.readerStatus('working', 2, 1000), /Processing\.\.\.$/);
  assert.match(statusExports.readerStatus('working', 0, 4999), /Processing/);
  assert.match(statusExports.readerStatus('working', 0, 5000), /Thinking\.$/);
  assert.equal(new Set(statusExports.SPINNER.map(s => JSON.stringify(statusExports.statusPixels(s)))).size, 10);
});

const cursorRow = h => (container(h, 'menu-cursor') ?? h.upgrades.findLast(u => u.containerName === 'menu-cursor')).content.split('\n').findIndex(row => row.startsWith('>'));
const typeInto = (h, id, value) => { const el = h.elements.get(id); el.value = value; el.listeners.input?.(); return h.flush(); };
const inField = id => ({ target: { tagName: id === 'compose-body' || id === 'reply-text' ? 'TEXTAREA' : 'INPUT', id, blur() {} } });

test('Gmail keys: j/k move, o opens, r opens a reply on the glasses, Enter reviews and Enter sends once', async () => {
  const h = await harness(3, true, 'hold');
  const start = cursorRow(h);
  await h.key('j');
  assert.equal(cursorRow(h), start + 1);
  await h.key('k');
  assert.equal(cursorRow(h), start);
  while (cursorRow(h) < 3) await h.key('ArrowDown');
  const pages = h.pages.length;
  await h.key('o');
  assert.ok(h.pages.length > pages);
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'hint'), 'a session reader is open');
  // A letter alone does nothing now; r opens the reply on the glasses.
  await h.key('x');
  assert.equal(h.elements.get('reply-text').value, '');
  await h.key('r');
  assert.match(voiceBody(h), /^Reply to: Session 0/);
  assert.equal(voiceHint(h), 'Enter review · Esc close');
  await typeInto(h, 'reply-text', 'Hi there');
  assert.match(voiceBody(h), /Hi there\|$/);
  // Shift+Enter is a new line in the box; Enter reviews; Enter again sends once.
  await h.key('Enter', { ...inField('reply-text'), shiftKey: true });
  assert.equal(voiceHint(h), 'Enter review · Esc close');
  await h.key('Enter', inField('reply-text'));
  assert.equal(voiceHint(h), 'Enter send · Esc edit');
  assert.equal(h.sends.length, 0);
  await h.key('Enter');
  await h.key('Enter');
  assert.deepEqual(h.sends.map(s => s.text), ['Hi there']);
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'hint'), 'back in the reader after sending');
  // u goes back to the list; Esc on a module list never closes the app.
  await h.key('u');
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'menu-cursor'));
  await h.key('Escape');
  assert.equal(h.exited(), 0);
});

test('arrow keys work by any name the WebView reports, on keyup if the keydown never arrives, and page the reader', async () => {
  const h = await harness(3, true, 'hold');
  const start = cursorRow(h);
  await h.key('Down');
  await h.keyup('Down');
  assert.equal(cursorRow(h), start + 1, 'old name Down');
  await h.key('Unidentified', { keyCode: 38 });
  await h.keyup('Unidentified', { keyCode: 38 });
  assert.equal(cursorRow(h), start, 'keyCode 38');
  await h.keyup('ArrowDown');
  assert.equal(cursorRow(h), start + 1, 'keyup only');
  await h.key('ArrowDown');
  await h.keyup('ArrowDown');
  assert.equal(cursorRow(h), start + 2, 'keydown then keyup moves once');
  // A tapped checkbox on the phone page does not swallow the arrows.
  await h.key('ArrowUp', { target: { tagName: 'INPUT', type: 'checkbox' } });
  assert.equal(cursorRow(h), start + 1);
  // In a reader, Up/Down turn pages.
  h.api.thread = async () => ({ text: Array.from({ length: 40 }, (_, i) => `> Line ${i + 1}`).join('\n') });
  while (cursorRow(h) < 3) await h.key('ArrowDown');
  await h.key('Enter');
  const last = container(h, 'body').content;
  await h.key('ArrowUp');
  assert.notEqual(container(h, 'body').content, last);
  await h.key('ArrowDown');
  assert.equal(container(h, 'body').content, last);
});

test('Gmail keys: a short Space and Shift+Space page the reader; hold Space is the ring hold', async () => {
  const h = await harness(2, true, 'hold');
  h.api.thread = async () => ({ text: Array.from({ length: 40 }, (_, i) => `> Line ${i + 1}`).join('\n') });
  await h.pick(2);
  const pages = h.pages.length;
  const before = container(h, 'body').content;
  // Short press: keydown arms a timer; keyup before SPACE_HOLD_MS (400) pages, never holds.
  await h.key(' ', { shiftKey: true });
  assert.ok([...h.timeouts.values()].some(t => t.delay === 400), 'Space hold timer armed');
  assert.equal(container(h, 'body').content, before, 'keydown alone does not page');
  assert.deepEqual(h.mic, []);
  await h.keyup(' ');
  const earlier = container(h, 'body').content;
  assert.notEqual(earlier, before);
  assert.ok(![...h.timeouts.values()].some(t => t.delay === 400), 'short press cleared the timer');
  await h.key(' ');
  await h.keyup(' ');
  assert.equal(container(h, 'body').content, before);
  assert.equal(h.pages.length, pages, 'paging rewrites the page in place');
  assert.deepEqual(h.mic, []);

  // Hold past the threshold: same path as LONG_PRESS_EVENT; key up releases.
  await h.key(' ');
  const holdTimer = [...h.timeouts.entries()].find(([, t]) => t.delay === 400);
  assert.ok(holdTimer, 'hold timer');
  h.timeouts.delete(holdTimer[0]);
  holdTimer[1].fn();
  await h.flush();
  assert.equal(voiceHint(h), 'Listening… release to review');
  assert.deepEqual(h.mic.slice(-1), [true]);
  await h.key(' ', { repeat: true });
  assert.equal(voiceHint(h), 'Listening… release to review', 'auto-repeat ignored');
  h.audio();
  await h.keyup(' ');
  assert.match(voiceHint(h) ?? '', /send|review|edit/i);
  assert.deepEqual(h.mic.slice(-2), [true, false]);
  await h.back();

  // Blur while held releases (a lost key-up must not leave a recording running).
  const micBeforeBlurHold = h.mic.length;
  await h.key(' ');
  const blurTimer = [...h.timeouts.entries()].find(([, t]) => t.delay === 400);
  assert.ok(blurTimer, 'blur hold timer');
  h.timeouts.delete(blurTimer[0]);
  blurTimer[1].fn();
  await h.flush();
  assert.deepEqual(h.mic.slice(micBeforeBlurHold), [true]);
  assert.match(voiceHint(h), /Listening/);
  h.audio();
  h.blur();
  await h.flush();
  assert.deepEqual(h.mic.slice(micBeforeBlurHold), [true, false], 'blur releases the Space hold');
  assert.doesNotMatch(voiceHint(h) ?? '', /Listening/, 'listening ended after blur');
});

test('Space in a text box types a space and does not arm the hold', async () => {
  const h = await harness(2, true, 'hold');
  await h.pick(2);
  await h.key('r');
  const box = h.elements.get('reply-text');
  assert.equal(box.value, '');
  const beforeTimeouts = h.timeouts.size;
  await h.key(' ', inField('reply-text'));
  assert.equal(box.value, '', 'the stub box does not insert; the key is left to the browser');
  assert.equal(h.timeouts.size, beforeTimeouts, 'no Space hold timer while typing');
  assert.deepEqual(h.mic, []);
  // The draft still accepts a typed space through its own input path.
  box.value = 'a b';
  box.listeners.input?.();
  await h.flush();
  assert.match(voiceBody(h), /a b/);
});

// The phone's preview as the ring (2026-12-10, app/src/preview-gestures.ts): synthetic pointer events on the preview
// canvas. The stub canvas has no drawn rectangle, so client points are glasses pixels (576 x 288). The gesture clock is
// main.ts's setTimeout (h.timeouts): elapse(delay) runs the newest timer of that delay (280: the double-tap wait, 400:
// the hold).
function previewGestures(h, id = 'glasses-canvas') {
  const canvas = h.elements.get(id);
  const cues = [];
  canvas.nextElementSibling = { animate() { cues.push(this.textContent); return { cancel() {} }; } };
  let clock = 0;
  const fire = (type, [clientX, clientY], timeStamp) => canvas.listeners[type]?.({
    type, clientX, clientY, timeStamp, pointerId: 1, isPrimary: true, button: 0, pointerType: 'touch', preventDefault() {},
  });
  const elapse = async delay => {
    const entry = [...h.timeouts].reverse().find(([, t]) => t.delay === delay);
    if (entry) { h.timeouts.delete(entry[0]); entry[1].fn(); }
    await h.flush();
    return !!entry;
  };
  return {
    cues, elapse,
    async drag(points, duration = 200, end = 'pointerup', from = [120, 80]) {
      clock += 1000;
      fire('pointerdown', from, clock);
      points.forEach(point => fire('pointermove', point, clock + duration / 2));
      await fire(end, points.at(-1) ?? from, clock + duration);
      await h.flush();
      await h.flush();
    },
    // A tap at a glasses point, then the double-tap wait (wait = false: the tap is still waiting).
    async tap(point, wait = true) {
      clock += 1000;
      fire('pointerdown', point, clock);
      fire('pointerup', point, clock + 60);
      await h.flush();
      if (wait) { assert.ok(await elapse(280), 'the double-tap wait'); await h.flush(); }
    },
    async doubleTap(point = [288, 144]) {
      clock += 1000;
      fire('pointerdown', point, clock);
      fire('pointerup', point, clock + 60);
      fire('pointerdown', point, clock + 150);
      fire('pointerup', point, clock + 210);
      await h.flush();
      await h.flush();
    },
    // Press and stay: the hold timer runs; the answer lifts the finger.
    async hold(point = [288, 144]) {
      clock += 1000;
      fire('pointerdown', point, clock);
      assert.ok(await elapse(400), 'the hold timer');
      return async () => { fire('pointerup', point, clock + 900); await h.flush(); };
    },
  };
}

test('phone preview: left and right swipes turn whole list pages once, with a cue only when a page turns', async () => {
  const h = await harness(10);
  const phone = previewGestures(h);
  const first = container(h, 'body').content;
  const selection = cursorRow(h);
  const pages = h.pages.length;
  await phone.drag([[81, 80]]); // 39 px, slow: no swipe
  await phone.drag([[60, 80]], 200, 'pointercancel');
  await phone.drag([[180, 80]]);
  assert.equal(h.pages.length, pages);
  assert.equal(cursorRow(h), selection);
  assert.deepEqual(phone.cues, []);

  await phone.drag([[96, 80]], 30); // A short fling.
  assert.equal(h.pages.length, pages + 1);
  const second = container(h, 'body').content;
  assert.notEqual(second, first);
  assert.deepEqual(phone.cues, ['←']);
  await phone.drag([[60, 80]]);
  assert.equal(h.pages.length, pages + 1);
  assert.deepEqual(phone.cues, ['←']);

  await phone.drag([[160, 80]]);
  assert.equal(container(h, 'body').content, first);
  assert.deepEqual(phone.cues, ['←', '→']);
  await h.key('PageDown');
  assert.equal(container(h, 'body').content, second);
  await h.key('ArrowLeft');
  assert.equal(container(h, 'body').content, first);
  assert.deepEqual(phone.cues, ['←', '→']);
});

test('a read-only Orca chat shows [Read-only] and takes no typed or held reply', async () => {
  const h = await harness(1, true, 'hold');
  h.threads.push({ handle: 'chat:0f1e2d3c-4b5a-4968-8776-655443322110', title: 'Fixture Orca chat', agent: 'claude', state: 'idle', readOnly: true });
  await h.menu(1001);
  const row = container(h, 'body').content.split('\n').findIndex(line => line.includes('Fixture Orca chat'));
  await h.pickRow(row + 1);
  assert.match(container(h, 'hint').content, /\[Read-only\]/);
  assert.doesNotMatch(container(h, 'hint').content, /Tap&Hold/);
  assert.equal(h.elements.get('composer').hidden, true);
  const pages = h.pages.length;
  await h.key('r');
  assert.equal(h.pages.length, pages, 'no reply page');
  assert.deepEqual(h.mic, []);
});

test('plain Coding sessions are listed without Orca and the reader tracks reply availability', async () => {
  const h = await harness(0, true, 'hold', '', 0, false, '', '', '', { capabilities: { orca: false } });
  h.threads.push({ handle: 'local:claude:fixture', title: 'Plain Claude session', workspaceName: 'sample',
    agent: 'claude', state: 'idle', readOnly: true });
  h.api.history = async () => ({ source: 'claude-transcript', text: '/ Inspect fixture\n> Fixture ready.' });
  let readOnly = true;
  h.api.activity = async () => ({ state: 'waiting', readOnly });
  await h.menu(1001);
  assert.doesNotMatch(h.pages.at(-1).menuObject.menuItems.map(i => i.itemName).join(), /New Session/);
  assert.match(container(h, 'menu-right').content, /\[sample\/Claude\]/);
  await h.pick(2);
  assert.match(container(h, 'hint').content, /\[Read-only\]/);
  assert.equal(h.elements.get('composer').hidden, true);
  readOnly = false;
  await Promise.all([...h.timers.values()].map(fn => fn()));
  assert.doesNotMatch(container(h, 'hint').content, /\[Read-only\]/);
  assert.equal(h.elements.get('composer').hidden, false);
  assert.deepEqual(h.sends, []);
});

test('Gmail keys: r in a Chat reader replies to that chat from the glasses', async () => {
  const { chat, sends } = chatFixture();
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat' }, chat });
  await h.pickRow(2);
  await h.key('r');
  await typeInto(h, 'reply-text', 'ok');
  await h.key('Enter', inField('reply-text'));
  await h.key('Enter');
  assert.deepEqual(sends, [{ id: 'fixture-0', text: 'ok' }]);
});

test('Bluetooth keyboard: typing in the Email label picker searches labels', async () => {
  const { fixture } = mailFixture();
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'email'] }, storage: { module: 'email' }, mail: fixture });
  await h.pickRow(1);
  assert.match(container(h, 'body').content, /Bulletins/);
  for (const letter of 'bull') await h.key(letter);
  const timer = [...h.timeouts].find(([, t]) => t.delay === 400);
  h.timeouts.delete(timer[0]); timer[1].fn(); await h.flush();
  const picker = container(h, 'body').content;
  assert.match(picker, /bull/);
  assert.match(picker, /Bulletins/);
  assert.doesNotMatch(picker, /\] Inbox/);
});

const emailHarness = fixture => moduleHarness({ capabilities: { modules: ['coding', 'email'] }, storage: { module: 'email' }, mail: fixture });

test('Gmail c: a new mail is typed on the glasses, Ctrl+Enter reviews, Enter sends once, Esc keeps the draft', async () => {
  const { fixture, sent } = mailFixture();
  const h = await emailHarness(fixture);
  await h.key('c');
  assert.equal(h.elements.get('mail-compose').hidden, false);
  assert.match(voiceBody(h), /^New message\nTo: \|\nCc: \nSubject: \n/);
  assert.equal(voiceHint(h), 'Ctrl+Enter review · Esc close');
  // Ctrl+Enter with no address: a note, still editing.
  await h.key('Enter', { ...inField('compose-to'), ctrlKey: true });
  assert.equal(voiceHint(h), 'Add a recipient first');
  await typeInto(h, 'compose-to', 'friend@example.test');
  h.elements.get('compose-subject').listeners.focus();
  await typeInto(h, 'compose-subject', 'Plan');
  assert.match(voiceBody(h), /To: friend@example\.test\nCc: \nSubject: Plan\|/);
  h.elements.get('compose-body').listeners.focus();
  await typeInto(h, 'compose-body', 'Line one');
  // Enter in the message is a new line, not a review.
  await h.key('Enter', inField('compose-body'));
  assert.equal(voiceHint(h), 'Ctrl+Enter review · Esc close');
  // Esc closes and keeps the draft; c opens it again with the text.
  await h.key('Escape', inField('compose-body'));
  assert.equal(h.elements.get('mail-compose').hidden, true);
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'menu-cursor'));
  await h.key('c');
  assert.match(voiceBody(h), /Subject: Plan\n\nLine one\|$/);
  await h.key('Enter', { ...inField('compose-body'), ctrlKey: true });
  assert.equal(voiceHint(h), 'Enter send · Esc edit');
  assert.match(voiceBody(h), /^New message\nTo: friend@example\.test/);
  // Typing is ignored on the review; Esc goes back to editing; Ctrl+Enter, then Enter sends.
  await h.key('Escape');
  assert.equal(voiceHint(h), 'Ctrl+Enter review · Esc close');
  await h.key('Enter', { ...inField('compose-body'), ctrlKey: true });
  await h.key('Enter');
  await h.key('Enter');
  assert.equal(sent.length, 1);
  const [draft] = sent;
  assert.deepEqual({ ...draft, sendId: typeof draft.sendId }, { account: 'work', mode: 'new', threadId: undefined, to: 'friend@example.test', cc: '', subject: 'Plan', body: 'Line one', sendId: 'string' });
  assert.equal(h.elements.get('mail-compose').hidden, true);
  assert.equal(h.elements.get('compose-body').value, '');
});

// The optional mail signature (Eugene, 2026-12-01: 'Sent from my glasses with HUD Desk', off by default): put
// into the body when the draft goes to review, so the review screen shows it and the mail sent is the mail
// reviewed; once per draft (taken out by hand, it stays out); never on a Coding or Chat reply.
test('mail signature: off by default; when on it is in the reviewed body before sending, once per draft', async () => {
  const signature = 'Sent from my glasses with HUD Desk';
  const compose = async h => {
    await h.key('c');
    await typeInto(h, 'compose-to', 'friend@example.test');
    h.elements.get('compose-body').listeners.focus();
    await typeInto(h, 'compose-body', 'See you at ten.  ');
    await h.key('Enter', { ...inField('compose-body'), ctrlKey: true });
  };
  // Off (nothing saved): the body is sent as typed.
  {
    const { fixture, sent } = mailFixture();
    const h = await emailHarness(fixture);
    await compose(h);
    assert.doesNotMatch(voiceBody(h), /HUD Desk/);
    await h.key('Enter');
    assert.equal(sent[0].body, 'See you at ten.  ');
  }
  // On: on the review screen, in the phone's text box, and in the mail sent.
  {
    const { fixture, sent } = mailFixture();
    const h = await moduleHarness({ capabilities: { modules: ['coding', 'email'] }, storage: { module: 'email', 'mail-signature': 'on' }, mail: fixture });
    await compose(h);
    assert.equal(voiceHint(h), 'Enter send · Esc edit');
    assert.match(voiceBody(h), /See you at ten\.\n\nSent from my glasses with HUD Desk$/);
    assert.equal(h.elements.get('compose-body').value, `See you at ten.\n\n${signature}`);
    await h.key('Enter');
    assert.equal(sent.length, 1);
    assert.equal(sent[0].body, `See you at ten.\n\n${signature}`);
  }
  // On, taken out by hand after the review: reviewed again without it, sent without it.
  {
    const { fixture, sent } = mailFixture();
    const h = await moduleHarness({ capabilities: { modules: ['coding', 'email'] }, storage: { module: 'email', 'mail-signature': 'on' }, mail: fixture });
    await compose(h);
    await h.key('Escape');
    await typeInto(h, 'compose-body', 'See you at ten.');
    await h.key('Enter', { ...inField('compose-body'), ctrlKey: true });
    assert.doesNotMatch(voiceBody(h), /HUD Desk/);
    await h.key('Enter');
    assert.equal(sent[0].body, 'See you at ten.');
  }
  // The phone's switch saves the choice; a Coding reply never gets it.
  {
    const h = await harness(3, true, 'hold', '', 0, false, '', '', '', { storage: { 'mail-signature': 'on' } });
    while (cursorRow(h) < 3) await h.key('ArrowDown');
    await h.key('o');
    await h.key('r');
    await typeInto(h, 'reply-text', 'Run the tests');
    await h.key('Enter', inField('reply-text'));
    assert.equal(voiceHint(h), 'Enter send · Esc edit');
    assert.doesNotMatch(voiceBody(h), /HUD Desk/);
    assert.equal(h.phone().mailSignature(), true);
    await h.phone().setMailSignature(false);
    assert.equal(h.phone().mailSignature(), false);
    assert.equal(h.storage.get('mail-signature'), 'off');
  }
});

test('Gmail r and a in a mail reader prefill the reply; the send carries the thread', async () => {
  const { fixture, sent } = mailFixture();
  const h = await emailHarness(fixture);
  await h.pickRow(2);
  await h.key('a');
  await h.flush();
  assert.match(voiceBody(h), /^Reply all: Field survey\nTo: "Test Desk" <desk@example\.test>\nCc: team@example\.test\nSubject: Re: Field survey\n\n\|$/);
  await typeInto(h, 'compose-body', 'Thanks');
  await h.key('Enter', { ...inField('compose-body'), ctrlKey: true });
  await h.key('Enter');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].mode, 'replyAll');
  assert.equal(sent[0].threadId, 'page0-0');
  assert.equal(sent[0].body, 'Thanks');
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'hint'), 'back in the mail reader');
});

test('Gmail e, #, Del, Shift+U and z act on the thread under the cursor or in the reader', async () => {
  const { fixture, actions } = mailFixture();
  const read = fixture.read;
  fixture.read = async (account, threadId) => { actions.push({ account, threadId, action: 'read' }); return read(account, threadId); };
  const h = await emailHarness(fixture);
  // Row 0 is the module, row 1 Filter by Label; move to the first thread.
  while (cursorRow(h) < 2) await h.key('j');
  await h.key('e');
  assert.deepEqual(actions.at(-1), { account: 'work', threadId: 'page0-0', action: 'archive' });
  assert.match(h.upgrades.findLast(u => u.containerName === 'menu-count').content, /Archived · z undo/);
  await h.key('z');
  assert.deepEqual(actions.at(-1), { account: 'work', threadId: 'page0-0', action: 'unarchive' });
  // In the reader: # moves to Trash and goes back to the list.
  await h.key('o');
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'hint'));
  await h.key('#');
  assert.equal(actions.at(-1).action, 'trash');
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'menu-cursor'), 'back on the list');
  await h.key('Delete');
  assert.equal(actions.at(-1).action, 'trash');
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'menu-cursor'), 'Del has no confirmation');
  await h.key('z');
  assert.equal(actions.at(-1).action, 'untrash');
  // s stars without leaving; Shift+U marks unread.
  await h.key('o');
  await h.key('s');
  assert.equal(actions.at(-1).action, 'star');
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'hint'), 'still in the reader');
  await h.key('U');
  assert.equal(actions.at(-1).action, 'unread');
  // z undoes the unread (through the read route).
  await h.key('z');
  assert.equal(actions.at(-1).action, 'read');
  // A second z has nothing left to undo.
  const count = actions.length;
  await h.key('z');
  assert.equal(actions.length, count);
});

test('Email opens on the first page of the newest message: page 1 of a one-message mail', async () => {
  // 1.0.98-1.0.99 gave Email Chat's fill-back and opened a one-message mail on its last page
  // (Eugene, 2026-11-28: "it should open on the first page").
  const one = mailFixture();
  one.messages.splice(0, 1);
  const h = await emailHarness(one.fixture);
  await h.pickRow(2);
  assert.match(container(h, 'hint').content, /Pg1\/[2-9]$/);
  assert.match(container(h, 'body').content, /^From: Second Desk\nDate: /);
  // A short newest message after an earlier one starts its own page and opens there, at its header.
  const two = mailFixture();
  two.messages[1].text = 'Short reply.';
  const h2 = await emailHarness(two.fixture);
  await h2.pickRow(2);
  assert.match(container(h2, 'hint').content, /Pg2\/2$/);
  assert.match(container(h2, 'body').content, /^From: Second Desk\nDate: [^\n]+\nSubject: Field survey\n\nShort reply\.$/);
});

test('Gmail j in a mail reader opens the next thread of the list', async () => {
  const { fixture } = mailFixture();
  const opened = [];
  const thread = fixture.thread;
  fixture.thread = async (account, id) => { opened.push(id); return thread(account, id); };
  const h = await emailHarness(fixture);
  await h.pickRow(2);
  await h.key('j');
  await h.key('k');
  assert.deepEqual(opened, ['page0-0', 'page0-1', 'page0-0']);
});

test('Ctrl+, lists the long-press menu actions on the glasses; a pick runs one, Esc returns', async () => {
  const h = await harness(2);
  await h.key(',', { ctrlKey: true });
  assert.deepEqual(menuItems(h), ['Refresh sessions', 'New Session', 'Usage', 'Font: Native ~10x27', 'Extra dimming: Off', 'Keys and voice commands']);
  await h.key('Escape');
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'menu-cursor'), 'back on the home list');
  // In a reader: Font, Background and Extra dimming; Font opens Compare fonts.
  await h.pick(2);
  await h.key(',', { ctrlKey: true });
  assert.match(menuItems(h)[0], /^Font: /);
  assert.match(menuItems(h)[1], /^Background: /);
  await h.key('Enter');
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'fine-native'), 'Compare fonts');
  assert.equal(h.exited(), 0);
});

const type = async (h, text) => { for (const ch of text) await h.key(ch); await h.debounce(); };
const readerOpen = h => h.pages.at(-1).textObject.some(c => c.containerName === 'hint');

// Eugene, 2026-11-27: "from the ctrl + , menu, after exiting out of the text or background menu, it
// should go back to the menu, not back to the main screen ... you exit one layer at a time".
test('one layer at a time: pages opened from Ctrl+, go back to the Ctrl+, list; the long-press menu\'s go to the reader', async () => {
  const h = await moduleHarness({ storage: { 'reader-text': 'terminus' } });
  h.api.thread = async () => ({ text: '/ Check this.\n> Checked.' });
  await h.pick(2);
  const inReader = () => h.pages.at(-1).textObject.some(c => c.containerName === 'fine-input');
  const inMenu = () => /^Font: /.test(menuItems(h)[0]) && !inReader();
  const backgrounds = () => JSON.stringify(sentFineTiles(h)) === JSON.stringify(fineExports.renderBackgroundComparison('terminus', 15, true,
    fineExports.TURN_BACKGROUNDS.indexOf('dimreplies') + 1));
  assert.ok(inReader());
  // Font: Compare fonts; a double-click goes back to the list, not to the reader.
  await h.key(',', { ctrlKey: true });
  assert.ok(inMenu());
  await h.key('Enter');
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'fine-native'), 'Compare fonts');
  await h.back();
  assert.ok(inMenu(), 'double-click on Compare fonts returns to the Ctrl+, list');
  // Background: Esc goes back to the list, and the cursor is still on Background.
  await h.key('ArrowDown');
  await h.key('Enter');
  assert.ok(backgrounds(), 'Compare backgrounds');
  await h.key('Escape');
  assert.ok(inMenu(), 'Esc on Compare backgrounds returns to the Ctrl+, list');
  await h.key('Enter');
  assert.ok(backgrounds(), 'the cursor stayed on Background');
  await h.back();
  // Extra dimming: its list goes back to the Ctrl+, list too.
  await h.key('ArrowDown');
  await h.key('Enter');
  assert.equal(menuItems(h)[0], 'Extra dimming');
  assert.equal(dimmingCursor(h), 'Off');
  await h.back();
  assert.ok(inMenu(), 'Extra dimming returns to the Ctrl+, list');
  await h.key('Escape');
  assert.ok(inReader(), 'Esc on the Ctrl+, list returns to the reader');
  // A choice still applies and shows the reader.
  await h.key(',', { ctrlKey: true });
  await h.key('ArrowDown');
  await h.key('Enter');
  await h.scroll('down');
  await h.tap();
  assert.equal(h.storage.get('reader-turn-bg'), 'ink58');
  assert.ok(inReader(), 'a choice returns to the reader');
  // The glasses' long-press menu is the firmware's and cannot be reopened: its pages go back to the reader.
  await h.menu(1101);
  await h.back();
  assert.ok(inReader(), 'long-press Font goes back to the reader');
  assert.equal(h.exited(), 0);
});

test('one layer at a time: Ctrl+, on the session list and Ctrl+Shift+P go back to their list', async () => {
  const h = await harness(3);
  h.api.usage = async () => ({ codex: { provider: 'codex', status: 'ok', weekly: { usedPercent: 25, resetDescription: 'tomorrow' } } });
  h.api.workspaces = async () => [{ id: 'fixture', name: 'Fixture workspace' }];
  const ctrlComma = () => JSON.stringify(menuItems(h)) === JSON.stringify(['Refresh sessions', 'New Session', 'Usage', 'Font: Native ~10x27', 'Extra dimming: Off', 'Keys and voice commands']);
  // Usage from Ctrl+,: back returns to the list with the cursor on Usage.
  await h.key(',', { ctrlKey: true });
  await h.key('ArrowDown');
  await h.key('ArrowDown');
  await h.key('Enter');
  assert.ok(sameTiles(h, usageTiles([{ name: 'Codex', bars: [{ label: 'week', percent: 25, reset: 'tomorrow' }] }])));
  await h.back();
  assert.ok(ctrlComma(), 'Usage returns to the Ctrl+, list');
  // New Session: step 2 goes back to step 1, step 1 to the Ctrl+, list.
  await h.key('ArrowUp');
  await h.key('Enter');
  assert.equal(h.pages.at(-1).textObject[0].content, 'New 1/4 Workspace');
  await h.back();
  assert.ok(ctrlComma(), 'New Session step 1 returns to the Ctrl+, list');
  await h.key('Escape');
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'menu-cursor'), 'Esc returns to the home list');
  // The same New Session from the long-press menu still goes home.
  await h.menu(1002);
  await h.back();
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'menu-cursor'), 'long-press New Session goes home');
  // Ctrl+Shift+P: Filter by Agent and the keys page go back to the palette with the typed query.
  await h.key('P', { ctrlKey: true, shiftKey: true });
  await type(h, 'agent');
  await h.key('Enter');
  assert.ok(menuItems(h).some(row => /Hermes Agent/.test(row)), 'Filter by Agent opened');
  await h.back();
  assert.match(menuItems(h)[0], /: agent\|$/, 'Filter by Agent returns to the palette, query kept');
  await h.key('Backspace'); await h.key('Backspace'); await h.key('Backspace'); await h.key('Backspace'); await h.key('Backspace');
  await type(h, 'keyboard');
  await h.key('Enter');
  await h.back();
  assert.match(menuItems(h)[0], /: keyboard\|$/, 'the keys page returns to the palette');
  // Typing still works in the reopened palette, and Esc there returns to the home list.
  await type(h, ' x');
  assert.match(menuItems(h)[0], /: keyboard x\|$/);
  await h.key('Escape');
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'menu-cursor'), 'Esc on the palette returns home');
  // A filter picker opened from the home row afterwards goes home again (no left-over way up).
  await h.pick(0);
  await h.back();
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'menu-cursor'), 'home-row Filter by Agent goes home');
});

test('phone keyboard button: red from the start, dashed wait when armed, green while keys arrive, red after they stop', async () => {
  // 2026-11-30 (Eugene: "next to the home button ... just make it go from grey to green"); 2026-12-07:
  // red fill whenever keys are not arriving, from the first start. The button is a
  // header tab whose label is an icon; the state text is its title (and aria-label), and the hint
  // shows it while armed and briefly when keys start or stop arriving.
  const h = await harness(2);
  const button = h.elements.get('key-focus');
  const hint = h.elements.get('key-hint');
  assert.equal(button.className, 'tab key warn', 'off: red from the first start, no key needed');
  assert.equal(button.title, 'BT keyboard not connected: tap');
  assert.equal(hint.hidden, true, 'no hint while off');
  button.listeners.click();
  assert.equal(button.className, 'tab key wait', 'armed: green dashed outline, no key has arrived yet');
  assert.equal(button.title, 'BT keyboard on: press any key');
  assert.equal(hint.hidden, false);
  assert.equal(hint.textContent, 'BT keyboard on: press any key', 'the armed hint shows under the header');
  await h.key('j');
  assert.equal(button.className, 'tab key on', 'working: the selected tab green');
  assert.equal(button.title, 'BT keyboard working ✓ (tap again if keys stop)');
  assert.equal(h.storage.get('phone-keys-seen'), undefined, 'no first-key flag is saved');
  // Second line (2026-12-02): how the screen is kept on; this stub page has neither a wake lock nor a video.
  assert.equal(hint.textContent, 'BT keyboard working ✓ (tap again if keys stop)\nScreen on: not available');
  const [id, hide] = [...h.timeouts].find(([, t]) => t.delay === 4000);
  h.timeouts.delete(id);
  hide.fn();
  assert.equal(hint.hidden, true, 'the working hint goes after 4 s; the button stays green');
  assert.equal(button.className, 'tab key on');
  await h.key('k');
  assert.equal(hint.hidden, true, 'more keys do not bring the hint back');
  h.blur();
  assert.equal(button.className, 'tab key warn', 'off again on blur: red');
  assert.equal(button.title, 'BT keyboard not connected: tap');
  assert.equal(hint.hidden, false, 'the warning is visible after keys stop');
  assert.equal(hint.textContent, button.title, 'the warning fits in the same status row');
  const [warningId, hideWarning] = [...h.timeouts].find(([, t]) => t.delay === 4000);
  h.timeouts.delete(warningId);
  hideWarning.fn();
  assert.equal(hint.hidden, true, 'the warning goes after 4 s');
  assert.equal(button.className, 'tab key warn', 'the button keeps the warning color');
  // A key that arrives without a press also shows it works.
  await h.keyup('k');
  assert.equal(button.className, 'tab key on');
  // The labels follow the language; the red look's title too.
  i18nExports.setLang('de');
  try {
    h.blur();
    assert.equal(button.title, 'BT-Tastatur nicht verbunden: tippen');
  } finally {
    i18nExports.setLang('en');
  }
});

test('phone keyboard warning: red on a fresh phone, the switch off gives grey, saved across a reload', async () => {
  const h = await harness(2);
  const button = h.elements.get('key-focus');
  assert.equal(button.className, 'tab key warn', 'fresh phone, no saved values: red at start');
  await h.key('j');
  await h.flush();
  assert.equal(button.className, 'tab key on');
  h.blur();
  assert.equal(button.className, 'tab key warn');
  const toggle = h.elements.get('key-warn');
  assert.equal(toggle.checked, true, 'on by default');
  toggle.checked = false;
  toggle.listeners.change({ target: toggle });
  await h.flush();
  assert.equal(h.storage.get('phone-key-warn'), 'off');
  assert.equal(button.className, 'tab key', 'switch off: quiet grey');
  assert.equal(button.title, 'Enable BT keyboard');
  toggle.checked = true;
  toggle.listeners.change({ target: toggle });
  await h.flush();
  assert.equal(button.className, 'tab key warn');
  // Saved values survive a reload (the fake phone storage).
  const h2 = await moduleHarness({ storage: Object.fromEntries(h.storage) });
  assert.equal(h2.elements.get('key-focus').className, 'tab key warn', 'reload: still red before the tap');
  assert.equal(h2.elements.get('key-warn').checked, true);
  const h3 = await moduleHarness({ storage: { 'phone-key-warn': 'off' } });
  assert.equal(h3.elements.get('key-focus').className, 'tab key', 'reload with the switch off: grey');
  assert.equal(h3.elements.get('key-warn').checked, false);
  for (const lang of i18nExports.LANGS) {
    assert.ok(i18nExports.dictionaryFor(lang).keyFocusWarn, lang);
    assert.ok(i18nExports.dictionaryFor(lang).keyWarnLabel, lang);
  }
});

// A fake Screen Wake Lock API: each request gives a sentinel that the test (or the 'browser') can release.
function fakeWakeLock() {
  const requests = [];
  const sentinels = [];
  const wakeLock = {
    request: async type => {
      requests.push(type);
      const sentinel = { released: false, listeners: {}, addEventListener(name, fn) { this.listeners[name] = fn; },
        async release() { if (this.released) return; this.released = true; this.listeners.release?.(); } };
      sentinels.push(sentinel);
      return sentinel;
    },
  };
  return { requests, sentinels, navigator: { wakeLock } };
}

test('phone keyboard keeps the screen on: a key holds a wake lock, the hint and Settings name it, the idle time and the switch let go', async () => {
  // Eugene, 2026-12-02: "The second I lock my phone or turn off the phone's screen, the BT keyboard stops
  // working." Android gives a locked phone's keys to its lock screen, so the page keeps the screen on.
  const lock = fakeWakeLock();
  const h = await moduleHarness({ navigator: lock.navigator });
  const hint = h.elements.get('key-hint');
  const status = h.elements.get('key-awake-status');
  const toggle = h.elements.get('key-awake');
  assert.equal(toggle.checked, true, 'on by default');
  assert.equal(status.textContent, 'Screen on: from the next key');
  assert.deepEqual(lock.requests, [], 'nothing held before a key');
  // The keyboard button's press is a gesture too: the screen is held from the press.
  h.elements.get('key-focus').listeners.click();
  await h.flush();
  assert.deepEqual(lock.requests, ['screen']);
  assert.equal(hint.textContent, 'BT keyboard on: press any key\nScreen on: wake lock');
  assert.equal(status.textContent, 'Screen on: wake lock');
  await h.key('j');
  await h.key('k');
  assert.equal(lock.requests.length, 1, 'held: later keys ask for nothing');
  assert.equal(hint.textContent, 'BT keyboard working ✓ (tap again if keys stop)\nScreen on: wake lock');
  // The browser drops the lock when the page is hidden (the phone locked by its button); shown again (unlocked),
  // the page asks at once, without waiting for a key.
  await h.visibility('hidden');
  await lock.sentinels[0].release();
  assert.equal(status.textContent, 'Screen on: from the next key');
  assert.equal(lock.requests.length, 1, 'nothing is asked while hidden');
  await h.visibility('visible');
  assert.equal(lock.requests.length, 2);
  assert.equal(status.textContent, 'Screen on: wake lock');
  // Ten minutes without a key: let go, so a phone left alone sleeps; one idle timer however many keys came.
  const idle = [...h.timeouts].filter(([, t]) => t.delay === keyAwakeExports.KEY_AWAKE_IDLE_MS);
  assert.equal(idle.length, 1);
  h.timeouts.delete(idle[0][0]);
  idle[0][1].fn();
  await h.flush();
  assert.equal(lock.sentinels[1].released, true);
  assert.equal(status.textContent, 'Screen on: from the next key');
  await h.key('j');
  assert.equal(lock.requests.length, 3, 'the next key holds it again');
  // Switched off: let go now, saved on the phone under the key shared with demo mode, and keys ask for nothing.
  toggle.checked = false;
  toggle.listeners.change({ target: toggle });
  await h.flush();
  assert.equal(lock.sentinels[2].released, true);
  assert.equal(status.textContent, 'Off: the screen turns off as usual.');
  assert.equal(h.storage.get('phone-key-awake'), 'off');
  await h.key('k');
  assert.equal(lock.requests.length, 3, 'off: no wake lock');
  assert.equal(h.elements.get('key-hint').textContent.includes('Screen on'), false, 'no second line while off');
  // Saved off: a new start keeps it off.
  const again = fakeWakeLock();
  const h2 = await moduleHarness({ navigator: again.navigator, storage: { 'phone-key-awake': 'off' } });
  assert.equal(h2.elements.get('key-awake').checked, false);
  await h2.key('j');
  assert.deepEqual(again.requests, []);
  // The status line follows the saved language.
  try {
    const h3 = await moduleHarness({ navigator: fakeWakeLock().navigator, storage: { lang: 'de' } });
    await h3.key('j');
    assert.equal(h3.elements.get('key-awake-status').textContent, 'Bildschirm an: Wake Lock');
  } finally {
    i18nExports.setLang('en');
  }
});

test('phone Black screen: the header button shows while the keyboard is in use; keys still drive the glasses under the cover; a 1 s hold leaves it', async () => {
  const h = await harness(3);
  const fab = h.elements.get('black-screen');
  const cover = h.elements.get('black-cover');
  const coverHint = h.elements.get('black-cover-hint');
  assert.equal(fab.hidden, true, 'no Black screen button before the keyboard is used');
  await h.key('j');
  assert.equal(fab.hidden, false, 'shown once keys arrive');
  const start = cursorRow(h);
  fab.listeners.click();
  assert.equal(cover.hidden, false, 'the cover opens');
  assert.equal(coverHint.hidden, false, 'its hint shows');
  assert.equal(fab.hidden, true, 'the button is not shown over its own cover');
  // Keys keep driving the glasses, Esc included; none closes the cover.
  await h.key('j');
  assert.equal(cursorRow(h), start + 1, 'j moved the glasses cursor under the cover');
  await h.key('Escape');
  assert.equal(cover.hidden, false, 'Esc is the glasses\' key, not the cover\'s');
  // The hint goes after 2 s.
  const hintTimer = [...h.timeouts].find(([, t]) => t.delay === blackCoverExports.COVER_HINT_MS);
  h.timeouts.delete(hintTimer[0]);
  hintTimer[1].fn();
  assert.equal(coverHint.hidden, true);
  // A tap does nothing; a hold of 1 s leaves.
  let prevented = 0;
  const touch = (type, extra = {}) => cover.listeners[type]({ type, pointerId: 1, clientX: 100, clientY: 300, preventDefault() { prevented++; }, ...extra });
  touch('pointerdown');
  touch('pointerup');
  touch('click');
  assert.equal(cover.hidden, false, 'a tap does not leave');
  assert.equal(prevented, 3, 'every touch event is cancelled');
  assert.ok(![...h.timeouts.values()].some(t => t.delay === blackCoverExports.COVER_HOLD_MS), 'the released tap left no hold timer');
  touch('pointerdown');
  const hold = [...h.timeouts].find(([, t]) => t.delay === blackCoverExports.COVER_HOLD_MS);
  h.timeouts.delete(hold[0]);
  hold[1].fn();
  assert.equal(cover.hidden, true, 'held 1 s: the cover closes');
  assert.equal(fab.hidden, false, 'the button is back while keys work');
  // The page hidden (the phone locked) closes the cover: whoever unlocks the phone sees the page, not a black screen.
  // (Settings had a second button until 2026-12-03; the header's is the only one.)
  h.elements.get('black-screen').listeners.click();
  assert.equal(cover.hidden, false);
  await h.visibility('hidden');
  assert.equal(cover.hidden, true);
  assert.equal(fab.hidden, true, 'keys stopped: no Black screen button');
  await h.visibility('visible');
  assert.equal(cover.hidden, true);
});

// After an unlock (Eugene, 2026-12-03, on 1.0.160: "HUD desk not get the BT keyboard back, I have to presss the keyboard
// again"): Android gives the keys back to the WebView only after a touch on it, so the page asks for one tap anywhere and
// that tap does what the keyboard button does.
test('phone keyboard after an unlock: "Tap anywhere to reconnect the keyboard", and the first tap anywhere is the keyboard button', async () => {
  const lock = fakeWakeLock();
  const h = await moduleHarness({ navigator: lock.navigator });
  // The stub page makes an element on its first lookup (hidden false), so the banner shows only where main.ts set it.
  const shown = () => h.elements.get('key-reconnect')?.hidden === false;
  const button = h.elements.get('key-focus');
  const black = h.elements.get('black-screen');
  // Keys never used: locking and unlocking shows nothing.
  await h.visibility('hidden');
  await h.visibility('visible');
  assert.equal(shown(), false, 'no banner when the keyboard was not in use');
  await h.tapPage();
  assert.equal(button.className, 'tab key warn', 'a tap without the banner changes nothing');
  // Keys in use, then the power button: the window blurs first, then the page is hidden.
  await h.key('j');
  assert.equal(button.className, 'tab key on');
  assert.equal(black.hidden, false, 'Black screen in the header while keys arrive');
  h.blur();
  await h.visibility('hidden');
  assert.equal(button.className, 'tab key warn');
  assert.equal(black.hidden, true);
  assert.equal(shown(), false, 'nothing shows while the page is hidden');
  await h.visibility('visible');
  assert.equal(shown(), true, 'shown again: the banner asks for a tap');
  assert.equal(button.className, 'tab key warn', 'the keys are not back yet');
  // The first tap anywhere (here on a card): what the keyboard button does (armed, the hint, the screen held).
  const requests = lock.requests.length;
  await h.tapPage({ tagName: 'SECTION', id: 'sessions-card' });
  assert.equal(shown(), false, 'the banner goes');
  assert.equal(button.title, 'BT keyboard on: press any key');
  assert.equal(h.elements.get('key-hint').hidden, false);
  assert.equal(black.hidden, false, 'armed: Black screen is back in the header');
  assert.ok(lock.requests.length > requests || lock.sentinels.some(s => !s.released), 'the screen is held again');
  await h.key('k');
  assert.equal(button.className, 'tab key on');
  // A second tap does nothing more: the banner is gone and its job done.
  await h.tapPage();
  assert.equal(button.className, 'tab key on');
  // Hidden without a blur first (the Even app sent to the background): the same.
  await h.visibility('hidden');
  await h.visibility('visible');
  assert.equal(shown(), true);
  // Keys that come back by themselves (the Even app gave the WebView the focus): the banner goes without a tap.
  await h.key('j');
  assert.equal(shown(), false);
  assert.equal(button.className, 'tab key on');
  // The keyboard button itself as the first tap: the same result, once.
  await h.visibility('hidden');
  await h.visibility('visible');
  assert.equal(shown(), true);
  await h.tapPage({ tagName: 'BUTTON', id: 'key-focus' });
  button.listeners.click();
  assert.equal(shown(), false);
  assert.equal(button.title, 'BT keyboard on: press any key');
  // The banner's words in all nine languages.
  for (const lang of i18nExports.LANGS) assert.ok(i18nExports.dictionaryFor(lang).keyReconnect, lang);
  assert.equal(i18nExports.dictionaryFor('en').keyReconnect, 'Tap anywhere to reconnect the keyboard');
});

test('IDE keys: Ctrl+P quick-opens a session by typed words; Ctrl+Shift+P runs a command', async () => {
  const h = await harness(12);
  await h.key('p', { ctrlKey: true });
  assert.match(menuItems(h)[0], /^Open: \|/);
  await type(h, 'sion 11');
  assert.deepEqual(menuItems(h).slice(0, 2), ['Open: sion 11|', 'Session 11 [Codex]']);
  await h.key('Enter');
  assert.ok(readerOpen(h));
  assert.match(container(h, 'body').content, /Content terminal-11/);
  // Command palette from the reader: "usa" finds Usage among the actions.
  await h.key('P', { ctrlKey: true, shiftKey: true });
  await type(h, 'usa');
  assert.equal(menuItems(h)[1], 'Usage');
  await h.key('Escape');
  assert.ok(readerOpen(h), 'Esc returns to the reader');
});

test('IDE keys: Ctrl+Tab lists recent conversations and releasing Ctrl opens the marked one; Alt+Left/Right walk the history', async () => {
  const h = await harness(3);
  await h.pick(2);           // Session 0
  await h.key('u');
  await h.pick(3);           // Session 1
  await h.key('Tab', { ctrlKey: true });
  assert.deepEqual(menuItems(h), ['[Coding] Session 1', '[Coding] Session 0']);
  // Every Tab moves the open list, with or without Ctrl, and on keyup if the keydown never came.
  await h.key('Tab');
  await h.keyup('Tab');
  await h.keyup('Tab');
  await h.key('Tab', { shiftKey: true, ctrlKey: true });
  await h.keyup('Tab');
  // Wrapped twice and back: the cursor is on Session 1; one more Tab, then release Ctrl.
  await h.key('Tab', { ctrlKey: true });
  await h.keyup('Tab');
  await h.keyup('Control');
  assert.match(container(h, 'body').content, /Content terminal-0/);
  // History: list, Session 0, list, Session 1, Session 0 (the Ctrl+Tab choice is a visit too).
  await h.key('ArrowLeft', { altKey: true });
  assert.match(container(h, 'body').content, /Content terminal-1/);
  await h.key('ArrowRight', { altKey: true });
  assert.match(container(h, 'body').content, /Content terminal-0/);
});

test('Recent: plain Shift+Tab moves backward without switching modules', async () => {
  const h = await harness(3);
  await h.pick(2);
  await h.key('u');
  await h.pick(3);
  await h.key('u');
  await h.pick(4);
  await h.key('e', { ctrlKey: true });
  assert.deepEqual(menuItems(h), ['[Coding] Session 2', '[Coding] Session 1', '[Coding] Session 0']);
  await h.key('Tab', { shiftKey: true }); await h.keyup('Tab', { shiftKey: true });
  await h.key('Enter');
  assert.match(container(h, 'body').content, /Content terminal-2/);
});

test('IDE keys: Ctrl+F finds the next page with a word; Ctrl+Home/End; Ctrl+R; Ctrl+N; Ctrl+1/2 switch modules', async () => {
  const { fixture } = mailFixture();
  const h = await emailHarness(fixture);
  await h.key('1', { ctrlKey: true });
  assert.match(h.pages.at(-1).textObject.find(c => c.containerName === 'menu-head')?.content ?? container(h, 'head').content, /Coding/);
  h.api.thread = async () => ({ text: Array.from({ length: 40 }, (_, i) => `> Line ${i + 1}${i === 3 ? ' needle' : ''}`).join('\n') });
  await h.pick(2);
  const last = container(h, 'body').content;
  await h.key('f', { ctrlKey: true });
  await type(h, 'needle');
  await h.key('Enter');
  // The match between the find markers (native text, 2026-12-02).
  assert.match(container(h, 'body').content, /Line 4 ▷needle◁/);
  await h.key('Escape');
  await h.key('End', { ctrlKey: true });
  assert.equal(container(h, 'body').content, last);
  await h.key('Home', { ctrlKey: true });
  assert.match(container(h, 'body').content, /^> Line 1$/m);
  await h.key('u');
  // Ctrl+N in Coding opens New Session's workspace choice; Ctrl+2 goes to Email.
  await h.key('n', { ctrlKey: true });
  assert.ok(h.pages.length > 0);
  await h.key('2', { ctrlKey: true });
  await h.flush();
  assert.match(JSON.stringify(h.pages.at(-1)), /Email/);
});

// ---- Find in a module list and content search (2026-12-02; Eugene: "For BT keyboard shortcuts, I also want Ctrl F
// and F3 allow searching on the main Code/message/email/reader/AI chat menus") ----
// Invented chat titles: words that no network name, time or date label holds, so Find's every-word rule sees titles.
const findChats = () => {
  const fixture = chatFixture();
  const titles = ['Harbour crew', 'Garden plot', 'Book club', 'Choir', 'Harbour pilots', 'Ferry times', 'Bake sale', 'Cycle team', 'Quiz night', 'Harbour lights'];
  fixture.rows.forEach((row, i) => { row.title = titles[i]; });
  return fixture;
};
const settle = async h => { for (let i = 0; i < 8; i++) await h.flush(); };
const rowZeroRight = h => container(h, 'menu-count').content.trim();
const findCursor = h => container(h, 'menu-cursor').content.split('\n').findIndex(line => line.startsWith('>'));
const bodyRows = h => container(h, 'body').content.split('\n');

test('List find: Ctrl+F puts the query in row 0; typing moves the cursor at once; F3 and Shift+F3 cross pages and wrap; no match; Esc', async () => {
  const fixture = findChats();
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat' }, chat: fixture.chat });
  assert.equal(rowZeroRight(h), '1-8 of many');
  await h.key('f', { ctrlKey: true });
  assert.equal(rowZeroRight(h), 'Find: |');
  // Typing: the first chat whose shown text holds 'harb' (row 2: row 0, Filter, then the chats), at once.
  for (const ch of 'harb') await h.key(ch);
  assert.equal(rowZeroRight(h), 'Find: harb|');
  assert.equal(findCursor(h), 2);
  // F3: the next match on this page, then on the next page (the list reads page 1), then round to the first.
  await h.key('F3'); await settle(h);
  assert.equal(findCursor(h), 6, 'Harbour pilots');
  await h.key('F3'); await settle(h);
  assert.equal(fixture.lists.at(-1).page, 1);
  assert.match(bodyRows(h)[2], /Harbour lights/);
  assert.equal(findCursor(h), 3);
  assert.equal(rowZeroRight(h), 'Find: harb|', 'the label stays on the next page');
  await h.key('F3'); await settle(h);
  assert.equal(fixture.lists.at(-1).page, 0);
  assert.equal(findCursor(h), 2);
  assert.equal(rowZeroRight(h), 'Find: harb| · wrapped');
  // Shift+F3 from the first match: round the other way to the last one.
  await h.key('F3', { shiftKey: true }); await settle(h);
  assert.equal(fixture.lists.at(-1).page, 1);
  assert.equal(findCursor(h), 3);
  // Esc ends Find: the range comes back and the cursor stays.
  await h.key('Escape');
  assert.equal(rowZeroRight(h), '9-10 of many');
  assert.equal(findCursor(h), 3);
  // j/k move again (no longer typed into a query).
  await h.key('k');
  assert.equal(findCursor(h), 2);
  // No match: typed words found nowhere, after the pause in typing that lets Find read further pages.
  await h.key('f', { ctrlKey: true });
  await type(h, 'zebra'); await settle(h);
  assert.equal(rowZeroRight(h), 'Find: zebra| · not found');
  assert.equal(findCursor(h), 2, 'the cursor stays');
  // Accents and case are ignored (the bridge's rule too): 'HARBOUR' finds 'Harbour crew' after wrapping.
  await h.key('Escape');
  await h.key('f', { ctrlKey: true });
  await type(h, 'CRÉW'); await settle(h);
  assert.equal(fixture.lists.at(-1).page, 0);
  assert.equal(findCursor(h), 2);
});

test('List find: F3 with no Find on repeats the last query; Ctrl+Shift+P offers Find on a list; Coding finds across its pages in one read', async () => {
  const h = await moduleHarness({});
  const threads = await h.api.threads();
  threads[11].title = 'Release notes draft';
  const reads = [];
  const listThreads = h.api.threads;
  h.api.threads = async () => { reads.push(1); return listThreads(); };
  await h.key('p', { ctrlKey: true, shiftKey: true });
  for (const ch of 'find') await h.key(ch);
  await h.debounce();
  assert.ok(container(h, 'body').content.includes('Find (Ctrl+F)'), 'the command palette lists Find on a module list');
  await h.key('Enter'); await settle(h);
  assert.equal(rowZeroRight(h), 'Find: |');
  const before = reads.length;
  await type(h, 'release'); await settle(h);
  // Coding: seven sessions a page under the two filters; Session 11 is on page 1, row 3 + 4.
  assert.equal(findCursor(h), 7);
  assert.match(bodyRows(h)[6], /Release notes draft/);
  assert.equal(reads.length - before, 2, 'one read for Find, one for the page it shows');
  await h.key('Escape');
  await h.key('k');
  await h.key('F3'); await settle(h);
  assert.equal(findCursor(h), 7, 'F3 found it again with the last query');
  assert.equal(rowZeroRight(h), 'Find: release|');
  // Once more: round the list to the same row, with the note.
  await h.key('F3'); await settle(h);
  assert.equal(findCursor(h), 7);
  assert.equal(rowZeroRight(h), 'Find: release| · wrapped');
});

test('Search: Enter on a list\'s Find query lists the matching chats under Search:, the snippet follows the cursor; a result opens on its first page with the query', async () => {
  const fixture = findChats();
  fixture.messages[0].text = Array.from({ length: 40 }, (_, i) => `Line ${i + 1}${i === 2 || i === 33 ? ' about the tide needle' : ''}.`).join('\n');
  const searches = [];
  const search = { chat: async (networks, q, page, size) => {
    searches.push({ networks, q, page, size });
    return { items: [{ ...fixture.rows[3], snippet: 'Fixture sender: about the tide needle' }, { ...fixture.rows[6], snippet: 'Fixture sender: a second needle' }], hasMore: false, total: 2 };
  } };
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'], search: ['coding', 'chat'] }, storage: { module: 'chat' }, chat: fixture.chat, search });
  await h.key('j'); await h.key('j'); await h.key('j');
  const listCursor = findCursor(h);
  await h.key('f', { ctrlKey: true });
  for (const ch of 'needle') await h.key(ch);
  await h.key('Enter'); await settle(h);
  assert.deepEqual(JSON.parse(JSON.stringify(searches)), [{ networks: [], q: 'needle', page: 0, size: 8 }], 'eight results and the status row under row 0');
  assert.ok(container(h, 'head').content.startsWith('[Search: needle]'), container(h, 'head').content);
  assert.equal(rowZeroRight(h), '1-2 of 2');
  const rows = bodyRows(h);
  assert.match(rows[0], /Choir/);
  assert.match(rows[1], /Bake sale/);
  assert.match(rows.at(-1), /about the tide needle/, 'the status row: the snippet of the row under the cursor');
  assert.equal(findCursor(h), 1);
  await h.scroll('down');
  assert.match(bodyRows(h).at(-1), /a second needle/);
  await h.scroll('down');
  assert.equal(findCursor(h), 2, 'the status row is not a row to pick');
  await h.scroll('up');
  // A click opens the chat on its first page with the query; F3 goes on to the next page with it.
  await h.tap(); await settle(h);
  assert.ok(readerOpen(h));
  assert.match(container(h, 'body').content, /Line 3 about the tide ▷needle◁/);
  assert.match(container(h, 'voice').content, /Find: needle · page \d+\/\d+/);
  await h.key('F3'); await settle(h);
  assert.match(container(h, 'body').content, /Line 34 about the tide ▷needle◁/);
  assert.deepEqual(fixture.marked, [], 'opened from a search: not marked read in Beeper');
  assert.match(container(h, 'body').content, /▷needle◁/, 'the match marked (native text)');
  // Esc: the marks go, the chat stays; Esc again: the results, cursor on the result; once more: the list where
  // Find started, cursor kept.
  await h.key('Escape'); await settle(h);
  assert.ok(readerOpen(h));
  assert.doesNotMatch(container(h, 'body').content, /[▷◁]/);
  await h.key('Escape'); await settle(h);
  assert.ok(container(h, 'head').content.startsWith('[Search: needle]'));
  assert.equal(findCursor(h), 1);
  await h.key('Escape'); await settle(h);
  assert.match(container(h, 'head').content, /^\[Messaging/);
  assert.equal(findCursor(h), listCursor);
  assert.equal(rowZeroRight(h), '1-8 of many', 'Find ended with the search');
});

test('Search: no results, a failed search and a bridge without the route', async () => {
  const fixture = findChats();
  let answer = { items: [], hasMore: false, total: 0 };
  const search = { chat: async () => { if (answer instanceof Error) throw answer; return answer; } };
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'], search: ['coding', 'chat'] }, storage: { module: 'chat' }, chat: fixture.chat, search });
  await h.key('f', { ctrlKey: true });
  for (const ch of 'quartz') await h.key(ch);
  await h.key('Enter'); await settle(h);
  assert.match(bodyRows(h)[0], /No results/);
  assert.equal(findCursor(h), -1, 'no cursor on a page with nothing to pick');
  await h.scroll('down'); await h.tap();
  assert.match(bodyRows(h)[0], /No results/, 'a swipe and a click do nothing');
  await h.key('Escape'); await settle(h);
  answer = new Error('beeper-network');
  await h.key('f', { ctrlKey: true });
  for (const ch of 'quartz') await h.key(ch);
  await h.key('Enter'); await settle(h);
  assert.match(bodyRows(h)[0], /Search failed/);
  await h.key('Escape'); await settle(h);
  // An older bridge (no capabilities.search): Enter says so where the query shows; Find in the list goes on.
  const old = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat' }, chat: findChats().chat, search });
  await old.key('f', { ctrlKey: true });
  for (const ch of 'harb') await old.key(ch);
  await old.key('Enter'); await settle(old);
  assert.equal(rowZeroRight(old), 'Search: update the bridge');
  assert.match(container(old, 'head').content, /^\[Messaging/, 'still the list');
  await old.key('F3'); await settle(old);
  assert.equal(findCursor(old), 6, 'F3 still finds in the list');
});

test('Search in Email, Coding and the Reader: each module\'s route, its rows, and the opened item on the page with the query', async () => {
  // Email: the mailbox on screen; the thread opens on the first page with the query and is not marked read.
  const { fixture: mailbox } = mailFixture();
  let reads = 0;
  const read = mailbox.read;
  mailbox.read = async (...args) => { reads++; return read(...args); };
  const mailSearches = [];
  const mailSearch = { mail: async (account, q, page, size) => {
    mailSearches.push({ account, q, page, size });
    return { items: [{ account: 'work', id: 'found-1', from: 'Survey Office', subject: 'Line counts', date: Date.now(), unread: true, count: 2, snippet: 'Survey line 9.' }], hasMore: false, total: 1 };
  } };
  const email = await moduleHarness({ capabilities: { modules: ['coding', 'email'], search: ['email'] }, storage: { module: 'email' }, mail: mailbox, search: mailSearch });
  await email.key('f', { ctrlKey: true });
  for (const ch of 'line 9') await email.key(ch);
  await email.key('Enter'); await settle(email);
  assert.deepEqual(mailSearches, [{ account: 'work', q: 'line 9', page: 0, size: 8 }]);
  assert.match(bodyRows(email)[0], /Survey Office - Line counts/);
  await email.tap(); await settle(email);
  assert.match(container(email, 'voice').content, /Find: line 9 · page \d\/\d/);
  assert.equal(reads, 0, 'not marked read in Gmail');

  // Coding: the sessions the list shows, newest output first, at most 30; a result opens its session.
  const codingSearches = [];
  const codingSearch = { coding: async (handles, q, page, size) => {
    codingSearches.push({ handles, q, page, size });
    return { items: [{ handle: 'terminal-3', snippet: 'Content terminal-3' }, { handle: 'terminal-unknown', snippet: 'x' }], hasMore: false, total: 2, searched: 15, of: 15 };
  } };
  const coding = await moduleHarness({ capabilities: { search: ['coding'] }, search: codingSearch });
  (await coding.api.threads()).forEach((t, i) => { t.lastOutputAt = 1000 + i; });
  await coding.key('f', { ctrlKey: true });
  for (const ch of 'content') await coding.key(ch);
  await coding.key('Enter'); await settle(coding);
  assert.equal(codingSearches[0].handles.length, 15);
  assert.equal(codingSearches[0].handles[0], 'terminal-14', 'newest output first');
  assert.equal(bodyRows(coding).filter(row => row.includes('Session')).length, 1, 'a handle the list does not show is left out');
  await coding.tap(); await settle(coding);
  assert.match(container(coding, 'body').content, /▷Content◁ terminal-3/);
  assert.match(container(coding, 'voice').content, /Find: content · page 1\/1/);
  await coding.key('Escape'); await settle(coding); // the marks
  await coding.key('Escape'); await settle(coding); // back
  assert.ok(container(coding, 'head').content.startsWith('[Search: content]'), 'back to the results');

  // Reader: a document whose pages do not hold the query (the match was in its title) says so.
  const { reader } = readerFixture();
  const docs = await reader.list(0);
  const readerSearch = { reader: async () => ({ items: [{ ...docs.items[0], snippet: docs.items[0].title }], hasMore: false, total: 1 }) };
  const library = await moduleHarness({ capabilities: { modules: ['coding', 'reader'], search: ['reader'] }, storage: { module: 'reader' }, reader, search: readerSearch });
  await library.key('f', { ctrlKey: true });
  for (const ch of 'xylophone') await library.key(ch);
  await library.key('Enter'); await settle(library);
  await library.tap(); await settle(library);
  assert.match(container(library, 'voice').content, /Find: xylophone · not on these pages/);
});

test('List find and Search in the menu font: the label is drawn in row 0, the status row follows the cursor, Esc restores', async () => {
  const fixture = findChats();
  const search = { chat: async () => ({ items: [{ ...fixture.rows[3], snippet: 'Fixture sender: first snippet' },
    { ...fixture.rows[6], snippet: 'Fixture sender: second snippet' }], hasMore: false, total: 2 }) };
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'], search: ['coding', 'chat'] },
    storage: { module: 'chat', 'list-text': 'terminus' }, chat: fixture.chat, search });
  const tiles = () => JSON.stringify(shownTiles(h));
  const before = tiles();
  await h.key('f', { ctrlKey: true }); await settle(h);
  assert.ok(tiles() !== before, 'the Find label is drawn where the range was');
  for (const ch of 'choir') await h.key(ch);
  await settle(h);
  await h.key('Escape'); await settle(h);
  for (let i = 0; i < 5; i++) await h.key('k');
  await settle(h);
  assert.ok(tiles() === before, 'Esc and the cursor back on row 0: the list as before Find');
  await h.key('f', { ctrlKey: true });
  for (const ch of 'snip') await h.key(ch);
  await h.key('Enter'); await settle(h);
  assert.ok(h.pages.at(-1).imageObject?.length === 4, 'the results list is a tile page in the menu font');
  const first = tiles();
  await h.scroll('down'); await settle(h);
  const second = tiles();
  assert.ok(second !== first, 'the cursor and the status row moved');
  await h.scroll('up'); await settle(h);
  assert.ok(tiles() === first, 'back on the first result: its snippet again');
});

// ---- Find marks (2026-12-02; Eugene: "The searched term is not highlighted or boxed or shown in anyway. Should we add
// highlighting or underline or boxing? ... I want to make sure the search highlighting works with that") ----
// The screen's pixels from its four tiles.
const screenOf = tiles => {
  const out = new Uint8ClampedArray(576 * 288);
  fineExports.FINE_TILES.forEach((tile, i) => {
    for (let y = 0; y < tile.height; y++) for (let x = 0; x < tile.width; x++) out[(tile.yPosition + y) * 576 + tile.xPosition + x] = tiles[i][y * tile.width + x];
  });
  return out;
};

test('find marks in a pixel font: reverse video on every match of your rows and replies, on every background, halo on and off', () => {
  const rows = ['/ find the needle in my question', '', '> the reply holds a needle and a needle', 'no match on this row'];
  const page = { text: rows.join('\n'), userTurns: [1, 0, 0, 0], firstLine: 0, lastLine: 3 };
  const marks = rows.flatMap((line, row) => textMatch.matchRanges(line, textMatch.queryWords('NEEDLE')).map(([start, end]) => ({ row, start, end })));
  assert.equal(marks.length, 3, 'every match on the page, not only the first');
  const status = { left: 'Find: needle', right: 'Pg1/1' };
  const level = fineExports.inkByte(fineExports.FIND_MARK_INK);
  for (const font of ['terminus', 'scientifica', 'galmuri14', 'roboto14']) {
    const boxes = fineExports.findMarkBoxes(page, font, marks);
    assert.equal(boxes.length, 3);
    for (const background of fineExports.TURN_BACKGROUNDS) for (const halo of [false, true]) {
      const where = `${font} ${background} halo ${halo}`;
      const plain = screenOf(fineExports.renderFineScreen(page, font, status, 15, background, halo));
      const marked = screenOf(fineExports.renderFineScreen(page, font, status, 15, background, halo, marks));
      const inside = new Uint8Array(576 * 288);
      for (const box of boxes) {
        let lit = 0, cut = 0;
        for (let y = box.y; y < box.y + box.height; y++) for (let x = box.x; x < box.x + box.width; x++) {
          const v = marked[y * 576 + x];
          inside[y * 576 + x] = 1;
          assert.ok(v === 0 || v === level, `${where}: a box pixel is ${v}`);
          if (v) lit++; else cut++;
        }
        assert.ok(lit > cut, `${where}: '${box.text}' is a lit box (${lit} lit, ${cut} cut out)`);
        assert.ok(cut > 0, `${where}: '${box.text}' has its letters cut out`);
        // Brighter than every band and the dimmed replies, never full white.
        assert.ok(level < fineExports.inkByte(15) && level > fineExports.inkByte(5), where);
      }
      let changed = 0;
      for (let i = 0; i < marked.length; i++) if (!inside[i] && marked[i] !== plain[i]) changed++;
      assert.equal(changed, 0, `${where}: nothing outside the boxes changes`);
    }
  }
  // A low brightness: the box is never brighter than the text.
  const dim = screenOf(fineExports.renderFineScreen(page, 'terminus', status, 4, 'dimreplies', false, marks));
  const [box] = fineExports.findMarkBoxes(page, 'terminus', marks);
  assert.ok(Math.max(...Array.from({ length: box.width }, (_, x) => dim[box.y * 576 + box.x + x])) <= fineExports.inkByte(4));
});

test('find marks in the reader: native text puts ▷ ◁ around each match with the pages cut with them; Esc removes them; Shift+F3 goes back', async () => {
  const h = await harness(2);
  h.api.thread = async () => ({ text: Array.from({ length: 40 }, (_, i) => `> Line ${i + 1}${i === 3 || i === 30 ? ' has the needle' : ''}`).join('\n') });
  await h.pick(2);
  const pages = () => (container(h, 'hint').content.match(/(\d+)\/(\d+)/) ?? []).slice(1).map(Number);
  await h.key('f', { ctrlKey: true });
  await type(h, 'needle');
  await h.key('Enter'); await h.flush();
  assert.match(container(h, 'body').content, /Line 4 has the ▷needle◁/);
  assert.match(container(h, 'voice').content, /Find: needle · page/);
  const first = pages();
  await h.key('Enter'); await h.flush();
  assert.match(container(h, 'body').content, /Line 31 has the ▷needle◁/);
  // Shift+F3 (and Shift+Enter while typing) step back to the previous page with it.
  await h.key('F3', { shiftKey: true }); await h.flush();
  assert.match(container(h, 'body').content, /Line 4 has the ▷needle◁/);
  assert.deepEqual(pages(), first);
  // Esc ends Find: the markers go, the page stays on the same text.
  await h.key('Escape'); await h.flush();
  assert.match(container(h, 'body').content, /Line 4 has the needle$/m);
  assert.doesNotMatch(container(h, 'body').content, /[▷◁]/);
  // F3 again: Find with the last query, the markers back.
  await h.key('F3'); await h.flush();
  assert.match(container(h, 'body').content, /▷needle◁/);
});

test('find marks in the reader in a pixel font: the boxes are drawn on the found page and go with Esc', async () => {
  const h = await moduleHarness({ storage: { 'reader-text': 'terminus' } });
  h.api.thread = async () => ({ text: Array.from({ length: 60 }, (_, i) => `> Line ${i + 1}${i === 2 ? ' has the needle' : ''}`).join('\n') });
  await h.pick(2);
  await h.key('Home', { ctrlKey: true }); await h.flush();
  const before = JSON.stringify(shownTiles(h));
  await h.key('f', { ctrlKey: true });
  await type(h, 'needle');
  await h.key('Enter'); await settle(h);
  const marked = JSON.stringify(shownTiles(h));
  assert.ok(marked !== before, 'the match is boxed');
  await h.key('Escape'); await settle(h);
  assert.ok(JSON.stringify(shownTiles(h)) === before, 'Esc: the page as it was');
});

test('? shows every key on one image page in two columns, in every pixel font; any back returns', async () => {
  const rows = i18nExports.dictionaryFor('en').keysAll.split('\n');
  assert.ok(rows.length > 30);
  // Every row fits two columns (a heading never ends a column): in the reader's font, or for fonts
  // too tall for that (UW ttyp0 8x15), the largest that fits, Misc Fixed 7x14. The page is a grid of
  // columns, so a proportional reader font shows it in a monospace font: the largest no taller than
  // it that fits, Misc Fixed 7x14 for all 15 (their lines are 16-24 px).
  for (const font of fineExports.FINE_FONTS) {
    const used = fineExports.keysPageFont(rows, font);
    assert.equal(used, font === 'ttyp15' || fineExports.isProportional(font) ? 'fixed14' : font, font);
    assert.ok(!fineExports.isProportional(used), font);
    const perColumn = Math.floor((288 - 4 - 4) / fineExports.fineLayout(used).line);
    const firstColumn = rows[perColumn - 1]?.startsWith('# ') ? perColumn - 1 : perColumn;
    assert.ok(rows.length - firstColumn <= perColumn, `${font}: ${rows.length} rows, ${perColumn} a column`);
    assert.ok(!rows[firstColumn + perColumn - 1]?.startsWith('# '), `${font}: a heading ends the second column`);
  }
  assert.equal(JSON.stringify(fineExports.renderKeysPage(rows, 'galmuri14', 15)), JSON.stringify(fineExports.renderKeysPage(rows, 'fixed14', 15)));
  const h = await harness(2);
  await h.key('?');
  assert.equal(JSON.stringify(shownTiles(h)), JSON.stringify(fineExports.renderKeysPage(rows, 'terminus', 15)));
  await h.key('Escape');
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'menu-cursor'));
});

test('hold opens a full-screen voice page; release reviews; only explicit send submits once', async () => {
  const h = await harness(2, true, 'hold');
  await h.pick(2);
  const readerBuilds = h.pages.length;
  h.press(); await h.flush();
  const voicePage = h.pages.at(-1);
  assert.equal(h.pages.length, readerBuilds + 1);
  assert.equal(voicePage.containerTotalNum, 4);
  assert.equal(voicePage.textObject.find(c => c.containerName === 'voice-hint').content, 'Listening… release to review');
  h.audio(); h.release(); await h.flush();
  assert.deepEqual(h.mic, [true, false]);
  assert.equal(h.transcriptions.length, 1);
  assert.equal(h.sends.length, 0);
  assert.match(voiceBody(h), /A voice test\./);
  assert.equal(h.upgrades.findLast(u => u.containerName === 'voice-hint').content, 'Tap to send / Double tap to cancel');
  await h.tap();
  assert.equal(h.sends.length, 1);
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'hint'), 'send returns to the chat');
  h.release(); await h.flush();
  assert.equal(h.sends.length, 1);
});

test('cancelling final transcription prevents late sending', async () => {
  const h = await harness(2, true, 'hold');
  await h.pick(2);
  h.press();
  await h.flush();
  h.audio();
  let finish;
  h.api.transcribe = () => new Promise(resolve => { finish = resolve; });
  h.release();
  await h.flush();
  await h.back();
  finish({ text: 'Must not send' });
  await h.flush();
  assert.equal(h.sends.length, 0);
});

test('release before the recording screen is ready never leaves the microphone running', async () => {
  const h = await harness(2, true, 'hold');
  await h.pick(2);
  h.press();
  h.release();
  await h.flush();
  assert.equal(h.mic.includes(true), false);
});

test('text pages preserve long Unicode output within row and byte limits', () => {
  const text = '語'.repeat(1000);
  const pages = textExports.textPages(text);
  assert.equal(pages.join('').replaceAll('\n', ''), text);
  assert.ok(pages.every(p => new TextEncoder().encode(p).length <= 999 && p.split('\n').length <= 8));
});

test('reader flips nine-row pages, shows position, clamps ends and freezes incoming text', async () => {
  const h = await harness();
  const output = Array.from({ length: 30 }, (_, i) => `Line ${i}`).join('\n');
  h.api.thread = async () => ({ text: output });
  await h.pick(2);
  assert.equal(h.pages.at(-1).textObject[1].content, 'Line 27\nLine 28\nLine 29');
  assert.match(h.pages.at(-1).textObject.find(c => c.containerName === 'hint').content.trim(), /Pg4\/4$/);
  const body = () => h.upgrades.findLast(u => u.containerName === 'body')?.content;
  await h.scroll('up');
  assert.equal(body(), Array.from({ length: 9 }, (_, i) => `Line ${i + 18}`).join('\n'));
  assert.match(statusHint(h), /Pg3\/4$/);
  await h.scroll('up'); await h.scroll('up');
  assert.match(statusHint(h), /Pg1\/4$/);
  const writes = h.upgrades.length;
  await h.scroll('up');
  h.api.thread = async () => ({ text: 'Updated output' });
  await [...h.timers.values()][0]();
  assert.equal(h.upgrades.length, writes);
  const count = h.pages.length;
  await h.tap();
  assert.equal(h.pages.length, count);
  assert.equal(h.upgrades.length, writes);
  await h.scroll('down');
  assert.equal(body(), Array.from({ length: 9 }, (_, i) => `Line ${i + 9}`).join('\n'));
});

test('Unicode sections preserve all text within native update limit', () => {
  const original = '語🙂abc'.repeat(1000);
  const sections = textExports.textSections(original);
  assert.equal(sections.join(''), original);
  assert.ok(sections.every(s => new TextEncoder().encode(s).length <= 900 && !/[\uD800-\uDBFF]$/.test(s)));
});





test('previews serialize requests; release waits for final text before review', async () => {
  const h = await harness(2, true, 'hold');
  await h.pick(2); h.press(); await h.flush(); h.audio();
  let finish, requests = 0;
  h.api.transcribe = () => { requests++; return new Promise(resolve => { finish = resolve; }); };
  const preview = [...h.timers.values()][0];
  preview(); preview();
  assert.equal(requests, 1);
  finish({ text: 'First words' }); await h.flush();
  assert.equal(h.upgrades.at(-1).content, 'First words');
  assert.equal(h.sends.length, 0);
  h.audio(); preview(); h.release(); await h.flush();
  assert.equal(h.sends.length, 0);
  finish({ text: 'First words and final words' }); await h.flush();
  assert.equal(requests, 2);
  assert.equal(h.sends.length, 0);
  assert.match(voiceBody(h), /First words and final words/);
  await h.tap();
  assert.deepEqual(h.sends, [{ handle: 'terminal-0', text: 'First words and final words' }]);
});

test('cancel during preview prevents late captions and input', async () => {
  const h = await harness(2, true, 'hold');
  await h.pick(2); h.press(); await h.flush(); h.audio();
  let finish;
  h.api.transcribe = () => new Promise(resolve => { finish = resolve; });
  [...h.timers.values()][0](); await h.back();
  finish({ text: 'Late caption' }); await h.flush();
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'hint'), 'cancel returns to the chat');
  assert.ok(h.upgrades.every(u => !u.content.includes('Late caption')));
  assert.equal(h.sends.length, 0);
});

test('saved history is reachable in both directions without dropped or renumbered nested items', async () => {
  const h = await harness();
  const text = '> Open items:\n' + Array.from({ length: 19 }, (_, i) => `  ${i + 1}. Item ${i + 1}`).join('\n') + '\n  - Group\n    1. Nested one\n    2. Nested two';
  h.api.history = async () => ({ text, source: 'claude-transcript' });
  await h.pick(2);
  const expected = [...readerPageText(text, nativeWidth, nativeWrapWidth, 9)];
  // A single response opens at its top (page 1); page down through the rest.
  const seen = [h.pages.at(-1).textObject[1].content];
  const pageCount = h.pages.length;
  for (let i = 1; i < expected.length; i++) {
    await h.scroll('down');
    seen.push(h.upgrades.findLast(u => u.containerName === 'body').content);
  }
  assert.deepEqual(seen, expected);
  assert.equal(seen.join('\n'), text);
  for (let i = 1; i <= 19; i++) assert.ok(seen.join('\n').includes(`  ${i}. Item ${i}`));
  for (let i = 1; i < expected.length; i++) await h.scroll('up');
  assert.equal(h.upgrades.findLast(u => u.containerName === 'body').content, expected[0]);
  const writes = h.upgrades.length;
  h.api.history = async () => ({ text: text + '\nNew output', source: 'claude-transcript' });
  await [...h.timers.values()][0]();
  assert.equal(h.upgrades.length, writes);
  assert.equal(h.pages.length, pageCount);
  assert.equal(h.sends.length, 0);
});

test('rapid reader swipes serialize writes and never rebuild the page or send input', async () => {
  const h = await harness();
  h.api.thread = async () => ({ text: Array.from({ length: 30 }, (_, i) => `Line ${i}`).join('\n') });
  await h.pick(2);
  let release;
  const original = h.bridge.textContainerUpgrade;
  h.bridge.textContainerUpgrade = value => {
    if (value.containerName !== 'body') return original(value);
    h.bridge.textContainerUpgrade = original;
    return new Promise(resolve => { release = () => { original(value); resolve(true); }; });
  };
  const rebuilds = h.pages.length;
  await h.scroll('up'); await h.scroll('up'); await h.scroll('up');
  release(); await h.flush();
  assert.equal(h.upgrades.findLast(u => u.containerName === 'body').content, Array.from({ length: 9 }, (_, i) => `Line ${i}`).join('\n'));
  assert.match(statusHint(h), /Pg1\/4$/);
  assert.equal(h.pages.length, rebuilds);
  assert.equal(h.sends.length, 0);
});

test('reader page wrapping retains every character with proportional widths and Unicode budgets', () => {
  const measure = t => [...t].reduce((n, c) => n + (c === 'W' ? 24 : 9), 0);
  const text = Array.from({ length: 19 }, (_, i) => `  ${i + 1}. WWW item ${i + 1} with wide words and punctuation; ` + '🙂'.repeat(100)).join('\n');
  const pages = [...readerPageText(text, measure)];
  // Wrapping adds hanging-indent spaces and drops wrap-point spaces only.
  assert.equal(pages.join('').replace(/\s/g, ''), text.replace(/\s/g, ''));
  assert.ok(pages.every(page => page.split('\n').length <= 6 && new TextEncoder().encode(page).length <= 900));
  assert.ok(pages.every(page => page.split('\n').every(row => measure(row) <= 550)));
  assert.ok(pages.some(page => page.includes('19.')));
});

test('hold starts directly from chat even with a saved tap preference, without menu checks', async () => {
  const h = await harness(2, true, 'tap');
  await h.pick(2);
  const before = h.pages.length;
  h.api.thread = async () => { throw new Error('No pre-record menu lookup should run'); };
  h.api.capabilities = async () => { throw new Error('No pre-record capability lookup should run'); };
  h.press(); await h.flush();
  assert.deepEqual(h.mic, [true]);
  assert.equal(h.pages.length, before + 1);
  assert.equal(h.pages.at(-1).listObject, undefined);
  assert.equal(h.pages.at(-1).textObject.find(c => c.containerName === 'voice-hint').content, 'Listening… release to review');
  await h.back();
  assert.equal(h.sends.length, 0);
});

test('double-click discards a finished voice draft without sending', async () => {
  const h = await harness(2, true, 'hold');
  await h.pick(2); h.press(); await h.flush(); h.audio(); h.release(); await h.flush();
  assert.equal(voiceBody(h), 'A voice test.');
  await h.back();
  assert.equal(h.sends.length, 0);
  assert.equal(h.pages.at(-1).textObject[1].content, 'Content terminal-0');
  h.press(); await h.flush();
  assert.equal(h.mic.at(-1), true);
  await h.back();
});


test('voice send and cancel both return to the newest chat page and resume live updates', async () => {
  for (const send of [true, false]) {
    const h = await harness(2, true, 'hold');
    const text = Array.from({ length: 30 }, (_, i) => `Line ${i}`).join('\n');
    h.api.history = async () => ({ text, source: 'codex-transcript' });
    await h.pick(2); await h.scroll('up'); await h.scroll('up');
    assert.match(statusHint(h), /Pg2\/4$/);
    h.press(); await h.flush(); h.audio(); h.release(); await h.flush();
    assert.equal(h.sends.length, 0);
    if (send) await h.tap(); else await h.back();
    await h.flush();
    const page = h.pages.at(-1);
    assert.equal(page.textObject.find(c => c.containerName === 'body').content, 'Line 27\nLine 28\nLine 29');
    assert.match(page.textObject.find(c => c.containerName === 'hint').content.trim(), /Pg4\/4$/);
    assert.equal(h.sends.length, send ? 1 : 0);
    assert.equal(h.timers.size, 1);
    h.api.history = async () => ({ text: `${text}\nLine 30`, source: 'codex-transcript' });
    await [...h.timers.values()][0]();
    assert.equal(h.upgrades.findLast(u => u.containerName === 'body').content, 'Line 27\nLine 28\nLine 29\nLine 30');
  }
});

test('a rejected voice page keeps the chat, never starts the microphone and resumes polling', async () => {
  const h = await harness(2, true, 'hold');
  await h.pick(2);
  const rebuild = h.bridge.rebuildPageContainer;
  h.bridge.rebuildPageContainer = async p => p.textObject.some(c => c.containerName === 'voice-body') ? false : rebuild(p);
  h.press(); await h.flush();
  assert.notEqual(h.mic.at(-1), true);
  assert.match(h.elements.get('diag').textContent, /rejected/);
  assert.equal(h.sends.length, 0);
  assert.equal(h.timers.size, 1);
});

test('bottom status changes while reading is paused without rewriting the conversation', async () => {
  const h = await harness();
  await h.pick(2);
  const pages = h.pages.length;
  await h.scroll('up');
  h.api.activity = async () => ({ state: 'working' });
  await [...h.timers.values()][0]();
  assert.equal(h.upgrades.at(-1).content, '    Processing.');
  assert.deepEqual(Object.keys(h.upgrades.at(-1)).sort(), ['containerID', 'containerName', 'content', 'textColor'].sort());
  h.api.activity = async () => ({ state: 'waiting' });
  await [...h.timers.values()][0]();
  assert.equal(h.upgrades.findLast(u => u.containerName === 'voice').content, '/Waiting');
  assert.ok(h.upgrades.every(u => ['voice', 'hint'].includes(u.containerName)));
  assert.equal(h.pages.length, pages);
});

test('initial reader status is fetched before rendering rather than waiting for phone timers', async () => {
  const h = await harness();
  h.api.activity = async () => ({ state: 'working' });
  await h.pick(2);
  assert.equal(h.pages.at(-1).textObject.find(c => c.containerName === 'voice').content, '    Processing.');
});

test('late activity cannot write to the voice page; cancel restores status and live polling', async () => {
  const h = await harness(2, true, 'hold');
  await h.pick(2);
  h.api.activity = async () => ({ state: 'working' });
  await [...h.timers.values()][0]();
  let finish;
  h.api.activity = () => new Promise(resolve => { finish = resolve; });
  const pending = [...h.timers.values()][0]();
  h.press(); await h.flush();
  const writes = h.upgrades.length;
  finish({ state: 'waiting' });
  await pending;
  assert.equal(h.upgrades.length, writes);
  await h.back(); await h.flush();
  assert.equal(h.pages.at(-1).textObject.find(c => c.containerName === 'voice').content, '    Processing.');
  h.api.activity = async () => ({ state: 'waiting' });
  await [...h.timers.values()][0]();
  assert.equal(h.upgrades.findLast(u => u.containerName === 'voice').content, '/Waiting');
});

test('saved history losing its association falls back to live output and keeps updating', async () => {
  const h = await harness();
  h.api.history = async () => ({ text: 'Saved conversation', source: 'codex-transcript' });
  await h.pick(2);
  h.api.history = async () => ({ text: 'Raw buffer', source: 'terminal-buffer' });
  h.api.thread = async () => ({ text: 'New live reply' });
  await [...h.timers.values()][0]();
  assert.equal(h.upgrades.findLast(u => u.containerName === 'body').content, 'New live reply');
  h.api.history = async () => { throw new Error('Must stay on the live source'); };
  h.api.thread = async () => ({ text: 'Next live reply' });
  await [...h.timers.values()][0]();
  assert.equal(h.upgrades.findLast(u => u.containerName === 'body').content, 'Next live reply');
});

test('a rejected live text update is retried instead of marking unseen text as displayed', async () => {
  const h = await harness();
  await h.pick(2);
  h.api.thread = async () => ({ text: 'Fresh reply' });
  const original = h.bridge.textContainerUpgrade;
  let attempts = 0;
  h.bridge.textContainerUpgrade = async value => {
    if (value.containerName === 'body' && ++attempts === 1) return false;
    return original(value);
  };
  await [...h.timers.values()][0]();
  assert.match(h.elements.get('diag').textContent, /Retrying/);
  assert.match(h.elements.get('diag').textContent, /text upgrade \(text, body\): the glasses rejected a page the validator accepts/);
  await [...h.timers.values()][0]();
  assert.equal(attempts, 2);
  assert.equal(h.validated.length, 1);
  assert.equal(h.upgrades.findLast(u => u.containerName === 'body').content, 'Fresh reply');
});

 test('session click does nothing without a detected numbered prompt', async () => {
  const h = await harness();
  await h.pick(2);
  const count = h.pages.length;
  h.api.thread = async () => { throw new Error('Click must not read or open a choice menu'); };
  await h.tap();
  assert.equal(h.pages.length, count);
  assert.equal(h.upgrades.length, 0);
  assert.equal(h.sends.length, 0);
  const frame = h.pages.at(-1).textObject.find(c => c.containerName === 'frame');
  const divider = h.pages.at(-1).textObject.find(c => c.containerName === 'divider');
  assert.equal(frame.borderColor, 15);
  assert.equal(divider.borderColor, 15);
  assert.equal(frame.borderWidth, 1);
  assert.equal(divider.borderWidth, 1);
  assert.equal(divider.height, 1);
  assert.equal(h.pages.at(-1).textObject.find(c => c.containerName === 'voice').content, '/Status unknown');
});

test('reader and voice pages use contiguous IDs; voice page has nine transcript rows and one instruction row', async () => {
  const h = await harness(2, true, 'hold');
  await h.pick(2);
  const reader = h.pages.at(-1);
  assert.equal(reader.containerTotalNum, 7);
  const list = values => JSON.stringify([...values]);
  assert.equal(list(reader.imageObject.map(c => c.containerName)), list(['status-icon']));
  assert.equal(list([...reader.textObject, ...reader.imageObject].map(c => c.containerID).sort((a, b) => a - b)), list([1, 2, 3, 4, 5, 6, 7]));
  assert.equal(list([...reader.textObject, ...reader.imageObject].map(c => c.zOrderIndex).sort((a, b) => a - b)), list([0, 1, 2, 3, 4, 5, 6]));
  h.press(); await h.flush(); h.audio(); h.release(); await h.flush();
  const voice = h.pages.at(-1);
  assert.equal(list(voice.textObject.map(c => c.containerID).sort((a, b) => a - b)), list([1, 2, 3, 4]));
  const body = voice.textObject.find(c => c.containerName === 'voice-body');
  const hint = voice.textObject.find(c => c.containerName === 'voice-hint');
  const divider = voice.textObject.find(c => c.containerName === 'voice-divider');
  assert.equal(body.height, 243);
  assert.equal(body.isEventCapture, 1);
  assert.ok(body.yPosition + body.height < divider.yPosition);
  assert.ok(divider.yPosition + divider.height <= hint.yPosition);
  assert.equal(hint.height, 28);
  assert.ok(hint.yPosition + hint.height <= 288);
  await h.back();
  assert.equal(h.images.filter(i => i.containerName.startsWith('voice-border')).length, 0);
});

test('compact session menu uses native text and one update per cursor move', async () => {
  const h = await harness();
  const pages = h.pages.length;
  assert.equal(h.pages.at(-1).imageObject, undefined);
  assert.equal(h.pages.at(-1).listObject, undefined);
  assert.equal(h.pages.at(-1).textObject.find(c => c.containerName === 'menu-input').isEventCapture, 1);
  assert.ok(h.pages.at(-1).textObject.filter(c => c.containerName !== 'menu-input').every(c => c.isEventCapture === 0));
  assert.ok(h.images.every(i => i.containerName.startsWith('menu-spin')));
  assert.equal(h.animations.size, 0);
  const columns = h.pages.at(-1).textObject;
  assert.equal(columns.find(c => c.containerName === 'menu-count').xPosition, 300);
  assert.equal(columns.find(c => c.containerName === 'head').height, 28);
  assert.equal(columns.find(c => c.containerName === 'body').yPosition, 28);
  assert.equal(columns.find(c => c.containerName === 'menu-right').xPosition, 328);
  assert.equal(columns.find(c => c.containerName === 'body').content.split('\n')[0], ' Filter by Agent');
  assert.equal(columns.find(c => c.containerName === 'body').xPosition, 28);
  const actionRows = columns.find(c => c.containerName === 'body').content.split('\n').slice(0, 4);
  assert.ok(actionRows.every(row => /^ {1}\S/.test(row)));
  assert.ok(!actionRows.join(' ').includes('Usage'));
  assert.match(columns.find(c => c.containerName === 'menu-right').content.split('\n')[0], /All agents/);
  assert.equal(columns.find(c => c.containerName === 'menu-right').content.split('\n')[2].trim(), '[Codex]');
  assert.equal(h.pages.at(-1).containerTotalNum, 6);
  const all = [...columns];
  assert.deepEqual(all.map(c => c.zOrderIndex).sort((a, b) => a - b), [0,1,2,3,4,5]);
  assert.deepEqual(all.map(c => c.containerID).sort((a, b) => a - b), [1,2,3,4,5,6]);
  await h.scroll('down');
  assert.equal(h.upgrades.length, 1);
  assert.equal(h.upgrades[0].containerName, 'menu-cursor');
  assert.equal(h.upgrades[0].content.split('\n')[1].trimStart(), '>*');
  await h.scroll('down');
  assert.equal(h.pages.length, pages);
  await h.scroll('down');
  await h.tap();
  assert.equal(h.pages.at(-1).textObject[1].content, 'Content terminal-0');
});

test('reader has no title row, nine chat rows, a divider and one status row', async () => {
  const h = await harness();
  await h.pick(2);
  const page = h.pages.at(-1);
  const body = page.textObject.find(c => c.containerName === 'body');
  const voice = page.textObject.find(c => c.containerName === 'voice');
  const hint = page.textObject.find(c => c.containerName === 'hint');
  const divider = page.textObject.find(c => c.containerName === 'divider');
  assert.equal(page.textObject.find(c => c.containerName === 'head').content, ' ');
  assert.equal(body.yPosition, 4);
  assert.equal(body.height, 243);
  assert.equal(body.xPosition, 8);
  assert.equal(body.width, 560);
  assert.equal(body.paddingLength, 0);
  assert.ok(body.yPosition + body.height < divider.yPosition);
  for (const row of [voice, hint]) {
    assert.equal(row.height, 28);
    assert.ok(divider.yPosition + divider.height <= row.yPosition);
    assert.ok(row.yPosition + row.height < 288);
  }
});

test('rapid native-text menu swipes coalesce instead of queuing every redraw', async () => {
  const h = await harness(4);
  let finish;
  const original = h.bridge.textContainerUpgrade;
  h.bridge.textContainerUpgrade = value => { h.bridge.textContainerUpgrade = original; return new Promise(resolve => { finish = () => { original(value); resolve(true); }; }); };
  await h.scroll('down'); await h.scroll('down'); await h.scroll('down'); await h.scroll('down'); await h.scroll('down');
  finish(); await h.flush();
  assert.equal(h.upgrades.length, 2);
  assert.equal(h.upgrades.at(-1).content.split('\n')[5].trimStart(), '>?');
  assert.ok(h.images.every(i => i.containerName.startsWith('menu-spin')));
});

test('startup uses a minimal native page and recovers an already-consumed startup', async () => {
  const h = await harness(2, false, 'tap', '', 1);
  assert.equal(h.pages.length, 3);
  assert.equal(h.pages[0].containerTotalNum, 2);
  assert.equal(h.pages[1].containerTotalNum, 2);
  assert.equal(h.pages[2].containerTotalNum, 6);
});

// Chat rows, WhatsApp Desktop style (Eugene, 2026-11-29). His examples were written for "today is
// Monday", which is Monday 30 Nov 2026. The labels use the phone's zone (Eugene, 2026-11-29: "use
// the user phone's time zone instead. this should be dynamic as this app is public"); the phone is
// in Hong Kong (UTC+8) in these tests unless a test moves it.
const PHONE_ZONE = 'Asia/Hong_Kong';
const hk = (day, hour, minute, second = 0) => Date.UTC(2026, 10, day, hour - 8, minute, second); // Hong Kong wall time
const chatRow = (fields = {}) => ({ id: 'c', title: 'Riverly (in person)', date: hk(30, 22, 17), unread: true, unreadCount: 3, network: 'WhatsApp', ...fields });
// The chat module on a phone whose zone is `zone` (a name, or a function read at every call).
const phoneChat = zone => chatModule({}, { Intl: phoneIntl(zone) });

test('Chat time labels follow WhatsApp Desktop by calendar day in the phone zone', () => {
  const { chatTime } = phoneChat(PHONE_ZONE);
  const now = hk(30, 23, 59, 30);
  const label = date => chatTime(date, now);
  assert.equal(label(hk(30, 0, 0)), '00:00');
  assert.equal(label(hk(30, 9, 5)), '09:05');
  assert.equal(label(hk(30, 23, 59)), '23:59');
  assert.equal(label(hk(29, 23, 59, 59)), 'Yesterday');
  assert.equal(label(hk(29, 0, 0)), 'Yesterday');
  assert.equal(label(hk(28, 23, 59)), 'Saturday'); // 2 days
  assert.equal(label(hk(24, 12, 0)), 'Tuesday');
  assert.equal(label(hk(23, 0, 0)), 'Monday'); // 7 days: the weekday, as his "last Monday"
  assert.equal(label(hk(22, 23, 59, 59)), '22/11/2026'); // 8 days: the date
  assert.equal(label(Date.UTC(2025, 0, 5, 4, 0)), '05/01/2025');
  // After now (a sender's clock ahead of the phone's): today, even past midnight.
  assert.equal(label(now + 10 * 60_000), '00:09');
  assert.equal(label(now + 3 * 86_400_000), '23:59');
  assert.equal(chatTime(0, now), '');
  assert.equal(chatTime(Number.NaN, now), '');
});

test("Chat rows match Eugene's four examples: [22:17|WhatsApp], Yesterday, Friday, Monday, 22/11/2026", () => {
  const { chatColumns } = phoneChat(PHONE_ZONE);
  const now = hk(30, 22, 30); // Monday 30/11/2026
  const row = date => chatColumns(chatRow({ date }), { now });
  const today = row(hk(30, 22, 17));
  assert.equal(listExports.menuNativeText([today]), ' Riverly (in person){3}');
  assert.equal(today.right, '[22:17|WhatsApp]');
  assert.equal(row(hk(29, 20, 0)).right, '[Yesterday|WhatsApp]'); // Sunday
  assert.equal(row(hk(27, 9, 0)).right, '[Friday|WhatsApp]');
  assert.equal(row(hk(23, 9, 0)).right, '[Monday|WhatsApp]'); // last Monday
  assert.equal(row(hk(22, 9, 0)).right, '[22/11/2026|WhatsApp]'); // last Sunday
  assert.equal(chatColumns(chatRow({ network: undefined }), { now }).right, '[22:17]');
  assert.equal(chatColumns(chatRow({ date: 0 }), { now }).right, '[WhatsApp]');
});

test("Chat labels follow the phone's zone when it changes while the app runs", () => {
  // Monday 10:00 in Hong Kong is Sunday 19:00 in Whitehorse (UTC-7). The message: Sunday 20:00 in
  // Hong Kong = Sunday 05:00 in Whitehorse.
  let zone = 'Asia/Hong_Kong';
  const { chatTime, chatColumns, phoneTimeZone } = phoneChat(() => zone);
  const now = hk(30, 10, 0), date = hk(29, 20, 0);
  assert.equal(chatTime(date, now), 'Yesterday');
  zone = 'America/Whitehorse'; // the phone travels
  assert.equal(chatTime(date, now), '05:00');
  assert.equal(phoneTimeZone(), 'America/Whitehorse');
  assert.equal(chatColumns(chatRow({ date }), { now }).right, '[05:00|WhatsApp]');
  zone = 'Asia/Hong_Kong';
  assert.equal(chatColumns(chatRow({ date }), { now }).right, '[Yesterday|WhatsApp]');
  zone = 'America/Whitehorse';
  assert.equal(chatColumns(chatRow({ date }), { now }).right, '[05:00|WhatsApp]');
  zone = 'Asia/Hong_Kong'; // and back: the cached Hong Kong clock is used again
  assert.equal(chatTime(date, now), 'Yesterday');
  // A test can pass the zone; an unknown name falls back to the engine's own (the phone's) zone.
  assert.equal(chatTime(date, now, 'America/Whitehorse'), '05:00');
  assert.equal(chatColumns(chatRow({ date }), { now, zone: 'America/Whitehorse' }).right, '[05:00|WhatsApp]');
  assert.equal(chatTime(date, now, 'Not/AZone'), 'Yesterday');
});

test('Chat unread count {N} sits after the title and survives a shortened title', () => {
  const { chatColumns } = chatModule({});
  const now = hk(30, 22, 30);
  const columns = fields => chatColumns(chatRow(fields), { now, zone: PHONE_ZONE });
  assert.equal(columns({}).titleSuffix, '{3}');
  assert.equal(columns({}).marker, '/');
  // Marked unread with no count, and read chats: no braces; the '/' and '-' marks stay.
  const marked = columns({ unreadCount: 0 });
  assert.equal(marked.titleSuffix, '');
  assert.equal(marked.marker, '/');
  assert.equal(columns({ unread: false, unreadCount: 0 }).titleSuffix, '');
  assert.equal(columns({ unread: false, unreadCount: 0 }).marker, '-');
  assert.equal(columns({ unread: false, unreadCount: 3 }).titleSuffix, '');
  for (const bad of ['3', -1, 2.5, Number.NaN, true, null]) assert.equal(columns({ unreadCount: bad }).titleSuffix, '');
  assert.equal(listExports.menuNativeText([columns({ unread: false, unreadCount: 0 })]), ' Riverly (in person)');

  // A long title is shortened; '{3}' and the right column stay whole, on one row.
  const long = columns({ title: 'Renovation committee for the east wing and the garden (in person)', date: hk(22, 9, 0) });
  assert.equal(long.right, '[22/11/2026|WhatsApp]');
  const shown = listExports.menuNativeText([long]);
  assert.match(shown, /^ Renovation committee.*…\{3\}$/);
  assert.ok(listExports.glassWidth(shown) <= listExports.MENU_LEFT.width - 4 - listExports.glassWidth(long.right) - 8);
  assert.ok(listExports.glassWidth(long.right) <= listExports.MENU_RIGHT.width - 6);
  // The compact menu (48 bytes a row, cut at the end) shortens the title too.
  const compact = listExports.compactRow(long);
  assert.match(compact, /^\/ Renovation .*…\{3\} \[22\/11\/2026\|WhatsApp\]$/);
  assert.ok(new TextEncoder().encode(compact).length <= listExports.COMPACT_ROW_BYTES);
  assert.equal(listExports.compactRow(columns({})), '/ Riverly (in person){3} [22:17|WhatsApp]');

  // Emoji titles lose whole characters, never half of one.
  const lone = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
  for (let width = 120; width < 200; width++) {
    const title = listExports.menuTitle('🎉'.repeat(30), width, false, '{3}');
    assert.ok(!lone.test(title), `half an emoji at ${width} px`);
    assert.ok(title.endsWith('…{3}'));
  }
});

test('Chat right labels fit their 248 px column for every label and the network names in use', () => {
  // The list draws in native text only (menu-left and menu-right containers, or the compact
  // menu); the reader's pixel fonts are not used for lists.
  const { chatColumns } = chatModule({});
  const now = hk(30, 22, 30);
  const room = listExports.MENU_RIGHT.width - 6;
  // The networks from Beeper accounts we know of: the fixtures' and the bridge's fallback
  // 'Beeper', plus Beeper's other networks, which are longer.
  const fits = ['WhatsApp', 'Signal', 'Telegram', 'Instagram', 'Messenger', 'Facebook', 'Discord', 'Slack', 'LinkedIn',
    'iMessage', 'Beeper', 'Matrix', 'Twitter', 'X', 'Bluesky', 'Google Chat', 'Google Voice'];
  const long = ['Google Messages', 'Facebook Messenger', 'Beeper (Matrix)'];
  // A year of days, every hour of today: every weekday, both 1-digit and 2-digit dates and months.
  const dates = [...Array.from({ length: 400 }, (_, d) => now - d * 86_400_000), ...Array.from({ length: 24 }, (_, h) => hk(30, h, 59))];
  for (const network of [...fits, ...long]) {
    const rights = dates.map(date => chatColumns(chatRow({ date, network }), { now, zone: PHONE_ZONE }).right);
    for (const right of rights) assert.ok(listExports.glassWidth(right) <= room, `${right} is ${listExports.glassWidth(right)} px`);
    // A name that fits is never shortened; each longer one is, next to a date at least.
    if (fits.includes(network)) assert.ok(rights.every(right => right.endsWith(`|${network}]`)), network);
    else assert.ok(rights.some(right => right.endsWith('…]')), network);
  }
  assert.equal(chatColumns(chatRow({ date: hk(25, 9, 0), network: 'Google Messages' }), { now, zone: PHONE_ZONE }).right, '[Wednesday|Google Mess…]');
});

test("Chat list rows on the glasses use the phone's zone, not the list answer's timeZone, and {N}", async () => {
  const at = Date.now();
  const fixture = (rows, extra) => ({ networks: async () => ['Signal', 'WhatsApp'],
    list: async () => ({ items: rows, hasMore: false, unread: rows.filter(row => row.unread).length, ...extra }),
    messages: async () => ({ messages: [] }), read: async () => ({ ok: true }) });
  const clock = timeZone => new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at);
  // The phone is in London; the bridge (1.0.113 until its next restart) sends its PC's zone, here
  // Kiritimati (UTC+14), which the app must ignore.
  let zone = 'Europe/London';
  const options = { capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat' }, chatSandbox: { Intl: phoneIntl(() => zone) } };
  const current = await moduleHarness({ ...options, chat: fixture([
    { id: 'a', title: 'Riverly (in person)', date: at, unread: true, unreadCount: 3, network: 'WhatsApp' },
    { id: 'b', title: 'Marked unread', date: at, unread: true, unreadCount: 0, network: 'Signal' },
  ], { timeZone: 'Pacific/Kiritimati' }) });
  assert.deepEqual(container(current, 'body').content.split('\n').slice(1, 3), [' Riverly (in person){3}', ' Marked unread']);
  const right = h => container(h, 'menu-right').content.split('\n').map(row => row.trim());
  assert.deepEqual(right(current).slice(1, 3), [`[${clock('Europe/London')}|WhatsApp]`, `[${clock('Europe/London')}|Signal]`]);
  // The phone moves to Tokyo (UTC+9) while the app runs: the next list redraw uses Tokyo.
  zone = 'Asia/Tokyo';
  await current.menu(1001);
  assert.deepEqual(right(current).slice(1, 3), [`[${clock('Asia/Tokyo')}|WhatsApp]`, `[${clock('Asia/Tokyo')}|Signal]`]);
  // An answer without timeZone or unreadCount (bridges before 1.0.113, and after the next restart):
  // the same labels, no braces.
  zone = 'Europe/London';
  const older = await moduleHarness({ ...options, chat: fixture([
    { id: 'a', title: 'Sample group', date: at, unread: true, network: 'Signal' },
  ]) });
  assert.equal(container(older, 'body').content.split('\n')[1], ' Sample group');
  assert.equal(right(older)[1], `[${clock('Europe/London')}|Signal]`);
});

test('hardware rejecting aligned layout gets an operable compact fallback, kept only after three rejections in a row', async () => {
  const h = await harness(2, false, 'tap', '', 0, true);
  const aligned = () => h.pages.filter(p => p.containerTotalNum === 6).length;
  assert.equal(h.pages[0].containerTotalNum, 2);
  // The aligned menu is tried twice, then this screen shows the compact one.
  assert.equal(h.pages[1].containerTotalNum, 6);
  assert.equal(h.pages[2].containerTotalNum, 6);
  assert.equal(h.pages.at(-1).containerTotalNum, 3);
  assert.equal(h.pages.at(-1).imageObject, undefined);
  assert.match(h.elements.get('diag').textContent, /compact menu for this screen only/);
  await h.scroll('down');
  assert.equal(h.upgrades.at(-1).containerName, 'body');
  await h.scroll('down');
  await h.scroll('down');
  await h.tap();
  assert.equal(h.pages.at(-1).textObject[1].content, 'Content terminal-0');
  // Back: the next list tries aligned again (one rejection no longer latches the compact menu).
  await h.back();
  assert.equal(h.pages.at(-1).containerTotalNum, 3);
  assert.equal(aligned(), 4);
  // A third rejected list in a row keeps the compact menu from then on.
  await h.menu(1001);
  assert.equal(aligned(), 6);
  assert.match(h.elements.get('diag').textContent, /compact compatibility menu active/);
  await h.menu(1001);
  assert.equal(aligned(), 6, 'no more aligned attempts');
  assert.equal(h.pages.at(-1).containerTotalNum, 3);
});

test('voice review shows a multi-line transcript on the full-screen page', async () => {
  const h = await harness(2, true, 'hold');
  await h.pick(2);
  h.api.transcribe = async () => ({ text: 'First line.\nSecond line.\nThird line.' });
  h.press(); await h.flush(); h.audio(); h.release(); await h.flush();
  assert.equal(voiceBody(h), 'First line.\nSecond line.\nThird line.');
  await h.tap();
  assert.equal(h.sends.length, 1);
});

test('menu activity polling starts a spinner after a session becomes busy', async () => {
  const h = await harness();
  h.api.threads = async () => [{ handle: 'terminal-0', title: 'Session 0', agent: 'codex', state: 'busy' }];
  await [...h.timers.values()].at(-1)(); await h.flush();
  const before = h.upgrades.filter(i => i.containerName === 'menu-cursor').at(-1).content;
  await [...h.timers.values()][0](); await h.flush();
  const after = h.upgrades.filter(i => i.containerName === 'menu-cursor').at(-1).content;
  assert.notEqual(before, after);
  assert.equal(h.images.length, 0);
  const bodyWrites = h.upgrades.filter(u => u.containerName === 'body');
  assert.equal(bodyWrites.length, 0);
  assert.match(after.split('\n')[3], /^[ >][ ·]{3}$/);
});

test('locking the phone keeps the open chat polling', async () => {
  const h = await harness();
  await h.pick(2);
  const running = h.timers.size;
  assert.ok(running >= 1);
  h.pagehide();
  assert.equal(h.timers.size, running);
});

test('a cold reopen and reconnect from the module list leave a saved chat closed', async () => {
  const h = await moduleHarness({ paired: true, storage: {
    code: 'eho1.fixture.code', 'hud-start': 'off', module: 'coding', 'open-thread': 'terminal-1',
  } });
  assert.equal(lastConnection(h), 'connected');
  assert.match(container(h, 'head').content, /^\[Coding/);
  assert.match(container(h, 'body').content, /Session 1/);
  const toggle = h.elements.get('no-pc-test');
  toggle.checked = true;
  toggle.listeners.change({ target: toggle });
  await h.flush();
  toggle.checked = false;
  toggle.listeners.change({ target: toggle });
  await h.flush();
  assert.equal(lastConnection(h), 'connected');
  assert.match(container(h, 'head').content, /^\[Coding/);
});

test('system exit stops menu activity polling and marker animation', async () => {
  const h = await harness();
  assert.ok(h.timers.size >= 2);
  await h.system(7);
  assert.equal(h.timers.size, 0);
  assert.equal(h.animations.size, 0);
});

test('session menu never requests marker images', async () => {
  const h = await harness(2, false, 'tap', '', 0, 'images');
  assert.equal(h.pages.at(-1).containerTotalNum, 6);
  assert.equal(h.pages.at(-1).imageObject, undefined);
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'menu-right'));
  assert.match(h.elements.get('menu-layout').textContent, /animated dots/);
  await h.scroll('down');
  assert.equal(h.upgrades.at(-1).containerName, 'menu-cursor');
});


test('action, idle and working titles share one fixed leading space', () => {
  const rows = [
    { title: 'Filter by Agent', marker: '*' },
    { title: 'Usage', marker: '◊' },
    { title: 'Idle', marker: '/', handle: 'idle', busy: false },
    { title: 'Working', marker: '', handle: 'busy', busy: true },
  ];
  assert.equal(listExports.menuNativeText(rows), ' Filter by Agent\n Usage\n Idle\n Working');
  for (let frame = 0; frame < 3; frame++) {
    const markers = listExports.menuCursorText(rows, 4, frame).split('\n');
    assert.equal(markers.length, rows.length + 1);
    assert.equal(markers[4].length, 4);
    assert.equal(markers[4][0], '>');
  }
});


test('contextual actions refresh roster, open workspace picker and display usage', async () => {
  const h = await harness();
  h.api.threads = async () => [{ handle: 'terminal-0', title: 'Renamed session', agent: 'codex', state: 'idle' }];
  await h.menu(1001);
  assert.match(menuItems(h)[2], /Renamed session/);
  h.api.workspaces = async () => [{ id: 'fixture', name: 'Fixture workspace' }];
  await h.menu(1002);
  assert.equal(h.pages.at(-1).textObject[0].content, 'New 1/4 Workspace');
  assert.equal(menuItems(h)[0], 'Fixture workspace');
  assert.equal(h.pages.at(-1).menuObject, undefined);
  await h.back();
  h.api.usage = async () => ({ codex: { provider: 'codex', status: 'ok', weekly: { usedPercent: 25, resetDescription: 'tomorrow' } } });
  await h.menu(1003);
  assert.ok(sameTiles(h, usageTiles([{ name: 'Codex', bars: [{ label: 'week', percent: 25, reset: 'tomorrow' }] }])));
  await h.back(); await h.pick(2);
  // The reader's own menu only switches text size; session-list actions do nothing there.
  assert.equal(JSON.stringify(h.pages.at(-1).menuObject.menuItems.map(i => [i.itemID, i.itemName])),
    JSON.stringify([[1101, 'Font: Native ~10x27'], [1109, 'Background: Dim replies'], [1107, 'Extra dimming: Off'], [1099, 'Keys and voice commands']]));
  const pages = h.pages.length;
  await h.menu(1002);
  assert.equal(h.pages.length, pages);
  assert.equal(h.sends.length, 0);
});


test('Glasses Usage renders Claude Fable and Cursor model groups with the legacy windows', async () => {
  const h = await harness();
  h.api.usage = async () => ({
    claude: { provider: 'claude', status: 'ok', session: { usedPercent: 3, resetDescription: '9:50 AM' },
      weekly: { usedPercent: 2, resetDescription: '1:00 PM' }, fable: { usedPercent: 16, computerResetDescription: 'Mon 9:45 AM' } },
    cursor: { provider: 'cursor', status: 'ok', monthly: { usedPercent: 2.020596, resetDescription: 'Nov 5' }, groups: {
      cursorModels: { monthly: { usedPercent: 41.04, computerResetDescription: 'Fri 11:35 AM' } },
      otherModels: { monthly: { usedPercent: 0 } },
    } },
  });
  await h.menu(1003);
  assert.ok(sameTiles(h, usageTiles([
    { name: 'Claude', bars: [{ label: '5h', percent: 3, reset: '9:50 AM' }, { label: 'week', percent: 2, reset: '1:00 PM' },
      { label: 'Fable', percent: 16, reset: 'Mon 9:45 AM' }] },
    { name: 'Cursor', bars: [{ label: 'Cursor models', percent: 41.04, reset: 'Fri 11:35 AM' },
      { label: 'Other models', percent: 0, reset: '' }, { label: 'Monthly', percent: 2.020596, reset: 'Nov 5' }] },
  ])));
  // Percent shows one decimal place at most.
  assert.equal(fineExports.usagePercent(2.020596), '2%');
  assert.equal(fineExports.usagePercent(18.25), '18.3%');
  assert.equal(fineExports.usagePercent(140), '100%');
});

test('Glasses Usage shows both Antigravity pools and the existing unavailable note', async () => {
  const h = await harness();
  const limit = (usedPercent, resetDescription) => ({ usedPercent, resetDescription });
  const gemini = { session: limit(18, 'Fri 10:10 AM'), weekly: limit(42, 'Mon 9:45 AM') };
  h.api.usage = async () => ({
    cursor: { provider: 'cursor', status: 'unavailable' },
    antigravity: { provider: 'antigravity', status: 'ok', ...gemini, groups: {
      gemini, claudeGpt: { session: limit(9, 'Fri 11:35 AM'), weekly: limit(27, '') },
    } },
  });
  await h.menu(1003);
  assert.ok(sameTiles(h, usageTiles([
    { name: 'Antigravity · Gemini', bars: [{ label: '5h', percent: 18, reset: 'Fri 10:10 AM' }, { label: 'week', percent: 42, reset: 'Mon 9:45 AM' }] },
    { name: '  Claude + GPT', bars: [{ label: '5h', percent: 9, reset: 'Fri 11:35 AM' }, { label: 'week', percent: 27, reset: '' }] },
  ], 'Computer time', 'Unavailable: Cursor')));
});


test('Claude verified saved chat opens and polls even when the live tool screen is empty', async () => {
  const h = await harness();
  h.api.thread = async () => ({ text: '' });
  h.api.history = async () => ({ text: '/ Question\n> Earlier answer', source: 'claude-transcript' });
  await h.pick(2);
  assert.ok(h.pages.at(-1).textObject.some(c => c.content.includes('Earlier answer')));
  h.api.history = async () => ({ text: '/ Question\n> Earlier answer\n> Latest answer', source: 'claude-transcript' });
  for (const fn of h.timers.values()) await fn();
  assert.ok(h.upgrades.some(u => u.content.includes('Latest answer')));
});

const prompt = { id: 'question-a', question: 'Which test approach?', options: [
  { value: '1', label: 'First approach', description: 'Detailed first approach.' },
  { value: '2', label: 'Second approach' }, { value: '3', label: 'Type something.' },
] };

test('Claude progress keeps the public reply visible and freezes body updates on swipe', async () => {
  const h = await harness();
  h.threads[0].agent = 'claude';
  h.api.activity = async () => ({ state: 'working' });
  h.api.thread = async () => ({ text: '', progress: 'Reading files' });
  h.api.history = async () => ({ source: 'claude-transcript', text: '> Earlier reply' });
  await h.pick(2);
  assert.ok(h.pages.at(-1).textObject.some(c => c.content.includes('> Earlier reply\n~ Reading files')));
  h.api.thread = async () => ({ text: '', progress: 'Running a command' });
  await [...h.timers.values()][0]();
  assert.ok(h.upgrades.some(u => u.containerName === 'body' && u.content.includes('Earlier reply\n~ Running a command')));
  await h.scroll('up');
  const writes = h.upgrades.filter(u => u.containerName === 'body').length;
  h.api.thread = async () => ({ text: '', progress: 'Editing a file' });
  await [...h.timers.values()][0]();
  assert.equal(h.upgrades.filter(u => u.containerName === 'body').length, writes);
});

test('a newly detected prompt enables Click choices and confirmation sends only the selected number', async () => {
  const h = await harness();
  await h.pick(2);
  h.api.thread = async () => ({ text: 'Public reply', menu: prompt });
  await [...h.timers.values()][0]();
  await h.tap();
  assert.deepEqual([...h.pages.at(-1).listObject[0].itemContainer.itemName], ['1. First approach', '2. Second approach', '3. Type something.']);
  await h.pick(0);
  assert.ok(h.pages.at(-1).textObject.some(c => c.content.includes('Detailed first approach.')));
  assert.equal(h.choices.length, 0);
  h.api.thread = async () => ({ text: 'Reply after choice', menu: null });
  await h.tap();
  await h.flush();
  assert.deepEqual(h.choices, [{ handle: 'terminal-0', menuId: 'question-a', value: '1' }]);
  assert.equal(h.sends.length, 0);
  const count = h.pages.length;
  await h.tap();
  assert.equal(h.pages.length, count);
});

test('spoken choice is reviewed, then validated against the captured prompt without a free-text send', async () => {
  const h = await harness(2, true, 'hold');
  h.api.thread = async () => ({ text: '', menu: prompt });
  h.api.transcribe = async () => ({ text: 'Option two.' });
  await h.pick(2);
  h.press(); await h.flush(); h.audio(); h.release();
  await h.flush(); await h.flush();
  assert.ok(h.upgrades.some(u => u.containerName === 'voice-body' && u.content === '2. Second approach'));
  assert.equal(h.choices.length, 0);
  await h.tap(); await h.flush();
  assert.deepEqual(h.choices, [{ handle: 'terminal-0', menuId: 'question-a', value: '2' }]);
  assert.equal(h.sends.length, 0);
});

test('stale spoken choices fail without sending a sentence or automatically retrying', async () => {
  const h = await harness(2, true, 'hold');
  h.api.thread = async () => ({ text: '', menu: prompt });
  h.api.transcribe = async () => ({ text: 'One' });
  let attempts = 0;
  h.api.choice = async () => { attempts++; throw new Error('Question changed. Reopen the thread before choosing.'); };
  await h.pick(2);
  h.press(); await h.flush(); h.audio(); h.release();
  await h.flush(); await h.flush();
  await h.tap(); await h.flush();
  assert.equal(attempts, 1);
  assert.ok(h.upgrades.some(u => u.content.includes('Question changed')));
  assert.equal(h.sends.length, 0);
});

// Claude Code's question dialog (AskUserQuestion, kind 'ask'; worker coding-ask-dialog 2026-12-11). Synthetic menu
// as the bridge answers it (bridge/choices.mjs parseAskDialog); no live session.
const askPrompt = { id: 'ask-a', kind: 'ask', header: 'Data', question: 'Which data should the example page use?', highlighted: '2',
  multiSelect: false, options: [
    { value: '1', label: 'Index data', description: 'Daily index feed.' }, { value: '2', label: 'ETF standings' },
    { value: '3', label: 'Type something.', freeText: true }, { value: '4', label: 'Chat about this' },
  ] };

test('question dialog: rows mark the PC cursor and the free-text row, the list opens on the cursor, a click sends the value', async () => {
  const h = await harness();
  await h.pick(2);
  h.api.thread = async () => ({ text: 'Public reply', menu: askPrompt });
  await [...h.timers.values()][0]();
  assert.ok(h.upgrades.some(u => u.content.includes('>2. ETF standings')) || h.pages.at(-1).textObject.some(c => c.content.includes('>2. ETF standings')));
  await h.tap();
  assert.deepEqual([...h.pages.at(-1).listObject[0].itemContainer.itemName],
    [' 1. Index data', '>2. ETF standings', ' 3. Type something…', ' 4. Chat about this']);
  await h.pick(0);
  assert.ok(h.pages.at(-1).textObject.some(c => c.content.includes('Daily index feed.')));
  h.api.thread = async () => ({ text: 'Reply after choice', menu: null });
  await h.tap();
  await h.flush();
  assert.deepEqual(h.choices, [{ handle: 'terminal-0', menuId: 'ask-a', value: '1' }]);
  assert.equal(h.sends.length, 0);
});

test('question dialog: Type something opens the answer page; the reviewed dictation goes as the row\'s text, never a say', async () => {
  const h = await harness(2, true, 'hold');
  h.api.thread = async () => ({ text: '', menu: askPrompt });
  h.api.transcribe = async () => ({ text: 'Use the index data, please' });
  await h.pick(2);
  await h.tap();
  await h.pick(2);
  assert.ok(h.pages.at(-1).textObject.some(c => c.content.includes('Which data should the example page use?')));
  assert.equal(h.choices.length, 0);
  h.press(); await h.flush(); h.audio(); h.release();
  await h.flush(); await h.flush();
  assert.ok(h.upgrades.some(u => u.containerName === 'voice-body' && u.content === 'Use the index data, please'));
  assert.equal(h.choices.length, 0, 'nothing is sent before the review is confirmed');
  await h.tap(); await h.flush();
  assert.deepEqual(h.choices, [{ handle: 'terminal-0', menuId: 'ask-a', value: '3', text: 'Use the index data, please' }]);
  assert.equal(h.sends.length, 0);
});

test('spoken option matching never infers a choice from a sentence containing a number', () => {
  assert.equal(textExports.choiceNumber('Option four.'), '4');
  assert.equal(textExports.choiceNumber('2'), '2');
  assert.equal(textExports.choiceNumber('I have one more question'), null);
  assert.equal(textExports.choiceNumber('not one'), null);
});


const workspaceThreads = [
  { handle: 'p', title: 'Archive session', agent: 'claude', state: 'idle', workspaceId: 'port', workspaceName: 'porttracker', workspaceLabel: 'porttracker' },
  { handle: 'g', title: 'Glasses session', agent: 'codex', state: 'busy', workspaceId: 'glass', workspaceName: 'orca-glass', workspaceLabel: 'orca-glass' },
  { handle: 's', title: 'Settings session', agent: 'claude', state: 'idle', workspaceId: 'pc', workspaceName: 'pc-settings', workspaceLabel: 'pc-settings' },
];

test('workspace multi-select stays open, persists, combines with agent filter and shows workspace/agent labels', async () => {
  const h = await harness();
  const saved = [];
  h.api.threads = async () => workspaceThreads;
  h.bridge.setLocalStorage = async (key, value) => { saved.push([key.replace(/^demo:/, ''), value]); };
  await h.menu(1001);
  assert.match(menuItems(h)[0], /Filter by Agent/);
  assert.match(menuItems(h)[1], /Filter by Workspace/);
  const right = h.pages.at(-1).textObject.find(c => c.containerName === 'menu-right').content;
  assert.match(right, /\[porttracker\/Claude\]/);
  assert.match(right, /\[orca-glass\/Codex\]/);
  await h.pick(1);
  assert.deepEqual([...menuItems(h)], ['Sessions: [All] Orca Panes Unattached', 'Done', '[x] All workspaces', '[ ] orca-glass', '[ ] pc-settings', '[ ] porttracker']);
  await h.pick(3);
  assert.equal(menuItems(h)[3], '[x] orca-glass');
  assert.match(h.pages.at(-1).textObject.find(c => c.containerName === 'body').content.split('\n')[3], /^>/);
  await h.pick(5);
  assert.equal(menuItems(h)[5], '[x] porttracker');
  assert.deepEqual(JSON.parse(saved.at(-1)[1]), ['glass', 'port']);
  await h.pick(1);
  assert.equal(menuItems(h).length, 4);
  assert.ok(menuItems(h).some(s => s.includes('Archive session')));
  assert.ok(!menuItems(h).some(s => s.includes('Settings session')));
  await h.pick(0); await h.pick(menuItems(h).indexOf('Codex'));
  assert.equal(menuItems(h).length, 3);
  assert.ok(menuItems(h)[2].includes('Glasses session'));
  await h.pick(1); await h.pick(3); await h.pick(1);
  assert.equal(menuItems(h).length, 2);
  await h.pick(1); await h.pick(2); await h.pick(1);
  assert.equal(menuItems(h).length, 3);
  assert.deepEqual(saved.at(-1), ['view-workspaces', 'all']);
  assert.equal(h.sends.length + h.choices.length, 0);
});

test('known workspace IDs survive missing sessions; empty and malformed preferences are distinct', async () => {
  const h = await harness(2, false, 'tap', '', 0, false, '["port"]', '', '', { workspaces: [{ id: 'port', name: 'Archive' }] });
  assert.equal(menuItems(h).length, 2);
  h.api.threads = async () => workspaceThreads;
  await h.menu(1001);
  assert.equal(menuItems(h).length, 3);
  assert.match(menuItems(h)[2], /Archive session/);
  const empty = await harness(2, false, 'tap', 'codex', 0, false, '[]');
  assert.equal(menuItems(empty).length, 2);
  assert.match(empty.pages.at(-1).textObject.find(c => c.containerName === 'menu-right').content, /\[None\]/);
  const corrupt = await harness(2, false, 'tap', '', 0, false, '{bad');
  assert.equal(menuItems(corrupt).length, 4);
});

test('workspace picker pages reach every entry and prune a retired workspace', async () => {
  const h = await harness(0, false, 'tap', '', 0, false, '["missing"]');
  h.api.workspaces = async () => Array.from({ length: 15 }, (_, i) => ({ id: `w${i}`, name: `Workspace ${String(i).padStart(2, '0')}` }));
  await h.pick(1);
  const seen = new Set();
  let unavailable = false;
  for (let page = 0; page < 5; page++) {
    const items = menuItems(h);
    unavailable ||= items.some(s => s.includes('unavailable'));
    items.filter(s => s.includes('Workspace ')).forEach(s => seen.add(s));
    assert.ok(items.length <= 10);
    assert.ok(!items.some(s => /^(Next|Previous) page$/.test(s)));
    if (seen.size === 15) break;
    for (let row = 0; row < items.length; row++) await h.scroll('down');
  }
  assert.equal(seen.size, 15);
  assert.equal(unavailable, false);
  assert.equal(h.storage.get('view-workspaces'), 'all');
  await h.back();
  assert.equal(menuItems(h).length, 2);
});


test('workspaces with the same project name are filtered by exact Orca ID', async () => {
  const h = await harness();
  h.api.threads = async () => [
    { ...workspaceThreads[0], workspaceId: 'main-id', workspaceLabel: 'porttracker' },
    { ...workspaceThreads[0], handle: 'child', title: 'Child session', workspaceId: 'child-id', workspaceLabel: 'porttracker / experiment' },
  ];
  await h.menu(1001); await h.pick(1);
  const child = menuItems(h).findIndex(s => s.includes('experiment'));
  await h.pick(child); await h.pick(1);
  assert.equal(menuItems(h).length, 3);
  assert.match(menuItems(h)[2], /Child session/);
});


test('session edge swipes change pages in both directions and clamp at the outer ends', async () => {
  const h = await harness(15);
  assert.equal(menuItems(h).length, 9);
  for (let i = 0; i < 10; i++) await h.scroll('down');
  assert.match(menuItems(h)[2], /Session 7/);
  assert.match(h.pages.at(-1).textObject.find(c => c.containerName === 'menu-cursor').content.split('\n')[1], /^>/);
  await h.scroll('up');
  assert.match(h.upgrades.at(-1).content.split('\n')[0], /^>/);
  await h.scroll('up');
  assert.match(menuItems(h)[2], /Session 0/);
  assert.match(h.pages.at(-1).textObject.find(c => c.containerName === 'menu-cursor').content.split('\n')[9], /^>/);
  for (let i = 0; i < 9; i++) await h.scroll('up');
  const count = h.pages.length;
  await h.scroll('up');
  assert.equal(h.pages.length, count);
  for (let i = 0; i < 19; i++) await h.scroll('down');
  assert.equal(menuItems(h).length, 3);
  assert.match(menuItems(h)[2], /Session 14/);
  await h.scroll('down'); await h.scroll('down');
  const finalCount = h.pages.length;
  await h.scroll('down');
  assert.equal(h.pages.length, finalCount);
});

test('workspace edge swipes retain checks and reverse to the last row of the previous page', async () => {
  const h = await harness(0);
  h.api.workspaces = async () => Array.from({ length: 10 }, (_, i) => ({ id: `w${i}`, name: `Workspace ${String(i).padStart(2, '0')}` }));
  await h.pick(1);
  // No activity times: no headings; the Sessions toggle, Done, All and seven workspaces fill ten
  // rows. The page opens on Done (row 1).
  assert.equal(menuItems(h).length, 10);
  assert.match(h.pages.at(-1).textObject.find(c => c.containerName === 'body').content.split('\n')[1], /^> Done/);
  for (let i = 0; i < 8; i++) await h.scroll('down');
  await h.tap();
  assert.equal(menuItems(h)[9], '[x] Workspace 06');
  await h.scroll('down');
  assert.equal(menuItems(h)[3], '[ ] Workspace 07');
  assert.match(h.pages.at(-1).textObject.find(c => c.containerName === 'body').content.split('\n')[1], /^> Done/);
  // Up from Done reaches the toggle; up again turns back to the previous page's last row.
  await h.scroll('up'); await h.scroll('up');
  assert.equal(menuItems(h)[9], '[x] Workspace 06');
  assert.match(h.pages.at(-1).textObject.find(c => c.containerName === 'body').content.split('\n')[9], /^>/);
  await h.scroll('down');
  await h.pick(3);
  assert.equal(menuItems(h)[3], '[x] Workspace 07');
  await h.pick(1);
  assert.match(h.pages.at(-1).textObject.find(c => c.containerName === 'menu-right').content, /2 selected/);
});

test('rapid edge swipes and clicks cannot skip pages or activate a row during a page fetch', async () => {
  const h = await harness(20);
  for (let i = 0; i < 8; i++) await h.scroll('down');
  let finish, calls = 0;
  h.api.threads = () => { calls++; return new Promise(resolve => { finish = resolve; }); };
  await h.scroll('down'); await h.scroll('down'); await h.tap();
  assert.equal(calls, 1);
  finish(h.threads); await h.flush();
  assert.match(menuItems(h)[2], /Session 7/);
  assert.equal(h.sends.length + h.choices.length, 0);
});

test('an in-flight page fetch cannot reopen the glasses after system exit', async () => {
  const h = await harness(15);
  for (let i = 0; i < 9; i++) await h.scroll('down');
  let finish;
  h.api.threads = () => new Promise(resolve => { finish = resolve; });
  await h.scroll('down');
  const count = h.pages.length;
  await h.system(7);
  finish(h.threads); await h.flush();
  assert.equal(h.pages.length, count);
  assert.equal(h.timers.size, 0);
});

test('Usage top toggle cycles and persists three reset modes without re-fetching or rebuilding the page', async () => {
  const h = await harness();
  let requests = 0;
  const saved = [];
  h.bridge.setLocalStorage = async (key, value) => { saved.push([key.replace(/^demo:/, ''), value]); };
  h.api.usage = async () => { requests++; return { codex: { provider: 'codex', status: 'ok', weekly: {
    usedPercent: 42, resetsAt: Date.now() + (2 * 1440 + 5 * 60 + 12) * 60000,
    resetDescription: 'Original label', computerResetDescription: 'Thu 1:12 AM',
  } } }; };
  await h.menu(1003);
  const count = h.pages.length;
  const bar = reset => [{ name: 'Codex', bars: [{ label: 'week', percent: 42, reset }] }];
  assert.ok(sameTiles(h, usageTiles(bar('Thu 1:12 AM'))));
  await h.tap();
  assert.ok(shownTiles(h)[0] && !sameTiles(h, usageTiles(bar('Thu 1:12 AM'))), 'phone mode redraws the reset row');
  await h.tap();
  assert.ok(sameTiles(h, usageTiles(bar('2d5h12m'), 'Absolute time')));
  await h.tap();
  assert.ok(sameTiles(h, usageTiles(bar('Thu 1:12 AM'))));
  assert.deepEqual(saved, [['usage-reset-mode', 'phone'], ['usage-reset-mode', 'absolute'], ['usage-reset-mode', 'computer']]);
  assert.equal(requests, 1);
  assert.equal(h.pages.length, count, 'a reset-mode change redraws tiles, never rebuilds the page');
  await h.back();
  assert.match(menuItems(h)[0], /Filter by Agent/);
});

test('Usage restores its saved reset mode', async () => {
  const h = await harness(2, false, 'tap', '', 0, false, '', 'absolute');
  h.api.usage = async () => ({ cursor: { provider: 'cursor', status: 'ok', monthly: { usedPercent: 2, resetsAt: Date.now() - 1000, resetDescription: 'Old label' } } });
  await h.menu(1003);
  assert.ok(sameTiles(h, usageTiles([{ name: 'Cursor', bars: [{ label: 'Monthly', percent: 2, reset: '0m' }] }], 'Absolute time')));
});

test('native text widths use measured firmware advances so rows reach the right edge', () => {
  // Values measured in the native simulator; Arial 21px would report ~10-15% more.
  assert.equal(textExports.glassTextWidth('Page 2 of 2'), 98);
  assert.equal(textExports.glassTextWidth('[Tap & hold to input]'), 177);
  assert.equal(textExports.glassTextWidth('…', () => 9), 9);
  const prose = 'The reader now wraps every row with the measured firmware glyph widths instead of the wider browser Arial estimate, so each row runs close to the frame.';
  const rows = readerPageText(prose, nativeWidth, nativeWrapWidth)[0].split('\n');
  assert.ok(rows.every(row => nativeWidth(row) <= nativeWrapWidth));
  assert.ok(textExports.glassTextWidth(rows[0]) > 500, 'first row should fill most of the 560px body');
  // Right-aligned labels keep 3px slack: a 278px line wrapped in a 280px container.
  const padded = listExports.nativeRight('Page 2 of 2', 280);
  assert.ok(textExports.glassTextWidth(padded) <= 277 && textExports.glassTextWidth(padded) > 270);
});

test('session titles extend to their own label and keep the handle suffix', () => {
  const title = listExports.menuTitle('Campaign A50 exception loads and remaining scope review · a1b2c3', 300);
  assert.ok(title.endsWith('… · a1b2c3'), title);
  assert.equal(listExports.menuTitle('Short title · a1b2c3', 300), 'Short title · a1b2c3');
});

test('swiping down on the last page resumes live updates and refreshes at once', async () => {
  const h = await harness();
  const lines = n => Array.from({ length: n }, (_, i) => `Line ${i}`).join('\n');
  h.api.thread = async () => ({ text: lines(12) });
  await h.pick(2);
  const body = () => h.upgrades.findLast(u => u.containerName === 'body')?.content;
  await h.scroll('up');                       // Browsing freezes the snapshot.
  await h.scroll('down');                     // Back on the last page: still frozen.
  assert.match(statusHint(h), /Pg2\/2$/);
  h.api.thread = async () => ({ text: lines(20) });
  await [...h.timers.values()][0]();
  assert.equal(body(), 'Line 9\nLine 10\nLine 11');   // Frozen poll ignored the new output.
  const rebuilds = h.pages.length;
  await h.scroll('down');                     // Swipe past the last page: refresh.
  await h.flush();
  assert.ok(h.upgrades.some(u => u.containerName === 'hint' && /Refreshing…$/.test(u.content.trim())));
  assert.equal(body(), 'Line 18\nLine 19');
  assert.match(statusHint(h), /Pg3\/3$/);
  assert.equal(h.pages.length, rebuilds);
  assert.equal(h.sends.length, 0);
  h.api.thread = async () => ({ text: lines(21) });
  await [...h.timers.values()].at(-1)();      // Live polling continues afterwards.
  assert.equal(body(), 'Line 18\nLine 19\nLine 20');
});

test('opening a session shows the page that starts the latest response', async () => {
  const h = await harness();
  const earlier = Array.from({ length: 9 }, (_, i) => `  earlier line ${i}`).join('\n');
  const latest = Array.from({ length: 9 }, (_, i) => `  latest line ${i}`).join('\n');
  const text = `/ first question\n> First answer\n${earlier}\n/ second question\n> Progress note before the answer.\n> Latest answer starts here\n${latest}`;
  h.api.history = async () => ({ text, source: 'claude-transcript' });
  await h.pick(2);
  const open = h.pages.at(-1);
  assert.match(open.textObject[1].content, /^> Latest answer starts here\n/);
  const hint = open.textObject.find(c => c.containerName === 'hint').content.trim();
  const [, page, total] = hint.match(/Pg(\d+)\/(\d+)$/);
  assert.ok(Number(page) < Number(total), 'long response opens before the last page');
  // Earlier pages remain reachable and every character is kept.
  assert.equal(textExports.latestResponseStart(text), text.indexOf('> Latest'));
  assert.equal(textExports.latestResponseStart('/ only a question'), -1);
  assert.equal(textExports.latestResponseStart('plain terminal text'), -1);
});

test('Coding opens a short reply on its own first row', async () => {
  const h = await harness();
  h.api.history = async () => ({ text: '/ First question\n> First reply\n/ Next question\n> Short reply', source: 'codex-transcript' });
  await h.pick(2);
  assert.equal(container(h, 'body').content, '> Short reply');
  await h.scroll('up');
  assert.match(container(h, 'body').content, /First reply/);
});

test('Coding returns to the first row when an already visible reply finishes, on glasses and the phone preview', async () => {
  const drawn = [];
  const previewContext = {
    clearRect() { drawn.length = 0; }, createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, strokeRect() {},
    measureText: text => ({ width: text.length * 9 }), fillText: (text, x, y) => drawn.push({ text, x, y }),
  };
  const h = await harness(2, false, 'tap', '', 0, false, '', '', '', { previewContext });
  let text = '/ Please review the changes';
  let state = 'working';
  h.api.history = async () => ({ text, source: 'codex-transcript' });
  h.api.activity = async () => ({ state });
  await h.pick(2);
  const mounted = h.pages.at(-1);
  const poll = async () => { await [...h.timers.values()][0](); await h.flush(); };
  const firstRows = () => {
    const body = container(h, 'body');
    return [body.content.split('\n')[0], drawn.find(row => row.x === body.xPosition && row.y === body.yPosition + 5)?.text];
  };
  const reply = intro => [`> ${intro}`, ...Array.from({ length: 20 }, (_, i) => `  Review detail ${i + 1}`)].join('\n');
  text += '\n> Review starts here';
  await poll();
  assert.deepEqual(firstRows(), ['> Review starts here', '> Review starts here']);
  text = `/ Please review the changes\n${reply('Review starts here')}`;
  await poll();
  assert.match(statusHint(h), /Pg(\d+)\/\1$/);
  state = 'waiting'; // The transcript already contained the full reply on the previous poll.
  await poll();
  assert.deepEqual(firstRows(), ['> Review starts here', '> Review starts here']);
  assert.equal(h.pages.at(-1), mounted, 'the completion updates the mounted reader');

  const phone = previewGestures(h);
  await phone.drag([[65, 80]]);
  assert.match(firstRows()[0], /Review detail/);
  assert.equal(firstRows()[1]?.trim(), firstRows()[0].trim());
});

test('Coding opens a newly arrived idle reply at the first row and leaves a paused reader in place', async () => {
  const h = await harness();
  const reply = intro => [`> ${intro}`, ...Array.from({ length: 20 }, (_, i) => `  Detail ${i + 1}`)].join('\n');
  let text = '/ First question\n> First reply';
  h.api.activity = async () => ({ state: 'waiting' });
  h.api.thread = async () => ({ text });
  await h.pick(2);
  const poll = async () => { await [...h.timers.values()][0](); await h.flush(); };
  text += `\n/ Next question\n${reply('New reply begins here')}`;
  await poll();
  assert.match(container(h, 'body').content, /^> New reply begins here\n/);
  await h.scroll('up');
  const earlier = container(h, 'body').content;
  const hint = statusHint(h);
  assert.doesNotMatch(earlier, /New reply begins here/);
  text += `\n/ Last question\n${reply('Latest reply begins here')}`;
  await poll();
  assert.equal(container(h, 'body').content, earlier);
  assert.equal(statusHint(h), hint);
  await h.key('End', { ctrlKey: true });
  assert.match(statusHint(h), /Pg(\d+)\/\1$/);
  await poll();
  assert.match(container(h, 'body').content, /^> Latest reply begins here\n/);
});

test('status row shows the model and shrinks the hint to fit one row', async () => {
  const h = await harness();
  h.api.history = async () => ({ text: '/ question\n> answer', source: 'claude-transcript', model: 'Opus5.5' });
  h.api.activity = async () => ({ state: 'waiting' });
  await h.pick(2);
  const page = h.pages.at(-1);
  assert.equal(page.textObject.find(c => c.containerName === 'voice').content, 'Opus5.5 /Waiting');
  // The spinner image sits right after the model name.
  assert.equal(page.imageObject[0].xPosition, 16 + listExports.glassWidth('Opus5.5 '));
  assert.equal(page.textObject.find(c => c.containerName === 'hint').content.trim(), '[Tap&Hold for Input] Pg2/2');
  // A model switch rebuilds the page so the spinner image moves with the name.
  h.api.history = async () => ({ text: '/ question\n> answer', source: 'claude-transcript', model: 'Sonnet5.5' });
  await [...h.timers.values()][0]();
  assert.equal(h.pages.at(-1).textObject.find(c => c.containerName === 'voice').content, 'Sonnet5.5 /Waiting');
  assert.equal(h.pages.at(-1).imageObject[0].xPosition, 16 + listExports.glassWidth('Sonnet5.5 '));
  // The widest working state cannot fit the full hint next to a long model.
  const w = t => textExports.glassTextWidth(t, () => 12);
  h.api.history = async () => ({ text: '/ question\n> answer', source: 'codex-transcript', model: 'GPT-6-Astra med' });
  h.api.activity = async () => ({ state: 'working', elapsedSeconds: 812 });
  await [...h.timers.values()][0]();
  // The model change rebuilt the page; its hint is the current one.
  const right = h.pages.at(-1).textObject.find(c => c.containerName === 'hint').content.trim();
  assert.match(right, /^13m32s (?:\[T&H\] )?Pg2\/2$/);
  const left = Math.max(...statusExports.WORKING_LABELS.map(word => w(`GPT-6-Astra med     ${word}...`)));
  assert.ok(left + 10 + w(right) <= 538, `${left} + ${w(right)}`);
});

test('four-digit page counters shrink the hint instead of wrapping the status row', async () => {
  const h = await harness();
  h.api.history = async () => ({ text: Array.from({ length: 13200 }, (_, i) => `> Row ${i}`).join('\n'), source: 'codex-transcript', model: 'GPT-6-Astra med' });
  h.api.activity = async () => ({ state: 'working', elapsedSeconds: 812 });
  await h.pick(2);
  const right = h.pages.at(-1).textObject.find(c => c.containerName === 'hint').content.trim();
  assert.match(right, /^13m32s (?:\[T&H\] )?Pg\d{4}\/\d{4}$/);
  const w = t => textExports.glassTextWidth(t, () => 12);
  const left = Math.max(...statusExports.WORKING_LABELS.map(word => w(`GPT-6-Astra med     ${word}...`)));
  assert.ok(left + 10 + w(right) <= 538 && w(right) <= 274, `${left} + ${w(right)}`);
});

test('workspace picker has no title, lists four recent workspaces first and the cursor skips headings', async () => {
  const h = await harness(0);
  const names = ['zeta', 'ai-family-office', 'porttracker', 'ai-stock-picker-and-alerts-app', 'orca-glass', 'pc-settings', 'bamboa', 'desk', 'market-sessions', 'union-mq'];
  // Activity order (newest first): porttracker, orca-glass, pc-settings, zeta, then older.
  const times = { porttracker: 900, 'orca-glass': 800, 'pc-settings': 700, zeta: 600, desk: 100 };
  h.api.workspaces = async () => names.map(name => ({ id: name, name, lastActivityAt: times[name] }));
  await h.pick(1);
  const page = h.pages.at(-1);
  assert.equal(page.textObject.find(c => c.containerName === 'head').content, ' ');
  const body = page.textObject.find(c => c.containerName === 'body');
  assert.equal(body.yPosition, 4);
  assert.ok(body.height >= 270);
  assert.equal(JSON.stringify([...menuItems(h)]), JSON.stringify(['Sessions: [All] Orca Panes Unattached', 'Done', '[x] All workspaces', 'Recent workspaces',
    '[ ] porttracker', '[ ] orca-glass', '[ ] pc-settings', '[ ] zeta', 'Other workspaces',
    '[ ] ai-family-office']));
  const rows = body.content.split('\n');
  assert.equal(rows[3], 'Recent workspaces');                 // Headings carry no cursor column.
  await h.scroll('down'); await h.scroll('down');             // Done -> All -> skips heading -> porttracker.
  assert.match(h.upgrades.at(-1).content.split('\n')[4], /^> \[ \] porttracker/);
  for (let i = 0; i < 4; i++) await h.scroll('down');         // zeta -> skips heading -> ai-family-office.
  assert.match(h.upgrades.at(-1).content.split('\n')[9], /^> \[ \] ai-family-office/);
  await h.scroll('down');                                     // Past the last row: next page.
  assert.equal(JSON.stringify([...menuItems(h)]), JSON.stringify(['Sessions: [All] Orca Panes Unattached', 'Done', '[x] All workspaces',
    '[ ] ai-stock-picker-and-alerts-app', '[ ] bamboa', '[ ] desk', '[ ] market-sessions', '[ ] union-mq']));
  await h.scroll('up'); await h.scroll('up');                 // Done -> toggle -> previous page, last row.
  assert.match(h.pages.at(-1).textObject.find(c => c.containerName === 'body').content.split('\n')[9], /^> \[ \] ai-family-office/);
});

test('All agents combines both workspace selections and preserves a saved Orca-only filter', async () => {
  const h = await harness(0, false, 'tap', 'hermes', 0, false, '["porttracker-id"]');
  const saved = [];
  h.bridge.setLocalStorage = async (key, value) => { saved.push([key.replace(/^demo:/, ''), value]); };
  h.api.threads = async () => [
    { handle: 'codex-1', title: 'Codex work', agent: 'codex', state: 'idle', workspaceId: 'orca-glass-id', workspaceName: 'orca-glass', workspaceLabel: 'orca-glass', lastOutputAt: 50 },
    { handle: 'claude-1', title: 'Claude port', agent: 'claude', state: 'idle', workspaceId: 'porttracker-id', workspaceName: 'porttracker', workspaceLabel: 'porttracker', lastOutputAt: 45 },
    { handle: 'hermes:1', title: 'Hermes chat', agent: 'hermes', state: 'idle', workspaceId: 'bot-gm', workspaceName: 'Grand Master Bot', workspaceLabel: 'Grand Master Bot', hermesGroup: 'bot', lastOutputAt: 40 },
    { handle: 'hermes:2', title: 'Desktop chat', agent: 'hermes', workspaceId: 'session-demo', workspaceLabel: 'Demo session', hermesGroup: 'session' },
    { handle: 'hermes:3', title: 'Scheduled run', agent: 'hermes', workspaceId: 'job-demo', workspaceLabel: 'Demo job', hermesGroup: 'job' },
  ];
  h.api.workspaces = async () => [
    { id: 'orca-glass-id', name: 'orca-glass', lastActivityAt: 100 },
    { id: 'porttracker-id', name: 'porttracker', lastActivityAt: 99 },
    { id: 'zeta-id', name: 'zeta' },
    { id: 'bot-gm', name: 'Grand Master Bot', hermes: 'bot' }];
  await h.menu(1001);
  // Hermes Agent: only Hermes sessions; the saved Orca selection does not apply.
  let list = [...menuItems(h)];
  assert.ok(list.some(s => s.includes('Hermes chat')) && !list.some(s => /Codex work|Claude port/.test(s)), list.join(' | '));
  await h.pick(1);
  const hermesPage = [...menuItems(h)];
  assert.ok(hermesPage.includes('[ ] Grand Master Bot'));
  assert.ok(!hermesPage.some(s => /orca-glass|porttracker|zeta/.test(s)), hermesPage.join(' | '));
  await h.pick(1);
  // Before any Hermes selection, the old Orca picks still limit Orca and all Hermes rows show.
  await h.pick(0); await h.pick(1);
  list = [...menuItems(h)];
  const titles = rows => rows.slice(2).map(row => row.split(' · ')[0]);
  assert.deepEqual(titles(list), ['Claude port', 'Hermes chat', 'Desktop chat', 'Scheduled run']);
  await h.pick(1);
  const first = [...menuItems(h)];
  const orcaRows = ['Recent workspaces', '[ ] orca-glass', '[x] porttracker', 'Other workspaces', '[ ] zeta'];
  assert.deepEqual(first.slice(3), [...orcaRows, 'Bots', '[ ] Grand Master Bot']);
  await h.pick(first.indexOf('[ ] Grand Master Bot'));
  assert.deepEqual(saved.at(-1), ['view-hermes-workspaces', '["bot-gm"]']);
  await h.scroll('down');
  assert.deepEqual([...menuItems(h)].slice(3), ['Sessions', '[ ] Demo session', 'Scheduled jobs', '[ ] Demo job']);
  await h.pick(1);
  assert.deepEqual(titles([...menuItems(h)]), ['Claude port', 'Hermes chat']);
  // One Orca agent has the original Orca-only workspace page and filter.
  await h.pick(0); await h.pick(2); await h.pick(1);
  assert.deepEqual([...menuItems(h)].slice(3), orcaRows);
});

test('Hermes picker shows Bots, Sessions and Scheduled jobs instead of Orca workspaces', async () => {
  const h = await harness(0, false, 'tap', 'hermes');
  h.api.threads = async () => [
    { handle: 'codex-1', title: 'Codex work', agent: 'codex', state: 'idle', workspaceId: 'orca-glass-id', workspaceLabel: 'orca-glass', lastOutputAt: 99 },
    { handle: 'hermes:1', title: 'Chat', agent: 'hermes', state: 'idle', workspaceId: 'bot-gm', workspaceName: 'Grand Master Bot', workspaceLabel: 'Grand Master Bot', hermesGroup: 'bot', lastOutputAt: 50 },
    { handle: 'hermes:2', title: 'Plan', agent: 'hermes', state: 'idle', workspaceId: 'session-plan', workspaceName: 'Grand Master Bot', workspaceLabel: 'Complete porttracker', hermesGroup: 'session', lastOutputAt: 40 },
    { handle: 'hermes:3', title: 'Run', agent: 'hermes', state: 'idle', workspaceId: 'job-amc', workspaceName: 'Schedule Bot', workspaceLabel: 'AMC sign-up', hermesGroup: 'job', lastOutputAt: 60 },
  ];
  h.api.workspaces = async () => [
    { id: 'orca-glass-id', name: 'orca-glass', lastActivityAt: 100 },
    { id: 'bot-gm', name: 'Grand Master Bot', hermes: 'bot' },
    { id: 'bot-writer', name: 'Writer Bot', hermes: 'bot' },
    { id: 'job-amc', name: 'AMC sign-up', hermes: 'job' },
    { id: 'job-fehd', name: 'FEHD list', hermes: 'job' },
  ];
  await h.menu(1001); await h.pick(1);
  assert.equal(JSON.stringify([...menuItems(h)]), JSON.stringify(['Sessions: [All] Orca Panes Unattached', 'Done', '[x] All workspaces',
    'Bots', '[ ] Grand Master Bot', '[ ] Writer Bot',
    'Sessions', '[ ] Complete porttracker',
    'Scheduled jobs', '[ ] AMC sign-up']));
  // The last job is on the next page (seven entries a page under the toggle, Done and All).
  await h.scroll('up');
  for (let i = 0; i < 7; i++) await h.scroll('down');
  assert.ok(menuItems(h).includes('[ ] FEHD list'), menuItems(h).join(' | '));
  await h.scroll('up'); await h.scroll('up');
  // Selecting a bot filters the Hermes session list to that bot's chats.
  await h.pick(4); await h.pick(1);
  const list = [...menuItems(h)];
  assert.ok(list.some(s => s.includes('Chat')) && !list.some(s => s.includes('Plan') || s.includes('Run')), list.join(' | '));
});

test('phone filters and glasses share one saved selection and redraw each other', async () => {
  const h = await harness();
  h.api.threads = async () => [
    { handle: 'codex', title: 'Codex chat', agent: 'codex', workspaceId: 'w1', workspaceName: 'alpha' },
    { handle: 'claude', title: 'Claude chat', agent: 'claude', workspaceId: 'w2', workspaceName: 'beta' },
    { handle: 'hermes:x', title: 'Bot chat', agent: 'hermes', workspaceId: 'hermes-bot:1', workspaceName: 'Bot', workspaceLabel: 'Bot', hermesGroup: 'bot' },
  ];
  const saved = [];
  // Read marks are saved on every list load; these tests check the filter writes only.
  h.bridge.setLocalStorage = async (storedKey, value) => { const key = storedKey.replace(/^demo:/, ''); if (key !== 'coding-seen') saved.push([key, value]); };
  // Demo start reports the connection to the phone page.
  assert.deepEqual(h.phoneCalls[0], ['connection', 'demo']);
  assert.deepEqual(h.bridgeUpdates, [false], 'Demo never shows the bridge notice');
  const phone = h.phone();
  const f0 = phone.filters();
  assert.deepEqual([f0.provider, f0.orca, f0.hermes], ['all', null, null]);
  // Phone picks an Orca workspace while the glasses show the session list: the list redraws.
  const before = h.pages.length;
  await phone.setWorkspaces(['orca'], new Set(['w2']));
  await h.flush();
  assert.deepEqual(saved.at(-1), ['view-workspaces', '["w2"]']);
  assert.ok(h.pages.length > before);
  assert.match(menuItems(h).join(' | '), /Claude chat/);
  assert.doesNotMatch(menuItems(h).join(' | '), /Codex chat/);
  // Phone switches to Hermes Agent: Hermes keeps its own, separate selection.
  await phone.setProvider('hermes');
  await h.flush();
  assert.deepEqual(saved.at(-1), ['view-provider', 'hermes']);
  assert.match(menuItems(h).join(' | '), /Bot chat/);
  const f1 = phone.filters();
  assert.deepEqual([f1.provider, [...f1.orca], f1.hermes], ['hermes', ['w2'], null]);
  // A glasses change redraws the phone page.
  const renders = h.phoneCalls.filter(c => c[0] === 'render').length;
  await h.pick(0);
  await h.pick(1); // All agents
  assert.ok(h.phoneCalls.filter(c => c[0] === 'render').length > renders);
  assert.equal(phone.filters().provider, 'all');
});

test('phone Settings choose the glasses reader font, background, Halo and Extra dimming (Eugene, 2026-11-29)', async () => {
  // "can you enable selecting the font, background, app brightness in the even android app settings
  // page?" The phone saves the same values as the reader's long-press menu and the glasses redraw.
  const h = await harness();
  h.api.thread = async () => ({ text: '/ Check this.\n> Checked.' });
  const saved = [];
  h.bridge.setLocalStorage = async (key, value) => { saved.push([key.replace(/^demo:/, ''), value]); return true; };
  await h.pick(2);
  const phone = h.phone();
  const r = phone.reader();
  assert.equal(r.font, 'native');
  assert.deepEqual({ ...r.fonts[0] }, { id: 'native', label: 'Native ~10x27' });
  assert.deepEqual([...r.fonts.slice(1).map(f => f.id)], [...fineExports.FONTS_BY_SIZE]);
  assert.ok(r.fonts.some(f => f.id === 'terminus' && f.label === 'Terminus 6x12 mono'));
  assert.deepEqual([...r.backgrounds.map(b => b.id)], [...fineExports.TURN_BACKGROUNDS]);
  assert.equal(r.backgrounds.find(b => b.id === r.background).label, 'Dim replies');
  assert.deepEqual([r.halo, r.ink, [...r.inks]], [true, 15, [15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]]);
  const fineTiles = () => h.images.filter(i => i.containerName.startsWith('fine-'));
  // Font: the open reader is drawn in Terminus at once.
  await phone.setReaderFont('terminus'); await h.flush();
  assert.deepEqual(saved.slice(-2), [['reader-text', 'terminus'], ['reader-font', 'terminus']]);
  assert.equal(phone.reader().font, 'terminus');
  assert.ok(fineTiles().length >= 4, 'the glasses draw the reader in Terminus');
  // Background, Halo and Extra dimming redraw the reader too.
  let sent = fineTiles().length;
  await phone.setReaderBackground('none'); await h.flush();
  assert.deepEqual(saved.at(-1), ['reader-turn-bg', 'none']);
  assert.ok(fineTiles().length > sent, 'background redraw');
  await phone.setReaderHalo(false); await h.flush();
  assert.deepEqual(saved.at(-1), ['reader-halo', 'off']);
  sent = fineTiles().length;
  await phone.setReaderInk(7); await h.flush();
  assert.deepEqual(saved.at(-1), ['reader-ink', '7']);
  const last = fineTiles().slice(-4).map(i => i.imageData);
  assert.ok(fineTiles().length > sent && last.flat().reduce((a, b) => Math.max(a, b), 0) === fineExports.inkByte(7), 'drawn at ink 7');
  assert.deepEqual([phone.reader().background, phone.reader().halo, phone.reader().ink], ['none', false, 7]);
  // Anything not on the lists is refused and nothing is saved.
  const before = saved.length;
  await phone.setReaderFont('pixellari');
  await phone.setReaderBackground('bogus');
  await phone.setReaderInk(0);
  await phone.setReaderInk(16);
  assert.equal(saved.length, before);
  // A choice made on the glasses redraws the phone card.
  const renders = () => h.phoneCalls.filter(c => c[0] === 'render').length;
  const rendered = renders();
  await h.menu(1101);
  await h.scroll('up');
  await h.tap();
  assert.ok(renders() > rendered, 'phone redrawn after a glasses font choice');
});

test('small text draws the whole screen, status row included, as four tiles and switches back', async () => {
  const h = await harness();
  const nl = String.fromCharCode(10);
  const output = Array.from({ length: 50 }, (_, i) => `Line ${i}`).join(nl);
  h.api.thread = async () => ({ text: output });
  const saved = [];
  h.bridge.setLocalStorage = async (key, value) => { saved.push([key.replace(/^demo:/, ''), value]); };
  await h.pick(2);
  // Font opens Compare fonts directly (no list): Native text first, in its own container above the
  // tiles that takes no swipes, then the pixel fonts largest first; the '>' starts on the face in use.
  await h.menu(1101);
  const compare = h.pages.at(-1);
  assert.equal(compare.containerTotalNum, 6);
  const nativeRow = compare.textObject.find(c => c.containerName === 'fine-native');
  assert.match(nativeRow.content, /^>Native ~10x27 {2,}Quick/);
  assert.deepEqual([nativeRow.isEventCapture, nativeRow.zOrderIndex], [0, 5]);
  assert.equal(compare.textObject.find(c => c.containerName === 'fine-input').content, ' ', 'the swipe container has no text to scroll');
  // 2026-11-29: proportional fonts (capitals 14 down to 11) above the monospace ones. 1.0.105: the
  // three Eugene kept from 1.0.104's trial (Galmuri14, Helvetica 17, Cronyx 17) and the single-pixel
  // candidates on trial. UW ttyp0 9x17 is out (its table stays in glyphs.ts for the review page).
  // 1.0.106: Blex 8x19 (IBM Plex Mono, thinned), Eugene's ask.
  assert.deepEqual([...fineExports.FONTS_BY_SIZE], ['galmuri14', 'sony16', 'helv17', 'mssans20', 'cronyx17', 'roboto14', 'ark16',
    'galmuri11', 'helv14', 'blex14', 'ttyp15', 'fixed14', 'departure', 'fixed', 'terminus', 'gohu', 'scientifica']);
  assert.equal(fineExports.FONTS_BY_SIZE.filter(f => fineExports.isProportional(f)).length, 10);
  assert.deepEqual(Object.keys(glyphExports), ['DEPARTURE_MONO', 'TERMINUS', 'GOHU', 'SCIENTIFICA', 'FIXED', 'FIXED14', 'TTYP0_15', 'TTYP0_17', 'CJK_12']);
  assert.deepEqual(Object.keys(propExports), ['BLEX_MONO_14', 'HELVETICA_14', 'GALMURI_11', 'ARK_PIXEL_16', 'ROBOTO_MONO_14', 'CRONYX_17', 'MS_SANS_SERIF_20',
    'HELVETICA_17', 'SONY_16', 'GALMURI_14']);
  // Compare fonts adds 'mono' to every monospace font (Eugene, 2026-11-29); the menu row does not
  // (it would pass the ~210 px the glasses show).
  assert.deepEqual([...fineExports.FONTS_BY_SIZE.map(f => fineExports.fineLabel(f))], ['Galmuri14', 'Sony 8x16 mono', 'Helvetica 17', 'MS Sans Serif 20',
    'Cronyx 17', 'Roboto 8x19 mono', 'Ark Pixel 16', 'Galmuri11', 'Helvetica 14', 'Blex 8x19 mono',
    'UW ttyp0 8x15 mono', 'Misc Fixed 7x14 mono', 'Departure 7x14 mono', 'Misc Fixed 6x13 mono', 'Terminus 6x12 mono', 'GohuFont 6x11 mono', 'Scientifica 5x11 mono']);
  assert.deepEqual([...fineExports.FONTS_BY_SIZE.filter(f => fineExports.isMonospace(f))], ['sony16', 'roboto14', 'blex14',
    'ttyp15', 'fixed14', 'departure', 'fixed', 'terminus', 'gohu', 'scientifica']);
  for (const f of fineExports.FINE_FONTS) assert.equal(fineExports.fineLabel(f), fineExports.fineMenuLabel(f) + (fineExports.isMonospace(f) ? ' mono' : ''));
  await h.scroll('up'); // wraps to the last row (Scientifica)
  await h.scroll('down'); // back to Native
  for (let i = 0; i <= fineExports.FONTS_BY_SIZE.indexOf('terminus'); i++) await h.scroll('down'); // to Terminus 6x12, on page 2
  await h.tap();
  const page = h.pages.at(-1);
  assert.deepEqual(saved.slice(-2), [['reader-text', 'terminus'], ['reader-font', 'terminus']]);
  assert.equal(page.containerTotalNum, 5);
  assert.equal(JSON.stringify(page.textObject.map(t => [t.containerID, t.width, t.height, t.isEventCapture, t.content])), JSON.stringify([[1, 576, 288, 1, ' ']]));
  assert.equal(JSON.stringify(page.imageObject.map(i => [i.containerID, i.xPosition, i.yPosition, i.width, i.height])),
    JSON.stringify([[2, 0, 0, 288, 144], [3, 288, 0, 288, 144], [4, 0, 144, 288, 144], [5, 288, 144, 288, 144]]));
  assert.equal(JSON.stringify(page.menuObject.menuItems.map(i => i.itemName)),
    JSON.stringify(['Font: Terminus 6x12', 'Background: Dim replies', 'Extra dimming: Off', 'Keys and voice commands']));
  // Every possible label fits the menu without truncation (about 210px in the firmware font).
  for (const f of fineExports.FINE_FONTS) assert.ok(listExports.glassWidth(`Font: ${fineExports.fineMenuLabel(f)}`) <= 210, fineExports.fineMenuLabel(f));
  const layout = fineExports.fineLayout('terminus');
  assert.deepEqual([layout.columns, layout.rows], [95, 22]);
  // Every font on its own whole-pixel grid, filling the 574px inside the frame. A proportional font's
  // unit is one pixel: 570 of them, 2 px from the frame on each side; rows as the review page has them.
  assert.equal(JSON.stringify(Object.fromEntries(fineExports.FINE_FONTS.map(f => { const l = fineExports.fineLayout(f); return [f, [l.cell, l.line, l.columns, l.rows]]; }))),
    JSON.stringify({ scientifica: [5, 11, 114, 24], gohu: [6, 11, 95, 24], terminus: [6, 12, 95, 22],
      fixed: [6, 13, 95, 20], departure: [7, 14, 82, 18], fixed14: [7, 14, 82, 18], ttyp15: [8, 15, 71, 17],
      blex14: [1, 19, 570, 13], helv14: [1, 16, 570, 16], galmuri11: [1, 16, 570, 16], ark16: [1, 22, 570, 11], roboto14: [1, 19, 570, 13],
      cronyx17: [1, 20, 570, 12], mssans20: [1, 20, 570, 12], helv17: [1, 18, 570, 14], sony16: [1, 16, 570, 16],
      galmuri14: [1, 21, 570, 12] }));
  const sentence = 'The quick brown fox jumps over the lazy dog. '.repeat(8);
  // Proportional: as many 'M's as fit 570 px make one row, one more wraps; text fills the row to
  // within one word of the edge.
  for (const f of fineExports.FINE_FONTS.filter(font => fineExports.isProportional(font))) {
    const l = fineExports.fineLayout(f);
    assert.deepEqual([l.textX, l.textWidth], [3, 570], f);
    const measure = fineExports.fineMeasure(f);
    const full = 'M'.repeat(Math.floor(570 / measure('M')));
    assert.equal(readerPageText(full, measure, l.textWidth, l.rows, Infinity)[0], full, f);
    assert.deepEqual(readerPageText(full + 'M', measure, l.textWidth, l.rows, Infinity)[0].split(nl), [full, 'M'], f);
    const row = readerPageText(sentence, measure, l.textWidth, l.rows, Infinity)[0].split(nl)[0];
    assert.ok(570 - measure(row) < measure(' jumps'), `${f} left ${570 - measure(row)} px`);
  }
  // A full row is exactly `columns` cells, and one more cell wraps. The gap
  // inside the frame is shorter than one cell, so Departure 7px (82) and the
  // narrower fonts both run to the right edge.
  for (const f of fineExports.FINE_FONTS.filter(font => !fineExports.isProportional(font))) {
    const l = fineExports.fineLayout(f);
    assert.ok(l.textX >= 1 && l.textX + l.textWidth <= 575, f);
    assert.ok(574 - l.textWidth < l.cell, f);
    const measure = fineExports.fineMeasure(f);
    const full = 'M'.repeat(l.columns);
    assert.equal(readerPageText(full, measure, l.textWidth, l.rows, Infinity)[0], full);
    assert.deepEqual(readerPageText(full + 'N', measure, l.textWidth, l.rows, Infinity)[0].split('\n'), [full, 'N']);
    const row = readerPageText(sentence, measure, l.textWidth, l.rows, Infinity)[0].split('\n')[0];
    assert.ok(l.columns - fineExports.fineCells(row) < 6, `${f} left ${l.columns - fineExports.fineCells(row)} cells`);
  }
  // GohuFont 6x11 still draws the original cell and leaves the next cell empty.
  const gohu = fineExports.fineLayout('gohu');
  const tile = renderFineText('M', 'gohu', { left: '', right: '' })[0];
  let ink = 0;
  for (let y = 4; y < 4 + gohu.line; y++) {
    for (let x = 0; x < gohu.cell; x++) if (tile[y * 288 + gohu.textX + x] > 0) ink++;
    assert.equal(tile[y * 288 + gohu.textX + gohu.cell], 0);
  }
  assert.ok(ink > 8);
  // Choosing on the page switches to it. Leaving the page keeps the current face.
  await h.menu(1101);
  await h.scroll('up');
  await h.scroll('up');
  await h.tap();
  assert.deepEqual(saved.slice(-2), [['reader-text', 'departure'], ['reader-font', 'departure']]);
  assert.equal(h.pages.at(-1).menuObject.menuItems[0].itemName, 'Font: Departure 7x14');
  const pagesBefore = h.pages.length;
  await h.menu(1101);
  await h.back();
  assert.equal(h.pages.length, pagesBefore + 2);
  assert.equal(h.pages.at(-1).menuObject.menuItems[0].itemName, 'Font: Departure 7x14');
  await h.menu(1101);
  await h.scroll('down');
  await h.scroll('down');
  await h.tap();
  assert.deepEqual(saved.at(-1), ['reader-font', 'terminus']);
  // 50 lines at 22 rows: three pages, opening on the newest. The tiles sent are
  // exactly the rendered screen with the status row drawn in, in the default background (Dim
  // replies: none of these rows is yours, so all are at 55 %).
  const sent = () => h.images.filter(i => /^fine-/.test(i.containerName));
  const expected = (from, pageNo) => renderFineText(Array.from({ length: Math.min(22, 50 - from) }, (_, i) => `Line ${from + i}`).join(nl),
    'terminus', { left: '/Status unknown', right: `[Tap&Hold for Input] Pg${pageNo}/3` }, 15, fineExports.DEFAULT_TURN_BACKGROUND);
  // A rebuild re-sends all four tiles for the Terminus page.
  assert.equal(JSON.stringify(sent().slice(-4).map(i => i.containerName)), JSON.stringify(['fine-0', 'fine-1', 'fine-2', 'fine-3']));
  assert.equal(JSON.stringify(sent().slice(-4).map(i => i.imageData)), JSON.stringify(expected(44, 3)));
  // A page turn re-sends only tiles that changed and keeps native text untouched.
  const before = sent().length;
  await h.scroll('up'); await h.flush();
  const turned = sent().slice(before);
  const want = expected(22, 2);
  assert.ok(turned.length >= 1 && turned.length <= 4);
  for (const tile of turned) assert.equal(JSON.stringify(tile.imageData), JSON.stringify(want[Number(tile.containerName.slice(5))]));
  assert.ok(!h.upgrades.some(u => ['body', 'voice', 'hint'].includes(u.containerName)));
  // The display test replaces the tiles; the next swipe restores the page.
  await h.menu(1101); await h.flush();
  // The comparison opens with '>' on the font in use; a swipe moves it; a double-click returns.
  const terminus = fineExports.FONTS_BY_SIZE.indexOf('terminus');
  // Every sample starts where the glasses start Native text's (its row container is at x 4).
  const sampleX = 4 + textExports.glassTextWidth('>Native ~10x27  ');
  assert.equal(JSON.stringify(sent().slice(-4).map(i => i.imageData)), JSON.stringify(fineExports.renderFontComparison(15, terminus, true, sampleX)));
  await h.scroll('down'); await h.flush();
  const moved = new Map(sent().slice(-4).map(i => [i.containerName, i.imageData]));
  const next = fineExports.renderFontComparison(15, terminus + 1, true, sampleX);
  for (const [name, data] of moved) assert.equal(JSON.stringify(data), JSON.stringify(next[Number(name.slice(5))]));
  await h.back(); await h.flush();
  const restored = new Map(sent().slice(-4).map(i => [i.containerName, i.imageData]));
  for (const [name, data] of restored) assert.equal(JSON.stringify(data), JSON.stringify(want[Number(name.slice(5))]));
  // Extra dimming keeps its heading and both columns visible while swiping.
  await h.menu(1107);
  const picker = h.pages.at(-1);
  assert.equal(validateEvenHubPageContainer(picker).valid, true);
  const bright = container(h, 'body');
  assert.equal(bright.yPosition, 4);
  assert.equal(bright.height, 280);
  assert.equal(menuItems(h)[0], 'Extra dimming');
  const grid = [['Off', '8'], ['1', '9'], ['2', '10'], ['3', '11'], ['4', '12'], ['5', '13'], ['6', '14'], ['7']];
  const check = dimmingCheck(h);
  assert.equal(check.yPosition, 31);
  const checkPixels = h.images.findLast(image => image.containerName === 'dimming-check').imageData;
  assert.equal(JSON.stringify(checkPixels), JSON.stringify(statusExports.statusPixels('✓')));
  assert.ok(checkPixels.some(pixel => pixel > 0));
  const checkGrid = () => {
    assert.equal(h.pages.at(-1), picker, 'a swipe stays on the same native page');
    assert.deepEqual(dimmingRows(h).map(row => row.map(cell => cell.replace(/^> /, ''))), grid);
    assert.equal(dimmingCheck(h), check, 'the check stays beside the saved level');
  };
  checkGrid();
  assert.equal(dimmingCursor(h), 'Off');
  await h.scroll('up');
  assert.equal(dimmingCursor(h), '14');
  await h.scroll('down');
  assert.equal(dimmingCursor(h), 'Off');
  for (let i = 1; i <= 14; i++) {
    await h.scroll('down');
    assert.equal(dimmingCursor(h), String(i));
    checkGrid();
  }
  await h.scroll('down');
  assert.equal(dimmingCursor(h), 'Off');
  await h.scroll('up');
  for (let i = 14; i > 7; i--) await h.scroll('up');
  assert.equal(dimmingCursor(h), '7');
  const dimFrom = sent().length;
  await h.tap();
  assert.deepEqual(saved.at(-1), ['reader-ink', '8']);
  const dim = renderFineText(Array.from({ length: 22 }, (_, i) => `Line ${22 + i}`).join(nl), 'terminus', { left: '/Status unknown', right: '[Tap&Hold for Input] Pg2/3' }, 8, fineExports.DEFAULT_TURN_BACKGROUND);
  const dimmed = sent().slice(dimFrom);
  assert.equal(dimmed.length, 4);
  for (const tile of dimmed) assert.equal(JSON.stringify(tile.imageData), JSON.stringify(dim[Number(tile.containerName.slice(5))]));
  // Back to native text on the page holding the same first line, at the chosen ink.
  await h.menu(1101);
  for (let i = 0; i <= fineExports.FONTS_BY_SIZE.indexOf('terminus'); i++) await h.scroll('up'); // up to Native
  await h.tap();
  assert.deepEqual(saved.at(-1), ['reader-text', 'native']);
  assert.equal(h.pages.at(-1).containerTotalNum, 7);
  const native = h.pages.at(-1);
  assert.equal(native.textObject.find(c => c.containerName === 'body').textColor, 3);
  assert.equal(native.textObject.find(c => c.containerName === 'frame').borderColor, 8);
  assert.equal(native.textObject.find(c => c.containerName === 'hint').textColor, 3);
});

test('Extra dimming reuses a saved ink level with the same native text and frame', async () => {
  const h = await moduleHarness({ storage: { 'reader-ink': '12' } });
  await h.pick(2);
  assert.deepEqual(menuItemsOf(h).slice(1, 3), [[1109, 'Background: Dim replies'], [1107, 'Extra dimming: 3']]);
  assert.equal(container(h, 'body').textColor, fineExports.nativeTextColor(12));
  assert.equal(container(h, 'frame').borderColor, 12);
  await h.menu(1107);
  assert.equal(dimmingCursor(h), '3');
  assert.equal(dimmingCheck(h).yPosition, 112);
  await h.pickRow(0);
  assert.equal(dimmingCursor(h), '3', 'the heading cannot change the setting');
  await h.back();
  assert.equal(h.storage.get('reader-ink'), '12');
});

const sentFineTiles = h => h.images.filter(image => image.containerName.startsWith('fine-')).slice(-4).map(image => image.imageData);
function tilePixel(tiles, x, y) {
  return tiles[Math.floor(y / 144) * 2 + Math.floor(x / 288)][(y % 144) * 288 + (x % 288)];
}

test('saved removed reader modes and the saved comparison font fall back to Terminus', async () => {
  for (const id of ['fixed9', 'gohu14', 'shinonome']) {
    const h = await moduleHarness({ storage: { 'reader-text': id, 'reader-font': id } });
    await h.pick(2);
    assert.equal(h.pages.at(-1).menuObject.menuItems[0].itemName, 'Font: Terminus 6x12');
  }
  const h = await moduleHarness({ storage: { 'reader-text': 'native', 'reader-font': 'gohu14' } });
  await h.pick(2);
  const native = container(h, 'body').content;
  await h.menu(1109);
  // Halo is on when nothing is saved (1.0.84).
  assert.equal(JSON.stringify(sentFineTiles(h)), JSON.stringify(fineExports.renderBackgroundComparison('terminus', 15, true,
    fineExports.TURN_BACKGROUNDS.indexOf('dimreplies') + 1)));
  await h.back();
  assert.equal(h.pages.at(-1).containerTotalNum, 7);
  assert.equal(container(h, 'body').content, native);
});

test('a saved removed font opens in the kept font nearest its capitals (UW ttyp0 9x17; the 1.0.104 trial fonts not kept)', async () => {
  for (const [saved, label] of [['ttyp17', 'Helvetica 17'], ['pixellari', 'Helvetica 17'], ['utopia17', 'Helvetica 17'],
    ['lubright17', 'Galmuri14'], ['cronyx20', 'Galmuri14']]) {
    const h = await moduleHarness({ storage: { 'reader-text': saved, 'reader-font': saved } });
    await h.pick(2);
    assert.equal(h.pages.at(-1).menuObject.menuItems[0].itemName, `Font: ${label}`, saved);
    assert.ok(!fineExports.FINE_FONTS.includes(saved), saved);
  }
});

test('every proportional font is single-pixel thin: 1 px stems and 1 px bars (Eugene, 2026-11-29)', () => {
  // Drawn by the reader itself: the median width of the left stem of H I l n h d i u over their rows,
  // and the bars down the middle column of E F H.
  const runs = bits => { const out = []; let n = 0; for (const b of [...bits, 0]) { if (b) n++; else if (n) { out.push(n); n = 0; } } return out; };
  for (const font of fineExports.FINE_FONTS.filter(f => fineExports.isProportional(f))) {
    const glyphRows = ch => {
      const tiles = renderFineText(ch, font, { left: '', right: '' });
      const { textX, line } = fineExports.fineLayout(font);
      const rows = [];
      for (let y = 1; y < 4 + line + 4; y++) {
        const row = [];
        for (let x = textX - 2; x < textX + 24; x++) row.push(tilePixel(tiles, x, y) ? 1 : 0);
        if (row.some(Boolean)) rows.push(row);
      }
      return rows;
    };
    for (const ch of 'HIlnhdiu') {
      const firsts = glyphRows(ch).map(r => runs(r.slice(r.indexOf(1)))[0]).sort((a, b) => a - b);
      assert.equal(firsts[firsts.length >> 1], 1, `${font} ${ch} stem`);
    }
    for (const ch of 'EFH') {
      const rows = glyphRows(ch);
      const left = Math.min(...rows.map(r => r.indexOf(1))), right = Math.max(...rows.map(r => r.lastIndexOf(1)));
      assert.ok(Math.max(...runs(rows.map(r => r[(left + right) >> 1]))) <= 1, `${font} ${ch} bar`);
    }
  }
});

test('every reader font draws each letter and digit as one joined piece: no stroke has a gap (Eugene, 2026-11-29)', () => {
  // Eugene on 1.0.106: "The IBM Plex ... font is missing some pixels. For example, the X and the W, the
  // lines are not continuous." Its 2 px -> 1 px step had cut strokes off in M W w x (fixed 1.0.107 in
  // scripts/pixel-font-to-bdf.py). What the reader draws for one character must be one 8-connected
  // piece (a diagonal step joins, as it does to the eye). Left out: i and j (their dot) and 0 (IBM
  // Plex Mono's zero has a dot inside).
  for (const font of fineExports.FINE_FONTS) {
    const { textX, line } = fineExports.fineLayout(font);
    for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghklmnopqrstuvwxyz123456789') {
      const tiles = renderFineText(ch, font, { left: '', right: '' });
      const lit = new Set();
      // From x 1 (x 0 is the frame) to 24 px past the text column's start.
      for (let y = 1; y < 4 + line + 4; y++) for (let x = Math.max(1, textX - 2); x < textX + 24; x++) if (tilePixel(tiles, x, y)) lit.add(`${x},${y}`);
      assert.ok(lit.size > 0, `${font} ${ch} drawn`);
      const seen = new Set();
      let pieces = 0;
      for (const start of lit) {
        if (seen.has(start)) continue;
        pieces++;
        seen.add(start);
        const stack = [start];
        while (stack.length) {
          const [x, y] = stack.pop().split(',').map(Number);
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const q = `${x + dx},${y + dy}`;
            if (lit.has(q) && !seen.has(q)) { seen.add(q); stack.push(q); }
          }
        }
      }
      assert.equal(pieces, 1, `${font} ${ch}: ${pieces} pieces`);
    }
  }
});

test('Blex keeps the tops and bottoms of its letters: stems end on the ascender, x-height, baseline and descender rows, accented letters on their base letter (Eugene, 2026-11-29)', () => {
  // Eugene on beta 1.0.110: "blex is now missing pixels, in particular at the top and the bottom of
  // characters". FreeType's 1-bit drawing of IBM Plex Mono ExtraLight cut stem ends off (the tops of
  // b h n p u N, m's bottom row, M's right stem) and drew 61 accented letters one row above their
  // base letter. Fixed in 1.0.112 by scripts/pixel-font-to-bdf.py --restore at wght 250. Read from
  // the table itself: points are [x from the pen, row from the top of the line].
  const { ascent, glyphs } = propExports.BLEX_MONO_14;
  const px = new Map();
  for (const entry of glyphs.split(';')) {
    const [hex, rest] = entry.split(':');
    const [, w, h, xo, yo, rows] = rest.split(',').map((v, i) => (i < 5 ? Number(v) : v));
    const digits = 2 * Math.ceil(w / 8);
    const top = ascent - yo - h;
    const points = [];
    for (let y = 0; y < h; y++) {
      const bits = parseInt(rows.slice(y * digits, (y + 1) * digits), 16);
      for (let x = 0; x < w; x++) if ((bits >> (digits * 4 - 1 - x)) & 1) points.push([xo + x, top + y]);
    }
    px.set(String.fromCodePoint(parseInt(hex, 16)), points);
  }
  const topRow = ch => Math.min(...px.get(ch).map(p => p[1]));
  const bottomRow = ch => Math.max(...px.get(ch).map(p => p[1]));
  const baseline = ascent - 1;
  const [asc, cap, xHeight, desc] = [topRow('d'), topRow('H'), topRow('x'), bottomRow('q')];
  assert.deepEqual([asc, cap, xHeight, baseline, desc], [5, 5, 8, 14, 17], 'rows of the 8x19 cell');
  // Letters and digits without descenders end on the baseline (1.0.110: m and 4 one row short).
  for (const ch of 'abcdefhiklmnorstuvwxzABCDEFGHIJKLMNOPRSTUVWXYZ0123456789') assert.equal(bottomRow(ch), baseline, `${ch} bottom row`);
  // Straight stems are lit on every row from their top to their bottom: the leftmost (L) or
  // rightmost (R) ink column. u's left stem turns into its bowl on the baseline row.
  const stems = [['b', 'L', asc, baseline], ['h', 'L', asc, baseline], ['k', 'L', asc, baseline], ['d', 'R', asc, baseline],
    ['m', 'L', xHeight, baseline], ['n', 'L', xHeight, baseline], ['p', 'L', xHeight, desc], ['q', 'R', xHeight, desc],
    ['u', 'L', xHeight, baseline - 1], ['u', 'R', xHeight, baseline],
    ...'BDEFHKLMNPR'.split('').map(ch => [ch, 'L', cap, baseline]), ['H', 'R', cap, baseline], ['M', 'R', cap, baseline],
    ['N', 'R', cap, baseline], ['U', 'L', cap, baseline - 1], ['U', 'R', cap, baseline - 1]];
  for (const [ch, side, from, to] of stems) {
    const xs = px.get(ch).map(p => p[0]);
    const column = side === 'L' ? Math.min(...xs) : Math.max(...xs);
    const lit = new Set(px.get(ch).filter(p => p[0] === column).map(p => p[1]));
    const gaps = [];
    for (let y = from; y <= to; y++) if (!lit.has(y)) gaps.push(y);
    assert.deepEqual(gaps, [], `${ch} ${side} stem (column ${column}): rows missing`);
  }
  // An accented letter of Latin-1 and Latin Extended-A sits on its base letter's rows: with marks
  // above it ends on the base's bottom row, with a cedilla or ogonek below it starts on the base's top
  // row (1.0.110: 63 of them a row too high). The base of i with a mark above is dotless i; j's
  // (dotless j) is not in the table; Latvian g-cedilla carries its cedilla above, as a turned comma.
  const below = new Set(['̧', '̨']);
  let checked = 0;
  for (const ch of px.keys()) {
    const [letter, ...marks] = [...ch.normalize('NFD')];
    if (!marks.length || !/^[A-Za-z]$/.test(letter) || !marks.every(m => /\p{Mn}/u.test(m)) || letter === 'j' || ch === 'ģ') continue;
    if (marks.every(m => below.has(m))) {
      assert.equal(topRow(ch), topRow(letter), `${ch} top row (base ${letter})`);
    } else {
      assert.ok(marks.every(m => !below.has(m)), ch);
      const base = letter === 'i' ? 'ı' : letter;
      assert.equal(bottomRow(ch), bottomRow(base), `${ch} bottom row (base ${base})`);
    }
    checked++;
  }
  assert.equal(checked, 159);
});

test('proportional fonts draw each glyph from its table at its own advance, and pad tables to the pixel', () => {
  const nl = String.fromCharCode(10);
  // 'H' of Helvetica 17 lands pixel for pixel where its BDF box says: offsets from the pen position on
  // the baseline (row 4 + ascent); the 'i' after it starts one advance on.
  const entry = code => propExports.HELVETICA_17.glyphs.split(';').find(e => parseInt(e.split(':')[0], 16) === code).split(':')[1].split(',');
  const [adv, w, h, xo, yo, rows] = entry(0x48);
  const tiles = renderFineText('Hi', 'helv17', { left: '', right: '' });
  const { textX } = fineExports.fineLayout('helv17');
  const top = 4 + propExports.HELVETICA_17.ascent - Number(yo) - Number(h);
  const bytes = Math.ceil(Number(w) / 8);
  let lit = 0;
  for (let r = 0; r < Number(h); r++) {
    const bits = parseInt(rows.slice(r * 2 * bytes, (r + 1) * 2 * bytes), 16);
    for (let x = 0; x < Number(w); x++) {
      const want = ((bits >>> (8 * bytes - 1 - x)) & 1) === 1;
      assert.equal(tilePixel(tiles, textX + Number(xo) + x, top + r) > 0, want, `H row ${r} column ${x}`);
      if (want) lit++;
    }
  }
  assert.ok(lit > 20);
  assert.equal(fineExports.fineCells('Hi', 'helv17'), Number(adv) + Number(entry(0x69)[0]));
  assert.equal(fineExports.fineMeasure('helv17')('Hi'), fineExports.fineCells('Hi', 'helv17'));
  // A wide character is the shared 12 px CJK glyph and 1 px of space; box drawing and Braille take a
  // figure's width so they join up.
  assert.equal(fineExports.cellWidth('日', 'helv17'), 13);
  assert.equal(fineExports.cellWidth('─', 'helv17'), fineExports.cellWidth('0', 'helv17'));
  // Blank exactly n px: spaces, then hair spaces (1 px each, drawn as nothing).
  for (const n of [0, 1, 4, 5, 13, 40]) assert.equal(fineExports.fineCells(fineExports.fineBlank(n, 'helv17'), 'helv17'), n);
  assert.equal(fineExports.fineBlank(3, 'terminus'), '   ');
  // A Markdown table lines up to the pixel: every '|' of every row at the same x.
  const table = ['| Font | Line | Note |', '|---|---:|:--:|', '| Helvetica 17 | 18 | sans |', '| Galmuri14 | 21 | wide W |'].join(nl);
  for (const font of ['helv17', 'galmuri14', 'cronyx17', 'mssans20', 'sony16', 'roboto14', 'blex14', 'terminus']) {
    const aligned = fineExports.alignMarkdownTables(table, font).split(nl);
    const bars = row => { const xs = []; let x = 0; for (const ch of row) { if (ch === '|') xs.push(x); x += fineExports.cellWidth(ch, font); } return xs.join(','); };
    assert.equal(new Set(aligned.map(bars)).size, 1, `${font}: ${aligned.map(bars).join(' / ')}`);
  }
  // Left bar: the '/' of your turn gives way to the bar and to blank as wide as the '/', so the text
  // after it stays where it was.
  const page = { text: '/ Hello there', userTurns: [1] };
  const plain = fineExports.renderFineScreen(page, 'helv17', { left: '', right: '' }, 15, 'none');
  const bar = fineExports.renderFineScreen(page, 'helv17', { left: '', right: '' }, 15, 'bar');
  const slash = fineExports.fineCells('/', 'helv17');
  for (let y = 4; y < 4 + 18; y++) for (let x = textX + slash; x < 300; x++) assert.equal(tilePixel(bar, x, y), tilePixel(plain, x, y), `x ${x} y ${y}`);
  let barInk = 0;
  for (let y = 4; y < 4 + 18; y++) for (let x = textX; x < textX + slash; x++) if (tilePixel(bar, x, y)) barInk++;
  assert.ok(barInk >= 18 * 2, 'the bar fills the marker column');
});

test('user turn background follows wrapped and indented rows across pages without affecting other pixels', async () => {
  // Halo off: this test checks every pixel of the band itself.
  const h = await moduleHarness({ storage: { 'reader-text': 'terminus', 'reader-turn-bg': 'dots2', 'reader-halo': 'off' } });
  const { rows, columns, line, textX, textWidth, statusY, dividerY } = fineExports.fineLayout('terminus');
  const text = [
    ...Array(rows - 1).fill('Earlier output'),
    '/ ' + 'M'.repeat(columns - 2) + ' continued',
    '  Another line from the user',
    '> ' + 'A'.repeat(columns - 2) + ' reply continues',
  ].join('\n');
  h.api.thread = async () => ({ text });
  await h.pick(2);
  await h.scroll('up'); // The reply opens on page 3, after the two pages containing the prompt.
  const tiles = shownTiles(h);
  const right = textX + textWidth - 1;
  const dot = (x, y) => x % 2 === 0 && y % 2 === 0 ? 17 : 0;
  for (let y = 4; y < 4 + line * 2; y++) assert.equal(tilePixel(tiles, right, y), dot(right, y));
  const promptText = text.slice(0, textExports.latestResponseStart(text) - 1);
  const secondPage = textExports.readerPages(promptText, fineExports.fineMeasure('terminus'), textWidth, rows, Infinity)[1];
  const plain = fineExports.renderFineScreen(secondPage, 'terminus',
    { left: '/Status unknown', right: '[Tap&Hold for Input] Pg2/3' }, 15, 'none');
  for (let y = 0; y < 288; y++) {
    for (let x = 0; x < 576; x++) {
      const old = tilePixel(plain, x, y);
      const inUserBand = y >= 4 && y < 4 + line * 2 && x >= textX && x <= right;
      assert.equal(tilePixel(tiles, x, y), inUserBand && old === 0 ? dot(x, y) : old, `pixel ${x},${y}`);
    }
  }
  assert.equal(tilePixel(tiles, right, dividerY), 255);
  assert.equal(tilePixel(tiles, 0, statusY), 255);
  // The first user line is the final row of the preceding page.
  const before = h.images.length;
  await h.scroll('up');
  const changed = new Map(h.images.slice(before).map(image => [image.containerName, image.imageData]));
  const earlier = tiles.map((tile, i) => changed.get(`fine-${i}`) ?? tile);
  const lastRow = 4 + (rows - 1) * line;
  const lit = y => tilePixel(earlier, right - 1, y) + tilePixel(earlier, right, y);
  assert.equal(lit(lastRow) + lit(lastRow + 1), 17);
  assert.equal(lit(4 + (rows - 2) * line) + lit(4 + (rows - 2) * line + 1), 0);
});

const BAYER4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const ditherLit = k => (x, y) => BAYER4[y & 3][x & 3] < k;
// The standard 8x8 ordered-dither matrix, written out (not derived from the app's formula).
const BAYER8 = [[0, 32, 8, 40, 2, 34, 10, 42], [48, 16, 56, 24, 50, 18, 58, 26], [12, 44, 4, 36, 14, 46, 6, 38],
  [60, 28, 52, 20, 62, 30, 54, 22], [3, 35, 11, 43, 1, 33, 9, 41], [51, 19, 59, 27, 49, 17, 57, 25],
  [15, 47, 7, 39, 13, 45, 5, 37], [63, 31, 55, 23, 61, 29, 53, 21]];
const dither64 = k => (x, y) => BAYER8[y & 7][x & 7] < k;
// 1.0.112's bands (before Eugene's 2026-11-29 "dim the background's pixels"), for the half-count test.
const scan112 = fill => (x, y) => y % 3 !== 2 && ditherLit(fill)(x, y);
const BANDS_112 = {
  ink58: ditherLit(10), ink12: ditherLit(8), ink14: ditherLit(4), lines3: (_x, y) => y % 3 === 0, lines4: (_x, y) => y % 4 === 0,
  dots3: ditherLit(5), dots14: (x, y) => y % 2 === 0 && x % 2 === (y >> 1) % 2, dots18: ditherLit(2),
  tubedim: scan112(8), tubexdim: scan112(4), tube: scan112(16),
};
// The bands from 2026-11-29: half of each, same rows, same level.
const scan = fill64 => (x, y) => y % 3 !== 2 && dither64(fill64)(x, y);
const dottedLine = pitch => (x, y) => y % pitch === 0 && x % 2 === (y / pitch) % 2;
const BANDS = {
  ink58: dither64(20), ink12: dither64(16), ink14: dither64(8), lines3: dottedLine(3), lines4: dottedLine(4),
  dots3: dither64(10), dots14: (x, y) => (x + 3 * y) % 8 === 0, dots18: dither64(4),
  tubedim: scan(16), tubexdim: scan(8), tube: scan(32),
};
const BACKGROUND_ORDER = ['none', 'dimreplies', 'ink58', 'ink12', 'ink14', 'lines3', 'lines4', 'dots3', 'dots14', 'dots18',
  'tubedim', 'tubexdim', 'tube', 'frame', 'bar', 'underline'];
const BACKGROUND_LABELS = ['None', 'Dim replies', 'Ink 5/16', 'Ink 1/4', 'Ink 1/8', 'Lines 1/6', 'Lines 1/8', 'Dots 1/6', 'Dots 1/8',
  'Dots 1/16', 'Tube 1/4', 'Tube 1/8', 'Tube 1/2', '1px frame', 'Left bar', 'Underline'];

// Eugene, 2026-11-29: "make dim replies the default and place it second after none."
test('Backgrounds: None, then Dim replies, the default; a saved choice stays on its option', () => {
  assert.deepEqual([...fineExports.TURN_BACKGROUNDS], BACKGROUND_ORDER);
  assert.equal(fineExports.DEFAULT_TURN_BACKGROUND, 'dimreplies');
  assert.deepEqual([...fineExports.TURN_BACKGROUNDS.map(fineExports.turnBackgroundLabel)], BACKGROUND_LABELS);
  // Every 1.0.112 id parses to itself (now drawn at half); older renamed ids keep their mapping.
  for (const id of BACKGROUND_ORDER) assert.equal(fineExports.parseTurnBackground(id), id);
  assert.equal(fineExports.parseTurnBackground('dots2'), 'ink12');
  assert.equal(fineExports.parseTurnBackground('dots4'), 'ink14');
  assert.equal(fineExports.parseTurnBackground('tubexxdim'), 'tubexdim');
  // Nothing saved, a removed option or anything else: Dim replies.
  for (const unknown of [null, undefined, '', '1', '3', 'ink78', 'lines2', 'lines8', 'tubeturns', 'tubewide', 'nonsense'])
    assert.equal(fineExports.parseTurnBackground(unknown), 'dimreplies', String(unknown));
});

// Eugene, 2026-11-29: "can you dim the background's pixels? ie dim the lines, ink, dots, tube."
// Ink 1 is the lowest step above black, so each lit band lights half its 1.0.112 pixels instead.
test('Backgrounds: every lit band lights half its 1.0.112 pixels at Ink 1; Lines stay on their rows', () => {
  const status = { left: '', right: '' };
  const { rows, line, textX, textWidth } = fineExports.fineLayout('terminus');
  // Every row an empty turn of yours: the band alone, 570 x 264 px.
  const page = { text: Array(rows).fill('').join('\n'), userTurns: Array(rows).fill(1) };
  const top = 4, bottom = 4 + rows * line;
  for (const [option, old] of Object.entries(BANDS_112)) {
    const tiles = fineExports.renderFineScreen(page, 'terminus', status, 15, option);
    let lit = 0, was = 0;
    for (let y = top; y < bottom; y++) for (let x = textX; x < textX + textWidth; x++) {
      const v = tilePixel(tiles, x, y);
      assert.ok(v === 0 || v === 17, `${option}: only Ink 1 in the band (${x},${y} = ${v})`);
      assert.equal(v === 17, BANDS[option](x, y), `${option} ${x},${y}`);
      if (v) lit++;
      if (old(x, y)) was++;
    }
    assert.ok(Math.abs(lit / was - 0.5) <= 0.005, `${option}: ${lit} of ${was} (1.0.112) lit`);
  }
  // Lines: only their rows, about every other pixel of each, consecutive lines offset by a pixel.
  for (const [option, pitch] of [['lines3', 3], ['lines4', 4]]) {
    const tiles = fineExports.renderFineScreen(page, 'terminus', status, 15, option);
    for (let y = top; y < bottom; y++) {
      let lit = 0;
      for (let x = textX; x < textX + textWidth; x++) if (tilePixel(tiles, x, y)) lit++;
      assert.equal(lit, y % pitch === 0 ? textWidth / 2 : 0, `${option} row ${y}`);
    }
    const first = y => { for (let x = textX; ; x++) if (tilePixel(tiles, x, y)) return x; };
    const y0 = Math.ceil(top / pitch) * pitch;
    assert.equal(Math.abs(first(y0) - first(y0 + pitch)), 1, `${option}: alternate lines shifted`);
  }
});

test('Backgrounds: no two options draw the same pixels', () => {
  const status = { left: '', right: '' };
  // A row of yours with letters, a blank row of yours (the band alone), a reply.
  const page = { text: '/ MMMM HHHH\n\n> Reply here.', userTurns: [1, 1, 0] };
  for (const halo of [false, true]) {
    const seen = new Map();
    for (const option of fineExports.TURN_BACKGROUNDS) {
      const key = JSON.stringify(fineExports.renderFineScreen(page, 'terminus', status, 15, option, halo));
      assert.ok(!seen.has(key), `${option} draws the same pixels as ${seen.get(key)} (Halo ${halo})`);
      seen.set(key, option);
    }
  }
  // Over one 24 x 24 block (a period of every band) the lit bands differ pixel for pixel too.
  const bands = Object.values(BANDS).map(lit => Array.from({ length: 576 }, (_, i) => lit(i % 24, i / 24 | 0) ? 1 : 0).join(''));
  assert.equal(new Set(bands).size, bands.length);
});

test('Backgrounds menu: Compare backgrounds draws each band in its row, Dim replies by default, page choices save', async () => {
  const { line, textX, textWidth } = fineExports.fineLayout('terminus');
  const right = textX + textWidth - 1;
  const text = '/ Check this.\n> Checked.';
  // A value saved by a removed option (Ink 3) opens on the default, Dim replies: your row at full
  // ink, the reply's letters at step 8, no band.
  const h = await moduleHarness({ storage: { 'reader-text': 'terminus', 'reader-turn-bg': '3' } });
  h.api.thread = async () => ({ text });
  await h.pick(2);
  const reader = sentFineTiles(h);
  assert.equal(JSON.stringify(reader.map(tile => tile.includes(17))), JSON.stringify([false, false, false, false]), 'no band');
  assert.ok(reader[0].includes(136), 'the reply is dimmed');
  await h.scroll('up'); // Choose the background while viewing the prompt that uses it.
  // Background opens Compare backgrounds directly: row 0 the Halo switch, then one row per option.
  await h.menu(1109);
  const comparison = sentFineTiles(h);
  const row = i => 4 + (i + 1) * (line + fineExports.backgroundGap('terminus'));
  // The last 8 columns of the sample (one period of the 8x8 dither).
  const columns = Array.from({ length: 8 }, (_, i) => right - 7 + i);
  const lit = (i, test) => Array.from({ length: line }, (_, r) => row(i) + r)
    .every(y => columns.every(x => tilePixel(comparison, x, y) === (test(x, y) ? 17 : 0)));
  const options = fineExports.TURN_BACKGROUNDS;
  assert.ok(lit(options.indexOf('none'), () => false), 'None');
  assert.ok(lit(options.indexOf('dimreplies'), () => false), 'Dim replies');
  for (const [option, test] of Object.entries(BANDS)) assert.ok(lit(options.indexOf(option), test), option);
  // 1px frame at Ink 2: the right edge lit on every row of the turn, inside empty.
  const frameRow = options.indexOf('frame');
  assert.ok(Array.from({ length: line }, (_, r) => tilePixel(comparison, right, row(frameRow) + r) === 34).every(Boolean), '1px frame');
  assert.equal(tilePixel(comparison, right - 1, row(frameRow) + 1), 0);
  const count = options.length + 1;
  // Every font shows the comparison in itself, except the proportional ones (16-24 px lines are too
  // tall for 17 rows), which show it in UW ttyp0 8x15.
  for (const font of fineExports.FINE_FONTS) {
    const used = fineExports.backgroundComparisonFont(font);
    assert.equal(used, fineExports.isProportional(font) ? 'ttyp15' : font, font);
    const { line: fontLine } = fineExports.fineLayout(used);
    assert.ok(4 + count * (fontLine + fineExports.backgroundGap(used)) + 8 + fontLine <= 287, font);
  }
  await h.back();
  // Choose Tube 1/2 on the page: from Dim replies down to it, then click.
  await h.menu(1109);
  for (let i = options.indexOf('dimreplies'); i < options.indexOf('tube'); i++) await h.scroll('down');
  await h.tap();
  assert.equal(h.storage.get('reader-turn-bg'), 'tube');
  const tube = sentFineTiles(h);
  // Row 4 is lit at half: one of each two pixels; row 5 is a scanline.
  assert.equal(tilePixel(tube, right - 1, 4) + tilePixel(tube, right, 4), 17);
  assert.equal(tilePixel(tube, right - 1, 5) + tilePixel(tube, right, 5), 0);
  assert.equal(tilePixel(tube, 0, 5), 153); // the whole screen is scanned: frame at step 9 on y = 5
  assert.equal(tilePixel(tube, 0, 4), 255);
  // The faint background stays dark at Extra dimming 14.
  const dim = await moduleHarness({ storage: { 'reader-text': 'terminus', 'reader-ink': '1', 'reader-turn-bg': 'ink58' } });
  dim.api.thread = async () => ({ text });
  await dim.pick(2);
  await dim.scroll('up');
  for (const y of [4, 5]) for (const x of columns) assert.equal(tilePixel(shownTiles(dim), x, y), 0);
});

test('terminal-style backgrounds: left bar, underline and dim replies light nothing behind the letters', () => {
  const status = { left: '', right: '' };
  const { textX, line, cell } = fineExports.fineLayout('terminus');
  const at = (tiles, x, y) => tilePixel(tiles, x, y);
  // Left bar: cell width - 2 (4px in Terminus) at Ink 5 in the first column of your rows, where the '/' was.
  const bar = fineExports.renderFineScreen({ text: '/ MMMM\n  more', userTurns: [1, 1] }, 'terminus', status, 15, 'bar');
  for (let y = 4; y < 4 + 2 * line; y++) {
    for (let x = textX + 1; x <= textX + 4; x++) assert.equal(at(bar, x, y), 85, `bar ${x},${y}`);
    for (const x of [textX, textX + cell - 1]) assert.equal(at(bar, x, y), 0, `no slash at ${x},${y}`);
  }
  // Underline: 1px at Ink 4 under the letters of your row, nothing past them.
  const under = fineExports.renderFineScreen({ text: '/ MMMM', userTurns: [1] }, 'terminus', status, 15, 'underline');
  const y = 4 + line - 1;
  for (let x = textX; x < textX + 6 * cell; x++) assert.ok([68, 255].includes(at(under, x, y)), `underline ${x}`);
  assert.equal(at(under, textX + 6 * cell, y), 0);
  // Dim replies: your row at full ink, the reply's letters at step 8 (55 % of 15, rounded).
  const page = { text: '/ MMMM\n> MMMM', userTurns: [1, 0] };
  const plain = fineExports.renderFineScreen(page, 'terminus', status, 15, 'none');
  const dim = fineExports.renderFineScreen(page, 'terminus', status, 15, 'dimreplies');
  for (let y = 4; y < 4 + 2 * line; y++) for (let x = textX; x < textX + 6 * cell; x++) {
    if (at(plain, x, y) !== 255) { assert.equal(at(dim, x, y), 0); continue; }
    assert.equal(at(dim, x, y), y < 4 + line ? 255 : 136, `${x},${y}`);
  }
});

test('the comparison pages choose directly: swipe moves the mark, click uses it, double-click leaves it unchanged', async () => {
  const h = await moduleHarness({ storage: { 'reader-text': 'terminus' } });
  h.api.thread = async () => ({ text: '/ Check this.\n> Checked.' });
  await h.pick(2);
  await h.menu(1109);
  const options = fineExports.TURN_BACKGROUNDS;
  // Rows: 0 Halo, then the options. Opens on Dim replies; down three times, up once: two rows down.
  await h.scroll('down');
  await h.scroll('down');
  await h.scroll('down');
  await h.scroll('up');
  const expected = options.indexOf('dimreplies') + 1 + 2;
  // Only changed tiles are sent again: the newest copy of each tile is what the glasses show.
  const shown = [0, 1, 2, 3].map(i => h.images.findLast(image => image.containerName === `fine-${i}`).imageData);
  assert.equal(JSON.stringify(shown), JSON.stringify(fineExports.renderBackgroundComparison('terminus', 15, true, expected)));
  await h.tap();
  assert.equal(h.storage.get('reader-turn-bg'), options[expected - 1]);
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'fine-input'), 'back in the reader');
  // Fonts: a click uses the marked font; a double-click changes nothing.
  await h.menu(1101);
  await h.scroll('down');
  await h.back();
  assert.equal(h.storage.get('reader-text'), 'terminus');
  await h.menu(1101);
  await h.scroll('down');
  await h.tap();
  assert.equal(h.storage.get('reader-text'), fineExports.FONTS_BY_SIZE[fineExports.FONTS_BY_SIZE.indexOf('terminus') + 1]);
});

test('Halo keeps the background dark within 2 px of every letter, is on by default, and is a saved toggle', async () => {
  const status = { left: '', right: '' };
  const { textX, line, textWidth } = fineExports.fineLayout('terminus');
  const page = { text: '/ MMMM HHHH', userTurns: [1] };
  assert.equal(fineExports.HALO_RADIUS, 2); // Eugene, 1.0.84: "make it stronger still" (was 1 px)
  // Lit background pixels with a letter pixel within `radius` (square neighbourhood).
  const near = (tiles, radius) => {
    let count = 0;
    for (let y = 4; y < 4 + line; y++) for (let x = textX; x < textX + textWidth; x++) {
      if (tilePixel(tiles, x, y) !== 17) continue;
      for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) if ((dx || dy) && tilePixel(tiles, x + dx, y + dy) === 255) count++;
    }
    return count;
  };
  const plain = fineExports.renderFineScreen(page, 'terminus', status, 15, 'ink12');
  assert.ok(near(plain, 1) > 0);
  const halo = fineExports.renderFineScreen(page, 'terminus', status, 15, 'ink12', true);
  assert.equal(near(halo, 2), 0, 'nothing lit within 2 px of a letter');
  assert.ok(near(plain, 2) > near(plain, 1), 'the 2 px halo clears more than the 1 px one did');
  assert.ok([0, 1, 2, 3].some(dx => tilePixel(halo, textX + textWidth - 2 - dx, 4) === 17), 'the band away from the letters stays');
  // Nothing saved: the reader draws with Halo. A value saved by 1.0.79-1.0.83 under the old key is ignored.
  const h = await moduleHarness({ storage: { 'reader-text': 'terminus', 'reader-turn-bg': 'lines3', 'reader-turn-halo': 'off' } });
  h.api.thread = async () => ({ text: '/ Check this.\n> Checked.' });
  await h.pick(2);
  await h.scroll('up');
  const reader = shownTiles(h);
  assert.ok(near(reader, 1) === 0 && near(reader, 2) === 0, 'the reader opens with Halo on');
  assert.ok(reader.flat().includes(17), 'the Lines 1/6 band is still drawn');
  // Row 0 of Compare backgrounds: a click toggles Halo (here off), saves it and redraws the page in place.
  await h.menu(1109);
  for (let i = 0; i < fineExports.TURN_BACKGROUNDS.indexOf('lines3') + 1; i++) await h.scroll('up');
  await h.tap();
  assert.equal(h.storage.get('reader-halo'), 'off');
  const shown = [0, 1, 2, 3].map(i => h.images.findLast(image => image.containerName === `fine-${i}`).imageData);
  assert.equal(JSON.stringify(shown), JSON.stringify(fineExports.renderBackgroundComparison('terminus', 15, false, 0)));
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'fine-input'), 'still on the page');
  // Saved off: the next start keeps it off.
  const off = await moduleHarness({ storage: { 'reader-text': 'terminus', 'reader-halo': 'off' } });
  off.api.thread = async () => ({ text: '/ Check this.\n> Checked.' });
  await off.pick(2);
  await off.menu(1109);
  assert.equal(JSON.stringify(sentFineTiles(off)), JSON.stringify(fineExports.renderBackgroundComparison('terminus', 15, false,
    fineExports.TURN_BACKGROUNDS.indexOf('dimreplies') + 1)));
});

test('every Background label fits the glasses menu, and Tube dim scans only your turns', () => {
  for (const option of fineExports.TURN_BACKGROUNDS) {
    const label = `Background: ${fineExports.turnBackgroundLabel(option)}`;
    assert.ok(listExports.glassWidth(label) <= 210, label);
  }
  const page = { text: '/ MMMM', userTurns: [1] };
  const status = { left: '', right: '' };
  const { textX, line } = fineExports.fineLayout('terminus');
  const plain = fineExports.renderFineScreen(page, 'terminus', status, 15, 'none');
  const tiles = fineExports.renderFineScreen(page, 'terminus', status, 15, 'tubedim');
  for (let y = 4; y < 4 + line; y++) for (let x = textX; x < textX + 36; x++) {
    if (tilePixel(plain, x, y) === 255) assert.equal(tilePixel(tiles, x, y), y % 3 === 2 ? 153 : 255, `${x},${y}`);
  }
  assert.equal(tilePixel(tiles, 0, 5), 255, 'Tube dim leaves the screen frame alone');
});

test('1px frame joins consecutive messages of yours, across blank rows, into one frame', () => {
  const { line, textX, textWidth } = fineExports.fineLayout('terminus');
  const right = textX + textWidth - 1, x = right - 3;
  const status = { left: '', right: '' };
  const edges = (page, rows) => {
    const tiles = fineExports.renderFineScreen(page, 'terminus', status, 15, 'frame');
    return Array.from({ length: rows }, (_, r) => ({
      side: tilePixel(tiles, right, 4 + r * line + 1) === 34,
      top: tilePixel(tiles, x, 4 + r * line) === 34,
      bottom: tilePixel(tiles, x, 4 + r * line + line - 1) === 34,
    }));
  };
  // Chat: two messages of yours in a row, then a reply.
  const chat = edges({ text: '/ One.\n/ Two.\n> Reply.', userTurns: [1, 2, 0] }, 3);
  assert.deepEqual(chat, [{ side: true, top: true, bottom: false }, { side: true, top: false, bottom: true },
    { side: false, top: false, bottom: false }]);
  // Coding: a blank row between two of your messages stays inside the frame; a blank row before the
  // reply does not.
  const coding = edges({ text: '/ One.\n\n/ Two.\n\n> Reply.', userTurns: [1, 0, 2, 0, 0] }, 5);
  assert.deepEqual(coding.map(r => r.side), [true, true, true, false, false]);
  assert.deepEqual(coding.map(r => r.top), [true, false, false, false, false]);
  assert.deepEqual(coding.map(r => r.bottom), [false, false, true, false, false]);
});

test('scanlines dim lit text pixels on every third row and never drop them below Ink 1', () => {
  const page = { text: '/ MMMM', userTurns: [1] };
  const status = { left: '', right: '' };
  const plain = fineExports.renderFineScreen(page, 'terminus', status, 15, 'none');
  const turns = fineExports.renderFineScreen(page, 'terminus', status, 15, 'tubedim');
  const { textX, line } = fineExports.fineLayout('terminus');
  let dimmed = 0;
  for (let y = 4; y < 4 + line; y++) {
    for (let x = textX; x < textX + 6 * 6; x++) {
      if (tilePixel(plain, x, y) !== 255) continue;
      const expected = y % 3 === 2 ? 153 : 255;
      assert.equal(tilePixel(turns, x, y), expected, `pixel ${x},${y}`);
      if (expected === 153) dimmed++;
    }
  }
  assert.ok(dimmed > 0);
  const faint = fineExports.renderFineScreen(page, 'terminus', status, 2, 'tube');
  for (let y = 4; y < 4 + line; y++) for (let x = textX; x < textX + 36; x++) {
    if (tilePixel(plain, x, y) === 255) assert.ok(tilePixel(faint, x, y) >= 17, `pixel ${x},${y}`);
  }
});

test('reader ink follows the panel steps 1 through 15', () => {
  assert.equal(fineExports.parseInk(''), 15);
  assert.equal(fineExports.parseInk('0'), 15);
  assert.equal(fineExports.parseInk('8'), 8);
  assert.equal(fineExports.parseInk('16'), 15);
  assert.equal(fineExports.inkByte(15), 255);
  assert.equal(fineExports.inkByte(8), 136);
  assert.equal(fineExports.inkByte(0), 0);
  assert.equal(fineExports.nativeTextColor(15), 4);
  assert.equal(fineExports.nativeTextColor(12), 4);
  assert.equal(fineExports.nativeTextColor(8), 3);
  assert.equal(fineExports.nativeTextColor(1), 1);
  assert.equal(fineExports.nativeTextColor(0), 0);
  const full = renderFineText('M', 'gohu', { left: '', right: '' }, 15)[0];
  const dim = renderFineText('M', 'gohu', { left: '', right: '' }, 8)[0];
  let ink = 0;
  for (let i = 0; i < full.length; i++) {
    if (full[i] === 0) assert.equal(dim[i], 0);
    else { assert.equal(full[i], 255); assert.equal(dim[i], 136); ink++; }
  }
  assert.ok(ink > 8);
});

test('tile modes sweep a scanner light where native text shows the Braille spinner', () => {
  const heads = Array.from({ length: 15 }, (_, f) => fineExports.scannerLevels(f).indexOf(255));
  // Sweeps 0..7 and back, one segment per frame.
  assert.equal(JSON.stringify(heads), JSON.stringify([0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 0]));
  // A fading tail follows the light: right-moving at frame 3, left-moving at frame 10.
  assert.equal(JSON.stringify(fineExports.scannerLevels(3)), JSON.stringify([64, 112, 176, 255, 0, 0, 0, 0]));
  assert.equal(JSON.stringify(fineExports.scannerLevels(10)), JSON.stringify([0, 0, 0, 0, 255, 176, 112, 64]));
  // Two frames differ only in the bottom-left tile, where the status row starts.
  const frame = n => renderFineText('Line', 'terminus', { model: 'Opus5.5', scanner: n, left: 'Thinking...', right: 'Pg1/1' });
  const a = frame(0), b = frame(1);
  assert.equal(JSON.stringify([0, 1, 2, 3].map(i => JSON.stringify(a[i]) === JSON.stringify(b[i]))), JSON.stringify([true, true, false, true]));
});

test('small-text modes pad Markdown tables so columns line up in monospace', () => {
  const nl = String.fromCharCode(10);
  const input = ['> Here:', '  | Mode | Cols | Chars/page |', '  |:--|--:|:-:|', '  | native | ~55 | ~500 |', '  | pixel | 93 | ~1860 |', '  Done.'].join(nl);
  assert.equal(fineExports.alignMarkdownTables(input), ['> Here:',
    '  | Mode   | Cols | Chars/page |',
    '  | ------ | ---- | ---------- |',
    '  | native |  ~55 |    ~500    |',
    '  | pixel  |   93 |   ~1860    |',
    '  Done.'].join(nl));
  // Pipe text without a rule row is not a table and stays as written.
  assert.equal(fineExports.alignMarkdownTables('> a | b |' + nl + '  | x |'), '> a | b |' + nl + '  | x |');
});

test('Filter by Agent pages past ten rows with visible more-below and more-above cues', async () => {
  const h = await harness();
  const agents = ['codex', 'claude', 'cursor', 'opencode2', 'pi', 'openclaude', 'gemini', 'aider', 'goose', 'amp'];
  h.api.threads = async () => agents.map((agent, i) => ({ handle: `t${i}`, title: agent, agent }));
  await h.pick(0);
  const rows = () => h.pages.at(-1).textObject.find(c => c.containerName === 'body').content.split(String.fromCharCode(10)).map(r => r.replace(/^[> ] /, '').trim());
  // The Sessions toggle, then Hermes + All + ten agents = twelve rows: eight on page one, then the cue.
  assert.equal(rows().length, 10);
  assert.deepEqual(rows().slice(0, 3), ['Sessions: [All] Orca Panes Unattached', 'All agents ✓', 'Claude']);
  assert.equal(rows().at(-1), 'v more below');
  // Swipe down past the last agent (the cue row is skipped): page two, on its first agent.
  for (let i = 0; i < 8; i++) await h.scroll('down');
  assert.deepEqual(rows().slice(0, 2), ['Sessions: [All] Orca Panes Unattached', '^ more above']);
  assert.ok(rows().some(r => /amp/i.test(r)));
  assert.equal(rows().at(-1), 'Hermes Agent');
  assert.match(h.pages.at(-1).textObject.find(c => c.containerName === 'body').content.split(String.fromCharCode(10))[2], /^> /);
  // Swipe up past the first agent (the cue skipped) to the toggle, then once more: back to page one.
  await h.scroll('up'); await h.scroll('up');
  assert.deepEqual(rows().slice(0, 2), ['Sessions: [All] Orca Panes Unattached', 'All agents ✓']);
});

test('wrapped rows hang under the text after the / and > markers', () => {
  const nl = String.fromCharCode(10);
  const mono = t => [...t].length * 6;
  const text = ['/ blah blah blah blah blah blah', '> blah blah blah blah blah blah', '  blah blah blah blah blah blah', 'plain blah blah blah blah blah'].join(nl);
  const rows = readerPageText(text, mono, 6 * 18, 20)[0].split(nl);
  assert.deepEqual([...rows], [
    '/ blah blah blah', '  blah blah blah',
    '> blah blah blah', '  blah blah blah',
    '  blah blah blah', '  blah blah blah',
    'plain blah blah', 'blah blah blah']);
  // Proportional native text: the indent is the run of spaces closest in width to '> '.
  const native = t => [...t].reduce((n, c) => n + (c === ' ' ? 5 : c === '>' ? 12 : 10), 0);
  const second = readerPageText('> ' + 'word '.repeat(20), native, 120, 20)[0].split(nl)[1];
  assert.match(second, /^ {3}\S/);
});

test('wrapped list items hang under the item text', () => {
  const nl = String.fromCharCode(10);
  const mono = t => [...t].length * 6;
  const rows = readerPageText(['  - blah blah blah blah blah', '> 12. blah blah blah blah blah'].join(nl), mono, 6 * 18, 20)[0].split(nl);
  assert.deepEqual([...rows], ['  - blah blah blah', '    blah blah', '> 12. blah blah', '      blah blah', '      blah']);
});

test('switching the phone language to Japanese redraws glasses labels and keeps the status row fitting', async () => {
  const h = await harness();
  const select = h.elements.get('lang');
  select.value = 'ja';
  await select.listeners.change();
  await h.flush();
  try {
    // Session list: contextual menu and filter rows are redrawn in Japanese.
    assert.deepEqual([...h.pages.at(-1).menuObject.menuItems].map(i => i.itemName), ['セッションを更新', '新規セッション', '使用量', '書体: 標準 ~10x27', '追加減光: オフ', 'キーと音声コマンド']);
    assert.match(menuItems(h)[0], /^エージェントで絞り込み/);
    // Reader: Japanese status word, hint and page counter share the one status row.
    await h.pick(2);
    const page = h.pages.at(-1);
    assert.equal(page.textObject.find(c => c.containerName === 'voice').content, '/状態不明');
    const hint = page.textObject.find(c => c.containerName === 'hint').content.trim();
    assert.match(hint, /^\[長押しで入力\] P1\/1$/);
    assert.ok(listExports.glassWidth(hint) <= 280 - 6);
    assert.equal(JSON.stringify(page.menuObject.menuItems.map(i => i.itemName)), JSON.stringify(['書体: 標準 ~10x27', '背景: 返信を暗く', '追加減光: オフ', 'キーと音声コマンド']));
    assert.equal(statusExports.readerStatus('waiting'), '/入力待ち');
    assert.match(statusExports.readerStatus('working', 0, 5000), /思考中\.$/);
    // The hint still shrinks step by step when the row is crowded.
    assert.equal(hintExports.statusRight(null, false, 'P7/8', t => new TextEncoder().encode(t).length <= 10), '[T&H] P7/8');
    assert.equal(hintExports.statusRight(null, true, 'P1/2'), '[クリック:選択] P1/2');
    assert.equal(usageResetExports.resetModeLabel('absolute'), '残り時間');
    // 2026-11-30: 'フォント: ' became '書体: ' so every font name fits with kana measured as wide
    // characters (tests/ui-languages.test.mjs measures every language's menu rows that way).
    for (const f of fineExports.FINE_FONTS) assert.ok(listExports.glassWidth(`書体: ${fineExports.fineMenuLabel(f)}`) <= 210, fineExports.fineMenuLabel(f));
    for (const item of page.menuObject.menuItems) assert.ok(new TextEncoder().encode(item.itemName).length <= 32, item.itemName);
  } finally { select.value = 'en'; await select.listeners.change(); await h.flush(); }
  assert.equal(statusExports.readerStatus('waiting'), '/Waiting');
});

test('Japanese draws from the shared CJK table in every small font', () => {
  // あ (U+3042) and 漢 are in the 12x12 table: two cells, real pixels, no canvas fallback.
  for (const font of fineExports.FINE_FONTS) {
    const tiles = renderFineText('あ漢', font, { left: '', right: '' });
    const lit = tiles.reduce((n, tile) => n + tile.filter(v => v > 0).length, 0);
    const blank = renderFineText('', font, { left: '', right: '' }).reduce((n, tile) => n + tile.filter(v => v > 0).length, 0);
    assert.ok(lit - blank > 40, `${font}: ${lit - blank} glyph pixels`);
  }
  assert.equal(fineExports.fineCells('日本語abc'), 9);
});

// 2026-11-27: in Scientifica 5x11 two cells are 10 px, narrower than the 12 px CJK glyph, so a
// wide character takes three cells there; wrapping, table padding and drawing agree.
test('Scientifica gives CJK three cells so the glyphs do not overlap', () => {
  assert.equal(fineExports.fineCells('日本語abc', 'scientifica'), 12);
  assert.equal(fineExports.fineCells('日本語abc', 'terminus'), 9);
  assert.equal(fineExports.fineMeasure('scientifica')('呢個'), 30);
  const nl = String.fromCharCode(10);
  const table = fineExports.alignMarkdownTables(['  | 名 | x |', '  |---|---|', '  | 呢個 | y |'].join(nl), 'scientifica').split(nl);
  // Header cell '名' (3 cells) is padded to the width of '呢個' (6 cells).
  assert.equal(table[0], '  | 名    | x   |');
  const lit = tiles => tiles.reduce((n, tile) => n + tile.filter(v => v > 0).length, 0);
  const status = { left: '', right: '' };
  // Two characters drawn side by side light the sum of each alone: no stroke lands on the other.
  const both = lit(renderFineText('呢個', 'scientifica', status)), blank = lit(renderFineText('', 'scientifica', status));
  const one = lit(renderFineText('呢', 'scientifica', status)) - blank, two = lit(renderFineText('個', 'scientifica', status)) - blank;
  assert.equal(both - blank, one + two);
});

test('Cantonese uses the shared CJK table and 㩒 draws the same glyph as 撳', () => {
  const glyphs = new Map(glyphExports.CJK_12.glyphs.split(';').map(entry => entry.split(':')));
  const sample = '啲嘢唔係咁樣嘅';
  const status = { left: '', right: '' };
  const countPixels = tiles => tiles.reduce((sum, tile) => sum + tile.filter(value => value > 0).length, 0);
  assert.equal(fineExports.fineCells(sample), 14);
  for (const ch of sample) assert.match(glyphs.get(ch.codePointAt(0).toString(16)), /[1-9a-f]/);
  assert.equal(glyphs.get('3a52'), glyphs.get('64b3'));
  // The renderer VM has no document, so a canvas fallback would throw.
  for (const font of fineExports.FINE_FONTS) {
    assert.ok(countPixels(renderFineText(sample, font, status)) > countPixels(renderFineText('', font, status)) + 100, font);
    assert.deepEqual(renderFineText('㩒', font, status), renderFineText('撳', font, status), font);
  }
});

// ---- Korean and Simplified Chinese in the shared CJK table (2026-11-30). The character sets come
// from Node's WHATWG decoders (full ICU), independent of the Python build script. ----
const decodeOne = (encoding, bytes) => new TextDecoder(encoding).decode(new Uint8Array(bytes));
const legacyCodes = (encoding, firstRow, lastRow, keep = s => [...s].length === 1 && s !== '\ufffd') => {
  const codes = new Set();
  for (let row = firstRow; row <= lastRow; row++) for (let cell = 0xa1; cell <= 0xfe; cell++) {
    const s = decodeOne(encoding, [row, cell]);
    if (keep(s)) codes.add(s.codePointAt(0));
  }
  return codes;
};
// KS X 1001 Hangul syllables: EUC-KR rows 0xB0-0xC8. GB2312 Hanzi: rows 0xB0-0xF7 (the WHATWG
// 'gb2312' label is GBK, which puts private-use characters in GB2312's five empty cells D7FA-D7FE,
// so keep Han only).
const KSX1001_HANGUL = legacyCodes('euc-kr', 0xb0, 0xc8);
const GB2312_HANZI = legacyCodes('gb2312', 0xb0, 0xf7, s => /^\p{Script=Han}$/u.test(s));
const HANGUL_COMPAT_JAMO = new Set(Array.from({ length: 0x318e - 0x3131 + 1 }, (_, i) => 0x3131 + i));
// In no variant of Fusion Pixel 12 v2026.11.10 (scripts/build-fine-fonts.py GB2312_ABSENT).
const GB2312_ABSENT = new Set([...'墚墼媵嫠彘悫桊棼橼炱瘛磙秭絷繇芪茚莜莸蓥蕹蘧衮褰襻觳躞郄銎饔髹麇黧鼗鼢鼷'].map(c => c.codePointAt(0)));

test('the CJK table holds every KS X 1001 Hangul syllable, the compatibility jamo and the GB2312 Hanzi', () => {
  const table = new Map(glyphExports.CJK_12.glyphs.split(';').map(entry => entry.split(':')).map(([hex, rows]) => [parseInt(hex, 16), rows]));
  assert.equal(KSX1001_HANGUL.size, 2350);
  assert.equal(HANGUL_COMPAT_JAMO.size, 94);
  assert.equal(GB2312_HANZI.size, 6763);
  // Code points with no ink in the table (U+3164 Hangul Filler is blank by design).
  const lacking = set => [...set].filter(code => !/[1-9a-f]/.test(table.get(code) ?? '') && code !== 0x3164);
  const none = (codes, label) => assert.equal(codes.length, 0,
    `${label}: ${codes.length} without a glyph, e.g. ${codes.slice(0, 12).map(c => String.fromCodePoint(c)).join('')}`);
  none(lacking(KSX1001_HANGUL), 'KS X 1001 Hangul');
  none(lacking(HANGUL_COMPAT_JAMO), 'Hangul Compatibility Jamo');
  assert.ok(table.has(0x3164), 'the Hangul Filler is in the table (blank)');
  // Every GB2312 Hanzi but the 36 that no variant of the release draws.
  none(lacking(GB2312_HANZI).filter(code => !GB2312_ABSENT.has(code)), 'GB2312 Hanzi');
  for (const code of GB2312_ABSENT) assert.ok(GB2312_HANZI.has(code) && !table.has(code), String.fromCodePoint(code));
  // 12 rows of 16 bits; column 11 (the last bit) stays blank so wide characters do not touch.
  for (const code of [...KSX1001_HANGUL, ...HANGUL_COMPAT_JAMO]) {
    const rows = table.get(code);
    assert.equal(rows.length, 48, String.fromCodePoint(code));
    for (let i = 0; i < 48; i += 4) assert.equal(parseInt(rows.slice(i, i + 4), 16) & 0xf, 0, String.fromCodePoint(code));
  }
});

test('every glyph of the zh_HK + Shinonome table keeps its rows', () => {
  // The table before Korean and Simplified Chinese were added (git 4f70422): 6,590 entries whose
  // ';'-joined text is 355,723 characters with this SHA-256. The added code points are the Hangul,
  // the jamo and the GB2312 Hanzi that set lacked; the Hanzi it already had are exactly those in JIS
  // X 0208 rows 0x21-0x4F, Big5 level 1 or the Cantonese list (scripts/build-fine-fonts.py).
  const before = new Set([...legacyCodes('euc-jp', 0xa1, 0xcf)]);
  for (let code = 0xa440; code <= 0xc67e; code++) {
    const s = decodeOne('big5', [code >> 8, code & 0xff]);
    if ([...s].length === 1 && s !== '\ufffd') before.add(s.codePointAt(0));
  }
  for (const ch of '嘅咗唔冇佢啲嚟喺噉乜嘢哋㗎啩嗰咁嘞唻咩囉冚揾搵睇攰餸嬲瞓啱㩒揼掟嚿嘥攞喐擘戇閂冧窿罅嚡嘈撳') before.add(ch.codePointAt(0));
  const added = code => KSX1001_HANGUL.has(code) || HANGUL_COMPAT_JAMO.has(code) || (GB2312_HANZI.has(code) && !before.has(code));
  const kept = glyphExports.CJK_12.glyphs.split(';').filter(entry => !added(parseInt(entry, 16))).join(';');
  assert.equal(kept.split(';').length, 6590);
  assert.equal(kept.length, 355723);
  assert.equal(createHash('sha256').update(kept).digest('hex'), '196d943728151d6b40aedf4bf64a01893874518cf559abc6c30c7dcbd8da4fd2');
});

test('Korean and Simplified Chinese draw in every reader font, and Hangul is wide', () => {
  const table = new Map(glyphExports.CJK_12.glyphs.split(';').map(entry => entry.split(':')));
  const korean = '내일 회의는 오후 3시예요. 늦지 마세요 ㅋㅋ';
  const chinese = '我们明天去哪里吃饭？记得带伞，天气预报说会下雨。';
  for (const ch of korean + chinese) if (ch.codePointAt(0) >= 0x2e80) assert.match(table.get(ch.codePointAt(0).toString(16)) ?? '', /[1-9a-f]/, ch);
  // Hangul takes two cells like Han (three in Scientifica 5x11, whose two cells are 10 px; the 12 px
  // glyph and 1 px in a proportional font). Compatibility jamo and the leading jamo too (U+1100-115F,
  // and U+A960-A97F, which isWide lacked before 2026-11-30).
  assert.equal(fineExports.fineCells('한국어'), 6);
  assert.equal(fineExports.fineCells('한국어', 'terminus'), 6);
  assert.equal(fineExports.fineCells('한국어', 'scientifica'), 9);
  assert.equal(fineExports.fineCells('한국어', 'galmuri14'), 39);
  assert.equal(fineExports.fineCells('ㅋㅋ', 'terminus'), 4);
  assert.equal(fineExports.cellWidth(String.fromCodePoint(0x1100)), 2);
  assert.equal(fineExports.cellWidth(String.fromCodePoint(0xa960)), 2);
  assert.equal(fineExports.fineMeasure('terminus')('한국어 abc'), (6 + 4) * 6);
  const status = { left: '', right: '' };
  const lit = tiles => tiles.reduce((n, tile) => n + tile.filter(v => v > 0).length, 0);
  // The renderer VM has no document: a character the tables lack reaches the canvas fallback and throws.
  for (const font of fineExports.FINE_FONTS) {
    const blank = lit(renderFineText('', font, status));
    for (const line of [korean, chinese]) assert.ok(lit(renderFineText(`> ${line}`, font, status)) > blank + 400, `${font}: ${line}`);
    // Side by side, two syllables light what each lights alone: each box is wide enough, nothing overlaps.
    for (const [a, b] of [['한', '국'], ['们', '说']]) {
      const one = lit(renderFineText(a, font, status)) - blank, two = lit(renderFineText(b, font, status)) - blank;
      assert.equal(lit(renderFineText(a + b, font, status)) - blank, one + two, `${font}: ${a}${b}`);
    }
  }
});

test('Japanese wraps between characters but never starts a row with closing punctuation', () => {
  const nl = String.fromCharCode(10);
  const cells = t => [...t].reduce((n, c) => n + (c.charCodeAt(0) > 0x2e80 ? 2 : 1), 0) * 6;
  // 'UTC の実行日…': before, the whole Japanese run moved to the next row.
  const rows = readerPageText('> 明細の日付を UTC の実行日と比べているため、翌日扱いになりました。', cells, 6 * 24, 20)[0].split(nl);
  assert.ok(rows.length >= 2);
  assert.ok(rows.every(row => cells(row) <= 6 * 24), rows.join('|'));
  assert.ok(cells(rows[0]) >= 6 * 22, `first row filled: ${rows[0]}`);
  assert.ok(rows.slice(1).every(row => row.startsWith('  ') && !/^\s*[、。」）ー]/.test(row)), rows.join('|'));
  // Every character kept: only the hanging indent and wrap-point spaces differ.
  assert.equal(rows.join('').replace(/\s/g, ''), '>明細の日付をUTCの実行日と比べているため、翌日扱いになりました。');
  // Latin words are still never split.
  assert.deepEqual([...readerPageText('alpha beta gamma', t => t.length * 6, 6 * 11, 20)[0].split(nl)], ['alpha beta', 'gamma']);
});

// ---- Images on the glasses (2026-11-27). Synthetic pictures only. ----
const glassImage = (level, mean = 0.2) => {
  const packed = Buffer.alloc(576 * 288 / 2, (level << 4) | level);
  return { width: 576, height: 288, data: packed.toString('base64'), mean };
};
const shownTiles = h => [0, 1, 2, 3].map(i => h.images.findLast(image => image.containerName === `fine-${i}`)?.imageData);
// The Usage page as the glasses should show it (Terminus, full ink): title, reset mode, bars.
const usageTiles = (groups, mode = 'Computer time', note = '') => fineExports.renderUsagePage(
  { title: 'Usage', reset: `Reset: ${mode}  (Click to change)`, groups, note, none: 'no data' }, 'terminus', 15);
const sameTiles = (h, tiles) => JSON.stringify(shownTiles(h)) === JSON.stringify(tiles);

test('images: views cycle Original Picture, Zoom, AI Readout; swipe moves sections then pictures; n inverts; double-click returns', async () => {
  const { fixture, messages } = mailFixture();
  messages[1].images = [{ part: '2', name: 'plan.png' }, { part: '3', name: '' }];
  const asked = [];
  fixture.image = async (account, message, ref, request = {}) => {
    const part = ref.part;
    asked.push({ part, view: request.view, region: request.region });
    if (request.view === 'read') return { text: 'Revenue 270, target 250' };
    return { ...glassImage(part === '2' ? 15 : 5, part === '2' ? 0.9 : 0.1), regions: request.view === 'zoom' ? 3 : 1, region: request.region ?? 0 };
  };
  const h = await emailHarness(fixture);
  await h.pickRow(2);
  for (let i = 0; i < 5 && !/\[Image 1: plan\.png\]/.test(container(h, 'body').content); i++) await h.scroll('down');
  assert.match(container(h, 'body').content, /\[Image 1: plan\.png\]\n\[Image 2\]/);
  await h.tap();
  assert.deepEqual(asked, [{ part: '2', view: 'fit', region: 0 }]);
  // A mostly white picture (mean 0.9) shows in negative; n shows it as it is. The caption sits at the bottom right.
  const at = (x, y) => tilePixel(shownTiles(h), x, y);
  assert.equal(at(10, 10), 0);
  await h.key('n');
  assert.equal(at(10, 10), 255);
  assert.equal(at(574, 286), 0, 'caption box, inside the frame line');
  // Click: Zoom. Swipes move through its three sections, then to the next picture.
  await h.tap();
  assert.deepEqual(asked.at(-1), { part: '2', view: 'zoom', region: 0 });
  await h.scroll('down');
  assert.deepEqual(asked.at(-1), { part: '2', view: 'zoom', region: 1 });
  await h.scroll('down');
  await h.scroll('down');
  assert.deepEqual(asked.at(-1), { part: '3', view: 'zoom', region: 0 });
  // Click: AI Readout (Outline was removed on 2026-11-28): the AI's text in the pixel font, no
  // divider, and "AI Readout 1/1" in the picture's bottom-right caption box.
  await h.tap();
  assert.deepEqual(asked.at(-1), { part: '3', view: 'read', region: 0 });
  const { textWidth, rows } = fineExports.fineLayout('terminus');
  const [page] = textExports.readerPages('Revenue 270, target 250', fineExports.fineMeasure('terminus'), textWidth, rows, Infinity);
  assert.equal(JSON.stringify(shownTiles(h)), JSON.stringify(fineExports.captionTiles(fineExports.renderTextPage(page, 'terminus', 15), 'AI Readout 1/1', 'terminus', 15)));
  // Click again: back to Original Picture.
  await h.tap();
  assert.deepEqual(asked.at(-1), { part: '3', view: 'fit', region: 0 });
  await h.back();
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'body'), 'back in the mail reader');
  // Leaving the viewer tells the bridge to stop reading the picture in the background.
  assert.equal(h.imageIdles.length, 1);
});

// ---- AI Labels (2026-11-27): the AI's reading of a chart drawn back in place, synthetic labels only ----
test('AI Labels placement: priority, tick thinning that keeps the end date, stacked notes, nothing cut', () => {
  // Copied into this realm: the module runs in its own VM context, with its own Array.
  const place = labels => [...fineExports.placeLabels(labels)].map(l => l.text);
  // A title wins over a tick it would cover; the tick is left out.
  assert.deepEqual(place([
    { text: 'Jan', role: 'x-tick', align: 'center', x: 30, y: 12 },
    { text: 'Quarterly orders', role: 'title', align: 'left', x: 10, y: 12 },
  ]), ['Quarterly orders']);
  // Two-digit ticks 8px apart collide: every other one is kept, and the last one (the full end
  // date) takes the place of the kept tick that blocks it.
  const ticks = ['10', '11', '12', '13', '14', 'Mar. 15'].map((text, i) => ({ text, role: 'x-tick', align: 'center', x: 100 + 8 * i, y: 270 }));
  ticks.at(-1).x = 150;
  assert.deepEqual(place(ticks), ['10', '12', 'Mar. 15']);
  // Two note lines 10px apart (closer than the 11px cell): the second moves, both stay.
  const notes = place([
    { text: 'Highest month', role: 'annotation', align: 'left', x: 300, y: 60 },
    { text: 'on record', role: 'annotation', align: 'left', x: 300, y: 70 },
  ]);
  assert.deepEqual(notes, ['Highest month', 'on record']);
  // An axis title 8px under the tick row steps down instead of hiding the ticks.
  const placed = fineExports.placeLabels([
    { text: '10', role: 'x-tick', align: 'center', x: 200, y: 250 },
    { text: 'Mar. 2027', role: 'axis-title', align: 'center', x: 200, y: 258 },
  ]);
  assert.deepEqual([...placed].map(l => l.text), ['Mar. 2027', '10']);
  assert.ok(placed[0].top - placed[1].top >= 11);
  // Wider than the screen: left out, never cut (a number is never shown in part).
  assert.deepEqual(place([{ text: '9'.repeat(116), role: 'title', align: 'left', x: 2, y: 20 }]), []);
  // Right-aligned labels end at x; labels stay inside the frame.
  const [right] = fineExports.placeLabels([{ text: '$120', role: 'y-tick', align: 'right', x: 575, y: 40 }]);
  assert.ok(right.left + right.width <= 574, JSON.stringify(right));
});

test('AI Labels drawing: Scientifica letters in the ink level with a 1px background halo over the picture', () => {
  const picture = new Uint8Array(576 * 288).fill(85);
  // A gridline under the label.
  for (let x = 0; x < 576; x++) picture[100 * 576 + x] = 255;
  const label = { text: 'Launch', role: 'annotation', align: 'left', x: 50, y: 100 };
  const tiles = fineExports.labelTiles(picture, [label], 255, 0);
  const at = (x, y) => tilePixel(tiles, x, y);
  const [placed] = fineExports.placeLabels([label]);
  let ink = 0, halo = 0;
  for (let y = placed.top; y < placed.top + 11; y++) for (let x = placed.left - 1; x <= placed.left + placed.width; x++) {
    if (at(x, y) === 255 && y !== 100) ink++;
    if (at(x, y) === 0) halo++;
  }
  assert.ok(ink > 10 && halo > ink, `letters ${ink}, halo ${halo}`);
  // Every letter pixel has only letter or halo pixels around it: the gridline never touches a letter.
  const glyphs = fineExports.labelTiles(new Uint8Array(576 * 288), [label], 255, 0);
  for (let y = placed.top; y < placed.top + 11; y++) for (let x = placed.left; x < placed.left + placed.width; x++) {
    if (tilePixel(glyphs, x, y) !== 255) continue;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) assert.notEqual(at(x + dx, y + dy), 85, `${x + dx},${y + dy}`);
  }
  // Far from the label, the picture is unchanged (gridline included).
  assert.deepEqual([at(400, 100), at(400, 200)], [255, 85]);
});

test('images: AI Labels comes last when the bridge offers it (Original, Zoom, AI Readout, AI Labels); a photo answered as Original Picture skips it', async () => {
  const { fixture, messages } = mailFixture();
  messages[1].images = [{ part: '2', name: 'chart.png' }, { part: '3', name: 'photo.jpg' }];
  const asked = [];
  const labels = [{ text: 'Widget orders', role: 'title', align: 'left', x: 20, y: 12 }, { text: 'Jan', role: 'x-tick', align: 'center', x: 100, y: 270 }];
  let readNothing = false;
  fixture.image = async (account, message, ref, request = {}) => {
    asked.push({ part: ref.part, view: request.view, negative: request.negative });
    const style = ref.part === '2' ? 'graphic' : 'photo';
    if (request.view === 'read') return { text: 'Widget orders' };
    // The bridge answers AI Labels on a photo with Original Picture.
    if (request.view === 'labels' && style === 'graphic') return { ...glassImage(5, 0.1), view: 'labels', style, negative: request.negative === 'on', regions: 1, region: 0,
      labels: readNothing ? [] : labels, background: 0, ink: 15 };
    if (request.view === 'labels') return { ...glassImage(5, 0.1), view: 'fit', style, negative: false, regions: 1, region: 0 };
    return { ...glassImage(5, 0.1), view: request.view, style, negative: false, regions: 1, region: 0 };
  };
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'email'], imageLabels: true }, storage: { module: 'email' }, mail: fixture });
  await h.pickRow(2);
  for (let i = 0; i < 5 && !/\[Image 1: chart\.png\]/.test(container(h, 'body').content); i++) await h.scroll('down');
  await h.tap();
  assert.deepEqual(asked.at(-1), { part: '2', view: 'fit', negative: undefined });
  // Clicks: Zoom, AI Readout, then AI Labels, drawn over the picture in Scientifica, captioned "AI Labels".
  for (const view of ['zoom', 'read', 'labels']) { await h.tap(); assert.equal(asked.at(-1).view, view); }
  assert.deepEqual(asked.at(-1), { part: '2', view: 'labels', negative: undefined });
  const screen = new Uint8Array(576 * 288).fill(85);
  const expected = fineExports.captionTiles(fineExports.labelTiles(screen, labels, 255, 0), 'AI Labels · 1/2', 'terminus', 15);
  assert.equal(JSON.stringify(shownTiles(h)), JSON.stringify(expected));
  // n asks the bridge for the negative of the labelled picture.
  await h.key('n');
  assert.deepEqual(asked.at(-1), { part: '2', view: 'labels', negative: 'on' });
  // Swipe to the photo while in AI Labels: the bridge answers with Original Picture, and the viewer
  // shows it as Original Picture.
  await h.scroll('down');
  assert.deepEqual(asked.at(-1), { part: '3', view: 'labels', negative: undefined });
  const plainTiles = [0, 1, 2, 3].map(() => new Array(288 * 144).fill(85));
  assert.equal(JSON.stringify(shownTiles(h)), JSON.stringify(fineExports.captionTiles(plainTiles, 'Original Picture · 2/2', 'terminus', 15)));
  // The photo's cycle from Original Picture: Zoom, AI Readout, back to Original Picture: no AI Labels.
  for (const view of ['zoom', 'read', 'fit', 'zoom']) { await h.tap(); assert.equal(asked.at(-1).view, view); }
  // Back on the chart, nothing read: the picture as it is and the caption says so.
  readNothing = true;
  await h.scroll('up');
  for (const view of ['read', 'labels']) { await h.tap(); assert.equal(asked.at(-1).view, view); }
  assert.equal(JSON.stringify(shownTiles(h)), JSON.stringify(fineExports.captionTiles(fineExports.labelTiles(screen, [], 255, 0), 'AI Labels: no text read · 1/2', 'terminus', 15)));
});

test('images: AI Labels for any picture with text, photo style or not; a picture the AI found no text in skips it', async () => {
  // 2026-11-28 (a newsletter in Eugene's mail): an infographic on a grey gradient is 'photo' style and had
  // no AI Labels. Now the AI's reading decides: labelCount 0 on an answer means no printed text.
  const { fixture, messages } = mailFixture();
  messages[1].images = [{ part: '2', name: 'infographic.jpg' }, { part: '3', name: 'rocket.jpg' }];
  const asked = [];
  const labels = [{ text: 'ORBITAL DATA CENTER', role: 'title', align: 'center', x: 288, y: 12 }];
  fixture.image = async (account, message, ref, request = {}) => {
    asked.push({ part: ref.part, view: request.view });
    // Picture 3's labels reading is done by its first answer and found nothing.
    const labelCount = ref.part === '3' ? 0 : undefined;
    if (request.view === 'read') return { text: 'Text', labelCount };
    if (request.view === 'labels') return { ...glassImage(5, 0.1), view: 'labels', style: 'photo', negative: false, regions: 1, region: 0, labels, background: 0, ink: 15, labelCount: 1 };
    return { ...glassImage(5, 0.1), view: request.view, style: 'photo', negative: false, regions: 1, region: 0, labelCount };
  };
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'email'], imageLabels: true }, storage: { module: 'email' }, mail: fixture });
  await h.pickRow(2);
  for (let i = 0; i < 5 && !/\[Image 1: infographic\.jpg\]/.test(container(h, 'body').content); i++) await h.scroll('down');
  await h.tap();
  // The infographic (photo style, text not yet known): Zoom, AI Readout, AI Labels, Original Picture.
  for (const view of ['zoom', 'read', 'labels', 'fit']) { await h.tap(); assert.equal(asked.at(-1).view, view); }
  // The rocket photo: its first answer says no text, so AI Labels is not in its cycle.
  await h.scroll('down');
  assert.deepEqual(asked.at(-1), { part: '3', view: 'fit' });
  for (const view of ['zoom', 'read', 'fit']) { await h.tap(); assert.equal(asked.at(-1).view, view); }
  assert.equal(asked.filter(a => a.part === '3' && a.view === 'labels').length, 0);
});

test('images: a ready answer paints once; a slow read names the engine selected by the bridge', async () => {
  const { fixture, messages } = mailFixture();
  messages[1].images = [{ part: '2', name: 'chart.png' }];
  let slow = null;
  let engine = 'local';
  let model = 'qwen3.8-vision:8b';
  let modelLabel = model;
  const readRequests = [];
  fixture.image = async (account, message, ref, request = {}) => {
    if (request.view === 'read') {
      readRequests.push([request.expectedEngine, request.expectedModel]);
      if (request.expectedEngine !== engine || request.expectedModel !== (model ?? '')) {
        return { view: 'read', engine, model, modelLabel, engineChanged: true };
      }
      return slow ?? { text: 'Widget orders', engine, model, modelLabel };
    }
    return { ...glassImage(5, 0.1), view: request.view, style: 'graphic', negative: false, regions: 1, region: 0, engine, model, modelLabel };
  };
  const h = await emailHarness(fixture);
  await h.pickRow(2);
  for (let i = 0; i < 5 && !/\[Image 1: chart\.png\]/.test(container(h, 'body').content); i++) await h.scroll('down');
  await h.tap();
  await h.tap();
  const fineWrites = () => h.images.filter(image => image.containerName.startsWith('fine-')).length;
  const { textWidth, rows } = fineExports.fineLayout('terminus');
  const page = text => textExports.readerPages(text, fineExports.fineMeasure('terminus'), textWidth, rows, Infinity)[0];
  const readout = fineExports.captionTiles(fineExports.renderTextPage(page('Widget orders'), 'terminus', 15), 'AI Readout 1/1', 'terminus', 15);
  // Prefetched (answered at once): the readout is the only paint, no "Loading" page, no note.
  let before = fineWrites();
  await h.tap();
  assert.equal(JSON.stringify(shownTiles(h)), JSON.stringify(readout));
  assert.ok(fineWrites() - before <= 4, `${fineWrites() - before} tile writes`);
  // Slow (not in 0.3 s): the note, then the readout.
  await h.tap();
  await h.tap();
  let answer;
  slow = new Promise(resolve => { answer = resolve; });
  before = fineWrites();
  await h.tap();
  assert.equal(fineWrites(), before, 'nothing painted before 0.3 s');
  await h.debounce();
  const note = fineExports.captionTiles(fineExports.renderTextPage(page('Reading the picture: qwen3.8-vision:8b · local…'), 'terminus', 15), 'AI Readout', 'terminus', 15);
  assert.equal(JSON.stringify(shownTiles(h)), JSON.stringify(note));
  answer({ text: 'Widget orders', engine, model, modelLabel });
  await h.flush();
  await h.flush();
  assert.equal(JSON.stringify(shownTiles(h)), JSON.stringify(readout));
  await h.tap();
  await h.tap();
  engine = 'claude'; // Settings changed on the bridge after the Zoom response.
  model = 'claude-opus-5-5';
  modelLabel = 'Opus 5.5';
  slow = new Promise(resolve => { answer = resolve; });
  await h.tap();
  await h.debounce();
  const cloudNote = fineExports.captionTiles(fineExports.renderTextPage(page('Reading the picture: Opus 5.5 · cloud…'), 'terminus', 15), 'AI Readout', 'terminus', 15);
  assert.deepEqual(readRequests, [['local', 'qwen3.8-vision:8b'], ['local', 'qwen3.8-vision:8b'], ['local', 'qwen3.8-vision:8b'], ['claude', model]]);
  assert.equal(JSON.stringify(shownTiles(h)), JSON.stringify(cloudNote));
  answer({ text: 'Widget orders', engine, model, modelLabel });
  await h.flush();
});

test('images: Chat photos are numbered rows and open from the page; Coding screenshots open by number', async () => {
  const { chat } = chatFixture();
  const wanted = [];
  chat.messages = async () => ({ messages: [
    { id: 'm2', own: true, from: '', date: 1, text: 'Nice' },
    { id: 'm1', own: false, from: 'Fixture sender', date: 2, text: 'Look', media: 'Photo', image: true },
  ] });
  chat.image = async (chatId, messageId, request) => { wanted.push({ chatId, messageId, view: request.view }); return glassImage(10); };
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat' }, chat });
  await h.pickRow(2);
  assert.match(container(h, 'body').content, /\[Photo 1\] Look/);
  await h.tap();
  assert.deepEqual(wanted, [{ chatId: 'fixture-0', messageId: 'm1', view: 'fit' }]);
  assert.equal(tilePixel(shownTiles(h), 10, 10), 170);
  await h.phone().setReaderInk(8);
  assert.equal(tilePixel(shownTiles(h), 10, 10), 85, 'photo pixels are scaled once and snapped to Gray4');
  await h.phone().setReaderInk(1);
  assert.equal(tilePixel(shownTiles(h), 10, 10), 34);
  assert.equal(wanted.length, 1, 'dimming the open photo reuses the decoded source');
  // Coding: an [Image N] row in the saved history.
  const c = await harness(2);
  const asked = [];
  c.api.history = async () => ({ text: '/ See this\n[Image 1]\n> Done.', source: 'claude-transcript' });
  c.api.historyImage = async (handle, n, request) => { asked.push({ handle, n, view: request.view }); return glassImage(3); };
  await c.pick(2);
  await c.scroll('up'); // The screenshot is on the preceding question's page.
  await c.tap();
  assert.deepEqual(asked, [{ handle: 'terminal-0', n: 1, view: 'fit' }]);
});

test('images: Messaging displays Ollama setup and timeout errors in AI Readout', async () => {
  const { chat } = chatFixture();
  chat.messages = async () => ({ messages: [
    { id: 'm1', own: false, from: 'Fixture sender', date: 2, text: 'Look', media: 'Photo', image: true },
  ] });
  let failure;
  chat.image = async (_chatId, _messageId, request) => {
    if (request.view === 'read') throw new Error(failure);
    return { ...glassImage(10), view: request.view, engine: 'local', model: 'fixture-vision' };
  };
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'], imageRead: true },
    storage: { module: 'chat' }, chat });
  await h.pickRow(2);
  await h.tap(); // Fit.
  const { textWidth, rows } = fineExports.fineLayout('terminus');
  for (const [code, key] of [
    ['ollama-no-vision', 'imageReadNoVision'],
    ['ollama-unavailable', 'imageReadOllamaUnavailable'],
    ['ollama-timeout', 'imageReadOllamaTimeout'],
  ]) {
    failure = code;
    await h.tap(); // Zoom.
    await h.tap(); // AI Readout.
    const [page] = textExports.readerPages(i18nExports.t(key), fineExports.fineMeasure('terminus'), textWidth, rows, Infinity);
    const expected = fineExports.captionTiles(fineExports.renderTextPage(page, 'terminus', 15), 'AI Readout', 'terminus', 15);
    assert.equal(JSON.stringify(shownTiles(h)), JSON.stringify(expected), code);
    await h.tap(); // Fit again.
  }
});

test('Compare fonts: every sample sentence starts at one x, where the glasses start Native text\'s', () => {
  // Eugene, 2026-11-28: "make the quick brown fox sentence a line on its left side so the quick all
  // lines up". Each pixel row's first ink right of its label is the Q of "Quick", at the given x.
  // Eugene, 2026-11-29: "the font names are not left aligned, make them all left aligned with
  // native": every label's ink starts where Native's does (x 14, after its 10 px '>'), and the '>'
  // of the marked row where Native's does (x 4), or left of it when the font's '>' is wider.
  // Native's sentence starts after as many spaces as put it right of every label (the app's
  // compareGap): six since the 'mono' suffix (x 173; two until 1.0.105, x 153).
  const labelX = 4 + textExports.glassTextWidth('>');
  let gap = '  ';
  while (4 + textExports.glassTextWidth(`>Native ~10x27${gap}`) < fineExports.compareSampleStart(labelX, 4)) gap += ' ';
  const sampleX = 4 + textExports.glassTextWidth(`>Native ~10x27${gap}`);
  assert.equal(textExports.glassTextWidth('>'), textExports.glassTextWidth('  '), "the '>' marker does not move the native sentence");
  assert.deepEqual([labelX, gap.length, sampleX], [fineExports.COMPARE_LABEL_X, 6, 173]);
  // 17 fonts on two pages under the Native row; the page counter shows on the back row.
  const pages = fineExports.fontComparisonPages(true);
  assert.deepEqual([...pages.flat()], [...fineExports.FONTS_BY_SIZE]);
  assert.deepEqual([...pages.map(fonts => fonts.length)], [11, 6]);
  const ink = (screen, x0, x1, y0, y1) => {
    let first = Infinity, last = -1;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (screen[y * 576 + x]) { first = Math.min(first, x); last = Math.max(last, x); }
    return [first, last];
  };
  for (const fonts of pages) for (const marked of [fonts[0], fonts.at(-1)]) {
    const tiles = fineExports.renderFontComparison(15, fineExports.FONTS_BY_SIZE.indexOf(marked), true, sampleX, labelX, 4);
    const screen = new Uint8Array(576 * 288);
    fineExports.FINE_TILES.forEach((tile, i) => {
      for (let y = 0; y < tile.height; y++) for (let x = 0; x < tile.width; x++) screen[(tile.yPosition + y) * 576 + tile.xPosition + x] = tiles[i][y * tile.width + x];
    });
    let y = 4 + fineExports.NATIVE_COMPARE_ROW;
    for (const font of fonts) {
      const { line } = fineExports.fineLayout(font);
      const { markerAt, labelAt, end } = fineExports.compareLabel(font, labelX, 4);
      // The label: its ink from x 14, ending left of the sample sentence with room for two spaces.
      const [labelFirst, labelLast] = ink(screen, labelX - 1, sampleX - 1, y, y + line);
      assert.equal(labelFirst, labelX, `${font}: label ink starts at ${labelFirst}`);
      assert.ok(labelLast < end && end + fineExports.fineCells('  ', font) * fineExports.unitOf(font) <= sampleX, `${font}: label ends at ${end}`);
      assert.ok(labelAt <= labelX, font);
      // The '>' only on the marked row: from x 4 (x 2 at the earliest), and clear of the label.
      const [markFirst, markLast] = ink(screen, 1, labelX - 1, y, y + line);
      if (font === marked) {
        assert.ok(markFirst >= 2 && markFirst <= 4 && markLast < labelX - 1, `${font}: '>' at ${markFirst}-${markLast} (drawn from ${markerAt})`);
      } else assert.equal(markLast, -1, `${font}: no '>'`);
      // The sample: its first ink exactly at Native's x (each font's Q bearing taken off).
      const [first] = ink(screen, end, 570, y, y + line);
      assert.equal(first, sampleX, `${font}: sample starts at ${first}, want ${sampleX}`);
      y += line + 2;
    }
  }
  // Native marked (row -1): the first page.
  assert.equal(JSON.stringify(fineExports.renderFontComparison(15, -1, true, sampleX, labelX, 4)),
    JSON.stringify(fineExports.renderFontComparison(15, 999, true, sampleX, labelX, 4)));
});

test('Compare fonts: Native sits as far above the first font as the fonts sit apart; the back row in Terminus 6x12 at the names\' edge', () => {
  // Eugene, 2026-11-29: "narrow [the gap] between native text and the first font in the list so that
  // the gap between the two rows is the same as the other gaps", the 'Swipe to choose ...' row and the
  // page number in Terminus 6x12 (Scientifica "looks too small"), "the 'swipe' left aligned with the
  // font names". Gaps are measured between letters: each row's name and "Quick brown fox" (the box
  // drawing fills every row's whole line); Native's letters end at y 23 in the simulator's capture.
  const labelX = 4 + textExports.glassTextWidth('>');
  const sampleX = 173;
  const pages = fineExports.fontComparisonPages(true);
  const screenOf = tiles => {
    const screen = new Uint8Array(576 * 288);
    fineExports.FINE_TILES.forEach((tile, i) => {
      for (let y = 0; y < tile.height; y++) for (let x = 0; x < tile.width; x++) screen[(tile.yPosition + y) * 576 + tile.xPosition + x] = tiles[i][y * tile.width + x];
    });
    return screen;
  };
  const rowsWithInk = (screen, x0, x1, y0, y1) => {
    const rows = [];
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (screen[y * 576 + x]) { rows.push(y); break; }
    return rows;
  };
  // Terminus's 'S' as the reader draws it, cropped to its ink: the back row must start with it.
  const sTiles = screenOf(renderFineText('S', 'terminus', { left: '', right: '' }));
  const crop = (screen, x0, y0, x1, y1) => {
    let lx = Infinity, ly = Infinity, hx = -1, hy = -1;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (screen[y * 576 + x]) { lx = Math.min(lx, x); ly = Math.min(ly, y); hx = Math.max(hx, x); hy = Math.max(hy, y); }
    const out = [];
    for (let y = ly; y <= hy; y++) { let r = ''; for (let x = lx; x <= hx; x++) r += screen[y * 576 + x] ? '#' : '.'; out.push(r); }
    return { x: lx, rows: out };
  };
  const { textX: tx } = fineExports.fineLayout('terminus');
  const terminusS = crop(sTiles, tx, 1, tx + 6, 20).rows;
  assert.equal(fineExports.COMPARE_BACK_FONT, 'terminus');
  for (const fonts of pages) {
    const screen = screenOf(fineExports.renderFontComparison(15, fineExports.FONTS_BY_SIZE.indexOf(fonts[0]), true, sampleX, labelX, 4));
    let y = 4 + fineExports.NATIVE_COMPARE_ROW;
    const letters = [];
    for (const font of fonts) {
      const { line } = fineExports.fineLayout(font);
      const right = sampleX + fineExports.fineCells('Quick brown fox', font) * fineExports.unitOf(font);
      const rows = rowsWithInk(screen, fineExports.compareLabel(font, labelX, 4).labelAt, right, y, y + line);
      letters.push([rows[0], rows.at(-1)]);
      y += line + 2;
    }
    const gaps = letters.slice(1).map(([top], i) => top - letters[i][1] - 1).sort((a, b) => a - b);
    const median = (gaps[(gaps.length - 1) >> 1] + gaps[gaps.length >> 1]) / 2;
    const nativeGap = letters[0][0] - fineExports.NATIVE_LETTER_ROWS[1] - 1;
    assert.ok(nativeGap >= gaps[0] && nativeGap <= gaps.at(-1) && Math.abs(nativeGap - median) <= 1,
      `${fonts[0]}: ${nativeGap} px under Native; between the fonts ${gaps.join(',')}`);
    // The rule, then 'Swipe to choose ...' in Terminus with its first ink at the names' x, 2 px or
    // more clear of the frame.
    const rule = y + 2;
    assert.ok(screen.slice(rule * 576 + 10, rule * 576 + 560).every(Boolean), 'rule');
    const back = crop(screen, 2, rule + 1, 60, 286);
    assert.equal(back.x, labelX, `back row starts at ${back.x}`);
    assert.deepEqual(crop(screen, labelX, rule + 1, labelX + terminusS[0].length, 286).rows, terminusS, 'Terminus S');
    // Inside the frame (its bottom line is y 287): the last ink row at most 284.
    assert.ok(rowsWithInk(screen, 2, 574, rule + 1, 287).at(-1) <= 284, 'back row clear of the frame');
  }
  assert.deepEqual([...pages.map(fonts => fonts.length)], [11, 6]);
});

test('Compare fonts has Native text as its first row, drawn by the glasses above the tiles', async () => {
  const h = await moduleHarness({ storage: { 'reader-text': 'native' } });
  h.api.thread = async () => ({ text: '/ Check this.\n> Checked.' });
  await h.pick(2);
  await h.menu(1101);
  const row = h.pages.at(-1).textObject.find(c => c.containerName === 'fine-native');
  assert.match(row.content, /^>Native ~10x27 {6}Quick/);
  assert.equal(row.zOrderIndex, 5);
  await h.scroll('down');
  assert.match(h.upgrades.findLast(u => u.containerName === 'fine-native').content, /^ {2}Native ~10x27 {6}Quick/);
  // The swipe container never gets text, so nothing on the page scrolls with a swipe.
  assert.ok(!h.upgrades.some(u => u.containerName === 'fine-input'));
  await h.scroll('up');
  await h.tap();
  assert.equal(h.storage.get('reader-text'), 'native');
});

test('mail pictures sit where the HTML shows them; unplaced ones follow the text; remote ones open by index', async () => {
  const { fixture, messages } = mailFixture();
  messages[1].text = 'Top story\n[[img:1]]\nMarkets\n[[img:0]]\nEnd';
  messages[1].images = [{ part: '2', name: 'chart.png' }, { remote: 4, name: 'Bloomberg' }, { remote: 7, name: '' }];
  const asked = [];
  fixture.image = async (account, message, ref) => { asked.push(ref); return glassImage(8); };
  const h = await emailHarness(fixture);
  await h.pickRow(2);
  let body = '';
  for (let i = 0; i < 6; i++) { body += container(h, 'body').content + '\n'; await h.scroll('down'); }
  assert.match(body, /Top story\n\[Image 1: Bloomberg\]\nMarkets\n\[Image 2: chart\.png\]\nEnd\n\[Image 3\]/);
});

test('Chat translation sits on the row under each original line, indented under its bullet', () => {
  const chat = chatModule({});
  assert.equal(chat.withEnglishLines('House B\n• 1 x 2/F 主人房換鉸\n  2. 廚房窗好緊', [null, '1 x 2/F master bedroom: replace hinge', 'Kitchen window is stiff']),
    'House B\n• 1 x 2/F 主人房換鉸\n  (1 x 2/F master bedroom: replace hinge)\n  2. 廚房窗好緊\n     (Kitchen window is stiff)');
  // A line count that does not match (the message changed) leaves the original as it is.
  assert.equal(chat.withEnglishLines('a\nb', ['x']), 'a\nb');
});

test('Usage bars: fill is proportional to the used share and the page fits every pixel font', () => {
  const page = p => ({ title: 'Usage', reset: 'Reset: Computer time  (Click to change)', note: '', none: 'no data',
    groups: [{ name: 'Codex', bars: [{ label: '5h', percent: p, reset: 'Fri 9:00 AM' }] }] });
  const lit = tiles => tiles.reduce((n, tile) => n + tile.filter(v => v === 255).length, 0);
  const empty = lit(fineExports.renderUsagePage(page(0), 'terminus', 15));
  const half = lit(fineExports.renderUsagePage(page(50), 'terminus', 15)) - empty;
  const full = lit(fineExports.renderUsagePage(page(100), 'terminus', 15)) - empty;
  assert.ok(half > 0 && full > 0);
  // The '0%'/'50%'/'100%' digits differ a little; the fill dominates.
  assert.ok(Math.abs(full / half - 2) < 0.15, `fill ratio ${full / half}`);
  for (const font of fineExports.FINE_FONTS) {
    const last = { label: 'semana', percent: 24, reset: 'sam. 12:59 PM' };
    const fullPage = { ...page(37), groups: [
      { name: 'Codex', bars: [{ label: '5h', percent: 18, reset: 'Fri 9:00 AM' }, { label: 'week', percent: 35, reset: 'Fri 9:00 AM' }] },
      { name: 'Claude', bars: [{ label: '5h', percent: 12, reset: 'Fri 9:00 AM' }, { label: 'week', percent: 28, reset: 'Fri 9:00 AM' },
        { label: 'Fable', percent: 75, reset: 'Mon 9:45 AM' }] },
      { name: 'Cursor', bars: [{ label: 'Modelos de Cursor', percent: 46, reset: 'Dec 5' },
        { label: 'Otros modelos', percent: 0, reset: 'Dec 5' }, { label: 'Monthly', percent: 24, reset: 'Dec 5' }] },
      { name: 'Antigravity · Gemini', bars: [{ label: '5h', percent: 19, reset: 'Fri 8:00 AM' }, { label: 'week', percent: 31, reset: 'Sun 9:00 AM' }] },
      { name: '  Claude + GPT', bars: [{ label: '5h', percent: 28, reset: 'Fri 9:00 AM' }, last] },
    ] };
    const draw = () => JSON.stringify(fineExports.renderUsagePage(fullPage, font, 15));
    const original = draw();
    last.reset = 'sam. 12:59 PX';
    assert.notEqual(draw(), original, `last bar and full reset must fit in ${font}`);
    fullPage.groups.splice(2, 1);
    fullPage.note = 'Unavailable: Cursor';
    const withNote = draw();
    fullPage.note = 'Unavailable: Claude';
    assert.notEqual(draw(), withNote, `note must fit in ${font}`);
  }
});

test('Chat and Email pages fill from the newest row back: the last page is full, the short page is the oldest', () => {
  const measure = text => text.length;
  const lines = Array.from({ length: 23 }, (_, i) => `${i % 2 ? '/' : '> Fixture sender:'} Short message ${i + 1}.`).join('\n');
  const forward = textExports.readerPages(lines, measure, 200, 10, Infinity);
  const back = textExports.readerPages(lines, measure, 200, 10, Infinity, 0, true);
  // The old order left 3 rows on the last page; filling back puts those 3 on the first page.
  // Array.from: plain arrays of this realm (the module runs in a vm context).
  assert.deepEqual(Array.from(forward, page => page.text.split('\n').length), [10, 10, 3]);
  assert.deepEqual(Array.from(back, page => page.text.split('\n').length), [3, 10, 10]);
  assert.match(back.at(-1).text, /Short message 23\.$/);
  assert.deepEqual([back[0].firstLine, back.at(-1).lastLine], [0, 22]);
  // Same rows, same order: only the page boundaries move.
  assert.equal(back.map(page => page.text).join('\n'), forward.map(page => page.text).join('\n'));
});

// ---- List fonts (Eugene, 2026-11-30: "the main menu also gets the same option of fonts as the
// sessions themselves, not just the Native font"; "add the font selection to the main menu's context
// menu too") ----
// The list screen the glasses show: every tile write from `from` on, each over its tile's area.
function listScreen(h, from = 0) {
  const px = new Uint8Array(576 * 288);
  for (const image of h.images.slice(from)) {
    const i = Number(/^fine-(\d)$/.exec(image.containerName ?? '')?.[1]);
    if (!(i >= 0)) continue;
    const { xPosition: x0, yPosition: y0, width, height } = fineExports.FINE_TILES[i];
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) px[(y0 + y) * 576 + x0 + x] = image.imageData[y * width + x];
  }
  return px;
}
const litIn = (px, x0, x1, y0, y1) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (px[y * 576 + x]) return true; return false; };
// The screen rows whose cursor cell has ink: where the '>' is.
function cursorRows(px, font) {
  const L = fineExports.fineListLayout(font), rows = [];
  for (let r = 0; r < L.rows; r++) if (litIn(px, L.cursorX, L.markerX, L.top + r * L.line, L.top + (r + 1) * L.line)) rows.push(r);
  return rows;
}
const tileWrites = (h, from) => h.images.slice(from).map(i => i.containerName);
const listHarness = (font, count = 25, storage = {}) => harness(count, false, 'tap', '', 0, false, '', '', '', { storage: { 'list-text': font, ...storage } });
// Spread first: the app's arrays come from its own VM realm.
const menuRows = h => [...h.pages.at(-1).menuObject.menuItems].map(i => [i.itemID, i.itemName]);

test('list font: its own saved setting, a Font row beside Extra dimming, Compare fonts on the list font', async () => {
  const h = await listHarness('terminus', 25, { 'reader-text': 'scientifica' });
  const page = h.pages.at(-1);
  // The reader's tile page: one blank container that takes the swipes, then four tiles, all drawn.
  assert.equal(page.containerTotalNum, 5);
  assert.deepEqual([...page.textObject].map(c => [c.containerName, c.isEventCapture, c.content]), [['fine-input', 1, ' ']]);
  assert.deepEqual([...page.imageObject].map(i => i.containerName), ['fine-0', 'fine-1', 'fine-2', 'fine-3']);
  assert.deepEqual([...new Set(h.images.map(i => i.containerName))].sort(), ['fine-0', 'fine-1', 'fine-2', 'fine-3']);
  assert.deepEqual(menuRows(h), [[1001, 'Refresh sessions'], [1002, 'New Session'], [1003, 'Usage'], [1004, 'Font: Terminus 6x12'], [1006, 'Extra dimming: Off'], [1099, 'Keys and voice commands']]);
  // Font opens Compare fonts; a double-click goes back to the list unchanged.
  await h.menu(1004);
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'fine-native'), 'Compare fonts');
  await h.back();
  assert.equal(h.pages.at(-1).containerTotalNum, 5);
  assert.equal(h.storage.get('list-text'), 'terminus');
  // The '>' starts on the list font (Terminus), not the reader's (Scientifica): one swipe down is GohuFont.
  await h.menu(1004);
  await h.scroll('down');
  await h.tap();
  assert.equal(h.storage.get('list-text'), 'gohu');
  assert.equal(h.storage.get('reader-text'), 'scientifica', 'the reader keeps its own font');
  assert.deepEqual(menuRows(h).at(-3), [1004, 'Font: GohuFont 6x11']);
  assert.equal(h.pages.at(-1).containerTotalNum, 5);
  // Restored at the next start.
  const again = await harness(25, false, 'tap', '', 0, false, '', '', '', { storage: Object.fromEntries(h.storage) });
  assert.deepEqual(menuRows(again).at(-3), [1004, 'Font: GohuFont 6x11']);
  // Back to Native: Compare fonts' first row. The list is the aligned native page again.
  await again.menu(1004);
  for (let i = 0; i <= fineExports.FONTS_BY_SIZE.indexOf('gohu'); i++) await again.scroll('up');
  await again.tap();
  assert.equal(again.storage.get('list-text'), 'native');
  assert.equal(again.pages.at(-1).containerTotalNum, 6);
  assert.ok(again.pages.at(-1).textObject.some(c => c.containerName === 'menu-cursor'));
  assert.deepEqual(menuRows(again).at(-3), [1004, 'Font: Native ~10x27']);
  // A saved font the app no longer offers opens in its replacement, as the reader's does.
  const removed = await listHarness('pixellari');
  assert.deepEqual(menuRows(removed).at(-3), [1004, 'Font: Helvetica 17']);
});

// The phone's Settings card (Glasses reader) has both fonts (coordinator, 2026-11-30: "make sure that
// the font selection is also available on the even app settings so that the user can select the font
// separately for menu and the reader"): Menu font saves 'list-text' and redraws an open list on the
// glasses at once; Reader font leaves the menu font alone; a glasses-side choice redraws the phone.
test('phone Menu font: saves the menu font, redraws the glasses list, leaves the reader font alone', async () => {
  const h = await harness(25, false, 'tap', '', 0, false, '', '', '', { storage: { 'reader-text': 'scientifica' } });
  const phone = h.phone();
  assert.deepEqual([phone.reader().menuFont, phone.reader().font], ['native', 'scientifica']);
  assert.equal(phone.reader().fonts[0].id, 'native', 'Native first, as Compare fonts');
  assert.equal(h.pages.at(-1).containerTotalNum, 6, 'native list');
  await phone.setMenuFont('terminus'); await h.flush();
  assert.equal(h.storage.get('list-text'), 'terminus');
  assert.equal(h.storage.get('reader-text'), 'scientifica', 'the reader font is untouched');
  assert.equal(h.pages.at(-1).containerTotalNum, 5, 'the list is drawn again in Terminus at once');
  assert.deepEqual(menuRows(h).at(-3), [1004, 'Font: Terminus 6x12']);
  assert.equal(phone.reader().menuFont, 'terminus');
  // An id the app does not offer is refused.
  await phone.setMenuFont('comic-sans'); await h.flush();
  assert.equal(h.storage.get('list-text'), 'terminus');
  // Reader font on the phone: the menu font and the list stay as they are.
  const pages = h.pages.length;
  await phone.setReaderFont('gohu'); await h.flush();
  assert.equal(h.storage.get('reader-text'), 'gohu');
  assert.equal(h.storage.get('list-text'), 'terminus');
  assert.equal(h.pages.length, pages, 'no list redraw for the reader font');
  // Back to Native from the phone: the aligned native list again.
  await phone.setMenuFont('native'); await h.flush();
  assert.equal(h.pages.at(-1).containerTotalNum, 6);
});

// '(Fastest)' is the phone Menu font picker's word only (Eugene, 2026-12-02; phone.ts renderReader adds
// it): the glasses' long-press row stays 'Font: Native ~10x27' (a menu row shows ~210 px, fine-text.ts
// NATIVE_SIZE), and the font list main.ts gives the phone keeps the plain label the Reader font shows.
test('the glasses list menu keeps "Font: Native ~10x27" in nine languages; the phone gets the plain Native label', async () => {
  try {
    for (const lang of i18nExports.LANGS) {
      const h = await harness(25, false, 'tap', '', 0, false, '', '', '', { storage: { lang } });
      const d = i18nExports.dictionaryFor(lang);
      const plain = `${d.nativeText} ${fineExports.NATIVE_SIZE}`;
      const row = menuRows(h).at(-3);
      assert.deepEqual(row, [1004, d.usingFont.replace('{0}', plain)], `${lang}: the glasses menu row`);
      const fastest = d.menuFontNativeFastest.replace('{0}', '').trim();
      assert.ok(fastest && !row[1].includes(fastest), `${lang}: no '${fastest}' on the glasses`);
      assert.equal(h.phone().reader().fonts[0].label, plain, `${lang}: the phone's font list`);
      await h.menu(1006);
      const body = container(h, 'body');
      const lines = body.content.split('\n');
      assert.equal(lines[0], d.extraDimming);
      assert.equal(lines.length, 10);
      assert.equal(lines.at(-1), d.extraDimmingNativeHint);
      assert.ok(lines.length * 27 <= body.height);
      assert.ok(lines.every(line => listExports.glassWidth(line) <= body.width - 6), lang);
      assert.equal(dimmingCursor(h), d.extraDimmingOff);
      const check = dimmingCheck(h);
      assert.ok(check.xPosition + check.width < body.width / 2, lang);
      assert.ok(check.yPosition + check.height <= body.yPosition + body.height, lang);
    }
  } finally { i18nExports.setLang('en'); }
});

test('a glasses-side menu font choice redraws the phone select; the reader menu sets only the reader font', async () => {
  const h = await listHarness('native', 25, { 'reader-text': 'scientifica' });
  const phone = h.phone();
  const renders = () => h.phoneCalls.filter(call => call[0] === 'render').length;
  let before = renders();
  // The list menu's Font row: Compare fonts on the menu font (Native, row 0); one swipe down is the
  // largest pixel font.
  await h.menu(1004);
  await h.scroll('down');
  await h.tap();
  const first = fineExports.FONTS_BY_SIZE[0];
  assert.equal(h.storage.get('list-text'), first);
  assert.equal(phone.reader().menuFont, first);
  assert.ok(renders() > before, 'the phone page is drawn again');
  assert.equal(h.storage.get('reader-text'), 'scientifica');
  // A phone change while the menu font's Compare fonts page is open moves its '>'.
  await h.menu(1004);
  const comparison = h.pages.length;
  await phone.setMenuFont('terminus'); await h.flush();
  assert.ok(h.pages.length > comparison, 'Compare fonts drawn again');
  assert.equal(h.storage.get('list-text'), 'terminus');
  await h.back();
  // The reader menu's Font row (in a session) sets the reader font only.
  await h.scroll('down'); await h.scroll('down'); await h.scroll('down');
  await h.tap();
  assert.deepEqual(menuRows(h)[0], [1101, 'Font: Scientifica 5x11']);
  before = renders();
  await h.menu(1101);
  await h.scroll('up');
  await h.tap();
  assert.equal(h.storage.get('reader-text'), 'gohu');
  assert.equal(h.storage.get('list-text'), 'terminus');
  assert.deepEqual([phone.reader().font, phone.reader().menuFont], ['gohu', 'terminus']);
  assert.ok(renders() > before);
});

test('list font layout: whole rows above and below the middle line, more rows than native text in every font', () => {
  const { fineListLayout, FINE_FONTS } = fineExports;
  for (const font of FINE_FONTS) {
    const L = fineListLayout(font);
    assert.equal(L.rows % 2, 0, font);
    assert.equal(L.top + (L.rows / 2) * L.line, 144, `${font}: no row crosses y 144, where the top tiles end`);
    assert.ok(L.top >= 2 && L.top + L.rows * L.line <= 286, font);
    assert.ok(L.rows >= 12, `${font}: ${L.rows} rows (native text: 10)`);
  }
  assert.deepEqual(['terminus', 'scientifica', 'galmuri14'].map(f => fineListLayout(f).rows), [22, 24, 12]);
});

test('a pixel-font Coding list holds as many sessions as its font fits and turns pages without a rebuild', async () => {
  const h = await listHarness('terminus');
  const L = fineExports.fineListLayout('terminus');
  // Row 0, Filter by Agent, Filter by Workspace, then 19 sessions (native text: 7).
  for (let i = 0; i < L.rows - 1; i++) await h.scroll('down');
  assert.deepEqual(cursorRows(listScreen(h), 'terminus'), [L.rows - 1]);
  await h.tap();
  assert.match(container(h, 'body').content, /Content terminal-18/);
  await h.back();
  const list = h.pages.length;
  // One more swipe: page 2, sessions 19-24, drawn into the mounted tiles (no new page).
  await h.scroll('down');
  assert.equal(h.pages.length, list, 'page turn in place');
  assert.deepEqual(cursorRows(listScreen(h), 'terminus'), [1]);
  await h.scroll('down'); await h.scroll('down');
  await h.tap();
  assert.match(container(h, 'body').content, /Content terminal-19/);
  // Native text keeps seven sessions a page.
  const native = await harness(25);
  for (let i = 0; i < 9; i++) await native.scroll('down');
  await native.tap();
  assert.match(container(native, 'body').content, /Content terminal-6/);
});

test('pixel-font list: the count and every right label end on the same pixel column; titles are cut before them', () => {
  const { fineListBase, fineListLayout, fineListTitle, fineMeasure } = fineExports;
  for (const font of ['terminus', 'scientifica', 'helv17', 'galmuri14']) {
    const list = { head: { button: '[Messaging]', title: 'HUD Desk 1.0.118', count: '5 unread chats' }, rows: [
      { marker: '*', title: 'Filter by Network', right: '[All networks]' },
      { marker: '/', title: 'Sample group 1', titleSuffix: '{3}', right: '[22:17|WhatsApp]' },
      { marker: '-', title: 'A long chat title that has to be cut before its label. '.repeat(4), right: '[Yesterday|Signal]' },
      { marker: '-', title: 'Short', right: '[orca-glass/Codex]' },
    ] };
    const px = fineListBase(list, font);
    const L = fineListLayout(font);
    const rightmost = r => { for (let x = 575; x >= 0; x--) if (litIn(px, x, x + 1, L.top + r * L.line, L.top + (r + 1) * L.line)) return x; return -1; };
    assert.deepEqual([0, 1, 2, 3, 4].map(rightmost), Array(5).fill(L.right - 1), font);
  }
  // Cut with '…', keeping the ' · handle' suffix and a Chat row's '{3}' whole, within the width given.
  const cut = fineListTitle('A very long session title for the list · a1b2c3', 120, 'terminus', true, '{3}');
  assert.match(cut, /…\s?· a1b2c3\{3\}$/);
  assert.ok(fineMeasure('terminus')(cut) <= 120);
  // Fonts without '…' cut with three dots (Sony 8x16).
  assert.match(fineListTitle('A very long session title for the list', 100, 'sony16', false), /\.\.\.$/);
});

test('a pixel-font cursor move sends only the tiles that changed: one within a half, two across the middle', async () => {
  const h = await listHarness('terminus');
  const L = fineExports.fineListLayout('terminus'), half = L.rows / 2;
  const pages = h.pages.length, upgrades = h.upgrades.length;
  const writes = [];
  for (let row = 1; row < L.rows; row++) {
    const from = h.images.length;
    await h.scroll('down');
    writes.push(tileWrites(h, from).join(','));
  }
  // Rows 0-10 are in the top tiles, 11-21 in the bottom ones; '>' moves only in the left tiles, and the
  // tile of the row reached goes first.
  assert.deepEqual(writes, [...Array(half - 1).fill('fine-0'), 'fine-2,fine-0', ...Array(half - 1).fill('fine-2')]);
  assert.equal(h.pages.length, pages, 'no page rebuild');
  assert.equal(h.upgrades.length, upgrades, 'no text write');
  assert.deepEqual(cursorRows(listScreen(h), 'terminus'), [L.rows - 1]);
});

test('a swipe during a tile write drops the rest of the old drawing: only the newest cursor is sent', async () => {
  const h = await listHarness('terminus');
  const L = fineExports.fineListLayout('terminus'), half = L.rows / 2;
  for (let i = 0; i < half - 1; i++) await h.scroll('down'); // row 10, the last row of the top tiles
  const write = h.bridge.updateImageRawData, pending = [];
  h.bridge.updateImageRawData = value => new Promise(resolve => pending.push(() => resolve(write(value))));
  const from = h.images.length;
  await h.scroll('down'); // to row 11: the bottom tile is written first
  assert.equal(pending.length, 1);
  await h.scroll('up'); // back to row 10 while that write is in flight
  while (pending.length) { pending.shift()(); await h.flush(); }
  // Row 11's tile, then the same tile without it. The top tile still shows row 10's '>', so it is never
  // sent (sending the old drawing on would take four writes).
  assert.deepEqual(tileWrites(h, from), ['fine-2', 'fine-2']);
  assert.deepEqual(cursorRows(listScreen(h), 'terminus'), [half - 1]);
  h.bridge.updateImageRawData = write;
});

test('pixel-font lists step the busy dot once a second (native text 500 ms); a step writes only its tile', async () => {
  const delays = h => [...h.timers.keys()].map(id => h.intervalDelays.get(id)).sort((a, b) => a - b);
  assert.deepEqual(delays(await harness(3)), [500, 3000]);
  const h = await listHarness('terminus', 3);
  assert.deepEqual(delays(h), [1000, 3000]);
  // Session 2 starts working; the 3 s poll picks it up and draws its dot.
  h.threads[2].state = 'busy';
  const interval = ms => [...h.timers].find(([id]) => h.intervalDelays.get(id) === ms)[1];
  await interval(3000)(); await h.flush();
  const L = fineExports.fineListLayout('terminus'), row = 5; // row 0, two filters, sessions 0-2
  const dot = frame => fineExports.fineListDot('terminus', frame);
  const at = (px, frame) => px[(L.top + row * L.line + dot(frame).y) * 576 + dot(frame).x];
  const before = listScreen(h);
  assert.ok(at(before, 0) && !at(before, 1), 'frame 0');
  const from = h.images.length;
  interval(1000)(); await h.flush();
  assert.deepEqual(tileWrites(h, from), ['fine-0']);
  const after = listScreen(h);
  assert.ok(!at(after, 0) && at(after, 1), 'frame 1');
});

test('pixel-font lists use Extra dimming, and the long-press picker redraws the list at once', async () => {
  const h = await listHarness('terminus', 3, { 'reader-ink': '7' });
  const peakInk = () => listScreen(h).reduce((max, v) => Math.max(max, v), 0);
  assert.equal(peakInk(), 7 * 17);
  await h.scroll('down');
  const cursor = cursorRows(listScreen(h), 'terminus');
  await h.menu(1006);
  assert.equal(dimmingCursor(h), '8');
  assert.ok(dimmingCheck(h).xPosition > 288, 'the saved check is in the right column');
  await h.scroll('down');
  await h.tap();
  assert.equal(peakInk(), 6 * 17);
  assert.deepEqual(cursorRows(listScreen(h), 'terminus'), cursor);
  assert.equal(h.storage.get('reader-ink'), '6');
  assert.equal(h.phone().reader().ink, 6);
  assert.deepEqual(menuRows(h).at(-2), [1006, 'Extra dimming: 9']);
});

test('Extra dimming follows Font on all five module lists and returns to Ctrl+, on cancel and save', async () => {
  const { chat } = chatFixture();
  const { reader } = readerFixture();
  const { fixture: mail } = mailFixture();
  const ai = { chats: async () => ({ items: [], total: 0, hasMore: false }) };
  for (const module of ['coding', 'email', 'chat', 'reader', 'ai']) {
    const h = await moduleHarness({ capabilities: { modules: ['coding', module], ai: ['local'] },
      storage: { module, 'reader-ink': '15' }, chat, reader, mail, ai });
    assert.deepEqual(menuRows(h).slice(-3), [[1004, 'Font: Native ~10x27'], [1006, 'Extra dimming: Off'], [1099, 'Keys and voice commands']], module);
    await h.key(',', { ctrlKey: true });
    assert.deepEqual(menuItems(h).slice(-3), ['Font: Native ~10x27', 'Extra dimming: Off', 'Keys and voice commands'], module);
    const action = menuItems(h).length - 2; // Extra dimming, before the '?' page row
    await h.pickRow(action);
    await h.scroll('up');
    await h.back();
    assert.equal(h.storage.get('reader-ink'), '15', module);
    assert.equal(menuItems(h).at(-2), 'Extra dimming: Off', module);
    await h.tap(); // The cursor stays on the Extra dimming action.
    assert.equal(dimmingCursor(h), 'Off', module);
    await h.scroll('up');
    await h.tap();
    assert.equal(menuItems(h).at(-2), 'Extra dimming: 14', module);
    await h.back();
    assert.equal(h.storage.get('reader-ink'), '1', module);
    assert.deepEqual(menuRows(h).at(-2), [1006, 'Extra dimming: 14'], module);
    for (const name of ['head', 'menu-count', 'menu-cursor', 'body', 'menu-right']) {
      assert.equal(container(h, name).textColor, fineExports.nativeTextColor(1), module + ' ' + name);
    }
  }
});

test('Extra dimming is offered while Email loads and redraws compact native lists', async () => {
  const { fixture: mail } = mailFixture();
  let resolveMail;
  mail.threads = () => new Promise(resolve => { resolveMail = resolve; });
  const email = await emailHarness(mail);
  assert.deepEqual(menuRows(email).at(-2), [1006, 'Extra dimming: Off']);
  resolveMail({ items: [], size: 8, total: 0, hasMore: false });
  await email.flush();
  assert.deepEqual(menuRows(email).at(-2), [1006, 'Extra dimming: Off']);

  const h = await harness(2, false, 'tap', '', 0, true);
  assert.equal(h.pages.at(-1).containerTotalNum, 3);
  await h.phone().setReaderInk(4);
  assert.equal(h.pages.at(-1).containerTotalNum, 3);
  assert.equal(container(h, 'body').textColor, fineExports.nativeTextColor(4));
  assert.deepEqual(menuRows(h).at(-2), [1006, 'Extra dimming: 11']);
});

test('Email and Chat lists include both display settings, pickers draw in it, Email pages follow it', async () => {
  const { fixture, requests } = mailFixture();
  const { chat } = chatFixture();
  const options = { capabilities: { modules: ['coding', 'email', 'chat'] }, mail: fixture, chat };
  const h = await moduleHarness({ ...options, storage: { 'list-text': 'scientifica' } });
  await stripTo(h, 1);
  assert.deepEqual(menuRows(h), [[1001, 'Refresh'], [1004, 'Font: Scientifica 5x11'], [1006, 'Extra dimming: Off'], [1099, 'Keys and voice commands']]);
  // 24 rows: row 0 and Filter by Label leave 22 for threads.
  assert.equal(requests.at(-1).size, 22);
  await stripTo(h, 1);
  assert.deepEqual(menuRows(h), [[1001, 'Refresh'], [1004, 'Font: Scientifica 5x11'], [1006, 'Extra dimming: Off'], [1099, 'Keys and voice commands']]);
  assert.equal(h.pages.at(-1).containerTotalNum, 5);
  // The Font row opens Compare fonts from Chat too; back returns to the Chat list.
  await h.menu(1004);
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'fine-native'));
  await h.back();
  assert.deepEqual(menuRows(h).at(-3), [1004, 'Font: Scientifica 5x11']);
  // Filter by Network: a picker, drawn in the list font (tiles, no text rows).
  await h.pickRow(1);
  const picker = h.pages.at(-1);
  assert.equal(picker.containerTotalNum, 5);
  assert.deepEqual([...picker.textObject].map(c => c.containerName), ['fine-input']);
  // Native text: unchanged pages and an eight-thread Email page.
  const { fixture: nativeMail, requests: nativeRequests } = mailFixture();
  const native = await moduleHarness({ ...options, mail: nativeMail });
  await stripTo(native, 1);
  assert.deepEqual(menuRows(native), [[1001, 'Refresh'], [1004, 'Font: Native ~10x27'], [1006, 'Extra dimming: Off'], [1099, 'Keys and voice commands']]);
  assert.equal(nativeRequests.at(-1).size, 8);
  assert.equal(native.pages.at(-1).containerTotalNum, 6);
});

test('the Reader list includes both display settings and draws in it like the other module lists', async () => {
  const docs = readerFixture();
  const native = await readerHarness(docs);
  assert.deepEqual(menuRows(native), [[1001, 'Refresh'], [1117, 'Delete'], [1004, 'Font: Native ~10x27'], [1006, 'Extra dimming: Off'], [1099, 'Keys and voice commands']]);
  const h = await readerHarness(docs, { storage: { 'list-text': 'terminus' } });
  assert.deepEqual(menuRows(h), [[1001, 'Refresh'], [1117, 'Delete'], [1004, 'Font: Terminus 6x12'], [1006, 'Extra dimming: Off'], [1099, 'Keys and voice commands']]);
  assert.equal(h.pages.at(-1).containerTotalNum, 5);
  assert.deepEqual([...h.pages.at(-1).textObject].map(c => c.containerName), ['fine-input']);
  // The '>' on row 0, then one swipe moves it to the first document with one tile write.
  assert.deepEqual(cursorRows(listScreen(h), 'terminus'), [0]);
  const from = h.images.length;
  await h.scroll('down');
  assert.deepEqual(tileWrites(h, from), ['fine-0']);
  assert.deepEqual(cursorRows(listScreen(h), 'terminus'), [1]);
});

// ---- Sessions: All, Orca, Outside Orca (Eugene, 2026-11-30: "in filter by session or filter by
// workspace, we need a toggle to show only orca sessions or sessions outside orca. because there are a
// lot of background sessions I cannot see that our clogging up the sessions list") ----
// One row from each source the bridge lists, by its handle prefix: an Orca terminal pane, an Orca
// chat ('chat:'), two plain CLI sessions outside Orca ('local:', one folder) and a Hermes session.
const originFixture = () => [
  { handle: 'term_orca1', title: 'Orca terminal', agent: 'codex', state: 'idle', workspaceId: 'w-orca', workspaceName: 'orca-glass', workspaceLabel: 'orca-glass', lastOutputAt: 50 },
  { handle: 'chat:sess-1', title: 'Orca chat', agent: 'claude', state: 'idle', workspaceId: 'w-orca', workspaceName: 'orca-glass', workspaceLabel: 'orca-glass', lastOutputAt: 40, readOnly: true },
  { handle: 'local:claude:aaaa', title: 'Background claude', agent: 'claude', state: 'idle', workspaceId: 'local:0123', workspaceName: 'scratch', workspaceLabel: 'scratch', lastOutputAt: 30 },
  { handle: 'local:codex:bbbb', title: 'Background codex', agent: 'codex', state: 'idle', workspaceId: 'local:0123', workspaceName: 'scratch', workspaceLabel: 'scratch', lastOutputAt: 20 },
  { handle: 'hermes:cccc', title: 'Hermes bot chat', agent: 'hermes', state: 'idle', workspaceId: 'bot-gm', workspaceName: 'Grand Master Bot', workspaceLabel: 'Grand Master Bot', hermesGroup: 'bot', lastOutputAt: 10 },
];
const ORIGIN_TITLES = ['Orca terminal', 'Orca chat', 'Background claude', 'Background codex', 'Hermes bot chat'];
// The fixture sessions the Coding list shows now, in list order.
const shownSessions = h => ORIGIN_TITLES.filter(title => menuItems(h).some(row => row.includes(title)));
const rightLabel = (h, row) => container(h, 'menu-right').content.split('\n')[row].trim();
const countLabel = h => container(h, 'menu-count').content.trim();
const bodyRow = (h, row) => container(h, 'body').content.split('\n')[row];

test('Sessions origin comes from the bridge handle: local: and hermes: are outside Orca, chat: and panes are Orca', () => {
  const { sessionSource, inOrca, originThreads, parseSessionOrigin, nextSessionOrigin, codingThreads, filterAgents } = filterExports;
  assert.deepEqual(['term_orca1', 'chat:sess-1', 'local:claude:aaaa', 'hermes:cccc', 'terminal-0'].map(sessionSource),
    ['orca-terminal', 'orca-chat', 'local', 'hermes', 'orca-terminal']);
  const threads = originFixture();
  assert.deepEqual(threads.map(inOrca), [true, true, false, false, false]);
  const titles = list => Array.from(list, t => t.title);
  assert.deepEqual(titles(originThreads(threads, 'all')), ORIGIN_TITLES);
  assert.deepEqual(titles(originThreads(threads, 'orca')), ['Orca terminal', 'Orca chat']);
  assert.deepEqual(titles(originThreads(threads, 'outside')), ['Background claude', 'Background codex', 'Hermes bot chat']);
  // The click cycles All -> Orca -> Outside Orca -> All; anything else saved reads as All.
  assert.deepEqual(['all', 'orca', 'outside'].map(nextSessionOrigin), ['orca', 'outside', 'all']);
  assert.deepEqual(['all', 'orca', 'outside', '', null, 'bogus', 'Orca'].map(parseSessionOrigin), ['all', 'orca', 'outside', 'all', 'all', 'all', 'all']);
  const unrestricted = { orca: null, hermes: null };
  assert.deepEqual(titles(codingThreads(threads, 'all', 'all', unrestricted)), ORIGIN_TITLES);
  assert.deepEqual(titles(codingThreads(threads, 'orca', 'claude', unrestricted)), ['Orca chat']);
  assert.deepEqual(titles(codingThreads(threads, 'outside', 'claude', unrestricted)), ['Background claude']);
  assert.deepEqual(titles(codingThreads(threads, 'outside', 'hermes', unrestricted)), ['Hermes bot chat']);
  assert.deepEqual(titles(codingThreads(threads, 'orca', 'hermes', unrestricted)), []);
  assert.deepEqual(titles(codingThreads(threads, 'outside', 'all', { orca: new Set(['local:0123']), hermes: null })), ['Background claude', 'Background codex', 'Hermes bot chat']);
  assert.deepEqual(titles(codingThreads(threads, 'outside', 'all', { orca: new Set(['w-orca']), hermes: null })), ['Hermes bot chat']);
  // Agents offered: Claude and Codex always under All; under Orca or Outside Orca those with sessions
  // there, plus the saved choice. Hermes Agent: never under Orca unless it is the saved choice.
  assert.deepEqual([...filterAgents(threads, 'all', 'all')], ['all', 'claude', 'codex', 'hermes']);
  assert.deepEqual([...filterAgents(threads, 'all', 'orca')], ['all', 'claude', 'codex']);
  assert.deepEqual([...filterAgents([threads[0]], 'all', 'orca')], ['all', 'codex']);
  assert.deepEqual([...filterAgents([threads[0]], 'gemini', 'orca')], ['all', 'codex', 'gemini']);
  assert.deepEqual([['all', 'all'], ['all', 'orca'], ['hermes', 'orca'], ['all', 'outside']].map(([agent, origin]) => filterAgents(threads, agent, origin).includes('hermes')),
    [true, false, true, true]);
  assert.equal(filterAgents(threads.slice(0, 4), 'all', 'outside').includes('hermes'), false);
});

test('Sessions toggle is the first row of Filter by Agent: a click cycles it, the cursor stays and the Coding list follows', async () => {
  const h = await harness();
  h.api.threads = async () => originFixture();
  await h.menu(1001);
  // The range counts all five sessions, including Hermes.
  assert.deepEqual(shownSessions(h), ORIGIN_TITLES);
  assert.equal(countLabel(h), '1-5 of 5');
  assert.equal(rightLabel(h, 0), '[All agents]');
  await h.pick(0);
  assert.deepEqual([...menuItems(h)], ['Sessions: [All] Orca Panes Unattached', 'All agents ✓', 'Claude', 'Codex', 'Hermes Agent']);
  // Orca: only agents with Orca sessions, no Hermes Agent; the cursor stays on the toggle.
  await h.pick(0);
  assert.deepEqual([...menuItems(h)], ['Sessions: All [Orca Panes] Unattached', 'All agents ✓', 'Claude', 'Codex']);
  assert.match(bodyRow(h, 0), /^> Sessions: All \[Orca Panes\] Unattached$/);
  assert.equal(h.storage.get('view-origin'), 'orca');
  await h.pick(0);
  assert.deepEqual([...menuItems(h)], ['Sessions: All Orca Panes [Unattached]', 'All agents ✓', 'Claude', 'Codex', 'Hermes Agent']);
  assert.match(bodyRow(h, 0), /^> Sessions: All Orca Panes \[Unattached\]$/);
  await h.pick(0);
  assert.deepEqual([...menuItems(h)], ['Sessions: [All] Orca Panes Unattached', 'All agents ✓', 'Claude', 'Codex', 'Hermes Agent']);
  await h.pick(0);
  // Back to the list under Orca: the two Orca sessions, '[Orca Panes]', row 0 counts two.
  await h.back();
  assert.deepEqual(shownSessions(h), ['Orca terminal', 'Orca chat']);
  assert.equal(countLabel(h), '1-2 of 2');
  assert.equal(rightLabel(h, 0), '[Orca Panes]');
  // With an agent: Orca and Claude together.
  await h.pick(0); await h.pick(2);
  assert.deepEqual(shownSessions(h), ['Orca chat']);
  assert.equal(rightLabel(h, 0), '[Orca Panes · Claude]');
  // Outside Orca keeps the agent: the background Claude session only.
  await h.pick(0); await h.pick(0);
  assert.deepEqual([...menuItems(h)], ['Sessions: All Orca Panes [Unattached]', 'All agents', 'Claude ✓', 'Codex', 'Hermes Agent']);
  await h.back();
  assert.deepEqual(shownSessions(h), ['Background claude']);
  assert.equal(countLabel(h), '1-1 of 1');
  assert.equal(rightLabel(h, 0), '[Unattached · Claude]');
  await h.pick(0); await h.pick(1);
  assert.deepEqual(shownSessions(h), ['Background claude', 'Background codex', 'Hermes bot chat']);
  assert.equal(rightLabel(h, 0), '[Unattached]');
  // Hermes Agent under Outside Orca; then Orca: the saved Hermes stays listed (ticked) though it has
  // no session there, and the list is empty until it is changed.
  await h.pick(0); await h.pick(4);
  assert.deepEqual(shownSessions(h), ['Hermes bot chat']);
  await h.pick(0); await h.pick(0); await h.pick(0);
  assert.deepEqual([...menuItems(h)], ['Sessions: All [Orca Panes] Unattached', 'All agents', 'Claude', 'Codex', 'Hermes Agent ✓']);
  await h.back();
  assert.deepEqual(shownSessions(h), []);
  assert.equal(countLabel(h), '', 'no session: no range');
  assert.equal(menuItems(h).length, 2);
  assert.equal(rightLabel(h, 0), '[Orca Panes · Hermes]');
  assert.equal(h.sends.length + h.choices.length, 0);
});

test('Sessions toggle is the first row of Filter by Workspace; a saved workspace without sessions there stays, clearable', async () => {
  const workspaces = [{ id: 'w-orca', name: 'orca-glass' }, { id: 'w-zeta', name: 'zeta' }, { id: 'bot-gm', name: 'Grand Master Bot', hermes: 'bot' }];
  const h = await harness(2, false, 'tap', '', 0, false, '["w-orca"]', '', '', { workspaces });
  h.api.threads = async () => originFixture();
  await h.menu(1001);
  assert.deepEqual(shownSessions(h), ['Orca terminal', 'Orca chat', 'Hermes bot chat']);
  await h.pick(1);
  let rows = [...menuItems(h)];
  // The page opens on Done, under the toggle; All lists the catalog's workspaces too.
  assert.equal(rows[0], 'Sessions: [All] Orca Panes Unattached');
  assert.match(bodyRow(h, 1), /^> Done/);
  assert.ok(['[x] orca-glass', '[ ] scratch', '[ ] zeta'].every(row => rows.includes(row)), rows.join(' | '));
  // Orca: workspaces with Orca sessions only (zeta has none, scratch is outside Orca).
  await h.pick(0);
  rows = [...menuItems(h)];
  assert.equal(rows[0], 'Sessions: All [Orca Panes] Unattached');
  assert.match(bodyRow(h, 0), /^> Sessions: All \[Orca Panes\] Unattached$/);
  assert.ok(rows.includes('[x] orca-glass') && !rows.some(row => /scratch|zeta|Unavailable/.test(row)), rows.join(' | '));
  // Outside Orca: scratch; the saved orca-glass has no session there and is listed as Unavailable.
  await h.pick(0);
  rows = [...menuItems(h)];
  assert.equal(rows[0], 'Sessions: All Orca Panes [Unattached]');
  assert.ok(rows.includes('[ ] scratch') && !rows.includes('[ ] zeta'), rows.join(' | '));
  assert.ok(rows.indexOf('Unavailable') > rows.indexOf('[ ] scratch') && rows.indexOf('[x] orca-glass') > rows.indexOf('Unavailable'), rows.join(' | '));
  assert.equal(h.storage.get('view-origin'), 'outside');
  // Done: the saved choice is kept and only the unrestricted Hermes group has matches.
  await h.pick(1);
  assert.deepEqual(shownSessions(h), ['Hermes bot chat']);
  assert.equal(rightLabel(h, 1), '[orca-glass]');
  // Cleared with All workspaces: the background sessions show.
  await h.pick(1); await h.pick(2); await h.pick(1);
  assert.deepEqual(shownSessions(h), ['Background claude', 'Background codex', 'Hermes bot chat']);
  assert.equal(h.storage.get('view-workspaces'), 'all');
});

test('Sessions setting is saved, restored at start and shared with the phone both ways', async () => {
  const storage = { 'view-origin': 'outside' };
  const h = await harness(0, false, 'tap', '', 0, false, '', '', '', { storage });
  h.api.threads = async () => originFixture();
  await h.menu(1001);
  const phone = h.phone();
  assert.equal(phone.filters().origin, 'outside');
  assert.deepEqual(shownSessions(h), ['Background claude', 'Background codex', 'Hermes bot chat']);
  // Phone -> glasses: the list redraws under Orca and the value is saved.
  await phone.setSessionOrigin('orca');
  await h.flush();
  assert.equal(h.storage.get('view-origin'), 'orca');
  assert.deepEqual(shownSessions(h), ['Orca terminal', 'Orca chat']);
  assert.equal(rightLabel(h, 0), '[Orca Panes]');
  // Glasses -> phone: the toggle on Filter by Agent redraws the phone page.
  const renders = () => h.phoneCalls.filter(call => call[0] === 'render').length;
  await h.pick(0);
  const before = renders();
  await h.pick(0);
  assert.equal(phone.filters().origin, 'outside');
  assert.ok(renders() > before);
  // A phone change while a picker is open redraws the picker.
  await phone.setSessionOrigin('all');
  await h.flush();
  assert.equal(menuItems(h)[0], 'Sessions: [All] Orca Panes Unattached');
  await h.pick(4); // Hermes Agent
  await h.pick(1); await phone.setSessionOrigin('orca'); await h.flush();
  assert.equal(menuItems(h)[0], 'Sessions: All [Orca Panes] Unattached');
  // Restored at the next start, with the other filters.
  const again = await harness(0, false, 'tap', '', 0, false, '', '', '', { storage: Object.fromEntries(h.storage) });
  assert.equal(again.phone().filters().origin, 'orca');
  assert.equal(again.phone().filters().provider, 'hermes');
  // A value the app does not know opens as All.
  const unknown = await harness(0, false, 'tap', '', 0, false, '', '', '', { storage: { 'view-origin': 'everything' } });
  assert.equal(unknown.phone().filters().origin, 'all');
});

// Agent activity (Eugene, 2026-12-02: "in orca I'm able to sort by 'agent activity' ... can you add that
// sorting option to the context menu on the G2 as well as to the phone app"): the Coding list's long-press
// row (id 1005) and Filter by Agent's row under the Sessions toggle, one saved order ('coding-sort') with the
// phone; offered with a bridge that sends Orca's times (capabilities.codingSort). Invented sessions, in the
// bridge's Recent order (newest output first). Nothing is sent to any session.
const CODING_SORTING = { codingSort: ['recent', 'activity'] };
const ACTIVITY_NOW = Date.now();
const activitySessions = () => [
  ['Tidy imports', 'codex', 'idle', {}],
  ['Bump the linter', 'codex', 'idle', {}],
  ['Split the router', 'claude', 'idle', {}],
  ['Cache warmup', 'codex', 'idle', {}],
  ['Trim fixtures', 'claude', 'idle', {}],
  ['Run the suite', 'codex', 'busy', {}],
  ['Rename helpers', 'claude', 'idle', { finishedAt: ACTIVITY_NOW - 60_000 }],
  ['Write the changelog', 'claude', 'idle', { unread: true, finishedAt: ACTIVITY_NOW - 120_000 }],
  ['Old notes', 'codex', 'idle', {}],
  // A permission prompt (Orca's 'blocked': the row's state is 'unknown').
  ['Approve the migration', 'claude', 'unknown', { needsYouAt: ACTIVITY_NOW - 30_000 }],
].map(([title, agent, state, extra], i) => ({ handle: `act-${i}`, title, agent, state, unread: false, lastOutputAt: ACTIVITY_NOW - (i + 1) * 1000, ...extra }));
const ACTIVITY_TITLES = activitySessions().map(t => t.title);
// The session titles on the list now, in row order; the list index of the cursor (row 0 = the module button).
const sessionRows = h => container(h, 'body').content.split('\n').map(row => ACTIVITY_TITLES.find(title => row.includes(title))).filter(Boolean);
const cursorAt = h => container(h, 'menu-cursor').content.split('\n').findIndex(row => row.startsWith('>'));
const sortRowOf = h => menuRowsOf(h).find(([id]) => id === 1005);
async function activityHarness(capabilities = CODING_SORTING, storage = {}) {
  const h = await harness(0, false, 'tap', '', 0, false, '', '', '', { capabilities, storage });
  const sessions = activitySessions();
  h.api.threads = async () => sessions;
  await h.menu(1001);
  return Object.assign(h, { sessions });
}

test('Agent activity: the long-press row and Filter by Agent share one saved order with the phone; the list re-sorts', async () => {
  const h = await activityHarness();
  // Recent (nothing saved): the bridge's order, seven sessions a page.
  assert.deepEqual(sessionRows(h), ACTIVITY_TITLES.slice(0, 7));
  assert.deepEqual(sortRowOf(h), [1005, 'Sort: Recent']);
  assert.deepEqual([h.phone().codingSortOffered(), h.phone().codingSort()], [true, 'recent']);
  // Filter by Agent: the sort row under the Sessions toggle; a click selects the other order, the cursor stays.
  await h.pick(0);
  assert.deepEqual([...menuItems(h)].slice(0, 4), ['Sessions: [All] Orca Panes Unattached', 'Sort: [Recent] Agent activity', 'All agents ✓', 'Claude']);
  await h.pick(1);
  assert.match(bodyRow(h, 1), /^> Sort: Recent \[Agent activity\]$/);
  assert.equal(h.storage.get('coding-sort'), 'activity');
  assert.equal(h.phone().codingSort(), 'activity');
  await h.back();
  // Needs you, the unread finished one, the working one, then the rest by last output.
  assert.deepEqual(sessionRows(h), ['Approve the migration', 'Write the changelog', 'Run the suite', 'Tidy imports', 'Bump the linter', 'Split the router', 'Cache warmup']);
  assert.equal(countLabel(h), '1-7 of 10');
  assert.deepEqual(sortRowOf(h), [1005, 'Sort: Agent activity']);
  // The long-press row: back to Recent.
  await h.menu(1005);
  assert.deepEqual(sessionRows(h), ACTIVITY_TITLES.slice(0, 7));
  assert.equal(h.storage.get('coding-sort'), 'recent');
  assert.deepEqual(sortRowOf(h), [1005, 'Sort: Recent']);
  // The phone's choice: the glasses list follows at once.
  await h.phone().setCodingSort('activity');
  await h.flush();
  assert.equal(sessionRows(h)[0], 'Approve the migration');
  assert.equal(h.storage.get('coding-sort'), 'activity');
  // A restart reads the saved order.
  const restored = await harness(0, false, 'tap', '', 0, false, '', '', '', { capabilities: CODING_SORTING, storage: Object.fromEntries(h.storage) });
  restored.api.threads = async () => activitySessions();
  await restored.menu(1001);
  assert.equal(sessionRows(restored)[0], 'Approve the migration');
  assert.equal(h.sends.length + h.choices.length + restored.sends.length, 0);
});

test('Agent activity keeps the selected session selected after a re-sort, across pages; the 3 s poll never moves rows', async () => {
  const h = await activityHarness();
  // Recent: 'Approve the migration' is the last session, on page 2. Put the cursor on it.
  for (let i = 0; i < 30 && countLabel(h) !== '8-10 of 10'; i++) await h.scroll('down');
  for (let i = 0; i < 10 && sessionRows(h)[cursorAt(h) - 3] !== 'Approve the migration'; i++) await h.scroll('down');
  assert.equal(sessionRows(h)[cursorAt(h) - 3], 'Approve the migration');
  // The long-press row: Agent activity. The session is first now, on page 1, and still under the cursor.
  await h.menu(1005);
  assert.equal(countLabel(h), '1-7 of 10');
  assert.equal(cursorAt(h), 3);
  assert.equal(sessionRows(h)[0], 'Approve the migration');
  // While the list is on screen, the poll redraws marks only: a session that starts working does not move.
  const rowsBefore = sessionRows(h);
  h.sessions.find(t => t.title === 'Tidy imports').state = 'busy';
  for (const fn of [...h.timers.values()]) await fn();
  await h.flush();
  assert.deepEqual(sessionRows(h), rowsBefore);
  assert.equal(cursorAt(h), 3);
  h.sessions.find(t => t.title === 'Tidy imports').state = 'idle';
  // Open 'Write the changelog' (finished, unread) and come back: it is read now, so it joins the rest on
  // page 2, and the cursor goes with it.
  await h.scroll('down');
  assert.equal(sessionRows(h)[cursorAt(h) - 3], 'Write the changelog');
  await h.pickRow(cursorAt(h));
  assert.equal(h.pages.at(-1).textObject.some(c => c.containerName === 'menu-cursor'), false, 'the session is open');
  await h.back();
  assert.equal(countLabel(h), '8-10 of 10');
  assert.deepEqual(sessionRows(h), ['Rename helpers', 'Write the changelog', 'Old notes']);
  assert.equal(sessionRows(h)[cursorAt(h) - 3], 'Write the changelog');
  // A swipe to another page is not a re-sort: page 1 opens at its top row as before.
  for (let i = 0; i < 10 && countLabel(h) !== '1-7 of 10'; i++) await h.scroll('up');
  assert.equal(countLabel(h), '1-7 of 10');
  // Back to Recent from the long-press row with the cursor on the Filter row: page 1, no session kept.
  for (let i = 0; i < 10 && cursorAt(h) !== 1; i++) await h.scroll('up');
  await h.menu(1005);
  assert.deepEqual([countLabel(h), cursorAt(h)], ['1-7 of 10', 1]);
  assert.deepEqual(sessionRows(h), ACTIVITY_TITLES.slice(0, 7));
  assert.equal(h.sends.length + h.choices.length, 0);
});

test('Agent activity on a bridge without Orca\'s times: no rows, no menu row, the Recent order; the saved choice is kept', async () => {
  const h = await activityHarness({}, { 'coding-sort': 'activity' });
  assert.deepEqual(sessionRows(h), ACTIVITY_TITLES.slice(0, 7));
  assert.equal(sortRowOf(h), undefined);
  assert.deepEqual([h.phone().codingSortOffered(), h.phone().codingSort()], [false, 'activity']);
  await h.pick(0);
  assert.deepEqual([...menuItems(h)].slice(0, 3), ['Sessions: [All] Orca Panes Unattached', 'All agents ✓', 'Claude']);
  assert.equal(h.storage.get('coding-sort'), 'activity');
});

test('the Sessions toggle row names all three choices, the current one in square brackets', async () => {
  // Eugene, 2026-11-30: "on the G2 can you show sessions in a row like Sessions : All [Orca] Outside
  // Orca with the square brackets indicating the selection".
  const { originToggleRow } = filterExports;
  assert.deepEqual(['all', 'orca', 'outside'].map(originToggleRow),
    ['Sessions: [All] Orca Panes Unattached', 'Sessions: All [Orca Panes] Unattached', 'Sessions: All Orca Panes [Unattached]']);
  i18nExports.setLang('de');
  try {
    assert.equal(originToggleRow('outside'), 'Sitzungen: Alle Orca-Bereiche [Ungebunden]');
  } finally { i18nExports.setLang('en'); }
  // On the glasses: each click moves the brackets one choice on, the cursor stays on the row, and
  // Filter by Workspace shows the same row.
  const h = await harness();
  h.api.threads = async () => originFixture();
  await h.menu(1001);
  await h.pick(0);
  const states = [bodyRow(h, 0)];
  for (let i = 0; i < 3; i++) { await h.pick(0); states.push(bodyRow(h, 0)); }
  assert.deepEqual(states, ['  Sessions: [All] Orca Panes Unattached', '> Sessions: All [Orca Panes] Unattached',
    '> Sessions: All Orca Panes [Unattached]', '> Sessions: [All] Orca Panes Unattached']);
  assert.equal(h.storage.get('view-origin'), 'all');
  await h.pick(0); await h.back();
  await h.pick(1);
  assert.equal(menuItems(h)[0], 'Sessions: All [Orca Panes] Unattached');
  await h.pick(0);
  assert.equal(bodyRow(h, 0), '> Sessions: All Orca Panes [Unattached]');
});

test('the bracketed Sessions row is drawn whole in a pixel-font picker', async () => {
  const h = await listHarness('terminus', 0);
  h.api.threads = async () => originFixture();
  await h.menu(1001);
  await h.pick(0); // Filter by Agent, cursor on its ticked row
  await h.pickRow(0); // the toggle: All -> Orca
  // Row 0 of the screen, right of the cursor cell, is exactly the row text as fine-text draws it.
  const L = fineExports.fineListLayout('terminus');
  const expected = fineExports.fineListBase({ items: true, rows: [{ title: 'Sessions: All [Orca Panes] Unattached', heading: false }] }, 'terminus');
  const screen = listScreen(h);
  let differ = 0, ink = 0;
  for (let y = L.top; y < L.top + L.line; y++) for (let x = L.markerX; x < 576; x++) {
    if (!!screen[y * 576 + x] !== !!expected[y * 576 + x]) differ++;
    if (expected[y * 576 + x]) ink++;
  }
  assert.ok(ink > 0);
  assert.equal(differ, 0);
  assert.equal(fineExports.fineListTitle('Sessions: All [Orca Panes] Unattached', L.right - L.itemX, 'terminus', false), 'Sessions: All [Orca Panes] Unattached');
});

test('Sessions toggle in a pixel-font list: Filter by Agent stays a tile page and its first row cycles in place', async () => {
  const h = await listHarness('terminus', 0);
  h.api.threads = async () => originFixture();
  await h.menu(1001);
  await h.pick(0); // Filter by Agent
  assert.equal(h.pages.at(-1).containerTotalNum, 5);
  assert.deepEqual([...h.pages.at(-1).textObject].map(c => c.containerName), ['fine-input']);
  // Opens on the ticked row (All agents, row 1), under the toggle.
  assert.deepEqual(cursorRows(listScreen(h), 'terminus'), [1]);
  const pages = h.pages.length;
  await h.pickRow(0);
  assert.equal(h.storage.get('view-origin'), 'orca');
  assert.deepEqual(cursorRows(listScreen(h), 'terminus'), [0]);
  // The rows below change (Hermes Agent goes), drawn in the same tile page.
  assert.equal(h.pages.at(-1).containerTotalNum, 5);
  assert.ok(h.pages.length - pages <= 1);
});

// ---- Row 0 (Eugene, 2026-11-30: "for the code and email, chat, reader, menu I would like it to show at
// the right top corner the group of sessions/emails currently shown i.e. 1-10 of 56 ... put the number
// of unread at the left next to email/chat/sessions/reader. ie the email menu would read [Email 388]
// HUD Desk 1.0.120. 1-10 of 16,454") ----
const headText = h => container(h, 'head').content;

test('module lists fill their menu font, page both ways and keep the position on a font change', async () => {
  const expected = {
    chat: { native: 8, terminus: 20, scientifica: 22 },
    reader: { native: 8, terminus: 21, scientifica: 23 },
    email: { native: 7, terminus: 19, scientifica: 21 },
    ai: { native: 7, terminus: 19, scientifica: 21 },
  };
  for (const [module, sizes] of Object.entries(expected)) {
    const total = 1040, first = { chat: 2, reader: 1, email: 3, ai: 3 }[module];
    const { chat } = chatFixture(), { reader } = readerFixture(), { fixture: mail } = mailFixture();
    mail.accounts = async () => [{ id: 'work', short: 'W', ok: true }, { id: 'home', short: 'H', ok: true }];
    const calls = [], reads = [];
    const list = (page, size) => {
      calls.push([page, size]);
      if (!size) size = 8;
      const start = page * size;
      const items = Array.from({ length: Math.min(size, total - start) }, (_, i) => {
        const n = start + i + 1, name = `Record ${n}`;
        return { id: `record-${n}`, title: name, subject: name, from: 'Desk', account: 'work', network: 'Signal',
          opened: false, kind: 'pdf', source: 'folder', status: 'ready', engine: 'text', length: 10, position: 0,
          date: Date.now() - n, addedAt: Date.now() - n, unread: true, unreadCount: 3, count: 1, hasPdf: true,
          ...(module === 'ai' && { engine: 'local', updatedAt: Date.now() - n }) };
      });
      return { items, size, total, totalExact: true, unread: total, hasMore: start + size < total };
    };
    chat.list = async (_networks, page, size) => list(page, size);
    reader.list = async (page, size) => list(page, size);
    mail.threads = async (_filter, page, size) => list(page, size);
    chat.read = mail.read = async id => { reads.push(id); return { ok: true }; };
    const ai = { chats: async (page, _item, size) => list(page, size) };
    const h = await moduleHarness({ capabilities: { modules: ['coding', module], ...(module === 'ai' && { ai: ['local'] }) },
      storage: { module }, chat, reader, mail, ai });
    assert.deepEqual(calls.at(-1), [0, sizes.native], module);
    assert.equal(countLabel(h), `1-${sizes.native} of 1,040`, module);
    if (module === 'ai') assert.deepEqual(container(h, 'body').content.split('\n').slice(0, 2).map(s => s.trim()), ['Select models', 'New chat']);
    const expectPixels = (font, count) => {
      const layout = fineExports.fineListLayout(font);
      const model = { head: { button: '', title: '', count }, rows: [] };
      const pixels = listScreen(h);
      const target = fineExports.fineListBase(model, font);
      const crop = px => Array.from({ length: layout.line }, (_, i) => [...px.slice((layout.top + i) * 576 + 440, (layout.top + i + 1) * 576)]);
      assert.deepEqual(crop(pixels), crop(target), `${module} ${font} range ${count}`);
      const y = layout.top + (layout.rows - 1) * layout.line;
      assert.ok(litIn(pixels, layout.titleX, 360, y, y + layout.line), `${module} ${font} last title`);
      if (module !== 'ai') assert.ok(litIn(pixels, layout.markerX, layout.titleX, y, y + layout.line), `${module} ${font} last unread mark`);
    };
    await h.phone().setMenuFont('terminus');
    assert.deepEqual(calls.at(-1), [0, sizes.terminus], module);
    expectPixels('terminus', `1-${sizes.terminus} of 1,040`);
    for (let i = 0; i < 22 && calls.at(-1)[0] === 0; i++) await h.scroll('down');
    assert.deepEqual(calls.at(-1), [1, sizes.terminus], module);
    expectPixels('terminus', `${sizes.terminus + 1}-${sizes.terminus * 2} of 1,040`);

    await h.phone().setMenuFont('scientifica');
    assert.deepEqual(calls.at(-1), [0, sizes.scientifica], module);
    expectPixels('scientifica', `1-${sizes.scientifica} of 1,040`);
    // Reader and AI Chat land on the first item of page two. Chat and Email land on a control.
    const remappedCursor = module === 'reader' || module === 'ai' ? first + sizes.terminus : 1;
    assert.deepEqual(cursorRows(listScreen(h), 'scientifica'), [remappedCursor], module);
    await h.menu(1001);
    assert.deepEqual(calls.at(-1), [0, sizes.scientifica], module);
    assert.deepEqual(cursorRows(listScreen(h), 'scientifica'), [remappedCursor], module);
    for (let i = 0; i < 24 && calls.at(-1)[0] === 0; i++) await h.scroll('down');
    assert.deepEqual(calls.at(-1), [1, sizes.scientifica], module);
    for (let i = 0; i < (module === 'ai' ? 4 : 2); i++) await h.scroll('up');
    assert.deepEqual(calls.at(-1), [0, sizes.scientifica], module);
    assert.deepEqual(cursorRows(listScreen(h), 'scientifica'), [23], module);
    assert.deepEqual(reads, []);
  }
});

test('a partial Chat page fills in place before swipes can skip its missing rows', async () => {
  const { chat, rows } = chatFixture();
  let complete = false;
  const requests = [];
  chat.list = async (_networks, page, size) => {
    requests.push([page, size]);
    const chatRows = Array.from({ length: 25 }, (_, i) => ({ ...rows[0], id: `partial-${i}`, title: `Chat ${i}` }));
    return { size, items: chatRows.slice(page * size, complete ? (page + 1) * size : 3), hasMore: page === 0,
      total: complete ? 25 : 3, unread: 3, totalExact: complete };
  };
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat', 'list-text': 'scientifica' }, chat });
  assert.deepEqual(requests, [[0, 22]]);
  for (let i = 0; i < 5; i++) await h.scroll('down');
  assert.deepEqual(requests, [[0, 22]]);
  assert.deepEqual(cursorRows(listScreen(h), 'scientifica'), [4]);
  const pages = h.pages.length;
  complete = true;
  await h.debounce();
  assert.deepEqual(requests, [[0, 22], [0, 22]]);
  assert.equal(h.pages.length, pages, 'filled the mounted list');
  assert.deepEqual(cursorRows(listScreen(h), 'scientifica'), [4]);
  for (let i = 0; i < 20; i++) await h.scroll('down');
  assert.deepEqual(requests.at(-1), [1, 22]);
});

test('older bridges keep their page stride in a pixel font and in the row-zero range', async () => {
  const { chat } = chatFixture(), { reader } = readerFixture(), { fixture: mail } = mailFixture();
  for (const [module, legacySize] of [['chat', 8], ['reader', 8], ['email', 20], ['ai', 8]]) {
    const list = page => ({
      total: 45, hasMore: (page + 1) * legacySize < 45, unread: 45, loading: false,
      items: Array.from({ length: Math.min(legacySize, 45 - page * legacySize) }, (_, i) => ({
        id: `older-${page}-${i}`, title: 'Older entry', subject: 'Older mail', from: 'Desk', account: 'work', network: 'Signal',
        kind: 'text', status: 'ready', opened: false, unread: true, date: Date.now(), addedAt: Date.now(),
        ...(module === 'ai' && { engine: 'local', updatedAt: Date.now() }),
      })),
    });
    chat.list = async (_networks, page) => list(page);
    reader.list = async page => list(page);
    mail.threads = async (_filter, page) => list(page);
    const ai = { chats: async page => list(page) };
    const h = await moduleHarness({ capabilities: { modules: ['coding', module], ...(module === 'ai' && { ai: ['local'] }) },
      storage: { module, 'list-text': 'scientifica' }, chat, reader, mail, ai });
    const first = module === 'reader' ? 1 : 2;
    for (let i = 0; i < first + legacySize; i++) await h.scroll('down');
    const { top, line } = fineExports.fineListLayout('scientifica');
    const expected = fineExports.fineListBase({ head: { button: '', title: '', count: `${legacySize + 1}-${legacySize * 2} of 45` }, rows: [] }, 'scientifica');
    const pixels = listScreen(h);
    for (let y = top; y < top + line; y++) {
      assert.deepEqual([...pixels.slice(y * 576 + 440, (y + 1) * 576)], [...expected.slice(y * 576 + 440, (y + 1) * 576)], module);
    }
  }
});

// An Email bridge answering with a chosen total (56 threads by default), 388 unread. count: threads on
// the page (default: a full page while threads remain); old: answer as a bridge before 2026-11-30.
function totalMail(answer) {
  const { fixture, requests } = mailFixture();
  fixture.threads = async (filter, page, size = 8) => {
    requests.push({ filter: [...filter], page, size });
    const { total = 56, totalExact, count, old } = answer();
    const n = count ?? Math.max(0, Math.min(size, total - page * size));
    const items = Array.from({ length: n }, (_, i) =>
      ({ account: 'work', id: `t${page}-${i}`, from: 'Test Desk', subject: `Thread ${page * size + i + 1}`, date: Date.now() - i, unread: true, count: 1 }));
    return { items, hasMore: (page + 1) * size < total, unread: 388, ...(old ? {} : { total, totalExact }) };
  };
  return { fixture, requests };
}

test('row 0 Email: [Email {388}] left and the range right, exact, "of many" while counting and from an older bridge, a later page', async () => {
  let state = { total: 56, totalExact: true };
  const { fixture } = totalMail(() => state);
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'email'] }, storage: { module: 'email' }, mail: fixture });
  assert.match(headText(h), /^\[Email \{388\}\]\s+HUD Desk 1\.0\.12$/);
  assert.equal(countLabel(h), '1-8 of 56');
  // While the bridge still counts its id lists: 'of many' (Eugene, 2026-11-30), never the count so far.
  state = { total: 120, totalExact: false };
  await h.menu(1001);
  assert.equal(countLabel(h), '1-8 of many');
  state = { total: 5, totalExact: false, count: 8 };
  await h.menu(1001);
  assert.equal(countLabel(h), '1-8 of many');
  // An older bridge (no total): 'of many' too.
  state = { total: 56, old: true };
  await h.menu(1001);
  assert.equal(countLabel(h), '1-8 of many');
  assert.match(headText(h), /^\[Email \{388\}\]\s+HUD Desk/);
  // Page 2: the next eight of the 56 (row 0 and Filter, then the threads: the tenth swipe turns the page).
  state = { total: 56, totalExact: true };
  await h.menu(1001);
  for (let i = 0; i < 10; i++) await h.scroll('down');
  assert.equal(countLabel(h), '9-16 of 56');
});

test('row 0 numbers in German: [E-Mail {388}] and 1-8 von 16.454', async () => {
  const { fixture } = totalMail(() => ({ total: 16454, totalExact: true }));
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'email'] }, storage: { module: 'email', lang: 'de' }, mail: fixture });
  assert.match(headText(h), /^\[E-Mail \{388\}\]\s+HUD Desk/);
  assert.equal(countLabel(h), '1-8 von 16.454');
});

test('row 0 Chat: [Messaging {5}], an exact total, the next page, "of many" while Beeper pages', async () => {
  const { chat, rows } = chatFixture();
  let exact = true, readSoFar = rows.length;
  const list = chat.list;
  chat.list = async (picks, page) => ({ ...await list(picks, page), total: readSoFar, totalExact: exact });
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat' }, chat });
  assert.match(headText(h), /^\[Messaging \{5\}\]\s+HUD Desk/);
  assert.equal(countLabel(h), '1-8 of 10');
  for (let i = 0; i < 10; i++) await h.scroll('down');
  assert.equal(countLabel(h), '9-10 of 10');
  // The bridge has read 30 chats of a longer list so far: 'of many'.
  exact = false; readSoFar = 30;
  await h.menu(1001);
  assert.equal(countLabel(h), '9-10 of many');
  // Exact again: the total.
  exact = true; readSoFar = 10;
  await h.menu(1001);
  assert.equal(countLabel(h), '9-10 of 10');
});

test('row 0 Coding: [Coding N] counts the unread sessions of the whole list, the range follows the page', async () => {
  const h = await harness(25);
  // Orca's bell on three idle sessions with activity after the list was first read, one on page 2.
  for (const i of [0, 3, 10]) Object.assign(h.threads[i], { state: 'idle', unread: true, activityAt: 100 });
  await h.menu(1001);
  assert.match(headText(h), /^\[Coding \{3\}\]\s+HUD Desk/);
  assert.equal(countLabel(h), '1-7 of 25');
  for (let i = 0; i < 9; i++) await h.scroll('down');
  assert.equal(countLabel(h), '8-14 of 25');
  assert.match(headText(h), /^\[Coding \{3\}\]/);
  // A session that finishes unread while the list is open: the 3 s poll counts it on row 0.
  Object.assign(h.threads[20], { state: 'idle', unread: true, activityAt: 100 });
  const poll = [...h.timers].find(([id]) => h.intervalDelays.get(id) === 3000)[1];
  await poll(); await h.flush();
  assert.match(headText(h), /^\[Coding \{4\}\]\s+HUD Desk/);
  // An agent filter with no session: no count and no range.
  const none = await harness(25, false, 'tap', 'claude');
  assert.match(headText(none), /^\[Coding\]\s+HUD Desk/);
  assert.equal(countLabel(none), '');
});

test('row 0 in the compact menu: the button with its count, the range at the end of the row', async () => {
  const h = await harness(25, false, 'tap', '', 0, true);
  for (const i of [1, 2]) Object.assign(h.threads[i], { state: 'idle', unread: true, activityAt: 100 });
  await h.menu(1001);
  const first = container(h, 'body').content.split('\n')[0];
  assert.match(first, /^. \[Coding \{2\}\]\s+HUD Desk 1\.0\.12\s+1-7 of 25$/);
});

test('row 0 in a pixel font: the same button, version and range drawn in the tile', async () => {
  const { fixture } = totalMail(() => ({ total: 56, totalExact: true }));
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'email'] }, storage: { module: 'email', 'list-text': 'terminus' }, mail: fixture });
  assert.equal(h.pages.at(-1).containerTotalNum, 5);
  const L = fineExports.fineListLayout('terminus');
  // Terminus holds 22 rows: row 0 and Filter leave 20 threads a page (the bridge's most).
  const reference = fineExports.fineListBase({ head: { button: '[Email {388}]', title: 'HUD Desk 1.0.12', count: '1-20 of 56' }, rows: [] }, 'terminus');
  const px = listScreen(h);
  // Row 0 right of the cursor cell: every pixel as the reference draws it.
  const band = image => { const out = []; for (let y = L.top; y < L.top + L.line; y++) for (let x = L.markerX; x < 576; x++) out.push(image[y * 576 + x] ? 1 : 0); return out.join(''); };
  assert.ok(band(reference).includes('1'));
  assert.equal(band(px), band(reference));
});

// Coding row 0 under the Sessions setting (coordinator, 2026-11-30): the range and the unread count
// count only the sessions the list shows, i.e. the Sessions setting (view-origin), then the agent and
// workspace filters; on page 1 and a later page.
test('row 0 Coding counts the sessions shown under the Sessions setting, on page 1 and page 2', async () => {
  // 12 plain CLI sessions outside Orca (4 unread), 6 Orca terminals (2 unread), all idle.
  const sessions = [
    ...Array.from({ length: 12 }, (_, i) => ({ handle: `local:claude:${i}`, title: `Outside ${i + 1}`, agent: i % 2 ? 'codex' : 'claude', state: 'idle',
      workspaceId: 'local:w', workspaceName: 'scratch', workspaceLabel: 'scratch', unread: i % 3 === 0 })),
    ...Array.from({ length: 6 }, (_, i) => ({ handle: `term_orca${i}`, title: `Orca ${i + 1}`, agent: 'codex', state: 'idle',
      workspaceId: 'w-orca', workspaceName: 'orca-glass', workspaceLabel: 'orca-glass', unread: i < 2 })),
  ];
  const h = await harness(0, false, 'tap', '', 0, false, '', '', '', { storage: { 'view-origin': 'outside' } });
  h.api.threads = async () => sessions.map(t => ({ ...t }));
  await h.menu(1001);
  assert.match(headText(h), /^\[Coding \{4\}\]\s+HUD Desk/);
  assert.equal(countLabel(h), '1-7 of 12');
  // Page 2 (Refresh leaves the cursor on row 1; the ninth swipe turns the page).
  for (let i = 0; i < 9; i++) await h.scroll('down');
  assert.equal(countLabel(h), '8-12 of 12');
  assert.match(headText(h), /^\[Coding \{4\}\]/, 'unread counts the whole list, not the page');
  assert.ok(menuItems(h).some(row => row.includes('Outside 12')) && !menuItems(h).some(row => row.includes('Orca 1')));
  // Orca: the six terminals, two unread.
  await h.phone().setSessionOrigin('orca'); await h.flush();
  assert.match(headText(h), /^\[Coding \{2\}\]\s+HUD Desk/);
  assert.equal(countLabel(h), '1-6 of 6');
  // All: eighteen sessions, six unread; page 2 of three.
  await h.phone().setSessionOrigin('all'); await h.flush();
  assert.match(headText(h), /^\[Coding \{6\}\]\s+HUD Desk/);
  assert.equal(countLabel(h), '1-7 of 18');
  // A phone change draws the list again with the cursor on row 0: the tenth swipe turns the page.
  for (let i = 0; i < 10; i++) await h.scroll('down');
  assert.equal(countLabel(h), '8-14 of 18');
  // With an agent as well (Outside Orca · Codex): the six Codex sessions outside Orca, two unread (4 and 10).
  await h.phone().setSessionOrigin('outside'); await h.phone().setProvider('codex'); await h.flush();
  assert.equal(countLabel(h), '1-6 of 6');
  assert.match(headText(h), /^\[Coding \{2\}\]\s+HUD Desk/);
});

// ---- Markdown tables fitted to the page (Eugene, 2026-11-30: "even when I used scientifica which is
// the smallest font the asci key tables still overflow") ----
// Through the real reader: a Reader document, an Email and a Chat message, in native text and in a
// pixel font, and a font change. Synthetic tables; the layout rules are in tests/table-fit.test.mjs.
const FIT_YEARS = ['FY2020A', 'FY2021A', 'FY2022A', 'FY2023A', 'FY2024E', 'FY2025E', 'FY2026E'];
const fitMoney = (label, values, cagr) => `| ${label} | ${values.join(' | ')} | ${cagr} |`;
const FIT_NINE = [
  `| Metric (US$ k) | ${FIT_YEARS.join(' | ')} | CAGR 20-26 |`,
  `|:--|${FIT_YEARS.map(() => '--:').join('|')}|--:|`,
  fitMoney('Recurring revenue', ['2,318.0', '4,077.9', '6,912.4', '10,850.2', '15,730.6', '21,904.1', '29,388.7'], '52.7%'),
  fitMoney('Gross margin (%)', ['51.7%', '55.0%', '58.4%', '61.3%', '63.8%', '65.5%', '66.9%'], 'n.m.'),
  fitMoney('Operating cash flow', ['(3,118.6)', '(2,904.4)', '(1,276.0)', '845.9', '3,512.7', '6,880.2', '10,415.0'], 'n.m.'),
  fitMoney('Headcount (FTE)', ['31', '54', '87', '122', '160', '205', '248'], '41.4%'),
].join('\n');
const FIT_THREE = [
  '| Term | Proposal | Comment |',
  '|---|---|---|',
  '| Valuation | US$120m pre-money, fully diluted including the enlarged option pool of 12% | Above the last round (US$85m) by 41%; see https://example.com/very/long/url/to/the/term/sheet/appendix |',
  '| Liquidation preference | 1x non-participating, pari passu with Series A | Market standard |',
].join('\n');
const fitDoc = () => ['# Five-year plan', '',
  ...Array.from({ length: 8 }, (_, i) => [`Paragraph ${i + 1}. Walk the section from the lower gate and note the drains, the steps and the signs in order.`, '']).flat(),
  FIT_NINE, '', 'Terms follow.', '', FIT_THREE, '', 'End of the plan.'].join('\n');
// A Reader fixture whose handbook is `doc`, saved at `position`.
function fitReader(doc, position) {
  const docs = readerFixture();
  docs.texts['doc-handbook'] = doc;
  Object.assign(docs.items.find(item => item.id === 'doc-handbook'), { position, length: doc.length });
  return docs;
}

test('module and live Settings previews turn reader pages in place and stop at the ends', async () => {
  const h = await readerHarness(fitReader(fitDoc(), 0));
  await h.pickRow(2);
  const phone = previewGestures(h);
  const settings = previewGestures(h, 'glasses-settings-canvas');
  const mounted = h.pages.at(-1);
  const first = container(h, 'body').content;
  const count = Number(container(h, 'hint').content.match(/\/(\d+)$/)[1]);
  assert.ok(count > 1);
  await phone.drag([[165, 80]]);
  assert.deepEqual(phone.cues, []);
  for (let page = 2; page <= count; page++) {
    const writes = h.upgrades.length;
    await phone.drag([[65, 80]]);
    assert.match(container(h, 'hint').content, new RegExp(`Pg${page}/${count}$`));
    assert.equal(h.upgrades.slice(writes).filter(c => c.containerName === 'body').length, 1);
  }
  const writes = h.upgrades.length;
  await phone.drag([[65, 80]]);
  assert.equal(h.upgrades.length, writes);
  assert.deepEqual(phone.cues, Array(count - 1).fill('←'));
  for (let page = count - 1; page >= 1; page--) {
    await settings.drag([[165, 80]]);
    assert.match(container(h, 'hint').content, new RegExp(`Pg${page}/${count}$`));
  }
  assert.equal(container(h, 'body').content, first);
  assert.equal(h.pages.at(-1), mounted);
  assert.deepEqual(settings.cues, Array(count - 1).fill('→'));
});

test('phone preview turns Coding answer pages (same path as PageDown); list swipes stay whole-page', async () => {
  // Coding opens through openReader (s.reader set): phone strip swipe → turnGlassPage → flipReader, as PageDown
  // and ring SCROLL do. Tap still does nothing on the strip.
  const h = await harness(10);
  h.api.history = async () => ({
    source: 'claude-transcript',
    text: '/ Fix the sync.\n> ' + Array.from({ length: 40 }, (_, i) => `Step ${i + 1}: detail for the retry plan.`).join('\n'),
  });
  await h.pick(2);
  await h.key('Home', { ctrlKey: true });
  await h.flush();
  const phone = previewGestures(h);
  const first = container(h, 'body').content;
  const count = Number(container(h, 'hint').content.match(/\/(\d+)$/)[1]);
  assert.ok(count > 1, `Coding answer should span pages, got Pg?/${count}`);
  assert.match(container(h, 'hint').content, /Pg1\//);
  await phone.drag([[65, 80]]); // left = next
  assert.match(container(h, 'hint').content, /Pg2\//);
  assert.notEqual(container(h, 'body').content, first);
  assert.deepEqual(phone.cues, ['←']);
  await h.key('PageUp');
  assert.equal(container(h, 'body').content, first);
  await h.key('PageDown');
  assert.match(container(h, 'hint').content, /Pg2\//);
  // Module list: swipe still turns whole pages (unchanged).
  await h.back();
  const list = previewGestures(h);
  const listPages = h.pages.length;
  const listBody = container(h, 'body').content;
  await list.drag([[65, 80]]);
  assert.equal(h.pages.length, listPages + 1);
  assert.notEqual(container(h, 'body').content, listBody);
  assert.deepEqual(list.cues, ['←']);
});

// The phone's preview as the ring (Eugene, 2026-12-10): every gesture goes down the ring's path (main.ts previewGesture).
// The Coding list (native text, aligned): row 0 is 28 px, the rows below are 27 px from y 28 (session-list.ts MENU_LEFT).
const nativeRowY = row => row === 0 ? 14 : 28 + (row - 1) * 27 + 13;
// The screen row of a session on the Coding list: its line in the body (row 1 is the body's first line).
const sessionRow = (h, title) => 1 + container(h, 'body').content.split('\n').findIndex(line => line.includes(title));
// The sessions the glasses opened, by handle (Coding opens a session's saved history).
function openedSessions(h) {
  const opened = [];
  const history = h.api.history;
  h.api.history = async (handle, ...rest) => { opened.push(handle); return history(handle, ...rest); };
  return opened;
}

test('phone preview: tap picks a row; double-tap goes back to the list, to the HUD, then exits', async () => {
  const h = await harness(10);
  const phone = previewGestures(h);
  const opened = openedSessions(h);
  const row = sessionRow(h, 'Session 4');
  assert.ok(row >= 3, `Session 4 on row ${row}`);
  assert.notEqual(cursorRow(h), row);
  const pages = h.pages.length;
  await phone.tap([300, nativeRowY(row)], false);
  assert.equal(h.pages.length, pages, 'nothing before the double-tap wait is over');
  assert.deepEqual(opened, []);
  await phone.elapse(280);
  await h.flush();
  assert.equal(cursorRow(h), row, 'the cursor moved to the tapped row first');
  assert.deepEqual(opened, ['terminal-4'], 'then the click opened that row');
  assert.ok(h.pages.length > pages, 'the session page');
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'hint'), 'a reader page');
  // Double-tap: one DOUBLE_CLICK (back to the list on the same row) and no CLICK.
  await phone.doubleTap();
  assert.ok(container(h, 'menu-cursor'), 'back on the list');
  assert.equal(cursorRow(h), row);
  assert.equal([...h.timeouts.values()].filter(t => t.delay === 280).length, 0, 'no tap waiting');
  assert.deepEqual(opened, ['terminal-4'], 'no click opened anything');
  // A tap below the last row is a plain click: the row under the cursor opens.
  await phone.tap([300, 285]);
  assert.deepEqual(opened, ['terminal-4', 'terminal-4']);
  await phone.doubleTap();
  assert.ok(container(h, 'menu-cursor'), 'back on the list');
  await phone.doubleTap();
  assert.ok(isHudPage(h.pages.at(-1)), 'the phone preview reaches the HUD even with the start switch off');
  assert.equal(h.exited(), 0);
  await phone.doubleTap();
  assert.equal(h.exited(), 1, 'double-tap on the HUD exits like a ring double-click');
});

test('phone preview: swipe up and down move the list cursor (the ring\'s SCROLL_TOP / SCROLL_BOTTOM), with an arrow', async () => {
  const h = await harness(10);
  const phone = previewGestures(h);
  const start = cursorRow(h);
  await phone.drag([[120, 140]], 200, 'pointerup', [120, 80]);
  assert.equal(cursorRow(h), start + 1, 'swipe down: one row down');
  await phone.drag([[120, 140]], 200, 'pointerup', [120, 80]);
  assert.equal(cursorRow(h), start + 2);
  await phone.drag([[120, 20]], 200, 'pointerup', [120, 80]);
  assert.equal(cursorRow(h), start + 1, 'swipe up: one row up');
  assert.deepEqual(phone.cues, ['↓', '↓', '↑']);
});

test('phone preview: a row tap in a pixel font (Terminus) moves the cursor to that row, then opens it', async () => {
  const native = await harness(10);
  const row = sessionRow(native, 'Session 6');
  const h = await harness(10, false, 'tap', '', 0, false, '', '', '', { storage: { 'list-text': 'terminus' } });
  await settle(h);
  assert.ok(h.pages.at(-1).imageObject?.length === 4, 'the list in tiles');
  const opened = openedSessions(h);
  const phone = previewGestures(h);
  const L = fineExports.fineListLayout('terminus');
  // The middle of the row, and its first and last pixel lines.
  for (const y of [L.top + row * L.line + Math.floor(L.line / 2)]) {
    await phone.tap([200, y]);
    await settle(h);
  }
  assert.deepEqual(opened, ['terminal-6'], `row ${row} at ${L.line} px a row from y ${L.top}`);
  await h.back();
  await settle(h);
  // The edges of the next row up choose that row, not its neighbours.
  const up = sessionRow(native, 'Session 5');
  for (const y of [L.top + up * L.line, L.top + (up + 1) * L.line - 1]) {
    await phone.tap([200, y]);
    await settle(h);
    await h.back();
    await settle(h);
  }
  assert.deepEqual(opened, ['terminal-6', 'terminal-5', 'terminal-5']);
});

test('phone preview: a tap on row 0 opens the module strip, a tap on row 0 picks it, a tap on a list row closes it and opens the row', async () => {
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'email'] }, storage: { module: 'coding' }, mail: mailFixture().fixture });
  const phone = previewGestures(h);
  await phone.tap([200, nativeRowY(0)]);
  assert.equal(container(h, 'head').content.trim(), '[Coding]  Email', 'the strip on row 0');
  // A left swipe on the open strip moves along it (not a page turn under it).
  const pages = h.pages.length;
  await phone.drag([[50, 80]]);
  assert.equal(h.pages.length, pages, 'no list page turned');
  assert.equal(container(h, 'head').content.trim(), 'Coding  [Email]');
  await phone.drag([[190, 80]]);
  assert.equal(container(h, 'head').content.trim(), '[Coding]  Email');
  // A tap on row 0 is the strip's click: the module on screen closes the strip.
  await phone.tap([200, nativeRowY(0)]);
  assert.match(container(h, 'head').content, /^\[Coding\]\s+HUD Desk/, 'row 0 as before');
  await phone.tap([200, nativeRowY(0)]);
  assert.equal(container(h, 'head').content.trim(), '[Coding]  Email', 'open again');
  const opened = openedSessions(h);
  const row = sessionRow(h, 'Session 2');
  await phone.tap([300, nativeRowY(row)]);
  assert.deepEqual(opened, ['terminal-2'], 'the strip closed and the row opened');
});

test('phone preview: hold opens the long-press menu on a list; on a conversation it talks (LONG_PRESS, then the release)', async () => {
  const h = await harness(2, true, 'hold');
  const phone = previewGestures(h);
  const menuLabels = [...h.pages.at(-1).menuObject.menuItems.map(item => item.itemName)];
  const lift = await phone.hold();
  // The firmware's popup cannot be opened by an app: the phone opens the same actions as a list (Ctrl+,).
  assert.deepEqual(container(h, 'body').content.split('\n').map(line => line.replace(/^[> ] /, '')).slice(0, menuLabels.length), menuLabels);
  await lift();
  assert.deepEqual(h.mic, [], 'no talk on a list');
  await phone.doubleTap();
  assert.ok(container(h, 'menu-cursor'), 'double-tap returns to the list');
  // A Coding conversation: hold talks, as on the ring (hold mode: listening until the lift).
  h.api.thread = async () => ({ text: '> Line 1' });
  await h.pick(2);
  const talk = await phone.hold();
  assert.equal(voiceHint(h), 'Listening… release to review');
  assert.deepEqual(h.mic, [true]);
  h.audio();
  await talk();
  assert.deepEqual(h.mic, [true, false], 'the lift is LONG_PRESS_RELEASE');
  assert.match(voiceHint(h) ?? '', /send|review|edit/i);
});

test('a ring or phone preview hold reports unavailable voice on each talk page', async () => {
  const { chat } = chatFixture();
  const ai = fakeAi([chatRecord({ id: 'trail', title: 'Trail plan', item: null })]);
  for (const module of ['coding', 'chat', 'ai']) {
    const h = await moduleHarness({
      capabilities: { ...aiCaps, voice: false }, storage: { module, lang: 'en' }, chat, ai: ai.api,
    });
    if (module === 'coding') await h.pick(2);
    else await h.pickRow(2);
    await h.flush();
    assert.ok(container(h, 'voice'), `${module} opened a talk page`);
    const body = container(h, 'body').content;
    const before = container(h, 'voice').content;
    const pages = h.pages.length;
    const status = () => h.upgrades.findLast(u => u.containerName === 'voice')?.content;
    h.press();
    await h.flush();
    assert.match(status(), /Voice is off on your PC/, module);
    assert.doesNotMatch(container(h, 'hint').content, /Tap&Hold/, module);
    h.release();
    await h.flush();
    const phone = previewGestures(h);
    assert.ok(await phone.elapse(4000), module);
    assert.equal(status(), before, module);
    const lift = await phone.hold();
    assert.match(status(), /Voice is off on your PC/, module);
    await lift();
    assert.deepEqual(h.mic, [], module);
    assert.equal(h.pages.length, pages, module);
    assert.equal(container(h, 'body').content, body, module);
    if (module === 'chat') {
      await h.key('r');
      assert.match(voiceBody(h), /^Reply to: Sample group 1/);
    }
  }
});

test('phone preview: a tap on a text page is a plain click (the keys page closes) on both module and Settings previews', async () => {
  const h = await harness(10);
  const phone = previewGestures(h);
  await h.key('?');
  assert.ok(h.pages.at(-1).imageObject?.length, 'the keys page');
  const keysPages = h.pages.length;
  await phone.tap([100, 100]);
  assert.ok(h.pages.length > keysPages, 'redrawn');
  assert.ok(container(h, 'menu-cursor'), 'the click left the keys page for the list');
  // Settings > Glasses preview uses the exact same gesture handler.
  const settings = previewGestures(h, 'glasses-settings-canvas');
  await h.key('?');
  assert.ok(h.pages.at(-1).imageObject?.length, 'the keys page again');
  const keysPages2 = h.pages.length;
  await settings.tap([100, 100]);
  assert.ok(h.pages.length > keysPages2, 'Settings preview tap closes the keys page');
  assert.ok(container(h, 'menu-cursor'), 'back on the list');
});

// Settings > Glasses preview (#glasses-settings-canvas) shares bindPreviewGestures with the module page's preview:
// one test per gesture verifying it drives the exact same glasses events as the module preview (including on the HUD).
test('Settings preview gesture (tap): picks a list row and opens the selected module from the HUD, matching the module preview', async () => {
  const h = await moduleHarness({
    storage: { 'hud-start': 'on' },
    capabilities: { modules: ['coding', 'email', 'chat'] },
    mail: mailFixture().fixture,
    chat: chatFixture().chat,
  });
  assert.ok(isHudPage(h.pages.at(-1)), 'starts on HUD');
  const settings = previewGestures(h, 'glasses-settings-canvas');
  // Tap on HUD -> CLICK_EVENT -> opens the selected module (Coding).
  await settings.tap([288, 144]);
  await h.flush();
  assert.ok(!isHudPage(h.pages.at(-1)), 'tap on Settings HUD preview opens the selected module');
  assert.ok(container(h, 'menu-cursor'), 'opened the Coding list');
  // Tap on a list row -> moves cursor to that row and clicks it, same as module preview.
  const opened = openedSessions(h);
  const row = sessionRow(h, 'Session 2');
  await settings.tap([300, nativeRowY(row)]);
  await h.flush();
  assert.deepEqual(opened, ['terminal-2'], 'tap on Settings preview opens the tapped session row');
});

test('Settings preview gesture (double-tap): goes back from a reader/list to the HUD, then exits on the HUD, matching the module preview', async () => {
  const h = await harness(10);
  const settings = previewGestures(h, 'glasses-settings-canvas');
  await h.pick(2);
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'hint'), 'on a session reader page');
  await settings.doubleTap();
  assert.ok(container(h, 'menu-cursor'), 'double-tap returns to the list');
  await settings.doubleTap();
  assert.ok(isHudPage(h.pages.at(-1)), 'double-tap on the list opens the HUD');
  assert.equal(h.exited(), 0);
  await settings.doubleTap();
  assert.equal(h.exited(), 1, 'double-tap on the HUD exits like the ring and module preview');
});

test('Settings preview gesture (hold): opens the HUD long-press menu (HUD style, Text size, Night mode) and talks on a conversation', async () => {
  const h = await moduleHarness({
    storage: { 'hud-start': 'on' },
    capabilities: { modules: ['coding', 'email'] },
    mail: mailFixture().fixture,
  });
  assert.ok(isHudPage(h.pages.at(-1)), 'starts on HUD');
  const settings = previewGestures(h, 'glasses-settings-canvas');
  const liftHud = await settings.hold();
  const hudMenuRows = container(h, 'body').content.split('\n').map(line => line.replace(/^[> ] /, ''));
  assert.ok(hudMenuRows.some(r => r.startsWith('HUD style:')), `HUD menu includes HUD style: ${hudMenuRows.join(', ')}`);
  assert.ok(hudMenuRows.some(r => r.startsWith('Text size:')), `HUD menu includes Text size: ${hudMenuRows.join(', ')}`);
  assert.ok(hudMenuRows.some(r => r.startsWith('Night mode:')), `HUD menu includes Night mode: ${hudMenuRows.join(', ')}`);
  await liftHud();
  assert.deepEqual(h.mic, [], 'no talk on HUD menu hold');

  // Hold on a Coding conversation talks and releases on lift, same as module preview.
  const hTalk = await harness(2, true, 'hold');
  hTalk.api.thread = async () => ({ text: '> Line 1' });
  await hTalk.pick(2);
  const settingsTalk = previewGestures(hTalk, 'glasses-settings-canvas');
  const releaseTalk = await settingsTalk.hold();
  assert.equal(voiceHint(hTalk), 'Listening… release to review');
  assert.deepEqual(hTalk.mic, [true]);
  hTalk.audio();
  await releaseTalk();
  assert.deepEqual(hTalk.mic, [true, false], 'hold release sends LONG_PRESS_RELEASE');
});

test('Settings preview gesture (swipes): moves the HUD rail ball in all four directions and scrolls/pages lists, matching the module preview', async () => {
  const h = await moduleHarness({
    storage: { 'hud-start': 'on' },
    capabilities: { modules: ['coding', 'email', 'chat'] },
    mail: mailFixture().fixture,
    chat: chatFixture().chat,
  });
  assert.ok(isHudPage(h.pages.at(-1)), 'starts on HUD');
  const settings = previewGestures(h, 'glasses-settings-canvas');
  // Swipe down (SCROLL_BOTTOM) -> moves rail ball from Coding to Email; tap confirms Email opens.
  await settings.drag([[120, 140]], 200, 'pointerup', [120, 80]);
  await settings.tap([288, 144]);
  await h.flush();
  assert.match(container(h, 'head').content, /^\[Email\b/, 'swipe down moved HUD rail ball to Email');
  // Return to HUD (ball starts on active module Email): swipe left -> Chat (Messaging).
  await settings.doubleTap();
  assert.ok(isHudPage(h.pages.at(-1)));
  await settings.drag([[60, 80]], 200, 'pointerup', [120, 80]); // left -> Messaging
  await settings.tap([288, 144]);
  await h.flush();
  assert.match(container(h, 'head').content, /^\[Messaging\b/, 'horizontal left swipe moved HUD rail ball to Messaging');
  // Return to HUD (ball on Messaging): swipe right -> Email, swipe up -> Coding.
  await settings.doubleTap();
  assert.ok(isHudPage(h.pages.at(-1)));
  await settings.drag([[180, 80]], 200, 'pointerup', [120, 80]); // right -> Email
  await settings.drag([[120, 20]], 200, 'pointerup', [120, 80]); // up -> Coding
  await settings.tap([288, 144]);
  await h.flush();
  assert.match(container(h, 'head').content, /^\[Coding\b/, 'right + up swipes moved HUD rail ball to Coding');

  // On a list, vertical swipes move the cursor and horizontal swipes turn pages, same as module preview.
  const hList = await harness(10);
  const sList = previewGestures(hList, 'glasses-settings-canvas');
  const startRow = cursorRow(hList);
  await sList.drag([[120, 140]], 200, 'pointerup', [120, 80]);
  assert.equal(cursorRow(hList), startRow + 1, 'swipe down moves list cursor down');
  await sList.drag([[120, 20]], 200, 'pointerup', [120, 80]);
  assert.equal(cursorRow(hList), startRow, 'swipe up moves list cursor up');
  const listPages = hList.pages.length;
  await sList.drag([[60, 80]]);
  assert.equal(hList.pages.length, listPages + 1, 'swipe left turns list page');
  assert.deepEqual(sList.cues, ['↓', '↑', '←']);
});

test('native turns capture swipes on blank text and replace the fitted body once', async () => {
  const table = ['| Technique | Proposal | Comment |', '|---|---|---|',
    ...Array.from({ length: 10 }, (_, i) =>
      `| Survey ${i + 1} | Review the measurements with the field team at the next workshop and repeat the check quarterly | See https://example.com/very/long/path/to/the/synthetic/field/station/handbook |`),
  ].join('\n');
  const doc = [table, 'Section one\u2028Section two\u2029Section three',
    ...Array.from({ length: 9 }, () => '測'.repeat(27)), 'End of the plan.'].join('\n');
  const h = await readerHarness(fitReader(doc, 0));
  await h.pickRow(2);
  const mounted = h.pages.at(-1);
  const body = mounted.textObject.find(c => c.containerName === 'body');
  const renderedRows = text => text.split(/[\n\u2028\u2029]/u)
    .reduce((count, row) => count + Math.max(1, Math.ceil(nativeWidth(row) / nativeWrapWidth)), 0);
  const count = Number(container(h, 'hint').content.match(/\/(\d+)$/)[1]);
  const assertPage = content => {
    assert.ok(renderedRows(content) <= body.height / 27, content);
    assert.doesNotMatch(content, /[\u2028\u2029]/u, 'rendered breaks must be included in the page budget');
  };
  assertPage(container(h, 'body').content);
  assert.equal(body.isEventCapture, 0);
  assert.deepEqual([...mounted.textObject].filter(c => c.isEventCapture).map(c => c.content), [' ']);
  const visible = [container(h, 'body').content];
  for (let page = 1; page < count; page++) {
    const before = h.upgrades.length;
    await h.scroll('down');
    assert.equal(h.pages.at(-1), mounted, 'swiping keeps the native page mounted');
    const writes = h.upgrades.slice(before).filter(c => c.containerName === 'body');
    assert.equal(writes.length, 1, `turn to page ${page + 1}`);
    assertPage(writes[0].content);
    visible.push(writes[0].content);
  }
  assert.match(visible.join('\n'), /Section one\nSection two\nSection three/);
  assert.ok(visible[0].startsWith('| Technique'), 'table still renders in columns');
});

test('Tables fitted: a Reader document\'s 9-column table shows as Header: value blocks in native text, at its saved place', async () => {
  const doc = fitDoc();
  const h = await readerHarness(fitReader(doc, doc.indexOf('| Headcount (FTE)')));
  await h.pickRow(2);
  const rows = container(h, 'body').content.split('\n');
  for (const row of rows) assert.ok(nativeWidth(row) <= nativeWrapWidth, `${nativeWidth(row)} px: ${row}`);
  // The page holding the saved place shows that row's block (1.0.128 wrapped the raw '| ... |' row).
  assert.ok(rows.some(row => /^Metric \(US\$ k\):\s+Headcount \(FTE\)$/.test(row)), rows.join('\n'));
  assert.ok(!rows.some(row => row.includes('|')), 'no raw table row');
});

test('Tables fitted: a Reader document in Terminus opens at its place in the fitted table; a font change fits it again', async () => {
  const doc = fitDoc();
  const position = doc.indexOf('| Operating cash flow');
  const h = await readerHarness(fitReader(doc, position), { storage: { 'reader-text': 'terminus', 'reader-font': 'terminus' } });
  const layout = font => {
    const shown = fineExports.fitMarkdownTables(doc, fineExports.pixelTableFit(font));
    const { textWidth, rows } = fineExports.fineLayout(font);
    const pages = textExports.readerPages(shown, fineExports.fineMeasure(font), textWidth, rows, Infinity)
      .map(page => ({ ...page, userTurns: page.userTurns.map(() => 0) }));
    for (const page of pages) for (const row of page.text.split('\n')) assert.ok(fineExports.fineMeasure(font)(row) <= textWidth, `${font}: ${row}`);
    return { shown, pages };
  };
  const terminus = layout('terminus');
  const at = readerModuleExports.pageForPosition(doc, terminus.shown, terminus.pages, position);
  assert.match(terminus.pages[at].text, /^Operating/m, 'the page shows the row of the saved place');
  await h.pickRow(2);
  // The handbook is a PDF from the text layer: its status row names the engine (pdf-engine, 2026-11-30).
  const tiles = (font, { pages }, page) => JSON.stringify(fineExports.renderFineScreen(pages[page], font,
    { left: 'Text layer (local)', right: `Pg${page + 1}/${pages.length}` }, 15, 'none', true));
  assert.equal(JSON.stringify(sentFineTiles(h)), tiles('terminus', terminus, at));
  // Scientifica from the phone: the stored text is fitted again for its 114 columns, on the page that
  // holds the first character of the Terminus page.
  await h.phone().setReaderFont('scientifica'); await h.flush();
  const scientifica = layout('scientifica');
  assert.notEqual(scientifica.shown, terminus.shown);
  const atScientifica = readerModuleExports.pageForPosition(doc, scientifica.shown, scientifica.pages,
    readerModuleExports.positionOfPage(doc, terminus.shown, terminus.pages, at));
  assert.equal(JSON.stringify(sentFineTiles(h)), tiles('scientifica', scientifica, atScientifica));
});

test('Tables fitted: a 3-column table in an Email keeps its columns in native text, its long cells wrapped inside them', async () => {
  const { fixture, messages } = mailFixture();
  messages[1].text = `Proposal below.\n\n${FIT_THREE}\n\nRegards.`;
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'email'] }, storage: { module: 'email' }, mail: fixture });
  await h.pickRow(2);
  const rows = [];
  for (let page = 0; page < 3; page++) { rows.push(...container(h, 'body').content.split('\n')); await h.scroll('down'); }
  const table = rows.filter(row => row.startsWith('|'));
  assert.ok(table.length >= 9, table.join('\n'));
  const bars = row => { const xs = []; let x = 0; for (const ch of row) { if (ch === '|') xs.push(x); x += nativeWidth(ch); } return xs; };
  for (const row of rows) assert.ok(nativeWidth(row) <= nativeWrapWidth, `${nativeWidth(row)} px: ${row}`);
  // Every table row has its four bars where the first has them, to within one 5 px space.
  for (const row of table) bars(row).forEach((x, i) => assert.ok(bars(row).length === 4 && Math.abs(x - bars(table[0])[i]) <= 5, row));
  assert.ok(table.some(row => /^\| preference\s+\|/.test(row)), 'the first column wraps under itself');
});

test('Tables fitted: a table in a Chat message fits the page in native text (Chat had no table layout before)', async () => {
  const { chat, messages } = chatFixture();
  messages[0].text = `Numbers:\n${FIT_NINE}`;
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat' }, chat });
  await h.pickRow(2);
  const rows = container(h, 'body').content.split('\n');
  assert.equal(rows[0], '> Fixture sender: Numbers:');
  assert.match(rows[1], /^ {2}Metric \(US\$ k\):\s+Recurring revenue$/);
  for (const row of rows) assert.ok(nativeWidth(row) <= nativeWrapWidth, `${nativeWidth(row)} px: ${row}`);
});

// ---- The glasses' list page on the phone (Eugene, 2026-12-01: "I want to be able to select the sessions from the
// phone ... select individual emails on my phone ... select each chat from the phone app ... just show whatever
// is visible on the G2"). main.ts glassesList and openRowFromPhone against the stub glasses; invented rows only.
// A plain copy: the controller runs in its own VM realm, whose arrays deepEqual refuses.
const phoneRows = (h, module) => JSON.parse(JSON.stringify(h.phone().glassesList(module)));
const phoneCursor = list => list.rows.findIndex(row => row.cursor);

test('phone Sessions: the rows of the glasses\' Coding page, following its cursor, page and filter', async () => {
  const h = await moduleHarness();
  const list = phoneRows(h, 'coding');
  // Native: seven sessions under the two filter rows; the filter rows stay on the phone's Filters card.
  assert.equal(list.rows.length, 7);
  assert.equal(list.count, container(h, 'menu-count').content.trim());
  assert.equal(list.count, '1-7 of 15');
  const body = container(h, 'body').content;
  let at = -1;
  for (const row of list.rows) {
    const next = body.indexOf(row.title);
    assert.ok(next > at, `${row.title} in the glasses' order`);
    at = next;
  }
  assert.deepEqual(list.rows.map(row => row.key), Array.from({ length: 7 }, (_, i) => `terminal-${i}`));
  assert.ok(list.rows.every(row => row.right === '[Codex]' && row.marker === '?'), 'the glasses\' marks and right column');
  // Row 0 then the two filter rows: no session under the cursor yet; four swipes reach the second session.
  assert.equal(phoneCursor(list), -1);
  const renders = () => h.phoneCalls.filter(([kind]) => kind === 'renderLists').length;
  const before = renders();
  for (let i = 0; i < 4; i++) await h.scroll('down');
  assert.ok(renders() >= before + 4, 'every cursor move tells the phone');
  assert.equal(phoneCursor(phoneRows(h, 'coding')), 1);
  // Past the last row: the next page, on the phone too.
  for (let i = 0; i < 6; i++) await h.scroll('down');
  const next = phoneRows(h, 'coding');
  assert.equal(next.count, '8-14 of 15');
  assert.deepEqual(next.rows.map(row => row.key), Array.from({ length: 7 }, (_, i) => `terminal-${i + 7}`));
  // A filter from the phone: the glasses' list is drawn again, and so is the card (no Claude sessions here).
  await h.phone().setProvider('claude');
  await h.flush();
  assert.deepEqual(phoneRows(h, 'coding').rows, []);
});

test('phone Sessions: a tap opens that session on the glasses through the list\'s own click, and back returns to its row', async () => {
  const h = await moduleHarness();
  const key = phoneRows(h, 'coding').rows[2].key;
  await h.phone().openGlassesRow('coding', key);
  await h.flush();
  assert.match(container(h, 'body').content, /Content terminal-2/);
  // The cursor moved to the opened row, so the card marks it while the session is open, and back lands on it.
  assert.equal(phoneCursor(phoneRows(h, 'coding')), 2);
  await h.back();
  assert.equal(phoneCursor(phoneRows(h, 'coding')), 2);
  // From inside a session the phone still opens another row of the page the glasses go back to.
  await h.pickRow(4);
  assert.match(container(h, 'body').content, /Content terminal-1/);
  await h.phone().openGlassesRow('coding', phoneRows(h, 'coding').rows[0].key);
  await h.flush();
  assert.match(container(h, 'body').content, /Content terminal-0/);
  await assert.rejects(h.phone().openGlassesRow('coding', 'no-such-session'), /no longer on the glasses/);
  await assert.rejects(h.phone().openGlassesRow('email', 'work:x'), /no longer on the glasses/);
});

test('phone Mail: the glasses\' Email page with unread marks; a tap opens the thread there (marked read, as on the glasses)', async () => {
  const { fixture } = mailFixture();
  const read = [];
  const markRead = fixture.read;
  fixture.read = async (...args) => { read.push(args); return markRead(...args); };
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'email'] }, storage: { module: 'email' }, mail: fixture });
  const list = phoneRows(h, 'email');
  assert.ok(list.rows.length >= 7, `${list.rows.length} thread rows`);
  assert.deepEqual(list.rows.slice(0, 2).map(row => row.key), ['work:page0-0', 'work:page0-1']);
  assert.ok(list.rows.every(row => row.marker === '/' && row.title === 'Test Desk - Field survey'));
  assert.equal(list.count, container(h, 'menu-count').content.trim());
  const body = container(h, 'body').content.split('\n');
  assert.equal(body.filter(line => line.includes('Field survey')).length, list.rows.length, 'one card row per thread row');
  await h.phone().openGlassesRow('email', 'work:page0-1');
  await h.flush();
  assert.match(container(h, 'body').content, /Survey line/);
  assert.equal(read.length, 1);
  assert.equal(phoneCursor(phoneRows(h, 'email')), 1);
});

test('phone Chats: the glasses\' Messaging page; a tap opens the chat there and an unread one is marked read', async () => {
  const { chat, reads, marked, rows } = chatFixture();
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat' }, chat });
  const list = phoneRows(h, 'chat');
  assert.deepEqual(list.rows.map(row => row.key), rows.slice(0, 8).map(row => row.id));
  assert.deepEqual(list.rows.map(row => row.marker), rows.slice(0, 8).map(row => row.unread ? '/' : '-'));
  assert.match(list.rows[0].right, /\|Signal\]$/);
  await h.phone().openGlassesRow('chat', 'fixture-2');
  await h.flush();
  assert.equal(reads.at(-1), 'fixture-2');
  assert.deepEqual(marked, ['fixture-2']);
  // A network filter from the phone: back on the glasses' list, the card follows it.
  await h.back();
  await h.phone().toggleChatNetwork('Signal', ['Signal', 'Telegram', 'WhatsApp']);
  await h.flush();
  assert.ok(phoneRows(h, 'chat').rows.length > 0);
  // From all networks, one tap leaves that network out (chat.ts toggle).
  assert.ok(phoneRows(h, 'chat').rows.every(row => !/\|Signal\]$/.test(row.right)), 'no Signal');
});

test('phone AI chat delete: the chat open on the glasses closes to the AI Chat list; a list on screen reads again', async () => {
  const fake = fakeAi([chatRecord({ id: 'first', title: 'First fixture chat', item: null }), chatRecord({ id: 'second', title: 'Second fixture chat', item: null })]);
  const h = await moduleHarness({ capabilities: aiCaps, storage: { module: 'ai' }, ai: fake.api });
  await h.pickRow(3);
  assert.doesNotMatch(container(h, 'head').content, /^\[AI Chat\]/, 'the chat is open');
  await h.phone().deleteAiChat('first');
  await h.flush();
  assert.deepEqual(fake.calls.filter(([verb]) => verb === 'delete'), [['delete', 'first']]);
  assert.match(container(h, 'head').content, /^\[AI Chat\]/);
  assert.doesNotMatch(container(h, 'body').content, /First fixture chat/);
  assert.match(container(h, 'body').content, /Second fixture chat/);
  // Not open: the list on screen is read again in place.
  await h.phone().deleteAiChat('second');
  await h.flush();
  assert.doesNotMatch(container(h, 'body').content, /Second fixture chat/);
  // A delete on the glasses tells the phone's Recent chats to read again.
  fake.chats.push(chatRecord({ id: 'third', title: 'Third fixture chat', item: null }));
  await h.menu(1001);
  await h.scroll('down');
  await h.menu(1123);
  await h.scroll('up');
  await h.tap();
  assert.deepEqual(fake.calls.filter(([verb]) => verb === 'delete').at(-1), ['delete', 'third']);
  assert.equal(h.phoneCalls.filter(([kind]) => kind === 'refreshAiChats').length, 1);
});

// ---- Send to a chat on the glasses (Eugene, 2026-12-02: "I was hoping that from the g2's context menu, I would
// be able to share the article to the messaging module so you can share directly to friends") ----
// A Reader document's long-press row opens the Messaging list as a picker (same rows, Filter by Network,
// paging) under its own row 0; a chat opens the review page; a click sends once, a double-click goes back.
// Synthetic chats and documents; the bridge calls are stubs (nothing is sent anywhere).
function shareHarness({ capabilities = {}, storage = {}, answer, article = null } = {}) {
  const fixture = chatFixture();
  // Each chat's cap (2026-12-02; the bridge's shareLimit): Sample group 1 (Signal) as Signal's, Sample
  // group 2 (Telegram) as Telegram's; the rest send none (an older bridge: 4,000).
  fixture.rows[0].shareLimit = { text: 65_536, caption: 65_536 };
  fixture.rows[1].shareLimit = { text: 4_096, caption: 1_024 };
  const shares = [];
  fixture.chat.share = async (chatId, readerId, text, sendId, attach = false) => {
    shares.push({ chatId, readerId, text, sendId, ...(attach && { attach }) });
    return answer ? answer() : { ok: true };
  };
  const docs = readerFixture();
  const sources = [];
  // article: the web article's text from a bridge after 1.0.154 (body, textFile); without it the
  // 1.0.154 answer (title and link only).
  docs.reader.share = async id => {
    sources.push(id);
    return id === 'doc-journal' ? { ok: true, id, title: 'Field journal', url: 'https://example.org/field-journal?gift=1', ...(article ?? {}) }
      : { ok: true, id, title: 'Trail handbook', file: { name: 'Trail handbook.pdf', type: 'application/pdf', size: 1_234_567 } };
  };
  return moduleHarness({ capabilities: { modules: ['coding', 'chat', 'reader'], readerEngines: docs.engines, chatShare: true, ...capabilities },
    storage: { module: 'reader', ...storage }, chat: fixture.chat, reader: docs.reader })
    .then(h => ({ h, shares, sources, lists: fixture.lists, docs }));
}
const SHARE_FOOTER = 'Converted on Even G2 with HUD Desk · https://eugene8080.github.io/hud-desk/';
// The '>' row of the list on screen now (its own page's cursor writes only).
const shareCursor = h => container(h, 'menu-cursor').content.split(/\n/).findIndex(row => row.startsWith('>'));

test('Send to a chat: the document menu row opens the Messaging list under its own row 0; paging and a read-only chat', async () => {
  const { h, lists, sources } = await shareHarness();
  await h.pickRow(1); // Field journal
  assert.ok(readerOpen(h));
  const rows = menuRowsOf(h);
  assert.deepEqual(rows.find(([id]) => id === 1122), [1122, 'Send to a chat…']);
  assert.ok(rows.findIndex(([id]) => id === 1122) < rows.findIndex(([id]) => id === 1114), 'before Delete');
  await h.menu(1122);
  await h.flush();
  assert.deepEqual(sources, ['doc-journal'], 'what the message carries is read while the chats load');
  assert.equal(container(h, 'head').content, '[Send to a chat]');
  assert.match(container(h, 'menu-count').content, /1-8 of many$/);
  const body = container(h, 'body').content.split('\n').map(row => row.trim());
  assert.equal(body[0], 'Filter');
  assert.equal(body[1], 'Sample group 1');
  assert.equal(body.length, 9);
  assert.equal(shareCursor(h), 2, 'the cursor starts on the first chat');
  assert.equal(h.storage.get('module'), 'reader', 'still the Reader module');
  // Down past the last chat: the next page, cursor on its first chat.
  for (let i = 0; i < 8; i++) await h.scroll('down');
  await h.flush();
  assert.equal(lists.at(-1).page, 1);
  assert.match(container(h, 'menu-count').content, /9-10 of many$/);
  assert.equal(shareCursor(h), 2);
  // Sample group 10 is read-only: a note in row 0's count place, no review.
  await h.pickRow(3);
  assert.match(container(h, 'menu-count').content, /Read-only chat$/);
  assert.equal(container(h, 'head').content, '[Send to a chat]');
  // Up from the Filter row goes back a page (row 0 is never picked); on page 0 it stays on Filter.
  await h.scroll('up');
  await h.scroll('up');
  await h.flush();
  assert.equal(lists.at(-1).page, 0);
  assert.equal(shareCursor(h), 9, 'the last chat of the page before');
  for (let i = 0; i < 9; i++) await h.scroll('up');
  await h.flush();
  assert.equal(shareCursor(h), 1, 'on Filter; row 0 is skipped');
  // Double-click: back to the document.
  await h.back();
  assert.ok(readerOpen(h));
  // Not offered without the bridge route, or without Messaging.
  for (const capabilities of [{ chatShare: false }, { modules: ['coding', 'reader'] }]) {
    const { h: other } = await shareHarness({ capabilities });
    await other.pickRow(1);
    assert.equal(menuRowsOf(other).some(([id]) => id === 1122), false, JSON.stringify(capabilities));
  }
});

test('Send to a chat: Filter by Network from the picker comes back to the picker with the filter saved', async () => {
  const { h, lists } = await shareHarness();
  await h.pickRow(1);
  await h.menu(1122);
  await h.flush();
  await h.pickRow(1); // Filter
  await h.flush();
  assert.deepEqual(choiceRows(h).slice(0, 3).map(row => row.trim()), ['> Done', '[x] All networks', '[x] Signal']);
  await h.pickRow(2); // Signal off
  await h.flush();
  await h.pickRow(0); // Done
  await h.flush();
  assert.equal(container(h, 'head').content, '[Send to a chat]');
  assert.deepEqual(lists.at(-1).picks, ['Telegram', 'WhatsApp']);
  assert.equal(h.storage.get('chat-networks'), JSON.stringify(['Telegram', 'WhatsApp']));
  assert.equal(shareCursor(h), 1);
  assert.equal(container(h, 'body').content.split('\n')[1].trim(), 'Sample group 2');
});

// Unread first (Eugene, 2026-12-02: "messaging: I want an option in the filter menu to sort by unread both in
// the g2 and the app"): Filter by Network's sort row while the bridge sorts (capabilities.chatSort); one saved
// order ('chat-sort', beside 'chat-networks') for the glasses, the phone and both Send to a chat pickers.
// Invented chats: Sample groups 1, 3, 5, 7 and 9 are unread.
const SORTING = { modules: ['coding', 'chat'], chatSort: ['recent', 'unread'] };
const chatTitles = h => [...container(h, 'body').content.matchAll(/Sample group (\d+)/g)].map(m => Number(m[1]));

test('Unread first: the Filter by Network sort row and the phone share one saved order; the bridge sorts the pages', async () => {
  const { chat, lists } = chatFixture();
  const h = await moduleHarness({ capabilities: SORTING, storage: { module: 'chat' }, chat });
  // Nothing saved: Recent, and the list asks with no ?sort= (the request an older bridge has always had).
  assert.deepEqual(lists.at(-1), { page: 0, picks: [] });
  assert.deepEqual([h.phone().chatSortOffered(), h.phone().chatSort()], [true, 'recent']);
  assert.deepEqual(chatTitles(h), [1, 2, 3, 4, 5, 6, 7, 8]);
  await h.pickRow(1); // Filter by Network opens on Done, the sort row above it
  assert.deepEqual(choiceRows(h).slice(0, 3).map(row => row.trim()), ['Sort: [Recent] Unread first', '> Done', '[x] All networks']);
  await h.pickRow(0); // the sort row: the next order, the cursor stays on the row
  assert.equal(choiceRows(h)[0], '> Sort: Recent [Unread first]');
  assert.equal(h.storage.get('chat-sort'), 'unread');
  assert.equal(h.phone().chatSort(), 'unread');
  await h.pickRow(1); // Done: the list again from its first page, unread first
  assert.deepEqual(lists.at(-1), { page: 0, picks: [], sort: 'unread' });
  assert.deepEqual(chatTitles(h), [1, 3, 5, 7, 9, 2, 4, 6]);
  // A network row on Filter by Network keeps its place under the sort row: Signal off, Filter's summary follows.
  await h.pickRow(1);
  await h.pickRow(3); // '[x] Signal'
  assert.equal(h.storage.get('chat-networks'), '["Telegram","WhatsApp"]');
  await h.pickRow(1); // Done
  assert.deepEqual(lists.at(-1), { page: 0, picks: ['Telegram', 'WhatsApp'], sort: 'unread' });
  // The phone's choice: saved once for both, the glasses' list read again from its first page.
  await h.phone().setChatSort('recent');
  await h.flush();
  assert.equal(h.storage.get('chat-sort'), 'recent');
  assert.deepEqual(lists.at(-1), { page: 0, picks: ['Telegram', 'WhatsApp'] });
  await h.phone().setChatSort('unread');
  await h.flush();
  assert.deepEqual(lists.at(-1), { page: 0, picks: ['Telegram', 'WhatsApp'], sort: 'unread' });
  // A restart reads the saved order: the first list asks for it, the phone shows it.
  const restored = await moduleHarness({ capabilities: SORTING, storage: Object.fromEntries(h.storage), chat });
  assert.deepEqual(lists.at(-1), { page: 0, picks: ['Telegram', 'WhatsApp'], sort: 'unread' });
  assert.equal(restored.phone().chatSort(), 'unread');
  // The phone's Send to a chat picker lists every network, in the saved order.
  await restored.phone().recentChats(0);
  assert.deepEqual(lists.at(-1), { page: 0, picks: [], sort: 'unread' });
});

test('Unread first on a bridge that does not sort: no sort row, no ?sort=, the saved order is kept for later', async () => {
  const { chat, lists } = chatFixture();
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat', 'chat-sort': 'unread' }, chat });
  assert.deepEqual(lists.at(-1), { page: 0, picks: [] });
  assert.deepEqual([h.phone().chatSortOffered(), h.phone().chatSort()], [false, 'recent']);
  assert.deepEqual(chatTitles(h), [1, 2, 3, 4, 5, 6, 7, 8]);
  await h.pickRow(1);
  assert.deepEqual(choiceRows(h).slice(0, 2).map(row => row.trim()), ['> Done', '[x] All networks']);
  await h.pickRow(2); // '[x] Signal': the network rows are where they were before the option
  assert.equal(h.storage.get('chat-networks'), '["Telegram","WhatsApp"]');
  await h.phone().recentChats(0);
  assert.deepEqual(lists.at(-1), { page: 0, picks: [] });
  // Nothing overwrote the saved choice: a bridge that sorts uses it again.
  assert.equal(h.storage.get('chat-sort'), 'unread');
  const later = await moduleHarness({ capabilities: SORTING, storage: Object.fromEntries(h.storage), chat });
  assert.equal(later.phone().chatSort(), 'unread');
  assert.deepEqual(lists.at(-1), { page: 0, picks: ['Telegram', 'WhatsApp'], sort: 'unread' });
});

test('Send to a chat on the glasses lists the chats in the saved order, and its Filter shows the sort row', async () => {
  const { h, lists } = await shareHarness({ capabilities: { chatSort: ['recent', 'unread'] }, storage: { 'chat-sort': 'unread' } });
  await h.pickRow(1);
  await h.menu(1122);
  await h.flush();
  assert.deepEqual(lists.at(-1), { page: 0, picks: [], sort: 'unread' });
  assert.equal(container(h, 'body').content.split('\n')[2].trim(), 'Sample group 3', 'unread first under the Filter row');
  await h.pickRow(1); // Filter
  await h.flush();
  assert.deepEqual(choiceRows(h).slice(0, 2).map(row => row.trim()), ['Sort: Recent [Unread first]', '> Done']);
  await h.pickRow(0); // back to Recent
  await h.flush();
  await h.pickRow(1); // Done: back in the picker, newest first
  await h.flush();
  assert.equal(container(h, 'head').content, '[Send to a chat]');
  assert.deepEqual(lists.at(-1), { page: 0, picks: [] });
  assert.equal(h.storage.get('chat-sort'), 'recent');
});

test('Send to a chat: the review page shows who and the exact message; a click sends once, the document comes back with Sent', async () => {
  let release;
  const { h, shares } = await shareHarness({ answer: () => new Promise(resolve => { release = () => resolve({ ok: true }); }) });
  await h.pickRow(1);
  await h.menu(1122);
  await h.flush();
  await h.pickRow(2); // Sample group 1, Signal
  await h.flush();
  const message = `Field journal\nhttps://example.org/field-journal?gift=1\n\n${SHARE_FOOTER}`;
  assert.equal(voiceBody(h), `To: Sample group 1 [Signal]\n\n${message}`);
  assert.equal(voiceHint(h), 'Tap: send · Double tap: cancel');
  await h.tap();
  await h.tap(); // while it is sent: ignored
  await h.back(); // and no going back half-way
  assert.equal(shares.length, 1);
  assert.deepEqual({ ...shares[0], sendId: undefined }, { chatId: 'fixture-0', readerId: 'doc-journal', text: message, sendId: undefined });
  assert.match(shares[0].sendId, /^og-[a-z0-9]+-[a-z0-9]+$/);
  assert.equal(voiceHint(h), 'Sending…');
  release();
  await h.flush();
  await h.flush();
  assert.ok(readerOpen(h), 'back on the document');
  assert.match(container(h, 'voice').content, /Sent$/);
  assert.equal(shares.length, 1);
});

test('Send to a chat: the footer follows the phone switch; a PDF names its file; a failure keeps the send id; an unanswered send offers no retry', async () => {
  // Footer off (the phone's remembered switch) and a PDF document.
  let fail = null;
  const { h, shares } = await shareHarness({ storage: { 'phone-share-footer': 'off' }, answer: () => { if (fail) { const error = new Error(fail); fail = null; throw error; } return { ok: true }; } });
  await h.pickRow(2); // Trail handbook (PDF)
  await h.menu(1122);
  await h.flush();
  await h.pickRow(2);
  await h.flush();
  assert.equal(voiceBody(h), 'To: Sample group 1 [Signal]\n\nTrail handbook\n\nAttached: Trail handbook.pdf (1.2 MB)');
  // Refused: the reason on the page, and a click tries again with the same send id.
  fail = 'beeper-request';
  await h.tap();
  await h.flush();
  assert.equal(voiceHint(h), 'Tap: try again · Double tap: cancel');
  assert.match(voiceBody(h), /^Not sent: beeper-request\n\nTo: Sample group 1 \[Signal\]/, 'the reason first');
  await h.tap();
  await h.flush();
  assert.equal(shares.length, 2);
  assert.equal(shares[1].sendId, shares[0].sendId);
  assert.ok(readerOpen(h));
  // No answer from Beeper: no retry; double-click goes back.
  await h.menu(1122);
  await h.flush();
  await h.pickRow(3);
  await h.flush();
  fail = 'delivery uncertain';
  await h.tap();
  await h.flush();
  assert.equal(voiceHint(h), 'Double tap: back');
  assert.match(voiceBody(h), /No answer from Beeper: it may have been sent\./);
  await h.tap();
  await h.flush();
  assert.equal(shares.length, 3, 'not sent again');
  await h.back();
  assert.ok(readerOpen(h));
  // Double-click on a fresh review: nothing sent.
  await h.menu(1122);
  await h.flush();
  await h.pickRow(2);
  await h.flush();
  await h.back();
  assert.ok(readerOpen(h));
  assert.equal(shares.length, 3);
});

test('Send to a chat in the menu font: the picker and the review page are tile pages; the review draws the message and the instruction', async () => {
  const { h, shares } = await shareHarness({ storage: { 'list-text': 'terminus' } });
  await h.pickRow(1);
  await h.menu(1122);
  await h.flush();
  assert.equal(h.pages.at(-1).imageObject?.length, 4, 'the picker is a tile page');
  await h.pickRow(2);
  await h.flush();
  const page = h.pages.at(-1);
  assert.ok(page.textObject.some(c => c.containerName === 'fine-input'));
  assert.equal(page.textObject.some(c => c.containerName === 'voice-body'), false);
  // The four tiles sent last are the review page: its text and the instruction in the status row.
  const text = `To: Sample group 1 [Signal]\n\nField journal\nhttps://example.org/field-journal?gift=1\n\n${SHARE_FOOTER}`;
  const layout = fineExports.fineLayout('terminus');
  const pages = textExports.readerPages(text, fineExports.fineMeasure('terminus'), layout.textWidth, layout.rows, Infinity);
  assert.equal(pages.length, 1);
  const expected = fineExports.renderFineScreen(pages[0], 'terminus', { left: 'Tap: send · Double tap: cancel', right: '' }, 15);
  const sent = h.images.slice(-4).map(image => Array.from(image.imageData));
  // Array.from: the expected tiles come from the module's own realm.
  assert.deepEqual(sent, Array.from(expected, tile => Array.from(tile)));
  await h.tap();
  await h.flush();
  assert.equal(shares.length, 1);
});

// ---- A web article's TEXT on the glasses review (2026-12-02, task share-article-text) ----
// The review page cannot show 5,000 characters: it shows who, the title and link, the first lines, a line
// with how many characters more go, and the HUD Desk line; over the chat's cap the short message and the
// attached .txt. What is sent is the message the page described, byte for byte.
const JOURNAL_LINE = 'Write the date, the place and the weather first, then what you saw, in the order you saw it.';
const JOURNAL_BODY = Array.from({ length: 50 }, (_, i) => `${i % 10 === 0 ? `**Part ${i / 10 + 1}**\n\n` : ''}${JOURNAL_LINE} (${i + 1})`).join('\n\n');
const JOURNAL = { body: JOURNAL_BODY, textFile: { name: 'Field journal.txt', type: 'text/plain', size: 5_432 } };
const JOURNAL_HEAD = 'Field journal\nhttps://example.org/field-journal?gift=1';

test('Send to a chat: a web article\'s text on the glasses review: first lines, the count of the rest, the HUD Desk line; the whole text is sent', async () => {
  const { h, shares } = await shareHarness({ article: JOURNAL });
  await h.pickRow(1); // Field journal
  await h.menu(1122);
  await h.flush();
  await h.pickRow(2); // Sample group 1, Signal: 65,536 bytes
  await h.flush();
  const body = voiceBody(h);
  const head = `To: Sample group 1 [Signal]\n\n${JOURNAL_HEAD}\n\n`;
  assert.ok(body.startsWith(head), body);
  assert.ok(body.endsWith(`\n\n${SHARE_FOOTER}`), 'the HUD Desk line as it goes');
  const shown = /^([\s\S]*)\n… \+ ([\d,]+) more characters of article text$/.exec(body.slice(head.length, body.length - SHARE_FOOTER.length - 2));
  assert.ok(shown, body);
  assert.ok(JOURNAL_BODY.startsWith(shown[1]), 'the first lines exactly as they go');
  assert.equal(Number(shown[2].replace(/,/g, '')), JOURNAL_BODY.length - shown[1].length);
  assert.ok(Buffer.byteLength(body) <= 760, 'within the native page');
  await h.tap();
  await h.flush();
  assert.equal(shares.length, 1);
  assert.deepEqual({ ...shares[0], sendId: undefined }, { chatId: 'fixture-0', readerId: 'doc-journal', text: `${JOURNAL_HEAD}\n\n${JOURNAL_BODY}\n\n${SHARE_FOOTER}`, sendId: undefined });
  assert.ok(readerOpen(h));
});

test('Send to a chat: over the chat\'s cap the glasses review shows the short message and the attached .txt; the send carries attach', async () => {
  const { h, shares } = await shareHarness({ article: JOURNAL, storage: { 'phone-share-footer': 'off' } });
  await h.pickRow(1);
  await h.menu(1122);
  await h.flush();
  await h.pickRow(3); // Sample group 2, Telegram: 4,096 bytes
  await h.flush();
  const short = `${JOURNAL_HEAD}\n\nThe full text is attached as a file.`;
  assert.equal(voiceBody(h), `To: Sample group 2 [Telegram]\n\n${short}\n\nAttached: Field journal.txt (5.4 kB)`);
  await h.tap();
  await h.flush();
  assert.deepEqual({ ...shares[0], sendId: undefined }, { chatId: 'fixture-1', readerId: 'doc-journal', text: short, sendId: undefined, attach: true });
  // A chat whose row sends no cap (an older bridge's list): 4,000 bytes, so also the .txt.
  await h.menu(1122);
  await h.flush();
  await h.pickRow(4); // Sample group 3, WhatsApp, no shareLimit
  await h.flush();
  assert.match(voiceBody(h), /The full text is attached as a file\.\n\nAttached: Field journal\.txt/);
});

test('Send to a chat: a web article\'s review in the menu font is the same text on tile pages', async () => {
  const { h, shares } = await shareHarness({ article: JOURNAL, storage: { 'list-text': 'terminus' } });
  await h.pickRow(1);
  await h.menu(1122);
  await h.flush();
  await h.pickRow(2);
  await h.flush();
  const chat = { title: 'Sample group 1', network: 'Signal', shareLimit: { text: 65_536, caption: 65_536 } };
  const source = { ok: true, id: 'doc-journal', title: 'Field journal', url: 'https://example.org/field-journal?gift=1', ...JOURNAL };
  const text = chatShareExports.chatShareGlassesReview(chat, chatShareExports.chatShareMessage(source, chat, true));
  const layout = fineExports.fineLayout('terminus');
  const pages = textExports.readerPages(text, fineExports.fineMeasure('terminus'), layout.textWidth, layout.rows, Infinity);
  const expected = fineExports.renderFineScreen(pages[0], 'terminus',
    { left: 'Tap: send · Double tap: cancel', right: pages.length > 1 ? `Pg1/${pages.length}` : '' }, 15);
  assert.ok(pages.length >= 1);
  assert.deepEqual(h.images.slice(-4).map(image => Array.from(image.imageData)), Array.from(expected, tile => Array.from(tile)));
  await h.tap();
  await h.flush();
  assert.equal(shares[0].text, `${JOURNAL_HEAD}\n\n${JOURNAL_BODY}\n\n${SHARE_FOOTER}`);
});

// ---- The keyboard follows the glasses; one reply draft in two views; the '/' picker (2026-12-03) ----
// A key from the Bluetooth keyboard as the page gets it: keydown at the element with the focus (the page body when
// none). A key the app does not cancel is then typed by the browser into a focused text box (its value, then the
// box's 'input' event), as Chromium does. Returns whether the app cancelled it.
const DRAFT_BOXES = ['reply-text', 'compose-body', 'compose-to', 'compose-cc', 'compose-subject'];
async function press(h, key, extra = {}) {
  const id = h.focused();
  const el = id ? h.elements.get(id) : null;
  const box = !!el && DRAFT_BOXES.includes(id);
  let prevented = false;
  const target = box ? { tagName: id === 'compose-body' || id === 'reply-text' ? 'TEXTAREA' : 'INPUT', type: 'text', id, blur: () => el.blur() } : { tagName: 'BODY' };
  await h.key(key, { target, preventDefault() { prevented = true; }, ...extra });
  if (prevented || !box || extra.ctrlKey || extra.metaKey) return prevented;
  if (key === 'Backspace') el.value = el.value.slice(0, -1);
  else if ([...key].length === 1) el.value += key;
  else return prevented;
  el.listeners.input?.({ type: 'input' });
  await h.flush();
  return prevented;
}
const pressAll = async (h, text) => { for (const ch of text) await press(h, ch); };

test('the keyboard follows the glasses: from Settings a typing key brings the module page back and lands once, in order', async () => {
  const h = await harness(3, true, 'hold');
  await h.pick(2);
  await press(h, 'r');
  assert.match(voiceBody(h), /^Reply to: Session 0/);
  assert.equal(h.focused(), 'reply-text');
  await pressAll(h, 'Hi');
  // The phone goes to Settings (its bar): the module page hides and the box loses the focus. Its text keeps the
  // draft open on the glasses.
  h.phoneState.page = 'settings';
  h.elements.get('reply-text').blur();
  await h.flush();
  assert.match(voiceBody(h), /Hi\|$/, 'the draft stays on the glasses');
  // The next key reaches the page body: the module page shows, the box takes the focus and the key is typed there
  // by the app, its own default cancelled (so the browser does not type it again).
  const calls = h.phoneCalls.length;
  assert.equal(await press(h, ' '), true, 'the key is typed by the app, not again by the browser');
  assert.equal(h.phoneState.page, 'home');
  assert.deepEqual(h.phoneCalls.slice(calls).filter(c => c[0] === 'showModulePage'), [['showModulePage']]);
  assert.equal(h.focused(), 'reply-text');
  // The keys after it reach the focused box the normal way, after it: each once, in order.
  await pressAll(h, 'there');
  assert.equal(h.elements.get('reply-text').value, 'Hi there');
  assert.match(voiceBody(h), /Hi there\|$/);
  // Backspace from Settings erases one character (a whole emoji, not half of one).
  h.phoneState.page = 'settings';
  h.elements.get('reply-text').blur();
  await press(h, '🙂');
  h.elements.get('reply-text').blur();
  await press(h, 'Backspace');
  assert.equal(h.elements.get('reply-text').value, 'Hi there');
  // Enter reviews, Enter sends once: the text as typed, in order.
  await press(h, 'Enter');
  await press(h, 'Enter');
  assert.deepEqual(h.sends.map(s => s.text), ['Hi there']);
});

test('the keyboard follows the glasses: r, c from Settings open the draft and show its box; a Settings text field keeps its keys', async () => {
  const h = await harness(3, true, 'hold', '', 0, false, '', '', '', { phonePage: 'settings' });
  await h.pick(2);
  assert.equal(h.phoneState.page, 'settings', 'opening a session on the glasses leaves the phone on Settings');
  await press(h, 'r');
  assert.match(voiceBody(h), /^Reply to: Session 0/);
  assert.equal(h.phoneState.page, 'home', 'the box is on the module page');
  assert.equal(h.focused(), 'reply-text');
  // A text field of Settings with the focus (the bridge address) keeps its keys: nothing reaches the draft. (The box
  // leaves with text: left empty, the reply page would close.)
  await press(h, 'H');
  h.phoneState.page = 'settings';
  h.elements.get('reply-text').blur();
  await press(h, 'x');
  h.elements.get('bridge-origin').focus();
  const field = { tagName: 'INPUT', type: 'text', id: 'bridge-origin' };
  let prevented = false;
  await h.key('a', { target: field, preventDefault() { prevented = true; } });
  assert.equal(prevented, false, 'the field types the key itself');
  assert.equal(h.elements.get('reply-text').value, 'Hx');
  assert.equal(h.phoneState.page, 'home');
  // Email: c from Settings opens a new mail; its To box is shown and takes the next key.
  const { fixture } = mailFixture();
  const e = await moduleHarness({ capabilities: { modules: ['coding', 'email'] }, storage: { module: 'email' }, mail: fixture, phonePage: 'settings' });
  await press(e, 'c');
  assert.match(voiceBody(e), /^New message\nTo: \|/);
  assert.equal(e.phoneState.page, 'home');
  assert.equal(e.focused(), 'compose-to');
  e.phoneState.page = 'settings';
  e.elements.get('compose-to').blur();
  await press(e, 'a');
  assert.equal(e.elements.get('compose-to').value, 'a');
  assert.equal(e.focused(), 'compose-to');
  assert.match(voiceBody(e), /^New message\nTo: a\|/);
});

test('the keyboard follows the glasses: Tab and Ctrl+number switch the module; the phone stays on Settings until a draft needs a box', async () => {
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'email', 'chat'] }, mail: mailFixture().fixture, chat: chatFixture().chat, phonePage: 'settings' });
  const renders = () => h.phoneCalls.filter(c => c[0] === 'render').length;
  let before = renders();
  await press(h, 'Tab');
  await h.debounce();
  assert.ok(renders() > before, 'the phone draws its page again (a module page follows the glasses)');
  assert.equal(h.phoneState.page, 'settings', 'Settings stays');
  before = renders();
  await press(h, '3', { ctrlKey: true });
  await h.flush();
  assert.ok(renders() > before);
  assert.equal(h.phoneState.page, 'settings');
  assert.equal(h.phone().modules().selected, 'chat', 'the glasses (and a module page) are on Messaging');
});

test('IDE keys: Ctrl+6 shows the phone Settings page; Ctrl+6 again shows the module page; glasses stay', async () => {
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'email', 'chat'] }, mail: mailFixture().fixture, chat: chatFixture().chat });
  assert.equal(h.phoneState.page, 'home');
  const moduleBefore = h.phone().modules().selected;
  const pagesBefore = h.pages.length;
  await h.key('6', { ctrlKey: true });
  assert.equal(h.phoneState.page, 'settings');
  assert.deepEqual(h.phoneCalls.filter(c => c[0] === 'showSettings'), [['showSettings']]);
  assert.equal(h.phone().modules().selected, moduleBefore, 'Ctrl+6 leaves the glasses module');
  assert.equal(h.pages.length, pagesBefore, 'the glasses page is unchanged');
  await h.key('6', { ctrlKey: true });
  assert.equal(h.phoneState.page, 'home', 'Ctrl+6 on Settings shows the module page');
  assert.ok(h.phoneCalls.some(c => c[0] === 'showModulePage'));
  await h.key('6', { metaKey: true });
  assert.equal(h.phoneState.page, 'settings', 'Meta+6 is the same shortcut');
  await h.key('6', { ctrlKey: true, altKey: true });
  assert.equal(h.phoneState.page, 'settings', 'Ctrl+Alt+6 is not the Settings shortcut');
  // Ctrl+1..5 on Settings still keep the phone on Settings (2026-12-03).
  await h.key('2', { ctrlKey: true });
  await h.flush();
  assert.equal(h.phoneState.page, 'settings');
  assert.equal(h.phone().modules().selected, 'email');
  const row = i18nExports.dictionaryFor('en').keysAll.split('\n').find(r => r.includes('Ctrl+0'));
  assert.match(row ?? '', /Ctrl\+0-5 · 6/);
  for (const lang of i18nExports.LANGS) {
    assert.ok(i18nExports.dictionaryFor(lang).keysAll.includes('Ctrl+0-5 · 6'), `${lang} keys page names Ctrl+6 (and Ctrl+0, the HUD home, since 2026-12-11)`);
  }
  // Settings is always on the bar, also when fewer modules are offered.
  const lone = await moduleHarness({ capabilities: { modules: ['coding'] } });
  await lone.key('6', { ctrlKey: true });
  assert.equal(lone.phoneState.page, 'settings');
  const unpaired = await moduleHarness({ storage: { code: 'demo', 'bridge-origin': 'https://kept.fixture.test' } });
  await flipDemo(unpaired, false);
  assert.equal(lastConnection(unpaired), 'unpaired');
  await unpaired.key('6', { ctrlKey: true });
  assert.equal(unpaired.phoneState.page, 'settings', 'Ctrl+6 opens Settings while unpaired');
});

test('IDE keys: Ctrl+6 in a draft box does not type a 6 (same as Ctrl+1..5 there)', async () => {
  const h = await harness(3, true, 'hold');
  await h.pick(2);
  await press(h, 'r');
  await pressAll(h, 'Hi');
  assert.equal(h.focused(), 'reply-text');
  assert.equal(h.elements.get('reply-text').value, 'Hi');
  const page = h.phoneState.page;
  await press(h, '6', { ctrlKey: true });
  assert.equal(h.elements.get('reply-text').value, 'Hi', 'Ctrl+6 does not type a 6');
  assert.equal(h.phoneState.page, page, 'a focused draft box keeps its keys, as with Ctrl+1..5');
});

test('one reply draft, two views: a tap on the phone reply box opens the reply page on the glasses with its text; typing mirrors', async () => {
  const h = await harness(3, true, 'hold');
  await h.pick(2);
  const box = h.elements.get('reply-text');
  // Text typed in the box before (with the phone's own keyboard) shows on the glasses at the focus.
  box.value = 'Earlier words';
  box.focus();
  await settle(h);
  assert.match(voiceBody(h), /^Reply to: Session 0 .*\n\nEarlier words\|$/);
  assert.equal(voiceHint(h), 'Enter review · Esc close');
  // Every change in the box redraws the glasses: the phone's keyboard (input events) and cursor moves.
  box.value = 'Earlier words, and more';
  box.listeners.input({ type: 'input' });
  await settle(h);
  assert.match(voiceBody(h), /Earlier words, and more\|$/);
  // Leaving the box with text keeps the reply page open (the BT keyboard still types into it).
  box.blur();
  await settle(h);
  assert.match(voiceBody(h), /and more\|$/);
  // Esc closes it and the glasses go back to the session; the draft is kept and the next focus opens it again.
  box.focus();
  await press(h, 'Escape');
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'hint'), 'back in the session reader');
  assert.notEqual(h.focused(), 'reply-text');
  box.focus();
  await settle(h);
  assert.match(voiceBody(h), /Earlier words, and more\|$/);
  // Leaving the box with no text closes the glasses' page and returns to the session.
  box.value = '';
  box.listeners.input({ type: 'input' });
  box.blur();
  await settle(h);
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'hint'), 'back in the session reader');
  assert.deepEqual(h.sends, []);
});

test("one reply draft, two views: the box's item wins over the page the glasses show, and the phone's review and Send are the glasses' too", async () => {
  const { chat, sends } = chatFixture();
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'chat'] }, storage: { module: 'chat' }, chat });
  await h.pickRow(2);
  // The glasses leave the chat for a page over it (the ? keys page): the phone's reply card still sends to the chat.
  await press(h, '?');
  assert.ok(h.pages.at(-1).imageObject, 'the keys page');
  const box = h.elements.get('reply-text');
  box.focus();
  await settle(h);
  assert.match(voiceBody(h), /^Reply to: Sample group 1/, 'the reply page of the box’s chat');
  box.value = 'On my way';
  box.listeners.input({ type: 'input' });
  await settle(h);
  // The phone's Review shows the review on the glasses too; the phone's Send sends once and closes the page.
  h.elements.get('reply-form').listeners.submit({ preventDefault() {} });
  await settle(h);
  assert.equal(voiceHint(h), 'Enter send · Esc edit');
  assert.equal(h.elements.get('send-reply').hidden, false);
  h.elements.get('send-reply').listeners.click();
  await settle(h);
  assert.deepEqual(sends, [{ id: 'fixture-0', text: 'On my way' }]);
  assert.equal(box.value, '');
  assert.ok(h.pages.at(-1).imageObject, 'back on the page the glasses showed (the keys page)');
  // A second Send (a double tap) and an Enter on the keyboard send nothing more.
  h.elements.get('send-reply').listeners.click();
  await press(h, 'Enter');
  await settle(h);
  assert.equal(sends.length, 1);
});

// The '/' picker: an invented command list as the bridge answers it (bridge/slash-commands.mjs).
const SLASH_FIXTURE = () => ({ commands: [
  { name: 'tidy-notes', description: 'Tidy the notes folder', source: 'project' },
  { name: 'compact', description: 'Free up context by summarizing the conversation so far', source: 'builtin' },
  { name: 'config', description: 'Open settings', source: 'builtin' },
  { name: 'context', description: 'Visualize current context usage', source: 'builtin' },
  { name: 'clear', description: 'Start a new session with empty context', source: 'builtin' },
  { name: 'unicode-scan', description: 'Find odd characters in the changed files', source: 'user' },
] });
async function slashHarness(extra = {}) {
  const h = await harness(3, true, 'hold', '', 0, false, '', '', '', { capabilities: { slashCommands: ['claude', 'codex'] }, ...extra });
  h.asked = [];
  h.api.commands = async handle => { h.asked.push(handle); return SLASH_FIXTURE(); };
  return h;
}
const slashRows = h => container(h, 'body').content.split('\n').map(row => row.trim()).filter(Boolean);
const pickerCursor = h => (h.upgrades.findLast(u => u.containerName === 'menu-cursor') ?? container(h, 'menu-cursor')).content.split('\n').findIndex(row => row.startsWith('>'));

test("'/' in a Coding session: the session's commands on the glasses, letters filter, Up/Down move, Tab fills, then review and one send", async () => {
  const h = await slashHarness();
  await h.pick(2);
  await press(h, '/');
  await settle(h);
  assert.deepEqual(h.asked, ['terminal-0'], 'the commands of the open session');
  assert.equal(h.elements.get('reply-text').value, '/', "the reply draft with '/' typed");
  assert.equal(h.focused(), 'reply-text');
  assert.equal(container(h, 'head').content, '[Commands] /|');
  assert.equal(container(h, 'menu-count').content.trim(), '1-6 of 6');
  // Each row: the command, then its description, cut with '…' at the row's end.
  assert.deepEqual(slashRows(h).slice(0, 2), ['/tidy-notes  Tidy the notes folder', '/compact  Free up context by summarizing the conversation…']);
  // Letters typed after '/' (in the box) filter: names that start with them first, then names that hold them.
  await pressAll(h, 'co');
  await settle(h);
  assert.equal(container(h, 'head').content, '[Commands] /co|');
  assert.deepEqual(slashRows(h).map(row => row.split('  ')[0]), ['/compact', '/config', '/context', '/unicode-scan']);
  assert.equal(pickerCursor(h), 1);
  // Down moves (j and k would type: they filter); Tab puts '/config ' in the draft for its arguments.
  assert.equal(await press(h, 'ArrowDown'), true);
  assert.equal(pickerCursor(h), 2);
  assert.equal(await press(h, 'Tab'), true);
  await settle(h);
  assert.equal(h.elements.get('reply-text').value, '/config ');
  assert.match(voiceBody(h), /^Reply to: Session 0 .*\n\n\/config \|$/);
  await pressAll(h, 'theme');
  await press(h, 'Enter');
  assert.equal(voiceHint(h), 'Enter send · Esc edit');
  assert.equal(h.sends.length, 0);
  await press(h, 'Enter');
  assert.deepEqual(h.sends, [{ handle: 'terminal-0', text: '/config theme' }]);
  // The list is read again only after a minute (the bridge keeps its own 30 s).
  await press(h, '/');
  await settle(h);
  assert.deepEqual(h.asked, ['terminal-0']);
});

test("'/' picker: Esc closes it and keeps the text, Enter and a click fill, no match shows the draft as typed", async () => {
  const h = await slashHarness();
  await h.pick(2);
  await press(h, '/');
  await pressAll(h, 'cl');
  await settle(h);
  assert.deepEqual(slashRows(h).map(row => row.split('  ')[0]), ['/clear']);
  // Esc: the draft page with '/cl'; more letters do not bring the list back; the draft is still open.
  assert.equal(await press(h, 'Escape'), true);
  await settle(h);
  assert.match(voiceBody(h), /\n\/cl\|$/);
  await press(h, 'e');
  await settle(h);
  assert.match(voiceBody(h), /\n\/cle\|$/);
  // Cleared and typed again: the list is back; Enter fills the command under the cursor.
  for (let i = 0; i < 4; i++) await press(h, 'Backspace');
  await press(h, '/');
  await settle(h);
  assert.equal(container(h, 'head').content, '[Commands] /|');
  await pressAll(h, 'tid');
  await settle(h);
  await press(h, 'Enter');
  await settle(h);
  assert.equal(h.elements.get('reply-text').value, '/tidy-notes ');
  // A click on a row of the list (the glasses) fills it too.
  for (let i = 0; i < 12; i++) await press(h, 'Backspace');
  await press(h, '/');
  await settle(h);
  await h.pickRow(2);
  await settle(h);
  assert.equal(h.elements.get('reply-text').value, '/compact ');
  // Letters no command holds: the draft page, the text as typed (it is sent as it is).
  for (let i = 0; i < 9; i++) await press(h, 'Backspace');
  await pressAll(h, '/zz');
  await settle(h);
  assert.match(voiceBody(h), /\n\/zz\|$/);
  // A double-click on the list (the glasses' back) closes it as Esc does.
  for (let i = 0; i < 3; i++) await press(h, 'Backspace');
  await press(h, '/');
  await settle(h);
  await h.back();
  await settle(h);
  assert.match(voiceBody(h), /\n\/\|$/);
  assert.deepEqual(h.sends, []);
});

test("'/' picker: none where the send path takes '/name' as text, on another agent's pane, or from an older bridge", async () => {
  // An older bridge (no capabilities.slashCommands): '/' does nothing; '/' typed in the box is the draft as typed.
  const old = await harness(3, true, 'hold');
  let asked = 0;
  old.api.commands = async () => { asked++; return SLASH_FIXTURE(); };
  await old.pick(2);
  const pages = old.pages.length;
  await press(old, '/');
  assert.equal(old.pages.length, pages, 'no page');
  assert.equal(old.elements.get('reply-text').value, '');
  await press(old, 'r');
  await press(old, '/');
  await settle(old);
  assert.match(voiceBody(old), /\n\/\|$/);
  assert.equal(asked, 0);
  // A pane of another agent (Cursor) in Orca: no list.
  const h = await slashHarness();
  h.threads[0].agent = 'cursor';
  await h.pick(2);
  await press(h, '/');
  await settle(h);
  assert.equal(h.elements.get('reply-text').value, '');
  assert.deepEqual(h.asked, []);
  // The rule itself (app/src/slash.ts): Orca terminals of Claude Code and Codex only.
  const agents = ['claude', 'codex'];
  for (const [thread, offered] of [[{ handle: 'term_1', agent: 'claude' }, true], [{ handle: 'term_2', agent: 'codex' }, true],
    [{ handle: 'local:claude:0f', agent: 'claude' }, false], [{ handle: 'local:codex:0f', agent: 'codex' }, false],
    [{ handle: 'hermes:ab', agent: 'hermes' }, false], [{ handle: 'chat:0f', agent: 'claude', readOnly: true }, false],
    [{ handle: 'ai:7', agent: 'claude' }, false], [{ handle: 'term_3', agent: 'claude', readOnly: true }, false]]) {
    assert.equal(slashExports.slashOffered(thread, agents), offered, thread.handle);
  }
  assert.equal(slashExports.slashOffered({ handle: 'term_1', agent: 'claude' }, slashExports.slashAgents(undefined)), false, 'older bridge');
});

test("'/' picker in a pixel menu font: the list is a tile page with row 0 and the commands", async () => {
  const h = await harness(25, false, 'tap', '', 0, false, '', '', '', { storage: { 'list-text': 'terminus' }, capabilities: { slashCommands: ['codex'] } });
  h.api.commands = async () => SLASH_FIXTURE();
  await h.pick(2);
  await press(h, '/');
  await pressAll(h, 'co');
  await settle(h);
  const page = h.pages.at(-1);
  assert.ok(page.imageObject?.length === 4 && page.textObject.some(c => c.containerName === 'fine-input'), 'a tile page');
  const model = { head: { button: '[Commands] /co|', title: '', count: '1-4 of 4' },
    rows: slashExports.filterCommands(SLASH_FIXTURE().commands, 'co').map(c => ({ marker: '', title: slashExports.slashRow(c), right: '', preserveSuffix: false, heading: false })) };
  const expected = fineExports.fineListTiles(model, 'terminus', 15, 1, 0);
  const got = shownTiles(h).map(tile => Array.from(tile));
  assert.deepEqual(got, Array.from(expected, tile => Array.from(tile)));
});

// ---- Library folders (2026-12-05; app/src/reader-browse.ts, main.ts openBrowse) ----
// Eugene: "navigate around this directory before selecting the PDF or document you want to read". A Reader fixture
// with the library routes stubbed: one library folder in OneDrive with a subfolder, an opened PDF, an online-only PDF
// and a text file, and a library folder that is gone.
const LIBRARY_ROOT = '0123456789abcdef';
function withLibrary(docs) {
  const calls = { library: [], browse: [], open: [], recent: [] };
  const roots = [{ id: LIBRARY_ROOT, label: 'Books', path: 'D:\\Books', available: true, client: 'OneDrive' },
    { id: 'fedcba9876543210', label: 'Old drive', path: 'E:\\Old', available: false }];
  const folders = {
    '': [{ name: 'Fiction', type: 'folder', modifiedAt: 1 },
      { name: 'Handbook.pdf', type: 'file', kind: 'pdf', size: 2_400_000, modifiedAt: 3,
        doc: { id: 'doc-handbook', status: 'ready', engine: 'text', opened: true, position: 35, length: 100 } },
      { name: 'Atlas.pdf', type: 'file', kind: 'pdf', size: 80 * 1024 * 1024, modifiedAt: 2, online: true },
      { name: 'Notes.txt', type: 'file', kind: 'text', size: 900, modifiedAt: 4 }],
    Fiction: [{ name: 'Sea stories.md', type: 'file', kind: 'markdown', size: 4096, modifiedAt: 5 }],
  };
  Object.assign(docs.reader, {
    library: async suggestions => { calls.library.push(suggestions); return { ok: true, roots, suggestions: [], max: 20 }; },
    browse: async (root, path, page, sort, size) => {
      calls.browse.push([root, path, page, sort, size]);
      if (!folders[path]) throw new Error('not found');
      const items = sort === 'modified' ? [...folders[path]].sort((a, b) => (a.type === b.type ? b.modifiedAt - a.modifiedAt : a.type === 'folder' ? -1 : 1)) : folders[path];
      return { ok: true, root: { id: root, label: 'Books' }, path, name: path || 'Books', parent: path ? '' : null, sort, page, size,
        items, total: items.length, folders: 1, files: items.length - 1, hasMore: false };
    },
    open: async (root, path) => {
      calls.open.push([root, path]);
      if (path === 'Handbook.pdf') return { ok: true, id: 'doc-handbook', status: 'ready', title: 'Trail handbook', kind: 'pdf', existing: true };
      docs.items.unshift({ id: 'doc-atlas', title: 'Atlas', kind: 'pdf', source: 'library', addedAt: Date.now(), status: 'converting', engine: null,
        opened: false, position: 0, length: 0, downloading: 'OneDrive', convertingWith: 'text' });
      docs.texts['doc-atlas'] = 'Atlas of the coast.\n\nSea charts and harbours.';
      return { ok: true, id: 'doc-atlas', status: 'converting', title: 'Atlas', kind: 'pdf', downloading: 'OneDrive' };
    },
    recent: async page => { calls.recent.push(page); return { ok: true, items: [{ ...docs.items.find(item => item.id === 'doc-handbook'), source: 'library' }], hasMore: false, total: 1 }; },
  });
  return calls;
}
const libraryHarness = (docs, storage = {}) => moduleHarness({ capabilities: { modules: ['coding', 'reader'], readerEngines: docs.engines, readerLibrary: true },
  storage: { module: 'reader', ...storage }, reader: docs.reader });
const rightColumn = h => container(h, 'menu-right').content.split('\n').map(row => row.trim());

test('Library: the PC tab shows roots; a folder page with its rows; Back goes up; the sort; Recent', async () => {
  const docs = readerFixture();
  const calls = withLibrary(docs);
  const h = await libraryHarness(docs);
  // Tab row on Saved; still eight documents a page in Native; row 0 has no {n}.
  assert.match(readerRows(h)[0], /^\[Clipped \{\d+\}\]  PC Library$/);
  assert.match(container(h, 'head').content, /^\[Reader\]/);
  assert.deepEqual(readerRows(h).slice(1, 3), ['Field journal', 'Trail handbook']);
  assert.equal(container(h, 'menu-count').content.trim(), '1-8 of 11');
  await readerTabTo(h); // cycle to PC
  assert.match(readerRows(h)[0], /^Clipped \{\d+\}  \[PC Library\]$/);
  assert.deepEqual(readerRows(h).slice(1), ['Recently opened', 'Books', 'Old drive']);
  assert.deepEqual(rightColumn(h).slice(1), ['', '[OneDrive]', '[Not available]']);
  assert.equal(h.storage.get('reader-tab'), 'pc');
  assert.deepEqual(calls.library, [false], 'the glasses read the folders without suggestions');
  // A folder that is gone: a toast, nothing read.
  await h.pickRow(4);
  assert.equal(calls.browse.length, 0);
  await h.pickRow(3);
  assert.deepEqual(calls.browse.at(-1), [LIBRARY_ROOT, '', 0, 'name', 8]);
  assert.match(container(h, 'head').content, /^\[Books\]/);
  assert.equal(container(h, 'menu-count').content.trim(), '1-4 of 4');
  assert.deepEqual(readerRows(h), ['Sort: Name', 'Fiction', 'Handbook', 'Atlas', 'Notes']);
  assert.deepEqual(rightColumn(h), ['', '[Folder]', '[PDF|35%]', '[PDF|Online|80 MB]', '[Text|900 B]']);
  const gutter = container(h, 'menu-cursor').content.split('\n');
  assert.equal(gutter[3].slice(1), '-', 'an opened file shows - as in the Reader list');
  // Into Fiction: its place in row 0; the folder is remembered on the phone.
  await h.pickRow(2);
  assert.deepEqual(calls.browse.at(-1).slice(1, 2), ['Fiction']);
  assert.match(container(h, 'head').content, /^\[Books\/Fiction\]/);
  assert.equal(JSON.parse(h.storage.get('reader-browse-last'))[LIBRARY_ROOT], 'Fiction');
  // Back: up a folder, the cursor on the folder it came from.
  await h.back();
  assert.deepEqual(calls.browse.at(-1).slice(1, 2), ['']);
  assert.equal(container(h, 'menu-cursor').content.split('\n')[2].slice(0, 1), '>');
  // The sort row: a click switches it and keeps it.
  await h.pickRow(1);
  assert.deepEqual(calls.browse.at(-1).slice(3, 4), ['modified']);
  assert.equal(readerRows(h)[0], 'Sort: Modified');
  assert.deepEqual(readerRows(h).slice(2), ['Notes', 'Handbook', 'Atlas']);
  assert.equal(h.storage.get('reader-browse-sort'), 'modified');
  // Back to the library page, Recently opened, then back to the Reader list on the PC tab.
  await h.back();
  assert.match(container(h, 'head').content, /^\[Library\]/);
  assert.equal(cursorRow(h), 2, 'Back selects Books at the library root');
  assert.equal(readerRows(h)[cursorRow(h) - 1], 'Books');
  await h.pickRow(1);
  assert.deepEqual(calls.recent, [0]);
  assert.match(container(h, 'head').content, /^\[Recently opened\]/);
  assert.deepEqual(readerRows(h), ['Trail handbook']);
  assert.match(rightColumn(h)[0], /^\[PDF\|\d+%\]$/);
  await h.back();
  await h.back();
  assert.match(container(h, 'head').content, /^\[Reader\]/);
  assert.match(readerRows(h)[0], /\[PC Library\]/);
});

test('Library: a file opens as a document and Back returns to its folder; an online-only file shows Downloading from OneDrive until it is ready', async () => {
  const docs = readerFixture();
  const calls = withLibrary(docs);
  const h = await libraryHarness(docs, { 'reader-browse-last': JSON.stringify({ [LIBRARY_ROOT]: 'Gone folder' }), 'reader-tab': 'pc' });
  assert.match(readerRows(h)[0], /\[PC Library\]/);
  await h.pickRow(3); // Books (row 2 is Recently opened)
  // The remembered folder is gone: the library folder's top instead.
  assert.deepEqual(calls.browse.map(call => call[1]), ['Gone folder', '']);
  await h.pickRow(3); // Handbook
  assert.deepEqual(calls.open, [[LIBRARY_ROOT, 'Handbook.pdf']]);
  assert.ok(readerOpen(h), 'the document is open');
  assert.match(container(h, 'body').content, /Paragraph/);
  await h.back();
  assert.match(container(h, 'head').content, /^\[Books\]/, 'back to the folder page');
  await h.pickRow(4); // Atlas, online-only
  assert.deepEqual(calls.open.at(-1), [LIBRARY_ROOT, 'Atlas.pdf']);
  assert.equal(container(h, 'head').content, 'Atlas');
  assert.match(container(h, 'body').content, /^Downloading from OneDrive… This document opens when it is ready\./);
  // Downloaded: still converting on the text layer, then ready.
  Object.assign(docs.items[0], { downloading: undefined });
  await h.debounce();
  await h.flush();
  assert.match(container(h, 'body').content, /^Converting with Text layer \(local\)…/);
  Object.assign(docs.items[0], { status: 'ready', engine: 'text', length: docs.texts['doc-atlas'].length, convertingWith: undefined });
  await h.debounce();
  await h.flush();
  assert.ok(readerOpen(h));
  assert.match(container(h, 'body').content, /^Atlas of the coast\./);
  await h.back();
  assert.match(container(h, 'head').content, /^\[Books\]/);
});

test('Library: without the bridge\'s readerLibrary the Reader list has no PC tab', async () => {
  const docs = readerFixture();
  const h = await readerHarness(docs);
  assert.equal(readerRows(h)[0], 'Field journal');
  assert.match(container(h, 'head').content, /\[Reader/);
});

// ---- News feeds / Reader tabs (2026-12-07; app/src/reader-tabs.ts, main.ts readerHome) ----
// The Reader list's tab row replaces 'Browse PC folders' and 'News'. Synthetic feeds and headlines; the bridge is a stub.
// News documents are `removed: true` in the fixture's list: the real bridge keeps them out of the main Reader list.
const NEWS_FEED = 'aaaaaaaaaaaaaaaa';
const NEWS_FEED_2 = 'bbbbbbbbbbbbbbbb';
function withNews(docs, { feeds = [{ id: NEWS_FEED, name: 'Wire' }], failOpen = false } = {}) {
  const calls = { news: 0, list: [], open: [], preview: [] };
  const now = Date.now();
  const headlines = [
    { key: '1000000000000001', title: 'Markets open higher', state: 'ready', publishedAt: now - 2 * 3600_000, id: 'doc-news-1' },
    { key: '1000000000000002', title: 'Storm closes the harbour', state: 'fetching', publishedAt: now - 30 * 60_000, id: 'doc-news-2' },
    { key: '1000000000000003', title: 'Port strike talks fail', state: 'failed', publishedAt: now - 3 * 86_400_000 },
    { key: '1000000000000004', title: 'Quiet day at the station', state: 'new' },
  ];
  docs.items.push({ id: 'doc-news-1', title: 'Markets open higher', kind: 'article', source: 'link', addedAt: now, status: 'ready', engine: 'browser', opened: false, position: 0, length: 40, removed: true });
  docs.texts['doc-news-1'] = 'Markets open higher on Monday.\n\nTraders cheered the news.';
  Object.assign(docs.reader, {
    news: async () => { calls.news++; return { ok: true, preload: 10, presets: [], unread: 1, feeds: feeds.map(feed => ({ ...feed, url: 'https://example.com/f', onlyReadable: true,
      refreshedAt: now, items: 4, ready: 1, unread: 1, subscriber: 0, failed: 1, fetching: 1, error: '' })) }; },
    newsList: async (feed, page, size) => { calls.list.push([feed, page, size]); return { ok: true, feed: { id: feed, name: feeds.find(f => f.id === feed).name }, items: headlines, hasMore: false, total: 4, refreshedAt: now }; },
    newsOpen: async (feed, key) => {
      calls.open.push([feed, key]);
      if (failOpen && key === '1000000000000003') {
        docs.items.push({ id: 'doc-news-3', title: 'Port strike talks fail', kind: 'article', source: 'link', addedAt: now, status: 'failed', engine: null, opened: false, position: 0, length: 0, error: 'site refused the fetch, no archive copy', removed: true });
        return { ok: true, id: 'doc-news-3', state: 'failed' };
      }
      return { ok: true, id: 'doc-news-1', state: 'ready' };
    },
    newsPreview: async (feed, key, label) => {
      calls.preview.push([feed, key, label]);
      docs.items.push({ id: 'doc-news-p', title: `${label}: Port strike talks fail`, kind: 'text', source: 'text', addedAt: now, status: 'ready', engine: 'plain', opened: false, position: 0, length: 60, removed: true });
      docs.texts['doc-news-p'] = `Preview: Port strike talks fail\n\nTalks ended without a deal.`;
      return { ok: true, id: 'doc-news-p' };
    },
  });
  return calls;
}
const newsHarness = (docs, library = false) => moduleHarness({ capabilities: { modules: ['coding', 'reader'], readerEngines: docs.engines, readerNews: 1, ...(library && { readerLibrary: true }) },
  storage: { module: 'reader', 'reader-tab': 'saved' }, reader: docs.reader });

test('Jarvis numbers the Reader tabs individually and opens the requested tab', async () => {
  const docs = readerFixture();
  withNews(docs, { feeds: [{ id: NEWS_FEED, name: 'Wire' },
    { id: NEWS_FEED_2, name: 'Harbour Post', access: 'metered', allowance: 5 }] });
  withLibrary(docs);
  const h = await harness(4, true, 'tap', '', 0, false, '', '', '', {
    capabilities: { modules: ['coding', 'reader'], readerEngines: docs.engines, readerNews: 2, readerLibrary: true, wakeWord: true },
    storage: { module: 'reader', 'reader-tab': 'saved', 'wake-word-enabled': 'on' }, reader: docs.reader,
    wakeWord: async (_id, action) => ({ detected: action === 'score' }), wakeText: 'Number three.',
  });
  const pages = h.pages.length;
  h.audio(5120); await h.flush();
  assert.ok(h.upgrades.some(update => /2 Feed.*3 Metered.*4 \[Clipped.*5 PC Library/.test(update.content)));
  assert.equal(h.pages.length, pages);
  h.audio(224000 /* COMMAND_MS 7 s of 16 kHz PCM16 fills the command buffer */); await h.flush();
  assert.equal(h.storage.get('reader-tab'), 'metered');
  assert.match(readerRows(h)[0], /\[Metered/);
  assert.doesNotMatch(readerRows(h)[0], /3 \[Metered/);
});

test('Reader defaults to Feed, mirrors four tabs and moves a paper when its phone access changes', async () => {
  const docs = readerFixture();
  const papers = [{ id: NEWS_FEED, name: 'Wire', access: 'free', teaserPaused: true },
    { id: NEWS_FEED_2, name: 'Harbour Post', access: 'metered', meter: { used: 7, total: 10 } },
    { id: 'cccccccccccccccc', name: 'Weekly Gazette', access: 'subscription' }];
  withNews(docs, { feeds: papers });
  withLibrary(docs);
  const h = await moduleHarness({ capabilities: { modules: ['reader'], readerLibrary: true, readerNews: papers.length },
    storage: { module: 'reader' }, reader: docs.reader });
  const mirror = () => h.phoneState.mirror;
  assert.equal(mirror().tab, 'news');
  assert.deepEqual(Array.from(mirror().tabs, tab => tab.tab), ['news', 'metered', 'saved', 'pc']);
  assert.equal(mirror().tabs[1].allowance, '3/10');
  assert.match(readerRows(h)[0], /^\[Feed.*Metered 3\/10.*Clipped.*PC Library/);
  assert.deepEqual(Array.from(mirror().rows, row => row.title), ['Wire', 'Weekly Gazette']);
  assert.equal(mirror().rows[0].right, '[Paused]');
  assert.deepEqual(Array.from(mirror().rows, row => Array.from(row.paperLabels)), [['[Paused]', '[Paused]'], ['[Subscribed]', '[Sub]']]);
  papers[0].access = 'metered';
  papers[0].allowance = 2;
  h.phone().newsChanged(await docs.reader.news());
  await h.flush();
  assert.equal(mirror().tabs[1].allowance, '2/2', 'the lowest remaining allowance');
  assert.equal(mirror().place, 'Weekly Gazette', 'the one remaining Feed paper opens inline');
  await h.phone().readerSelectTab('metered');
  assert.deepEqual(Array.from(mirror().rows, row => row.title), ['Wire', 'Harbour Post']);
  assert.equal(h.storage.get('reader-tab'), 'metered');
});

test('the glasses and phone mirror use the same saved paper order on Feed and Metered', async () => {
  const docs = readerFixture();
  const papers = [
    { id: NEWS_FEED, name: 'Wire' },
    { id: NEWS_FEED_2, name: 'Harbour Post', access: 'metered' },
    { id: 'cccccccccccccccc', name: 'Gazette' },
    { id: 'dddddddddddddddd', name: 'Daily', access: 'metered' },
  ];
  withNews(docs, { feeds: papers });
  const news = docs.reader.news;
  docs.reader.news = async () => ({ ...(await news()), canMoveFeeds: true });
  const h = await moduleHarness({ capabilities: { modules: ['reader'], readerNews: papers.length },
    storage: { module: 'reader' }, reader: docs.reader });
  const expectOrder = names => {
    assert.deepEqual(readerRows(h).slice(1), names.map(name => `${name} {1}`));
    assert.deepEqual(Array.from(h.phoneState.mirror.rows, row => [row.title, row.paper.first, row.paper.last]),
      [[names[0], true, false], [names[1], false, true]]);
  };
  expectOrder(['Wire', 'Gazette']);
  [papers[0], papers[2]] = [papers[2], papers[0]];
  h.phone().newsChanged(await docs.reader.news());
  await h.flush();
  expectOrder(['Gazette', 'Wire']);
  await h.phone().readerSelectTab('metered');
  expectOrder(['Harbour Post', 'Daily']);
  [papers[1], papers[3]] = [papers[3], papers[1]];
  h.phone().newsChanged(await docs.reader.news());
  await h.flush();
  expectOrder(['Daily', 'Harbour Post']);
});

test('Reader feed counts sum to the tab count and fall after opening a ready article', async () => {
  const docs = readerFixture();
  const longName = 'The Longshore Gazette and Sunday Maritime Review for the Greater Estuary and North Coast';
  withNews(docs, { feeds: [
    { id: NEWS_FEED, name: longName },
    { id: NEWS_FEED_2, name: 'Weekly Ledger' },
    { id: 'cccccccccccccccc', name: 'Harbour Wire' },
  ] });
  const article = docs.items.find(item => item.id === 'doc-news-1');
  const news = docs.reader.news;
  docs.reader.news = async () => {
    const result = await news();
    const counts = [Number(!article.opened), 0, 2];
    return { ...result, unread: counts.reduce((sum, n) => sum + n, 0),
      feeds: result.feeds.map((feed, index) => ({ ...feed, unread: counts[index] })) };
  };
  const h = await moduleHarness({ capabilities: { modules: ['reader'], readerNews: 3 },
    storage: { module: 'reader' }, reader: docs.reader });
  const mirror = () => h.phoneState.mirror;
  const assertCounts = (first, total) => {
    assert.deepEqual(Array.from(mirror().rows, row => row.titleSuffix), [first, undefined, ' {2}']);
    assert.equal(mirror().tabs.find(tab => tab.tab === 'news').count, total);
    assert.match(readerRows(h)[0], new RegExp(`Feed \\{${total}\\}`));
    assert.equal(readerRows(h)[2], 'Weekly Ledger');
  };
  assertCounts(' {1}', 3);
  assert.match(readerRows(h)[1], /^The Longshore.+… \{1\}$/);
  assert.equal(mirror().rows[0].title, longName);
  await h.pickRow(2);
  await h.pickRow(1);
  assert.ok(readerOpen(h) && article.opened);
  await h.back();
  await h.back();
  assertCounts(undefined, 2);
});

test('Reader Sort / Filter uses the same persisted feed view on the glasses and phone', async () => {
  const docs = readerFixture();
  const papers = [
    { id: NEWS_FEED, name: 'Zeta Wire', access: 'subscription', unread: 0, ready: 3, refreshedAt: 3 },
    { id: NEWS_FEED_2, name: 'Alpha Gazette', access: 'free-stories', unread: 3, ready: 3, refreshedAt: 1 },
    { id: 'cccccccccccccccc', name: 'Coastal Daily', access: 'free', unread: 0, ready: 0, refreshedAt: 2 },
    { id: 'dddddddddddddddd', name: 'Metered Post', access: 'metered', unread: 1, ready: 1 },
  ];
  withNews(docs, { feeds: papers });
  const read = docs.reader.news;
  docs.reader.news = async () => {
    const data = await read();
    return { ...data, canMoveFeeds: true, feeds: data.feeds.map((feed, i) => ({ ...feed, ...papers[i] })) };
  };
  const h = await moduleHarness({ capabilities: { modules: ['reader'], readerNews: 4 },
    storage: { module: 'reader' }, reader: docs.reader });
  const mirror = () => h.phoneState.mirror;
  const names = () => Array.from(mirror().rows, row => row.title);
  assert.deepEqual(names(), ['Zeta Wire', 'Alpha Gazette', 'Coastal Daily']);
  await h.menu(1149);
  await h.pickRow(1); // Sort feeds
  await h.pickRow(2); // Most unread
  assert.deepEqual(names(), ['Alpha Gazette', 'Zeta Wire', 'Coastal Daily']);
  assert.equal(mirror().rows[0].paper, undefined);
  assert.equal(mirror().tabs[0].count, 3);
  assert.equal(JSON.parse(h.storage.get('reader-news-view')).feedSort, 'unread');
  await mirror().newsControls.apply({ feedSort: 'fetched', feedFilter: 'ready' });
  assert.deepEqual(names(), ['Zeta Wire', 'Alpha Gazette']);
  assert.deepEqual(readerRows(h).slice(1), ['Zeta Wire', 'Alpha Gazette {3}']);
  await mirror().newsControls.apply({ feedSort: 'name', feedFilter: 'free' });
  assert.deepEqual(names(), ['Alpha Gazette', 'Coastal Daily']);
  await mirror().newsControls.apply({ feedFilter: 'subscription' });
  assert.deepEqual(names(), ['Zeta Wire']);
  await mirror().newsControls.apply({ feedFilter: 'metered' });
  assert.equal(mirror().tab, 'metered');
  assert.deepEqual(Array.from(mirror().newsControls.fields), ['feedSort', 'feedFilter', 'headlineSort', 'headlineFilter']);
  await mirror().newsControls.apply({ headlineSort: 'unread', headlineFilter: 'ready' });
  assert.equal(JSON.parse(h.storage.get('reader-news-view')).headlineFilter, 'ready');
  assert.deepEqual(names().slice(-1), ['Markets open higher'], 'older bridge fallback filters before paging');
});

test('offline Reader keeps cached metered headlines in their own tab', async () => {
  const seed = await seededPhoneCopy(async store => {
    for (const [id, title] of [['wire', 'Wire headline'], ['post', 'Post headline']]) {
      await store.saveDoc({ item: savedItem(id, title), doc: { text: 'Offline article.', position: 0 }, newsFeed: id, inFeed: true });
    }
    await store.setFeeds([
      { id: 'wire', name: 'Wire', refreshedAt: 1, headlines: [{ key: 'w', id: 'wire', title: 'Wire headline' }] },
      { id: 'post', name: 'Post', access: 'metered', allowance: 5, meter: { used: 3, total: 5 }, refreshedAt: 1,
        headlines: [{ key: 'p', id: 'post', title: 'Post headline' }] },
    ], new Set(['wire', 'post']));
  });
  const h = await moduleHarness({ paired: true, healthError: new TypeError('Failed to fetch'), capabilities: { modules: ['reader'] },
    storage: { code: 'eho1.fixture.code', module: 'reader', ...seed }, reader: awayReader([]) });
  assert.deepEqual(readerRows(h).slice(1), ['Wire headline']);
  await readerTabTo(h);
  assert.match(readerRows(h)[0], /\[Metered 2\/5/);
  assert.deepEqual(readerRows(h).slice(1), ['[Post · 3 of 5 used]', 'Post headline']);
  assert.equal(h.phoneState.mirror.tab, 'metered');
});

test('Reader tab strip: ring swipes and keyboard wrap four choices while the Clipped list stays in place', async () => {
  const docs = readerFixture();
  const calls = withNews(docs, { feeds: [{ id: NEWS_FEED, name: 'Wire' },
    { id: NEWS_FEED_2, name: 'Harbour Post', access: 'metered', allowance: 5 }] });
  withLibrary(docs);
  const h = await newsHarness(docs, true);
  await h.scroll('down');
  const rows = readerRows(h), cursor = cursorRow(h), pages = h.pages.length, reads = calls.news;
  await h.tap();
  assert.equal(readerRows(h)[0].trim(), 'Feed   Metered  [Clipped]  PC Library');
  await h.tap();
  assert.deepEqual(readerRows(h), rows, 'picking the current tab closes the strip');
  await h.tap();
  await h.scroll('down');
  assert.match(readerRows(h)[0], /\[PC Library\]/);
  await h.scroll('down');
  assert.match(readerRows(h)[0], /\[Feed\]/, 'forward wraps to the first tab');
  await h.key('ArrowLeft');
  assert.match(readerRows(h)[0], /\[PC Library\]/, 'backward wraps to the last tab');
  await h.back();
  assert.deepEqual(readerRows(h), rows, 'double-click cancels');
  await h.key('Enter');
  await h.key('ArrowLeft');
  assert.match(readerRows(h)[0], /\[Metered\]/);
  await h.key('Escape');
  assert.deepEqual(readerRows(h), rows, 'Esc cancels');
  await h.tap();
  await h.scroll('up');
  assert.deepEqual(readerRows(h).slice(1), rows.slice(1));
  assert.equal(cursorRow(h), cursor);
  assert.equal(h.pages.length, pages);
  assert.equal(calls.news, reads);
  assert.equal(h.storage.get('reader-tab'), 'saved');
  assert.equal(h.phoneState.mirror.tab, 'saved');
  await h.key('Enter');
  assert.equal(h.storage.get('reader-tab'), 'metered');
  assert.equal(h.phoneState.mirror.tab, 'metered');
  assert.equal(cursorRow(h), 1);
  assert.match(readerRows(h)[0], /\[Metered 5\/5/);
});

test('Reader tab strip: the live phone preview opens, moves and picks with only Feed and Clipped', async () => {
  const docs = readerFixture();
  withNews(docs);
  const h = await newsHarness(docs);
  const phone = previewGestures(h);
  const row = [200, nativeRowY(1)];
  const rows = readerRows(h);
  await phone.tap(row);
  assert.equal(readerRows(h)[0].trim(), 'Feed  [Clipped]');
  await phone.drag([[50, 80]]);
  assert.equal(readerRows(h)[0].trim(), '[Feed]  Clipped');
  assert.deepEqual(readerRows(h).slice(1), rows.slice(1));
  assert.equal(cursorRow(h), 1);
  await phone.doubleTap(row);
  assert.deepEqual(readerRows(h), rows);
  await phone.tap(row);
  await phone.drag([[190, 80]]);
  assert.equal(readerRows(h)[0].trim(), '[Feed]  Clipped');
  await phone.tap(row);
  assert.equal(h.phoneState.mirror.tab, 'news');
  assert.equal(readerRows(h)[1], 'Markets open higher');
});

test('News: selecting Feed with the tab strip shows its headline list with the age or state on the right', async () => {
  const docs = readerFixture();
  const calls = withNews(docs);
  withLibrary(docs);
  const h = await newsHarness(docs, true);
  assert.match(readerRows(h)[0], /^Feed \{1\}  \[Clipped \{\d+\}\]  PC Library$/);
  assert.equal(container(h, 'menu-count').content.trim(), '1-8 of 11', 'Native: one tab row keeps eight documents');
  assert.equal(readerRows(h).length, 9, 'row 0 plus nine content rows: no native scroll');
  assert.match(container(h, 'head').content, /^\[Reader\]/);
  await readerTabTo(h); // Clipped -> PC Library
  assert.match(readerRows(h)[0], /\[PC Library\]/);
  await readerTabTo(h); // PC Library -> Feed
  assert.match(readerRows(h)[0], /\[Feed \{1\}\]/);
  assert.ok(calls.news >= 1);
  assert.deepEqual(calls.list.at(-1).slice(0, 2), [NEWS_FEED, 0], 'one feed: its headlines under the tab');
  assert.deepEqual(readerRows(h).slice(1), ['Markets open higher', 'Storm closes the harbour', 'Port strike talks fail', 'Quiet day at the station']);
  assert.deepEqual(rightColumn(h).slice(1), ['[2h]', '[Fetching]', '[Failed]', '']);
  await readerTabTo(h); // Feed -> Clipped
  assert.match(readerRows(h)[0], /^\S.*\[Clipped/);
  assert.equal(readerRows(h)[1], 'Field journal');
});

test('News: a click opens the article; a double-click returns to the News tab; Left/Right switch tabs', async () => {
  const docs = readerFixture();
  const calls = withNews(docs);
  const h = await newsHarness(docs);
  assert.match(readerRows(h)[0], /^Feed \{1\}  \[Clipped \{\d+\}\]$/);
  await readerTabTo(h);
  assert.match(readerRows(h)[0], /\[Feed/);
  assert.equal(cursorRow(h), 1, 'cursor stays on the tab row after a pick');
  await h.key('ArrowLeft');
  assert.match(readerRows(h)[0], /^\S.*\[Clipped/);
  await h.key('ArrowRight');
  assert.match(readerRows(h)[0], /\[Feed/);
  await h.pickRow(2); // first headline
  assert.deepEqual(calls.open, [[NEWS_FEED, '1000000000000001']]);
  assert.ok(readerOpen(h), 'the article is open');
  assert.match(container(h, 'body').content, /Markets open higher on Monday/);
  await h.back();
  assert.match(container(h, 'head').content, /^\[Reader\]/);
  assert.match(readerRows(h)[0], /\[Feed/);
  assert.equal(cursorRow(h), 2, 'Back selects the headline that opened the article');
  assert.equal(readerRows(h)[cursorRow(h) - 1], 'Markets open higher');
});

test('News: several feeds show under the News tab; a failed fetch shows its reason and a click reads the feed\'s preview', async () => {
  const docs = readerFixture();
  const calls = withNews(docs, { feeds: [{ id: NEWS_FEED, name: 'Wire' }, { id: NEWS_FEED_2, name: 'Harbour Post' }], failOpen: true });
  const h = await newsHarness(docs);
  await readerTabTo(h);
  assert.match(container(h, 'head').content, /^\[Reader\]/);
  assert.deepEqual(readerRows(h).slice(1), ['Wire {1}', 'Harbour Post {1}']);
  assert.deepEqual(rightColumn(h).slice(1), ['[Free]', '[Free]'], 'access type on the right (custom feeds default to free)');
  await h.pickRow(2);
  assert.deepEqual(calls.list.at(-1).slice(0, 2), [NEWS_FEED, 0]);
  assert.match(container(h, 'head').content, /^\[Wire\]/);
  await h.pickRow(3);
  assert.deepEqual(calls.open.at(-1), [NEWS_FEED, '1000000000000003']);
  assert.match(container(h, 'body').content, /^Could not fetch this article: site refused the fetch, no archive copy\./);
  await h.tap();
  assert.deepEqual(calls.preview, [[NEWS_FEED, '1000000000000003', 'Preview']]);
  assert.match(container(h, 'body').content, /Talks ended without a deal/);
  await h.back();
  assert.match(container(h, 'head').content, /^\[Wire\]/, 'back from the preview: the headline list');
  await h.back();
  assert.match(container(h, 'head').content, /^\[Reader\]/, 'then the Reader News tab with the feeds');
  assert.deepEqual(readerRows(h).slice(1), ['Wire {1}', 'Harbour Post {1}']);
});

test('News: without the bridge\'s feeds there is no News tab', async () => {
  const docs = readerFixture();
  const h = await moduleHarness({ capabilities: { modules: ['coding', 'reader'], readerEngines: docs.engines, readerNews: 0 }, storage: { module: 'reader', 'reader-tab': 'saved' }, reader: docs.reader });
  assert.equal(readerRows(h)[0], 'Field journal');
});

test('Reader tabs: the selected tab is restored when Reader opens again', async () => {
  const docs = readerFixture();
  withNews(docs);
  const h = await newsHarness(docs);
  await readerTabTo(h);
  assert.match(readerRows(h)[0], /\[Feed/);
  assert.equal(h.storage.get('reader-tab'), 'news');
  const restored = await moduleHarness({ capabilities: { modules: ['coding', 'reader'], readerEngines: docs.engines, readerNews: 1 },
    storage: Object.fromEntries(h.storage), reader: docs.reader });
  assert.equal(restored.storage.get('reader-tab'), 'news');
  assert.match(readerRows(restored)[0], /\[Feed/);
  assert.deepEqual(readerRows(restored).slice(1, 2), ['Markets open higher']);
});

test('News: Native Reader list page size with the tab row; paging and the cursor after a refresh; Terminus fit', async () => {
  // PC only: eight documents under the tab row.
  const browseDocs = readerFixture();
  withLibrary(browseDocs);
  const browse = await libraryHarness(browseDocs);
  assert.equal(browseDocs.calls.listSize.at(-1), 8);
  assert.equal(readerRows(browse).length, 9);
  assert.equal(container(browse, 'menu-count').content.trim(), '1-8 of 11');
  // News only: one tab row, still eight documents.
  const newsDocs = readerFixture();
  withNews(newsDocs);
  const newsOnly = await newsHarness(newsDocs);
  assert.equal(newsDocs.calls.listSize.at(-1), 8);
  assert.match(readerRows(newsOnly)[0], /^\S.*\[Clipped/);
  assert.equal(readerRows(newsOnly)[1], 'Field journal');
  assert.equal(readerRows(newsOnly).length, 9);
  assert.equal(container(newsOnly, 'menu-count').content.trim(), '1-8 of 11');
  // News and PC: still eight documents (one tab row, not two lead rows).
  const bothDocs = readerFixture();
  withLibrary(bothDocs);
  withNews(bothDocs);
  const both = await newsHarness(bothDocs, true);
  assert.equal(bothDocs.calls.listSize.at(-1), 8);
  assert.match(readerRows(both)[0], /^Feed \{1\} .*PC Library$/);
  assert.equal(readerRows(both).length, 9);
  assert.equal(container(both, 'menu-count').content.trim(), '1-8 of 11');
  while (cursorRow(both) !== 2) await both.scroll(cursorRow(both) > 2 ? 'up' : 'down');
  assert.equal(readerRows(both)[1], 'Field journal');
  bothDocs.items.unshift({ id: 'doc-new', title: 'Harbour opening times', kind: 'article', source: 'link', addedAt: Date.now(), status: 'ready',
    engine: 'browser', opened: false, position: 0, length: 10 });
  bothDocs.texts['doc-new'] = 'New text.';
  await both.debounce();
  assert.equal(readerRows(both)[2], 'Field journal', 'the new document is on top');
  assert.equal(cursorRow(both), 3, 'the cursor stays on Field journal');
  for (let i = 0; i < 8; i++) await both.scroll('down');
  assert.deepEqual(bothDocs.calls.list.slice(-1), [1]);
  assert.match(readerRows(both)[0], /^Feed \{1\} .*PC Library$/);
  assert.equal(container(both, 'menu-count').content.trim(), '9-12 of 12');
  for (let i = 0; i < 8; i++) await both.scroll('up');
  assert.equal(container(both, 'menu-count').content.trim(), '1-8 of 12');
  // Terminus: one tab row; the widest case fits.
  const pixelDocs = readerFixture();
  withLibrary(pixelDocs);
  withNews(pixelDocs);
  const pixel = await moduleHarness({ capabilities: { modules: ['coding', 'reader'], readerEngines: pixelDocs.engines, readerLibrary: true, readerNews: 1 },
    storage: { module: 'reader', 'reader-tab': 'saved', 'list-text': 'terminus' }, reader: pixelDocs.reader });
  const rows = fineExports.fineListLayout('terminus').rows;
  assert.equal(pixelDocs.calls.listSize.at(-1), rows - 1 - 1);
  assert.ok(1 + 1 + Math.min(12, rows - 2) <= rows, 'row 0, tab row and the documents fit');
  const widest = readerTabsExports.buildReaderTabRow(['saved', 'news', 'pc'], 'saved', { saved: 99, news: 99 }, 'terminus');
  assert.ok(fineExports.fineMeasure('terminus')(widest) <= readerTabsExports.fineTabMax('terminus'), 'widest tab row fits Terminus');
  assert.ok(listExports.glassWidth(readerTabsExports.buildReaderTabRow(['saved', 'news', 'pc'], 'saved', { saved: 99, news: 99 }, 'native'))
    <= readerTabsExports.NATIVE_TAB_MAX, 'widest tab row fits native');
});

// ---- Reader tabs 2 (2026-12-07, worker reader-tabs-2): Clipped / Feed / PC Library, the phone mark, 'Only on phone' ----
const TAB_NAMES = {
  en: ['Clipped', 'Feed', 'PC Library'], 'zh-Hans': ['剪藏', '资讯', 'PC 文库'], 'zh-Hant': ['剪藏', '動態', 'PC 文庫'], fr: ['Clips', 'Flux', 'Biblio PC'],
  de: ['Clips', 'Feed', 'PC-Bibl.'], it: ['Ritagli', 'Feed', 'Libreria PC'], ja: ['クリップ', 'フィード', 'PCライブラリ'], ko: ['클립', '피드', 'PC 라이브러리'],
  es: ['Recortes', 'Feed', 'Bibl. PC'],
};
test('Reader tabs 2: the tab names in nine languages; the widest row fits Native and every pixel font; labels are kept whole', () => {
  const ALL_ON = { saved: true, news: true, metered: true, pc: true };
  try {
    for (const [lang, names] of Object.entries(TAB_NAMES)) {
      i18nExports.setLang(lang);
      assert.deepEqual(['saved', 'news', 'pc'].map(tab => readerTabsExports.readerTabLabel(tab)), names, lang);
      // Widest case: all counts at 99, the selected tab and the others filtered (each adds '|P').
      for (const flags of [{}, ALL_ON]) {
        for (const font of ['native', ...fineExports.FINE_FONTS]) {
          const row = readerTabsExports.buildReaderTabRow(['news', 'metered', 'saved', 'pc'], 'saved',
            { saved: 99, news: 99, metered: 99, meteredAllowance: '99/100' }, font, flags);
          const measure = font === 'native' ? listExports.glassWidth : fineExports.fineMeasure(font);
          const max = font === 'native' ? readerTabsExports.NATIVE_TAB_MAX : readerTabsExports.fineTabMax(font);
          assert.ok(measure(row) <= max, `${lang} ${font} ${JSON.stringify(flags)}: '${row}' ${measure(row)} > ${max}`);
          for (const name of [...names, i18nExports.t('readerTabMetered')]) {
            assert.ok(row.includes(Array.from(name)[0]), `${lang} ${font}: '${row}' keeps ${name}`);
          }
          assert.ok(row.includes('99/100'), `${lang} ${font}: remaining allowance survives label shortening`);
        }
      }
    }
    i18nExports.setLang('en');
    assert.equal(readerTabsExports.buildReaderTabRow(['saved', 'news', 'pc'], 'saved', { saved: 2, news: 5 }, 'native'), '[Clipped {2}]  Feed {5}  PC Library');
    assert.equal(readerTabsExports.buildReaderTabRow(['saved', 'news', 'pc'], 'news', { saved: 2, news: 5 }, 'native', { news: true }), 'Clipped {2}  [Feed {5}|P]  PC Library');
    for (const lang of Object.keys(TAB_NAMES)) {
      i18nExports.setLang(lang);
      assert.ok(i18nExports.t('readerLocationAll') && i18nExports.t('readerLocationPhone'), `${lang}: filter labels`);
      assert.notEqual(i18nExports.t('readerLocationAll'), i18nExports.t('readerLocationPhone'), lang);
      if (lang !== 'en') assert.notEqual(i18nExports.t('readerLocationAll'), 'Location: All', lang);
    }
  } finally { i18nExports.setLang('en'); }
});

test('Reader tabs 2: the phone mark on a right column, the stored filter, local paging', () => {
  assert.equal(readerTabsExports.withPhoneMark('[Web|20:04]', true), '[Web|20:04|P]');
  assert.equal(readerTabsExports.withPhoneMark('[Web|20:04]', false), '[Web|20:04]');
  assert.equal(readerTabsExports.withPhoneMark('', true), '[P]');
  assert.deepEqual({ ...readerTabsExports.markRow({ title: 'x', right: '[PDF|35%]' }, true) }, { title: 'x', right: '[PDF|35%|P]' });
  assert.deepEqual({ ...readerTabsExports.parsePhoneOnly(undefined) }, { saved: false, news: false, metered: false, pc: false });
  assert.deepEqual({ ...readerTabsExports.parsePhoneOnly('not json') }, { saved: false, news: false, metered: false, pc: false });
  assert.deepEqual({ ...readerTabsExports.parsePhoneOnly('["news","bogus","pc"]') }, { saved: false, news: true, metered: false, pc: true });
  assert.equal(readerTabsExports.serializePhoneOnly({ saved: true, news: false, pc: true }), '["saved","pc"]');
  const rows = Array.from({ length: 10 }, (_, i) => i);
  assert.deepEqual({ ...readerTabsExports.pagePhoneRows(rows, 0, 8) }.items, rows.slice(0, 8));
  const last = readerTabsExports.pagePhoneRows(rows, 5, 8);
  assert.deepEqual([last.page, last.items.length, last.hasMore, last.pages], [1, 2, false, 2], 'a page past the end clamps');
});

test('Reader tabs 2: online, rows with a phone copy end with |P in all three places; Only on phone filters, pages and counts; Show all restores', async () => {
  const seed = await seededPhoneCopy(async store => {
    await store.saveDoc({ item: savedItem('doc-journal', 'Field journal'), doc: { text: 'Keeping a field journal.', position: 0 } });
    // Ten phone copies not in the bridge's first page: paging under the filter is the phone's own.
    for (let i = 0; i < 9; i++) await store.saveDoc({ item: savedItem(`phone-${i}`, `Phone copy ${i + 1}`, { addedAt: Date.now() - (i + 1) * 1000 }), doc: { text: 'Text.', position: 0 } });
    await store.saveDoc({ item: savedItem('doc-news-1', 'Markets open higher', { addedAt: Date.now() - 50_000 }), doc: { text: 'News text.', position: 0 }, sourceLabel: 'Wire', newsFeed: NEWS_FEED, inFeed: true });
    await store.setFeeds([{ id: NEWS_FEED, name: 'Wire', refreshedAt: 1, headlines: [{ key: '1000000000000001', title: 'Markets open higher', id: 'doc-news-1', publishedAt: Date.now() - 3600_000 }] }], new Set(['doc-news-1']));
  });
  const docs = readerFixture();
  withNews(docs);
  const h = await moduleHarness({ paired: true, capabilities: { modules: ['coding', 'reader'], readerEngines: docs.engines, readerNews: 1 },
    storage: { code: 'eho1.fixture.code', module: 'reader', 'reader-tab': 'saved', ...seed }, reader: docs.reader });
  // Clipped: Field journal has a copy (mark), Trail handbook does not.
  const rowsNow = () => readerRows(h).slice(1).map((title, i) => [title, rightColumn(h)[i + 1]]);
  const journal = rowsNow().find(([title]) => title === 'Field journal');
  assert.match(journal[1], /\|P\]$/, `marked: ${journal[1]}`);
  assert.doesNotMatch(rowsNow().find(([title]) => title === 'Trail handbook')[1], /\|P/);
  assert.ok(!/\|P/.test(readerRows(h)[0]), 'no filter yet: the tab row has no mark');
  // Feed tab: the saved headline is marked, one not on the phone is not.
  await readerTabTo(h);
  const feedRows = rowsNow();
  assert.match(feedRows.find(([title]) => title === 'Markets open higher')[1], /\|P\]$/);
  assert.doesNotMatch(feedRows.find(([title]) => title === 'Storm closes the harbour')[1], /\|P/);
  await readerTabTo(h); // back to Clipped
  assert.match(readerRows(h)[0], /^\S.*\[Clipped/);
  // The long-press row filters Clipped to the phone's copies: ten non-news copies, eight a page.
  assert.ok(Array.from(h.pages.at(-1).menuObject.menuItems, item => item.itemName).includes('Location: All'));
  await h.menu(1133);
  assert.match(readerRows(h)[0], /^Feed.*\[Clipped \{10\}\|P\]/, readerRows(h)[0]);
  assert.equal(container(h, 'menu-count').content.trim(), '1-8 of 10');
  assert.equal(readerRows(h).length, 9);
  assert.ok(rightColumn(h).slice(1).every(right => /\|P\]$/.test(right)), 'every filtered row has the mark');
  assert.deepEqual(JSON.parse(h.storage.get('reader-tab-phone')), ['saved']);
  assert.ok(Array.from(h.pages.at(-1).menuObject.menuItems, item => item.itemName).includes('Location: Phone'));
  for (let i = 0; i < 9; i++) await h.scroll('down'); // from the tab row through eight copies onto page two
  assert.equal(container(h, 'menu-count').content.trim(), '9-10 of 10', 'paging follows the filter');
  assert.equal(readerRows(h).length, 3, 'tab row plus two copies');
  // The Feed tab is not filtered (kept per tab): its tab keeps its own state.
  assert.doesNotMatch(readerRows(h)[0].split('  ')[0], /\|P/);
  // Switch off: the bridge's list again, nothing filtered.
  await h.menu(1133);
  assert.doesNotMatch(readerRows(h)[0], /\|P/);
  assert.ok(readerRows(h).includes('Trail handbook'));
  assert.deepEqual(JSON.parse(h.storage.get('reader-tab-phone')), []);
  // Feed filter: kept per tab, shown on the tab, the headline list is the phone's.
  await readerTabTo(h);
  await h.menu(1133);
  assert.match(readerRows(h)[0], /^\[Feed \{1\}\|P\]  Clipped \{\d+\}/, readerRows(h)[0]);
  assert.deepEqual(readerRows(h).slice(1), ['Markets open higher']);
  assert.match(rightColumn(h)[1], /\|P\]$/);
  assert.deepEqual(JSON.parse(h.storage.get('reader-tab-phone')), ['news']);
  // Back on Clipped the filter is off there (per tab).
  await readerTabTo(h);
  assert.ok(readerRows(h).includes('Trail handbook'));
});

test('Reader tabs 2: the filter is restored from the phone; offline shows no mark and no filter row', async () => {
  const seed = await seededPhoneCopy(async store => {
    await store.saveDoc({ item: savedItem('b1', 'Offline book', { kind: 'pdf', engine: 'text' }), doc: { text: 'Book text.', position: 0 } });
    await store.saveDoc({ item: savedItem('a1', 'Offline article'), doc: { text: 'Article text.', position: 0 }, sourceLabel: 'Link' });
  });
  const calls = [];
  const away = await moduleHarness({ paired: true, healthError: new TypeError('Failed to fetch'), capabilities: { modules: ['coding', 'reader'] },
    storage: { code: 'eho1.fixture.code', module: 'reader', 'reader-tab': 'saved', 'reader-tab-phone': '["saved"]', ...seed }, reader: awayReader(calls) });
  assert.deepEqual(rightColumn(away).sort(), ['[PDF|On phone]', '[Web|On phone]'], 'offline rows are unchanged');
  assert.ok(!Array.from(away.pages.at(-1).menuObject?.menuItems ?? [], item => item.itemName).includes('Location: All'));
  const docs = readerFixture();
  withNews(docs);
  const online = await moduleHarness({ paired: true, capabilities: { modules: ['coding', 'reader'], readerEngines: docs.engines, readerNews: 1 },
    storage: { code: 'eho1.fixture.code', module: 'reader', 'reader-tab': 'saved', 'reader-tab-phone': '["saved"]', ...seed }, reader: docs.reader });
  assert.match(readerRows(online)[0], /^\S.*\[Clipped \{2\}\|P\]/, readerRows(online)[0]);
  assert.deepEqual(readerRows(online).slice(1).sort(), ['Offline article', 'Offline book']);
});

// ---- Only on phone in a paper's headline list (2026-12-07, worker phone-filter-feeds) ----
test('Paper filter: markHead puts |P inside the head brackets, fits Native and every pixel font in nine languages', () => {
  assert.equal(readerTabsExports.markHead('[Wire]', true), '[Wire|P]');
  assert.equal(readerTabsExports.markHead('[Wire]', false), '[Wire]');
  assert.equal(readerTabsExports.markHead('Wire', true), 'Wire P');
  try {
    for (const lang of Object.keys(TAB_NAMES)) {
      i18nExports.setLang(lang);
      const long = '[Washington Post|P]';
      assert.ok(listExports.glassWidth(readerTabsExports.markHead(listExports.moduleButton('Washington Post'), true)) <= 548, `${lang}: Native head`);
      for (const font of fineExports.FINE_FONTS) {
        const head = readerTabsExports.markHead(listExports.moduleButton('Washington Post'), true);
        assert.ok(fineExports.fineCells(head, font) <= fineExports.fineLayout(font).columns, `${lang} ${font}: '${head}' (${long})`);
      }
    }
  } finally { i18nExports.setLang('en'); }
});

test('Paper filter: the long-press row in a paper list filters to phone copies, pages and counts, shares the Feed tab state, opens a copy and returns', async () => {
  const seed = await seededPhoneCopy(async store => {
    const ids = [];
    for (let i = 0; i < 12; i++) {
      const id = `paper-copy-${i}`;
      ids.push(id);
      await store.saveDoc({ item: savedItem(id, `Wire copy ${i + 1}`, { addedAt: Date.now() - i * 1000 }), doc: { text: `Copy ${i + 1}.`, position: 0 }, sourceLabel: 'Wire', newsFeed: NEWS_FEED, inFeed: true });
    }
    await store.setFeeds([{ id: NEWS_FEED, name: 'Wire', refreshedAt: 1, headlines: ids.map((id, i) => ({ key: `20000000000000${String(i).padStart(2, '0')}`, title: `Wire copy ${i + 1}`, id, publishedAt: Date.now() - i * 60_000 })) }], new Set(ids));
  });
  const docs = readerFixture();
  withNews(docs, { feeds: [{ id: NEWS_FEED, name: 'Wire' }, { id: NEWS_FEED_2, name: 'Harbour Post' }] });
  const h = await moduleHarness({ paired: true, capabilities: { modules: ['coding', 'reader'], readerEngines: docs.engines, readerNews: 2 },
    storage: { code: 'eho1.fixture.code', module: 'reader', 'reader-tab': 'saved', ...seed }, reader: docs.reader });
  await readerTabTo(h); // Feed tab: the feed list
  await h.pickRow(2); // Wire (first feed; row 1 is the tab row)
  assert.match(container(h, 'head').content, /^\[Wire\]/);
  const names = () => Array.from(h.pages.at(-1).menuObject.menuItems, item => item.itemName);
  assert.ok(names().includes('Location: All'), 'the row is in the paper list menu');
  assert.deepEqual(readerRows(h).filter(t => /Storm|Port strike/.test(t)).length, 2, 'unfiltered: the bridge list, rows without a copy');
  await h.menu(1133);
  assert.match(container(h, 'head').content, /^\[Wire\|P\]/, container(h, 'head').content);
  assert.deepEqual(JSON.parse(h.storage.get('reader-tab-phone')), ['news']);
  assert.ok(names().includes('Location: Phone'));
  assert.ok(rightColumn(h).every((right, i) => i === 0 || /\|P\]$/.test(right)), 'every row has the mark');
  assert.ok(!readerRows(h).some(t => /Storm|Port strike|Quiet day/.test(t)), 'only phone copies');
  const first = container(h, 'menu-count').content.trim();
  assert.match(first, /^1-\d+ of 12$/, first);
  const perPage = Number(first.match(/^1-(\d+)/)[1]);
  for (let i = 0; i < perPage; i++) await h.scroll('down'); // past the last row of page one
  assert.match(container(h, 'menu-count').content.trim(), new RegExp(`^${perPage + 1}-12 of 12$`), 'paging follows the filter');
  // Shared state: the Feed tab shows the same filter, nothing hidden by a per-paper switch.
  await h.back();
  assert.match(readerRows(h)[0], /\[Feed[^\]]*\|P\]/, readerRows(h)[0]);
  // The Feed tab's own row switches the shared state off: the paper opens unfiltered.
  await h.menu(1133);
  assert.deepEqual(JSON.parse(h.storage.get('reader-tab-phone')), []);
  await h.pickRow(2);
  assert.match(container(h, 'head').content, /^\[Wire\]/);
  assert.ok(readerRows(h).some(t => /Storm closes the harbour/.test(t)));
  // On in the paper, Show all in the paper: the same state, both ways.
  await h.menu(1133);
  assert.match(container(h, 'head').content, /^\[Wire\|P\]/);
  await h.menu(1133);
  assert.match(container(h, 'head').content, /^\[Wire\]/);
  assert.deepEqual(JSON.parse(h.storage.get('reader-tab-phone')), []);
  // The other paper follows the same rule; it has no phone copy, so its list is one empty note.
  await h.back();
  await h.pickRow(3);
  assert.match(container(h, 'head').content, /^\[Harbour Post\]/);
  await h.menu(1133);
  assert.match(container(h, 'head').content, /^\[Harbour Post\|P\]/, container(h, 'head').content);
  assert.deepEqual(readerRows(h).length, 1, 'an empty note only');
});

test('Paper filter: offline there is no filter row in the paper list and nothing is marked', async () => {
  const seed = await seededPhoneCopy(async store => {
    await store.saveDoc({ item: savedItem('off-1', 'Offline wire one'), doc: { text: 'Text.', position: 0 }, sourceLabel: 'Wire', newsFeed: NEWS_FEED, inFeed: true });
    await store.setFeeds([{ id: NEWS_FEED, name: 'Wire', refreshedAt: 1, headlines: [{ key: '3000000000000001', title: 'Offline wire one', id: 'off-1', publishedAt: Date.now() }] }], new Set(['off-1']));
  });
  const calls = [];
  const away = await moduleHarness({ paired: true, healthError: new TypeError('Failed to fetch'), capabilities: { modules: ['coding', 'reader'] },
    storage: { code: 'eho1.fixture.code', module: 'reader', 'reader-tab': 'saved', 'reader-tab-phone': '["news"]', ...seed }, reader: awayReader(calls) });
  await readerTabTo(away);
  assert.deepEqual(readerRows(away).slice(1), ['Offline wire one']);
  assert.ok(!Array.from(away.pages.at(-1).menuObject?.menuItems ?? [], item => item.itemName).includes('Location: All'));
  assert.ok(!/\|P/.test(rightColumn(away).join('')), 'offline: no mark');
});

// ---- Location row both ways (2026-12-08, worker location-back) ----
// Eugene (beta 1.0.229): in a paper's headline list 'Location: All' filtered, and the filtered list had no way back.
// The long-press menu must offer the row in every state of every list the filter redraws, in both fonts, with the
// font and dimming rows beside it.
for (const listFont of ['native', 'terminus']) {
  test(`Location row: switches back from the filtered paper list, the tabs and the empty filtered list (${listFont} list font)`, async () => {
    const seed = await seededPhoneCopy(async store => {
      await store.saveDoc({ item: savedItem('lb-clip', 'Harbour notes'), doc: { text: 'Notes.', position: 0 } });
      await store.saveDoc({ item: savedItem('lb-news', 'Wire copy'), doc: { text: 'Wire.', position: 0 }, sourceLabel: 'Wire', newsFeed: NEWS_FEED, inFeed: true });
      await store.setFeeds([{ id: NEWS_FEED, name: 'Wire', refreshedAt: 1, headlines: [{ key: '5000000000000001', title: 'Wire copy', id: 'lb-news', publishedAt: Date.now() }] }], new Set(['lb-news']));
    });
    const docs = readerFixture();
    withNews(docs, { feeds: [{ id: NEWS_FEED, name: 'Wire' }, { id: NEWS_FEED_2, name: 'Harbour Post' }] });
    const h = await moduleHarness({ paired: true, capabilities: { modules: ['coding', 'reader'], readerEngines: docs.engines, readerNews: 2 },
      storage: { code: 'eho1.fixture.code', module: 'reader', 'reader-tab': 'saved', 'list-text': listFont, ...seed }, reader: docs.reader });
    const names = () => Array.from(h.pages.at(-1).menuObject?.menuItems ?? [], item => item.itemName);
    const state = () => JSON.parse(h.storage.get('reader-tab-phone') ?? '[]');
    const expectRow = (label, where) => {
      const list = names();
      assert.equal(list.filter(n => /^Location: /.test(n)).length, 1, `${where}: exactly one Location row in ${list.join(' | ')}`);
      assert.ok(list.includes(label), `${where}: ${label} in ${list.join(' | ')}`);
    };
    const expectFontRows = where => {
      const list = names();
      assert.ok(list.some(n => /^Font: /.test(n)), `${where}: font row in ${list.join(' | ')}`);
      assert.ok(list.some(n => /^Extra dimming: /.test(n)), `${where}: dimming row in ${list.join(' | ')}`);
    };
    await readerTabTo(h); // Feed tab
    await h.pickRow(2); // the paper Wire (row 1 is the tab row)
    expectRow('Location: All', 'paper, all');
    expectFontRows('paper, all');
    await h.menu(1133);
    assert.deepEqual(state(), ['news']);
    expectRow('Location: Phone', 'paper, filtered');
    expectFontRows('paper, filtered');
    await h.menu(1133); // back to all, from the filtered paper list
    assert.deepEqual(state(), []);
    expectRow('Location: All', 'paper, back to all');
    expectFontRows('paper, back to all');
    await h.menu(1133);
    expectRow('Location: Phone', 'paper, filtered again');
    // The Feed tab follows (shared state) and offers the way back too.
    await h.back();
    expectRow('Location: Phone', 'Feed tab, filtered');
    await h.menu(1133);
    assert.deepEqual(state(), []);
    expectRow('Location: All', 'Feed tab, all');
    // The paper with no phone copy: the filtered list is one empty note and still has the row.
    await h.pickRow(3);
    await h.menu(1133);
    expectRow('Location: Phone', 'empty filtered paper list');
    expectFontRows('empty filtered paper list');
    await h.menu(1133);
    assert.deepEqual(state(), []);
    expectRow('Location: All', 'empty paper list, back to all');
    // Clipped tab: the same round trip.
    await h.back();
    await readerTabTo(h); // Clipped
    await h.menu(1133);
    expectRow('Location: Phone', 'Clipped, filtered');
    await h.menu(1133);
    expectRow('Location: All', 'Clipped, back to all');
  });
}

// ---- Location row after the Feed tab filtered the paper (2026-12-08, worker ai-flap) ----
// Eugene's real order: Reader -> Feed tab -> a paper -> 'Location: All' -> back to the Feed tab (now filtered, the state is
// shared) -> the same paper again. That open went through showOfflineNewsList (the phone-copy list of the filtered Feed tab),
// which had no Location row: 'a one-way street'. It must offer the row, and switching must work from there both ways.
test('Location row: a paper opened from the filtered Feed tab has the row and switches back', async () => {
  // Two papers with phone copies: the filtered Feed tab then lists the papers (one paper would list its headlines).
  const seed = await seededPhoneCopy(async store => {
    await store.saveDoc({ item: savedItem('lo-news', 'Wire copy'), doc: { text: 'Wire.', position: 0 }, sourceLabel: 'Wire', newsFeed: NEWS_FEED, inFeed: true });
    await store.saveDoc({ item: savedItem('lo-news-2', 'Harbour copy', { opened: true }), doc: { text: 'Harbour.', position: 0 }, sourceLabel: 'Harbour Post', newsFeed: NEWS_FEED_2, inFeed: true });
    await store.setFeeds([
      { id: NEWS_FEED, name: 'Wire', refreshedAt: 1, headlines: [{ key: '5000000000000001', title: 'Wire copy', id: 'lo-news', publishedAt: Date.now() }] },
      { id: NEWS_FEED_2, name: 'Harbour Post', refreshedAt: 1, headlines: [{ key: '5000000000000002', title: 'Harbour copy', id: 'lo-news-2', publishedAt: Date.now() }] },
    ], new Set(['lo-news', 'lo-news-2']));
  });
  const docs = readerFixture();
  withNews(docs, { feeds: [{ id: NEWS_FEED, name: 'Wire' }, { id: NEWS_FEED_2, name: 'Harbour Post' }] });
  const h = await moduleHarness({ paired: true, capabilities: { modules: ['coding', 'reader'], readerEngines: docs.engines, readerNews: 2 },
    storage: { code: 'eho1.fixture.code', module: 'reader', 'reader-tab': 'saved', ...seed }, reader: docs.reader });
  const names = () => Array.from(h.pages.at(-1).menuObject?.menuItems ?? [], item => item.itemName);
  const state = () => JSON.parse(h.storage.get('reader-tab-phone') ?? '[]');
  const expectRow = (label, where) => {
    const list = names();
    assert.equal(list.filter(n => /^Location: /.test(n)).length, 1, `${where}: exactly one Location row in ${list.join(' | ')}`);
    assert.ok(list.includes(label), `${where}: ${label} in ${list.join(' | ')}`);
  };
  await readerTabTo(h); // Feed tab
  await h.pickRow(2); // the paper Wire
  expectRow('Location: All', 'paper, all');
  await h.menu(1133);
  assert.deepEqual(state(), ['news']);
  expectRow('Location: Phone', 'paper, filtered');
  await h.back(); // the Feed tab, filtered
  assert.match(readerRows(h)[0], /\[Feed \{1\}\|P\]/);
  assert.deepEqual(readerRows(h).slice(1), ['Wire {1}', 'Harbour Post']);
  assert.deepEqual(Array.from(h.phoneState.mirror.rows, row => row.titleSuffix), [' {1}', undefined]);
  assert.deepEqual(Array.from(h.phoneState.mirror.rows, row => Array.from(row.paperLabels)), [['[1]', '[1]'], ['[1]', '[1]']]);
  await h.pickRow(3);
  await h.back();
  assert.match(readerRows(h)[0], /\[Feed/);
  assert.equal(cursorRow(h), 3, 'Back from the phone copies selects their paper on the filtered tab');
  await h.pickRow(2); // the same paper again, from the filtered Feed tab
  expectRow('Location: Phone', 'paper opened from the filtered Feed tab');
  await h.menu(1133);
  assert.deepEqual(state(), []);
  expectRow('Location: All', 'paper, back to all from the filtered Feed tab');
  await h.menu(1133);
  expectRow('Location: Phone', 'paper, filtered once more');
});

// ---- Location row online from a cold start (2026-12-07, worker location-row) ----
// Real phone order: capabilities first, phone-copy store not opened until connect opens it. The long-press value row
// must be in every tab and every paper list online (not Demo); offlineUsable no longer waits for offlineStore !== null.
test('Location row: cold start (capabilities first) offers Location: All in Clipped, Feed, PC Library and a paper list; Demo has none', async () => {
  const seed = await seededPhoneCopy(async store => {
    await store.saveDoc({ item: savedItem('loc-clip', 'Harbour notes'), doc: { text: 'Notes.', position: 0 } });
    await store.saveDoc({ item: savedItem('loc-news', 'Wire copy'), doc: { text: 'Wire.', position: 0 }, sourceLabel: 'Wire', newsFeed: NEWS_FEED, inFeed: true });
    await store.setFeeds([{ id: NEWS_FEED, name: 'Wire', refreshedAt: 1, headlines: [{ key: '4000000000000001', title: 'Wire copy', id: 'loc-news', publishedAt: Date.now() }] }], new Set(['loc-news']));
  });
  const docs = readerFixture();
  withNews(docs, { feeds: [{ id: NEWS_FEED, name: 'Wire' }, { id: NEWS_FEED_2, name: 'Harbour Post' }] });
  withLibrary(docs);
  const apiTrace = [];
  const h = await moduleHarness({
    paired: true,
    apiTrace,
    capabilities: { modules: ['coding', 'reader'], readerEngines: docs.engines, readerNews: 2, readerLibrary: true },
    storage: { code: 'eho1.fixture.code', module: 'reader', 'reader-tab': 'saved', ...seed },
    reader: docs.reader,
  });
  assert.ok(apiTrace.indexOf('capabilities:start') < apiTrace.indexOf('health'), 'capabilities before health, as on a phone');
  const names = () => Array.from(h.pages.at(-1).menuObject?.menuItems ?? [], item => item.itemName);
  // Clipped (first paint, store opened during connect — not by a prior menu toggle).
  assert.match(readerRows(h)[0], /^\S.*\[Clipped/);
  assert.ok(names().includes('Location: All'), `Clipped menu: ${names().join(' | ')}`);
  // Feed tab, preceding Clipped.
  await h.phone().readerSelectTab('news');
  assert.match(readerRows(h)[0], /\[Feed/);
  assert.ok(names().includes('Location: All'), `Feed menu: ${names().join(' | ')}`);
  // PC Library tab, preceding Feed.
  await h.phone().readerSelectTab('pc');
  assert.match(readerRows(h)[0], /\[PC Library\]/);
  assert.ok(names().includes('Location: All'), `PC Library menu: ${names().join(' | ')}`);
  // A paper's headline list (from Feed: two feeds).
  await readerTabTo(h); // PC Library -> Feed
  await h.pickRow(2); // Wire
  assert.match(container(h, 'head').content, /^\[Wire\]/);
  assert.ok(names().includes('Location: All'), `paper menu: ${names().join(' | ')}`);
  // Demo mode: phone copy is off, so no Location row (no pairing / demo code path).
  const demoDocs = readerFixture();
  withNews(demoDocs);
  withLibrary(demoDocs);
  const demo = await moduleHarness({
    capabilities: { modules: ['coding', 'reader'], readerEngines: demoDocs.engines, readerNews: 1, readerLibrary: true },
    storage: { module: 'reader', 'reader-tab': 'saved' },
    reader: demoDocs.reader,
  });
  assert.match(readerRows(demo)[0], /^\S.*\[Clipped/);
  assert.ok(!Array.from(demo.pages.at(-1).menuObject?.menuItems ?? [], item => item.itemName).includes('Location: All'),
    `Demo must not offer Location: ${Array.from(demo.pages.at(-1).menuObject?.menuItems ?? [], item => item.itemName).join(' | ')}`);
});

test('list cursor: a heading row is never selected; swipe up from the first selectable row stays', async () => {
  // News feeds under the tab: row 0 is Reader, row 1 the tab, cursor on a feed stays.
  const feedDocs = readerFixture();
  withNews(feedDocs, { feeds: [{ id: NEWS_FEED, name: 'Wire' }, { id: NEWS_FEED_2, name: 'Harbour Post' }] });
  const feeds = await newsHarness(feedDocs);
  await readerTabTo(feeds);
  assert.match(container(feeds, 'head').content, /^\[Reader\]/);
  assert.equal(cursorRow(feeds), 1);
  await feeds.scroll('down');
  assert.equal(cursorRow(feeds), 2);
  await feeds.scroll('up');
  assert.equal(cursorRow(feeds), 1, 'up from a feed returns to the tab');
  await feeds.pickRow(2);
  assert.match(container(feeds, 'head').content, /^\[Wire\]/);
  assert.equal(feeds.pages.at(-1).listObject, undefined, 'native pickHead list: the head is outside any firmware list');
  assert.equal(cursorRow(feeds), 1);
  await feeds.scroll('up');
  assert.equal(cursorRow(feeds), 1, 'headline list: swipe up from row 1 stays');
  await feeds.key('ArrowUp');
  assert.equal(cursorRow(feeds), 1, 'headline list: keyboard Up from row 1 stays');

  // One-feed News tab: headlines under the tab; the module button stays reachable above the tab.
  const headlineDocs = readerFixture();
  withNews(headlineDocs);
  const headlines = await newsHarness(headlineDocs);
  await readerTabTo(headlines);
  assert.match(container(headlines, 'head').content, /^\[Reader\]/);
  assert.equal(cursorRow(headlines), 1);
  await headlines.scroll('up');
  assert.equal(cursorRow(headlines), 0, 'News tab: swipe up reaches the module button');
  await headlines.scroll('down');
  assert.equal(cursorRow(headlines), 1);
  await headlines.scroll('down');
  assert.equal(cursorRow(headlines), 2, 'down reaches the first headline');

  // Library roots under the PC tab: row 1 is the tab, row 2 Recently opened.
  const libDocs = readerFixture();
  withLibrary(libDocs);
  const library = await libraryHarness(libDocs);
  await readerTabTo(library);
  assert.match(container(library, 'head').content, /^\[Reader\]/);
  assert.equal(cursorRow(library), 1);
  await library.scroll('up');
  assert.equal(cursorRow(library), 0, 'PC tab: swipe up reaches the module button');
  await library.scroll('down');
  await library.scroll('down');
  assert.equal(cursorRow(library), 2, 'PC tab: down reaches Recently opened');

  // A module list still reaches row 0 (the module button).
  const moduleDocs = readerFixture();
  withNews(moduleDocs);
  const moduleList = await newsHarness(moduleDocs);
  while (cursorRow(moduleList) > 0) await moduleList.scroll('up');
  assert.equal(cursorRow(moduleList), 0, 'module list: row 0 is still selectable');
  assert.match(container(moduleList, 'head').content, /^\[Reader/);

  // Paging headlines under the News tab: PageDown / PageUp turn pages (Left/Right on the tab switch tabs).
  const pageDocs = readerFixture();
  const now = Date.now();
  const pageCalls = withNews(pageDocs);
  pageDocs.reader.newsList = async (feed, page, size) => {
    pageCalls.list.push([feed, page, size]);
    const items = page === 0
      ? Array.from({ length: size }, (_, i) => ({ key: `p0-${i}`, title: `Page0 story ${i + 1}`, state: 'ready', publishedAt: now }))
      : [{ key: 'p1-0', title: 'Page1 story', state: 'ready', publishedAt: now }];
    return { ok: true, feed: { id: feed, name: 'Wire' }, items, hasMore: page === 0, total: size + 1, refreshedAt: now };
  };
  const paging = await newsHarness(pageDocs);
  await readerTabTo(paging);
  assert.equal(cursorRow(paging), 1);
  await paging.key('PageDown');
  assert.deepEqual(pageCalls.list.at(-1).slice(0, 2), [NEWS_FEED, 1], 'PageDown next page');
  assert.equal(readerRows(paging)[1], 'Page1 story');
  await paging.key('PageUp');
  assert.deepEqual(pageCalls.list.at(-1).slice(0, 2), [NEWS_FEED, 0], 'PageUp previous page');
  assert.match(container(paging, 'menu-count').content.trim(), /^1-/);

  // A text picker with lead headings: swipe up from the first choice stays on it.
  const pdfDocs = readerFixture({ engines: { text: true, marker: true, claude: true, codex: false }, pdfSettings: ['local', 'text', 'ask', 'claude'] });
  const pdf = await readerHarness(pdfDocs);
  await pdf.flush();
  await pdf.menu(1119);
  const pdfRows = choiceRows(pdf);
  assert.equal(pdfRows[0], 'PDF conversion');
  assert.ok(pdfRows[2].startsWith('>'), pdfRows[2]);
  await pdf.scroll('up');
  assert.ok(choiceRows(pdf)[2].startsWith('>'), 'PDF picker: swipe up from the first choice stays');
  await pdf.scroll('up');
  assert.ok(choiceRows(pdf)[2].startsWith('>'), 'PDF picker: a second swipe up still stays');

  // Pixel-font News feeds under the tab: the cursor stays on the tab.
  const pixelDocs = readerFixture();
  withNews(pixelDocs, { feeds: [{ id: NEWS_FEED, name: 'Wire' }, { id: NEWS_FEED_2, name: 'Harbour Post' }] });
  const pixel = await moduleHarness({ capabilities: { modules: ['coding', 'reader'], readerEngines: pixelDocs.engines, readerNews: 1 },
    storage: { module: 'reader', 'reader-tab': 'saved', 'list-text': 'terminus' }, reader: pixelDocs.reader });
  await readerTabTo(pixel);
  assert.deepEqual(cursorRows(listScreen(pixel), 'terminus'), [1]);
  await pixel.scroll('up');
  assert.deepEqual(cursorRows(listScreen(pixel), 'terminus'), [0], 'pixel News feeds: swipe up reaches the module button');
});

test('News: the list of feeds pages under the News tab (10 and 30 feeds, native and pixel fonts): no overflow, the cursor returns to the same feed', async () => {
  for (const [count, font] of [[10, 'native'], [30, 'native'], [10, 'terminus'], [30, 'terminus']]) {
    const native = font === 'native';
    const feeds = Array.from({ length: count }, (_, n) => ({ id: (n + 1).toString(16).padStart(16, '0'), name: `Feed number ${n + 1}` }));
    const docs = readerFixture();
    const calls = withNews(docs, { feeds });
    const h = await moduleHarness({ capabilities: { modules: ['coding', 'reader'], readerEngines: docs.engines, readerNews: count },
      storage: { module: 'reader', 'reader-tab': 'saved', ...(!native && { 'list-text': font }) }, reader: docs.reader });
    await readerTabTo(h);
    // Rows a page under the tab: native eight, pixel list rows minus row 0 and the tab.
    const size = native ? 8 : fineExports.fineListLayout(font).rows - 2;
    if (native) {
      assert.match(container(h, 'head').content, /^\[Reader\]/, `${font} ${count}`);
      assert.equal(readerRows(h).length, 1 + Math.min(count, size), `${count} feeds: tab + one page, no scroll bar`);
      assert.equal(container(h, 'menu-count').content.trim(), `1-${Math.min(count, size)} of ${count}`);
      assert.equal(cursorRow(h), 1, 'the tab stays selected after a cycle');
      assert.equal(readerRows(h)[1], 'Feed number 1 {1}');
    }
    // From the tab, size downs reach the last feed; one more turns the page (when there is one).
    for (let i = 0; i < size; i++) await h.scroll('down');
    if (count > size) {
      await h.scroll('down');
      if (native) assert.equal(container(h, 'menu-count').content.trim(), `${size + 1}-${Math.min(count, 2 * size)} of ${count}`, 'the second page');
      if (native) assert.equal(readerRows(h)[1], `Feed number ${size + 1} {1}`);
      await h.pickRow(3);
      assert.equal(calls.list.at(-1)[0], feeds[size + 1].id, `${font} ${count}: the second feed of page two`);
      await h.back();
      if (native) assert.equal(readerRows(h)[1], `Feed number ${size + 1} {1}`, 'back on page two');
      if (native) assert.equal(cursorRow(h), 3, 'Back selects the second paper on page two');
      else assert.deepEqual(cursorRows(listScreen(h), font), [3], 'Back paints the cursor on the second paper');
      if (native) {
        assert.match(container(h, 'head').content, /^\[Reader\]/);
        assert.equal(readerRows(h)[1], `Feed number ${size + 1} {1}`, 'still on page two after back');
        // Keep swiping up through the tab onto page one.
        for (let i = 0; i < size + 2; i++) await h.scroll('up');
        assert.equal(container(h, 'menu-count').content.trim(), `1-${size} of ${count}`, 'swipes up reach page one');
      }
    } else {
      await h.pickRow(2);
      assert.equal(calls.list.at(-1)[0], feeds[0].id, `${font} ${count}: opens the first feed`);
      await h.back();
      assert.deepEqual(cursorRows(listScreen(h), font), [2]);
    }
  }
});

test('News: a full Metered page fits the body and paging reaches every headline', async () => {
  for (const font of ['native', 'terminus']) {
    const bodyRows = font === 'native' ? 9 : fineExports.fineListLayout(font).rows - 1;
    const docs = readerFixture();
    const paper = { id: NEWS_FEED, name: 'Wire', access: 'metered', allowance: 5 };
    withNews(docs, { feeds: [paper] });
    const headlines = Array.from({ length: bodyRows - 1 }, (_, i) => ({ key: String(i), title: `Story ${i + 1}`, state: 'ready' }));
    docs.reader.newsList = async (_id, page, size) => ({ feed: paper, total: headlines.length,
      items: headlines.slice(page * size, (page + 1) * size), hasMore: (page + 1) * size < headlines.length });
    const h = await moduleHarness({ paired: true, capabilities: { modules: ['reader'], readerNews: 1 },
      storage: { code: 'eho1.fixture.code', module: 'reader', 'reader-tab': 'saved', 'list-text': font }, reader: docs.reader });
    await readerTabTo(h);
    const rows = () => [...h.phoneState.mirror.rows].map(row => row.title);
    if (font === 'native') {
      assert.equal(readerRows(h).length, bodyRows, 'tab, budget and headlines fill nine body rows');
      assert.match(readerRows(h)[0], /\[Metered 5\/5/);
      assert.deepEqual(readerRows(h).slice(1), rows());
    }
    assert.match(rows()[0], /0 of 5 used/);
    assert.equal(rows().length + 1, bodyRows, 'the phone shows the same budget and headline page');
    const firstPage = rows().slice(1);
    assert.equal(h.phoneState.mirror.count, `1-${bodyRows - 2} of ${headlines.length}`);
    await h.key('PageDown');
    assert.deepEqual([...firstPage, ...rows().slice(1)], headlines.map(item => item.title));
    if (font === 'native') assert.deepEqual(readerRows(h).slice(1), rows());
    await h.pickRow(3);
    await h.back();
    if (font === 'native') assert.equal(cursorRow(h), 3);
    // The budget heading is flush left and also puts ink in the cursor column at row 2.
    else assert.deepEqual(cursorRows(listScreen(h), font).filter(row => row !== 2), [3]);
    assert.equal(rows()[1], headlines.at(-1).title);
    await h.key('PageUp');
    assert.deepEqual(rows().slice(1), firstPage);
  }
});

test('Library: Back selects the same folder when the PC tab and root picker paginate differently', async () => {
  for (const font of ['native', 'terminus']) {
    const docs = readerFixture();
    const calls = withLibrary(docs);
    const roots = Array.from({ length: 10 }, (_, i) => ({ id: String(i), label: `Folder ${i + 1}`, available: true }));
    docs.reader.library = async () => ({ roots });
    const h = await libraryHarness(docs, { 'reader-tab': 'pc', 'list-text': font });
    if (font === 'native') await h.key('PageDown');
    await h.pickRow(font === 'native' ? 3 : 11); // Ninth folder in both fonts.
    assert.equal(calls.browse.at(-1)[0], roots[8].id);
    await h.back();
    if (font === 'native') {
      assert.equal(cursorRow(h), 2);
      assert.equal(readerRows(h)[cursorRow(h) - 1], 'Folder 9');
    } else assert.deepEqual(cursorRows(listScreen(h), font), [10]);
  }
});

// ---- Reading without the PC (2026-12-07; app/src/offline-store.ts, main.ts readerOfflineHome) ----
// The phone copy is seeded with the real store on a map (the SDK storage), the bridge refuses every call (a TypeError, as fetch
// does in airplane mode), and the Reader was the module in use: its list is the phone's, no call reaches the bridge.
async function seededPhoneCopy(fn) {
  const map = new Map();
  const sdk = { get: async key => map.get(key) ?? '', set: async (key, value) => { map.set(key, value); return true; } };
  const store = await offlineStoreExports.OfflineStore.open(offlineStoreExports.createSdkBackend(sdk, 4096), { now: Date.now });
  await fn(store);
  return Object.fromEntries(map);
}
const awayReader = calls => new Proxy({}, { get: (_, name) => async () => { calls.push(String(name)); throw new TypeError('Failed to fetch'); } });
const savedItem = (id, title, over = {}) => ({ id, title, kind: 'article', source: 'link', engine: 'readability', addedAt: Date.now(), status: 'ready', opened: false, position: 0, length: 40, ...over });

test('offline: the Reader opens on the phone\'s copy (no offline page), marks it, reads a saved document, and queues the place; Delete says it needs the PC', async () => {
  const body = 'First paragraph of the saved book.\n\nSecond paragraph, still on the phone.';
  const seed = await seededPhoneCopy(async store => {
    await store.saveDoc({ item: savedItem('b1', 'Offline book', { kind: 'pdf', engine: 'text', length: body.length }), doc: { text: body, position: 0 } });
    await store.saveDoc({ item: savedItem('a1', 'Saved article', { addedAt: Date.now() - 1000 }), doc: { text: 'Short article text.', position: 0 }, sourceLabel: 'Wire', newsFeed: 'f1', inFeed: true });
    await store.setFeeds([{ id: 'f1', name: 'Wire', refreshedAt: 1, headlines: [{ key: 'k1', title: 'Saved headline', id: 'a1', publishedAt: Date.now() - 3600_000 }] }], new Set(['a1']));
  });
  const calls = [];
  const h = await moduleHarness({ paired: true, healthError: new TypeError('Failed to fetch'), storage: { code: 'eho1.fixture.code', module: 'reader', 'reader-tab': 'saved', ...seed },
    capabilities: { modules: ['coding', 'reader'] }, reader: awayReader(calls) });
  assert.ok(!/Cannot reach your PC/.test(JSON.stringify(h.pages.at(-1))), 'not the offline page');
  assert.match(readerRows(h)[0], /^Feed \{1\}  \[Clipped \{1\}\]$/);
  // Saved lists what he sent, not News articles (2026-12-07): the News article shows under the News tab only.
  assert.deepEqual(readerRows(h).slice(1), ['Offline book']);
  assert.deepEqual(rightColumn(h).slice(1), ['[PDF|On phone]']);
  assert.ok(h.phoneCalls.some(call => call[0] === 'connection' && call[1] === 'offline'));
  // A document opens from the phone.
  await h.pickRow(2);
  assert.ok(readerOpen(h), 'the saved book is open');
  assert.ok(JSON.stringify(h.pages.at(-1)).includes('First paragraph of the saved book.'));
  assert.deepEqual(calls.filter(name => name === 'doc'), [], 'no call to read the document');
  await h.debounce();
  const queue = JSON.parse([...h.storage].find(([key]) => key === 'offline.h.queue') ? await (async () => {
    const head = JSON.parse(h.storage.get('offline.h.queue'));
    let out = '';
    for (let i = 0; i < head.n; i++) out += h.storage.get(`offline.c.queue.${head.gen}.${i}`);
    return out;
  })() : '{}');
  assert.equal(queue.positions?.b1?.position, 0, 'the place is queued for the bridge');
  // Back to the list; Delete from the long-press menu says it needs the PC.
  await h.back();
  assert.match(readerRows(h)[0], /^\S.*\[Clipped/);
  assert.deepEqual(readerRows(h).slice(1), ['Offline book']);
  // News tab: the saved feed (one feed: its saved articles), no call to the news routes.
  await readerTabTo(h);
  assert.match(readerRows(h)[0], /\[Feed/);
  assert.deepEqual(readerRows(h).slice(1), ['Saved headline']);
  assert.ok(!calls.includes('news') && !calls.includes('newsList'));
  await h.pickRow(2);
  assert.ok(readerOpen(h), 'the saved article is open');
  await h.back();
  assert.equal(cursorRow(h), 2, 'Back selects the saved headline offline');
});

test('offline: nothing saved shows a single path to add a copy', async () => {
  const empty = await moduleHarness({ paired: true, healthError: new TypeError('Failed to fetch'), storage: { code: 'eho1.fixture.code', module: 'reader', 'reader-tab': 'saved' },
    capabilities: { modules: ['coding', 'reader'] }, reader: awayReader([]) });
  assert.deepEqual(readerRows(empty), ['PC online: open once or share a link from Android.']);
  const coding = await moduleHarness({ paired: true, healthError: new TypeError('Failed to fetch'), storage: { code: 'eho1.fixture.code', module: 'coding' },
    capabilities: { modules: ['coding', 'reader'] }, reader: awayReader([]) });
  assert.deepEqual(readerRows(coding), readerRows(empty));
});

// ---- Airplane mode (2026-12-11, worker reader-airplane; Eugene on beta 1.0.265: "I tested airplane mode and the reader
// module disappeared") ----
// Until this fix the offline start offered the Reader only when the saved module was 'reader' (13f1e27f, beta 1.0.216);
// from any other module the module list (beta 1.0.244: Coding and Markets) had no Reader, and the Coding page was a text
// page, so the glasses had no strip to reach it. These tests start from Coding, Email and Markets, with and without copies.
const offlineBook = 'Harbour field notes, first page.\n\nSecond page, still on the phone.';
const seededBook = () => seededPhoneCopy(store => store.saveDoc({ item: savedItem('b1', 'Harbour field notes', { kind: 'pdf', engine: 'text', length: offlineBook.length }),
  doc: { text: offlineBook, position: 0 } }));
test('unpaired Reader opens a cached copy without an OpenRouter key', async () => {
  const h = await moduleHarness({ storage: { code: '', module: 'coding', ...await seededBook() } });
  assert.equal(lastConnection(h), 'unpaired');
  assert.deepEqual([...h.phone().modules().offered], ['reader', 'markets']);
  assert.deepEqual(readerRows(h), ['Harbour field notes']);
  await h.pickRow(1);
  assert.match(JSON.stringify(h.pages.at(-1)), /Harbour field notes, first page/);
});

test('offline phone removal updates the Reader and leaves the bridge untouched', async () => {
  const calls = [];
  const h = await coldOffline('reader', await seededBook(), { calls });
  await h.phone().removePhoneCopy({ id: 'b1' });
  await h.flush();
  assert.doesNotMatch(readerRows(h).join(), /Harbour field notes/);
  assert.deepEqual(calls, []);
});
const coldOffline = async (module, seed = {}, extra = {}) => moduleHarness({ paired: true, healthError: new TypeError('Failed to fetch'),
  storage: { code: 'eho1.fixture.code', module, ...seed }, capabilities: { modules: ['coding', 'email', 'reader'] }, reader: awayReader(extra.calls ?? []), ...extra });

test('airplane mode, cold start from Coding: Reader opens the phone copy and the strip only offers phone modules', async () => {
  const calls = [];
  const h = await coldOffline('coding', await seededBook(), { calls });
  assert.deepEqual([...h.phone().modules().offered], ['reader', 'markets']);
  assert.equal(h.phone().modules().selected, 'reader');
  assert.deepEqual(readerRows(h), ['Harbour field notes']);
  assert.ok(rightColumn(h).includes('[PDF|On phone]'), rightColumn(h).join('|'));
  await h.pickRow(1);
  assert.ok(readerOpen(h), 'the copy opens');
  assert.ok(JSON.stringify(h.pages.at(-1)).includes('Harbour field notes, first page.'));
  assert.deepEqual(calls.filter(name => name === 'doc' || name === 'list'), [], 'nothing is read from the bridge');
});

test('airplane mode, cold start from Email: Tab and Ctrl+4 reach the Reader, Ctrl+1 cannot open Coding', async () => {
  const h = await coldOffline('email', await seededBook());
  assert.deepEqual([...h.phone().modules().offered], ['reader', 'markets'], 'Email needs the PC');
  assert.deepEqual(readerRows(h), ['Harbour field notes']);
  await h.key('Tab'); await h.debounce();
  assert.equal(h.phone().modules().selected, 'markets');
  await h.key('1', { ctrlKey: true }); await h.debounce();
  assert.equal(h.phone().modules().selected, 'markets');
  await h.key('4', { ctrlKey: true }); await h.debounce();
  assert.equal(h.phone().modules().selected, 'reader');
  assert.deepEqual(readerRows(h), ['Harbour field notes']);
  // The phone bar is offered the Reader too (phone.ts keeps it while offline; tests/reader-card.test.mjs 'airplane mode').
  assert.equal(lastConnection(h), 'offline');
});

test('airplane mode with no copies: the Reader is still offered and explains itself', async () => {
  const h = await coldOffline('coding');
  assert.ok(h.phone().modules().offered.includes('reader'));
  await h.key('4', { ctrlKey: true }); await h.debounce();
  assert.deepEqual(readerRows(h), ['PC online: open once or share a link from Android.']);
  assert.doesNotMatch(JSON.stringify(h.pages.at(-1)), /Reader unavailable|Cannot reach your PC/);
});

test('losing the bridge mid-session: the Reader opens on the phone copy, also an empty one, instead of Reader unavailable', async () => {
  const calls = [];
  const h = await moduleHarness({ paired: true, storage: { code: 'eho1.fixture.code', module: 'coding' },
    capabilities: { modules: ['coding', 'reader'] }, reader: awayReader(calls) });
  assert.equal(lastConnection(h), 'connected');
  await h.key('4', { ctrlKey: true }); await h.debounce();
  assert.equal(h.phone().modules().selected, 'reader');
  assert.ok(calls.includes('list'), 'the Reader asked the bridge first');
  assert.deepEqual(readerRows(h), ['PC online: open once or share a link from Android.']);
  assert.deepEqual([...h.phone().modules().offered], ['reader', 'markets']);
  assert.equal(lastConnection(h), 'offline');
});

// ---- News headline gutter (2026-12-07; app/src/reader-news.ts headlineMarker) ----
// '/' fetched and not opened, '-' opened, moving dots while fetching, 'o' where no article is fetched. Synthetic headlines.
const newsGutter = h => container(h, 'menu-cursor').content.split('\n').map(row => row.slice(1));
const NEWS_DOTS = ['·  ', ' · ', '  ·'];
function newsGutterList(docs, headlines) {
  docs.reader.newsList = async (feed, page, size) => ({ ok: true, feed: { id: feed, name: 'Wire' }, items: headlines, hasMore: false, total: headlines.length, refreshedAt: Date.now() });
}
const gutterHeadlines = () => [
  { key: '2000000000000001', title: 'Unread story', state: 'ready', id: 'doc-news-1' },
  { key: '2000000000000002', title: 'Read story', state: 'ready', id: 'doc-news-1', opened: true },
  { key: '2000000000000003', title: 'Being fetched', state: 'fetching', id: 'doc-news-2' },
  { key: '2000000000000004', title: 'Failed story', state: 'failed' },
  { key: '2000000000000005', title: 'Not tried yet', state: 'unopened' },
  { key: '2000000000000006', title: 'Only a summary', state: 'summary' },
];

test('News gutter: the Reader News tab marks / unopened, - opened, the dots while fetching (they step), o not fetched', async () => {
  const docs = readerFixture();
  withNews(docs);
  newsGutterList(docs, gutterHeadlines());
  const h = await newsHarness(docs);
  await readerTabTo(h); // Saved -> News
  // Row 0 is the module button, row 1 the tab row, then the headlines.
  const gutter = newsGutter(h);
  assert.deepEqual([gutter[2], gutter[3], gutter[5], gutter[6], gutter[7]], ['/', '-', 'o', 'o', 'o']);
  assert.ok(NEWS_DOTS.includes(gutter[4]), `moving dots: '${gutter[4]}'`);
  // The animation advances a frame on each step.
  const frames = [gutter[4]];
  const step = [...h.timers.values()][0];
  assert.ok(step, 'a dot timer runs while a headline is being fetched');
  for (let i = 0; i < 3; i++) { await step(); await h.flush(); frames.push(newsGutter(h)[4]); }
  assert.ok(frames.every(frame => NEWS_DOTS.includes(frame)), frames.join('|'));
  assert.equal(new Set(frames).size, 3, `three different dot frames: ${frames.join('|')}`);
});

test('News gutter: the headline list of a feed (a pickHead list) animates the dots and marks the rows; opened after reading', async () => {
  const docs = readerFixture();
  withNews(docs, { feeds: [{ id: NEWS_FEED, name: 'Wire' }, { id: NEWS_FEED_2, name: 'Harbour Post' }] });
  const headlines = gutterHeadlines();
  newsGutterList(docs, headlines);
  const h = await newsHarness(docs);
  await readerTabTo(h);
  await h.pickRow(2); // the Wire feed
  assert.match(container(h, 'head').content, /^\[Wire\]/);
  let gutter = newsGutter(h);
  assert.deepEqual([gutter[1], gutter[2], gutter[4], gutter[5], gutter[6]], ['/', '-', 'o', 'o', 'o']);
  assert.ok(NEWS_DOTS.includes(gutter[3]), `moving dots: '${gutter[3]}'`);
  // Before this fix the dots never moved here: no timer was started for a list that is not a module's.
  const timers = [...h.timers.values()];
  assert.equal(timers.length, 1, 'one dot timer');
  const frames = [gutter[3]];
  for (let i = 0; i < 3; i++) { await timers[0](); await h.flush(); frames.push(newsGutter(h)[3]); }
  assert.equal(new Set(frames).size, 3, `the dots step: ${frames.join('|')}`);
  // The failed row keeps its label on the right.
  assert.ok(rightColumn(h).includes('[Failed]'));
  // The list is read again every 5 s while a fetch runs: the article is ready and was opened, the dots stop, '-' shows.
  headlines[0].opened = true;
  headlines[2].state = 'ready'; headlines[2].opened = true;
  assert.ok([...h.timeouts.values()].some(({ delay }) => delay === 5000), 'a re-read is scheduled');
  await h.debounce();
  gutter = newsGutter(h);
  assert.deepEqual([gutter[1], gutter[2], gutter[3], gutter[4]], ['-', '-', '-', 'o']);
  assert.equal(h.timers.size, 0, 'the dot timer stops with the last busy row');
});

test('News gutter: o draws in the native font and in every pixel font; a busy headline row draws the dots there too', () => {
  for (const font of fineExports.FINE_FONTS) assert.equal(fineExports.missingGlyphs('o/-', font).length, 0, `${font} has o, / and -`);
  assert.equal(listExports.glassWidth('o') > 0, true);
  const rows = [{ title: 'Unread', marker: '/' }, { title: 'Not fetched', marker: 'o' }, { title: 'Fetching', marker: '', busy: true }];
  for (const font of fineExports.FINE_FONTS) {
    const frames = [0, 1, 2].map(frame => JSON.stringify(fineExports.fineListTiles({ head: { button: '[Wire]', title: '', count: '' }, rows }, font, fineExports.INK_MAX, 1, frame)));
    assert.equal(new Set(frames).size, 3, `${font}: the dots step`);
    const withO = JSON.stringify(fineExports.fineListTiles({ head: { button: '[Wire]', title: '', count: '' }, rows: [{ title: 'Not fetched', marker: 'o' }] }, font, fineExports.INK_MAX, 1, 0));
    const blank = JSON.stringify(fineExports.fineListTiles({ head: { button: '[Wire]', title: '', count: '' }, rows: [{ title: 'Not fetched', marker: '' }] }, font, fineExports.INK_MAX, 1, 0));
    assert.notEqual(withO, blank, `${font}: o is drawn in the gutter`);
  }
});

test('Reddit phone tap changes the mirrored unread mark when the post is displayed, before returning to the list', async () => {
  const docs = readerFixture();
  withNews(docs, { feeds: [{ id: NEWS_FEED, name: 'r/fixture', kind: 'reddit' }] });
  const headline = { key: '2000000000000001', title: 'Fixture image', state: 'ready', id: 'doc-news-1',
    reddit: { subreddit: 'fixture', score: 2, comments: 1, image: true } };
  const video = { key: '2000000000000002', title: 'Fixture video', state: 'unopened',
    reddit: { subreddit: 'fixture', score: 0, comments: 0, image: true, video: true } };
  docs.texts['doc-news-1'] = 'u/invented_author: [Image 1]\n-u/sample_reply: Full comment.';
  const item = docs.items.find(row => row.id === headline.id);
  const list = async () => ({ ok: true, feed: { id: NEWS_FEED, name: 'r/fixture', kind: 'reddit' }, items: [
    { ...headline, opened: item.opened }, video,
  ], hasMore: false, total: 2, refreshedAt: Date.now() });
  docs.reader.newsList = list;
  const h = await newsHarness(docs);
  await readerTabTo(h);
  const marks = () => [...h.phoneState.mirror.rows].map(row => row.marker);
  assert.deepEqual(marks(), ['/', 'o']);
  assert.deepEqual(newsGutter(h).slice(2, 4), marks());
  h.phoneState.mirror.rows[0].pick();
  for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve));
  assert.ok(readerOpen(h));
  assert.equal(item.opened, true);
  assert.deepEqual(marks(), ['-', 'o']);
  await h.back();
  assert.deepEqual(newsGutter(h).slice(2, 4), marks());
});

test('News gutter offline: / and - from the phone copy under the News tab and in a feed\'s list', async () => {
  const seed = await seededPhoneCopy(async store => {
    await store.saveDoc({ item: savedItem('a1', 'Unread saved', { addedAt: Date.now() - 1000 }), doc: { text: 'Short article text.', position: 0 }, sourceLabel: 'Wire', newsFeed: 'f1', inFeed: true });
    await store.saveDoc({ item: savedItem('a2', 'Read saved', { addedAt: Date.now() - 2000, opened: true }), doc: { text: 'Another text.', position: 0 }, sourceLabel: 'Wire', newsFeed: 'f1', inFeed: true });
    await store.setFeeds([{ id: 'f1', name: 'Wire', refreshedAt: 1, headlines: [
      { key: 'k1', title: 'Unread saved', id: 'a1', publishedAt: Date.now() - 3600_000 }, { key: 'k2', title: 'Read saved', id: 'a2', publishedAt: Date.now() - 7200_000 }] }], new Set(['a1', 'a2']));
  });
  const h = await moduleHarness({ paired: true, healthError: new TypeError('Failed to fetch'), storage: { code: 'eho1.fixture.code', module: 'reader', 'reader-tab': 'saved', ...seed },
    capabilities: { modules: ['coding', 'reader'] }, reader: awayReader([]) });
  await readerTabTo(h);
  assert.deepEqual(readerRows(h).slice(1), ['Unread saved', 'Read saved']);
  assert.deepEqual(newsGutter(h).slice(2, 4), ['/', '-']);
});

// ---- Long-press rows on News, library and offline lists (2026-12-07, worker news-fonts) ----
// Eugene: "I also want each of the newspaper submenus to have options to use our fonts". These lists are pickHead lists, not
// module lists: they get the same two rows ('Font: ...', 'Extra dimming: ...') and every way out returns to the SAME list, page
// and row. Synthetic feeds and headlines; no network.
const LIST_MENU_ROWS = [[1004, 'Font: Native ~10x27'], [1006, 'Extra dimming: Off']];
// Every long-press menu ends with the '?' page (2026-12-15).
const KEYS_MENU_ROW = [1099, 'Keys and voice commands'];

test('News headline list: long-press has Font, Extra dimming and Fetch again; Back returns to the same row', async () => {
  const docs = readerFixture();
  const calls = withNews(docs, { feeds: [{ id: NEWS_FEED, name: 'Wire' }, { id: NEWS_FEED_2, name: 'Harbour Post' }] });
  const h = await newsHarness(docs);
  await readerTabTo(h); // Saved -> News
  await h.pickRow(2); // the Wire feed: its headline list (a pickHead list)
  assert.match(container(h, 'head').content, /^\[Wire\]/);
  assert.deepEqual(menuRows(h), [...LIST_MENU_ROWS, [1115, 'Fetch again'], [1149, 'Sort / Filter'], KEYS_MENU_ROW]);
  for (let i = 0; i < 3; i++) await h.scroll('down');
  assert.equal(cursorRow(h), 4, 'the cursor is on the fourth headline');
  // Back out of Compare fonts: the same list, the same row.
  await h.menu(1004);
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'fine-native'), 'Compare fonts');
  await h.back();
  assert.match(container(h, 'head').content, /^\[Wire\]/);
  assert.equal(cursorRow(h), 4);
  // Extra dimming: back out, then choose a level; both return to the list on that row.
  await h.menu(1006);
  assert.ok(!h.pages.at(-1).menuObject, 'the dimming page has no menu');
  assert.match(container(h, 'body').content, /Native has 4 levels\. Pixel fonts dim further\.$/);
  await h.back();
  assert.equal(cursorRow(h), 4);
  await h.menu(1006);
  await h.scroll('down');
  await h.tap();
  assert.notEqual(h.storage.get('reader-ink'), undefined, 'a level was saved');
  assert.match(container(h, 'head').content, /^\[Wire\]/);
  assert.equal(cursorRow(h), 4);
  assert.match(menuRows(h)[1][1], /^Extra dimming: /);
  // A pixel font: the list is drawn again in it (tile page), still on the same list and the same row.
  await h.menu(1004);
  await h.scroll('down');
  await h.tap();
  assert.equal(h.storage.get('list-text'), fineExports.FONTS_BY_SIZE[0]);
  assert.equal(h.pages.at(-1).containerTotalNum, 5, 'the headline list is drawn in the pixel font');
  assert.equal(menuRows(h)[0][1], `Font: ${menuRows(h)[0][1].slice(6)}`);
  assert.notEqual(menuRows(h)[0][1], 'Font: Native ~10x27');
  assert.deepEqual(calls.list.at(-1).slice(0, 2), [NEWS_FEED, 0]);
  await h.tap(); // the cursor was on the fourth headline
  assert.deepEqual(calls.open.at(-1), [NEWS_FEED, '1000000000000004']);
});

test('G2 Fetch again acts on the selected headline and the open article, then the marker settles', async () => {
  for (const multiple of [false, true]) {
    const docs = readerFixture();
    withNews(docs, multiple ? { feeds: [{ id: NEWS_FEED, name: 'Wire' }, { id: NEWS_FEED_2, name: 'Harbour Post' }] } : {});
    const headlines = [
      { key: '2000000000000001', title: 'First story', state: 'ready', id: 'doc-news-1' },
      { key: '2000000000000002', title: 'Second story', state: 'ready', id: 'doc-news-1' },
    ];
    newsGutterList(docs, headlines);
    const requests = [];
    docs.reader.newsRefetch = async (feed, key) => {
      requests.push([feed, key]);
      const headline = headlines.find(entry => entry.key === key);
      headline.state = 'fetching';
      return { ok: true, id: headline.id, state: headline.state };
    };
    const h = await newsHarness(docs);
    await readerTabTo(h);
    if (multiple) await h.pickRow(2);
    // Select the second headline with a scroll, without opening it.
    await h.scroll('down');
    if (!multiple) await h.scroll('down');
    await h.menu(1115);
    assert.deepEqual(requests, [[NEWS_FEED, headlines[1].key]]);
    assert.ok(NEWS_DOTS.includes(newsGutter(h)[multiple ? 2 : 3]));
    headlines[1].state = 'failed';
    await h.debounce();
    assert.match(rightColumn(h).join(' '), /\[Failed\]/);
    await h.pickRow(multiple ? 1 : 2);
    assert.ok(readerOpen(h), 'the first headline opens as an article');
    assert.ok(menuRows(h).some(([id, label]) => id === 1115 && label === 'Fetch again'));
    await h.menu(1115);
    assert.deepEqual(requests.at(-1), [NEWS_FEED, headlines[0].key]);
    assert.ok(NEWS_DOTS.includes(newsGutter(h)[multiple ? 1 : 2]));
  }
});

test('News native text keeps its ink in aligned and compact lists, article uploads and page turns', async () => {
  for (const rejectAlignedMenu of [false, true]) {
    const docs = readerFixture();
    withNews(docs, { feeds: [{ id: NEWS_FEED, name: 'Wire' }, { id: NEWS_FEED_2, name: 'Harbour Post' }] });
    docs.texts['doc-news-1'] = Array.from({ length: 45 }, (_, i) => `The harbour reported steady winds in observation ${i + 1}.`).join('\n');
    const h = await harness(15, false, 'tap', '', 0, rejectAlignedMenu, '', '', '', {
      capabilities: { modules: ['coding', 'reader'], readerNews: 2 },
      reader: docs.reader,
      storage: { module: 'reader', 'reader-tab': 'saved' },
    });
    const colour = (name, expected) => assert.equal(container(h, name).textColor, expected, name);
    const shift = async (name, expected) => {
      const before = h.upgrades.length;
      await h.scroll('down');
      assert.equal(h.upgrades.slice(before).findLast(write => write.containerName === name)?.textColor, expected, name);
    };
    const steps = [[15, 4], [8, 3], [1, 1]];
    const list = async () => {
      for (const [ink, expected] of steps) {
        await h.phone().setReaderInk(ink);
        for (const name of rejectAlignedMenu ? ['body'] : ['head', 'body', 'menu-count', 'menu-cursor', 'menu-right']) colour(name, expected);
      }
      await shift(rejectAlignedMenu ? 'body' : 'menu-cursor', 1);
    };
    await list();
    await readerTabTo(h); // Switch the module list to Feed.
    await h.pickRow(2); // Open Wire's standalone headline list.
    await list();
    await readerTabTo(h);
    for (const [ink, expected] of steps) {
      const before = h.upgrades.length;
      await h.phone().setReaderInk(ink);
      colour('hint', expected);
      assert.equal(h.upgrades.slice(before).findLast(write => write.containerName === 'body')?.textColor, expected, 'initial long-article upload');
    }
    await shift('body', 1);
  }
});

test('News article, headline and Reader module tiles carry Off, 7 and 14 in every pixel font', async () => {
  const docs = readerFixture();
  withNews(docs, { feeds: [{ id: NEWS_FEED, name: 'Wire' }, { id: NEWS_FEED_2, name: 'Harbour Post' }] });
  const h = await readerHarness(docs, { storage: { 'reader-tab': 'saved' }, options: { capabilities: { modules: ['coding', 'reader'], readerNews: 2 } } });
  const checkInk = async (view, font) => {
    for (const [ink, expected] of [[15, 255], [8, 136], [1, 51]]) {
      const before = h.images.length;
      await h.phone().setReaderInk(ink);
      const tiles = h.images.slice(before).filter(image => /^fine-\d$/.test(image.containerName));
      const max = tiles.reduce((peak, { imageData }) => imageData.reduce((a, b) => Math.max(a, b), peak), 0);
      assert.equal(max, expected, `${view}, ${font}, Extra dimming ${15 - ink}`);
    }
  };
  for (const font of fineExports.FINE_FONTS) {
    await h.phone().setMenuFont(font);
    await h.phone().setReaderFont(font);
    await checkInk('module list', font);
    await readerTabTo(h);
    await h.pickRow(2);
    await checkInk('headlines', font);
    await h.pickRow(1);
    await checkInk('article', font);
    await h.back();
    await h.back();
    await readerTabTo(h); // Feed -> Clipped for the next font.
  }
});

test('Library folder list: long-press has Font and Extra dimming; the choice returns to the same folder and row', async () => {
  const docs = readerFixture();
  const calls = withLibrary(docs);
  const h = await libraryHarness(docs, { 'reader-tab': 'pc' });
  await h.pickRow(3); // Books
  assert.match(container(h, 'head').content, /^\[Books\]/);
  assert.deepEqual(menuRows(h), [...LIST_MENU_ROWS, KEYS_MENU_ROW]);
  await h.scroll('down');
  await h.scroll('down');
  const row = cursorRow(h);
  assert.equal(row, 4);
  await h.menu(1004);
  await h.back();
  assert.equal(cursorRow(h), row);
  await h.menu(1006);
  await h.scroll('down');
  await h.tap();
  assert.match(container(h, 'head').content, /^\[Books\]/);
  assert.equal(cursorRow(h), row);
  await h.menu(1004);
  await h.scroll('down');
  await h.tap();
  assert.equal(h.pages.at(-1).containerTotalNum, 5, 'drawn in the pixel font');
  await h.tap(); // Atlas, row 4
  assert.deepEqual(calls.open.at(-1), [LIBRARY_ROOT, 'Atlas.pdf']);
});

test('Library roots and Recently opened lists: the same two long-press rows', async () => {
  const docs = readerFixture();
  withLibrary(docs);
  const h = await libraryHarness(docs, { 'reader-tab': 'pc' });
  await h.pickRow(3); // Books
  await h.back(); // the library page (roots)
  assert.match(container(h, 'head').content, /^\[Library\]/);
  assert.deepEqual(menuRows(h), [...LIST_MENU_ROWS, KEYS_MENU_ROW]);
  await h.menu(1004);
  await h.back();
  assert.match(container(h, 'head').content, /^\[Library\]/);
  await h.pickRow(1); // Recently opened
  assert.match(container(h, 'head').content, /^\[Recently opened\]/);
  assert.deepEqual(menuRows(h), [...LIST_MENU_ROWS, KEYS_MENU_ROW]);
  await h.menu(1006);
  await h.back();
  assert.match(container(h, 'head').content, /^\[Recently opened\]/);
});

test('Offline News headline list: Sort / Filter and display settings, back to the same row', async () => {
  const seed = await seededPhoneCopy(async store => {
    await store.saveDoc({ item: savedItem('a1', 'First saved', { addedAt: Date.now() - 1000, opened: true }), doc: { text: 'One.', position: 0 }, sourceLabel: 'Wire', newsFeed: 'f1', inFeed: true });
    await store.saveDoc({ item: savedItem('a2', 'Second saved', { addedAt: Date.now() - 2000 }), doc: { text: 'Two.', position: 0 }, sourceLabel: 'Wire', newsFeed: 'f1', inFeed: true });
    await store.saveDoc({ item: savedItem('b1', 'Other paper', { addedAt: Date.now() - 3000 }), doc: { text: 'Three.', position: 0 }, sourceLabel: 'Post', newsFeed: 'f2', inFeed: true });
    await store.setFeeds([{ id: 'f1', name: 'Wire', refreshedAt: 1, headlines: [
      { key: 'k1', title: 'First saved', id: 'a1', publishedAt: Date.now() - 3600_000 }, { key: 'k2', title: 'Second saved', id: 'a2', publishedAt: Date.now() - 7200_000 }] },
    { id: 'f2', name: 'Post', refreshedAt: 1, headlines: [{ key: 'k3', title: 'Other paper', id: 'b1', publishedAt: Date.now() - 3600_000 }] }], new Set(['a1', 'a2', 'b1']));
  });
  const h = await moduleHarness({ paired: true, healthError: new TypeError('Failed to fetch'), storage: { code: 'eho1.fixture.code', module: 'reader', 'reader-tab': 'saved', ...seed },
    capabilities: { modules: ['coding', 'reader'] }, reader: awayReader([]) });
  await readerTabTo(h); // Saved -> News (two feeds)
  await h.pickRow(2); // Wire: its headline list
  assert.match(container(h, 'head').content, /^\[Wire\]/);
  assert.deepEqual(menuRows(h), [[1149, 'Sort / Filter'], ...LIST_MENU_ROWS, KEYS_MENU_ROW]);
  await h.scroll('down');
  const row = cursorRow(h);
  assert.equal(row, 2);
  await h.menu(1004);
  await h.back();
  assert.match(container(h, 'head').content, /^\[Wire\]/);
  assert.equal(cursorRow(h), row);
  await h.menu(1004);
  await h.scroll('down');
  await h.tap();
  assert.equal(h.pages.at(-1).containerTotalNum, 5, 'drawn in the pixel font');
  assert.equal(h.storage.get('list-text'), fineExports.FONTS_BY_SIZE[0]);
  await h.phoneState.mirror.newsControls.apply({ headlineFilter: 'unread' });
  assert.deepEqual(Array.from(h.phoneState.mirror.rows, headline => headline.title), ['Second saved']);
});

test('Offline Saved tab lists shared links only; News articles show under the News tab (Eugene, 2026-12-07)', async () => {
  const seed = await seededPhoneCopy(async store => {
    await store.saveDoc({ item: savedItem('s1', 'Shared link', { addedAt: Date.now() - 1000 }), doc: { text: 'Shared text.', position: 0 }, sourceLabel: 'Link' });
    await store.saveDoc({ item: savedItem('n1', 'News article', { addedAt: Date.now() - 2000 }), doc: { text: 'News text.', position: 0 }, sourceLabel: 'Wire', newsFeed: 'f1', inFeed: true });
    await store.setFeeds([{ id: 'f1', name: 'Wire', refreshedAt: 1, headlines: [{ key: 'k1', title: 'News article', id: 'n1', publishedAt: Date.now() - 3600_000 }] }], new Set(['n1']));
  });
  const h = await moduleHarness({ paired: true, healthError: new TypeError('Failed to fetch'), storage: { code: 'eho1.fixture.code', module: 'reader', 'reader-tab': 'saved', ...seed },
    capabilities: { modules: ['coding', 'reader'] }, reader: awayReader([]) });
  assert.match(readerRows(h)[0], /^Feed \{1\}  \[Clipped \{1\}\]/, 'the Clipped count has the link only');
  assert.deepEqual(readerRows(h).slice(1), ['Shared link']);
  await readerTabTo(h); // Saved -> News
  assert.deepEqual(readerRows(h).slice(1), ['News article']);
});

// ---- The phone's Documents card follows the glasses' Reader list (2026-12-07, worker phone-mirror-reader) ----
test('Phone mirror: each Reader list the glasses draw is published to the phone card; a phone tab choice and a row tap act on the glasses', async () => {
  const docs = readerFixture();
  withNews(docs);
  const h = await moduleHarness({ paired: true, capabilities: { modules: ['coding', 'reader'], readerEngines: docs.engines, readerNews: 1 },
    storage: { code: 'eho1.fixture.code', module: 'reader', 'reader-tab': 'saved' }, reader: docs.reader });
  const mirror = () => h.phoneState.mirror;
  // Clipped: the documents the glasses list, in order, without the tab row; the tabs with their counts.
  assert.equal(mirror().tab, 'saved');
  assert.equal(mirror().place, '');
  assert.deepEqual([...mirror().tabs.map(entry => entry.tab)], ['news', 'saved']);
  assert.ok(mirror().rows.length >= 2);
  assert.ok(!/^\[?Clipped/.test(mirror().rows[0].title), 'the tab row is not a card row');
  assert.ok(mirror().rows.every(row => row.pick && row.item), 'every Clipped row has its document and a click');
  // The phone's tab control: the glasses go to Feed and publish that list.
  await h.phone().readerSelectTab('news');
  await h.flush?.();
  assert.equal(mirror().tab, 'news');
  assert.match(readerRows(h)[0], /^\[Feed.*Clipped/);
  assert.ok(mirror().rows.length >= 1);
  assert.ok(mirror().rows.every(row => row.title));
  // And back; a tab the glasses do not offer is ignored.
  await h.phone().readerSelectTab('pc');
  assert.equal(mirror().tab, 'news');
  await h.phone().readerSelectTab('saved');
  assert.equal(mirror().tab, 'saved');
  // A click from the phone is the glasses' click: the first document opens on the glasses.
  const first = mirror().rows[0];
  first.pick();
  await h.flush?.();
  for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve));
  assert.ok(h.pages.at(-1) && !readerRows(h)[0]?.startsWith('[Clipped'), 'a document page replaced the list');
});

// ---- Reader rows in progress show the Coding dots (worker reader-busy, 2026-12-08) ----
// Eugene: "I want the same symbol that we see in coding when the session is thinking. the two moving dots".
const gutterOf = h => container(h, 'menu-cursor').content.split('\n').map(row => row.slice(1));
const isDot = text => listExports.MENU_DOTS.includes(text) || ['·  ', ' · ', '  ·'].includes(text);
const stepDots = async h => { for (const fn of [...h.timers.values()]) fn(); await h.flush(); };

test('Reader busy: a converting Clipped document animates (frames advance) and stops when ready; pixel font too', async () => {
  for (const storage of [{}, { 'list-text': 'terminus' }]) {
    const docs = readerFixture();
    docs.items[0].status = 'converting';
    const h = await readerHarness(docs, { storage });
    assert.equal(h.timers.size, 1, `one dot animation (${JSON.stringify(storage)})`);
    if (!storage['list-text']) {
      const first = gutterOf(h)[1];
      assert.ok(isDot(first), `dot: '${first}'`);
      await stepDots(h);
      assert.notEqual(gutterOf(h)[1], first, 'the frame advanced');
      assert.ok(isDot(gutterOf(h)[1]));
    } else {
      const before = sentFineTiles(h).join('|');
      await stepDots(h);
      assert.notEqual(sentFineTiles(h).join('|'), before, 'a pixel list writes the next dot frame');
    }
    docs.items[0].status = 'ready';
    await h.debounce();
    assert.equal(h.timers.size, 0, 'the animation stops with the last converting row');
    if (!storage['list-text']) assert.equal(gutterOf(h)[1], '/', 'the row shows its normal marker');
  }
});

test('Reader busy: a PC Library file converting or downloading shows the dots, re-reads, and stops when done (folder page and Recent)', async () => {
  const docs = readerFixture();
  withLibrary(docs);
  let working = true;
  const browse = docs.reader.browse;
  docs.reader.browse = async (...args) => {
    const page = await browse(...args);
    if (args[1] !== '') return page;
    return { ...page, items: page.items.map(entry => entry.name === 'Atlas.pdf'
      ? { ...entry, doc: { id: 'doc-atlas', status: working ? 'converting' : 'ready', engine: working ? null : 'text', opened: false, position: 0, length: working ? 0 : 50, ...(working && { downloading: 'OneDrive' }) } } : entry) };
  };
  const h = await libraryHarness(docs, { 'reader-tab': 'pc' });
  await h.pickRow(3); // Books
  assert.deepEqual(readerRows(h), ['Sort: Name', 'Fiction', 'Handbook', 'Atlas', 'Notes']);
  assert.equal(h.timers.size, 1);
  assert.ok(isDot(gutterOf(h)[4]), `the Atlas row: '${gutterOf(h)[4]}'`);
  const first = gutterOf(h)[4];
  await stepDots(h);
  assert.notEqual(gutterOf(h)[4], first, 'the frame advanced');
  assert.ok([...h.timeouts.values()].some(({ delay }) => delay === 3000), 'the folder page is read again while a file is in progress');
  working = false;
  await h.debounce();
  assert.equal(gutterOf(h)[4], '/', 'normal marker when done');
  assert.equal(h.timers.size, 0);
  assert.ok(![...h.timeouts.values()].some(({ delay }) => delay === 3000), 'no re-read once nothing runs');
});

test('Reader busy: Recently opened re-reads while a document converts', async () => {
  const docs = readerFixture();
  withLibrary(docs);
  let status = 'converting';
  docs.reader.recent = async () => ({ ok: true, items: [{ ...docs.items.find(item => item.id === 'doc-handbook'), source: 'library', status }], hasMore: false, total: 1 });
  const h = await libraryHarness(docs, { 'reader-tab': 'pc' });
  await h.pickRow(2); // Recently opened (row 1 is the tab row)
  assert.equal(h.timers.size, 1);
  assert.ok(isDot(gutterOf(h)[1]));
  assert.ok([...h.timeouts.values()].some(({ delay }) => delay === 3000));
  status = 'ready';
  await h.debounce();
  assert.equal(h.timers.size, 0);
  assert.equal(gutterOf(h)[1], '-');
});

test('Reader busy: a fetching headline animates on native and pixel fonts, then shows its normal marker', async () => {
  for (const storage of [{}, { 'list-text': 'terminus' }]) {
    const docs = readerFixture();
    withNews(docs);
    const h = await moduleHarness({ capabilities: { modules: ['coding', 'reader'], readerEngines: docs.engines, readerNews: 1 }, storage: { module: 'reader', 'reader-tab': 'saved', ...storage }, reader: docs.reader });
    await readerTabTo(h); // Clipped -> Feed
    assert.equal(h.timers.size, 1, JSON.stringify(storage));
    if (!storage['list-text']) {
      const first = gutterOf(h)[3];
      assert.ok(isDot(first), `the fetching row: '${first}'`);
      await stepDots(h);
      assert.notEqual(gutterOf(h)[3], first);
      assert.equal(gutterOf(h)[2], '/', 'a ready, unopened headline keeps its marker');
    } else {
      const before = sentFineTiles(h).join('|');
      await stepDots(h);
      assert.notEqual(sentFineTiles(h).join('|'), before, 'a pixel list writes the next dot frame');
    }
  }
});

// Page limits (worker page-limits, 2026-12-08): the preflight validator (app/src/page-limits.ts), used by show() through
// rebuildPage and upgradeText, and the whole AI Chat new-chat flow for every engine in every language run through it.
const limitsBytes = text => new TextEncoder().encode(text).length;
const limitPage = (over = {}) => ({ containerTotalNum: 2, textObject: [
  { containerID: 1, containerName: 'head', xPosition: 0, yPosition: 0, width: 576, height: 36, content: 'x', isEventCapture: 0 },
  { containerID: 2, containerName: 'body', xPosition: 0, yPosition: 40, width: 576, height: 248, content: 'x', isEventCapture: 1 }], ...over });

test('page limits: a page inside every limit has no finding; each limit is named with sizes', () => {
  const { checkPage, fitPage, describePage, PAGE_LIMITS } = pageLimitsExports;
  assert.deepEqual([...checkPage(limitPage())], []);
  const long = 'é'.repeat(600); // 1200 bytes, 600 characters
  const page = limitPage({ textObject: [
    { containerID: 1, containerName: 'a-very-long-container-name', xPosition: 0, yPosition: 0, width: 576, height: 36, content: 'x', isEventCapture: 0 },
    { containerID: 2, containerName: 'body', xPosition: 0, yPosition: 40, width: 576, height: 248, content: long, isEventCapture: 1 }],
  menuObject: { menuItems: [{ itemID: 1, itemName: 'Engine: Antigravity Gemini 4 Hydrogen · Low' }] },
  listObject: [{ containerID: 3, containerName: 'list', xPosition: 0, yPosition: 0, width: 100, height: 100, isEventCapture: 0,
    itemContainer: { itemCount: 21, itemName: Array.from({ length: 21 }, () => 'r'.repeat(70)) } }], containerTotalNum: 3 });
  const found = checkPage(page).map(v => `${v.field} ${v.rule} ${v.size}>${v.limit}`);
  assert.ok(found.includes('text:a-very-long-container-name name 26>16'), found.join('|'));
  assert.ok(found.includes(`text:body content bytes 1200>${PAGE_LIMITS.textBytesCreate}`), found.join('|'));
  assert.ok(found.includes('menu name bytes 44>32'), found.join('|'));
  assert.ok(found.includes('list:list items 21>20') && found.includes('list:list item bytes 70>64'), found.join('|'));
  const fitted = fitPage(page);
  assert.deepEqual([...checkPage(fitted.page)].filter(v => v.cuttable), []);
  assert.ok(limitsBytes(fitted.page.textObject[1].content) <= 1000);
  assert.ok(fitted.page.menuObject.menuItems.every(item => limitsBytes(item.itemName) <= 32));
  assert.equal(page.textObject[1].content, long, 'the original page is not changed');
  const line = describePage('rebuild (voice)', page);
  assert.match(line, /^page rejected kind=rebuild \(voice\) /);
  assert.ok(!line.includes('é') && !line.includes('Antigravity'), 'sizes only, never text');
  assert.ok(checkPage(limitPage({ textObject: [limitPage().textObject[0]] })).some(v => v.rule === 'event-capture containers'));
});

const matrixEngines = (group) => [
  { id: 'antigravity', model: 'auto', models: ['auto', group.id, ...Object.values(group.variants)], groups: [group], available: true },
  { id: 'claude', model: 'sonnet', models: ['sonnet', 'opus'], available: true },
  { id: 'codex', model: 'gpt-5.5-codex-extra-long-model-name', models: ['gpt-5.5-codex-extra-long-model-name'], available: true },
  { id: 'cursor', model: 'composer-2-fast-with-a-very-long-model-name', models: ['composer-2-fast-with-a-very-long-model-name'], available: true },
  { id: 'openrouter', model: 'anthropic/claude-sonnet-4.5-extended-thinking-preview-2026-12', models: ['anthropic/claude-sonnet-4.5-extended-thinking-preview-2026-12'], available: true },
  { id: 'local', model: 'qwen4-35b-a3b-ctx128k-instruct-q4_K_M-long-tag:latest', models: ['qwen4-35b-a3b-ctx128k-instruct-q4_K_M-long-tag:latest'], available: true },
];

// Scroll down to the row whose text matches, then click it. The picker draws '> ' before the cursor row.
async function chooseRow(h, pattern) {
  for (let step = 0; step < 40; step++) {
    const rows = String(container(h, 'body')?.content ?? '').split('\n');
    const cursor = rows.find(row => row.startsWith('> '));
    if (cursor && pattern.test(cursor)) { await h.tap(); return true; }
    await h.scroll('down');
  }
  return false;
}

for (const [engine, modelPattern, effortPattern] of [
  ['antigravity', /Gemini 4 Hydrogen/, 0], ['antigravity', /Gemini 4 Hydrogen/, 1],
  ['claude', /./, null], ['codex', /./, null], ['cursor', /./, null], ['openrouter', /./, null], ['local', /./, null],
]) {
  test(`AI Chat new chat: ${engine}${effortPattern === null ? '' : effortPattern ? ' effort Low' : ' effort Default'} passes the page limits in every language`, async () => {
    for (const lang of ['en', 'zh-Hans', 'zh-Hant', 'fr', 'de', 'it', 'ja', 'ko', 'es']) {
      i18nSandbox.navigator = { language: lang, languages: [lang] };
      try {
        const group = { id: 'gemini-4-hydrogen-high', label: 'Gemini 4 Hydrogen',
          variants: { high: 'gemini-4-hydrogen-high', low: 'gemini-4-hydrogen-low' } };
        const fake = fakeAi([]);
        fake.engines.length = 0;
        fake.engines.push(...matrixEngines(group));
        fake.api.create = async (id, item, title, model, effort) => {
          const row = fake.engines.find(candidate => candidate.id === id);
          const chat = chatRecord({ id: 'new', engine: id, item, title: title ?? '',
            model: effort && group.variants[effort] ? group.variants[effort] : (model ?? row.model),
            ...(effort ? { modelLabel: group.label, effort } : id === 'antigravity' && model === group.id ? { modelLabel: group.label } : {}),
            calendar: true, history: [], working: false, unread: false });
          fake.chats.unshift(chat);
          return structuredClone(chat);
        };
        fake.api.setSettings = async patch => {
          for (const [id, model] of Object.entries(patch.models ?? {})) fake.engines.find(e => e.id === id).model = model;
          for (const [id, effort] of Object.entries(patch.efforts ?? {})) fake.engines.find(e => e.id === id).effort = effort;
          return { engines: fake.engines, keySources: {} };
        };
        const h = await moduleHarness({ capabilities: { ...aiCaps, aiChatEngine: true, aiCalendar: true, ai: fake.engines.map(row => row.id), voice: true },
          storage: { module: 'ai', lang }, ai: fake.api });
        await h.pickRow(1); // Select models
        assert.ok(await chooseRow(h, new RegExp(engine === 'local' ? 'Ollama|Local' : engine === 'openrouter' ? 'OpenRouter' : engine, 'i')), `${lang}: engine row`);
        await h.flush();
        if (!h.pages.at(-1).textObject.some(c => c.containerName === 'menu-cursor')) assert.ok(await chooseRow(h, modelPattern), `${lang}: model row`);
        await h.flush();
        // The effort list (Antigravity group): Default is the first row, Low the second; the labels are translated.
        if (effortPattern !== null && !h.pages.at(-1).textObject.some(c => c.containerName === 'menu-cursor')) {
          for (let i = 0; i < effortPattern; i++) await h.scroll('down');
          await h.tap();
        }
        await h.flush(); await h.flush();
        await h.tap(); // 1 click on Row 2 (New chat) opens the chat page!
        await h.flush(); await h.flush(); await h.flush();
        const diag = h.elements.get('diag')?.textContent ?? '';
        assert.doesNotMatch(diag, /Page limits|rejected/i, `${lang}: ${diag}`);
        assert.doesNotMatch(container(h, 'body')?.content ?? '', /AI chat failed/, lang);
        assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'voice'), `${lang}: the chat page opened: ${container(h, 'body')?.content} / ${diag}`);
        for (const page of h.pages) {
          const json = page.toJson ? page.toJson() : page;
          const found = pageLimitsExports.checkPage(json);
          assert.equal(found.length, 0, `${lang}: ${JSON.stringify(found)}`);
          const sdkResult = validateEvenHubPageContainer(json);
          assert.ok(sdkResult.valid, `${lang}: ${sdkResult.valid ? '' : formatEvenHubPageContainerValidationError(sdkResult)}`);
        }
        for (const upgrade of h.upgrades) assert.ok(limitsBytes(upgrade.content ?? '') <= 2000, lang);
        assert.deepEqual(h.diagPages, [], 'nothing was rejected, so nothing was reported');
      } finally { i18nSandbox.navigator = undefined; }
    }
  });
}

test('page limits: a page the glasses reject is recorded as sizes only in Diagnostics and sent to the bridge', async () => {
  const h = await harness(0, true, 'hold', '', 0, false, '', '', '', {});
  const rebuild = h.bridge.rebuildPageContainer;
  let reject = true;
  h.bridge.rebuildPageContainer = async p => reject ? (reject = false, false) : rebuild(p);
  await h.api.capabilities?.();
  await h.press?.();
  await h.flush();
  const lines = h.diagPages.filter(line => line.startsWith('page rejected kind='));
  if (lines.length) {
    assert.match(lines[0], /text:\S+=\d+B/);
    assert.match(h.elements.get('diag').textContent, /page rejected kind=/);
  }
});

test('page limits: a chat page the glasses reject with its menu opens with short names, then with no menu; each try is reported', async () => {
  for (const refuse of ['long', 'any']) {
    const group = { id: 'gemini-4-hydrogen-high', label: 'Gemini 4 Hydrogen', variants: { high: 'gemini-4-hydrogen-high', low: 'gemini-4-hydrogen-low' } };
    const fake = fakeAi([]);
    fake.engines.length = 0;
    fake.engines.push(...matrixEngines(group));
    fake.api.create = async (engine, item, title, model) => {
      const chat = chatRecord({ id: 'new', engine, item, title: title ?? '', model: model ?? 'auto', modelLabel: group.label, calendar: true, history: [], working: false, unread: false });
      fake.chats.unshift(chat);
      return structuredClone(chat);
    };
    fake.api.setSettings = async patch => {
      for (const [id, model] of Object.entries(patch.models ?? {})) fake.engines.find(e => e.id === id).model = model;
      for (const [id, effort] of Object.entries(patch.efforts ?? {})) fake.engines.find(e => e.id === id).effort = effort;
      return { engines: fake.engines, keySources: {} };
    };
    const h = await moduleHarness({ capabilities: { ...aiCaps, aiChatEngine: true, ai: ['antigravity', 'claude'], voice: true }, storage: { module: 'ai' }, ai: fake.api });
    const rebuild = h.bridge.rebuildPageContainer;
    // Stand-in for the glasses: refuse a voice page whose menu has any name over 20 bytes ('long'), or any menu at all ('any').
    h.bridge.rebuildPageContainer = async p => {
      const items = p.menuObject?.menuItems ?? [];
      const isChat = p.textObject?.some(c => c.containerName === 'voice');
      if (isChat && (refuse === 'any' ? items.length : items.some(item => limitsBytes(item.itemName) > 20))) return false;
      return rebuild(p);
    };
    await h.pickRow(1); // Select models
    assert.ok(await chooseRow(h, /Antigravity/));
    await h.flush();
    assert.ok(await chooseRow(h, /Gemini 4 Hydrogen/));
    await h.flush();
    await h.tap(); // effort Default -> returns to AI Chat list
    await h.flush(); await h.flush();
    await h.tap(); // 1 click on Row 2 (New chat)
    await h.flush(); await h.flush(); await h.flush();
    assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'voice'), `${refuse}: the chat page opened`);
    assert.equal(h.pages.at(-1).menuObject?.menuItems?.length ?? 0, refuse === 'any' ? 0 : h.pages.at(-1).menuObject.menuItems.length);
    assert.ok((h.pages.at(-1).menuObject?.menuItems ?? []).every(item => /^[ -~]*$/.test(item.itemName) && limitsBytes(item.itemName) <= 20));
    assert.match(h.elements.get('diag').textContent, refuse === 'any' ? /this screen has none/ : /short names for this screen/);
    assert.ok(h.diagPages.length >= 1 && h.diagPages.every(line => /^page rejected kind=/.test(line) && !/Antigravity|Hydrogen/.test(line)), h.diagPages.join(' | '));
    assert.equal(fake.chats.length, 1, 'the chat was kept');
  }
});

test('Jarvis opening animation keeps the native bootstrap, respects Dim-14, and can be turned off', async () => {
  const hOn = await moduleHarness({
    paired: true,
    bootTest: { imageMs: 120 },
    capabilitiesDelay: 45,
    capabilities: { modules: ['coding', 'email'] },
    storage: { code: 'eho1.fixture.code', lang: 'en', module: 'coding', 'reader-ink': '1' },
  });
  await hOn.visibility('hidden');
  hOn.pagehide();
  const diagOn = await waitDiag(hOn, /\nThreads: 15\nh\d+ t\d+ c\d+ d\d+/, { timeout: 2500 });
  assert.match(diagOn, /^OK \d+ms/m);
  assert.match(diagOn, /\[diag\] Opening animation target=list .*ack=[1-9]\d* .*stop=first-screen .*phone=visible,visibility-hidden,pagehide/);
  assert.equal(hOn.bootDiagnostics.length, 1);
  assert.equal(hOn.elements.get('boot-anim').checked, true, 'Opening animation defaults on');

  // Bootstrap page (pages[0]) is 100% unchanged: 2 native text containers (HEAD + BODY), no images.
  assert.equal(hOn.pages[0].containerTotalNum, 2);
  assert.equal(hOn.pages[0].imageObject, undefined);
  assert.equal(hOn.pages[0].textObject.length, 2);
  assert.equal(hOn.pages[0].textObject[1].content, 'Loading sessions…');
  assert.ok(hOn.pages[0].textObject.every(c => c.textColor === 1), 'bootstrap respects Extra dimming');

  // Single boot animation rebuild (pages[1]): 144x96 boot-jarvis image + Starting HUD Desk + Connecting...
  const bootPage = hOn.pages.find(p => p.imageObject?.some(img => img.containerName === 'boot-jarvis'));
  assert.ok(bootPage, 'boot animation page rebuilt once while connecting');
  assert.equal(bootPage.containerTotalNum, 3);
  assert.equal(bootPage.imageObject[0].width, 144);
  assert.equal(bootPage.imageObject[0].height, 96);
  assert.equal(bootPage.textObject[0].content, 'Starting HUD Desk');
  assert.equal(bootPage.textObject[1].content, 'Connecting…');
  assert.deepEqual([...pageLimitsExports.checkPage(bootPage)], []);

  // Boot frames were sent during connect and respected Extra dimming 14 (solid L2 = 34, 0 L1 = 17).
  const bootWritesBefore = hOn.images.filter(i => i.containerName === 'boot-jarvis');
  assert.ok(bootWritesBefore.length >= 1, 'at least one boot frame sent while connecting');
  for (const w of bootWritesBefore) {
    assert.equal(w.imageData.length, 144 * 96);
    assert.deepEqual([...new Set(w.imageData.filter(v => v > 0))], [34], 'Dim-14 boot frame uses solid L2 (34)');
  }

  // First real screen is now mounted, zero pending 125ms boot timers, and zero boot writes happen after!
  assert.equal(hOn.pages.at(-1).containerTotalNum, 6, 'Coding list replaced boot animation');
  const pendingBootTimers = [...hOn.timeouts.values()].filter(t => t.delay === 125);
  assert.equal(pendingBootTimers.length, 0, 'no leaked boot animation timers after first screen');
  await hOn.flush();
  assert.equal(hOn.images.filter(i => i.containerName === 'boot-jarvis').length, bootWritesBefore.length,
    'zero boot-jarvis image writes after first screen mounts');

  // Settings switch toggles off and back on, persisting to storage.
  const toggle = hOn.elements.get('boot-anim');
  toggle.checked = false;
  toggle.listeners.change();
  await hOn.flush();
  assert.equal(hOn.storage.get('boot-anim'), 'off');
  toggle.checked = true;
  toggle.listeners.change();
  await hOn.flush();
  assert.equal(hOn.storage.get('boot-anim'), 'on');

  // With the switch off, the bootstrap goes straight to the real page.
  const hOff = await moduleHarness({
    paired: true,
    capabilitiesDelay: 45,
    capabilities: { modules: ['coding', 'email'] },
    storage: { code: 'eho1.fixture.code', lang: 'en', module: 'coding', 'boot-anim': 'off' },
  });
  await waitDiag(hOff, /\nThreads: 15\nh\d+ t\d+ c\d+ d\d+/);
  assert.equal(hOff.elements.get('boot-anim').checked, false);
  assert.equal(hOff.pages[0].containerTotalNum, 2, 'bootstrap page unchanged');
  assert.equal(hOff.pages.some(p => p.imageObject?.some(img => img.containerName === 'boot-jarvis')), false,
    'switch off skips boot animation rebuild');
  assert.equal(hOff.images.filter(i => i.containerName === 'boot-jarvis').length, 0,
    'switch off sends zero boot-jarvis frames');
  assert.equal(hOff.pages[1].containerTotalNum, 6, 'first real screen follows bootstrap directly');
  assert.match(hOff.bootDiagnostics[0], /stop=setting-off/);
});

test('Start on the HUD waits for visible boot frames with a fast bridge', async () => {
  const trace = [];
  const h = await moduleHarness({
    paired: true,
    apiTrace: trace,
    bootTest: { imageMs: 120 },
    capabilities: { modules: ['coding'] },
    storage: { code: 'eho1.fixture.code', lang: 'en', module: 'coding', 'hud-start': 'on' },
  });
  await waitDiag(h, /^OK \d+ms/m, { timeout: 2500 });
  assert.equal(trace.includes('threads'), false);
  assert.ok(isHudPage(h.pages.at(-1)));
  const line = h.bootDiagnostics[0];
  assert.match(line, /target=hud .*rebuild=\d+ms sent=\d+ ack=[1-9]\d* firstAck=\d+ms .*stop=first-screen/);
  const [, ack, ready] = /firstAck=(\d+)ms .*ready=(\d+)ms/.exec(line);
  assert.ok(Number(ready) < Number(ack), line);
});

// Optional integration cases can reuse this controller harness from the local style checkout.
if (process.env.HUD_PRIVATE_STYLES === '1') {
  const { register } = await import('./private-hud/ui-cases.mjs');
  register({ test, assert, harness, moduleHarness, isHudPage, menuItems, container, previewGestures });
}

async function fireHudPowerTimer(h, delay) {
  const timer = [...h.timeouts].find(([, entry]) => entry.delay === delay);
  if (!timer) return false;
  h.timeouts.delete(timer[0]);
  timer[1].fn();
  await h.flush();
  return true;
}

test('the Help version shows the tap hints and saves the prime in phone storage', async () => {
  const h = await moduleHarness({});
  const button = h.elements.get('help-version');
  const status = h.elements.get('help-version-status');
  const { POWER_LEVEL_PRIMED_KEY } = powerLevelSecretExports;
  assert.equal(button.textContent, 'HUD Desk 1.0.12');
  assert.equal(status.textContent, '');
  for (const text of ['', '', '', '3 taps away', '2 taps away', '1 tap away', 'Overload primed']) {
    await button.listeners.click();
    assert.equal(status.textContent, text);
  }
  assert.equal(await h.bridge.getLocalStorage(POWER_LEVEL_PRIMED_KEY), 'on');
  for (let i = 0; i < 7; i++) await button.listeners.click();
  assert.equal(status.textContent, 'Already primed');
  assert.ok(await fireHudPowerTimer(h, 2500));
  assert.equal(status.textContent, '');
});

for (const entry of ['ordinary voice on a list', 'ordinary voice on the HUD', 'secret voice', 'HUD menu fallback',
  'HUD menu foreground return', 'HUD menu foreground during storage read', 'HUD action list', 'Ctrl+9 with a prime', 'Ctrl+Shift+9']) {
  test(`power level reaches 200,000,000 via ${entry}`, async () => {
    const fromVoice = entry.includes('voice');
    const explicit = entry === 'secret voice' || entry === 'Ctrl+Shift+9';
    const fromHud = entry.includes('HUD') || entry === 'Ctrl+9 with a prime';
    const readings = [];
    const h = await harness(4, true, 'tap', '', 0, false, '', '', '', {
      capabilities: { wakeWord: true },
      storage: { 'wake-word-enabled': fromVoice ? 'on' : 'off', 'hud-start': fromHud ? 'on' : 'off', 'hud-style': 'vector-ledger' },
      wakeWord: async (_id, action) => ({ detected: action === 'score', capture: true }),
      wakeText: explicit ? 'Maximum power level.' : 'Detect power level.',
      powerRandom: () => 0.25,
      powerLevelSound: { createPowerLevelSound: () => ({
        setEnabled() {}, stop() {}, unlock() {}, context() {}, stopCommand() {},
        start(value) { readings.push(value); },
      }) },
    });
    const { POWER_LEVEL_PRIMED_KEY } = powerLevelSecretExports;
    if (!explicit) await h.bridge.setLocalStorage(POWER_LEVEL_PRIMED_KEY, 'on');
    if (fromVoice) {
      h.audio(10240); await h.flush();
      h.audio(224000); await h.flush();
    } else if (entry.startsWith('Ctrl+')) {
      await h.key(explicit ? '(' : '9', { code: 'Digit9', ctrlKey: true, shiftKey: explicit });
    } else if (entry === 'HUD action list') {
      await h.key(',', { ctrlKey: true });
      await h.pickRow(0);
      assert.ok(await fireHudPowerTimer(h, 400));
    } else if (entry === 'HUD menu foreground during storage read') {
      const stored = Promise.withResolvers();
      const painted = Promise.withResolvers();
      const get = h.bridge.getLocalStorage;
      const rebuild = h.bridge.rebuildPageContainer;
      h.bridge.getLocalStorage = key => key === POWER_LEVEL_PRIMED_KEY ? stored.promise : get(key);
      h.bridge.rebuildPageContainer = async page => { await painted.promise; return rebuild(page); };
      await h.system(5);
      await h.menu(h.pages.at(-1).menuObject.menuItems[0].itemID);
      assert.ok(await fireHudPowerTimer(h, 400));
      await h.system(4);
      stored.resolve('on');
      await h.flush();
      assert.deepEqual(readings, [], 'wait for the new HUD page before starting');
      painted.resolve();
      h.bridge.getLocalStorage = get;
      await h.flush();
    } else {
      const item = h.pages.at(-1).menuObject.menuItems[0];
      if (entry === 'HUD menu foreground return') await h.system(5);
      await h.menu(item.itemID);
      if (entry === 'HUD menu foreground return') await h.system(4);
      else assert.ok(await fireHudPowerTimer(h, 400));
    }
    assert.deepEqual(readings, [200_000_000]);
    assert.notEqual(await h.bridge.getLocalStorage(POWER_LEVEL_PRIMED_KEY), 'on');
    await h.key('(', { code: 'Digit9', ctrlKey: true, shiftKey: true });
    assert.deepEqual(readings, [200_000_000], 'another shortcut during the explosion sequence is ignored');
  });
}

// Eugene, 2026-12-16 (beta 1.0.399, G2): "the audio always cuts out just before the 200m number refreshes onto the
// screen". Closing the HUD's Jarvis panel at the explosion (clearWakeCaption) stopped the build-up sound before the
// explosion was on the glasses. Now nothing stops it until the first explosion tile is acknowledged, and then only
// the scheduled handover to the boom does.
test('the HUD 200M build-up sound is not stopped before the explosion is shown, then hands over to the boom', async () => {
  const calls = [];
  const h = await harness(4, true, 'tap', '', 0, false, '', '', '', {
    capabilities: { wakeWord: true },
    storage: { 'wake-word-enabled': 'off', 'hud-start': 'on', 'hud-style': 'vector-ledger' },
    wakeWord: async () => ({ detected: false }),
    powerRandom: () => 0.25,
    powerLevelSound: { createPowerLevelSound: () => ({
      setEnabled() {}, unlock() {}, context() {},
      stop(reason) { calls.push(['stop', reason]); },
      stopCommand(fade, reason) { calls.push(['stopCommand', reason, fade]); },
      start(value) { calls.push(['start', value]); return index => calls.push(['frame', index]); },
    }) },
  });
  await h.key('(', { code: 'Digit9', ctrlKey: true, shiftKey: true });
  assert.deepEqual(calls.filter(c => c[0] === 'start'), [['start', 200_000_000]]);
  const handover = () => calls.findIndex(c => c[0] === 'stopCommand' && /handover/.test(c[1] ?? ''));
  // Run the HUD animator and the explosion controller on the harness's timers, shortest delay first.
  for (let i = 0; i < 4000 && handover() < 0; i++) {
    const next = [...h.timeouts].sort((a, b) => a[1].delay - b[1].delay)[0];
    if (!next) { await h.flush(); continue; }
    h.timeouts.delete(next[0]);
    next[1].fn();
    await h.flush();
  }
  const at = handover();
  assert.ok(at >= 0, `the boom handover happened (${JSON.stringify(calls.filter(c => c[0] !== 'frame'))})`);
  // (The app's start-up showHud cancels HUD animations before any sound runs; only stops after the start count.)
  const before = calls.slice(calls.findIndex(c => c[0] === 'start'), at);
  assert.deepEqual(before.filter(c => c[0] === 'stop' || c[0] === 'stopCommand'), [], 'no stop between the start and the handover');
  const frames = before.filter(c => c[0] === 'frame').map(c => c[1]);
  assert.ok(frames.includes(68) || Math.max(...frames) >= 50, `the sound reached the lock frames (${Math.max(...frames)})`);
  assert.ok(calls[at][2] > 0, 'the handover fades rather than cuts');
  assert.ok(h.pages.at(-1).imageObject?.some(i => i.containerName === 'boom-0'), 'the explosion cover is up');
});

test('Ctrl+9 uses normal odds and both shortcuts leave text fields and open drafts alone', async () => {
  const readings = [];
  const h = await moduleHarness({
    storage: { 'hud-start': 'on', 'hud-style': 'vector-ledger' },
    powerRandom: () => 0.25,
    powerLevelSound: { createPowerLevelSound: () => ({
      setEnabled() {}, stop() {}, unlock() {}, context() {}, stopCommand() {},
      start(value) { readings.push(value); },
    }) },
  });
  for (const [target, key, shiftKey] of [
    [{ tagName: 'INPUT', type: 'text', id: 'code' }, '9', false],
    [{ tagName: 'TEXTAREA', id: 'reply-text' }, '(', true],
    [{ tagName: 'DIV', isContentEditable: true }, '(', true],
  ]) {
    await h.key(key, { code: 'Digit9', ctrlKey: true, shiftKey, target });
  }
  assert.deepEqual(readings, []);
  await h.key('ç', { code: 'Digit9', ctrlKey: true });
  assert.deepEqual(readings, [1251], 'a non-US key identity still starts a normal reading');
  await h.key('(', { code: 'Digit9', ctrlKey: true, shiftKey: true });
  assert.deepEqual(readings, [1251], 'the running regular scan also ignores the shortcut');

  const draft = await harness(2, true, 'hold');
  await draft.pick(2);
  await draft.key('r');
  const page = draft.pages.at(-1);
  assert.match(voiceBody(draft), /^Reply to:/);
  await draft.key('(', { code: 'Digit9', ctrlKey: true, shiftKey: true });
  assert.equal(draft.pages.at(-1), page, 'an open draft keeps the shortcut even without a field target');
});

test('HUD long-press menu puts Detect power level first (G2 Row 2 after Display off) in 9 languages and runs on non-globe HUD styles with tap-to-dismiss', async () => {
  for (const lang of i18nExports.LANGS) {
    const dict = i18nExports.dictionaryFor(lang);
    assert.ok(dict.hudDetectPowerLevel?.trim(), `${lang}.hudDetectPowerLevel present`);
    assert.ok(dict.powerLevelSound?.trim() && dict.powerLevelTest?.trim(), `${lang}: sound controls translated`);
    assert.ok(new TextEncoder().encode(dict.hudDetectPowerLevel).length <= 30, `${lang}.hudDetectPowerLevel fits G2 menu bytes`);
    assert.ok(dict.wakeStandby?.includes('Hey Jarvis'), `${lang}.wakeStandby names the untranslated wake word`);
  }
  for (const styleId of ['vector-ledger', 'prism-chassis']) {
    const sound = [];
    let playing = false;
    const h = await moduleHarness({
      storage: { 'hud-start': 'on', 'hud-style': styleId },
      capabilities: { modules: ['coding', 'email'] },
      powerLevelSound: { createPowerLevelSound: () => ({
        setEnabled() {}, stop() {}, unlock() {},
        start(_value, frameMs) {
          playing = true;
          sound.push(['start', frameMs]);
          return index => sound.push(['frame', index]);
        },
        stopCommand() { if (playing) sound.push(['stop']); playing = false; },
      }) },
    });
    const items = h.pages.at(-1).menuObject.menuItems;
    assert.equal(items[0].itemName, 'Detect power level', `${styleId}: menuItems[0] is Row 2 right after OS Display off`);
    const beforeImgs = h.images.length;
    await h.menu(items[0].itemID);
    assert.ok(await fireHudPowerTimer(h, 400), 'a host without a foreground enter uses the fallback');
    assert.deepEqual(sound.slice(0, 2), [['start', 145], ['frame', 0]]);
    let ticks = 0;
    for (let i = 0; i < 80; i++) {
      const tick = [...h.timeouts.entries()].find(([, t]) => t.delay <= 160);
      if (!tick) break;
      ticks++;
      h.timeouts.delete(tick[0]);
      tick[1].fn();
      await h.flush();
      if (ticks === 12) break; // Dismiss while the scan is still playing.
    }
    assert.ok(ticks >= 10 && h.images.length > beforeImgs + 5, `${styleId}: ran multi-second power-level readout (ticks=${ticks})`);
    const pagesBefore = h.pages.length;
    await h.tap();
    await h.flush();
    assert.equal(h.pages.length, pagesBefore, `${styleId}: tap dismisses power-level without opening a module`);
    assert.deepEqual(sound.at(-1), ['stop']);
  }
});

test('the saved Power level sound switch gates audio context creation on phone taps', async () => {
  let contexts = 0;
  const h = await moduleHarness({
    storage: { 'power-level-sound': 'off' },
    AudioContext: class {
      constructor() { contexts++; }
      state = 'running';
    },
  });
  const toggle = h.elements.get('power-level-sound');
  const preview = h.elements.get('power-level-test');
  assert.equal(toggle.checked, false);
  assert.equal(preview.disabled, true);
  await h.tapPage();
  preview.listeners.click();
  await h.flush();
  assert.equal(contexts, 0);
  toggle.checked = true;
  toggle.listeners.change();
  assert.equal(contexts, 1, 'turning the switch on unlocks audio on that gesture');
  await h.tapPage();
  assert.equal(contexts, 1);
  assert.equal(preview.disabled, false);
  assert.equal(h.storage.get('power-level-sound'), 'on');
});

for (const order of ['menu first', 'foreground first', 'late foreground', 'action list', 'voice']) {
  test(`HUD power level reaches its final hold once (${order})`, async () => {
    const { createHudJarvisAnimator } = appLoader()('hud-home/hud-jarvis-anim');
    let starts = 0;
    let now = 0;
    const rendered = [];
    const h = await moduleHarness({
      storage: { 'hud-start': 'on', 'hud-style': 'vector-ledger', 'wake-word-enabled': order === 'voice' ? 'on' : 'off' },
      capabilities: { modules: ['coding', 'email'], voice: true, wakeWord: true },
      wakeWord: async (_id, action) => ({ detected: action === 'score', capture: true }),
      wakeText: 'Detect power level.',
      hudJarvisAnimator: {
        createHudJarvisAnimator: deps => {
          const animator = createHudJarvisAnimator({ ...deps, now: () => now });
          return {
            ...animator,
            animate(frames, options) {
              if (frames.length !== 69) return animator.animate(frames, options);
              starts++;
              return animator.animate({
                length: frames.length,
                at(index) { rendered.push(index); return frames.at(index); },
              }, options);
            },
          };
        },
      },
    });
    const pickPower = () => h.menu(h.pages.at(-1).menuObject.menuItems[0].itemID);
    if (order === 'voice') {
      h.audio(10240);
      await h.flush();
      h.audio(224000 /* COMMAND_MS 7 s of 16 kHz PCM16 fills the command buffer */);
      await h.flush();
      for (let i = 0; !starts && i < 12; i++) {
        const tick = [...h.timeouts.values()].find(t => t.delay <= 160);
        if (!tick) break;
        now += tick.delay;
        await fireHudPowerTimer(h, tick.delay);
      }
      assert.equal(await fireHudPowerTimer(h, 400), false, 'voice does not wait for a menu timeout');
      assert.equal(h.transcriptions.length, 1);
    } else if (order === 'action list') {
      await h.key(',', { ctrlKey: true });
      await h.pickRow(0);
      assert.ok(isHudPage(h.pages.at(-1)), 'the list action remounts the HUD before starting');
      assert.ok(await fireHudPowerTimer(h, 400));
    } else if (order === 'late foreground') {
      await pickPower();
      assert.ok(await fireHudPowerTimer(h, 400));
      const pages = h.pages.length;
      await h.system(4);
      assert.equal(h.pages.length, pages, 'late enter keeps the acknowledged page playing');
    } else {
      const rebuild = h.bridge.rebuildPageContainer;
      const painted = Promise.withResolvers();
      h.bridge.rebuildPageContainer = async page => {
        await painted.promise;
        return rebuild(page);
      };
      await h.system(5);
      if (order === 'menu first') {
        await pickPower();
        const pages = h.pages.length;
        await h.tap();
        assert.equal(h.pages.length, pages, 'a click during menu return cannot open a module');
      }
      await h.system(4);
      if (order === 'foreground first') await pickPower();
      assert.equal(starts, 0, 'the old page must not start an animation');
      if (order === 'foreground first') {
        assert.ok(await fireHudPowerTimer(h, 400), 'simulate a repaint taking longer than the fallback');
        assert.equal(starts, 0, 'the fallback must also wait for the repaint');
      }
      painted.resolve();
      await h.flush();
      assert.equal(await fireHudPowerTimer(h, 400), false, 'a completed return leaves no fallback timer');
    }
    assert.equal(starts, 1);
    for (const elapsed of [2000, 4000, 4000]) {
      now += elapsed;
      const tick = [...h.timeouts.values()].find(t => t.delay <= 160);
      assert.ok(tick, 'the mounted scan still has an animation timer');
      await fireHudPowerTimer(h, tick.delay);
    }
    assert.equal(rendered[0], 0, 'the first frame begins the scan');
    assert.ok(rendered.some(index => index > 0 && index < 68), 'the scan renders intermediate frames');
    assert.equal(rendered.at(-1), 68, 'the final frame locks the reading');
    assert.ok(await fireHudPowerTimer(h, 3000), 'the final reading is held for three seconds');
    assert.equal(starts, 1, 'the same selection never starts twice');
  });
}

// Keys and voice commands in every long-press menu (Eugene, 2026-12-15: "can you make the ? menu appear in the
// context menu too?"): the row ends the HUD's, a module list's and a reader's menu; it opens the '?' page, a swipe
// turns to page 2 (voice commands; Hey Even only with capabilities.evenAgent), and back returns to the screen.
test('long-press Keys and voice commands opens the ? page from the HUD, a list and a reader; page 2 lists voice commands', async () => {
  const voice = voiceCommandsExports; // the instance the app under test uses
  const keys = i18nExports.dictionaryFor('en').keysAll.split('\n');
  const KEYS = [1099, 'Keys and voice commands'];
  const h = await harness(2, false, 'tap', '', 0, false, '', '', '', { capabilities: { evenAgent: true } });
  assert.deepEqual(menuRows(h).at(-1), KEYS, 'session list');
  await h.menu(1099);
  assert.equal(JSON.stringify(shownTiles(h)), JSON.stringify(fineExports.renderKeysPage(keys, 'terminus', 15)), 'page 1: keys');
  await h.scroll('down');
  assert.equal(JSON.stringify(shownTiles(h)), JSON.stringify(fineExports.renderKeysPage([...voice.voiceCommandRows(true)], 'terminus', 15)),
    'page 2: Hey Jarvis and Hey Even');
  await h.scroll('up');
  assert.equal(JSON.stringify(shownTiles(h)), JSON.stringify(fineExports.renderKeysPage(keys, 'terminus', 15)), 'back to page 1');
  await h.back();
  assert.ok(h.pages.at(-1).textObject.some(c => c.containerName === 'menu-cursor'), 'back returns to the list');
  await h.pick(2);
  assert.deepEqual(menuRows(h).at(-1), KEYS, 'reader');
  // Without the pilot on the bridge, page 2 has no Hey Even section.
  const plain = await harness(2);
  await plain.key('?');
  await plain.key('ArrowRight');
  assert.equal(JSON.stringify(shownTiles(plain)), JSON.stringify(fineExports.renderKeysPage([...voice.voiceCommandRows(false)], 'terminus', 15)));
  assert.ok(!voice.voiceCommandRows(false).includes('# Hey Even'));
  // The HUD's menu.
  const hud = await moduleHarness({ storage: { 'hud-start': 'on' }, capabilities: { modules: ['coding', 'email', 'chat'] },
    mail: mailFixture().fixture, chat: chatFixture().chat });
  assert.ok(isHudPage(hud.pages.at(-1)));
  assert.deepEqual(menuRows(hud).at(-1), KEYS, 'HUD');
  // Every menu name fits the firmware's 32 bytes in every language.
  for (const lang of i18nExports.LANGS) {
    assert.ok(new TextEncoder().encode(i18nExports.dictionaryFor(lang).keysMenu).length <= 32, lang);
  }
});
