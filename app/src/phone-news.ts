// News feeds on the phone: Settings > Reader > 'News feeds' (2026-12-07; capabilities.readerNews; docs/reader.md 'News feeds').
// - Each feed: its name, its address, a status line (when it was read, the items, how many are ready, subscriber only, failed,
//   the last error, and that its site is not on 'Fetch through the PC's Chrome'), the switch 'Only articles I can read', Remove.
// - Add: the Bloomberg front page and the New York Times top stories with one tap, or any RSS 2.0 / Atom address (https).
// - 'Articles kept ready per feed' (0 to 20).
// Every value from the PC or from a feed is textContent. The Home > Reader list of headlines is not on the phone (the glasses'
// Reader list has it): not built (worklog 2026-12-07).
import { api, type NewsChange, type NewsFeed, type NewsOverview } from './api';
import { t as tr } from './i18n';
import { feedStatus } from './reader-news';

export type NewsDeps = {
  // The bridge has News feeds, the Reader is a module and the phone is connected.
  offered(): boolean;
  // The feeds changed: the app reads the bridge's capabilities again (the glasses' News row).
  changed(): void;
  // Opens the Settings folds that hold an element, and scrolls to it (phone.ts revealSetting).
  reveal?(id: string): void;
};

const MAX_FEEDS = 10;
const PRESET_LABEL: Record<string, 'newsAddBloomberg' | 'newsAddNyt'> = { bloomberg: 'newsAddBloomberg', nyt: 'newsAddNyt' };

