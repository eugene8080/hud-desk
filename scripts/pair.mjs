import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseOrigin } from '../app/src/bridge-origin.mjs';
import { token } from '../bridge/secrets.mjs';
import { clipboardCommand } from '../bridge/platform.mjs';
import { relayIdentity, relayOrigin, relayRouteId } from '../bridge/relay-config.mjs';
import { readLocalConfig, savePublicOrigin } from './self-host-config.mjs';
import { encodeQr, renderQr } from './qr-terminal.mjs';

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

// Which step needs which window (Eugene, 2026-12-18): setup installs programs, so it runs as administrator; pairing only
// reads a file and the clipboard, so it runs in a normal PowerShell window.
export const NO_ADDRESS_MESSAGE = [
  'No pairing code yet: this PC has no address for the phone to use.',
  '1. Turn on Tailscale on this PC and on your phone (same account).',
  '2. Run the HUD Desk setup again. Setup needs PowerShell as administrator',
  '   (Windows: scripts/setup-windows.ps1; macOS: scripts/setup-macos.sh). It sets up Tailscale Serve and saves the address.',
  '3. Then run npm run pair again. Pairing does not need administrator: use a normal window.',
  'Or give the address yourself: npm run pair -- --origin https://<pc>.<tailnet>.ts.net:8443',
].join('\n');

// The bridge listens here on this PC; Tailscale Serve maps an HTTPS port of the tailnet name to it.
export const BRIDGE_PORT = 8787;

// Finds the tailscale command: PATH first, then the places the installers use.
export function tailscaleCandidates(env = process.env, platform = process.platform) {
  if (platform === 'win32') {
    return ['tailscale', ...[env.ProgramFiles, env['ProgramFiles(x86)']].filter(Boolean).map(dir => `${dir}\\Tailscale\\tailscale.exe`)];
  }
  if (platform === 'darwin') return ['tailscale', '/Applications/Tailscale.app/Contents/MacOS/Tailscale'];
  return ['tailscale'];
}

function runTailscale(args) {
  for (const command of tailscaleCandidates()) {
    if (command.includes('\\') || command.includes('/')) { if (!existsSync(command)) continue; }
    try {
      return execFileSync(command, args, { encoding: 'utf8', timeout: 8000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    } catch { /* try the next candidate */ }
  }
  return null;
}

function parseJson(text) {
  try { return JSON.parse(text); } catch { return null; }
}

// Asks Tailscale where the bridge is served. `run(args)` returns the command's stdout or null (a stub in tests).
// Reads `tailscale serve status --json`: Web["<name>.ts.net:<port>"].Handlers[path].Proxy points at the bridge port.
// Only an HTTPS port counts (TCP[port].HTTPS). The host name comes from the serve entry and is checked against
// `tailscale status --json` Self.DNSName when that is available. Returns an https origin or null.
export function discoverOrigin(run = runTailscale, bridgePort = BRIDGE_PORT) {
  const serve = parseJson(run(['serve', 'status', '--json']) ?? '');
  if (!serve || typeof serve !== 'object' || !serve.Web || typeof serve.Web !== 'object') return null;
  const status = parseJson(run(['status', '--json']) ?? '');
  const self = String(status?.Self?.DNSName ?? '').replace(/\.$/, '').toLowerCase();
  const found = [];
  for (const [hostPort, site] of Object.entries(serve.Web)) {
    const match = /^([^:]+):(\d+)$/.exec(hostPort);
    if (!match) continue;
    const [, host, port] = match;
    if (serve.TCP?.[port]?.HTTPS !== true) continue;
    if (self && host.toLowerCase() !== self) continue;
    const proxies = Object.values(site?.Handlers ?? {}).map(handler => String(handler?.Proxy ?? ''));
    const toBridge = proxies.some(proxy => {
      const url = /^(?:https?:\/\/)?(?:127\.0\.0\.1|localhost|\[::1\]):(\d+)/.exec(proxy);
      return url && Number(url[1]) === bridgePort;
    });
    if (toBridge) found.push({ host, port: Number(port) });
  }
  if (!found.length) return null;
  // Setup's own order is 8443, then 8444, then 10000: prefer the port the bridge was set up with.
  found.sort((a, b) => (a.port === 8443 ? -1 : b.port === 8443 ? 1 : a.port - b.port));
  return parseOrigin(`https://${found[0].host}:${found[0].port}`);
}

export function printPairingCode(code, { print = console.log, copy = copyToClipboard, qr = false } = {}) {
  print('Pairing code (paste into HUD Desk on your phone):');
  print(code);
  if (!code.startsWith('eho2.')) {
    try {
      copy(code);
      print('Pairing code copied to the clipboard.');
    } catch {
      print('Clipboard unavailable. Copy the code above.');
    }
  }
  if (!qr) return;
  // The clipboard is on the PC; the code is needed on the phone. A QR code lets the phone camera or Google Lens read it.
  let picture;
  try {
    picture = renderQr(encodeQr(code));
  } catch {
    return; // too long for the built-in encoder: the text code above still works
  }
  print('To get the code onto your phone: point the phone camera or Google Lens at this square, then copy the text it reads.');
  print(picture);
}

// Where the installed copy lives. Setup clones hud-desk into whatever folder it was started from, so users cannot
// guess it; `npm run pair:where` prints it for the manual steps in the docs.
export function installFolder(url = import.meta.url) {
  return fileURLToPath(new URL('..', url)).replace(/[\\/]$/, '');
}

function copyToClipboard(code) {
  const clipboard = clipboardCommand();
  if (!clipboard) throw new Error('Clipboard unavailable');
  execFileSync(clipboard, { input: code, windowsHide: true });
}

function main(args) {
  if (args.length === 1 && args[0] === '--where') {
    console.log(installFolder());
    return;
  }
  const noQr = args.includes('--no-qr');
  args = args.filter(arg => arg !== '--no-qr');
  if (args.length && (args.length !== 2 || args[0] !== '--origin')) {
    throw new Error('Usage: npm run pair -- [--origin https://pc.example.net:8443] [--no-qr]   or: npm run pair:where');
  }
  const config = readLocalConfig();
  let publicOrigin = config?.publicOrigin;
  if (!publicOrigin && args.length === 0) {
    // Setup did not save the address (or the file was lost) but Tailscale may still be serving the bridge.
    const found = discoverOrigin();
    if (found) {
      try {
        savePublicOrigin(found);
        console.log(`Found the bridge address from Tailscale and saved it: ${found}`);
      } catch (error) {
        console.log(`Found the bridge address from Tailscale (${found}) but could not save it: ${error.message}`);
      }
      publicOrigin = found;
    }
  }
  const code = pairingCode({
    publicOrigin,
    origin: args[1],
    getToken: token,
    getRelayCode() {
      if (!relayOrigin()) return null;
      const { registration, key } = relayIdentity();
      return `eho2.${relayRouteId(registration)}.${key}`;
    },
  });
  printPairingCode(code, { qr: !noQr && Boolean(process.stdout.isTTY) });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
