import font from './fonts/hd-mono.woff2?inline';
import { companyTitle } from './markets-company';
import { instrumentPrice, type MarketSecurity } from './markets';
import type { AnalystPeriod } from './markets-contract';
import { intlLocale, t } from './i18n';
import { renderCompanyPanel } from './phone-company';
import { shareFileName } from './share';
import { MAX_BODY } from './relay-wire.mjs';
import { newSendId } from './compose';

const WIDTH = 560;
const INSET = 16;
const SCALE = 2;
const PAGE_HEIGHT = 840;
const SVG = 'http://www.w3.org/2000/svg';

export type ShareCompany = Extract<MarketSecurity, { view: unknown }>;
export type CompanyShareImage = { name: string; bytes: Uint8Array; size: number };
export type CompanyShareDestination = 'whatsapp' | 'email';
export type CompanyShareDelivery = {
  options(): Promise<CompanyShareDestination[]>;
  send(target: CompanyShareDestination, image: CompanyShareImage, sendId: string): Promise<void>;
};
export const companyShareLabel = (target: CompanyShareDestination) => t(target === 'whatsapp' ? 'marketsShareWhatsApp' : 'marketsShareEmail');
export const companyShareSent = (target: CompanyShareDestination) => t(target === 'whatsapp' ? 'marketsShareSentWhatsApp' : 'marketsShareSentEmail');
export const companyShareUnavailable = (options: readonly CompanyShareDestination[]) => [
  ...(!options.includes('whatsapp') ? [t('marketsShareNeedsMessaging')] : []),
  ...(!options.includes('email') ? [t('marketsShareNeedsEmail')] : []),
];

