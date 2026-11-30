# Native Even Terminal on Windows
Updated: 2026-11-03

## PowerShell / Orca CLI and test-session cleanup

Verified against installed Even Terminal0.10.5 on2026-11-03:

```powershell
# In a named pwsh terminal tab inside the Orca worktree:
even-terminal codex
# Open Codex's saved-session picker instead of a new conversation:
even-terminal codex resume
```

These connect through the already-running Even Terminal Codex app-server. Do not
start a second host. Ordinary Orca sessions are not automatically converted into
Even Terminal remote sessions; do not resume an active thread in two backends.

Even Terminal has no archive/delete CLI subcommand in this version. Its Codex
list uses threadList(archived:false), so archiving the underlying Codex thread
removes it from the native Terminal list. Installed Codex supports archive,
unarchive and permanent delete. Prefer reversible archive; select by UUID when
names are duplicated. Existing local PowerShell codex function injects --no-daemon
and conflicts with --remote, so use the executable directly for remote management:

```powershell
$nativeCodexCli = '%USERPROFILE%\AppData\Local\Programs\OpenAI\Codex\bin\codex.exe'
& $nativeCodexCli archive --remote ws://127.0.0.1:8765 '<session-uuid>'
# To restore:
& $nativeCodexCli unarchive --remote ws://127.0.0.1:8765 '<session-uuid>'
```

2026-11-03 user requests cleanup of greeting tests. Two idle native-list sessions
named hi contained only a greeting exchange or a lone hi. Archived those two via
supported CLI; verified archived=1 and both absent from native sessions endpoint.
No permanent deletion, agent prompt, Claude interaction or service restart.
Other similarly short or test-looking names were not assumed safe to archive.
Exact IDs and recovery record are in ignored .local/native-test-session-archive.json.

2026-11-03 additional explicit user cleanup: archived even-terminal-codes test,
Run Get-Date, and Verify whether it worked. All three were idle; CLI confirmed
archive, state database reports archived=1, and native session list omits all
three IDs. No permanent deletion or other-session change. Exact IDs retained in
ignored .local/requested-native-test-archives.json for recovery.

## Reconnected at Eugene's request, 2026-11-01

The host was stopped and ports 3456/8765 were free. Used the existing
`%USERPROFILE%/orca/workspaces/pc-settings/even-terminal-proxy-launcher/scripts/Start-EvenTerminalVps.py --start`.
Its bounded neutral proxy-egress preflight passed against the selected route.
No launcher, network, global environment, package or pairing config was changed.

Host PID46304 listens on 127.0.0.1 and <tailnet IP> port3456; its Codex
app-server PID37820 listens on loopback8765. Read-only process inspection confirms
HTTP_PROXY, HTTPS_PROXY and ALL_PROXY are http://127.0.0.1:18889 in both, with
NO_PROXY=localhost,127.0.0.1,::1. Pairing config SHA256 remained unchanged.
Authenticated Codex info and one-session listing returned HTTP200 through the
Tailscale address. No inference prompt, Claude launch/test, or other agent restart.
Android reconnect/display still needs the user's check; existing pairing remains.
Private logs/launch metadata are under LOCALAPPDATA/PcSettings/AiRouting, as the
launcher runbook describes. This supersedes the older unproxied-start instruction
below: use that selected-proxy launcher for subsequent starts.

## Current route

Codex on the bridge PC ↔ official Even Terminal 0.10.5 ↔ Tailscale ↔ Even Realities
Android app ↔ paired G2 glasses. This uses Terminal Mode, not an Even Hub plugin.
Developer Mode and a public marketplace listing are unnecessary for this route.

Installed with `npm install -g @evenrealities/even-terminal@0.10.5`.
The native host configuration is in the user's `.even-terminal/config.json`.
Default provider is `codex`, network is `tailscale`, port is `3456`, and project
directory is this repository. The pairing token is kept outside Git.

Native Even Terminal is multi-provider software. Selecting Codex is a default,
not a server-side ban on other providers. Do not select, launch, or test Claude
until Eugene explicitly authorizes it. No Claude session/test was run here.

## Phone pairing

1. Keep Tailscale connected on Android to the same tailnet as the bridge PC.
2. Enable Even Realities → Settings → Features → Terminal.
3. Open Terminal from Home, then Host setup. Set Default agent to **Codex**.
4. On Windows, run `npm run pair:native` in this repository. Open the generated
   `.local/native-pairing.html` on the PC and scan its QR using Host setup's scanner.
5. Tap Probe, then Save. Verify a session appears and can be read on the G2.

The generated QR uses the official package's URL fields: token, defaultProvider,
and name. It contains a credential and must not be committed or published.
Host on this machine: `<tailnet IP>:3456`. The vendor lists G2 and R1 ring as
requirements; actual glasses/ring interaction remains to be checked by the user.

## Runtime

The host was started hidden on 2026-10-29. Its PID is in `.local/native.pid` and
its output/error logs are in `.local/native-output.log` and
`.local/native-error.log`. The output log contains a pairing token; do not share it.
No automatic startup service was installed.

To start after a reboot, run `even-terminal --provider codex --tailscale` in
PowerShell and keep it open. Do not start a second instance on port 3456 while
the current one is running. Stop a foreground instance with Ctrl+C. Before
stopping a recorded background PID, verify it still belongs to Even Terminal;
PIDs can be reused.

For a shared desktop/glasses thread, open a terminal in the desired project and
run `even-terminal codex`. It invokes the Codex CLI using `--remote` against the
same local app-server as the phone. Existing ordinary Orca terminals do not
automatically move into that app-server. Do not resume a live session concurrently
through a second execution backend. Transition a session deliberately after
stopping its original run, or create a separate test thread.

The native host can list existing Codex history. History visibility alone does
not prove that an already-running ordinary Orca terminal is synchronized.

## Verification on 2026-10-29

For the later read-only proxy audit, see
[2026-10-31 proxy inspection](proxy-inspection-20261031.md). The native host and
Codex app-server lack explicit proxy environment variables. Claude separately
has user-settings proxy defaults; this distinction is not runtime egress proof.

- Installed vendor version 0.10.5; `even-terminal --version` passed.
- Authenticated `/api/info?provider=codex` reported Codex CLI 0.163.0-alpha.11.
- Authenticated `/api/sessions?provider=codex&limit=3` returned three sessions
  through the PC's Tailscale address. This was a PC-side check, not a phone probe.
- Main listeners: loopback and Tailscale IPv4 on 3456. Codex app-server: loopback
  on 8765. No public tunnel is used by the native host.
- Source inspection confirms handlers for Codex `item/tool/requestUserInput`
  option labels and approval requests. No live choice was submitted.
- Pending: Android Probe/Save, glasses display, actual Codex numbered choice,
  shared-session behaviour, and reconnect/phone-lock behaviour.
- Claude was not launched or tested. macOS/iPhone were not tested or required.

## Termux SSH is separate

`ssh <pc>` defaults to the Termux account name. Use `ssh eugen@<pc>` for
this Windows user. Tailscale connectivity does not remove Windows OpenSSH
authentication. Passwordless SSH requires installing the phone's public key for
the Windows account. No SSH configuration was changed during this setup.

## References

- Vendor package: https://www.npmjs.com/package/@evenrealities/even-terminal
- The user's Even Android setup screens confirmed the Terminal Mode navigation
  and `even-terminal codex` shared-thread command on 2026-10-29.
