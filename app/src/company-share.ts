import { companyTitle } from './markets-company';
import { instrumentPrice, type MarketSecurity } from './markets';
import type { AnalystPeriod } from './markets-contract';
import { intlLocale, t } from './i18n';
import { renderCompanyPanel } from './phone-company';
import { newSendId } from './compose';

export type ShareCompany = Extract<MarketSecurity, { view: unknown }>;
export type CompanyShareFormat = 'pdf' | 'images' | 'text';
export type CompanyShareDestination = { target: 'whatsapp' } | { target: 'email'; account: string; address: string };
export type CompanyShareOptions = { whatsapp: boolean; accounts: Array<{ id: string; address: string }>; print: boolean };
export type CompanyShareReport = {
  name: string; title: string; subtitle: string; source: string; content: string; omitted: string; attached: string; caption?: string;
};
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
  choice.target === 'whatsapp' ? t('marketsShareWhatsApp') : `${t('marketsShareEmail')} · ${choice.address}`;
export const companyShareSent = (choice: CompanyShareDestination) =>
  t(choice.target === 'whatsapp' ? 'marketsShareSentWhatsApp' : 'marketsShareSentEmail');
export const companyShareFallback = (choice: CompanyShareDestination, format: CompanyShareFormat) =>
  choice.target === 'whatsapp' && format === 'images' ? t('marketsShareWhatsAppImage') : '';
export const companyShareDestinations = (options: CompanyShareOptions): CompanyShareDestination[] => [
  ...(options.whatsapp ? [{ target: 'whatsapp' as const }] : []),
  ...options.accounts.map(({ id, address }) => ({ target: 'email' as const, account: id, address })),
];
export const companyShareUnavailable = (options: CompanyShareOptions) => [
  ...(!options.whatsapp ? [t('marketsShareNeedsMessaging')] : []),
  ...(!options.accounts.length ? [t('marketsShareNeedsEmail')] : []),
  ...(!options.print ? [t('marketsShareNoPrinter')] : []),
];

export function isCompanyShareUncertain(error: unknown): boolean {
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
  const actions = doc.createElement('div');
  actions.className = 'btns';
  const note = doc.createElement('p');
  note.className = 'note';
  note.textContent = t('marketsShareOwnUse');
  picker.hidden = true;
  picker.append(note, actions, status);
  const action = (label: string, run: () => unknown) => {
    const item = doc.createElement('button');
    item.type = 'button';
    item.className = 'sec';
    item.textContent = label;
    item.onclick = () => { void run(); };
    return item;
  };
  button.addEventListener('click', async () => {
    const session = delivery();
    const period = panel.querySelector<HTMLButtonElement>('.cv-anr-periods [aria-pressed="true"]')?.dataset.period as AnalystPeriod | undefined;
    const close = action(t('shareClose'), () => {
      picker.hidden = true;
      button.hidden = false;
      button.focus();
    });
    button.hidden = true;
    picker.hidden = false;
    status.textContent = t('loadingShort');
    actions.replaceChildren();
    try {
      const options = await session.options();
      status.textContent = companyShareUnavailable(options).join(' ');
      const destinations = companyShareDestinations(options);
      if (!destinations.length) { actions.replaceChildren(close); return; }
      const formats = companyShareFormats(options.print);
      let format = formats.includes(session.format()) ? session.format() : formats[0];
      const choices = doc.createElement('div');
      choices.className = 'seg';
      const drawFormats = () => {
        choices.replaceChildren(...formats.map(value => {
          const toggle = action(companyShareFormatLabel(value), () => {
            format = value;
            session.remember(value);
            drawFormats();
            choices.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
          });
          toggle.setAttribute('aria-pressed', String(value === format));
          toggle.className = value === format ? 'seg-item on' : 'seg-item';
          return toggle;
        }));
      };
      drawFormats();
      actions.replaceChildren(choices, ...destinations.map(target => action(companyShareLabel(target), () => {
        status.textContent = [companyShareLabel(target), companyShareFormatLabel(format), companyShareFallback(target, format)].filter(Boolean).join(' · ');
        const id = newSendId();
        let report: CompanyShareReport | undefined;
        const confirm = action(t('shareSend'), async () => {
          if (confirm.disabled) return;
          confirm.disabled = close.disabled = true;
          status.textContent = t('sharePreparing');
          try {
            report ??= reportOf(doc, company, provider, period);
            await session.send(target, format, report, id);
            status.textContent = companyShareSent(target);
            confirm.remove();
          } catch (error) {
            status.textContent = companyShareFailure(error);
            if (isCompanyShareUncertain(error)) confirm.remove();
          } finally {
            confirm.disabled = close.disabled = false;
          }
        });
        actions.replaceChildren(confirm, close);
        confirm.focus();
      })), close);
    } catch (error) {
      status.textContent = companyShareFailure(error);
      actions.replaceChildren(close);
    }
  });
  panel.prepend(button, picker);
}

// One dataset and the same chart geometry as the phone. The bridge lays out the sanitized markup on A4.
export function companyShareReport(
  doc: Document, result: ShareCompany, provider: string, period: AnalystPeriod = '2Y', now = Date.now(),
): CompanyShareReport {
  const { view, intraday } = result;
  const panel = renderCompanyPanel(doc, view, provider, Math.floor((210 - 2 * 13) * 96 / 25.4), now, result, period);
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
