  // ---------- The Chinese faces, built here ----------
  // Three font files of the same characters would make the script larger by a third, and a larger one starts later. So
  // 285-fonts.js has each character once, as dots, and here they become three TrueType files: thin (CC Quiet:
  // a stroke one dot wide, as in the small print's Latin), strong (CC Words, CC Fig: uprights of two dots, as Jersey 10
  // has) and head (CC Title: a dot and a half, at 24px three pixels, as Jersey 15 has). Signs that are not Chinese,
  // arrows and the like, stay as they are drawn. A dot is FONT_DOT units, an em 12 dots, 13 over the baseline and 3 under
  const FONT_DOT = 16;
  // The characters (tools/fonts.py, packed, writes them): { code, wide: the advance in dots, rows }. A row is a number,
  // its bits the dots from left to right, the first at bit 1; rows[4] stands on the baseline, and there is an empty one
  // before the first and after the last
  function fontDots(text) {
    const raw = atob(text), list = [];
    let at = 0, held = 0, bits = 0, code = 0;
    const read = (n) => {
      for (; bits < n; bits += 8) held = (held & ((1 << bits) - 1)) << 8 | raw.charCodeAt(at++);
      return (held >> (bits -= n)) & ((1 << n) - 1);
    };
    for (let n = read(16); n > 0; n--) {
      code = read(1) ? code + 1 : read(16);
      const wide = read(4), w = read(4), rows = new Array(18).fill(0);
      if (w) {
        const h = read(4), x = read(4), y = read(4);
        for (let r = y + h; r > y; r--) for (let i = 1; i <= w; i++) rows[r] |= read(1) << (x + i);
      }
      list.push({ code, wide, rows });
    }
    return list;
  }
  // A character's uprights, one dot wide, made two; no level stroke changes. One as a whole goes to its right or, where
  // that suits more of it, its left, and only by dots past which a gap stays open and that join or close nothing: where
  // strokes stand a dot apart they keep their width. The last column stays free, so that characters never touch
  function fontStrong({ wide, rows }) {
    const out = rows.slice(), runs = [], ink = (x, y) => rows[y] >> x & 1;
    const shuts = (x, y) => {
      // The eight dots round it from its right on, against the clock: joined and open as before when the ground beside
      // it is of one piece
      const [a, b, c] = [out[y - 1] >> (x - 1), out[y] >> (x - 1), out[y + 1] >> (x - 1)];
      const g = [~b >> 2 & 1, ~c >> 2 & 1, ~c >> 1 & 1, ~c & 1, ~b & 1, ~a & 1, ~a >> 1 & 1, ~a >> 2 & 1, ~b >> 2 & 1];
      return (g[0] & ~(g[1] & g[2])) + (g[2] & ~(g[3] & g[4])) + (g[4] & ~(g[5] & g[6])) + (g[6] & ~(g[7] & g[8])) !== 1;
    };
    for (let x = 1; x < 16; x++) {
      for (let y = 1; y < 17; y++) {
        const from = y;
        let thin = 0;
        for (; ink(x, y); y++) thin += !ink(x + 1, y) && !ink(x - 1, y);
        if (y > from && thin >= Math.max(1, (y - from) * 0.34)) runs.push([x, from, y]);
      }
    }
    for (const [x, from, to] of runs.sort((a, b) => b[2] - b[1] - a[2] + a[1])) {
      let share = -1, side = 0, fit = [];
      for (const d of [1, -1]) {
        if (x + d < 1 || x + d >= wide) continue;
        let free = 0;
        const good = [];
        for (let y = from; y < to; y++) {
          if (ink(x + d, y)) continue;
          free++;
          if (!(out[y] >> (x + 2 * d) & 1) && !shuts(x + d, y)) good.push(y);
        }
        if (good.length / free > share + (side && 0.15)) [share, side, fit] = [good.length / free, d, good];
      }
      if (share >= 0.6 || to - from <= 2) for (const y of fit) if (!shuts(x + side, y)) out[y] |= 1 << (x + side);
    }
    return out;
  }
  // The outline of a character's dots: loops of corners, clockwise as TrueType fills, each a flat list of x, y and
  // whether the ink there ends to the right. Dots that meet at a corner alone stay apart
  function fontTrace(rows) {
    const loops = [], seen = new Array(18).fill(0), ink = (x, y) => rows[y] >> x & 1;
    for (let y0 = 1; y0 < 17; y0++) {
      const starts = rows[y0] & ~(rows[y0] << 1);
      for (let x0 = 1; starts >> x0; x0++) {
        if (!(starts >> x0 & 1) || seen[y0] >> x0 & 1) continue;
        const loop = [];
        let x = x0, y = y0, d = 0;   // up, right, down, left
        do {
          if (d === 0) seen[y++] |= 1 << x;
          else if (d === 1) x++;
          else if (d === 2) y--;
          else x--;
          const right = ink(d === 0 || d === 1 ? x : x - 1, d === 0 || d === 3 ? y : y - 1);
          const left = ink(d === 1 || d === 2 ? x : x - 1, d === 0 || d === 1 ? y : y - 1);
          const to = !right ? (d + 1) & 3 : left ? (d + 3) & 3 : d;
          if (to !== d) loop.push(x - 1, y - 4, d === 2 || to === 2);
          d = to;
        } while (x !== x0 || y !== y0 || d);
        loops.push(loop);
      }
    }
    return loops;
  }
  // A TrueType file of characters, by code, and their outlines. more: how much further right ink ends than its dots do,
  // for the Chinese ones; layers: whether each glyph is a colour layer of itself too, in the text's colour (see
  // tools/fonts.py, COLOUR), which Apple's browsers draw as a solid box
  function fontFile(name, chars, outlines, more, layers) {
    const DOT = FONT_DOT, UP = 13 * DOT, DOWN = 3 * DOT, count = chars.length + 1, inked = [];
    let glyf = new Uint8Array(chars.length * 200 + 2048), at = 0, points = 0, contours = 0;
    const loca = [0, 0], hmtx = [12 * DOT, 0], box = [0, 0, 0, 0];
    const put = (n) => { glyf[at++] = n >> 8; glyf[at++] = n; };
    chars.forEach(({ code, wide }, i) => {
      const loops = outlines[i], add = code < 0x2e80 ? 0 : more, xy = [];
      let left = 99 * DOT, right = 0, low = 99 * DOT, high = -DOWN;
      for (const loop of loops) {
        for (let k = 0; k < loop.length; k += 3) {
          const x = loop[k] * DOT + (loop[k + 2] ? add : 0), y = loop[k + 1] * DOT;
          xy.push(x, y);
          left = Math.min(left, x); right = Math.max(right, x); low = Math.min(low, y); high = Math.max(high, y);
        }
      }
      if (loops.length) {
        if (at + 1024 + xy.length * 2 > glyf.length) { const old = glyf; glyf = new Uint8Array(old.length * 2 + xy.length * 2); glyf.set(old); }
        inked.push(i + 1);
        points = Math.max(points, xy.length / 2); contours = Math.max(contours, loops.length);
        box[0] = Math.min(box[0], left); box[1] = Math.min(box[1], low); box[2] = Math.max(box[2], right); box[3] = Math.max(box[3], high);
        for (const n of [loops.length, left, low, right, high]) put(n);
        let end = -1;
        for (const loop of loops) put(end += loop.length / 3);
        put(0);
        // Every step is below 256 units, so a byte: 1 on the curve, 2 and 4 a byte of x and of y, 16 and 32 it goes up
        // or, without that byte, that there is none
        const flags = at, xs = flags + xy.length / 2;
        let x = xs;
        for (let k = 0; k < xy.length; k += 2) {
          const dx = xy[k] - (xy[k - 2] ?? 0), dy = xy[k + 1] - (xy[k - 1] ?? 0);
          glyf[flags + k / 2] = 1 | (dx && 2) | (dx >= 0 && 16) | (dy && 4) | (dy >= 0 && 32);
          if (dx) glyf[x++] = Math.abs(dx);
        }
        for (let k = 1; k < xy.length; k += 2) { const dy = xy[k] - (xy[k - 2] ?? 0); if (dy) glyf[x++] = Math.abs(dy); }
        at = x + 3 & ~3;
      }
      loca.push(at);
      hmtx.push(wide * DOT, loops.length ? left : 0);
    });
    // Numbers as big-endian bytes, two each or four
    const pairs = (list) => { const b = new Uint8Array(list.length * 2); for (let i = 0; i < list.length; i++) { b[i * 2] = list[i] >> 8; b[i * 2 + 1] = list[i]; } return b; };
    const two = (...list) => pairs(list), four = (...list) => pairs(list.flatMap((n) => [n >>> 16, n]));
    const join = (...parts) => {
      const b = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
      parts.reduce((n, p) => (b.set(p, n), n + p.length), 0);
      return b;
    };
    // The codes in runs of one after the other, as their glyphs are; the last run is the one the format asks for
    const from = [], to = [], shift = [];
    chars.forEach(({ code }, i) => { if (code !== chars[i - 1]?.code + 1) { from.push(code); shift.push(i + 1 - code); to.push(code); } else to[to.length - 1] = code; });
    from.push(0xffff); to.push(0xffff); shift.push(1);
    const segments = from.length, step = Math.floor(Math.log2(segments)), search = 2 << step;
    const map = [4, 16 + segments * 8, 0, segments * 2, search, step, segments * 2 - search, ...to, 0, ...from, ...shift, ...from.map(() => 0)];
    const names = [[1, name], [2, 'Regular'], [4, name], [6, name.replace(/ /g, '')]], said = names.flatMap(([, s]) => [...s].map((c) => c.charCodeAt(0)));
    let told = 0;
    const tables = {
      'OS/2': join(two(3, 12 * DOT, 400, 5, ...Array(9).fill(0), DOT, 5 * DOT, 0, ...Array(5).fill(0)), four(0, 0, 0, 0, 0x20202020),
        two(0x40, chars[0].code, chars[chars.length - 1].code, UP, -DOWN, 0, UP, DOWN), four(0, 0), two(8 * DOT, 10 * DOT, 0, 32, 0)),
      cmap: join(two(0, 2, 0, 3), four(20), two(3, 1), four(20), pairs(map)),
      glyf: glyf.subarray(0, at),
      head: join(four(0x10000, 0x10000, 0, 0x5f0f3cf5), two(3, 12 * DOT), four(0, 0, 0, 0), two(...box, 0, 12, 2, 1, 0)),
      hhea: join(four(0x10000), two(UP, -DOWN, 0, 12 * DOT, 0, 0, box[2], 1, 0, 0, 0, 0, 0, 0, 0, count)),
      hmtx: pairs(hmtx),
      loca: pairs(loca.flatMap((n) => [n >>> 16, n])),
      maxp: join(four(0x10000), two(count, points, contours, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0)),
      name: join(two(0, names.length, 6 + names.length * 12), ...names.map(([id, s]) => two(3, 1, 0x409, id, s.length * 2, (told += s.length * 2) - s.length * 2)), pairs(said)),
      post: join(four(0x30000, 0), two(-DOT, DOT), four(0, 0, 0, 0, 0)),
    };
    if (layers) {
      // Each glyph's paint: the glyph itself (10), filled as the one paint after them all says (2): the text's colour
      const n = inked.length, paints = new Uint8Array(n * 12 + 9), at = new DataView(paints.buffer);
      at.setUint32(0, n);
      inked.forEach((g, i) => {
        const paint = 4 + (n + i) * 6;
        at.setUint16(4 + i * 6, g);
        at.setUint32(6 + i * 6, paint);
        at.setUint32(paint, 10 * 2 ** 24 + (n - i) * 6);
        at.setUint16(paint + 4, g);
      });
      paints.set([2, 255, 255, 64, 0], 4 + n * 12);
      Object.assign(tables, { COLR: join(two(1, 0), four(0, 0), two(0), four(34, 0, 0, 0, 0), paints), CPAL: join(two(0, 1, 1, 1), four(14), two(0), [0, 0, 0, 255]) });
    }
    const tags = Object.keys(tables).sort(), power = Math.floor(Math.log2(tags.length)), first = 12 + tags.length * 16;
    const file = new Uint8Array(tags.reduce((n, t) => n + (tables[t].length + 3 & ~3), first)), view = new DataView(file.buffer);
    const sum = (a, b) => { let n = 0; for (; a < b; a += 4) n = n + view.getUint32(a) | 0; return n >>> 0; };
    file.set(join(four(0x10000), two(tags.length, 16 << power, power, tags.length * 16 - (16 << power))));
    let place = first, head = 0;
    tags.forEach((t, i) => {
      const end = place + (tables[t].length + 3 & ~3);
      file.set(tables[t], place);
      [...t].forEach((c, k) => { file[12 + i * 16 + k] = c.charCodeAt(0); });
      file.set(four(sum(place, end), place, tables[t].length), 16 + i * 16);
      if (t === 'head') head = place;
      place = end;
    });
    view.setUint32(head + 8, 0xb1b0afba - sum(0, place));
    return file;
  }
  // The faces: family, the file, which characters it is for, and how large it is drawn. The Latin ones are read here at
  // once. The Chinese ones are built in steps when the browser has a moment for each, at the latest as the panel or a
  // message first shows (fontsNow), so that neither shows in another font first. What the browser refuses is left to the
  // system's font. Apple's browsers draw a glyph whose colour layer is itself as a solid box (an iPhone, December 2026):
  // there the built files go without the layers, and in the others their table, COLR, the first in the file's list (byte
  // 48), goes by the number of one that nothing reads, PCLT; so the plain glyphs are drawn
  const APPLE = /^Apple/.test(navigator.vendor);
  function addFont(family, bytes, unicodeRange, sizeAdjust = '100%') {
    try { document.fonts.add(new FontFace(family, bytes, { unicodeRange, sizeAdjust })); } catch (err) { fault('fonts', err); }
  }
  const fontSteps = [];
  function fontStep() {
    try { fontSteps.shift()(); } catch (err) { fontSteps.length = 0; fault('fonts', err); }
  }
  function fontsNow() { while (fontSteps.length) fontStep(); }
  function fontsLater(wait) {
    const next = () => { if (fontSteps.length) { fontStep(); fontsLater(200); } };
    if (window.requestIdleCallback) window.requestIdleCallback(next, { timeout: 10000 });
    else setTimeout(next, wait);
  }
  if (typeof FontFace === 'function') {
    for (const [family, text] of [['CC Quiet', FONT_SMALL], ['CC Words', FONT_WORDS], ['CC Title', FONT_TITLE], ['CC Fig', FONT_FIG]]) {
      const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
      if (APPLE) bytes[48] = 21;
      addFont(family, bytes, LATIN_RANGE);
    }
    let chars, thin, strong;
    fontSteps.push(
      () => { chars = fontDots(FONT_DOTS); },
      () => { thin = chars.map((c) => fontTrace(c.rows)); },
      () => addFont('CC Quiet', fontFile('CC Quiet', chars, thin, 0, !APPLE), HAN_RANGE),
      () => addFont('CC Title', fontFile('CC Title', chars, thin, FONT_DOT / 2, !APPLE), HAN_RANGE),
      () => { strong = chars.map((c, i) => (c.code < 0x2e80 ? thin[i] : fontTrace(fontStrong(c)))); },
      () => {
        const file = fontFile('CC Words', chars, strong, 0, !APPLE);
        addFont('CC Words', file, HAN_RANGE);
        addFont('CC Fig', file, HAN_RANGE, '64.2857%');
        chars = thin = strong = null;
      },
    );
    fontsLater(3000);
  }