export function addCompanyShare(
  panel: HTMLElement, company: ShareCompany, provider: string, delivery: () => CompanyShareDelivery,
  render = renderCompanyShare,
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
      actions.replaceChildren(...options.map(target => action(companyShareLabel(target), () => {
        // The destination is fixed. Confirm before the app starts rendering or sending anything.
        status.textContent = companyShareLabel(target);
        const id = newSendId();
        let send: ((id: string) => Promise<void>) | undefined;
        const confirm = action(t('shareSend'), async () => {
          if (confirm.disabled) return;
          confirm.disabled = close.disabled = true;
          status.textContent = t('sharePreparing');
          try {
            const images = send ? undefined : await render(doc, company, provider, period);
            if (images) send = companyImageSender(images, (image, partId) => session.send(target, image, partId));
            status.textContent = t('sending');
            await send!(id);
            status.textContent = companyShareSent(target);
            confirm.remove();
          } catch (error) {
            status.textContent = companyShareFailure(error);
            if ((error as Error).message === 'delivery uncertain') confirm.remove();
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

export function companyShareFailure(error: unknown): string {
  const reason = (error as Error).message;
  if (reason === 'delivery uncertain') return t('marketsShareUncertain');
  if (reason === 'no-self-whatsapp') return t('marketsShareNeedsMessaging');
  if (reason === 'no-self-email') return t('marketsShareNeedsEmail');
  return t('shareNotSent', reason);
}

// Keep each chart/table together when it fits. The broker table is first divided at rows with its column headings repeated.
export function companyShareGroups(heights: readonly number[], room: number): number[][] {
  const groups: number[][] = [[]];
  let used = 0;
  heights.forEach((height, i) => {
    if (used + height > room && groups.at(-1)!.length) {
      groups.push([]);
      used = 0;
    }
    groups.at(-1)!.push(i);
    used += height;
  });
  return groups;
}

// Keep each part's ID stable and resume from the first unacknowledged part if the user retries.
export function companyImageSender(
  images: readonly CompanyShareImage[], send: (image: CompanyShareImage, id: string) => Promise<void>,
) {
  let sent = 0;
  return async (id: string) => {
    try {
      for (; sent < images.length; sent++) await send(images[sent], `${id}-${sent + 1}`);
    } catch (error) {
      // A lost reply can mean the current part was delivered. Never retry an uncertain delivery from this review.
      const reason = (error as Error).message;
      if (/^(delivery uncertain|send-uncertain)/i.test(reason)) throw new Error('delivery uncertain');
      if (sent) throw new Error(t('marketsSharePartial', sent, images.length, reason));
      throw error;
    }
  };
}

// Use the same chart rules and resolved theme tokens as the phone. The SVG image runs in isolation, with
// all styling embedded, so it needs neither the bridge nor a network fetch to rasterize.
function pageStyles(doc: Document): string {
  const phoneRules = Array.from(doc.styleSheets).flatMap(sheet => {
    if (sheet.href && new URL(sheet.href).origin !== doc.location.origin) return [];
    return Array.from(sheet.cssRules).flatMap(rule => {
      const style = rule as CSSStyleRule;
      return style.selectorText?.includes('.cv')
        ? [style.cssText.replaceAll('html[data-theme=', '.market-share[data-theme=')]
        : [];
    });
  });
  return `@font-face { font-family: "HD Mono"; src: url("${font}") format("woff2"); font-weight: 400 650; }
    ${phoneRules.join('\n')}
    .market-share, .market-share * { box-sizing: border-box; }
    .market-share { width: ${WIDTH}px; padding: ${INSET}px; background: var(--surface); color: var(--text);
      font: 400 var(--s2)/1.4 var(--font-body); overflow-wrap: anywhere; }
    .market-share p, .market-share h3 { margin: 0; }
    .market-share header { padding-bottom: 8px; margin-bottom: 12px; border-bottom: 1px solid var(--line); }
    .market-share h3 { font: var(--head-weight) var(--s4)/1.2 var(--font-head); }
    .market-share .cv { padding: 0; }
    .market-share .note, .market-share .muted { font-size: var(--s1); color: var(--muted); }
    .market-share .cv-table :is(th, td) { white-space: normal; overflow-wrap: break-word; }
    .market-share .cv-brokers-table :is(th, td):nth-child(3) { white-space: nowrap; }
    .market-share .cv-brokers-scroll, .market-share .cv-scroll { max-height: none; overflow: visible; }
    .market-share .cv-share-block { display: flow-root; padding-bottom: 10px; }
    .market-share p.cv-share-source { margin-top: 8px; }
    .market-share .cv-share-block :is(section, figure) { min-width: 0; }`;
}

function splitBrokerTable(section: HTMLElement, room: number): HTMLElement[] {
  // The live panel's broker range is under the ANR section. It needs its own heading when it starts a new image.
  const title = section.ownerDocument.createElement('h5');
  title.textContent = t('marketsCoAnalysts');
  section.prepend(title);
  const rows = Array.from(section.querySelectorAll('tbody tr'));
  const heights = rows.map(row => Math.ceil(row.getBoundingClientRect().height));
  const headingHeight = section.getBoundingClientRect().height - heights.reduce((sum, height) => sum + height, 0);
  return companyShareGroups(heights, room - headingHeight).map(group => {
    const part = section.cloneNode(true) as HTMLElement;
    part.querySelector('tbody')?.replaceChildren(...group.map(i => rows[i].cloneNode(true)));
    return part;
  });
}

async function pngOf(doc: Document, page: HTMLElement, height: number): Promise<Blob> {
  const svg = doc.createElementNS(SVG, 'svg');
  svg.setAttribute('width', String(WIDTH * SCALE));
  svg.setAttribute('height', String(height * SCALE));
  svg.setAttribute('viewBox', `0 0 ${WIDTH} ${height}`);
  const content = doc.createElementNS(SVG, 'foreignObject');
  content.setAttribute('width', String(WIDTH));
  content.setAttribute('height', String(height));
  content.append(page.cloneNode(true));
  svg.append(content);
  const image = doc.createElement('img');
  // Blob URLs with foreignObject taint a canvas in Chromium. A self-contained data URL is origin-clean.
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  await image.decode();
  const canvas = doc.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error(t('marketsShareImageFailed'));
  const encode = (scale: number) => {
    canvas.width = WIDTH * scale;
    canvas.height = height * scale;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
  };
  let png = await encode(SCALE);
  // The paired relay has a lower cap than the bridge. At 1× even a full page's raw RGBA fits.
  if (png && png.size > MAX_BODY) png = await encode(1);
  if (png?.type !== 'image/png' || !png.size || png.size > MAX_BODY) throw new Error(t('marketsShareImageFailed'));
  return png;
}

export async function renderCompanyShare(
  doc: Document, result: ShareCompany, provider: string, period: AnalystPeriod = '2Y', now = Date.now(),
): Promise<CompanyShareImage[]> {
  const { view, intraday } = result;
  const panel = renderCompanyPanel(doc, view, provider, WIDTH - 2 * INSET, now, result, period);
  const source = panel.querySelector(':scope > .cv-source');
  source?.remove();
  panel.querySelector('.cv-jump')?.remove();
  const periods = panel.querySelector('.cv-anr-periods');
  const selected = periods?.querySelector('[aria-pressed="true"]')?.textContent;
  if (periods && selected) {
    const label = doc.createElement('p');
    label.className = 'muted';
    label.textContent = selected;
    periods.replaceWith(label);
  }
  panel.querySelectorAll('details').forEach(details => { details.open = true; });

  const title = companyTitle(view);
  const price = view.valuation?.price ?? intraday?.points.at(-1)?.close;
  const header = doc.createElement('header');
  const heading = doc.createElement('h3');
  heading.textContent = title;
  const subtitle = doc.createElement('p');
  subtitle.className = 'muted';
  header.append(heading, subtitle);
  const root = doc.documentElement;
  const theme = doc.defaultView!.getComputedStyle(root);
  const date = new Intl.DateTimeFormat(intlLocale(), { year: 'numeric', month: 'short', day: 'numeric' }).format(now);

  const page = doc.createElement('div');
  page.className = 'market-share';
  page.dataset.theme = root.dataset.theme ?? 'dark';
  page.lang = root.lang;
  for (const key of Array.from(theme).filter(key => key.startsWith('--'))) {
    page.style.setProperty(key, theme.getPropertyValue(key));
  }
  const style = doc.createElement('style');
  style.textContent = pageStyles(doc);
  page.append(style, header, panel, ...(source ? [source] : []));
  source?.classList.add('cv-share-source');

  const host = doc.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  Object.assign(host.style, { position: 'fixed', left: '-10000px', top: '0', pointerEvents: 'none' });
  host.attachShadow({ mode: 'closed' }).append(page);
  doc.body.append(host);
  try {
    await doc.fonts.ready;
    const priceText = price === undefined ? '' : [instrumentPrice(view.symbol, price), view.currency ?? intraday?.currency].filter(Boolean).join(' ');
    const setSubtitle = (part?: string) => {
      subtitle.textContent = [priceText, date, part].filter(Boolean).join(' · ');
    };
    // Reserve the part counter line even for a single image, and leave space for fractional heights.
    setSubtitle('1/1');
    const room = PAGE_HEIGHT - Math.ceil(page.getBoundingClientRect().height - panel.getBoundingClientRect().height) - 4;
    const sections = Array.from(panel.children) as HTMLElement[];
    const blocks = sections.flatMap(section => section.classList.contains('cv-brokers') ? splitBrokerTable(section, room - 12) : [section])
      .map(section => {
        const block = doc.createElement('div');
        block.className = 'cv-share-block';
        block.append(section);
        return block;
      });
    panel.replaceChildren(...blocks);
    const groups = companyShareGroups(blocks.map(block => Math.ceil(block.getBoundingClientRect().height)), room);
    const images: CompanyShareImage[] = [];
    for (const [index, group] of groups.entries()) {
      panel.replaceChildren(...group.map(i => blocks[i]));
      setSubtitle(groups.length > 1 ? `${index + 1}/${groups.length}` : undefined);
      const height = Math.ceil(page.getBoundingClientRect().height);
      if (height > PAGE_HEIGHT) throw new Error(t('marketsShareImageFailed'));
      const png = await pngOf(doc, page, height);
      const name = shareFileName(`${view.symbol.slice(0, 60)} analysis${groups.length > 1 ? ` ${index + 1}-of-${groups.length}` : ''}`, 'png');
      images.push({ name, size: png.size, bytes: new Uint8Array(await png.arrayBuffer()) });
    }
    return images;
  } finally {
    host.remove();
  }
}
