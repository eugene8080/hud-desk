const LABEL = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
const DOMAIN = new RegExp(`^(?:${LABEL}\\.)+${LABEL}$`);

// Accept domains only. URL also normalizes internationalized domain names for Chrome's match patterns.
export function browserSites(value) {
  if (!Array.isArray(value) || value.length > 40) return null;
  const sites = new Set();
  for (const entry of value) {
    if (typeof entry !== 'string' || entry.length > 253 || /[\s/:?#@\\%*]/u.test(entry.trim())) return null;
    let host;
    try { host = new URL(`https://${entry.trim().replace(/\.$/, '')}`).hostname; } catch { return null; }
    if (host.length > 253 || !DOMAIN.test(host) || /^\d+$/.test(host.split('.').at(-1)) ||
        /\.(?:localhost|local|internal|lan|home|ts\.net)$/.test(host)) return null;
    sites.add(host);
  }
  return [...sites];
}

export function allowedBrowserUrl(value, sites) {
  if (typeof value !== 'string' || value.length > 4096) return false;
  try {
    const { protocol, hostname, username, password, port } = new URL(value);
    return protocol === 'https:' && !username && !password && !port &&
      sites.some(site => hostname === site || hostname.endsWith(`.${site}`));
  } catch { return false; }
}

export const sitePattern = site => `https://*.${site}/*`;
export const isBrowserProfileId = value => typeof value === 'string' && /^[0-9a-f]{32}$/.test(value);
