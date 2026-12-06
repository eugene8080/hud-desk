// HUD Desk Reader: library folders, browsed and opened on demand (2026-12-05).
// Eugene: "can the even app have an option to add a folder on the PC or in a cloud location such as onedrive Dropbox,
// Google drive, where users store all of their reading material. and instead of loading all these documents you can
// just navigate around this directory before selecting the PDF or document you want to read."
//
// The Reader folder (bridge/reader-folder.mjs) IMPORTS every supported file under it, converted up front: right for a
// small inbox, wrong for a library of hundreds of books. A library folder is different:
// - It is only listed: GET /api/reader/browse reads one folder's names and their lstat (size, modified time), never a
//   file's contents, and never follows a symbolic link or a Windows junction.
// - A document is made when the user opens a file (POST /api/reader/open): source 'library', the root's id and the
//   file's path relative to it. Opening it again reuses that document while the file's size and modified time are
//   unchanged; a changed file is converted again in place (convert() keeps the reading place in proportion).
// - A PDF opens on its text layer first (seconds). When the 'PDF conversion' setting names a better engine (Marker
//   for 'local'; Claude or Codex for 'claude' / 'codex' on a document opened after that choice), it runs in the
//   background and replaces the text when done; the document stays readable meanwhile (status 'ready', `upgrading`).
// - An online-only file of a sync client (OneDrive, Dropbox, Google Drive) downloads when it is read: the document
//   shows `downloading` (the client's name) while the read waits, retried with growing pauses up to 10 minutes.
// - Read-only: the bridge never writes, renames or deletes anything in a library folder. Delete on such a document
//   removes only the library's copy (bridge/reader.mjs: only a 'folder' document's file goes to the Recycle Bin).
// - The roots are kept in the Reader's settings.json (`library`), with the folder checks of the Reader folder
//   (validateReaderFolder: no system, program, profile, AppData, dot or repo folders, no drive or volume root, no
//   path through a link or junction), stored as their real path.
// Logs carry root ids, document ids, kinds, counts and times; never a path, a folder or file name, or a label.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import * as fs from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, isAbsolute, join, relative, sep } from 'node:path';
import { decodeText } from './reader-markdown.mjs';
import { availableReaderRoot, desktopFolder, documentsFolder, inside, kindOf, MAX_FILE_BYTES, readFolderFile, regQuery } from './reader-folder.mjs';
import { FolderError } from './reader-folder-settings.mjs';

// At most this many library folders (the phone's list and the glasses' first browse page stay short).
export const MAX_LIBRARY_ROOTS = 20;
// Per browse request, never for the whole tree: the names examined in one folder (a larger folder answers the first
// ones, `truncated: true`), and the folder steps a relative path may have.
export const MAX_BROWSE_ENTRIES = 2000;
export const MAX_BROWSE_DEPTH = 32;
const MAX_REL_CHARS = 4096;
// A browse page: as the Reader list (8), 1..40 with ?size=.
export const BROWSE_PAGE_SIZE = 8;
// A folder's listing is kept this long for the next pages of the same folder; page 0 always reads it again.
export const BROWSE_CACHE_MS = 15_000;
const BROWSE_CACHE_KEYS = 16;
// lstat calls in flight while a folder is listed (a network or cloud folder answers each one slowly).
const STAT_BATCH = 16;
// POST /api/reader/open waits this long for the first text, so a text file or a short PDF opens at once; a longer
// conversion (or a download) answers 'converting' and the app waits on GET /api/reader/item.
export const OPEN_WAIT_MS = 2500;
// An online-only file: after this long without the bytes the document says `downloading`.
export const DOWNLOAD_NOTICE_MS = 1500;
// One read is waited for up to this long before it counts as a failed attempt (the read itself goes on: the next
// attempt joins it instead of starting a second one).
export const DOWNLOAD_ATTEMPT_MS = 60_000;
// The pauses between attempts (then the last one again) and the whole wait: 'file not downloaded' after it.
export const DOWNLOAD_RETRY_MS = Object.freeze([15_000, 30_000, 60_000, 120_000]);
export const DOWNLOAD_LIMIT_MS = 10 * 60_000;
// Library reads at the same time. A read of an online-only file holds one of Node's file threads until the sync
// client delivers it; two leave room for the others (Node has four).
const READ_SLOTS = 2;
// A file this size or larger with no space allocated on disk is a sync client's online-only placeholder (Windows:
// AllocationSize 0, which libuv reports as `blocks`; macOS: a dataless file). Smaller files can sit inside the NTFS
// file record (1 KB) with no allocation of their own, so they are never flagged.
export const ONLINE_ONLY_MIN_BYTES = 1024;
// Suggestions are found again after this long (the Google Drive check starts PowerShell on Windows).
const SUGGESTIONS_MS = 5 * 60_000;
const VOLUME_TIMEOUT_MS = 8000;
const ID = /^[0-9a-f]{16}$/;
const CLOUD = new Set(['claude', 'codex']);
export const CLIENTS = Object.freeze({ onedrive: 'OneDrive', dropbox: 'Dropbox', gdrive: 'Google Drive' });

