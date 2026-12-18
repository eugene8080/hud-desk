// Ask AI from a page (2026-12-18, Eugene: Ask AI in the module main-page menus and on a Markets company page). The
// context is what the page shows, as plain text, sent with the new chat (bridge/ai-chat.mjs item kind 'page' keeps it
// as the chat's source; a phone OpenRouter chat keeps it as its source text). Bounded and private-safe like the other
// Ask AI sources: names, subjects, titles and the short previews the list already shows, never mail bodies or message
// histories the page does not show; email addresses are reduced to the part before '@'; control characters go; each
// row and the whole text are capped.
//
// Pure functions (no app state), so tests can run them directly (tests/ask-ai.test.mjs).
import type { AiItem } from './api';

// The page ids the bridge accepts (bridge/ai-chat.mjs PAGE_ID).
export type AskAiPageId = 'messaging' | 'email' | 'reader' | 'coding' | 'hud' | `markets:${string}`;
// A page's Ask AI source: the chat's item, its title (the AI Chat row) and the page text.
export type AskAiPage = { item: Extract<AiItem, { kind: 'page' }>; title: string; text: string };

// Caps (characters). The whole text stays far under the bridge's PAGE_TEXT_MAX (24,000) and the phone's 48,000.
export const PAGE_CONTEXT_MAX = 12_000;
export const PAGE_ROW_MAX = 300;
export const PAGE_ROWS_MAX = 40;

// One line of page text: no control or format characters, one space between words, addresses shortened, capped.
export function pageLine(value: unknown, max = PAGE_ROW_MAX): string {
  const text = String(value ?? '')
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
    // name@example.com -> name (the list shows names; a full address adds nothing for the question).
    .replace(/\b([\p{L}\p{N}._%+-]+)@[\p{L}\p{N}.-]+\.[\p{L}]{2,}\b/gu, '$1')
    .replace(/\s+/g, ' ').trim();
  return text.length > max ? text.slice(0, max - 1).trimEnd() + '…' : text;
}

// Joins a heading and rows, dropping empty rows, at most PAGE_ROWS_MAX rows and PAGE_CONTEXT_MAX characters. A row
// that does not fit is left out whole and the text says how many were left out.
export function pageText(heading: string, rows: readonly string[], notes: readonly string[] = [], maxRows = PAGE_ROWS_MAX): string {
  // A row with nothing after its '- ' bullet is dropped.
  const lines = rows.map(row => row.trim()).filter(line => line && line !== '-');
  const kept: string[] = [];
  let size = heading.length + 1;
  for (const line of lines.slice(0, maxRows)) {
    if (size + line.length + 1 > PAGE_CONTEXT_MAX - 80) break;
    kept.push(line);
    size += line.length + 1;
  }
  const omitted = lines.length - kept.length;
  return [heading, ...kept, ...(omitted > 0 ? [`(${omitted} more rows not included)`] : []), ...notes.filter(Boolean)].join('\n');
}

const stamp = (at: number | undefined) => typeof at === 'number' && Number.isFinite(at) && at > 0 ? new Date(at).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : '';
const field = (label: string, value: unknown) => {
  const text = pageLine(value);
  return text ? `${label}: ${text}` : '';
};
const joined = (parts: unknown[]) => parts.map(part => typeof part === 'string' ? part : '').filter(Boolean).join(' · ');

// Messaging list: each chat row with its network, time, unread count and the preview the list holds (when the bridge
// sent one). Unread chats first, as the question is usually about them.
export type MessagingRow = { title: string; network?: string; date?: number; unread?: boolean; unreadCount?: number; last?: string };
export function messagingPage(rows: readonly MessagingRow[], filter = ''): AskAiPage {
  const ordered = [...rows.filter(row => row.unread), ...rows.filter(row => !row.unread)];
  return { item: { kind: 'page', id: 'messaging' }, title: 'Messaging',
    text: pageText(`Messaging chat list as shown on the glasses${filter ? ` (filter: ${pageLine(filter, 80)})` : ''}:`,
      ordered.map(row => '- ' + joined([pageLine(row.title, 80),
        row.network && pageLine(row.network, 40), stamp(row.date),
        row.unread ? (row.unreadCount ? `${row.unreadCount} unread` : 'unread') : 'read',
        row.last && `last: ${pageLine(row.last, 200)}`]))) };
}

// Email inbox page: sender, subject, date, unread, message count; no bodies.
export type MailRow = { from: string; subject: string; date?: number; unread?: boolean; count?: number; hasPdf?: boolean };
export function mailPage(rows: readonly MailRow[], mailbox = ''): AskAiPage {
  return { item: { kind: 'page', id: 'email' }, title: 'Email',
    text: pageText(`Email list as shown on the glasses${mailbox ? ` (mailbox: ${pageLine(mailbox, 60)})` : ''}:`,
      rows.map(row => '- ' + joined([field('From', pageLine(row.from, 80)), field('Subject', pageLine(row.subject, 160)),
        stamp(row.date), row.unread ? 'unread' : 'read', (row.count ?? 1) > 1 ? `${row.count} messages` : '',
        row.hasPdf ? 'PDF attached' : '']))) };
}

