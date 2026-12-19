// Checks for the static website in site/ (deployed to GitHub Pages by .github/workflows/pages.yml):
// both pages exist, every local link, image and font resolves, nothing loads from another origin except
// the GoatCounter visit counter, the privacy page carries store/privacy-and-terms.md, and no private data is
// in the files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COUNTER, COUNTER_SRC, renderMarkdown, renderPrivacyPage, SOURCE } from '../scripts/build-site-privacy.mjs';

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

test('the stylesheet loads no web font, and every url() in it resolves', () => {
  // Revamp 2026-12-19: system-ui type, as in the phone app; no font files to fetch.
  const css = read(join(site, 'style.css'));
  assert(!/@font-face/.test(css), 'no web font');
  for (const url of [...css.matchAll(/url\("?([^")]+)"?\)/g)].map(match => match[1])) {
    assert(!isExternal(url), `style.css url(${url}) is local`);
    assert(existsSync(join(site, url)), `style.css url(${url}) exists`);
  }
});

test('the website loads nothing from another origin except the visit counter', () => {
  for (const page of pages()) {
    for (const ref of references(read(page))) {
      // Links the visitor clicks may go anywhere; anything the browser fetches by itself must not.
      if (ref.tag === 'a') continue;
      // Canonical metadata does not load a resource. Its destination is checked below.
      if (ref.tag === 'link' && ref.attr === 'href' && ref.element.includes(' rel="canonical"')) continue;
      // The one exception (Eugene, 2026-12-03): GoatCounter's script, exactly the COUNTER tag. Another
      // script, attribute order or endpoint from that host still fails here.
      // ref.element is the opening tag, so the comparison covers every attribute.
      if (ref.tag === 'script' && `${ref.element}</script>` === COUNTER) continue;
      assert(!isExternal(ref.value) && !ref.value.startsWith('//'),
        `${relative(repo, page)}: <${ref.tag} ${ref.attr}="${ref.value}"> is served from site/`);
    }
  }
  const script = read(join(site, 'site.js'));
  assert(!/\bfetch\(|XMLHttpRequest|sendBeacon|https?:\/\//.test(script), 'site.js makes no network calls');
});

// The short sign-up addresses are bare redirects (Eugene, 2026-12-18: no tracking of our own, no third-party scripts on
// them): they carry no counter. tests/key-signup-redirect.test.mjs pins their content, including "no <script>".
const REDIRECT_DIRS = ['fmp', 'twelve-data'].map(dir => join(site, dir, 'index.html'));

test('content pages declare their canonical and Open Graph URLs on huddesk.ai', () => {
  for (const page of pages().filter(path => !REDIRECT_DIRS.includes(path))) {
    const path = relative(site, page).split(sep).join('/');
    const url = `https://huddesk.ai/${path === 'index.html' ? '' : path}`;
    const html = read(page);
    assert.deepEqual([...html.matchAll(/<link rel="canonical" href="([^"]+)">/g)].map(match => match[1]), [url], path);
    assert.deepEqual([...html.matchAll(/<meta property="og:url" content="([^"]+)">/g)].map(match => match[1]), [url], path);
  }
});

test('both pages count visits with the one counter tag in <head>, and the policy discloses it', () => {
  assert(COUNTER.includes(`src="${COUNTER_SRC}"`) && COUNTER.includes('data-goatcounter="https://quietsignalapp.goatcounter.com/count"'));
  for (const page of pages().filter(path => !REDIRECT_DIRS.includes(path))) {
    const html = read(page);
    const where = relative(repo, page);
    assert.equal(html.split(COUNTER).length - 1, 1, `${where}: the counter tag once`);
    assert(html.indexOf(COUNTER) < html.indexOf('</head>'), `${where}: the counter is in <head>`);
  }
  // The visitor must be told: the policy's own section, and the data section of the index page.
  assert.match(read(join(repo, SOURCE)), /^### This website\n.*GoatCounter.*no cookies/m);
  assert.match(read(join(site, 'index.html')), /This website counts visits with GoatCounter, without cookies\./);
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

test('glasses captures show at whole-number scale: 1x on desktop, never shrunk; full width only on phones', () => {
  // Eugene, 2026-12-03: the screens were unreadable when drawn below their 576 px width.
  const css = read(join(site, 'style.css'));
  assert.match(css, /\.lens img\s*\{[^}]*width:\s*576px/);
  assert.match(css, /\.lens img\s*\{[^}]*max-width:\s*none/);
  assert.match(css, /\.view img\s*\{[^}]*width:\s*576px[^}]*max-width:\s*none/);
  assert.match(css, /image-rendering:\s*pixelated/);
  assert.match(css, /--lens-1x:\s*608px/, 'the media column fits one 1x capture and its card padding');
  assert.match(css, /@media \(max-width: 640px\)[\s\S]*?\.lens img, \.view img, \.hero-rotator \.lens img\s*\{[^}]*width:\s*100%/);
});

const STARTER_NEWS_DISCLOSURE = 'On first install, News includes four free papers from BBC, CBC, The Guardian and CNN. Your PC fetches their public pages. You can remove the papers in Settings > Reader > News feeds. Your PC also fetches links and feeds you add and their articles, so the sites see your PC\'s internet address. If a site refuses, the bridge may read a public archive copy.';
const PUBLISHED_NEWS_DISCLOSURE = 'Links you add, and the News feeds you add with their articles, are fetched by your PC, so those sites see your PC\'s internet address; if a site refuses, the bridge may read a public archive copy.';
const REDDIT_DISCLOSURE = '**Reddit in Reader.** Your PC fetches the Reddit pages you add, through your PC’s Chrome where needed. If you add a private Reddit RSS link, the bridge stores the link on your PC, sends it only to Reddit when fetching the feed, and displays a masked address on your phone. HUD Desk does not collect Reddit passwords or session cookies.';
const PREMIUM_DRAFT_DISCLOSURE = '**Premium HUD styles (DRAFT — for review before publication).** If you purchase an optional premium HUD style or pack, checkout, payment processing, tax and receipts are handled by Gumroad as Merchant of Record under Gumroad\'s own privacy policy and terms; HUD Desk never sees or collects your payment card details. Quiet Signal keeps your purchase email address and Gumroad order reference solely to deliver your signed licence key (`HUD1-…`), assist with refund requests and recover a lost key if you contact quietsignal.apps@gmail.com. Inside the app, your licence key and any pack style selections are verified offline on your phone, stay in the Even app\'s local storage, and are never logged or sent to your PC bridge or any server. You can delete the key from your phone at any time under Settings → HUD home → Licence (Remove key).';

// Mail and messages in AI Chat (2026-12-15): a DRAFT store paragraph; the website page waits for approval.
const MAIL_DISCLOSURE = "**Mail and messages in AI Chat (draft, 2026-12-15).** Off by default. When you turn on Mail and messages for an AI chat (per chat on the glasses, or for new chats in Settings → AI Chat), the bridge on your PC searches and reads the Email module's mailboxes and your Beeper chats for that chat's questions. Matching messages, sender details, dates, subjects, attachment names and the text of PDFs it reads go to the engine you picked. A cloud engine receives that data. Ollama processes it on your PC. Claude (workspace) can save a PDF attachment into its working folder on request. On request, Claude, Claude (workspace), Codex and bridge-connected OpenRouter can list, create or edit unsent drafts in your selected Gmail mailbox. The bridge uploads the draft text, recipients and chosen attachments to Gmail. New attachments come from the source email or, in Claude (workspace), from that chat's working folder. Draft confirmations are stored with the chat. AI Chat cannot send email.";

// Run code and skills for Claude (workspace) (2026-12-15): a DRAFT store paragraph; the website page waits for approval.
const WORKSPACE_CODE_DISCLOSURE = "**Claude (workspace) runs code (draft, 2026-12-15).** With Run code and skills on (the default), Claude (workspace) can run Python, shell commands and your installed Claude skills on your PC, with your Windows or macOS user's rights, to do what you ask in a chat. That code can read and change anything your user account can, not only the working folder. Scripts and temporary files go to a scratch folder in your PC's temporary folder; when the working folder syncs to OneDrive, Google Drive or Dropbox, HUD Desk moves new code files out of it into that scratch folder (it never deletes them). What Claude reads or produces while doing so is sent to Anthropic under your Claude account, as for any Claude chat. Turn it off in Settings → AI Chat → Claude (workspace).";

function publishedPolicy(markdown, page) {
  // These store disclosures can ship before their separately approved website updates.
  const news = page.includes(PUBLISHED_NEWS_DISCLOSURE) ? markdown.replace(STARTER_NEWS_DISCLOSURE, PUBLISHED_NEWS_DISCLOSURE) : markdown;
  const gap = news.includes('\r\n') ? '\r\n\r\n' : '\n\n';
  const mail = page.includes('<strong>Mail and messages in AI Chat') ? news : news.replace(MAIL_DISCLOSURE + gap, '');
  const code = page.includes('<strong>Claude (workspace) runs code') ? mail : mail.replace(gap + WORKSPACE_CODE_DISCLOSURE, '');
  const reddit = page.includes('<strong>Reddit in Reader.</strong>') ? code : code.replace(REDDIT_DISCLOSURE + gap, '');
  const jarvis = page.includes('<strong>Okay Krakora.</strong>') ? reddit
    : reddit.replace(/^\*\*Okay Krakora\.\*\*[^\r\n]+(?:\r?\n){2}/m, '');
  const jev = page.includes('<strong>TypeSafe Jev in Okay Krakora') ? jarvis
    : jarvis.replace(/^\*\*TypeSafe Jev in Okay Krakora \(draft, [^\r\n]+(?:\r?\n){2}/m, '');
  const chesly = page.includes('<strong>Chesly in Messaging and Email') ? jev
    : jev.replace(/^\*\*Chesly in Messaging and Email \(draft, [^\r\n]+(?:\r?\n){2}/m, '');
  return page.includes('Premium HUD styles') ? chesly : chesly.replace(gap + PREMIUM_DRAFT_DISCLOSURE, '');
}

test('the privacy page matches the store policy apart from the pending News disclosures', () => {
  const markdown = read(join(repo, SOURCE));
  assert.ok(markdown.includes(STARTER_NEWS_DISCLOSURE));
  assert.ok(markdown.includes(REDDIT_DISCLOSURE));
  const page = read(join(site, 'privacy.html'));
  assert.equal(page, renderPrivacyPage(publishedPolicy(markdown, page)),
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
  const page = read(join(site, 'privacy.html'));
  const markdown = publishedPolicy(read(join(repo, SOURCE)), page);
  // The Markdown with its syntax removed: heading marks, bold marks and the rule.
  const plain = markdown
    .split('\n')
    .filter(line => !/^-{3,}$/.test(line.trim()))
    .map(line => line.replace(/^#{1,3}\s+/, '').replace(/\*\*/g, ''))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  const main = page.match(/<main[^>]*>([^]*?)<\/main>/);
  assert(main, 'privacy.html has a <main>');
  assert.equal(textOf(main[1]), plain);
});

test('the website holds no private data', () => {
  // This repo is public (CLAUDE.md, 'Public repo: no private data in tracked files').
  const allowedMail = 'quietsignal.apps@gmail.com';
  const files = walk(site).filter(path => ['.html', '.css', '.js', '.svg', '.txt', '.xml'].includes(extname(path)));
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

// ---- Colour themes (revamp, Eugene 2026-12-19: "doesn't look copied"; his pick: direction C, a theme switcher) ----

/** The custom properties of one CSS rule body, as a map. */
const declarations = body => Object.fromEntries([...body.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));
/** The variables each site theme sets, read from style.css. '' is the default (Tokyo Night). */
function themeVars(css) {
  const out = {};
  for (const match of css.matchAll(/html\[data-site-theme="([a-z-]+)"\]\s*\{([^}]*)\}/g)) out[match[1]] = declarations(match[2]);
  const root = css.match(/:root, html\[data-site-theme="tokyo-night"\]\s*\{([^}]*)\}/);
  assert(root, 'Tokyo Night is the default on :root');
  out[''] = declarations(root[1]);
  out['tokyo-night'] = out[''];
  const systemLight = css.match(/@media \(prefers-color-scheme: light\)\s*\{\s*html:not\(\[data-site-theme\]\)\s*\{([^}]*)\}/);
  assert(systemLight, 'Auto follows a light system setting');
  out['system-light'] = declarations(systemLight[1]);
  return out;
}
/** WCAG 2 relative luminance of #rrggbb. */
const luminance = hex => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('every theme in the switcher has its colours in style.css, and the switcher lists them all', async () => {
  const { SITE_THEMES } = await import('../scripts/site-chrome.mjs');
  const themes = themeVars(read(join(site, 'style.css')));
  for (const [id] of SITE_THEMES) assert(themes[id], `style.css defines theme '${id || 'auto'}'`);
  for (const id of Object.keys(themes).filter(id => id && id !== 'system-light')) {
    assert(SITE_THEMES.some(([themeId]) => themeId === id), `the switcher offers '${id}'`);
  }
  assert.deepEqual(themes['system-light'], themes.light, 'Auto on a light system is the Light theme');
});

test('every theme passes WCAG AA: text, muted text and links on the page and on cards, button text on the accent', () => {
  const themes = themeVars(read(join(site, 'style.css')));
  for (const [id, v] of Object.entries(themes)) {
    for (const ground of ['ground', 'surface', 'surface2']) {
      for (const ink of ['text', 'muted', 'link']) {
        const ratio = contrast(v[ink], v[ground]);
        assert(ratio >= 4.5, `${id || 'default'}: --${ink} ${v[ink]} on --${ground} ${v[ground]} is ${ratio.toFixed(2)}:1`);
      }
    }
    const button = contrast(v['accent-ink'], v.accent);
    assert(button >= 4.5, `${id || 'default'}: button text on the accent is ${button.toFixed(2)}:1`);
  }
});

test('no terminal look: no scanline overlay, no green theme accent, no prompt glyphs in headings', () => {
  // Eugene, 2026-12-19: not the all-green look, no terminal lines; green only inside real glasses captures.
  const css = read(join(site, 'style.css'));
  assert(!/body::after|--scan-/.test(css), 'no scanline overlay');
  for (const [id, v] of Object.entries(themeVars(css))) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(v.accent.slice(i, i + 2), 16));
    assert(!(g > r * 1.3 && g > b * 1.3), `${id || 'default'}: accent ${v.accent} is not green`);
  }
  for (const page of pages()) assert(!/class="prompt"/.test(read(page)), `${relative(repo, page)}: no '>' prompt in headings`);
});

// ---- Content added on 2026-11-30 -------------------------------------------------------------------

test('the footer and the setup section link to the issue forms', () => {
  const issues = 'https://github.com/eugene8080/hud-desk/issues/new/choose';
  const index = read(join(site, 'index.html'));
  const footer = index.slice(index.indexOf('<footer'));
  const setup = index.slice(index.indexOf('id="setup"'), index.indexOf('</section>', index.indexOf('id="setup"')));
  for (const [where, html] of [['footer', footer], ['setup', setup], ['privacy footer', read(join(site, 'privacy.html'))]]) {
    assert(html.includes(`href="${issues}">Report a bug</a>`), `${where}: Report a bug`);
    // 'Suggest a feature' in the footers, 'suggest a feature' inside the setup sentence.
    assert(['Suggest', 'suggest'].some(word => html.includes(`href="${issues}">${word} a feature</a>`)), `${where}: Suggest a feature`);
  }
});

test('the Pictures section shows one picture in all four views, in order', () => {
  const index = read(join(site, 'index.html'));
  const section = index.slice(index.indexOf('id="pictures"'), index.indexOf('</section>', index.indexOf('id="pictures"')));
  const views = [...section.matchAll(/<figure class="view">[^]*?<img src="([^"]+)"[^]*?<b>([^<]+)<\/b>/g)].map(m => [m[1], m[2]]);
  assert.deepEqual(views.map(v => v[1]), ['Original Picture', 'Zoom', 'AI Readout', 'AI Labels']);
  // The colour original comes first (Eugene: "show the original colored picture before being processed").
  const source = section.indexOf('<figure class="source">');
  assert(source >= 0 && source < section.indexOf('<figure class="view">'), 'the colour original precedes the four views');
  assert(section.includes('src="img/source/infographic.png"'), 'the original is the infographic');
  assert.deepEqual(views.map(v => v[0]), ['31-infographic-picture', '32-infographic-zoom', '33-infographic-readout', '34-infographic-labels']
    .map(name => `img/glasses/${name}.png`));
});

test('every picture in site/img is used by a page', () => {
  const pagesText = pages().map(read).join('\n');
  for (const path of walk(join(site, 'img'))) {
    const rel = relative(site, path).split(sep).join('/');
    assert(pagesText.includes(`"${rel}"`) || pagesText.includes(`"https://huddesk.ai/${rel}"`), `${rel} is referenced`);
  }
});

// ---- Tour video (click-to-load YouTube; Eugene 2026-12-08) --------------------------------

test('the home page has a click-to-load tour video after the hero, with no YouTube request at load', () => {
  const index = read(join(site, 'index.html'));
  const heroEnd = index.indexOf('</section>', index.indexOf('class="hero"'));
  const tourStart = index.indexOf('id="tour"');
  const featuresStart = index.indexOf('id="features"');
  assert(tourStart > heroEnd && tourStart < featuresStart, 'tour section sits after the hero and before the module tabs');
  assert.match(index, /Watch the 4-minute tour/);
  assert.match(index, /href="https:\/\/youtube\.com\/shorts\/ftVVKovQjOQ"/);
  assert.match(index, /src="img\/video\/tour-poster\.jpg"/);
  assert(existsSync(join(site, 'img', 'video', 'tour-poster.jpg')), 'local poster exists');
  // Static markup: poster link to the watch URL, embed URL only in a data attribute (no iframe yet).
  assert(!/<iframe\b/i.test(index), 'no iframe in the initial HTML');
  const embed = index.match(/data-youtube-embed[^>]*data-embed-src="([^"]+)"|data-embed-src="([^"]+)"[^>]*data-youtube-embed/);
  assert(embed, 'click-to-load host has data-youtube-embed and data-embed-src');
  const embedSrc = embed[1] || embed[2];
  assert.equal(embedSrc, 'https://www.youtube-nocookie.com/embed/HtZRN_1xOh0');
  assert.match(index, /href="https:\/\/www\.youtube\.com\/watch\?v=HtZRN_1xOh0"/);
  // site.js must not hard-code a YouTube URL (the no-network test already forbids https:// in the file);
  // it must wire the poster click and build an iframe from data-embed-src with autoplay and the allow list.
  const script = read(join(site, 'site.js'));
  assert.match(script, /data-youtube-embed|youtube-embed/);
  assert.match(script, /createElement\('iframe'\)/);
  assert.match(script, /autoplay=1/);
  assert.match(script, /allow.*autoplay; encrypted-media; picture-in-picture; fullscreen/);
  assert.match(read(join(site, 'style.css')), /aspect-ratio:\s*16\s*\/\s*9/);
});

test('the privacy policy discloses the click-to-load YouTube videos and the local theme choice', () => {
  assert.match(read(join(repo, SOURCE)), /colours, that choice stays in your browser's local storage and is not sent anywhere/);
  assert.match(read(join(repo, SOURCE)),
    /The videos on the home page come from YouTube \(youtube-nocookie\.com\) and each loads only after you press play/);
});

// ---- HUD home & Markets (2026-12-12) ------------------------------------------------------

test('the home page has a HUD home section near the top with all seven styles', () => {
  const index = read(join(site, 'index.html'));
  const heroEnd = index.indexOf('</section>', index.indexOf('class="hero"'));
  const hudStart = index.indexOf('id="hud-home"');
  const featuresStart = index.indexOf('id="features"');
  assert(hudStart > heroEnd && hudStart < featuresStart, 'HUD home sits after the hero and before the module list');
  const section = index.slice(hudStart, index.indexOf('</section>', hudStart));
  assert(section.includes('data-rotator'), 'HUD home has a style carousel');
  const expected = [
    ['57-hud-vector-ledger.png', 'Vector Ledger'],
    ['58-hud-capital-maven.png', 'Capital Maven'],
    ['59-hud-archival-index.png', 'Archival Index'],
    ['60-hud-smoked-optics.png', 'Smoked Optics'],
    ['61-hud-phosphor-strata.png', 'Phosphor Strata'],
    ['62-hud-veil-meridian.png', 'Veil Meridian'],
    ['63-hud-prism-chassis.png', 'Prism Chassis'],
  ];
  const slides = [...section.matchAll(/<img src="img\/glasses\/([^"]+)"[\s\S]*?<p class="slide-cap"><b>([^<]+)<\/b>/g)]
    .map(m => [m[1], m[2]]);
  assert.deepEqual(slides, expected, 'HUD home carousel shows all seven styles in registry order');
});

test('the home page lists six modules including Markets, with the FMP signup URL matching app/src/markets-fmp.ts', () => {
  const index = read(join(site, 'index.html'));
  assert.match(index, /One row, six modules/);
  for (const mod of ['#coding', '#email', '#messaging', '#reader', '#ai-chat', '#markets']) {
    assert(index.includes(`href="${mod}"`), `module list links to ${mod}`);
  }
  const marketsStart = index.indexOf('id="markets"');
  assert(marketsStart > 0, 'Markets section exists');
  const section = index.slice(marketsStart, index.indexOf('</section>', marketsStart));
  assert(section.includes('data-tab-panel'), 'Markets is a module tab panel');
  assert(section.includes('data-rotator'), 'Markets has a screen carousel');
  for (const shot of ['49-markets-watchlist.png', '50-markets-company.png', '51-markets-analysts.png', '52-markets-beats.png']) {
    assert(section.includes(`img/glasses/${shot}`), `Markets shows ${shot}`);
  }
  assert(!/\byahoo\b|capital\s*iq/i.test(section), 'Markets does not name non-public sources (Yahoo or Capital IQ)');
  // Single FMP sign-up link matching FMP_SIGNUP_URL in app/src/markets-fmp.ts, with affiliate placeholder comment.
  const fmpSrc = read(join(repo, 'app', 'src', 'markets-fmp.ts'));
  const urlMatch = fmpSrc.match(/export const FMP_SIGNUP_URL\s*=\s*'([^']+)'/);
  assert(urlMatch, 'FMP_SIGNUP_URL exists in app/src/markets-fmp.ts');
  const fmpUrl = urlMatch[1];
  const linkTag = `<a href="${fmpUrl}">Get a free FMP key</a>`;
  assert.equal(index.split(linkTag).length - 1, 1, 'exactly one "Get a free FMP key" link on the page');
  assert(section.includes(linkTag), 'the FMP sign-up link sits in the Markets section');
  assert(/<!--[^>]*affiliate[^>]*disclosure[^>]*-->/i.test(section), 'HTML comment marks where affiliate URL and disclosure go once approved');
  // "Where each part runs" table covers Markets.
  const tableStart = index.indexOf('<table class="where">');
  const table = index.slice(tableStart, index.indexOf('</table>', tableStart));
  assert.match(table, /<th scope="row">Markets<\/th>[\s\S]*?Twelve Data[\s\S]*?Financial Modeling Prep[\s\S]*?Bloomberg/i);
});

// ---- Revamp 2026-12-19: shared chrome, videos, SEO and AI-crawler files --------------------------------------

test('hand-written pages carry the current shared chrome, generated pages use it too', async () => {
  const { HAND_PAGES, applyChrome } = await import('../scripts/build-site-chrome.mjs');
  const { siteHeader, siteFooter } = await import('../scripts/site-chrome.mjs');
  for (const page of HAND_PAGES) {
    const html = read(join(repo, page.file));
    assert.equal(html, applyChrome(html, page), `${page.file} is out of date: run npm run site:chrome`);
  }
  for (const [name, current] of [['privacy.html', 'privacy'], ['changelog.html', 'changelog']]) {
    const html = read(join(site, name));
    assert(html.includes(siteHeader('', current)) && html.includes(siteFooter('', current)), `${name} uses the shared header and footer`);
  }
});

test('every content page has a title, a description, a share image and a Twitter card', () => {
  for (const page of pages().filter(path => !REDIRECT_DIRS.includes(path))) {
    const html = read(page);
    const where = relative(repo, page);
    assert.match(html, /<title>[^<]{10,}<\/title>/, `${where}: title`);
    assert.match(html, /<meta name="description" content="[^"]{50,}">/, `${where}: description`);
    assert.match(html, /<meta property="og:image" content="https:\/\/huddesk\.ai\/img\/share-card\.png">/, `${where}: og:image`);
    assert.match(html, /<meta name="twitter:card" content="summary_large_image">/, `${where}: Twitter card`);
    assert.equal((html.match(/<h1\b/g) || []).length, 1, `${where}: one h1`);
  }
  assert.deepEqual(pngSize(join(site, 'img', 'share-card.png')), { width: 1200, height: 630 });
});

test('every video is a local thumbnail linked to YouTube, with the nocookie embed only in a data attribute', () => {
  const index = read(join(site, 'index.html'));
  const ids = ['HtZRN_1xOh0', '6WYhAJ1o3lg', 'UrxNhBCVZ6w', 'OzjeC5L65EA'];
  const section = index.slice(index.indexOf('id="videos"'), index.indexOf('</section>', index.indexOf('id="videos"')));
  for (const id of ids) {
    assert(section.includes(`data-embed-src="https://www.youtube-nocookie.com/embed/${id}"`), `${id}: click-to-load embed`);
    assert(section.includes(`href="https://www.youtube.com/watch?v=${id}"`), `${id}: plain watch link without JavaScript`);
  }
  const thumbs = [...section.matchAll(/<img src="(img\/video\/[^"]+)"/g)].map(m => m[1]);
  assert.equal(thumbs.length, ids.length, 'one local thumbnail per video');
  assert(!/<iframe\b/i.test(index) && !/ytimg\.com|youtube\.com\/vi\//.test(index), 'no YouTube request at load');
});

test('the structured data parses, describes the app, and its FAQ matches the visible questions', () => {
  const index = read(join(site, 'index.html'));
  const blocks = [...index.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
  const graph = blocks.flatMap(block => block['@graph'] || [block]);
  const types = graph.map(node => node['@type']);
  for (const type of ['Organization', 'SoftwareApplication', 'FAQPage']) assert(types.includes(type), `${type} present`);
  assert.equal(types.filter(type => type === 'VideoObject').length, 4, 'one VideoObject per video');
  const app = graph.find(node => node['@type'] === 'SoftwareApplication');
  assert.equal(app.offers.price, '0');
  assert(app.operatingSystem && app.applicationCategory && app.downloadUrl.startsWith('https://hub.evenrealities.com/'));
  const org = graph.find(node => node['@type'] === 'Organization');
  assert.equal(org.name, 'Quiet Signal');
  // The FAQ's questions and answers are the page's own words (search engines require visible content).
  const faq = graph.find(node => node['@type'] === 'FAQPage').mainEntity;
  const section = index.slice(index.indexOf('id="faq"'), index.indexOf('</section>', index.indexOf('id="faq"')));
  const visible = [...section.matchAll(/<summary>([^<]+)<\/summary>\s*<div>([\s\S]*?)<\/div>/g)]
    .map(m => ({ q: textOf(m[1]), a: textOf(m[2]) }));
  assert.deepEqual(faq.map(item => ({ q: item.name, a: item.acceptedAnswer.text })), visible);
});

test('robots.txt allows crawlers (AI crawlers by name), the sitemap lists real pages, llms.txt summarises', () => {
  const robots = read(join(site, 'robots.txt'));
  assert.match(robots, /User-agent: \*\nAllow: \//);
  assert(!/Disallow:\s*\/\s*$/m.test(robots), 'nothing is disallowed');
  for (const bot of ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended']) assert(robots.includes(`User-agent: ${bot}\nAllow: /`), bot);
  assert.match(robots, /^Sitemap: https:\/\/huddesk\.ai\/sitemap\.xml$/m);
  const locs = [...read(join(site, 'sitemap.xml')).matchAll(/<loc>https:\/\/huddesk\.ai\/([^<]*)<\/loc>/g)].map(m => m[1]);
  assert(locs.includes(''), 'the home page');
  for (const loc of locs) assert(existsSync(join(site, loc || 'index.html')), `sitemap: /${loc} exists`);
  const llms = read(join(site, 'llms.txt'));
  assert.match(llms, /^# HUD Desk\n\n> /, 'llms.txt: title and summary (llmstxt.org format)');
  for (const page of ['https://huddesk.ai/', 'https://huddesk.ai/changelog.html', 'https://huddesk.ai/privacy.html']) {
    assert(llms.includes(`(${page})`), `llms.txt links ${page}`);
  }
});

test('no partner or affiliate links yet (Eugene, 2026-12-19); the short sign-up redirects are untouched', () => {
  // privacy.html is the store policy, which links each provider's own privacy policy: those are disclosures.
  for (const page of pages().filter(path => !REDIRECT_DIRS.includes(path) && !path.endsWith('privacy.html'))) {
    const hrefs = references(read(page)).filter(ref => ref.tag === 'a').map(ref => ref.value);
    for (const href of hrefs) {
      assert(!/[?&](ref|aff|affiliate|via|partner)=|chesly/i.test(href), `${relative(repo, page)}: ${href} is not a partner link`);
    }
  }
  const index = read(join(site, 'index.html'));
  assert(/<!--[^>]*Partner link placeholder[^>]*-->/.test(index), 'a hidden placeholder marks where a partner link can go');
});
