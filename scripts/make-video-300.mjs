// HUD Desk 1.0.300 promotional videos: record every scene from tag v1.0.300 (4e6d481) in the official G2 simulator
// with the store/Demo fixture, then compose the 16:9 Tour (~105-115 s) and 9:16 Short (< 58 s) in music-only and
// narrated cuts. Storyboard: docs/video/storyboard-1.0.300.md. Narration: docs/video/narration-1.0.300.md.
//
// Needs (named Orca terminal tabs, CLAUDE.md 'Terminal policy'):
//   'Store Fixture 300':  $env:STORE_PREVIEW_PORT='8794'; node scripts/video-300-fixture.mjs
//   'G2 Simulator 300':   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=9340'
//                         & .local/v1.0.300-src/app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe 'http://127.0.0.1:8794/?code=demo&lang=en' --automation-port 9905
//
// Usage:
//   node scripts/make-video-300.mjs                    record every scene, compose clips, join & mix masters
//   node scripts/make-video-300.mjs --capture          record only (all scenes, or --scene 01,04)
//   node scripts/make-video-300.mjs --compose          compose clips & masters from recordings (no simulator)
//   node scripts/make-video-300.mjs --scene 04[,05]    re-compose (or with --capture, re-record) selected scenes
//   node scripts/make-video-300.mjs --join             re-join & re-mix masters from existing scene clips
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const root = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(root, '.local', 'video', '1.0.300');
const SIM = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9905}`;
const CDP_PORT = process.env.ORCA_GLASS_CDP_PORT || 9340;
const FIXTURE = `http://127.0.0.1:${process.env.STORE_PREVIEW_PORT || 8794}`;
const VERSION = '1.0.300';

// Clean default prefs for v1.0.300 recordings: Blex lists, Helvetica 17 reader, HUD start on, Vector Ledger default,
// Extra dimming off, cleared HUD overrides across all 7 styles.
const BASE_PREFS = {
  'list-text': 'blex14',
  'reader-text': 'helv17',
  'reader-font': 'helv17',
  'reader-turn-bg': 'bar',
  'reader-halo': 'off',
  'reader-ink': 'none',
  'hud-start': 'on',
  'hud-style': 'vector-ledger',
  'hud-overrides': 'none',
  'hud-overrides-capital-maven': 'none',
  'hud-overrides-rain-archive': 'none',
  'hud-overrides-smoked-optics': 'none',
  'hud-overrides-phosphor-strata': 'none',
  'hud-overrides-veil-meridian': 'none',
  'hud-overrides-prism-chassis': 'none',
  'chat-translate': 'en',
};

const STYLES_300 = [
  { id: 'vector-ledger', name: 'Vector Ledger', caption: '1/7 · Vector Ledger' },
  { id: 'capital-maven', name: 'Capital Maven', caption: '2/7 · Capital Maven' },
  { id: 'rain-archive', name: 'Archival Index', caption: '3/7 · Archival Index' },
  { id: 'smoked-optics', name: 'Smoked Optics', caption: '4/7 · Smoked Optics' },
  { id: 'phosphor-strata', name: 'Phosphor Strata', caption: '5/7 · Phosphor Strata' },
  { id: 'veil-meridian', name: 'Veil Meridian', caption: '6/7 · Veil Meridian' },
  { id: 'prism-chassis', name: 'Prism Chassis', caption: '7/7 · Prism Chassis' },
];

const DEMO_NOTE = 'Invented demo data — not real market prices.';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const log = line => console.log(`[video-300] ${line}`);

