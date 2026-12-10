# Phone Tailscale: detect a stuck connection and reconnect
Generated: 2026-12-10 UTC (exploration only; no app or bridge code changed)

Question (Eugene, 2026-12-10): can HUD Desk detect a stuck Tailscale on the phone, and reconnect it?

## Answer

- **Detect: partly.** The app can tell "Tailscale on this phone is off" from "the tunnel or the PC does not answer"
  by how fast the bridge call fails, and on a bridge with Funnel on 443 by one extra probe. It cannot tell a stuck
  tunnel from a sleeping PC: from the phone both are the same timeout.
- **Reconnect from HUD Desk: no.** The Even Hub SDK has no call that opens a URL or an Android intent, and a WebView
  has no VPN control. Tailscale's connect action is not reachable from any web link.
- **Reconnect without a tap: yes, outside HUD Desk.** A phone automation app (MacroDroid, Tasker, Automate) can
  check the bridge and restart Tailscale through the actions Tailscale exports for that purpose.

## What the app does now

- `app/src/api.ts:35` `call()`: GET times out after 8 s. A failed GET retries once only when `resolveBase` gives a
  new origin. A failed POST becomes "Delivery uncertain" and is never replayed.
- `app/src/main.ts:8076-8129` `connect()`: `navigator.onLine === false` fails at once; any other failure shows the
  glasses page 'Cannot reach your PC' (`app/src/i18n/en.ts:47-48`). That text says "Check that the bridge and tunnel
  are running on your PC": the tunnel was removed in beta 1.0.73 (2026-11-27), and the text never names the phone's
  Tailscale. The page retries only on a click. The Reader's phone-copy mode retries every 30 s
  (`OFFLINE_RETRY_MS`, `app/src/main.ts:2642`).
- `app/src/offline-store.ts:226` `isUnreachable()` and `app/src/guard-error.ts:6` `isUnreachableBridgeError()` look
  at the error class only. They keep no timing and give no cause.

## Measured from the bridge PC (2026-12-10 UTC)

```
Probe                                      Result                      Time
-----------------------------------------  --------------------------  ------
tailnet  :8443 /healthz                    200 {"ok":true}              17 ms
tailnet  :443  /healthz (Funnel listener)  404                          25 ms
public DNS for <pc>.<tailnet>.ts.net       Funnel ingress addresses         -
public ingress :8443 /healthz              TLS handshake fails (35)    1.0 s
public ingress :443  /healthz              404, no CORS headers        1.4 s
```

- Public DNS answers for the bridge name because Funnel is on 443 (HUD Watch photos, 2026-12-09). A phone whose
  Tailscale is off resolves the name through public DNS and reaches the Funnel ingress, where :8443 fails fast.
- `/healthz` on :8443 needs no token (`bridge/server.mjs:812`).
- The PC's `tailscale status --json` shows the phone peer's `Online`, `Active`, `LastHandshake`, `CurAddr` and
  `Relay`. At the time of the check the phone was connected through a DERP relay (no direct path).
- The 404 on the public :443 has no CORS headers, so a WebView must probe it with `fetch(url, { mode: 'no-cors' })`:
  an opaque answer means "something answered on TLS for this name"; a TypeError means no answer.

## Failure signatures

```
State                          Bridge GET :8443        no-cors GET :443
-----------------------------  ----------------------  --------------------
Healthy                        200                     answers
Tailscale off on the phone     fails fast (~1 s)       answers (Funnel only)
Tunnel stuck (VPN on, dead)    8 s timeout (expected)  timeout (expected)
PC off or asleep               8 s timeout (expected)  timeout (expected)
Phone has no internet          fails fast              fails fast
```

- Measured rows: healthy, and the public-ingress half of "Tailscale off". The phone-side rows marked "expected" are
  NOT measured: they need a test on the phone.
- On a stuck tunnel the phone's own MagicDNS still answers with the PC's tailnet address, so DNS succeeds and the
  connection hangs. That is why stuck and "PC off" look the same.
- A bridge without Funnel has no public DNS answer, so "Tailscale off" is a fast DNS failure there, the same as
  "no internet". `navigator.onLine` catches airplane mode only. A probe to a third-party site would separate the two
  but needs a line in the privacy policy.

## What can start a reconnect

1. **HUD Desk (the Even app's Flutter WebView).** Even Hub SDK 0.0.16 host methods: user info, glasses info, local
   storage, location, image pick and capture, page containers, audio, IMU, shut down. None opens a URL or an intent.
   Tailscale's deep link `tailscale://navigate/main/devices/<pc>` (BROWSABLE) opens a Tailscale screen, then the user
   taps Connect. It works only if the Even WebView passes non-http schemes to Android: NOT tested.
   Tailscale's connect/disconnect activity has no BROWSABLE category, so no web link reaches it, not even from Chrome.
2. **A phone automation app.** Tailscale Android exports `AutomationActivity` with the actions
   `com.tailscale.ipn.CONNECT_VPN` and `com.tailscale.ipn.DISCONNECT_VPN` (tailscale-android #948, 2026-11-12; it
   wakes a stopped app), and the older broadcast receiver `com.tailscale.ipn/.IPNReceiver` (the same actions plus
   `USE_EXIT_NODE`). A macro: on a connectivity change, and every few minutes while the screen is on, GET
   `https://<pc>.<tailnet>.ts.net:8443/healthz`; when it fails and the phone has internet, start DISCONNECT_VPN,
   wait 2 s, start CONNECT_VPN, check again. Tailscale forum reports say one off/on does not always clear a stuck
   state; some users needed a force stop.
3. **Relay failover** (`docs/relay.md`, `eho2` codes). The encrypted relay goes over the public internet, so
   HUD Desk keeps working while the tunnel is stuck. The transport code exists, but the relay host was destroyed on
   2026-11-27 (Eugene's choice) and a pairing has one transport, with no failover.
4. **The bridge.** It can read the phone peer's state from `tailscale status --json` for diagnosis. It cannot act on
   the phone.

## Options for a build (none started)

- **A. App only, small.** Classify the failure (time to fail, plus the :443 no-cors probe when the bridge host has
  one); show "Tailscale on this phone is off" or "Your PC does not answer (Tailscale stuck, or the PC is asleep)" on
  the glasses and the phone; replace the stale "tunnel" text in nine languages; retry with backoff while
  'Cannot reach your PC' is up, and on the `online` and `visibilitychange` events. Optional "Open Tailscale" button
  on the phone page, after one test of the deep link in the Even WebView.
- **B. Docs only.** A MacroDroid or Tasker recipe in `docs/self-host.md` built on item 2 above.
- **C. Relay failover.** A decision for Eugene: a relay host, its cost and its public surface.

## Sources

- tailscale-android `android/src/main/AndroidManifest.xml` (read 2026-12-10 through the GitHub API):
  https://github.com/tailscale/tailscale-android/blob/main/android/src/main/AndroidManifest.xml
- Deep-link routes: https://github.com/tailscale/tailscale-android/pull/815
- Stuck-reconnect reports: https://forum.tailscale.com/t/tailscale-on-android-reconnect-stalled/3117 and
  https://forum.tailscale.com/t/android-alwayson-waning-sentiments-re-tailscale/3984
- Automation threads: https://forum.tailscale.com/t/automating-android-vpn-connect-disconnect/4029
