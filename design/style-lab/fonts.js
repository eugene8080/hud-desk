// Font catalogue and pickers for the HUD Desk style lab (2026-12-01).
//
// Eugene: "I want a lot more font options. pull in some from the g2 hud desk app itself and pull in
// some fonts from my garmin watch face HTML". Three pickers per direction (Heading, Body, Glasses values),
// each a searchable, grouped list whose entries preview their own name in their own font:
// - System fonts (nothing to load).
// - HUD Desk on G2: the 17 glasses fonts the app ships, drawn pixel by pixel on a canvas from the app's
//   own glyph tables (fonts/g2-bitmap-fonts.js, built by tools/build-fonts.py), at 1x, 2x or 3x. They are
//   pictures, so they serve headings and values; running body text cannot wrap or select in a canvas.
// - Outline fonts on this PC: copied OFL files (fonts/outline, fonts/DepartureMono-Regular.woff2).
// - The Garmin watch-face editors' FONT_GROUPS and a UI sans group: loaded from Google Fonts only when
//   picked (a <link> to fonts.googleapis.com, as the editors do), or when a group's "Show previews" is
//   tapped (a small subset with just the letters of the names). Allowed in this lab only, at Eugene's
//   request; never in the app or the website.
//
// Loaded before lab.js as a classic script: lab.js's top-level S, cur() and changed() are read only
// when the functions below run, never while this file loads.
'use strict';

const GOOGLE_NOTE = 'loads from Google Fonts when picked';
const MONO_FALLBACK = 'var(--f-mono)', SANS_FALLBACK = 'var(--f-sans)';
// Single quotes: the value goes into a frame's style="..." attribute, where a double quote would end it.
const quoteFamily = name => `'${name.replace(/['"]/g, '')}'`;
// The system stacks of phone.css (--f-*), written out for the export (the app has no such variables).
const SYSTEM_STACKS = {
  '--f-pixel': '"Departure Mono", ui-monospace, monospace',
  '--f-sans': 'Roboto, system-ui, -apple-system, "Segoe UI", "Helvetica Neue", Arial, sans-serif',
  '--f-cond': '"Roboto Condensed", "sans-serif-condensed", Bahnschrift, "Arial Narrow", sans-serif',
  '--f-mono': 'ui-monospace, "Roboto Mono", "Droid Sans Mono", "Cascadia Mono", Consolas, monospace',
};
const expandStack = css => css.replace(/var\((--f-[a-z]+)\)/g, (whole, name) => SYSTEM_STACKS[name] || whole);

// The Garmin watch-face editors' FONT_GROUPS (faces/terminal/editor/claude-terminal-editor.html in the
// watch-face repository; the grid editor has the same list), in their order.
const GARMIN_GROUPS = [
  ['Modern / neo-grotesque', ['Chivo Mono', 'Geist Mono', 'Reddit Mono', 'Fragment Mono', 'Commit Mono', 'DM Mono', 'Red Hat Mono', 'Spline Sans Mono', 'Martian Mono', 'Azeret Mono', 'Roboto Mono']],
  ['Coding / humanist', ['JetBrains Mono', 'Fira Code', 'Fira Mono', 'Source Code Pro', 'IBM Plex Mono', 'Inconsolata', 'Ubuntu Mono', 'Ubuntu Sans Mono', 'Noto Sans Mono', 'Oxygen Mono', 'Cousine', 'PT Mono', 'Nanum Gothic Coding', 'Anonymous Pro', 'Victor Mono']],
  ['Technical / squared', ['Share Tech Mono', 'Kode Mono', 'B612 Mono', 'Space Mono', 'Overpass Mono', 'Lekton', 'Nova Mono']],
  ['Typewriter / serif', ['Courier Prime', 'Cutive Mono', 'Xanh Mono']],
  ['Display / novelty', ['Major Mono Display', 'Syne Mono', 'Monofett']],
  ['Dot matrix / pixel / LED', ['Doto', 'Handjet', 'Bitcount Grid Double', 'Bitcount Grid Single', 'Bitcount Grid Double Ink', 'Bitcount Single', 'Bitcount Single Ink', 'Bitcount', 'DotGothic16', 'Press Start 2P', 'Tiny5', 'Workbench', 'Sixtyfour', 'Sixtyfour Convergence', 'VT323', 'Silkscreen']],
];
const UI_SANS = ['Inter', 'IBM Plex Sans', 'Space Grotesk', 'Manrope', 'DM Sans', 'Outfit', 'Sora', 'Rubik', 'Barlow', 'Archivo', 'Public Sans', 'Figtree', 'Plus Jakarta Sans', 'Chakra Petch', 'Rajdhani', 'Exo 2', 'Oxanium', 'Saira'];
const UI_DISPLAY = ['Orbitron', 'Michroma', 'Audiowide'];

