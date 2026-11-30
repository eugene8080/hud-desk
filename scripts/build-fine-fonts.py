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
                (SIL OFL-1.1), TakWolf/fusion-pixel-font releases, unpacked from
                fusion-pixel-font-12px-monospaced-bdf-v2026.11.10.zip (37,505,562 bytes, sha256
                bbf8efa3...b2c0a5). The ko and zh_hans BDFs (and, for characters a variant lacks, the
                other variants) are read from the same folder; every variant is pinned by sha256.
Output: app/src/fonts/glyphs.ts with one table per font. Every table records its
ascent (baseline row) so wide glyphs can be aligned to any font. Use --wide-only
with --fusion and --shinonome to regenerate the shared table without the Latin sources,
--wide-extend with --fusion to add the Korean and Simplified Chinese sets to the CJK_12 table
already in glyphs.ts (no Shinonome needed: the table's zh_HK and Shinonome glyphs are kept and
checked against zh_HK), or --only TABLE[,TABLE] with those tables' sources to rebuild just them in
place (every other table stays byte-identical; the header comment is rewritten).

The shared 12x12 table keeps Shinonome's JIS rows 0x21–0x4F, Big5 level 1,
common Cantonese characters and full-width punctuation (Hong Kong forms, zh_HK), then adds
(2026-11-30) the 2,350 Hangul syllables of KS X 1001 and the Hangul Compatibility Jamo from the
ko variant and the GB2312 Hanzi (levels 1 and 2) from the zh_hans variant. A character already
in the table keeps its glyph, so shared Hanzi keep their Hong Kong forms. Fusion is already
Unicode-encoded. Only the legacy JIS source is decoded via EUC-JP; the KS X 1001 and GB2312
code sets are listed by decoding their EUC-KR and GB2312 rows.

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
# Every BDF of fusion-pixel-font-12px-monospaced-bdf-v2026.11.10.zip (the zh_hk entry is FUSION_SHA256).
FUSION_VARIANT_SHA256 = {
    "zh_hk": FUSION_SHA256,
    "ko": "49f88d30fb2ac46223208e2b086257d69bec01316f73605c559464ea2d8fa141",
    "zh_hans": "fce624869a7ddc228b45173d8a9f9a3a7a7f3e86ad8008d23d5611218d608f08",
    "zh_hant": "3e4a9bb8c8aacaed8c52ab5dbac1b2e331e11b830fc825fa9a79897059e03e0d",
    "zh_tw": "ec7b77a2b278ac12c1c0f33de19546706ed7e8459fcedd73b0bff75bbfc1527b",
    "ja": "b21ada7059edebdc9465cf79eb671f6310ed42bac835c3cfcbc0ad3f2aa9cf38",
    "latin": "98f4556252e3f2b7be844c0ac7428772686c734872325c7d716698b8b899378d",
}
CANTONESE = "嘅咗唔冇佢啲嚟喺噉乜嘢哋㗎啩嗰咁嘞唻咩囉冚揾搵睇攰餸嬲瞓啱㩒揼掟嚿嘥攞喐擘戇閂冧窿罅嚡嘈撳"
# GB2312 level-2 Hanzi that no variant of the v2026.11.10 release draws (checked 2026-11-30: absent
# from all seven BDFs). They stay out of the table and are drawn by the WebView's font, as any
# character the table lacks. The build fails if one of them appears, or if any other is missing.
GB2312_ABSENT = "墚墼媵嫠彘悫桊棼橼炱瘛磙秭絷繇芪茚莜莸蓥蕹蘧衮褰襻觳躞郄銎饔髹麇黧鼗鼢鼷"
FUSION_CREDIT = ("// Fusion Pixel Font 12px Mono v2026.11.10 (c) 2022 TakWolf, OFL-1.1: fonts/FUSION-PIXEL-LICENSE.txt.\n"
                 "// Variants zh_HK (base), ko (Hangul) and zh_hans (GB2312 Hanzi not in zh_HK's set).\n")


def encode(code: int, rows: list[int], row_bits: int = 8) -> str:
    # One byte per row when the cell is at most 8px (bit 7 = left). Wider cells use
    # two bytes per row (bit 15 = left), the same packing as the Japanese wide table.
    digits = row_bits // 4
    return f"{code:x}:" + "".join(f"{r:0{digits}x}" for r in rows)


