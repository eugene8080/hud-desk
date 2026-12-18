// Source documents for the Reader tour video (docs/video/storyboard-reader.md, scenes R09-R16). Replaces the invented
// Contoso Optics report generator (scripts/video-reader-report.py, removed 2026-12-16): Eugene chose real public-domain
// material for finance viewers (2026-12-16).
//
//   node scripts/video-reader-sources.mjs                    fetch what is missing, verify, clean
//   node scripts/video-reader-sources.mjs --force            fetch again
//   node scripts/video-reader-sources.mjs --accept-changed   accept a source whose SHA-256 differs from the pin
//
// Two documents, both public domain:
//   1. Adam Smith, An Inquiry into the Nature and Causes of the Wealth of Nations (1776). The plain text of Project
//      Gutenberg eBook #3300. Gutenberg's licence lets anyone use the public-domain text, but its trademark terms say a
//      copy that drops the licence must drop every mention of the Gutenberg name too. The video shows the text without
//      the licence, so this script keeps only the text between the START and END markers, drops the producers' credit,
//      and asserts that the name is gone from the output. The repo docs may still cite the source URL (a citation, not
//      a copy of the eBook).
//   2. Board of Governors of the Federal Reserve System, Monetary Policy Report, July 2026 (the Board's semiannual report
//      to Congress). federalreserve.gov/disclaimer.htm: "Unless otherwise indicated, information on Board's website is
//      in the public domain"; it asks for the Board to be cited. A Board document, not a regional Reserve Bank's (those
//      can carry their own copyright). The PDF is kept unchanged: the Reader converts it as it would any PDF.
//
// Downloads go through curl, so the shell's HTTPS_PROXY applies (about 2.4 MB + 2.3 MB; small, see CLAUDE.md's note on
// bulk downloads). Output, all gitignored (.local/):
//   .local/video-reader/sources/<raw files>                      as fetched
//   .local/video-reader/library/Books/The Wealth of Nations.md   the cleaned book: Markdown headings give the Reader's
//                                                                Contents (bridge/reader-structure.mjs markdownStructure)
//   .local/video-reader/library/Reports/Monetary Policy Report - July 2026.pdf
//   .local/video-reader/sources.json                             URLs, SHA-256, bytes, fetch time
// Copy library/Books and library/Reports into the capture's Reader folder (Phase B1 of the storyboard).
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const base = join(root, '.local', 'video-reader');
const sourcesDir = join(base, 'sources');
const library = join(base, 'library');
const force = process.argv.includes('--force');
const acceptChanged = process.argv.includes('--accept-changed');
const log = line => console.log(`[video-reader-sources] ${line}`);

// Pinned 2026-12-16 UTC. Gutenberg regenerates its header now and then (the file said "Most recently updated: July 3,
// 2025" and was served with last-modified 2026-11-02), so a changed hash is not by itself an error: look at the
// difference, then rerun with --accept-changed and update the pin and the storyboard's 'Sources' table.
export const SOURCES = [
  {
    id: 'wealth',
    url: 'https://www.gutenberg.org/cache/epub/3300/pg3300.txt',
    file: 'pg3300.txt',
    sha256: 'e91d52dca43fd0fd69baf7776b00a5d8e74b69675b6b608ca8a0378aaf3ae58d',
    bytes: 2468951,
  },
  {
    id: 'mpr',
    url: 'https://www.federalreserve.gov/monetarypolicy/files/20260710_mprfullreport.pdf',
    file: '20260710_mprfullreport.pdf',
    sha256: 'd8109da697abd4c58a5f1fb074d4b5cbcd197df1baf9e1f6e7620e5812e14a37',
    bytes: 2299583,
  },
];
export const BOOK_FILE = join(library, 'Books', 'The Wealth of Nations.md');
export const REPORT_FILE = join(library, 'Reports', 'Monetary Policy Report - July 2026.pdf');

const sha256 = buffer => createHash('sha256').update(buffer).digest('hex');

function fetchSource(source) {
  const target = join(sourcesDir, source.file);
  if (!force && existsSync(target)) return target;
  // --fail: an HTTP error must not leave an error page saved as the document. A 30 MB cap guards against a wrong URL.
  const result = spawnSync('curl', ['--fail', '--silent', '--show-error', '--location', '--max-time', '180',
    '--max-filesize', String(30 * 1024 * 1024), '--output', `${target}.part`, source.url], { encoding: 'utf8' });
  if (result.error) throw new Error(`curl did not start (${result.error.message}); curl is needed on PATH`);
  if (result.status !== 0) throw new Error(`download failed: ${source.url}: ${result.stderr.trim() || `curl exit ${result.status}`}`);
  // Rename only a complete download, so a broken run never leaves a half file under the real name.
  copyFileSync(`${target}.part`, target);
  log(`fetched ${source.url}`);
  return target;
}

