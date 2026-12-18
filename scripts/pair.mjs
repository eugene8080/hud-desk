import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { parseOrigin } from '../app/src/bridge-origin.mjs';
import { token } from '../bridge/secrets.mjs';
import { clipboardCommand } from '../bridge/platform.mjs';
import { relayIdentity, relayOrigin, relayRouteId } from '../bridge/relay-config.mjs';
import { readLocalConfig } from './self-host-config.mjs';

export function pairingCode({ publicOrigin, origin, getToken, getRelayCode }) {
  const address = parseOrigin(origin ?? publicOrigin);
  if (origin !== undefined && !address) {
    throw new Error('--origin requires an HTTPS origin such as https://pc.example.net:8443');
  }
  if (address) return `eho3.${Buffer.from(address).toString('base64url')}.${getToken()}`;
  // No address and no relay: an eho1 code carries no route, so the phone cannot reach this PC with it alone.
  // Print the instruction instead of a code that looks right and fails (Eugene, 2026-12-18).
  const relay = getRelayCode?.();
  if (relay) return relay;
  throw new Error(NO_ADDRESS_MESSAGE);
}

export const NO_ADDRESS_MESSAGE = [
  'No pairing code yet: this PC has no address for the phone to use.',
  '1. Turn on Tailscale on this PC and on your phone (same account).',
  '2. Run the HUD Desk setup again in this folder. Windows: scripts/setup-windows.ps1 in PowerShell as administrator.',
  '   macOS: scripts/setup-macos.sh. It sets up Tailscale Serve and saves the address.',
  '3. Run npm run pair again.',
  'Or give the address yourself: npm run pair -- --origin https://<pc>.<tailnet>.ts.net:8443',
].join('\n');

export function printPairingCode(code, { print = console.log, copy = copyToClipboard } = {}) {
  print('Pairing code (paste into HUD Desk on your phone):');
  print(code);
  if (code.startsWith('eho2.')) return;
  try {
    copy(code);
    print('Pairing code copied to the clipboard.');
  } catch {
    print('Clipboard unavailable. Copy the code above.');
  }
}

function copyToClipboard(code) {
  const clipboard = clipboardCommand();
  if (!clipboard) throw new Error('Clipboard unavailable');
  execFileSync(clipboard, { input: code, windowsHide: true });
}

function main(args) {
  if (args.length && (args.length !== 2 || args[0] !== '--origin')) {
    throw new Error('Usage: npm run pair -- [--origin https://pc.example.net:8443]');
  }
  const config = readLocalConfig();
  const code = pairingCode({
    publicOrigin: config?.publicOrigin,
    origin: args[1],
    getToken: token,
    getRelayCode() {
      if (!relayOrigin()) return null;
      const { registration, key } = relayIdentity();
      return `eho2.${relayRouteId(registration)}.${key}`;
    },
  });
  printPairingCode(code);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
