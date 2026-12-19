// wake-word display (phase 3 of docs/jarvis-navigation.md, 2026-12-16).
//
// One state formatter for every surface and one popup renderer for every surface except the HUD:
// - jarvisPopupLines: the popup text, line 1 `JARVIS` and the state, then the newest heard words (left ellipsis) or the
//   result, wrapped and measured with the caller's font measure (native glasses font or a pixel font).
// - paintJarvisPopupTiles: the bordered box painted into the four pixel tiles of a pixel-drawn page.
// - jarvisPopupBacking: the black, bordered image mounted behind the native popup text on native-text pages.
// - hudJarvisStateOf: the same view as the HUD panel's two rows (row 1 the state, row 2 the newest words).
//
// Eugene (2026-12-16): "a bordered box in the middle of the screen, JARVIS: Navigate to Home, over whatever page is
// showing, so pages need no redesign"; "as soon as I start speaking a longer sentence you cannot see what it heard".
// Evidence for the mechanics: docs/jarvis-popup-spike.md (pixel restore is exact; a native image cannot be removed in
// place, so a native page is rebuilt to close the popup).
import { FINE_TILES, fontHeight, INK_MAX, scaleGlassPixel, SCREEN, Surface, unitOf, type FineFont } from './fine-text';
import type { HudJarvisState } from './hud-home/styles/jarvis-panel';
import { assistantLabel, assistantName, fitWithName } from './assistant-name';

export type JarvisPhase = 'awake' | 'heard' | 'understanding' | 'result' | 'followup';

// What Jarvis shows at one moment. Every surface renders this one value; nothing formats its own Jarvis string.
export type JarvisView = {
  phase: JarvisPhase;
  // The state after "JARVIS" on line 1 (localized): "Say a command", "Understanding…", "Next command?".
  state?: string;
  // The words heard so far. The newest words are shown; the oldest give way to a left ellipsis.
  words?: string;
  // The outcome ("go home", "Not a navigation command", "Could not run command"). It replaces the words.
  result?: string;
  // Numbered page actions on a reader page at wake ("1 Reply   2 More actions"); head-kept, shown under the state.
  hint?: string;
  // Follow-up seconds left ("8s").
  right?: string;
  // Follow-up chatter (speech that was not a command) is drawn dimmer.
  dim?: boolean;
};

export type Measure = (text: string) => number;

// The popup box on the 576 x 288 canvas (spike geometry: centred 276 x 96 at (150, 96)). The box straddles the tile seam
// at y 144 on purpose: line 1 (JARVIS and the state) sits in the top tiles and the heard words in the bottom tiles, so a
// transcript update rewrites only the two bottom tiles (about 300 ms on G2 rather than 600 ms for all four).
export const JARVIS_POPUP = { x: 150, y: 96, width: 276, height: 96, border: 2 } as const;
const SEAM_Y = FINE_TILES[2].yPosition;
// Pixel text: 2 px border + 6 px gap each side.
export const JARVIS_POPUP_PIXEL_TEXT = { x: JARVIS_POPUP.x + 8, width: JARVIS_POPUP.width - 16 } as const;
// Native text: the container sits exactly on the box with 6 px padding (inner 264 x 84 holds three 27 px lines without
// a scroll bar; the spike's 8 px padding showed one). The budget keeps 8 px spare for firmware kerning.
export const JARVIS_POPUP_NATIVE = { padding: 6, maxPx: JARVIS_POPUP.width - 12 - 8, lines: 3 } as const;
export const JARVIS_POPUP_LINES = 3;
// The popup's heading: the assistant's name in capitals ("KRAKORA"), read at draw time (assistant-name.ts).
export const jarvisLabel = (): string => assistantLabel();
const ELLIPSIS = '…';

