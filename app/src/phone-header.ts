// Phone page header row (Eugene, 2026-11-30, on 1.0.127: "the enable BT button can go next to the
// home button. so we can save a row. also just make it go from grey to green I don't like the orange
// color."). One row: the title 'HUD Desk <version>' left; the Bluetooth-keyboard button, Home and
// Settings right. The keyboard button carries the tabs' own classes, so its colours are theirs by
// construction: unselected-tab grey while keys are not arriving (off, armed), selected-tab green
// while they do (working).
//
// Room: measured with Roboto (Android's sans-serif) at a 360 px CSS viewport (336 px inside the
// body's 12 px padding), the title and the two tabs leave 10 px (Italian) to 88 px (Korean). The
// button's word ('Keyboard' and its translations, 28-70 px) fits beside them only on wide screens,
// and in German and Italian not even the icon fits without tightening. So the header tries the
// steps below in order and keeps the first one whose row fits: the word, then the icon alone, then
// narrower tab padding, then a smaller title. On a typical phone in English nothing but the word
// goes; at 360 px German and Italian reach the last step. tests/phone-header.test.mjs checks that
// every language fits at 360 px with Roboto's advance widths.

// One way to lay out the header row. padX: the three buttons' left and right padding; navGap: the
// space between them; titlePx: the title's font size; word: whether the keyboard button shows its
// word beside the icon.
export interface HeaderStep { readonly word: boolean; readonly padX: number; readonly navGap: number; readonly titlePx: number }

// Widest first. Step 1 is what index.html's CSS draws before the script runs (the word off), so a
// phone where step 1 fits never sees the row change.
export const HEADER_STEPS: readonly HeaderStep[] = [
  { word: true, padX: 12, navGap: 6, titlePx: 18 },
  { word: false, padX: 12, navGap: 6, titlePx: 18 },
  { word: false, padX: 8, navGap: 4, titlePx: 18 },
  { word: false, padX: 8, navGap: 4, titlePx: 16 },
  { word: false, padX: 6, navGap: 4, titlePx: 15 },
];

// Fixed sizes in index.html's CSS, kept here for the width model the tests use (the test reads the
// CSS and checks that these numbers are the ones it sets).
export const HEADER_COLUMN_GAP = 8; // the least space between the title and the buttons
export const TAB_FONT_PX = 14;      // the tabs' and the keyboard button's text
export const TAB_BORDER_PX = 1;     // each side of a button
export const KEY_ICON_PX = 18;      // the keyboard icon's width
export const KEY_WORD_GAP_PX = 5;   // between the icon and the word

export type KeyState = 'off' | 'armed' | 'working';

// The keyboard button's classes: a tab, green ('on', the selected tab's colour) only while keys
// arrive. Grey for both off and armed: armed only means the tap was made and no key has come yet.
export const keyButtonClass = (state: KeyState): string => state === 'working' ? 'tab key on' : 'tab key';

// Widths the model needs, in CSS px: the title at a given font size, and the text of each button
// at TAB_FONT_PX (the keyboard button's word, Home, Settings).
export interface HeaderText {
  readonly title: (px: number) => number;
  readonly word: number;
  readonly tabs: readonly number[];
}

// The row's width for one step, as the CSS lays it out: title, column gap, then the buttons with
// their padding and borders and the gaps between them. The page itself does not use this (it
// measures the real row, see fitHeader); the tests use it to show every language fits at 360 px.
export function headerWidth(step: HeaderStep, text: HeaderText): number {
  const button = (content: number) => content + 2 * step.padX + 2 * TAB_BORDER_PX;
  const key = button(KEY_ICON_PX + (step.word ? KEY_WORD_GAP_PX + text.word : 0));
  const tabs = text.tabs.reduce((sum, width) => sum + button(width), 0);
  const buttons = 1 + text.tabs.length;
  return text.title(step.titlePx) + HEADER_COLUMN_GAP + key + tabs + step.navGap * (buttons - 1);
}

// The first step for which `fits` is true, else the last step (the narrowest the header gets).
export function pickStep(fits: (step: HeaderStep) => boolean): number {
  const index = HEADER_STEPS.findIndex(fits);
  return index < 0 ? HEADER_STEPS.length - 1 : index;
}

// The header element's part the page measures. A minimal shape, so a test host without layout
// (no getBoundingClientRect) is simply skipped.
interface HeaderElement {
  clientWidth: number;
  dataset: DOMStringMap;
  style: CSSStyleDeclaration;
  querySelector(selector: string): Element | null;
}

function apply(header: HeaderElement, step: HeaderStep) {
  header.style.setProperty('--tab-pad-x', `${step.padX}px`);
  header.style.setProperty('--nav-gap', `${step.navGap}px`);
  header.style.setProperty('--title-size', `${step.titlePx}px`);
  header.dataset.word = step.word ? 'on' : 'off';
}

// Lays the header row out on the page: tries each step and keeps the first whose title and buttons
// fit side by side in the header's width (the real fonts, the real viewport). Run at start, after a
// language change (the tab names and the word change) and on a resize (rotation). Returns the step
// used, or -1 where the host has no layout (the tests' stub page).
export function fitHeader(header: HeaderElement | null | undefined): number {
  const title = header?.querySelector?.('h3');
  const nav = header?.querySelector?.('.tabs');
  if (!header || !title || !nav || typeof title.getBoundingClientRect !== 'function' || !header.style?.setProperty) return -1;
  const fits = (step: HeaderStep) => {
    apply(header, step);
    // flex: none on both parts (CSS), so each reports its whole width even when the row is short;
    // 1 px for sub-pixel rounding.
    const used = title.getBoundingClientRect().width + HEADER_COLUMN_GAP + nav.getBoundingClientRect().width;
    return used <= header.clientWidth - 1;
  };
  const index = pickStep(fits);
  apply(header, HEADER_STEPS[index]);
  return index;
}
