import { api, type ImageAnswer, type ImageRequest, type MailAccount, type MailConversation, type MailLabel, type MailPage, type MailThread, type ReaderFileAdded } from './api';
import { intlLocale, t, type Key } from './i18n';
import { glassWidth, RIGHT_ROOM, withPdfMark, type SessionColumns } from './session-list';

export type ReaderContent = { text: string; openingOffset?: number };
export type ReaderSource<Content extends ReaderContent = ReaderContent> = {
  title: string;
  load: () => Promise<Content>;
  statusText?: () => string;
  hold?: () => void;
  refreshOnEnd?: boolean;
  afterDisplay?: () => Promise<void>;
  // The Email thread a mail reader shows: keyboard actions (archive, reply, ...) apply to it.
  mail?: MailThread;
  // Image N of the text's [Image N] / [Photo N] / [Sticker N] rows (2026-11-27).
  image?: (n: number, request?: ImageRequest) => Promise<ImageAnswer>;
  imageWithoutReadout?: boolean;
  // The text's '[PDF: name]' attachments (2026-11-30), each with the text line its tag is on; open()
  // adds it to the Reader (Chat and Email readers).
  pdfs?: () => ReaderPdf[];
  // The text's https links (2026-12-06; Chat readers), each with the text line it starts on; the glasses add one to
  // the Reader with POST /api/reader/add (main.ts openLinkFrom).
  links?: () => ReaderLink[];
};
export type ReaderPdf = { name: string; line: number; open: () => Promise<ReaderFileAdded> };
// url: the address to add (fragment dropped, host in lower case); label: the host without 'www.', then the decoded path
// (no query), for the picker and the adding page.
export type ReaderLink = { url: string; label: string; line: number };

// The numbers of the image rows in a reader text, in order (each once).
const IMAGE_TAG = /\[(?:Image|Photo|Sticker) (\d+)[\]: ·]/g;
export function imageNumbers(text: string): number[] {
  return [...new Set([...text.matchAll(IMAGE_TAG)].map(match => Number(match[1])))];
}

export function mailDate(timestamp: number, now = new Date()): string {
  const date = new Date(timestamp);
  if (date.toDateString() === now.toDateString()) {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }
  return `${date.getDate()} ${new Intl.DateTimeFormat('en-GB', { month: 'short' }).format(date)}`;
}

// Display names for the selected label keys, in the caller's list order.
export function mailFilterNames(selected: Iterable<string>, names: Map<string, string>): string[] {
  return [...selected].map(key => names.get(key) ?? (key.endsWith(':INBOX') ? 'Inbox' : t('unavailableSection')));
}

// Selected filter names joined by ', '. When `fits` is set (glasses right column), keep as many as
// fit and put the rest as ' +N'; without it (phone), every name is listed so the card can wrap.
export function mailFilterSummary(names: string[], fits?: (text: string) => boolean): string {
  if (!names.length) return t('mailNoLabels');
  if (!fits) return names.join(', ');
  for (let n = names.length; n >= 1; n--) {
    const rest = names.length - n;
    const text = `${names.slice(0, n).join(', ')}${rest ? ` +${rest}` : ''}`;
    if (fits(text)) return text;
  }
  const rest = names.length - 1;
  return `${names[0]}${rest ? ` +${rest}` : ''}`;
}

