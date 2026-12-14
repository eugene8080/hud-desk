// A live copy, on the phone page, of what the glasses show (Eugene, 2026-12-01: "glasses strip is
// missing": the style lab's 'On your glasses' strip, now live).
//
// The app draws every glasses screen itself, so the phone can draw it again from the same calls:
// mirrorBridge() wraps the Even bridge and records each page the glasses accepted (create or rebuild),
// each text update and each image update. Nothing is read back from the glasses.
//
// Exact: image containers. The app sends them as one byte per pixel (0-255 grey, the container's width x
// height; the glasses keep 16 levels), so the pixel-font pages, the status icon and pictures are drawn
// as the glasses get them.
// Approximate: native text, borders and native lists. The firmware draws those with its own font and
// rules; the phone draws the same text in a monospace font of a similar size (about 10 px a letter,
// 27 px a line; about 8.85 px a letter on ordinary text, measured from the official simulator's renderer).
// Not drawn: the firmware's long-press menu, its list cursor, and anything the glasses do on their own.

export const SCREEN_W = 576;
export const SCREEN_H = 288;
// Keep this within the SDK's 15-byte container-name limit.
export const REDDIT_CONTINUATION_NAME = 'reddit-cont';
// Native text rows are 27 px apart (main.ts previewRow maps a tap on the preview to a row with it).
export const NATIVE_LINE = 27;
const NATIVE_FONT_PX = 15; // HD Mono advances 0.6 em: 9 px a letter (native text averages about 8.85 px)
const NATIVE_SPACE_PX = 5; // Same calibrated native space advance as text.ts.
const TEXT_LEVELS = 4; // text brightness 0-4 (SDK MAX_TEXT_BRIGHTNESS)
const BORDER_LEVELS = 15; // border colour 0-15

type Box = { id: number; name: string; x: number; y: number; w: number; h: number; z: number };
export type MirrorText = Box & { kind: 'text'; content: string; border: number; borderColor: number; padding: number; level: number };
export type MirrorList = Box & { kind: 'list'; items: string[]; border: number; borderColor: number; padding: number };
export type MirrorImage = Box & { kind: 'image'; data: Uint8Array | null };
export type MirrorItem = MirrorText | MirrorList | MirrorImage;

// The page as the glasses have it, plus a counter that moves on every accepted change.
export type MirrorState = { items: MirrorItem[]; version: number };

export const emptyMirror = (): MirrorState => ({ items: [], version: 0 });

const num = (value: unknown, fallback = 0) => typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const str = (value: unknown) => typeof value === 'string' ? value : '';
const box = (c: Record<string, unknown>, order: number): Box => ({
  id: num(c.containerID, -1), name: str(c.containerName),
  x: num(c.xPosition), y: num(c.yPosition), w: num(c.width), h: num(c.height),
  // Draw order: zOrderIndex, then the order in the page.
  z: num(c.zOrderIndex, 0) * 1000 + order,
});

// A page the glasses accepted: every container starts as the page describes it; images start blank.
export function applyPage(state: MirrorState, page: unknown): void {
  const p = (page ?? {}) as Record<string, unknown>;
  const list = (key: string) => Array.isArray(p[key]) ? p[key] as Record<string, unknown>[] : [];
  let order = 0;
  const items: MirrorItem[] = [
    ...list('imageObject').map((c): MirrorImage => ({ ...box(c, order++), kind: 'image', data: null })),
    ...list('textObject').map((c): MirrorText => ({ ...box(c, order++), kind: 'text', content: str(c.content),
      border: num(c.borderWidth), borderColor: num(c.borderColor, BORDER_LEVELS), padding: num(c.paddingLength), level: num(c.textColor, TEXT_LEVELS) })),
    ...list('listObject').map((c): MirrorList => {
      const names = (c.itemContainer as { itemName?: unknown } | undefined)?.itemName;
      return { ...box(c, order++), kind: 'list', items: Array.isArray(names) ? names.map(str) : [],
        border: num(c.borderWidth), borderColor: num(c.borderColor, BORDER_LEVELS), padding: num(c.paddingLength) };
    }),
  ];
  state.items = items.sort((a, b) => a.z - b.z);
  state.version++;
}

