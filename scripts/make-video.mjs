// HUD Desk promotional video: record every scene in the official G2 simulator with the store fixture, then build scene
// clips and the joined videos. Storyboard and the reasons for each choice: docs/video/storyboard-1.0.233.md.
//
// Needs (named Orca terminal tabs, CLAUDE.md 'Terminal policy'):
//   'Store fixture':  $env:STORE_VIDEO='1'; node scripts/store-preview.mjs        (port 8792; ffmpeg on PATH)
//   'G2 Simulator':   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=9338'
//                     & app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe 'http://127.0.0.1:8792/?code=demo&lang=en' --automation-port 9899
//   once:             node scripts/video-assets.mjs   (local model answer, local Whisper transcripts, the book)
//
// Usage:
//   node scripts/make-video.mjs                    record every scene, build every clip, join the videos
//   node scripts/make-video.mjs --capture          record only (all scenes, or the --scene ones)
//   node scripts/make-video.mjs --compose          build every clip from the recordings, then join (no simulator)
//   node scripts/make-video.mjs --scene 07[,09]    build only these clips, then join (add --capture to record them again)
//   node scripts/make-video.mjs --no-compose  with --capture --scene: record only
//   node scripts/make-video.mjs --join             join order.txt into the tours and the short again
//
// Output (gitignored): .local/video/capture/NN/ (frames and manifest.json), .local/video/scenes/ and scenes-short/ (one clip
// per scene: NN-module-slug.mp4 with captions and narration, -clean.mp4, .srt, .mp3), order.txt, the tours, the short,
// the contact sheet. Narration: .local/video/narration/scene-NN.mp3 (made by the coordinator with ElevenLabs).
// ffmpeg: FFMPEG, else bridge/config.local.json ffmpegPath (only that key is read), else the ffmpeg on PATH that has ffprobe
// beside it, else 'ffmpeg'.
//
// The lifestyle video (Eugene, 2026-12-08; docs/video/storyboard-lifestyle.md): four situations, each an AI-made wide shot,
// then the real glasses display recorded here over an AI-made first-person clip. Its own folder, LIFESTYLE_DIR: the
// VIDEO_LIFESTYLE_DIR variable, else the main checkout's .local/video/lifestyle/ (where Eugene puts wide-N-*.mp4 and
// pov-N-*.mp4; until a wide clip exists, his AI still still-N-*.jpeg is the wide shot). Each wide shot carries a floating
// panel of the REAL recorded glasses frames (`panel` below). The fixture runs with STORE_LIFESTYLE=1 as well ($env:STORE_VIDEO='1'; $env:STORE_LIFESTYLE='1'), after
// `node scripts/video-assets.mjs --lifestyle`.
//   node scripts/make-video.mjs --lifestyle                  build the clips and the two joined cuts from the recordings
//   node scripts/make-video.mjs --lifestyle --capture        record the four situations, then build
//   node scripts/make-video.mjs --lifestyle --capture --scene L2   record one situation again, then build
//   node scripts/make-video.mjs --lifestyle --join           join the order.txt lists again (hand edits are kept)
//   node scripts/make-video.mjs --lifestyle --cut short      build and join only the vertical Short (also: 16x9, 9x16)
// Output: LIFESTYLE_DIR/capture/LN/ (recordings), LIFESTYLE_DIR/out/16x9/, out/9x16/ and out/9x16-short/ (one clip per
// shot, order.txt), out/hud-desk-lifestyle-16x9.mp4, -9x16.mp4 and -9x16-short.mp4 (0.3 s crossfades, silent; the Short
// 59 s or less), out/hud-desk-lifestyle-contact-sheet.png.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const root = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(root, '.local', 'video');
const SIM = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9899}`;
const CDP_PORT = process.env.ORCA_GLASS_CDP_PORT || 9338;
const FIXTURE = `http://127.0.0.1:${process.env.STORE_PREVIEW_PORT || 8792}`;
const VERSION = JSON.parse(readFileSync(join(root, 'app', 'app.json'), 'utf8')).version;
// The video's settings (docs/video/storyboard-1.0.233.md 'Look'): lists in Blex 8x19, pages in Helvetica 17, the left bar
// as the page-turn background, no halo. Seeded per page load by the fixture (?prefs=).
// The app keeps choices across page loads, so every load also resets the ones a scene changes ('none' = the default):
// the Reader tab, Extra dimming, the library's last folder and sort, the 'Only on phone' filter, the chat order; and
// turns on Messaging's English lines ('chat-translate' 'en').
const PREFS = { 'list-text': 'blex14', 'reader-text': 'helv17', 'reader-font': 'helv17', 'reader-turn-bg': 'bar', 'reader-halo': 'off',
  'reader-tab': 'saved', 'reader-ink': 'none', 'reader-browse-last': 'none', 'reader-browse-sort': 'name', 'reader-tab-phone': 'none',
  'chat-sort': 'recent', 'coding-sort': 'recent', 'chat-translate': 'en' };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const log = line => console.log(`[video] ${line}`);

