# Hey Jarvis wake-word prototype

Updated: 2026-12-15 UTC

The **Hey Jarvis wake word** switch is off by default in **Settings → Hey Jarvis**. The card shows the listening status, command examples, Understanding setting and battery test. With the switch on, a directly paired PC bridge and the glasses in use, the glasses show a steady **Jarvis** indicator in a fixed home on every screen and the phone displays **Listening**. Say **Hey Jarvis**. Numbers appear beside the available targets and the Jarvis home displays words as they are recognised. Say **Select four**, **Number four**, or **Four** to activate target 4. When transcription hears an ambiguous word such as **end**, the glasses can ask for confirmation if the corresponding number is visible.

The Settings status shows the reason in red when listening pauses. It distinguishes the glasses showing another screen, the Even app being hidden on the phone, the HUD Desk page being hidden, and HUD Desk closing on the glasses. A disconnected or reconnecting pair of glasses, dictation, and a confirmed not-worn reading can also pause listening. The app trusts a negative wear reading after the sensor has reported that the glasses were worn. When the SDK omits the wear reading on reconnect, the app clears the earlier reading and uses the current connection state.

An Even `FOREGROUND_EXIT` pauses listening. If the host omits the matching `FOREGROUND_ENTER`, the next glasses gesture, glasses audio packet, or accepted page rebuild or text upgrade sent after the departure restores the glasses foreground state. A HUD double-click requests the firmware's exit confirmation. Jarvis pauses if the glasses report a departure and can recover on the next input if the page remains open. `SYSTEM_EXIT` and `ABNORMAL_EXIT` stop listening for the closed page even if delayed input or page acknowledgements arrive. Phone visibility and the WebView's `pagehide` and `pageshow` signals also gate listening. A visible transition after the phone unlocks can restore the page when the WebView omits `pageshow`. Even Hub SDK 0.0.16 exposes connection, wear and battery status, with no field identifying which app is on screen. Diagnostics records the state and cause of each foreground change using fixed labels.

The foreground simulator check uses `ORCA_GLASS_WAKE_FOREGROUND=1` with `scripts/check-wake-word-simulator.mjs` and the isolated wake-word fixture. It sends lifecycle signals to the SDK and uses simulator touchpad input to confirm recovery. The fixture keeps the HUD mounted when the app requests the mode-1 confirmation to model a user declining it.

| Navigation | Actions on the current view |
| --- | --- |
| Coding, Email, Messaging, Open Reader, AI Chat, Markets, Go home (or Back to HUD), Back, Next module, Previous module, Open menu, Recent, Voice commands | Next, Previous, New chat, Refresh page, Number N, Select N or N, Page N, N percent, Archive mail and Star this mail (an open mail), Stop listening |

The glasses' **?** page lists every command on its second page, generated from the same table as the matcher (**Commands** opens it). The 2026-12-15 additions, the short-versus-longer phrase measurement (why "go home" and "stop listening" are shown) and the keyboard-to-voice review are in [voice-commands.md](voice-commands.md).

New chat opens a new AI Chat with the configured default. Say **AI Chat** for that module and **Messaging** for messages. Earlier forms such as **Open Coding** and **Next page** still work. Commands can tolerate one small spelling error in a longer word. When the whole-phrase match misses, Understanding can select from the commands valid on that screen. See [voice-commands.md](voice-commands.md) for its confirmation policy, the AI Chat fallback setting and voice stock lookup.

**Page 165** jumps directly to that numbered page in a reply, thread, document, Markets view or paged list. Say digits or a number such as **one hundred sixty-five**, through 9,999. Reader uses physical PDF pages when available and rendered pages otherwise. A request beyond the end goes to the last page and shows its number. **85 percent** or **85%** jumps to the corresponding text position in a structured Reader document.

After a successful command, Jarvis keeps accepting commands for eight seconds by default. The Jarvis home shows the time left beside the numbered targets. For example, say **Hey Jarvis, next**, then say **next** again. Each successful command resets the timer. During the follow-up window, unrecognised nearby speech does not flash **Not a command** and does not clear or repaint the numbered targets; the Jarvis home briefly shows a subtle **…** and keeps the remaining time on the original timer. Say **stop**, **done** or **thanks**, double-click, or open dictation to close the window. Set **Follow-up window** to **Off**, **5 s**, **8 s**, or **15 s** under **Settings → Hey Jarvis**. The phone and PC bridge both need follow-up support.

