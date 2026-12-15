"""Compose HUD Desk 1.0.300 promo videos from recordings made by scripts/make-video-300.mjs.

Builds (default 4K 3840x2160, 30 fps, H.264 High crf 10, BT.709, aac_mf 320k):
  - 16:9 Master Tour (~116.8 s):
      * hud-desk-1.0.300-tour-silent.mp4
      * hud-desk-1.0.300-tour-music.mp4       (music-only, -14.0 LUFS)
      * hud-desk-1.0.300-tour-narrated.mp4    (Noah voice + spectral-ducked music, ~-14.0 LUFS)
      * hud-desk-1.0.300-tour-contact-sheet.png
  - 16:9 Landscape Short (strictly < 58.0 s, 57.60 s narrated at 1.0x voice):
      * hud-desk-1.0.300-short-silent.mp4
      * hud-desk-1.0.300-short-music.mp4      (music-only, -14.0 LUFS)
      * hud-desk-1.0.300-short-narrated.mp4   (Noah voice + spectral-ducked music, ~-14.0 LUFS)
      * hud-desk-1.0.300-short-contact-sheet.png

Look and quality:
  - Through-the-lens simulator 576x288 RGBA waveguide composited on black with thresholded optical glow.
  - Exact integer nearest-neighbour scaling for glasses: 6x (3456x1728) alone and 4x (2304x1152) beside phone at 4K
    (3x / 2x at 1080p).
  - Native 3x DPR (1080x2280) phone captures downscaled cleanly with Lanczos inside rounded bezels.
  - Smooth high-res blurred room background (960x540 -> 3840x2160), OpenCV fast uint8 compositing.
  - 32-bit float audio mastering at native 48 kHz (SoXR 28-bit resample on 44.1 kHz narration only), lifestyle-style
    mid-high spectral ducking preserving bass and stereo width, -14.0 LUFS YouTube loudness, Windows aac_mf 320k.
"""
from __future__ import annotations

import json
import math
import os
import re
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

FPS = 30
BLOCK = 16  # 16 frames = 0.533333 s = 25 AAC frames at 48 kHz
SR = 48000
TOUR_NARR_LEAD = 0.25
TOUR_NARR_TAIL = 0.40
SHORT_NARR_LEAD = 0.20
SHORT_NARR_TAIL = 0.25
SHORT_MAX_SECONDS = 58.0
TARGET_LUFS = -14.0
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


def decode_audio(ffmpeg: str, path: Path, ch: int = 2, high_quality_resample: bool = False) -> np.ndarray:
    cmd = [ffmpeg, "-v", "error", "-i", str(path)]
    if high_quality_resample:
        cmd += ["-af", f"aresample={SR}:resampler=soxr:precision=28"]
    cmd += ["-ac", str(ch), "-ar", str(SR), "-f", "f32le", "-"]
    raw = subprocess.run(cmd, capture_output=True, check=True).stdout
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


def has_aac_mf(ffmpeg: str) -> bool:
    out = subprocess.run([ffmpeg, "-hide_banner", "-encoders"], capture_output=True, text=True).stdout
    return "aac_mf" in out


