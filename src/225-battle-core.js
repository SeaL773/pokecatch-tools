  // ---- The battle core ----
  // A fight's runs on plain numbers: the turns the battle port plays (world, 230-battle-port.js), action for action and
  // draw for draw, without its objects and events, so that a run of a legend's fight takes some 10 µs in place of
  // milliseconds. What a run depends on is read off the game once (btArena) and handed in as plain data: the constants
  // (K, btCoreK), the Pokémon (btFighter) and the fight, stage after stage.
  // runs plays a team (list, its Pokémon in their places) through a course on n runs, the dice of each given by 4
  // numbers (dice, awayDice's state), and writes 5 numbers a run into out: won (1), the share of the team's health left
  // (lost: how far it got), the game's steps, the turn orders a speed tie left unset (unset, in the port) and the turns
  // of the last fight. Given a tally, it adds 3 numbers up there for each of the team over all runs: the damage it does,
  // as the game's own meter counts it (what a burn or a poison takes is of the one that last inflicted it), its attacks
  // that do damage, and how many of these hit.
  function btCore(K) {
    // One core does for all fights on the same constants, as the browser makes faster code of functions there is one of
    const like = JSON.stringify(K);
    if (btCore.like === like) return btCore.core;
    const { CHART, EFF_MIN, EFF_MAX, GAP, CRIT, CRIT_MULT, ODDS, TEAM, WA, WS, WD, WP, THAW, FULL_PARA, SELF_HIT, STATUS_MOVE, PARA_TURNS, DOT_TURNS, BOSS_DOT, LOCK_MAX, LOCK_CD, PARA_BLOCK, RESISTED, RESIST_STEP, RESIST_FLOOR,
      FADE, STALL, ROUNDS, RAGE, RAGE_TEAM, COUNTER, BURST, ZONE_TOTAL, NIGHT_SLEEP, XP_ON, XP_BUDDY, AUTO, WAYS } = K;
    const BURN = 1, POISON = 2, PARA = 3, SLEEP = 4, FREEZE = 5, CONFUSED = 6, TRI = 7, MOST = 32, NO_MOVE = 1e3, DRAWS = 64;
    // The dice (sfc32, at state), DRAWS numbers at a time (drawn, the first of them used). What changes all the time and
    // is shared by functions is a var in here, as each read of a let costs a check whether it is set yet
    const state = new Int32Array(4), drawn = new Float64Array(DRAWS);
    var used = DRAWS;
    function draw() {
      let s0 = state[0], s1 = state[1], s2 = state[2], s3 = state[3];
      for (let i = 0; i < DRAWS; i++) {
        const x = (s0 + s1 | 0) + s3 | 0;
        s3 = s3 + 1 | 0; s0 = s1 ^ s1 >>> 9; s1 = s2 + (s2 << 3) | 0; s2 = (s2 << 21 | s2 >>> 11) + x | 0;
        drawn[i] = (x >>> 0) / 4294967296;
      }
      state[0] = s0; state[1] = s1; state[2] = s2; state[3] = s3;
      used = 0;
    }
    function rnd() { if (used === DRAWS) draw(); return drawn[used++]; }
    // n of them left unread
    function pass(n) { for (let i = 0; i < n; i++) { if (used === DRAWS) draw(); used++; } }

    // ---- What two Pokémon come to ----
    // Each Pokémon as the fight goes by it, made once for a course from what it is handed in as (raw). One of yours holds
    // what it comes to with each foe there (vs, by the foe's number, at; met), a foe the weather it is met under (W, by
    // type)
    const fighter = (raw, at, W, vs) => ({ raw, at, W, vs, hp: raw.hp, spe: raw.spe, boss: +raw.boss, er: raw.er, up: raw.up, burst: raw.burst, goal: raw.goal || 0, grows: +!!raw.next });
    // The course under way (lay): its stages, how many foes it has (foes) and those of yours that came so far (known)
    let trip = null;
    function yours(raw) { let f = trip.known.get(raw); if (!f) trip.known.set(raw, (f = fighter(raw, -1, null, new Array(trip.foes).fill(null)))); return f; }
    // An attacker's moves on a target, kept for all runs: how each works there, and by the status of either (cases, made
    // as it is met) what each is worth (worth: the most damage expected picks best) and what it does (blows). A Ditto
    // fights as its target's species does: yours as each of the foes' (as), a foe's (by its number, cp) as the one of
    // yours it meets tells (copy, of that one as sent: own)
    function typeEff(type, on) { let m = 1; for (const t of on) m *= CHART[type][t]; return m; }
    const copied = ({ kinds, by }, cp, lv) => { const [k, atk, spa, hp] = by[cp]; return { ...kinds[k], lv, atk, spa, hp }; };
    function pairOf(att, def, W, own) {
      const a = att.cp >= 0 && own.copy ? copied(own.copy, att.cp, att.lv) : att.as?.[def.id] || att, raw = Float64Array.from(a.moves, (m) => (m.tl ? 1 : typeEff(m.t, def.t)));
      return { a, d: def, W, raw, eff: raw.map((x) => Math.min(EFF_MAX, Math.max(EFF_MIN, x))), gap: GAP ** (a.lv - def.lv), cases: new Array(36).fill(null), ail: att.ail.filter((x) => typeEff(x.t, def.t) !== 0 && !def.no[x.s]), copied: a !== att, changing: null };
    }
    // Power on a pair of statuses and shares of health. A move that cures a status gets its bonus on the hit
    // and the sure knockout, not in the sum by which the move is picked.
    function boost(m, sa, sd, ha, hd) {
      if (m.low) { const n = Math.floor(48 * ha); for (const row of m.low) if (n <= row[0]) return row[1] / m.base; }
      if (m.share) return Math.max(1 / m.base, m.share === 1 ? ha : hd);
      return (m.half && hd <= 0.5) || (m.foe & (1 << sd)) || (m.self & (1 << sa)) ? m.fullAtk ? 2 / WA[sa] : 2 : 1;
    }
    const damage = (p, c, i, pow) => {
      const m = p.a.moves[i];
      if (m.variable) pow *= boost(m, c.sa, c.sd, c.ha, c.hd);
      return ((2 * p.a.lv / 5 + 2) * pow * (m.ph ? c.atk : c.spa) / (m.ph ? c.def : c.spd) / 50 + 2) * (m.tl ? 1 : m.st * p.W[m.t]) * p.eff[i] * p.gap;
    };
    function caseOf(p, sa, sd, ha = 1, hd = 1) {
      const { a, d } = p, L = 2 * a.lv / 5 + 2, full = ha === 1 && hd === 1;
      // The full-health cases stay. For changes of health keep only the last one, reusing its space.
      const c = (!full && p.changing) || { sa, sd, ha, hd, atk: 0, spa: 0, def: 0, spd: 0, pick: 0, worth: new Float64Array(a.n), blows: new Array(a.moves.length).fill(null), best: null, back: null, mid: null, sure: null, least: null, top: -1 };
      if (!full) {
        c.sa = sa; c.sd = sd; c.ha = ha; c.hd = hd;
        c.blows.fill(null); c.back = c.mid = null;
        p.changing = c;
      } else p.cases[sa * 6 + sd] = c;
      c.atk = a.atk * WA[sa]; c.spa = a.spa * WS[sa]; c.def = d.def * WD[sd]; c.spd = d.spd * WP[sd]; c.pick = a.none;
      let top = 0;
      for (let i = 0; i < a.n; i++) {
        const m = a.moves[i], k = m.variable && !m.cure ? boost(m, sa, sd, ha, hd) : 1;
        const v = c.worth[i] = (L * m.p * k * (m.ph ? c.atk : c.spa) / Math.max(1, m.ph ? c.def : c.spd) / 50 + 2) * (m.acc / 100 * m.st * p.W[m.t]) * p.eff[i];
        if (v > top) { top = v; c.pick = i; }
      }
      if (a.n && !(top > 0)) c.pick = a.struggle;
      c.best = blowOf(p, c, c.pick);
      return c;
    }
    // One move there: the damage it does before its roll, without a crit and with one (does, crit; of a move whose hits
    // differ each hit's, list), how many hits (n, below 0: drawn), its kind (0: does none, 1: does not work there, 2: one
    // hit, 3: several), and whether it does more than damage (more)
    function blowOf(p, c, i) {
      if (c.blows[i]) return c.blows[i];
      const m = p.a.moves[i], does = damage(p, c, i, m.hp);
      return (c.blows[i] = { m, kind: !(m.p > 0) ? 0 : p.eff[i] === 0 ? 1 : m.n ? 3 : 2, acc: m.acc, n: m.n, does, crit: does * CRIT_MULT, list: m.ps ? Float64Array.from(m.ps, (pow) => damage(p, c, i, pow)) : null, tl: m.tl, more: +!!(m.dr || m.fs || m.fire || m.cure) });
    }
    // The moves with the least damage each does there (least, the last does the most: top), in the order one that surely
    // knocks the target out is taken: the most accurate first, then the strongest, less those doing no more than one
    // before them
    function sureOf(p, c) {
      const M = p.a.moves, list = [];
      for (let i = 0; i < p.a.n; i++) if (p.eff[i] !== 0) list.push([i, Math.max(1, Math.floor(damage(p, c, i, M[i].lo) * 0.85))]);
      let top = 0;
      const some = list.sort(([x], [y]) => M[y].acc - M[x].acc || M[y].p - M[x].p).filter(([, dmg]) => dmg > top && (top = dmg));
      c.sure = some.map(([i]) => blowOf(p, c, i));
      c.least = Int32Array.from(some, ([, dmg]) => dmg);
      // Last, as it tells that the two before it are there
      c.top = top;
    }
    // What a legend strikes back with: its own counter, or its weakest move of another type than its own (moveFor), or
    // in some zones (mid) its middling one of its own (midMove)
    function backOf(p, c, mid) {
      const { a, raw } = p, M = a.moves, all = [], weaker = (x, y) => M[x].p - M[y].p;
      for (let i = 0; i < a.n; i++) if (raw[i] !== 0) all.push(i);
      const own = all.filter((i) => M[i].st !== 1).sort(weaker), rest = all.filter((i) => i !== c.pick), off = rest.filter((i) => M[i].st === 1);
      const i = a.counter >= 0 && raw[a.counter] !== 0 ? a.counter : a.counter < 0 && mid && own.length ? own[(own.length - 1) >> 1] : (off.length ? off : rest).sort(weaker)[0] ?? c.pick;
      return (c[mid ? 'mid' : 'back'] = blowOf(p, c, i));
    }
    // One of yours and a foe: each on the other (to, from), and their matchup at the foe's full health (full; weigh)
    function meeting(x, y) { return x.f.vs[y.f.at] = { to: pairOf(x.f.raw, y.f.raw, y.f.W, x.own.raw), from: pairOf(y.f.raw, x.f.raw, y.f.W, x.own.raw), full: -1, edge: 0.5, taken: 0.5, dealt: 0.5, weak: 0.5 }; }
    function met(x, y) { const b = x.f.vs[y.f.at]; return b !== null ? b : meeting(x, y); }
    // How many hits of its best move one needs on a target's health
    function hitsOn(p, health) {
      const c = p.cases[0] || caseOf(p, 0, 0), i = c.pick, m = p.a.moves[i];
      const per = m.p > 0 && p.eff[i] ? Math.max(1, Math.floor(damage(p, c, i, m.p) * 0.925)) * m.acc / 100 : 0;
      return per > 0 ? Math.max(1, health / per) : NO_MOVE;
    }
    // The hits one of yours stands over those it needs (edge), what one hit takes of either's health (taken, dealt), and
    // how weak it is to the foe's best move
    function weigh(b, health, full) {
      const stands = hitsOn(b.from, health), needs = hitsOn(b.to, full), i = b.from.cases[0].pick;
      b.full = full;
      b.edge = Math.log2(stands / needs);
      b.taken = 1 / stands;
      b.dealt = 1 / needs;
      b.weak = b.from.a.moves[i].p > 0 ? b.from.eff[i] : 0;
    }

    // ---- The fight on ----
    // Its Pokémon, each in a seat: yours first (to nA), then the foes (to nF), and what each stands at: who it is (f;
    // own: as sent), health and its most (whole numbers, as all damage is), status (st; slept, lost, bit, cap, lock: the
    // port's sleep, lost, bit, stCap and lockCd), who burnt or poisoned it (burnt), confusion, statuses landed (landed),
    // whether its next attack does not miss (sure), whether it still acts this turn (due) and is on the field (on). What
    // is asked at every turn is told as 0 or 1, as comparing numbers is quicker than asking whether something is true
    const seats = Array.from({ length: MOST }, (_, i) => ({ i, mine: 0, f: null, own: null, hp: 0, full: 0, st: 0, slept: 0, lost: 0, bit: 0, cap: 0, lock: 0, burnt: 0, conf: 0, landed: 0, sure: 0, due: 0, on: 0 }));
    // The seats on either side of the field (null: empty), the turn's order, yours still standing, and those to come in
    const [inA, inF, queue, field, want, there] = Array.from({ length: 6 }, () => new Array(MOST).fill(null));
    // By seat: its speed as the order goes by it, its matchup, its experience
    const spe = new Float64Array(MOST), edge = new Float64Array(MOST), xp = new Float64Array(MOST), sums = new Float64Array(128), resists = [];
    // What a hit adds to a legend's rage by how many of yours stand (since v0.6.354: the fewer, the more), and what fills
    // it: the game's TEAM / n and RAGE, ten times over, as whole numbers
    const ADDS = Array.from({ length: TEAM + 1 }, (_, n) => 10 * TEAM / (RAGE_TEAM ? Math.max(1, n) : TEAM)), FULL = 10 * RAGE;
    var S = null, power = 1, counter = 1, burst = 1, nA = 0, nF = 0, sentA = 0, sentF = 0, turn = 0, calm = 0, rage = 0, q = 0, qn = 0, over = 0, ties = 0, standing = -1, changed = 0, sorted = 0, tally = null;
    function isUp(from, to) { for (let i = from; i < to; i++) if (seats[i].hp > 0) return true; return false; }
    function caseAt(p, x, y) {
      if (p.a.varHp) {
        const ha = p.a.varHp & 1 ? Math.min(1, x.hp / (p.copied ? p.a.hp : x.full)) : 1, hd = p.a.varHp & 2 ? y.hp / y.full : 1;
        if (ha !== 1 || hd !== 1) {
          const c = p.changing;
          return c && c.sa === x.st && c.sd === y.st && c.ha === ha && c.hd === hd ? c : caseOf(p, x.st, y.st, ha, hd);
        }
      }
      const c = p.cases[x.st * 6 + y.st];
      return c !== null ? c : caseOf(p, x.st, y.st);
    }

    // Statuses: a boss's resistance growing with each landed, its sleep and freeze fading
    function resist(n) { while (resists.length <= n) resists.push(Math.max(RESIST_FLOOR, RESIST_STEP ** resists.length)); return resists[n]; }
    function chance(y, s) { return y.f.er * (RESISTED[s] ? resist(y.landed) : 1); }
    function open(y, s) { return s === CONFUSED ? y.conf === 0 : !(y.st > 0 || ((s === SLEEP || s === FREEZE) && y.lock > 0)); }
    function wake(x) {
      if (x.st === PARA) sorted = 0; else if (x.f.boss > 0) x.lock = LOCK_CD + 1;
      x.st = x.slept = x.lost = x.cap = x.bit = 0;
    }
    function inflict(y, s) {
      if (s === CONFUSED) y.conf = 2 + Math.floor(rnd() * 4);
      else { y.st = s; if (s === PARA) sorted = 0; y.lost = y.bit = y.cap = 0; if (s === SLEEP) y.slept = 1 + Math.floor(rnd() * 3); }
    }
    function landStatus(y, s, x) {
      inflict(y, s);
      if (s === BURN || s === POISON) y.burnt = x.i;
      if (!RESISTED[s]) return;
      const n = ++y.landed, f = y.f.boss > 0 && FADE[s], most = f?.length ? f[Math.min(n, f.length) - 1] : 0;
      if (most) { y.cap = most; if (s === SLEEP) y.slept = 1 + Math.floor(rnd() * most); }
    }
    function hurt(x, n) { x.hp = x.hp > n ? x.hp - n : 0; }
    // One down: its side's last ends the fight, else the next comes in
    function down(x) {
      if (x.hp > 0 || over > 0) return;
      changed = 1;
      if (x.mine > 0) { standing = -1; if (!isUp(0, nA)) over = 2; } else if (!isUp(nA, nF)) over = 1;
    }

    // Damage scaled, rounded as the game does, and one hit's: with its crit and its spread
    function scaled(n, k) { return Math.max(1, n * k + 0.5 | 0); }
    function one(does, crit) { return Math.max(1, (rnd() < CRIT ? crit : does) * (0.85 + rnd() * 0.15) | 0); }
    // One move's roll on a target, scaled (k), hits past the target's fall left out: the damage, 0 for a miss. by: the
    // one whose misses are kept, as one that missed does not miss its next attack
    function roll(b, by, y, k) {
      if (b.kind === 0) return 0;
      if (by !== null && by.sure > 0) by.sure = 0;
      else if (rnd() * 100 > b.acc) { if (by !== null) by.sure = 1; return 0; }
      return b.kind === 2 ? scaled(one(b.does, b.crit), k) : b.kind === 1 ? 0 : many(b, y, k);
    }
    function many(b, y, k) {
      let hits = b.n, sum = 0, left = y.hp;
      if (hits < 0) { hits = 2; let v = rnd(); for (let r = 0; r < ODDS.length && (v -= ODDS[r]) > 0; r++) hits = r + 3; }
      for (let h = 0; h < hits; h++) {
        const n = scaled(b.list ? one(b.list[h], b.list[h] * CRIT_MULT) : one(b.does, b.crit), k);
        if (left > 0) { left -= n; sum += n; }
      }
      return sum;
    }
    // What a move that did damage does besides: some of it back to a draining attacker (was: the target's health before),
    // then its status
    function after(x, y, m, was) {
      if (m.dr) {
        const got = Math.min(x.full - x.hp, Math.max(1, Math.ceil(x.full * m.dr)));
        if (was > 0 && x.hp > 0 && got > 0) x.hp += got;
      }
      if (!(y.hp > 0)) return;
      if (m.cure && (m.foe & (1 << y.st))) wake(y);
      if (y.st === FREEZE && m.fire) wake(y);
      if (!m.fs) return;
      let s = m.fs;
      if (s === TRI) { const v = Math.floor(rnd() * 3); s = v === 0 ? BURN : v === 1 ? PARA : FREEZE; }
      if (rnd() * 100 < m.fc * chance(y, s) && !y.f.raw.no[s] && open(y, s)) landStatus(y, s, x);
    }
    function ailOf(p, y) { for (let i = 0; i < p.ail.length; i++) if (open(y, p.ail[i].s)) return p.ail[i]; return null; }
    // An attack: the move that surely knocks the target out, else a status move by its odds, else the best
    function attack(x, y, p, k) {
      const c = caseAt(p, x, y);
      let b = null;
      if (c === p.changing) {
        for (const i of p.a.finish) if (p.eff[i] && scaled(Math.max(1, Math.floor(damage(p, c, i, p.a.moves[i].lo) * 0.85)), k) >= y.hp) { b = blowOf(p, c, i); break; }
      } else {
        if (c.top < 0) sureOf(p, c);
        if (scaled(c.top, k) >= y.hp && c.top > 0) { let j = 0; while (scaled(c.least[j], k) < y.hp) j++; b = c.sure[j]; }
      }
      if (b === null) {
        b = c.best;
        const s = p.ail.length ? ailOf(p, y) : null;
        if (s !== null && (rnd() < STATUS_MOVE || b.tl)) {
          if (rnd() * 100 < s.c * chance(y, s.s)) { landStatus(y, s.s, x); calm = 0; }
          return 0;
        }
      }
      const n = roll(b, x, y, k);
      if (tally !== null && x.mine > 0) { tally[3 * x.i] += n; tally[3 * x.i + 1]++; tally[3 * x.i + 2] += +(n > 0); }
      if (n > 0) {
        const was = y.hp;
        calm = 0;
        hurt(y, n);
        if (b.more > 0) after(x, y, b.m, was);
        down(y);
      }
      return n;
    }
    // Yours standing on the field, in their places (field), and how many: looked up again once one falls or comes in
    function mine() {
      if (standing < 0) { standing = 0; for (let i = 0; i < sentA; i++) { const x = inA[i]; if (x !== null && x.hp > 0) field[standing++] = x; } }
      return standing;
    }
    // The move a foe picks for the whole field: the most damage expected in all
    function bestOn(x, n) {
      const a = x.f.raw;
      let best = a.none, top = 0;
      for (let i = 0; i < a.n; i++) sums[i] = 0;
      for (let j = 0; j < n; j++) { const y = field[j], v = caseAt(met(y, x).from, x, y).worth; for (let i = 0; i < a.n; i++) sums[i] += v[i]; }
      for (let i = 0; i < a.n; i++) if (sums[i] > top) { top = sums[i]; best = i; }
      return a.n && !(top > 0) ? a.struggle : best;
    }
    function anyOf(n) { return field[rnd() * n | 0]; }
    // A foe striking a full field at once (aoe)
    function sweep(x, n) {
      const i = ailOf(met(field[0], x).from, field[0]) && rnd() < STATUS_MOVE ? -1 : bestOn(x, n), m = i < 0 ? null : x.f.raw.moves[i], k = power * (ZONE_TOTAL / n);
      if (!m || m.p <= 0) { const y = anyOf(n); attack(x, y, met(y, x).from, power); return; }
      for (let j = 0; j < n; j++) {
        const y = field[j], p = met(y, x).from, d = roll(blowOf(p, caseAt(p, x, y), i), null, y, k), was = y.hp;
        if (d > 0) { calm = 0; hurt(y, d); after(x, y, m, was); }
      }
      for (let j = 0; j < n; j++) down(field[j]);
    }
    // The legend's rage: hit, it strikes one back, or all of them once it is full. What scales these strikes is reckoned
    // as the fight begins (counter, burst)
    function strike(x, y, b, k) {
      const n = roll(b, x, y, k);
      if (n > 0) { calm = 0; hurt(y, n); if (b.m.cure && y.hp > 0 && (b.m.foe & (1 << y.st))) wake(y); }
    }
    function strikeBack() {
      let x = null;
      for (let i = 0; i < sentF && x === null; i++) if (inF[i] !== null && inF[i].hp > 0 && inF[i].f.boss > 0) x = inF[i];
      if (x === null || x.st === SLEEP || x.st === FREEZE) return;
      if (x.st === PARA && rnd() < PARA_BLOCK) return;
      const n = mine();
      rage += ADDS[n];
      if (n === 0) return;
      if (rage < FULL) {
        const y = anyOf(n), p = met(y, x).from, c = caseAt(p, x, y), b = S.mid > 0 ? c.mid : c.back;
        strike(x, y, b !== null ? b : backOf(p, c, S.mid), counter);
        down(y);
        return;
      }
      const own = x.f.burst, all = own < 0 ? bestOn(x, n) : -1;
      for (let j = 0; j < n; j++) {
        const y = field[j], p = met(y, x).from, c = caseAt(p, x, y);
        const i = own < 0 && j && (x.f.raw.varHp & 2 || x.f.raw.cures) ? bestOn(x, n) : all;
        strike(x, y, own < 0 ? blowOf(p, c, i) : p.raw[own] !== 0 ? blowOf(p, c, own) : c.best, burst);
      }
      rage = 0;
      for (let j = 0; j < n; j++) down(field[j]);
    }

    // The matchup of one of yours on the n foes there. On one: the hits it stands over those it needs. On several (since
    // v0.6.33): the hits it stands from them all at once over the fewest it needs on any of them, less where one's best
    // move is of a type it is weak to
    function edgeOn(x, n) {
      let taken = 0, dealt = 0, weak = 0;
      for (let j = 0; j < n; j++) {
        const y = there[j], b = met(x, y);
        if (b.full !== y.full) weigh(b, x.full, y.full);
        if (n === 1) return b.edge;
        taken += b.taken;
        dealt = Math.max(dealt, b.dealt);
        weak = Math.max(weak, b.weak);
      }
      return Math.log2(dealt / taken) - (weak >= 4 ? 1.5 : weak >= 2 ? 0.5 : 0);
    }
    function has(list, n, x) { for (let i = 0; i < n; i++) if (list[i] === x) return true; return false; }
    // The seats of a side (list, n of them) filled with those wanted, as many as it has room for (size): how many it has
    let came = 0;
    function fill(list, n, some, wanted, size) {
      if (n === 0) { for (; n < wanted; n++) { list[n] = some[n]; some[n].on = came = 1; } return n; }
      for (let i = 0; i < size; i++) {
        const cur = i < n ? list[i] : null;
        if (cur !== null && has(some, wanted, cur)) continue;
        let next = null;
        for (let j = 0; j < wanted && next === null; j++) if (!has(list, n, some[j])) next = some[j];
        if (next === null && cur === null) continue;
        while (n <= i) list[n++] = null;
        list[i] = next;
        if (cur !== null) { cur.on = cur.due = 0; if (cur.mine > 0) cur.conf = 0; }
        if (next !== null) { next.on = 1; came = 1; }
      }
      while (n && list[n - 1] === null) n--;
      return n;
    }
    // Who is on the field: yours by their matchup on the foes there, those already in a little ahead, the foes as they
    // come. Tells whether one came in, which takes a step of its own
    function sendIn() {
      changed = came = 0;
      standing = -1;
      // With all of both sides on the field already, the fallen only leave it
      if (sentA === nA && sentF === nF - nA) { for (let i = 0; i < nF; i++) { const x = seats[i]; if (!(x.hp > 0)) x.on = x.due = 0; } return 0; }
      sorted = 0;
      let foes = 0, n = 0;
      for (let i = nA; i < nF && foes < S.foeSlots; i++) if (seats[i].hp > 0) there[foes++] = seats[i];
      // The best of yours as they come, as many as there is room for
      for (let i = 0; i < nA; i++) {
        const x = seats[i];
        if (!(x.hp > 0)) continue;
        const v = edge[i] = AUTO && foes ? edgeOn(x, foes) + (x.on > 0 ? 0.1 : 0) : 0;
        let j = n < S.slots ? n++ : n;
        for (; j > 0 && edge[want[j - 1].i] < v; j--) if (j < n) want[j] = want[j - 1];
        if (j < n) want[j] = x;
      }
      sentA = fill(inA, sentA, want, n, S.slots);
      sentF = fill(inF, sentF, there, foes, S.foeSlots);
      return came;
    }
    // The turn's order, the fastest first, kept while nothing it turns on changes. A tie is drawn on as this browser's
    // sort compares (WAYS, sortAs in the port), and counted where that leaves the order unset (unset)
    function order() {
      q = 0;
      if (sorted > 0) return;
      sorted = 1;
      qn = 0;
      for (let i = 0; i < sentA; i++) if (inA[i] !== null && inA[i].hp > 0) line(inA[i]);
      for (let i = 0; i < sentF; i++) if (inF[i] !== null && inF[i].hp > 0) line(inF[i]);
      if (sorted === 0) tie();
    }
    // One more in the order, behind any as fast as it
    function line(x) {
      const v = spe[x.i] = x.f.spe * (x.st === PARA ? 0.25 : 1);
      let j = qn++;
      x.due = 1;
      while (j > 0 && spe[queue[j - 1].i] < v) { queue[j] = queue[j - 1]; j--; }
      queue[j] = x;
      if (j > 0 && spe[queue[j - 1].i] === v) sorted = 0;
    }
    function tie() {
      let n = 0;
      for (let i = 0; i < sentA; i++) if (inA[i] !== null && inA[i].hp > 0) queue[n++] = inA[i];
      for (let i = 0; i < sentF; i++) if (inF[i] !== null && inF[i].hp > 0) queue[n++] = inF[i];
      const way = WAYS[Math.min(n, WAYS.length - 1)], cmp = (x, y) => spe[y.i] - spe[x.i] || rnd() - 0.5;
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
      for (let j = 0; j < n; j++) { let same = 0; for (let k = 0; k < n; k++) if (spe[queue[k].i] === spe[queue[j].i]) same++; if (same > (way === 'binary' ? 2 : 1)) { ties++; return; } }
    }
    // The foe one of yours goes for: a draw each, which tells nothing where there is but one
    function target(x) {
      if (sentF === 1) { pass(1); return inF[0]; }
      let y = null, top = -1;
      for (let i = 0; i < sentF; i++) {
        const z = inF[i];
        if (z === null || !(z.hp > 0)) continue;
        const p = met(x, z).to, c = caseAt(p, x, z), m = c.best.m, k = m.variable ? boost(m, x.st, z.st, x.hp / x.full, z.hp / z.full) : 1;
        const v = Math.max(0, m.p) * k * (m.tl ? 1 : p.eff[c.pick]) / Math.max(1, z.hp) * (0.95 + rnd() * 0.1);
        if (y === null || v > top) { top = v; y = z; }
      }
      return y;
    }
    // What one's status does first: whether it keeps it from acting (held; before, in the port)
    function held(x) {
      const s = x.st;
      if ((s === SLEEP || s === FREEZE) && x.f.boss > 0) {
        if (x.lost < Math.min(LOCK_MAX, x.cap || Infinity) && (s === SLEEP ? x.lost < x.slept : rnd() >= THAW)) { x.lost++; return true; }
        wake(x);
      } else if (s === SLEEP) {
        if (x.slept > 0) { x.slept--; return true; }
        x.st = 0;
      } else if (s === FREEZE) {
        if (rnd() >= THAW) return true;
        x.st = 0;
      } else if (s === PARA) { x.bit++; return rnd() < FULL_PARA; }
      return false;
    }
    // What its paralysis, its burn or its poison does last (after, in the port)
    function wear(x) {
      if (x.st === PARA) { const n = x.cap || PARA_TURNS; if (n && x.bit >= n) { x.st = x.bit = x.cap = 0; sorted = 0; } } else if (x.st === BURN || x.st === POISON) {
        const big = x.mine === 0 && (S.boss > 0 || x.f.boss > 0), turns = big ? BOSS_DOT : DOT_TURNS, n = Math.max(1, Math.floor(x.full / (big ? x.f.raw.hurt : 8)));
        calm = 0;
        if (tally !== null && x.mine === 0) tally[3 * x.burnt] += n;
        hurt(x, n);
        down(x);
        x.bit++;
        if (turns && x.bit >= turns && x.hp > 0) x.st = x.bit = 0;
      }
    }
    // One's action, and what a legend struck gives back
    function act(x) {
      let skip = false, done = 0;
      if (x.st > 0) skip = held(x);
      if (x.conf > 0 && !skip && --x.conf > 0 && rnd() < SELF_HIT) { calm = 0; hurt(x, x.f.raw.self); down(x); skip = true; }
      if (!skip) {
        if (x.mine > 0) { const y = target(x); done = attack(x, y, met(x, y).to, 1); } else {
          const n = mine();
          if (S.sweeps > 0 && n > 1) sweep(x, n); else { const y = anyOf(n); attack(x, y, met(y, x).from, power); }
        }
      }
      if (x.st !== 0 && over === 0 && x.hp > 0) wear(x);
      if (done > 0 && S.rages > 0 && over === 0) strikeBack();
    }

    // ---- A run ----
    // A course as the runs go by it, its foes made ready, each numbered by the weather it is met under
    const trips = new WeakMap();
    function lay(x) {
      const seen = x.skies.map(() => new Map());
      let foes = 0;
      const stages = x.stages.map((s) => {
        const of = seen[s.sky], foe = (raw) => { let f = of.get(raw); if (!f) of.set(raw, (f = fighter(raw, foes++, x.skies[s.sky], null))); return f; };
        return { ...s, boss: +s.boss, rages: +s.rages, mid: +s.mid, sweeps: +s.sweeps, foes: s.foes.map(foe), way: s.way && { ...s.way, list: s.way.list.map((e) => ({ w: e.w, f: e.f.map(foe) })) } };
      });
      const laid = { stages, foes, known: new Map() };
      trips.set(x, laid);
      return laid;
    }
    const lone = [null];
    // A stage's foes met, as the game's step sets the fight up: a wild one on a zone's way drawn first (way: wayFoe in
    // the port: the species, its level, its form, what making it draws, and whether it sleeps at night). A legend's
    // health and damage grow with your team (lift: the port's aura and meet), as it stands by then
    function begin(stage) {
      S = stage;
      const L = S.lift;
      let most = 0, back = S.back;
      power = S.power;
      if (L) {
        for (let i = 0; i < nA; i++) most += seats[i].f.up;
        const up = L.aura ? (most / nA) ** L.aura : 1, p = L.power * up ** 2 || 1;
        most = Math.floor(L.hp * (L.wide * (L.health * up)));
        power = L.on * p;
        back = L.back * p;
      }
      counter = back * COUNTER;
      burst = back * BURST;
      let foes = S.foes, naps = false;
      if (S.way) {
        let v = rnd() * S.way.total, f = S.way.list[0].f[0];
        for (const e of S.way.list) if ((v -= e.w) <= 0) { f = e.f[Math.floor(rnd() * e.f.length)]; break; }
        pass(S.way.draws + (f.raw.more ? 1 : 0));
        lone[0] = f;
        foes = lone;
        naps = f.raw.naps && rnd() < NIGHT_SLEEP;
      }
      nF = nA + foes.length;
      for (let i = 0; i < foes.length; i++) { const x = seats[nA + i]; x.f = foes[i]; x.hp = x.full = most || x.f.hp; x.st = x.slept = x.lost = x.bit = x.sure = x.cap = x.lock = 0; }
      for (let i = 0; i < nF; i++) { const x = seats[i]; x.on = x.due = x.conf = x.landed = 0; }
      if (naps) inflict(seats[nA], SLEEP);
      sentA = sentF = turn = calm = rage = over = 0;
      sendIn();
      order();
    }
    // The fight on to its end, for max steps at most: the steps taken; over then tells how: 1 the foes down, 2 yours,
    // 3 drawn out
    function play(max) {
      let steps = 0;
      while (over === 0 && steps < max) {
        steps++;
        if (changed > 0 && sendIn() > 0) continue;
        let x = null;
        do {
          if (q === qn) {
            turn++;
            for (let i = nA; i < nF; i++) if (seats[i].lock > 0) seats[i].lock--;
            if (++calm > STALL || turn > ROUNDS) { over = 3; return steps; }
            order();
          }
          x = queue[q++];
        } while (x.due === 0 || x.hp === 0);
        act(x);
      }
      return steps;
    }
    // Experience one of yours gets, and the levels it gains with it, where the fight can give it any (next: as it is a
    // level up, need: what that takes; gainXp in the port)
    let kos = 0;
    function feed(x, n) {
      const i = x.i, was = x.f;
      let f = was;
      for (xp[i] += n; f.grows > 0 && xp[i] >= f.raw.need; f = yours(f.raw.next)) xp[i] -= f.raw.need;
      if (f === was) return;
      x.f = f;
      x.full = f.hp;
      if (x.hp > 0) x.hp += f.hp - was.hp;
    }
    // A foe down that gives some (S.more): what each gets, then the candy of your companion, once enough are down (goal)
    // since its last (kos; the game's buddyKo)
    function gain(foe) {
      for (let i = 0; i < nA; i++) { const x = seats[i]; if (x.f.grows > 0) feed(x, Math.round(foe.raw.xp * (x.on > 0 ? XP_ON : 1) * (x.f.raw.buddy ? XP_BUDDY : 1) * S.more)); }
      for (let i = 0; i < nA; i++) { const x = seats[i]; if (x.f.goal && ++kos >= x.f.goal) { kos = 0; if (x.f.grows > 0) feed(x, x.f.raw.candy); } }
    }
    function share(from, to) { let left = 0, all = 0; for (let i = from; i < to; i++) { left += seats[i].hp; all += seats[i].full; } return left / (all || 1); }
    function heal() { for (let i = 0; i < nA; i++) { const x = seats[i]; x.hp = x.full; x.st = x.slept = x.lost = x.bit = x.conf = x.cap = 0; } }
    function runs(list, course, dice, n, out, o = 0, sums = null) {
      trip = trips.get(course) || lay(course);
      tally = sums;
      nA = list.length;
      // The course is let go of after the runs, one that fails too: the core is kept, and would keep all known of it
      try {
        for (let i = 0; i < MOST; i++) seats[i].mine = +(i < nA);
        for (let i = 0; i < nA; i++) seats[i].own = yours(list[i]);
        for (let r = 0; r < n; r++, o += 5) {
          for (let i = 0; i < 4; i++) state[i] = dice[4 * r + i];
          used = DRAWS;
          ties = 0;
          for (let i = 0; i < nA; i++) { const x = seats[i]; x.f = x.own; x.full = x.f.hp; x.sure = x.lock = 0; xp[i] = x.f.raw.xp; }
          heal();
          let steps = 0, won = 1, far = 0;
          kos = course.ko;
          for (let i = 0; i < trip.stages.length; i++) {
            const stage = trip.stages[i];
            if (stage.heal) heal();
            pass(stage.draws);
            begin(stage);
            steps += stage.steps + play(20000);
            // A fight drawn out goes to the side with more health left, its foe down as any other
            const down = over === 1 || (over === 3 && !stage.hard && share(0, nA) > share(nA, nF));
            if (down && S.more) gain(seats[nA].f);
            if (down || (over === 3 && stage.passes)) continue;
            won = 0;
            far = Math.min(1, Math.max(0, (stage.at + (1 - share(nA, nF))) / course.nodes));
            break;
          }
          out[o] = won; out[o + 1] = won ? share(0, nA) : far; out[o + 2] = steps; out[o + 3] = ties; out[o + 4] = turn;
        }
      } finally { trip = null; }
      return out;
    }
    btCore.like = like;
    return (btCore.core = { runs });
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
    const mask = (list) => list ? list.reduce((n, x) => n | (1 << code(x)), 0) : 0;
    const move = (key, on, tl = false) => {
      const mv = MV[key], hits = tl ? null : C.MULTI_HIT[key], fx = tl ? null : ST.MOVES[key], p = G.movePower(key, on);
      const hp = C.POWER_HP[key], when = C.POWER_IF[key];
      return { t: types.indexOf(mv.type), ph: mv.cat === 'phys', p, acc: G.moveAcc(key, on), st: own.includes(mv.type) ? 1.5 : 1, lo: G.minPower(key), hp: hits == null ? p : mv.power || 0, n: hits == null ? 0 : hits === '2-5' ? -1 : Array.isArray(hits) ? hits.length : hits, ps: Array.isArray(hits) ? [...hits] : null,
        variable: !!(hp || when), low: hp?.low, base: hp ? G.movePower(key) : 0, share: !hp || hp.low ? 0 : hp.foe ? 2 : 1, half: !!when?.half, foe: mask(when?.foe), self: mask(when?.self), fullAtk: !!when?.fullAtk, cure: !!when?.cure,
        dr: C.DRAIN[key] || 0, fs: fx ? code(fx[0]) : 0, fc: fx ? Math.min(fx[1], ST.capOf(key)) : 0, fire: mv.type === 'fire', tl };
    };
    const moves = [], ail = [], known = new Set(), add = (x) => moves.push(x) - 1, extra = (key) => (key && MV[key] ? add(move(key, m)) : -1);
    for (const [at, key] of G.learnOf(m)) {
      if (at > m.level || !MV[key]) continue;
      if (!C.MOVE_BLACKLIST.includes(key) && G.movePower(key, m) > 0 && !known.has(key)) { known.add(key); add(move(key, m)); }
      if (!(G.movePower(key) > 0) && ST.MOVES[key]) ail.unshift({ t: types.indexOf(MV[key].type), s: code(ST.MOVES[key][0]), c: Math.min(MV[key].acc || ST.MOVES[key][1], ST.capOf(key)) });
    }
    const n = moves.length, struggle = add(move('struggle', undefined, true)), last = n ? null : G.bestMoveAgainst(m, []);
    const typed = zone?.wb && `${zone.burst}-${own[0]}`;
    const none = last ? add({ ...move(last.key, m), p: last.power, acc: last.acc }) : struggle, burst = extra(typed && MV[typed] ? typed : zone?.burst), counter = extra(zone?.counter);
    const varHp = moves.reduce((v, x) => v | x.share | (x.half ? 2 : x.low ? 1 : 0), 0);
    const finish = varHp ? Array.from({ length: n }, (_, i) => i).sort((i, j) => moves[j].acc - moves[i].acc || moves[j].p - moves[i].p) : null;
    return {
      id: m.id, lv, hp: G.maxHp(m), atk: s.atk, def: s.def, spa: s.spa, spd: s.spd, spe: s.spe, t: own.map((x) => types.indexOf(x)), moves, n, struggle, none, burst, counter, ail, no: BT_STATUS.map((x, i) => i > 0 && i < 6 && !ST.canGet({ id: m.id }, x)),
      varHp, finish, cures: moves.some((x) => x.cure),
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
      return [made.get(known), s.atk, s.spa, G.maxHp(m)];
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
    // A course has fixed species. Leave a shuffled trio or a box whose Arceus can change places to the port.
    const mons = btOwn(base);
    if (f.trio) return null;
    let faces = 0;
    if (f.id !== 493) for (const m of mons) if (G.isArceus(m.id)) {
      const colour = m.shiny ? 1 : 2;
      if (faces & colour) return null;
      faces |= colour;
    }
    const types = Object.keys(NS.TYPE_CHART), key = `cc|${f.key}|0`, state = JSON.parse(JSON.stringify({ ...base, mons, under: btHome(base), team: [], road: null, muted: true, eventTeams: {}, teamAway: {} }));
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
        if (adv.zone?.id === 493) adv.zone.won = true;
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
          if (one.trio) return null;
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
    return { K, box, place, course: { stages, skies, nodes: stages.at(-1).at + 1, ko: state.buddy?.ko || 0 }, core: null };
  }
  // Some teams (their places in the arena's box) on n runs, their dice given: 5 numbers a run (btCore's runs), team after
  // team, BT_PART runs at a time, the page having its turn in between
  const BT_PART = 30;
  async function btCorePlay(job, arena, teams, dice, n) {
    const out = new Float64Array(teams.length * n * 5), core = (arena.core ||= btCore(arena.K));
    for (const [t, team] of teams.entries()) {
      const list = team.map((i) => arena.box[i]);
      for (let r = 0; r < n; r += BT_PART) {
        const m = Math.min(BT_PART, n - r);
        core.runs(list, arena.course, dice.subarray(r * 4, (r + m) * 4), m, out, (t * n + r) * 5);
        job.runs += m;
        if (btDue()) await btYield();
        if (job.stop) throw new Error('stopped');
      }
    }
    return out;
  }