function ffmpegPath() {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  const common = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8' }).stdout?.trim();
  const configs = [join(root, 'bridge', 'config.local.json'), ...(common ? [join(common, '..', 'bridge', 'config.local.json')] : [])];
  for (const file of configs) {
    try {
      const config = JSON.parse(readFileSync(file, 'utf8'));
      const p = config.ffmpegPath ?? config.beeper?.ffmpegPath;
      if (p && existsSync(p)) return p;
    } catch { /* ignore */ }
  }
  const found = (process.platform === 'win32'
    ? spawnSync('where.exe', ['ffmpeg'], { encoding: 'utf8' })
    : spawnSync('which', ['-a', 'ffmpeg'], { encoding: 'utf8' })).stdout ?? '';
  for (const p of found.split(/\r?\n/).map(s => s.trim()).filter(Boolean)) {
    if (existsSync(join(p, '..', process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe'))) return p;
  }
  return 'ffmpeg';
}

// ---- 14 Tour scenes (16:9, target ~107-115 s) ----------------------------------------------------------------------
const scenes = [
  {
    id: '01', slug: 'hud-hook', chapter: 'HUD Home', card: 'title-fade', note: DEMO_NOTE,
    caption: 'HUD Desk 1.0.300: live HUD & Markets on G2',
    setup: async h => { await h.load(); await h.ensureHud(); },
    run: async h => {
      await h.step('', 'HUD Desk 1.0.300: live HUD & Markets on G2', async () => {}, 2900, 2.9);
      await h.step('down', 'Swipe the top rail to jump to any module', async () => {
        await h.input('down', 480);
        await h.input('down', 480);
        await h.input('down', 480);
      }, 1500, 2.7);
    },
  },
  {
    id: '02', slug: 'hud-styles-menu', chapter: '7 Styles', note: DEMO_NOTE,
    // Voice-synced to scene-02.mp3 (+0.25 s lead): "Hold"@2.85, "seven styles"@3.42
    syncCues: [
      { at: 0.00, src: 0.00, caption: 'Live HUD edges — clear center view' },
      { at: 2.77, src: 0.80, badge: 'hold', caption: 'Hold for the HUD menu' },
      { at: 3.10, src: 2.20, badge: 'down', caption: 'Pick HUD style' },
      { at: 3.33, src: 3.80, badge: 'tap', caption: 'Seven built-in styles in 1.0.300' },
      { at: 5.00, src: 5.60, caption: 'Switch to Capital Maven' },
      { at: 5.33, src: 6.20, badge: 'tap', caption: 'Switch to Capital Maven' },
    ],
    setup: async h => { await h.load(); await h.ensureHud(); },
    run: async h => {
      await h.step('hold', 'Hold for the HUD menu', () => h.input('context_menu'), 1200, 1.4);
      await h.step('down', 'Pick HUD style', () => h.input('down'), 850, 1.0);
      await h.step('tap', 'Seven built-in styles in 1.0.300', () => h.input('click'), 1600, 1.8);
      await h.step('tap', 'Switch to Capital Maven', async () => {
        await h.input('down', 450);
        await h.input('click', 600);
      }, 1600, 1.7);
    },
  },
  {
    id: '03', slug: 'hud-styles-tour', chapter: '7 Styles', note: DEMO_NOTE,
    // Voice-synced to scene-03.mp3 (+0.25 s lead); each style cuts ~0.10 s (3 frames) before Noah starts its name:
    // Vector 0.27, Capital 1.53, Archival 2.81, Smoked 4.33, Phosphor 5.83, Veil 7.22, Prism 8.94 (holds to 14.93 s).
    syncCues: [
      { at: 0.00, src: 0.50, caption: STYLES_300[0].caption },
      { at: 1.43, src: 2.50, caption: STYLES_300[1].caption },
      { at: 2.70, src: 5.20, caption: STYLES_300[2].caption },
      { at: 4.23, src: 7.80, caption: STYLES_300[3].caption },
      { at: 5.73, src: 10.50, caption: STYLES_300[4].caption },
      { at: 7.13, src: 13.20, caption: STYLES_300[5].caption },
      { at: 8.83, src: 16.00, caption: STYLES_300[6].caption },
    ],
    setup: async h => {
      await h.load({ 'hud-style': 'vector-ledger' });
      await h.ensureHud();
      await h.openPhoneHudSettings();
    },
    run: async h => {
      // Hold Vector Ledger first, then switch through the remaining six styles cleanly via the real Settings > HUD style
      // selector so every single style renders natively on the official G2 simulator.
      await h.step('', STYLES_300[0].caption, async () => {}, 1650, 1.75);
      for (let i = 1; i < STYLES_300.length; i++) {
        const s = STYLES_300[i];
        await h.step('', s.caption, async () => {
          await h.selectHudStyle(s.id);
        }, 1650, 1.75);
      }
    },
  },
  {
    id: '04', slug: 'hud-swap-phone', chapter: 'Customize', phone: true, note: DEMO_NOTE,
    // Voice-synced to scene-04.mp3 (+0.25 s lead): "market opening times"@7.23, "Redrawn live"@8.79
    syncCues: [
      { at: 0.00, src: 0.70, badge: 'phone', caption: 'Customize every HUD slot from your phone' },
      { at: 7.13, src: 3.20, badge: 'phone', touchIdx: 0, caption: 'Swap an exchange or ticker — glasses redraw live' },
      { at: 8.70, src: 7.30, badge: 'phone', touchIdx: 1, caption: 'Swap another complication — instant live update' },
    ],
    setup: async h => {
      await h.load({ 'hud-style': 'vector-ledger' });
      await h.ensureHud();
      await h.openPhoneHudSettings(true);
      await h.scrollPhoneTo('#hud-slots');
      await wait(450);
    },
    run: async h => {
      await h.step('phone', 'Customize every HUD slot from your phone', async () => {
        await h.scrollPhoneTo('#hud-slots .hud-slot');
      }, 2200, 2.3);
      await h.step('phone', 'Swap a ticker or index — glasses redraw live', async () => {
        await h.swapFirstTickerOrReadoutSlot();
      }, 2900, 3.2);
      await h.step('phone', 'Swap another complication — instant live update', async () => {
        await h.swapSecondDemoSlot();
      }, 2900, 3.2);
    },
  },
  {
    id: '05', slug: 'hud-dimming', chapter: 'Extra Dimming', note: DEMO_NOTE,
    // Voice-synced to scene-05.mp3 (+0.25 s lead): "Extra dimming"@1.47, "drops below"@2.62, "while keeping every edge readout sharp"@4.17
    syncCues: [
      { at: 0.00, src: 0.00, caption: 'Normal brightness HUD' },
      { at: 1.37, src: 0.85, badge: 'hold', caption: 'Hold -> Extra dimming for dark rooms' },
      { at: 1.93, src: 2.40, badge: 'tap', caption: 'Choose Extra dimming (levels 1-14)' },
      { at: 2.50, src: 3.82, srcEnd: 5.55, badge: 'down', caption: 'Swipe down to level 13' },
      { at: 4.07, src: 6.70, badge: 'tap', caption: 'Night-friendly dimmed HUD — still crisp' },
    ],
    setup: async h => { await h.load({ 'hud-style': 'vector-ledger', 'reader-ink': 'none' }); await h.ensureHud(); },
    run: async h => {
      await h.step('hold', 'Hold -> Extra dimming for dark rooms', () => h.input('context_menu'), 1100, 1.3);
      await h.step('tap', 'Choose Extra dimming (levels 1-14)', () => h.input('click'), 1300, 1.5);
      await h.step('down', 'Swipe down to level 13', async () => {
        for (let i = 0; i < 13; i++) await h.input('down', 130);
      }, 900, 1.4);
      await h.step('tap', 'Night-friendly dimmed HUD — still crisp', () => h.input('click'), 2600, 2.6);
    },
  },
  {
    id: '06', slug: 'markets-watchlist', chapter: 'Markets', note: DEMO_NOTE,
    // Voice-synced to scene-06.mp3 (+0.25 s lead): "swipe the rail"@1.49, "markets module"@2.97, "watchlist"@4.30
    syncCues: [
      { at: 0.00, src: 0.00, caption: 'Live prices on your HUD edges' },
      { at: 1.40, src: 0.50, srcEnd: 1.50, badge: 'down', caption: 'Swipe the HUD rail to Markets' },
      { at: 2.87, src: 2.70, badge: 'tap', caption: 'Markets watchlist on G2 (HUD Desk 1.0.300)' },
      { at: 4.90, src: 5.25, srcEnd: 6.10, badge: 'down', caption: 'Swipe to FBKM US · Fabrikam Instruments' },
    ],
    setup: async h => { await h.load({ 'hud-style': 'capital-maven', 'reader-ink': 'none' }); await h.ensureHud(); },
    run: async h => {
      await h.step('down', 'Swipe the HUD rail to Markets', async () => {
        for (let i = 0; i < 5; i++) await h.input('down', 220);
      }, 900, 1.4);
      await h.step('tap', 'Markets watchlist on G2 (HUD Desk 1.0.300)', () => h.input('click'), 2200, 2.5);
      await h.step('down', 'Swipe to FBKM US · Fabrikam Instruments', async () => {
        // Watchlist rows: DEMO500 (row 1, selected), NWTR (2), CTSO (3), FBKM (4)
        for (let i = 0; i < 3; i++) await h.input('down', 320);
      }, 1800, 2.2);
    },
  },
  {
    id: '07', slug: 'markets-intraday', chapter: 'Markets', note: DEMO_NOTE,
    setup: async h => {
      await h.load({ 'hud-style': 'capital-maven' });
      await h.openMarketsWatchlist();
      await h.findRow('FBKM');
    },
    run: async h => {
      await h.step('tap', 'Tap any stock for its intraday chart', () => h.input('click'), 4600, 5.4);
    },
  },
  {
    id: '08', slug: 'markets-overview', chapter: 'Company View', note: DEMO_NOTE,
    setup: async h => {
      await h.load();
      await h.openFabrikamPage(0); // on Pg1/10 Intraday
    },
    run: async h => {
      await h.step('down', 'Valuation bridge & forward multiples (NTM – CY2031)', () => h.input('down'), 5600, 6.8);
    },
  },
  {
    id: '09', slug: 'markets-beats', chapter: 'Company View', note: DEMO_NOTE,
    setup: async h => {
      await h.load();
      await h.openFabrikamPage(1); // on Pg2/10 Overview
    },
    run: async h => {
      await h.step('down', 'Quarterly EPS: 8 quarters of beats & misses', () => h.input('down'), 5000, 5.8);
    },
  },
  {
    id: '10', slug: 'markets-segments', chapter: 'Company View', note: DEMO_NOTE,
    // Voice-synced to scene-10.mp3 (+0.25 s lead): "annual earnings bars"@1.22, "segment breakdowns, showing revenue"@2.93, "operating profit"@5.39
    syncCues: [
      { at: 0.00, src: 0.00, caption: 'Fiscal years summary (Pg4/10)' },
      { at: 1.13, src: 0.65, badge: 'down', caption: 'Annual EPS chart: actuals, LTM & hollow estimates' },
      { at: 2.83, src: 3.65, badge: 'down', caption: 'Revenue by segment (stacked bars)' },
      { at: 5.27, src: 6.90, badge: 'down', caption: 'EBIT by segment (including Corporate)' },
    ],
    setup: async h => {
      await h.load();
      await h.openFabrikamPage(3); // on Pg4/10 Fiscal years
    },
    run: async h => {
      await h.step('down', 'Annual EPS chart: actuals, LTM & hollow estimates', () => h.input('down'), 2100, 2.5);
      await h.step('down', 'Revenue by segment (stacked bars)', async () => {
        await h.input('down', 420); // Pg6 EBIT
        await h.input('down', 420); // Pg7 Revenue by segment
      }, 2800, 3.2);
      await h.step('down', 'EBIT by segment (including Corporate)', () => h.input('down'), 2900, 3.2);
    },
  },
  {
    id: '11', slug: 'markets-analysts', chapter: 'Analysts', note: DEMO_NOTE,
    // Voice-synced to scene-11.mp3 (+0.25 s lead): "Check Wall Street consensus ... two-year price targets"@0.31-6.37, "individual broker calls"@6.70
    syncCues: [
      { at: 0.00, src: 0.55, badge: 'down', caption: 'ANR-style consensus: 4.50, $150 target, 2Y spread' },
      { at: 6.57, src: 5.20, badge: 'down', caption: 'Per-broker ratings, price targets & dates' },
    ],
    setup: async h => {
      await h.load();
      await h.openFabrikamPage(7); // on Pg8/10 EBIT by segment
    },
    run: async h => {
      await h.step('down', 'ANR-style consensus: 4.50, $150 target, 2Y spread', () => h.input('down'), 4200, 4.6);
      await h.step('down', 'Per-broker ratings, price targets & dates', () => h.input('down'), 3600, 3.8);
    },
  },
  {
    id: '12', slug: 'markets-phone', chapter: 'Phone & Sources', phone: true, note: DEMO_NOTE,
    // Voice-synced to scene-12.mp3 (+0.25 s lead): "Bring your own FMP or Twelve Data key, both with free plans, no PC needed"@0.37-5.60, "or connect Bloomberg through your PC"@6.10
    syncCues: [
      { at: 0.00, src: 7.90, badge: 'phone', caption: 'Settings -> Markets: free Twelve Data + FMP keys (no PC needed)' },
      { at: 6.03, src: 6.95, badge: 'phone', caption: 'Or connect Bloomberg Terminal through your PC' },
    ],
    setup: async h => {
      // Synthetic local-fixture pairing code (invented example.ts.net, hits only the local fixture):
      // makes Settings > Markets show all four real 1.0.300 sources (Twelve Data + FMP, FMP,
      // Twelve Data, and Bloomberg through your PC) while every quote and chart stays 100% invented Demo data.
      await h.load({ 'markets-source': 'bloomberg' }, { code: 'eho3.aHR0cHM6Ly95b3VyLXBjLmV4YW1wbGUudHMubmV0Ojg0NDM.video300' });
      await h.openMarketsWatchlist();
      await h.findRow('FBKM');
      await h.silent('click'); // Pg1 Intraday
      await h.silent('down');  // Pg2 Overview on glasses while phone shows Markets
      await h.phoneTap('#module-switch > button[data-module="markets"]', false);
      await h.phoneTop();
      await wait(600);
    },
    run: async h => {
      await h.step('phone', 'Markets watchlist & charts on your phone', async () => {
        await h.tapFirstPhoneMarketRow();
        await wait(650);
        await h.scrollPhoneTo('[id^="mkt-co-"]');
      }, 2800, 3.2);
      await h.step('phone', 'Settings -> Markets: free Twelve Data + FMP keys (no PC needed)', async () => {
        await h.openPhoneMarketsSettings();
        await h.selectCombinedMarketsSource();
      }, 3600, 3.8);
      await h.step('phone', 'Or connect Bloomberg Terminal through your PC', async () => {
        await h.scrollPhoneTo('#markets-settings-card');
      }, 2600, 2.6);
    },
  },
  {
    id: '13', slug: 'other-modules', chapter: 'Six Modules',
    // Voice-synced to scene-13.mp3 (+0.25 s lead): "coding agents"@1.23, "email"@2.24, "messaging with translation"@2.93, "reader"@4.57, "AI chat"@5.51, "Six modules"@6.55
    syncCues: [
      { at: 0.00, src: 0.00, badge: 'key:Ctrl+1', caption: 'Coding: watch Claude & Codex live, answer questions' },
      { at: 1.13, src: 5.10, caption: 'Coding: watch Claude & Codex live, answer questions' },
      { at: 2.13, src: 11.65, badge: 'key:Ctrl+2', caption: 'Email: newsletters & replies on the glasses' },
      { at: 2.83, src: 18.10, badge: 'key:Ctrl+3', caption: 'Messaging: WhatsApp, Signal, Telegram + translation' },
      { at: 4.47, src: 23.95, badge: 'key:Ctrl+4', caption: 'Reader: clipped web articles, PDFs & books' },
      { at: 5.40, src: 25.85, badge: 'key:Ctrl+5', caption: 'AI Chat: local Ollama or cloud models' },
      { at: 6.47, src: 26.60, caption: 'Six modules built into one app' },
    ],
    setup: async h => { await h.load(); await h.module(1); },
    run: async h => {
      await h.step('key:Ctrl+1', 'Coding: watch Claude & Codex live, answer questions', async () => {
        await h.findRow('Nightly sync');
        await h.input('click', 450);
      }, 1550, 1.7);
      await h.step('key:Ctrl+2', 'Email: newsletters & replies on the glasses', async () => {
        await h.key('2', { ctrl: true });
        await wait(550);
        await h.findRow('Field Notes');
        await h.input('click', 450);
      }, 1500, 1.55);
      await h.step('key:Ctrl+3', 'Messaging: WhatsApp, Signal, Telegram + translation', async () => {
        await h.key('3', { ctrl: true });
        await wait(550);
        await h.findRow('Renovation');
        await h.input('click', 450);
      }, 1550, 1.65);
      await h.step('key:Ctrl+4', 'Reader: clipped web articles, PDFs & books', async () => {
        await h.key('4', { ctrl: true });
        await wait(550);
        await h.findRow('Harbour');
        await h.input('click', 450);
      }, 1500, 1.55);
      await h.step('key:Ctrl+5', 'AI Chat: local Ollama or cloud models', async () => {
        await h.key('5', { ctrl: true });
        await wait(550);
        await h.key('n', { ctrl: true });
        await wait(450);
      }, 1550, 1.6);
    },
  },
  {
    id: '14', slug: 'outro', chapter: 'HUD Desk', card: 'outro',
    caption: 'Free on Even Hub: HUD Desk', stillMs: 5200,
  },
];

// ---- 8 Short scenes (16:9 landscape, strictly < 58 s; 57.60 s narrated with 1.0x voice) ----------------------------
// Each entry pulls from one or more tour recordings (segments) with exact target durations so both the music-only
// and narrated Short stay comfortably below YouTube's 58-second cap without speeding up narration.
const shortScenes = [
  {
    id: 'S1', slug: 'hook-hud', chapter: 'HUD Home', note: DEMO_NOTE,
    caption: 'Live edges, clear center view',
    narration: 'short-S1.mp3',
    parts: [{ scene: '01', fromStep: 0, toStep: 1, target: 4.7 }],
  },
  {
    id: 'S2', slug: 'seven-styles', chapter: '7 Styles', note: DEMO_NOTE,
    caption: '7 built-in HUD styles',
    narration: 'short-S2.mp3',
    // Keep per-step style names from scene 03!
    keepStepCaptions: true,
    parts: [{ scene: '03', fromStep: 0, toStep: 6, target: 11.7 }],
  },
  {
    id: 'S3', slug: 'swap-and-dim', chapter: 'Customize', note: DEMO_NOTE,
    caption: 'Customize edges on phone · Night dimming',
    narration: 'short-S3.mp3',
    parts: [
      { scene: '04', fromStep: 1, toStep: 1, target: 6.4, phoneMode: 'side' },
      { scene: '05', fromStep: 3, toStep: 3, target: 3.1 },
    ],
  },
  {
    id: 'S4', slug: 'markets-list-chart', chapter: 'Markets', note: DEMO_NOTE,
    caption: 'Watchlist & intraday charts',
    narration: 'short-S4.mp3',
    parts: [
      { scene: '06', fromStep: 1, toStep: 2, target: 2.3 },
      { scene: '07', fromStep: 0, toStep: 0, target: 2.4 },
    ],
  },
  {
    id: 'S5', slug: 'markets-fundamentals', chapter: 'Company View', note: DEMO_NOTE,
    caption: 'Multiples · Beats & misses · Segments',
    narration: 'short-S5.mp3',
    parts: [
      { scene: '08', fromStep: 0, toStep: 0, target: 3.3 },
      { scene: '09', fromStep: 0, toStep: 0, target: 2.8 },
      { scene: '10', fromStep: 1, toStep: 2, target: 3.9 },
    ],
  },
  {
    id: 'S6', slug: 'markets-analysts', chapter: 'Analysts', note: DEMO_NOTE,
    caption: 'Analyst consensus, 2Y target & brokers',
    narration: 'short-S6.mp3',
    parts: [{ scene: '11', fromStep: 0, toStep: 1, target: 5.7 }],
  },
  {
    id: 'S7', slug: 'no-pc-keys', chapter: 'No PC Needed', note: DEMO_NOTE,
    caption: 'Free Twelve Data + FMP keys (no PC) · or Bloomberg',
    narration: 'short-S7.mp3',
    parts: [{ scene: '12', fromStep: 1, toStep: 2, target: 6.2, phoneMode: 'side-wide' }],
  },
  {
    id: 'S8', slug: 'cta-outro', chapter: 'HUD Desk', card: 'outro',
    caption: 'Free on Even Hub: HUD Desk',
    narration: 'short-S8.mp3',
    fallbackNarration: 'scene-14.mp3',
    stillMs: 4200,
  },
];

// ---- Recording helpers ---------------------------------------------------------------------------------------------
async function connect() {
  const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
  const page = targets.find(target => target.type === 'page' && target.url.startsWith(FIXTURE));
  if (!page) throw new Error(`No app page from ${FIXTURE} in the simulator WebView (CDP ${CDP_PORT}). Found: ${targets.map(t => t.url).join(', ')}`);
  const socket = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 256 * 1024 * 1024 });
  await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
  let nextId = 0;
  const pending = new Map();
  const listeners = new Map();
  socket.on('message', raw => {
    const message = JSON.parse(String(raw));
    if (message.id && pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); }
    else if (message.method) listeners.get(message.method)?.(message.params);
  });
  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, message => (message.error ? reject(new Error(`${method}: ${message.error.message}`)) : resolve(message.result)));
    socket.send(JSON.stringify({ id, method, params }));
  });
  return { cdp, on: (method, fn) => listeners.set(method, fn), close: () => socket.close() };
}