def bdf(path: Path, ranges=None, *, cell_width: int | None = None,
        lines: list[str] | None = None, clipped: dict[int, int] | None = None) -> tuple[int, int, list[str]]:
    """Any BDF bitmap font at its native cell: width = the (single) ASCII advance,
    height = FONT_ASCENT + FONT_DESCENT. Monospace is required for ASCII; glyphs
    of any other advance (double-width emoji etc.) are skipped, and pixels outside
    the cell are clipped. A fixed width allows the shared table to include
    narrower symbols from a mixed-width Unicode BDF. `lines` replaces reading `path` (which then
    only names the font in messages). `clipped`, when given, receives code point -> number of lit
    pixels the cell cut off (only glyphs that lost any), so a caller can refuse a clipped glyph."""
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
        lost = 0
        for r, value in enumerate(rows):
            y = top + r
            bits = value >> (byte_bits - w)  # the glyph's own w pixels, left-aligned
            if 0 <= y < cell_h:
                shift = row_bits - w - xoff  # into the row at xoff, high bit = left
                row = bits << shift if shift >= 0 else bits >> -shift
                cell[y] = row & (row_mask << (row_bits - cell_w)) & row_mask  # clip to the cell
                # Lit pixels the cell cut off: the glyph's pixels minus those kept.
                lost += bin(bits).count("1") - bin(cell[y]).count("1")
            else:
                lost += bin(bits).count("1")
        if clipped is not None and lost:
            clipped[code] = lost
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


def glyph_map(entries: list[str]) -> dict[int, str]:
    """Table entries 'code:rows' as code point -> rows (hex string)."""
    return {int(code, 16): pixels for code, pixels in (entry.split(":", 1) for entry in entries)}


def fusion_variant(zh_hk_path: Path, variant: str) -> Path:
    """A variant's BDF beside the zh_HK one: the release zip unpacks all of them into one folder."""
    return zh_hk_path.with_name(f"fusion-pixel-12px-monospaced-{variant}.bdf")


_FUSION_CACHE: dict[Path, dict[int, str]] = {}


def fusion_glyphs(path: Path, variant: str) -> dict[int, str]:
    """One pinned Fusion Pixel 12 px variant as a 12x12 glyph map (cell 12, height 12, ascent 10, as
    the shared table uses). Half-width glyphs are centred in the cell, as for zh_HK."""
    if path not in _FUSION_CACHE:
        if not path.is_file():
            raise SystemExit(f"Fusion {variant}: {path} not found (unpack the whole v2026.11.10 BDF zip there)")
        if hashlib.sha256(path.read_bytes()).hexdigest() != FUSION_VARIANT_SHA256[variant]:
            raise SystemExit(f"Fusion BDF {path.name} must match the pinned v2026.11.10 {variant} font")
        width, height, shapes = bdf(path, cell_width=12)
        if (width, height, bdf_ascent(path)) != (12, 12, 10):
            raise SystemExit(f"Fusion {variant}: {width}x{height} ascent {bdf_ascent(path)}, not 12x12 ascent 10")
        _FUSION_CACHE[path] = glyph_map(shapes)
    return _FUSION_CACHE[path]


def ks_x_1001_hangul() -> set[int]:
    """The 2,350 precomposed Hangul syllables of KS X 1001: EUC-KR rows 0xB0-0xC8, cells 0xA1-0xFE."""
    codes = {ord(bytes([row, cell]).decode("euc_kr")) for row in range(0xB0, 0xC9) for cell in range(0xA1, 0xFF)}
    if len(codes) != 2350:
        raise SystemExit(f"KS X 1001 Hangul: {len(codes)} syllables decoded, expected 2350")
    return codes


HANGUL_COMPAT_JAMO = set(range(0x3131, 0x318F))  # ㄱ..ㆎ: chat text such as ㅋㅋ, ㅠㅠ


def gb2312_hanzi(last_row: int = 0xF7) -> set[int]:
    """GB2312 Hanzi: level 1 rows 0xB0-0xD7 (3,755), level 2 rows 0xD8-0xF7 (3,008), 6,763 in all.
    Row 0xD7 ends at 0xF9; the five cells after it are unassigned and fail to decode."""
    codes = set()
    for row in range(0xB0, last_row + 1):
        for cell in range(0xA1, 0xFF):
            try:
                codes.add(ord(bytes([row, cell]).decode("gb2312")))
            except UnicodeDecodeError:
                continue
    expected = {0xD7: 3755, 0xF7: 6763}.get(last_row)
    if expected is not None and len(codes) != expected:
        raise SystemExit(f"GB2312 Hanzi to row {last_row:#x}: {len(codes)} decoded, expected {expected}")
    return codes


# Where a character missing from its own variant is taken from, in this order.
VARIANT_ORDER = {"ko": ["ko", "zh_hk", "zh_hans", "zh_hant", "zh_tw", "ja", "latin"],
                 "zh_hans": ["zh_hans", "zh_hk", "zh_hant", "zh_tw", "ja", "ko", "latin"]}


