// orca CLI の薄いラッパー。全て `--json` で呼び、result を返す。
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createConnection } from 'node:net';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { orcaExecutable, orcaUserDataDir } from './platform.mjs';
import { parseChoices, parseTextChoices, validateChoice, askDialogOnScreen, askMoveKeys, askFreeText, askShowsText, KEY_ENTER } from './choices.mjs';
import { sessionTitles, sessionTitle } from './session-titles.mjs';
import { activityState, agentAttention, orcaReadState, reportedElapsed } from './activity.mjs';
import { codingConversation, formatMessages, screenSpan, terminalModel } from './reader-text.mjs';
import { antigravityFrame, isAntigravity } from './agy-screen.mjs';
import { codingInputReady, isGrok, isOpenCode } from './coding-screen.mjs';
import { terminalProvider } from './terminal-provider.mjs';
import { progressSummary } from './progress.mjs';
import { workspaceLabels } from './workspace-label.mjs';
import { hermes, isHermes, hermesCatalog } from './hermes.mjs';
import { chatActivity, chatSessionId, chatText, chatThreads, isChat, isOrcaSessionId, terminalAgentText } from './orca-chats.mjs';

const CHAT_READ_ONLY = 'Orca chats are read-only on the glasses: Orca has no command to send into a chat.';
async function readChat(handle) {
  const read = await orca(['agent', 'read', chatSessionId(handle), '--limit', '100']);
  return { text: chatText(read.entries), source: 'orca-chat', state: chatActivity(read.state) };
}

const run = promisify(execFile);
const ORCA = orcaExecutable();
const desktopRuntime = process.platform === 'win32' && ![
  'ORCA_BIN', 'ORCA_CLI_COMMAND', 'ORCA_DEV_REPO_ROOT', 'ORCA_USER_DATA_PATH',
  'ORCA_ENVIRONMENT', 'ORCA_PAIRING_CODE',
].some(key => process.env[key]);

export function looksLikeShellPrompt(line) {
  return /^\s*(?:PS\s+.+>|[A-Za-z]:\\[^>]*>|[^\s@]+@[^\s]+\s+\S+\s+%\s*$|\$\s*$)/.test(line);
}

export async function orca(args, { timeoutMs = 15000 } = {}) {
  let stdout;
  try {
    ({ stdout } = await run(ORCA, [...args, '--json'], {
      timeout: timeoutMs,
      maxBuffer: 16 * 1024 * 1024,
      windowsHide: true,
    }));
  } catch (error) {
    // execFile errors include argv (which holds --text on terminal send). Keep only Orca's own JSON error
    // message when present, otherwise a short failure code without argv or stderr.
    let message = '';
    if (typeof error?.stdout === 'string') {
      try {
        const out = JSON.parse(error.stdout);
        if (out && out.ok === false) message = out.error?.message || JSON.stringify(out.error || out);
      } catch {}
    }
    if (!message) {
      const detail = error?.killed ? 'timed out' : error?.code != null ? String(error.code) : 'failed';
      message = `Orca CLI ${detail}`;
    }
    throw Object.assign(new Error(message), { code: 'orca-unavailable' });
  }
  let out;
  try { out = JSON.parse(stdout); }
  catch { throw Object.assign(new Error('Orca returned an invalid response'), { code: 'orca-unavailable' }); }
  if (!out.ok) throw Object.assign(new Error(out.error?.message || JSON.stringify(out.error || out)), { code: 'orca-unavailable' });
  return out.result;
}

// Orca's local CLI uses newline-delimited RPC on Windows. The CLI remains the
// fallback for custom/remote runtimes and for desktop versions with older RPCs.
// Never log the descriptor or frames. A write can fall back only before its
// request was submitted; a lost reply does not establish that Orca refused it.
async function desktopCall(method, params) {
  if (!desktopRuntime) throw new Error('Use the configured Orca CLI');
  const { authToken, runtimeId, transports } = JSON.parse(await readFile(join(orcaUserDataDir(), 'orca-runtime.json'), 'utf8'));
  const endpoint = transports?.find(transport => transport.kind === 'named-pipe')?.endpoint;
  if (typeof endpoint !== 'string' || !/^\\\\\.\\pipe\\orca-[\w-]+$/i.test(endpoint) ||
      typeof authToken !== 'string' || !authToken || typeof runtimeId !== 'string' || !runtimeId) {
    throw new Error('Invalid local Orca runtime descriptor');
  }
  return new Promise((resolve, reject) => {
    const id = randomUUID();
    const socket = createConnection(endpoint);
    let submitted = false;
    const unavailable = () => Object.assign(new Error('Local Orca request unavailable'), { submitted });
    const fail = () => socket.destroy(unavailable());
    const timer = setTimeout(fail, 750);
    let buffer = '';
    socket.once('error', () => reject(unavailable()));
    socket.once('close', () => {
      clearTimeout(timer);
      reject(unavailable());
    });
    socket.once('connect', () => {
      submitted = true;
      socket.write(JSON.stringify({ id, authToken, method, params }) + '\n');
    });
    socket.setEncoding('utf8').on('data', chunk => {
      buffer += chunk;
      if (Buffer.byteLength(buffer) > 16 * 1024 * 1024) return fail();
      let end;
      while ((end = buffer.indexOf('\n')) >= 0) {
        let frame;
        try { frame = JSON.parse(buffer.slice(0, end)); } catch { return fail(); }
        buffer = buffer.slice(end + 1);
        if (frame?._keepalive) continue;
        if (frame?.id !== id || frame._meta?.runtimeId !== runtimeId) return fail();
        if (frame.ok === false) {
          reject(Object.assign(new Error('Orca refused the request'), { submitted, rpcCode: frame.error?.code }));
          socket.destroy();
          return;
        }
        if (frame.ok !== true || !frame.result || typeof frame.result !== 'object') return fail();
        resolve(frame.result);
        socket.destroy();
        return;
      }
    });
  });
}

