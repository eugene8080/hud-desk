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

const FAILURE_CODES = new Set(['no-host-access', 'navigation-blocked', 'navigation-failed', 'load-timeout',
  'navigation-failed:open-tab', 'navigation-failed:start-navigation', 'navigation-failed:read-tab',
  'navigation-failed:no-window', 'navigation-failed:tabs-busy',
  'navigation-failed:error-page', 'navigation-failed:url-unavailable',
  'load-timeout:status-loading', 'load-timeout:status-complete',
  'rule-failed', 'script-failed', 'page-too-large', 'post-failed', 'login-or-challenge']);

// How the extension's wait for a declared paywalled part ended (1.0.6, browser-jobs.js paywallStep), sent beside a
// captured page as `paywall` and logged by the bridge. Part of the same wire format as the failure codes.
export const PAYWALL_OUTCOMES = Object.freeze(['present', 'appeared', 'quiet', 'budget']);

// How the wait for a loading placeholder in the article region ended (1.0.8, browser-jobs.js placeholderStep).
export const PLACEHOLDER_OUTCOMES = Object.freeze(['filled', 'quiet', 'cap', 'budget']);

// Shared wire and display format. Chrome errors and URLs never enter the diagnostic.
export function browserFailure(reason, status) {
  if (!FAILURE_CODES.has(reason)) return null;
  if (status === undefined) return reason;
  if (reason !== 'post-failed' || !Number.isInteger(status) || status < 100 || status > 599) return null;
  return `${reason} (HTTP ${status})`;
}
