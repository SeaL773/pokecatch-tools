  // ---------- Berry buffs (game v0.6.1) ----------
  // The game keeps one buff per family in S.buffs[family] = { key, until }, working while `until` is ahead of its clock,
  // read here on the real clock, so draws made ahead on the game's clock (shinyLater) see those working now, and
  // drawBoosts tells which still work then. Since v0.6.42 each side of an unfinished link has its own, like its bag: the
  // other side's wait in the link's stash until you cross. A wild draw weighs a species by the berry of the rare family
  // working: one with `only` keeps that tier alone (Cheri: Common), one with `tier` multiplies that tier (Bluk: Uncommon,
  // Nanab: Rare); and by the Pokédex berry while the species is not registered in that region's Pokédex. Read only:
  // nothing here eats or changes a buff.
  function buffOn(family, reg) {
    try {
      const { S } = NS.Game, b = (sideHere(reg) ? S.buffs : S.link.stash?.buffs)?.[family], berry = b && NS.CONFIG?.BUFF_BERRIES?.[b.key];
      return berry && b.until > NS.Game.time() ? { key: b.key, until: b.until, berry } : null;
    } catch { return null; }
  }
  // Whether a region is on the side of an unfinished link you are on
  const sideHere = (reg) => { const L = NS.Game.S.link; return !L || reg == null || (NS.Game.homeKey(reg) === L.to ? 'to' : 'from') === L.side; };
  const berryMult = (family, reg) => { const on = buffOn(family, reg); return on && +on.berry.mult > 1 ? +on.berry.mult : 1; };
  // Time left on a family's buff working in a region (0 when none works there)
  const berryLeft = (family, reg) => { const on = buffOn(family, reg); return on ? Math.max(0, on.until - NS.Game.time()) : 0; };
  // Time left on a berry itself working in a region (0 when another of its family works there, or none does)
  const berryKeyLeft = (key, reg) => { const fam = NS.CONFIG?.BUFF_BERRIES?.[key]?.family; return fam && buffOn(fam, reg)?.key === key ? berryLeft(fam, reg) : 0; };
  const homeOf = (reg) => { try { return NS.Game.homeKey(reg) ?? reg; } catch { return reg; } };
  // A rare-family berry changes the draw even at ×1 (Cheri), so any one working counts
  const rareBerry = (reg) => buffOn('rare', reg);
  const berryOn = (reg) => !!rareBerry(reg) || berryMult('dex', reg) > 1;
  // The weight a rare-family berry (its BUFF_BERRIES entry) gives a species, by the species' tier
  function rareWeight(id, b) {
    if (!b) return 1;
    let tier = null;
    try { tier = NS.Game.tierOf(id)?.key ?? null; } catch {}
    return b.only ? (tier === b.only ? 1 : 0) : tier === b.tier ? +b.mult || 1 : 1;
  }
  // The game draws Vivillon as its base species and picks the pattern after the draw (FORMS.vivillonHere), so its berry
  // weight is the base species'
  const VIVILLON = 666;
  // Mega.check and Mega.hatched hard-code the species whose hatched egg gives its stone
  const KANGASKHAN = 115;
  // The Coin Pusher hard-codes its own Mega Stone prize: after every 3300 medals dropped (S.casino.push.mc) while that
  // stone is not found both ways and none is in play, it falls from the top middle slot
  const PUSH_MEGA = { gem: 'alakazite', every: 3300 };
  // The species with a female form (FORMS.LIST entries marked female) are drawn as the base species too; after the draw
  // a wild one is the female form on half of the battle numbers (FORMS.femaleHere, a fixed roll). Base id to female id.
  let femaleForms = null;
  const femaleOf = () => {
    if (!femaleForms) { femaleForms = new Map(); try { for (const f of NS.FORMS?.LIST || []) if (f?.female && Number.isInteger(f.base)) femaleForms.set(f.base, f.id); } catch {} }
    return femaleForms;
  };
  const drawBase = (id) => {
    try {
      const base = NS.FORMS?.baseOf?.(id);
      return base === VIVILLON ? VIVILLON : base != null && base !== id && femaleOf().get(base) === id ? base : id;
    } catch { return id; }
  };
  // The berry weight a species drawn in a region gets: the rare-family berry's for its tier, times the Pokédex berry's
  // while the species is not registered there. bm sets the two ({ rare: key or null, dex: multiplier }) for a draw at
  // another time or with berries eaten for it (drawBoosts); null takes those working now.
  function boostOf(id, reg, bm = null) {
    const base = drawBase(id), rare = bm ? (bm.rare && NS.CONFIG?.BUFF_BERRIES?.[bm.rare]) || null : rareBerry(reg)?.berry;
    return rareWeight(base, rare) * (regCaught(base, homeOf(reg)) ? 1 : bm ? bm.dex : berryMult('dex', reg));
  }
  // Since v0.6.22 the save keeps the part of the world Vivillon patterns come from (S.vivz): your device's time zone at
  // your first Vivillon, moved to the one it has by the first Vivillon drawn 30 days or more after the last move. Every
  // Vivillon the game draws, met wild or evolved, settles it first (FORMS.vivillonZone(true), a save write), so read()
  // runs on a copy of the save with it settled there: FORMS as the next draw sees them, the live save left as it is.
  // Already on a copy (a sandbox), read() runs as it is; a build without the setting writes nothing.
  function vivNext(read) {
    const G = NS.Game, F = NS.FORMS;
    if (!F?.vivillonZone || G.inSandbox?.()) return read();
    return G.sandbox({ ...G.S }, () => { F.vivillonZone(true); return read(); });
  }
  // [pattern id, tier] for each pattern the next Vivillon drawn can take (FORMS.vivillonPool), in the game's order
  function vivPool() {
    const F = NS.FORMS;
    try { return vivNext(() => (F?.vivillonPool?.() || []).map((id) => [id, Math.max(0, F.vivillonTier(id))])); } catch { return []; }
  }
  // The share of the Vivillon drawn that takes each of those patterns: its tier's odds (VIV_TIERS; the last tier takes
  // what is left) shared evenly within the tier. Other patterns only come by trade. Pattern id to share; empty while
  // the game has no patterns.
  const VIV_TIERS = [0.6, 0.3, 0.1], FEMALE_SHARE = 0.5;
  function vivShares(pool = vivPool()) {
    const out = new Map();
    if (!pool.length) return out;
    const last = Math.max(...pool.map(([, t]) => t));
    for (const [id, t] of pool) {
      const p = t < last ? VIV_TIERS[t] : 1 - VIV_TIERS.slice(0, last).reduce((s, x) => s + x, 0);
      out.set(id, p / pool.filter(([, x]) => x === t).length);
    }
    return out;
  }
  // A Vivillon entry split into those patterns by their shares; then a species with a female form split in half
  // between its two forms (FEMALE_SHARE: the game's fixed roll below one half).
  function vivillonSplit(pool) {
    const F = NS.FORMS, part = (e, id, k) => ({ ...e, id, pct: (+e.pct || 0) * k, ...(e.plain != null && { plain: e.plain * k }) });
    const females = F?.femaleHere ? femaleOf() : new Map(), byFemale = (list) => (females.size ? list.flatMap((e) => (females.has(e.id) ? [part(e, e.id, 1 - FEMALE_SHARE), part(e, females.get(e.id), FEMALE_SHARE)] : [e])) : list);
    const shares = pool.some((e) => drawBase(e.id) === VIVILLON) ? vivShares() : new Map();
    if (!shares.size) return byFemale(pool);
    return byFemale(pool.flatMap((e) => (drawBase(e.id) === VIVILLON ? [...shares].map(([id, k]) => part(e, id, k)) : [e])));
  }
  // zonePool's shares with the berries working in the chapter's region, or those bm sets (boostOf). The game weighs each
  // species it can draw by that species' boost, so every share that is on scales by its boost and the shares that are
  // on keep their total; shares that are off stay as the game reports them. A species the berry rules out (Cheri: all
  // but Common) is off only while it works: share 0, with its share without the berry (plain), the berry (held) and
  // when it ends on the game's clock (until), so it stays a source. A table it leaves nothing of is drawn as if no berry
  // worked, as in the game.
  function encounterPool(node, ch, bm = null) {
    const pool = NS.Adventure.zonePool(node, ch, true, null, true) || [], reg = regionOfCh(ch);
    if (bm ? !(bm.rare || bm.dex > 1) : !berryOn(reg)) return vivillonSplit(pool);
    let total = 0, sum = 0;
    const w = pool.map((e) => { if (!e.on) return 0; const p = +e.pct || 0, x = p * boostOf(e.id, reg, bm); total += p; sum += x; return x; });
    if (!(sum > 0)) return vivillonSplit(pool);
    const held = bm ? bm.rare : rareBerry(reg)?.key, until = gameNow() + berryLeft('rare', reg);
    return vivillonSplit(pool.flatMap((e, i) => (!e.on ? [e] : w[i] > 0 ? [{ ...e, pct: w[i] / sum * total }]
      : held && +e.pct > 0 ? [{ ...e, on: false, pct: 0, plain: +e.pct, held, until }] : [])));
  }
  const chapterName = (ch) => tr(NS.STORY.CHAPTERS[ch]?.name || '');
  // A chapter's name, with its region when that is not the one you are in
  const placeName = (ch) => { const reg = regionOfCh(ch); return reg && reg !== curRegion() ? `${regionName(reg)} · ${chapterName(ch)}` : chapterName(ch); };
  // An item's name: the panel language's pack names it by its id; else the game's name, put in the panel's language
  function itemName(k) {
    const shown = NS.ITEM_NAMES?.[k];
    if (panelOwn()) {
      const v = panelItems()?.[k];
      if (typeof v === 'string' && v) return v;
      const t = panelText(shown);
      if (t) return t;
    }
    return shown || k;
  }

  function poolOfNode(node, ch) {
    if (!node) return [];
    // A spirit battle ends in a gift, not a catch, and a Mega boss on the route (nocatch) only leaves its stone
    if (node.type === 'static') return node.id && !node.spirit && !node.nocatch ? [{ id: node.id, on: true }] : [];
    // A Mega Raid's boss (megaRaid, in its own zone) cannot be caught
    if (node.type !== 'wild' || node.megaRaid) return [];
    // A free roamer takes precedence over both the regular and phenomenon encounter pools.
    if (node.roamer && roamFree(node.roamer)) return [{ id: node.roamer, on: true }];
    let pool = [];
    try { pool = encounterPool(node, ch); } catch {}
    if (!node.phenom) return pool;
    // A wild phenomenon can also give its own species; which one is only drawn when the battle starts
    const extra = [...phenomSpecies(node.phenom, node.phenomW, weatherAt(node, ch)).keys()]
      .filter((id) => !pool.some((e) => e.on && e.id === id)).map((id) => ({ id, on: true, ph: node.phenom }));
    return [...pool, ...extra];
  }
  // Conditions a whole route step needs: day or night routes, and the cave room open only at low tide.
  // The game leaves such a step out of the runs it builds at other times.
  function stepNeeds(step) {
    const out = [];
    if (step.day || step.night) out.push(step.night ? 'night' : 'day');
    if (step.tide === 'low' || step.tide === 'high') out.push('tide-' + step.tide);
    return out;
  }
  // The conditions a step waits for now, or at time t
  const stepWhen = (step, t = null) => stepNeeds(step).filter((k) => !condAt(k, t));
  // Route steps that can hold an item step in a run built now. The game rolls one for each route marked with
  // items, at ITEM_EVENT_CHANCE per run, and puts a Mega Stone found earlier and still waiting on its route step
  // (Mega.SPOTS, kept in S.mega.wait) in every run; League chapters line up only trainers.
  function itemRoutes(ch) {
    const chapter = NS.STORY.CHAPTERS[ch];
    if (!chapter || chapter.league) return [];
    const gems = gemSteps(ch);
    return (chapter.steps || []).filter((s) => s.kind === 'route' && (s.item || gems.has(s.name)) && !stepWhen(s).length);
  }
  // Names of a chapter's route steps where a Mega Stone waits to be picked up. Read off the save, since the game's
  // Mega.waitingAt also files a stone just found (S.mega.spot) into S.mega.wait; that one counts here too.
  function gemSteps(ch) {
    const out = new Set();
    try {
      const m = NS.Game.S.mega, reg = regionOfCh(ch);
      const wait = new Set([...(m?.wait && typeof m.wait === 'object' && !Array.isArray(m.wait) ? Object.keys(m.wait) : []), ...(m?.spot?.key ? [m.spot.key] : [])]);
      if (!wait.size) return out;
      for (const s of NS.Mega?.SPOTS || []) {
        const i = String(s.at).indexOf(':');
        if (wait.has(s.gem) && s.at.slice(0, i) === reg) out.add(s.at.slice(i + 1));
      }
    } catch {}
    return out;
  }
  // Whether a step lies indoors by its own scene. The game looks a node's scene up among those of the chapter you are in,
  // so a step of another chapter is told its own, as the game's map does since v0.6.33. undefined: left to the game
  const stepIndoor = (step, ch) => (typeof step.indoor === 'boolean' ? step.indoor : NS.SCENES?.resolve(step, ch)?.indoor);
  // Each entry keeps what its step needs (need: all of it) and its own conditions (any: one is enough;
  // null when it is off for a reason the clock does not change; a berry that rules it out ends on the clock, at until),
  // for the forecast. The node carries its chapter, as a built run's does, so a roamer's or a Mega Raid's weather
  // (MegaChapters.weatherAt) reads the right chapter.
  function stepPool(ch, steps, i, bm = null) {
    try {
      const pool = encounterPool({ ...steps[i], ch, indoor: stepIndoor(steps[i], ch), lv: steps[i].lv || NS.STORY.routeBand(ch, i, steps.length) }, ch, bm);
      const need = stepNeeds(steps[i]), when = need.filter((k) => !condAt(k));
      return pool.map((e) => {
        const any = e.when?.length ? e.when : e.on || e.held ? [] : null;
        return when.length ? { ...e, on: false, when: [...new Set([...when, ...(e.when || [])])], need, any } : { ...e, need, any };
      });
    } catch { return []; }
  }
  // A fixed encounter on a chapter's path (Snorlax, Rotom and its appliance forms, Spiritomb, Axew…). A run built now
  // holds it when all of the game's checks pass: no catch through it yet (once), the unlock it waits for, the items it
  // costs (spent only on a catch), the species it wants registered first, the time of day, its weather and a chance per
  // run. Like the game's Pokédex, a spirit battle (it ends in a gift) and a shiny one-off are not sources, nor is a Mega
  // boss on the route (nocatch: it only leaves its stone), though it stays a battle of the run.
  // need/any are clock conditions as for route steps; req lists what the clock does not change. shiny: that one-off too,
  // for the Balls thrown at it (burnFixed).
  function staticSource(ch, step, shiny = false) {
    const adv = ADV(), dex = NS.Game.S.dex || {};
    if (step?.kind !== 'static' || step.spirit || (step.shiny && !shiny) || step.nocatch || !Number.isInteger(step.id) || step.id <= 0 || (step.once && adv.gifts?.[step.once])) return null;
    const req = [];
    if (step.after && !adv.gifts?.[step.after]) req.push({ after: step.after });
    if (step.needs) {
      const need = +step.needN || 1;
      let have = 0;
      try { have = +NS.Game.withWallet(NS.Game.groupOf(regionOfCh(ch)), () => NS.Game.itemCount(step.needs)) || 0; } catch {}
      if (have < need) req.push({ item: step.needs, have, need });
    }
    if (Array.isArray(step.caught)) {
      const have = step.caught.filter((id) => dex[id]).length;
      if (have < step.caught.length) req.push({ caught: step.caught, have, need: step.caught.length });
    }
    const need = step.night ? ['night'] : step.day ? ['day'] : [], any = Array.isArray(step.skies) ? step.skies : [];
    const when = need.filter((k) => !condAt(k));
    if (any.length && !any.includes(staticWeather(ch, step))) when.push(...any);
    const chance = +step.chance > 0 && +step.chance < 1 ? +step.chance : 1;
    return { id: step.id, on: !req.length && !when.length, when, need, any, req, chance };
  }
  // The weather the game checks it against: the encounter's own climate in its chapter
  function staticWeather(ch, step) {
    try { return NS.WEATHER.current({ name: step.name, bg: step.bg, fallback: step.fallback, scene: step.scene, indoor: stepIndoor(step, ch), climate: step.climate, habitat: step.habitat, loot: step.loot, ch }); } catch { return null; }
  }
  // The game checks these conditions when building a run, not when fighting its already placed encounters.
  // Keep this separate from the minute-cached generation sources: passing a node or replacing the run expires it.
  function runStatics(ch) {
    const adv = ADV(), out = [];
    if (special(adv) || adv.chapter !== ch) return out;
    let upto = 0;
    for (let i = adv.node | 0; i < (adv.nodes?.length || 0); i++) {
      const node = adv.nodes[i];
      if (CATCH_TYPES.has(node?.type) || node?.type === 'trainer' || node?.type === 'gym') upto++;
      if (node?.type === 'static' && !node.spirit && !node.shiny && !node.nocatch && Number.isInteger(node.id) && node.id > 0) out.push({ node, upto });
    }
    return out;
  }

  // Every species one chapter can give, with whether it shows up right now.
  // ph marks species only a phenomenon adds here (rare).
  function chapterSpecies(ch) {
    const steps = (NS.STORY.CHAPTERS[ch]?.steps || []).filter((s) => s.kind === 'route');
    const out = new Map();
    steps.forEach((step, i) => {
      if (step.wild === 0) return;
      for (const e of stepPool(ch, steps, i)) {
        const m = out.get(e.id) || { id: e.id, on: false, when: new Set() };
        if (e.on) m.on = true; else { (e.when || []).forEach((w) => m.when.add(w)); if (e.held) m.held = e.held; }
        out.set(e.id, m);
      }
    });
    steps.forEach((step) => {
      const kind = phenomKind(step, ch);
      if (!kind) return;
      const blocked = stepWhen(step);
      const add = (id, w) => {
        let m = out.get(id);
        if (m && m.on && !m.ph) return;   // a regular encounter here already gives it
        if (!m) out.set(id, (m = { id, on: false, when: new Set(), ph: kind }));
        if (w || blocked.length) { if (!m.on) { blocked.forEach((k) => m.when.add(k)); if (w) m.when.add(w); } return; }
        m.on = true; m.ph = kind;
      };
      // While the step itself is out, its weather extras wait for their weather too
      const now = blocked.length ? null : weatherAt(step, ch);
      for (const id of phenomSpecies(kind, step.phenom, now).keys()) add(id);
      for (const [w, pool] of Object.entries(step.phenom || {})) {
        if (w !== now) for (const [id, n] of Object.entries(pool || {})) if (n > 0) add(+id, w);
      }
    });
    // Fixed encounters whose unlocks, items and catches are done; chance marks one a run holds only sometimes
    for (const step of NS.STORY.CHAPTERS[ch]?.steps || []) {
      const st = staticSource(ch, step);
      if (!st || st.req.length) continue;
      let m = out.get(st.id);
      if (!m) out.set(st.id, (m = { id: st.id, on: false, when: new Set(), st: true, chance: st.chance }));
      if (st.on) { m.on = true; m.ph = undefined; } else st.when.forEach((w) => m.when.add(w));
    }
    for (const { node } of runStatics(ch)) {
      const m = out.get(node.id) || { id: node.id, when: new Set(), st: true };
      m.on = true; m.ph = undefined; m.chance = 1;
      out.set(node.id, m);
    }
    return [...out.values()];
  }

  // Battles a run of this chapter has played by the end of each route step: its wild Pokémon and trainers, and one
  // for each trainer or gym step before it. A step the game leaves out now adds none. A fixed encounter, which a run
  // does not always hold, counts as one more battle for itself only.
  function battlesBy(ch) {
    const by = new Map();
    let n = 0;
    for (const s of NS.STORY.CHAPTERS[ch]?.steps || []) {
      if (s.kind === 'route') { if (!stepWhen(s).length) n += (+s.wild || 0) + (+s.trainers || 0); by.set(s, n); }
      else if (s.kind === 'trainer' || s.kind === 'gym') n++;
      else if (s.kind === 'static') by.set(s, n + 1);
    }
    return { by, total: n };
  }
  // Where each species can be caught in the unlocked chapters of one region, cached per minute of the game's clock, which
  // its weather, day, night and tides turn on: route steps, phenomena and fixed encounters. A spot that is on keeps how
  // often a run meets it (exp, expected encounters) and the battles played by its last step (upto); one that is off keeps
  // each step's conditions (occ) for the forecast, or what a fixed encounter still waits for (req), and the same two for
  // while it holds (offExp, offUpto), from the game's share for an entry it leaves out (its share without the berry for
  // one the rare-family berry rules out, held), for display. st marks a spot only a fixed encounter gives, with its
  // chance per run.
  let spotCache = { stamp: '', maps: new Map() };
  function sourceIndex(reg) {
    const adv = ADV();
    const unlocked = adv.unlocked | 0;
    let phase = '';
    try { phase = NS.DAYTIME.phase().key; } catch {}
    const stamp = [trainerKey(), unlocked, adv.chapter, phase, Math.floor(gameNow() / 60000)].join('|');
    if (spotCache.stamp !== stamp) spotCache = { stamp, maps: new Map() };
    // Berry shares follow a berry starting or running out, and a Pokédex berry species getting registered
    const boost = (rareBerry(reg)?.key || '') + ':' + berryMult('dex', reg), home = homeOf(reg), known = spotCache.maps.get(reg);
    if (known && known.boost === boost && !known.unreg.some((id) => regCaught(id, home))) return known.map;
    const map = new Map();
    const CH = NS.STORY.CHAPTERS;
    for (let ch = 0; ch <= unlocked && ch < CH.length; ch++) {
      if (!CH[ch] || CH[ch].league || regionOfCh(ch) !== reg) continue;
      addChapterSpots(map, ch);
    }
    spotCache.maps.set(reg, { map, boost, unreg: berryMult('dex', reg) > 1 ? [...new Set([...map.keys()].map(drawBase))].filter((id) => !regCaught(id, home)) : [] });
    return map;
  }
  // One chapter's spots, as sourceIndex reckons them, added to a map of each species to its spots
  function addChapterSpots(map, ch) {
    const CH = NS.STORY.CHAPTERS;
    const steps = (CH[ch].steps || []).filter((s) => s.kind === 'route');
    const { by } = battlesBy(ch);
    const spotOf = (id, ph) => {
      const list = map.get(id) || [];
      let r = list.find((x) => x.ch === ch);
      if (!r) { r = { ch, on: false, exp: 0, upto: 0, offExp: 0, offUpto: 0, when: new Set(), occ: [], ph }; list.push(r); map.set(id, list); }
      return r;
    };
    steps.forEach((step, i) => {
      if (step.wild === 0) return;
      // A step the clock leaves out of runs now counts its own battles towards the rate it gives while it is in
      const offBy = (by.get(step) || 0) + (stepWhen(step).length ? (+step.wild || 0) + (+step.trainers || 0) : 0);
      for (const e of stepPool(ch, steps, i)) {
        const r = spotOf(e.id);
        if (e.on) { r.on = true; r.exp += (+step.wild || 0) * (+e.pct || 0); r.upto = Math.max(r.upto, by.get(step) || 0); }
        else {
          (e.when || []).forEach((w) => r.when.add(w)); r.occ.push({ step, need: e.need, any: e.any, ...(e.held && { until: e.until }) });
          if (e.held) r.held = e.held;
          r.offExp += (+step.wild || 0) * (+(e.plain ?? e.pct) || 0); r.offUpto = Math.max(r.offUpto, offBy);
        }
      }
    });
    // Phenomenon-only spots, used where no regular encounter gives the species
    steps.forEach((step) => {
      const kind = phenomKind(step, ch);
      if (!kind) return;
      const need = stepNeeds(step), blocked = need.filter((k) => !condAt(k));
      const offBy = (by.get(step) || 0) + (blocked.length ? (+step.wild || 0) + (+step.trainers || 0) : 0);
      const add = (id, share, w) => {
        const known = map.get(id)?.find((x) => x.ch === ch);
        if (known && known.on && !known.ph) return;
        const r = known || spotOf(id, kind);
        if (w || blocked.length) {
          if (!r.on) {
            blocked.forEach((k) => r.when.add(k)); if (w) r.when.add(w); r.occ.push({ step, need, any: w ? [w] : [] });
            if (share > 0) { r.offExp += phenomRun() * share; r.offUpto = Math.max(r.offUpto, offBy); }
          }
          return;
        }
        r.on = true; r.ph = kind;
        r.exp += phenomRun() * share;   // a rough share of one run, far below any regular spot
        r.upto = Math.max(r.upto, by.get(step) || 0);
      };
      const now = blocked.length ? null : weatherAt(step, ch);
      for (const [id, share] of phenomSpecies(kind, step.phenom, now)) add(id, share);
      for (const [w, pool] of Object.entries(step.phenom || {})) {
        if (w !== now) for (const [id, n] of Object.entries(pool || {})) if (n > 0 && /^\d+$/.test(id)) add(+id, 0, w);
      }
    });
    // Fixed encounters: one a run while their conditions hold, or the chance of one
    for (const step of CH[ch].steps || []) {
      const st = staticSource(ch, step);
      if (!st) continue;
      const known = map.get(st.id)?.find((x) => x.ch === ch);
      const r = known || Object.assign(spotOf(st.id), { st: step, chance: st.chance });
      if (st.on) { r.on = true; r.ph = undefined; r.exp += st.chance; r.upto = Math.max(r.upto, by.get(step) || 0); }
      else {
        r.offExp += st.chance; r.offUpto = Math.max(r.offUpto, by.get(step) || 0);
        if (st.req.length) r.req = st.req;
        else { st.when.forEach((w) => r.when.add(w)); r.occ.push({ step, need: st.need, any: st.any }); }
      }
    }
  }
  function spotIndex(reg) {
    const base = sourceIndex(reg), ch = ADV().chapter;
    if (regionOfCh(ch) !== reg) return base;
    const placed = runStatics(ch);
    if (!placed.length) return base;
    const map = new Map(base);
    for (const { node, upto } of placed) {
      const spots = map.get(node.id) || [], known = spots.find((s) => s.ch === ch);
      const live = { ...known, ch, on: true, exp: Math.max(1, known?.exp || 0), upto, when: new Set(), occ: [], st: node, chance: 1, ph: undefined, req: undefined };
      map.set(node.id, known ? spots.map((s) => s === known ? live : s) : [...spots, live]);
    }
    return map;
  }
  // One chapter's spots, reached or not, each species to its spot there, as the Pokédex reckons them; worked out again
  // when the clock's phase, the minute or the region's berries change
  let chSpotCache = new Map();
  function chapterSpots(ch) {
    const CH = NS.STORY.CHAPTERS, reg = regionOfCh(ch);
    if (!CH[ch] || CH[ch].league) return new Map();
    let phase = '';
    try { phase = NS.DAYTIME.phase().key; } catch {}
    const stamp = [phase, Math.floor(Date.now() / 60000), rareBerry(reg)?.key || '', berryMult('dex', reg)].join('|'), known = chSpotCache.get(ch);
    if (known?.stamp === stamp) return known.map;
    const all = new Map();
    addChapterSpots(all, ch);
    const map = new Map([...all].map(([id, list]) => [id, list[0]]));
    chSpotCache.set(ch, { stamp, map });
    return map;
  }
  // The chapter where the story first has each species wild or as a fixed encounter, up to a chapter; rebuilt once an
  // hour, like laterIndex
  let firstCache = { stamp: '', map: null };
  function firstSeenIndex(upto) {
    const stamp = upto + '|' + Math.floor(gameNow() / HOUR);
    if (firstCache.stamp === stamp) return firstCache.map;
    const map = new Map(), CH = NS.STORY.CHAPTERS, add = (id, ch) => { if (Number.isInteger(id) && id > 0 && !map.has(id)) map.set(id, ch); };
    for (let ch = 0; ch <= upto && ch < CH.length; ch++) {
      if (!CH[ch] || CH[ch].league) continue;
      const steps = (CH[ch].steps || []).filter((s) => s.kind === 'route');
      steps.forEach((s, i) => { if (s.wild !== 0) for (const e of stepPool(ch, steps, i)) add(e.id, ch); });
      for (const s of CH[ch].steps || []) if (s.kind === 'static' && !s.spirit && !s.shiny && !s.nocatch) add(s.id, ch);
    }
    firstCache = { stamp, map };
    return map;
  }
  // A gym's step as the game builds it now: some have another leader or another team by night (atNight)
  const gymNow = (s) => (s?.atNight && NS.DAYTIME?.phase().key === 'night' ? { ...s, ...s.atNight } : s);
  // A chapter ahead, as the story tables lay it out: its gym (leader, badge, the leader's team and the level cap), the
  // species the story first has there (wild, each with its spot as the Pokédex reckons it; a phenomenon's alone left
  // out, as rare), its gifts (a choice of Pokémon or items; taken or not), fixed encounters, trades (a fossil revived, a
  // town's trade), items found and eggs. Shown, never acted on.
  // At most PREVIEW_NEW new species are drawn per chapter, the most often met first; the rest named on hover
  const PREVIEW_CHAPTERS = 3, PREVIEW_NEW = 10;
  const previewChapters = () => { const CH = NS.STORY.CHAPTERS || [], from = (ADV().unlocked | 0) + 1; return Array.from({ length: PREVIEW_CHAPTERS }, (_, i) => from + i).filter((ch) => CH[ch]); };
  function chapterPreview(ch) {
    const ST = NS.STORY, adv = ADV(), steps = ST.CHAPTERS[ch]?.steps || [], gym = gymNow(steps.find((s) => s.kind === 'gym'));
    const spots = chapterSpots(ch), first = firstSeenIndex((adv.unlocked | 0) + PREVIEW_CHAPTERS);
    let team = [];
    if (gym) { try { team = ST.gymTeam(ch, gym) || gym.team || []; } catch { team = gym.team || []; } }
    const out = { ch, gym: gym ? { leader: gym.leader || gym.name, badge: gym.badge || null, team, cap: btGymCap(ch) } : null, fresh: [], gifts: [], statics: [], trades: [], items: [], eggs: [] };
    for (const [id, s] of spots) if (!s.st && !s.ph && first.get(id) === ch) out.fresh.push({ id, spot: s });
    out.fresh.sort((a, b) => shownRate(b.spot) - shownRate(a.spot));
    for (const s of steps) {
      if (s.kind === 'gift' && s.gift) out.gifts.push({ s, choices: (s.gift.choices || []).filter(Number.isInteger), items: [...(s.gift.items || [])], taken: !!(s.gift.key && adv.gifts?.[s.gift.key]) });
      else if (s.kind === 'static' && !s.spirit && !s.shiny && !s.nocatch && Number.isInteger(s.id) && s.id > 0) out.statics.push({ id: s.id, s, spot: spots.get(s.id) || null });
      else if (s.kind === 'trade') for (const [item, id] of s.offers || []) out.trades.push({ item, id });
      else if (s.kind === 'heal') for (const [give, id] of ST.TOWN_TRADES?.[s.name] || []) { if (!out.trades.some((x) => x.give === give && x.id === id)) out.trades.push({ give, id }); }
      else if (s.kind === 'find' && s.item && !out.items.includes(s.item)) out.items.push(s.item);
      else if (s.kind === 'egg') out.eggs.push({ ids: [].concat(s.id).filter(Number.isInteger) });
      if (s.kind === 'route') for (const [key, e] of Object.entries(s.loot || {})) { const m = /^egg:(\d+)$/.exec(key); if (m && e) out.eggs.push({ ids: [+m[1]] }); }
    }
    return out;
  }

  function weatherAt(node, ch) {
    if (!node) return null;
    const step = (NS.STORY.CHAPTERS[ch]?.steps || []).find((s) => s.kind === 'route' && s.name === node.name);
    try {
      return NS.WEATHER.current({ ch, name: node.name, bg: node.bg, climate: step?.climate, indoor: stepIndoor(step || node, ch), areas: node.areas });
    } catch { return null; }
  }
  const cond = (k) => { try { const c = NS.DAYTIME.cond(k); return { icon: c.icon, name: condName(k, c.name) }; } catch { return { icon: '', name: k }; } };
  // The game's own text without its emoji, for a line of the panel's pixel type
  const noEmoji = (s) => s.replace(/\p{Extended_Pictographic}\ufe0f?\s*/gu, '');
  const weatherInfo = (k) => { try { const i = NS.WEATHER.info(k); return { key: k, icon: i.icon, name: condName(k, i.name) }; } catch { return { key: k, ...cond(k) }; } };

  // ---------- Phenomena: rustling grass, dust clouds, passing shadows, rippling water ----------
  // Every node of a run is fixed when the run starts. In a phenomenon region, a step with wild Pokémon
  // may turn one of its wild nodes into a phenomenon (node.phenom); some of those are items instead.
  // The species is only drawn when the battle starts: the kind's own species, the step's weather extras,
  // or the step's usual Pokémon. Like the game's Pokédex, only the species a phenomenon adds are tracked.
  const PH_ICON = (k) => `assets/ui/phenom-${k}.svg`;
  const PH_EMPTY_RUNS = 100;   // runs without a matching phenomenon are common; pause only after this many
  const PHENOM = () => { try { return NS.CONFIG?.PHENOMENA || null; } catch { return null; } };
  function phenomKind(step, ch) {
    const P = PHENOM();
    if (!P || !step?.wild || !P.REGIONS?.includes(regionOfCh(ch))) return null;
    return Object.entries(P.KINDS || {}).find(([, v]) => v?.bg?.includes(step.bg))?.[0] || null;
  }
  // Species a phenomenon of this kind can add, with their share of its encounters
  function phenomSpecies(kind, extra, weather) {
    const P = PHENOM();
    const all = [...Object.entries(P?.KINDS?.[kind]?.pool || {}), ...Object.entries((weather && extra?.[weather]) || {})];
    const total = all.reduce((a, [, w]) => a + (+w || 0), 0) || 1;
    const out = new Map();
    for (const [k, w] of all) if (/^\d+$/.test(k) && +w > 0) out.set(+k, (out.get(+k) || 0) + w / total);
    return out;
  }
  // Average chance that one step's phenomenon is a wild one
  const phenomRun = () => { const P = PHENOM(); return P ? ((+P.CHANCE?.[0] || 0) + (+P.CHANCE?.[1] || 0)) / 2 * (1 - (+P.ITEM || 0)) : 0; };
  // Only the game's own phenomenon kinds become an icon path
  const phIcon = (k, cls = 'cc-phq') => (k && Object.hasOwn(PHENOM()?.KINDS || {}, k) ? `<img class="${cls}" src="${PH_ICON(k)}" alt="">` : '');
  // True when the targets catchable here right now only come from phenomena
  const onlyPhenom = (species, targets) => { const hit = species.filter((s) => s.on && targets.has(s.id)); return hit.length > 0 && hit.every((s) => s.ph); };
  // A run holds the targets catchable here now only by chance when all of them are such fixed encounters: the best chance
  const pickChance = (species, targets) => { const hit = species.filter((s) => s.on && targets.has(s.id)); return hit.length && hit.every((s) => s.chance < 1) ? Math.max(...hit.map((s) => s.chance)) : 1; };

