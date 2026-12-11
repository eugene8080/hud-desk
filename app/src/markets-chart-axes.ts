// Shared axis maths for every Markets chart (2026-12-11). Both screens draw these ticks; neither
// screen decides the step on its own. Labels are a nice round step that covers the data, three to
// five of them. The plot shrinks to make room; the labels are not clipped into each other.
import { intlLocale } from './i18n';

const FRACS = [1, 2, 2.5, 5];

export type NiceAxis = { min: number; max: number; step: number; values: number[] };
export type LabelRect = { left: number; top: number; right: number; bottom: number; text: string };
export type XLabel = { text: string; x: number; width: number; height: number; anchor: 'start' | 'middle' | 'end' };

const plain = (text: string) => text.replace(/[\u00a0\u202f\u2009\u2007]/g, ' ').replace(/\u2212/g, '-');

function grouped(value: number, digits: number): string {
  try {
    return plain(new Intl.NumberFormat(intlLocale('en-GB'), {
      minimumFractionDigits: digits, maximumFractionDigits: digits,
    }).format(value));
  } catch {
    return value.toFixed(digits);
  }
}

/** Decimal places a step needs so two neighbouring ticks do not look the same. */
export function axisDecimals(step: number): number {
  if (!(step > 0) || !Number.isFinite(step)) return 0;
  const exp = Math.floor(Math.log10(step) + 1e-9);
  const frac = step / 10 ** exp;
  const extra = Math.abs(frac - Math.round(frac)) > 1e-6 ? 1 : 0;
  return Math.min(6, Math.max(0, -exp) + extra);
}

function snap(value: number, step: number): number {
  const digits = Math.min(8, axisDecimals(step) + 2);
  const n = Number(value.toFixed(digits));
  return Object.is(n, -0) ? 0 : n;
}

/** One tick label. Trailing fraction zeros drop ('10.0' -> '10'); a loss keeps an ASCII minus. */
export function axisNumber(value: number, step: number): string {
  const digits = axisDecimals(step);
  let text = grouped(Math.abs(value), digits);
  if (digits > 0) text = text.replace(/([.,])(\d*?)0+$/, (_m, sep, rest) => (rest ? sep + rest : ''));
  if (!/[1-9]/.test(text)) return '0';
  return value < 0 ? `-${text}` : text;
}

function cover(low: number, high: number, step: number): number[] {
  const first = Math.floor(low / step + 1e-9);
  const last = Math.ceil(high / step - 1e-9);
  const values: number[] = [];
  for (let i = first; i <= last && values.length < 12; i++) values.push(snap(i * step, step));
  return [...new Set(values)].sort((a, b) => a - b);
}

/**
 * Nice ticks covering [low, high]. A flat series (or a single point) is padded by one order of
 * magnitude below the value, so 180 becomes 170 / 180 / 190 rather than three copies of 180.
 * `includeZero` pulls 0 into the range before that pad (bar charts, whose bars grow from zero).
 */
export function niceValueTicks(low: number, high: number, includeZero = false): NiceAxis {
  let a = Number.isFinite(low) ? low : 0;
  let b = Number.isFinite(high) ? high : 0;
  if (a > b) [a, b] = [b, a];
  if (includeZero) { a = Math.min(a, 0); b = Math.max(b, 0); }
  if (a === b) {
    const exp = a === 0 ? -1 : Math.floor(Math.log10(Math.abs(a)));
    const pad = 10 ** (exp - 1);
    a -= pad;
    b += pad;
  }
  const span = b - a;
  const exp = Math.floor(Math.log10(span));
  let best: NiceAxis | null = null;
  let bestRank = { count: Infinity, extension: Infinity, step: 0 };
  for (let e = exp - 2; e <= exp + 1; e++) {
    const mag = 10 ** e;
    for (const frac of FRACS) {
      const step = frac * mag;
      if (!(step > 0)) continue;
      const values = cover(a, b, step);
      if (values.length < 3 || values.length > 5) continue;
      if (values[0] > a + step * 1e-6 || values[values.length - 1] < b - step * 1e-6) continue;
      const extension = (a - values[0]) + (values[values.length - 1] - b);
      const count = Math.abs(values.length - 4);
      const closer = count < bestRank.count - 1e-9
        || (Math.abs(count - bestRank.count) <= 1e-9 && extension < bestRank.extension - 1e-6)
        || (Math.abs(count - bestRank.count) <= 1e-9 && Math.abs(extension - bestRank.extension) <= 1e-6 && step > bestRank.step);
      if (closer) {
        best = { min: values[0], max: values[values.length - 1], step, values };
        bestRank = { count, extension, step };
      }
    }
  }
  if (best) return best;
  const step = 10 ** Math.floor(Math.log10(span / 3));
  const values = cover(a, b, step > 0 ? step : 1).slice(0, 5);
  const safe = values.length >= 2 ? values : [snap(a, 1), snap(b === a ? a + 1 : b, 1)];
  return { min: safe[0], max: safe[safe.length - 1], step: step > 0 ? step : 1, values: safe };
}

