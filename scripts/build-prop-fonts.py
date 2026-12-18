"""Build the proportional reader fonts' glyph tables (run by hand).

Eugene, 2026-11-29. Beta 1.0.104 put the font ladder page's 15 proportional fonts on trial; then:
"keep galmuri14, helvetica 17, cronyx17. remove the rest of the new ones. I only want thin, single
pixel thick fonts. are there more options single pixel thick?" and "are there any fonts from my
Garmin watch faces ... we can use? I liked those fonts." This builds the three he kept and the
thin (1 px stems and bars) candidates found for that question, all within native (capitals <= 16,
average advance <= native's 8.26 px on the review page's text, line <= 27): see the survey notes in
CLAUDE.md, 2026-11-29 beta 1.0.105.

    python -I scripts/build-prop-fonts.py --dl .local/font-ladder/dl --extra .local/fonts-prop --dogica .local/font-src/dogica --garmin D:/dev/claude-usage-widget

Inputs (read as data; nothing from them is run):
  --dl     the font ladder research downloads: prop/font-adobe-100dpi-1.0.4 and
           prop/font-cronyx-cyrillic-1.0.4 (www.x.org/releases/individual/font/), prop/galmuri
           (Galmuri v2.40.4), prop/ark-pixel-16px (Ark Pixel 16px proportional latin BDF),
           prop/wine (LICENSE, COPYING.LIB) (Sony 8x16 removed 2026-12-18)
  --extra  BDFs drawn by scripts/pixel-font-to-bdf.py:
             MSSansSerif-20.bdf  from Wine's ms_sans_serif.ttf at 20 px (its bitmap strike):
                 python -I scripts/pixel-font-to-bdf.py <dl>/prop/wine/ms_sans_serif.ttf 20 MSSansSerif-20.bdf --last 0x2122
             RobotoMono-14.bdf   from the Garmin faces' Roboto Mono at 14 px in an 8 px cell, at its
                                 ExtraLight weight (200) with 2 px stems drawn 1 px (1.0.109, Eugene:
                                 'roboto mono is not adhering to single pixel thickness'):
                 python -I scripts/pixel-font-to-bdf.py <garmin>/garmin/faces/grid/tools/RobotoMono-VariableFont_wght.ttf 14 RobotoMono-14.bdf --last 0x2122 --cell 8 --weight 200 --thin
             BlexMono-14.bdf     IBM Plex Mono (Eugene, 2026-11-29: 'what happened to IBM Plex mono, can
                                 you add it?'; the Garmin grid face's typeface) at 14 px in an 8 px cell.
                                 Since 1.0.110 ('The IBM Plex copy has non-single pixel thickness') from
                                 IBM's variable font, 2 px stems drawn 1 px: plex-mono-variable.zip,
                                 1,231,040 B, sha256 46bbde4a..., GitHub IBM/plex release
                                 @ibm/plex-mono-variable@1.0.0, unpacked to .local/font-src/. 1.0.110 drew
                                 its ExtraLight weight (200); since 1.0.112 ('blex is now missing pixels, in
                                 particular at the top and the bottom of characters') weight 250, each glyph
                                 on the rows of FreeType's anti-aliased drawing and with the stroke ends that
                                 drawing has (--restore), only the code points RANGES takes (--ranges):
                 python -I scripts/pixel-font-to-bdf.py ".local/font-src/plex-mono-variable-1.0.0/IBMPlexMonoVar-Roman.ttf" 14 BlexMono-14.bdf --ranges 0x20-0x7E,0xA0-0x17F,0x2010-0x2069,0x20A0-0x20C0,0x2122 --cell 8 --weight 250 --thin --restore
             DogiPixel-8.bdf, Dogi-8.bdf  Dogica Pixel and Dogica (Roberto Mocci, SIL OFL 1.1, dafont.com/dogica.font,
                                 package of 2026-12-18: TTF/dogicapixel.ttf and TTF/dogica.ttf, Version 001.000 and
                                 001.012) at their native 8 px, no scaling (both are drawn on an 8 px grid, 100 font
                                 units to the pixel, stems 1 px). Eugene, 2026-12-18: "Add Dogi mono (per
                                 our practice) and Dogi Pixel". The app calls them Dogi and Dogi Pixel because the OFL
                                 reserves the names Dogica and Dogica Pixel for the unmodified fonts; the BDFs are
                                 modified versions (bitmap strikes):
                 python -I scripts/pixel-font-to-bdf.py .local/font-src/dogica/TTF/dogica.ttf 8 Dogi-8.bdf --last 0x2122
                 python -I scripts/pixel-font-to-bdf.py .local/font-src/dogica/TTF/dogicapixel.ttf 8 DogiPixel-8.bdf --last 0x2122
  --dogica the unpacked dafont package (.local/font-src/dogica): dogica_license.txt (OFL text and the Dogica
           copyright line) and dogica_pixel_license.txt (the same text; Reserved Font Name Dogica Pixel)
  --garmin the claude-usage-widget repository (Roboto Mono's and IBM Plex Mono's OFL texts; the
           Plex text is the same OFL, copyright line and Reserved Font Name as the variable font's
           license.txt, whitespace aside)
Outputs:
  app/src/fonts/proportional.ts            one table per font
  app/src/fonts/PROPORTIONAL-FONT-LICENSES.txt   every package's licence text and each font's own
                                           COPYRIGHT and NOTICE lines (bundled into
                                           FONT-LICENSES.txt by app/vite.config.ts)

Glyphs are copied unchanged: each keeps its advance (DWIDTH) and ink box (BBX) as the BDF has
them, including the accents of capitals that reach above FONT_ASCENT (X11 draws those over the line
above too). The pixels outside the font's line are counted and printed; printable ASCII must have
none. Box drawing, block elements and Braille are left out on purpose: the reader draws those
geometrically, fitted to the figure width, so tables of them join up.
(1.0.104 also had Pixellari, Utopia, New Century Schoolbook 17/18, Lucida Sans and Bright, Times
18/20, Charter and Helvetica 18/20 and Cronyx 20; removed in 1.0.105.)
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
# Latin-1, Latin Extended-A, general punctuation (dashes, quotes, bullet, ellipsis), currency,
# the trade mark sign, arrows and the minus sign. Anything else falls back to the CJK table or to
# the WebView font, as in the monospace fonts.
RANGES = [(0x20, 0x7E), (0xA0, 0x17F), (0x2010, 0x2069), (0x20A0, 0x20C0), (0x2122, 0x2122),
          (0x2190, 0x21FF), (0x2212, 0x2212)]
ADOBE100 = "prop/font-adobe-100dpi/font-adobe-100dpi-1.0.4"
CRONYX = "prop/font-cronyx-cyrillic/font-cronyx-cyrillic-1.0.4"
# Table name, (root, BDF path under it), the package whose licence covers it. Smallest capitals
# first, then the narrower average: the order the app lists them in (Compare fonts reverses it).
FONTS = [
    ("DOGI_PIXEL_8", ("extra", "DogiPixel-8.bdf"), "dogica-pixel"),
    ("DOGI_8", ("extra", "Dogi-8.bdf"), "dogica"),
    ("BLEX_MONO_14", ("extra", "BlexMono-14.bdf"), "plex"),
    ("HELVETICA_14", ("dl", f"{ADOBE100}/helvR10.bdf"), ADOBE100),
    ("GALMURI_11", ("dl", "prop/galmuri/Galmuri11.bdf"), "galmuri"),
    ("ARK_PIXEL_16", ("dl", "prop/ark-pixel-16px/ark-pixel-16px-proportional-latin.bdf"), "ark"),
    ("ROBOTO_MONO_14", ("extra", "RobotoMono-14.bdf"), "roboto"),
    ("CRONYX_17", ("dl", f"{CRONYX}/crox3h.bdf"), CRONYX),
    ("MS_SANS_SERIF_20", ("extra", "MSSansSerif-20.bdf"), "wine"),
    ("HELVETICA_17", ("dl", f"{ADOBE100}/helvR12.bdf"), ADOBE100),
    ("GALMURI_14", ("dl", "prop/galmuri/Galmuri14.bdf"), "galmuri"),
]
# Licence texts of each source package: (root, path) pairs, or 'bdf-comments' for a notice that
# travels only in the BDF's COMMENT lines (Sony's).
LICENCES = {
    ADOBE100: [("dl", f"{ADOBE100}/COPYING")],
    CRONYX: [("dl", f"{CRONYX}/COPYING")],
    "galmuri": [("dl", "prop/galmuri/LICENSE.txt")],
    "ark": [("dl", "prop/ark-pixel-16px/OFL.txt")],
    "roboto": [("garmin", "garmin/faces/grid/tools/RobotoMono-OFL.txt")],
    "plex": [("garmin", "garmin/shared/tools/IBMPlexMono-OFL.txt")],
    "wine": [("dl", "prop/wine/LICENSE"), ("dl", "prop/wine/COPYING.LIB")],
    "dogica": [("dogica", "dogica_license.txt")],
    "dogica-pixel": [("dogica", "dogica_pixel_license.txt")],
}
TITLES = {
    ADOBE100: "Adobe Helvetica, X.Org font-adobe-100dpi 1.0.4 (helvR10 = Helvetica 14 px, helvR12 = 17 px)",
    CRONYX: "Cronyx Helvetica, X.Org font-cronyx-cyrillic 1.0.4",
    "galmuri": "Galmuri 2.40.4 (c) 2019-2025 Lee Minseo, SIL Open Font License 1.1",
    "ark": "Ark Pixel Font 16px proportional (latin) (c) 2021 TakWolf, SIL Open Font License 1.1",
    "roboto": "Roboto Mono (c) 2015 The Roboto Mono Project Authors, SIL Open Font License 1.1 (no Reserved "
              "Font Name); its ExtraLight weight (wght 200) drawn at 14 px in an 8 px cell by FreeType's "
              "monochrome hinting, 2 px vertical stems drawn 1 px (scripts/pixel-font-to-bdf.py --cell 8 "
              "--weight 200 --thin)",
    "plex": "Blex Mono 14: IBM Plex Mono Var 1.000 (c) 2017 IBM Corp., SIL Open Font License 1.1, its "
            "weight 250 (between ExtraLight and Light) drawn at 14 px in an 8 px cell by FreeType's monochrome "
            "hinting, each glyph put on the rows of FreeType's anti-aliased drawing with the stroke ends that "
            "drawing has, and its 2 px vertical stems drawn 1 px (scripts/pixel-font-to-bdf.py --cell 8 "
            "--weight 250 --thin --restore). This is a Modified Version under the OFL, so it does not use the "
            "Reserved Font Name \"Plex\".",
    "dogica": "Dogi: Dogica 001.012 (c) 2020 Roberto Mocci, SIL Open Font License 1.1 (dafont.com/dogica.font). "
              "Modified Version: its glyphs drawn at the native 8 px by FreeType's monochrome hinting into bitmaps "
              "(scripts/pixel-font-to-bdf.py), so it does not use the Reserved Font Name \"Dogica\".",
    "dogica-pixel": "Dogi Pixel: Dogica Pixel 001.000 (c) 2020 Roberto Mocci, SIL Open Font License 1.1 "
                    "(dafont.com/dogica.font). Modified Version: its glyphs drawn at the native 8 px by FreeType's "
                    "monochrome hinting into bitmaps (scripts/pixel-font-to-bdf.py), so it does not use the Reserved "
                    "Font Name \"Dogica Pixel\".",
    "wine": "MS Sans Serif replacement from Wine (ms_sans_serif, its 20 px bitmap strike), GNU LGPL 2.1 or "
            "later. Source: gitlab.winehq.org/wine/wine, fonts/ms_sans_serif.sfd",
}


def wanted(code: int) -> bool:
    return any(lo <= code <= hi for lo, hi in RANGES)


def unicode_of(code: int, registry: str) -> int | None:
    """The Unicode code point of a BDF ENCODING in the font's charset."""
    if registry in ("ISO10646", "ISO8859"):  # ISO 8859-1 is the first 256 code points of Unicode
        return code if registry == "ISO10646" or code < 256 else None
    if registry == "KOI8":  # Cronyx: KOI8-R; ASCII below 0x80, Cyrillic and box drawing above
        if code < 0x80:
            return code
        try:
            return ord(bytes([code]).decode("koi8_r"))
        except (ValueError, UnicodeDecodeError):
            return None
    raise SystemExit(f"unknown charset registry {registry!r}")


