  // Pokémon out on an expedition: the game fields them once collected. A search may pick them too, unless told to keep
  // to those in the box now (home, btHere), as every search is but those asked for with the switch on (btOut)
  const btAwayMons = () => { try { return NS.Game.underMons() || []; } catch { return []; } };
  const btAwaySlot = (uid) => {
    const G = NS.Game, m = G.getMon(uid);
    return m ? G.godOut?.(m) || null : (G.S.under?.slots || []).find((s) => Array.isArray(s?.mons) && s.mons.some((x) => x?.uid === uid)) || null;
  };
  const btHere = (pool, use) => (use.home ? pool.filter((p) => !p.out) : pool);
  const btMon = (uid) => NS.Game.getMon(uid) || btAwayMons().find((m) => m?.uid === uid) || null;
  // A friend's Pokémon borrowed for a fight (game v0.6.30), lent on it: in that fight's own team, one at most, until it
  // has won there. The box does not hold it: the game keeps it in S.fl.copies and finds it there by its uid (Game.getMon).
  // The search takes it as one of yours while the team holds it, and those you can still borrow are weighed after yours
  // (btFindTeam); a raid takes several, and its search weighs all your friends can lend it now (f.lend, btRaidDays)
  const btLent = (f) => f.lend || btHeld(f).map((u) => NS.Game.getMon(u)).filter((m) => m?.lent);
  // Your friends' Pokémon in the raid you are fighting. Since v0.6.422 the game uses them up once its boss is caught, no
  // longer as it starts, and until then still offers them elsewhere; one that goes leaves the raid's team, a trainer
  // coming in its place at the next try. The panel keeps them for the raid, as gone today
  const raidLent = () => {
    const S = NS.Game.S, v = S.adv?.event;
    return v?.raid && !v.fete ? (S.eventTeams?.[NS.Raids.teamKey(v.reg)] || []).filter((u) => NS.FriendLend.isCopy(u)) : [];
  };
  // Those your friends can lend you in a region now (list), as the game's team pickers there offer them (FriendLend):
  // with the League of that region and of each one's own won, and none that has won you a point of friendship, caught a
  // raid's boss or left on an expedition today, nor past what one friend lends in a day. When all they offer is shut,
  // why: that region's League ('league'), none left for today ('used') or their own regions' Leagues ('region'). gone:
  // friends' to count as gone today as well, as those in a raid are (raidLent). Asked on a copy of its records, which the
  // module sets up in the save
  function lending(reg, gone = []) {
    const G = NS.Game, FL = NS.FriendLend, S = G.S, none = { list: [], shut: null };
    if (!FL?.offers || !FL.hereLock) return none;
    try {
      return G.sandbox({ ...S, fl: JSON.parse(JSON.stringify(S.fl || {})) }, () => {
        const all = FL.offers(), away = !!FL.hereLock(reg);
        for (const u of [...gone.map((m) => m.uid), ...raidLent()]) G.S.fl.used[u] = 1;
        const list = away ? [] : all.filter((m) => !FL.lock(m)).map((m) => ({ ...m }));
        return { list, shut: list.length || !all.length ? null : away ? 'league' : all.some((m) => FL.regionOk?.(m.id)) ? 'used' : 'region' };
      }) || none;
    } catch { return none; }
  }
  const lendable = (reg, gone) => lending(reg, gone).list;
  // Those a fight can take now, not in its team yet: the game lends one to a legend's zone, an Elite tier and its ✦, a
  // Mega Raid and an Elite League. None to Arceus's: its page's team pickers borrow none, and take out one they find
  const BT_LENDS = new Set(['zone', 'elite', 'mraid', 'mch', 'league']);
  function btOffers(f) {
    if (!BT_LENDS.has(f.kind) || f.id === 493) return [];
    const held = btHeld(f);
    return lendable(f.reg).filter((m) => !held.includes(m.uid) && btCan(f, m));
  }
  // Whose a borrowed one is: their name, without the number the game puts after it
  const lentBy = (m) => String(m?.lent?.name || '').split('#')[0];
  // The box on a copy of the save (base), those out on an expedition included, a friend's borrowed for one not
  const btOwn = (base) => [...(base.mons || []), ...(base.under?.slots || []).flatMap((s) => (Array.isArray(s?.mons) ? s.mons : []))].filter((m) => m && !m.lent);
  // Those tried are back home: one Arceus left in a slot would keep every face of its colour out of the fight.
  const btHome = (base) => base.under?.slots?.length ? { ...base.under, slots: [] } : base.under;
  // The game's matchup reckoning of a Pokémon against a fight's foes (the one its Optimiser sorts by; on average for gyms
  // and leagues)
  const btParts = (m, foes) => {
    try { return foes.length === 1 ? NS.Adventure.counterParts(m, foes[0]) : { value: foes.reduce((s, x) => s + (+NS.Adventure.counterParts(m, x).value || 0), 0) / Math.max(1, foes.length) }; } catch { return {}; }
  };
  // The reckoning rates a Pokémon at its full rank, where an Elite or league fight counts a rank above its tier as the
  // tier's and a tenth of each rank past it (CONFIG.ELITE.OVER): it is handed each one as strong as it fights there, its
  // stat multiplier scaled down to that rank, so one ranked up and not yet levelled back does not hide one of its kind
  // stronger at the tier
  const btAtTier = (f, m) => {
    const C = NS.CONFIG, tier = btElite(f) ? btFightTier(f) : f.kind === 'league' ? f.tier : 0, over = tier ? NS.Game.rankOf(m) - tier : 0;
    return over > 0 ? { ...m, statMult: (m.statMult || 1) * C.UNDERGROUND.RANK_STAT ** (over * ((C.ELITE?.OVER || 0) - 1)) } : m;
  };
  // The box for this fight, expeditions included, each with that reckoning, the strongest first, of two as strong a shiny
  // one before. Of the box given (the gym planner's, trained), else of yours.
  async function btRated(f, foes, job, box = null) {
    const G = NS.Game, away = new Set(btAwayMons().map((m) => m?.uid)), uids = new Set(), out = [];
    for (const m of box || [...G.allMons(), ...btAwayMons(), ...btLent(f)]) {
      if (job.stop) throw new Error('stopped');
      if (!m || uids.has(m.uid) || !btCan(f, m)) continue;
      uids.add(m.uid);
      const p = btParts(btAtTier(f, m), foes);
      out.push({ mon: m, out: away.has(m.uid) || !!G.godOut?.(m), value: +p.value || 0, dot: +p.dot || 0, para: +p.para || 0, legend: !!G.isLegend(m.id) });
      if (btDue()) await btYield();
    }
    return out.sort((a, b) => b.value - a.value || !!b.mon.shiny - !!a.mon.shiny);
  }
  // Those a search picks from: of each kind its rules count once (kind), the strongest of each species in the box, the
  // strongest out and the one a friend lent, so neither one out nor a borrowed one ever hides yours that can fight now.
  // Where a kind is many species, as all Megas are one, or the forms of a Rotom, the matchup does not tell which of them
  // a team is best with, so all of these stay. With cost (the training each needs, for a planner), of a species'
  // Pokémon as strong, the one needing least.
  async function btPool(f, foes, job, box = null, cost = null) {
    const G = NS.Game, kind = btElite(f) || f.kind === 'league' ? G.speciesOf : G.beingOf, out = await btRated(f, foes, job, box);
    for (const p of out) p.kind = kind(p.mon);
    const keyOf = (p) => p.kind && `${p.kind}|${p.mon.id}${p.out ? '|out' : ''}${p.mon.lent ? '|lent' : ''}`, keep = new Map();
    for (const p of out) {
      const key = keyOf(p), top = key && keep.get(key);
      if (key && (!top || (cost && p.value === top.value && (cost.get(p.mon.uid) || 0) < (cost.get(top.mon.uid) || 0)))) keep.set(key, p);
    }
    return out.filter((p) => { const key = keyOf(p); return !key || keep.get(key) === p; });
  }
  // The stats of each of a pool as the game's battles reckon them in this fight, summed, by uid. The game's own
  // reckoning rates each Pokémon at its full rank and level; in a fight its stats count its rank only up to the Elite
  // tier or league tier fought (each rank above counting a tenth), its level only up to the zone's or raid's, and the
  // Shiny Pokédex bonus of its region: so the stats are asked on a copy of the save standing in that fight.
  function btStats(pool, f) {
    const G = NS.Game, S = G.S, C = NS.CONFIG, adv = { ...S.adv, zone: null, league: null, event: null, tower: null };
    if (btZone(f)) {
      const z = NS.LegendZones.get(f.id), e = btElite(f) ? btFightTier(f) : 0;
      adv.zone = { id: f.id, foe: f.foe, level: e ? C.MAX_LEVEL : z?.level, ...(e ? { elite: e } : {}), ...(f.mch ? { mch: f.mch } : {}) };
    } else if (f.kind === 'league') adv.league = { reg: f.reg, tier: f.tier };
    else if (f.kind === 'raid') adv.event = { raid: true, reg: f.reg, level: C.RAID?.LEVEL };
    const stat = new Map();
    try {
      G.sandbox({ ...S, adv }, () => {
        for (const p of pool) if (!stat.has(p.mon.uid)) { let v = 0; try { const s = G.statsOf(p.mon); v = s.hp + s.atk + s.def + s.spa + s.spd + s.spe; } catch {} stat.set(p.mon.uid, v || 0); }
      });
    } catch {}
    return stat;
  }
  // The candidates a search swaps in: the n strongest here by the game's matchup reckoning (the pool's order) and the n
  // strongest by their stats in this fight (stat, btStats), BT_KIN at most of a kind a team takes one of
  const BT_KIN = 3;
  function btCands(pool, n, stat) {
    const of = (p) => stat.get(p.mon.uid) || 0;
    const top = (list) => { const per = new Map(); return list.filter((p) => { const k = (per.get(p.kind) || 0) + 1; per.set(p.kind, k); return !p.kind || k <= BT_KIN; }).slice(0, n); };
    return [...new Set([...top(pool), ...top([...pool].sort((a, b) => of(b) - of(a)))].map((p) => p.mon.uid))];
  }
  // Two teams on the same runs (won: by run, 1 for a win, or for the Candy Factory the floor reached): a clearly does
  // better when the runs only it wins (w) are ahead of those only b wins (l) by twice what luck alone spreads them,
  // sqrt(w + l). Runs both win or both lose tell nothing.
  function btClear(a, b) {
    let w = 0, l = 0;
    a.won.forEach((x, i) => { if (x > b.won[i]) w++; else if (x < b.won[i]) l++; });
    return w > l && w - l >= 2 * Math.sqrt(w + l);
  }
  // A best team about the same as the one in place: not clearly better on the runs shown. Not one winning every run as
  // the team in place does, only faster: that is what it is offered for, and the times show it
  const btNear = (a, b) => !!a?.won && !!b?.won && !btClear(a, b) && !(a.won.every((x) => x === 1) && b.won.every((x) => x === 1) && (a.steps ?? a.turns) < (b.steps ?? b.turns) * BT_FASTER);
  // The best team of a raid, the Candy Factory or the Pokéblock boss by the game's own Optimiser, which since v0.6.42
  // plays fast fights of its own, a hundred times as many as the port can: its uids and its chance to win there (odds; a
  // run over many fights has none), or null where the game has none or it fails. make gives its search, which goes on
  // step by step (a generator): made and stepped on a copy of the save (state), the page having its turn in between.
  async function btOptimiser(state, job, make) {
    const G = NS.Game;
    try {
      const search = G.sandbox(state, make);
      for (let at = null; search; ) {
        if (job.stop) throw new Error('stopped');
        G.sandbox(state, () => { at = search.next(); });
        if (at.done) return at.value?.team?.length ? { uids: at.value.team.map((m) => m.uid), odds: at.value.odds } : null;
        if (btDue()) await btYield();
      }
    } catch (e) { if (job.stop) throw e; fault('optimiser', e); }
    return null;
  }
  // The same of a run over many fights, the Candy Factory's (candy) or the Pokéblock boss's attack (bloc)
  const btRoadBest = (state, job, pool, ground) => btOptimiser(state, job, () => NS.RoadSearch?.search({ ground: ground(NS.RoadSearch), mons: pool.map((p) => p.mon), guests: [], free: true, cap: Infinity, tier: 0, ms: BT_MS }));
  // Of some teams, the BT_KEEP doing best on the first runs played on more (from run 100 on, apart from those and from
  // the runs shown): the best there, as a search reckons it (measure plays a team on some runs, before tells whether
  // one does better than another). A team doing well on a few runs by luck seldom keeps it up on more. more, handed the
  // teams as played on the first runs, gives teams to play there too.
  async function btTop(teams, measure, before, screen, confirm, more = null) {
    const order = (a, b) => (before(a, b) ? -1 : before(b, a) ? 1 : 0), few = [];
    for (const team of teams) few.push({ team, ...(await measure(team, 0, screen)) });
    if (more) for (const team of more([...few])) few.push({ team, ...(await measure(team, 0, screen)) });
    few.sort(order).splice(BT_KEEP);
    for (const [i, x] of few.entries()) few[i] = { team: x.team, ...(await measure(x.team, 100, confirm)) };
    return few.sort(order)[0] || null;
  }
  // The best team. The one in place (filled up with the strongest that fit when short of a full one), the game's
  // Optimiser pick, the strongest by matchup and the strongest in the box alone are where it starts from. A fight the
  // core plays has the whole box tried (hunt: btHunt); the Candy Factory takes the team of the game's Optimiser
  // (btRoadBest); any other, a gym, a daily mode or one the core is off for, goes on by swaps of the strongest (climb),
  // as the Candy Factory does without that. Last, the team in place and the best are played on runs not used to pick, the
  // chances shown (BT_CORE_FINAL of them by the core, else BT_FINAL); the best must do better there to be shown: win
  // more, or as many faster, or, when neither wins any, come closer. The core's are held to the game's own steps once
  // more on the best (play.sure): apart, the search is done again without it.
  // By swaps: the starts are played on a few runs, the best of them on more (btTop); then each place of the best takes
  // each candidate (btCands), the swaps doing better on the first runs at different places are made together too, and the
  // best of those takes over when it does better on more runs. Of two doing as well, the one without a friend's Pokémon,
  // then with fewer out on an expedition, so it can go in now, then the faster (its won runs taking fewer of the game's
  // steps, BT_FASTER). Rounds of swaps start within a cap on the time from the starts
  // played, or with sure, while the best loses some runs, until none does better (BT_ROUNDS at most): so the best found
  // does not hang on how fast the device is. A fight the queue plays again and again (btFarmed) goes on to them past a
  // best winning every run, for a faster one, each round trying the best a Pokémon short too (each one, the weakest
  // first), without its weakest two, three and on, and short of a full team a Pokémon more: where a team fights all at
  // once against a foe whose health is the same however many come (a legend zone's), one far weaker than the rest can
  // cost more steps than it brings. A best winning every run, where no swap can win more, is played on more runs and
  // swapped on those it loses (below). The gym planner gives a box of its own (trained, box) to search with its own
  // player (play, holding those and more), with no team in place weighed, and a cap of its own; with the training each
  // Pokémon needs (cost, uid to amount), of two doing as well the one stronger by its stats in this fight wins (btStats:
  // at the cap, so a raised Pokémon beats a fresh catch of a higher level but weaker kind, which falls behind past this
  // gym), then the one needing less training; swaps go on while a team winning every run needs any, and its own starts
  // and candidates (yours at their levels) are tried too. The editor's planner (tryPlan) gives all of these with thrift:
  // the first team winning every run played is enough for it, as it cuts the training down itself, and of two doing as
  // well the one needing less training wins, whatever its stats. after: a search of yours already done (btFindTeam), at
  // whose time this one plays, with the team in place and moves set aside left to it; kept: the copy of the save and the
  // runs the two share, so that a team of yours alone is not played again.
  async function btSearch(f, job, use = {}) {
    const G = NS.Game, A = NS.Adventure, kept = use.kept || {}, base = use.play ? null : (kept.base ||= JSON.parse(JSON.stringify(G.S))), box = use.box || null;
    const when = btWhen(f);
    if (Number.isNaN(when)) return { shut: true, at: Date.now() };
    // Played at the time the search starts, or the fight opens, all through: an hour ending meanwhile would change the
    // weather between two teams' runs
    const clock = use.after?.clock ?? when ?? G.now(), { mons, play, score } = use.play || btPlayer(f, job, base, null, clock, kept);
    const cost = use.cost || null, costOf = (team) => (cost ? team.reduce((s, u) => s + (cost.get(u) || 0), 0) : 0);
    // With home, only those in the box now: a team to put in at once
    const pool = btHere(await btPool(f, btFoes(f), job, box, cost), use), size = Math.min(btSize(f), pool.length);
    const now = btTeamNow(f).filter((u) => mons.has(u)), held = btHeld(f).filter((u) => mons.has(u));
    if (!size) return { none: true, at: Date.now() };
    // Filled up to a full team with the strongest that fit the rules, the given ones first while they fit; with home,
    // none out on an expedition
    const away = new Set(pool.filter((p) => p.out).map((p) => p.mon.uid)), outN = (team) => team.filter((u) => away.has(u)).length;
    const fill = (start, home = false) => {
      const team = [];
      for (const u of [...start, ...pool.filter((p) => !(home && p.out)).map((p) => p.mon.uid)]) if (team.length < size && !team.includes(u) && btFits(f, [...team, u], box)) team.push(u);
      return team;
    };
    // The team the game's Optimiser would pick, out of the strongest of each kind
    let opt = [];
    const kinds = new Set(), firsts = pool.filter((p) => !p.kind || (!kinds.has(p.kind) && kinds.add(p.kind)));
    try { opt = A.counterTeam(firsts.map((p) => ({ uid: p.mon.uid, value: p.value, dot: p.dot, para: p.para, legend: p.legend })), size, btElite(f) || f.kind === 'league' ? NS.CONFIG.ELITE.LEGENDS : Infinity) || []; } catch {}
    // A team in place short of a full one is searched from filled up with the strongest that fit; as it is, it is only
    // weighed at the end
    const full = fill(now), starts = [];
    for (const t of [...(use.starts || []).map((s) => fill(s.filter((u) => mons.has(u)))), ...(full.length > now.length ? [] : [now]), full, fill(opt), fill([]), fill(now, true)]) if (t.length && !starts.some((s) => s.join() === t.join())) starts.push(t);
    const candy = f.kind === 'candy', screen = candy ? BT_CANDY_SCREEN : BT_SCREEN, confirm = candy ? BT_CANDY_CONFIRM : BT_CONFIRM, inPool = new Set(pool.map((p) => p.mon.uid));
    const stat = btStats(pool, f), statOf = (team) => team.reduce((s, u) => s + (stat.get(u) || 0), 0);
    const cands = [...new Set([...btCands(pool, candy ? BT_CANDY_CANDS : BT_CANDS, stat), ...(use.cands || []).filter((u) => inPool.has(u))])];
    const tie = (x, y) => (cost ? (use.thrift ? 0 : statOf(x.team) - statOf(y.team)) || costOf(y.team) - costOf(x.team) : 0);
    const lentN = (team) => team.filter((u) => mons.get(u)?.lent).length;
    const before = (x, y) => {
      if (x.s !== y.s) return x.s > y.s;
      const less = lentN(y.team) - lentN(x.team) || outN(y.team) - outN(x.team) || tie(x, y);
      return less ? less > 0 : x.steps < y.steps * BT_FASTER;
    };
    const enough = (x) => x.s === 1 && (use.thrift || (!outN(x.team) && !costOf(x.team) && !btFarmed(f)));
    // The runs this takes, about, for the progress shown: the starts, two rounds of swaps (one taking over, one finding
    // none better) and the final runs, each team's once; each round reckons again from its own swaps, as if one more
    // followed, and once none follows only the final runs are left
    let nf = candy ? BT_CANDY_FINAL : BT_FINAL;
    let t0 = btClock();
    const round = (k) => k * screen + Math.min(BT_KEEP, k) * confirm, late = () => btClock() - t0 >= (use.cap ?? BT_CAP);
    const finals = (team) => new Set([team ? team.join() : null, ...(now.length ? [now.join()] : []), ...(now.length && full.length > now.length ? [full.join()] : [])]).size * nf;
    const climb = async () => {
      job.total = job.runs + round(starts.length) + 2 * round(size * Math.max(1, cands.length - size) + (btFarmed(f) ? 2 * size : 0)) + finals(null);
      let best = await btTop(starts, score, before, screen, confirm);
      t0 = btClock();
      for (let r = 0; r < BT_ROUNDS && !enough(best) && ((use.sure && best.s < 1) || !late()); r++) {
        const next = [], moves = [];
        for (let i = 0; i < best.team.length; i++) for (const u of cands) {
          const team = best.team.map((x, j) => (j === i ? u : x));
          if (!best.team.includes(u) && btFits(f, team, box)) { next.push(team); moves.push([i, u]); }
        }
        // A fight the queue plays again and again: the best a Pokémon short, each one, the weakest by the game's matchup
        // reckoning first (which a tie keeps); without its weakest two, three and on, as each one alone may not be faster
        // by enough; and short of a full team a Pokémon more
        if (btFarmed(f)) {
          const worth = new Map(pool.map((p) => [p.mon.uid, +p.value || 0])), weak = [...best.team].sort((a, b) => (worth.get(a) || 0) - (worth.get(b) || 0));
          const without = (out) => best.team.filter((u) => !out.includes(u));
          if (weak.length > 1) for (const u of weak) next.push(without([u]));
          for (let k = 2; k < weak.length; k++) next.push(without(weak.slice(0, k)));
          if (best.team.length < size) for (const u of cands) if (!best.team.includes(u) && btFits(f, [...best.team, u], box)) next.push([...best.team, u]);
        }
        // The swaps (first in next) doing better than the best on the first runs made together, the best first, one a
        // place: a team far from the best gets there in fewer rounds
        const was = { team: best.team, ...(await score(best.team, 0, screen)) };
        const more = (few) => {
          const team = [...best.team], done = new Set(), out = [];
          for (const k of [...few.keys()].filter((k) => k < moves.length && before(few[k], was)).sort((a, b) => (before(few[a], few[b]) ? -1 : before(few[b], few[a]) ? 1 : 0))) {
            const [i, u] = moves[k], t = team.map((x, j) => (j === i ? u : x));
            if (done.has(i) || team.includes(u) || !btFits(f, t, box)) continue;
            team.splice(0, team.length, ...t); done.add(i);
            if (done.size > 1) out.push([...team]);
          }
          return out;
        };
        job.total = job.runs + round(next.length) * (r + 1 < BT_ROUNDS ? 2 : 1) + finals(null);
        const won = await btTop(next, score, before, screen, confirm, more);
        if (!won || !before(won, best)) break;
        best = won;
      }
      // A best winning every run played so far ties there with each swap winning them too, yet can lose others: it is
      // played on BT_PROBE runs more, the swaps are screened on the runs of all those it loses (BT_HARD at most), and of
      // the BT_KEEP winning most of those, one winning more of all the runs than the best takes over. Again with the new
      // best while it loses any, BT_ROUNDS at most, none begun past the cap. With training to weigh (cost), a team winning
      // every run goes on with the swaps above instead; a Candy Factory run is not won, only reaches a floor.
      if (best.s === 1 && !cost && !candy) {
        const all = [...btSeq(0, screen), ...btSeq(100, confirm), ...btSeq(BT_PROBE_AT, BT_PROBE)];
        const wins = async (team, seeds = all) => (await play.at(team, seeds)).map((x) => !!x.win), count = (w) => w.filter(Boolean).length;
        job.total = job.runs + BT_PROBE + finals(best.team);
        let mine = await wins(best.team);
        for (let r = 0; r < BT_ROUNDS && mine.includes(false) && !late(); r++) {
          const hard = all.filter((_, k) => !mine[k]).slice(0, BT_HARD), next = [], few = [];
          for (let i = 0; i < best.team.length; i++) for (const u of cands) {
            const team = best.team.map((x, j) => (j === i ? u : x));
            if (!best.team.includes(u) && btFits(f, team, box)) next.push(team);
          }
          job.total = job.runs + next.length * hard.length + BT_KEEP * all.length + finals(best.team);
          for (const team of next) { const h = count(await wins(team, hard)); if (h) few.push({ team, h }); }
          let lead = null;
          for (const x of few.sort((a, b) => b.h - a.h).slice(0, BT_KEEP)) { const w = await wins(x.team); if (count(w) > count(lead ? lead.w : mine)) lead = { team: x.team, w }; }
          if (!lead) break;
          best = { team: lead.team };
          mine = lead.w;
        }
      }
      return best.team;
    };
    // The box tried whole on the core (btHunt): list, those it may take, each under the name (name) the player (by) has it
    // by, from the teams given; null once the core is off (btPlayer). One of yours can be there under more than one name,
    // each with bans of its own, and is then taken under one
    const quick = () => !!play.core?.(), foes = btFoes(f), outs = new Set(btAwayMons().map((m) => m?.uid));
    for (const m of mons.values()) if (G.godOut?.(m)) outs.add(m.uid);
    // some, and those of the teams given that they leave out (one of a kind weaker than another of yours), so that a team
    // in place is weighed as it is
    const withAll = (some, teams) => {
      const has = new Set(some.map((p) => p.mon.uid)), rest = [...new Set(teams.flat())].filter((u) => !has.has(u)).map((u) => mons.get(u));
      return [...some, ...rest.map((mon) => ({ mon, value: +btParts(btAtTier(f, mon), foes).value || 0, legend: !!G.isLegend(mon.id), out: outs.has(mon.uid) }))].map((p) => ({ ...p, name: p.mon.uid }));
    };
    const hunt = async (list, teams, by, farmed, late) => {
      // The fight was laid out just now (btArena), some tens of ms in one go
      await btYield();
      const names = list.map((p) => p.name), at = new Map(names.map((u, i) => [u, i])), firsts = new Map(), who = list.map((p, i) => firsts.get(p.mon.uid) ?? (firsts.set(p.mon.uid, i), i));
      const stats = btStats(list, f), apart = new Map(), less = list.map((p) => (p.mon.lent ? BT_HUNT.lent : 0) + (p.out ? BT_HUNT.out : 0)), bans = who.some((w, i) => w !== i);
      const field = (k) => btField({
        nodes: by.core().course.nodes, less: (t) => t.reduce((s, i) => s + less[i], 0), who: bans ? who : null,
        // Asked of a box of the two alone, as the game looks each of a team up in its box again and again
        legal: (x, y) => {
          const a = Math.min(who[x], who[y]), b = Math.max(who[x], who[y]), k = a * list.length + b;
          return a !== b && (apart.get(k) ?? apart.set(k, btFits(f, [list[a].mon.uid, list[b].mon.uid], [list[a].mon, list[b].mon])).get(k));
        },
        play: async (some, from, n) => { const got = await by.many(some.map((x) => x.map((i) => names[i])), btSeq(BT_HUNT_AT * (k + 1) + from, n)); if (!quick()) throw new Error('core off'); return got; },
      });
      try {
        const t = await btHunt(field, {
          units: btSeq(0, list.length), size, starts: teams.map((team) => team.map((u) => at.get(u))), legend: list.map((p) => p.legend), value: list.map((p) => p.value), stat: list.map((p) => stats.get(p.mon.uid) || 0),
          first: bans ? BT_HUNT.bans : BT_HUNT.first, farmed, thrift: false, late, tell: (left) => { job.total = job.runs + left + finals(null); },
        });
        return t.map((i) => names[i]);
      } catch (e) { if (job.stop || quick()) throw e; return null; }
    };
    // The box tried whole again, from the best (team), each of yours as it is, with no bans and with each it can try
    // (btBanWays): one can be worth its place only with some of its moves set aside, and one bound by bans of another
    // fight only without them. The team found as the shown runs have it (final), its Pokémon by uid, and the bans it
    // takes where they are others than held (bans); null once the core is off. No friend's Pokémon to borrow (after) but
    // the best's own is among them, as the card names the one
    const banHunt = async (team) => {
      const since = btClock(), own = (m) => strList(m.ban), bound = pool.some((p) => !p.mon.lent && own(p.mon).length), held = new Map(), list = [];
      const open = bound ? btHere(await btPool(f, foes, job, [...mons.values()].map((m) => (m.lent ? m : { ...m, ban: [] }))), use) : pool;
      for (const p of withAll(open, [team])) {
        const m = mons.get(p.mon.uid), ways = m.lent ? [] : [[], ...btBanWays(foes, m, [])].filter((ban) => !banSame(ban, own(m)));
        if (use.after && m.lent && !team.includes(m.uid)) continue;
        for (const [k, ban] of [null, ...ways].entries()) { const name = k ? `${m.uid}|${k}` : m.uid; held.set(name, k ? { ...m, ban } : m); list.push({ ...p, name }); }
        if (btDue()) await btYield();
      }
      const by = btPlayer(f, job, base, held, clock, { laid: kept.laid }).play, t = await hunt(list, [team], by, false, () => btClock() - since >= BT_BAN_MS);
      if (!t) return null;
      const got = await by.final(t, nf), of = t.map((name) => held.get(name));
      if (!quick() || !(await by.sure(t, 1000))) return null;
      return { ...got, uids: of.map((m) => m.uid), bans: new Map(of.filter((m) => m !== mons.get(m.uid)).map((m) => [m.uid, m.ban])) };
    };
    // Played on runs not used to pick: the runs won and how close the others come; for the Candy Factory the floor
    // reached on average and at best. extra: a team more than reckoned (finals), one played before taking no more runs
    const shown = new Set(), final = (team) => { shown.add(team.join()); return play.final(team, nf); };
    const extra = (team) => { if (!shown.has(team.join())) job.total += nf; return final(team); };
    let top = null;
    if (quick()) {
      nf = BT_CORE_FINAL;
      const team = await hunt(withAll(pool, starts), starts, play, btFarmed(f), late);
      if (team && btFits(f, team, box)) { job.total = job.runs + finals(team); top = await final(team); if (!(await play.sure(team, 1000))) top = null; }
      if (!quick()) nf = BT_FINAL;
    }
    if (!top) {
      const tip = candy && base && !box && !cost ? await btRoadBest(base, job, pool, (RS) => RS.candy(f.day.type)) : null, team = tip && btFits(f, tip.uids) ? tip.uids : await climb();
      job.total = job.runs + finals(team);
      top = await final(team);
    }
    // The team in place keeps the team held, as the game shows it, which its rules may cut down
    let cur = now.length && !box && !use.after ? { ...(await final(now)), held } : null;
    // The best must win more of these runs than the team in place, or as many faster; when neither wins any, come
    // closer; for the Candy Factory, reach further on average. A team in place short of a full one is weighed filled up
    // with the strongest that fit as well, which stands for it unless the team as it is does better on these runs (one
    // Pokémon more changes how the game's engine plays a fight, and can lose it): so what is offered never does worse
    // than the team in place. On the core's many runs two teams seldom win as many: the time a run takes weighs in, as
    // it does in its search (btHunt), in a fight won again and again as much as the wins; and one does as well (level) up
    // to BT_LEVEL short of the other, there of what it is worth.
    const worthOf = (r) => (!r.wins ? r.prog - 2 : btFarmed(f) ? r.wins / r.n / r.all : (r.wins / r.n) * (1 - BT_HUNT.pace * Math.log(r.all)));
    const beats = (a, b) => (quick() ? worthOf(a) > worthOf(b) : candy ? a.floor > b.floor : a.wins > b.wins || (a.wins > 0 && a.wins === b.wins && a.steps < b.steps * BT_FASTER) || (!a.wins && !b.wins && a.prog > b.prog));
    const level = (a, b) => (quick() ? worthOf(a) > worthOf(b) - BT_LEVEL * (btFarmed(f) && b.wins ? worthOf(b) : 1) : !beats(b, a));
    let bar = cur;
    if (cur && full.length > now.length) { const filled = await final(full); if (!beats(cur, filled)) bar = filled; }
    if (bar && !beats(top, bar)) top = bar;
    // A plain one's shiny copy in its place, each place in turn, taken when the team does as well with it on these
    // runs: of two teams doing as well, the one with the shiny Pokémon. Its copy: the same Pokémon shiny, one that can
    // fight here, the strongest as this fight reckons it (btParts), in the box unless the plain one is out (with home,
    // in the box only). For any plain one in the team: the one in place too, which the pool leaves out once a shiny one
    // of its kind is as strong (btPool), and one the game tells apart from its shiny ones (beingOf: a kind each). Not one
    // that takes more training (cost)
    const worth = new Map();
    const shinies = (box || [...G.allMons(), ...btAwayMons()]).filter((m) => m?.shiny && mons.has(m.uid) && btCan(f, m));
    const copyOf = (u, team) => {
      const m = mons.get(u);
      let pick = null;
      for (const s of m && !m.shiny ? shinies : []) {
        if (s.id !== m.id || team.includes(s.uid) || (outs.has(s.uid) && (use.home || !outs.has(u)))) continue;
        if (!worth.has(s.uid)) worth.set(s.uid, +btParts(btAtTier(f, s), foes).value || 0);
        if (!pick || worth.get(s.uid) > worth.get(pick)) pick = s.uid;
      }
      return pick;
    };
    for (let i = 0; i < top.uids.length; i++) {
      const s = copyOf(top.uids[i], top.uids), team = s && top.uids.map((u, j) => (j === i ? s : u));
      if (!team || !btFits(f, team, box) || costOf(team) > costOf(top.uids)) continue;
      const alt = await extra(team);
      if (level(alt, top)) top = alt;
    }
    // A friend's Pokémon makes way for yours that does as well on these runs: the one of its kind, or the strongest
    for (const [i, u] of use.after ? [] : top.uids.entries()) {
      if (!mons.get(u)?.lent) continue;
      const kin = G.speciesOf(mons.get(u)), mine = pool.filter((p) => !p.mon.lent && !p.out && !top.uids.includes(p.mon.uid)).sort((a, b) => (G.speciesOf(b.mon) === kin) - (G.speciesOf(a.mon) === kin));
      const teams = mine.map((p) => top.uids.map((x, j) => (j === i ? p.mon.uid : x))).filter((team) => btFits(f, team, box)).slice(0, BT_KEEP);
      for (const team of teams) { const alt = await extra(team); if (level(alt, top)) { top = alt; break; } }
    }
    // Moves set aside for the best (btBanTry): a fight of btBanFight, played with your box as it is; not for the queue
    // (queue), which puts teams in without them. Offered, the team shows its chance without them on the same fresh
    // runs as the one with them, and so does the team in place; the runs shown to begin with stay to compare by (won).
    // On the core the box is searched with bans first (banHunt), and what it finds, where it wins more of the runs
    // shown, is what they are worked out from; one winning clearly more with the moves as held is the best itself. Of
    // teams with a friend's Pokémon (after), only one that has it
    if (base && !box && !cost && !use.queue && (!use.after || lentN(top.uids)) && btBanFight(f) && top.wins <= nf - BT_BAN_LEAST * nf) {
      const got = quick() ? await banHunt(top.uids) : null, from = got?.wins > top.wins ? got : top;
      if (from === got && !got.bans.size && btClear(got, top)) { const { bans, ...best } = got; top = best; }
      const x = await btBanTry(f, foes, job, base, mons, from, top, nf, clock, kept.laid);
      if (x) {
        if (cur) {
          const same = cur.uids.join() === top.uids.join();
          if (!same) job.total += x.plain.n;
          cur = { ...(same ? x.plain : await play.final(cur.uids, x.plain.n, BT_BAN_FRESH)), won: cur.won, held };
        }
        top = { ...x.plain, won: top.won, ban: x.ban };
      }
    }
    return { now: cur, best: top, pool: pool.length, at: Date.now(), when, clock, sky: f.sky || null };
  }
  // The best team for a fight worked out on request, those your friends can lend it (use.lend, btOffers) weighed after
  // yours: only while the best of yours (one the team has borrowed counting as yours) loses some of the runs shown,
  // searched from that team on, with no round begun past BT_LEND_CAP. A team with a friend's is the best only where it
  // clearly does better on the same runs: winning clearly more of them (btClear), some where yours win none, or, when
  // neither wins any, getting BT_LEND_FAR further; and no fewer than yours, each with its moves set aside (btBanTry). own:
  // what the best of yours does then, to say beside it
  const BT_LEND_CAP = 10000, BT_LEND_FAR = 0.05;
  async function btFindTeam(f, job, use = {}) {
    const lend = use.lend || [], kept = {}, part = (k) => { if (lend.length) Object.assign(job, { part: [k, 2], runs: 0, total: 0 }); };
    part(0);
    const r = await btSearch(f, job, { ...use, kept }), own = r.best;
    if (!lend.length || !own || own.wins === own.n) return r;
    part(1);
    const { best, ...x } = await btSearch({ ...f, lend: [...btLent(f), ...lend] }, job, { ...use, kept, after: r, starts: [own.uids], cap: BT_LEND_CAP });
    const won = (y) => y.won.filter(Boolean).length, lent = new Set(lend.map((m) => m.uid));
    const better = btClear(best, own) || (!won(own) && (won(best) > 0 || best.prog > own.prog + BT_LEND_FAR)), rate = (y) => (y.ban ? y.ban.wins / y.ban.n : y.wins / y.n);
    if (!better || !best.uids.some((u) => lent.has(u)) || rate(best) < (own.ban ? rate(own) : 0)) return r;
    return { ...x, now: r.now, best, own: { wins: own.wins, n: own.n, prog: own.prog } };
  }
  // The Pokémon of a copy of the save (base) holding only a team: the team's (mons: names to Pokémon), fresh, and your
  // Megas and all Arceus faces besides. The game counts the Mega Stones used against the Megas it finds there
  // (Mega.releasedBack, from Adventure.ensure), and one it finds none for goes back in the bag, with a message on screen.
  // A borrowed one (btLent) is not among them in the copy: the game keeps it in S.fl.copies alone, and gives a shiny one
  // of the box another bonus
  function btTeamMons(base, mons, team) {
    const megas = NS.Mega?.byMega || {}, held = team.map((u) => { const m = { ...mons.get(u) }; delete m.hp; delete m.status; return m; }), uids = held.map((m) => m.uid);
    const keep = (m) => { if (m && !m.lent && (megas[m.id] || NS.Game.isArceus?.(m.id)) && !uids.includes(m.uid)) held.push(m); };
    for (const m of base.mons || []) keep(m);
    for (const s of base.under?.slots || []) for (const m of s?.mons || []) keep(m);
    return held;
  }
  // A fight played on runs: each team's runs at their seeds, kept (kept.runs), so a team played again on the same runs is
  // not played again. Each team plays on a copy of the save (base) holding only it (btTeamMons), its Pokémon as those
  // given have them (mons: names to Pokémon, a team being the names of its own: the gym planner's trained ones by their
  // uids, the editor's by what is changed on each), else as yours do. play plays n runs from one on, play.at the runs
  // given, and play.many those of several teams; score weighs runs for a search (a loss counting half of how far it
  // got); final plays the runs the chances are shown on: the runs won, which of them (won, btClear) and how close the
  // others come, for the Candy Factory the floor reached on average and at best. play.tally tells what each of a team
  // does on n runs of the core, null without it: its share of the damage done, and how many of its attacks hit.
  // The core plays them where it plays the fight (btArena, laid out once for all that share laid), the port or the game's
  // own steps the others (btTrial). The core is held to the game's steps: on a page's first BT_CORE_FIRST runs of a kind
  // of fight, and on one of the team a search ends with (play.sure). A run ending apart twice, as once is no proof
  // (btTrial), or one the core fails on, turns it off for that kind for the page. core: the fight as the core plays it,
  // or null
  const BT_CORE_FIRST = 3, btCoreRuns = {}, btCoreOut = new Set();
  function btPlayer(f, job, base, mons = null, when = null, kept = {}) {
    mons ||= new Map([...btOwn(base), ...btLent(f)].map((m) => [m.uid, m]));
    const runs = (kept.runs ||= new Map()), share = (kept.share ||= new Map()), laid = (kept.laid ||= { arena: undefined, dice: new Map() });
    const runsOf = (team) => { const key = team.join(); return runs.get(key) || runs.set(key, []).get(key); };
    const stateOf = (team) => {
      const held = btTeamMons(base, mons, team), uids = held.slice(0, team.length).map((m) => m.uid);
      return JSON.stringify({ ...base, under: btHome(base), mons: held.filter((m) => !m.lent), fl: { ...base.fl, copies: Object.fromEntries(held.filter((m) => m.lent).map((m) => [m.uid, m])) }, team: uids, road: null, muted: true, teamAway: {},
        ...(f.kind === 'candy' ? { eventTeams: { [f.team]: uids }, candy: { ...base.candy, run: null, played: null } } : { eventTeams: {} }) });
    };
    const off = (why) => { btCoreOut.add(f.kind); fault(`core ${f.kind}`, why); laid.arena = null; runs.clear(); };
    const arena = () => {
      if (laid.arena === undefined && btCoreOut.has(f.kind)) laid.arena = null;
      if (laid.arena === undefined) try { laid.arena = btArena(f, base, when); } catch (e) { off(e); }
      return laid.arena;
    };
    // Whether the game's steps end a run of the core's the same. A run in them takes tens of ms in one go, so each has a
    // turn for the page before it
    const same = async (team, i) => {
      const r = runsOf(team)[i], plain = (x) => [x.win, x.prog, x.left, x.steps].join(), state = stateOf(team);
      for (let k = 0; k < 2; k++) {
        if (r.ties) return true;
        await btYield();
        if (job.stop) throw new Error('stopped');
        if (plain(btTrialRun(f, JSON.parse(state), i, when)) === plain(r)) return true;
      }
      return false;
    };
    // The dice of some runs, one after another, as the core takes them
    const rolls = (seeds) => {
      const out = new Int32Array(4 * seeds.length);
      for (const [k, i] of seeds.entries()) { if (!laid.dice.has(i)) laid.dice.set(i, btDice(`cc|${f.key}|${i}`)); out.set(laid.dice.get(i), 4 * k); }
      return out;
    };
    const byCore = async (teams, seeds) => {
      const A = arena(), by = new Map();
      for (const u of new Set(teams.flat())) { A.place(mons.get(u)); if (btDue()) await btYield(); }
      for (const team of teams) { const rs = runsOf(team), miss = seeds.filter((i) => !rs[i]), k = miss.join(); if (k) (by.get(k) || by.set(k, { miss, list: [] }).get(k)).list.push(team); }
      for (const { miss, list } of by.values()) {
        const out = await btCorePlay(job, A, list.map((team) => team.map((u) => A.place(mons.get(u)))), rolls(miss), miss.length);
        let o = 0;
        for (const team of list) { const rs = runsOf(team); for (const i of miss) { const win = out[o] > 0; rs[i] = { win, prog: win ? 1 : out[o + 1], left: win ? out[o + 1] : undefined, steps: out[o + 2], ties: out[o + 3] }; o += 5; } }
      }
      for (let n = btCoreRuns[f.kind] || 0; n < BT_CORE_FIRST; n++) {
        if (!(await same(teams[n % teams.length], seeds[n % seeds.length]))) return off('ended apart from the game');
        btCoreRuns[f.kind] = n + 1;
      }
    };
    const many = async (teams, seeds) => {
      if (teams.length && seeds.length && arena()) try { await byCore(teams, seeds); } catch (e) { if (job.stop) throw e; off(e); }
      if (!arena()) for (const team of teams) {
        const rs = runsOf(team);
        let state = null;
        for (const i of seeds) {
          if (rs[i]) continue;
          if (job.stop) throw new Error('stopped');
          state ||= stateOf(team);
          rs[i] = f.kind === 'candy' ? await btFloorTrial(f, job, state, i) : btTrial(f.kind, (s, use) => btTrialRun(f, s, i, when, use), () => JSON.parse(state), share);
          job.runs++;
          if (btDue()) await btYield();
        }
      }
      return teams.map((team) => { const rs = runsOf(team); return seeds.map((i) => rs[i]); });
    };
    const at = async (team, seeds) => (await many([team], seeds))[0], play = (team, from, n) => at(team, btSeq(from, n));
    Object.assign(play, { at, many, core: arena, sure: async (team, i) => { if (!arena() || (await same(team, i))) return true; off('ended apart from the game'); return false; } });
    play.tally = (team, from, n) => {
      const A = arena(), sums = new Float64Array(3 * team.length);
      if (!A) return null;
      (A.core ||= btCore(A.K)).runs(team.map((u) => A.box[A.place(mons.get(u))]), A.course, rolls(btSeq(from, n)), n, new Float64Array(5 * n), 0, sums);
      const all = team.reduce((s, _, i) => s + sums[3 * i], 0) || 1;
      return team.map((_, i) => ({ share: sums[3 * i] / all, hit: sums[3 * i + 1] ? sums[3 * i + 2] / sums[3 * i + 1] : null }));
    };
    play.final = async (team, nf, from = 1000) => {
      const rs = await play(team, from, nf);
      return { uids: team, wins: rs.filter((r) => r.win).length, won: rs.map((r) => (f.kind === 'candy' ? r.floor : +r.win)), n: nf, prog: rs.reduce((s, r) => s + r.prog, 0) / nf, steps: btWonSteps(rs), all: rs.reduce((s, r) => s + (r.steps || 0), 0) / nf, floor: rs.reduce((s, r) => s + (r.floor || 0), 0) / nf, top: Math.max(0, ...rs.map((r) => r.floor || 0)) };
    };
    const score = async (team, from, n) => { const rs = await play(team, from, n); return { s: rs.reduce((s, r) => s + (r.win ? 1 : r.prog / 2), 0) / n, steps: btWonSteps(rs) }; };
    return { mons, play, score };
  }