// A label typed on the phone: one line, no control characters, at most 60 characters.
export const cleanLabel = value => String(value ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

// settings.json `library`: [{ id, label, path, addedAt, client? }] (client: the sync client found when it was added,
// 'onedrive' | 'dropbox' | 'gdrive'). Anything of another shape is left out (the rest stays).
export function readLibraryRoots(value) {
  if (!Array.isArray(value)) return [];
  const roots = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object' || !ID.test(entry.id) || roots.some(root => root.id === entry.id)) continue;
    if (typeof entry.path !== 'string' || !isAbsolute(entry.path) || entry.path.length > MAX_REL_CHARS) continue;
    const label = cleanLabel(entry.label) || basename(entry.path) || entry.path;
    roots.push({ id: entry.id, label, path: entry.path, addedAt: Number.isSafeInteger(entry.addedAt) && entry.addedAt >= 0 ? entry.addedAt : 0,
      ...(Object.hasOwn(CLIENTS, entry.client) && { client: entry.client }) });
    if (roots.length >= MAX_LIBRARY_ROOTS) break;
  }
  return roots;
}

// A path below a library root as the app sends it: '' (the root itself), else names joined with '/'. Each name is a
// plain name: not empty, '.' or '..', no '\' (or ':*?"<>|' on Windows), no control character, not hidden ('.name')
// and not an Office lock file ('~$name'), which a listing never shows either. null when it is not such a path.
export function libraryRel(value, platform = process.platform) {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string' || value.length > MAX_REL_CHARS) return null;
  const parts = value.split('/');
  if (parts.length > MAX_BROWSE_DEPTH) return null;
  for (const part of parts) {
    if (!part || part === '.' || part === '..' || part.length > 255 || /[\u0000-\u001f\u007f]/.test(part)) return null;
    if (part.startsWith('.') || part.startsWith('~$') || part.includes('\\')) return null;
    if (platform === 'win32' && (/[:*?"<>|]/.test(part) || /[ .]$/.test(part))) return null;
  }
  return parts.join('/');
}

// Is a file a sync client's online-only placeholder, by what lstat says without reading it (see ONLINE_ONLY_MIN_BYTES)?
// Linux has no such placeholders; there and for anything unexpected: false (the read then simply waits).
export function isOnlineOnly(info, platform = process.platform) {
  if (platform !== 'win32' && platform !== 'darwin') return false;
  return !!info && info.isFile?.() === true && Number.isFinite(info.size) && info.size >= ONLINE_ONLY_MIN_BYTES && info.blocks === 0;
}

// Names a listing leaves out: hidden ('.name'), Office lock files ('~$name'), and Windows' own folders on a drive.
const skipped = name => name.startsWith('.') || name.startsWith('~$') || /^(?:\$recycle\.bin|system volume information|desktop\.ini|thumbs\.db)$/i.test(name);

// ---- Sync clients on this PC --------------------------------------------------------------------------------------

// The drives of this PC that are ready and not network drives: [{ root: 'G:\\', label, format }]. Windows PowerShell
// (System32's, never from PATH) runs a fixed script with no input; DriveInfo reads each drive's label without listing
// it. A network drive is left out (Google Drive for desktop mounts a fixed drive; a network one can be slow).
export function windowsVolumes({ spawnFn = spawn, env = process.env, timeoutMs = VOLUME_TIMEOUT_MS } = {}) {
  const shell = join(env.SystemRoot || env.SYSTEMROOT || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const script = [
    "$ErrorActionPreference = 'SilentlyContinue'",
    '[Console]::OutputEncoding = [Text.Encoding]::UTF8',
    "[IO.DriveInfo]::GetDrives() | Where-Object { $_.DriveType -eq 'Fixed' -or $_.DriveType -eq 'Removable' } | ForEach-Object {",
    "  if ($_.IsReady) { [Console]::Out.WriteLine($_.Name + '|' + $_.DriveFormat + '|' + $_.VolumeLabel) }",
    '}',
  ].join('\n');
  const args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')];
  return new Promise(resolve => {
    let child;
    try { child = spawnFn(shell, args, { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }); }
    catch { resolve([]); return; }
    let out = '';
    let done = false;
    const finish = value => { if (!done) { done = true; clearTimeout(timer); resolve(value); } };
    const timer = setTimeout(() => { try { child.kill(); } catch {} finish([]); }, timeoutMs);
    child.stdout?.on('data', chunk => { if (out.length < 64 * 1024) out += chunk; });
    child.on('error', () => finish([]));
    child.on('close', () => finish(parseVolumes(out)));
  });
}

// 'G:\|FAT32|someone@example.com - Google...' lines -> [{ root, format, label }].
export function parseVolumes(text) {
  return String(text).split(/\r?\n/).map(line => /^([A-Za-z]:\\)\|([^|]*)\|(.*)$/.exec(line.trim()))
    .filter(Boolean).map(([, root, format, label]) => ({ root: root.toUpperCase(), format, label }));
}

const isFolder = (io, path) => io.lstat(path).then(info => info.isDirectory() && !info.isSymbolicLink(), () => false);

// The sync clients' folders on this PC: [{ client: 'onedrive'|'dropbox'|'gdrive', path, name }]. How each is found
// (docs/reader.md 'Library folders'):
// - OneDrive: the client's own environment variables (OneDriveConsumer, OneDriveCommercial, OneDrive); on Windows
//   also the registry values it writes (HKCU\Software\Microsoft\OneDrive UserFolder, and Accounts\Personal and
//   Accounts\Business1..3 UserFolder).
// - Dropbox: its info.json (Windows %APPDATA%\Dropbox and %LOCALAPPDATA%\Dropbox; elsewhere ~/.dropbox), which
//   names each account's folder ('personal', 'business').
// - Google Drive for desktop: on Windows a fixed drive whose volume label mentions Google or has the
//   '<account> - Google Drive' form (the label is cut at 32 characters) and whose root holds 'My Drive'; that folder
//   (and 'Shared drives') is the suggestion, since a drive root is refused. macOS: ~/Library/CloudStorage/GoogleDrive-*
//   /My Drive, or the older /Volumes/GoogleDrive/My Drive.
// - macOS also lists ~/Library/CloudStorage/OneDrive-* and Dropbox*.
// Only folders that exist are returned. Nothing is read beyond these names, files and labels.
export async function syncFolders({ platform = process.platform, env = process.env, home = homedir(), io = fs,
  query = regQuery, volumes = windowsVolumes } = {}) {
  const found = [];
  const add = async (client, path, name) => {
    if (typeof path !== 'string' || !isAbsolute(path) || found.some(entry => entry.path.toLowerCase() === path.toLowerCase())) return;
    if (await isFolder(io, path)) found.push({ client, path, name: name || basename(path) });
  };
  // OneDrive.
  const oneDrive = [env.OneDriveConsumer, env.OneDriveCommercial, env.OneDrive];
  if (platform === 'win32') {
    const key = 'HKCU\\Software\\Microsoft\\OneDrive';
    oneDrive.push(...await Promise.all([query(key, 'UserFolder', env), query(`${key}\\Accounts\\Personal`, 'UserFolder', env),
      ...[1, 2, 3].map(n => query(`${key}\\Accounts\\Business${n}`, 'UserFolder', env))]).catch(() => []));
  }
  for (const path of oneDrive) await add('onedrive', path);
  // Dropbox.
  const infoFiles = platform === 'win32'
    ? [env.APPDATA, env.LOCALAPPDATA].filter(dir => dir && isAbsolute(dir)).map(dir => join(dir, 'Dropbox', 'info.json'))
    : [join(home, '.dropbox', 'info.json')];
  for (const file of infoFiles) {
    let info = null;
    try { info = JSON.parse(await io.readFile(file, 'utf8')); } catch { continue; }
    for (const account of ['personal', 'business']) await add('dropbox', info?.[account]?.path);
  }
  // Google Drive for desktop, and the macOS CloudStorage folders.
  if (platform === 'win32') {
    const drives = await Promise.resolve(volumes({ env })).catch(() => []);
    for (const { root, label } of Array.isArray(drives) ? drives : []) {
      if (!/google/i.test(label) && !/^\S+@\S+ - /.test(label)) continue;
      for (const folder of ['My Drive', 'Shared drives']) await add('gdrive', join(root, folder), `${folder} (${root.slice(0, 2)})`);
    }
  } else if (platform === 'darwin') {
    const cloud = join(home, 'Library', 'CloudStorage');
    const names = await io.readdir(cloud).catch(() => []);
    for (const name of names) {
      if (/^GoogleDrive-/i.test(name)) await add('gdrive', join(cloud, name, 'My Drive'), 'My Drive');
      else if (/^OneDrive/i.test(name)) await add('onedrive', join(cloud, name), name);
      else if (/^Dropbox/i.test(name)) await add('dropbox', join(cloud, name), name);
    }
    await add('gdrive', join('/Volumes', 'GoogleDrive', 'My Drive'), 'My Drive');
  }
  return found;
}

// The sync client a folder belongs to: inside one of the detected folders, else by a step's name ('OneDrive...',
// 'Dropbox...', 'My Drive', 'GoogleDrive-...'). null for a folder on this PC only.
export function clientOf(path, folders = []) {
  const key = value => process.platform === 'win32' || process.platform === 'darwin' ? value.toLowerCase() : value;
  for (const folder of folders) {
    const within = relative(key(folder.path), key(path));
    if (!within || (!isAbsolute(within) && within !== '..' && !within.startsWith(`..${sep}`))) return folder.client;
  }
  const steps = path.split(/[\\/]+/);
  if (steps.some(step => /^onedrive\b/i.test(step))) return 'onedrive';
  if (steps.some(step => /^dropbox\b/i.test(step))) return 'dropbox';
  if (steps.some(step => /^googledrive-|^google drive$|^my drive$/i.test(step))) return 'gdrive';
  return null;
}

// ---- The library --------------------------------------------------------------------------------------------------

// core: what bridge/reader.mjs shares with this module (its records and conversion lanes):
//   load(), records (the live array), newRecord(fields), save(), log(line), now(), schedule(record, lane, job),
//   convert(record, before, work, label), light, heavy (lanes), jobs (Map), starting (Set), engines, prefs(),
//   saveRoots(roots) (persists settings.json `library`, serialized with the other settings), toItem(record),
//   textLayer(bytes) -> { markdown, structure, ... } (a PDF's text layer), transcribe(bytes, engine) -> { markdown,
//   engine, structure } (Marker, Claude, Codex), convertEpub(bytes) -> { markdown, title, structure },
//   fail(code, status, extra?) -> a ReaderError, validate(path) -> real path (throws FolderError), readFile(path).
// options: platform, folderContext, io (fs/promises), syncFolders (() => folders; tests), onlineOnly (info -> bool),
//   openWaitMs, noticeMs, attemptMs, retryMs, limitMs, sleep.
export function createLibrary(core, options = {}) {
  const platform = options.platform ?? process.platform;
  const io = options.io ?? fs;
  const now = core.now;
  const log = core.log;
  const fail = core.fail;
  const onlineOnly = options.onlineOnly ?? (info => isOnlineOnly(info, platform));
  const openWaitMs = options.openWaitMs ?? OPEN_WAIT_MS;
  const noticeMs = options.noticeMs ?? DOWNLOAD_NOTICE_MS;
  const attemptMs = options.attemptMs ?? DOWNLOAD_ATTEMPT_MS;
  const retryMs = options.retryMs ?? DOWNLOAD_RETRY_MS;
  const limitMs = options.limitMs ?? DOWNLOAD_LIMIT_MS;
  const sleep = options.sleep ?? (ms => new Promise(resolve => { const timer = setTimeout(resolve, ms); timer.unref?.(); }));
  const fileKey = value => platform === 'win32' || platform === 'darwin' ? value.toLowerCase() : value;
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  const listings = new Map();
  let suggestionCache = null;

  const roots = () => core.prefs().library ?? [];
  const rootById = id => (typeof id === 'string' && ID.test(id) ? roots().find(root => root.id === id) : undefined);
  function knownRoot(id) {
    const root = rootById(id);
    if (!root) throw fail('unknown folder', 404);
    return root;
  }
  const libraryKey = (rootId, rel) => `${rootId}:${fileKey(rel)}`;
  const libraryRecords = () => core.records.filter(record => record.source === 'library' && !record.removed);
  // The newest document of a file (versions share it: Convert… on a library PDF adds one).
  function documentOf(rootId, rel) {
    const key = libraryKey(rootId, rel);
    return libraryRecords().filter(record => libraryKey(record.libraryRoot, record.file) === key)
      .reduce((best, record) => (!best || record.addedAt > best.addedAt ? record : best), null);
  }

  // ---- Roots ----

  // The sync clients' folders and the Documents and Desktop folders, found at most every five minutes (on Windows a
  // Google Drive check starts PowerShell and a known folder reg.exe).
  async function found() {
    if (suggestionCache && now() - suggestionCache.at < SUGGESTIONS_MS) return suggestionCache;
    const [folders, documents, desktop] = await Promise.all([
      (options.syncFolders ?? (() => syncFolders({ platform, env: options.folderContext?.env ?? process.env,
        home: options.folderContext?.home ?? homedir(), ...(options.folderContext?.query && { query: options.folderContext.query }) })))()
        .catch(() => []),
      documentsFolder(options.folderContext).catch(() => null), desktopFolder(options.folderContext).catch(() => null)]);
    suggestionCache = { at: now(), folders: Array.isArray(folders) ? folders : [], documents, desktop };
    return suggestionCache;
  }
  const detected = async () => (await found()).folders;

  // Suggestions for the phone: Documents, Desktop and the sync clients' folders, each only when it exists. The app
  // names them (kind 'documents' / 'desktop' in its language; a client by its product name and the folder's name).
  async function suggestions() {
    const { documents, desktop, folders } = await found();
    const list = [];
    const add = async (kind, path, name, client = null) => {
      if (typeof path !== 'string' || !isAbsolute(path) || list.some(entry => fileKey(entry.path) === fileKey(path))) return;
      if (!await isFolder(io, path)) return;
      list.push({ kind, path, name: name || basename(path), ...(client && { client: CLIENTS[client] }) });
    };
    await add('documents', documents);
    await add('desktop', desktop);
    for (const folder of folders) await add('cloud', folder.path, folder.name, folder.client);
    const added = new Set(roots().map(root => fileKey(root.path)));
    return list.map(entry => ({ ...entry, added: added.has(fileKey(entry.path)) }));
  }

  // withSuggestions false (?suggestions=0, the glasses' Browse page): the roots only, nothing detected now.
  async function rootsAnswer(withSuggestions = true) {
    const folders = withSuggestions ? await detected() : suggestionCache?.folders ?? [];
    const shown = await Promise.all(roots().map(async root => {
      const client = root.client ?? clientOf(root.path, folders);
      return { id: root.id, label: root.label, path: root.path, available: await availableReaderRoot(root.path),
        ...(client && { client: CLIENTS[client] }) };
    }));
    return { ok: true, roots: shown, suggestions: withSuggestions ? await suggestions() : [], max: MAX_LIBRARY_ROOTS };
  }

  async function changeRoots(body) {
    await core.load();
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw fail('bad request', 400);
    const list = roots().map(root => ({ ...root }));
    if (body.add !== undefined) {
      const path = body.add?.path;
      if (body.add?.label !== undefined && typeof body.add.label !== 'string') throw fail('bad label', 400);
      let real;
      try { real = await core.validate(path); }
      catch (error) {
        if (error instanceof FolderError) throw fail(error.message, 400, { folderIssue: error.key });
        throw error;
      }
      if (list.some(root => fileKey(root.path) === fileKey(real))) throw fail('already added', 409, { folderIssue: 'duplicate' });
      if (list.length >= MAX_LIBRARY_ROOTS) throw fail(`at most ${MAX_LIBRARY_ROOTS} folders`, 409, { folderIssue: 'limit' });
      let id;
      do id = randomBytes(8).toString('hex'); while (list.some(root => root.id === id));
      const label = cleanLabel(body.add.label) || basename(real) || real;
      const client = clientOf(real, await detected());
      list.push({ id, label, path: real, addedAt: now(), ...(client && { client }) });
      await core.saveRoots(list);
      log(`library folder added id=${id} client=${client ?? 'none'}`);
    } else if (body.remove !== undefined) {
      const root = knownRoot(body.remove);
      await core.saveRoots(list.filter(entry => entry.id !== root.id));
      for (const key of listings.keys()) if (key.startsWith(`${root.id}\u0000`)) listings.delete(key);
      log(`library folder removed id=${root.id}`);
    } else if (body.rename !== undefined) {
      const root = knownRoot(body.rename?.id);
      const label = typeof body.rename?.label === 'string' ? cleanLabel(body.rename.label) : '';
      if (!label) throw fail('bad label', 400);
      await core.saveRoots(list.map(entry => (entry.id === root.id ? { ...entry, label } : entry)));
      log(`library folder renamed id=${root.id}`);
    } else throw fail('unknown setting', 400);
    return rootsAnswer();
  }

  // ---- Paths ----

  // root + rel walked one step at a time with lstat: the root must be the stored real folder (availableReaderRoot),
  // every step must exist and must not be a link or a junction, the steps before the last must be folders, and the
  // real path of the end must be the walked path itself and inside the root's. Nothing is followed or opened.
  async function resolve(root, rel, want) {
    if (!await availableReaderRoot(root.path)) throw fail('folder not available', 409);
    let path = root.path;
    let info = await io.lstat(path).catch(() => null);
    if (!info?.isDirectory()) throw fail('folder not available', 409);
    for (const part of rel ? rel.split('/') : []) {
      if (!info.isDirectory()) throw fail('not found', 404);
      path = join(path, part);
      info = await io.lstat(path).catch(error => {
        if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') throw fail('not found', 404);
        throw fail('not readable', 409);
      });
      if (info.isSymbolicLink()) throw fail('not inside the folder', 400);
    }
    if (rel) {
      const real = await io.realpath(path).catch(() => { throw fail('not readable', 409); });
      if (!inside(root.path, real) || relative(path, real) !== '') throw fail('not inside the folder', 400);
    }
    if (want === 'folder' && !info.isDirectory()) throw fail('not a folder', 400);
    if (want === 'file' && !info.isFile()) throw fail('not a file', 400);
    return { path, info };
  }

  function relOf(value) {
    const rel = libraryRel(value, platform);
    if (rel === null) throw fail('bad path', 400);
    return rel;
  }

  // ---- Browse ----

  // One folder's folders and supported files: lstat only, the first MAX_BROWSE_ENTRIES names.
  async function listFolder(path) {
    let names;
    try { names = await io.readdir(path); } catch { throw fail('not readable', 409); }
    const truncated = names.length > MAX_BROWSE_ENTRIES;
    const shown = names.filter(name => !skipped(name)).slice(0, MAX_BROWSE_ENTRIES);
    const entries = [];
    for (let i = 0; i < shown.length; i += STAT_BATCH) {
      const batch = shown.slice(i, i + STAT_BATCH);
      const infos = await Promise.all(batch.map(name => io.lstat(join(path, name)).catch(() => null)));
      batch.forEach((name, n) => {
        const info = infos[n];
        // A link or junction is never shown (nor followed); an entry lstat cannot read is left out.
        if (!info || info.isSymbolicLink()) return;
        if (info.isDirectory()) entries.push({ name, type: 'folder', modifiedAt: Math.round(info.mtimeMs) });
        else if (info.isFile() && kindOf(name)) {
          entries.push({ name, type: 'file', kind: kindOf(name), size: info.size, modifiedAt: Math.round(info.mtimeMs),
            ...(onlineOnly(info) && { online: true }) });
        }
      });
    }
    return { entries, truncated };
  }

  async function browse(q) {
    await core.load();
    const started = now();
    const root = knownRoot(q.get('root'));
    const rel = relOf(q.get('path') ?? '');
    const rawPage = q.get('page') ?? '0';
    if (!/^\d{1,6}$/.test(rawPage)) throw fail('bad page', 400);
    const page = Number(rawPage);
    const size = Number(q.get('size') ?? BROWSE_PAGE_SIZE);
    if (!Number.isSafeInteger(size) || size < 1 || size > 40) throw fail('bad size', 400);
    const sort = q.get('sort') ?? 'name';
    if (sort !== 'name' && sort !== 'modified') throw fail('bad sort', 400);
    const key = `${root.id}\u0000${fileKey(rel)}`;
    let listing = page > 0 ? listings.get(key) : undefined;
    if (!listing || now() - listing.at > BROWSE_CACHE_MS) {
      const { path } = await resolve(root, rel, 'folder');
      listing = { at: now(), ...await listFolder(path) };
      listings.delete(key);
      listings.set(key, listing);
      while (listings.size > BROWSE_CACHE_KEYS) listings.delete(listings.keys().next().value);
    }
    const order = sort === 'name' ? (a, b) => collator.compare(a.name, b.name)
      : (a, b) => b.modifiedAt - a.modifiedAt || collator.compare(a.name, b.name);
    // Folders first, then files, each in the chosen order.
    const sorted = [...listing.entries].sort((a, b) => (a.type === b.type ? order(a, b) : a.type === 'folder' ? -1 : 1));
    const items = sorted.slice(page * size, (page + 1) * size).map(entry => {
      if (entry.type !== 'file') return entry;
      const doc = documentOf(root.id, rel ? `${rel}/${entry.name}` : entry.name);
      if (!doc) return entry;
      const { id, status, engine, opened, position, length, openedAt, processing, convertingWith, upgrading } = core.toItem(doc);
      return { ...entry, doc: { id, status, engine, opened, position, length, ...(openedAt !== undefined && { openedAt }),
        ...(processing && { processing }), ...(convertingWith && { convertingWith }), ...(upgrading && { upgrading }) } };
    });
    const parts = rel ? rel.split('/') : [];
    const folders = sorted.filter(entry => entry.type === 'folder').length;
    log(`browse root=${root.id} depth=${parts.length} entries=${sorted.length}${listing.truncated ? ' truncated' : ''} ${now() - started}ms`);
    return { ok: true, root: { id: root.id, label: root.label }, path: rel, name: parts.at(-1) ?? root.label,
      parent: parts.length ? parts.slice(0, -1).join('/') : null, sort, page, size, items,
      total: sorted.length, folders, files: sorted.length - folders, hasMore: (page + 1) * size < sorted.length,
      ...(listing.truncated && { truncated: true }) };
  }

  // ---- Reading a library file ----

  const reads = new Map();
  let readsRunning = 0;
  const readQueue = [];
  // A read of root/rel through the Reader folder's checks (readFolderFile: inside the root's real path, not through a
  // link, unchanged while read), at most READ_SLOTS at once, one per file (a second asker joins the first read).
  function readOnce(root, rel) {
    const key = libraryKey(root.id, rel);
    if (reads.has(key)) return reads.get(key);
    const run = new Promise((resolve, reject) => {
      const start = () => {
        readsRunning++;
        readFolderFile(root.path, join(root.path, ...rel.split('/')), core.readFile)
          .then(resolve, reject)
          .finally(() => { readsRunning--; reads.delete(key); readQueue.shift()?.(); });
      };
      if (readsRunning < READ_SLOTS) start(); else readQueue.push(start);
    });
    reads.set(key, run);
    return run;
  }

  const raced = (promise, ms) => {
    let timer;
    return Promise.race([promise.then(value => ({ value })), new Promise(resolve => { timer = setTimeout(resolve, ms, { late: true }); timer.unref?.(); })])
      .finally(() => clearTimeout(timer));
  };

  // The bytes of a library document's file, for its conversion: an online-only file downloads while it is read. The
  // record says `downloading` (the sync client's name, '' when it is not known) after DOWNLOAD_NOTICE_MS without the
  // bytes; a failed or overlong attempt is tried again after a pause, up to DOWNLOAD_LIMIT_MS in all.
  async function download(record, root, rel, client) {
    const began = now();
    let attempt = 0;
    for (;;) {
      attempt++;
      const read = readOnce(root, rel);
      read.catch(() => {});
      let outcome = await raced(read, noticeMs).catch(error => ({ error }));
      if (outcome.late) {
        if (record.downloading === undefined) {
          record.downloading = client ? CLIENTS[client] : '';
          record.updatedAt = now();
          core.save();
          log(`library id=${record.id} downloading${client ? ` from ${CLIENTS[client]}` : ''}`);
        }
        outcome = await raced(read, Math.max(0, Math.min(attemptMs, limitMs - (now() - began)))).catch(error => ({ error }));
      }
      if (outcome.value) return outcome.value;
      if (record.removed) throw fail('not found', 404);
      const reason = outcome.error?.code ?? (outcome.late ? 'slow' : 'error');
      // A file that is gone or is now outside the folder is not waited for.
      if (['ENOENT', 'EOUTSIDE', 'ENOTFILE'].includes(reason)) throw fail(reason === 'ENOENT' ? 'file not found' : 'not inside the folder', 409);
      const pause = retryMs[Math.min(attempt - 1, retryMs.length - 1)];
      if (now() - began + pause >= limitMs) {
        log(`library id=${record.id} not downloaded after ${attempt} attempts (${reason})`);
        throw fail('file not downloaded', 409);
      }
      if (record.downloading === undefined) {
        record.downloading = client ? CLIENTS[client] : '';
        core.save();
      }
      log(`library id=${record.id} file not readable yet (${reason}), retry ${attempt}`);
      await sleep(pause);
      if (record.removed) throw fail('not found', 404);
    }
  }

  // A library document's file for a later conversion (Convert…, a background upgrade) or a chat share: the same
  // checks, no download notice. Throws 'folder not available' when its root is gone.
  async function readBytes(record, { unchanged = false } = {}) {
    const root = rootById(record.libraryRoot);
    if (!root) throw fail('folder not available', 409);
    const rel = libraryRel(record.file, platform);
    if (!rel) throw fail('bad path', 400);
    const read = await readOnce(root, rel);
    if (unchanged && (record.fileSize !== read.size || record.fileMtimeMs !== read.mtimeMs)) throw fail('file changed', 409);
    return read.bytes;
  }
  // The file's path (for its size in a chat share), or null when its root is gone.
  function filePath(record) {
    const root = rootById(record.libraryRoot);
    const rel = root ? libraryRel(record.file, platform) : null;
    return rel ? join(root.path, ...rel.split('/')) : null;
  }

  // ---- Open ----

  // The engine that may replace a PDF's text layer by itself (Eugene's 'PDF conversion' setting, as autoEngine in
  // bridge/reader.mjs reads it): 'local' -> Marker when it runs; 'claude' / 'codex' -> that engine for a document
  // first opened after the choice, while its CLI is on the PC; 'text' and 'ask' -> none (Ask's user picks with
  // Convert…). A document converted before (`again`: a changed file, or an unchanged one still on its text layer)
  // gets Marker at most: a cloud engine never runs by itself on a document that already had text.
  async function upgradeEngine(record, again) {
    const { pdfEngine: choice, pdfEngineSince = 0 } = core.prefs();
    if (choice === 'text' || choice === 'ask') return null;
    if (CLOUD.has(choice) && !again && record.addedAt >= pdfEngineSince) return await core.engines.ready(choice) ? choice : null;
    return await core.engines.ready('marker') ? 'marker' : null;
  }

  // The better engine, in the background: the document stays 'ready' on its text layer (it can be read meanwhile)
  // with `upgrading` set; done, its text is replaced and convert() keeps the reading place in proportion. A failure
  // keeps the text layer's text (convert's 'ready' rule) with the reason in `error`.
  function startUpgrade(record, engine) {
    record.upgrading = engine;
    core.save();
    log(`library id=${record.id} upgrade engine=${engine}`);
    core.schedule(record, core.heavy, async () => {
      try {
        await core.convert(record, 'ready', async () => core.transcribe(await readBytes(record), engine, record), `library-${engine}`);
      } finally {
        delete record.upgrading;
        core.save();
      }
    });
  }

  // A first conversion with the better engine (the text layer found no text: a scan).
  function startFirst(record, engine) {
    record.status = 'converting';
    record.running = engine;
    core.save();
    core.schedule(record, core.heavy, async () => {
      try {
        await core.convert(record, 'converting', async () => core.transcribe(await readBytes(record), engine, record), `library-${engine}`);
      } finally { delete record.running; }
    });
  }

  // The open job: the file's bytes (downloading if needed), then text or Markdown as it is, or a PDF's text layer and
  // the better engine after it. before: 'converting' (no text yet) or 'ready' (a changed file: a failure keeps the text).
  function startOpen(record, root, rel, client, before) {
    record.status = 'converting';
    if (before === 'ready') record.prior = 'ready';
    core.save();
    core.schedule(record, job => job(), async () => {
      let read;
      try { read = await download(record, root, rel, client); }
      catch (error) {
        delete record.downloading;
        await core.convert(record, before, async () => { throw error; }, 'library');
        return;
      }
      if (record.removed) return;
      delete record.downloading;
      record.fileSize = read.size;
      record.fileMtimeMs = read.mtimeMs;
      if (record.kind !== 'pdf') {
        // An EPUB book through reader-navigate's conversion (its chapters as Markdown, its contents as structure, its
        // own title, as the Reader folder takes one); text and Markdown as they are.
        core.schedule(record, core.light, () => core.convert(record, before, async () => {
          if (record.kind === 'epub') return { ...await core.convertEpub(read.bytes), engine: 'plain' };
          const text = decodeText(read.bytes);
          if (!text.trim()) throw fail('empty file', 400);
          return { markdown: text, engine: 'plain' };
        }, 'library'));
        return;
      }
      const upgrade = await upgradeEngine(record, before === 'ready');
      record.running = 'text';
      core.schedule(record, core.light, async () => {
        try {
          // The text layer's page starts and outline come along (Go to page, Contents); its title does not: a library
          // document keeps its file's name.
          await core.convert(record, before, async () => {
            const { markdown, structure } = await core.textLayer(read.bytes, record);
            return { markdown, structure, engine: 'text' };
          }, 'library');
        } finally { delete record.running; }
        read = null;
        if (!upgrade || record.removed) return;
        if (record.status === 'ready' && record.engine === 'text') startUpgrade(record, upgrade);
        else if (record.status === 'failed') startFirst(record, upgrade);
      });
    });
  }

  // Waits until the document has text or a result, or says it is downloading, at most `ms`.
  async function settle(record, ms) {
    const until = Date.now() + ms;
    while (record.status === 'converting' && record.downloading === undefined && Date.now() < until && !record.removed) {
      await new Promise(resolve => setTimeout(resolve, 40));
    }
  }

  const openAnswer = (record, existing) => ({ ok: true, id: record.id, status: record.status, title: record.title, kind: record.kind,
    ...(existing && { existing: true }), ...(record.downloading !== undefined && record.status === 'converting' && { downloading: record.downloading }),
    ...(record.upgrading && { upgrading: record.upgrading }) });

  // POST /api/reader/open { root, path } -> { ok, id, status, title, kind, existing?, downloading?, upgrading? }.
  async function open(body) {
    await core.load();
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw fail('bad request', 400);
    const root = knownRoot(body.root);
    const rel = relOf(body.path);
    if (!rel) throw fail('not a file', 400);
    const kind = kindOf(rel);
    if (!kind) throw fail('PDF, text, Markdown or EPUB files only', 400);
    const { info } = await resolve(root, rel, 'file');
    if (info.size > MAX_FILE_BYTES) throw fail('file over 50 MB', 413);
    // The client found when the folder was added (no detection here: on Windows it can start PowerShell).
    const client = root.client ?? clientOf(root.path, suggestionCache?.folders ?? []);
    let record = documentOf(root.id, rel);
    if (record && (core.jobs.has(record.id) || core.starting.has(record.id) || record.status === 'converting')) {
      record.openedAt = now();
      core.save();
      return openAnswer(record, true);
    }
    const same = record && record.fileSize === info.size && record.fileMtimeMs === info.mtimeMs;
    if (record && same && record.status !== 'failed') {
      // Unchanged: the same document. One still on its text layer gets Marker now if the setting asks for it (a
      // Marker run cut off by a bridge stop, or Marker set up since); never a cloud engine.
      record.openedAt = now();
      core.save();
      if (record.kind === 'pdf' && record.status === 'ready' && record.engine === 'text') {
        const engine = await upgradeEngine(record, true);
        if (engine && !core.jobs.has(record.id)) startUpgrade(record, engine);
      }
      log(`library open id=${record.id} kind=${record.kind} reused`);
      return openAnswer(record, true);
    }
    const existing = !!record;
    const before = record && record.length > 0 && record.status !== 'failed' ? 'ready' : 'converting';
    if (!record) {
      record = core.newRecord({ source: 'library', libraryRoot: root.id, file: rel, kind,
        title: rel.split('/').at(-1).replace(/\.(pdf|txt|md|markdown|epub)$/i, '') || 'Untitled', status: 'converting' });
    }
    record.kind = kind;
    record.openedAt = now();
    core.starting.add(record.id);
    try {
      if (onlineOnly(info)) record.downloading = client ? CLIENTS[client] : '';
      startOpen(record, root, rel, client, before);
    } finally { core.starting.delete(record.id); }
    log(`library open id=${record.id} kind=${kind}${existing ? ' changed' : ' new'}${record.downloading !== undefined ? ' online-only' : ''}`);
    await settle(record, openWaitMs);
    return openAnswer(record, existing);
  }

  // GET /api/reader/recent?page=&size= -> the library documents, last opened first (the Reader list's item shape).
  async function recent(q) {
    await core.load();
    const raw = q.get('page') ?? '0';
    if (!/^\d{1,6}$/.test(raw)) throw fail('bad page', 400);
    const page = Number(raw);
    const size = Number(q.get('size') ?? BROWSE_PAGE_SIZE);
    if (!Number.isSafeInteger(size) || size < 1 || size > 40) throw fail('bad size', 400);
    const when = record => (Number.isFinite(record.openedAt) ? record.openedAt : record.addedAt);
    const shown = libraryRecords().sort((a, b) => when(b) - when(a) || (a.id < b.id ? -1 : 1));
    return { ok: true, size, items: shown.slice(page * size, (page + 1) * size).map(core.toItem),
      hasMore: (page + 1) * size < shown.length, total: shown.length };
  }

  return {
    routes: {
      'GET /api/reader/library': async q => { await core.load(); return rootsAnswer(q.get('suggestions') !== '0'); },
      'POST /api/reader/library': (_q, body) => changeRoots(body),
      'GET /api/reader/browse': q => browse(q),
      'POST /api/reader/open': (_q, body) => open(body),
      'GET /api/reader/recent': q => recent(q),
    },
    readBytes,
    filePath,
    // The client name for a root (tests and logs): 'OneDrive', 'Dropbox', 'Google Drive' or null.
    clientName: async id => { const root = rootById(id); const client = root && (root.client ?? clientOf(root.path, await detected())); return client ? CLIENTS[client] : null; },
  };
}
