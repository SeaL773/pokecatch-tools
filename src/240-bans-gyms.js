  // ---- Move bans (game v0.6.x) ----
  // On its moves screen a Pokémon can have moves set aside (S.mons[].ban; a team's copy reads its own Pokémon's): the
  // game leaves them out of every battle that Pokémon plays (Game.learnOf), unless that leaves it no damaging move it
  // knows, when it plays them all. It hits with its most effective damaging move, and now and then uses a status move
  // first while the foe can get that status: so against a boss a weaker move that can burn or poison it can do more,
  // the boss's health worn down each turn and its attack cut. It also rates a move by its accuracy, though a move that
  // missed never misses the next time: so its strongest move alone, if a less sure one, can do more too. Once the best
  // team of a fight with one foe (a legend zone, a roaming legend, an Elite tier, a Mega Raid) or of an Elite League is
  // found, each of its Pokémon in turn tries the bans of btBanWays, from what the box searched with such bans gave
  // (btSearch). The one winning most of the shown runs is kept when it wins BT_BAN_GAIN of them more than those so far,
  // and round again, BT_BAN_ROUNDS at most, until none of them does better; none starts once BT_BAN_MS have gone. Picked
  // as the best of the shown runs, they can be ahead there by luck: so those kept are played again on twice as many runs
  // past them (from BT_BAN_FRESH) beside the team as it is, and offered only when they do clearly better there
  // (btClear), by BT_BAN_LEAST of them at least; the chances of both shown are those runs'.
  const BT_BAN_GAIN = 0.025, BT_BAN_LEAST = 0.04, BT_BAN_MS = 20000, BT_BAN_ROUNDS = 3, BT_BAN_FRESH = 2000, BT_BAN_TOP = 5, BT_BAN_DOT = ['burn', 'poison'];
  const btBanFight = (f) => f.kind === 'league' || ((f.kind === 'zone' || f.kind === 'roam' || f.kind === 'elite' || f.kind === 'mraid' || f.kind === 'mch') && f.foe != null);
  const strList = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
  // The moves a Pokémon knows that count in a battle, banned or not: its damaging moves (d) and its status moves (s);
  // null where the game does not tell
  function btKnows(m) {
    const G = NS.Game, ST = NS.STATUS, out = NS.CONFIG.MOVE_BLACKLIST || [];
    if (!ST?.MOVES || typeof G.learnAllOf !== 'function' || typeof G.movePower !== 'function') return null;
    try {
      const known = [...new Set((G.learnAllOf(m) || []).filter((x) => x[0] <= (+m.level || 1)).map((x) => x[1]))].filter((k) => !out.includes(k));
      const hits = new Set(known.filter((k) => G.movePower(k, m) > 0));
      return { d: known.filter((k) => hits.has(k)), s: known.filter((k) => !hits.has(k) && ST.MOVES[k]) };
    } catch { return null; }
  }
  // The bans a Pokémon can try against a fight's foes (btFoes) in place of those it has (ban), each the whole list it
  // would hold. One changes its damaging moves or its status moves, the others left as they are: all of them allowed
  // (bans of another fight can cost this one), only those that can burn or poison a foe, only those of one status a foe
  // can get, one of its BT_BAN_TOP strongest against them alone or those allowed without it (so the next best is used),
  // the same for each status move a foe can get, or no status move at all
  function btBanWays(foes, m, ban) {
    const G = NS.Game, ST = NS.STATUS, know = btKnows(m), ids = [...new Set(foes.map((x) => x.id))];
    if (!know || typeof ST.canGet !== 'function') return [];
    const gets = (a) => ids.some((id) => { try { return !!ST.canGet({ id }, a); } catch { return false; } });
    const ail = (k) => ST.MOVES[k]?.[0], ails = [...new Set([...know.d, ...know.s].map(ail))].filter((a) => a && gets(a)), mine = G.DEX?.[m.id];
    const force = (k) => {
      const v = NS.MOVES?.[k] || {}, p = v.cat === 'phys', hit = G.movePower(k, m) * (mine?.types?.includes(v.type) ? 1.5 : 1) * ((p ? mine?.stats?.atk : mine?.stats?.spa) || 1);
      return ids.reduce((s, id) => { const its = G.DEX?.[id]; return s + (its?.types || []).reduce((x, t) => x * (NS.TYPE_CHART?.[v.type]?.[t] ?? 1), hit) / ((p ? its?.stats?.def : its?.stats?.spd) || 1); }, 0);
    };
    const top = know.d.map((k) => [k, force(k)]).sort((a, b) => b[1] - a[1]).slice(0, BT_BAN_TOP).map(([k]) => k);
    const some = (list) => [list, ...[BT_BAN_DOT.filter((a) => ails.includes(a)), ...ails.map((a) => [a])].map((want) => list.filter((k) => want.includes(ail(k)))).filter((x) => x.length)];
    const each = (list, moves) => moves.flatMap((k) => [[k], list.filter((x) => x !== k && !ban.includes(x))]).filter((x) => x.length);
    const key = (list) => [...list].sort().join(), seen = new Set([key(ban)]), out = [];
    for (const [list, keeps] of [[know.d, know.d.length ? [...some(know.d), ...each(know.d, top)] : []], [know.s, know.s.length ? [...some(know.s), ...each(know.s, know.s.filter((k) => ails.includes(ail(k)))), []] : []]]) {
      for (const keep of keeps) {
        const next = [...ban.filter((k) => !list.includes(k)), ...list.filter((k) => !keep.includes(k))];
        if (!seen.has(key(next))) { seen.add(key(next)); out.push(next); }
      }
    }
    return out;
  }
  // The bans kept for a team (as above), each Pokémon as mons holds it: from, the team to start from with the shown runs
  // it wins (its bans: uid → list, where it wins them with others than it holds), beside top, the best as it is. Those
  // doing no harm put back as they were are. { ban: { uids: the team, bans: uid → { ban: all it would hold, was: what it
  // holds }, wins, n, now: that team as it is, where it is not top's }, plain: top as it is }, all on the runs past the
  // shown ones; else null. foes: the fight's (btFoes); laid: the fight as the core has it (btPlayer)
  async function btBanTry(f, foes, job, base, mons, from, top, nf, when, laid) {
    const t0 = btClock(), own = (u) => strList(mons.get(u)?.ban), late = () => btClock() - t0 > BT_BAN_MS;
    // A borrowed one has no moves screen to set bans on
    const team = from.uids, mine = team.filter((u) => mons.get(u) && !mons.get(u).lent);
    // Each set of bans on a player of its own, as a player keeps a team's runs whatever its Pokémon hold
    const final = (bans, at = 1000, n = nf, uids = team) => {
      const held = new Map(mons);
      for (const [u, ban] of bans) held.set(u, { ...mons.get(u), ban });
      return btPlayer(f, job, base, held, when, { laid }).play.final(uids, n, at);
    };
    let bans = from.bans || new Map(), now = from.wins;
    // still: how many in a row did no better, all of them once round
    for (let i = 0, still = 0; still < mine.length && i < BT_BAN_ROUNDS * mine.length && !late(); i++) {
      const u = mine[i % mine.length], ways = btBanWays(foes, mons.get(u), bans.get(u) || own(u));
      // The runs left, about: as many for each of the others
      job.total = job.runs + ways.length * nf * (mine.length - still);
      let pick = null;
      for (const ban of ways) {
        if (late()) break;
        const to = new Map(bans).set(u, ban), n = (await final(to)).wins;
        if (!pick || n > pick.n) pick = { to, n };
      }
      if (pick && pick.n >= now + BT_BAN_GAIN * nf) { bans = pick.to; now = pick.n; still = 0; } else still++;
    }
    for (const u of [...bans.keys()]) {
      const less = new Map(bans);
      less.delete(u);
      job.total = job.runs + nf * bans.size;
      const n = banSame(bans.get(u), own(u)) ? now : (await final(less)).wins;
      if (n >= now) { bans = less; now = n; }
    }
    const n = 2 * nf, asIs = (uids) => final(new Map(), BT_BAN_FRESH, n, uids);
    job.total = job.runs + (bans.size ? 2 * n : 0);
    if (!bans.size) return null;
    const fresh = await final(bans, BT_BAN_FRESH, n), plain = await asIs(top.uids);
    if (fresh.wins < plain.wins + BT_BAN_LEAST * n || !btClear(fresh, plain)) return null;
    const ban = { uids: team, bans: Object.fromEntries([...bans].map(([u, list]) => [u, { ban: list, was: own(u) }])), wins: fresh.wins, n };
    if (team.join() !== top.uids.join()) { job.total += n; ban.now = await asIs(team); }
    return { ban, plain };
  }
  // ---- Bans set by Apply bans ----
  // Apply bans (btApply with bans) puts the best team in and sets on those Pokémon the bans it was worked out with,
  // once, as the game's moves screen sets bans. Nothing changes them after: those Pokémon fight so everywhere. banSet
  // keeps what each had and what was set, so Put back gives each what it had while its bans are still those set; one
  // changed by hand since is yours, and left as you set it. Those set for the Battle Tower (btTowerBan) are marked tw,
  // so its card still offers Put back once the run they were set for has started.
  const banSame = (a, b) => { const x = strList(a), y = strList(b); return x.length === y.length && x.every((k) => y.includes(k)); };
  function banSetOf(v) {
    const out = {};
    for (const [u, o] of Object.entries(v && typeof v === 'object' ? v : {})) {
      if (o && typeof o === 'object') out[u] = { was: strList(o.was), set: strList(o.set), ...(o.tw ? { tw: true } : {}) };
    }
    return out;
  }
  let banSet = banSetOf(store.get('banSet', {}));
  // Each Pokémon's bans as when worked out, or those to set: else its chances were of other bans
  const banFits = (bans) => Object.entries(bans).every(([u, w]) => {
    const b = strList(NS.Game.getMon(u)?.ban);
    return banSame(b, w.ban) || banSame(b, w.was);
  });
  // As the game's moves screen sets them (none left, no list); saved by the caller, then its screens told (banTold)
  const banPut = (m, list) => { m.ban = list.length ? [...list] : undefined; };
  const banTold = (uids) => { for (const u of uids) try { window.dispatchEvent(new CustomEvent('mon-moves', { detail: u })); } catch {} };
  // Sets the bans, giving those Pokémon changed; one already holding them is left as it is. tw: set for the Battle Tower
  function banApply(bans, tw = false) {
    const G = NS.Game, done = [];
    for (const [u, o] of Object.entries(banSet)) { const m = G.getMon(u); if (m && !banSame(m.ban, o.set)) delete banSet[u]; }
    for (const [u, w] of Object.entries(bans)) {
      const m = G.getMon(u);
      if (!m || banSame(m.ban, w.ban)) continue;
      banSet[u] = { was: banSet[u]?.was || strList(m.ban), set: [...w.ban], ...(tw ? { tw: true } : {}) };
      banPut(m, w.ban); done.push(u);
    }
    store.set('banSet', banSet);
    return done;
  }
  // Those of uids whose bans are still those Apply bans set
  const banMine = (uids) => uids.filter((u) => { const o = banSet[u], m = o && NS.Game.getMon(u); return !!m && banSame(m.ban, o.set); });
  // Put back: each of those gets the bans it had
  function banUndo(uids) {
    const done = banMine(uids);
    for (const u of done) { banPut(NS.Game.getMon(u), banSet[u].was); delete banSet[u]; }
    store.set('banSet', banSet);
    if (!done.length) return;
    NS.Game.save();
    banTold(done);
  }
  // ---- The gym planner ----
  // Pokémon trained up to a level cap, as copies: one below it at the cap (the game gives no experience past it), then
  // evolved there while the game's own check (Game.levelEvolutions, asked on a copy of the save holding these and the
  // others given) has it evolve and its line has no other way on. A branching line, or one going on by an item, a trade,
  // friendship or a flip, keeps its species, as does one the game holds back (a ranked Pokémon, a time of day or
  // weather not met now).
  function btTrain(list, cap, others = [], state = null) {
    const G = NS.Game, EV = NS.EVOLUTIONS || {}, flip = NS.CONFIG.FLIP_EVOLUTIONS || {};
    const out = list.map((m) => ({ ...m })), up = out.filter((m) => (+m.level || 1) < cap);
    for (const m of up) { m.level = cap; m.xp = 0; delete m.hp; delete m.status; }
    if (!up.length) return out;
    G.sandbox({ ...(state || JSON.parse(JSON.stringify(G.S))), mons: [...others, ...out] }, () => {
      for (const m of up) {
        for (let k = 0; k < 3; k++) {
          const ways = (EV[m.id] || []).filter((e) => !flip[e.to]);
          if (ways.length !== 1 || !ways[0].level) break;
          let ev = [];
          try { ev = G.levelEvolutions(m) || []; } catch {}
          if (ev.length !== 1 || !Number.isInteger(ev[0]?.to)) break;
          m.id = ev[0].to;
        }
      }
    });
    return out;
  }
  // What you can get on the way to a gym, from the chapter played to the gym's, each species once, the first way met:
  // the chapters' wild Pokémon and fixed encounters where the Pokédex finds them (a phenomenon's alone left out, as
  // rare), their single gifts not taken yet, their fossils revived and their towns' trades not made yet. Each kept with
  // how it is got, in the Pokédex's own shapes.
  function btGymSources(f) {
    const ST = NS.STORY, CH = ST.CHAPTERS, adv = ADV(), out = new Map(), done = NS.Game.S.npcTrades || [];
    const add = (id, how) => { if (Number.isInteger(id) && id > 0 && !out.has(id)) out.set(id, how); };
    for (let ch = Math.min(adv.chapter | 0, f.ch); ch <= f.ch; ch++) {
      if (!CH[ch] || !regionOpen(regionOfCh(ch))) continue;
      for (const [id, s] of chapterSpots(ch)) if (!s.ph) add(id, { k: 'spot', ch, s });
      for (const s of CH[ch].steps || []) {
        const g = s.kind === 'gift' ? s.gift : null;
        if (g?.choices?.length === 1 && !(g.key && adv.gifts?.[g.key])) add(g.choices[0], { k: 'gift', ch, s });
        if (s.kind === 'trade') for (const [item, id] of s.offers || []) add(id, { k: 'fossil', ch, s, item });
        if (s.kind === 'heal') for (const [give, id] of ST.TOWN_TRADES?.[s.name] || []) if (!done.includes(`${give}>${id}`)) add(id, { k: 'trade', ch, place: s.name, give });
      }
    }
    return out;
  }
  // The gifts with a choice before a gym not taken yet: each its chapter, step and options (a starter's branch as the
  // game's own gift gives it now)
  function btGymGifts(f) {
    const CH = NS.STORY.CHAPTERS, adv = ADV(), out = [];
    for (let ch = 0; ch <= f.ch; ch++) {
      if (!CH[ch] || !regionOpen(regionOfCh(ch))) continue;
      for (const s of CH[ch].steps || []) {
        const g = s.kind === 'gift' ? s.gift : null;
        if (g?.choices?.length > 1 && !(g.key && adv.gifts?.[g.key])) out.push({ ch, s, key: g.key, choices: g.choices.filter(Number.isInteger) });
      }
    }
    return out;
  }
  // A Pokémon you do not have, as the game makes one (Game.makeMon's shape, with no moves stored, so its battles take
  // the moves its species learns by its level, as the game does for any): a uid of the panel's own, which never
  // matches the game's (letters and digits only), filed under the region of the chapter it is got in (ch), as the game
  // files a catch or a gift under the region played and a regional form under its own; an expedition's rules go by it
  let btHypoN = 0;
  const btHypo = (id, ch) => ({ uid: `cc-plan-${++btHypoN}`, id, reg: NS.FORMS?.regionOf?.(id) || regionOfCh(ch), level: 1, xp: 0, caughtAt: Date.now(), shiny: false });
  // A gym planned: (a) the team in place and (b) the best team in the box at their levels, as for any fight (Apply puts
  // (b) in); (c) the team with the box trained to the gym's level cap (btTrain) winning the most runs and, of those
  // doing as well, the strongest by its stats there, then needing the least training (the experience each lacks to the
  // cap, Game.xpForNext, else the levels), (b) tried first; searched on a player holding the trained box and the
  // Pokémon you could add. (c)'s team is played at its levels too, as (a) and (b) are: Apply can put it in, to be
  // trained, and it is then the team in place; (a) and (b) are played trained too, to show the team in place's chance
  // at the cap beside (c)'s, and the team in place trained is (c) when it wins more of those runs. Then each of those in
  // that team, taking the place that does best (or a free one), as a search's swaps do (btTop): the options of each
  // gift with a choice before the gym, and of what you can get on the way (btGymSources), each trained to the cap,
  // those whose species the trained box holds already, of those that may fight it, left out; those you can get now
  // (nowOf) first, the BT_PLAN_TRY strongest by the game's matchup reckoning.
  // Played on the runs (c) is shown on. Of several tried, one adding a few runs there can do so by luck: so the catches
  // adding some are played again, the most first, on BT_PLAN_SURE runs none was played on (from BT_PLAN_FRESH), beside
  // (c), and only those doing clearly better than it there (btClear) are recommended, three at most, with those runs'
  // chance and gain: those you can get now first, then by the runs they add in tenths, then the fewest battles a catch
  // takes (how often it is met, times the one ball's chance; a gift, fossil or trade none). With (c) winning all of the
  // runs shown, none is: nothing more can help. Of a gift's options one is marked the best when it does clearly better
  // than each other, else those not clearly behind the first are marked about the same. The tries, and the catches
  // played again past the first, stop starting once BT_PLAN_MS have gone.
  const BT_PLAN_TRY = 6, BT_PLAN_CAP = 12000, BT_PLAN_MS = 20000, BT_PLAN_SHOW = 3, BT_PLAN_SURE = 120, BT_PLAN_FRESH = 3000;
  async function btGymPlan(f, job, use = {}) {
    // Every part is played at the moment the plan starts, as its chances are compared (at night some moves hit harder)
    const G = NS.Game, clock = G.now(), part = (k) => { job.part = [k, 3]; job.runs = 0; job.total = 0; };
    part(0);
    const now0 = btPlayer(f, job, JSON.parse(JSON.stringify(G.S)), null, clock);
    const res = await btSearch(f, job, { cap: BT_PLAN_CAP, play: now0, home: use.home });
    if (!res.best) return res;
    part(1);
    const base = JSON.parse(JSON.stringify(G.S)), copy = JSON.parse(JSON.stringify(G.S)), foes = btFoes(f);
    const orig = btOwn(base);
    const box = btTrain(orig, f.cap, [], copy), xpOk = typeof G.xpForNext === 'function';
    const lacks = (m) => {
      const lv = +m.level || 1;
      if (lv >= f.cap) return 0;
      if (!xpOk) return f.cap - lv;
      let xp = -(+m.xp || 0);
      try { for (let L = lv; L < f.cap; L++) xp += +G.xpForNext(L, m) || 0; } catch {}
      return Math.max(1, xp);
    };
    const cost = new Map(orig.map((m) => [m.uid, lacks(m)]));
    const has = new Set(box.filter((m) => btCan(f, m)).map((m) => m.id)), gifts = btGymGifts(f), src = [...btGymSources(f)], reached = ADV()?.unlocked | 0;
    const hypos = btTrain([...gifts.flatMap((g) => g.choices.map((id) => btHypo(id, g.ch))), ...src.map(([id, how]) => btHypo(id, how.ch))], f.cap, box, copy);
    const opts = gifts.map((g) => ({ ...g, options: g.choices.map((id) => ({ id, mon: hypos.shift() })) }));
    // Can be got now: a chapter reached, and a spot on now, a fossil's item held, a trade's Pokémon to give had; and
    // for a spot, the one ball's chance on it and the catches a battle gives
    const nowOf = (how) => how.ch <= reached && (how.k === 'spot' ? !!how.s?.on : how.k === 'fossil' ? heldCount(how.item) > 0 : how.k === 'trade' ? (G.S.mons || []).some((m) => m?.id === how.give) : true);
    const chanceOf = (c) => { try { return c.how.k === 'spot' ? catchChance(c.id, 1) || null : null; } catch { return null; } };
    const rateOf = (c) => { if (c.how.k !== 'spot') return Infinity; try { return shownRate(c.how.s) * (c.chance || 1); } catch { return 0; } };
    const seen = new Set(), cands = src.map(([id, how]) => ({ id, how, mon: hypos.shift() }))
      .filter((c) => !has.has(c.mon.id) && btCan(f, c.mon) && !seen.has(c.mon.id) && seen.add(c.mon.id))
      .map((c) => { const x = { ...c, value: +btParts(c.mon, foes).value || 0, now: nowOf(c.how), chance: chanceOf(c) }; x.rate = rateOf(x); return x; })
      .sort((a, b) => b.now - a.now || b.value - a.value).slice(0, BT_PLAN_TRY);
    const all = [...box, ...opts.flatMap((g) => g.options.map((o) => o.mon)), ...cands.map((c) => c.mon)], player = btPlayer(f, job, base, new Map(all.map((m) => [m.uid, m])), clock);
    const top = await btSearch(f, job, { box, play: player, cap: BT_PLAN_CAP, sure: true, cost, starts: [res.best.uids], cands: res.best.uids, home: use.home });
    const out = { ...res, plan: true, cap: f.cap, at: Date.now() };
    if (!top.best) return out;
    // The team in place, and the best now when it wins some (Apply then offered for it), trained as well, by team: the
    // card shows the team in place's beside (c), Apply making either the team in place
    out.atCap = {};
    for (const x of [res.now, res.best?.wins ? res.best : null]) {
      const k = x?.uids?.join();
      if (!k || k === top.best.uids.join() || out.atCap[k]) continue;
      out.atCap[k] = { ...(await player.play.final(x.uids, BT_FINAL)), mons: x.uids.map((u) => player.mons.get(u)) };
    }
    // The team in place trained stands for (c) when it wins more of the runs shown, or, when neither wins any, comes
    // closer: what is offered never does worse there than the team you have (as btSearch's best against it)
    const held = res.now ? out.atCap[res.now.uids.join()] : null;
    const stays = !!held && (held.wins > top.best.wins || (!held.wins && !top.best.wins && held.prog > top.best.prog));
    const pick = stays ? held : { ...top.best, mons: top.best.uids.map((u) => player.mons.get(u)) };
    out.trained = pick;
    out.trainedNow = stays ? res.now : await now0.play.final(pick.uids, BT_FINAL);
    part(2);
    const T = pick.uids, size = btSize(f), full = pick.wins === pick.n;
    const tries = [...opts.flatMap((g) => g.options), ...(full ? [] : cands)], per = Math.min(size, T.length + 1);
    job.total = tries.length * (per * BT_SCREEN + Math.min(BT_KEEP, per) * BT_CONFIRM + BT_FINAL) + (full ? 0 : 3 * BT_PLAN_SURE);
    const t0 = btClock();
    for (const x of tries) {
      if (btClock() - t0 > BT_PLAN_MS) { out.cut = true; break; }
      const teams = [...(T.length < size ? [[...T, x.mon.uid]] : []), ...T.map((_, i) => T.map((u, j) => (j === i ? x.mon.uid : u)))].filter((t) => btFits(f, t, all));
      if (!teams.length) continue;
      const won = await btTop(teams, player.score, (a, b) => a.s > b.s, BT_SCREEN, BT_CONFIRM);
      x.res = await player.play.final(won.team, BT_FINAL);
    }
    const ahead = cands.filter((c) => c.res && c.res.wins > pick.wins).sort((a, b) => b.res.wins - a.res.wins), sure = [];
    job.total = job.runs + (ahead.length && ahead.length + 1) * BT_PLAN_SURE;
    const plain = ahead.length ? await player.play.final(T, BT_PLAN_SURE, BT_PLAN_FRESH) : null;
    for (const [i, c] of ahead.entries()) {
      if (i && btClock() - t0 > BT_PLAN_MS) { out.cut = true; break; }
      const res = await player.play.final(c.res.uids, BT_PLAN_SURE, BT_PLAN_FRESH);
      if (btClear(res, plain)) sure.push({ ...c, res, gain: res.wins - plain.wins });
    }
    const tenths = (x) => Math.round((10 * x.gain) / x.res.n), battles = (x) => (x.rate > 0 ? 1 / x.rate : Infinity);
    out.full = full;
    out.catches = sure.sort((a, b) => b.now - a.now || tenths(b) - tenths(a) || battles(a) - battles(b) || b.gain - a.gain || b.res.prog - a.res.prog).slice(0, BT_PLAN_SHOW)
      .map((c) => ({ id: c.id, how: c.how, mon: c.mon, ...c.res, gain: c.gain, now: c.now, chance: c.chance }));
    out.gifts = opts.map((g) => {
      const options = g.options.filter((o) => o.res).map((o) => ({ id: o.id, mon: o.mon, ...o.res }));
      const top1 = options.reduce((a, o) => (!a || o.wins > a.wins || (o.wins === a.wins && o.prog > a.prog) ? o : a), null);
      const near = options.filter((o) => o === top1 || !btClear(top1, o)).map((o) => o.id), more = options.length > 1;
      return { ch: g.ch, s: g.s, key: g.key, options, best: more && near.length === 1 ? top1.id : null, near: near.length > 1 ? near : [] };
    }).filter((g) => g.options.length);
    out.at = Date.now();
    return out;
  }