const find = <K extends MirrorItem['kind']>(state: MirrorState, kind: K, update: Record<string, unknown>) =>
  state.items.find((item): item is Extract<MirrorItem, { kind: K }> => item.kind === kind &&
    (item.id === num(update.containerID, -2) || (!!item.name && item.name === update.containerName)));

// A text update the glasses accepted: the whole content, or the part at contentOffset / contentLength.
export function applyText(state: MirrorState, update: unknown): void {
  const u = (update ?? {}) as Record<string, unknown>;
  const item = find(state, 'text', u);
  if (!item) return;
  const content = str(u.content);
  if (typeof u.contentOffset === 'number' && u.contentOffset > 0) {
    const length = num(u.contentLength, item.content.length - u.contentOffset);
    item.content = item.content.slice(0, u.contentOffset) + content + item.content.slice(u.contentOffset + length);
  } else item.content = content;
  if (typeof u.textColor === 'number') item.level = u.textColor;
  state.version++;
}

// An image the glasses accepted: one byte per pixel. A wrong length is kept as far as it goes.
export function applyImage(state: MirrorState, update: unknown): void {
  const u = (update ?? {}) as Record<string, unknown>;
  const item = find(state, 'image', u);
  if (!item) return;
  const raw = u.imageData;
  const bytes = raw instanceof Uint8Array ? raw : raw instanceof ArrayBuffer ? new Uint8Array(raw)
    : Array.isArray(raw) ? Uint8Array.from(raw as number[]) : null;
  if (!bytes) return; // a string payload (not sent by this app) is left blank
  item.data = bytes.slice(0, item.w * item.h);
  state.version++;
}

// Exact when everything drawn comes from images: no text, no border, no native list on the page.
export function isExact(state: MirrorState): boolean {
  return state.items.every(item => item.kind === 'image' ||
    (item.kind === 'text' && !item.content.trim() && item.border <= 0));
}
export const isBlank = (state: MirrorState) =>
  state.items.every(item => item.kind === 'image' ? !item.data?.some(v => v > 0) :
    item.kind === 'text' ? !item.content.trim() && item.border <= 0 : !item.items.length);

// The images composed into one screen of brightness (0-255 a pixel), in draw order.
export function screenLight(state: MirrorState): Uint8ClampedArray {
  const light = new Uint8ClampedArray(SCREEN_W * SCREEN_H);
  for (const item of state.items) {
    if (item.kind !== 'image' || !item.data) continue;
    for (let row = 0; row < item.h; row++) {
      const y = item.y + row;
      if (y < 0 || y >= SCREEN_H) continue;
      for (let col = 0; col < item.w; col++) {
        const x = item.x + col;
        const v = item.data[row * item.w + col];
        if (x < 0 || x >= SCREEN_W || v === undefined) continue;
        light[y * SCREEN_W + x] = v; // a later container covers an earlier one
      }
    }
  }
  return light;
}

