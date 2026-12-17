// The HUD home's bridge routes (2026-12-11; docs/hud-home/README.md 'Glasses build v1').
//
// GET /api/hud/agenda?zone=<IANA zone>&count=<1..8>: today's next timed events, read-only, from the same Google
// calendars AI Chat reads (bridge/calendar.mjs upcoming(): the shown calendars, all-day events left out). Only the
// title, start and end leave this route: no location, notes, attendees or calendar names. "Today" is the phone's
// day (the zone it sends; the PC's when the zone is missing or not an IANA zone). Behind the pairing token and the
// private-host gate like the mail and chat routes (server.mjs handlePrivate). A calendar that cannot be read answers
// ok with no events and a short reason, so the HUD dims the list instead of showing an error.
// GET /api/hud/coding-messages: short previews from the Coding list and conversation readers.
// labels=1 includes workspace and session labels so the phone can switch labels without another read.
import { pcZone, validZone, zoneParts } from './calendar.mjs';
import { before } from './mail.mjs';
import { UNAVAILABLE_CONVERSATION } from './reader-text.mjs';
import { stripVTControlCharacters } from 'node:util';

export const HUD_AGENDA_MAX = 8;
const singleLine = (value, max) => String(value ?? '').replace(/[\x00-\x1f\x7f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

const CODING_ROWS = 6, CODING_SESSIONS = 12, CODING_CACHE_MS = 30_000, CODING_READ_MS = 8_000;
const plainText = text => text.replace(/[\x00-\x1f\x7f-\x9f]+/g, ' ').replace(/\s+/g, ' ').trim();
const stripAnsi = text => stripVTControlCharacters(String(text ?? '').replace(
  /(?:\x1b[PX^_]|[\x90\x98\x9e\x9f])[^]*?(?:\x1b\\|\x9c)/g, '',
));
function preview(text, length) {
  const chars = Array.from(text);
  return chars.length <= length ? text : chars.slice(0, length - 1).join('').trimEnd() + '…';
}

// The Coding readers already omit structured tools and format each turn with a role marker.
// Skip reader placeholders and tagged tool blocks that can still appear as literal text.
const HERMES_READER_PROMPT = /^(?:\? |Hold to answer by voice\.$|Answer in Telegram or Hermes Desktop\.$)/;
export function latestCodingMessage(text, source) {
  const lines = stripAnsi(text).split(/\r\n?|\n/);
  const continuation = [];
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (line.startsWith('> ')) {
      const start = line.slice(2);
      if (start.trim() === UNAVAILABLE_CONVERSATION || (source === 'hermes-transcript' && HERMES_READER_PROMPT.test(start))) {
        continuation.length = 0;
        continue;
      }
      const message = [start, ...continuation.reverse()].join('\n')
        .replace(/<(tool_call|tool_use|tool_result|function_call)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, '')
        .replace(/\[Image \d+\]/g, '');
      const cleaned = plainText(message);
      if (cleaned) return preview(cleaned, 280);
      continuation.length = 0;
    } else if (line.startsWith('/ ')) {
      continuation.length = 0;
    } else if (line.startsWith('  ')) {
      continuation.push(line.trim());
    } else if (line.trim()) {
      continuation.length = 0;
    }
  }
  return '';
}

function codingMessages({ listThreads, readHistory }, now) {
  let cached, pending, expiresAt = -Infinity;
  let previous = new Map();
  async function load() {
    const deadline = Date.now() + CODING_READ_MS;
    const rows = await before(listThreads(), deadline);
    if (!rows) throw new Error('coding list unavailable');
    const seen = new Set();
    const sessions = rows.toSorted((a, b) => (b.lastOutputAt || 0) - (a.lastOutputAt || 0)).filter(row => {
      if (seen.has(row.handle)) return false;
      seen.add(row.handle);
      return true;
    }).slice(0, CODING_SESSIONS);
    const items = [], next = new Map();
    const workspaceRows = new Set(), sessionRows = new Set();
    // Retain just the candidates for this refresh. An unchanged session needs no transcript read.
    for (let i = 0; i < sessions.length && Date.now() < deadline; i += 3) {
      const batch = await Promise.all(sessions.slice(i, i + 3).map(async row => {
        const at = row.lastOutputAt;
        const kept = previous.get(row.handle);
        let text = at > 0 && kept?.at === at ? kept.text : undefined;
        if (text === undefined) {
          try {
            const history = await before(readHistory(row.handle), deadline);
            if (!history) return null;
            text = latestCodingMessage(history.text, history.source);
          } catch { return null; }
        }
        next.set(row.handle, { at, text });
        const workspace = [row.worktreeName, row.workspaceName, row.workspaceLabel, row.title, row.agent]
          .map(value => plainText(stripAnsi(value))).find(Boolean);
        const session = plainText(stripAnsi(row.title));
        return text && workspace ? { from: preview(workspace, 24), workspace: preview(workspace, 160),
          ...(session && { session: preview(session, 160) }), text } : null;
      }));
      for (const item of batch.filter(Boolean)) {
        const workspaceKey = JSON.stringify([item.workspace, item.text]);
        const sessionKey = JSON.stringify([item.session || item.workspace, item.text]);
        if (workspaceRows.has(workspaceKey) && sessionRows.has(sessionKey)) continue;
        workspaceRows.add(workspaceKey);
        sessionRows.add(sessionKey);
        items.push(item);
      }
      if (workspaceRows.size >= CODING_ROWS && sessionRows.size >= CODING_ROWS) break;
    }
    previous = next;
    return items;
  }
  return async query => {
    const result = query?.get('live') !== '1' && now() < expiresAt ? cached : await (pending ??= load()
      .then(items => ({ ok: true, items }), () => ({ ok: false, error: 'unavailable' }))
      .then(result => {
        cached = result;
        expiresAt = now() + CODING_CACHE_MS;
        return result;
      }).finally(() => { pending = null; }));
    if (!result.ok || query?.get('labels') === '1') return result;
    const displayed = new Set();
    const items = [];
    for (const { from, text } of result.items) {
      const key = JSON.stringify([from, text]);
      if (displayed.has(key)) continue;
      displayed.add(key);
      items.push({ from, text });
      if (items.length >= CODING_ROWS) break;
    }
    return { ok: true, items };
  };
}

export function createHud({ calendar, coding, now = Date.now, log = console.log } = {}) {
  if (!calendar?.upcoming && !coding) return null;
  const sameDay = (a, b, zone) => {
    const x = zoneParts(a, zone), y = zoneParts(b, zone);
    return x.y === y.y && x.mo === y.mo && x.d === y.d;
  };
  return {
    routes: {
      ...(coding && { 'GET /api/hud/coding-messages': codingMessages(coding, now) }),
      ...(calendar?.upcoming && { 'GET /api/hud/agenda': async (query) => {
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
      } }),
    },
  };
}