const googleFont = (name, fallback, extra = {}) => ({
  id: `gf:${name}`, name, family: name, css: `${quoteFamily(name)}, ${fallback}`, google: true,
  source: 'Google Fonts (loaded on demand in the lab)', url: `https://fonts.google.com/specimen/${name.replace(/ /g, '+')}`,
  licence: 'see the specimen page (most are SIL OFL 1.1); download needs Eugene\u2019s OK before the app self-hosts it', ...extra,
});

// The outline fonts copied into fonts/ (tools/build-fonts.py); families are prefixed "HD" so a Google
// font of the same name loaded later cannot replace the local file.
const LOCAL_FONTS = [
  { id: 'local:departure', name: 'Departure Mono', family: 'Departure Mono', file: 'fonts/DepartureMono-Regular.woff2', licenceFile: 'fonts/DEPARTURE-MONO-OFL.txt', note: 'sharp at 11, 22, 33 px' },
  { id: 'local:plexvar', name: 'IBM Plex Mono variable (Blex\u2019s source)', family: 'HD IBM Plex Mono Var', file: 'fonts/outline/IBMPlexMonoVar-Roman.ttf', licenceFile: 'fonts/outline/IBMPlexMonoVar-Roman-OFL.txt' },
  { id: 'local:plex', name: 'IBM Plex Mono Regular', family: 'HD IBM Plex Mono', file: 'fonts/outline/IBMPlexMono-Regular.ttf', licenceFile: 'fonts/outline/IBMPlexMono-Regular-OFL.txt' },
  { id: 'local:roboto', name: 'Roboto Mono variable', family: 'HD Roboto Mono', file: 'fonts/outline/RobotoMono-VariableFont_wght.ttf', licenceFile: 'fonts/outline/RobotoMono-VariableFont_wght-OFL.txt' },
  { id: 'local:chivo', name: 'Chivo Mono variable', family: 'HD Chivo Mono', file: 'fonts/outline/ChivoMono-VariableFont_wght.ttf', licenceFile: 'fonts/outline/ChivoMono-VariableFont_wght-OFL.txt' },
  { id: 'local:doto', name: 'Doto variable', family: 'HD Doto', file: 'fonts/outline/Doto-Variable.ttf', licenceFile: 'fonts/outline/Doto-Variable-OFL.txt' },
  { id: 'local:chakra', name: 'Chakra Petch SemiBold', family: 'HD Chakra Petch', file: 'fonts/outline/ChakraPetch-SemiBold.ttf', licenceFile: 'fonts/outline/ChakraPetch-SemiBold-OFL.txt' },
].map(f => ({ ...f, css: `${quoteFamily(f.family)}, ${MONO_FALLBACK}`, source: 'local OFL file (copied from this PC)', licence: 'SIL OFL 1.1' }));

const G2 = (window.G2_FONTS || []).map(f => ({
  id: `g2:${f.id}`, name: f.label, bitmap: f, css: MONO_FALLBACK,
  source: 'app bitmap (app/src/fonts, drawn on a canvas)', licence: f.licence, licenceFile: `fonts/${f.licenceFile}`,
}));

