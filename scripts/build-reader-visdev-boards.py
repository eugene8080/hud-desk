"""Assemble 3 studio-grade Vis Dev presentation boards (A: Neon Magenta, B: Terminal Amber, C: Tokyo Night)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
VISDEV = ROOT / ".local" / "video" / "reader" / "visdev"
FRAMES = VISDEV / "frames"
FONTS = VISDEV / "fonts"


def load_font(name: str, size: int) -> ImageFont.FreeTypeFont:
    p = FONTS / name
    if p.exists():
        return ImageFont.truetype(str(p), size)
    return ImageFont.load_default()


DIRECTIONS = [
    {
        "id": "a",
        "code": "A",
        "name": "Neon Magenta",
        "tagline": "HUD Desk phone app Neon Magenta theme (app/src/design/tokens.mjs) — deep violet ground, magenta pills & cyan accents.",
        "bg": (10, 2, 24),
        "header_bg": (20, 9, 40),
        "header_fg": (241, 233, 255),
        "header_muted": (154, 134, 194),
        "header_accent": (254, 80, 123),
        "swatches": [
            ("#0D0221", "Ground"),
            ("#1D1231", "Surface"),
            ("#F1E9FF", "Text"),
            ("#FE507B", "Accent"),
            ("#05D9E8", "Secondary"),
        ],
        "fonts_note": "Space Grotesk (SIL OFL 1.1) + HD Mono (phone app font, SIL OFL 1.1)",
        "motion_note": "Snap-in phone cards (power4.out 0.22s), vibrant pill locks, punchy cuts + click SFX.",
        "g2_note": "Real Even Realities G2 frames stay green ONLY inside the phone 'On your glasses' card.",
    },
    {
        "id": "b",
        "code": "B",
        "name": "Terminal Amber",
        "tagline": "HUD Desk phone app Terminal Amber theme (app/src/design/tokens.mjs) — pure black ground, amber pills & cobalt tags.",
        "bg": (10, 9, 8),
        "header_bg": (16, 15, 14),
        "header_fg": (255, 255, 255),
        "header_muted": (217, 162, 74),
        "header_accent": (255, 160, 40),
        "swatches": [
            ("#000000", "Ground"),
            ("#121212", "Surface"),
            ("#FFFFFF", "Text"),
            ("#FFA028", "Accent"),
            ("#4D94FF", "Secondary"),
        ],
        "fonts_note": "HD Mono (phone app font, SIL OFL 1.1) + IBM Plex Sans & Space Grotesk (SIL OFL 1.1)",
        "motion_note": "Tactile phone-card snaps (power3.out 0.20s), amber pill presses, figure locks + click SFX.",
        "g2_note": "Real Even Realities G2 frames stay green ONLY inside the phone 'On your glasses' card.",
    },
    {
        "id": "c",
        "code": "C",
        "name": "Tokyo Night",
        "tagline": "HUD Desk phone app Tokyo Night theme (app/src/design/tokens.mjs) — calm indigo-slate cards, warm peach & blue accents.",
        "bg": (18, 19, 28),
        "header_bg": (28, 29, 41),
        "header_fg": (192, 202, 245),
        "header_muted": (148, 155, 197),
        "header_accent": (255, 158, 100),
        "swatches": [
            ("#1A1B26", "Ground"),
            ("#262734", "Surface"),
            ("#C0CAF5", "Text"),
            ("#FF9E64", "Accent"),
            ("#7AA2F7", "Secondary"),
        ],
        "fonts_note": "IBM Plex Sans (SIL OFL 1.1) + HD Mono (phone app font, SIL OFL 1.1)",
        "motion_note": "Calmer gliding phone cards (expo.out 0.30s), soft elevation lifts, clean pill transitions.",
        "g2_note": "Real Even Realities G2 frames stay green ONLY inside the phone 'On your glasses' card.",
    },
]

BEAT_LABELS = [
    "01 · HOOK BEAT (NEWSPAPERS, BOOKS & PDFs)",
    "02 · AI ANSWER CARD (ADAM SMITH, 1776)",
    "03 · FED INFLATION NUMBERS (JULY 2026 MPR)",
]


def hex_to_rgb(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


def build_board(d: dict) -> Path:
    W, H = 2040, 1520
    HEADER_H = 330
    PAD = 42
    GAP = 36
    FRAME_W = (W - 2 * PAD - 2 * GAP) // 3  # 628
    FRAME_H = int(round(FRAME_W * 1920 / 1080))  # 1116

    canvas = Image.new("RGB", (W, H), d["bg"])
    draw = ImageDraw.Draw(canvas)

    # Header band
    draw.rectangle([0, 0, W, HEADER_H], fill=d["header_bg"])
    draw.rectangle([0, HEADER_H - 4, W, HEADER_H], fill=d["header_accent"])

    f_title = load_font("SpaceGrotesk.ttf", 50)
    f_tag = load_font("IBMPlexSans-Regular.ttf", 23)
    f_mono_b = load_font("IBMPlexMono.ttf", 19)
    f_mono_s = load_font("IBMPlexMono.ttf", 16)
    f_badge = load_font("SpaceGrotesk.ttf", 44)

    # Direction badge
    bx, by, bw, bh = PAD, 26, 70, 70
    draw.rounded_rectangle([bx, by, bx + bw, by + bh], radius=12, fill=d["header_accent"])
    draw.text((bx + 20, by + 10), d["code"], font=f_badge, fill=(8, 8, 8))

    draw.text((bx + bw + 20, 22), f"{d['code']}: {d['name']}", font=f_title, fill=d["header_fg"])
    draw.text((bx + bw + 22, 82), d["tagline"], font=f_tag, fill=d["header_muted"])

    # Swatches row on bottom-right (dedicated 760px zone — zero overlap with left specs!)
    sw_w = 140
    sw_gap = 14
    sw_total = len(d["swatches"]) * sw_w + (len(d["swatches"]) - 1) * sw_gap
    sx = W - PAD - sw_total
    sy = 148
    for hex_c, label in d["swatches"]:
        rgb = hex_to_rgb(hex_c)
        draw.rounded_rectangle([sx, sy, sx + sw_w, sy + 56], radius=8, fill=rgb, outline=(100, 106, 124), width=2)
        draw.text((sx + 2, sy + 64), hex_c, font=f_mono_b, fill=d["header_fg"])
        draw.text((sx + 2, sy + 90), label, font=f_mono_s, fill=d["header_muted"])
        sx += sw_w + sw_gap

    # Specs on bottom-left of header (strictly <= 1140px wide)
    draw.text((PAD, 144), f"TYPE:    {d['fonts_note']}", font=f_mono_b, fill=d["header_fg"])
    draw.text((PAD, 182), f"MOTION:  {d['motion_note']}", font=f_mono_b, fill=d["header_muted"])
    draw.text((PAD, 220), f"G2 RULE: {d['g2_note']}", font=f_mono_b, fill=d["header_accent"])
    draw.text(
        (PAD, 266),
        "FORMAT: 1080x1920 Portrait Short (<=58s)  |  Exact phone app theme hexes  |  Cap height >=40px",
        font=f_mono_s,
        fill=d["header_muted"],
    )

    # Mount 3 rendered style frames
    top_y = HEADER_H + 54
    for i in range(3):
        fp = FRAMES / f"{d['id']}-{i + 1}.png"
        if not fp.exists():
            raise FileNotFoundError(f"Missing rendered style frame: {fp}")
        img = Image.open(fp).convert("RGB").resize((FRAME_W, FRAME_H), Image.Resampling.LANCZOS)
        fx = PAD + i * (FRAME_W + GAP)
        draw.text((fx, HEADER_H + 18), BEAT_LABELS[i], font=f_mono_b, fill=(225, 228, 232))
        draw.rectangle([fx - 2, top_y - 2, fx + FRAME_W + 2, top_y + FRAME_H + 2], outline=(90, 96, 106), width=2)
        canvas.paste(img, (fx, top_y))

    out = VISDEV / f"board-{d['id']}.png"
    canvas.save(out, optimize=True)
    print(f"[visdev] saved {out} ({W}x{H})")
    return out


if __name__ == "__main__":
    for d in DIRECTIONS:
        build_board(d)