type ImageRef = { message: string; part?: string; remote?: number };
type PdfRef = { message: string; part: string; name: string; line: number };
// A PDF attachment's tag (2026-11-30), in Chat and Email alike.
export const pdfTag = (name: string) => `[PDF: ${singleLine(name)}]`;
export function mailReaderText(conversation: MailConversation): ReaderContent & { images: ImageRef[]; pdfs: PdfRef[] } {
  const subject = singleLine(conversation.subject);
  const images: ImageRef[] = [];
  const pdfs: PdfRef[] = [];
  let line = 0; // the text line each message starts on (messages are a blank line apart)
  const messages = [...conversation.messages].sort((a, b) => a.date - b.date).map(message => {
    const list = message.images ?? [];
    const placed = new Set<number>();
    const tag = (i: number) => {
      const image = list[i];
      images.push({ message: message.id, ...(image.remote !== undefined ? { remote: image.remote } : { part: image.part }) });
      placed.add(i);
      return `[Image ${images.length}${image.name ? `: ${singleLine(image.name)}` : ''}]`;
    };
    // Pictures where the mail shows them ([[img:N]] from the bridge, 2026-11-27); the rest below.
    const text = message.text.replace(/\[\[img:(\d+)\]\]/g, (_, n) => list[Number(n)] && !placed.has(Number(n)) ? tag(Number(n)) : '');
    const body = [
      t('mailFrom', singleLine(message.from)),
      t('mailDate', new Date(message.date).toLocaleString(intlLocale('en'))),
      t('mailSubject', subject),
      '',
      text,
      ...list.map((_, i) => i).filter(i => !placed.has(i)).map(tag),
    ].join('\n');
    // PDF attachments below, one line each (2026-11-30).
    const files = (message.pdfs ?? []).filter(file => file.part);
    const start = line + body.split('\n').length;
    files.forEach((file, i) => pdfs.push({ message: message.id, part: file.part, name: file.name, line: start + i }));
    const all = [body, ...files.map(file => pdfTag(file.name))].join('\n');
    line += all.split('\n').length + 1;
    return all;
  });
  const before = messages.slice(0, -1).join('\n\n');
  return { text: messages.join('\n\n'), openingOffset: before ? before.length + 2 : 0, images, pdfs };
}

function singleLine(text: string): string { return text.replace(/\s+/g, ' ').trim(); }

const categoryNames = new Map<string, Key>([
  ['CATEGORY_PERSONAL', 'mailCategoryPrimary'],
  ['CATEGORY_PROMOTIONS', 'mailCategoryPromotions'],
  ['CATEGORY_SOCIAL', 'mailCategorySocial'],
  ['CATEGORY_UPDATES', 'mailCategoryUpdates'],
  ['CATEGORY_FORUMS', 'mailCategoryForums'],
]);

export function mailLabelName(label: MailLabel): string {
  const category = categoryNames.get(label.id);
  return category ? t(category) : label.name;
}

export function mailLabelUnread(label: MailLabel): string {
  if (label.unreadPending) return '—';
  return `${label.unread}${label.unreadExact === false ? '+' : ''}`;
}

export type AccountLabels = { account: MailAccount; labels: MailLabel[] };
// A row is a heading (not selectable) or a label toggle (key).
export type LabelPickerRow = { text: string; key?: string; heading?: true };

// The mailbox address names an account on the glasses and the phone; an older bridge
// sends only the short letter.
export const accountName = (account: MailAccount) => singleLine(account.address || account.short);
const accountOf = (key: string) => key.slice(0, key.indexOf(':'));
const validLabelKey = /^[a-zA-Z0-9_-]{1,256}:[a-zA-Z0-9_-]{1,256}$/;

// One mailbox at a time (Eugene, 2026-11-27: "toggle between the two emails, not to filter and
// see one or both at once"): every account but the one on screen is in `off`. `known` lists the
// accounts already seen; one seen for the first time starts with its Inbox picked, so switching to
// a newly added mailbox shows its Inbox without a visit to the label picker.
export type AccountPrefs = { off: Set<string>; known: Set<string> | null };
export function parseAccountPrefs(stored: string): AccountPrefs {
  try {
    const value: unknown = JSON.parse(stored);
    if (value && typeof value === 'object') {
      const { off, known } = value as { off?: unknown; known?: unknown };
      const strings = (list: unknown) => Array.isArray(list) && list.every(item => typeof item === 'string') ? list as string[] : null;
      const knownList = strings(known);
      return { off: new Set(strings(off) ?? []), known: knownList ? new Set(knownList) : null };
    }
  } catch { /* A missing or invalid preference shows every account. */ }
  return { off: new Set(), known: null };
}

// Adds Inbox for each account not seen before; returns true when the picks changed.
// Before this preference existed, an account that already has a picked label counts as seen,
// so the first run after an update keeps the labels the user chose.
export function adoptNewAccounts(accounts: MailAccount[], selected: Set<string>, prefs: AccountPrefs): boolean {
  const known = prefs.known ?? new Set([...selected].map(accountOf));
  let changed = prefs.known === null;
  for (const account of accounts) {
    if (known.has(account.id)) continue;
    known.add(account.id);
    selected.add(`${account.id}:INBOX`);
    changed = true;
  }
  prefs.known = known;
  return changed;
}

