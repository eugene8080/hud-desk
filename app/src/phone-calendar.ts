// The phone's two calendar cards (Eugene, 2026-12-02: "phone app gets a section to filter calenders"; docs/calendar.md):
// - Settings > Calendars: per Google account its state; when connected, its calendars with a switch each (which
//   ones AI Chat reads), the calendar new events go to, and 'Calendar on in new AI chats'; when not, the command
//   to run on the PC with Copy. Everything is saved on the bridge (POST /api/ai/calendar), so it holds for every
//   phone and the glasses.
// - Home > Add to calendar: the event the AI chat open on the glasses proposed, with Add and Cancel. It is the same
//   review as the glasses page (main.ts): one send ID for both, and nothing is added without Add or the glasses'
//   click.
// Calendar names, titles and addresses come from Google and the AI: every one is set with textContent.
import { api, type AiCalendarAccount, type AiCalendarStatus, type AiCalendarUpdate, type AiEvent } from './api';
import { t as tr, type Key } from './i18n';
import { calendarError, eventOwnZone, eventWhen, offsetLabel, phoneZone } from './ai-calendar';
import { syncPickRows } from './pick-rows';

export type PhoneCalendarDeps = {
  // Connected (or demo) and the bridge has the Calendars routes (capabilities.aiCalendar) and AI Chat.
  offered(): boolean;
  // The open AI chat's event waiting for review (null: none), with the shared review's state.
  review(): { event: AiEvent; sending: boolean; note: string } | null;
  add(): Promise<void>;
  cancel(): Promise<void>;
  // The Settings tab is on screen (the card reads the bridge only then).
  settingsShown(): boolean;
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// What an account that cannot be read says above its command.
const STATE_NOTE: Record<Exclude<AiCalendarAccount['state'], 'connected'>, Key> = {
  'not connected': 'calNotConnected', 'sign in again': 'calSignInAgain', 'api off': 'calApiOff', unavailable: 'calUnavailable',
};

export function createPhoneCalendar(deps: PhoneCalendarDeps) {
  let status: AiCalendarStatus | null = null;
  let error = '';
  let request = 0;
  let loading = false;
  let saving = false;
  let note = '';
  // The account whose command was just copied, and how that went.
  let copied: { account: string; key: Key } | null = null;

  function reset() {
    request++;
    status = null;
    error = note = '';
    loading = saving = false;
    copied = null;
  }

  async function load() {
    if (loading || !deps.offered()) return;
    const mine = ++request;
    loading = true;
    try {
      const next = await api.ai.calendar();
      if (mine === request) { status = next; error = ''; }
    } catch (e) {
      if (mine === request) error = calendarError((e as Error).message);
    } finally {
      if (mine === request) { loading = false; renderSettings(); }
    }
  }

  async function save(patch: AiCalendarUpdate) {
    if (saving) return;
    const mine = request;
    saving = true;
    note = tr('refreshing');
    renderSettings();
    try {
      const next = await api.ai.setCalendar(patch);
      if (mine === request) { status = next; note = ''; }
    } catch (e) {
      if (mine === request) note = calendarError((e as Error).message);
    } finally {
      if (mine === request) { saving = false; renderSettings(); }
    }
  }

  async function copy(account: string, command: string, chip: HTMLElement) {
    let done = false;
    try { await navigator.clipboard.writeText(command); done = true; }
    catch {
      // Older WebViews can copy a selection when the Clipboard API is missing.
      try {
        const selection = document.getSelection();
        const range = document.createRange();
        range.selectNodeContents(chip);
        selection?.removeAllRanges();
        selection?.addRange(range);
        done = document.execCommand('copy');
      } catch { /* The command stays selectable. */ }
    }
    copied = { account, key: done ? 'mailAddCopied' : 'mailAddCopyFailed' };
    renderSettings();
  }

  function accountBlock(account: AiCalendarAccount) {
    const block = el('div', 'cal-account');
    block.dataset.account = account.id;
    const head = el('div', 'row cal-head');
    head.append(el('span', 'row-l', account.address), el('span', 'tag', account.short));
    block.append(head);
    if (account.state === 'connected') {
      if (!account.canAdd) block.append(el('p', 'note', tr('calReadOnly')));
      for (const entry of account.calendars) {
        const row = el('label', 'check cal-row');
        const box = el('input');
        box.type = 'checkbox';
        box.setAttribute('role', 'switch');
        box.checked = entry.shown;
        box.disabled = saving;
        box.dataset.calendar = entry.id;
        box.addEventListener('change', () => { void save({ shown: { [account.id]: { [entry.id]: box.checked } } }); });
        row.append(box, el('span', '', entry.name));
        if (!entry.writable) row.append(el('span', 'tag', tr('calReadOnlyTag')));
        block.append(row);
      }
      if (account.canAdd || !account.command) return block;
    } else {
      block.append(el('p', `note${account.state === 'unavailable' ? '' : ' cal-problem'}`, tr(STATE_NOTE[account.state])));
      if (!account.command) return block;
    }
    // The command to run on the PC, with Copy (as Settings > Email accounts > Add a mailbox shows its command).
    const command = account.command ?? `npm run calendar:connect -- --account ${account.id}`;
    const line = el('div', 'folder-path-row');
    const chip = el('code', 'chip folder-path', command);
    chip.dir = 'ltr';
    const button = el('button', 'sec', tr('readerFolderCopy'));
    button.type = 'button';
    button.addEventListener('click', () => { void copy(account.id, command, chip); });
    line.append(chip, button);
    block.append(line);
    if (copied?.account === account.id) block.append(el('p', 'note', tr(copied.key)));
    return block;
  }

  function renderSettings() {
    const card = byId('calendar-card');
    card.hidden = !deps.offered();
    if (card.hidden) return;
    if (!status && !loading && !error && deps.settingsShown()) void load();
    const list = byId('calendar-accounts');
    const options = byId('calendar-options');
    byId('calendar-status').textContent = note;
    if (!status) {
      list.replaceChildren(el('p', 'muted', error || tr('refreshing')));
      options.replaceChildren();
      byId('calendar-zones').textContent = '';
      return;
    }
    list.replaceChildren(...(status.accounts.length ? status.accounts.map(accountBlock) : [el('p', 'note', tr('calNoAccounts'))]));
    // New events go to: every calendar that takes events, across the accounts ('Work (W)').
    const writable = status.accounts.flatMap(account => account.calendars.filter(entry => entry.writable)
      .map(entry => ({ value: JSON.stringify([account.id, entry.id]), label: `${entry.name} (${account.short})` })));
    const rows: HTMLElement[] = [];
    if (writable.length) {
      const row = el('label', 'row pick-row');
      const select = el('select');
      select.id = 'calendar-default';
      select.setAttribute('aria-label', tr('calDefault'));
      select.disabled = saving;
      for (const option of writable) {
        const item = el('option', '', option.label);
        item.value = option.value;
        select.append(item);
      }
      select.value = status.default ? JSON.stringify([status.default.account, status.default.calendar]) : '';
      select.addEventListener('change', () => {
        const [account, calendar] = JSON.parse(select.value) as [string, string];
        void save({ default: { account, calendar } });
      });
      const chev = el('span', 'chev');
      chev.setAttribute('aria-hidden', 'true');
      const value = el('span', 'row-v');
      value.setAttribute('aria-hidden', 'true');
      row.append(el('span', 'row-l', tr('calDefault')), value, chev, select);
      rows.push(row);
    } else if (status.accounts.some(account => account.state === 'connected')) rows.push(el('p', 'note', tr('calNoDefault')));
    if (status.accounts.some(account => account.state === 'connected')) {
      const row = el('label', 'check');
      const box = el('input');
      box.type = 'checkbox';
      box.setAttribute('role', 'switch');
      box.id = 'calendar-new-chats';
      box.checked = status.newChats;
      box.disabled = saving;
      box.addEventListener('change', () => { void save({ newChats: box.checked }); });
      row.append(box, el('span', '', tr('calNewChats')));
      rows.push(row);
    }
    options.replaceChildren(...rows);
    const zone = phoneZone();
    byId('calendar-zones').textContent = tr('calZones', `${zone} (${offsetLabel(zone)})`, `${status.timeZone} (${offsetLabel(status.timeZone)})`);
    syncPickRows(options);
  }

  // Home > Add to calendar: shown while the AI chat open on the glasses has an event waiting.
  function renderReview() {
    const card = byId('ai-event-card');
    const review = deps.offered() ? deps.review() : null;
    card.hidden = !review;
    if (!review) return;
    const { event } = review;
    const { date, time } = eventWhen(event);
    const own = eventOwnZone(event);
    const lines: [string, string][] = [
      ['ai-event-what', event.title], ['ai-event-date', date], ['ai-event-time', time],
      ...(own ? [['ai-event-zone', own] as [string, string]] : []),
      ['ai-event-calendar', tr('aiEventCalendar', `${event.calendarName} (${event.accountShort})`)],
      ...(event.location ? [['ai-event-where', tr('aiEventLocation', event.location)] as [string, string]] : []),
      ...(event.notes ? [['ai-event-notes', tr('aiEventNotes', event.notes)] as [string, string]] : []),
    ];
    const body = byId('ai-event-body');
    const signature = JSON.stringify(lines);
    if (body.dataset.shown !== signature) {
      body.replaceChildren(...lines.map(([name, text]) => el('p', name === 'ai-event-what' ? 'ai-event-title' : name === 'ai-event-notes' ? 'note ai-event-notes' : 'ai-event-line', text)));
      body.dataset.shown = signature;
    }
    byId<HTMLButtonElement>('ai-event-add').disabled = byId<HTMLButtonElement>('ai-event-cancel').disabled = review.sending;
    byId('ai-event-status').textContent = review.sending ? tr('aiEventAdding') : review.note;
  }

  byId('ai-event-add').addEventListener('click', () => { void deps.add(); });
  byId('ai-event-cancel').addEventListener('click', () => { void deps.cancel(); });

  return { render() { renderSettings(); renderReview(); }, reset, load };
}
