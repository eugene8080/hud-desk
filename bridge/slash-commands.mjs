// The slash commands of a Coding session, for the glasses' '/' picker (2026-12-03; app/src/slash.ts). Read only:
// the bridge lists file NAMES and the `description` of their front matter, nothing else of a file leaves the PC,
// and it never runs an agent. GET /api/commands?handle=<Orca terminal handle> (bridge/server.mjs).
//
// What is listed, in this order (a name listed once, the first one kept):
//   Claude Code: <session folder>/.claude/commands/**/*.md (project), <Claude home>/commands/**/*.md (user),
//     <session folder>/.claude/skills/*/SKILL.md and <Claude home>/skills/*/SKILL.md (skills you can type as
//     /name; a skill with `user-invocable: false` is left out), then the built-in commands below.
//     A command in a subfolder keeps its file name (Claude Code: "subdirectories ... do not affect the command
//     name"). Claude home: CLAUDE_CONFIG_DIR, else %USERPROFILE%\.claude.
//   Codex: <Codex home>/prompts/*.md as /prompts:<name> (Codex's custom prompts), then the built-in commands.
//     Codex home: CODEX_HOME, else %USERPROFILE%\.codex.
// The session folder is the Orca terminal's worktree (`orca terminal show`: worktreePath), and only for a pane
// that runs on this PC (executionHostId 'local' or none): another host's folders are not on this disk.
import { open, readdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';

// The agents the picker is offered for (capabilities.slashCommands).
export const SLASH_AGENTS = ['claude', 'codex'];

// Built-in commands, a static list per agent. Taken read-only from the CLI installed on the bridge PC on
// 2026-12-03 (the command records in the Claude Code binary; the command descriptions in the Codex binary):
// Claude Code 2.1.322, codex-cli 0.172.0. Commands hidden there, account and install set-up, cloud-only and
// experimental ones are left out. A newer CLI may add or rename some: a name typed by hand still works, the picker
// is only a shortcut.
export const BUILTIN = {
  claude: { version: '2.1.322', commands: [
    ['add-dir', 'Add a new working directory'],
    ['background', 'Send this session to the background and free the terminal'],
    ['branch', 'Create a branch of the current conversation at this point'],
    ['btw', 'Ask a quick side question without interrupting the main conversation'],
    ['clear', 'Start a new session with empty context'],
    ['compact', 'Free up context by summarizing the conversation so far'],
    ['config', 'Open settings'],
    ['context', 'Visualize current context usage as a colored grid'],
    ['copy', "Copy Claude's last response to clipboard"],
    ['diff', 'View the changes of this session'],
    ['effort', 'Set effort level for model usage'],
    ['exit', 'Exit Claude Code'],
    ['export', 'Export the current conversation to a file or clipboard'],
    ['feedback', 'Send feedback to Anthropic or report a bug'],
    ['fork', 'Spawn a background agent that inherits the full conversation'],
    ['goal', 'Set a goal Claude checks before stopping'],
    ['help', 'Show help and available commands'],
    ['hooks', 'View hook configurations for tool events'],
    ['ide', 'Manage IDE integrations and show status'],
    ['init', 'Initialize a CLAUDE.md file with codebase documentation'],
    ['insights', 'Generate a report analyzing your Claude Code sessions'],
    ['mcp', 'Manage MCP servers'],
    ['memory', 'Edit CLAUDE.md files and memory settings'],
    ['model', 'Set the AI model for Claude Code'],
    ['output-style', 'List output styles or switch to one'],
    ['permissions', 'Manage allow and deny tool permission rules'],
    ['plan', 'Enable plan mode or view the current session plan'],
    ['plugin', 'Manage Claude Code plugins'],
    ['recap', 'Generate a one-line session recap now'],
    ['release-notes', 'View release notes'],
    ['reload-plugins', 'Activate pending plugin changes in the current session'],
    ['reload-skills', 'Pick up skills added or changed on disk during this session'],
    ['rename', 'Rename the current conversation'],
    ['resume', 'Resume a previous conversation'],
    ['rewind', 'Restore the code and/or conversation to a previous point'],
    ['skills', 'List available skills'],
    ['status', 'Show version, model, account, connectivity and tool status'],
    ['statusline', "Set up Claude Code's status line UI"],
    ['tasks', 'View and manage everything running in the background'],
    ['theme', 'Change the theme'],
    ['usage', 'Show session cost, plan usage, and activity stats'],
    ['version', "Show this session's version"],
    ['workflows', 'Browse running and completed workflows'],
  ] },
  codex: { version: '0.172.0', commands: [
    ['model', 'choose what model and reasoning effort to use'],
    ['review', 'review my current changes and find issues'],
    ['new', 'start a new chat during a conversation'],
    ['resume', 'resume a saved chat'],
    ['fork', 'fork the current chat'],
    ['rename', 'rename the current thread'],
    ['init', 'create an AGENTS.md file with instructions for Codex'],
    ['compact', 'summarize conversation to prevent hitting the context limit'],
    ['diff', 'show git diff (including untracked files)'],
    ['mention', 'mention a file'],
    ['status', 'show current session configuration and token usage'],
    ['mcp', 'list MCP tools'],
    ['skills', 'use skills to improve how Codex performs specific tasks'],
    ['experimental', 'toggle experimental features'],
    ['side', 'start a side conversation'],
    ['export', 'export the conversation as markdown'],
    ['raw', 'toggle raw scrollback mode for copy-friendly terminal selection'],
    ['cd', 'change the current working directory'],
    ['pwd', 'show the current working directory'],
    ['statusline', 'configure which items appear in the status line'],
    ['ide', 'include current selection, open files, and other context from your IDE'],
    ['vim', 'toggle Vim mode for the composer'],
    ['import', 'import setup, this project, and recent chats from Claude Code'],
    ['feedback', 'send logs to maintainers or save a ZIP'],
    ['rollout', 'print the rollout file path'],
    ['ps', 'list background terminals'],
    ['clear', 'clear the terminal and start a new chat'],
    ['debug-config', 'show config layers and requirement sources for debugging'],
    ['logout', 'log out of Codex'],
    ['quit', 'exit Codex'],
  ] },
};

// Caps: names as an agent can take them, one-line descriptions, bounded reads.
const NAME = /^[A-Za-z0-9][\w.-]{0,63}$/;
export const MAX_DESCRIPTION = 100;
export const MAX_COMMANDS = 300;
const MAX_FILES = 200; // files read per folder tree
const MAX_DEPTH = 4; // folders below commands/
const HEAD_BYTES = 4096; // the front matter is read from the first 4 KB of a file

// The front matter of a Markdown file: '---' on the first line, 'key: value' lines, '---'. Plain and quoted
// scalars, and '>' / '|' blocks (their indented lines joined). Keys lower-cased. {} without a closed block.
export function frontMatter(text) {
  const lines = String(text).replace(/^﻿/, '').split(/\r?\n/);
  if (lines[0]?.trim() !== '---') return {};
  const out = {};
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === '---') return out;
    const match = /^([A-Za-z][\w-]*)\s*:\s*(.*)$/.exec(lines[i]);
    if (!match) continue; // an indented line of a value this parser does not read
    let value = match[2].trim();
    if (/^[>|][+-]?$/.test(value)) {
      const block = [];
      while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1])) block.push(lines[++i].trim());
      value = block.join(' ');
    }
    const quoted = /^(['"])(.*)\1$/.exec(value);
    out[match[1].toLowerCase()] = quoted ? quoted[2] : value;
  }
  return {};
}