// The label keys the thread list asks for: picks of the accounts that are switched on.
export const effectiveLabels = (selected: ReadonlySet<string>, off: ReadonlySet<string>) =>
  [...selected].filter(key => !off.has(accountOf(key)));

const numberWords = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven',
  'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
function labelTokens(text: string): string[] {
  return (text.normalize('NFKC').toLowerCase().match(/\p{L}+|\p{N}+/gu) ?? []).map(word => {
    const number = numberWords.indexOf(word);
    return number < 0 ? word : String(number + 1);
  });
}

export function matchesMailLabel(label: string, query: string): boolean {
  const tokens = labelTokens(label);
  const joined = tokens.join(' ');
  // A leading label ordinal does not obstruct a name search, but can still be
  // requested explicitly ("six projects" matches "6. Projects").
  return labelTokens(query).every(word => /^\d+$/.test(word) ? tokens.includes(word) : joined.includes(word));
}

// bridge/mail.mjs caps a thread page at 20.
const MAIL_PAGE_MAX = 40;
const LEGACY_MAIL_PAGE_MAX = 20;
// rows: rows a picker page holds (native text 10; a pixel list font more, main.ts listRows).
export function labelPickerPages(accounts: AccountLabels[], selected: Set<string>, search = '', off: ReadonlySet<string> = new Set(), rows = 10): LabelPickerRow[][] {
  const flat: LabelPickerRow[] = [];
  // Only the mailbox on screen: its address as a heading, then its labels.
  for (const { account, labels } of accounts) {
    if (off.has(account.id)) continue;
    const visible = search ? labels.filter(label => matchesMailLabel(mailLabelName(label), search)) : labels;
    if (search && !visible.length) continue;
    flat.push({ text: accountName(account), heading: true });
    if (!account.ok) flat.push({ text: t('mailUnavailable'), heading: true });
    for (const label of visible) {
      const key = `${account.id}:${label.id}`;
      flat.push({ key, text: `[${selected.has(key) ? 'x' : ' '}] ${singleLine(mailLabelName(label))} (${mailLabelUnread(label)})` });
    }
  }
  const known = new Set(flat.map(row => row.key));
  // Picks of the other mailbox are kept for when it is switched back, not "unavailable".
  const missing = [...selected].filter(key => !known.has(key) && !off.has(accountOf(key)));
  if (!search && missing.length) {
    flat.push({ text: t('unavailableSection'), heading: true });
    for (const key of missing) flat.push({ key, text: `[x] ${singleLine(key)}` });
  }
  if (search && !flat.length) flat.push({ text: t('mailNoMatches'), heading: true });
  const pages: LabelPickerRow[][] = [];
  for (let i = 0; i < flat.length || !pages.length;) {
    const above = pages.length > 0;
    const first: LabelPickerRow[] = [{ text: t('done') }];
    if (search) first.push({ text: t('mailSearchResult', singleLine(search)), heading: true });
    if (above) first.push({ text: t('moreAbove'), heading: true });
    const capacity = rows - first.length;
    let take = Math.min(flat.length - i, capacity);
    if (i + take < flat.length) {
      take--;
      // Keep the account heading with its first label or availability row.
      const opensGroup = (row?: LabelPickerRow) => !!row?.heading;
      if (opensGroup(flat[i + take - 1]) && !flat[i + take - 2]?.heading) take--;
    }
    pages.push([...first,
      ...flat.slice(i, i + take), ...(i + take < flat.length ? [{ text: t('moreBelow'), heading: true as const }] : [])]);
    i += take;
  }
  return pages;
}

export function mailColumns(thread: MailThread): SessionColumns {
  const date = mailDate(thread.date);
  // Gutter marks (Eugene, 2026-11-26): '/' unread, '-' read (2026-11-27, was '--'); Coding uses
  // the same two marks (app/src/coding-read.ts). '*' stays for action rows such as Filter.
  return { marker: thread.unread ? '/' : '-', title: [singleLine(thread.from), singleLine(thread.subject)].filter(Boolean).join(' - '),
    // ' *PDF*' when the thread has a PDF attachment (2026-11-30), kept whole when the title is shortened.
    titleSuffix: withPdfMark('', thread.hasPdf), right: date, preserveSuffix: false };
}

