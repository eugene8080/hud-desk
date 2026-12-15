const DEFAULT_LANES = [
  ['todo', 'Todo'], ['in-progress', 'In progress'], ['in-review', 'In review'], ['completed', 'Done'],
].map(([id, label]) => ({ id, label }));

export class BoardError extends Error {
  constructor(code, status) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export function workspaceBoard({ worktrees, statuses, repos }, snapshot) {
  const labels = new Map(DEFAULT_LANES.map(lane => [lane.id, lane.label]));
  const configured = new Map((Array.isArray(statuses) ? statuses : [])
    .filter(lane => typeof lane?.id === 'string' && lane.id && typeof lane.label === 'string' && lane.label)
    .map(lane => [lane.id, lane.label]));
  const definitions = configured.size ? configured : labels;
  // Without Orca's lane configuration we can still display status IDs, but
  // Orca's setter can persist an unknown ID even when it returns a warning.
  const lanes = new Map([...definitions].map(([id, label]) => [id, { id, label, movable: configured.has(id), cards: [] }]));
  const pinned = { id: null, label: 'Pinned', movable: false, cards: [] };
  const projects = new Map(repos.map(repo => [repo.id, repo.displayName]));
  const summaries = new Map(snapshot.worktrees.map(workspace => [workspace.worktreeId, workspace]));
  const states = new Map();
  const rank = ['none', 'idle', 'working', 'waiting'];
  for (const thread of snapshot.threads) {
    const state = thread.needsYouAt ? 'waiting' : thread.state === 'busy' ? 'working' : thread.state === 'idle' ? 'idle' : 'none';
    if (rank.indexOf(state) > rank.indexOf(states.get(thread.workspaceId) ?? 'none')) states.set(thread.workspaceId, state);
  }
  // Some Orca builds return folder workspaces only in their orchestration listing.
  const rows = new Map(worktrees.map(row => [row.id, row]));
  for (const row of snapshot.worktrees) {
    if (row.workspaceKind === 'folder' && !rows.has(row.worktreeId)) rows.set(row.worktreeId, { ...row, id: row.worktreeId, isUnread: row.unread });
  }
  for (const row of rows.values()) {
    if (typeof row.id !== 'string' || !row.id || row.isArchived || row.isBare) continue;
    const status = typeof row.workspaceStatus === 'string' && row.workspaceStatus ? row.workspaceStatus : definitions.keys().next().value;
    if (!lanes.has(status)) lanes.set(status, { id: status, label: labels.get(status) ?? status, movable: false, cards: [] });
    const leaf = String(row.path ?? '').split(/[\\/]/).filter(Boolean).at(-1) ?? 'Workspace';
    const project = summaries.get(row.id)?.repo || projects.get(row.repoId) || row.displayName || leaf;
    const selector = row.id.startsWith('folder:') ? row.id : row.identity ? `identity:${row.identity}` : `id:${row.id}`;
    const card = {
      id: row.id, selector, project, name: row.displayName || leaf, branch: row.branch || '', status,
      pinned: row.isPinned === true, unread: row.isUnread === true,
      lastActivityAt: Number.isFinite(row.lastActivityAt) ? row.lastActivityAt : null,
      agentState: states.get(row.id) ?? 'none', linkedPR: row.linkedPR ?? null,
    };
    (card.pinned ? pinned : lanes.get(status)).cards.push(card);
  }
  return { lanes: [...(pinned.cards.length ? [pinned] : []), ...lanes.values()] };
}

export function createOrcaBoard(orca, sessionSnapshot, ttl) {
  let cached, pending, listedAt = -Infinity;
  function read(fresh = false) {
    if (!fresh && cached && Date.now() - listedAt < ttl) return Promise.resolve(cached);
    return pending ??= Promise.all([orca.readBoardWorkspaces(), sessionSnapshot()])
      .then(([workspaces, snapshot]) => {
        cached = workspaceBoard(workspaces, snapshot);
        listedAt = Date.now();
        return cached;
      }, () => { throw new BoardError('orca-unavailable', 503); })
      .finally(() => { pending = undefined; });
  }
  return {
    async read() {
      if (!cached) return read();
      void read().catch(() => {});
      return cached;
    },
    async move(input) {
      if (!input || typeof input.id !== 'string' || !input.id || typeof input.status !== 'string' || !input.status ||
          Object.keys(input).some(key => key !== 'id' && key !== 'status')) throw new BoardError('bad-board-move', 400);
      const { lanes } = await read(true);
      if (!lanes.some(lane => lane.id === input.status && lane.movable)) throw new BoardError('unknown-board-status', 400);
      const card = lanes.flatMap(lane => lane.cards).find(row => row.id === input.id);
      if (!card) throw new BoardError('unknown-board-workspace', 404);
      if (card.status !== input.status) {
        try { await orca.moveBoardWorkspace(card.selector, input.status); }
        catch { throw new BoardError('board-move-unconfirmed', 409); }
        finally {
          await pending?.catch(() => {});
          cached = undefined;
        }
      }
      return { id: card.id, status: input.status };
    },
  };
}
