// Capture all live G2 simulator (576x288 RGBA) and phone WebView (3x DPR 1080x2280) scenes for the
// HUD Desk Reader tour & 9:16 Short from tag v1.0.300 (docs/video/storyboard-reader.md).
//
// Prerequisites (running in named Orca terminal tabs):
//   Reader Video Fixture:       $env:STORE_PREVIEW_PORT='8795'; node scripts/video-reader-fixture.mjs
//   Reader Video G2 Simulator:  WEBVIEW2_USER_DATA_FOLDER=... --remote-debugging-port=9345 --automation-port 9945
//
// Usage:
//   node scripts/capture-reader-video.mjs                 record all live scenes (R01, R04-R16)
//   node scripts/capture-reader-video.mjs --scene R10,R11 record selected scenes only
import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const root = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(root, '.local', 'video', 'reader');
const SIM = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9945}`;
const CDP_PORT = process.env.ORCA_GLASS_CDP_PORT || 9345;
const FIXTURE = `http://127.0.0.1:${process.env.STORE_PREVIEW_PORT || 8795}`;
const VERSION = '1.0.300';
const SYNTH_CODE = 'eho3.aHR0cHM6Ly95b3VyLXBjLmV4YW1wbGUudHMubmV0Ojg0NDM.video300';

const BASE_PREFS = {
  'list-text': 'blex14',
  'reader-text': 'blex14',
  'reader-font': 'blex14',
  'reader-turn-bg': 'bar',
  'reader-halo': 'off',
  'reader-ink': 'none',
  'hud-start': 'off',
  'reader-tab': 'saved',
};

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const log = line => console.log(`[capture-reader] ${line}`);

const KEYS = {
  Enter: ['Enter', 13], Escape: ['Escape', 27], '/': ['Slash', 191], '?': ['Slash', 191],
  Backspace: ['Backspace', 8], ' ': ['Space', 32], ',': ['Comma', 188], '.': ['Period', 190],
  '!': ['Digit1', 49], "'": ['Quote', 222], '-': ['Minus', 189], ':': ['Semicolon', 186],
  ArrowDown: ['ArrowDown', 40], ArrowUp: ['ArrowUp', 38],
};

async function connect() {
  const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
  const page = targets.find(t => t.type === 'page' && t.url.startsWith(FIXTURE));
  if (!page) throw new Error(`No app page from ${FIXTURE} on CDP ${CDP_PORT}. Found: ${targets.map(t => t.url).join(', ')}`);
  const socket = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 256 * 1024 * 1024 });
  await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
  let nextId = 0;
  const pending = new Map();
  socket.on('message', raw => {
    const msg = JSON.parse(String(raw));
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  });
  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, msg => (msg.error ? reject(new Error(`${method}: ${msg.error.message}`)) : resolve(msg.result)));
    socket.send(JSON.stringify({ id, method, params }));
  });
  return { cdp, close: () => socket.close() };
}

