[CmdletBinding()]
param([switch]$Voice, [switch]$DryRun)

# The task name and the bridge-tree check are shared with install-windows-startup.ps1 and restart-bridge.ps1.
. (Join-Path $PSScriptRoot 'windows-bridge.ps1')

function Find-Application([string]$Name, [string]$InstalledPath) {
    $command = Get-Command $Name -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($command) { return $command.Source }
    if ($InstalledPath -and (Test-Path -LiteralPath $InstalledPath -PathType Leaf)) { return $InstalledPath }
}

function Confirm-Install([string]$Name) {
    if ((Read-Host "Install ${Name}? [y/N]") -notmatch '^y(es)?$') {
        throw "Setup stopped. Install $Name or rerun and approve its installation."
    }
}

function Install-Prerequisite([string]$Package, [string]$Name) {
    $winget = Find-Application 'winget.exe'
    if (-not $winget) { throw 'WinGet is missing. Install or update App Installer from Microsoft Store and rerun setup.' }
    Confirm-Install $Name
    & $winget install --id $Package --exact --source winget --accept-package-agreements --accept-source-agreements --disable-interactivity
    if ($LASTEXITCODE -ne 0) { throw "WinGet could not install or update $Name (exit $LASTEXITCODE)." }
    # The current shell does not receive environment changes from installers.
    $env:Path += ';' + [Environment]::GetEnvironmentVariable('Path', 'Machine') +
        ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}

function Get-NodeVersion([string]$Path) {
    if ($Path) { return (& $Path --version | Select-Object -First 1) }
}

function Test-SupportedNode([string]$Version) {
    return $Version -match '^v([0-9]+)\.' -and [int]$Matches[1] -ge 22
}

# People do not know where setup put the folder. This shortcut opens a normal (not administrator) PowerShell window in
# it, runs npm run pair and keeps the window open so the code and the QR code stay on screen (Eugene, 2026-12-18).
$PairShortcutName = 'HUD Desk - pairing code'
function Install-PairShortcut([string]$Repo, [string]$NodeDirectory, [string[]]$Folders) {
    $powershell = Join-Path $PSHOME 'powershell.exe'
    if (-not (Test-Path -LiteralPath $powershell)) { $powershell = 'powershell.exe' }
    # Single quotes inside the command are doubled so a folder name with an apostrophe still works.
    $quotedRepo = $Repo.Replace("'", "''")
    $quotedNode = $NodeDirectory.Replace("'", "''")
    $command = "`$env:Path = '$quotedNode;' + `$env:Path; Set-Location -LiteralPath '$quotedRepo'; npm run pair"
    $shell = New-Object -ComObject WScript.Shell
    $made = @()
    foreach ($folder in $Folders) {
        if (-not $folder) { continue }
        New-Item -ItemType Directory -Force -Path $folder | Out-Null
        $path = Join-Path $folder "$PairShortcutName.lnk"
        $link = $shell.CreateShortcut($path)
        $link.TargetPath = $powershell
        # -NoExit keeps the window open after the code is printed. No RunAs flag is set: the window is not elevated.
        $link.Arguments = '-NoLogo -NoExit -NoProfile -ExecutionPolicy Bypass -Command "' + $command.Replace('"', '\"') + '"'
        $link.WorkingDirectory = $Repo
        $link.Description = 'Show the HUD Desk pairing code (and a QR code) for your phone'
        $link.Save()
        $made += $path
    }
    return $made
}

function Get-TailnetName($Status) {
    if ($Status.BackendState -ne 'Running' -or -not $Status.Self) {
        throw 'Tailscale is not connected. Sign in and connect from the Tailscale tray icon, then rerun setup.'
    }
    $name = ([string]$Status.Self.DNSName).TrimEnd('.').ToLowerInvariant()
    if (-not $Status.CurrentTailnet.MagicDNSEnabled -or $name -notmatch '^[a-z0-9-]+(?:\.[a-z0-9-]+)+\.ts\.net$') {
        throw 'Enable MagicDNS in the Tailscale admin console and rerun setup.'
    }
    return $name
}

function Get-ServeProperty($Object, [string]$Name) {
    if ($null -ne $Object) { return $Object.PSObject.Properties[$Name] }
}

function Get-ServeSelection($Serve, [string]$TailnetName, [string]$Target, [int[]]$ListeningPorts) {
    $free = $null
    foreach ($port in 8443, 8444, 10000) {
        $key = "${TailnetName}:${port}"
        $tcp = Get-ServeProperty $Serve.TCP "$port"
        $web = @($Serve.Web.PSObject.Properties | Where-Object { $_.Name -like "*:${port}" })
        $funnel = @($Serve.AllowFunnel.PSObject.Properties | Where-Object { $_.Value -and $_.Name -like "*:${port}" })
        $foreground = @($Serve.Foreground.PSObject.Properties | Where-Object {
            (Get-ServeProperty $_.Value.TCP "$port") -or
                ($_.Value.Web.PSObject.Properties | Where-Object { $_.Name -like "*:${port}" })
        })
        if ($port -in $ListeningPorts -or $funnel.Count -or $foreground.Count) { continue }
        $root = (Get-ServeProperty $Serve.Web $key).Value.Handlers
        if ($tcp.Value.HTTPS -eq $true -and $web.Count -eq 1 -and $root.PSObject.Properties.Name -ceq '/' -and
            @($root.PSObject.Properties).Count -eq 1 -and (Get-ServeProperty $root '/').Value.Proxy -ceq $Target) {
            return @{ Port = $port; Reuse = $true }
        }
        if (-not $free -and -not $tcp -and -not $web.Count) { $free = @{ Port = $port; Reuse = $false } }
    }
    if ($free) { return $free }
    throw 'Tailscale HTTPS ports 8443, 8444 and 10000 are already in use. Free one and rerun setup.'
}

