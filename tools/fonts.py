#!/usr/bin/env python3
"""Writes src/285-fonts.js: the panel's fonts, cut down to the characters it can show, as data in the script itself. The
Latin is there as font files, the Chinese as dots, of which src/286-font-build.js makes the faces.

    python3 tools/fonts.py [<game text>...] [--fonts folder]

It takes the characters of the script's own text (src/), of the everyday Chinese (EVERYDAY) and of the game's texts.
<game text>: files with the game's words (its app.js, lang/lang-zh-Hans.*.js and lang-en.*.js), so every name in them is
  there. Without any, all characters the file has now stay
--fonts: where the sources (SOURCES) lie, anywhere below it; what is not there is downloaded into it

Needs Python 3 with fonttools and brotli. Run it again when tests/fonts.test.mjs finds a character missing, or a new game
build brings new names; then node build.mjs.
"""
import argparse
import base64
import hashlib
import io
import re
import textwrap
import urllib.request
import zipfile
from pathlib import Path

from fontTools import subset
from fontTools.colorLib.builder import buildCOLR, buildCPAL
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables.otTables import PaintFormat

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'src/285-fonts.js'
# Each source: where it is, itself or in a zip, and its own sha256
FUSION, JERSEY10, JERSEY15 = 'fusion-pixel-12px-proportional-zh_hans.ttf.woff2', 'Jersey10-Regular.ttf', 'Jersey15-Regular.ttf'
SOURCES = {
    FUSION: ('https://github.com/TakWolf/fusion-pixel-font/releases/download/2026.11.10/fusion-pixel-font-12px-proportional-ttf.woff2-v2026.11.10.zip',
             '36af87a9bfee40173d7eff551558f02258a98304b1ec74dab4773e9931682fc7'),
    JERSEY10: ('https://raw.githubusercontent.com/google/fonts/3c5464b4dc90bd091348526b68428650ece8e13e/ofl/jersey10/Jersey10-Regular.ttf',
               'db9cbd091617048a145d249daa2b815fe7083be6ab66ac26626e21a4e01c3e82'),
    JERSEY15: ('https://raw.githubusercontent.com/google/fonts/0219b6a510161b719c2c44d639ef1628d02ee466/ofl/jersey15/Jersey15-Regular.ttf',
               'dbe00479d62bb3b9fcf0d28f88a021ffc4bd7b01d6ad5c6f74b5fa371bb210ed'),
}
# The 2500 characters in most use (现代汉语常用字表, 1988, its first part) and the punctuation and signs of GB 2312 (its
# rows 1 and 3), so that new words rarely need this tool
EVERYDAY = {ord(c) for c in (ROOT / 'tools/everyday.txt').read_text('utf-8') if c >= ' '} | {
    ord(bytes((0xA0 + row, 0xA0 + cell)).decode('gb2312')) for row in (1, 3) for cell in range(1, 95)}
# Each glyph is also a colour layer of itself, in the text's colour (COLR version 1): Windows then draws it without
# ClearType, whose colour fringes blur every upright of a pixel font, and on whole pixels wherever the text starts.
# Browsers that do not know the table draw the plain glyphs, and so do Apple's, where the script hides it. The Chinese
# faces get theirs as the script builds them (src/286-font-build.js)
COLOUR = True

# What the font files draw, in every family; the rest is Fusion Pixel's, as dots
LATIN = {*range(0x20, 0x7F), *range(0xA0, 0x180), *map(ord, '–—‘’“”…−₽≈≤≥±')}
# Characters of the script's own text the sources lack: a row of dots a line, the last one on the row told (0: standing
# on the baseline). The advance is the drawing and a dot
ART = {
    'jersey10': {
        '₽': (0, '.######. .####### .##...## .##...## .##...## ######## #######. .##..... ######.. .##.....'),
        '≈': (1, '.###..# ####### #..###. ....... .###..# ####### #..###.'),
        '≥': (0, '##..... .###... ...###. ....### ...###. .###... ##..... ....... ####### #######'),
        '±': (0, '..##.. ..##.. ###### ###### ..##.. ..##.. ...... ###### ######'),
    },
    'jersey15': {
        '₽': (0, '..########... ..#########.. ..##########. ..###...####. ..###....###. ..###....###. ..###...####. '
                 '.###########. .##########.. .#########... ..###........ .########.... .########.... ..###........ ..###........'),
        '≈': (1, '..####...##. .######.###. .##########. .###.######. .##...####.. ............ ............ '
                 '..####...##. .######.###. .##########. .###.######. .##...####..'),
        '≥': (0, '.###........ .######..... ...######... ......#####. ......#####. ...######... .######..... .###........ '
                 '............ .##########. .##########. .##########.'),
        '±': (0, '.....###..... .....###..... .....###..... .###########. .###########. .###########. .....###..... '
                 '.....###..... .....###..... ............. .###########. .###########. .###########.'),
    },
    'fusion12': {
        '₽': (0, '.#####. .#....# .#....# .#....# ######. .#..... ####... .#..... .#.....'),
        '≈': (1, '.#..# #.#.# #..#. ..... .#..# #.#.# #..#.'),
        '≥': (0, '##... ..##. ....# ..##. ##... ..... #####'),
        '−': (3, '#####'),
        '✓': (1, '..........# .........## ........##. .#.....##.. .##...##... ..##.##.... ...###..... ....#......'),
        '✦': (-1, '.....#..... .....#..... ....###.... ....###.... ..#######.. ########### ..#######.. ....###.... '
                  '....###.... .....#..... .....#.....'),
    },
}
for drawn in ART.values():
    if '≥' in drawn:
        bottom, rows = drawn['≥']
        drawn['≤'] = (bottom, ' '.join(row[::-1] for row in rows.split()))
