"""Measure wake-word models the way the bridge runs them (docs/wake-word.md, "Okay Krakora model").

For each model and threshold it reports:
  * false wakes per hour on openWakeWord's held-out validation features (about 10.7 h of speech, noise and music,
    frames x 96; classifier only, as the features are precomputed),
  * false wakes per hour on real conversation: the AMI Meeting Corpus headset-mix test meetings (CC BY 4.0), streamed
    through bridge/wake-word.py's own Detector (mel spectrogram, embedding, classifier) in 80 ms frames,
  * recall on held-out synthetic positives (the variant's positive_test clips, never trained on), clean and mixed
    with MUSAN noise at 5 to 15 dB SNR.

A wake is counted when the score crosses the threshold; after a wake the next 50 frames (4 s) are skipped, as the
bridge's command capture does (the same rule as bridge/wake-word.py's benchmark).

    <venv>\\Scripts\\python.exe scripts/wake-word-measure.py --root <training folder> \\
        --model okay=<root>/models/okay.onnx --model hey_jarvis=<folder>/hey_jarvis_v0.1.onnx \\
        --positives okay=<root>/clips/okay/positive_test --positives hey_jarvis=<root>/clips/jarvis/positive_test

Prints a JSON report and writes it to <root>/measure.json (or --out).
"""

from __future__ import annotations

import argparse
import importlib.util
import io
import json
import random
import sys
import time
import wave
from pathlib import Path

import numpy as np

REPO = Path(__file__).resolve().parents[1]
FRAME = 1280
COOLDOWN = 50
THRESHOLDS = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 0.97, 0.98, 0.99, 0.995]


def load_detector_module():
    spec = importlib.util.spec_from_file_location("bridge_wake_word", REPO / "bridge" / "wake-word.py")
    module = importlib.util.module_from_spec(spec)
    assert spec.loader
    spec.loader.exec_module(module)
    return module


def wakes(scores: np.ndarray, threshold: float) -> int:
    count = 0
    i = 0
    while i < len(scores):
        if scores[i] >= threshold:
            count += 1
            i += COOLDOWN + 1
        else:
            i += 1
    return count


def classifier_scores(model_path: Path, features: np.ndarray) -> np.ndarray:
    import onnxruntime as ort

    session = ort.InferenceSession(str(model_path), providers=["CPUExecutionProvider"])
    source = session.get_inputs()[0]
    window = source.shape[1] if isinstance(source.shape[1], int) else 16
    windows = np.lib.stride_tricks.sliding_window_view(features, (window, features.shape[1]))[:, 0]
    out = []
    for start in range(0, len(windows), 4096):
        batch = np.ascontiguousarray(windows[start:start + 4096], dtype=np.float32)
        try:
            out.append(np.asarray(session.run(None, {source.name: batch})[0]).reshape(len(batch), -1).max(axis=1))
        except Exception:
            # A model exported with batch size 1 (openWakeWord's hey_jarvis): one window at a time.
            out.append(np.array([float(np.asarray(session.run(None, {source.name: w[None]})[0]).max()) for w in batch]))
    return np.concatenate(out)


