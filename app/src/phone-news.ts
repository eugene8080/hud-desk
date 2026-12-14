// News feeds on the phone: Settings > Reader > 'News feeds' (2026-12-07; capabilities.readerNews; docs/reader.md 'News feeds').
// - Each feed: its name and order, editable address, status, Chrome site, access and preload.
// - Add: one select of presets not yet added, then Add; or an address (RSS/Atom, or a front page).
// - 'Articles kept ready per feed' (0 to 20).
// The paper order is shared with the phone and glasses Reader lists. Every value from the PC or a feed is textContent.
import { api, type NewsAccess, type NewsChange, type NewsFeed, type NewsOverview, type RedditSort } from './api';
import { newsErrorText, t as tr } from './i18n';
import { feedStatus, newsTabOf } from './reader-news';
import type { MirrorPaper } from './reader-mirror';

const ACCESS_OPTIONS: [NewsAccess, string][] = [
  ['subscription', 'newsAccessSubscription'],
  ['metered', 'newsAccessMetered'],
  ['free-stories', 'newsAccessFreeStoriesLong'],
  ['free', 'newsAccessFreeLong'],
];
const MAX_ALLOWANCE = 100;

export type NewsDeps = {
  // The bridge has News feeds, the Reader is a module and the phone is connected.
  offered(): boolean;
  // The feeds changed: the app reads the bridge's capabilities again (the glasses' News row).
  changed(overview: NewsOverview): void;
  // Opens the Settings folds that hold an element, and scrolls to it (phone.ts revealSetting).
  reveal?(id: string): void;
  chromeListChanged?(): void;
};

const MAX_FEEDS = 30;

const optionsOf = (select: HTMLSelectElement) => Array.from(select.querySelectorAll('option'));

