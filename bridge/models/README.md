# Wake-word model

Updated: 2026-12-19 UTC

`okay_krakora.onnx`: the built-in "Okay Krakora" wake-phrase classifier, loaded by `bridge/wake-word.py` after
openWakeWord's shared melspectrogram and embedding models (docs/wake-word.md).

| Field | Value |
| --- | --- |
| Size | 205,409 bytes |
| SHA-256 | `5bb88592c4afcacca227678cb195c7d76abdc3d7e6747e4dcad8c880fd314525` |
| Input | `x`, float32 [1, 16, 96] (16 embedding frames, 1.28 s) |
| Output | `score`, float32 [1, 1] |
| Threshold | 0.995 (`BUILTIN_THRESHOLD`, bridge/wake-word.mjs) |
| Trained | 2026-12-19 with scripts/wake-word-train.py (openWakeWord 0.6.0 training code, Apache-2.0), variant `okay`, 50,000 steps, negative weight 1,500, hidden layer 32 |
| Licence | MIT, as this repository. The weights are our own; no openWakeWord pretrained model was used |

Training data and attribution (all allow use in a paid app): synthetic speech from the Piper LibriTTS-R generator
(MIT code; LibriTTS-R, CC BY 4.0, Koizumi et al., 2023); LibriSpeech (CC BY 4.0, Panayotov, Chen, Povey, Khudanpur,
2015); MUSAN (CC BY 4.0, Snyder, Chen, Povey, 2015); OpenSLR 28 simulated room impulse responses (Apache-2.0, Ko,
Peddinti, Povey, Seltzer, Khudanpur, 2017). The file contains no audio from these sets.
