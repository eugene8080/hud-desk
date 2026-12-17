# Premium HUD Style Licences

Updated: 2026-12-16 UTC

Premium HUD styles ship inside official Even Hub builds of HUD Desk (Option 2 in [docs/premium-styles-research.md](premium-styles-research.md)). The seven core HUD styles and all core HUD Desk features remain free and MIT-licensed. Premium styles appear in Phone Settings → HUD home with a lock mark and live preview, and unlock locally when the buyer pastes an Ed25519-signed licence key.

Public builds (`HUD_PRIVATE_STYLES=0`, or any checkout without the gitignored `app/src/hud-home/styles/private/` folder) compile without premium style source and show no lock or licence UI.

## Licence format (`HUD1-`)

A licence key is a single pasteable string:

```text
HUD1-<base64url>
```

Whitespace (including email line wraps) is ignored on paste. The unpadded RFC 4648 base64url body contains:

```text
[uint16be payloadLen][payloadBytes (UTF-8 JSON)][signature (64-byte Ed25519)]
```

The Ed25519 signature covers the domain-separated byte string:

```text
UTF-8("HUD1\0") || payloadBytes
```

### Version 1 payload fields

| Field | Required | Meaning |
| --- | --- | --- |
| `v` | Yes | Format version (`1`). |
| `kid` | Yes | Signing key ID (e.g. `k1`) used to look up the public verification key in `app/src/licence.ts`. |
| `id` | Yes | Random opaque entitlement ID (16 hex chars by default). Shown in short form (first 8 chars) in Phone Settings. No buyer email or PII is embedded in the token. |
| `prod` | Yes | Product identifier (`"hud-desk-styles"`). |
| `iat` | Yes | UTC issue date/time (ISO-8601 UTC, e.g. `2026-12-15T13:00:00Z` or `2026-12-15`). |
| `exp` | No | Optional UTC expiry date/time (`YYYY-MM-DD` expires at `23:59:59.999Z`). |
| `styles` | Mutually exclusive with `count` | Non-empty sorted list of unlocked style IDs (e.g. `["smoked-twin","sodium-haze"]`). |
| `pack` | With `count` | Pack identifier (e.g. `pack-5`, `pack-10`). |
| `count` | Mutually exclusive with `styles` | Integer count (`1..100`) of premium styles the buyer may pick on the phone. Chosen style IDs are stored locally under `hud-licence-picks`. |

## Verification on the phone (`app/src/licence.ts`)

1. The verifier checks the `HUD1-` prefix, canonical base64url framing, JSON schema, version (`1`), product (`hud-desk-styles`), and `kid`.
2. Primary cryptographic verification uses Web Crypto `Ed25519` (`crypto.subtle.importKey('raw', ...)` + `crypto.subtle.verify('Ed25519', ...)`).
3. On older iOS/Android WebViews or insecure contexts where Web Crypto `Ed25519` is unavailable, verification falls back automatically to a self-contained pure-JS RFC 8032 Ed25519 + RFC 6234 SHA-512 verifier in `app/src/licence.ts` (strict canonical `y < p` and `S < L` checks; verified in `tests/licence.test.mjs` against RFC 8032 §7.1 test vectors and Node OpenSSL `node:crypto`). An audited npm dependency such as a pinned `@noble/ed25519` release can be substituted if desired.
4. Any malformed, tampered, expired, or unverifiable key returns a structured error code, displays one concise status line in Phone Settings, and leaves all seven free HUD styles working normally.
5. The raw licence string is stored only in the Even app's local storage (`hud-licence`, shared between Demo and paired modes), is never logged to Diagnostics or the console, and is never sent to the PC bridge or any server.
6. Phone extras (`app/src/phone-extras.ts`, private `*.extra.ts` modules; `docs/hud-home/README.md` "Phone extras") receive the same unlocked style IDs and decide their own entitlement from them; with no valid licence the list is empty and no extra adds anything to the page.
7. On the glasses, the long-press **HUD style** menu lists only unlocked styles. If a saved `hud-style` preference points to a locked style, `restoreHudStylePrefs` falls back to Vector Ledger while preserving that style's saved slot overrides (`hud-overrides-<id>`).

## Pricing, Gumroad products & Buy link (`PREMIUM_BUY_URL`)

Eugene chose **Gumroad** as the payment provider and Merchant of Record (2026-12-15).

Pricing configuration and the Buy link constant live in `app/src/licence.ts`:

