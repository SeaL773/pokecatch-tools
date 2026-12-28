import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { brotliDecompressSync } from 'node:zlib';
import { source } from './source.mjs';

const from = source.indexOf("  // ---------- The panel's fonts"), to = source.indexOf("  // The game's own breakpoint");
const part = source.slice(from, to);
// The part run on its own up to the panel's first opening: the faces it adds, and what it notes as faults
function load(globals = {}, vendor = 'Google Inc.') {
  const faces = [], faults = [];
  const FontFace = class { constructor(family, data, { unicodeRange = 'U+0-10FFFF' } = {}) { Object.assign(this, { family, data, unicodeRange }); } };
  vm.runInNewContext(`${part}\nfontsNow(); fontsNow();`, { atob, Uint8Array, FontFace, window: { requestIdleCallback() {} }, navigator: { vendor }, document: { fonts: { add: (f) => faces.push(f) } }, fault: (where, err) => faults.push([where, err.message]), ...globals });
  return { faces, faults };
}

// The tables of a font file: all of a TrueType one, those a woff2 stores as they are (all but glyf and loca)
const TAGS = { 0: 'cmap', 10: 'glyf', 11: 'loca', 34: 'COLR' }, built = (bytes) => Buffer.from(bytes).readUInt32BE(0) === 0x10000;
function tablesOf(bytes) {
  const file = Buffer.from(bytes), tables = {};
  if (built(bytes)) {
    return (tag) => {
      for (let i = 0; i < file.readUInt16BE(4); i++) {
        const row = file.subarray(12 + i * 16);
        if (row.toString('latin1', 0, 4) === tag) return file.subarray(row.readUInt32BE(8), row.readUInt32BE(8) + row.readUInt32BE(12));
      }
    };
  }
  let at = 48, start = 0;
  const base128 = () => { let n = 0, b; do { b = file[at++]; n = n * 128 + (b & 127); } while (b & 128); return n; };
  for (let i = file.readUInt16BE(12); i > 0; i--) {
    const flags = file[at++], known = flags & 63, version = flags >> 6;
    if (known === 63) at += 4;
    const tag = TAGS[known], plain = base128(), cut = (known === 10 || known === 11 ? version !== 3 : version !== 0);
    const size = cut ? base128() : plain;
    if (tag) tables[tag] = [start, size];
    start += size;
  }
  const data = brotliDecompressSync(file.subarray(at, at + file.readUInt32BE(20)));
  return (tag) => tables[tag] && data.subarray(tables[tag][0], tables[tag][0] + tables[tag][1]);
}
// The glyph of each character, and which glyphs have a colour layer
function readFont(bytes) {
  const table = tablesOf(bytes), cmap = table('cmap'), glyphs = new Map(), layered = new Set();
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const sub = cmap.subarray(cmap.readUInt32BE(8 + i * 8)), format = sub.readUInt16BE(0);
    if (format === 4) {
      const n = sub.readUInt16BE(6) / 2;
      for (let s = 0; s < n; s++) {
        const end = sub.readUInt16BE(14 + s * 2), first = sub.readUInt16BE(16 + (n + s) * 2), delta = sub.readUInt16BE(16 + (2 * n + s) * 2);
        const place = 16 + (3 * n + s) * 2, offset = sub.readUInt16BE(place);
        for (let c = first; c <= end && c < 0xffff; c++) {
          const g = offset ? sub.readUInt16BE(place + offset + (c - first) * 2) : c;
          if (g) glyphs.set(c, (g + delta) & 0xffff);
        }
      }
    } else if (format === 12) {
      for (let g = 0; g < sub.readUInt32BE(12); g++) {
        const [first, end, id] = [0, 4, 8].map((o) => sub.readUInt32BE(16 + g * 12 + o));
        for (let c = first; c <= end; c++) glyphs.set(c, id + c - first);
      }
    } else assert.fail(`cmap format ${format}`);
  }
  const colr = table('COLR'), list = colr?.subarray(colr.readUInt32BE(14));
  for (let i = 0; i < (list?.readUInt32BE(0) ?? 0); i++) layered.add(list.readUInt16BE(4 + i * 6));
  return { glyphs, layered };
}
const inRange = (range, c) => range.split(',').some((r) => { const [a, b = a] = r.trim().slice(2).split('-').map((x) => parseInt(x, 16)); return c >= a && c <= b; });
const { faces, faults } = load();
const fonts = new Map(faces.map((f) => [f.data, readFont(f.data)]));

