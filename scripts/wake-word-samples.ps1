# Uses the Windows offline speech voices. Audio stays in the supplied output folder.
param([string]$Output = '.local/wake-word/audio', [switch]$Commands)
$ErrorActionPreference = 'Stop'
$folder = (New-Item -ItemType Directory -Force $Output).FullName
$speaker = New-Object -ComObject SAPI.SpVoice
$voices = @($speaker.GetVoices() | Where-Object { $_.GetDescription() -match 'English' })
if ($voices.Count -lt 2) { throw 'Install at least two English Windows desktop speech voices.' }
$voices = $voices[0..1]

function Write-Speech([string]$Name, [scriptblock]$Read) {
    $stream = New-Object -ComObject SAPI.SpFileStream
    $format = New-Object -ComObject SAPI.SpAudioFormat
    $format.Type = 18 # 16 kHz 16-bit mono.
    $stream.Format = $format
    $stream.Open((Join-Path $folder $Name), 3)
    try {
        $speaker.AudioOutputStream = $stream
        & $Read
    } finally {
        $stream.Close()
    }
}

if ($Commands) {
    $phrases = @('Okay Krakora', 'Open Coding', 'Open Email', 'Open Messaging', 'Open Reader', 'Open AI Chat',
        'Open Markets', 'Back to HUD', 'Next page', 'Previous page', 'New chat', 'Refresh', 'Select two')
    for ($voice = 0; $voice -lt $voices.Count; $voice++) {
        $speaker.Voice = $voices[$voice]
        foreach ($rate in -2, -1, 0, 1, 2) {
            $speaker.Rate = $rate
            foreach ($phrase in $phrases) {
                $slug = $phrase.ToLowerInvariant().Replace(' ', '-')
                Write-Speech "command-$voice-$rate-$slug.wav" { [void]$speaker.Speak("$phrase.", 0) }
            }
        }
    }
    return
}

for ($v = 0; $v -lt $voices.Count; $v++) {
    $speaker.Voice = $voices[$v]
    foreach ($rate in -3, -2, -1, 0, 2, 4) {
        $speaker.Rate = $rate
        Write-Speech "positive-$v-$rate-alone.wav" {
            [void]$speaker.Speak('<silence msec="800"/>Okay Krakora.<silence msec="1000"/>', 8)
        }
        Write-Speech "positive-$v-$rate-command.wav" {
            [void]$speaker.Speak('<silence msec="500"/>Okay Krakora.<silence msec="500"/>Open reader.<silence msec="500"/>', 8)
        }
    }
}

$places = @('library', 'railway station', 'cafe', 'meeting room', 'office', 'park', 'workshop', 'theater')
$people = @('Travis', 'Janice', 'Marcus', 'Harvey', 'Jarvis', 'Jordan', 'Jamie', 'Alex')
$objects = @('poster', 'notebook', 'sketch', 'folder', 'photograph', 'schedule', 'menu', 'document')
$hours = @('nine', 'ten', 'eleven', 'noon', 'one', 'two', 'three', 'four')
Write-Speech 'negative-ordinary.wav' {
    for ($i = 0; $i -lt 300; $i++) {
        $speaker.Voice = $voices[$i % $voices.Count]
        $speaker.Rate = ($i % 5) - 2
        $place = $places[($i * 3) % 8]
        $item = $objects[[int][math]::Floor($i / 8) % 8]
        $hour = $hours[[int][math]::Floor($i / 64) % 8]
        [void]$speaker.Speak("The group has reserved the $place until $hour. A copy of the $item is on the counter near the entrance. We can review it before the discussion starts. If the door is closed, wait under the clock until someone comes down.", 0)
    }
}
Write-Speech 'negative.wav' {
    for ($i = 0; $i -lt 400; $i++) {
        $speaker.Voice = $voices[$i % $voices.Count]
        $speaker.Rate = ($i % 5) - 2
        $place = $places[($i * 3) % 8]
        $person = $people[[int][math]::Floor($i / 8) % 8]
        $item = $objects[[int][math]::Floor($i / 64) % 8]
        $hour = $hours[($i * 5) % 8]
        $opening = if ($person -eq 'Jarvis') { 'Good morning, Jarvis.' } else { "Hey, $person." }
        [void]$speaker.Speak("$opening Please bring the $item to the $place at $hour. We can look through it together while we wait for the rest of the group. I will bring the other copy for comparison. The last meeting ended early.", 0)
    }
}
Get-ChildItem -LiteralPath $folder -Filter '*.wav' | Measure-Object Length -Sum
