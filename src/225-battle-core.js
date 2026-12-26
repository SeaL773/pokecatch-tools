  // ---- The battle core ----
  // A fight's runs on plain numbers: the turns the battle port plays (world, 230-battle-port.js), action for action and
  // draw for draw, without its objects and events, so that a run of a legend's fight takes some 40 µs in place of
  // milliseconds. What a run depends on is read off the game once (btArena) and handed in as plain data: the constants
  // (K, btCoreK), the Pokémon (btFighter) and the fight, stage after stage. Nothing else of the page or of this script is
  // used in here, as the same code also plays in workers, made there from this function's own text (btCrew).
  // runs plays a team (list, its Pokémon in their places) through a course on n runs, the dice of each given by 4
  // numbers (dice, awayDice's state), and writes 5 numbers a run into out: won (1), the share of the team's health left
  // (lost: how far it got), the game's steps, the turn orders a speed tie left unset (unset, in the port) and the turns
  // of the last fight. Given a tally, it adds 3 numbers up there for each of the team over all runs: the damage it does,
  // as the game's own meter counts it (what a burn or a poison takes is of the one that last inflicted it), its attacks
  // that do damage, and how many of these hit.
  function btCore(K) {
    const { CHART, EFF_MIN, EFF_MAX, GAP, CRIT, CRIT_MULT, ODDS, TEAM, WA, WS, WD, WP, THAW, FULL_PARA, SELF_HIT, STATUS_MOVE, PARA_TURNS, DOT_TURNS, BOSS_DOT, LOCK_MAX, LOCK_CD, PARA_BLOCK, RESISTED, RESIST_STEP, RESIST_FLOOR,
      FADE, STALL, ROUNDS, RAGE, RAGE_TEAM, COUNTER, BURST, ZONE_TOTAL, NIGHT_SLEEP, XP_ON, XP_BUDDY, AUTO, WAYS } = K;
    const BURN = 1, POISON = 2, PARA = 3, SLEEP = 4, FREEZE = 5, CONFUSED = 6, TRI = 7, MOST = 32, NO_MOVE = 1e3;
    let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
    const rnd = () => {
      const x = (s0 + s1 | 0) + s3 | 0;
      s3 = s3 + 1 | 0; s0 = s1 ^ s1 >>> 9; s1 = s2 + (s2 << 3) | 0; s2 = (s2 << 21 | s2 >>> 11) + x | 0;
      return (x >>> 0) / 4294967296;
    };

    // ---- What two Pokémon come to ----
    // An attacker's moves on a target under a weather (W, by type), kept for all runs: how each works there, and by the
    // status of either (cases, made as it is met) what each is worth (worth: the most damage expected picks best) and
    // the damage it does before its crit and roll (does). A Ditto fights as its target's species does: yours as each of
    // the foes' (as), a foe's (by its number, cp) as the one of yours it meets tells (copy, of that one as sent: own)
    const typeEff = (type, on) => { let m = 1; for (const t of on) m *= CHART[type][t]; return m; };
    const kept = new Map(), within = (map, k, make) => { let v = map.get(k); if (!v) map.set(k, (v = make())); return v; };
    const copied = ({ kinds, by }, cp, lv) => { const [k, atk, spa] = by[cp]; return { ...kinds[k], lv, atk, spa }; };
    const pairOf = (att, def, W, own) => within(within(within(kept, W, () => new Map()), att, () => new Map()), def, () => {
      const a = att.cp >= 0 && own?.copy ? copied(own.copy, att.cp, att.lv) : att.as?.[def.id] || att, raw = Float64Array.from(a.moves, (m) => (m.tl ? 1 : typeEff(m.t, def.t)));
      return { a, d: def, W, raw, eff: raw.map((x) => Math.min(EFF_MAX, Math.max(EFF_MIN, x))), gap: GAP ** (a.lv - def.lv), cases: new Array(36).fill(null), mid: -1, ail: att.ail.filter((x) => typeEff(x.t, def.t) !== 0) };
    });
    const damage = (p, c, i, pow) => {
      const m = p.a.moves[i];
      return ((2 * p.a.lv / 5 + 2) * pow * (m.ph ? c.atk : c.spa) / (m.ph ? c.def : c.spd) / 50 + 2) * (m.tl ? 1 : m.st * p.W[m.t]) * p.eff[i] * p.gap;
    };
    function caseOf(p, sa, sd) {
      const { a, d } = p, L = 2 * a.lv / 5 + 2, worth = new Float64Array(a.n);
      const c = { atk: a.atk * WA[sa], spa: a.spa * WS[sa], def: d.def * WD[sd], spd: d.spd * WP[sd], best: a.none, worth, does: null, sure: null, off: -1 };
      let top = 0;
      for (let i = 0; i < a.n; i++) {
        const m = a.moves[i], v = worth[i] = (L * m.p * (m.ph ? c.atk : c.spa) / Math.max(1, m.ph ? c.def : c.spd) / 50 + 2) * (m.acc / 100 * m.st * p.W[m.t]) * p.eff[i];
        if (v > top) { top = v; c.best = i; }
      }
      if (a.n && !(top > 0)) c.best = a.struggle;
      c.does = Float64Array.from(a.moves, (m, i) => damage(p, c, i, m.hp));
      return c;
    }
    // The moves with the least damage each does there, in the order one that surely knocks the target out is taken: the
    // most accurate first, then the strongest, less those doing no more than one before them (knocks); two entries each
    function sureOf(p, c) {
      const M = p.a.moves, list = [];
      for (let i = 0; i < p.a.n; i++) if (p.eff[i] !== 0) list.push([i, Math.max(1, Math.floor(damage(p, c, i, M[i].lo) * 0.85))]);
      let top = 0;
      return (c.sure = list.sort(([x], [y]) => M[y].acc - M[x].acc || M[y].p - M[x].p).filter(([, dmg]) => dmg > top && (top = dmg)).flat());
    }
    // What a legend strikes back with: its weakest move of another type than its own (moveFor), or its middling one of
    // its own (midMove)
    function offOf(p, c) {
      const M = p.a.moves, all = [];
      for (let i = 0; i < p.a.n; i++) if (i !== c.best && p.raw[i] !== 0) all.push(i);
      const off = all.filter((i) => M[i].st === 1);
      return (c.off = (off.length ? off : all).sort((x, y) => M[x].p - M[y].p)[0] ?? c.best);
    }
    function midOf(p, c) {
      if (p.mid === -1) {
        const M = p.a.moves, own = [];
        for (let i = 0; i < p.a.n; i++) if (M[i].st !== 1 && p.raw[i] !== 0) own.push(i);
        p.mid = own.length ? own.sort((x, y) => M[x].p - M[y].p)[(own.length - 1) >> 1] : -2;
      }
      return p.mid >= 0 ? p.mid : c.off < 0 ? offOf(p, c) : c.off;
    }

    // ---- The fight on ----
    // Its Pokémon, yours first (to nA), then the foes (to nF), and what each stands at: health, status (st; slept, lost,
    // bit, cap, lock: the port's sleep, lost, bit, stCap and lockCd), confusion, statuses landed (landedN), whether its
    // next attack does not miss (sure), whether it still acts this turn (due) and is on the field (on)
    const who = new Array(MOST).fill(null), pairs = new Array(MOST * MOST).fill(null), meets = new Float64Array(MOST * MOST).fill(NaN);
    const [hp, full, spe, edge, xp] = Array.from({ length: 5 }, () => new Float64Array(MOST)), sums = new Float64Array(128);
    const [st, slept, lost, bit, conf, landedN, sure, cap, lock, due, on, inA, inF, queue, field, hit, rank, want, burnt] = Array.from({ length: 19 }, () => new Int32Array(MOST));
    let S = null, W = null, own = [], power = 1, back = 1, nA = 0, nF = 0, sentA = 0, sentF = 0, turn = 0, calm = 0, rage = 0, q = 0, qn = 0, over = 0, ties = 0, changed = false, sorted = false, tally = null;
    const pair = (x, y) => pairs[x * MOST + y] || (pairs[x * MOST + y] = pairOf(who[x], who[y], W, own[y]));
    const at = (p, x, y) => { const k = st[x] * 6 + st[y]; return p.cases[k] || (p.cases[k] = caseOf(p, st[x], st[y])); };
    const isUp = (from, to) => { for (let i = from; i < to; i++) if (hp[i] > 0) return true; return false; };
    // One of yours (x below nA) or a foe takes its place: what it comes to with the other side is looked up afresh
    function put(x, f, most) {
      if (who[x] === f && full[x] === most) return;
      who[x] = f;
      full[x] = most;
      for (let j = x < nA ? nA : 0, to = x < nA ? MOST : nA; j < to; j++) { pairs[x * MOST + j] = pairs[j * MOST + x] = null; meets[x * MOST + j] = meets[j * MOST + x] = NaN; }
    }

    // Statuses: a boss's resistance growing with each landed, its sleep and freeze fading
    const chance = (y, s) => who[y].er * (RESISTED[s] ? Math.max(RESIST_FLOOR, RESIST_STEP ** landedN[y]) : 1);
    const canGet = (y, s) => (s === CONFUSED ? !conf[y] : !(st[y] || ((s === SLEEP || s === FREEZE) && lock[y] > 0)) && !who[y].no[s]);
    function wake(x) { st[x] = 0; slept[x] = 0; lost[x] = 0; cap[x] = 0; if (who[x].boss) lock[x] = LOCK_CD + 1; }
    function inflict(y, s) {
      if (s === CONFUSED) conf[y] = 2 + Math.floor(rnd() * 4);
      else { st[y] = s; if (s === PARA) sorted = false; lost[y] = 0; bit[y] = 0; cap[y] = 0; if (s === SLEEP) slept[y] = 1 + Math.floor(rnd() * 3); }
    }
    function landStatus(y, s, x) {
      inflict(y, s);
      if (s === BURN || s === POISON) burnt[y] = x;
      if (!RESISTED[s]) return;
      const n = ++landedN[y], f = who[y].boss && FADE[s], most = f?.length ? f[Math.min(n, f.length) - 1] : 0;
      if (most) { cap[y] = most; if (s === SLEEP) slept[y] = 1 + Math.floor(rnd() * most); }
    }
    const hurt = (x, n) => { hp[x] = Math.max(0, hp[x] - n); };
    // One down: its side's last ends the fight, else the next comes in
    function down(x) {
      if (hp[x] > 0 || over) return;
      changed = true;
      if (x < nA ? !isUp(0, nA) : !isUp(nA, nF)) over = x < nA ? 2 : 1;
    }

    // One move's roll on a target, scaled (k), hits past the target's fall left out: the damage, 0 for a miss. by: the
    // one whose misses are kept, as one that missed does not miss its next attack
    function roll(p, c, i, by, y, k) {
      const m = p.a.moves[i];
      if (m.p <= 0) return 0;
      if (by >= 0 && sure[by]) sure[by] = 0;
      else if (rnd() * 100 > m.acc) { if (by >= 0) sure[by] = 1; return 0; }
      if (p.eff[i] === 0) return 0;
      if (!m.n) {
        const crit = rnd() < CRIT, n = Math.max(1, Math.floor(c.does[i] * (crit ? CRIT_MULT : 1) * (0.85 + rnd() * 0.15)));
        return k === 1 ? n : Math.max(1, Math.round(n * k));
      }
      let hits = m.n;
      if (hits < 0) { hits = 2; let v = rnd(); for (let r = 0; r < ODDS.length && (v -= ODDS[r]) > 0; r++) hits = r + 3; }
      let sum = 0, left = hp[y];
      for (let h = 0; h < hits; h++) {
        const crit = rnd() < CRIT;
        let n = Math.max(1, Math.floor((m.ps ? damage(p, c, i, m.ps[h]) : c.does[i]) * (crit ? CRIT_MULT : 1) * (0.85 + rnd() * 0.15)));
        if (k !== 1) n = Math.max(1, Math.round(n * k));
        if (left > 0) { left -= n; sum += n; }
      }
      return sum;
    }
    // Damage landed: some of it back to a draining attacker, then the move's status
    function land(x, y, m, n) {
      const was = hp[y];
      hurt(y, n);
      if (m.dr) {
        const got = Math.min(full[x] - hp[x], Math.max(1, Math.ceil(full[x] * m.dr)));
        if (was > 0 && hp[x] > 0 && got > 0) hp[x] += got;
      }
      if (!(hp[y] > 0)) return;
      if (st[y] === FREEZE && m.fire) wake(y);
      if (!m.fs) return;
      let s = m.fs;
      if (s === TRI) { const v = Math.floor(rnd() * 3); s = v === 0 ? BURN : v === 1 ? PARA : FREEZE; }
      if (rnd() * 100 < m.fc * chance(y, s) && canGet(y, s)) landStatus(y, s, x);
    }
    const ailOf = (p, y) => { for (const x of p.ail) if (canGet(y, x.s)) return x; return null; };
    // An attack: the move that surely knocks the target out, else a status move by its odds, else the best
    function attack(x, y, k) {
      const p = pair(x, y), c = at(p, x, y), list = c.sure || sureOf(p, c), least = (j) => (k === 1 ? list[j] : Math.max(1, Math.round(list[j] * k)));
      let i = -1;
      if (list.length && least(list.length - 1) >= hp[y]) for (let j = 1; i < 0; j += 2) if (least(j) >= hp[y]) i = list[j - 1];
      if (i < 0 && p.ail.length) {
        const s = ailOf(p, y);
        if (s && (rnd() < STATUS_MOVE || p.a.moves[c.best].tl)) {
          if (rnd() * 100 < s.c * chance(y, s.s)) { landStatus(y, s.s, x); calm = 0; }
          return 0;
        }
      }
      if (i < 0) i = c.best;
      const n = roll(p, c, i, x, y, k);
      if (tally && x < nA) { tally[3 * x] += n; tally[3 * x + 1]++; tally[3 * x + 2] += +(n > 0); }
      if (n) { calm = 0; land(x, y, p.a.moves[i], n); down(y); }
      return n;
    }
    // Yours standing on the field, in their places (field), and how many
    function mine() { let n = 0; for (let i = 0; i < sentA; i++) { const x = inA[i]; if (x >= 0 && hp[x] > 0) field[n++] = x; } return n; }
    // The move a foe picks for the whole field: the most damage expected in all
    function bestOn(x, n) {
      const a = who[x];
      let best = a.none, top = 0;
      for (let i = 0; i < a.n; i++) sums[i] = 0;
      for (let j = 0; j < n; j++) { const y = field[j], v = at(pair(x, y), x, y).worth; for (let i = 0; i < a.n; i++) sums[i] += v[i]; }
      for (let i = 0; i < a.n; i++) if (sums[i] > top) { top = sums[i]; best = i; }
      return a.n && !(top > 0) ? a.struggle : best;
    }
    // A foe striking a full field at once (aoe)
    function sweep(x, n) {
      const p0 = pair(x, field[0]), one = () => attack(x, field[Math.floor(rnd() * n)], power);
      if (ailOf(p0, field[0]) && rnd() < STATUS_MOVE) return one();
      const i = bestOn(x, n), m = who[x].moves[i], k = power * (ZONE_TOTAL / n);
      if (m.p <= 0) return one();
      for (let j = 0; j < n; j++) hit[j] = field[j];
      for (let j = 0; j < n; j++) {
        const y = hit[j], p = pair(x, y), d = roll(p, at(p, x, y), i, -1, y, k);
        if (d) { calm = 0; land(x, y, m, d); }
      }
      for (let j = 0; j < n; j++) down(hit[j]);
      return 0;
    }
    // The legend's rage: hit, it strikes one back, or all of them once it is full
    function strike(x, y, i, k) {
      const p = pair(x, y), n = roll(p, at(p, x, y), i, x, y, back * k);
      if (n) { calm = 0; hurt(y, n); }
    }
    function backMove(x, y) {
      const p = pair(x, y), c = at(p, x, y), a = p.a;
      if (a.counter >= 0 && p.raw[a.counter] !== 0) return a.counter;
      return a.counter < 0 && S.mid ? midOf(p, c) : c.off < 0 ? offOf(p, c) : c.off;
    }
    function strikeBack() {
      let x = -1;
      for (let i = 0; i < sentF && x < 0; i++) if (inF[i] >= 0 && hp[inF[i]] > 0 && who[inF[i]].boss) x = inF[i];
      if (x < 0 || st[x] === SLEEP || st[x] === FREEZE) return;
      if (st[x] === PARA && rnd() < PARA_BLOCK) return;
      rage = Math.min(RAGE, rage + TEAM / (RAGE_TEAM && nA ? Math.min(TEAM, nA) : TEAM));
      const full = rage >= RAGE - 1e-9, n = mine();
      if (!n) return;
      if (!full) { const y = field[Math.floor(rnd() * n)]; strike(x, y, backMove(x, y), COUNTER); down(y); return; }
      const own = who[x].burst, all = own < 0 ? bestOn(x, n) : -1;
      for (let j = 0; j < n; j++) hit[j] = field[j];
      for (let j = 0; j < n; j++) { const y = hit[j], p = pair(x, y); strike(x, y, own < 0 ? all : p.raw[own] !== 0 ? own : at(p, x, y).best, BURST); }
      rage = 0;
      for (let j = 0; j < n; j++) down(hit[j]);
    }

    // Who is on the field: yours by their matchup on the foes there, those already in a little ahead, the foes as they
    // come (sendIn). Tells whether one came in, which takes a step of its own
    function hitsOn(x, y) {
      const p = pair(x, y), c = p.cases[0] || (p.cases[0] = caseOf(p, 0, 0)), m = p.a.moves[c.best];
      const per = m.p > 0 && p.eff[c.best] ? Math.max(1, Math.floor(damage(p, c, c.best, m.p) * 0.925)) * m.acc / 100 : 0;
      return per > 0 ? Math.max(1, full[y] / per) : NO_MOVE;
    }
    const meet = (x, y) => { const k = x * MOST + y; if (Number.isNaN(meets[k])) meets[k] = Math.log2(hitsOn(y, x) / hitsOn(x, y)); return meets[k]; };
    // The matchup of one of yours on the n foes there (hit). On one: the hits it stands over those it needs. On several
    // (since v0.6.33): the hits it stands from them all at once over the fewest it needs on any of them, less where one's
    // best move is of a type it is weak to
    function edgeOn(x, n) {
      if (n < 2) return meet(x, hit[0]);
      let taken = 0, dealt = 0, weak = 0;
      for (let j = 0; j < n; j++) {
        const y = hit[j], p = pair(y, x);
        taken += 1 / hitsOn(y, x);
        dealt = Math.max(dealt, 1 / hitsOn(x, y));
        const { best } = p.cases[0];
        if (p.a.moves[best].p > 0) weak = Math.max(weak, p.eff[best]);
      }
      return Math.log2(dealt / taken) - (weak >= 4 ? 1.5 : weak >= 2 ? 0.5 : 0);
    }
    const has = (list, n, x) => { for (let i = 0; i < n; i++) if (list[i] === x) return true; return false; };
    let filled = 0, came = false;
    function fill(list, n, wanted, size) {
      for (let i = 0; i < size; i++) {
        const cur = i < n ? list[i] : -1;
        if (cur >= 0 && has(want, wanted, cur)) continue;
        let next = -1;
        for (let j = 0; j < wanted && next < 0; j++) if (!has(list, n, want[j])) next = want[j];
        if (next < 0 && cur < 0) continue;
        while (n <= i) list[n++] = -1;
        list[i] = next;
        if (cur >= 0) { on[cur] = 0; due[cur] = 0; if (cur < nA) conf[cur] = 0; }
        if (next >= 0) { on[next] = 1; came = true; }
      }
      while (n && list[n - 1] < 0) n--;
      filled = n;
    }
    function sendIn() {
      changed = sorted = came = false;
      // With all of both sides on the field already, the fallen only leave it
      if (sentA === nA && sentF === nF - nA) { for (let i = 0; i < nF; i++) if (!(hp[i] > 0)) on[i] = due[i] = 0; return false; }
      let foes = 0, up = 0;
      for (let i = nA; i < nF && foes < S.foeSlots; i++) if (hp[i] > 0) hit[foes++] = i;
      for (let i = 0; i < nA; i++) if (hp[i] > 0) rank[up++] = i;
      if (AUTO && foes) {
        for (let j = 0; j < up; j++) edge[rank[j]] = edgeOn(rank[j], foes) + (has(inA, sentA, rank[j]) ? 0.1 : 0);
        for (let j = 1; j < up; j++) { const x = rank[j]; let k = j; while (k > 0 && edge[rank[k - 1]] < edge[x]) { rank[k] = rank[k - 1]; k--; } rank[k] = x; }
      }
      const n = Math.min(S.slots, up);
      for (let j = 0; j < n; j++) want[j] = rank[j];
      fill(inA, sentA, n, S.slots); sentA = filled;
      for (let j = 0; j < foes; j++) want[j] = hit[j];
      fill(inF, sentF, foes, S.foeSlots); sentF = filled;
      return came;
    }
    // The turn's order, the fastest first, kept while nothing it turns on changes. A tie is drawn on as this browser's
    // sort compares (WAYS, sortAs in the port), and counted where that leaves the order unset (unset)
    function order() {
      q = 0;
      if (sorted) { for (let i = 0; i < qn; i++) due[queue[i]] = 1; return; }
      let n = 0, tied = false;
      for (let i = 0; i < sentA; i++) { const x = inA[i]; if (x >= 0 && hp[x] > 0) queue[n++] = x; }
      for (let i = 0; i < sentF; i++) { const x = inF[i]; if (x >= 0 && hp[x] > 0) queue[n++] = x; }
      qn = n;
      for (let i = 0; i < n; i++) { const x = queue[i]; spe[x] = who[x].spe * (st[x] === PARA ? 0.25 : 1); due[x] = 1; for (let j = 0; j < i && !tied; j++) tied = spe[queue[j]] === spe[x]; }
      if (!tied) {
        for (let i = 1; i < n; i++) { const x = queue[i], v = spe[x]; let j = i; while (j > 0 && spe[queue[j - 1]] < v) { queue[j] = queue[j - 1]; j--; } queue[j] = x; }
        sorted = true;
        return;
      }
      const way = WAYS[Math.min(n, WAYS.length - 1)], cmp = (x, y) => spe[y] - spe[x] || rnd() - 0.5;
      let i = 1;
      if (way === 'run' && n > 1) {
        const desc = cmp(queue[1], queue[0]) < 0;
        let prev = queue[1];
        for (i = 2; i < n; i++) { const o = cmp(queue[i], prev); if (desc ? o >= 0 : o < 0) break; prev = queue[i]; }
        if (desc) for (let x = 0, y = i - 1; x < y; x++, y--) { const t = queue[x]; queue[x] = queue[y]; queue[y] = t; }
      }
      for (; i < n; i++) {
        const x = queue[i];
        let lo = 0, hi = i;
        if (way === 'linear') for (lo = i; lo > 0 && cmp(queue[lo - 1], x) > 0;) lo--;
        else while (lo < hi) { const mid = lo + ((hi - lo) >> 1); if (cmp(x, queue[mid]) < 0) hi = mid; else lo = mid + 1; }
        for (let j = i; j > lo; j--) queue[j] = queue[j - 1];
        queue[lo] = x;
      }
      if (way === 'linear') return;
      for (let j = 0; j < n; j++) { let same = 0; for (let k = 0; k < n; k++) if (spe[queue[k]] === spe[queue[j]]) same++; if (same > (way === 'binary' ? 2 : 1)) { ties++; return; } }
    }
    // The foe one of yours goes for: a draw each
    function target(x) {
      let y = -1, top = -1;
      for (let i = 0; i < sentF; i++) {
        const z = inF[i];
        if (z < 0 || !(hp[z] > 0)) continue;
        const p = pair(x, z), b = at(p, x, z).best, m = p.a.moves[b], v = Math.max(0, m.p) * (m.tl ? 1 : p.eff[b]) / Math.max(1, hp[z]) * (0.95 + rnd() * 0.1);
        if (y < 0 || v > top) { top = v; y = z; }
      }
      return y;
    }
    // One's action: what its status does first (before), then its attack, then what its burn or its poison takes (after)
    // and what a legend struck gives back
    function act(x) {
      const f = who[x], boss = f.boss, s = st[x];
      let skip = false, done = 0;
      if ((s === SLEEP || s === FREEZE) && boss) {
        if (lost[x] < Math.min(LOCK_MAX, cap[x] || Infinity) && (s === SLEEP ? lost[x] < slept[x] : rnd() >= THAW)) { lost[x]++; skip = true; } else wake(x);
      } else if (s === SLEEP) { if (slept[x] > 0) { slept[x]--; skip = true; } else st[x] = 0; } else if (s === FREEZE) { if (rnd() >= THAW) skip = true; else st[x] = 0; } else if (s === PARA) { bit[x]++; skip = rnd() < FULL_PARA; }
      if (!skip && conf[x] && --conf[x] > 0 && rnd() < SELF_HIT) { calm = 0; hurt(x, f.self); down(x); skip = true; }
      if (!skip && x < nA) done = attack(x, target(x), 1);
      else if (!skip) { const n = mine(); if (S.sweeps && n > 1) sweep(x, n); else attack(x, field[Math.floor(rnd() * n)], power); }
      if (!over && hp[x] > 0) {
        if (st[x] === PARA) { const n = cap[x] || PARA_TURNS; if (n && bit[x] >= n) { st[x] = 0; bit[x] = 0; cap[x] = 0; sorted = false; } } else if (st[x] === BURN || st[x] === POISON) {
          const big = x >= nA && (S.boss || boss), turns = big ? BOSS_DOT : DOT_TURNS, n = Math.max(1, Math.floor(full[x] / (big ? f.hurt : 8)));
          calm = 0;
          if (tally && x >= nA) tally[3 * burnt[x]] += n;
          hurt(x, n);
          down(x);
          bit[x]++;
          if (turns && bit[x] >= turns && hp[x] > 0) { st[x] = 0; bit[x] = 0; }
        }
      }
      if (x < nA && S.rages && !over && done) strikeBack();
    }

    // ---- A run ----
    // A stage's foes met, as the game's step sets the fight up: a wild one on a zone's way drawn first (way: wayFoe in
    // the port: the species, its level, its form, what making it draws, and whether it sleeps at night). A legend's
    // health and damage grow with your team (lift: the port's aura and meet), as it stands by then
    function begin(stage, sky) {
      S = stage;
      const L = S.lift;
      let most = 0;
      power = S.power;
      back = S.back;
      if (L) {
        for (let i = 0; i < nA; i++) most += who[i].up;
        const up = L.aura ? (most / nA) ** L.aura : 1, p = L.power * up ** 2 || 1;
        most = Math.floor(L.hp * (L.wide * (L.health * up)));
        power = L.on * p;
        back = L.back * p;
      }
      if (W !== sky) { W = sky; pairs.fill(null); meets.fill(NaN); }
      let foes = S.foes, naps = false;
      if (S.way) {
        let v = rnd() * S.way.total, f = S.way.list[0].f[0];
        for (const e of S.way.list) if ((v -= e.w) <= 0) { f = e.f[Math.floor(rnd() * e.f.length)]; break; }
        for (let i = 0; i < S.way.draws + (f.more ? 1 : 0); i++) rnd();
        foes = [f];
        naps = f.naps && rnd() < NIGHT_SLEEP;
      }
      nF = nA + foes.length;
      for (let i = 0; i < foes.length; i++) { const x = nA + i; put(x, foes[i], most || foes[i].hp); hp[x] = full[x]; st[x] = slept[x] = lost[x] = bit[x] = sure[x] = cap[x] = lock[x] = 0; }
      for (let i = 0; i < nF; i++) on[i] = due[i] = conf[i] = landedN[i] = 0;
      if (naps) inflict(nA, SLEEP);
      sentA = sentF = turn = calm = rage = over = 0;
      sendIn();
      order();
    }
    // The fight on to its end, for max steps at most: the steps taken; over then tells how: 1 the foes down, 2 yours,
    // 3 drawn out
    function play(max) {
      let steps = 0;
      while (!over && steps < max) {
        steps++;
        if (changed && sendIn()) continue;
        for (let acted = false; !acted && !over;) {
          if (q >= qn) {
            turn++;
            for (let i = nA; i < nF; i++) if (lock[i] > 0) lock[i]--;
            if (++calm > STALL || turn > ROUNDS) { over = 3; break; }
            order();
          }
          const x = queue[q++];
          if (due[x] && hp[x] > 0 && on[x]) { due[x] = 0; act(x); acted = true; }
        }
      }
      return steps;
    }
    // Experience one of yours gets, and the levels it gains with it, where the fight can give it any (next: as it is a
    // level up, need: what that takes; gainXp in the port)
    let kos = 0;
    function feed(i, n) {
      const was = who[i], most = full[i];
      let f = was;
      for (xp[i] += n; f.next && xp[i] >= f.need; f = f.next) xp[i] -= f.need;
      if (f === was) return;
      put(i, f, f.hp);
      if (hp[i] > 0) hp[i] += f.hp - most;
    }
    // A foe down that gives some (S.more): what each gets, then the candy of your companion, once enough are down (goal)
    // since its last (kos; the game's buddyKo)
    function gain(foe) {
      for (let i = 0; i < nA; i++) if (who[i].next) feed(i, Math.round(foe.xp * (on[i] ? XP_ON : 1) * (who[i].buddy ? XP_BUDDY : 1) * S.more));
      for (let i = 0; i < nA; i++) if (who[i].goal && ++kos >= who[i].goal) { kos = 0; if (who[i].next) feed(i, who[i].candy); }
    }
    const share = (from, to) => { let left = 0, all = 0; for (let i = from; i < to; i++) { left += hp[i]; all += full[i]; } return left / (all || 1); };
    const heal = () => { for (let i = 0; i < nA; i++) hp[i] = full[i], st[i] = slept[i] = lost[i] = bit[i] = conf[i] = cap[i] = 0; };
    function runs(list, course, dice, n, out, o = 0, sums = null) {
      tally = sums;
      own = list;
      if (list.length !== nA) { nA = list.length; who.fill(null); pairs.fill(null); meets.fill(NaN); }
      for (let r = 0; r < n; r++, o += 5) {
        s0 = dice[4 * r]; s1 = dice[4 * r + 1]; s2 = dice[4 * r + 2]; s3 = dice[4 * r + 3];
        ties = 0;
        for (let i = 0; i < nA; i++) { put(i, list[i], list[i].hp); sure[i] = lock[i] = 0; xp[i] = list[i].xp; }
        heal();
        let steps = 0, won = 1, far = 0;
        kos = course.ko;
        for (const stage of course.stages) {
          if (stage.heal) heal();
          for (let i = 0; i < stage.draws; i++) rnd();
          begin(stage, course.skies[stage.sky]);
          steps += stage.steps + play(20000);
          // A fight drawn out goes to the side with more health left, its foe down as any other
          const down = over === 1 || (over === 3 && !stage.hard && share(0, nA) > share(nA, nF));
          if (down && S.more) gain(who[nA]);
          if (down || (over === 3 && stage.passes)) continue;
          won = 0;
          far = Math.min(1, Math.max(0, (stage.at + (1 - share(nA, nF))) / course.nodes));
          break;
        }
        out[o] = won; out[o + 1] = won ? share(0, nA) : far; out[o + 2] = steps; out[o + 3] = ties; out[o + 4] = turn;
      }
      return out;
    }
    return { runs };
  }
  // The statuses by the number the core has for them ('tri': one of three, drawn as it lands)
  const BT_STATUS = ['', 'burn', 'poison', 'paralysis', 'sleep', 'freeze', 'confusion', 'tri'];
  // The game's constants the core goes by, read once, and whether the save's Pokémon come in by matchup; null without the
  // port, whose sort ways it shares (sortWay)
  let btCoreRead = null;
  function btCoreK(save) {
    const C = NS.CONFIG, X = C.STATUS_FX, B = C.BOSS_STATUS, R = C.STATUS_RESIST, LEG = C.LEGEND_ZONE, types = Object.keys(NS.TYPE_CHART), WAYS = btEngine()?.sortWay;
    if (!WAYS) return null;
    const weigh = (stat) => BT_STATUS.slice(0, 6).map((s) => (X.STAT[s]?.[0] === stat ? X.STAT[s][1] : 1));
    btCoreRead ||= {
      CHART: types.map((a) => types.map((d) => NS.TYPE_CHART[a]?.[d] ?? 1)), EFF_MIN: C.TYPE_EFF_MIN, EFF_MAX: C.TYPE_EFF_MAX, GAP: C.LEVEL_GAP, CRIT: C.CRIT_CHANCE, CRIT_MULT: C.CRIT_MULT, ODDS: C.MULTI_HIT_ODDS, TEAM: C.TEAM_SIZE,
      WA: weigh('atk'), WS: weigh('spa'), WD: weigh('def'), WP: weigh('spd'), THAW: C.THAW_CHANCE, FULL_PARA: C.FULL_PARA_CHANCE, SELF_HIT: C.CONFUSION_SELF_HIT, STATUS_MOVE: C.STATUS_MOVE_CHANCE, PARA_TURNS: X.PARA_TURNS, DOT_TURNS: X.DOT_TURNS,
      BOSS_DOT: B.DOT_TURNS, LOCK_MAX: B.LOCK_MAX, LOCK_CD: B.LOCK_CD, PARA_BLOCK: B.PARA_BLOCK, FADE: BT_STATUS.map((s) => B.FADE?.[s] || null), RESISTED: BT_STATUS.map((s) => R.ON.includes(s)), RESIST_STEP: R.STEP, RESIST_FLOOR: R.FLOOR,
      STALL: C.STALL_ROUNDS, ROUNDS: C.MAX_ROUNDS, RAGE: LEG.RAGE, RAGE_TEAM: !!LEG.RAGE_TEAM, COUNTER: LEG.COUNTER, BURST: LEG.BURST, ZONE_TOTAL: C.BOSS_ZONE_TOTAL, NIGHT_SLEEP: C.NIGHT_SLEEP, XP_ON: C.XP_ACTIVE_BONUS, XP_BUDDY: C.BUDDY_XP_MULT, WAYS,
    };
    return { ...btCoreRead, AUTO: save.autoSwitch !== false };
  }
  // A Pokémon as the core has it, read by the game's own functions on the copy of the save its fight stands in (in the
  // sandbox): its figures there, its damaging moves (n of them, each once; Struggle after them, the move it falls back on
  // without any, and a zone's burst and counter of its legend, zone), the status moves it has for a target, the last
  // learned first (ailing). A Ditto's also as each of the foes' species, which it fights as; a foe's joins the list of
  // those (dittos) that fight as yours do, its number there with it (cp)
  function btFighter(m, foes = [], zone = null, dittos = null) {
    const G = NS.Game, C = NS.CONFIG, ST = NS.STATUS, MV = NS.MOVES, types = Object.keys(NS.TYPE_CHART), own = G.DEX[m.id].types, s = G.statsOf(m), lv = G.lvl(m), DITTO = 132;
    const code = (x) => { const i = BT_STATUS.indexOf(x); if (i < 1) throw new Error(`status ${x}`); return i; };
    const move = (key, on, tl = false) => {
      const mv = MV[key], hits = tl ? null : C.MULTI_HIT[key], fx = tl ? null : ST.MOVES[key], p = G.movePower(key, on);
      return { t: types.indexOf(mv.type), ph: mv.cat === 'phys', p, acc: G.moveAcc(key, on), st: own.includes(mv.type) ? 1.5 : 1, lo: G.minPower(key), hp: hits == null ? p : mv.power || 0, n: hits == null ? 0 : hits === '2-5' ? -1 : Array.isArray(hits) ? hits.length : hits, ps: Array.isArray(hits) ? [...hits] : null,
        dr: C.DRAIN[key] || 0, fs: fx ? code(fx[0]) : 0, fc: fx ? Math.min(fx[1], ST.capOf(key)) : 0, fire: mv.type === 'fire', tl };
    };
    const moves = [], ail = [], known = new Set(), add = (x) => moves.push(x) - 1, extra = (key) => (key && MV[key] ? add(move(key, m)) : -1);
    for (const [at, key] of G.learnOf(m)) {
      if (at > m.level || !MV[key]) continue;
      if (!C.MOVE_BLACKLIST.includes(key) && G.movePower(key, m) > 0 && !known.has(key)) { known.add(key); add(move(key, m)); }
      if (!(G.movePower(key) > 0) && ST.MOVES[key]) ail.unshift({ t: types.indexOf(MV[key].type), s: code(ST.MOVES[key][0]), c: Math.min(MV[key].acc || ST.MOVES[key][1], ST.capOf(key)) });
    }
    const n = moves.length, struggle = add(move('struggle', undefined, true)), last = n ? null : G.bestMoveAgainst(m, []);
    const none = last ? add({ ...move(last.key, m), p: last.power, acc: last.acc }) : struggle, burst = extra(zone?.burst), counter = extra(zone?.counter);
    return {
      id: m.id, lv, hp: G.maxHp(m), atk: s.atk, def: s.def, spa: s.spa, spd: s.spd, spe: s.spe, t: own.map((x) => types.indexOf(x)), moves, n, struggle, none, burst, counter, ail, no: BT_STATUS.map((x, i) => i > 0 && i < 6 && !ST.canGet({ id: m.id }, x)),
      self: Math.max(1, Math.floor((2 * lv / 5 + 2) * 40 * s.atk / s.def / 50 + 2)), boss: m.rageMax != null, er: m.elite ? C.ELITE.RESIST[m.elite] ?? 1 : 1, hurt: m.elite ? C.ELITE.HURT[m.elite] ?? C.BOSS_STATUS.HURT : C.BOSS_STATUS.HURT,
      as: m.id === DITTO && !dittos ? Object.fromEntries(foes.filter((id) => id !== DITTO).map((id) => [id, btFighter({ ...m, id })])) : null, cp: m.id === DITTO && dittos ? dittos.push(m) - 1 : -1,
      up: m.shiny ? 1 : Math.max(1, Math.min(m.level, C.MAX_LEVEL) / C.MAX_LEVEL * C.UNDERGROUND.RANK_STAT ** G.rankOf(m)), xp: 0, need: 0, next: null, buddy: false, more: false, naps: false,
    };
  }
  // What the foes' Dittos come to as a species: its moves as far as each has learned them (kinds: one for all that know
  // the same ones), and by a Ditto's number which of those it is and the two stats it strikes with
  function btCopy(id, dittos) {
    const G = NS.Game, learns = G.learnOf({ ...dittos[0], id }), kinds = [], made = new Map();
    const by = dittos.map((d) => {
      const m = { ...d, id }, s = G.statsOf(m), known = learns.filter(([at]) => at <= d.level).length;
      if (!made.has(known)) made.set(known, kinds.push(btFighter(m)) - 1);
      return [made.get(known), s.atk, s.spa];
    });
    return { kinds, by };
  }
  // A run's dice (awayDice) as the core has them, and the next number they draw (sfc32)
  const btDice = (key) => Int32Array.from([0, 1, 2, 3], (i) => Math.floor(NS.Game.fixedRoll('away', key, i) * 4294967296) | 0);
  function btRoll(d) {
    const x = (d[0] + d[1] | 0) + d[3] | 0;
    d[3] = d[3] + 1 | 0; d[0] = d[1] ^ d[1] >>> 9; d[1] = d[2] + (d[2] << 3) | 0; d[2] = (d[2] << 21 | d[2] >>> 11) + x | 0;
    return (x >>> 0) / 4294967296;
  }
  // The wild ones of a stop on a zone's way as the core draws them: the port's wayFoe, each of its pool by level. None
  // (it throws) where the form is drawn as well
  function btWayPool(n, adv, dittos) {
    const G = NS.Game, C = NS.CONFIG, FO = NS.FORMS, D = NS.DAYTIME, pool = previewPool(n, adv.chapter), night = D?.phase().key === 'night' && !D.indoorNode(n), made = new Map();
    const plain = pool.map((x) => x.id).filter((x) => !C.ILLUSION?.includes(x) && !G.isLegend(x));
    const foe = (e, level) => {
      let id = previewChain(e.id, level, n.dexCh ?? adv.chapter, true, Infinity).at(-1);
      while (!previewInNode(id, n) && G.PREVO[id]) id = G.PREVO[id].from;
      const key = `${id}|${level}`;
      if (!made.has(key)) {
        for (let i = 0; i < 12; i++) if ((FO?.vivillonHere?.(id, `r${i}`) ?? id) !== id || (FO?.femaleHere?.(id, `r${i}`) ?? id) !== id) throw new Error('forms');
        const m = Object.assign(G.makeMon(id, level, { shiny: false }), { foe: true });
        made.set(key, Object.assign(btFighter(m, [], null, dittos), { xp: btWorth(m), more: !!C.ILLUSION?.includes(id) && plain.length > 0, naps: !!night && !!D.diurnal(id) }));
      }
      return made.get(key);
    };
    return { total: pool.reduce((s, e) => s + e.w, 0), draws: 0, more: G.buffMult('xp'), list: pool.map((e) => ({ w: e.w, f: Array.from({ length: Math.max(1, e.max - e.min + 1) }, (_, k) => foe(e, e.min + k)) })) };
  }
  // The experience a foe down gives, before what multiplies it (the port's foeDown)
  function btWorth(m) {
    const C = NS.CONFIG, low = C.XP_LOW, ref = C.XP_BASE_REF;
    return (low && m.level < low.BELOW ? 1 + (low.MAX - 1) * Math.min(1, (low.BELOW - m.level) / (low.BELOW - 2)) : 1) * NS.Game.levelXp(m.level) / C.XP_WINS_PER_LEVEL * Math.sqrt((NS.BASE_EXP[m.id] || ref) / ref);
  }
  // The kinds of fight the core plays: those of one foe or of stage after stage, none of whose stops hands out anything
  // that changes the rest of the run
  const BT_CORE = new Set(['zone', 'wbz', 'elite', 'mraid', 'mch', 'league', 'roam']);
  // A fight laid out for the core, on a copy of the save (base) at a time (when): its stages, each with its foes and what
  // the game's step meeting them made of the fight (its field, its damage, the numbers it drew), read off one run of the
  // game's steps from stage to stage, one of yours alone in the team. place tells where one of yours is in the box (the
  // Pokémon as the core has them, added as they are asked for), as it stands there: a planner's trained ones too. null
  // for a fight the core does not play
  function btArena(f, base, when) {
    const G = NS.Game, A = NS.Adventure, C = NS.CONFIG, LEG = C.LEGEND_ZONE, LZ = NS.LegendZones, WX = NS.WEATHER, K = BT_CORE.has(f.kind) ? btCoreK(base) : null;
    if (!K) return null;
    const types = Object.keys(NS.TYPE_CHART), key = `cc|${f.key}|0`, state = JSON.parse(JSON.stringify({ ...base, mons: btOwn(base), team: [], road: null, muted: true, eventTeams: {} }));
    const skies = [], skyOf = (node) => { const W = types.map((t) => WX?.damageMult(node, t) ?? 1), i = skies.findIndex((x) => x.join() === W.join()); return i < 0 ? skies.push(W) - 1 : i; };
    // One as fast as a foe would have the game draw on the tie: another is asked (null)
    const lay = (lead) => G.sandbox(state, () => {
      state.team = [lead];
      const dice = G.awayDice(key), own = btDice(key), stages = [], ways = new Map(), dittos = [];
      // The numbers drawn since asked last, by drawing one more
      const drawn = () => { const x = G.random(); for (let n = 0; n < 500; n++) if (btRoll(own) === x) return n; throw new Error('dice'); };
      G.setDice(btLaying(f, dice));
      if (when != null) G.setClock(when);
      try {
        const adv = btEnter(f), span = btStage(f, adv), nodes = adv.nodes, held = f.ahead ? adv.zone : null;
        G.setDice(dice);
        f.sky ||= btSkyAt(nodes[span.to]);
        if (held) adv.zone = btStandIn(held);
        G.healTeam();
        if (adv.league) adv.league.team = [...G.activeTeam()];
        let heal = false, stops = 0, draws = 0;
        for (let at = span.from; at <= span.to; at++) {
          const n = nodes[at];
          Object.assign(adv, { node: at, battle: null });
          A.step();
          if (n.type === 'heal') { heal = true; stops++; draws += drawn(); if (adv.node === at + 1) continue; }
          const b = adv.battle, foes = b?.enemies, one = foes?.[0], way = !!n.way, plain = C.ENEMY_DAMAGE.static ?? 1, mult = b?.kind === 'gym' ? C.GYM_DAMAGE * (b.gym.power || 1) : C.ENEMY_DAMAGE[b?.kind] ?? 1;
          if (!one || adv.node !== at || b.horde || b.event || b.reward || b.pick || (way && (b.kind !== 'wild' || foes.length > 1))) throw new Error('fight');
          if (held) adv.zone = held;
          const z = LZ.get(b.zone) || {}, met = foes.map((m) => btFighter(m, [], z, way ? [] : dittos)), foeSlots = b.foeSlots || Math.min(b.slots, 3), paces = met.slice(0, foeSlots).map((x) => x.spe);
          // The numbers it drew, less the one on two foes sent in as fast as each other: the core draws that itself (order)
          const used = drawn() - (paces.length - new Set(paces).size);
          if (met.some((x) => x.spe === G.statsOf(G.getMon(lead)).spe)) return null;
          const s = {
            at: at - span.from, steps: 1 + stops, heal, draws: draws + (way ? 0 : used), foes: way ? [] : met, way: null, lift: null, sky: skyOf(n), hard: !!b.elite, passes: way, power: mult * (b.power || 1), back: plain * (b.power || 1),
            slots: b.slots, foeSlots, boss: !!b.boss, rages: !!(b.zone || b.boss), mid: !!b.zone && !z.counter, sweeps: !b.zone && !b.boss && !!C.BOSS_ZONE_TOTAL && b.slots >= C.TEAM_SIZE,
          };
          if (way) {
            const like = JSON.stringify(n);
            G.setDice(null);
            if (!ways.has(like)) ways.set(like, btWayPool(n, adv, dittos));
            G.setDice(dice);
            // What making the foe draws: the rest of what the step drew, past the species, its level, its form, its mask
            // and its sleep (which draws its length too)
            const list = ways.get(like), f0 = list.list.flatMap((e) => e.f).find((x) => x.id === one.id && x.lv === met[0].lv && x.hp === met[0].hp);
            if (!f0) throw new Error('way');
            s.way = { ...list, draws: used - 2 - (f0.more ? 1 : 0) - (f0.naps ? 1 : 0) - (one.status ? 1 : 0) };
          } else if (!b.elite && (n.megaRaid || b.zone)) {
            // The health and the damage your team raises: its health before what multiplies it, asked as far as its
            // figures go (fine), and held to that of the one met here
            const k = n.megaRaid ? NS.MegaChapters.knobs(n.megaRaid) : LZ.knobs(n.zone, n.id), fine = 2 ** (52 - Math.ceil(Math.log2(one.hp))), up = one.aura || 1;
            const L = s.lift = { aura: LEG.AURA || 0, power: k.power ?? LEG.POWER, health: k.hp ?? LEG.HP, wide: b.slots >= C.TEAM_SIZE ? 1 + C.ENEMY_HP_PER_ALLY * (C.TEAM_SIZE - 1) : 1, hp: G.maxHp({ ...one, hpMult: fine }) / fine, on: mult, back: plain };
            if (Math.floor(L.hp * (L.wide * (L.health * up))) !== met[0].hp || L.power * up ** 2 !== b.power) throw new Error('lift');
          }
          // The experience its foe down gives, on a zone's way and at the end of a fight alike; none in Elite
          s.more = way ? s.way.more : b.elite ? 0 : G.buffMult('xp');
          if (s.more && !way) met[0].xp = btWorth(one);
          stages.push(s);
          heal = false; stops = 0; draws = 0;
        }
        return { stages, dittos };
      } finally { G.setDice(null); if (when != null) G.setClock(null); }
    });
    let laid = null;
    try { for (const m of state.mons.filter((x) => btCan(f, x)).slice(0, 24)) if ((laid = lay(m.uid))) break; } catch (e) { fault(`core ${f.kind}`, e); }
    if (!laid) return null;
    const { stages, dittos } = laid, copies = new Map(), copyOf = (id) => copies.get(id) || copies.set(id, btCopy(id, dittos)).get(id);
    const box = [], places = new Map(), known = new WeakMap(), met = stages.flatMap((s) => [...s.foes, ...(s.way ? s.way.list.flatMap((e) => e.f) : [])]);
    const ids = [...new Set(met.map((x) => x.id))], most = stages.reduce((n, s) => n + (s.more ? Math.max(...(s.way ? s.way.list.flatMap((e) => e.f) : s.foes).map((x) => x.xp)) * s.more : 0), 0) * K.XP_ON;
    // A Pokémon with the levels the fight can give it (gain), and as your companion what its candy takes and gives at each
    const make = (m) => {
      const f0 = btFighter(m, ids), cap = most ? G.capFor(m) : 0;
      if (dittos.length && !f0.as) f0.copy = copyOf(m.id);
      if (m.lent || m.level >= cap) return f0;
      const buddy = state.buddy?.uid === m.uid, as = (x, level) => Object.assign(x, buddy ? { buddy, goal: G.buddyGoal({ ...m, level }), candy: G.candyXp({ ...m, level }) } : {});
      as(f0, m.level).xp = m.xp || 0;
      let have = f0.xp + stages.length + most * (buddy ? K.XP_BUDDY : 1);
      for (let x = f0, lv = m.level; lv < cap && have + (x.candy || 0) >= (x.need = G.xpForNext(lv, m)); x = x.next) { have -= x.need; x.next = btFighter({ ...m, level: ++lv }, ids); as(x.next, lv); }
      return f0;
    };
    const place = (m) => {
      let i = known.get(m);
      if (i !== undefined) return i;
      const mon = { ...m }; delete mon.hp; delete mon.status;
      const like = JSON.stringify(mon);
      if ((i = places.get(like)) === undefined) {
        // A shiny one the save holds gets its region's bonus of your shiny Pokédex, a borrowed one that of its owner (sb)
        const j = state.mons.findIndex((x) => x.uid === mon.uid);
        if (!mon.lent) state.mons[j < 0 ? state.mons.length : j] = mon;
        places.set(like, (i = box.push(G.sandbox(state, () => make(mon))) - 1));
      }
      known.set(m, i);
      return i;
    };
    return { K, box, place, course: { stages, skies, nodes: stages.at(-1).at + 1, ko: state.buddy?.ko || 0 }, core: null, sent: new Map() };
  }
  // ---- More hands ----
  // The core also plays in workers (btHand), each made from its own text, one for each of the device's cores but one,
  // BT_CREW at most: made as a search first asks for more than BT_PART runs at once, and ended BT_CREW_REST ms after the
  // last. ask has some teams (their places in the arena's box) played on dice; it fails when they cannot (no workers in
  // this browser, or the page's rules keep them out, as the game's do since build 3590dc75ba: none has answered
  // BT_CREW_UP ms after they were made), for good on this page, and the page plays them itself (btCorePlay). Only one
  // that had come up and fails is an error to report.
  const BT_CREW = 4, BT_PART = 240, BT_CREW_REST = 60000, BT_CREW_UP = 5000;
  let btCrewOn = null, btCrewOff = false;
  function btHand(make) {
    let core = null, course = null, box = [];
    self.onmessage = ({ data: x }) => {
      if (x.K) { core = make(x.K); course = JSON.parse(x.course); box = []; }
      if (x.more) box.push(...JSON.parse(x.more));
      const out = new Float64Array(x.teams.length * x.n * 5);
      x.teams.forEach((team, t) => core.runs(team.map((i) => box[i]), course, x.dice, x.n, out, t * x.n * 5));
      self.postMessage(out, [out.buffer]);
    };
    self.postMessage(null);
  }
  function btCrew() {
    if (btCrewOn || btCrewOff) return btCrewOn;
    const size = Math.min(BT_CREW, (navigator.hardwareConcurrency || 1) - 1), hands = [], queue = [];
    if (size < 1 || typeof Worker !== 'function') { btCrewOff = true; return null; }
    let up = false, rest = 0;
    const end = (e) => {
      if (btCrewOn !== crew) return;
      btCrewOn = null;
      clearTimeout(rest);
      for (const h of hands) h.w.terminate();
      if (!e) return;
      btCrewOff = true;
      if (up) fault('workers', e);
      for (const p of [...hands.flatMap((h) => h.parts), ...queue]) p.no(e);
    };
    // Each has a part under way and the next one waiting. A fight's stages go to a hand new to it, its Pokémon as they
    // are added, each text made once for all hands (sent)
    const pump = () => {
      for (const deep of [1, 2]) for (const h of hands) {
        if (!queue.length) return;
        if (!h.up || h.parts.length >= deep) continue;
        const p = queue.shift(), A = p.arena, x = { teams: p.teams, dice: p.dice, n: p.n }, text = (k, v) => A.sent.get(k) || A.sent.set(k, JSON.stringify(v())).get(k);
        if (h.arena !== A) { h.arena = A; h.box = 0; x.K = A.K; x.course = text('course', () => A.course); }
        if (h.box < A.box.length) { x.more = text(`${h.box}|${A.box.length}`, () => A.box.slice(h.box)); h.box = A.box.length; }
        h.parts.push(p);
        h.w.postMessage(x);
      }
    };
    const crew = {
      ask: (arena, teams, dice, n) => new Promise((ok, no) => {
        clearTimeout(rest);
        queue.push({ arena, teams, dice, n, ok, no });
        pump();
      }),
    };
    btCrewOn = crew;
    try {
      const url = URL.createObjectURL(new Blob([`(${btHand})(${btCore});`], { type: 'text/javascript' }));
      for (let i = 0; i < size; i++) {
        const h = { w: new Worker(url), up: false, arena: null, box: 0, parts: [] };
        h.w.onerror = (e) => { e.preventDefault?.(); end(e.message || 'worker'); };
        h.w.onmessage = ({ data }) => {
          if (data) h.parts.shift().ok(data); else h.up = up = true;
          pump();
          if (!queue.length && hands.every((x) => !x.parts.length)) { clearTimeout(rest); rest = setTimeout(end, BT_CREW_REST); }
        };
        hands.push(h);
      }
      // Safari reads the text after the call, so it is let go once they run
      setTimeout(() => { URL.revokeObjectURL(url); if (!up) end('no worker started'); }, BT_CREW_UP);
    } catch (e) { end(e); }
    return btCrewOn;
  }
  // Some teams (their places in the arena's box) on n runs, their dice given: 5 numbers a run (btCore's runs), team after
  // team. In parts of BT_PART runs in the workers, else here, the page having its turn in between
  async function btCorePlay(job, arena, teams, dice, n) {
    const out = new Float64Array(teams.length * n * 5), each = Math.min(n, BT_PART), few = Math.max(1, Math.floor(BT_PART / each)), parts = [];
    for (let t = 0; t < teams.length; t += few) for (let r = 0; r < n; r += each) parts.push({ t, r, n: Math.min(each, n - r), teams: teams.slice(t, t + few) });
    const crew = parts.length > 1 ? btCrew() : null, put = (p, got) => {
      p.teams.forEach((_, k) => out.set(got.subarray(k * p.n * 5, (k + 1) * p.n * 5), ((p.t + k) * n + p.r) * 5));
      job.runs += p.teams.length * p.n;
    };
    let left = parts, slice = Date.now();
    if (crew) {
      const done = await Promise.allSettled(parts.map(async (p) => put(p, await crew.ask(arena, p.teams, dice.slice(p.r * 4, (p.r + p.n) * 4), p.n))));
      left = parts.filter((_, i) => done[i].status === 'rejected');
    }
    if (left.length) arena.core ||= btCore(arena.K);
    for (const p of left) for (let k = 0; k < p.teams.length; k++) for (let r = 0; r < p.n; r += 30) {
      if (job.stop) throw new Error('stopped');
      const m = Math.min(30, p.n - r), at = p.r + r;
      arena.core.runs(p.teams[k].map((i) => arena.box[i]), arena.course, dice.subarray(at * 4, (at + m) * 4), m, out, ((p.t + k) * n + at) * 5);
      job.runs += m;
      if (Date.now() - slice > 30) { await btYield(); slice = Date.now(); }
    }
    if (job.stop) throw new Error('stopped');
    return out;
  }