// Groups; roles: which pickers list the group.
const FONT_GROUPS = [
  { title: 'System fonts', roles: ['head', 'body', 'values'], fonts: [
    { id: 'sys:sans', name: 'Sans (Roboto on Android)', css: 'var(--f-sans)', source: 'system font', licence: 'not shipped (the phone\u2019s own)' },
    { id: 'sys:cond', name: 'Condensed (Roboto Condensed)', css: 'var(--f-cond)', source: 'system font', licence: 'not shipped (the phone\u2019s own)' },
    { id: 'sys:mono', name: 'Mono (system)', css: 'var(--f-mono)', source: 'system font', licence: 'not shipped (the phone\u2019s own)' },
  ] },
  { title: 'HUD Desk on G2', note: 'pixel-true, from the app\u2019s glyph tables', roles: ['head', 'values'], fonts: G2 },
  { title: 'Outline fonts on this PC', note: 'copied OFL files', roles: ['head', 'body', 'values'], fonts: LOCAL_FONTS },
  ...GARMIN_GROUPS.map(([title, names]) => ({
    title: `Garmin watch faces: ${title}`, note: GOOGLE_NOTE, google: true, roles: ['head', 'body', 'values'],
    fonts: names.map(name => googleFont(name, MONO_FALLBACK)),
  })),
  { title: 'UI sans for body text', note: GOOGLE_NOTE, google: true, roles: ['head', 'body', 'values'],
    fonts: [...UI_SANS.map(name => googleFont(name, SANS_FALLBACK)), ...UI_DISPLAY.map(name => googleFont(name, SANS_FALLBACK, { displayOnly: true }))] },
];
const AUTO_VALUES = { id: 'auto', name: 'As the direction draws it', css: '', source: 'the direction\u2019s own (D: system mono chips; others: the body font)', licence: '' };
const FONT_BY_ID = new Map([[AUTO_VALUES.id, AUTO_VALUES], ...FONT_GROUPS.flatMap(g => g.fonts.map(f => [f.id, f]))]);

// Saved choices from before the pickers ('pixel', 'sans', 'cond', 'mono').
const LEGACY_FONT = { pixel: 'local:departure', sans: 'sys:sans', cond: 'sys:cond', mono: 'sys:mono' };
const fontId = id => LEGACY_FONT[id] || (FONT_BY_ID.has(id) ? id : null);
const fontOf = id => FONT_BY_ID.get(fontId(id)) || FONT_BY_ID.get('sys:sans');
const fontCss = id => fontOf(id).css || '';
const bitmapOf = id => fontOf(id).bitmap || null;

// ---- Google Fonts, on demand (the editors' URL form) ---------------------------------------------
const googleLinks = new Set();
function addGoogleLink(key, href) {
  if (googleLinks.has(key)) return;
  googleLinks.add(key);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  link.dataset.lab = 'google-fonts';
  document.head.append(link);
}
const googleFamily = name => name.replace(/ /g, '+');
function ensureGoogleFont(id) {
  const f = fontOf(id);
  if (f.google) addGoogleLink(`full:${f.name}`, `https://fonts.googleapis.com/css2?family=${googleFamily(f.name)}&display=swap`);
}
// One request per group with just the letters of its names (Google's text= subset): small, and only
// when "Show previews" is tapped.
function previewGoogleGroup(group) {
  const letters = [...new Set(group.fonts.map(f => f.name).join(''))].join('');
  addGoogleLink(`preview:${group.title}`, `https://fonts.googleapis.com/css2?${group.fonts.map(f => `family=${googleFamily(f.name)}`).join('&')}&text=${encodeURIComponent(letters)}&display=swap`);
}

