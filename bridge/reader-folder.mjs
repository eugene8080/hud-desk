// HUD Desk Reader (2026-11-30): the folder on the PC that feeds the library.
// The bridge only reads here: it never writes, renames or deletes a file in this folder (it creates
// the folder itself once if it is missing). Links are never followed: a symbolic link or a Windows
// junction is skipped, and a file is read only when its real path is inside the folder.
import { execFile } from 'node:child_process';
import { lstat, readdir, realpath } from 'node:fs/promises';
import { homedir } from 'node:os';
import { extname, join, relative, sep } from 'node:path';

export const FOLDER_NAME = 'HUD Desk Reader';
export const MAX_FILE_BYTES = 50 * 1024 * 1024;
const KINDS = { '.pdf': 'pdf', '.txt': 'text', '.md': 'markdown', '.markdown': 'markdown' };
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

function regQuery(key, name, env) {
  const reg = join(env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe');
  return new Promise(resolve => execFile(reg, ['query', key, '/v', name], { windowsHide: true, timeout: 5000 },
    (error, stdout) => resolve(error ? null : registryValue(stdout, name))));
}

// The user's Documents folder. Windows: the Documents known folder from the registry
// (User Shell Folders\Personal), which follows a redirection to OneDrive or a network share;
// [Environment]::GetFolderPath('MyDocuments') reads the same value. macOS and others: ~/Documents.
export async function documentsFolder({ platform = process.platform, env = process.env, home = homedir(), query = regQuery } = {}) {
  if (platform === 'win32') {
    const shell = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer';
    const expandable = await query(`${shell}\\User Shell Folders`, 'Personal', env);
    const expanded = expandable && expandWindowsVariables(expandable, env);
    if (expanded && !expanded.includes('%')) return expanded;
    const plain = await query(`${shell}\\Shell Folders`, 'Personal', env);
    if (plain) return plain;
  }
  return join(home, 'Documents');
}

export async function defaultReaderFolder(context) {
  return join(await documentsFolder(context), FOLDER_NAME);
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
  const realRoot = await realpath(root);
  const real = await realpath(path);
  if (!inside(realRoot, real)) throw Object.assign(new Error('outside the folder'), { code: 'EOUTSIDE' });
  const before = await lstat(path);
  if (!before.isFile()) throw Object.assign(new Error('not a file'), { code: 'ENOTFILE' });
  const bytes = await readFile(real);
  const after = await lstat(path);
  if (after.size !== before.size || after.mtimeMs !== before.mtimeMs || bytes.length !== after.size) {
    throw Object.assign(new Error('changed while read'), { code: 'ECHANGING' });
  }
  return { bytes, size: after.size, mtimeMs: after.mtimeMs };
}
