import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gitWorkspace, localWorkspace, localWorkspaceId, readOrcaRecords, workspaceLabels } from '../bridge/workspace-label.mjs';

test('session labels use project names while workspace picker disambiguates child worktrees', () => {
  assert.deepEqual(workspaceLabels({ repo: 'porttracker', path: 'D:/dev/porttracker', displayName: 'main', isMainWorktree: true }), { name: 'porttracker', label: 'porttracker' });
  // A child worktree also names its worktree for the Coding row ('[orca-glass/workspace-filter/Claude]').
  assert.deepEqual(workspaceLabels({ repo: 'orca-glass', path: 'C:/workspaces/orca-glass/filter', displayName: 'workspace-filter', isMainWorktree: false }),
    { name: 'orca-glass', label: 'orca-glass / workspace-filter', worktree: 'workspace-filter' });
});

test('missing metadata and Windows separators retain safe nonempty workspace labels', () => {
  assert.deepEqual(workspaceLabels({ path: 'D:\\dev\\example', isMainWorktree: true }), { name: 'example', label: 'example' });
  assert.equal(workspaceLabels(undefined).name, 'Workspace');
  assert.equal(workspaceLabels(undefined).worktree, undefined);
});

// Plain CLI sessions outside Orca (Eugene, 2026-12-01: "when I click on outside orca, its showing the
// work tree name like phone-lists instead of the repo name ... shouldn't it show the repo name and
// embedded worktree name?"). Synthetic folders in a temp dir; invented repo and worktree names.
async function layout(t) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'hud-desk-ws-')));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const repo = join(dir, 'repos', 'sample-repo');
  const workspaces = join(dir, 'workspaces');
  const tree = join(workspaces, 'sample-repo', 'feature-x');
  await mkdir(join(repo, '.git', 'worktrees', 'feature-x'), { recursive: true });
  await mkdir(join(repo, 'src'), { recursive: true });
  await mkdir(join(tree, 'app'), { recursive: true });
  // git worktree add writes these two pointers (gitrepository-layout(5)).
  await writeFile(join(tree, '.git'), `gitdir: ${join(repo, '.git', 'worktrees', 'feature-x')}\n`);
  await writeFile(join(repo, '.git', 'worktrees', 'feature-x', 'commondir'), '../..\n');
  return { dir, repo, workspaces, tree };
}
const none = async () => null;

test('a live folder: the main checkout names its repo; a linked worktree names repo and worktree through git', async t => {
  const { repo, tree } = await layout(t);
  assert.deepEqual(await localWorkspace(join(repo, 'src'), { records: none }),
    { workspaceId: localWorkspaceId(repo), workspaceName: 'sample-repo', workspaceLabel: 'sample-repo' });
  assert.deepEqual(await localWorkspace(join(tree, 'app'), { records: none }),
    { workspaceId: localWorkspaceId(tree), workspaceName: 'sample-repo', worktreeName: 'feature-x', workspaceLabel: 'sample-repo / feature-x' });
  // Without a commondir file the worktree's git folder still lies in <repo>/.git/worktrees/<name>.
  await rm(join(repo, '.git', 'worktrees', 'feature-x', 'commondir'));
  assert.deepEqual(await gitWorkspace(tree), { root: tree, repo: 'sample-repo', worktree: 'feature-x' });
  // The main checkout's ID is the formula used before 2026-12-01, so a saved selection keeps working.
  assert.match(localWorkspaceId(repo), /^local:[0-9a-f]{20}$/);
});

test('a folder in one of Orca\'s worktrees takes Orca\'s names and worktree ID, so the picker groups it with the worktree\'s panes', async t => {
  const { tree } = await layout(t);
  const worktrees = [
    { worktreeId: 'repo-1::main', path: join(tree, '..', '..', '..', 'repos', 'sample-repo'), repo: 'sample-repo', displayName: 'main', isMainWorktree: true, hostId: 'local' },
    { worktreeId: 'repo-1::feature', path: tree.replaceAll('\\', '/'), repo: 'sample-repo', displayName: 'Feature X', isMainWorktree: false, hostId: 'local' },
    { worktreeId: 'remote::x', path: tree, repo: 'elsewhere', isMainWorktree: true, hostId: 'ssh-box' },
  ];
  assert.deepEqual(await localWorkspace(join(tree, 'app'), { worktrees, records: none }),
    { workspaceId: 'repo-1::feature', workspaceName: 'sample-repo', worktreeName: 'Feature X', workspaceLabel: 'sample-repo / Feature X' });
});

