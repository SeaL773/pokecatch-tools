  // ---------- Training tried out on a fight ----------
  // A fight worked out can be played with its team changed: another Pokémon in a place (one of yours, or one you have
  // yet to get, at full level), a higher rank, tastes fed to the full, full level, shiny. All of it is on copies: the
  // save never changes, and nothing of it is kept once the page goes. The team it starts from (the best worked out) and
  // the one changed play the same runs at the time the fight was worked out for, those its card's chance comes from (nf:
  // BT_CORE_FINAL on the core, BT_FINAL without it), so what differs is the change; without the core a first answer
  // comes after TRY_PARTS of them. A rank up counts as levelled back to full, which the game asks of it anyway to count
  // for anything.
  // Find what to train looks through the whole box: with the team as it stands short of TRY_GOAL of its runs, for the
  // team that gets there with the least training (tryPlan); from there on, for the one Pokémon whose training does the
  // most for the team, in the place it is best put in, listed with what each takes (tryFind). One you would rather not
  // train can be left as it is (trySkip), and all of it held to the gems and the Pokéblocks you have (tryHave).
  const TRY_KINDS = ['zone', 'elite', 'mraid', 'mch', 'league', 'roam', 'wbz'];
  const TRY_PARTS = [10, 30, BT_FINAL], TRY_SHOW = 6, TRY_ROOM = 0.03, TRY_GOAL = 0.8;
  // Those to train race (tryFind): the runs of each in each place, then how many go on after how many of the runs shown;
  // without the core on few, and only the team's and the TRY_POOL the fight rates highest by each of its measures
  const TRY_RACE = { core: [16, [[24, 100], [12, BT_CORE_FINAL]]], port: [4, [[12, 30], [8, BT_FINAL]]] }, TRY_POOL = 14;
  // The box a place is filled from, a page of it at a time: the strongest in the fight first (here), or one of the orders
  // the game's boxes have; the order chosen is kept in the browser
  const TRY_PAGE = 24, TRY_SORTS = ['here', 'rank', 'stats', 'level', 'dex', 'recent'];
  let trySort = oneOf(store.get('trySort', 'here'), TRY_SORTS, 'here');
  // The species left as they are by what Find what to train finds, for any fight (a Primal's gems can be too hard to
  // get), by id, kept in the browser; they still go in a team as they are
  const trySkip = new Set(idList(store.get('trySkip', [])));
  // Whether it finds only training the gems and Pokéblocks you hold are enough for, kept in the browser
  let tryHave = store.get('tryHave', false) === true;
  // The one open, or null: its fight (key) and its result (of), the time it plays at (clock), the copy of the save it
  // plays on (base) and what the box came to then (stock: tryStock), its job, the team it started from and the one
  // changed (from, slots: each the Pokémon as it was, mon, and what is changed on it, ed), the place picked (sel) and
  // whether its Pokémon is being chosen (pick), out of the box rated for the fight (pool: yours, own, and those you have
  // yet to get, neu, the strongest first) as it is asked for (box: a search, q, the shiny, favourite or missing ones
  // only, a type, and the page), the results by team (res), on how many runs (nf), what plays them (player), what Find
  // what to train found (find) and the least training found for the fight (plans: by what it was held to and the team at
  // hand, kept as each takes a while)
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

  // The box and what there is to train it with, as a plan goes by them: who is in it, how far each is trained, the gems
  // and the Pokéblocks
  function tryStock() {
    const G = NS.Game, S = G.S;
    return JSON.stringify([btOwn(S).map((m) => [m.uid, m.id, m.level, m.rank || 0, +!!m.shiny, m.taste, m.ban]), S.under?.gems, ['mystery-candy', ...Object.values(NS.TASTES?.ITEM || {})].map((id) => G.itemCount?.(id) || 0)]);
  }
  // An editor on a fight's result: its best team, on the save as it is now
  function tryStart(key, of) {
    const from = of.best.uids.map(btMon).filter(Boolean).map((m) => trySlot(m));
    return {
      key, of, clock: of.clock, base: JSON.parse(JSON.stringify(NS.Game.S)), stock: tryStock(), job: { key: `try ${key}`, runs: 0, stop: false },
      from, slots: tryCopy(from), sel: 0, pick: false, box: { q: '', shiny: false, fav: false, neu: false, type: '', page: 0 }, pool: null,
      res: new Map(), nf: BT_FINAL, player: null, kept: {}, find: null, plans: new Map(),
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
  // The one open once its fight is worked out again: it starts from the new best team
  function trySync() {
    const x = btTry, of = x && btRes[x.key];
    if (of?.best?.uids?.some(btMon) && of !== x.of) tryAnew(x, of);
  }
  // One caught, trained or fed since it was opened counts too, once its box is shown or searched through. What was found
  // stays, with what is left to train of it, for as long as each of it is still there; a search under way starts over
  function tryRenew() {
    const x = btTry, F = x?.find;
    if (!x || x.stock === tryStock() || !x.of.best.uids.some(btMon)) return;
    const found = [F?.plan, ...(F?.list || [])].filter((z) => z?.slots), same = F?.sig === trySig(x.slots);
    tryAnew(x, x.of);
    if (!F || !found.every((z) => z.slots.every((s) => s.mon.lent || btMon(s.mon.uid)))) return;
    for (const z of found) z.slots = z.slots.map(tryNow);
    for (const k of ['team', 'was']) if (F[k]) F[k] = F[k].map(tryNow);
    const sig = same || F.on ? trySig(btTry.slots) : F.sig;
    btTry.find = F.on ? { sig, on: true, list: null } : Object.assign(F, { sig });
  }
  // A place as the box has its Pokémon by now, with what is changed on it but for what it has since
  function tryNow({ mon, ed, old }) {
    const s = trySlot(btMon(mon.uid) || mon, old && (btMon(old.uid) || old)), m = s.mon, e = s.ed = { ...ed };
    // A rank to raise it to reached, the level it went back to is still to make up
    if (e.rank > (mon.rank || 0) && e.rank <= (m.rank || 0)) { delete e.rank; e.full = true; }
    if (m.level >= NS.CONFIG.MAX_LEVEL) delete e.full;
    if (m.shiny) delete e.shiny;
    if ('taste' in e && (e.taste ? tryFed(m, e.taste) : !m.taste?.h)) delete e.taste;
    return s;
  }
  // Started over from a result (of), at the place picked, with what was changed kept, on the Pokémon as they are by then
  function tryAnew(x, of) {
    const y = btTry = tryStart(x.key, of);
    x.job.stop = true;
    if (trySig(x.slots) !== trySig(x.from)) y.slots = x.slots.map(tryNow);
    Object.assign(y, { sel: Math.max(0, Math.min(x.sel, y.slots.length - (x.pick ? 0 : 1))), pick: x.pick, box: x.box });
    if (y.pick) tryRate(y);
  }

  // What plays the editor's teams (btPlayer), for as long as it is open. There a Pokémon goes by what is changed on it
  // (its name: trySig), so one of yours trained two ways is two
  const tryPlayer = (f, x) => (x.player ||= btPlayer(f, x.job, x.base, new Map(), x.clock, x.kept));
  const tryNames = (x, slots) => slots.map((s) => { const k = trySig([s]), { mons } = x.player; if (!mons.has(k)) mons.set(k, tryMon(s)); return k; });
  // Teams of the editor on n runs from one on: the runs won and which, the steps each took, won or lost (btTrialRun),
  // those of a won one on average, how far they got (far: the share of the foes' health and the steps to them), how
  // a search weighs each run (as: a loss counts half of how far it got), and by how much they end, on average (edge: the
  // share of its health the team has left, or, lost, of the way it had left to go, below none) and spread about that
  // (off). It fails where the core goes off meanwhile, as what is asked of it would take the port a hundred times as long
  async function tryPlays(f, x, teams, from, n) {
    const { play } = tryPlayer(f, x), core = !!play.core(), got = await play.many(teams.map((slots) => tryNames(x, slots)), btSeq(from, n)), mean = (list) => list.reduce((s, v) => s + v, 0) / n;
    if (core && !play.core()) throw new Error('core off');
    return got.map((rs) => {
      const won = rs.map((r) => +r.win), took = rs.map((r) => r.steps), as = rs.map((r) => (r.win ? 1 : r.prog / 2)), by = rs.map((r) => (r.win ? r.left : r.prog - 1)), edge = mean(by);
      return { n, won, took, as, wins: won.filter(Boolean).length, steps: btWonSteps(rs), all: mean(took), far: mean(rs.map((r) => r.prog)), s: mean(as), edge, off: Math.sqrt(mean(by.map((v) => (v - edge) ** 2))) };
    });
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

  // What the editor plays next: the team it started from, the one changed, what each of that one does in its runs (who),
  // then what Find what to train asks for
  function tryNext(x) {
    const team = [x.from, x.slots].find((s) => s.length && !(x.res.get(trySig(s))?.n >= x.nf));
    return team ? { team } : x.slots.length && x.res.get(trySig(x.slots)).who === undefined ? { who: true } : x.find?.on ? { find: true } : null;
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
        const { play } = tryPlayer(f, x), core = !!play.core(), nf = core ? BT_CORE_FINAL : BT_FINAL;
        if (nf !== x.nf) { x.nf = nf; x.res.clear(); continue; }
        try {
          if (next.team) {
            const sig = trySig(next.team), at = x.res.get(sig)?.n || 0;
            x.res.set(sig, (await tryPlays(f, x, [next.team], 1000, core ? nf : TRY_PARTS.find((n) => n > at)))[0]);
          } else if (next.who) x.res.get(trySig(x.slots)).who = play.tally(tryNames(x, x.slots), 1000, nf);
          else await tryFind(f, x);
        } catch (e) { if (job.stop || !core || play.core()) throw e; }   // the core went off: once more, without it
        render();
      }
    } catch (e) { if (!job.stop) { fault(`training ${x.key}`, e); x.failed = true; } }
    finally { clearInterval(beat); x.kept.runs?.clear(); if (btJob === job) btJob = null; render(true); }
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
  // The ways to train each of yours the fight lets in, those out on an expedition too, by uid: as places of the editor,
  // the least first, from nothing done up to the level and the rank as far as the fight counts them (tryTops), each
  // without and with the taste the guide gives it. Only as they are: those left so (trySkip), one a friend lends the
  // team, and a shiny Arceus whose type is still to be chosen (wbt, since v0.6.40): the game ranks it up only after that,
  // with gems of that type. With tryHave, those what you hold is enough for
  function tryWays(f, x) {
    const { top, ranks } = tryTops(f), own = btOwn(x.base), grown = btTrain(own, NS.CONFIG.MAX_LEVEL, [], JSON.parse(JSON.stringify(x.base))), ways = new Map();
    own.forEach((m, i) => {
      const { mon } = trySlot(m), skip = trySkip.has(mon.id) || !!mon.wbt, eds = [{}];
      if (!skip && mon.level < top) eds.push({ full: true });
      for (let r = (mon.rank || 0) + 1; !skip && r <= ranks; r++) eds.push({ rank: r });
      const rec = !skip && tryTastes() && tasteRecOf((eds.length > 1 ? grown[i] : mon).id), taste = rec && { up: [rec.up], dn: rec.dn }, feed = taste && !tryFed(mon, taste), fed = feed && tryCosts({ mon, ed: { taste } }).taste;
      const list = eds.flatMap((ed) => (feed ? [ed, { ...ed, taste }] : [ed])).map((ed) => { const s = { mon, ed, grown: grown[i] }; s.cost = tryCosts(s, fed); return s; });
      const some = list.filter((s) => btCan(f, tryMon(s)) && (!tryHave || tryHas([s])));
      if (some.length) ways.set(mon.uid, some);
    });
    for (const { mon } of x.from) if (mon.lent) ways.set(mon.uid, [trySlot(mon)]);
    return ways;
  }
  // What of the box to train. The team as it stands short of the goal: the least training that gets there (tryPlan).
  // Else the one Pokémon whose training does the most for it: each with training left, trained as far as it can be, is
  // tried in each place that the fight lets it in at, one of the team in its own. They race (TRY_RACE), each by its best
  // place, and the TRY_SHOW best of those that clearly do better (tryClear) are listed, the best first.
  async function tryFind(f, x) {
    const F = x.find, now = tryCopy(x.slots), ref = F.ref = x.res.get(F.sig);
    // A fight fought once, won every time as it is, asks for no training
    if (!tryAgain(f) && ref.wins === ref.n) { Object.assign(F, { list: [], sure: true, on: false }); return; }
    // Short of the goal, the box is looked through, from the team at hand too; the team that comes to, and one of yours
    // that wins as much as it (out of what you hold, with tryHave), go on to what else helps them
    const team = (slots) => slots.map((s) => trySig([s])).sort().join(), mine = team(now), yours = now.every((s) => s.mon.lent || btMon(s.mon.uid)) && (!tryHave || tryHas(now));
    if (ref.wins < TRY_GOAL * ref.n && !(yours && [...x.plans.values()].some((p) => p.slots && team(p.slots) === mine))) {
      const skips = [...trySkip].sort().join(), key = `${+tryHave} ${skips} ${mine}`;
      if (!x.plans.has(key)) x.plans.set(key, { ...(await tryPlan(f, x, now)), but: !!skips, have: tryHave });
      const plan = x.plans.get(key);
      if (plan.never || plan.r.wins > ref.wins || !yours) {
        if (plan.slots) x.res.set(trySig(plan.slots), plan.r);
        Object.assign(F, { plan, list: [], on: false });
        return;
      }
    }
    const core = !!tryPlayer(f, x).play.core(), [one, cuts] = TRY_RACE[core ? 'core' : 'port'], ways = tryWays(f, x), full = (u) => ways.get(u)?.at(-1), left = (u) => Object.keys(full(u)?.ed || {}).length;
    const rated = async () => { const pool = (await btPool(f, btFoes(f), x.job, [...ways.values()].map((list) => tryMon(list.at(-1))), { get: (u) => tryToll([full(u)]) })).filter((p) => left(p.mon.uid)); return btCands(pool, TRY_POOL, btStats(pool, f)); };
    const cands = core ? [...ways.keys()].filter(left) : [...new Set([...now.map((s) => s.mon.uid).filter(left), ...(await rated())])], tries = [], held = tryHave && tryHas(now);
    for (const u of cands) {
      const at = now.findIndex((z) => z.mon.uid === u);
      for (const i of at < 0 ? btSeq(0, Math.min(now.length + 1, btSize(f))) : [at]) {
        // With tryHave, as far as what the rest of the team takes leaves enough for
        for (const way of ways.get(u).filter((s) => Object.keys(s.ed).length).reverse()) {
          const s = at < 0 ? way : { ...way, ed: { ...now[at].ed, ...way.ed }, cost: null }, slots = Object.assign([...now], { [i]: s });
          if (held && !tryHas(slots)) continue;
          if (trySig(slots) !== F.sig && tryFits(f, slots)) tries.push({ u, i, slots });
          break;
        }
      }
    }
    // Weighed by the edge, over the time a run takes in a fight won again and again
    const guess = (r) => (tryAgain(f) ? tryOdds(r) / r.all : r.edge), best = new Map();
    const weigh = async (list, from, n) => { for (const [k, r] of (await tryPlays(f, x, list.map((it) => it.slots), from, n)).entries()) Object.assign(list[k], { r, few: guess(r) }); return list.sort((a, b) => b.few - a.few); };
    Object.assign(x.job, { runs: 0, total: tries.length * one + cuts.reduce((sum, [keep, n]) => sum + Math.min(keep, cands.length) * n, 0) });
    F.step = 'one';
    for (const it of await weigh(tries, 0, one)) if (!best.has(it.u)) best.set(it.u, it);
    let some = [...best.values()];
    for (const [keep, n] of cuts) some = await weigh(some.slice(0, keep), 1000, n);
    Object.assign(F, { team: now, list: some.filter((it) => tryClear(f, it.r, ref)).sort((a, b) => tryWorth(f, b.r) - tryWorth(f, a.r)).slice(0, TRY_SHOW), on: false });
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

  // What a gem (its key) can be fused from: some (by) of the tier below (low), as the Underground lets it
  // (Underground.fuseTo, fuseCost); null where it does not
  const tryLows = new Map();
  function tryLow(k) {
    if (!tryLows.has(k)) {
      const U = NS.Underground, [type, tier] = String(k).split(':'), low = `${type}:${tier - 1}`;
      tryLows.set(k, tier > 0 && U.fuseTo?.(low) === k ? { low, by: U.fuseCost(low) } : null);
    }
    return tryLows.get(k);
  }
  // How many of a gem some (gems, by key) can be fused into; and taking some of it out of them, fused once it runs out
  const tryFuse = (gems, k) => { const z = tryLow(k); return z ? Math.floor(((gems[z.low] || 0) + tryFuse(gems, z.low)) / z.by) : 0; };
  function tryTake(gems, k, n) {
    const held = Math.min(n, gems[k] || 0);
    if (held) gems[k] -= held;
    if (n > held) { const { low, by } = tryLow(k); tryTake(gems, low, (n - held) * by); }
  }
  // What a change of one of your Pokémon takes: the Rainbow Pokéblocks until it dislikes the stat wanted (its own draws,
  // set ahead: tasteDraws; null when none looked at does), then the ones of the liked taste until it is full (the game's
  // own feeding, NS.TASTES.feed, on a copy; not told for two liked, which share it as they are fed), or what that is known
  // to come to (fed); the gems of the ranks up, of its types and rarity (Underground.rankKeys), with those you hold and how
  // many of the rest these can be fused into; and the level it has to be at. Nothing of one not yours to train: one you
  // have yet to get, or a friend's
  function tryCosts(s, fed = null) {
    const TS = NS.TASTES, e = s.ed, m = s.mon, out = { rank: null, taste: null, full: false };
    if (m.lent || !btMon(m.uid)) return out;
    const from = m.rank || 0;
    out.full = !!e.full && !(e.rank > from);
    if (e.rank > from) {
      const keys = NS.Underground.rankKeys(tryMon(s).id), gems = NS.Game.S.under?.gems || {}, sum = (of) => keys.reduce((n, k) => n + of(k), 0);
      let need = 0;
      for (let r = from + 1; r <= e.rank; r++) need += r;
      const have = sum((k) => gems[k] || 0);
      out.rank = { keys, need, have, fuse: Math.max(0, Math.min(need - have, sum((k) => tryFuse(gems, k)))) };
    }
    if (e.taste?.up.length && fed) out.taste = fed;
    else if (e.taste?.up.length) {
      let t = m.taste || null, rainbow = 0, n = 0;
      if (t?.h !== e.taste.dn) {
        const draws = tasteDraws(m, TASTE_LOOK), i = draws.findIndex((d) => d.dn === e.taste.dn);
        rainbow = i < 0 ? null : i + 1;
        t = i < 0 ? null : { h: draws[i].dn, up: { [draws[i].up]: TS.finv(NS.CONFIG.TASTES.LIKE0) }, sw: {}, n: 0 };
      }
      if (t && e.taste.up.length === 1) for (let r; n < TASTE_LOOK && (r = TS.feed(t, e.taste.up[0])).t; n++) t = r.t;
      out.taste = { rainbow, k: e.taste.up.length === 1 ? e.taste.up[0] : null, fed: n };
    }
    return out;
  }
  // The training of a team against what you hold. toll: what it comes to, as one number to weigh teams by: the gems at
  // the game's own price by their rarity (a legend's ten times a common one's), those you hold at a third of it, the
  // Pokéblocks at the Battle Tower's, and TRY_LEVEL for each climb to full level, which every rank up starts over (a part
  // of it by how much of the experience is still to come, reckoned by the cube of the level). gems, blocks: how many you
  // are short of. All of the team's gems come out of the same stock: first those of the ones of one type, who have no
  // choice; of two, first the type fewest of the rest want, then the one held most; those held, then those fused.
  const TRY_LEVEL = 1000;
  function tryBill(slots) {
    const C = NS.CONFIG, G = NS.Game, gems = { ...G.S.under?.gems }, blocks = {}, out = { toll: 0, gems: 0, blocks: 0 };
    const shop = (id) => +(C.TOWER?.SHOP || []).find((e) => e.id === id)?.price || 100, price = (k) => +C.UNDERGROUND.GEM_PRICE?.[+String(k).split(':')[1]] || 100;
    for (const s of slots) s.cost ||= tryCosts(s);
    const list = [...slots].sort((a, b) => (a.cost.rank?.keys.length || 0) - (b.cost.rank?.keys.length || 0));
    for (const [i, { mon, ed, cost: { rank, taste, full } }] of list.entries()) {
      if (rank) {
        const later = (k) => list.reduce((n, z, j) => n + (j > i && z.cost.rank?.keys.includes(k) ? 1 : 0), 0);
        const by = (of) => (rank.keys.length > 1 ? [...rank.keys].sort((a, b) => later(a) - later(b) || of(b) - of(a)) : rank.keys);
        let lack = rank.need;
        for (const k of by((k) => gems[k] || 0)) { const n = Math.min(lack, gems[k] || 0); if (n) { lack -= n; gems[k] -= n; out.toll += (n * price(k)) / 3; } }
        for (const k of lack ? by((k) => tryFuse(gems, k)) : []) { const n = Math.min(lack, tryFuse(gems, k)), z = tryLow(k); if (n) { lack -= n; tryTake(gems, k, n); out.toll += (n * z.by * price(z.low)) / 3; } }
        out.gems += lack;
        out.toll += lack * price(rank.keys[0]) + TRY_LEVEL * (ed.rank - (mon.rank || 0));
      } else if (full) out.toll += TRY_LEVEL * (1 - (mon.level / C.MAX_LEVEL) ** 3);
      if (taste) for (const [id, n] of [['mystery-candy', taste.rainbow ?? 5], [NS.TASTES.ITEM[taste.k], taste.fed]]) if (n) { out.toll += n * shop(id); blocks[id] = (blocks[id] || 0) + n; }
    }
    for (const id in blocks) out.blocks += Math.max(0, blocks[id] - (G.itemCount(id) || 0));
    return out;
  }
  const tryToll = (slots) => tryBill(slots).toll, tryHas = (slots) => { const { gems, blocks } = tryBill(slots); return !gems && !blocks; };
  // A team's chance by the runs played, steadier on few of them than the wins alone: half of it those, half what their
  // edge and its spread make it, taken for a bell curve
  const tryOdds = (r) => (r.wins / r.n + 1 / (1 + Math.exp((-1.7 * r.edge) / Math.max(0.02, r.off)))) / 2;

  // The least training that wins a fight TRY_GOAL of the time, out of all of yours, those out on an expedition too: the
  // team (slots) with its result on the runs shown (r), and what the strongest wins (most). First that one, each trained
  // as far as it can be (tryWays): the box tried whole (btHunt), from the best team and the one at hand (now) too, or
  // without the core as a best team is searched for then (btSearch), which knows no stock all of a team shares: held to
  // what you hold, those the fight rates highest are tried as the box is. The legend of a zone grows with the ranks of
  // the team (its lift, in btArena), so all of the training can lose there where less of it wins: short of the goal,
  // every way to train is tried. One that wins less than the goal lowers it to just below what it wins (TRY_NEAR); where
  // it wins less than TRY_LEAST, no training helps (never, with how far it gets). Then its training is cut down for as
  // long as the chance holds (btThrift), what it takes weighed by its toll (tryBill). Without the core that goes on few
  // runs, asks TRY_SPARE more of them, and keeps to those the fight rates highest; and as one may hold on so few by luck,
  // the way is gone back up on the runs shown, none of which it was picked by, to the first team that holds there, or
  // else the one winning the most.
  const TRY_NEAR = 0.05, TRY_LEAST = 0.01, TRY_SPARE = 0.03, TRY_PLAN_CAP = 15000, TRY_PLAN_MS = 60000;
  async function tryPlan(f, x, now) {
    const F = x.find, job = x.job, { mons, play } = tryPlayer(f, x), core = play.core(), t0 = btClock(), late = (ms) => () => btClock() - t0 > ms, asIs = x.res.get(trySig(x.from));
    if (asIs.wins >= TRY_GOAL * asIs.n) return { slots: tryCopy(x.from), r: asIs, goal: TRY_GOAL };
    F.step = 'most';
    Object.assign(job, { runs: 0, total: 0 });
    // Each way is a unit (btField), those of one Pokémon together (kin), the fullest the last of them (full)
    const ways = tryWays(f, x), units = [...ways.values()].flat(), names = tryNames(x, units), kin = [], of = new Map();
    for (const [uid, list] of ways) { const own = list.map((_, i) => kin.length + i); of.set(uid, own); kin.push(...own.map(() => own)); }
    const full = [...of.values()].map((own) => own.at(-1)), team = (t) => t.map((u) => units[u]), size = Math.min(btSize(f), full.length);
    if (!size) return { never: true, far: 0 };
    // Two that may not go together, told by what they are, as the rules go by nothing else
    const like = units.map((s) => { const m = tryMon(s); return `${m.id} ${+!!m.shiny} ${+!!m.lent}`; }), kinds = [...new Set(like)], sort = like.map((k) => kinds.indexOf(k)), pairs = new Map();
    const legal = (a, b) => {
      if (kin[a] === kin[b]) return false;
      const k = Math.min(sort[a], sort[b]) * kinds.length + Math.max(sort[a], sort[b]), two = () => { const [m, o] = [a, b].map((u) => mons.get(names[u])); return btFits(f, [m.uid, o.uid], [m, o]); };
      return pairs.get(k) ?? pairs.set(k, two()).get(k);
    };
    const fields = [], field = (k) => (fields[k] ||= btField({
      nodes: core?.course.nodes || 1, legal, room: tryHave ? (t) => tryHas(team(t)) : null, less: (t) => tryToll(team(t)),
      play: async (teams, from, n) => { const got = await play.many(teams.map((t) => t.map((u) => names[u])), btSeq(BT_HUNT_AT * (k + 1) + from, n)); if (core && !play.core()) throw new Error('core off'); return got; },
    })), { at, more, takes } = field(0);
    // The most of its own ways a team takes one in with, where all of it is held to what you hold
    const fill = (uids) => uids.reduce((t, uid) => { const u = [...(of.get(uid) || [])].reverse().find((v) => takes(t, -1, v)); return u == null ? t : [...t, u]; }, []);
    const from = x.from.map((s) => s.mon.uid), toll = (u) => at([u]).less, foes = btFoes(f);
    // The team at hand, where each of it is one of the ways
    const hand = now.map((s) => { const sig = trySig([s]); return (of.get(s.mon.uid) || []).find((u) => names[u] === sig); }), begin = [fill(from), fill(now.map((s) => s.mon.uid)), hand.includes(undefined) ? [] : hand];
    const hunt = async (tried, starts = begin, held = tryHave) => {
      const value = [], stat = [], legend = [], stats = core ? null : btStats(tried.map((u) => ({ mon: { ...mons.get(names[u]), uid: u } })), f);
      for (const u of tried) {
        const m = mons.get(names[u]), b = core?.box[core.place(m)];
        value[u] = +btParts(btAtTier(f, m), foes).value || 0;
        stat[u] = b ? b.hp / 3 + b.atk + b.def + b.spa + b.spd + b.spe : stats.get(u);
        legend[u] = !!NS.Game.isLegend(m.id);
        if (btDue()) await btYield();
      }
      const those = new Set(tried), ways = new Map([...of.values()].map((own) => [own, own.filter((u) => those.has(u))]));
      return btHunt(field, {
        units: tried, kin: held ? (u) => ways.get(kin[u]) : null, size, starts: starts.filter((t) => t.length), legend, value, stat, tax: BT_HUNT.cost / Math.max(1, ...full.map(toll)), farmed: false, thrift: true, late: late(TRY_PLAN_CAP),
        tell: (left) => { job.total = job.runs + left; },
      });
    };
    const how = core ? BT_THRIFT : BT_THRIFT_FEW, lift = btZone(f) && !btElite(f);
    let start = null, some = btSeq(0, units.length);
    if (core) {
      start = await hunt(tryHave && !lift ? some : full);
      await more([at(start)], how.hold);
      if (lift && btOdds(at(start), how.sure) < TRY_GOAL) start = await hunt(some, [...begin, start], false);
    } else {
      const box = full.map((u) => mons.get(names[u])), cost = { get: (uid) => toll(of.get(uid).at(-1)) }, pool = await btPool(f, foes, job, box, cost), high = btCands(pool, TRY_POOL, btStats(pool, f));
      // Of each, nothing done, half of it and all of it
      const some3 = (uids) => [...new Set(uids)].filter((uid) => of.has(uid)).flatMap((uid) => { const own = of.get(uid); return [...new Set([0, own.length >> 1, own.length - 1])].map((i) => own[i]); });
      if (tryHave) start = await hunt((some = some3([...from, ...now.map((s) => s.mon.uid), ...high])));
      else {
        const { best } = await btSearch(f, job, { box, play: btPlayer(f, job, x.base, new Map(box.map((m) => [m.uid, m])), x.clock), cost, thrift: true, cap: TRY_PLAN_CAP, starts: [from] });
        if (!best) return { never: true, far: 0 };
        start = fill(best.uids);
        some = some3([...best.uids, ...from, ...high]);
      }
    }
    const x0 = at(start);
    await more([x0], how.hold);
    const most = btOdds(x0, how.sure), goal = most < TRY_GOAL ? Math.max(most * 0.9, most - TRY_NEAR) : TRY_GOAL, lost = { never: true, far: x0.far / x0.n };
    if (most < TRY_LEAST) return lost;
    const path = await btThrift(field(0), {
      units: some, kin: (u) => kin[u], start, goal: core ? goal : Math.min(1, goal + TRY_SPARE), how, late: late(TRY_PLAN_MS),
      tell: (t, odds, step) => Object.assign(F, { step: 'less', left: t.filter(toll).length, odds, tries: step }),
    });
    let end = null;
    for (const t of path.reverse()) {
      const slots = tryCopy(team(t)), [r] = await tryPlays(f, x, [slots], 1000, x.nf);
      if (!end || r.wins > end.r.wins) end = { slots, r };
      if (core || r.wins >= goal * r.n) break;
    }
    return end.r.wins ? { ...end, goal, most: Math.max(most, end.r.wins / end.r.n) } : lost;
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
    if (what === 'find' || what === 'pick' || (what === 'slot' && +v >= btTry?.slots.length)) tryRenew();
    const x = btTry, s = x?.slots[x.sel], before = x && trySig(x.slots);
    if (!x) return;
    // A change that leaves the Pokémon as it was is none; one that makes it another of the team over again is not taken
    const set = (k, val, same) => {
      const f = tryFight(x.key) || {}, fit = tryFits(f, x.slots), was = { ...s.ed };
      if (same) delete s.ed[k]; else s.ed[k] = val;
      if (fit && !tryFits(f, x.slots)) s.ed = was;
    };
    const find = () => { const y = btTry; y.find = y.slots.length ? { sig: trySig(y.slots), on: true, list: null } : null; };
    // Found anew, from the team as it was before one found, if of these, was tried on; in the box as it is by now
    const again = (of) => {
      const F = x.find, tried = [F?.plan, ...(F?.list || [])].find((z) => z?.slots && trySig(z.slots) === before);
      if (tried && of(tried)) tryPut(x, tried);
      x.job.stop = true;
      tryRenew();
      find();
    };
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
    else if (what === 'have') { store.set('tryHave', (tryHave = !tryHave)); if (x.find) again(() => true); }
    else if (what === 'skip') {
      // × on one found leaves its species as it is, its name under the button trains it again
      if (!trySkip.delete(+v)) trySkip.add(+v);
      store.set('trySkip', [...trySkip]);
      again((it) => it === x.find.plan || it.slots[it.i].mon.id === +v);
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