// Glasses Filter row right label: as many selected names as fit the right column, then ' +N'.
// measure/room: native glassWidth and RIGHT_ROOM by default; a pixel font passes fineMeasure and
// RIGHT_LABEL_ROOM so the same packing is checked in that font's widths.
export function mailFilterColumn(
  names: string[],
  measure: (text: string) => number = glassWidth,
  room = RIGHT_ROOM,
): string {
  if (!names.length) return `[${t('mailNoLabels')}]`;
  const label = (taken: string[], rest: number, head = taken.join(', ')) => {
    const suffix = rest ? ` +${rest}` : '';
    return `[${head}${suffix}]`;
  };
  for (let n = names.length; n >= 1; n--) {
    const text = label(names.slice(0, n), names.length - n);
    if (measure(text) <= room) return text;
  }
  // One name that does not fit alone: shorten it (…), keep any +N.
  const rest = names.length - 1;
  const suffix = rest ? ` +${rest}` : '';
  let head = names[0];
  while (Array.from(head.replace(/…$/, '')).length > 1 && measure(label([head.replace(/…$/, '') + '…'], rest)) > room) {
    head = Array.from(head.replace(/…$/, '')).slice(0, -1).join('') + '…';
  }
  if (measure(label([head], rest)) > room) {
    const first = Array.from(names[0])[0] ?? '';
    head = `${first}…`;
  }
  return label([head], rest);
}

export const MAIL_LABELS_KEY = 'mail-labels';
export const MAIL_ACCOUNTS_KEY = 'mail-accounts';

export type MailApi = Pick<typeof api.mail, 'accounts' | 'labels' | 'threads' | 'thread' | 'read' | 'image' | 'pdf'> & {
  imageWithoutReadout?: boolean;
};

export class Mail {
  private selected: Set<string> | null;
  private prefs: AccountPrefs;
  private catalog?: Promise<AccountLabels[]>;
  private accountCatalog?: Promise<MailAccount[]>;
  private catalogPending = false;
  private catalogAt = 0;
  private names = new Map<string, string>();
  private addresses = new Map<string, string>();
  private accountIds: string[] = [];
  private marking = new Map<string, Promise<void>>();
  private filterReset: 'mailResetLabel' | 'mailResetMailbox' | undefined;
  private readonly getSource: () => MailApi;

  // save persists a preference the class changes by itself (a new account's Inbox).
  constructor(stored: string, storedAccounts = '', private save: (key: string, value: string) => void = () => {}, getSource?: () => MailApi) {
    this.selected = null;
    try {
      const labels: unknown = JSON.parse(stored);
      if (Array.isArray(labels) && labels.every((label): label is string => typeof label === 'string')) this.selected = new Set(labels);
    } catch { /* A missing or invalid preference uses Inbox. */ }
    this.prefs = parseAccountPrefs(storedAccounts);
    this.getSource = getSource ?? (() => api.mail);
  }

  resetCatalog() {
    this.catalog = undefined;
    this.accountCatalog = undefined;
    this.catalogPending = false;
    this.catalogAt = 0;
  }

  private accountsJson() { return JSON.stringify({ off: [...this.prefs.off], known: [...(this.prefs.known ?? [])] }); }

  async labelGroups(refresh = false): Promise<AccountLabels[]> {
    if (!this.catalog || !this.catalogPending && (refresh || Date.now() - this.catalogAt >= 60_000)) {
      this.catalogAt = Date.now();
      this.catalogPending = true;
      const source = this.getSource();
      const accounts = this.accountCatalog = source.accounts().then(accounts => {
        this.reconcileFilter(accounts);
        return accounts;
      });
      const request = accounts.then(accounts => Promise.all(accounts.map(async account => {
        if (!account.ok) return { account, labels: [] };
        try { return { account, labels: await source.labels(account.id) }; }
        catch { return { account: { ...account, ok: false }, labels: [] }; }
      }))).then(catalog => {
        this.reconcileFilter(catalog.map(({ account }) => account), catalog);
        for (const { account, labels } of catalog) {
          for (const label of labels) this.names.set(`${account.id}:${label.id}`, singleLine(mailLabelName(label)));
        }
        return catalog;
      }).finally(() => { this.catalogPending = false; });
      this.catalog = request;
      void request.catch(() => { if (this.catalog === request) this.catalog = undefined; });
    }
    return this.catalog;
  }

