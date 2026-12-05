import { randomBytes } from 'node:crypto';
import { posix } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { DOMParser, parseHTML } from 'linkedom';
import { decodeHtml, htmlToMarkdown } from './reader-markdown.mjs';
import { MAX_CONTENTS, MAX_LINKS } from './reader-structure.mjs';

const MAX_ENTRIES = 10_000;
const MAX_INFLATED = 100 * 1024 * 1024;
const MAX_ENTRY = 16 * 1024 * 1024;
const MAX_MARKDOWN = 16 * 1024 * 1024;

export class EpubError extends Error {
  constructor(code = 'not a readable EPUB') { super(code); this.code = code; }
}

function validPath(path) {
  return path.length <= 1024 && !/[:\\\x00-\x1f\x7f]/.test(path) &&
    path.replace(/\/$/, '').split('/').every(part => part && part !== '.' && part !== '..');
}

// EPUB only needs single-disk ZIP with stored or deflated entries. Read the directory once and
// inflate only the XML and XHTML we use. Nothing in the archive is extracted onto the filesystem.
export function epubZip(bytes, { maxEntries = MAX_ENTRIES, maxInflated = MAX_INFLATED, maxEntry = MAX_ENTRY } = {}) {
  const zip = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (zip.length < 22) throw new EpubError();
  let end = zip.length - 22;
  for (; end >= Math.max(0, zip.length - 65557); end--) {
    if (zip.readUInt32LE(end) === 0x06054b50 && end + 22 + zip.readUInt16LE(end + 20) === zip.length) break;
  }
  if (end < Math.max(0, zip.length - 65557)) throw new EpubError();
  const count = zip.readUInt16LE(end + 10);
  const start = zip.readUInt32LE(end + 16);
  if (zip.readUInt32LE(end + 4) || zip.readUInt16LE(end + 8) !== count || start + zip.readUInt32LE(end + 12) !== end) throw new EpubError();
  if (count > maxEntries) throw new EpubError('EPUB exceeds ZIP entry limit');
  const entries = new Map();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let cursor = start, total = 0;
  for (let i = 0; i < count; i++) {
    if (cursor + 46 > end || zip.readUInt32LE(cursor) !== 0x02014b50) throw new EpubError();
    const flags = zip.readUInt16LE(cursor + 8), method = zip.readUInt16LE(cursor + 10);
    const packed = zip.readUInt32LE(cursor + 20), size = zip.readUInt32LE(cursor + 24);
    const nameLength = zip.readUInt16LE(cursor + 28), local = zip.readUInt32LE(cursor + 42);
    const next = cursor + 46 + nameLength + zip.readUInt16LE(cursor + 30) + zip.readUInt16LE(cursor + 32);
    if (next > end || zip.readUInt16LE(cursor + 34) || local + 30 > start || zip.readUInt32LE(local) !== 0x04034b50) throw new EpubError();
    const nameBytes = zip.subarray(cursor + 46, cursor + 46 + nameLength);
    let name;
    try { name = decoder.decode(nameBytes); } catch { throw new EpubError(); }
    if (!validPath(name) || entries.has(name)) throw new EpubError('unsafe EPUB ZIP path');
    if (flags & 1) throw new EpubError('DRM-protected EPUB');
    total += size;
    if (size > maxEntry || total > maxInflated) throw new EpubError('EPUB exceeds inflated size limit');
    const localNameLength = zip.readUInt16LE(local + 26);
    const data = local + 30 + localNameLength + zip.readUInt16LE(local + 28);
    if (data + packed > start || flags !== zip.readUInt16LE(local + 6) || method !== zip.readUInt16LE(local + 8) ||
        !nameBytes.equals(zip.subarray(local + 30, local + 30 + localNameLength))) throw new EpubError();
    entries.set(name, { data, packed, size, method });
    cursor = next;
  }
  if (cursor !== end) throw new EpubError();
  return name => {
    const entry = entries.get(name);
    if (!entry) return null;
    const { data, packed, size, method } = entry;
    const raw = zip.subarray(data, data + packed);
    let value;
    try {
      value = method === 0 ? raw : method === 8 ? inflateRawSync(raw, { maxOutputLength: Math.max(1, size) }) : null;
    } catch { throw new EpubError(); }
    if (value?.length !== size) throw new EpubError();
    return value;
  };
}

