// Checks for the static website in site/ (deployed to GitHub Pages by .github/workflows/pages.yml):
// both pages exist, every local link, image and font resolves, nothing loads from another origin,
// the privacy page carries store/privacy-and-terms.md, and no private data is in the files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderMarkdown, renderPrivacyPage, SOURCE } from '../scripts/build-site-privacy.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const site = join(repo, 'site');
// CRLF is read as LF: git stores LF, and a Windows checkout (core.autocrlf) may write CRLF.
const read = path => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');

/** Every file under a directory, as absolute paths. */
function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const pages = () => walk(site).filter(path => extname(path) === '.html');

/** href and src attribute values of one HTML file, with the tag each sits on. */
function references(html) {
  const refs = [];
  for (const tag of html.matchAll(/<([a-z]+)\b[^>]*>/gi)) {
    for (const attr of tag[0].matchAll(/\s(href|src)="([^"]*)"/g)) {
      refs.push({ tag: tag[1].toLowerCase(), attr: attr[1], value: attr[2], element: tag[0] });
    }
  }
  return refs;
}

const isExternal = value => /^[a-z][a-z0-9+.-]*:/i.test(value);

/** Ids declared in an HTML file. */
const ids = html => new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]));

/** Width and height from a PNG header (IHDR is always the first chunk). */
function pngSize(path) {
  const bytes = readFileSync(path);
  assert.equal(bytes.toString('latin1', 1, 4), 'PNG', `${path} is a PNG`);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/** Visible text of an HTML fragment, entities decoded, whitespace collapsed. */
function textOf(html) {
  return html
    .replace(/<br>\n?/g, ' ')
    // Inline tags vanish without a space ('</a>,' stays ','); blocks sit on their own lines.
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

test('the website has an index page and a privacy page', () => {
  for (const name of ['index.html', 'privacy.html', 'style.css', 'site.js', 'favicon.svg']) {
    assert(existsSync(join(site, name)), `site/${name} exists`);
  }
});

test('every local link, image, script and stylesheet in the website resolves', () => {
  for (const page of pages()) {
    const html = read(page);
    const pageIds = ids(html);
    for (const ref of references(html)) {
      if (isExternal(ref.value)) continue;
      const [pathPart, hash] = ref.value.split('#');
      const target = pathPart === '' ? page : resolve(dirname(page), pathPart.split('?')[0]);
      const where = `${relative(repo, page)}: ${ref.attr}="${ref.value}"`;
      assert(target.startsWith(site), `${where} stays inside site/`);
      // './' is the folder itself; GitHub Pages serves its index.html.
      const file = existsSync(target) && statSync(target).isDirectory() ? join(target, 'index.html') : target;
      assert(existsSync(file), `${where} points to an existing file`);
      if (hash) {
        const targetIds = file === page ? pageIds : ids(read(file));
        assert(targetIds.has(hash), `${where}: #${hash} exists in ${relative(repo, file)}`);
      }
    }
  }
});

test('the stylesheet\'s font and every url() in it resolve', () => {
  const css = read(join(site, 'style.css'));
  const urls = [...css.matchAll(/url\("?([^")]+)"?\)/g)].map(match => match[1]);
  assert(urls.includes('fonts/DepartureMono-Regular.woff2'), 'the heading font is self-hosted');
  for (const url of urls) {
    assert(!isExternal(url), `style.css url(${url}) is local`);
    assert(existsSync(join(site, url)), `style.css url(${url}) exists`);
  }
  assert(existsSync(join(site, 'fonts', 'DEPARTURE-MONO-OFL.txt')), 'the font licence ships with the font');
  assert.match(read(join(site, 'fonts', 'DEPARTURE-MONO-OFL.txt')), /SIL OPEN FONT LICENSE Version 1\.1/);
});

test('the website loads nothing from another origin', () => {
  for (const page of pages()) {
    for (const ref of references(read(page))) {
      // Links the visitor clicks may go anywhere; anything the browser fetches by itself must not.
      if (ref.tag === 'a') continue;
      assert(!isExternal(ref.value) && !ref.value.startsWith('//'),
        `${relative(repo, page)}: <${ref.tag} ${ref.attr}="${ref.value}"> is served from site/`);
    }
  }
  const script = read(join(site, 'site.js'));
  assert(!/\bfetch\(|XMLHttpRequest|sendBeacon|https?:\/\//.test(script), 'site.js makes no network calls');
});

test('every image has alt text and its real width and height', () => {
  for (const page of pages()) {
    for (const ref of references(read(page)).filter(r => r.tag === 'img')) {
      const where = `${relative(repo, page)}: ${ref.value}`;
      assert.match(ref.element, /\salt="[^"]*"/, `${where} has an alt attribute`);
      const width = ref.element.match(/\swidth="(\d+)"/);
      const height = ref.element.match(/\sheight="(\d+)"/);
      assert(width && height, `${where} has width and height (no layout jump while it loads)`);
      if (ref.value.endsWith('.png')) {
        const size = pngSize(resolve(dirname(page), ref.value));
        assert.deepEqual({ width: Number(width[1]), height: Number(height[1]) }, size, `${where} size`);
      }
    }
  }
});

test('the glasses captures are the store\'s 576x288 pictures, unchanged', () => {
  const dir = join(site, 'img', 'glasses');
  const files = readdirSync(dir).filter(name => name.endsWith('.png'));
  assert(files.length >= 8, 'enough screens for the rotator');
  for (const name of files) {
    assert.deepEqual(pngSize(join(dir, name)), { width: 576, height: 288 }, name);
    assert(readFileSync(join(dir, name)).equals(readFileSync(join(repo, 'store', 'screenshots', name))),
      `${name} is a copy of store/screenshots/${name}`);
  }
});

test('the privacy page is store/privacy-and-terms.md, regenerated', () => {
  const markdown = read(join(repo, SOURCE));
  const page = read(join(site, 'privacy.html'));
  assert.equal(page, renderPrivacyPage(markdown),
    'site/privacy.html is out of date: run npm run site:privacy');
});

test('the privacy page has the policy\'s headings, in order', () => {
  const markdown = read(join(repo, SOURCE));
  const expected = [...markdown.matchAll(/^(#{1,3})\s+(.+)$/gm)]
    .map(match => ({ level: match[1].length, text: match[2].trim() }));
  const page = read(join(site, 'privacy.html'));
  const found = [...page.matchAll(/<h([1-3])[^>]*>([^]*?)<\/h\1>/g)]
    .map(match => ({ level: Number(match[1]), text: textOf(match[2]) }));
  assert(expected.some(h => h.text === 'Privacy Policy') && expected.some(h => h.text === 'Terms of Use'),
    'the policy has both parts');
  assert.deepEqual(found, expected);
  assert.deepEqual(renderMarkdown(markdown).headings, expected);
});

test('the privacy page shows the policy\'s words', () => {
  const markdown = read(join(repo, SOURCE));
  // The Markdown with its syntax removed: heading marks, bold marks and the rule.
  const plain = markdown
    .split('\n')
    .filter(line => !/^-{3,}$/.test(line.trim()))
    .map(line => line.replace(/^#{1,3}\s+/, '').replace(/\*\*/g, ''))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  const page = read(join(site, 'privacy.html'));
  const main = page.match(/<main[^>]*>([^]*?)<\/main>/);
  assert(main, 'privacy.html has a <main>');
  assert.equal(textOf(main[1]), plain);
});

test('the website holds no private data', () => {
  // This repo is public (CLAUDE.md, 'Public repo: no private data in tracked files').
  const allowedMail = 'quietsignal.apps@gmail.com';
  const files = walk(site).filter(path => ['.html', '.css', '.js', '.svg', '.txt'].includes(extname(path)));
  for (const path of files) {
    const text = read(path);
    const where = relative(repo, path);
    for (const mail of text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || []) {
      assert.equal(mail, allowedMail, `${where}: only the public support address (${mail})`);
    }
    assert(!/\.ts\.net\b/i.test(text), `${where}: no tailnet host name`);
    assert(!/\b(?:\d{1,3}\.){3}\d{1,3}\b/.test(text), `${where}: no IP address`);
    assert(!/\b[A-Z]:[\\/](?:Users|dev)\b/i.test(text), `${where}: no local path`);
    assert(!/%USERPROFILE%|%OneDrive%/i.test(text), `${where}: no local path placeholder`);
  }
});

test('the Pages workflow deploys site/ with the official actions', () => {
  const workflow = read(join(repo, '.github', 'workflows', 'pages.yml'));
  for (const action of ['actions/configure-pages@', 'actions/upload-pages-artifact@', 'actions/deploy-pages@']) {
    assert(workflow.includes(action), `uses ${action}`);
  }
  assert.match(workflow, /path:\s*site\b/, 'uploads site/');
  assert.match(workflow, /branches:\s*\[main\]/, 'deploys from main only');
  assert.match(workflow, /'site\/\*\*'/, 'runs when site/ changes');
  assert.match(workflow, /workflow_dispatch:/, 'can be started by hand');
});