// Reader list: document titles with their kind, source and reading progress.
export type ReaderRow = { title: string; kind?: string; source?: string; addedAt?: number; opened?: boolean; progress?: number };
export function readerPage(rows: readonly ReaderRow[], tab = ''): AskAiPage {
  return { item: { kind: 'page', id: 'reader' }, title: 'Reader',
    text: pageText(`Reader document list as shown on the glasses${tab ? ` (tab: ${pageLine(tab, 40)})` : ''}:`,
      rows.map(row => '- ' + joined([pageLine(row.title, 200), row.kind && pageLine(row.kind, 20), row.source && pageLine(row.source, 20),
        stamp(row.addedAt), row.opened === false ? 'not opened' : '',
        typeof row.progress === 'number' && row.progress > 0 ? `${Math.round(Math.min(1, row.progress) * 100)}% read` : '']))) };
}

// Coding list: each agent session's title, agent, model, state and whether it has unread output.
export type CodingRow = { title: string; agent?: string; model?: string; state?: string; unread?: boolean; workspace?: string; activityAt?: number };
export function codingPage(rows: readonly CodingRow[]): AskAiPage {
  return { item: { kind: 'page', id: 'coding' }, title: 'Coding',
    text: pageText('Coding agent sessions as shown on the glasses:',
      rows.map(row => '- ' + joined([pageLine(row.title, 160), row.agent && pageLine(row.agent, 30), row.model && pageLine(row.model, 40),
        row.workspace && pageLine(row.workspace, 60), row.state === 'busy' ? 'working' : row.state === 'idle' ? 'idle' : '',
        row.unread ? 'new output' : '', stamp(row.activityAt)]))) };
}

// The HUD home's data as lines (its tiles' sources): quotes, unread messages, coding replies, mail count, agenda,
// coding states and weather. Typed loosely so this module needs no HUD import.
export type HudSnapshot = {
  now?: number; quotes?: Record<string, { price?: number; changePct?: number } | undefined>;
  messages?: readonly { from: string; text: string }[]; unread?: number; mailUnread?: number;
  codingMessages?: readonly { from: string; text: string; workspace?: string }[];
  agenda?: readonly { title: string; startAt: number; endAt?: number }[];
  coding?: readonly { state: string; ws: string; text: string }[];
  weather?: { temp?: number; unit?: string; cond?: string } | null;
};
export function hudInputLines(hud: HudSnapshot): string[] {
  const lines: string[] = [];
  if (hud.now) lines.push(`Time: ${stamp(hud.now)}`);
  for (const [symbol, quote] of Object.entries(hud.quotes ?? {})) {
    if (typeof quote?.price !== 'number') continue;
    lines.push(`Quote ${pageLine(symbol, 20)}: ${quote.price}` + (typeof quote.changePct === 'number' ? ` (${quote.changePct.toFixed(2)}%)` : ''));
  }
  if (typeof hud.unread === 'number') lines.push(`Unread chats: ${hud.unread}`);
  for (const message of hud.messages ?? []) lines.push(`Message from ${pageLine(message.from, 60)}: ${pageLine(message.text, 200)}`);
  if (typeof hud.mailUnread === 'number') lines.push(`Unread email: ${hud.mailUnread}`);
  for (const message of hud.codingMessages ?? []) {
    lines.push(`Coding reply ${message.workspace ? `(${pageLine(message.workspace, 40)}) ` : ''}from ${pageLine(message.from, 40)}: ${pageLine(message.text, 200)}`);
  }
  for (const event of hud.agenda ?? []) lines.push(`Event: ${stamp(event.startAt)} ${pageLine(event.title, 120)}`);
  for (const session of hud.coding ?? []) lines.push(`Coding ${pageLine(session.state, 12)}: ${pageLine(session.ws, 40)} ${pageLine(session.text, 120)}`);
  if (hud.weather && typeof hud.weather.temp === 'number') {
    lines.push(`Weather: ${hud.weather.temp}°${(hud.weather.unit ?? 'c').toUpperCase()}${hud.weather.cond ? ' ' + hud.weather.cond : ''}`);
  }
  return lines;
}
// HUD home: the lines its tiles show (clock, counts, headlines), one per row.
export function hudPage(lines: readonly string[]): AskAiPage {
  return { item: { kind: 'page', id: 'hud' }, title: 'HUD',
    text: pageText('HUD home as shown on the glasses:', lines.map(line => '- ' + pageLine(line))) };
}

// Markets company page (Eugene, 2026-12-18: "on an opened stock (company) page, add Ask AI with that company's loaded
// data as context ... so the user can ask about the financials"). sections: label -> rows of 'name: value' as the page
// loaded them (quote, valuation, multiples, EPS, fiscal years, segments); whatever is missing is left out. The symbol
// is the chat's item, so a later Ask AI on the same company offers its earlier chats.
export type CompanySection = { label: string; rows: readonly string[] };