const nameOf = node => node.localName?.split(':').at(-1).toLowerCase();
const named = (node, name) => [...node.querySelectorAll('*')].filter(child => nameOf(child) === name);
const child = (node, name) => [...node.children].find(element => nameOf(element) === name);
const titleOf = node => node?.textContent.replace(/\s+/gu, ' ').trim().slice(0, 200) ?? '';
const attr = (node, name) => node?.getAttribute(name) ?? '';
const xml = bytes => new DOMParser().parseFromString(decodeHtml(bytes), 'text/xml');

function reference(from, href) {
  if (!href) return null;
  const hash = href.indexOf('#');
  try {
    const path = decodeURIComponent(hash < 0 ? href : href.slice(0, hash));
    const fragment = hash < 0 ? '' : decodeURIComponent(href.slice(hash + 1));
    if (/[:\\?\x00-\x1f]/.test(path) || path.startsWith('/')) return null;
    const file = path ? posix.join(posix.dirname(from), path) : from;
    return validPath(file) && !file.endsWith('/') ? { file, fragment } : null;
  } catch { return null; }
}

const FONT_OBFUSCATION = new Set(['http://www.idpf.org/2008/embedding', 'http://ns.adobe.com/pdf/enc#RC']);
function refuseDrm(read) {
  const bytes = read('META-INF/encryption.xml');
  if (read('META-INF/rights.xml')) throw new EpubError('DRM-protected EPUB');
  if (!bytes) return;
  const encryption = xml(bytes);
  if (named(encryption, 'encryptedkey').length || named(encryption, 'encrypteddata').some(data =>
    !FONT_OBFUSCATION.has(attr(child(data, 'encryptionmethod'), 'Algorithm')))) throw new EpubError('DRM-protected EPUB');
}

function navRows(read, nav, ncx) {
  const rows = [];
  const add = (node, href, level, file) => {
    const target = reference(file, href), title = titleOf(node);
    if (title && target && rows.length < MAX_CONTENTS) rows.push({ title, level, ...target });
  };
  const navBytes = nav && read(nav);
  if (navBytes) {
    const toc = named(xml(navBytes), 'nav').find(node => attr(node, 'epub:type').split(/\s+/).includes('toc') || attr(node, 'role') === 'doc-toc');
    if (toc) for (const link of named(toc, 'a')) {
      let level = 0;
      for (let node = link.parentElement; node && node !== toc; node = node.parentElement) if (nameOf(node) === 'li') level++;
      add(link, attr(link, 'href'), Math.max(1, level), nav);
      if (rows.length >= MAX_CONTENTS) break;
    }
  }
  const ncxBytes = !rows.length && ncx && read(ncx);
  if (ncxBytes) for (const point of named(xml(ncxBytes), 'navpoint')) {
    let level = 1;
    for (let parent = point.parentElement; parent; parent = parent.parentElement) if (nameOf(parent) === 'navpoint') level++;
    add(child(point, 'navlabel'), attr(child(point, 'content'), 'src'), level, ncx);
    if (rows.length >= MAX_CONTENTS) break;
  }
  return rows;
}

