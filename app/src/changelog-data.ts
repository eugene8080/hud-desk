// Generated from CHANGELOG.md by scripts/changelog.mjs. Do not edit by hand: edit CHANGELOG.md and run npm run changelog.
// Settings > Help > What's new draws these entries (app/src/whats-new.ts); the text stays English in every language.
export type ChangelogEntry = {
  version: string;
  anchor: string;
  date: string;
  publicRelease: boolean;
  paragraphs: string[];
  items: string[];
};

export const CHANGELOG_URL = "https://eugene8080.github.io/hud-desk/changelog.html";

export const CHANGELOG: readonly ChangelogEntry[] = [
  {
    "version": "1.0.397",
    "anchor": "v1-0-397",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "New: a running changelog. Settings > Help > What's new lists recent versions, the phone shows a short note after each update, and the full history is on the website.",
      "Fixed: AI Readout and AI Labels on Messaging pictures failed with every engine (bad request). The local model is now picked by its picture-reading ability."
    ]
  },
  {
    "version": "1.0.396",
    "anchor": "v1-0-396",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Power level now reads up to 200,000,000. Hit the maximum and Jarvis overloads and explodes, with sound on the phone; say stop, back or exit, or double-click the ring, to cancel."
    ]
  },
  {
    "version": "1.0.395",
    "anchor": "v1-0-395",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Hey Jarvis waits for you to start speaking: choose 3, 5, 10 or 15 s under Settings > Hey Jarvis > Wait for a command (default 5 s), counted from when the cue appears.",
      "Long commands are no longer cut short when you start late."
    ]
  },
  {
    "version": "1.0.394",
    "anchor": "v1-0-394",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Hey Jarvis has a new look: a centred box on every screen shows what it heard and the result, without covering or erasing the page.",
      "On the HUD home, the Jarvis panel shows its state and your newest words on separate rows."
    ]
  },
  {
    "version": "1.0.393",
    "anchor": "v1-0-393",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Fixed: Hey Jarvis could stay on 'Even app is hidden' after an app update."
    ]
  },
  {
    "version": "1.0.392",
    "anchor": "v1-0-392",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Jarvis notices the end of a command more reliably, and a wake word with nothing after it ends after 1.5 seconds.",
      "Saying the wake word again while Jarvis listens now gets a reply."
    ]
  },
  {
    "version": "1.0.391",
    "anchor": "v1-0-391",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "New glasses screen timeout (Settings > Glasses display): the glasses show a blank page after the time you choose, and the next touch brings the page back without acting on it. The default is Never."
    ]
  },
  {
    "version": "1.0.390",
    "anchor": "v1-0-390",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Jarvis understands looser wording through TypeSafe Jev or a local model on your PC.",
      "Removed: the OpenRouter nano option for Jarvis Understanding (a saved choice becomes Off)."
    ]
  },
  {
    "version": "1.0.389",
    "anchor": "v1-0-389",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Hey Jarvis is now for navigation only: open modules, pages and rows by voice. Anything else gets 'Not a navigation command'.",
      "Removed: stock lookup and price questions by voice, and sending a spoken question to AI Chat.",
      "Shorter listening window, and clearer labels while Jarvis waits."
    ]
  },
  {
    "version": "1.0.388",
    "anchor": "v1-0-388",
    "date": "2026-12-16",
    "publicRelease": false,
    "paragraphs": [],
    "items": [
      "Hey Jarvis accepts longer commands, tells you which source answered, and stops with a spoken exit word.",
      "AI Chat starts from a voice command only when you ask for it or confirm."
    ]
  }
];
