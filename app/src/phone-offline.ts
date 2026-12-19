// Settings > Reader > 'Offline reading' (2026-12-07, worker reader-offline; docs/reader.md 'Reading without the PC').
// What the phone copy is doing, in plain lines: the storage in use, the space used / limit / quota, whether the platform
// protects it from clearing, the last sync, the documents saved; the space limit; Sync now; Clear phone copy.
// It says where the documents are: in the Even app's storage on this phone, sent nowhere (the note under the title).
// Every number is textContent; nothing from a document is drawn here.
import { getLang, t as tr } from './i18n';
import { OFFLINE_LIMIT_CHOICES_MB, type OfflineStatus } from './offline-store';

export type OfflineDeps = {
  // The part is shown: the storage works, or it failed and the part says why (never in Demo mode).
  offered(): boolean;
  status(): OfflineStatus | null;
  // Why IndexedDB was not used or why nothing works (English, technical).
  why(): string;
  syncing(): boolean;
  // Starts the store (the first time the part is shown).
  open(): void;
  syncNow(): Promise<void>;
  clear(): Promise<void>;
  setLimitMb(mb: number): Promise<void>;
};

const MB = 1024 * 1024;
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '-';
  if (bytes >= 1024 * MB) return `${(bytes / (1024 * MB)).toFixed(1)} GB`;
  if (bytes >= MB) return `${(bytes / MB).toFixed(bytes >= 100 * MB ? 0 : 1)} MB`;
  return `${Math.max(0, Math.round(bytes / 1024))} KB`;
}
export function formatSyncTime(at: number, lang = getLang()): string {
  try { return new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(at)); }
  catch { return new Date(at).toISOString(); }
}

// The lines of the part, from a status. A pure function so a test can read them in every language.
export function offlineLines(status: OfflineStatus | null, why: string, syncing: boolean): string[] {
  if (!status) return [tr('phoneCopyBackendNone', why || '-')];
  const lines = [
    status.backend === 'indexeddb' ? tr('phoneCopyBackendIdb') : tr('phoneCopyBackendSdk', status.chunkChars ?? '-'),
    tr('phoneCopySpace', formatBytes(status.usedBytes), formatBytes(status.limitBytes)),
    status.quotaBytes !== null ? tr('phoneCopyQuota', formatBytes(status.quotaBytes)) : tr('phoneCopyQuotaUnknown'),
    status.persisted === null ? tr('phoneCopyPersistUnknown') : tr(status.persisted ? 'phoneCopyPersisted' : 'phoneCopyNotPersisted'),
    syncing ? tr('phoneCopySyncing') : status.lastSyncAt === null ? tr('phoneCopyNeverSynced') : tr('phoneCopySynced', formatSyncTime(status.lastSyncAt)),
    tr('phoneCopyCounts', status.docs, status.pinned, status.queued),
  ];
  // Pasted with no PC and not yet in the PC library (2026-12-19, reader-paste.ts).
  if (status.phoneOnly > 0) lines.push(tr('phoneCopyPhoneOnly', status.phoneOnly));
  if (status.lastError) lines.push(tr('phoneCopySyncProblem', status.lastError));
  if (status.overLimit) lines.push(tr('phoneCopyOver'));
  return lines;
}

export function createPhoneOffline(deps: OfflineDeps, doc: Document = document) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => doc.getElementById(id) as T;
  const section = $('offline-copy'), lines = $('offline-lines'), limit = $<HTMLSelectElement>('offline-limit');
  const sync = $<HTMLButtonElement>('offline-sync'), clear = $<HTMLButtonElement>('offline-clear'), status = $('offline-status');
  const confirmBox = $('offline-confirm'), confirmYes = $<HTMLButtonElement>('offline-clear-yes'), confirmNo = $<HTMLButtonElement>('offline-clear-no');
  let shown = false, busy = false, opened = false;

  const p = (text: string) => { const node = doc.createElement('p'); node.className = 'note'; node.textContent = text; return node; };

  function draw() {
    if (!shown) return;
    const now = deps.status();
    lines.replaceChildren(...offlineLines(now, deps.why(), deps.syncing()).map(p));
    // The limit choices, with the current one even when it is not in the list.
    const mb = now ? Math.round(now.limitBytes / MB) : 0;
    const choices = [...new Set([...OFFLINE_LIMIT_CHOICES_MB, ...(mb ? [mb] : [])])].sort((a, b) => a - b);
    const signature = choices.join(',');
    if (limit.dataset.options !== signature) {
      limit.replaceChildren(...choices.map(value => {
        const option = doc.createElement('option');
        option.setAttribute('value', String(value));
        option.textContent = value >= 1000 ? `${value / 1000} GB` : `${value} MB`;
        return option;
      }));
      limit.dataset.options = signature;
    }
    // Clear every mark first, then mark the current one last: setting one option's state can reset the others'.
    const all = Array.from(limit.querySelectorAll('option'));
    for (const option of all) { option.selected = false; option.removeAttribute('selected'); }
    const current = all.find(option => option.getAttribute('value') === String(mb));
    if (current) { current.selected = true; current.setAttribute('selected', ''); }
    limit.disabled = busy || !now;
    sync.disabled = busy || !now || deps.syncing();
    clear.disabled = busy || !now;
  }

  async function run(action: () => Promise<void>, done = '') {
    if (busy) return;
    busy = true;
    status.textContent = '';
    draw();
    try { await action(); status.textContent = done; }
    catch (e) { status.textContent = (e as Error).message || tr('readerNotDone'); }
    finally { busy = false; draw(); }
  }

  limit.addEventListener('change', () => {
    const value = Number(Array.from(limit.querySelectorAll('option')).find(option => option.selected || option.hasAttribute('selected'))?.getAttribute('value'));
    if (Number.isFinite(value) && value > 0) void run(() => deps.setLimitMb(value));
  });
  sync.addEventListener('click', () => { void run(() => deps.syncNow()); });
  // Clear asks first: the copy is what lets the user read with no PC.
  clear.addEventListener('click', () => { confirmBox.hidden = false; status.textContent = tr('phoneCopyClearAsk'); });
  confirmNo.addEventListener('click', () => { confirmBox.hidden = true; status.textContent = ''; });
  confirmYes.addEventListener('click', () => { confirmBox.hidden = true; void run(() => deps.clear(), tr('phoneCopyCleared')); });

  return {
    // settingsShown: the Settings page is on screen. The store is opened when the part is first shown.
    render(settingsShown: boolean) {
      const offered = deps.offered();
      section.hidden = !offered;
      shown = offered && settingsShown;
      if (shown && !opened) { opened = true; deps.open(); }
      draw();
    },
    reset() { shown = busy = opened = false; confirmBox.hidden = true; status.textContent = ''; },
  };
}