const KEYS = {
  Enter: ['Enter', 13], Escape: ['Escape', 27], '/': ['Slash', 191], '?': ['Slash', 191],
  Backspace: ['Backspace', 8], ' ': ['Space', 32], ',': ['Comma', 188], '.': ['Period', 190],
  '!': ['Digit1', 49], "'": ['Quote', 222], ArrowDown: ['ArrowDown', 40], ArrowUp: ['ArrowUp', 38],
};

async function recordScene(scene, page) {
  const dir = join(OUT, 'capture', scene.id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const { cdp } = page;
  const evaluate = async expression => {
    const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  const input = async (action, pause = 450) => {
    const response = await fetch(`${SIM}/api/input`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    if (!response.ok) throw new Error(`${action}: ${response.status}`);
    await wait(pause);
  };
  const key = async (name, { ctrl = false, shift = false } = {}) => {
    const modifiers = (ctrl ? 2 : 0) | (shift || name === '?' || name === '!' ? 8 : 0);
    const [code, vk] = KEYS[name] ?? (/^[a-z]$/i.test(name) ? [`Key${name.toUpperCase()}`, name.toUpperCase().charCodeAt(0)]
      : /^\d$/.test(name) ? [`Digit${name}`, name.charCodeAt(0)] : ['', 0]);
    const printable = name.length === 1 && !ctrl;
    await cdp('Input.dispatchKeyEvent', {
      type: printable ? 'keyDown' : 'rawKeyDown', key: name, code, windowsVirtualKeyCode: vk, modifiers,
      ...(printable && { text: name, unmodifiedText: name }),
    });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: vk, modifiers });
    await wait(140);
  };
  const settle = async (quietMs = 650) => {
    let last = '', since = Date.now();
    const until = Date.now() + 8000;
    while (Date.now() < until) {
      const bytes = Buffer.from(await (await fetch(`${SIM}/api/screenshot/glasses`)).arrayBuffer());
      const hash = createHash('sha1').update(bytes).digest('hex');
      if (hash !== last) { last = hash; since = Date.now(); }
      else if (Date.now() - since >= quietMs) return;
      await wait(60);
    }
  };

  const t0 = { at: 0 };
  const events = [];
  const now = () => Date.now() - t0.at;

  const h = {
    async load(extra = {}, { code = 'demo' } = {}) {
      await input('double_click', 450);
      const prefs = Object.entries({ ...BASE_PREFS, ...extra }).map(([k, v]) => `${k}:${v}`).join(',');
      await cdp('Page.navigate', { url: `${FIXTURE}/?code=${encodeURIComponent(code)}&lang=en&prefs=${prefs}` });
      await wait(3200);
      await settle(850);
    },
    async ensureHud() {
      await key('0', { ctrl: true });
      await wait(800);
      await settle(750);
    },
    async module(n) {
      const other = n === 1 ? 2 : 1;
      for (const digit of [n, other, n]) {
        await key(String(digit), { ctrl: true });
        await wait(500);
        await settle(550);
      }
      await wait(900);
      await settle(650);
    },
    async openMarketsWatchlist() {
      await h.ensureHud();
      for (let i = 0; i < 5; i++) await input('down', 220);
      await input('click', 700);
      await settle(800);
    },
    async openFabrikamPage(pageIndex) {
      await h.openMarketsWatchlist();
      await h.findRow('FBKM');
      await input('click', 900);
      await settle(800);
      for (let i = 0; i < pageIndex; i++) {
        await input('down', 420);
        await settle(550);
      }
    },
    async findRow(text) {
      await settle(500);
      await key('f', { ctrl: true });
      for (const ch of text) await key(ch);
      await wait(380);
      await key('Escape');
      await wait(280);
      await settle(550);
    },
    async silent(action, times = 1) {
      await settle(500);
      for (let i = 0; i < times; i++) await input(action, 380);
      await settle(550);
    },
    async phoneTop() { await evaluate('window.scrollTo(0, 0), true'); },
    async scrollPhoneTo(selector) {
      await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' }); return !!el; })()`);
      await wait(250);
    },
    async phoneTap(selector, record = true) {
      const box = await evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return null;
        el.scrollIntoView({ block: 'nearest' });
        const r = el.getBoundingClientRect();
        el.click();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      })()`);
      if (!box) throw new Error(`phoneTap: missing ${selector}`);
      if (record) events.push({ t: now(), touch: box });
      await wait(400);
    },
    async openPhoneHudSettings(expandAdvanced = false) {
      await h.phoneTap('#tab-settings', false);
      await wait(350);
      const expanded = await evaluate(`document.getElementById('set-hud-toggle')?.getAttribute('aria-expanded') === 'true'`);
      if (!expanded) await h.phoneTap('#set-hud-toggle', false);
      await wait(350);
      if (expandAdvanced) {
        await evaluate(`(() => { const d = document.querySelector('#set-hud-fold details.settings-advanced'); if (d) d.open = true; return !!d; })()`);
        await wait(350);
      }
    },
    async openPhoneMarketsSettings() {
      await h.phoneTap('#tab-settings', true);
      await wait(350);
      await h.scrollPhoneTo('#markets-settings-card');
      const expanded = await evaluate(`document.getElementById('set-markets-toggle')?.getAttribute('aria-expanded') === 'true'`);
      if (!expanded) await h.phoneTap('#set-markets-toggle', true);
      await wait(450);
      await h.scrollPhoneTo('#markets-settings-card');
    },
    async selectCombinedMarketsSource() {
      const box = await evaluate(`(() => {
        const radio = document.querySelector('#markets-providers input[type="radio"][value="twelve-fmp"]');
        if (!radio) return null;
        radio.scrollIntoView({ block: 'center' });
        const r = radio.getBoundingClientRect();
        if (!radio.checked) {
          radio.checked = true;
          radio.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      })()`);
      if (box) events.push({ t: now(), touch: box });
      await wait(550);
      await h.scrollPhoneTo('#markets-settings-card');
      await wait(250);
    },
    async selectHudStyle(styleId) {
      const ok = await evaluate(`(() => {
        const sel = document.querySelector('#hud-style select');
        if (!sel) return false;
        sel.value = ${JSON.stringify(styleId)};
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      })()`);
      if (!ok) throw new Error(`selectHudStyle failed for ${styleId}`);
      await wait(550);
      await settle(450);
    },
    async swapFirstTickerOrReadoutSlot() {
      // Find the first slot whose field selector can switch to a visibly different complication (e.g. a ticker or dial slot)
      const box = await evaluate(`(() => {
        const slots = [...document.querySelectorAll('#hud-slots .hud-slot')];
        for (const slot of slots) {
          const selects = [...slot.querySelectorAll('select')];
          if (selects.length >= 2) {
            const sub = selects[1];
            const nextOpt = [...sub.options].find(o => !o.disabled && o.value && o.value !== '*type*' && o.value !== sub.value);
            if (nextOpt) {
              slot.scrollIntoView({ block: 'center' });
              const r = sub.getBoundingClientRect();
              sub.value = nextOpt.value;
              sub.dispatchEvent(new Event('change', { bubbles: true }));
              return { x: r.left + r.width / 2, y: r.top + r.height / 2, label: nextOpt.textContent };
            }
          }
        }
        return null;
      })()`);
      if (box) events.push({ t: now(), touch: { x: box.x, y: box.y } });
      await wait(650);
      await settle(500);
    },
    async swapSecondDemoSlot() {
      // Swap a primary field selector (e.g. top-right exchange or weather slot -> battery/date/weather)
      const box = await evaluate(`(() => {
        const slots = [...document.querySelectorAll('#hud-slots .hud-slot')];
        for (const slot of slots.slice(2)) {
          const sel = slot.querySelector('select');
          if (!sel) continue;
          const nextOpt = [...sel.options].find(o => !o.disabled && o.value && o.value !== sel.value && (o.value.includes('battery') || o.value.includes('weather') || o.value.includes('market.')));
          if (nextOpt) {
            slot.scrollIntoView({ block: 'center' });
            const r = sel.getBoundingClientRect();
            sel.value = nextOpt.value;
            sel.dispatchEvent(new Event('change', { bubbles: true }));
            return { x: r.left + r.width / 2, y: r.top + r.height / 2, label: nextOpt.textContent };
          }
        }
        return null;
      })()`);
      if (box) events.push({ t: now(), touch: { x: box.x, y: box.y } });
      await wait(650);
      await settle(500);
    },
    async tapFirstPhoneMarketRow() {
      const box = await evaluate(`(() => {
        const rows = [...document.querySelectorAll('#markets-list button')];
        const target = rows.find(b => /FBKM|Fabrikam/i.test(b.textContent || '')) || rows[0];
        if (!target) return null;
        target.scrollIntoView({ block: 'center' });
        const r = target.getBoundingClientRect();
        target.click();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      })()`);
      if (!box) return;
      events.push({ t: now(), touch: box });
      await wait(700);
    },
    input, key,
    async step(badge, caption, action, hold = 1500, keep = undefined) {
      events.push({ t: now(), badge, caption, ...(keep !== undefined && { keep }) });
      await action();
      await wait(hold);
    },
  };

  log(`${scene.id} ${scene.slug}: setup`);
  await scene.setup(h);
  await settle(650);

  const frames = [];
  const phone = [];
  let stop = false;
  let last = '';
  let count = 0;
  t0.at = Date.now();
  const poll = (async () => {
    while (!stop) {
      const started = Date.now();
      const bytes = Buffer.from(await (await fetch(`${SIM}/api/screenshot/glasses`)).arrayBuffer());
      const hash = createHash('sha1').update(bytes).digest('hex');
      if (hash !== last) {
        last = hash;
        const file = `g${String(count++).padStart(5, '0')}.png`;
        writeFileSync(join(dir, file), bytes);
        frames.push({ t: Math.max(0, started - t0.at), file });
      }
      await wait(Math.max(0, 33 - (Date.now() - started)));
    }
  })();

  let phonePoll = Promise.resolve();
  if (scene.phone) {
    // Capture native 3x DPR (1080x2280) PNGs via Page.captureScreenshot (WebView2 startScreencast caps at 1x CSS 360x760).
    let lastPhoneHash = '';
    phonePoll = (async () => {
      while (!stop) {
        const started = Date.now();
        try {
          const res = await cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
          const buf = Buffer.from(res.data, 'base64');
          const hash = createHash('sha1').update(buf).digest('hex');
          if (hash !== lastPhoneHash) {
            lastPhoneHash = hash;
            const file = `p${String(phone.length).padStart(5, '0')}.png`;
            writeFileSync(join(dir, file), buf);
            phone.push({ t: Math.max(0, started - t0.at), file });
          }
        } catch {
          // Ignore transient CDP screenshot hiccups while navigating or closing
        }
        await wait(Math.max(0, 75 - (Date.now() - started)));
      }
    })();
    await wait(250);
  }

  await wait(350);
  log(`${scene.id} ${scene.slug}: recording`);
  await scene.run(h);
  stop = true;
  await Promise.all([poll, phonePoll]);
  const end = now();
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify({
    id: scene.id, slug: scene.slug, version: VERSION, recordedAt: new Date().toISOString(),
    end, frames, phone, events,
  }, null, 1));
  log(`${scene.id} ${scene.slug}: ${(end / 1000).toFixed(1)} s, ${frames.length} glasses frames, ${phone.length} phone frames, ${events.length} events`);
}

async function capture(list) {
  const ping = await fetch(`${SIM}/api/ping`).catch(() => null);
  if (!ping?.ok) throw new Error(`G2 simulator automation API not responding on ${SIM}`);
  const mode = await (await fetch(`${FIXTURE}/__store/mode`).catch(() => null))?.json().catch(() => null);
  if (mode?.version !== VERSION) throw new Error(`Fixture on ${FIXTURE} is not v${VERSION} (got ${JSON.stringify(mode)})`);

  const page = await connect();
  await page.cdp('Page.enable');
  await page.cdp('Page.bringToFront');
  await page.cdp('Emulation.setDeviceMetricsOverride', { width: 360, height: 760, deviceScaleFactor: 3, mobile: true });
  await page.cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await page.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  try {
    for (const scene of list.filter(s => s.run)) await recordScene(scene, page);
  } finally {
    page.close();
  }
}

function compose(ids, { joinOnly = false, shortOnly = false, tourOnly = false } = {}) {
  const plan = {
    root,
    out: OUT,
    ffmpeg: ffmpegPath(),
    version: VERSION,
    icon: join(root, 'store', 'icon', 'hud-desk-icon.png'),
    scenes: scenes.map(({ setup, run, ...rest }) => rest),
    shortScenes,
    only: ids,
    joinOnly,
    shortOnly,
    tourOnly,
  };
  mkdirSync(OUT, { recursive: true });
  const planFile = join(OUT, 'plan.json');
  writeFileSync(planFile, JSON.stringify(plan, null, 1));
  const result = spawnSync('python', [join(root, 'scripts', 'video-300-compose.py'), planFile], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error('video-300-compose.py failed');
}

// ---- CLI -----------------------------------------------------------------------------------------------------------
const args = process.argv.slice(2);
const flag = name => args.includes(name);
const valueOf = name => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const sceneArg = valueOf('--scene');
const selectedIds = sceneArg ? sceneArg.split(',').map(s => s.trim()).filter(Boolean) : null;
const selectedScenes = selectedIds ? scenes.filter(s => selectedIds.includes(s.id)) : scenes;
const shortOnly = flag('--short-only');
const tourOnly = flag('--tour-only');

if (flag('--join')) {
  compose(null, { joinOnly: true, shortOnly, tourOnly });
} else if (flag('--compose')) {
  compose(selectedIds, { shortOnly, tourOnly });
} else if (flag('--capture')) {
  await capture(selectedScenes);
  if (!flag('--no-compose')) compose(selectedIds, { shortOnly, tourOnly });
} else {
  await capture(selectedScenes);
  compose(selectedIds, { shortOnly, tourOnly });
}
