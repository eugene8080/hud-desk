// Official G2 simulator 0.9.5 verification server for the bottom-left spinning 3D Frosted Iris.
// Captures real glasses screenshots via /api/screenshot/glasses, flattens simulator RGBA alpha
// onto black (#000000) before saving, enforces single-colour & iris-motion pixel guards on every
// PNG and every decoded GIF frame, and builds a strip and GIF for the selected HUD style.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { lookup } from 'node:dns/promises';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const CAPTURE_STYLES = {
  'vector-ledger': { title: 'Vector Ledger', folder: 'vl-iris', iris: { x: 10, y: 262, w: 20, h: 24 } },
  'capital-maven': { title: 'Capital Maven', folder: 'cm-iris', iris: { x: 10, y: 258, w: 20, h: 30 } },
  'rain-archive': { title: 'Archival Index', folder: 'archive-iris', iris: { x: 46, y: 254, w: 20, h: 19 } },
  'phosphor-strata': { title: 'Phosphor Strata', folder: 'phosphor-iris', iris: { x: 51, y: 240, w: 20, h: 19 } },
  'veil-meridian': { title: 'Veil Meridian', folder: 'veil-iris', iris: { x: 56, y: 232, w: 20, h: 19 } },
  'smoked-optics': { title: 'Smoked Optics', folder: 'optics-iris', iris: { x: 32, y: 252, w: 20, h: 19 } },
  'prism-chassis': { title: 'Prism Chassis', folder: 'prism-iris', iris: { x: 196, y: 268, w: 20, h: 20 } },
};

// Guard: fail immediately if any captured PNG is single-colour, blank, or missing the Frosted Iris.
export async function analyzeAndGuardCapture(name, flatPngBuf, iris = CAPTURE_STYLES['vector-ledger'].iris) {
  const { data, info } = await sharp(flatPngBuf).raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height, info.channels], [576, 288, 3],
    `${name}: expected opaque 576x288 RGB PNG flattened on black`);

  const greenLevels = new Set();
  const rgbKeys = new Set();
  let darkPixels = 0;
  let litPixels = 0;
  let irisLitPixels = 0;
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
        if (iris && x >= iris.x && x < iris.x + iris.w && y >= iris.y && y < iris.y + iris.h) irisLitPixels++;
      }
    }
  }

  assert.ok(rgbKeys.size >= 2,
    `GUARD FAILED (${name}): single-colour image detected (${rgbKeys.size} distinct RGB value)`);
  if (name.startsWith('day-')) {
    assert.ok(greenLevels.size >= 4,
      `GUARD FAILED (${name}): Day capture must have >= 4 distinct levels (got ${greenLevels.size})`);
  }
  assert.ok(darkPixels > total * 0.5,
    `GUARD FAILED (${name}): flat/unflattened capture (only ${darkPixels}/${total} dark background px)`);
  assert.ok(litPixels >= 500,
    `GUARD FAILED (${name}): blank capture (only ${litPixels} lit px across HUD)`);
  if (iris) assert.ok(irisLitPixels >= 30,
    `GUARD FAILED (${name}): Frosted Iris missing in bottom-left box (${irisLitPixels} lit px)`);

  return {
    data,
    stats: {
      distinctRgb: rgbKeys.size,
      distinctGreen: greenLevels.size,
      darkPixels,
      litPixels,
      irisLitPixels,
    },
  };
}

function diffIrisRegion(a, b, iris) {
  let changed = 0;
  for (let y = iris.y; y < iris.y + iris.h; y++) {
    for (let x = iris.x; x < iris.x + iris.w; x++) {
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
      out[i + 1] = Math.min(255, Math.max(120, Math.round(g * 3.4)));
      out[i + 2] = Math.min(255, Math.round(out[i + 2] * 3.2));
    }
  }
  return sharp(out, { raw: info }).png().toBuffer();
}

