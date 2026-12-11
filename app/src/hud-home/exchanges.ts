// Exchange hours for the HUD home's market countdowns (2026-12-11; docs/hud-home/README.md 'Glasses build v1').
//
// The editor's sample maths uses fixed UTC offsets with no daylight saving, holidays or lunch breaks. On the glasses
// the countdowns come from here instead: each exchange's regular session(s) in its OWN time zone (the IANA zone, so
// daylight saving is the zone's), weekends, the HKEX / SSE / TSE lunch breaks, and a holiday table for 2026-2027 for
// the two exchanges the v1 design shows (NYSE and HKEX, with their half days). The other exchanges know weekends
// only (docs say so). Regular sessions only: no pre-market, after-hours or closing auctions.
//
// marketState(now, id) -> { open: true, toClose } while a session runs (minutes to the end of THAT session: HKEX's
// morning session counts to the 12:00 lunch close), else { open: false, toOpen } (minutes to the next session).

export type ExchangeId = 'NYSE' | 'NASDAQ' | 'TSX' | 'LSE' | 'XETRA' | 'EURONEXT' | 'HKEX' | 'SSE' | 'TSE' | 'ASX';
type Session = [open: number, close: number]; // minutes after local midnight
type Exchange = { zone: string; sessions: Session[]; holidays?: ReadonlySet<string>; half?: ReadonlyMap<string, Session[]> };

// NYSE and Nasdaq share the US calendar. 2026: New Year, MLK, Presidents, Good Friday, Memorial, Juneteenth,
// Independence Day observed (3 Jul; 4 Jul is a Saturday), Labor, Thanksgiving, Christmas. 2027: the same holidays
// (Juneteenth observed 18 Jun, Independence observed 5 Jul, Christmas observed 24 Dec). Early closes at 13:00:
// the day after Thanksgiving and Christmas Eve 2026; the day after Thanksgiving 2027.
const US_HOLIDAYS = new Set([
  '2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25',
  '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24',
]);
const US_HALF = new Map<string, Session[]>([
  ['2026-11-27', [[570, 780]]], ['2026-12-24', [[570, 780]]], ['2027-11-26', [[570, 780]]],
]);
// HKEX market holidays (Hong Kong general holidays on weekdays; a Sunday holiday moves to the Monday). 2026: New
// Year, Lunar New Year 17-19 Feb, Good Friday 3 Apr, Easter Monday 6 Apr, the day after Ching Ming 7 Apr (5 Apr is
// a Sunday, 6 Apr already a holiday), Labour Day 1 May, the day after Buddha's Birthday 25 May, Tuen Ng 19 Jun,
// HKSAR Day 1 Jul, National Day 1 Oct, the day after Chung Yeung 19 Oct, Christmas 25 Dec (Boxing Day is a Saturday).
// 2027: New Year, Lunar New Year 8-9 Feb (6 Feb is a Saturday, 7 Feb a Sunday), Good Friday 26 Mar, Easter Monday
// 29 Mar, Ching Ming 5 Apr, Buddha's Birthday 13 May, Tuen Ng 9 Jun, 1 Jul, the day after Mid-Autumn 16 Sep,
// 1 Oct, Chung Yeung 8 Oct, 27 Dec (the first weekday after Christmas). Half days (morning session only): the eves
// of Lunar New Year, Christmas and New Year when they fall on a weekday.
const HK_HOLIDAYS = new Set([
  '2026-01-01', '2026-02-17', '2026-02-18', '2026-02-19', '2026-04-03', '2026-04-06', '2026-04-07', '2026-05-01', '2026-05-25',
  '2026-06-19', '2026-07-01', '2026-10-01', '2026-10-19', '2026-12-25',
  '2027-01-01', '2027-02-08', '2027-02-09', '2027-03-26', '2027-03-29', '2027-04-05', '2027-05-13', '2027-06-09', '2027-07-01',
  '2027-09-16', '2027-10-01', '2027-10-08', '2027-12-27',
]);
const HK_MORNING: Session[] = [[570, 720]];
const HK_HALF = new Map<string, Session[]>([
  ['2026-02-16', HK_MORNING], ['2026-12-24', HK_MORNING], ['2026-12-31', HK_MORNING],
  ['2027-02-05', HK_MORNING], ['2027-12-24', HK_MORNING], ['2027-12-31', HK_MORNING],
]);