Numbers follow the visible rows, including the individual Reader tabs, the in-app Action Menu and HUD rail. Reader actions such as a chat's image and link are available from the action line when that page offers them. The firmware owns the long-press menu. Open the equivalent in-app Action Menu with `Ctrl+,` or a phone-preview hold on a page with a menu. Native app lists patch their text and pixel pages patch their tiles, so the phone preview follows the numbered page. A firmware-rendered plain list already on screen when Jarvis is enabled uses the app's compact text layout on its first wake. Double-click clears the numbers.

Every glasses screen gives Jarvis one fixed home so listening, live transcripts, confirmations and errors update in place without floating boxes or shifting page content:

- **Module lists, Reader paper headline lists, Action Menu and pickers (Native and pixel fonts):** the Row 0 middle slot, temporarily replacing the centred app title while Jarvis is on while keeping the left action and right count or Demo status intact. The module strip takes the full row, so Jarvis stays hidden while the strip is open and the selected module loads. Listening continues. A wake closes the strip before showing the caption and numbered targets.
- **Text pages (Reader documents, Coding replies, Email and Messaging threads, AI Chat answers in Native and pixel fonts) and Markets detail:** the bottom status bar to the left of `Pg X/Y`, leaving body text and charts untouched.
- **HUD Home:** a style-matched instrument panel for each of the seven HUD styles (`Vector Ledger`, `Capital Maven`, `Archival Index`, `Smoked Optics`, `Phosphor Strata`, `Veil Meridian`, `Prism Chassis`) confined to the top panel tiles (`fine-0` and `fine-1`), outside the `keepClear` band, outline-only in Night mode, and keeping fixed outer bounds across Text size `Normal`, `Large` and `Larger`.

After an initial wake, the home shows what Jarvis heard and the matched command, or **Not a command** for 1.5 seconds without repainting anything outside the home.

## Licence and runtime

OpenWakeWord's implementation is Apache-2.0. The upstream project licenses its bundled pretrained models, including **Hey Jarvis**, under **CC BY-NC-SA 4.0**. Keep the three ONNX assets in a local folder for non-commercial evaluation. They are outside Git, the `.ehpk` and the hosted plan. A paid tier needs commercially licensed model weights or separate permission. [Upstream licence statement](https://github.com/dscripka/openWakeWord#license) · [Hey Jarvis model card](https://github.com/dscripka/openWakeWord/blob/main/docs/models/hey_jarvis.md) · [HUD Desk Cloud plan](cloud-plan.md)

| Placement | Package and CPU | Requirements |
| --- | --- | --- |
| **PC bridge, implemented** | Adds 6,619 bytes to the packaged phone UI. Python runs ONNX inference with one CPU thread on the PC. | Direct private bridge pairing. The phone streams mono 16 kHz PCM at 32 kB/s before HTTP/TLS overhead. |
| Phone WebView using ONNX Runtime Web | The stock 1.23.2 SIMD WASM binary is 11.91 MB raw and 3.11 MB gzip-compressed, plus about 70 kB raw for the WASM JavaScript and glue. Phone CPU and Android WebView compatibility require measurement. | Wake detection could work without a PC. Command transcription would also need a phone-side engine. Model assets would still need separate setup. |

The installed CLI accepted the 1.05 MB candidate package. Even Hub's published CLI upload limit is 100 MB. Both runtime placements fit on size alone. The bridge keeps inference off the phone and lets this prototype reuse the existing transcription route. The phone still keeps the glasses audio stream and the private network connection active, so the PC CPU figure cannot predict battery drain. [Even Hub upload validation](https://hub.evenrealities.com/docs/cli/scripting) · [Even G2 microphone format](https://hub.evenrealities.com/docs/enterprise/evenhub#microphone-audio) · [ONNX Runtime Web deployment](https://onnxruntime.ai/docs/tutorials/web/deploy.html) · [Pinned WASM assets](https://unpkg.com/onnxruntime-web@1.23.2/dist/?meta)

