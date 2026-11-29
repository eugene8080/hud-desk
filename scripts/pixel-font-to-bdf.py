"""Rasterise a pixel font (TTF/OTF drawn on a pixel grid, or an OTB bitmap strike) to a BDF at its
native pixel size, for the font ladder review page (scripts/font-ladder.mjs reads BDF only). Run by
hand; nothing from the font package is executed.

    python -I scripts/pixel-font-to-bdf.py FONT PPEM OUT.bdf [--first 0x20 --last 0x7e] [--cell N] [--thin]

Each glyph is drawn by FreeType in monochrome mode (Pillow fontmode "1": hinted, no anti-aliasing),
the way scripts/build-fine-fonts.py draws Departure Mono. A pixel font only stays crisp at a whole
multiple of its grid, so the script refuses a size whose advances are not whole pixels and reports
the font's own grid (em / the largest step all outline coordinates share) next to the size asked for.
Proportional fonts are expected: every glyph keeps its own advance (DWIDTH) and ink box (BBX).

--cell N (2026-11-29, Roboto Mono from Eugene's Garmin watch faces): a monospace outline font that is
not drawn on a pixel grid. Its advance at PPEM may be fractional (Roboto Mono at 14 px: 8.4), so
every glyph is given the advance N instead, each drawn by FreeType's hinting from its own pen
position. Glyphs whose advance is not the font's single advance are refused.

--thin (2026-11-29, IBM Plex Mono, the Garmin grid face's typeface; Eugene wants single-pixel
fonts): FreeType's monochrome hinting draws most of Plex Mono's stems 1 px wide at 13-14 px but
I, l, f, T, k and a few others 2 px. With --thin, a vertical stem drawn exactly 2 px wide on 3 or
more consecutive rows keeps one column: the one the anti-aliased rendering of the same glyph
covers more. Nothing else changes. (The result is a modified version under the OFL, so a font with
a Reserved Font Name must not keep that name: the app calls this one Blex, not Plex.)
"""
from __future__ import annotations

import argparse
import sys
from functools import reduce
from math import gcd
from pathlib import Path


def grid_size(font_path: Path) -> int | None:
    """Em size in pixels at which one outline step is one pixel; None for bitmap-only fonts."""
    from fontTools.pens.recordingPen import RecordingPen
    from fontTools.ttLib import TTFont
    font = TTFont(str(font_path))
    if "glyf" not in font and "CFF " not in font:
        return None
    cmap, glyphs = font.getBestCmap(), font.getGlyphSet()
    values = []
    for code in range(0x21, 0x7F):
        if code in cmap:
            values.append(font["hmtx"][cmap[code]][0])
            pen = RecordingPen()
            glyphs[cmap[code]].draw(pen)
            # Variable fonts' pens record component names (strings) too: keep coordinates only.
            values += [abs(round(v)) for _, pts in pen.value for pt in pts if isinstance(pt, tuple)
                       for v in pt if isinstance(v, (int, float))]
    unit = reduce(gcd, [v for v in values if v], 0)
    upm = font["head"].unitsPerEm
    return upm // unit if unit and upm % unit == 0 else None