// Text as the native renderer breaks it: explicit line breaks (U+2028 and U+2029 join table rows),
// then words wrapped to the width.
export function wrapNative(text: string, width: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n|\u2028|\u2029/)) {
    let line = '';
    for (const word of paragraph.split(/(\s+)/)) {
      if (!word) continue;
      // Spaces: kept inside the line (indents, table padding); one that does not fit ends the line.
      if (!word.trim()) {
        if (!line || measure(line + word) <= width) line += word;
        else { lines.push(line.trimEnd()); line = ''; }
        continue;
      }
      if (line.trim() && measure(line + word) > width) { lines.push(line.trimEnd()); line = ''; }
      line += word;
      // A word longer than the width is cut where it fills the line.
      while (measure(line) > width && line.length > 1) {
        let cut = line.length - 1;
        while (cut > 1 && measure(line.slice(0, cut)) > width) cut--;
        lines.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
    lines.push(line.trimEnd());
  }
  return lines;
}

type Ctx = Pick<CanvasRenderingContext2D, 'clearRect' | 'createImageData' | 'putImageData' | 'save' | 'restore' | 'beginPath' | 'rect' | 'clip' |
  'fillText' | 'measureText' | 'strokeRect'> & { font: string; fillStyle: string | CanvasGradient | CanvasPattern; strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number; textBaseline: CanvasTextBaseline };

function ellipsize(line: string, width: number, measure: (s: string) => number): string {
  if (measure(line) <= width) return line;
  if (measure('…') > width) return '';
  const chars = Array.from(line.trimEnd());
  while (chars.length && measure(chars.join('') + '…') > width) chars.pop();
  return chars.join('').trimEnd() + '…';
}

// Row 0 of a native module list (2026-12-01; the site-phone worker found the range missing on the strip):
// 'head' holds the module button and the centred version ('[Email {3}]   HUD Desk 1.0.151'), 'menu-count'
// the range right-aligned ('1-7 of 7', '1-8 of many') or a short notice. The app pads both with spaces
// measured for the glasses' font (a space is 5 px there, 9 px in the phone's font), so drawn as text the
// padded range wrapped out of its 28 px row and was clipped. Drawn here from the words, placed as the
// glasses place them: the button at the left, the range ending 6 px inside the right edge (nativeRight's
// slack), the version centred on the screen, or left out when it would touch either (session-list.ts
// moduleHeading does the same with the glasses' widths).
export function rowZeroLayout(head: MirrorText | undefined, count: MirrorText, measure: (s: string) => number) {
  const range = count.content.trim();
  const edge = count.x + count.w - count.border - 6;
  const room = Math.max(0, edge - count.x - count.border - count.padding);
  const rangeX = range ? edge - Math.min(measure(range), room) : edge;
  const words = head?.content.trim() ?? '';
  const parts = /^(\[[^\]]*\])\s*(.*)$/.exec(words);
  // The centred title is the version ('HUD Desk 1.0.241'). Anything else after the button belongs to the button's
  // line: the module strip (2026-12-10: 'Coding  [Email]  Messaging ...', the brackets on any module) is drawn as
  // one line from the left, not split at its first bracket.
  const versionTitle = !!parts && parts[2].trim().startsWith('HUD Desk');
  const button = parts && versionTitle ? parts[1] : words;
  const title = parts && versionTitle ? parts[2].trim() : '';
  const buttonX = head ? head.x + head.border + head.padding : 0;
  const gap = measure(' ');
  const titleX = (SCREEN_W - measure(title)) / 2;
  const showTitle = !!title && titleX >= buttonX + measure(button) + gap && titleX + measure(title) + gap <= rangeX;
  return { range, rangeX, room, button, buttonX, buttonRoom: Math.max(0, rangeX - 2 * gap - buttonX), title: showTitle ? title : '', titleX };
}

