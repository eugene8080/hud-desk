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
import re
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
# Round 2 (Eugene, 2026-12-19: option (a), FSD50K CC0 / CC BY clips only): the same phrases and clips as "okay", with
# FSD50K added to the augmentation backgrounds and to the negative audio. Round 1 ("okay") stays reproducible: it never
# reads FSD50K.
POSITIVE["okay2"] = POSITIVE["okay"]
ROUND2 = {"okay2"}
CLIPS_OF = {"okay2": "okay"}
# FSD50K licences kept (allow use in a paid app) and dropped (CC BY-NC: non-commercial; Sampling+: restrictive).
FSD50K_KEEP = ("creativecommons.org/publicdomain/zero/", "creativecommons.org/licenses/by/")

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

# ---- Any phrase as one parameter (2026-12-19: "Okay Krakora" and "Hey Krakora" wake Gemini on Eugene's Android phone,
# so the phrase may change; candidates "What's up Krakora", "Yo Krakora", "Hiya Krakora", "Krakora Krakora").
# `--phrase "yo krakora"` defines variant "phrase_yo_krakora": the word "krakora" takes the kra-KOR-a phoneme forms
# above, every other word espeak's phonemes, plus plain spellings; its negatives are built from the phrase's own parts
# (each shorter run of its words, so "krakora" alone is a negative for "krakora krakora"), the lead words with
# sound-alike names, the lead words in everyday speech, other assistants' phrases, and the generic list below.
NAME_WORD = "krakora"
SOUND_ALIKE_NAMES = ["cora", "kora", "korra", "korea", "corolla", "karaoke", "cracker", "crack", "krakow", "kroger",
                     "aurora", "pandora", "theodora", "andorra", "dakota", "camera", "laura", "cortana", "clara", "kara",
                     "sakura", "barbara", "decorum", "quora", "color"]
EVERYDAY = ["so", "thanks", "that works", "let's go", "what about that", "can you check", "sure", "cool", "great", "i see",
            "one more", "no", "i guess", "the record"]
OTHER_ASSISTANTS = ["okay google", "hey google", "hey siri", "alexa", "hey cortana", "okay computer", "hey bixby"]
# Hand-made lead variants (espeak gives one form per word; people reduce these).
LEAD_FORMS = {"okay": OKAY_PREFIXES, "ok": OKAY_PREFIXES, "hey": ["hˈeɪ", "heɪ"], "yo": ["jˈoʊ", "jˈoː"],
              "hiya": ["hˈaɪjə", "hˈaɪə"], "what's": ["wˈʌts", "wʌts", "wəts"], "whats": ["wˈʌts", "wʌts", "wəts"],
              "up": ["ˈʌp", "ʌp"]}
ADVERSARIAL_BY: dict[str, list[str]] = {}


def phrase_words(phrase: str) -> list[str]:
    return [word for word in re.sub(r"[^a-z' ]", " ", phrase.lower()).split() if word]


def phrase_variant(phrase: str) -> str:
    return "phrase_" + "_".join(word.replace("'", "") for word in phrase_words(phrase))


def _espeak(word: str) -> str:
    from piper.phonemize_espeak import EspeakPhonemizer

    return "".join("".join(sentence) for sentence in EspeakPhonemizer().phonemize("en-us", word))


def phrase_positives(phrase: str) -> list[str]:
    words = phrase_words(phrase)
    if not words:
        raise ValueError("an empty phrase")
    options = [NAME_FORMS if word == NAME_WORD else LEAD_FORMS.get(word, [_espeak(word)]) for word in words]
    combos = [" ".join(parts) for parts in itertools.islice(itertools.product(*options), 64)]
    plain = " ".join(words)
    # One word ("krakora", Eugene 2026-12-19): said alone, as a question, at the start of a sentence (the comma: a short
    # pause before the command follows; the clip ends at the name).
    spellings = [plain, plain + ".", " ".join(words[:-1]) + ", " + words[-1] if len(words) > 1 else plain + "!",
                 plain + "?", plain + ","]
    return [f"phoneme:{combo}" for combo in combos] + spellings


def phrase_negatives(phrase: str) -> list[str]:
    words = phrase_words(phrase)
    plain = " ".join(words)
    lead = words[:-1]
    out = []
    # Every shorter run of the phrase's words ("yo", "krakora"; "krakora" for "krakora krakora").
    for size in range(1, len(words)):
        for start in range(0, len(words) - size + 1):
            out.append(" ".join(words[start:start + size]))
    out += [" ".join(lead + [name]) for name in SOUND_ALIKE_NAMES]
    out += [" ".join(lead + [word]) for word in EVERYDAY] if lead else []
    out += [f"{name} {name}" for name in ("cora", "corolla", "cracker")] if lead == [NAME_WORD] else []
    out += OTHER_ASSISTANTS
    # The generic list, minus anything that contains the phrase itself.
    out += [text for text in ADVERSARIAL if plain not in text]
    seen, result = set(), []
    for text in out:
        if text and text != plain and text not in seen:
            seen.add(text)
            result.append(text)
    return result


