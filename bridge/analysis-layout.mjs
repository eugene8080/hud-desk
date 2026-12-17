import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import { ACTIVE_PALETTE, FONTS, PALETTES, SYSTEM, shareDeclarations } from '../app/src/design/tokens.mjs';
import { chartRulesFrom, fontFacesCss, shareCss } from '../app/src/design/share-css.mjs';

// Only inert elements and geometry emitted by phone-company.ts may reach the print browser.
const tags = new Set('p div section figure figcaption h5 table thead tbody tr th td ul li span svg g rect line circle path polyline polygon text title'.split(' '));
const geometry = new Set('viewBox d points x y x1 x2 y1 y2 cx cy r width height text-anchor dominant-baseline shape-rendering'.split(' '));
const esc = value => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const line = value => value.replace(/\s+/g, ' ').trim();
const markdownLine = value => line(value).replace(/[`*_~\[\]<>]/g, '\\$&');

function inert(node, depth = 0) {
  if (depth > 24) return '';
  if (node.nodeType === 3) return esc(node.textContent);
  if (node.nodeType !== 1 || !tags.has(node.localName)) return '';
  const tag = node.localName;
  const attrs = Array.from(node.attributes ?? []).flatMap(({ name, value }) => {
    if (name === 'class' && /^[a-z0-9 -]{1,100}$/i.test(value)) return [` class="${value}"`];
    if (geometry.has(name) && /^[A-Za-z0-9 ,.+%-]+$/.test(value)) return [` ${name}="${value}"`];
    return [];
  }).join('');
  return `<${tag}${attrs}>${Array.from(node.childNodes, child => inert(child, depth + 1)).join('')}</${tag}>`;
}

function detached(content) {
  return parseHTML(`<!doctype html><html><body>${content}</body></html>`).document.body;
}

export function analysisLayout(report) {
  const content = Array.from(detached(report.content).childNodes, node => inert(node)).join('');
  const all = detached(content);
  const description = markdownLine(report.subtitle);
  const widths = row => row.map(cell => [...cell].length);
  const tables = [];
  const emailTables = [];
  for (const table of all.querySelectorAll('table')) {
    const rows = Array.from(table.querySelectorAll('tr'), tr => Array.from(tr.children, cell =>
      line(cell.textContent).replaceAll('`', "'")));
    if (!rows.length) continue;
    const sizes = widths(rows[0]).map((_, index) => Math.max(...rows.map(row => widths(row)[index] ?? 0)));
    const heading = table.closest('section')?.querySelector('h5') || table.closest('figure')?.querySelector('figcaption');
    const tableRows = rows.map(row => row.map((cell, index) => cell + ' '.repeat(sizes[index] - [...cell].length)).join('  ').trimEnd());
    if (table.querySelector('thead')) tableRows.splice(1, 0, sizes.map(size => '-'.repeat(Math.max(1, size))).join('  '));
    const title = heading ? line(heading.firstChild?.textContent ?? heading.textContent) : '';
    tables.push([title && `## ${markdownLine(title)}`, '```', ...tableRows, '```'].filter(Boolean).join('\n'));
    // Gmail rewrites white-space: pre to pre-wrap. Explicit row breaks and nonbreaking padding
    // keep the columns aligned after sanitization, including in a narrow mobile message pane.
    const pre = "font-family:Consolas,Menlo,'Courier New',monospace;font-size:12px;line-height:1.4;white-space:pre;overflow:auto;max-width:100%";
    const emailRows = tableRows.map(row => `<span style="white-space:nowrap">${esc(row).replaceAll(' ', '&nbsp;')}</span>`).join('<br>');
    emailTables.push(`${title ? `<h2 style="font-size:16px">${esc(title)}</h2>` : ''}<pre style="${pre}">${emailRows}</pre>`);
  }
  const facts = Array.from(all.querySelectorAll('.cv > .cv-facts'), p => line(p.textContent));
  const markdown = [`# ${markdownLine(report.title)}`, description, ...facts.map(markdownLine), ...tables,
    markdownLine(report.omitted), markdownLine(report.source)].filter(Boolean).join('\n\n') + '\n';
  const intro = [report.subtitle, ...facts].filter(Boolean).map(value => `<p>${esc(value)}</p>`).join('');
  const emailHtml = `<h1 style="font-size:20px">${esc(report.title)}</h1>${intro}${emailTables.join('')}`
    + `<p>${esc(report.omitted)}</p><p>${esc(report.source)}</p>`;
  return { ...report, content, markdown, emailHtml };
}

