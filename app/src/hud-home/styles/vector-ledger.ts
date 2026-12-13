// Vector Ledger (track 1; Eugene, 2026-12-11): the editor's designs (docs/hud-home/designs/, now v1.2) drawn by the
// editor's own renderer (hud-pure.mjs drawHud + applyGlow). The style object only adapts it to the HudStyle contract.
import type { HudContext, HudDesign, HudPixelFont, HudRenderer, HudReport, HudSlot } from '../hud-pure.mjs';
import { HUD_DESIGN, HUD_DESIGN_FILE, HUD_DESIGN_STYLE } from '../hud-design';
import type { HudStyle, HudStyleFrame, HudTextSize } from './types';

// Visible-element Settings headings for Vector Ledger (non-overlapping Upper/Middle/Lower bands).
const VECTOR_LEDGER_GROUPS: Record<string, string> = {
  modules: ':rail',
  time: 'upperLeft:clock',
  nyse: 'upperRight:readout',
  spx: 'upperLeft:dial',
  hkex: 'upperRight:dial',
  ndx: 'middleLeft:dial',
  hsi: 'middleRight:dial',
  nvda: 'middleLeft:box',
  tcnt: 'middleRight:box',
  nvdac: 'middleLeft:bar',
  tcntc: 'middleRight:bar',
  msgs: 'lowerLeft:list',
  agenda: 'lowerRight:list',
  spxarc: 'lower:arc',
};

// Cached CJK bitmap glyphs (from hud.FONTS.terminus) so smooth outline text at Large/Larger still draws CJK crisply.
type CjkGlyph = { adv: number; w: number; h: number; xo: number; yo: number; rows: number[]; bits: number };
const cjkCache = new WeakMap<HudRenderer, Map<number, CjkGlyph>>();
function cjkTable(hud: HudRenderer): Map<number, CjkGlyph> {
  const cached = cjkCache.get(hud);
  if (cached) return cached;
  const map = new Map<number, CjkGlyph>();
  const fonts: HudPixelFont[] = hud.FONTS ? Object.values(hud.FONTS) : [];
  const ordered = [...fonts].sort((a, b) => (a.id === 'terminus' ? -1 : b.id === 'terminus' ? 1 : 0));
  for (const f of ordered) {
    if (!f?.glyphs) continue;
    for (const entry of f.glyphs.split(';')) {
      const colon = entry.indexOf(':');
      if (colon < 0) continue;
      const cp = parseInt(entry.slice(0, colon), 16);
      if (cp <= 0x7e || cp === 0xb0 || cp === 0xb7 || cp === 0x2026 || map.has(cp)) continue;
      const p = entry.slice(colon + 1).split(',');
      if (p.length < 6) continue;
      const w = +p[1], h = +p[2], bits = 8 * Math.ceil(w / 8), digits = bits / 4;
      const rows: number[] = [];
      for (let i = 0; i < h; i++) rows.push(parseInt(p[5].slice(i * digits, i * digits + digits), 16) || 0);
      map.set(cp, { adv: +p[0], w, h, xo: +p[3], yo: +p[4], rows, bits });
    }
    if (map.size > 0) break;
  }
  cjkCache.set(hud, map);
  return map;
}

const hasWideChar = (s: string) => /[^\x20-\x7e\u00b0\u00b7\u2026]/.test(s);