While listening, the phone sends 16 kHz mono PCM packets to the paired PC's authenticated, private wake-word endpoint. The detector resets its audio context for each lease and can reuse the loaded ONNX models. After a wake, the bridge checks 20 ms energy frames for speech and returns an endpoint after 480 ms of quiet. It offers a transcription snapshot after 240 ms of quiet. The app also sends snapshots during longer commands and uses the same transcription path as dictation. If a snapshot contains the final audio, it reuses the transcript. The four-second capture cap still applies. The bridge warms local Whisper on first listen. Cloud transcription uses the configured provider. A hold or active dictation has microphone priority. Listening also pauses on a reported not-worn, in-case or disconnected state, or when the glasses page or phone WebView leaves the foreground. The app waits for the previous detector stop acknowledgement before taking a new lease. When listening receives no PCM for three seconds, it logs the interruption and cycles the microphone. The app also tries one reopen after 700 ms without PCM after the numbers appear. A bridge lease expires after eight seconds without packets.

The bridge logs a numbered `start`, `wake` and `stop` event as each happens. A stop includes its reason, such as an explicit stop, an idle timeout or a detector failure. The event records contain only the process-local session number, event type and lifecycle details.

A follow-up window keeps the microphone and detector lease open. The bridge checks incoming audio for speech and passes only the speech segment with a short leading and trailing margin to the transcription engine. Ten consecutive page turns in the official simulator made ten transcription requests, with one initial wake. A paced replay using the real bridge and local CPU Whisper matched ten of ten spoken page turns with ten transcription requests, one continuous microphone lease, and zero requests during two seconds of waiting silence. Physical battery measurements remain open.

## Set up the PC for non-commercial evaluation

1. Use a Windows Python environment with NumPy and CPU ONNX Runtime. The bridge uses `python` on its PATH by default. The measured environment used Python 3.14.10, NumPy 2.5.1 and ONNX Runtime 1.31.0. In a fresh virtual environment, install `numpy onnxruntime` with that environment's `python -m pip`.
2. Download the three files below into the ignored `.local/wake-word/` folder in the checkout that runs the bridge. The bridge resolves the folder from its own module and checks all three SHA-256 hashes. The files total 3,685,906 bytes.
3. For a custom installation, optionally set `HUD_DESK_WAKE_WORD_MODELS` to an absolute model directory or `HUD_DESK_WAKE_WORD_PYTHON` to a Python executable. An explicit model directory takes precedence. The default paths work with the scheduled bridge when its PATH already includes Python with both dependencies.
4. Start the prototype bridge using the existing private-host configuration and a working speech transcription engine. Connect the phone directly to an allowed bridge host and turn on the switch. **Listening** indicates the bridge detector and glasses microphone are ready.

