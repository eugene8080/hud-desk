// Keyboard control of the HUD Desk style lab (Eugene, 2026-12-01: "for the html, i want to use my
// keyboard navigate around the html and use the arrows to quickly edit the dropdowns and sliders"; he
// uses a Bluetooth keyboard with the phone and with a PC).
//
// - Button rows ([data-roving]: direction, view, frame width, text-size start, theme, accent swatches,
//   density, scene, screens, widths, export format, a G2 font's pixel scale) are radio groups with one
//   tab stop: arrows move the choice and apply it at once (roving tabindex).
// - Sliders stay native <input type=range> (announced by screen readers); arrows step at once, Shift+arrow
//   10 steps, Page Up/Down a quarter of the range (at least 10 steps), Home/End the ends. The same input
//   events as a drag, so the value labels and the frames follow.
// - The three font pickers handle their own keys (fonts.js).
// - Quick keys: 1-4 direction, T theme, C controls, [ ] base text size, R reset, ? the key list; never
//   while typing in a text box. Esc closes the key list, an open font list, or the phone's controls sheet,
//   and gives focus back to what opened it.
//
// Loaded after lab.js: S, DIRS, DIR_IDS, cur(), changed(), clone(), isPhone(), $ and flips are lab.js's.
'use strict';

// ---- A polite live region for changes that do not move focus (quick keys, font steps) ------------
function announce(text) {
  const el = document.getElementById('sr-status');
  el.textContent = '';
  // A fresh text node after a frame, so a repeated message is read again.
  requestAnimationFrame(() => { el.textContent = text; });
}

// ---- Button rows: radio groups with a roving tab stop -------------------------------------------
const rovingButtons = group => [...group.querySelectorAll('button')].filter(b => !b.hidden);
function syncRoving() {
  for (const group of document.querySelectorAll('[data-roving]')) {
    group.setAttribute('role', 'radiogroup');
    const items = rovingButtons(group);
    const checked = items.find(b => b.classList.contains('on') && !b.disabled);
    const stop = checked || items.find(b => !b.disabled);
    for (const b of items) {
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(b.classList.contains('on')));
      b.removeAttribute('aria-pressed');
      b.tabIndex = b === stop ? 0 : -1;
    }
  }
}
// A button's identity across a redraw (the accent swatches are rebuilt): its data attributes.
const datasetKey = el => JSON.stringify({ ...el.dataset });
function moveInRow(item, key) {
  const group = item.closest('[data-roving]');
  const items = rovingButtons(group).filter(b => !b.disabled);
  const at = items.indexOf(item);
  if (at < 0 || !items.length) return false;
  const last = items.length - 1;
  const next = key === 'ArrowLeft' || key === 'ArrowUp' ? (at === 0 ? last : at - 1)
    : key === 'ArrowRight' || key === 'ArrowDown' ? (at === last ? 0 : at + 1)
      : key === 'Home' ? 0 : last;
  const target = items[next];
  const id = datasetKey(target);
  target.click();
  // Focus the chosen button, found again in case its row was rebuilt by the click.
  (rovingButtons(group).find(b => datasetKey(b) === id) || target).focus();
  return true;
}

