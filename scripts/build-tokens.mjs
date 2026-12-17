// Writes the HUD Desk Design System colour tokens (app/src/design/tokens.mjs) into the CSS that uses them
// (docs/design-system.md 'How tokens reach the page'). Each target holds one marked region per theme block:
//
//   /* design tokens: generated ... */ ... /* end design tokens */
//
// The region is replaced in place, so everything around it (type scale, spacing, the rules) stays hand-written.
// The CSS stays inline in app/index.html (the theme must apply before the first paint).
//
// Usage: node scripts/build-tokens.mjs           write the regions
//        node scripts/build-tokens.mjs --check   exit 1 if a region differs (tests/design-tokens.test.mjs does the same)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { APP_THEMES, DEFAULT_THEME, REGION_END, REGION_START, rootDeclarations, themeDeclarations } from '../app/src/design/tokens.mjs';

// file, the theme of each region in order of appearance, and the indent the file uses inside a block. 'palettes' is
// the region of whole rules after the light block: one html[data-palette="<id>"] block per app theme other than the
// default (its dark tokens), and one html[data-palette="<id>"][data-theme="light"] block (its light tokens; the extra
// attribute outranks html[data-theme="light"], and the dark block comes after that one, so each wins where it should).
// The page sets data-palette before its first paint (app/index.html's inline script; app/src/colour-theme.ts).
export const TARGETS = [
  { file: 'app/index.html', themes: ['dark', 'light', 'palettes'], indent: '        ' },
  { file: 'app/src/markets-entry.css', themes: ['dark'], indent: '  ' },
];

// A palette block carries only what a palette changes: the fixed colours (--fixed-*) are the same for all, in :root.
const ownDeclarations = (theme, id) => themeDeclarations(theme, id).filter(line => !line.startsWith('--fixed-'));
function paletteRules(indent) {
  const rule = indent.slice(2);
  return APP_THEMES.filter(id => id !== DEFAULT_THEME).flatMap(id => [
    `${rule}html[data-palette="${id}"] {`, ...ownDeclarations('dark', id).map(line => indent + line), `${rule}}`,
    `${rule}html[data-palette="${id}"][data-theme="light"] {`, ...ownDeclarations('light', id).map(line => indent + line), `${rule}}`,
  ]);
}

/** The text of one region, markers included, for a theme ('dark', 'light' or 'palettes') at an indent. */
export function region(theme, indent) {
  if (theme === 'palettes') return [REGION_START, ...paletteRules(indent), indent.slice(2) + REGION_END].join('\n');
  return [REGION_START, ...(theme === 'dark' ? rootDeclarations() : themeDeclarations(theme)), REGION_END].map((line, i) => (i === 0 ? '' : indent) + line).join('\n');
}

/** Replace each marked region of `text` with the generated one; throws when the markers do not match `themes`. */
export function render(text, themes, indent) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  let out = '';
  let rest = text;
  for (const theme of themes) {
    const start = rest.indexOf(REGION_START);
    const end = rest.indexOf(REGION_END, start);
    if (start < 0 || end < 0) throw new Error(`build-tokens: missing token region for ${theme}`);
    out += rest.slice(0, start) + region(theme, indent).replace(/\n/g, eol);
    rest = rest.slice(end + REGION_END.length);
  }
  if (rest.includes(REGION_START)) throw new Error('build-tokens: more token regions than themes');
  return out + rest;
}

const root = new URL('..', import.meta.url);
export function outdated() {
  return TARGETS.filter(({ file, themes, indent }) => {
    const text = readFileSync(new URL(file, root), 'utf8');
    return render(text, themes, indent) !== text;
  }).map(target => target.file);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--check')) {
    const stale = outdated();
    if (stale.length) { console.error(`build-tokens: out of date: ${stale.join(', ')} (run npm run tokens)`); process.exit(1); }
    console.log('build-tokens: up to date');
  } else {
    for (const { file, themes, indent } of TARGETS) {
      const url = new URL(file, root);
      const text = readFileSync(url, 'utf8');
      const next = render(text, themes, indent);
      if (next !== text) { writeFileSync(url, next); console.log(`build-tokens: wrote ${file}`); }
    }
  }
}
