import { companyTitle } from './markets-company';
import { instrumentPrice, type MarketSecurity } from './markets';
import type { AnalystPeriod } from './markets-contract';
import { intlLocale, t } from './i18n';
import { renderCompanyPanel } from './phone-company';
import { newSendId } from './compose';

export type ShareCompany = Extract<MarketSecurity, { view: unknown }>;
export type CompanyShareFormat = 'pdf' | 'images' | 'text';
export type CompanyShareDestination = { target: 'whatsapp' } | { target: 'email'; account: string; address: string };
// palettes (bridges from the design-system release on): the colour themes the bridge can print a share in. An older
// bridge omits it and refuses a report field it does not know, so the phone sends its theme only when it is listed.
export type CompanyShareOptions = { whatsapp: boolean; accounts: Array<{ id: string; address: string }>; print: boolean; palettes?: string[] };
export type CompanyShareReport = {
  name: string; title: string; subtitle: string; source: string; content: string; omitted: string; attached: string; caption?: string;
  /** The phone's colour theme (html[data-palette], app/src/colour-theme.ts): the PDF and images print in it. */
  palette?: string;
};

/** The report with the page's colour theme, when the bridge prints that theme (options.palettes). */
export function withSharePalette(report: CompanyShareReport, doc: Document, palettes: readonly string[] | undefined): CompanyShareReport {
  const palette = doc.documentElement?.getAttribute('data-palette') ?? '';
  return palette && palettes?.includes(palette) ? { ...report, palette } : report;
}
export type CompanyShareRequest = { target: CompanyShareDestination['target']; account?: string; format: CompanyShareFormat; report: CompanyShareReport; sendId: string };
export type CompanyShareDelivery = {
  options(): Promise<CompanyShareOptions>;
  format(): CompanyShareFormat;
  remember(format: CompanyShareFormat): void;
  send(target: CompanyShareDestination, format: CompanyShareFormat, report: CompanyShareReport, sendId: string): Promise<void>;
};

export const COMPANY_SHARE_FORMAT_KEY = 'markets-share-format';
export const companyShareFormats = (canPrint: boolean): CompanyShareFormat[] => canPrint ? ['pdf', 'images', 'text'] : ['text'];
export const companyShareFormatLabel = (format: CompanyShareFormat) =>
  format === 'pdf' ? 'PDF' : t(format === 'images' ? 'marketsShareImages' : 'marketsShareMarkdown');
export const companyShareLabel = (choice: CompanyShareDestination) =>
  choice.target === 'whatsapp' ? t('marketsShareWhatsApp') : choice.address;
export const companyShareSent = (choice: CompanyShareDestination) =>
  choice.target === 'whatsapp' ? t('marketsShareSentWhatsApp') : t('shareSentTo', choice.address);
export const companyShareDestinations = (options: CompanyShareOptions): CompanyShareDestination[] => [
  ...(options.whatsapp ? [{ target: 'whatsapp' as const }] : []),
  ...options.accounts.map(({ id, address }) => ({ target: 'email' as const, account: id, address })),
];
export const companyShareUnavailable = (options: CompanyShareOptions) => [
  ...(!options.whatsapp ? [t('marketsShareNeedsMessaging')] : []),
  ...(!options.accounts.length ? [t('marketsShareNeedsEmail')] : []),
  ...(!options.print ? [t('marketsShareNoPrinter')] : []),
];

function isCompanyShareUncertain(error: unknown): boolean {
  return /^(delivery uncertain|send-uncertain|analysis-album-uncertain)/i.test((error as Error).message);
}

export function companyShareFailure(error: unknown): string {
  const reason = (error as Error).message;
  const progress = (error as Error & { shareProgress?: { sent: number; total: number } }).shareProgress;
  if (progress && (reason === 'analysis-album-failed' || reason === 'analysis-album-uncertain')) {
    return t(reason === 'analysis-album-failed' ? 'marketsShareAlbumFailed' : 'marketsShareAlbumUncertain', progress.sent, progress.total);
  }
  if (isCompanyShareUncertain(error)) return t('marketsShareUncertain');
  if (reason === 'no-self-whatsapp') return t('marketsShareNeedsMessaging');
  if (reason === 'no-self-email') return t('marketsShareNeedsEmail');
  if (reason === 'analysis-no-browser') return t('marketsShareNoPrinter');
  if (reason === 'analysis-render-failed') return t('marketsShareImageFailed');
  if (reason === 'analysis-size') return t('marketsShareTooLarge');
  return t('shareNotSent', reason);
}

