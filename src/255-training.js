  // ---------- Training tried out on a fight ----------
  // A fight worked out can be played with its team changed: another Pokémon in a place (one of yours, or one you have
  // yet to get, at full level), a higher rank, tastes fed to the full, full level, shiny. All of it is on copies: the
  // save never changes, and nothing of it is kept once the page goes. The team it starts from (the best worked out) and
  // the one changed play the same BT_FINAL runs at the time the fight was worked out for, those its card's chance comes
  // from, so what differs is the change; a first answer comes after TRY_PARTS of them. A rank up counts as levelled back
  // to full, which the game asks of it anyway to count for anything.
  // Find what to train looks through the whole box: with the team as it stands short of TRY_GOAL of its runs, for the
  // team that gets there with the least training (tryPlan); from there on, for the one Pokémon whose training does the
  // most for the team, in the place it is best put in, listed with what each takes (tryFind). One you would rather not
  // train can be left as it is (trySkip).
  const TRY_KINDS = ['zone', 'elite', 'mraid', 'mch', 'league', 'roam', 'wbz'];
  const TRY_PARTS = [10, 30, BT_FINAL], TRY_POOL = 14, TRY_FEW = 12, TRY_CUTS = [[12, 30], [8, BT_FINAL]], TRY_SHOW = 6, TRY_ROOM = 0.03, TRY_GOAL = 0.8;
  // The box a place is filled from, a page of it at a time: the strongest in the fight first (here), or one of the orders
  // the game's boxes have; the order chosen is kept in the browser
  const TRY_PAGE = 25, TRY_SORTS = ['here', 'rank', 'stats', 'level', 'dex', 'recent'];
  let trySort = oneOf(store.get('trySort', 'here'), TRY_SORTS, 'here');
  // The species left as they are by what Find what to train finds, for any fight (a Primal's gems can be too hard to
  // get), by id, kept in the browser; they still go in a team as they are
  const trySkip = new Set(idList(store.get('trySkip', [])));
  // The one open, or null: its fight (key) and its result (of), the time it plays at (clock), the copy of the save it
  // plays on (base), its job, the team it started from and the one changed (from, slots: each the Pokémon as it was, mon,
  // and what is changed on it, ed), the place picked (sel) and whether its Pokémon is being chosen (pick), out of the box
  // rated for the fight (pool: yours, own, and those you have yet to get, neu, the strongest first) as it is asked for
  // (box: a search, q, the shiny, favourite or missing ones only, a type, and the page), the results by team (res), what
  // Find what to train found (find) and the least training found for the fight (plans: by the species left as they are,
  // kept as each takes a while)
  let btTry = null;
  // Fights won again and again until a Ball holds: a win counts for as much as the time it takes
  const tryAgain = (f) => btFarmed(f) || f.tier === BT_CHROMA || f.tier === BT_MCAP;
  const tryFight = (key) => btFights().find((f) => f.key === key) || null;
  // A place's Pokémon with nothing changed; old: the one of the team it was put in for (tryDo), for Undo
  const trySlot = (m, old = null) => { const mon = { ...m }; delete mon.hp; delete mon.status; return { mon, ed: {}, old }; };
  const tryCopy = (slots) => slots.map((s) => ({ mon: s.mon, ed: { ...s.ed } }));
  // A team as changed, told apart from any other
  const trySig = (slots) => JSON.stringify(slots.map(({ mon, ed }) => [mon.uid, !!ed.full, ed.rank ?? null, !!ed.shiny, 'taste' in ed ? ed.taste : 0]));

  // The stats a Pokémon's tastes raise, the most raised first, each with the share it gives, and the one it dislikes
  const tryTasteOf = (m) => ({ up: Object.entries(m.taste?.up || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, NS.TASTES.eff(n)]), dn: m.taste?.h || null });
  // Tastes fed to the full, as the game keeps them: the most it gives, shared evenly by the stats liked
  function tryTaste({ up, dn }) {
    const C = NS.CONFIG.TASTES, n = up.length > 1 ? NS.TASTES.finv(C.CAP / up.length) : C.MAX;
    return { h: dn, up: Object.fromEntries(up.map((k) => [k, n])), sw: {}, n: 0 };
  }
  // Whether it is fed to the full on just those already
  function tryFed(m, { up, dn }) {
    const now = tryTasteOf(m), share = NS.CONFIG.TASTES.CAP / Math.max(1, up.length);
    return now.dn === dn && now.up.length === up.length && up.every((k) => (now.up.find(([z]) => z === k)?.[1] || 0) >= share - 1e-6);
  }
  // A place's Pokémon as changed. Levelled to full it evolves on the way as the game has it (btTrain: not into one you
  // have), before its rank goes up, as a ranked one no longer does; grown: it at full level, where made with others
  function tryMon(s) {
    const e = s.ed, k = JSON.stringify(e);
    if (s.out?.k === k) return s.out.m;
    let m = { ...s.mon };
    if (e.shiny) m.shiny = true;
    if (e.full || e.rank > (s.mon.rank || 0)) m = s.grown ? { ...s.grown } : btTrain([m], NS.CONFIG.MAX_LEVEL, btTry.base.mons.filter((o) => o.uid !== m.uid), btTry.base)[0];
    if (e.rank != null) m.rank = e.rank;
    if ('taste' in e) { if (e.taste) m.taste = tryTaste(e.taste); else delete m.taste; }
    s.out = { k, m };
    return m;
  }
  // Whether the fight lets a team in as changed: none twice, by its kind's rules (btFits)
  function tryFits(f, slots) {
    const mons = slots.map(tryMon);
    return btFits(f, mons.map((m) => m.uid), mons);
  }
  // What Undo leaves in a place: the Pokémon of the team it was put in for, while the rest of the team lets that one back
  // in, or else its own with nothing changed; null when it is that already
  function tryWas(f, x, i) {
    const s = x.slots[i], back = s.old && trySlot(s.old);
    if (back && !x.slots.some((z) => z.mon.uid === s.old.uid) && tryFits(f, x.slots.map((z, k) => (k === i ? back : z)))) return back;
    return trySig([s]) === trySig([trySlot(s.mon)]) ? null : trySlot(s.mon, s.old);
  }

  // An editor on a fight's result: its best team, on the save as it is now
  function tryStart(key, of) {
    const from = of.best.uids.map(btMon).filter(Boolean).map(trySlot);
    return {
      key, of, clock: of.clock, base: JSON.parse(JSON.stringify(NS.Game.S)), job: { key: `try ${key}`, runs: 0, stop: false },
      from, slots: tryCopy(from), sel: 0, pick: false, box: { q: '', shiny: false, fav: false, neu: false, type: '', page: 0 }, pool: null,
      res: new Map(), plays: new Map(), find: null, plans: new Map(),
    };
  }
  // Opens a fight's editor, or closes it when open
  function tryToggle(key) {
    const was = btTry, of = btRes[key];
    if (was) was.job.stop = true;
    btTry = was?.key !== key && of?.best?.uids?.some(btMon) ? tryStart(key, of) : null;
    tryRun();
  }
  // Opened to find what to train, straight from a card none of whose teams wins
  function tryTrain(key) {
    if (btTry?.key !== key) tryToggle(key);
    if (btTry && !btTry.find?.on) tryDo('find');
  }
  // The one open once its fight is worked out again: it starts from the new best team, and what was changed stays, on the
  // Pokémon as they are by then, but for what they have since
  function trySync() {
    const x = btTry, of = x && btRes[x.key];
    if (!of?.best?.uids?.some(btMon) || of === x.of) return;
    const y = btTry = tryStart(x.key, of);
    x.job.stop = true;
    if (trySig(x.slots) === trySig(x.from)) return;
    y.slots = x.slots.map(({ mon, ed, old }) => {
      const s = trySlot(btMon(mon.uid) || mon, old && (btMon(old.uid) || old)), m = s.mon, e = s.ed = { ...ed };
      if (m.level >= NS.CONFIG.MAX_LEVEL) delete e.full;
      if (m.shiny) delete e.shiny;
      if (e.rank === (m.rank || 0)) delete e.rank;
      if ('taste' in e && (e.taste ? tryFed(m, e.taste) : !m.taste?.h)) delete e.taste;
      return s;
    });
    Object.assign(y, { sel: x.sel, pick: x.pick, box: x.box });
    if (y.pick) tryRate(y);
  }

  // A team of the editor on n runs from one on: the runs won and which, the steps each took, won or lost (btTrialRun),
  // those of a won one on average, how far they got (far: the share of the foes' health and the steps to them), how
  // a search weighs each run (as: a loss counts half of how far it got), and by how much they end, on average (edge: the
  // share of its health the team has left, or, lost, of the way it had left to go, below none) and spread about that (off)
  async function tryPlay(f, x, slots, from, n) {
    const sig = trySig(slots);
    let p = x.plays.get(sig);
    if (!p) {
      const mons = slots.map(tryMon);
      x.plays.set(sig, (p = { team: mons.map((m) => m.uid), play: btPlayer(f, x.job, x.base, new Map(mons.map((m) => [m.uid, m])), x.clock).play }));
    }
    const rs = await p.play(p.team, from, n), mean = (list) => list.reduce((s, v) => s + v, 0) / n, won = rs.map((r) => +r.win), took = rs.map((r) => r.steps), as = rs.map((r) => (r.win ? 1 : r.prog / 2));
    const by = rs.map((r) => (r.win ? r.left : r.prog - 1)), edge = mean(by);
    return { n, won, took, as, wins: won.filter(Boolean).length, steps: btWonSteps(rs), all: mean(took), far: mean(rs.map((r) => r.prog)), s: mean(as), edge, off: Math.sqrt(mean(by.map((v) => (v - edge) ** 2))) };
  }
  // The steps a win takes, those of the lost runs before it with them
  const tryPer = (r) => (r.wins ? (r.all * r.n) / r.wins : Infinity);
  // Whether a team clearly does better than another on the same runs. It wins clearly more of them (btClear). Or it wins
  // no fewer and one of these is ahead by more than twice what luck spreads it (reckoned run by run, as both met the same
  // dice): in a fight won again and again, or one both always win, the time a win takes; in one not always won, how far
  // it gets, which tells training apart long before it turns a loss into a win, by TRY_ROOM of what was left at least.
  function tryClear(f, a, b) {
    if (btClear(a, b)) return true;
    if (a.wins < b.wins) return false;
    const ahead = (list, by) => by > 0 && by >= 2 * Math.sqrt(list.reduce((s, v) => s + (v - by) ** 2, 0) / Math.max(1, a.n - 1) / a.n), sure = b.wins === b.n;
    if (!sure && a.s - b.s >= TRY_ROOM * (b.wins ? 1 - b.s : (1 - b.far) / 2) && ahead(a.as.map((v, i) => v - b.as[i]), a.s - b.s)) return true;
    if (!b.wins || !(tryAgain(f) || sure)) return false;
    // A run's part in the time a win takes, off its team's average
    const A = tryPer(a), B = tryPer(b), off = (r, per, i) => ((r.took[i] - per * r.won[i]) * r.n) / r.wins;
    return A < B * BT_FASTER && ahead(a.won.map((_, i) => off(b, B, i) - off(a, A, i) + B - A), B - A);
  }
  // How a search ranks teams: by the wins an hour in a fight won again and again, else by the wins, then the time
  const tryWorth = (f, r) => (!tryAgain(f) ? r.s - r.all * 1e-7 : r.wins ? 1 / tryPer(r) : r.s - 1);

  // What the editor plays next: the team it started from, the one changed, then what Find what to train asks for
  function tryNext(x) {
    const team = [x.from, x.slots].find((s) => s.length && !(x.res.get(trySig(s))?.n >= BT_FINAL));
    return team ? { team } : x.find?.on ? { find: true } : null;
  }
  // Plays it, one thing after another, while no other search runs (one at a time: tick starts it once that is over)
  async function tryRun() {
    trySync();
    const x = btTry;
    if (!x || btJob || btAll || x.failed || x.update || !tryNext(x)) return;
    const job = btJob = Object.assign(x.job, { stop: false });
    const beat = setInterval(() => render(), 400);
    try {
      await simWait(job);
      const f = tryFight(x.key);
      if (!f || btOff(f)) { btTry = null; return; }
      if (btSteps(f) && (await btUpdateWaits())) { x.update = true; return; }
      await simWait(job);
      for (let next; !job.stop && btTry === x && (next = tryNext(x));) {
        if (next.team) {
          const sig = trySig(next.team), at = x.res.get(sig)?.n || 0;
          x.res.set(sig, await tryPlay(f, x, next.team, 1000, TRY_PARTS.find((n) => n > at)));
        } else await tryFind(f, x);
        render();
      }
    } catch (e) { if (!job.stop) { fault(`training ${x.key}`, e); x.failed = true; } }
    finally { clearInterval(beat); x.plays.clear(); if (btJob === job) btJob = null; render(true); }
    // Stopped by a change, it goes on with the team as changed
    if (btTry) tryRun();
  }

  // Whether a rank up and tastes can be had: the Underground for the gems, and Unova, where Pokéblocks work
  const tryRanks = () => { try { return !!NS.Underground.unlocked(); } catch { return false; } };
  const tryTastes = () => !!NS.TASTES && regionOpen('unova');
  // The most training a fight counts: the level (a zone counts none above its own) and the rank, up to the Elite tier
  // fought (each one above counts a tenth)
  function tryTops(f) {
    const C = NS.CONFIG, zone = btZone(f) && !btElite(f) ? NS.LegendZones.get(f.id)?.level : 0, tier = btElite(f) ? btFightTier(f) : f.kind === 'league' ? f.tier : 0;
    return { top: Math.min(C.MAX_LEVEL, zone || C.MAX_LEVEL), ranks: tryRanks() ? Math.min(C.UNDERGROUND.RANK_MAX, tier || C.UNDERGROUND.RANK_MAX) : 0 };
  }
  // Each of yours the fight lets in, those out on an expedition too, trained to the full, by uid: level and rank as far
  // as the fight counts them (tryTops), and the taste the guide gives it; nothing changed on those left as they are
  function tryFulls(f, x) {
    const { top, ranks } = tryTops(f), own = btOwn(x.base), grown = btTrain(own, NS.CONFIG.MAX_LEVEL, [], JSON.parse(JSON.stringify(x.base))), full = new Map();
    own.forEach((m, i) => {
      const { mon } = trySlot(m), skip = trySkip.has(mon.id), ed = skip ? {} : (mon.rank || 0) < ranks ? { rank: ranks } : mon.level < top ? { full: true } : {};
      const rec = !skip && tryTastes() && tasteRecOf((ed.rank || ed.full ? grown[i] : mon).id), taste = rec && { up: [rec.up], dn: rec.dn };
      if (taste && !tryFed(mon, taste)) ed.taste = taste;
      const s = { mon, ed, grown: grown[i] };
      if (btCan(f, tryMon(s))) full.set(mon.uid, s);
    });
    return full;
  }
  // What of the box to train. The team as it stands short of the goal: the least training that gets there (tryPlan).
  // Else the one Pokémon whose training does the most for it. Those with training left, the team's and the ones the fight
  // rates highest once trained to the full (btCands, TRY_POOL by each of its measures), are tried in turn, one of the
  // team in its own place, any other in the place of the one the team misses least, or a free one, that the fight lets it
  // in at. The best on TRY_FEW runs go on the runs shown, fewer on more of them (TRY_CUTS: how many, on how many runs),
  // and the TRY_SHOW best of those that clearly do better (tryClear) are listed, the best first.
  async function tryFind(f, x) {
    const F = x.find, now = tryCopy(x.slots), ref = F.ref = x.res.get(F.sig);
    // A fight fought once, won every time as it is, asks for no training
    if (!tryAgain(f) && ref.wins === ref.n) { Object.assign(F, { list: [], sure: true, on: false }); return; }
    // Short of the goal, the box is looked through; the team it came to, changed no more, goes on to what else helps it
    if (ref.wins < TRY_GOAL * ref.n && ![...x.plans.values()].some((p) => p.slots && trySig(p.slots) === F.sig)) {
      const skips = [...trySkip].sort().join();
      if (!x.plans.has(skips)) x.plans.set(skips, { ...(await tryPlan(f, x)), but: !!skips });
      const plan = x.plans.get(skips);
      if (plan.slots) x.res.set(trySig(plan.slots), plan.r);
      Object.assign(F, { plan, list: [], on: false });
      return;
    }
    const full = tryFulls(f, x), left = (u) => Object.keys(full.get(u)?.ed || {}).length, pool = (await btPool(f, btFoes(f), x.job, [...full.values()].map(tryMon), { get: (u) => tryToll([full.get(u)]) })).filter((p) => left(p.mon.uid));
    const cands = [...new Set([...now.map((s) => s.mon.uid).filter(left), ...btCands(pool, TRY_POOL, btStats(pool, f))])], put = (i, s) => Object.assign([...now], { [i]: s }), few = (slots) => tryPlay(f, x, slots, 0, TRY_FEW);
    // Weighed on few runs: by the edge, over the time a run takes in a fight won again and again
    const guess = (r) => (tryAgain(f) ? tryOdds(r) / r.all : r.edge), missed = [], tried = [];
    const cuts = (n) => TRY_CUTS.reduce((sum, [keep]) => sum + Math.min(keep, n), 0);
    F.total = now.length + cands.length + cuts(cands.length);
    for (const i of now.keys()) { missed.push([i, now.length > 1 ? guess(await few(now.filter((_, j) => j !== i))) : 0]); F.done++; }
    const places = [...(now.length < btSize(f) ? [now.length] : []), ...missed.sort((a, b) => b[1] - a[1]).map(([i]) => i)];
    for (const u of cands) {
      const at = now.findIndex((z) => z.mon.uid === u), s = at < 0 ? full.get(u) : { mon: full.get(u).mon, ed: { ...now[at].ed, ...full.get(u).ed } };
      const i = (at < 0 ? places : [at]).find((k) => tryFits(f, put(k, s))), slots = i != null && put(i, s);
      if (slots && trySig(slots) !== F.sig) tried.push({ i, slots, few: guess(await few(slots)) });
      F.done++;
    }
    F.total = F.done + cuts(tried.length);
    for (const [keep, runs] of TRY_CUTS) {
      tried.sort((a, b) => b.few - a.few).splice(keep);
      for (const it of tried) { it.r = await tryPlay(f, x, it.slots, 1000, runs); it.few = guess(it.r); F.done++; }
    }
    Object.assign(F, { team: now, list: tried.filter((it) => tryClear(f, it.r, ref)).sort((a, b) => tryWorth(f, b.r) - tryWorth(f, a.r)).slice(0, TRY_SHOW), on: false });
    // Kept, so one tried on shows its result at once
    for (const it of F.list) x.res.set(trySig(it.slots), it.r);
  }
  // A team found (it: the plan, or one of the list) put in the editor, or, pressed again, the team as it was before any
  // of them back
  function tryPut(x, it) {
    const F = x.find, sig = trySig(x.slots), on = sig === trySig(it.slots);
    if (!on && ![F.plan, ...F.list].some((z) => z?.slots && trySig(z.slots) === sig)) F.was = tryCopy(x.slots);
    x.slots = tryCopy(on ? F.was || x.from : it.slots);
    Object.assign(x, { sel: on ? Math.min(x.sel, x.slots.length - 1) : it.i || 0, pick: false });
  }

  // What a change of one of your Pokémon takes: the Rainbow Pokéblocks until it dislikes the stat wanted (its own draws,
  // set ahead: tasteDraws; null when not told), then the ones of the liked taste until it is full (the game's own
  // feeding, NS.TASTES.feed, on a copy; not told for two liked, which share it as they are fed); the gems of the ranks
  // up, of its types and rarity (Underground.rankKeys), with those you hold; and the level it has to be at. Nothing of
  // one not yours to train: one you have yet to get, or a friend's
  function tryCosts(s) {
    const TS = NS.TASTES, e = s.ed, m = s.mon, out = { rank: null, taste: null, full: false };
    if (m.lent || !btMon(m.uid)) return out;
    const from = m.rank || 0;
    out.full = !!e.full && !(e.rank > from);
    if (e.rank > from) {
      const keys = NS.Underground.rankKeys(tryMon(s).id), gems = NS.Game.S.under?.gems || {};
      let need = 0;
      for (let r = from + 1; r <= e.rank; r++) need += r;
      out.rank = { keys, need, have: keys.reduce((n, k) => n + (gems[k] || 0), 0) };
    }
    if (e.taste?.up.length) {
      let t = m.taste || null, rainbow = 0, fed = 0;
      if (t?.h !== e.taste.dn) {
        const draws = tastesAgree() ? tasteDraws(m, TASTE_LOOK) : [], i = draws.findIndex((d) => d.dn === e.taste.dn);
        rainbow = i < 0 ? null : i + 1;
        t = i < 0 ? null : { h: draws[i].dn, up: { [draws[i].up]: TS.finv(NS.CONFIG.TASTES.LIKE0) }, sw: {}, n: 0 };
      }
      if (t && e.taste.up.length === 1) for (let r; fed < TASTE_LOOK && (r = TS.feed(t, e.taste.up[0])).t; fed++) t = r.t;
      out.taste = { rainbow, k: e.taste.up.length === 1 ? e.taste.up[0] : null, fed };
    }
    return out;
  }

  // What the training of a team comes to, as one number to weigh teams by: the gems at the game's own price by their
  // rarity (a legend's ten times a common one's), those you hold at a third of it, the Pokéblocks at the Battle Tower's,
  // and TRY_LEVEL for each climb to full level, which every rank up starts over (a part of it by how much of the
  // experience is still to come, reckoned by the cube of the level)
  const TRY_LEVEL = 1000;
  function tryToll(slots) {
    const C = NS.CONFIG, gems = { ...NS.Game.S.under?.gems }, shop = (id) => +(C.TOWER?.SHOP || []).find((e) => e.id === id)?.price || 100;
    let sum = 0;
    for (const s of slots) {
      const { rank, taste, full } = (s.cost ||= tryCosts(s));
      if (rank) {
        const price = +C.UNDERGROUND.GEM_PRICE?.[+String(rank.keys[0]).split(':')[1]] || 100;
        let lack = rank.need;
        for (const k of rank.keys) { const n = Math.min(lack, gems[k] || 0); lack -= n; if (n) gems[k] -= n; }
        sum += price * (lack + (rank.need - lack) / 3) + TRY_LEVEL * (s.ed.rank - (s.mon.rank || 0));
      } else if (full) sum += TRY_LEVEL * (1 - (s.mon.level / C.MAX_LEVEL) ** 3);
      if (taste) sum += (taste.rainbow ?? 5) * shop('mystery-candy') + taste.fed * shop(NS.TASTES.ITEM[taste.k]);
    }
    return sum;
  }
  // A team's chance by the runs played, steadier on few of them than the wins alone: half of it those, half what their
  // edge and its spread make it, taken for a bell curve
  const tryOdds = (r) => (r.wins / r.n + 1 / (1 + Math.exp((-1.7 * r.edge) / Math.max(0.02, r.off)))) / 2;

  // The least training that wins a fight TRY_GOAL of the time, out of all of yours, those out on an expedition too: the
  // team (slots) with its result on the runs shown (r), and what everything trained wins at most (most). First the
  // strongest team with every one trained to the full: level, rank and taste (btSearch). One that wins less than the
  // goal lowers it to just below what it wins (TRY_NEAR), up again with any on the way that wins more, as a search cut
  // short can miss the strongest; never winning, no training helps (never, with how far it gets).
  // Then its training is cut a step at a time while the chance holds: a place goes to one that takes less, trained to
  // the full (the TRY_STAND best of those lacking a taste at most, of the others, and the team as it is), or keeps its
  // own a rank lower, without its taste or as it is now. The step saving the most training (tryToll) for the edge it
  // costs goes first; the first that holds on TRY_HOLD runs is made, one that does not is not tried again. What a swap
  // costs is measured on the first team, each on TRY_SWAP runs, luck evened out by what its place costs whoever takes
  // it and its Pokémon wherever it goes; what training less costs, on TRY_STEP runs of the team as it is by then. No
  // step is tried past TRY_PLAN_MS. Last, on the runs shown, none of which it was picked by, the way is gone back up to
  // the first team that holds the goal there, or else the one that wins the most of them.
  const TRY_NEAR = 0.05, TRY_SPARE = 0.03, TRY_STAND = 8, TRY_SWAP = 4, TRY_STEP = 16, TRY_HOLD = 80, TRY_AT = 100, TRY_PLAN_CAP = 15000, TRY_PLAN_MS = 60000;
  async function tryPlan(f, x) {
    const F = x.find, job = x.job, { top } = tryTops(f), t0 = btClock();
    const asIs = x.res.get(trySig(x.from));
    if (asIs.wins >= TRY_GOAL * asIs.n) return { slots: tryCopy(x.from), r: asIs, goal: TRY_GOAL };
    F.step = 'most';
    // A Pokémon trained one way is made and reckoned once
    const full = tryFulls(f, x), forms = new Map();
    const form = ({ mon }, ed) => { const k = mon.uid + JSON.stringify(ed); if (!forms.has(k)) forms.set(k, { mon, ed }); return forms.get(k); };
    const box = [...full.values()].map((s) => tryMon(s)), tolls = new Map(), toll = (u) => { if (!tolls.has(u)) tolls.set(u, tryToll([full.get(u)])); return tolls.get(u); };
    Object.assign(job, { runs: 0, total: 0 });
    const { best } = await btSearch(f, job, { box, play: btPlayer(f, job, x.base, new Map(box.map((m) => [m.uid, m])), x.clock), cost: { get: toll }, thrift: true, cap: TRY_PLAN_CAP, starts: [x.from.map((s) => s.mon.uid)] });
    if (!best?.wins) return { never: true, far: best?.prog || 0 };
    let most = 0, goal = 0;
    const saw = (p) => { most = p; goal = p < TRY_GOAL ? Math.max(p * 0.9, p - TRY_NEAR) : TRY_GOAL; }, whole = (u) => form(full.get(u), full.get(u).ed);
    const play = (slots, n, from = 0) => tryPlay(f, x, slots, from, n), put = (slots, i, s) => slots.map((z, j) => (j === i ? s : z));
    const first = best.uids.map(whole), path = [{ slots: first, r: await play(first, TRY_HOLD, TRY_AT), toll: tryToll(first) }], now = () => path.at(-1);
    saw((best.wins + now().r.wins) / (best.n + now().r.n));
    F.step = 'less';
    const told = () => Object.assign(F, { left: now().slots.filter((s) => Object.keys(s.ed).length).length, odds: tryOdds(now().r) });
    told();
    // Those that take less, and what each costs the first team in each place
    const pool = (await btPool(f, btFoes(f), job, box, { get: toll })).map((p) => p.mon.uid), dear = Math.max(...best.uids.map(toll));
    const ready = (u) => !full.get(u).ed.rank && !full.get(u).ed.full, some = (ok) => pool.filter((u) => !best.uids.includes(u) && ok(u)).slice(0, TRY_STAND);
    const cands = [...new Set([...x.from.map((s) => s.mon.uid).filter((u) => full.has(u) && !best.uids.includes(u)), ...some(ready), ...some((u) => !ready(u) && toll(u) < dear)])];
    const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length, costs = first.map(() => new Map()), ref = await play(first, TRY_SWAP);
    F.total = first.length * cands.length; F.done = 0;
    for (const [i, by] of costs.entries()) for (const u of cands) { const slots = put(first, i, whole(u)); if (tryFits(f, slots)) by.set(u, ref.edge - (await play(slots, TRY_SWAP)).edge); F.done++; }
    const everywhere = cands.filter((u) => costs.every((by) => by.has(u))), ofU = new Map(everywhere.map((u) => [u, mean(costs.map((by) => by.get(u)))])), ofAll = mean([...ofU.values()]);
    for (const [i, by] of costs.entries()) {
      const ofI = mean(everywhere.map((u) => by.get(u)));
      for (const [u, one] of by) by.set(u, ofU.has(u) ? (3 * (ofI + ofU.get(u) - ofAll) + one) / 4 : (await play(first, TRY_STEP)).edge - (await play(put(first, i, whole(u)), TRY_STEP)).edge);
    }
    // The steps from a team, each with the place it changes, what goes there and the training it saves; a swap also
    // with what it costs, over the one there now
    const key = (s) => s.mon.uid + JSON.stringify(s.ed), costOf = (i, u) => (u === best.uids[i] ? 0 : costs[i].get(u));
    const steps = () => now().slots.flatMap((s, i) => {
      const { taste, ...grow } = s.ed, less = new Set([form(s, {})]);
      if (taste) less.add(form(s, grow));
      if (grow.rank != null) less.add(form(s, { ...(grow.rank - 1 > (s.mon.rank || 0) ? { rank: grow.rank - 1 } : s.mon.level < top ? { full: true } : {}), ...(taste ? { taste } : {}) }));
      const swaps = cands.filter((u) => costs[i].has(u) && !now().slots.some((z) => z.mon.uid === u));
      return [...swaps.map((u) => ({ i, s: whole(u), cost: costOf(i, u) - costOf(i, s.mon.uid) })), ...[...less].map((z) => ({ i, s: z }))];
    }).map((m) => { const slots = put(now().slots, m.i, m.s); return { ...m, slots, key: `${key(now().slots[m.i])}>${key(m.s)}`, save: now().toll - tryToll(slots) }; }).filter((m) => m.save > 0 && tryFits(f, m.slots));
    // Whether a team holds the goal: given up as soon as it plainly does not
    const holds = async (slots) => {
      for (let n = 10; ; n += 10) {
        const r = await play(slots, n, TRY_AT), odds = tryOdds(r);
        if (n - r.wins > (1 - goal) * TRY_HOLD || odds + 0.65 / Math.sqrt(n) < goal) return null;
        if (n >= TRY_HOLD) return odds >= Math.min(1, goal + TRY_SPARE) ? r : null;
      }
    };
    // The edge the goal takes, in spreads, less a little, as what a step costs is not known well
    const dead = new Set(), seen = new Map(), least = () => Math.log(goal / (1 - goal)) / 1.7 - 0.3;
    for (let on = true; on && btClock() - t0 < TRY_PLAN_MS;) {
      const list = steps().filter((m) => !dead.has(m.key)), at = now().r, was = list.length ? (await play(now().slots, TRY_STEP)).edge : 0;
      for (const m of list) {
        if (m.cost == null && !seen.has(m.key)) seen.set(m.key, was - (await play(m.slots, TRY_STEP)).edge);
        m.cost ??= seen.get(m.key);
        m.worth = m.save / (Math.max(0, m.cost) + 0.02);
      }
      on = false;
      for (const m of list.filter((z) => at.edge - z.cost > least() * Math.max(0.02, at.off)).sort((a, b) => b.worth - a.worth).slice(0, TRY_STAND)) {
        const r = await holds(m.slots);
        F.tries = (F.tries || 0) + 1;
        if (r) { path.push({ slots: m.slots, r, toll: now().toll - m.save }); saw(Math.max(most, tryOdds(r))); told(); on = true; break; }
        dead.add(m.key);
      }
    }
    let end = null;
    for (const { slots } of path.reverse()) {
      const r = await play(slots, BT_FINAL, 1000);
      if (!end || r.wins > end.r.wins) end = { slots, r };
      if (r.wins >= goal * r.n) break;
    }
    return { slots: tryCopy(end.slots), r: end.r, goal, most: Math.max(most, end.r.wins / end.r.n) };
  }

  // The box rated for the fight, once a place is to be filled: yours, and each one you have yet to get, at full level.
  // Nothing is played for it, so it waits for no other search.
  async function tryRate(x) {
    const f = tryFight(x.key);
    if (!f || x.pool || x.rating) return;
    x.rating = true;
    try {
      const foes = btFoes(f), rated = async (box) => (await btRated(f, foes, {}, box)).map((p) => p.mon);
      const have = new Set([...NS.Game.allMons(), ...btAwayMons()].map((m) => m?.id));
      const neu = (NS.POKEDEX || []).filter((d) => Number.isInteger(d?.id) && d.stats && !have.has(d.id)).map((d) => ({ ...btHypo(d.id, ADV().chapter), level: NS.CONFIG.MAX_LEVEL }));
      x.pool = { own: await rated(null), neu: await rated(neu) };
    } catch (e) { fault(`training ${x.key}`, e); x.pool = { own: [], neu: [] }; }
    render(true);
  }
  // In the order chosen, each as the game's boxes have it; those yet to get, never caught, by their number for the latest
  function tryOrder(list, neu = false) {
    const G = NS.Game, num = (m) => G.DEX[m.id]?.num ?? m.id, sum = new Map(), sumOf = (m) => sum.get(m) ?? sum.set(m, G.statTotal(m)).get(m);
    const rank = (a, b) => (b.rank || 0) - (a.rank || 0), level = (a, b) => b.level - a.level, dex = (a, b) => num(a) - num(b) || a.id - b.id;
    const by = {
      rank: [rank, level, dex], stats: [(a, b) => sumOf(b) - sumOf(a), level, rank, dex], level: [level, rank, dex], dex: [dex, level, rank], recent: [(a, b) => b.caughtAt - a.caughtAt],
    }[neu && trySort === 'recent' ? 'dex' : trySort];
    return by ? list.sort((a, b) => by.reduce((d, of) => d || of(a, b), 0)) : list;
  }
  // The box as asked for, for the place picked: those the fight lets in beside the rest of the team, yours first. Those
  // you have yet to get come after them in a search, or on their own when asked for.
  function tryList(f, x) {
    const b = x.box, key = JSON.stringify([x.sel, { ...b, page: 0 }, trySort, trySig(x.slots)]);
    if (x.list?.key === key) return x.list.items;
    const q = b.q.trim(), hits = q && new Set(searchHits(q, formsByBase(), Infinity)), rest = x.slots.filter((_, i) => i !== x.sel).map(tryMon), out = new Set([...rest.map((m) => m.uid), x.slots[x.sel]?.mon.uid]);
    const asked = (m) => !out.has(m.uid) && (!q || hits.has(m.id)) && (!b.type || !!NS.Game.DEX[m.id]?.types.includes(b.type)) && btFits(f, [...rest.map((o) => o.uid), m.uid], [...rest, m]);
    const own = b.neu ? [] : x.pool.own.filter((m) => (!b.shiny || m.shiny) && (!b.fav || m.fav) && asked(m));
    const neu = b.neu || (q && !b.shiny && !b.fav) ? x.pool.neu.filter(asked) : [];
    x.list = { key, items: [...tryOrder(own).map((m) => ({ m, neu: false })), ...tryOrder(neu, true).map((m) => ({ m, neu: true }))] };
    return x.list.items;
  }
  // The place picked shows the box to fill it from, from its first page, or what can be changed on its Pokémon
  function tryPick(x, on) {
    x.pick = on;
    Object.assign(x.box, { q: '', page: 0 });
    if (on) tryRate(x);
  }

  // A press in the editor (what, with its value v); a team changed is played as it now is
  function tryDo(what, v) {
    const x = btTry, s = x?.slots[x.sel], before = x && trySig(x.slots);
    if (!x) return;
    // A change that leaves the Pokémon as it was is none; one that makes it another of the team over again is not taken
    const set = (k, val, same) => {
      const f = tryFight(x.key) || {}, fit = tryFits(f, x.slots), was = { ...s.ed };
      if (same) delete s.ed[k]; else s.ed[k] = val;
      if (fit && !tryFits(f, x.slots)) s.ed = was;
    };
    const find = () => { x.find = x.slots.length ? { sig: trySig(x.slots), on: true, done: 0, total: 0, list: null } : null; };
    if (what === 'slot') { x.sel = Math.min(+v, x.slots.length); tryPick(x, x.sel === x.slots.length); }
    else if (what === 'pick') tryPick(x, true);
    else if (what === 'back') { x.sel = Math.max(0, Math.min(x.sel, x.slots.length - 1)); tryPick(x, !x.slots.length); }
    else if (what === 'take') {
      const it = x.list?.items.find((z) => z.m.uid === v), size = btSize(tryFight(x.key) || {});
      if (it) {
        x.slots[x.sel] = trySlot(it.m, s && (s.old || (x.from.some((z) => z.mon.uid === s.mon.uid) ? s.mon : null)));
        // While empty places are filled the box stays on its page, for the next one
        if (!s && x.slots.length < size) { x.sel = x.slots.length; x.box.q = ''; } else tryPick(x, false);
      }
    } else if (what === 'box') { x.box = { ...x.box, ...(v === 'neu' ? { shiny: false, fav: false } : { neu: false }), [v]: !x.box[v], page: 0 }; }
    else if (what === 'page') x.box.page += +v;
    else if (what === 'clear') { x.slots = []; x.sel = 0; tryPick(x, true); }
    else if (what === 'drop') { if (x.slots.length > 1) { x.slots.splice(x.sel, 1); x.sel = Math.min(x.sel, x.slots.length - 1); } }
    else if (what === 'undo') x.slots[x.sel] = tryWas(tryFight(x.key) || {}, x, x.sel) || s;
    else if (what === 'reset') { x.slots = tryCopy(x.from); x.sel = Math.min(x.sel, x.slots.length - 1); x.pick = false; }
    else if (what === 'rank') set('rank', +v, +v === (s.mon.rank || 0));
    else if (what === 'full') set('full', true, s.ed.full);
    else if (what === 'shiny') set('shiny', true, s.ed.shiny);
    else if (what === 'up' || what === 'dn') tryFeed(s, what, v);
    else if (what === 'find') find();
    else if (what === 'stop') { x.find = null; x.job.stop = true; }
    else if (what === 'use') { const it = v === 'plan' ? x.find?.plan : x.find?.list?.[+v]; if (it?.slots) tryPut(x, it); }
    else if (what === 'skip') {
      // × on one found leaves its species as it is, its name under the button trains it again; either way it is found
      // anew, from the team as it was before the plan, or that one trained, was tried on
      const F = x.find, tried = [F?.plan, ...(F?.list || [])].find((z) => z?.slots && trySig(z.slots) === before);
      if (tried && (tried === F.plan || tried.slots[tried.i].mon.id === +v)) tryPut(x, tried);
      if (!trySkip.delete(+v)) trySkip.add(+v);
      store.set('trySkip', [...trySkip]);
      x.job.stop = true;
      find();
    }
    x.failed = false;
    if (trySig(x.slots) !== before) {
      if (x.find?.on && x.find.sig === before) x.find = null;   // it was finding for the team as it was
      x.job.stop = true;
    }
    tryRun();
  }
  // A press on a liked stat fills it, and once full takes it away again; two at most share the raise, a third taking the
  // lesser one's place. A dislike is always one of the stats not liked: the one the guide gives when none was set. A
  // press on the disliked one takes its tastes away.
  function tryFeed(s, what, k) {
    const C = NS.CONFIG.TASTES, now = tryTasteOf(tryMon(s)), rec = tasteRecOf(tryMon(s).id)?.dn;
    let up = now.up.map(([z]) => z), dn = now.dn;
    if (what === 'dn') {
      if (dn === k) { if (s.mon.taste?.h) s.ed.taste = null; else delete s.ed.taste; return; }
      dn = k; up = up.filter((z) => z !== k);
    } else {
      const full = now.up.reduce((n, [, e]) => n + e, 0) >= C.CAP - 1e-6;
      up = !up.includes(k) ? [...up.slice(0, C.RAISED - 1), k] : full ? up.filter((z) => z !== k) : up;
      if (!dn || up.includes(dn)) dn = [rec, 'spa', 'atk', 'def', 'spd', 'spe'].find((z) => z && !up.includes(z));
    }
    if (tryFed(s.mon, { up, dn })) delete s.ed.taste; else s.ed.taste = { up, dn };
  }
  // The box asked for another way (a search, q, a type, or the order, sort), from its first page
  function tryAsk(k, v) {
    if (!btTry) return;
    if (k === 'sort') store.set('trySort', (trySort = oneOf(v, TRY_SORTS, 'here'))); else btTry.box[k] = v;
    btTry.box.page = 0;
    render(true);
  }
