// The '/' slash-command picker in a Coding session (Eugene, 2026-12-03: "when user is inside a coding session can
// they type "/" to immediately bring up slash-command menu/picker?"). Pure helpers; the keys, the draft and the
// glasses list are in main.ts, the command list comes from the bridge (bridge/slash-commands.mjs, GET
// /api/commands).
//
// Where the picker is offered (the send-path rule, 2026-12-03): only where the session's send path runs a slash
// command. An Orca terminal pane running Claude Code or Codex gets the reply as keys typed into the agent's own
// input box (bridge/orca.mjs sendToThread: `orca terminal send --text ... --enter`), so '/compact' there is the
// agent's /compact. Every other Coding row sends the text as plain text, and gets no picker:
// - an unattached CLI session (handle 'local:...'): the bridge resumes it once per reply with the text on stdin
//   (`claude -p --resume <id>`, `codex exec resume <id> -`; bridge/local-agents.mjs), where the interactive
//   commands do not exist (Codex exec does not read slash commands at all);
// - a Hermes session ('hermes:...'): the Hermes gateway's prompt.submit (bridge/hermes.mjs), Hermes' own input,
//   not Claude Code's or Codex's commands;
// - an Orca chat ('chat:...'): read-only; an AI Chat ('ai:...'): the bridge's AI engines, no agent commands.
// A bridge from before the picker sends no capabilities.slashCommands, and the app offers no picker.

export type SlashSource = 'builtin' | 'project' | 'user' | 'skill' | 'prompt';
export type SlashCommand = { name: string; description: string; source: SlashSource };
export type SlashAgent = 'claude' | 'codex';

const AGENTS: readonly SlashAgent[] = ['claude', 'codex'];
// Handle prefixes whose send path is not an Orca terminal (see above).
const NOT_A_TERMINAL = /^(?:local|hermes|chat|ai):/;

// The agents the bridge lists commands for (capabilities.slashCommands); [] from an older bridge.
export function slashAgents(capability: unknown): SlashAgent[] {
  return Array.isArray(capability) ? AGENTS.filter(agent => capability.includes(agent)) : [];
}

// Whether a Coding session gets the picker: an Orca terminal running an agent the bridge lists commands for.
export function slashOffered(thread: { handle: string; agent: string; readOnly?: boolean } | null | undefined, agents: readonly SlashAgent[]): boolean {
  if (!thread || thread.readOnly || typeof thread.handle !== 'string' || !thread.handle) return false;
  return !NOT_A_TERMINAL.test(thread.handle) && (agents as readonly string[]).includes(thread.agent);
}

// The letters typed after '/' while the draft is one slash word and nothing else ('/', '/com', '/prompts:dra');
// null once it is anything else (a space after the name: the arguments; a second line; no '/' first).
export function slashQuery(text: string): string | null {
  const match = /^\/([^\s/]*)$/.exec(text);
  return match ? match[1] : null;
}

// The commands for a query, in the bridge's order: names that start with it first, then names that hold it
// (case ignored). An empty query lists every command.
export function filterCommands(commands: readonly SlashCommand[], query: string): SlashCommand[] {
  const q = query.toLowerCase();
  if (!q) return [...commands];
  const starts: SlashCommand[] = [], holds: SlashCommand[] = [];
  for (const command of commands) {
    const name = command.name.toLowerCase();
    if (name.startsWith(q)) starts.push(command);
    else if (name.includes(q)) holds.push(command);
  }
  return [...starts, ...holds];
}

// What Tab or Enter puts in the draft: the command and one space, so the arguments can follow at once.
export const slashFill = (command: SlashCommand) => `/${command.name} `;

// A picker row on the glasses: the command, two spaces, its short description (the list cuts it to the row).
export const slashRow = (command: SlashCommand) => command.description ? `/${command.name}  ${command.description}` : `/${command.name}`;

// The answer of GET /api/commands, checked: names as the bridge writes them, descriptions one line and capped.
// Anything else is dropped (an older or a broken bridge shows no picker rather than odd rows).
const NAME = /^[A-Za-z0-9][\w:.-]{0,63}$/;
const SOURCES: readonly SlashSource[] = ['builtin', 'project', 'user', 'skill', 'prompt'];
export const SLASH_DESCRIPTION_MAX = 100;
export function readCommands(answer: unknown): SlashCommand[] {
  const list = (answer as { commands?: unknown } | null)?.commands;
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: SlashCommand[] = [];
  for (const row of list.slice(0, 400)) {
    const { name, description, source } = (row ?? {}) as Record<string, unknown>;
    if (typeof name !== 'string' || !NAME.test(name) || seen.has(name)) continue;
    seen.add(name);
    out.push({
      name,
      description: typeof description === 'string' ? description.replace(/\s+/g, ' ').trim().slice(0, SLASH_DESCRIPTION_MAX) : '',
      source: SOURCES.includes(source as SlashSource) ? source as SlashSource : 'builtin',
    });
  }
  return out;
}