def register_phrase(phrase: str) -> str:
    variant = phrase_variant(phrase)
    POSITIVE[variant] = phrase_positives(phrase)
    ADVERSARIAL_BY[variant] = phrase_negatives(phrase)
    ROUND2.add(variant)
    return variant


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
        return self.clips / CLIPS_OF.get(variant, variant) / kind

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


class SplitZip:
    """Reads a multi-part ("spanned") zip, FSD50K.dev_audio.z01 ... .z05 + .zip, which Python's zipfile cannot. Each
    central-directory entry names the part ("disk") its data starts on and the offset within that part; the parts are
    read as one stream. Stored (0) and deflated (8) members; ZIP64 sizes and offsets."""

    def __init__(self, last: Path):
        import struct

        self.struct = struct
        stem = last.with_suffix("")
        self.parts = sorted(last.parent.glob(stem.name + ".z[0-9][0-9]")) + [last]
        self.starts, total = [], 0
        for part in self.parts:
            self.starts.append(total)
            total += part.stat().st_size
        self.total = total
        self.entries = self._central_directory()

    def _read(self, offset: int, size: int) -> bytes:
        out = bytearray()
        for index, start in enumerate(self.starts):
            end = start + self.parts[index].stat().st_size
            if offset >= end or offset + size <= start or not size:
                continue
            with open(self.parts[index], "rb") as handle:
                handle.seek(max(0, offset - start))
                take = min(end, offset + size) - max(start, offset)
                out += handle.read(take)
        return bytes(out)

    def _central_directory(self):
        st = self.struct
        tail = self._read(max(0, self.total - 70000), min(self.total, 70000))
        at = tail.rfind(b"PK\x05\x06")
        if at < 0:
            raise ValueError("no end of central directory")
        # signature, this disk, disk where the directory starts, entries here, entries total, size, offset, comment.
        _, _, cd_disk, _, count, cd_size, cd_offset, _ = st.unpack("<IHHHHIIH", tail[at:at + 22])
        z64 = tail.rfind(b"PK\x06\x06")
        if z64 >= 0:
            (_, _, _, _, _, cd_disk, _, count, cd_size, cd_offset) = st.unpack("<IQHHIIQQQQ", tail[z64:z64 + 56])
        cd = self._read(self.starts[cd_disk] + cd_offset, cd_size)
        entries, i = [], 0
        while i + 46 <= len(cd) and cd[i:i + 4] == b"PK\x01\x02":
            (method, csize, usize, nlen, xlen, clen, disk, offset) = (
                st.unpack("<H", cd[i + 10:i + 12])[0], *st.unpack("<II", cd[i + 20:i + 28]),
                *st.unpack("<HHH", cd[i + 28:i + 34]), st.unpack("<H", cd[i + 34:i + 36])[0],
                st.unpack("<I", cd[i + 42:i + 46])[0])
            name = cd[i + 46:i + 46 + nlen].decode("utf-8", "replace")
            extra = cd[i + 46 + nlen:i + 46 + nlen + xlen]
            # ZIP64 extra field: the 64-bit values replace the ones set to 0xFFFFFFFF (0xFFFF for the disk), in order.
            j = 0
            while j + 4 <= len(extra):
                tag, size = st.unpack("<HH", extra[j:j + 4])
                if tag == 1:
                    data, k = extra[j + 4:j + 4 + size], 0
                    if usize == 0xFFFFFFFF:
                        usize, k = st.unpack("<Q", data[k:k + 8])[0], k + 8
                    if csize == 0xFFFFFFFF:
                        csize, k = st.unpack("<Q", data[k:k + 8])[0], k + 8
                    if offset == 0xFFFFFFFF:
                        offset, k = st.unpack("<Q", data[k:k + 8])[0], k + 8
                    if disk == 0xFFFF:
                        disk = st.unpack("<I", data[k:k + 4])[0]
                j += 4 + size
            entries.append((name, method, csize, usize, disk, offset))
            i += 46 + nlen + xlen + clen
        if len(entries) != count:
            LOG.warning("split zip: %s entries listed, %s read", count, len(entries))
        return entries

    def extract(self, entry, target: Path) -> None:
        import zlib

        name, method, csize, usize, disk, offset = entry
        at = self.starts[disk] + offset
        header = self._read(at, 30)
        if header[:4] != b"PK\x03\x04":
            raise ValueError(f"{name}: no local header")
        nlen, xlen = self.struct.unpack("<HH", header[26:30])
        data = self._read(at + 30 + nlen + xlen, csize)
        if method == 8:
            data = zlib.decompress(data, -15)
        elif method != 0:
            raise ValueError(f"{name}: compression method {method}")
        if len(data) != usize:
            raise ValueError(f"{name}: {len(data)} bytes, expected {usize}")
        target.write_bytes(data)