function verify(source, file) {
  const buffer = readFileSync(file);
  const digest = sha256(buffer);
  if (source.id === 'mpr' && buffer.subarray(0, 5).toString('latin1') !== '%PDF-') throw new Error(`${file} is not a PDF`);
  if (source.id === 'wealth' && !buffer.toString('utf8', 0, 4000).includes('Wealth of Nations')) throw new Error(`${file} is not the Wealth of Nations text`);
  if (digest !== source.sha256) {
    const message = `${source.file}: SHA-256 ${digest} (${buffer.length} bytes) differs from the pin ${source.sha256} (${source.bytes} bytes)`;
    if (!acceptChanged) throw new Error(`${message}; check the difference, then rerun with --accept-changed`);
    log(`WARNING ${message}; accepted (--accept-changed): update SOURCES and the storyboard`);
  }
  return { buffer, digest };
}

// ---- Wealth of Nations: Gutenberg plain text -> Reader Markdown ------------------------------------------------------
const SMALL_WORDS = new Set(['a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'in', 'into', 'is', 'its', 'of', 'on', 'or',
  'the', 'to', 'upon', 'which', 'with']);
// Strict Roman numerals up to 39 (the headings' range), so words such as 'civil' or 'mix' are not taken for numerals.
const ROMAN = /^(?=[ivx])x{0,3}(ix|iv|v?i{0,3})\.?$/;

// "OF THE DIVISION OF LABOUR." -> "Of the Division of Labour". Headings in capitals read as shouting on the glasses' small
// font; title case keeps them short and readable. Roman numerals stay in capitals.
function titleCase(text) {
  return text.toLowerCase().replace(/\.\s*$/, '').split(/\s+/).filter(Boolean).map((word, index) => {
    if (ROMAN.test(word)) return word.toUpperCase();
    if (index > 0 && SMALL_WORDS.has(word)) return word;
    return word.replace(/^(\W*)(\w)/, (_, lead, first) => lead + first.toUpperCase());
  }).join(' ');
}

// A paragraph block whose lines carry runs of 3+ spaces between words is one of Smith's price tables (Book I, chapter
// XI): kept line by line in a fence so its columns survive and no line inside it is read as a heading.
const isTable = lines => lines.some(line => /\S {3,}\S/.test(line.trim()));

