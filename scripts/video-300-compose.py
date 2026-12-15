"""Compose HUD Desk 1.0.300 promo videos from recordings made by scripts/make-video-300.mjs.

Builds:
  - 16:9 Master Tour (1920x1080, 30 fps, H.264 High):
      * hud-desk-1.0.300-tour-silent.mp4
      * hud-desk-1.0.300-tour-music.mp4       (music-only, -16 LUFS)
      * hud-desk-1.0.300-tour-narrated.mp4    (when narration/scene-NN.mp3 exist: voice -15 LUFS + spectral-ducked music)
      * hud-desk-1.0.300-tour-contact-sheet.png
  - 9:16 Short (1080x1920, 30 fps, strictly < 58.0 s):
      * hud-desk-1.0.300-short-music.mp4      (music-only, -16 LUFS)
      * hud-desk-1.0.300-short-narrated.mp4   (when narration/short-SN.mp3 exist: voice -15 LUFS + spectral-ducked music)
      * hud-desk-1.0.300-short-contact-sheet.png

Matches the 1.0.233 through-the-lens look: simulator RGBA green waveguide composited on black, whole-number nearest-
neighbour scaling in 16:9, two-radius green glow, soft-focus conference-room background, gesture badges, chapter bar,
rounded caption pill, and dedicated 9:16 stacked/focused phone framing for the vertical Short.
"""
from __future__ import annotations

import json
import math
import os
import re
import shutil
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

FPS = 30
BLOCK = 16  # 16 frames = 0.533333 s = 25 AAC frames at 48 kHz
SR = 48000
NARRATION_LEAD = 0.25
NARRATION_TAIL = 0.40
SHORT_MAX_SECONDS = 58.0
GREEN = (60, 255, 130)

BOLD = ["segoeuib.ttf", "DejaVuSans-Bold.ttf"]
REGULAR = ["segoeui.ttf", "DejaVuSans.ttf"]
MONO = ["consolab.ttf", "DejaVuSansMono-Bold.ttf"]


def log(msg: str) -> None:
    print(f"[compose-300] {msg}", flush=True)