// ---- G2 bitmap text on a canvas -----------------------------------------------------------------
// Each glyph pixel becomes round(scale x devicePixelRatio) device pixels, so every pixel has the same
// size (sharp on a 2.625x phone too); the canvas's CSS size is that divided by the ratio.
const glyphCache = new Map();
function glyphsOf(font) {
  let map = glyphCache.get(font.id);
  if (map) return map;
  map = new Map();
  for (const entry of font.glyphs.split(';')) {
    const [hex, rest] = entry.split(':');
    const code = parseInt(hex, 16);
    if (font.kind === 'cell') {
      // One row per cell row; 8 bits a row up to 8 px wide, 16 beyond; high bit = leftmost.
      const digits = font.width > 8 ? 4 : 2;
      const rows = Array.from({ length: rest.length / digits }, (_, i) => parseInt(rest.slice(i * digits, i * digits + digits), 16));
      map.set(code, { adv: font.width, w: font.width, xo: 0, top: 0, bits: digits * 4, rows });
    } else {
      // BDF box from the pen on the baseline: top row at ascent - yoff - height.
      const [adv, w, h, xo, yo, hexRows] = rest.split(',');
      const digits = 2 * Math.ceil(Number(w) / 8);
      const rows = Array.from({ length: Number(h) }, (_, i) => parseInt(hexRows.slice(i * digits, i * digits + digits), 16));
      map.set(code, { adv: Number(adv), w: Number(w), xo: Number(xo), top: font.ascent - Number(yo) - Number(h), bits: digits * 4, rows });
    }
  }
  glyphCache.set(font.id, map);
  return map;
}
function drawBitmap(text, font, scale, color) {
  const glyphs = glyphsOf(font);
  const fallback = glyphs.get(0x3f);
  const placed = [];
  let x = 0;
  for (const ch of text) {
    const g = glyphs.get(ch.codePointAt(0)) ?? (ch.trim() ? fallback : glyphs.get(0x20));
    if (!g) { x += font.width || 6; continue; }
    placed.push([x, g]);
    x += g.adv;
  }
  const width = Math.max(1, x), height = font.height;
  const ratio = window.devicePixelRatio || 1;
  const px = Math.max(1, Math.round(scale * ratio));
  const canvas = document.createElement('canvas');
  canvas.width = width * px;
  canvas.height = height * px;
  canvas.style.width = `${(width * px) / ratio}px`;
  canvas.style.height = `${(height * px) / ratio}px`;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = color;
  for (const [x0, g] of placed) {
    for (let gy = 0; gy < g.rows.length; gy++) {
      const y = g.top + gy;
      if (y < 0 || y >= height) continue;
      for (let gx = 0; gx < g.w; gx++) if ((g.rows[gy] >>> (g.bits - 1 - gx)) & 1) ctx.fillRect((x0 + g.xo + gx) * px, y * px, px, px);
    }
  }
  canvas.className = 'bm';
  canvas.setAttribute('aria-hidden', 'true');
  return canvas;
}
// Replace an element's text with the bitmap drawing; the text stays for screen readers and the checks.
function bitmapText(el, font, scale) {
  const text = el.textContent;
  if (!text.trim()) return;
  const st = getComputedStyle(el);
  const shown = st.textTransform === 'uppercase' ? text.toUpperCase() : text;
  const label = document.createElement('span');
  label.className = 'bm-text';
  label.textContent = text;
  el.replaceChildren(label, drawBitmap(shown, font, scale, st.color));
  el.classList.add('has-bm');
}
// Headings: the page title and card titles. Values: list-row values (and D's chips and legend chip).
function paintBitmaps(root) {
  for (const ph of root.querySelectorAll('.ph')) {
    const s = S.dirs[ph.dataset.dir];
    const head = bitmapOf(s.head), values = bitmapOf(s.values);
    if (head) for (const el of ph.querySelectorAll('.brand-name, .card-t')) bitmapText(el, head, s.hscale || 2);
    if (values) for (const el of ph.querySelectorAll('.row-v, .mirror-key i')) bitmapText(el, values, s.vscale || 1);
  }
}

// What the export says about a chosen font.
function fontInfo(id, scale) {
  const f = fontOf(id);
  return {
    id: f.id, name: f.name, family: f.family ?? (f.bitmap ? f.name : null), stack: f.css ? expandStack(f.css) : null,
    source: f.source, licence: f.licence, file: f.file ?? f.licenceFile ?? null, url: f.url ?? null,
    ...(f.bitmap ? { bitmap: { scale, linePx: f.bitmap.height * scale, table: `app/src/fonts (${f.bitmap.kind})` } } : {}),
    ...(f.displayOnly ? { displayOnly: true } : {}),
  };
}

