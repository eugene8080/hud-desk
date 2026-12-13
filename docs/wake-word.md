# Hey Jarvis wake-word prototype

Updated: 2026-12-13 UTC

The **Hey Jarvis wake word** switch is off by default in **Settings → HUD home**. With the switch on, a configured direct PC bridge and the glasses in use, the phone and HUD home display **Listening**. Say **Hey Jarvis**, wait for **Say a command**, then speak one command in English. The app captures up to four seconds after detection and uses the bridge's selected transcription path. An unmatched transcript shows **Not a command**.

| Navigation | Actions on the current view |
| --- | --- |
| Open Coding, Open Email, Open Messaging, Open Reader, Open AI Chat, Open Markets, Back to HUD | Next page, Previous page, New chat, Refresh |

New chat opens a new AI Chat with the configured default. Paging and refresh use the existing page controls where available. Commands can tolerate one small spelling error in a longer word. The app matches the whole phrase and accepts no dictated messages or arbitrary actions as wake commands.

## Licence and runtime

OpenWakeWord's implementation is Apache-2.0. The upstream project licenses its bundled pretrained models, including **Hey Jarvis**, under **CC BY-NC-SA 4.0**. Keep the three ONNX assets in a local folder for non-commercial evaluation. They are outside Git, the `.ehpk` and the hosted plan. A paid tier needs commercially licensed model weights or separate permission. [Upstream licence statement](https://github.com/dscripka/openWakeWord#license) · [Hey Jarvis model card](https://github.com/dscripka/openWakeWord/blob/main/docs/models/hey_jarvis.md) · [HUD Desk Cloud plan](cloud-plan.md)

| Placement | Package and CPU | Requirements |
| --- | --- | --- |
| **PC bridge, implemented** | Adds 6,619 bytes to the packaged phone UI. Python runs ONNX inference with one CPU thread on the PC. | Direct private bridge pairing. The phone streams mono 16 kHz PCM at 32 kB/s before HTTP/TLS overhead. |
| Phone WebView using ONNX Runtime Web | The stock 1.23.2 SIMD WASM binary is 11.91 MB raw and 3.11 MB gzip-compressed, plus about 70 kB raw for the WASM JavaScript and glue. Phone CPU and Android WebView compatibility require measurement. | Wake detection could work without a PC. Command transcription would also need a phone-side engine. Model assets would still need separate setup. |

The installed CLI accepted the 1.05 MB candidate package. Even Hub's published CLI upload limit is 100 MB. Both runtime placements fit on size alone. The bridge keeps inference off the phone and lets this prototype reuse the existing transcription route. The phone still keeps the glasses audio stream and the private network connection active, so the PC CPU figure cannot predict battery drain. [Even Hub upload validation](https://hub.evenrealities.com/docs/cli/scripting) · [Even G2 microphone format](https://hub.evenrealities.com/docs/enterprise/evenhub#microphone-audio) · [ONNX Runtime Web deployment](https://onnxruntime.ai/docs/tutorials/web/deploy.html) · [Pinned WASM assets](https://unpkg.com/onnxruntime-web@1.23.2/dist/?meta)

While listening, the phone sends short PCM packets to the paired PC's authenticated, private wake-word endpoint. The worker keeps a short rolling audio context in memory. It stops scoring at a wake and discards that context. The following command PCM goes to ordinary transcription, which may use a cloud speech engine if the bridge is configured for one. A hold or active dictation has microphone priority. Listening also pauses on a reported not-worn, in-case or disconnected state, or when the glasses page or phone WebView leaves the foreground. A bridge lease expires after eight seconds with no packets.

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

The benchmark counts at most one wake per four-second capture window and resets the detector after it. The official G2 simulator used invented sessions and a fixture detection and transcript. It displayed **Listening**, displayed **Say a command**, and opened Coding for “Open Coding.” The screenshots were sent to Telegram. The detector itself was measured with the actual ONNX models.

## Battery test on glasses and phone

1. With the glasses worn and HUD Desk in the foreground, turn Hey Jarvis off. Open **Diagnostics → Wake-word battery test** in the phone Settings and select **Start battery test**. Keep the glasses and phone unplugged and use the same display brightness throughout both runs.
2. Run for at least 30 minutes, then stop. The log records UTC timestamps and battery levels at start, every five minutes and at stop. The summary reports each device's battery percentage points lost per hour from its first and last readable samples. A dash denotes insufficient readings.
3. Turn Hey Jarvis on and wait for **Listening**. Repeat for the same duration and keep HUD Desk and both screens in comparable conditions. Leave the phone page open to keep both runs and copy the summaries and log.

The harness marks interruptions when the requested listening condition changes. Use uninterrupted runs for comparison. The simulator cannot supply the physical G2 and phone drain figures.
