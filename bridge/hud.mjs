// The HUD home's bridge routes (2026-12-11; docs/hud-home/README.md 'Glasses build v1').
//
// GET /api/hud/agenda?zone=<IANA zone>&count=<1..8>: today's next timed events, read-only, from the same Google
// calendars AI Chat reads (bridge/calendar.mjs upcoming(): the shown calendars, all-day events left out). Only the
// title, start and end leave this route: no location, notes, attendees or calendar names. "Today" is the phone's
// day (the zone it sends; the PC's when the zone is missing or not an IANA zone). Behind the pairing token and the
// private-host gate like the mail and chat routes (server.mjs handlePrivate). A calendar that cannot be read answers
// ok with no events and a short reason, so the HUD dims the list instead of showing an error.
import { pcZone, validZone, zoneParts } from './calendar.mjs';

export const HUD_AGENDA_MAX = 8;
const singleLine = (value, max) => String(value ?? '').replace(/[\x00-\x1f\x7f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

export function createHud({ calendar, now = Date.now, log = console.log } = {}) {
  if (!calendar?.upcoming) return null;
  const sameDay = (a, b, zone) => {
    const x = zoneParts(a, zone), y = zoneParts(b, zone);
    return x.y === y.y && x.mo === y.mo && x.d === y.d;
  };
  return {
    routes: {
      'GET /api/hud/agenda': async (query) => {
        const zone = validZone(query.get('zone')) ?? pcZone();
        const asked = Number.parseInt(query.get('count') ?? '4', 10);
        const count = Number.isFinite(asked) ? Math.max(1, Math.min(HUD_AGENDA_MAX, asked)) : 4;
        const at = now();
        try {
          // Ask for more than needed: events after today are dropped below.
          const events = await calendar.upcoming({ zone, at, count: HUD_AGENDA_MAX });
          const today = events.filter(event => Number.isFinite(event.startAt) && sameDay(event.startAt, at, zone)).slice(0, count)
            .map(event => ({ title: singleLine(event.title, 120) || '(no title)', startAt: event.startAt,
              ...(Number.isFinite(event.endAt) && { endAt: event.endAt }) }));
          return { ok: true, zone, events: today };
        } catch (error) {
          // 'calendar not connected' and Google failures: no events, the reason in a word (never a token or address).
          const reason = /not connected/i.test(String(error?.message)) ? 'not-connected' : 'unavailable';
          log(`[hud] agenda ${reason}`);
          return { ok: true, zone, events: [], error: reason };
        }
      },
    },
  };
}
