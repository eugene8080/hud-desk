// HUD Desk Reader (2026-11-30): the folder on the PC that feeds the library.
// The bridge only reads here: it never writes or renames a file in this folder (it creates the folder
// itself once if it is missing), and it deletes one only when the user deletes that document (Eugene,
// 2026-11-30: 'deletion should be synced if it's on computer or phone'): then moveToTrash below moves
// the file to the Recycle Bin (macOS: the Trash), where it can be restored. Links are never followed:
// a symbolic link or a Windows junction is skipped, and a file is read or moved only when its real
// path is inside the folder.
import { execFile, spawn } from 'node:child_process';
import { lstat, mkdir, readdir, realpath, rename } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';

export const FOLDER_NAME = 'HUD Desk Reader';
export const MAX_FILE_BYTES = 50 * 1024 * 1024;
const KINDS = { '.pdf': 'pdf', '.txt': 'text', '.md': 'markdown', '.markdown': 'markdown', '.epub': 'epub' };
export const ACCEPTED = Object.freeze(Object.keys(KINDS));
const MAX_DEPTH = 10;
const MAX_FILES = 5000;

export const kindOf = name => KINDS[extname(name).toLowerCase()] ?? null;

// %VAR% references in a REG_EXPAND_SZ value.
export function expandWindowsVariables(value, env = process.env) {
  const names = new Map(Object.keys(env).map(key => [key.toLowerCase(), env[key]]));
  return value.replace(/%([^%]+)%/g, (whole, name) => names.get(name.toLowerCase()) ?? whole);
}

// One value from `reg query` output: '    Personal    REG_EXPAND_SZ    D:\...'.
export function registryValue(output, name) {
  for (const line of String(output).split(/\r?\n/)) {
    const match = /^\s+(\S+)\s+(REG_SZ|REG_EXPAND_SZ)\s+(.*)$/.exec(line);
    if (match && match[1].toLowerCase() === name.toLowerCase()) return match[3].trim();
  }
  return null;
}

