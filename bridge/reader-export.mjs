// Save on the PC (Eugene, 2026-12-01, 'Sharing, chosen by Eugene'; no server, the user chooses what to
// share): a Reader document as <title>.md, or a picture of the glasses' screen as <name>.png, written to an
// export folder on the bridge PC. The phone offers it when its share sheet and clipboard do not work (the
// Even app's WebView support for both is unverified), and shows the saved path.
//
// The folder: the phone's choice (saved in the library as exports.json), else config.local.json
// reader.exportFolder, else 'HUD Desk exports' next to the Reader folder (else in Documents when the
// Reader has no folder). It is NEVER the watched Reader folder or a folder inside it: the Reader imports
// every .md, .txt and .pdf there (to depth 10), so an export would come back as a new document. The path
// passes the same checks as the Reader folder (bridge/reader-folder-settings.mjs validateReaderFolder:
// no system, program, profile, AppData, dot or repo folders, no links or junctions), again before every
// write, so a folder replaced by a link since it was chosen is refused. A file is created with the
// exclusive flag: an existing file is never overwritten; a second export of the same title gets ' (2)'.
import { lstat, open, readFile, realpath, rename, rm, writeFile, mkdir } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { FolderError, validateReaderFolder } from './reader-folder-settings.mjs';
import { documentsFolder } from './reader-folder.mjs';

export const EXPORT_FOLDER_NAME = 'HUD Desk exports';
// A Reader document is at most 2 MB (reader.mjs MAX_TEXT_BYTES); with the phone's heading, source line
// and footer an export stays well under this.
export const MAX_EXPORT_TEXT_BYTES = 4 * 1024 * 1024;
// The glasses picture is 1152 x 576 (app/src/glasses-shot.ts): a few hundred kB as PNG.
export const MAX_EXPORT_IMAGE_BYTES = 8 * 1024 * 1024;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// A PNG: the signature and room for the IHDR chunk. Save on the PC and Send to a chat (2026-12-02) take
// only this; a JPEG or anything else is refused before it is written or uploaded.
export const isPng = bytes => Buffer.isBuffer(bytes) && bytes.length >= PNG_SIGNATURE.length + 25 &&
  bytes.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE);
const MAX_NAME_CHARS = 80;
const MAX_SUFFIX = 999;
const FALLBACK_NAME = 'HUD Desk export';
// Windows device names: 'con.md' opens the console, not a file.
const RESERVED = /^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])$/i;

// A file name from a document title: one line, no characters Windows or macOS refuse, no leading dot (a
// hidden file), no trailing dot or space (Windows drops them), at most 80 characters, never a device name.
export function exportFileName(name, ext) {
  let base = String(name ?? '').normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f<>:"/\\|?*\u2028\u2029]+/g, ' ')
    .replace(/\s+/g, ' ').trim()
    .replace(/^[.\s]+/, '');
  // Cut by code points so a surrogate pair is never split, then drop what Windows would drop at the end.
  base = Array.from(base).slice(0, MAX_NAME_CHARS).join('').replace(/[.\s]+$/, '');
  if (!base) base = FALLBACK_NAME;
  if (RESERVED.test(base)) base = `${base} (export)`;
  return `${base}.${ext}`;
}

const same = (a, b) => relative(a, b) === '';
const within = (root, path) => {
  const rel = relative(root, path);
  return !!rel && rel !== '..' && !rel.startsWith('..\\') && !rel.startsWith('../') && !isAbsolute(rel);
};

