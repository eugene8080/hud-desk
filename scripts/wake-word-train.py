"""Train the built-in "Okay Krakora" wake-word model with openWakeWord's Apache-2.0 training code.

Why our own model (TODOS.md, "Replace the Hey Jarvis wake word", 2026-12-18): openWakeWord's bundled models, Hey
Jarvis included, are CC BY-NC-SA 4.0 because their negative data (ACAV100M) has unknown licences, and HUD Desk+ is
paid. This pipeline uses only data whose licence allows a model shipped in a paid app (docs/wake-word.md, "Okay Krakora
model"): synthetic speech from the Piper LibriTTS-R generator (CC BY 4.0 voices), OpenSLR 28 simulated room impulse
responses (Apache-2.0), MUSAN (CC BY 4.0) and LibriSpeech (CC BY 4.0). openWakeWord's ACAV100M features are not used.

It runs on Windows with the CUDA build of PyTorch (openWakeWord's own notebook is Linux only). Run it with the
training virtual environment's Python, one stage at a time or all in order:

    <venv>\\Scripts\\python.exe scripts/wake-word-train.py --root <training folder> all --variant okay

Stages (each skips work whose output already exists, so a stopped run resumes):
  prepare    extract the impulse responses, MUSAN and LibriSpeech archives from <root>/downloads
  generate   synthesise the positive and adversarial clips for a variant (GPU)
  features   augment the clips and compute openWakeWord features (positives, adversarial negatives)
  negatives  compute features of the licence-clean negative audio (shared by all variants)
  train      openWakeWord's auto-training, then ONNX export to <root>/models/<variant>.onnx

Variants: "okay" (the shipped model: "okay krakora", "ok krakora") and "okhey" (the comparison model that also accepts
"hey krakora", trained only to measure what the extra phrase costs; not shipped unless the measurement says so).
"""

from __future__ import annotations

import argparse
import itertools
import json
import logging
import os
import random
import sys
import tarfile
import time
import types
import uuid
import wave
import zipfile
from pathlib import Path
from typing import Iterable, Iterator, Sequence

import numpy as np

LOG = logging.getLogger("wake-word-train")
SR = 16000
# Clip length for features: 2.0 s gives 16 embedding frames, the classifier window of every openWakeWord model
# (and of bridge/wake-word.py's Detector). "okay krakora" lasts 0.9 to 1.6 s in the generated set.
TOTAL_LENGTH = 32000
SEED = 20261218

# ---------------------------------------------------------------------------------------------------------------------
# Phrases
# ---------------------------------------------------------------------------------------------------------------------

# Eugene's pronunciation is kra-KOR-a (stress on the second syllable). espeak reads the spelling "krakora" as
# KRAK-ora, so most positives are given as IPA phonemes; the spelling is kept for a share of the clips because some
# people will say it that way. "phoneme:" marks a phoneme string (piper_sample_generator's phoneme_input).
OKAY_PREFIXES = ["oʊkˈeɪ", "ˌoʊkˈeɪ", "əkˈeɪ", "kˈeɪ"]  # "okay", "OK", reduced "'kay" forms
NAME_FORMS = ["kɹəkˈɔːɹə", "kɹɑːkˈɔːɹə", "kɹəkˈoʊɹə", "kɹʌkˈɔːɹə"]
POSITIVE = {
    "okay": [f"phoneme:{prefix} {name}" for prefix in OKAY_PREFIXES for name in NAME_FORMS]
    + ["okay krakora", "ok krakora", "okay, krakora", "ok, krakora"],
}
POSITIVE["okhey"] = POSITIVE["okay"] + [f"phoneme:hˈeɪ {name}" for name in NAME_FORMS] + ["hey krakora", "hey, krakora"]
# Measurement only: held-out "hey jarvis" clips, so the old model's recall is measured the same way (never trained on,
# never shipped). `generate --variant jarvis` writes positive_test only.
POSITIVE["jarvis"] = ["hey jarvis", "hey, jarvis", "hey jarvis."]

