// The sync of the phone copy (2026-12-07, worker reader-offline; docs/reader.md 'Reading without the PC').
// It runs in the background while the bridge is reachable, never on the glasses' path: every call is awaited one small group
// at a time, and a failed call ends the run (the next run starts again). It only READS from the bridge, except the places
// and bookmarks made while the bridge was away, which it sends first (the newest timestamp wins).
//
// What it saves (the defaults are constants in offline-store.ts):
//  - every News article that is ready in a feed whose mode is 'Ready in advance' (refreshed each run; an article that left
//    the feed stays 7 days, 30 after it was opened);
//  - a document the user opens is saved by the Reader when it opens (offline-link in main.ts), and refreshed here while
//    it is pinned or was used in the last 30 days;
//  - pinned documents ('Keep on phone') are refreshed here and never evicted automatically.
// And it WRITES one more thing (2026-12-19, worker reader-paste): the phone-only copies pasted with no PC (reader-paste.ts)
// go up to the PC library first (uploadPhoneCopies), so the PC has them and the phone copy takes the PC's id.
import type { NewsList, NewsOverview, ReaderBookmark, ReaderDocument, ReaderItem } from './api';
import { isUnreachable, OFFLINE_KEEP_OPENED_DAYS, type OfflineFeed, type OfflineStore } from './offline-store';

// The part of api.reader the sync calls (a test gives a fake).
export type SyncApi = {
  news(): Promise<NewsOverview>;
  newsList(feed: string, page: number, size?: number): Promise<NewsList>;
  doc(id: string): Promise<ReaderDocument>;
  item(id: string): Promise<{ ok: boolean; item: ReaderItem }>;
  position(id: string, position: number, length?: number): Promise<{ ok: boolean }>;
  bookmarks(id: string): Promise<{ ok: boolean; items: ReaderBookmark[] }>;
  changeBookmark(id: string, change: { action: 'add'; offset: number } | { action: 'delete'; bookmark: string }): Promise<{ ok: boolean; items: ReaderBookmark[] }>;
  // POST /api/reader/phone-copy (2026-12-19): a phone-only copy into the PC library. Absent: the sync uploads nothing.
  phoneCopy?(input: PhoneCopyUpload): Promise<PhoneCopyAnswer>;
  // POST /api/reader/upload (2026-11-30): a phone-only PDF goes up as the PDF itself, which the PC converts with its own
  // engines (Marker, OCR). The bridge answers the same bytes with the same document (existing), so a retry is safe.
  upload?(name: string, bytes: Uint8Array): Promise<{ ok: boolean; id: string; existing?: boolean }>;
};