export const oneLine = text => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_DESCRIPTION);

async function head(file) {
  let handle;
  try {
    handle = await open(file, 'r');
    const buffer = Buffer.alloc(HEAD_BYTES);
    const { bytesRead } = await handle.read(buffer, 0, HEAD_BYTES, 0);
    return buffer.subarray(0, bytesRead).toString('utf8');
  } catch { return ''; } finally { await handle?.close().catch(() => {}); }
}

const entries = dir => readdir(dir, { withFileTypes: true }).catch(() => []);

// Every *.md under `dir` (real folders only: a linked folder is not followed), at most MAX_FILES, sorted.
async function markdownFiles(dir, depth = 0, found = []) {
  if (depth > MAX_DEPTH) return found;
  const list = (await entries(dir)).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of list) {
    if (found.length >= MAX_FILES) break;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) await markdownFiles(path, depth + 1, found);
    else if (entry.isFile() && /\.md$/i.test(entry.name)) found.push(path);
  }
  return found;
}

// Claude Code's custom commands: <dir>/**/*.md, named by the file.
async function claudeCommands(dir, source) {
  const out = [];
  for (const file of await markdownFiles(dir)) {
    const name = basename(file).replace(/\.md$/i, '');
    if (!NAME.test(name)) continue;
    out.push({ name, description: oneLine(frontMatter(await head(file)).description), source });
  }
  return out;
}