// Wrap ctx.fillText when drawing smooth outline text at Large/Larger so non-ASCII characters (CJK) render from the
// bundled bitmap table instead of falling back to system fonts or tofu boxes. Uses a plain wrapper object (no Proxy)
// so native CanvasRenderingContext2D setters in @napi-rs/canvas and WebViews work identically.
function cjkAwareContext(ctx: HudContext, hud: HudRenderer): HudContext {
  const cjk = cjkTable(hud);
  if (!cjk.size) return ctx;
  return {
    get fillStyle() { return ctx.fillStyle; },
    set fillStyle(v) { ctx.fillStyle = v; },
    get strokeStyle() { return ctx.strokeStyle; },
    set strokeStyle(v) { ctx.strokeStyle = v; },
    get lineWidth() { return ctx.lineWidth; },
    set lineWidth(v) { ctx.lineWidth = v; },
    get font() { return ctx.font; },
    set font(v) { ctx.font = v; },
    get textBaseline() { return ctx.textBaseline; },
    set textBaseline(v) { ctx.textBaseline = v; },
    get textAlign() { return ctx.textAlign; },
    set textAlign(v) { ctx.textAlign = v; },
    get fontKerning() { return ctx.fontKerning; },
    set fontKerning(v) { ctx.fontKerning = v; },
    get lineCap() { return ctx.lineCap; },
    set lineCap(v) { ctx.lineCap = v; },
    get lineJoin() { return ctx.lineJoin; },
    set lineJoin(v) { ctx.lineJoin = v; },
    save() { ctx.save(); },
    restore() { ctx.restore(); },
    fillRect(x, y, w, h) { ctx.fillRect(x, y, w, h); },
    beginPath() { ctx.beginPath(); },
    moveTo(x, y) { ctx.moveTo(x, y); },
    lineTo(x, y) { ctx.lineTo(x, y); },
    arc(x, y, r, s, e) { ctx.arc(x, y, r, s, e); },
    closePath() { ctx.closePath(); },
    stroke() { ctx.stroke(); },
    fill() { ctx.fill(); },
    fillText(str: string, x: number, y: number) {
      if (!hasWideChar(str)) { ctx.fillText(str, x, y); return; }
      const m = /(\d+(?:\.\d+)?)px/.exec(String(ctx.font || ''));
      const em = m ? +m[1] : 9;
      const monoAdv = em * 0.6;
      let pen = x;
      let buf = '';
      let bufX = x;
      const flush = () => { if (buf) { ctx.fillText(buf, bufX, y); buf = ''; } };
      for (const ch of Array.from(str)) {
        const cp = ch.codePointAt(0)!;
        if (cp <= 0x7e || cp === 0xb0 || cp === 0xb7 || cp === 0x2026) {
          if (!buf) bufX = pen;
          buf += ch;
          pen += monoAdv;
        } else {
          flush();
          const g = cjk.get(cp);
          if (g) {
            const gx = Math.round(pen + g.xo);
            const gy = Math.round(y - g.h - g.yo);
            for (let r = 0; r < g.h; r++) {
              const row = g.rows[r];
              if (!row) continue;
              for (let c = 0; c < g.w; c++) {
                if (!((row >>> (g.bits - 1 - c)) & 1)) continue;
                let e = c;
                while (e + 1 < g.w && ((row >>> (g.bits - 2 - e)) & 1)) e++;
                ctx.fillRect(gx + c, gy + r, e - c + 1, 1);
                c = e;
              }
            }
            pen += g.adv;
          }
        }
      }
      flush();
    },
  };
}