export function companyShareAttempts(delivery: CompanyShareDelivery, makeReport: () => CompanyShareReport) {
  const ids = new Map<string, string>();
  const uncertain = new Set<CompanyShareDestination>();
  let report: CompanyShareReport | undefined;
  return {
    uncertain: (target: CompanyShareDestination) => uncertain.has(target),
    async send(target: CompanyShareDestination, format: CompanyShareFormat) {
      const key = JSON.stringify([target.target, target.target === 'email' ? target.account : null, format]);
      const id = ids.get(key) ?? newSendId();
      ids.set(key, id);
      try {
        await delivery.send(target, format, report ??= makeReport(), id);
        ids.delete(key);
      } catch (error) {
        if (isCompanyShareUncertain(error)) uncertain.add(target);
        throw error;
      }
    },
  };
}

export function addCompanyShare(
  panel: HTMLElement, company: ShareCompany, provider: string, delivery: () => CompanyShareDelivery,
  reportOf = companyShareReport,
) {
  const doc = panel.ownerDocument;
  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'sec';
  button.textContent = t('shareDoc');
  const status = doc.createElement('p');
  status.className = 'note';
  status.setAttribute('role', 'status');
  const picker = doc.createElement('div');
  picker.className = 'company-share-picker';
  const head = doc.createElement('header');
  head.className = 'card-h';
  const title = doc.createElement('strong');
  title.textContent = t('shareDoc');
  const close = doc.createElement('button');
  close.type = 'button';
  close.className = 'icon-btn';
  close.setAttribute('aria-label', t('shareClose'));
  close.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  head.append(title, close);
  const actions = doc.createElement('div');
  actions.className = 'btns';
  const note = doc.createElement('p');
  note.className = 'note';
  note.textContent = t('marketsShareOwnUse');
  const toast = doc.createElement('div');
  toast.className = 'company-share-toast';
  toast.setAttribute('role', 'status');
  toast.hidden = true;
  picker.hidden = true;
  picker.append(head, note, actions, status);
  let pickerRevision = 0;
  let sending = false;
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  const closePicker = () => {
    pickerRevision++;
    picker.hidden = true;
    button.hidden = false;
    button.focus();
  };
  close.onclick = () => { if (!sending) closePicker(); };
  const action = (label: string, run: () => unknown) => {
    const item = doc.createElement('button');
    item.type = 'button';
    item.className = 'sec';
    item.textContent = label;
    item.onclick = () => { void run(); };
    return item;
  };
  button.addEventListener('click', async () => {
    if (!picker.hidden) return;
    const revision = ++pickerRevision;
    const session = delivery();
    const period = panel.querySelector<HTMLButtonElement>('.cv-anr-periods [aria-pressed="true"]')?.dataset.period as AnalystPeriod | undefined;
    let palettes: string[] | undefined;
    const attempts = companyShareAttempts(session, () => withSharePalette(reportOf(doc, company, provider, period), doc, palettes));
    clearTimeout(toastTimer);
    toast.hidden = true;
    button.hidden = true;
    picker.hidden = false;
    status.textContent = t('loadingShort');
    actions.replaceChildren();
    close.focus();
    try {
      const options = await session.options();
      if (revision !== pickerRevision) return;
      palettes = Array.isArray(options.palettes) ? options.palettes : undefined;
      const unavailable = companyShareUnavailable(options).join(' ');
      status.textContent = unavailable;
      const destinations = companyShareDestinations(options);
      if (!destinations.length) return;
      const formats = companyShareFormats(options.print);
      let format = formats.includes(session.format()) ? session.format() : formats[0];
      const choices = doc.createElement('div');
      choices.className = 'seg';
      const toggles = formats.map(value => action(companyShareFormatLabel(value), () => {
        if (sending) return;
        try {
          session.remember(value);
          format = value;
          drawFormats();
          status.textContent = unavailable;
        } catch (error) { status.textContent = companyShareFailure(error); }
      }));
      const drawFormats = () => {
        toggles.forEach((toggle, i) => {
          const on = formats[i] === format;
          toggle.setAttribute('aria-pressed', String(on));
          toggle.className = on ? 'seg-item on' : 'seg-item';
        });
      };
      const buttons = destinations.map(target => {
        const label = companyShareLabel(target);
        const item = action(label, async () => {
          if (sending || attempts.uncertain(target)) return;
          sending = true;
          close.disabled = true;
          toggles.forEach(toggle => { toggle.disabled = true; });
          buttons.forEach(button => { button.disabled = true; });
          item.setAttribute('aria-busy', 'true');
          item.textContent = `${label} · ${t('sending')}`;
          status.textContent = '';
          try {
            await attempts.send(target, format);
            closePicker();
            toast.textContent = companyShareSent(target);
            toast.hidden = false;
            toastTimer = setTimeout(() => { toast.hidden = true; }, 3000);
          } catch (error) {
            status.textContent = companyShareFailure(error);
          } finally {
            sending = close.disabled = false;
            toggles.forEach(toggle => { toggle.disabled = false; });
            buttons.forEach((button, i) => { button.disabled = attempts.uncertain(destinations[i]); });
            item.textContent = label;
            item.removeAttribute('aria-busy');
            if (!picker.hidden) (item.disabled ? close : item).focus();
          }
        });
        return item;
      });
      drawFormats();
      choices.append(...toggles);
      actions.replaceChildren(...(formats.length > 1 ? [choices] : []), ...buttons);
    } catch (error) {
      if (revision === pickerRevision) status.textContent = companyShareFailure(error);
    }
  });
  panel.prepend(button, picker, toast);
}