// ---- Scene definitions (R01, R04-R16) ------------------------------------------------------------------------------
const scenes = [
  {
    id: 'R01', slug: 'title', chapter: 'Reader',
    setup: async h => {
      await h.load({}, { query: 'converting=1' });
      await h.module(4);
    },
    run: async h => {
      await h.step('', 'The Reader', async () => { await wait(2600); }, 400);
    },
  },
  {
    id: 'R02', slug: 'phone-add-link', chapter: 'Clipping', phone: true,
    setup: async h => {
      await h.load({ 'reader-tab': 'saved' });
      await h.module(4);
      await h.openPhoneModule('reader');
      await h.expandAddLink('https://example.org/harbour/ferry-timetable');
      await wait(450);
    },
    run: async h => {
      await h.step('', 'Any phone: paste the link', async () => {
        await wait(600);
      }, 400);
    },
  },
  {
    id: 'R04', slug: 'clipped', chapter: 'Clipping',
    setup: async h => {
      await h.load();
      await h.module(1);
    },
    run: async h => {
      await h.step('key:Ctrl+4', 'It arrives in Clipped', async () => {
        await h.key('4', { ctrl: true });
        await h.settle(700);
      }, 1800);
    },
  },
  {
    id: 'R05', slug: 'feed', chapter: 'Newspapers', phone: true,
    setup: async h => {
      await h.load({ 'reader-tab': 'news' });
      await h.module(4);
      await h.openPhoneModule('reader');
      await h.expandPhoneSection('Feed');
      await wait(450);
    },
    run: async h => {
      await h.step('down', 'Feed: your papers & Reddit feeds in Blex Mono', async () => {
        await h.input('down', 380); // row 0 [Reader] -> row 1 tab row
        await h.input('down', 550); // row 2 -> Terminal Front Page [Subscribed]
        await h.settle(500);
      }, 1400);
      await h.step('down', 'Paid, free stories, free & Reddit feeds', async () => {
        await h.input('down', 350); // Terminal Opinion
        await h.input('down', 350); // Terminal Explainers
        await h.input('down', 450); // New Yorkshire Times Top Stories [Free stories]
        await h.settle(500);
      }, 1800);
    },
  },
  {
    id: 'R06', slug: 'headlines', chapter: 'Newspapers',
    setup: async h => {
      await h.load({ 'reader-tab': 'news' });
      await h.module(4);
      await h.input('down', 350); // row 0 -> row 1 tab row
      await h.input('down', 380); // row 1 -> row 2 Terminal Front Page
      await h.settle(500);
    },
    run: async h => {
      await h.step('tap', 'A paper’s headlines: / ready, - read', async () => {
        await h.input('click', 750);
        await h.settle(700);
      }, 1800);
      await h.step('down', 'Ready in advance', async () => {
        await h.input('down', 450);
        await h.input('down', 450);
        await h.input('up', 450);
        await h.input('up', 450);
      }, 800);
    },
  },
  {
    id: 'R07', slug: 'article', chapter: 'Newspapers',
    setup: async h => {
      await h.load({ 'reader-tab': 'news' });
      await h.module(4);
      await h.input('down', 350); // row 1 tab row
      await h.input('down', 380); // row 2 Terminal Front Page
      await h.input('click', 750); // Headlines (row 1 = lead story)
      await h.settle(650);
    },
    run: async h => {
      await h.step('tap', 'The full article, fetched ahead', async () => {
        await h.input('click', 750); // Pg 1
        await h.settle(650);
      }, 1500);
      await h.step('down', 'Swipe: page by page', async () => {
        await h.input('down', 750); // Pg 2
        await h.settle(500);
      }, 1400);
      await h.step('down', 'Swipe: page by page', async () => {
        await h.input('down', 750); // Pg 3
        await h.settle(500);
      }, 1400);
    },
  },
  {
    id: 'R08', slug: 'paper-through', chapter: 'Newspapers',
    setup: async h => {
      await h.load({ 'reader-tab': 'news' });
      await h.module(4);
      await h.input('down', 350);
      await h.input('down', 380); // Terminal Front Page
      await h.input('click', 750); // Headlines
      await h.input('click', 750); // story 1 open
      await h.settle(650);
    },
    run: async h => {
      await h.step('double', 'Double tap: back to the headlines', async () => {
        await h.input('double_click', 750);
        await h.settle(600);
      }, 900);
      await h.step('down', 'The next story', async () => {
        await h.input('down', 550);
      }, 500);
      await h.step('tap', 'Read the paper through', async () => {
        await h.input('click', 750); // story 2 open
        await h.settle(600);
      }, 1300);
      await h.step('key:j', 'Or J on a keyboard', async () => {
        await h.key('j'); // next story (story 3)
        await h.settle(650);
      }, 1600);
    },
  },
  {
    id: 'R09', slug: 'book', chapter: 'Books',
    setup: async h => {
      await h.load({ 'reader-tab': 'pc' });
      await h.module(4);
    },
    run: async h => {
      await h.step('tap', 'PC Library · Books -> The Wealth of Nations', async () => {
        await h.input('down', 320); // row 1 tab row
        await h.input('down', 320); // * Recently opened
        await h.input('down', 320); // Books
        await h.input('click', 750); // inside Books (cursor starts on The Wealth of Nations)
        await h.settle(600);
        await h.input('click', 1800); // opens 2.2 MB book (allow pagination to settle)
        await h.settle(900);
      }, 900);
      await h.step('hold', 'Hold, then Contents', async () => {
        await h.input('context_menu', 850);
        await h.pickDocMenu('Contents');
        await h.settle(700);
      }, 1000);
      await h.step('down', 'Chapter I: Of the Division of Labour', async () => {
        // Contents: The Wealth of Nations(0), Introduction(1), Book I(2), Chapter I. Of the Division of Labour(3)
        await h.input('down', 300);
        await h.input('down', 300);
        await h.input('down', 300);
        await h.input('click', 1000); // jumps to Chapter I
        await h.settle(750);
      }, 1000);
      await h.step('down', 'The pin factory', async () => {
        // Swipe down to the pin factory passage ("eighteen distinct operations")
        await h.input('down', 650);
        await h.input('down', 650);
        await h.settle(600);
      }, 1500);
    },
  },
  {
    id: 'R10', slug: 'ask-book', chapter: 'Ask AI',
    setup: async h => {
      await h.load({ 'reader-tab': 'pc' });
      await h.openPcBook('wealth');
      await wait(1200);
      await h.input('context_menu', 800);
      await h.pickDocMenu('Contents');
      await h.settle(650);
      await h.input('down', 280);
      await h.input('down', 280);
      await h.input('down', 280);
      await h.input('click', 1000); // Chapter I
      await h.settle(700);
      await h.input('down', 500);
      await h.input('down', 500);
      await h.settle(750);
    },
    run: async h => {
      await h.step('hold', 'Hold, then Ask AI', async () => {
        await h.input('context_menu', 800);
        await h.pickDocMenu('Ask AI', { hasBack: true });
        await h.settle(650);
      }, 700);
      await h.step('tap', 'Ollama: the model on your PC', async () => {
        await h.input('click', 750); // Ollama (index 0)
        await h.settle(650);
      }, 650);
      await h.step('key:r', 'Type the question', async () => {
        await h.key('r');
        await wait(450);
        await h.typeText('What does Smith say about joint-stock companies and their directors? Answer in about 60 words.', 22);
        await wait(450);
      }, 550);
      await h.step('key:Enter', 'Model finds the passages that matter', async () => {
        await h.key('Enter'); // review
        await wait(650);
        await h.key('Enter'); // send (moving dots -> answer in ~1.8 s)
        await wait(2800);
        await h.settle(800);
      }, 2400);
    },
  },
  {
    id: 'R11', slug: 'ask-report', chapter: 'Ask AI',
    setup: async h => {
      await h.load({ 'reader-tab': 'pc' });
      await h.module(4);
      await h.settle(550);
    },
    run: async h => {
      await h.step('tap', 'Reports -> Monetary Policy Report', async () => {
        await h.input('down', 300); // row 1 tab row
        await h.input('down', 300); // * Recently opened
        await h.input('down', 300); // Books
        await h.input('down', 300); // Reports
        await h.input('click', 650); // inside Reports (cursor starts on Monetary Policy Report)
        await h.settle(550);
        await h.input('click', 900); // opens Monetary Policy Report (Pg 1/77)
        await h.settle(700);
      }, 900);
      await h.step('hold', 'Go to the Summary (page 9)', async () => {
        await h.input('context_menu', 650);
        await h.pickDocMenu('Contents');
        for (let i = 0; i < 5; i++) await h.input('down', 220);
        await h.input('click', 750); // jumps to Summary (PDF page 9)
        await h.settle(650);
      }, 1000);
      await h.step('hold', 'Ask AI on the PDF', async () => {
        await h.input('context_menu', 650);
        await h.pickDocMenu('Ask AI', { hasBack: true });
        await h.input('click', 700); // Ollama
        await h.settle(600);
      }, 650);
      await h.step('key:r', 'Ask how high inflation is', async () => {
        await h.key('r');
        await wait(450);
        await h.typeText('How high is inflation, why, and what is the Fed doing about it? Answer in about 60 words and give the page.', 20);
        await wait(450);
        await h.key('Enter');
        await wait(600);
        await h.key('Enter');
        await wait(2800);
        await h.settle(800);
      }, 2600);
    },
  },
  {
    id: 'R12', slug: 'keep-on-phone', chapter: 'Offline', phone: true,
    setup: async h => {
      await h.load({ 'reader-tab': 'pc' }, { code: SYNTH_CODE });
      await h.clearOfflineDb();
      await h.load({ 'reader-tab': 'pc' }, { code: SYNTH_CODE });
      await h.openPcBook('mpr');
      await h.openPhoneModule('reader');
      await h.scrollPhoneTo('#reader-offline, #reader-panel');
      await wait(1200);
      await h.settle(650);
    },
    run: async h => {
      await h.step('hold', 'Hold, then Keep on phone', async () => {
        await h.input('context_menu', 750);
        await h.pickDocMenu('Keep on phone');
        await h.settle(800);
      }, 2200);
      await wait(8000); // let offlineSync genuinely cache all 12 ahead newspapers (80 ready articles) into IndexedDB for R13
    },
  },
  {
    id: 'R13', slug: 'airplane', chapter: 'Offline', phone: true,
    setup: async h => {
      // Open directly on the OFFLINE Feed tab (full-screen Blex Mono list of all 12 saved newspapers!)
      await h.load({ 'reader-tab': 'news' }, { code: SYNTH_CODE, query: 'offline=1' });
      await h.key('4', { ctrl: true });
      await wait(1600);
      await h.openPhoneModule('reader');
      await h.expandPhoneSection('Feed');
      await wait(600);
      await h.settle(800);
    },
    run: async h => {
      await h.step('', 'No internet, no PC: saved papers on the phone', async () => {
        await wait(1600);
        await h.input('down', 350); // row 0 -> row 1 tab row
        await h.input('down', 450); // row 2 -> Terminal Front Page [10]
        await h.input('down', 450); // row 3 -> Terminal Opinion [8]
        await h.settle(550);
      }, 1400);
      await h.step('tap', 'And your kept PDFs (On phone)', async () => {
        await h.input('up', 350);   // back to Terminal Front Page
        await h.input('up', 350);   // back to row 1 tab row ([Feed {N}] Clipped)
        await h.input('click', 750); // cycles Feed -> Clipped (Monetary Policy Report [PDF|On phone])
        await h.settle(650);
      }, 1600);
    },
  },
  {
    id: 'R14', slug: 'offline-read', chapter: 'Offline',
    setup: async h => {
      // Use Scientifica (5x11, 112 cols) for the Fed PDF so its printed Contents lines fit on one row without wrapping
      await h.load({ 'reader-tab': 'saved', 'reader-text': 'scientifica', 'reader-font': 'scientifica', 'list-text': 'blex14' }, { code: SYNTH_CODE, query: 'offline=1' });
      await h.key('4', { ctrl: true });
      await wait(1400);
      await h.settle(700);
    },
    run: async h => {
      await h.step('tap', 'Open the report offline', async () => {
        await h.input('down', 320); // row 0 -> row 1 tab row
        await h.input('down', 320); // row 2 -> Monetary Policy Report - July 2026 [PDF|On phone]
        await h.input('click', 850);
        await h.settle(700);
      }, 600);
      await h.step('hold', 'Contents still works offline', async () => {
        await h.input('context_menu', 650);
        await h.pickDocMenu('Contents');
        await h.settle(700);
      }, 1600);
      await h.step('tap', 'Jump to Summary & swipe (Scientifica)', async () => {
        // From Contents · Outline (cursor on Monetary Policy Report / Contents), move to Summary & open
        for (let i = 0; i < 5; i++) await h.input('down', 200);
        await h.input('click', 800); // jumps to Summary in Scientifica 5x11
        await h.settle(650);
        await h.input('down', 600); // swipe next page of Summary offline
        await h.settle(550);
      }, 1200);
      await h.step('hold', 'Ask AI waits for your PC', async () => {
        await h.input('context_menu', 650);
        await h.pickDocMenu('Ask AI', { hasBack: true });
        await h.settle(700);
      }, 1800);
    },
  },
  {
    id: 'R15', slug: 'send-chat', chapter: 'Sharing',
    setup: async h => {
      await h.load();
      await h.openPcBook('mpr');
      await h.input('context_menu', 550);
      await h.pickDocMenu('Contents');
      for (let i = 0; i < 5; i++) await h.input('down', 180);
      await h.input('click', 700);
      await h.settle(650);
    },
    run: async h => {
      await h.step('hold', 'Hold, then Send to a chat', async () => {
        await h.input('context_menu', 700);
        await h.pickDocMenu('Send to a chat', { hasBack: true });
        await h.settle(700);
      }, 1000);
      await h.step('tap', 'Pick Jo', async () => {
        await h.findRow('Jo');
        await h.input('click', 750); // Review page
        await h.settle(700);
      }, 1600);
      await h.step('tap', 'Tap to send (demo)', async () => {
        await h.input('click', 1100); // Sent!
        await h.settle(700);
      }, 1600);
    },
  },
  {
    id: 'R16', slug: 'comment', chapter: 'Sharing',
    setup: async h => {
      await h.load({}, { query: 'shared=1' });
      await h.module(3); // Messaging
      await h.findRow('Jo');
      await h.input('click', 750); // Jo's chat with the PDF on top
      await h.settle(700);
    },
    run: async h => {
      await h.step('hold-talk', 'Hold to talk', async () => {
        await h.input('long_press', 1100); // listening
      }, 400);
      await h.step('release', 'Whisper turns your voice into text', async () => {
        await h.input('long_press_release', 1300); // transcribing -> review page with real Whisper text
        await h.settle(750);
      }, 1600);
      await h.step('tap', 'Tap to send (demo)', async () => {
        await h.input('click', 750); // sends comment to Jo's chat
        await h.settle(700);
      }, 1400);
    },
  },
];

