  // ---- The battle port (game v0.6.252) ----
  // The game's Adventure steps played without Adventure.step: the step and all it calls, ported one to one from the
  // game's Adventure module, so that on the same save and dice they take the same actions, draw the same numbers in
  // the same order and end on the same step as the game's. They work out once what does not change (stats, max HP and
  // levels until a level or rank does; in a fight, or for all the runs sharing it, the move each Pokémon picks on each
  // foe and the least damage its moves do there; in a run, the level caps and the experience each level takes) and leave
  // out what the game's step does besides (the save's upkeep, the log, a boss fight's damage meter). They run in
  // Game.sandbox, the game's own formulas (statsOf, maxHp, movePower, moveAcc, learnOf, STATUS, WEATHER) reading the
  // copy. fight plays a battle of a zone's, a chapter's, a league's or an Elite fight on to its end, the game's steps
  // playing the stops between; tower a Battle Tower or Candy Factory run, some steps at a time; ugSim an Underground run
  // whole, some ten times as fast as the game's simulate. None when the game lacks a part they read.
  function btMakeEngine() {
    const G = NS.Game, C = NS.CONFIG, STORY = NS.STORY, MOVES = NS.MOVES, CHART = NS.TYPE_CHART, ST = NS.STATUS, LZ = NS.LegendZones, WX = NS.WEATHER, DITTO = 132;
    const reads = ['random', 'statsOf', 'maxHp', 'lvl', 'learnOf', 'attacksOf', 'movePower', 'moveAcc', 'hitPowers', 'bestMoveAgainst', 'activeTeam', 'teamMons', 'getMon', 'isArceus', 'godFaces', 'turnInto', 'faceOf', 'fixedRoll'];
    if (!G?.DEX || !C || !MOVES || !CHART || !ST || !LZ || reads.some((k) => typeof G[k] !== 'function')) return null;
    const rnd = () => G.random(), pick = (list) => list[Math.floor(rnd() * list.length)];
    // A fixed throw draws nothing from the battle's dice. A boss has a count of throws of its own.
    const fixedDice = (what, key) => { let i = 0; return () => G.fixedRoll(what, key, i++); };
    const bossDice = () => fixedDice('bosscatch', G.S.bossN = (+G.S.bossN || 0) + 1);
    // The chapter step whose catches open the souls' drop (So's P), found once
    let soulAt;
    const soulStep = () => (soulAt !== undefined ? soulAt : (soulAt = STORY.CHAPTERS.flatMap((c) => c.steps || []).find((s) => s.once === C.SOULS?.once) || null));
    // A branch of the game's the port does not play, met in a fight: that run is left to the game's steps, the port
    // kept on (btTrial)
    const unported = (what) => Object.assign(new Error(what), { unported: true });
    // By run (its adv, on a copy of the save): who has played its fights so far ('game', the game's steps, or 'port',
    // fight), and the attackers that missed, as one that missed does not miss its next attack (the game's Dt): kept from
    // one fight to the next as the game keeps them, and gone with the run (a Pokémon of each copy of the save is its
    // own), so that no table held for the page fills with them. The level caps are the run's too (capsOf)
    const runs = new WeakMap();
    const runOf = (adv) => { let r = runs.get(adv); if (!r) runs.set(adv, (r = { by: null, noMiss: new WeakSet(), caps: null, capsAt: null })); return r; };
    // The level caps of a run by Pokémon, from one fight to the next until a chapter opens or a badge is won, all they
    // turn on (STORY.nextGymOf): with the whole story beaten the game goes through every chapter for each, a quarter of
    // the time a League took
    function capsOf(adv) {
      const run = runOf(adv), at = `${adv.unlocked}|${adv.badges?.length}`;
      if (run.capsAt !== at) { run.capsAt = at; run.caps = new Map(); }
      return run.caps;
    }
    // A turn's order: this browser's Array.prototype.sort, comparison for comparison. The game breaks a speed tie with a
    // draw in its comparator, so the pairs the sort compares, and which of the two comes first, decide the draws and the
    // order. The builtin cannot be called here: once V8 optimizes the calling code it may put an insertion sort of its own
    // in place of the call (since Chrome 149), comparing other pairs, which the game's own call may be by then too
    // (unset). Under 64 entries Chrome's is a binary insertion sort ('binary'), from some length on after taking a natural
    // run ('run': 16 entries in Chrome 153, 8 in Chrome 147); Safari 26's is one too, up to 7 entries; Firefox 148's
    // looks for an entry's place from the end, up to 8 entries ('linear'). A team of six and its foe are 7
    function sortAs(way, a, cmp) {
      const n = a.length;
      let i = 1;
      if (way === 'run' && n > 1) {
        const desc = cmp(a[1], a[0]) < 0;
        let prev = a[1];
        for (i = 2; i < n; i++) { const o = cmp(a[i], prev); if (desc ? o >= 0 : o < 0) break; prev = a[i]; }
        if (desc) for (let x = 0, y = i - 1; x < y; x++, y--) { const t = a[x]; a[x] = a[y]; a[y] = t; }
      }
      for (; i < n; i++) {
        const x = a[i];
        let lo = 0, hi = i;
        if (way === 'linear') for (lo = i; lo > 0 && cmp(a[lo - 1], x) > 0;) lo--;
        else while (lo < hi) { const mid = lo + ((hi - lo) >> 1); if (cmp(x, a[mid]) < 0) hi = mid; else lo = mid + 1; }
        for (let j = i; j > lo; j--) a[j] = a[j - 1];
        a[lo] = x;
      }
    }
    // The way this browser's builtin goes, by length (2 to 24, the last for longer ones), found once on arrays full of
    // ties; none where it is another one, whose ties are then all left unset
    const sortWay = (() => {
      let s = 7;
      const r = () => (s = (s * 16807) % 2147483647) / 2147483647, out = [];
      for (let n = 2; n <= 24; n++) {
        let ways = ['binary', 'linear', 'run'];
        for (let t = 0; t < 6 && ways.length; t++) {
          const items = Array.from({ length: n }, (_, i) => ({ i, v: Math.floor(r() * 3) })), draws = Array.from({ length: 4 * n * n }, r);
          const log = (sort) => { const q = items.slice(), got = []; let k = 0; sort(q, (x, y) => { const d = y.v - x.v || draws[k++] - 0.5; got.push(x.i, y.i, d); return d; }); return got.join(); };
          const real = log((q, c) => q.sort(c));
          ways = ways.filter((way) => real === log((q, c) => sortAs(way, q, c)));
        }
        out[n] = ways[0];
      }
      return out;
    })();
    // A Mega zone shut to the step it is at (tn): its capture made, its ✦ step past, an Elite tier no longer open
    function megaShut(z) {
      if (!z || !LZ.get(z.id)?.mega) return false;
      const MR = NS.MegaRaid;
      return z.mcap ? !!MR?.capDone(z.id) : z.chroma ? LZ.chromaStage(z.id) !== 2 : !!z.elite && (!MR?.capDone(z.id) || !LZ.eliteCan(z.id, z.elite));
    }

    // The game's steps on adv (S.adv, in the sandbox), ported. elite: an Elite fight, over when the fight is; else the
    // steps of an Underground run, or of a Battle Tower or Candy Factory run, fights and stops one after the other, or
    // a fight of a zone's, a chapter's or a league's run (fight). fix: the team the same all along, as in one fight. The
    // game's functions these follow, by their names in build 19ed988358: As (a step), gt (a step off a fight), Ea (a
    // fight starting), Yn (sending in), So (a foe down), Gn (a Pokémon down), yr (a defeat), mt and Ut (a floor cleared,
    // the run over). A branch not ported throws, the run then left to the game's steps from its start. gone: the time
    // away (away), whose foes are met here too (meet), whose berries run out on the way, and which a Ball that holds ends
    function world(adv, elite, fix = elite, gone = false, share = null) {
      const S = G.S, noMiss = runOf(adv).noMiss;
      let ended = null, ties = 0, tied = null;
      // Stats, max HP and level by Pokémon, worked out again when its species, level, rank or multipliers change
      const figs = new WeakMap();
      const fig = (m) => {
        let x = figs.get(m);
        if (!x || x.id !== m.id || x.lv !== m.level || x.rk !== m.rank || x.sm !== m.statMult || x.hm !== m.hpMult || x.sh !== m.shiny || x.sb !== m.sb) figs.set(m, (x = { id: m.id, lv: m.level, rk: m.rank, sm: m.statMult, hm: m.hpMult, sh: m.shiny, sb: m.sb, s: G.statsOf(m), hp: G.maxHp(m), l: G.lvl(m) }));
        return x;
      };
      const statsOf = (m) => fig(m).s, maxHp = (m) => fig(m).hp, lvl = (m) => fig(m).l;
      // A Pokémon as the runs that keep share know it again: its figures, and for yours which one it is and its moves set
      // aside; '' for a foe with moves set aside or a run's own
      const part = (m) => { const x = fig(m), s = x.s; return (x.part ??= m.foe && (m.ban || m.src) ? '' : `${m.foe ? '' : `${m.uid}|${m.ban || ''}|`}${m.id}|${m.level}|${x.l}|${x.hp}|${s.atk}|${s.def}|${s.spa}|${s.spd}`); };
      const curHp = (m) => (m.hp == null ? maxHp(m) : Math.min(m.hp, maxHp(m)));
      // The team: in one fight it does not change (the game's activeTeam filters the same road the same way at each
      // call); a run's changes its order at camps and on the road, so it is read from the game each time as the game's
      // steps do. A Battle Tower or Candy Factory run's (the Tower's or CandyRun's team) is the run's Pokémon standing,
      // the first TEAM_SIZE (CANDY_RUN.TEAM) of them, and for the Tower those one of a kind (by singleOf) and of about
      // the floor's level (MARGIN below it at most; those over it by more than ABOVE, since v0.6.30, last, the lowest
      // level and then the weakest first), none unique (since v0.6.32, whose new runs hold none: one begun before may):
      // the game works it out from the run's Pokémon, for the Tower the whole box, with their stats at each call; here
      // the HP comes from the figures above, the Tower's list is worked out once a floor, and who comes once and in
      // which order over the level once a run, as no level or stat total changes in one
      let fixIn = null, fixMons = null, byUid = null;
      const fresh = () => { if (fix) { fixIn = G.activeTeam(); fixMons = G.teamMons(); byUid = new Map(fixMons.map((m) => [m.uid, m])); } };
      fresh();
      const getMon = (u) => byUid?.get(u) ?? G.getMon(u);
      const TW = NS.Tower, CR = NS.CandyRun, margin = C.TOWER?.MARGIN, above = C.TOWER?.ABOVE;
      const total = (m) => { const s = statsOf(m); return s.hp + s.atk + s.def + s.spa + s.spd + s.spe; };
      let towerRun = null, towerAt = 0, towerKinds = [], towerRise = [], towerList = [];
      function runTeam() {
        if (adv.tower.kind === 'candy') return (CR.run()?.mons || []).filter((m) => curHp(m) > 0).slice(0, C.CANDY_RUN.TEAM).map((m) => m.uid);
        const run = TW.run();
        if (!run) return [];
        if (run !== towerRun) {
          const seen = new Set();
          towerRun = run; towerAt = 0;
          towerKinds = (run.mons || []).filter((m) => { const k = G.singleOf(m.id) || m.id; return !G.DEX[m.id]?.unique && !seen.has(k) && !!seen.add(k); });
          towerRise = above == null ? [] : [...towerKinds].sort((a, b) => a.level - b.level || total(a) - total(b));
        }
        if (run.floor !== towerAt) {
          const lv = TW.levelOf(run.floor), low = margin == null ? -Infinity : lv - margin, top = above == null ? Infinity : lv + above;
          towerAt = run.floor;
          towerList = [...towerKinds.filter((m) => m.level >= low && m.level <= top), ...towerRise.filter((m) => m.level > top)];
        }
        const out = [];
        for (const m of towerList) if (curHp(m) > 0 && out.push(m.uid) >= C.TEAM_SIZE) break;
        return out;
      }
      const activeTeam = () => fixIn || (adv.tower ? runTeam() : G.activeTeam());
      const teamMons = () => fixMons || (adv.tower ? runTeam().map(getMon).filter(Boolean) : G.teamMons());
      // By fight: the matchups (the game's memo, kept as long as a fight), the moves picked (on one target, on several),
      // those that may knock a target out and those that may give it a status, the weather
      let fightOf = null;
      const memo = new Map(), picks = new Map(), picksN = new Map(), sure = new Map(), ails = new Map(), weathers = new Map();
      // A step's wild ones (previewPool), kept while the time away stays in one hour, under one sky
      let pools = new WeakMap();
      const poolOf = (n) => { let v = pools.get(n); if (!v) pools.set(n, (v = previewPool(n, adv.chapter))); return v; };
      // What the weather and the night weigh on, worked out again once they change (the matchups stay the fight's)
      let sky = null;
      const skyKey = () => (sky ??= String(WX?.current?.(node()) ?? ''));
      const newSky = () => { for (const x of [picks, picksN, sure, ails, weathers]) x.clear(); sky = null; };
      const newHour = () => { pools = new WeakMap(); newSky(); };
      const onFight = () => { if (fightOf !== adv.battle) { fightOf = adv.battle; memo.clear(); newSky(); } };
      const node = () => adv.nodes?.[adv.node];

      function typeEff(type, defTypes, raw = false) {
        let m = 1;
        for (const d of defTypes) m *= CHART[type]?.[d] ?? 1;
        return raw ? m : Math.min(C.TYPE_EFF_MAX, Math.max(C.TYPE_EFF_MIN, m));
      }
      const statMult = (mon, stat) => { const x = C.STATUS_FX.STAT[mon.status]; return x && x[0] === stat ? x[1] : 1; };
      const health = (m) => Math.min(1, Math.max(0, curHp(m) / Math.max(1, maxHp(m))));
      function boost(key, a, d) {
        const hp = C.POWER_HP[key];
        if (hp) {
          const power = G.movePower(key);
          if (!hp.low) return Math.max(1 / power, health(hp.foe ? d : a));
          const n = Math.floor(48 * health(a));
          return hp.low.find(([end]) => n <= end)[1] / power;
        }
        const when = C.POWER_IF[key];
        return !when || !(when.foe ? when.foe.includes(d.status) : when.self ? when.self.includes(a.status) : curHp(d) * 2 <= maxHp(d)) ? 1 : when.fullAtk ? 2 / statMult(a, 'atk') : 2;
      }
      // A move that turns on health can change its place after every hit. Keep only its full-health matchups.
      function changes(a, d) {
        const x = fig(a);
        if (!x.moves) {
          x.moves = G.attacksOf(a);
          x.self = x.moves.some(({ key }) => C.POWER_HP[key] && !C.POWER_HP[key].foe);
          x.foe = x.moves.some(({ key }) => C.POWER_HP[key]?.foe || C.POWER_IF[key]?.half);
        }
        return (x.self && curHp(a) < x.hp) || (x.foe && curHp(d) < maxHp(d));
      }
      function struggle() {
        const m = MOVES.struggle;
        return { key: 'struggle', name: m.name, type: m.type, cat: m.cat, power: G.movePower('struggle'), acc: G.moveAcc('struggle'), typeless: true };
      }
      const weatherMult = (type) => { let v = weathers.get(type); if (v === undefined) weathers.set(type, (v = WX?.damageMult(node(), type) ?? 1)); return v; };
      // A Pokémon's key in the fight's memos, by species, level, rank and status: made once for those by Pokémon, so a
      // memo met again makes no string; the memos by two Pokémon hold a map by the first (inner) of maps by the second
      const whos = new WeakMap();
      const who = (m) => {
        let x = whos.get(m);
        if (!x || x.id !== m.id || x.lv !== m.level || x.rk !== m.rank || x.st !== m.status) whos.set(m, (x = { id: m.id, lv: m.level, rk: m.rank, st: m.status, k: `${m.uid}|${m.id}|${m.level}|${m.rank || 0}|${m.status || ''}` }));
        return x.k;
      };
      const inner = (map, m) => { const k = who(m); let x = map.get(k); if (!x) map.set(k, (x = new Map())); return x; };
      // What two Pokémon come to (work, what it is called) is the same in a fight for the same Pokémon, levels and
      // statuses, so worked out once (map: that fight's). The same two also meet again run after run (a trainer's team, a
      // route's wild ones, a tunnel's foes), so with share it is worked out once for all of them, under all it turns on:
      // the two (part) and the weather. Not with a status, which may change a move's power as well as a stat
      function known(what, a, b, work) {
        const x = share && !a.status && !b.status ? part(a) : '', y = x && part(b);
        if (!y) return work(a, b);
        const key = `${what}|${x}|${y}|${skyKey()}`;
        let v = share.get(key);
        if (v === undefined) share.set(key, (v = work(a, b)));
        return v;
      }
      function inFight(map, what, a, b, work) {
        if (map !== ails && changes(a, b)) return work(a, b);
        const by = inner(map, a), k = who(b);
        let v = by.get(k);
        if (!v) by.set(k, (v = known(what, a, b, work)));
        return v;
      }

      // The move a Pokémon uses on its targets, the most damage expected
      function bestMove(att, targets) {
        if (Array.isArray(targets)) {
          let key = who(att);
          for (const d of targets) { if (changes(att, d)) return pickMove(att, targets); key += `|${who(d)}`; }
          let mv = picksN.get(key);
          if (!mv) picksN.set(key, (mv = pickMove(att, targets)));
          return mv;
        }
        return inFight(picks, 'pick', att, targets, pickOne);
      }
      const pickOne = (att, def) => pickMove(att, [def]);
      function pickMove(att, targets) {
        const types = G.DEX[att.id].types, st = statsOf(att);
        const defs = targets.map((d) => { const s = statsOf(d); return { d, types: G.DEX[d.id].types, def: s.def * statMult(d, 'def'), spd: s.spd * statMult(d, 'spd') }; });
        const moves = fig(att).moves, level = 2 * lvl(att) / 5 + 2;
        let best = null, top = 0;
        for (const { key, type, phys, pow, acc } of moves) {
          const a = phys ? st.atk * statMult(att, 'atk') : st.spa * statMult(att, 'spa'), w = acc / 100 * (types.includes(type) ? 1.5 : 1) * weatherMult(type);
          // The choice ignores the bonus of moves that cure. The hit and the check for a sure knockout count it.
          let sum = 0;
          for (const { d, types: dt, def, spd } of defs) sum += (level * pow * (C.POWER_IF[key]?.cure ? 1 : boost(key, att, d)) * a / Math.max(1, phys ? def : spd) / 50 + 2) * w * typeEff(type, dt);
          if (sum > top) { top = sum; best = key; }
        }
        if (!best) return moves.length ? struggle() : G.bestMoveAgainst(att, defs[0].types);
        const m = MOVES[best];
        return { key: best, name: m.name, type: m.type, cat: m.cat, power: G.movePower(best, att), acc: G.moveAcc(best, att) };
      }

      // One attack's roll: hit, effectiveness, hits, crit, damage (who: the attacker as its misses are kept)
      function roll(att, def, move = null, by = att) {
        if (!move && att.id === DITTO && def.id !== DITTO) att = { ...att, id: def.id };
        const mv = move || bestMove(att, def), r = { move: mv, damage: 0, miss: false, crit: false, eff: 1, nothing: false };
        if (mv.power <= 0) { r.nothing = true; return r; }
        if (by && noMiss.has(by)) noMiss.delete(by);
        else if (rnd() * 100 > mv.acc) { if (by) noMiss.add(by); r.miss = true; return r; }
        r.eff = mv.typeless ? 1 : typeEff(mv.type, G.DEX[def.id].types);
        if (r.eff === 0) return r;
        const powers = mv.typeless ? null : G.hitPowers(mv.key);
        if (powers) {
          r.hits = powers.map((p) => { const crit = rnd() < C.CRIT_CHANCE; return { d: damage(att, def, { ...mv, power: p }, r.eff, crit, 0.85 + rnd() * 0.15), crit }; });
          sumHits(r);
          return r;
        }
        r.crit = rnd() < C.CRIT_CHANCE;
        r.damage = damage(att, def, mv, r.eff, r.crit, 0.85 + rnd() * 0.15);
        return r;
      }
      function sumHits(r) { r.damage = r.hits.reduce((s, h) => s + h.d, 0); r.crit = r.hits.some((h) => h.crit); }
      function scale(r, k) {
        if (!r.damage) return;
        if (!r.hits) { r.damage = Math.max(1, Math.round(r.damage * k)); return; }
        for (const h of r.hits) h.d = Math.max(1, Math.round(h.d * k));
        sumHits(r);
      }
      function trimHits(r, def) { // hits past the target's fall do not land
        if (!r.hits || !r.damage) return;
        let hp = r.from = curHp(def), n = 0;
        for (; n < r.hits.length && hp > 0;) hp -= r.hits[n++].d;
        r.hits.length = n; sumHits(r);
      }
      function damage(att, def, mv, eff, crit, k) {
        const a = statsOf(att), d = statsOf(def), phys = mv.cat === 'phys';
        const atk = phys ? a.atk * statMult(att, 'atk') : a.spa * statMult(att, 'spa'), dfn = phys ? d.def * statMult(def, 'def') : d.spd * statMult(def, 'spd');
        const stab = mv.typeless ? 1 : (G.DEX[att.id].types.includes(mv.type) ? 1.5 : 1) * weatherMult(mv.type);
        const base = (2 * lvl(att) / 5 + 2) * (mv.power * boost(mv.key, att, def)) * atk / dfn / 50 + 2, gap = C.LEVEL_GAP ** (lvl(att) - lvl(def));
        return Math.max(1, Math.floor(base * stab * eff * gap * (crit ? C.CRIT_MULT : 1) * k));
      }
      const foeDamage = (b) => (b.kind === 'gym' ? C.GYM_DAMAGE * (b.gym.power || 1) : (C.ENEMY_DAMAGE[b.kind] ?? 1) * (b.power || 1));
      // The move that surely knocks the target out, the most accurate, of those the strongest: the first of knocks whose
      // least damage takes the health left, a foe's as its fight has it
      function finisher(b, att, def, ally) {
        const a = att.id === DITTO && def.id !== DITTO ? { ...att, id: def.id } : att, hp = curHp(def), k = ally ? 1 : foeDamage(b);
        const got = inFight(sure, 'sure', a, def, knocks).find(([, dmg]) => (ally ? dmg : Math.max(1, Math.round(dmg * k))) >= hp);
        return got && { att: a, mv: got[0] };
      }
      // A Pokémon's moves with the least damage each does to a target, in the order finisher takes them, less those doing
      // no more than one before them
      function knocks(a, def) {
        const types = G.DEX[def.id].types, list = [];
        for (const { key, type, pow, low, acc } of fig(a).moves) {
          const mv = MOVES[key], m = { key, name: mv.name, type, cat: mv.cat, power: pow, acc }, eff = typeEff(type, types);
          if (eff !== 0) list.push([m, damage(a, def, { ...m, power: low }, eff, false, 0.85)]);
        }
        let top = 0;
        return list.sort(([x], [y]) => y.acc - x.acc || y.power - x.power).filter(([, dmg]) => dmg > top && (top = dmg));
      }

      // Statuses: a boss's resistance growing with each landed, its sleep and freeze fading
      const resist = (n) => Math.max(C.STATUS_RESIST.FLOOR, C.STATUS_RESIST.STEP ** n);
      const resistAvg = () => { const n = C.STATUS_RESIST.EDGE_LANDS; let s = 0; for (let i = 0; i < n; i++) s += resist(i); return s / n; };
      const resisted = (s) => C.STATUS_RESIST.ON.includes(s);
      const chanceMult = (mon, b, s) => (mon?.elite ? C.ELITE.RESIST[mon.elite] ?? 1 : 1) * (resisted(s) ? (b ? resist(b.sr?.[mon.uid] || 0) : resistAvg()) : 1);
      const fade = (s, n) => { const f = C.BOSS_STATUS.FADE?.[s]; return f?.length ? f[Math.min(n, f.length) - 1] : null; };
      function landed(b, mon, s) {
        if (!resisted(s)) return;
        const n = (b.sr ||= {})[mon.uid] = (b.sr[mon.uid] || 0) + 1, cap = mon.rageMax != null && fade(s, n);
        if (cap) { mon.stCap = cap; if (s === 'sleep') mon.sleep = 1 + Math.floor(rnd() * cap); }
      }
      const paraTurns = (mon) => mon.stCap ?? C.STATUS_FX.PARA_TURNS;
      const bossHurt = (mon) => (mon.elite ? C.ELITE.HURT[mon.elite] ?? C.BOSS_STATUS.HURT : C.BOSS_STATUS.HURT);

      // Who is where
      const alive = () => teamMons().filter((m) => curHp(m) > 0);
      const enemiesUp = (b) => b.enemies.filter((m) => m.hp > 0);
      const alliesIn = (b) => { const t = activeTeam(); return b.allies.map((u) => getMon(u)).filter((m) => m && curHp(m) > 0 && t.includes(m.uid)); };
      const foesIn = (b) => b.foes.map((u) => b.enemies.find((m) => m.uid === u)).filter((m) => m && m.hp > 0);
      const foeSlots = (b) => b.foeSlots || Math.min(b.slots, 3);

      // Sending in: the team ordered by matchup (how many hits each side needs, both without a status), the Pokémon
      // picked first
      const calm = (m) => (m.status || m.hp != null ? { ...m, status: null, hp: null } : m);
      function hits(a, d, hp, pair) {
        const x = a.id === DITTO && d.id !== DITTO ? { ...a, id: d.id } : a, mv = bestMove(x, d);
        const eff = mv.power <= 0 ? 0 : mv.typeless ? 1 : typeEff(mv.type, G.DEX[d.id].types);
        pair.weak = eff;
        const per = eff ? damage(x, d, mv, eff, false, 0.925) * (mv.acc ?? 100) / 100 : 0;
        return per > 0 ? Math.max(1, hp / per) : 1e3;
      }
      function meets(mon, foe) {
        const pair = { v: 0, in: 0, out: 0, weak: 0 };
        pair.out = hits(mon, foe, maxHp(foe), pair);
        pair.in = hits(foe, mon, maxHp(mon), pair); // the foe's move leaves its effectiveness in weak
        pair.v = Math.log2(pair.in / pair.out);
        return pair;
      }
      function matchup(mon, foe) {
        const key = `${mon.uid}|${mon.id}|${mon.level}|${mon.rank || 0}|${foe.uid}|${foe.id}`;
        let v = memo.get(key);
        if (v == null) memo.set(key, (v = known('meet', calm(mon), calm(foe), meets)));
        return v;
      }
      // Against several foes at once, weigh the best target against all their attacks and the worst weakness.
      // A horde, a lone foe and the Tower's choice of form still go by the mean matchup.
      function scoreAgainst(mon, foes) {
        if (foes.length < 2 || adv.battle?.horde) return foes.reduce((t, f) => t + matchup(mon, f).v, 0) / foes.length;
        let incoming = 0, best = 0, weak = 0;
        for (const f of foes) {
          const pair = matchup(mon, f);
          incoming += 1 / pair.in;
          best = Math.max(best, 1 / pair.out);
          weak = Math.max(weak, pair.weak);
        }
        return Math.log2(best / incoming) - (weak >= 4 ? 1.5 : weak >= 2 ? 0.5 : 0);
      }
      function order(mons, foes, cur = []) {
        if (S.autoSwitch === false || !foes.length) return mons;
        const s = (m) => scoreAgainst(m, foes) + (cur.includes(m.uid) ? 0.1 : 0);
        return mons.map((m, i) => ({ m, i, s: s(m) })).sort((x, y) => y.s - x.s || x.i - y.i).map((x) => x.m);
      }
      function fill(slots, want, n) {
        const out = [];
        for (let i = 0; i < n; i++) {
          const cur = slots[i];
          if (cur && want.includes(cur)) continue;
          const next = want.find((u) => !slots.includes(u)) || null;
          if (next || cur) { slots[i] = next; out.push({ slot: i, out: cur || null, uid: next }); }
        }
        while (slots.length && !slots[slots.length - 1]) slots.pop();
        return out;
      }
      // In the Battle Tower a Pokémon of more than one form takes the one best against the foes sent in (Za: the
      // plates of Arceus)
      function forms(foes) {
        const ev = [];
        if (!adv.tower || (adv.tower.kind || 'tower') !== 'tower' || !foes.length) return ev;
        for (const m of alive()) {
          if (!(m.forms?.length > 1)) continue;
          const score = (id) => foes.reduce((s, f) => s + matchup(id === m.id ? m : { ...m, id }, f).v, 0) / foes.length + (id === m.id ? 0.05 : 0);
          let best = m.id, top = score(m.id);
          for (const id of m.forms) {
            if (id === m.id || !G.DEX[id]) continue;
            const v = score(id);
            if (v > top) { best = id; top = v; }
          }
          if (best !== m.id) { ev.push({ type: 'plate', uid: m.uid, from: m.id, to: best }); m.id = best; }
        }
        return ev;
      }
      // Outside the Tower the best of the owned faces takes Arceus's place whenever the opposing field changes.
      let faced = null, faces = '';
      function plate(b, foes, mons, ev) {
        const was = mons.find((m) => G.isArceus(m.id));
        if (!was || !foes.length) return;
        const key = foes.map((m) => `${m.uid}:${m.id}`).join();
        if (faced === b && faces === key) return;
        faced = b; faces = key;
        let best = was, top = scoreAgainst(was, foes) + 0.05;
        for (const m of G.godFaces(was)) {
          if (m === was) continue;
          const score = scoreAgainst(m, foes);
          if (score > top) { best = m; top = score; }
        }
        if (best === was || !G.turnInto(was, best)) return;
        fresh();
        mons[mons.indexOf(was)] = best;
        const i = b.allies.indexOf(was.uid);
        if (i >= 0) b.allies[i] = best.uid;
        if (b.pick === was.uid) b.pick = best.uid;
        for (const q of b.queue) if (q.side === 'ally' && q.uid === was.uid) q.uid = best.uid;
        ev.push({ type: 'plate', uid: best.uid, out: was.uid, from: was.id, to: best.id, ...(i < 0 ? { bench: true } : {}) });
      }
      function sendIn(b) {
        const ev = [], foes = enemiesUp(b).slice(0, foeSlots(b));
        if (adv.tower) ev.push(...forms(foes));
        let mons = alive();
        if (!adv.tower) plate(b, foes, mons, ev);
        mons = order(mons, foes, b.allies);
        const pk = mons.find((m) => m.uid === b.pick);
        if (pk) mons = [pk, ...mons.filter((m) => m !== pk)];
        for (const x of fill(b.allies, mons.slice(0, b.slots).map((m) => m.uid), b.slots)) {
          const was = x.out && getMon(x.out);
          if (was) delete was.confused;
          ev.push({ type: 'send', side: 'ally', ...x, outKo: !was || curHp(was) <= 0 || !activeTeam().includes(was.uid) });
        }
        const n = foeSlots(b);
        for (const x of fill(b.foes, enemiesUp(b).slice(0, n).map((m) => m.uid), n)) ev.push({ type: 'send', side: 'enemy', ...x, outKo: true });
        if (ev.length) b.queue = b.queue.filter((q) => (q.side === 'ally' ? b.allies : b.foes).includes(q.uid));
        return ev;
      }

      // A turn's order (fastest first, a tie drawn on), an ally's target
      const speOf = (m) => statsOf(m).spe * (m.status === 'paralysis' ? 0.25 : 1);
      function queue(b) {
        const q = alliesIn(b).map((m) => ({ side: 'ally', uid: m.uid, spe: speOf(m) }));
        for (const m of foesIn(b)) q.push({ side: 'enemy', uid: m.uid, spe: speOf(m) });
        const way = wayOf(q.length);
        let drawn = false;
        sortAs(way, q, (x, y) => y.spe - x.spe || ((drawn = true), rnd() - 0.5));
        const open = drawn && unset(q, way);
        if (open) { ties++; tied ||= open; }
        b.queue = q.map((x) => ({ side: x.side, uid: x.uid }));
      }
      // Those as fast as each other that leave the turn's order unset, if any: three or more, as which of them are
      // compared goes by how the sort is done (sortAs). Two are compared once whichever way it is, so their draw and
      // their order are set, unless the sort takes a run first, which may compare them again, or goes a way unknown here;
      // but for one tie of a page, on which V8 starts the sort over (btTrial). Firefox has the one way, optimized or
      // not, which sets them all
      const wayOf = (n) => sortWay[Math.min(n, sortWay.length - 1)];
      const unset = (q, way) => (way === 'linear' ? undefined : q.map((x) => q.filter((y) => y.spe === x.spe)).find((g) => g.length > (way === 'binary' ? 2 : 1))?.map((x) => x.uid));
      // Such a tie in the order the game drew as the fight began, before the port took it on (fight)
      function opened(b) {
        const q = (b.queue || []).map((x) => ({ ...x, m: x.side === 'ally' ? getMon(x.uid) : b.enemies.find((e) => e.uid === x.uid) })).filter((x) => x.m);
        for (const x of q) x.spe = speOf(x.m);
        return unset(q, wayOf(q.length)) ? 1 : 0;
      }
      function target(att, foes) {
        let best = foes[0], top = -1;
        for (const f of foes) {
          const types = G.DEX[f.id].types, mv = bestMove(att.id === DITTO && f.id !== DITTO ? { ...att, id: f.id } : att, f);
          const s = Math.max(0, mv.power) * boost(mv.key, att, f) * (mv.typeless ? 1 : typeEff(mv.type, types)) / Math.max(1, f.hp) * (0.95 + rnd() * 0.1);
          if (s > top) { top = s; best = f; }
        }
        return best;
      }

      // Damage taken, a Pokémon down, the end
      // A world boss changes type only after the action and its counter, never taking damage past the next bar.
      const floorHp = (m) => m.trio && m.ph < m.trio.length - 1 ? Math.max(1, Math.round(maxHp(m) * (1 - (m.ph + 1) / m.trio.length))) : 0;
      function morph(m, i) {
        const from = m.id;
        m.ph = i; m.id = m.trio[i];
        return { type: 'morph', uid: m.uid, from, to: m.id, i, n: m.trio.length };
      }
      function hurt(mon, n) {
        mon.hp = Math.max(floorHp(mon), curHp(mon) - n);
        if (n > 0 && mon.mask) { delete mon.mask; mon.unmasked = true; }
        return mon.hp;
      }
      const reveal = (mon) => (mon.unmasked ? (delete mon.unmasked, [{ type: 'reveal', uid: mon.uid }]) : []);
      function drain(att, r, hpBefore) {
        const k = C.DRAIN[r.move.key], got = Math.min(r.damage, hpBefore);
        if (!k || !got || curHp(att) <= 0) return;
        const n = Math.min(maxHp(att) - curHp(att), Math.max(1, Math.ceil(maxHp(att) * k)));
        if (n > 0) { att.hp = curHp(att) + n; if (adv.tower && att.src) att.dr = (att.dr || 0) + n; Object.assign(r, { drain: n, attHp: att.hp }); }
      }
      // A foe that flees when beaten: a legend out of an event, a zone or a roam, a veiled one, a spirit
      const flees = (b, mon) => ((G.DEX[mon.id].legendary || G.DEX[mon.id].mythical) && !b.event && !b.zone && !b.roam) || !!mon.veiled || !!mon.spirit;
      // An Elite fight's foe down: a spirit or a Pokémon that cannot be caught leaves calm (won); a veiled one flees
      // (lost, as btTrial counts it); else the fight is won
      function eliteDown(mon) {
        ended = mon.spirit || mon.nocatch || !flees({ zone: true }, mon) ? 'win' : 'lose';
        adv.battle = null;
        return [{ type: ended === 'win' ? 'victory' : 'fled' }];
      }
      // A Pokémon down (Gn): a foe's (foeDown, or in an Elite fight eliteDown); one of the team's, and with the team
      // down a fixed encounter's foe leaves (out of a raid and a chapter's boss), else the fight is lost
      function ko(b, mon, mine) {
        if (curHp(mon) > 0) return [];
        if (!mine) return elite ? (enemiesUp(b).length ? [] : eliteDown(mon)) : foeDown(b, mon, flees(b, mon));
        const ev = [{ type: 'allyKo', uid: mon.uid }];
        if (!alive().length) {
          if (elite) { ended = 'lose'; adv.battle = null; ev.push({ type: 'defeat' }); }
          else if (b.kind === 'static' && !b.raid && !b.chapterBoss) { adv.battle = null; adv.node++; ev.push({ type: 'fled', enemy: b.enemies[0], lost: true }); }
          else ev.push(...defeat());
        }
        return ev;
      }

      // The run's figures that do not change in it: each Pokémon's level cap, the experience a level takes, the
      // multipliers of the moment, whether a casino is open here
      const caps = gone ? new Map() : capsOf(adv), xpNext = new Map(), xpLevel = new Map(), once = {};
      const capOf = (m) => { let v = caps.get(m.uid); if (v === undefined) caps.set(m.uid, (v = gone ? Math.min(G.capFor(m), m.level + C.OFFLINE_MAX_LEVELS) : G.capFor(m))); return v; };
      const xpFor = (level, m) => { const k = `${level}|${G.rankOf(m)}`; let v = xpNext.get(k); if (v === undefined) xpNext.set(k, (v = G.xpForNext(level, m))); return v; };
      const levelXp = (level) => { let v = xpLevel.get(level); if (v === undefined) xpLevel.set(level, (v = G.levelXp(level))); return v; };
      const fixed = (k, f) => (k in once ? once[k] : (once[k] = f()));
      const buff = (k) => (gone ? G.buffMult(k) : fixed(`${k}Buff`, () => G.buffMult(k)));
      // Game.gainXp (hn), its level cap the one worked out for the run; a friend's borrowed Pokémon gets none
      function gainXp(m, n) {
        const out = { levels: 0, evolve: null }, cap = capOf(m);
        if (m.level >= cap || m.lent) return out;
        const hp0 = curHp(m), max0 = maxHp(m);
        for (m.xp += Math.round(n); m.level < cap && m.xp >= xpFor(m.level, m);) { m.xp -= xpFor(m.level, m); m.level++; out.levels++; }
        if (m.level >= cap) m.xp = 0;
        if (out.levels) {
          if (m.hp != null) m.hp = hp0 > 0 ? hp0 + (maxHp(m) - max0) : 0;
          const e = G.levelEvolution(m);
          if (e) out.evolve = { uid: m.uid, from: m.id, to: e.to };
        }
        return out;
      }
      // A foe down (So; flee: one that flees beaten, as flees tells): the team's experience (none at an event, in the
      // Battle Tower or the Candy Factory, or against an Elite), then by the fight: a wild or fixed foe's end (wildDown),
      // a trainer's or a leader's last Pokémon winning it (trainerDown)
      const region = () => fixed('region', () => STORY.regionOf(adv.chapter)?.key);
      function foeDown(b, w, flee) {
        const ev = flee ? [] : [{ type: 'enemyKo', uid: w.uid }], away = !!adv.event || !!adv.tower || !!b.elite;
        if (!flee) S.stats.ko = (S.stats.ko || 0) + 1;
        if (flee && b.kind === 'gym') { w.hp = 0; ev.push({ type: 'fled', enemy: w, legend: true }); } else if (flee) w.hp = 1;
        if (!away) {
          const low = C.XP_LOW, fight = b.kind === 'trainer' || b.kind === 'gym';
          const base = (low && w.level < low.BELOW ? 1 + (low.MAX - 1) * Math.min(1, (low.BELOW - w.level) / (low.BELOW - 2)) : 1) * levelXp(w.level) / C.XP_WINS_PER_LEVEL * Math.sqrt((fixed('exp', () => NS.BASE_EXP)[w.id] || C.XP_BASE_REF) / C.XP_BASE_REF) * (fight ? 1.5 : 1) * (b.league && !G.regionDone(region()) ? C.LEAGUE_TRAINERS.xp[region()] ?? 1 : 1);
          const more = buff('xp'), buddy = S.buddy?.uid;
          for (const sent of teamMons()) {
            const m = G.faceOf(sent), capped = m.level >= capOf(m), on = b.allies.includes(sent.uid);
            if (on && !flee) m.wins = (m.wins || 0) + 1;
            const n = base * (on ? C.XP_ACTIVE_BONUS : 1) * (m.uid === buddy ? C.BUDDY_XP_MULT : 1) * (gone ? C.OFFLINE_XP_MULT : 1) * more, got = gainXp(m, n);
            ev.push({ type: 'xp', uid: sent.uid, ...(sent !== m ? { of: m.uid } : {}), amount: capped ? 0 : Math.round(n), levels: got.levels, level: m.level, evolve: got.evolve, active: on });
          }
          const fed = G.buddyKo();
          if (fed) ev.push({ type: 'buddyCandy', ...fed });
        }
        if (b.kind === 'wild' || b.kind === 'static') return [...ev, ...wildDown(b, w, flee, away)];
        return enemiesUp(b).length ? ev : [...ev, ...trainerDown(b, away)];
      }
      // A wild or fixed foe down (So): its money, then a spirit or one that cannot be caught leaving calm, a legend
      // fleeing, a Mega Raid won, else the catch (none on a zone's way or in the Battle Tower) and the win, and on a
      // route what a wild one drops. One of a horde with others still up is caught or not, and the fight goes on. Not
      // played (they throw): a roamer, a raid's (but in the time away) or an event's foe but one that cannot be caught, a
      // foe handing something out once beaten, a Mega zone the win shuts, the ✦ and Mega capture steps, an Elite foe out
      // of an Elite fight
      function wildDown(b, w, flee, away) {
        const money = away ? 0 : Math.round(C.WILD_MONEY(w.level) * C.MONEY_GAIN * buff('money'));
        G.earn(money);
        const left = b.horde ? enemiesUp(b).length : 0;
        if (left) {
          const got = catchOf(w);
          return [...(got ? [got] : []), { type: 'hordeKo', uid: w.uid, money, left }];
        }
        if (w.spirit || w.nocatch) {
          if (b.reward) throw unported('reward');
          if (b.once) adv.gifts[b.once] = true;
          adv.battle = null; adv.node++;
          return [{ type: 'fled', enemy: w, ...(w.spirit ? { spirit: true } : { calm: true }), money }];
        }
        if ((b.raid && !gone) || b.event || b.roam) throw unported(`down ${b.kind}`);
        if (flee) { adv.battle = null; adv.node++; return [{ type: 'fled', enemy: w, legend: !w.veiled, veiled: !!w.veiled, money }]; }
        const team = b.zone ? [...activeTeam()] : null;
        if (megaShut(adv.zone) || b.chroma || adv.zone?.mcap || b.elite) throw unported('zone');
        if (b.megaRaid) {
          const MC = NS.MegaChapters, gem = MC.won(b.megaRaid, w.shiny);
          S.stats.wins++;
          const by = MC.trainerOf(b.megaRaid), place = adv.nodes[adv.node]?.name;
          adv.battle = null; adv.node++;
          return [{ type: 'victory', kind: b.kind, money: 0 }, gem ? { type: 'megaGem', enemy: w, place, ...gem, ...(by ? { trainer: by } : {}) } : { type: 'megaRaidWon', enemy: w, ...(MC.bothFound(b.megaRaid) ? { full: true } : {}) }];
        }
        const special = b.raid ? raidSure() && { prob: 1, ball: 'master-ball' } : b.zone && LZ.get(b.zone)?.wb && { prob: C.WORLDBOSS.CATCH };
        const ev = [], got = (away || adv.zone) && !b.zone && !b.raid ? null : catchOf(w, !!b.zone || !!b.raid, special || null);
        if (ended === 'caught') { adv.battle = null; return [got]; }
        if (b.raid && got?.type === 'capture') raidMiss();
        if (b.zone && got?.success) LZ.record(b.zone, team);
        if (b.zone && got?.type === 'capture') { const t = (S.legTries ||= {}); t[w.id] = (t[w.id] || 0) + 1; }
        if (got) ev.push(b.zone ? Object.assign(got, { zone: true }) : got);
        if (b.once && got?.success) adv.gifts[b.once] = true;
        if (b.pay && got?.success) G.addItem(b.pay[0], -Math.min(b.pay[1], G.itemCount(b.pay[0])));
        S.stats.wins++;
        ev.push({ type: 'victory', kind: b.kind, money });
        if (b.kind === 'wild' && !away && !adv.zone) ev.push(...drops(w, b.horde ? b.enemies.length : 1));
        adv.battle = null; adv.node++;
        return ev;
      }
      // A raid's misses in a row on its day (Raids.result; kept on the copy of the save), the Master Ball thrown once
      // they come to one short of PITY (Raids.pityReady)
      const raidRun = () => { const { reg, date } = adv.event, all = ((S.raids ||= {}).pity ||= {}); return all[reg]?.date === date ? all[reg] : (all[reg] = { n: 0, whole: true, date }); };
      const raidSure = () => (raidRun().n || 0) >= C.RAID.PITY - 1;
      const raidMiss = () => { const p = raidRun(); p.n = Math.min((p.n || 0) + 1, C.RAID.PITY - 1); };
      // The extra chance after repeated misses at an ordinary zone's legend, before the berry and the cap
      function legendPity(w, d) {
        const p = C.LEGEND_PITY, z = adv.zone;
        if (!p || !z || z.elite || z.chroma || w.shiny || !(d.legendary || d.mythical)) return 0;
        const zone = LZ.get(z.id);
        return !zone || zone.wb || zone.mega ? 0 : Math.max(0, (S.legTries?.[w.id] || 0) - p.FROM + 1) * p.STEP;
      }
      // A catch (de; force: at a legend, whatever the settings say; opts: its odds and Ball): where the settings
      // catch, one the box holds already or has no room for is taken in at once; else a Ball is thrown and its shakes
      // drawn. A catch made by a Ball ends the time away; else it is not played (the trials put the fight's rate at 0): it
      // throws
      function catchOf(w, force, opts) {
        const home = adv.zone ? LZ.get(adv.zone.id)?.region || null : adv.event?.reg || null, cap = adv.capture;
        const enemy = { id: w.id, level: w.level, shiny: w.shiny, uid: w.uid };
        if (!force && cap.on && (G.isDup(w, home) || G.overRoom(w, home))) {
          const got = G.receive({ uid: w.uid, id: w.id, level: w.level, xp: 0, shiny: w.shiny }, { home, room: true, rise: !adv.event && !adv.zone, caught: true });
          S.stats.caught++;
          G.tally('caught', got.mon.reg);
          return { type: 'capture', ball: null, shakes: 3, success: true, prob: 1, isNew: false, inTeam: false, enemy, candy: got.dup };
        }
        if (!force && !(cap.on && (w.shiny && cap.shiny ? true : cap.target === 'new' || cap.target === 'missing' ? !G.ownsHere(w.id) || G.fitsFamily(w, home) : true))) return null;
        if (!G.hasRoom()) return { type: 'captureSkip', reason: 'full', shiny: w.shiny };
        const ball = opts?.ball || G.tierOf(w.id).ball;
        S.stats.throws++;
        const rate = () => {
          const d = G.DEX[w.id], r = adv.battle?.rate ?? (d.legendary || d.mythical ? C.LEGENDARY_CAPTURE_RATE : null);
          const base = (r != null ? r / 255 : d.captureRate * C.CAPTURE_BONUS / 255) + legendPity(w, d), k = G.buffMult('capture');
          return Math.min(C.CAPTURE_MAX * k, base * k);
        };
        const prob = opts?.prob ?? rate(), k = Math.pow(prob, 0.25);
        let n = 0;
        const draw = w.wk != null && !opts ? fixedDice('wildcatch', w.wk) : force || adv.battle?.kind === 'static' ? bossDice() : rnd;
        while (n < 4 && draw() < k) n++;
        if (n === 4 && !gone) throw unported('caught');
        if (n === 4) ended = 'caught';
        return { type: 'capture', ball, shakes: Math.min(3, n), success: n === 4, enemy, prob };
      }
      // What a wild Pokémon beaten on a route drops (So), each by its own odds: a soul, a cell, a Mega Stone
      const give = (item, n = 1) => ((item === 'coin' ? G.coinIn(n) : G.addItem(item, n)), n);
      function drops(w, tries) {
        const ev = [], so = C.SOULS, ce = C.CELLS, reg = region(), at = adv.nodes[adv.node], souls = soulStep();
        if (!adv.gifts?.[so.once] && G.DEX[w.id]?.types.includes(so.type) && reg === so.region && G.itemCount(so.item) < so.need && !!souls && souls.caught.every((id) => S.dex[id]) && rnd() < so.rate && give(so.item)) ev.push({ type: 'soul', enemy: w, n: G.itemCount(so.item), need: so.need });
        if (reg === ce.region && ce.owns.every((id) => G.owns(id)) && G.keyHeld(ce.item) < ce.need && rnd() < ce.rate && give(ce.item)) ev.push({ type: 'cell', enemy: w, n: G.keyHeld(ce.item), need: ce.need });
        const gem = at && NS.Mega?.drop(w.id, at.name, reg, conds(at), tries);
        if (gem) ev.push({ type: 'megaGem', enemy: w, place: at.name, ...gem });
        return ev;
      }
      // A place's conditions for a Mega Stone's drop (va): outdoors, the time of day, the weather, the season
      function conds(c) {
        const D = NS.DAYTIME, out = new Set();
        if (!D || D.indoorNode(c)) return out;
        const p = D.phase().key;
        out.add(p === 'morning' ? 'day' : p);
        const w = NS.WEATHER?.current(c.special ? { ...c, bg: 'prairie', climate: null } : c);
        if (w) out.add(w);
        if (D.season) out.add(D.season().key);
        return out;
      }
      // A trainer's or a leader's last Pokémon down (So): the leader's record (gymRecord), the money (none at an
      // event, in the Battle Tower or the Candy Factory, or against an Elite; a League trainer's bonus only the first
      // time it is beaten, its lpay kept in leaguePaid, while the League is not won), a leader's badge with the eggs it
      // hands out and the feats and keeps it counts for, a casino's coins
      function trainerDown(b, away) {
        gymRecord(b, true);
        const ch = adv.chapter, key = b.kind === 'gym' && `${ch}:${b.gym.leader}`;
        const paid = key && ((b.gym.badge && adv.badges.includes(b.gym.badge)) || adv.paidLeaders?.[key]);
        const lg = !!STORY.CHAPTERS[ch]?.league, won = (b.league || lg) && G.regionDone(STORY.regionOf(ch).key), again = lg && !won ? C.LEAGUE_TRAINERS.replayMoney : C.LEADER_REPLAY_MONEY;
        const bonus = b.league && !won && !away && !(b.lpay && adv.leaguePaid?.[b.lpay]);
        const money = away ? 0 : Math.round((b.kind === 'gym' ? b.gym.reward * (lg ? C.LEAGUE_TRAINERS.reward : 1) * (paid ? again : 1) : C.TRAINER_MONEY(Math.max(...b.enemies.map((m) => m.level))) * (b.league ? (bonus ? C.LEAGUE_TRAINERS.money : C.LEAGUE_TRAINERS.moneyWon) : 1)) * fixed('behind', () => G.behindMoney(ch)) * C.MONEY_GAIN * fixed('moneyBuff', () => G.buffMult('money')));
        if (key && !away) (adv.paidLeaders ||= {})[key] = 1;
        if (bonus && b.lpay) (adv.leaguePaid ||= {})[b.lpay] = 1;
        G.earn(money);
        let badge = null;
        if (b.kind === 'gym' && !away && b.gym.badge && !adv.badges.includes(b.gym.badge)) { adv.badges.push(b.gym.badge); badge = b.gym; questEggs(); }
        const feat = b.kind === 'gym' && ({ Giovanni: 'giovanni', 'Admin Rocket': 'archer', 'Admin Aqua': 'aquaadmin', Louka: 'barry' }[b.gym.leader] || (b.gym.leader === 'Tcheren' && b.gym.name === 'Route Victoire' && 'cheren'));
        if (feat && !away && alive().length === teamMons().length) (S.trainer.feats ||= {})[feat] = true;
        if (b.kind === 'gym' && b.gym.keep && !away) (adv.kept[ch] ||= []).push(b.gym.leader);
        S.stats.wins++;
        if (!away) G.tally('trainers', region());
        const casino = b.kind === 'trainer' && !away && fixed('casino', () => C.CASINOS.some((c) => c.regions.includes(region()) && (adv.badges || []).includes(c.after)));
        const coins = casino && rnd() < C.COINS.trainerChance ? G.rand(...C.COINS.trainer) : 0;
        if (coins > 0) give('coin', coins);
        adv.battle = null; adv.node++;
        return [{ type: 'victory', kind: b.kind, trainer: b.trainer, sprite: b.sprite, money, coins, badge, gym: b.gym }];
      }
      // A leader's record (zr), kept until it is beaten: the wins and losses, the team's level and time, its Pokémon;
      // none at an event, a zone, the Battle Tower or a league, or for a leader passed already (its badge held or paid,
      // or its chapter behind the furthest unlocked)
      function gymRecord(b, won) {
        if (b?.kind !== 'gym' || !b.gym?.leader || adv.event || adv.zone || adv.tower || adv.league) return;
        const ch = adv.chapter, g = b.gym;
        if (ch < (adv.unlocked || 0) || (g.badge && adv.badges?.includes(g.badge)) || adv.paidLeaders?.[`${ch}:${g.leader}`]) return;
        const r = (((adv.gyms ||= {})[ch] ||= {})[g.leader] ||= { w: 0, l: 0, m: {} });
        if (r.w) return;
        const team = teamMons();
        if (won) Object.assign(r, { w: 1, lv: Math.round(team.reduce((s, m) => s + m.level, 0) / (team.length || 1)), t: Math.round(adv.chTime?.[ch] || 0) });
        else r.l++;
        for (const id of new Set(team.map((m) => m.id))) (r.m[id] ||= [0, 0])[won ? 0 : 1]++;
      }
      // The eggs a badge's quests hand out (na)
      function questEggs() {
        for (const c of STORY.CHAPTERS) for (const s of c.steps || []) for (const [k, x] of Object.entries(s.loot || {})) if (x?.eggs && x.badge && adv.badges.includes(x.badge) && adv.questFrom?.[k] == null) G.questEggs(k, x.badge, x.after);
        for (const c of LZ.eggConds?.() || []) if (adv.badges.includes(c.badge) && adv.questFrom?.[c.key] == null) G.questEggs(c.key, c.badge);
      }
      // A defeat (yr): the run stops at it, so what the game does next (back to a centre, healed) is left out; in the
      // Battle Tower or the Candy Factory the run is over; a leader beaten already lets the team pass, healed
      function defeat(reason) {
        if (adv.tower) { adv.battle = null; return towerEnd(); }
        const g = adv.battle?.kind === 'gym' && !adv.event && !adv.zone && !adv.league && !STORY.CHAPTERS[adv.chapter]?.league && adv.battle.gym;
        if (g && ((g.badge && adv.badges.includes(g.badge)) || adv.paidLeaders?.[`${adv.chapter}:${g.leader}`])) { adv.battle = null; G.healTeam(); adv.node++; return [{ type: 'skip', node: adv.nodes[adv.node - 1] }]; }
        ended = 'lose'; adv.battle = null;
        return [{ type: 'defeat', ...(reason ? { reason } : {}) }];
      }
      // A fight drawn out: the side with more health left over its whole team wins it, the fainted counted at none on
      // both sides (yours too since v0.6.292; since v0.6.30 a Battle Tower or Candy Factory team short of TEAM_SIZE
      // counts as that many, the missing at none), else a wild or fixed foe leaves (out of a raid and a chapter's boss)
      // or a trainer walks off (out of those two), else it is lost
      function stall(b) {
        if (elite) { ended = 'lose'; adv.battle = null; return [{ type: 'defeat', reason: 'stall' }]; }
        const share = (list, size = list.length) => list.reduce((s, m) => s + Math.max(0, curHp(m)), 0) / (list.reduce((s, m) => s + maxHp(m), 0) * Math.max(size, list.length) / Math.max(1, list.length) || 1);
        if (share(teamMons(), adv.tower ? C.TEAM_SIZE : 0) > share(b.enemies) && !b.elite) return enemiesUp(b).flatMap((m) => ((m.hp = 0), adv.battle === b ? foeDown(b, m, flees(b, m)) : []));
        if ((b.kind === 'wild' || b.kind === 'static') && !b.raid && !b.elite && !b.chapterBoss) { adv.battle = null; adv.node++; return [{ type: 'fled', enemy: b.enemies[0] }]; }
        if (b.kind === 'trainer' && !adv.tower) { adv.battle = null; adv.node++; return [{ type: 'fled', enemy: b.enemies[0], trainer: b.trainer }]; }
        return defeat('stall');
      }

      // An action: a status first (asleep, frozen, paralysed, confused), the attack or status move, burn or poison after
      function before(b, mon, mine) {
        const ev = [], e = { type: 'status', uid: mon.uid, side: mine ? 'ally' : 'enemy' };
        if ((mon.status === 'sleep' || mon.status === 'freeze') && !mine && mon.rageMax != null) {
          const s = mon.status, lost = mon.lost || 0;
          if (lost < Math.min(C.BOSS_STATUS.LOCK_MAX, mon.stCap ?? Infinity) && (s === 'sleep' ? lost < mon.sleep : rnd() >= C.THAW_CHANCE)) { mon.lost = lost + 1; return { ev: [{ ...e, status: s, what: 'stuck' }], skip: true }; }
          unstatus(mon); ev.push({ ...e, status: s, what: 'end' });
        } else if (mon.status === 'sleep') {
          if (mon.sleep > 0) { mon.sleep--; return { ev: [{ ...e, status: 'sleep', what: 'stuck' }], skip: true }; }
          delete mon.status; delete mon.sleep; ev.push({ ...e, status: 'sleep', what: 'end' });
        } else if (mon.status === 'freeze') {
          if (rnd() >= C.THAW_CHANCE) return { ev: [{ ...e, status: 'freeze', what: 'stuck' }], skip: true };
          delete mon.status; ev.push({ ...e, status: 'freeze', what: 'end' });
        } else if (mon.status === 'paralysis' && ((mon.bit = (mon.bit || 0) + 1), rnd() < C.FULL_PARA_CHANCE)) return { ev: [{ ...e, status: 'paralysis', what: 'stuck' }], skip: true };
        if (mon.confused) {
          if (--mon.confused <= 0) { delete mon.confused; ev.push({ ...e, status: 'confusion', what: 'end' }); }
          else if (rnd() < C.CONFUSION_SELF_HIT) {
            const s = statsOf(mon), n = Math.max(1, Math.floor((2 * lvl(mon) / 5 + 2) * 40 * s.atk / s.def / 50 + 2));
            b.calm = 0;
            ev.push({ ...e, status: 'confusion', what: 'hurt', damage: n, hp: hurt(mon, n) }, ...ko(b, mon, mine));
            return { ev, skip: true };
          }
        }
        return { ev, skip: false };
      }
      function unstatus(mon, status = 'sleep') { delete mon.status; delete mon.sleep; delete mon.lost; delete mon.stCap; if (mon.rageMax != null && status !== 'paralysis') mon.lockCd = C.BOSS_STATUS.LOCK_CD + 1; }
      function cure(r, def) {
        const when = C.POWER_IF[r.move.key];
        if (!when?.cure || !r.damage || !when.foe.includes(def.status) || curHp(def) <= 0) return;
        r.cured = def.status; delete def.bit; unstatus(def, r.cured);
      }
      function after(b, mon, mine) {
        if (mon.status === 'paralysis') {
          const n = paraTurns(mon);
          if (!n || (mon.bit || 0) < n) return [];
          delete mon.status; delete mon.bit; delete mon.stCap;
          return [{ type: 'status', uid: mon.uid, side: mine ? 'ally' : 'enemy', status: 'paralysis', what: 'end' }];
        }
        if (mon.status !== 'burn' && mon.status !== 'poison') return [];
        const boss = !mine && (b.boss || mon.rageMax != null), n = Math.max(1, Math.floor(maxHp(mon) / (boss ? bossHurt(mon) : 8)));
        b.calm = 0;
        const e = { type: 'status', uid: mon.uid, side: mine ? 'ally' : 'enemy', status: mon.status };
        const ev = [{ ...e, what: 'hurt', damage: n, hp: hurt(mon, n) }, ...ko(b, mon, mine)], turns = boss ? C.BOSS_STATUS.DOT_TURNS : C.STATUS_FX.DOT_TURNS;
        mon.bit = (mon.bit || 0) + 1;
        if (turns && mon.bit >= turns && curHp(mon) > 0) { delete mon.status; delete mon.bit; ev.push({ ...e, what: 'end' }); }
        return ev;
      }
      // The status move a Pokémon has for a target: the last it learns of those (ailing) whose status the target can get
      function ailing(att, def) {
        const types = G.DEX[def.id].types, list = [];
        for (const [lv, key] of G.learnOf(att)) {
          if (lv > att.level || G.movePower(key) > 0) continue;
          const fx = ST.MOVES[key];
          if (fx && MOVES[key] && typeEff(MOVES[key].type, types, true) !== 0) list.unshift({ key, status: fx[0], chance: Math.min(MOVES[key].acc || fx[1], ST.capOf(key)) });
        }
        return list;
      }
      const statusMove = (att, def) => inFight(ails, 'ail', att, def, ailing).find((x) => ST.canGet(def, x.status));
      function landEffect(b, def, r) { // after damage: a fire move thaws, a move's status lands
        if (def.status === 'freeze' && r.move.type === 'fire') { unstatus(def); r.thaw = true; }
        const fx = ST.effectOf(r.move.key);
        if (fx && rnd() * 100 < fx.chance * chanceMult(def, b, fx.status) && ST.canGet(def, fx.status)) { ST.inflict(def, fx.status); landed(b, def, fx.status); r.inflict = fx.status; }
      }
      function attack(b, att, def, mine) {
        const e = { type: 'attack', side: mine ? 'ally' : 'enemy', uid: att.uid, target: def.uid }, fin = finisher(b, att, def, mine), sm = !fin && statusMove(att, def);
        if (sm && (rnd() < C.STATUS_MOVE_CHANCE || bestMove(att.id === DITTO && def.id !== DITTO ? { ...att, id: def.id } : att, def).typeless)) {
          const mv = MOVES[sm.key], r = { move: { key: sm.key, type: mv.type, power: 0, acc: sm.chance }, damage: 0, miss: false, crit: false, eff: 1, statusMove: true };
          if (typeEff(mv.type, G.DEX[def.id].types, true) === 0) r.eff = 0;
          else if (rnd() * 100 >= sm.chance * chanceMult(def, b, sm.status)) r.miss = true;
          else { ST.inflict(def, sm.status); landed(b, def, sm.status); r.inflict = sm.status; b.calm = 0; }
          return [{ ...e, ...r, hp: curHp(def) }];
        }
        const r = fin ? roll(fin.att, def, fin.mv, att) : roll(att, def);
        if (!mine) scale(r, foeDamage(b));
        if (r.damage) b.calm = 0;
        trimHits(r, def);
        const hp0 = curHp(def);
        hurt(def, r.damage); drain(att, r, hp0); cure(r, def);
        if (r.damage && curHp(def) > 0) landEffect(b, def, r);
        return [{ ...e, ...r, hp: curHp(def) }, ...reveal(def), ...ko(b, def, !mine)];
      }
      // A foe striking a full field at once (Rr: out of a zone and not a boss, the team's whole field in, more than one
      // of it standing): a status move at one of them by its odds, else its best move against them all with the damage
      // of BOSS_ZONE_TOTAL shared out, a move without power falling back to one attack at one of them
      function aoe(b, att, mons) {
        if (statusMove(att, mons[0]) && rnd() < C.STATUS_MOVE_CHANCE) return attack(b, att, pick(mons), false);
        const mv = bestMove(att, mons), k = foeDamage(b) * (C.BOSS_ZONE_TOTAL / mons.length), ev = [];
        if (mv.power <= 0) return attack(b, att, pick(mons), false);
        mons.forEach((def, i) => {
          const r = roll(att, def, mv, null);
          if (r.damage) { scale(r, k); b.calm = 0; }
          trimHits(r, def);
          const hp0 = curHp(def);
          hurt(def, r.damage); drain(att, r, hp0); cure(r, def);
          if (r.damage && curHp(def) > 0) landEffect(b, def, r);
          ev.push({ type: 'attack', side: 'enemy', kind: b.kind, uid: att.uid, target: def.uid, zone: true, zoneFollow: i > 0, zoneLast: i === mons.length - 1, ...r, hp: curHp(def), maxHp: maxHp(def) });
        });
        for (const def of mons) if (adv.battle === b) ev.push(...ko(b, def, true));
        return ev;
      }

      // The legend's rage: hit, it strikes back, all of the team at once when its rage is full
      function moveFor(att, def, key = null) {
        if (key && MOVES[key] && !(def && typeEff(MOVES[key].type, G.DEX[def.id].types, true) === 0)) {
          const m = MOVES[key];
          return { key, name: m.name, type: m.type, cat: m.cat, power: G.movePower(key, att), acc: G.moveAcc(key, att) };
        }
        const top = def ? bestMove(att, def) : null, dt = def ? G.DEX[def.id].types : [];
        const keys = G.learnOf(att).filter(([lv, k]) => lv <= att.level && !C.MOVE_BLACKLIST.includes(k) && MOVES[k] && G.movePower(k, att) > 0 && k !== top?.key && typeEff(MOVES[k].type, dt, true) !== 0).map(([, k]) => k);
        const own = G.DEX[att.id].types, off = keys.filter((k) => !own.includes(MOVES[k].type));
        const k = (off.length ? off : keys).sort((x, y) => G.movePower(x, att) - G.movePower(y, att))[0];
        if (!k) return top;
        const m = MOVES[k];
        return { key: k, name: m.name, type: m.type, cat: m.cat, power: G.movePower(k, att), acc: G.moveAcc(k, att) };
      }
      function midMove(att, def) {
        const own = G.DEX[att.id].types, dt = G.DEX[def.id].types;
        const keys = [...new Set(G.learnOf(att).filter(([lv, k]) => lv <= att.level && !C.MOVE_BLACKLIST.includes(k) && MOVES[k] && G.movePower(k, att) > 0 && own.includes(MOVES[k].type) && typeEff(MOVES[k].type, dt, true) !== 0).map(([, k]) => k))].sort((x, y) => G.movePower(x, att) - G.movePower(y, att));
        if (!keys.length) return moveFor(att, def);
        const k = keys[(keys.length - 1) >> 1], m = MOVES[k];
        return { key: k, name: m.name, type: m.type, cat: m.cat, power: G.movePower(k, att), acc: G.moveAcc(k, att) };
      }
      function rage(b, done) {
        const boss = foesIn(b).find((m) => m.rageMax);
        if (!boss || !done.some((x) => x.type === 'attack' && x.target === boss.uid && x.damage > 0)) return [];
        if (boss.status === 'sleep' || boss.status === 'freeze') return [];
        if (boss.status === 'paralysis' && rnd() < C.BOSS_STATUS.PARA_BLOCK) return [{ type: 'status', uid: boss.uid, side: 'enemy', status: 'paralysis', what: 'block' }];
        const LEG = C.LEGEND_ZONE, ev = [], z = LZ.get(b.zone) || {}, mons = alliesIn(b);
        // The fewer of yours stand, the more each blow fills it (since v0.6.354): the burst comes as often as at six
        boss.rage = Math.min(boss.rageMax, boss.rage + C.TEAM_SIZE / (LEG.RAGE_TEAM ? Math.max(1, Math.min(C.TEAM_SIZE, mons.length)) : C.TEAM_SIZE));
        const full = boss.rage >= boss.rageMax - 1e-9;
        ev.push({ type: 'rage', uid: boss.uid, id: boss.id, rage: boss.rage, max: boss.rageMax, full });
        if (!mons.length) return ev;
        const typed = z.wb && `${z.burst}-${G.DEX[boss.id].types[0]}`, key = typed && MOVES[typed] ? typed : z.burst;
        const immune = (def) => typeEff(MOVES[key]?.type, G.DEX[def.id].types, true) === 0;
        const cast = full && key && MOVES[key] && mons.some((m) => !immune(m)) ? { key, name: MOVES[key].name, type: MOVES[key].type } : null;
        const strike = (def, k, i, n) => {
          const dodge = key && immune(def);
          const mv = full ? (key && !dodge ? moveFor(boss, def, key) : bestMove(boss, dodge ? def : mons)) : z.counter || !b.zone ? moveFor(boss, def, z.counter) : midMove(boss, def);
          const r = roll(boss, def, mv);
          if (r.damage) { scale(r, (C.ENEMY_DAMAGE.static ?? 1) * (b.power || 1) * k); b.calm = 0; }
          trimHits(r, def); hurt(def, r.damage); cure(r, def);
          return { type: 'attack', side: 'enemy', kind: b.kind, uid: boss.uid, target: def.uid, counter: !full, rage: full, ...(cast ? { cast, ...(dodge ? { dodged: true } : {}) } : {}), ...(n > 1 ? { zone: true, zoneFollow: i > 0, zoneLast: i === n - 1 } : {}), ...r, hp: curHp(def), maxHp: maxHp(def) };
        };
        if (full) {
          boss.rage = 0;
          const hits = mons.map((def, i) => strike(def, LEG.BURST, i, mons.length)), spared = hits.filter((e) => e.dodged);
          if (spared.length) hits[0].spared = spared.map((e) => ({ uid: e.target, move: e.move.name }));
          ev.push(...hits, { type: 'rage', uid: boss.uid, id: boss.id, rage: 0, max: boss.rageMax });
          for (const def of mons) if (adv.battle === b) ev.push(...ko(b, def, true));
        } else {
          const def = pick(mons);
          ev.push(strike(def, LEG.COUNTER, 0, 1));
          if (adv.battle === b) ev.push(...ko(b, def, true));
        }
        return ev;
      }

      // A horde's foe that hurt one of yours is struck back by it, at RIPOSTE of its damage, unless yours is asleep or
      // frozen (ur)
      function riposte(b, foe, done) {
        const hit = done.find((x) => x.type === 'attack' && x.side === 'enemy' && x.uid === foe.uid && x.damage > 0), mon = hit && alliesIn(b).find((m) => m.uid === hit.target);
        if (!mon || curHp(foe) <= 0 || mon.status === 'sleep' || mon.status === 'freeze') return [];
        const r = roll(mon, foe);
        if (r.damage) { scale(r, C.HORDE.RIPOSTE); b.calm = 0; }
        trimHits(r, foe); hurt(foe, r.damage); cure(r, foe);
        return [{ type: 'attack', side: 'ally', uid: mon.uid, target: foe.uid, counter: true, ...r, hp: curHp(foe) }, ...(adv.battle === b ? ko(b, foe, false) : [])];
      }

      // A fight starting (Ea): its field, its foes' health, the team sent in, the first turn's order
      function fieldSize(kind, n, double, reg) {
        if (kind === 'static') return C.TEAM_SIZE;
        if (double && n >= 2) return 2;
        if (kind === 'trainer' && n >= 3 && C.TRIPLE?.REGIONS?.includes(reg) && rnd() < C.TRIPLE.CHANCE) return 3;
        return kind === 'trainer' && n >= 2 && rnd() < C.DOUBLE_CHANCE ? 2 : 1;
      }
      function enemyHp(c) {
        const g = c.kind === 'gym' ? C.GYM_HP_MULT * (c.gym.power || 1) * Math.max(1, C.TEAM_SIZE / c.enemies.length) ** C.GYM_TEAM_EXP : 1;
        const k = (c.slots >= C.TEAM_SIZE ? 1 + C.ENEMY_HP_PER_ALLY * (C.TEAM_SIZE - 1) : 1) * g * (c.hpPower ?? c.power ?? 1) * (c.horde ? C.HORDE.HP : 1);
        for (const m of enemiesUp(c)) { m.hpMult = k; m.hp = maxHp(m); }
      }
      function startFight(c) {
        const reg = adv.tower ? null : STORY.regionOf(adv.chapter)?.key;
        Object.assign(c, { turn: 0, calm: 0, slots: c.boss ? C.TEAM_SIZE : fieldSize(c.kind, c.enemies.length, c.gym?.double, reg), allies: [], foes: [], queue: [] });
        if (c.horde) c.foeSlots = c.enemies.length;
        for (const m of teamMons()) delete m.confused;
        enemyHp(c);
        adv.battle = c;
        onFight();
        sendIn(c);
        queue(c);
        S.stats.battles++;
      }
      // How much stronger your team makes a legend (bt): by its levels and ranks, on average; a shiny counts as plain
      function aura(list, v = C.LEGEND_ZONE.AURA || 0) {
        return !v || !list.length ? 1 : (list.reduce((s, m) => s + (!m || m.shiny ? 1 : Math.max(1, Math.min(m.level, C.MAX_LEVEL) / C.MAX_LEVEL * C.UNDERGROUND.RANK_STAT ** G.rankOf(m))), 0) / list.length) ** v;
      }
      // A raid's boss, its health alone (since v0.6.311): by your own of the six, an ally counting as plain
      const raidAura = () => aura(NS.Raids.team().map((u) => (NS.Raids.allyMon(u) ? null : getMon(u))), C.RAID.AURA || 0);
      // The foe of a step met (ps, at its step n) in the time away: a zone's legend, its damage and health those of its
      // Elite tier or its ✦ (eliteKnobs), else the zone's own, raised by your team (aura), as a chapter's Mega Raid's; a
      // raid's with those of its step, its health raised by your two (raidAura); on a zone's way a wild one (wayFoe). A
      // legend and a boss have their rage from nothing
      function meet(n) {
        const LEG = C.LEGEND_ZONE, MC = NS.MegaChapters, x = n.megaRaid ? MC.foe(n.megaRaid) : n, up = n.elite ? 1 : n.raid ? raidAura() : aura(teamMons());
        ended = null;
        if (n.type === 'wild' && !n.megaRaid) return startFight({ kind: 'wild', enemies: [wayFoe(n)] });
        if (n.type !== 'static' && !n.megaRaid) throw new Error(`meet ${n.type}`);
        const m = Object.assign(G.makeMon(n.raid ? NS.Raids.formOf(n.id, adv.event.reg, adv.event.date) : x.id, x.level, { shiny: !!x.shiny }), { foe: true, hp: 1 });
        if (n.elite) Object.assign(m, { rank: n.elite, elite: n.elite });
        // A ✦'s figures are up by a share of its own (since v0.6.354), not by a wild shiny's
        if (n.chroma) m.sb = C.ELITE.CHROMA.STAT * 100;
        if (up > 1) m.aura = up;
        if (n.megaRaid) {
          const k = MC.knobs(n.megaRaid);
          Object.assign(m, { rage: 0, rageMax: LEG.RAGE });
          return startFight({ kind: 'wild', enemies: [m], megaRaid: n.megaRaid, boss: true, power: k.power * up ** 2, hpPower: k.hp * up });
        }
        const k = n.raid ? null : n.elite ? LZ.eliteKnobs(n.zone, n.id, n.elite, !!n.chroma) : LZ.knobs(n.zone, n.id);
        startFight({ kind: 'static', enemies: [m], rate: n.rate, zone: n.zone, ...(n.elite ? { elite: n.elite } : {}), ...(n.raid ? { raid: true, boss: true, power: n.power, hpPower: n.hpPower * up }
          : { power: (k.power ?? LEG.POWER) * up ** 2, hpPower: (k.hp ?? LEG.HP) * up }) });
        Object.assign(m, { rage: 0, rageMax: LEG.RAGE });
        const trio = n.zone === 493 && n.elite && NS.WorldBoss?.trio?.();
        if (trio) {
          m.trio = trio.map((t) => NS.FORMS.plateForm(t) ?? m.id);
          for (let i = m.trio.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [m.trio[i], m.trio[j]] = [m.trio[j], m.trio[i]]; }
          return morph(m, 0);
        }
      }
      // A wild one on a zone's way: drawn from the step's pool, as grown as its level lets it be and of the zone's own
      // species, its form drawn on; one that passes itself off as another, or asleep at night
      function wayFoe(n) {
        const FO = NS.FORMS, D = NS.DAYTIME, pool = poolOf(n), e = previewDraw(pool, rnd);
        let id = previewChain(e.id, e.level, n.dexCh ?? adv.chapter, true, Infinity).at(-1);
        while (!previewInNode(id, n) && G.PREVO[id]) id = G.PREVO[id].from;
        const key = `r${Math.floor(rnd() * 1e9)}`;
        id = FO?.vivillonHere?.(id, key) ?? id;
        id = FO?.femaleHere?.(id, key) ?? id;
        const m = makeFoe(id, e.level);
        if (C.ILLUSION?.includes(id)) {
          const as = pool.map((x) => x.id).filter((x) => !C.ILLUSION.includes(x) && !G.isLegend(x));
          if (as.length) m.mask = as[Math.floor(rnd() * as.length)];
        }
        if (D?.phase().key === 'night' && !D.indoorNode(n) && D.diurnal(id) && rnd() < C.NIGHT_SLEEP) ST.inflict(m, 'sleep');
        return m;
      }
      // A foe (zt), never shiny
      function makeFoe(id, level) {
        const m = G.makeMon(id, level, { shiny: false });
        m.foe = true; m.hp = maxHp(m);
        S.seen[id] = true;
        if (m.shiny) S.seenShiny[id] = true;
        return m;
      }
      // The Battle Tower and the Candy Factory (L: the game's module of the run): a floor cleared (mt), the next one
      // set up or the run over (Ut, xa). Over, the game goes back to the chapter left, makes its stops again, heals and
      // saves: the run is over, so that is left out, as are the save and the update check between floors.
      const towerOf = () => (adv.tower?.kind === 'candy' ? NS.CandyRun : NS.Tower);
      function towerEnd() {
        const kind = adv.tower?.kind || 'tower', T = towerOf();
        adv.tower = null;
        const run = T.finish();
        ended = 'end';
        return [{ type: 'towerEnd', kind, floor: run?.floor ?? 0, best: kind === 'candy' ? NS.CandyRun.best() : run?.best?.floor ?? 0, ...(kind === 'candy' ? { got: run?.got || {}, from: run?.from } : {}) }];
      }
      function floorDone(drop) {
        const T = towerOf(), kind = adv.tower.kind || 'tower', left = T.left(), got = T.cleared();
        const e = { type: 'towerFloor', kind, floor: got.floor, record: got.record, bp: got.bp, ...(got.step ? { step: got.step } : {}), ...(got.got ? { got: got.got, camp: got.camp, ...(drop ? { drop, node: adv.nodes[adv.node] } : {}) } : {}) };
        if (!T.run() || !T.left()) return kind === 'candy' ? [e, ...towerEnd()] : towerEnd();
        Object.assign(adv, { nodes: [T.floorNode(T.run().floor)], node: 0, battle: null, pending: null });
        return [{ ...e, next: T.run().floor, left: T.left(), rested: Math.max(0, left - T.left()) }];
      }
      // A step off a fight (gt), at the stops of an Underground run or a floor of the Battle Tower or the Candy Factory:
      // a camp, a trainer with its team given, a floor of candies, the end (in the Underground the game then makes the
      // next chapter's stops: the run is over)
      function stop() {
        const w = adv.nodes[adv.node];
        if (!w) { if (adv.tower) return floorDone(false); ended = 'end'; return [{ type: 'chapterEnd' }]; }
        if (w.event) throw new Error('event');
        if (w.type === 'candy') return floorDone(true);
        if (w.type === 'heal') {
          G.healTeam();
          const ev = [{ type: 'heal', node: w }], had = (S.npcOffers ||= []);
          const offers = (STORY.TOWN_TRADES[w.name] || []).filter(([g, t]) => !had.some((o) => o.give === g && o.get === t)).map(([g, t]) => ({ give: g, get: t, town: w.name, reg: STORY.regionOf(adv.chapter).key, seen: false, ready: false }));
          had.push(...offers);
          if (offers.length) ev.push({ type: 'npcOffer', node: w, offers });
          adv.node++;
          return ev;
        }
        if (w.type !== 'trainer' || !w.team) throw new Error(`stop ${w.type}`);
        const cls = STORY.classesOf(adv.chapter, w.classes, w);
        const pt = w.sprite && (cls.find((x) => x.sprite === w.sprite) || STORY.classesOf(adv.chapter, [w.sprite])[0]);
        const et = pt || STORY.classesOf(adv.chapter, [w.sprite])[0] || { name: w.trainer, sprite: w.sprite };
        const foes = w.team.map(([id, lv, rk, sb]) => { const m = makeFoe(id, lv); if (sb) Object.assign(m, { shiny: true, sb }); if (rk) m.rank = rk; if (rk || sb) m.hp = maxHp(m); return m; });
        if (w.statMult > 1 || w.rank) for (const m of foes) { if (w.rank) m.rank = w.rank; if (w.statMult > 1) m.statMult = w.statMult; m.hp = maxHp(m); }
        const name = w.trainer ? STORY.trainerLabel(w.trainer) : STORY.trainerName(et);
        startFight({ kind: 'trainer', enemies: foes, trainer: name, sprite: et.sprite, edge: undefined, power: w.gymTrainer ? C.GYM_TRAINERS.damage : w.power, league: w.league, lpay: w.lpay, tower: w.tower });
        return [{ type: 'battleStart', kind: 'trainer', node: w, enemy: foes[0], enemies: foes, trainer: name }];
      }

      // A step (As)
      function step() {
        const b = adv.battle, ev = action(), m = b?.enemies?.[0];
        if (m?.trio && b === adv.battle && m.hp > 0 && m.hp <= floorHp(m)) ev.push(morph(m, m.ph + 1));
        return ev;
      }
      function action() {
        if (!elite && (adv.pending || (adv.event && !adv.event.raid))) throw new Error('state');
        const b = adv.battle;
        if (!b) {
          if (elite) return [];
          if (adv.nodes[adv.node]?.type === 'gift') throw new Error('gift');
          if (!teamMons().length) return adv.tower ? towerEnd() : [{ type: 'noTeam' }];
          if (!alive().length) G.healTeam();
          return stop();
        }
        if (!teamMons().length) return adv.tower ? towerEnd() : [{ type: 'noTeam' }];
        if (b.megaRaid && !NS.MegaChapters?.active(b.megaRaid)) {
          if (adv.zone) throw unported('gone');
          adv.battle = null; adv.node++;
          return [{ type: 'megaRaidGone', enemy: b.enemies[0] }];
        }
        onFight();
        if (!b.allies) Object.assign(b, { slots: 1, calm: 0, allies: [], foes: [], queue: [] });
        if (b.enemies?.length && !enemiesUp(b).length) { const m = b.enemies[b.enemies.length - 1]; return elite ? eliteDown(m) : foeDown(b, m, flees(b, m)); }
        const sent = sendIn(b);
        if (sent.some((x) => x.uid && !x.bench)) return sent;
        if (sent.length) return [...sent, ...action()];
        if (!b.queue.length) {
          b.turn++;
          for (const m of b.enemies) if (m.lockCd > 0) m.lockCd--;
          if (++b.calm > C.STALL_ROUNDS || b.turn > C.MAX_ROUNDS) return stall(b);
          queue(b);
        }
        const q = b.queue.shift();
        if (!q) return [];
        const mine = q.side === 'ally', mon = mine ? getMon(q.uid) : b.enemies.find((m) => m.uid === q.uid), foes = mine ? foesIn(b) : alliesIn(b);
        if (!mon || curHp(mon) <= 0 || !(mine ? b.allies : b.foes).includes(mon.uid) || !foes.length) return action();
        const pre = before(b, mon, mine), ev = pre.ev;
        if (!pre.skip) ev.push(...(!mine && !b.zone && !b.boss && C.BOSS_ZONE_TOTAL && b.slots >= C.TEAM_SIZE && foes.length > 1 ? aoe(b, mon, foes) : attack(b, mon, mine ? target(mon, foes) : pick(foes), mine)));
        if (adv.battle === b && curHp(mon) > 0) ev.push(...after(b, mon, mine));
        if (mine && (b.zone || b.boss) && adv.battle === b && !pre.skip) ev.push(...rage(b, ev));
        if (!mine && b.horde && adv.battle === b && !pre.skip) ev.push(...riposte(b, mon, ev));
        return ev;
      }
      return { step, curHp, maxHp, opened, meet, fresh, newSky, newHour, get ended() { return ended; }, get ties() { return ties; }, get tied() { return tied; } };
    }

    // A fight under way (adv.battle, as the step meeting its foe left it) played on to its end, for max steps at most:
    // { ev (the events of its last step), steps, ties (the draws on a speed tie in turn orders, the first one's too) }.
    // A zone's foe of an Elite tier or a ✦ is played as world's Elite fight. null for a fight the port does not play,
    // the game's steps then playing it: an event's but a raid's, one handing something out once beaten, a ✦ whose foe a
    // Ball is thrown at once beaten (the trials let it go, nocatch) and the Mega capture step, in the Battle Tower or the
    // Candy Factory (tower). The attackers that missed, kept from fight to fight, are out of reach on the game's side, so
    // a run's fights are all the port's or, from the first it does not play, the game's; one met after the port played
    // some leaves the run to the game's steps from its start
    function fight(adv, max, share = null) {
      const b0 = adv.battle;
      if (!b0) return null;
      const elite = !!(b0.zone && b0.elite), run = runOf(adv);
      if ((adv.event && !adv.event.raid) || adv.pending || adv.tower || adv.zone?.mcap || b0.event || b0.reward || (b0.chroma && !b0.enemies?.[0]?.nocatch) || (elite && (b0.megaRaid || b0.enemies?.length !== 1))) {
        if (run.by === 'port') throw unported('fight');
        run.by = 'game';
        return null;
      }
      if (run.by === 'game') return null;
      run.by = 'port';
      const w = world(adv, elite, true, false, share), open = w.opened(b0);
      let steps = 0, ev = [];
      // A raid's run counts its steps, each step of the game's (As)
      while (adv.battle === b0 && !w.ended && steps < max) { if (adv.event?.loopSteps != null) adv.event.loopSteps++; ev = w.step(); steps++; }
      return { ev, steps, ties: w.ties + open };
    }

    // The time away in a zone, at a raid or in a run of the Battle Tower or the Candy Factory, as Adventure.offline plays
    // it (build 3414d6b575: dr; the Elite tiers but a ✦ and the leagues it never plays), on a copy of the save as it was
    // left (adv): a step every `every` ms from `from` on, `steps` of them at most, the clock set at each, its dice those
    // set around run. The Tower's or the Factory's run goes on to its end. Elsewhere run after run: its foes met, the
    // legend's or the boss's Ball drawn once it is beaten (he) or a chapter's Mega Raid's stone drawn (MegaChapters.won);
    // won or lost, the next step makes the run again and heals the team (ys), a defeat doing so at once (Qo), but one by a
    // zone's legend. A ✦ and a Legendary Mega Raid's capture are Elite fights (world), whose Ball is thrown here. run
    // plays on until the time given and tells whether that was all. out: the steps before the one it ended at, the fights
    // won and lost, and end: 'caught' (a stone got: gem), 'over' (that run: floor, the last one cleared), 'shut' (the
    // place closed or done with, which the game then leaves), 'tie' (too many as fast as each other for the turn's order
    // to be set, see unset: tied, their species, yours first, foes, how many are not yours), 'turn', or null, all the
    // steps played (floor: the one that run is on). The weather, the hour, a Mega Raid's stay and a Legendary Mega Raid's
    // day (that of each step since v0.6.311) turn on a whole minute, so they are looked at once in each. With loose, from
    // may come up to that much later: which step a turn of theirs, or a berry's end, comes at is not set then, so it ends
    // before one ('turn'). Whose week a Legendary Mega Raid is in, which day's raid is on and which week's Tower depend on
    // the day the time away is played, not on the clock set, and asking the game of the first may have it ask its server:
    // left to the caller. So are the modules' caches of a run (btFloorRest)
    function away(adv, from, every, steps, loose = 0) {
      const z = adv.zone, v = adv.event, climb = adv.tower, elite = !!z?.elite, w = world(adv, elite, !climb, true), RD = NS.Raids, zone = z && LZ.get(z.id);
      const out = { steps: 0, won: 0, lost: 0, end: null, tied: null, foes: 0, gem: null, floor: null };
      let minute = -1, sky = null, up = true, past = false;
      const again = () => { adv.node = 0; G.healTeam(); w.fresh(); };
      const isUp = () => !z?.mch || NS.MegaChapters.active(z.mch), isPast = () => !!zone?.mega && NS.MegaRaid.closed();
      const skyAt = (at) => { G.setClock(at); return [WX?.current(adv.nodes[0]), NS.DAYTIME?.phase().key, isUp(), isPast(), ...(elite || climb ? [] : [G.buffMult('capture'), G.buffMult('xp')])].join('|'); };
      // Closed before a foe is met (ps); a run over is not begun again (ys): the legend held by now, a zone of forms at
      // another one, a raid caught or whose day is past
      // The World Boss's over() refreshes the server. Read the same window from its snapshot alone.
      const bossOver = () => { const WB = NS.WorldBoss; return !WB.open() || !!NS.Cloud?.hold || WB.state(WB.now() + G.now() - G.time()).phase !== 'capture'; };
      const closed = () => (v ? RD.stale(v.date) || !!RD.stray?.() : !z.won && (elite && zone?.mega ? past || megaShut(z) : zone?.wb ? bossOver() : LZ.over(z.id) || LZ.shut(z.id)));
      const done = () => (v ? RD.done(v.reg, v.date, v.id) || v.date !== RD.dateKey() : elite ? z.won : !z.mch && (['done', 'wait'].includes(LZ.state(zone)) || (!!zone.forms && z.foe != null && LZ.foe(zone) !== z.foe)));
      function over(ev) {
        const last = ev.at(-1);
        if (!elite) {
          const gem = ev.find((x) => x.type === 'megaGem');
          if (w.ended === 'lose') { out.lost++; if (z?.mch) NS.MegaChapters.lost?.(z.mch); again(); }
          else if (last.type === 'fled') out.lost += last.lost ? 1 : 0;
          else { out.won++; if (gem || w.ended === 'caught') { out.end = 'caught'; out.gem = gem ? { key: gem.key, shiny: !!gem.shiny } : null; } }
          return;
        }
        if (last.reason === 'stall') { out.lost++; again(); return; }
        adv.node++;
        if (w.ended !== 'win') { out.lost++; return; }
        out.won++;
        if (megaShut(z)) { out.end = 'shut'; return; }
        if (!G.hasRoom()) return;
        const hold = Math.pow(zone?.mega ? NS.MegaRaid.odds(z.id, !!z.chroma) : C.ELITE.CHROMA.CATCH, 0.25), draw = bossDice();
        let k = 0;
        while (k < 4 && draw() < hold) k++;
        if (zone?.mega) {
          const rec = ((G.S.elite ||= {})[z.id] ||= {}), tries = (rec[z.chroma ? 'cx' : 'mc'] ||= {});
          tries.tries = (tries.tries || 0) + 1;
        }
        if (k === 4) out.end = 'caught';
      }
      function step() {
        const at = from + out.steps * every, min = Math.floor(at / 6e4), b = adv.battle, foes = b?.enemies, n = adv.nodes[adv.node];
        if (min !== minute) {
          const now = skyAt(at);
          if (loose && ((sky ?? now) !== now || skyAt(at + loose) !== now)) { out.end = 'turn'; return; }
          if (now !== sky || Math.floor(min / 60) !== Math.floor(minute / 60)) { sky = now; w.newHour(); }
          minute = min;
          G.setClock(at);
          up = isUp(); past = isPast();
        }
        G.setClock(at);
        if (!up) { out.end = 'shut'; return; }
        let ev = null;
        if (b || climb) ev = w.step();
        else if (closed()) out.end = 'shut';
        else if (n) w.meet(n);
        else if (done()) out.end = 'shut';
        else {
          // Friends' Pokémon picked while the raid is on join it at its next try (since v0.6.351), not after a defeat
          if (v) RD.lentJoin(v.reg);
          again();
        }
        if (w.ties) {
          const met = foes || adv.battle?.enemies || [], theirs = met.filter((m) => w.tied.includes(m.uid));
          Object.assign(out, { end: 'tie', tied: [...w.tied.filter((u) => !theirs.some((m) => m.uid === u)).map((u) => G.getMon(u)), ...theirs].map((m) => m.id), foes: theirs.length });
        } else if (climb) {
          const end = ev.find((x) => x.type === 'towerEnd');
          if (end) Object.assign(out, { end: 'over', floor: end.floor });
        } else if (b && !adv.battle) over(ev);
      }
      return { out, run(until) {
        while (!out.end && out.steps < steps) { step(); if (!out.end && !(++out.steps & 31) && Date.now() >= until) return false; }
        if (climb && !out.end) out.floor = (climb.kind === 'candy' ? NS.CandyRun : NS.Tower).run()?.floor ?? null;
        return true;
      } };
    }

    // A Battle Tower or Candy Factory run under way (adv.tower, as Adventure.startTower left it) played on until it is
    // over, for max steps at most: { end (its towerEnd, null when not over), steps, ties }, of these steps; null with no
    // run under way. Called again it goes on from there, with what it worked out so far (world) kept with the run
    function tower(adv, max) {
      if (!adv.tower) return null;
      const run = runOf(adv), w = (run.world ||= world(adv, false)), was = w.ties;
      let steps = 0, end = null;
      while (!end && adv.tower && steps < max) { end = w.step().find((e) => e.type === 'towerEnd') || null; steps++; }
      return { end, steps, ties: w.ties - was };
    }

    // The Underground's simulate (build 19ed988358: pe and what it calls), ported: for the same team, theme, first
    // floor and seed, the same result. null for a run without a seed (its draws are Math.random's) or when the game
    // lacks a part it reads. job: what runs of one search share (the foe pools, the loot table)
    const UG = NS.Underground, UC = C.UNDERGROUND;
    const ugReads = ['awayDice', 'setDice', 'sandbox', 'freshState', 'fixedRoll', 'capFor', 'rankOf', 'xpForNext', 'levelXp', 'levelEvolution', 'buddyKo', 'buffMult', 'behindMoney', 'earn', 'tally', 'coinIn', 'rand', 'makeMon', 'healTeam', 'curHp', 'regionDone', 'famIds', 'regionOfDex', 'owns'];
    const ugOk = !!UG && !!UC?.LOOT && typeof UG.levelOf === 'function' && typeof UG.wallMs === 'function' && typeof UG.bandOf === 'function' && typeof NS.Adventure?.ensure === 'function' && typeof G.faceNow === 'function' && typeof G.isArceus === 'function' && ugReads.every((k) => typeof G[k] === 'function');
    // The foes a theme draws from (ge): the wild ones of the regions done, the strongest of Sinnoh's for the guards
    function ugPools(theme) {
      const regs = STORY.REGIONS, done = regs.filter((r) => r.dex && !r.follows && G.regionDone(r.key)), top = Math.max(151, ...done.map((r) => r.dex[1]));
      const pool = (lo, hi) => Object.values(G.DEX).filter((d) => d.id >= lo && d.id <= hi && !d.legendary && !d.mythical && !d.baby && !d.unique && d.types.some((t) => theme.types.includes(t)) && !(NS.EVOLUTIONS[d.id] || []).some((e) => e.to <= hi && G.DEX[e.to])).map((d) => d.id);
      const wild = pool(1, top), sin = regs.find((r) => r.key === 'sinnoh')?.dex || [387, 493], total = (id) => Object.values(G.DEX[id].stats).reduce((s, v) => s + v, 0);
      const guard = pool(sin[0], sin[1]).sort((a, b) => total(b) - total(a)).slice(0, UC.GUARD_POOL);
      return { wild: wild.length ? wild : guard, guard: guard.length ? guard : wild };
    }
    // A floor's foes' multiplier (Re) and rank odds (ue)
    function ugFloorMult(f) {
      const R = UC.FOE_RANKS;
      if (R) return 1 + Math.max(0, f - (R.FROM + UC.RANK_MAX * R.EVERY)) * (R.AFTER || 0);
      const deep = UC.DEEP_FROM || Infinity, deep2 = Math.max(deep, UC.DEEP2_FROM || Infinity), over = UC.DEEP_OVER ?? UC.OVER, flat = Math.ceil((100 - UC.LV0) / UC.STEP) + 1;
      return 1 + Math.max(0, Math.min(f, deep) - flat) * UC.OVER + Math.max(0, Math.min(f, deep2) - deep) * over + Math.max(0, f - deep2) * (UC.DEEP2_OVER ?? over);
    }
    function ugRanks(f) {
      const R = UC.FOE_RANKS;
      if (!R || f < R.FROM) return null;
      const x = (f - R.FROM) / R.EVERY, max = UC.RANK_MAX;
      if (x >= max) return { low: max, high: max, p: 1 };
      const hi = Math.floor(x) + 1;
      return { low: hi - 1, high: hi, p: x % 1 };
    }
    // The run's stops (Ce): each floor a wild trainer, some more deeper down, a camp by chance, a guard after a camp
    function ugPlan(pools, start, r) {
      const nodes = [], floorAt = [], foes = [], gfoes = {}, camps = [], ranks = {}, granks = {}, extra = {};
      const base = { name: UC.PLACE, scene: UC.SCENE, bg: 'cave' }, one = (list) => list[Math.floor(r() * list.length)];
      const entry = (id, f, rk) => (rk ? [id, UG.levelOf(f), rk] : [id, UG.levelOf(f)]);
      for (let f = 1; f <= UC.FLOORS; f++) {
        if (f < start) { foes.push(null); continue; }
        const foe = one(pools.wild);
        foes.push(foe);
        const R = ugRanks(f), rk = R ? (R.p >= 1 || R.low === R.high || r() < R.p ? R.high : R.low) : 0;
        if (rk) ranks[f] = rk;
        nodes.push({ ...base, type: 'trainer', trainer: 'Sauvage', sprite: 'hiker', team: [entry(foe, f, rk)], statMult: ugFloorMult(f) }); floorAt.push(f);
        const X = UC.EXTRA_FIGHTS, more = X && f > X.FROM ? X.MAX * Math.min(1, (f - X.FROM) / (X.TO - X.FROM)) : 0;
        for (let k = 0, n = Math.floor(more) + (more % 1 && r() < more % 1 ? 1 : 0); k < n; k++) {
          const id = one(pools.wild), rk2 = R ? (R.p >= 1 || R.low === R.high || r() < R.p ? R.high : R.low) : 0;
          (extra[f] ||= []).push(rk2 ? [id, rk2] : [id]);
          nodes.push({ ...base, type: 'trainer', trainer: 'Sauvage', sprite: 'hiker', team: [entry(id, f, rk2)], statMult: ugFloorMult(f) }); floorAt.push(f);
        }
        if (r() < UC.CAMP) { nodes.push({ ...base, type: 'heal', name: 'Campement' }); floorAt.push(f); camps.push(f); }
        if (UC.GUARD_EVERY && f % UC.GUARD_EVERY === 0) {
          nodes.push({ ...base, type: 'heal', name: 'Campement' }); floorAt.push(f);
          const id = one(pools.guard), rk3 = R?.high || 0;
          gfoes[f] = id;
          if (rk3) granks[f] = rk3;
          nodes.push({ ...base, type: 'trainer', trainer: 'Gardien', sprite: 'hiker', guard: true, team: [entry(id, f, rk3)], statMult: ugFloorMult(f) * UC.GUARD_MULT }); floorAt.push(f);
        }
      }
      return { nodes, floorAt, foes, gfoes, camps, ranks, granks, extra };
    }
    // The loot of floors 1 to n: each floor's own draws on the seed (fixedRoll), whatever the fights. All runs of a
    // search share the same bands (ugRollPool), each starting with the plates still to find on the save.
    function ugLoot(n, theme, start, seed, job) {
      const L = UC.LOOT, table = job.table ||= ugLootPool(), plates = [...table.plates], bands = job.bands ||= [];
      const mult = ugBonus(start), out = [];
      for (let f = 1; f <= n; f++) {
        if (f < start) { out.push([]); continue; }
        let k = 0;
        const r = () => G.fixedRoll('under', `${seed}:${f}`, k++), band = UG.bandOf(f);
        const weigh = (list, w, total) => { let v = r() * (total ?? list.reduce((s, x) => s + w(x), 0)); for (const x of list) if ((v -= w(x)) < 0) return x; return list[list.length - 1]; };
        const count = (x) => { const v = x * mult; return Math.floor(v) + (r() < v % 1 ? 1 : 0); };
        const draw = (guard) => {
          const { pool, weight, all, geo, geoAll } = bands[band * 2 + +guard] ||= ugRollPool(table.items, band, guard);
          if (!pool.length) return null;
          const got = weigh(pool, weight, all), m = guard ? L.GUARD_MULT : 1, one = (list) => list[Math.floor(r() * list.length)];
          switch (got.kind) {
            case 'money': return { k: 'money', n: L.MONEY[band] * m };
            case 'shards': return { k: 'shards', n: L.SHARDS[band] * m };
            case 'item': return { k: 'item', id: one(got.of) };
            case 'geode': return { k: 'geode', t: got.tier };
            case 'fossil': { const x = one(got.of); return { k: 'fossil', id: x.id, lv: x.lv, reg: x.reg }; }
            case 'plate': {
              if (!plates.length) return null;
              const p = weigh(plates, (t) => (theme.types.includes(t) ? L.PLATE_THEME : 1));
              plates.splice(plates.indexOf(p), 1);
              return { k: 'plate', type: p, t: weigh(geo, weight, geoAll)?.tier ?? 0 };
            }
          }
          return null;
        };
        const rolls = (list, guard, times) => { for (let i = 0; i < times; i++) for (let t = 0; t < (r() < mult - 1 ? 2 : 1); t++) { const x = draw(guard); if (x) list.push(guard ? { ...x, guard: true } : x); } };
        const list = [{ k: 'money', n: count(L.FIGHT[band]) }];
        rolls(list, false, L.WALL_ROLLS);
        if (UC.GUARD_EVERY && f % UC.GUARD_EVERY === 0) { list.push({ k: 'shards', n: count(L.GUARD_SHARDS[band]), guard: true }); rolls(list, true, L.GUARD_ROLLS); }
        out.push(list);
      }
      return out;
    }
    // A run (pe): team (the Pokémon sent), theme (themeOf's), start (the first floor), seed. job.ties: the run's draws
    // on a speed tie in a turn order, the game's own runs of one with any differing as its sort is compiled (btTrial).
    // On one seed every team meets the same foes, so what your Pokémon and those come to is kept from run to run
    // (job.share, world's), begun anew past UG_KNOWN of it
    const UG_KNOWN = 1e5;
    function ugSim(team, theme, start = 1, seed = null, job = {}) {
      if (!ugOk || !(Number.isInteger(seed) || (typeof seed === 'string' && seed !== ''))) return null;
      if (!(job.share?.size < UG_KNOWN)) job.share = new Map();
      const dice = G.awayDice(`under|${seed}|fight`), plan = ugPlan((job.pools ||= {})[theme.key] ||= ugPools(theme), start, G.awayDice(`under|${seed}|plan`));
      const real = G.S, fresh = G.freshState();
      const copy = (m) => { const c = JSON.parse(JSON.stringify(m)); delete c.hp; delete c.status; return c; };
      fresh.mons = team.map(copy);
      fresh.team = fresh.mons.map((m) => m.uid);
      // Arceus may change form in battle. Its other forms go in the box, not in the three sent.
      const god = team.find(ugGod);
      if (god) for (const m of real.mons) if (ugGod(m) && !m.shiny === !god.shiny && !fresh.team.includes(m.uid)) fresh.mons.push(copy(m));
      fresh.link = real.link ? JSON.parse(JSON.stringify(real.link)) : fresh.link; fresh.trainer = real.trainer; fresh.muted = true;
      const uids = fresh.team, from = real.adv, link = fresh.link && JSON.parse(JSON.stringify(fresh.link));
      const xp = Object.fromEntries(uids.map((u) => [u, []])), hp = Object.fromEntries(uids.map((u) => [u, []])), got = Object.fromEntries(uids.map((u) => [u, 0])), at = [];
      let steps = 0, floors = 0, guards = 0, lost = null, wall = 0;
      const shuffle = (a) => { const v = [...a]; for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(G.random() * (i + 1)); [v[i], v[j]] = [v[j], v[i]]; } return v; };
      G.sandbox(fresh, () => {
        const adv = NS.Adventure.ensure();
        G.S.team = [...uids]; G.S.link = link;
        Object.assign(adv, { unlocked: from?.unlocked || 0, badges: [...(from?.badges || [])], chapter: from?.chapter || 0 });
        Object.assign(adv, { nodes: plan.nodes, node: 0, battle: null, pending: null, event: null, zone: null, tower: null });
      });
      G.sandbox(fresh, () => {
        G.setDice(dice);
        try {
          const S = G.S, adv = S.adv, w = world(adv, false, false, false, job.share);
          const mark = (n) => { // the floors' times, experience and health up to floor n (zn)
            for (; at.length < n;) {
              if (at.length + 1 < start) { at.push(0); for (const u of uids) { xp[u].push(0); hp[u].push(1); } continue; }
              const f = at.length, up = uids.filter((u) => (hp[u][f - 1] ?? 1) > 0).length;
              wall += UC.FLOOR_EXTRA + UG.wallMs(up, start, f + 1) / UC.STEP_MS; at.push(Math.round(steps + wall));
              for (const u of uids) xp[u].push(got[u]);
              for (const m of S.mons) {
                if (!hp[m.uid]) continue;
                const uid = G.faceNow(m.uid), face = uid === m.uid ? m : G.getMon(uid) || m;
                hp[m.uid].push(Math.round(w.curHp(face) / w.maxHp(face) * 100) / 100);
              }
            }
          };
          for (;;) {
            if (!adv.battle) for (const k of ['team', 'road']) if (Array.isArray(S[k])) S[k] = shuffle(S[k]);
            const was = adv.node, ev = w.step();
            steps++;
            for (const x of ev) if (x.type === 'xp' && got[x.of || x.uid] != null) got[x.of || x.uid] += x.amount || 0;
            if (ev.some((x) => x.type === 'defeat')) { lost = plan.nodes[was]?.guard ? 'guard' : 'wild'; break; }
            if (w.ended === 'end') { mark(UC.FLOORS); floors = UC.FLOORS; break; }
            if (adv.node > was && plan.nodes[was]?.guard) guards++;
            const f = (plan.floorAt[adv.node] ?? UC.FLOORS + 1) - 1;
            if (f > floors) { floors = f; mark(floors); }
            if (steps > 2e5) break;
          }
          job.ties = w.ties;
        } finally {
          G.setDice(null);
        }
      });
      const last = at[at.length - 1] ?? 0, keep = (o) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => +k <= floors + 1));
      const ranks = keep(plan.ranks), granks = keep(plan.granks), extra = keep(plan.extra);
      return {
        floors, guards, loot: ugLoot(floors, theme, start, seed, job), foes: plan.foes.slice(0, floors + 1), gfoes: keep(plan.gfoes), camps: plan.camps.filter((f) => f <= floors + 1),
        ...(Object.keys(ranks).length ? { ranks } : {}), ...(Object.keys(granks).length ? { granks } : {}), ...(Object.keys(extra).length ? { extra } : {}),
        at, xp, hp, steps, end: floors >= UC.FLOORS ? last : Math.max(last, Math.round(steps + wall)), lost,
      };
    }
    return { sortWay, fight, tower, away, ugSim: ugOk ? ugSim : null, ugLoot: ugOk ? (n, theme, start, seed, job = {}) => ugLoot(n, theme, start, seed, job) : null };
  }
  // The battle port of the page: made on first use; null where there is none
  let btEng;
  function btEngine() {
    if (btEng === undefined) { try { btEng = btMakeEngine(); } catch { btEng = null; } }
    return btEng;
  }
