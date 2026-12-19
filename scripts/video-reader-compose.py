"""Compose and master HUD Desk Reader Tour (16:9 4K) and a draft 9:16 Short (superseded by the reader-short worker).

Outputs under .local/video/reader/:
  - 16:9 Master Tour (3840x2160, 30 fps, H.264 High crf 10, BT.709, aac_mf 320k):
      * hud-desk-reader-tour-silent.mp4
      * hud-desk-reader-tour-music.mp4        (-14.0 LUFS)
      * hud-desk-reader-tour-narrated.mp4     (Noah voice + spectral-ducked music + UI SFX, ~-14.0 LUFS)
      * hud-desk-reader-tour-1080p.mp4        (1080p Telegram/preview copy)
      * contact/tour-contact-sheet.png
  - 9:16 Portrait Short (1080x1920, 30 fps, rendered by HyperFrames -> mastered here):
      * hud-desk-reader-short-silent.mp4      (from HyperFrames delivery render)
      * hud-desk-reader-short-music.mp4       (-14.0 LUFS + tactile beat SFX)
      * hud-desk-reader-short-narrated.mp4    (Noah voice + spectral-ducked music + tactile beat SFX, ~-14.0 LUFS)
  - master-report.json (durations, voice margins, loudness LUFS/dBTP, blank-frame scan)

Usage:
  python scripts/video-reader-compose.py --tour              render/join 16:9 tour scenes + mix
  python scripts/video-reader-compose.py --tour --mix-only   re-mix 16:9 tour audio only (fast!)
  python scripts/video-reader-compose.py --short-mix         mix audio onto HyperFrames 9:16 silent render
  python scripts/video-reader-compose.py --all               do tour + short mix
"""
from __future__ import annotations

import argparse
import json
import math
import os
import re
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

FPS = 30
BLOCK = 16  # 16 frames = 0.533333 s = exact 25 AAC frames at 48 kHz
SR = 48000
TOUR_LEAD = 0.25
TOUR_TAIL = 0.40
SHORT_LEAD = 0.20
SHORT_TAIL = 0.30
SHORT_MAX_SEC = 58.0
TARGET_LUFS = -14.0
GREEN = (34, 212, 110)

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / ".local" / "video" / "reader"
CAP = OUT / "capture"
NARR_DIR = OUT / "narration"
SCENES_DIR = OUT / "scenes-tour"
CONTACT_DIR = OUT / "contact"

BOLD = ["segoeuib.ttf", "DejaVuSans-Bold.ttf"]
REGULAR = ["segoeui.ttf", "DejaVuSans.ttf"]
MONO = ["consolab.ttf", "DejaVuSansMono-Bold.ttf"]


def log(msg: str) -> None:
    print(f"[reader-compose] {msg}", flush=True)


def find_main_checkout() -> Path:
    try:
        common = subprocess.check_output(
            ["git", "rev-parse", "--path-format=absolute", "--git-common-dir"],
            cwd=str(ROOT), text=True,
        ).strip()
        return Path(common).parent
    except Exception:
        return ROOT


MAIN_ROOT = find_main_checkout()


def find_ffmpeg() -> str:
    if os.environ.get("FFMPEG"):
        return os.environ["FFMPEG"]
    for cand in [Path.home() / ".local" / "bin" / "ffmpeg.exe", Path("ffmpeg")]:
        if cand.exists():
            return str(cand)
    return "ffmpeg"


FFMPEG = find_ffmpeg()


def ffprobe_path() -> str:
    p = Path(FFMPEG)
    if p.parent != Path("."):
        return str(p.with_name("ffprobe.exe" if p.suffix.lower() == ".exe" else "ffprobe"))
    return "ffprobe"