// Draws the screen into a 576 x 288 canvas: glasses light as green over transparency (the page puts a
// scene behind it). fontFamily: the monospace face for native text.
export function drawMirror(ctx: Ctx, state: MirrorState, fontFamily: string): void {
  ctx.clearRect(0, 0, SCREEN_W, SCREEN_H);
  const light = screenLight(state);
  const image = ctx.createImageData(SCREEN_W, SCREEN_H);
  for (let i = 0; i < light.length; i++) {
    if (!light[i]) continue;
    image.data[i * 4 + 1] = 255;
    image.data[i * 4 + 3] = light[i];
  }
  ctx.putImageData(image, 0, 0);
  ctx.font = `${NATIVE_FONT_PX}px ${fontFamily}`;
  ctx.textBaseline = 'top';
  const measure = (text: string) => ctx.measureText(text).width;
  const right = state.items.find((item): item is MirrorText => item.kind === 'text' && item.name === 'menu-right');
  const menu = right && state.items.find((item): item is MirrorText =>
    item.kind === 'text' && item.name === 'body' && item.y === right.y && item.h === right.h);
  // The SDK receives spaces measured for the proportional glasses font. Recalculate the
  // positions with the canvas font and preserve the explicit rows in both containers.
  const labels = menu && right ? right.content.split('\n').map(line => line.trim()) : [];
  const rightEdge = right ? right.x + right.w - right.padding - right.border - 6 : 0;
  const rightWidth = right ? rightEdge - right.x - right.padding - right.border : 0;
  const green = (level: number, levels: number) => `rgba(0, 255, 0, ${Math.max(0, Math.min(1, level / levels)).toFixed(3)})`;
  // Row 0 of a module list: its two containers are drawn together (rowZeroLayout), not as wrapped text.
  const count = state.items.find((item): item is MirrorText => item.kind === 'text' && item.name === 'menu-count');
  const top = count && state.items.find((item): item is MirrorText =>
    item.kind === 'text' && item.name === 'head' && item.y === count.y && item.h === count.h);
  if (count) {
    const row = rowZeroLayout(top, count, measure);
    const y = count.y + count.border + count.padding + 5;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, count.y, SCREEN_W, count.h);
    ctx.clip();
    if (top && row.button) {
      ctx.fillStyle = green(top.level, TEXT_LEVELS);
      ctx.fillText(ellipsize(row.button, row.buttonRoom, measure), row.buttonX, y);
      if (row.title) ctx.fillText(row.title, row.titleX, y);
    }
    if (row.range) {
      ctx.fillStyle = green(count.level, TEXT_LEVELS);
      ctx.fillText(row.range, row.rangeX, y, row.room);
    }
    ctx.restore();
  }
  // Reader status row (native text): 'voice' on the left, 'hint' right-aligned on the same row.
  // Like menu-count, hint carries space-padding measured for the glasses' font, so draw both from their
  // trimmed words without wrapping or overlapping on the phone preview.
  const hint = state.items.find((item): item is MirrorText => item.kind === 'text' && item.name === 'hint');
  const voice = hint && state.items.find((item): item is MirrorText =>
    item.kind === 'text' && item.name === 'voice' && item.y === hint.y && item.h === hint.h);
  if (hint && voice) {
    const hintText = hint.content.trim();
    const hintInset = hint.border + hint.padding;
    const hintEdge = hint.x + hint.w - hintInset - 6;
    const hintRoom = Math.max(0, hintEdge - hint.x - hintInset);
    const hintWidth = hintText ? Math.min(measure(hintText), hintRoom) : 0;
    const hintX = hintEdge - hintWidth;
    const voiceInset = voice.border + voice.padding;
    const voiceX = voice.x + voiceInset;
    const voiceText = voice.content.trimEnd();
    const voiceRoom = Math.max(0, (hintText ? hintX - 10 : voice.x + voice.w - voiceInset) - voiceX);
    const y = hint.y + hintInset + 5;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, hint.y, SCREEN_W, hint.h);
    ctx.clip();
    if (voiceText && voiceRoom > 0) {
      ctx.fillStyle = green(voice.level, TEXT_LEVELS);
      ctx.fillText(ellipsize(voiceText, voiceRoom, measure), voiceX, y);
    }
    if (hintText && hintRoom > 0) {
      ctx.fillStyle = green(hint.level, TEXT_LEVELS);
      ctx.fillText(hintText, hintX, y, hintRoom);
    }
    ctx.restore();
  }
  const reddit = state.items.some(item => item.name === REDDIT_CONTINUATION_NAME);
  for (const item of state.items) {
    if (item.kind === 'image' || (count && (item === count || item === top)) || (hint && voice && (item === hint || item === voice))) continue;
    if (item.border > 0) {
      ctx.strokeStyle = green(item.borderColor, BORDER_LEVELS);
      ctx.lineWidth = item.border;
      ctx.strokeRect(item.x + item.border / 2, item.y + item.border / 2, item.w - item.border, item.h - item.border);
    }
    const inset = item.border + item.padding;
    const redditRows = reddit && (item.name === 'body' || item.name === REDDIT_CONTINUATION_NAME);
    const fixedRows = redditRows || (menu && (item === menu || item === right || item.name === 'menu-cursor'));
    const lines = item.kind === 'text' ? fixedRows ? item.content.split('\n') : wrapNative(item.content, item.w - 2 * inset, measure) : item.items;
    if (!lines.some(line => line.trim())) continue;
    ctx.save();
    ctx.beginPath();
    ctx.rect(item.x, item.y, item.w, item.h);
    ctx.clip();
    ctx.fillStyle = green(item.kind === 'text' ? item.level : TEXT_LEVELS, TEXT_LEVELS);
    // Rows 27 px apart; the letters sit about 5 px below the row's top, as on the glasses.
    lines.forEach((line, row) => {
      const y = item.y + inset + 5 + row * NATIVE_LINE;
      const label = labels[row] ?? '';
      const labelWidth = Math.min(measure(label), rightWidth);
      const x = item.x + inset;
      if (menu && item === right) {
        if (label && rightWidth > 0) ctx.fillText(label, rightEdge - labelWidth, y, rightWidth);
      } else if (item === menu) {
        const end = label ? rightEdge - labelWidth - 12 : item.x + item.w - inset;
        ctx.fillText(ellipsize(line, end - x, measure), x, y);
      } else if (redditRows) {
        // These rows are already laid out for the native proportional font. The mirror's mono
        // font advances a space farther, so use native advances for the hanging indent.
        const text = line.trimStart();
        const indent = (line.length - text.length) * NATIVE_SPACE_PX;
        const room = item.w - 2 * inset - indent;
        if (text && room > 0) ctx.fillText(text, x + indent, y, room);
      } else {
        ctx.fillText(line, x, y);
      }
    });
    ctx.restore();
  }
}