def font(names: list[str], size: int) -> ImageFont.FreeTypeFont:
    folders = [Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts", Path("/usr/share/fonts/truetype/dejavu")]
    for name in names:
        for folder in folders:
            p = folder / name
            if p.exists():
                return ImageFont.truetype(str(p), size)
    return ImageFont.load_default(size)


def ffprobe_path(ffmpeg: str) -> str:
    if os.sep in ffmpeg or "/" in ffmpeg:
        return str(Path(ffmpeg).with_name("ffprobe.exe" if ffmpeg.lower().endswith(".exe") else "ffprobe"))
    return "ffprobe"


def probe_seconds(ffmpeg: str, path: Path) -> float:
    r = subprocess.run(
        [ffprobe_path(ffmpeg), "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        capture_output=True, text=True, check=True,
    )
    return float(r.stdout.strip())


def decode_audio(ffmpeg: str, path: Path, ch: int = 2) -> np.ndarray:
    raw = subprocess.run(
        [ffmpeg, "-v", "error", "-i", str(path), "-ac", str(ch), "-ar", str(SR), "-f", "f32le", "-"],
        capture_output=True, check=True,
    ).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, ch).astype(np.float64)


def measure_audio(ffmpeg: str, x: np.ndarray) -> tuple[float, float]:
    err = subprocess.run(
        [ffmpeg, "-v", "info", "-f", "f32le", "-ar", str(SR), "-ac", str(x.shape[1]), "-i", "-",
         "-af", "ebur128=peak=true", "-f", "null", "-"],
        input=x.astype("<f4").tobytes(), capture_output=True,
    ).stderr.decode("utf-8", errors="ignore")
    lufs = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", err)[-1])
    peak = float(re.findall(r"Peak:\s+(-?[\d.]+) dBFS", err)[-1])
    return lufs, peak


def frames_for(seconds: float) -> int:
    return max(BLOCK, math.ceil(seconds * FPS / BLOCK) * BLOCK)


# ---- Background ----------------------------------------------------------------------------------------------------
class Background:
    SMALL = 480
    FADE = 1.0

    def __init__(self, out: Path, ffmpeg: str, width: int, height: int):
        self.width, self.height = width, height
        self.offset = 0.0
        folder = out / "background"
        files = sorted(p for p in folder.glob("*") if p.suffix.lower() in (".mp4", ".mov")) if folder.exists() else []
        if not files:
            raise FileNotFoundError(f"No background video in {folder}")
        portrait = height > width
        sw = self.SMALL if not portrait else round(self.SMALL * width / height)
        sh = round(sw * height / width)
        sw, sh = sw - sw % 2, sh - sh % 2
        crop = "crop=ih*9/16:ih" if portrait else f"scale={width}:{height}:force_original_aspect_ratio=increase,crop={width}:{height}"
        vf = f"{crop},scale={sw}:{sh}:flags=area,gblur=sigma=7,eq=brightness=-0.04:saturation=0.85,fps={FPS}"
        data = subprocess.run(
            [ffmpeg, "-v", "error", "-i", str(files[0]), "-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
            capture_output=True, check=True,
        ).stdout
        self.clip = np.frombuffer(data, dtype=np.uint8).reshape(-1, sh, sw, 3)
        log(f"background {width}x{height}: {files[0].name} ({len(self.clip)} frames)")

    def start_scene(self, index: int) -> None:
        self.offset = (index * 6.7) % (len(self.clip) / FPS)

    def frame(self, t: float) -> np.ndarray:
        n = len(self.clip)
        length, fade = n / FPS, self.FADE
        s = self.offset + t
        while s >= length:
            s -= length - fade
        i = min(n - 1, int(s * FPS))
        small = self.clip[i].astype(np.float32)
        if s >= length - fade:
            w = (s - (length - fade)) / fade
            j = min(n - 1, int((s - (length - fade)) * FPS))
            small = small * (1 - w) + self.clip[j].astype(np.float32) * w
        img = Image.fromarray(small.astype(np.uint8)).resize((self.width, self.height), Image.Resampling.BILINEAR)
        return np.asarray(img, dtype=np.float32) / 255 * 0.72


# ---- Glasses light & overlays --------------------------------------------------------------------------------------
def glasses_light(path: Path, scale: int, smooth_width: int | None = None) -> np.ndarray:
    """Flattens simulator RGBA waveguide onto black and adds a thresholded optical glow.
    Thresholding bloom above mid-tone (0.45) keeps translucent filled styles (Smoked Optics,
    Phosphor Strata, Prism Chassis) and dense stacked ANR charts razor-sharp instead of clipping
    mid-tones to solid neon green, while wireframe highlights keep their G2 waveguide halo."""
    rgba = Image.open(path).convert("RGBA")
    black = Image.new("RGBA", rgba.size, (0, 0, 0, 255))
    black.alpha_composite(rgba)
    light = black.convert("RGB").resize((rgba.width * scale, rgba.height * scale), Image.Resampling.NEAREST)
    if smooth_width:
        light = light.resize((smooth_width, round(light.height * smooth_width / light.width)), Image.Resampling.LANCZOS)
    sharp = np.asarray(light, dtype=np.float32) / 255.0
    # Slight perceptual contrast lift so filled panes keep distinct dark/mid/bright levels under additive blend
    sharp_curved = np.power(np.clip(sharp, 0.0, 1.0), 1.18)
    bloom_in = Image.fromarray((np.clip((sharp - 0.50) / 0.50, 0.0, 1.0) * 255).astype(np.uint8))
    near = np.asarray(bloom_in.filter(ImageFilter.GaussianBlur(radius=1.6 * scale)), dtype=np.float32) / 255.0
    wide = np.asarray(bloom_in.filter(ImageFilter.GaussianBlur(radius=6.5 * scale)), dtype=np.float32) / 255.0
    return sharp_curved * 0.92 + near * 0.22 + wide * 0.14


def dark_mask(width: int, height: int, box: tuple[int, int, int, int], strength: float = 0.52) -> np.ndarray:
    mask = Image.new("L", (width, height), 0)
    ImageDraw.Draw(mask).rounded_rectangle([box[0] - 30, box[1] - 30, box[2] + 30, box[3] + 30], radius=60, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(radius=40))
    m = np.asarray(mask, dtype=np.float32)[:, :, None] / 255
    return 1.0 - strength * m - 0.15


def rgba_text_box(text: str, face: ImageFont.FreeTypeFont, max_width: int, pad: tuple[int, int] = (26, 12),
                  fill=(255, 255, 255, 255), box=(0, 0, 0, 175)) -> Image.Image:
    words, lines, line = text.split(), [], ""
    for word in words:
        trial = (line + " " + word).strip()
        if face.getlength(trial) > max_width - 2 * pad[0] and line:
            lines.append(line)
            line = word
        else:
            line = trial
    if line:
        lines.append(line)
    ascent, descent = face.getmetrics()
    lh = ascent + descent + 4
    width = int(max(face.getlength(l) for l in lines)) + 2 * pad[0]
    height = lh * len(lines) + 2 * pad[1]
    image = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle([0, 0, width - 1, height - 1], radius=min(18, height // 2), fill=box)
    for i, l in enumerate(lines):
        draw.text(((width - face.getlength(l)) / 2, pad[1] + i * lh), l, font=face, fill=fill)
    return image


def keycap(draw: ImageDraw.ImageDraw, x: int, y: int, label: str, face, h: int) -> int:
    w = max(h, int(face.getlength(label)) + h // 2)
    draw.rounded_rectangle([x, y, x + w, y + h], radius=h // 5, fill=(235, 240, 236, 255), outline=(120, 130, 125, 255), width=2)
    draw.rounded_rectangle([x + 3, y + 3, x + w - 3, y + h - 7], radius=h // 6, fill=(250, 252, 250, 255))
    draw.text((x + (w - face.getlength(label)) / 2, y + h * 0.13), label, font=face, fill=(20, 24, 22, 255))
    return w


BADGE_TEXT = {
    "tap": "Tap", "double": "Double tap", "down": "Swipe down", "up": "Swipe up",
    "hold": "Press and hold", "phone": "Tap on the phone",
}


def badge_image(badge: str, scale: float = 1.0) -> Image.Image | None:
    if not badge:
        return None
    h = int(62 * scale)
    label_face = font(BOLD, int(26 * scale))
    key_face = font(MONO, int(24 * scale))
    image = Image.new("RGBA", (int(560 * scale), h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    if badge.startswith("key:"):
        parts = badge[4:].split("+")
        x = int(14 * scale)
        cap_h = int(42 * scale)
        icon_w = int(38 * scale)
        kx, ky = x, (h - int(22 * scale)) // 2
        draw.rounded_rectangle([kx, ky, kx + icon_w, ky + int(22 * scale)], radius=4, outline=(*GREEN, 255), width=2)
        for r in range(2):
            for c in range(5):
                draw.rectangle([kx + 5 + c * int(6.5 * scale), ky + 5 + r * int(6.5 * scale),
                                kx + 8 + c * int(6.5 * scale), ky + 8 + r * int(6.5 * scale)], fill=(*GREEN, 255))
        x += icon_w + int(12 * scale)
        for i, part in enumerate(parts):
            if i:
                draw.text((x, (h - int(28 * scale)) / 2), "+", font=label_face, fill=(255, 255, 255, 255))
                x += int(22 * scale)
            x += keycap(draw, x, (h - cap_h) // 2, part, key_face, cap_h) + int(6 * scale)
        width = x + int(8 * scale)
    else:
        text = BADGE_TEXT.get(badge, badge)
        cx, cy, r = int(36 * scale), h // 2, int(12 * scale)
        line = (*GREEN, 255)
        if badge in ("tap", "phone"):
            draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=line, width=3)
            draw.ellipse([cx - 5, cy - 5, cx + 5, cy + 5], fill=line)
        elif badge == "double":
            for d in (-8, 8):
                draw.ellipse([cx + d - r + 2, cy - r + 2, cx + d + r - 2, cy + r - 2], outline=line, width=3)
        elif badge in ("down", "up"):
            sign = 1 if badge == "down" else -1
            draw.line([cx, cy - sign * 15, cx, cy + sign * 13], fill=line, width=4)
            draw.polygon([(cx - 9, cy + sign * 5), (cx + 9, cy + sign * 5), (cx, cy + sign * 19)], fill=line)
            draw.ellipse([cx - 5, cy - sign * 20 - 5, cx + 5, cy - sign * 20 + 5], fill=line)
        elif badge == "hold":
            draw.ellipse([cx - 6, cy - 6, cx + 6, cy + 6], fill=line)
            draw.arc([cx - r - 4, cy - r - 4, cx + r + 4, cy + r + 4], start=-90, end=200, fill=line, width=4)
        draw.text((int(62 * scale), (h - int(34 * scale)) / 2), text, font=label_face, fill=(255, 255, 255, 255))
        width = int(62 * scale + label_face.getlength(text) + 22 * scale)
    out = Image.new("RGBA", (width, h), (0, 0, 0, 0))
    ImageDraw.Draw(out).rounded_rectangle([0, 0, width - 1, h - 1], radius=h // 2, fill=(8, 14, 10, 205), outline=(*GREEN, 220), width=2)
    out.alpha_composite(image.crop((0, 0, width, h)))
    return out


def blend(frame: np.ndarray, overlay: Image.Image | None, x: int, y: int, alpha: float = 1.0) -> None:
    if overlay is None or alpha <= 0:
        return
    h, w = frame.shape[:2]
    x0, y0 = max(0, x), max(0, y)
    x1, y1 = min(w, x + overlay.width), min(h, y + overlay.height)
    if x1 <= x0 or y1 <= y0:
        return
    o = np.asarray(overlay, dtype=np.float32)[y0 - y:y1 - y, x0 - x:x1 - x] / 255
    a = o[:, :, 3:4] * alpha
    frame[y0:y1, x0:x1] = frame[y0:y1, x0:x1] * (1 - a) + o[:, :, :3] * a


# ---- Timeline & Retime ---------------------------------------------------------------------------------------------
@dataclass
class Timeline:
    frames: list
    phone: list
    events: list
    end: float


def load_capture(out: Path, sid: str) -> Timeline | None:
    folder = out / "capture" / sid
    manifest = folder / "manifest.json"
    if not manifest.exists():
        return None
    m = json.loads(manifest.read_text(encoding="utf-8"))
    norm = lambda t: 0.0 if t > 1e9 else max(0.0, t / 1000.0)
    raw_frames = sorted(((norm(f["t"]), folder / f["file"]) for f in m["frames"]), key=lambda x: x[0])
    # Filter transient blank/partial page-rebuild frames (< 1000 lit alpha pixels) so style and page switches snap cleanly.
    frames = []
    for t_s, path in raw_frames:
        a = np.asarray(Image.open(path).convert("RGBA"))[:, :, 3]
        if int(np.count_nonzero(a > 0)) >= 1000 or len(raw_frames) == 1:
            frames.append((t_s, path))
    if not frames:
        frames = raw_frames
    # Drop transient partial tile-paint frames immediately superseded within 120 ms by the completed frame.
    clean_frames = []
    for i, (t_s, path) in enumerate(frames):
        if i + 1 < len(frames) and frames[i + 1][0] - t_s <= 0.12:
            continue
        clean_frames.append((t_s, path))
    # For scene 03 (7-style tour), snap each style's completed frame back to its step start so no previous style lingers.
    events = [{**e, "t": norm(e["t"])} for e in m["events"]]
    if sid == "03" and len(clean_frames) == len([e for e in events if "caption" in e]):
        step_ts = [e["t"] for e in events if "caption" in e]
        clean_frames = [(0.0 if idx == 0 else step_ts[idx], clean_frames[idx][1]) for idx in range(len(clean_frames))]
    phone = sorted(((norm(f["t"]), folder / f["file"]) for f in m.get("phone", [])), key=lambda x: x[0])
    return Timeline(clean_frames, phone, events, m["end"] / 1000.0)


def at(items: list, t: float):
    if not items:
        return None
    if t < items[0][0]:
        return items[0][1]
    lo, hi = 0, len(items) - 1
    while lo < hi:
        mid = (lo + hi + 1) // 2
        if items[mid][0] <= t:
            lo = mid
        else:
            hi = mid - 1
    return items[lo][1]


def step_events(tl: Timeline) -> list[dict]:
    return [e for e in tl.events if "caption" in e]


def step_window(tl: Timeline, from_step: int, to_step: int) -> tuple[float, float]:
    steps = step_events(tl)
    if not steps:
        return 0.0, tl.end
    a = steps[max(0, min(from_step, len(steps) - 1))]["t"]
    b = steps[to_step + 1]["t"] if to_step + 1 < len(steps) else tl.end
    return (0.0 if from_step == 0 else a), b


class Retime:
    def __init__(self, tl: Timeline, start: float, end: float, scale: float = 1.0, min_cap: float = 1.5, target_total: float | None = None):
        events = sorted((e for e in tl.events if start <= e["t"] <= end and "caption" in e), key=lambda e: e["t"])
        marks = [(start, 0.35 if start == 0.0 else 0.0)]
        for e in events:
            keep = e.get("keep")
            cap = scale * (float(keep) if isinstance(keep, (int, float)) else max(min_cap, 0.25 * len(e.get("caption", "").split())))
            marks.append((e["t"], cap))
        marks.append((end, 0.0))
        self.segments = []
        cur = 0.0
        for (a, cap), (b, _) in zip(marks, marks[1:]):
            if b <= a:
                continue
            keep = min(b - a, cap)
            if keep <= 0:
                continue
            self.segments.append((a, b, cur, keep))
            cur += keep
        if target_total and cur > 0:
            # Uniformly adjust step holds so a Short segment lands tightly on target_total without speeding frames
            ratio = target_total / cur
            rebuilt = []
            cur2 = 0.0
            for a, b, _, keep in self.segments:
                nk = min(b - a, keep * ratio) if ratio < 1.0 else keep * ratio
                rebuilt.append((a, b, cur2, nk))
                cur2 += nk
            self.segments = rebuilt
            cur = cur2
        self.length = cur
        self.end = end

    def fwd(self, t: float) -> float:
        for a, b, u, keep in self.segments:
            if t <= b:
                return u + min(max(0.0, t - a), keep)
        return self.length

    def inv(self, u: float) -> float:
        for a, b, start_u, keep in self.segments:
            if u < start_u + keep:
                return min(b - 1e-4, a + (u - start_u))
        return self.end


def srt_time(s: float) -> str:
    ms = int(round(s * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def write_srt(path: Path, rows: list[tuple[float, float, str]]) -> None:
    path.write_text("".join(f"{i + 1}\n{srt_time(a)} --> {srt_time(b)}\n{text}\n\n" for i, (a, b, text) in enumerate(rows)), encoding="utf-8")


def encoder(ffmpeg: str, path: Path, width: int, height: int, seconds: float) -> subprocess.Popen:
    return subprocess.Popen(
        [ffmpeg, "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{width}x{height}", "-r", str(FPS), "-i", "-",
         "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
         "-filter_complex", f"[1:a]atrim=0:{seconds:.6f}[a]", "-map", "0:v", "-map", "[a]",
         "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-profile:v", "high", "-pix_fmt", "yuv420p",
         "-g", str(FPS), "-keyint_min", str(FPS), "-sc_threshold", "0", "-x264-params", "open-gop=0",
         "-r", str(FPS), "-video_track_timescale", "15360",
         "-c:a", "aac", "-b:a", "192k", "-ar", str(SR), "-ac", "2", "-t", f"{seconds:.6f}",
         "-movflags", "+faststart", str(path)],
        stdin=subprocess.PIPE,
    )


# ---- Renderer ------------------------------------------------------------------------------------------------------
class Renderer:
    def __init__(self, plan: dict, short: bool, portrait: bool = False):
        self.plan = plan
        self.short = short
        self.portrait = portrait
        self.out = Path(plan["out"])
        self.ffmpeg = plan["ffmpeg"]
        self.w, self.h = (1080, 1920) if portrait else (1920, 1080)
        self.bg = Background(self.out, self.ffmpeg, self.w, self.h)
        self.cache: dict = {}
        self.icon_path = Path(plan["icon"]) if plan.get("icon") and Path(plan["icon"]).exists() else None
        s = 1.32 if portrait else 1.0
        self.caption_face = font(BOLD, int(38 * s))
        self.note_face = font(REGULAR, int(23 * s))
        self.chapter_face = font(MONO, int(26 * s))
        self.title_face = font(BOLD, 114 if not portrait else 118)
        self.sub_face = font(BOLD, 42 if not portrait else 46)
        self.sub2_face = font(REGULAR, 30 if not portrait else 34)

    def layout(self, phone: bool, phone_mode: str = "side") -> dict:
        if self.portrait:
            if phone and phone_mode == "stack":
                return {"scale": 2, "smooth": 1080, "x": 0, "y": 310, "gw": 1080, "gh": 540,
                        "px": 270, "py": 882, "pw": 540, "ph": 980, "showGlasses": True, "showPhone": True}
            if phone and phone_mode == "focus":
                return {"scale": 2, "smooth": 1080, "x": 0, "y": 310, "gw": 1080, "gh": 540,
                        "px": 210, "py": 380, "pw": 660, "ph": 1390, "showGlasses": False, "showPhone": True}
            return {"scale": 2, "smooth": 1080, "x": 0, "y": 690, "gw": 1080, "gh": 540, "showGlasses": True, "showPhone": False}
        if phone and phone_mode == "side-wide":
            # Extra-large crisp phone on the right beside 2x glasses so Settings > Markets keys & sources read effortlessly
            return {"scale": 2, "smooth": None, "x": 64, "y": 210, "gw": 1152, "gh": 576,
                    "px": 1336, "py": 42, "pw": 488, "ph": 996, "showGlasses": True, "showPhone": True}
        if phone:
            return {"scale": 2, "smooth": None, "x": 64, "y": 210, "gw": 1152, "gh": 576,
                    "px": 1348, "py": 56, "pw": 468, "ph": 968, "showGlasses": True, "showPhone": True}
        return {"scale": 3, "smooth": None, "x": 96, "y": 84, "gw": 1728, "gh": 864, "showGlasses": True, "showPhone": False}

    def light(self, path: Path, lay: dict) -> np.ndarray:
        key = ("light", str(path), lay["scale"], lay["smooth"])
        if self.cache.get("light_key") != key:
            self.cache["light_key"] = key
            self.cache["light"] = glasses_light(path, lay["scale"], lay["smooth"])
        return self.cache["light"]

    def mask(self, lay: dict) -> np.ndarray:
        key = ("mask", lay["x"], lay["y"], lay["gw"], lay["gh"])
        if key not in self.cache:
            self.cache[key] = dark_mask(self.w, self.h, (lay["x"], lay["y"], lay["x"] + lay["gw"], lay["y"] + lay["gh"]))
        return self.cache[key]

    def phone_image(self, path: Path, lay: dict) -> Image.Image:
        key = ("phone", str(path), lay["pw"], lay["ph"])
        if self.cache.get("phone_key") != key:
            shot = Image.open(path).convert("RGB")
            inner_w, inner_h = lay["pw"] - 24, lay["ph"] - 24
            scaled_h = round(shot.height * inner_w / shot.width)
            shot = shot.resize((inner_w, scaled_h), Image.Resampling.LANCZOS)
            if shot.height >= inner_h:
                shot = shot.crop((0, 0, inner_w, inner_h))
            else:
                pad_img = Image.new("RGB", (inner_w, inner_h), (14, 15, 16))
                pad_img.paste(shot, (0, 0))
                shot = pad_img
            frame = Image.new("RGBA", (lay["pw"], lay["ph"]), (0, 0, 0, 0))
            draw = ImageDraw.Draw(frame)
            draw.rounded_rectangle([0, 0, lay["pw"] - 1, lay["ph"] - 1], radius=42, fill=(16, 17, 18, 255), outline=(95, 98, 102, 255), width=3)
            mask = Image.new("L", (inner_w, inner_h), 0)
            ImageDraw.Draw(mask).rounded_rectangle([0, 0, inner_w - 1, inner_h - 1], radius=30, fill=255)
            frame.paste(shot, (12, 12), mask)
            self.cache["phone_key"] = key
            self.cache["phone"] = frame
        return self.cache["phone"]

    def text_overlay(self, kind: str, text: str, width: int) -> Image.Image | None:
        key = (kind, text, width)
        if key not in self.cache:
            if kind == "caption":
                self.cache[key] = rgba_text_box(text, self.caption_face, width)
            elif kind == "note":
                self.cache[key] = rgba_text_box(text, self.note_face, width, pad=(16, 6), fill=(215, 224, 218, 255), box=(0, 0, 0, 125))
            elif kind == "chapter":
                image = Image.new("RGBA", (int(self.chapter_face.getlength(text.upper())) + 40, 52), (0, 0, 0, 0))
                draw = ImageDraw.Draw(image)
                draw.rectangle([0, 10, 5, 42], fill=(*GREEN, 255))
                draw.text((18, 10), text.upper(), font=self.chapter_face, fill=(*GREEN, 255))
                self.cache[key] = image
            elif kind == "badge":
                self.cache[key] = badge_image(text, 1.3 if self.portrait else 1.0)
        return self.cache[key]

    def icon_scaled(self, mult: int) -> Image.Image | None:
        if not self.icon_path:
            return None
        key = ("icon", mult)
        if key not in self.cache:
            im = Image.open(self.icon_path).convert("RGBA")
            self.cache[key] = im.resize((im.width * mult, im.height * mult), Image.Resampling.NEAREST)
        return self.cache[key]

    def draw_card(self, kind: str, frame: np.ndarray, t: float) -> float:
        """Draws intro (fades out at 1.9-2.4 s) or outro CTA card; returns overlay opacity."""
        if kind == "title-fade":
            alpha = min(1.0, t / 0.35) * (1.0 if t < 1.85 else max(0.0, 1.0 - (t - 1.85) / 0.45))
            if alpha <= 0.005:
                return 0.0
        else:
            # Start outro card at 0.35 opacity on frame 0 so the cut into S8/14 never flashes an empty room
            alpha = 0.35 + 0.65 * min(1.0, t / 0.35)
        key = ("card-v2", kind, self.portrait)
        if key not in self.cache:
            image = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
            draw = ImageDraw.Draw(image)
            icon = self.icon_scaled(6 if not self.portrait else 7)
            cy = int(self.h * 0.44)
            if icon:
                image.alpha_composite(icon, ((self.w - icon.width) // 2, cy - icon.height - 108))
            if kind == "title-fade":
                lines = [
                    (self.title_face, "HUD Desk", cy - 92, (*GREEN, 255)),
                    (self.sub_face, "1.0.300 · HUD home + Markets on G2", cy + 46, (242, 246, 243, 255)),
                    (self.sub2_face, "Seven live HUD styles · Watchlist, charts, multiples & analysts", cy + 114, (200, 214, 205, 255)),
                ]
            else:
                if not self.portrait:
                    lines = [
                        (self.title_face, "HUD Desk", cy - 96, (*GREEN, 255)),
                        (self.sub_face, "Free on Even Hub: HUD Desk", cy + 44, (246, 250, 247, 255)),
                        (self.sub2_face, "Create with Even Hub: Daily Utility · Finance track", cy + 114, (*GREEN, 240)),
                        (self.note_face, "eugene8080.github.io/hud-desk  ·  github.com/eugene8080/hud-desk", cy + 168, (205, 214, 208, 255)),
                    ]
                else:
                    lines = [
                        (self.title_face, "HUD Desk", cy - 96, (*GREEN, 255)),
                        (self.sub_face, "Free on Even Hub: HUD Desk", cy + 46, (246, 250, 247, 255)),
                        (self.sub2_face, "Create with Even Hub · Finance track", cy + 118, (*GREEN, 240)),
                        (self.sub2_face, "eugene8080.github.io/hud-desk", cy + 178, (220, 228, 223, 255)),
                    ]
            for face, text, y, fill in lines:
                draw.text(((self.w - face.getlength(text)) / 2, y), text, font=face, fill=fill)
            glow = image.filter(ImageFilter.GaussianBlur(radius=12))
            self.cache[key] = Image.alpha_composite(glow, image)
        # Soft feathered dark backdrop so cards blend naturally over the soft-focus room
        bkey = ("card-bg", self.w, self.h, self.portrait)
        if bkey not in self.cache:
            bh = int(self.h * (0.62 if not self.portrait else 0.46))
            by = int(self.h * (0.16 if not self.portrait else 0.24))
            bg = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
            ImageDraw.Draw(bg).rectangle([0, by, self.w, by + bh], fill=(0, 0, 0, 155))
            self.cache[bkey] = bg.filter(ImageFilter.GaussianBlur(radius=38))
        blend(frame, self.cache[bkey], 0, 0, alpha)
        blend(frame, self.cache[key], 0, 0, alpha)
        return alpha

    def render_tour_scene(self, scene: dict, narration_file: Path | None, folder: Path) -> dict:
        sid = scene["id"]
        tl = load_capture(self.out, sid)
        phone = bool(scene.get("phone"))
        lay = self.layout(phone)
        need = (probe_seconds(self.ffmpeg, narration_file) + NARRATION_LEAD + NARRATION_TAIL) if narration_file else 0.0
        retime = None
        if tl:
            for sc in (1.0, 1.12, 1.25, 1.4, 1.6, 1.85, 2.2, 2.8, 3.6):
                retime = Retime(tl, 0.0, tl.end, sc)
                if retime.length >= need:
                    break
            base_len = retime.length
        else:
            base_len = scene.get("stillMs", 4800) / 1000
        seconds = frames_for(max(base_len, need)) / FPS
        total_frames = round(seconds * FPS)
        self.bg.start_scene(int(sid))

        # Captions
        if tl and retime:
            steps = step_events(tl)
            caption_rows = []
            for i, e in enumerate(steps):
                a = 0.0 if i == 0 else retime.fwd(e["t"])
                b = retime.fwd(steps[i + 1]["t"]) if i + 1 < len(steps) else seconds
                cap = e.get("caption", "")
                if cap:
                    caption_rows.append((a, b, cap))
        else:
            caption_rows = [(0.0, seconds, scene.get("caption", ""))] if scene.get("caption") else []

        stem = f"{sid}-{scene['slug']}"
        clip, clean = folder / f"{stem}.mp4", folder / f"{stem}-clean.mp4"
        write_srt(folder / f"{stem}.srt", caption_rows)

        badges = []
        touches = []
        if tl and retime:
            for e in tl.events:
                if e.get("badge"):
                    badges.append((retime.fwd(e["t"]), e["badge"]))
                elif e.get("touch"):
                    touches.append((retime.fwd(e["t"]), e["touch"]))

        enc_a = encoder(self.ffmpeg, clip, self.w, self.h, seconds)
        enc_b = encoder(self.ffmpeg, clean, self.w, self.h, seconds)
        contact = None
        contact_ratio = 0.80 if sid in ("04", "12") else (0.72 if scene.get("card") == "title-fade" else 0.65)
        contact_i = int(total_frames * contact_ratio)
        for i in range(total_frames):
            t = i / FPS
            frame = self.bg.frame(t).copy()
            frame *= self.mask(lay) if tl else 0.80
            src_t = retime.inv(t) if retime else t
            card_alpha = 0.0
            if tl and tl.frames:
                light = self.light(at(tl.frames, src_t), lay)
                if scene.get("card") == "title-fade":
                    a_peek = min(1.0, t / 0.35) * (1.0 if t < 1.85 else max(0.0, 1.0 - (t - 1.85) / 0.45))
                    light = light * (1.0 - 0.50 * a_peek)
                region = frame[lay["y"]:lay["y"] + lay["gh"], lay["x"]:lay["x"] + lay["gw"]]
                region += light[:region.shape[0], :region.shape[1]]
            if phone and tl and tl.phone:
                blend(frame, self.phone_image(at(tl.phone, src_t), lay), lay["px"], lay["py"])
                for tt, touch in touches:
                    if 0 <= t - tt < 0.6:
                        k = (t - tt) / 0.6
                        ring = Image.new("RGBA", (120, 120), (0, 0, 0, 0))
                        r = 14 + 40 * k
                        ImageDraw.Draw(ring).ellipse([60 - r, 60 - r, 60 + r, 60 + r], outline=(255, 255, 255, 235), width=5)
                        inner_w = lay["pw"] - 24
                        sx = lay["px"] + 12 + touch["x"] * inner_w / 360
                        sy = lay["py"] + 12 + touch["y"] * inner_w / 360
                        blend(frame, ring, int(sx - 60), int(sy - 60), 1 - k)
            if scene.get("card"):
                card_alpha = self.draw_card(scene["card"], frame, t)
            active = [(tt, b) for tt, b in badges if 0 <= t - tt < 1.1]
            if active:
                tt, b = active[-1]
                ov = self.text_overlay("badge", b, 0)
                alpha = min(1.0, (t - tt) / 0.08) * min(1.0, (1.1 - (t - tt)) / 0.25)
                blend(frame, ov, self.w - ov.width - 36, 12, alpha)
            clean_bytes = (np.clip(frame, 0, 1) * 255).astype(np.uint8).tobytes()
            if scene.get("chapter"):
                blend(frame, self.text_overlay("chapter", scene["chapter"], 0), 28, 14)
            cap = next((c for a, b, c in caption_rows if a <= t < b), caption_rows[-1][2] if caption_rows else "")
            if cap and (scene.get("card") != "outro"):
                cw = (lay["gw"] if phone else self.w) - 120
                ov = self.text_overlay("caption", cap, cw)
                cx = (lay["x"] + lay["gw"] // 2) if phone else self.w // 2
                cy = self.h - ov.height - 24
                blend(frame, ov, cx - ov.width // 2, cy)
                if scene.get("note") and card_alpha < 0.2:
                    nv = self.text_overlay("note", scene["note"], cw)
                    blend(frame, nv, cx - nv.width // 2, cy - nv.height - 8)
            cap_bytes = (np.clip(frame, 0, 1) * 255).astype(np.uint8)
            if i == contact_i:
                contact = cap_bytes.copy()
            enc_a.stdin.write(cap_bytes.tobytes())
            enc_b.stdin.write(clean_bytes)
        for enc in (enc_a, enc_b):
            enc.stdin.close()
            if enc.wait() != 0:
                raise RuntimeError(f"ffmpeg failed on {stem}")
        if contact is not None:
            (self.out / "contact").mkdir(parents=True, exist_ok=True)
            Image.fromarray(contact).save(self.out / "contact" / f"{sid}.png")
        log(f"{folder.name}/{stem}.mp4 {seconds:.2f} s")
        return {"id": sid, "stem": stem, "seconds": seconds, "narration": str(narration_file) if narration_file else None}

    def render_short_scene(self, sscene: dict, narration_file: Path | None, folder: Path) -> dict:
        sid = sscene["id"]
        parts = sscene.get("parts") or []
        need = (probe_seconds(self.ffmpeg, narration_file) + NARRATION_LEAD + NARRATION_TAIL) if narration_file else 0.0
        built_parts = []
        if parts:
            raw_sum = sum(p["target"] for p in parts)
            scale_all = max(1.0, need / raw_sum) if raw_sum > 0 else 1.0
            for p in parts:
                tl = load_capture(self.out, p["scene"])
                if not tl:
                    raise FileNotFoundError(f"Missing capture {p['scene']} for Short {sid}")
                a, b = step_window(tl, p["fromStep"], p["toStep"])
                rt = Retime(tl, a, b, scale=1.0, target_total=p["target"] * scale_all)
                built_parts.append((p, tl, a, b, rt))
            total_len = sum(rt.length for _, _, _, _, rt in built_parts)
        else:
            total_len = max(sscene.get("stillMs", 4600) / 1000, need)

        seconds = frames_for(total_len) / FPS
        total_frames = round(seconds * FPS)
        self.bg.start_scene(int("".join(ch for ch in sid if ch.isdigit()) or 1))

        # Build caption timeline for the Short scene
        caption_rows: list[tuple[float, float, str]] = []
        if sscene.get("keepStepCaptions") and built_parts:
            cur = 0.0
            for _, tl, a, b, rt in built_parts:
                steps = [e for e in step_events(tl) if a <= e["t"] <= b]
                for i, e in enumerate(steps):
                    sa = cur + (0.0 if i == 0 else rt.fwd(e["t"]))
                    sb = cur + (rt.fwd(steps[i + 1]["t"]) if i + 1 < len(steps) else rt.length)
                    caption_rows.append((sa, sb, e["caption"]))
                cur += rt.length
        elif sscene.get("caption"):
            caption_rows = [(0.0, seconds, sscene["caption"])]

        stem = f"{sid}-{sscene['slug']}"
        clip = folder / f"{stem}.mp4"
        write_srt(folder / f"{stem}.srt", caption_rows)
        enc = encoder(self.ffmpeg, clip, self.w, self.h, seconds)
        contact = None
        contact_ratio = 0.78 if sid in ("S3", "S7") else 0.55
        contact_i = int(total_frames * contact_ratio)

        for i in range(total_frames):
            t = i / FPS
            frame = self.bg.frame(t).copy()
            active_lay = self.layout(False)
            if built_parts:
                # Find active part
                elapsed = 0.0
                active_part = built_parts[-1]
                local_t = built_parts[-1][4].length
                for item in built_parts:
                    if t < elapsed + item[4].length:
                        active_part = item
                        local_t = t - elapsed
                        break
                    elapsed += item[4].length
                p, tl, a, b, rt = active_part
                pmode = p.get("phoneMode", "")
                lay = self.layout(bool(pmode), pmode or "side")
                active_lay = lay
                src_t = rt.inv(local_t)
                if lay["showGlasses"] and tl.frames:
                    frame *= self.mask(lay)
                    light = self.light(at(tl.frames, src_t), lay)
                    region = frame[lay["y"]:lay["y"] + lay["gh"], lay["x"]:lay["x"] + lay["gw"]]
                    region += light[:region.shape[0], :region.shape[1]]
                else:
                    frame *= 0.80
                if lay["showPhone"] and tl.phone:
                    blend(frame, self.phone_image(at(tl.phone, src_t), lay), lay["px"], lay["py"])
                    for e in tl.events:
                        if e.get("touch") and a <= e["t"] <= b:
                            tt = rt.fwd(e["t"])
                            if 0 <= local_t - tt < 0.6:
                                k = (local_t - tt) / 0.6
                                ring = Image.new("RGBA", (120, 120), (0, 0, 0, 0))
                                r = 14 + 38 * k
                                ImageDraw.Draw(ring).ellipse([60 - r, 60 - r, 60 + r, 60 + r], outline=(255, 255, 255, 235), width=5)
                                inner_w = lay["pw"] - 24
                                sx = lay["px"] + 12 + e["touch"]["x"] * inner_w / 360
                                sy = lay["py"] + 12 + e["touch"]["y"] * inner_w / 360
                                blend(frame, ring, int(sx - 60), int(sy - 60), 1 - k)
                # Badges
                b_active = [(rt.fwd(e["t"]), e["badge"]) for e in tl.events if e.get("badge") and a <= e["t"] <= b and 0 <= local_t - rt.fwd(e["t"]) < 1.0]
                if b_active:
                    tt, bname = b_active[-1]
                    ov = self.text_overlay("badge", bname, 0)
                    alpha = min(1.0, (local_t - tt) / 0.08) * min(1.0, (1.0 - (local_t - tt)) / 0.25)
                    bx = self.w - ov.width - (42 if self.portrait else 36)
                    by = 60 if self.portrait else 12
                    blend(frame, ov, bx, by, alpha)
            else:
                frame *= 0.78
                if sscene.get("card"):
                    self.draw_card(sscene["card"], frame, t)

            if sscene.get("chapter"):
                blend(frame, self.text_overlay("chapter", sscene["chapter"], 0), 42 if self.portrait else 28, 66 if self.portrait else 14)
            if sscene.get("card") != "outro":
                cap = next((c for a0, b0, c in caption_rows if a0 <= t < b0), caption_rows[-1][2] if caption_rows else "")
                if cap:
                    if self.portrait:
                        ov = self.text_overlay("caption", cap, 980)
                        blend(frame, ov, (self.w - ov.width) // 2, 165)
                        if sscene.get("note"):
                            nv = self.text_overlay("note", sscene["note"], 980)
                            blend(frame, nv, (self.w - nv.width) // 2, 1825)
                    else:
                        has_phone = active_lay.get("showPhone", False)
                        cw = (active_lay["gw"] if has_phone else self.w) - 120
                        cx = (active_lay["x"] + active_lay["gw"] // 2) if has_phone else self.w // 2
                        ov = self.text_overlay("caption", cap, cw)
                        cy = self.h - ov.height - 24
                        blend(frame, ov, cx - ov.width // 2, cy)
                        if sscene.get("note"):
                            nv = self.text_overlay("note", sscene["note"], cw)
                            blend(frame, nv, cx - nv.width // 2, cy - nv.height - 8)
            out_bytes = (np.clip(frame, 0, 1) * 255).astype(np.uint8)
            if i == contact_i:
                contact = out_bytes.copy()
            enc.stdin.write(out_bytes.tobytes())
        enc.stdin.close()
        if enc.wait() != 0:
            raise RuntimeError(f"ffmpeg failed on {stem}")
        if contact is not None:
            (self.out / "contact").mkdir(parents=True, exist_ok=True)
            Image.fromarray(contact).save(self.out / "contact" / f"short-{sid}.png")
        log(f"{folder.name}/{stem}.mp4 {seconds:.2f} s")
        return {"id": sid, "stem": stem, "seconds": seconds, "narration": str(narration_file) if narration_file else None}


# ---- Audio mastering & final mux -----------------------------------------------------------------------------------
def find_music(out: Path) -> Path:
    folder = out / "music"
    files = sorted(p for p in folder.glob("*.mp3")) if folder.exists() else []
    if not files:
        raise FileNotFoundError(f"No music MP3 in {folder}")
    return files[0]


def prepare_music_bed(ffmpeg: str, music_path: Path, n_samples: int) -> np.ndarray:
    x = decode_audio(ffmpeg, music_path, ch=2)
    if len(x) < n_samples:
        # Smooth 2 s crossfade loop only if needed
        xf = min(int(2.0 * SR), len(x) // 4)
        t = np.linspace(0, math.pi / 2, xf)[:, None]
        fo, fi = np.cos(t), np.sin(t)
        bed = x.copy()
        while len(bed) < n_samples:
            bed[-xf:] = bed[-xf:] * fo + x[:xf] * fi
            bed = np.concatenate([bed, x[xf:]])
        bed = bed[:n_samples]
    else:
        bed = x[:n_samples].copy()
    fi_n = int(0.45 * SR)
    fo_n = int(2.6 * SR)
    bed[:fi_n] *= np.linspace(0, 1, fi_n)[:, None]
    bed[-fo_n:] *= np.linspace(1, 0, fo_n)[:, None] ** 1.8
    return bed


def mux_audio(ffmpeg: str, video_in: Path, audio_f64: np.ndarray, out_mp4: Path) -> None:
    lufs, tp = measure_audio(ffmpeg, audio_f64)
    if tp > -1.2:
        audio_f64 = audio_f64 * 10 ** ((-1.2 - tp) / 20)
        lufs, tp = measure_audio(ffmpeg, audio_f64)
    tmp_wav = out_mp4.with_suffix(".tmp.wav")
    subprocess.run(
        [ffmpeg, "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-",
         "-c:a", "pcm_s24le", str(tmp_wav)],
        input=audio_f64.astype("<f4").tobytes(), check=True,
    )
    subprocess.run(
        [ffmpeg, "-y", "-v", "error", "-i", str(video_in), "-i", str(tmp_wav),
         "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", str(SR), "-ac", "2",
         "-shortest", "-movflags", "+faststart", str(out_mp4)],
        check=True,
    )
    tmp_wav.unlink(missing_ok=True)
    log(f"mastered {out_mp4.name}: {probe_seconds(ffmpeg, out_mp4):.2f} s ({lufs:.1f} LUFS, peak {tp:.1f} dBTP)")


def build_music_and_narrated(ffmpeg: str, out: Path, silent_mp4: Path, items: list[dict],
                             music_out: Path, narrated_out: Path | None) -> None:
    total_s = probe_seconds(ffmpeg, silent_mp4)
    n = int(round(total_s * SR))
    bed_raw = prepare_music_bed(ffmpeg, find_music(out), n)

    # 1. Music-only master (-16 LUFS)
    l_bed, _ = measure_audio(ffmpeg, bed_raw)
    music_only = bed_raw * 10 ** ((-16.0 - l_bed) / 20)
    mux_audio(ffmpeg, silent_mp4, music_only, music_out)

    # 2. Narrated master (voice -15 LUFS + spectral-ducked music bed at -19 LUFS between lines)
    if not narrated_out or not any(it.get("narration") for it in items):
        return
    voice = np.zeros(n, dtype=np.float64)
    speech = np.zeros(n, dtype=bool)
    cursor = 0.0
    for it in items:
        nf = it.get("narration")
        if nf and Path(nf).exists():
            c = decode_audio(ffmpeg, Path(nf), ch=1)[:, 0]
            k = min(int(0.01 * SR), len(c) // 4)
            if k > 0:
                c[:k] *= np.linspace(0, 1, k)
                c[-k:] *= np.linspace(1, 0, k)
            start_idx = int(round((cursor + NARRATION_LEAD) * SR))
            end_idx = min(n, start_idx + len(c))
            if end_idx > start_idx:
                voice[start_idx:end_idx] += c[:end_idx - start_idx]
                speech[start_idx:end_idx] = True
        cursor += it["seconds"]
    if not speech.any():
        return

    lv, _ = measure_audio(ffmpeg, np.stack([voice, voice], 1))
    voice *= 10 ** ((-15.0 - lv) / 20)
    # Soft peak limit on voice consonants only (-2.5 dBFS)
    limited = subprocess.run(
        [ffmpeg, "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-",
         "-af", "alimiter=limit=0.75:attack=1:release=50:level=false", "-f", "f32le", "-"],
        input=voice.astype("<f4").tobytes(), capture_output=True, check=True,
    ).stdout
    voice = np.frombuffer(limited, np.float32).astype(np.float64)[:n]
    if len(voice) < n:
        voice = np.concatenate([voice, np.zeros(n - len(voice))])

    bed_n = bed_raw * 10 ** ((-19.0 - l_bed) / 20)
    mid = (bed_n[:, 0] + bed_n[:, 1]) / 2
    side = (bed_n[:, 0] - bed_n[:, 1]) / 2
    fft_m = np.fft.rfft(mid)
    freqs = np.fft.rfftfreq(len(mid), 1 / SR)
    low_h = 0.5 - 0.5 * np.cos(np.pi * np.clip((250.0 - freqs) / 100.0, 0, 1))
    mid_low = np.fft.irfft(fft_m * low_h, len(mid))
    mid_high = mid - mid_low

    duck = speech.astype(float)
    edges = np.flatnonzero(np.diff(np.concatenate([[0], speech.astype(int), [0]])))
    for s_i, e_i in zip(edges[::2], edges[1::2]):
        lo = max(0, s_i - int(0.22 * SR))
        duck[lo:s_i] = np.maximum(duck[lo:s_i], np.linspace(0, 1, s_i - lo))
        hi = min(n, e_i + int(0.55 * SR))
        duck[e_i:hi] = np.maximum(duck[e_i:hi], np.linspace(1, 0, hi - e_i))
    gain = lambda db: 10 ** (duck * db / 20)
    m2 = mid_low * gain(-2.5) + mid_high * gain(-12.0) + voice
    s2 = side * gain(-4.0)
    narr_mix = np.stack([m2 + s2, m2 - s2], 1)
    mux_audio(ffmpeg, silent_mp4, narr_mix, narrated_out)


# ---- Contact sheets ------------------------------------------------------------------------------------------------
def build_contact_sheets(out: Path, version: str) -> None:
    contact = out / "contact"
    if not contact.exists():
        return
    label_font = font(BOLD, 18)

    # Tour contact sheet (16:9 tiles, 5 cols x 3 rows)
    tour_shots = sorted(contact.glob("[0-9][0-9].png"))
    if tour_shots:
        tw, th, pad, cols = 384, 216, 10, 5
        rows = math.ceil(len(tour_shots) / cols)
        sheet = Image.new("RGB", (cols * (tw + pad) + pad, rows * (th + 30) + pad), (14, 15, 14))
        draw = ImageDraw.Draw(sheet)
        for i, p in enumerate(tour_shots):
            im = Image.open(p).resize((tw, th), Image.Resampling.LANCZOS)
            x, y = pad + (i % cols) * (tw + pad), pad + (i // cols) * (th + 30)
            sheet.paste(im, (x, y))
            draw.text((x + 2, y + th + 4), p.stem, font=label_font, fill=(170, 255, 195))
        dst = out / f"hud-desk-{version}-tour-contact-sheet.png"
        sheet.save(dst)
        log(f"saved {dst.name} ({len(tour_shots)} tiles)")

    # Short contact sheet (landscape 16:9 tiles, 4 cols x 2 rows)
    short_shots = sorted(contact.glob("short-S*.png"))
    if short_shots:
        first_im = Image.open(short_shots[0])
        is_landscape = first_im.width >= first_im.height
        tw, th, pad, cols = (480, 270, 12, 4) if is_landscape else (270, 480, 12, 4)
        rows = math.ceil(len(short_shots) / cols)
        sheet = Image.new("RGB", (cols * (tw + pad) + pad, rows * (th + 30) + pad), (14, 15, 14))
        draw = ImageDraw.Draw(sheet)
        for i, p in enumerate(short_shots):
            im = Image.open(p).resize((tw, th), Image.Resampling.LANCZOS)
            x, y = pad + (i % cols) * (tw + pad), pad + (i // cols) * (th + 30)
            sheet.paste(im, (x, y))
            draw.text((x + 2, y + th + 4), p.stem.replace("short-", ""), font=label_font, fill=(170, 255, 195))
        dst = out / f"hud-desk-{version}-short-contact-sheet.png"
        sheet.save(dst)
        log(f"saved {dst.name} ({len(short_shots)} tiles, {'16:9' if is_landscape else '9:16'})")


def concat_clips(ffmpeg: str, folder: Path, items: list[dict], out_mp4: Path) -> None:
    lines = ["# Clips in play order (ffmpeg concat list)."]
    for it in items:
        lines.append(f"file '{it['stem']}.mp4'")
    order = folder / "order.txt"
    order.write_text("\n".join(lines) + "\n", encoding="utf-8")
    subprocess.run(
        [ffmpeg, "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(order),
         "-c", "copy", "-movflags", "+faststart", str(out_mp4)],
        check=True,
    )
    log(f"joined {out_mp4.name}: {probe_seconds(ffmpeg, out_mp4):.2f} s")


def resolve_narration(out: Path, name: str | None, fallback: str | None = None) -> Path | None:
    narr_dir = out / "narration"
    for cand in (name, fallback):
        if cand:
            p = narr_dir / cand
            if p.exists() and p.stat().st_size > 200:
                return p
    return None


def main() -> None:
    plan = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    out = Path(plan["out"])
    ffmpeg = plan["ffmpeg"]
    version = plan["version"]
    only = set(plan["only"]) if plan.get("only") else None
    join_only = bool(plan.get("joinOnly"))
    short_only = bool(plan.get("shortOnly"))

    tour_dir = out / "scenes"
    short_dir = out / "scenes-short"
    tour_dir.mkdir(parents=True, exist_ok=True)
    short_dir.mkdir(parents=True, exist_ok=True)
    meta_file = out / "clips-meta.json"
    meta = json.loads(meta_file.read_text(encoding="utf-8")) if meta_file.exists() else {"tour": {}, "short": {}}

    if not join_only:
        if not short_only:
            tour_r = Renderer(plan, short=False, portrait=False)
            for sc in plan["scenes"]:
                if only and sc["id"] not in only:
                    continue
                nf = resolve_narration(out, f"scene-{sc['id']}.mp3")
                info = tour_r.render_tour_scene(sc, nf, tour_dir)
                meta["tour"][sc["id"]] = info

        # Short renders in 16:9 landscape (1920x1080) per Eugene (2026-12-15) so wide 576x288 glasses screens & phone stay crisp.
        short_r = Renderer(plan, short=True, portrait=False)
        for ssc in plan["shortScenes"]:
            nf = resolve_narration(out, ssc.get("narration"), ssc.get("fallbackNarration"))
            info = short_r.render_short_scene(ssc, nf, short_dir)
            meta["short"][ssc["id"]] = info
        meta_file.write_text(json.dumps(meta, indent=2), encoding="utf-8")

    # Join & master Tour (skip when --short-only)
    if not short_only:
        tour_items = []
        for sc in plan["scenes"]:
            info = meta["tour"].get(sc["id"])
            if info and (tour_dir / f"{info['stem']}.mp4").exists():
                info["narration"] = str(resolve_narration(out, f"scene-{sc['id']}.mp3") or "") or None
                tour_items.append(info)
        if tour_items:
            tour_silent = out / f"hud-desk-{version}-tour-silent.mp4"
            concat_clips(ffmpeg, tour_dir, tour_items, tour_silent)
            build_music_and_narrated(
                ffmpeg, out, tour_silent, tour_items,
                out / f"hud-desk-{version}-tour-music.mp4",
                out / f"hud-desk-{version}-tour-narrated.mp4",
            )

    # Join & master Short (strictly < 58.0 s)
    short_items = []
    for ssc in plan["shortScenes"]:
        info = meta["short"].get(ssc["id"])
        if info and (short_dir / f"{info['stem']}.mp4").exists():
            nf = resolve_narration(out, ssc.get("narration"), ssc.get("fallbackNarration"))
            info["narration"] = str(nf) if nf else None
            short_items.append(info)
    if short_items:
        short_silent = out / f"hud-desk-{version}-short-silent.mp4"
        concat_clips(ffmpeg, short_dir, short_items, short_silent)
        dur = probe_seconds(ffmpeg, short_silent)
        if dur >= SHORT_MAX_SECONDS:
            raise RuntimeError(f"Short duration {dur:.2f} s exceeds YouTube Short cap ({SHORT_MAX_SECONDS} s)")
        build_music_and_narrated(
            ffmpeg, out, short_silent, short_items,
            out / f"hud-desk-{version}-short-music.mp4",
            out / f"hud-desk-{version}-short-narrated.mp4",
        )

    build_contact_sheets(out, version)


if __name__ == "__main__":
    main()
