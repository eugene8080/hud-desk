// Library folders on the phone (2026-12-05; capabilities.readerLibrary; docs/reader.md 'Library folders').
// Eugene: "can the even app have an option to add a folder on the PC or in a cloud location such as onedrive Dropbox,
// Google drive, where users store all of their reading material. and instead of loading all these documents you can
// just navigate around this directory before selecting the PDF or document you want to read."
// - Home > Reader, card 'Library': the same browser as the glasses' 'Browse PC folders': the library folders and
//   'Recently opened', then a folder's folders and files (Up, All folders, the sort, More). A tap on a folder opens it;
//   on a file, it is read on the glasses (main.ts openLibraryFromPhone); on a recent document, it opens there.
// - Settings > Reader, 'Library folders': each folder (its name on the glasses, its full path, its sync client) with
//   Rename and Remove, and Add folder: the bridge's suggestions (Documents, Desktop, OneDrive, Dropbox, Google Drive)
//   or a full path, and the name to show. A refusal shows the bridge's reason (the Reader folder's messages).
// Every value from the PC is textContent.
import { api, type LibraryDoc, type LibraryEntry, type LibraryRoot, type LibraryRoots, type LibrarySort, type ReaderItem } from './api';
import { t as tr, type Key } from './i18n';
import { FOLDER_ISSUES } from './reader-folder';
import { childPath, fileTitle, folderTitle, formatSize, nextSort, parentPath, progressOf, sortRowLabel, suggestionLabel } from './reader-browse';
import { pdfProgressText, readerKindLabel, readerTitle } from './reader-module';

export type LibraryDeps = {
  // The bridge has library folders, the Reader is a module and the phone is connected.
  offered(): boolean;
  // A file read on the glasses (rejects with the reason).
  openFile(root: string, path: string, progress?: (note: string) => void): Promise<void>;
  // A recent document opened on the glasses.
  openDoc(item: ReaderItem): Promise<void>;
};

// The bridge's folderIssue keys as messages: the Reader folder's, and the library's own two.
const ISSUES: Readonly<Record<string, Key>> = { ...FOLDER_ISSUES, duplicate: 'libraryAlready', limit: 'libraryLimit' };
const PAGE_SIZE = 20;

function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

type View = { kind: 'roots' } | { kind: 'recent' } | { kind: 'folder'; root: LibraryRoot; path: string };