function Get-TailscaleJson([string]$Cli, [string[]]$Arguments) {
    $output = & $Cli @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Tailscale $($Arguments -join ' ') failed. Check that Tailscale is running and connected." }
    if (-not $output) { return [pscustomobject]@{} }
    # Keep empty JSON objects usable for property lookups on Windows PowerShell.
    return ($output -join [Environment]::NewLine) | ConvertFrom-Json
}

function Wait-BridgeHealth([string]$Origin) {
    for ($attempt = 0; $attempt -lt 12; $attempt++) {
        try {
            $result = Invoke-RestMethod -Uri "$Origin/healthz" -TimeoutSec 4 -MaximumRedirection 0
            if ($result.ok -eq $true) { return }
        } catch { }
        if ($attempt -lt 11) { Start-Sleep -Seconds 2 }
    }
    throw "Bridge check failed at $Origin/healthz. Check the $BridgeTaskName task, .local/startup.log and Tailscale Serve status."
}

function Confirm-BridgeListener([string]$Repo) {
    # The startup launcher records its supervisor PID. Only reuse a listener
    # spawned by that supervisor, so Serve cannot expose an unrelated service
    # (Find-BridgeTree in windows-bridge.ps1).
    if ((Find-BridgeTree -Repo $Repo -Port 8787).State -eq 'running') { return }
    throw 'Port 8787 is occupied by a process outside this clone''s startup task. Stop that process and rerun setup.'
}

function Invoke-WindowsSetup([switch]$Voice, [switch]$DryRun) {
    $ErrorActionPreference = 'Stop'
    $repo = Split-Path $PSScriptRoot -Parent
    $nodeInstall = Join-Path $env:ProgramFiles 'nodejs/node.exe'
    $gitInstall = Join-Path $env:ProgramFiles 'Git/cmd/git.exe'
    $tailscaleInstall = Join-Path $env:ProgramFiles 'Tailscale/tailscale.exe'
    $target = 'http://127.0.0.1:8787'
    $node = Find-Application 'node.exe' $nodeInstall
    $version = Get-NodeVersion $node
    $git = Find-Application 'git.exe' $gitInstall
    $tailscale = Find-Application 'tailscale.exe' $tailscaleInstall

    if ($DryRun) {
        Write-Host 'Dry run. Setup will make no changes.'
        if (Test-SupportedNode $version) { Write-Host "Node.js: found $version." }
        else { Write-Host 'Node.js: ask before installing or updating Node.js LTS (22+) with WinGet.' }
        if ($git) { Write-Host 'Git: already installed.' }
        else { Write-Host 'Git: ask before installing Git with WinGet.' }
        if ($tailscale) { Write-Host 'Tailscale: already installed.' }
        else { Write-Host 'Tailscale: ask before installing Tailscale with WinGet.' }
        Write-Host 'Dependencies: run npm ci --omit=dev and npm ci --prefix app.'
        Write-Host 'Tailscale: check sign-in and MagicDNS, then reuse or choose a free HTTPS port (8443, 8444, 10000).'
        Write-Host "Tailscale Serve: run tailscale serve --bg --https=<port> $target if the selected mapping is new."
        Write-Host 'Bridge config: create a minimal bridge/config.local.json if missing, otherwise merge publicOrigin only.'
        Write-Host 'Email: offer Gmail, Yahoo, iCloud, AOL, Fastmail, other IMAP or skip.'
        if ($Voice) { Write-Host 'Voice: ask before running scripts/setup-voice.ps1 for local Whisper.' }
        else { Write-Host 'Voice: skip local Whisper (use -Voice to install it).' }
        Write-Host "Startup: register $BridgeTaskName for the current user and start it now."
        Write-Host 'Health: check /healthz locally and over Tailscale.'
        Write-Host 'Pairing: run npm run pair to print and copy the code.'
        $shortcuts = @(Install-PairShortcut $repo (Split-Path $node -Parent) @(
            [Environment]::GetFolderPath('Programs'),
            [Environment]::GetFolderPath('DesktopDirectory')))
        Write-Host 'Phone: connect Tailscale using the same account, install HUD Desk from Even Hub and paste the code.'
        Write-Host "To show the code again: open '$PairShortcutName' from the Start menu or the Desktop. It opens a normal PowerShell window (not administrator), prints the code and a QR code."
        Write-Host "By hand instead: open PowerShell (not as administrator), run cd '$repo' and then npm run pair."
    } finally {
        Pop-Location
    }
}

if ($MyInvocation.InvocationName -ne '.') { Invoke-WindowsSetup -Voice:$Voice -DryRun:$DryRun }
