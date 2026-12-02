// Names of the workspace a Coding session runs in: the repo, the child worktree (none in a repo's main
// checkout), and the workspace picker's label. Filtering always uses the workspace ID, never a name.
//
// Rows show '[repo/worktree/Agent]' (app/src/session-list.ts sessionAgentLabel; Eugene, 2026-12-01: "when
// I click on outside orca, its showing the work tree name like phone-lists instead of the repo name ...
// shouldn't it show the repo name and embedded worktree name?"). Orca panes and chats take both names from
// Orca's own worktree record; a plain CLI session outside Orca (bridge/local-agents.mjs) from
// localWorkspace() below, which finds the same names for the same folder.
import { createHash } from 'node:crypto';
import { lstat, readFile, stat } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { orcaProfileDir } from './platform.mjs';

// Orca's worktree record (`orca worktree ps`: repo, path, displayName, isMainWorktree) to the names.
// label: the picker's name, 'orca-glass' or 'orca-glass / phone-lists' (unchanged since the picker
// first told child worktrees apart). worktree: the child worktree's name as Orca shows it, or undefined.
export function workspaceLabels(workspace) {
  const path = String(workspace?.path || '').replaceAll('\\', '/').replace(/\/$/, '');
  const leaf = path.split('/').at(-1) || 'Workspace';
  const name = typeof workspace?.repo === 'string' && workspace.repo ? workspace.repo : leaf;
  const display = workspace?.displayName || leaf;
  const child = !!workspace && !workspace.isMainWorktree;
  return { name, label: child ? `${name} / ${display}` : name, ...(child ? { worktree: display } : {}) };
}

// A folder path in one comparable form: forward slashes, no trailing slash, no \\?\ prefix, and on
// Windows lower case (its file system ignores case).
export function folderKey(path, platform = process.platform) {
  const value = String(path || '').replace(/^\\\\\?\\/, '').replaceAll('\\', '/').replace(/\/+$/, '');
  return platform === 'win32' ? value.toLowerCase() : value;
}
const inside = (key, root) => key === root || (root !== '' && key.startsWith(`${root}/`));
// The workspace ID of a folder that is not one of Orca's worktrees. The same formula as before
// 2026-12-01 (bridge/local-agents.mjs), so a selection saved for a session's folder keeps working.
export function localWorkspaceId(folder, platform = process.platform) {
  const value = platform === 'win32' ? String(folder).toLowerCase().replaceAll('\\', '/') : String(folder);
  return 'local:' + createHash('sha256').update(value).digest('hex').slice(0, 20);
}
const leafOf = path => String(path).replaceAll('\\', '/').replace(/\/+$/, '').split('/').at(-1) || '';
const named = (repo, worktree, id) => ({ workspaceId: id, workspaceName: repo,
  ...(worktree ? { worktreeName: worktree } : {}), workspaceLabel: worktree ? `${repo} / ${worktree}` : repo });

