  // ---- The day's plan (known seeds) ----
  // Which bay sends each run left today, the bays going in rounds, a round once every bay of the one before is back: the
  // plan's bays first, in its order, then each bay once a round, in turn, as far as the runs left go. { sends: the bay
  // of each run, rounds: the runs starting a round after the first }
  function ugSends(st, first) {
    const all = ugBays(st).map((b) => b.bay), sends = [...first], rounds = [];
    while (sends.length < st.left && all.length) {
      rounds.push(sends.length);
      for (const b of all) if (sends.length < st.left) sends.push(b);
    }
    return { sends, rounds };
  }
  // Each run's tunnel odds on those sends, by the game's draws. A run goes to its bay's next tunnel, drawn anew first
  // (X) when another bay shows it (its expedition's tunnel, else its next) and is out or comes before it; as it leaves,
  // the game draws the bay's next (H): each tunnel alike of those it is not leaving for, no other bay shows and no
  // other bay has next; when that leaves none, of those it is not leaving for and no other bay shows; then of those it
  // is not leaving for. A bay with no next draws one as it is needed, of those no other bay shows or has next. A bay
  // back shows its expedition's tunnel till it is collected, as every bay is by a run starting a round (rounds).
  // [key, chance] pairs for each run, likeliest first.
  function ugOdds(st, sends, rounds = []) {
    const themes = st.C.THEMES.map((x) => x.key), bays = ugBays(st);
    const draw = (...lists) => {
      for (let v = lists.length; v >= 0; v--) {
        const out = new Set(lists.slice(0, v).flat()), can = themes.filter((t) => !out.has(t));
        if (can.length) return can;
      }
      return [themes[0]];
    };
    const others = (w, b) => w.next.map((_, o) => o).filter((o) => o !== b);
    const shown = (w, b) => others(w, b).map((o) => w.slot[o] || w.next[o]).filter(Boolean);
    const nexts = (w, b) => others(w, b).map((o) => w.next[o]).filter(Boolean);
    let worlds = [{ next: bays.map((x) => x.next), slot: bays.map((x) => x.slot?.theme || null), p: 1 }];
    return sends.map((b, k) => {
      if (rounds.includes(k)) {
        const by = new Map();
        for (const w of worlds) { const id = `${w.next}`, had = by.get(id); if (had) had.p += w.p; else by.set(id, { next: w.next, slot: w.slot.map(() => null), p: w.p }); }
        worlds = [...by.values()];
      }
      const odds = new Map(), after = new Map();
      for (const w of worlds) {
        const mine = w.next[b], clash = mine && others(w, b).some((o) => (w.slot[o] || w.next[o]) === mine && (w.slot[o] || o < b));
        const goes = mine && !clash ? [mine] : draw(shown(w, b), nexts(w, b));
        for (const th of goes) {
          const p = w.p / goes.length, slot = w.slot.map((x, o) => (o === b ? th : x)), can = draw([th], shown({ next: w.next, slot }, b), nexts(w, b));
          odds.set(th, (odds.get(th) || 0) + p);
          for (const nt of can) {
            const next = w.next.map((x, o) => (o === b ? nt : x)), id = `${next}|${slot}`, had = after.get(id);
            if (had) had.p += p / can.length; else after.set(id, { next, slot, p: p / can.length });
          }
        }
      }
      worlds = [...after.values()];
      return [...odds].sort((x, y) => y[1] - x[1]);
    });
  }
  // A run's loot is fixed by its number whatever the team (ugLoot): the team only decides how deep it gets, so how much
  // of it comes back. So on known seeds the plan takes every run left today, the k-th from now on S.under.n + k: first
  // the plan's bays (ugPlanned), each to its known tunnel, then the rounds after (ugSends), each run to the tunnel its
  // bay draws, on the odds the game's draws give it (ugOdds). A three counts on a run by what it brings there (ugRun)
  // on those odds (ugOn). Each run gets a three, no Pokémon going twice, to bring the most in all: first each run in
  // turn takes the three bringing the most there of those left (a tunnel's search, ugTunnel, on its odds); then, while
  // a move gains a common geode's worth at least, the one gaining the most is made, if it still does once its teams
  // play each start floor and order on their runs: two runs trading teams, or one Pokémon each way (one of the plan's
  // bays among the two, each keeping its bay); two runs of the plan's bays trading bays, keeping their teams or trading
  // them too (the bays wait till all are back, so leave in any order, each on any of their numbers); a run of the plan's
  // bays going from a bay it leaves out (fewer runs left than bays). Then each run
  // that moved searches again among the Pokémon the others leave; UG_DAY rounds at most. So a strong team waits for the
  // run it brings the most on, and a weaker one goes where it does about as well (less than a common geode is well
  // within how the odds swing). The later rounds' odds turn on the order the first leaves in, so they are then worked
  // out again; the runs whose odds change play again and search again, and trade teams once more, the order now kept.
  // later: the runs after the plan's bays, each with its round, its bay, its tunnel's odds, and its floors and geodes
  // by tier on those odds.
  const UG_DAY = 3;
  async function ugDayPlan(st, pool, starts, n0, job) {
    const planned = ugPlanned(st), B = planned.length;
    if (!B) return null;
    const one = ugOneX(starts), least = UG_GEODE * (ugGeodeW()[0] || 1), byUid = new Map(pool.map((p) => [p.mon.uid, p]));
    const runs = Array.from({ length: st.left }, (_, k) => ({ n: n0 + k, bay: planned[k]?.bay ?? null, odds: k < B ? [[planned[k].next, 1]] : null, round: 1, team: null }));
    // The bays the plan leaves out, each to its known tunnel
    const spare = ugBays(st).filter((b) => b.next && !planned.some((p) => p.bay === b.bay)).map((b) => ({ bay: b.bay, odds: [[b.next, 1]] }));
    const lay = () => {
      const { sends, rounds } = ugSends(st, runs.slice(0, B).map((r) => r.bay)), odds = ugOdds(st, sends, rounds);
      runs.forEach((r, k) => { if (k >= B) { r.bay = sends[k]; r.odds = odds[k]; r.round = 1 + rounds.filter((i) => i <= k).length; } });
    };
    // A run's search, by its number and odds
    const searches = new Map();
    const search = (r) => {
      const id = `${r.n}|${JSON.stringify(r.odds)}`;
      if (!searches.has(id)) searches.set(id, ugTunnel(r.odds, pool, starts, [r.n], job, false));
      return searches.get(id);
    };
    // The Pokémon the other runs take, and those of friends the game lends no more once theirs have gone: one friend
    // lends three a day (since v0.6.312), but offers three more when their list changes after some went
    const taken = (r) => {
      const mons = runs.flatMap((x) => (x !== r && x.team ? x.team.mons : [])), gone = mons.filter((m) => m.lent), out = new Set(mons.map((m) => m.uid));
      if (gone.length) {
        const free = new Set(lendable('sinnoh', gone).map((m) => m.uid));
        for (const { mon } of pool) if (mon.lent && !free.has(mon.uid)) out.add(mon.uid);
      }
      return out;
    };
    const find = async (r) => { const s = await search(r), got = await s.pick(taken(r)); return got && s.team(got); };
    const settle = async (r, mons) => (await search(r)).team({ ps: mons.map((m) => byUid.get(m.uid)) });
    const on = async (r, odds, t) => (await ugOn(t.mons, odds, t.start, r.n, job)).value;
    const sims = (list) => list.reduce((s, r) => s + one * (r.odds?.length || 1), 0);
    const ids = (t) => t.mons.map((m) => m.uid).join();
    const movable = (r) => r.round === 1;
    const trade = async (reorder) => {
      for (let round = 0; round < UG_DAY; round++) {
        const moved = new Set(), tried = new Set();
        for (;;) {
          const have = runs.filter((r) => r.team), mine = reorder ? have.filter(movable) : [], firsts = have.filter(movable).length;
          const swaps = 9 * (firsts * (have.length - firsts) + (firsts * (firsts - 1)) / 2);
          job.total = Math.max(job.total, job.done + 2 * have.length * have.length + 4 * mine.length * (mine.length + spare.length) + 2 * swaps);
          let best = null;
          // A move: each run's bay, tunnel and team after it, and the spare bay the first trades with
          const offer = async (list, s = null) => {
            const id = list.map((x) => `${x.r.n}:${x.bay}:${ids(x.t)}`).join('|') + (s ? `|${s.bay}` : '');
            if (tried.has(id)) return;
            let gain = 0;
            for (const x of list) gain += (await on(x.r, x.odds, x.t)) - x.r.team.value;
            if (gain >= least && (!best || gain > best.gain)) best = { id, gain, list, s };
          };
          for (let i = 0; i < have.length; i++) for (let j = i + 1; j < have.length; j++) {
            const a = have[i], b = have[j];
            await offer([{ r: a, bay: a.bay, odds: a.odds, t: b.team }, { r: b, bay: b.bay, odds: b.odds, t: a.team }]);
            if (mine.includes(a) && mine.includes(b)) for (const [ta, tb] of [[a.team, b.team], [b.team, a.team]]) await offer([{ r: a, bay: b.bay, odds: b.odds, t: ta }, { r: b, bay: a.bay, odds: a.odds, t: tb }]);
            // One Pokémon each way, each run keeping its bay and start floor: one a run does about as well without may
            // bring more on another
            if (!movable(a) && !movable(b)) continue;
            for (const p of a.team.mons) for (const q of b.team.mons) {
              const ta = a.team.mons.map((m) => (m === p ? q : m)), tb = b.team.mons.map((m) => (m === q ? p : m));
              if (ugCanGo(ta.map((mon) => ({ mon }))) && ugCanGo(tb.map((mon) => ({ mon })))) await offer([{ r: a, bay: a.bay, odds: a.odds, t: { mons: ta, start: a.team.start } }, { r: b, bay: b.bay, odds: b.odds, t: { mons: tb, start: b.team.start } }]);
            }
          }
          for (const a of mine) for (const s of spare) await offer([{ r: a, bay: s.bay, odds: s.odds, t: a.team }], s);
          if (!best) break;
          tried.add(best.id);
          const { list, s } = best, was = list.map((x) => ({ bay: x.r.bay, odds: x.r.odds, value: x.r.team.value }));
          if (s) [s.bay, s.odds] = [list[0].r.bay, list[0].r.odds];
          for (const x of list) [x.r.bay, x.r.odds] = [x.bay, x.odds];
          const got = [];
          for (const x of list) got.push(await settle(x.r, x.t.mons));
          if (got.reduce((sum, t, i) => sum + t.value - was[i].value, 0) < least) {
            list.forEach((x, i) => { [x.r.bay, x.r.odds] = [was[i].bay, was[i].odds]; });
            if (s) [s.bay, s.odds] = [list[0].bay, list[0].odds];
            continue;
          }
          list.forEach((x, i) => { x.r.team = got[i]; moved.add(x.r); });
        }
        if (!moved.size) return;
        job.total = Math.max(job.total, job.done + sims([...moved]));
        for (const r of moved) {
          const t = await find(r);
          if (t && t.value > r.team.value) r.team = t;
        }
      }
    };
    job.total = job.done + sims(runs.slice(0, B)) + 2 * (st.left - B) * one;
    for (const [k, r] of runs.entries()) {
      if (k === B) { lay(); job.total = Math.max(job.total, job.done + sims(runs.slice(B))); }
      r.team = await find(r);
    }
    await trade(true);
    if (st.left > B) {
      const was = runs.map((r) => JSON.stringify(r.odds));
      lay();
      const redo = runs.filter((r, k) => JSON.stringify(r.odds) !== was[k]);
      if (redo.length) {
        job.total = Math.max(job.total, job.done + sims(redo));
        for (const r of redo) {
          if (r.team) r.team = await settle(r, r.team.mons);
          const t = await find(r);
          if (t && (!r.team || t.value > r.team.value)) r.team = t;
        }
        await trade(false);
      }
    }
    const steps = runs.slice(0, B).map((r) => {
      const t = r.team;
      return { bay: r.bay, th: r.odds[0][0], k: t ? 0 : null, mons: t?.mons || null, start: t?.start || 1, floors: t?.floors || 0, seed: r.n, sum: t?.sum || null };
    });
    const later = runs.slice(B).filter((r) => r.team).map((r) => ({ seed: r.n, round: r.round, bay: r.bay, odds: r.odds, mons: r.team.mons, start: r.team.start, floors: r.team.floors, geodes: r.team.geodes }));
    return { steps, later };
  }
  // The plan's bays still to send, at most as many as the runs left today. A bay leaves the plan once it has gone since
  // the plan was worked out (it holds an expedition it did not hold then, or its next tunnel is not the one planned);
  // since says an expedition has left since, and so a bay has drawn a tunnel the plan does not know. On known seeds the
  // steps left keep the numbers they were worked out on while the expeditions leave in the plan's order; one leaving out
  // of it moves them (moved), and so the runs of all those after it. changed: one of the Pokémon still to go has levelled
  // up, evolved or had its moves or tastes changed since, so its runs are no longer the ones worked out.
  function ugLive(st) {
    const out = { steps: [], by: new Map(), more: 0, since: false, moved: false, changed: false }, plan = ugBest?.plan;
    if (!plan || ugBest.day !== st.day) return out;
    const had = new Set(ugBest.ids || []), next = new Map(ugBays(st).map((b) => [b.bay, b.next]));
    out.since = st.slots.some((s) => !had.has(ugSlotId(s)));
    const gone = (x) => next.get(x.bay) !== x.th || st.slots.some((s) => s.bay === x.bay && !had.has(ugSlotId(s)));
    for (const x of plan.steps) {
      if (out.steps.length >= st.left || gone(x)) continue;
      out.steps.push(x);
      out.by.set(x.bay, x);
    }
    out.more = Math.max(0, st.left - out.steps.length);
    const n = ugSeedNext(st), togo = [...out.steps, ...(plan.later || []).filter((h) => h.seed >= n)];
    if (ugBest.n != null) out.moved = out.steps.some((x, i) => x.seed !== n + i);
    out.changed = togo.some((x) => x.mons?.some(({ uid }) => { const m = NS.Game.getMon(uid); return !!m && ugBest.keys.get(uid) !== ugMonKey(m); }));
    return out;
  }
  // The plan's bays still to send, by bay
  const ugPlanOf = (st) => ugLive(st).by;
  // Whether a friend's Pokémon cannot be borrowed today any more, by the game's own rule: it was already, or three of
  // that friend's were (since v0.6.312). Its module, asked for the Pokémon first, starts each day's record
  const lentOut = (m) => !!m?.lent && !!NS.FriendLend.lock(m);
  // Whether a bay's three can still go together: in the PC or still lent, not gone today or on a Candy Factory run
  // (wait: once it ends), allowed in Sinnoh, kept apart by nothing; never one the others left too few Pokémon for
  function ugStepOk(st, x, wait = false) {
    if (!x.mons) return false;
    const G = NS.Game, candy = wait ? new Set() : ugCandy(), mons = x.mons.map((m) => G.getMon(m.uid));
    const allowed = (m) => { try { return G.can(m, 'region', 'sinnoh') == null; } catch { return false; } };
    return !mons.some((m) => !m || st.used[m.uid] || lentOut(m) || candy.has(m.uid) || !allowed(m)) && ugCanGo(mons.map((mon) => ({ mon })));
  }
  // The plan's bays that send now: each free now (or back) whose three can still go, whatever the others do; on known
  // seeds, as each leaves on its number, only those first in the order to send them
  const ugGoNow = (st, bays, live) => {
    const now = (x) => { const b = bays.find((y) => y.bay === x.bay); return !!b && !(b.slot && !b.prog?.done) && ugStepOk(st, x); };
    if (live.steps[0]?.seed == null) return live.steps.filter(now);
    const go = [];
    for (const x of live.steps) { if (!now(x)) break; go.push(x); }
    return go;
  };
  // ---- Apply: a bay's planned team put in it, as the Underground screen's team picker does; never sent ----
  // A bay's team lives in the save (S.eventTeams['under:<bay>']), a Pokémon in one bay's team at most. Only Apply goes
  // through Game.eventTeam, which makes the team in the save when missing; anything shown reads S.eventTeams. Its start
  // floor lives in that screen, which reads pc-ug-from as the game loads and keeps it in hand: so it is picked through
  // the screen's own start-floor picker, at once while the screen is on the page, else once it is (ugFromSync).
  const ugTeamKey = (bay) => `under:${bay}`;
  // A bay's team as the save holds it, read only
  const ugTeamOf = (bay) => { const team = NS.Game.S.eventTeams?.[ugTeamKey(bay)]; return Array.isArray(team) ? team : []; };
  // The start floor the game sends a bay from: the screen's pick for it, as saved, while still open to you
  function ugFromOf(st, bay) {
    let from = 1;
    try { from = +JSON.parse(localStorage.getItem('pc-ug-from'))?.[bay] || 1; } catch {}
    return ugStarts(st).includes(from) ? from : 1;
  }
  // Whether a bay's team is a step's three: in any order, or on a known seed in its own (who leads each fight)
  function ugHolds(x) {
    const team = ugTeamOf(x.bay);
    return team.length === x.mons.length && (x.seed != null ? x.mons.every((m, i) => team[i] === m.uid) : x.mons.every((m) => team.includes(m.uid)));
  }
  // Start floors Apply could not pick yet, by bay (the Underground screen was not on the page): each is picked once, as
  // the screen shows, so a floor picked there after stays
  const ugFromWant = new Map();
  // Picks a bay's start floor through the screen's own picker, which saves it and draws the screen again (a floor it
  // does not offer is left); false while the screen is not on the page
  function ugPickFrom(st, bay, start) {
    const pick = document.querySelector(`#ug-root select[data-ug-from="${bay}"]`);
    if (!pick) return false;
    if (ugFromOf(st, bay) !== start && [...pick.options].some((o) => +o.value === start)) {
      pick.value = String(start);
      pick.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return true;
  }
  // Puts a bay's planned team in it when the bay is free or back and its three can still go together
  function ugApply(bay) {
    const G = NS.Game, st = ugState(), x = st && ugLive(st).by.get(bay);
    const b = x?.mons && ugBays(st).find((y) => y.bay === x.bay);
    if (!b || (b.slot && !b.prog?.done) || !ugStepOk(st, x)) return false;
    const uids = x.mons.map((m) => m.uid);
    for (const y of ugBays(st)) {
      const team = y.bay === x.bay ? null : G.S.eventTeams?.[ugTeamKey(y.bay)];
      if (Array.isArray(team)) for (let i = team.length - 1; i >= 0; i--) if (uids.includes(team[i])) team.splice(i, 1);
    }
    const team = G.eventTeam(ugTeamKey(x.bay));
    team.splice(0, team.length, ...uids);
    G.save();
    // Its start floor: now on the Underground screen, else once that is on the page
    ugFromWant.delete(x.bay);
    if (!ugPickFrom(st, x.bay, x.start) && ugFromOf(st, x.bay) !== x.start) ugFromWant.set(x.bay, x.start);
    try { NS.App.refresh(); } catch {}
    return true;
  }
  // Each start floor Apply left to pick, as the Underground screen shows (on each look); dropped once its bay is out,
  // holds another team or is planned from another floor
  function ugFromSync() {
    if (!ugFromWant.size) return;
    const st = ugState(), live = st && ugLive(st);
    for (const [bay, start] of [...ugFromWant]) {
      const x = live?.by.get(bay), b = x?.mons && ugBays(st).find((y) => y.bay === bay);
      if (!b || (b.slot && !b.prog?.done) || x.start !== start || !ugHolds(x) || ugPickFrom(st, bay, start)) ugFromWant.delete(bay);
    }
  }
  // ---- A free bay's team as it stands, on the run it leaves on (known seeds) ----
  // The run the team in a free bay's picker makes, from the start floor picked for it, on the number it leaves on: a
  // bay of the plan's on its step's, as the plan's bays go in its order (the k-th of them on S.under.n + k - 1), any
  // other as the next to leave. Played in the background once for what sets it (the three in their order and stats,
  // the tunnel, the start floor, the number), one at a time, and drawn once known, with its number (n). null while it
  // is worked out or cannot go. EXP gained on the way to the next level moves a run too, as they level up on it: it is
  // played again, the last one shown until then. A team with a friend's Pokémon is played while there is the port
  // (ugPlay).
  const ugNextRuns = new Map();
  let ugNextBusy = false;
  function ugNextRun(st, b) {
    if (!ugSeeded() || b.slot || !b.next) return null;
    const uids = ugTeamOf(b.bay), mons = uids.map((u) => NS.Game.getMon(u));
    if (uids.length !== (+st.C.TEAM || 3) || mons.some((m) => !m || (m.lent && !ugPort())) || !ugStepOk(st, { mons })) return null;
    const live = ugLive(st), x = live.moved ? null : live.by.get(b.bay);
    const from = ugFromOf(st, b.bay), n = x?.seed != null ? x.seed : ugSeedNext(st);
    const key = `${mons.map(ugMonKey).join(',')}|${b.next}|${from}|${n}|${st.day}`, xp = mons.map((m) => +m.xp || 0).join(), had = ugNextRuns.get(key);
    if (had?.xp === xp || ugNextBusy || simHeld()) return had?.run || null;
    ugNextBusy = true;
    (async () => {
      await ugTask();
      // None may be played now (the tab hidden meanwhile): left for a later look
      if (!simHeld()) {
        let run = null;
        try {
          const r = await ugPlay(mons, NS.Underground.themeOf(b.next), from, n);
          run = { ...ugRun(r, Math.max(0, Math.floor(+r?.floors || 0)), from, mons.find((m) => m.lent)), start: from, n };
        } catch (e) { fault('expedition', e); }
        if (ugNextRuns.size > 30) ugNextRuns.clear();
        ugNextRuns.set(key, { run, xp });
      }
      ugNextBusy = false;
      if (tab === 'mine') render();
    })();
    return had?.run || null;
  }
  // ---- Mining record: every expedition by the game day it left on, and each team's deepest ----
  // An expedition counts once it is over (back, or recalled), by its id, with the floors the game credits it as it is
  // collected (ugSettled). It is kept as a run under the game day it left on (Underground.dayKey: days turn at midnight
  // Paris time, as the day's expeditions do) with its Pokémon (each with the rank it went at), floors, tunnel, start
  // floor and time, the last UG_LOG_RUNS of them; and its Pokémon as a team (by their uids, in any order, for this
  // trainer) keep that team's deepest floor, with the tunnel, start floor and day of that run, and how many times the
  // team went. Collecting takes it out of its bay, so it is read on each look and once more just before the game's
  // Collect button acts. A record from before runs were kept starts them from each team's deepest run; one from before
  // ranks were kept has none (0).
  const UG_LOG_TEAMS = 40, UG_LOG_SEEN = 50, UG_LOG_RUNS = 300;
  // The game day of a time, '' while the game cannot tell
  const ugDayOf = (ms) => { try { const d = NS.Underground.dayKey(ms); return typeof d === 'string' ? d : ''; } catch { return ''; } };
  function ugLogOf(v) {
    const ok = !!v && typeof v === 'object' && Array.isArray(v.teams) && Array.isArray(v.seen), int = (x, min) => Number.isInteger(x) && x >= min;
    const str = (x) => (typeof x === 'string' ? x : ''), monsOk = (ms) => Array.isArray(ms) && ms.length > 0 && ms.every((m) => m && int(m.id, 1));
    const mons = (ms) => ms.slice(0, 3).map((m) => ({ id: m.id, s: m.s === true, r: int(m.r, 0) ? m.r : 0 })), from = (x) => (int(x, 1) ? x : 1), at = (x) => (Number.isFinite(x) ? x : 0);
    // The geodes a run brought, by tier as UG_GEODES counts them; none kept for a run recorded before they were
    const geodes = (g) => (Array.isArray(g) && g.length === UG_GEODES.length && g.every((n) => int(n, 0)) ? [...g] : null);
    const teams = ok ? v.teams.filter((e) => e && typeof e.k === 'string' && monsOk(e.mons) && int(e.best, 0) && int(e.runs, 1)) : [];
    const out = {
      teams: teams.slice(0, UG_LOG_TEAMS).map((e) => ({ k: e.k, who: str(e.who), mons: mons(e.mons), best: e.best, runs: e.runs, th: str(e.th), from: from(e.from), at: at(e.at) })),
      seen: ok ? v.seen.filter((x) => typeof x === 'string').slice(-UG_LOG_SEEN) : [],
    };
    // A run read before the game is up may have no day yet: ugLogDays asks again
    const runs = !ok ? [] : Array.isArray(v.runs) ? v.runs.filter((r) => r && typeof r.k === 'string' && monsOk(r.mons) && int(r.floors, 0))
      : out.teams.filter((e) => e.at > 0).sort((a, b) => a.at - b.at).map((e) => ({ d: ugDayOf(e.at), who: e.who, k: e.k, mons: e.mons, floors: e.best, th: e.th, from: e.from, at: e.at }));
    out.runs = runs.slice(-UG_LOG_RUNS).map((r) => ({ d: str(r.d), who: str(r.who), k: r.k, mons: mons(r.mons), floors: r.floors, th: str(r.th), from: from(r.from), at: at(r.at), g: geodes(r.g) }));
    return out;
  }
  let ugLog = ugLogOf(store.get('ugLog', null)), ugLogAt = null;
  // A trainer's runs by the game day they left on, the latest day first, each day's deepest first
  function ugLogDays(who) {
    const by = new Map();
    for (const r of ugLog.runs) {
      const d = r.who === who && (r.d || ugDayOf(r.at));
      if (d) by.set(d, [...(by.get(d) || []), r]);
    }
    return [...by].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([d, runs]) => ({ d, runs: runs.sort((a, b) => b.floors - a.floors || a.at - b.at) }));
  }
  const ugSlotId = (s) => (s && (typeof s.id === 'string' || typeof s.id === 'number') ? String(s.id) : null);
  // How deep an expedition's result goes as Underground.collect checks it: its floors, within FLOORS and the floors it
  // has times for, cut at the first floor from its start one reached sooner after the one before than a wall allows
  function ugTop(s) {
    const C = UGC(), r = s.res, at = Array.isArray(r.at) ? r.at : [], from = Math.max(1, s.from || 1);
    const gap = Math.floor(C.FLOOR_EXTRA + (NS.Underground.wallMs(0, from) / C.WALL_SLOW[0]) * Math.min(...C.WALL_SLOW) / C.STEP_MS);
    let top = Math.max(0, Math.min(Math.floor(+r.floors || 0), C.FLOORS, at.length));
    for (let f = from; f <= top; f++) if (!(at[f - 1] - (f > from ? at[f - 2] : 0) >= gap)) { top = f - 1; break; }
    return top;
  }
  // The floors the game credits an expedition with as it is collected: those reached by the time it was back or
  // recalled (Underground.progress), within its checked result (ugTop). null while it is under way, for a void result
  // (the game hands the day's expedition back) and when one of its Pokémon is in the PC already (collecting gives
  // nothing then; a friend's borrowed one never is, though Game.getMon finds it).
  function ugSettled(s) {
    const r = s?.res;
    if (!r || !Array.isArray(s.mons) || (!r.floors && r.steps > 2e5)) return null;
    const p = NS.Underground.progress(s);
    if (!p?.done || s.mons.some((m) => !m?.lent && NS.Game.getMon(m?.uid))) return null;
    const floors = Math.min(p.floor, ugTop(s));
    return Number.isInteger(floors) && floors >= 0 ? floors : null;
  }
  // The fossils' next shiny. An expedition's fossils are revived as it is collected, in the order of its floors, each
  // taking the next number of the save's fossil count (Game.nextFossil, which counts as it reads: S.fossilN from 0).
  // fixedRoll('fossil', n) under the shiny rate of the fossil's region (Game.shinyRate: doubled once that region's
  // Pokédex is complete; no berry counts) makes it shiny, so which revival from now is the next shiny is known: for
  // each rate among the regions whose fossils can come (the loot pool's and those of the expeditions out), the highest
  // first. What the expeditions out bring back comes first, in the order they are collected: all the floors they get
  // to, those the game credits once back (none when collecting gives nothing: ugSettled).
  const FOSSIL_SCAN = 50000, fossilCache = new Map();
  function fossilShiny(st) {
    const G = NS.Game;
    if (typeof G.fixedRoll !== 'function') return null;
    const out = st.slots.flatMap((s) => {
      if (!s.res || !Array.isArray(s.res.loot)) return [];
      let floors = 0;
      try { floors = NS.Underground.progress(s)?.done ? ugSettled(s) ?? 0 : ugTop(s); } catch {}
      return s.res.loot.slice(0, floors).flat().filter((x) => x?.k === 'fossil');
    });
    let pool = [];
    try { pool = ugLootPool().items.filter((x) => x.kind === 'fossil').flatMap((x) => x.of); } catch {}
    const byRate = new Map();
    for (const reg of new Set([...pool, ...out].map((x) => x.reg))) { const r = shinyBase(reg); if (r > 0) byRate.set(r, [...(byRate.get(r) || []), reg]); }
    const n = Number.isFinite(G.S.fossilN) ? G.S.fossilN : 0, who = trainerKey();
    const groups = [...byRate].sort((a, b) => b[0] - a[0]).map(([rate, regs]) => {
      const key = `${who}|${n}|${rate}`;
      if (!fossilCache.has(key)) {
        let k = null;
        try { for (let i = 0; i < FOSSIL_SCAN; i++) if (G.fixedRoll('fossil', n + i) < rate) { k = i + 1; break; } } catch {}
        if (fossilCache.size > 30) fossilCache.clear();
        fossilCache.set(key, k);
      }
      return { rate, regs, k: fossilCache.get(key) };
    }).filter((x) => x.k);
    return groups.length ? { n, out: out.length, groups } : null;
  }
  // The geodes an expedition pays out as collecting it does (Underground.collect): those of the floors it is credited
  // with, and each plate of a kind you have already as a geode of its tier; Mega ones only while Mega Evolution is open
  function ugGeodesOf(s, floors) {
    const G = NS.Game, U = G.S.under || {}, sum = ugTally(Array.isArray(s.res?.loot) ? s.res.loot : [], floors), g = [...sum.geodes];
    for (const p of sum.plates) if (U.plates?.[p.type] || G.owns(NS.FORMS?.plateForm(p.type))) g[p.t]++;
    if (!ugMegaOpen()) g[4] = 0;
    return g;
  }
  function ugRecord() {
    const slots = NS?.Game?.S?.under?.slots;
    if (!Array.isArray(slots)) return;
    const over = [];
    for (const s of slots) {
      const id = ugSlotId(s);
      if (!id || ugLog.seen.includes(id)) continue;
      let floors = null;
      try { floors = ugSettled(s); } catch {}
      if (floors != null) over.push({ s, id, floors });
    }
    if (!over.length) return;
    ugLog = ugLogOf(store.get('ugLog', null));   // another tab may have written it since
    const who = trainerKey();
    let changed = false;
    for (const { s, id, floors } of over) {
      const mons = s.mons.filter((m) => m && m.uid != null && Number.isInteger(m.id) && m.id > 0).slice(0, 3);
      if (ugLog.seen.includes(id) || !mons.length) continue;
      const k = mons.map((m) => String(m.uid)).sort().join('|');
      let e = ugLog.teams.find((x) => x.k === k && x.who === who);
      if (!e) ugLog.teams.push((e = { k, who, mons: [], best: -1, runs: 0, th: '', from: 1, at: 0 }));
      e.mons = mons.map((m) => ({ id: m.id, s: !!m.shiny, r: +NS.Game.rankOf?.(m) || 0 }));
      e.runs++;
      const run = { th: typeof s.theme === 'string' ? s.theme : '', from: Math.max(1, Math.floor(+s.from || 1)), at: Number.isFinite(+s.start) && +s.start > 0 ? +s.start : 0 };
      if (floors > e.best) Object.assign(e, { best: floors, ...run });
      let g = null;
      try { g = ugGeodesOf(s, floors); } catch {}
      ugLog.runs.push({ d: ugDayOf(run.at || undefined), who, k, mons: e.mons, floors, ...run, g });
      ugLog.seen.push(id);
      changed = true;
    }
    if (!changed) return;
    ugLog.teams.sort((a, b) => b.best - a.best);
    ugLog = { teams: ugLog.teams.slice(0, UG_LOG_TEAMS), seen: ugLog.seen.slice(-UG_LOG_SEEN), runs: ugLog.runs.slice(-UG_LOG_RUNS) };
    store.set('ugLog', ugLog);
  }

