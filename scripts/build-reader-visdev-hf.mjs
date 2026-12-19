// Builds 3 distinct HUD Desk visual-development directions (A, B, C) for the
// 9:16 Reader Short in HyperFrames — 3 style frames (1080x1920) per direction.
// Grounded 100% in the HUD Desk PHONE APP's new colour themes (app/src/design/tokens.mjs):
//   A = Neon Magenta  (exact PALETTES['cyberpunk-netrunner'].dark hexes)
//   B = Terminal Amber (exact PALETTES['bloomberg-terminal'].dark hexes)
//   C = Tokyo Night   (exact PALETTES['tokyo-night'].dark hexes)
// Uses ONLY the theme colours + phone UI patterns (header, cards, pill buttons,
// app icon, HD Mono). Monochrome green appears ONLY inside the real G2 display inset.
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve('.');
const visdevRoot = join(root, '.local', 'video', 'reader', 'visdev');
const fontsDir = join(visdevRoot, 'fonts');
const capDir = join(root, '.local', 'video', 'reader', 'capture');
const iconSrc = join(root, 'store', 'icon', 'hud-desk-icon.png');

const ASSETS = {
  g2Hook: join(capDir, 'R05', 'g00005.png'),
  g2Smith: join(capDir, 'R10', 'g00152.png'),
  g2Fed: join(capDir, 'R11', 'g00202.png'),
  icon: iconSrc,
  bgB: join(visdevRoot, 'bg-b-amber.jpg'),
};

for (const [k, p] of Object.entries(ASSETS)) {
  if (!existsSync(p)) throw new Error(`Missing asset ${k}: ${p}`);
}

const FONT_FILES = [
  'hd-mono.woff2',
  'IBMPlexSans-Regular.ttf',
  'IBMPlexMono.ttf',
  'SpaceGrotesk.ttf',
];
for (const f of FONT_FILES) {
  const p = join(fontsDir, f);
  if (!existsSync(p)) throw new Error(`Missing font: ${p}`);
}

const SHARED_FONTS_CSS = `
@font-face {
  font-family: 'HD Mono';
  src: url('assets/hd-mono.woff2') format('woff2');
  font-weight: 400 700;
  font-style: normal;
}
@font-face {
  font-family: 'IBM Plex Sans';
  src: url('assets/IBMPlexSans-Regular.ttf') format('truetype');
  font-weight: 400 700;
  font-style: normal;
}
@font-face {
  font-family: 'IBM Plex Mono';
  src: url('assets/IBMPlexMono.ttf') format('truetype');
  font-weight: 400 700;
  font-style: normal;
}
@font-face {
  font-family: 'Space Grotesk';
  src: url('assets/SpaceGrotesk.ttf') format('truetype');
  font-weight: 400 700;
  font-style: normal;
}
`;

function shellHtml({ title, bgHtml, css, frame1, frame2, frame3 }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${title}</title>
<script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
<style>
${SHARED_FONTS_CSS}
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body {
  width: 1080px;
  height: 1920px;
  overflow: hidden;
  -webkit-font-smoothing: antialiased;
}
#stage {
  position: relative;
  width: 1080px;
  height: 1920px;
  overflow: hidden;
}
.bg-plate {
  position: absolute;
  inset: 0;
  width: 1080px;
  height: 1920px;
  object-fit: cover;
}
.slide {
  position: absolute;
  inset: 0;
  padding: 192px 124px 336px 68px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  opacity: 0;
}
.g2-pixel {
  display: block;
  width: 100%;
  aspect-ratio: 2 / 1;
  image-rendering: pixelated;
  object-fit: contain;
}
${css}
</style>
</head>
<body>
<div id="stage" data-composition-id="visdev" data-width="1080" data-height="1920" data-start="0" data-duration="3">
  ${bgHtml}
  <section id="s1" class="slide">${frame1}</section>
  <section id="s2" class="slide">${frame2}</section>
  <section id="s3" class="slide">${frame3}</section>
</div>
<script>
const tl = gsap.timeline({ paused: true });
tl.set('#s1', { opacity: 1 }, 0)
  .set('#s1', { opacity: 0 }, 1.0)
  .set('#s2', { opacity: 1 }, 1.0)
  .set('#s2', { opacity: 0 }, 2.0)
  .set('#s3', { opacity: 1 }, 2.0)
  .set('#s3', { opacity: 1 }, 3.0);
