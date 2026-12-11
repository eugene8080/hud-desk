// Shared contrast check for Track 2 HUD styles (2026-12-11): verifies that every text run on a
// 16-level G2 frame sits at least `minContrast` levels (default 8) above the fill around it, or
// at least `minContrast` levels below for an inverted knockout pill (dark text on a bright pill),
// and that non-inverted panel fills stay dark (<= maxFill, default 3).
import assert from 'node:assert/strict';

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function measureTextContrast(pixels, report, { width = 576, height = 288 } = {}) {
  const levels = new Uint8Array(pixels.length);
  for (let i = 0; i < pixels.length; i++) levels[i] = Math.round(pixels[i] / 17);

  return report.texts.map(t => {
    const x0 = Math.max(0, Math.floor(t.x0));
    const y0 = Math.max(0, Math.floor(t.y0));
    const x1 = Math.min(width - 1, Math.ceil(t.x1));
    const y1 = Math.min(height - 1, Math.ceil(t.y1));

    const inside = [];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) inside.push(levels[y * width + x]);
    }
    const ring = [];
    for (let y = Math.max(0, y0 - 1); y <= Math.min(height - 1, y1 + 1); y++) {
      for (let x = Math.max(0, x0 - 1); x <= Math.min(width - 1, x1 + 1); x++) {
        if (x >= x0 && x <= x1 && y >= y0 && y <= y1) continue;
        ring.push(levels[y * width + x]);
      }
    }

    const ringMed = median(ring.length ? ring : inside);
    const inverted = ringMed >= 9;
    const fill = ringMed;

    const strokes = inverted
      ? inside.filter(v => v <= fill - 3)
      : inside.filter(v => v >= fill + 3);
    const sorted = [...inside].sort((a, b) => a - b);
    const ink = strokes.length
      ? median(strokes)
      : (inverted ? (sorted[0] ?? fill) : (sorted[sorted.length - 1] ?? fill));
    const contrast = inverted ? (fill - ink) : (ink - fill);

    return { slot: t.slot, text: t.text, fill, ink, contrast, inverted, strokePx: strokes.length };
  });
}

export function assertTextContrast(pixels, report, { width = 576, height = 288, minContrast = 10, maxFill = 2, label = '' } = {}) {
  const rows = measureTextContrast(pixels, report, { width, height });
  const failures = rows.filter(r => r.contrast < minContrast || (!r.inverted && r.fill > maxFill));
  assert.equal(
    failures.length,
    0,
    `${label ? `${label}: ` : ''}${failures.length} text run(s) failed contrast >= ${minContrast} / fill <= ${maxFill}:\n` +
      failures.map(f => `  ${f.slot} ${JSON.stringify(f.text)} fill=${f.fill} ink=${f.ink} contrast=${f.contrast}${f.inverted ? ' (INV)' : ''}`).join('\n'),
  );
  return rows;
}
