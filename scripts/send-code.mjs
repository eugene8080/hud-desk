// npm run send:code (2026-12-04): prints the Send to HUD Desk setup code for this PC's bridge and copies it to
// the clipboard, for the desktop Chrome extension's options page (and the Android share target's setup page).
// The code is `<publicOrigin>/share/#key=<add-only key>` (extension/lib/send-core.js setupAddress): the
// bridge address from bridge/config.local.json (written by the self-host setup) and the Reader's add-only key.
//
// Read only: the key is made by the bridge (on the phone page's first 'Send to HUD Desk' look), never here,
// so a running bridge's copy of the key and the file cannot disagree. The key can only add pages to the
// Reader (docs/reader.md); it is still a key: the script prints it only on this PC's own console.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseOrigin } from '../app/src/bridge-origin.mjs';
import { clipboardCommand } from '../bridge/platform.mjs';
import { setupAddress } from '../extension/lib/send-core.js';
import { readLocalConfig } from './self-host-config.mjs';

export const PAGE_KEY_FILE = fileURLToPath(new URL('../.local/reader/page-key', import.meta.url));

// -> the setup code; throws an Error whose message says what to do.
export function sendCode({ config = readLocalConfig(), keyFile = PAGE_KEY_FILE, origin } = {}) {
  const address = parseOrigin(origin ?? config?.publicOrigin ?? '');
  if (!address) {
    throw new Error('No bridge address: bridge/config.local.json has no publicOrigin. Run the self-host setup, or pass --origin https://<pc>.<tailnet>.ts.net:8443, or copy the code from the phone page (Settings > Reader > Send to HUD Desk).');
  }
  let key;
  try {
    key = readFileSync(keyFile, 'utf8').trim();
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    key = '';
  }
  if (!/^[A-Za-z0-9_-]{32}$/.test(key)) {
    throw new Error('No add-only key yet. On the phone, open Settings > Reader > Send to HUD Desk once (the bridge makes the key), then run this again.');
  }
  return setupAddress(address, key);
}

function main(args) {
  if (args.length && (args.length !== 2 || args[0] !== '--origin')) throw new Error('Usage: npm run send:code -- [--origin https://pc.example.net:8443]');
  const code = sendCode({ origin: args[1] });
  console.log('Send to HUD Desk setup code (paste it in the extension\'s options, or open it in Chrome on the phone):');
  console.log(code);
  const clipboard = clipboardCommand();
  if (!clipboard) return console.log('Clipboard unavailable. Copy the code above.');
  try {
    execFileSync(clipboard, { input: code, windowsHide: true });
    console.log('Copied to the clipboard.');
  } catch {
    console.log('Clipboard unavailable. Copy the code above.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