window.__timelines = window.__timelines || {};
window.__timelines['visdev'] = tl;
</script>
</body>
</html>`;
}

// ============================================================================
// DIRECTION A — Neon Magenta
// Exact theme hexes: ground #0d0221, surface #1d1231, surface2 #2d2240,
// rule #362c49, text #f1e9ff, muted #9a86c2, accent #fe507b, series2 #05d9e8, warn #f9c80e
// ============================================================================
const dirACss = `
body { background: #0d0221; color: #f1e9ff; font-family: 'Space Grotesk', sans-serif; }
.bg-a {
  position: absolute; inset: 0;
  background:
    radial-gradient(920px 920px at 96% 96%, rgba(254, 80, 123, 0.24) 0%, rgba(254, 80, 123, 0.06) 44%, transparent 72%),
    radial-gradient(760px 760px at 6% 4%, rgba(5, 217, 232, 0.14) 0%, transparent 62%),
    linear-gradient(180deg, #0d0221 0%, #12062b 58%, #0d0221 100%);
}
.phone-hdr {
  display: flex; align-items: center; justify-content: space-between;
  padding: 14px 20px; background: rgba(29, 18, 49, 0.92);
  border: 1.5px solid #362c49; border-radius: 18px;
}
.brand-lock { display: flex; align-items: center; gap: 14px; }
.icon-tile {
  width: 50px; height: 50px; background: #2d2240; border: 1.5px solid #4d3e69;
  border-radius: 13px; display: flex; align-items: center; justify-content: center;
}
.icon-tile img { width: 32px; height: 32px; image-rendering: pixelated; }
.app-name {
  font-family: 'HD Mono', monospace; font-size: 31px; font-weight: 650;
  color: #f1e9ff; line-height: 1.05;
}
.app-ver { font-family: 'HD Mono', monospace; font-size: 20px; color: #9a86c2; margin-top: 3px; }
.pill-mag {
  font-family: 'HD Mono', monospace; font-size: 23px; font-weight: 650;
  background: #fe507b; color: #000000; border-radius: 999px; padding: 10px 24px;
}
.pill-cyan {
  font-family: 'HD Mono', monospace; font-size: 22px; font-weight: 650;
  background: rgba(5, 217, 232, 0.14); color: #05d9e8;
  border: 1.5px solid #05d9e8; border-radius: 999px; padding: 9px 20px;
}
.hero-h1 {
  font-family: 'Space Grotesk', sans-serif; font-weight: 700;
  font-size: 84px; line-height: 1.01; letter-spacing: -0.03em; color: #f1e9ff;
}
.hero-h1 .acc { color: #fe507b; }
.sub-deck {
  font-family: 'Space Grotesk', sans-serif; font-size: 33px; line-height: 1.3;
  color: #b7a6db;
}
.phone-card {
  background: rgba(29, 18, 49, 0.94); border: 1.5px solid #362c49; border-radius: 18px;
  padding: 16px 18px;
  box-shadow: 0 18px 42px rgba(6, 1, 16, 0.68);
}
.pc-head {
  display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;
  font-family: 'HD Mono', monospace; font-size: 22px; color: #9a86c2;
}
.pc-head strong { color: #f1e9ff; font-weight: 650; }
.pc-lens {
  background: #060807; border: 1.5px solid #2d2240; border-radius: 12px; padding: 8px;
}
.chip-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
.p-chip {
  background: rgba(29, 18, 49, 0.92); border: 1.5px solid #362c49; border-radius: 16px;
  padding: 16px 18px;
}
.p-chip .k { font-family: 'HD Mono', monospace; font-size: 21px; font-weight: 650; color: #fe507b; }
.p-chip .v { font-family: 'Space Grotesk', sans-serif; font-size: 31px; font-weight: 700; color: #f1e9ff; margin-top: 6px; }
/* Frame 2 */
.q-card {
  background: rgba(29, 18, 49, 0.90); border: 1.5px solid #362c49; border-left: 6px solid #05d9e8;
  border-radius: 14px; padding: 16px 22px; font-size: 34px; line-height: 1.26; color: #e2d4fa;
}
.ans-card {
  background: #1d1231; border: 1.5px solid #4a3b68; border-top: 6px solid #fe507b;
  border-radius: 18px; padding: 26px 28px;
}
.a-q1 { font-size: 48px; font-weight: 700; line-height: 1.14; letter-spacing: -0.02em; color: #f1e9ff; }
.a-q1 .acc { color: #fe507b; }
.a-rule { height: 1.5px; background: #362c49; margin: 18px 0; }
.a-q2 { font-size: 43px; font-weight: 700; line-height: 1.18; letter-spacing: -0.015em; color: #05d9e8; }
.a-meta {
  margin-top: 20px; padding-top: 14px; border-top: 1.5px solid #362c49;
  display: flex; justify-content: space-between;
  font-family: 'HD Mono', monospace; font-size: 22px; color: #9a86c2;
}
.a-meta strong { color: #fe507b; }
/* Frame 3 */
.fed-h2 { font-size: 56px; font-weight: 700; line-height: 1.06; letter-spacing: -0.025em; color: #f1e9ff; }
.m-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.m-card {
  background: #1d1231; border: 1.5px solid #362c49; border-radius: 18px; padding: 20px 24px;
}
.m-card.hot { border-top: 6px solid #fe507b; }
.m-card.cy { border-top: 6px solid #05d9e8; }
.m-num { font-size: 98px; font-weight: 700; line-height: 0.96; letter-spacing: -0.03em; color: #fe507b; }
.m-card.cy .m-num { color: #f1e9ff; }
.m-lbl { font-family: 'HD Mono', monospace; font-size: 24px; font-weight: 650; color: #05d9e8; margin-top: 10px; }
.m-sub { font-family: 'HD Mono', monospace; font-size: 21px; color: #9a86c2; margin-top: 4px; }
.m-rate {
  background: linear-gradient(90deg, rgba(254, 80, 123, 0.18), rgba(29, 18, 49, 0.96));
  border: 1.5px solid #fe507b; border-radius: 18px; padding: 18px 24px;
  display: flex; align-items: center; justify-content: space-between;
}
.m-rate .rn { font-size: 74px; font-weight: 700; letter-spacing: -0.02em; color: #f9c80e; line-height: 1; }
.m-rate .rt { text-align: right; }
.m-rate .rk { font-family: 'HD Mono', monospace; font-size: 22px; font-weight: 650; color: #fe507b; }
.m-rate .rv { font-size: 31px; font-weight: 700; color: #f1e9ff; margin-top: 4px; }
.m-drivers {
  background: #1d1231; border: 1.5px solid #362c49; border-radius: 14px;
  padding: 14px 18px; font-family: 'HD Mono', monospace; font-size: 23px; color: #f1e9ff;
}
.m-drivers strong { color: #05d9e8; }
`;

const dirA = {
  id: 'a',
  title: 'Direction A — Neon Magenta',
  bgHtml: '<div class="bg-a"></div>',
  css: dirACss,
  frame1: `
    <div class="phone-hdr">
      <div class="brand-lock">
        <div class="icon-tile"><img src="assets/icon.png" alt="" /></div>
        <div>
          <div class="app-name">HUD Desk</div>
          <div class="app-ver">1.0.300 · Reader</div>
        </div>
      </div>
      <span class="pill-mag">Reader</span>
    </div>
    <h1 class="hero-h1">Newspapers,<br/>books &amp; PDFs.<br/><span class="acc">On your glasses.</span></h1>
    <p class="sub-deck">Hands-free reading on Even Realities G2 with local AI and offline sync.</p>
    <div class="phone-card">
      <div class="pc-head"><span>On your glasses</span><strong>Exact · Feed</strong></div>
      <div class="pc-lens"><img class="g2-pixel" src="assets/g2-hook.png" alt="" /></div>
    </div>
    <div class="chip-3">
      <div class="p-chip"><div class="k">FEED</div><div class="v">4 Papers</div></div>
      <div class="p-chip"><div class="k">LOCAL AI</div><div class="v">Books Q&amp;A</div></div>
      <div class="p-chip"><div class="k">OFFLINE</div><div class="v">Kept PDFs</div></div>
    </div>
  `,
  frame2: `
    <div class="phone-hdr">
      <div>
        <div class="app-name">The Wealth of Nations</div>
        <div class="app-ver">Ask AI · Local PC model</div>
      </div>
      <span class="pill-cyan">Smith · 1776</span>
    </div>
    <div class="q-card">“What does Smith say about joint-stock companies and their directors?”</div>
    <div class="ans-card">
      <div class="a-q1">“<span class="acc">managers rather of other people’s money</span> than of their own”</div>
      <div class="a-rule"></div>
      <div class="a-q2">“Negligence and profusion, therefore, must always prevail.”</div>
      <div class="a-meta"><span><strong>Local Ollama</strong> · qwen4-35b-a3b</span><span>Relevant excerpts</span></div>
    </div>
    <div class="phone-card">
      <div class="pc-head"><span>On your glasses · Live answer</span><strong>Pg 2/2</strong></div>
      <div class="pc-lens"><img class="g2-pixel" src="assets/g2-smith.png" alt="" /></div>
    </div>
  `,
  frame3: `
    <div class="phone-hdr">
      <div>
        <div class="app-name">Federal Reserve MPR</div>
        <div class="app-ver">July 2026 · Public domain</div>
      </div>
      <span class="pill-mag">pp. 1, 3–5</span>
    </div>
    <div class="fed-h2">How high is inflation — and why?</div>
    <div class="m-grid">
      <div class="m-card hot">
        <div class="m-num">4.1%</div>
        <div class="m-lbl">Total PCE</div>
        <div class="m-sub">12 mos ending May</div>
      </div>
      <div class="m-card cy">
        <div class="m-num">3.4%</div>
        <div class="m-lbl">Core PCE</div>
        <div class="m-sub">vs 2% Fed goal</div>
      </div>
    </div>
    <div class="m-rate">
      <div class="rn">3½–3¾%</div>
      <div class="rt">
        <div class="rk">FED FUNDS RATE HELD</div>
        <div class="rv">“to deliver price stability”</div>
      </div>
    </div>
    <div class="m-drivers"><strong>Why:</strong> Tariffs · Energy (Hormuz) · AI demand</div>
    <div class="phone-card" style="padding:12px 14px;">
      <div class="pc-head" style="margin-bottom:8px;font-size:20px;"><span>On your glasses · Local Ollama</span><strong>Pg 2/2</strong></div>
      <div class="pc-lens" style="padding:5px;display:flex;justify-content:center;"><img class="g2-pixel" style="width:680px;height:340px;" src="assets/g2-fed.png" alt="" /></div>
    </div>
  `,
};

// ============================================================================
// DIRECTION B — Terminal Amber
// Exact theme hexes: ground #000000, surface #121212, surface2 #242424,
// rule #2e2e2e, text #ffffff, muted #d9a24a, accent #ffa028, series2 #4d94ff
// ============================================================================
const dirBCss = `
body { background: #000000; color: #ffffff; font-family: 'IBM Plex Sans', sans-serif; }
.phone-bar {
  display: flex; align-items: center; justify-content: space-between;
  padding: 6px 0 14px; border-bottom: 1.5px solid #2e2e2e;
}
.brand-row { display: flex; align-items: center; gap: 16px; }
.app-icon-tile {
  width: 52px; height: 52px; background: #121212; border: 1.5px solid #2e2e2e;
  border-radius: 14px; display: flex; align-items: center; justify-content: center;
}
.app-icon-tile img { width: 34px; height: 34px; image-rendering: pixelated; }
.hd-title {
  font-family: 'HD Mono', monospace; font-size: 36px; font-weight: 650;
  color: #ffffff; line-height: 1;
}
.hd-sub { font-family: 'HD Mono', monospace; font-size: 22px; color: #d9a24a; margin-top: 4px; }
.pill-amber {
  font-family: 'HD Mono', monospace; font-size: 24px; font-weight: 650;
  background: #ffa028; color: #000000; border-radius: 999px; padding: 11px 24px;
}
.pill-cobalt {
  font-family: 'HD Mono', monospace; font-size: 23px; font-weight: 650;
  background: rgba(77, 148, 255, 0.16); color: #4d94ff;
  border: 1.5px solid #4d94ff; border-radius: 999px; padding: 10px 22px;
}
.hero-hd {
  font-family: 'HD Mono', monospace; font-size: 64px; font-weight: 650;
  line-height: 1.08; letter-spacing: -0.02em; color: #ffffff;
}
.hero-hd .am { color: #ffa028; }
.deck-line {
  font-family: 'IBM Plex Sans', sans-serif; font-size: 33px; line-height: 1.32;
  color: #d8cfc2;
}
.phone-card {
  background: rgba(18, 18, 18, 0.94); border: 1.5px solid #2e2e2e;
  border-radius: 18px; padding: 18px 20px;
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.65);
}
.pc-head {
  display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;
  font-family: 'HD Mono', monospace; font-size: 23px; color: #d9a24a;
}
.pc-head strong { color: #ffffff; font-weight: 650; }
.pc-lens {
  background: #060807; border: 1.5px solid #242424; border-radius: 12px; padding: 8px;
}
.phone-pills { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
.p-chip {
  background: #121212; border: 1.5px solid #2e2e2e; border-radius: 16px;
  padding: 16px 18px;
}
.p-chip .k { font-family: 'HD Mono', monospace; font-size: 21px; font-weight: 650; color: #ffa028; }
.p-chip .v { font-family: 'HD Mono', monospace; font-size: 28px; font-weight: 650; color: #ffffff; margin-top: 6px; }
/* Frame 2 */
.q-card {
  background: #121212; border: 1.5px solid #2e2e2e; border-left: 6px solid #4d94ff;
  border-radius: 14px; padding: 16px 20px;
  font-family: 'IBM Plex Sans', sans-serif; font-size: 34px; line-height: 1.28; color: #ece5dc;
}
.ans-card {
  background: #121212; border: 1.5px solid #3a3228; border-top: 6px solid #ffa028;
  border-radius: 18px; padding: 26px 28px;
}
.ans-q1 {
  font-family: 'IBM Plex Sans', sans-serif; font-size: 46px; font-weight: 700;
  line-height: 1.18; color: #ffffff;
}
.ans-q1 .hi { color: #ffa028; }
.ans-div { height: 1.5px; background: #2e2e2e; margin: 18px 0; }
.ans-q2 {
  font-family: 'IBM Plex Sans', sans-serif; font-size: 42px; font-weight: 700;
  line-height: 1.2; color: #ffd84a;
}
.ans-foot {
  margin-top: 20px; padding-top: 14px; border-top: 1.5px solid #2e2e2e;
  display: flex; justify-content: space-between;
  font-family: 'HD Mono', monospace; font-size: 22px; color: #d9a24a;
}
.ans-foot strong { color: #4d94ff; }
/* Frame 3 */
.fed-hd {
  font-family: 'HD Mono', monospace; font-size: 46px; font-weight: 650; line-height: 1.1;
  color: #ffffff;
}
.b-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.b-tile {
  background: #121212; border: 1.5px solid #2e2e2e; border-radius: 18px; padding: 20px 24px;
}
.b-tile.hot { border-color: #ffa028; }
.b-num {
  font-family: 'HD Mono', monospace; font-size: 88px; font-weight: 650; line-height: 1;
  color: #ffa028; letter-spacing: -0.03em;
}
.b-tile.cool .b-num { color: #ffffff; }
.b-lbl { font-family: 'HD Mono', monospace; font-size: 24px; font-weight: 650; color: #ffffff; margin-top: 10px; }
.b-sub { font-family: 'HD Mono', monospace; font-size: 21px; color: #d9a24a; margin-top: 4px; }
.b-rate {
  background: #1a150f; border: 1.5px solid #ffa028; border-radius: 18px; padding: 18px 24px;
  display: flex; align-items: center; justify-content: space-between;
}
.b-rate .rn {
  font-family: 'Space Grotesk', sans-serif; font-size: 72px; font-weight: 700; line-height: 1;
  letter-spacing: -0.02em; color: #ffa028;
}
.b-rate .rt { text-align: right; }
.b-rate .rk { font-family: 'HD Mono', monospace; font-size: 22px; font-weight: 650; color: #4d94ff; }
.b-rate .rv { font-family: 'IBM Plex Sans', sans-serif; font-size: 30px; font-weight: 700; color: #ffffff; margin-top: 4px; }
.b-drivers {
  background: #121212; border: 1.5px solid #2e2e2e; border-radius: 14px; padding: 14px 18px;
  font-family: 'HD Mono', monospace; font-size: 23px; color: #ece5dc;
}
.b-drivers span { color: #ffa028; font-weight: 650; }
`;

const dirB = {
  id: 'b',
  title: 'Direction B — Terminal Amber',
  bgHtml: '<img class="bg-plate" src="assets/bg.jpg" alt="" />',
  bgImg: ASSETS.bgB,
  css: dirBCss,
  frame1: `
    <div class="phone-bar">
      <div class="brand-row">
        <div class="app-icon-tile"><img src="assets/icon.png" alt="" /></div>
        <div>
          <div class="hd-title">HUD Desk</div>
          <div class="hd-sub">1.0.300</div>
        </div>
      </div>
      <span class="pill-amber">Reader</span>
    </div>
    <h1 class="hero-hd">Newspapers,<br/>books &amp; PDFs.<br/><span class="am">On glasses.</span></h1>
    <p class="deck-line">Even Realities G2 reader with local PC AI and offline phone sync.</p>
    <div class="phone-card">
      <div class="pc-head"><span>On your glasses</span><strong>Exact · Feed</strong></div>
      <div class="pc-lens"><img class="g2-pixel" src="assets/g2-hook.png" alt="" /></div>
    </div>
    <div class="phone-pills">
      <div class="p-chip"><div class="k">FEED</div><div class="v">4 Papers</div></div>
      <div class="p-chip"><div class="k">OLLAMA</div><div class="v">Local AI</div></div>
      <div class="p-chip"><div class="k">PHONE</div><div class="v">Offline</div></div>
    </div>
  `,
  frame2: `
    <div class="phone-bar">
      <div>
        <div class="hd-title" style="font-size:32px;">The Wealth of Nations</div>
        <div class="hd-sub">Ask AI · Local PC model</div>
      </div>
      <span class="pill-cobalt">Smith 1776</span>
    </div>
    <div class="q-card">Q: What does Smith say about joint-stock companies and their directors?</div>
    <div class="ans-card">
      <div class="ans-q1">“<span class="hi">managers rather of other people’s money</span> than of their own”</div>
      <div class="ans-div"></div>
      <div class="ans-q2">“Negligence and profusion, therefore, must always prevail.”</div>
      <div class="ans-foot"><span><strong>Ollama</strong> · qwen4-35b-a3b</span><span>Relevant excerpts</span></div>
    </div>
    <div class="phone-card">
      <div class="pc-head"><span>On your glasses · Live answer</span><strong>Pg 2/2</strong></div>
      <div class="pc-lens"><img class="g2-pixel" src="assets/g2-smith.png" alt="" /></div>
    </div>
  `,
  frame3: `
    <div class="phone-bar">
      <div>
        <div class="hd-title" style="font-size:32px;">Federal Reserve MPR</div>
        <div class="hd-sub">July 2026 · Public domain</div>
      </div>
      <span class="pill-amber">pp. 1, 3–5</span>
    </div>
    <div class="fed-hd">How high is inflation?</div>
    <div class="b-grid">
      <div class="b-tile hot">
        <div class="b-num">4.1%</div>
        <div class="b-lbl">Total PCE</div>
        <div class="b-sub">12 mos ending May</div>
      </div>
      <div class="b-tile cool">
        <div class="b-num">3.4%</div>
        <div class="b-lbl">Core PCE</div>
        <div class="b-sub">Above 2% goal</div>
      </div>
    </div>
    <div class="b-rate">
      <div class="rn">3½–3¾%</div>
      <div class="rt">
        <div class="rk">FED FUNDS RATE HELD</div>
        <div class="rv">“to deliver price stability”</div>
      </div>
    </div>
    <div class="b-drivers"><span>Why:</span> Tariffs · Energy (Hormuz) · AI demand</div>
    <div class="phone-card" style="padding:12px 14px;">
      <div class="pc-head" style="margin-bottom:8px;font-size:20px;"><span>On your glasses · Local Ollama</span><strong>Pg 2/2</strong></div>
      <div class="pc-lens" style="padding:5px;display:flex;justify-content:center;"><img class="g2-pixel" style="width:680px;height:340px;" src="assets/g2-fed.png" alt="" /></div>
    </div>
  `,
};

// ============================================================================
// DIRECTION C — Tokyo Night (calmer third)
// Exact theme hexes: ground #1a1b26, surface #262734, surface2 #313443,
// rule #383b4b, text #c0caf5, muted #949bc5, accent #ff9e64, series2 #7aa2f7, series4 #bb9af7
// ============================================================================
const dirCCss = `
body { background: #1a1b26; color: #c0caf5; font-family: 'IBM Plex Sans', sans-serif; }
.bg-c {
  position: absolute; inset: 0;
  background:
    radial-gradient(860px 860px at 8% 6%, rgba(122, 162, 247, 0.14) 0%, transparent 62%),
    radial-gradient(860px 860px at 94% 94%, rgba(255, 158, 100, 0.12) 0%, transparent 64%),
    linear-gradient(180deg, #1a1b26 0%, #1d1f2d 52%, #171822 100%);
}
.tn-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 14px 20px; background: rgba(38, 39, 52, 0.92);
  border: 1.5px solid #383b4b; border-radius: 18px;
}
.tn-brand { display: flex; align-items: center; gap: 14px; }
.tn-icon {
  width: 48px; height: 48px; background: #313443; border: 1.5px solid #484d64;
  border-radius: 13px; display: flex; align-items: center; justify-content: center;
}
.tn-icon img { width: 32px; height: 32px; image-rendering: pixelated; }
.tn-title {
  font-family: 'HD Mono', monospace; font-size: 30px; font-weight: 650;
  color: #c0caf5; line-height: 1.05;
}
.tn-sub { font-family: 'HD Mono', monospace; font-size: 20px; color: #949bc5; margin-top: 2px; }
.tn-pill-acc {
  font-family: 'HD Mono', monospace; font-size: 22px; font-weight: 650;
  color: #000000; background: #ff9e64; border-radius: 999px; padding: 10px 22px;
}
.tn-pill-blue {
  font-family: 'HD Mono', monospace; font-size: 22px; font-weight: 650;
  color: #7aa2f7; background: rgba(122, 162, 247, 0.14);
  border: 1.5px solid #7aa2f7; border-radius: 999px; padding: 9px 20px;
}
.tn-h1 {
  font-family: 'IBM Plex Sans', sans-serif; font-weight: 700;
  font-size: 78px; line-height: 1.05; letter-spacing: -0.025em; color: #c0caf5;
}
.tn-h1 .acc { color: #ff9e64; }
.tn-subcopy {
  font-family: 'IBM Plex Sans', sans-serif; font-size: 33px; line-height: 1.32;
  color: #949bc5;
}
.tn-card {
  background: rgba(38, 39, 52, 0.94); border: 1.5px solid #383b4b; border-radius: 18px;
  padding: 16px 18px;
  box-shadow: 0 18px 38px rgba(10, 11, 18, 0.55);
}
.tn-bar {
  display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;
  font-family: 'HD Mono', monospace; font-size: 22px; color: #949bc5;
}
.tn-bar strong { color: #c0caf5; font-weight: 650; }
.tn-lens {
  background: #060807; border: 1.5px solid #313443; border-radius: 12px; padding: 8px;
}
.tn-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
.tn-chip {
  background: #262734; border: 1.5px solid #383b4b; border-radius: 16px; padding: 16px 18px;
}
.tn-chip .ck { font-family: 'HD Mono', monospace; font-size: 21px; color: #7aa2f7; font-weight: 650; }
.tn-chip .cv { font-family: 'IBM Plex Sans', sans-serif; font-size: 30px; font-weight: 700; color: #c0caf5; margin-top: 6px; }
/* Frame 2 */
.q-tn {
  background: #262734; border: 1.5px solid #383b4b; border-left: 6px solid #7aa2f7;
  border-radius: 14px; padding: 16px 22px; font-size: 34px; line-height: 1.28; color: #c0caf5;
}
.ans-tn {
  background: #262734; border: 1.5px solid #45495e; border-top: 6px solid #ff9e64;
  border-radius: 18px; padding: 26px 28px;
}
.tn-q1 { font-size: 46px; font-weight: 700; line-height: 1.16; letter-spacing: -0.015em; color: #c0caf5; }
.tn-q1 .acc { color: #ff9e64; }
.tn-rule { height: 1.5px; background: #383b4b; margin: 18px 0; }
.tn-q2 { font-size: 42px; font-weight: 700; line-height: 1.2; color: #bb9af7; }
.tn-meta {
  margin-top: 20px; padding-top: 14px; border-top: 1.5px solid #383b4b;
  display: flex; justify-content: space-between;
  font-family: 'HD Mono', monospace; font-size: 22px; color: #949bc5;
}
.tn-meta strong { color: #7aa2f7; }
/* Frame 3 */
.fed-tn { font-size: 54px; font-weight: 700; line-height: 1.08; letter-spacing: -0.02em; color: #c0caf5; }
.t-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.t-card {
  background: #262734; border: 1.5px solid #383b4b; border-radius: 18px; padding: 20px 24px;
}
.t-card.ac-top { border-top: 6px solid #ff9e64; }
.t-card.bl-top { border-top: 6px solid #7aa2f7; }
.t-num { font-size: 94px; font-weight: 700; line-height: 0.98; letter-spacing: -0.03em; color: #ff9e64; }
.t-card.bl-top .t-num { color: #c0caf5; }
.t-lbl { font-family: 'HD Mono', monospace; font-size: 24px; font-weight: 650; color: #7aa2f7; margin-top: 10px; }
.t-sub { font-family: 'HD Mono', monospace; font-size: 21px; color: #949bc5; margin-top: 4px; }
.t-rate {
  background: #2c2d3d; border: 1.5px solid #ff9e64; border-radius: 18px; padding: 18px 24px;
  display: flex; align-items: center; justify-content: space-between;
}
.t-rate .rn { font-size: 72px; font-weight: 700; letter-spacing: -0.02em; color: #e0af68; line-height: 1; }
.t-rate .rt { text-align: right; }
.t-rate .rk { font-family: 'HD Mono', monospace; font-size: 22px; font-weight: 650; color: #ff9e64; }
.t-rate .rv { font-size: 30px; font-weight: 700; color: #c0caf5; margin-top: 4px; }
.t-drivers {
  background: #262734; border: 1.5px solid #383b4b; border-radius: 14px;
  padding: 14px 18px; font-family: 'HD Mono', monospace; font-size: 23px; color: #c0caf5;
}
.t-drivers strong { color: #7aa2f7; }
`;

const dirC = {
  id: 'c',
  title: 'Direction C — Tokyo Night',
  bgHtml: '<div class="bg-c"></div>',
  css: dirCCss,
  frame1: `
    <div class="tn-head">
      <div class="tn-brand">
        <div class="tn-icon"><img src="assets/icon.png" alt="" /></div>
        <div>
          <div class="tn-title">HUD Desk</div>
          <div class="tn-sub">1.0.300 · Reader</div>
        </div>
      </div>
      <span class="tn-pill-acc">Reader</span>
    </div>
    <h1 class="tn-h1">Newspapers,<br/>books &amp; PDFs.<br/><span class="acc">On your glasses.</span></h1>
    <p class="tn-subcopy">Hands-free reading on Even Realities G2 with local AI and offline sync.</p>
    <div class="tn-card">
      <div class="tn-bar"><span>On your glasses</span><strong>Exact · Feed</strong></div>
      <div class="tn-lens"><img class="g2-pixel" src="assets/g2-hook.png" alt="" /></div>
    </div>
    <div class="tn-3">
      <div class="tn-chip"><div class="ck">FEED</div><div class="cv">4 Papers</div></div>
      <div class="tn-chip"><div class="ck">LOCAL AI</div><div class="cv">Books Q&amp;A</div></div>
      <div class="tn-chip"><div class="ck">OFFLINE</div><div class="cv">Kept PDFs</div></div>
    </div>
  `,
  frame2: `
    <div class="tn-head">
      <div>
        <div class="tn-title">The Wealth of Nations</div>
        <div class="tn-sub">Ask AI · Local PC model</div>
      </div>
      <span class="tn-pill-blue">Smith · 1776</span>
    </div>
    <div class="q-tn">“What does Smith say about joint-stock companies and their directors?”</div>
    <div class="ans-tn">
      <div class="tn-q1">“<span class="acc">managers rather of other people’s money</span> than of their own”</div>
      <div class="tn-rule"></div>
      <div class="tn-q2">“Negligence and profusion, therefore, must always prevail.”</div>
      <div class="tn-meta"><span><strong>Local Ollama</strong> · qwen4-35b-a3b</span><span>Relevant excerpts</span></div>
    </div>
    <div class="tn-card">
      <div class="tn-bar"><span>On your glasses · Live answer</span><strong>Pg 2/2</strong></div>
      <div class="tn-lens"><img class="g2-pixel" src="assets/g2-smith.png" alt="" /></div>
    </div>
  `,
  frame3: `
    <div class="tn-head">
      <div>
        <div class="tn-title">Federal Reserve MPR</div>
        <div class="tn-sub">July 2026 · Public domain</div>
      </div>
      <span class="tn-pill-acc">pp. 1, 3–5</span>
    </div>
    <div class="fed-tn">How high is inflation — and why?</div>
    <div class="t-grid">
      <div class="t-card ac-top">
        <div class="t-num">4.1%</div>
        <div class="t-lbl">Total PCE</div>
        <div class="t-sub">12 mos ending May</div>
      </div>
      <div class="t-card bl-top">
        <div class="t-num">3.4%</div>
        <div class="t-lbl">Core PCE</div>
        <div class="t-sub">vs 2% Fed goal</div>
      </div>
    </div>
    <div class="t-rate">
      <div class="rn">3½–3¾%</div>
      <div class="rt">
        <div class="rk">FED FUNDS RATE HELD</div>
        <div class="rv">“to deliver price stability”</div>
      </div>
    </div>
    <div class="t-drivers"><strong>Why:</strong> Tariffs · Energy (Hormuz) · AI demand</div>
    <div class="tn-card" style="padding:12px 14px;">
      <div class="tn-bar" style="margin-bottom:8px;font-size:20px;"><span>On your glasses · Local Ollama</span><strong>Pg 2/2</strong></div>
      <div class="tn-lens" style="padding:5px;display:flex;justify-content:center;"><img class="g2-pixel" style="width:680px;height:340px;" src="assets/g2-fed.png" alt="" /></div>
    </div>
  `,
};

for (const dir of [dirA, dirB, dirC]) {
  const projDir = join(visdevRoot, `hf-${dir.id}`);
  const assetsOut = join(projDir, 'assets');
  mkdirSync(assetsOut, { recursive: true });
  if (dir.bgImg) copyFileSync(dir.bgImg, join(assetsOut, 'bg.jpg'));
  copyFileSync(ASSETS.g2Hook, join(assetsOut, 'g2-hook.png'));
  copyFileSync(ASSETS.g2Smith, join(assetsOut, 'g2-smith.png'));
  copyFileSync(ASSETS.g2Fed, join(assetsOut, 'g2-fed.png'));
  copyFileSync(ASSETS.icon, join(assetsOut, 'icon.png'));
  for (const f of FONT_FILES) {
    copyFileSync(join(fontsDir, f), join(assetsOut, f));
  }
  writeFileSync(join(projDir, 'index.html'), shellHtml(dir), 'utf8');
  console.log(`[visdev] wrote ${projDir}`);
}