def prepare_fsd50k(paths: Paths) -> None:
    """FSD50K (Fonseca et al., Zenodo 4060432): extract only the CC0 and CC BY clips, and write the attribution list
    (clip id, licence, Freesound uploader) that CC BY asks for, to <data>/fsd50k/attribution.tsv."""
    folder = paths.downloads / "fsd50k"
    target = paths.data / "fsd50k"
    done = target / ".fsd50k.done"
    if done.exists():
        LOG.info("prepare: FSD50K already extracted")
        return
    if not (folder / "FSD50K.dev_audio.zip").exists() or not (folder / "FSD50K.metadata.zip").exists():
        LOG.warning("prepare: FSD50K not downloaded; skipped")
        return
    target.mkdir(parents=True, exist_ok=True)
    info = {}
    with zipfile.ZipFile(folder / "FSD50K.metadata.zip") as archive:
        for member in archive.namelist():
            if member.endswith("_clips_info_FSD50K.json"):
                info.update(json.loads(archive.read(member)))
    counts: dict[str, int] = {}
    keep = {}
    for clip, meta in info.items():
        licence = meta.get("license", "")
        counts[licence] = counts.get(licence, 0) + 1
        if any(mark in licence for mark in FSD50K_KEEP):
            keep[str(clip)] = meta
    started = time.time()
    written = 0
    rows = ["clip_id\tlicense\tuploader\tfreesound_url"]
    for name in ("FSD50K.dev_audio.zip", "FSD50K.eval_audio.zip"):
        archive = SplitZip(folder / name)
        for entry in archive.entries:
            clip = Path(entry[0]).stem
            if not entry[0].endswith(".wav") or clip not in keep:
                continue
            out = target / f"{clip}.wav"
            if not out.exists():
                archive.extract(entry, out)
            written += 1
            meta = keep[clip]
            rows.append(f"{clip}\t{meta.get('license', '')}\t{meta.get('uploader', '')}\thttps://freesound.org/s/{clip}/")
    (target / "attribution.tsv").write_text("\n".join(rows) + "\n", encoding="utf-8")
    (target / "licences.json").write_text(json.dumps(counts, indent=1), encoding="utf-8")
    done.write_text(f"{written} clips kept of {len(info)}, {time.time() - started:.0f} s\n", encoding="utf-8")
    LOG.info("prepare: FSD50K %s of %s clips kept (CC0, CC BY); licences %s", written, len(info), counts)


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
    prepare_fsd50k(paths)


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
    negatives = ADVERSARIAL_BY.get(variant, ADVERSARIAL)
    synthesise(paths, negatives, paths.clip_dir(variant, "adversarial_train"), COUNTS["adversarial_train"],
               batch_size, SEED + 3, 0.98)
    synthesise(paths, negatives, paths.clip_dir(variant, "adversarial_test"), COUNTS["adversarial_test"], batch_size,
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


def background_paths(paths: Paths, variant: str = "okay") -> list[str]:
    """Noise and music from MUSAN, plus a sample of LibriSpeech speech for babble, mixed behind the clips; round 2 adds
    the FSD50K CC0 / CC BY clips (sound events of every kind)."""
    noise = [str(p) for p in (paths.data / "musan" / "noise").rglob("*.wav")]
    music = [str(p) for p in (paths.data / "musan" / "music").rglob("*.wav")]
    speech = sorted(str(p) for p in (paths.data / "LibriSpeech" / "train-clean-100").rglob("*.flac"))
    rng = random.Random(SEED)
    speech = rng.sample(speech, min(3000, len(speech)))
    if not noise or not music:
        raise FileNotFoundError("MUSAN is not extracted; run the prepare stage")
    sounds = fsd50k_backgrounds(paths) if variant in ROUND2 else []
    if variant in ROUND2 and not sounds:
        raise FileNotFoundError("FSD50K is not extracted; run the prepare stage")
    return noise + music + speech + sounds


def fsd50k_backgrounds(paths: Paths) -> list[str]:
    """The FSD50K clips of at least 3 s, as backgrounds. torch-audiomentations' AddBackgroundNoise reads a window of
    the clip at its own rate and fails (ValueError) when a short 44.1 kHz clip is a few samples too short after
    rounding; 3 s leaves room for the 2 s window. The list is cached in <data>/fsd50k/backgrounds.txt. Every clip,
    short ones included, still goes into the negative features."""
    import soundfile

    folder = paths.data / "fsd50k"
    cache = folder / "backgrounds.txt"
    if cache.exists():
        return [line for line in cache.read_text(encoding="utf-8").splitlines() if line]
    keep = []
    for path in sorted(folder.glob("*.wav")):
        try:
            meta = soundfile.info(str(path))
        except Exception:
            continue
        if meta.frames >= 3 * meta.samplerate:
            keep.append(str(path))
    cache.write_text("\n".join(keep) + "\n", encoding="utf-8")
    LOG.info("features: %s FSD50K clips of 3 s or more as backgrounds", len(keep))
    return keep


def augmented_features(paths: Paths, clips: list[str], output: Path, rounds: int, variant: str = "okay") -> None:
    if output.exists():
        LOG.info("features: %s exists; skipped", output.name)
        return
    _install_acoustics_shim()
    _install_torchaudio_shim()
    from openwakeword.data import augment_clips

    output.parent.mkdir(parents=True, exist_ok=True)
    rirs = [str(p) for p in paths.rir.glob("*.wav")]
    backgrounds = background_paths(paths, variant)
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
        augmented_features(paths, clips, paths.feature_file(variant, kind), rounds, variant)


# ---------------------------------------------------------------------------------------------------------------------
# negatives
# ---------------------------------------------------------------------------------------------------------------------

def _read_audio(path: Path) -> np.ndarray:
    import soundfile

    data, rate = soundfile.read(str(path), dtype="float32", always_2d=True)
    mono = data.mean(axis=1)
    mono = _resample(mono, rate) if rate != SR else mono
    return np.clip(mono * 32767, -32768, 32767).astype(np.int16)


def _chunks(files: Iterable[Path], batch: int, pad_short: bool = False) -> Iterator[np.ndarray]:
    """Non-overlapping 2.0 s windows of every file, in batches (the last partial window of a file is dropped).
    pad_short: a file shorter than one window (most FSD50K clips are 0.3 to 30 s) is centred in silence instead of
    dropped, when it lasts at least 0.3 s."""
    pending: list[np.ndarray] = []
    for path in files:
        try:
            audio = _read_audio(path)
        except Exception as error:  # a damaged file is skipped, not fatal
            LOG.warning("negatives: %s unreadable (%s)", path, error)
            continue
        if pad_short and 4800 <= len(audio) < TOTAL_LENGTH:
            lead = (TOTAL_LENGTH - len(audio)) // 2
            audio = np.pad(audio, (lead, TOTAL_LENGTH - len(audio) - lead))
        for start in range(0, len(audio) - TOTAL_LENGTH + 1, TOTAL_LENGTH):
            pending.append(audio[start:start + TOTAL_LENGTH])
            if len(pending) == batch:
                yield np.stack(pending)
                pending = []
    if pending:
        yield np.stack(pending)


def stream_features(paths: Paths, name: str, files: list[Path], pad_short: bool = False) -> Path:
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
    n_total = max(64, int(seconds // (TOTAL_LENGTH / SR)) + 64 + (len(files) if pad_short else 0))
    LOG.info("negatives: %s, %s files, %.1f h", name, len(files), seconds / 3600)
    _compute(_chunks(files, 256, pad_short), n_total, output)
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
    sounds = sorted((paths.data / "fsd50k").glob("*.wav"))
    if sounds:
        stream_features(paths, "fsd50k", sounds, pad_short=True)
    else:
        LOG.warning("negatives: FSD50K not extracted; skipped")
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
    negative_files = {path.stem: str(path) for path in sorted(paths.features.glob("negative_*.npy"))
                      if variant in ROUND2 or path.stem != "negative_fsd50k"}
    if not negative_files:
        raise FileNotFoundError("no negative features; run the negatives stage")
    feature_files = dict(negative_files)
    feature_files["positive"] = str(paths.feature_file(variant, "positive_train"))
    feature_files["adversarial_negative"] = str(paths.feature_file(variant, "adversarial_train"))
    window = int(np.load(feature_files["positive"], mmap_mode="r").shape[1])
    # Batch: about 1,800 negative windows (LibriSpeech speech weighted over music and noise), 100 sound-alikes and
    # 100 positives, as openWakeWord's example config (1,024 / 50 / 50) scaled to the larger GPU.
    per_class = {"positive": 100, "adversarial_negative": 100}
    weights = {"negative_musan": 300, "negative_fsd50k": 600}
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
    parser.add_argument("--phrase", default="", help='any wake phrase, e.g. "yo krakora"; overrides --variant '
                        '(variant phrase_<words>, round-2 data)')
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
    if args.phrase:
        args.variant = register_phrase(args.phrase)
        LOG.info("phrase %r -> variant %s: %s positive forms, %s negative phrases", args.phrase, args.variant,
                 len(POSITIVE[args.variant]), len(ADVERSARIAL_BY[args.variant]))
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
