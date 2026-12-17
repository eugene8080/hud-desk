// The "learn from use" side of the speech-error funnel (Eugene, 2026-12-18). When a spoken command misses and, within
// WINDOW_MS, the user does what they meant (says it again and it matches, or taps the module), the pair
// (heard -> meant) goes to the PC bridge's local log. scripts/voice-mishearings.mjs summarises the log and proposes
// alias-table rows; a person accepts them. Nothing is ever added automatically (docs/voice-commands.md, "Speech errors").
export const MISHEARING_WINDOW_MS = 10_000;
// A command is one to three words. A longer miss is conversation, and never leaves the app.
const MAX_WORDS = 6;
const MAX_CHARS = 48;

export type MishearingPair = { heard: string; meant: string; via: 'voice' | 'tap' };

// The words as the matcher reads them: lower case, letters and apostrophes only; undefined when it cannot be a command.
export function mishearingText(heard: string): string | undefined {
  const text = heard.normalize('NFKC').toLowerCase().replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text || text.length > MAX_CHARS || text.split(' ').length > MAX_WORDS) return;
  return text;
}

export function createMishearingTracker(send: (pair: MishearingPair) => void, now: () => number = Date.now) {
  let pending: { heard: string; at: number } | undefined;
  return {
    // A command that missed: remember it for the window.
    miss(heard: string) {
      const text = mishearingText(heard);
      pending = text ? { heard: text, at: now() } : undefined;
    },
    // The user then did something: said a command that matched (heard = what they said) or tapped (via 'tap').
    resolved(meant: string, via: 'voice' | 'tap', heard = '') {
      const miss = pending;
      if (!miss || now() - miss.at > MISHEARING_WINDOW_MS) { pending = undefined; return; }
      // The same words again are not a correction of themselves.
      if (via === 'voice' && mishearingText(heard) === miss.heard) return;
      pending = undefined;
      send({ heard: miss.heard, meant, via });
    },
    clear() { pending = undefined; },
  };
}