# Sound-alikes and everyday "okay ..." phrases the model must NOT wake on. Chosen by ear and by espeak's phonemes
# (2026-12-18): the name's tail ("cora", "kora"), its head ("crack", "cracker", "krakow"), other three-syllable names
# with the stress on "KOR"/"ROR"/"DOR", other assistants' wake phrases, and "okay" in ordinary speech.
ADVERSARIAL = [
    "okay", "okay okay", "okay cora", "okay kora", "okay korra", "okay korea", "okay corolla", "okay karaoke",
    "okay cracker", "okay crack", "okay krakow", "okay kroger", "okay aurora", "okay pandora", "okay theodora",
    "okay andorra", "okay dakota", "okay camera", "okay laura", "okay cortana", "okay google", "okay computer",
    "okay clara", "okay kara", "okay sakura", "okay barbara", "okay, call her", "okay, i'll call her", "okay, and the core",
    "hey cora", "hey laura", "a koala", "coca cola", "krakow", "cracker", "corolla", "korea", "aurora", "pandora",
    "okay so", "okay thanks", "okay that works", "okay let's go", "okay what about that", "okay can you check",
    "okay sure", "okay cool", "okay great", "okay i see", "okay one more", "okay, no", "okay, i guess", "okay, color",
    "okay, quora", "oh, cora", "ok, crack open a", "ok, accord", "okay, the record", "okay, a record", "okay, decorum",
    "phoneme:oʊkˈeɪ kˈɔːɹə", "phoneme:oʊkˈeɪ kɹˈæk", "phoneme:oʊkˈeɪ kəɹˈoʊlə", "phoneme:kɹəkˈɔːɹ",
    "phoneme:oʊkˈeɪ ɹˈɔːɹə", "phoneme:oʊkˈeɪ əkˈɔːɹd", "phoneme:oʊkˈeɪ kˈɑːɹə",
]

COUNTS = {"positive_train": 25000, "positive_test": 3000, "adversarial_train": 25000, "adversarial_test": 3000}


# ---------------------------------------------------------------------------------------------------------------------
# Folders
# ---------------------------------------------------------------------------------------------------------------------

class Paths:
    def __init__(self, root: Path):
        self.root = root
        self.downloads = root / "downloads"
        self.data = root / "data"
        self.rir = self.data / "rir"
        self.musan = self.data / "musan"
        self.librispeech = self.data / "librispeech"
        self.clips = root / "clips"
        self.features = root / "features"
        self.models = root / "models"
        self.tts_model = self.downloads / "en_US-libritts_r-medium.pt"
        # piper_sample_generator 3.2.0 on PyPI lacks the piper_train classes the .pt unpickles; its v2.0.0 source
        # (MIT, same project) has them.
        self.piper_train_src = root / "src" / "piper-sample-generator-2.0.0"

    def clip_dir(self, variant: str, kind: str) -> Path:
        return self.clips / variant / kind

    def feature_file(self, variant: str, kind: str) -> Path:
        return self.features / variant / f"{kind}.npy"


# ---------------------------------------------------------------------------------------------------------------------
# prepare
# ---------------------------------------------------------------------------------------------------------------------

def _safe_members(archive: tarfile.TarFile, prefixes: Sequence[str]) -> Iterator[tarfile.TarInfo]:
    for member in archive:
        if member.isfile() and any(member.name.startswith(prefix) for prefix in prefixes):
            yield member


def extract_tar(archive_path: Path, target: Path, prefixes: Sequence[str], marker: str) -> None:
    done = target / f".{marker}.done"
    if done.exists():
        LOG.info("prepare: %s already extracted", archive_path.name)
        return
    if not archive_path.exists():
        # Still downloading: extract the rest now and run prepare again later.
        LOG.warning("prepare: %s is missing; skipped (download it, then run prepare again)", archive_path.name)
        return
    target.mkdir(parents=True, exist_ok=True)
    LOG.info("prepare: extracting %s", archive_path.name)
    started = time.time()
    # Streaming mode ("r|gz") reads the 11-30 GB archives once, front to back. filter="data" refuses absolute paths,
    # links out of the target and device files (PEP 706), so a damaged archive cannot write outside the folder.
    with tarfile.open(archive_path, "r|gz") as archive:
        count = 0
        for member in _safe_members(archive, prefixes):
            archive.extract(member, target, filter="data")
            count += 1
    done.write_text(f"{count} files, {time.time() - started:.0f} s\n", encoding="utf-8")
    LOG.info("prepare: %s files from %s", count, archive_path.name)


