// How the bridge process ends (2026-12-02).
//
// The server's children (whisper-server, the chat speech worker) are stopped by `process.once('exit')`
// handlers in bridge/whisper.mjs and bridge/chat-voice.mjs. Those handlers run only when the process leaves
// through process.exit(); a signal's default action or TerminateProcess skips them, and the child is
// orphaned. So every stop request here ends in process.exit(0):
// - From the supervisor (scripts/start.mjs) over its IPC channel: a { type: 'shutdown' } message.
// - The IPC channel closing: the supervisor was killed outright (taskkill /F, Stop-Process, SIGKILL) and
//   cannot ask. Without this the server would keep running with no supervisor.
// - A stop signal sent to the server itself (Ctrl+C in a terminal, kill, a closed console window).
import { constants } from 'node:os';

// SIGBREAK exists only on Windows (Ctrl+Break); SIGHUP is also what Windows sends when the console closes.
export const STOP_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'].filter((name) => name in constants.signals);

/**
 * Make stop requests leave through process.exit(0) so the 'exit' handlers stop child processes.
 * @param {NodeJS.Process} proc The process to wire (a stub in tests).
 * @param {(message: string) => void} log Where the one-line stop note goes.
 * @returns {(reason: string) => void} The leave function (used by tests).
 */
export function leaveOnStop(proc = process, log = (message) => console.log(message)) {
  let leaving = false;
  const leave = (reason) => {
    if (leaving) return;
    leaving = true;
    // No note when the supervisor is gone: stdout is its pipe, now closed, and nobody reads it.
    if (reason !== 'supervisor gone') {
      try { log(`bridge stopping (${reason})`); } catch { /* a closed stdout must not block the exit */ }
    }
    proc.exit(0);
  };
  // proc.send exists only when a parent spawned this process with an 'ipc' stdio entry.
  if (typeof proc.send === 'function') {
    proc.on('message', (message) => { if (message && message.type === 'shutdown') leave('supervisor asked'); });
    proc.on('disconnect', () => leave('supervisor gone'));
  }
  for (const signal of STOP_SIGNALS) proc.on(signal, () => leave(signal));
  return leave;
}
