// Phone page header row and bottom bar.
//
// Header (Eugene, 2026-11-30, on 1.0.127: "the enable BT button can go next to the home button. so we can
// save a row. also just make it go from grey to green I don't like the orange color."; D Lens look,
// 2026-12-01; 2026-12-03: "no home/setting button at the top anymore, just a row of
// Coding/email/messaging/reader/ai chat/settings buttons at the bottom"; 2026-12-07: red fill when keys
// are not arriving, only on a phone that has used a keyboard). One row: the title left ('HUD
// Desk', the version under it in small text); right, the Black screen button (only while the keyboard is
// in use) and then the Bluetooth-keyboard button. The keyboard button carries 'tab key' plus one look:
// quiet (off, grey), 'warn' (off after this phone has used a keyboard, red), 'wait' (armed, green dashed
// outline), 'on' (working, accent fill). Black screen is 'tab tool', always quiet.
//
// Room: the page font is HD Mono (IBM Plex Mono, every character 0.6 em wide). At a 360 px CSS viewport
// (336 px inside the body's 12 px padding) the title and the keyboard button with its word fit in every
// language. While Black screen shows, both words fit nowhere at 360 px, so the header tries the steps below
// in order and keeps the first whose row fits: both words; the keyboard word only (Black screen as an icon,
// so the keyboard button keeps its place and width when Black screen appears); icons only.
// tests/phone-header.test.mjs checks every language at 360 px with the font's widths.

// One way to lay out the header row: whether the keyboard button and the Black screen button show their
// words beside their icons.
export interface HeaderStep { readonly word: boolean; readonly blackWord: boolean }

// Widest first. Step 0 is what index.html's markup draws before the script runs; with Black screen hidden
// (keys not in use at start) it fits at 360 px in every language, so the row does not change on start.
export const HEADER_STEPS: readonly HeaderStep[] = [
  { word: true, blackWord: true },
  { word: true, blackWord: false },
  { word: false, blackWord: false },
];

// Fixed sizes in index.html's CSS, kept here for the width model the tests use (the test reads the CSS and
// checks that these numbers are the ones it sets).
export const HEADER_COLUMN_GAP = 8; // the least space between the title and the buttons
export const NAV_GAP_PX = 8;        // between the Black screen and keyboard buttons
export const TITLE_PX = 21.5;       // the title (--s4)
export const TAB_FONT_PX = 14.5;    // the buttons' words (--s2)
export const TAB_PAD_PX = 12;       // each side of a button that shows its word
export const KEY_BORDER_PX = 2;     // each side of the keyboard button, every look (same box)
export const TOOL_BORDER_PX = 1;    // each side of the Black screen button
export const KEYS_SEEN_KEY = 'phone-keys-seen'; // '1' after the first key on this phone
export const KEY_WARN_KEY = 'phone-key-warn';   // 'off' turns the red look off; anything else is on
export const KEY_BUTTON_PX = 44;    // a button without its word: a round 44 px target
export const KEY_ICON_PX = 18;      // the keyboard icon's width
export const BLACK_ICON_PX = 12;    // the Black screen icon's width
export const WORD_GAP_PX = 6;       // between an icon and its word
export const TAP_PX = 44;           // the least width and height of every button

export type KeyState = 'off' | 'armed' | 'working';

// Whether the red off look applies: this phone has used a keyboard, and the Settings switch is on.
export const keyWarns = (seen: boolean, on: boolean): boolean => seen && on;

// The keyboard button's classes. Working is the accent fill ('on'). Armed is the green dashed wait look
// ('wait'), whether or not the warning applies. Off is the red warning ('warn') when `warn` is true, else
// today's quiet grey.
export const keyButtonClass = (state: KeyState, warn = false): string =>
  state === 'working' ? 'tab key on' : state === 'armed' ? 'tab key wait' : warn ? 'tab key warn' : 'tab key';

// Widths the model needs, in CSS px: the title at TITLE_PX, the version line under it, and the two words at
// TAB_FONT_PX (the keyboard button's, Black screen's).
export interface HeaderText {
  readonly title: number;
  readonly version: number;
  readonly word: number;
  readonly blackWord: number;
}

