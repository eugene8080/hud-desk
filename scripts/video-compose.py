"""Build the HUD Desk video clips from the recordings of scripts/make-video.mjs (which writes plan.json and calls this).

Every clip has the same format, so any subset joins with `ffmpeg -f concat -c copy`: H.264 High, yuv420p, 30 fps, a key
frame every 30 frames (closed GOP, so each clip starts on one), AAC 48 kHz stereo 192 kb/s. A clip's frame count is a
multiple of 16, because 16 video frames (0.5333 s) are exactly 25 AAC frames at 48 kHz: the audio track then ends with
the video and the joined video stays in sync.

The look (docs/video/storyboard-1.0.233.md): the glasses frame is light added over a soft-focus scene (additive blend,
black is transparent), with a glow, scaled by whole numbers with nearest neighbour (tour), so the pixel fonts stay sharp.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import shutil
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

FPS = 30
BLOCK = 16  # frames: see the module docstring
NARRATION_LEAD = 0.3  # seconds before a narration line starts
NARRATION_TAIL = 0.5  # seconds a clip runs on after its line
GREEN = (60, 255, 130)


def log(line: str) -> None:
    print(f"[compose] {line}", flush=True)


# ---- Fonts ---------------------------------------------------------------------------------------------------------
def font(names: list[str], size: int) -> ImageFont.FreeTypeFont:
    """The first font file found among names (Windows fonts first), else PIL's default at that size."""
    folders = [Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts", Path("/usr/share/fonts/truetype/dejavu")]
    for name in names:
        for folder in folders:
            path = folder / name
            if path.exists():
                return ImageFont.truetype(str(path), size)
    return ImageFont.load_default(size)


BOLD = ["segoeuib.ttf", "DejaVuSans-Bold.ttf"]
REGULAR = ["segoeui.ttf", "DejaVuSans.ttf"]
MONO = ["consolab.ttf", "DejaVuSansMono-Bold.ttf"]


# ---- Background ----------------------------------------------------------------------------------------------------
def procedural_background(width: int, height: int, seed: int = 7) -> np.ndarray:
    """A calm, soft-focus 'room by a window' made from gradients and blurred light discs: no stock footage."""
    rng = np.random.default_rng(seed)
    y = np.linspace(0.0, 1.0, height)[:, None, None]
    top = np.array([58, 70, 88]) / 255
    mid = np.array([84, 86, 90]) / 255
    low = np.array([40, 35, 32]) / 255
    base = np.where(y < 0.55, top + (mid - top) * (y / 0.55), mid + (low - mid) * ((y - 0.55) / 0.45))
    image = np.broadcast_to(base, (height, width, 3)).copy()
    canvas = Image.fromarray((image * 255).astype(np.uint8))
    layer = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    # A bright window on the left third, and a table edge below.
    draw.rectangle([int(width * 0.04), int(height * 0.08), int(width * 0.36), int(height * 0.62)], fill=(170, 190, 210, 90))
    draw.rectangle([0, int(height * 0.74), width, height], fill=(24, 20, 18, 120))
    for _ in range(46):
        r = int(rng.uniform(18, 95) * width / 1920)
        cx, cy = rng.uniform(0, width), rng.uniform(0, height * 0.8)
        warm = rng.random() < 0.6
        color = (255, 196, 128) if warm else (150, 190, 235)
        alpha = int(rng.uniform(25, 75))
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(*color, alpha))
    canvas = Image.alpha_composite(canvas.convert("RGBA"), layer).convert("RGB")
    canvas = canvas.filter(ImageFilter.GaussianBlur(radius=width / 64))
    return np.asarray(canvas, dtype=np.float32) / 255


