  // ---- The best team by the core ----
  // The core (btCore) plays a run about a hundred times as fast as the port, so the whole box is tried, not only those
  // rated highest. A search on it knows the Pokémon by their places in a list its caller has: units, those it may take.
  // A run is weighed by how it ends, as the chance to win of a team that ends one so: by the health left (up) or how
  // far it fell short (down), measured on some two million runs of teams near the best. So 4 runs tell a team winning
  // easily from one scraping through, where both win them all. From BT_HUNT_SURE runs on half of it is the runs won, and
  // on enough of them (from 500 on) more and more, till at 1000 it is these alone.
  //   looks, last: how often it is searched, each time on dice of its own, as the few runs a good Pokémon is tried on can
  //     go against it once but seldom twice, and the runs the teams found are then told apart on
  //   first, few: the runs of each Pokémon in each place of the best, and of one that only one place takes
  //   bans, same: first where a Pokémon is there with other bans too, and the runs before it (and before few) after which
  //     those of its ways that played the very same are down to the first: most bans change nothing in a fight, and as
  //     many alike would take the places of the few that do
  //   keep, asks: how many of them go on, and how often at most that is asked, as the best changes: from the second time
  //     on without the half that did worse the first time, where more than 4 keep are left
  //   leads: how many of the best teams are swapped on, side by side
  //   cuts: a race of teams: how many go on after how many runs
  //   rounds, pairs: the rounds at most, and how many pairs of good swaps are made together on the best and on the others
  //   ends: the last race of a search: how many of the best teams played, then its cuts
  //   pace: what the time a run takes weighs in a fight won once
  //   lent, out, cost: what a friend's Pokémon has to bring to go in, one out, and the one taking the most training
  const BT_HUNT = {
    looks: 2, last: 1500, first: 4, few: 12, bans: 8, same: [2, 6], keep: 30, asks: 3, leads: 3, cuts: [[60, 4], [16, 24], [6, 96], [2, 400]], rounds: 16, pairs: [20, 8], ends: [4, [[2, 800], [1, 1600]]],
    up: 0.066, down: 0.09, pace: 0.005, lent: 0.01, out: 0.004, cost: 0.01,
  };
  // The runs it plays are apart from any other's: from BT_HUNT_AT on, each search as many further
  const BT_HUNT_SURE = 96, BT_HUNT_AT = 10000;
  // The runs the chances are shown on by the core, and how much worse than another team on them one counts as good
  const BT_CORE_FINAL = 500, BT_LEVEL = 0.01;
  // The teams a search plays, each known by its Pokémon whatever their order (at), with what its runs came to so far:
  // how many (n), what they are worth (s), those won (w), how far they got (far), the health left at their ends, or below
  // none the way left (edge), the steps they took, and what taking the team costs (less). play plays teams on n runs from
  // one on; more, each of some up to m runs. legal tells which two may go together, room whether a whole team may; who,
  // where units are ways to ban a Pokémon's moves, which Pokémon each is
  function btField({ nodes, legal, room = null, less, play, who = null }) {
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
    // rated by what that place costs too. way: the unit one goes in a place as, null where it does not. With who, those of
    // one Pokémon that play the very same go on as the first of them
    const rate = async (t, units, val, one, lone, way = (i, u) => (takes(t, i, u) ? u : null)) => {
      const per = new Map(), cost = t.map(() => 0), worth = new Map(), mean = (list, of) => (list.length ? list.reduce((s, q) => s + of(q), 0) / list.length : 0);
      for (const u of units) {
        const list = [];
        for (const i of t.keys()) { const v = way(i, u); if (v != null) list.push({ i, u, x: at(swap(t, i, v)) }); }
        if (list.length) per.set(u, list);
      }
      const runs = async (n, m) => { await more([...per.values()].filter((l) => l.length === 1).map((l) => l[0].x), m); await more([...per.values()].flat().map((q) => q.x), n); };
      if (who) {
        await runs(...BT_HUNT.same);
        const met = new Set();
        for (const [u, list] of per) { const k = [who[u], ...list.map(({ i, x }) => `${i}:${x.s}:${x.edge}:${x.steps}`)].join(); if (met.has(k)) per.delete(u); else met.add(k); }
      }
      await runs(one, lone);
      const tries = [...per.values()].flat();
      for (const u of per.keys()) worth.set(u, 0);
      for (let k = 0; k < 6; k++) {
        for (const [u, list] of per) worth.set(u, mean(list, (q) => val(q.x) - cost[q.i]));
        for (const i of t.keys()) cost[i] = mean(tries.filter((q) => q.i === i), (q) => val(q.x) - worth.get(q.u));
      }
      return [...per].map(([u, l]) => [u, worth.get(u) + (l.length === 1 ? cost[l[0].i] : 0)]).sort((a, b) => b[1] - a[1]);
    };
    return { seen, swap, takes, at, more, rate };
  }
  // The best team found. The starts given and the strongest by matchup (value) and by stats (stat), with and without
  // legends, race; then each of the units is tried in each place of the best (rate), and those that do most for it are
  // swapped into it and into the next best teams (leads), one or two at a time, for as long as one does better: a swap
  // that only pays together with another is found from a team a little behind. What each brings is asked again of the
  // team that came of it, and the best teams played race once more, on enough runs to tell close ones apart. A fight won
  // again and again (farmed) also tries a Pokémon less, which can be faster, and is searched once: its time tells more
  // on few runs than a chance does. It ends with a team winning every run that costs nothing, or, with thrift, any such
  // team. field: the teams played on the dice of the k-th search (btField); tax: what the cost of a team weighs; late: no
  // more rounds; tell: about how many runs are left. Where a team is held to a stock all of it shares (its field's room),
  // kin gives the ways to train the Pokémon of a unit, the least first: each goes in a place as the fullest of them there
  // is enough for. first: as in BT_HUNT.
  async function btHunt(field, { units, kin = null, size, starts, legend, value, stat, tax = 1, first = BT_HUNT.first, farmed, thrift, late, tell }) {
    const { looks, few, keep, asks, leads, cuts, rounds, pairs, ends, pace } = BT_HUNT, last = cuts[cuts.length - 1][1];
    // What a team is worth: its runs, a little for how far they get, all of it while none wins (lost), less the time they
    // take, in a fight won again and again as much as the wins (par: the steps of a run of the team it starts from), and
    // what its Pokémon cost
    let lost = false, par = 1;
    const val = (x) => {
      const wins = x.n < BT_HUNT_SURE ? 0 : Math.min(1, Math.max(0.5, x.n / 1000)), v = (wins * x.w + (1 - wins) * x.s + (lost ? 1 : 0.02) * x.far) / x.n, time = x.steps / x.n;
      return (farmed && !lost ? (v * par) / time : v - (pace * x.w * Math.log(time)) / x.n) - tax * x.less;
    };
    const best = (xs, k) => xs.sort((a, b) => val(b) - val(a)).slice(0, k), enough = (x) => !farmed && x.w === x.n && (thrift || !x.less);
    const by = (v) => [...units].sort((a, b) => v[b] - v[a]), rank = by(value), strong = by(stat), plain = (list) => list.filter((u) => !legend[u]);
    // Those to try: the units, or with kin each Pokémon once, by its fullest way
    const full = (u) => kin(u).at(-1), each = kin ? [...new Set(units.map(full))] : units;
    // About what a round of swaps plays, and a search
    const round = cuts.reduce((s, [, m], i) => s + (i ? cuts[i - 1][0] * (m - cuts[i - 1][1]) : leads * (keep * size + pairs[1]) * m), 0), whole = 2 * each.length * size * first + 3 * round;
    const look = async ({ seen, swap, takes, at, more, rate }, then) => {
      const race = async (xs, stages) => { xs = [...new Set(xs)]; for (const [k, m] of stages) { await more(xs, m); xs = best(xs, k); } return xs; };
      const fill = (from) => { const t = []; for (const u of [...from, ...rank]) if (t.length < size && takes(t, -1, u)) t.push(u); return at(t); };
      // What one goes in a place of a team as (a new place: -1), null where it does not; one of the team in its own only
      // trained further
      const way = (t, i, u) => {
        if (!kin) return takes(t, i, u) ? u : null;
        const own = kin(u);
        for (let k = own.length - 1; k >= 0 && own[k] !== t[i]; k--) if (takes(t, i, own[k])) return own[k];
        return null;
      };
      // The teams one or two swaps from one (x), out of cands
      const near = async (x, cands, lead) => {
        const t = x.t, ones = [], two = [];
        for (const i of t.keys()) for (const u of cands) { const v = way(t, i, u); if (v != null) ones.push({ i, u, v, x: at(swap(t, i, v)) }); }
        const next = ones.map((q) => q.x);
        if (farmed && t.length > 1) next.push(...t.map((u) => at(t.filter((v) => v !== u))));
        if (t.length < size) for (const u of cands) { const v = way(t, -1, u); if (v != null) next.push(at([...t, v])); }
        await more(next, cuts[0][1]);
        const most = ones.sort((a, b) => val(b.x) - val(a.x)).slice(0, 14);
        for (const [k, p] of most.entries()) { const y = swap(t, p.i, p.v); for (const q of most.slice(0, k)) { const v = p.i !== q.i ? way(y, q.i, q.u) : null; if (v != null) two.push([val(p.x) + val(q.x), swap(y, q.i, v)]); } }
        return [...next, ...two.sort((a, b) => b[0] - a[0]).slice(0, pairs[lead ? 0 : 1]).map(([, y]) => at(y))];
      };
      tell(whole + then);
      lost = false;
      let [top] = await race([...starts.map(at), ...[rank, strong, plain(rank), plain(strong)].map(fill)], [[2, 16], [1, 64]]);
      if (enough(top)) { await more([top], last); if (enough(top)) return top; }
      lost = !top.w;
      par = top.steps / top.n;
      // tried: the good ones a team has been swapped with
      const tried = new Map();
      let cands = null, asked = null, some = each;
      for (let r = 0, n = 0; r < rounds && !late() && !enough(top); r++) {
        const from = best([...seen.values()].filter((x) => x === top || x.n >= BT_HUNT_SURE), leads).filter((x) => !cands || tried.get(x) !== cands);
        if (!cands || !from.length) {
          if (asked === top || n++ === asks) break;
          const good = (await rate(top.t, some, val, first, few, (i, u) => way(top.t, i, u))).map(([u]) => u);
          cands = [...new Set([...(kin ? top.t.map(full) : []), ...good.slice(0, keep), ...(cands || [])])].slice(0, 2 * keep);
          if (!asked) { const out = new Set(good.slice(Math.max(4 * keep, good.length >> 1))); some = each.filter((u) => !out.has(u)); }
          asked = top;
          continue;
        }
        tell(2 * round + then);
        const next = [...from, top];
        for (const x of from) { tried.set(x, cands); next.push(...(await near(x, cands, x === top))); }
        [top] = await race(next, cuts);
        lost = !top.w;
      }
      return enough(top) || late() ? top : (await race([top, ...best([...seen.values()].filter((x) => x.n >= BT_HUNT_SURE), ends[0])], ends[1]))[0];
    };
    const found = [], times = farmed ? 1 : looks;
    for (let k = 0; k < times && (!k || !late()); k++) {
      const x = await look(field(k), (times - 1 - k) * whole);
      if (enough(x)) return x.t;
      found.push(x.t);
    }
    const { at, more } = field(looks), xs = [...new Set(found.map(at))];
    if (xs.length > 1) await more(xs, BT_HUNT.last);
    lost = !xs.some((x) => x.w);
    return best(xs, 1)[0].t;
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