function readOrca(method, params, args, valid, options) {
  return desktopCall(method, params).then(result => {
    if (!valid(result)) throw new Error('Unsupported local Orca response');
    return result;
  }).catch(() => orca(args, options));
}

// Claude Code はタイトル先頭に状態記号を付ける: ✳ = 入力待ち、◐◓◑◒ 等 = 作業中
function stateFromTitle(title) {
  if (!title) return 'unknown';
  if (title.startsWith('✳')) return 'idle';
  if (/^[◐◓◑◒⠁-⣿]/u.test(title)) return 'busy';
  return 'unknown';
}

// onWorktrees: receives Orca's worktree records of this listing; the bridge names the plain CLI
// sessions' folders with them (bridge/workspace-label.mjs localWorkspace).
export async function listThreads({ onBindings, onWorktrees, timeoutMs } = {}) {
  const options = { timeoutMs };
  const [{ terminals, visualLayouts }, { worktrees }, agents] = await Promise.all([
    readOrca('terminal.list', { includeVisualLayouts: true }, ['terminal', 'list', '--include-visual-layouts'],
      r => Array.isArray(r.terminals) && r.visualLayouts !== undefined, options),
    readOrca('worktree.ps', {}, ['worktree', 'ps'], r => Array.isArray(r.worktrees), options),
    // Chats (not terminal panes) come only from the agent list; a failure there keeps the terminals.
    readOrca('agent.list', {}, ['agent', 'list'], r => Array.isArray(r.agents), options).then(r => r.agents, () => []),
  ]);
  onWorktrees?.(Array.isArray(worktrees) ? worktrees : []);
  const hermesDiscovery = hermes.discover();
  const names = sessionTitles(visualLayouts, worktrees);
  // One clock reading for every row of this listing (bridge/activity.mjs agentAttention).
  const now = Date.now();
  const chats = chatThreads(agents, worktrees, now);
  const threads = terminals
    .filter((t) => t.connected && !t.orphaned)
    .flatMap((t) => {
      const workspace = worktrees.find(w => w.worktreeId === t.worktreeId);
      const activity = workspace?.agents?.find(a => a.paneKey === `${t.tabId}:${t.leafId}`);
      const provider = terminalProvider(t, activity);
      if (!provider) return [];
      // The repo, and the child worktree when the pane is in one: '[orca-glass/phone-lists/Claude]'.
      const labels = workspaceLabels(workspace);
      return [{
      handle: t.handle,
      title: sessionTitle(t, names),
      agent: provider,
      workspaceId: t.worktreeId,
      workspaceName: labels.name,
      ...(labels.worktree ? { worktreeName: labels.worktree } : {}),
      workspaceLabel: labels.label,
      state: (() => {
        const state = activityState(activity);
        return state === 'working' ? 'busy' : state === 'waiting' ? 'idle' : 'unknown';
      })(),
      lastOutputAt: t.lastOutputAt,
      // Orca's bell (unread) and the time of its latest activity, for the '/' and '-' marks.
      ...orcaReadState(activity),
      // Agent activity (2026-12-02): needsYouAt or finishedAt, Orca's classes 1 and 2.
      ...agentAttention(activity, now),
    }]; })
    .concat(chats)
    .sort((a, b) => (b.lastOutputAt || 0) - (a.lastOutputAt || 0));
  if (onBindings) {
    const handles = new Set(threads.map(t => t.handle));
    const chatIds = new Set(chats.map(t => chatSessionId(t.handle)));
    const { orcaProviderSessions } = await import('./conversation.mjs');
    // Optional Orca storage may be absent or from an older version.
    try {
      onBindings(orcaProviderSessions(terminals.filter(t => handles.has(t.handle)),
        (agents || []).filter(a => chatIds.has(a.orcaSessionId))));
    } catch { /* Orca rows still work if its saved bindings cannot be read. */ }
  }
  await hermesDiscovery;
  return (await hermes.merge(threads, terminals)).sort((a, b) => (b.lastOutputAt || 0) - (a.lastOutputAt || 0));
}