export function createPhoneLibrary(deps: LibraryDeps, doc: Document = document) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => doc.getElementById(id) as T;
  const card = $('library-card'), list = $('library-list'), nav = $('library-nav'), place = $('library-place');
  const more = $<HTMLButtonElement>('library-more'), status = $('library-status');
  const settings = $('library-folders'), rootList = $('library-roots'), addButton = $<HTMLButtonElement>('library-add');
  const form = $<HTMLFormElement>('library-form'), suggestions = $('library-suggestions');
  const pathInput = $<HTMLInputElement>('library-path'), labelInput = $<HTMLInputElement>('library-label');
  const error = $('library-error'), save = $<HTMLButtonElement>('library-save'), cancel = $<HTMLButtonElement>('library-cancel');
  const settingsStatus = $('library-settings-status');

  let roots: LibraryRoots | null = null;
  let rootsLoading = false;
  let rootsError = '';
  let view: View = { kind: 'roots' };
  let entries: LibraryEntry[] = [];
  let recent: ReaderItem[] = [];
  let page = 0, hasMore = false, loading = false, listError = '';
  let sort: LibrarySort = 'name';
  let renaming: string | null = null;
  // What is typed in the rename box: kept when the phone draws the card again meanwhile.
  let renameValue = '';
  let busy = false;
  let shown = { reading: false, settings: false };
  // A newer read or a reset makes an older answer stale: one count for the settings' roots, one for the browser.
  let rootsGeneration = 0;
  let generation = 0;

  const issueText = (failure: unknown) => {
    const issue = (failure as { folderIssue?: string } | undefined)?.folderIssue;
    return issue && Object.hasOwn(ISSUES, issue) ? tr(ISSUES[issue]) : (failure as Error)?.message || tr('readerNotDone');
  };

  async function loadRoots(withSuggestions: boolean) {
    const current = ++rootsGeneration;
    rootsLoading = true;
    try {
      const answer = await api.reader.library(withSuggestions);
      if (current !== rootsGeneration) return;
      roots = withSuggestions || !roots ? answer : { ...answer, suggestions: roots.suggestions };
      rootsError = '';
    } catch (e) {
      if (current === rootsGeneration) rootsError = (e as Error).message || tr('readerUnavailable');
    } finally {
      if (current === rootsGeneration) { rootsLoading = false; draw(); }
    }
  }

  // ---- The browser (Home > Reader) ----

  async function loadPage(append = false) {
    const current = ++generation;
    loading = true;
    listError = '';
    if (!append) { page = 0; entries = []; recent = []; }
    draw();
    try {
      if (view.kind === 'folder') {
        const answer = await api.reader.browse(view.root.id, view.path, page, sort, PAGE_SIZE);
        if (current !== generation) return;
        entries = append ? [...entries, ...answer.items] : answer.items;
        hasMore = answer.hasMore;
      } else if (view.kind === 'recent') {
        const answer = await api.reader.recent(page, PAGE_SIZE);
        if (current !== generation) return;
        recent = append ? [...recent, ...answer.items] : answer.items;
        hasMore = answer.hasMore;
      } else {
        const answer = await api.reader.library(false);
        if (current !== generation) return;
        roots = roots ? { ...answer, suggestions: roots.suggestions } : answer;
        hasMore = false;
      }
    } catch (e) {
      if (current === generation) listError = (e as Error).message || tr('readerUnavailable');
    } finally {
      if (current === generation) { loading = false; draw(); }
    }
  }

  function go(next: View) {
    view = next;
    status.textContent = '';
    void loadPage();
  }

  let openRequest = 0;
  async function open(run: (progress: (note: string) => void) => Promise<void>) {
    const mine = ++openRequest;
    const where = view;
    const progress = (note: string) => { if (mine === openRequest && where === view) status.textContent = note; };
    status.textContent = tr('readerOpening');
    try {
      await run(progress);
      progress('');
    } catch (e) { progress((e as Error).message || tr('readerNotDone')); }
  }

  function row(title: string, meta: string, onTap: () => void, unread = false) {
    const item = el(doc, 'div', 'doc');
    const button = el(doc, 'button', 'doc-open');
    button.type = 'button';
    button.append(el(doc, 'div', `doc-title${unread ? ' unread' : ''}`, title));
    if (meta) button.append(el(doc, 'div', 'muted', meta));
    button.addEventListener('click', onTap);
    item.append(button);
    return item;
  }

  const fileMeta = (entry: LibraryEntry) => {
    const parts = [readerKindLabel(entry.kind ?? 'text'), formatSize(entry.size ?? NaN)];
    if (entry.online) parts.push(tr('readerBrowseOnline'));
    if (entry.doc?.opened && entry.doc.length > 0) parts.push(`${progressOf(entry.doc)}%`);
    const state = conversion(entry.doc);
    if (state) parts.push(state);
    return parts.filter(Boolean).join(' · ');
  };
  const conversion = (item?: LibraryDoc) => item && (item.status === 'converting' || item.upgrading)
    ? pdfProgressText(item.convertingWith ?? item.upgrading, item.processing) : '';

  function drawBrowser() {
    nav.replaceChildren();
    place.textContent = '';
    if (view.kind !== 'roots') {
      const all = el(doc, 'button', 'sec', tr('libraryAll'));
      all.type = 'button';
      all.addEventListener('click', () => go({ kind: 'roots' }));
      nav.append(all);
    }
    if (view.kind === 'folder') {
      const folder = view;
      if (folder.path) {
        const up = el(doc, 'button', 'sec', tr('libraryUp'));
        up.type = 'button';
        up.addEventListener('click', () => go({ kind: 'folder', root: folder.root, path: parentPath(folder.path) }));
        nav.append(up);
      }
      const sorter = el(doc, 'button', 'sec', sortRowLabel(sort));
      sorter.type = 'button';
      sorter.addEventListener('click', () => { sort = nextSort(sort); void loadPage(); });
      nav.append(sorter);
      place.textContent = folderTitle(folder.root.label, folder.path);
    } else if (view.kind === 'recent') place.textContent = tr('readerRecent');
    nav.hidden = !nav.childElementCount;
    place.hidden = !place.textContent;

    const rows: HTMLElement[] = [];
    if (view.kind === 'roots') {
      rows.push(row(tr('readerRecent'), '', () => go({ kind: 'recent' })));
      for (const root of roots?.roots ?? []) {
        rows.push(row(root.label, [root.client, !root.available && tr('readerBrowseMissing')].filter(Boolean).join(' · '),
          () => { if (root.available) go({ kind: 'folder', root, path: '' }); }));
      }
      if (roots && !roots.roots.length) rows.push(el(doc, 'p', 'note', tr('libraryNone')));
    } else if (view.kind === 'recent') {
      for (const item of recent) {
        const meta = [readerKindLabel(item.kind), item.length > 0 && `${progressOf(item)}%`, conversion(item)].filter(Boolean).join(' · ');
        rows.push(row(readerTitle(item), meta, () => { void open(() => deps.openDoc(item)); }, !item.opened));
      }
      if (!loading && !listError && !recent.length) rows.push(el(doc, 'p', 'note', tr('readerRecentEmpty')));
    } else {
      const folder = view;
      for (const entry of entries) {
        const path = childPath(folder.path, entry.name);
        rows.push(entry.type === 'folder'
          ? row(entry.name, tr('readerBrowseFolder'), () => go({ kind: 'folder', root: folder.root, path }))
          : row(fileTitle(entry.name), fileMeta(entry), () => { void open(progress => deps.openFile(folder.root.id, path, progress)); }, !!entry.doc && !entry.doc.opened));
      }
      if (!loading && !listError && !entries.length) rows.push(el(doc, 'p', 'note', tr('readerBrowseEmpty')));
    }
    if (listError) rows.push(el(doc, 'p', 'note', /not available/.test(listError) ? tr('readerBrowseUnavailable') : listError));
    list.replaceChildren(...rows);
    more.hidden = !hasMore || loading;
  }

  // ---- Settings > Reader > Library folders ----

  async function change(body: Parameters<typeof api.reader.changeLibrary>[0], done: Key) {
    if (busy) return false;
    busy = true;
    settingsStatus.textContent = tr('readerFolderSaving');
    drawSettings();
    try {
      const answer = await api.reader.changeLibrary(body);
      roots = answer;
      settingsStatus.textContent = tr(done);
      return true;
    } catch (e) {
      settingsStatus.textContent = '';
      throw e;
    } finally {
      busy = false;
      draw();
    }
  }

  function drawSettings() {
    rootList.replaceChildren();
    for (const root of roots?.roots ?? []) {
      const item = el(doc, 'div', 'library-root');
      const meta = [root.client, !root.available && tr('readerBrowseMissing')].filter(Boolean).join(' · ');
      if (renaming === root.id) {
        const input = el(doc, 'input', 'library-rename');
        input.type = 'text';
        input.value = renameValue;
        input.maxLength = 60;
        input.addEventListener('input', () => { renameValue = input.value; });
        input.setAttribute('aria-label', tr('libraryLabel'));
        const ok = el(doc, 'button', '', tr('readerFolderSave'));
        ok.type = 'button';
        ok.disabled = busy;
        ok.addEventListener('click', () => {
          void change({ rename: { id: root.id, label: input.value } }, 'librarySaved')
            .then(() => { renaming = null; draw(); }, e => { settingsStatus.textContent = issueText(e); });
        });
        const no = el(doc, 'button', 'sec', tr('cancel'));
        no.type = 'button';
        no.addEventListener('click', () => { renaming = null; drawSettings(); });
        const buttons = el(doc, 'div', 'btns');
        buttons.append(no, ok);
        item.append(input, buttons);
      } else {
        const head = el(doc, 'div', 'library-root-head');
        const info = el(doc, 'div', 'library-root-info');
        info.append(el(doc, 'div', 'doc-title', root.label));
        if (meta) info.append(el(doc, 'p', 'note', meta));
        const rename = el(doc, 'button', 'sec', tr('libraryRename'));
        rename.type = 'button';
        rename.disabled = busy;
        rename.addEventListener('click', () => { renaming = root.id; renameValue = root.label; drawSettings(); });
        const remove = el(doc, 'button', 'sec', tr('libraryRemove'));
        remove.type = 'button';
        remove.disabled = busy;
        remove.addEventListener('click', () => {
          void change({ remove: root.id }, 'librarySaved').then(() => {
            settingsStatus.textContent = tr('libraryRemoveNote');
            if (view.kind === 'folder' && view.root.id === root.id) go({ kind: 'roots' });
          }, e => { settingsStatus.textContent = issueText(e); });
        });
        const buttons = el(doc, 'div', 'btns');
        buttons.append(rename, remove);
        head.append(info, buttons);
        item.append(head);
      }
      const path = el(doc, 'code', 'chip folder-path', root.path);
      path.dir = 'ltr';
      item.append(path);
      if (renaming === root.id && meta) item.append(el(doc, 'p', 'note', meta));
      rootList.append(item);
    }
    if (roots && !roots.roots.length) rootList.append(el(doc, 'p', 'note', tr('libraryNoneSettings')));
    if (rootsError && !roots) rootList.append(el(doc, 'p', 'note', rootsError));
    addButton.hidden = !form.hidden || !roots || roots.roots.length >= roots.max;
    addButton.disabled = busy;
    // The suggestions not added yet.
    suggestions.replaceChildren(...(roots?.suggestions ?? []).filter(entry => !entry.added).map(entry => {
      const button = el(doc, 'button', 'sec');
      button.type = 'button';
      button.disabled = busy;
      button.append(el(doc, 'span', '', suggestionLabel(entry)));
      const path = el(doc, 'span', 'muted', ` ${entry.path}`);
      path.dir = 'ltr';
      button.append(path);
      button.addEventListener('click', () => { pathInput.value = entry.path; labelInput.value = suggestionLabel(entry); error.textContent = ''; });
      return button;
    }));
    suggestions.previousElementSibling?.toggleAttribute('hidden', !suggestions.childElementCount);
    save.disabled = cancel.disabled = pathInput.disabled = labelInput.disabled = busy;
  }

  addButton.addEventListener('click', () => {
    form.hidden = false;
    pathInput.value = labelInput.value = '';
    error.textContent = '';
    settingsStatus.textContent = '';
    drawSettings();
    // Suggestions are found again (a sync client set up since): the bridge keeps them five minutes.
    void loadRoots(true);
  });
  cancel.addEventListener('click', () => { form.hidden = true; error.textContent = ''; drawSettings(); });
  pathInput.addEventListener('input', () => { error.textContent = ''; pathInput.removeAttribute('aria-invalid'); });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (busy) return;
    if (!pathInput.value.trim()) {
      error.textContent = tr('readerFolderAbsolute');
      pathInput.setAttribute('aria-invalid', 'true');
      return;
    }
    void change({ add: { path: pathInput.value.trim(), ...(labelInput.value.trim() && { label: labelInput.value.trim() }) } }, 'librarySaved')
      .then(() => { form.hidden = true; error.textContent = ''; draw(); }, e => {
        error.textContent = issueText(e);
        pathInput.setAttribute('aria-invalid', 'true');
      });
  });
  more.addEventListener('click', () => { if (!loading && hasMore) { page++; void loadPage(true); } });
  $('library-refresh').addEventListener('click', () => { void loadPage(); });

  function draw() {
    if (shown.reading) drawBrowser();
    if (shown.settings) drawSettings();
  }

  return {
    offered: () => deps.offered(),
    // reading: the Reader's page is on screen; settingsShown: the Settings page is. Reads what each needs once.
    render(reading: boolean, settingsShown: boolean) {
      const offered = deps.offered();
      card.hidden = !(offered && reading);
      settings.hidden = !offered;
      const was = shown;
      shown = { reading: offered && reading, settings: offered && settingsShown };
      if (!offered) return;
      if (shown.reading && !was.reading) void loadPage();
      if (shown.settings && !was.settings && !rootsLoading) void loadRoots(true);
      draw();
    },
    // A new connection or a lost one: everything is read again when shown.
    reset() {
      generation++;
      rootsGeneration++;
      roots = null;
      rootsError = '';
      rootsLoading = false;
      view = { kind: 'roots' };
      entries = [];
      recent = [];
      page = 0;
      hasMore = false;
      loading = false;
      listError = '';
      renaming = null;
      busy = false;
      form.hidden = true;
      shown = { reading: false, settings: false };
      status.textContent = settingsStatus.textContent = '';
    },
  };
}