// ---- Pickers ---------------------------------------------------------------------------------------
// Keyboard (Eugene, 2026-12-01: "use my keyboard navigate around the html and use the arrows to quickly
// edit the dropdowns"). Closed, the picker is a select-only combobox: Up/Down apply the previous/next
// font at once, Home/End the first/last, typed letters the next name that starts with them, Enter or
// Space open the list. Open, focus is in the search box (a combobox over the listbox): typing filters,
// Up/Down move the active option (aria-activedescendant), Enter picks it, Esc closes and returns to the
// picker button. Fonts are picked the same way by mouse, touch and keys (applyFont).
const PICKER_ROLES = { head: 'Heading font', body: 'Body font', values: 'Glasses values' };
const pickerState = { open: null };
const typeAhead = { text: '', at: 0 };

function previewNode(f, size = 18) {
  if (f.bitmap) {
    // 2x for the fonts up to 15 px tall (22-30 px), 1x from 16 px (16-22 px): all readable in the list.
    const scale = f.bitmap.height <= 15 ? 2 : 1;
    const wrap = document.createElement('span');
    wrap.className = 'fp-name';
    wrap.append(drawBitmap(f.name, f.bitmap, scale, '#e4e6ea'));
    return wrap;
  }
  const span = document.createElement('span');
  span.className = 'fp-name';
  span.textContent = f.name;
  if (f.css) span.style.fontFamily = f.css;
  span.style.fontSize = `${size}px`;
  return span;
}

// The groups a picker lists, and its options in list order.
function pickerGroups(role) {
  return [...(role === 'values' ? [{ title: 'Default', fonts: [AUTO_VALUES] }] : []), ...FONT_GROUPS.filter(g => g.roles.includes(role))];
}
const pickerOptions = role => pickerGroups(role).flatMap(g => g.fonts);
const currentFontId = role => (role === 'values' && fontId(cur().values) === 'auto') ? 'auto' : fontOf(cur()[role]).id;

// One way to choose a font: the list (click, tap, Enter) and the closed picker's keys all come here.
function applyFont(role, id) {
  cur()[role] = id;
  // A G2 font's starting scale: headings 2x for fonts up to 15 px, 1x from 16 px (2x of a 17-21 px
  // font does not fit the header at 360 px); values 1x.
  const bitmap = bitmapOf(id);
  if (bitmap && role === 'head') cur().hscale = bitmap.height >= 16 ? 1 : 2;
  if (bitmap && role === 'values') cur().vscale = 1;
  changed();
  if (typeof announce === 'function') announce(`${PICKER_ROLES[role]}: ${FONT_BY_ID.get(id)?.name ?? id}`);
}

function buildList(role, list) {
  const selectedId = currentFontId(role);
  let n = 0;
  list.replaceChildren(...pickerGroups(role).map(g => {
    const box = document.createElement('div');
    box.className = 'fp-group';
    box.setAttribute('role', 'group');
    const head = document.createElement('div');
    head.className = 'fp-gh';
    head.id = `fp-${role}-g${n++}`;
    box.setAttribute('aria-labelledby', head.id);
    head.textContent = g.title;
    if (g.note) { const small = document.createElement('small'); small.textContent = g.note; head.append(small); }
    if (g.google) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lab-btn small fp-preview';
      btn.textContent = 'Show previews';
      btn.addEventListener('click', ev => { ev.stopPropagation(); previewGoogleGroup(g); btn.disabled = true; btn.textContent = 'Previews loading'; });
      head.append(btn);
    }
    box.append(head);
    for (const f of g.fonts) {
      // Options are not tab stops: the search box keeps focus and points at the active one.
      const item = document.createElement('div');
      item.className = 'fp-item';
      item.id = `fp-${role}-o${n++}`;
      item.dataset.id = f.id;
      item.dataset.search = f.name.toLowerCase();
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(selectedId === f.id));
      item.append(previewNode(f));
      if (f.bitmap) { const sr = document.createElement('span'); sr.className = 'bm-text'; sr.textContent = f.name; item.append(sr); }
      if (f.displayOnly) { const tag = document.createElement('span'); tag.className = 'fp-tag'; tag.textContent = 'display only'; item.append(tag); }
      if (f.note) { const tag = document.createElement('span'); tag.className = 'fp-tag'; tag.textContent = f.note; item.append(tag); }
      box.append(item);
    }
    return box;
  }));
}

