// Shared by the glasses pickers and the phone page, so both always list the same
// agents and workspaces in the same order. Pure: no bridge, storage or DOM access.
import type { Thread, Workspace } from './api';
import { t as tr, type Key } from './i18n';

// Sessions: All, Orca Panes, Unattached (Eugene, 2026-11-30: "we need a toggle to show only orca
// sessions or sessions outside orca. because there are a lot of background sessions I cannot see
// that are clogging up the sessions list"; renamed from Orca / Outside Orca on 2026-12-01: "would it
// be more accurate on the app and g2 to call it All, Orca Panes, Unattached?"). Since 1.0.92 the
// bridge also lists the plain Claude Code and Codex sessions it finds on the PC outside Orca
// (bridge/local-agents.mjs), many of them background runs. One saved setting ('view-origin'), shared
// by the glasses and the phone, applied before the agent and workspace filters. The saved values stay
// 'orca' and 'outside', so a choice saved before the rename keeps its meaning.
export type SessionOrigin = 'all' | 'orca' | 'outside';
export const SESSION_ORIGINS: readonly SessionOrigin[] = ['all', 'orca', 'outside'];
export const SESSION_ORIGIN_KEY = 'view-origin';
// The option's name in the active language ('All', 'Orca Panes', 'Unattached').
export const ORIGIN_LABEL: Readonly<Record<SessionOrigin, Key>> = { all: 'originAll', orca: 'originOrca', outside: 'originOutside' };
export const originLabel = (origin: SessionOrigin) => tr(ORIGIN_LABEL[origin]);
// A saved value that is not one of the three (nothing saved, an older app, a corrupt value) is All:
// the list as it was before the setting existed.
export const parseSessionOrigin = (value: unknown): SessionOrigin =>
  typeof value === 'string' && (SESSION_ORIGINS as readonly string[]).includes(value) ? value as SessionOrigin : 'all';
// The pickers' toggle row shows all three choices, the current one in square brackets (Eugene,
// 2026-11-30: "on the G2 can you show sessions in a row like Sessions : All [Orca] Outside Orca with
// the square brackets indicating the selection"): 'Sessions: All [Orca Panes] Unattached'.
export const originToggleRow = (origin: SessionOrigin) => tr('sessionsToggle',
  SESSION_ORIGINS.map(option => option === origin ? `[${originLabel(option)}]` : originLabel(option)).join(' '));
// A click on the toggle row: All -> Orca Panes -> Unattached -> All.
export const nextSessionOrigin = (origin: SessionOrigin): SessionOrigin =>
  SESSION_ORIGINS[(SESSION_ORIGINS.indexOf(origin) + 1) % SESSION_ORIGINS.length];

// Where a row comes from, read from its bridge handle (the bridge's own prefixes):
//   'local:'  a plain Claude Code / Codex session outside Orca (bridge/local-agents.mjs isLocalAgent)
//   'hermes:' a Hermes session from the Hermes gateway (bridge/hermes.mjs isHermes)
//   'chat:'   an Orca chat (bridge/orca-chats.mjs CHAT_PREFIX)
//   anything else: an Orca terminal pane (Orca's own terminal handle)
export type SessionSource = 'orca-terminal' | 'orca-chat' | 'local' | 'hermes';
export function sessionSource(handle: string): SessionSource {
  if (handle.startsWith('local:')) return 'local';
  if (handle.startsWith('hermes:')) return 'hermes';
  if (handle.startsWith('chat:')) return 'orca-chat';
  return 'orca-terminal';
}
// Orca Panes = Orca's terminal panes and chats. Unattached = everything else: the plain CLI sessions
// and Hermes. Hermes counts as unattached: it is its own app (Hermes Desktop, its bots and scheduled
// jobs) and the bridge reads it from the Hermes gateway.
export const inOrca = (t: Pick<Thread, 'handle'>) => { const source = sessionSource(t.handle); return source === 'orca-terminal' || source === 'orca-chat'; };
export const inOrigin = (t: Pick<Thread, 'handle'>, origin: SessionOrigin) => origin === 'all' || (origin === 'orca') === inOrca(t);
export const originThreads = <T extends Pick<Thread, 'handle'>>(threads: T[], origin: SessionOrigin): T[] =>
  origin === 'all' ? threads : threads.filter(t => inOrigin(t, origin));