// Use the phone's compact chart geometry so labels stay readable in the A4 columns.
export function companyShareReport(
  doc: Document, result: ShareCompany, provider: string, period: AnalystPeriod = '2Y', now = Date.now(),
): CompanyShareReport {
  const { view, intraday } = result;
  const panel = renderCompanyPanel(doc, view, provider, 240, now, result, period, true);
  const source = panel.querySelector(':scope > .cv-source')!;
  source.remove();
  panel.querySelector('.cv-jump')?.remove();
  const periods = panel.querySelector('.cv-anr-periods');
  if (periods) {
    const label = doc.createElement('p');
    label.className = 'muted';
    label.textContent = periods.querySelector('[aria-pressed="true"]')?.textContent ?? '';
    periods.replaceWith(label);
  }
  for (const details of Array.from(panel.querySelectorAll('details'))) {
    const block = doc.createElement('div');
    block.className = details.className;
    const summary = details.querySelector('summary');
    if (summary) {
      const label = doc.createElement('p');
      label.className = 'note';
      label.textContent = summary.textContent;
      summary.replaceWith(label);
    }
    block.append(...Array.from(details.childNodes));
    details.replaceWith(block);
  }
  const brokers = panel.querySelector('.cv-brokers');
  if (brokers) {
    const heading = doc.createElement('h5');
    heading.textContent = t('marketsCoAnalysts');
    brokers.prepend(heading);
  }
  const title = companyTitle(view);
  const price = view.valuation?.price ?? intraday?.points.at(-1)?.close;
  const priceText = price === undefined ? '' : [instrumentPrice(view.symbol, price), view.currency ?? intraday?.currency].filter(Boolean).join(' ');
  const date = new Intl.DateTimeFormat(intlLocale(), { year: 'numeric', month: 'short', day: 'numeric' }).format(now);
  return {
    name: `${view.symbol.slice(0, 60)} analysis`, title, subtitle: [priceText, date].filter(Boolean).join(' · '),
    caption: t('marketsShareAlbumCaption', view.symbol.slice(0, 60), date, '{pages}'),
    source: source.textContent ?? '', content: panel.outerHTML, omitted: t('marketsShareChartsOmitted'), attached: t('marketsShareTextAttached'),
  };
}