// ---- Recording engine ----------------------------------------------------------------------------------------------
async function recordScene(scene, page) {
  const dir = join(OUT, 'capture', scene.id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const { cdp } = page;
  const evaluate = async expression => {
    const res = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text);
    return res.result.value;
  };
  const input = async (action, pause = 450) => {
    const r = await fetch(`${SIM}/api/input`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    if (!r.ok) throw new Error(`${action}: ${r.status}`);
    await wait(pause);
  };
  const key = async (name, { ctrl = false, shift = false } = {}) => {
    const isUpper = name.length === 1 && name >= 'A' && name <= 'Z';
    const modifiers = (ctrl ? 2 : 0) | (shift || isUpper || name === '?' || name === '!' || name === ':' ? 8 : 0);
    const [code, vk] = KEYS[name] ?? (/^[a-z]$/i.test(name) ? [`Key${name.toUpperCase()}`, name.toUpperCase().charCodeAt(0)]
      : /^\d$/.test(name) ? [`Digit${name}`, name.charCodeAt(0)] : ['', 0]);
    const printable = name.length === 1 && !ctrl;
    await cdp('Input.dispatchKeyEvent', {
      type: printable ? 'keyDown' : 'rawKeyDown', key: name, code, windowsVirtualKeyCode: vk, modifiers,
      ...(printable && { text: name, unmodifiedText: name }),
    });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: vk, modifiers });
    await wait(55);
  };
  const typeText = async (text, delay = 25) => {
    for (const ch of text) {
      await key(ch);
      if (delay > 0) await wait(delay);
    }
  };
  const settle = async (quietMs = 600) => {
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
    async load(extra = {}, { code = 'demo', query = '' } = {}) {
      await input('double_click', 350);
      const prefs = Object.entries({ ...BASE_PREFS, ...extra }).map(([k, v]) => `${k}:${v}`).join(',');
      const url = `${FIXTURE}/?code=${encodeURIComponent(code)}&lang=en&prefs=${prefs}${query ? `&${query}` : ''}`;
      await cdp('Page.navigate', { url });
      await wait(3000);
      await settle(800);
    },
    async module(n) {
      const other = n === 4 ? 1 : 4;
      for (const d of [n, other, n]) {
        await key(String(d), { ctrl: true });
        await wait(450);
        await settle(500);
      }
      await wait(500);
      await settle(550);
    },
    async openReaderTab(tab) {
      await h.module(4);
      if (tab === 'clipped') return;
      await input('down', 350);  // row 0 [Reader] -> row 1 tab row
      await input('click', 650); // Clipped -> Feed
      if (tab === 'pc') await input('click', 650); // Feed -> PC Library
      await settle(650);
    },
    async openPcBook(which) {
      await h.module(4);
      await input('down', 300); // row 0 -> row 1 tab row
      await input('down', 300); // * Recently opened
      await input('down', 300); // Books
      if (which === 'mpr') await input('down', 300); // Reports
      await input('click', 700); // open folder (cursor starts on the file)
      await settle(550);
      await input('click', 1800); // open file (allow large book/PDF pagination to finish)
      await settle(900);
    },
    async pickDocMenu(needle, { hasBack = false } = {}) {
      // Exact DocReader context menu from v1.0.300 app/src/main.ts lines 1415-1454:
      // 3 display rows (Font, Background, Extra dimming) + documentMenu + Ask AI; if > 10 items,
      // index 9 is 'More actions...' which opens a textPicker with the remaining items (slice(9)).
      const url = await evaluate('location.href');
      const isDemo = url.includes('code=demo');
      const isOff = url.includes('offline=1');
      const isPdf = ['R11', 'R12', 'R14', 'R15'].includes(scene.id);
      const all = ['Font', 'Background', 'Extra dimming', 'Contents', 'Go to', 'Bookmarks', 'Find'];
      if (hasBack) all.push('Back to where I was');
      if (!isDemo) all.push('Keep on phone');
      if (isOff) {
        all.push('Fetch again', 'Send to a chat', 'Delete', 'Ask AI');
      } else {
        if (isPdf) all.push('Convert');
        all.push('Send to a chat', 'Delete', 'Ask AI');
      }
      const idx = all.findIndex(m => m.toLowerCase().includes(needle.toLowerCase()));
      if (idx < 0) throw new Error(`pickDocMenu: "${needle}" not in [${all.join(' | ')}]`);
      if (all.length > 10 && idx >= 9) {
        const subIdx = idx - 9;
        log(`  docMenu "${needle}" -> More actions (9), then sub ${subIdx} of [${all.slice(9).join(' | ')}]`);
        for (let i = 0; i < 9; i++) await input('down', 180);
        await wait(220);
        await input('click', 600); // opens More actions picker
        for (let i = 0; i < subIdx; i++) await input('down', 220);
        await wait(220);
        await input('click', 750);
      } else {
        log(`  docMenu "${needle}" -> index ${idx} in [${all.join(' | ')}]`);
        for (let i = 0; i < idx; i++) await input('down', 180);
        await wait(220);
        await input('click', 750);
      }
    },
    async findRow(text) {
      await settle(450);
      await key('f', { ctrl: true });
      for (const ch of text) await key(ch);
      await wait(350);
      await key('Escape');
      await wait(250);
      await settle(450);
    },
    async openPhoneModule(mod) {
      await evaluate(`(() => {
        const closeWn = document.querySelector('#whats-new-note .wn-close');
        if (closeWn) closeWn.click();
        const tab = document.querySelector('#tab-remote, #tab-home');
        if (tab) tab.click();
        const btn = document.querySelector('#module-switch > button[data-module="${mod}"]');
        if (btn) btn.click();
        return true;
      })()`);
      await wait(450);
    },
    async expandPhoneSection(label) {
      await evaluate(`(() => {
        for (const el of document.querySelectorAll('summary, button, h2, h3')) {
          if ((el.textContent || '').trim().toLowerCase().startsWith(${JSON.stringify(label.toLowerCase())})) {
            const det = el.closest('details');
            if (det && !det.open) el.click();
            else if (el.tagName === 'BUTTON' && el.getAttribute('aria-expanded') === 'false') el.click();
            el.scrollIntoView({ behavior: 'instant', block: 'center' });
            return true;
          }
        }
        return false;
      })()`);
      await wait(350);
    },
    async expandAddLink(url) {
      await evaluate(`(() => {
        const toggle = document.querySelector('#docs-add-toggle');
        if (toggle && toggle.getAttribute('aria-expanded') === 'false') toggle.click();
        const card = document.querySelector('#docs-add-card');
        if (card) card.scrollIntoView({ behavior: 'instant', block: 'center' });
        const input = document.querySelector('#docs-input');
        if (input) {
          input.value = ${JSON.stringify(url)};
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.focus();
        }
        return !!input;
      })()`);
      await wait(350);
    },
    async clearOfflineDb() {
      await evaluate(`(async () => {
        const dbs = (await indexedDB.databases?.()) || [];
        for (const db of dbs) if (db.name) indexedDB.deleteDatabase(db.name);
        return dbs.length;
      })()`);
      await wait(400);
    },
    async scrollPhoneTo(selector) {
      await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' }); return !!el; })()`);
      await wait(250);
    },
    input, key, typeText, settle,
    async step(badge, caption, action, hold = 1200) {
      events.push({ t: now(), badge, caption });
      await action();
      await wait(hold);
    },
  };

  log(`${scene.id} (${scene.slug}): setup`);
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
        } catch { /* ignore transient */ }
        await wait(Math.max(0, 80 - (Date.now() - started)));
      }
    })();
    await wait(250);
  }

  await wait(300);
  log(`${scene.id} (${scene.slug}): recording`);
  await scene.run(h);
  stop = true;
  await Promise.all([poll, phonePoll]);
  const end = now();
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify({
    id: scene.id, slug: scene.slug, chapter: scene.chapter, version: VERSION,
    recordedAt: new Date().toISOString(), end, frames, phone, events,
  }, null, 1));
  log(`${scene.id} (${scene.slug}): ${(end / 1000).toFixed(1)} s, ${frames.length} glasses, ${phone.length} phone, ${events.length} events`);
}

// ---- Main ----------------------------------------------------------------------------------------------------------
const args = process.argv.slice(2);
const sceneIdx = args.indexOf('--scene');
const selected = sceneIdx >= 0
  ? new Set(args[sceneIdx + 1].split(',').map(s => s.trim().toUpperCase()))
  : null;
const list = selected ? scenes.filter(s => selected.has(s.id)) : scenes;

const ping = await fetch(`${SIM}/api/ping`).catch(() => null);
if (!ping?.ok) throw new Error(`G2 simulator not responding on ${SIM}`);
const mode = await (await fetch(`${FIXTURE}/__store/mode`).catch(() => null))?.json().catch(() => null);
if (!mode?.readerVideo) throw new Error(`Reader fixture not responding on ${FIXTURE}`);

const page = await connect();
await page.cdp('Page.enable');
await page.cdp('Page.bringToFront');
await page.cdp('Emulation.setDeviceMetricsOverride', { width: 360, height: 760, deviceScaleFactor: 3, mobile: true });
await page.cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
await page.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
try {
  for (const scene of list) await recordScene(scene, page);
} finally {
  page.close();
}
log('Capture complete.');