export function cleanWealth(raw) {
  const text = raw.replace(/\r\n?/g, '\n');
  const start = text.indexOf('\n', text.search(/^\*\*\* START OF THE PROJECT GUTENBERG EBOOK/m));
  const end = text.search(/^\*\*\* END OF THE PROJECT GUTENBERG EBOOK/m);
  if (start < 0 || end < 0 || end <= start) throw new Error('Gutenberg START/END markers not found');
  let body = text.slice(start + 1, end);
  // Drop the title page and the eBook's own contents list: the Reader builds Contents from the headings below. The body
  // starts at the second "INTRODUCTION AND PLAN OF THE WORK." (the first is the contents entry).
  const intro = [...body.matchAll(/^\s*INTRODUCTION AND PLAN OF THE WORK\.\s*$/gm)];
  if (intro.length < 2) throw new Error('body start (INTRODUCTION AND PLAN OF THE WORK.) not found twice');
  body = body.slice(intro[1].index);

  // Split into blocks of non-blank lines; a heading block is recognised by its first line.
  const blocks = body.split(/\n\s*\n/).map(block => block.split('\n').filter(line => line.trim())).filter(lines => lines.length);
  const out = [
    '# The Wealth of Nations',
    '',
    '*An Inquiry into the Nature and Causes of the Wealth of Nations*, by Adam Smith. First published in 1776. Public-domain text.',
  ];
  const counts = { book: 0, chapter: 0, part: 0, article: 0 };
  for (const lines of blocks) {
    const first = lines[0].trim();
    const joined = lines.map(line => line.trim()).join(' ');
    let match;
    if (/^INTRODUCTION AND PLAN OF THE WORK\.$/.test(first)) out.push('', '## Introduction and Plan of the Work');
    else if ((match = /^BOOK ([IVX]+)\.$/.exec(first))) {
      counts.book++;
      out.push('', `## Book ${match[1]}. ${titleCase(lines.slice(1).map(line => line.trim()).join(' '))}`);
    } else if ((match = /^CHAPTER ([IVX]+)\.$/.exec(first))) {
      counts.chapter++;
      out.push('', `### Chapter ${match[1]}. ${titleCase(lines.slice(1).map(line => line.trim()).join(' '))}`);
    } else if (/^APPENDIX TO BOOK IV$/.test(first)) out.push('', '### Appendix to Book IV');
    // The table appendix of Book I, chapter XI carries a literal '#' in the eBook ("# PRICES OF WHEAT").
    else if (/^#\s*PRICES OF WHEAT$/.test(first)) out.push('', '#### Prices of Wheat');
    // 'PART I.' and once 'Part I—' (Book IV, chapter III): case-insensitive, but only a short block with a Roman numeral.
    else if (lines.length <= 3 && (match = /^PART ([IVX]+)\.?\s*[—-]?\s*(.*)$/i.exec(joined))) {
      counts.part++;
      out.push('', `#### Part ${match[1]}. ${match[2].replace(/\.$/, '')}`);
    } else if (lines.length <= 3 && (match = /^ARTICLE ([IVX]+)\.?\s*[—-]?\s*(.*)$/.exec(joined))) {
      counts.article++;
      out.push('', `##### Article ${match[1]}. ${match[2].replace(/\.$/, '')}`);
    } else if (lines.length <= 3 && /^APPENDIX TO ARTICLES/.test(joined)) {
      out.push('', `##### ${joined.replace(/^APPENDIX TO ARTICLES I\. AND II\./, 'Appendix to Articles I and II.').replace(/\.$/, '')}`);
    } else if (lines.length === 1 && /^CONCLUSION\.$/.test(first)) out.push('', '#### Conclusion');
    else if (isTable(lines)) {
      const indent = Math.min(...lines.map(line => /^ */.exec(line)[0].length));
      out.push('', '```text', ...lines.map(line => line.slice(indent).trimEnd()), '```');
    } else {
      // A body paragraph that starts with '#' or '>' would turn into a heading or a quote: escape that first character.
      out.push('', joined.replace(/\s+/g, ' ').replace(/^([#>])/, '\\$1'));
    }
  }
  const markdown = `${out.join('\n')}\n`;

  // The structure the video relies on: 5 books, 32 chapters (11 + 5 + 4 + 9 + 3), the three passages the storyboard's
  // questions are about, and no Gutenberg name or producer credit anywhere (trademark terms, and the public-repo rule
  // of naming no living people).
  if (counts.book !== 5 || counts.chapter !== 32) throw new Error(`expected 5 books and 32 chapters, found ${counts.book} and ${counts.chapter}`);
  for (const passage of ['eighteen distinct operations', 'led by an invisible hand', 'negligence and profusion']) {
    if (!markdown.toLowerCase().includes(passage)) throw new Error(`passage missing after cleaning: "${passage}"`);
  }
  // The producers' credit sits in the header's 'Credits:' line, which the START marker already cuts; 'eBook' would mean
  // header or licence text survived.
  if (/gutenberg|credits:|\bebook\b/i.test(markdown)) throw new Error('Gutenberg name, licence text or producer credit left in the cleaned text');
  return { markdown, counts };
}

// ---- Run ---------------------------------------------------------------------------------------------------------------
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const dir of [sourcesDir, join(library, 'Books'), join(library, 'Reports')]) mkdirSync(dir, { recursive: true });
  const manifest = { madeAt: new Date().toISOString(), sources: [] };
  for (const source of SOURCES) {
    const file = fetchSource(source);
    const { buffer, digest } = verify(source, file);
    manifest.sources.push({ id: source.id, url: source.url, file: source.file, sha256: digest, bytes: buffer.length });
    if (source.id === 'wealth') {
      const { markdown, counts } = cleanWealth(buffer.toString('utf8'));
      writeFileSync(BOOK_FILE, markdown);
      log(`book: ${BOOK_FILE} (${markdown.length} characters; ${counts.book} books, ${counts.chapter} chapters, ${counts.part} parts, ${counts.article} articles)`);
    } else {
      copyFileSync(file, REPORT_FILE);
      log(`report: ${REPORT_FILE} (${buffer.length} bytes)`);
    }
  }
  writeFileSync(join(base, 'sources.json'), JSON.stringify(manifest, null, 2));
  log(`manifest: ${join(base, 'sources.json')}`);
}
