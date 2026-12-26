#!/usr/bin/env python3
"""Writes src/285-fonts.js: the panel's fonts, cut down to the characters it can show, as data in the script itself.

    python3 tools/fonts.py [<game text>...] [--fonts folder] [--css faces.css]

It takes the characters of the script's own text (src/), of the everyday Chinese (EVERYDAY) and of the game's texts.
<game text>: files with the game's words (its app.js, lang/lang-zh-Hans.*.js and lang-en.*.js), so every name in them is
  there. Without any, all characters the file has now stay
--fonts: where the sources (SOURCES) lie, anywhere below it; what is not there is downloaded into it
--css: the same faces as a stylesheet too, for a page without the script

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
# Browsers that do not know the table draw the plain glyphs, and so do Apple's, where the script hides it (SCRIPT)
COLOUR = True

# What both Latin faces draw in CC Words and CC Title; Fusion Pixel has the rest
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
  // Written by tools/fonts.py: change that file, not this one. Four families, each with only the characters this script
  // and the game's Chinese and English texts use. CC Quiet is Fusion Pixel 12px for everything; CC Words (Jersey 10) and
  // CC Title (Jersey 15) are Latin and digits alone, the stylesheet names CC Quiet after them for the rest; CC Fig is
  // Jersey 10 with Fusion Pixel's Chinese. A few missing symbols were drawn for them.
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
  // Family, data, which characters it is for (all by default), and how large it is drawn
  const FONTS = [
%FACES%
  ];
  // Read here, before the panel first draws, so it never shows in another font first. What the browser refuses is left to
  // the system's font. Apple's browsers draw a glyph whose colour layer is itself as a solid box (an iPhone, December
  // 2026): there the table of the layers, COLR, the first in each file's list (byte 48), goes by the number of one that
  // nothing reads, PCLT, and the plain glyphs are drawn
  function addFonts() {
    const read = new Map(), apple = /^Apple/.test(navigator.vendor);   // CC Quiet and CC Fig share the Chinese
    for (const [family, text, unicodeRange = 'U+0-10FFFF', sizeAdjust = '100%'] of FONTS) {
      try {
        if (!read.has(text)) {
          const raw = atob(text), bytes = new Uint8Array(raw.length);
          for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
          if (apple) bytes[48] = 21;
          read.set(text, bytes);
        }
        document.fonts.add(new FontFace(family, read.get(text), { unicodeRange, sizeAdjust }));
      } catch (err) { fault('fonts', err); }
    }
  }
  if (typeof FontFace === 'function') addFonts();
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
    """The characters the written file has"""
    data = re.search(r'FONT_HAN = `([^`]+)`', OUT.read_text('utf-8'))[1]
    return set(TTFont(io.BytesIO(base64.b64decode(data))).getBestCmap())


def outline(rows, bottom, dot):
    """The outline of a drawing: its dots' outer edges, joined into loops, one point a corner"""
    rows = rows.split()
    ink = {(x, bottom + len(rows) - 1 - i) for i, row in enumerate(rows) for x, c in enumerate(row) if c == '#'}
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
    return pen.glyph(), (max(map(len, rows)) + 1) * dot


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
    for char, (bottom, rows) in art.items():
        name = f'art{ord(char):04X}'
        glyf[name], advance = outline(rows, bottom, dot)
        glyf[name].recalcBounds(glyf)
        hmtx[name] = (advance, glyf[name].xMin)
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
    args.add_argument('--css', type=Path)
    args = args.parse_args()
    texts = [*(p for p in sorted((ROOT / 'src').glob('*.js')) if p != OUT), *args.texts]
    used = {ord(c) for p in texts for c in p.read_text('utf-8') if c >= ' '} | LATIN | EVERYDAY | (set() if args.texts else present())
    made, has = {}, {}

    def make(key, name, *how, **more):
        made[key], has[key] = face(source(args.fonts, name), *how, **more)

    kern = ['kern', 'calt']
    make('LATIN', JERSEY10, 'CC Words', LATIN, 75, 12, (13, 3), ART['jersey10'], ['tnum'])
    make('HAN', FUSION, 'CC Quiet', used, 100, 12, (13, 3), ART['fusion12'], kern, narrow=NARROW)
    # The words' Latin again with the em of the original (18.6667 dots) and its height: the em is in the file, and no
    # descriptor all browsers know changes it for one FontFace
    make('FIG', JERSEY10, 'CC Fig', LATIN, 75, 56 / 3, (15, 5), ART['jersey10'], ['tnum'])
    # At 24px, where Fusion Pixel 12 has its dot on two pixels, Jersey 15 has it on one
    make('TITLE', JERSEY15, 'CC Title', LATIN, 50, 24, (26, 6), ART['jersey15'], ['tnum'])
    assert has['TITLE'] == has['LATIN'] == has['FIG'], 'the Latin faces differ in their characters'
    # The two faces of CC Fig have no character in common, so no browser has to choose between them
    only = {'LATIN': ranges(has['LATIN']), 'HAN': ranges(set(range(0x110000)) - has['LATIN'])}
    # Each face is decoded on its own, so CC Words and CC Title are Latin alone and the stylesheet names CC Quiet after
    # them. Not so CC Fig: a Chinese unit beside a figure of 18.6667px has to come out at 12px, beside one of 37.3333px
    # at 24px. A browser without size-adjust draws it as large as the figure
    faces = [('CC Quiet', 'HAN', None, None), ('CC Words', 'LATIN', None, None), ('CC Title', 'TITLE', None, None),
             ('CC Fig', 'HAN', 'HAN', '64.2857%'), ('CC Fig', 'FIG', 'LATIN', None)]
    base = {k: base64.b64encode(v).decode() for k, v in made.items()}
    data = '\n'.join(f'  const FONT_{k} = `\n' + '\n'.join(textwrap.wrap(v, 120)) + '`;' for k, v in base.items())
    data += ''.join(f"\n  const {k}_RANGE = '{v}';" for k, v in only.items())
    table = '\n'.join(f"    ['{family}', FONT_{k}{f', {r}_RANGE' if r else ''}{f", '{size}'" if size else ''}]," for family, k, r, size in faces)
    ofl = (ROOT / 'licenses/fonts/jersey-OFL.txt').read_text('utf-8').split('\n\n\n', 1)[1]
    OUT.write_text(SCRIPT.replace('%OFL%', textwrap.indent(ofl.strip(), '  // ', lambda line: True).replace(' \n', '\n'))
                   .replace('%DATA%', data).replace('%FACES%', table), 'utf-8')
    if args.css:
        args.css.write_text(''.join(
            f'@font-face{{font-family:"{family}";src:url(data:font/woff2;base64,{base[k]}) format("woff2");font-display:block;'
            f'{f"unicode-range:{only[r]};" if r else ""}{f"size-adjust:{size};" if size else ""}}}\n' for family, k, r, size in faces), 'utf-8')
    print(f'{len(used)} characters; left to the system font:', ''.join(map(chr, sorted(used - has['HAN'] - has['LATIN']))) or 'none')
    for k, v in made.items():
        print(f'{k:12} {len(has[k]):5} characters {len(v):7} bytes of woff2 {len(base[k]):7} of text')
    print(f'{OUT.relative_to(ROOT)}: {OUT.stat().st_size} bytes')


main()
