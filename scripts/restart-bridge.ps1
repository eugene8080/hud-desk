# Restart the HUD Desk bridge by hand: npm run bridge:restart, or a desktop shortcut that runs this file
# (2026-12-02). Safe to run at any time:
# - It stops only this checkout's own bridge: the supervisor named in .local/custom.pid, running this
#   checkout's scripts/start.mjs, whose child runs bridge/server.mjs and listens on the port
#   (Find-BridgeTree in windows-bridge.ps1). Anything else on the port is left alone and the script stops
#   with an explanation. It never kills a process it cannot tie to this checkout.
# - When the bridge is down it only starts it.
# - It starts the bridge through the sign-in task (its name comes from windows-bridge.ps1), so the bridge
#   runs as after a sign-in: hidden, logs in .local, the supervisor restarting it after a crash.
# - Exit code 0 only when http://127.0.0.1:<port>/healthz answers 200 at the end. A failed health wait
#   never claims a restart; the last lines name the failure and the process exits non-zero.
# - When the task starts but health never answers, and nothing is listening or supervising, the script
#   starts the task's exact command line in the CURRENT session (a common case when the user has more
#   than one logon session and Interactive launch went to a Down session). It never logs off or
#   touches another session. The port check and Local\OrcaGlassStartup mutex still prevent a duplicate
#   if the task later starts. The success line says 'Started via: task' or 'Started via: this session
#   (the task did not start it: <reason>)'.
# - Nothing goes over the tailnet. No administrator rights are needed: the processes and the task
#   belong to the signed-in user.
# -DryRun says what it would do and changes nothing.
[CmdletBinding()]
param(
    [switch]$DryRun,
    # Tests pass an unregistered task name, a free port and a temporary folder.
    [string]$TaskName,
    [int]$Port = 8787,
    [string]$RepoRoot,
    [int]$TimeoutSeconds = 60
)

. (Join-Path $PSScriptRoot 'windows-bridge.ps1')

function Format-Process($Process) {
    if (-not $Process) { return 'none' }
    return "$($Process.Name) $($Process.ProcessId)"
}

function Format-Tree($Tree) {
    $parts = @()
    if ($Tree.Supervisor) { $parts += "supervisor $($Tree.Supervisor.ProcessId)" }
    foreach ($server in $Tree.Servers) { $parts += "server $($server.ProcessId)" }
    foreach ($whisper in $Tree.Whisper) {
        $vad = if ($whisper.CommandLine -match '(^|\s)--vad(\s|$)') { ' --vad' } else { ' (no --vad)' }
        $parts += "whisper $($whisper.ProcessId)$vad"
    }
    if (-not $parts.Count) { return 'none' }
    return $parts -join ', '
}

# The same process as when it was recorded: same PID and same start time (Windows reuses PIDs).
function Test-SameProcess($Recorded) {
    if (-not $Recorded -or -not $Recorded.CreationDate) { return $false }
    $now = Get-CimInstance Win32_Process -Filter "ProcessId = $([int]$Recorded.ProcessId)" -Property ProcessId, CreationDate
    return [bool]($now -and $now.CreationDate -eq $Recorded.CreationDate)
}

function Wait-Until([scriptblock]$Condition, [int]$Seconds, [int]$IntervalMilliseconds = 500) {
    $deadline = (Get-Date).AddSeconds($Seconds)
    do {
        if (& $Condition) { return $true }
        Start-Sleep -Milliseconds $IntervalMilliseconds
    } while ((Get-Date) -lt $deadline)
    return [bool](& $Condition)
}

# Loopback only, and never through a proxy (HTTP_PROXY may point elsewhere). HttpWebRequest exists in
# Windows PowerShell 5.1 and PowerShell 7 alike; Invoke-WebRequest -NoProxy is 7 only.
function Test-Healthz([int]$Port) {
    try {
        $request = [System.Net.HttpWebRequest]::Create("http://127.0.0.1:$Port/healthz")
        $request.Proxy = $null
        $request.Timeout = 3000
        $response = $request.GetResponse()
        try { return [int]$response.StatusCode -eq 200 } finally { $response.Close() }
    } catch { return $false }
}

function Write-LastCrash([string]$Repo) {
    $log = Join-Path $Repo '.local/bridge-crashes.log'
    if (-not (Test-Path -LiteralPath $log)) { return }
    $last = Get-Content -LiteralPath $log -Tail 1
    if (-not $last) { return }
    # The output tail after ' tail=' is long; the file has it in full.
    $cut = $last.IndexOf(' tail=')
    if ($cut -gt 0) { $last = $last.Substring(0, $cut) }
    Write-Host "Last crash line ($log): $last"
}