/** Price / bar range. `pad` (a fraction of the span) keeps a line off the outer ticks. */
export function seriesExtent(values: number[], pad = 0, includeZero = false): NiceAxis {
  const finite = values.filter(v => Number.isFinite(v));
  if (!finite.length) return niceValueTicks(0, 1, includeZero);
  let low = Math.min(...finite), high = Math.max(...finite);
  if (high !== low && pad > 0) {
    const extra = (high - low) * pad;
    low -= extra;
    high += extra;
  }
  return niceValueTicks(low, high, includeZero);
}

const MINUTE = 60_000;

/**
 * Session open, two or three clock times between, and the close (or the last bar). Interior
 * times sit on a round minute step (3 h, 2 h, 1 h, 30, 15, 5) measured from the Unix epoch, which
 * is a round local time wherever the zone offset is a whole number of those minutes. A short
 * session keeps fewer interior times rather than inventing labels past the bars.
 */
export function intradayTimeTicks(first: number, last: number): number[] {
  if (!Number.isFinite(first)) return [];
  if (!Number.isFinite(last) || last <= first) return [first];
  const interior = (step: number) => {
    const out: number[] = [];
    const start = Math.ceil((first + 1) / step) * step;
    for (let t = start; t < last; t += step) out.push(t);
    return out;
  };
  const steps = [180, 120, 60, 30, 15, 5].map(m => m * MINUTE);
  let pair: number[] | null = null;
  for (const step of steps) {
    const mid = interior(step);
    if (mid.length === 3) return [first, ...mid, last];
    if (mid.length === 2 && !pair) pair = mid;
  }
  if (pair) return [first, ...pair, last];
  let best: number[] | null = null;
  let bestScore = Infinity;
  for (const step of steps) {
    const mid = interior(step);
    if (mid.length < 1 || mid.length > 3) continue;
    const score = Math.abs(mid.length - 2);
    if (score < bestScore) { best = mid; bestScore = score; }
  }
  if (best) return [first, ...best, last];
  const span = last - first;
  const gaps = span >= 4 * MINUTE ? 3 : 2;
  const mid = Array.from({ length: gaps - 1 }, (_, i) => Math.round(first + span * (i + 1) / gaps));
  return [first, ...mid, last];
}

/**
 * First date, UTC month starts between (or evenly spaced dates on short windows), and the last date.
 * Used for multi-month daily charts; `thinLabels` drops colliding interior dates while keeping ends.
 */
export function dailyDateTicks(first: number, last: number): number[] {
  if (!Number.isFinite(first)) return [];
  if (!Number.isFinite(last) || last <= first) return [first];
  const start = new Date(first);
  const months: number[] = [];
  let y = start.getUTCFullYear();
  let m = start.getUTCMonth() + 1;
  if (m > 11) { y++; m = 0; }
  for (let guard = 0; guard < 36; guard++) {
    const ms = Date.UTC(y, m, 1, 12, 0, 0);
    if (ms >= last) break;
    if (ms > first) months.push(ms);
    m++;
    if (m > 11) { y++; m = 0; }
  }
  if (months.length >= 1 && months.length <= 3) return [first, ...months, last];
  if (months.length > 3) {
    const step = Math.ceil(months.length / 3);
    const picked = months.filter((_, i) => i % step === 0).slice(0, 3);
    return [first, ...picked, last];
  }
  const span = last - first;
  const gaps = span >= 14 * 86_400_000 ? 3 : 2;
  const mid = Array.from({ length: gaps - 1 }, (_, i) => Math.round(first + span * (i + 1) / gaps));
  return [first, ...mid, last];
}

/** 'FY24' -> '24', '26Q1' -> 'Q1'. A label that is already short (LTM) stays. */
export function tighterPeriod(label: string): string {
  return label.replace(/^FY(\d{2})/, '$1').replace(/^\d{2}(?=Q[1-4])/, '');
}