function ffmpegPath() {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  // This checkout's local config, then the main checkout's (a worktree has none of its own): git's common directory is
  // <main checkout>/.git.
  const common = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8' }).stdout?.trim();
  const configs = [join(root, 'bridge', 'config.local.json'), ...(common ? [join(common, '..', 'bridge', 'config.local.json')] : [])];
  for (const file of configs) {
    try {
      const config = JSON.parse(readFileSync(file, 'utf8'));
      // Only the ffmpeg path is read from the local config; nothing else in it is used or printed.
      const path = config.ffmpegPath ?? config.beeper?.ffmpegPath;
      if (path && existsSync(path)) return path;
    } catch { /* no local config here */ }
  }
  // The ffmpeg on PATH, by its full path when ffprobe sits beside it (video-compose.py finds ffprobe next to ffmpeg; a
  // WinGet link folder holds ffmpeg alone).
  // where.exe lists every match on PATH; which needs -a for that.
  const found = (process.platform === 'win32' ? spawnSync('where.exe', ['ffmpeg'], { encoding: 'utf8' })
    : spawnSync('which', ['-a', 'ffmpeg'], { encoding: 'utf8' })).stdout ?? '';
  for (const path of found.split(/\r?\n/).map(line => line.trim()).filter(Boolean)) {
    if (existsSync(join(path, '..', process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe'))) return path;
  }
  return 'ffmpeg';
}

// The main checkout (git's common directory is <main checkout>/.git): a worktree reads its shared local files there.
function mainCheckout() {
  const common = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8' }).stdout?.trim();
  return common ? join(common, '..') : root;
}

// ---- Scenes ---------------------------------------------------------------------------------------------------------
// Each scene: id (two digits, tour order), slug (file name), chapter, caption (shown when no step has one), phone (the
// phone WebView beside the glasses), note (a small fixed line), narration (docs/video/narration-1.0.233.md), and either
// stills, a card, or setup (not recorded) and run (recorded: h.step(badge, caption, action, holdMs)).
const P = 'Reader';
const PD = 'Public-domain example: The Sun (New York), 21 September 1897.';
const scenes = [
  { id: '01', slug: 'intro-title', chapter: 'HUD Desk', card: 'title',
    caption: `HUD Desk ${VERSION}: your PC on Even Realities G2 glasses`,
    setup: async h => { await h.load(); await h.module(1); },
    run: async h => { await h.idle(5200); } },
  { id: '02', slug: 'fonts-menu', chapter: 'Fonts',
    setup: async h => { await h.load({ 'reader-text': 'native' }); await h.module(1); await h.findRow('Simplify'); },
    run: async h => {
      await h.step('tap', 'Open an agent\'s answer', () => h.input('click'), 2200);
      await h.step('hold', 'Hold for the menu', () => h.input('context_menu'), 1800);
      await h.step('tap', 'Font: pixel fonts made for the G2', () => h.input('click'), 2600);
      for (let i = 0; i < 3; i++) await h.step('down', 'Swipe to a font', () => h.input('down'), 650);
      await h.step('tap', 'Tap: the page redraws in it', () => h.input('click'), 2800);
    } },
  // Built, but left out of the default order.txt (inOrder false): it repeats scene 02's Hold and Font to show the second
  // page of fonts. The tour stays under 4 minutes without it; Eugene can add its line back.
  { id: '03', slug: 'fonts-compare', chapter: 'Fonts', inOrder: false,
    setup: async h => { await h.load(); await h.module(1); await h.findRow('Simplify'); await h.silent('click'); },
    run: async h => {
      await h.step('hold', 'Hold, then Font', async () => { await h.input('context_menu', 1100); await h.input('click'); }, 2000);
      await h.step('down', 'Every font on one page, to compare', async () => { for (let i = 0; i < 12; i++) await h.input('down', 130); }, 2600);
      await h.step('double', 'Double tap goes back', () => h.input('double_click'), 1600);
    } },
  { id: '04', slug: 'keyboard-keys', chapter: 'Keyboard',
    setup: async h => { await h.load(); await h.module(1); },
    run: async h => {
      await h.step('key:?', 'Any Bluetooth keyboard works: ? lists every key', () => h.key('?'), 3400);
      await h.step('key:Esc', 'Esc goes back', () => h.key('Escape'), 1500);
    } },
  { id: '05', slug: 'keyboard-modules', chapter: 'Keyboard', phone: true,
    setup: async h => { await h.load(); await h.module(1); await h.phoneTop(); },
    run: async h => {
      for (const [n, name] of [[2, 'Email'], [3, 'Messaging'], [4, 'Reader'], [5, 'AI Chat'], [1, 'Coding']]) {
        await h.step(`key:Ctrl+${n}`, `Ctrl+${n}: ${name}`, () => h.key(String(n), { ctrl: true }), 1700);
      }
      await h.step('key:Ctrl+6', 'Ctrl+6: Settings on the phone', () => h.key('6', { ctrl: true }), 2600);
    } },
  { id: '06', slug: 'reader-share-android', chapter: P, stills: [
    { file: 'store/screenshots/50-share-android-menu.png', badge: 'phone', caption: 'In Chrome on Android: Share', ms: 2600 },
    { file: 'store/screenshots/51-share-android-sheet.png', badge: 'phone', caption: 'Pick HUD Desk', ms: 2600 },
    { file: 'store/screenshots/52-share-android-added.png', caption: 'Sent to HUD Desk', ms: 2400 }] },
  { id: '07', slug: 'reader-share-chrome', chapter: P, stills: [
    { file: 'store/screenshots/53-share-chrome-button.png', badge: 'click', caption: 'On the desktop: one click in Chrome', ms: 2800 },
    { file: 'store/screenshots/55-share-chrome-bookmark.png', caption: 'Or the Send to HUD Desk bookmark', ms: 2400 }] },
  { id: '08', slug: 'reader-clipped', chapter: P,
    setup: async h => { await h.load(); await h.module(4); await h.module(1); },
    run: async h => { await h.step('key:Ctrl+4', 'It arrives in the Reader\'s Clipped list', () => h.key('4', { ctrl: true }), 3600); } },
  { id: '09', slug: 'reader-article', chapter: P, note: PD,
    setup: async h => { await h.load(); await h.module(4); await h.findRow('Santa'); await h.silent('up'); },
    run: async h => {
      await h.step('down', 'Swipe to the article', () => h.input('down'), 900);
      await h.step('tap', 'Tap to open it', () => h.input('click'), 2600);
      await h.step('down', 'Swipe to turn the page', () => h.input('down'), 2400);
    } },
  { id: '10', slug: 'reader-ask-ai', chapter: P, note: PD,
    setup: async h => { await h.load(); await h.module(4); await h.findRow('Santa'); await h.silent('click'); },
    run: async h => {
      await h.step('hold', 'Hold for the menu', () => h.input('context_menu'), 1200);
      await h.step('down', 'Swipe to Ask AI', async () => { for (let i = 0; i < 6; i++) await h.input('down', 160); }, 900);
      await h.step('tap', 'Ask AI: pick an engine', () => h.input('click'), 2000);
      await h.step('tap', 'Ollama: the local model on your PC', () => h.input('click'), 2000);
      await h.step('key:r', 'R to write the question', () => h.key('r'), 900);
      await h.step('type', 'Summarize this article', () => h.type('Summarize this article'), 900);
      await h.step('key:Enter', 'Enter to review it', () => h.key('Enter'), 1500);
      await h.step('key:Enter', 'Enter to send', () => h.key('Enter'), 6800);
      await h.step('', 'The answer, from the local model on your PC', async () => {}, 3800);
    } },
  { id: '11', slug: 'reader-send-chat', chapter: P, note: PD,
    setup: async h => { await h.load(); await h.module(4); await h.findRow('Santa'); await h.silent('click'); },
    run: async h => {
      await h.step('hold', 'Hold for the menu', () => h.input('context_menu'), 1200);
      await h.step('down', 'Swipe to Send to a chat', async () => { for (let i = 0; i < 4; i++) await h.input('down', 160); }, 900);
      await h.step('tap', 'Pick the chat', () => h.input('click'), 2200);
      await h.step('tap', 'Review the message', () => h.input('click'), 2400);
      await h.step('tap', 'Tap to send (demo: nothing is sent)', () => h.input('click'), 2400);
    } },
  { id: '12', slug: 'reader-feed', chapter: P,
    setup: async h => { await h.load(); await h.module(4); await h.findRow('Santa'); await h.silent('up'); },
    run: async h => { await h.step('tap', 'Feed: your papers, paid and free', () => h.input('click'), 3600); } },
  { id: '13', slug: 'reader-headlines', chapter: P, note: 'Invented papers and stories.',
    setup: async h => { await h.load({ 'reader-tab': 'news' }); await h.module(4); await h.findRow('Harbour'); },
    run: async h => { await h.step('tap', 'A paper\'s headlines: / not opened, - opened', () => h.input('click'), 3600); } },
  { id: '14', slug: 'reader-full-article', chapter: P, note: 'Invented papers and stories.',
    setup: async h => { await h.load({ 'reader-tab': 'news' }); await h.module(4); await h.findRow('Harbour'); await h.silent('click'); },
    run: async h => {
      await h.step('tap', 'The full article, fetched ahead', () => h.input('click'), 2800);
      await h.step('down', 'Swipe: page by page', () => h.input('down'), 2400);
    } },
  { id: '15', slug: 'reader-book', chapter: P, note: 'Public-domain book: The Adventures of Sherlock Holmes (Project Gutenberg).',
    setup: async h => { await h.load({ 'reader-tab': 'pc' }); await h.module(4); await h.findRow('Documents'); },
    run: async h => {
      await h.step('tap', 'PC Library: your folders on the PC', () => h.input('click'), 2000);
      await h.step('down', 'Swipe to the book', async () => { await h.input('down', 350); await h.input('down'); }, 900);
      await h.step('tap', 'Tap to open the book', () => h.input('click'), 2600);
      await h.step('hold', 'Hold, then Contents', async () => { await h.input('context_menu', 1100); await h.contentsItem(); }, 900);
      await h.step('tap', 'The book\'s table of contents', () => h.input('click'), 2600);
      await h.step('down', 'Swipe to a chapter', async () => { for (let i = 0; i < 4; i++) await h.input('down', 300); }, 900);
      await h.step('tap', 'Tap to jump to it', () => h.input('click'), 2800);
    } },
  { id: '16', slug: 'email-newsletter', chapter: 'Email', note: 'Invented mail.',
    setup: async h => { await h.load(); await h.module(2); await h.findRow('Market Desk'); },
    run: async h => {
      await h.step('down', 'Swipe to the newsletter', () => h.input('down'), 900);
      await h.step('tap', 'A newsletter on the glasses', () => h.input('click'), 2600);
      await h.step('tap', 'Tap: its picture opens', () => h.input('click'), 3000);
    } },
  { id: '17', slug: 'email-reply', chapter: 'Email', note: 'Invented mail.',
    setup: async h => { await h.load(); await h.module(2); await h.findRow('Field Notes'); await h.silent('click'); },
    run: async h => {
      await h.step('key:r', 'R to reply', () => h.key('r'), 1500);
      await h.step('type', 'Type on the keyboard', () => h.type('Thanks! Count me in for Friday.'), 900);
      await h.step('key:Ctrl+Enter', 'Ctrl+Enter to review', () => h.key('Enter', { ctrl: true }), 2600);
      await h.step('key:Enter', 'Enter to send (demo: nothing is sent)', () => h.key('Enter'), 2400);
    } },
  { id: '18', slug: 'coding-sessions', chapter: 'Coding',
    setup: async h => { await h.load(); await h.module(1); await h.module(2); },
    run: async h => {
      await h.step('key:Ctrl+1', 'Coding: every agent session on your PC', () => h.key('1', { ctrl: true }), 2600);
      await h.step('', 'The dots move while an agent works', async () => {}, 2600);
    } },
  { id: '19', slug: 'coding-question', chapter: 'Coding',
    setup: async h => { await h.load(); await h.module(1); await h.findRow('Review project'); },
    run: async h => {
      await h.step('down', 'Claude Code has a question', () => h.input('down'), 900);
      await h.step('tap', 'Tap to read it', () => h.input('click'), 2600);
      await h.step('tap', 'Tap for the options', () => h.input('click'), 1600);
      for (const n of [2, 3, 4]) await h.step('down', `Swipe: option ${n}`, () => h.input('down'), 800);
      await h.step('up', 'Back to option 1', async () => { for (let i = 0; i < 3; i++) await h.input('up', 160); }, 900);
      await h.step('tap', 'Tap to choose it', () => h.input('click'), 2000);
      await h.step('tap', 'Tap again to answer (demo)', () => h.input('click'), 2200);
    } },
  { id: '20', slug: 'coding-diff', chapter: 'Coding',
    // Terminus 6x12 (monospace): the diagram's box lines are drawn for a fixed cell, as in the store pictures.
    setup: async h => { await h.load({ 'reader-text': 'terminus' }); await h.module(1); await h.findRow('Retry the sync'); },
    run: async h => {
      await h.step('tap', 'A diff and its test run', () => h.input('click'), 2800);
      await h.step('double', 'Double tap goes back', () => h.input('double_click'), 1000);
      await h.step('down', 'Swipe to the next session', () => h.input('down'), 800);
      await h.step('tap', 'Diagrams and tables stay aligned', () => h.input('click'), 3400);
    } },
  { id: '21', slug: 'coding-voice', chapter: 'Coding', transcript: 'coding-reply',
    setup: async h => { await h.load(); await h.module(1); await h.findRow('Simplify'); await h.silent('click'); },
    run: async h => {
      await h.step('talk', 'Hold to talk', () => h.input('long_press'), 2600);
      await h.step('release', 'Whisper transcribes it on your PC', () => h.input('long_press_release'), 3200);
      await h.step('tap', 'Tap to send, double tap to cancel', () => h.input('click'), 2400);
    } },
  { id: '22', slug: 'messaging-chats', chapter: 'Messaging', note: 'Invented chats.',
    setup: async h => { await h.load(); await h.module(3); await h.module(1); },
    run: async h => { await h.step('key:Ctrl+3', 'Messaging: your chats through Beeper Desktop', () => h.key('3', { ctrl: true }), 3400); } },
  { id: '23', slug: 'messaging-voice-message', chapter: 'Messaging', note: 'Invented chats.',
    setup: async h => { await h.load(); await h.module(3); await h.findRow('Jo'); },
    run: async h => {
      await h.step('tap', 'A voice message from a friend', () => h.input('click'), 2400);
      await h.step('tap', 'Tap: transcribed on your PC', () => h.input('click'), 4000);
    } },
  { id: '24', slug: 'messaging-translate', chapter: 'Messaging', note: 'Invented chats.',
    setup: async h => { await h.load(); await h.module(3); await h.findRow('Jo'); },
    run: async h => {
      await h.step('down', 'Swipe to the chat', () => h.input('down'), 900);
      await h.step('tap', 'Chinese, with English line by line', () => h.input('click'), 3800);
    } },
  { id: '25', slug: 'messaging-voice-reply', chapter: 'Messaging', note: 'Invented chats.', transcript: 'jo-reply',
    setup: async h => { await h.load(); await h.module(3); await h.findRow('Jo'); await h.silent('click'); },
    run: async h => {
      await h.step('talk', 'Hold to record a reply', () => h.input('long_press'), 2400);
      await h.step('release', 'Release: review it', () => h.input('long_press_release'), 3200);
      await h.step('tap', 'Tap to send (demo: nothing is sent)', () => h.input('click'), 2200);
    } },
  { id: '26', slug: 'messaging-picture', chapter: 'Messaging', note: 'Invented picture.',
    setup: async h => { await h.load(); await h.module(3); await h.findRow('Reading group'); await h.silent('click'); },
    run: async h => {
      await h.step('tap', 'Tap: the picture on the glasses', () => h.input('click'), 2600);
      await h.step('tap', 'Tap: Zoom', () => h.input('click'), 2200);
      await h.step('tap', 'Tap: AI Readout from a local vision model', () => h.input('click'), 3000);
      await h.step('tap', 'Tap: AI Labels, the words on the picture', () => h.input('click'), 3000);
    } },
  { id: '27', slug: 'ai-engines', chapter: 'AI Chat',
    setup: async h => { await h.load(); await h.module(5); await h.module(1); },
    run: async h => {
      await h.step('key:Ctrl+5', 'AI Chat', () => h.key('5', { ctrl: true }), 1800);
      await h.step('key:Ctrl+N', 'A new chat: a local model or a cloud engine', () => h.key('n', { ctrl: true }), 3000);
    } },
  { id: '28', slug: 'ai-chats', chapter: 'AI Chat',
    setup: async h => { await h.load(); await h.module(5); await h.findRow('Concerts'); },
    run: async h => {
      await h.step('down', 'Ask AI in any module: the chat lands here', () => h.input('down'), 1600);
      await h.step('tap', 'A chat about a Reader article', () => h.input('click'), 3000);
    } },
  // The phone: no key in the setup, so the keyboard button shows red (keys not arriving) until the last step's key.
  { id: '29', slug: 'phone', chapter: 'Phone', phone: true,
    setup: async h => { await h.load(); await h.phoneTap('#module-switch > button[data-module="coding"]', false); await h.phoneTop(); },
    run: async h => {
      await h.step('phone', 'The phone: a live copy of the glasses', () => h.phoneTap('#module-switch > button[data-module="coding"]'), 2600);
      await h.step('phone', 'The Reader card', () => h.phoneTap('#module-switch > button[data-module="reader"]'), 2600);
      await h.step('phone', 'Recent AI chats', () => h.phoneTap('#module-switch > button[data-module="ai"]'), 2600);
      await h.step('phone', 'Settings, folded', () => h.phoneTap('#tab-settings'), 2600);
      await h.step('', 'Red keyboard button: no keys arriving', async () => { await h.phoneTop(); }, 2400);
      await h.step('key:j', 'A key arrives: it turns green', () => h.key('j'), 2600);
    } },
  { id: '30', slug: 'outro', chapter: 'HUD Desk', card: 'outro', caption: 'Find HUD Desk on Even Hub', stillMs: 4500 },
];

// The short (9:16): parts of the tour's recordings, by scene and step (from/to: step indexes, inclusive), own captions.
const shortScenes = [
  { id: 'S1', scene: '12', from: 0, to: 1, caption: 'Read the news on your G2 glasses' },
  { id: 'S2', scene: '06', stills: [1, 2], caption: 'Share any article from your phone' },
  { id: 'S3', scene: '08', caption: 'It lands in the Reader' },
  { id: 'S4', scene: '13', caption: 'Your papers, full articles' },
  { id: 'S5', scene: '14', caption: 'Page by page' },
  { id: 'S6', scene: '10', from: 2, caption: 'Ask AI, answered on your PC' },
  { id: 'S7', scene: '19', from: 1, caption: 'Answer Claude Code from your glasses' },
  { id: 'S8', scene: '30', caption: 'eugene8080.github.io/hud-desk' },
];

// ---- Recording ------------------------------------------------------------------------------------------------------
async function connect() {
  const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
  const page = targets.find(target => target.type === 'page' && target.url.startsWith(FIXTURE));
  if (!page) throw new Error(`No app page from ${FIXTURE} in the simulator WebView (CDP ${CDP_PORT}).`);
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

const KEYS = { Enter: ['Enter', 13], Escape: ['Escape', 27], '/': ['Slash', 191], '?': ['Slash', 191], Backspace: ['Backspace', 8], ' ': ['Space', 32],
  ',': ['Comma', 188], '.': ['Period', 190], '!': ['Digit1', 49], "'": ['Quote', 222], ArrowDown: ['ArrowDown', 40], ArrowUp: ['ArrowUp', 38] };
// A scene's hold-to-talk transcript: a cached Whisper transcript's id (video-voice-<id>.json), or a function that returns
// the text (the lifestyle store scene's question comes from video-yogurt-answer.json).
const transcriptOf = scene => typeof scene.transcript === 'function' ? scene.transcript()
  : JSON.parse(readFileSync(join(root, '.local', 'store-assets', `video-voice-${scene.transcript}.json`), 'utf8')).transcript;
async function recordScene(scene, page, captureRoot = join(OUT, 'capture')) {
  const dir = join(captureRoot, scene.id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const { cdp } = page;
  const evaluate = async expression => {
    const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  const input = async (action, pause = 450) => {
    const response = await fetch(`${SIM}/api/input`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action }) });
    if (!response.ok) throw new Error(`${action}: ${response.status}`);
    await wait(pause);
  };
  // Keys go in as real key events of the page (CDP), the way a paired Bluetooth keyboard reaches the WebView.
  const key = async (name, { ctrl = false, shift = false } = {}) => {
    const modifiers = (ctrl ? 2 : 0) | (shift || name === '?' || name === '!' ? 8 : 0);
    const [code, vk] = KEYS[name] ?? (/^[a-z]$/i.test(name) ? [`Key${name.toUpperCase()}`, name.toUpperCase().charCodeAt(0)]
      : /^\d$/.test(name) ? [`Digit${name}`, name.charCodeAt(0)] : ['', 0]);
    const printable = name.length === 1 && !ctrl;
    await cdp('Input.dispatchKeyEvent', { type: printable ? 'keyDown' : 'rawKeyDown', key: name, code, windowsVirtualKeyCode: vk, modifiers,
      ...(printable && { text: name, unmodifiedText: name }) });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: vk, modifiers });
    await wait(140);
  };
  // Wait until the glasses frame has not changed for quietMs (at most 8 s): the app has finished drawing.
  const settle = async (quietMs = 700) => {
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
  // Typing: one key event per character at about 9 a second; each character is an event, so the video shows its key cap.
  const type = async text => { for (const ch of text) { events.push({ t: now(), key: ch === ' ' ? 'Space' : ch }); await key(ch); } };
  const h = {
    // code: the pairing code ('demo' = Demo mode; the lifestyle plane scene uses a non-demo code, since Demo mode keeps no
    // phone copy). query: more URL parameters for the fixture ('&offline=1': the PC cannot be reached).
    async load(extra = {}, { code = 'demo', query = '' } = {}) {
      // The simulator keeps its long-press menu open across page loads: a double tap closes one (and anything else it
      // does is undone by the load).
      await input('double_click', 500);
      const prefs = Object.entries({ ...PREFS, ...extra }).map(([k, v]) => `${k}:${v}`).join(',');
      await cdp('Page.navigate', { url: `${FIXTURE}/?code=${encodeURIComponent(code)}&lang=en&prefs=${prefs}${query}` });
      await wait(3500);
      await settle(900);
      if (scene.transcript) {
        await evaluate(`(window.__video = window.__video || {}).transcript = ${JSON.stringify(transcriptOf(scene))}, true`);
      }
    },
    // Empties the phone copy (the app's IndexedDB 'hud-desk-offline'), so a recording shows only what its setup opened. The
    // fixture's JSON page has the app's origin and no app holding the database open, so the delete is not blocked.
    async clearPhoneCopy() {
      await input('double_click', 400);
      await cdp('Page.navigate', { url: `${FIXTURE}/__store/mode` });
      await wait(1200);
      const result = await evaluate(`new Promise(resolve => { const q = indexedDB.deleteDatabase('hud-desk-offline');
        q.onsuccess = () => resolve('deleted'); q.onerror = () => resolve('error'); q.onblocked = () => resolve('blocked'); })`);
      if (result !== 'deleted') throw new Error(`phone copy not cleared: ${result}`);
    },
    // Enter a module the way the keyboard does (silent). The Reader can show 'Reader unavailable' on the first entry after
    // a load (docs/website.md), so it is entered twice.
    // The app opens on the module it showed last (kept in its storage), and a module's first entry after a load can show
    // 'unavailable' (docs/website.md): enter it, leave it, enter it again.
    async module(n) {
      const other = n === 1 ? 2 : 1;
      for (const digit of [n, other, n]) { await key(String(digit), { ctrl: true }); await wait(500); await settle(); }
      await wait(1200);
      await settle();
    },
    // Put a module list's cursor on the first row that contains text: Ctrl+F, the text, Esc (app/src/main.ts list find).
    async findRow(text) {
      await settle();
      await key('f', { ctrl: true });
      for (const ch of text) await key(ch);
      await wait(400);
      await key('Escape');
      await wait(300);
      await settle();
    },
    // Silent inputs wait for a still frame first: an input sent while a list is still drawing is lost.
    async silent(action, times = 1) { await settle(); for (let i = 0; i < times; i++) await input(action, 380); await settle(); },
    input, key, type,
    idle: ms => wait(ms),
    // keep: seconds of clip time this step keeps after its input (video-compose.py Retime), when the default (from the
    // caption's length) is not enough, e.g. time to read an answer.
    async step(badge, caption, action, hold = 1500, keep = undefined) {
      events.push({ t: now(), badge, caption, ...(keep !== undefined && { keep }) });
      await action();
      await wait(hold);
    },
    // Wait until this many ms of recording time (from t0). Used to land cafe gestures on the POV clip's clock.
    async until(ms) {
      const left = ms - now();
      if (left > 0) await wait(left);
    },
    // A retime mark with no badge: the following gap keeps up to `keep` seconds (cafe realtime pacing).
    pace(keep = 30) { events.push({ t: now(), keep }); },
    // The long-press menu's Contents row (id 1180 in app/src/main.ts): swipes down to it, one row at a time.
    async contentsItem() {
      // Reader menu rows for a document: Font, Background, Extra dimming, Contents, ... (the swipe count is checked in the video).
      for (let i = 0; i < 3; i++) await input('down', 200);
    },
    async phoneTop() { await evaluate('window.scrollTo(0, 0), true'); },
    async phoneTap(selector, record = true) {
      const box = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null;
        el.scrollIntoView({ block: 'nearest' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      if (!box) throw new Error(`phone: no ${selector}`);
      if (record) events.push({ t: now(), touch: box });
      await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x, y: box.y }] });
      await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await wait(300);
    },
  };
  log(`${scene.id} ${scene.slug}: setup`);
  await scene.setup(h);
  await settle();
  // Recording: the glasses framebuffer as fast as the simulator answers (about 8 ms a frame), kept only when it changes;
  // the phone WebView as its screencast frames (sent when the page changes).
  const frames = [];
  const phone = [];
  let stop = false;
  let last = '';
  let count = 0;
  const poll = (async () => {
    while (!stop) {
      const started = Date.now();
      const bytes = Buffer.from(await (await fetch(`${SIM}/api/screenshot/glasses`)).arrayBuffer());
      const hash = createHash('sha1').update(bytes).digest('hex');
      if (hash !== last) {
        last = hash;
        const file = `g${String(count++).padStart(5, '0')}.png`;
        writeFileSync(join(dir, file), bytes);
        frames.push({ t: started - t0.at, file });
      }
      await wait(Math.max(0, 33 - (Date.now() - started)));
    }
  })();
  if (scene.phone) {
    page.on('Page.screencastFrame', params => {
      const file = `p${String(phone.length).padStart(5, '0')}.png`;
      writeFileSync(join(dir, file), Buffer.from(params.data, 'base64'));
      phone.push({ t: Date.now() - t0.at, file });
      void cdp('Page.screencastFrameAck', { sessionId: params.sessionId }).catch(() => {});
    });
    await cdp('Page.startScreencast', { format: 'png', maxWidth: 720, maxHeight: 1520, everyNthFrame: 1 });
  }
  t0.at = Date.now();
  await wait(700); // a still lead-in before the first input
  log(`${scene.id} ${scene.slug}: recording`);
  await scene.run(h);
  stop = true;
  await poll;
  if (scene.phone) await cdp('Page.stopScreencast');
  const end = now();
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ id: scene.id, slug: scene.slug, recordedAt: new Date().toISOString(), end, frames, phone, events }, null, 1));
  log(`${scene.id} ${scene.slug}: ${(end / 1000).toFixed(1)} s, ${frames.length} glasses frames, ${phone.length} phone frames, ${events.length} events`);
}

