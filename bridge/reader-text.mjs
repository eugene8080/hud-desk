import { canJoinProse, joinSoftLines, LIST_ITEM, reflowProse, trimBlankRows } from './unwrap-text.mjs';
import { antigravityFrame, antigravityRows, isAntigravity } from './agy-screen.mjs';
import { codingScreenMessages, codingScreenModel, isGrok, isOpenCode } from './coding-screen.mjs';

export const UNAVAILABLE_CONVERSATION = 'Conversation-only text is unavailable for this terminal format.';
const screenReaders = new Set(['claude', 'codex', 'cursor', 'openclaude', 'antigravity', 'agy',
  'opencode', 'opencode2', 'pi', 'grok', 'grok-build', 'hermes']);
export const codingConversation = (lines, provider, columns) => terminalConversation(lines, provider, columns) ||
  (screenReaders.has(provider) ? '' : `> ${UNAVAILABLE_CONVERSATION}`);

// Preserve role boundaries and hanging indentation without spacer rows between turns.
// Preserve explicit paragraph/code line breaks. Native text uses a proportional
// font, so a fixed character count wastes width and cannot predict visual wraps.
// Let the native container wrap each original line to its actual pixel width.
export function formatMessages(messages, { preserveIndent = false } = {}) {
  return messages.filter(m => ['user', 'assistant'].includes(m.role) && m.text.trim())
    .map(m => (preserveIndent ? trimBlankRows(m.text) : m.text.trim())
      .split('\n').map((line, i) => `${i ? '  ' : m.role === 'user' ? '/ ' : '> '}${line}`).join('\n'))
    .join('\n');
}

// Compact model label for the one-row reader status, e.g. claude-opus-5-5 ->
// Opus5.5, gpt-6-astra + medium effort -> GPT-6-Astra med. Unknown -> ''.
const EFFORT = { minimal: 'min', low: 'low', medium: 'med', high: 'high', xhigh: 'xhigh' };
export function modelLabel(model, effort) {
  if (typeof model !== 'string' || !/^[\w.-]{1,64}$/.test(model)) return '';
  const claude = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/i.exec(model);
  if (claude) return claude[1][0].toUpperCase() + claude[1].slice(1).toLowerCase() + claude[2] + (claude[3] ? `.${claude[3]}` : '');
  const name = model.split('-').map(part => /^gpt$/i.test(part) ? 'GPT' : part.charAt(0).toUpperCase() + part.slice(1)).join('-');
  const level = typeof effort === 'string' ? EFFORT[effort] ?? '' : '';
  return level ? `${name} ${level}` : name;
}

// Raw model IDs from local runtimes carry routing noise the status row cannot
// show: a provider path ('hf.co/Jackrong/...'), an Ollama tag (':latest', ':Q4_K_M')
// and a '-GGUF' packaging suffix. Keep the model's own name, then compact it.
export function modelName(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  const name = raw.trim().split('/').pop().replace(/:[\w.-]+$/, '').replace(/[-_.]gguf$/i, '');
  return modelLabel(name) || '';
}

// Keep exact IDs and tags for processing status, with a readable name for known Claude versions.
export function processingModelLabel(model) {
  if (typeof model !== 'string') return undefined;
  const version = /^(?:anthropic\/)?(claude-(?:opus|sonnet|haiku)-\d+(?:-\d{1,2})?)(?:-\d{8})?$/i.exec(model);
  return version ? modelLabel(version[1]).replace(/^([A-Za-z]+)(\d)/, '$1 $2') : model;
}

// Codex prints 'GPT-6-Astra medium · <cwd> · <title>' in its footer. Read the
// model from the bottom rows only when no saved transcript supplies it.
export function terminalModel(lines, provider) {
  if (isAntigravity(provider)) return antigravityFrame(lines).model;
  const coding = codingScreenModel(lines || [], provider);
  if (coding) return provider === 'pi' || (isOpenCode(provider) && !coding.includes(' ')) ? modelName(coding) : coding;
  for (const line of (lines || []).slice(-8).reverse()) {
    const match = /^\s*(gpt-[\w.-]+)\s+(minimal|low|medium|high|xhigh)\s+·\s/i.exec(line);
    if (match) return modelLabel(match[1].toLowerCase(), match[2].toLowerCase());
    // Cursor's agent CLI: 'Composer 2.5 Fast · 33.6%   Run Everything'.
    const cursor = /^\s*([A-Z][\w.+-]*(?: [\w.+-]+){0,3}) · \d+(?:\.\d+)?%(?:\s|$)/.exec(line);
    if (cursor && cursor[1].length <= 24) return cursor[1];
    // OpenClaude (Claude Code fork): 'GPT-5.6 Sol · ctx ~984/272K (<1%) · $0.00   ● high · /effort'.
    const open = /^\s*([A-Za-z][\w.+-]*(?: [\w.+-]+){0,3}) · ctx\b/.exec(line);
    if (open && open[1].length <= 24) {
      const effort = /●\s*(minimal|low|medium|high|xhigh)\b/i.exec(line)?.[1]?.toLowerCase();
      return effort ? `${open[1]} ${EFFORT[effort]}` : open[1];
    }
    // OpenCode: '┃  Build · hf.co/Jackrong/Qwopus3.8-27B-Coder-Flash-GGUF:Q4_K_M'.
    const opencode = /^\s*┃\s+[A-Z][a-z]+ · (\S+)\s*$/.exec(line);
    if (opencode) { const name = modelName(opencode[1]); if (name) return name; }
  }
  return '';
}

