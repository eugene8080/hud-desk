// Pictures that a newsletter links to (<img src="https://...">) rather than attaches (Eugene,
// 2026-11-27: the Bloomberg Morning Briefing's images did not show). The URL comes from an email, so
// it is untrusted: only https on port 443, and the connection may reach only public addresses. The
// check runs inside the socket's DNS lookup, so a name cannot resolve to a public address for a check
// and a private one for the connection, and it runs again for every redirect. A private address would
// let a crafted email make the bridge call into the LAN, the tailnet or this PC.
import dns from 'node:dns';
import https from 'node:https';
import net from 'node:net';
import zlib from 'node:zlib';

export const MAX_REMOTE_BYTES = 10 * 1024 * 1024;

// Loopback, private, link-local, carrier-grade NAT (which includes Tailscale's 100.64/10),
// multicast and reserved ranges, for IPv4, IPv6 and IPv4-mapped IPv6.
export function privateAddress(address) {
  if (net.isIPv4(address)) {
    const [a, b] = address.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
  }
  if (net.isIPv6(address)) {
    const lower = address.toLowerCase();
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(lower)?.[1];
    if (mapped) return privateAddress(mapped);
    return lower === '::' || lower === '::1' || /^f[cd]/.test(lower) || /^fe[89ab]/.test(lower) || /^ff/.test(lower);
  }
  return true;
}

function publicLookup(hostname, options, callback) {
  dns.lookup(hostname, { all: true, family: options?.family ?? 0 }, (error, addresses) => {
    if (error) return callback(error);
    if (!addresses.length || addresses.some(entry => privateAddress(entry.address))) {
      return callback(Object.assign(new Error('private address'), { code: 'EPRIVATE' }));
    }
    if (options?.all) return callback(null, addresses);
    return callback(null, addresses[0].address, addresses[0].family);
  });
}

// https on port 443, no user name or password, a host name (not an IP literal): the URL rules shared
// by fetchPublic and assertPublicUrl. Null for a URL that breaks them.
function publicTarget(url) {
  let target;
  try { target = new URL(url); } catch { return null; }
  if (target.protocol !== 'https:' || (target.port && target.port !== '443') || target.username || target.password ||
      net.isIP(target.hostname.replace(/^\[|\]$/g, ''))) return null;
  return target;
}

// The same address rules as fetchPublic, checked without fetching (2026-11-30): for a URL that is
// handed to another service, such as the Wayback Machine's Save Page Now, which publishes it. Every
// address the name resolves to must be public; a name that does not resolve is refused too (it may
// be a name only a private network knows). Throws Error('remote-refused').
export async function assertPublicUrl(url, { lookup = dns.promises.lookup } = {}) {
  const target = publicTarget(url);
  if (!target) throw new Error('remote-refused');
  let addresses;
  try { addresses = await lookup(target.hostname, { all: true }); } catch { throw new Error('remote-refused'); }
  if (!Array.isArray(addresses) || !addresses.length || addresses.some(entry => privateAddress(entry?.address))) throw new Error('remote-refused');
}

// A public https resource (2026-11-30: generalised from the picture fetch for the Reader's links,
// which carry the same risk: the URL is typed or pasted by someone, so it is untrusted).
// Resolves { bytes, contentType, url, status } (url = the final address after redirects).
// Throws Error('remote-refused') for a URL it will not fetch, and Error('remote-failed') when the fetch
// fails; a failure with an HTTP answer carries .status (404, 403, ...).
// accept(contentType) decides whether the answer's type is wanted; maxBytes counts decompressed bytes;
// timeout is the socket's idle limit and deadline the limit for the whole fetch, redirects included.
// follow(nextUrl) decides whether a redirect is followed; when it says no, the answer resolves with
// no bytes, the redirect's status and `location` (the Reader's Wayback save stops at the capture).
export function fetchPublic(url, {
  redirects = 3, maxBytes = MAX_REMOTE_BYTES, timeout = 15000, deadline = 60000, lookup = publicLookup,
  accept = () => true, headers = {}, follow = () => true,
} = {}) {
  const target = publicTarget(url);
  if (!target) return Promise.reject(new Error('remote-refused'));
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const fail = (code, status) => reject(Object.assign(new Error(code), status ? { status } : {}));
    // Ask for the bytes as stored: no compression to undo. A server that compresses anyway is decoded
    // below with the same byte limit on the decoded size.
    const request = https.get(target, {
      lookup, timeout, headers: { 'user-agent': 'Mozilla/5.0', 'accept-encoding': 'identity', ...headers },
    }, response => {
      const status = response.statusCode ?? 0;
      if (status >= 300 && status < 400 && response.headers.location) {
        response.resume();
        clearTimeout(timer);
        let next;
        try { next = new URL(response.headers.location, target).href; } catch { return reject(new Error('remote-refused')); }
        if (!follow(next)) return resolve({ bytes: Buffer.alloc(0), contentType: '', url: target.href, status, location: next });
        if (redirects <= 0) return fail('remote-failed', status);
        const left = deadline - (Date.now() - started);
        if (left <= 0) return fail('remote-failed');
        return resolve(fetchPublic(next, { redirects: redirects - 1, maxBytes, timeout, deadline: left, lookup, accept, headers, follow }));
      }
      const contentType = String(response.headers['content-type'] ?? '');
      if (status !== 200 || !accept(contentType)) {
        response.resume();
        clearTimeout(timer);
        return fail('remote-failed', status === 200 ? 415 : status);
      }
      const chunks = [];
      let size = 0;
      response.on('data', chunk => {
        size += chunk.length;
        if (size > maxBytes) { request.destroy(); fail('remote-failed', 413); return; }
        chunks.push(chunk);
      });
      response.on('end', () => {
        clearTimeout(timer);
        let bytes = Buffer.concat(chunks);
        const encoding = String(response.headers['content-encoding'] ?? '').trim().toLowerCase();
        try {
          // maxOutputLength stops a small compressed answer from expanding past the limit.
          if (encoding === 'gzip' || encoding === 'x-gzip') bytes = zlib.gunzipSync(bytes, { maxOutputLength: maxBytes });
          else if (encoding === 'deflate') bytes = zlib.inflateSync(bytes, { maxOutputLength: maxBytes });
          else if (encoding === 'br') bytes = zlib.brotliDecompressSync(bytes, { maxOutputLength: maxBytes });
          else if (encoding && encoding !== 'identity') return fail('remote-failed', 415);
        } catch { return fail('remote-failed', 413); }
        resolve({ bytes, contentType, url: target.href, status });
      });
      response.on('error', () => fail('remote-failed'));
    });
    const timer = setTimeout(() => request.destroy(new Error('deadline')), deadline);
    request.on('timeout', () => request.destroy(new Error('timeout')));
    request.on('error', error => {
      clearTimeout(timer);
      if (error?.code === 'EPRIVATE') reject(new Error('remote-refused'));
      else fail('remote-failed');
    });
  });
}

// The picture's bytes. Throws Error('remote-refused') for a URL it will not fetch and
// Error('remote-failed') when the fetch fails.
export function fetchPublicImage(url, { redirects = 3, maxBytes = MAX_REMOTE_BYTES, timeout = 15000, lookup = publicLookup } = {}) {
  return fetchPublic(url, { redirects, maxBytes, timeout, lookup, accept: type => /^image\//i.test(type),
    headers: { accept: 'image/*' } }).then(result => result.bytes);
}