def extend_wide(base: dict[int, str], zh_hk_path: Path) -> dict[int, str]:
    """Add Korean and Simplified Chinese to the shared table: KS X 1001 Hangul and the compatibility
    jamo from the ko variant, GB2312 Hanzi from zh_hans. A code point already in `base` keeps its
    rows byte for byte (shared Hanzi keep their Hong Kong forms). A character its variant lacks is
    taken from the next variant in VARIANT_ORDER and listed; GB2312_ABSENT (in no variant) is
    left out. Every added glyph must fit the 12x12 cell with no pixel clipped and leave column 11
    blank (the renderer centres 11 ink columns in a wide character's box)."""
    absent = set(map(ord, GB2312_ABSENT))
    if len(absent) != len(GB2312_ABSENT):
        raise SystemExit("GB2312_ABSENT lists a character twice")
    clipped: dict[str, dict[int, int]] = {}
    for variant in dict.fromkeys(v for order in VARIANT_ORDER.values() for v in order):
        path = fusion_variant(zh_hk_path, variant)
        fusion_glyphs(path, variant)
        lost: dict[int, int] = {}
        bdf(path, cell_width=12, clipped=lost)
        clipped[variant] = lost
    out = dict(base)
    for label, codes, primary in (("KS X 1001 Hangul", ks_x_1001_hangul(), "ko"),
                                  ("Hangul Compatibility Jamo", HANGUL_COMPAT_JAMO, "ko"),
                                  ("GB2312 Hanzi", gb2312_hanzi(), "zh_hans")):
        present = codes & base.keys()
        added, borrowed, left_out = 0, [], []
        for code in sorted(codes - base.keys()):
            source = next((v for v in VARIANT_ORDER[primary]
                           if code in fusion_glyphs(fusion_variant(zh_hk_path, v), v)), None)
            if source is None:
                if code not in absent:
                    raise SystemExit(f"{label}: U+{code:04X} {chr(code)} is in no Fusion variant and not in GB2312_ABSENT")
                left_out.append(code)
                continue
            if code in absent:
                raise SystemExit(f"U+{code:04X} {chr(code)} is listed in GB2312_ABSENT but {source} draws it")
            if code in clipped[source]:
                raise SystemExit(f"{label}: U+{code:04X} loses {clipped[source][code]} pixels to the 12x12 cell")
            rows = fusion_glyphs(fusion_variant(zh_hk_path, source), source)[code]
            if any(int(rows[i:i + 4], 16) & 0x000F for i in range(0, len(rows), 4)):
                raise SystemExit(f"{label}: U+{code:04X} draws in column 11 or beyond")
            if source != primary:
                borrowed.append(f"U+{code:04X} {chr(code)} from {source}")
            out[code] = rows
            added += 1
        print(f"{label}: {len(codes)} in the set, {len(present)} already in the table (kept), {added} added "
              f"from {primary}, {len(borrowed)} from another variant, {len(left_out)} in no variant")
        for line in borrowed:
            print("   ", line)
        if left_out:
            print("    left out: " + "".join(map(chr, left_out)))
    unused = absent - set(gb2312_hanzi())
    if unused:
        raise SystemExit("GB2312_ABSENT lists characters outside GB2312: " + "".join(map(chr, sorted(unused))))
    return out


def existing_wide(target: Path, zh_hk_path: Path) -> dict[int, str]:
    """The CJK_12 table already in glyphs.ts, checked against zh_HK: every code point zh_HK draws has
    zh_HK's rows (or, for a code point extend_wide adds, the rows of that set's own variant), the
    alias 㩒 has 撳's rows, and exactly 32 others remain (the Shinonome fallbacks, which this mode
    keeps as they are instead of re-reading Shinonome)."""
    text = target.read_text(encoding="utf-8")
    match = re.search(r"^export const CJK_12 = \{ width: 12, height: 12, ascent: 10, glyphs: '([^']*)' \};", text, re.M)
    if not match:
        raise SystemExit("glyphs.ts has no 12x12 CJK_12 table with ascent 10")
    base = glyph_map(match[1].split(";"))
    hk = fusion_glyphs(zh_hk_path, "zh_hk")
    extended = {code: fusion_glyphs(fusion_variant(zh_hk_path, variant), variant)
                for codes, variant in ((ks_x_1001_hangul() | HANGUL_COMPAT_JAMO, "ko"), (gb2312_hanzi(), "zh_hans"))
                for code in codes}
    alias = ord("㩒")
    others = []
    for code, rows in base.items():
        own = extended.get(code, {}).get(code)  # the rows extend_wide would add for this code
        if code == alias and alias not in hk:
            if rows != hk[ord("撳")]:
                raise SystemExit("CJK_12: 㩒 no longer draws 撳")
        elif code in hk or own is not None:
            if rows != hk.get(code) and rows != own:
                raise SystemExit(f"CJK_12: U+{code:04X} matches neither zh_HK nor its own variant")
        else:
            others.append(code)
    if len(others) != 32:
        raise SystemExit(f"CJK_12: {len(others)} glyphs not from Fusion, expected the 32 Shinonome fallbacks")
    print(f"CJK_12 in glyphs.ts: {len(base)} glyphs, {len(base) - len(others)} from Fusion, {len(others)} Shinonome fallbacks kept")
    return base