def prepare(paths: Paths) -> None:
    # OpenSLR 28: only the simulated rooms (Apache-2.0); the "real" RIRs inside come from corpora with other licences.
    done = paths.rir / ".rir.done"
    if not done.exists():
        paths.rir.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(paths.downloads / "rirs_noises.zip") as archive:
            names = [name for name in archive.namelist()
                     if name.startswith("RIRS_NOISES/simulated_rirs/") and name.endswith(".wav")]
            # 3,000 of the 60,000 simulated responses (small, medium and large rooms in equal shares) are plenty of
            # variety for reverb augmentation and keep the folder small.
            rng = random.Random(SEED)
            chosen = []
            for room in ("smallroom", "mediumroom", "largeroom"):
                pool = [name for name in names if f"/{room}/" in name]
                chosen += rng.sample(pool, min(1000, len(pool)))
            for name in chosen:
                target = paths.rir / name.replace("/", "_")
                target.write_bytes(archive.read(name))
        done.write_text(f"{len(chosen)} files\n", encoding="utf-8")
        LOG.info("prepare: %s simulated room impulse responses", len(chosen))
    extract_tar(paths.downloads / "musan.tar.gz", paths.data, ["musan/"], "musan")
    for name in ("test-clean", "train-clean-100", "train-other-500"):
        extract_tar(paths.downloads / f"librispeech-{name}.tar.gz", paths.data, [f"LibriSpeech/{name}/"],
                    f"librispeech-{name}")


# ---------------------------------------------------------------------------------------------------------------------
# generate
# ---------------------------------------------------------------------------------------------------------------------

def _load_generator(paths: Paths):
    sys.path.insert(0, str(paths.piper_train_src))
    import torch
    from piper_sample_generator import __main__ as psg  # noqa: E402  (needs piper_train on sys.path)

    model = torch.load(paths.tts_model, weights_only=False)  # a trusted, pinned file (docs/wake-word.md)
    model.eval()
    if torch.cuda.is_available():
        model.cuda()
    config = json.loads(Path(f"{paths.tts_model}.json").read_text(encoding="utf-8"))
    return torch, psg, model, config


