"""Build the small-text reader glyph tables from upstream releases (run by hand).

Inputs (downloaded release archives, unpacked):
  --departure   DepartureMono-1.500/DepartureMono-Regular.otf   (OFL-1.1, Helena Zhang)
  --terminus    ter-u12n.bdf from terminus-font-4.49.1 (SourceForge)   (OFL-1.1, Dimitar Zhekov)
  --gohu        gohufont-uni-11.bdf, github.com/hchargois/gohufont   (WTFPL, Hugo Chargois)
  --scientifica scientifica-11.bdf, github.com/nerdypepper/scientifica v2.3   (OFL-1.1, Akshay Oppiliappan)
  --fixed       6x13.bdf, gitlab.freedesktop.org/xorg/font/misc-misc   (public domain)
  --fixed14     7x14.bdf, Markus Kuhn's ucs-fonts (cl.cam.ac.uk/~mgk25/ucs-fonts.html), the same
                public-domain Misc Fixed that X.Org ships (7x14.bdf,v 1.47 2006-01-05)
  --ttyp0       uw-ttyp0-2.1/ unpacked from uw-ttyp0-2.1.tar.gz (people.mpi-inf.mpg.de/~uwe/misc/uw-ttyp0/)
                (ttyp0 License, Uwe Waldmann): sizes 8x15 and 9x17, rebuilt here as its Makefile
                builds them (see ttyp0_lines); the archive's Perl is not run.
  --shinonome   shinonome-0.9.11/bdf/ from openlab.jp/efont/dist/shinonome/shinonome-0.9.11p1.tar.bz2
                (public domain): shnmk12.bdf for the old JIS X 0208 coverage and fallback shapes.
  --fusion      fusion-pixel-12px-monospaced-zh_hk.bdf from Fusion Pixel Font v2026.11.10
                (SIL OFL-1.1), TakWolf/fusion-pixel-font releases.
Output: app/src/fonts/glyphs.ts with one table per font. Every table records its
ascent (baseline row) so wide glyphs can be aligned to any font. Use --wide-only
with --fusion and --shinonome to regenerate the shared table without the Latin sources,
or --only TABLE[,TABLE] with those tables' sources to rebuild just them in place (every
other table stays byte-identical; the header comment is rewritten).

The shared 12x12 table keeps Shinonome's JIS rows 0x21–0x4F, Big5 level 1,
common Cantonese characters and full-width punctuation. Fusion is already
Unicode-encoded. Only the legacy JIS source is decoded via EUC-JP.

Monospace only: every font must have one advance width for all of its glyphs.
Bitmap (BDF) fonts are read at their native cell. Departure Mono is an outline
pixel font rasterised at its own grid (11px, per its README "increments of 11px")
by FreeType in monochrome mode; its line is 14 rows with ascent/descent.
(2026-11-10: Spleen, Monogram, Cozette, Pixeloid Mono and JetBrains Mono removed
at the user's request. 2026-11-12: Departure 7x11, Misc Fixed 8x13, Terminus 8x14
and Terminus 8x16 removed. 2026-11-29: Misc Fixed 7x14, UW ttyp0 8x15 and UW ttyp0 9x17 added,
steps 4-6 of the font ladder, scripts/font-ladder.mjs.)
"""
from __future__ import annotations

import argparse
import hashlib
import re
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
MONO_RANGES = [range(0x20, 0x7F), range(0xA0, 0x180), range(0x2010, 0x2070), range(0x2190, 0x2200),
               range(0x2500, 0x2600), [0x2713, 0x2714, 0x2717, 0x2718, 0x276F, 0x23F5, 0x23FA]]
# Code points kept from large bitmap fonts: Latin, punctuation, arrows, maths and
# technical symbols, box drawing, blocks, shapes, dingbats and Braille.
TEXT_RANGES = [(0x20, 0x24F), (0x2000, 0x206F), (0x2190, 0x23FF), (0x2500, 0x27BF), (0x2800, 0x28FF)]
FUSION_SHA256 = "994fddade92110721113e56e23be2e01a356d8ed6f1b261f41ce3d8d7d2c255c"
CANTONESE = "嘅咗唔冇佢啲嚟喺噉乜嘢哋㗎啩嗰咁嘞唻咩囉冚揾搵睇攰餸嬲瞓啱㩒揼掟嚿嘥攞喐擘戇閂冧窿罅嚡嘈撳"
FUSION_CREDIT = "// Fusion Pixel Font 12px Mono zh_HK v2026.11.10 (c) 2022 TakWolf, OFL-1.1: fonts/FUSION-PIXEL-LICENSE.txt.\n"