// The Even bridge with its page, text and image calls recorded. Every other member passes through,
// read at call time (tests replace bridge methods after start-up).
type Bridgeish = object;
const ACCEPTED = {
  createStartUpPageContainer: (result: unknown) => result === 0,
  rebuildPageContainer: (result: unknown) => result === true,
  textContainerUpgrade: (result: unknown) => result === true,
  updateImageRawData: (result: unknown) => result === 'success',
} as const;

export function mirrorBridge<T extends Bridgeish>(bridge: T, state: MirrorState, changed: () => void): T {
  const record = (method: keyof typeof ACCEPTED, arg: unknown) => {
    if (method === 'textContainerUpgrade') applyText(state, arg);
    else if (method === 'updateImageRawData') applyImage(state, arg);
    else applyPage(state, arg);
    changed();
  };
  return new Proxy(bridge, {
    get(target, key) {
      const value = Reflect.get(target, key, target) as unknown;
      if (typeof value !== 'function') return value;
      if (key === 'shutDownPageContainer') {
        return async (...args: unknown[]) => {
          const result = await (value as (...a: unknown[]) => unknown).apply(target, args);
          // Mode 1 opens the host's confirmation. Its exit event clears the page if the user accepts.
          if (args[0] !== 1 && result === true) {
            applyPage(state, undefined);
            changed();
          }
          return result;
        };
      }
      if (typeof key === 'string' && key in ACCEPTED) {
        const method = key as keyof typeof ACCEPTED;
        return async (arg: unknown, ...rest: unknown[]) => {
          const result = await (value as (...a: unknown[]) => unknown).apply(target, [arg, ...rest]);
          // A mirror fault never reaches the glasses' own path.
          try { if (ACCEPTED[method](result)) record(method, arg); } catch { /* keep the previous copy */ }
          return result;
        };
      }
      return (value as (...a: unknown[]) => unknown).bind(target);
    },
  });
}