class Background:
    """The scene behind the lens: the first .mp4/.mov, .png or .jpg in .local/video/background/, else the procedural one.

    A video (Eugene's room clip, 2026-12-08) is decoded once, small, blurred and darkened by ffmpeg: blurred enough that
    no logo or lettering in it can be read, the room still recognisable, darker so the green light stays the brightest
    thing. Each scene starts at its own place in the clip (start_scene) and a scene longer than the clip loops with a
    one-second crossfade inside the scene. The vertical short uses the middle of the same clip. A still picture or the
    procedural scene drifts slowly instead (whole pixels)."""

    MARGIN = 48
    SMALL = 480  # decode width of the long side: the frames are blurred, so they are scaled up smoothly per frame
    FADE = 1.0   # seconds of crossfade where a long scene loops the clip

    def __init__(self, out: Path, ffmpeg: str, width: int, height: int):
        self.width, self.height = width, height
        self.clip = None
        self.offset = 0.0
        folder = out / "background"
        files = sorted(p for p in folder.glob("*") if p.suffix.lower() in (".mp4", ".mov", ".png", ".jpg", ".jpeg")) if folder.exists() else []
        big = (width + 2 * self.MARGIN, height + 2 * self.MARGIN)
        if files and files[0].suffix.lower() in (".mp4", ".mov"):
            self._decode(ffmpeg, files[0])
            log(f"background: video {files[0].name}, {len(self.clip)} frames")
        elif files:
            image = Image.open(files[0]).convert("RGB")
            scale = max(big[0] / image.width, big[1] / image.height)
            image = image.resize((math.ceil(image.width * scale), math.ceil(image.height * scale)), Image.Resampling.LANCZOS)
            left, top = (image.width - big[0]) // 2, (image.height - big[1]) // 2
            image = image.crop((left, top, left + big[0], top + big[1])).filter(ImageFilter.GaussianBlur(radius=width / 60))
            self.still = np.asarray(image, dtype=np.float32) / 255 * 0.7
            log(f"background: picture {files[0].name}")
        else:
            cache = out / "cache" / f"background-{big[0]}x{big[1]}.png"
            if cache.exists():
                self.still = np.asarray(Image.open(cache).convert("RGB"), dtype=np.float32) / 255
            else:
                self.still = procedural_background(*big)
                cache.parent.mkdir(parents=True, exist_ok=True)
                Image.fromarray((self.still * 255).astype(np.uint8)).save(cache)
            log("background: procedural soft-focus scene")

    def _decode(self, ffmpeg: str, source: Path) -> None:
        portrait = self.height > self.width
        sw = self.SMALL if not portrait else round(self.SMALL * self.width / self.height)
        sh = round(sw * self.height / self.width)
        # Cover-crop to the output's shape (the short: the middle of the 16:9 clip), shrink, blur hard (sigma 7 at 480 px
        # wide is about 28 px at 1920: lettering is gone, shapes stay), darken.
        crop = "crop=ih*9/16:ih" if portrait else f"scale={self.width}:{self.height}:force_original_aspect_ratio=increase,crop={self.width}:{self.height}"
        vf = f"{crop},scale={sw}:{sh}:flags=area,gblur=sigma=7,eq=brightness=-0.04:saturation=0.85,fps={FPS}"
        data = subprocess.run([ffmpeg, "-v", "error", "-i", str(source), "-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                              capture_output=True, check=True).stdout
        self.clip = np.frombuffer(data, dtype=np.uint8).reshape(-1, sh, sw, 3)
        self.small = (sw, sh)

    def start_scene(self, index: int) -> None:
        """Each scene its own slice of the clip: a different start, spread over the clip's length."""
        if self.clip is not None:
            self.offset = (index * 7.3) % (len(self.clip) / FPS)

    def _clip_frame(self, s: float) -> np.ndarray:
        n = len(self.clip)
        length, fade = n / FPS, self.FADE
        while s >= length:
            s -= length - fade
        i = min(n - 1, int(s * FPS))
        small = self.clip[i].astype(np.float32)
        if s >= length - fade:  # crossfade into the clip's start, so the loop has no jump
            w = (s - (length - fade)) / fade
            j = min(n - 1, int((s - (length - fade)) * FPS))
            small = small * (1 - w) + self.clip[j].astype(np.float32) * w
        image = Image.fromarray(small.astype(np.uint8)).resize((self.width, self.height), Image.Resampling.BILINEAR)
        return np.asarray(image, dtype=np.float32) / 255 * 0.72

    def frame(self, t: float) -> np.ndarray:
        if self.clip is not None:
            return self._clip_frame(self.offset + t)
        dx = int(round(self.MARGIN + 34 * math.sin(2 * math.pi * t / 41)))
        dy = int(round(self.MARGIN + 22 * math.sin(2 * math.pi * t / 57 + 1.1)))
        return self.still[dy:dy + self.height, dx:dx + self.width]

    def close(self) -> None:
        self.clip = None


# ---- Glasses light -------------------------------------------------------------------------------------------------
def glasses_light(path: Path, scale: int, smooth_width: int | None = None) -> np.ndarray:
    """The simulator's RGBA frame (green, text in alpha) as light: composited on black, scaled by a whole number with
    nearest neighbour (or, for the short, to smooth_width), plus a glow (two blurs added)."""
    rgba = Image.open(path).convert("RGBA")
    black = Image.new("RGBA", rgba.size, (0, 0, 0, 255))
    black.alpha_composite(rgba)
    light = black.convert("RGB").resize((rgba.width * scale, rgba.height * scale), Image.Resampling.NEAREST)
    if smooth_width:
        light = light.resize((smooth_width, round(light.height * smooth_width / light.width)), Image.Resampling.LANCZOS)
    near = np.asarray(light.filter(ImageFilter.GaussianBlur(radius=2.2 * scale)), dtype=np.float32) / 255
    wide = np.asarray(light.filter(ImageFilter.GaussianBlur(radius=9 * scale)), dtype=np.float32) / 255
    sharp = np.asarray(light, dtype=np.float32) / 255
    return sharp * 1.05 + near * 0.55 + wide * 0.45


def dark_mask(width: int, height: int, box: tuple[int, int, int, int], strength: float = 0.5) -> np.ndarray:
    """Darken the scene behind the display a little (a lens tint), feathered at the edges, so the light reads."""
    mask = Image.new("L", (width, height), 0)
    ImageDraw.Draw(mask).rounded_rectangle([box[0] - 30, box[1] - 30, box[2] + 30, box[3] + 30], radius=60, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(radius=40))
    m = np.asarray(mask, dtype=np.float32)[:, :, None] / 255
    return 1.0 - strength * m - 0.15  # the whole lens is slightly tinted


# ---- Overlays ------------------------------------------------------------------------------------------------------
def rgba_text_box(text: str, face: ImageFont.FreeTypeFont, max_width: int, pad: tuple[int, int] = (26, 12),
                  fill=(255, 255, 255, 255), box=(0, 0, 0, 165)) -> Image.Image:
    """A caption: wrapped text on a rounded translucent box."""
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


BADGE_TEXT = {"tap": "Tap", "double": "Double tap", "down": "Swipe down", "up": "Swipe up", "swipe": "Swipe",
              "hold": "Press and hold", "talk": "Hold to talk", "release": "Release", "phone": "Tap on the phone",
              "click": "Click in Chrome", "type": "Typing"}


def badge_image(badge: str, scale: float = 1.0) -> Image.Image | None:
    """The gesture badge: an icon and its name, or the key caps of a key or chord."""
    if not badge:
        return None
    h = int(64 * scale)
    label_face = font(BOLD, int(27 * scale))
    key_face = font(MONO, int(25 * scale))
    image = Image.new("RGBA", (int(560 * scale), h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    if badge.startswith("key:"):
        parts = badge[4:].split("+")
        x = int(12 * scale)
        cap_h = int(44 * scale)
        draw.rounded_rectangle([0, 0, 10, h - 1], radius=8, fill=(0, 0, 0, 0))
        icon_w = int(40 * scale)
        # A small keyboard icon, then the caps.
        kx, ky = x, (h - int(24 * scale)) // 2
        draw.rounded_rectangle([kx, ky, kx + icon_w, ky + int(24 * scale)], radius=4, outline=(*GREEN, 255), width=2)
        for r in range(2):
            for c in range(5):
                draw.rectangle([kx + 5 + c * int(7 * scale), ky + 5 + r * int(7 * scale), kx + 8 + c * int(7 * scale), ky + 8 + r * int(7 * scale)], fill=(*GREEN, 255))
        x += icon_w + int(14 * scale)
        for i, part in enumerate(parts):
            if i:
                draw.text((x, (h - int(30 * scale)) / 2), "+", font=label_face, fill=(255, 255, 255, 255))
                x += int(24 * scale)
            x += keycap(draw, x, (h - cap_h) // 2, part, key_face, cap_h) + int(6 * scale)
        width = x + int(8 * scale)
    else:
        text = BADGE_TEXT.get(badge, badge)
        cx, cy, r = int(38 * scale), h // 2, int(13 * scale)
        line = (*GREEN, 255)
        if badge in ("tap", "phone", "click"):
            draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=line, width=3)
            draw.ellipse([cx - 6, cy - 6, cx + 6, cy + 6], fill=line)
        elif badge == "double":
            for d in (-8, 8):
                draw.ellipse([cx + d - r + 2, cy - r + 2, cx + d + r - 2, cy + r - 2], outline=line, width=3)
        elif badge in ("down", "up"):
            sign = 1 if badge == "down" else -1
            draw.line([cx, cy - sign * 16, cx, cy + sign * 14], fill=line, width=4)
            draw.polygon([(cx - 10, cy + sign * 6), (cx + 10, cy + sign * 6), (cx, cy + sign * 20)], fill=line)
            draw.ellipse([cx - 6, cy - sign * 22 - 6, cx + 6, cy - sign * 22 + 6], fill=line)
        elif badge == "swipe":  # phone glasses-preview: horizontal swipe (left = next page)
            draw.line([cx - 16, cy, cx + 14, cy], fill=line, width=4)
            draw.polygon([(cx - 6, cy - 10), (cx - 6, cy + 10), (cx - 20, cy)], fill=line)
            draw.ellipse([cx + 16 - 6, cy - 6, cx + 16 + 6, cy + 6], fill=line)
        elif badge in ("hold", "talk"):
            draw.ellipse([cx - 7, cy - 7, cx + 7, cy + 7], fill=line)
            draw.arc([cx - r - 4, cy - r - 4, cx + r + 4, cy + r + 4], start=-90, end=200, fill=line, width=4)
        elif badge == "release":
            draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=line, width=3)
        draw.text((int(66 * scale), (h - int(36 * scale)) / 2), text, font=label_face, fill=(255, 255, 255, 255))
        width = int(66 * scale + label_face.getlength(text) + 22 * scale)
    out = Image.new("RGBA", (width, h), (0, 0, 0, 0))
    ImageDraw.Draw(out).rounded_rectangle([0, 0, width - 1, h - 1], radius=h // 2, fill=(8, 14, 10, 200), outline=(*GREEN, 220), width=2)
    out.alpha_composite(image.crop((0, 0, width, h)))
    return out


def blend(frame: np.ndarray, overlay: Image.Image, x: int, y: int, alpha: float = 1.0) -> None:
    """Alpha-blend an RGBA PIL overlay onto the float frame at (x, y), clipped to the frame."""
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


# ---- Scene timelines -----------------------------------------------------------------------------------------------
@dataclass
class Timeline:
    frames: list  # [(t seconds, path)]
    phone: list
    events: list
    end: float


def load_capture(out: Path, sid: str) -> Timeline | None:
    folder = out / "capture" / sid
    manifest = folder / "manifest.json"
    if not manifest.exists():
        return None
    m = json.loads(manifest.read_text(encoding="utf-8"))
    return Timeline([(f["t"] / 1000, folder / f["file"]) for f in m["frames"]], [(f["t"] / 1000, folder / f["file"]) for f in m.get("phone", [])],
                    [{**e, "t": e["t"] / 1000} for e in m["events"]], m["end"] / 1000)


def at(items: list, t: float):
    """The last (time, value) item at or before t (the first one before the first time)."""
    if not items:
        return None
    lo, hi = 0, len(items) - 1
    if t < items[0][0]:
        return items[0][1]
    while lo < hi:
        mid = (lo + hi + 1) // 2
        if items[mid][0] <= t:
            lo = mid
        else:
            hi = mid - 1
    return items[lo][1]


def captions_of(scene: dict, timeline: Timeline | None, duration: float) -> list[tuple[float, float, str]]:
    """(start, end, text): each step's caption from its input to the next step's; the first from the clip's start."""
    steps = [e for e in (timeline.events if timeline else []) if "caption" in e and e["caption"]]
    if not steps:
        return [(0.0, duration, scene.get("caption", ""))] if scene.get("caption") else []
    rows = []
    for i, e in enumerate(steps):
        start = 0.0 if i == 0 else e["t"]
        end = steps[i + 1]["t"] if i + 1 < len(steps) else duration
        if rows and rows[-1][2] == e["caption"]:
            rows[-1] = (rows[-1][0], end, e["caption"])
        else:
            rows.append((start, end, e["caption"]))
    return rows


def srt_time(seconds: float) -> str:
    ms = int(round(seconds * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def write_srt(path: Path, rows: list[tuple[float, float, str]]) -> None:
    path.write_text("".join(f"{i + 1}\n{srt_time(a)} --> {srt_time(b)}\n{text}\n\n" for i, (a, b, text) in enumerate(rows)), encoding="utf-8")


class Retime:
    """Paces a recording step by step (Eugene, 2026-12-08: one action per step, slow enough to follow; the tour at most
    4 minutes, cutting waits, not steps). After each input the clip keeps the first `cap` seconds (what the input made
    happen: menu slides, page turns, moving dots play at their real speed) and cuts the rest of a long wait; nothing is
    sped up. cap = scale * max(2.0 s, 0.28 s a word of the step's caption); the stretch before the first input keeps at
    most 0.6 s and the one after the last input cap + 0.4 s. fwd maps a recording time to clip time, inv the other way."""

    def __init__(self, timeline: "Timeline", start: float, end: float, scale: float = 1.0, min_cap: float = 2.0,
                 tail: float | None = None):
        # min_cap: the least a step keeps (the tour 2.0 s; the lifestyle video, which has no step captions, less). A step's
        # own 'keep' (scripts/make-video.mjs h.step) replaces the rule for that step. A huge min_cap (cafe realtime) also
        # keeps the lead-in before the first input, so recording time matches the POV clip's clock.
        # tail: what the stretch after the last input keeps, in place of its cap + 0.4 s. The lifestyle Short ends a
        # recording early (before a later input) and keeps all of the recording up to that point (math.inf).
        events = sorted((e for e in timeline.events if start <= e["t"] <= end), key=lambda e: e["t"])
        caption = ""
        first_cap = min_cap if min_cap >= 100 else 0.6
        marks = [(start, first_cap)]
        for e in events:
            caption = e.get("caption", caption) or caption
            keep = e.get("keep")
            marks.append((e["t"], scale * (keep if isinstance(keep, (int, float)) else max(min_cap, 0.28 * len(caption.split())))))
        marks.append((end, 0.0))
        self.segments = []
        at = 0.0
        for i, ((a, cap), (b, _)) in enumerate(zip(marks, marks[1:])):
            if b <= a:
                continue
            last = i == len(marks) - 2 and i > 0
            keep = min(b - a, tail if (last and tail is not None) else cap + (0.4 if last else 0.0))
            self.segments.append((a, b, at, keep))
            at += keep
        self.length = at
        self.end = end

    def fwd(self, t: float) -> float:
        for a, b, at, keep in self.segments:
            if t <= b:
                return at + min(max(0.0, t - a), keep)
        return self.length

    def inv(self, u: float) -> float:
        for a, b, at, keep in self.segments:
            if u < at + keep:
                return a + (u - at)
        return self.end


# ---- Encoding ------------------------------------------------------------------------------------------------------
def encoder(ffmpeg: str, path: Path, width: int, height: int, seconds: float, narration: Path | None) -> subprocess.Popen:
    """An ffmpeg process that reads raw RGB frames on stdin and writes one clip in the shared format."""
    audio = (["-i", str(narration)] if narration else ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"])
    if narration:
        delay = int(NARRATION_LEAD * 1000)
        # Loudness-normalised (EBU R128, -16 LUFS, peaks at most -1.5 dBTP: no clipping), then placed 0.3 s in.
        afilter = (f"[1:a]loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,aformat=channel_layouts=stereo,"
                   f"adelay={delay}|{delay},apad,atrim=0:{seconds:.6f}[a]")
    else:
        afilter = f"[1:a]atrim=0:{seconds:.6f}[a]"
    return subprocess.Popen([ffmpeg, "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{width}x{height}", "-r", str(FPS), "-i", "-",
                             *audio, "-filter_complex", afilter, "-map", "0:v", "-map", "[a]",
                             "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-profile:v", "high", "-pix_fmt", "yuv420p",
                             "-g", str(FPS), "-keyint_min", str(FPS), "-sc_threshold", "0", "-x264-params", "open-gop=0",
                             "-r", str(FPS), "-video_track_timescale", "15360",
                             "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-t", f"{seconds:.6f}",
                             "-movflags", "+faststart", str(path)], stdin=subprocess.PIPE)


def probe_seconds(ffmpeg: str, path: Path) -> float:
    probe = str(Path(ffmpeg).with_name("ffprobe.exe" if ffmpeg.lower().endswith(".exe") else "ffprobe")) if os.sep in ffmpeg or "/" in ffmpeg else "ffprobe"
    result = subprocess.run([probe, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], capture_output=True, text=True)
    return float(result.stdout.strip())


# ---- Rendering -----------------------------------------------------------------------------------------------------
class Renderer:
    def __init__(self, plan: dict, short: bool):
        self.plan = plan
        self.short = short
        self.out = Path(plan["out"])
        self.ffmpeg = plan["ffmpeg"]
        self.root = Path(plan["root"])
        self.w, self.h = (1080, 1920) if short else (1920, 1080)
        self.bg = Background(self.out, self.ffmpeg, self.w, self.h)
        self.cache: dict = {}
        s = 1.4 if short else 1.0
        self.caption_face = font(BOLD, int(40 * s))
        self.note_face = font(REGULAR, int(24 * s))
        self.chapter_face = font(MONO, int(26 * s))
        self.title_face = font(BOLD, 120 if not short else 130)
        self.sub_face = font(BOLD, 44 if not short else 50)

    # Layouts: where the glasses light goes, its scale, and the phone.
    def layout(self, phone: bool) -> dict:
        if self.short:
            return {"scale": 2, "smooth": 1080, "x": 0, "y": 700, "gw": 1080, "gh": 540}
        if phone:
            return {"scale": 2, "smooth": None, "x": 64, "y": 230, "gw": 1152, "gh": 576, "px": 1356, "py": 82, "pw": 456, "ph": 963}
        return {"scale": 3, "smooth": None, "x": 96, "y": 84, "gw": 1728, "gh": 864}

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
        key = ("phone", str(path))
        if self.cache.get("phone_key") != key:
            shot = Image.open(path).convert("RGB")
            inner_w, inner_h = lay["pw"] - 24, lay["ph"] - 24
            shot = shot.resize((inner_w, round(shot.height * inner_w / shot.width)), Image.Resampling.LANCZOS).crop((0, 0, inner_w, inner_h))
            frame = Image.new("RGBA", (lay["pw"], lay["ph"]), (0, 0, 0, 0))
            draw = ImageDraw.Draw(frame)
            draw.rounded_rectangle([0, 0, lay["pw"] - 1, lay["ph"] - 1], radius=46, fill=(16, 17, 18, 255), outline=(90, 92, 95, 255), width=3)
            mask = Image.new("L", (inner_w, inner_h), 0)
            ImageDraw.Draw(mask).rounded_rectangle([0, 0, inner_w - 1, inner_h - 1], radius=34, fill=255)
            frame.paste(shot, (12, 12), mask)
            self.cache["phone_key"] = key
            self.cache["phone"] = frame
        return self.cache["phone"]

    def still_image(self, file: str) -> Image.Image:
        key = ("still", file)
        if key not in self.cache:
            image = Image.open(self.root / file).convert("RGB")
            if self.short:
                box = (980, 1180)
            else:
                box = (1600, 860) if image.width > image.height else (900, 860)
            scale = min(box[0] / image.width, box[1] / image.height)
            image = image.resize((round(image.width * scale), round(image.height * scale)), Image.Resampling.LANCZOS)
            framed = Image.new("RGBA", (image.width + 16, image.height + 16), (0, 0, 0, 0))
            ImageDraw.Draw(framed).rounded_rectangle([0, 0, framed.width - 1, framed.height - 1], radius=22, fill=(18, 18, 20, 255), outline=(80, 82, 86, 255), width=2)
            framed.paste(image, (8, 8))
            self.cache[key] = framed
        return self.cache[key]

    def text_overlay(self, kind: str, text: str, width: int) -> Image.Image:
        key = (kind, text, width)
        if key not in self.cache:
            if kind == "caption":
                self.cache[key] = rgba_text_box(text, self.caption_face, width)
            elif kind == "note":
                self.cache[key] = rgba_text_box(text, self.note_face, width, pad=(16, 6), fill=(220, 226, 222, 255), box=(0, 0, 0, 120))
            elif kind == "chapter":
                image = Image.new("RGBA", (int(self.chapter_face.getlength(text.upper())) + 40, 52), (0, 0, 0, 0))
                draw = ImageDraw.Draw(image)
                draw.rectangle([0, 10, 5, 42], fill=(*GREEN, 255))
                draw.text((18, 10), text.upper(), font=self.chapter_face, fill=(*GREEN, 255))
                self.cache[key] = image
            elif kind == "badge":
                self.cache[key] = badge_image(text, 1.35 if self.short else 1.0)
        return self.cache[key]

    def card(self, kind: str, frame: np.ndarray, t: float) -> None:
        """Title and end cards: large text over the scene (the intro keeps the glasses light underneath, dimmed)."""
        key = ("card", kind)
        if key not in self.cache:
            image = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
            draw = ImageDraw.Draw(image)
            title = "HUD Desk"
            sub = f"{self.plan['version']} for Even Realities G2" if kind == "title" else "eugene8080.github.io/hud-desk"
            line2 = "Your PC's agents, mail, chats and reading, on your glasses" if kind == "title" else "On Even Hub. Source on GitHub."
            cy = self.h * (0.40 if not self.short else 0.42)
            for face, text, y, fill in ((self.title_face, title, cy - 120, (*GREEN, 255)), (self.sub_face, sub, cy + 30, (240, 244, 240, 255)),
                                        (self.note_face, line2, cy + 100, (205, 212, 208, 255))):
                draw.text(((self.w - face.getlength(text)) / 2, y), text, font=face, fill=fill)
            glow = image.filter(ImageFilter.GaussianBlur(radius=14))
            self.cache[key] = (Image.alpha_composite(glow, image), image)
        glow, image = self.cache[key]
        fade = min(1.0, t / 0.6)
        backdrop = Image.new("RGBA", (self.w, int(self.h * 0.5)), (0, 0, 0, 120))
        blend(frame, backdrop, 0, int(self.h * 0.18), fade)
        blend(frame, glow, 0, 0, fade)

    def render_scene(self, scene: dict, sid_out: str, timeline: Timeline | None, stills: list | None, duration_hint: float,
                     narration: Path | None, captions_override: list | None, window: tuple[float, float] | None, folder: Path) -> dict:
        """Render one clip (captioned and clean) and its .srt. window: (start, end) seconds of the recording to use."""
        phone = bool(scene.get("phone")) and not self.short
        lay = self.layout(phone)
        start = window[0] if window else 0.0
        end = (window[1] if window else timeline.end) if timeline else 0.0
        retime = None
        need = 0.0
        if narration:
            need = probe_seconds(self.ffmpeg, narration) + NARRATION_LEAD + NARRATION_TAIL
        if timeline:
            # The narration needs the clip this long: give the steps more time (up to their full recording) before
            # holding the last frame.
            for scale in (1.0, 1.15, 1.3, 1.5, 1.75, 2.0, 2.5, 3.0, 4.0, 6.0):
                retime = Retime(timeline, start, end, scale)
                if retime.length >= need:
                    break
            length = retime.length
        elif stills:
            length = sum(s["ms"] for s in stills) / 1000
        else:
            length = duration_hint
        self.bg.start_scene(int(''.join(ch for ch in sid_out if ch.isdigit()) or 0))
        narration_seconds = need - NARRATION_LEAD - NARRATION_TAIL if narration else 0.0
        seconds = max(length, need)
        frames = math.ceil(seconds * FPS / BLOCK) * BLOCK
        seconds = frames / FPS
        if captions_override is not None:
            caption_rows = captions_override
        elif retime:
            rows = [(a, b, c) for a, b, c in captions_of(scene, timeline, end) if b > start and a < end]
            caption_rows = [(retime.fwd(max(a, start)), retime.fwd(min(b, end)), c) for a, b, c in rows]
            if caption_rows:
                caption_rows[0] = (0.0, caption_rows[0][1], caption_rows[0][2])
                caption_rows[-1] = (caption_rows[-1][0], seconds, caption_rows[-1][2])
        else:
            caption_rows = captions_of(scene, timeline, seconds)
        stem = f"{sid_out}-{scene['slug']}" if not sid_out.startswith("S") else f"{sid_out}-{scene['slug']}"
        clip, clean = folder / f"{stem}.mp4", folder / f"{stem}-clean.mp4"
        write_srt(folder / f"{stem}.srt", caption_rows)
        if narration:
            shutil.copyfile(narration, folder / f"{stem}.mp3")
        enc_a = encoder(self.ffmpeg, clip, self.w, self.h, seconds, narration)
        enc_b = encoder(self.ffmpeg, clean, self.w, self.h, seconds, None)
        badges = []
        if timeline:
            for e in timeline.events:
                if not start <= e["t"] <= end:
                    continue
                if e.get("badge"):
                    badges.append((retime.fwd(e["t"]), e["badge"]))
                elif e.get("key"):
                    badges.append((retime.fwd(e["t"]), "key:" + e["key"]))
                elif e.get("touch"):
                    badges.append((retime.fwd(e["t"]), "phone"))
        elif stills:
            t = 0.0
            for s in stills:
                if s.get("badge"):
                    badges.append((t + 0.4, s["badge"]))
                t += s["ms"] / 1000
        touches = [(retime.fwd(e["t"]), e["touch"]) for e in (timeline.events if timeline else []) if e.get("touch") and start <= e["t"] <= end]
        contact = None
        for i in range(frames):
            t = i / FPS
            frame = self.bg.frame(t).copy()
            frame *= self.mask(lay) if (timeline or scene.get("card") == "title") and not stills else 0.85
            source_t = retime.inv(t) if retime else t
            if timeline and timeline.frames:
                path = at(timeline.frames, source_t)
                region = frame[lay["y"]:lay["y"] + lay["gh"], lay["x"]:lay["x"] + lay["gw"]]
                light = self.light(path, lay)
                if scene.get("card") == "title":
                    light = light * 0.55
                region += light[:region.shape[0], :region.shape[1]]
            if phone and timeline and timeline.phone:
                ppath = at(timeline.phone, source_t)
                blend(frame, self.phone_image(ppath, lay), lay["px"], lay["py"])
                for tt, touch in touches:
                    if 0 <= t - tt < 0.6:
                        k = (t - tt) / 0.6
                        ring = Image.new("RGBA", (120, 120), (0, 0, 0, 0))
                        r = 14 + 40 * k
                        ImageDraw.Draw(ring).ellipse([60 - r, 60 - r, 60 + r, 60 + r], outline=(255, 255, 255, 230), width=5)
                        inner_w = lay["pw"] - 24
                        sx = lay["px"] + 12 + touch["x"] * inner_w / 360
                        sy = lay["py"] + 12 + touch["y"] * inner_w / 360
                        blend(frame, ring, int(sx - 60), int(sy - 60), 1 - k)
            if stills:
                elapsed = 0.0
                for j, s in enumerate(stills):
                    span = s["ms"] / 1000
                    if t < elapsed + span or j == len(stills) - 1:
                        image = self.still_image(s["file"])
                        fade = min(1.0, (t - elapsed) / 0.25) if j else 1.0
                        cy = 110 if not self.short else 560
                        blend(frame, image, (self.w - image.width) // 2, cy + (860 - image.height) // 2 if not self.short else cy, fade)
                        break
                    elapsed += span
            if scene.get("card"):
                self.card(scene["card"], frame, t)
            # Badges: from each input for 1.1 s (a typed key for 0.45 s, the newest replaces the older ones).
            active = [(tt, b) for tt, b in badges if 0 <= t - tt < (0.45 if b.startswith("key:") and len(b) <= 6 else 1.1)]
            if active:
                tt, b = active[-1]
                image = self.text_overlay("badge", b, 0)
                if image is not None:
                    alpha = min(1.0, (t - tt) / 0.08) * min(1.0, ((0.45 if b.startswith("key:") and len(b) <= 6 else 1.1) - (t - tt)) / 0.25)
                    bx = self.w - image.width - (36 if not self.short else 48)
                    by = 10 if not self.short else 150
                    blend(frame, image, bx, by, alpha)
            clean_bytes = (np.clip(frame, 0, 1) * 255).astype(np.uint8).tobytes()
            # The captioned clip: the chapter, the scene's note and the step's caption on top.
            chapter = self.text_overlay("chapter", scene.get("chapter", ""), 0)
            blend(frame, chapter, 28 if not self.short else 40, 14 if not self.short else 60)
            caption = next((c for a, b, c in caption_rows if a <= t < b), caption_rows[-1][2] if caption_rows and t >= caption_rows[-1][0] else "")
            if caption:
                width = (lay["gw"] if phone else self.w) - 120 if not self.short else 980
                image = self.text_overlay("caption", caption, width)
                center = (lay["x"] + lay["gw"] // 2) if phone else self.w // 2
                cy = (self.h - image.height - 26) if not self.short else 420
                blend(frame, image, center - image.width // 2, cy)
                if scene.get("note"):
                    note = self.text_overlay("note", scene["note"], width)
                    blend(frame, note, center - note.width // 2, cy - note.height - 8 if not self.short else 1300)
            elif scene.get("note"):
                note = self.text_overlay("note", scene["note"], 1200)
                blend(frame, note, (self.w - note.width) // 2, self.h - note.height - 30)
            caption_bytes = (np.clip(frame, 0, 1) * 255).astype(np.uint8)
            if i == int(frames * 0.62):
                contact = caption_bytes.copy()
            enc_a.stdin.write(caption_bytes.tobytes())
            enc_b.stdin.write(clean_bytes)
        for enc in (enc_a, enc_b):
            enc.stdin.close()
            if enc.wait() != 0:
                raise RuntimeError(f"ffmpeg failed for {stem}")
        if contact is not None:
            (self.out / "contact").mkdir(parents=True, exist_ok=True)
            Image.fromarray(contact).save(self.out / "contact" / f"{'short-' if self.short else ''}{sid_out}.png")
        log(f"{folder.name}/{stem}.mp4 {seconds:.2f} s{' (narration %.1f s)' % narration_seconds if narration else ''}")
        return {"stem": stem, "seconds": seconds}


# ---- Joining -------------------------------------------------------------------------------------------------------
def join(plan: dict) -> None:
    out, ffmpeg = Path(plan["out"]), plan["ffmpeg"]
    version = plan["version"]
    tour_dir, short_dir = out / "scenes", out / "scenes-short"
    for folder, ids in ((tour_dir, [s["id"] for s in plan["scenes"]]), (short_dir, [s["id"] for s in plan["shortScenes"]])):
        if not folder.exists():
            continue
        lines = []
        left_out = {s["id"] for s in plan["scenes"] if s.get("inOrder") is False}
        for sid in ids:
            clips = sorted(p for p in folder.glob(f"{sid}-*.mp4") if not p.stem.endswith("-clean"))
            if clips and sid not in left_out:
                lines.append(f"file '{clips[0].name}'")
            elif clips:
                lines.append(f"# file '{clips[0].name}'")  # built, left out of the default cut: remove the '# ' to add it
        # order.txt follows the clips that exist, until someone edits it by hand (Eugene drops or adds scenes there): a copy
        # of what was last written, order.generated.txt, tells the two apart, and a hand-edited list is kept as it is.
        order, generated = folder / "order.txt", folder / "order.generated.txt"
        text = "# Clips in play order (ffmpeg concat list). Delete a line to drop a scene; add a line to add one.\n" + "\n".join(lines) + "\n"
        edited = order.exists() and (not generated.exists() or order.read_text(encoding="utf-8") != generated.read_text(encoding="utf-8"))
        if lines and not edited:
            order.write_text(text, encoding="utf-8")
            generated.write_text(text, encoding="utf-8")
        elif edited:
            log(f"{folder.name}/order.txt was edited by hand: kept")
    runs = [(tour_dir / "order.txt", out / f"hud-desk-{version}-tour.mp4", False),
            (tour_dir / "order.txt", out / f"hud-desk-{version}-tour-silent.mp4", True),
            (short_dir / "order.txt", out / f"hud-desk-{version}-short.mp4", False)]
    for order, target, silent in runs:
        if not order.exists() or not any(l.startswith("file ") for l in order.read_text(encoding="utf-8").splitlines()):
            continue
        if silent:
            # The same video stream (captions burned in), the narration replaced by silence.
            command = [ffmpeg, "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(order), "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
                       "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", str(target)]
        else:
            command = [ffmpeg, "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(order), "-c", "copy", "-movflags", "+faststart", str(target)]
        subprocess.run(command, check=True)
        log(f"joined {target.name}: {probe_seconds(ffmpeg, target):.1f} s")
    # The contact sheet: one frame per tour scene.
    contact = out / "contact"
    shots = sorted(p for p in contact.glob("[0-9][0-9].png")) if contact.exists() else []
    if shots:
        thumbs = [Image.open(p).resize((384, 216), Image.Resampling.LANCZOS) for p in shots]
        cols = 6
        rows = math.ceil(len(thumbs) / cols)
        sheet = Image.new("RGB", (cols * 392 + 8, rows * 240 + 8), (14, 14, 14))
        draw = ImageDraw.Draw(sheet)
        label = font(BOLD, 16)
        for i, (p, thumb) in enumerate(zip(shots, thumbs)):
            x, y = 8 + (i % cols) * 392, 8 + (i // cols) * 240
            sheet.paste(thumb, (x, y))
            draw.text((x, y + 218), p.stem, font=label, fill=(200, 255, 210))
        sheet.save(out / f"hud-desk-{version}-contact-sheet.png")
        log(f"contact sheet: {len(shots)} scenes")


# ---- Lifestyle video (Eugene, 2026-12-08; docs/video/storyboard-lifestyle.md) ----------------------------------------
# Per situation: an AI-made wide shot (Eugene's wide-N-*.mp4, cut to 4-6 s), then the real glasses display recorded in the
# simulator over an AI-made first-person clip (pov-N-*.mp4). Until a clip exists its shot is a placeholder: a black card
# with the situation's name for a wide shot, the tour's conference-room clip blurred and dimmed behind the glasses for a
# POV shot; the clip's file name then ends in '-placeholder'. One caption per situation, the end card, and a small fixed
# line on the first and the last shot saying what is AI. Two cuts: 16:9 1920x1080 and 9:16 1080x1920, each its own folder
# of shot clips (the tour's clip format, so any subset joins with -c copy) and an order.txt. The joined videos crossfade
# every cut by 0.3 s (re-encoded) and are silent: the coordinator adds the music.
# A third cut, the Short (9x16-short, Eugene 2026-12-10): the 9:16 layout with shorter shots, so the joined video stays at
# 59 s or less. YouTube blocks worldwide a Short longer than one minute that carries a Content ID claim of any type
# (docs/video/storyboard-lifestyle.md 'YouTube'). Each scene's `short` in scripts/make-video.mjs gives its lengths.
LS_CUTS = ("16x9", "9x16", "9x16-short")
LS_SHORT_MAX = 59.0            # the joined Short must not be longer than this (seconds); the build stops if it is
LS_XFADE = 0.3                 # seconds of crossfade between two shots in the joined cuts
LS_WIDE = (4.0, 5.0, 6.0)      # shortest, usual and longest wide shot (seconds)
LS_WIDE_LEAD = 0.3             # the first 0.3 s of an AI clip are skipped (generators often start on a settling frame)
LS_PLACEHOLDER_WIDE = 5.0      # a wide placeholder card
LS_END = 4.5                   # the end card
LS_MIN_CAP = 1.5               # Retime min_cap: the least each input keeps when its step names no 'keep'
LS_POV_SMALL = 854             # decode width of a POV clip: blurred a little, then scaled up per frame
LS_POV_GAIN = 0.86             # the world through the lens: a little darker, so the display's light reads
LS_POV_BAND_FEATHER = 60       # px: the fade at the top edge of a 9:16 POV band (scene povSpan), black above it
LS_PLACEHOLDER_GAIN = 0.72     # the tour's treatment of the conference-room clip
# The floating display on the wide shots (Eugene, 2026-12-08): the REAL glasses frames of that situation's recording,
# black keyed out (screen blend) with a green glow, tilted a little as a panel in front of and beside the person, in the
# upper-right third, screen-locked (no tracking). Never drawn by AI.
LS_PANEL_AT = 0.7              # seconds into the wide shot when the panel starts to fade in (the shot has settled)
LS_PANEL_FADE = 0.3            # its fade-in
LS_PANEL_WIDTH = (0.35, 0.50)  # panel width as a share of the frame width: 16:9, 9:16 (a scene's panel.w overrides 16:9)
LS_PANEL_TILT = 0.10           # the left edge (toward the person) is this share shorter than the right: a slight turn
LS_BACKING = 0.40              # the dark translucent backing behind the panel where the scene is bright or busy (Eugene's
                               # coordinator, 2026-12-08: 35-45 % black, soft edges, a little blur under it; none where dark
                               # and plain). Decided per shot from its first frame (backing_for); a scene's panel.backing
                               # (a number, 0 = none) overrides.
LS_BACKING_BRIGHT = 0.30       # mean luminance of the panel's area above which the backing is used ...
LS_BACKING_BUSY = 0.035        # ... or the spread of its fine detail (luminance minus a 4 px blur) above which
LS_MOTION_LIMIT = 0.03         # camera travel (share of the frame) above which a screen-locked panel would look wrong
LS_PORTRAIT_CROP_X = 0.36      # 9:16 cut of a wide shot: the crop's centre as a share of the source width (a scene's
                               # panel.cropX overrides: its head about a third from the left, the panel above right)
LS_STILL_SECONDS = 4.8         # a still wide shot (Ken Burns): its length ...
LS_STILL_ZOOM = 0.05           # ... and its slow push-in (5 % over the shot)
# The HUD Desk icon Eugene uploaded to Even Hub (store/icon/hud-desk-icon.png, 24x24 white pixel art '[>_]'), only ever
# scaled by a whole number with nearest neighbour, so its pixels stay crisp (Eugene, 2026-12-08). Used in two places only:
# the end card above 'HUD Desk', and small in the first shot's corner opposite the disclaimer line, fading out after 3 s.
LS_LOGO_END = 10               # 240 px on the end card
LS_LOGO_FIRST = 4              # 96 px in the first shot
LS_LOGO_FIRST_UNTIL = (3.0, 0.5)  # visible for 3 s, then a 0.5 s fade
IMAGE_SUFFIXES = (".png", ".jpg", ".jpeg", ".webp")
VIDEO_SUFFIXES = (".mp4", ".mov")


def frames_for(seconds: float) -> int:
    """Whole 16-frame blocks (the module docstring: audio and video end together), at least the given time."""
    return max(BLOCK, math.ceil(seconds * FPS / BLOCK) * BLOCK)


def clip_seconds(ffmpeg: str, path: Path) -> float:
    return probe_seconds(ffmpeg, path)


class LoopClip:
    """A background clip decoded once, small and treated by ffmpeg (cover-cropped to the output's shape, blurred, its
    colour eased), served by time. A shot longer than the clip loops it with a one-second crossfade, as the tour does,
    unless hold_last (lifestyle POV: play once from the start, then hold the last frame; no crossfade back)."""

    FADE = 1.0

    def __init__(self, ffmpeg: str, source: Path, width: int, height: int, small: int, blur: float, gain: float,
                 start: float = 0.0, need: float | None = None, eq: str = "", hold_last: bool = False,
                 crop_x: float | None = None, span: tuple[float, float] | None = None):
        # crop_x: where the cover crop is centred, as a share of the scaled source's width (None: the middle). The 9:16
        # lifestyle POV shots need it: their window is only 32 % of a 16:9 clip's width, and the hands can be off-centre
        # (scene povCropX, scripts/make-video.mjs).
        # span (x0, x1): instead of a cover crop, show this part of the source's width (shares) across the whole output
        # width, at its own aspect, as a band at the bottom of the frame; black above it, with a LS_POV_BAND_FEATHER fade
        # at the band's top edge (scene povSpan; Eugene, 2026-12-10: the whole keyboard and the phone, the TV, both knees
        # and the hand, "leave a bit of black space at the top").
        self.width, self.height, self.gain, self.hold_last = width, height, gain, hold_last
        self.band_h: int | None = None
        portrait = height > width
        sw = small if not portrait else round(small * width / height)
        sh = round(sw * height / width)
        sw, sh = sw - sw % 2, sh - sh % 2
        if crop_x is not None and not 0.0 <= crop_x <= 1.0:
            raise ValueError(f"crop_x must be a share of the width (0-1), got {crop_x!r}")
        if span is not None:
            x0, x1 = span
            if not 0.0 <= x0 < x1 <= 1.0:
                raise ValueError(f"span must be two shares of the width, 0 <= x0 < x1 <= 1, got {span!r}")
            src_w, src_h = probe_size(ffmpeg, source)
            band = round(width * src_h / (src_w * (x1 - x0)))
            band -= band % 2
            if band >= height:
                raise ValueError(f"span {span!r} of {source.name} is narrower than the {width}x{height} frame's own shape: "
                                 f"use a crop (povCropX) instead")
            self.band_h = band
            sh = round(sw * band / width)
            sh -= sh % 2
            # The span's columns, every row, scaled to the small decode size (the band's shape).
            crop = f"crop=iw*{x1 - x0:.6f}:ih:iw*{x0:.6f}:0,scale={sw}:{sh}:flags=area"
        else:
            # The crop's left edge, clamped inside the frame (commas inside the expression escaped for the filter graph).
            crop = (f"scale={sw}:{sh}:force_original_aspect_ratio=increase:flags=area,crop={sw}:{sh}" if crop_x is None else
                    f"scale={sw}:{sh}:force_original_aspect_ratio=increase:flags=area,"
                    f"crop={sw}:{sh}:min(max(iw*{crop_x}-{sw // 2}\\,0)\\,iw-{sw}):(ih-{sh})/2")
        vf = (f"{crop},"
              f"{f'gblur=sigma={blur},' if blur else ''}{eq + ',' if eq else ''}fps={FPS}")
        # Only the part a shot needs (plus the fade) when the clip is long enough; the whole clip otherwise.
        # hold_last: decode the whole clip once (no loop pad).
        seek = ["-ss", f"{start:.3f}", "-t", f"{need + self.FADE + 0.5:.3f}"] if need is not None and not hold_last else (
            ["-ss", f"{start:.3f}"] if start else [])
        data = subprocess.run([ffmpeg, "-v", "error", *seek, "-i", str(source), "-an", "-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                              capture_output=True, check=True).stdout
        self.clip = np.frombuffer(data, dtype=np.uint8).reshape(-1, sh, sw, 3)
        if not len(self.clip):
            raise RuntimeError(f"no frames decoded from {source}")

    def frame(self, t: float) -> np.ndarray:
        n = len(self.clip)
        if self.hold_last:
            i = min(n - 1, max(0, int(t * FPS)))
            small = self.clip[i].astype(np.float32)
        else:
            length, fade = n / FPS, min(self.FADE, n / FPS / 3)
            while t >= length:
                t -= length - fade
            i = min(n - 1, int(t * FPS))
            small = self.clip[i].astype(np.float32)
            if t >= length - fade and length > 2 * fade:  # crossfade into the clip's start, so the loop has no jump
                w = (t - (length - fade)) / fade
                j = min(n - 1, int((t - (length - fade)) * FPS))
                small = small * (1 - w) + self.clip[j].astype(np.float32) * w
        if self.band_h is not None:
            return band_frame(small, self.width, self.height, self.band_h, self.gain)
        image = Image.fromarray(small.astype(np.uint8)).resize((self.width, self.height), Image.Resampling.BILINEAR)
        return np.asarray(image, dtype=np.float32) / 255 * self.gain


def probe_size(ffmpeg: str, path: Path) -> tuple[int, int]:
    """(width, height) of a clip's first video stream, by the ffprobe beside ffmpeg (as probe_seconds)."""
    probe = str(Path(ffmpeg).with_name("ffprobe.exe" if ffmpeg.lower().endswith(".exe") else "ffprobe")) if os.sep in ffmpeg or "/" in ffmpeg else "ffprobe"
    result = subprocess.run([probe, "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height",
                             "-of", "csv=p=0:s=x", str(path)], capture_output=True, text=True, check=True)
    w, h = (int(v) for v in result.stdout.strip().split("x")[:2])
    return w, h


def band_frame(small: np.ndarray, width: int, height: int, band_h: int, gain: float) -> np.ndarray:
    """A POV band (povSpan): the small decoded frame scaled to width x band_h at the bottom of a black width x height
    frame, its top edge faded over LS_POV_BAND_FEATHER px so there is no hard line under the display."""
    image = Image.fromarray(np.asarray(small, dtype=np.uint8)).resize((width, band_h), Image.Resampling.BILINEAR)
    band = np.asarray(image, dtype=np.float32) / 255 * gain
    feather = min(LS_POV_BAND_FEATHER, band_h)
    band[:feather] *= np.linspace(0.0, 1.0, feather, dtype=np.float32)[:, None, None]
    frame = np.zeros((height, width, 3), dtype=np.float32)
    frame[height - band_h:] = band
    return frame


class StillClip:
    """A still picture as a background (an AI still instead of a clip): cover-cropped, blurred and dimmed like a clip."""

    def __init__(self, source: Path, width: int, height: int, blur: float, gain: float, crop_x: float | None = None,
                 span: tuple[float, float] | None = None):
        # crop_x, span: as LoopClip's (span: that part of the width as a band at the bottom, black above).
        image = Image.open(source).convert("RGB")
        if span is not None:
            x0, x1 = span
            if not 0.0 <= x0 < x1 <= 1.0:
                raise ValueError(f"span must be two shares of the width, 0 <= x0 < x1 <= 1, got {span!r}")
            part = image.crop((round(image.width * x0), 0, round(image.width * x1), image.height))
            band_h = round(width * part.height / part.width)
            if band_h >= height:
                raise ValueError(f"span {span!r} of {source.name} is narrower than the frame's own shape: use povCropX")
            part = part.resize((width, band_h), Image.Resampling.LANCZOS)
            if blur:
                part = part.filter(ImageFilter.GaussianBlur(radius=blur))
            self.still = band_frame(np.asarray(part), width, height, band_h, gain)
            return
        scale = max(width / image.width, height / image.height)
        image = image.resize((math.ceil(image.width * scale), math.ceil(image.height * scale)), Image.Resampling.LANCZOS)
        left = (image.width - width) // 2 if crop_x is None else int(min(max(image.width * crop_x - width / 2, 0), image.width - width))
        top = (image.height - height) // 2
        image = image.crop((left, top, left + width, top + height))
        if blur:
            image = image.filter(ImageFilter.GaussianBlur(radius=blur))
        self.still = np.asarray(image, dtype=np.float32) / 255 * gain

    def frame(self, t: float) -> np.ndarray:
        return self.still


def perspective_coeffs(dest: list[tuple[float, float]], src: list[tuple[float, float]]) -> list[float]:
    """PIL's PERSPECTIVE transform maps each output point to an input point: solve the 8 coefficients that take the
    4 dest corners (output) to the 4 src corners (input)."""
    rows, rhs = [], []
    for (x, y), (u, v) in zip(dest, src):
        rows.append([x, y, 1, 0, 0, 0, -u * x, -u * y]); rhs.append(u)
        rows.append([0, 0, 0, x, y, 1, -v * x, -v * y]); rhs.append(v)
    return list(np.linalg.solve(np.array(rows, dtype=np.float64), np.array(rhs, dtype=np.float64)))


def camera_motion(ffmpeg: str, source: Path, start: float, length: float) -> float:
    """How far the camera travels in a clip's used part, as the largest shift from its first frame (share of the frame),
    by phase correlation of small grey frames (6 a second). A screen-locked panel over more than LS_MOTION_LIMIT would
    seem to slide against the scene. Zoom (a slow push-in) is not a shift and is allowed."""
    w, h = 192, 108
    data = subprocess.run([ffmpeg, "-v", "error", "-ss", f"{start:.3f}", "-t", f"{length:.3f}", "-i", str(source), "-an",
                           "-vf", f"scale={w}:{h}:flags=area,fps=6,format=gray", "-f", "rawvideo", "-pix_fmt", "gray", "-"],
                          capture_output=True, check=True).stdout
    frames = np.frombuffer(data, dtype=np.uint8).reshape(-1, h, w).astype(np.float32)
    if len(frames) < 2:
        return 0.0
    window = np.outer(np.hanning(h), np.hanning(w))
    first = np.fft.fft2((frames[0] - frames[0].mean()) * window)
    worst = 0.0
    for frame in frames[1:]:
        spectrum = first * np.conj(np.fft.fft2((frame - frame.mean()) * window))
        corr = np.fft.ifft2(spectrum / (np.abs(spectrum) + 1e-9)).real
        dy, dx = np.unravel_index(int(np.argmax(corr)), corr.shape)
        dy = dy - h if dy > h // 2 else dy
        dx = dx - w if dx > w // 2 else dx
        worst = max(worst, abs(dx) / w, abs(dy) / h)
    return worst


def lens_mask(width: int, height: int, box: tuple[int, int, int, int], strength: float, base: float) -> np.ndarray:
    """dark_mask with its own overall tint: the scene stays visible around the display (base), darker behind it."""
    mask = Image.new("L", (width, height), 0)
    ImageDraw.Draw(mask).rounded_rectangle([box[0] - 30, box[1] - 30, box[2] + 30, box[3] + 30], radius=60, fill=255)
    m = np.asarray(mask.filter(ImageFilter.GaussianBlur(radius=40)), dtype=np.float32)[:, :, None] / 255
    return 1.0 - strength * m - base


class LifestyleCut:
    """One cut of the lifestyle video (16:9, 9:16, or the 9:16 Short): renders every shot clip into its folder.
    short: the 9:16 layout with each scene's `short` lengths (wide, pov, until) and the plan's shortEnd for the end card."""

    def __init__(self, plan: dict, portrait: bool, short: bool = False):
        if short and not portrait:
            raise ValueError("the Short is a 9:16 cut")
        self.plan, self.portrait, self.short = plan, portrait, short
        self.ffmpeg = plan["ffmpeg"]
        self.w, self.h = (1080, 1920) if portrait else (1920, 1080)
        self.name = "9x16-short" if short else ("9x16" if portrait else "16x9")
        self.folder = Path(plan["out"]) / self.name
        self.folder.mkdir(parents=True, exist_ok=True)
        self.contact = Path(plan["out"]) / "contact"
        self.contact.mkdir(parents=True, exist_ok=True)
        s = 1.4 if portrait else 1.0
        self.caption_face = font(BOLD, int(40 * s))
        self.ai_face = font(REGULAR, int(22 * s))
        self.note_face = font(REGULAR, int(22 * s))
        self.name_face = font(BOLD, 96 if not portrait else 104)
        self.small_face = font(REGULAR, 28 if not portrait else 34)
        self.cache: dict = {}
        # The glasses: 2x with nearest neighbour (16:9: the scene shows around the display), or 1080 px wide, smooth (9:16).
        self.lay = ({"scale": 2, "smooth": 1080, "x": 0, "y": 690, "gw": 1080, "gh": 540} if portrait
                    else {"scale": 2, "smooth": None, "x": 384, "y": 176, "gw": 1152, "gh": 576})
        self.report: dict = {}

    def short_seconds(self, scene: dict, key: str) -> float | None:
        """In the Short: the scene's `short` length for 'wide' or 'pov' (seconds, rounded up to whole 16-frame blocks by
        frames_for). None in the other cuts, or when the scene gives none (that shot keeps its usual length)."""
        if not self.short:
            return None
        value = (scene.get("short") or {}).get(key)
        if value is None:
            return None
        if not isinstance(value, (int, float)) or value <= 0:
            raise ValueError(f"{scene['id']}: short.{key} must be a positive number of seconds, got {value!r}")
        return float(value)

    # -- overlays ------------------------------------------------------------------------------------------------------
    def overlay(self, kind: str, text: str) -> Image.Image | None:
        key = (kind, text)
        if key not in self.cache:
            width = self.w - (100 if self.portrait else 240)
            if kind == "caption":
                self.cache[key] = rgba_text_box(text, self.caption_face, width)
            elif kind == "ai":
                self.cache[key] = rgba_text_box(text, self.ai_face, width, pad=(14, 6), fill=(225, 230, 226, 255), box=(0, 0, 0, 130))
            elif kind == "note":
                self.cache[key] = rgba_text_box(text, self.note_face, width, pad=(14, 5), fill=(215, 222, 218, 255), box=(0, 0, 0, 110))
            elif kind == "badge":
                self.cache[key] = badge_image(text, 1.35 if self.portrait else 1.0)
        return self.cache[key]

    def captions(self, frame: np.ndarray, caption: str, ai_line: bool, note: str | None = None, low: bool = False) -> None:
        """The situation's caption (bottom; near the top in 9:16 POV shots, low in 9:16 wide shots, where the floating
        panel takes the top), the scene's note, and the AI line (first and last shot)."""
        if caption:
            image = self.overlay("caption", caption)
            y = (self.h - image.height - 300 if low else 380) if self.portrait else self.h - image.height - 34
            blend(frame, image, (self.w - image.width) // 2, y)
            if note:
                n = self.overlay("note", note)
                # 9:16: directly under the caption, above the display. Under the display it covered the plane's raised
                # index finger (Eugene, 2026-12-10; checked with Eyes at 18.45 s of the Short): the hands are below.
                ny = (y + image.height + 12) if self.portrait else y - n.height - 10
                blend(frame, n, (self.w - n.width) // 2, ny)
        if ai_line:
            image = self.overlay("ai", self.plan["aiLine"])
            if self.portrait:
                blend(frame, image, (self.w - image.width) // 2, self.h - image.height - 90)
            else:
                blend(frame, image, 30, 24)

    def logo(self, scale: int) -> Image.Image | None:
        """The HUD Desk icon at a whole-number scale (nearest neighbour), with a soft dark shadow so the white pixels read
        on a bright scene. None when the plan names no icon."""
        key = ("logo", scale)
        if key not in self.cache:
            path = self.plan.get("logo")
            if not path or not Path(path).exists():
                self.cache[key] = None
            else:
                icon = Image.open(path).convert("RGBA")
                big = icon.resize((icon.width * scale, icon.height * scale), Image.Resampling.NEAREST)
                pad = max(8, scale * 2)
                out = Image.new("RGBA", (big.width + 2 * pad, big.height + 2 * pad), (0, 0, 0, 0))
                shadow = Image.new("RGBA", out.size, (0, 0, 0, 0))
                shadow.paste((0, 0, 0, 170), (pad, pad), big.getchannel("A"))
                out.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(radius=max(3, scale))))
                out.alpha_composite(big, (pad, pad))
                self.cache[key] = out
        return self.cache[key]

    def first_logo(self, frame: np.ndarray, t: float) -> None:
        """The small icon on the first shot, in the corner opposite the disclaimer line (16:9: the line is top left, the icon
        bottom right; 9:16: the line is at the bottom, the icon top left, clear of the panel at the top right)."""
        image = self.logo(LS_LOGO_FIRST)
        until, fade = LS_LOGO_FIRST_UNTIL
        alpha = 1.0 if t <= until else max(0.0, 1.0 - (t - until) / fade)
        if image is None or alpha <= 0:
            return
        x, y = (24, 24) if self.portrait else (self.w - image.width - 24, self.h - image.height - 24)
        blend(frame, image, x, y, alpha)

    def badge(self, frame: np.ndarray, badges: list, t: float) -> None:
        """The newest gesture or key badge, top right, from its input for 1.1 s (a typed key 0.45 s)."""
        span = lambda b: 0.45 if b.startswith("key:") and len(b) <= 6 else 1.1
        active = [(tt, b) for tt, b in badges if 0 <= t - tt < span(b)]
        if not active:
            return
        tt, b = active[-1]
        image = self.overlay("badge", b)
        if image is None:
            return
        alpha = min(1.0, (t - tt) / 0.08) * min(1.0, (span(b) - (t - tt)) / 0.25)
        blend(frame, image, self.w - image.width - (48 if self.portrait else 36), 150 if self.portrait else 22, alpha)

    # -- writing -------------------------------------------------------------------------------------------------------
    def write(self, stem: str, frames: int, render) -> dict:
        """Encode `frames` frames from render(i) -> float frame into <stem>.mp4 (silent track), keep a contact frame."""
        for old in self.folder.glob(f"{stem.split('-')[0]}-*"):
            old.unlink()
        path = self.folder / f"{stem}.mp4"
        seconds = frames / FPS
        enc = encoder(self.ffmpeg, path, self.w, self.h, seconds, None)
        contact = None
        for i in range(frames):
            frame = render(i)
            data = (np.clip(frame, 0, 1) * 255).astype(np.uint8)
            if i == int(frames * 0.55):
                contact = data.copy()
            enc.stdin.write(data.tobytes())
        enc.stdin.close()
        if enc.wait() != 0:
            raise RuntimeError(f"ffmpeg failed for {path.name}")
        if contact is not None:
            Image.fromarray(contact).save(self.contact / f"{self.name}-{stem.split('-')[0]}.png")
        log(f"{self.name}/{path.name} {seconds:.2f} s")
        return {"stem": stem, "seconds": seconds}

    # -- the floating panel ------------------------------------------------------------------------------------------
    def panel_box(self, scene: dict) -> dict:
        """Where a scene's panel floats (the display's 2:1 shape). 16:9: the upper-right third, about a third of the width;
        a scene's panel {x, y, w} (shares of the frame) moves it beside that shot's head. 9:16: the top right, above the
        head the crop keeps on the left, the caption below."""
        spec = scene.get("panel") or {}
        # side: where the person faces, opposite the head (Eugene, 2026-12-08): 'right' (the default) or 'left'.
        left = spec.get("side") == "left"
        if self.portrait:
            pw = round(self.w * LS_PANEL_WIDTH[1])
            return {"w": pw, "h": pw // 2, "x": 24 if left else self.w - pw - 24, "y": 48, "margin": 48, "left": left}
        pw = round(self.w * float(spec.get("w", LS_PANEL_WIDTH[0])))
        x = round(self.w * float(spec["x"])) if "x" in spec else (70 if left else self.w - pw - 70)
        y = round(self.h * float(spec["y"])) if "y" in spec else 110
        return {"w": pw, "h": pw // 2, "x": max(8, min(x, self.w - pw - 8)), "y": y, "margin": 48, "left": left}

    def panel_light(self, path: Path, g: dict) -> np.ndarray:
        """One recorded glasses frame as the floating panel's light: on black (keyed out by the screen blend), scaled
        smoothly (lanczos) to the panel, turned a little (the edge toward the person shorter), with a green glow."""
        key = ("panel", str(path), g["w"], g["left"])
        if key in self.cache:
            return self.cache[key]
        rgba = Image.open(path).convert("RGBA")
        black = Image.new("RGBA", rgba.size, (0, 0, 0, 255))
        black.alpha_composite(rgba)
        flat = black.convert("RGB").resize((g["w"], g["h"]), Image.Resampling.LANCZOS)
        m = g["margin"]
        size = (g["w"] + 2 * m, g["h"] + 2 * m)
        dest, src = self.panel_corners(g), [(0, 0), (g["w"], 0), (g["w"], g["h"]), (0, g["h"])]
        warped = flat.transform(size, Image.Transform.PERSPECTIVE, perspective_coeffs(dest, src), Image.Resampling.BICUBIC)
        sharp = np.asarray(warped, dtype=np.float32) / 255
        near = np.asarray(warped.filter(ImageFilter.GaussianBlur(radius=2)), dtype=np.float32) / 255
        wide = np.asarray(warped.filter(ImageFilter.GaussianBlur(radius=14)), dtype=np.float32) / 255
        light = np.clip(sharp * 1.35 + near * 0.9 + wide * 0.6, 0, 1)
        # Keep only the last few frames: a scene's panel shows each recorded frame for a stretch, in order.
        for old in [k for k in self.cache if isinstance(k, tuple) and k[0] == "panel"][:-6]:
            del self.cache[old]
        self.cache[key] = light
        return light

    def panel_corners(self, g: dict, grow: float = 0.0) -> list[tuple[float, float]]:
        """The tilted panel's corners in its canvas (TL, TR, BR, BL): the edge toward the person (left for a panel on
        the right, right for one on the left) is LS_PANEL_TILT shorter. grow widens it (the backing's area)."""
        m, w, h, d = g["margin"], g["w"], g["h"], grow
        inset = LS_PANEL_TILT * h / 2
        if g["left"]:
            return [(m - d, m - d), (m + w + d, m + inset - d), (m + w + d, m + h - inset + d), (m - d, m + h + d)]
        return [(m - d, m + inset - d), (m + w + d, m - d), (m + w + d, m + h + d), (m - d, m + h - inset + d)]

    def panel_mask(self, g: dict) -> np.ndarray:
        """The panel's tilted area with soft edges (0-1), for the backing."""
        key = ("panel-mask", g["w"], g["left"])
        if key not in self.cache:
            m = g["margin"]
            mask = Image.new("L", (g["w"] + 2 * m, g["h"] + 2 * m), 0)
            ImageDraw.Draw(mask).polygon(self.panel_corners(g, 10.0), fill=255)
            self.cache[key] = np.asarray(mask.filter(ImageFilter.GaussianBlur(radius=m * 0.45)), dtype=np.float32)[:, :, None] / 255
        return self.cache[key]

    def backing_for(self, frame: np.ndarray, g: dict, spec: dict) -> float:
        """The backing's strength for a shot: the scene's panel.backing when set, else LS_BACKING where the panel's area
        is bright or busy, 0 where it is dark and plain (measured on the shot's first frame)."""
        if isinstance(spec.get("backing"), (int, float)):
            return float(spec["backing"])
        area = frame[g["y"]:g["y"] + g["h"], g["x"]:g["x"] + g["w"]]
        lum = area @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
        smooth = np.asarray(Image.fromarray((lum * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius=4)), dtype=np.float32) / 255
        bright, busy = float(lum.mean()), float((lum - smooth).std())
        return LS_BACKING if bright > LS_BACKING_BRIGHT or busy > LS_BACKING_BUSY else 0.0

    def draw_panel(self, frame: np.ndarray, path: Path, alpha: float, g: dict, backing: float) -> None:
        """At its fixed place (screen-locked): the backing (the scene under it blurred a little and darkened, soft edges),
        then the panel's light screen-blended (black is keyed out)."""
        if alpha <= 0:
            return
        m = g["margin"]
        x0, y0 = g["x"] - m, g["y"] - m
        light = self.panel_light(path, g)
        region = frame[max(0, y0):y0 + light.shape[0], max(0, x0):x0 + light.shape[1]]
        oy, ox = max(0, y0) - y0, max(0, x0) - x0
        light = light[oy:oy + region.shape[0], ox:ox + region.shape[1]] * alpha
        if backing > 0:
            mask = self.panel_mask(g)[oy:oy + region.shape[0], ox:ox + region.shape[1]] * alpha
            under = Image.fromarray((np.clip(region, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius=6))
            soft = np.asarray(under, dtype=np.float32) / 255
            region[:] = region * (1 - mask) + soft * mask
            region *= 1.0 - backing * mask
        region[:] = 1.0 - (1.0 - region) * (1.0 - light)

    # -- shots ---------------------------------------------------------------------------------------------------------
    def wide(self, index: int, scene: dict, source: Path | None, first: bool, timeline: "Timeline | None" = None) -> dict:
        """A wide shot: Eugene's clip or still (else a placeholder card), with the floating panel playing this situation's
        recording from its panel step (make-video.mjs `panel`). A clip whose camera moves more than LS_MOTION_LIMIT gets
        no panel (the cut to the POV shot carries the display); the report names it."""
        stem = f"{index:02d}-{scene['slug']}-wide" + ("" if source else "-placeholder")
        caption = scene["caption"]
        still = source is not None and source.suffix.lower() in IMAGE_SUFFIXES
        limit = self.short_seconds(scene, "wide")  # the Short's length for this wide shot (None: the usual length)
        report = {"source": source.name if source else None, "panel": timeline is not None}
        spec, placement = fitted_panel(scene.get("panel") or {}, source)
        report["placement"] = placement
        if source is not None and placement.startswith("default") and (scene.get("panel") or {}).get("fit"):
            log(f"{self.name} {scene['id']}: the panel position was tuned for {scene['panel']['fit'].get('source')}; the wide shot is now "
                f"{source.name if source else 'the placeholder'}: default placement (panel upper right of a head in the left third)")
        scene = {**scene, "panel": spec}
        g = self.panel_box(scene)
        crop_x = float(spec.get("cropX", LS_PORTRAIT_CROP_X))
        backing = {"value": None}  # decided on the shot's first frame (backing_for)
        # The panel's clock: recording time through Retime (the POV shot's pacing), from the step named in `panel`.
        panel_at = None
        if timeline is not None:
            retime = Retime(timeline, 0.0, timeline.end, 1.0, LS_MIN_CAP)
            steps = [e for e in timeline.events if "badge" in e]
            k = min(max(0, int(spec.get("step", 0))), len(steps) - 1) if steps else 0
            start = max(0.0, (retime.fwd(steps[k]["t"]) if steps else 0.0) - float(spec.get("lead", 0.0)))
            report["panelFrom"] = round(start, 2)
            panel_at = lambda t: at(timeline.frames, retime.inv(min(retime.length, start + max(0.0, t - LS_PANEL_AT))))

        def finish(frame: np.ndarray, t: float) -> np.ndarray:
            if panel_at is not None and report["panel"]:
                if backing["value"] is None:
                    backing["value"] = self.backing_for(frame, g, spec)
                    report["backing"] = backing["value"]
                self.draw_panel(frame, panel_at(t), min(1.0, max(0.0, (t - LS_PANEL_AT) / LS_PANEL_FADE)), g, backing["value"])
            self.captions(frame, caption, first, low=True)
            if first:
                self.first_logo(frame, t)
            return frame

        if source is None:
            # The placeholder: a black card with the situation's name where the person will be (left third) and the file
            # that will replace it; the panel floats in its place, so the look can be judged before the clips arrive.
            card = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 255))
            draw = ImageDraw.Draw(card)
            name = scene["name"]
            hint = f"placeholder: wide-{scene['n']}-{scene['slug']}.mp4"
            cx, cy = (self.w * 0.5, self.h * 0.60) if self.portrait else (self.w * 0.27, self.h * 0.52)
            draw.text((cx - self.name_face.getlength(name) / 2, cy - 70), name, font=self.name_face, fill=(240, 244, 240, 255))
            draw.text((cx - self.small_face.getlength(hint) / 2, cy + 60), hint, font=self.small_face, fill=(120, 128, 124, 255))
            base = np.asarray(card.convert("RGB"), dtype=np.float32) / 255
            self.report[scene["id"]] = report
            return self.write(stem, frames_for(limit or LS_PLACEHOLDER_WIDE), lambda i: finish(base.copy(), i / FPS))

        if still:
            # A still (Ken Burns): cover-cropped (9:16: around the scene's cropX), upscaled with lanczos, pushed in slowly
            # over LS_STILL_SECONDS; nothing moves, so the screen-locked panel always fits.
            image = Image.open(source).convert("RGB")
            # The push-in runs over the shot's own frames, so a shorter Short still pushes in the same 5 %, a little faster.
            frames = frames_for(limit or LS_STILL_SECONDS)
            aspect = self.w / self.h
            bw, bh = (image.width, image.width / aspect) if image.width / image.height < aspect else (image.height * aspect, image.height)
            cx = image.width * (crop_x if self.portrait else 0.5)
            report["motion"] = 0.0
            self.report[scene["id"]] = report

            def render_still(i: int) -> np.ndarray:
                z = 1.0 + LS_STILL_ZOOM * i / frames
                w, h = bw / z, bh / z
                x0 = min(max(cx - w / 2, 0), image.width - w)
                y0 = min(max(image.height / 2 - h / 2, 0), image.height - h)
                shot = image.resize((self.w, self.h), Image.Resampling.LANCZOS, box=(x0, y0, x0 + w, y0 + h))
                return finish(np.asarray(shot, dtype=np.float32) / 255, i / FPS)
            return self.write(stem, frames, render_still)

        # Eugene's clip: from LS_WIDE_LEAD, 5 s (all the clip has when it is shorter, never past 6 s), cover-cropped to the
        # cut's shape; the 9:16 cut keeps the head and the space right of it (the scene's cropX). Read frame by frame from
        # ffmpeg.
        available = clip_seconds(self.ffmpeg, source)
        lead = LS_WIDE_LEAD if available - LS_WIDE_LEAD >= LS_WIDE[0] else 0.0
        # The Short takes the first `limit` seconds of the same stretch (the same start, so the same panel timing).
        length = min(limit or LS_WIDE[1], LS_WIDE[2], available - lead)
        frames = frames_for(length)
        if timeline is not None:
            motion = camera_motion(self.ffmpeg, source, lead, length)
            report["motion"] = round(motion, 4)
            if motion > LS_MOTION_LIMIT:
                report["panel"] = False
                log(f"{self.name}: {source.name}: the camera moves {motion * 100:.1f}% of the frame (limit "
                    f"{LS_MOTION_LIMIT * 100:.0f}%): no floating panel on this wide shot, the cut to the POV shot shows the display")
        self.report[scene["id"]] = report
        if self.portrait:
            # Fill the height, then a 1080-wide window around the scene's cropX (commas in the expression are escaped).
            vf = (f"scale=-2:{self.h}:flags=lanczos,crop={self.w}:{self.h}:"
                  f"min(max(iw*{crop_x}-{self.w // 2}\\,0)\\,iw-{self.w}):0,fps={FPS}")
        else:
            vf = f"scale={self.w}:{self.h}:force_original_aspect_ratio=increase:flags=lanczos,crop={self.w}:{self.h},fps={FPS}"
        reader = subprocess.Popen([self.ffmpeg, "-v", "error", "-ss", f"{lead:.3f}", "-i", str(source), "-an", "-vf", vf,
                                   "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
        size = self.w * self.h * 3
        last = {"frame": np.zeros((self.h, self.w, 3), dtype=np.float32)}

        def render(i: int) -> np.ndarray:
            data = reader.stdout.read(size)
            if len(data) == size:  # past the clip's end (rounding to whole blocks): the last frame holds
                last["frame"] = np.frombuffer(data, dtype=np.uint8).reshape(self.h, self.w, 3).astype(np.float32) / 255
            return finish(last["frame"].copy(), i / FPS)
        try:
            return self.write(stem, frames, render)
        finally:
            reader.stdout.close()
            reader.kill()
            reader.wait()

    def background(self, source: Path | None, seconds: float, index: int, *, hold_last: bool = False,
                   crop_x: float | None = None, span: tuple[float, float] | None = None) -> tuple[LoopClip | StillClip | None, bool]:
        """The scene behind the lens: Eugene's POV clip (or still), else the placeholder clip from its own place, else none
        (black). hold_last: play the POV clip once from the start and hold its last frame (no loop crossfade). crop_x:
        the 9:16 window's centre in his clip (share of its width; None: the middle); span: that part of its width as a band
        at the bottom, black above (LoopClip). The placeholder stays a centred crop."""
        if source is not None and source.suffix.lower() in IMAGE_SUFFIXES:
            return StillClip(source, self.w, self.h, 1.2 * self.w / LS_POV_SMALL, LS_POV_GAIN, crop_x, span), True
        if source is not None:
            return LoopClip(self.ffmpeg, source, self.w, self.h, LS_POV_SMALL, 1.2, LS_POV_GAIN, hold_last=hold_last,
                            crop_x=crop_x, span=span), True
        placeholder = self.plan.get("placeholder")
        if placeholder and Path(placeholder).exists():
            total = clip_seconds(self.ffmpeg, Path(placeholder))
            start = (index * 7.3) % max(1.0, total - seconds - 2) if total > seconds + 2 else 0.0
            return LoopClip(self.ffmpeg, Path(placeholder), self.w, self.h, 480, 7, LS_PLACEHOLDER_GAIN, start,
                            seconds if total - start > seconds + 1.5 else None, eq="eq=brightness=-0.04:saturation=0.85"), False
        return None, False

    def pov(self, index: int, scene: dict, timeline: "Timeline", source: Path | None, first: bool) -> dict:
        stem = f"{index:02d}-{scene['slug']}-pov" + ("" if source else "-placeholder")
        # realtime: keep every gap (hand-synced cafe POV). Else the lifestyle min_cap pacing.
        min_cap = 1e9 if scene.get("realtime") else LS_MIN_CAP
        # The Short: `until` (a step index, counted as the panel's `step` is) ends the recording just before that input, so
        # its badge and what it opens are not shown, and the stretch before it keeps all its recorded time; `pov` then
        # cuts the shot to that length (whole blocks). Every step before the cut keeps the usual pacing, so the
        # narration's places inside the shot stay where they are in the 9:16 cut.
        end, tail = timeline.end, None
        until = (scene.get("short") or {}).get("until") if self.short else None
        if until is not None:
            steps = [e for e in timeline.events if "badge" in e]
            if not isinstance(until, int) or not 0 < until < len(steps):
                raise ValueError(f"{scene['id']}: short.until must be a step index 1-{len(steps) - 1}, got {until!r}")
            end, tail = steps[until]["t"] - 0.05, math.inf
        retime = Retime(timeline, 0.0, end, 1.0, min_cap, tail)
        frames = frames_for(retime.length)
        limit = self.short_seconds(scene, "pov")
        if limit is not None:
            frames = min(frames, frames_for(limit))
        seconds = frames / FPS
        # Cafe (and any scene with once: true): play the POV clip once, hold the last frame if the shot is longer.
        # povCropX (9:16 cuts only; 16:9 shows the clip's whole width): the window's centre, so the hands stay in frame
        # (Eugene, 2026-12-10: the centred 9:16 window hid the cafe's phone swipe and the plane's finger).
        # povSpan (9:16 cuts only): show that part of the clip's width (x0, x1 shares) as a band at the bottom, black
        # above, when the action needs more width than a crop has (Eugene, 2026-12-10: the whole keyboard and the phone;
        # the TV, both knees and the left hand). A scene gives one of the two.
        crop_x = scene.get("povCropX") if self.portrait else None
        span = scene.get("povSpan") if self.portrait else None
        if crop_x is not None and (not isinstance(crop_x, (int, float)) or not 0.0 <= crop_x <= 1.0):
            raise ValueError(f"{scene['id']}: povCropX must be a share of the clip's width (0-1), got {crop_x!r}")
        if span is not None:
            if crop_x is not None:
                raise ValueError(f"{scene['id']}: give povCropX or povSpan, not both")
            if (not isinstance(span, list) or len(span) != 2 or not all(isinstance(v, (int, float)) for v in span)
                    or not 0.0 <= span[0] < span[1] <= 1.0):
                raise ValueError(f"{scene['id']}: povSpan must be [x0, x1], shares of the clip's width, got {span!r}")
        bg, real = self.background(source, seconds, index, hold_last=bool(scene.get("once") or scene.get("realtime")),
                                   crop_x=None if crop_x is None else float(crop_x),
                                   span=None if span is None else (float(span[0]), float(span[1])))
        if self.portrait:
            self.report.setdefault(scene["id"], {}).update({"povCropX": crop_x, "povSpan": span})
        lay = self.lay
        box = (lay["x"], lay["y"], lay["x"] + lay["gw"], lay["y"] + lay["gh"])
        mask = lens_mask(self.w, self.h, box, 0.40, 0.04) if real else lens_mask(self.w, self.h, box, 0.5, 0.15)
        badges = []
        for e in timeline.events:
            if until is not None and e["t"] > end:  # an input after the Short's cut: neither its badge nor its keys
                continue
            if e.get("badge"):
                badges.append((retime.fwd(e["t"]), e["badge"]))
            elif e.get("key"):
                badges.append((retime.fwd(e["t"]), "key:" + e["key"]))
        light_cache: dict = {}

        def render(i: int) -> np.ndarray:
            t = i / FPS
            frame = bg.frame(t).copy() if bg else np.zeros((self.h, self.w, 3), dtype=np.float32)
            frame *= mask
            path = at(timeline.frames, retime.inv(t))
            if light_cache.get("path") != path:
                light_cache["path"], light_cache["light"] = path, glasses_light(path, lay["scale"], lay["smooth"])
            region = frame[lay["y"]:lay["y"] + lay["gh"], lay["x"]:lay["x"] + lay["gw"]]
            light = light_cache["light"]
            region += light[:region.shape[0], :region.shape[1]]
            self.badge(frame, badges, t)
            self.captions(frame, scene["caption"], first, scene.get("note"))
            return frame
        return self.write(stem, frames, render)

    def end(self, index: int, source: Path | None) -> dict:
        """The end card over the last wide shot (or the placeholder clip), heavily blurred and dark; the AI line too. The
        Short uses the plan's shortEnd (seconds) when it gives one."""
        short_end = self.plan.get("shortEnd") if self.short else None
        if short_end is not None and (not isinstance(short_end, (int, float)) or short_end <= 0):
            raise ValueError(f"shortEnd must be a positive number of seconds, got {short_end!r}")
        frames = frames_for(short_end or LS_END)
        seconds = frames / FPS
        bg = None
        if source is not None and source.suffix.lower() in IMAGE_SUFFIXES:
            bg = StillClip(source, self.w, self.h, 9 * self.w / 480, 0.42)
        elif source is not None:
            available = clip_seconds(self.ffmpeg, source)
            bg = LoopClip(self.ffmpeg, source, self.w, self.h, 480, 9, 0.42, max(0.0, available - seconds - 0.2) if available > seconds else 0.0,
                          seconds if available > seconds + 1.5 else None)
        elif self.plan.get("placeholder") and Path(self.plan["placeholder"]).exists():
            bg = LoopClip(self.ffmpeg, Path(self.plan["placeholder"]), self.w, self.h, 480, 9, 0.42, 3.0, seconds)
        end = self.plan["end"]
        card = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
        draw = ImageDraw.Draw(card)
        title_face, sub_face, url_face = font(BOLD, 130), font(BOLD, 50 if not self.portrait else 54), font(BOLD, 44 if not self.portrait else 46)
        # The icon (24 px x LS_LOGO_END, nearest neighbour) above the title; the whole block centred a little above middle.
        logo = self.logo(LS_LOGO_END)
        logo_h = (logo.height + 10) if logo is not None else 0
        block = logo_h + 150 + 100 + 60
        top = (self.h - block) / 2 - (40 if not self.portrait else 120)
        title_y = top + logo_h
        for face, text, y, fill in ((title_face, end["title"], title_y, (*GREEN, 255)), (sub_face, end["sub"], title_y + 170, (240, 244, 240, 255)),
                                    (url_face, end["url"], title_y + 270, (*GREEN, 255))):
            draw.text(((self.w - face.getlength(text)) / 2, y), text, font=face, fill=fill)
        glow = Image.alpha_composite(card.filter(ImageFilter.GaussianBlur(radius=14)), card)
        if logo is not None:
            glow.alpha_composite(logo, ((self.w - logo.width) // 2, round(top)))

        def render(i: int) -> np.ndarray:
            t = i / FPS
            frame = bg.frame(t).copy() if bg else np.zeros((self.h, self.w, 3), dtype=np.float32)
            blend(frame, glow, 0, 0, min(1.0, t / 0.5))
            self.captions(frame, "", True)
            return frame
        return self.write(f"{index:02d}-end", frames, render)


def lifestyle_sources(folder: Path, kind: str, n: int, slug: str, named: str | None = None) -> Path | None:
    """Eugene's file for a shot, in the lifestyle folder itself (never its reference/ folder, which holds other people's
    product photos), by exact name only; any other file there is a draft and is never picked up, however new.
      1. <kind>-<n>-<slug> (wide-1-cafe, pov-1-cafe): a clip (.mp4, .mov) before a picture (.png, .jpg, .jpeg, .webp);
      2. for a wide shot: the still the scene names (make-video.mjs `still`; 2026-12-08: the cafe's final still is
         still-1-cafe_v2.jpeg, used by that name, never renamed or copied);
      3. for a wide shot: his AI still still-<n>-<slug>."""
    def exact(stem: str) -> Path | None:
        found = sorted((p.suffix.lower() not in VIDEO_SUFFIXES, p.suffix.lower(), p) for p in folder.glob(f"{stem}.*")
                       if p.is_file() and p.stem == stem and p.suffix.lower() in VIDEO_SUFFIXES + IMAGE_SUFFIXES)
        return found[0][2] if found else None

    found = exact(f"{kind}-{n}-{slug}")
    if found is not None or kind != "wide":
        return found
    if named:
        chosen = folder / named
        if Path(named).name != named or not chosen.is_file() or chosen.suffix.lower() not in VIDEO_SUFFIXES + IMAGE_SUFFIXES:
            raise FileNotFoundError(f"the scene names {named}, which is not a picture or clip in {folder}")
        return chosen
    return exact(f"still-{n}-{slug}")


def file_sha1(path: Path) -> str:
    digest = hashlib.sha1()
    with open(path, "rb") as handle:
        for block in iter(lambda: handle.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def fitted_panel(spec: dict, source: Path | None) -> tuple[dict, str]:
    """A situation's panel settings for this wide shot. Positions tuned by eye for one picture (spec.fit: its file name
    and the first 12 hex digits of its SHA-1, with x, y, w, side, cropX, backing) apply only to that exact file; any other
    picture or clip (a redo, Eugene's Higgsfield clip) gets the default placement the prompts ask for: the head in the left
    third looking right, the panel in the upper-right third, the 9:16 crop at LS_PORTRAIT_CROP_X. The step and lead stay."""
    base = {k: v for k, v in spec.items() if k != "fit"}
    fit = spec.get("fit")
    if not fit:
        return base, "default"
    if source is not None and source.name == fit.get("source") and file_sha1(source).startswith(str(fit.get("sha1", "")).lower()):
        return {**base, **{k: v for k, v in fit.items() if k not in ("source", "sha1")}}, "tuned"
    return base, "default (tuned for another picture)"


def lifestyle_join(plan: dict, cuts: list[str]) -> None:
    """order.txt per cut (a hand-edited list is kept, as in join()), the crossfaded joins of the given cuts, the contact
    sheet (a row for every cut whose folder has shots, joined in this run or not). The Short must come out at
    LS_SHORT_MAX seconds or less: the build fails otherwise (its file is deleted), since a longer one is no use."""
    out, ffmpeg = Path(plan["out"]), plan["ffmpeg"]
    for name in cuts:
        folder = out / name
        if not folder.exists():
            continue
        clips = sorted(p for p in folder.glob("[0-9][0-9]-*.mp4"))
        text = ("# Shots in play order (ffmpeg concat list). Delete a line to drop a shot, add one to add it. make-video.mjs "
                "--lifestyle --join crossfades them into the joined cut.\n" + "".join(f"file '{p.name}'\n" for p in clips))
        order, generated = folder / "order.txt", folder / "order.generated.txt"
        edited = order.exists() and (not generated.exists() or order.read_text(encoding="utf-8") != generated.read_text(encoding="utf-8"))
        if clips and not edited:
            order.write_text(text, encoding="utf-8")
            generated.write_text(text, encoding="utf-8")
        elif edited:
            log(f"{name}/order.txt was edited by hand: kept")
        if not order.exists():
            continue
        files = []
        for line in order.read_text(encoding="utf-8").splitlines():
            if not line.startswith("file '"):
                continue
            path = folder / line[6:-1]
            if not path.exists():
                # A hand-edited list may name a placeholder that a real clip replaced (or the other way round).
                twin = path.with_name(path.stem[:-12] + path.suffix if path.stem.endswith("-placeholder") else path.stem + "-placeholder" + path.suffix)
                if twin.exists():
                    path = twin
                else:
                    log(f"{name}/order.txt: {path.name} does not exist, skipped")
                    continue
            files.append(path)
        if not files:
            continue
        durations = [probe_seconds(ffmpeg, p) for p in files]
        total = sum(durations) - LS_XFADE * (len(files) - 1)
        target = out / f"hud-desk-lifestyle-{name}.mp4"
        if name == "9x16-short" and total > LS_SHORT_MAX:
            # Checked before the encode: the shot lengths alone decide it. A stale joined Short is removed so it cannot be
            # uploaded by mistake.
            target.unlink(missing_ok=True)
            raise RuntimeError(f"9x16-short would be {total:.2f} s, over {LS_SHORT_MAX:.0f} s: shorten a scene's `short` "
                               f"lengths in scripts/make-video.mjs, or drop a shot from 9x16-short/order.txt")
        inputs = [arg for p in files for arg in ("-i", str(p))]
        chain, label, length = [], "0:v", durations[0]
        for k in range(1, len(files)):
            nxt = f"v{k}"
            chain.append(f"[{label}][{k}:v]xfade=transition=fade:duration={LS_XFADE}:offset={length - LS_XFADE:.6f}[{nxt}]")
            label, length = nxt, length + durations[k] - LS_XFADE
        chain.append(f"[{label}]fade=t=in:st=0:d=0.5,fade=t=out:st={total - 0.6:.6f}:d=0.6,format=yuv420p[vout]")
        subprocess.run([ffmpeg, "-y", "-v", "error", *inputs, "-f", "lavfi", "-t", f"{total:.6f}", "-i", "anullsrc=r=48000:cl=stereo",
                        "-filter_complex", ";".join(chain), "-map", "[vout]", "-map", f"{len(files)}:a",
                        "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-profile:v", "high", "-pix_fmt", "yuv420p",
                        "-g", str(FPS), "-keyint_min", str(FPS), "-sc_threshold", "0", "-r", str(FPS),
                        "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-t", f"{total:.6f}",
                        "-movflags", "+faststart", str(target)], check=True)
        log(f"joined {target.name}: {probe_seconds(ffmpeg, target):.2f} s ({len(files)} shots)")
    # The contact sheet: one frame per shot, a row for each cut that has an order.txt (also the cuts not joined this run).
    rows = []
    for name in LS_CUTS:
        order = out / name / "order.txt"
        if not order.exists():
            continue
        names = [line[6:-1] for line in order.read_text(encoding="utf-8").splitlines() if line.startswith("file '")]
        shots = [out / "contact" / f"{name}-{n[:2]}.png" for n in names]
        shots = [p for p in shots if p.exists()]
        if shots:
            rows.append((name, shots))
    if rows:
        tw = {"16x9": (288, 162), "9x16": (122, 216), "9x16-short": (122, 216)}
        width = max(8 + len(shots) * (tw[name][0] + 8) for name, shots in rows)
        height = sum(tw[name][1] + 34 for name, _ in rows) + 8
        sheet = Image.new("RGB", (width, height), (14, 14, 14))
        draw = ImageDraw.Draw(sheet)
        label = font(BOLD, 15)
        y = 8
        for name, shots in rows:
            for i, p in enumerate(shots):
                x = 8 + i * (tw[name][0] + 8)
                sheet.paste(Image.open(p).convert("RGB").resize(tw[name], Image.Resampling.LANCZOS), (x, y))
                draw.text((x, y + tw[name][1] + 4), f"{name.replace('9x16-short', 'short')} {p.stem.split('-')[-1]}", font=label,
                          fill=(200, 255, 210))
            y += tw[name][1] + 34
        sheet.save(out / "hud-desk-lifestyle-contact-sheet.png")
        log(f"contact sheet: {sum(len(s) for _, s in rows)} shots")


def lifestyle_cuts(plan: dict) -> list[str]:
    """The cuts this run builds and joins (plan 'cuts', make-video.mjs --cut), in LS_CUTS order; all three by default."""
    names = plan.get("cuts") or list(LS_CUTS)
    unknown = [n for n in names if n not in LS_CUTS]
    if unknown:
        raise ValueError(f"unknown lifestyle cut(s) {unknown}; known: {', '.join(LS_CUTS)}")
    return [n for n in LS_CUTS if n in names]


def lifestyle(plan: dict) -> None:
    folder, out = Path(plan["dir"]), Path(plan["out"])
    only = set(plan["only"])
    scenes = plan["scenes"]
    cuts = lifestyle_cuts(plan)
    reports: dict = {}
    if only:
        for name in cuts:
            cut = LifestyleCut(plan, portrait=name != "16x9", short=name == "9x16-short")
            index = 1
            for k, scene in enumerate(scenes):
                wide_src = lifestyle_sources(folder, "wide", scene["n"], scene["slug"], scene.get("still"))
                pov_src = lifestyle_sources(folder, "pov", scene["n"], scene["slug"])
                if scene["id"] in only:
                    timeline = load_capture(folder, scene["id"])
                    if timeline is None:
                        log(f"{scene['id']}: not recorded yet (node scripts/make-video.mjs --lifestyle --capture --scene {scene['id']}), skipped")
                    else:
                        cut.wide(index, scene, wide_src, k == 0, timeline)
                        cut.pov(index + 1, scene, timeline, pov_src, False)
                index += 2
            cut.end(index, lifestyle_sources(folder, "wide", scenes[-1]["n"], scenes[-1]["slug"], scenes[-1].get("still")))
            reports[cut.name] = cut.report
        log("clips: " + ", ".join(f"{s['id']} wide {source_kind(lifestyle_sources(folder, 'wide', s['n'], s['slug'], s.get('still')))}"
                                  f" / pov {source_kind(lifestyle_sources(folder, 'pov', s['n'], s['slug']))}" for s in scenes))
        # What each wide shot used and whether it got the floating panel (a camera that moves too much: none), for the
        # coordinator's report. Merged into the last report, so building one scene keeps the others' lines.
        report_file = out / "report.json"
        try:
            merged = json.loads(report_file.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            merged = {}
        for name, lines in reports.items():
            merged.setdefault(name, {}).update(lines)
        report_file.write_text(json.dumps(merged, indent=1), encoding="utf-8")
        for name, lines in merged.items():
            for sid, line in sorted(lines.items()):
                log(f"{name} {sid} wide: {line.get('source') or 'placeholder'}, panel {'yes' if line.get('panel') else 'NO'}"
                    f"{', camera motion %.1f%%' % (line['motion'] * 100) if line.get('motion') is not None else ''}")
    lifestyle_join(plan, cuts)


def source_kind(path: Path | None) -> str:
    if path is None:
        return "placeholder"
    return f"AI still {path.name}" if path.suffix.lower() in IMAGE_SUFFIXES else f"AI clip {path.name}"


def main() -> None:
    plan = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    if plan.get("mode") == "lifestyle":
        lifestyle(plan)
        return
    out = Path(plan["out"])
    only = set(plan["only"])
    scenes = {s["id"]: s for s in plan["scenes"]}
    if only:
        tour = Renderer(plan, short=False)
        folder = out / "scenes"
        folder.mkdir(parents=True, exist_ok=True)
        for sid in [s["id"] for s in plan["scenes"] if s["id"] in only]:
            scene = scenes[sid]
            timeline = load_capture(out, sid) if scene.get("run") is not False else None
            if scene.get("stills") is None and scene.get("card") != "outro" and timeline is None:
                log(f"{sid}: not recorded yet, skipped")
                continue
            for old in folder.glob(f"{sid}-*"):
                old.unlink()
            narration = out / "narration" / f"scene-{sid}.mp3"
            tour.render_scene(scene, sid, timeline, scene.get("stills"), scene.get("stillMs", 5200) / 1000,
                              narration if narration.exists() else None, None, None, folder)
        tour.bg.close()
        if plan.get("short"):
            short = Renderer(plan, short=True)
            folder = out / "scenes-short"
            folder.mkdir(parents=True, exist_ok=True)
            for part in plan["shortScenes"]:
                if part["scene"] not in only:
                    continue
                scene = dict(scenes[part["scene"]])
                scene["slug"] = scene["slug"]
                timeline = load_capture(out, part["scene"])
                stills = [scene["stills"][i] for i in part["stills"]] if part.get("stills") else None
                window = None
                if timeline:
                    steps = [e for e in timeline.events if "caption" in e]
                    a = steps[part["from"]]["t"] - 0.5 if part.get("from") and steps else 0.0
                    b = steps[part["to"] + 1]["t"] if part.get("to") is not None and part["to"] + 1 < len(steps) else timeline.end
                    window = (max(0.0, a), b)
                for old in folder.glob(f"{part['id']}-*"):
                    old.unlink()
                length = (window[1] - window[0]) if window else (sum(s["ms"] for s in stills) / 1000 if stills else scene.get("stillMs", 4500) / 1000)
                short.render_scene({**scene, "note": None if part["scene"] not in ("09", "10") else scene.get("note")}, part["id"], timeline, stills,
                                   length, None, [(0.0, 9999.0, part["caption"])], window, folder)
            short.bg.close()
    join(plan)


if __name__ == "__main__":
    main()