def probe_seconds(path: Path) -> float:
    r = subprocess.run(
        [ffprobe_path(), "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        capture_output=True, text=True, check=True,
    )
    return float(r.stdout.strip())


def has_aac_mf() -> bool:
    out = subprocess.run([FFMPEG, "-hide_banner", "-encoders"], capture_output=True, text=True).stdout
    return "aac_mf" in out


def font(names: list[str], size: int) -> ImageFont.FreeTypeFont:
    folders = [Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts", Path("/usr/share/fonts/truetype/dejavu")]
    for name in names:
        for folder in folders:
            p = folder / name
            if p.exists():
                return ImageFont.truetype(str(p), size)
    return ImageFont.load_default(size)


def frames_for(seconds: float) -> int:
    return max(BLOCK, math.ceil(seconds * FPS / BLOCK) * BLOCK)


def decode_audio(path: Path, ch: int = 2, hq_resample: bool = False) -> np.ndarray:
    cmd = [FFMPEG, "-v", "error", "-i", str(path)]
    if hq_resample:
        cmd += ["-af", f"aresample={SR}:resampler=soxr:precision=28"]
    cmd += ["-ac", str(ch), "-ar", str(SR), "-f", "f32le", "-"]
    raw = subprocess.run(cmd, capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, ch).astype(np.float64)


def measure_audio(x: np.ndarray) -> tuple[float, float]:
    err = subprocess.run(
        [FFMPEG, "-v", "info", "-f", "f32le", "-ar", str(SR), "-ac", str(x.shape[1]), "-i", "-",
         "-af", "ebur128=peak=true", "-f", "null", "-"],
        input=x.astype("<f4").tobytes(), capture_output=True,
    ).stderr.decode("utf-8", errors="ignore")
    lufs = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", err)[-1])
    peak = float(re.findall(r"Peak:\s+(-?[\d.]+) dBFS", err)[-1])
    return lufs, peak


def find_music() -> Path:
    for p in [
        OUT / "music" / "orvien-electronic-corporate-612068.mp3",
        MAIN_ROOT / ".local" / "video" / "1.0.233" / "music" / "orvien-electronic-corporate-612068.mp3",
        MAIN_ROOT / ".local" / "video" / "1.0.300" / "music" / "orvien-electronic-corporate-612068.mp3",
    ]:
        if p.exists():
            return p
    raise FileNotFoundError("Missing Pixabay music track orvien-electronic-corporate-612068.mp3")


def find_bg_video() -> Path:
    for p in [
        OUT / "background" / "conference-room-level.mp4",
        MAIN_ROOT / ".local" / "video" / "background" / "conference-room-level.mp4",
        MAIN_ROOT / ".local" / "video" / "background" / "conference-room.mp4",
    ]:
        if p.exists():
            return p
    raise FileNotFoundError("Missing conference-room background video")


# ---- Synthesized tactile UI SFX (deterministic, subtle, non-fatiguing) ---------------------------------------------
def sfx_click(amp: float = 0.14) -> np.ndarray:
    """Short crisp tactile tap click (22 ms)."""
    n = int(SR * 0.022)
    t = np.arange(n, dtype=np.float64) / SR
    env = np.exp(-t * 240.0)
    sig = (0.65 * np.sin(2 * np.pi * 1650 * t) + 0.35 * np.sin(2 * np.pi * 3100 * t)) * env * amp
    return np.column_stack([sig, sig])


def sfx_whoosh(amp: float = 0.085) -> np.ndarray:
    """Soft low-pass air whoosh for page turns / scene transitions (150 ms)."""
    rng = np.random.default_rng(42)
    n = int(SR * 0.15)
    t = np.arange(n, dtype=np.float64) / SR
    noise = rng.standard_normal(n)
    # Simple moving-average low-pass filter for warm air texture
    k = 18
    smooth = np.convolve(noise, np.ones(k) / k, mode="same")
    env = np.sin(np.pi * t / 0.15) ** 1.6
    sig = smooth * env * amp
    return np.column_stack([sig, sig])


def sfx_chime(amp: float = 0.10) -> np.ndarray:
    """Gentle warm two-note harmonic pulse for Ask AI answer / Send confirmation (240 ms)."""
    n = int(SR * 0.24)
    t = np.arange(n, dtype=np.float64) / SR
    env = np.exp(-t * 14.0) * np.minimum(1.0, t / 0.008)
    sig = (0.6 * np.sin(2 * np.pi * 784 * t) + 0.4 * np.sin(2 * np.pi * 1175 * t)) * env * amp
    return np.column_stack([sig, sig])


def place_sfx(buf: np.ndarray, sfx: np.ndarray, at_sec: float) -> None:
    i0 = int(round(at_sec * SR))
    if i0 < 0 or i0 >= len(buf):
        return
    i1 = min(len(buf), i0 + len(sfx))
    buf[i0:i1] += sfx[: i1 - i0]


# ---- Background & Treatment B-Normal glasses compositing -----------------------------------------------------------
class DarkRoomBackground:
    """Blurred dark room backdrop with deeper contrast so G2 waveguide green pops cleanly."""
    SMALL_W = 960
    FADE = 1.0

    def __init__(self, width: int, height: int):
        self.width, self.height = width, height
        self.offset = 0.0
        bg_file = find_bg_video()
        self.sw = self.SMALL_W
        self.sh = round(self.sw * height / width)
        self.sh -= self.sh % 2
        vf = (
            f"scale={self.sw}:{self.sh}:force_original_aspect_ratio=increase,"
            f"crop={self.sw}:{self.sh},gblur=sigma=16,eq=brightness=-0.10:saturation=0.55,fps={FPS}"
        )
        data = subprocess.run(
            [FFMPEG, "-v", "error", "-i", str(bg_file), "-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
            capture_output=True, check=True,
        ).stdout
        self.clip = np.frombuffer(data, dtype=np.uint8).reshape(-1, self.sh, self.sw, 3)
        # Deeper cool-dark room multiplier (vs 0.72 in 1.0.300) for stronger green contrast
        self.clip_f = self.clip.astype(np.float32) * 0.48
        log(f"backdrop {width}x{height}: {bg_file.name} ({len(self.clip)} frames)")

    def start_scene(self, index: int) -> None:
        self.offset = (index * 5.9) % (len(self.clip) / FPS)

    def frame_u8(self, t: float, small_mask: np.ndarray | float) -> np.ndarray:
        n = len(self.clip_f)
        length, fade = n / FPS, self.FADE
        s = self.offset + t
        while s >= length:
            s -= length - fade
        i = min(n - 1, int(s * FPS))
        small = self.clip_f[i]
        if s >= length - fade:
            w = (s - (length - fade)) / fade
            j = min(n - 1, int((s - (length - fade)) * FPS))
            small = small * (1.0 - w) + self.clip_f[j] * w
        masked = np.clip(small * small_mask, 0.0, 255.0).astype(np.uint8)
        return cv2.resize(masked, (self.width, self.height), interpolation=cv2.INTER_LINEAR)


def glasses_light_b(path: Path, scale: int) -> np.ndarray:
    """Treatment B-Normal (Eugene's pick): flatten RGBA on black, Lanczos upscale, peak 0.92, true black."""
    rgba = Image.open(path).convert("RGBA")
    black = Image.new("RGBA", rgba.size, (0, 0, 0, 255))
    black.alpha_composite(rgba)
    src = np.asarray(black.convert("RGB"), dtype=np.float32) / 255.0
    tw, th = rgba.width * scale, rgba.height * scale
    up = np.clip(cv2.resize(src, (tw, th), interpolation=cv2.INTER_LANCZOS4), 0.0, 1.0)
    return np.clip(up * 0.92 * 255.0, 0.0, 255.0).astype(np.uint8)


def screen_blend_inplace(region: np.ndarray, light: np.ndarray) -> None:
    r16 = region.astype(np.uint16)
    l16 = light.astype(np.uint16)
    region[:] = (r16 + l16 - (r16 * l16 + 127) // 255).astype(np.uint8)


def alpha_paste(canvas: np.ndarray, overlay: Image.Image, x: int, y: int, alpha_mult: float = 1.0) -> None:
    if alpha_mult <= 0.01:
        return
    ov = np.asarray(overlay, dtype=np.uint8)
    h, w = ov.shape[:2]
    H, W = canvas.shape[:2]
    x0, y0 = max(0, x), max(0, y)
    x1, y1 = min(W, x + w), min(H, y + h)
    if x1 <= x0 or y1 <= y0:
        return
    sub_ov = ov[y0 - y : y1 - y, x0 - x : x1 - x]
    a = (sub_ov[:, :, 3:4].astype(np.float32) / 255.0) * alpha_mult
    reg = canvas[y0:y1, x0:x1].astype(np.float32)
    canvas[y0:y1, x0:x1] = np.clip(reg * (1.0 - a) + sub_ov[:, :, :3].astype(np.float32) * a, 0, 255).astype(np.uint8)


def dark_mask_small(full_w: int, full_h: int, sw: int, sh: int, box: tuple[int, int, int, int], strength: float = 0.62) -> np.ndarray:
    sx, sy = sw / full_w, sh / full_h
    pad = round(34 * sx * (full_w / 1920.0))
    rad = max(4, round(56 * sx * (full_w / 1920.0)))
    blur = max(2.0, 38.0 * sx * (full_w / 1920.0))
    x0, y0, x1, y1 = round(box[0] * sx), round(box[1] * sy), round(box[2] * sx), round(box[3] * sy)
    mask = Image.new("L", (sw, sh), 0)
    ImageDraw.Draw(mask).rounded_rectangle([x0 - pad, y0 - pad, x1 + pad, y1 + pad], radius=rad, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(radius=blur))
    m = np.asarray(mask, dtype=np.float32)[:, :, None] / 255.0
    return np.clip(1.0 - strength * m - 0.14, 0.08, 1.0)


def pill_box(text: str, face: ImageFont.FreeTypeFont, max_w: int, pad: tuple[int, int] = (34, 18),
             fill=(244, 246, 243, 255), box=(10, 14, 12, 220), border=(34, 212, 110, 120), radius: int = 24) -> Image.Image:
    words, lines, line = text.split(), [], ""
    for w in words:
        trial = (line + " " + w).strip()
        if face.getlength(trial) > max_w - 2 * pad[0] and line:
            lines.append(line)
            line = w
        else:
            line = trial
    if line:
        lines.append(line)
    ascent, descent = face.getmetrics()
    lh = ascent + descent + max(6, round(ascent * 0.15))
    width = int(max(face.getlength(l) for l in lines)) + 2 * pad[0]
    height = lh * len(lines) + 2 * pad[1]
    img = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, width - 1, height - 1], radius=min(radius, height // 2), fill=box, outline=border, width=3)
    for i, l in enumerate(lines):
        d.text(((width - face.getlength(l)) / 2, pad[1] + i * lh), l, font=face, fill=fill)
    return img


def render_phone_bezel(src_path: Path, target_h: int) -> Image.Image:
    src = Image.open(src_path).convert("RGB")
    scale = target_h / src.height
    tw = int(round(src.width * scale))
    inner = src.resize((tw, target_h), Image.Resampling.LANCZOS)
    pad = max(12, target_h // 90)
    rad = max(36, target_h // 22)
    outer = Image.new("RGBA", (tw + 2 * pad, target_h + 2 * pad), (0, 0, 0, 0))
    d = ImageDraw.Draw(outer)
    d.rounded_rectangle([0, 0, outer.width - 1, outer.height - 1], radius=rad + pad // 2, fill=(18, 24, 21, 255), outline=(44, 72, 56, 255), width=4)
    mask = Image.new("L", (tw, target_h), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, tw - 1, target_h - 1], radius=rad, fill=255)
    outer.paste(inner, (pad, pad), mask)
    return outer


def ease_out_cubic(p: float) -> float:
    p = max(0.0, min(1.0, p))
    return 1.0 - (1.0 - p) ** 3


# ---- Tour 17 Scene Definitions (R01-R17, matching storyboard-reader.md & narration-reader.md) ---------------------
TOUR_SCENES = [
    {"id": "R01", "chapter": "Reader", "target": 6.0, "kind": "title", "cap": "R01",
     "caption": "The Reader — newspapers, books & PDFs on G2", "note": ""},
    {"id": "R02", "chapter": "Clipping", "target": 8.0, "kind": "android",
     "stills": [
         "store/screenshots/50-share-android-menu.png",
         "store/screenshots/51-share-android-sheet.png",
         "store/screenshots/52-share-android-added.png",
         ".local/video/reader/capture/R02/p00000.png",
     ],
     "captions": ["Android: Share", "Android: Pick HUD Desk", "Android: Sent to HUD Desk", "Any phone: paste the link"],
     "note": "Invented demo page (public domain, 1897)."},
    {"id": "R03", "chapter": "Clipping", "target": 6.0, "kind": "chrome_click",
     "stills": ["store/screenshots/53-share-chrome-button.png", "store/screenshots/54-share-chrome-menu.png"],
     "captions": ["On the desktop: one click on the Chrome extension"], "note": "Demo page (public domain, 1897)."},
    {"id": "R04", "chapter": "Clipping", "target": 5.0, "kind": "live", "cap": "R04",
     "captions": ["Ctrl+4 · It arrives in Clipped"], "note": ""},
    {"id": "R05", "chapter": "Newspapers", "target": 7.0, "kind": "live", "cap": "R05", "phone": True,
     "captions": ["Tap the tab row", "Feed: your papers, paid or free"], "note": "Invented papers."},
    {"id": "R06", "chapter": "Newspapers", "target": 8.5, "kind": "live", "cap": "R06",
     "captions": ["Your PC's Chrome fetches them in the background", "A paper's headlines: / ready, - read"], "note": "Invented papers. Feeds refresh every 30 min, one article at a time."},
    {"id": "R07", "chapter": "Newspapers", "target": 9.0, "kind": "live", "cap": "R07",
     "captions": ["The full article, fetched ahead", "Swipe: page by page", "Swipe: page by page"], "note": "Invented paper."},
    {"id": "R08", "chapter": "Newspapers", "target": 8.0, "kind": "live", "cap": "R08",
     "captions": ["Double tap: back to the headlines", "The next story", "Read the paper through", "Or J on a keyboard"], "note": "Invented paper."},
    {"id": "R09", "chapter": "Books", "target": 10.0, "kind": "live", "cap": "R09",
     "captions": ["PC Library · Books", "The Wealth of Nations", "Hold, then Contents", "Chapter I: Of the Division of Labour", "The pin factory"], "note": "Public-domain book: Adam Smith, 1776."},
    {"id": "R10", "chapter": "Ask AI", "target": 14.0, "kind": "live", "cap": "R10",
     "captions": ["Hold, then Ask AI", "Local model or cloud subscription", "Ask about joint-stock companies", "Long document: the most relevant excerpts", "Real answer on screen"], "note": "Public-domain book: Adam Smith, 1776. Answer from a local model on this PC."},
    {"id": "R11", "chapter": "Ask AI", "target": 18.0, "kind": "live", "cap": "R11", "answer_at": 10.20,
     "captions": ["PC Library · Monetary Policy Report (77 pp.)", "Go to the Summary (page 9)", "Hold, then Ask AI", "Ask how high inflation is", "Real answer: 4.1% PCE, 3.4% core, pages cited"], "note": "Federal Reserve Board, Monetary Policy Report, July 2026 (public domain). Answer from a local model on this PC."},
    {"id": "R12", "chapter": "Offline", "target": 6.0, "kind": "live", "cap": "R12", "phone": True,
     "captions": ["Hold, then Keep on phone"], "note": "Copy stored locally on your phone."},
    {"id": "R13", "chapter": "Offline", "target": 12.0, "kind": "offline", "cap": "R13", "phone": True,
     "captions": ["Airplane mode · No internet, no PC", "Saved papers on the phone (Blex Mono)", "76 ready articles stored on the phone"], "note": "Real offline capture — bridge unreachable."},
    {"id": "R14", "chapter": "Offline", "target": 7.0, "kind": "live", "cap": "R14",
     "captions": ["Open the report offline", "Swipe pages offline", "Contents still works offline", "Ask AI: This needs your PC"], "note": "Real offline capture — bridge unreachable."},
    {"id": "R15", "chapter": "Sharing", "target": 11.0, "kind": "live", "cap": "R15",
     "captions": ["Back online · Send to a chat", "Pick Jo · Review the attachment", "Tap to send (demo)"], "note": "Demo: nothing is sent."},
    {"id": "R16", "chapter": "Sharing", "target": 10.0, "kind": "live", "cap": "R16",
     "captions": ["Hold to talk in Jo's chat", "Local Whisper turns voice into text", "Tap to send (demo)"], "note": "Local Whisper transcript. Demo: nothing is sent."},
    {"id": "R17", "chapter": "HUD Desk", "target": 5.0, "kind": "outro",
     "caption": "Find HUD Desk on Even Hub", "note": ""},
]


def effective_tour_duration(sc: dict) -> float:
    dur = float(sc["target"])
    if sc["id"] == "R11" and (NARR_DIR / "scene-R11a.mp3").exists() and (NARR_DIR / "scene-R11b.mp3").exists():
        va = probe_seconds(NARR_DIR / "scene-R11a.mp3")
        vb = probe_seconds(NARR_DIR / "scene-R11b.mp3")
        ans_at = max(float(sc.get("answer_at", 10.20)), va + TOUR_LEAD + 0.50)
        dur = max(dur, ans_at + 0.15 + vb + TOUR_TAIL)
        return frames_for(dur) / FPS
    narr = NARR_DIR / f"scene-{sc['id']}.mp3"
    if narr.exists():
        vlen = probe_seconds(narr)
        dur = max(dur, vlen + TOUR_LEAD + TOUR_TAIL)
    return frames_for(dur) / FPS


def filter_valid_frames(sdir: Path, frames: list[dict], max_keep: int = 36) -> list[dict]:
    """Filter out blank transient frames and cap huge typing bursts while keeping first, last, and key frames."""
    good = []
    for f in frames:
        im = Image.open(sdir / f["file"]).convert("RGBA")
        arr = np.asarray(im)
        if arr[:, :, 3].max() > 0 and arr[:, :, :3].max() > 4:
            good.append(f)
    good = good or frames
    if len(good) <= max_keep:
        return good
    idxs = sorted(set([0, len(good) - 1] + [int(round(i * (len(good) - 1) / (max_keep - 1))) for i in range(max_keep)]))
    return [good[i] for i in idxs]


def encode_scene_clip(sc: dict, idx: int, bg: DarkRoomBackground, width: int = 3840, height: int = 2160, resume: bool = False) -> tuple[Path, float, list[tuple[float, str]]]:
    """Render one Tour scene clip to H.264 High crf 10, 30 fps, closed GOP 30, BT.709, silent AAC."""
    SCENES_DIR.mkdir(parents=True, exist_ok=True)
    out_mp4 = SCENES_DIR / f"{sc['id']}.mp4"
    dur = effective_tour_duration(sc)
    sfx_marks: list[tuple[float, str]] = [(0.02, "whoosh")]
    if resume and out_mp4.exists() and out_mp4.stat().st_size > 50000 and abs(probe_seconds(out_mp4) - dur) < 0.15:
        log(f"scene {sc['id']}: reused existing {out_mp4.name} ({dur:.2f}s)")
        return out_mp4, dur, sfx_marks
    nframes = int(round(dur * FPS))
    u = width / 1920.0
    bg.start_scene(idx)

    f_chap = font(MONO, int(24 * u))
    f_cap = font(BOLD, int(34 * u))
    f_note = font(REGULAR, int(22 * u))
    f_title = font(BOLD, int(86 * u))
    f_sub = font(REGULAR, int(38 * u))
    f_mono = font(MONO, int(30 * u))

    chap_img = pill_box(sc["chapter"].upper(), f_chap, int(480 * u), pad=(int(22 * u), int(10 * u)),
                        fill=(110, 248, 165, 255), box=(10, 18, 14, 210), border=(34, 212, 110, 110), radius=int(14 * u))
    note_img = None
    if sc.get("note"):
        note_img = pill_box(sc["note"], f_note, int(1300 * u), pad=(int(20 * u), int(8 * u)),
                            fill=(185, 198, 190, 255), box=(8, 11, 10, 190), border=(40, 56, 48, 90), radius=int(12 * u))

    # Pre-load visual assets per scene kind
    kind = sc["kind"]
    g_scale = int(6 * (width / 3840)) if not sc.get("phone") else int(4 * (width / 3840))
    gw, gh = 576 * g_scale, 288 * g_scale
    if sc.get("phone"):
        gx = int(120 * u)
        gy = (height - gh) // 2 - int(24 * u)
        px = gx + gw + int(76 * u)
    else:
        gx = (width - gw) // 2
        gy = (height - gh) // 2 - int(28 * u)
        px = 0
    mask = dark_mask_small(width, height, bg.sw, bg.sh, (gx, gy, gx + gw, gy + gh))

    live_frames = []
    phone_frames = []
    live_events = []
    cap_imgs = []
    if kind in ("title", "live", "offline"):
        sdir = CAP / sc["cap"]
        m = json.loads((sdir / "manifest.json").read_text(encoding="utf-8"))
        raw_g = filter_valid_frames(sdir, m["frames"])
        g_end = max(m["end"] / 1000.0, 0.5)
        # Precompute glasses Treatment B frames (deduped by file)
        cache_g: dict[str, np.ndarray] = {}
        ans_at = float(sc.get("answer_at", 0.0))
        if ans_at > 0.0:
            # Two-phase sync (R11): map pre-answer capture (PDF + Summary + Ask AI + Thinking...) across [0 .. ans_at],
            # then snap to the real LLM answer frame at exact ans_at so scene-R11b.mp3 speaks ONLY over the answer.
            all_valid = [f for f in m["frames"] if (sdir / f["file"]).exists()]
            pre_raw = [f for f in all_valid if f["t"] < 31600]
            ans_raw = [f for f in all_valid if f["t"] >= 31600] or [all_valid[-1]]
            pre_keep = filter_valid_frames(sdir, pre_raw, max_keep=32) if pre_raw else []
            pre_end = max((pre_raw[-1]["t"] / 1000.0) if pre_raw else 1.0, 0.5)
            split_p = min(0.85, ans_at / dur)
            for f in pre_keep:
                if f["file"] not in cache_g:
                    cache_g[f["file"]] = glasses_light_b(sdir / f["file"], g_scale)
                live_frames.append(((f["t"] / 1000.0 / pre_end) * (split_p - 0.015), cache_g[f["file"]]))
            ans_file = ans_raw[-1]["file"]
            cache_g[ans_file] = glasses_light_b(sdir / ans_file, g_scale)
            live_frames.append((split_p, cache_g[ans_file]))
            sfx_marks.append((ans_at, "chime"))
        else:
            for f in raw_g:
                if f["file"] not in cache_g:
                    cache_g[f["file"]] = glasses_light_b(sdir / f["file"], g_scale)
                live_frames.append((f["t"] / 1000.0 / g_end, cache_g[f["file"]]))
        if sc.get("phone") and m.get("phone"):
            cache_p: dict[str, Image.Image] = {}
            ph_h = int(860 * u)
            for pf in m["phone"]:
                if pf["file"] not in cache_p:
                    cache_p[pf["file"]] = render_phone_bezel(sdir / pf["file"], ph_h)
                phone_frames.append((pf["t"] / 1000.0 / g_end, cache_p[pf["file"]]))
        live_events = m.get("events", [])
        # Add subtle SFX on real recorded event transitions
        for ev_i, ev in enumerate(live_events):
            et = (ev["t"] / 1000.0 / g_end) * dur
            if 0.25 < et < dur - 0.3:
                badge = ev.get("badge", "")
                if "down" in badge or "up" in badge or "double" in badge:
                    sfx_marks.append((et, "whoosh"))
                elif "Enter" in badge or sc["id"] in ("R10", "R11", "R15", "R16") and ev_i == len(live_events) - 1:
                    sfx_marks.append((et, "chime"))
                else:
                    sfx_marks.append((et, "click"))
        caps = sc.get("captions") or ([sc["caption"]] if sc.get("caption") else [])
        cap_imgs = [pill_box(c, f_cap, int(1520 * u), pad=(int(34 * u), int(16 * u))) for c in caps]

    still_imgs = []
    chrome_pre = None
    chrome_post = None
    if kind == "chrome_click":
        caps = sc["captions"]
        cap_imgs = [pill_box(c, f_cap, int(1520 * u), pad=(int(34 * u), int(16 * u))) for c in caps]
        chrome_post = Image.open(ROOT / sc["stills"][0]).convert("RGB")  # 1130x625 real post-click (OK badge + Sent toast)
        src54 = Image.open(ROOT / sc["stills"][1]).convert("RGB")
        # Build real pre-click state on the exact 1130x625 capture: un-badged [>_] icon from 54 + clean page top margin
        chrome_pre = chrome_post.copy()
        # Locate un-badged [>_] icon in 54 (around x=890..918, y=13..41) and align cleanly onto 53's icon slot (900..926, 13..39)
        a54 = np.asarray(src54)
        bg54 = a54[10, 750].astype(int)
        sub54 = a54[10:42, 880:930]
        ys54, xs54 = np.where(np.abs(sub54.astype(int) - bg54).max(axis=2) > 40)
        ic_x0 = 880 + int(xs54.min()) - 2
        ic_y0 = 10 + int(ys54.min()) - 2
        ic_x1 = 880 + int(xs54.max()) + 3
        ic_y1 = 10 + int(ys54.max()) + 3
        icon_clean = src54.crop((ic_x0, ic_y0, ic_x1, ic_y1))
        # Paint toolbar background over 53's badged icon slot (900..928, 12..40), then paste the un-badged real icon
        tb_bg = tuple(int(v) for v in np.asarray(chrome_post)[10, 750])
        ImageDraw.Draw(chrome_pre).rectangle([898, 12, 928, 40], fill=tb_bg)
        chrome_pre.paste(icon_clean, (912 - icon_clean.width // 2, 25 - icon_clean.height // 2))
        # Clear post-click toast area (pure black page margin before click)
        ImageDraw.Draw(chrome_pre).rectangle([0, 48, chrome_pre.width, 138], fill=(0, 0, 0))
        # Sync clean click SFX right on the narrated word "click" (1.44-1.68 s in clip + 0.25 s lead = 1.69-1.93 s)
        sfx_marks.append((1.72, "click_loud"))

    if kind in ("android", "chrome"):
        caps = sc["captions"]
        cap_imgs = [pill_box(c, f_cap, int(1520 * u), pad=(int(34 * u), int(16 * u))) for c in caps]
        for rel in sc["stills"]:
            p = ROOT / rel
            if kind == "android":
                still_imgs.append(render_phone_bezel(p, int(860 * u)))
            else:
                im = Image.open(p).convert("RGB")
                # Fit cleanly inside 1500*u x 820*u without ever cropping
                max_w, max_h = int(1500 * u), int(820 * u)
                sc_f = min(max_w / im.width, max_h / im.height)
                nw, nh = int(im.width * sc_f), int(im.height * sc_f)
                resized = im.resize((nw, nh), Image.Resampling.LANCZOS)
                pad = int(10 * u)
                card = Image.new("RGBA", (nw + 2 * pad, nh + 2 * pad), (0, 0, 0, 0))
                d = ImageDraw.Draw(card)
                d.rounded_rectangle([0, 0, card.width - 1, card.height - 1], radius=int(22 * u), fill=(18, 24, 21, 255), outline=(44, 72, 56, 255), width=4)
                card.paste(resized, (pad, pad))
                still_imgs.append(card)
        for si in range(1, len(still_imgs)):
            sfx_marks.append((dur * si / len(still_imgs), "click"))

    icon_img = None
    if kind == "outro":
        raw_ico = Image.open(ROOT / "store" / "icon" / "hud-desk-icon.png").convert("RGBA")
        isz = int(150 * u)
        ico_s = raw_ico.resize((isz, isz), Image.Resampling.NEAREST)
        tile = Image.new("RGBA", (isz + int(32 * u), isz + int(32 * u)), (0, 0, 0, 0))
        ImageDraw.Draw(tile).rounded_rectangle([0, 0, tile.width - 1, tile.height - 1], radius=int(32 * u), fill=(12, 18, 15, 255), outline=(34, 212, 110, 180), width=4)
        tile.alpha_composite(ico_s, (int(16 * u), int(16 * u)))
        icon_img = tile
        sfx_marks.append((0.15, "chime"))

    # Pre-build title overlay for R01 and Airplane card for R13
    title_card = None
    if kind == "title":
        title_card = pill_box("The Reader", f_title, int(1200 * u), pad=(int(54 * u), int(26 * u)),
                              fill=(244, 246, 243, 255), box=(8, 14, 11, 225), border=(34, 212, 110, 200), radius=int(28 * u))
    plane_card = None
    if kind == "offline":
        plane_card = pill_box("✈  Airplane mode  ·  No internet, no PC", f_sub, int(1400 * u), pad=(int(48 * u), int(28 * u)),
                              fill=(244, 246, 243, 255), box=(10, 24, 16, 245), border=(34, 212, 110, 220), radius=int(28 * u))

    cmd = [
        FFMPEG, "-y", "-v", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{width}x{height}", "-r", str(FPS), "-i", "-",
        "-f", "lavfi", "-t", f"{dur:.6f}", "-i", f"anullsrc=r={SR}:cl=stereo",
        "-c:v", "libx264", "-profile:v", "high", "-pix_fmt", "yuv420p", "-crf", "10", "-preset", "fast",
        "-g", str(FPS), "-keyint_min", str(FPS), "-sc_threshold", "0",
        "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
        "-c:a", "aac", "-b:a", "192k", "-shortest",
        str(out_mp4),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None

    mid_frame_saved = None
    for fi in range(nframes):
        t = fi / FPS
        p = t / dur
        frame = bg.frame_u8(t, mask if kind in ("title", "live", "offline") else 0.72)

        if kind in ("title", "live", "offline"):
            # For R13 offline, show 1.35 s Airplane mode transition banner before cutting into live offline capture
            if kind == "offline" and t < 1.35:
                a_in = ease_out_cubic(min(1.0, t / 0.25))
                alpha_paste(frame, plane_card, (width - plane_card.width) // 2, (height - plane_card.height) // 2, a_in)
            else:
                adj_p = p if kind != "offline" else max(0.0, (t - 1.35) / max(0.1, dur - 1.35))
                # Pick latest glasses frame at or before adj_p
                chosen_g = live_frames[0][1]
                for ft, g_arr in live_frames:
                    if ft <= adj_p + 0.001:
                        chosen_g = g_arr
                    else:
                        break
                screen_blend_inplace(frame[gy : gy + gh, gx : gx + gw], chosen_g)
                if phone_frames:
                    chosen_p = phone_frames[0][1]
                    for ft, p_img in phone_frames:
                        if ft <= adj_p + 0.001:
                            chosen_p = p_img
                        else:
                            break
                    py = (height - chosen_p.height) // 2 - int(16 * u)
                    alpha_paste(frame, chosen_p, px, py)

            if kind == "title" and t < 2.2:
                # Snappy kinetic title entrance (0-0.35s) and clean exit (1.8-2.2s) over live converting Clipped list
                ta = ease_out_cubic(min(1.0, t / 0.35)) * (1.0 - max(0.0, (t - 1.85) / 0.35))
                dy = int((1.0 - ease_out_cubic(min(1.0, t / 0.35))) * 30 * u)
                alpha_paste(frame, title_card, (width - title_card.width) // 2, (height - title_card.height) // 2 + dy, ta)

        elif kind == "chrome_click":
            # Desktop Chrome extension punch-in + animated cursor + Terminal Amber (#FFA028) click pulse + Sent reveal.
            # Narration: "On your computer, one [click @ 1.69-1.93s] on the Chrome [extension @ 2.69-2.97s] sends the page."
            click_t = 1.72
            post_t = 1.80
            # Zoom envelope: 1.0x -> 2.45x (0.30..1.30s), hold zoomed (1.30..3.15s), ease back to 1.0x (3.15..4.10s)
            if t < 0.30:
                zp = 0.0
            elif t < 1.30:
                zp = ease_out_cubic((t - 0.30) / 1.00)
            elif t < 3.15:
                zp = 1.0
            elif t < 4.10:
                zp = 1.0 - ease_out_cubic((t - 3.15) / 0.95)
            else:
                zp = 0.0
            zoom = 1.0 + 1.45 * zp
            src_im = chrome_post if t >= post_t else chrome_pre
            sw, sh = src_im.size  # 1130x625
            # Focus point in source coords: Chrome extension icon at (912, 25), framed comfortably with toolbar + URL bar
            cw = sw / zoom
            ch = sh / zoom
            # Anchor top-right cleanly while keeping icon prominent in upper-right-center of crop
            target_cx = 865.0
            target_cy = 108.0
            cx = (sw / 2.0) * (1.0 - zp) + target_cx * zp
            cy = (sh / 2.0) * (1.0 - zp) + target_cy * zp
            x0 = max(0.0, min(sw - cw, cx - cw / 2.0))
            y0 = max(0.0, min(sh - ch, cy - ch / 2.0))
            crop = src_im.crop((x0, y0, x0 + cw, y0 + ch))

            # Fit cleanly inside 1520*u x 840*u bezel card
            card_w, card_h = int(1520 * u), int(840 * u)
            sc_f = min(card_w / cw, card_h / ch)
            nw, nh = int(round(cw * sc_f)), int(round(ch * sc_f))
            resized = crop.resize((nw, nh), Image.Resampling.LANCZOS).convert("RGBA")

            # Helper: source coords -> resized card pixel coords
            def s2c(sx: float, sy: float) -> tuple[float, float]:
                return ((sx - x0) * sc_f, (sy - y0) * sc_f)

            ix, iy = s2c(912.0, 25.0)
            ov_c = Image.new("RGBA", (nw, nh), (0, 0, 0, 0))
            dc = ImageDraw.Draw(ov_c)

            # Subtle Terminal Amber (#FFA028) hover ring around extension icon before/during click
            if 1.10 <= t <= 3.30:
                ha = ease_out_cubic(min(1.0, (t - 1.10) / 0.25)) * (1.0 - max(0.0, (t - 2.95) / 0.35))
                rr = int(round(20.0 * sc_f))
                dc.rounded_rectangle(
                    [int(ix - rr), int(iy - rr), int(ix + rr), int(iy + rr)],
                    radius=max(6, int(8 * u)),
                    outline=(255, 160, 40, int(235 * ha)),
                    width=max(3, int(4 * u)),
                )

            # Terminal Amber (#FFA028) click pulse rings radiating cleanly at click_t (1.72s..2.40s)
            if click_t <= t <= click_t + 0.68:
                cp = (t - click_t) / 0.68
                for ring_i, delay in enumerate((0.0, 0.14)):
                    rp = max(0.0, min(1.0, (cp - delay) / (1.0 - delay)))
                    if rp <= 0.0:
                        continue
                    rad = (14.0 + 46.0 * ease_out_cubic(rp)) * sc_f
                    alpha = int(255 * (1.0 - rp) ** 1.35 * (0.95 if ring_i == 0 else 0.65))
                    dc.ellipse(
                        [ix - rad, iy - rad, ix + rad, iy + rad],
                        outline=(255, 160, 40, alpha),
                        width=max(3, int((5.5 - 2.5 * rp) * u)),
                    )

            # Subtle Terminal Amber highlight frame around "Sent to HUD Desk." toast after zoom-out (3.85..5.40s)
            if 3.85 <= t <= 5.45:
                ta = ease_out_cubic(min(1.0, (t - 3.85) / 0.22)) * (1.0 - max(0.0, (t - 4.95) / 0.50))
                tx0, ty0 = s2c(6.0, 50.0)
                tx1, ty1 = s2c(1122.0, 126.0)
                dc.rounded_rectangle(
                    [tx0, ty0, tx1, ty1],
                    radius=max(8, int(12 * u)),
                    outline=(255, 160, 40, int(210 * ta)),
                    width=max(3, int(3.5 * u)),
                )

            # Animated crisp desktop pointer cursor gliding to (912, 25), pressing at click_t, fading out by 2.95s
            if 0.55 <= t <= 2.95:
                if t < 1.62:
                    mp = ease_out_cubic((t - 0.55) / 1.07)
                    cur_sx = 740.0 + (912.0 - 740.0) * mp
                    cur_sy = 175.0 + (25.0 - 175.0) * mp
                else:
                    cur_sx, cur_sy = 912.0, 25.0
                cx_p, cy_p = s2c(cur_sx, cur_sy)
                press = 1.0 - 0.14 * math.sin(math.pi * min(1.0, max(0.0, (t - click_t) / 0.16))) if click_t <= t <= click_t + 0.16 else 1.0
                ca = ease_out_cubic(min(1.0, (t - 0.55) / 0.18)) * (1.0 - max(0.0, (t - 2.60) / 0.35))
                cs = 2.6 * u * press
                # Classic sharp arrow polygon anchored at tip (0, 0)
                pts_local = [(0, 0), (0, 24), (6.5, 18.5), (11.5, 29), (15.5, 27), (10.5, 16.5), (18, 16.5)]
                pts_sh = [(cx_p + px_l * cs + 2.5 * u, cy_p + py_l * cs + 3.0 * u) for px_l, py_l in pts_local]
                pts = [(cx_p + px_l * cs, cy_p + py_l * cs) for px_l, py_l in pts_local]
                dc.polygon(pts_sh, fill=(0, 0, 0, int(145 * ca)))
                dc.polygon(pts, fill=(255, 255, 255, int(255 * ca)), outline=(16, 18, 22, int(255 * ca)))

            resized.alpha_composite(ov_c)
            pad = int(10 * u)
            card = Image.new("RGBA", (nw + 2 * pad, nh + 2 * pad), (0, 0, 0, 0))
            d_card = ImageDraw.Draw(card)
            d_card.rounded_rectangle([0, 0, card.width - 1, card.height - 1], radius=int(22 * u),
                                     fill=(18, 22, 26, 255), outline=(66, 74, 86, 255), width=4)
            card.paste(resized.convert("RGB"), (pad, pad))
            alpha_paste(frame, card, (width - card.width) // 2, (height - card.height) // 2 - int(22 * u),
                        ease_out_cubic(min(1.0, t / 0.18)))

        elif kind in ("android", "chrome"):
            si = min(len(still_imgs) - 1, int(p * len(still_imgs)))
            seg_t = (t - si * (dur / len(still_imgs)))
            seg_d = dur / len(still_imgs)
            im = still_imgs[si]
            # Subtle 3.5% ease-out push-in on static stills
            zoom = 1.0 + 0.035 * ease_out_cubic(seg_t / max(0.1, seg_d))
            nw, nh = int(im.width * zoom), int(im.height * zoom)
            im_z = im.resize((nw, nh), Image.Resampling.BILINEAR)
            alpha_paste(frame, im_z, (width - nw) // 2, (height - nh) // 2 - int(22 * u), ease_out_cubic(min(1.0, seg_t / 0.18)))

        elif kind == "outro":
            a = ease_out_cubic(min(1.0, t / 0.35))
            cy = height // 2 - int(80 * u)
            alpha_paste(frame, icon_img, (width - icon_img.width) // 2, cy - icon_img.height - int(20 * u), a)
            ov = Image.new("RGBA", (width, height), (0, 0, 0, 0))
            d = ImageDraw.Draw(ov)
            t1 = "HUD Desk"
            t2 = "Free on Even Hub"
            t3 = "eugene8080.github.io/hud-desk"
            d.text(((width - f_title.getlength(t1)) / 2, cy + int(10 * u)), t1, font=f_title, fill=(244, 246, 243, int(255 * a)))
            d.text(((width - f_sub.getlength(t2)) / 2, cy + int(124 * u)), t2, font=f_sub, fill=(185, 200, 192, int(255 * a)))
            d.text(((width - f_mono.getlength(t3)) / 2, cy + int(196 * u)), t3, font=f_mono, fill=(34, 212, 110, int(255 * a)))
            alpha_paste(frame, ov, 0, 0, 1.0)

        # Top-left chapter badge + bottom kinetic caption + subtle credit note
        if kind != "outro":
            alpha_paste(frame, chap_img, int(68 * u), int(48 * u), ease_out_cubic(min(1.0, t / 0.20)))
            if cap_imgs:
                ans_at_cap = float(sc.get("answer_at", 0.0))
                if ans_at_cap > 0.0 and len(cap_imgs) >= 2:
                    if t >= ans_at_cap:
                        ci = len(cap_imgs) - 1
                        c_start = ans_at_cap
                    else:
                        n_pre = len(cap_imgs) - 1
                        ci = min(n_pre - 1, int((t / ans_at_cap) * n_pre))
                        c_start = ci * (ans_at_cap / n_pre)
                else:
                    ci = min(len(cap_imgs) - 1, int(p * len(cap_imgs)))
                    c_start = ci * (dur / len(cap_imgs))
                ct = t - c_start
                ca = ease_out_cubic(min(1.0, ct / 0.18))
                cdy = int((1.0 - ca) * 18 * u)
                c_img = cap_imgs[ci]
                alpha_paste(frame, c_img, (width - c_img.width) // 2, height - c_img.height - int(66 * u) + cdy, ca)
            if note_img:
                alpha_paste(frame, note_img, int(68 * u), height - note_img.height - int(20 * u), 0.92)

        # Fade in on R01, fade out on R17
        if sc["id"] == "R01" and t < 0.35:
            frame = (frame.astype(np.float32) * ease_out_cubic(t / 0.35)).astype(np.uint8)
        if sc["id"] == "R17" and t > dur - 0.55:
            frame = (frame.astype(np.float32) * max(0.0, (dur - t) / 0.55)).astype(np.uint8)

        if fi == int(nframes * (0.31 if kind == "chrome_click" else (0.75 if sc.get("answer_at") else 0.65))):
            mid_frame_saved = frame.copy()
        proc.stdin.write(frame.tobytes())

    proc.stdin.close()
    rc = proc.wait()
    if rc != 0:
        raise RuntimeError(f"ffmpeg encode failed for {sc['id']} (exit {rc})")
    if mid_frame_saved is not None:
        CONTACT_DIR.mkdir(parents=True, exist_ok=True)
        Image.fromarray(mid_frame_saved).resize((640, 360), Image.Resampling.LANCZOS).save(CONTACT_DIR / f"tour-{sc['id']}.png")
    log(f"scene {sc['id']}: {dur:.2f}s ({nframes} frames) -> {out_mp4.name}")
    return out_mp4, dur, sfx_marks


# ---- Spectral ducking + YouTube -14 LUFS mastering -----------------------------------------------------------------
def loop_music_to(music: np.ndarray, target_samples: int) -> np.ndarray:
    """Loop music seamlessly with 20 ms equal-power crossfades and gentle fade out."""
    out = np.zeros((target_samples, 2), dtype=np.float64)
    xf = int(0.020 * SR)
    # Trim ~1 s silent tail if any from source loop
    src = music[: max(SR * 10, len(music) - SR)]
    pos = 0
    while pos < target_samples:
        rem = target_samples - pos
        chunk = src[: min(len(src), rem)]
        if pos == 0:
            out[: len(chunk)] = chunk
        else:
            ov = min(xf, len(chunk), pos)
            t = np.linspace(0, np.pi / 2, ov)[:, None]
            out[pos - ov : pos] = out[pos - ov : pos] * np.cos(t) + chunk[:ov] * np.sin(t)
            end = min(target_samples, pos - ov + len(chunk))
            out[pos:end] = chunk[ov : ov + (end - pos)]
        pos += len(chunk) - xf if pos > 0 else len(chunk)
    # 1.2 s musical fade-out at end
    fo = min(int(1.2 * SR), target_samples)
    out[-fo:] *= np.linspace(1.0, 0.0, fo)[:, None]
    return out


def plain_sidechain_duck(bed: np.ndarray, voice_env: np.ndarray, duck_db: float = -13.5) -> np.ndarray:
    """Plain broadband sidechain ducking on the music bed only (zero spectral/FFT processing on voice)."""
    g_duck = 10 ** (duck_db / 20.0)
    gain = 1.0 - (1.0 - g_duck) * voice_env
    return bed * gain[:, None]


def build_voice_envelope(n: int, speech_spans: list[tuple[float, float]]) -> np.ndarray:
    """Smooth cosine-ramped ducking envelope: 0.20 s ramp down before speech, 0.55 s ramp up after."""
    env = np.zeros(n, dtype=np.float64)
    atk = int(0.20 * SR)
    rel = int(0.55 * SR)
    for s0, s1 in speech_spans:
        i0 = max(0, int(round(s0 * SR)) - atk)
        i1 = min(n, int(round(s0 * SR)))
        i2 = min(n, int(round(s1 * SR)))
        i3 = min(n, i2 + rel)
        if i1 > i0:
            ramp = 0.5 - 0.5 * np.cos(np.linspace(0.0, np.pi, i1 - i0))
            env[i0:i1] = np.maximum(env[i0:i1], ramp)
        if i2 > i1:
            env[i1:i2] = 1.0
        if i3 > i2:
            ramp = 0.5 + 0.5 * np.cos(np.linspace(0.0, np.pi, i3 - i2))
            env[i2:i3] = np.maximum(env[i2:i3], ramp)
    return env


def linear_peak_fit(x: np.ndarray, ceiling: float = 0.891) -> np.ndarray:
    """Pure linear gain trim only if peak exceeds ceiling (never waveshapes or distorts audio)."""
    peak = float(np.max(np.abs(x)))
    if peak <= ceiling or peak == 0.0:
        return x
    return x * (ceiling / peak)


def mux_audio(silent_video: Path, audio: np.ndarray, out_mp4: Path) -> tuple[float, float]:
    wav_tmp = out_mp4.with_suffix(".wav")
    # Write 24-bit PCM WAV master, then ONE final AAC encode at 320 kbps 48 kHz
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", "-c:a", "pcm_s24le", str(wav_tmp)],
        input=audio.astype("<f4").tobytes(), check=True,
    )
    codec = ["aac_mf", "-b:a", "320k", "-ar", str(SR)] if has_aac_mf() else ["aac", "-b:a", "320k", "-ar", str(SR)]
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-i", str(silent_video), "-i", str(wav_tmp),
         "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", *codec, "-movflags", "+faststart", "-shortest", str(out_mp4)],
        check=True,
    )
    lufs, peak = measure_audio(audio)
    log(f"mastered {out_mp4.name}: {lufs:.2f} LUFS, peak {peak:.2f} dBFS ({codec[0]} 320k 48kHz)")
    return lufs, peak


def master_cut(silent_mp4: Path, out_prefix: str, total_dur: float, sfx_marks: list[tuple[float, str]],
               narr_placements: list[tuple[str, float, float, Path]], lead: float) -> dict:
    """Produce -music.mp4 and (if narration MP3s exist) -narrated.mp4 with voice untouched except linear level."""
    n = int(round(total_dur * SR))
    music_raw = decode_audio(find_music(), ch=2, hq_resample=True)
    bed = loop_music_to(music_raw, n)

    # Normalize music-only bed linearly to -14.0 LUFS (never waveshape)
    m_lufs, _ = measure_audio(bed)
    bed_music_only = linear_peak_fit(bed * (10 ** ((TARGET_LUFS - m_lufs) / 20.0)), ceiling=0.891)

    # Build subtle tactile SFX stem
    sfx_stem = np.zeros((n, 2), dtype=np.float64)
    sfx_lib = {"click": sfx_click(), "click_loud": sfx_click(amp=0.28), "whoosh": sfx_whoosh(), "chime": sfx_chime()}
    for at_s, kind in sfx_marks:
        if kind in sfx_lib:
            place_sfx(sfx_stem, sfx_lib[kind], at_s)

    music_mix = linear_peak_fit(bed_music_only + sfx_stem * 0.70, ceiling=0.891)
    music_mp4 = OUT / f"{out_prefix}-music.mp4"
    m_final_lufs, m_final_peak = mux_audio(silent_mp4, music_mix, music_mp4)

    report = {
        "duration": round(total_dur, 3),
        "music": {"file": str(music_mp4), "lufs": round(m_final_lufs, 2), "peakDbfs": round(m_final_peak, 2)},
        "narrated": None,
        "lines": [],
    }

    # Check if all narration MP3s exist
    all_narr_present = bool(narr_placements) and all(p.exists() for _, _, _, p in narr_placements)
    if all_narr_present:
        voice_stem = np.zeros((n, 2), dtype=np.float64)
        spans: list[tuple[float, float]] = []
        # Voice untouched except pure linear level: decode cleanly at 48 kHz (soxr), no EQ/denoise/limiter/tanh.
        # Apply gentle per-clip linear gain toward -19.5 LUFS, strictly capped so no sample ever exceeds -1.8 dBFS (0.813).
        VOICE_CLIP_TARGET_LUFS = -19.5
        VOICE_PEAK_CEILING = 0.813  # -1.8 dBFS leaves ample headroom for ducked music -> zero limiting anywhere
        for sid, s_start, s_dur, mp3 in narr_placements:
            v = decode_audio(mp3, ch=2, hq_resample=True)
            v_lufs, _ = measure_audio(v)
            v_peak = float(np.max(np.abs(v)))
            want_gain = 10 ** ((VOICE_CLIP_TARGET_LUFS - v_lufs) / 20.0)
            max_linear_gain = (VOICE_PEAK_CEILING / v_peak) if v_peak > 0 else 1.0
            gain = min(want_gain, max_linear_gain)
            v = v * gain
            v_sec = len(v) / SR
            v_start = s_start + lead
            v_end = v_start + v_sec
            tail = (s_start + s_dur) - v_end
            if tail < -0.05:
                raise RuntimeError(f"Narration {mp3.name} ({v_sec:.2f}s) overflows scene {sid} ({s_dur:.2f}s)!")
            i0 = int(round(v_start * SR))
            i1 = min(n, i0 + len(v))
            voice_stem[i0:i1] += v[: i1 - i0]
            spans.append((v_start, v_end))
            report["lines"].append({
                "scene": sid, "file": mp3.name,
                "sceneStart": round(s_start, 3), "sceneDur": round(s_dur, 3),
                "speechStart": round(v_start, 3), "speechEnd": round(v_end, 3),
                "voiceSec": round(v_sec, 3), "tailMargin": round(tail, 3),
                "linearGainDb": round(20.0 * math.log10(gain), 2),
            })

        # Music bed -> -21.5 LUFS in pauses, plain broadband sidechain duck -13.5 dB under speech (-35 LUFS)
        bed_narr = bed * (10 ** ((-21.5 - m_lufs) / 20.0))
        env = build_voice_envelope(n, spans)
        bed_ducked = plain_sidechain_duck(bed_narr, env, duck_db=-13.5)
        # Keep subtle SFX ducked during speech so it never masks a consonant
        sfx_ducked = sfx_stem * 0.60 * (1.0 - 0.55 * env)[:, None]
        # Sum with pure linear ceiling safety only (never triggers when voice<=0.813 + ducked bed<=0.06)
        full = linear_peak_fit(voice_stem + bed_ducked + sfx_ducked, ceiling=0.891)
        narr_mp4 = OUT / f"{out_prefix}-narrated.mp4"
        n_lufs, n_peak = mux_audio(silent_mp4, full, narr_mp4)
        report["narrated"] = {"file": str(narr_mp4), "lufs": round(n_lufs, 2), "peakDbfs": round(n_peak, 2)}
    else:
        missing = [p.name for _, _, _, p in narr_placements if not p.exists()]
        log(f"{out_prefix}: narration skipped (missing {len(missing)} clips in {NARR_DIR}: {missing[:4]}...)")

    return report


def build_tour(mix_only: bool = False, resume: bool = False) -> dict:
    OUT.mkdir(parents=True, exist_ok=True)
    silent_mp4 = OUT / "hud-desk-reader-tour-silent.mp4"
    meta_file = OUT / "tour-meta.json"

    if not mix_only or not silent_mp4.exists() or not meta_file.exists():
        bg = DarkRoomBackground(3840, 2160)
        order_lines = []
        timeline = []
        all_sfx: list[tuple[float, str]] = []
        t_cur = 0.0
        for idx, sc in enumerate(TOUR_SCENES):
            clip, dur, sfx = encode_scene_clip(sc, idx, bg, 3840, 2160, resume=resume)
            order_lines.append(f"file '{clip.as_posix()}'")
            for st, sk in sfx:
                all_sfx.append((t_cur + st, sk))
            timeline.append({"id": sc["id"], "start": round(t_cur, 4), "duration": round(dur, 4)})
            t_cur += dur

        order_txt = OUT / "order-tour.txt"
        order_txt.write_text("\n".join(order_lines) + "\n", encoding="utf-8")
        subprocess.run(
            [FFMPEG, "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(order_txt), "-c", "copy", str(silent_mp4)],
            check=True,
        )
        # Build 16:9 Tour contact sheet (6x3)
        tiles = [CONTACT_DIR / f"tour-{sc['id']}.png" for sc in TOUR_SCENES if (CONTACT_DIR / f"tour-{sc['id']}.png").exists()]
        if tiles:
            cols = 4
            rows = math.ceil(len(tiles) / cols)
            tw, th, pad = 640, 360, 12
            sheet = Image.new("RGB", (cols * tw + (cols + 1) * pad, rows * th + (rows + 1) * pad), (10, 14, 12))
            for i, tp in enumerate(tiles):
                r, c = divmod(i, cols)
                sheet.paste(Image.open(tp), (pad + c * (tw + pad), pad + r * (th + pad)))
            sheet.save(CONTACT_DIR / "tour-contact-sheet.png")
        meta = {"totalDuration": round(t_cur, 4), "timeline": timeline, "sfx": all_sfx}
        meta_file.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    else:
        meta = json.loads(meta_file.read_text(encoding="utf-8"))

    total_dur = probe_seconds(silent_mp4)
    placements = []
    sc_by_id = {sc["id"]: sc for sc in TOUR_SCENES}
    for t in meta["timeline"]:
        sid = t["id"]
        if sid == "R11" and (NARR_DIR / "scene-R11a.mp3").exists() and (NARR_DIR / "scene-R11b.mp3").exists():
            ans_at = float(sc_by_id["R11"].get("answer_at", 10.20))
            placements.append(("R11a", t["start"], ans_at, NARR_DIR / "scene-R11a.mp3"))
            placements.append(("R11b", t["start"] + ans_at, t["duration"] - ans_at, NARR_DIR / "scene-R11b.mp3"))
        else:
            placements.append((sid, t["start"], t["duration"], NARR_DIR / f"scene-{sid}.mp3"))
    report = master_cut(silent_mp4, "hud-desk-reader-tour", total_dur, meta["sfx"], placements, TOUR_LEAD)

    # Also write a crisp 1080p Telegram preview copy (under 45 MB)
    src_prev = Path(report["narrated"]["file"]) if report["narrated"] else Path(report["music"]["file"])
    tg_mp4 = OUT / "hud-desk-reader-tour-1080p-tg.mp4"
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-i", str(src_prev),
         "-vf", "scale=1920:1080:flags=lanczos", "-c:v", "libx264", "-crf", "22", "-preset", "medium",
         "-pix_fmt", "yuv420p", "-c:a", "copy", "-movflags", "+faststart", str(tg_mp4)],
        check=True,
    )
    report["telegramPreview"] = str(tg_mp4)
    log(f"1080p Telegram preview: {tg_mp4.name} ({tg_mp4.stat().st_size / 1e6:.1f} MB)")
    return report


def build_short_mix() -> dict:
    silent_mp4 = OUT / "hud-desk-reader-short-silent.mp4"
    if not silent_mp4.exists():
        raise FileNotFoundError(f"Missing HyperFrames render {silent_mp4}; render short-hf first.")
    tmeta = json.loads((OUT / "short-hf" / "timeline-meta.json").read_text(encoding="utf-8"))
    tl = tmeta["timeline"]
    total_dur = probe_seconds(silent_mp4)
    if total_dur > SHORT_MAX_SEC:
        raise RuntimeError(f"Short duration {total_dur:.2f}s exceeds {SHORT_MAX_SEC}s limit!")

    # Tactile SFX aligned exactly to HyperFrames scene cuts, card pops, proof reveals, and B&W slams!
    sfx_marks: list[tuple[float, str]] = []
    # S1: word slams + feed card + G2 proof
    s1 = tl["s1"]["start"]
    sfx_marks += [(s1 + 0.05, "click"), (s1 + 0.45, "click"), (s1 + 0.85, "click"), (s1 + 1.55, "whoosh"), (s1 + 3.95, "whoosh")]
    # S2: phone in + Added chime + G2 proof
    s2 = tl["s2"]["start"]
    sfx_marks += [(s2 + 0.05, "whoosh"), (s2 + 1.90, "chime"), (s2 + 3.55, "whoosh")]
    # S3: Pg1 + swipe Pg2 + G2 proof swipes
    s3 = tl["s3"]["start"]
    sfx_marks += [(s3 + 0.08, "whoosh"), (s3 + 2.10, "whoosh"), (s3 + 3.80, "whoosh"), (s3 + 4.55, "click"), (s3 + 5.25, "click")]
    # S4: TOC pick + pin quote + G2 proof
    s4 = tl["s4"]["start"]
    sfx_marks += [(s4 + 0.35, "click"), (s4 + 2.10, "whoosh"), (s4 + 3.95, "whoosh"), (s4 + 4.95, "click")]
    # S5: Ask AI bubble + answer chime + G2 proof
    s5 = tl["s5"]["start"]
    sfx_marks += [(s5 + 0.08, "click"), (s5 + 2.15, "chime"), (s5 + 7.18, "whoosh")]
    # S6: 4.1% + 3.4% + 3.5-3.75% + G2 proof
    s6 = tl["s6"]["start"]
    sfx_marks += [(s6 + 0.90, "click"), (s6 + 2.10, "click"), (s6 + 3.40, "chime"), (s6 + 7.08, "whoosh")]
    # S7: Airplane toggle + offline card + G2/phone proof
    s7 = tl["s7"]["start"]
    sfx_marks += [(s7 + 0.35, "click"), (s7 + 1.25, "whoosh"), (s7 + 4.32, "whoosh")]
    # S8: rapid black-and-white cut + white end card chime (draft Short, superseded)
    s8 = tl["s8"]["start"]
    sfx_marks += [(s8 + 0.02, "click"), (s8 + 0.55, "click"), (s8 + 1.10, "click"), (s8 + 1.65, "chime")]

    placements = [
        ("S1", tl["s1"]["start"], tl["s1"]["duration"], NARR_DIR / "short-S1.mp3"),
        ("S2", tl["s2"]["start"], tl["s2"]["duration"], NARR_DIR / "short-S2.mp3"),
        ("S3", tl["s3"]["start"], tl["s3"]["duration"], NARR_DIR / "short-S3.mp3"),
        ("S4", tl["s4"]["start"], tl["s4"]["duration"], NARR_DIR / "short-S4.mp3"),
        ("S5", tl["s5"]["start"], tl["s5"]["duration"], NARR_DIR / "short-S5.mp3"),
        ("S6", tl["s6"]["start"], tl["s6"]["duration"], NARR_DIR / "short-S6.mp3"),
        ("S7", tl["s7"]["start"], tl["s7"]["duration"], NARR_DIR / "short-S7.mp3"),
        ("S8", tl["s8"]["start"], tl["s8"]["duration"], NARR_DIR / "scene-R17.mp3"),
    ]
    return master_cut(silent_mp4, "hud-desk-reader-short", total_dur, sfx_marks, placements, SHORT_LEAD)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--tour", action="store_true")
    ap.add_argument("--mix-only", action="store_true")
    ap.add_argument("--resume", action="store_true")
    ap.add_argument("--short-mix", action="store_true")
    ap.add_argument("--all", action="store_true")
    args = ap.parse_args()

    report_path = OUT / "master-report.json"
    report = json.loads(report_path.read_text(encoding="utf-8")) if report_path.exists() else {}

    if args.tour or args.all:
        report["tour"] = build_tour(mix_only=args.mix_only, resume=args.resume)
    if args.short_mix or args.all:
        report["short"] = build_short_mix()

    report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    log(f"saved {report_path}")


if __name__ == "__main__":
    main()