// Exported (2026-12-05) for the library folders' OneDrive detection (bridge/reader-library.mjs).
export function regQuery(key, name, env) {
  const reg = join(env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe');
  return new Promise(resolve => execFile(reg, ['query', key, '/v', name], { windowsHide: true, timeout: 5000 },
    (error, stdout) => resolve(error ? null : registryValue(stdout, name))));
}

// The user's Documents folder. Windows: the Documents known folder from the registry
// (User Shell Folders\Personal), which follows a redirection to OneDrive or a network share;
// [Environment]::GetFolderPath('MyDocuments') reads the same value. macOS and others: ~/Documents.
async function knownFolder(name, fallback, { platform = process.platform, env = process.env, home = homedir(), query = regQuery } = {}) {
  if (platform === 'win32') {
    const shell = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer';
    const expandable = await query(`${shell}\\User Shell Folders`, name, env);
    const expanded = expandable && expandWindowsVariables(expandable, env);
    if (expanded && !expanded.includes('%')) return expanded;
    const plain = await query(`${shell}\\Shell Folders`, name, env);
    if (plain) return plain;
  }
  return join(home, fallback);
}

export const documentsFolder = context => knownFolder('Personal', 'Documents', context);
// The Desktop known folder (2026-12-05: a library folder suggestion, bridge/reader-library.mjs).
export const desktopFolder = context => knownFolder('Desktop', 'Desktop', context);

export async function defaultReaderFolder(context) {
  return join(await documentsFolder(context), FOLDER_NAME);
}

export async function readerFolderSuggestions(context = {}) {
  const { platform = process.platform, env = process.env, query = regQuery } = context;
  const configured = [env.OneDriveConsumer, env.OneDriveCommercial, env.OneDrive].find(path => path && isAbsolute(path));
  const [documents, desktop, oneDrive] = await Promise.all([
    documentsFolder(context), desktopFolder(context),
    configured ?? (platform === 'win32' ? query('HKCU\\Software\\Microsoft\\OneDrive', 'UserFolder', env) : null),
  ]);
  return [...new Set([documents, oneDrive, desktop].filter(path => path && isAbsolute(path)).map(path => resolve(path, FOLDER_NAME)))];
}

// Source roots are stored canonically. If one is replaced by a link, stop reading from it.
export async function availableReaderRoot(root) {
  return !!root && await lstat(root).then(info => info.isDirectory(), () => false)
    && await realpath(root).then(real => relative(root, real) === '', () => false);
}

export function inside(root, path) {
  const within = relative(root, path);
  return !!within && within !== '..' && !within.startsWith(`..${sep}`) && !within.startsWith('../') && !/^[a-z]:/i.test(within);
}

// Every readable-type file under root: Map(relative path with '/' separators -> { path, size,
// mtimeMs, kind }). `incomplete` lists folders that could not be read, so a caller does not take
// their files for deleted.
export async function scanFolder(root) {
  const files = new Map();
  const incomplete = [];
  async function walk(dir, rel, depth) {
    let names;
    try { names = await readdir(dir); } catch { incomplete.push(rel); return; }
    for (const name of names) {
      if (files.size >= MAX_FILES) return;
      // Hidden files, Office lock files and partial downloads.
      if (name.startsWith('.') || name.startsWith('~$')) continue;
      const path = join(dir, name);
      const childRel = rel ? `${rel}/${name}` : name;
      // lstat, not the directory entry's type: lstat reports links and junctions as links, and a
      // link is never followed (in or out of the folder).
      const info = await lstat(path).catch(() => null);
      if (!info) { incomplete.push(childRel); continue; }
      if (info.isSymbolicLink()) continue;
      if (info.isDirectory()) {
        if (depth < MAX_DEPTH) await walk(path, childRel, depth + 1);
        continue;
      }
      const kind = info.isFile() ? kindOf(name) : null;
      if (kind) files.set(childRel, { path, size: info.size, mtimeMs: info.mtimeMs, kind });
    }
  }
  await walk(root, '', 0);
  return { files, incomplete };
}

// A file's bytes, read only if its real path is inside the folder's real path and it did not change
// while it was read (a file still being copied in is read again on a later scan).
export async function readFolderFile(root, path, readFile) {
  if (!await availableReaderRoot(root)) throw Object.assign(new Error('folder not available'), { code: 'EOUTSIDE' });
  const realRoot = root;
  const real = await realpath(path);
  if (!inside(realRoot, real) || relative(path, real) !== '') {
    throw Object.assign(new Error('outside the folder or through a link'), { code: 'EOUTSIDE' });
  }
  const before = await lstat(path);
  if (!before.isFile()) throw Object.assign(new Error('not a file'), { code: 'ENOTFILE' });
  const bytes = await readFile(real);
  const after = await lstat(path);
  if (after.size !== before.size || after.mtimeMs !== before.mtimeMs || bytes.length !== after.size) {
    throw Object.assign(new Error('changed while read'), { code: 'ECHANGING' });
  }
  return { bytes, size: after.size, mtimeMs: after.mtimeMs };
}

// ---- Delete: the Recycle Bin (2026-11-30) ------------------------------------------------------
// A failure here carries a short reason (code) and an HTTP status for the Reader route.
export class TrashError extends Error {
  constructor(code, status = 500) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

// The Windows Recycle Bin through .NET's Microsoft.VisualBasic FileSystem.DeleteFile with
// SendToRecycleBin. PowerShell gets an argument list (no shell, no command string built from the
// path): the script is fixed and -EncodedCommand; the path comes in through an environment variable.
// OnlyErrorDialogs hides the progress dialog; the bridge has checked the file first, so an error
// dialog is unlikely, and the process is stopped after 30 s in any case. The exit code says whether
// it worked; on failure stderr carries the exception's name (the inner one: PowerShell wraps it).
const RECYCLE_SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  "$ProgressPreference = 'SilentlyContinue'",
  'try {',
  '  Add-Type -AssemblyName Microsoft.VisualBasic',
  '  [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($env:HUD_READER_TRASH_PATH,',
  '    [Microsoft.VisualBasic.FileIO.UIOption]::OnlyErrorDialogs, [Microsoft.VisualBasic.FileIO.RecycleOption]::SendToRecycleBin)',
  '  exit 0',
  '} catch {',
  '  $e = $_.Exception; if ($e.InnerException) { $e = $e.InnerException }',
  "  [Console]::Error.WriteLine('HUDERR ' + $e.GetType().Name)",
  '  exit 1',
  '}',
].join('\n');
export const RECYCLE_TIMEOUT_MS = 30_000;

// Runs the script for one absolute path. Resolves { ok, error } (error: the exception's name, or
// 'timeout'). `spawnFn` is node:child_process spawn (tests pass a stub).
export function recycleWindows(path, { spawnFn = spawn, env = process.env, timeoutMs = RECYCLE_TIMEOUT_MS } = {}) {
  const shell = join(env.SystemRoot || env.SYSTEMROOT || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand',
    Buffer.from(RECYCLE_SCRIPT, 'utf16le').toString('base64')];
  return new Promise(resolve => {
    let child;
    try {
      child = spawnFn(shell, args, { env: { ...env, HUD_READER_TRASH_PATH: path }, shell: false, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    } catch { resolve({ ok: false, error: 'not started' }); return; }
    let stderr = '';
    let settled = false;
    const finish = result => { if (!settled) { settled = true; clearTimeout(timer); resolve(result); } };
    const timer = setTimeout(() => { try { child.kill(); } catch {} finish({ ok: false, error: 'timeout' }); }, timeoutMs);
    child.stderr?.on('data', chunk => { if (stderr.length < 8192) stderr += chunk; });
    child.on('error', () => finish({ ok: false, error: 'not started' }));
    child.on('close', code => finish(code === 0 ? { ok: true } : { ok: false, error: /HUDERR (\w{1,80})/.exec(stderr)?.[1] ?? `exit ${code}` }));
  });
}

// Moves the folder file `rel` ('/'-separated, relative to root) to the system's trash. Only a
// regular file whose every path step is a real folder or file (no symbolic link, no junction, no
// '..') and whose real path is inside the folder. Resolves the absolute path moved, or null when the
// file is already gone (nothing to move). Throws TrashError with a short reason.
// options: platform, home (macOS), recycle (path -> { ok, error }, the Windows call; tests stub it).
export async function moveToTrash(root, rel, { platform = process.platform, home = homedir(), recycle = recycleWindows } = {}) {
  const parts = typeof rel === 'string' ? rel.split('/') : [];
  if (!parts.length || isAbsolute(rel) || parts.some(part => !part || part === '.' || part === '..' || /[\\:]/.test(part))) {
    throw new TrashError('not a file in the Reader folder', 400);
  }
  let realRoot;
  try { realRoot = await realpath(root); } catch { throw new TrashError('the Reader folder is not available', 409); }
  let path = root;
  for (const part of parts) {
    path = join(path, part);
    let info;
    try { info = await lstat(path); } catch (error) {
      if (error?.code === 'ENOENT') return null;
      throw new TrashError('the file cannot be read', 409);
    }
    if (info.isSymbolicLink()) throw new TrashError('not a file in the Reader folder', 400);
  }
  if (!(await lstat(path)).isFile()) throw new TrashError('not a file in the Reader folder', 400);
  const real = await realpath(path);
  if (!inside(realRoot, real)) throw new TrashError('not a file in the Reader folder', 400);
  if (platform === 'win32') {
    const result = await recycle(real);
    if (!result?.ok) throw new TrashError(`could not move the file to the Recycle Bin (${result?.error ?? 'error'})`, 500);
  } else if (platform === 'darwin') {
    // ~/.Trash, under a name not taken yet ('name 2.pdf', 'name 3.pdf', ...).
    const trash = join(home, '.Trash');
    await mkdir(trash, { recursive: true }).catch(() => {});
    const name = basename(real), ext = extname(name), stem = name.slice(0, name.length - ext.length);
    let moved = false;
    for (let n = 1; n <= 100 && !moved; n++) {
      const target = join(trash, n === 1 ? name : `${stem} ${n}${ext}`);
      if (await lstat(target).then(() => true, () => false)) continue;
      try { await rename(real, target); moved = true; } catch { break; }
    }
    if (!moved) throw new TrashError('could not move the file to the Trash', 500);
  } else {
    throw new TrashError('no Recycle Bin on this system', 501);
  }
  if (await lstat(real).then(() => true, () => false)) throw new TrashError('the file is still in the Reader folder', 500);
  return real;
}