function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function createPhoneNews(deps: NewsDeps, doc: Document = document) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => doc.getElementById(id) as T;
  const section = $('news-feeds'), list = $('news-list'), presets = $('news-presets');
  const addButton = $<HTMLButtonElement>('news-add'), form = $<HTMLFormElement>('news-form');
  const urlInput = $<HTMLInputElement>('news-url'), nameInput = $<HTMLInputElement>('news-name');
  const error = $('news-error'), save = $<HTMLButtonElement>('news-save'), cancel = $<HTMLButtonElement>('news-cancel');
  const preload = $<HTMLInputElement>('news-preload'), status = $('news-status');

  let overview: NewsOverview | null = null;
  let loading = false, loadError = '', busy = false, shown = false;
  let generation = 0;

  async function load() {
    const current = ++generation;
    loading = true;
    try {
      const answer = await api.reader.news();
      if (current !== generation) return;
      overview = answer;
      loadError = '';
    } catch (e) {
      if (current === generation) loadError = (e as Error).message || tr('readerUnavailable');
    } finally {
      if (current === generation) { loading = false; draw(); }
    }
  }

  // One change; the answer is the new overview. A refusal shows the bridge's reason.
  async function change(body: NewsChange): Promise<void> {
    if (busy) return;
    busy = true;
    status.textContent = '';
    draw();
    try {
      overview = await api.reader.changeNews(body);
      status.textContent = tr('newsSaved');
      deps.changed();
      // The new feed's first read takes a moment: its status line is read again after it.
      if ('add' in body) setTimeout(() => { if (shown) void load(); }, 4000);
    } finally { busy = false; draw(); }
  }
  const run = (body: NewsChange, target: HTMLElement = status) => change(body).catch(e => { target.textContent = (e as Error).message || tr('readerNotDone'); });

  function drawFeed(feed: NewsFeed) {
    const item = el(doc, 'div', 'library-root');
    item.append(el(doc, 'strong', '', feed.name));
    const url = el(doc, 'span', 'muted folder-path', feed.url);
    url.dir = 'ltr';
    item.append(url);
    for (const line of feedStatus(feed)) item.append(el(doc, 'p', 'note', line));
    // A feed whose site is not on 'Fetch through the PC's Chrome': the button opens that part.
    if (feed.chrome === false && deps.reveal) {
      const open = el(doc, 'button', 'sec news-open-chrome', tr('newsOpenChromeList'));
      open.type = 'button';
      open.addEventListener('click', () => deps.reveal?.('send-browser-sites'));
      item.append(open);
    }
    const label = el(doc, 'label', 'check');
    const box = el(doc, 'input');
    box.type = 'checkbox';
    box.setAttribute('role', 'switch');
    box.checked = feed.onlyReadable;
    box.disabled = busy;
    box.addEventListener('change', () => { void run({ onlyReadable: { id: feed.id, value: box.checked } }); });
    label.append(box, el(doc, 'span', '', tr('newsOnlyReadable')));
    item.append(label);
    const buttons = el(doc, 'div', 'btns');
    const remove = el(doc, 'button', 'sec', tr('newsRemove'));
    remove.type = 'button';
    remove.disabled = busy;
    remove.addEventListener('click', () => { void run({ remove: feed.id }); });
    buttons.append(remove);
    item.append(buttons);
    return item;
  }

  function draw() {
    if (!shown) return;
    const feeds = overview?.feeds ?? [];
    list.replaceChildren(...feeds.map(drawFeed));
    if (overview && !feeds.length) list.append(el(doc, 'p', 'note', tr('newsNone')));
    if (loadError && !overview) list.append(el(doc, 'p', 'note', loadError));
    // The presets not added yet; the address form for anything else.
    const full = feeds.length >= MAX_FEEDS;
    presets.replaceChildren(...(overview?.presets ?? []).filter(preset => PRESET_LABEL[preset.id] && !feeds.some(feed => feed.preset === preset.id)).map(preset => {
      const button = el(doc, 'button', 'sec', tr(PRESET_LABEL[preset.id]));
      button.type = 'button';
      button.disabled = busy || full;
      button.addEventListener('click', () => { void run({ add: { preset: preset.id } }); });
      return button;
    }));
    addButton.hidden = !form.hidden || !overview;
    addButton.disabled = busy || full;
    if (full && overview) status.textContent ||= tr('newsLimit');
    preload.disabled = busy || !overview;
    if (overview && doc.activeElement !== preload) preload.value = String(overview.preload);
    save.disabled = cancel.disabled = urlInput.disabled = nameInput.disabled = busy;
    void loading;
  }

  addButton.addEventListener('click', () => {
    form.hidden = false;
    urlInput.value = nameInput.value = '';
    error.textContent = '';
    status.textContent = '';
    draw();
  });
  cancel.addEventListener('click', () => { form.hidden = true; error.textContent = ''; draw(); });
  urlInput.addEventListener('input', () => { error.textContent = ''; urlInput.removeAttribute('aria-invalid'); });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (busy) return;
    const url = urlInput.value.trim();
    if (!/^https:\/\//i.test(url)) {
      error.textContent = tr('newsUrlLabel');
      urlInput.setAttribute('aria-invalid', 'true');
      return;
    }
    const name = nameInput.value.trim();
    void change({ add: { url, ...(name && { name }) } }).then(() => { form.hidden = true; error.textContent = ''; draw(); }, e => {
      error.textContent = (e as Error).message || tr('readerNotDone');
      urlInput.setAttribute('aria-invalid', 'true');
    });
  });
  preload.addEventListener('change', () => {
    const value = Number(preload.value);
    if (!Number.isInteger(value) || value < 0 || value > 20) { draw(); return; }
    if (overview && value !== overview.preload) void run({ preload: value });
  });

  return {
    offered: () => deps.offered(),
    // settingsShown: the Settings page is on screen. Reads the feeds once when it first shows.
    render(settingsShown: boolean) {
      const offered = deps.offered();
      section.hidden = !offered;
      const was = shown;
      shown = offered && settingsShown;
      if (!offered) return;
      if (shown && !was && !loading) void load();
      draw();
    },
    // A new connection or a lost one: read again when shown.
    reset() {
      generation++;
      overview = null;
      loading = busy = false;
      loadError = '';
      form.hidden = true;
      shown = false;
      status.textContent = error.textContent = '';
    },
  };
}
