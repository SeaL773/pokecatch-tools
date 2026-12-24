  // ---- The best team by the core ----
  // The core (btCore) plays a run about a hundred times as fast as the port, so the whole box is tried, not only those
  // rated highest. A search on it knows the Pokémon by their places in a list its caller has: units, those it may take.
  // A run is weighed by how it ends, as the chance to win of a team that ends one so: by the health left (up) or how
  // far it fell short (down), measured on some two million runs of teams near the best. So 4 runs tell a team winning
  // easily from one scraping through, where both win them all. From BT_HUNT_SURE runs on half of it is the runs won.
  //   first, few: the runs of each Pokémon in each place of the best, and of one that only one place takes
  //   keep: how many of them go on
  //   cuts: a race of teams: how many go on after how many runs
  //   rounds, pairs: the rounds of swaps at most, and how many pairs of good swaps are made together in one
  //   ends: the last race: how many of the best teams played, then its cuts
  //   pace: what the time a run takes weighs in a fight won again and again; a tenth of it in any other
  //   lent, out, cost: what a friend's Pokémon has to bring to go in, one out, and the one taking the most training
  const BT_HUNT = {
    first: 4, few: 12, keep: 30, cuts: [[60, 4], [16, 24], [5, 96], [1, 400]], rounds: 8, pairs: 20, ends: [8, [[4, 600], [1, 1600]]],
    up: 0.066, down: 0.09, pace: 0.05, lent: 0.01, out: 0.004, cost: 0.01,
  };
  // The runs it plays are apart from any other's: from BT_HUNT_AT on
  const BT_HUNT_SURE = 96, BT_HUNT_AT = 10000;
  // The runs the chances are shown on by the core, and how much worse than another team on them one counts as good
  const BT_CORE_FINAL = 500, BT_LEVEL = 0.01;
  // The teams a search plays, each known by its Pokémon whatever their order (at), with what its runs came to so far:
  // how many (n), what they are worth (s), those won (w), how far they got (far), the health left at their ends, or below
  // none the way left (edge), the steps they took, and what taking the team costs (less). play plays teams on n runs from
  // one on; more, each of some up to m runs. legal tells which two may go together, room whether a whole team may
  function btField({ nodes, legal, room = null, less, play }) {
    const { up, down } = BT_HUNT, seen = new Map(), swap = (t, i, u) => t.map((x, j) => (j === i ? u : x));
    const takes = (t, i, u) => t.every((x, j) => x !== u && (j === i || legal(x, u))) && (!room || room(i < 0 ? [...t, u] : swap(t, i, u)));
    const at = (t) => {
      const k = [...t].sort((a, b) => a - b).join();
      return seen.get(k) || seen.set(k, { t, n: 0, s: 0, w: 0, far: 0, edge: 0, steps: 0, less: less(t) }).get(k);
    };
    const more = async (xs, m) => {
      const by = new Map();
      for (const x of xs) if (x.n < m) (by.get(x.n) || by.set(x.n, new Set()).get(x.n)).add(x);
      for (const [from, some] of by) {
        const list = [...some], got = await play(list.map((x) => x.t), from, m - from);
        for (const [k, x] of list.entries()) {
          for (const r of got[k]) {
            const e = r.win ? r.left : -Math.min(1, (1 - r.prog) * nodes);
            x.s += 1 / (1 + Math.exp(-e / (r.win ? up : down)));
            x.w += +r.win; x.far += r.prog; x.edge += e; x.steps += r.steps;
          }
          x.n = m;
        }
      }
    };
    // What each of some brings a team, the best first: the team with each in each place (by val, on one runs), evened out
    // by what the place costs whoever takes it. One that only one place takes (a legend, most often), on lone runs, is
    // rated by what that place costs too
    const rate = async (t, units, val, one, lone) => {
      const tries = [], per = new Map(), cost = t.map(() => 0), worth = new Map(), mean = (list, of) => (list.length ? list.reduce((s, q) => s + of(q), 0) / list.length : 0);
      for (const u of units) {
        const list = [...t.keys()].filter((i) => takes(t, i, u)).map((i) => ({ i, u, x: at(swap(t, i, u)) }));
        if (list.length) { per.set(u, list); worth.set(u, 0); tries.push(...list); }
      }
      await more([...per.values()].filter((l) => l.length === 1).map((l) => l[0].x), lone);
      await more(tries.map((q) => q.x), one);
      for (let k = 0; k < 6; k++) {
        for (const [u, list] of per) worth.set(u, mean(list, (q) => val(q.x) - cost[q.i]));
        for (const i of t.keys()) cost[i] = mean(tries.filter((q) => q.i === i), (q) => val(q.x) - worth.get(q.u));
      }
      return [...per].map(([u, l]) => [u, worth.get(u) + (l.length === 1 ? cost[l[0].i] : 0)]).sort((a, b) => b[1] - a[1]);
    };
    return { seen, swap, takes, at, more, rate };
  }
  // The best team found: the starts given and the strongest by matchup (value) and by stats (stat), with and without
  // legends, race; then each of the units is tried in each place of the best (rate), and those that do most for it are
  // swapped in, one or two at a time, for as long as a swap does better (climb). A fight won again and again (farmed)
  // also tries a Pokémon less, which can be faster. In any other, what each brings is asked again of the team that came
  // of it, and the best teams played race once more, on enough runs to tell close ones apart; it ends with a team winning
  // every run that costs nothing, or, with thrift, any such team. tax: what the cost of a team weighs. late: no more
  // rounds; tell: about how many runs are left.
  async function btHunt({ seen, swap, takes, at, more, rate }, { units, size, starts, legend, value, stat, tax = 1, farmed, thrift, late, tell }) {
    const { first, few, keep, cuts, rounds, pairs, ends, pace } = BT_HUNT, last = cuts[cuts.length - 1][1];
    // What a team is worth: its runs, a little for how far they get, all of it while none wins (lost), less the time they
    // take and what its Pokémon cost
    const slow = farmed ? pace : pace / 10;
    let lost = false;
    const val = (x) => ((x.n < BT_HUNT_SURE ? x.s : (x.s + x.w) / 2) + (lost ? 1 : 0.02) * x.far - slow * x.w * Math.log(x.steps / x.n)) / x.n - tax * x.less;
    const best = (xs, k) => xs.sort((a, b) => val(b) - val(a)).slice(0, k);
    const race = async (teams, stages) => {
      let xs = [...new Set(teams.map(at))];
      for (const [k, m] of stages) { await more(xs, m); xs = best(xs, k); }
      return xs;
    };
    const enough = (x) => !farmed && x.w === x.n && (thrift || !x.less);
    const by = (v) => [...units].sort((a, b) => v[b] - v[a]), rank = by(value), strong = by(stat), plain = (list) => list.filter((u) => !legend[u]);
    const fill = (from) => { const t = []; for (const u of [...from, ...rank]) if (t.length < size && takes(t, -1, u)) t.push(u); return t; };
    // About what a round of swaps plays, and what each brings
    const round = cuts.reduce((s, [, m], i) => s + (i ? cuts[i - 1][0] * (m - cuts[i - 1][1]) : (keep * size + pairs) * m), 0), whole = units.length * size * first;
    tell((farmed ? 1 : 2) * (whole + 2 * round));
    let [top] = await race([...starts, ...[rank, strong, plain(rank), plain(strong)].map(fill)], [[2, 16], [1, 64]]);
    if (enough(top)) { await more([top], last); if (enough(top)) return top.t; }
    lost = !top.w;
    const good = async (x) => (await rate(x.t, units, val, first, few)).slice(0, keep).map(([u]) => u);
    const climb = async (x, cands, times, then) => {
      for (let r = 0; r < times && !late() && !enough(x); r++) {
        tell((r + 1 < times ? 2 : 1) * round + then);
        const t = x.t, ones = t.flatMap((_, i) => cands.filter((u) => takes(t, i, u)).map((u) => ({ i, u, x: at(swap(t, i, u)) }))), next = ones.map((q) => q.x.t);
        if (farmed && t.length > 1) next.push(...t.map((u) => t.filter((v) => v !== u)));
        if (t.length < size) next.push(...cands.filter((u) => takes(t, -1, u)).map((u) => [...t, u]));
        const xs = await race([t, ...next], cuts.slice(0, 1)), most = ones.sort((a, b) => val(b.x) - val(a.x)).slice(0, 14), two = [];
        for (const [k, p] of most.entries()) { const y = swap(t, p.i, p.u); for (const q of most.slice(0, k)) if (p.i !== q.i && takes(y, q.i, q.u)) two.push([val(p.x) + val(q.x), swap(y, q.i, q.u)]); }
        const ys = await race(two.sort((a, b) => b[0] - a[0]).slice(0, pairs).map(([, y]) => y), cuts.slice(0, 1));
        const [won] = await race([...xs, ...ys, x].map((y) => y.t), cuts.slice(1));
        if (won === x) break;
        x = won;
        lost = !x.w;
      }
      return x;
    };
    top = await climb(top, await good(top), rounds, farmed ? 0 : whole + 2 * round);
    if (farmed || enough(top) || late()) return top.t;
    top = await climb(top, await good(top), 3, 0);
    if (enough(top)) return top.t;
    [top] = await race(best([...seen.values()].filter((x) => x.n >= BT_HUNT_SURE), ends[0]).map((x) => x.t), ends[1]);
    return top.t;
  }

  // ---- The least training ----
  // The chance to win of a team by its runs: on few of them by what they are worth, which lies nearer the middle than the
  // chance does (measured on random teams of two boxes); from BT_HUNT_SURE on more and more by those won, and from sure
  // on by these alone
  const btOdds = (x, sure) => { const s = x.s / x.n, q = (s * s) / (s * s + 1.1 * (1 - s) ** 2); return x.n < BT_HUNT_SURE ? q : q + Math.min(1, x.n / sure) * (x.w / x.n - q); };
  // Cuts the training of a team down while it still wins often enough (goal). Its Pokémon are units: ways to train yours,
  // of which a team takes one a Pokémon (kin: all of the same one), its less being what they take. Step by step the
  // change that saves the most for the chance it costs is made, of one Pokémon or of two at once: one may then take more,
  // where the other takes less by far. Which of the box are worth a try is rated on the team as it is by then (rate). A
  // change is weighed on few runs, the best of them on more, and made when the chance still holds on many. Returns the
  // teams on the way, the last the one taking the least; tell gets each. how:
  //   first, again: the runs of each unit in each place, to rate it, and the steps after which that is asked again
  //   free, paid: how many are tried of those that take nothing, and of the others
  //   weigh: what all the training of the team counts for against them there, in health left
  //   few: the runs of a change; ups, downs: how many of those winning more, and of those taking less, are paired
  //   cuts: how many changes go on after how many runs, and how far below the goal they may look then
  //   hold: the runs a change is made on; looks: how often the next ones are held to it, where none of these holds
  //   sure: the runs from which on only those won count (btOdds); ease: the chance any change is taken to cost at least
  const BT_THRIFT = { first: 2, again: 4, free: 20, paid: 50, weigh: 0.6, few: 16, ups: 8, downs: 12, cuts: [[40, 24, 0.1], [16, 60, 0.05], [8, 300, 0.015]], hold: 1500, looks: 3, sure: 600, ease: 0.04 };
  // Without the core, a hundredth of the runs
  const BT_THRIFT_FEW = { ...BT_THRIFT, free: 10, paid: 10, few: 8, ups: 4, downs: 8, cuts: [[16, 16, 0.15], [6, 48, 0.06]], hold: 100, looks: 2, sure: 100 };
  async function btThrift({ swap, takes, at, more, rate }, { units, kin, start, goal, how, late, tell }) {
    const { first, again, free, paid, weigh, few, ups, downs, cuts, hold, looks, sure, ease } = how, toll = new Map(units.map((u) => [u, at([u]).less])), path = [at(start)], dead = new Set(), odds = (x) => btOdds(x, sure);
    await more(path, hold);
    for (let step = 0, cands = [], rated = null; !late(); step++) {
      const best = path[path.length - 1], t = best.t, now = odds(best);
      tell(t, now, step);
      if (!best.less) break;
      if (!rated || step % again === 0) {
        rated = best;
        const worth = await rate(t, units, (x) => x.edge / x.n, first, first), dear = worth.filter(([u]) => toll.get(u)).map(([u, w]) => [u, w - (weigh * toll.get(u)) / best.less]);
        cands = [...worth.filter(([u]) => !toll.get(u)).slice(0, free), ...dear.sort((a, b) => b[1] - a[1]).slice(0, paid)].map(([u]) => u);
      }
      const ones = t.flatMap((v, i) => [...new Set([...kin(v), ...cands])].filter((u) => u !== v && takes(t, i, u)).map((u) => ({ i, u, x: at(swap(t, i, u)) })));
      await more(ones.map((m) => m.x), few);
      const gain = (x) => (best.less - x.less) / (Math.max(0, now - odds(x)) + ease), two = [];
      const up = ones.filter((m) => m.x.less >= best.less || odds(m.x) > now).sort((a, b) => odds(b.x) - odds(a.x) || a.x.less - b.x.less).slice(0, ups);
      const down = ones.filter((m) => m.x.less < best.less).sort((a, b) => gain(b.x) - gain(a.x)).slice(0, downs);
      for (const [k, q] of down.entries()) { const y = swap(t, q.i, q.u); for (const p of [...up, ...down.slice(0, k)]) if (p.i !== q.i && takes(y, p.i, p.u)) two.push(at(swap(y, p.i, p.u))); }
      const all = [...new Set([...ones.map((m) => m.x), ...two])].filter((x) => x.less < best.less);
      let next = null;
      for (let k = 0; k < looks && !next; k++) {
        let list = all.filter((x) => !dead.has(x));
        for (const [keep, m, slack] of cuts) { await more(list, m); list = list.filter((x) => odds(x) >= goal - slack).sort((a, b) => gain(b) - gain(a)).slice(0, keep); }
        for (const x of list) { await more([x], hold); if (odds(x) >= goal) { next = x; break; } dead.add(x); }
      }
      // None holds: those to try are rated once more, on this team, before it is left at that
      if (next) path.push(next); else if (rated === best) break; else rated = null;
    }
    return path.map((x) => x.t);
  }