def thin_stems(mono, coverage, min_rows: int = 3):
    """Vertical stems drawn exactly 2 px wide (the same 2 lit columns on >= min_rows consecutive
    rows) keep one column: the one with more anti-aliased coverage over those rows."""
    w, h = mono.size
    px, cov = mono.load(), coverage.load()
    pairs: dict[int, list[int]] = {}  # left column of a 2 px run -> rows it appears on
    for y in range(h):
        x = 0
        while x < w:
            if not px[x, y]:
                x += 1
                continue
            start = x
            while x < w and px[x, y]:
                x += 1
            if x - start == 2:
                pairs.setdefault(start, []).append(y)
    out = mono.copy()
    o = out.load()
    for c, ys in pairs.items():
        group = [ys[0]]
        for y in ys[1:] + [None]:
            if y is not None and y == group[-1] + 1:
                group.append(y)
                continue
            if len(group) >= min_rows:
                left = sum(cov[c, yy] for yy in group)
                right = sum(cov[c + 1, yy] for yy in group)
                drop = c + 1 if left >= right else c
                for yy in group:
                    o[drop, yy] = 0
            if y is not None:
                group = [y]
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("font", type=Path)
    ap.add_argument("ppem", type=int)
    ap.add_argument("out", type=Path)
    ap.add_argument("--first", type=lambda v: int(v, 0), default=0x20)
    ap.add_argument("--last", type=lambda v: int(v, 0), default=0x7E)
    ap.add_argument("--cell", type=int, help="fixed advance in pixels for a monospace outline font")
    ap.add_argument("--thin", action="store_true", help="draw 2 px vertical stems 1 px wide")
    args = ap.parse_args()
    from fontTools.ttLib import TTFont
    from PIL import Image, ImageDraw, ImageFont

    covered = set(TTFont(str(args.font)).getBestCmap())
    font = ImageFont.truetype(str(args.font), args.ppem)
    ascent, descent = font.getmetrics()
    pad = args.ppem  # room for ink outside the advance (negative side bearings, descenders)
    records: list[str] = []
    fractional = []
    if args.cell:
        # A monospace font: every glyph has one advance in design units (hinting rounds it to 8 or
        # 9 px per glyph at 14 px, so the check is on the font's hmtx, not on the drawn lengths).
        tt = TTFont(str(args.font))
        cmap, hmtx = tt.getBestCmap(), tt["hmtx"]
        units = {hmtx[cmap[c]][0] for c in range(max(args.first, 0x21), min(args.last, 0x7E) + 1) if c in cmap}
        if len(units) != 1:
            sys.exit(f"--cell: {args.font.name} is not monospaced (advances {sorted(units)} units)")
    for code in range(args.first, args.last + 1):
        if code not in covered:
            continue
        ch = chr(code)
        length = font.getlength(ch)
        if args.cell:
            length = args.cell
        advance = round(length)
        if abs(length - advance) > 1e-6:
            fractional.append(f"{ch!r} {length}")
            continue
        img = Image.new("1", (advance + 2 * pad, ascent + descent + 2 * pad), 0)
        draw = ImageDraw.Draw(img)
        draw.fontmode = "1"
        draw.text((pad, pad), ch, font=font, fill=1)  # anchor 'la': top of the ascent at y = pad
        if args.thin:
            coverage = Image.new("L", img.size, 0)
            smooth = ImageDraw.Draw(coverage)
            smooth.fontmode = "L"
            smooth.text((pad, pad), ch, font=font, fill=255)
            img = thin_stems(img, coverage)
        box = img.getbbox()
        if box is None:
            w = h = xoff = 0
            yoff = 0
            rows: list[str] = []
        else:
            x0, y0, x1, y1 = box
            w, h = x1 - x0, y1 - y0
            baseline = pad + ascent
            xoff, yoff = x0 - pad, baseline - y1  # BDF: offsets of the ink box from the origin
            nbytes = (w + 7) // 8
            rows = []
            for y in range(y0, y1):
                bits = 0
                for x in range(x0, x1):
                    if img.getpixel((x, y)):
                        bits |= 1 << (nbytes * 8 - 1 - (x - x0))
                rows.append(f"{bits:0{nbytes * 2}X}")
        records.append("\n".join([f"STARTCHAR U+{code:04X}", f"ENCODING {code}", f"SWIDTH {advance * 1000 // args.ppem} 0",
                                  f"DWIDTH {advance} 0", f"BBX {w} {h} {xoff} {yoff}", "BITMAP", *rows, "ENDCHAR"]))
    if fractional:
        sys.exit(f"{args.font.name} at {args.ppem} px is not on its pixel grid (fractional advances: "
                 f"{', '.join(fractional[:5])}); its grid is {grid_size(args.font)} px")
    name = args.font.stem
    args.out.write_text("\n".join([
        "STARTFONT 2.1", f"FONT -{name}-{args.ppem}px", f"SIZE {args.ppem} 75 75",
        f"FONTBOUNDINGBOX {args.ppem * 2} {ascent + descent} 0 {-descent}",
        f"COMMENT Rasterised by scripts/pixel-font-to-bdf.py from {args.font.name} at {args.ppem} px (FreeType mono)",
        "STARTPROPERTIES 2", f"FONT_ASCENT {ascent}", f"FONT_DESCENT {descent}", "ENDPROPERTIES",
        f"CHARS {len(records)}", *records, "ENDFONT", ""]), encoding="ascii")
    print(f"{args.out}: {len(records)} glyphs, ascent {ascent}, descent {descent}, grid {grid_size(args.font)} px")


if __name__ == "__main__":
    main()
