export function activityState(agent) {
  const state = agent?.mainAgent?.state || agent?.state;
  if (['error', 'failure', 'failed'].includes(agent?.mainAgent?.outcome)) return 'attention';
  if (state === 'working') return 'working';
  if (['done', 'idle', 'waiting'].includes(state)) return 'waiting';
  if (['blocked', 'error', 'needs-attention'].includes(state)) return 'attention';
  return 'unknown';
}

// Orca's own read state for one agent row (`orca worktree ps`, agent.activity): `unread` is the bell
// in Orca's sidebar, `sortAt` the time of the row's latest activity on the PC's clock. Only fields
// Orca actually reported are returned, so rows from older Orca versions keep their old shape and the
// app falls back to its own "new output since opened" rule (app/src/coding-read.ts).
export function orcaReadState(agent) {
  const activity = agent?.activity;
  const fields = {};
  if (typeof activity?.unread === 'boolean') fields.unread = activity.unread;
  if (Number.isFinite(activity?.sortAt)) fields.activityAt = activity.sortAt;
  return fields;
}

// Agent activity (Eugene, 2026-12-02: "in orca I'm able to sort by 'agent activity' practically speaking
// them means that when a agent by their needs my attention or is recently finished it goes to the top").
// Orca's rule, read (read-only) from its installed renderer bundle, Orca 1.4 (app.asar.unpacked/out/renderer/
// assets): the sidebar's Sort by = 'Agent Activity' is ui.sortBy 'smart' ("Agents that need attention, then
// most recent activity."). Each WORKSPACE gets the most urgent class of its agents (store-*.js, the function
// that builds { cls, attentionTimestamp }; the class-5 default is { cls: 5, attentionTimestamp: 0 }):
//   1  an agent blocked or waiting (a permission prompt or a question), or a terminal title showing a
//      permission prompt; its time = when that state began (stateStartedAt)
//   2  an agent whose turn finished (state 'done', not cancelled or superseded) at most 30 min ago;
//      its time = the finish
//   3  an agent working; its time = the turn's start
//   4  'unverifiable': a working or waiting status gone stale on a live terminal
//   5  the rest
// A hook status counts only while fresh: updated at most 30 min ago (18e5 ms; a restored, unconfirmed one
// never). Workspaces compare by class (smart-sort-*.js compareSmart), then the newer class time, then the
// most recent activity (lastActivityAt; a new workspace's createdAt counts for 5 min), then the name.
//
// The bridge lists sessions (panes and chats), not workspaces, so it gives each row its own agent's class
// times on the PC's clock at listing time (the app compares them; the phone's clock never enters):
//   needsYouAt   Orca's class 1 from the hook status (blocked or waiting, fresh): stateStartedAt
//   finishedAt   Orca's class 2: done, not cancelled or superseded, finished at most 30 min ago
// Working is the row's state 'busy' (activityState). Not carried over: the title-only permission prompt (a
// pane with no hook status), class 4, the turn's start as the working time, and createdAt.
export const ATTENTION_WINDOW_MS = 30 * 60_000;
// Orca's 'cancellation' and 'superseded' outcomes (and an interrupted done row with no outcome) are not a
// finished turn; 'success', 'failure', 'interruption' and no outcome are.
function cancelled(agent) {
  const outcome = agent?.mainAgent?.outcome;
  if (outcome === undefined) return agent?.state === 'done' && agent?.interrupted === true;
  return outcome === 'cancellation' || outcome === 'superseded';
}
export function agentAttention(agent, now = Date.now()) {
  if (!agent || typeof agent !== 'object') return {};
  const started = agent.stateStartedAt, updated = agent.updatedAt;
  if (!Number.isFinite(started) || !Number.isFinite(updated)) return {};
  // Orca's freshness rule: a status updated more than 30 min ago says nothing about now.
  if (now - updated > ATTENTION_WINDOW_MS || agent.restoredUnconfirmed === true) return {};
  if (agent.state === 'blocked' || agent.state === 'waiting') return { needsYouAt: started };
  if (agent.state === 'done' && !cancelled(agent) && now - started <= ATTENTION_WINDOW_MS) return { finishedAt: started };
  return {};
}

export function reportedElapsed(lines, provider) {
  if (provider !== 'codex') return null;
  for (const raw of lines.slice(-20).reverse()) {
    const match = raw.trim().match(/^(?:[•⠁-⣿]\s*)?(?:Working|Thinking|Processing)\s*\(([^)]*)\)/u);
    if (!match) continue;
    const units = [...match[1].split('•')[0].matchAll(/(\d+)\s*([hms])\b/g)];
    if (!units.length) continue;
    return units.reduce((seconds, unit) => seconds + Number(unit[1]) * ({ h: 3600, m: 60, s: 1 }[unit[2]]), 0);
  }
  return null;
}