def prop_string(lines: list[str], key: str) -> str | None:
    for line in lines:
        if line.startswith(key + " "):
            value = line[len(key) + 1:].strip()
            return value[1:-1].strip() if value.startswith('"') and value.endswith('"') else value
    return None


def read_bdf(path: Path) -> dict:
    lines = path.read_text(encoding="utf-8" if "galmuri" in str(path).lower() else "latin-1").splitlines()
    ascent, descent = int(prop_string(lines, "FONT_ASCENT")), int(prop_string(lines, "FONT_DESCENT"))
    registry = (prop_string(lines, "CHARSET_REGISTRY") or "").upper()
    if not registry:  # Pixellari's BDF from pixel-font-to-bdf.py names no charset: its codes are Unicode
        registry = "ISO10646"
    height = ascent + descent
    glyphs: dict[int, tuple[int, int, int, int, int, list[int]]] = {}
    clipped = clipped_ascii = 0
    i = 0
    while i < len(lines):
        if not lines[i].startswith("STARTCHAR"):
            i += 1
            continue
        code = adv = bbx = None
        hex_rows: list[str] = []
        i += 1
        while not lines[i].startswith("ENDCHAR"):
            parts = lines[i].split()
            if parts[0] == "ENCODING":
                code = int(parts[1])
            elif parts[0] == "DWIDTH":
                adv = int(parts[1])
            elif parts[0] == "BBX":
                bbx = tuple(int(v) for v in parts[1:5])
            elif parts[0] == "BITMAP":
                i += 1
                while not lines[i].startswith("ENDCHAR"):
                    hex_rows.append(lines[i].strip())
                    i += 1
                break
            i += 1
        uni = unicode_of(code, registry) if code is not None and code >= 0 else None
        if uni is None or not wanted(uni) or adv is None or adv <= 0 or bbx is None:
            continue
        w, h, xo, yo = bbx
        if len(hex_rows) != h:
            raise SystemExit(f"{path.name} U+{uni:04X}: {len(hex_rows)} bitmap rows for BBX height {h}")
        # A row is the glyph's w pixels padded to whole bytes, high bit first; some fonts pad further
        # (Bitstream Charter writes 8 px rows as 16 bits, '3c00'). Drop the extra low-order bytes so
        # every row is exactly ceil(w / 8) bytes, the form the app reads.
        nbytes = (w + 7) // 8
        rows = []
        for value in hex_rows:
            extra = len(value) - 2 * nbytes
            if extra < 0 or extra % 2:
                raise SystemExit(f"{path.name} U+{uni:04X}: row {value!r} is short for a {w} px glyph")
            row = int(value, 16)
            if row & ((1 << (4 * extra)) - 1):
                raise SystemExit(f"{path.name} U+{uni:04X}: ink in the padding of row {value!r}")
            rows.append(row >> (4 * extra))
        if w > 32:
            raise SystemExit(f"{path.name} U+{uni:04X}: {w} px wide; the app's row format holds 32")
        # Rows of the line box (0 = top of the ascent) the glyph's bitmap rows land on; ink outside
        # [0, height) is counted, not removed.
        top = ascent - (yo + h)
        outside = sum(bin(rows[r]).count("1") for r in range(h) if not 0 <= top + r < height)
        clipped += outside
        if outside and uni <= 0x7E:
            clipped_ascii += outside
        if not any(rows):  # a blank glyph (space): no box, only the advance
            w = h = xo = yo = 0
            rows = []
        glyphs[uni] = (adv, w, h, xo, yo, rows)
    if clipped_ascii:
        raise SystemExit(f"{path.name}: {clipped_ascii} ASCII pixels fall outside the line")
    missing = [chr(c) for c in range(0x20, 0x7F) if c not in glyphs]
    if missing:
        raise SystemExit(f"{path.name}: no glyph for {''.join(missing)!r}")
    return {"ascent": ascent, "height": height, "glyphs": glyphs, "clipped": clipped,
            "copyright": prop_string(lines, "COPYRIGHT"), "notice": prop_string(lines, "NOTICE"),
            "font": prop_string(lines, "FONT")}


