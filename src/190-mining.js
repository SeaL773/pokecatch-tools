  // ---------- Underground (game v0.6.1) ----------
  // An expedition is settled when it leaves: Underground.send takes a seed, plays simulate(team, tunnel, start, seed),
  // keeps the result and moves the number S.under.n on. Its fights run on awayDice('under|<seed>|…') and each floor's
  // loot on fixedRoll('under', '<seed>:<floor>'). While the game seeds expeditions itself (ugSeeded: always since
  // v0.6.24) the seed is that number, so the next ones are known before they leave: each is played here on the number
  // it will leave with, its team in the order it goes in, and what it brings is its own loot (ugRun). While the server
  // seeds them (Cloud.underSeed: the number and a secret) nothing of one is known before it leaves: simulate runs on
  // sample seeds of the panel's own (ugSeeds), as sample runs of how deep a team gets (an estimate), and what a run
  // brings is the game's average loot by floor (ugExpect). simulate plays in the game's sandbox, where nothing is saved,
  // and runs here only when asked. A bay's next tunnel is drawn by chance (Math.random) when its expedition leaves, so
  // one tunnel per bay is known ahead.
  const UGC = () => NS.CONFIG?.UNDERGROUND;
  const UG_GEODES = ['common', 'uncommon', 'rare', 'legendary', 'mega'];
  const UG_FOSSIL_ITEM = { 138: 'helix-fossil', 140: 'dome-fossil', 142: 'old-amber', 345: 'root-fossil', 347: 'claw-fossil', 408: 'skull-fossil', 410: 'armor-fossil', 564: 'cover-fossil', 566: 'plume-fossil', 696: 'jaw-fossil', 698: 'sail-fossil' };
  const ugOpen = () => { try { return (ADV()?.badges || []).includes(UGC().OPEN_BADGE); } catch { return false; } };
  const ugBand = (floor) => { let band = 0; UGC().LOOT.BANDS.forEach((from, i) => { if (floor >= from) band = i; }); return band; };
  // The Supreme Geode (the Mega Geode before v0.6.2) drops only while Mega Evolution is open in the game (Mega.open, a pure getter)
  const ugMegaOpen = () => { try { return !!NS.Mega?.open?.(); } catch { return false; } };
  // The gems the next n geodes of a tier bring (game v0.6.x), as the game's Underground.openGeode draws them, read only.
  // The count of that tier opened (S.under.opened) fixes each: fixedRoll('geode'+tier, count, t) under GEODE_UP[t] takes
  // it a tier up from t (up to legendary), then slot 9 picks among that tier's gems of the species you own
  // (Underground.gemKinds, the tier below when it has none: a catch of a new type can change them). A Supreme one gives a
  // Mega Stone besides while Mega Evolution is open and Kalos is done: under its chance (slot 20) one of those not
  // found both ways (slot 21; those the geodes before give count as found), the shiny one when the normal one is found,
  // else by slot 22 under Mega.SHINY_FIRST. The chance is MEGA_STONES.RATE, which since v0.6.252 goes up by PITY.STEP
  // for each Supreme geode from the PITY.FROM-th in a row without a stone (pityChance), up to 1: the save keeps that run
  // (S.under.stoneDry, back to 0 at a stone); with none yet the game starts it at the Supreme ones opened before while
  // no stone of MEGA_STONES.KEYS is found either way, else at 0. Each { key: the gem's (type:tier), tier, stone: { key,
  // shiny } or null }.
  function ugGeodeNext(tier, n) {
    const G = NS.Game, U = NS.Underground, C = UGC();
    if (!C || typeof G.fixedRoll !== 'function' || typeof U?.gemKinds !== 'function') return [];
    const kinds = U.gemKinds() || [], up = C.GEODE_UP || [], from = Math.max(0, Math.floor(+G.S.under?.opened?.[tier] || 0));
    const M = NS.Mega, S = C.MEGA_STONES, got = new Set(), out = [];
    const stones = tier === 4 && !!S && !!M?.byKey && ugMegaOpen() && !!G.regionDone?.('kalos');
    const kept = G.S.under?.stoneDry;
    let dry = !stones ? 0 : Number.isFinite(kept) ? kept : (S.KEYS || []).some((k) => M.found(k, false) || M.found(k, true)) ? 0 : from;
    const has = (k, shiny) => got.has(`${k}:${shiny}`) || !!M.found(k, shiny);
    for (let i = 0; i < n; i++) {
      const roll = (s) => G.fixedRoll('geode' + tier, from + i, s);
      let q = tier;
      while (q < 3 && roll(q) < (+up[q] || 0)) q++;
      while (q > 0 && !kinds[q]?.length) q--;
      if (!kinds[q]?.length) break;
      const g = { key: kinds[q][Math.floor(roll(9) * kinds[q].length)], tier: q, stone: null };
      const left = stones ? (S.KEYS || []).filter((k) => M.byKey[k] && !(has(k, false) && has(k, true))) : [];
      if (left.length && roll(20) >= pityChance(S.RATE, dry, S.PITY.FROM, S.PITY.STEP)) dry++;
      else if (left.length) {
        dry = 0;
        const k = left[Math.min(left.length - 1, Math.floor(roll(21) * left.length))];
        g.stone = { key: k, shiny: has(k, false) ? true : has(k, true) ? false : roll(22) < M.SHINY_FIRST };
        got.add(`${k}:${g.stone.shiny}`);
      }
      out.push(g);
    }
    return out;
  }
  // What a start floor multiplies the loot by: its bonus times the game's LOOT_MULT
  const ugBonus = (start) => (+UGC().START_BONUS?.[start] || 1) * (+UGC().LOOT_MULT || 1);
  // S.under as the game reads it today: on a new day (midnight in Paris) the count and who went start over, which the
  // game writes only on its next look
  function ugState() {
    const C = UGC(), G = NS.Game, U = G?.S?.under;
    if (!C || !U || typeof U !== 'object' || Array.isArray(U)) return null;
    let day;
    try { day = NS.Underground.dayKey(G.time()); } catch { return null; }
    const fresh = U.day !== day, extra = Math.min(Math.max(0, Math.floor(+U.extra || 0)), C.SLOT_BUY.length);
    const slots = Array.isArray(U.slots) ? U.slots.filter((s) => s && typeof s === 'object') : [];
    const perDay = C.PER_BOUGHT.reduce((sum, x, i) => sum + (i < extra ? x : 0), C.PER_DAY), sent = fresh ? 0 : Math.max(0, +U.sent || 0);
    return {
      C, U, day, slots, perDay, sent, left: Math.max(0, perDay - sent), used: fresh ? {} : U.used || {},
      // Your deepest floor: U.best is, since v0.6.34, a record of the runs from 8 December 2026 on alone, U.top of all
      best: Math.max(+U.top || 0, +U.best || 0), miles: U.miles || {},
      bayCount: Math.max(C.SLOTS + extra, slots.length, ...slots.map((s) => (Number.isInteger(s.bay) ? s.bay : -1) + 1)),
    };
  }
  // Whether the next expeditions are known before they leave: the game seeds them itself (serverRolls), the k-th to
  // leave from now with the number S.under.n + k, as send reads it (0 unless a whole number)
  const ugSeeded = () => !serverRolls();
  const ugSeedNext = (st) => (Number.isInteger(st.U.n) && st.U.n >= 0 ? st.U.n : 0);
  const ugStarts = (st) => [1, ...(st.C.START_FLOORS || []).filter((f) => st.best >= f)];
  const ugTheme = (key) => UGC().THEMES.find((x) => x.key === key) || null;
  // Each bay with its expedition and the tunnel its next one gets when that is known: the game draws again a free bay's
  // tunnel that a busy bay, or a free one before it, already shows
  function ugBays(st) {
    const next = st.U.next || {}, at = (b) => st.slots.find((s) => s.bay === b) || null, shown = (b) => at(b)?.theme || next[b] || null;
    const all = Array.from({ length: st.bayCount }, (_, b) => b);
    return all.map((b) => {
      const slot = at(b), key = ugTheme(next[b]) ? next[b] : null;
      const redraw = !slot && key != null && all.some((m) => m !== b && shown(m) === key && (at(m) || m < b));
      let prog = null;
      if (slot?.res) { try { prog = NS.Underground.progress(slot); } catch {} }
      return { bay: b, slot, prog, next: redraw ? null : key };
    });
  }
  // What the game's loot draws from now, as Underground's own pool: items of opened regions, fossils (a region's after
  // its League only once its family is in your Pokédex), plates while Arceus is out and not had yet, the Supreme Geode
  // while Mega Evolution is open
  function ugLootPool() {
    const G = NS.Game, L = UGC().LOOT, S = G.S, U = S.under || {};
    const regionOk = (reg) => { try { return !!NS.STORY.regionUnlocked(reg, S.adv); } catch { return false; } };
    const itemOk = (id) => {
      if (id.endsWith('-stone') && !/^(fire|water|thunder|leaf|moon)-/.test(id)) return regionOk(id === 'sun-stone' ? 'johto' : 'sinnoh');
      const evos = Object.values(NS.EVOLUTIONS || {}).flatMap((list) => list.filter((e) => e.item === id));
      return !evos.length || evos.some((e) => regionOk(G.regionOfDex(e.to)));
    };
    const fam = (id) => G.famIds(id).some((m) => S.dex?.[m]);
    const fossils = Object.entries(L.FOSSILS).filter(([reg]) => regionOk(reg))
      .flatMap(([reg, list]) => list.filter(([id]) => !L.FOSSIL_AFTER?.includes(reg) || fam(id)).map(([id, lv]) => ({ id, lv, reg })));
    let arceus = false;
    try { arceus = !!NS.Underground.arceusOut(); } catch {}
    const mega = ugMegaOpen();
    const items = L.ITEMS.map((x) => ({ ...x, of: x.kind === 'item' ? (x.of || [x.id]).filter(itemOk) : x.kind === 'fossil' ? fossils : null }))
      .filter((x) => (!x.of || x.of.length) && (x.kind !== 'plate' || arceus) && (x.tier !== 4 || mega));
    const pending = new Set((Array.isArray(U.slots) ? U.slots : []).flatMap((s) => (s?.res?.loot || []).flat()).filter((x) => x?.k === 'plate').map((x) => x.type));
    const plates = Object.keys(L.PLATES).filter((p) => !U.plates?.[p] && !G.owns(NS.FORMS?.plateForm(p)) && !pending.has(p));
    return { items, plates };
  }
  // What a geode counts for: the shard price of the gem it opens into, a tier higher by chance as the game rolls it. A
  // plate the game already gave turns into its geode, so it counts as that geode. A Supreme Geode opens into a Supreme
  // Gem (an Opal before v0.6.2), worth its GEM_PRICE, though the counter no longer offers one since v0.6.21.
  function ugGeodeW() {
    const U = UGC();
    return [0, 1, 2, 3, 4].map((t) => {
      if (t > 3) return +U.GEM_PRICE?.[4] || 0;
      let reach = 1, gems = 0;
      for (let k = t; k <= 3; k++) { const stay = k < 3 ? 1 - (+U.GEODE_UP?.[k] || 0) : 1; gems += reach * stay * (+U.GEM_PRICE?.[k] || 0); reach *= 1 - stay; }
      return gems;
    });
  }
  // An item's price in the game (sell value, else Exp. Candy or shop price), only to show the dearest loot first
  const ugItemPrice = (id) => { const C = NS.CONFIG; return +C.SELL?.VALUE?.[id] || +C.EXP_CANDIES?.[id]?.price || +(C.SHOP || []).find((x) => x.id === id && x.price > 0)?.price || 0; };
  // The loot each floor brings on average from a start floor, by the game's own odds, added up by floor: geodes by
  // tier, their worth (ugGeodeW) and the legendary and Mega ones. Each roll draws once, and again by the loot multiplier's
  // chance (the game checks it before every pass: 1 + (multiplier − 1) draws on average); a plate, while one is left to
  // find, comes with a geode of its band, so it counts as one. Cached a minute (what the game can give follows the save
  // slowly).
  let ugCache = { stamp: '', map: new Map() };
  function ugExpect(start) {
    const U = NS.Game.S.under || {}, stamp = [Math.floor(Date.now() / 60000), ADV()?.unlocked, (U.slots || []).length, Object.keys(U.plates || {}).length, ugMegaOpen()].join('|');
    if (ugCache.stamp !== stamp) ugCache = { stamp, map: new Map() };
    if (ugCache.map.has(start)) return ugCache.map.get(start);
    const C = UGC(), L = C.LOOT, { items, plates } = ugLootPool(), W = ugGeodeW(), passes = 1 + Math.min(1, Math.max(0, ugBonus(start) - 1));
    const sum = [0, 0, 0, 0, 0], tiers = [], geodes = [], legend = [];
    let worth = 0, best = 0;
    const roll = (band, guard, count) => {
      const pool = items.filter((x) => x.w[band] > 0 && (!guard || x.guard)), all = pool.reduce((s, x) => s + x.w[band], 0);
      if (!all) return;
      const geo = pool.filter((x) => x.kind === 'geode'), geoAll = geo.reduce((s, x) => s + x.w[band], 0);
      const plate = plates.length ? pool.filter((x) => x.kind === 'plate').reduce((s, x) => s + x.w[band], 0) / all : 0;
      for (const x of geo) {
        const p = count * passes * (x.w[band] / all + (geoAll ? (plate * x.w[band]) / geoAll : 0));
        sum[x.tier] += p; worth += p * (W[x.tier] || 0); if (x.tier >= 3) best += p;
      }
    };
    for (let f = 1; f <= (+C.FLOORS || 1000); f++) {
      if (f >= start) {
        const band = ugBand(f);
        roll(band, false, L.WALL_ROLLS);
        if (C.GUARD_EVERY && f % C.GUARD_EVERY === 0) roll(band, true, L.GUARD_ROLLS);
      }
      tiers.push([...sum]); geodes.push(worth); legend.push(best);
    }
    const e = { start, tiers, geodes, legend };
    ugCache.map.set(start, e);
    return e;
  }
  // What a run to a floor brings, on average: its legendary and Supreme geodes, the worth of all its geodes (ugGeodeW) and
  // the floors it clears
  function ugGain(start, floors) {
    if (floors < start) return { legend: 0, geodes: 0, floors: 0 };
    const e = ugExpect(start), i = Math.min(floors, e.legend.length) - 1;
    return { legend: e.legend[i], geodes: e.geodes[i], floors: floors - start + 1 };
  }
  // What a run brings, as one number for a team's start floor and the bays' plan alike: its geodes' worth (ugGeodeW),
  // each legendary or Supreme geode counting UG_LEGEND shards more, as they come first, then (below any geode) the floors
  // it clears, as the rest of the loot comes with depth. So a deep start clearing a few floors, a hair more legendary
  // geodes for far fewer geodes in all, gives way to a shallower one clearing many more.
  const UG_LEGEND = 1000, UG_GEODE = 1e4;
  const ugValue = (g) => (g.geodes + g.legend * UG_LEGEND) * UG_GEODE + g.floors;
  // What a run on its own seed brings, in ugValue's terms, from its own loot: the geodes of the floors it clears (a plate
  // counting as a geode of its tier, as on average; a Supreme one only while Mega Evolution is open) and those floors;
  // with its floors and the whole of that loot (ugTally), to show
  function ugRun(r, floors, start, lent = null) {
    const sum = ugTally(Array.isArray(r?.loot) ? r.loot : [], floors), W = ugGeodeW(), g = [...sum.geodes];
    for (const p of sum.plates) if (Number.isInteger(p?.t) && p.t >= 0 && p.t < g.length) g[p.t]++;
    if (!ugMegaOpen()) g[4] = 0;
    const gain = floors < start ? { legend: 0, geodes: 0, floors: 0 } : { legend: g[3] + g[4], geodes: g.reduce((s, k, t) => s + k * (W[t] || 0), 0), floors: floors - start + 1 };
    return { floors, value: ugValue(gain), sum: lent ? ugPaid({ fb: ugShare(lent) }, sum) : sum };
  }
  // The share more a friend's Pokémon brings on an expedition, by how close you two are
  const ugShare = (m) => { try { return +NS.FriendLend.lootBonus(m) || 0; } catch { return 0; } };
  // How many times its money, shards and items an expedition pays: with a friend's Pokémon along, that friend's share more
  // (s.fb, up to a half as collecting checks it)
  const ugTimes = (s) => (s.fb > 0 && s.fb <= 0.5 ? 1 + s.fb : 1);
  // An expedition's loot (ugTally) as the game pays it, each amount the likeliest, as the part of a piece left over is
  // drawn on collecting
  function ugPaid(s, sum) {
    const by = ugTimes(s), more = (n) => Math.round(n * by);
    if (by === 1) return sum;
    return { ...sum, money: more(sum.money), shards: more(sum.shards), items: Object.fromEntries(Object.entries(sum.items).map(([id, n]) => [id, more(n)])) };
  }
  // The loot of floors from..to added up as the game pays it out
  function ugTally(floors, to) {
    const sum = { money: 0, shards: 0, items: {}, geodes: [0, 0, 0, 0, 0], fossils: [], plates: [] };
    for (const list of floors.slice(0, Math.max(0, to))) {
      for (const x of list) {
        if (x.k === 'money') sum.money += x.n;
        else if (x.k === 'shards') sum.shards += x.n;
        else if (x.k === 'item') sum.items[x.id] = (sum.items[x.id] || 0) + 1;
        else if (x.k === 'geode') sum.geodes[x.t]++;
        else if (x.k === 'fossil') sum.fossils.push(x.id);
        else if (x.k === 'plate') sum.plates.push(x);
      }
    }
    return sum;
  }
  // Who is on a Candy Factory run now, by uid, read from the save as Underground.inCandy reads it (CandyRun.run() may
  // write it): the game keeps them from going
  const ugCandy = () => new Set((Array.isArray(NS.Game.S.candy?.run?.mons) ? NS.Game.S.candy.run.mons : []).map((m) => m?.src));
  // Who can go, as Underground.why has it: in your PC, party and buddy included, allowed in Sinnoh while the regions are
  // apart, and not gone yet today; those on a Candy Factory run too, which the game keeps from going till it ends, as
  // they will go then (the teams show them faded: ugOut). And those your friends can lend for it (lent), one a team. With
  // their stats now and the sum of them, how their types fare in each tunnel (ugFit), which pick who goes alone first
  // there, and what a team holds one of (kind): a friend's, or as the game counts them (Game.beingOf: all Mega Pokémon
  // are one kind, else each species, its shiny ones apart).
  function ugPool(st, lent) {
    const G = NS.Game, out = [], themes = st.C.THEMES.map((x) => x.key);
    for (const mon of [...(G.S.mons || []), ...lent]) {
      if (!mon?.uid || st.used[mon.uid]) continue;
      try { if (G.can(mon, 'region', 'sinnoh')) continue; } catch { continue; }
      let stats = {};
      try { stats = G.statsOf(mon) || {}; } catch {}
      const power = Object.values(stats).reduce((s, v) => s + (+v || 0), 0);
      out.push({ mon, stats, power, kind: mon.lent ? 'lent' : G.beingOf(mon), fit: Object.fromEntries(themes.map((th) => [th, ugFit(mon, th)])) });
    }
    return out;
  }
  // Of some Pokémon, those worth a try: none that another of its kind the game's team picker keeps it from going with
  // (Game.holdsOne, a shiny one and a plain one counting apart) beats or matches in level and in every stat, as it goes
  // no deeper in its place, and a copy the simulation cannot tell apart would only be played for nothing. Of two alike,
  // the shiny one, else the one with more experience, else the first. A friend's never hides yours.
  const UG_STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  const ugCovers = (q, p) => q.mon.id === p.mon.id && !(q.mon.lent && !p.mon.lent) && (+q.mon.level || 0) >= (+p.mon.level || 0) && UG_STATS.every((k) => (+q.stats[k] || 0) >= (+p.stats[k] || 0)) && NS.Game.holdsOne([q.mon.uid], p.mon);
  const ugAhead = (q, p, j, i) => (!!q.mon.shiny !== !!p.mon.shiny ? !!q.mon.shiny : (+q.mon.xp || 0) > (+p.mon.xp || 0) || ((+q.mon.xp || 0) === (+p.mon.xp || 0) && j < i));
  const ugField = (list) => list.filter((p, i) => !list.some((q, j) => j !== i && ugCovers(q, p) && (!ugCovers(p, q) || ugAhead(q, p, j, i))));
  // How a Pokémon's types fare in a tunnel by the game's type chart: the wild Pokémon and guards there all share one of
  // the tunnel's types, and each side attacks with its best move, its own types getting a bonus. So: the best of its
  // types against the tunnel's, over what the tunnel's types do to it; 1 when either side's types are unknown.
  function ugFit(mon, th) {
    const chart = NS.TYPE_CHART || {}, mine = NS.Game.DEX?.[mon.id]?.types || [], theirs = ugTheme(th)?.types || [];
    if (!mine.length || !theirs.length) return 1;
    const eff = (a, d) => chart[a]?.[d] ?? 1;
    const hit = theirs.reduce((sum, d) => sum + Math.max(...mine.map((a) => eff(a, d))), 0) / theirs.length;
    const take = theirs.reduce((sum, a) => sum + mine.reduce((p, d) => p * eff(a, d), 1), 0) / theirs.length;
    return (hit + 0.5) / (take + 0.5);
  }
  // ---- A tunnel's team: the three going deepest there ----
  // Found by the game's own simulate, in the game's sandbox, which saves nothing. How deep three go together is no sum
  // of how deep each goes alone (alone, nearly all fall to the same guard): it turns on how their types meet the
  // tunnel's foes and on each run's dice, so threes are played, never guessed. Each is played on the same UG_NUMS sample
  // runs (ugSeeds), so how deep a team gets is an estimate. The candidates are the UG_CANDS strongest by stats and the
  // UG_CANDS strongest by stats and types (ugFit) of those with UG_FLOOR of the strongest one's stats at least (a weaker
  // one, however its types fare, goes down far sooner), of each kind a team holds one of UG_ONE at most (or many strong
  // Mega Pokémon fill both, who make no team alone), less those not worth a try (ugField). A search starts from the
  // threes already played that those Pokémon can make and the UG_SEEDS threes of the candidates strongest by either
  // measure: the UG_KEEP deepest of them on the first sample go on the others too, and the deepest on average is where
  // it starts. Then, up to UG_ROUNDS times, each place of that three takes each other candidate the game lets go with
  // the two left (ugCanGo); the UG_KEEP deepest of those on the first sample go on the others too, and the deepest on
  // average takes over when it gets deeper by more than UG_STEP (a smaller step is well within one run's swing, and each
  // step plays a new set of threes). The UG_FINAL deepest threes on those runs then go on as many runs again, and the
  // deeper half of them on as many more; the deepest on average is the team: one run swings by 20 floors and more
  // (strong threes at Rank V: 15 to 30 from one run to the next), so of threes close on UG_NUMS runs, the one ahead is
  // often behind on more. The bays' plan (ugPlanBays) searches the same way among the Pokémon its other bays leave.
  // Each team then starts from the floor you have opened that brings the most on average: each is played on the first
  // sample run, and the UG_TRY bringing the most there on the search's others too, by what each brings (ugValue). From
  // there it plays all UG_SURE. A team's Pokémon go strongest first: the order hardly matters, as they fight one at a
  // time. On a known seed (ugSeeded) each run is exact: a bay's search plays its threes on its own seed alone, by what
  // each run brings (ugRun), taking any gain, for up to UG_XROUNDS rounds, all from the first floor; its team then plays
  // each start floor you have opened, as do the UG_ALTS threes after it (how deep a team gets from a deeper start turns
  // on the team: the floors there and who it meets), and the best of those plays each order it can go in from its best
  // start (who leads each fight changes the run).
  const UG_CANDS = 10, UG_ONE = 3, UG_FLOOR = 0.6, UG_SEEDS = 12, UG_KEEP = 3, UG_ROUNDS = 3, UG_STEP = 0.01, UG_XROUNDS = 4;
  const UG_NUMS = 3, UG_FINAL = 4, UG_TRY = 2, UG_SURE = 12, UG_ALTS = 3;
  // The simulations a search takes, about, and with a team's start floor, for the progress bar
  const UG_PICK = UG_SEEDS + 3 * UG_KEEP * (UG_NUMS - 1) + 2 * 3 * UG_CANDS + (UG_FINAL + UG_FINAL / 2) * UG_NUMS;
  const ugOne = (starts) => UG_PICK + starts.length - 1 + UG_TRY * (UG_NUMS - 1) + UG_SURE - UG_NUMS;
  const ugOneX = (starts) => UG_SEEDS + UG_XROUNDS * 3 * UG_CANDS + (1 + UG_ALTS) * starts.length + 5;
  let ugBest = null, ugJob = null;
  // The sample runs a team is played on: UG_SURE seeds of the panel's own for the game day, a search's first UG_NUMS.
  // While the server seeds expeditions the numbers ahead are no better (a seed is its secret, drawn as one leaves), and
  // these stay the same all day, so the floors played carry over from one working out to the next (ugMemo).
  const ugSeeds = (day) => Array.from({ length: UG_SURE }, (_, k) => `cc.${day}.${k}`);
  // A team's floors in a tunnel from a start floor on a sample run, whatever order its Pokémon go in (the game's
  // simulate gets as deep in any), kept for the game day by what sets them: each one's species, level and rank. On a
  // known seed a run goes by its order too, and is kept for one working out (what it brings follows the save).
  let ugMemo = { day: null, map: new Map() };
  const ugMemoOf = (day) => (ugMemo.day === day ? ugMemo.map : (ugMemo = { day, map: new Map() }).map);
  // Each simulation starts on a task of its own, which lets the page draw in between (a timer would be held back a few
  // ms each once timers nest, one set from another's callback, as they would from one simulation into the next). That
  // task waits behind the page's own work where the browser can tell (scheduler.postTask at background priority), else
  // it is a message to the page. A run plays in one go (ugPlay: the port's whole, a few ms; the game's between its
  // pauses, up to 400 steps, a tenth of a second and more), so while you are using the page (your input within UG_BUSY
  // ms) the search rests between simulations as long as the last one took, at most UG_REST ms: the page then has about
  // half the time to itself.
  const UG_BUSY = 1500, UG_REST = 400;
  let ugInputAt = 0;
  for (const k of ['pointerdown', 'keydown', 'wheel', 'touchstart']) document.addEventListener(k, (e) => { if (e.isTrusted) ugInputAt = Date.now(); }, { capture: true, passive: true });
  const ugTask = () => (globalThis.scheduler?.postTask ? globalThis.scheduler.postTask(() => {}, { priority: 'background' })
    : new Promise((resolve) => { const ch = new MessageChannel(); ch.port1.onmessage = () => { ch.port1.close(); resolve(); }; ch.port2.postMessage(null); }));
  // A run of the Underground's simulate: the battle port's (btEngine().ugSim) while there is one, else the game's. The
  // port is held to the game's as it goes: the first UG_ENG_FIRST runs of a page, and one in UG_ENG_EVERY after, are
  // played both ways and the game's run taken; a run the two tell apart on (any of its figures) twice, or one the port
  // fails on, turns the port off for the Underground for the page. Once is no proof: V8 draws again on one speed tie of
  // a page (btTrial), and what the runs of a search share (eng) may be behind the save, as when an expedition sent or
  // collected meanwhile holds a plate; so the second time the port reads the save anew. One with a speed tie that leaves
  // a turn order unset tells nothing, as in btTrial. A team with a friend's Pokémon is the port's alone (null without
  // it): the game's simulate finds that one outside the copy of the save a run is played on, so a run of it would leave
  // it hurt.
  const UG_ENG_FIRST = 8, UG_ENG_EVERY = 50;
  let ugEngOn = true, ugEngRuns = 0;
  const ugPort = () => (ugEngOn ? btEngine()?.ugSim || null : null);
  async function ugPlay(team, theme, start, n, eng = {}) {
    const sim = ugPort();
    if (team.some((m) => m.lent)) {
      try { return sim ? sim(team, theme, start, n, eng) : null; } catch (e) { ugEngOn = false; fault('port expedition', e); return null; }
    }
    if (!sim) return NS.Underground.simulate(team, theme, start, n);
    const k = ugEngRuns++;
    let r = null, tied = 0;
    try { r = sim(team, theme, start, n, eng); tied = eng.ties; } catch (e) { ugEngOn = false; fault('port expedition', e); }
    if (r && k >= UG_ENG_FIRST && k % UG_ENG_EVERY) return r;
    let game = await NS.Underground.simulate(team, theme, start, n);
    const apart = () => JSON.stringify(r) !== JSON.stringify(game);
    if (r && !tied && apart()) {
      for (const x of Object.keys(eng)) delete eng[x];
      r = sim(team, theme, start, n, eng);
      game = await NS.Underground.simulate(team, theme, start, n);
      if (apart()) { ugEngOn = false; fault('port expedition', 'ended apart from the game'); }
    }
    return game;
  }
  // What sets how a Pokémon does on a run, for the runs kept: its species, level and rank, its stats as the game works
  // them out (its tastes and all, whatever zone you are in: a zone caps them) and the moves set aside
  const ugMonKey = (m) => { let s = ''; try { s = Object.values(NS.Game.statsOf(m, true) || {}).join('/'); } catch {} return `${m.uid}:${m.id}:${m.level}:${m.rank || 0}:${s}:${(m.ban || []).join('/')}`; };
  async function ugSim(team, themeKey, start, n, job) {
    const ids = team.map(ugMonKey);
    const key = `${(job.exact ? ids : ids.sort()).join(',')}|${themeKey}|${start}|${n}`, memo = (job.memo ||= new Map());
    if (memo.has(key)) return memo.get(key);
    const rest = Math.abs(Date.now() - ugInputAt) < UG_BUSY ? Math.min(UG_REST, job.last || 0) : 0;
    if (rest) await new Promise((resolve) => setTimeout(resolve, rest));
    await ugTask();
    await simWait(job);
    if (job.stop) throw new Error('stopped');
    const at = Date.now();
    let r = null;
    try { r = await ugPlay(team, NS.Underground.themeOf(themeKey), start, n, (job.eng ||= {})); } catch (e) { fault('expedition', e); }
    job.last = Date.now() - at;
    job.done++;
    const floors = Math.max(0, Math.floor(+r?.floors || 0)), out = job.exact ? ugRun(r, floors, start, team.find((m) => m.lent)) : floors;
    memo.set(key, out);
    return out;
  }
  const ugMean = (list) => list.reduce((sum, v) => sum + v, 0) / Math.max(1, list.length);
  // A three's run on a number from a start floor (known seeds), by the odds of the tunnels it may go to ([key, chance]
  // each): what it brings, its floors and its geodes by tier, each on those odds; its loot when the
  // tunnel is known (sum), and the most floors it gets in any (top). A three with a friend's Pokémon counts a common
  // geode less, so it goes only where it brings that much more than yours
  async function ugOn(mons, odds, start, n, job) {
    const rs = [];
    for (const [th] of odds) rs.push(await ugSim(mons, th, start, n, job));
    const w = (f) => odds.reduce((s, [, p], i) => s + p * f(rs[i]), 0), toll = mons.some((m) => m.lent) ? UG_GEODE * (ugGeodeW()[0] || 1) : 0;
    return { value: w((r) => r.value) - toll, floors: w((r) => r.floors), geodes: [0, 1, 2, 3, 4].map((t) => w((r) => r.sum.geodes[t])), sum: rs.length === 1 ? rs[0].sum : null, top: Math.max(...rs.map((r) => r.floors)) };
  }
  function ugThrees(list) {
    const out = [];
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) for (let c = b + 1; c < list.length; c++) out.push([list[a], list[b], list[c]]);
    return out;
  }
  // A three in each order it can go in, the given one first
  const ugOrders = (list) => (list.length < 2 ? [list] : list.flatMap((m, i) => ugOrders([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [m, ...rest])));
  // A three the game's team picker lets go together, as Game.holdsOne has it: no two of one Pokémon (a shiny one and a
  // plain one of a kind count apart) and no pair it keeps apart (Reshiram with Kyurem or White Kyurem, Zekrom with
  // Kyurem or Black Kyurem); and one a friend lends at most
  const ugCanGo = (ps) => ps.filter((p) => p.mon.lent).length < 2 && ps.every((p, i) => !NS.Game.holdsOne(ps.slice(0, i).map((q) => q.mon.uid), p.mon));
  // th: a tunnel, or on known seeds the odds of those a run may go to ([key, chance] each), a three then counting by what
  // it brings on those odds (ugOn). find: its top searched for at once (the bays' plan), else only on request (the day's).
  async function ugTunnel(th, pool, starts, nums, job, find = true) {
    const odds = Array.isArray(th) ? th : [[th, 1]], key = odds[0][0], exact = !!job.exact, power = (p) => p.power;
    const score = (p) => p.power * odds.reduce((s, [t, w]) => s + w * p.fit[t], 0);
    // On a known seed a three goes strongest first, as Apply puts it in, and counts by what its run brings
    const lead = (ps) => (exact ? [...ps].sort((a, b) => b.power - a.power || (a.mon.uid < b.mon.uid ? -1 : 1)) : ps).map((p) => p.mon);
    // Each three's floors by sample run, by its uids; and the threes searches found, which later searches start from
    const played = new Map(), found = [];
    const three = (ps) => {
      const key = ps.map((p) => p.mon.uid).sort().join('|');
      if (!played.has(key)) played.set(key, { ps, by: new Map() });
      return played.get(key);
    };
    const on = async (x, n) => { if (!x.by.has(n)) x.by.set(n, exact ? (await ugOn(lead(x.ps), odds, 1, n, job)).value : await ugSim(lead(x.ps), key, 1, n, job)); return x.by.get(n); };
    const mean = (x, ns) => ugMean(ns.map((n) => x.by.get(n)));
    // Of some threes, the UG_KEEP deepest on the first of some sample runs, played on the others too: the deepest on
    // average, of two as deep the deeper on the first
    const deepest = async (list, ns) => {
      const few = [...new Set(list)];
      for (const x of few) await on(x, ns[0]);
      few.sort((a, b) => b.by.get(ns[0]) - a.by.get(ns[0])).splice(UG_KEEP);
      for (const x of few) for (const n of ns.slice(1)) await on(x, n);
      return few.sort((a, b) => mean(b, ns) - mean(a, ns) || b.by.get(ns[0]) - a.by.get(ns[0]))[0] || null;
    };
    // The three going deepest on the sample runs among the Pokémon a set of uids leaves
    const look = nums.slice(0, UG_NUMS);
    const pick = async (taken, ns = look) => {
      const left = pool.filter((p) => !taken.has(p.mon.uid)), free = left.filter((p) => !p.mon.lent);
      const top = (list, f) => {
        const held = new Map(), out = [];
        for (const p of [...list].sort((a, b) => f(b) - f(a) || !!b.mon.shiny - !!a.mon.shiny)) {
          const n = (held.get(p.kind) || 0) + 1;
          if (n > UG_ONE) continue;
          held.set(p.kind, n);
          if (out.push(p) === UG_CANDS) break;
        }
        return out;
      };
      const floor = UG_FLOOR * Math.max(0, ...free.map(power)), sum = (f) => (ps) => ps.reduce((s, p) => s + f(p), 0);
      // Besides your candidates, the strongest here of those friends lend
      const cands = ugField([...new Set([...top(free, power), ...top(free.filter((p) => p.power >= floor), score), ...top(left.filter((p) => p.mon.lent), score)])]);
      // It starts from the threes found before and those already played on the first sample run that these Pokémon
      // make, and the UG_SEEDS new threes of the candidates strongest by either measure
      const seeds = [...new Set([...found, ...played.values()])].filter((x) => x.ps.every((p) => !taken.has(p.mon.uid)) && (found.includes(x) || x.by.has(ns[0])));
      const seen = new Set(seeds), all = ugThrees(cands).filter(ugCanGo);
      const byScore = [...all].sort((a, b) => sum(score)(b) - sum(score)(a)), byPower = [...all].sort((a, b) => sum(power)(b) - sum(power)(a));
      for (let i = 0, fresh = 0; fresh < UG_SEEDS && i < all.length; i++) {
        for (const ps of [byScore[i], byPower[i]]) {
          const x = fresh < UG_SEEDS && three(ps);
          if (x && !seen.has(x)) { seen.add(x); seeds.push(x); fresh++; }
        }
      }
      let cur = await deepest(seeds, ns);
      // Then each place of the deepest takes each other candidate
      for (let r = 0; cur && r < (exact ? UG_XROUNDS : UG_ROUNDS); r++) {
        const next = [];
        for (let i = 0; i < 3; i++) for (const p of cands) {
          if (cur.ps.includes(p)) continue;
          const ps = cur.ps.map((q, j) => (j === i ? p : q));
          if (ugCanGo(ps)) next.push(three(ps));
        }
        const won = await deepest(next, ns);
        if (!won || mean(won, ns) <= mean(cur, ns) * (exact ? 1 : 1 + UG_STEP)) break;
        cur = won;
      }
      // Then the UG_FINAL deepest threes of the Pokémon free on as many sample runs again, and the deeper half of them
      // on as many more
      const close = [...played.values()].filter((x) => x.ps.every((p) => !taken.has(p.mon.uid)) && ns.every((n) => x.by.has(n)))
        .sort((a, b) => mean(b, ns) - mean(a, ns)).slice(0, UG_FINAL);
      const more = nums.slice(0, 2 * UG_NUMS), most = nums.slice(0, 3 * UG_NUMS);
      for (const x of close) for (const n of more) await on(x, n);
      const last = close.sort((a, b) => mean(b, more) - mean(a, more) || mean(b, ns) - mean(a, ns)).slice(0, UG_FINAL / 2);
      for (const x of last) for (const n of most) await on(x, n);
      if (last.length) cur = last.sort((a, b) => mean(b, most) - mean(a, most) || mean(b, more) - mean(a, more))[0];
      if (cur && !found.includes(cur)) found.push(cur);
      // With the runs it was played on, the first ones: its start floor plays the rest; on a known seed with the UG_ALTS
      // threes of the Pokémon free that bring the most after it
      const out = (x) => ({ ps: [...x.ps].sort((a, b) => b.power - a.power), at: nums.filter((n) => x.by.has(n)).map((n) => x.by.get(n)) });
      const alts = exact && cur ? [...played.values()].filter((x) => x !== cur && x.by.has(nums[0]) && x.ps.every((p) => !taken.has(p.mon.uid))).sort((a, b) => b.by.get(nums[0]) - a.by.get(nums[0])).slice(0, UG_ALTS) : [];
      return cur && { ...out(cur), alts: alts.map(out) };
    };
    // A three found, from the start floor you have opened bringing the most on average on the search's runs, then
    // played from there on all of them: each deeper start on the first run, the UG_TRY bringing the most there on the
    // search's others too
    const team = async (x) => {
      const mons = x.ps.map((p) => p.mon), gain = (s, at) => {
        const all = at.map((r) => ugGain(s, r)), mean = (k) => ugMean(all.map((g) => g[k]));
        return { legend: mean('legend'), geodes: mean('geodes'), floors: mean('floors') };
      };
      let best = { start: 1, at: x.at.slice(0, UG_NUMS) };
      best.gain = gain(1, best.at);
      const tried = [];
      for (const s of starts.slice(1)) {
        const r = await ugSim(mons, key, s, look[0], job);
        if (r < s) break;   // it falls on the floor it starts on: deeper starts are no better
        tried.push({ start: s, at: [r], gain: gain(s, [r]) });
      }
      tried.sort((a, b) => ugValue(b.gain) - ugValue(a.gain));
      for (const c of tried.slice(0, UG_TRY)) {
        for (const n of look.slice(1)) c.at.push(await ugSim(mons, key, c.start, n, job));
        c.gain = gain(c.start, c.at);
        if (ugValue(c.gain) > ugValue(best.gain)) best = c;
      }
      const at = best.start === 1 ? [...x.at] : [...best.at];
      for (const n of nums.slice(at.length)) at.push(await ugSim(mons, key, best.start, n, job));
      return { mons, start: best.start, nums, at, floors: Math.round(ugMean(at)), value: ugValue(gain(best.start, at)) };
    };
    // On a known seed: the three, and the others its search found (pick), from each start floor you have opened while
    // it gets past the floor it starts on (in a tunnel it may go to), then the best of those in each other order from
    // its best start; the run bringing the most (ugRun, on the odds) is the team's, in its order, with its geodes by tier
    // and how long it takes on those odds
    const teamExact = async (x) => {
      const n = nums[0];
      let best = null;
      const play = async (mons, s) => { const r = await ugOn(mons, odds, s, n, job); if (!best || r.value > best.r.value) best = { mons, start: s, r }; return r; };
      for (const y of [x, ...(x.alts || [])]) {
        const first = lead(y.ps);
        for (const s of starts) {
          const r = await play(first, s);
          if (s > 1 && r.top < s) break;   // it falls on the floor it starts on: deeper starts are no better
        }
      }
      for (const mons of ugOrders(best.mons).slice(1)) await play(mons, best.start);
      const r = best.r, floors = Math.round(r.floors);
      return { mons: best.mons, start: best.start, nums: [n], at: [floors], floors, value: r.value, sum: r.sum, geodes: r.geodes };
    };
    const settle = exact ? teamExact : team;
    if (!find) return { top: null, pick, team: settle };
    // Its top: of two searches, the second among the Pokémon the first leaves, the three bringing more (ugValue). The
    // first plays its threes on UG_NUMS runs at first, so it may pass over one that brings more on all the sample runs.
    const first = await pick(new Set()), second = first && await pick(new Set(first.ps.map((p) => p.mon.uid)));
    const tops = [];
    for (const x of [first, second].filter(Boolean)) tops.push(await settle(x));
    tops.sort((a, b) => b.value - a.value);
    // With the search itself and the start floor's pick, for the plan's searches among the Pokémon other bays leave
    return { top: tops[0] || null, pick, team: settle };
  }
  // The tunnels the plan's bays go to (ugPlanned), then what to send. A tunnel's search stands alone (its own threes,
  // its own floors in the memo), so the order changes nothing found. On known seeds the plan is the day's (ugDayPlan).
  // keys: each planned Pokémon as it was when the search began, to tell when one has changed since, meanwhile too (ugLive).
  // Those your friends can lend (lending) are weighed on known seeds, as only the port plays them (ugPlay); noLend, when
  // no team has one: how many were weighed, else why none was ('port' without the port, to the search's end). pool: how
  // many can go together, one of each kind.
  async function ugFindTeams(st, job) {
    const lend = lending('sinnoh'), plays = () => !!(ugSeeded() && ugPort());
    const pool = ugPool(st, plays() ? lend.list : []), starts = ugStarts(st), seeded = ugSeeded(), n0 = ugSeedNext(st);
    const out = { day: st.day, ids: st.slots.map(ugSlotId).filter(Boolean), pool: new Set(pool.map((p) => p.kind)).size, plan: null, n: seeded ? n0 : null };
    if (out.pool < 3) return out;
    job.exact = seeded;
    job.memo = seeded ? new Map() : ugMemoOf(st.day);
    const had = new Map(pool.map((p) => [p.mon.uid, ugMonKey(p.mon)]));
    const planned = (plan) => {
      const mons = [...(plan?.steps || []), ...(plan?.later || [])].flatMap((x) => x.mons || []), keys = new Map(mons.map((m) => [m.uid, had.get(m.uid)]));
      return Object.assign(out, { plan, keys, noLend: mons.some((m) => m.lent) ? null : !lend.list.length ? lend.shut : plays() ? lend.list.length : 'port' });
    };
    if (seeded) return planned(await ugDayPlan(st, pool, starts, n0, job));
    const bays = ugPlanned(st).map((b) => ({ bay: b.bay, th: b.next, seed: null, key: b.next }));
    // The simulations, about, for the progress bar: two searches for each tunnel, then the plan's as if one bay kept
    // its tunnel's top (ugPlanBays)
    const keys = [...new Set(bays.map((b) => b.key))], one = ugOne(starts), seeds = ugSeeds(st.day);
    job.total = (2 * keys.length + ugPlanFinds(Math.max(0, bays.length - 1))) * one;
    const searches = new Map();
    for (const key of keys) {
      const from = job.done, b = bays.find((x) => x.key === key);
      searches.set(key, await ugTunnel(b.th, pool, starts, seeds, job));
      job.done = Math.max(job.done, from + 2 * one);
    }
    return planned(await ugPlanBays(bays, searches, job, one));
  }
  async function ugFind() {
    const st = ugState();
    if (ugJob || !st || !st.left) return;
    const job = ugJob = { done: 0, total: 1, stop: false };
    // The progress bar drawn twice a second while the Underground tab shows
    const beat = setInterval(() => { if (tab === 'mine') render(); }, 500);
    try { ugBest = await ugFindTeams(st, job); } catch (e) { if (!job.stop) { fault('expedition plan', e); ugBest = { day: st.day, plan: null, failed: true }; } }
    finally { clearInterval(beat); ugJob = null; render(true); }
  }
  // ---- What to send: a team for each bay's known tunnel ----
  // Each bay free now sends now, each bay out sends once back, and the runs after go round after round, to tunnels drawn
  // as they leave. So the plan takes the bays whose next tunnel is known in that order (of the bays out, the first back
  // first), UG_HOLD at most and no more than the runs left today, and gives each a three, no Pokémon going twice. While
  // the server seeds expeditions none is known before it leaves, so no run is worth more than another and no bay waits;
  // on known seeds the bays wait till all are back, each run leaving on its number, so the plan also picks the order
  // they leave in, and the rounds after are planned too (ugDayPlan).
  const UG_HOLD = 6, UG_TURNS = 2;
  function ugPlanned(st) {
    const out = (b) => (b.slot && !b.prog?.done ? +b.slot.end || 0 : 0);
    return ugBays(st).filter((b) => b.next).sort((a, b) => out(a) - out(b) || a.bay - b.bay).slice(0, Math.min(st.left, UG_HOLD));
  }
  // The searches the plan takes when n bays choose among the Pokémon the others leave: one for each choosing first,
  // then the rest of each of the UG_TURNS turns
  function ugPlanFinds(n) { return n + Math.min(UG_TURNS, n) * Math.max(0, n - 1); }
  async function ugPlanBays(plan, searches, job, one) {
    const bays = plan.map((b) => ({ ...b, top: searches.get(b.key)?.top || null }));
    if (!bays.length) return null;
    // A bay sends its tunnel's team (the three going deepest there of all) when it can: of the bays whose teams can go
    // together, those bringing the most in all by what each brings (ugValue; of two alike, those first in the order)
    const used = new Set(), keep = [];
    let best = null;
    const walk = (i, sum) => {
      if (i === bays.length) { if (!best || sum > best.sum + 0.5) best = { sum, keep: [...keep] }; return; }
      const uids = bays[i].top?.mons.map((m) => m.uid) || [];
      if (uids.length && !uids.some((u) => used.has(u))) {
        uids.forEach((u) => used.add(u)); keep.push(i);
        walk(i + 1, sum + bays[i].top.value);
        keep.pop(); uids.forEach((u) => used.delete(u));
      }
      walk(i + 1, sum);
    };
    walk(0, 0);
    // The others send the three going deepest in their tunnels of the Pokémon the rest leave, from the start floor
    // bringing the most. They choose in turn, and the first to choose gets the strongest left: the UG_TURNS bringing the
    // most choosing first (the others keeping their teams) each lead a turn, the rest after in the order above, and the
    // turn bringing the most in all is sent (of two alike, the first). The one bringing the most choosing first did not
    // always lead the best turn of all, one of those two did on every plan tried, and each turn costs a search for each
    // bay. A tunnel is searched once with the same Pokémon taken.
    const kept = new Map(best.keep.map((i) => [i, bays[i].top])), redo = bays.map((b, i) => i).filter((i) => !kept.has(i));
    const found = new Map();
    let left = ugPlanFinds(redo.length);
    const find = (i, by) => {
      const key = bays[i].key, taken = new Set([...by].flatMap(([j, t]) => (j === i || !t ? [] : t.mons.map((m) => m.uid))));
      const id = `${key}|${[...taken].sort().join(',')}`;
      if (!found.has(id)) {
        job.total = job.done + left-- * one;
        found.set(id, (async () => { const s = searches.get(key), got = await s?.pick(taken); return got ? s.team(got) : null; })());
      }
      return found.get(id);
    };
    const lead = new Map();
    for (const i of redo) lead.set(i, (await find(i, kept))?.value ?? -Infinity);
    let sent = null;
    for (const h of [...redo].sort((a, b) => lead.get(b) - lead.get(a) || a - b).slice(0, UG_TURNS)) {
      const by = new Map(kept);
      for (const i of [h, ...redo.filter((j) => j !== h)]) by.set(i, await find(i, by));
      const sum = redo.reduce((s, i) => s + (by.get(i)?.value || 0), 0);
      if (!sent || sum > sent.sum) sent = { sum, by };
    }
    const chosen = sent?.by || kept;
    // Free bays first, then those out in the order they come back; k 0: the bay keeps its tunnel's team
    return { steps: bays.map((b, i) => {
      const team = chosen.get(i);
      return { bay: b.bay, th: b.th, k: kept.has(i) ? 0 : null, mons: team?.mons || null, start: team?.start || 1, floors: team?.floors || 0, seed: b.seed };
    }) };
  }
