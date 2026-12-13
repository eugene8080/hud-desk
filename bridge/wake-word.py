"""Stream 16 kHz mono PCM through the openWakeWord Hey Jarvis ONNX models."""

import argparse
import json
from pathlib import Path
import struct
import sys
import time
import wave

import numpy as np
import onnxruntime as ort


FRAME_SAMPLES = 1280
FRAME_BYTES = 2 * FRAME_SAMPLES
THRESHOLD = 0.95
MODEL_NAMES = ("melspectrogram.onnx", "embedding_model.onnx", "hey_jarvis_v0.1.onnx")


class Detector:
    def __init__(self, folder: Path):
        options = ort.SessionOptions()
        options.intra_op_num_threads = options.inter_op_num_threads = 1
        self.mel, self.embedding, self.classifier = (
            ort.InferenceSession(str(folder / name), options, providers=["CPUExecutionProvider"])
            for name in MODEL_NAMES
        )
        # Reuse the deterministic quiet context when a new phone lease starts.
        noise = np.random.default_rng(0).integers(-1000, 1000, 16000, dtype=np.int16)
        mel = self.spectrogram(noise.astype(np.float32))
        quiet = self.embedding.run(None, {"input_1": mel[-76:][None, :, :, None]})[0].reshape(96)
        self.quiet_features = np.repeat(quiet[None, :], 16, axis=0)
        self.reset()

    def reset(self) -> None:
        self.overlap = np.empty(0, dtype=np.float32)
        self.mels = np.ones((76, 32), dtype=np.float32)
        # Give the classifier quiet context during the first 16 frames.
        self.features = self.quiet_features
        self.frames = 0

    def spectrogram(self, samples: np.ndarray) -> np.ndarray:
        return self.mel.run(None, {"input": samples[None, :]})[0].reshape(-1, 32) / 10 + 2

    def score(self, frame: bytes) -> float:
        # The openWakeWord model card uses 80 ms steps. A 30 ms overlap gives
        # the mel transform its window history across packet boundaries.
        samples = np.frombuffer(frame, dtype="<i2").astype(np.float32)
        window = np.concatenate((self.overlap, samples))
        self.overlap = samples[-480:]
        self.mels = np.concatenate((self.mels, self.spectrogram(window)))[-76:]
        embedding = self.embedding.run(None, {"input_1": self.mels[None, :, :, None]})[0].reshape(1, 96)
        self.features = np.concatenate((self.features[1:], embedding))
        self.frames += 1
        if self.frames <= 5:
            return 0.0
        return float(self.classifier.run(None, {"x.1": self.features[None, :, :]})[0].item())


def serve(folder: Path) -> None:
    detector = Detector(folder)
    source = sys.stdin.buffer
    print("ready", flush=True)
    while header := source.read(4):
        size, = struct.unpack("<I", header)
        if size == 0:
            detector.reset()
            print("ready", flush=True)
            continue
        if not 0 < size <= 10 * FRAME_BYTES or size % FRAME_BYTES:
            raise ValueError("Invalid PCM length")
        pcm = source.read(size)
        if len(pcm) != size:
            break
        score = max(detector.score(pcm[i:i + FRAME_BYTES]) for i in range(0, size, FRAME_BYTES))
        print("hit" if score >= THRESHOLD else "quiet", flush=True)


def benchmark(folder: Path, negative: Path, positives: list[Path], threshold: float) -> None:
    detector = Detector(folder)
    negatives = samples = hits = 0
    cooldown = 0
    t0, cpu0 = time.perf_counter(), time.process_time()
    with wave.open(str(negative)) as source:
        validate_wave(source)
        while len(frame := source.readframes(FRAME_SAMPLES)) == FRAME_BYTES:
            samples += FRAME_SAMPLES
            if cooldown:
                cooldown -= 1
                continue
            if detector.score(frame) >= threshold:
                negatives += 1
                cooldown = 50
                detector.reset()
    wall, cpu = time.perf_counter() - t0, time.process_time() - cpu0
    for path in positives:
        detector.reset()
        with wave.open(str(path)) as source:
            validate_wave(source)
            while len(frame := source.readframes(FRAME_SAMPLES)) == FRAME_BYTES:
                if detector.score(frame) >= threshold:
                    hits += 1
                    break
    seconds = samples / 16000
    print(json.dumps({
        "audioSeconds": seconds, "falseWakes": negatives, "falseWakesPerHour": negatives * 3600 / seconds,
        "positiveHits": hits, "positiveClips": len(positives), "cpuMsPerAudioSecond": 1000 * cpu / seconds,
        "wallSeconds": wall, "threshold": threshold,
    }))


def validate_wave(source: wave.Wave_read) -> None:
    if (source.getnchannels(), source.getsampwidth(), source.getframerate()) != (1, 2, 16000):
        raise ValueError("Expected a mono 16 kHz 16-bit PCM WAV")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("models", type=Path)
    parser.add_argument("--negative", type=Path)
    parser.add_argument("--threshold", type=float, default=THRESHOLD, help="benchmark only")
    parser.add_argument("positives", type=Path, nargs="*")
    args = parser.parse_intermixed_args()
    if args.negative:
        if not 0 < args.threshold <= 1 or not args.positives:
            parser.error("Benchmark needs a threshold in (0, 1] and positive WAVs")
        benchmark(args.models, args.negative, args.positives, args.threshold)
    else:
        serve(args.models)
