# Wake word: Krakora

Updated: 2026-12-19 UTC

The wake phrase is **Krakora** and the assistant's name is **Krakora** (Eugene, 2026-12-19: "just Krakora works best";
the name was chosen 2026-12-18 over Huddy, Huckleberry, Hudson and Hudini for false-wake risk, first as "Okay Krakora",
which wakes Gemini on Android phones, see [Phone assistant collisions](#phone-assistant-collisions)). "Okay Krakora" still
wakes the built-in model and still works in front of a command. Until 2026-12-18 the phrase was **Hey Jarvis**,
run on openWakeWord's pretrained hey_jarvis model. That model is CC BY-NC-SA 4.0 (non-commercial; HUD Desk+ is paid) and
JARVIS is a third-party trademark for voice-assistant software, so HUD Desk no longer ships, downloads or loads it. The
built-in model is our own (see [Krakora model](#krakora-model)).

## The name is one setting

**Settings → Voice → Assistant name** sets the name shown on the glasses and in the phone app (default **Krakora**, at
most 12 characters). The wake phrase is the phrase of the model in use: **Krakora** for the built-in model, or the
phrase entered with a custom model. Every user-visible string takes them from this one place
(`app/src/assistant-name.ts`; the dictionaries write `{name}` and `{phrase}`, filled by `i18n.t()`): the popup heading
(`KRAKORA · Say a command`), the standby label on every screen, Settings, the `?` voice page heading, answer pages
(`KRAKORA · Usage`) and the diagnostics.

Where a slot is too narrow for the name, the NAME is shortened with `…` and the other words stay whole
(`Maximili… standby`): a monospace font counts characters, a proportional font (Blex and larger) measures pixels
(`fitWithName`). The fixed slots are sized for the default name in every language (the native text-page slot is 160 px
since 2026-12-18; `Krakora en espera` is 157 px), so they never move when the name changes. `tests/ui-guards.mjs`
checks a 12-character name in the largest pixel font, Blex and native.

The spoken grammar follows the setting: the wake words in front of a command are the phrase, its last word, the display
name, a lead word (okay, ok, hey, hi, oh, yo, a) and the Whisper mishearings of Krakora (`KRAKORA_MISHEARINGS`:
cracora, crocora, croquora, krakow a, okay cora and others). For migration, "Hey Jarvis" in front of a command is still
removed from the transcript; no model listens for it.

Internal identifiers keep the old name: file names (`jarvis-display.ts`, `jarvis-panel.ts`, `jarvis-answers.ts`,
`jarvis-ask-ai.ts`, `boot-jarvis.ts`), CSS classes, container names (`jarvis-caption`, `jarvis-pop`), the dictionary
keys (`jarvis*`, `voiceJarvisRows`), the HUD style option `_jarvisLook` and the "Jarvis iris" animation id. Saved
settings keep their keys (`wake-word-enabled`, `wake-idle-anim`, ...), so they keep working.

### Custom wake-word model (advanced)

**Settings → Voice → Advanced: custom wake-word model** is for power users who trained their own openWakeWord model:
the full path of its `.onnx` on the PC that runs the bridge, the spoken phrase (shown in the labels) and a threshold
(0.30 to 0.99, default 0.50). The phone sends the path with each listening lease's `start`
(`/api/wake-word?...&model=<path>&threshold=<t>`, `capabilities.wakeModel`). The bridge accepts only an absolute path
to an existing `.onnx` file of at most 50 MB, and loads it as the classifier after the shared melspectrogram and
embedding models; it reads the classifier's input name and window from the file. An empty path returns to the built-in
model. HUD Desk ships no other model.

## Behaviour
Updated: 2026-12-15 UTC

The **wake word** switch is off by default in **Settings → Voice**. The card shows the listening status, command examples, Understanding setting and battery test. With the switch on, a directly paired PC bridge and the glasses in use, the glasses show a steady **Krakora** indicator in a fixed home on every screen and the phone displays **Listening**. Say **Okay Krakora**. Numbers appear beside the available targets and the Krakora home displays words as they are recognised. Say **Select four**, **Number four**, or **Four** to activate target 4. When transcription hears an ambiguous word such as **end**, the glasses can ask for confirmation if the corresponding number is visible.

The Settings status shows the reason in red when listening pauses. It distinguishes the glasses showing another screen, the Even app being hidden on the phone, the HUD Desk page being hidden, and HUD Desk closing on the glasses. A disconnected or reconnecting pair of glasses, dictation, and a confirmed not-worn reading can also pause listening. The app trusts a negative wear reading after the sensor has reported that the glasses were worn. When the SDK omits the wear reading on reconnect, the app clears the earlier reading and uses the current connection state.

An Even `FOREGROUND_EXIT` pauses listening. If the host omits the matching `FOREGROUND_ENTER`, the next glasses gesture, glasses audio packet, or accepted page rebuild or text upgrade sent after the departure restores the glasses foreground state. A HUD double-click requests the firmware's exit confirmation. Krakora pauses if the glasses report a departure and can recover on the next input if the page remains open. `SYSTEM_EXIT` and `ABNORMAL_EXIT` stop listening for the closed page even if delayed input or page acknowledgements arrive. Phone visibility and the WebView's `pagehide` and `pageshow` signals also gate listening. A visible transition after the phone unlocks can restore the page when the WebView omits `pageshow`. Even Hub SDK 0.0.16 exposes connection, wear and battery status, with no field identifying which app is on screen. Diagnostics records the state and cause of each foreground change using fixed labels.

The foreground simulator check uses `ORCA_GLASS_WAKE_FOREGROUND=1` with `scripts/check-wake-word-simulator.mjs` and the isolated wake-word fixture. It sends lifecycle signals to the SDK and uses simulator touchpad input to confirm recovery. The fixture keeps the HUD mounted when the app requests the mode-1 confirmation to model a user declining it.

| Navigation | Actions on the current view |
| --- | --- |
| Coding, Email, Messaging, Open Reader, AI Chat, Markets, Go home (or Back to HUD), Back, Next module, Previous module, Open menu, Recent, Voice commands | Next, Previous, New chat, Refresh page, Number N, Select N or N, Page N, N percent, Archive mail and Star this mail (an open mail), Stop listening |

The glasses' **?** page lists every command on its second page, generated from the same table as the matcher (**Commands** opens it). The 2026-12-15 additions, the short-versus-longer phrase measurement (why "go home" and "stop listening" are shown) and the keyboard-to-voice review are in [voice-commands.md](voice-commands.md).

New chat opens a new AI Chat with the configured default. Say **AI Chat** for that module and **Messaging** for messages. Earlier forms such as **Open Coding** and **Next page** still work. Commands can tolerate one small spelling error in a longer word. When the whole-phrase match misses, Understanding can select from the commands valid on that screen. See [voice-commands.md](voice-commands.md) for its confirmation policy, the AI Chat fallback setting and voice stock lookup.

**Page 165** jumps directly to that numbered page in a reply, thread, document, Markets view or paged list. Say digits or a number such as **one hundred sixty-five**, through 9,999. Reader uses physical PDF pages when available and rendered pages otherwise. A request beyond the end goes to the last page and shows its number. **85 percent** or **85%** jumps to the corresponding text position in a structured Reader document.

After a successful command, Krakora keeps accepting commands for eight seconds by default. The Krakora home shows the time left beside the numbered targets. For example, say **Okay Krakora, next**, then say **next** again. Each successful command resets the timer. During the follow-up window, unrecognised nearby speech does not flash **Not a command** and does not clear or repaint the numbered targets; the Krakora home briefly shows a subtle **…** and keeps the remaining time on the original timer. Say **stop**, **done** or **thanks**, double-click, or open dictation to close the window. Set **Follow-up window** to **Off**, **5 s**, **8 s**, or **15 s** under **Settings → Voice**. The phone and PC bridge both need follow-up support.

Numbers follow the visible rows, including the individual Reader tabs, the in-app Action Menu and HUD rail. Reader actions such as a chat's image and link are available from the action line when that page offers them. The firmware owns the long-press menu. Open the equivalent in-app Action Menu with `Ctrl+,` or a phone-preview hold on a page with a menu. Native app lists patch their text and pixel pages patch their tiles, so the phone preview follows the numbered page. A firmware-rendered plain list already on screen when Krakora is enabled uses the app's compact text layout on its first wake. Double-click clears the numbers.

Every glasses screen gives Krakora one fixed home so listening, live transcripts, confirmations and errors update in place without floating boxes or shifting page content:

- **Module lists, Reader paper headline lists, Action Menu and pickers (Native and pixel fonts):** the Row 0 middle slot, temporarily replacing the centred app title while Krakora is on while keeping the left action and right count or Demo status intact. The module strip takes the full row, so Krakora stays hidden while the strip is open and the selected module loads. Listening continues. A wake closes the strip before showing the caption and numbered targets.
- **Text pages (Reader documents, Coding replies, Email and Messaging threads, AI Chat answers in Native and pixel fonts) and Markets detail:** the bottom status bar to the left of `Pg X/Y`, leaving body text and charts untouched.
- **HUD Home:** a style-matched instrument panel for each of the seven HUD styles (`Vector Ledger`, `Capital Maven`, `Archival Index`, `Smoked Optics`, `Phosphor Strata`, `Veil Meridian`, `Prism Chassis`) confined to the top panel tiles (`fine-0` and `fine-1`), outside the `keepClear` band, outline-only in Night mode, and keeping fixed outer bounds across Text size `Normal`, `Large` and `Larger`.

After an initial wake, the home shows what Krakora heard and the matched command, or **Not a command** for 1.5 seconds without repainting anything outside the home.

## Licence and runtime

openWakeWord's code is Apache-2.0. Its shared feature models are the melspectrogram (a conversion of the torchaudio
transform) and Google's `speech_embedding` (Apache-2.0, re-implemented by openWakeWord); the bridge downloads both into
the ignored `.local/wake-word/` folder and checks their SHA-256. The pretrained wake-word models that openWakeWord bundles
(alexa, hey_jarvis, ...) are CC BY-NC-SA 4.0 because of their training data; HUD Desk uses none of them.

The wake-phrase classifier is `bridge/models/krakora.onnx` (tracked; see the model section for its licence and
size). `bridge/wake-word.py` runs the three models with ONNX Runtime on one CPU thread; `bridge/wake-word.mjs` starts it
per listening lease with `--classifier` and `--threshold`.

| Placement | Package and CPU | Requirements |
| --- | --- | --- |
| **PC bridge, implemented** | Adds 6,619 bytes to the packaged phone UI. Python runs ONNX inference with one CPU thread on the PC. | Direct private bridge pairing. The phone streams mono 16 kHz PCM at 32 kB/s before HTTP/TLS overhead. |
| Phone WebView using ONNX Runtime Web | The stock 1.23.2 SIMD WASM binary is 11.91 MB raw and 3.11 MB gzip-compressed, plus about 70 kB raw for the WASM JavaScript and glue. Phone CPU and Android WebView compatibility require measurement. | Wake detection could work without a PC. Command transcription would also need a phone-side engine. Model assets would still need separate setup. |

The installed CLI accepted the 1.05 MB candidate package. Even Hub's published CLI upload limit is 100 MB. Both runtime placements fit on size alone. The bridge keeps inference off the phone and lets this prototype reuse the existing transcription route. The phone still keeps the glasses audio stream and the private network connection active, so the PC CPU figure cannot predict battery drain. [Even Hub upload validation](https://hub.evenrealities.com/docs/cli/scripting) · [Even G2 microphone format](https://hub.evenrealities.com/docs/enterprise/evenhub#microphone-audio) · [ONNX Runtime Web deployment](https://onnxruntime.ai/docs/tutorials/web/deploy.html) · [Pinned WASM assets](https://unpkg.com/onnxruntime-web@1.23.2/dist/?meta)

While listening, the phone sends 16 kHz mono PCM packets to the paired PC's authenticated, private wake-word endpoint. The detector resets its audio context for each lease and can reuse the loaded ONNX models. After a wake, the bridge checks 20 ms energy frames for speech and returns an endpoint after 480 ms of quiet. It offers a transcription snapshot after 240 ms of quiet. The app also sends snapshots during longer commands and uses the same transcription path as dictation. If a snapshot contains the final audio, it reuses the transcript. The four-second capture cap still applies. The bridge warms local Whisper on first listen. Cloud transcription uses the configured provider. A hold or active dictation has microphone priority. Listening also pauses on a reported not-worn, in-case or disconnected state, or when the glasses page or phone WebView leaves the foreground. The app waits for the previous detector stop acknowledgement before taking a new lease. When listening receives no PCM for three seconds, it logs the interruption and cycles the microphone. The app also tries one reopen after 700 ms without PCM after the numbers appear. A bridge lease expires after eight seconds without packets.

The bridge logs a numbered `start`, `wake` and `stop` event as each happens. A stop includes its reason, such as an explicit stop, an idle timeout or a detector failure. The event records contain only the process-local session number, event type and lifecycle details.

A follow-up window keeps the microphone and detector lease open. The bridge checks incoming audio for speech and passes only the speech segment with a short leading and trailing margin to the transcription engine. Ten consecutive page turns in the official simulator made ten transcription requests, with one initial wake. A paced replay using the real bridge and local CPU Whisper matched ten of ten spoken page turns with ten transcription requests, one continuous microphone lease, and zero requests during two seconds of waiting silence. Physical battery measurements remain open.

## Set up the PC

1. Use a Windows Python environment with NumPy and CPU ONNX Runtime (the bridge runs `python` on its PATH; measured with
   Python 3.14.10, NumPy 2.5.1, ONNX Runtime 1.31.0). `HUD_DESK_WAKE_WORD_PYTHON` names another interpreter.
2. Put the two shared feature models in the ignored `.local/wake-word/` folder of the checkout that runs the bridge
   (`HUD_DESK_WAKE_WORD_MODELS` names another folder). The bridge checks their size and SHA-256:

| Asset | SHA-256 |
| --- | --- |
| [melspectrogram.onnx](https://github.com/dscripka/openWakeWord/releases/download/v0.5.1/melspectrogram.onnx) | `ba2b0e0f8b7b875369a2c89cb13360ff53bac436f2895cced9f479fa65eb176f` |
| [embedding_model.onnx](https://github.com/dscripka/openWakeWord/releases/download/v0.5.1/embedding_model.onnx) | `70d164290c1d095d1d4ee149bc5e00543250a7316b59f31d056cff7bd3075c1f` |

3. The classifier comes with the repo (`bridge/models/krakora.onnx`). A `hey_jarvis_v0.1.onnx` left in
   `.local/wake-word/` from the prototype is no longer read; delete it.
4. Start the bridge as usual, connect the phone directly to an allowed bridge host and turn on **Settings → Voice →
   wake word**. **Listening** means the detector and the glasses microphone are ready.

## Test on the glasses

`npm run wake:test` (scripts/wake-word-test.mjs) is the real-microphone test. Run it yourself from the checkout that
runs the bridge, with the glasses on, HUD Desk in front and **Listening** shown. It reads only
`.local/custom-output.log` and sends nothing to the bridge, the phone or the glasses; an agent never runs it.

It follows the detector in the bridge log: a wake opens a command capture of up to about 5 s, then the app stops and
restarts the detector session, and a phrase said in that gap is heard as a command, not a wake. So each take waits
until the detector listens again (`[wake-word] start session=`, or still listening since the last start) plus `--settle`
(default 1,000 ms), then prints **SAY IT NOW**. A take is a hit when a `wake` line appears within `--window` (default
5,000 ms) of the cue; a take that finds no listening detector within `--wait` (30 s) is skipped, not a miss. The summary
counts detector sessions that started cold (`warm=false`). `--cue "<command>"` also runs a command at each cue with the
cue text as its last argument (for example a phone notifier); `--quiet 300` adds five minutes of normal talk without the
phrase and counts false wakes. `tests/wake-test-script.test.mjs` drives the pacing with a synthetic log.

G2 runs with the round-1 model (Eugene, 2026-12-19, the first version of the script):
- `--window 9000 --rest 1000`: 13 of 20 hits; six of the seven misses came right after a hit, inside the command
  capture or the detector restart. That is the pacing bug the version above fixes.
- `--window 9000 --rest 6000`: **19 of 20 hits (95%)**; the one miss was a take he did not say.

## Phone assistant collisions

"Okay Krakora" and "Hey Krakora" open Gemini on Eugene's Android phone (2026-12-19): the phone's own microphone hears
"Okay/Hey" followed by a word starting with K as close enough to "Okay Google" / "Hey Google". Glasses worn with a
phone nearby hear both. Avoid a phrase that opens with "Okay" or "Hey" followed by a K-initial word. He tested "What's
up Krakora", "Yo Krakora", "Hiya Krakora" and "Krakora Krakora" against his phone and chose **"Krakora"** alone
(2026-12-19: "just Krakora works best"; no Gemini trigger).

The phrase is one parameter: `DEFAULT_WAKE_PHRASE` in `app/src/assistant-name.ts` (labels, Settings placeholders,
`npm run wake:test`'s default prompt) and `--phrase` in the training script, which builds the positives (the word
"krakora" in its kra-KOR-a phoneme forms, other words from espeak and `LEAD_FORMS`) and the negatives from the phrase's
own parts (each shorter run of its words, so "krakora" alone is a negative for "Krakora Krakora"; the lead words with
sound-alike names; the lead words in everyday speech; other assistants' phrases). A new phrase is: set
`DEFAULT_WAKE_PHRASE`, run `wake-word-train.py --phrase "<phrase>" generate`, `features`, `train`, measure, copy the
model over `bridge/models/krakora.onnx` (or rename it with `BUILTIN_CLASSIFIER` in bridge/wake-word.mjs) and set
`BUILTIN_THRESHOLD`.

## Krakora model

Trained 2026-12-19 on the bridge PC (RTX 5090, CUDA build of PyTorch) with openWakeWord 0.6.0's Apache-2.0 training
code (`openwakeword.train.Model.auto_train`, `openwakeword.data.augment_clips`), driven by
`scripts/wake-word-train.py` (stages: prepare, generate, features, negatives, train; Windows, no TensorFlow). The
measurement is `scripts/wake-word-measure.py`, which streams audio through the bridge's own `bridge/wake-word.py`
Detector. Everything else (datasets, clips, features, the training venv) stays in the ignored
`.local/wake-word/training/` of the main checkout.

**Positives.** 25,000 training and 3,000 held-out clips of "okay krakora" from the Piper LibriTTS-R generator
(`en_US-libritts_r-medium.pt`, 904 speakers, two speakers mixed per clip at random, five speeds), resampled to 16 kHz.
Eugene says kra-KOR-a; espeak reads the spelling as KRAK-ora, so 16 of the 20 forms are IPA phoneme strings with the
stress on the second syllable (`kɹəkˈɔːɹə`, `kɹɑːkˈɔːɹə`, `kɹəkˈoʊɹə`, `kɹʌkˈɔːɹə`) after "okay", "OK", "əkˈeɪ" and
"'kay"; four are spellings. Whisper hears the clips as "Okay, crocora", "Okay, Kruev-Kora", "of Kay Krakora".

**Negatives.** 25,000 training and 3,000 held-out clips of 67 sound-alike and everyday "okay ..." phrases ("okay cora",
"okay corolla", "okay cracker", "okay krakow", "okay aurora", "okay pandora", "okay google", "okay so", ...; the list is
`ADVERSARIAL` in the script). Background speech: LibriSpeech train-clean-100 and train-other-500 (about 600 h), cut
into 2 s windows. Background noise and music: MUSAN. Every positive and negative clip is augmented (openWakeWord's
default mix: EQ, distortion, pitch, band-stop, coloured noise, MUSAN or LibriSpeech background at random SNR, and an
OpenSLR 28 simulated room response for half of them). openWakeWord's own 2,000 h ACAV100M negative features are NOT
used: their source audio has unknown licences, which is why its pretrained models are non-commercial.

**Model-selection set.** LibriSpeech test-clean (4.85 h of 2 s-or-longer files, held out from training) as a continuous feature stream gives
the false wakes per hour that openWakeWord's auto-training uses to pick checkpoints. The three measurement sets below
are never used in training or selection.

| Data | Source | Size | Licence | Use |
| --- | --- | ---: | --- | --- |
| Piper sample generator, en_US-libritts_r-medium.pt | github.com/rhasspy/piper-sample-generator v2.0.0 | 204 MB | MIT code; voices from LibriTTS-R (CC BY 4.0) | Synthetic positives and negatives |
| OpenSLR 28 RIRS_NOISES (simulated rooms only) | openslr.org/resources/28 (elda mirror) | 1.31 GB | Apache-2.0 | Reverb augmentation |
| MUSAN | openslr.org/resources/17; the identical file from huggingface.co/datasets/huseinzol05/musan-mirror (same size, its first ranges compared byte for byte with openslr.org's) | 11.09 GB | CC BY 4.0 | Background noise and music, negatives |
| LibriSpeech train-clean-100, train-other-500, test-clean | openslr.org/resources/12 (magicdatatech mirror) | 6.39 + 30.59 + 0.35 GB | CC BY 4.0 | Negatives; test-clean for model selection |
| openWakeWord validation features | huggingface.co/datasets/davidscripka/openwakeword_features | 185 MB | as on its card | Measurement only (held-out negatives, about 10.7 h) |
| AMI Meeting Corpus, headset mix, test meetings | huggingface.co/datasets/diarizers-community/ami (ihm/test-00000-of-00003) | 295 MB | CC BY 4.0 | Measurement only (real conversation, 6 meetings) |

Attribution (CC BY 4.0): LibriTTS-R (Koizumi et al., 2023, Google); LibriSpeech (Panayotov, Chen, Povey, Khudanpur,
2015); MUSAN (Snyder, Chen, Povey, 2015); AMI Meeting Corpus (Carletta et al., 2005, University of Edinburgh and the
AMI Consortium). OpenSLR 28 (Ko, Peddinti, Povey, Seltzer, Khudanpur, 2017) is Apache-2.0. The trained weights contain
no audio from these sets; the attributions are given because the model was trained on them.

### Round 2: FSD50K and the phrase "Krakora" (2026-12-19; not shipped)

Eugene chose option (a) on 2026-12-19: FSD50K, CC0 and CC BY clips only. Source: Zenodo record 4060432 (Fonseca,
Favory, Pons, Font, Serra, "FSD50K: an Open Dataset of Human-Labeled Sound Events", 2020), 11 files, 24.4 GB, every
file checked against Zenodo's MD5, downloaded through EYWFS. Licences per clip (metadata `*_clips_info_FSD50K.json`):

| Licence | Clips | Used |
| --- | ---: | --- |
| CC BY 3.0 | 23,506 | yes |
| CC0 1.0 | 19,873 | yes |
| CC BY-NC 3.0 | 6,041 | no (non-commercial) |
| Sampling+ 1.0 | 1,777 | no |
| **Total** | **51,197** | **43,379 kept (90.0 h)** |

The kept clips become 152,813 two-second negative windows (`negative_fsd50k`; clips shorter than 2 s are centred in
silence) and, from 3 s up, augmentation backgrounds. CC BY attribution: the FSD50K dataset as above, and each CC BY
clip's Freesound uploader; `scripts/wake-word-train.py prepare` writes the list (clip id, licence, uploader, Freesound
URL) to `<training folder>/data/fsd50k/attribution.tsv`, to be committed next to a model trained on it. No such model
ships (below), so the list is not in the repo.

Two round-2 models, measured exactly as round 1 below (bridge Detector; held-out openWakeWord set 10.7 h; AMI meetings
3.06 h; 1,000 held-out synthetic clips of "krakora" alone and 1,000 of "okay krakora", clean and with MUSAN noise):
- **r2 krakora** (`--phrase krakora`): positives "krakora" alone (kra-KOR-a forms, said alone, as a question, before a
  pause), negatives round 1's plus the phrase's sound-alikes and FSD50K, FSD50K backgrounds.
- **r2 okay+FSD50K** (`--variant okay2`): round 1's phrases and clips, with FSD50K added to negatives and backgrounds.

| Model | Thr | Held-out FP/h | AMI FP/h | "krakora" clean / noisy | "okay krakora" clean / noisy |
| --- | ---: | ---: | ---: | ---: | ---: |
| **r1 (shipped)** | **0.995** | **3.37** | **0.33** | **97.0% / 90.2%** | **99.5% / 98.7%** |
| r1 | 0.98 | 4.96 | 0.65 | 98.1% / 92.9% | 99.6% / 99.1% |
| r1 | 0.90 | 8.23 | 1.63 | 98.4% / 94.7% | 99.8% / 99.1% |
| r1 | 0.80 | 9.91 | 1.96 | 98.6% / 95.2% | 99.8% / 99.1% |
| r2 krakora | 0.995 | 5.70 | 1.31 | 99.7% / 99.4% | 42.9% / 46.4% |
| r2 krakora | 0.95 | 9.54 | 1.96 | 100% / 99.8% | 56.2% / 58.9% |
| r2 okay+FSD50K | 0.995 | 5.14 | 0.65 | 87.7% / 89.6% | 99.8% / 98.9% |
| r2 okay+FSD50K | 0.95 | 9.44 | 0.65 | 92.3% / 92.2% | 99.9% / 99.4% |

Decision (rule from the coordinator, 2026-12-19: ship round 2 only if its false wakes stay at or below round 1's at a
recall of at least 95%): **round 1 stays.** Both round-2 models wake more often on both negative sets at every matched
threshold. The "krakora"-only model also stops waking for most "okay krakora" (43 to 69%), because it learned to want a
pause before the name. FSD50K did not lower held-out false wakes in either form; differences of this size between single
training runs were also seen in round 1 (5.89 vs 3.37 for two settings), so the data alone is not the lever; more runs
or a different negative mix would be the next step, not a reason to ship.

**Threshold for "Krakora" with the round-1 model: 0.995 (unchanged).** It gives the fewest false wakes (3.37/h held-out,
0.33/h in meetings); synthetic "krakora" alone reaches 97.0% clean and 90.2% noisy (95% noisy needs 0.80, at three times
the false wakes). Eugene's G2 run with this model reached 19/20; his `npm run wake:test` saying "Krakora" alone is the
check that can move `BUILTIN_THRESHOLD`.

### Measurement (2026-12-19 UTC)

`scripts/wake-word-measure.py` on the bridge's Detector, one wake counted per 4 s (the bridge's command window).
Held-out set: openWakeWord's validation features (10.7 h of speech, noise and music). Conversation: AMI headset-mix
test meetings (6 meetings, 3.06 h). Recall: 1,000 held-out synthetic clips per model, clean and with MUSAN noise at 5 to
15 dB SNR. The hey_jarvis row measures the old model on the same audio with 1,000 held-out "hey jarvis" clips from the
same generator (the model file stayed local; it is not shipped).

| Model | Threshold | Held-out FP/h | AMI FP/h | Recall clean | Recall noisy | Size |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **okay (shipped)** | **0.995** | **3.37** | **0.33** | **99.5%** | **98.7%** | 205,409 B |
| okay | 0.95 | 5.98 | 1.31 | 99.7% | 99.1% | |
| okay | 0.50 | 13.09 | 2.94 | 99.9% | 99.4% | |
| okay+hey (comparison) | 0.995 | 4.58 | 0.33 | 99.5% | 98.6% | 205,409 B |
| okay+hey (comparison) | 0.95 | 10.38 | 1.96 | 99.9% | 99.2% | |
| okay, negative weight 5,000, 100k steps | 0.995 | 5.89 | 0.00 | 99.9% | 99.2% | 205,409 B |
| okay, as above, hidden layer 64 | 0.995 | 7.57 | 0.98 | 99.9% | 99.2% | 415,203 B |
| hey_jarvis (old, not shipped) | 0.95 | 0.28 | 0.00 | 95.3% | 90.4% | 1,271,370 B |
| hey_jarvis (old, not shipped) | 0.50 | 0.47 | 0.00 | 98.5% | 96.5% | |

CPU: 8.7 to 10.8 ms per audio second for every model (one thread, Ryzen 9 9950X3D), as before.

Decisions and what they rest on:
- **Shipped: `okay` at 0.995.** Over the 13.8 h of both negative sets it has the fewest false wakes of our models
  (about 37, against about 63 for the heavier-weighted one). Its scores saturate near 1.0 on the phrase, so the high
  threshold costs little synthetic recall; real-voice recall is not measured yet.
- **"Hey Krakora" is not added.** The okay+hey model's false wakes are about 36% higher at 0.995 and 74% higher at 0.95
  for no recall gain on "okay krakora".
- **The gap to hey_jarvis is the negative data**, not the training settings: a heavier negative weight and a larger
  layer did not lower held-out false wakes. hey_jarvis was trained on about 2,000 h of varied web audio (ACAV100M,
  non-commercial); ours on about 800 h, most of it read speech. On real conversation (AMI) the two are close; on music
  and varied audio ours wakes about ten times more often. More licence-clean variety (FSD50K CC0/CC BY clips, Free
  Music Archive CC BY/CC0 tracks, People's Speech CC BY) is the next lever; each needs Eugene's approval as a download.
- Synthetic recall says nothing about Eugene's voice through the G2 microphone: `npm run wake:test` is the check, and
  the threshold (`BUILTIN_THRESHOLD`) may move with it.

Reproduce from the repo root with the training venv (folders as in the script's help):

```powershell
$t = '<main checkout>\.local\wake-word\training'
& "$t\venv\Scripts\python.exe" scripts/wake-word-train.py --root $t all --variant okay
& "$t\venv\Scripts\python.exe" scripts/wake-word-measure.py --root $t --features .local/wake-word `
  --model okay="$t\models\okay.onnx" --positives okay="$t\clips\okay\positive_test"
```


## Hey Jarvis prototype measurements (history, 2026-12-01 to 2026-12-16)

These measured the old hey_jarvis model and the bridge pipeline before 2026-12-18. The pipeline figures (latency, CPU,
lease handling) still describe the bridge; the detection figures describe a model HUD Desk no longer uses.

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

Turn on **Battery log** under **Settings → Voice**. HUD Desk saves readings in its on-phone WebView storage for 14 days. It records UTC time, glasses battery, charging and in-case status when the host reports them, phone battery where supported, and whether HUD Desk is in front on the glasses, the wake word is enabled or listening, the phone app is visible and the glasses are worn. Turning the switch off stops new readings. Demo mode has its own log.

The log records state changes and aims for a reading every five minutes while the WebView can run. It uses the reader's existing timer when available and a five-minute timer on other screens. It reuses glasses status events when they supply a recent reading and otherwise asks the SDK for device info. A host that suspends the WebView or stops delivering battery readings can leave gaps.

Open **Settings → Help → Advanced → Diagnostics** to compare rates for wake-word listening, HUD Desk in front with the wake word off or paused, and HUD Desk out of the foreground. Each rate is percentage points of glasses battery lost per hour. The calculation sums the observed loss and measured time within each category, using only stretches of at least 20 minutes in the same state. It excludes charging and in-case periods, breaks at gaps or restarts, and discards a stretch before a measured rise in battery level. Charging and other unavailable status fields remain unknown. If the host omits charging status, an unobserved charge can still affect the estimate.

Rates use whole percentage readings. A rate is marked low confidence when it covers less than two hours or its segment endpoints could add more than about one percentage point per hour of rounding uncertainty. Normal use varies by display activity and other conditions, so the comparison is observational. **Copy battery summary** puts only aggregate rates, hours, and explanatory text on the clipboard.

## Battery test on glasses and phone

1. With the glasses worn and HUD Desk in the foreground, turn the wake word off. Open **Settings → Voice → Wake-word battery test** and select **Start battery test**. Keep the glasses and phone unplugged and use the same display brightness throughout both runs.
2. Run for at least 30 minutes, then stop. The log records UTC timestamps and battery levels at start, every five minutes and at stop. The summary reports each device's battery percentage points lost per hour from its first and last readable samples. A dash denotes insufficient readings.
3. Turn the wake word on and wait for **Listening**. Repeat for the same duration and keep HUD Desk and both screens in comparable conditions. Leave the phone page open to keep both runs and copy the summaries and log.

The harness marks interruptions when the requested listening condition changes. Use uninterrupted runs for comparison. The simulator cannot supply the physical G2 and phone drain figures.
