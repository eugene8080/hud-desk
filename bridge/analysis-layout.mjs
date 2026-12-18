import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import { APP_THEMES, DEFAULT_THEME, FONTS, PALETTES, SYSTEM, shareDeclarations } from '../app/src/design/tokens.mjs';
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
const chartRules = chartRulesFrom(appStyle), fontFaces = fontFacesCss(shareFonts);
// One stylesheet per colour theme, made when first asked for. A report names the phone's theme (report.palette, checked
// against APP_THEMES by bridge/analysis-share.mjs); a report without one prints in the default theme.
const sheets = new Map();
export function shareSheet(palette, printBase = SYSTEM.print.base) {
  const id = APP_THEMES.includes(palette) ? palette : DEFAULT_THEME;
  // printBase: the print type scale's one size (pt). Only a layout built in code can set it (the bridge route accepts no
  // such field), for the scale test and the playground; a share from the phone prints at the shipped SYSTEM.print.base.
  const key = `${id}|${printBase}`;
  if (!sheets.has(key)) {
    const system = { ...SYSTEM, print: { ...SYSTEM.print, base: printBase } };
    sheets.set(key, shareCss({ declarations: shareDeclarations(PALETTES[id], system), theme: SYSTEM.share.theme, chartRules, fontFaces }));
  }
  return sheets.get(key);
}

export function analysisHtml(layout) {
  return `<!doctype html><html data-theme="${SYSTEM.share.theme}"><head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:">
    <title>${esc(layout.title)}</title><style>${shareSheet(layout.palette, layout.printBase)}</style></head><body>
    <template id="sheet"><article class="sheet"><header><h1>${esc(layout.title)}</h1><p>${esc(layout.subtitle)}</p></header>
      <main class="cv"></main><footer><span>${esc(layout.source)}</span><span>24 / 24</span></footer></article></template>
    <template id="content">${layout.content}</template></body></html>`;
}

