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
  // [key, chance] pairs for each run, likeliest first, those as likely in the game's order.
  // The tunnels no bay shows or has next now (alike) are one like another to the draws: a world tells them by the order
  // they come in it (#0, #1, …), each standing for any of them as likely. Told by name, twelve tunnels (since v0.6.35)
  // make millions of worlds of a day's runs.
  function ugOdds(st, sends, rounds = []) {
    const themes = st.C.THEMES.map((x) => x.key), bays = ugBays(st);
    const now = new Set(bays.flatMap((x) => [x.slot?.theme, x.next])), named = themes.filter((t) => now.has(t)), alike = themes.filter((t) => !now.has(t));
    const nameless = (t) => t?.[0] === '#';
    // The tunnels a draw can bring in a world, each with how many it stands for: the nameless ones no bay has are one more
    const draw = (w, ...lists) => {
      const had = [...new Set([...w.next, ...w.slot].filter(nameless))], left = alike.length - had.length;
      const all = [...[...named, ...had].map((t) => [t, 1]), ...(left ? [['#new', left]] : [])];
      for (let v = lists.length; v >= 0; v--) {
        const out = new Set(lists.slice(0, v).flat()), can = all.filter(([t]) => !out.has(t));
        if (can.length) return can;
      }
      return all;
    };
    // A world with its nameless tunnels told anew by the order they come in it, and what tells it from the others
    const told = (next, slot, p) => {
      const as = new Map(), tell = (t) => { if (nameless(t) && !as.has(t)) as.set(t, `#${as.size}`); return as.get(t) ?? t; };
      const w = { next: next.map(tell), slot: slot.map(tell), p };
      return [`${w.next}|${w.slot}`, w];
    };
    const count = (can) => can.reduce((s, [, n]) => s + n, 0);
    const others = (w, b) => w.next.map((_, o) => o).filter((o) => o !== b);
    const shown = (w, b) => others(w, b).map((o) => w.slot[o] || w.next[o]).filter(Boolean);
    const nexts = (w, b) => others(w, b).map((o) => w.next[o]).filter(Boolean);
    let worlds = [{ next: bays.map((x) => x.next), slot: bays.map((x) => x.slot?.theme || null), p: 1 }];
    return sends.map((b, k) => {
      const odds = new Map(), after = new Map();
      const add = ([id, w]) => { const had = after.get(id); if (had) had.p += w.p; else after.set(id, w); };
      if (rounds.includes(k)) {
        for (const w of worlds) add(told(w.next, w.slot.map(() => null), w.p));
        worlds = [...after.values()];
        after.clear();
      }
      for (const w of worlds) {
        const mine = w.next[b], clash = mine && others(w, b).some((o) => (w.slot[o] || w.next[o]) === mine && (w.slot[o] || o < b));
        const goes = mine && !clash ? [[mine, 1]] : draw(w, shown(w, b), nexts(w, b)), of = count(goes);
        for (const [go, m] of goes) {
          // One no bay has yet is told apart from another such drawn next
          const th = go === '#new' ? '#go' : go, p = (w.p * m) / of, slot = w.slot.map((x, o) => (o === b ? th : x)), to = { next: w.next, slot };
          for (const t of nameless(th) ? alike : [th]) odds.set(t, (odds.get(t) || 0) + (nameless(th) ? p / alike.length : p));
          const can = draw(to, [th], shown(to, b), nexts(w, b)), all = count(can);
          for (const [nt, n] of can) add(told(w.next.map((x, o) => (o === b ? nt : x)), slot, (p * n) / all));
        }
      }
      worlds = [...after.values()];
      const share = (p) => Math.round(p * 1e6);
      return [...odds].sort((x, y) => share(y[1]) - share(x[1]) || themes.indexOf(x[0]) - themes.indexOf(y[0]));
    });
  }
  // A run's loot is fixed by its number whatever the team (ugLoot): the team only decides how deep it gets, so how much
  // of it comes back. So on known seeds the plan takes every run left today, the k-th from now on S.under.n + k: first
  // the plan's bays (ugPlanned), each to its known tunnel, then the rounds after (ugSends), whose tunnels their bays draw
  // as they leave, so each of those runs is planned in one it may go to, the likeliest by the game's draws (ugOdds) that
  // no other run of its round is planned in. By the time it leaves the tunnel is known and the plan worked out again, so
  // what counts is which Pokémon it keeps for that number: planning over all the tunnels a run may go to, by their
  // chances, takes four times the simulations, and a day brings less than when a part of those goes into wider searches
  // where the tunnel is known (UG_XSEEDS; 160 days played through, planned again each round: 6% more, 1% either way). A
  // three counts on a run by what it brings there (ugRun). Each run gets a three, no Pokémon going twice, to
  // bring the most in all: first each run in turn takes the three bringing the most there of those left (a tunnel's
  // search, ugTunnel); then, while a move gains a common geode's worth at least, the one gaining the most is made, if it
  // still does once its teams play each start floor on their runs: two runs trading teams, or one Pokémon each way (one
  // of the plan's bays among the two, each keeping its bay); two runs of the plan's bays trading bays, keeping their
  // teams or trading them too (the bays wait till all are back, so leave in any order, each on any of their numbers); a
  // run of the plan's bays going from a bay it leaves out (fewer runs left than bays). Then each run that moved searches
  // again among the Pokémon the others leave; UG_DAY rounds at most. So a strong team waits for the run it brings the
  // most on, and a weaker one goes where it does about as well. The later rounds' odds turn on the order the first
  // leaves in, so they are then worked out again; the runs whose tunnels change play again and search again, and trade
  // teams once more, the order now kept. later: the runs after the plan's bays, each with its round, its bay, its
  // tunnel's odds, and its team's floors and geodes by tier on those odds.
  const UG_DAY = 3;
  async function ugDayPlan(st, pool, starts, n0, job) {
    const planned = ugPlanned(st), B = planned.length;
    if (!B) return null;
    const sims = (list) => list.reduce((sum, r) => sum + ugOneX(starts, r.odds ? 1 : 0), 0), least = UG_GEODE * (ugGeodeW()[0] || 1), byUid = new Map(pool.map((p) => [p.mon.uid, p]));
    // Each run left today: its number, its bay, the tunnel it is planned in (th) and, past the first round, those it may
    // go to (odds)
    const runs = Array.from({ length: st.left }, (_, k) => ({ n: n0 + k, bay: planned[k]?.bay ?? null, th: planned[k]?.next ?? null, odds: null, round: 1, team: null }));
    // The bays the plan leaves out, each to its known tunnel
    const spare = ugBays(st).filter((b) => b.next && !planned.some((p) => p.bay === b.bay)).map((b) => ({ bay: b.bay, th: b.next }));
    const lay = () => {
      const { sends, rounds } = ugSends(st, runs.slice(0, B).map((r) => r.bay)), odds = ugOdds(st, sends, rounds);
      let had = [];
      for (let k = B; k < runs.length; k++) {
        if (rounds.includes(k)) had = [];
        const [th] = odds[k].find(([t]) => !had.includes(t)) || odds[k][0];
        had.push(th);
        Object.assign(runs[k], { bay: sends[k], th, odds: odds[k], round: 1 + rounds.filter((i) => i <= k).length });
      }
    };
    // A run's search, by its number and tunnel
    const searches = new Map();
    const search = (r) => {
      const id = `${r.n}|${r.th}`;
      if (!searches.has(id)) searches.set(id, ugTunnel(r.th, pool, starts, [r.n], job, false, r.odds ? 1 : 0));
      return searches.get(id);
    };
    // The Pokémon the other runs take, and those of friends the game lends no more once theirs have gone: one friend
    // lends three a day (since v0.6.312), but offers three more when their list changes after some went
    const taken = (r) => {
      const mons = runs.flatMap((x) => (x !== r && x.team ? x.team.mons : [])), gone = mons.filter((m) => m.lent), out = new Set(mons.map(ugDayId));
      if (gone.length) {
        const free = new Set(lendable('sinnoh', gone).map((m) => m.uid));
        for (const { mon } of pool) if (mon.lent && !free.has(mon.uid)) out.add(mon.uid);
      }
      return out;
    };
    const find = async (r) => { const s = await search(r), got = await s.pick(taken(r)); return got && s.team(got); };
    const settle = async (r, mons) => (await search(r)).team({ ps: mons.map((m) => byUid.get(m.uid)) });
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
            for (const x of list) gain += (await ugSim(x.t.mons, x.th, x.t.start, x.r.n, job)).value - x.r.team.value;
            if (gain >= least && (!best || gain > best.gain)) best = { id, gain, list, s };
          };
          for (let i = 0; i < have.length; i++) for (let j = i + 1; j < have.length; j++) {
            const a = have[i], b = have[j];
            await offer([{ r: a, bay: a.bay, th: a.th, t: b.team }, { r: b, bay: b.bay, th: b.th, t: a.team }]);
            if (mine.includes(a) && mine.includes(b)) for (const [ta, tb] of [[a.team, b.team], [b.team, a.team]]) await offer([{ r: a, bay: b.bay, th: b.th, t: ta }, { r: b, bay: a.bay, th: a.th, t: tb }]);
            // One Pokémon each way, each run keeping its bay and start floor: one a run does about as well without may
            // bring more on another
            if (!movable(a) && !movable(b)) continue;
            const swap = (t, out, into) => t.mons.map((m) => byUid.get((m === out ? into : m).uid));
            for (const p of a.team.mons) for (const q of b.team.mons) {
              const pa = swap(a.team, p, q), pb = swap(b.team, q, p);
              if (ugCanGo(pa) && ugCanGo(pb)) await offer([{ r: a, bay: a.bay, th: a.th, t: { mons: ugLead(pa), start: a.team.start } }, { r: b, bay: b.bay, th: b.th, t: { mons: ugLead(pb), start: b.team.start } }]);
            }
          }
          for (const a of mine) for (const s of spare) await offer([{ r: a, bay: s.bay, th: s.th, t: a.team }], s);
          if (!best) break;
          tried.add(best.id);
          const { list, s } = best, was = list.map((x) => ({ bay: x.r.bay, th: x.r.th, value: x.r.team.value }));
          if (s) [s.bay, s.th] = [list[0].r.bay, list[0].r.th];
          for (const x of list) [x.r.bay, x.r.th] = [x.bay, x.th];
          const got = [];
          for (const x of list) got.push(await settle(x.r, x.t.mons));
          if (got.reduce((sum, t, i) => sum + t.value - was[i].value, 0) < least) {
            list.forEach((x, i) => { [x.r.bay, x.r.th] = [was[i].bay, was[i].th]; });
            if (s) [s.bay, s.th] = [list[0].bay, list[0].th];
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
    lay();
    job.total = job.done + sims(runs);
    for (const r of runs) r.team = await find(r);
    await trade(true);
    if (st.left > B) {
      const was = runs.map((r) => r.th);
      lay();
      const redo = runs.filter((r, k) => r.th !== was[k]);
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
      return { bay: r.bay, th: r.th, k: t ? 0 : null, mons: t?.mons || null, start: t?.start || 1, floors: t?.floors || 0, seed: r.n, sum: t?.sum || null };
    });
    const later = [], told = runs.slice(B).filter((r) => r.team);
    job.total = Math.max(job.total, job.done + told.reduce((sum, r) => sum + r.odds.length, 0));
    for (const { n, round, bay, odds, team } of told) {
      const { mons, start } = team, geodes = [0, 0, 0, 0, 0];
      let floors = 0;
      for (const [th, p] of odds) {
        const r = await ugSim(mons, th, start, n, job);
        floors += p * r.floors;
        r.sum.geodes.forEach((g, i) => { geodes[i] += p * g; });
      }
      later.push({ seed: n, round, bay, odds, mons, start, floors: Math.round(floors), geodes });
    }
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
  // that friend's were (since v0.6.312), with those in a raid counted as gone (raidLent). Its module, asked for the
  // Pokémon first, starts each day's record
  const lentOut = (m) => {
    if (!m?.lent) return false;
    const { Game: G, FriendLend: FL } = NS, fl = G.S.fl, busy = raidLent();
    return !!G.sandbox({ ...G.S, fl: { ...fl, used: { ...fl?.used } } }, () => {
      if (FL.lock(m)) return true;
      for (const u of busy) G.S.fl.used[u] = 1;
      return busy.length && FL.lock(m);
    });
  };
  // Whether a bay's three can still go together: in the PC or still lent, not gone today or on a Candy Factory run
  // (wait: once it ends), allowed in Sinnoh, kept apart by nothing; never one the others left too few Pokémon for
  function ugStepOk(st, x, wait = false) {
    if (!x.mons) return false;
    const G = NS.Game, candy = wait ? new Set() : ugCandy(), mons = x.mons.map((m) => G.getMon(m.uid));
    const allowed = (m) => { try { return G.can(m, 'region', 'sinnoh') == null; } catch { return false; } };
    return !mons.some((m) => !m || st.used[m.uid] || ugRest(st, m) || lentOut(m) || candy.has(m.uid) || !allowed(m)) && ugCanGo(mons.map((mon) => ({ mon })));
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
  // Whether a bay's team is a step's three: in any order, or on a known seed in its own (ugLead)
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
    const uids = x.mons.map((m) => m.uid), god = x.mons.find(ugGod);
    for (const y of ugBays(st)) {
      const team = y.bay === x.bay ? null : G.S.eventTeams?.[ugTeamKey(y.bay)];
      if (Array.isArray(team)) for (let i = team.length - 1; i >= 0; i--) {
        const m = god && G.getMon(team[i]);
        if (uids.includes(team[i]) || (ugGod(m) && !m.shiny === !god.shiny)) team.splice(i, 1);
      }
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
  // floor, time and what it brought, the last UG_LOG_RUNS of them; and its Pokémon as a team (by their uids, in any order,
  // for this trainer) keep that team's deepest floor, with the tunnel, start floor and day of that run, and how many times
  // the team went. What it brought is worked out as it comes back and set to what the game paid once it is collected
  // (ugTook). A Mega Stone from a Supreme Geode goes under the day it was opened. A record from before runs were kept
  // starts them from each team's deepest run; one from before ranks were kept has none (0).
  const UG_LOG_TEAMS = 40, UG_LOG_SEEN = 50, UG_LOG_RUNS = 300;
  // The game day of a time, '' while the game cannot tell
  const ugDayOf = (ms) => { try { const d = NS.Underground.dayKey(ms); return typeof d === 'string' ? d : ''; } catch { return ''; } };
  // What a run brought besides its geodes, each left out while there is none: money m, shards s, items i ({ id: n }),
  // fossils f ({ species: n }, a shiny one's with a trailing *) and the plates new to you p ({ type: tier }). null for a run
  // recorded before they were kept, or a malformed one.
  function ugLootOf(v) {
    const out = {}, plain = (x) => typeof x === 'object' && !Array.isArray(x), ok = (n) => Number.isInteger(n) && n >= 0;
    if (!v || !plain(v)) return null;
    for (const k of ['m', 's']) if (v[k]) { if (!ok(v[k])) return null; out[k] = v[k]; }
    for (const [k, id] of [['i', /^[\w-]+$/], ['f', /^\d+\*?$/], ['p', /^\w+$/]]) {
      const list = plain(v[k] ?? {}) ? Object.entries(v[k] ?? {}) : [['', -1]];
      if (!list.every(([x, n]) => id.test(x) && ok(n) && (k !== 'p' || n < UG_GEODES.length))) return null;
      if (list.length) out[k] = Object.fromEntries(list);
    }
    return out;
  }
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
    out.runs = runs.slice(-UG_LOG_RUNS).map((r) => ({ d: str(r.d), who: str(r.who), k: r.k, mons: mons(r.mons), floors: r.floors, th: str(r.th), from: from(r.from), at: at(r.at), g: geodes(r.g), b: ugLootOf(r.b) }));
    out.stones = (ok && Array.isArray(v.stones) ? v.stones : []).filter((x) => x && typeof x.k === 'string' && typeof x.d === 'string').slice(-UG_LOG_SEEN)
      .map((x) => ({ d: x.d, who: str(x.who), k: x.k, s: x.s === true }));
    return out;
  }
  let ugLog = ugLogOf(store.get('ugLog', null)), ugLogAt = null, ugLootOpen = null;   // the day shown, and the bay or run whose loot shows whole
  // A trainer's runs by the game day they left on, the latest day first, each day's deepest first, with the Mega Stones
  // found that day
  function ugLogDays(who) {
    const by = new Map(), on = (d) => by.get(d) || by.set(d, { d, runs: [], stones: [] }).get(d);
    for (const r of ugLog.runs) {
      const d = r.who === who && (r.d || ugDayOf(r.at));
      if (d) on(d).runs.push(r);
    }
    for (const x of ugLog.stones) if (x.who === who && x.d) on(x.d).stones.push(x);
    const days = [...by.values()].sort((a, b) => (a.d < b.d ? 1 : -1));
    for (const { runs } of days) runs.sort((a, b) => b.floors - a.floors || a.at - b.at);
    return days;
  }
  const ugSlotId = (s) => (s && (typeof s.id === 'string' || typeof s.id === 'number') ? String(s.id) : null);
  // How deep an expedition's result goes as Underground.collect checks it: its floors, within FLOORS and the floors it
  // has times for, cut at the first floor from its start one reached sooner after the one before than its wall allows
  function ugTop(s) {
    const C = UGC(), r = s.res, at = Array.isArray(r.at) ? r.at : [], from = Math.max(1, s.from || 1);
    const gap = (f) => Math.floor(C.FLOOR_EXTRA + (NS.Underground.wallMs(0, from, f) / C.WALL_SLOW[0]) * Math.min(...C.WALL_SLOW) / C.STEP_MS);
    let top = Math.max(0, Math.min(Math.floor(+r.floors || 0), C.FLOORS, at.length));
    for (let f = from; f <= top; f++) if (!(at[f - 1] - (f > from ? at[f - 2] : 0) >= gap(f))) { top = f - 1; break; }
    return top;
  }
  // The floors the game credits an expedition with as it is collected: those reached by the time it was back or
  // recalled (Underground.progress), within its checked result (ugTop). null while it is under way and for a void result
  // (the game hands the day's expedition back)
  function ugFloors(s) {
    const r = s?.res;
    if (!r || !Array.isArray(s.mons) || (!r.floors && r.steps > 2e5)) return null;
    const p = NS.Underground.progress(s), floors = p?.done ? Math.min(p.floor, ugTop(s)) : null;
    return Number.isInteger(floors) && floors >= 0 ? floors : null;
  }
  // The same while it is still in its bay: null too when one of its Pokémon is in the PC already (collecting gives
  // nothing then; a friend's borrowed one never is, though Game.getMon finds it)
  function ugSettled(s) {
    const floors = ugFloors(s);
    return floors == null || s.mons.some((m) => !m?.lent && NS.Game.getMon(m?.uid)) ? null : floors;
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
  // What an expedition pays out as collecting it does (Underground.collect): the loot of the floors it is credited with
  // (sum), each plate of a kind you have already as a geode of its tier and the others yours (p), the geodes with those
  // and with the ones a floor reached for the first time gives (g); Supreme ones only while Mega Evolution is open. had:
  // the plates and floors already yours, which this one adds to.
  function ugBrought(s, floors, had) {
    const sum = ugTally(Array.isArray(s.res?.loot) ? s.res.loot : [], floors), g = [...sum.geodes], p = {};
    for (const x of sum.plates) if (had.plates[x.type] || (had.forms ||= ugPlateForms()).has(NS.FORMS.plateForm(x.type))) g[x.t]++; else had.plates[x.type] = 1, p[x.type] = x.t;
    for (const x of UGC().MILESTONES || []) if (floors >= x.floor && !had.miles[x.floor]) { had.miles[x.floor] = 1; if (x.geode != null) g[x.geode]++; }
    if (!ugMegaOpen()) g[4] = 0;
    return { sum, g, p };
  }
  // That as a run keeps it (ugLootOf), shinies: the species of its fossils that came out shiny
  function ugLoot({ sum, p }, { money, shards, items }, shinies = []) {
    const f = {};
    for (const id of sum.fossils) { const i = shinies.indexOf(id), k = i < 0 ? id : `${id}*`; if (i >= 0) shinies.splice(i, 1); f[k] = (f[k] || 0) + 1; }
    return ugLootOf({ m: money, s: shards, i: items, f, p });
  }
  // What of one thing each of some expeditions was paid, by how much of it came in with them: each its amount, the part of
  // a piece a friend's share leaves drawn up or down as it is collected (ugTimes). When more came than all of them can
  // have been paid, some of it is from elsewhere, and each counts the likeliest.
  function ugShares(came, amounts) {
    const due = amounts.map((n) => (Math.abs(n - Math.round(n)) < 1e-6 ? Math.round(n) : n));
    let up = came - due.reduce((sum, n) => sum + Math.floor(n), 0);
    return up > due.filter((n) => n % 1).length ? due.map(Math.round) : due.map((n) => Math.floor(n) + (n % 1 && up-- > 0 ? 1 : 0));
  }
  // What the Underground brought into the game's own counters (dropCounts) from one reading to the next, for the drops to
  // leave out: money, items and Mega Stones, with the expeditions collected (runs) as the game paid them, and the stones
  // found. The game counts none of it apart, so each is told by what else moved with it:
  // - gems recycled (S.under.recycled) by those gone from S.under.gems, each worth its tier's shards;
  // - an expedition gone from its bay by its own loot, once the money that came in covers it (else it was not paid);
  // - Supreme Geodes opened by the count of them, a stone of MEGA_STONES.KEYS found with them being theirs; how many are
  //   opened since the last with a stone (stoneDry) leaves out those that gave none.
  // The rest of what came in is the chapter's.
  function ugTook(was, now) {
    const G = NS.Game, C = UGC(), U = G.S.under, took = { earned: 0, items: {}, megas: {}, runs: [], stones: [] };
    const came = (id) => Math.max(0, (now.items[id] || 0) - (was.now.items[id] || 0) - (took.items[id] || 0));
    const take = (id, n) => { if (n > 0) took.items[id] = (took.items[id] || 0) + n; };
    let left = (+U.recycled || 0) - was.recycled, shards = 0;
    if (left > 0) {
      const lost = Object.entries(was.gems).map(([k, n]) => [n - (U.gems?.[k] || 0), +C.GEM_SHARDS?.[k.split(':')[1]] || 0]).filter(([n]) => n > 0).sort((a, b) => b[1] - a[1]);
      for (const [n, worth] of lost) { const k = Math.min(n, left); shards += k * worth; left -= k; }
      // Some hidden by gems of their kind got meanwhile: all the shards that came
      take('event-shard', Math.min(came('event-shard'), left > 0 ? Infinity : shards));
    }
    const ids = new Set(U.slots.map(ugSlotId)), paid = [];
    let money = Math.max(0, now.earned - was.now.earned);
    const earned = money;
    for (const s of was.slots) {
      let floors = null;
      try { if (!ids.has(ugSlotId(s))) floors = ugFloors(s); } catch {}
      if (floors == null) continue;
      const got = ugBrought(s, floors, was), by = ugTimes(s), least = Math.floor(got.sum.money * by);
      if (least > money) continue;
      money -= least;
      paid.push({ s, floors, by, ...got });
    }
    if (paid.length) {
      const share = (came, of) => { const got = ugShares(came, paid.map((x) => of(x.sum) * x.by)); return [got, Math.min(came, got.reduce((sum, n) => sum + n, 0))]; };
      const [monies, all] = share(earned, (sum) => sum.money), items = paid.map(() => ({}));
      took.earned = all;
      const [bits, spent] = share(came('event-shard'), (sum) => sum.shards);
      take('event-shard', spent);
      for (const id of new Set(paid.flatMap((x) => Object.keys(x.sum.items)))) {
        const [each, sum] = share(came(id), (x) => x.items[id] || 0);
        take(id, sum);
        each.forEach((n, i) => { if (n) items[i][id] = n; });
      }
      const shinies = paid.some((x) => x.sum.fossils.length) ? (G.S.mons || []).filter((m) => m.shiny && m.where === C.PLACE && +m.caughtAt >= was.at).map((m) => m.id) : [];
      took.runs = paid.map((x, i) => ({ s: x.s, floors: x.floors, g: x.g, b: ugLoot(x, { money: monies[i], shards: bits[i], items: items[i] }, shinies) }));
    }
    let opened = (+U.opened?.[4] || 0) - was.opened;
    if (opened > 0) opened -= Math.max(0, +U.stoneDry || 0);
    for (const [id, n] of Object.entries(now.megas)) {
      const k = id.replace('*', ''), got = C.MEGA_STONES?.KEYS?.includes(k) ? Math.min(opened, n - (was.now.megas[id] || 0)) : 0;
      if (!(got > 0)) continue;
      took.megas[id] = got; opened -= got;
      for (let i = 0; i < got; i++) took.stones.push({ k, s: k !== id });
    }
    return took;
  }
  let ugSeen = null;
  // Reads the bays: puts the expeditions over in the record, and what the ones collected since the last reading and the
  // geodes opened brought (ugTook, returned; null at the first reading). Each reading of the drops takes one (trackDrops),
  // and so just before and just after the game's Collect button acts.
  function ugRecord(now = dropCounts()) {
    const U = NS.Game.S.under, who = trainerKey(), was = ugSeen?.who === who ? ugSeen : null;
    ugSeen = null;
    if (!Array.isArray(U?.slots)) return null;
    ugSeen = { who, at: Date.now(), now, slots: [...U.slots], plates: { ...U.plates }, miles: { ...U.miles }, gems: { ...U.gems }, recycled: +U.recycled || 0, opened: +U.opened?.[4] || 0 };
    const took = was && ugTook(was, now), over = [];
    for (const s of U.slots) {
      const id = ugSlotId(s);
      if (!id || ugLog.seen.includes(id)) continue;
      let floors = null;
      try { floors = ugSettled(s); } catch {}
      if (floors != null) over.push({ s, floors });
    }
    if (!over.length && !took?.runs.length && !took?.stones.length) return took;
    ugLog = ugLogOf(store.get('ugLog', null));   // another tab may have written it since
    // Those of a reading add up: a plate new in one is not new in the next
    const had = { plates: { ...U.plates }, miles: { ...U.miles } };
    let changed = false;
    for (const x of [...(took?.runs || []), ...over]) {
      const { s, floors } = x, id = ugSlotId(s), mons = s.mons.filter((m) => m && m.uid != null && Number.isInteger(m.id) && m.id > 0).slice(0, 3);
      const k = mons.map((m) => String(m.uid)).sort().join('|'), start = Number.isFinite(+s.start) && +s.start > 0 ? +s.start : 0;
      if (!id || !mons.length) continue;
      if (ugLog.seen.includes(id)) {
        // In the record since it came back: now as it was paid
        const run = x.g && ugLog.runs.find((r) => r.who === who && r.k === k && r.at === start);
        if (run) { Object.assign(run, { g: x.g, b: x.b }); changed = true; }
        continue;
      }
      let { g = null, b = null } = x;
      if (!g) try { const got = ugBrought(s, floors, had); g = got.g; b = ugLoot(got, ugPaid(s, got.sum)); } catch {}
      let e = ugLog.teams.find((y) => y.k === k && y.who === who);
      if (!e) ugLog.teams.push((e = { k, who, mons: [], best: -1, runs: 0, th: '', from: 1, at: 0 }));
      e.mons = mons.map((m) => ({ id: m.id, s: !!m.shiny, r: +NS.Game.rankOf?.(m) || 0 }));
      e.runs++;
      const run = { th: typeof s.theme === 'string' ? s.theme : '', from: Math.max(1, Math.floor(+s.from || 1)), at: start };
      if (floors > e.best) Object.assign(e, { best: floors, ...run });
      ugLog.runs.push({ d: ugDayOf(start || undefined), who, k, mons: e.mons, floors, ...run, g, b });
      ugLog.seen.push(id);
      changed = true;
    }
    for (const x of took?.stones || []) { ugLog.stones.push({ d: ugDayOf(), who, ...x }); changed = true; }
    if (!changed) return took;
    ugLog.teams.sort((a, b) => b.best - a.best);
    ugLog = { teams: ugLog.teams.slice(0, UG_LOG_TEAMS), seen: ugLog.seen.slice(-UG_LOG_SEEN), runs: ugLog.runs.slice(-UG_LOG_RUNS), stones: ugLog.stones.slice(-UG_LOG_SEEN) };
    store.set('ugLog', ugLog);
    return took;
  }