// エージェントの本文ではない UI の定型表示(アンケート・Tips・更新通知)。グラスの狭い画面を占有するので落とす
const NOISE = [
  /^⏺ Can Anthropic look at your session transcript/,
  /^Learn more: https:\/\/code\.claude\.com\/docs\//,
  /^y: Yes\s+n: No/,
  /^⏺? ?How is Claude doing this session\?/,
  /^1: Bad\s+2: Fine\s+3: Good/,
  /^Tip: /,
  /Update installed · Restart to update$/,
  /^\(disable recaps in \/config\)$/,
  /^\(ctrl\+b to run in background\)$/,
];

// 画面末尾の入力欄(──── ❯ ──── とステータス行)を落とし、本文だけ残す
export function cleanScreen(lines) {
  const seps = lines.flatMap((l, i) => (/^\s*─{10,}\s*$/.test(l) ? [i] : []));
  const body = seps.length >= 2 ? lines.slice(0, seps[seps.length - 2]) : lines;
  // Screen rows do not tell us whether a wrap split a word or replaced a space.
  // Preserve the boundary instead of guessing and silently joining words/paths.
  return body.map((l) => l.trimEnd())
    .map((l) => l.trim())
    .filter((l) => !NOISE.some((re) => re.test(l)))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Claude Code の画面から回答の文章だけを残す。行頭の記号で種類を見分け、続く字下げ行は同じ種類として扱う
//   ⏺ 文章 = 回答 / ⏺ Tool(…) = ツール実行 / ⎿ = ツール出力 / ✻ ∴ など = 思考・作業中 / ❯ = 利用者の入力
// ツール名は「Bash(」「Web Search(」のような語+括弧、MCP は「server - tool (MCP)(」
const TOOL_CALL =
  /^⏺ (?:[A-Z][A-Za-z]*(?: [A-Z][A-Za-z]*)?\(|[\w.-]+ - [\w .-]+ \(MCP\)|Update Todos\b|Agent ".*" (?:finished|launched|failed|stopped))/;
// 折りたたまれたツールの要約行(例: "Called claude-in-chrome 2 times, ran 1 shell command")
const TOOL_SUMMARY =
  /^\s{2}(?:(?:Called [\w.-]+(?: \d+ times)?|[Rr]an \d+ (?:shell |bash )?commands?|[Rr]ead \d+ files?|[Ss]earched for \d+ patterns?|[Ll]isted \d+ (?:directories|directory|paths?)|[Ee]dited \d+ files?|[Ww]rote \d+ files?|[Ff]etched \d+ (?:urls?|pages?))(?:, |$))+$/;
const STATUS = /^[✻✢✳✶✽∴·*◐◓◑◒] /;

export function answersOnly(lines) {
  const out = [];
  let keep = false;
  let head = -1; // 今の回答ブロックの先頭行の位置
  for (const l of lines) {
    if (/^\s*─{10,}\s*$/.test(l)) break; // 入力欄から下は画面の枠
    if (l.startsWith('⏺ ')) {
      keep = !TOOL_CALL.test(l);
      if (keep) {
        out.push('', l.slice(2));
        head = out.length - 1;
      }
    } else if (/^\s*⎿/.test(l)) {
      // ツール実行は「説明1行 + ⎿ 出力」。説明は ⏺ 行(実行中の表示)か字下げ行のどちらかで、回答ではない
      if (keep && out.length - 1 === head) out.splice(head - 1, 2);
      else if (keep && out[out.length - 1]?.trim()) out.pop();
      keep = false;
    } else if (STATUS.test(l) || l.startsWith('❯') || TOOL_SUMMARY.test(l)) {
      keep = false;
    } else if (keep) {
      out.push(l);
    }
  }
  return out;
}

// Codex の画面: • 文章 = 回答 / • Ran … など = ツール・お知らせ / └ = 出力 / › = 入力(最後の › 行は入力欄) / ⚠ ■ = 警告・エラー
const CODEX_EVENT =
  /^• (?:Ran|Explored|Edited|Added|Deleted|Updated Plan|Called|Searched|Read|Listed|Waited|Worked|Working|Model changed|You have|Context|Compact)/;

export function codexAnswersOnly(lines) {
  // Orca の画面幅や TUI の再描画によって入力欄に左余白が付くことがある。
  // `›` 以降は入力欄とモデル/ショートカット等のステータスなのでまとめて除外する。
  const last = lines.map((l) => /^›(?:\s|$)/.test(l.trimStart())).lastIndexOf(true);
  const body = last >= 0 ? lines.slice(0, last) : lines;
  const out = [];
  let keep = false;
  for (const l of body) {
    const line = l.trimStart();
    if (line.startsWith('• ')) {
      keep = !CODEX_EVENT.test(line);
      if (keep) out.push('', line.slice(2));
    } else if (/^(?:└|[›⚠■>])/.test(line) || /^(\+ Show details|↓ Back to bottom)/.test(line)) {
      keep = false;
    } else if (keep) {
      out.push(l);
    }
  }
  return out;
}

const showTerminal = handle => readOrca('terminal.show', { terminal: handle },
  ['terminal', 'show', '--terminal', handle], r => r.terminal?.handle === handle);
const terminalScreen = handle => readOrca('terminal.read', { terminal: handle, screen: true },
  ['terminal', 'read', '--terminal', handle, '--screen'],
  r => r.terminal?.handle === handle && r.terminal.source === 'screen' && Array.isArray(r.terminal.tail));

// Orca shows an agent session either as its terminal or as a chat. While the chat is shown, Orca leaves the
// hidden pane's PTY very narrow (2026-12-11, read-only: two Claude panes at 10 columns, one Codex pane at
// 22). A 10-column Claude screen holds about 400 characters of the latest reply and usually not the row
// that starts it, so the screen parser returned nothing. Below NARROW_SCREEN columns the text comes from the
// session's transcript: the bridge's own verified one (bridge/conversation.mjs), else Orca's own read of
// that agent's transcript when Orca knows the pane's agent session (bridge/orca-chats.mjs
// terminalAgentText). The screen still gives the menu, progress and input state. Codex panes have no Orca
// session ID (checked 2026-12-11): without a verified transcript they keep the screen, rejoined at its own
// width (bridge/reader-text.mjs). readThread answers with the transcript itself, not the screen, because the
// watch route keeps the screen text whenever the history does not end with it (bridge/watch.mjs).
const NARROW_SCREEN = 40;
const narrowScreen = lines => { const span = screenSpan(lines); return span > 0 && span < NARROW_SCREEN; };
const prefersSavedConversation = agent => isAntigravity(agent) || isOpenCode(agent) || isGrok(agent) || agent === 'pi' || agent === 'openclaude';
const usesReportedConversation = agent => agent === 'pi' || isGrok(agent);

// Pi's screen puts reasoning and responses at the same indent. If the provider
// log isn't bound, Orca's current pane status can supply the latest public turn.
export function reportedPaneConversation(worktrees, terminal) {
  if (!terminal.connected || terminal.orphaned || (terminal.executionHostId && terminal.executionHostId !== 'local') ||
      !terminal.incarnationId || !usesReportedConversation(terminal.agentIdentity)) return '';
  const workspace = worktrees.find(row => row.worktreeId === terminal.worktreeId);
  const agent = workspace?.agents?.find(row => row.paneKey === `${terminal.tabId}:${terminal.leafId}` &&
    row.hasLivePty === true && isOrcaSessionId(row.orcaSessionId) &&
    (row.agentType === terminal.agentIdentity || (isGrok(row.agentType) && isGrok(terminal.agentIdentity))));
  if (!agent) return '';
  const messages = [];
  if (typeof agent.prompt === 'string') messages.push({ role: 'user', text: agent.prompt });
  if (activityState(agent) === 'waiting' && typeof agent.lastAssistantMessage === 'string') {
    messages.push({ role: 'assistant', text: agent.lastAssistantMessage });
  }
  return formatMessages(messages, { preserveIndent: true });
}

async function reportedConversation(terminal) {
  const { worktrees } = await readOrca('worktree.ps', {}, ['worktree', 'ps'], r => Array.isArray(r.worktrees));
  const text = reportedPaneConversation(worktrees, terminal);
  if (!text) return '';
  const live = await requireLiveTerminal(terminal.handle);
  return live.incarnationId === terminal.incarnationId ? text : '';
}

// The Orca session ID of the agent running in this terminal pane, from `orca agent list`: the same pane,
// the same agent, on this PC. Identity is Orca's, never inferred from a folder or a time. null if none.
export function paneAgentSession(agents, terminal) {
  const key = `${terminal?.tabId}:${terminal?.leafId}`;
  const agent = (Array.isArray(agents) ? agents : []).find(a => a?.kind === 'terminal' && a.paneKey === key &&
    a.agent === terminal.agentIdentity && (a.hostId ?? 'local') === 'local' && isOrcaSessionId(a.orcaSessionId));
  return agent ? agent.orcaSessionId : null;
}

async function orcaPaneText(terminal) {
  const { agents } = await readOrca('agent.list', {}, ['agent', 'list'], r => Array.isArray(r.agents));
  const id = paneAgentSession(agents, terminal);
  if (!id) return '';
  const read = await readOrca('agent.read', { id, limit: 100 }, ['agent', 'read', id, '--limit', '100'],
    r => r.orcaSessionId === id && Array.isArray(r.entries));
  return read?.orcaSessionId === id && read.source === 'transcript' ? terminalAgentText(read.entries) : '';
}

// The newest turn of a conversation in reader form ('/ ' starts a user message, '> ' an agent message, two
// spaces continue one): from the last user message, or, when that turn is longer than TAIL_CHARS, from the
// first message that starts inside the last TAIL_CHARS. Always a suffix of the text, so the watch route's
// merge (history ending with the screen text) takes the whole transcript from GET /api/history. The screen
// read answers about this much in a wide pane; the native voice router reads it from the top.
const TAIL_CHARS = 20_000;
export function latestTurn(text) {
  const lastUser = text.lastIndexOf('\n/ ');
  let from = lastUser >= 0 ? lastUser + 1 : 0;
  if (text.length - from > TAIL_CHARS) {
    const floor = text.length - TAIL_CHARS - 1;
    const starts = [text.indexOf('\n> ', floor), text.indexOf('\n/ ', floor)].filter(at => at >= 0);
    if (starts.length) from = Math.min(...starts) + 1;
  }
  return text.slice(from);
}

async function narrowText(live) {
  try {
    const { readConversation } = await import('./conversation.mjs');
    const conversation = await readConversation(live);
    if (conversation?.text) return latestTurn(conversation.text);
  } catch { /* No verified transcript; Orca's read is next. */ }
  return orcaPaneText(live).catch(() => '');
}

// A waiting hook can outlive the editor. Require an empty prompt in the current
// screen too, so a number never joins a draft or lands in the shell.
function textChoiceComposer(lines, provider) {
  const bottom = lines.filter(line => line.trim()).slice(-12);
  if (bottom.slice(-4).some(looksLikeShellPrompt)) return false;
  if (isAntigravity(provider)) return antigravityFrame(lines).inputReady;
  const marker = { claude: '❯', codex: '›', cursor: '→' }[provider];
  if (!marker) return false;
  const index = bottom.findLastIndex(line => line.trim().startsWith(marker));
  if (index < 0 || bottom.slice(index + 1).some(line => /^\s*[●⏺•]/.test(line))) return false;
  const prompt = bottom[index].trim();
  if (provider === 'claude') return prompt === '❯' && bottom.slice(index + 1).some(line =>
    /^\s*(?:─{3,}|\? for shortcuts\b|[⏵▶►]|(?:accept edits|bypass permissions) on\b)/i.test(line));
  if (provider === 'cursor') return prompt === '→ Add a follow-up';
  return prompt === '›' || prompt === '› Ask Codex to do anything';
}

async function textChoiceStatus(terminal) {
  const { worktrees } = await readOrca('worktree.ps', {}, ['worktree', 'ps'], r => Array.isArray(r.worktrees))
    .catch(() => ({ worktrees: [] }));
  const workspace = worktrees.find(row => row.worktreeId === terminal.worktreeId);
  return workspace?.agents?.find(row => row.paneKey === `${terminal.tabId}:${terminal.leafId}`);
}

export async function textChoiceMenu(lines, terminal, conversation, readStatus = textChoiceStatus) {
  if (!terminal.incarnationId || terminal.writable === false || !textChoiceComposer(lines, terminal.agentIdentity)) return null;
  // A normal reply does not need a second Orca lookup just to check for choices.
  const menu = parseTextChoices(conversation, [terminal.incarnationId, terminal.lastOutputAt]);
  if (!menu) return null;
  const status = await readStatus(terminal);
  if (activityState(status) !== 'waiting' || status.restoredUnconfirmed || status.interrupted ||
      ['cancellation', 'superseded'].includes(status.mainAgent?.outcome)) return null;
  return { ...menu, id: createHash('sha256').update(JSON.stringify([menu.id, status.stateStartedAt])).digest('hex') };
}

export async function readThread(handle) {
  if (isHermes(handle)) return hermes.read(handle);
  if (isChat(handle)) { const { text } = await readChat(handle); return { text, menu: null, progress: '' }; }
  const [live, { terminal }] = await Promise.all([requireLiveTerminal(handle), terminalScreen(handle)]);
  const lines = terminal.tail || [];
  let menu = parseChoices(lines, terminal.columns ?? terminal.cols ?? live.columns ?? live.cols);
  // A Claude Code question dialog the parser could not read (too narrow): no menu, but typed text must
  // still be refused (bridge/server.mjs requireNoMenu).
  const dialog = !menu && askDialogOnScreen(lines);
  const agent = live.agentIdentity ?? null;
  const transcriptFirst = prefersSavedConversation(agent);
  const saved = !menu && transcriptFirst ? await savedConversation(live) : null;
  const answer = menu ? '' : (saved?.text && latestTurn(saved.text)) ||
    (usesReportedConversation(agent) ? await reportedConversation(live).catch(() => '') : '') ||
    (agent === 'openclaude' && narrowScreen(lines) ? await orcaPaneText(live).catch(() => '') : '') ||
    (!transcriptFirst && narrowScreen(lines) ? await narrowText(live) : '') ||
    codingConversation(lines, agent, terminal.columns ?? terminal.cols ?? live.columns ?? live.cols);
  // Orca's agentIdentity can survive after Codex exits back to PowerShell.
  // Native voice must see a current Codex input row, never type into that shell.
  const bottom = lines.slice(-12);
  const inputReady = agent === 'codex'
    ? bottom.some(l => /^\s*›(?:\s|$)/.test(l)) && !bottom.slice(-4).some(looksLikeShellPrompt)
    : !lines.filter(line => line.trim()).slice(-4).some(looksLikeShellPrompt) &&
      (isAntigravity(agent) ? antigravityFrame(lines).inputReady : codingInputReady(lines, agent));
  if (!menu && !dialog && answer) menu = await textChoiceMenu(lines, live, answer);
  // The selected ❯ 1. row is a menu cursor, not a new user message. Deliver
  // the prompt structurally and retain saved/previous chat in the reader.
  return { text: answer, menu, progress: menu ? '' : progressSummary(lines, agent), inputReady: inputReady && !dialog,
    ...(dialog ? { dialog: true } : {}), model: terminalModel(lines, agent) || saved?.model || undefined };
}

async function savedConversation(terminal) {
  try {
    const { readConversation } = await import('./conversation.mjs');
    const saved = await readConversation(terminal);
    if (!saved?.text) return saved;
    const checked = await requireLiveTerminal(terminal.handle);
    return checked.incarnationId === terminal.incarnationId ? saved : null;
  } catch { return null; }
}

export async function readHistory(handle) {
  if (isHermes(handle)) return hermes.read(handle);
  if (isChat(handle)) { const { text, source } = await readChat(handle); return { text, source }; }
  const live = await requireLiveTerminal(handle);
  let reason = 'No verified saved conversation is associated with this terminal.';
  try {
    const { readConversation } = await import('./conversation.mjs');
    const conversation = await readConversation(live);
    if (conversation?.text) {
      const checked = await requireLiveTerminal(handle);
      if (checked.incarnationId !== live.incarnationId) throw new Error('Terminal changed while loading history');
      return conversation;
    }
  } catch (e) { reason = `Saved conversation unavailable: ${e.message}`; }
  const fallback = await requireLiveTerminal(handle);
  if (fallback.incarnationId !== live.incarnationId) throw new Error('Terminal changed while loading history');
  if (usesReportedConversation(fallback.agentIdentity)) {
    const text = await reportedConversation(fallback).catch(() => '');
    if (text) return { text, limited: true, source: 'orca-agent', reason };
  }
  if (prefersSavedConversation(fallback.agentIdentity)) {
    const { terminal } = await terminalScreen(handle);
    if (fallback.agentIdentity === 'openclaude' && narrowScreen(terminal.tail)) {
      const text = await orcaPaneText(fallback).catch(() => '');
      if (text) return { text, limited: true, source: 'orca-agent', reason };
    }
    const columns = terminal.columns ?? terminal.cols ?? fallback.columns ?? fallback.cols;
    return { text: codingConversation(terminal.tail, fallback.agentIdentity, columns), limited: true, source: 'terminal-buffer', reason };
  }
  const { terminal } = await readOrca('terminal.read', { terminal: handle, limit: 1000 },
    ['terminal', 'read', '--terminal', handle, '--limit', '1000'],
    r => r.terminal?.handle === handle && Array.isArray(r.terminal.tail));
  if (narrowScreen(terminal.tail)) {
    // The same narrow-pane read as readThread, so the glasses and the watch page through the same text.
    const text = await orcaPaneText(fallback).catch(() => '');
    if (text) return { text, limited: true, source: 'orca-agent', reason };
  }
  // This is bounded Orca scrollback, not an invented or inferred conversation.
  const columns = terminal.columns ?? terminal.cols ?? fallback.columns ?? fallback.cols;
  return { text: codingConversation(terminal.tail || [], fallback.agentIdentity, columns), limited: true, source: 'terminal-buffer', reason };
}

// The bytes of image N of a session's saved transcript (Claude or Codex), for the glasses.
export async function readHistoryImage(handle, index) {
  if (isHermes(handle) || isChat(handle)) throw new Error('Images are read from Claude and Codex transcripts only.');
  const live = await requireLiveTerminal(handle);
  const { readTranscriptImage } = await import('./conversation.mjs');
  return readTranscriptImage(live, index);
}

export async function requireLiveTerminal(handle, show = showTerminal) {
  if (typeof handle !== 'string' || !handle) throw new Error('Missing terminal handle');
  const { terminal } = await show(handle);
  if (!terminal?.connected || terminal.orphaned) {
    throw Object.assign(new Error('Terminal is disconnected or orphaned.'), { code: 'terminal-closed' });
  }
  if (terminal.agentIdentity === 'hermes') {
    throw Object.assign(new Error('Select the verified Hermes gateway session, not its terminal.'), { code: 'read-only' });
  }
  return terminal;
}

// A watch page hit gets a fresh terminal identity and output stamp without
// reading its screen or scrollback. Check the saved binding and its file too:
// /clear can change the transcript while leaving the terminal handle intact.
export async function watchThreadRevision(handle) {
  if (!handle.startsWith('term_')) return null;
  const { terminal } = await desktopRead('terminal.show', { terminal: handle });
  if (terminal?.handle !== handle || !terminal.connected || terminal.orphaned ||
      !terminal.incarnationId || !Number.isFinite(terminal.lastOutputAt)) return null;
  const { conversationRevision } = await import('./conversation.mjs');
  const saved = await conversationRevision(terminal);
  if (saved === null) return null;
  return createHash('sha256').update(JSON.stringify([terminal.incarnationId, terminal.lastOutputAt, terminal.preview,
    terminal.title, terminal.agentIdentity, terminal.agentWait, terminal.columns, terminal.cols, saved])).digest('hex');
}

export async function activity(handle) {
  if (isHermes(handle)) return hermes.activity(handle);
  if (isChat(handle)) {
    const read = await orca(['agent', 'read', chatSessionId(handle), '--limit', '1']);
    return { state: chatActivity(read.state), elapsedSeconds: null };
  }
  const terminal = await requireLiveTerminal(handle);
  const [{ worktrees }, screen] = await Promise.all([
    orca(['worktree', 'ps']),
    orca(['terminal', 'read', '--terminal', handle, '--screen']).catch(() => null),
  ]);
  const workspace = worktrees.find(w => w.worktreeId === terminal.worktreeId);
  const agent = workspace?.agents?.find(a => a.paneKey === `${terminal.tabId}:${terminal.leafId}`);
  const frame = isAntigravity(terminal.agentIdentity) && screen?.terminal?.source === 'screen' && antigravityFrame(screen.terminal.tail || []);
  const reported = activityState(agent);
  const state = reported === 'attention' ? reported : frame?.busy ? 'working' : frame?.inputReady ? 'waiting' : reported;
  return { state, elapsedSeconds: state === 'working' ? reportedElapsed(screen?.terminal?.tail || [], terminal.agentIdentity) : null };
}

export async function choose(handle, id, value, text, io = {}) {
  if (isHermes(handle)) return hermes.choose(handle, id, value);
  if (isChat(handle)) throw Object.assign(new Error(CHAT_READ_ONLY), { code: 'read-only' });
  const snapshot = await (io.readThread ?? readThread)(handle);
  if (snapshot.menu?.kind === 'ask') return chooseAsk(handle, snapshot.menu, id, value, text, io);
  if (text !== undefined) throw Object.assign(new Error('This question takes no typed answer.'), { code: 'unknown-choice' });
  const digit = validateChoice(snapshot.menu, id, value);
  // Recheck immediately before input. Orca has no atomic compare-and-send API;
  // a terminal transition in the remaining interval cannot be ruled out.
  const isText = snapshot.menu.kind === 'text';
  const receipt = await (io.sendToThread ?? sendToThread)(handle, digit, isText);
  if (isText && (receipt?.accepted === false || receipt?.receipt?.accepted === false)) {
    throw Object.assign(new Error('The terminal did not accept the reply.'), { code: 'send-uncertain' });
  }
  return { sent: snapshot.menu.options.find(o => o.value === digit).label };
}

// Claude Code's question dialog (kind 'ask', bridge/choices.mjs parseAskDialog). Never a digit: on the free-text
// row Claude Code types digits as text. Steps, each checked against a fresh screen read:
//   1. arrow keys from the screen's cursor to the chosen row;
//   2. the screen must show the same dialog with the cursor on that row, else nothing more is sent;
//   3. free-text row: type the reviewed text (one line, no control bytes) into the empty row, and check the
//      screen shows it;
//   4. Enter: selects (single-select), toggles (multiSelect), or submits ('Submit'/'Next' row). On a
//      multiSelect free-text row typing already ticks it, so no Enter (Enter would untick it).
// Orca has no atomic compare-and-send: a change on the PC between a check and the next key cannot be ruled
// out, but each step re-reads the screen first and stops at the first difference.
async function readAskMenu(handle, io) {
  return (await (io.readThread ?? readThread)(handle)).menu;
}

async function chooseAsk(handle, menu, id, value, text, io) {
  const send = io.sendToThread ?? sendToThread;
  validateChoice(menu, id, value);
  const option = menu.options.find(o => o.value === value);
  const typed = option.freeText ? askFreeText(text) : undefined;
  if (!option.freeText && text !== undefined) {
    throw Object.assign(new Error('Only the Type something row takes a typed answer.'), { code: 'unknown-choice' });
  }
  const changed = () => Object.assign(new Error('Question changed. Reopen the thread before choosing.'), { code: 'menu-changed' });
  const keys = askMoveKeys(menu, menu.highlighted, value);
  if (keys) {
    await send(handle, keys, false);
    const moved = await readAskMenu(handle, io);
    if (moved?.kind !== 'ask' || moved.id !== menu.id || moved.highlighted !== value) throw changed();
  }
  if (typed !== undefined) {
    await send(handle, typed, false);
    const shown = await readAskMenu(handle, io);
    // The row's label is now the typed text, so the dialog's id changed; the cursor and the row must not.
    if (shown?.kind !== 'ask' || shown.highlighted !== value || !askShowsText(shown, value, typed)) {
      throw Object.assign(new Error('The typed answer did not appear in the dialog. Check the PC; nothing was submitted.'), { code: 'send-uncertain' });
    }
    if (menu.multiSelect) return { sent: typed };
    await send(handle, KEY_ENTER, false);
    return { sent: typed };
  }
  await send(handle, KEY_ENTER, false);
  return { sent: option.label };
}

// 番号付きの選択肢(❯ 1. Yes / 2. … )が画面に出ているか
export async function hasNumberedMenu(handle) {
  if (isHermes(handle) || isChat(handle)) return false;
  const { terminal } = await orca(['terminal', 'read', '--terminal', handle, '--screen']);
  const tail = (terminal.tail || []).slice(-25);
  // 返答中の箇条書き「1. 2.」と区別するため、選択中の印 ❯ が付いた番号行を必須にする
  // 選択中の印は Claude Code が ❯、Codex が ›
  const selected = tail.some((l) => /^\s*[❯›]\s*\d+\.\s/.test(l));
  return selected && tail.filter((l) => /^\s*([❯›]\s*)?\d+\.\s/.test(l)).length >= 2;
}

export async function sendToThread(handle, text, enter) {
  if (isHermes(handle)) return hermes.send(handle, text, enter);
  if (isChat(handle)) throw Object.assign(new Error(CHAT_READ_ONLY), { code: 'read-only' });
  await requireLiveTerminal(handle);
  const args = ['terminal', 'send', '--terminal', handle, '--text', text];
  if (enter) args.push('--enter');
  return orca(args);
}

export async function usage() {
  const { antigravityUsage, collectUsage } = await import('./usage.mjs');
  const [result, agy] = await Promise.all([orca(['account', 'list']).catch(() => null), antigravityUsage()]);
  return collectUsage(result?.rateLimits, undefined, agy);
}

export async function listWorkspaces() {
  const { worktrees } = await orca(['worktree', 'list']);
  return worktrees
    .filter((w) => !w.isArchived)
    .map((w) => ({
      id: w.id,
      name: w.path.split(/[\\/]/).pop() + (w.isMainWorktree ? '' : `:${w.displayName}`),
      // Orca's own last-activity time orders the picker's Recent workspaces.
      lastActivityAt: Number.isFinite(w.lastActivityAt) ? w.lastActivityAt : undefined,
    })).concat(hermesCatalog()); // Hermes bots/jobs, marked 'hermes', for the Hermes picker.
}

export async function readBoardWorkspaces() {
  const limit = 2_000;
  const options = { timeoutMs: 2_500 };
  const [listed, ui, repos] = await Promise.all([
    readOrca('worktree.list', { limit }, ['worktree', 'list', '--limit', String(limit)], r => Array.isArray(r.worktrees), options),
    // Orca's Workspace board reads this ordered array, including renamed defaults and empty custom lanes.
    // The CLI exposes each card's status but has no command for this UI setting.
    desktopCall('ui.get', {}).then(r => r.ui).catch(() => null),
    readOrca('repo.list', {}, ['repo', 'list'], r => Array.isArray(r.repos), options).then(r => r.repos, () => []),
  ]);
  if (!Array.isArray(listed.worktrees)) throw new Error('Orca returned an invalid workspace list');
  return { worktrees: listed.worktrees, statuses: ui?.workspaceStatuses, repos: Array.isArray(repos) ? repos : [] };
}

export async function moveBoardWorkspace(selector, status) {
  let moved;
  try {
    moved = await desktopCall('worktree.set', { worktree: selector, workspaceStatus: status });
  } catch (error) {
    if (error.submitted && error.rpcCode !== 'method_not_found') throw error;
    moved = await orca(['worktree', 'set', '--worktree', selector, '--workspace-status', status]);
  }
  if (moved.warnings?.length || moved.worktree?.workspaceStatus !== status) {
    throw new Error('Orca did not confirm the board move');
  }
}

export async function startSession({ workspaceId, command, prompt }) {
  if (command !== 'codex') throw new Error('Only default Codex sessions are enabled');
  const created = await orca(['terminal', 'create', '--worktree', `id:${workspaceId}`, '--command', command]);
  const handle = created.terminal?.handle || created.handle;
  if (!handle) throw new Error('terminal create returned no handle');
  if (!prompt) return { handle, sent: false };
  // 起動途中に送った入力は失われるので、TUI が落ち着くのを確認してから送る
  const w = await orca(
    ['terminal', 'wait', '--terminal', handle, '--for', 'tui-idle', '--timeout-ms', '60000'],
    { timeoutMs: 70000 },
  ).catch(() => null); // タイムアウトは ok:false + 非ゼロ終了で返る
  if (!w?.wait?.satisfied) return { handle, sent: false, reason: 'notReady' };
  // 初回フォルダの信頼確認などのダイアログに指示を打ち込まないよう、画面を見てから送る
  const { terminal } = await orca(['terminal', 'read', '--terminal', handle, '--screen']);
  if (/Enter to confirm|trust this folder|Do you want to/i.test((terminal.tail || []).join('\n'))) {
    return { handle, sent: false, reason: 'dialog' };
  }
  await sendToThread(handle, prompt, true);
  return { handle, sent: true };
}