export const EXCHANGES: Record<ExchangeId, Exchange> = {
  NYSE: { zone: 'America/New_York', sessions: [[570, 960]], holidays: US_HOLIDAYS, half: US_HALF },
  NASDAQ: { zone: 'America/New_York', sessions: [[570, 960]], holidays: US_HOLIDAYS, half: US_HALF },
  TSX: { zone: 'America/Toronto', sessions: [[570, 960]] },
  LSE: { zone: 'Europe/London', sessions: [[480, 990]] },
  XETRA: { zone: 'Europe/Berlin', sessions: [[540, 1050]] },
  EURONEXT: { zone: 'Europe/Paris', sessions: [[540, 1050]] },
  HKEX: { zone: 'Asia/Hong_Kong', sessions: [[570, 720], [780, 960]], holidays: HK_HOLIDAYS, half: HK_HALF },
  SSE: { zone: 'Asia/Shanghai', sessions: [[570, 690], [780, 900]] },
  TSE: { zone: 'Asia/Tokyo', sessions: [[540, 690], [750, 930]] },
  ASX: { zone: 'Australia/Sydney', sessions: [[600, 960]] },
};
export const isExchange = (id: unknown): id is ExchangeId => typeof id === 'string' && Object.prototype.hasOwnProperty.call(EXCHANGES, id);

// ---- Zone arithmetic (Intl only: the WebView and Node both carry the IANA database) ----
const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(zone: string) {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit' });
    formatters.set(zone, f);
  }
  return f;
}
type Wall = { y: number; mo: number; d: number; h: number; mi: number; s: number };
export function wallClock(ms: number, zone: string): Wall {
  const p: Record<string, number> = {};
  for (const part of formatter(zone).formatToParts(new Date(ms))) if (part.type !== 'literal') p[part.type] = Number(part.value);
  return { y: p.year, mo: p.month, d: p.day, h: p.hour % 24, mi: p.minute, s: p.second };
}
// The zone's offset from UTC at ms, in ms (wall time minus UTC).
const offsetAt = (ms: number, zone: string) => {
  const w = wallClock(ms, zone);
  return Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s) - Math.floor(ms / 1000) * 1000;
};
// The instant a wall time in zone names. Two passes settle a daylight-saving change (an hour that does not exist
// moves forward, as the exchanges' own clocks would).
export function wallToUtc(y: number, mo: number, d: number, minutes: number, zone: string): number {
  const guess = Date.UTC(y, mo - 1, d, 0, minutes);
  let at = guess - offsetAt(guess, zone);
  const again = guess - offsetAt(at, zone);
  if (again !== at) at = again;
  return at;
}
const ymd = (y: number, mo: number, d: number) => `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

// The sessions of one local trading day ([] on a weekend or holiday).
export function sessionsOn(id: ExchangeId, y: number, mo: number, d: number): Session[] {
  const ex = EXCHANGES[id], day = ymd(y, mo, d);
  const weekday = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
  if (weekday === 0 || weekday === 6) return [];
  if (ex.holidays?.has(day)) return [];
  return ex.half?.get(day) ?? ex.sessions;
}

export type MarketState = { open: true; toClose: number } | { open: false; toOpen: number };

// Minutes (rounded up while a countdown runs, so '1M' shows until the minute it opens) to the next change.
export function marketState(now: number, id: ExchangeId): MarketState {
  const ex = EXCHANGES[id];
  const w = wallClock(now, ex.zone);
  // Up to three weeks ahead covers every holiday run in the tables (Lunar New Year plus a weekend is five days).
  for (let ahead = 0; ahead < 21; ahead++) {
    const day = new Date(Date.UTC(w.y, w.mo - 1, w.d + ahead));
    const y = day.getUTCFullYear(), mo = day.getUTCMonth() + 1, d = day.getUTCDate();
    for (const [open, close] of sessionsOn(id, y, mo, d)) {
      const start = wallToUtc(y, mo, d, open, ex.zone), end = wallToUtc(y, mo, d, close, ex.zone);
      if (now >= start && now < end) return { open: true, toClose: Math.ceil((end - now) / 60_000) };
      if (now < start) return { open: false, toOpen: Math.ceil((start - now) / 60_000) };
    }
  }
  return { open: false, toOpen: 21 * 1440 };
}

// The end of the current or the most recent session before now: a quote read after it needs no new read until the
// next session starts (app/src/hud-home/hud-feed.ts). null when none in the last three weeks.
export function lastClose(now: number, id: ExchangeId): number | null {
  const ex = EXCHANGES[id];
  const w = wallClock(now, ex.zone);
  for (let back = 0; back < 21; back++) {
    const day = new Date(Date.UTC(w.y, w.mo - 1, w.d - back));
    const y = day.getUTCFullYear(), mo = day.getUTCMonth() + 1, d = day.getUTCDate();
    const ends = sessionsOn(id, y, mo, d).map(([, close]) => wallToUtc(y, mo, d, close, ex.zone)).filter(end => end <= now);
    if (ends.length) return Math.max(...ends);
  }
  return null;
}