// One header button: the icon alone is one round tap target; with its word, the icon, the gap, the word,
// the padding and the border.
const buttonWidth = (icon: number, word: number | null, border: number) =>
  word === null ? KEY_BUTTON_PX : Math.max(TAP_PX, icon + WORD_GAP_PX + word + 2 * TAB_PAD_PX + 2 * border);

// The row's width for one step, as the CSS lays it out: the title block (the wider of the name and the
// version), the column gap, then Black screen and the gap (only while it shows), then the keyboard button.
// The page itself does not use this (it measures the real row, see fitHeader); the tests use it to show
// every language fits at 360 px.
export function headerWidth(step: HeaderStep, text: HeaderText, black: boolean): number {
  const key = buttonWidth(KEY_ICON_PX, step.word ? text.word : null, KEY_BORDER_PX);
  const tool = black ? buttonWidth(BLACK_ICON_PX, step.blackWord ? text.blackWord : null, TOOL_BORDER_PX) + NAV_GAP_PX : 0;
  return Math.max(text.title, text.version) + HEADER_COLUMN_GAP + tool + key;
}

// The first step for which `fits` is true, else the last step (the narrowest the header gets).
export function pickStep(fits: (step: HeaderStep) => boolean): number {
  const index = HEADER_STEPS.findIndex(fits);
  return index < 0 ? HEADER_STEPS.length - 1 : index;
}

// The header element's part the page measures. A minimal shape, so a test host without layout (no
// getBoundingClientRect) is simply skipped.
interface HeaderElement {
  clientWidth: number;
  dataset: DOMStringMap;
  querySelector(selector: string): Element | null;
}

function apply(header: HeaderElement, step: HeaderStep) {
  header.dataset.word = step.word ? 'on' : 'off';
  header.dataset.blackWord = step.blackWord ? 'on' : 'off';
}

// Lays the header row out on the page: tries each step and keeps the first whose title and buttons fit side
// by side in the header's width (the real fonts, the real viewport). Run at start, after a language change
// (the words change), on a resize (rotation), once the page font has loaded, and when Black screen shows or
// hides. Returns the step used, or -1 where the host has no layout (the tests' stub page).
export function fitHeader(header: HeaderElement | null | undefined): number {
  const title = header?.querySelector?.('h3');
  const nav = header?.querySelector?.('.tabs');
  if (!header || !title || !nav || typeof title.getBoundingClientRect !== 'function' || !header.dataset) return -1;
  const fits = (step: HeaderStep) => {
    apply(header, step);
    // flex: none on both parts (CSS), so each reports its whole width even when the row is short; 1 px for
    // sub-pixel rounding.
    const used = title.getBoundingClientRect().width + HEADER_COLUMN_GAP + nav.getBoundingClientRect().width;
    return used <= header.clientWidth - 1;
  };
  const index = pickStep(fits);
  apply(header, HEADER_STEPS[index]);
  return index;
}

// ---- The bottom bar (2026-12-03) ----------------------------------------------------------------------
// Six buttons in one row at the foot of the page: the modules the bridge offers, then Settings. Each is an
// icon over its name at --s1; the names keep their full width (min-width: max-content), the rest is shared.
// A name may not wrap, so the row's sum must fit: tests/phone-style.test.mjs measures all nine languages at
// 360 px with this model (German's and Italian's Settings are shortened to 'Optionen' and 'Opzioni': the
// full 'Einstellungen' and 'Impostazioni' do not fit with six buttons).
export const BAR_FONT_PX = 12;      // the names (--s1)
export const BAR_SIDE_PX = 4;       // the bar's padding, left and right
export const BAR_LABEL_PAD_PX = 2;  // each side of a name
export const BAR_GAP_PX = 0;        // between buttons (each is its own target; only the shown one is tinted)
export const BAR_BUTTON_MIN_PX = 44;

// The bar's width for these names (their widths at BAR_FONT_PX): each button its name and padding, at least
// one tap target, plus the gaps and the bar's padding.
export function barWidth(names: readonly number[]): number {
  const buttons = names.reduce((sum, width) => sum + Math.max(BAR_BUTTON_MIN_PX, width + 2 * BAR_LABEL_PAD_PX), 0);
  return buttons + Math.max(0, names.length - 1) * BAR_GAP_PX + 2 * BAR_SIDE_PX;
}
