// Keep in sync with bridge/version.mjs, even in app-only releases.
export const LATEST_BRIDGE_VERSION = '1.0.275';

export function compareBridgeVersions(left: string, right: string): number {
  const a = left.split('.').map(Number);
  const b = right.split('.').map(Number);
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

export function bridgeUpdateAvailable(capabilities: { bridgeVersion?: unknown } | null, demo: boolean): boolean {
  if (demo || !capabilities) return false;
  const { bridgeVersion } = capabilities;
  // A successful response without the version came from a bridge that predates this field.
  return bridgeVersion === undefined || (typeof bridgeVersion === 'string' && /^\d+\.\d+\.\d+$/.test(bridgeVersion)
    && compareBridgeVersions(bridgeVersion, LATEST_BRIDGE_VERSION) < 0);
}