export function rectsOverlap(a: LabelRect, b: LabelRect, gap = 0): boolean {
  return a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;
}

export function xRect(item: XLabel, top = 0): LabelRect {
  const left = item.anchor === 'start' ? item.x : item.anchor === 'end' ? item.x - item.width : item.x - item.width / 2;
  return { left, right: left + item.width, top, bottom: top + item.height, text: item.text };
}

export function yRect(text: string, tickY: number, height: number, left: number, width: number, plotTop: number, plotBottom: number): LabelRect {
  let top = Math.round(tickY - height / 2);
  if (top < plotTop) top = plotTop;
  if (top + height > plotBottom) top = Math.max(plotTop, plotBottom - height);
  return { left, top, right: left + width, bottom: top + height, text };
}

/**
 * Drop interior labels until none of the boxes overlap. The first and the last stay while more
 * than two remain; if those two still collide, the later one stays. The returned boxes do not overlap.
 */
export function thinLabels<T>(items: T[], rectOf: (item: T) => LabelRect, gap = 2, mustKeep: (item: T, index: number) => boolean = (_item, index) => index === 0 || index === items.length - 1): T[] {
  const kept = items.map((item, index) => ({ item, index }));
  const hit = () => {
    const boxes = kept.map(k => rectOf(k.item));
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      if (rectsOverlap(boxes[i], boxes[j], gap)) return true;
    }
    return false;
  };
  while (hit() && kept.length > 1) {
    const boxes = kept.map(k => rectOf(k.item));
    let worst = -1;
    let worstHits = -1;
    for (let i = 0; i < kept.length; i++) {
      if (mustKeep(kept[i].item, kept[i].index) && kept.length > 2) continue;
      let hits = 0;
      for (let j = 0; j < boxes.length; j++) if (i !== j && rectsOverlap(boxes[i], boxes[j], gap)) hits++;
      if (hits > worstHits) { worstHits = hits; worst = i; }
    }
    if (worst < 0) break;
    kept.splice(worst, 1);
  }
  return kept.map(k => k.item);
}

/** Period labels under the bars: the page's short name, then a tighter form, then fewer of them. */
export function placePeriodLabels(labels: string[], centers: number[], widthOf: (text: string) => number, height: number, gap = 2): XLabel[] {
  const build = (texts: string[]) => texts.map((text, i) => ({
    text, x: centers[i], width: widthOf(text), height, anchor: 'middle' as const,
  }));
  const full = thinLabels(build(labels), item => xRect(item), gap);
  if (full.length === labels.length) return full;
  const tight = thinLabels(build(labels.map(tighterPeriod)), item => xRect(item), gap);
  return tight.length >= full.length ? tight : full;
}

export type AnrDateTick = { index: number; text: string; major: boolean };

/** Month ticks and year labels along an ANR history series (oldest first). */
export function anrDateTicks(dates: readonly string[], period: '6M' | '1Y' | '2Y' | '5Y'): AnrDateTick[] {
  if (!dates.length) return [];
  const monthLabel = (year: number, month: number) => {
    try {
      return plain(new Intl.DateTimeFormat(intlLocale('en-GB'), { month: 'short', timeZone: 'UTC' })
        .format(Date.UTC(year, month - 1, 15))).replace(/\.$/, '');
    } catch { return String(month); }
  };
  const stepMonths = period === '6M' ? 1 : period === '1Y' ? 2 : period === '2Y' ? 3 : 12;
  const ticks: AnrDateTick[] = [];
  let prevYear = -1, prevMonth = -1;
  for (let i = 0; i < dates.length; i++) {
    const d = dates[i];
    const year = Number(d.slice(0, 4)), month = Number(d.slice(5, 7));
    if (!Number.isInteger(year) || !Number.isInteger(month)) continue;
    const isNewYear = prevYear >= 0 && year !== prevYear;
    const isNewMonth = year !== prevYear || month !== prevMonth;
    prevYear = year;
    prevMonth = month;
    if (!isNewMonth) continue;
    if (isNewYear) {
      ticks.push({ index: i, text: String(year), major: true });
      continue;
    }
    if (period === '5Y') {
      if (i === 0) ticks.push({ index: 0, text: String(year), major: true });
      continue;
    }
    if (i === 0 || ((month - 1) % stepMonths === 0)) {
      ticks.push({ index: i, text: month === 1 ? String(year) : monthLabel(year, month), major: month === 1 });
    }
  }
  return ticks;
}