  accounts() {
    void this.labelGroups(true).catch(() => {});
    return this.accountCatalog!;
  }

  private reconcileFilter(accounts: MailAccount[], catalog: AccountLabels[] = []) {
    this.selected ??= new Set(accounts.map(account => `${account.id}:INBOX`));
    const off = this.prefs.off;
    const previous = this.currentMailbox() ?? [...(this.prefs.known ?? new Set([...this.selected].map(accountOf)))].find(id => !off.has(id));
    const ids = new Set(accounts.map(account => account.id));
    const missingAccounts = [...off, ...(this.prefs.known ?? [])].some(id => !ids.has(id));
    for (const id of off) if (!ids.has(id)) off.delete(id);
    for (const id of this.prefs.known ?? []) if (!ids.has(id)) this.prefs.known!.delete(id);
    const labelsByAccount = new Map(catalog.filter(({ labels }) => labels.length).map(({ account, labels }) =>
      [account.id, new Set(['INBOX', ...labels.map(label => label.id)])]));
    const stale = [...this.selected].filter(key => {
      const id = accountOf(key);
      const labels = labelsByAccount.get(id);
      return !validLabelKey.test(key) || !ids.has(id) || !!labels && !labels.has(key.slice(id.length + 1));
    });
    const removedActive = previous !== undefined && !ids.has(previous);
    if (missingAccounts || stale.some(key => !ids.has(accountOf(key)))) this.filterReset = 'mailResetMailbox';
    const adopted = adoptNewAccounts(accounts, this.selected, this.prefs);
    this.accountIds = [...ids];
    // If the active mailbox disappeared, the first configured mailbox is the recovery target.
    if (removedActive) this.prefs.off.clear();
    const narrowed = this.keepOneMailbox();
    const reset = this.removeLabels(stale, removedActive);
    if (adopted && !reset) this.save(MAIL_LABELS_KEY, JSON.stringify([...this.selected]));
    if (adopted || missingAccounts || narrowed) this.save(MAIL_ACCOUNTS_KEY, this.accountsJson());
    for (const account of accounts) this.addresses.set(account.id, accountName(account));
  }

  takeFilterReset() {
    const notice = this.filterReset;
    this.filterReset = undefined;
    return notice;
  }

  private removeLabels(stale: string[], removedActive = false): boolean {
    if (!stale.length && !removedActive) return false;
    this.filterReset ??= removedActive ? 'mailResetMailbox' : 'mailResetLabel';
    const selected = this.selected!;
    stale.forEach(key => selected.delete(key));
    const affected = new Set(stale.map(accountOf));
    const mailbox = this.currentMailbox();
    if (removedActive && mailbox) {
      for (const key of selected) if (accountOf(key) === mailbox) selected.delete(key);
      affected.add(mailbox);
    }
    for (const id of this.accountIds) {
      if (affected.has(id) && ![...selected].some(key => accountOf(key) === id)) selected.add(`${id}:INBOX`);
    }
    this.save(MAIL_LABELS_KEY, JSON.stringify([...selected]));
    return true;
  }

  selectedLabels(): ReadonlySet<string> { return this.selected ?? new Set(); }

  // Exactly one mailbox on when there are two or more: the first one already on, else the first.
  // Returns true when `off` changed (a saved two-mailbox filter from 1.0.62-1.0.66 narrows here).
  private keepOneMailbox(): boolean {
    const ids = this.accountIds;
    if (!ids.length) return false;
    const on = ids.filter(id => !this.prefs.off.has(id));
    if (on.length === 1) return false;
    const keep = on[0] ?? ids[0];
    this.prefs.off = new Set(ids.filter(id => id !== keep));
    return true;
  }

  // The mailbox on screen (undefined before the first catalog read) and its address.
  currentMailbox(): string | undefined { return this.accountIds.find(id => !this.prefs.off.has(id)); }
  mailboxName(): string {
    const id = this.currentMailbox();
    return this.accountIds.length > 1 && id ? this.addresses.get(id) ?? id : '';
  }
  mailboxes(): { id: string; name: string }[] {
    return this.accountIds.map(id => ({ id, name: this.addresses.get(id) ?? id }));
  }
  // The next mailbox in configuration order, wrapping; the row under row 0 toggles with it.
  nextMailbox(): string | undefined {
    const ids = this.accountIds;
    if (ids.length < 2) return undefined;
    return ids[(ids.indexOf(this.currentMailbox() ?? ids[0]) + 1) % ids.length];
  }
  selectMailbox(id: string): string {
    if (this.accountIds.includes(id)) this.prefs.off = new Set(this.accountIds.filter(other => other !== id));
    return this.accountsJson();
  }

