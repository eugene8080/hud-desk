import type { IntradayView } from './markets-contract';
import { seriesExtent, type NiceAxis } from './markets-chart-axes';

export const MAX_INTRADAY_POINTS = 120;
export function thinIntradayPoints<T>(points: T[]): T[] {
  if (points.length <= MAX_INTRADAY_POINTS) return points;
  // Space samples evenly and retain both ends, including the latest bar.
  return Array.from({ length: MAX_INTRADAY_POINTS }, (_, i) => points[Math.round(i * (points.length - 1) / (MAX_INTRADAY_POINTS - 1))]);
}

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const text = (value: unknown, limit: number) => typeof value === 'string' && value.length <= limit
  ? value.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim() : '';
const utc = (value: unknown) => typeof value === 'string' && /^\d{4}-\d\d-\d\dT.+(?:Z|[+-]\d\d:\d\d)$/.test(value) && Number.isFinite(Date.parse(value))
  ? new Date(value).toISOString() : '';

export function parseIntradayAnswer(answer: unknown): IntradayView {
  const raw = record(record(answer).intraday);
  const symbol = text(raw.symbol, 64), source = text(raw.source, 60), asOf = utc(raw.asOf), session = text(raw.session, 10);
  const intervalMin = raw.intervalMin;
  if (!symbol || !source || !asOf || !/^\d{4}-\d\d-\d\d$/.test(session) ||
      typeof intervalMin !== 'number' || !Number.isInteger(intervalMin) || intervalMin < 1 || intervalMin > 60 || !Array.isArray(raw.points)) {
    throw new Error('bad data');
  }
  const bars = new Map<string, number>();
  for (const item of raw.points) {
    const { t, close } = record(item), time = utc(t);
    if (time && typeof close === 'number' && Number.isFinite(close)) bars.set(time, close);
  }
  const points = thinIntradayPoints([...bars.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([t, close]) => ({ t, close })));
  if (!points.length) throw new Error('no data');
  const view: IntradayView = { symbol, source, asOf, session, live: raw.live === true, intervalMin, points };
  const currency = text(raw.currency, 8), delayNote = text(raw.delayNote, 180);
  if (currency) view.currency = currency;
  if (delayNote) view.delayNote = delayNote;
  for (const key of ['previousClose', 'open', 'high', 'low', 'last'] as const) {
    const value = raw[key];
    if (typeof value === 'number' && Number.isFinite(value)) view[key] = value;
  }
  return view;
}

/** Y ticks for one intraday series, including the previous close, padded so the line is inside the outer ticks. */
export function intradayAxis(view: IntradayView): NiceAxis {
  const values = view.points.map(point => point.close);
  if (view.previousClose !== undefined) values.push(view.previousClose);
  return seriesExtent(values, 0.06);
}

/** Same time and price coordinates on both screens, including uneven time gaps. */
export function intradayPlot(view: IntradayView, left: number, top: number, width: number, height: number) {
  const first = Date.parse(view.points[0].t), last = Date.parse(view.points.at(-1)!.t);
  const axis = intradayAxis(view);
  const span = axis.max - axis.min || 1;
  const yAt = (price: number) => top + ((axis.max - price) / span) * height;
  const xAt = (ms: number) => left + (last === first ? width / 2 : (ms - first) / (last - first) * width);
  const points = view.points.map(point => ({ x: xAt(Date.parse(point.t)), y: yAt(point.close) }));
  return { points, baseline: view.previousClose === undefined ? undefined : yAt(view.previousClose), first, last, axis, yAt, xAt };
}
