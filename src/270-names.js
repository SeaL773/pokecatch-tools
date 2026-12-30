  // ---------- Game text in the panel's language (game v0.6.1) ----------
  // The panel's languages and the game's language packs they read
  const NAME_LANG = { zh: 'zh-Hans', en: 'en' };
  // What loadNames read from the file of a language the game has not loaded: its dictionary (the game's French strings
  // → that language) and its item names by id. Kept in memory only
  const packTexts = {};
  const PACK_MARK = '(window.I18N=window.I18N||{})';
  // One entry of a pack's dictionary, as the minified file writes it: a key in "", '' or ``, or bare (Célosia); a value
  // in "", '' or `` (no ${} in it); then , or the closing }
  const PACK_ENTRY = /\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`((?:[^`\\$]|\\.|\$(?!\{))*)`|([^"'`\s:,{}]+))\s*:\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`((?:[^`\\$]|\\.|\$(?!\{))*)`)\s*([,}])/y;
  const PACK_ESC = { '"': '\\"', '\n': '\\n', '\r': '\\r', '\t': '\\t' };
  // A JS string's body read as JSON: \' \` \$ and \xNN are not JSON escapes, quotes and raw line breaks must be escaped
  const packStr = (b) => JSON.parse(`"${b.replace(/\\(x[\da-fA-F]{2}|[\s\S])|["\n\r\t]/g, (m, e) => (e == null ? PACK_ESC[m] : e.length === 3 ? '\\u00' + e.slice(1) : "'`$".includes(e) ? e : m))}"`);
  // The string pairs of the object opening at `at`; an entry it cannot read is skipped, anything else ends it
  function packDict(txt, at) {
    const out = Object.create(null);
    if (txt[at] !== '{') return out;
    PACK_ENTRY.lastIndex = at + 1;
    for (let m; (m = PACK_ENTRY.exec(txt));) {
      try { out[m[4] ?? packStr(m[1] ?? m[2] ?? m[3])] = packStr(m[5] ?? m[6] ?? m[7]); } catch {}
      if (m[8] === '}') break;
    }
    return out;
  }
  // A language file's dictionary, move names and item names; null when it has no dictionary (not a language file)
  function packTextsOf(txt) {
    const at = txt.indexOf(PACK_MARK), eq = at < 0 ? -1 : txt.indexOf('={', at + PACK_MARK.length);
    const dict = eq < 0 ? null : packDict(txt, eq + 1);
    let any = false;
    for (const k in dict) { any = true; break; }
    if (!any) return null;
    const mv = txt.indexOf('moves:{'), it = txt.indexOf('items:{', Math.max(0, mv));
    return { dict, moves: mv >= 0 && mv < at ? packDict(txt, mv + 6) : null, items: it >= 0 && it < at ? packDict(txt, it + 6) : null };
  }
  // The language the game plays in now (its pack key; fr has none)
  const gameLangKey = () => { try { const k = NS?.I18n?.lang; return typeof k === 'string' ? k : null; } catch { return null; } };
  // The panel shows the game's text in its own language: the game's language known and not the panel's
  const panelOwn = (l = lang) => { const g = gameLangKey(); return g != null && g !== NAME_LANG[l]; };
  // A panel language's dictionary and item names: the game's own when it loaded that pack, else those read from its file
  const panelDict = (l) => window.I18N?.[NAME_LANG[l]] || packTexts[l]?.dict || null;
  const panelItems = () => window.I18N_DATA?.[NAME_LANG[lang]]?.items || packTexts[lang]?.items || null;
  const panelMoves = () => window.I18N_DATA?.[NAME_LANG[lang]]?.moves || packTexts[lang]?.moves || null;
  // The French source of a string the game wrote in its own language (its weathers, day phases and items are replaced
  // at start): found back through the game's dictionary; null for a French string the dictionary has as a key
  let gameRev = { d: null, m: null };
  function frenchOf(s) {
    const d = window.I18N?.[gameLangKey()];
    if (!d || typeof d[s] === 'string') return null;
    if (gameRev.d !== d) {
      const m = new Map();
      for (const k in d) if (typeof d[k] === 'string' && !m.has(d[k])) m.set(d[k], k);
      gameRev = { d, m };
    }
    return gameRev.m.get(s) ?? null;
  }
  // The game's text in the panel's language when the game plays in another: the panel's dictionary, else the English
  // one when there is one; a string the game already wrote in its own language through its French source. null when
  // neither has it (tr then keeps the game's)
  function panelText(s) {
    if (typeof s !== 'string' || !s || !panelOwn()) return null;
    const dicts = [panelDict(lang), panelDict('en')];
    const pick = (k) => { for (const d of dicts) { const v = d?.[k]; if (typeof v === 'string') return v; } return null; };
    const v = pick(s);
    if (v != null) return v;
    const f = frenchOf(s);
    return f != null ? pick(f) : null;
  }
  // The French names of day phases, weathers, seasons and days, which the game replaces with its own language's at
  // start (Brouillard and Brume are both Fog in English, so they are not found back reliably): one is used while the
  // game's own text for it is still what it shows, else the name goes by tr
  const COND_FR = {
    morning: 'Matin', day: 'Jour', night: 'Nuit',
    rain: 'Pluie', storm: 'Orage', sun: 'Soleil ardent', sand: 'Tempête de sable', snow: 'Neige', ash: 'Cendres', fog: 'Brouillard', blizzard: 'Blizzard', breeze: 'Vent léger', gale: 'Bourrasque', psyche: 'Champ Psychique',
    spring: 'Printemps', summer: 'Été', autumn: 'Automne', winter: 'Hiver',
    sunday: 'Dimanche', monday: 'Lundi', tuesday: 'Mardi', wednesday: 'Mercredi', thursday: 'Jeudi', friday: 'Vendredi', saturday: 'Samedi',
  };
  function condName(k, shown) {
    const fr = Object.hasOwn(COND_FR, k) ? COND_FR[k] : null;
    if (fr && panelOwn() && gameTr(fr) === shown) { const v = panelText(fr); if (v != null) return v; }
    return tr(shown);
  }

  // ---------- Pokémon names, read from the game's own language packs (game v0.6.1) ----------
  // nameState[l]: what the names were last checked against (sig), whether names and labels fit it, the game's live pack
  // read, the language file asked for once (tried), its text kept for labels while the game's forms are not there, and
  // the download in flight
  const nameDict = {}, formDict = {}, nameState = {};
  // Settled: nothing came in that the panel has not drawn; one promise, so a render waits on a download at most once
  const NAMES_SETTLED = Promise.resolve(false);
  // The game names a Mega or Primal form with these strings of its packs, not with a form label
  const MEGA_NAMES = { M: 'Méga-{name}', XY: 'Méga-{name} {xy}', P: 'Primo-{name}' };
  // The labels this version's forms need; one the pack has no string for is kept as null, so it is not asked again
  function formLabelKeys() {
    const want = new Set();
    try { for (const f of NS.FORMS.LIST) if (f.form && !f.plate) want.add(f.form); } catch {}
    if (want.size) for (const k of Object.values(MEGA_NAMES)) want.add(k);
    return want;
  }
  // What the game's modules ask of the names: the last species of its Pokédex and its forms' labels. Before the modules
  // are there neither is known, so names and labels taken then are checked again once they are
  function namesWant() {
    let top = 0;
    try { for (const r of NS.STORY.REGIONS || []) if (Array.isArray(r.dex)) top = Math.max(top, +r.dex[1] || 0); } catch {}
    const keys = formLabelKeys();
    return { top, keys, sig: `${top}\n${[...keys].join('\n')}` };
  }
  // A names list from before a region was added (kept by an older version of the game or of the Eggs script) lacks the
  // last species of the game's Pokédex; it is read again from the pack, under the same key
  const namesComplete = (d, top) => !top || d?.[top] != null;
  const labelsComplete = (fl, keys) => [...keys].every((k) => k in fl);
  // A form's label (Forme Totémique) in a language whose pack the game has not loaded: the pack's own string for it, read
  // from its dictionary as the file writes it (a bare key too: Femelle)
  function formLabelsOf(txt, want, dict = packTextsOf(txt)?.dict) {
    const out = {};
    for (const k of want) out[k] = typeof dict?.[k] === 'string' ? dict[k] : null;
    return out;
  }
  // Labels are kept with the version of their reading: those an older reading missed (bare keys) are read again
  const FORM_LABELS_V = 2;
  // Takes from a language file its names and form labels, the newest there are, over those kept (packNames, packLabels:
  // taken from this page's download), then what is still missing; true when something came in. Its text is kept until
  // the game's forms are there to read their labels, so they come without a second download; its dictionary is read once
  function readPack(l, txt) {
    const key = NAME_LANG[l], s = nameState[l], { keys } = namesWant(), st = txt.indexOf('pokemon:{');
    let got = false;
    // Not a language file (an error page), or the game loaded its own pack meanwhile: nothing taken, kept or cached
    if (st < 0 || s.live) { s.text = null; return false; }
    if (!s.textsRead) {
      s.textsRead = true;
      const p = packTextsOf(txt);
      if (p) { packTexts[l] = p; got = true; }
    }
    if (!s.namesOk || !s.packNames) {
      const out = {}, re = /(\d+):\["((?:[^"\\]|\\.)*)"/g;
      re.lastIndex = st;
      let mm, lastI = st;
      while ((mm = re.exec(txt))) {
        if (mm.index - lastI > 3000) break;
        try { out[mm[1]] = JSON.parse(`"${mm[2]}"`); } catch {}
        lastI = mm.index;
      }
      // The newest list there is: taken as it is, even when it lacks the last species
      s.namesOk = s.packNames = true;
      if (Object.keys(out).length) {
        nameDict[l] = out; got = true;
        try { localStorage.setItem('eggq-names-' + key, JSON.stringify(out)); } catch {}
      }
    }
    if ((!s.labelsOk || !s.packLabels) && keys.size) {
      const fl = formLabelsOf(txt, keys, packTexts[l]?.dict);
      formDict[l] = fl; s.labelsOk = s.packLabels = got = true;
      try { localStorage.setItem('cc-formNames-' + key, JSON.stringify({ v: FORM_LABELS_V, labels: fl })); } catch {}
    }
    s.text = keys.size ? null : txt;
    return got;
  }
  // Names and labels for a language: the game's own once its pack is loaded; else those kept, checked against what the
  // game's modules need now; else read from its language file, downloaded once from the game's own origin. The same
  // download brings the game's text in that language, wanted for the panel's alone, while the game plays in another
  // (panelText). Resolves true when a download brought something new; a call that finds nothing to wait for returns
  // NAMES_SETTLED
  function loadNames(l) {
    const key = NAME_LANG[l], s = (nameState[l] ||= {});
    const live = window.I18N_DATA?.[key]?.pokemon;
    if (live) {
      if (s.live !== live) { const d = {}; for (const k in live) d[k] = live[k][0]; nameDict[l] = d; s.live = live; }
      const fl = window.I18N?.[key];
      if (fl && formDict[l] !== fl) formDict[l] = fl;
      return NAMES_SETTLED;
    }
    const { top, keys, sig } = namesWant();
    if (s.sig !== sig) {
      s.sig = sig;
      s.namesOk = !!nameDict[l] && namesComplete(nameDict[l], top);
      // With no forms known yet (the game's modules not there) no label is wanted
      s.labelsOk = !keys.size || (!!formDict[l] && labelsComplete(formDict[l], keys));
      // Names are kept as the Eggs script keeps them; form labels apart, under this script's own key
      try {
        const c = !s.namesOk && JSON.parse(localStorage.getItem('eggq-names-' + key) || 'null');
        if (c && typeof c === 'object' && Object.keys(c).length > 100 && namesComplete(c, top)) { nameDict[l] = c; s.namesOk = true; }
      } catch {}
      try {
        const c = !s.labelsOk && JSON.parse(localStorage.getItem('cc-formNames-' + key) || 'null'), fl = c?.v === FORM_LABELS_V ? c.labels : null;
        if (fl && typeof fl === 'object' && !Array.isArray(fl) && labelsComplete(fl, keys)) { formDict[l] = fl; s.labelsOk = true; }
      } catch {}
    }
    const texts = l === lang && !s.textsRead && !window.I18N?.[key] && panelOwn(l);
    if (s.namesOk && s.labelsOk && !texts) return NAMES_SETTLED;
    if (s.job) return s.job;
    if (s.text != null) {   // what it adds is drawn by the render that asked
      if (!s.namesOk || keys.size) readPack(l, s.text);
      return NAMES_SETTLED;
    }
    // The game's boot script lists its language files; fetch one only from the game's own origin, and only once
    const src = window.LANG_FILES?.[key]?.[0];
    let url = null;
    try { url = typeof src === 'string' ? new URL(src, location.href) : null; } catch {}
    if (!url || url.origin !== location.origin || s.tried === url.href) return NAMES_SETTLED;   // a later render tries again
    s.tried = url.href;
    return (s.job = fetch(url.href).then((r) => r.text()).then((txt) => readPack(l, txt), () => false).finally(() => { s.job = null; }));
  }
  // A form's species: the game's own mapping (a Mega's id is not its species ×100 + n: 73031 is Mega Mawile, 303), else
  // the forms' numbering
  const baseId = (id) => { try { const b = NS?.FORMS?.baseOf?.(id); if (b != null) return b; } catch {} return id >= 10000 ? Math.floor(id / 100) : id; };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const textIn = (l) => (l === lang ? T() : TEXT[l]);
  // A form's label in a language, the panel's unless given: from its pack (the game's own when loaded), else the game's;
  // a plate's by its type
  function formLabel(f, l = lang) {
    let label = f.plate ? textIn(l).typeNames[f.plate] : formDict[l]?.[f.form];
    if (!label) { try { label = NS.FORMS.label(f.id); } catch {} }
    return String(label || f.form || '');
  }
  // A form as the game names it: a full one by its label alone (Black Kyurem), a Mega or Primal by the pack's own
  // pattern (Mega Charizard X), another as its species and label (Tornadus (Therian Forme)), an Unown by its letter. An
  // entry of its own (an event Pokémon) goes by its species. d: the names of l, the panel's language unless given.
  function formName(id, d, l = lang) {
    let f = null, letter = null;
    try { f = NS.FORMS.LIST.find((x) => x.id === id) || null; } catch {}
    if (f?.mega) {
      // The pack's own pattern; the panel's where the pack has none (the game's Chinese pack names no Mega)
      const tag = String(f.tag || ''), kind = tag === 'P' ? 'P' : tag.length > 1 ? 'XY' : 'M', tpl = formDict[l]?.[MEGA_NAMES[kind]] || textIn(l).megaNames?.[kind];
      if (tpl) return tpl.replace('{name}', d[f.base] || `#${f.base}`).replace('{xy}', tag.slice(1));
    }
    if (f) {
      const label = formLabel(f, l);
      return f.full ? label : `${d[f.base] || `#${f.base}`} (${label})`;
    }
    // The species: the game's own number for the entry (an event Pokémon, an Unown letter). The game's forms give an
    // Unown letter's own id back as its species; such a letter goes by the first of the game's Unown ids, else by the
    // forms' numbering
    const num = NS?.Game?.DEX?.[id]?.num;
    let base = Number.isInteger(num) ? num : baseId(id);
    try { letter = NS.UNOWN.letterOf(id); } catch {}
    if (letter && base === id) {
      let first = null;
      try { first = NS.UNOWN.ids[0]; } catch {}
      base = Number.isInteger(first) && first !== id ? first : id >= 10000 ? Math.floor(id / 100) : id;
    }
    return letter ? `${d[base] || `#${id}`} ${letter}` : d[base] || `#${id}`;
  }
  // Plain Vivillon (666) is the Meadow Pattern, a Pokédex entry of its own as each of its other patterns is: named with it
  // once the game has patterns, its packs having no label for it
  const rawName = (id, l = lang) => {
    const d = nameDict[l];
    if (!d) return `#${id}`;
    return id === 666 && d[id] && NS?.FORMS?.vivillonPool ? `${d[id]} (${textIn(l).vivBase})` : d[id] || formName(id, d, l);
  };
  const nameOf = (id) => esc(rawName(id));
  // The search's suggestions, the best max: those whose number or whole name is the search, then those whose name starts
  // with it, then those whose name holds it. A name counts in every language the panel has names in. Alike ones are in the
  // Pokédex's order, each species followed, given the species' other forms (formsByBase), by its own that fit. A form's
  // name holds its species' ("rotom" finds Rotom and its forms, "heat" Heat Rotom).
  function searchHits(text, forms = null, max = 8) {
    const q = String(text).trim().toLowerCase(), langs = Object.keys(nameDict), ranks = [[], [], []];
    if (!q || !nameDict[lang]) return [];
    const take = (id, name) => {
      let best = String(id) === q ? 0 : 3;
      for (const l of langs) {
        const s = name(l).toLowerCase(), at = s.indexOf(q);
        if (at >= 0) best = Math.min(best, s === q ? 0 : at ? 2 : 1);
      }
      ranks[best]?.push(id);
    };
    for (const k in nameDict[lang]) {
      const id = +k;
      if (!id || id > 9999) continue;
      take(id, (l) => nameDict[l][k] || '');
      if (forms) for (const f of forms.get(id) || []) take(f, (l) => rawName(f, l));
    }
    return ranks.flat().slice(0, max);
  }

  // ---------- Static sprites, trimmed of their transparent margin and brought to one size ----------
  const sprites = new Map(), spriteJobs = new Map();
  // A Pokémon's icon loads as the game's do, with its ICON_REV (since v0.6.291), so a browser holding an older icon
  // fetches the game's current one
  function crop(src) {
    if (spriteJobs.has(src)) return spriteJobs.get(src);
    const url = src.startsWith('assets/pokemon/') ? src + (NS.ICON_REV || '') : src;
    const job = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth, h = img.naturalHeight, whole = { img, url, x: 0, y: 0, w, h, side: 0, by: {} };
        try {
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0);
          const d = ctx.getImageData(0, 0, w, h).data;
          let x0 = w, y0 = h, x1 = -1, y1 = -1, n = 0;
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            if (d[(y * w + x) * 4 + 3] > 8) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
          }
          resolve(n ? { ...whole, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, side: Math.sqrt(n) } : whole);
        } catch { resolve(whole); }
      };
      img.onerror = () => resolve(null);
      img.src = url;
    }).then((s) => { if (s) sprites.set(src, s); return s; });
    spriteJobs.set(src, job);
    return job;
  }
  // The trimmed sprite as a picture with each dot n by n
  function dots(s, n) {
    if (!s.by[n]) {
      const c = document.createElement('canvas'), ctx = c.getContext('2d');
      c.width = s.w * n; c.height = s.h * n;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(s.img, s.x, s.y, s.w, s.h, 0, 0, c.width, c.height);
      try { s.by[n] = c.toDataURL(); } catch { s.by[n] = s.url; }
    }
    return s.by[n];
  }
  // The game draws its Pokémon to scale, a Tynamo 14 px wide and a Kyogre 58; here each covers about as much of its box,
  // so an evolution stands no larger than the rest of the list. A small one grows by a half or to its double, one near
  // that size stays as drawn, and only a large one shrinks, so most keep whole dots; at a size in between the browser
  // averages larger dots down, which keeps them even. A pixel icon (data-px) grows by whole steps into its box. One of a
  // row of things (data-even) has its longer side as long as its box, as the game's art of a shard is 16 px and of a
  // fossil 25; what is within about three of that stays as drawn, its dots whole. On a phone (z) the panel's pictures
  // are all smaller by the same part, as their boxes are (--pic).
  function paint(img, s, z = 1) {
    if (!s) { img.style.visibility = 'hidden'; return; }
    const w = +img.dataset.w, h = +img.dataset.h, fit = Math.min(w / s.w, h / s.h);
    const even = Math.min(0.82 * fit, 0.52 * Math.min(w, h) / s.side);
    const k = z * (img.dataset.px ? (fit > 0.75 ? Math.max(1, Math.floor(fit)) : fit) : img.dataset.even ? (fit > 0.9 && fit < 1.2 ? 1 : fit)
      : [2, 1.5, 1].find((x) => x <= 1.1 * even) ?? even);
    const n = (img.dataset.px && z === 1) || Number.isInteger(k) ? 1 : k > 1 ? 3 : 2;
    img.src = dots(s, n);
    img.style.width = Math.round(s.w * k) + 'px';
    img.style.height = Math.round(s.h * k) + 'px';
    img.style.imageRendering = n > 1 ? 'auto' : '';
  }
  // Paints the sprites drawn anew; one the panel kept from before (see morph) is painted already
  function hydrate(root) {
    const z = panel?.contains(root) && matchMedia(PHONE).matches ? PHONE_PIC : 1;
    root.querySelectorAll('img[data-spr]:not([src])').forEach((img) => {
      const src = img.dataset.spr;
      if (sprites.has(src)) paint(img, sprites.get(src), z);
      else crop(src).then((s) => paint(img, s, z));
    });
  }
  const spr = (id, w = 44, h = 42, shiny = false) => (Number.isInteger(+id) && +id > 0 ? `<img data-spr="assets/pokemon/${shiny ? 'shiny/' : ''}${+id}.png" data-w="${w}" data-h="${h}" alt="">` : '');
  // A Pokémon's rank as the game counts it (none, then I to V), from the PC's copy while it is there; and its sprite
  // carrying the rank in a corner as the game's boxes do and a spark in the other when it is shiny, with its name,
  // level, shininess, rank and anything more on hover
  const RANKS = ['', 'I', 'II', 'III', 'IV', 'V'];
  function rankOf(m) {
    try { return Math.max(0, Math.floor(+NS.Game.rankOf((m?.uid && NS.Game.getMon(m.uid)) || m) || 0)); } catch { return 0; }
  }
  const rankBadge = (r) => (r > 0 ? `<i class="cc-rn">${SVG[`rank${r}`] ? ico(`rank${r}`) : r}</i>` : '');
  const shinyBadge = (m) => (m?.shiny ? `<img class="cc-shm" src="${GAME_PX.spark}" alt="">` : '');
  // One a friend lends, by the ball the game marks it with
  const lentBadge = (m) => (m?.lent ? `<img class="cc-lentb" src="${esc(itemSrc('friend-ball'))}" alt="">` : '');
  function sprRank(m, cls = '', more = '') {
    const r = rankOf(m), tip = [`${rawName(m.id)} Lv.${+m.level || 1}`, m.shiny && T().monShiny, r && T().rankTip(RANKS[r] || r), more].filter(Boolean).join(' · ');
    return `<span class="cc-pic${cls ? ` ${cls}` : ''}" title="${esc(tip)}">${spr(m.id, 44, 42, !!m.shiny)}${shinyBadge(m)}${lentBadge(m)}${rankBadge(r)}</span>`;
  }
  // Something done, said with a check: a team applied
  const doneHTML = (text) => `<span class="cc-done">${ico('check')}${text}</span>`;