function filterList(list, query) {
  const q = query.trim().toLowerCase();
  for (const group of list.querySelectorAll('.fp-group')) {
    let any = false;
    for (const item of group.querySelectorAll('.fp-item')) {
      const show = !q || item.dataset.search.includes(q);
      item.hidden = !show;
      any ||= show;
    }
    group.hidden = !any;
  }
}

// The active option of an open list (aria-activedescendant on the search box).
function setActive(root, item) {
  const search = root.querySelector('.fp-search');
  root.querySelectorAll('.fp-item.active').forEach(el => el.classList.remove('active'));
  if (!item) { search.removeAttribute('aria-activedescendant'); return; }
  item.classList.add('active');
  search.setAttribute('aria-activedescendant', item.id);
  item.scrollIntoView({ block: 'nearest' });
}

function openPicker(root) {
  const role = root.dataset.role;
  closeFontPickers(false);
  pickerState.open = role;
  const btn = root.querySelector('.fp-btn'), pop = root.querySelector('.fp-pop'), list = root.querySelector('.fp-list'), search = root.querySelector('.fp-search');
  buildList(role, list);
  search.value = '';
  pop.hidden = false;
  btn.setAttribute('aria-expanded', 'true');
  search.setAttribute('aria-expanded', 'true');
  setActive(root, list.querySelector('[aria-selected="true"]') || list.querySelector('.fp-item'));
  search.focus();
}