// Build a scaled copy of Vector Ledger's design for Large (+15%) and Larger (+30%):
// - Clock ('time', 12.375 px) stays unchanged.
// - All Scientifica pixel-font text switches to smooth Blex Mono 400 (never non-integer bitmap scaling).
// - Lists expand inward below keepClear (y > 199) and drop rows so zero Demo lines clip and nothing overlaps.
function scaledVectorLedgerDesign(design: HudDesign, size: HudTextSize, hud: HudRenderer): HudDesign {
  const isLarger = size === 'larger';
  // Normal Scientifica is 5 px wide / 7 px tall; smooth Blex Mono 400 at 6.4 / 7.2 px gives a clear +15% / +30% step.
  const valCap = isLarger ? 7.2 : 6.4;
  const lblCap = isLarger ? 6.2 : 5.8;
  const railScale = isLarger ? 1.3 : 1.15;
  const baseFontSize = design.global.fontSize || 5.5;
  const clockCap = baseFontSize * 2.25; // 12.375 px — stays unchanged
  const isPixelFont = (id: string) => {
    const resolved = id || design.global.font;
    return !hud.isVector(resolved);
  };
  const isPixelLabel = (id: string) => {
    const resolved = id || design.global.labelFont;
    return !hud.isVector(resolved);
  };
  const bumpBright = (b: number) => (b >= 10 ? Math.min(15, Math.max(b, 14)) : b);

  const slots: HudSlot[] = design.slots.map(s => {
    const next: HudSlot = { ...s };
    if (s.id === 'time') {
      // Keep the big clock identical in size and weight.
      next.font = s.font || 'blexmono';
      next.scale = clockCap / valCap;
      next.weight = s.weight || design.global.weight;
      return next;
    }
    if (s.kind === 'modules') {
      next.font = s.font || 'robotomono';
      next.scale = (baseFontSize * s.scale * railScale) / valCap;
      next.weight = s.weight || design.global.weight;
      next.y = isLarger ? 11 : 10;
      return next;
    }
    if (isPixelFont(s.font)) next.font = 'blexmono';
    if (isPixelLabel(s.labelFont)) next.labelFont = 'blexmono';
    // Keep outline small text crisp at >= 10 contrast while preserving dimmed offline/missing slots (b <= 6).
    next.brightness = bumpBright(s.brightness);

    if (s.kind === 'dial') {
      next.scale = isLarger ? (6.4 / valCap) : (6.0 / valCap);
      if (isLarger) next.y = s.y < 50 ? 25 : 84;
      return next;
    }
    if (s.id === 'nyse') {
      next.w = isLarger ? 136 : 122;
      next.x = isLarger ? 482 : 486;
      return next;
    }
    if (s.kind === 'readout' && s.style === 'box') {
      const w = isLarger ? 88 : 78;
      const dx = (w - Number(s.w ?? w)) / 2;
      next.w = w;
      next.x = s.x < 288 ? s.x + dx : s.x - dx;
      return next;
    }
    if (s.kind === 'bar') {
      const w = isLarger ? 144 : 136;
      const dx = (w - Number(s.w ?? w)) / 2;
      next.w = w;
      next.x = s.x < 288 ? s.x + dx : s.x - dx;
      return next;
    }
    if (s.kind === 'list') {
      const w = isLarger ? 214 : 192;
      next.w = w;
      next.x = s.x < 288 ? Math.round(4 + w / 2) : Math.round(572 - w / 2);
      next.lines = isLarger ? 4 : 6;
      next.y = isLarger ? 229 : 240;
      return next;
    }
    if (s.kind === 'arc') {
      next.y = isLarger ? 257 : 258;
      next.scale = isLarger ? (6.4 / valCap) : (6.0 / valCap);
      if (isLarger && typeof s.span === 'number') next.span = Math.min(s.span, 34);
      return next;
    }
    return next;
  });

  return {
    ...design,
    global: {
      ...design.global,
      font: 'blexmono',
      fontSize: valCap,
      weight: 400,
      labelFont: 'blexmono',
      labelSize: lblCap,
      labelWeight: 400,
    },
    slots,
  };
}

// The bundled design, validated by the renderer itself (an invalid file fails at start, not on the glasses).
export function vectorLedger(hud: HudRenderer): HudStyle {
  const base: HudDesign = hud.validateDesign(HUD_DESIGN);
  const design: HudDesign = {
    ...base,
    slots: base.slots.map(s => (VECTOR_LEDGER_GROUPS[s.id] ? { ...s, group: VECTOR_LEDGER_GROUPS[s.id] } : s)),
  };
  return {
    id: 'vector-ledger',
    name: HUD_DESIGN_STYLE,
    track: 1,
    design,
    resetLabel: HUD_DESIGN_FILE.replace(/-[a-z]+\.json$/, ''),   // 'v1.2-investor.json' -> 'v1.2'
    draw: (ctx, frame): HudReport => {
      const size = frame.textSize ?? 'normal';
      if (size === 'normal') return frame.hud.drawHud(ctx, frame.data, frame.design);
      const scaled = scaledVectorLedgerDesign(frame.design, size, frame.hud);
      return frame.hud.drawHud(cjkAwareContext(ctx, frame.hud), frame.data, scaled);
    },
    post: (rgba, w, h, frame) => { if (!frame.night) frame.hud.applyGlow(rgba, w, h, frame.design); },
  };
}
