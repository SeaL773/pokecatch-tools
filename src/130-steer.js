  // ---------- Shiny landing ----------
  // A fresh run numbers its wild battles in step order, so restarting or switching chapters at the right moment picks the
  // step, and so the table, the shiny number draws from. A shiny met on the wrong species can be met again: leaving during
  // its battle hands the number back. Moves are the map's own buttons, paced like every other move. A phenomenon, roamer
  // or item step can still shift a fresh run, so every tick plans again from the run the game actually built.
  const LAND_AHEAD = 40;     // more wild battles than a fresh run of any chapter holds
  const LAND_TRIES = 10;     // moves for one shiny number before leaving it be
  const LAND_MARGIN = 0.05;  // the run in progress keeps a shiny unless a move gives a target this much more often
  let landing = null;        // the plan holding the run or moving for a shiny this tick
  let landRun = { n: -1, moves: 0 };
  // The species steering goes for at battle n: the pick made for it, or the targets. A pick is over once its battle has
  // passed, or on another trainer's save.
  const choiceAt = (n) => shinyChoices.find((c) => c.n === n && c.who === trainerKey()) || null;
  const choiceFor = (n) => choiceAt(n)?.id || null;
  // A pick steering found no place for this tick gives way to the targets (pickOff: its battle)
  let pickOff = -1;
  const landIds = (n) => { const id = n === pickOff ? null : choiceFor(n); return id ? new Set([id]) : shinyPicks; };
  function saveChoices(list) {
    shinyChoices = list.sort((a, b) => a.n - b.n);
    if (list.length) store.set('shinyChoice', list); else store.del('shinyChoice');
  }
  const setChoice = (n, c) => saveChoices([...shinyChoices.filter((x) => x.n !== n), ...(c ? [c] : [])]);
  // Picks for battles passed or of another trainer go; once the game's berry table is there, so do saved draw berries
  // that are not draw berries
  function normChoice() {
    const who = trainerKey(), w = wildAfterMove(), table = !!NS?.CONFIG?.BUFF_BERRIES;
    let changed = false;
    const keep = shinyChoices.flatMap((c) => {
      if ((who && c.who !== who) || c.n < w) { changed = true; return []; }
      if (!table || !c.draws) return [c];
      const draws = drawsOf(c.draws);
      if (draws.length === c.draws.length) return [c];
      changed = true;
      const { draws: _, ...rest } = c;
      return [draws.length ? { ...rest, draws } : rest];
    });
    if (changed) saveChoices(keep);
  }
  // A veiled draw (a ghost before the Silph Scope) cannot be caught
  const veiledOn = (node, id) => { try { return !!node?.veil?.some((k) => NS.Game.DEX[id].types.includes(k)) || !!node?.veilIds?.includes(id); } catch { return false; } };
  // The capture berry battle n meets: the active one while it lasts until then, at the recent pace, or until the moment
  // given (at)
  function captureAt(n, reg, at = null) {
    const m = berryMult('capture', reg);
    if (!(m > 1)) return m;
    const left = berryLeft('capture', reg);
    if (at != null) return left <= at - gameNow() ? 1 : m;
    const pace = pacePerHour();
    return pace && left < (n - wildNext()) / pace * HOUR ? 1 : m;
  }
  // ---------- Draw berries ----------
  // The rare-family berries (Cheri, Bluk, Nanab) and the Pokédex berry change which species a wild battle draws, not
  // whether it is shiny: the game weighs the table by them as the battle starts. Battle n meets, in a region, each one
  // working now while it lasts until then (at the recent pace, and no sooner than `after` ms from now for a draw at a
  // later moment), and the berries eaten for it (draws, their keys), which steering eats on that region's side of an
  // unfinished link (onLandSide), so they work there. One family holds one buff, so a rare-family berry eaten replaces
  // the one working. As { rare: key or null, dex: multiplier } (boostOf).
  const DRAW_FAMILIES = ['rare', 'dex'];
  // The draw berries of a list, once each, in its order: keys of the game's berry table in a draw family
  const drawsOf = (list) => [...new Set((Array.isArray(list) ? list : []).filter((k) => keyLike(k) && Object.hasOwn(NS?.CONFIG?.BUFF_BERRIES || {}, k) && DRAW_FAMILIES.includes(NS.CONFIG.BUFF_BERRIES[k]?.family)))];
  function drawBoosts(n, reg, draws = [], after = 0) {
    const pace = pacePerHour(), wait = Math.max(after, pace ? Math.max(0, n - wildNext()) / pace * HOUR : 0);
    const lasts = (f) => berryLeft(f, reg) > wait;
    const out = { rare: lasts('rare') ? rareBerry(reg).key : null, dex: lasts('dex') ? berryMult('dex', reg) : 1 };
    for (const key of draws) {
      const b = NS.CONFIG?.BUFF_BERRIES?.[key];
      if (!b) continue;
      if (b.family === 'rare') out.rare = key;
      else if (b.family === 'dex') out.dex = Math.max(out.dex, +b.mult || 1);
    }
    return out;
  }
  // Whether battle n meeting `meets` (drawBoosts) already has what berry `key` would give its draw
  const drawHas = (meets, key) => { const b = NS.CONFIG?.BUFF_BERRIES?.[key]; return !b || (b.family === 'rare' ? meets.rare === key : meets[b.family] >= (+b.mult || 1)); };
  // A berry held in the bag a region's battles take from, or in the bag you have now (no region). Until a new region's
  // league joins its PC to the one before (S.link), each side keeps its own bag and the game swaps them as you cross,
  // so a berry for a battle on the other side comes from that side's (Game.withWallet reads it); heldAny counts both
  const heldCount = (key, reg = null) => {
    try { const G = NS.Game, n = reg == null ? G.itemCount(key) : G.withWallet(G.groupOf(reg), () => G.itemCount(key)); return Math.max(0, +n || 0); } catch { return 0; }
  };
  const heldAny = (key) => { const L = NS.Game.S?.link; return L ? heldCount(key, L.from) + heldCount(key, L.to) : heldCount(key); };
  // The draw berries to list what battle n gives with, those held that change what it meets: each rare-family berry
  // (they work differently, none is the strongest) and the strongest Pokédex berry; each alone, then each rare-family
  // one with the Pokédex one. The first, none; those that end another berry's time (drawSwaps) last, so what comes
  // without that is listed so. One held on either side of an expedition counts where its bag is (landOdds).
  function drawWorlds(n) {
    const meets = drawBoosts(n, curRegion()), B = NS.CONFIG?.BUFF_BERRIES || {};
    const rare = Object.keys(B).filter((k) => B[k]?.family === 'rare' && heldAny(k) > 0 && !drawHas(meets, k));
    const top = topBerry('dex'), dex = top && heldAny(top[0]) > 0 && !drawHas(meets, top[0]) ? top[0] : null;
    return [[], ...rare.map((k) => [k]), ...(dex ? [[dex], ...rare.map((k) => [k, dex])] : [])].sort((a, b) => drawSwaps(a) - drawSwaps(b));
  }
  // Whether eating these draw berries takes the place of another rare-family berry working now, its time left lost
  function drawSwaps(draws) {
    const cur = rareBerry(curRegion())?.key;
    return !!cur && draws.some((k) => k !== cur && NS.CONFIG.BUFF_BERRIES[k]?.family === 'rare');
  }
  // The draw berries steering can eat for battle n: those its pick needs, held, with it and the berry switch on
  const landDraw = (n) => (shinyAuto && shinyFed() && n !== pickOff ? drawsOf(choiceAt(n)?.draws).filter((k) => heldAny(k) > 0) : []);
  // Steering eats a capture berry for a shiny whose one ball needs one: with it and the berry switch on and one held in
  // the bag of the region it lands in
  const landEats = (reg) => { try { return shinyAuto && shinyFed() && captureBerries().some(([k]) => heldCount(k, reg) > 0); } catch { return false; } };
  // Whether the one ball after battle n catches a species in region reg: with the capture berry it meets (ok; at a later
  // moment, at); else the weakest capture berry in that region's bag that makes it hold, so a stronger one is kept for a
  // harder ball, or the weakest there is that does when none there does (lack) (berry); and whether steering eats it
  // for it (eat)
  function catchOdds(id, n, reg, eat = landEats(reg), at = null) {
    const need = catchNeed(n), ok = catchChance(id, captureAt(n, reg, at)) > need;
    if (ok) return { ok, berry: null, eat: false };
    const fit = captureBerries().filter(([, b]) => catchChance(id, +b.mult) > need), held = fit.find(([k]) => heldCount(k, reg) > 0);
    const berry = held || fit[0];
    return berry ? { ok, berry: berry[0], eat: !!(eat && held), ...(!held && { lack: true }) } : { ok, berry: null, eat: false };
  }
  // What steering's berries are now, for what caches catchOdds and the draws: its switch, and the capture and draw
  // berries held in each bag
  const bagKey = () => {
    try {
      const L = NS.Game.S.link, keys = [...captureBerries().map(([k]) => k), ...drawsOf(Object.keys(NS.CONFIG?.BUFF_BERRIES || {}))];
      return `${shinyAuto && shinyFed() ? 1 : 0}:${(L ? [L.from, L.to] : [null]).map((r) => keys.filter((k) => heldCount(k, r) > 0).join(',')).join('/')}`;
    } catch { return ''; }
  };
  // What the chapters' tables and weather read besides the clock: the trainer, the chapters unlocked, what the game is
  // forced to, the gifts taken (quest species, veils), and the roamers and Mega Raids that set a chapter's weather, with
  // the roaming berry, which has those raids stay longer
  const routeWorld = () => {
    const S = NS.Game.S, adv = ADV();
    return JSON.stringify([trainerKey(), adv.unlocked, NS.DAYTIME?.forced, NS.WEATHER?.forced, adv.gifts, NS.MegaChapters?.open?.(), S.mega?.s, S.roam?.at, S.roam?.caught, S.buffs?.roam, S.link?.side]);
  };
  // The table and the draws of each step of a fresh run, kept while what they read stays: routeWorld, the time of day,
  // the weather hour, the tide, the season and the game's day (the Friend Safari, the spots of the day). The battle, the
  // bags, the picks and the run under way change no table.
  let routeTables = null;
  function shinyTables() {
    if (shinyPass?.tables) return shinyPass.tables;
    const now = gameNow(), D = NS.DAYTIME;
    const key = [D?.phase?.().key, D?.season?.().key, NS.Underground?.dayKey?.(now), Math.floor(now / (NS.CONFIG?.WEATHER?.SLOT_MS || HOUR)), NS.STORY.lowTide?.(now), routeWorld()].join('|');
    if (routeTables?.key !== key) routeTables = { key, steps: new Map() };
    if (shinyPass) shinyPass.tables = routeTables;
    return routeTables;
  }
  // What a draw reads of the save besides its table and berries: the part of the world a Vivillon's pattern comes from,
  // and with a Pokédex berry (dex) the species registered in each region, which it leaves alone
  function shinyDrawKey(dex) {
    const k = dex ? 'dexKey' : 'zoneKey';
    if (shinyPass?.[k] != null) return shinyPass[k];
    const zone = NS.FORMS?.vivillonZone ? vivNext(() => NS.FORMS.vivillonZone()) : '';
    const key = dex ? JSON.stringify([zone, Object.entries(NS.Game.S.dex || {}).map(([id, e]) => [id, e?.regs])]) : String(zone);
    if (shinyPass) shinyPass[k] = key;
    return key;
  }
  // Battle n's draw on a step of a fresh run with the berries bm sets, each step keeping those of the last few battles.
  // The steps of the run under way hold phenomena, roamers and tables of their own, so they are drawn anew each pass.
  function routeDraw(ch, at, n, bm) {
    const steps = shinyTables().steps, key = `${ch}:${at.i}`;
    let table = steps.get(key);
    if (!table) steps.set(key, table = { node: routeNode(ch, at), draws: new Map() });
    const bk = `${bm.rare}:${bm.dex}`, state = shinyDrawKey(bm.dex > 1);
    let draws = table.draws.get(bk);
    if (draws?.state !== state) table.draws.set(bk, draws = { state, map: new Map() });
    if (!draws.map.has(n)) {
      const r = previewWild(table.node, ch, n, bm, true, table);
      if (draws.map.size >= SHINY_LIST * 2) draws.map.delete(draws.map.keys().next().value);
      draws.map.set(n, r.entries);
    }
    return { node: table.node, entries: draws.map.get(n) };
  }
  // What battle n gives on a node, or on a step of a fresh run (at): its draw with the draw berries it meets and those
  // eaten for it (draws, those held in the bag of the chapter's region), each species with catchOdds, which reads the
  // battle, the species and the region but not the step, a veiled one caught by nothing
  function landEntries(node, ch, n, draws, at = null) {
    const reg = regionOfCh(ch), k = `${n}|${reg}|${draws.join()}`;
    let state = shinyPass?.draws.get(k);
    if (!state) {
      state = { bm: drawBoosts(n, reg, draws.filter((key) => heldCount(key, reg) > 0)), eat: landEats(reg), odds: new Map(), run: null };
      shinyPass?.draws.set(k, state);
    }
    let entries;
    try {
      if (at) ({ node, entries } = routeDraw(ch, at, n, state.bm));
      else {
        if (state.run?.node !== node) state.run = { node, entries: previewWild(node, ch, n, state.bm, true).entries };   // this run's step n falls on
        entries = state.run.entries;
      }
    } catch (err) { fault('landEntries', err); return []; }
    return entries.map((e) => {
      if (veiledOn(node, e.id)) return { ...e, ok: false, berry: null, eat: false, veiled: true };
      if (!state.odds.has(e.id)) state.odds.set(e.id, catchOdds(e.id, n, reg, state.eat));
      return { ...e, ...state.odds.get(e.id) };
    });
  }
  // That, with the species steering goes for in it (hits); p adds up those caught, with the capture berry steering eats
  function landOdds(node, ch, n, draws = [], at = null) {
    const entries = landEntries(node, ch, n, draws, at), ids = landIds(n);
    const hits = entries.filter((e) => ids.has(e.id) && !e.veiled);
    return { p: hits.reduce((s, e) => s + (e.ok || e.eat ? e.p : 0), 0), hits, entries };
  }
  // A chapter's wild battles in the order a run built now (or at time t) numbers them: each route step on then, once
  // per wild Pokémon
  function freshWilds(ch, t = null) {
    const c = NS.STORY.CHAPTERS[ch], out = [];
    if (!c || c.league) return out;
    const routes = (c.steps || []).filter((s) => s.kind === 'route');
    routes.forEach((step, i) => { if (!stepWhen(step, t).length) for (let k = 0; k < (+step.wild || 0); k++) out.push({ step, i, len: routes.length }); });
    return out;
  }
  // The node such a run puts a route step's wild Pokémon on, field by field as the game builds it, but told whether it is
  // indoors (stepIndoor): the game finds that out once you are there
  function routeNode(ch, { step, i, len }) {
    const node = { name: step.name, bg: step.bg, fallback: step.fallback, scene: step.scene, indoor: stepIndoor(step, ch), climate: step.climate, habitat: step.habitat, loot: step.loot, ch };
    if (step.tides || step.tide) node.tides = true;
    const lv = step.lv || NS.STORY.routeBand(ch, i, len);
    if (lv) node.lv = lv;
    if (step.species) node.species = step.species;
    if (step.veil && !ADV().gifts?.[step.veil.after]) { node.veil = step.veil.types || []; node.veilIds = step.veil.ids; }
    return { ...node, type: 'wild', areas: step.areas };
  }
  // Chapters whose route steps can give one of the species now, or once a berry ruling it out ends (held: landOdds draws
  // with the berries the battle meets), from the minute-cached source index; every chapter unlocked when ids is null, as
  // its draws tell what it gives without going over every species. Never a League, nor where a roamer would take one of
  // the run's wild nodes.
  function landChapters(ids = shinyPicks) {
    const out = new Set(), roamAt = new Set(roamList().filter((r) => !r.caught).map((r) => roamChapter(r.id))), CH = NS.STORY.CHAPTERS;
    if (!ids) return [...CH.keys()].filter((ch) => ch <= (ADV().unlocked | 0) && !CH[ch].league && !roamAt.has(ch) && regionOpen(regionOfCh(ch)));
    for (const { key } of NS.STORY.REGIONS || []) {
      if (!key || !regionOpen(key)) continue;
      const idx = spotIndex(key);
      for (const id of ids) {
        for (const s of idx.get(id) || []) if ((s.on || s.held) && !s.st && !s.ph && !roamAt.has(s.ch) && !CH[s.ch]?.league) out.add(s.ch);
      }
    }
    return [...out].sort((a, b) => a - b);
  }
  // The next shiny number and where it lands: on this run (stay), on a fresh run of a chapter started now (move), or on
  // one started later, once only j battles are left before it (later), each the place that gives its goal most often.
  // The goal is the first target, or the first two and so on, as soon as the best place for them lands the shiny more
  // likely than not within the tries left; all targets when none does. So earlier targets come first, and a later one
  // takes over once an earlier one is out of reach. A shiny battle on now keeps its number when the run is left.
  // A pick made for that shiny stands in for the targets.
  const goalP = (o, goal) => o.hits.reduce((s, e) => s + ((e.ok || e.eat) && goal.has(e.id) ? e.p : 0), 0);
  function landGoal(opts, picks, left) {
    const ids = [...picks];
    for (let k = 1; k < ids.length; k++) {
      const goal = new Set(ids.slice(0, k)), p = Math.max(0, ...opts.map((o) => goalP(o, goal)));
      if (1 - (1 - p) ** left >= 0.5) return goal;
    }
    return new Set(ids);
  }
  function landPlan() {
    if (!shinyPass) return withShiny(landPlan);
    const adv = ADV();
    if ((!shinyPicks.size && !shinyChoices.length) || !adv || special(adv)) return null;
    const w = wildNext(), b = adv.battle;
    const live = b?.wk === w - 1 ? liveShiny(b) : null;
    const next = live ? { n: b.wk, mult: 1, berry: null } : landNext();
    if (!next) return null;
    const ids = landIds(next.n);
    if (!ids.size) return null;
    // A pick needing draw berries is planned without them first, and counts on them (draws) only when no place lands it
    // otherwise; never for a battle on now, its species drawn
    const draws = live ? [] : landDraw(next.n), plan = landWith(adv, w, live, next, ids, []);
    return draws.length && ![plan.stay, plan.move, plan.later].some((o) => o?.g > 0) ? landWith(adv, w, live, next, ids, draws) : plan;
  }
  function landWith(adv, w, live, next, ids, draws) {
    const n = next.n, plan = { n, w, live, ids, draws, berry: next.berry, mult: next.mult, far: n - w > LAND_AHEAD, stay: null, move: null, later: null, goal: new Set(ids) };
    const at = live || plan.far ? null : numberedAhead(adv).find((x) => x.n === n);
    if (at && shinyAt(n, regionOfCh(adv.chapter), next.mult)) plan.stay = { i: at.i, ...landOdds(adv.nodes[at.i], adv.chapter, n, draws) };
    // A move now puts the shiny at index d of the fresh run, a restart once j battles are left at index j
    const d = n - wildAfterMove(), moves = [], later = [];
    for (const ch of landChapters(ids)) {
      if (!shinyAt(n, regionOfCh(ch), next.mult)) continue;
      const list = freshWilds(ch);
      let o;
      for (let j = Math.min(d, list.length - 1); j >= 0; j--) {
        if (!o || list[j].step !== list[j + 1]?.step) o = landOdds(null, ch, n, draws, list[j]);
        if (o.p > 0) (j === d ? moves : later).push({ ch, step: list[j].step, j, ...o });
      }
    }
    plan.goal = landGoal([...(plan.stay ? [plan.stay] : []), ...moves, ...later], ids, Math.max(1, LAND_TRIES - (landRun.n === n ? landRun.moves : 0)));
    if (plan.stay) plan.stay.g = goalP(plan.stay, plan.goal);
    for (const o of moves) {
      const g = goalP(o, plan.goal), best = plan.move;
      if (g > 0 && (!best || g > best.g + 1e-9 || (g > best.g - 1e-9 && o.ch === adv.chapter))) plan.move = { ...o, g };
    }
    // Of equal places ahead, this chapter's first, then the first one the battles reach
    for (const o of later) {
      const g = goalP(o, plan.goal), best = plan.later;
      if (g > 0 && (!best || g > best.g + 1e-9 || (g > best.g - 1e-9 && o.ch === adv.chapter && best.ch !== adv.chapter))) plan.later = { ...o, g };
    }
    return plan;
  }
  const pctText = (p) => `${Math.round(p * 1000) / 10}%`;
  const whoText = (o) => o.hits.filter((e) => e.ok || e.eat).map((e) => rawName(e.id) + (e.p < 0.9995 ? ' ' + pctText(e.p) : '')).join(' / ');
  function liveCatchable(plan) {
    const adv = ADV(), c = catchOdds(plan.live.id, plan.n, curRegion());
    return !veiledOn(adv.nodes?.[adv.node | 0], plan.live.id) && (c.ok || c.eat);
  }
  // What steering does with a plan: hold a shiny on now that it goes for (here), or leave it to meet it again where a
  // fresh run gives a target (reroll); hold this run (stay); restart or switch now (move). While a better landing is
  // still ahead it goes to that chapter (go), starts it again once its run has no wild battle left before the shiny, so
  // the game does not move on to the next chapter (keep), and waits there (wait). none: nothing in reach.
  function landAct(plan) {
    const adv = ADV(), { live, stay, move, later, goal } = plan;
    if (live) {
      if (plan.ids.has(live.id) && (!move || (goal.has(live.id) && liveCatchable(plan)))) return { kind: 'here', o: { hits: [{ id: live.id, p: 1, ...catchOdds(live.id, plan.n, curRegion()) }] } };
      return move ? { kind: 'reroll', ch: move.ch, o: move } : { kind: 'none' };
    }
    if (later && later.g > Math.max(stay?.g || 0, move?.g || 0) + LAND_MARGIN) {
      if (later.ch !== adv.chapter) return { kind: 'go', ch: later.ch, o: later };
      const b = adv.battle;
      if (!numberedAhead(adv).length && !(b?.kind === 'wild' && b.enemies?.[0])) return { kind: 'keep', ch: later.ch, o: later };
      return { kind: 'wait', o: later };
    }
    if (stay && stay.g > 0 && stay.g >= (move?.g || 0) - LAND_MARGIN) return { kind: 'stay', o: stay };
    return move ? { kind: 'move', ch: move.ch, o: move } : { kind: 'none' };
  }
  // ---------- Holding a shiny ----------
  // A pick of yours you hold (Wait for its time) keeps its shiny for it whatever it takes. Further than LAND_AHEAD
  // battles off, steering plays the chapter you set to pass battles in (idleWild; none leaves you be). Within them, while
  // no place lands the pick now but a time ahead in the next 24 hours does (shinyLater), it idles in a League, whose
  // rooms hold only trainers and so take no wild number: the one you are in, else the one you set (idleLeague), else the
  // first unlocked (Kanto's). Then it lands the pick as any. A run played to its end takes you on to the next looped
  // chapter or the next one, and a hidden tab is played on by the game's catch-up, which nothing can steer, so meanwhile
  // the game loops the place held in alone, and a League while the tab is hidden (holdLoops). Your loops are kept
  // (PARK_KEY) and put back once steering lets go, while they are still what it set; should they change meanwhile,
  // steering takes you from the League's last room back to its first itself.
  const PARK_KEY = 'parkLoops';
  let idleWild = store.get('idleWild', null), idleLeague = store.get('idleLeague', null);
  // This tick's held shiny: its battle (n), the League's loop key and first room (ch), whether steering lands it now,
  // on this run even (lands), and whether it is still further than LAND_AHEAD off (far)
  let holding = null;
  let idling = null;    // this tick's place held in (holdFor)
  const heldAt = (n) => { const c = choiceAt(n); return c?.id && c.hold && !c.auto ? c : null; };
  // The pick's earliest moment ahead for battle n, its one ball holding or a capture berry eaten for it; else null
  const pickLater = (n, mult = 1) => { const id = choiceFor(n); return id == null ? null : shinyLater(n, mult).find((x) => x.id === id && (x.ok || x.eat)) || null; };
  // The Leagues unlocked, each as its rooms' chapters, in story order
  function leaguesOpen(adv = ADV()) {
    const out = [];
    try { NS.STORY.CHAPTERS.forEach((c, i) => { const L = c?.league && i <= (adv.unlocked | 0) ? NS.STORY.leagueOf(i) : null; if (L?.[0] === i) out.push(L); }); } catch {}
    return out;
  }
  function holdLeague(adv = ADV()) {
    try { const here = NS.STORY.leagueOf(adv.chapter); if (here?.length) return here; } catch {}
    const open = leaguesOpen(adv);
    return open.find((L) => L[0] === idleLeague) || open[0] || null;
  }
  const leagueName = (ch) => T().btLeagueName(regionName(regionOfCh(ch)));
  // The chapters battles can pass in: unlocked, with wild battles, no League
  const wildChapters = (adv = ADV()) => (NS.STORY.CHAPTERS || []).flatMap((c, i) => (i <= (adv.unlocked | 0) && c && !c.league && (c.steps || []).some((s) => s.kind === 'route' && s.wild !== 0) ? [i] : []));
  const holdWild = (adv = ADV()) => (idleWild != null && wildChapters(adv).includes(idleWild) ? idleWild : null);
  // The chapter a region picked to pass battles in gives: the one set when it is there, else the one you are in, else its first
  const wildIn = (reg, adv = ADV()) => { const chs = wildChapters(adv).filter((ch) => regionOfCh(ch) === reg); return [idleWild, adv.chapter].find((ch) => chs.includes(ch)) ?? chs[0] ?? null; };
  // Whether the game loops that place alone, so a run there played out starts it again (a League: from its first room)
  const loopsAlone = (key, adv = ADV()) => { const l = adv.loops || []; return l.length > 0 && l.every((k) => k === key); };
  // Where steering holds battle n's shiny for your held pick (plan): far off, in the chapter set to pass battles in
  // (farm: going; farming: there); near, while no place lands the pick now but a time ahead does, in the League (park:
  // going; parked: short of its last room, or there while the game loops it alone), its battle under way too, as
  // leaving that hands its number back to the game. Null otherwise.
  function holdFor(plan) {
    const L = heldAt(plan.n) ? holdLeague() : null;
    if (!L) return null;
    const adv = ADV();
    if (plan.far) {
      const ch = holdWild(adv);
      return ch == null ? null : { kind: ch === adv.chapter ? 'farming' : 'farm', ch, key: NS.Adventure.loopKey(ch) };
    }
    const o = pickLater(plan.n, plan.mult), key = NS.Adventure.loopKey(L[0]);
    return o ? { kind: L.includes(adv.chapter) && (adv.chapter !== L.at(-1) || loopsAlone(key, adv)) ? 'parked' : 'park', ch: L[0], key, o } : null;
  }
  // A move to the place held in is checked again when it fires, like landMove's; it counts toward no tries
  function holdMove(plan, a) {
    const { n, far } = plan;
    schedule('go', a.ch, () => {
      const p = landPlan();
      if (!p || p.n !== n || p.far !== far || (!far && landRun.moves < LAND_TRIES && landAct(p).kind !== 'none')) return false;
      const b = holdFor(p);
      return b?.kind === a.kind && b.ch === a.ch;
    });
  }
  // The game loops the place held in alone: your loops kept the first time, and switched while they are still what
  // steering set, so loops you change meanwhile stay. The backup is written first; a switch that fails puts it back.
  function idleLoops(key) {
    if (restoring || !ownsGameLock() || store.get(LOOP_KEY, null) || loopsAlone(key)) return;
    const loops = ADV().loops || [], b = store.get(PARK_KEY, null);
    if (!b) { if (store.set(PARK_KEY, { who: trainerKey(), loops: [...loops], set: [key] })) setLoops([key]); }
    else if (backupFits(b, loops) && store.set(PARK_KEY, { ...b, set: [key] }) && !setLoops([key])) store.set(PARK_KEY, b);
  }
  // The game plays on with a held shiny and no steering (a hidden tab, another screen with the adventure stopped): a
  // League loops meanwhile. Since v0.6.42 a chapter the game does not loop leads on only to a looped one of its own
  // region, else to the next chapter, so that is the region's own League once open, else the one waited in. Tells whether
  // the run under way leads there.
  function holdLoops({ league, ch }) {
    const here = regionOfCh(ADV().chapter), near = regionOfCh(ch) === here;
    const own = near ? null : leaguesOpen().find((L) => regionOfCh(L[0]) === here);
    idleLoops(own ? NS.Adventure.loopKey(own[0]) : league);
    return near || !!own;
  }
  // Steering holds no place: your loops come back while they are still what it set (backupFits)
  function releaseLoops() {
    const b = store.get(PARK_KEY, null);
    if (!b || restoring || !ADV()) return;
    const loops = loopList(b.loops);
    if (loops && backupFits(b, ADV().loops || []) && !setLoops(loops)) return;
    store.del(PARK_KEY);
  }
  // Hold this run while the shiny lands on a target, move where it does, or get ready for a landing still ahead. Other
  // modes wait meanwhile.
  function landTick() {
    part('shiny targets', normShinyPicks);
    const t = T(), adv = ADV(), done = landRun.n;
    catchState = drawState = null;
    // The shiny planned before is over once the save passes it and its battle has ended:
    // name it when the game caught a target or the pick with it, even if no further shiny is in reach
    if (done >= 0 && wildNext() > done && !(adv.battle?.kind === 'wild' && adv.battle.wk === done)) {
      landRun = { n: -1, moves: 0 };
      const mon = NS.Game.S.mons?.find((m) => m?.wk === done && m.shiny), picked = choiceFor(done);
      normChoice();
      if (mon && shinyPicks.delete(mon.id)) { store.set('shinyPicks', [...shinyPicks]); announce(t.shGot(rawName(mon.id))); return; }
      if (mon && mon.id === picked) { announce(t.shGotPick(rawName(mon.id))); return; }
    }
    normChoice();
    part('shiny pick', autoChoose);
    pickOff = -1;
    let plan = landPlan();
    if (!plan) return;
    if (landRun.n !== plan.n) landRun = { n: plan.n, moves: 0 };
    if (plan.far) {
      // A held pick no place lands now waits in the League within LAND_AHEAD, named here with when; far off, battles
      // pass in the chapter set for it, the other modes waiting
      const held = !plan.live && heldAt(plan.n), L = held ? holdLeague() : null;
      if (L) holding = { n: plan.n, league: NS.Adventure.loopKey(L[0]), ch: L[0], steer: false, far: true };
      const later = L && ![plan.move, plan.later].some((o) => o?.g > 0) ? pickLater(plan.n, plan.mult) : null;
      const then = later ? t.shFarPark(LAND_AHEAD, leagueName(L[0]), fmtAt(later.at))
        : plan.later && plan.later.ch !== adv.chapter ? t.shFarGo(LAND_AHEAD, placeName(plan.later.ch)) : t.shFarAt(LAND_AHEAD);
      status = plan.berry ? t.shFarBerry(plan.n - plan.w, itemName(plan.berry), then) : t.shFar(plan.n - plan.w, then);
      const h = L ? holdFor(plan) : null;
      if (!h) return;
      landing = plan; idling = h;
      if (!advParked()) idleLoops(h.key);   // with the adventure stopped, the League's loop stays (tick)
      if (h.kind === 'farming') { cancelQueued(); status = t.shFarming(placeName(h.ch), status); }
      else { status = t.shFarmGo(placeName(h.ch), rawName(held.id)); holdMove(plan, h); }
      return;
    }
    if (ADV().capture?.on === false) { status = t.shCapOff; return; }
    // A held pick no place can catch now waits in a League while a time ahead gives it (holdFor), the moves spent on
    // landing it as well; any other gives way to the targets, and takes over again as soon as it can be caught. Held,
    // its shiny stays its own meanwhile: a hidden tab loops the League (onHide) and no berry is eaten for it early
    // (berryTick).
    const spent = landRun.moves >= LAND_TRIES;
    let a = spent ? { kind: 'none' } : landAct(plan);
    const held = heldAt(plan.n), L = held ? holdLeague() : null, lk = L ? NS.Adventure.loopKey(L[0]) : null;
    let hold = L && a.kind !== 'none' ? { n: plan.n, league: lk, ch: L[0], steer: true, lands: a.kind === 'here' || a.kind === 'stay' } : null;
    if (a.kind === 'none' && choiceFor(plan.n)) {
      const h = L ? holdFor(plan) : null;
      if (h) { a = h; hold = { n: plan.n, league: lk, ch: L[0], steer: false }; }
      else if (!spent && shinyPicks.size) {
        pickOff = plan.n;
        const alt = landPlan();
        if (alt && !alt.far) { plan = alt; a = landAct(alt); }
      }
    }
    if (a.kind === 'none') { status = spent ? t.shGaveUp(landRun.moves) : t.shNoWay; return; }
    landing = plan; holding = hold;
    if (a.kind === 'park' || a.kind === 'parked') {
      idling = a;
      idleLoops(a.key);
      const place = leagueName(a.ch), at = fmtAt(a.o.at), who = rawName(a.o.id);
      if (a.kind === 'parked') { cancelQueued(); status = t.shParked(plan.n - plan.w, place, at, who); return; }
      status = t.shParkGo(place, at, who);
      holdMove(plan, a);
      return;
    }
    try { catchTick(plan, a.o); } catch (err) { catchState = null; fault('capture berry', err); }
    try { drawTick(plan, a.o); } catch (err) { drawState = null; fault('draw berry', err); }
    if (a.kind === 'here' || a.kind === 'stay' || a.kind === 'wait') {
      cancelQueued();
      status = a.kind === 'here' ? t.shHere(rawName(plan.live.id)) : a.kind === 'stay' ? t.shStay(a.o.i + 1, whoText(a.o)) : t.shWait(plan.n - plan.w, a.o.j, whoText(a.o));
      return;
    }
    status = a.kind === 'reroll' ? t.shReroll(rawName(plan.live.id), placeName(a.ch)) : a.kind === 'go' ? t.shGoWait(placeName(a.ch), whoText(a.o))
      : a.kind === 'keep' ? t.shKeep : t.shMove(placeName(a.ch), whoText(a.o));
    landMove(plan, a);
  }
  // The move is checked again when it fires: the same shiny number and the same move to the same chapter. Moves that
  // land the shiny count toward its tries; going ahead to a chapter and keeping it there do not.
  function landMove(plan, a) {
    const { n } = plan, { kind, ch } = a;
    schedule(ch === ADV().chapter ? 'restart' : 'go', ch, () => {
      const p = landPlan();
      if (!p || p.far || p.n !== n || landRun.n !== n || landRun.moves >= LAND_TRIES) return false;
      const b = landAct(p);
      if (b.kind !== kind || b.ch !== ch) return false;
      if (kind === 'move' || kind === 'reroll') landRun.moves++;
      return true;
    });
  }
  // A target can always be dropped; a form no wild battle gives (noHunt) is never added
  function toggleShinyPick(id) {
    if (!Number.isInteger(id) || id <= 0) return;
    if (!shinyPicks.delete(id)) { if (noHunt(id)) return; shinyPicks.add(id); }
    shinyPicksSet([...shinyPicks]);
  }
  // The targets in the order they go in, steering started afresh for them
  function shinyPicksSet(ids) {
    shinyPicks = new Set(ids);
    store.set('shinyPicks', ids);
    landRun = { n: -1, moves: 0 };
    cancelQueued();
    tick(true);
  }
  // Picking a species from what a shiny can be steers for it alone with that shiny, counting on the draw berries its row
  // needs (draws), which steering eats in time; picking it again cancels it. Another species picked for a held battle
  // keeps it held.
  function chooseShiny(id, n, draws = []) {
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(n) || n < 0) return;
    const who = trainerKey(), keep = drawsOf(draws), hold = !!choiceAt(n)?.hold;
    setChoice(n, choiceFor(n) !== id ? { n, id, who, ...(keep.length ? { draws: keep } : {}), ...(hold && { hold: true }) } : shinyAutoPick ? { n, id: 0, who } : null);
    if (landRun.n === n) landRun = { n: -1, moves: 0 };
    cancelQueued();
    tick(true);
  }
  // Holding a pick of yours keeps its shiny for it whatever it takes (holdFor); again lets it go
  function holdShiny(n) {
    const c = choiceAt(n);
    if (!c?.id || c.auto) return;
    const { hold, ...rest } = c;
    setChoice(n, hold ? rest : { ...rest, hold: true });
    cancelQueued();
    tick(true);
  }
  // Where held shinies pass battles (idleWild; none: where you are) and wait (idleLeague)
  function setIdle(key, v) {
    v = Number.isInteger(v) ? v : null;
    if (key === 'idleWild') idleWild = v; else idleLeague = v;
    store.set(key, v);
    cancelQueued();
    tick(true);
  }
  // With the switch on, the next shiny within LAND_AHEAD battles that has no pick of yours and lands on no target gets
  // one, of what it can be in reach whose one ball holds, or holds after a capture berry in the bag; with the berry
  // switch on, those draw berries in the bag give too, unless eating them ends another's time (drawSwaps): a target only
  // such a berry gives, in the targets' order; then the guide's best-ranked recommendation you lack; with none, one the
  // game keeps before one it turns into its family's EXP, its shinies having no room left (Game.isDup); of those, the one
  // that fills the most species the Shiny Pokédexes lack, caught and then evolved (shinyLacks, dexPath), the one taking
  // the fewest draw berries on a tie, so none is eaten for no gain; then one whose shiny you do not hold now, had once
  // or never, its family's neither, then one whose family's you do; then any. Ties go to the one picked already, then in
  // the rows' order. It is weighed again each time, so what you got meanwhile gives way, and a berry eaten is counted on
  // no more; you can change or cancel it.
  function autoChoose() {
    const next = shinyAutoPick ? landNext() : null;
    if (!next || next.n - wildNext() > LAND_AHEAD) return;
    const c = choiceAt(next.n);
    if (c && !c.auto) return;
    const r = shinyRows(next.n, next.mult), can = r.rows.filter((o) => (o.ok || o.eat) && !(o.draws && (!shinyFed() || drawSwaps(o.draws))));
    let best = null;
    if (can.length && !can.some((o) => o.target != null && !o.draws)) {
      best = can.filter((o) => o.target != null).sort((a, b) => a.target - b.target)[0] || can.filter((o) => o.rec).sort((a, b) => a.rec.rank - b.rec.rank)[0];
      if (!best) {
        const left = shinyLacks(), full = (o) => +NS.Game.isDup({ id: o.id, shiny: true }, o.ch != null ? regionOfCh(o.ch) : null);
        const by = new Map(can.map((o) => [o, { full: full(o), fills: dexPath(o.id, true, left).length, held: shinyOwned(o.id) + shinyHeld(o.id) }]));
        best = can.sort((a, b) => by.get(a).full - by.get(b).full || by.get(b).fills - by.get(a).fills || (a.draws?.length || 0) - (b.draws?.length || 0) || by.get(a).held - by.get(b).held || (b.base === r.pick) - (a.base === r.pick))[0];
      }
    }
    if (best ? best.base !== r.pick || String(best.draws || '') !== String(c.draws || '') : c) setChoice(next.n, best ? { n: next.n, id: best.id, who: trainerKey(), auto: true, ...(best.draws && { draws: best.draws }) } : null);
  }
  function setShinyAutoPick(on) {
    shinyAutoPick = on; store.set('shinyAutoPick', on);
    if (!on) saveChoices(shinyChoices.filter((c) => c.id > 0 && !c.auto));
    cancelQueued();
    tick(true);
  }
  function setShinyAuto(on) {
    shinyAuto = on; cancelQueued(); clearTimeout(catchQueued); catchQueued = null; catchRun = { n: -1, tries: 0 }; landRun = { n: -1, moves: 0 }; notice = '';
    clearTimeout(drawQueued); drawQueued = null; drawRun = { n: -1, key: null, tries: 0 };
    if (on) { setResting(false); unpause('shiny'); }
    store.set('shinyAuto', shinyAuto); syncControls(); tick(true);
  }
