# Shared by scripts/setup-windows.ps1, scripts/install-windows-startup.ps1 and scripts/restart-bridge.ps1
# (dot-sourced; Windows PowerShell 5.1 and PowerShell 7). The sign-in task's name lives here and nowhere else.
$BridgeTaskName = 'HUD Desk Bridge'

# Win32_Process rows keyed by process id. One query, so the tree below is read from one moment.
function Get-ProcessSnapshot {
    $table = @{}
    foreach ($process in Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, Name, CommandLine, CreationDate) {
        $table[[int]$process.ProcessId] = $process
    }
    return $table
}

# Path comparison for Windows: one separator, no trailing separator, case ignored.
function ConvertTo-ComparablePath([string]$Path) {
    return ($Path -replace '/', '\').TrimEnd('\').ToLowerInvariant()
}

function Test-TextHasPath([string]$Text, [string]$Path) {
    if (-not $Text -or -not $Path) { return $false }
    return (ConvertTo-ComparablePath $Text).Contains((ConvertTo-ComparablePath $Path))
}

# This checkout's supervisor: runs scripts/start.mjs. The startup task passes it relative to the clone
# (the pid file in this clone's .local ties it to the clone); an absolute path must be inside this clone.
function Test-SupervisorCommand([string]$CommandLine, [string]$Repo) {
    if ($CommandLine -notmatch '(^|[\s"''\\/])scripts[\\/]start\.mjs(["''\s]|$)') { return $false }
    if ($CommandLine -match '([A-Za-z]:[\\/][^"'']*?)[\\/]scripts[\\/]start\.mjs') {
        return (ConvertTo-ComparablePath $Matches[1]) -eq (ConvertTo-ComparablePath $Repo)
    }
    return $true
}

function Test-ServerCommand([string]$CommandLine) {
    return $CommandLine -match '(^|[\s"''\\/])bridge[\\/]server\.mjs(["''\s]|$)'
}

function Get-PortListenerIds([int]$Port) {
    return @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
        Select-Object -ExpandProperty OwningProcess -Unique)
}

<#
Who runs the bridge on $Port, and is it this checkout's? The supervisor is the PID in .local/custom.pid
(written by scripts/start-windows.ps1); the listener must be its child running bridge/server.mjs, started
after it (a reused PID cannot pass). Returns:
  State       running | starting (supervisor alive, nothing listening yet or between restarts) | down | foreign
  Supervisor  the supervisor's Win32_Process row, or $null
  Servers     the listener rows when they are ours
  Foreign     the listener rows when they are not ours
  Members     every process the supervisor started, at any depth (server, whisper-server, console hosts)
  Outer       the startup script's PowerShell and its console host, when they started the supervisor
  Whisper     whisper-server rows among Members
#>
function Find-BridgeTree([string]$Repo, [int]$Port = 8787) {
    $processes = Get-ProcessSnapshot
    $pidFile = Join-Path $Repo '.local/custom.pid'
    $supervisorId = 0
    if (Test-Path -LiteralPath $pidFile) {
        $null = [int]::TryParse(([string](Get-Content -LiteralPath $pidFile -Raw)).Trim(), [ref]$supervisorId)
    }
    $supervisor = $null
    if ($supervisorId -gt 0 -and $processes.ContainsKey($supervisorId) -and
        (Test-SupervisorCommand $processes[$supervisorId].CommandLine $Repo)) {
        $supervisor = $processes[$supervisorId]
    }

    $members = @()
    $outer = @()
    if ($supervisor) {
        # Breadth-first over parent links; a child must be younger than its parent (PIDs are reused).
        $queue = [Collections.Generic.Queue[object]]::new()
        $queue.Enqueue($supervisor)
        while ($queue.Count) {
            $parent = $queue.Dequeue()
            foreach ($candidate in $processes.Values) {
                if ($candidate.ParentProcessId -eq $parent.ProcessId -and $candidate.ProcessId -ne $parent.ProcessId -and
                    $candidate.CreationDate -ge $parent.CreationDate) {
                    $members += $candidate
                    $queue.Enqueue($candidate)
                }
            }
        }
        # The startup script waits on the supervisor; stop it too, or its quick-failure retry could start
        # another one. Only this clone's script, and only if it is older than the supervisor.
        $startScript = Join-Path $Repo 'scripts/start-windows.ps1'
        $script = $processes[[int]$supervisor.ParentProcessId]
        if ($script -and $script.CreationDate -le $supervisor.CreationDate -and (Test-TextHasPath $script.CommandLine $startScript)) {
            $outer += $script
            $console = $processes[[int]$script.ParentProcessId]
            if ($console -and $console.Name -eq 'conhost.exe' -and $console.CreationDate -le $script.CreationDate -and
                (Test-TextHasPath $console.CommandLine $startScript)) {
                $outer += $console
            }
        }
    }

    $servers = @()
    $foreign = @()
    foreach ($id in Get-PortListenerIds $Port) {
        $owner = $processes[[int]$id]
        if ($supervisor -and $owner -and $owner.ParentProcessId -eq $supervisor.ProcessId -and
            (Test-ServerCommand $owner.CommandLine) -and $supervisor.CreationDate -le $owner.CreationDate) {
            $servers += $owner
        } elseif ($owner) {
            $foreign += $owner
        } else {
            # Listed by the TCP table but gone from the process list a moment later.
            $foreign += [pscustomobject]@{ ProcessId = [int]$id; Name = 'unknown'; CommandLine = ''; CreationDate = $null }
        }
    }

    $state = if ($foreign.Count) { 'foreign' } elseif ($servers.Count) { 'running' } elseif ($supervisor) { 'starting' } else { 'down' }
    return [pscustomobject]@{
        State      = $state
        Supervisor = $supervisor
        Servers    = $servers
        Foreign    = $foreign
        Members    = $members
        Outer      = $outer
        Whisper    = @($members | Where-Object { $_.Name -like 'whisper-server*' })
    }
}