// Filter by Agent lists All agents, Claude, Codex, other discovered agents, then Hermes Agent.
// Under Orca Panes or Unattached only the agents with sessions there are offered (Claude and Codex
// too); the saved choice still stays, so it can be seen and changed.
// The Hermes Agent row: always under All (as before); under Orca Panes or Unattached when Hermes has
// sessions there (never under Orca) or it is the saved choice.
const hermesOffered = (threads: Thread[], viewProvider: string, origin: SessionOrigin) =>
  origin === 'all' || viewProvider === 'hermes' || originThreads(threads, origin).some(t => t.agent === 'hermes');

export function filterAgents(threads: Thread[], viewProvider: string, origin: SessionOrigin = 'all'): string[] {
  const seen = new Set([...originThreads(threads, origin).map(t => t.agent), viewProvider]);
  const primary = ['claude', 'codex'].filter(id => origin === 'all' || seen.has(id));
  const others = [...seen].filter(id => id && !['all', 'claude', 'codex', 'hermes'].includes(id));
  return ['all', ...primary, ...others, ...(hermesOffered(threads, viewProvider, origin) ? ['hermes'] : [])];
}

export const matchesAgent = (thread: Pick<Thread, 'agent'>, provider: string) => provider === 'all' || thread.agent === provider;
export const agentFilterName = (id: string, agentName: (id: string) => string) =>
  id === 'all' ? tr('allAgents') : id === 'hermes' ? 'Hermes Agent' : agentName(id);
export type WorkspaceScope = 'orca' | 'hermes';
export type WorkspaceSelections = Record<WorkspaceScope, Set<string> | null>;
const workspaceScope = (thread: Pick<Thread, 'agent'>): WorkspaceScope => thread.agent === 'hermes' ? 'hermes' : 'orca';
export const workspaceScopes = (provider: string): WorkspaceScope[] =>
  provider === 'all' ? ['orca', 'hermes'] : [provider === 'hermes' ? 'hermes' : 'orca'];

// Each session uses the saved workspace selection for its group. A null selection includes
// all workspaces in that group, even when the other group has explicit picks.
export function codingThreads(threads: Thread[], origin: SessionOrigin, viewProvider: string, workspaces: WorkspaceSelections): Thread[] {
  return originThreads(threads, origin).filter(thread => {
    const chosen = workspaces[workspaceScope(thread)];
    return matchesAgent(thread, viewProvider) && (chosen === null || !!thread.workspaceId && chosen.has(thread.workspaceId));
  });
}

// Preserve an explicit "None". If a previously nonempty filter loses all its IDs, restore "All".
export function pruneFilter(picks: Set<string> | null, offered: Iterable<string>): Set<string> | null {
  if (!picks?.size) return picks;
  const ids = new Set(offered);
  const valid = new Set([...picks].filter(id => ids.has(id)));
  return valid.size === picks.size ? picks : valid.size ? valid : null;
}

export const availableAgent = (threads: Thread[], provider: string) =>
  filterAgents(threads, 'all').includes(provider) ? provider : 'all';

export function availableWorkspaces(threads: Thread[], catalog: Workspace[], scope: WorkspaceScope): string[] {
  const hermes = scope === 'hermes';
  return [
    ...catalog.filter(workspace => !!workspace.hermes === hermes).map(workspace => workspace.id),
    ...threads.flatMap(thread => thread.workspaceId && (thread.agent === 'hermes') === hermes ? [thread.workspaceId] : []),
  ];
}

export const RECENT_WORKSPACES = 4;
export type PickerRow = [id: string, name: string];
export type PickerSection = { title?: string; rows: PickerRow[] };