# quser rows for the signed-in account only. Never logs off or disconnects a session.
function Get-CurrentUserLogonSessions {
    $raw = ''
    try { $raw = & quser.exe 2>&1 | Out-String } catch { $raw = '' }
    if (-not $raw) { return @() }
    $want = $env:USERNAME
    $sessions = @()
    foreach ($line in ($raw -split "`r?`n")) {
        $trimmed = ($line -replace '^\s*>', ' ').Trim()
        if (-not $trimmed -or $trimmed -match '^USERNAME\b') { continue }
        if ($trimmed -notmatch '^(\S+).*?\s+(\d+)\s+(Active|Disc|Down|Connected|Listen|Idle)\b') { continue }
        $user = $Matches[1]
        $bare = ($user -replace '^.*\\', '')
        if ($want -and $bare -ine $want) { continue }
        $sessions += [pscustomobject]@{ user = $user; id = [int]$Matches[2]; state = $Matches[3] }
    }
    return $sessions
}

# Local plan when the node helper is missing or fails. Never blocks a this-session start
# just because a diagnostic step failed: health failed + bridgeDown -> fallback.
function New-LocalFallbackPlan([bool]$Healthy, [bool]$BridgeDown, $Sessions) {
    $fallback = (-not $Healthy) -and $BridgeDown
    if (-not $fallback) {
        return [pscustomobject]@{ fallback = $false; reason = $null; path = 'task'; note = $null }
    }
    $list = @($Sessions)
    $reason = $null
    if ($list.Count -gt 1) {
        $parts = @($list | ForEach-Object { "session $($_.id) $($_.state)" })
        $reason = "more than one logon session ($($parts -join ', ')); an Interactive task often starts in another session"
    }
    if (-not $reason) {
        $reason = 'the scheduled task reported start but nothing answered health in this session'
    }
    return [pscustomobject]@{
        fallback = $true
        reason   = $reason
        path     = "this session (the task did not start it: $reason)"
        note     = $null
    }
}

# Prefer the node helper for the reason text; on any helper failure return the local plan
# (with note). Payload goes through HUD_DESK_BRIDGE_FALLBACK_JSON — not argv — because
# Windows PowerShell 5.1 strips embedded double quotes on native command lines.
# $HelperPath is for tests (a script that exits non-zero).
function Resolve-BridgeSessionFallback([bool]$Healthy, [bool]$BridgeDown, $Sessions, [string]$HelperPath) {
    $local = New-LocalFallbackPlan $Healthy $BridgeDown $Sessions
    if (-not $HelperPath) { $HelperPath = Join-Path $PSScriptRoot 'bridge-restart-fallback.mjs' }
    $payload = @{
        healthy    = [bool]$Healthy
        bridgeDown = [bool]$BridgeDown
        sessions   = @($Sessions | ForEach-Object { @{ id = $_.id; state = $_.state } })
    } | ConvertTo-Json -Compress -Depth 5
    $prev = $env:HUD_DESK_BRIDGE_FALLBACK_JSON
    $env:HUD_DESK_BRIDGE_FALLBACK_JSON = $payload
    try {
        $out = & node.exe $HelperPath '--decide-env' 2>&1
        $code = $LASTEXITCODE
        $lines = @($out | ForEach-Object { "$_" })
        $text = ($lines -join "`n").Trim()
        if ($code -ne 0 -or -not $text) {
            $local.note = "bridge-restart-fallback.mjs failed (exit $code): $text"
            return $local
        }
        $line = @($lines | Where-Object { $_ -match '^\s*\{' } | Select-Object -Last 1)
        if (-not $line.Count) {
            $local.note = "bridge-restart-fallback.mjs returned no JSON: $text"
            return $local
        }
        try {
            $plan = $line[0] | ConvertFrom-Json
        } catch {
            $local.note = "bridge-restart-fallback.mjs JSON parse failed: $($_.Exception.Message)"
            return $local
        }
        if ($null -eq $plan.fallback) {
            $local.note = "bridge-restart-fallback.mjs JSON missing fallback: $($line[0])"
            return $local
        }
        return [pscustomobject]@{
            fallback = [bool]$plan.fallback
            reason   = $plan.reason
            path     = [string]$plan.path
            note     = $null
        }
    } catch {
        $local.note = "bridge-restart-fallback.mjs error: $($_.Exception.Message)"
        return $local
    } finally {
        if ($null -eq $prev) { Remove-Item Env:\HUD_DESK_BRIDGE_FALLBACK_JSON -ErrorAction SilentlyContinue }
        else { $env:HUD_DESK_BRIDGE_FALLBACK_JSON = $prev }
    }
}