// Executed in the offline print browser. PDF and PNG use these exact measured sheets.
export function paginateAnalysis() {
  const template = document.querySelector('#sheet');
  const content = document.querySelector('#content').content.firstElementChild;
  const sheets = [];
  const tableParts = new WeakMap();
  let main;
  function newSheet() {
    const sheet = template.content.firstElementChild.cloneNode(true);
    sheets.push(sheet);
    if (sheets.length > 24) throw new Error('analysis-page-limit');
    document.body.append(sheet);
    main = sheet.querySelector('main');
  }
  const fits = (page = main) => page.scrollHeight <= page.clientHeight;
  const fill = page => page.lastElementChild
    ? (page.lastElementChild.getBoundingClientRect().bottom - page.getBoundingClientRect().top) / page.clientHeight
    : 0;
  function block(section) {
    const wrapper = document.createElement('div');
    wrapper.className = 'print-block';
    wrapper.append(section);
    main.append(wrapper);
    return wrapper;
  }
  newSheet();
  const sections = Array.from(content?.children ?? []);
  const intraday = sections.find(node => node.matches('.cv-intraday'));
  const pair = sections.find(node => node.matches('.cv-pair'));
  const valuation = pair?.querySelector('.cv-sum')?.closest('section');
  const forward = Array.from(pair?.children ?? []).find(node => node !== valuation);
  const quarters = sections.find(node => node.querySelector('.cv-quarters')) ??
    sections.find(node => node.matches('section.cv-block') && node.querySelector(':scope > .cv-table thead tr')?.children.length === 4);
  const years = sections.find(node => node.querySelector('.cv-years')) ??
    sections.find(node => node.matches('section.cv-block') && node.querySelector(':scope > .cv-table thead tr')?.children.length === 5);
  const charts = sections.filter(node => node.matches('.cv-chart:not(.cv-intraday)'));
  const analysts = sections.find(node => node.matches('.cv-anr'));
  const notes = sections.filter(node => node.matches('p'));
  if (valuation) valuation.append(...notes);
  const numbers = charts.flatMap(chart => {
    const table = chart.querySelector('.cv-numbers');
    if (!table) return [];
    table.querySelector(':scope > .note')?.remove();
    table.prepend(chart.querySelector('h5').cloneNode(true));
    table.remove();
    return [table];
  });

  function row(items) {
    const nodes = items.filter(Boolean);
    if (nodes.length < 2) return nodes;
    const grid = document.createElement('div');
    grid.className = nodes.length === 3 ? 'print-row print-row-three' : 'print-row';
    grid.append(...nodes);
    main.append(grid);
    const fitsRow = grid.offsetHeight <= main.clientHeight && nodes.every(node => node.scrollWidth <= node.clientWidth + 1);
    grid.remove();
    if (fitsRow) return [grid];
    return nodes.length === 3 ? [...row(nodes.slice(0, 2)), nodes[2]] : nodes;
  }

  if (analysts?.querySelector('.cv-anr-chart svg')) {
    analysts.classList.add('print-anr');
    main.append(analysts);
    if (analysts.scrollWidth > analysts.clientWidth + 1 || analysts.offsetHeight > main.clientHeight) {
      analysts.classList.remove('print-anr');
    }
    analysts.remove();
  }
  const used = new Set([intraday, pair, quarters, years, ...charts, analysts]);
  const arranged = [
    ...row([intraday, valuation]),
    ...(valuation ? [] : notes),
    ...row([forward, quarters, years]),
    ...row(charts.filter(node => !node.querySelector('.cv-legend-rows'))),
    ...row(charts.filter(node => node.querySelector('.cv-legend-rows'))),
    ...row(numbers),
    ...(analysts ? [analysts] : []),
    ...sections.filter(node => !used.has(node) && !node.matches('p')),
  ];
  for (const section of arranged) {
    const element = block(section);
    if (fits()) continue;
    const table = section.querySelector('table');
    const tbody = table?.querySelector('tbody');
    if (!tbody || section.querySelector('svg') || section.querySelectorAll('table').length !== 1) {
      newSheet();
      main.append(element);
      if (!fits()) throw new Error('analysis-page-limit');
      continue;
    }
    if (table.matches('.cv-brokers-table') && table.tHead?.rows.length === 1) {
      // Keep the same columns when the continuation contains a different mix of names and ratings.
      const headings = Array.from(table.tHead.rows[0].cells);
      const widths = headings.map(cell => cell.getBoundingClientRect().width);
      const totalWidth = table.getBoundingClientRect().width;
      headings.forEach((cell, i) => { cell.style.width = `${widths[i] / totalWidth * 100}%`; });
      table.style.tableLayout = 'fixed';
    }
    element.remove();
    const rows = Array.from(tbody.rows);
    // Use the remaining space before starting a continuation, repeating the heading and column labels.
    const continuation = () => {
      const part = section.cloneNode(true);
      const body = part.querySelector('tbody');
      body.replaceChildren();
      const wrapper = block(part);
      const result = { wrapper, body, section };
      tableParts.set(wrapper, result);
      return result;
    };
    let part = continuation();
    for (const row of rows) {
      part.body.append(row);
      if (fits()) continue;
      row.remove();
      const placed = Array.from(part.body.rows);
      const hasEarlierContent = main.children.length > 1;
      if (placed.length < 3 && hasEarlierContent) part.wrapper.remove();
      else if (!placed.length) throw new Error('analysis-page-limit');
      newSheet();
      part = continuation();
      if (placed.length < 3 && hasEarlierContent) part.body.append(...placed);
      part.body.append(row);
      if (!fits()) throw new Error('analysis-page-limit');
    }
  }
  // If the report ends in a few table rows, move whole rows from the preceding continuation.
  // For a separate section, move the preceding block when both sheets still fit.
  const lastPageTarget = 0.32;
  if (sheets.length > 1 && fill(main) < lastPageTarget) {
    const previous = sheets.at(-2).querySelector('main');
    const tail = previous.lastElementChild;
    const from = tableParts.get(tail);
    const to = tableParts.get(main.firstElementChild);
    if (from && to && from.section === to.section) {
      while (fill(main) < lastPageTarget && from.body.rows.length > 3) {
        const row = from.body.lastElementChild;
        to.body.prepend(row);
        if (!fits() || fill(previous) < 0.30) {
          from.body.append(row);
          break;
        }
      }
    } else if (tail && previous.children.length > 1) {
      main.prepend(tail);
      if (!fits() || fill(previous) < 0.30) previous.append(tail);
    }
  }
  // Chart text follows the print type scale: an SVG's text is in its own units, so its CSS size is divided by the scale
  // the page gives the SVG (rendered width / viewBox width). The share stylesheet reads --svg-k.
  for (const chart of document.querySelectorAll('.sheet svg[viewBox]')) {
    const box = chart.viewBox.baseVal;
    const rect = chart.getBoundingClientRect();
    // preserveAspectRatio 'meet' (the default): a max-height clamp scales the drawing by the smaller of the two ratios.
    const scale = Math.min(rect.width / box.width, rect.height / box.height);
    if (box?.width > 0 && box.height > 0 && scale > 0) chart.style.setProperty('--svg-k', String(1 / scale));
  }
  // The phone chooses labels by bar spacing. On paper a wide label can still cross an axis
  // or a taller neighbouring bar, so check the actual glyph bounds at the print font size.
  for (const chart of document.querySelectorAll('.sheet .cv-svg:has(.cv-val)')) {
    const [yAxis, xAxis] = chart.querySelectorAll('.cv-axis');
    const baseline = chart.querySelector('.cv-zero');
    if (!yAxis || !xAxis || !baseline) continue;
    const left = Number(yAxis.getAttribute('x1'));
    const right = Number(xAxis.getAttribute('x2'));
    const bottom = Number(xAxis.getAttribute('y1'));
    const zero = Number(baseline.getAttribute('y1'));
    const obstacles = Array.from(chart.querySelectorAll('.cv-bar, .cv-seg, .cv-net, .cv-net-ring'), bar => bar.getBBox());
    const gap = 1.5;
    const intersects = (x, y, w, h, rect) => x < rect.x + rect.width + gap &&
      x + w + gap > rect.x && y < rect.y + rect.height + gap && y + h + gap > rect.y;
    // The latest value takes priority if there is room for only one label.
    for (const label of Array.from(chart.querySelectorAll('.cv-val')).reverse()) {
      const box = label.getBBox();
      const x = Math.max(left + gap, Math.min(box.x, right - gap - box.width));
      let y = box.y;
      const above = Number(label.getAttribute('y')) <= zero;
      let collisions = obstacles.filter(rect => intersects(x, y, box.width, box.height, rect));
      while (collisions.length) {
        y = above
          ? Math.min(...collisions.map(rect => rect.y)) - box.height - gap - 0.01
          : Math.max(...collisions.map(rect => rect.y + rect.height)) + gap + 0.01;
        collisions = obstacles.filter(rect => intersects(x, y, box.width, box.height, rect));
      }
      if (x + box.width > right - gap || y < gap || y + box.height > bottom - gap || Math.abs(y - box.y) > 2 * box.height) {
        label.remove();
        continue;
      }
      label.setAttribute('x', Number(label.getAttribute('x')) + x - box.x);
      label.setAttribute('y', Number(label.getAttribute('y')) + y - box.y);
      obstacles.push({ x, y, width: box.width, height: box.height });
    }
  }
  return sheets.map((sheet, i) => {
    sheet.querySelector('footer span:last-child').textContent = `${i + 1} / ${sheets.length}`;
    const { x, y, width } = sheet.getBoundingClientRect();
    return { x, y, width, height: 297 / 25.4 * 96 };
  });
}