// Orca: Recent workspaces (four most recently active), then Other workspaces
// (alphabetical). Hermes (not part of Orca): Bots, Sessions, Scheduled jobs, as in
// Hermes Desktop. Saved selections that no longer exist are listed last as
// Unavailable so they can be cleared. Empty sections are dropped.
// Under Orca Panes or Unattached only the workspaces with sessions there are listed (a catalog entry
// with none is left out); a saved one without is listed as Unavailable, as above.
export function workspaceSections(threads: Thread[], catalog: Workspace[], provider: string,
  chosen: WorkspaceSelections, knownNames: Map<string, string>, origin: SessionOrigin):
  (PickerSection & { scope: WorkspaceScope })[] {
  const visible = originThreads(threads, origin);
  const sections = workspaceScopes(provider).flatMap(scope =>
    workspaceGroupSections(visible, catalog, scope, origin).map(section => ({ ...section, scope })));
  const known = new Map(catalog.map(w => [w.id, w.name]));
  for (const scope of workspaceScopes(provider)) {
    const listed = new Set(sections.filter(section => section.scope === scope).flatMap(section => section.rows.map(([id]) => id)));
    const rows = [...chosen[scope] || []].filter(id => !listed.has(id)).map((id): PickerRow => [id,
      known.get(id) || knownNames.get(id) || tr('unavailableSuffix', id.replaceAll('\\', '/').split('/').pop() || tr('workspaceFallback'))]);
    if (rows.length) sections.push({ title: tr('unavailableSection'), rows, scope });
  }
  return sections;
}

function workspaceGroupSections(threads: Thread[], catalog: Workspace[], scope: WorkspaceScope, origin: SessionOrigin): PickerSection[] {
  const hermesOnly = scope === 'hermes';
  const sessions = threads.filter(t => workspaceScope(t) === scope);
  const withSessions = new Set(sessions.map(t => t.workspaceId).filter(Boolean));
  const entries = catalog.filter(w => !!w.hermes === hermesOnly && (origin === 'all' || withSessions.has(w.id)));
  const names = new Map<string, string>(entries.map(w => [w.id, w.name]));
  const kinds = new Map<string, string>(entries.filter(w => w.hermes).map(w => [w.id, w.hermes!]));
  for (const t of sessions) if (t.workspaceId) {
    names.set(t.workspaceId, t.workspaceLabel || t.workspaceName || tr('workspaceFallback'));
    if (t.hermesGroup) kinds.set(t.workspaceId, t.hermesGroup);
  }
  // Recency: Orca's activity time, a job's last run, or a newer session output.
  const activity = new Map<string, number>();
  for (const w of entries) if (w.lastActivityAt) activity.set(w.id, w.lastActivityAt);
  for (const t of sessions) if (t.workspaceId && t.lastOutputAt) activity.set(t.workspaceId, Math.max(activity.get(t.workspaceId) || 0, t.lastOutputAt));
  const byRecency = (a: PickerRow, b: PickerRow) => (activity.get(b[0]) || 0) - (activity.get(a[0]) || 0) || a[1].localeCompare(b[1]);
  const rows = [...names] as PickerRow[];
  let sections: PickerSection[];
  if (hermesOnly) {
    sections = [[tr('hermesBots'), 'bot'], [tr('hermesSessions'), 'session'], [tr('hermesJobs'), 'job']]
      .map(([title, kind]) => ({ title, rows: rows.filter(([id]) => (kinds.get(id) || 'session') === kind).sort(byRecency) }));
  } else {
    const recent = rows.filter(([id]) => activity.has(id)).sort(byRecency).slice(0, RECENT_WORKSPACES);
    const recentIds = new Set(recent.map(([id]) => id));
    const others = rows.filter(([id]) => !recentIds.has(id)).sort((a, b) => a[1].localeCompare(b[1]));
    sections = recent.length ? [{ title: tr('recentWorkspaces'), rows: recent }, { title: tr('otherWorkspaces'), rows: others }] : [{ rows: others }];
  }
  return sections.filter(x => x.rows.length);
}

// The glasses' and phone's workspace toggle: from All, picking one workspace
// selects only that one; an explicit empty set means None.
export function toggleWorkspace(chosen: Set<string> | null, id: string): Set<string> {
  const next = new Set(chosen ?? []);
  if (next.has(id)) next.delete(id); else next.add(id);
  return next;
}

export function workspaceSummary(chosen: WorkspaceSelections, provider: string, names: Map<string, string>): string {
  const scopes = workspaceScopes(provider);
  const active = scopes.map(scope => chosen[scope]).filter(picks => picks !== null);
  if (!active.length) return tr('allWorkspaces');
  const ids = active.flatMap(picks => [...picks]);
  if (!ids.length && scopes.length > active.length) {
    return `${tr('allWorkspaces')} (${chosen.hermes === null ? 'Hermes' : 'Orca'})`;
  }
  return ids.length === 0 ? tr('noneSelected') : ids.length === 1 ? names.get(ids[0]) || tr('countSelected', 1) : tr('countSelected', ids.length);
}