const clean = (text: string | undefined) => (text ?? '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim();

// Split a word wider than a line into chunks that fit (CJK results and very long tokens have no spaces to break at).
function chunks(word: string, maxPx: number, measure: Measure): string[] {
  if (measure(word) <= maxPx) return [word];
  const out: string[] = [];
  let line = '';
  for (const ch of Array.from(word)) {
    if (line && measure(line + ch) > maxPx) { out.push(line); line = ''; }
    line += ch;
  }
  if (line) out.push(line);
  return out;
}

const tokens = (text: string, maxPx: number, measure: Measure) =>
  clean(text).split(' ').filter(Boolean).flatMap(word => chunks(word, maxPx, measure));

// The end of `text` within maxPx, with a leading ellipsis when anything was dropped. Keeps whole words when it can.
export function keepEnd(text: string, maxPx: number, measure: Measure): string {
  const value = clean(text);
  if (measure(value) <= maxPx) return value;
  const words = value.split(' ');
  while (words.length > 1) {
    words.shift();
    const tail = ELLIPSIS + words.join(' ');
    if (measure(tail) <= maxPx) return tail;
  }
  const chars = Array.from(words[0] ?? '');
  while (chars.length > 1 && measure(ELLIPSIS + chars.join('')) > maxPx) chars.shift();
  return ELLIPSIS + chars.join('');
}

// The start of `text` within maxPx, with a trailing ellipsis when anything was dropped.
export function keepStart(text: string, maxPx: number, measure: Measure): string {
  const value = clean(text);
  if (measure(value) <= maxPx) return value;
  const chars = Array.from(value);
  while (chars.length > 1 && measure(chars.join('').trimEnd() + ELLIPSIS) > maxPx) chars.pop();
  return chars.join('').trimEnd() + ELLIPSIS;
}

// The newest words of a transcript wrapped into at most maxLines lines; a left ellipsis marks dropped older words.
// The last line always ends with the last word heard, so a growing sentence always changes the visible text.
export function wrapNewest(text: string, maxPx: number, measure: Measure, maxLines: number): string[] {
  const words = tokens(text, maxPx, measure);
  // While the whole sentence fits, it wraps from its start and reads naturally ("take me to the" / "home screen").
  const natural = wrapStart(text, maxPx, measure, maxLines);
  if (natural.join(' ') === words.join(' ')) return natural;
  const lines: string[] = [];
  let i = words.length;
  while (lines.length < maxLines && i > 0) {
    let line = words[--i];
    while (i > 0 && measure(`${words[i - 1]} ${line}`) <= maxPx) line = `${words[--i]} ${line}`;
    lines.unshift(line);
  }
  if (i > 0 && lines.length) lines[0] = keepEnd(ELLIPSIS + lines[0], maxPx, measure).replace(/^……/, ELLIPSIS);
  return lines;
}

// Text wrapped from its start into at most maxLines lines; the last line ends with an ellipsis if text is left over.
export function wrapStart(text: string, maxPx: number, measure: Measure, maxLines: number): string[] {
  const words = tokens(text, maxPx, measure);
  const lines: string[] = [];
  let i = 0;
  while (lines.length < maxLines && i < words.length) {
    let line = words[i++];
    while (i < words.length && measure(`${line} ${words[i]}`) <= maxPx) line = `${line} ${words[i++]}`;
    lines.push(line);
  }
  if (i < words.length && lines.length) lines[lines.length - 1] = keepStart(`${lines[lines.length - 1]} ${words.slice(i).join(' ')}`, maxPx, measure);
  return lines;
}

// Line 1 is JARVIS and the state; the remaining lines carry the result, the newest words or the action hint.
export function jarvisPopupLines(view: JarvisView, maxPx: number, measure: Measure, lines = JARVIS_POPUP_LINES): string[] {
  const state = clean(view.state);
  const right = clean(view.right);
  const result = clean(view.result);
  if (result) return [fitWithName(jarvisLabel(), maxPx, measure), ...wrapStart(result, maxPx, measure, Math.max(1, lines - 1))];
  // "JARVIS · state" on line 1 where it fits (all English states do); a longer translation ("Dites une commande" in
  // the native font) moves the state to line 2 rather than losing its end.
  const stateText = [state, right].filter(Boolean).join(' · ');
  const oneLine = [jarvisLabel(), stateText].filter(Boolean).join(' · ');
  const head = measure(oneLine) <= maxPx || !stateText ? [fitWithName(oneLine, maxPx, measure)]
    : [fitWithName(jarvisLabel(), maxPx, measure), ...wrapStart(stateText, maxPx, measure, Math.max(1, lines - 2))];
  const room = Math.max(1, lines - head.length);
  const words = clean(view.words);
  if (words) return [...head, ...wrapNewest(words, maxPx, measure, room)];
  const hint = clean(view.hint);
  if (hint) return [...head, ...wrapStart(hint, maxPx, measure, room)];
  return head;
}

// One whole frame of the popup on a pixel page: base tiles with the box and its lines drawn on top. Pixels outside the
// box are the base pixels, so closing the popup is a resend of the base tiles.
export function paintJarvisPopupTiles(base: readonly (readonly number[])[], lines: readonly string[], font: FineFont,
  ink: number, userLevel = INK_MAX, dim = false): number[][] {
  const lit = scaleGlassPixel(ink, userLevel);
  const surface = new Surface(font, lit);
  for (const [i, tile] of FINE_TILES.entries()) {
    const src = base[i];
    if (!src) continue;
    for (let y = 0; y < tile.height; y++) {
      for (let x = 0; x < tile.width; x++) surface.pixels[(tile.yPosition + y) * SCREEN.width + tile.xPosition + x] = src[y * tile.width + x];
    }
  }
  const { x, y, width, height, border } = JARVIS_POPUP;
  surface.rect(x, y, width, height, 0);
  const lineH = fontHeight(font);
  // Lines were measured against JARVIS_POPUP_PIXEL_TEXT.width; the cell cap is a second guard.
  const maxCells = Math.floor(JARVIS_POPUP_PIXEL_TEXT.width / unitOf(font));
  const bodyTone = dim ? scaleGlassPixel(Math.max(17, Math.round(ink * 0.55)), userLevel) : lit;
  // Line 1 centred in the top half of the box; lines 2-3 centred in the bottom half (below the tile seam).
  const topRoom = SEAM_Y - (y + border);
  const firstY = y + border + Math.max(0, Math.floor((topRoom - lineH) / 2));
  const bottomRoom = y + height - border - SEAM_Y;
  const bodyLines = lines.slice(1, JARVIS_POPUP_LINES);
  const bodyY = SEAM_Y + Math.max(0, Math.floor((bottomRoom - bodyLines.length * lineH) / 2));
  if (lines[0]) surface.text(lines[0], JARVIS_POPUP_PIXEL_TEXT.x, firstY, maxCells, lit);
  bodyLines.forEach((line, i) => surface.text(line, JARVIS_POPUP_PIXEL_TEXT.x, bodyY + i * lineH, maxCells, bodyTone));
  surface.applyFallback();
  // Clamp: outside the box the base pixels, on the 2 px ring the border (a fallback glyph drawn on the canvas can spill
  // past its cell; this keeps every frame exactly inside the box).
  for (let py = y; py < y + height; py++) {
    for (let px = x; px < x + width; px++) {
      if (px < x + border || px >= x + width - border || py < y + border || py >= y + height - border) surface.pixels[py * SCREEN.width + px] = lit;
    }
  }
  const tiles = surface.tiles();
  for (const [i, tile] of FINE_TILES.entries()) {
    const src = base[i];
    if (!src) continue;
    for (let ty = 0; ty < tile.height; ty++) {
      const py = tile.yPosition + ty;
      for (let tx = 0; tx < tile.width; tx++) {
        const px = tile.xPosition + tx;
        if (px < x || px >= x + width || py < y || py >= y + height) tiles[i][ty * tile.width + tx] = src[ty * tile.width + tx];
      }
    }
  }
  return tiles;
}
// The native popup's backing image: black with the 2 px border, the same size as the box. Mounted unwritten at page
// build (no visible effect until written; spike section 2) and written once when the popup opens.
export function jarvisPopupBacking(ink: number, userLevel = INK_MAX): number[] {
  const { width, height, border } = JARVIS_POPUP;
  const lit = scaleGlassPixel(ink, userLevel);
  const data = new Array<number>(width * height).fill(0);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x < border || x >= width - border || y < border || y >= height - border) data[y * width + x] = lit;
    }
  }
  return data;
}

