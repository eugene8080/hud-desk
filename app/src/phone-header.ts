// Phone page header row (Eugene, 2026-11-30, on 1.0.127: "the enable BT button can go next to the
// home button. so we can save a row. also just make it go from grey to green I don't like the orange
// color."; D Lens look, 2026-12-01). One row: the title left ('HUD Desk', the version under it in
// small text); the Bluetooth-keyboard button, then Home and Settings as one segmented control, right.
// The keyboard button carries the tabs' own classes ('tab key', plus 'on' while keys arrive), so its
// state colours come from the same rules as the tabs: quiet while keys are not arriving (off, armed),
// the accent while they do (working).
//
// Room: the page font is HD Mono (IBM Plex Mono, every character 0.6 em wide). At a 360 px CSS
// viewport (336 px inside the body's 12 px padding) the title, the round keyboard button and the two
// tabs fit in every language except where the tab names are long (German 'Einstellungen', Italian
// 'Impostazioni'); there the header tries the steps below in order and keeps the first whose row
// fits: the keyboard word, then the icon alone, then narrower tab padding, then the smaller title
// (17.5 px, the next size of the page's type scale). tests/phone-header.test.mjs checks every language
// at 360 px with the font's widths.

// One way to lay out the header row. padX: the tabs' left and right padding; navGap: the space between
// the keyboard button and the tabs; titlePx: the title's font size (a type-scale step); word: whether
// the keyboard button shows its word beside the icon.
export interface HeaderStep { readonly word: boolean; readonly padX: number; readonly navGap: number; readonly titlePx: number }

// Widest first. Step 1 is what index.html's CSS draws before the script runs (the word off), so a
// phone where step 1 fits never sees the row change. Title sizes are steps of the page's type scale
// (21.5 and 17.5 px), so a smaller title adds no fifth text size.
export const HEADER_STEPS: readonly HeaderStep[] = [
  { word: true, padX: 12, navGap: 8, titlePx: 21.5 },
  { word: false, padX: 12, navGap: 8, titlePx: 21.5 },
  { word: false, padX: 8, navGap: 4, titlePx: 21.5 },
  { word: false, padX: 8, navGap: 4, titlePx: 17.5 },
  { word: false, padX: 4, navGap: 4, titlePx: 17.5 },
];

// Fixed sizes in index.html's CSS, kept here for the width model the tests use (the test reads the
// CSS and checks that these numbers are the ones it sets).
export const HEADER_COLUMN_GAP = 8; // the least space between the title and the buttons
export const TAB_FONT_PX = 14.5;    // the tabs' and the keyboard button's text (--s2)
export const TAB_BORDER_PX = 3;     // each side of a tab: the transparent border that insets its fill
export const SEG_BORDER_PX = 1;     // each side of the Home/Settings control
export const KEY_BORDER_PX = 1;     // each side of the keyboard button
export const KEY_BUTTON_PX = 44;    // the keyboard button without its word: a round 44 px target
export const KEY_ICON_PX = 18;      // the keyboard icon's width
export const KEY_WORD_GAP_PX = 6;   // between the icon and the word
export const TAP_PX = 44;           // the least width and height of every button

export type KeyState = 'off' | 'armed' | 'working';

// The keyboard button's classes: a tab, the accent ('on') only while keys arrive. Quiet for both off
// and armed: armed only means the tap was made and no key has come yet.
export const keyButtonClass = (state: KeyState): string => state === 'working' ? 'tab key on' : 'tab key';

// Widths the model needs, in CSS px: the title at a given font size, the version line under it, and
// the text of each button at TAB_FONT_PX (the keyboard button's word, Home, Settings).
export interface HeaderText {
  readonly title: (px: number) => number;
  readonly version: number;
  readonly word: number;
  readonly tabs: readonly number[];
}

// The row's width for one step, as the CSS lays it out: the title block (the wider of the name and
// the version), the column gap, the keyboard button, the gap, then the tabs inside their control.
// The page itself does not use this (it measures the real row, see fitHeader); the tests use it to
// show every language fits at 360 px.
export function headerWidth(step: HeaderStep, text: HeaderText): number {
  const key = step.word
    ? KEY_ICON_PX + KEY_WORD_GAP_PX + text.word + 2 * step.padX + 2 * KEY_BORDER_PX
    : KEY_BUTTON_PX;
  const tab = (content: number) => Math.max(TAP_PX, content + 2 * step.padX + 2 * TAB_BORDER_PX);
  const tabs = text.tabs.reduce((sum, width) => sum + tab(width), 0) + 2 * SEG_BORDER_PX;
  const title = Math.max(text.title(step.titlePx), text.version);
  return title + HEADER_COLUMN_GAP + key + step.navGap + tabs;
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
// language change (the tab names and the word change), on a resize (rotation) and once the page font
// has loaded. Returns the step used, or -1 where the host has no layout (the tests' stub page).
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