function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function createPhoneNews(deps: NewsDeps, doc: Document = document) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => doc.getElementById(id) as T;
  const section = $('news-feeds'), list = $('news-list'), suggested = $('news-suggested'), presetNote = $('news-preset-note');
  const options = $('news-options');
  const addButton = $<HTMLButtonElement>('news-add'), form = $<HTMLFormElement>('news-form');
  const addFree = $<HTMLButtonElement>('news-add-free');
  const addFreeStatus = $('news-add-free-status');
  const urlInput = $<HTMLInputElement>('news-url'), nameInput = $<HTMLInputElement>('news-name');
  const kindSelect = $<HTMLSelectElement>('news-kind'), urlLabel = $('news-url-label');
  const nameLabel = $('news-name-label'), redditHint = $('news-reddit-hint'), redditSortLabel = $('news-reddit-sort-label');
  const redditSort = $<HTMLSelectElement>('news-reddit-sort');
  const presetSelect = $<HTMLSelectElement>('news-preset'), presetAdd = $<HTMLButtonElement>('news-preset-add');
  const error = $('news-error'), save = $<HTMLButtonElement>('news-save'), cancel = $<HTMLButtonElement>('news-cancel');
  const preload = $<HTMLInputElement>('news-preload'), status = $('news-status');

  let overview: NewsOverview | null = null;
  let loading = false, loadError = '', busy = false, shown = false;
  let generation = 0;
  let session = 0;
  let presetPick = '';
  let editor: { id: string; url: string; error: string } | null = null;

  async function load() {
    const current = ++generation;
    loading = true;
    try {
      const answer = await api.reader.news();
      if (current !== generation) return;
      overview = answer;
      loadError = '';
    } catch (e) {
      if (current === generation) loadError = newsErrorText((e as Error).message ?? '');
    } finally {
      if (current === generation) { loading = false; draw(); }
    }
  }

  // One change; the answer is the new overview. A refusal shows the bridge's reason.
  async function update(request: () => Promise<NewsOverview>, feedback = status, reload = false, saved?: () => void): Promise<void> {
    if (busy) return;
    const owner = session;
    busy = true;
    status.textContent = '';
    addFreeStatus.textContent = '';
    draw();
    try {
      const answer = await request();
      if (owner !== session) return;
      // A GET issued before the write may finish after it with the old order.
      generation++;
      loading = false;
      loadError = '';
      overview = answer;
      feedback.textContent = tr('newsSaved');
      saved?.();
      deps.changed(overview);
      // The new feed's first read takes a moment: its status line is read again after it.
      if (reload) setTimeout(() => { if (shown && session === owner) void load(); }, 4000);
    } finally {
      if (owner === session) { busy = false; draw(); }
    }
  }
  const change = (body: NewsChange, feedback = status, saved?: () => void) => update(() => api.reader.changeNews(body), feedback,
    'add' in body || 'addFreePapers' in body || 'retry' in body || 'edit' in body, saved);
  const showError = (error: unknown, target: HTMLElement) => { target.textContent = newsErrorText((error as Error).message ?? ''); };
  const run = (body: NewsChange, target: HTMLElement = status) => change(body, target).catch(error => showError(error, target));

  function smallButton(text: string, handler: () => void, className = 'news-link') {
    const button = el(doc, 'button', className, text);
    button.type = 'button';
    button.disabled = busy;
    button.addEventListener('click', handler);
    return button;
  }

  function addressEditor(feed: NewsFeed, draft: NonNullable<typeof editor>) {
    const editForm = el(doc, 'form', 'news-address-editor');
    const input = el(doc, 'input', 'news-edit-url');
    const privateFeed = feed.kind === 'reddit-private';
    input.type = privateFeed ? 'password' : 'text';
    input.autocomplete = privateFeed ? 'new-password' : 'off';
    input.setAttribute('autocapitalize', 'off');
    input.spellcheck = false;
    input.dir = 'ltr';
    input.maxLength = 4096;
    input.disabled = busy;
    input.value = draft.url;
    input.setAttribute('aria-label', tr(privateFeed ? 'newsRedditPrivateUrl' : feed.kind === 'reddit' ? 'newsRedditSubreddit'
      : feed.kind === 'page' ? 'newsPageUrlLabel' : 'newsUrlLabel'));
    const message = el(doc, 'p', 'note', draft.error);
    message.id = `news-edit-error-${feed.id}`;
    message.setAttribute('role', 'status');
    input.setAttribute('aria-describedby', message.id);
    if (draft.error) input.setAttribute('aria-invalid', 'true');
    input.addEventListener('input', () => {
      draft.url = input.value;
      draft.error = message.textContent = '';
      input.removeAttribute('aria-invalid');
    });
    const buttons = el(doc, 'div', 'news-actions');
    const submit = el(doc, 'button', 'sec news-small', tr('newsSave'));
    submit.type = 'submit';
    submit.disabled = busy;
    buttons.append(submit, smallButton(tr('cancel'), () => {
      editor = null;
      draw();
      $(`news-edit-${feed.id}`)?.focus();
    }));
    editForm.append(input, buttons, message);
    editForm.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy || editor !== draft) return;
      const url = draft.url = input.value.trim();
      try {
        await change({ edit: { id: feed.id, url } }, status, () => { editor = null; });
        $(`news-edit-${feed.id}`)?.focus();
      } catch (error) {
        if (editor !== draft) return;
        draft.error = newsErrorText((error as Error).message ?? '');
        draw();
        list.querySelector<HTMLInputElement>('.news-edit-url')?.focus();
      }
    });
    return editForm;
  }

  function moveControls(paper: MirrorPaper, feedback = status, redraw = () => {}) {
    const actions = el(doc, 'div', 'mkt-actions');
    for (const direction of ['up', 'down'] as const) {
      const button = el(doc, 'button', 'sec mkt-btn', direction === 'up' ? '↑' : '↓');
      button.type = 'button';
      button.setAttribute('aria-label', tr(direction === 'up' ? 'newsMoveUp' : 'newsMoveDown', paper.name));
      button.disabled = busy || (direction === 'up' ? paper.first : paper.last);
      button.addEventListener('click', async () => {
        if (busy || button.disabled) return;
        const moving = run({ move: { id: paper.id, direction } }, feedback);
        redraw();
        await moving;
        redraw();
      });
      actions.append(button);
    }
    return actions;
  }

  function drawFeed(feed: NewsFeed) {
    const item = el(doc, 'div', 'library-root news-card');
    const head = el(doc, 'div', 'news-paper-head');
    head.append(el(doc, 'strong', '', feed.name));
    let actions = el(doc, 'div', 'news-actions');
    if (overview?.canMoveFeeds === true) {
      const siblings = overview.feeds.filter(other => newsTabOf(other) === newsTabOf(feed));
      actions = moveControls({ id: feed.id, name: feed.name, first: siblings[0]?.id === feed.id, last: siblings.at(-1)?.id === feed.id });
    }
    actions.append(smallButton(tr('newsRemove'), () => { void run({ remove: feed.id }); }));
    head.append(actions);
    item.append(head);
    if (editor?.id === feed.id) item.append(addressEditor(feed, editor));
    else {
      const row = el(doc, 'div', 'news-address');
      const url = el(doc, 'span', 'muted folder-path', feed.url);
      url.dir = 'ltr';
      const edit = smallButton(tr('newsEditAddress'), () => {
        editor = { id: feed.id, url: feed.kind === 'reddit-private' ? '' : feed.url, error: '' };
        draw();
        list.querySelector<HTMLInputElement>('.news-edit-url')?.focus();
      });
      edit.id = `news-edit-${feed.id}`;
      row.append(url, edit);
      item.append(row);
    }
    const [counts, ...details] = feedStatus(feed);
    const sort = feed.kind === 'reddit' ? tr(feed.sort === 'top' ? 'newsRedditTop' : feed.sort === 'new' ? 'newsRedditNew' : 'newsRedditHot') : '';
    item.append(el(doc, 'p', 'note', [counts, sort].filter(Boolean).join(' · ')));
    if (details.length) item.append(el(doc, 'p', 'note', details.join(' · ')));
    if (feed.kind !== 'reddit-private') {
      const chrome = el(doc, 'div', 'news-actions');
      const site = feed.site;
      if (feed.chrome === false && site && feed.kind !== 'reddit') {
        chrome.append(smallButton(tr('newsAddChrome', site), () => {
          void update(async () => {
            await api.reader.addBrowserSite(site);
            deps.chromeListChanged?.();
            return api.reader.news();
          }, status, true)
            .catch(error => showError(error, status));
        }, 'sec news-small news-add-chrome'));
      } else if (feed.chrome || (feed.kind === 'reddit' && feed.chrome === undefined)) {
        chrome.append(el(doc, 'span', 'note', tr('newsChromeFetched')));
      }
      if (deps.reveal) chrome.append(smallButton(tr('newsChromeList'), () => deps.reveal?.('send-browser-sites')));
      if (chrome.childElementCount) item.append(chrome);
      if (feed.chrome && feed.chromeGranted === false) item.append(el(doc, 'p', 'note', tr('newsChromeGrant')));
    }
    if (feed.kind === 'reddit' || feed.kind === 'reddit-private') return item;
    if (feed.teaserPaused) {
      item.append(smallButton(tr('newsRetry'), () => { void run({ retry: feed.id }); }, 'sec news-small news-retry'));
    }
    // Access type: subscription / metered / free stories / free; metered also has the monthly allowance.
    const accessLabel = el(doc, 'label', 'news-access');
    const access = el(doc, 'select');
    const currentAccess = (feed.access ?? 'free') as NewsAccess;
    for (const [value, key] of ACCESS_OPTIONS) {
      const option = el(doc, 'option', '', tr(key as 'newsAccessSubscription'));
      option.setAttribute('value', value);
      option.selected = currentAccess === value;
      access.append(option);
    }
    access.disabled = busy;
    access.addEventListener('change', () => {
      const value = (optionsOf(access).find(option => option.selected)?.getAttribute('value') ?? 'free') as NewsAccess;
      void run({ access: { id: feed.id, value } });
    });
    accessLabel.append(el(doc, 'span', '', `${tr('newsAccessLabel')} `), access);
    item.append(accessLabel);
    if (currentAccess === 'metered') {
      const allowLabel = el(doc, 'label', 'news-allowance');
      const allow = el(doc, 'input') as HTMLInputElement;
      allow.type = 'number';
      allow.min = '1';
      allow.max = String(MAX_ALLOWANCE);
      allow.placeholder = tr('newsAllowanceHint');
      if (Number.isInteger(feed.allowance)) allow.value = String(feed.allowance);
      allow.disabled = busy;
      allow.addEventListener('change', () => {
        const raw = allow.value.trim();
        if (!raw) { void run({ allowance: { id: feed.id, value: null } }); return; }
        const n = Number(raw);
        if (!Number.isInteger(n) || n < 1 || n > MAX_ALLOWANCE) { allow.value = Number.isInteger(feed.allowance) ? String(feed.allowance) : ''; return; }
        void run({ allowance: { id: feed.id, value: n } });
      });
      allowLabel.append(el(doc, 'span', '', `${tr('newsAllowanceLabel')} `), allow);
      item.append(allowLabel);
    }
    // Preload mode: 'Ready in advance' or 'When I open it' (metered sites); a one-line note says why.
    const modeLabel = el(doc, 'label', 'news-mode');
    const mode = el(doc, 'select');
    for (const [value, text] of [['ahead', tr('newsModeAhead')], ['open', tr('newsModeOpen')]] as const) {
      const option = el(doc, 'option', '', text);
      option.setAttribute('value', value);
      option.selected = (currentAccess === 'metered' ? 'open' : feed.preloadMode ?? 'ahead') === value;
      mode.append(option);
    }
    mode.disabled = busy || currentAccess === 'metered';
    mode.addEventListener('change', () => {
      const value = optionsOf(mode).find(option => option.selected)?.getAttribute('value') === 'open' ? 'open' : 'ahead';
      void run({ preloadMode: { id: feed.id, value } });
    });
    modeLabel.append(el(doc, 'span', '', `${tr('newsModeLabel')} `), mode);
    item.append(modeLabel);
    if (currentAccess === 'metered') item.append(el(doc, 'p', 'note', tr('newsMeteredOnOpen')));
    const label = el(doc, 'label', 'check');
    const box = el(doc, 'input');
    box.type = 'checkbox';
    box.setAttribute('role', 'switch');
    box.checked = feed.onlyReadable;
    box.disabled = busy;
    box.addEventListener('change', () => { void run({ onlyReadable: { id: feed.id, value: box.checked } }); });
    label.append(box, el(doc, 'span', '', tr('newsOnlyReadable')));
    item.append(label);
    return item;
  }

  // The picked preset's note: a paywalled paper's full text needs a subscription in the PC's Chrome.
  function showNote(id: string) {
    presetNote.textContent = (overview?.presets ?? []).find(preset => preset.id === id)?.paywall ? tr('newsPaywallNote') : '';
    presetNote.hidden = !presetNote.textContent;
  }

  function draw() {
    if (!shown) return;
    const feeds = overview?.feeds ?? [];
    if (editor && !feeds.some(feed => feed.id === editor?.id)) editor = null;
    const active = doc.activeElement?.classList.contains('news-edit-url') ? doc.activeElement as HTMLInputElement : null;
    const selection = active ? [active.selectionStart, active.selectionEnd] as const : null;
    list.replaceChildren(...feeds.map(drawFeed));
    if (selection && !busy) {
      const input = list.querySelector<HTMLInputElement>('.news-edit-url');
      input?.focus({ preventScroll: true });
      if (selection[0] !== null && selection[1] !== null) input?.setSelectionRange(selection[0], selection[1]);
    }
    if (overview && !feeds.length) list.append(el(doc, 'p', 'note', tr('newsNone')));
    if (loadError && !overview) list.append(el(doc, 'p', 'note', loadError));
    // The presets not added yet, as one select + Add; the address form for anything else.
    const full = feeds.length >= MAX_FEEDS;
    addFree.hidden = !overview?.canAddFreePapers || full;
    addFree.className = feeds.length ? 'link' : '';
    addFree.disabled = busy || full || !overview?.canAddFreePapers;
    const unused = (overview?.presets ?? []).filter(preset => !feeds.some(feed => feed.preset === preset.id));
    const picked = optionsOf(presetSelect).find(option => option.selected)?.getAttribute('value')
      ?? presetSelect.querySelector('option')?.getAttribute('value') ?? '';
    // Grouped by newspaper (2026-12-07): one optgroup for each paper, in the presets' order.
    const groups = new Map<string, HTMLElement[]>();
    for (const preset of unused) {
      const option = el(doc, 'option', '', preset.name);
      option.setAttribute('value', preset.id);
      const paper = preset.paper || preset.name;
      groups.set(paper, [...(groups.get(paper) ?? []), option]);
    }
    const reddit = overview?.canAddReddit ? ['reddit', ...(!feeds.some(feed => feed.kind === 'reddit-private') ? ['reddit-private'] : [])] : [];
    const redditOptions = reddit.map(value => {
      const option = el(doc, 'option', '', tr(value === 'reddit' ? 'newsReddit' : 'newsRedditPrivate'));
      option.setAttribute('value', value);
      return option;
    });
    presetSelect.replaceChildren(...[...groups].map(([paper, options]) => {
      const group = el(doc, 'optgroup');
      group.setAttribute('label', paper);
      group.append(...options);
      return group;
    }), ...redditOptions);
    const keep = unused.some(preset => preset.id === picked) || reddit.includes(picked) ? picked : unused[0]?.id ?? reddit[0] ?? '';
    presetPick = keep;
    const pickedOption = optionsOf(presetSelect).find(option => option.getAttribute('value') === keep);
    if (pickedOption) pickedOption.selected = true;
    presetSelect.disabled = presetAdd.disabled = busy || full || !keep;
    suggested.hidden = !overview || !keep;
    options.hidden = !overview;
    showNote(keep);
    addButton.hidden = !form.hidden || !overview;
    addButton.disabled = busy || full;
    if (full && overview) status.textContent ||= tr('newsLimit');
    preload.disabled = busy || !overview;
    if (overview && doc.activeElement !== preload) preload.value = String(overview.preload);
    save.disabled = cancel.disabled = urlInput.disabled = nameInput.disabled = kindSelect.disabled = busy;
    for (const option of optionsOf(kindSelect)) {
      const value = option.getAttribute('value') ?? '';
      if (value.startsWith('reddit')) option.hidden = !reddit.includes(value);
    }
    drawForm();
    void loading;
  }

  const formKind = () => optionsOf(kindSelect).find(option => option.selected)?.getAttribute('value') ?? 'rss';
  function drawForm() {
    const kind = formKind();
    const privateFeed = kind === 'reddit-private';
    const subreddit = kind === 'reddit';
    urlLabel.textContent = tr(privateFeed ? 'newsRedditPrivateUrl' : subreddit ? 'newsRedditSubreddit' : kind === 'page' ? 'newsPageUrlLabel' : 'newsUrlLabel');
    // Private feed links are write-only credentials. Do not surface them to the OS keyboard or suggestions.
    urlInput.type = privateFeed ? 'password' : 'text';
    urlInput.autocomplete = privateFeed ? 'new-password' : 'off';
    urlInput.setAttribute('aria-describedby', privateFeed ? 'news-reddit-hint news-error' : 'news-error');
    nameLabel.hidden = nameInput.hidden = privateFeed || subreddit;
    redditHint.hidden = !privateFeed;
    redditSortLabel.hidden = redditSort.hidden = !subreddit;
    redditSort.disabled = busy || !subreddit;
  }

  function openForm(kind: string) {
    form.hidden = false;
    urlInput.value = nameInput.value = '';
    const kindOption = optionsOf(kindSelect).find(option => option.getAttribute('value') === kind);
    if (kindOption) kindOption.selected = true;
    const hotOption = optionsOf(redditSort).find(option => option.getAttribute('value') === 'hot');
    if (hotOption) hotOption.selected = true;
    error.textContent = '';
    status.textContent = '';
    draw();
  }
  addButton.addEventListener('click', () => openForm('rss'));
  addFree.addEventListener('click', () => { void run({ addFreePapers: true }, addFreeStatus); });
  presetAdd.addEventListener('click', () => {
    const id = presetPick || optionsOf(presetSelect).find(option => option.selected)?.getAttribute('value') || '';
    if (!id) return;
    if (id === 'reddit' || id === 'reddit-private') { openForm(id); return; }
    void run({ add: { preset: id } });
  });
  presetSelect.addEventListener('change', () => {
    presetPick = optionsOf(presetSelect).find(option => option.selected)?.getAttribute('value') || presetPick;
    showNote(presetPick);
  });
  kindSelect.addEventListener('change', () => {
    urlInput.value = '';
    error.textContent = '';
    drawForm();
  });
  cancel.addEventListener('click', () => { form.hidden = true; urlInput.value = ''; error.textContent = ''; draw(); });
  urlInput.addEventListener('input', () => { error.textContent = ''; urlInput.removeAttribute('aria-invalid'); });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (busy) return;
    const kind = formKind();
    const entered = urlInput.value.trim();
    let url = entered;
    if (kind === 'rss' || kind === 'page') {
      if (/^(?:(?:www|old)\.)?reddit\.com\/r\//i.test(entered)) url = `https://${entered}`;
      else if (/^\/?r\//i.test(entered)) url = `https://www.reddit.com/${entered.replace(/^\//, '')}`;
    }
    if (!url) {
      error.textContent = urlLabel.textContent;
      urlInput.setAttribute('aria-invalid', 'true');
      return;
    }
    const name = nameInput.value.trim();
    const sort = (optionsOf(redditSort).find(option => option.selected)?.getAttribute('value') ?? 'hot') as RedditSort;
    const add: Extract<NewsChange, { add: unknown }>['add'] = kind === 'reddit' ? { kind, subreddit: url, sort }
      : kind === 'reddit-private' ? { kind, url }
      : { url, ...(name && { name }), ...(kind === 'page' && { kind: 'page' as const }) };
    void change({ add }).then(() => { form.hidden = true; urlInput.value = ''; error.textContent = ''; draw(); }, e => {
      showError(e, error);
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
    moveControls,
    refresh: () => { if (shown && !busy && !loading) void load(); },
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
      session++;
      generation++;
      overview = null;
      editor = null;
      loading = busy = false;
      loadError = '';
      form.hidden = true;
      urlInput.value = '';
      shown = false;
      status.textContent = error.textContent = '';
    },
  };
}