# CC Quiet's own Latin: Fusion Pixel sets these as wide as a Chinese character, which tears English words and the texts'
# " · " apart; here with (dots before, dots after) their ink
NARROW = {'·': (1, 1), '‘': (0, 1), '’': (0, 1), '“': (0, 1), '”': (0, 1)}


SCRIPT = """  // ---------- The panel's fonts ----------
  // Written by tools/fonts.py: change that file, not this one. Only the characters this script and the game's Chinese and
  // English texts use. Four families, each with its Latin and digits (LATIN_RANGE) as a font file here: CC Quiet Fusion
  // Pixel 12px, CC Words and CC Fig Jersey 10, CC Title Jersey 15. All else is Fusion Pixel's, once for all of them, as
  // dots: 286-font-build.js makes the faces of it. A few missing symbols were drawn for them.
  //
  // The font data below is not under this script's MIT License but under the SIL Open Font License, Version 1.1:
  // Fusion Pixel Font, Copyright (c) 2022, TakWolf (https://takwolf.com), https://github.com/TakWolf/fusion-pixel-font
  // with parts of: Ark Pixel Font, Copyright (c) 2021, TakWolf (https://takwolf.com)
  //   Cubic 11; JF Dot M+H 12, Copyright(c) 2005 M+ FONTS PROJECT; M+ BITMAP FONTS, Copyright (C) 2002-2004 COZ
  // Jersey 10 and Jersey 15, Copyright 2023 The Soft Type Project Authors (https://github.com/scfried/soft-type-jersey)
  // Each one's own license file: https://github.com/SeaL773/pokecatch-tools/tree/main/licenses/fonts
  //
%OFL%
%DATA%
"""


def source(folder, name):
    """A source's path, downloaded first when the folder lacks it"""
    url, digest = SOURCES[name]
    path = next(folder.rglob(name), None)
    if not path:
        print('downloading', url)
        with urllib.request.urlopen(url, timeout=120) as answer:
            data = answer.read()
        if url.endswith('.zip'):
            with zipfile.ZipFile(io.BytesIO(data)) as packed:
                data = packed.read(next(n for n in packed.namelist() if n.endswith(name)))
        if hashlib.sha256(data).hexdigest() != digest:
            raise SystemExit(f'{url} is not the file this tool was made for')
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / name
        path.write_bytes(data)
    elif hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise SystemExit(f'{path} is not the file this tool was made for: remove it and run this again')
    return path


def present():
    """The characters the written file has as dots"""
    data = base64.b64decode(re.search(r'FONT_DOTS = `([^`]+)`', OUT.read_text('utf-8'))[1])
    bits, at, code, codes = int.from_bytes(data, 'big'), len(data) * 8, 0, set()

    def read(n):
        nonlocal at
        at -= n
        return bits >> at & (1 << n) - 1

    for _ in range(read(16)):
        code = code + 1 if read(1) else read(16)
        codes.add(code)
        read(4)
        if w := read(4):
            h = read(4)
            read(8 + w * h)
    return codes