// options: { dir (the library: exports.json lives there), readerFolder (() -> the watched folder or null),
//   configured (config.local.json reader.exportFolder: an absolute path or null), repo, folderContext
//   (documentsFolder's context, for the default without a Reader folder), validate (tests), log,
//   fail ((code, status, folderIssue?) -> the Reader's error, so bridge/server.mjs answers in its shape) }
export function createExports(options) {
  const { dir, readerFolder = () => null, configured = null, repo, folderContext, log = () => {} } = options;
  const validate = options.validate ?? ((path, create) => validateReaderFolder(path, { repo, create }));
  const fail = options.fail ?? ((code, status, folderIssue) => Object.assign(new Error(code), { code, status, ...(folderIssue && { folderIssue }) }));
  const file = join(dir, 'exports.json');
  let saved; // undefined: not read yet; null: none saved
  let writing = Promise.resolve();

  async function readSaved() {
    if (saved !== undefined) return saved;
    try {
      const value = JSON.parse(await readFile(file, 'utf8'));
      saved = typeof value?.folder === 'string' && isAbsolute(value.folder) ? value.folder : null;
    } catch (error) {
      if (error?.code !== 'ENOENT') log('export settings unreadable, using the default');
      saved = null;
    }
    return saved;
  }

  async function storeSaved(folder) {
    await mkdir(dir, { recursive: true });
    if (folder === null) { await rm(file, { force: true }); saved = null; return; }
    const temporary = `${file}.${process.pid}.tmp`;
    await writeFile(temporary, JSON.stringify({ version: 1, folder }, null, 1));
    await rename(temporary, file);
    saved = folder;
  }

  // The folder in use and where the choice came from.
  async function target() {
    const phone = await readSaved();
    if (phone) return { path: phone, source: 'phone' };
    if (configured) return { path: configured, source: 'config' };
    const reader = readerFolder();
    const base = reader ? dirname(reader) : await documentsFolder(folderContext);
    return { path: join(base, EXPORT_FOLDER_NAME), source: 'default' };
  }

  // The folder's real path, after every check; FolderError when it is refused. create: make the last
  // folder of the path when only it is missing (validateReaderFolder never makes a parent).
  async function checked(path, create) {
    // Before validate, which may create the folder: a path inside the Reader folder is refused unmade.
    if (typeof path === 'string' && isAbsolute(path)) await outsideReader(await nearestReal(resolve(path)));
    const real = await validate(path, create);
    await outsideReader(real);
    return real;
  }
  async function outsideReader(path) {
    const reader = readerFolder();
    if (!reader) return;
    const root = await realpath(reader).catch(() => reader);
    if (same(root, path) || within(root, path)) {
      throw new FolderError('reader', 'The export folder must be outside the Reader folder: the Reader imports the files there.');
    }
  }
  // A path with its existing part made real (a short name or a junction above a folder not made yet).
  async function nearestReal(path) {
    const rest = [];
    for (let probe = path; ;) {
      const real = await realpath(probe).catch(() => null);
      if (real) return join(real, ...rest);
      const parent = dirname(probe);
      if (parent === probe) return path;
      rest.unshift(basename(probe));
      probe = parent;
    }
  }

  const refused = error => error instanceof FolderError ? fail(error.message, 400, error.key) : error;

  async function answer() {
    const { path, source } = await target();
    const exists = await lstat(path).then(info => info.isDirectory(), () => false);
    return { ok: true, folder: { path, source, exists } };
  }

  // One file, created exclusively: 'Title.md', else 'Title (2).md', ... Writes run one at a time.
  function write(name, ext, bytes) {
    const run = writing.then(async () => {
      const { path, source } = await target();
      // The default and the configured folder are made on first use (one level: the parent must exist);
      // a folder chosen on the phone was checked when it was chosen and must still be there.
      let root;
      try { root = await checked(path, source !== 'phone'); }
      catch (error) {
        if (error instanceof FolderError) throw fail(`export folder: ${error.message}`, 409, error.key);
        throw error;
      }
      const first = exportFileName(name, ext);
      const base = first.slice(0, -(ext.length + 1));
      for (let n = 1; n <= MAX_SUFFIX; n++) {
        const fileName = n === 1 ? first : `${base} (${n}).${ext}`;
        const full = join(root, fileName);
        let handle;
        try { handle = await open(full, 'wx'); }
        catch (error) {
          if (error?.code === 'EEXIST') continue;
          log(`export not written (${error?.code ?? 'error'})`);
          throw fail('export not written', 500);
        }
        try { await handle.writeFile(bytes); }
        catch (error) {
          await handle.close().catch(() => {});
          await rm(full, { force: true }).catch(() => {});
          log(`export not written (${error?.code ?? 'error'})`);
          throw fail('export not written', 500);
        }
        await handle.close();
        // No title in the log: a document's title can be private.
        log(`export ${ext} bytes=${bytes.length}`);
        return { ok: true, path: full, name: fileName, folder: root };
      }
      throw fail('too many exports with this name', 409);
    });
    writing = run.catch(() => {});
    return run;
  }

  const routes = {
    // { ok, folder: { path, source: 'phone'|'config'|'default', exists } }. A missing default folder is
    // made on the first export.
    'GET /api/reader/exports': () => answer(),
    // { folder: absolute path | null, create?: boolean }: the phone's choice (null: back to the configured
    // or default folder). 400 with folderIssue for a refused path (the Reader folder's keys, and 'reader'
    // for the Reader folder or a folder inside it).
    'POST /api/reader/exports': async (_q, body) => {
      if (!body || typeof body !== 'object' || !Object.hasOwn(body, 'folder')) throw fail('unknown setting', 400);
      if (body.create !== undefined && typeof body.create !== 'boolean') throw fail('create must be a boolean', 400);
      if (body.folder === null) {
        await storeSaved(null).catch(() => { throw fail('setting not saved', 500); });
        log('export folder reset to the default');
        return answer();
      }
      let real;
      try { real = await checked(body.folder, body.create === true); }
      catch (error) { throw refused(error); }
      try { await storeSaved(real); }
      catch (error) {
        log(`export setting not saved (${error?.code ?? 'error'})`);
        throw fail('setting not saved', 500);
      }
      log('export folder changed from phone');
      return answer();
    },
    // { name, text } -> { ok, path, name, folder }: text as <name>.md (UTF-8).
    'POST /api/reader/export': async (_q, body) => {
      if (!body || typeof body !== 'object' || typeof body.text !== 'string') throw fail('bad request', 400);
      if (body.name !== undefined && (typeof body.name !== 'string' || body.name.length > 1000)) throw fail('bad name', 400);
      if (!body.text.trim()) throw fail('empty text', 400);
      const bytes = Buffer.from(body.text, 'utf8');
      if (bytes.length > MAX_EXPORT_TEXT_BYTES) throw fail('text over 4 MB', 413);
      return write(body.name ?? '', 'md', bytes);
    },
    // ?name=<name>, body: the PNG's bytes (application/octet-stream, up to 8 MB; bridge/server.mjs reads
    // it) -> { ok, path, name, folder }. Only a PNG is taken.
    'POST /api/reader/export-image': async (q, body) => {
      if (!Buffer.isBuffer(body)) throw fail('bad request', 400);
      if (body.length > MAX_EXPORT_IMAGE_BYTES) throw fail('image over 8 MB', 413);
      if (!isPng(body)) throw fail('PNG only', 415);
      const name = q.get('name') ?? '';
      if (name.length > 1000) throw fail('bad name', 400);
      return write(name, 'png', body);
    },
  };

  return { routes, target, answer };
}
