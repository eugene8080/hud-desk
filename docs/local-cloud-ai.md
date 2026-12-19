# Local or cloud AI

Updated: 2026-12-16 UTC

Phone **Settings → Local or cloud AI** chooses where each AI task runs on the bridge PC.
Defaults keep today's behaviour. Cloud rows only offer engines already set up (Gemini or
OpenRouter API keys in **Settings → AI Chat**, Claude Code, Codex). There is no silent
fallback between local and cloud: a failed cloud call shows an error on the glasses.

## Prefer

- **Prefer local** picks the first available local option in each row. If Ollama vision is unavailable,
  it tries Claude, Codex, OpenRouter, then Gemini for pictures.
- **Prefer cloud** tries those same cloud engines in order for pictures. For voice it tries OpenRouter,
  then Gemini. For PDFs it tries Claude, then Codex. If a row has no available cloud engine,
  it picks the first available local option.
- Changing any row afterwards turns Prefer into **Mixed**.

## Rows

### Voice to text (glasses voice input)

| Choice | Where it runs | What leaves the PC | Cost |
|---|---|---|---|
| Local on the CPU (default) | whisper-server with `ggml-base.en` and `-ng` | Nothing | Free on this PC |
| Local on the GPU | whisper-server without `-ng`, larger `ggml-large-v3-turbo-q5_0` model | Nothing | Free; needs a GPU-capable whisper-server build (`-ng` / `--no-gpu` in `--help`) and the larger model file on the PC |
| Cloud · OpenRouter | OpenRouter key already in AI Chat (stored on the bridge PC); uses its own audio model setting (`voiceOpenRouterModel`), independent of AI Chat's chat model. Default: `google/gemini-3.5-flash-lite` ($0.30/M audio input, $0.30/M text input, $2.50/M output; checked 2026-12-16 UTC on `https://openrouter.ai/api/v1/models`). Selecting **Cloud · OpenRouter** reveals a compact **Audio model** picker populated from OpenRouter's cached public model list (filtered to interactive `audio`-input models, plus the default). | The recording (and any Okay Krakora watchlist/command vocabulary hints), through the cloud proxy | OpenRouter per-model rates ([audio input](https://openrouter.ai/docs/guides/overview/multimodal/audio)) |
| Cloud · Gemini API | Google AI Studio key already in AI Chat; uses that engine's AI Chat model | The recording, through the cloud proxy | Gemini plan / paid token rates ([audio understanding](https://ai.google.dev/gemini-api/docs/audio)) |

Cloud always adds a network round trip. Logs: `task=voice choice=… duration=…ms` (never the audio or transcript);
a failure adds `failed` and `reason=` with a fixed code (for example `quota used up`, `Claude did not start`), never
provider text.

**GPU Whisper model (manual placement):** there is no in-app download yet (a ~547 MB fetch from
the bridge still needs a routing decision). Put `ggml-large-v3-turbo-q5_0.bin` in `.local/voice/`
under the bridge folder (same place as the CPU Whisper files). Hugging Face:
[ggerganov/whisper.cpp](https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin).
The phone Settings button appears only when the bridge has a download helper wired (tests); production
shows the file name and folder instead.

### Cantonese voice notes (Messaging)

Local only: FunASR on the bridge PC. No cloud path in this release (a separate pipeline from
glasses Whisper; cloud STT was not wired for Messaging voice notes).

### PDF conversion

Same choices as **Settings → Reader → PDF conversion** and the glasses Reader menu. Both UIs
write the same bridge setting (`local`, `text`, `ask`, `claude`, `codex`). See
[Reader PDF conversion](reader.md#pdf-conversion-setting).

While conversion runs, the glasses and phone show Marker or the text layer as local, or the
configured Reader model as cloud. Marker gets a GPU label when the bridge can confirm the
device selected by its runtime.

### Picture reading (AI Readout)

| Choice | Where it runs | What leaves the PC | Cost |
|---|---|---|---|
| Local · Ollama vision (default) | Loopback Ollama vision model | Nothing | Free on this PC (GPU VRAM) |
| Cloud · OpenRouter | AI Chat's OpenRouter model when the catalog lists `image` input | The picture, through the cloud proxy | OpenRouter rates |
| Cloud · Claude | AI Chat's Claude model via Claude Code (Read tool, same as Reader PDF) | The picture, through your Claude login and the cloud proxy | Claude plan / tokens |
| Cloud · Codex | AI Chat's Codex model via Codex CLI (`--image`, same as Reader PDF) | The picture, through your Codex login and the cloud proxy | Codex plan / tokens |
| Cloud · Gemini API | AI Chat's Gemini model (multimodal generateContent) | The picture, through the cloud proxy | Gemini plan / tokens |

Claude and Codex run the CLI that the bridge finds for Coding (`localAgents.claude.command` /
`localAgents.codex.command` in `bridge/config.local.json`, else the PATH), with the same arguments as Reader PDF
conversion. Beta 1.0.200 passed that CLI's path in the wrong shape, so these two rows failed at once on every
picture (`failed duration=10ms`); fixed 2026-12-06 (`localCloudAgents` in `bridge/local-cloud-dispatch.mjs`).

Cloud rows reuse the engine's API key from **Settings → AI Chat**. **Voice to text → Cloud · OpenRouter** keeps its own audio-capable model setting (`voiceOpenRouterModel`, default `google/gemini-3.5-flash-lite`) so a text-only AI Chat model (such as `deepseek/deepseek-chat`) never blocks voice input; it is unavailable only when no OpenRouter key is saved or when the chosen voice model does not accept audio. Other cloud rows (**Voice to text → Cloud · Gemini API** and **Picture reading**) continue to reuse the engine's model from **Settings → AI Chat**: if that model cannot take audio or images per the catalog, the row shows as unavailable with why.

**AI Readout** names the Ollama vision model or the cloud model used for that read, along with
where it runs. Its cached readouts are specific to the engine and model. When Claude or Codex
selects its own model, the label says **default model**. The separate **AI Labels** view draws
positioned overlays and is available with Ollama vision.

For local picture reading, the bridge checks installed Ollama models for the `vision` capability
and picks the smallest by installed size. Set `visionModel` in `bridge/config.local.json` to prefer
a specific installed vision model. If that model is missing or lacks vision, discovery uses the
other installed models. Messaging keeps the readout action available so it can show when Ollama
needs to be started, a vision model needs to be installed, or the request timed out and can be retried.
The bridge logs the Messaging route, view, engine, model, elapsed time and outcome. Picture bytes,
readout text and provider responses stay out of that log.

### AI Chat

No row here (removed 2026-12-08): each chat picks its own engine, and AI Chat has its own Settings card. A bridge that still sends an `ai-chat` row is ignored by the app.

## GPU status

Read-only. When `nvidia-smi` is present: card name, memory used/total, which HUD Desk tasks hold
the GPU now (loaded Ollama models, Marker when running). When free memory is below the thresholds
for the current local choices, a warning is shown:

- Voice on GPU: about 2048 MiB free
- Marker (PDF local): about 4096 MiB free
- Ollama vision: about 6144 MiB free

Nothing in this section stops or changes another program.

## Bridge

- Settings file: `.local/ai-local-cloud/settings.json` (gitignored).
- `GET` / `POST /api/local-cloud-ai`; `capabilities.localCloudAi: true`.
- Cloud requests use the same proxy resolution as AI Chat and Reader cloud engines.
- Justification for no **Cloud, else local**: a silent switch would hide cost and privacy; the user
  asked for an explicit Prefer switch.

## Privacy

See the privacy tables in [reader.md](reader.md#privacy) and [ai-chat.md](ai-chat.md). Voice and
picture cloud rows send the recording or picture only when that row is set to a cloud engine.