// The share page is part of the HUD Desk Design System (docs/design-system.md 'Shares'): the same tokens as the phone
// (app/src/design/tokens.mjs: the active palette in the share theme, the system's fonts, sizes and chart roles), the
// phone's own chart rules, and one stylesheet with the playground (app/src/design/share-css.mjs). Only repository-owned
// CSS and fonts style the page; the fonts are embedded because the print page loads nothing from outside.
const appStyle = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8').match(/<style>([\s\S]+?)<\/style>/)?.[1] ?? '';
const shareFonts = [...new Set([SYSTEM.type.uiFont, SYSTEM.type.valueFont])].map(id => FONTS[id]).filter(font => font.file)
  .map(font => ({ family: font.family, weight: font.weight, format: font.file.endsWith('.woff2') ? 'woff2' : 'truetype',
    base64: readFileSync(new URL(`../${font.file}`, import.meta.url)).toString('base64') }));
const css = shareCss({ declarations: shareDeclarations(PALETTES[ACTIVE_PALETTE], SYSTEM), theme: SYSTEM.share.theme,
  chartRules: chartRulesFrom(appStyle), fontFaces: fontFacesCss(shareFonts) });

export function analysisHtml(layout) {
  return `<!doctype html><html data-theme="${SYSTEM.share.theme}"><head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:">
    <title>${esc(layout.title)}</title><style>${css}</style></head><body>
    <template id="sheet"><article class="sheet"><header><h1>${esc(layout.title)}</h1><p>${esc(layout.subtitle)}</p></header>
      <main class="cv"></main><footer><span>${esc(layout.source)}</span><span>24 / 24</span></footer></article></template>
    <template id="content">${layout.content}</template></body></html>`;
}

// Executed in the offline print browser. PDF and PNG use these exact measured sheets.
export function paginateAnalysis() {
  const template = document.querySelector('#sheet');
  const content = document.querySelector('#content').content.firstElementChild;
  const sheets = [];
  let main;
  function newSheet() {
    const sheet = template.content.firstElementChild.cloneNode(true);
    sheets.push(sheet);
    if (sheets.length > 24) throw new Error('analysis-page-limit');
    document.body.append(sheet);
    main = sheet.querySelector('main');
  }
  const fits = () => main.scrollHeight <= main.clientHeight;
  function block(section) {
    const wrapper = document.createElement('div');
    wrapper.className = 'print-block';
    wrapper.append(section);
    main.append(wrapper);
    return wrapper;
  }
  newSheet();
  for (const section of Array.from(content?.children ?? [])) {
    const element = block(section);
    if (fits()) continue;
    if (main.children.length > 1) {
      newSheet();
      main.append(element);
      if (fits()) continue;
    }
    element.remove();
    const table = section.querySelector('table');
    const tbody = table?.querySelector('tbody');
    if (!tbody || section.querySelector('svg') || section.querySelectorAll('table').length !== 1) throw new Error('analysis-page-limit');
    const rows = Array.from(tbody.rows);
    // Clone the table and its headers for each continuation. A row moves whole to the next sheet.
    const continuation = () => {
      const part = section.cloneNode(true);
      const body = part.querySelector('tbody');
      body.replaceChildren();
      block(part);
      return body;
    };
    let body = continuation();
    for (const row of rows) {
      body.append(row);
      if (fits()) continue;
      if (body.rows.length === 1) throw new Error('analysis-page-limit');
      newSheet();
      body = continuation();
      body.append(row);
      if (!fits()) throw new Error('analysis-page-limit');
    }
  }
  return sheets.map((sheet, i) => {
    sheet.querySelector('footer span:last-child').textContent = `${i + 1} / ${sheets.length}`;
    const { x, y, width } = sheet.getBoundingClientRect();
    return { x, y, width, height: 297 / 25.4 * 96 };
  });
}
