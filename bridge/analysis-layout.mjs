import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';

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

// The phone and print use the same SVG classes and light chart palette. Only repository-owned CSS can style the pages.
const appStyle = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8').match(/<style>([\s\S]+?)<\/style>/)?.[1] ?? '';
const phoneCharts = [...appStyle.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .filter(([, selector]) => /\.cv(?:\b|[-])/.test(selector)).map(([rule]) => rule).join('\n');
const css = `
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  :root { color-scheme: light; --surface: white; --text: #151515; --muted: #505050;
    --line: #b0b0b0; --ctl-line: #a0a0a0; --accent: #0d6b3b; --bad-text: #b3261e;
    --font-head: Arial, sans-serif; --font-value: Consolas, "Liberation Mono", monospace;
    --head-weight: 700; --s1: 11.5px; --s2: 14px; }
  html, body { margin: 0; background: var(--surface); color: var(--text); font: 13px/1.36 Arial, sans-serif;
    -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  ${phoneCharts}
  .sheet { width: 210mm; height: calc(297mm - 1px); padding: 9mm 10mm; display: flex;
    flex-direction: column; break-after: page; overflow: hidden; }
  .sheet:last-child { break-after: auto; }
  header { flex: none; border-bottom: 1px solid var(--line); padding-bottom: 7px; margin-bottom: 10px; }
  header h1 { font-size: 22px; line-height: 1.2; margin: 0 0 4px; overflow-wrap: anywhere; }
  header p, footer, .note, .muted { color: var(--muted); font-size: 11.5px; }
  p { margin: 0 0 3px; }
  main.cv { flex: 1; min-height: 0; padding: 0; }
  footer { flex: none; display: flex; align-items: flex-end; justify-content: space-between; gap: 14px;
    border-top: 1px solid var(--line); padding-top: 6px; margin-top: 8px; overflow-wrap: anywhere; }
  footer span:last-child { white-space: nowrap; }
  .print-block { display: flow-root; margin-bottom: 9px; }
  .print-row { display: grid; grid-template-columns: repeat(var(--columns, 2), minmax(0, 1fr)); gap: 16px; align-items: start; }
  .print-row-three { --columns: 3; }
  .print-row > *, .print-anr > * { min-width: 0; }
  .print-row .cv-table + p { margin-top: 8px; }
  .print-anr { display: grid; grid-template-columns: minmax(0, 4fr) minmax(0, 6fr); gap: 4px 16px; align-items: start; }
  .print-anr > :is(h5, p) { grid-column: 1 / -1; }
  .print-anr .cv-anr-chart { margin-top: 0; }
  .cv h5, .cv-intraday figcaption { margin-top: 4px; font-size: 21.5px; }
  .cv-table { font-family: var(--font-head); font-size: 21.5px; line-height: 1.14; }
  .cv-table :is(th, td) { padding-block: 1px; white-space: normal; overflow-wrap: anywhere; vertical-align: top; }
  .print-row .cv-table td.num, .print-anr .cv-table td.num { white-space: nowrap; }
  .cv-brokers-table :is(th, td) { overflow-wrap: break-word; }
  .cv-brokers-table td:nth-child(4) { white-space: normal; }
  .cv-brokers-table tbody tr:nth-child(even) { background: #f3f4f5; }
  .cv-scroll, .cv-brokers-scroll { max-height: none; overflow: visible; }
  figcaption { font-weight: 600; }
  .cv-svg { max-height: 290px; }
  .cv-svg text { font-size: 12px; }
  .cv-svg .cv-val { font-family: var(--font-head); font-size: 15px; }
  .cv-anr-svg { max-height: 360px; }
  .cv .cv-legend { font-size: 21.5px; font-weight: 400; }
  .cv .cv-legend.cv-legend-rows { display: flex; gap: 3px 12px; align-items: baseline; }
  .cv .cv-legend-rows li { display: flex; gap: 4px; }
  .cv-key { display: inline-block; margin-right: 3px; }
  .cv-intraday .cv-source { margin-top: 2px; }
`;

export function analysisHtml(layout) {
  return `<!doctype html><html data-theme="light"><head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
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
    ...numbers,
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
  return sheets.map((sheet, i) => {
    sheet.querySelector('footer span:last-child').textContent = `${i + 1} / ${sheets.length}`;
    const { x, y, width } = sheet.getBoundingClientRect();
    return { x, y, width, height: 297 / 25.4 * 96 };
  });
}
