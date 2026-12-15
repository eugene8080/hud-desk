// Official G2 simulator 0.9.5 verification server for the Jarvis opening animation.
// Captures real glasses screenshots via /api/screenshot/glasses, flattens simulator RGBA alpha
// onto black (#000000) before saving, enforces single-colour / blank / motion guards on every
// PNG and every decoded GIF frame, and builds boot-jarvis-strip.png + boot-jarvis-open.gif.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { lookup } from 'node:dns/promises';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Guard: fail immediately if any captured boot-animation PNG is single-colour, blank, unflattened,
// or missing either the Jarvis mark in (96..240, 96..192) or the native text in (252..560, 108..190).
export async function analyzeAndGuardBootCapture(name, flatPngBuf) {
  const { data, info } = await sharp(flatPngBuf).raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height, info.channels], [576, 288, 3],
    `${name}: expected opaque 576x288 RGB PNG flattened on black`);

  const greenLevels = new Set();
  const rgbKeys = new Set();
  let darkPixels = 0;
  let litPixels = 0;
  let markLitPixels = 0;
  let textLitPixels = 0;
  const total = info.width * info.height;

  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const idx = (y * info.width + x) * 3;
      const r = data[idx], g = data[idx + 1], b = data[idx + 2];
      greenLevels.add(g);
      rgbKeys.add((r << 16) | (g << 8) | b);
      if (g === 0) darkPixels++;
      else {
        litPixels++;
        if (x >= 96 && x < 240 && y >= 96 && y < 192) markLitPixels++;
        if (x >= 252 && x < 560 && y >= 104 && y < 192) textLitPixels++;
      }
    }
  }

  // pre-startup may legitimately be blank in the simulator before createStartUpPageContainer is called.
  if (name !== 'pre-startup') {
    assert.ok(rgbKeys.size >= 2,
      `GUARD FAILED (${name}): single-colour image detected (${rgbKeys.size} distinct RGB value)`);
    assert.ok(darkPixels > total * 0.5,
      `GUARD FAILED (${name}): flat/unflattened capture (only ${darkPixels}/${total} dark background px)`);
    assert.ok(litPixels >= 100,
      `GUARD FAILED (${name}): blank capture (only ${litPixels} lit px across display)`);
  }
  if (/^(day|night|dim14|slow)-f\d+$/.test(name)) {
    assert.ok(markLitPixels >= 20,
      `GUARD FAILED (${name}): Jarvis mark missing in 144x96 boot box (${markLitPixels} lit px)`);
    assert.ok(textLitPixels >= 40,
      `GUARD FAILED (${name}): native boot text missing right of mark (${textLitPixels} lit px)`);
    if (name.startsWith('day-f') && Number(name.split('f')[1]) >= 8) {
      assert.ok(greenLevels.size >= 3,
        `GUARD FAILED (${name}): Day capture must preserve multi-level shading (got ${greenLevels.size})`);
    }
  }

  return {
    data,
    stats: {
      distinctRgb: rgbKeys.size,
      distinctGreen: greenLevels.size,
      darkPixels,
      litPixels,
      markLitPixels,
      textLitPixels,
    },
  };
}

function diffMarkRegion(a, b) {
  let changed = 0;
  for (let y = 96; y < 192; y++) {
    for (let x = 96; x < 240; x++) {
      const idx = (y * 576 + x) * 3 + 1;
      if (a[idx] !== b[idx]) changed++;
    }
  }
  return changed;
}

async function boostDim14(flatPngBuf) {
  const { data, info } = await sharp(flatPngBuf).raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.from(data);
  for (let i = 0; i < out.length; i += info.channels) {
    const g = out[i + 1];
    if (g > 0) {
      out[i] = Math.min(255, Math.round(out[i] * 3.2));
      out[i + 1] = Math.min(255, Math.max(128, Math.round(g * 3.8)));
      out[i + 2] = Math.min(255, Math.round(out[i + 2] * 3.2));
    }
  }
  return sharp(out, { raw: info }).png().toBuffer();
}