// The upload of one phone-only copy (bridge/reader.mjs addPhoneCopy has the contract). phoneId makes a retry
// idempotent: the bridge answers a phoneId it already took with the same document.
export type PhoneCopyUpload = {
  phoneId: string; kind: 'article' | 'text'; title: string; text: string; url?: string; addedAt: number;
  position: number; opened: boolean; bookmarks: { offset: number }[];
};
// existing: the PC already had this article (same address, or the same text) and kept its own copy; position and
// bookmarks are the PC's after the phone's were merged in.
export type PhoneCopyAnswer = { ok: boolean; id: string; title?: string; existing?: boolean; position: number; bookmarks: ReaderBookmark[] };
export type UploadResult = { uploaded: number; failed: number; unreachable: boolean; unsupported: boolean; error: string };
const phoneId = (id: string) => id.startsWith('phone-');
function base64Bytes(value: string): Uint8Array {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

// Uploads the phone-only copies, oldest first, one at a time. A copy the bridge did not take stays on the phone and is
// tried again next run; an unreachable bridge ends the run; a bridge without the route (before 2026-12-19, 404) ends it
// quietly. Never deletes a phone copy: adoptPhoneCopy moves it to the PC's id.
export async function uploadPhoneCopies(store: OfflineStore, api: Pick<SyncApi, 'phoneCopy' | 'upload'>, cancelled: () => boolean = () => false): Promise<UploadResult> {
  const result: UploadResult = { uploaded: 0, failed: 0, unreachable: false, unsupported: false, error: '' };
  if (!api.phoneCopy) return result;
  for (const info of store.phoneOnly()) {
    if (cancelled()) break;
    const doc = await store.getDoc(info.id);
    if (!doc) continue;
    // A PDF opened on the phone: the PDF itself, so the PC makes its own text (and keeps the file).
    const original = info.file && api.upload ? await store.getFile(info.id) : null;
    if (original && api.upload) {
      let added: { ok: boolean; id: string };
      try { added = await api.upload(info.file!.name, base64Bytes(original)); }
      catch (e) {
        if (isUnreachable(e)) { result.unreachable = true; break; }
        result.failed++;
        result.error ||= (e as Error)?.message || 'error';
        continue;
      }
      if (!added?.ok || typeof added.id !== 'string' || !added.id) { result.failed++; continue; }
      // The PC converts the PDF itself: the phone keeps its text until the sync finds the PC's, and its place and
      // bookmarks follow through the queue.
      if (await store.adoptPhoneCopy(info.id, added.id, { requeue: true })) result.uploaded++;
      continue;
    }
    const upload: PhoneCopyUpload = { phoneId: info.id, kind: info.kind === 'article' ? 'article' : 'text', title: info.title, text: doc.text,
      ...(doc.url && { url: doc.url }), addedAt: info.addedAt, position: info.position, opened: info.opened,
      bookmarks: doc.bookmarks.map(b => ({ offset: b.offset })) };
    let answer: PhoneCopyAnswer;
    try { answer = await api.phoneCopy(upload); }
    catch (e) {
      if (isUnreachable(e)) { result.unreachable = true; break; }
      if (/^not found$/i.test((e as Error)?.message ?? '')) { result.unsupported = true; break; }
      result.failed++;
      result.error ||= (e as Error)?.message || 'error';
      continue;
    }
    if (!answer?.ok || typeof answer.id !== 'string' || !answer.id) { result.failed++; continue; }
    if (await store.adoptPhoneCopy(info.id, answer.id, { position: answer.position, bookmarks: answer.bookmarks ?? [], ...(answer.title && { title: answer.title }) })) result.uploaded++;
  }
  return result;
}

export type SyncOptions = {
  // The bridge has News feeds (capabilities.readerNews is a number).
  news?: boolean;
  // Documents fetched at once ('a few at a time').
  batch?: number;
  // Headlines read from one feed (pages of 20), and documents checked again, per run.
  maxPerFeed?: number;
  maxRefresh?: number;
  // Lets the glasses' events run between groups. The default is a macrotask; a test passes its own.
  yieldNow?: () => Promise<void>;
  now?: () => number;
  // Called after each group, for a progress line.
  progress?: (note: { saved: number; total: number }) => void;
  // True when the run should stop (the connection changed, the user left).
  cancelled?: () => boolean;
};
export type SyncResult = { sent: number; dropped: number; saved: number; refreshed: number; skipped: number; uploaded: number; unreachable: boolean; error: string };

const NEWS_PAGE = 20;
const defaultYield = () => new Promise<void>(resolve => setTimeout(resolve, 0));

class Stop extends Error {}

export async function syncOffline(store: OfflineStore, api: SyncApi, options: SyncOptions = {}): Promise<SyncResult> {
  const batch = Math.max(1, options.batch ?? 3);
  const maxPerFeed = options.maxPerFeed ?? 40;
  const maxRefresh = options.maxRefresh ?? 20;
  const pause = options.yieldNow ?? defaultYield;
  const now = options.now ?? Date.now;
  const result: SyncResult = { sent: 0, dropped: 0, saved: 0, refreshed: 0, skipped: 0, uploaded: 0, unreachable: false, error: '' };
  const cancelled = () => options.cancelled?.() === true;
  // A call that fails: unreachable ends the run quietly; another error is noted and the run goes on with the next document.
  const guard = async <T>(fn: () => Promise<T>): Promise<T | undefined> => {
    if (cancelled()) throw new Stop();
    try { return await fn(); }
    catch (e) {
      if (isUnreachable(e)) { result.unreachable = true; throw new Stop(); }
      result.error ||= (e as Error)?.message || 'error';
      return undefined;
    }
  };

  try {
    // 0. Copies pasted on the phone with no PC (2026-12-19): up to the PC library first. Their places and bookmarks go
    //    with them, so the queue below never sends a 'phone-' id.
    if (cancelled()) throw new Stop();
    const up = await uploadPhoneCopies(store, api, cancelled);
    result.uploaded = up.uploaded;
    if (up.unreachable) { result.unreachable = true; throw new Stop(); }
    if (up.error) result.error ||= up.error;

    // 1. Places and bookmarks made while the bridge was away.
    const queue = store.pendingQueue();
    for (const [id, q] of Object.entries(queue.positions)) {
      if (phoneId(id)) continue;
      const answer = await guard(() => api.item(id).then(r => ({ item: r.item }), (e: Error) => /not found|unknown/i.test(e.message) ? { gone: true as const } : Promise.reject(e)));
      if (!answer) continue;
      if ('gone' in answer) { await store.dropPosition(id, q.position); result.dropped++; continue; }
      // Newest wins: a place the bridge saved after this one (the document was read elsewhere since) is kept. Only a library
      // document carries a time (openedAt); the others have none, so the phone's place is sent.
      if (answer.item.openedAt !== undefined && answer.item.openedAt > q.at) { await store.dropPosition(id, q.position, answer.item.position); result.dropped++; continue; }
      const sent = await guard(() => api.position(id, q.position, q.length));
      if (sent?.ok) { await store.ackPosition(id, q.position); result.sent++; }
    }
    for (const entry of [...queue.bookmarks].sort((a, b) => a.at - b.at)) {
      if (phoneId(entry.id)) continue;
      const sent = await guard(() => api.changeBookmark(entry.id, entry.change.action === 'add'
        ? { action: 'add', offset: entry.change.offset } : { action: 'delete', bookmark: entry.change.bookmark }).catch((e: Error) =>
        /not found|unknown/i.test(e.message) ? { ok: true, items: null } : Promise.reject(e)));
      if (!sent?.ok) continue;
      await store.ackBookmark(entry);
      // The answer is the bridge's list, with its own ids: it replaces the stored one unless more changes wait for this document.
      if (sent.items && !store.pendingQueue().bookmarks.some(q => q.id === entry.id)) await store.setBookmarks(entry.id, sent.items);
      result.sent++;
    }

    // 2. News ready in advance.
    if (options.news) await syncNews();

    // 3. Documents the user opened or pinned: the bridge may have a better text, or a place read elsewhere.
    await refreshUsed();

    await store.expire();
    await store.setSync(now(), result.error);
  } catch (e) {
    if (!(e instanceof Stop)) {
      result.error = (e as Error)?.message || 'error';
      await store.setSync(null, result.error).catch(() => undefined);
    }
  }
  return result;

  async function syncNews() {
    const overview = await guard(() => api.news());
    if (!overview) return;
    const saved = store.feeds();
    const feeds: OfflineFeed[] = [];
    const inFeed = new Set<string>();
    const wanted: { feed: { id: string; name: string }; headline: { key: string; title: string; publishedAt?: number; id: string } }[] = [];
    for (const feed of overview.feeds) {
      const before = saved.find(f => f.id === feed.id);
      const details = { id: feed.id, name: feed.name, access: feed.access, allowance: feed.allowance, meter: feed.meter, teaserPaused: feed.teaserPaused };
      // 'When I open it' feeds fetch nothing in the background: they keep the articles that were opened.
      if (feed.preloadMode === 'open' || feed.access === 'metered') {
        const headlines = (before?.headlines ?? []).filter(h => store.has(h.id));
        feeds.push({ ...details, refreshedAt: before?.refreshedAt ?? 0, headlines });
        continue;
      }
      const ready: { key: string; title: string; publishedAt?: number; id: string }[] = [];
      for (let page = 0; ready.length < maxPerFeed; page++) {
        const list = await guard(() => api.newsList(feed.id, page, NEWS_PAGE));
        if (!list) break;
        for (const h of list.items) if (h.state === 'ready' && h.id) ready.push({ key: h.key, title: h.title, ...(h.publishedAt !== undefined && { publishedAt: h.publishedAt }), id: h.id });
        if (!list.hasMore || !list.items.length) break;
      }
      for (const h of ready.slice(0, maxPerFeed)) { inFeed.add(h.id); wanted.push({ feed: { id: feed.id, name: feed.name }, headline: h }); }
      feeds.push({ ...details, refreshedAt: feed.refreshedAt, headlines: ready.slice(0, maxPerFeed) });
    }
    // A few at a time. The batch's own articles are never evicted to make room for each other: when the phone copy is full of
    // pinned documents and this feed's articles, the rest are skipped (Settings says the copy is over its limit).
    const missing = wanted.filter(w => !store.has(w.headline.id));
    const keep = [...inFeed];
    let done = 0, full = false;
    for (let i = 0; i < missing.length && !full; i += batch) {
      await Promise.all(missing.slice(i, i + batch).map(async ({ feed, headline }) => {
        const doc = await guard(() => api.doc(headline.id));
        const item = doc && await guard(() => api.item(headline.id).then(r => r.item));
        if (!doc || !item) { result.skipped++; return; }
        const saved = await store.saveDoc({ item, doc, sourceLabel: feed.name, newsFeed: feed.id, inFeed: true, keep });
        if (saved === 'saved') result.saved++;
        else { result.skipped++; if (saved === 'too-large') full = true; }
      }));
      done += Math.min(batch, missing.length - i);
      options.progress?.({ saved: done, total: missing.length });
      await pause();
    }
    if (full) result.skipped += Math.max(0, missing.length - done);
    // The snapshot lists only what is on the phone.
    if (cancelled()) throw new Stop();
    await store.setFeeds(feeds.map(f => ({ ...f, headlines: f.headlines.filter(h => store.has(h.id)) })), inFeed);
  }

  async function refreshUsed() {
    const since = now() - OFFLINE_KEEP_OPENED_DAYS * 86_400_000;
    const candidates = store.list().filter(i => !i.inFeed && !i.phone && (i.pinned || i.usedAt >= since)).sort((a, b) => b.usedAt - a.usedAt).slice(0, maxRefresh);
    for (const info of candidates) {
      if (cancelled()) throw new Stop();
      const answer = await guard(() => api.item(info.id).then(r => r.item, (e: Error) => /not found|unknown/i.test(e.message) ? null : Promise.reject(e)));
      if (!answer) continue;
      const queued = store.pendingQueue();
      // A text the bridge has made better since (a library PDF's Marker pass) or changed: fetched again.
      if (answer.status === 'ready' && (answer.length !== info.length || answer.engine !== info.engine || answer.title !== info.title)) {
        const doc = await guard(() => api.doc(info.id));
        if (doc) {
          const saved = await store.saveDoc({ item: answer, doc, pinned: info.pinned });
          if (saved === 'saved') result.refreshed++;
        }
      } else if (answer.opened && !queued.positions[info.id] && answer.position !== info.position) {
        await store.recordPosition(info.id, answer.position, undefined, true);
      }
      if (!queued.bookmarks.some(q => q.id === info.id)) {
        const marks = await guard(() => api.bookmarks(info.id));
        if (marks?.ok) await store.setBookmarks(info.id, marks.items);
      }
      await pause();
    }
  }
}