const CODEX_TOOL = /^(?:Ran|Explored|Edited|Added|Deleted|Updated Plan|Called|Searched|Read|Listed|Waited|Worked|Working|Thinking|Reasoning|Model changed|You have|Context|Compact|Exited \(status)\b/;
const CLAUDE_TOOL = /^(?:[A-Z][A-Za-z]*(?: [A-Z][A-Za-z]*)?\(|[\w.-]+ - [\w .-]+ \(MCP\)|Update Todos\b|Agent ".*" (?:finished|launched|failed|stopped))/;

// Terminal UI chrome is not conversation. Restrict recognition to the trailing
// composer/footer region, preserving genuine messages quoting these strings.
export function stripTerminalChrome(lines) {
  const start = Math.max(0, lines.length - 10);
  const hint = line => /^(?:← for agents\b|\? for shortcuts\b|[⏵▶►]+\s*(?:accept edits|bypass permissions)|(?:accept edits|bypass permissions) on\b)/i.test(line.trim());
  for (let i = lines.length - 1; i >= start; i--) {
    const line = lines[i].trim();
    const empty = /^[›❯]\s*$/.test(line) || (/^>\s*$/.test(line) && lines.slice(i + 1).some(hint));
    const placeholder = /^[›❯>]\s*(?:Ask (?:Codex|Claude|Cursor|Pi)\b|Try ["“]|Type (?:a |your )?(?:message|prompt)\b|Add a follow-up\b)/i.test(line);
    const tail = lines.slice(i + 1);
    if (empty || (placeholder && (tail.some(hint) || /^› Ask Codex to do anything$/.test(line)))) return lines.slice(0, i);
    if (hint(line)) {
      for (let p = i - 1; p >= Math.max(start, i - 5); p--) {
        if (/^[•⏺●]\s/.test(lines[p].trim())) break;
        if (/^[›❯>]\s/.test(lines[p].trim()) || /^[›❯>]$/.test(lines[p].trim())) return lines.slice(0, p);
      }
      // Some harnesses render the footer without a visible input marker.
      let cut = i;
      while (cut > start && /(?:[A-Z]:\\|~\/|\/(?:home|Users)\/|tokens?\s*[:·]|context\s*[:·])/i.test(lines[cut - 1])) cut--;
      return lines.slice(0, cut);
    }
  }
  return lines;
}

// Cursor's agent CLI indents replies by two spaces and everything else (tool
// summaries, command output, diffs) by four, under a two-space '$ command' or a
// four-space 'Read/Grepped/Edited ...' header. A four-space line continues a reply
// only directly after reply text (wrapped bullets). Footer: '→ Add a follow-up',
// the model/context line and the working directory. The screen does not mark the
// user's own messages, so every kept line is shown as the agent's.
const CURSOR_TOOL = /^(?:Read|Reading|Grepped|Grepping|Glob|Globbed|Listed|Searched|Edited|Editing|Wrote|Created|Deleted|Ran|Running|Fetched|Explored|Thought|Thinking|Updated|…|▎)/u;
const indentOf = line => line.length - line.trimStart().length;
// Common full-width screen glyphs use two cells. Combining marks and variation
// selectors occupy no cell of their own.
const wide = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Emoji_Presentation}\uff01-\uff60\u3000-\u303f]/u;
const screenWidth = line => [...line].reduce((width, ch) =>
  width + (/\p{Mark}|\u200d/u.test(ch) ? 0 : wide.test(ch) ? 2 : 1), 0);

// The widest row of a screen capture, in screen cells. A TUI never draws past the pane's right edge, and
// Claude's rule lines and the Codex/Cursor footers run (almost) to it, so this is the pane width as the
// capture shows it. Orca reports no column count (checked 2026-12-11: `terminal show` and `terminal read`
// have none), so this is the only width evidence a screen read carries.
export const screenSpan = lines => (lines || []).reduce((max, line) => Math.max(max, screenWidth(String(line ?? '').trimEnd())), 0);

function wrapCandidate(left, right) {
  const leftBody = left.text.trimStart(), rightBody = right.text.trimStart();
  const marker = LIST_ITEM.exec(leftBody)?.[0] || '';
  const textColumn = left.column + indentOf(left.text) + marker.length;
  if (right.startsBlock || LIST_ITEM.test(rightBody) || !canJoinProse(left.text) ||
      textColumn !== right.column + indentOf(right.text)) return null;
  const used = left.column + screenWidth(left.text.trimEnd());
  // tail: the left row's last token; head: the right row's first token (see cutToken).
  const head = rightBody.match(/^\S+/u)[0];
  return { used, through: used + screenWidth(head), textColumn, head, tail: left.text.trimEnd().match(/\S+$/u)[0],
    continuesSentence: !/[.!?…:]\s*$/u.test(leftBody) && /^\p{Ll}/u.test(rightBody) };
}

function inferColumns(pairs) {
  // Each candidate supports the widths at which its row fits but the next
  // word would not. Prefer the width supported by the most nearby pairs.
  const edges = new Map();
  const add = (at, delta) => edges.set(at, (edges.get(at) || 0) + delta);
  for (const pair of pairs) {
    if (!pair || pair.used < 40) continue;
    add(pair.used, 1);
    add(pair.through + 1, -1);
  }
  let width = 0, support = 0, best = 0;
  for (const [column, delta] of [...edges].sort(([left], [right]) => left - right)) {
    support += delta;
    if (support > best) { best = support; width = column; }
  }
  if (best >= 2) return width;
  // A single pair can still be a wrap in a short capture. Require a likely
  // sentence continuation, since there is no corroborating row.
  return pairs.find(pair => pair?.used >= 40 && pair.continuesSentence)?.used || 0;
}

// Orca shows an agent session either as its terminal or as a chat. While the chat is shown, Orca leaves
// the hidden pane's PTY very narrow (2026-12-11, read-only: two Claude panes at 10 columns, a Codex pane
// at 22), and the agent's TUI draws every reply wrapped at that width. inferColumns counts only rows of
// 40+ columns, so no row of such a pane was rejoined: each 8-20 character row reached the glasses as its
// own line. A narrow capture shows its own width instead: Claude's two rule lines and its full prose rows,
// and Codex's full prose rows and footer, all end at the pane's last column, where both TUIs wrap (the
// live panes above: 20-32 rows of a 50-52-row capture within one column of it). narrowSpan answers that width
// when at least NARROW_ROWS rows end within one column of the widest row and it is under NARROW_SPAN;
// otherwise 0, and the 2026-12-01 inference applies unchanged (a wide pane, or a small capture whose
// widest row is just its longest line).
const NARROW_SPAN = 64;
const NARROW_ROWS = 3;
export function narrowSpan(lines) {
  const widths = (lines || []).map(line => screenWidth(String(line ?? '').trimEnd()));
  const span = Math.max(0, ...widths);
  if (span < 4 || span >= NARROW_SPAN) return 0;
  return widths.filter(width => width >= span - 1).length >= NARROW_ROWS ? span : 0;
}

// A word wrapper moves a word that fits on one row to the next row whole, so a token wider than the
// whole text column was cut where the row ended: a path, a URL, an identifier, or (at a 10-column pane)
// any long word. Join such a cut with no space, never 'pa th'. Proof needed: the row ends exactly at the
// wrap width, its last token plus the next row's first token is wider than the text column, and the next
// row's first token is itself a piece of a token: it starts with closing punctuation or a path separator
// ('https:|//example.org'), or holds a character prose words lack ('sam|ple-reports/2026'). A row that
// one cut token fills exactly is often that token's last piece, followed by an ordinary word
// ('...-final.md|and'), so the left row alone proves nothing. Letters only on the next row stay a word
// boundary: 'transcri|pt' and 'long|sentence' draw the same rows at 8 columns, and an extra space misreads
// less than two words run together. So does an opening bracket or quote ('final.md|(2026)').
const CLOSES = /^(?:[,.;:!?)\]}%'’]|[/\\])/u;
const OPENS = /^[(\[{"'“‘<]/u;
const ENDS_SENTENCE = /[.,;:!?)\]}"'”’…]$/u;
const TOKEN_CHAR = /[/\\_@#=~&+|$%:-]|\p{L}\.\p{L}/u;
function cutToken(pair, width) {
  if (pair.used !== width || screenWidth(pair.tail + pair.head) <= width - pair.textColumn) return false;
  if (CLOSES.test(pair.head)) return true;
  return !OPENS.test(pair.head) && !ENDS_SENTENCE.test(pair.tail) && TOKEN_CHAR.test(pair.head);
}

// narrow: narrowSpan of the whole capture (0 = wide or unknown). A reported column count still wins.
function terminalText(rows, columns, narrow = 0) {
  const reported = Number.isInteger(columns) && columns > 0 ? columns : 0;
  return reflowProse(rows.map(row => row.text), (paragraph, start) => {
    const pairs = paragraph.slice(1).map((_, i) => wrapCandidate(rows[start + i], rows[start + i + 1]));
    const width = reported || narrow || inferColumns(pairs);
    return joinSoftLines(paragraph, (_, __, i) => {
      const pair = pairs[i];
      if (!pair || pair.used > width || width > pair.through) return false;
      return cutToken(pair, width) ? '' : ' ';
    });
  }, { terminal: true }).join('\n');
}

export function cursorConversation(lines, columns) {
  let end = lines.length;
  const follow = lines.findLastIndex(line => /^\s*→\s/.test(line));
  if (follow >= 0 && follow >= lines.length - 6) end = follow;
  const kept = [];
  let mode = 'none'; // 'reply' while reply text continues, 'tool' inside a tool block
  for (const raw of lines.slice(0, end)) {
    const indent = raw.length - raw.trimStart().length;
    const line = raw.trim();
    if (!line) {
      if (mode === 'reply') kept.push({ text: '', column: indent });
      mode = mode === 'tool' ? 'tool' : 'none';
      continue;
    }
    if (indent <= 3) {
      if (line.startsWith('$ ') || /^(?:Cursor Agent\b|v\d{4}\.|Tip:)/.test(line)) { mode = 'tool'; continue; }
      kept.push({ text: raw.slice(indent), column: indent, startsBlock: mode !== 'reply' });
      mode = 'reply';
    } else if (mode === 'reply' && !CURSOR_TOOL.test(line)) {
      const last = kept.at(-1);
      const marker = LIST_ITEM.exec(last.text)?.[0] || '';
      // Cursor signals bullet continuation with extra indent even when its
      // terminal rows are already shorter than the physical pane.
      if (marker && last.column + marker.length === indent && /^\p{Ll}/u.test(line) && !/[|│┃]/u.test(line)) last.text += ' ' + line;
      else kept.push({ text: raw.slice(2), column: 2 });
    } else mode = 'tool';
  }
  return kept.length ? formatMessages([{ role: 'assistant', text: terminalText(kept, columns, narrowSpan(lines)) }]) : '';
}

export function terminalConversation(lines, provider, columns) {
  if (isAntigravity(provider)) {
    const width = columns || screenSpan(lines);
    return formatMessages(antigravityRows(lines).map(({ role, rows }) => ({ role, text: terminalText(rows, width) })),
      { preserveIndent: true });
  }
  if (isOpenCode(provider) || isGrok(provider)) return formatMessages(codingScreenMessages(lines, provider), { preserveIndent: true });
  if (provider === 'cursor') return cursorConversation(lines, columns);
  if (provider === 'openclaude') provider = 'claude'; // Claude Code fork, same screen
  const messages = [];
  let current = null;
  const user = provider === 'claude' ? '❯' : '›';
  const replies = provider === 'claude' ? ['⏺', '●'] : ['•'];
  const tool = provider === 'claude' ? CLAUDE_TOOL : CODEX_TOOL;
  // Unknown terminal formats cannot safely distinguish tools from actual replies.
  if (!['codex', 'claude'].includes(provider)) return '';
  for (const raw of stripTerminalChrome(lines)) {
    const line = raw.trim();
    const indent = indentOf(raw);
    if (line === user || line.startsWith(user + ' ')) {
      const prefix = indent + 2;
      current = line.length > 1 ? { role: 'user', indent: prefix,
        rows: [{ text: raw.slice(prefix), column: prefix }] } : null;
      if (current) messages.push(current);
    } else if (replies.some(reply => line.startsWith(reply + ' '))) {
      const text = line.slice(1).trim();
      const prefix = indent + 2;
      current = tool.test(text) ? null : { role: 'assistant', indent: prefix,
        rows: [{ text: raw.slice(prefix), column: prefix }] };
      if (current) messages.push(current);
    } else if (/^(?:[└⎿⚠■]|[✻✢✳✶✽∴◐◓◑◒⠁-⣿]\s|─{3,}|\+ Show details|↓ Back to bottom)/u.test(line)) {
      current = null;
    } else if (current) {
      const column = Math.min(indent, current.indent);
      current.rows.push({ text: line ? raw.slice(column) : '', column });
    }
  }
  const narrow = narrowSpan(lines);
  return formatMessages(messages.map(({ role, rows }) => ({ role, text: terminalText(rows, columns, narrow) })),
    { preserveIndent: true });
}