# Start the task's exact action in the CURRENT session (Execute + Arguments + WorkingDirectory).
# UseShellExecute=$true so CreateProcess does not inherit this script's stdout/stderr: a long-lived
# bridge tree would otherwise keep `npm run bridge:restart | ...` (or any pipe reader) from EOF
# until that tree exits.
function Start-BridgeFromTaskAction($Task, [string]$RepoRoot) {
    $action = @($Task.Actions)[0]
    if (-not $action -or -not $action.Execute) { return $false }
    $work = $action.WorkingDirectory
    if (-not $work) { $work = $RepoRoot }
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $action.Execute
    $psi.Arguments = [string]$action.Arguments
    $psi.WorkingDirectory = $work
    $psi.UseShellExecute = $true
    $psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden
    $proc = [System.Diagnostics.Process]::Start($psi)
    return [bool]$proc
}

# Stop what is left of this checkout's tree after the task was stopped. The startup script first (its
# retry could start a new supervisor), then the supervisor: a current server sees its IPC channel close
# and leaves by itself, stopping whisper-server (bridge/lifecycle.mjs). An older server, or one that hangs,
# is killed after 5 s with everything else the supervisor started.
function Stop-BridgeTree($Tree) {
    $all = @($Tree.Outer) + @($Tree.Supervisor) + @($Tree.Members) | Where-Object { $_ }
    foreach ($process in @($Tree.Outer) + @($Tree.Supervisor) | Where-Object { $_ }) {
        if (Test-SameProcess $process) {
            Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
            Write-Host "Stopped $(Format-Process $process)."
        }
    }
    $alive = { @($all | Where-Object { Test-SameProcess $_ }) }
    $null = Wait-Until { -not (& $alive).Count } 5
    foreach ($process in (& $alive)) {
        Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
        Write-Host "Killed leftover $(Format-Process $process)."
    }
    if (-not (Wait-Until { -not (& $alive).Count } 5)) {
        throw "Could not stop: $((& $alive | ForEach-Object { Format-Process $_ }) -join ', ')."
    }
}

