"""Compose the 9:16 Portrait HUD Desk Reader Short (1080x1920, 30 fps, ~52.3 s).

Built directly on HUD Desk's own 1.0.300 / 1.0.233 Short look (blurred conference room,
Treatment B-Normal through-the-lens G2 waveguide frames, restrained chapter/caption/badge
chrome, 32-bit float 48 kHz audio mastering), adding Terminal Amber zoomed-in verbatim
text callouts on top so every line from the G2 and phone captures is legible on a phone.

Design rules:
  - Colour tokens: exact dark-mode hex values of `bloomberg-terminal` (Terminal Amber)
    from `app/src/design/tokens.mjs` for every added graphic.
  - Real captures reused read-only from `reader-video-2/.local/video/reader/capture/`
    and `store/screenshots/50..52`.
  - Full 2:1 G2 glasses frame never cropped off-screen (900x450 inside the safe column).
  - Minimum rendered cap height of zoomed callout text >= 40 px (asserted at startup).
  - YouTube Shorts UI safe areas kept clear: top 12% (y >= 232), bottom 20% (y <= 1536),
    right 12% (x <= 950).
  - No version numbers in added graphics; no half-colour-half-white headline cards;
    no neon glow cards; no bright-green added UI chrome.

Usage:
  python scripts/video-reader-short-compose.py --phase-a      Render 3 style frames (S1, S5, S6)
  python scripts/video-reader-short-compose.py --music-only   Render S1-S8, contact sheet, music master
  python scripts/video-reader-short-compose.py --narrated     Render/re-time with narration clips & master
  python scripts/video-reader-short-compose.py --mix-only     Re-mix music + narrated audio onto silent cut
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

# ---- Format & timing constants -------------------------------------------------------------------------------------
W, H = 1080, 1920
FPS = 30
BLOCK = 16  # 16 frames = 0.533333 s = 25 AAC frames at 48 kHz
SR = 48000
SHORT_LEAD = 0.20
SHORT_TAIL = 0.30
SHORT_MAX_SECONDS = 58.0
TARGET_LUFS = -14.0

# ---- YouTube Shorts UI safe area (top 12% = 230.4, bottom 20% = 1536, right 12% = 950.4) --------------------------
SAFE_X0 = 44
SAFE_X1 = 944
SAFE_W = SAFE_X1 - SAFE_X0  # 900 px
SAFE_CX = (SAFE_X0 + SAFE_X1) // 2  # 494 px
SAFE_Y0 = 236
SAFE_Y1 = 1532

# Full uncropped 2:1 G2 glasses display inside the safe column (576x288 -> 900x450, 1.5625x)
GLASS_X = SAFE_X0
GLASS_Y = 968
GLASS_W = 900
GLASS_H = 450

# ---- Exact Terminal Amber (`bloomberg-terminal` dark) from app/src/design/tokens.mjs ------------------------------
TA_GROUND = (0, 0, 0)              # #000000
TA_SURFACE = (18, 18, 18)          # #121212
TA_SURFACE2 = (36, 36, 36)         # #242424
TA_RULE = (46, 46, 46)             # #2e2e2e
TA_RULE_STRONG = (115, 115, 115)   # #737373
TA_TEXT = (255, 255, 255)          # #ffffff
TA_MUTED = (217, 162, 74)          # #d9a24a
TA_ACCENT = (255, 160, 40)         # #ffa028
TA_ACCENT_INK = (0, 0, 0)          # #000000
TA_WARN = (255, 216, 74)           # #ffd84a

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / ".local" / "video" / "reader-short"
SCENES_DIR = OUT / "scenes-short"
CONTACT_DIR = OUT / "contact"
NARR_DIR = OUT / "narration"
ICON_PATH = ROOT / "store" / "icon" / "hud-desk-icon.png"
SYNC_MAP_PATH = ROOT / "docs" / "video" / "sync-reader-short.json"
SYNC_CHECK_SCRIPT = ROOT / "scripts" / "video-sync-check.mjs"

BOLD_FONTS = ["segoeuib.ttf", "DejaVuSans-Bold.ttf"]
REG_FONTS = ["segoeui.ttf", "DejaVuSans.ttf"]
MONO_FONTS = ["consolab.ttf", "DejaVuSansMono-Bold.ttf"]


def log(msg: str) -> None:
    print(f"[reader-short] {msg}", flush=True)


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


def find_reader_captures() -> Path:
    env = os.environ.get("READER_CAPTURES_DIR")
    if env and Path(env).exists():
        return Path(env)
    cands = [
        ROOT.parent / "reader-video-2" / ".local" / "video" / "reader" / "capture",
        ROOT / ".local" / "video" / "reader" / "capture",
        MAIN_ROOT / ".local" / "video" / "reader" / "capture",
    ]
    for c in cands:
        if c.exists():
            return c
    raise FileNotFoundError(f"Reader captures not found in {cands}")


def find_asset_file(subpath: str) -> Path:
    cands = [
        OUT / subpath,
        MAIN_ROOT / ".local" / "video" / "1.0.233" / subpath,
        MAIN_ROOT / ".local" / "video" / "1.0.300" / subpath,
        MAIN_ROOT / ".local" / "video" / subpath,
    ]
    for c in cands:
        if c.exists():
            return c
    raise FileNotFoundError(f"Asset not found: {subpath} (checked {cands})")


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


def load_font(names: list[str], size: int) -> ImageFont.FreeTypeFont:
    folders = [
        ROOT / "app" / "src" / "fonts",
        Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts",
        Path("/usr/share/fonts/truetype/dejavu"),
    ]
    for name in names:
        for folder in folders:
            p = folder / name
            if p.exists():
                return ImageFont.truetype(str(p), size)
    return ImageFont.load_default(size)


def cap_metrics(face: ImageFont.FreeTypeFont) -> tuple[int, int]:
    """Returns (top_bearing, cap_height) of capital 'H' for exact visual alignment."""
    bb = face.getbbox("H")
    return bb[1], bb[3] - bb[1]


def cap_height(face: ImageFont.FreeTypeFont) -> int:
    return cap_metrics(face)[1]


def frames_for(seconds: float) -> int:
    return max(BLOCK, math.ceil(seconds * FPS / BLOCK) * BLOCK)


def ease_out_cubic(x: float) -> float:
    x = max(0.0, min(1.0, x))
    return 1.0 - (1.0 - x) ** 3


# ---- Background (blurred darkened conference room, 9:16 portrait crop, matching 1.0.233 / 1.0.300) ----------------
class PortraitBackground:
    SMALL_W = 540
    SMALL_H = 960
    FADE = 1.0

    def __init__(self, source: Path):
        self.offset = 0.0
        vf = (
            f"crop=ih*9/16:ih,scale={self.SMALL_W}:{self.SMALL_H}:flags=area,"
            f"gblur=sigma=12,eq=brightness=-0.05:saturation=0.82,fps={FPS}"
        )
        data = subprocess.run(
            [FFMPEG, "-v", "error", "-i", str(source), "-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
            capture_output=True, check=True,
        ).stdout
        self.clip = np.frombuffer(data, dtype=np.uint8).reshape(-1, self.SMALL_H, self.SMALL_W, 3)
        self.clip_f = self.clip.astype(np.float32) * 0.70
        log(f"background {W}x{H}: {source.name} ({len(self.clip)} frames)")

    def start_scene(self, idx: int) -> None:
        self.offset = (idx * 6.7) % (len(self.clip_f) / FPS)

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
        return cv2.resize(masked, (W, H), interpolation=cv2.INTER_LINEAR)


def dark_mask_small(box: tuple[int, int, int, int] | None, strength: float = 0.56) -> np.ndarray:
    sw, sh = PortraitBackground.SMALL_W, PortraitBackground.SMALL_H
    if box is None:
        return np.full((sh, sw, 1), 0.78, dtype=np.float32)
    sx, sy = sw / W, sh / H
    pad = round(26 * sx)
    rad = max(6, round(42 * sx))
    blur = max(4.0, 32.0 * sx)
    x0, y0, x1, y1 = round(box[0] * sx), round(box[1] * sy), round(box[2] * sx), round(box[3] * sy)
    mask = Image.new("L", (sw, sh), 0)
    ImageDraw.Draw(mask).rounded_rectangle([x0 - pad, y0 - pad, x1 + pad, y1 + pad], radius=rad, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(radius=blur))
    m = np.asarray(mask, dtype=np.float32)[:, :, None] / 255.0
    return 1.0 - strength * m - 0.16


# ---- Glasses B-Normal treatment & fast compositing -----------------------------------------------------------------
def glasses_light_u8(path: Path, tw: int = GLASS_W, th: int = GLASS_H) -> np.ndarray:
    """Treatment B-Normal: flatten RGBA waveguide on black, Lanczos upscale, peak <= 0.92, true black."""
    rgba = Image.open(path).convert("RGBA")
    black = Image.new("RGBA", rgba.size, (0, 0, 0, 255))
    black.alpha_composite(rgba)
    src = np.asarray(black.convert("RGB"), dtype=np.float32) / 255.0
    up = np.clip(cv2.resize(src, (tw, th), interpolation=cv2.INTER_LANCZOS4), 0.0, 1.0)
    return np.clip(up * 0.92 * 255.0, 0.0, 255.0).astype(np.uint8)


def screen_blend_inplace(region: np.ndarray, light: np.ndarray) -> None:
    r16 = region.astype(np.uint16)
    l16 = light.astype(np.uint16)
    region[:] = (r16 + l16 - (r16 * l16 + 127) // 255).astype(np.uint8)


class OverlayArray:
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


# ---- HUD Desk chrome in Terminal Amber (chapter, caption, note, gesture badge) -------------------------------------
def wrap_text(text: str, face: ImageFont.FreeTypeFont, max_w: int) -> list[str]:
    words, lines, line = text.split(), [], ""
    for word in words:
        trial = (line + " " + word).strip()
        if face.getlength(trial) > max_w and line:
            lines.append(line)
            line = word
        else:
            line = trial
    if line:
        lines.append(line)
    return lines or [""]


def make_chapter_overlay(text: str, face: ImageFont.FreeTypeFont) -> OverlayArray:
    label = text.upper()
    cw = int(face.getlength(label)) + 34
    ch = 48
    img = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.rectangle([0, 8, 5, ch - 8], fill=(*TA_ACCENT, 255))
    draw.text((16, 9), label, font=face, fill=(*TA_ACCENT, 255))
    return OverlayArray(img)


def make_caption_overlay(text: str, face: ImageFont.FreeTypeFont, max_w: int = SAFE_W) -> OverlayArray:
    pad_x, pad_y = 26, 15
    lines = wrap_text(text, face, max_w - 2 * pad_x)
    top_b, cap_h = cap_metrics(face)
    lh = round(cap_h * 1.48)
    w = min(max_w, int(max(face.getlength(l) for l in lines)) + 2 * pad_x)
    h = (lh * (len(lines) - 1) + cap_h) + 2 * pad_y + 6
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle([0, 0, w - 1, h - 1], radius=12, fill=(*TA_SURFACE, 228), outline=(*TA_RULE, 255), width=2)
    for i, l in enumerate(lines):
        draw.text(((w - face.getlength(l)) / 2, pad_y - top_b + i * lh + 2), l, font=face, fill=(*TA_TEXT, 255))
    return OverlayArray(img)


def make_note_overlay(text: str, face: ImageFont.FreeTypeFont, max_w: int = SAFE_W) -> OverlayArray:
    pad_x, pad_y = 20, 11
    lines = wrap_text(text, face, max_w - 2 * pad_x)
    top_b, cap_h = cap_metrics(face)
    lh = round(cap_h * 1.50)
    w = min(max_w, int(max(face.getlength(l) for l in lines)) + 2 * pad_x)
    h = (lh * (len(lines) - 1) + cap_h) + 2 * pad_y + 4
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle([0, 0, w - 1, h - 1], radius=10, fill=(*TA_SURFACE, 208), outline=(*TA_RULE, 230), width=1)
    for i, l in enumerate(lines):
        draw.text(((w - face.getlength(l)) / 2, pad_y - top_b + i * lh + 1), l, font=face, fill=(*TA_MUTED, 255))
    return OverlayArray(img)


BADGE_TEXT = {
    "tap": "Tap",
    "double": "Double tap",
    "down": "Swipe down",
    "up": "Swipe up",
    "hold": "Press and hold",
    "phone": "Tap on phone",
}


def make_badge_overlay(badge: str, label_face: ImageFont.FreeTypeFont, mono_face: ImageFont.FreeTypeFont) -> OverlayArray | None:
    if not badge:
        return None
    h = 52
    img = Image.new("RGBA", (420, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    line = (*TA_ACCENT, 255)
    if badge.startswith("key:"):
        part = badge[4:]
        x = 14
        cap_h = 34
        kw = max(cap_h, int(mono_face.getlength(part)) + 18)
        draw.rounded_rectangle([x, (h - cap_h) // 2, x + kw, (h + cap_h) // 2], radius=6,
                               fill=(*TA_SURFACE2, 255), outline=(*TA_ACCENT, 255), width=2)
        draw.text((x + (kw - mono_face.getlength(part)) / 2, (h - cap_h) // 2 + 5), part, font=mono_face, fill=(*TA_TEXT, 255))
        width = x + kw + 14
    else:
        text = BADGE_TEXT.get(badge, badge)
        cx, cy, r = 28, h // 2, 10
        if badge in ("tap", "phone"):
            draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=line, width=3)
            draw.ellipse([cx - 4, cy - 4, cx + 4, cy + 4], fill=line)
        elif badge in ("down", "up"):
            sign = 1 if badge == "down" else -1
            draw.line([cx, cy - sign * 12, cx, cy + sign * 10], fill=line, width=3)
            draw.polygon([(cx - 7, cy + sign * 4), (cx + 7, cy + sign * 4), (cx, cy + sign * 14)], fill=line)
        elif badge == "hold":
            draw.ellipse([cx - 5, cy - 5, cx + 5, cy + 5], fill=line)
            draw.arc([cx - r - 3, cy - r - 3, cx + r + 3, cy + r + 3], start=-90, end=200, fill=line, width=3)
        draw.text((50, (h - 28) // 2 - 2), text, font=label_face, fill=(*TA_TEXT, 255))
        width = int(50 + label_face.getlength(text) + 20)
    out = Image.new("RGBA", (width, h), (0, 0, 0, 0))
    ImageDraw.Draw(out).rounded_rectangle([0, 0, width - 1, h - 1], radius=h // 2,
                                          fill=(*TA_SURFACE, 224), outline=(*TA_ACCENT, 230), width=2)
    out.alpha_composite(img.crop((0, 0, width, h)))
    return OverlayArray(out)


# ---- Terminal Amber Zoomed-In Text Callout Panel -------------------------------------------------------------------
def build_callout_panel(
    spec: dict,
    body_face: ImageFont.FreeTypeFont,
    mono_body_face: ImageFont.FreeTypeFont,
    tag_face: ImageFont.FreeTypeFont,
    hdr_face: ImageFont.FreeTypeFont,
    width: int = SAFE_W,
) -> OverlayArray:
    """Renders a crisp Terminal Amber magnified callout card containing exact verbatim text
    from the capture below. Every callout body font has measured cap height >= 40 px."""
    hdr_h = 44
    pad_x = 28
    pad_top = 24
    pad_bot = 26
    kind = spec.get("kind", "prose")

    body_top_b, body_cap_h = cap_metrics(body_face)
    mono_top_b, mono_cap_h = cap_metrics(mono_body_face)
    tag_top_b, tag_cap_h = cap_metrics(tag_face)
    inner_w = width - 2 * pad_x

    # Pre-measure body layout with tight editorial line height derived from measured cap height
    blocks: list[dict] = []
    if kind == "rows":
        row_step = round(body_cap_h * 1.72)
        for left, right in spec["rows"]:
            lw = body_face.getlength(left)
            rw = tag_face.getlength(right) if right else 0
            if right and lw + rw + 28 > inner_w:
                raise RuntimeError(f"Callout row overflow: '{left}' ({lw:.0f}) + '{right}' ({rw:.0f}) > {inner_w}")
            blocks.append({"type": "row", "left": left, "right": right, "h": row_step})
        body_h = sum(b["h"] for b in blocks) - round(body_cap_h * 0.42)
    else:
        lh = round(body_cap_h * 1.52)
        for idx, item in enumerate(spec["items"]):
            quote_bar = bool(item.get("quote"))
            indent = 20 if quote_bar else 0
            text = item["text"]
            use_mono = bool(item.get("mono"))
            f = mono_body_face if use_mono else body_face
            tb = mono_top_b if use_mono else body_top_b
            ch = mono_cap_h if use_mono else body_cap_h
            lines = wrap_text(text, f, inner_w - indent)
            if idx > 0:
                blocks.append({"type": "gap", "h": 22})
            block_h = lh * (len(lines) - 1) + ch + 8
            blocks.append({
                "type": "lines",
                "lines": lines,
                "font": f,
                "top_b": tb,
                "cap_h": ch,
                "quote": quote_bar,
                "indent": indent,
                "color": TA_MUTED if item.get("muted") else TA_TEXT,
                "lh": lh,
                "h": block_h,
            })
        body_h = sum(b["h"] for b in blocks)

    total_h = hdr_h + pad_top + body_h + pad_bot
    img = Image.new("RGBA", (width, total_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Outer Terminal Amber panel (#121212 solid-feeling surface at 95% alpha, #ffa028 crisp frame, no neon glow)
    draw.rounded_rectangle(
        [0, 0, width - 1, total_h - 1],
        radius=12, fill=(*TA_SURFACE, 242), outline=(*TA_ACCENT, 255), width=3,
    )

    # Top micro-header strip (#242424 surface2, clipped strictly to the header band so body stays opaque!)
    hdr_mask = Image.new("L", (width, hdr_h), 0)
    ImageDraw.Draw(hdr_mask).rounded_rectangle([3, 3, width - 4, total_h - 4], radius=9, fill=255)
    hdr_fill = Image.new("RGBA", (width, hdr_h), (*TA_SURFACE2, 255))
    img.paste(hdr_fill, (0, 0), hdr_mask)
    draw = ImageDraw.Draw(img)
    draw.line([3, hdr_h, width - 4, hdr_h], fill=(*TA_RULE, 255), width=2)

    # Amber square indicator + source labels
    hdr_tb, hdr_ch = cap_metrics(hdr_face)
    hdr_ty = (hdr_h - hdr_ch) // 2 - hdr_tb
    draw.rectangle([20, (hdr_h - 10) // 2, 30, (hdr_h + 10) // 2], fill=(*TA_ACCENT, 255))
    left_hdr = spec.get("headerLeft", "G2 DISPLAY · ZOOM").upper()
    right_hdr = spec.get("headerRight", "").upper()
    draw.text((42, hdr_ty), left_hdr, font=hdr_face, fill=(*TA_MUTED, 255))
    if right_hdr:
        rw = hdr_face.getlength(right_hdr)
        draw.text((width - pad_x - rw + 6, hdr_ty), right_hdr, font=hdr_face, fill=(*TA_MUTED, 255))

    # Draw body content with exact visual alignment
    y = hdr_h + pad_top
    for b in blocks:
        if b["type"] == "gap":
            y += b["h"]
        elif b["type"] == "row":
            left, right = b["left"], b["right"]
            is_sel = left.startswith(">")
            if is_sel:
                draw.rounded_rectangle(
                    [pad_x - 12, y - 10, width - pad_x + 12, y + body_cap_h + 12],
                    radius=6, fill=(*TA_SURFACE2, 235),
                )
            draw.text((pad_x, y - body_top_b), left, font=body_face, fill=(*TA_TEXT, 255))
            if right:
                rw = tag_face.getlength(right)
                ty = y + (body_cap_h - tag_cap_h) // 2 - tag_top_b
                draw.text((width - pad_x - rw, ty), right, font=tag_face, fill=(*TA_MUTED, 255))
            y += b["h"]
        elif b["type"] == "lines":
            if b["quote"]:
                draw.rectangle([pad_x, y, pad_x + 5, y + b["h"] - 6], fill=(*TA_ACCENT, 255))
            for li, line in enumerate(b["lines"]):
                draw.text((pad_x + b["indent"], y - b["top_b"] + li * b["lh"]), line, font=b["font"], fill=(*b["color"], 255))
            y += b["h"]

    return OverlayArray(img)


def make_loupe_overlay(
    callout_rect: tuple[int, int, int, int],
    target_rects: list[tuple[int, int, int, int]],
) -> OverlayArray | None:
    """Builds the Terminal Amber focus bracket(s) and precision connector lines once per cue."""
    if not target_rects:
        return None
    cx0, cy0, cx1, cy1 = callout_rect
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)

    for tx0, ty0, tx1, ty1 in target_rects:
        draw.rounded_rectangle([tx0, ty0, tx1, ty1], radius=6, fill=(*TA_ACCENT, 16), outline=(*TA_ACCENT, 235), width=3)

    top_box = min(target_rects, key=lambda r: r[1])
    tx0, ty0, tx1, _ = top_box
    draw.line([(cx0 + 24, cy1), (tx0, ty0)], fill=(*TA_ACCENT, 180), width=2)
    draw.line([(cx1 - 24, cy1), (tx1, ty0)], fill=(*TA_ACCENT, 180), width=2)
    for ax in (cx0 + 24, cx1 - 24):
        draw.ellipse([ax - 4, cy1 - 4, ax + 4, cy1 + 4], fill=(*TA_ACCENT, 255))

    return OverlayArray(layer)


def map_glasses_box(src_y0: int, src_y1: int, src_x0: int = 2, src_x1: int = 573) -> tuple[int, int, int, int]:
    """Maps a (x0, y0, x1, y1) box in 576x288 G2 source pixels to output canvas pixels."""
    sx = GLASS_W / 576.0
    sy = GLASS_H / 288.0
    return (
        GLASS_X + round(src_x0 * sx),
        GLASS_Y + round(src_y0 * sy),
        GLASS_X + round(src_x1 * sx),
        GLASS_Y + round(src_y1 * sy),
    )


def _g2_text_mask(path: Path) -> tuple[np.ndarray, bool]:
    """Returns (text_mask_288x576, has_outer_border) for a 576x288 G2 RGBA capture.
    Excludes the 1 px outer G2 frame border (rows 0/287, cols 0/575 when present) and
    full-width horizontal divider rules (>= 480 lit px on a row)."""
    a = np.asarray(Image.open(path).convert("RGBA"))[:, :, 3]
    has_border = bool((a[2:286, 0] > 20).sum() > 200 and (a[2:286, 575] > 20).sum() > 200)
    mask = a > 20
    if has_border:
        mask[0, :] = False
        mask[287, :] = False
        mask[:, 0] = False
        mask[:, 575] = False
    # Exclude full-width horizontal divider rules (e.g. footer / input divider)
    rule_rows = mask.sum(axis=1) >= 480
    mask[rule_rows, :] = False
    return mask, has_border


def measure_text_line_bands(path: Path) -> list[tuple[int, int, int, int]]:
    """Measures exact (y0, y1, x0, x1) inclusive pixel bounds of every text line band in a G2 capture."""
    mask, _ = _g2_text_mask(path)
    row_counts = mask.sum(axis=1)
    is_text = row_counts >= 1
    bands: list[tuple[int, int, int, int]] = []
    in_b, y0 = False, 0
    for y, flag in enumerate(is_text):
        if flag and not in_b:
            in_b, y0 = True, y
        elif not flag and in_b:
            in_b = False
            if y - y0 >= 5:
                xs = np.where(mask[y0:y].any(axis=0))[0]
                bands.append((y0, y - 1, int(xs[0]), int(xs[-1])))
    if in_b and len(is_text) - y0 >= 5:
        xs = np.where(mask[y0:].any(axis=0))[0]
        bands.append((y0, len(is_text) - 1, int(xs[0]), int(xs[-1])))
    return bands


def resolve_focus_boxes(
    path: Path,
    focus_lines: list[tuple[int, int]],
    pad_y: int = 4,
) -> list[tuple[int, int, int, int]]:
    """Computes exact even-padded (y0, y1, x0, x1) boxes enclosing full measured text line bands.
    Vertical padding is clamped inside inter-line gaps so borders never touch or cut any line."""
    _, has_border = _g2_text_mask(path)
    bands = measure_text_line_bands(path)
    # Bordered screens keep box inside the 1 px outer green frame (x=2..573);
    # borderless menus allow the '>' cursor at x=0 by stepping 2 source px outside left edge.
    x0 = 2 if has_border else -2
    x1 = 573 if has_border else 574
    boxes: list[tuple[int, int, int, int]] = []
    for start_li, end_li in focus_lines:
        if not (0 <= start_li <= end_li < len(bands)):
            raise RuntimeError(
                f"Invalid focusLines ({start_li}, {end_li}) for {path.name}: detected {len(bands)} line bands"
            )
        text_y0 = bands[start_li][0]
        text_y1 = bands[end_li][1]
        if start_li > 0:
            prev_y1 = bands[start_li - 1][1]
            y0 = max((prev_y1 + text_y0 + 1) // 2, text_y0 - pad_y)
        else:
            min_top = 2 if has_border else 0
            y0 = max(min_top, text_y0 - pad_y)
        if end_li + 1 < len(bands):
            next_y0 = bands[end_li + 1][0]
            y1 = min((text_y1 + next_y0) // 2, text_y1 + pad_y)
        else:
            max_bot = 285 if has_border else 287
            y1 = min(max_bot, text_y1 + pad_y)
        boxes.append((int(y0), int(y1), int(x0), int(x1)))
    return boxes


def assert_highlight_boxes_clean(
    cue_id: str,
    path: Path,
    boxes: list[tuple[int, int, int, int]],
) -> None:
    """Automated frame check: fails hard if any highlight box border intersects text pixels,
    cuts a partial text line, leaves < 2 source px clearance from glyphs, or encloses 0 lines."""
    mask, _ = _g2_text_mask(path)
    bands = measure_text_line_bands(path)
    h, w = mask.shape
    if not boxes:
        raise RuntimeError(f"Highlight check failed on {cue_id} ({path.name}): no focus boxes defined")

    # Also build upscaled light map to verify rendered 3 px border pixels do not hit bright text
    light = glasses_light_u8(path, GLASS_W, GLASS_H)
    luma = light.max(axis=2)

    for bi, (y0, y1, x0, x1) in enumerate(boxes):
        if y0 >= y1 or x0 >= x1:
            raise RuntimeError(f"Highlight check failed on {cue_id} box #{bi}: degenerate box {(y0, y1, x0, x1)}")

        ix0, ix1 = max(0, x0), min(w - 1, x1)
        iy0, iy1 = max(0, y0), min(h - 1, y1)

        # 1. Source horizontal border rows (y0, y1) and vertical border cols (x0, x1) must hit 0 text pixels
        for rname, ry in (("top", y0), ("bottom", y1)):
            if 0 <= ry < h and mask[ry, ix0:ix1 + 1].any():
                hits = int(mask[ry, ix0:ix1 + 1].sum())
                raise RuntimeError(
                    f"Highlight check failed on {cue_id} ({path.name}) box #{bi}: "
                    f"{rname} border row y={ry} intersects {hits} text pixel(s)"
                )
        for cname, cx in (("left", x0), ("right", x1)):
            if 0 <= cx < w and mask[iy0:iy1 + 1, cx].any():
                hits = int(mask[iy0:iy1 + 1, cx].sum())
                raise RuntimeError(
                    f"Highlight check failed on {cue_id} ({path.name}) box #{bi}: "
                    f"{cname} border col x={cx} intersects {hits} text pixel(s)"
                )

        # 2. Every detected text line band must be wholly inside (>= 2 px clearance) or wholly outside (>= 2 px)
        enclosed = 0
        for li, (by0, by1, bx0, bx1) in enumerate(bands):
            fully_inside = (by0 >= y0 + 2) and (by1 <= y1 - 2) and (bx0 >= x0 + 1) and (bx1 <= x1 - 1)
            fully_outside = (by1 <= y0 - 2) or (by0 >= y1 + 2) or (bx1 <= x0 - 1) or (bx0 >= x1 + 1)
            if fully_inside:
                enclosed += 1
            elif not fully_outside:
                raise RuntimeError(
                    f"Highlight check failed on {cue_id} ({path.name}) box #{bi} {(y0, y1, x0, x1)}: "
                    f"cuts or crowds text line L{li:02d} (y={by0}..{by1}, x={bx0}..{bx1})"
                )
        if enclosed == 0:
            raise RuntimeError(
                f"Highlight check failed on {cue_id} ({path.name}) box #{bi} {(y0, y1, x0, x1)}: encloses 0 text lines"
            )

        # 3. Rendered-canvas check: verify the actual 3 px stroke rows on the 900x450 G2 frame hit no bright text
        tx0, ty0, tx1, ty1 = map_glasses_box(y0, y1, x0, x1)
        gx0 = max(4, tx0 - GLASS_X)
        gx1 = min(GLASS_W - 5, tx1 - GLASS_X)
        gy0 = max(2, ty0 - GLASS_Y)
        gy1 = min(GLASS_H - 3, ty1 - GLASS_Y)
        for sname, strip in (("top-stroke", luma[gy0:gy0 + 2, gx0:gx1]), ("bottom-stroke", luma[gy1 - 1:gy1 + 1, gx0:gx1])):
            if strip.size and int(strip.max()) > 95:
                raise RuntimeError(
                    f"Highlight check failed on {cue_id} ({path.name}) box #{bi}: "
                    f"rendered {sname} overlaps bright text (max luma {int(strip.max())})"
                )


def resolve_and_validate_beats(beats: list[dict]) -> int:
    """Resolves every G2 cue's focusLines into measured pixel boxes and runs the automated
    highlight-box integrity check across every beat. Fails hard on any violation."""
    checked = 0
    for beat in beats:
        for cue in beat.get("cues") or []:
            if "glass" not in cue:
                continue
            path = cue["glass"]
            if "focusLines" in cue:
                boxes = resolve_focus_boxes(path, cue["focusLines"], pad_y=int(cue.get("focusPad", 4)))
                cue["focusList"] = boxes
            else:
                boxes = cue.get("focusList") or ([cue["focus"]] if "focus" in cue else [])
            assert_highlight_boxes_clean(cue["id"], path, boxes)
            checked += 1
    log(f"highlight-box check PASS: {checked} G2 cues verified (0 border intersections, 0 partial lines)")
    return checked


def build_highlight_check_board(beats: list[dict]) -> Path:
    """Saves a zoomed visual inspection board of every G2 capture with its resolved orange highlight boxes."""
    entries = []
    for beat in beats:
        for cue in beat.get("cues") or []:
            if "glass" in cue:
                entries.append((beat["id"], cue))
    cols = 3
    rows = math.ceil(len(entries) / cols)
    tw, th = 600, 326
    board = Image.new("RGB", (cols * tw, rows * th), TA_GROUND)
    lbl_font = load_font(MONO_FONTS, 18)
    sx, sy = 576.0 / 576.0, 288.0 / 288.0
    for idx, (bid, cue) in enumerate(entries):
        rgba = Image.open(cue["glass"]).convert("RGBA")
        bg = Image.new("RGBA", rgba.size, (0, 0, 0, 255))
        bg.alpha_composite(rgba)
        ov = Image.new("RGBA", rgba.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(ov)
        for (y0, y1, x0, x1) in cue.get("focusList") or []:
            d.rounded_rectangle(
                [max(0, round(x0 * sx)), max(0, round(y0 * sy)), min(575, round(x1 * sx)), min(287, round(y1 * sy))],
                radius=4, fill=(*TA_ACCENT, 24), outline=(*TA_ACCENT, 255), width=2,
            )
        bg.alpha_composite(ov)
        ox = (idx % cols) * tw + 12
        oy = (idx // cols) * th + 28
        board.paste(bg.convert("RGB"), (ox, oy))
        bd = ImageDraw.Draw(board)
        bd.text((ox, oy - 22), f"{bid} · {cue['id']} ({cue['glass'].parent.name}/{cue['glass'].name})", font=lbl_font, fill=TA_ACCENT)
    dst = OUT / "highlight-check.png"
    board.save(dst)
    log(f"saved {dst} ({len(entries)} G2 cues)")
    return dst


def make_phone_bezel(path: Path, box_w: int, box_h: int) -> tuple[OverlayArray, tuple[int, int]]:
    shot = Image.open(path).convert("RGB")
    bezel = 12
    max_iw, max_ih = box_w - 2 * bezel, box_h - 2 * bezel
    scale = min(max_iw / shot.width, max_ih / shot.height)
    iw, ih = max(1, round(shot.width * scale)), max(1, round(shot.height * scale))
    shot = shot.resize((iw, ih), Image.Resampling.LANCZOS)
    pw, ph = iw + 2 * bezel, ih + 2 * bezel
    frame = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    draw = ImageDraw.Draw(frame)
    draw.rounded_rectangle(
        [0, 0, pw - 1, ph - 1],
        radius=34, fill=(*TA_SURFACE, 255), outline=(*TA_RULE_STRONG, 255), width=3,
    )
    mask = Image.new("L", (iw, ih), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, iw - 1, ih - 1], radius=24, fill=255)
    frame.paste(shot, (bezel, bezel), mask)
    return OverlayArray(frame), (pw, ph)


# ---- S1–S8 Short Beat Definitions (57.60 s total = 108 blocks = 1,728 frames, < 58.0 s) ----------------------------
def build_short_beats(cap_dir: Path) -> list[dict]:
    shots_dir = ROOT / "store" / "screenshots"
    return [
        {
            "id": "S1",
            "slug": "feed-hook",
            "chapter": "READER · FEED",
            "caption": "Your newspapers on G2 glasses",
            "note": "Invented demo papers.",
            "target": 11 * BLOCK / FPS,  # 5.867 s (voice 5.12 s, tail 0.55 s)
            "cues": [
                {
                    "id": "s1_feed",
                    "kind": "zoom_callout",
                    "label": "Feed list (paid subscriptions & free news)",
                    "at": 0.00,
                    "glass": cap_dir / "R05" / "g00002.png",
                    "badge": "down",
                    "focusLines": [(2, 3), (6, 7)],
                    "callout": {
                        "headerLeft": "G2 DISPLAY · ZOOM",
                        "headerRight": "FEED · 14 SOURCES",
                        "kind": "rows",
                        "rows": [
                            ("> Terminal Front Page", "[Subscribed]"),
                            ("  Terminal Opinion", "[Subscribed]"),
                            ("  CMM Top Stories", "[Free stories]"),
                            ("  BCB Top Stories", "[Free]"),
                        ],
                    },
                },
            ],
        },
        {
            "id": "S2",
            "slug": "share-phone",
            "chapter": "CLIPPING",
            "caption": "Share any article from your phone",
            "note": "Public-domain demo article (1897).",
            "target": 9 * BLOCK / FPS,  # 4.800 s (voice 3.68 s, tail 0.92 s)
            "cues": [
                {
                    "id": "s2_menu",
                    "kind": "phone_slide",
                    "label": "Android Chrome menu (Share...)",
                    "at": 0.00,
                    "phoneStill": shots_dir / "50-share-android-menu.png",
                    "phoneFocusFrac": (0.33, 0.65, 0.96, 0.74),
                    "badge": "phone",
                    "callout": {
                        "headerLeft": "ANDROID CHROME · ZOOM",
                        "headerRight": "STEP 1 OF 3",
                        "kind": "prose",
                        "items": [
                            {"text": "Share...", "quote": True},
                            {"text": "Is There a Santa Claus?", "muted": True},
                        ],
                    },
                },
                {
                    "id": "s2_share_sheet",
                    "kind": "phone_slide",
                    "label": "Android share sheet (HUD Desk)",
                    "at": 1.80,
                    "phoneStill": shots_dir / "51-share-android-sheet.png",
                    "phoneFocusFrac": (0.28, 0.66, 0.54, 0.81),
                    "badge": "phone",
                    "callout": {
                        "headerLeft": "ANDROID SHARE SHEET · ZOOM",
                        "headerRight": "STEP 2 OF 3",
                        "kind": "prose",
                        "items": [
                            {"text": "Share link  ->  HUD Desk", "quote": True},
                            {"text": "Is There a Santa Claus?", "muted": True},
                        ],
                    },
                },
                {
                    "id": "s2_added",
                    "kind": "phone_slide",
                    "label": "Added to HUD Desk confirmation",
                    "at": 3.50,
                    "phoneStill": shots_dir / "52-share-android-added.png",
                    "phoneFocusFrac": (0.04, 0.08, 0.68, 0.42),
                    "badge": "",
                    "callout": {
                        "headerLeft": "ANDROID · ZOOM",
                        "headerRight": "STEP 3 OF 3",
                        "kind": "prose",
                        "items": [
                            {"text": "Added to HUD Desk", "quote": True},
                            {"text": "Is There a Santa Claus?", "muted": True},
                        ],
                    },
                },
            ],
        },
        {
            "id": "S3",
            "slug": "full-articles",
            "chapter": "READING",
            "caption": "Full articles, page by page",
            "note": "Invented demo paper.",
            "target": 11 * BLOCK / FPS,  # 5.867 s (voice 5.28 s, tail 0.39 s)
            "cues": [
                {
                    "id": "s3_pg1",
                    "kind": "zoom_callout",
                    "label": "Full article Pg 1/5",
                    "at": 0.00,
                    "glass": cap_dir / "R07" / "g00002.png",
                    "badge": "tap",
                    "focusLines": [(0, 0), (2, 4)],
                    "callout": {
                        "headerLeft": "G2 DISPLAY · ZOOM",
                        "headerRight": "TERMINAL FRONT PAGE · PG 1/5",
                        "kind": "prose",
                        "items": [
                            {"text": "Harbour council backs the new ferry timetable", "quote": True},
                            {"text": "The council voted 7 to 2 on Monday to run the evening ferry every twenty minutes from March."},
                        ],
                    },
                },
                {
                    "id": "s3_pg2",
                    "kind": "zoom_callout",
                    "label": "Article Pg 2/5 (swipe down)",
                    "at": 3.80,
                    "glass": cap_dir / "R07" / "g00004.png",
                    "badge": "down",
                    "focusLines": [(0, 4)],
                    "callout": {
                        "headerLeft": "G2 DISPLAY · ZOOM",
                        "headerRight": "TERMINAL FRONT PAGE · PG 2/5",
                        "kind": "prose",
                        "items": [
                            {"text": "A second boat in February", "quote": True},
                            {"text": "The leased boat seats 120 and makes the crossing in eighteen minutes."},
                        ],
                    },
                },
                {
                    "id": "s3_pg3",
                    "kind": "zoom_callout",
                    "label": "Article Pg 3/5 (swipe down)",
                    "at": 4.90,
                    "glass": cap_dir / "R07" / "g00006.png",
                    "badge": "down",
                    "focusLines": [(7, 8)],
                    "callout": {
                        "headerLeft": "G2 DISPLAY · ZOOM",
                        "headerRight": "TERMINAL FRONT PAGE · PG 3/5",
                        "kind": "prose",
                        "items": [
                            {"text": "The cost", "quote": True},
                            {"text": "The longer service costs about 410,000 a year to run."},
                        ],
                    },
                },
            ],
        },
        {
            "id": "S4",
            "slug": "wealth-of-nations",
            "chapter": "BOOKS",
            "caption": "Books get contents you can jump through",
            "note": "Public-domain book: Adam Smith, 1776.",
            "target": 14 * BLOCK / FPS,  # 7.467 s (voice 6.80 s, tail 0.47 s)
            "cues": [
                {
                    "id": "s4_contents_open",
                    "kind": "zoom_callout",
                    "label": "Book Contents opened (> The Wealth of Nations)",
                    "at": 0.00,
                    "glass": cap_dir / "R09" / "g00032.png",
                    "badge": "hold",
                    "focusLines": [(0, 1)],
                    "callout": {
                        "headerLeft": "G2 DISPLAY · ZOOM",
                        "headerRight": "CONTENTS · AUTO-BUILT",
                        "kind": "prose",
                        "items": [
                            {"text": "Contents", "muted": True},
                            {"text": "> The Wealth of Nations", "quote": True},
                        ],
                    },
                },
                {
                    "id": "s4_contents_jump",
                    "kind": "zoom_callout",
                    "label": "Book Contents jump (> Chapter I. Of the Division of Labour)",
                    "at": 1.45,
                    "glass": cap_dir / "R09" / "g00035.png",
                    "badge": "down",
                    "focusLines": [(3, 4)],
                    "callout": {
                        "headerLeft": "G2 DISPLAY · ZOOM",
                        "headerRight": "CONTENTS · JUMP TO CHAPTER",
                        "kind": "prose",
                        "items": [
                            {"text": "Book I. Of the Causes of Improvement...", "muted": True},
                            {"text": "> Chapter I. Of the Division of Labour", "quote": True},
                        ],
                    },
                },
                {
                    "id": "s4_book_title",
                    "kind": "zoom_callout",
                    "label": "The Wealth of Nations title page (Adam Smith, 1776)",
                    "at": 4.65,
                    "glass": cap_dir / "R09" / "g00007.png",
                    "badge": "tap",
                    "focusLines": [(0, 2)],
                    "callout": {
                        "headerLeft": "G2 DISPLAY · ZOOM",
                        "headerRight": "BOOK · PUBLIC DOMAIN",
                        "kind": "prose",
                        "items": [
                            {"text": "The Wealth of Nations", "quote": True},
                            {"text": "by Adam Smith. First published in 1776.", "muted": True},
                        ],
                    },
                },
            ],
        },
        {
            "id": "S5",
            "slug": "ask-ai-book",
            "chapter": "ASK AI · BOOK",
            "caption": "Ask AI: Adam Smith on company directors",
            "note": "Adam Smith, 1776 · Answer from local model on PC.",
            "target": 18 * BLOCK / FPS,  # 9.600 s (voice 7.20 s, quotes visible 3.10 s, tail 2.20 s)
            "cues": [
                {
                    "id": "s5_ask_menu",
                    "kind": "zoom_callout",
                    "label": "Action menu (> Ask AI...)",
                    "at": 0.00,
                    "glass": cap_dir / "R10" / "g00042.png",
                    "badge": "hold",
                    "focusLines": [(1, 1)],
                    "callout": {
                        "headerLeft": "G2 DISPLAY · ZOOM",
                        "headerRight": "ACTION MENU",
                        "kind": "prose",
                        "items": [
                            {"text": "> Ask AI...", "quote": True},
                            {"text": "The Wealth of Nations · Local or cloud AI", "muted": True},
                        ],
                    },
                },
                {
                    "id": "s5_question",
                    "kind": "question_card",
                    "label": "Book Ask AI question card",
                    "at": 1.80,
                    "glass": cap_dir / "R10" / "g00140.png",
                    "badge": "key:Enter",
                    "focusLines": [(1, 2)],
                    "callout": {
                        "headerLeft": "G2 DISPLAY · ZOOM",
                        "headerRight": "QUESTION",
                        "kind": "prose",
                        "items": [
                            {"text": "What does Smith say about joint-stock companies and their directors?", "quote": True},
                        ],
                    },
                },
                {
                    "id": "s5_answer",
                    "kind": "answer_card",
                    "label": "Book Ask AI answer (a) with zoomed quotes",
                    "at": 6.50,
                    "glass": cap_dir / "R10" / "g00149.png",
                    "badge": "",
                    "focusLines": [(1, 3)],
                    "callout": {
                        "headerLeft": "G2 DISPLAY · ZOOM",
                        "headerRight": "LOCAL OLLAMA · PG 2/2",
                        "kind": "prose",
                        "items": [
                            {"text": 'directors are "managers rather of other people\'s money than of their own,"', "quote": True},
                            {"text": '"Negligence and profusion, therefore, must always prevail"', "quote": True},
                        ],
                    },
                },
            ],
        },
        {
            "id": "S6",
            "slug": "ask-ai-fed",
            "chapter": "ASK AI · PDF",
            "caption": "Or ask the Fed's report about inflation",
            "note": "Federal Reserve Board, Monetary Policy Report, July 2026 (public domain).",
            "target": 25 * BLOCK / FPS,  # 13.333 s (S6a 6.24 s @ +0.20, answer @ 6.55, S6b 6.00 s @ +6.75)
            "cues": [
                {
                    "id": "s6_pdf",
                    "kind": "zoom_callout",
                    "label": "Fed July 2026 Monetary Policy Report PDF outline",
                    "at": 0.00,
                    "glass": cap_dir / "R11" / "g00037.png",
                    "badge": "tap",
                    "focusLines": [(0, 0), (6, 6)],
                    "callout": {
                        "headerLeft": "G2 DISPLAY · ZOOM",
                        "headerRight": "MONETARY POLICY REPORT · PDF",
                        "kind": "prose",
                        "items": [
                            {"text": "Contents · Outline", "muted": True},
                            {"text": "> Summary", "quote": True},
                        ],
                    },
                },
                {
                    "id": "s6_question",
                    "kind": "question_card",
                    "label": "Fed PDF inflation question card",
                    "at": 4.20,
                    "glass": cap_dir / "R11" / "g00202.png",
                    "badge": "key:Enter",
                    "focusLines": [(0, 0)],
                    "callout": {
                        "headerLeft": "G2 DISPLAY · ZOOM",
                        "headerRight": "QUESTION",
                        "kind": "prose",
                        "items": [
                            {"text": "How high is inflation, why, and what is the Fed doing about it?", "quote": True},
                        ],
                    },
                },
                {
                    "id": "s6_answer",
                    "kind": "answer_card",
                    "label": "Fed PDF answer (b) with zoomed PCE & funds rate",
                    "at": 6.55,
                    "glass": cap_dir / "R11" / "g00205.png",
                    "badge": "",
                    "focusLines": [(0, 1), (5, 7)],
                    "callout": {
                        "headerLeft": "G2 DISPLAY · ZOOM",
                        "headerRight": "LOCAL OLLAMA · PG 2/3",
                        "kind": "prose",
                        "items": [
                            {"text": "Total PCE prices rose 4.1% and core PCE 3.4% (pp. 1, 5)", "quote": True},
                            {"text": "Funds rate target range held at 3\u00bd\u20133\u00be% (pp. 3\u20134)", "quote": True},
                        ],
                    },
                },
            ],
        },
        {
            "id": "S7",
            "slug": "offline-phone",
            "chapter": "OFFLINE",
            "caption": "No internet? It reads from the phone",
            "note": "Real offline capture — no PC bridge connected.",
            "target": 12 * BLOCK / FPS,  # 6.400 s (voice 5.84 s, tail 0.36 s)
            "cues": [
                {
                    "id": "s7_kept_pdf",
                    "kind": "zoom_callout",
                    "label": "Offline kept PDF ([PDF|On phone])",
                    "at": 0.00,
                    "glass": cap_dir / "R14" / "g00002.png",
                    "badge": "",
                    "focusLines": [(2, 2)],
                    "callout": {
                        "headerLeft": "G2 DISPLAY · ZOOM",
                        "headerRight": "KEPT ON PHONE",
                        "kind": "prose",
                        "items": [
                            {"text": "Monetary Policy Report - July 2026", "quote": True},
                            {"text": "[PDF|On phone]", "mono": True, "muted": True},
                        ],
                    },
                },
                {
                    "id": "s7_saved_feed",
                    "kind": "zoom_callout",
                    "label": "Offline saved Feed list (12 sources)",
                    "at": 3.55,
                    "glass": cap_dir / "R13" / "g00002.png",
                    "badge": "tap",
                    "focusLines": [(2, 3), (6, 7)],
                    "callout": {
                        "headerLeft": "G2 DISPLAY · ZOOM",
                        "headerRight": "SAVED FEED · 12 OFFLINE",
                        "kind": "rows",
                        "rows": [
                            ("> Terminal Front Page", "[10]"),
                            ("  Terminal Opinion", "[8]"),
                            ("  CMM Top Stories", "[7]"),
                            ("  BCB Top Stories", "[10]"),
                        ],
                    },
                },
            ],
        },
        {
            "id": "S8",
            "slug": "outro",
            "chapter": "HUD DESK",
            "caption": "",
            "note": "",
            "card": "outro",
            "cueId": "s8_end_card",
            "cueLabel": "End card (HUD Desk by Quiet Signal on Even Hub)",
            "target": 8 * BLOCK / FPS,  # 4.267 s (voice 3.28 s, tail 0.79 s)
            "cues": [],
        },
    ]


# ---- Renderer ------------------------------------------------------------------------------------------------------
class ShortRenderer:
    def __init__(self, bg_path: Path):
        self.bg = PortraitBackground(bg_path)
        self.cache: dict = {}

        # Fonts: verify callout body cap height >= 40 px!
        self.chapter_face = load_font(MONO_FONTS, 28)
        self.caption_face = load_font(BOLD_FONTS, 38)
        self.note_face = load_font(REG_FONTS, 24)
        self.badge_face = load_font(BOLD_FONTS, 25)
        self.badge_mono = load_font(MONO_FONTS, 24)
        self.hdr_face = load_font(MONO_FONTS, 22)

        # Callout text fonts (asserted >= 40 px cap height)
        self.callout_body = load_font(BOLD_FONTS, 57)
        self.callout_mono = load_font(["hd-mono.woff2", *MONO_FONTS], 57)
        self.callout_tag = load_font(REG_FONTS, 36)
        ch_body = cap_height(self.callout_body)
        ch_mono = cap_height(self.callout_mono)
        log(f"measured callout cap height: body={ch_body} px, mono={ch_mono} px (target >= 40 px)")
        if ch_body < 40 or ch_mono < 40:
            raise RuntimeError(f"Callout cap height below 40 px: body={ch_body}, mono={ch_mono}")

        # End card fonts
        self.title_face = load_font(BOLD_FONTS, 106)
        self.brand_face = load_font(BOLD_FONTS, 44)
        self.sub_face = load_font(BOLD_FONTS, 44)
        self.url_face = load_font(MONO_FONTS, 38)

        self.glass_mask = dark_mask_small((GLASS_X, GLASS_Y, GLASS_X + GLASS_W, GLASS_Y + GLASS_H))
        self.plain_mask = dark_mask_small(None)

    def light_u8(self, path: Path) -> np.ndarray:
        key = ("light", str(path))
        if key not in self.cache:
            self.cache[key] = glasses_light_u8(path, GLASS_W, GLASS_H)
        return self.cache[key]

    def phone_ov(self, path: Path, max_w: int, max_h: int) -> tuple[OverlayArray, tuple[int, int]]:
        key = ("phone", str(path), max_w, max_h)
        if key not in self.cache:
            self.cache[key] = make_phone_bezel(path, max_w, max_h)
        return self.cache[key]

    def callout_ov(self, key_id: str, spec: dict) -> OverlayArray:
        key = ("callout", key_id)
        if key not in self.cache:
            self.cache[key] = build_callout_panel(spec, self.callout_body, self.callout_mono, self.callout_tag, self.hdr_face)
        return self.cache[key]

    def loupe_ov(
        self,
        key_id: str,
        callout_rect: tuple[int, int, int, int],
        target_rects: list[tuple[int, int, int, int]],
    ) -> OverlayArray | None:
        key = ("loupe", key_id, callout_rect, tuple(target_rects))
        if key not in self.cache:
            self.cache[key] = make_loupe_overlay(callout_rect, target_rects)
        return self.cache[key]

    def chapter_ov(self, text: str) -> OverlayArray:
        key = ("chapter", text)
        if key not in self.cache:
            self.cache[key] = make_chapter_overlay(text, self.chapter_face)
        return self.cache[key]

    def caption_ov(self, text: str) -> OverlayArray:
        key = ("caption", text)
        if key not in self.cache:
            self.cache[key] = make_caption_overlay(text, self.caption_face)
        return self.cache[key]

    def note_ov(self, text: str) -> OverlayArray:
        key = ("note", text)
        if key not in self.cache:
            self.cache[key] = make_note_overlay(text, self.note_face)
        return self.cache[key]

    def badge_ov(self, badge: str) -> OverlayArray | None:
        if not badge:
            return None
        key = ("badge", badge)
        if key not in self.cache:
            self.cache[key] = make_badge_overlay(badge, self.badge_face, self.badge_mono)
        return self.cache[key]

    def outro_overlays(self) -> tuple[OverlayArray, OverlayArray]:
        key = ("outro-qs",)
        if key not in self.cache:
            # Dark translucent plate behind end card (inside safe area, no neon glow)
            bg = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            ImageDraw.Draw(bg).rounded_rectangle(
                [SAFE_X0, 470, SAFE_X1, 1245], radius=16,
                fill=(*TA_SURFACE, 224), outline=(*TA_ACCENT, 235), width=3,
            )
            fg = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            draw = ImageDraw.Draw(fg)
            if ICON_PATH.exists():
                im = Image.open(ICON_PATH).convert("RGBA")
                icon = im.resize((im.width * 8, im.height * 8), Image.Resampling.NEAREST)
                fg.alpha_composite(icon, (SAFE_CX - icon.width // 2, 540))
            lines = [
                (self.title_face, "HUD Desk", 765, TA_ACCENT),
                (self.brand_face, "by Quiet Signal", 902, TA_MUTED),
                (self.sub_face, "Free on Even Hub", 996, TA_TEXT),
                (self.url_face, "huddesk.ai", 1084, TA_MUTED),
            ]
            for face, txt, y, col in lines:
                draw.text((SAFE_CX - face.getlength(txt) / 2, y), txt, font=face, fill=(*col, 255))
            self.cache[key] = (OverlayArray(bg), OverlayArray(fg))
        return self.cache[key]

    def active_cue_meta(self, beat: dict, t: float) -> tuple[str, str, str]:
        """Returns (cue_id, kind, label) for the visual element actually rendered at local time t."""
        if beat.get("card") == "outro":
            return (
                beat.get("cueId", f"{beat['id'].lower()}_end_card"),
                "end_card",
                beat.get("cueLabel", "End card"),
            )
        cues = beat.get("cues") or []
        cue_idx = 0
        for i, c in enumerate(cues):
            if t >= c["at"]:
                cue_idx = i
        c = cues[cue_idx]
        return (
            c.get("id", f"{beat['id'].lower()}_cue_{cue_idx}"),
            c.get("kind", "zoom_callout"),
            c.get("label", c["callout"].get("headerRight", "")),
        )

    def render_frame(self, beat: dict, t: float, scene_idx: int) -> np.ndarray:
        self.bg.start_scene(scene_idx)
        cues = beat.get("cues") or []

        # End card beat
        if beat.get("card") == "outro":
            frame = self.bg.frame_u8(t, self.plain_mask)
            alpha = 0.35 + 0.65 * ease_out_cubic(t / 0.35)
            bg_ov, fg_ov = self.outro_overlays()
            blend_u8(frame, bg_ov, 0, 0, alpha)
            blend_u8(frame, fg_ov, 0, 0, alpha)
            if beat.get("chapter"):
                blend_u8(frame, self.chapter_ov(beat["chapter"]), SAFE_X0, SAFE_Y0 + 2)
            return frame

        # Pick active cue
        cue_idx = 0
        for i, c in enumerate(cues):
            if t >= c["at"]:
                cue_idx = i
        cue = cues[cue_idx]
        local_t = max(0.0, t - cue["at"])
        anim = ease_out_cubic(local_t / 0.24)

        has_glass = "glass" in cue
        frame = self.bg.frame_u8(t, self.glass_mask if has_glass else self.plain_mask)

        # Top chapter tag
        if beat.get("chapter"):
            blend_u8(frame, self.chapter_ov(beat["chapter"]), SAFE_X0, SAFE_Y0 + 2)

        # Top-right gesture badge (strictly left of SAFE_X1 = 944)
        badge_name = cue.get("badge", "")
        if badge_name and local_t < 1.35:
            b_ov = self.badge_ov(badge_name)
            if b_ov is not None:
                b_alpha = min(1.0, local_t / 0.10) * min(1.0, (1.35 - local_t) / 0.25)
                blend_u8(frame, b_ov, SAFE_X1 - b_ov.w, SAFE_Y0, b_alpha)

        # Beat caption pill
        cap_bottom = SAFE_Y0 + 52
        if beat.get("caption"):
            c_ov = self.caption_ov(beat["caption"])
            cy = SAFE_Y0 + 56
            blend_u8(frame, c_ov, SAFE_CX - c_ov.w // 2, cy)
            cap_bottom = cy + c_ov.h

        # Main visual (either real G2 glasses OR Android phone screenshot)
        callout_ov = self.callout_ov(f"{beat['id']}-{cue_idx}", cue["callout"])
        slide_dy = round((1.0 - anim) * 14)

        if has_glass:
            # 1. Real 2:1 G2 glasses frame (uncropped, B-Normal optical screen blend)
            light = self.light_u8(cue["glass"])
            region = frame[GLASS_Y:GLASS_Y + GLASS_H, GLASS_X:GLASS_X + GLASS_W]
            screen_blend_inplace(region, light)

            # 2. Zoomed-in Terminal Amber callout centered vertically between caption pill and glasses
            avail_top = cap_bottom + 18
            avail_bot = GLASS_Y - 48
            if callout_ov.h > (avail_bot - avail_top):
                raise RuntimeError(
                    f"Callout overlap on {beat['id']}-{cue_idx}: h={callout_ov.h} > slot={avail_bot - avail_top}"
                )
            call_y = avail_top + ((avail_bot - avail_top) - callout_ov.h) // 2
            call_x = SAFE_X0
            blend_u8(frame, callout_ov, call_x, call_y + slide_dy, anim)

            # 3. Focus bracket(s) on exact lines of the glasses + loupe connector lines (cached)
            focus_items = cue.get("focusList") or [cue["focus"]]
            target_rects = [map_glasses_box(fy0, fy1, fx0, fx1) for (fy0, fy1, fx0, fx1) in focus_items]
            callout_rect = (call_x, call_y + slide_dy, call_x + callout_ov.w, call_y + slide_dy + callout_ov.h)
            if anim > 0.01:
                lov = self.loupe_ov(f"{beat['id']}-{cue_idx}", callout_rect, target_rects)
                blend_u8(frame, lov, 0, 0, anim)
        else:
            # Phone screenshot beat (S2 Android Share)
            call_x = SAFE_X0
            call_y = cap_bottom + 20
            blend_u8(frame, callout_ov, call_x, call_y + slide_dy, anim)

            phone_top = call_y + callout_ov.h + 44
            phone_max_h = max(320, 1424 - phone_top)
            p_ov, (pw, ph) = self.phone_ov(cue["phoneStill"], SAFE_W - 60, phone_max_h)
            px = SAFE_CX - pw // 2
            py = phone_top + (phone_max_h - ph) // 2
            blend_u8(frame, p_ov, px, py)

            # Focus bracket on the real phone screenshot (cached)
            ff = cue.get("phoneFocusFrac")
            if ff and anim > 0.01:
                fx0 = px + 12 + round(ff[0] * (pw - 24))
                fy0 = py + 12 + round(ff[1] * (ph - 24))
                fx1 = px + 12 + round(ff[2] * (pw - 24))
                fy1 = py + 12 + round(ff[3] * (ph - 24))
                callout_rect = (call_x, call_y + slide_dy, call_x + callout_ov.w, call_y + slide_dy + callout_ov.h)
                lov = self.loupe_ov(f"{beat['id']}-{cue_idx}", callout_rect, [(fx0, fy0, fx1, fy1)])
                blend_u8(frame, lov, 0, 0, anim)

        # Credit note line (safely above bottom 20% = 1536)
        if beat.get("note"):
            n_ov = self.note_ov(beat["note"])
            ny = 1446
            if ny + n_ov.h > SAFE_Y1:
                ny = SAFE_Y1 - n_ov.h
            blend_u8(frame, n_ov, SAFE_CX - n_ov.w // 2, ny)

        return frame


# ---- Encoding & Audio Mastering (matching video-300-compose.py) ----------------------------------------------------
def start_encoder(path: Path, seconds: float, crf: int = 12) -> subprocess.Popen:
    return subprocess.Popen(
        [
            FFMPEG, "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
            "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
            "-f", "lavfi", "-i", f"anullsrc=r={SR}:cl=stereo",
            "-filter_complex", f"[1:a]atrim=0:{seconds:.6f}[a]",
            "-map", "0:v", "-map", "[a]",
            "-c:v", "libx264", "-preset", "fast", "-crf", str(crf),
            "-profile:v", "high", "-level:v", "4.2", "-pix_fmt", "yuv420p",
            "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
            "-g", str(FPS), "-keyint_min", str(FPS), "-sc_threshold", "0", "-x264-params", "open-gop=0",
            "-r", str(FPS), "-video_track_timescale", "15360",
            "-c:a", "aac", "-b:a", "192k", "-ar", str(SR), "-ac", "2", "-t", f"{seconds:.6f}",
            "-movflags", "+faststart", str(path),
        ],
        stdin=subprocess.PIPE,
    )


def srt_time(s: float) -> str:
    ms = int(round(s * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def write_srt(path: Path, rows: list[tuple[float, float, str]]) -> None:
    text = "".join(f"{i + 1}\n{srt_time(a)} --> {srt_time(b)}\n{cap}\n\n" for i, (a, b, cap) in enumerate(rows))
    path.write_text(text, encoding="utf-8")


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


def prepare_music_bed(music_path: Path, n_samples: int) -> np.ndarray:
    x = decode_audio(music_path, ch=2, hq_resample=False)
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
    fo_n = int(2.4 * SR)
    bed[:fi_n] *= np.linspace(0, 1, fi_n)[:, None]
    bed[-fo_n:] *= np.linspace(1, 0, fo_n)[:, None] ** 1.8
    return bed


def linear_peak_fit(x: np.ndarray, ceiling: float = 0.891) -> np.ndarray:
    """Pure linear gain trim only if peak exceeds ceiling (never waveshapes or distorts audio)."""
    peak = float(np.max(np.abs(x)))
    if peak <= ceiling or peak == 0.0:
        return x
    return x * (ceiling / peak)


def build_voice_envelope(n: int, speech_spans: list[tuple[float, float]]) -> np.ndarray:
    """Smooth cosine-ramped broadband sidechain envelope: 0.20 s ramp down, 0.55 s ramp up."""
    env = np.zeros(n, dtype=np.float64)
    atk = int(0.20 * SR)
    rel = int(0.55 * SR)
    for s0, s1 in speech_spans:
        i0 = max(0, int(round(s0 * SR)) - atk)
        i1 = min(n, int(round(s0 * SR)))
        i2 = min(n, int(round(s1 * SR)))
        i3 = min(n, i2 + rel)
        if i1 > i0:
            env[i0:i1] = np.maximum(env[i0:i1], 0.5 - 0.5 * np.cos(np.linspace(0.0, math.pi, i1 - i0)))
        if i2 > i1:
            env[i1:i2] = 1.0
        if i3 > i2:
            env[i2:i3] = np.maximum(env[i2:i3], 0.5 + 0.5 * np.cos(np.linspace(0.0, math.pi, i3 - i2)))
    return env


def plain_sidechain_duck(bed: np.ndarray, voice_env: np.ndarray, duck_db: float = -13.5) -> np.ndarray:
    """Plain broadband sidechain ducking on the music bed only (zero spectral/FFT processing)."""
    g_duck = 10 ** (duck_db / 20.0)
    gain = 1.0 - (1.0 - g_duck) * voice_env
    return bed * gain[:, None]


def mux_audio(video_in: Path, audio_f64: np.ndarray, out_mp4: Path, use_aac_mf: bool) -> dict:
    audio_f64 = linear_peak_fit(audio_f64, ceiling=0.891)
    lufs, tp = measure_audio(audio_f64)
    if tp > -1.0:
        audio_f64 = audio_f64 * 10 ** ((-1.0 - tp) / 20)
        lufs, tp = measure_audio(audio_f64)
    wav_master = out_mp4.with_suffix(".wav")
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-",
         "-c:a", "pcm_s24le", str(wav_master)],
        input=audio_f64.astype("<f4").tobytes(), check=True,
    )
    acodec = ["-c:a", "aac_mf", "-b:a", "320k"] if use_aac_mf else ["-c:a", "aac", "-b:a", "320k"]
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-i", str(video_in), "-i", str(wav_master),
         "-map", "0:v", "-map", "1:a", "-c:v", "copy", *acodec, "-ar", str(SR), "-ac", "2",
         "-shortest", "-movflags", "+faststart", str(out_mp4)],
        check=True,
    )
    dur = probe_seconds(out_mp4)
    log(f"mastered {out_mp4.name}: {dur:.2f} s ({lufs:.2f} LUFS, peak {tp:.2f} dBTP, {'aac_mf 320k' if use_aac_mf else 'aac 320k'})")
    return {"file": out_mp4.name, "seconds": round(dur, 3), "lufs": round(lufs, 2), "peak_dbtp": round(tp, 2)}


def load_words_timings() -> dict[str, list[tuple[str, float, float]]]:
    p = NARR_DIR / "words.json"
    if not p.exists():
        return {}
    raw = json.loads(p.read_text(encoding="utf-8"))
    out: dict[str, list[tuple[str, float, float]]] = {}
    for k, arr in raw.items():
        out[k] = [(str(item[0]), float(item[1]), float(item[2])) for item in arr]
    return out


def find_word_offset(words: list[tuple[str, float, float]], anchor: dict) -> float | None:
    targets = [anchor["word"], *(anchor.get("aliases") or [])]
    norm = lambda s: re.sub(r"^[^a-z0-9%.]+|[^a-z0-9%.]+$", "", s.lower())
    tnorms = [norm(t) for t in targets if norm(t)]
    occ = max(1, int(anchor.get("occurrence", 1)))
    hits = []
    for raw_w, s0, _ in words:
        wn = norm(raw_w)
        if any(wn == t or (len(t) >= 3 and (t in wn or (len(wn) >= 3 and wn in t))) for t in tnorms):
            hits.append(s0)
    return hits[occ - 1] if len(hits) >= occ else None


def solve_clip_placements(
    beats: list[dict],
    cues_list: list[dict],
    beats_timeline: list[dict],
    sync_doc: dict,
    words_by_file: dict[str, list[tuple[str, float, float]]],
) -> list[dict]:
    """Solves absolute clip placements directly from rendered cues.json + sync map + words.json
    so every slide lead and every word anchor holds mathematically."""
    cue_by_id = {c["id"]: c for c in cues_list}
    beat_by_id = {b["id"]: b for b in beats_timeline}
    default_lead = float(sync_doc.get("defaults", {}).get("lead", SHORT_LEAD))
    placed: list[dict] = []

    for spec in sync_doc.get("clips", []):
        mp3 = NARR_DIR / spec["file"]
        if not mp3.exists() or mp3.stat().st_size <= 200:
            continue
        clip_dur = probe_seconds(mp3)
        span_ids = spec.get("slideCues") or ([spec["slideCue"]] if spec.get("slideCue") else [])
        if span_ids:
            resolved = [cue_by_id[cid] for cid in span_ids if cid in cue_by_id]
            span_appear = min(c["appear"] for c in resolved)
            span_disappear = max(c["disappear"] for c in resolved)
        else:
            b = beat_by_id[spec["beat"]]
            span_appear, span_disappear = b["start"], b["end"]

        lead = float(spec.get("lead", default_lead))
        start = span_appear + lead

        # Enforce every after_appear / while_visible anchor using exact ElevenLabs words.json offsets
        wlist = words_by_file.get(spec["file"], [])
        for anchor in spec.get("anchors", []):
            cue = cue_by_id.get(anchor["cue"])
            if not cue:
                continue
            woff = find_word_offset(wlist, anchor)
            if woff is None:
                continue
            rule = anchor.get("rule", "while_visible")
            min_off = float(anchor.get("minOffset", 0.0))
            if rule in ("after_appear", "while_visible"):
                need_start = cue["appear"] + min_off - woff
                if need_start > start:
                    start = need_start

        # Ensure no overlap with the previous placed clip
        if placed and start < placed[-1]["end"] + 0.05:
            start = placed[-1]["end"] + 0.05

        end = start + clip_dur
        min_tail = float(spec.get("minTail", SHORT_TAIL))
        if end > span_disappear - min_tail + 0.02:
            raise RuntimeError(
                f"Sync placement overflow on {spec['id']}: end({end:.3f}) > span_disappear({span_disappear:.3f}) - tail({min_tail:.2f})"
            )

        placed.append({
            "id": spec["id"],
            "beat": spec["beat"],
            "file": spec["file"],
            "path": str(mp3),
            "start": round(start, 4),
            "end": round(end, 4),
            "duration": round(clip_dur, 4),
            "spanAppear": round(span_appear, 4),
            "spanDisappear": round(span_disappear, 4),
            "tailMargin": round(span_disappear - end, 4),
        })
    return placed


def mix_masters_from_placements(silent_mp4: Path, placed_clips: list[dict], music_path: Path) -> dict:
    total_s = probe_seconds(silent_mp4)
    if total_s > SHORT_MAX_SECONDS:
        raise RuntimeError(f"Short duration {total_s:.2f} s exceeds YouTube Short cap ({SHORT_MAX_SECONDS} s)")
    n = int(round(total_s * SR))
    bed_raw = prepare_music_bed(music_path, n)
    use_mf = has_aac_mf()

    # 1. Music-only master (-14.0 LUFS, pure linear gain, untouched dynamics)
    l_bed, _ = measure_audio(bed_raw)
    music_only = linear_peak_fit(bed_raw * 10 ** ((TARGET_LUFS - l_bed) / 20), ceiling=0.891)
    music_out = OUT / "hud-desk-reader-short-music.mp4"
    report: dict = {"music": mux_audio(silent_mp4, music_only, music_out, use_mf), "lines": []}

    # 2. Narrated master — Tour v2 clean voice chain:
    #    - Voice untouched except pure linear level (no tanh, no spectral ducking, no limiter on voice)
    #    - Plain broadband sidechain ducking on music only (-13.5 dB under speech)
    #    - One final 320 kbps 48 kHz AAC encode; Telegram copy keeps that audio (bit copy)
    if not placed_clips:
        return report

    voice_stem = np.zeros((n, 2), dtype=np.float64)
    spans: list[tuple[float, float]] = []
    VOICE_CLIP_TARGET_LUFS = -19.5
    VOICE_PEAK_CEILING = 0.813  # -1.8 dBFS -> ample headroom for ducked music, zero limiting anywhere
    for pc in placed_clips:
        mp3 = Path(pc["path"])
        v = decode_audio(mp3, ch=2, hq_resample=True)
        v_lufs, _ = measure_audio(v)
        v_peak = float(np.max(np.abs(v)))
        want_gain = 10 ** ((VOICE_CLIP_TARGET_LUFS - v_lufs) / 20.0)
        max_linear_gain = (VOICE_PEAK_CEILING / v_peak) if v_peak > 0 else 1.0
        gain = min(want_gain, max_linear_gain)
        v = v * gain

        v_start = float(pc["start"])
        v_end = v_start + len(v) / SR
        s_idx = int(round(v_start * SR))
        e_idx = min(n, s_idx + len(v))
        if e_idx > s_idx:
            voice_stem[s_idx:e_idx] += v[:e_idx - s_idx]
            spans.append((v_start, v_end))
        report["lines"].append({
            "id": pc["id"],
            "file": pc["file"],
            "beat": pc["beat"],
            "speech_start": round(v_start, 3),
            "speech_end": round(v_end, 3),
            "span_appear": round(pc["spanAppear"], 3),
            "span_disappear": round(pc["spanDisappear"], 3),
            "tail_margin": round(pc["tailMargin"], 3),
            "linear_gain_db": round(20.0 * math.log10(gain), 2),
        })

    if not spans:
        return report

    # Plain broadband sidechain ducking on music bed only (-21.5 LUFS in pauses, -13.5 dB under speech)
    bed_narr = bed_raw * 10 ** ((-21.5 - l_bed) / 20.0)
    env = build_voice_envelope(n, spans)
    bed_ducked = plain_sidechain_duck(bed_narr, env, duck_db=-13.5)
    narr_mix = linear_peak_fit(voice_stem + bed_ducked, ceiling=0.891)

    narr_out = OUT / "hud-desk-reader-short-narrated.mp4"
    report["narrated"] = mux_audio(silent_mp4, narr_mix, narr_out, use_mf)

    # Telegram copy keeping the exact 320 kbps 48 kHz AAC audio track untouched (bit copy: -c:a copy)
    tg_out = OUT / "hud-desk-reader-short-narrated-tg.mp4"
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-i", str(narr_out),
         "-c:v", "libx264", "-crf", "26", "-preset", "medium", "-pix_fmt", "yuv420p",
         "-c:a", "copy", "-movflags", "+faststart", str(tg_out)],
        check=True,
    )
    report["telegram_preview"] = {
        "file": tg_out.name,
        "bytes": tg_out.stat().st_size,
        "audio": "bit-copy (-c:a copy from narrated master)",
    }
    log(f"telegram preview {tg_out.name}: {tg_out.stat().st_size / 1e6:.2f} MB (-c:a copy)")
    return report


def run_sync_check_gate(cues_path: Path, eyes_id: str | None = None) -> None:
    """Runs scripts/video-sync-check.mjs and refuses delivery (raises RuntimeError) on any violation."""
    cmd = ["node", str(SYNC_CHECK_SCRIPT), "--cues", str(cues_path), "--sync", str(SYNC_MAP_PATH)]
    words_path = NARR_DIR / "words.json"
    if words_path.exists():
        cmd += ["--words", str(words_path)]
    if eyes_id:
        cmd += ["--eyes", eyes_id]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.stdout:
        print(res.stdout, end="", flush=True)
    if res.stderr:
        print(res.stderr, file=sys.stderr, end="", flush=True)
    if res.returncode != 0:
        raise RuntimeError(f"Delivery refused: video-sync-check.mjs failed with exit code {res.returncode}")


# ---- Phase A style frames, full render, and contact sheet ----------------------------------------------------------
def draw_safe_guides(img: Image.Image) -> Image.Image:
    out = img.copy().convert("RGBA")
    d = ImageDraw.Draw(out)
    # Top 12% (0..230), Bottom 20% (1536..1920), Right 12% (950..1080)
    d.rectangle([0, 0, W, 230], fill=(255, 67, 61, 45))
    d.rectangle([0, 1536, W, H], fill=(255, 67, 61, 45))
    d.rectangle([950, 230, W, 1536], fill=(255, 67, 61, 45))
    d.line([(0, 230), (W, 230)], fill=(255, 67, 61, 200), width=2)
    d.line([(0, 1536), (W, 1536)], fill=(255, 67, 61, 200), width=2)
    d.line([(950, 0), (950, H)], fill=(255, 67, 61, 200), width=2)
    return out.convert("RGB")


def render_phase_a(renderer: ShortRenderer, beats: list[dict]) -> None:
    # Validate layout across every cue of every beat before saving Phase A frames
    for idx, beat in enumerate(beats, start=1):
        for c in beat.get("cues", []):
            renderer.render_frame(beat, c["at"] + 0.35, idx)
    log("all S1-S8 cues passed layout & anti-overlap assertions")

    phase_dir = OUT / "phase-a"
    phase_dir.mkdir(parents=True, exist_ok=True)
    picks = [
        ("S1", 2.40, "phase-a-S1-hook.png"),
        ("S5", 5.20, "phase-a-S5-book-quotes.png"),
        ("S6", 5.20, "phase-a-S6-fed-numbers.png"),
    ]
    by_id = {b["id"]: (idx + 1, b) for idx, b in enumerate(beats)}
    triptych = []
    for bid, t_sample, fname in picks:
        idx, beat = by_id[bid]
        frame = renderer.render_frame(beat, t_sample, idx)
        im = Image.fromarray(frame)
        im.save(phase_dir / fname)
        draw_safe_guides(im).save(phase_dir / fname.replace(".png", "-safe-guides.png"))
        triptych.append((bid, im))
        log(f"wrote {phase_dir / fname}")

    # Side-by-side board for quick visual review
    tw, th, pad = 540, 960, 16
    board = Image.new("RGB", (3 * tw + 4 * pad, th + 2 * pad), TA_GROUND)
    for i, (_, im) in enumerate(triptych):
        board.paste(im.resize((tw, th), Image.Resampling.LANCZOS), (pad + i * (tw + pad), pad))
    board.save(phase_dir / "phase-a-triptych.png")
    log(f"wrote {phase_dir / 'phase-a-triptych.png'}")


def build_contact_sheet(beats: list[dict]) -> Path:
    tw, th, pad, cols = 360, 640, 14, 4
    rows = math.ceil(len(beats) / cols)
    sheet = Image.new("RGB", (cols * (tw + pad) + pad, rows * (th + 38) + pad), TA_GROUND)
    draw = ImageDraw.Draw(sheet)
    lbl_font = load_font(BOLD_FONTS, 24)
    for i, beat in enumerate(beats):
        p = CONTACT_DIR / f"short-{beat['id']}.png"
        if not p.exists():
            continue
        im = Image.open(p).resize((tw, th), Image.Resampling.LANCZOS)
        x, y = pad + (i % cols) * (tw + pad), pad + (i // cols) * (th + 38)
        sheet.paste(im, (x, y))
        draw.text((x + 4, y + th + 6), f"{beat['id']} · {beat['chapter']}", font=lbl_font, fill=TA_ACCENT)
    dst = OUT / "hud-desk-reader-short-contact-sheet.png"
    sheet.save(dst)
    log(f"saved {dst} ({len(beats)} tiles, 9:16)")
    return dst


def render_full_short(
    renderer: ShortRenderer,
    beats: list[dict],
    use_narration: bool,
    music_path: Path,
    only_ids: set[str] | None = None,
) -> None:
    SCENES_DIR.mkdir(parents=True, exist_ok=True)
    CONTACT_DIR.mkdir(parents=True, exist_ok=True)
    sync_doc = json.loads(SYNC_MAP_PATH.read_text(encoding="utf-8"))
    words_by_file = load_words_timings() if use_narration else {}

    # Pre-check if any beat must be lengthened (in 16-frame blocks) to hold its narration clips + tails
    clips_by_beat: dict[str, list[dict]] = {}
    for cspec in sync_doc.get("clips", []):
        clips_by_beat.setdefault(cspec["beat"], []).append(cspec)

    items: list[dict] = []
    beats_timeline: list[dict] = []
    recorded_cues: list[dict] = []
    all_srt: list[tuple[float, float, str]] = []
    abs_frame = 0

    for idx, beat in enumerate(beats, start=1):
        sid = beat["id"]
        need = beat["target"]
        if use_narration:
            for cspec in clips_by_beat.get(sid, []):
                mp3 = NARR_DIR / cspec["file"]
                if not mp3.exists():
                    continue
                cdur = probe_seconds(mp3)
                # Earliest local cue start for this clip's slideCue(s)
                cues_b = beat.get("cues") or []
                c_at = {c["id"]: float(c["at"]) for c in cues_b if "id" in c}
                s_ids = cspec.get("slideCues") or ([cspec["slideCue"]] if cspec.get("slideCue") else [])
                local_appear = min((c_at.get(i, 0.0) for i in s_ids), default=0.0)
                local_lead = float(cspec.get("lead", sync_doc.get("defaults", {}).get("lead", SHORT_LEAD)))
                local_tail = float(cspec.get("minTail", SHORT_TAIL))
                need = max(need, local_appear + local_lead + cdur + local_tail)

        seconds = frames_for(need) / FPS
        total_frames = round(seconds * FPS)
        beat_start_frame = abs_frame
        beat_start_s = beat_start_frame / FPS

        stem = f"{sid}-{beat['slug']}"
        clip_path = SCENES_DIR / f"{stem}.mp4"
        if beat.get("caption"):
            write_srt(SCENES_DIR / f"{stem}.srt", [(0.0, seconds, beat["caption"])])
            all_srt.append((beat_start_s, beat_start_s + seconds, beat["caption"]))

        # Record exact frame spans for every visual cue (always computed from the beat timeline)
        cue_spans: dict[str, dict] = {}
        cue_order: list[str] = []
        for fi in range(total_frames):
            t = fi / FPS
            cue_id, cue_kind, cue_label = renderer.active_cue_meta(beat, t)
            cur_abs = beat_start_frame + fi
            if cue_id not in cue_spans:
                cue_order.append(cue_id)
                cue_spans[cue_id] = {
                    "id": cue_id,
                    "beat": sid,
                    "kind": cue_kind,
                    "label": cue_label,
                    "appearFrame": cur_abs,
                    "disappearFrame": cur_abs + 1,
                }
            else:
                cue_spans[cue_id]["disappearFrame"] = cur_abs + 1

        should_render = (only_ids is None) or (sid in only_ids) or (not clip_path.exists())
        if should_render:
            enc = start_encoder(clip_path, seconds, crf=12)
            contact_i = int(total_frames * (0.80 if sid in ("S5", "S6") else 0.65))
            contact = None
            for fi in range(total_frames):
                t = fi / FPS
                frame = renderer.render_frame(beat, t, idx)
                if fi == contact_i:
                    contact = frame.copy()
                enc.stdin.write(frame.tobytes())
            enc.stdin.close()
            if enc.wait() != 0:
                raise RuntimeError(f"ffmpeg failed on {stem}")
            if contact is not None:
                Image.fromarray(contact).save(CONTACT_DIR / f"short-{sid}.png")
            log(f"rendered {stem}.mp4 {seconds:.2f} s ({total_frames} f, cues={cue_order})")
        else:
            log(f"reused {stem}.mp4 {seconds:.2f} s ({total_frames} f, cues={cue_order})")

        for cid in cue_order:
            sp = cue_spans[cid]
            recorded_cues.append({
                "id": sp["id"],
                "beat": sp["beat"],
                "kind": sp["kind"],
                "label": sp["label"],
                "appear": round(sp["appearFrame"] / FPS, 4),
                "disappear": round(sp["disappearFrame"] / FPS, 4),
                "appearFrame": sp["appearFrame"],
                "disappearFrame": sp["disappearFrame"],
            })

        beats_timeline.append({
            "id": sid,
            "start": round(beat_start_frame / FPS, 4),
            "end": round((beat_start_frame + total_frames) / FPS, 4),
            "startFrame": beat_start_frame,
            "endFrame": beat_start_frame + total_frames,
        })
        items.append({"id": sid, "stem": stem, "seconds": round(seconds, 6)})
        abs_frame += total_frames

    # Write combined SRT and concat order
    write_srt(OUT / "hud-desk-reader-short.srt", all_srt)
    order_lines = ["# Clips in play order (ffmpeg concat list)."] + [f"file '{it['stem']}.mp4'" for it in items]
    order_file = SCENES_DIR / "order.txt"
    order_file.write_text("\n".join(order_lines) + "\n", encoding="utf-8")

    silent_mp4 = OUT / "hud-desk-reader-short-silent.mp4"
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(order_file),
         "-c:v", "copy", "-c:a", "copy", "-movflags", "+faststart", str(silent_mp4)],
        check=True,
    )
    dur = probe_seconds(silent_mp4)
    log(f"joined {silent_mp4.name}: {dur:.2f} s ({abs_frame} frames)")
    if dur > SHORT_MAX_SECONDS:
        raise RuntimeError(f"Short duration {dur:.2f} s exceeds YouTube Short cap ({SHORT_MAX_SECONDS} s)")

    # Solve exact narration placements from the ACTUAL rendered cues + sync map + words.json
    placed_clips = (
        solve_clip_placements(beats, recorded_cues, beats_timeline, sync_doc, words_by_file)
        if use_narration else []
    )

    # Emit cues.json from the rendered timeline (never from a plan estimate)
    cues_doc = {
        "fps": FPS,
        "totalFrames": abs_frame,
        "duration": round(dur, 4),
        "video": "hud-desk-reader-short-narrated.mp4" if use_narration else "hud-desk-reader-short-music.mp4",
        "beats": beats_timeline,
        "cues": recorded_cues,
        "clips": [
            {
                "id": p["id"],
                "file": p["file"],
                "beat": p["beat"],
                "start": p["start"],
                "end": p["end"],
                "duration": p["duration"],
            }
            for p in placed_clips
        ],
    }
    cues_path = OUT / "cues.json"
    cues_path.write_text(json.dumps(cues_doc, indent=2), encoding="utf-8")
    log(f"wrote {cues_path} ({len(recorded_cues)} visual cues, {len(placed_clips)} placed clips)")

    # Refuse to deliver if sync check fails!
    if use_narration:
        run_sync_check_gate(cues_path)

    build_contact_sheet(beats)
    build_highlight_check_board(beats)
    (OUT / "clips-meta.json").write_text(json.dumps(items, indent=2), encoding="utf-8")
    audio_report = mix_masters_from_placements(silent_mp4, placed_clips, music_path)
    report = {
        "resolution": f"{W}x{H}",
        "fps": FPS,
        "duration_seconds": round(dur, 3),
        "palette": "bloomberg-terminal (Terminal Amber)",
        "glasses_treatment": "B-Normal (smooth Lanczos upscale, zero blur, zero bloom, peak <= 0.92, true black, screen blend)",
        "cues_file": str(cues_path),
        "clips": items,
        "audio": audio_report,
    }
    (OUT / "master-report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    log(f"wrote {OUT / 'master-report.json'}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Compose HUD Desk Reader 9:16 Short")
    parser.add_argument("--phase-a", action="store_true", help="Render 3 Phase A style frames (S1, S5, S6)")
    parser.add_argument("--music-only", action="store_true", help="Render S1-S8, contact sheet, and music-only master")
    parser.add_argument("--narrated", action="store_true", help="Render S1-S8 with sync-solved narration + check gate")
    parser.add_argument("--mix-only", action="store_true", help="Re-solve & re-mix masters from existing silent cut + cues.json")
    parser.add_argument("--only", type=str, default="", help="Comma-separated beat IDs to re-render (reuse existing clips for others)")
    parser.add_argument("--verify-eyes", type=str, default="", help="Run sync check gate against an Eyes index ID")
    parser.add_argument("--check-highlights", action="store_true", help="Validate all G2 highlight boxes and save highlight-check.png")
    args = parser.parse_args()

    OUT.mkdir(parents=True, exist_ok=True)
    if args.verify_eyes:
        run_sync_check_gate(OUT / "cues.json", eyes_id=args.verify_eyes)
        return

    cap_dir = find_reader_captures()
    beats = build_short_beats(cap_dir)
    resolve_and_validate_beats(beats)
    if args.check_highlights:
        build_highlight_check_board(beats)
        return

    bg_path = find_asset_file("background/conference-room-level.mp4")
    music_path = find_asset_file("music/orvien-electronic-corporate-612068.mp3")

    if args.mix_only:
        silent_mp4 = OUT / "hud-desk-reader-short-silent.mp4"
        cues_path = OUT / "cues.json"
        cues_doc = json.loads(cues_path.read_text(encoding="utf-8"))
        sync_doc = json.loads(SYNC_MAP_PATH.read_text(encoding="utf-8"))
        words_by_file = load_words_timings()
        placed = solve_clip_placements(beats, cues_doc["cues"], cues_doc["beats"], sync_doc, words_by_file)
        cues_doc["clips"] = [
            {"id": p["id"], "file": p["file"], "beat": p["beat"], "start": p["start"], "end": p["end"], "duration": p["duration"]}
            for p in placed
        ]
        cues_path.write_text(json.dumps(cues_doc, indent=2), encoding="utf-8")
        run_sync_check_gate(cues_path)
        audio_report = mix_masters_from_placements(silent_mp4, placed, music_path)
        rep_path = OUT / "master-report.json"
        rep = json.loads(rep_path.read_text(encoding="utf-8")) if rep_path.exists() else {}
        rep["audio"] = audio_report
        rep_path.write_text(json.dumps(rep, indent=2), encoding="utf-8")
        return

    only_ids = {s.strip() for s in args.only.split(",") if s.strip()} if args.only else None
    renderer = ShortRenderer(bg_path)
    if args.phase_a:
        render_phase_a(renderer, beats)
    elif args.narrated:
        render_full_short(renderer, beats, use_narration=True, music_path=music_path, only_ids=only_ids)
    else:
        render_full_short(renderer, beats, use_narration=False, music_path=music_path, only_ids=only_ids)


if __name__ == "__main__":
    main()