// Git's own pointers, read as files (no git process per session): a main checkout has a .git folder;
// a linked worktree has a .git file 'gitdir: <repo>/.git/worktrees/<name>', and that folder's
// 'commondir' file names the repo's .git folder (git-worktree(1), gitrepository-layout(5)). A
// submodule's .git file points into .git/modules/ instead: it is its own repo, shown like a checkout.
const SMALL = 64 * 1024;
async function smallFile(io, path) {
  const info = await io.stat(path).catch(() => null);
  if (!info?.isFile() || info.size > SMALL) return null;
  return io.readFile(path, 'utf8').catch(() => null);
}
export async function gitWorkspace(folder, io = { lstat, stat, readFile }) {
  let dir = resolve(folder);
  for (let depth = 0; depth < 64; depth++) {
    const dotGit = join(dir, '.git');
    const info = await io.lstat(dotGit).catch(() => null);
    if (info?.isDirectory()) return { root: dir, repo: leafOf(dir) };
    if (info?.isFile()) {
      const pointer = /^gitdir:\s*(.+?)\s*$/m.exec(await smallFile(io, dotGit) || '')?.[1];
      if (!pointer) return { root: dir, repo: leafOf(dir) };
      const gitdir = resolve(dir, pointer);
      const common = await smallFile(io, join(gitdir, 'commondir'));
      const commonDir = common?.trim() ? resolve(gitdir, common.trim())
        : basename(dirname(gitdir)) === 'worktrees' ? dirname(dirname(gitdir)) : null;
      if (!commonDir) return { root: dir, repo: leafOf(dir) };
      // A normal repo keeps its objects in <repo>/.git; a bare one is the folder itself ('repo.git').
      const repoRoot = basename(commonDir) === '.git' ? dirname(commonDir) : commonDir;
      const repo = leafOf(repoRoot).replace(/\.git$/i, '') || leafOf(dir);
      return folderKey(repoRoot) === folderKey(dir) ? { root: dir, repo } : { root: dir, repo, worktree: leafOf(dir) };
    }
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
  return null;
}

// What Orca itself recorded on this PC (profile folder, read only): worktrees whose removal it started
// (orca-worktree-removals.json: worktreePath, repoPath; a removal that failed half way stays listed),
// and the folder it creates worktrees in (orca-data.json settings.workspaceDir, nested by repo unless
// settings.nestWorkspaces is false: <workspaceDir>/<repo>/<worktree>). Missing or unreadable files give
// nothing; the shapes are checked, never trusted.
export async function readOrcaRecords(profile = orcaProfileDir(), io = { stat, readFile }) {
  const json = async name => {
    const path = join(profile, name);
    const info = await io.stat(path).catch(() => null);
    if (!info?.isFile() || info.size > 32 * 1024 * 1024) return null;
    try { return JSON.parse(await io.readFile(path, 'utf8')); } catch { return null; }
  };
  const [removals, data] = await Promise.all([json('orca-worktree-removals.json'), json('orca-data.json')]);
  const removed = (Array.isArray(removals?.removals) ? removals.removals : [])
    .filter(r => typeof r?.worktreePath === 'string' && r.worktreePath && typeof r.repoPath === 'string' && r.repoPath)
    .map(r => ({ worktreePath: r.worktreePath, repoPath: r.repoPath }));
  const settings = data?.settings;
  const workspaceDir = typeof settings?.workspaceDir === 'string' && settings.workspaceDir && settings.nestWorkspaces !== false
    ? settings.workspaceDir : null;
  return { removed, workspaceDir };
}

// The names of a plain CLI session's folder (its recorded start folder), in this order:
//  1. one of Orca's worktrees contains it: Orca's names and Orca's worktree ID, so the workspace
//     picker lists the session under the same entry as that worktree's Orca panes;
//  2. the folder exists: git's pointers (a linked worktree names its repo through its .git file);
//  3. the folder is gone (a worktree retired after the session): Orca's removal record, else Orca's
//     folder layout <workspaces folder>/<repo>/<worktree> (the setting, or the layout the live child
//     worktrees show; no user path is assumed);
//  4. else the folder's own name, as before 2026-12-01.
// worktrees: `orca worktree ps` records (may be empty); records: readOrcaRecords() or a function giving it
// (read only when step 3 needs it).
export async function localWorkspace(cwd, { worktrees = [], records = readOrcaRecords, io, platform = process.platform } = {}) {
  const key = folderKey(cwd, platform);
  const local = (Array.isArray(worktrees) ? worktrees : []).filter(w => typeof w?.path === 'string' && w.path &&
    typeof w.worktreeId === 'string' && (!w.hostId || w.hostId === 'local') && !w.isArchived);
  const owner = local.filter(w => inside(key, folderKey(w.path, platform)))
    .sort((a, b) => folderKey(b.path, platform).length - folderKey(a.path, platform).length)[0];
  if (owner) {
    const labels = workspaceLabels(owner);
    return named(labels.name, labels.worktree, owner.worktreeId);
  }
  const exists = await (io?.stat ?? stat)(cwd).then(s => s.isDirectory(), () => false);
  if (exists) {
    const git = await gitWorkspace(cwd, io).catch(() => null);
    if (git) return named(git.repo, git.worktree, localWorkspaceId(git.root, platform));
  }
  // Gone, or no longer a git folder (Orca can leave a retired worktree's emptied folder behind when a
  // program holds it open): what Orca recorded.
  let known = null;
  try { known = await (typeof records === 'function' ? records() : records); } catch { known = null; }
  const removal = (known?.removed ?? []).filter(r => inside(key, folderKey(r.worktreePath, platform)))
    .sort((a, b) => b.worktreePath.length - a.worktreePath.length)[0];
  if (removal) return named(leafOf(removal.repoPath), leafOf(removal.worktreePath), localWorkspaceId(removal.worktreePath, platform));
  // Workspaces folders: Orca's setting, and the grandparent of each live child worktree that sits in
  // a folder named after its repo.
  const roots = new Set([known?.workspaceDir, ...local.filter(w => !w.isMainWorktree && typeof w.repo === 'string' &&
    folderKey(leafOf(dirname(w.path)), platform) === folderKey(w.repo, platform)).map(w => dirname(dirname(w.path)))]
    .filter(Boolean).map(root => folderKey(root, platform)));
  for (let dir = cwd, depth = 0; roots.size && depth < 64; depth++) {
    const parent = dirname(dir);
    if (parent === dir) break;
    if (roots.has(folderKey(dirname(parent), platform))) return named(leafOf(parent), leafOf(dir), localWorkspaceId(dir, platform));
    dir = parent;
  }
  return named(leafOf(cwd) || 'Workspace', undefined, localWorkspaceId(cwd, platform));
}
