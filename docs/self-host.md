# Self-host HUD Desk

Updated: 2026-12-18

The Node bridge and your agents run on your PC. The HUD Desk app runs inside
Even Realities on your phone and displays sessions on your G2. Tailscale Serve
connects the phone to the PC over your private tailnet. All HUD Desk services
run on your PC. No hosted HUD Desk bridge or public Funnel is needed.

## Windows setup

Use Windows 11 with WinGet (Microsoft App Installer), a Tailscale account and
internet access for installation. Setup checks Git, Node.js 22+ and Tailscale
and asks before installing any missing prerequisite. For Coding, use Orca or
[Claude Code or Codex CLI sessions](local-agents.md). For local voice input,
use Windows x64 and add `-Voice` at the end of the setup command.

In **Windows PowerShell as Administrator**, run this line from the parent
folder where you want to keep the bridge. The first clause installs Git with
your approval if needed. The rest clones the repository and runs setup.

```powershell
$git = (Get-Command git.exe -ErrorAction SilentlyContinue).Source; if (-not $git) { $git = Join-Path $env:ProgramFiles 'Git/cmd/git.exe'; if (-not (Test-Path -LiteralPath $git)) { if ((Read-Host 'Install Git with WinGet? [y/N]') -notmatch '^y(es)?$') { throw 'Git is required to clone HUD Desk.' }; winget install --id Git.Git --exact --source winget --accept-package-agreements --accept-source-agreements; if ($LASTEXITCODE -ne 0) { throw 'Git installation failed.' } } }; & $git clone https://github.com/eugene8080/hud-desk.git; if ($LASTEXITCODE -eq 0) { powershell.exe -NoProfile -ExecutionPolicy Bypass -File hud-desk/scripts/setup-windows.ps1 }
```

If Tailscale needs you to sign in, do that from its system tray icon. For a
rerun, open PowerShell as Administrator **in the existing clone** and use
`powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/setup-windows.ps1`.
Add `-DryRun` to this rerun command to preview the steps. Keep the clone in
place because the **HUD Desk Bridge** scheduled task starts it from that folder
when you sign in to Windows.

## Connect your phone

1. Install Tailscale on the phone and connect using the same account as the PC.
2. In the Even Realities app, pair your G2, install HUD Desk from Even Hub and
   open a build that supports address-carrying pairing codes (`eho3`).
3. Transfer the setup's pairing code privately to your phone. Open HUD Desk's
   connection form and paste the code. Check the address shown under the code.
   Leave **Bridge address** blank to use it, then tap **Save**.

The pairing code grants access to your bridge. Keep it private. To show it
again, open **HUD Desk - pairing code** from the Start menu (setup also puts it
on the Desktop). It opens a normal PowerShell window (not as administrator) in
the right folder, runs `npm run pair`, copies the code to the PC clipboard and
prints a QR code. Point the phone camera or Google Lens at the QR code and copy
the text it reads into HUD Desk's **Pairing code** field. Your PC must be awake
and signed in when you use HUD Desk.

Which step needs which window: **setup** installs programs, so it runs in
PowerShell as administrator. **Pairing** only reads a file, so it runs in a
normal window.

## Pairing troubleshooting

- **Which folder?** You do not need it: use the **HUD Desk - pairing code**
  shortcut. The manual way: the clone is named `hud-desk`, and there is no fixed
  install folder (setup clones it into the folder you ran the setup command
  from). From inside it, `npm run pair:where` prints its full path. If you have
  lost it, run `(Get-ScheduledTask 'HUD Desk Bridge').Actions.WorkingDirectory`
  in PowerShell (the startup task starts the bridge from that folder); it
  prints the path. Then `cd "<that path>"` and `npm run pair`.
- **No shortcut, or `npm run pair` says there is no address.** `npm run pair`
  asks Tailscale (`tailscale serve status --json`) when the saved address is
  missing. If an HTTPS Tailscale Serve entry points at the bridge (port 8787) it
  uses that address and saves it as `publicOrigin` in `bridge/config.local.json`.
  If Tailscale is off or serves nothing, it prints what to do: turn on Tailscale
  on the PC and phone, run setup again (as administrator), or pass
  `--origin https://<pc>.<tailnet>.ts.net:8443`.
