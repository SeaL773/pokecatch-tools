  // ---- Move bans (game v0.6.x) ----
  // On its moves screen a Pokémon can have moves set aside (S.mons[].ban; a team's copy reads its own Pokémon's): the
  // game leaves them out of every battle that Pokémon plays (Game.learnOf), unless that leaves it no damaging move it
  // knows, when it plays them all. It hits with its most effective damaging move, and now and then uses a status move
  // first while the foe can get that status: so against a boss a weaker move that can burn or poison it can do more,
  // the boss's health worn down each turn and its attack cut. Once the best team of a fight with one foe is found (a
  // legend zone, a roaming legend, an Elite tier, a Mega Raid), each of its Pokémon in turn tries its damaging moves cut
  // to those that can burn or poison this foe, and its status moves cut to those that burn or poison, or to those that
  // paralyse (other cuts did no better on the game's legends). Of a Pokémon's cuts the one winning most of the shown
  // runs is kept when it wins BT_BAN_GAIN of them more than without, those of the Pokémon before kept and the bans each
  // holds already as well; none starts once BT_BAN_MS have gone. Picked as the best of the shown runs, they can be ahead
  // there by luck: so those kept are played again on twice as many runs past them (from BT_BAN_FRESH) beside the team
  // without, and offered only when they do clearly better there (btClear), by BT_BAN_LEAST of them at least; the chances
  // of both shown are those runs'.
  const BT_BAN_GAIN = 0.05, BT_BAN_LEAST = 0.04, BT_BAN_MS = 20000, BT_BAN_FRESH = 2000, BT_BAN_DOT = ['burn', 'poison'];
  const btBanFight = (f) => (f.kind === 'zone' || f.kind === 'roam' || f.kind === 'elite' || f.kind === 'mraid' || f.kind === 'mch') && f.foe != null;
  const strList = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
  // The cuts a Pokémon can try against a fight's foe, its own bans (own) left as they are: each the moves it sets aside
  // (ban) and those it keeps (keep), of its damaging moves (k 'd') or of its status moves (k 's'); none cutting nothing
  function btBanWays(f, m, own = []) {
    const G = NS.Game, ST = NS.STATUS, foe = { id: f.foe };
    if (!ST?.MOVES || typeof ST.canGet !== 'function' || typeof G.learnAllOf !== 'function' || typeof G.movePower !== 'function') return [];
    const fx = (k) => ST.MOVES[k] || null, gets = (s) => { try { return !!ST.canGet(foe, s); } catch { return false; } };
    const hits = (k) => { try { return G.movePower(k, m) > 0; } catch { return false; } };
    let known;
    try { known = [...new Set((G.learnAllOf(m) || []).filter((x) => x[0] <= (+m.level || 1)).map((x) => x[1]))].filter((k) => !own.includes(k)); } catch { return []; }
    const dmg = known.filter(hits), st = known.filter((k) => !hits(k) && fx(k)), out = [];
    for (const [k, list, want] of [['d', dmg, BT_BAN_DOT], ['s', st, BT_BAN_DOT], ['s', st, ['paralysis']]]) {
      const keep = list.filter((x) => want.includes(fx(x)?.[0]) && gets(fx(x)[0]));
      if (keep.length && keep.length < list.length) out.push({ k, ban: list.filter((x) => !keep.includes(x)), keep });
    }
    return out;
  }
  // The cuts kept for a team (as above), each Pokémon as mons holds it, from the shown runs it wins without (was):
  // { ban: { bans: uid → { ban: all it would set aside, its own too; cut: those cut; k, keep }, wins, n }, plain: the
  // team without them }, both on the runs past the shown ones; else null. laid: the fight as the core has it (btPlayer)
  async function btBanTry(f, job, base, mons, team, nf, when, was, laid) {
    const t0 = btClock(), own = (u) => strList(mons.get(u)?.ban);
    // A borrowed one has no moves screen to set bans on
    const ways = team.map((u) => { const m = mons.get(u); return [u, m && !m.lent ? btBanWays(f, m, own(u)) : []]; });
    const tries = ways.reduce((s, [, w]) => s + w.length, 0);
    if (!tries) return null;
    // The runs of the cuts alone, until one is kept
    job.total = job.runs + tries * nf;
    // Each set of cuts on a player of its own, as a player keeps a team's runs whatever its Pokémon hold
    const final = (cut, from, n = nf) => {
      const held = new Map(mons);
      for (const [u, w] of Object.entries(cut)) held.set(u, { ...mons.get(u), ban: [...own(u), ...w.ban] });
      return btPlayer(f, job, base, held, when, { laid }).play.final(team, n, from);
    };
    let cut = {}, now = was;
    for (const [u, list] of ways) {
      let pick = null;
      for (const w of list) {
        if (btClock() - t0 > BT_BAN_MS) break;
        const c = { ...cut, [u]: w }, n = (await final(c, 1000)).wins;
        if (!pick || n > pick.n) pick = { c, n };
      }
      if (pick && pick.n >= now + BT_BAN_GAIN * nf) { cut = pick.c; now = pick.n; }
    }
    // Less than reckoned where the time ran out
    const n = 2 * nf, some = Object.keys(cut).length > 0;
    job.total = job.runs + (some ? 2 * n : 0);
    if (!some) return null;
    const fresh = await final(cut, BT_BAN_FRESH, n), plain = await final({}, BT_BAN_FRESH, n);
    if (fresh.wins < plain.wins + BT_BAN_LEAST * n || !btClear(fresh, plain)) return null;
    const bans = Object.fromEntries(Object.entries(cut).map(([u, w]) => [u, { ban: [...new Set([...own(u), ...w.ban])], cut: w.ban, k: w.k, keep: w.keep }]));
    return { ban: { bans, wins: fresh.wins, n }, plain };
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
      if (o && typeof o === 'object') out[u] = { was: strList(o.was), set: strList(o.set), k: o.k === 's' ? 's' : 'd', keep: strList(o.keep), ...(o.tw ? { tw: true } : {}) };
    }
    return out;
  }
  let banSet = banSetOf(store.get('banSet', {}));
  // Each Pokémon's bans as when worked out, or those to set: else its chances were of other bans
  const banFits = (bans) => Object.entries(bans).every(([u, w]) => {
    const b = strList(NS.Game.getMon(u)?.ban);
    return banSame(b, w.ban) || banSame(b, w.ban.filter((k) => !w.cut.includes(k)));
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
      banSet[u] = { was: banSet[u]?.was || strList(m.ban), set: [...w.ban], k: w.k, keep: w.keep, ...(tw ? { tw: true } : {}) };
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
  async function btGymPlan(f, job) {
    // Every part is played at the moment the plan starts, as its chances are compared (at night some moves hit harder)
    const G = NS.Game, clock = G.now(), part = (k) => { job.part = [k, 3]; job.runs = 0; job.total = 0; };
    part(0);
    const now0 = btPlayer(f, job, JSON.parse(JSON.stringify(G.S)), null, clock);
    const res = await btSearch(f, job, { cap: BT_PLAN_CAP, play: now0 });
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
    const top = await btSearch(f, job, { box, play: player, cap: BT_PLAN_CAP, sure: true, cost, starts: [res.best.uids], cands: res.best.uids });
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
