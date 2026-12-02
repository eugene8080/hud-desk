import type { ReaderFolder, ReaderSettings } from './api';
import { intlLocale, t, type Key } from './i18n';

type FolderDeps = {
  read(): Promise<ReaderSettings>;
  save(path: string, create: boolean): Promise<ReaderSettings>;
  changed(): void;
  saved(): void;
};

// The bridge's folderIssue keys (bridge/reader-folder-settings.mjs) as messages; 'reader' (2026-12-01): an
// export folder inside the Reader folder (bridge/reader-export.mjs).
export const FOLDER_ISSUES: Readonly<Record<string, Key>> = {
  absolute: 'readerFolderAbsolute', hidden: 'readerFolderHidden', root: 'readerFolderRoot',
  profile: 'readerFolderProfile', profileData: 'readerFolderProfileData', repo: 'readerFolderRepo',
  system: 'readerFolderSystem', unreadable: 'readerFolderUnreadable', parent: 'readerFolderParent',
  missing: 'readerFolderMissing', link: 'readerFolderLink', directory: 'readerFolderDirectory',
  create: 'readerFolderCreateFailed', reader: 'exportFolderInsideReader',
};
const ISSUES = FOLDER_ISSUES;

export function createReaderFolder(deps: FolderDeps, doc: Document = document) {
  const template = doc.querySelector<HTMLTemplateElement>('#reader-folder-panel')!;
  const sheet = doc.querySelector<HTMLDialogElement>('#reader-folder-sheet')!;
  const input = doc.querySelector<HTMLInputElement>('#reader-folder-input')!;
  const create = doc.querySelector<HTMLInputElement>('#reader-folder-create')!;
  const form = doc.querySelector<HTMLFormElement>('#reader-folder-form')!;
  const suggestions = doc.querySelector<HTMLElement>('#reader-folder-suggestions')!;
  const error = doc.querySelector<HTMLElement>('#reader-folder-error')!;
  const save = doc.querySelector<HTMLButtonElement>('#reader-folder-save')!;
  const cancel = doc.querySelector<HTMLButtonElement>('#reader-folder-cancel')!;
  let folder: ReaderFolder | undefined;
  let generation = 0;
  let reading: Promise<void> | undefined;
  let saving = false;
  let problem: Key | undefined;

  const panels = ['#docs-folder', '#settings-folder'].map(id => {
    const host = doc.querySelector<HTMLElement>(id)!;
    host.append(template.content.cloneNode(true));
    const field = host.querySelector<HTMLElement>('.folder-path')!;
    const copy = host.querySelector<HTMLButtonElement>('.folder-copy')!;
    const change = host.querySelector<HTMLButtonElement>('.folder-change')!;
    const status = host.querySelector<HTMLElement>('.folder-status')!;
    copy.addEventListener('click', async () => {
      const path = folder?.path;
      if (!path) return;
      const current = generation;
      try { await navigator.clipboard.writeText(path); }
      catch {
        if (current !== generation) return;
        // The old WebView may only support selection and its Copy action.
        let copied = false;
        try {
          const selection = doc.getSelection();
          const range = doc.createRange();
          range.selectNodeContents(field);
          selection?.removeAllRanges();
          selection?.addRange(range);
          copied = doc.execCommand('copy');
        } catch { /* The value chip can also be selected by hand. */ }
        status.textContent = t(copied ? 'readerFolderCopied' : 'readerFolderCopyFailed');
        return;
      }
      if (current === generation) status.textContent = t('readerFolderCopied');
    });
    change.addEventListener('click', () => {
      if (!folder || sheet.open) return;
      problem = undefined;
      input.value = folder.path ?? '';
      create.checked = false;
      error.textContent = '';
      suggestions.replaceChildren(...folder.suggestions.map(path => {
        const button = doc.createElement('button');
        button.type = 'button';
        button.className = 'sec';
        button.dir = 'ltr';
        button.textContent = path;
        button.addEventListener('click', () => { input.value = path; clearProblem(); });
        return button;
      }));
      sheet.showModal();
    });
    return { host, field, status,
      drop: host.querySelector<HTMLElement>('.folder-drop')!,
      pathRow: host.querySelector<HTMLElement>('.folder-path-row')!,
      count: host.querySelector<HTMLElement>('.folder-count')!,
      state: host.querySelector<HTMLElement>('.folder-state')!,
      dot: host.querySelector<HTMLElement>('.dot')! };
  });

  function render() {
    const path = folder?.path ?? '';
    for (const panel of panels) {
      panel.host.hidden = !folder;
      if (!folder) continue;
      if (panel.field.textContent !== path) {
        panel.status.textContent = '';
        panel.field.textContent = path;
      }
      panel.drop.hidden = panel.pathRow.hidden = !path;
      panel.count.textContent = t('readerFolderCount', new Intl.NumberFormat(intlLocale()).format(folder.fileCount));
      panel.state.textContent = t(folder.watching ? 'readerFolderWatching' : folder.exists ? 'readerFolderPaused'
        : path ? 'readerFolderMissingStatus' : 'readerFolderOff');
      panel.dot.classList.toggle('ok', folder.watching);
    }
    save.textContent = t(saving ? 'readerFolderSaving' : 'readerFolderSave');
    error.textContent = problem ? t(problem) : '';
  }

  function show(answer: ReaderSettings) {
    folder = answer.folder;
    render();
    deps.changed();
  }

  function refresh() {
    if (saving || reading) return reading;
    const current = generation;
    reading = Promise.resolve().then(deps.read).then(answer => {
      if (current === generation && answer?.ok) show(answer);
    }, () => { /* Keep the last successful status across a brief loss of connection. */ }).finally(() => {
      if (current === generation) reading = undefined;
    });
    return reading;
  }

  function clearProblem() {
    problem = undefined;
    error.textContent = '';
    input.removeAttribute('aria-invalid');
  }
  function setSaving(value: boolean) {
    saving = value;
    input.disabled = create.disabled = cancel.disabled = save.disabled = value;
    suggestions.querySelectorAll('button').forEach(choice => { choice.disabled = value; });
    render();
  }

  input.addEventListener('input', clearProblem);
  create.addEventListener('change', clearProblem);
  cancel.addEventListener('click', () => sheet.close());
  sheet.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving) return;
    clearProblem();
    const path = input.value;
    if (!path.trim()) {
      problem = 'readerFolderAbsolute';
      input.setAttribute('aria-invalid', 'true');
      render();
      return;
    }
    const current = ++generation;
    reading = undefined;
    const createMissing = create.checked;
    setSaving(true);
    try {
      const answer = await deps.save(path, createMissing);
      if (current !== generation) return;
      if (!answer.ok || !answer.folder) throw new Error();
      show(answer);
      sheet.close();
    } catch (failure) {
      if (current !== generation) return;
      const issue = (failure as { folderIssue?: string } | undefined)?.folderIssue;
      problem = issue && Object.hasOwn(ISSUES, issue) ? ISSUES[issue] : 'readerFolderSaveFailed';
      if (issue) input.setAttribute('aria-invalid', 'true');
    } finally {
      if (current === generation) {
        setSaving(false);
        if (!problem) deps.saved();
      }
    }
  });

  return {
    render, refresh,
    offered: () => !!folder,
    reset() {
      generation++;
      reading = folder = undefined;
      if (sheet.open) sheet.close();
      clearProblem();
      setSaving(false);
      for (const { field, status } of panels) { field.textContent = ''; status.textContent = ''; }
    },
  };
}