def stream_scores(detector, pcm: np.ndarray) -> np.ndarray:
    detector.reset()
    scores = np.empty(len(pcm) // FRAME, dtype=np.float32)
    for i in range(len(scores)):
        scores[i] = detector.score(pcm[i * FRAME:(i + 1) * FRAME].tobytes())
    return scores


def ami_audio(parquet: Path) -> list[np.ndarray]:
    import pyarrow.parquet as pq
    import soundfile

    table = pq.read_table(parquet, columns=["audio"])
    meetings = []
    for row in table.column("audio").to_pylist():
        data, rate = soundfile.read(io.BytesIO(row["bytes"]), dtype="int16", always_2d=True)
        if rate != 16000:
            raise ValueError(f"AMI audio at {rate} Hz; expected 16 kHz")
        meetings.append(data[:, 0].copy())
    return meetings


def read_wav(path: Path) -> np.ndarray:
    with wave.open(str(path)) as handle:
        if (handle.getnchannels(), handle.getsampwidth(), handle.getframerate()) != (1, 2, 16000):
            raise ValueError(f"{path}: expected mono 16 kHz 16-bit")
        return np.frombuffer(handle.readframes(handle.getnframes()), dtype=np.int16)


def noise_bank(root: Path, count: int = 200) -> list[np.ndarray]:
    import soundfile

    files = sorted((root / "data" / "musan" / "noise").rglob("*.wav"))
    rng = random.Random(7)
    bank = []
    for path in rng.sample(files, min(count, len(files))):
        data, rate = soundfile.read(str(path), dtype="float32", always_2d=True)
        if rate == 16000 and len(data) > 48000:
            bank.append(data[:, 0])
    return bank


def positive_recall(detector, clips: list[Path], noises: list[np.ndarray]) -> dict:
    rng = np.random.default_rng(11)
    quiet = np.zeros(16000, dtype=np.int16)
    clean, noisy = [], []
    for path in clips:
        speech = read_wav(path)
        padded = np.concatenate((quiet, speech, quiet[:8000]))
        clean.append(float(stream_scores(detector, padded).max()))
        if noises:
            noise = noises[int(rng.integers(len(noises)))]
            start = int(rng.integers(0, max(1, len(noise) - len(padded))))
            segment = noise[start:start + len(padded)]
            segment = np.pad(segment, (0, len(padded) - len(segment)))
            snr = rng.uniform(5, 15)
            speech_power = np.mean((speech.astype(np.float32) / 32768) ** 2) or 1e-8
            noise_power = np.mean(segment ** 2) or 1e-8
            mixed = padded.astype(np.float32) / 32768 + segment * np.sqrt(speech_power / (noise_power * 10 ** (snr / 10)))
            noisy.append(float(stream_scores(detector, np.clip(mixed * 32767, -32768, 32767).astype(np.int16)).max()))
    result = {"clips": len(clips)}
    for name, values in (("clean", clean), ("noise_5_15db", noisy)):
        if values:
            array = np.array(values)
            result[name] = {str(t): round(float((array >= t).mean()), 4) for t in THRESHOLDS}
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--root", type=Path, required=True)
    parser.add_argument("--features", type=Path, default=Path(__file__).resolve().parents[1] / ".local" / "wake-word",
                        help="folder with melspectrogram.onnx and embedding_model.onnx")
    parser.add_argument("--model", action="append", required=True, help="name=path.onnx")
    parser.add_argument("--positives", action="append", default=[], help="name=folder of held-out positive WAVs")
    parser.add_argument("--max-positives", type=int, default=1000)
    parser.add_argument("--out", default="measure.json", help="report file name in the root folder")
    args = parser.parse_args()
    bridge = load_detector_module()
    downloads = args.root / "downloads"
    validation = np.load(downloads / "validation_set_features.npy").astype(np.float32)
    validation_hours = len(validation) * 0.08 / 3600
    meetings = ami_audio(downloads / "ami-ihm-test-00000-of-00003.parquet")
    ami_hours = sum(len(m) for m in meetings) / 16000 / 3600
    noises = noise_bank(args.root)
    positives = dict(item.split("=", 1) for item in args.positives)
    report = {"generated": time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime()), "validation_hours": round(validation_hours, 2),
              "ami_hours": round(ami_hours, 2), "ami_meetings": len(meetings), "models": {}}
    for item in args.model:
        name, path = item.split("=", 1)
        path = Path(path)
        entry = {"bytes": path.stat().st_size}
        scores = classifier_scores(path, validation)
        entry["validation_fp_per_hour"] = {str(t): round(wakes(scores, t) / validation_hours, 3) for t in THRESHOLDS}
        detector = bridge.Detector(args.features, path)
        started = time.process_time()
        ami = [stream_scores(detector, m) for m in meetings]
        cpu = time.process_time() - started
        entry["ami_fp_per_hour"] = {str(t): round(sum(wakes(s, t) for s in ami) / ami_hours, 3) for t in THRESHOLDS}
        entry["cpu_ms_per_audio_second"] = round(1000 * cpu / (ami_hours * 3600), 2)
        if name in positives:
            clips = sorted(Path(positives[name]).glob("*.wav"))
            random.Random(3).shuffle(clips)
            entry["recall"] = positive_recall(detector, clips[:args.max_positives], noises)
        report["models"][name] = entry
        print(json.dumps({name: entry}), flush=True)
    (args.root / args.out).write_text(json.dumps(report, indent=1), encoding="utf-8")
    print(json.dumps(report, indent=1))


if __name__ == "__main__":
    sys.exit(main())