# ---- Background ----------------------------------------------------------------------------------------------------
class Background:
    SMALL_W = 960
    FADE = 1.0

    def __init__(self, out: Path, ffmpeg: str, width: int, height: int):
        self.width, self.height = width, height
        self.offset = 0.0
        folder = out / "background"
        files = sorted(p for p in folder.glob("*") if p.suffix.lower() in (".mp4", ".mov")) if folder.exists() else []
        if not files:
            raise FileNotFoundError(f"No background video in {folder}")
        self.sw = self.SMALL_W
        self.sh = round(self.sw * height / width)
        self.sh -= self.sh % 2
        vf = (
            f"scale={self.sw}:{self.sh}:force_original_aspect_ratio=increase,"
            f"crop={self.sw}:{self.sh},gblur=sigma=14,eq=brightness=-0.04:saturation=0.85,fps={FPS}"
        )
        data = subprocess.run(
            [ffmpeg, "-v", "error", "-i", str(files[0]), "-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
            capture_output=True, check=True,
        ).stdout
        self.clip = np.frombuffer(data, dtype=np.uint8).reshape(-1, self.sh, self.sw, 3)
        self.clip_f = self.clip.astype(np.float32) * 0.72
        log(f"background {width}x{height} (blur base {self.sw}x{self.sh}): {files[0].name} ({len(self.clip)} frames)")

    def start_scene(self, index: int) -> None:
        self.offset = (index * 6.7) % (len(self.clip) / FPS)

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


# ---- Glasses light & overlays --------------------------------------------------------------------------------------
def glasses_light_u8(path: Path, scale: int) -> np.ndarray:
    """Flattens simulator 576x288 RGBA waveguide onto black and applies treatment B (Eugene's pick):
    smooth Lanczos upscale only, zero blur, zero bloom, peak <= 0.92, true black preserved."""
    rgba = Image.open(path).convert("RGBA")
    black = Image.new("RGBA", rgba.size, (0, 0, 0, 255))
    black.alpha_composite(rgba)
    src = np.asarray(black.convert("RGB"), dtype=np.float32) / 255.0
    tw, th = rgba.width * scale, rgba.height * scale
    up = np.clip(cv2.resize(src, (tw, th), interpolation=cv2.INTER_LANCZOS4), 0.0, 1.0)
    return np.clip(up * 0.92 * 255.0, 0.0, 255.0).astype(np.uint8)


def screen_blend_inplace(region: np.ndarray, light: np.ndarray) -> None:
    """Exact optical screen blend onto uint8 RGB region: bg + l - bg*l/255 (never clips or lifts black)."""
    r16 = region.astype(np.uint16)
    l16 = light.astype(np.uint16)
    region[:] = (r16 + l16 - (r16 * l16 + 127) // 255).astype(np.uint8)


def dark_mask_small(full_w: int, full_h: int, sw: int, sh: int, box: tuple[int, int, int, int], strength: float = 0.52) -> np.ndarray:
    sx, sy = sw / full_w, sh / full_h
    pad = round(30 * sx * (full_w / 1920.0))
    rad = max(4, round(60 * sx * (full_w / 1920.0)))
    blur = max(2.0, 40.0 * sx * (full_w / 1920.0))
    x0, y0, x1, y1 = round(box[0] * sx), round(box[1] * sy), round(box[2] * sx), round(box[3] * sy)
    mask = Image.new("L", (sw, sh), 0)
    ImageDraw.Draw(mask).rounded_rectangle([x0 - pad, y0 - pad, x1 + pad, y1 + pad], radius=rad, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(radius=blur))
    m = np.asarray(mask, dtype=np.float32)[:, :, None] / 255.0
    return 1.0 - strength * m - 0.15


def rgba_text_box(text: str, face: ImageFont.FreeTypeFont, max_width: int, pad: tuple[int, int] = (26, 12),
                  fill=(255, 255, 255, 255), box=(0, 0, 0, 175), radius: int = 18) -> Image.Image:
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
    lh = ascent + descent + max(4, round(ascent * 0.12))
    width = int(max(face.getlength(l) for l in lines)) + 2 * pad[0]
    height = lh * len(lines) + 2 * pad[1]
    image = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle([0, 0, width - 1, height - 1], radius=min(radius, height // 2), fill=box)
    for i, l in enumerate(lines):
        draw.text(((width - face.getlength(l)) / 2, pad[1] + i * lh), l, font=face, fill=fill)
    return image


def keycap(draw: ImageDraw.ImageDraw, x: int, y: int, label: str, face, h: int, u: float) -> int:
    w = max(h, int(face.getlength(label)) + h // 2)
    b = max(2, round(2 * u))
    p = max(3, round(3 * u))
    draw.rounded_rectangle([x, y, x + w, y + h], radius=h // 5, fill=(235, 240, 236, 255), outline=(120, 130, 125, 255), width=b)
    draw.rounded_rectangle([x + p, y + p, x + w - p, y + h - round(7 * u)], radius=h // 6, fill=(250, 252, 250, 255))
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
    image = Image.new("RGBA", (int(620 * scale), h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    sw2 = max(2, round(2 * scale))
    sw3 = max(3, round(3 * scale))
    sw4 = max(4, round(4 * scale))
    if badge.startswith("key:"):
        parts = badge[4:].split("+")
        x = int(14 * scale)
        cap_h = int(42 * scale)
        icon_w = int(38 * scale)
        kx, ky = x, (h - int(22 * scale)) // 2
        draw.rounded_rectangle([kx, ky, kx + icon_w, ky + int(22 * scale)], radius=max(4, round(4 * scale)), outline=(*GREEN, 255), width=sw2)
        for r in range(2):
            for c in range(5):
                x0 = kx + round((5 + c * 6.5) * scale)
                y0 = ky + round((5 + r * 6.5) * scale)
                d = max(3, round(3 * scale))
                draw.rectangle([x0, y0, x0 + d, y0 + d], fill=(*GREEN, 255))
        x += icon_w + int(12 * scale)
        for i, part in enumerate(parts):
            if i:
                draw.text((x, (h - int(28 * scale)) / 2), "+", font=label_face, fill=(255, 255, 255, 255))
                x += int(22 * scale)
            x += keycap(draw, x, (h - cap_h) // 2, part, key_face, cap_h, scale) + int(6 * scale)
        width = x + int(8 * scale)
    else:
        text = BADGE_TEXT.get(badge, badge)
        cx, cy, r = int(36 * scale), h // 2, int(12 * scale)
        line = (*GREEN, 255)
        d5 = round(5 * scale)
        if badge in ("tap", "phone"):
            draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=line, width=sw3)
            draw.ellipse([cx - d5, cy - d5, cx + d5, cy + d5], fill=line)
        elif badge == "double":
            for d in (-round(8 * scale), round(8 * scale)):
                dr = r - round(2 * scale)
                draw.ellipse([cx + d - dr, cy - dr, cx + d + dr, cy + dr], outline=line, width=sw3)
        elif badge in ("down", "up"):
            sign = 1 if badge == "down" else -1
            draw.line([cx, cy - sign * round(15 * scale), cx, cy + sign * round(13 * scale)], fill=line, width=sw4)
            draw.polygon([
                (cx - round(9 * scale), cy + sign * round(5 * scale)),
                (cx + round(9 * scale), cy + sign * round(5 * scale)),
                (cx, cy + sign * round(19 * scale)),
            ], fill=line)
            oy = cy - sign * round(20 * scale)
            draw.ellipse([cx - d5, oy - d5, cx + d5, oy + d5], fill=line)
        elif badge == "hold":
            d6 = round(6 * scale)
            draw.ellipse([cx - d6, cy - d6, cx + d6, cy + d6], fill=line)
            rr = r + round(4 * scale)
            draw.arc([cx - rr, cy - rr, cx + rr, cy + rr], start=-90, end=200, fill=line, width=sw4)
        draw.text((int(62 * scale), (h - int(34 * scale)) / 2), text, font=label_face, fill=(255, 255, 255, 255))
        width = int(62 * scale + label_face.getlength(text) + 22 * scale)
    out = Image.new("RGBA", (width, h), (0, 0, 0, 0))
    ImageDraw.Draw(out).rounded_rectangle([0, 0, width - 1, h - 1], radius=h // 2, fill=(8, 14, 10, 205), outline=(*GREEN, 220), width=sw2)
    out.alpha_composite(image.crop((0, 0, width, h)))
    return out


class OverlayArray:
    """Pre-split RGB + alpha arrays for fast ROI compositing onto uint8 RGB frames."""
    def __init__(self, img: Image.Image):
        arr = np.asarray(img.convert("RGBA"), dtype=np.uint8)
        self.rgb = arr[:, :, :3].astype(np.float32)
        self.a = arr[:, :, 3:4].astype(np.float32) / 255.0
        self.w = img.width
        self.h = img.height


def blend_u8(frame: np.ndarray, ov: OverlayArray | None, x: int, y: int, alpha: float = 1.0) -> None:
    if ov is None or alpha <= 0.002:
        return
    h, w = frame.shape[:2]
    x0, y0 = max(0, x), max(0, y)
    x1, y1 = min(w, x + ov.w), min(h, y + ov.h)
    if x1 <= x0 or y1 <= y0:
        return
    ox0, oy0 = x0 - x, y0 - y
    ox1, oy1 = ox0 + (x1 - x0), oy0 + (y1 - y0)
    a = ov.a[oy0:oy1, ox0:ox1] * alpha
    roi = frame[y0:y1, x0:x1].astype(np.float32)
    out = roi * (1.0 - a) + ov.rgb[oy0:oy1, ox0:ox1] * a
    frame[y0:y1, x0:x1] = np.clip(out, 0.0, 255.0).astype(np.uint8)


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
            # Proportionally scale step holds so lengthened scenes distribute extra hold time evenly across all steps.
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
            if t < b:
                return u + min(max(0.0, t - a), keep)
        return self.length

    def inv(self, u: float) -> float:
        for a, b, start_u, keep in self.segments:
            if u < start_u + keep:
                return min(b - 1e-4, a + (u - start_u))
        return self.end


class CueTimeline:
    """Explicit voice-synced cue schedule mapping output scene seconds directly to capture timestamps."""
    def __init__(self, cues: list[dict], total_seconds: float):
        self.cues = sorted(cues, key=lambda c: float(c["at"]))
        self.length = total_seconds

    def _window(self, idx: int) -> tuple[float, float]:
        a = float(self.cues[idx]["at"])
        b = float(self.cues[idx + 1]["at"]) if idx + 1 < len(self.cues) else self.length
        return a, b

    def inv(self, u: float) -> float:
        for i, c in enumerate(self.cues):
            a, b = self._window(i)
            if u < b or i == len(self.cues) - 1:
                src0 = float(c["src"])
                src1 = c.get("srcEnd")
                if isinstance(src1, (int, float)) and float(src1) > src0 and b > a:
                    frac = min(1.0, max(0.0, (u - a) / (b - a)))
                    return src0 + frac * (float(src1) - src0)
                return src0
        return float(self.cues[-1]["src"])

    def caption_rows(self) -> list[tuple[float, float, str]]:
        rows: list[tuple[float, float, str]] = []
        for i, c in enumerate(self.cues):
            cap = c.get("caption", "")
            if cap:
                a, b = self._window(i)
                rows.append((a, b, cap))
        return rows

    def badges(self) -> list[tuple[float, str]]:
        return [(float(c["at"]), c["badge"]) for c in self.cues if c.get("badge")]

    def touches(self, tl: Timeline) -> list[tuple[float, dict]]:
        raw = [e["touch"] for e in tl.events if e.get("touch")]
        out: list[tuple[float, dict]] = []
        for c in self.cues:
            idx = c.get("touchIdx")
            if isinstance(idx, int) and 0 <= idx < len(raw):
                out.append((float(c["at"]), raw[idx]))
        return out


def srt_time(s: float) -> str:
    ms = int(round(s * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def write_srt(path: Path, rows: list[tuple[float, float, str]]) -> None:
    path.write_text("".join(f"{i + 1}\n{srt_time(a)} --> {srt_time(b)}\n{text}\n\n" for i, (a, b, text) in enumerate(rows)), encoding="utf-8")


def encoder(ffmpeg: str, path: Path, width: int, height: int, seconds: float, crf: int = 10) -> subprocess.Popen:
    level = "5.1" if width >= 3840 else "4.2"
    return subprocess.Popen(
        [ffmpeg, "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{width}x{height}", "-r", str(FPS), "-i", "-",
         "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
         "-filter_complex", f"[1:a]atrim=0:{seconds:.6f}[a]", "-map", "0:v", "-map", "[a]",
         "-c:v", "libx264", "-preset", "fast", "-crf", str(crf), "-profile:v", "high", "-level:v", level, "-pix_fmt", "yuv420p",
         "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
         "-g", str(FPS), "-keyint_min", str(FPS), "-sc_threshold", "0", "-x264-params", "open-gop=0",
         "-r", str(FPS), "-video_track_timescale", "15360",
         "-c:a", "aac", "-b:a", "192k", "-ar", str(SR), "-ac", "2", "-t", f"{seconds:.6f}",
         "-movflags", "+faststart", str(path)],
        stdin=subprocess.PIPE,
    )


# ---- Renderer ------------------------------------------------------------------------------------------------------
class Renderer:
    def __init__(self, plan: dict, short: bool, width: int = 3840, height: int = 2160):
        self.plan = plan
        self.short = short
        self.out = Path(plan["out"])
        self.ffmpeg = plan["ffmpeg"]
        self.w, self.h = width, height
        self.u = width / 1920.0
        self.iu = max(1, round(self.u))
        self.crf = int(plan.get("crf", 10 if width >= 3840 else 12))
        self.bg = Background(self.out, self.ffmpeg, self.w, self.h)
        self.cache: dict = {}
        self.icon_path = Path(plan["icon"]) if plan.get("icon") and Path(plan["icon"]).exists() else None
        self.caption_face = font(BOLD, round(38 * self.u))
        self.note_face = font(REGULAR, round(23 * self.u))
        self.chapter_face = font(MONO, round(26 * self.u))
        self.title_face = font(BOLD, round(114 * self.u))
        self.sub_face = font(BOLD, round(42 * self.u))
        self.sub2_face = font(REGULAR, round(30 * self.u))

    def layout(self, phone: bool, phone_mode: str = "side") -> dict:
        iu = self.iu
        if phone and phone_mode == "side-wide":
            # Extra-large crisp phone beside exact integer-scaled glasses (4x at 4K = 2304x1152; 2x at 1080p = 1152x576)
            return {
                "scale": 2 * iu, "x": 64 * iu, "y": 210 * iu, "gw": 1152 * iu, "gh": 576 * iu,
                "px": 1336 * iu, "py": 42 * iu, "pw": 488 * iu, "ph": 996 * iu,
                "bezel": 12 * iu, "showGlasses": True, "showPhone": True,
            }
        if phone:
            return {
                "scale": 2 * iu, "x": 64 * iu, "y": 210 * iu, "gw": 1152 * iu, "gh": 576 * iu,
                "px": 1348 * iu, "py": 56 * iu, "pw": 468 * iu, "ph": 968 * iu,
                "bezel": 12 * iu, "showGlasses": True, "showPhone": True,
            }
        # Exact integer-scaled glasses alone (6x at 4K = 3456x1728; 3x at 1080p = 1728x864)
        return {
            "scale": 3 * iu, "x": 96 * iu, "y": 84 * iu, "gw": 1728 * iu, "gh": 864 * iu,
            "bezel": 12 * iu, "showGlasses": True, "showPhone": False,
        }

    def light_u8(self, path: Path, lay: dict) -> np.ndarray:
        key = ("light", str(path), lay["scale"])
        if key not in self.cache:
            # Cap light cache to avoid high RAM across scenes
            if len(self.cache) > 80:
                for k in list(self.cache.keys()):
                    if isinstance(k, tuple) and k[0] == "light":
                        del self.cache[k]
            self.cache[key] = glasses_light_u8(path, lay["scale"])
        return self.cache[key]

    def small_mask(self, lay: dict) -> np.ndarray:
        key = ("smask", lay["x"], lay["y"], lay["gw"], lay["gh"])
        if key not in self.cache:
            self.cache[key] = dark_mask_small(
                self.w, self.h, self.bg.sw, self.bg.sh,
                (lay["x"], lay["y"], lay["x"] + lay["gw"], lay["y"] + lay["gh"]),
            )
        return self.cache[key]

    def phone_overlay(self, path: Path, lay: dict) -> OverlayArray:
        key = ("phone", str(path), lay["pw"], lay["ph"])
        if self.cache.get("phone_key") != key:
            shot = Image.open(path).convert("RGB")
            bezel = lay["bezel"]
            inner_w, inner_h = lay["pw"] - 2 * bezel, lay["ph"] - 2 * bezel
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
            draw.rounded_rectangle(
                [0, 0, lay["pw"] - 1, lay["ph"] - 1],
                radius=round(42 * self.u), fill=(16, 17, 18, 255),
                outline=(95, 98, 102, 255), width=max(3, round(3 * self.u)),
            )
            mask = Image.new("L", (inner_w, inner_h), 0)
            ImageDraw.Draw(mask).rounded_rectangle([0, 0, inner_w - 1, inner_h - 1], radius=round(30 * self.u), fill=255)
            frame.paste(shot, (bezel, bezel), mask)
            self.cache["phone_key"] = key
            self.cache["phone"] = OverlayArray(frame)
        return self.cache["phone"]

    def text_overlay(self, kind: str, text: str, width: int) -> OverlayArray | None:
        key = (kind, text, width)
        if key not in self.cache:
            if kind == "caption":
                img = rgba_text_box(
                    text, self.caption_face, width,
                    pad=(round(26 * self.u), round(12 * self.u)),
                    radius=round(18 * self.u),
                )
            elif kind == "note":
                img = rgba_text_box(
                    text, self.note_face, width,
                    pad=(round(16 * self.u), round(6 * self.u)),
                    fill=(215, 224, 218, 255), box=(0, 0, 0, 125),
                    radius=round(14 * self.u),
                )
            elif kind == "chapter":
                cw = int(self.chapter_face.getlength(text.upper())) + round(40 * self.u)
                ch = round(52 * self.u)
                img = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
                draw = ImageDraw.Draw(img)
                draw.rectangle([0, round(10 * self.u), round(5 * self.u), round(42 * self.u)], fill=(*GREEN, 255))
                draw.text((round(18 * self.u), round(10 * self.u)), text.upper(), font=self.chapter_face, fill=(*GREEN, 255))
            elif kind == "badge":
                img = badge_image(text, self.u)
            else:
                img = None
            self.cache[key] = OverlayArray(img) if img is not None else None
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
            alpha = 0.35 + 0.65 * min(1.0, t / 0.35)
        key = ("card-v3", kind, self.w, self.h)
        if key not in self.cache:
            image = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
            draw = ImageDraw.Draw(image)
            icon = self.icon_scaled(6 * self.iu)
            cy = int(self.h * 0.44)
            if icon:
                image.alpha_composite(icon, ((self.w - icon.width) // 2, cy - icon.height - round(108 * self.u)))
            if kind == "title-fade":
                lines = [
                    (self.title_face, "HUD Desk", cy - round(92 * self.u), (*GREEN, 255)),
                    (self.sub_face, "1.0.300 · Always-on HUDs + Markets on G2", cy + round(46 * self.u), (242, 246, 243, 255)),
                    (self.sub2_face, "Live edges, clear center view · Seven HUD styles · Full Markets desk", cy + round(114 * self.u), (200, 214, 205, 255)),
                ]
            else:
                lines = [
                    (self.title_face, "HUD Desk", cy - round(96 * self.u), (*GREEN, 255)),
                    (self.sub_face, "Free on Even Hub: HUD Desk", cy + round(44 * self.u), (246, 250, 247, 255)),
                    (self.sub2_face, "Create with Even Hub: Daily Utility · Finance track", cy + round(114 * self.u), (*GREEN, 240)),
                    (self.note_face, "eugene8080.github.io/hud-desk  ·  github.com/eugene8080/hud-desk", cy + round(168 * self.u), (205, 214, 208, 255)),
                ]
            for face, text, y, fill in lines:
                draw.text(((self.w - face.getlength(text)) / 2, y), text, font=face, fill=fill)
            glow = image.filter(ImageFilter.GaussianBlur(radius=round(12 * self.u)))
            self.cache[key] = OverlayArray(Image.alpha_composite(glow, image))
        bkey = ("card-bg-v3", self.w, self.h)
        if bkey not in self.cache:
            bh = int(self.h * 0.62)
            by = int(self.h * 0.16)
            bg = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
            ImageDraw.Draw(bg).rectangle([0, by, self.w, by + bh], fill=(0, 0, 0, 155))
            self.cache[bkey] = OverlayArray(bg.filter(ImageFilter.GaussianBlur(radius=round(38 * self.u))))
        blend_u8(frame, self.cache[bkey], 0, 0, alpha)
        blend_u8(frame, self.cache[key], 0, 0, alpha)
        return alpha

    def draw_touch_ripple(self, frame: np.ndarray, lay: dict, touch: dict, k: float) -> None:
        sz = round(120 * self.u)
        half = sz // 2
        ring = Image.new("RGBA", (sz, sz), (0, 0, 0, 0))
        r = (14 + 40 * k) * self.u
        ImageDraw.Draw(ring).ellipse(
            [half - r, half - r, half + r, half + r],
            outline=(255, 255, 255, 235), width=max(4, round(5 * self.u)),
        )
        bezel = lay["bezel"]
        inner_w = lay["pw"] - 2 * bezel
        sx = lay["px"] + bezel + touch["x"] * inner_w / 360.0
        sy = lay["py"] + bezel + touch["y"] * inner_w / 360.0
        blend_u8(frame, OverlayArray(ring), int(sx - half), int(sy - half), 1.0 - k)

    def render_tour_scene(self, scene: dict, narration_file: Path | None, folder: Path) -> dict:
        sid = scene["id"]
        tl = load_capture(self.out, sid)
        phone = bool(scene.get("phone"))
        lay = self.layout(phone)
        narr_dur = probe_seconds(self.ffmpeg, narration_file) if narration_file else 0.0
        need = (narr_dur + TOUR_NARR_LEAD + TOUR_NARR_TAIL) if narration_file else 0.0
        retime = None
        if tl:
            base_rt = Retime(tl, 0.0, tl.end, 1.0)
            base_len = base_rt.length
            seconds = frames_for(max(base_len, need)) / FPS
            # When lengthened for narration, scale all step holds proportionally so styles/steps stay evenly paced!
            if seconds > base_len + 0.05:
                retime = Retime(tl, 0.0, tl.end, 1.0, target_total=seconds)
            else:
                retime = base_rt
        else:
            base_len = scene.get("stillMs", 4800) / 1000.0
            seconds = frames_for(max(base_len, need)) / FPS

        total_frames = round(seconds * FPS)
        self.bg.start_scene(int(sid))

        cues = scene.get("syncCues")
        if tl and cues:
            cue_tl = CueTimeline(cues, seconds)
            retime = cue_tl
            caption_rows = cue_tl.caption_rows()
            badges = cue_tl.badges()
            touches = cue_tl.touches(tl)
        elif tl and retime:
            steps = step_events(tl)
            caption_rows = []
            for i, e in enumerate(steps):
                a = 0.0 if i == 0 else retime.fwd(e["t"])
                b = retime.fwd(steps[i + 1]["t"]) if i + 1 < len(steps) else seconds
                cap = e.get("caption", "")
                if cap:
                    caption_rows.append((a, b, cap))
            badges = []
            touches = []
            for e in tl.events:
                if e.get("badge"):
                    badges.append((retime.fwd(e["t"]), e["badge"]))
                elif e.get("touch"):
                    touches.append((retime.fwd(e["t"]), e["touch"]))
        else:
            caption_rows = [(0.0, seconds, scene.get("caption", ""))] if scene.get("caption") else []
            badges = []
            touches = []

        stem = f"{sid}-{scene['slug']}"
        clip, clean = folder / f"{stem}.mp4", folder / f"{stem}-clean.mp4"
        write_srt(folder / f"{stem}.srt", caption_rows)

        enc_a = encoder(self.ffmpeg, clip, self.w, self.h, seconds, crf=self.crf)
        enc_b = encoder(self.ffmpeg, clean, self.w, self.h, seconds, crf=self.crf)
        contact = None
        contact_ratio = 0.80 if sid in ("04", "12") else (0.72 if scene.get("card") == "title-fade" else 0.65)
        contact_i = int(total_frames * contact_ratio)
        smask = self.small_mask(lay) if tl else 0.80

        for i in range(total_frames):
            t = i / FPS
            frame = self.bg.frame_u8(t, smask)
            src_t = retime.inv(t) if retime else t
            card_alpha = 0.0
            if tl and tl.frames:
                light = self.light_u8(at(tl.frames, src_t), lay)
                if scene.get("card") == "title-fade":
                    a_peek = min(1.0, t / 0.35) * (1.0 if t < 1.85 else max(0.0, 1.0 - (t - 1.85) / 0.45))
                    if a_peek > 0.005:
                        light = (light.astype(np.float32) * (1.0 - 0.50 * a_peek)).astype(np.uint8)
                region = frame[lay["y"]:lay["y"] + lay["gh"], lay["x"]:lay["x"] + lay["gw"]]
                screen_blend_inplace(region, light[:region.shape[0], :region.shape[1]])
            if phone and tl and tl.phone:
                blend_u8(frame, self.phone_overlay(at(tl.phone, src_t), lay), lay["px"], lay["py"])
                for tt, touch in touches:
                    if 0 <= t - tt < 0.6:
                        self.draw_touch_ripple(frame, lay, touch, (t - tt) / 0.6)
            if scene.get("card"):
                card_alpha = self.draw_card(scene["card"], frame, t)
            active = [(tt, b) for tt, b in badges if 0 <= t - tt < 1.1]
            if active:
                tt, b = active[-1]
                ov = self.text_overlay("badge", b, 0)
                alpha = min(1.0, (t - tt) / 0.08) * min(1.0, (1.1 - (t - tt)) / 0.25)
                blend_u8(frame, ov, self.w - ov.w - round(36 * self.u), round(12 * self.u), alpha)
            enc_b.stdin.write(frame.tobytes())

            if scene.get("chapter"):
                blend_u8(frame, self.text_overlay("chapter", scene["chapter"], 0), round(28 * self.u), round(14 * self.u))
            cap = next((c for a, b, c in caption_rows if a <= t < b), caption_rows[-1][2] if caption_rows else "")
            if cap and (scene.get("card") != "outro"):
                cw = (lay["gw"] if phone else self.w) - round(120 * self.u)
                ov = self.text_overlay("caption", cap, cw)
                cx = (lay["x"] + lay["gw"] // 2) if phone else self.w // 2
                cy = self.h - ov.h - round(24 * self.u)
                blend_u8(frame, ov, cx - ov.w // 2, cy)
                if scene.get("note") and card_alpha < 0.2:
                    nv = self.text_overlay("note", scene["note"], cw)
                    blend_u8(frame, nv, cx - nv.w // 2, cy - nv.h - round(8 * self.u))
            if i == contact_i:
                contact = frame.copy()
            enc_a.stdin.write(frame.tobytes())

        for enc in (enc_a, enc_b):
            enc.stdin.close()
            if enc.wait() != 0:
                raise RuntimeError(f"ffmpeg failed on {stem}")
        if contact is not None:
            (self.out / "contact").mkdir(parents=True, exist_ok=True)
            Image.fromarray(contact).save(self.out / "contact" / f"{sid}.png")
        log(f"{folder.name}/{stem}.mp4 {seconds:.2f} s (narr={narr_dur:.2f} s)")
        return {"id": sid, "stem": stem, "seconds": seconds, "narration": str(narration_file) if narration_file else None}

    def render_short_scene(self, sscene: dict, narration_file: Path | None, folder: Path) -> dict:
        sid = sscene["id"]
        parts = sscene.get("parts") or []
        narr_dur = probe_seconds(self.ffmpeg, narration_file) if narration_file else 0.0
        need = (narr_dur + SHORT_NARR_LEAD + SHORT_NARR_TAIL) if narration_file else 0.0
        built_parts = []
        if parts:
            raw_sum = sum(p["target"] for p in parts)
            # Determine exact block-aligned scene length first, then fill parts proportionally to match it seamlessly
            target_len = max(raw_sum, need)
            seconds = frames_for(target_len) / FPS
            scale_all = seconds / raw_sum if raw_sum > 0 else 1.0
            for p in parts:
                tl = load_capture(self.out, p["scene"])
                if not tl:
                    raise FileNotFoundError(f"Missing capture {p['scene']} for Short {sid}")
                a, b = step_window(tl, p["fromStep"], p["toStep"])
                rt = Retime(tl, a, b, scale=1.0, target_total=p["target"] * scale_all)
                built_parts.append((p, tl, a, b, rt))
        else:
            seconds = frames_for(max(sscene.get("stillMs", 4200) / 1000.0, need)) / FPS

        total_frames = round(seconds * FPS)
        self.bg.start_scene(int("".join(ch for ch in sid if ch.isdigit()) or 1))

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
        enc = encoder(self.ffmpeg, clip, self.w, self.h, seconds, crf=self.crf)
        contact = None
        contact_ratio = 0.35 if sid == "S3" else (0.78 if sid == "S7" else 0.55)
        contact_i = int(total_frames * contact_ratio)

        for i in range(total_frames):
            t = i / FPS
            active_lay = self.layout(False)
            if built_parts:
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
                smask = self.small_mask(lay) if (lay["showGlasses"] and tl.frames) else 0.80
                frame = self.bg.frame_u8(t, smask)
                if lay["showGlasses"] and tl.frames:
                    light = self.light_u8(at(tl.frames, src_t), lay)
                    region = frame[lay["y"]:lay["y"] + lay["gh"], lay["x"]:lay["x"] + lay["gw"]]
                    screen_blend_inplace(region, light[:region.shape[0], :region.shape[1]])
                if lay["showPhone"] and tl.phone:
                    blend_u8(frame, self.phone_overlay(at(tl.phone, src_t), lay), lay["px"], lay["py"])
                    for e in tl.events:
                        if e.get("touch") and a <= e["t"] <= b:
                            tt = rt.fwd(e["t"])
                            if 0 <= local_t - tt < 0.6:
                                self.draw_touch_ripple(frame, lay, e["touch"], (local_t - tt) / 0.6)
                b_active = [(rt.fwd(e["t"]), e["badge"]) for e in tl.events if e.get("badge") and a <= e["t"] <= b and 0 <= local_t - rt.fwd(e["t"]) < 1.0]
                if b_active:
                    tt, bname = b_active[-1]
                    ov = self.text_overlay("badge", bname, 0)
                    alpha = min(1.0, (local_t - tt) / 0.08) * min(1.0, (1.0 - (local_t - tt)) / 0.25)
                    blend_u8(frame, ov, self.w - ov.w - round(36 * self.u), round(12 * self.u), alpha)
            else:
                frame = self.bg.frame_u8(t, 0.78)
                if sscene.get("card"):
                    self.draw_card(sscene["card"], frame, t)

            if sscene.get("chapter"):
                blend_u8(frame, self.text_overlay("chapter", sscene["chapter"], 0), round(28 * self.u), round(14 * self.u))
            if sscene.get("card") != "outro":
                cap = next((c for a0, b0, c in caption_rows if a0 <= t < b0), caption_rows[-1][2] if caption_rows else "")
                if cap:
                    has_phone = active_lay.get("showPhone", False)
                    cw = (active_lay["gw"] if has_phone else self.w) - round(120 * self.u)
                    cx = (active_lay["x"] + active_lay["gw"] // 2) if has_phone else self.w // 2
                    ov = self.text_overlay("caption", cap, cw)
                    cy = self.h - ov.h - round(24 * self.u)
                    blend_u8(frame, ov, cx - ov.w // 2, cy)
                    if sscene.get("note"):
                        nv = self.text_overlay("note", sscene["note"], cw)
                        blend_u8(frame, nv, cx - nv.w // 2, cy - nv.h - round(8 * self.u))
            if i == contact_i:
                contact = frame.copy()
            enc.stdin.write(frame.tobytes())

        enc.stdin.close()
        if enc.wait() != 0:
            raise RuntimeError(f"ffmpeg failed on {stem}")
        if contact is not None:
            (self.out / "contact").mkdir(parents=True, exist_ok=True)
            Image.fromarray(contact).save(self.out / "contact" / f"short-{sid}.png")
        log(f"{folder.name}/{stem}.mp4 {seconds:.2f} s (narr={narr_dur:.2f} s)")
        return {"id": sid, "stem": stem, "seconds": seconds, "narration": str(narration_file) if narration_file else None}


# ---- Audio mastering & final mux -----------------------------------------------------------------------------------
def find_music(out: Path) -> Path:
    folder = out / "music"
    files = sorted(p for p in folder.glob("*.mp3")) if folder.exists() else []
    if not files:
        raise FileNotFoundError(f"No music MP3 in {folder}")
    return files[0]


def prepare_music_bed(ffmpeg: str, music_path: Path, n_samples: int) -> np.ndarray:
    x = decode_audio(ffmpeg, music_path, ch=2, high_quality_resample=False)
    if len(x) < n_samples:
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


def mux_audio(ffmpeg: str, video_in: Path, audio_f64: np.ndarray, out_mp4: Path, use_aac_mf: bool) -> dict:
    lufs, tp = measure_audio(ffmpeg, audio_f64)
    if tp > -1.0:
        audio_f64 = audio_f64 * 10 ** ((-1.0 - tp) / 20)
        lufs, tp = measure_audio(ffmpeg, audio_f64)
    tmp_wav = out_mp4.with_suffix(".tmp.wav")
    subprocess.run(
        [ffmpeg, "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-",
         "-c:a", "pcm_s24le", str(tmp_wav)],
        input=audio_f64.astype("<f4").tobytes(), check=True,
    )
    acodec = ["-c:a", "aac_mf", "-b:a", "320k"] if use_aac_mf else ["-c:a", "aac", "-b:a", "256k"]
    subprocess.run(
        [ffmpeg, "-y", "-v", "error", "-i", str(video_in), "-i", str(tmp_wav),
         "-map", "0:v", "-map", "1:a", "-c:v", "copy", *acodec, "-ar", str(SR), "-ac", "2",
         "-shortest", "-movflags", "+faststart", str(out_mp4)],
        check=True,
    )
    tmp_wav.unlink(missing_ok=True)
    dur = probe_seconds(ffmpeg, out_mp4)
    log(f"mastered {out_mp4.name}: {dur:.2f} s ({lufs:.1f} LUFS, peak {tp:.1f} dBTP, {'aac_mf 320k' if use_aac_mf else 'aac 256k'})")
    return {"file": out_mp4.name, "seconds": round(dur, 3), "lufs": round(lufs, 2), "peak_dbtp": round(tp, 2)}


def build_music_and_narrated(
    ffmpeg: str, out: Path, silent_mp4: Path, items: list[dict],
    music_out: Path, narrated_out: Path | None, lead: float,
) -> dict:
    total_s = probe_seconds(ffmpeg, silent_mp4)
    n = int(round(total_s * SR))
    bed_raw = prepare_music_bed(ffmpeg, find_music(out), n)
    use_mf = has_aac_mf(ffmpeg)

    # 1. Music-only master (~ -14.0 LUFS for YouTube, untouched dynamics)
    l_bed, _ = measure_audio(ffmpeg, bed_raw)
    music_only = bed_raw * 10 ** ((TARGET_LUFS - l_bed) / 20)
    report: dict = {"music": mux_audio(ffmpeg, silent_mp4, music_only, music_out, use_mf), "lines": []}

    # 2. Narrated master (~ -14.0 LUFS, voice clear, mid-high spectral ducking preserving bass & width)
    if not narrated_out or not any(it.get("narration") for it in items):
        return report
    voice = np.zeros(n, dtype=np.float64)
    speech = np.zeros(n, dtype=bool)
    cursor = 0.0
    for it in items:
        nf = it.get("narration")
        sc_len = it["seconds"]
        if nf and Path(nf).exists():
            c = decode_audio(ffmpeg, Path(nf), ch=1, high_quality_resample=True)[:, 0]
            clip_s = len(c) / SR
            margin = sc_len - (lead + clip_s)
            if margin < 0.05:
                raise RuntimeError(f"Narration overflow on {it['id']}: lead({lead:.2f})+clip({clip_s:.2f}) > scene({sc_len:.2f})")
            k = min(int(0.01 * SR), len(c) // 4)
            if k > 0:
                c[:k] *= np.linspace(0, 1, k)
                c[-k:] *= np.linspace(1, 0, k)
            start_idx = int(round((cursor + lead) * SR))
            end_idx = min(n, start_idx + len(c))
            if end_idx > start_idx:
                voice[start_idx:end_idx] += c[:end_idx - start_idx]
                # Mark actual active speech envelope (skip MP3 trailing silence for cleaner duck release)
                nz = np.flatnonzero(np.abs(c[:end_idx - start_idx]) > 0.004)
                if len(nz):
                    speech[start_idx + int(nz[0]):start_idx + int(nz[-1]) + 1] = True
                else:
                    speech[start_idx:end_idx] = True
            report["lines"].append({
                "id": it["id"],
                "scene_start": round(cursor, 3),
                "speech_start": round(cursor + lead, 3),
                "speech_end": round(cursor + lead + clip_s, 3),
                "scene_end": round(cursor + sc_len, 3),
                "tail_margin": round(margin, 3),
            })
        cursor += sc_len
    if not speech.any():
        return report

    lv, _ = measure_audio(ffmpeg, np.stack([voice, voice], 1))
    voice *= 10 ** ((-13.5 - lv) / 20)
    # Gentle consonant-only limiter on voice stem (-5.0 dBFS); music is never limited
    limited = subprocess.run(
        [ffmpeg, "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-",
         "-af", "alimiter=limit=0.56:attack=2:release=60:level=false", "-f", "f32le", "-"],
        input=voice.astype("<f4").tobytes(), capture_output=True, check=True,
    ).stdout
    voice = np.frombuffer(limited, np.float32).astype(np.float64)[:n]
    if len(voice) < n:
        voice = np.concatenate([voice, np.zeros(n - len(voice))])

    # Lifestyle-style spectral ducking: keep bass (<220 Hz) and stereo width full, duck mid-high under speech
    bed_n = bed_raw * 10 ** ((-17.0 - l_bed) / 20)
    mid = (bed_n[:, 0] + bed_n[:, 1]) / 2
    side = (bed_n[:, 0] - bed_n[:, 1]) / 2
    fft_m = np.fft.rfft(mid)
    freqs = np.fft.rfftfreq(len(mid), 1 / SR)
    low_h = 0.5 - 0.5 * np.cos(np.pi * np.clip((270.0 - freqs) / 100.0, 0, 1))
    mid_low = np.fft.irfft(fft_m * low_h, len(mid))
    mid_high = mid - mid_low

    duck = speech.astype(float)
    edges = np.flatnonzero(np.diff(np.concatenate([[0], speech.astype(int), [0]])))
    for s_i, e_i in zip(edges[::2], edges[1::2]):
        lo = max(0, s_i - int(0.20 * SR))
        if s_i > lo:
            ramp_dn = 0.5 - 0.5 * np.cos(np.linspace(0, math.pi, s_i - lo))
            duck[lo:s_i] = np.maximum(duck[lo:s_i], ramp_dn)
        hi = min(n, e_i + int(0.55 * SR))
        if hi > e_i:
            ramp_up = 0.5 + 0.5 * np.cos(np.linspace(0, math.pi, hi - e_i))
            duck[e_i:hi] = np.maximum(duck[e_i:hi], ramp_up)
    gain = lambda db: 10 ** (duck * db / 20)
    m2 = mid_low * gain(-2.0) + mid_high * gain(-11.5) + voice
    s2 = side * gain(-3.0)
    narr_mix = np.stack([m2 + s2, m2 - s2], 1)

    # Fine-trim final integrated loudness cleanly toward -14.0 LUFS while respecting -1.0 dBTP headroom
    l_mix, tp_mix = measure_audio(ffmpeg, narr_mix)
    delta_db = max(-2.0, min(2.0, TARGET_LUFS - l_mix))
    if tp_mix + delta_db > -1.0:
        delta_db = min(delta_db, -1.0 - tp_mix)
    narr_mix *= 10 ** (delta_db / 20)
    report["narrated"] = mux_audio(ffmpeg, silent_mp4, narr_mix, narrated_out, use_mf)
    return report


# ---- Contact sheets ------------------------------------------------------------------------------------------------
def build_contact_sheets(out: Path, version: str, tour_only: bool = False, short_only: bool = False) -> None:
    contact = out / "contact"
    if not contact.exists():
        return
    label_font = font(BOLD, 22)

    # Tour contact sheet (16:9 tiles, 5 cols x 3 rows, crisp 480x270 tiles)
    tour_shots = sorted(contact.glob("[0-9][0-9].png")) if not short_only else []
    if tour_shots:
        tw, th, pad, cols = 480, 270, 12, 5
        rows = math.ceil(len(tour_shots) / cols)
        sheet = Image.new("RGB", (cols * (tw + pad) + pad, rows * (th + 34) + pad), (14, 15, 14))
        draw = ImageDraw.Draw(sheet)
        for i, p in enumerate(tour_shots):
            im = Image.open(p).resize((tw, th), Image.Resampling.LANCZOS)
            x, y = pad + (i % cols) * (tw + pad), pad + (i // cols) * (th + 34)
            sheet.paste(im, (x, y))
            draw.text((x + 4, y + th + 4), p.stem, font=label_font, fill=(170, 255, 195))
        dst = out / f"hud-desk-{version}-tour-contact-sheet.png"
        sheet.save(dst)
        log(f"saved {dst.name} ({len(tour_shots)} tiles)")

    # Short contact sheet (16:9 tiles, 4 cols x 2 rows, crisp 640x360 tiles)
    short_shots = sorted(contact.glob("short-S*.png")) if not tour_only else []
    if short_shots:
        tw, th, pad, cols = 640, 360, 14, 4
        rows = math.ceil(len(short_shots) / cols)
        sheet = Image.new("RGB", (cols * (tw + pad) + pad, rows * (th + 34) + pad), (14, 15, 14))
        draw = ImageDraw.Draw(sheet)
        for i, p in enumerate(short_shots):
            im = Image.open(p).resize((tw, th), Image.Resampling.LANCZOS)
            x, y = pad + (i % cols) * (tw + pad), pad + (i // cols) * (th + 34)
            sheet.paste(im, (x, y))
            draw.text((x + 4, y + th + 4), p.stem.replace("short-", ""), font=label_font, fill=(170, 255, 195))
        dst = out / f"hud-desk-{version}-short-contact-sheet.png"
        sheet.save(dst)
        log(f"saved {dst.name} ({len(short_shots)} tiles, 16:9)")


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
    tour_only = bool(plan.get("tourOnly"))
    width = int(plan.get("width", 3840))
    height = int(plan.get("height", 2160))

    tour_dir = out / "scenes"
    short_dir = out / "scenes-short"
    tour_dir.mkdir(parents=True, exist_ok=True)
    short_dir.mkdir(parents=True, exist_ok=True)
    meta_file = out / "clips-meta.json"
    meta = json.loads(meta_file.read_text(encoding="utf-8")) if meta_file.exists() else {"tour": {}, "short": {}}

    if not join_only:
        if not short_only:
            tour_r = Renderer(plan, short=False, width=width, height=height)
            for sc in plan["scenes"]:
                if only and sc["id"] not in only:
                    continue
                nf = resolve_narration(out, f"scene-{sc['id']}.mp3")
                info = tour_r.render_tour_scene(sc, nf, tour_dir)
                meta["tour"][sc["id"]] = info

        if not tour_only:
            short_r = Renderer(plan, short=True, width=width, height=height)
            for ssc in plan["shortScenes"]:
                if only and ssc["id"] not in only:
                    continue
                nf = resolve_narration(out, ssc.get("narration"), ssc.get("fallbackNarration"))
                info = short_r.render_short_scene(ssc, nf, short_dir)
                meta["short"][ssc["id"]] = info
        meta_file.write_text(json.dumps(meta, indent=2), encoding="utf-8")

    report_file = out / "master-report.json"
    audio_report: dict = json.loads(report_file.read_text(encoding="utf-8")) if report_file.exists() else {}
    audio_report["resolution"] = f"{width}x{height}"
    audio_report["glasses_treatment"] = "B-Normal (smooth Lanczos upscale only, no blur, no bloom, peak <= 0.92, true black, screen blend)"

    # Join & master Tour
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
            audio_report["tour"] = build_music_and_narrated(
                ffmpeg, out, tour_silent, tour_items,
                out / f"hud-desk-{version}-tour-music.mp4",
                out / f"hud-desk-{version}-tour-narrated.mp4",
                lead=TOUR_NARR_LEAD,
            )

    # Join & master Short (strictly < 58.0 s)
    if not tour_only:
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
            audio_report["short"] = build_music_and_narrated(
                ffmpeg, out, short_silent, short_items,
                out / f"hud-desk-{version}-short-music.mp4",
                out / f"hud-desk-{version}-short-narrated.mp4",
                lead=SHORT_NARR_LEAD,
            )

    report_file.write_text(json.dumps(audio_report, indent=2), encoding="utf-8")
    build_contact_sheets(out, version, tour_only=tour_only, short_only=short_only)


if __name__ == "__main__":
    main()