// ---- Sliders ------------------------------------------------------------------------------------
function stepSlider(input, ev) {
  const step = Number(input.step) || 1, min = Number(input.min), max = Number(input.max);
  const steps = Math.round((max - min) / step);
  const page = Math.max(10, Math.round(steps / 4));
  const now = Number(input.value);
  let value;
  switch (ev.key) {
    case 'ArrowLeft': case 'ArrowDown': value = now - step * (ev.shiftKey ? 10 : 1); break;
    case 'ArrowRight': case 'ArrowUp': value = now + step * (ev.shiftKey ? 10 : 1); break;
    case 'PageDown': value = now - step * page; break;
    case 'PageUp': value = now + step * page; break;
    case 'Home': value = min; break;
    case 'End': value = max; break;
    default: return false;
  }
  // On the slider's own grid, inside its range, without float noise (0.01 steps).
  const decimals = (String(input.step).split('.')[1] || '').length;
  value = Math.min(max, Math.max(min, min + Math.round((value - min) / step) * step));
  value = Number(value.toFixed(decimals));
  if (value !== now) {
    input.value = String(value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  return true;
}

// ---- Controls: the phone's bottom sheet, the PC's side panel --------------------------------------
let controlsOpener = null;
function toggleControls(force, fromKey = false) {
  const body = document.body;
  if (isPhone()) {
    const open = force ?? !body.classList.contains('controls-open');
    if (open && !body.classList.contains('controls-open')) controlsOpener = document.activeElement;
    body.classList.toggle('controls-open', open);
    // Opened from the keyboard: start at the first control in the sheet (Text size comes first).
    if (open && fromKey) firstControl($('lab-side'))?.focus();
    if (!open && $('lab-side').contains(document.activeElement)) (controlsOpener && document.contains(controlsOpener) ? controlsOpener : $('toggle-controls')).focus();
    announce(open ? 'Controls open' : 'Controls closed');
  } else {
    const hide = force === undefined ? !body.classList.contains('side-hidden') : !force;
    if (hide && $('lab-side').contains(document.activeElement)) $('toggle-controls').focus();
    body.classList.toggle('side-hidden', hide);
    announce(hide ? 'Controls hidden' : 'Controls shown');
  }
  syncControls();
}
const firstControl = root => [...root.querySelectorAll('button, input, select, textarea, [tabindex="0"]')]
  .find(el => !el.disabled && el.tabIndex >= 0 && el.offsetParent !== null);
$('toggle-controls').addEventListener('click', () => toggleControls());

// ---- The key list (?) ----------------------------------------------------------------------------
const keysDialog = $('keys-dialog');
let keysOpener = null;
function openKeys() {
  if (keysDialog.open) return;
  keysOpener = document.activeElement;
  keysDialog.showModal();
  $('keys-close').focus();
}
keysDialog.addEventListener('close', () => { (keysOpener && document.contains(keysOpener) ? keysOpener : $('keys-btn')).focus(); });
$('keys-btn').addEventListener('click', openKeys);

// ---- Quick keys -----------------------------------------------------------------------------------
const TEXT_INPUTS = new Set(['text', 'search', 'email', 'url', 'tel', 'password', 'number']);
function isTyping(el) {
  if (!el || el === document.body) return false;
  if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  return el.tagName === 'INPUT' && TEXT_INPUTS.has(el.type);
}
function quickKey(ev) {
  const key = ev.key;
  if (/^[1-4]$/.test(key)) {
    const id = DIR_IDS[Number(key) - 1];
    if (S.dir === id) return true;
    S.dir = id; flips = {}; changed();
    announce(`Direction ${DIRS[id].letter}, ${DIRS[id].name}`);
    return true;
  }
  switch (key.toLowerCase()) {
    case 't': {
      const themes = DIRS[S.dir].themes;
      if (themes.length < 2) { announce(`${DIRS[S.dir].name} has a dark theme only`); return true; }
      cur().theme = cur().theme === 'light' ? 'dark' : 'light';
      changed();
      announce(`Theme ${cur().theme}`);
      return true;
    }
    case 'c': toggleControls(undefined, true); return true;
    case 'r':
      S.dirs[S.dir] = clone(DIRS[S.dir].defaults); changed();
      announce(`${DIRS[S.dir].name} reset`);
      return true;
    case '[': case ']': {
      const t = cur().type;
      const base = Math.min(18, Math.max(12, t.base + (key === ']' ? 0.5 : -0.5)));
      if (base !== t.base) { t.base = base; changed(); }
      announce(`Base text size ${base} px`);
      return true;
    }
    case '?': openKeys(); return true;
    default: return false;
  }
}

// ---- One keydown handler for the page ---------------------------------------------------------------
const MOVE_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']);
document.addEventListener('keydown', ev => {
  if (ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const target = ev.target instanceof Element ? ev.target : null;
  // Esc: the key list closes itself (native dialog); then an open font list; then the phone's sheet.
  if (ev.key === 'Escape') {
    if (keysDialog.open) return;
    if (typeof pickerState !== 'undefined' && pickerState.open) { ev.preventDefault(); closeFontPickers(true); return; }
    if (isPhone() && document.body.classList.contains('controls-open')) { ev.preventDefault(); toggleControls(false); return; }
    return;
  }
  if (keysDialog.open) return;
  // A button row: arrows choose and apply.
  const rowItem = target?.closest('[data-roving] button');
  if (rowItem && MOVE_KEYS.has(ev.key)) {
    if (moveInRow(rowItem, ev.key)) ev.preventDefault();
    return;
  }
  // A slider: arrows, Page Up/Down, Home/End.
  if (target?.matches('input[type="range"]')) {
    if (stepSlider(target, ev)) { ev.preventDefault(); return; }
  }
  if (isTyping(target)) return;
  // A frame's own controls (the mock app) keep their keys; quick keys still work there.
  if (quickKey(ev)) ev.preventDefault();
});

syncRoving();