async function runServer() {
  const { createServer } = await import('../app/node_modules/vite/dist/node/index.js');
  const { address: host } = await lookup('localhost', { family: 4 });
  const port = Number(process.env.BOOT_JARVIS_PROTO_PORT || 8831);
  const simulatorPort = Number(process.env.BOOT_JARVIS_SIM_PORT || 9941);
  const output = fileURLToPath(new URL('../.local/boot-jarvis-sim/out/', import.meta.url));
  const root = fileURLToPath(new URL('../', import.meta.url));
  const frames = new Map();
  const rawRgbCache = new Map();
  const captureStats = {};
  await mkdir(output, { recursive: true });

  async function screenshot(name) {
    assert.match(name, /^(pre-startup|bootstrap|first-screen|slow-hud|(day|night|dim14|slow)-f\d+)$/);
    const response = await fetch(`http://${host}:${simulatorPort}/api/screenshot/glasses`);
    assert.ok(response.ok, `Simulator screenshot ${name}: ${response.status}`);
    const rawBytes = Buffer.from(await response.arrayBuffer());
    const meta = await sharp(rawBytes).metadata();
    assert.deepEqual([meta.width, meta.height], [576, 288]);

    // Even Hub Simulator 0.9.5 encodes optical waveguide brightness in RGBA alpha over solid (0, 255, 0).
    // Flatten onto black (#000000) so saved PNGs carry the true visible glasses output.
    const flatPng = await sharp(rawBytes)
      .flatten({ background: '#000000' })
      .removeAlpha()
      .png()
      .toBuffer();

    const { data, stats } = await analyzeAndGuardBootCapture(name, flatPng);
    frames.set(name, flatPng);
    rawRgbCache.set(name, data);
    captureStats[name] = stats;
    await writeFile(`${output}/${name}.png`, flatPng);
  }

  function verifyMotion() {
    const diffs = [];
    for (let i = 1; i < 14; i++) {
      const d = diffMarkRegion(rawRgbCache.get(`day-f${i - 1}`), rawRgbCache.get(`day-f${i}`));
      assert.ok(d >= 15, `GUARD FAILED: day-f${i - 1} -> day-f${i} mark barely changed (${d} px)`);
      diffs.push(d);
    }
    const nightDiff = diffMarkRegion(rawRgbCache.get('night-f4'), rawRgbCache.get('night-f8'));
    const dimDiff = diffMarkRegion(rawRgbCache.get('dim14-f4'), rawRgbCache.get('dim14-f8'));
    assert.ok(nightDiff >= 20, `GUARD FAILED: night-f4 -> night-f8 diff too small (${nightDiff} px)`);
    assert.ok(dimDiff >= 20, `GUARD FAILED: dim14-f4 -> dim14-f8 diff too small (${dimDiff} px)`);
    return {
      dayMinChangedPx: Math.min(...diffs),
      dayMaxChangedPx: Math.max(...diffs),
      nightChangedPx: nightDiff,
      dim14ChangedPx: dimDiff,
    };
  }

  async function buildStripAndGif(result, motion) {
    const scaleFull = async (name, w, h, boost = false) => {
      let src = frames.get(name);
      if (boost) src = await boostDim14(src);
      return sharp(src).resize(w, h, { kernel: 'nearest' }).png().toBuffer();
    };
    const cropLockup = async (name, boost = false) => {
      let src = frames.get(name);
      if (boost) src = await boostDim14(src);
      // Crop around centered Jarvis mark + "Starting HUD Desk / Connecting..." lockup
      return sharp(src).extract({ left: 84, top: 84, width: 384, height: 120 }).png().toBuffer();
    };

    const composites = [];
    const texts = [];
    const BW = 1220, BH = 930;

    // Top row: full 576x288 real simulator captures — Boot Animation hero frame (left) & First Screen handoff (right)
    const heroLeft = await scaleFull('day-f8', 576, 288, false);
    const heroRight = await scaleFull('first-screen', 576, 288, false);
    composites.push({ input: heroLeft, left: 24, top: 86 });
    composites.push({ input: heroRight, left: 620, top: 86 });
    texts.push(`<text x="24" y="76" fill="#d8f5e0" font-size="13" font-weight="bold" font-family="Consolas,monospace">BOOT ANIMATION · DAY F8 (576×288 1× · 144×96 mark + native text)</text>`);
    texts.push(`<rect x="23" y="85" width="578" height="290" fill="none" stroke="#2c4435"/>`);
    texts.push(`<text x="620" y="76" fill="#d8f5e0" font-size="13" font-weight="bold" font-family="Consolas,monospace">FIRST REAL SCREEN HANDOFF</text>`);
    texts.push(`<rect x="619" y="85" width="578" height="290" fill="none" stroke="#2c4435"/>`);

    // Middle grid: 3×3 progression strips (384×120 lockup crops) across Day, Night, and Dim-14 crisp!
    const grid = [
      { name: 'day-f0', label: 'DAY · F0 (0.00s · Vector plot + cursor)' },
      { name: 'day-f2', label: 'DAY · F2 (0.25s · 3D prism edges)' },
      { name: 'day-f4', label: 'DAY · F4 (0.50s · 3D tumble)' },
      { name: 'day-f6', label: 'DAY · F6 (0.75s · Helical blade shear)' },
      { name: 'day-f8', label: 'DAY · F8 (1.00s · Depth collapse)' },
      { name: 'day-f12', label: 'DAY · F12 (1.50s · 3D Frosted Iris)' },
      { name: 'night-f6', label: 'NIGHT · F6 (L12 crisp outline mask)' },
      { name: 'dim14-f6', label: 'DIM-14 · F6 (solid L2 boosted, L1=0)', boost: true },
      { name: 'dim14-f12', label: 'DIM-14 · F12 (solid L2 boosted, L1=0)', boost: true },
    ];
    for (let i = 0; i < grid.length; i++) {
      const item = grid[i];
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = 24 + col * 396;
      const y = 414 + row * 144;
      composites.push({ input: await cropLockup(item.name, !!item.boost), left: x, top: y });
      texts.push(`<text x="${x}" y="${y - 6}" fill="#bfe3cb" font-size="11.5" font-family="Consolas,monospace">${item.label}</text>`);
      texts.push(`<rect x="${x - 1}" y="${y - 1}" width="386" height="122" fill="none" stroke="#22362a"/>`);
    }

    const m = result.metrics;
    const benchSummary = m.timings.map(t => `${t.mode} ${t.startupMs}ms (${t.frames} boot frames)`).join(' · ');
    const footerLines = [
      `Official G2 Simulator 0.9.5 (SIMULATOR SPEED — physical G2 &lt;=192×96 measured ~120–125 ms / ~8 fps; pre-startup screen lit px: ${captureStats['pre-startup'].litPixels})`,
      `Sim 144×96 write: median ${m.simFrameMedianMs} ms · Day mark diff/frame: ${motion.dayMinChangedPx}–${motion.dayMaxChangedPx} px · Dim-14 L1: ${m.dim14L1} px (L2: ${m.dim14L2} px) · maxConcurrent: ${m.maxConcurrent}`,
      `Simulated timing (${m.bridgeMs} ms bridge, ${m.imageDelayMs} ms injected per image): ${benchSummary}`,
    ];

    const bgSvg = Buffer.from(`<svg width="${BW}" height="${BH}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${BW}" height="${BH}" fill="#080e0a"/>
      <text x="24" y="30" fill="#e6f7ec" font-size="20" font-weight="bold" font-family="Arial,sans-serif">HUD Desk — Jarvis Opening Animation (Official G2 Simulator 0.9.5)</text>
      <text x="24" y="50" fill="#8bb098" font-size="12" font-family="Consolas,monospace">SIMULATOR SPEED PREVIEW · Wireframe Resolve (144×96) + Starting HUD Desk · Flattened RGB verified · Day, Night &amp; Dim-14 crisp</text>
      ${texts.join('\n      ')}
      <rect x="24" y="852" width="1172" height="62" rx="5" fill="#0d1711" stroke="#284634"/>
      ${footerLines.map((line, idx) => `<text x="36" y="${871 + idx * 16}" fill="#bfe3cb" font-size="11" font-family="Consolas,monospace">${line}</text>`).join('\n      ')}
    </svg>`);

    await sharp(bgSvg).composite(composites).png().toFile(`${output}/boot-jarvis-strip.png`);

    // Build the GIF from the measured slow-write run (full 576x288 glasses view).
    // and verify EVERY decoded frame for non-flat HUD content and real mark motion!
    const pyScript = `
import os
from PIL import Image, ImageDraw
import numpy as np

out_dir = r"${output.replace(/\\/g, '/')}"

def load_rgb(name):
    im = Image.open(os.path.join(out_dir, name + ".png"))
    if im.mode in ("RGBA", "LA") or "transparency" in im.info:
        bg = Image.new("RGBA", im.size, (0, 0, 0, 255))
        im = Image.alpha_composite(bg, im.convert("RGBA")).convert("RGB")
    else:
        im = im.convert("RGB")
    return im

acks = ${JSON.stringify(m.timings.find(t => t.mode === 'bounded').writes.filter(w => w.captureFrame).map(w => w.ackMs))}
assert len(acks) >= 5, f"Expected at least five visible slow-write frames, got {len(acks)}"
seq = [("bootstrap", "Native startup page", acks[0])]
for i, ack in enumerate(acks):
    duration = acks[i + 1] - ack if i + 1 < len(acks) else ${m.timings.find(t => t.mode === 'bounded').handoffMs + m.bridgeMs} - ack
    seq.append((f"slow-f{i}", f"Opening frame {i + 1}/{len(acks)} acknowledged at {ack} ms", max(20, duration)))
seq.append(("slow-hud", "First screen: Vector Ledger HUD", 1100))

W, H = 576 + 24, 288 + 56
gif_frames = []
durations = []
for name, label, dur in seq:
    canvas = Image.new("RGB", (W, H), (8, 14, 10))
    draw = ImageDraw.Draw(canvas)
    draw.text((12, 8), "G2 SIMULATED TIMING · 50 ms bridge · 120 ms injected per image", fill=(220, 245, 228))
    draw.text((12, 26), label, fill=(145, 220, 168))
    draw.rectangle((11, 43, 12 + 576, 44 + 288), outline=(44, 72, 54))
    canvas.paste(load_rgb(name), (12, 44))
    gif_frames.append(canvas.convert("P", palette=Image.ADAPTIVE, colors=64))
    durations.append(dur)

gif_path = os.path.join(out_dir, "boot-jarvis-open.gif")
gif_frames[0].save(gif_path, save_all=True, append_images=gif_frames[1:], duration=durations, loop=0, optimize=True)

# Post-encode guard: re-open the written GIF and assert EVERY frame has real non-flat pixels and real motion!
check = Image.open(gif_path)
assert getattr(check, "n_frames", 1) == len(seq), f"Expected {len(seq)} GIF frames"
prev_mark = None
mark_diffs = []
for fi in range(check.n_frames):
    check.seek(fi)
    rgb = np.array(check.convert("RGB"))
    panel = rgb[44:44+288, 12:12+576]
    uniq = len(np.unique(panel.reshape(-1, 3), axis=0))
    dark = int((panel[:, :, 1] < 10).sum())
    lit = int((panel[:, :, 1] >= 40).sum())
    if uniq < 2 or dark < panel.shape[0] * panel.shape[1] * 0.5 or lit < 100:
        raise SystemExit(f"GIF GUARD FAILED frame {fi}: uniq={uniq} dark={dark} lit={lit}")
    if 1 <= fi <= len(acks):
        mark = panel[96:192, 96:240, 1]
        if prev_mark is not None:
            d = int((mark != prev_mark).sum())
            if d < 15:
                raise SystemExit(f"GIF GUARD FAILED frame {fi}: mark did not animate ({d} px diff)")
            mark_diffs.append(d)
        prev_mark = mark.copy()
    if fi in (1, len(acks), len(acks) + 1):
        check.convert("RGB").save(os.path.join(out_dir, f"gif-verify-frame-{fi}.png"))

print(f"GIF_GUARD_OK path={gif_path} bytes={os.path.getsize(gif_path)} frames={check.n_frames} mark_diff_px={min(mark_diffs)}..{max(mark_diffs)}")
`;
    execFileSync('python', ['-c', pyScript], { stdio: 'inherit' });
  }

  const server = await createServer({
    root,
    configFile: false,
    server: { host, port, strictPort: true, hmr: false, watch: { ignored: ['**/.local/**'] } },
    plugins: [{
      name: 'boot-jarvis-sim-proto',
      configureServer(vite) {
        vite.middlewares.use(async (req, res, next) => {
          const url = new URL(req.url, `http://${host}:${port}`);
          if (req.method === 'GET' && url.pathname === '/') {
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.end('<!doctype html><meta charset="utf-8"><title>Jarvis Opening Animation G2 Simulator</title>'
              + '<p id="status">Waiting for official G2 simulator…</p>'
              + '<script type="module" src="/scripts/boot-jarvis-fixture.mjs"></script>');
            return;
          }
          if (req.method !== 'POST' || !['/capture', '/results'].includes(url.pathname)) {
            next();
            return;
          }
          try {
            if (url.pathname === '/capture') {
              await screenshot(url.searchParams.get('name'));
            } else {
              const chunks = [];
              for await (const chunk of req) chunks.push(chunk);
              const result = JSON.parse(Buffer.concat(chunks).toString());
              const motion = verifyMotion();
              await buildStripAndGif(result, motion);
              await writeFile(`${output}/results.json`, JSON.stringify({
                ...result,
                motion,
                captureCount: Object.keys(captureStats).length,
                preStartupStats: captureStats['pre-startup'],
                sampleStats: {
                  bootstrap: captureStats.bootstrap,
                  'day-f0': captureStats['day-f0'],
                  'day-f8': captureStats['day-f8'],
                  'day-f12': captureStats['day-f12'],
                  'night-f6': captureStats['night-f6'],
                  'dim14-f6': captureStats['dim14-f6'],
                  'first-screen': captureStats['first-screen'],
                },
              }, null, 2) + '\n');
              console.log('BOOT_JARVIS_DONE');
            }
            res.end('OK');
          } catch (error) {
            console.error(error);
            res.statusCode = 500;
            res.end(error.message);
          }
        });
      },
    }],
  });
  await server.listen();
  console.log(`BOOT_JARVIS_READY http://localhost:${port}/ sim=${simulatorPort}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await runServer();
}
