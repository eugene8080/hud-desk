import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { workspaceBoard } from '../bridge/orca-board.mjs';
import { createBridge } from '../bridge/server.mjs';

const token = 'board-test';
const statuses = [
  { id: 'custom-qa', label: 'QA / device check' },
  { id: 'todo', label: 'Next' },
  { id: 'completed', label: 'Shipped' },
];
const repos = [{ id: 'repo-1', displayName: 'Sample project' }];
const rows = [
  { id: 'task', identity: 'task/seed', repoId: 'repo-1', displayName: 'Test sync', workspaceStatus: 'todo',
    branch: 'test-sync', lastActivityAt: 123, linkedPR: 14, isUnread: true },
  { id: 'pin', repoId: 'repo-1', displayName: 'Audit', workspaceStatus: 'custom-qa', isPinned: true },
  { id: 'archived', repoId: 'repo-1', displayName: 'Old task', workspaceStatus: 'todo', isArchived: true },
  { id: 'obsolete', repoId: 'repo-1', displayName: 'Old lane', workspaceStatus: 'retired' },
];
const snapshot = {
  worktrees: [{ worktreeId: 'folder:external', workspaceKind: 'folder', displayName: 'Scratch workspace', workspaceStatus: 'completed' }],
  threads: [{ workspaceId: 'task', state: 'busy' }, { workspaceId: 'task', state: 'idle', needsYouAt: 30 }],
};

test('board preserves custom labels, order and empty lanes and projects live Coding state onto cards', () => {
  const { lanes } = workspaceBoard({ worktrees: rows, statuses: [...statuses, { id: 'empty-lane', label: 'Empty lane' }], repos }, snapshot);
  assert.deepEqual(lanes.map(lane => [lane.id, lane.label, lane.cards.map(card => card.id)]), [
    [null, 'Pinned', ['pin']],
    ['custom-qa', 'QA / device check', []],
    ['todo', 'Next', ['task']],
    ['completed', 'Shipped', ['folder:external']],
    ['empty-lane', 'Empty lane', []],
    ['retired', 'retired', ['obsolete']],
  ]);
  assert.equal(lanes[0].movable, false);
  assert.equal(lanes.at(-1).movable, false);
  assert.deepEqual(lanes[2].cards[0], {
    id: 'task', selector: 'identity:task/seed', project: 'Sample project', name: 'Test sync', branch: 'test-sync',
    status: 'todo', pinned: false, unread: true, lastActivityAt: 123, agentState: 'waiting', linkedPR: 14,
  });
  assert.equal(lanes[3].cards[0].selector, 'folder:external');
});

test('CLI-only board keeps observed cards visible without offering unverified move destinations', () => {
  const { lanes } = workspaceBoard({ worktrees: rows, repos }, snapshot);
  assert.deepEqual(lanes.map(lane => lane.id), [null, 'todo', 'in-progress', 'in-review', 'completed', 'custom-qa', 'retired']);
  assert.ok(lanes.every(lane => !lane.movable));
});

async function fixture(t) {
  const worktrees = structuredClone(rows);
  const writes = [];
  let reads = 0;
  const server = createBridge({
    token, privateHosts: [], mailConfig: null, beeperConfig: null, readerConfig: { enabled: false },
    localAgentsConfig: false, widgetConfig: { enabled: false },
    orcaClient: {
      listThreads: async ({ onWorktrees }) => { onWorktrees(snapshot.worktrees); return snapshot.threads; },
      readBoardWorkspaces: async () => { reads++; return { worktrees, statuses, repos }; },
      moveBoardWorkspace: async (selector, status) => {
        writes.push({ selector, status });
        if (selector !== 'identity:task/seed') throw new Error('fixture private refusal');
        worktrees.find(row => row.id === 'task').workspaceStatus = status;
      },
    },
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const get = (path, options) => fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, ...options,
  });
  return {
    get, writes, reads: () => reads,
    move: (input, options) => get('/api/coding/board/move', { method: 'POST', body: JSON.stringify(input), ...options }),
  };
}

test('board and move require the pairing token and refuse unknown IDs, archived cards and extra fields', async t => {
  const { move, writes, get } = await fixture(t);
  assert.equal((await get('/api/coding/board', { headers: {} })).status, 401);
  assert.equal((await move({ id: 'task', status: 'custom-qa' }, { headers: {} })).status, 401);
  for (const [input, code] of [
    [{ id: 'task', status: 'retired' }, 400],
    [{ id: 'task', status: 'nonexistent' }, 400],
    [{ id: 'task', status: null }, 400],
    [{ id: 'task', status: 'custom-qa', isArchived: true }, 400],
    [{ id: 'archived', status: 'custom-qa' }, 404],
    [{ id: 'identity:task/seed', status: 'custom-qa' }, 404],
  ]) assert.equal((await move(input)).status, code);
  assert.equal((await move({}, { body: '{broken' })).status, 400);
  assert.deepEqual(writes, []);
});

test('bridge advertises the board, caches reads, invalidates after a move and surfaces refusals without replay', async t => {
  const { get, move, reads, writes } = await fixture(t);
  assert.equal((await (await get('/api/capabilities')).json()).codingBoard, true);
  const board = async () => (await (await get('/api/coding/board')).json()).lanes;
  await Promise.all([board(), board()]);
  await board();
  assert.equal(reads(), 1);
  assert.equal((await move({ id: 'task', status: 'todo' })).status, 200);
  assert.deepEqual(writes, []);
  const moved = await move({ id: 'task', status: 'custom-qa' });
  assert.equal(moved.status, 200);
  assert.deepEqual(await moved.json(), { id: 'task', status: 'custom-qa' });
  assert.equal((await board()).find(lane => lane.id === 'custom-qa').cards[0].id, 'task');
  const refused = await move({ id: 'pin', status: 'completed' });
  assert.equal(refused.status, 409);
  assert.deepEqual(await refused.json(), { error: 'board-move-unconfirmed' });
  assert.deepEqual(writes, [{ selector: 'identity:task/seed', status: 'custom-qa' }, { selector: 'id:pin', status: 'completed' }]);
  assert.equal((await board())[0].cards[0].status, 'custom-qa');
});