def encode(code: int, glyph: tuple[int, int, int, int, int, list[int]]) -> str:
    # 'code:advance,w,h,xoff,yoff,rows': rows as in the BDF, 2 hex digits per started 8 px
    # (the high bit of the first byte is the glyph's leftmost pixel); none for a blank glyph.
    adv, w, h, xo, yo, rows = glyph
    digits = 2 * ((w + 7) // 8)
    return f"{code:x}:{adv},{w},{h},{xo},{yo}," + "".join(f"{r:0{digits}x}" for r in rows)


HEADER = (
    "// Generated by scripts/build-prop-fonts.py. Do not edit by hand.\n"
    "// Proportional pixel fonts for the small-text reader, glyphs unchanged from their BDFs.\n"
    "// Notices and licences: fonts/PROPORTIONAL-FONT-LICENSES.txt (Adobe/DEC X11, Cronyx;\n"
    "// Galmuri, Ark Pixel, Dogica and Roboto Mono under the SIL Open Font License 1.1; Wine's MS Sans Serif\n"
    "// under the GNU LGPL 2.1 or later). Helvetica is a trademark of Linotype-Hell AG and/or its\n"
    "// subsidiaries.\n"
    "// Entry: hex code point ':' advance,width,height,xoff,yoff,rows (BDF BBX offsets from the pen\n"
    "// position on the baseline; rows in hex, 2 digits per started 8 px, high bit = leftmost pixel).\n"
    "// height = the font's line (ascent + descent); ascent = rows above the baseline.\n"
)


def bdf_comments(path: Path) -> str:
    """The notice a BDF carries in its COMMENT lines (Sony's licence)."""
    lines = path.read_text(encoding="latin-1").splitlines()
    return "\n".join(l[len("COMMENT"):].strip() for l in lines if l.startswith("COMMENT")).strip()


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dl", type=Path, required=True, help="the font ladder downloads (.local/font-ladder/dl)")
    ap.add_argument("--extra", type=Path, required=True, help="BDFs drawn by pixel-font-to-bdf.py (.local/fonts-prop)")
    ap.add_argument("--dogica", type=Path, required=True, help="the unpacked dafont Dogica package (.local/font-src/dogica)")
    ap.add_argument("--garmin", type=Path, required=True, help="the claude-usage-widget repository")
    args = ap.parse_args()
    roots = {"dl": args.dl, "extra": args.extra, "garmin": args.garmin, "dogica": args.dogica}
    out_dir = REPO / "app" / "src" / "fonts"
    tables, notices = [], {}
    for name, (root, rel), package in FONTS:
        path = roots[root] / rel
        font = read_bdf(path)
        glyphs = font["glyphs"]
        body = ";".join(encode(code, glyphs[code]) for code in sorted(glyphs))
        tables.append(f"export const {name} = {{ prop: true, height: {font['height']}, ascent: {font['ascent']}, glyphs: '{body}' }} as const;\n")
        notices.setdefault(package, []).append((path, font))
        print(f"{name}: {path.name}, line {font['height']}, ascent {font['ascent']}, {len(glyphs)} glyphs, "
              f"{len(body)} chars, {font['clipped']} pixels drawn outside the line (accents; none in ASCII)")
    (out_dir / "proportional.ts").write_text(HEADER + "".join(tables), encoding="utf-8", newline="\n")

    parts = ["Proportional pixel fonts of the small-text reader (app/src/fonts/proportional.ts), copied\n"
             "from their BDF files with the glyphs unchanged (scripts/build-prop-fonts.py).\n"]
    for package, fonts in notices.items():
        parts.append("\n" + "=" * 78 + f"\n{TITLES[package]}\n")
        for path, font in fonts:
            lines = [f"  {path.name}: {font['font']}"]
            if font["copyright"]:
                lines.append(f"    {font['copyright']}")
            if font["notice"]:
                lines.append(f"    {font['notice']}")
            parts.append("\n".join(lines) + "\n")
        source = LICENCES[package]
        if source == "bdf-comments":
            parts.append("\n" + bdf_comments(fonts[0][0]) + "\n")
        else:
            for root, rel in source:
                parts.append("\n" + (roots[root] / rel).read_text(encoding="utf-8").strip() + "\n")
    licence = "".join(parts)
    if any(ord(c) < 9 or 13 < ord(c) < 32 or 0x7F <= ord(c) <= 0x9F for c in licence):
        sys.exit("control characters in the licence text")
    (out_dir / "PROPORTIONAL-FONT-LICENSES.txt").write_text(licence, encoding="utf-8", newline="\n")
    print("ok", (out_dir / "proportional.ts").stat().st_size, "bytes")


if __name__ == "__main__":
    main()