function Invoke-BridgeRestart {
    param([switch]$DryRun, [string]$TaskName, [int]$Port = 8787, [string]$RepoRoot, [int]$TimeoutSeconds = 60)
    $ErrorActionPreference = 'Stop'
    if (-not $TaskName) { $TaskName = $BridgeTaskName }
    if (-not $RepoRoot) { $RepoRoot = Split-Path $PSScriptRoot -Parent }
    $RepoRoot = (Resolve-Path -LiteralPath $RepoRoot).Path
    if ($DryRun) { Write-Host 'HUD Desk bridge restart: dry run, nothing is stopped or started.' }
    else { Write-Host 'HUD Desk bridge restart.' }

    $old = Find-BridgeTree -Repo $RepoRoot -Port $Port
    switch ($old.State) {
        'foreign' {
            $holders = ($old.Foreign | ForEach-Object { Format-Process $_ }) -join ', '
            Write-Host "Bridge: port $Port is held by $holders, which is not this checkout's bridge (no matching .local/custom.pid supervisor)."
            Write-Host 'Refusing to stop it: it may be a bridge started by hand or by another copy. Stop it yourself if you mean to replace it.'
            return 1
        }
        'running' { Write-Host "Bridge: running ($(Format-Tree $old))." }
        'starting' { Write-Host "Bridge: not answering on port $Port, but its supervisor runs ($(Format-Tree $old)): starting, or waiting to restart after a crash." }
        default {
            if ($DryRun) { Write-Host "Bridge: not running, would start it through the task '$TaskName'." }
            else { Write-Host "Bridge: not running, starting it through the task '$TaskName'." }
        }
    }

    $task = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    if (-not $task) {
        Write-Host "Task '$TaskName': not registered. Register it with scripts/install-windows-startup.ps1 (or rerun scripts/setup-windows.ps1)."
        return 1
    }
    $startScript = Join-Path $RepoRoot 'scripts/start-windows.ps1'
    $action = ($task.Actions | ForEach-Object { "$($_.Execute) $($_.Arguments)" }) -join ' '
    if (-not (Test-TextHasPath $action $startScript)) {
        Write-Host "Task '$TaskName': starts another copy's startup script, not $startScript. Refusing."
        return 1
    }
    Write-Host "Task '$TaskName': $($task.State), starts this checkout's scripts\start-windows.ps1."

    if ($DryRun) {
        if ($task.State -eq 'Running') { Write-Host "Would stop the task '$TaskName'." }
        if ($old.State -in 'running', 'starting') {
            $stop = (@($old.Outer) + @($old.Supervisor) + @($old.Members) | Where-Object { $_ } | ForEach-Object { Format-Process $_ }) -join ', '
            Write-Host "Would stop what is left of: $stop."
        }
        Write-Host "Would start the task '$TaskName' and wait up to $TimeoutSeconds s for http://127.0.0.1:$Port/healthz."
        Write-LastCrash $RepoRoot
        return 0
    }

    if ($task.State -eq 'Running') {
        Write-Host "Stopping the task '$TaskName'."
        try { Stop-ScheduledTask -TaskName $TaskName } catch { Write-Host "Stop-ScheduledTask failed: $($_.Exception.Message)" }
    }
    if ($old.State -in 'running', 'starting') {
        try { Stop-BridgeTree $old } catch { Write-Host $_.Exception.Message; return 1 }
    }
    # start-windows.ps1 skips the start while anything listens on the port.
    if (-not (Wait-Until { -not (Get-PortListenerIds $Port).Count } 10)) {
        $holders = (Get-PortListenerIds $Port | ForEach-Object { "PID $_" }) -join ', '
        Write-Host "Port $Port is still in use ($holders) after the stop. Not starting."
        return 1
    }

    Write-Host "Starting the task '$TaskName'."
    try { Start-ScheduledTask -TaskName $TaskName } catch { Write-Host "Start-ScheduledTask failed: $($_.Exception.Message)"; return 1 }
    $started = Get-Date
    $healthy = Wait-Until { Test-Healthz $Port } $TimeoutSeconds 1000
    $seconds = [Math]::Round(((Get-Date) - $started).TotalSeconds, 1)
    $startPath = 'task'
    if (-not $healthy) {
        Write-Host "Health: http://127.0.0.1:$Port/healthz did not answer within $TimeoutSeconds s after the task start."
        $afterTask = Find-BridgeTree -Repo $RepoRoot -Port $Port
        $listeners = @(Get-PortListenerIds $Port)
        $bridgeDown = ($afterTask.State -eq 'down' -and -not $listeners.Count)
        $sessions = @(Get-CurrentUserLogonSessions)
        $plan = Resolve-BridgeSessionFallback $false $bridgeDown $sessions
        if ($plan.note) { Write-Host "Note: $($plan.note)" }
        if (-not $plan.fallback) {
            Write-Host "Bridge: still $($afterTask.State) after the wait (listeners: $($listeners.Count)). Not starting another copy in this session."
            Write-Host "See .local/startup.log, .local/custom-error.log and .local/bridge-crashes.log."
            Write-LastCrash $RepoRoot
            return 1
        }
        Write-Host "Starting in $($plan.path)."
        if (-not (Start-BridgeFromTaskAction $task $RepoRoot)) {
            Write-Host "Could not start the task's command line in this session."
            Write-LastCrash $RepoRoot
            return 1
        }
        $startPath = [string]$plan.path
        $fallbackStarted = Get-Date
        $healthy = Wait-Until { Test-Healthz $Port } $TimeoutSeconds 1000
        $seconds = [Math]::Round(((Get-Date) - $fallbackStarted).TotalSeconds, 1)
        if (-not $healthy) {
            Write-Host "Health: http://127.0.0.1:$Port/healthz did not answer within $TimeoutSeconds s after the this-session start. See .local/startup.log, .local/custom-error.log and .local/bridge-crashes.log."
            Write-LastCrash $RepoRoot
            return 1
        }
    }
    $new = Find-BridgeTree -Repo $RepoRoot -Port $Port
    if ($new.State -ne 'running') {
        Write-Host "Health: answered, but the listener on port $Port is not this checkout's bridge ($($new.State)). Check by hand."
        return 1
    }
    # whisper-server starts after the server listens (it loads its model first); give it a moment.
    $voice = $old.Whisper.Count -or (Test-Path -LiteralPath (Join-Path $RepoRoot '.local/voice'))
    if ($voice) {
        $null = Wait-Until { (Find-BridgeTree -Repo $RepoRoot -Port $Port).Whisper.Count } 20 1000
        $new = Find-BridgeTree -Repo $RepoRoot -Port $Port
    }
    Write-Host "Old: $(Format-Tree $old)."
    Write-Host "New: $(Format-Tree $new)."
    if ($voice -and -not $new.Whisper.Count) { Write-Host 'Voice: whisper-server is not running yet (it may still be loading its model).' }
    Write-Host "Started via: $startPath."
    Write-Host "Health: http://127.0.0.1:$Port/healthz answered 200 after $seconds s."
    Write-LastCrash $RepoRoot
    return 0
}

if ($MyInvocation.InvocationName -ne '.') {
    # The last value is the code; anything else a cmdlet wrote to the pipeline is not.
    $code = Invoke-BridgeRestart @PSBoundParameters | Select-Object -Last 1
    exit ([int]$code)
}