def encode(code: int, rows: list[int], row_bits: int = 8) -> str:
    # One byte per row when the cell is at most 8px (bit 7 = left). Wider cells use
    # two bytes per row (bit 15 = left), the same packing as the Japanese wide table.
    digits = row_bits // 4
    return f"{code:x}:" + "".join(f"{r:0{digits}x}" for r in rows)


def bdf(path: Path, ranges=None, *, cell_width: int | None = None,
        lines: list[str] | None = None) -> tuple[int, int, list[str]]:
    """Any BDF bitmap font at its native cell: width = the (single) ASCII advance,
    height = FONT_ASCENT + FONT_DESCENT. Monospace is required for ASCII; glyphs
    of any other advance (double-width emoji etc.) are skipped, and pixels outside
    the cell are clipped. A fixed width allows the shared table to include
    narrower symbols from a mixed-width Unicode BDF. `lines` replaces reading `path` (which then
    only names the font in messages)."""
    if lines is None:
        lines = path.read_text(encoding="latin-1").splitlines()
    prop = lambda key: int(next(l for l in lines if l.startswith(key + " ")).split()[1])
    ascent, descent = prop("FONT_ASCENT"), prop("FONT_DESCENT")
    cell_h = ascent + descent
    advances: dict[int, int] = {}
    code = None
    for l in lines:
        if l.startswith("ENCODING"):
            code = int(l.split()[1])
        elif l.startswith("DWIDTH") and code is not None:
            advances[code] = int(l.split()[1])
    ascii_adv = {advances[c] for c in range(0x21, 0x7F) if c in advances}
    if len(ascii_adv) != 1:
        raise SystemExit(f"{path.name} is not monospaced: ASCII advances {sorted(ascii_adv)}")
    ascii_width = ascii_adv.pop()
    cell_w = ascii_width if cell_width is None else cell_width
    if cell_w > 16:
        raise SystemExit(f"{path.name}: cell {cell_w}px is wider than the 16-bit row format")
    row_bits = 16 if cell_w > 8 else 8
    row_mask = (1 << row_bits) - 1
    base_y = -descent
    out: list[str] = []
    i = 0
    while i < len(lines):
        if not lines[i].startswith("STARTCHAR"):
            i += 1
            continue
        code = w = h = xoff = yoff = None
        rows: list[int] = []
        i += 1
        while not lines[i].startswith("ENDCHAR"):
            parts = lines[i].split()
            if parts[0] == "ENCODING":
                code = int(parts[1])
            elif parts[0] == "BBX":
                w, h, xoff, yoff = (int(v) for v in parts[1:5])
            elif parts[0] == "BITMAP":
                i += 1
                while not lines[i].startswith("ENDCHAR"):
                    rows.append(int(lines[i], 16))
                    i += 1
                break
            i += 1
        advance = advances.get(code)
        if (code is None or code < 32 or code > 0xFFFF or w is None or advance is None
                or (cell_width is None and advance != cell_w) or advance > cell_w
                or (ranges and not any(lo <= code <= hi for lo, hi in ranges))):
            continue
        # Centre half-width characters within the two-cell table. Keep native
        # anchor positions for zero-advance marks.
        if cell_width is not None and advance:
            xoff += (cell_w - advance) // 2
        cell = [0] * cell_h
        top = (cell_h + base_y) - (yoff + h)  # cell row of the glyph's first bitmap row
        byte_bits = ((w + 7) // 8) * 8
        for r, value in enumerate(rows):
            y = top + r
            if 0 <= y < cell_h:
                bits = value >> (byte_bits - w)  # the glyph's own w pixels, left-aligned
                shift = row_bits - w - xoff  # into the row at xoff, high bit = left
                row = bits << shift if shift >= 0 else bits >> -shift
                cell[y] = row & (row_mask << (row_bits - cell_w)) & row_mask  # clip to the cell
        out.append(encode(code, cell, row_bits))
    return cell_w, cell_h, out


def require_monospace(path: Path) -> None:
    from fontTools.ttLib import TTFont
    font = TTFont(str(path))
    cmap = font.getBestCmap()
    advances = {font["hmtx"][g][0] for c, g in cmap.items() if 0x21 <= c < 0x7F}
    if len(advances) != 1:
        raise SystemExit(f"{path.name} is not monospaced: printable ASCII advances {sorted(advances)}")


def pixel_grid_size(path: Path) -> int:
    """The em size in pixels at which one outline grid step is one pixel."""
    from functools import reduce
    from math import gcd
    from fontTools.pens.recordingPen import RecordingPen
    from fontTools.ttLib import TTFont
    font = TTFont(str(path))
    cmap, glyphs = font.getBestCmap(), font.getGlyphSet()
    values = [font["hmtx"][cmap[0x41]][0]]
    for code in range(0x21, 0x7F):
        if code in cmap:
            pen = RecordingPen()
            glyphs[cmap[code]].draw(pen)
            values += [abs(round(v)) for _, pts in pen.value for pt in pts for v in pt]
    unit = reduce(gcd, [v for v in values if v])
    upm = font["head"].unitsPerEm
    if upm % unit:
        raise SystemExit(f"{path.name}: em {upm} is not a whole number of grid steps ({unit})")
    return upm // unit


def all_codes(path: Path) -> list[range]:
    from fontTools.ttLib import TTFont
    return [[c for c in sorted(TTFont(str(path)).getBestCmap()) if 0x20 <= c <= 0xFFFF and not 0xD800 <= c <= 0xDFFF]]


def outline(ttf: Path, size: int, ranges=MONO_RANGES) -> tuple[int, int, list[str]]:
    from PIL import Image, ImageDraw, ImageFont
    require_monospace(ttf)
    font = ImageFont.truetype(str(ttf), size)
    ascent, descent = font.getmetrics()
    advance = round(font.getlength("M"))
    if font.getlength("M") != advance or advance > 8:
        raise SystemExit(f"{ttf.name} {size}px advance {font.getlength('M')} is not a whole cell <= 8")
    cell_h = ascent + descent
    out: list[str] = []
    from fontTools.ttLib import TTFont
    covered = set(TTFont(str(ttf)).getBestCmap())
    for rng in ranges:
        for code in rng:
            if code not in covered:
                continue
            img = Image.new("1", (advance, cell_h), 0)
            draw = ImageDraw.Draw(img)
            draw.fontmode = "1"  # FreeType monochrome rendering: hinted, no anti-aliasing
            draw.text((0, 0), chr(code), font=font, fill=1)
            rows = []
            for y in range(cell_h):
                bits = 0
                for x in range(advance):
                    if img.getpixel((x, y)):
                        bits |= 0x80 >> x
                rows.append(bits)
            out.append(encode(code, rows))
    return advance, cell_h, out


def bdf_ascent(path: Path) -> int:
    lines = path.read_text(encoding="latin-1").splitlines()
    return int(next(l for l in lines if l.startswith("FONT_ASCENT ")).split()[1])


# UW ttyp0 keeps its sources under glyph names (bdf/t0-NN.bdf) and builds each Unicode font with
# its Makefile: an odd size is `mkshallow t0-<even>.bdf | cat - t0-<odd>.bdf | bdfmangle - VARIANTS.dat
# mgl/unicode.mgl`, an even size `bdfmangle t0-<even>.bdf ...`. ttyp0_lines() does the same steps in
# Python so no archive code runs: mkshallow (a 1-row-shallower copy of the even size, ported line by
# line from bin/mkshallow below), the odd size's own redesigned glyphs replacing the shallow ones by
# name, then unicode.mgl's IFDEF/IFUNDEF, COPYTO and PUT commands. The ttyp0 License asks for a rename
# only if glyph designs are modified or glyphs added; this reproduces the default build unchanged
# (VARIANTS.dat must have no active line) and keeps a subset of its characters.
TTYP0_COMB = re.compile(r"^STARTCHAR (Comb[A-Z]|ThSaraUu?D?\b|ThPhinthu)")


def mkshallow(lines: list[str]) -> list[str]:
    """bin/mkshallow (MIT, Uwe Waldmann): one pixel row less, taken from the descent. Header sizes
    drop by one; each glyph loses its last bitmap row, except combining marks below the baseline
    (their first, empty row), Armenian small ligatures (a row near the bottom) and the box-drawing
    and graphic characters (the row `midline` rows above the bottom, so lines stay centred)."""
    out: list[str] = []
    midline = am_elim_row = None
    glyph: list[str] | None = None
    for line in lines:
        line = re.sub(r"^(FONT\s+-[^-]*-[^-]*-[^-]*-[^-]*-[^-]*-[^-]*-)(\d+)-(\d+)(-[^-]*-[^-]*-[^-]*-[^-]*-[^-]*-[^-]*)",
                      lambda m: f"{m[1]}{int(m[2]) - 1}-{int(m[3]) - 10}{m[4]}", line)
        line = re.sub(r"^(SIZE\s+)(\d+)(\s+\d+\s+\d+)", lambda m: f"{m[1]}{int(m[2]) - 1}{m[3]}", line)
        line = re.sub(r"^(FONTBOUNDINGBOX\s+\d+\s+)(\d+)(\s+\d+\s+-)(\d+)",
                      lambda m: f"{m[1]}{int(m[2]) - 1}{m[3]}{int(m[4]) - 1}", line)
        pixel = re.match(r"^(PIXEL_SIZE\s+)(\d+)", line)
        if pixel:
            size = int(pixel[2])
            line = f"{pixel[1]}{size - 1}{line[pixel.end():]}"
            midline = size // 2
            am_elim_row = 3 if size == 16 else 2  # the Perl: 16 matters only for italics
        line = re.sub(r"^(POINT_SIZE\s+)(\d+)", lambda m: f"{m[1]}{int(m[2]) - 10}", line)
        line = re.sub(r"^(FONT_DESCENT\s+)(\d+)", lambda m: f"{m[1]}{int(m[2]) - 1}", line)
        line = re.sub(r"^(BBX\s+)(\d+)(\s+)(\d+)(\s+\d+\s+-)(\d+)",
                      lambda m: f"{m[1]}{m[2]}{m[3]}{int(m[4]) - 1}{m[5]}{int(m[6]) - 1}", line)
        line = line.replace("\t", " ")
        if glyph is None and line.startswith("STARTCHAR"):
            glyph = []
        if glyph is None:
            out.append(line)
            continue
        glyph.append(line)
        if not line.startswith("ENDCHAR"):
            continue
        # The Perl joins the glyph's lines with tabs and edits that one string.
        c = "\t".join(glyph)
        if midline is None:
            raise SystemExit("mkshallow: glyph before PIXEL_SIZE")
        if (TTYP0_COMB.match(c) and not re.search(r"\t0+\tENDCHAR", c)
                and re.search(r"BITMAP[0\t]+(\t\w+){1,5}\tENDCHAR$", c)):
            c = re.sub(r"BITMAP\t0+", "BITMAP", c, count=1)
        elif re.match(r"^STARTCHAR AmSml[A-Z]", c):
            c = re.sub(r"\t\w+((\t\w+){%d})\tENDCHAR$" % am_elim_row, r"\1\tENDCHAR", c, count=1)
        elif re.match(r"^STARTCHAR (GDiagCross|GPlSep[A-Z]|GBbx)", c):
            c = re.sub(r"\t\w+((\t\w+){%d})\tENDCHAR$" % midline, r"\1\tENDCHAR", c, count=1)
        else:
            c = re.sub(r"\t\w+\tENDCHAR", "\tENDCHAR", c, count=1)
        out.extend(c.split("\t"))
        glyph = None
    return out


def ttyp0_lines(root: Path, size: int) -> list[str]:
    """genbdf/t0-<size>-uni.bdf of UW ttyp0's default build, as BDF lines with Unicode ENCODINGs."""
    variants = [l for l in (root / "VARIANTS.dat").read_text(encoding="latin-1").splitlines()
                if l.strip() and not l.lstrip().startswith("#")]
    if variants:
        raise SystemExit("ttyp0: VARIANTS.dat selects variants; this builder reproduces the default build only")
    even = size + 1 if size % 2 else size
    source = (root / "bdf" / f"t0-{even}.bdf").read_text(encoding="latin-1").splitlines()
    if size != even:
        source = mkshallow(source) + (root / "bdf" / f"t0-{size}.bdf").read_text(encoding="latin-1").splitlines()
    # Header from the first font; glyphs by name, a later definition (the odd size's own) replacing
    # an earlier one, as the odd size's file is meant to.
    header: list[str] = []
    glyphs: dict[str, list[str]] = {}
    current: list[str] | None = None
    in_first = True
    for line in source:
        if line.startswith("STARTCHAR"):
            current = [line]
        elif current is not None:
            current.append(line)
            if line.startswith("ENDCHAR"):
                glyphs[current[0].split(None, 1)[1].strip()] = current
                current = None
        elif line.startswith("ENDFONT"):
            in_first = False
        elif in_first and not line.startswith(("CHARS ", "STARTFONT")):
            header.append(line)
    for g in glyphs.values():  # every bitmap must still match its BBX height after mkshallow
        box = next(l for l in g if l.startswith("BBX")).split()
        rows = len(g) - g.index("BITMAP") - 2
        if rows != int(box[2]):
            raise SystemExit(f"ttyp0 {size}: {g[0]} has {rows} rows for BBX height {box[2]}")
    placed: dict[int, str] = {}
    missing = 0
    for line in (root / "mgl" / "unicode.mgl").read_text(encoding="latin-1").splitlines():
        tokens = line.split()
        if not tokens or tokens[0].startswith("#"):
            continue
        i, applies = 0, True
        # Conditions chain: IFDEF/IFUNDEF <name>, true when a glyph of that name exists now. Flags such
        # as Flag_ReorderOnly are never defined in a font build.
        while tokens[i] in ("IFDEF", "IFUNDEF"):
            applies = applies and ((tokens[i] == "IFDEF") == (tokens[i + 1] in glyphs))
            i += 2
        if not applies:
            continue
        op = tokens[i]
        if op == "COPYTO":
            src, dst = tokens[i + 1], tokens[i + 2]
            if src in glyphs:
                glyphs[dst] = [f"STARTCHAR {dst}", *glyphs[src][1:]]
        elif op == "PUT":
            name, code = tokens[i + 1], int(tokens[i + 2], 0)
            if name not in glyphs:
                missing += 1
            elif code not in placed:
                placed[code] = name
        elif op not in ("FONT", "CHARSET_REGISTRY", "CHARSET_ENCODING", "DEFAULT_CHAR"):
            raise SystemExit(f"ttyp0: unknown unicode.mgl command {op!r}")
    out = list(header)
    for code, name in sorted(placed.items()):
        g = glyphs[name]
        out += [g[0], f"ENCODING {code}", *(l for l in g[1:] if not l.startswith("ENCODING"))]
    print(f"ttyp0 {size}: {len(placed)} code points, {missing} PUT names absent from this size")
    return out


def jis_wide(path: Path, last_row: int = 0x4F) -> tuple[int, int, int, list[str]]:
    """A JIS X 0208 BDF as a wide table: two bytes (4 hex digits) per row, bit 15 = left.
    Rows above `last_row` (JIS level 2 kanji) are left out."""
    lines = path.read_text(encoding="latin-1").splitlines()
    box = next(l for l in lines if l.startswith("FONTBOUNDINGBOX")).split()
    cell_w, cell_h, base_y = int(box[1]), int(box[2]), int(box[4])
    if cell_w > 16:
        raise SystemExit(f"{path.name}: {cell_w}px is wider than the 16-bit row format")
    ascent = bdf_ascent(path)
    out: list[str] = []
    i = 0
    while i < len(lines):
        if not lines[i].startswith("STARTCHAR"):
            i += 1
            continue
        jis = w = h = xoff = yoff = None
        rows: list[int] = []
        i += 1
        while not lines[i].startswith("ENDCHAR"):
            parts = lines[i].split()
            if parts[0] == "ENCODING":
                jis = int(parts[1])
            elif parts[0] == "BBX":
                w, h, xoff, yoff = (int(v) for v in parts[1:5])
            elif parts[0] == "BITMAP":
                i += 1
                while not lines[i].startswith("ENDCHAR"):
                    rows.append(int(lines[i], 16))
                    i += 1
                break
            i += 1
        if jis is None or w is None or (jis >> 8) > last_row:
            continue
        try:
            char = bytes([(jis >> 8) | 0x80, (jis & 0xFF) | 0x80]).decode("euc_jp")
        except UnicodeDecodeError:
            continue
        if len(char) != 1:
            continue
        cell = [0] * cell_h
        top = (cell_h + base_y) - (yoff + h)
        byte_bits = ((w + 7) // 8) * 8
        for r, value in enumerate(rows):
            y = top + r
            if 0 <= y < cell_h:
                bits = value >> (byte_bits - w)
                cell[y] = (bits << (16 - w - xoff)) & 0xFFFF
        out.append(f"{ord(char):x}:" + "".join(f"{v:04x}" for v in cell))
    return cell_w, cell_h, ascent, out


def common_wide(fusion_path: Path, shinonome_path: Path) -> tuple[int, int, int, list[str]]:
    if hashlib.sha256(fusion_path.read_bytes()).hexdigest() != FUSION_SHA256:
        raise SystemExit("Fusion BDF must match the pinned v2026.11.10 zh_HK font")
    w, h, a, legacy = jis_wide(shinonome_path)
    width, height, shapes = bdf(fusion_path, cell_width=12)
    if (width, height, bdf_ascent(fusion_path)) != (w, h, a) or (w, h, a) != (12, 12, 10):
        raise SystemExit("Fusion and Shinonome must use a 12x12 cell with ascent 10")

    def glyph_map(entries: list[str]) -> dict[int, str]:
        return {int(code, 16): pixels for code, pixels in (entry.split(":", 1) for entry in entries)}

    fallback, fusion = glyph_map(legacy), glyph_map(shapes)
    big5 = set()
    for code in range(0xA440, 0xC67F):
        try:
            big5.add(ord(code.to_bytes(2, "big").decode("big5")))
        except UnicodeDecodeError:
            continue
    required = set(fallback) | big5 | set(map(ord, CANTONESE))
    required.update(code for code in fusion if 0x3000 <= code <= 0x303F or 0xFF00 <= code <= 0xFF60)

    # 㩒 is absent from this release. Preserve the input code point while
    # drawing its Cantonese variant 撳.
    alias_count = int(ord("㩒") not in fusion)
    if alias_count:
        fusion[ord("㩒")] = fusion[ord("撳")]
    missing = required - fusion.keys() - fallback.keys()
    if missing:
        raise SystemExit("Missing wide glyphs: " + ", ".join(f"U+{code:04X}" for code in sorted(missing)))
    used_fallback = required - fusion.keys()
    rows = [f"{code:x}:{fusion[code] if code in fusion else fallback[code]}" for code in sorted(required)]
    print(f"CJK_12: {len(rows)} glyphs, {len(rows) - len(used_fallback) - alias_count} Fusion, "
          f"{alias_count} Fusion alias, {len(used_fallback)} Shinonome fallback")
    return w, h, a, rows


def table(name: str, width: int, height: int, ascent: int, glyphs: list[str]) -> str:
    return f"export const {name} = {{ width: {width}, height: {height}, ascent: {ascent}, glyphs: '{';'.join(glyphs)}' }};\n"


HEADER = (
    "// Generated by scripts/build-fine-fonts.py. Do not edit by hand.\n"
    "// Departure Mono 1.500 (c) 2022-2024 Helena Zhang, OFL-1.1: fonts/DEPARTURE-MONO-OFL.txt.\n"
    "// Terminus Font 4.49.1 (c) Dimitar Toshkov Zhekov, OFL-1.1: fonts/TERMINUS-OFL.txt. Size 6x12.\n"
    "// GohuFont (c) Hugo Chargois, WTFPL: fonts/GOHUFONT-LICENSE.txt. Size 6x11.\n"
    "// scientifica 2.3 (c) Akshay Oppiliappan, OFL-1.1: fonts/SCIENTIFICA-OFL.txt.\n"
    "// X11 misc-fixed 6x13 and 7x14: public domain, fonts/MISC-FIXED-COPYING.txt.\n"
    "// UW ttyp0 2.1 (c) 2012-2025 Uwe Waldmann, ttyp0 License: fonts/TTYP0-LICENSE.txt. Sizes 8x15\n"
    "// and 9x17 as its default build makes them; glyphs unchanged.\n"
    + FUSION_CREDIT
    + "// Shinonome 0.9.11 (The Electronic Font Open Laboratory): public domain, fonts/SHINONOME-LICENSE.txt.\n"
    "// Entry: hex code point ':' then one byte per row (bit 7 = leftmost pixel). Cells wider than\n"
    "// 8px, and the shared CJK table, use two bytes per row (bit 15 = leftmost).\n"
    "// ascent = rows above the baseline.\n"
)
# Tables in file order, each with the command-line source it is built from. The app's own order
# (menu, Compare fonts) is in app/src/fine-text.ts.
LATIN = {
    "DEPARTURE_MONO": "departure", "TERMINUS": "terminus", "GOHU": "gohu", "SCIENTIFICA": "scientifica",
    "FIXED": "fixed", "FIXED14": "fixed14", "TTYP0_15": "ttyp0", "TTYP0_17": "ttyp0",
}


def latin_table(name: str, args: argparse.Namespace) -> str:
    source = getattr(args, LATIN[name])
    if name == "DEPARTURE_MONO":
        from PIL import ImageFont
        size = pixel_grid_size(source)
        w, h, glyphs = outline(source, size, all_codes(source))
        return table(name, w, h, ImageFont.truetype(str(source), size).getmetrics()[0], glyphs)
    if name.startswith("TTYP0_"):
        size = int(name.split("_")[1])
        lines = ttyp0_lines(source, size)
        w, h, glyphs = bdf(source / f"t0-{size}-uni.bdf", TEXT_RANGES, lines=lines)
        ascent = int(next(l for l in lines if l.startswith("FONT_ASCENT ")).split()[1])
        if (w, h) != ({15: 8, 17: 9}[size], size):
            raise SystemExit(f"ttyp0 {size}: built a {w}x{h} cell")
        return table(name, w, h, ascent, glyphs)
    w, h, glyphs = bdf(source, TEXT_RANGES)
    return table(name, w, h, bdf_ascent(source), glyphs)


def main() -> None:
    ap = argparse.ArgumentParser()
    for name in dict.fromkeys(LATIN.values()):
        ap.add_argument(f"--{name}", type=Path)
    for name in ("shinonome", "fusion"):
        ap.add_argument(f"--{name}", type=Path)
    ap.add_argument("--wide-only", action="store_true")
    ap.add_argument("--only", help="comma-separated table names to rebuild in place, e.g. FIXED14,TTYP0_15")
    args = ap.parse_args()
    target = REPO / "app" / "src" / "fonts" / "glyphs.ts"

    if args.only:
        # Rebuild the named tables inside the existing file; every other table line stays as it is.
        names = [n.strip() for n in args.only.split(",") if n.strip()]
        unknown = [n for n in names if n not in LATIN]
        if unknown:
            ap.error(f"--only: unknown tables {unknown}; known: {', '.join(LATIN)}")
        absent = sorted({LATIN[n] for n in names if getattr(args, LATIN[n]) is None})
        if absent:
            ap.error("--only needs " + ", ".join(f"--{a}" for a in absent))
        existing = target.read_bytes()
        newline = "\r\n" if b"\r\n" in existing else "\n"
        lines = existing.decode("utf-8").replace("\r\n", "\n").split("\n")
        tables = {m[1]: line for line in lines if (m := re.match(r"export const (\w+) = ", line))}
        for name in names:
            tables[name] = latin_table(name, args).rstrip("\n")
        order = [*LATIN, "CJK_12"]
        if set(tables) - set(order):
            raise SystemExit(f"glyphs.ts has tables this builder does not know: {sorted(set(tables) - set(order))}")
        text = HEADER + "".join(tables[n] + "\n" for n in order if n in tables)
        target.write_bytes(text.replace("\n", newline).encode("utf-8"))
        print("ok", *[f"{n} {len(tables[n])} chars" for n in names], target.stat().st_size, "bytes")
        return

    if args.fusion is None or args.shinonome is None:
        ap.error("--fusion and --shinonome are required (or use --only)")
    wide = table("CJK_12", *common_wide(args.fusion, args.shinonome / "shnmk12.bdf"))
    if args.wide_only:
        existing = target.read_bytes()
        updated, count = re.subn(rb"(?m)^export const (?:SHINONOME_K12|CJK_12) = [^\r\n]*", wide.rstrip("\n").encode(), existing)
        if count != 1:
            raise SystemExit("Expected exactly one existing wide table")
        newline = b"\r\n" if b"\r\n" in existing else b"\n"
        credit = FUSION_CREDIT.rstrip("\n").encode()
        if credit not in updated:
            updated = updated.replace(b"// Shinonome", credit + newline + b"// Shinonome", 1)
        updated = updated.replace(b"the wide Japanese table", b"the shared CJK table")
        target.write_bytes(updated)
        return

    absent = [name for name in dict.fromkeys(LATIN.values()) if getattr(args, name) is None]
    if absent:
        ap.error("provide all Latin sources (missing " + ", ".join(f"--{a}" for a in absent) + "), or use --wide-only / --only")
    target.write_text(HEADER + "".join(latin_table(name, args) for name in LATIN) + wide, encoding="utf-8", newline="\n")
    print("ok", target.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