test('a retired worktree (its folder gone): Orca\'s removal record, else Orca\'s workspaces folder layout', async t => {
  const { dir, repo, workspaces } = await layout(t);
  const gone = join(workspaces, 'sample-repo', 'retired-branch');
  // Orca's own record of the removal names the repo.
  const elsewhere = join(dir, 'moved', 'odd-place');
  assert.deepEqual(await localWorkspace(elsewhere, { records: { removed: [{ worktreePath: elsewhere, repoPath: repo }], workspaceDir: null } }),
    { workspaceId: localWorkspaceId(elsewhere), workspaceName: 'sample-repo', worktreeName: 'odd-place', workspaceLabel: 'sample-repo / odd-place' });
  // Orca's workspaces folder setting: <folder>/<repo>/<worktree>; a session started in a subfolder too.
  const fromSetting = await localWorkspace(join(gone, 'app'), { records: async () => ({ removed: [], workspaceDir: workspaces }) });
  assert.deepEqual(fromSetting, { workspaceId: localWorkspaceId(gone), workspaceName: 'sample-repo', worktreeName: 'retired-branch', workspaceLabel: 'sample-repo / retired-branch' });
  // No records: the layout the live child worktrees show.
  const live = [{ worktreeId: 'repo-1::feature', path: join(workspaces, 'sample-repo', 'feature-x'), repo: 'sample-repo', isMainWorktree: false }];
  assert.equal((await localWorkspace(gone, { worktrees: live, records: none })).worktreeName, 'retired-branch');
  // Nothing known: the folder's own name, as before.
  assert.deepEqual(await localWorkspace(join(dir, 'nowhere', 'loose-folder'), { records: none }),
    { workspaceId: localWorkspaceId(join(dir, 'nowhere', 'loose-folder')), workspaceName: 'loose-folder', workspaceLabel: 'loose-folder' });
  // A records reader that fails is the same as none.
  assert.equal((await localWorkspace(join(dir, 'nowhere', 'x'), { records: async () => { throw new Error('unreadable'); } })).workspaceName, 'x');
});

test('Orca\'s profile records are read for their shapes only', async t => {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'hud-desk-orca-profile-')));
  t.after(() => rm(dir, { recursive: true, force: true }));
  assert.deepEqual(await readOrcaRecords(dir), { removed: [], workspaceDir: null });
  await writeFile(join(dir, 'orca-worktree-removals.json'), JSON.stringify({ version: 1, removals: [
    { worktreePath: 'X:/workspaces/sample-repo/old', repoPath: 'X:/repos/sample-repo', branch: 'b', failure: 'locked' },
    { worktreePath: 42 }, null, { repoPath: 'X:/repos/sample-repo' }] }));
  await writeFile(join(dir, 'orca-data.json'), JSON.stringify({ settings: { workspaceDir: 'X:/workspaces', nestWorkspaces: true }, repos: [] }));
  assert.deepEqual(await readOrcaRecords(dir), { removed: [{ worktreePath: 'X:/workspaces/sample-repo/old', repoPath: 'X:/repos/sample-repo' }], workspaceDir: 'X:/workspaces' });
  // Worktrees not nested by repo: the folder alone cannot name the repo.
  await writeFile(join(dir, 'orca-data.json'), JSON.stringify({ settings: { workspaceDir: 'X:/workspaces', nestWorkspaces: false } }));
  assert.equal((await readOrcaRecords(dir)).workspaceDir, null);
  await writeFile(join(dir, 'orca-data.json'), '{ not json');
  assert.equal((await readOrcaRecords(dir)).workspaceDir, null);
});