| Asset | SHA-256 |
| --- | --- |
| [melspectrogram.onnx](https://github.com/dscripka/openWakeWord/releases/download/v0.5.1/melspectrogram.onnx) | `ba2b0e0f8b7b875369a2c89cb13360ff53bac436f2895cced9f479fa65eb176f` |
| [embedding_model.onnx](https://github.com/dscripka/openWakeWord/releases/download/v0.5.1/embedding_model.onnx) | `70d164290c1d095d1d4ee149bc5e00543250a7316b59f31d056cff7bd3075c1f` |
| [hey_jarvis_v0.1.onnx](https://github.com/dscripka/openWakeWord/releases/download/v0.5.1/hey_jarvis_v0.1.onnx) | `94a13cfe60075b132f6a472e7e462e8123ee70861bc3fb58434a73712ee0d2cb` |

## Measurements

Measured on Windows 11 with a Ryzen 9 9950X3D. The shipped prototype threshold is **0.95**. The two generators use Microsoft Hazel and Zira. The positive set uses six SAPI speech rates for each voice, with the wake phrase alone and with a following command after a pause. The negative sets contain distinct short scripted passages. The near-match set repeatedly includes names such as Travis and Jarvis. Treat its per-hour figure as a deliberate confuser test.

| Metric | Measurement | Method |
| --- | ---: | --- |
| Ordinary generated speech, threshold 0.95 | **0 wakes in 80.08 min (0 observed/h)** | 4,804.56 seconds of speech with no wake phrase or deliberate sound-alikes |
| Near-match generated speech, threshold 0.95 | **69 wakes in 104.70 min (39.54/h)** | 6,282 seconds, including “Hey, Travis” and “Good morning, Jarvis” |
| Near-match generated speech, threshold 0.50 | 100 wakes in 104.70 min (57.31/h) | Same corpus, initial threshold |
| Generated positive detection, thresholds 0.50 and 0.95 | **24/24 (100%)** at each threshold | Two voices × six rates × two phrase contexts |
| Detector CPU at 0.95 | **10.30 ms CPU per audio second** | Ordinary speech, processed in 51.92 s wall time. About 1% of a CPU core in real time, excluding the phone and network |
| Detector RAM | **69.2 MiB working set** | After processing one generated phrase through the bridge's HTTP route. About 383 ms after the start request to ready |
| Even Hub package | **1,045,500 bytes (+6,619)** | 1,038,881-byte starting package, same build and pack command, no model assets |
| Glasses battery, listening on vs off | Pending physical run | Diagnostics harness below |
| Phone battery, listening on vs off | Pending physical run | Diagnostics harness below, if the WebView exposes its level |

These results describe generated speech. Real voices, room acoustics, noise and continuous G2 capture remain to be checked. The near-match result matters even at 0.95 because the model can wake on similar names. A false wake can open the four-second command window and incur a transcription request.

Reproduce the benchmark from the repo root with the three local ONNX files:

```powershell
pwsh -NoProfile -File scripts/wake-word-samples.ps1
$positives = (Get-ChildItem .local/wake-word/audio/positive-*.wav).FullName
python bridge/wake-word.py .local/wake-word --negative .local/wake-word/audio/negative-ordinary.wav $positives
python bridge/wake-word.py .local/wake-word --negative .local/wake-word/audio/negative.wav $positives
python bridge/wake-word.py .local/wake-word --negative .local/wake-word/audio/negative.wav --threshold 0.50 $positives
```

The benchmark counts at most one wake per four-second capture window and resets the detector after it. For the original prototype, the official G2 simulator used invented sessions, a fixture wake and transcript, and the actual page renderer. The detector benchmark used the pinned ONNX models.

### Round 2 latency

The Windows fixture compared the 1.0.316 bridge detector to the updated detector through the authenticated `/api/wake-word` and `/api/transcribe` HTTP routes. It used both desktop SAPI voices at five speeds for each phrase (ten samples per phrase), the pinned ONNX assets, and warm CPU Whisper `base.en` with its Silero VAD. The replay advanced through the audio without real-time sleeps. Audio stages use the fixture's sample clock, wake delay includes the triggering packet's measured HTTP round trip, and transcription and matching use wall time. Cue and page timings use a separate official simulator run with scripted transcripts and the same artificial module-fetch delay in both versions.

| Stage, median milliseconds | 1.0.316 | Round 2 |
| --- | ---: | ---: |
| Listening lease setup | 379 | 1 |
| Wake after the phrase ends | 69 | 52 |
| Command capture | 4,000 | 1,760 |
| Speech ends after capture starts | 1,210 | 1,210 |
| Silence after speech before capture closes | 2,795 | 555 |
| Bridge transcription | 696 | 688 |
| Command matching | <1 | <1 |

In the simulator, HUD-to-Coding cue time was 4 ms for the original full-screen cue and 24 ms for the new multi-tile HUD numbering. Native list numbering took 4–5 ms on the measured page actions. Final transcript to accepted destination rebuild took 50 ms before and 4 ms after for HUD-to-Coding (three baseline and seven updated runs, including a cold list load in each). Coding-to-HUD took 7 ms before and 3 ms after. Both transitions went from two rebuilds after the transcript to one. The updated run also completed 34 commands, including a wake during a delayed Email load, a forced PCM stall, repeated paging, and numbered HUD selection. Native list, HUD and phone Settings screenshots went to Telegram. Physical glasses timing and battery measurements are open.

The eleven existing commands matched 105/110 samples in both versions. The five misses were generated variants of **Back to HUD**. The ten **Select two** fixtures all matched with the new grammar. Their median capture fell from 4,000 to 1,760 ms and transcription stayed at about 0.52 s. The 1.0.316 comparison for that phrase measures its capture and transcription path with the new matcher applied to the result.

| Command, ten clips each | Round 2 capture (ms) | Whisper before → after (ms) |
| --- | ---: | ---: |
| Open Coding | 1,760 | 593 → 595 |
| Open Email | 1,760 | 796 → 779 |
| Open Messaging | 1,920 | 698 → 685 |
| Open Reader | 1,600 | 714 → 704 |
| Open AI Chat | 2,000 | 787 → 743 |
| Open Markets | 1,920 | 789 → 748 |
| Back to HUD | 1,760 | 691 → 703 |
| Next page | 1,760 | 664 → 695 |
| Previous page | 2,000 | 570 → 578 |
| New chat | 1,600 | 610 → 616 |
| Refresh | 1,600 | 696 → 658 |
| Select two | 1,760 | 520 → 523 |

To repeat the HTTP comparison, generate the command clips, configure the local Whisper binaries and model as usual, and run the benchmark from the repo root. `--numbered` runs the ten numbered-selection clips only.

```powershell
pwsh -NoProfile -File scripts/wake-word-samples.ps1 -Commands
node scripts/benchmark-wake-word-round2.mjs
```

### Round 3 latency

Run `node scripts/benchmark-wake-word-round2.mjs --captions` with the same generated fixtures and voice setup. This mode replays the command capture in real time through the private HTTP routes. It compares beta 1.0.321 with the caption build at the same 160 ms packet size, using six clips each of **Refresh**, **Open Coding** and **Open AI Chat**. Both builds matched 18/18 clips. The timing after capture measures the wait for text, including any part of the interim transcription still running.

| Stage, median milliseconds | 1.0.321 | Round 3 |
| --- | ---: | ---: |
| Listening lease setup | 1.0 | 0.8 |
| Wake after the phrase ends | 24.7 | 25.1 |
| Command capture | 1,760 | 1,760 |
| Silence after speech before capture closes | 564 | 564 |
| Wait for text after capture closes | 468 | 303 |
| Command matching | 0.1 | 0.1 |

In the official G2 simulator, a live **page nine** caption appeared over the numbered Coding rows with no page rebuild. The final **Page 9000** command produced one destination rebuild and the caption confirmed **Page 5 (last page)**. Both captures were sent to Telegram. Both builds completed a separate 34-command replay with an 800 ms fixture delay for list loads. In back-to-back commands, the native numbering cue took about 5–6 ms before and 13–14 ms with captions. Numbering on the HUD took 29 and 50 ms. Transcript to destination took about 3–5 ms for cached HUD transitions and 818–823 ms for delayed Coding list turns in both builds. Physical G2 timing and battery measurements remain open.

## Battery log during normal use

Turn on **Battery log** under **Settings → Hey Jarvis**. HUD Desk saves readings in its on-phone WebView storage for 14 days. It records UTC time, glasses battery, charging and in-case status when the host reports them, phone battery where supported, and whether HUD Desk is in front on the glasses, Jarvis is enabled or listening, the phone app is visible and the glasses are worn. Turning the switch off stops new readings. Demo mode has its own log.

The log records state changes and aims for a reading every five minutes while the WebView can run. It uses the reader's existing timer when available and a five-minute timer on other screens. It reuses glasses status events when they supply a recent reading and otherwise asks the SDK for device info. A host that suspends the WebView or stops delivering battery readings can leave gaps.

Open **Settings → Help → Advanced → Diagnostics** to compare rates for Hey Jarvis listening, HUD Desk in front with Jarvis off or paused, and HUD Desk out of the foreground. Each rate is percentage points of glasses battery lost per hour. The calculation sums the observed loss and measured time within each category, using only stretches of at least 20 minutes in the same state. It excludes charging and in-case periods, breaks at gaps or restarts, and discards a stretch before a measured rise in battery level. Charging and other unavailable status fields remain unknown. If the host omits charging status, an unobserved charge can still affect the estimate.

Rates use whole percentage readings. A rate is marked low confidence when it covers less than two hours or its segment endpoints could add more than about one percentage point per hour of rounding uncertainty. Normal use varies by display activity and other conditions, so the comparison is observational. **Copy battery summary** puts only aggregate rates, hours, and explanatory text on the clipboard.

## Battery test on glasses and phone

1. With the glasses worn and HUD Desk in the foreground, turn Hey Jarvis off. Open **Settings → Hey Jarvis → Wake-word battery test** and select **Start battery test**. Keep the glasses and phone unplugged and use the same display brightness throughout both runs.
2. Run for at least 30 minutes, then stop. The log records UTC timestamps and battery levels at start, every five minutes and at stop. The summary reports each device's battery percentage points lost per hour from its first and last readable samples. A dash denotes insufficient readings.
3. Turn Hey Jarvis on and wait for **Listening**. Repeat for the same duration and keep HUD Desk and both screens in comparable conditions. Leave the phone page open to keep both runs and copy the summaries and log.

The harness marks interruptions when the requested listening condition changes. Use uninterrupted runs for comparison. The simulator cannot supply the physical G2 and phone drain figures.