async function capture(list, captureRoot = join(OUT, 'capture'), { lifestyle = false } = {}) {
  for (const path of ['/api/ping']) {
    const response = await fetch(SIM + path).catch(() => null);
    if (!response?.ok) throw new Error(`The simulator's automation API is not on ${SIM}.`);
  }
  if (lifestyle) {
    // The lifestyle scenes need the fixture's lifestyle data (Sam's chat, the checked yogurt answer) and the book.
    const mode = await (await fetch(`${FIXTURE}/__store/mode`).catch(() => null))?.json().catch(() => null);
    if (!mode?.lifestyle) throw new Error(`Start the fixture with $env:STORE_VIDEO='1'; $env:STORE_LIFESTYLE='1' (got ${JSON.stringify(mode)}).`);
    if (!mode.yogurt || !mode.book) throw new Error('Run node scripts/video-assets.mjs --lifestyle, then restart the fixture: the yogurt answer or the book is missing.');
  }
  const page = await connect();
  await page.cdp('Page.enable');
  await page.cdp('Page.bringToFront');
  // The phone page at 360 CSS px, 2x, dark, touch: the same as the website's phone pictures (scripts/site-capture-1232.mjs).
  await page.cdp('Emulation.setDeviceMetricsOverride', { width: 360, height: 760, deviceScaleFactor: 2, mobile: true });
  await page.cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await page.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  try {
    for (const scene of list.filter(s => s.run)) await recordScene(scene, page, captureRoot);
  } finally { page.close(); }
}