- **No QR code shown.** It is only printed in a terminal window (not when the
  output is redirected) and not with `npm run pair -- --no-qr`. The text code
  above it still works.
- **One field.** Paste the code into **Pairing code** and save. The code (it
  starts with `eho3.` or `eho2.`) carries the PC's address or route. **Bridge
  address** sits under **Advanced: bridge address override** and is only for
  an older `eho1.` code or a different address. `npm run pair` no longer
  prints an `eho1.` code: with no saved address and no relay it prints what
  is missing (run setup again so Tailscale Serve and the address are set, or
  pass `--origin https://<pc>.<tailnet>.ts.net:8443`).
- **"This code is from an older bridge".** The saved code is an `eho1.` code
  with no address. Run `npm run pair` again and paste the new code.
- **A code is already in the field on an account that never paired.** Expected
  on a phone where HUD Desk was paired under another Even account. HUD Desk
  stores the code with the Even SDK's `setLocalStorage` / `getLocalStorage`
  (`app/src/main.ts`, `pairingStore`). That call takes only a key and a value,
  with no account argument, and the Even app runs the page in one WebView per
  phone and app id (`com.eugene8080.huddesk`). Nothing in HUD Desk keys the
  code by Even account, so the saved code shows for every account on that
  phone. Replace it by pasting a new code, or clear the field and save.

## Update the bridge

On the phone, **Settings** shows an update notice below the glasses status
when the connected bridge is older than the one the app knows about. An older
bridge that does not send its version also shows the notice. Open PowerShell
in the HUD Desk folder on the PC and run:

```powershell
npm run bridge:update
```

The updater fetches the branch's upstream, fast-forwards the checkout,
installs dependencies when their package files changed, and rebuilds any
existing browser app when its source changed. It restarts this checkout's
scheduled task and checks the local `/healthz` endpoint. If the checkout is
already up to date, the updater stops before the restart.

If you loaded the Send to HUD Desk Chrome extension from this folder, open
`chrome://extensions` after the update and click the extension's **Reload**
button. Chrome applies a changed manifest or service worker of an unpacked
extension only then.

Run `npm run bridge:update -- --dry-run` to preview the steps without fetching
or changing anything. The updater refuses tracked local edits, a detached HEAD,
a branch with no upstream, or a branch that cannot fast-forward. These checks
keep Git from merging over your work or choosing a branch for you. Your local
settings and pairing credentials stay in place.

If npm says `Missing script: "bridge:update"`, your checkout predates the
command. For this first update, confirm `git status --short --untracked-files=no`
is empty and that you are on your tracking branch. Run `git fetch`, then
`git merge --ff-only --no-overwrite-ignore --no-autostash '@{u}'`. Stop if either
command fails. Run `npm install --omit=dev --no-save`. If you already use the
browser app from `app/dist`, also run `npm --prefix app install --no-save` and
`npm --prefix app run build`. Finish with `npm run bridge:restart`, which checks
health. These same install, build and restart steps can finish an update whose
Git step succeeded before a later step failed.

## Optional modules

- Choose a provider at **Connect a mailbox now?** during setup.
  [Email setup](email-providers.md) covers Google sign-in, app passwords and connecting later.
