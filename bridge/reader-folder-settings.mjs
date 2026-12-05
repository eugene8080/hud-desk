import * as fs from 'node:fs/promises';
import { homedir } from 'node:os';
import { posix, win32 } from 'node:path';

export class FolderError extends Error {
  constructor(key, reason) { super(reason); this.key = key; }
}

const fail = (key, reason) => { throw new FolderError(key, reason); };

// Check every component before realpath can hide a link or junction. Apply the same policy to
// the canonical path so aliases such as Windows short names cannot bypass the protected folders.
// library (2026-12-05, bridge/reader-library.mjs): the path is a read-only library folder. On macOS the sync clients
// (OneDrive, Dropbox, Google Drive) keep their folders in ~/Library/CloudStorage/<provider>, so a folder below that one
// is allowed although it sits in ~/Library; nothing else in ~/Library is. The Reader folder (which imports) and the
// export folder (which is written) never pass this flag.
export async function validateReaderFolder(input, { create = false, repo, platform = process.platform,
  env = process.env, home = homedir(), io = fs, library = false } = {}) {
  const windows = platform === 'win32';
  const paths = windows ? win32 : posix;
  const separators = windows ? /[\\/]+/ : /\/+/;
  const rootOf = path => paths.parse(path).root;
  const partsOf = path => path.slice(rootOf(path).length).split(separators).filter(Boolean);
  if (typeof input !== 'string' || input.length > 32767 || !paths.isAbsolute(input) || /[\u0000-\u001f\u007f-\u009f]/.test(input) ||
      (windows && !/^(?:[a-z]:[\\/]|\\\\[^\\/?\.][^\\/]*[\\/][^\\/]+)/i.test(input))) {
    fail('absolute', 'Enter a full absolute path.');
  }
  const share = windows && /^\\\\[^\\/]+[\\/]([^\\/]+)/.exec(input)?.[1];
  if (share && /^(?:[a-z]|admin|ipc|print)\$$/i.test(share)) fail('system', 'Administrative shares are not allowed.');
  if ([...partsOf(input), ...(share ? [share] : [])].some(part => part.startsWith('.') || (windows && /[ .]$/.test(part)))) {
    fail('hidden', 'Dot-folders, relative path steps and ambiguous folder names are not allowed.');
  }
  const blocked = windows
    ? [env.SystemRoot, env.windir, env.ProgramFiles, env['ProgramFiles(x86)'], env.ProgramW6432, env.ProgramData,
      env.LOCALAPPDATA, env.APPDATA].filter(path => path && paths.isAbsolute(path))
    : ['/System', '/Applications', '/Library', '/Network', '/bin', '/dev', '/etc', '/sbin', '/usr', '/opt',
      ...(platform === 'darwin' ? ['/private', '/var', '/tmp', '/cores'] : [])];
  const contains = (a, b) => {
    const rel = paths.relative(platform === 'darwin' ? a.toLowerCase() : a, platform === 'darwin' ? b.toLowerCase() : b);
    return !rel || (!paths.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + paths.sep));
  };
  const cloudRoot = library && platform === 'darwin' ? paths.join(home, 'Library', 'CloudStorage') : null;
  // Strictly below ~/Library/CloudStorage (a provider's folder or deeper), compared as contains() compares on macOS.
  const inCloudStorage = path => !!cloudRoot && contains(cloudRoot, path) && paths.relative(cloudRoot.toLowerCase(), path.toLowerCase()) !== '';
  const check = path => {
    const parts = partsOf(path);
    const names = parts.map(part => part.toLowerCase());
    if (!parts.length || (!windows && names[0] === 'volumes' && parts.length <= 2)) fail('root', 'Drive and volume roots are not allowed.');
    if (parts.some(part => part.startsWith('.'))) fail('hidden', 'Dot-folders are not allowed.');
    if (windows && parts.some(part => /[:*?"<>|]/.test(part) || /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(part))) {
      fail('absolute', 'Enter a valid absolute folder path.');
    }
    if (contains(path, home)) fail('profile', 'The user profile or a folder containing it is not allowed.');
    if (names.includes(windows ? 'appdata' : 'library') && !inCloudStorage(path)) fail('profileData', 'AppData and Library folders are not allowed.');
    if (repo && (contains(repo, path) || contains(path, repo))) fail('repo', 'The HUD Desk repo and folders containing it are not allowed.');
    const top = windows && names[0];
    if (blocked.some(root => contains(root, path) || contains(path, root)) ||
        ['windows', 'windows.old', 'program files', 'program files (x86)', 'programdata', 'system volume information', '$recycle.bin', 'perflogs', 'recovery'].includes(top)) {
      fail('system', 'System and program folders are not allowed.');
    }
  };
  const path = paths.resolve(input);
  check(path);
  let current = rootOf(path);
  const parts = partsOf(path);
  let missing = false;
  for (const [index, part] of parts.entries()) {
    current = paths.join(current, part);
    const info = await io.lstat(current).catch(error => {
      if (error?.code === 'ENOENT') return null;
      fail('unreadable', 'The bridge cannot read this folder.');
    });
    if (!info) {
      if (index !== parts.length - 1) fail('parent', 'The parent folder must already exist.');
      if (!create) fail('missing', 'This folder does not exist.');
      missing = true;
      break;
    }
    if (info.isSymbolicLink()) fail('link', 'Paths through symbolic links or junctions are not allowed.');
    if (!info.isDirectory()) fail('directory', 'This path must be a directory.');
  }
  const canonical = target => io.realpath(target).catch(() => fail('unreadable', 'The bridge cannot read this folder.'));
  if (missing) {
    const parent = paths.dirname(path);
    check(paths.join(await canonical(parent), paths.basename(path)));
    // A single, exclusive mkdir leaves existing folders and missing ancestors alone.
    await io.mkdir(path).catch(() => fail('create', 'The bridge could not create a new folder at this path.'));
    return validateReaderFolder(path, { repo, platform, env, home, io });
  }
  const real = await canonical(path);
  check(real);
  const handle = await io.opendir(real).catch(() => fail('unreadable', 'The bridge cannot read this folder.'));
  await handle.close();
  return real;
}
