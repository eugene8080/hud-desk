// Claude (workspace) PreToolUse hook (2026-12-15, Run code and skills). Claude Code runs it before each Write, Edit,
// MultiEdit or NotebookEdit call of a code-enabled workspace run (bridge/ai-workspace.mjs claudeWorkspaceArgs) and
// passes the call as JSON on stdin. It denies a code or environment file (bridge/ai-workspace.mjs isCodePath) inside
// the working folder and points Claude at the chat's scratch folder; everything else passes to the CLI's own checks.
// The two folders come from the run's environment (HUD_WORKSPACE_FOLDER, HUD_WORKSPACE_SCRATCH), so no path is
// quoted into a shell command. Unreadable input is denied: the matcher only sends write tools here.
import { realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { insidePath, isCodePath } from './ai-workspace.mjs';

const deny = reason => ({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny',
  permissionDecisionReason: reason } });

// The nearest existing ancestor resolved through links, then the rest appended: a write through a junction into the
// working folder counts as inside it.
function realish(path) {
  let head = path, tail = [];
  for (;;) {
    try { return resolve(realpathSync.native(head), ...tail); }
    catch {
      const up = dirname(head);
      if (up === head) return path;
      tail = [basename(head), ...tail];
      head = up;
    }
  }
}

// input: the hook JSON. Returns the hook's stdout object, or null to let the call through.
export function hookDecision(input, env = process.env, platform = process.platform) {
  const folder = env.HUD_WORKSPACE_FOLDER, scratch = env.HUD_WORKSPACE_SCRATCH;
  if (!folder || !isAbsolute(folder)) return null;
  const toolInput = input?.tool_input;
  const target = toolInput?.file_path ?? toolInput?.notebook_path;
  if (typeof target !== 'string' || !target) return deny('HUD Desk could not read this file call.');
  const base = typeof input.cwd === 'string' && isAbsolute(input.cwd) ? input.cwd : folder;
  const path = realish(resolve(base, target));
  const realFolder = realish(folder);
  if (!insidePath(path, realFolder, platform)) return null;
  if (scratch && isAbsolute(scratch) && insidePath(path, realish(scratch), platform)) return null;
  if (!isCodePath(relative(realFolder, path))) return null;
  return deny(`HUD Desk keeps scripts, code and environment files out of the working folder. Write ${basename(path)} ` +
    `to the scratch folder${scratch ? ' ' + scratch : ''} instead; put only finished documents in the working folder.`);
}

async function main() {
  let text = '';
  for await (const chunk of process.stdin) text += chunk;
  let input = null;
  try { input = JSON.parse(text); } catch { /* denied below */ }
  const decision = input ? hookDecision(input) : deny('HUD Desk could not read this file call.');
  if (decision) process.stdout.write(JSON.stringify(decision));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => {
    process.stdout.write(JSON.stringify(deny('HUD Desk could not check this file call.')));
  });
}