def _resample(audio: np.ndarray, source_rate: int) -> np.ndarray:
    from scipy.signal import resample_poly

    if source_rate == SR:
        return audio
    from math import gcd

    g = gcd(SR, source_rate)
    return resample_poly(audio, SR // g, source_rate // g)


def synthesise(paths: Paths, texts: Sequence[str], out_dir: Path, count: int, batch_size: int, seed: int,
               noise: float) -> None:
    """Write `count` 16 kHz clips of `texts` (cycled), each from a random mix of two of the generator's 904 LibriTTS-R
    speakers. piper_sample_generator walks speaker pairs in order (0-0, 0-1, ...), so 25,000 clips would come from
    the first 28 speakers only; pairs are drawn at random here instead."""
    out_dir.mkdir(parents=True, exist_ok=True)
    existing = len(list(out_dir.glob("*.wav")))
    if existing >= 0.98 * count:
        LOG.info("generate: %s has %s clips; skipped", out_dir, existing)
        return
    torch, psg, model, config = _load_generator(paths)
    speakers = int(config["num_speakers"])
    rate = int(config["audio"]["sample_rate"])
    voice = config["espeak"]["voice"]
    rng = random.Random(seed)
    torch.manual_seed(seed)
    texts_cycle = itertools.cycle(rng.sample(list(texts), len(texts)))
    remaining = count - existing
    started = time.time()
    while remaining > 0:
        size = min(batch_size, remaining)
        pair = [(rng.randrange(speakers), rng.randrange(speakers)) for _ in range(size)]
        chosen = [next(texts_cycle) for _ in range(size)]
        ids = [psg.get_phonemes(voice, config, text.removeprefix("phoneme:"), False, text.startswith("phoneme:"))
               for text in chosen]
        longest = max(len(item) for item in ids)
        ids = [item + [1] * (longest - len(item)) for item in ids]
        with torch.no_grad():
            audio, samples = psg.generate_audio(
                model, torch.LongTensor([p[0] for p in pair]), torch.LongTensor([p[1] for p in pair]), ids,
                rng.choice([0.2, 0.35, 0.5, 0.65, 0.8]), noise, noise, rng.choice([0.8, 0.9, 1.0, 1.1, 1.25]), None)
        audio = audio.cpu().numpy()
        samples = samples.cpu().numpy()
        for i in range(size):
            # Each phoneme's duration in samples; the clip ends with the last one (the rest of the batch row is pad).
            end = int(samples[i].sum())
            clip = audio[i, 0, : end + 1]
            peak = float(np.max(np.abs(clip))) or 1.0
            clip = _resample(clip / peak * 0.9, rate)
            pcm = np.clip(clip * 32767, -32768, 32767).astype(np.int16)
            with wave.open(str(out_dir / f"{uuid.uuid4().hex}.wav"), "wb") as handle:
                handle.setnchannels(1)
                handle.setsampwidth(2)
                handle.setframerate(SR)
                handle.writeframes(pcm.tobytes())
        remaining -= size
        done = count - remaining - existing
        if done % (batch_size * 20) < batch_size:
            LOG.info("generate: %s %s/%s (%.0f clips/s)", out_dir.name, done, count - existing,
                     done / max(1e-6, time.time() - started))
    torch.cuda.empty_cache()


def generate(paths: Paths, variant: str, batch_size: int) -> None:
    positives = POSITIVE[variant]
    if variant == "jarvis":
        synthesise(paths, positives, paths.clip_dir(variant, "positive_test"), 1000, batch_size, SEED + 5, 1.0)
        return
    synthesise(paths, positives, paths.clip_dir(variant, "positive_train"), COUNTS["positive_train"], batch_size,
               SEED + 1, 0.98)
    synthesise(paths, positives, paths.clip_dir(variant, "positive_test"), COUNTS["positive_test"], batch_size,
               SEED + 2, 1.0)
    synthesise(paths, ADVERSARIAL, paths.clip_dir(variant, "adversarial_train"), COUNTS["adversarial_train"],
               batch_size, SEED + 3, 0.98)
    synthesise(paths, ADVERSARIAL, paths.clip_dir(variant, "adversarial_test"), COUNTS["adversarial_test"], batch_size,
               SEED + 4, 1.0)


# ---------------------------------------------------------------------------------------------------------------------
# features
# ---------------------------------------------------------------------------------------------------------------------

def _install_acoustics_shim() -> None:
    """openwakeword.data imports the `acoustics` package for one call, acoustics.generator.noise(n, color). The
    package's sdist needs flit and pulls pandas; this shim gives the same coloured noise (power ~ f^k) with NumPy."""
    if "acoustics" in sys.modules:
        return
    exponents = {"white": 0.0, "pink": -1.0, "blue": 1.0, "brown": -2.0, "violet": 2.0}

    def noise(n: int, color: str = "white", state=None) -> np.ndarray:
        rng = np.random.default_rng() if state is None else state
        spectrum = np.fft.rfft(rng.standard_normal(n))
        freqs = np.fft.rfftfreq(n)
        freqs[0] = freqs[1] if len(freqs) > 1 else 1.0
        spectrum *= freqs ** (exponents.get(color, 0.0) / 2)
        signal = np.fft.irfft(spectrum, n)
        return signal / (np.std(signal) or 1.0)

    module = types.ModuleType("acoustics")
    module.generator = types.SimpleNamespace(noise=noise)
    sys.modules["acoustics"] = module


def trim_rows(path: Path) -> None:
    """Drop the all-zero rows at the end of a features file (compute_features_from_generator sizes it from an estimate).

    openWakeWord's trim_mmap deletes the file while its own memmap of it is still open, which Windows refuses
    (WinError 32); this version copies to a new file, closes both maps, then replaces the original. Idempotent."""
    from numpy.lib.format import open_memmap

    source = np.load(path, mmap_mode="r")
    keep = len(source)
    while keep > 0 and not np.any(source[keep - 1]):
        keep -= 1
    if keep == len(source):
        del source
        return
    temporary = path.with_suffix(".trim.npy")
    target = open_memmap(temporary, mode="w+", dtype=np.float32, shape=(keep, *source.shape[1:]))
    for start in range(0, keep, 8192):
        target[start:start + 8192] = source[start:min(keep, start + 8192)]
    target.flush()
    del target, source
    import gc

    gc.collect()
    os.replace(temporary, path)
    LOG.info("trimmed %s to %s rows", path.name, keep)


def _compute(generator, n_total: int, output: Path) -> None:
    """openWakeWord's compute_features_from_generator with its Windows-unsafe trim replaced by trim_rows."""
    import openwakeword.data as owd
    from openwakeword.utils import compute_features_from_generator

    owd.trim_mmap = lambda _path: None  # imported by name inside compute_features_from_generator at call time
    compute_features_from_generator(generator, n_total=n_total, clip_duration=TOTAL_LENGTH, output_file=str(output),
                                    device="cpu", ncpu=max(1, (os.cpu_count() or 2) // 2))
    import gc

    gc.collect()  # releases the function's memmap before the trim replaces the file
    trim_rows(output)


def _install_torchaudio_shim() -> None:
    """torchaudio 2.9+ routes load() through TorchCodec, which is not installed; openwakeword.data uses
    torchaudio.load for the room responses and torchaudio.info for clip lengths. Both are served by soundfile here,
    with torchaudio's shapes: load -> (float32 tensor [channels, frames], rate), info -> .sample_rate/.num_frames."""
    import soundfile
    import torch
    import torchaudio

    def load(path, *args, **kwargs):
        data, rate = soundfile.read(str(path), dtype="float32", always_2d=True)
        return torch.from_numpy(np.ascontiguousarray(data.T)), rate

    def info(path, *args, **kwargs):
        meta = soundfile.info(str(path))
        return types.SimpleNamespace(sample_rate=meta.samplerate, num_frames=meta.frames, num_channels=meta.channels,
                                     bits_per_sample=16, encoding="PCM_S")

    torchaudio.load = load
    torchaudio.info = info


def background_paths(paths: Paths) -> list[str]:
    """Noise and music from MUSAN, plus a sample of LibriSpeech speech for babble, mixed behind the clips."""
    noise = [str(p) for p in (paths.data / "musan" / "noise").rglob("*.wav")]
    music = [str(p) for p in (paths.data / "musan" / "music").rglob("*.wav")]
    speech = sorted(str(p) for p in (paths.data / "LibriSpeech" / "train-clean-100").rglob("*.flac"))
    rng = random.Random(SEED)
    speech = rng.sample(speech, min(3000, len(speech)))
    if not noise or not music:
        raise FileNotFoundError("MUSAN is not extracted; run the prepare stage")
    return noise + music + speech


def augmented_features(paths: Paths, clips: list[str], output: Path, rounds: int) -> None:
    if output.exists():
        LOG.info("features: %s exists; skipped", output.name)
        return
    _install_acoustics_shim()
    _install_torchaudio_shim()
    from openwakeword.data import augment_clips

    output.parent.mkdir(parents=True, exist_ok=True)
    rirs = [str(p) for p in paths.rir.glob("*.wav")]
    backgrounds = background_paths(paths)
    items = clips * rounds
    random.Random(SEED).shuffle(items)
    generator = augment_clips(items, total_length=TOTAL_LENGTH, batch_size=16, background_clip_paths=backgrounds,
                              RIR_paths=rirs)
    _compute(generator, len(items), output)


def features(paths: Paths, variant: str) -> None:
    for kind, rounds in (("positive_train", 2), ("positive_test", 1), ("adversarial_train", 1), ("adversarial_test", 1)):
        clips = sorted(str(p) for p in paths.clip_dir(variant, kind).glob("*.wav"))
        if not clips:
            raise FileNotFoundError(f"no clips in {paths.clip_dir(variant, kind)}; run the generate stage")
        augmented_features(paths, clips, paths.feature_file(variant, kind), rounds)


# ---------------------------------------------------------------------------------------------------------------------
# negatives
# ---------------------------------------------------------------------------------------------------------------------

def _read_audio(path: Path) -> np.ndarray:
    import soundfile

    data, rate = soundfile.read(str(path), dtype="float32", always_2d=True)
    mono = data.mean(axis=1)
    mono = _resample(mono, rate) if rate != SR else mono
    return np.clip(mono * 32767, -32768, 32767).astype(np.int16)


def _chunks(files: Iterable[Path], batch: int) -> Iterator[np.ndarray]:
    """Non-overlapping 2.0 s windows of every file, in batches (the last partial window of a file is dropped)."""
    pending: list[np.ndarray] = []
    for path in files:
        try:
            audio = _read_audio(path)
        except Exception as error:  # a damaged file is skipped, not fatal
            LOG.warning("negatives: %s unreadable (%s)", path, error)
            continue
        for start in range(0, len(audio) - TOTAL_LENGTH + 1, TOTAL_LENGTH):
            pending.append(audio[start:start + TOTAL_LENGTH])
            if len(pending) == batch:
                yield np.stack(pending)
                pending = []
    if pending:
        yield np.stack(pending)


def stream_features(paths: Paths, name: str, files: list[Path]) -> Path:
    output = paths.features / f"negative_{name}.npy"
    if output.exists():
        trim_rows(output)  # a file from a run whose own trim failed
        LOG.info("negatives: %s exists; skipped", output.name)
        return output
    import soundfile

    output.parent.mkdir(parents=True, exist_ok=True)
    seconds = 0.0
    for path in files:
        try:
            seconds += soundfile.info(str(path)).duration
        except Exception:
            pass
    n_total = max(64, int(seconds // (TOTAL_LENGTH / SR)) + 64)
    LOG.info("negatives: %s, %s files, %.1f h", name, len(files), seconds / 3600)
    _compute(_chunks(files, 256), n_total, output)
    return output


def validation_stream(paths: Paths) -> Path:
    """A continuous feature stream (frames x 96) of LibriSpeech test-clean (5.4 h) for false wakes per hour during
    training. Held out: it is neither training data nor one of the measurement sets in docs/wake-word.md."""
    output = paths.features / "fp_validation_stream.npy"
    if output.exists():
        return output
    from openwakeword.utils import AudioFeatures

    extractor = AudioFeatures(device="cpu")
    frames = []
    for path in sorted((paths.data / "LibriSpeech" / "test-clean").rglob("*.flac")):
        audio = _read_audio(path)
        if len(audio) >= TOTAL_LENGTH:
            frames.append(extractor._get_embeddings(audio))
    stream = np.concatenate(frames).astype(np.float32)
    np.save(output, stream)
    LOG.info("negatives: validation stream %s frames (%.2f h)", len(stream), len(stream) * 0.08 / 3600)
    return output


def negatives(paths: Paths) -> None:
    musan = sorted((paths.data / "musan").rglob("*.wav"))
    if musan:
        stream_features(paths, "musan", musan)
    else:
        LOG.warning("negatives: MUSAN not extracted; skipped (run prepare and negatives again)")
    for name in ("train-clean-100", "train-other-500"):
        folder = paths.data / "LibriSpeech" / name
        files = sorted(folder.rglob("*.flac"))
        if files:
            stream_features(paths, f"librispeech_{name.replace('-', '_')}", files)
        else:
            LOG.warning("negatives: %s not extracted; skipped", name)
    validation_stream(paths)


# ---------------------------------------------------------------------------------------------------------------------
# train
# ---------------------------------------------------------------------------------------------------------------------

def train(paths: Paths, variant: str, steps: int, max_negative_weight: float, target_fp: float, name: str = "",
          layer: int = 32) -> Path:
    import torch
    from openwakeword.data import mmap_batch_generator
    from openwakeword.train import Model

    name = name or variant
    output = paths.models / f"{name}.onnx"
    paths.models.mkdir(parents=True, exist_ok=True)
    negative_files = {path.stem: str(path) for path in sorted(paths.features.glob("negative_*.npy"))}
    if not negative_files:
        raise FileNotFoundError("no negative features; run the negatives stage")
    feature_files = dict(negative_files)
    feature_files["positive"] = str(paths.feature_file(variant, "positive_train"))
    feature_files["adversarial_negative"] = str(paths.feature_file(variant, "adversarial_train"))
    window = int(np.load(feature_files["positive"], mmap_mode="r").shape[1])
    # Batch: about 1,800 negative windows (LibriSpeech speech weighted over music and noise), 100 sound-alikes and
    # 100 positives, as openWakeWord's example config (1,024 / 50 / 50) scaled to the larger GPU.
    per_class = {"positive": 100, "adversarial_negative": 100}
    weights = {"negative_musan": 300}
    for key in negative_files:
        per_class[key] = weights.get(key, 750)

    def label(value: int):
        return lambda rows: [value for _ in rows]

    def to_window(x, n=window):
        if x.shape[1] == n:
            return x
        stacked = np.vstack(x)
        return np.array([stacked[i:i + n, :] for i in range(0, stacked.shape[0] - n, n)])

    generator = mmap_batch_generator(
        feature_files, n_per_class=per_class,
        data_transform_funcs={key: to_window for key in negative_files},
        label_transform_funcs={key: label(1 if key == "positive" else 0) for key in feature_files})

    class Batches(torch.utils.data.IterableDataset):
        def __iter__(self):
            return generator

    loader = torch.utils.data.DataLoader(Batches(), batch_size=None, num_workers=0)

    stream = np.load(validation_stream(paths))
    windows = np.lib.stride_tricks.sliding_window_view(stream, (window, stream.shape[1]))[:, 0]
    fp_hours = len(stream) * 0.08 / 3600
    fp_loader = torch.utils.data.DataLoader(
        torch.utils.data.TensorDataset(torch.from_numpy(np.ascontiguousarray(windows)),
                                       torch.zeros(len(windows))), batch_size=len(windows))
    positive_test = np.load(paths.feature_file(variant, "positive_test"))
    adversarial_test = np.load(paths.feature_file(variant, "adversarial_test"))
    labels = np.hstack((np.ones(len(positive_test)), np.zeros(len(adversarial_test)))).astype(np.float32)
    val_loader = torch.utils.data.DataLoader(
        torch.utils.data.TensorDataset(torch.from_numpy(np.vstack((positive_test, adversarial_test))),
                                       torch.from_numpy(labels)), batch_size=len(labels))

    model = Model(n_classes=1, input_shape=(window, 96), model_type="dnn", layer_dim=layer,
                  seconds_per_example=1280 * window / SR)
    # openWakeWord's auto_train assumes its own 11.3 h validation set; ours is LibriSpeech test-clean. The patch
    # makes the reported false wakes per hour use the real duration.
    original = model.train_model

    def train_model(*args, **kwargs):
        kwargs["val_set_hrs"] = fp_hours
        return original(*args, **kwargs)

    model.train_model = train_model
    best = model.auto_train(X_train=loader, X_val=val_loader, false_positive_val_data=fp_loader, steps=steps,
                            max_negative_weight=max_negative_weight, target_fp_per_hour=target_fp)
    # Weights first, so a failed export never loses a training run.
    import copy

    final = copy.deepcopy(best).to("cpu").eval()
    torch.save(final.state_dict(), paths.models / f"{name}.pt")
    export_onnx(final, window, output)
    LOG.info("train: wrote %s (%s bytes)", output, output.stat().st_size)
    return output


def export_onnx(module, window: int, output: Path) -> None:
    """ONNX export with PyTorch's TorchScript exporter (dynamo=False). openWakeWord's export_model calls
    torch.onnx.export with the default, which since PyTorch 2.9 is the torch.export path and needs onnxscript."""
    import torch

    with torch.no_grad():
        torch.onnx.export(module, torch.rand(1, window, 96), str(output), opset_version=13, dynamo=False,
                          input_names=["x"], output_names=["score"])


# ---------------------------------------------------------------------------------------------------------------------

def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--root", type=Path, required=True, help="training folder (datasets, clips, features, models)")
    parser.add_argument("stage", choices=["prepare", "generate", "features", "negatives", "train", "all"])
    parser.add_argument("--variant", choices=sorted(POSITIVE), default="okay")
    parser.add_argument("--batch-size", type=int, default=64, help="TTS batch size on the GPU")
    parser.add_argument("--steps", type=int, default=50000)
    parser.add_argument("--max-negative-weight", type=float, default=1500)
    parser.add_argument("--target-fp", type=float, default=0.2, help="target false wakes per hour")
    parser.add_argument("--name", default="", help="model file name (default: the variant)")
    parser.add_argument("--layer", type=int, default=32, help="hidden layer size (openWakeWord's default 32)")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    # openwakeword.data (imported by its feature and training helpers) needs `acoustics`; every stage gets the shim.
    _install_acoustics_shim()
    random.seed(SEED)
    np.random.seed(SEED)
    paths = Paths(args.root.resolve())
    stages = ["prepare", "generate", "features", "negatives", "train"] if args.stage == "all" else [args.stage]
    for stage in stages:
        LOG.info("stage %s (%s)", stage, args.variant)
        if stage == "prepare":
            prepare(paths)
        elif stage == "generate":
            generate(paths, args.variant, args.batch_size)
        elif stage == "features":
            features(paths, args.variant)
        elif stage == "negatives":
            negatives(paths)
        elif stage == "train":
            train(paths, args.variant, args.steps, args.max_negative_weight, args.target_fp, args.name, args.layer)


if __name__ == "__main__":
    main()
