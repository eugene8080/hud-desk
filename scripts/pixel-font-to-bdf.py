"""Rasterise a pixel font (TTF/OTF drawn on a pixel grid, or an OTB bitmap strike) to a BDF at its
native pixel size, for the font ladder review page (scripts/font-ladder.mjs reads BDF only). Run by
hand; nothing from the font package is executed.

    python -I scripts/pixel-font-to-bdf.py FONT PPEM OUT.bdf [--first 0x20 --last 0x7e | --ranges R] [--cell N] [--thin] [--weight W] [--restore]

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
covers more. A cut is made only where it leaves every stroke joined (see thin_stems). Nothing else
changes. (The result is a modified version under the OFL, so a font with a Reserved Font Name must
not keep that name: the app calls this one Blex, not Plex.)

--weight W (beta 1.0.109, Eugene: "roboto mono is not adhering to single pixel thickness"): draw a
variable font at weight W of its wght axis (Roboto Mono: 100 Thin to 700 Bold, 400 the default).
At 14 px FreeType's hinting draws Roboto Mono Regular's diagonals 2 px per step and fills curve
corners (26 ASCII glyphs with 2 px parts); ExtraLight (200) draws them 1 px (8 left: M N V W ^ v w y,
where strokes meet); Thin (100) breaks '!' apart. The outline checks below use the same weight.

Breaks (beta 1.0.107; Eugene, 2026-11-29: "The IBM Plex ... font is missing some pixels. For example,
the X and the W, the lines are not continuous"). Two causes, both fixed here for every outline font:
  1. The first --thin (1.0.106) cut one column of every 2 px run, also where two 1 px strokes meet
     (W's middle peak, x's crossing, M's V), which cut a stroke off. thin_stems now refuses those
     cuts.
  2. FreeType's 1-bit drawing can leave a gap in a thin stroke (Roboto Mono at 14 px: the tails of
     Cyrillic Ӆ Ӎ Ԓ). join_breaks fills a gap only when the glyph has more pieces than its outline
     has without hinting (outline_topology), through the pixels the hinted anti-aliased drawing
     covers. Pieces the outline also has apart stay apart: accents, and IBM Plex Mono's fraction
     slash, which is drawn with a gap (so are its open '#' and dotted '0').
Then every glyph is checked: the build stops if a gap join_breaks would fill is left, and lists
glyphs with more pieces, or fewer counters (2 px or larger), than the outline (none in Roboto Mono
or IBM Plex Mono at 14 px).
A font with a bitmap strike at PPEM (MS Sans Serif's 13, 16, 20 px) is drawn from the strike, as
its designer drew it, so neither step applies.

Missing pixels (beta 1.0.112; Eugene on 1.0.110, IBM Plex Mono at wght 200: "blex is now missing
pixels, in particular at the top and the bottom of characters"). The hinted anti-aliased drawing of
the same glyph is the reference: FreeType's 1-bit drawing left out what it has in two ways.
  1. Whole glyphs one row too high. 1-bit hinting draws 67 of Blex's 366 app glyphs at wght 200 one
     row above the anti-aliased drawing (g, the grave and acute accents, ¤ Ø ð ø ÷ and most accented
     letters), 61 at wght 250 (i and j instead of g) and 16 even at 400. At 250 the 1-bit 'O' is on the
     baseline, the 'O' of 'Ò' (a composite of O at offset 0,0 with no instructions of its own) one row
     above it; the anti-aliased drawing has both on the same rows. align_rows moves such a glyph back.
  2. Stroke ends cut off. At wght 200 Plex's stems are 32-35 font units wide (0.45-0.49 px at 14 px),
     and the 1-bit pixel-centre rule misses where a stem or curve ends: the tops of b h n p u N, m's
     bottom row, M's right stem, the bottom of 4, both ends of the vertical bar. `dropped` finds these:
     pixels the anti-aliased drawing covers 25 % or more with nothing lit within a column in their
     row. At wght 200, 146 of the 366 app glyphs had such pixels (727 px, the rows of the lifted
     glyphs included; ASCII: ! # $ % * + / 4 = M N S backslash ` b g h m n p u v w y and the vertical
     bar). restore_ends lights those that touch the ink; none has a lit neighbour in its row, so
     strokes stay 1 px.
--restore does both, then stops the build if any glyph is still off the anti-aliased rows or has a
dropped pixel (without --restore both are reported only). A bar 1 px short at each end is not seen
by `dropped` (its neighbour is lit): at wght 200 T's top bar is 5 px where Plex Regular draws 8, and
24 app glyphs have an ink box 2 px or more smaller than Regular's (ASCII T i t { } * + `). Heavier
stems (42-46 units, 0.6 px, at wght 250) keep them: from 250 none is. Blex is drawn at 250: 240 draws s
without its top terminal and [ ] with serifs of 3 and 4 px; 255 to 275 (the heaviest tried) draw the
left dot of every diaeresis 2 px wide. At 250 with --restore: 61 glyphs moved down a row, 22 stroke-end
pixels restored in 19 glyphs (! $ s ~ ¡ ¢ £ ¸ ¿ æ ÷ ś ŝ š ₡ ₤ ₲ ₵ ™), nothing left off its rows or
dropped. 2 px parts (2 px stems or bars on 3 rows, 2x2 blocks) in 24 glyphs (200: 26), where strokes
meet (* 4 < M N W w and accented N W, Ŋ Æ × ₡ ₦ ₩ ₫, the small R of ®), solid by design (¶ •), and
₿, whose two bars fall in touching columns over 2 rows.
--ranges draws only the code points given (Blex: the ranges scripts/build-prop-fonts.py takes, up to
U+2122), so the --restore stop covers exactly the glyphs the app uses. (Outside them, Cyrillic Љ at
250 has its right bowl drawn 2 px narrower than the anti-aliased one, which `dropped` reports.)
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


Pixel = tuple[int, int]
NEIGHBOURS = [(dx, dy) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if dx or dy]


def lit_pixels(img) -> set[Pixel]:
    w, h = img.size
    px = img.load()
    return {(x, y) for y in range(h) for x in range(w) if px[x, y]}


def pieces(lit: set[Pixel]) -> list[set[Pixel]]:
    """8-connected pieces of ink (a diagonal step joins, as it does to the eye)."""
    left, out = set(lit), []
    while left:
        seed = left.pop()
        piece, stack = {seed}, [seed]
        while stack:
            x, y = stack.pop()
            for dx, dy in NEIGHBOURS:
                q = (x + dx, y + dy)
                if q in left:
                    left.remove(q)
                    piece.add(q)
                    stack.append(q)
        out.append(piece)
    return out


def holes(lit: set[Pixel], w: int, h: int) -> int:
    """Enclosed counters (4-connected background regions not reaching the image edge): the dual of
    8-connected ink, so a 1 px diagonal stroke still closes a counter."""
    seen: set[Pixel] = set()
    count = 0
    for y in range(h):
        for x in range(w):
            if (x, y) in lit or (x, y) in seen:
                continue
            count_edge = False
            stack = [(x, y)]
            seen.add((x, y))
            while stack:
                cx, cy = stack.pop()
                if cx in (0, w - 1) or cy in (0, h - 1):
                    count_edge = True
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    q = (cx + dx, cy + dy)
                    if 0 <= q[0] < w and 0 <= q[1] < h and q not in lit and q not in seen:
                        seen.add(q)
                        stack.append(q)
            count += not count_edge
    return count


def outline_topology(glyph_set, glyph_name: str, scale: float, size: tuple[int, int],
                     origin: tuple[float, float], samples: int = 16):
    """How many separate pieces the glyph's outline has, as designed (no hinting): the outline is
    sampled samples x samples times per pixel with TrueType's non-zero winding rule, and two samples
    belong to one piece if they touch (8-connected), so an accent 1/4 px from its letter is still
    its own piece and Plex's fraction slash, drawn with a gap, is two. Only the count is used:
    hinting moves accents and bars by up to about 1 px, so these pixels do not line up with the
    1-bit drawing (an earlier try that used them thickened Roboto's macrons). Also returns how many
    counters of at least 2 square pixels it encloses (smaller ones may close up at this size), to
    catch a gap in a loop, which leaves the piece count alone. And, per piece, an (h, w) array of the
    share of each pixel it covers, the glyph placed at origin (pen x, baseline y): only used to tell
    which piece a column mostly belongs to (thin_stems), never to place pixels."""
    import numpy as np
    from fontTools.pens.basePen import BasePen
    from scipy import ndimage

    class Edges(BasePen):
        # Curves are cut into 8 straight pieces each: at these sizes the error is far below the
        # 1/16 px sampling step.
        def __init__(self, gs):
            super().__init__(gs)
            self.edges: list[tuple[tuple[float, float], tuple[float, float]]] = []
            self.start = self.last = (0.0, 0.0)

        def _moveTo(self, p):
            self.start = self.last = p

        def _lineTo(self, p):
            self.edges.append((self.last, p))
            self.last = p

        def _qCurveToOne(self, p1, p2):
            p0 = self.last
            for i in range(1, 9):
                t = i / 8
                self._lineTo(tuple((1 - t) ** 2 * a + 2 * (1 - t) * t * b + t * t * c for a, b, c in zip(p0, p1, p2)))

        def _curveToOne(self, p1, p2, p3):
            p0 = self.last
            for i in range(1, 9):
                t = i / 8
                self._lineTo(tuple((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d
                                   for a, b, c, d in zip(p0, p1, p2, p3)))

        def _closePath(self):
            if self.last != self.start:
                self._lineTo(self.start)

        _endPath = _closePath

    pen = Edges(glyph_set)
    glyph_set[glyph_name].draw(pen)
    w, h = size
    if not pen.edges:
        return 0, 0, []
    e = np.array(pen.edges, dtype=float)  # (n, 2 points, x/y) in font units, y up
    x0, y0 = origin[0] + e[:, 0, 0] * scale, origin[1] - e[:, 0, 1] * scale
    x1, y1 = origin[0] + e[:, 1, 0] * scale, origin[1] - e[:, 1, 1] * scale
    ys = (np.arange(h * samples) + 0.5) / samples
    Y = ys[:, None]
    # An edge crosses a sample row if the row lies in [top, bottom) of the edge (half-open, so a
    # vertex shared by two edges counts once); its direction gives the winding.
    crosses = ((y0 <= Y) & (Y < y1)) | ((y1 <= Y) & (Y < y0))
    rows, cols = np.nonzero(crosses)
    t = (ys[rows] - y0[cols]) / (y1[cols] - y0[cols])
    xc = x0[cols] + t * (x1[cols] - x0[cols])
    direction = np.where(y1[cols] > y0[cols], 1, -1)
    # Sample i of a row is at x = (i + 0.5) / samples: a crossing at xc winds every sample right of
    # it, starting at the first index i with (i + 0.5) / samples > xc.
    first = np.clip(np.floor(xc * samples - 0.5).astype(int) + 1, 0, w * samples)
    diff = np.zeros((h * samples, w * samples + 1), dtype=int)
    np.add.at(diff, (rows, first), direction)
    inside = np.cumsum(diff, axis=1)[:, : w * samples] != 0
    labels, count = ndimage.label(inside, structure=np.ones((3, 3), dtype=int))
    shares = [(labels == k).reshape(h, samples, w, samples).mean(axis=(1, 3)) for k in range(1, count + 1)]
    # Counters: background regions (4-connected, the dual of 8-connected ink) off the image edge.
    background, n = ndimage.label(~inside)
    edge = set(np.unique(np.concatenate([background[0], background[-1], background[:, 0], background[:, -1]])))
    sizes = np.bincount(background.ravel(), minlength=n + 1)
    counters = sum(1 for k in range(1, n + 1) if k not in edge and sizes[k] >= 2 * samples * samples)
    return int(count), counters, shares


def bridge(lit: set[Pixel], coverage, keep: float):
    """The cheapest path of unlit pixels joining two pieces of `lit`, through pixels the hinted
    anti-aliased drawing (`coverage`, aligned with the 1-bit drawing) covers at least `keep`, a
    pixel costing less the more it is covered; None if no two pieces can be joined that way."""
    import heapq
    w, h = coverage.size
    cov = coverage.load()
    ink = pieces(lit)
    if len(ink) < 2:
        return None
    which = {q: i for i, piece in enumerate(ink) for q in piece}
    best = None
    for i, source in enumerate(ink):
        dist = {q: 0.0 for q in source}
        back: dict[Pixel, Pixel] = {}
        heap = [(0.0, q) for q in source]
        heapq.heapify(heap)
        while heap:
            d, q = heapq.heappop(heap)
            if d > dist.get(q, float("inf")) or (best and d >= best[0]):
                continue
            if which.get(q, i) != i:
                path, r = [], back[q]
                while r in back:
                    path.append(r)
                    r = back[r]
                best = (d, path)
                break
            for dx, dy in NEIGHBOURS:
                r = (q[0] + dx, q[1] + dy)
                if not (0 <= r[0] < w and 0 <= r[1] < h):
                    continue
                if r in lit:
                    step = 0.0
                elif cov[r] >= keep * 255:
                    step = 1.0 + 4.0 * (1.0 - cov[r] / 255)
                else:
                    continue
                if d + step < dist.get(r, float("inf")):
                    dist[r] = d + step
                    back[r] = q
                    heapq.heappush(heap, (d + step, r))
    return best[1] if best else None


def join_breaks(mono, coverage, outline_count: int, keep: float = 0.35):
    """Fill the gaps FreeType's 1-bit drawing leaves in a stroke. A break is there when the 1-bit
    glyph has more pieces than its outline (outline_piece_count) and two of its pieces are joined by
    pixels the hinted anti-aliased drawing covers at least `keep` (35 %): the cheapest such path is
    lit, until the counts agree or no such path is left. Pieces the outline also has apart (accents,
    Plex's broken fraction slash) are never joined: the counts agree. Returns the image and the
    pixels added."""
    lit = lit_pixels(mono)
    added: set[Pixel] = set()
    while len(pieces(lit)) > outline_count:
        path = bridge(lit, coverage, keep)
        if not path:
            break
        lit |= set(path)
        added |= set(path)
    out = mono.copy()
    o = out.load()
    for x, y in added:
        o[x, y] = 1
    return out, added


def broken(lit: set[Pixel], coverage, outline_count: int, keep: float = 0.35) -> bool:
    """A break join_breaks would fill is left (the check after --thin)."""
    return len(pieces(lit)) > outline_count and bridge(lit, coverage, keep) is not None


def align_rows(mono, coverage, ratio: float = 1.2, reach: int = 2):
    """Move the 1-bit glyph up or down to the rows of the hinted anti-aliased drawing (beta 1.0.112).

    FreeType's 1-bit hinting draws some glyphs of IBM Plex Mono Var one row higher than its
    anti-aliased hinting does, at every weight tried (200-400): 61 glyphs at wght 250, among them
    i j and most accented capitals and small letters. The anti-aliased drawing is the one that agrees
    with the base letter: at 250 the 1-bit 'O' sits on the baseline, but the 'O' of 'Ò' (a composite
    of O at offset 0,0, without instructions of its own) one row above it; both anti-aliased drawings
    have the same rows. The glyph is moved by the dy (up to `reach` rows) under which its lit pixels
    collect the most anti-aliased coverage, if that is more than `ratio` times the coverage where it
    was drawn. Measured on Plex: glyphs left alone score exactly as drawn (ratio 1.00), lifted ones
    1.4 to 4.4 times more one row down. Returns the image and dy (rows down; 0 if not moved)."""
    from PIL import Image
    w, h = mono.size
    px, cov = mono.load(), coverage.load()
    lit = [(x, y) for y in range(h) for x in range(w) if px[x, y]]
    if not lit:
        return mono, 0

    def score(dy: int) -> float:
        return sum(cov[x, y + dy] for x, y in lit if 0 <= y + dy < h)

    scores = {dy: score(dy) for dy in range(-reach, reach + 1)}
    best = max(scores, key=lambda dy: (scores[dy], -abs(dy)))
    if best == 0 or scores[best] <= ratio * scores[0]:
        return mono, 0
    out = Image.new("1", mono.size, 0)
    o = out.load()
    for x, y in lit:
        # The canvas has a PPEM-row margin above and below the line, so no ink leaves it.
        o[x, y + best] = 1
    return out, best


def dropped(lit: set[Pixel], coverage, keep: float = 0.25) -> list[Pixel]:
    """Pixels the 1-bit drawing left out (beta 1.0.112; Eugene on 1.0.110: "blex is now missing
    pixels, in particular at the top and the bottom of characters"): the hinted anti-aliased drawing
    covers the pixel at least `keep` (25 %) and the 1-bit drawing has nothing in its row within one
    column of it. One column either way because 1-bit hinting may move a whole stem a column (Plex's
    u at wght 200: its left stem one column right of the anti-aliased one); no row either way because
    both hint the same rows (align_rows first). Such a pixel is the end of a stroke (a stem's top or
    bottom row, a tapered tip) or a stroke left out whole. A bar 1 px short at one end is not seen
    (its neighbour is lit); --weight keeps bars whole (see the module notes)."""
    w, h = coverage.size
    cov = coverage.load()
    return [(x, y) for y in range(h) for x in range(w)
            if cov[x, y] >= keep * 255 and not any((x + dx, y) in lit for dx in (-1, 0, 1))]


def restore_ends(mono, coverage, keep: float = 0.25):
    """Light the pixels `dropped` finds that touch the ink (8-connected), one at a time, the best
    covered first, until none is left: stroke ends FreeType's 1-bit drawing cut short come back
    as the anti-aliased drawing has them. A dropped pixel has no lit pixel in its row within one
    column (and once one is lit, its row neighbours stop being dropped), so this never makes a run
    2 px wide, a 2 px bar or a 2x2 block: strokes stay 1 px. Returns the image and the pixels added."""
    lit = lit_pixels(mono)
    cov = coverage.load()
    added: set[Pixel] = set()
    while True:
        touching = [p for p in dropped(lit, coverage, keep)
                    if any((p[0] + dx, p[1] + dy) in lit for dx, dy in NEIGHBOURS)]
        if not touching:
            break
        changed = False
        for x, y in sorted(touching, key=lambda p: (-cov[p], p[1], p[0])):
            if not any((x + dx, y) in lit for dx in (-1, 0, 1)):  # still dropped after this round's adds
                lit.add((x, y))
                added.add((x, y))
                changed = True
        if not changed:
            break
    out = mono.copy()
    o = out.load()
    for x, y in added:
        o[x, y] = 1
    return out, added


def thin_stems(mono, coverage, min_rows: int = 3, shares=None):
    """Vertical stems drawn exactly 2 px wide (the same 2 lit columns on >= min_rows consecutive
    rows) keep one column: the one with more anti-aliased coverage over those rows.

    A cut is made only where it keeps every stroke joined (1.0.107; 1.0.106 cut W's and w's inner
    strokes off and split x and M): after it, the lit pixels around each removed pixel (its 3x3
    block) must still be one 8-connected group, so a stroke that touched only the removed column
    keeps its link; and the glyph must keep its number of pieces and of counters. If the column with
    less coverage cannot go, the other is tried; if neither can, the run stays 2 px (two 1 px strokes
    meeting, as in W's middle peak and x's crossing). A column that alone goes on past both ends of
    the run is the stem and is kept (1.0.109).

    Two marks, not one stem (1.0.110, IBM Plex Mono ExtraLight's '"': its 1-bit hinting draws the two
    marks in touching columns): when `shares` (outline_topology) says the two columns belong mostly to
    different pieces of the outline, nothing is cut; each mark is drawn instead in the column where the
    hinted anti-aliased drawing covers it most, if those two columns are apart. Returns the image and
    the runs kept 2 px."""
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
    lit = lit_pixels(mono)
    before = (len(pieces(lit)), holes(lit, w, h))

    def owner(col: int, rows: list[int]) -> int | None:
        # The outline piece covering this column most over these rows (None: no piece reaches it).
        if not shares:
            return None
        totals = [sum(float(sh[y, col]) for y in rows) for sh in shares]
        return totals.index(max(totals)) if max(totals) > 0 else None

    def joined_after(cut: set[Pixel]) -> bool:
        rest = lit - cut
        for x, y in cut:
            around = {(x + dx, y + dy) for dx, dy in NEIGHBOURS} & rest
            if len(pieces(around)) != 1:
                return False
        return (len(pieces(rest)), holes(rest, w, h)) == before

    kept: list[tuple[int, list[int]]] = []
    for c, ys in sorted(pairs.items()):
        group = [ys[0]]
        for y in ys[1:] + [None]:
            if y is not None and y == group[-1] + 1:
                group.append(y)
                continue
            a, b = owner(c, group), owner(c + 1, group)
            if len(group) >= min_rows and a is not None and b is not None and a != b:
                # Two marks drawn touching: each goes where the anti-aliased drawing has it most, within
                # a column of the run, if that leaves a column between them; else they stay as drawn.
                best = lambda piece, cols: max(cols, key=lambda x: (sum(float(shares[piece][yy, x]) * cov[x, yy] for yy in group), -abs(x - c)))
                ca, cb = best(a, [c - 1, c]), best(b, [c + 1, c + 2])
                if cb - ca >= 2 and 0 <= ca and cb < w:
                    lit -= {(x, yy) for x in (c, c + 1) for yy in group}
                    lit |= {(x, yy) for x in (ca, cb) for yy in group}
                else:
                    kept.append((c, list(group)))
            elif len(group) >= min_rows:
                left = sum(cov[c, yy] for yy in group)
                right = sum(cov[c + 1, yy] for yy in group)
                order = (c + 1, c) if left >= right else (c, c + 1)
                # A column that alone goes on past both ends of the run (the other past neither) is
                # a stem going through, the other a stroke branching off (Roboto ExtraLight's M: its
                # left stem and the start of the diagonal): only the branch may go, else the stem
                # would jog sideways. An end both columns go on past (a bar, J's top) tells nothing.
                def alone(col: int, other: int) -> int:
                    return sum((col, yy) in lit and (other, yy) not in lit for yy in (group[0] - 1, group[-1] + 1))
                if {alone(c, c + 1), alone(c + 1, c)} == {0, 2}:
                    order = (c + 1,) if alone(c, c + 1) == 2 else (c,)
                for drop in order:
                    cut = {(drop, yy) for yy in group}
                    if cut <= lit and joined_after(cut):
                        lit -= cut
                        break
                else:
                    kept.append((c, list(group)))
            if y is not None:
                group = [y]
    out = mono.copy()
    o = out.load()
    for y in range(h):
        for x in range(w):
            o[x, y] = 1 if (x, y) in lit else 0
    return out, kept


def code_ranges(text: str) -> list[int]:
    """'0x20-0x7E,0xA0-0x17F,0x2122' -> the code points, in order (argparse type for --ranges)."""
    codes: list[int] = []
    for part in text.split(","):
        lo, _, hi = part.strip().partition("-")
        first, last = int(lo, 0), int(hi or lo, 0)
        if last < first:
            raise argparse.ArgumentTypeError(f"range {part!r} runs backwards")
        codes += range(first, last + 1)
    if len(set(codes)) != len(codes):
        raise argparse.ArgumentTypeError("ranges overlap")
    return codes


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("font", type=Path)
    ap.add_argument("ppem", type=int)
    ap.add_argument("out", type=Path)
    ap.add_argument("--first", type=lambda v: int(v, 0), default=0x20)
    ap.add_argument("--last", type=lambda v: int(v, 0), default=0x7E)
    ap.add_argument("--ranges", type=code_ranges,
                    help="code points to draw instead of --first..--last, e.g. 0x20-0x7E,0xA0-0x17F,0x2122")
    ap.add_argument("--cell", type=int, help="fixed advance in pixels for a monospace outline font")
    ap.add_argument("--thin", action="store_true", help="draw 2 px vertical stems 1 px wide")
    ap.add_argument("--weight", type=float, help="weight on a variable font's wght axis (e.g. 200)")
    ap.add_argument("--restore", action="store_true",
                    help="put the glyph on the anti-aliased drawing's rows and light the stroke ends it covers")
    args = ap.parse_args()
    from fontTools.ttLib import TTFont
    from PIL import Image, ImageDraw, ImageFont

    tt_font = TTFont(str(args.font))
    covered = set(tt_font.getBestCmap())
    font = ImageFont.truetype(str(args.font), args.ppem)
    location = None
    if args.weight is not None:
        # Every axis at its default except wght (Pillow takes one value per axis, in fvar order).
        axes = tt_font["fvar"].axes if "fvar" in tt_font else []
        if not any(a.axisTag == "wght" for a in axes):
            sys.exit(f"--weight: {args.font.name} has no wght axis")
        wght = next(a for a in axes if a.axisTag == "wght")
        if not wght.minValue <= args.weight <= wght.maxValue:
            sys.exit(f"--weight {args.weight}: the wght axis runs {wght.minValue}-{wght.maxValue}")
        font.set_variation_by_axes([args.weight if a.axisTag == "wght" else a.defaultValue for a in axes])
        location = {"wght": args.weight}
    ascent, descent = font.getmetrics()
    # Dogica's hhea and OS/2 tables store the descent as +100 instead of -100 (2026-12-18): FreeType then reports -1. A
    # descent below the baseline is never negative in a BDF, so take its size.
    descent = abs(descent)
    pad = args.ppem  # room for ink outside the advance (negative side bearings, descenders)
    records: list[str] = []
    fractional = []
    # A bitmap strike at this size is what FreeType draws (both modes): the designer's pixels.
    strike = "EBLC" in tt_font and any(s.bitmapSizeTable.ppemY == args.ppem for s in tt_font["EBLC"].strikes)
    outline = not strike and ("glyf" in tt_font or "CFF " in tt_font)
    if args.thin and not outline:
        sys.exit("--thin needs an outline font drawn from its outlines (this size is a bitmap strike)")
    glyph_set, glyph_names = tt_font.getGlyphSet(location=location), tt_font.getBestCmap()
    scale = args.ppem / tt_font["head"].unitsPerEm
    joined: list[str] = []
    kept_wide: list[str] = []
    unjoined: list[str] = []
    apart: list[str] = []
    open_counters: list[str] = []
    moved: list[str] = []
    restored: list[str] = []
    off_rows: list[str] = []
    missing: list[str] = []
    if args.restore and not outline:
        sys.exit("--restore needs an outline font drawn from its outlines (this size is a bitmap strike)")
    codes = args.ranges if args.ranges is not None else list(range(args.first, args.last + 1))
    if args.cell:
        # A monospace font: every glyph has one advance in design units (hinting rounds it to 8 or
        # 9 px per glyph at 14 px, so the check is on the font's hmtx, not on the drawn lengths).
        tt = TTFont(str(args.font))
        cmap, hmtx = tt.getBestCmap(), tt["hmtx"]
        units = {hmtx[cmap[c]][0] for c in codes if 0x21 <= c <= 0x7E and c in cmap}
        if len(units) != 1:
            sys.exit(f"--cell: {args.font.name} is not monospaced (advances {sorted(units)} units)")
    for code in codes:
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
        # Printable ASCII as itself, anything else as its code point (the console may be cp1252).
        label = ch if 0x21 <= code <= 0x7E else f"U+{code:04X}"
        if outline:
            # The same glyph anti-aliased, hinted as FreeType draws it at this size (so it lines up
            # with the 1-bit drawing; --thin keeps the column it covers more), and the number of
            # pieces its outline has.
            coverage = Image.new("L", img.size, 0)
            smooth = ImageDraw.Draw(coverage)
            smooth.fontmode = "L"
            smooth.text((pad, pad), ch, font=font, fill=255)
            outline_count, outline_counters, shares = outline_topology(glyph_set, glyph_names[code], scale, img.size,
                                                                       (pad, pad + ascent))
            if args.restore:
                # First the rows (align_rows), then the stroke ends the 1-bit drawing cut off.
                img, dy = align_rows(img, coverage)
                if dy:
                    moved.append(f"{label} {dy:+d}")
                img, ends = restore_ends(img, coverage)
                if ends:
                    restored.append(f"{label} +{len(ends)}")
            img, added = join_breaks(img, coverage, outline_count)
            if added:
                joined.append(f"{label} +{len(added)}")
            if args.thin:
                img, kept = thin_stems(img, coverage, shares=shares)
                if kept:
                    kept_wide.append(f"{label} x{len(kept)}")
            # No break may be left (thin_stems refuses cuts that would make one).
            final = lit_pixels(img)
            if broken(final, coverage, outline_count):
                unjoined.append(label)
            elif len(pieces(final)) > outline_count:
                # More pieces than the outline but nothing the hinted drawing covers 35 % joins them:
                # hinting itself opened the gap. Listed for a look; not changed.
                apart.append(f"{label} {len(pieces(final))}/{outline_count}")
            if holes(final, *img.size) < outline_counters:
                # A counter of the outline (2 px or more) is open or filled in the drawing.
                open_counters.append(f"{label} {holes(final, *img.size)}/{outline_counters}")
            # Missing pixels (1.0.112): rows the anti-aliased drawing has the glyph on, and stroke
            # ends it covers. Reported for every outline font; with --restore the build stops on one.
            if align_rows(img, coverage)[1]:
                off_rows.append(label)
            gone = dropped(final, coverage)
            if gone:
                missing.append(f"{label} {len(gone)}")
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
    if unjoined:
        sys.exit(f"strokes still broken in {len(unjoined)} glyphs: {' '.join(unjoined)}")
    if args.restore and (off_rows or missing):
        sys.exit(f"pixels still missing: off the anti-aliased rows in {len(off_rows)} glyphs: {' '.join(off_rows)}; "
                 f"stroke pixels dropped in {len(missing)} glyphs (pixels): {' '.join(missing)}")
    if strike:
        print(f"bitmap strike at {args.ppem} px: glyphs as the font's designer drew them")
    if joined:
        print(f"gaps joined in {len(joined)} glyphs (pixels added): {' '.join(joined)}")
    if kept_wide:
        print(f"2 px runs kept where two strokes meet, in {len(kept_wide)} glyphs: {' '.join(kept_wide)}")
    if apart:
        print(f"more pieces than the outline, no covered path to join (pieces/outline): {' '.join(apart)}")
    if open_counters:
        print(f"fewer counters than the outline (drawing/outline): {' '.join(open_counters)}")
    if moved:
        print(f"moved to the anti-aliased drawing's rows in {len(moved)} glyphs (rows down): {' '.join(moved)}")
    if restored:
        print(f"stroke ends restored in {len(restored)} glyphs (pixels): {' '.join(restored)}")
    if not args.restore and (off_rows or missing):
        print(f"not on the anti-aliased drawing's rows: {len(off_rows)} glyphs: {' '.join(off_rows)}")
        print(f"stroke pixels the anti-aliased drawing covers, dropped: {len(missing)} glyphs (pixels): {' '.join(missing)}")
    name = args.font.stem
    args.out.write_text("\n".join([
        "STARTFONT 2.1", f"FONT -{name}{f'-wght{args.weight:g}' if location else ''}-{args.ppem}px", f"SIZE {args.ppem} 75 75",
        f"FONTBOUNDINGBOX {args.ppem * 2} {ascent + descent} 0 {-descent}",
        f"COMMENT Rasterised by scripts/pixel-font-to-bdf.py from {args.font.name} at {args.ppem} px (FreeType mono)"
        + (f", weight {args.weight:g}" if location else "") + (", 2 px stems drawn 1 px" if args.thin else "")
        + (", rows and stroke ends as the anti-aliased drawing has them" if args.restore else ""),
        "STARTPROPERTIES 2", f"FONT_ASCENT {ascent}", f"FONT_DESCENT {descent}", "ENDPROPERTIES",
        f"CHARS {len(records)}", *records, "ENDFONT", ""]), encoding="ascii")
    print(f"{args.out}: {len(records)} glyphs, ascent {ascent}, descent {descent}, grid {grid_size(args.font)} px")


if __name__ == "__main__":
    main()