def common_wide(fusion_path: Path, shinonome_path: Path) -> tuple[int, int, int, list[str]]:
    if hashlib.sha256(fusion_path.read_bytes()).hexdigest() != FUSION_SHA256:
        raise SystemExit("Fusion BDF must match the pinned v2026.11.10 zh_HK font")
    w, h, a, legacy = jis_wide(shinonome_path)
    width, height, shapes = bdf(fusion_path, cell_width=12)
    if (width, height, bdf_ascent(fusion_path)) != (w, h, a) or (w, h, a) != (12, 12, 10):
        raise SystemExit("Fusion and Shinonome must use a 12x12 cell with ascent 10")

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
    base = {code: fusion[code] if code in fusion else fallback[code] for code in required}
    print(f"CJK_12 zh_HK base: {len(base)} glyphs, {len(base) - len(used_fallback) - alias_count} Fusion, "
          f"{alias_count} Fusion alias, {len(used_fallback)} Shinonome fallback")
    return w, h, a, wide_rows(extend_wide(base, fusion_path))


def wide_rows(glyphs: dict[int, str]) -> list[str]:
    print(f"CJK_12: {len(glyphs)} glyphs")
    return [f"{code:x}:{glyphs[code]}" for code in sorted(glyphs)]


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


def write_wide(target: Path, wide: str) -> None:
    """Replace the one wide table line in glyphs.ts, and the Fusion credit lines with FUSION_CREDIT;
    every other byte (Latin tables, line endings) stays as it is."""
    existing = target.read_bytes()
    newline = b"\r\n" if b"\r\n" in existing else b"\n"
    updated, count = re.subn(rb"(?m)^export const (?:SHINONOME_K12|CJK_12) = [^\r\n]*", wide.rstrip("\n").encode(), existing)
    if count != 1:
        raise SystemExit("Expected exactly one existing wide table")
    credit = FUSION_CREDIT.rstrip("\n").replace("\n", newline.decode()).encode("utf-8")
    # The credit is the run of comment lines that starts '// Fusion Pixel Font' (one line before
    # 2026-11-30, two since): replace the run, or insert it before the Shinonome line.
    updated, count = re.subn(rb"(?m)^// Fusion Pixel Font[^\r\n]*(?:\r?\n// Variants [^\r\n]*)?", credit.replace(b"\\", b"\\\\"), updated)
    if count == 0:
        updated = updated.replace(b"// Shinonome", credit + newline + b"// Shinonome", 1)
    updated = updated.replace(b"the wide Japanese table", b"the shared CJK table")
    target.write_bytes(updated)
    print("ok", target.stat().st_size, "bytes")


def main() -> None:
    ap = argparse.ArgumentParser()
    for name in dict.fromkeys(LATIN.values()):
        ap.add_argument(f"--{name}", type=Path)
    for name in ("shinonome", "fusion"):
        ap.add_argument(f"--{name}", type=Path)
    ap.add_argument("--wide-only", action="store_true")
    ap.add_argument("--wide-extend", action="store_true",
                    help="add Hangul and GB2312 to the CJK_12 table in glyphs.ts (needs --fusion only)")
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

    if args.wide_extend:
        # Korean and Simplified Chinese added to the table already in glyphs.ts; its zh_HK and
        # Shinonome glyphs are checked (existing_wide) and kept byte for byte.
        if args.fusion is None:
            ap.error("--wide-extend needs --fusion (the zh_hk BDF; the other variants sit beside it)")
        if hashlib.sha256(args.fusion.read_bytes()).hexdigest() != FUSION_SHA256:
            raise SystemExit("Fusion BDF must match the pinned v2026.11.10 zh_HK font")
        rows = wide_rows(extend_wide(existing_wide(target, args.fusion), args.fusion))
        write_wide(target, table("CJK_12", 12, 12, 10, rows))
        return
    if args.fusion is None or args.shinonome is None:
        ap.error("--fusion and --shinonome are required (or use --only / --wide-extend)")
    wide = table("CJK_12", *common_wide(args.fusion, args.shinonome / "shnmk12.bdf"))
    if args.wide_only:
        write_wide(target, wide)
        return

    absent = [name for name in dict.fromkeys(LATIN.values()) if getattr(args, name) is None]
    if absent:
        ap.error("provide all Latin sources (missing " + ", ".join(f"--{a}" for a in absent) + "), or use --wide-only / --only")
    target.write_text(HEADER + "".join(latin_table(name, args) for name in LATIN) + wide, encoding="utf-8", newline="\n")
    print("ok", target.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