// The company page's own pages (markets-company.ts CompanyPage) as sections: the overview facts and valuation and
// forward tables, every table (quarters, fiscal years) row by row, each chart's values (EPS, EBIT, revenue and EBIT by
// segment), the analyst summary and brokers, the quote lines, and the last close of a price series. Exactly what the
// glasses page loaded; nothing is fetched for it.
type Cells = { cells: readonly { text: string }[]; estimate?: boolean };
type Table = { title: string; columns: readonly { label: string }[]; rows: readonly Cells[] };
export type CompanyPageLike =
  | { kind: 'overview'; title: string; facts: readonly string[]; valuation: Table | null; forward: Table | null }
  | { kind: 'table'; table: Table }
  | { kind: 'chart'; chart: { kind: 'bars'; title: string; points: readonly { label: string; text: string; kind: string }[] }
      | { kind: 'stack'; title: string; periods: readonly string[]; series: readonly { name: string; values: readonly (number | null)[] }[]; totalText: readonly string[] } }
  | { kind: 'anr'; title: string; summary: Record<string, unknown> }
  | { kind: 'analysts'; title: string; brokers: readonly { firm: string; analyst?: string; rating?: string; target?: number; date?: string }[]; totalBrokers: number; currency?: string; asOf: string }
  | { kind: 'intraday' | 'daily'; series: { points?: readonly { close?: number; time?: string }[]; currency?: string; asOf?: string } }
  | { kind: 'quote'; lines: readonly string[] };
const tableRows = (table: Table) => [
  table.columns.map(column => column.label).join(' | '),
  ...table.rows.map(row => row.cells.map(cell => cell.text).join(' | ') + (row.estimate ? ' (estimate)' : '')),
];
export function companySections(pages: readonly CompanyPageLike[]): CompanySection[] {
  const sections: CompanySection[] = [];
  for (const page of pages) {
    switch (page.kind) {
      case 'overview':
        sections.push({ label: page.title || 'Overview', rows: [...page.facts] });
        if (page.valuation) sections.push({ label: page.valuation.title || 'Valuation', rows: tableRows(page.valuation) });
        if (page.forward) sections.push({ label: page.forward.title || 'Forward', rows: tableRows(page.forward) });
        break;
      case 'table': sections.push({ label: page.table.title, rows: tableRows(page.table) }); break;
      case 'chart': {
        const chart = page.chart;
        if (chart.kind === 'bars') sections.push({ label: chart.title, rows: chart.points.map(point => `${point.label}: ${point.text}${point.kind === 'estimate' ? ' (estimate)' : point.kind === 'ltm' ? ' (LTM)' : ''}`) });
        else sections.push({ label: chart.title, rows: [
          ...chart.series.map(series => `${series.name}: ` + chart.periods.map((period, i) => `${period} ${series.values[i] ?? '-'}`).join(', ')),
          'Total: ' + chart.periods.map((period, i) => `${period} ${chart.totalText[i] ?? '-'}`).join(', '),
        ] });
        break;
      }
      case 'anr': {
        const rows = Object.entries(page.summary)
          .filter(([, value]) => typeof value === 'number' || typeof value === 'string')
          .map(([key, value]) => `${key}: ${value}`);
        sections.push({ label: page.title || 'Analyst ratings', rows });
        break;
      }
      case 'analysts':
        sections.push({ label: `${page.title} (${page.totalBrokers} brokers, as of ${page.asOf})`, rows: page.brokers.map(broker =>
          [broker.firm, broker.analyst, broker.rating, typeof broker.target === 'number' ? `target ${broker.target}${page.currency ? ' ' + page.currency : ''}` : '', broker.date]
            .filter(Boolean).join(' · ')) });
        break;
      case 'intraday': case 'daily': {
        const last = [...(page.series.points ?? [])].reverse().find(point => typeof point.close === 'number');
        if (last) sections.push({ label: page.kind === 'intraday' ? 'Today' : 'Daily prices', rows: [`Last close: ${last.close}${page.series.currency ? ' ' + page.series.currency : ''}${last.time ? ' at ' + last.time : page.series.asOf ? ' as of ' + page.series.asOf : ''}`] });
        break;
      }
      case 'quote': sections.push({ label: 'Quote', rows: [...page.lines] }); break;
    }
  }
  return sections;
}
export function companyPage(symbol: string, name: string, sections: readonly CompanySection[], notes: readonly string[] = []): AskAiPage {
  // 'FBKM US' -> 'FBKM-US': a space becomes '-', other characters the bridge id refuses go.
  const clean = pageLine(symbol, 32).replace(/\s+/g, '-').replace(/[^A-Za-z0-9.^=:_-]/g, '').slice(0, 32) || 'symbol';
  const title = joined([clean, pageLine(name, 80)]);
  const rows = sections.flatMap(section => {
    const body = section.rows.map(row => pageLine(row, 200)).filter(Boolean);
    return body.length ? [`[${pageLine(section.label, 60)}]`, ...body] : [];
  });
  return { item: { kind: 'page', id: 'markets:' + clean }, title,
    text: pageText(`Company page on the glasses: ${title}. Figures as loaded by the app; units as labelled.`, rows, notes, 160) };
}