test("fonts: every character of the script's own text is in the families of each type role", () => {
  assert.deepEqual(faults, []);
  // Emoji stay the system's: they stand in for a game icon that is missing
  const text = (source.slice(0, from) + source.slice(to)).replace(/^\s*\/\/.*$| {2,}\/\/ .*$/gm, '').replace(/\p{Emoji}\ufe0f|\p{Emoji_Presentation}/gu, '');
  const chars = [...new Set(text)].filter((c) => c >= ' ');
  assert.ok(chars.includes('图') && chars.includes('₽'));
  for (const role of ['words', 'quiet', 'name', 'title', 'fig', 'hero']) {
    const stack = source.match(new RegExp(`--${role}:[^;}]*`))[0], of = faces.filter((f) => stack.includes(`"${f.family}"`));
    const missing = chars.filter((c) => !of.some((f) => inRange(f.unicodeRange, c.codePointAt(0)) && fonts.get(f.data).glyphs.has(c.codePointAt(0))));
    assert.equal(missing.join(''), '', `--${role} lacks these: run python3 tools/fonts.py && node build.mjs (needs pip install fonttools brotli); what is missing even then has to be drawn there (ART)`);
  }
});
test('fonts: what has ink is a colour layer, a space is not', () => {
  for (const { glyphs, layered } of fonts.values()) {
    const wrong = [...glyphs].filter(([c, g]) => layered.has(g) === /\s/.test(String.fromCodePoint(c))).map(([c]) => c.toString(16));
    assert.deepEqual(wrong, []);
  }
});
// How many dots a built face inks in a character (its em is 12 of them), from the area its outline encloses
function inkOf(bytes, char) {
  const table = tablesOf(bytes), g = readFont(bytes).glyphs.get(char.codePointAt(0)), loca = table('loca'), at = loca.readUInt32BE(g * 4);
  if (at === loca.readUInt32BE(g * 4 + 4)) return 0;
  const glyph = table('glyf').subarray(at), loops = glyph.readInt16BE(0), ends = Array.from({ length: loops }, (_, i) => glyph.readUInt16BE(10 + i * 2));
  const count = ends.at(-1) + 1, flags = glyph.subarray(12 + loops * 2, 12 + loops * 2 + count);
  let next = 12 + loops * 2 + count;
  const along = (byte, same) => { let n = 0; return [...flags].map((f) => { if (f & byte) n += f & same ? glyph[next++] : -glyph[next++]; else assert.ok(f & same); return n; }); };
  const x = along(2, 16), y = along(4, 32), dot = table('head').readUInt16BE(18) / 12;
  let area = 0;
  for (let i = 0, first = 0, loop = 0; i < count; i++) {
    const to = i === ends[loop] ? first : i + 1;
    area += x[to] * y[i] - x[i] * y[to];
    if (to === first) { first = i + 1; loop++; }
  }
  return area / 2 / dot ** 2;
}
test('fonts: the Chinese is as thick as the Latin of its family, and dense characters keep their gaps', () => {
  const of = (family) => faces.find((f) => f.family === family && built(f.data)).data;
  assert.equal(of('CC Words'), of('CC Fig'));
  const inks = (c) => ['CC Quiet', 'CC Words', 'CC Title'].map((family) => inkOf(of(family), c));
  // A level stroke of 11 dots, and 10 more of an upright: one dot wide, two, and one and a half, as the other's end is
  assert.deepEqual(inks('十'), [21, 31, 26.5]);
  assert.deepEqual(inks('一'), [11, 11, 11.5]);
  const [thin, strong] = inks('圈');
  assert.ok(strong >= thin && strong < thin * 1.1, `圈: ${thin} dots, ${strong} in the strong face`);
});
test("fonts: in Apple's browsers, which draw a colour layer as a solid box, the same characters come without one, all else in the file as it was", () => {
  const apple = load({}, 'Apple Computer, Inc.');
  assert.deepEqual(apple.faults, []);
  assert.deepEqual(apple.faces.map((f) => [f.family, f.unicodeRange]), faces.map((f) => [f.family, f.unicodeRange]));
  for (const [i, { data }] of apple.faces.entries()) {
    const { glyphs, layered } = readFont(data);
    assert.equal(layered.size, 0);
    assert.deepEqual(glyphs, fonts.get(faces[i].data).glyphs);
    if (built(data)) {
      for (const tag of ['cmap', 'glyf', 'loca', 'hmtx']) assert.ok(tablesOf(data)(tag).equals(tablesOf(faces[i].data)(tag)), tag);
      continue;
    }
    assert.equal(data.length, faces[i].data.length);
    assert.equal(data.filter((b, at) => b !== faces[i].data[at]).length, 1);
  }
});
test('fonts: without FontFace, or where it refuses, the script goes on', () => {
  assert.deepEqual(load({ FontFace: undefined }), { faces: [], faults: [] });
  const refused = load({ FontFace: class { constructor() { throw new Error('no'); } } });
  assert.deepEqual(refused.faces, []);
  assert.deepEqual(refused.faults[0], ['fonts', 'no']);
});