// ---- Building ----------------------------------------------------------------------------------------------------------
function compose(ids, { short = true } = {}) {
  const plan = { root, out: OUT, ffmpeg: ffmpegPath(), version: VERSION,
    scenes: scenes.map(({ setup, run, ...rest }) => rest), shortScenes, only: ids, short };
  const planFile = join(OUT, 'plan.json');
  mkdirSync(OUT, { recursive: true });
  writeFileSync(planFile, JSON.stringify(plan, null, 1));
  const result = spawnSync('python', [join(root, 'scripts', 'video-compose.py'), planFile], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error('video-compose.py failed');
}

// ---- Lifestyle video (Eugene, 2026-12-08; docs/video/storyboard-lifestyle.md) ----------------------------------------
// Four situations. Each: an AI-made wide shot of a person wearing smart glasses (Eugene's Higgsfield clips,
// docs/video/lifestyle-shots.md), then the real glasses display recorded here over an AI-made first-person clip. One
// caption per situation (no step captions, no narration); the gesture and key badges show each input.
const LIFESTYLE_DIR = process.env.VIDEO_LIFESTYLE_DIR || join(mainCheckout(), '.local', 'video', 'lifestyle');
// A non-demo pairing code with an invented address (the fixture answers every call itself; nothing is reached): Demo mode
// keeps no phone copy, and the plane scene reads the phone copy.
const LIFESTYLE_CODE = 'eho3.aHR0cHM6Ly95b3VyLXBjLmV4YW1wbGUudHMubmV0Ojg0NDM.lifestyle-video';
const yogurtQuestion = () => {
  const cached = JSON.parse(readFileSync(join(root, '.local', 'store-assets', 'video-yogurt-answer.json'), 'utf8'));
  if (!cached.check?.ok || typeof cached.question !== 'string') throw new Error('No checked yogurt answer: node scripts/video-assets.mjs --lifestyle');
  return cached.question;
};
// panel: the floating display on the situation's wide shot (video-compose.py LifestyleCut.wide). It plays this recording
// from step `step` (0 = the first input), `lead` seconds earlier, on the POV shot's paced clock. By default it floats in the
// upper-right third, 35 % wide, and the 9:16 cut is centred at 36 % of the width: the layout the prompts ask for (head in the
// left third, looking right). fit: positions tuned by eye for ONE picture, used only while the wide shot is that exact file
// (name and the first 12 hex digits of its SHA-1): x, y, w (16:9 left edge, top, width; shares of the frame), side ('left'
// mirrors it), cropX (9:16 centre, share of the source width), backing (a number forces the dark backing, 0 = none; else it
// is decided from the picture). A redo or Eugene's clip gets the default (the build logs it; check out/report.json). Tuned
// 2026-12-08 for his stills: plane head right of centre looking right (panel over the aisle, clear of his face), couch head
// left looking up-right, store head left-centre looking right; the final cafe still (head left, looking right) needs none.
// All panels sit on the side he faces. still: a wide shot's still by file name (used after an exact wide-N-<slug> clip).
// The 9:16 cuts' view of the POV clip (a 9:16 crop is 32 % of a 16:9 clip's width; a centred one hid the cafe's phone
// swipe and the plane's finger, Eugene 2026-12-10). Measured on his clips with Eyes:
// - povSpan [x0, x1]: that part of the clip's width across the whole frame, as a band at the bottom, black above it
//   (Eugene, 2026-12-10: "i want to see the whole keyboard and the phone"; "both feet, the tv and the left hand";
//   "leave a bit of black space at the top"). Cafe [0.24, 0.86]: both hands, the whole keyboard (43-64 %), the phone
//   (67-77 %), the tap at 3.5 s and the swipe 4.8-5.2 s; band 980 px. Plane [0.06, 0.77]: the window, the TV (47-63 %),
//   both knees (42-73 %) and the left hand on the armrest (18-38 %; the finger 2.25-2.75 s and 3.0-3.5 s); band 856 px.
// - povCropX: a 9:16 crop centred there instead (share of the width): store 0.42 (the whole cup at 30-45 %); couch none
//   (ceiling and lamp, no hands).
// short: the vertical Short's lengths (Eugene, 2026-12-10: 59 s or less; YouTube blocks worldwide a Short over one minute
// that has a Content ID claim of any type). wide and pov are seconds, rounded up to whole 16-frame blocks (0.533 s); a POV
// keeps its usual pacing up to its cut, so the narration's places inside each shot are the 9:16 cut's. until: the POV
// ends just before that step (counted as `panel.step`: 0 = the first input). With SHORT_END and 0.3 s crossfades the
// Short is 4.8 + 7.467 + 4.267 + 8.533 + 4.267 + 9.6 + 4.267 + 13.333 + 4.267 - 8 x 0.3 = 58.4 s
// (docs/video/storyboard-lifestyle.md 'The Short'); video-compose.py refuses a Short over 59 s.
const SHORT_END = 4.25;
const lifestyleScenes = [
  // Cafe POV synced to Eugene's tap+swipe clip (pov-1-cafe.mp4, ~10 s; measured on source-720p/pov-1-cafe.mp4):
  // typing until ~3.2 s, tap contact ~3.50 s, swipe right-to-left ~5.10-5.35 s (page turn at 5.20 s). The clip plays
  // once (once+realtime); a longer shot holds its last frame. Phone glasses-preview: tap does nothing; swipe left turns
  // the page (Coding opens via openReader -> flipReader). CAFE_PHONE is the one switch for those HUD responses.
  { id: 'L1', n: 1, slug: 'cafe', name: 'At the cafe', caption: 'At the cafe: code with any Bluetooth keyboard',
    // still: Eugene's final cafe still, used by this name (2026-12-08); head in the left third looking right, so the panel
    // takes the default place (upper right, in front of his gaze).
    still: 'still-1-cafe_v2.jpeg', panel: { step: 0, lead: 0.4 }, once: true, realtime: true, povSpan: [0.24, 0.86],
    // Short: the first wide keeps 4.8 s (the opening line, the icon and the AI line); the POV ends 2.3 s after the swipe.
    short: { wide: 4.8, pov: 7.45 },
    setup: async h => {
      await h.load();
      await h.module(1);
      await h.findRow('Nightly sync');
      await h.silent('click');
      await h.idle(2200);
      // openAtResponse can leave the cursor on a later page; go to Pg1 so the swipe's turn is visible.
      for (let i = 0; i < 6; i++) await h.silent('up');
    },
    run: async h => {
      // Phone glasses-preview gestures (one place to flip). Coding preview: tap no-op; swipe pages.
      const CAFE_PHONE = { tap: false, swipePage: true };
      const TAP_MS = 3500;    // contact peak ~3.50 s (720p measure)
      const SWIPE_MS = 5200;  // page turn lands on the swipe (~5.20 s; swipe motion 5.10-5.35)
      const END_MS = 10000;   // match the ~10.03 s clip; hold last frame if the shot rounds longer
      // Lead-in is already 0.7 s before run. Type while his hands are on the keyboard (~ to 3.2 s).
      await h.step('key:r', '', () => h.key('r'), 120, 0.3);
      await h.step('type', '', () => h.type('retry tests.'), 40, 0.3);
      await h.key('Escape'); // leave the reply draft (Escape restores openAtResponse on the last page)
      // Back to Pg1 so the swipe's turn Pg1/3 -> Pg2/3 is visible (must finish before SWIPE_MS).
      for (let i = 0; i < 6; i++) await h.input('up', 180);
      h.pace(30);
      if (CAFE_PHONE.tap) {
        await h.until(TAP_MS);
        await h.step('tap', '', () => h.input('click'), 200, 0.4);
        h.pace(30);
      }
      await h.until(SWIPE_MS);
      if (CAFE_PHONE.swipePage) {
        // Ring down = next page on a Coding reader (same page turn as a left swipe on the phone preview).
        await h.step('swipe', '', () => h.input('down'), 300, (END_MS - SWIPE_MS) / 1000);
      } else {
        h.pace(30);
      }
      await h.until(END_MS);
    } },
  // Plane: the phone's copy with the PC out of reach (airplane mode). Setup, online: open the 1897 article and the book
  // once, so the phone keeps both; then the page loads again with the PC unreachable and the Reader lists 'On phone'.
  { id: 'L2', n: 2, slug: 'plane', name: 'On the plane', caption: 'On the plane: your articles and books, offline',
    panel: { step: 0, lead: 0.3, fit: { source: 'wide-2-plane.mp4', sha1: '8291ef16d498', x: 0.665, y: 0.07, w: 0.31, cropX: 0.66 } },
    povSpan: [0.06, 0.77],
    note: 'Public domain: The Sun (New York), 1897; The Adventures of Sherlock Holmes.',
    // Short: the article, its page turn, back, the book opens on its printed contents; it ends before the hold (step 5),
    // so the Contents menu and the chapter are only in the 16:9 and 9:16 cuts.
    short: { wide: 4.25, pov: 8.5, until: 5 },
    setup: async h => {
      await h.clearPhoneCopy();
      await h.load({}, { code: LIFESTYLE_CODE });
      await h.module(4);
      await h.findRow('Santa');
      await h.silent('click');
      await h.idle(2500);
      await h.silent('double_click');
      await h.load({ 'reader-tab': 'pc' }, { code: LIFESTYLE_CODE });
      await h.module(4);
      await h.findRow('Documents');
      await h.silent('click');
      await h.silent('down');
      await h.silent('down');
      await h.silent('click');
      await h.idle(3000);
      // The book opens at its start, Project Gutenberg's licence header (coordinator review, 2026-12-08: not in the video).
      // Online, its Contents jump once to 'I. A SCANDAL IN BOHEMIA' (title row, Contents, then the story: two swipes), so
      // the phone keeps that place and the book opens offline on its printed contents with the first story's heading.
      await h.input('context_menu', 1100);
      await h.contentsItem();
      await h.silent('click');
      await h.idle(1500);
      await h.silent('down', 2);
      await h.silent('click');
      await h.idle(2500);
      await h.silent('double_click');
      await h.load({}, { code: LIFESTYLE_CODE, query: '&offline=1' });
      // The offline list opens with the cursor on its module row: two swipes put it on the article (row 0 module, 1 tabs).
      await h.silent('down', 2);
    },
    run: async h => {
      await h.step('tap', '', () => h.input('click'), 2400, 2.0);
      await h.step('down', '', () => h.input('down'), 1800, 1.6);
      await h.step('double', '', () => h.input('double_click'), 1200, 1.0);
      await h.step('down', '', () => h.input('down'), 800, 0.8);
      await h.step('tap', '', () => h.input('click'), 2200, 1.6);
      await h.step('hold', '', async () => { await h.input('context_menu', 1100); await h.contentsItem(); }, 900, 1.6);
      await h.step('tap', '', () => h.input('click'), 2000, 1.4);
      // The contents open with the cursor on the story the book is at ('I. A SCANDAL IN BOHEMIA'): one swipe to its part
      // 'I.', and a tap opens the chapter's first page ('To Sherlock Holmes she is always the woman.').
      await h.step('down', '', () => h.input('down'), 900, 1.2);
      await h.step('tap', '', () => h.input('click'), 2600, 2.8);
    } },
  // Couch: Sam's chat (invented, STORE_LIFESTYLE=1), a voice reply: hold to talk, release to review Whisper's text, tap to
  // send (the fixture sends nothing).
  { id: 'L3', n: 3, slug: 'couch', name: 'On the couch', caption: 'On the couch: chats and voice replies', transcript: 'sam-reply',
    panel: { step: 0, lead: 0.4, fit: { source: 'wide-3-couch.mp4', sha1: 'ca3a215b31eb', cropX: 0.355 } },
    short: { wide: 4.25 },  // the POV as in the 9:16 cut (9.6 s): chat, hold, Whisper's text, sent
    setup: async h => { await h.load(); await h.module(3); await h.findRow('Sam'); },
    run: async h => {
      await h.step('tap', '', () => h.input('click'), 2400, 2.2);
      await h.step('talk', '', () => h.input('long_press'), 2200, 1.8);
      await h.step('release', '', () => h.input('long_press_release'), 3000, 2.6);
      await h.step('tap', '', () => h.input('click'), 2200, 1.8);
    } },
  // Store: AI Chat by voice. New chat, the local model (Ollama), hold to ask, release to review, tap to send; the answer is
  // the local model's real answer to that question (video-yogurt-answer.json, checked for plausible figures).
  // Its wide shot's panel starts at the send (step 4): 'Tap to send', Thinking, then the answer appears.
  { id: 'L4', n: 4, slug: 'store', name: 'At the store', caption: 'At the store: ask AI by voice', transcript: yogurtQuestion,
    panel: { step: 4, lead: 1.0, fit: { source: 'wide-4-store.mp4', sha1: 'acb4054ea1ed', x: 0.60, y: 0.06, cropX: 0.495 } },
    povCropX: 0.42,
    // Short: the POV loses 0.5 s of the answer's hold; the answer stays 3.6 s on screen (it appears 9.7 s in).
    short: { wide: 4.25, pov: 13.3 },
    // The list opens with the cursor on its module row; one swipe puts it on 'New chat'.
    setup: async h => { await h.load(); await h.module(5); await h.silent('down'); },
    run: async h => {
      await h.step('tap', '', () => h.input('click'), 1800, 1.3);
      await h.step('tap', '', () => h.input('click'), 2000, 1.4);
      await h.step('talk', '', () => h.input('long_press'), 2600, 1.8);
      await h.step('release', '', () => h.input('long_press_release'), 3200, 2.8);
      await h.step('tap', '', () => h.input('click'), 7000, 1.8);
      await h.step('', '', async () => {}, 4000, 5.0);
    } },
];

// cuts: which cuts to build and join (video-compose.py LS_CUTS); null = all three.
const LIFESTYLE_CUTS = { '16x9': '16x9', '9x16': '9x16', short: '9x16-short', '9x16-short': '9x16-short' };
function composeLifestyle(ids, cuts = null) {
  // The placeholder scene behind the glasses until Eugene's clips arrive: the tour's conference-room clip.
  const backgrounds = [join(OUT, 'background'), join(mainCheckout(), '.local', 'video', 'background')];
  const placeholder = backgrounds.flatMap(folder => {
    try { return readdirSync(folder).filter(name => /\.(mp4|mov)$/i.test(name)).sort().map(name => join(folder, name)); } catch { return []; }
  })[0] ?? null;
  const plan = { mode: 'lifestyle', root, ffmpeg: ffmpegPath(), version: VERSION, dir: LIFESTYLE_DIR, out: join(LIFESTYLE_DIR, 'out'),
    placeholder, only: ids, cuts, shortEnd: SHORT_END,
    scenes: lifestyleScenes.map(({ setup, run, transcript, ...rest }) => rest),
    end: { title: 'HUD Desk', sub: 'for Even Realities G2', url: 'eugene8080.github.io/hud-desk' },
    aiLine: 'Scenes made with AI. The glasses display is the real app.',
    // The HUD Desk icon from Even Hub: end card and the first shot only (video-compose.py LS_LOGO_*).
    logo: join(root, 'store', 'icon', 'hud-desk-icon.png') };
  mkdirSync(plan.out, { recursive: true });
  const planFile = join(plan.out, 'plan.json');
  writeFileSync(planFile, JSON.stringify(plan, null, 1));
  const result = spawnSync('python', [join(root, 'scripts', 'video-compose.py'), planFile], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error('video-compose.py failed');
}

const argv = process.argv.slice(2);
const flag = name => argv.includes(name);
const sceneArg = argv.includes('--scene') ? argv[argv.indexOf('--scene') + 1] : null;
if (flag('--lifestyle')) {
  const ids = sceneArg ? sceneArg.split(',').map(s => s.trim().toUpperCase()) : lifestyleScenes.map(s => s.id);
  for (const id of ids) if (!lifestyleScenes.some(s => s.id === id)) throw new Error(`No lifestyle scene ${id} (L1-L4).`);
  // --cut 16x9,9x16,short: only these cuts (default all three); e.g. --cut short builds and joins the Short alone.
  const cutArg = argv.includes('--cut') ? argv[argv.indexOf('--cut') + 1] : null;
  const cuts = cutArg ? [...new Set(cutArg.split(',').map(s => {
    const cut = LIFESTYLE_CUTS[s.trim().toLowerCase()];
    if (!cut) throw new Error(`No lifestyle cut '${s}' (16x9, 9x16, short).`);
    return cut;
  }))] : null;
  if (flag('--capture')) await capture(lifestyleScenes.filter(s => ids.includes(s.id)), join(LIFESTYLE_DIR, 'capture'), { lifestyle: true });
  // --join: only join the order.txt lists again. Otherwise build the asked scenes' clips (every shot of a situation, and
  // the end card when all are built), then join.
  if (!flag('--no-compose')) composeLifestyle(flag('--join') ? [] : ids, cuts);
} else {
  const ids = sceneArg ? sceneArg.split(',').map(s => s.trim().padStart(2, '0')) : scenes.map(s => s.id);
  for (const id of ids) if (!scenes.some(s => s.id === id)) throw new Error(`No scene ${id}.`);
  // No flag: record and build everything. --capture: record only (with --scene: record those, then build them).
  // --compose or --scene: build from the recordings. --join: join the clips that exist.
  const capturing = argv.length === 0 || flag('--capture');
  const composing = !flag('--no-compose') && (argv.length === 0 || flag('--compose') || !!sceneArg);
  if (flag('--join')) compose([]);
  else {
    if (capturing) await capture(scenes.filter(s => ids.includes(s.id)));
    if (composing) compose(ids);
  }
}