def dots(glyph, glyf, dot):
    """The dots a glyph inks, each by its lower left corner: what outline takes"""
    points, ends, _ = glyph.getCoordinates(glyf)
    ink, first = set(), 0
    for end in ends:
        loop = points[first:end + 1]
        first = end + 1
        # Every upright edge turns the dots to its right, so those within an odd number of loops stay
        for (x, y), (to, up) in zip(loop, [*loop[1:], loop[0]]):
            if x == to:
                for row in range(min(y, up) // dot, max(y, up) // dot):
                    ink ^= {(column, row) for column in range(x // dot, glyph.xMax // dot)}
    return ink


def drawn(bottom, rows):
    """A drawing (ART) as dots, and its advance"""
    rows = rows.split()
    return {(x, bottom + len(rows) - 1 - i) for i, row in enumerate(rows) for x, c in enumerate(row) if c == '#'}, max(map(len, rows)) + 1


def packed(path, chars, dot, art):
    """A source's characters as the dots 286-font-build.js reads, and which it has. In bits: how many there are (16);
    then for each, in the order of their codes, 1 when its code is the one after the last, else 0 and the code (16); its
    advance (4); how many dots wide its ink is (4), and unless that is 0, how high (4), the empty columns to its left (4),
    the rows it stands above the third under the baseline (4), and its dots, row by row from the top"""
    font = TTFont(path)
    glyf, hmtx, cmap = font['glyf'], font['hmtx'], font.getBestCmap()
    has = sorted(c for c in chars if c in cmap or chr(c) in art)
    bits, last = [f'{len(has):016b}'], None
    for c in has:
        if chr(c) in art:
            ink, wide = drawn(*art[chr(c)])
        else:
            glyph = glyf[cmap[c]]
            ink, wide = dots(glyph, glyf, dot) if glyph.numberOfContours else set(), hmtx[cmap[c]][0] // dot
        bits.append('1' if last is not None and c == last + 1 else f'0{c:016b}')
        last = c
        if not ink:
            bits.append(f'{wide:04b}0000')
            continue
        (left, right), (low, high) = ((min(v), max(v)) for v in zip(*ink))
        w, h = right - left + 1, high - low + 1
        assert max(wide, w, h, left, low + 3) < 16 and min(left, low + 3) >= 0 and high < 13 and right < 12, f'{chr(c)} is too large'
        bits += [f'{n:04b}' for n in (wide, w, h, left, low + 3)]
        bits += ['1' if (x, y) in ink else '0' for y in range(high, low - 1, -1) for x in range(left, right + 1)]
    bits = ''.join(bits)
    bits += '0' * (-len(bits) % 8)
    return int(bits, 2).to_bytes(len(bits) // 8, 'big'), set(has)


def outline(ink, dot):
    """The outline of a drawing's dots: their outer edges, joined into loops, one point a corner"""
    edges = {}
    for x, y in ink:   # clockwise, as TrueType fills
        for beside, a, b in (((x - 1, y), (x, y), (x, y + 1)), ((x, y + 1), (x, y + 1), (x + 1, y + 1)),
                             ((x + 1, y), (x + 1, y + 1), (x + 1, y)), ((x, y - 1), (x + 1, y), (x, y))):
            if beside not in ink:
                edges.setdefault(a, []).append(b)
    pen = TTGlyphPen(None)
    while edges:
        loop = [next(iter(edges))]
        while True:
            at = loop[-1]
            to = edges[at].pop()
            if not edges[at]:
                del edges[at]
            if to == loop[0]:
                break
            loop.append(to)
        turns = [p for i, p in enumerate(loop) if not (loop[i - 1][0] == p[0] == loop[(i + 1) % len(loop)][0]
                                                       or loop[i - 1][1] == p[1] == loop[(i + 1) % len(loop)][1])]
        pen.moveTo((turns[0][0] * dot, turns[0][1] * dot))
        for x, y in turns[1:]:
            pen.lineTo((x * dot, y * dot))
        pen.closePath()
    return pen.glyph()


def face(path, family, chars, dot, size, height, art, features, narrow={}):
    """A source cut down to chars, as woff2, with the characters it has. dot: its units a dot; size: the dots an em takes,
    which makes a dot a whole number of pixels at the panel's font size; height: its dots above and below the baseline"""
    font = TTFont(path, recalcTimestamp=False)
    options = subset.Options(layout_features=features, hinting=False, notdef_outline=True, name_IDs=[0, 13, 14], name_languages=[0x409],
                             drop_tables=subset.Options().drop_tables + ['vhea', 'vmtx', 'gasp'])
    cut = subset.Subsetter(options)
    cut.populate(unicodes=chars)
    cut.subset(font)
    glyf, hmtx, cmap = font['glyf'], font['hmtx'], font.getBestCmap()
    for char, (before, after) in narrow.items():
        name = cmap[ord(char)]
        glyph = glyf[name]
        glyph.coordinates.translate((before * dot - glyph.xMin, 0))
        glyph.recalcBounds(glyf)
        hmtx[name] = (glyph.xMax + after * dot, glyph.xMin)
    for char, drawing in art.items():
        name, (ink, wide) = f'art{ord(char):04X}', drawn(*drawing)
        glyf[name] = outline(ink, dot)
        glyf[name].recalcBounds(glyf)
        hmtx[name] = (wide * dot, glyf[name].xMin)
        for table in font['cmap'].tables:
            if table.isUnicode():
                table.cmap[ord(char)] = name
    # The em alone changes, the outlines stay: that is a size-adjust every browser knows
    font['head'].unitsPerEm = round(size * dot)
    above, below = height
    font['hhea'].ascent = font['OS/2'].sTypoAscender = font['OS/2'].usWinAscent = above * dot
    font['hhea'].descent = font['OS/2'].sTypoDescender = -below * dot
    font['OS/2'].usWinDescent = below * dot
    font['hhea'].lineGap = font['OS/2'].sTypoLineGap = 0
    if COLOUR:
        # Only what has ink: a layer of nothing would be a broken glyph
        solid = {'Format': PaintFormat.PaintSolid, 'PaletteIndex': 0xFFFF, 'Alpha': 1.0}
        inked = [n for n in font.getGlyphOrder() if glyf[n].numberOfContours]
        font['COLR'] = buildCOLR({n: {'Format': PaintFormat.PaintGlyph, 'Glyph': n, 'Paint': solid} for n in inked}, version=1,
                                 glyphMap=font.getReverseGlyphMap())
        font['CPAL'] = buildCPAL([[(0, 0, 0, 1)]])
    for name_id, text in {1: family, 2: 'Regular', 4: family, 6: family.replace(' ', '')}.items():
        font['name'].setName(text, name_id, 3, 1, 0x409)
    font.flavor = 'woff2'
    data = io.BytesIO()
    font.save(data)
    assert not COLOUR or data.getvalue()[48] == 34, 'COLR is not the first table, where the script hides it from Apple'
    return data.getvalue(), set(font.getBestCmap())


def ranges(codes):
    """As a unicode-range"""
    spans = []
    for c in sorted(codes):
        if spans and c == spans[-1][1] + 1:
            spans[-1][1] = c
        else:
            spans.append([c, c])
    return ','.join(f'U+{a:X}' if a == b else f'U+{a:X}-{b:X}' for a, b in spans)


def main():
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument('texts', type=Path, nargs='*')
    args.add_argument('--fonts', type=Path, default=Path.home() / '.cache/pokecatch-tools-fonts')
    args = args.parse_args()
    texts = [*(p for p in sorted((ROOT / 'src').glob('*.js')) if p != OUT), *args.texts]
    used = {ord(c) for p in texts for c in p.read_text('utf-8') if c >= ' '} | LATIN | EVERYDAY | (set() if args.texts else present())
    made, has = {}, {}

    def make(key, name, *how, **more):
        made[key], has[key] = face(source(args.fonts, name), *how, **more)

    make('WORDS', JERSEY10, 'CC Words', LATIN, 75, 12, (13, 3), ART['jersey10'], ['tnum'])
    latin = has['WORDS']
    small = {char: drawing for char, drawing in ART['fusion12'].items() if ord(char) in latin}
    make('SMALL', FUSION, 'CC Quiet', latin, 100, 12, (13, 3), small, ['kern', 'calt'], narrow=NARROW)
    # The words' Latin again with the em of the original (18.6667 dots) and its height: the em is in the file, and no
    # descriptor all browsers know changes it for one FontFace
    make('FIG', JERSEY10, 'CC Fig', LATIN, 75, 56 / 3, (15, 5), ART['jersey10'], ['tnum'])
    # At 24px, where Fusion Pixel 12 has its dot on two pixels, Jersey 15 has it on one
    make('TITLE', JERSEY15, 'CC Title', LATIN, 50, 24, (26, 6), ART['jersey15'], ['tnum'])
    assert has['TITLE'] == latin == has['FIG'], 'the Latin faces differ in their characters'
    made['DOTS'], has['DOTS'] = packed(source(args.fonts, FUSION), used - latin, 100, ART['fusion12'])
    # The two faces of a family have no character in common, so no browser has to choose between them
    only = {'LATIN': ranges(latin), 'HAN': ranges(set(range(0x110000)) - latin)}
    base = {k: base64.b64encode(v).decode() for k, v in made.items()}
    data = '\n'.join(f'  const FONT_{k} = `\n' + '\n'.join(textwrap.wrap(v, 120)) + '`;' for k, v in base.items())
    data += ''.join(f"\n  const {k}_RANGE = '{v}';" for k, v in only.items())
    ofl = (ROOT / 'licenses/fonts/jersey-OFL.txt').read_text('utf-8').split('\n\n\n', 1)[1]
    OUT.write_text(SCRIPT.replace('%OFL%', textwrap.indent(ofl.strip(), '  // ', lambda line: True).replace(' \n', '\n'))
                   .replace('%DATA%', data), 'utf-8')
    print(f'{len(used)} characters; left to the system font:', ''.join(map(chr, sorted(used - has['DOTS'] - latin))) or 'none')
    for k, v in made.items():
        print(f'{k:6} {len(has[k]):5} characters {len(v):7} bytes {len(base[k]):7} of text')
    print(f'{OUT.relative_to(ROOT)}: {OUT.stat().st_size} bytes')


main()
