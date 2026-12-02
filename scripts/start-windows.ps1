# Hidden Task Scheduler entrypoint; keep logs outside source control.
#
# 2026-12-02: the supervisor (scripts/start.mjs) now restarts a crashed bridge itself. This script adds:
# - The previous run's output is kept. Start-Process truncates its redirect files, so custom-output.log and
#   custom-error.log move to .1 before each start: a crash before a manual restart can still be read.
# - A supervisor that fails within 30 s of its start is started again, at most twice (after 10 s, then
#   30 s). Task Scheduler's own restart rule cannot be relied on: it sees conhost's exit code, always 0.
# - HUD_DESK_PARENT_PID tells the supervisor this script's PID. When this script is stopped
#   (Stop-ScheduledTask), the supervisor stops the bridge instead of running on unsupervised.
param([string]$NodePath)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path $PSScriptRoot -Parent
$localDirectory = Join-Path $repoRoot '.local'
$null = New-Item -ItemType Directory -Path $localDirectory -Force
$startupLog = Join-Path $localDirectory 'startup.log'
$outputLog = Join-Path $localDirectory 'custom-output.log'
$errorLog = Join-Path $localDirectory 'custom-error.log'
$quickExitSeconds = 30
$retryDelaySeconds = @(10, 30)

function Write-StartupLog([string]$Message) {
    Add-Content -LiteralPath $startupLog "$(Get-Date -Format o) $Message"
}

# Keep one previous copy. A failure here (a file still open somewhere) must not stop the bridge from starting.
function Save-PreviousLog([string]$Path) {
    try {
        if (Test-Path -LiteralPath $Path) { Move-Item -LiteralPath $Path -Destination "$Path.1" -Force }
    } catch {
        Write-StartupLog "Could not keep the previous $(Split-Path $Path -Leaf): $($_.Exception.Message)"
    }
}

$lock = [Threading.Mutex]::new($false, 'Local\OrcaGlassStartup')
$acquired = $false
try {
    try { $acquired = $lock.WaitOne(0) }
    catch [Threading.AbandonedMutexException] { $acquired = $true }
    if (-not $acquired) { exit 0 }
    if (-not $NodePath) { $NodePath = (Get-Command node.exe -ErrorAction Stop).Source }
    Set-Location -LiteralPath $repoRoot
    $env:HOST = '127.0.0.1'
    $env:PORT = '8787'
    $env:HUD_DESK_PARENT_PID = "$PID"
    for ($attempt = 0; ; $attempt++) {
        # Do not start a competing server if the manually launched bridge is running.
        $listener = Get-NetTCPConnection -LocalPort 8787 -State Listen -ErrorAction SilentlyContinue
        if ($listener) {
            Write-StartupLog 'Port8787 already occupied; startup skipped.'
            exit 0
        }
        Save-PreviousLog $outputLog
        Save-PreviousLog $errorLog
        if ($attempt) { Write-StartupLog "Starting HUD Desk (retry $attempt)." }
        else { Write-StartupLog 'Starting HUD Desk.' }
        $started = Get-Date
        $process = Start-Process -FilePath $NodePath -ArgumentList 'scripts/start.mjs' `
            -WorkingDirectory $repoRoot -WindowStyle Hidden -PassThru `
            -RedirectStandardOutput $outputLog -RedirectStandardError $errorLog
        # Read the handle now: without it ExitCode can come back empty after WaitForExit.
        $null = $process.Handle
        Set-Content (Join-Path $localDirectory 'custom.pid') $process.Id
        $process.WaitForExit()
        $seconds = [int]((Get-Date) - $started).TotalSeconds
        Write-StartupLog "Supervisor exited ($($process.ExitCode)) after $seconds s."
        # Exit 0 is a requested stop. A supervisor that ran a while has already retried the server itself
        # and given up (see its last line in bridge-crashes.log): starting it again would only loop.
        if ($process.ExitCode -eq 0 -or $seconds -ge $quickExitSeconds -or $attempt -ge $retryDelaySeconds.Count) { break }
        Write-StartupLog "It failed within $quickExitSeconds s; starting it again in $($retryDelaySeconds[$attempt]) s."
        Start-Sleep -Seconds $retryDelaySeconds[$attempt]
    }
    # Even an unexpected clean exit should trigger Task Scheduler recovery.
    exit 1
} catch {
    Add-Content (Join-Path $localDirectory 'startup.log') "$(Get-Date -Format o) $($_.Exception.Message)"
    exit 1
} finally {
    if ($acquired) { $lock.ReleaseMutex() }
    $lock.Dispose()
}