function initFontPickers() {
  for (const root of document.querySelectorAll('.fpick')) {
    const role = root.dataset.role;
    root.innerHTML = `<button type="button" class="fp-btn" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-controls="fp-list-${role}" aria-label="${PICKER_ROLES[role]}"><span class="fp-cur"></span><span class="fp-src"></span><span class="fp-caret" aria-hidden="true">▾</span></button>
      <div class="lab-seg fp-scale" data-roving role="radiogroup" aria-label="${PICKER_ROLES[role]} pixel scale" hidden><button type="button" data-scale="1">1x</button><button type="button" data-scale="2">2x</button><button type="button" data-scale="3">3x</button></div>
      <div class="fp-pop" hidden><input type="search" class="fp-search" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="fp-list-${role}" placeholder="Search ${PICKER_ROLES[role].toLowerCase()}s" aria-label="Search ${PICKER_ROLES[role].toLowerCase()}s"><div class="fp-list" id="fp-list-${role}" role="listbox" aria-label="${PICKER_ROLES[role]}"></div></div>`;
    const btn = root.querySelector('.fp-btn'), list = root.querySelector('.fp-list'), search = root.querySelector('.fp-search');
    btn.addEventListener('click', () => { if (pickerState.open === role) closeFontPickers(true); else openPicker(root); });
    // Closed picker: arrows, Home/End and type-ahead apply a font at once.
    btn.addEventListener('keydown', ev => {
      if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
      const options = pickerOptions(role);
      const at = options.findIndex(f => f.id === currentFontId(role));
      let next = null;
      if (ev.key === 'ArrowDown') next = Math.min(options.length - 1, at + 1);
      else if (ev.key === 'ArrowUp') next = Math.max(0, at - 1);
      else if (ev.key === 'Home') next = 0;
      else if (ev.key === 'End') next = options.length - 1;
      else if (ev.key.length === 1 && /\S/.test(ev.key) && !(typeAhead.text === '' && /[0-9[\]?]/.test(ev.key))) {
        // Letters typed within 0.7 s add up ("te" -> Terminus); a match after the current one wins.
        const now = Date.now();
        typeAhead.text = (now - typeAhead.at < 700 ? typeAhead.text : '') + ev.key.toLowerCase();
        typeAhead.at = now;
        const order = [...options.slice(at + 1), ...options.slice(0, at + 1)];
        const hit = order.find(f => f.name.toLowerCase().startsWith(typeAhead.text)) || order.find(f => f.name.toLowerCase().includes(typeAhead.text));
        if (hit) next = options.indexOf(hit);
        ev.stopPropagation();  // a letter here is type-ahead, not a lab quick key
      } else return;
      ev.preventDefault();
      if (next !== null && next !== at && options[next]) applyFont(role, options[next].id);
    });
    // Open list: the search box keeps focus.
    search.addEventListener('input', () => {
      filterList(list, search.value);
      setActive(root, list.querySelector('.fp-item:not([hidden])'));
    });
    search.addEventListener('keydown', ev => {
      const items = [...list.querySelectorAll('.fp-item:not([hidden])')];
      const at = items.indexOf(list.querySelector('.fp-item.active'));
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        const next = ev.key === 'ArrowDown' ? Math.min(items.length - 1, at + 1) : Math.max(0, at - 1);
        setActive(root, items[next]);
      } else if (ev.key === 'PageDown' || ev.key === 'PageUp') {
        ev.preventDefault();
        const next = ev.key === 'PageDown' ? Math.min(items.length - 1, at + 8) : Math.max(0, at - 8);
        setActive(root, items[next]);
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        const item = items[at] || items[0];
        if (item) { closeFontPickers(true); applyFont(role, item.dataset.id); }
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        closeFontPickers(true);
      }
    });
    list.addEventListener('click', ev => {
      const item = ev.target.closest('.fp-item');
      if (!item) return;
      closeFontPickers(true);
      applyFont(role, item.dataset.id);
    });
    // Focus leaving the picker (Tab out of the search box) closes the list.
    root.addEventListener('focusout', ev => {
      if (pickerState.open === role && !root.contains(ev.relatedTarget)) closeFontPickers(false);
    });
    root.querySelector('.fp-scale').addEventListener('click', ev => {
      const b = ev.target.closest('button[data-scale]');
      if (!b) return;
      cur()[role === 'head' ? 'hscale' : 'vscale'] = Number(b.dataset.scale);
      changed();
    });
  }
}
// returnFocus: put focus back on the picker button that opened the list (Esc, a pick).
function closeFontPickers(returnFocus = false) {
  const open = pickerState.open;
  pickerState.open = null;
  for (const root of document.querySelectorAll('.fpick')) {
    root.querySelector('.fp-pop').hidden = true;
    root.querySelector('.fp-btn').setAttribute('aria-expanded', 'false');
    root.querySelector('.fp-search').setAttribute('aria-expanded', 'false');
    if (returnFocus && open && root.dataset.role === open) root.querySelector('.fp-btn').focus();
  }
  return Boolean(open);
}
// Called from syncControls: the current choice of each picker, its source and its pixel scale.
function syncFontPickers() {
  const s = cur();
  for (const root of document.querySelectorAll('.fpick')) {
    const role = root.dataset.role;
    const f = role === 'values' && fontId(s.values) === 'auto' ? AUTO_VALUES : fontOf(s[role]);
    root.querySelector('.fp-cur').replaceChildren(previewNode(f, 16));
    root.querySelector('.fp-src').textContent = f.google ? 'Google Fonts' : f.bitmap ? 'G2 bitmap' : f.id.startsWith('local:') ? 'local file' : f.id === 'auto' ? 'default' : 'system';
    // The button's name carries the value, so a screen reader reads "Heading font: Terminus 6x12 mono".
    root.querySelector('.fp-btn').setAttribute('aria-label', `${PICKER_ROLES[role]}: ${f.name}`);
    const scaleBox = root.querySelector('.fp-scale');
    scaleBox.hidden = !f.bitmap || role === 'body';
    const scale = role === 'head' ? (s.hscale || 2) : (s.vscale || 1);
    scaleBox.querySelectorAll('button').forEach(b => b.classList.toggle('on', Number(b.dataset.scale) === scale));
  }
}