// The HUD panel's two rows from the same view: row 1 the state, row 2 the newest words (keepEnd); a result takes row 2
// (and row 1 too when it does not fit one row).
export function hudJarvisStateOf(view: JarvisView): HudJarvisState {
  const words = clean(view.words);
  switch (view.phase) {
    case 'awake':
      return { mode: 'live', text: clean(view.hint) || clean(view.state) };
    case 'heard':
      return { mode: 'live', text: words || clean(view.state), keepEnd: !!words };
    case 'understanding':
      return { mode: 'live', status: clean(view.state), text: words, keepEnd: true, right: '' };
    case 'result':
      return { mode: 'final', text: clean(view.result), result: true };
    case 'followup':
      return { mode: 'followup', text: words || (view.dim ? ELLIPSIS : clean(view.state)), keepEnd: !!words, right: clean(view.right), dim: view.dim };
  }
}

// One line for a native page that has no room for the popup (the old slot): the result, else "Jarvis: " and the newest
// words, else "Jarvis: " and the state. A result that fits only without the prefix drops it.
export function jarvisOneLine(view: JarvisView, maxPx: number, measure: Measure): string {
  const prefix = `${assistantName()}: `;
  const result = clean(view.result);
  if (result) return measure(prefix + result) <= maxPx ? prefix + result : keepStart(result, maxPx, measure);
  const words = clean(view.words);
  if (words) return prefix + keepEnd(words, Math.max(1, maxPx - measure(prefix)), measure);
  const rest = [clean(view.state), clean(view.hint), clean(view.right)].filter(Boolean).join(' · ');
  return rest ? keepStart(prefix + rest, maxPx, measure) : fitWithName(jarvisLabel(), maxPx, measure);
}

// The text the small standby slot shows during the follow-up window (no popup: "Next command? 8s", dim "… · 8s").
export function followupSlotText(view: JarvisView): string {
  const right = clean(view.right);
  if (view.dim) return right ? `${ELLIPSIS} · ${right}` : ELLIPSIS;
  return [clean(view.state), right].filter(Boolean).join(' ');
}