export function epubToMarkdown(bytes) {
  const read = epubZip(bytes);
  if (read('mimetype')?.toString('ascii') !== 'application/epub+zip') throw new EpubError();
  refuseDrm(read);
  const container = read('META-INF/container.xml');
  const root = container && named(xml(container), 'rootfile')[0];
  const opf = attr(root, 'full-path');
  const packageBytes = validPath(opf) && read(opf);
  if (!packageBytes) throw new EpubError();
  const pkg = xml(packageBytes);
  const spine = named(pkg, 'spine')[0];
  if (!spine) throw new EpubError();
  const manifest = new Map(named(pkg, 'item').map(node => [attr(node, 'id'), {
    file: reference(opf, attr(node, 'href'))?.file, type: attr(node, 'media-type'), properties: attr(node, 'properties'),
  }]));
  const nav = [...manifest.values()].find(item => item.properties.split(/\s+/).includes('nav'))?.file;
  const ncx = manifest.get(attr(spine, 'toc'))?.file ?? [...manifest.values()].find(item => item.type === 'application/x-dtbncx+xml')?.file;
  const sections = [], anchors = new Map(), pending = [];
  const used = new Set();
  let markdown = '', processed = 0;
  const key = ({ file, fragment }) => `${file}\0${fragment}`;
  for (const ref of named(spine, 'itemref')) {
    const item = manifest.get(attr(ref, 'idref'));
    if (!item?.file || used.has(item.file) || !['application/xhtml+xml', 'text/html'].includes(item.type)) continue;
    used.add(item.file);
    const source = read(item.file);
    if (!source) throw new EpubError();
    processed += source.length;
    if (processed > MAX_INFLATED) throw new EpubError('EPUB exceeds inflated size limit');
    const { document } = parseHTML(decodeHtml(source));
    const body = document.querySelector('body');
    if (!body) continue;
    if (item.file === nav && attr(ref, 'linear') === 'no') continue;
    const id = `EPUBMARK${randomBytes(10).toString('hex')}X`;
    const markers = [];
    for (const element of body.querySelectorAll('[id], a[name], a[href]')) {
      if (markers.length >= MAX_LINKS || anchors.size >= MAX_LINKS) break;
      const fragment = attr(element, 'id') || (nameOf(element) === 'a' ? attr(element, 'name') : '');
      const link = nameOf(element) === 'a' && pending.length + markers.length < MAX_LINKS ? reference(item.file, attr(element, 'href')) : null;
      if (!fragment && !link) continue;
      const title = titleOf(element);
      element.parentNode.insertBefore(document.createTextNode(`${id}${markers.length}Z`), element);
      markers.push({ fragment, link, title });
    }
    const chapter = htmlToMarkdown(body.innerHTML);
    if (!chapter) continue;
    if (markdown) markdown += '\n\n';
    const start = markdown.length;
    anchors.set(key({ file: item.file, fragment: '' }), start);
    const token = `${id}(\\d+)Z`;
    const markerLine = new RegExp(`^(?:${id}\\d+Z[ \\t]*)+\\n{1,2}|${token}`, 'gm');
    let previous = 0;
    for (const match of chapter.matchAll(markerLine)) {
      markdown += chapter.slice(previous, match.index);
      for (const marker of match[0].matchAll(new RegExp(token, 'g'))) {
        const { fragment, title, link } = markers[Number(marker[1])];
        if (fragment) anchors.set(key({ file: item.file, fragment }), markdown.length);
        if (link) pending.push({ title, offset: markdown.length, link });
      }
      previous = match.index + match[0].length;
    }
    markdown += chapter.slice(previous);
    if (markdown.length > MAX_MARKDOWN) throw new EpubError('EPUB exceeds text size limit');
    const heading = markdown.slice(start).match(/^#{1,6}\s+(.+)$/m)?.[1];
    if (sections.length < MAX_CONTENTS) sections.push({ title: heading?.slice(0, 200) || titleOf(document.querySelector('title')), level: 1, offset: start });
  }
  if (!markdown.trim()) throw new EpubError('EPUB has no readable text');
  const rows = navRows(read, nav, ncx).flatMap(({ title, level, ...target }) => {
    const offset = anchors.get(key(target));
    return offset === undefined ? [] : [{ title, level, offset }];
  });
  const links = pending.flatMap(({ link, ...from }) => {
    const target = anchors.get(key(link));
    return target === undefined ? [] : [{ ...from, target }];
  });
  const headings = /^ {0,3}#{1,6}\s+/m.test(markdown);
  return { markdown: `${markdown}\n`, title: titleOf(named(pkg, 'title')[0]), structure: {
    pages: [], contents: rows.length ? rows : headings ? [] : sections.filter(section => section.title), links,
  } };
}
