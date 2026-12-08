"""Build the HUD Desk video clips from the recordings of scripts/make-video.mjs (which writes plan.json and calls this).

Every clip has the same format, so any subset joins with `ffmpeg -f concat -c copy`: H.264 High, yuv420p, 30 fps, a key
frame every 30 frames (closed GOP, so each clip starts on one), AAC 48 kHz stereo 192 kb/s. A clip's frame count is a
multiple of 16, because 16 video frames (0.5333 s) are exactly 25 AAC frames at 48 kHz: the audio track then ends with
the video and the joined video stays in sync.

The look (docs/video/storyboard-1.0.233.md): the glasses frame is light added over a soft-focus scene (additive blend,
black is transparent), with a glow, scaled by whole numbers with nearest neighbour (tour), so the pixel fonts stay sharp.
"""
from __future__ import annotations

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


BADGE_TEXT = {"tap": "Tap", "double": "Double tap", "down": "Swipe down", "up": "Swipe up", "hold": "Press and hold",
              "talk": "Hold to talk", "release": "Release", "phone": "Tap on the phone", "click": "Click in Chrome", "type": "Typing"}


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

    def __init__(self, timeline: "Timeline", start: float, end: float, scale: float = 1.0):
        events = sorted((e for e in timeline.events if start <= e["t"] <= end), key=lambda e: e["t"])
        caption = ""
        marks = [(start, 0.6)]
        for e in events:
            caption = e.get("caption", caption) or caption
            marks.append((e["t"], scale * max(2.0, 0.28 * len(caption.split()))))
        marks.append((end, 0.0))
        self.segments = []
        at = 0.0
        for i, ((a, cap), (b, _)) in enumerate(zip(marks, marks[1:])):
            if b <= a:
                continue
            keep = min(b - a, cap + (0.4 if i == len(marks) - 2 and i > 0 else 0.0))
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


def main() -> None:
    plan = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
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
