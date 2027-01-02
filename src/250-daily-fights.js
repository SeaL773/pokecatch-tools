  // The Pokéblock boss: the game settles its attack from the day and the team in order (BlocBoss.plan, which its attack
  // plays), so a team is worked out once, exactly. Ranked by how far the boss is taken (bars emptied, then the share of
  // the last one), then fewer out on an expedition, then damage. From the team in place, the strongest and the one the
  // game's Optimiser gives, the best on average (btRoadBest), each place takes each of the strongest by matchup the
  // game's team rules let in beside the rest (btFits: no pair it keeps apart, as Reshiram and White Kyurem), and the
  // places swap, as the order sets when each strikes and the attack's dice.
  async function btBlocSearch(f, job, use = {}) {
    const BB = NS.BlocBoss, pool = btHere(await btPool(f, btFoes(f), job), use), size = Math.min(btSize(f), pool.length), now = btTeamNow(f);
    if (!size) return { none: true, at: Date.now() };
    const done = new Map();
    const play = async (team) => {
      const key = team.join();
      if (!done.has(key)) {
        if (job.stop) throw new Error('stopped');
        const r = BB.plan(team.map(btMon), f.day);
        done.set(key, { uids: team, step: r.step, pct: r.pct, dmg: r.dmg, items: r.items || {} });
        job.runs++;
        if (btDue()) await btYield();
      }
      return done.get(key);
    };
    const away = new Set(pool.filter((p) => p.out).map((p) => p.mon.uid)), outN = (team) => team.filter((u) => away.has(u)).length;
    const far = (x) => x.step + 1 - x.pct;
    const better = (x, y) => !y || far(x) > far(y) + 1e-9 || (far(x) > far(y) - 1e-9 && (outN(x.uids) < outN(y.uids) || (outN(x.uids) === outN(y.uids) && x.dmg > y.dmg)));
    const fill = (start, home = false) => {
      const team = [];
      for (const u of [...start, ...pool.filter((p) => !(home && p.out)).map((p) => p.mon.uid)]) if (team.length < size && !team.includes(u) && btFits(f, [...team, u])) team.push(u);
      return team;
    };
    let best = null;
    const tip = await btRoadBest({ ...NS.Game.S }, job, pool, (RS) => RS.bloc(f.day));
    for (const t of [now, fill(now), fill([]), fill(now, true), fill(tip?.uids || [])]) if (t.length) { const x = await play(t); if (better(x, best)) best = x; }
    const t0 = btClock(), short = btCands(pool, 24, new Map(pool.map((p) => [p.mon.uid, p.value])));
    search: for (let pass = 0; pass < 6; pass++) {
      let moved = false;
      const tries = [];
      for (let i = 0; i < best.uids.length; i++) for (const u of short) tries.push({ i, u });
      for (let i = 0; i < best.uids.length; i++) for (let j = i + 1; j < best.uids.length; j++) tries.push({ i, j });
      for (const m of tries) {
        const t = best.uids;
        if (m.u != null && t.includes(m.u)) continue;
        const team = m.u != null ? t.map((v, k) => (k === m.i ? m.u : v)) : t.map((v, k) => (k === m.i ? t[m.j] : k === m.j ? t[m.i] : v));
        if (m.u != null && !btFits(f, team)) continue;
        const x = await play(team);
        if (better(x, best)) { best = x; moved = true; }
        if (btClock() - t0 > BT_MS) break search;
      }
      if (!moved) break;
    }
    const cur = now.length ? await play(now) : null;
    return { now: cur, best: cur && !better(best, cur) ? cur : best, pool: pool.length, at: Date.now() };
  }
  // Today's raids as the game's Raids module lists them (one for each region, Kalos once its League is won, or the one
  // drawn for you), each with its boss in the form the game fights it in today (a Vivillon's pattern), today's tries and
  // the Master Ball gauge, and the Pokémon your friends can lend it now (since v0.6.31): those in its team, then the
  // others the game has loaded, without those borrowed today already or of a region whose League you have not won. Asked
  // in the game's sandbox on a copy of the save, as the game's getters set their records up in the save and draw a
  // region's trainers, who take the places left, the first time; a region whose trainers the game has not drawn in your
  // save yet, or would draw again as it opens (since v0.6.24 for another boss, or with another stat than its trainers'
  // BOT_STATS), waits for you to open it there, as trainers drawn on a copy would not be yours. Kept a few seconds, the
  // list being drawn on each refresh, and not past the next Ball thrown at a boss.
  // With the game drawing one raid a day, today's draw as well (btRaidDraw): the raids it can fall on, one for each
  // region whose League you have beaten (the game's lane, those it marks won), each with its boss as fought today; the
  // region drawn once the game has drawn it; whether a reroll is left, where it would land (btRerollTo), or was used.
  let btRaidMemo = null;
  // The region a reroll of today's draw gives, null when it can't be known. With its file of the day the game draws on
  // the device (DayFile.raidReroll): of the regions the draw was from, less the one drawn, the one whose text has the
  // least hash, made of the file's seed, who you are and the region. Without the file its server draws
  function btRerollTo(date) {
    const DF = NS.DayFile, S = NS.Game.S, d = S.dayDraw, seed = DF?.on?.() && DF.file?.day === date && DF.file.raids?.seed;
    if (!seed || d?.day !== date || d.rerolled || !d.regs) return null;
    const who = S.trainer?.id || NS.Cloud?.user?.id || '', roll = (reg) => fnv1a(`${seed}|${who}|${reg}|reroll`);
    return d.regs.filter((reg) => reg !== d.reg).sort((a, b) => roll(a) - roll(b) || a.localeCompare(b))[0] ?? null;
  }
  // The hash the game draws by, FNV-1a of a text
  function fnv1a(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return h >>> 0;
  }
  function btRaidDays() {
    const G = NS.Game, RD = NS.Raids, C = NS.CONFIG.RAID, S = G.S, R = S.raids;
    if (!RD?.regions || !C || !(S.adv?.badges?.includes(C.UNLOCK) || R?.ignoreLock)) return [];
    if (btRaidMemo?.S === S && btRaidMemo.thrown === S.bossN && Math.abs(Date.now() - btRaidMemo.at) < 5000) return btRaidMemo.list;
    let list = [], draw = null;
    try {
      list = G.sandbox(JSON.parse(JSON.stringify(S)), () => {
        const date = RD.dateKey(), ready = RD.ready();
        try {
          if (ready && RD.drawing?.()) {
            const lane = (RD.lane?.() || []).filter((x) => x.won && x.boss != null).map((x) => ({ reg: x.key, boss: x.boss, form: RD.formOf?.(x.boss, x.key, date) ?? x.boss }));
            const reroll = !!RD.canReroll?.();
            draw = { date, lane, drawn: RD.drawn?.() ?? null, reroll, next: reroll ? btRerollTo(date) : null, rerolled: !!RD.rerolledToday?.() };
          }
        } catch { draw = null; }
        const FL = NS.FriendLend, free = FL.offers().filter((m) => !FL.lock(m));
        return RD.regions().map((r) => {
          const reg = r.key, boss = ready ? RD.bossOn(reg) ?? null : null, bots = R?.bots?.[reg];
          const drawn = R?.botsV === 3 && (bots?.length || 0) >= C.BOTS && String(R.botsBoss?.[reg] ?? '') === String(boss ?? '') && !bots.some((b) => b?.mons?.some((m) => (m?.statMult || 1) !== (C.BOT_STATS || 1)));
          return {
            kind: 'raid', key: `raid:${reg}:${date}`, reg, date, boss, form: boss != null ? RD.formOf?.(boss, reg, date) ?? boss : null, team: RD.teamKey(reg), ready: boss != null, drawn,
            done: boss != null && RD.done(reg), tries: RD.tried(reg, date) || 0, pity: RD.pity(reg, date) || 0,
            lend: boss != null && drawn ? [...new Map([...RD.lentOf(reg).map(G.getMon), ...free].map((m) => [m.uid, { ...m }])).values()] : [],
          };
        });
      }) || [];
    } catch {}
    btRaidMemo = { S, at: Date.now(), thrown: S.bossN, list, draw };
    return list;
  }
  const btRaidDraw = () => (btRaidDays(), btRaidMemo?.S === NS.Game.S ? btRaidMemo.draw : null);
  // One raid run in the game's engine, on a copy of the save holding only your two and those borrowed: the raid started
  // as the game starts it (the borrowed and the trainers in the places left made into allies, the team healed), and the
  // boss fought until it falls or the team does, all at one moment (when). In the copy the boss is one that cannot be
  // caught, as the game makes a chapter's boss: at its fall the game throws no ball and only says it fled, calm, so
  // nothing is caught, recorded or shared, and the Raids module never has its Events page redrawn (each redraw rebuilds
  // the page, its scenes flickering); its catch rate is put to 0 and the Master Ball gauge emptied as well. Won with the
  // boss down, in the turns it took; lost with the team down, the share of the boss's health taken telling how close;
  // the steps taken in either case; null when the game would not start it. With use (btTrial), the boss, once met, is
  // played in the battle port (use.E) to the fight's end.
  function btRaidTrial(f, state, seed, when = null, use = null) {
    const G = NS.Game, A = NS.Adventure;
    let r = null, steps = 0;
    G.sandbox(state, () => {
      G.setDice(G.awayDice(`cc|${f.key}|${seed}`));
      if (when != null) G.setClock(when);
      try {
        const S = G.S, adv = A.ensure();
        Object.assign(adv, { event: null, tower: null, league: null, zone: null, battle: null, pending: null });
        S.roam = btRoam(f, S.roam);
        if (S.raids?.pity) delete S.raids.pity[f.reg];
        if (!A.startRaid(f.reg)) return;
        const nodes = adv.nodes;
        f.sky ||= btSkyAt(nodes.at(-1));
        r = { win: false, prog: 0, turns: 0 };
        for (let i = 0; i < 5000; i++) {
          for (const n of adv.nodes || []) if (n?.raid) Object.assign(n, { rate: 0, nocatch: true });
          if (adv.battle) { adv.battle.rate = 0; for (const e of adv.battle.enemies || []) e.nocatch = true; }
          const b = adv.battle;
          let res = null;
          if (b && use?.E) try { res = use.E.fight(adv, 5000 - i); } catch (e) { use.failed = true; throw e; }
          if (res) { use.played = true; use.ties += res.ties; i += res.steps - 1; }
          const ev = res ? res.ev : A.step() || [], has = (t) => ev.some((e) => e?.type === t);
          steps += res ? res.steps : 1;
          if (has('victory') || ev.some((e) => e?.type === 'fled' && e.calm)) { r = { win: true, prog: 1, turns: +b?.turn || 0 }; return; }
          if (has('defeat') || has('fled') || has('raidOver') || has('raidDone') || adv.nodes !== nodes) {
            const foes = b?.enemies || [], all = foes.reduce((s, e) => s + (+G.maxHp(e) || 0), 0), left = foes.reduce((s, e) => s + Math.max(0, +e.hp || 0), 0);
            r = { win: false, prog: all ? Math.min(1, Math.max(0, 1 - left / all)) : 0, turns: 0 };
            return;
          }
        }
      } finally { G.setDice(null); if (when != null) G.setClock(null); }
    });
    return r && { ...r, steps };
  }
  // What plays a raid's teams ({ mine, lent }: uids), on the save and at the moment it is made: n runs from one on, each
  // kept, so a team played again on the same runs is not played again
  function btRaidPlayer(f, job) {
    const base = JSON.parse(JSON.stringify(NS.Game.S)), clock = NS.Game.now(), mons = new Map(btOwn(base).map((m) => [m.uid, m])), lend = new Map(f.lend.map((m) => [m.uid, m]));
    const lentTo = (us) => Object.fromEntries(us.map((u) => [u, lend.get(u)]));
    // A team's save, holding only it; the same Pokémon in another order are the same team
    const saveOf = (t) => ({ ...base, under: btHome(base), mons: btTeamMons(base, mons, t.mine), team: [...t.mine], road: null, muted: true, eventTeams: { [f.team]: [...t.mine, ...t.lent] }, fl: { ...base.fl, copies: lentTo(t.lent) } });
    const keyOf = (t) => [t.mine, t.lent].map((us) => [...us].sort().join()).join('|');
    const runs = new Map();
    const play = async (t, from, n) => {
      const key = keyOf(t), rs = runs.get(key) || runs.set(key, []).get(key);
      let state = null;
      for (let i = from; i < from + n; i++) {
        if (rs[i]) continue;
        if (job.stop) throw new Error('stopped');
        state ||= JSON.stringify(saveOf(t));
        rs[i] = btTrial(f.kind, (s, use) => btRaidTrial(f, s, i, clock, use), () => JSON.parse(state));
        if (!rs[i]) throw new Error('the raid would not start');
        job.runs++;
        if (btDue()) await btYield();
      }
      return rs.slice(from, from + n);
    };
    return { base, mons, lend, lentTo, saveOf, keyOf, play };
  }
  // Today's raid: two of yours, one legendary among them at most, and up to four Pokémon your friends lend, the trainers
  // the game has drawn for it taking the places left, in their order (since v0.6.31). Yours come from the box's strongest
  // by the game's matchup reckoning against the boss (with home, of those in it now), the borrowed from all your friends
  // can lend now, each with the stats your friendship adds, as the game gives them; all under the raid's rules. It starts
  // from the team the game's Optimiser gives (btOptimiser), which tells teams apart on far more runs than are played here.
  // That is asked for each number of borrowed ones: its own team page has it fill as many places with them as it can,
  // though the trainers left out for them are often stronger. Of those the teams within BT_RAID_LEVEL of the one winning
  // most there are played as the best team's search plays its own (btTop), and the best of them stands unless it wins
  // every run, where a faster one is looked for: picked on the few runs here, a worse one would take over by luck. Where
  // the Optimiser gives none, the team in place and the strongest by matchup, with those borrowed already, with the
  // strongest to borrow and with the trainers alone, are what it starts from, and it goes on from the best in any case:
  // each place of yours takes each candidate (btCands), and each borrowed place too, or is left to the trainers, and the
  // best of those takes over when it does better: more runs won, then the boss down in fewer turns (each loop of a raid
  // throws one ball, so a faster team throws more), then fewer out on an expedition, then more friends (a catch brings a
  // point of friendship with each), then fewer borrowed, as the raid uses them up for the day. Last, the team in place and
  // the best are played on 60 runs not used to pick; the best is offered when it wins more of them, or as many in fewer
  // turns. All are played at the moment the search starts, as a best team's are.
  const BT_RAID_LEVEL = 0.02;
  async function btRaidSearch(f, job, use = {}) {
    const G = NS.Game, C = NS.CONFIG.RAID, FL = NS.FriendLend, foes = btFoes(f), took = btHeld(f), { base, mons, lend, lentTo, saveOf, keyOf, play } = btRaidPlayer(f, job);
    const pool = btHere(await btPool(f, foes, job, [...mons.values()]), use);
    if (!pool.length) return { none: true, at: Date.now() };
    const loans = await btPool(f, foes, job, G.sandbox(base, () => f.lend.map((m) => ({ ...m, statMult: NS.FriendGifts.bonus(FL.total(FL.friendOf(m.lent.from))) }))));
    const strong = loans.map((p) => p.mon.uid);
    // The rules are asked of the save as the search read it, with all there is to borrow
    const all = { ...base, mons: [...mons.values()], fl: { ...base.fl, copies: lentTo([...lend.keys()]) } }, fits = (t) => G.sandbox(all, () => btFits(f, [...t.mine, ...t.lent]));
    const away = new Set(pool.filter((p) => p.out).map((p) => p.mon.uid)), outN = (t) => t.mine.filter((u) => away.has(u)).length, friends = (t) => new Set(t.lent.map((u) => lend.get(u).lent.from)).size;
    const score = async (t, from, n) => {
      const rs = await play(t, from, n), won = rs.filter((r) => r.win);
      return { s: rs.reduce((s, r) => s + (r.win ? 1 : r.prog / 2), 0) / n, turns: won.length ? won.reduce((s, r) => s + r.turns, 0) / won.length : Infinity };
    };
    const better = (x, y) => {
      if (Math.abs(x.s - y.s) > 1e-9) return x.s > y.s;
      if (x.turns < y.turns * BT_FASTER) return true;
      if (y.turns < x.turns * BT_FASTER) return false;
      return (outN(x.team) - outN(y.team) || friends(y.team) - friends(x.team) || x.team.lent.length - y.team.lent.length) < 0;
    };
    // Yours filled up with the strongest that fit the rules, the given ones first while they fit (with home, none out on
    // an expedition), then the borrowed with the first given that fit beside them
    const fill = (mine, lent, home = false) => {
      const t = { mine: [], lent: [] };
      for (const u of [...mine, ...pool.filter((p) => !(home && p.out)).map((p) => p.mon.uid)]) if (t.mine.length < C.MINE && fits({ mine: [...t.mine, u], lent: [] })) t.mine.push(u);
      for (const u of lent) if (t.lent.length < C.LENT && fits({ mine: t.mine, lent: [...t.lent, u] })) t.lent.push(u);
      return t;
    };
    const own = took.filter((u) => mons.has(u)), held = took.filter((u) => lend.has(u)), cur = own.length ? { mine: own, lent: held } : null, tips = [], starts = [];
    for (let k = 0; k <= Math.min(C.LENT, lend.size); k++) {
      const got = await btOptimiser(all, job, () => NS.FightSearch?.search({
        arena: NS.FightSim.arena({ raid: f.reg, id: f.form ?? f.boss }), mons: [...pool.map((p) => p.mon), ...(k ? f.lend.map(NS.Raids.asAlly) : [])], size: NS.CONFIG.TEAM_SIZE,
        fixed: NS.Raids.bots(f.reg).flatMap((d) => d.mons).slice(0, C.LENT - k), free: true, cap: C.LEGENDS, tier: 0, side: (m) => (lend.has(m.uid) ? 1 : 0), most: [C.MINE, k], ms: BT_MS,
      }));
      if (!got?.uids.some((u) => mons.has(u))) break;
      tips.push({ odds: got.odds, team: fill(got.uids.filter((u) => mons.has(u)), got.uids.filter((u) => lend.has(u))) });
    }
    const most = Math.max(...tips.map((x) => x.odds)), near = tips.filter((x) => x.odds >= most - BT_RAID_LEVEL).map((x) => x.team);
    for (const t of near.length ? near : [cur, fill(own, [...held, ...strong]), fill([], [...held, ...strong]), fill([], strong), fill([], strong, true), fill([], [])]) {
      if (t?.mine.length && !starts.some((s) => keyOf(s) === keyOf(t))) starts.push(t);
    }
    const cands = btCands(pool, BT_CANDS, btStats(pool, f)), loan = btCands(loans, BT_CANDS, btStats(loans, f)), t0 = btClock(), round = (k) => k * BT_SCREEN + Math.min(BT_KEEP, k) * BT_CONFIRM;
    const finals = (t) => (cur && !(t && keyOf(t) === keyOf(cur)) ? 2 : 1) * BT_FINAL;
    // The runs this takes, about, for the progress shown, reckoned as the best team's search does
    job.total = job.runs + round(starts.length) + (near.length ? 0 : 2 * round(C.MINE * cands.length + C.LENT * loan.length)) + finals(null);
    let best = await btTop(starts, score, better, BT_SCREEN, BT_CONFIRM);
    // A list with each of its places, and the next free one, taken by each candidate
    const swaps = (list, size, us) => us.filter((u) => !list.includes(u)).flatMap((u) => Array.from({ length: Math.min(size, list.length + 1) }, (_, i) => { const next = [...list]; next[i] = u; return next; }));
    for (let r = 0; r < BT_ROUNDS && (!near.length || best.s === 1) && btClock() - t0 < BT_CAP; r++) {
      const { mine, lent } = best.team;
      const next = [...swaps(mine, C.MINE, cands).map((us) => ({ mine: us, lent })), ...[...swaps(lent, C.LENT, loan), ...lent.map((u) => lent.filter((x) => x !== u))].map((us) => ({ mine, lent: us }))].filter(fits);
      job.total = job.runs + round(next.length) * (r + 1 < BT_ROUNDS ? 2 : 1) + finals(null);
      const won = await btTop(next, score, better, BT_SCREEN, BT_CONFIRM);
      if (!won || !better(won, best)) break;
      best = won;
    }
    job.total = job.runs + finals(best.team);
    // Played on runs not used to pick: the runs won, how close the others come, the turns the boss held and the steps a
    // run took, won or lost
    const final = async (t) => {
      const rs = await play(t, 1000, BT_FINAL), won = rs.filter((r) => r.win);
      // Beside yours, as the game lists them: each friend's, then the trainers' in the places left
      const allies = G.sandbox(saveOf(t), () => NS.Raids.lentGroups(f.reg).map((g) => ({ name: g.name, friend: !!g.friend, mons: g.mons.map((m) => ({ ...m })) })));
      return { uids: [...t.mine, ...t.lent], allies, wins: won.length, won: rs.map((r) => +r.win), n: BT_FINAL, prog: rs.reduce((s, r) => s + r.prog, 0) / BT_FINAL, turns: won.length ? won.reduce((s, r) => s + r.turns, 0) / won.length : 0, all: rs.reduce((s, r) => s + r.steps, 0) / BT_FINAL };
    };
    const now = cur ? await final(cur) : null;
    let top = await final(best.team);
    if (now && !(top.wins > now.wins || (top.wins && top.wins === now.wins && top.turns < now.turns * BT_FASTER) || (!top.wins && !now.wins && top.prog > now.prog))) top = now;
    return { now, best: top, pool: pool.length, at: Date.now(), sky: f.sky || null };
  }
  // Arceus, the World Boss, as the game's World Boss module tells it (its state: the phase, the day of the shield and its
  // boost), with today's attacks left and the Pokémon that attacked today read from the save as it stands, as the
  // module's own getters set the day up in the save; shown while its shield can be hit. Once it is down, while the game
  // lets Arceus be caught (not caught yet this edition), its capture fight: the game's legend zone of Arceus, fought with
  // that zone's team (zone:493) as any legend zone is. Beside it, since v0.6.40, the second shield that comes up once
  // someone has caught Arceus (WorldBoss.second, a state as the first's with two: true): of a type, or of one for each
  // of its bars, known as the bar comes up, so each type is another fight here; attacked with the same team kept, its
  // attacks and who made them on a record of their own (S.wb.s2). One who has yet to catch Arceus cannot attack it
  // (barred), which the capture fight's card tells (locks). One with every form of it can (wbFull): once the second
  // shield is there, the game goes on to that shield and to its Elite tiers, and has no capture fight for them.
  function btWorldBoss() {
    const WB = NS.WorldBoss, C = NS.CONFIG.WORLDBOSS, S = NS.Game.S, list = [];
    if (!WB?.state || !C || !WB.open()) return list;
    const st = WB.state(), s2 = WB.second(), two = s2?.phase === 'shield' ? s2 : null, barred = !!two && !!WB.barred(two);
    if (st.phase === 'capture' && WB.catchable(st) && !(st.second && NS.LegendZones.wbFull?.())) {
      const z = NS.LegendZones.get(493);
      if (z?.wb) list.push({ kind: 'wbz', key: `wbz:${st.n}`, id: z.id, reg: z.region, foe: zoneFoe(z) ?? z.id, team: `zone:${z.id}`, st, locks: barred });
    }
    const on = st.phase === 'shield' ? st : barred ? null : two;
    if (on) {
      const wb = wbRecord(on), today = wb.ed === on.n && wb.day === on.day;
      list.push({ kind: 'wb', key: `wb:${on.n}:${on.day}${on.two ? `:${on.type}` : ''}`, team: 'wb', st: on, left: Math.max(0, C.PER_DAY - (today ? +wb.n || 0 : 0)), used: today ? Object.keys(wb.used || {}) : [] });
    }
    return list;
  }
  // The save's record of a shield's attacks, the second's kept in the first's
  const wbRecord = (st) => (st.two ? NS.Game.S.wb?.s2 : NS.Game.S.wb) || {};
  // Arceus's attacks: the game settles each from the team's power alone (WorldBoss.plan, which its attack plays: the
  // longer a team holds the more it deals, and how long it holds grows with its power, up to a cap), so they are worked
  // out exactly, at the middle of the game's ±10% spread. Today's attacks left are planned together, a Pokémon attacking
  // once a day: first as the game picks each attack's team (the strongest by power not resting, one of each Pokémon,
  // none it keeps apart, no Arceus since v0.6.40), then Pokémon are swapped between the attacks while the day's damage
  // grows, as past the cap a team's power adds less than it would to another; the strongest attack first. Against the
  // second shield one of a type strong against it deals more (typeMul) but holds no longer for it: the game tries each
  // number of those, the strongest of the others beside them, and sends the team that deals most (v0.6.421), and here
  // the most powerful left out are tried in each place too. The team in place is the one the game sends: the
  // attack's team as held, or the game's own pick, which it puts in when its page opens with none picked today, with one
  // gone, resting or an Arceus in it, or with its own pick for the type before.
  async function btWbSearch(f) {
    const G = NS.Game, WB = NS.WorldBoss, C = NS.CONFIG.WORLDBOSS, S = G.S, { st } = f, boost = st.boost || 1, used = new Set(f.used);
    const box = (S.mons || []).filter((m) => m && !used.has(m.uid) && !G.isArceus(m.id)), pw = new Map(box.map((m) => [m.uid, +WB.power(m) || 0]));
    const mul = new Map(box.map((m) => [m.uid, WB.typeMul(m, st)])), sorted = [...box].sort((a, b) => pw.get(b.uid) - pw.get(a.uid)), hit = (m) => pw.get(m.uid) * mul.get(m.uid);
    const deal = (t, roll) => WB.plan(t, boost, roll, st).dmg, dmg = (t) => (t.length ? deal(t, 0.5) : 0), sum = (ts) => ts.reduce((s, t) => s + dmg(t), 0);
    const ok = (t) => t.every((m, i) => t.slice(0, i).every((x) => G.beingOf(x) !== G.beingOf(m) && !G.teamApart(m, x)));
    const gamePick = (skip) => {
      const free = sorted.filter((m) => !skip.has(m.uid)), good = free.filter((m) => mul.get(m.uid) > 1), rest = free.filter((m) => mul.get(m.uid) === 1);
      let best = [], top = -1;
      for (let k = 0; k <= Math.min(C.TEAM, good.length); k++) {
        const team = [], add = (list, to) => { for (const m of list) { if (team.length >= to) return; if (ok([...team, m])) team.push(m); } };
        add(good, k); add(rest, C.TEAM); add(good, C.TEAM);
        const d = dmg(team);
        if (d > top) { top = d; best = team; }
      }
      return best.sort((a, b) => hit(b) - hit(a));
    };
    const game = [], taken = new Set();
    for (let k = 0; k < f.left; k++) { const t = gamePick(taken); if (!t.length) break; t.forEach((m) => taken.add(m.uid)); game.push(t); }
    if (!game.length) return { none: true, at: Date.now() };
    const plan = game.map((t) => [...t]), kin = new Map();
    // The most powerful of those left out, of one Pokémon no more than there are attacks
    const spare = st.two ? box.filter((m) => !taken.has(m.uid)).sort((a, b) => pw.get(b.uid) - pw.get(a.uid)).filter((m) => { const b = G.beingOf(m), k = kin.get(b) || 0; kin.set(b, k + 1); return k < f.left; }).slice(0, C.TEAM * f.left) : [];
    for (let pass = 0; pass < 50; pass++) {
      let moved = false;
      for (let i = 0; i < plan.length; i++) for (let a = 0; a < plan[i].length; a++) for (let b = 0; b < spare.length; b++) {
        const t = plan[i].map((m, x) => (x === a ? spare[b] : m));
        if (ok(t) && dmg(t) > dmg(plan[i])) { spare[b] = plan[i][a]; plan[i] = t; moved = true; }
      }
      for (let i = 0; i < plan.length; i++) for (let j = i + 1; j < plan.length; j++) for (let a = 0; a < plan[i].length; a++) for (let b = 0; b < plan[j].length; b++) {
        const ti = plan[i].map((m, x) => (x === a ? plan[j][b] : m)), tj = plan[j].map((m, x) => (x === b ? plan[i][a] : m));
        if (ok(ti) && ok(tj) && dmg(ti) + dmg(tj) > dmg(plan[i]) + dmg(plan[j])) { plan[i] = ti; plan[j] = tj; moved = true; }
      }
      if (!moved) break;
    }
    plan.sort((a, b) => dmg(b) - dmg(a));
    const wb = wbRecord(st), list = S.eventTeams?.wb || [], held = list.map((u) => G.getMon(u)).filter(Boolean);
    const keeps = wb.pick === `${st.n}:${st.day}` && held.length > 0 && held.length === list.length && !held.some((m) => used.has(m.uid) || G.isArceus(m.id))
      && !(st.types && wb.auto && wb.auto[0] !== st.type && wb.auto[1] === list.join());
    const row = (t) => ({ uids: t.map((m) => m.uid), dmg: dmg(t), lo: deal(t, 0), hi: deal(t, 1), s: Math.round(WB.duration(t)) });
    return { now: { ...row(keeps ? held : game[0]), game: !keeps }, best: row(plan[0]), later: plan.slice(1).map(row), total: sum(plan), gameTotal: sum(game), at: Date.now() };
  }
  // A fight under way keeps its team, as does a Candy Factory run and a raid being played
  const btBusy = (f) => {
    const adv = ADV();
    return btZone(f) ? adv?.zone?.id === f.id : f.kind === 'league' ? adv?.league?.reg === f.reg : f.kind === 'candy' ? !!NS.Game.S.candy?.run
      : f.kind === 'raid' ? !!adv?.event?.raid && adv.event.reg === f.reg : false;
  };
  // A daily mode waits for the game to load today's, and the Candy Factory for a run under way to end; a raid for its
  // boss and trainers, and none is left once its boss is caught; Arceus for an attack left today; a chapter's Mega Raid
  // for an hour it is up within 24 hours
  const btOff = (f) => (f.kind === 'raid' ? !f.ready || !f.drawn || f.done : f.kind === 'wb' ? !f.left
    : f.kind === 'mch' ? !f.up && f.at == null : btDaily(f) && (!f.day || (f.kind === 'candy' && btBusy(f))));
  // ---- The main team put back ----
  // Apply on a gym's or a roaming legend's card replaces the main team, the one you adventure with. What it was is kept
  // (mainWas, stored, for this trainer; for each side while a new region is played apart, mainSide, and each of the
  // game's saved teams in use then, on: mainOn): the team before the first Apply (was), the one put in last (set) and
  // when (at), the species of both teams' that are not shiny (kin), the card it was put in from (key) and who has been
  // out of the box since (out, mainOut).
  // It is offered while the main team is the one put in, as the game itself changes it (mainIn): without one that left
  // the box (on an expedition, traded), with one caught since or back from such a place in a free place, without one of
  // the team put in that came back to a full team or that another of it, evolved or made a Mega, no longer lets in
  // beside it (mainTwin), or with the one the game kept of two alike as the regions joined. With any other Pokémon in, or
  // one of those put in left out, you changed it, and it is yours, until the one put in is back (another saved team
  // looked at).
  let mainWas = store.get('mainWas', null);
  // The side a main team is of, named by its newest region: a region's, or without one the side you are on. Once a new
  // region played apart (S.link) is joined to those before it, its main team is the one left, and theirs is no more
  function mainSide(reg) {
    const { link: L, travel } = NS.Game.S;
    return L ? L[reg ? NS.Game.sideOf(reg) : L.side] : travel?.to?.at(-1) || 'kanto';
  }
  const mainAll = () => (mainWas?.who === trainerKey() && mainWas.list) || [];
  function mainSave(list) {
    mainWas = list.length ? { who: trainerKey(), list } : null;
    if (mainWas) store.set('mainWas', mainWas); else store.del('mainWas');
  }
  const mainSets = (reg) => { const S = NS.Game.S; return btMainTeam(reg) === S.team ? S.teamSets : S.link.stash.teamSets; };
  // The saved team in use, null for none. The game makes the saved teams as it first draws them, the main team the first
  // of them and in use
  const mainOn = (reg) => { const sets = mainSets(reg); return sets ? sets.on : 0; };
  const mainTwin = (team, u) => { const G = NS.Game, m = G.getMon(u); return !!m && !team.includes(u) && G.holdsOne(team, m); };
  function mainIn(x, team) {
    const G = NS.Game, out = x.out || [], gone = x.set.filter((u) => !G.getMon(u)), twins = gone.filter((u) => !out.includes(u)).map((u) => x.kin[u]);
    return x.set.every((u) => team.includes(u) || gone.includes(u) || out.includes(u) || mainTwin(team, u)) && team.every((u) => {
      const m = G.getMon(u);
      return x.set.includes(u) || out.includes(u) || m?.caughtAt > x.at || (!!m && !m.shiny && twins.includes(m.id));
    });
  }
  // The one kept that the main team of a region's side is still put in by, of the saved team in use first
  function mainKept(reg) {
    const side = mainSide(reg), team = btMainTeam(reg), on = mainOn(reg), fits = mainAll().filter((x) => x.side === side && mainIn(x, team));
    return fits.find((x) => x.on === on) || fits[0] || null;
  }
  // Who is out of the box: on an expedition, at the Daycare, in a trade
  const mainAway = () => heldMons(false).map((x) => x.m.uid);
  // Notes at every tick who is out, those of the team put in the game took out of it (mainTwin) too, and keeps of those
  // out before the ones that took a place in the team as they came back and those of the team put in that found none. For
  // one not in the main team now, only who of its own is out
  function mainOut() {
    const list = mainAll();
    if (!list.length) return;
    const away = mainAway();
    let changed = false;
    for (const x of list) {
      const had = x.out || [], team = btMainTeam(x.side);
      const out = [...new Set(mainKept(x.side) === x ? [...away, ...x.set.filter((u) => mainTwin(team, u)), ...had.filter((u) => team.includes(u) !== x.set.includes(u))] : [...had, ...away.filter((u) => x.set.includes(u))])];
      if (out.length !== had.length || out.some((u) => !had.includes(u))) { x.out = out; changed = true; }
    }
    if (changed) mainSave(list);
  }
  // Kept for a main team as Apply replaces it by uids, over what was kept for that side with the same saved team in use
  function mainNote(reg, uids, key) {
    const G = NS.Game, team = btMainTeam(reg), x = mainKept(reg), was = x?.was || [...team], side = mainSide(reg);
    if (!x && team.join() === uids.join()) return;
    const kin = { ...x?.kin };
    for (const u of [...was, ...uids]) { const m = G.getMon(u); if (m && !m.shiny) kin[u] = m.id; }
    const on = x ? x.on : mainOn(reg), others = mainAll().filter((y) => (y.side === side ? y.on !== on : G.S.link));
    mainSave(was.length && was.join() !== uids.join() ? [...others, { side, was, set: [...uids], at: Date.now(), kin, on, key, out: mainAway() }] : others);
  }
  // The team to put back: those still in the box, or the one the game kept of two alike, on that side, without one the
  // game no longer lets in beside the others (made a Mega since); none when that is the main team already
  function mainTeam(x, reg) {
    const G = NS.Game, team = [], away = mainAway();
    for (const u of x.was) {
      const m = G.getMon(u) || (away.includes(u) || !x.kin[u] ? null : G.S.mons.find((y) => !y.shiny && y.id === x.kin[u] && G.can(y, 'region', reg) == null));
      if (m && !G.holdsOne(team, m)) team.push(m.uid);
    }
    return team.join() === btMainTeam(reg).join() ? [] : team;
  }
  // The gyms and roaming legends of a main team, in the list of fights given, a page drawing its many cards from one
  const mainFights = (reg, fights = btFights()) => fights.filter((y) => btOnRun(y) && btMainTeam(y.reg) === btMainTeam(reg));
  // What a card offers to put back: on the card its team was put in from, or, once that one is gone (the gym beaten,
  // the legend caught), on the first of its kind left, else of any
  function mainBack(f, fights) {
    const x = btOnRun(f) ? mainKept(f.reg) : null, team = x ? mainTeam(x, f.reg) : [];
    if (!team.length) return null;
    if (f.key !== x.key) {
      const list = mainFights(f.reg, fights);
      if (list.some((y) => y.key === x.key) || (list.find((y) => x.key.startsWith(`${y.kind}:`)) || list[0])?.key !== f.key) return null;
    }
    return { x, team };
  }
  // With none of those left on the side you are on (the last gym beaten), the page offers it on its own, for a day from
  // the first time it does (lone)
  const MAIN_LONE_MS = 24 * 3600e3;
  function mainLone(fights) {
    const x = mainKept(), team = x ? mainTeam(x, x.side) : [];
    if (!team.length || mainFights(undefined, fights).length) return null;
    if (!x.lone) { x.lone = Date.now(); mainSave(mainAll()); }
    return Date.now() - x.lone < MAIN_LONE_MS ? { x, team } : null;
  }
  // The game writes the main team into its saved team in use each time it draws its teams, and with none in use takes the
  // first saved one holding the same team. So the saved team in use at Apply goes back with it, and any other in use now
  // is left as it is, no longer in use.
  function btMainBack(f = null) {
    const G = NS.Game, o = f ? mainBack(f) : mainLone();
    if (!o || btJob) return false;
    const list = btMainTeam(f?.reg), sets = mainSets(f?.reg), { on } = o.x;
    mainSave(mainAll().filter((y) => y !== o.x));
    list.splice(0, list.length, ...o.team);
    if (sets && on !== sets.on) sets.on = null;
    else if (sets && sets.on != null) sets.list[sets.on] = [...o.team];
    G.save();
    try { NS.App.refresh(); } catch {}
    // Each card worked out with this team in place is back to it
    for (const y of mainFights(f?.reg)) {
      const r = btRes[y.key];
      if (r?.was?.uids.join() === o.team.join()) { r.now = r.was; delete r.applied; }
    }
    return true;
  }
  // Puts the best team in as the game's own team pickers do: the fight's team in place (for a gym or a roaming legend,
  // the main team the game sends there, btMainTeam), saved; for Arceus today's pick is marked made too, so the game keeps
  // it rather than putting its own in when its page opens. For a gym planned, its trained team (which: 'trained') can go
  // in instead, to be trained: the team in place then shows as that team plays at its levels now. With bans (Apply bans)
  // the best team's moves set aside are set too (banApply); the queue puts teams in without. A borrowed one goes in only
  // where it can still fight: the team holds it, or its friend can lend it now (btLent, btOffers), and it is borrowed as
  // it goes in, as from the game's team picker; once it has won, or a raid with it has started, the game takes it out of
  // every team for the day. which 'back': the main team as it was put back instead (btMainBack), with no key the one the
  // page offers.
  function btApply(key, which = 'best', bans = false) {
    const G = NS.Game, f = btFights().find((x) => x.key === key), r = btRes[key], pick = which === 'trained' ? r?.trainedNow : r?.best;
    if (which === 'back') return btMainBack(f);
    if (!f || !pick || btJob || btBusy(f)) return false;
    const ban = bans ? pick.ban : null, uids = (ban || pick).uids, cuts = ban?.bans, lent = new Set([...btLent(f), ...btOffers(f)].map((m) => m.uid));
    if (uids.some(btAwaySlot)) return false;
    if (!uids.every((u) => { const m = G.getMon(u); return m && btCan(f, m) && (!m.lent || lent.has(u)); }) || !btFits(f, uids)
      || (f.kind === 'wb' && uids.some((u) => f.used.includes(u))) || (cuts && !banFits(cuts))) { r.stale = true; return false; }
    const list = btOnRun(f) ? btMainTeam(f.reg) : G.eventTeam(f.team);
    if (btOnRun(f)) mainNote(f.reg, uids, key);
    list.splice(0, list.length, ...uids);
    if (f.kind === 'wb') { const wb = (G.S.wb ||= {}); (f.st.two ? (wb.s2 ||= {}) : wb).pick = `${f.st.n}:${f.st.day}`; }
    const set = cuts ? banApply(cuts) : [];
    G.save();
    banTold(set);
    btRaidMemo = null;
    try { NS.App.refresh(); } catch {}
    if (f.kind === 'raid') try { NS.Raids.emit(); } catch {}
    // The team in place when worked out stays known, as it settles which rows the card shows
    if (!('was' in r)) r.was = r.now;
    r.now = { ...(ban?.now || pick) };
    r.applied = which;
    return true;
  }
  // Apply bans for the Battle Tower: its bans (btTowerBans) set once, as the game's moves screen sets them, and saved.
  // Only with no run under way, a run holding the bans its Pokémon held as it started; and only on the box they were
  // worked out on (each holding its own bans, or those to set), else the result is stale
  function btTowerBan(key) {
    const G = NS.Game, f = btFights().find((x) => x.key === key), r = btRes[key], bans = r?.ban?.bans;
    if (!f || !bans || btJob) return false;
    if (G.S.tower?.run?.week === f.week || !banFits(bans)) { r.stale = true; return false; }
    const set = banApply(bans, true);
    G.save();
    banTold(set);
    return true;
  }
  // The search for a fight's kind; a chapter beaten already has nothing to get ready for, so no plan
  const btSearches = { tower: btFloorSearch(btTowerSearch), candy: btFloorSearch(btSearch), bloc: btBlocSearch, raid: btRaidSearch, wb: btWbSearch, gym: btGymPlan };
  const btSearchOf = (f) => (f.kind === 'gym' && !f.next ? null : btSearches[f.kind]) || btFindTeam;
  // What sets how a Pokémon fights: its species, level and rank, its stats at both as the game works them out (whatever
  // zone you are in: a zone caps them) and, apart, the moves set aside
  const btMonKey = (m) => ({ k: [m.id, m.level, m.rank || 0, ...Object.values(NS.Game.statsOf(m, true))].join('/'), ban: strList(m.ban) });
  // Whether a Pokémon of a result's teams, those its card shows, is no longer as it was worked out with (r.keys, by
  // uid). Its moves set aside may also be those the result offers: it shows the chance with them and without
  const btChanged = (r, teams) => [...new Set(teams.flatMap((x) => x?.uids || []))].some((u) => {
    const m = btMon(u), was = r.keys?.get(u), of = r.best?.ban?.bans[u]?.ban;
    if (!m || !was) return !!was;
    const now = btMonKey(m);
    return now.k !== was.k || !(banSame(now.ban, was.ban) || (!!of && banSame(now.ban, of)));
  });
  // The game applies an update of its own between battles: once its boot.js names another build, Update.between()
  // reloads the page or asks to. Its engine calls that hook in the very step that ends a lost zone, Elite, Mega Raid,
  // league or raid fight (the team down, or a stalled Elite fight), and after each floor of the Battle Tower and the
  // Candy Factory, won or not: run in the sandbox, it would act on the real page. A gym lost calls it not, nor do the
  // Pokéblock boss's and Arceus's searches, which play no step. Whether an update waits is the game's own secret, so it
  // is read as the game reads it, only as a search that steps the engine starts: its boot.js, fetched as the game
  // fetches it, naming a build other than the one running and than the one this tab was last reloaded for (the
  // pokecatch.update key of the session). The running build and the CDN are boot.js's globals (window.BUILD,
  // window.CDN), which the game's namespace falls back to; its module table (NS) holds neither. Kept a minute; another
  // build, for good, as the game keeps it. A check that fails lets the search go on, the game's own having failed as well;
  // it is given up after 2 s, as the game's own is, so a stalled request holds up no search or queue step.
  const btSteps = (f) => btZone(f) || f.kind === 'league' || f.kind === 'raid' || f.kind === 'candy' || f.kind === 'tower';
  let btUpd = null;
  async function btUpdateWaits() {
    const build = window.BUILD, cdn = window.CDN;
    if (!build || !cdn) return false;
    if (btUpd && (btUpd.waits || Math.abs(Date.now() - btUpd.at) < 60000)) return btUpd.waits;
    let seen = null;
    const ctl = new AbortController(), cut = setTimeout(() => ctl.abort(), 2000);
    try {
      const res = await fetch(cdn + 'boot.js', { cache: 'no-cache', mode: 'cors', credentials: 'omit', signal: ctl.signal });
      seen = /BUILD\s*=\s*"([0-9a-f]+)"/.exec(res.ok ? await res.text() : '')?.[1] || null;
    } catch {} finally { clearTimeout(cut); }
    if (!seen) return false;
    let reloaded = null;
    try { reloaded = sessionStorage.getItem('pokecatch.update'); } catch {}
    btUpd = { at: Date.now(), waits: seen !== build && seen !== reloaded };
    return btUpd.waits;
  }
  function setBtOut(on) { btOut = on; store.set('btOut', btOut); render(true); }
  // A fight of the list worked out, its result kept (btRes). Of those in the box now, unless the switch counts those out
  // on an expedition too (btOut); how many of them the fight would take were left out (left) is told on its card. The
  // Battle Tower takes them as they are and Arceus none that is out, whatever the switch says. queue: a team the queue
  // puts in at once, by itself: of those in the box, with no bans, and with none borrowed but at a chapter's Mega Raid
  async function btCompute(key, use = {}) {
    const find = () => { const f = btFights().find((x) => x.key === key); return f && !btOff(f) ? f : null; }, asked = btJob ? null : find();
    if (!asked) return null;
    const job = btJob = { key, runs: 0, t0: Date.now(), stop: false };
    const beat = setInterval(() => render(), 500);
    try {
      await simWait(job);
      const update = btSteps(asked) && (await btUpdateWaits());
      await simWait(job);   // the tab may have been hidden while it asked
      // The fight as it is once its search can start: gone or shut in that wait, it has no result
      const f = find();
      if (!f) return job;
      // Those your friends can lend it are for a team you ask for, as a win or a catch uses them up for the day. At a
      // chapter's Mega Raid none does, however often it is won: there the queue borrows by itself too
      const lend = update || (use.queue && f.kind !== 'mch') ? [] : btOffers(f), home = !!use.queue || !btOut;
      const left = home && f.kind !== 'tower' && f.kind !== 'wb' ? btAwayMons().filter((m) => m && !m.lent && btCan(f, m)).length : 0;
      // Read before the search, which plays them as they are now
      const keys = update || f.kind === 'tower' ? null : new Map([...NS.Game.allMons(), ...btAwayMons(), ...btLent(f), ...lend].map((m) => [m.uid, btMonKey(m)]));
      const r = update ? { update: true } : { ...(await btSearchOf(f)(f, job, { ...use, home, lend })), left };
      if (keys && r.best) { const uids = new Set([r.now, r.best, r.best.ban, r.trained].flatMap((x) => x?.uids || [])); r.keys = new Map([...keys].filter(([u]) => uids.has(u))); }
      btRes[key] = r;
    } catch (e) { if (!job.stop) { fault(`fight ${key}`, e); btRes[key] = { failed: true }; } }
    finally { clearInterval(beat); btJob = null; render(true); }
    return job;
  }
  // Every fight of a list worked out in turn, as the list showed them; stopping the one under way stops the rest
  async function btComputeAll(keys) {
    if (btJob || btAll || !keys.length) return;
    const all = btAll = { keys, at: 0 };
    try {
      for (; all.at < keys.length; all.at++) if ((await btCompute(keys[all.at]))?.stop) break;
    } finally { btAll = null; render(true); }
  }

