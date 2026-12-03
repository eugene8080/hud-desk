// The keyboard follows the glasses (Eugene, 2026-12-03, option 2: "BT typing continues full functionality on the
// G2s screen, including typing messages even if user navigates to settings on the phone app"). A draft open on the
// glasses is typed in a text box of the phone page's module page (main.ts openCompose). When a key arrives while
// no text box has the focus (the phone shows Settings, or a tap elsewhere took the focus), main.ts shows the module
// page, focuses the draft's box and puts that one key in the box itself, with these helpers:
// - the key's own default action is cancelled (preventDefault), so the browser does not type it a second time;
// - the box has the focus from then on, so the next keys reach it the normal way (keydown target = the box),
//   after this one: each key is typed exactly once, in order.
// Why not only move the focus and let the browser type the key: whether a key's text follows a focus change made
// during its own keydown is the engine's choice (Chromium does; the Even app's Android WebView with a hardware
// keyboard is not proven), and a lost first letter is what Eugene reported. Typing it here does not depend on it.
// Pure helpers; main.ts does the DOM.

// What a key does to a draft's text: insert its character, or erase one before or after the caret (or the
// selection). null: not a typing key (Enter, Esc, Tab, arrows, a modifier, a key with Ctrl or Meta, IME input).
export type DraftEdit = { insert: string } | { erase: 'back' | 'forward' };

type KeyLike = { key?: string; ctrlKey?: boolean; metaKey?: boolean; isComposing?: boolean };

// A named key ('Shift', 'ArrowUp', 'F3', 'Unidentified', 'Process', 'Dead'): a capital and more letters or digits.
const NAMED_KEY = /^[A-Z][A-Za-z0-9]+$/;

export function draftEdit(ev: KeyLike): DraftEdit | null {
  const key = ev.key ?? '';
  // Ctrl and Meta are shortcuts, never text. Alt is not excluded: some layouts type characters with AltGr.
  if (!key || ev.ctrlKey || ev.metaKey || ev.isComposing) return null;
  if (key === 'Backspace') return { erase: 'back' };
  if (key === 'Delete') return { erase: 'forward' };
  // One character: a letter, digit, symbol or space, or one emoji (two UTF-16 units, one or two code points).
  const points = [...key];
  if (points.length > 2 || NAMED_KEY.test(key)) return null;
  return { insert: key };
}

// The text after an edit at the selection [start, end), and where the caret goes. null: nothing changes (an erase
// at the edge, or an insert past the box's maxlength, as the browser leaves it). maxLength <= 0: no limit.
export function applyDraftEdit(value: string, start: number, end: number, edit: DraftEdit, maxLength = -1): { value: string; caret: number } | null {
  const from = clamp(Math.min(start, end), value.length), to = clamp(Math.max(start, end), value.length);
  if ('insert' in edit) {
    if (maxLength > 0 && value.length - (to - from) + edit.insert.length > maxLength) return null;
    return { value: value.slice(0, from) + edit.insert + value.slice(to), caret: from + edit.insert.length };
  }
  if (from !== to) return { value: value.slice(0, from) + value.slice(to), caret: from };
  if (edit.erase === 'back') {
    if (from === 0) return null;
    // A whole code point: half of an emoji would leave a lone surrogate.
    const width = from >= 2 && isLow(value.charCodeAt(from - 1)) && isHigh(value.charCodeAt(from - 2)) ? 2 : 1;
    return { value: value.slice(0, from - width) + value.slice(from), caret: from - width };
  }
  if (from === value.length) return null;
  const width = isHigh(value.charCodeAt(from)) && isLow(value.charCodeAt(from + 1)) ? 2 : 1;
  return { value: value.slice(0, from) + value.slice(from + width), caret: from };
}

const clamp = (n: number, max: number) => Number.isFinite(n) ? Math.max(0, Math.min(Math.floor(n), max)) : max;
const isHigh = (code: number) => code >= 0xd800 && code <= 0xdbff;
const isLow = (code: number) => code >= 0xdc00 && code <= 0xdfff;