  // rows: list rows under row 0 (native text nine; a pixel list font more, main.ts listRows). The
  // bridge sends at most MAIL_PAGE_MAX threads a page.
  async list(page: number, rows = 9, refresh = false) {
    await this.labelGroups(refresh);
    // Two mailboxes: the mailbox row and Filter by Label leave seven thread rows, as Coding's two
    // filter rows leave seven sessions. One mailbox: Filter by Label and eight threads.
    const mailbox = this.mailboxName();
    const requested = Math.max(1, Math.min(MAIL_PAGE_MAX, rows - (mailbox ? 2 : 1)));
    const source = this.getSource();
    let picks = effectiveLabels(this.selected!, this.prefs.off);
    let result: MailPage = picks.length ? await source.threads(picks, page, requested) : { items: [], hasMore: false, unread: 0, loading: false, total: 0, totalExact: true, size: requested };
    if (result.ignored?.length) {
      // Keep the usable page returned by the bridge if its catalog is temporarily unreachable.
      await this.labelGroups(true).catch(() => undefined);
      const ignored = new Set(result.ignored);
      this.removeLabels([...this.selected!].filter(key => ignored.has(key) && !key.endsWith(':INBOX')));
      const currentPicks = effectiveLabels(this.selected!, this.prefs.off);
      if (currentPicks.join(',') !== picks.join(',')) {
        picks = currentPicks;
        if (picks.length) result = await source.threads(picks, page, requested);
      }
    }
    const sizeLimit = result.size === undefined ? LEGACY_MAIL_PAGE_MAX : MAIL_PAGE_MAX;
    const size = result.size ?? Math.min(requested, sizeLimit);
    return { ...result, size, sizeLimit, mailbox: this.mailboxName(), items: [...result.items].sort((a, b) => b.date - a.date),
      filterColumn: mailFilterColumn(mailFilterNames(picks, this.names)) };
  }

  async picker(refresh = false, search = '', rows = 10) {
    const groups = await this.labelGroups(refresh);
    return { pages: labelPickerPages(groups, this.selected!, search, this.prefs.off, rows),
      countsPending: groups.some(({ account, labels }) => !this.prefs.off.has(account.id) && labels.some(label => label.unreadPending)) };
  }

  toggle(key: string): string {
    const selected = this.selected!;
    if (!selected.delete(key)) selected.add(key);
    return JSON.stringify([...selected]);
  }

  reader(thread: MailThread, markRead = true): ReaderSource {
    const source = this.getSource();
    let failed = false;
    let displayed = false;
    let images: ImageRef[] = [];
    let pdfs: PdfRef[] = [];
    return {
      title: singleLine(thread.subject),
      mail: thread,
      imageWithoutReadout: source.imageWithoutReadout,
      load: async () => {
        const content = mailReaderText(await source.thread(thread.account, thread.id));
        images = content.images;
        pdfs = content.pdfs;
        return content;
      },
      pdfs: () => pdfs.map(ref => ({ name: ref.name, line: ref.line, open: () => source.pdf(thread.account, ref.message, ref.part) })),
      image: async (n, request) => {
        const ref = images[n - 1];
        if (!ref) throw new Error('not found');
        return source.image(thread.account, ref.message, ref, request);
      },
      statusText: () => failed ? t('mailNotMarkedRead') : ' ',
      afterDisplay: async () => {
        if (!markRead || displayed || !thread.unread) return;
        displayed = true;
        const key = `${thread.account}:${thread.id}`;
        let request = this.marking.get(key);
        if (!request) {
          request = source.read(thread.account, thread.id).then(result => {
            if (!result.ok) throw new Error('Mark read failed');
          }).finally(() => this.marking.delete(key));
          this.marking.set(key, request);
        }
        try { await request; thread.unread = false; }
        catch { failed = true; }
      },
    };
  }
}