- [Messaging setup](chat.md) covers Beeper Desktop and its local API.
- [Send to HUD Desk](reader.md#share-from-other-apps-and-the-desktop-extension-2026-12-04) covers the
  Reader's other ways in: a Chrome bookmark, Android's share sheet, and a desktop Chrome extension loaded
  from this folder's `extension` directory (`npm run send:code` prints its setup code).

## Crashes and restarts

The bridge runs under a small supervisor (`scripts/start.mjs`). When the bridge
process stops without being asked to, the supervisor:

1. Writes one line to `.local/bridge-crashes.log`: the local time, the exit
   code in decimal and hex (for example `3221226505 (0xC0000409)`), the run
   time, the restart number and the last 20 lines the bridge printed (pairing
   tokens hidden).
2. Starts the bridge again after 2 s. Further crashes wait 5 s, 15 s, 30 s,
   then 60 s each time. After 5 minutes of normal running the wait starts
   again at 2 s.
3. Stops trying after more than 10 crashes in 15 minutes. The crash log then
   ends with `supervisor gave up`, and the bridge stays down until you restart
   it.

If port 8787 is still in use when a restart is due, the supervisor waits and
checks again. These waits count toward the same limit of 10.

Node writes a diagnostic report to `.local/reports` when the bridge stops on a
fatal error or an uncaught exception. The newest 10 reports are kept. A native
crash (exit code `0xC0000409`) can end the process before Node writes a report.

On Windows, `scripts/start-windows.ps1` keeps the previous run's output as
`.local/custom-output.log.1` and `.local/custom-error.log.1`. If the supervisor
itself fails within 30 s of its start, the script starts it again, at most
twice. Task Scheduler's own restart setting does not help here: the task's
process always reports success.

A stop is never treated as a crash. Ctrl+C, a stop signal, `taskkill`,
`Stop-ScheduledTask` and the end of the sign-in task stop the bridge without a
restart, and the bridge stops its whisper-server process with it.

### Restart the bridge by hand (Windows)

In the clone, run:

```powershell
npm run bridge:restart
```

The command restarts the **HUD Desk Bridge** task:

- It stops only this clone's bridge: the supervisor named in
  `.local/custom.pid` and the processes that supervisor started. If another
  program holds port 8787, the command stops and says so. It does not stop
  that program.
- If the bridge is down, the command only starts it.
- It waits up to 60 s for `http://127.0.0.1:8787/healthz`. Then it prints the
  old and new process IDs, whether whisper-server runs with `--vad`, which
  path started the bridge (`Started via: task` or a this-session fallback),
  and the last line of the crash log. The exit code is 0 only when the health
  check answers; a failed wait never claims a restart.
- **More than one logon session.** The task runs as Interactive for the signed-
  in user. If that user has two sessions (for example one `Down` and one Active
  remote desktop), Task Scheduler can report a successful start while the
  process appears in the other session, so `/healthz` never answers in the
  session where you ran the command. When the wait fails and nothing is
  listening or supervising on this PC, `bridge:restart` starts the task's exact
  command line in the *current* session, waits for health again, and prints
  `Started via: this session (the task did not start it: <reason>)`. The reason
  names the sessions when `quser` lists more than one. The script never logs
  off, disconnects, or otherwise touches another session. The startup mutex
  (`Local\OrcaGlassStartup`) and the port check in `scripts/start-windows.ps1`
  still refuse a second start if the task later comes up.
- `npm run bridge:restart -- -DryRun` shows what the command would do and
  changes nothing.

For a desktop shortcut, make a `.cmd` file that runs the script directly:

```bat
@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "C:\path\to\hud-desk\scripts\restart-bridge.ps1"
pause
```

On macOS the LaunchAgent restarts the supervisor too (`KeepAlive`). See
[self-host setup for macOS](self-host-macos.md) for its restart command.

## Troubleshooting

- **Tailscale is logged out on the PC.** Sign in from the tray icon, connect and
  rerun setup. Enable MagicDNS and HTTPS certificates for your tailnet if needed.
  Follow any enablement prompt from Tailscale Serve. [Tailscale HTTPS guide](https://tailscale.com/docs/how-to/set-up-https-certificates)
- **The phone cannot connect.** Connect Tailscale on the phone, confirm both
  devices are in the same tailnet, and clear any saved **Bridge address** that
  overrides the code. Open the code's address plus `/healthz` on the phone.
  It should return `{"ok":true}`.
- **A port is busy.** The bridge needs local port 8787. Setup reuses a matching
  private Serve mapping or tries 8443, 8444 and 10000 for a new one. If all three
  are occupied, free one of those Serve ports before rerunning. Use
  `tailscale serve status` to see existing mappings.
- **The local health check fails.** Check the **HUD Desk Bridge** task in Task
  Scheduler and the logs in `.local/startup.log`, `.local/custom-error.log` and
  `.local/bridge-crashes.log`. Run `npm run bridge:restart` to start the bridge
  again ([Crashes and restarts](#crashes-and-restarts)). If `quser` shows more
  than one session for your account, prefer that restart command (it can start
  the bridge in the current session when the task did not); do not log off the
  other session unless you mean to.

## macOS

See [self-host setup for macOS](self-host-macos.md).