- Checkout link constant: `PREMIUM_BUY_URL = ''` (empty until the Gumroad listing is live; the phone UI hides the **Buy** button while `PREMIUM_BUY_URL` is empty).
- Single style default: `$4.99` (`PREMIUM_DEFAULT_PRICE`)
- Sodium Haze: `$7.99` (`PREMIUM_STYLE_PRICES['sodium-haze']`)
- 5-style pack: `$15` (`PREMIUM_PACK_PRICES[5]`)
- 10-style pack: `$35` (`PREMIUM_PACK_PRICES[10]`)

### Gumroad product layout to create

Create one Gumroad store/product page (or variants under one product so `PREMIUM_BUY_URL` can link to a single storefront URL) covering:

| Tier / Variant | Price (USD) | Key to issue |
| --- | --- | --- |
| Single HUD style (e.g. Smoked Twin) | `$4.99` | `--styles smoked-twin` (or the chosen style ID) |
| Sodium Haze (head-motion HUD style) | `$7.99` | `--styles sodium-haze` |
| 5-style pack | `$15.00` | `--pack 5` |
| 10-style pack | `$35.00` | `--pack 10` |

Once the Gumroad product URL is live, set `PREMIUM_BUY_URL` in `app/src/licence.ts` to that HTTPS URL.

## Key tool (`scripts/licence-keygen.mjs`)

Private keys are stored only in `.local/licence/` (gitignored). The tool **never** prints any private key.

### 1. Initialize a signing keypair

```bash
node scripts/licence-keygen.mjs init --kid k1
```

Creates `.local/licence/k1.private.pem` (mode `0600`) and `.local/licence/k1.public.json`, and prints only the base64url public key snippet to paste into `LICENCE_PUBLIC_KEYS` in `app/src/licence.ts`. Back up `.local/licence/k1.private.pem` offline outside the repository. To rotate keys, run `init --kid k2` and add `k2` alongside `k1` in `LICENCE_PUBLIC_KEYS` (or mark a retired `kid` with `retired: true`).

### 2. Pilot fulfilment steps (Gumroad sale -> signed `HUD1-` key)

1. Confirm the completed sale in the Gumroad dashboard (note the Gumroad sale/order ID, buyer email, and purchased style or pack).
2. Issue the signed offline entitlement key locally:

```bash
# Single style (e.g. Sodium Haze $7.99 or Smoked Twin $4.99)
node scripts/licence-keygen.mjs issue --styles sodium-haze --note "gumroad #1042 buyer@example.com"

# Multiple styles
node scripts/licence-keygen.mjs issue --styles sodium-haze,smoked-twin --note "gumroad #1042 buyer@example.com"

# 5-style ($15) or 10-style ($35) pack
node scripts/licence-keygen.mjs issue --pack 5 --note "gumroad #1043 buyer@example.com"

# Optional UTC expiry (e.g. for reviewer test keys)
node scripts/licence-keygen.mjs issue --styles sodium-haze --exp 2027-12-31 --note "even review test key"
```

3. Copy the single `HUD1-...` line printed to stdout.
4. Send the key to the buyer via Gumroad's follow-up / customer message on that sale (or reply directly to the buyer's Gumroad receipt email from `quietsignal.apps@gmail.com`) with instructions: **Open HUD Desk → Settings → HUD home → Licence, paste the `HUD1-…` key, and tap Activate.**
   - Note: Gumroad's automatic product receipt can say *"Your HUD Desk licence key will arrive in a follow-up email shortly after purchase"* during the manual pilot; once verified, paste the generated `HUD1-...` string into the follow-up email.
5. `--note` is written only to the local gitignored ledger `.local/licence/issued.jsonl` alongside the opaque entitlement `id` so the seller can look up and re-issue lost keys without embedding buyer email addresses inside the token.

### 3. Verify a key locally

```bash
node scripts/licence-keygen.mjs verify HUD1-...
```

Checks the signature against `.local/licence/<kid>.public.json` (falling back to `LICENCE_PUBLIC_KEYS` in `app/src/licence.ts`), prints `VALID (<id>)` plus the decoded payload JSON, and exits `0` on valid or `1` on invalid.

## Revocation limits & threat model

- **No offline revocation.** A perpetual offline `HUD1-` key cannot learn about a refund, chargeback, or manual revocation unless a future online check or short-lived `exp` token is added.
- **No account binding.** Pilot keys are opaque bearer entitlements with no Even account UID binding (pending Even review under Developer Terms §4.2 and §4.8). A buyer could share a key string; rotating a compromised `kid` would also affect other buyers on that key unless a revocation list is added later.
- **Client-side boundary.** Anyone can extract a published `.ehpk` or modify a client build. Keeping premium style source in a separate private repository and gating styles behind Ed25519 signatures deters casual copying and provides a clean paid unlock flow for honest buyers, not cryptographic DRM against a determined reverse engineer.
