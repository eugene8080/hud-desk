# Local or cloud AI

Updated: 2026-12-05 UTC

Phone **Settings → Local or cloud AI** chooses where each AI task runs on the bridge PC.
Defaults keep today's behaviour. Cloud rows only offer engines already set up (Gemini or
OpenRouter API keys in **Settings → AI Chat**, Claude Code, Codex). There is no silent
fallback between local and cloud: a failed cloud call shows an error on the glasses.

## Prefer

- **Prefer local** sets every row to its local choice (or the first available local option).
- **Prefer cloud** sets every row to the best available cloud choice for that task.
- Changing any row afterwards turns Prefer into **Mixed**.

## Rows

### Voice to text (glasses voice input)

| Choice | Where it runs | What leaves the PC | Cost |
|---|---|---|---|
| Local on the CPU (default) | whisper-server with `ggml-base.en` and `-ng` | Nothing | Free on this PC |
| Local on the GPU | whisper-server without `-ng`, larger `ggml-large-v3-turbo-q5_0` model | Nothing | Free; needs a GPU-capable whisper-server build (`-ng` / `--no-gpu` in `--help`) and the larger model file on the PC |
| Cloud · Gemini API | Google AI Studio key already in AI Chat; uses that engine's AI Chat model | The recording, through the cloud proxy | Gemini plan / paid token rates ([audio understanding](https://ai.google.dev/gemini-api/docs/audio)) |
| Cloud · OpenRouter | OpenRouter key already in AI Chat; uses that engine's AI Chat model when the catalog lists `audio` input | The recording, through the cloud proxy | OpenRouter per-model rates ([audio input](https://openrouter.ai/docs/guides/overview/multimodal/audio)) |

Cloud always adds a network round trip. Logs: `task=voice choice=… duration=…ms` (never the audio or transcript).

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

### Picture reading (AI Labels and picture questions)

| Choice | Where it runs | What leaves the PC | Cost |
|---|---|---|---|
| Local · Ollama vision (default) | Loopback Ollama vision model | Nothing | Free on this PC (GPU VRAM) |
| Cloud · Gemini API | AI Chat's Gemini model (multimodal generateContent) | The picture, through the cloud proxy | Gemini plan / tokens |
| Cloud · OpenRouter | AI Chat's OpenRouter model when the catalog lists `image` input | The picture, through the cloud proxy | OpenRouter rates |
| Cloud · Claude | AI Chat's Claude model via Claude Code (Read tool, same as Reader PDF) | The picture, through your Claude login and the cloud proxy | Claude plan / tokens |
| Cloud · Codex | AI Chat's Codex model via Codex CLI (`--image`, same as Reader PDF) | The picture, through your Codex login and the cloud proxy | Codex plan / tokens |

Cloud rows reuse the engine's model from **Settings → AI Chat** (the new-chat picker source). There is no
second model picker here: if that model cannot take audio or images per the catalog, the row shows as
unavailable with why.

Positioned **AI Labels** overlays still need local Ollama. With a cloud choice, picture **Read**
uses the cloud engine; Labels falls back to the original picture when there are no local
coordinates.

### AI Chat

Pointer only: each chat already picks a local (Ollama) or cloud engine. Open **Settings → AI Chat**.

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