// Skills: <dir>/<skill>/SKILL.md; the name from the front matter, else the folder's.
async function claudeSkills(dir) {
  const out = [];
  const list = (await entries(dir)).filter(entry => entry.isDirectory()).sort((a, b) => a.name.localeCompare(b.name)).slice(0, MAX_FILES);
  for (const entry of list) {
    const meta = frontMatter(await head(join(dir, entry.name, 'SKILL.md')));
    if (!Object.keys(meta).length) continue; // no SKILL.md, or none with front matter
    if (String(meta['user-invocable']).toLowerCase() === 'false') continue;
    const name = meta.name || entry.name;
    if (!NAME.test(name)) continue;
    out.push({ name, description: oneLine(meta.description), source: 'skill' });
  }
  return out;
}

// Codex's custom prompts: <dir>/*.md (one level), typed as /prompts:<name>.
async function codexPrompts(dir) {
  const out = [];
  const list = (await entries(dir)).filter(entry => entry.isFile() && /\.md$/i.test(entry.name)).sort((a, b) => a.name.localeCompare(b.name)).slice(0, MAX_FILES);
  for (const entry of list) {
    const name = entry.name.replace(/\.md$/i, '');
    if (!NAME.test(name)) continue;
    out.push({ name: `prompts:${name}`, description: oneLine(frontMatter(await head(join(dir, entry.name))).description), source: 'prompt' });
  }
  return out;
}

// The commands of one session. agent: 'claude' | 'codex' (anything else: none). folder: the session's folder on
// this PC, or null. env, home: where the agent's own folders are (tests pass fixture folders).
export async function listSlashCommands({ agent, folder = null, env = process.env, home = homedir() }) {
  const builtin = BUILTIN[agent];
  if (!builtin) return { agent, commands: [] };
  const custom = [];
  if (agent === 'claude') {
    const claudeHome = env.CLAUDE_CONFIG_DIR || join(home, '.claude');
    if (folder) custom.push(...await claudeCommands(join(folder, '.claude', 'commands'), 'project'));
    custom.push(...await claudeCommands(join(claudeHome, 'commands'), 'user'));
    if (folder) custom.push(...await claudeSkills(join(folder, '.claude', 'skills')));
    custom.push(...await claudeSkills(join(claudeHome, 'skills')));
  } else {
    custom.push(...await codexPrompts(join(env.CODEX_HOME || join(home, '.codex'), 'prompts')));
  }
  const seen = new Set();
  const commands = [];
  for (const command of [...custom, ...builtin.commands.map(([name, description]) => ({ name, description, source: 'builtin' }))]) {
    if (seen.has(command.name) || commands.length >= MAX_COMMANDS) continue;
    seen.add(command.name);
    commands.push(command);
  }
  return { agent, version: builtin.version, commands };
}

// The session folder of an Orca terminal (`orca terminal show`), when the pane runs on this PC.
export function terminalFolder(terminal) {
  const host = terminal?.executionHostId;
  if (host && host !== 'local') return null;
  return typeof terminal?.worktreePath === 'string' && terminal.worktreePath ? terminal.worktreePath : null;
}

// A short cache per agent and folder: '/' pressed again lists from memory; a new command file shows within 30 s.
export function slashCommandCache({ list = listSlashCommands, now = Date.now, ttlMs = 30_000 } = {}) {
  const cache = new Map();
  return (agent, folder) => {
    const key = `${agent}\0${folder ?? ''}`;
    const hit = cache.get(key);
    if (hit && now() - hit.at < ttlMs) return hit.value;
    const value = list({ agent, folder });
    cache.set(key, { at: now(), value });
    value.catch(() => cache.delete(key));
    if (cache.size > 64) cache.delete(cache.keys().next().value);
    return value;
  };
}