async function runServer() {
  const { createServer } = await import('../app/node_modules/vite/dist/node/index.js');
  const { address: host } = await lookup('localhost', { family: 4 });
  const port = Number(process.env.VL_IRIS_PROTO_PORT || 8827);
  const simulatorPort = Number(process.env.VL_IRIS_SIM_PORT || 9937);
  const styleId = process.env.HUD_IRIS_STYLE ?? 'vector-ledger';
  const captureStyle = CAPTURE_STYLES[styleId];
  assert.ok(captureStyle, `Unsupported HUD_IRIS_STYLE: ${styleId}`);
  const perspective = process.env.HUD_IRIS_PERSPECTIVE ?? 'full';
  assert.ok(['off', 'subtle', 'full'].includes(perspective), 'Unsupported HUD_IRIS_PERSPECTIVE');
  const prism = styleId === 'prism-chassis';
  const { iris } = captureStyle;
  const title = prism ? `${captureStyle.title} (${perspective})` : captureStyle.title;
  const folder = prism ? `${captureStyle.folder}-${perspective}` : captureStyle.folder;
  const panelLeft = prism ? 144 : 0;
  const output = fileURLToPath(new URL(`../.local/${folder}-sim/out/`, import.meta.url));
  const root = fileURLToPath(new URL('../', import.meta.url));
  const frames = new Map();
  const rawRgbCache = new Map();
  const captureStats = {};
  await mkdir(output, { recursive: true });

  async function screenshot(name) {
    assert.match(name, /^(day|night|dim14)-(idle-\d+|wake-\d+|live-\d+|settled)$/);
    const response = await fetch(`http://${host}:${simulatorPort}/api/screenshot/glasses`);
    assert.ok(response.ok, `Simulator screenshot ${name}: ${response.status}`);
    const rawBytes = Buffer.from(await response.arrayBuffer());
    const meta = await sharp(rawBytes).metadata();
    assert.deepEqual([meta.width, meta.height], [576, 288]);

    // Even Hub Simulator 0.9.5 encodes optical waveguide brightness in the RGBA alpha channel
    // over solid green RGB (0, 255, 0). Always composite onto black (#000000) so saved PNGs
    // carry the real visible HUD rather than a flat green RGB plane.
    const flatPng = await sharp(rawBytes)
      .flatten({ background: '#000000' })
      .removeAlpha()
      .png()
      .toBuffer();

    const { data, stats } = await analyzeAndGuardCapture(name, flatPng, iris);
    frames.set(name, flatPng);
    rawRgbCache.set(name, data);
    captureStats[name] = stats;
    await writeFile(`${output}/${name}.png`, flatPng);
  }

  function verifyMotionAcrossCaptures() {
    const motion = {};
    for (const mode of ['day', 'night', 'dim14']) {
      for (const [state, count] of [['idle', 12], ['wake', 3], ['live', 3]]) {
        const prefix = `${mode}-${state}`;
        const diffs = [];
        for (let i = 1; i < count; i++) {
          const d = diffIrisRegion(rawRgbCache.get(`${prefix}-${i - 1}`), rawRgbCache.get(`${prefix}-${i}`), iris);
          assert.ok(d >= 10, `GUARD FAILED: ${prefix}-${i - 1} -> ${prefix}-${i} iris region barely changed (${d} px)`);
          diffs.push(d);
        }
        motion[prefix] = { minChangedPx: Math.min(...diffs), maxChangedPx: Math.max(...diffs) };
      }
    }
    return motion;
  }

  async function buildStripAndGif(result, motion) {
    const cropBL = async (name, boost = false) => {
      let src = frames.get(name);
      if (boost) src = await boostDim14(src);
      return sharp(src).extract({ left: panelLeft, top: 144, width: 288, height: 144 }).png().toBuffer();
    };
    const cropBar2x = async (name, boost = false) => {
      let src = frames.get(name);
      if (boost) src = await boostDim14(src);
      return sharp(src)
        .extract(prism ? { left: 188, top: 218, width: 206, height: 70 } : { left: 6, top: 207, width: 191, height: 77 })
        .resize(372, 124, { fit: "fill", kernel: 'nearest' })
        .png()
        .toBuffer();
    };

    const composites = [];
    const texts = [];

    const location = prism ? 'across fine-2 and fine-3' : 'fine-2';
    const topPanels = [
      { name: 'day-idle-4', title: `DAY (1× ${location})`, boost: false },
      { name: 'night-idle-4', title: `NIGHT (1× ${location})`, boost: false },
      { name: 'dim14-idle-4', title: 'DIM-14 CRISP (1× · L2 boosted for preview)', boost: true },
    ];
    for (let i = 0; i < topPanels.length; i++) {
      const p = topPanels[i];
      const x = 20 + i * 392;
      composites.push({ input: await cropBL(p.name, p.boost), left: x, top: 82 });
      texts.push(`<text x="${x}" y="74" fill="#d8f5e0" font-size="13" font-weight="bold" font-family="Consolas,monospace">${p.title}</text>`);
      texts.push(`<rect x="${x - 1}" y="81" width="290" height="146" fill="none" stroke="#2c4435"/>`);
    }

    const grid = [
      ['idle-2', 'IDLE (10°/f)'],
      ['wake-1', 'WAKE (18°/f)'],
      ['live-2', 'LIVE (18°/f)'],
      ['settled', 'SETTLED (0°)'],
    ].flatMap(([frame, state]) => [
      { name: `day-${frame}`, label: `DAY · ${state}` },
      { name: `night-${frame}`, label: `NIGHT · ${state}` },
      { name: `dim14-${frame}`, label: `DIM-14 · ${state}`, boost: true },
    ]);

    for (let i = 0; i < grid.length; i++) {
      const item = grid[i];
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = 20 + col * 392;
      const y = 266 + row * 150;
      composites.push({ input: await cropBar2x(item.name, !!item.boost), left: x, top: y });
      texts.push(`<text x="${x}" y="${y - 6}" fill="#bfe3cb" font-size="11.5" font-family="Consolas,monospace">${item.label}</text>`);
      texts.push(`<rect x="${x - 1}" y="${y - 1}" width="374" height="126" fill="none" stroke="#22362a"/>`);
    }

    const m = result.metrics;
    const daySt = captureStats['day-idle-0'];
    const footerLines = [
      `Official G2 Simulator 0.9.5 (SIMULATOR SPEED — physical G2 measured ~145–150 ms / ~6.7–6.9 fps per 288×144 fine-2 tile)`,
      `Sim fine-2: median ${m.simFine2MedianMs} ms · Day distinct levels: ${daySt.distinctGreen} (${daySt.litPixels} lit px) · Iris diff/frame: ${motion['day-idle'].minChangedPx}–${motion['day-idle'].maxChangedPx} px · Dim-14 L1: ${m.dim14L1} px (L2: ${m.dim14L2} px) · keepClear: ${m.keepClearLit} px`,
      `Interleaving check: max concurrent = ${m.interleave.maxConcurrent} · sequence = ${m.interleave.order.join(' → ')} (other quadrants landed in &lt;= 2 frames)`,
    ];

    const BW = 1200, BH = 924;
    const bgSvg = Buffer.from(`<svg width="${BW}" height="${BH}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${BW}" height="${BH}" fill="#080e0a"/>
      <text x="20" y="30" fill="#e6f7ec" font-size="20" font-weight="bold" font-family="Arial,sans-serif">${title} — Frosted Iris (Official G2 Simulator 0.9.5)</text>
      <text x="20" y="49" fill="#8bb098" font-size="12" font-family="Consolas,monospace">SIMULATOR SPEED PREVIEW · ${prism ? 'Iris on fine-2 · steady text crosses into fine-3' : 'Bottom-left fine-2 (288×144)'} · Flattened RGB verified</text>
      ${texts.join('\n      ')}
      <rect x="20" y="857" width="1160" height="54" rx="5" fill="#0d1711" stroke="#284634"/>
      ${footerLines.map((line, idx) => `<text x="32" y="${874 + idx * 14}" fill="#bfe3cb" font-size="10.4" font-family="Consolas,monospace">${line}</text>`).join('\n      ')}
    </svg>`);

    await sharp(bgSvg).composite(composites).png().toFile(`${output}/${folder}-strip.png`);

    // Build animated GIF from flattened opaque RGB PNGs (with explicit alpha_composite safety if RGBA)
    // and run a strict post-encode verification pass on every decoded GIF frame!
    const pyScript = `
import os
from PIL import Image, ImageDraw
import numpy as np

out_dir = r"${output.replace(/\\/g, '/')}"

def load_bl(name, boost=False):
    im = Image.open(os.path.join(out_dir, name + ".png"))
    if im.mode in ("RGBA", "LA") or "transparency" in im.info:
        bg = Image.new("RGBA", im.size, (0, 0, 0, 255))
        im = Image.alpha_composite(bg, im.convert("RGBA")).convert("RGB")
    else:
        im = im.convert("RGB")
    crop = im.crop((${panelLeft}, 144, ${panelLeft + 288}, 288))
    if boost:
        arr = np.array(crop, dtype=np.uint16)
        lit = arr[:, :, 1] > 0
        arr[lit, 0] = np.minimum(255, (arr[lit, 0] * 32) // 10)
        arr[lit, 1] = np.minimum(255, np.maximum(120, (arr[lit, 1] * 35) // 10))
        arr[lit, 2] = np.minimum(255, (arr[lit, 2] * 32) // 10)
        crop = Image.fromarray(arr.astype(np.uint8), "RGB")
    return crop.resize((432, 216), Image.NEAREST)

seq = []
for i in range(12):
    label = "NEW MESSAGE" if i >= 6 else "IDLE"
    seq.append((f"day-idle-{i}", f"night-idle-{i}", f"dim14-idle-{i}", f"{label} 10deg/f ({i+1}/12)", 145))
for i in range(3):
    seq.append((f"day-wake-{i}", f"night-wake-{i}", f"dim14-wake-{i}", f"WAKE 18deg/f ({i+1}/3)", 145))
for i in range(3):
    seq.append((f"day-live-{i}", f"night-live-{i}", f"dim14-live-{i}", "LIVE 18deg/f Open Markets", 145))
seq.append(("day-settled", "night-settled", "dim14-settled", "SETTLED 0deg aperture lock", 1100))

gif_frames = []
durations = []
W, H = 432 * 3 + 48, 216 + 76
for d_name, n_name, m_name, status, dur in seq:
    canvas = Image.new("RGB", (W, H), (8, 14, 10))
    draw = ImageDraw.Draw(canvas)
    draw.text((12, 8), f"${title} · Official G2 Simulator 0.9.5 (SIMULATOR SPEED · 145ms/f ~6.9fps G2 target) | {status}", fill=(220, 245, 228))
    labels = ["DAY (1.5x ${location})", "NIGHT (1.5x ${location})", "DIM-14 CRISP (L2 boosted, L1=0)"]
    imgs = [load_bl(d_name, False), load_bl(n_name, False), load_bl(m_name, True)]
    for idx, (lab, im) in enumerate(zip(labels, imgs)):
        x = 12 + idx * (432 + 12)
        draw.text((x, 30), lab, fill=(155, 215, 175))
        draw.rectangle((x - 1, 47, x + 432, 47 + 216), outline=(44, 72, 54))
        canvas.paste(im, (x, 48))
    gif_frames.append(canvas.convert("P", palette=Image.ADAPTIVE, colors=64))
    durations.append(dur)

gif_path = os.path.join(out_dir, "${folder}-spin.gif")
gif_frames[0].save(gif_path, save_all=True, append_images=gif_frames[1:], duration=durations, loop=0, optimize=True)

# Post-encode guard: re-open the written GIF and assert EVERY panel of EVERY frame has real non-flat HUD pixels
# and that consecutive spinning frames change inside the iris region!
check = Image.open(gif_path)
assert getattr(check, "n_frames", 1) == len(seq), f"Expected {len(seq)} GIF frames"
prev_iris = [None, None, None]
iris_diffs = []
for fi in range(check.n_frames):
    check.seek(fi)
    rgb = np.array(check.convert("RGB"))
    for p_idx, p_name in enumerate(["DAY", "NIGHT", "DIM14"]):
        x0 = 12 + p_idx * (432 + 12)
        panel = rgb[48:48+216, x0:x0+432]
        uniq = len(np.unique(panel.reshape(-1, 3), axis=0))
        dark = int((panel[:, :, 1] < 10).sum())
        lit = int((panel[:, :, 1] >= 40).sum())
        if uniq < 2 or dark < panel.shape[0] * panel.shape[1] * 0.5 or lit < 200:
            raise SystemExit(f"GIF GUARD FAILED frame {fi} {p_name}: uniq={uniq} dark={dark} lit={lit}")
        # Nearest-neighbour scaling preserves the exact crop coordinates up to rounding.
        x1 = int(${iris.x - panelLeft} * 1.5)
        x2 = int(${iris.x + iris.w - panelLeft} * 1.5)
        y1 = int((${iris.y} - 144) * 1.5)
        y2 = int((${iris.y + iris.h} - 144) * 1.5)
        current = panel[y1:y2, x1:x2, 1]
        if prev_iris[p_idx] is not None and fi in (*range(1, 12), 13, 14, 16, 17):
            d = int((current != prev_iris[p_idx]).sum())
            if d < 15:
                raise SystemExit(f"GIF GUARD FAILED frame {fi} {p_name}: iris did not spin ({d} px diff)")
            iris_diffs.append(d)
        prev_iris[p_idx] = current.copy()
    if fi in (0, 6, 16):
        check.convert("RGB").save(os.path.join(out_dir, f"gif-verify-frame-{fi}.png"))

print(f"GIF_GUARD_OK path={gif_path} bytes={os.path.getsize(gif_path)} frames={check.n_frames} idle_iris_diff_px={min(iris_diffs)}..{max(iris_diffs)}")
`;
    execFileSync('python', ['-c', pyScript], { stdio: 'inherit' });
  }

  const server = await createServer({
    root,
    ...(prism && { cacheDir: `${output}/vite-cache` }),
    configFile: false,
    server: { host, port, strictPort: true, hmr: false, watch: { ignored: ['**/.local/**'] } },
    plugins: [{
      name: 'vl-iris-sim-proto',
      configureServer(vite) {
        vite.middlewares.use(async (req, res, next) => {
          const url = new URL(req.url, `http://${host}:${port}`);
          if (req.method === 'GET' && url.pathname === '/') {
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.end(`<!doctype html><meta charset="utf-8"><title>${title} Frosted Iris G2 Simulator</title>`
              + '<p id="status">Waiting for official G2 simulator…</p>'
              + `<script>history.replaceState(null, '', '?style=${styleId}&perspective=${perspective}');</script>`
              + '<script type="module" src="/scripts/vl-iris-fixture.mjs"></script>');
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
              assert.equal(result.styleId, styleId);
              assert.equal(result.perspective, perspective);
              if (prism) assert.equal(result.companionWrites, 9, 'Three caption changes per display mode on fine-3');
              const motion = verifyMotionAcrossCaptures();
              await buildStripAndGif(result, motion);
              await writeFile(`${output}/results.json`, JSON.stringify({
                ...result,
                motion,
                captureCount: Object.keys(captureStats).length,
                sampleStats: {
                  'day-idle-0': captureStats['day-idle-0'],
                  'day-wake-1': captureStats['day-wake-1'],
                  'night-idle-0': captureStats['night-idle-0'],
                  'dim14-idle-0': captureStats['dim14-idle-0'],
                },
              }, null, 2) + '\n');
              console.log('VL_IRIS_DONE');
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
  console.log(`VL_IRIS_READY http://localhost:${port}/ sim=${simulatorPort}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await runServer();
}
