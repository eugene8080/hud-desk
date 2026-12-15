# One-word vs multi-word Hey Jarvis commands (2026-12-15, docs/voice-commands.md "Short or longer phrases"):
# speaks every phrase in scripts/voice-command-forms.json with the local Windows voices (SAPI desktop and OneCore
# English voices; no cloud, no paid service) at three rates, as 16 kHz 16-bit mono WAV files in $Output.
# -Forms voice-command-forms-round2.json speaks round 2. Then: node scripts/benchmark-voice-command-forms.mjs [forms file]
param([string]$Output = '.local/voice-forms/audio', [string]$Forms = 'voice-command-forms.json')
$ErrorActionPreference = 'Stop'
$folder = (New-Item -ItemType Directory -Force $Output).FullName
$formList = Get-Content -Raw (Join-Path $PSScriptRoot $Forms) | ConvertFrom-Json
$phrases = @($formList.pairs | ForEach-Object { $_.short; $_.long } | Select-Object -Unique)

# Desktop voices and the OneCore voices (SAPI can speak with either token category).
$speaker = New-Object -ComObject SAPI.SpVoice
$tokens = @($speaker.GetVoices() | Where-Object { $_.GetDescription() -match 'English' })
$oneCore = New-Object -ComObject SAPI.SpObjectTokenCategory
$oneCore.SetId('HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Speech_OneCore\Voices', $false)
$tokens += @($oneCore.EnumerateTokens() | Where-Object { $_.GetDescription() -match 'English' })
# One token per voice name (Hazel exists in both categories).
$seen = @{}
$voices = foreach ($token in $tokens) {
    $name = ($token.GetDescription() -replace '^Microsoft (\w+).*$', '$1')
    if (-not $seen.ContainsKey($name)) { $seen[$name] = $true; [pscustomobject]@{ Name = $name.ToLowerInvariant(); Token = $token } }
}
if (@($voices).Count -lt 2) { throw 'Install at least two English Windows speech voices.' }

function Write-Speech([string]$Path, [string]$Text) {
    $stream = New-Object -ComObject SAPI.SpFileStream
    $format = New-Object -ComObject SAPI.SpAudioFormat
    $format.Type = 18 # 16 kHz 16-bit mono, the format the glasses' microphone path delivers.
    $stream.Format = $format
    $stream.Open($Path, 3)
    try {
        $speaker.AudioOutputStream = $stream
        [void]$speaker.Speak("$Text.", 0)
    } finally { $stream.Close() }
}

$count = 0
foreach ($voice in $voices) {
    $speaker.Voice = $voice.Token
    foreach ($rate in -2, 0, 2) {
        $speaker.Rate = $rate
        foreach ($phrase in $phrases) {
            $slug = $phrase.ToLowerInvariant().Replace(' ', '-')
            Write-Speech (Join-Path $folder "$($voice.Name)_$($rate)_$slug.wav") $phrase
            $count++
        }
    }
}
Write-Output "$count clips, voices: $((@($voices) | ForEach-Object Name) -join ', ') -> $folder"
