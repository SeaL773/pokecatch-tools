  // ---------- Game Corner coin pusher (game v0.6.1) ----------
  // The pusher is a table of the game's CoinPusher model (a page global, window.CoinPusher: the namespace leaves it
  // out), which the casino screen steps every frame while the pusher shows (pushT hands it out); the live table is only
  // read. A medal starts where the launcher is, bounces ROWS times STEP to either side off the walls and lands on the
  // pusher plate 760 ms later.
  // The bounces come from the table's own rng (CoinPusher.rng on the table's seed). Only a drop's path draws from it (two
  // a bounce row, then the sky, wall, coin shower and landing checks), and each coin a shower drops (two), and laying a
  // new table out (none for one from the save): stepping and landing draw nothing. Followed frame by frame from the
  // table's start, each drop (the gauge moving on) is replayed on a copy of the rng, so the next drop's bounces are
  // known: where a medal from any spot lands.
  // The launcher sweeps the plate and back over 3.2 s of the table's time, 1.6 s at ×100 medals a launch, counted from
  // the table's first frame (it starts at the time the save held; that frame steps it none to a few times) and never
  // reset until a reload: the ×N button's clicks are the only other input. A tap on the table, the game's own control,
  // drops one medal from where the launcher is on that frame. Its landing shows whether all this holds: the medals
  // riding the plate push one another (and nothing else does), so the frame it lands in, replayed from the riders of
  // the frame before, puts it exactly where it is.
  const PUSH_QTY = [1, 5, 10, 50, 100];
  const pushOn = () => { try { return NS.CasinoPushOn?.() === true; } catch { return false; } };
  // The game's model, read only, while it has what following the draws takes; it runs on stand-in tables alone
  const pushCP = () => { const CP = window.CoinPusher; return CP && ['create', 'path', 'rng', 'step'].every((k) => typeof CP[k] === 'function') ? CP : null; };
  const pushEl = (sel) => document.getElementById('screen-casino')?.querySelector(sel) ?? null;
  // The live table while the pusher shows, else null
  function pushTable() {
    try {
      if (NS.App?.current !== 'casino' || document.getElementById('screen-casino')?.dataset.tab !== 'push' || document.getElementById('cs-root')?.hidden !== false) return null;
      const tb = NS.Screens?.casino?.pushT?.();
      return tb && tb.P && Array.isArray(tb.coins) && Array.isArray(tb.air) && Number.isFinite(tb.t) ? tb : null;
    } catch { return null; }
  }
  const pushPeriod = (qty) => (qty >= 100 ? 1.6 : 3.2);
  // The game's ×N sets the launcher's speed and the gap between medals; the script's own sets the medals in its rounds
  function pushGameQty() { const m = /×\s*(\d+)/.exec(pushEl('.cs-uqty')?.textContent || ''); return m ? +m[1] : 10; }
  const pushQty = () => (PUSH_QTY.includes(pushRound) ? pushRound : 10);
  function cyclePushQty() {
    pushRound = PUSH_QTY[(PUSH_QTY.indexOf(pushQty()) + 1) % PUSH_QTY.length];
    store.set('pushQty', pushRound);
    render();
  }
  const PUSH_SPACING = { 1: 0.26, 5: 0.20, 10: 0.14, 50: 0.07, 100: 0.035 };
  const pushSpacing = (qty) => PUSH_SPACING[qty];
  // The launcher's phase: the time it has swept since the table's first frame, at the speed of each stretch. The
  // save's table, read while there is no live one, is where the next one starts.
  let pushClock = null, pushBase = null, pushRng = null, pushRaf = 0;
  function pushSync() {
    let tb = null;
    try { tb = NS.Screens?.casino?.pushT?.() || null; } catch {}
    if (!tb) {
      pushClock = null; pushRng = null; pushTap = null; pushOther = null; pushLands = null;
      try { const s = NS.Game.S.casino?.push?.tb; pushBase = { had: !!s, t: +s?.t || 0, gg: +s?.gg || 0 }; } catch { pushBase = null; }
      return;
    }
    // A table made before this page's script saw the save: read the save now (its table is where this one started).
    // The launcher starts half a step past the save's time, give or take a step or so, till a landing tells — only
    // when the save was written long before the table's current time the phase may be off by any part of a sweep:
    // the clock guesses then, and a landing's full-sweep search (pushPhases) tells how far.
    if (pushClock?.tb !== tb) {
      const rate = 1 / pushPeriod(pushGameQty());
      if (pushBase == null) {
        try { const s = NS.Game.S.casino?.push?.tb; pushBase = { had: !!s, t: +s?.t || 0, gg: +s?.gg || 0 }; } catch { pushBase = null; }
      }
      pushClock = pushBase == null ? { tb, lost: true }
        : { tb, at: pushBase.t + tb.P.DT / 2, acc: 0, rate, rate0: rate, guess: tb.t - pushBase.t > 2 };
    }
    if (pushRng?.tb !== tb) pushRngStart(tb);
  }
  const pushPhase = (c, t) => (((c.acc + (t - c.at) * c.rate) % 1) + 1) % 1;
  const pushAimAt = (P, u) => { const e = P.R + 2; return e + (P.W - 2 * e) * (u < 0.5 ? u * 2 : 2 - u * 2); };
  // A click anywhere may open the pusher: its first frame is watched. The ×N button: the game reads the new count from
  // the next frame on. This runs first (capture), on the old one.
  function pushClick(e) {
    try {
      pushWake();
      if (e.target?.closest?.('#screen-casino .cs-ulaunch, #screen-casino .cs-uauto')) pushOtherInput();
      if (!e.target?.closest?.('#screen-casino .cs-uqty')) return;
      pushSync();
      const c = pushClock;
      if (!c || c.lost) return;
      const next = PUSH_QTY[(PUSH_QTY.indexOf(pushGameQty()) + 1) % PUSH_QTY.length];
      c.acc += (c.tb.t - c.at) * c.rate; c.at = c.tb.t; c.rate = 1 / pushPeriod(next);
    } catch {}
  }
  // The table's draws from now on, the i-th without taking it
  const pushDraw = (s, i) => { while (s.buf.length <= i) s.buf.push(s.gen()); return s.buf[i]; };
  // A drop from x0 on the draws d(i): where it lands, and the gauge after it
  function pushPath(P, x0, d, gauge, need) {
    let n = 0;
    const tb = { P, gauge, need, rand: () => d(n++) };
    const p = pushCP().path(tb, x0);
    return { x: p.x, y: p.y, rain: p.rain ? Math.max(0, Math.round(+p.rain.n) || 0) : 0, n, gauge: tb.gauge };
  }
  // Where the next medal from x0 lands, while the draws are followed
  const pushLandAt = (P, x0) => pushPath(P, x0, (i) => pushDraw(pushRng, i), pushRng.gauge, pushRng.need).x;
  const pushExact = (tb) => !!(pushRng && pushRng.ok && pushRng.tb === tb);
  // Keep enough consumed draws to rewind around a landing, even with other medals still in flight.
  // The working set slides with the game; a long session never replays the seed from index zero.
  const PUSH_HISTORY = 2048, PUSH_FLIGHT = 760;
  function pushAt(s, k) {
    const tape = s.tape, i = k - tape.start;
    while (tape.draws.length <= i) tape.draws.push(tape.gen());
    return tape.draws[i];
  }
  // The absolute tape is independent of the prediction cursor. Discard old history in batches
  // rather than shifting thousands of draw values for every medal on a long-running table.
  function pushSeek(s, k) {
    if (k > s.k) pushDraw(s, k - s.k - 1);
    const used = s.buf.splice(0, k - s.k);
    s.ahead = Math.max(s.ahead, k); s.k = k;
    const trim = k - PUSH_HISTORY - s.tape.start;
    if (trim >= 256) { pushAt(s, k - 1); s.tape.draws.splice(0, trim); s.tape.start += trim; }
    return used;
  }
  function pushLose(s) {
    s.ok = false; s.witness = null; s.checks.length = 0; s.hits = null;
    s.recover = !!(s.gen && pushClock?.tb === s.tb && !pushClock.lost);
  }
  function pushGap(s, frame) {
    pushLose(s); s.log.length = 0; s.pend.length = 0; s.ignoreUntil = frame + PUSH_FLIGHT;
  }
  function pushRngStart(tb) {
    const seen = new WeakSet(tb.coins);
    for (const o of tb.air) seen.add(o);
    const s = pushRng = { tb, ok: false, recover: false, gauge: tb.gauge, need: tb.need, t: tb.t, pend: [], seen,
      checks: [], log: [], shower: 0, rains: 0, rainGuardUntil: -Infinity, drops: 0, lastDrop: -Infinity, lastSky: tb.t,
      mc: NS.Game.S.casino?.push?.mc || 0, fixed: false, miss: 0, fits: 0, prev: pushRiders(tb) };
    const CP = pushCP(), base = pushBase;
    if (!CP || !base || !Number.isFinite(tb.seed)) return;
    // Whether the table came out of the save or was laid out fresh says which draws its making took. Read late, the
    // save cannot always tell; the layout that finds the tape's start was the one.
    for (const had of [base.had, !base.had]) {
      const next = CP.create(had ? { FILL: 0 } : {}, tb.seed).rand(), gen = CP.rng(tb.seed), past = [];
      let found = false;
      for (let k = 0; k < 4096; k++) {
        const v = gen();
        if (v !== next) { past.push(v); continue; }
        past.push(next);
        Object.assign(s, { tape: { gen, draws: past, start: 0 }, gen: () => pushAt(s, s.ahead++), ahead: k + 1,
          buf: [next], k, ok: (had ? base.gg : 0) === tb.gauge });
        found = true;
        break;
      }
      if (found) break;
    }
    if (s.ok) return;
    pushLose(s);
  }
  const pushRiders = (tb) => ({ t: tb.t, yp: tb.yp, wall: tb.wallUntil, air: tb.air.map((o) => ({ ...o })) });
  // es() calls path before land/sky/rain, then the game steps the table. Path includes the sky,
  // wall and rain rolls. Fixed sky loot, the mega counter and refilling the Auto queue draw nothing
  // from this stream; rain() alone takes another two draws per coin, on the frame it appears.
  function pushFollow(tb, stamp) {
    const s = pushRng, P = tb.P, frame = Number.isFinite(stamp) ? stamp : tb.t * 1000;
    if (pushClock?.lost && (s.ok || s.recover)) pushLose(s);
    if (s.frame === undefined && !s.ok) s.ignoreUntil = frame + PUSH_FLIGHT;
    // An observed drop which was already due on the previous game frame cannot own a new
    // coordinate now. It may have left the field before we saw it. Check both possible RAF orders.
    const age = (d, late) => Number.isFinite(stamp) ? (late ? s.frame - d.before : frame - d.at) : (tb.t - d.t) * 1000;
    const wasDue = (d) => Number.isFinite(stamp) ? s.frame - d.at >= PUSH_FLIGHT && s.olderFrame - d.before >= PUSH_FLIGHT : (s.t - d.t) * 1000 >= PUSH_FLIGHT;
    while (s.pend.length && wasDue(s.pend[0])) s.pend.shift();
    if (tb.gauge !== s.gauge) {
      const d = { t: s.t, at: frame, before: s.frame, k: s.k, gauge: s.gauge, need: s.need,
        rains: s.rains, id: ++s.drops, u: pushClock && !pushClock.lost ? pushPhase(pushClock, s.t) : NaN };
      pushSawTap(tb, s.t);
      s.lastDrop = s.t;
      const mc = NS.Game.S.casino?.push?.mc || 0;
      if (tb.gauge < s.gauge || (s.mc && !mc)) s.lastSky = s.t;
      s.mc = mc;
      if (!s.gen && tb.gauge !== s.gauge + 1 && !(tb.gauge === 0 && s.gauge + 1 >= (s.need || P.SKY.every))) {
        pushGap(s, frame);
      } else if (s.gen) {
        const r = pushPath(P, P.W / 2, (i) => pushDraw(s, i), s.gauge, s.need);
        d.draws = pushSeek(s, s.k + r.n);
        if (r.gauge !== tb.gauge) {
          // Missed launches: neither their clock phases nor the ownership of their medals are known.
          pushGap(s, frame);
        } else {
          s.pend.push(d); s.log.push(d); if (s.log.length > 80) s.log.shift();
          if (s.ok) s.shower += r.rain;
        }
      } else s.pend.push(d);
      s.gauge = tb.gauge;
    }
    s.need = tb.need;
    const air = [], field = [];
    let newRider = false;
    for (const o of tb.air) if (!s.seen.has(o)) {
      s.seen.add(o);
      if (o.k === 'c') air.push(o); else newRider = true;
    }
    for (const o of tb.coins) if (!s.seen.has(o)) {
      s.seen.add(o);
      if (o.k === 'c') field.push(o);
    }
    // A medal pushed off the plate on its first frame is in the coins already. Rain goes straight into the coins
    // before the step moves riders there; riders keep their identity. The page's frame order can put this watcher on
    // either side of the game's: when the two possible game times disagree on what is due during a shower, no medal
    // is credited.
    let direct = 0, ambiguous = false;
    if (field.length && s.pend.length) {
      const due = (late) => {
        let n = 0;
        for (const d of s.pend) {
          if (!(age(d, late) + 1e-6 >= PUSH_FLIGHT)) break;
          n++;
        }
        return Math.min(field.length, Math.max(0, n - air.length));
      };
      const a = due(false), b = due(true);
      // Rain is added first, so the last direct new coin is the (single) due medal.
      if (a !== b && (!s.ok || s.shower || tb.t <= s.rainGuardUntil)) ambiguous = true;
      else direct = Math.max(a, b);
    }
    if (ambiguous || s.pend.length > 64) {
      pushGap(s, frame);
    } else {
      const n = air.length + direct;
      for (let i = 0; i < n; i++) {
        const d = s.pend[0];
        if (!d || frame <= s.ignoreUntil) break;
        if (!(age(d, false) + 1e-6 >= PUSH_FLIGHT || age(d, true) + 1e-6 >= PUSH_FLIGHT)) break;
        s.pend.shift();
        // Several arrivals in one frame don't identify the source of each observed coordinate.
        if (n !== 1) { s.witness = null; continue; }
        const o = air[0] || field[field.length - 1];
        // Field physics includes the whole pile. Its position is observable, but the riders-only
        // replay can't verify it. A simultaneous new sky rider also changes the collision order.
        if (air.length && !newRider && Number.isFinite(d.u)) pushCheck(d, o, tb);
        else s.witness = null;
      }
      const rain = field.length - direct;
      if (rain && s.gen) {
        s.rains += rain; s.shower = Math.max(0, s.shower - rain);
        pushSeek(s, s.k + 2 * rain);
      }
    }
    s.prev = pushRiders(tb); s.t = tb.t; s.olderFrame = s.frame; s.frame = frame;
    if (s.recover && s.checks.length) pushRecover(s);
  }
  // Replay only an observed air medal: it was still on the plate, so field coins could not have
  // nudged it. Reuse one stand-in for every candidate for this observation. With no other riders
  // its x cannot change at all. Never advance the live table or its private generator.
  function pushFits(s, obs, k, dv) {
    const { d, prev, n, x } = obs, P = s.tb.P;
    const u = ((d.u + dv) % 1 + 1) % 1;
    const p = pushPath(P, pushAimAt(P, u), s.ok && d.draws ? (i) => d.draws[i] : (i) => pushAt(s, k + i), d.gauge, d.need);
    if (n && (prev.air.length || s.ok)) {
      const cp = pushCP(), ride = obs.ride ||= cp.create({ FILL: 0 }, 1);
      const m = { x: p.x, y: p.y, k: 'c', r: P.R };
      Object.assign(ride, { P, t: prev.t, yp: prev.yp, wallUntil: prev.wall, air: [...prev.air.map((o) => ({ ...o })), m] });
      ride.coins.length = 0; ride.out.length = 0;
      for (let i = 0; i < n; i++) cp.step(ride);
      if (!ride.air.includes(m)) return null;
      p.x = m.x;
    }
    return Math.abs(p.x - x) < 1e-6 ? p : null;
  }
  function pushFixPhase(s, dv) {
    pushClock.acc += dv; pushClock.guess = false; s.fixed = true;
    for (const d of s.pend) d.u += dv;
  }
  // A guessed clock may be off by any part of a sweep: search the whole of it; a clock anchored when the table was
  // made, only by a few steps' worth of frames
  const pushPhases = (s) => s.fixed ? [0] : pushClock?.guess ? Array.from({ length: 128 }, (_, i) => i / 128)
    : [-1, 0, 1, 2, 3, 4].map((j) => (0.5 - j) * s.tb.P.DT * pushClock.rate0);
  function pushCheck(d, o, tb) {
    const s = pushRng, n = Math.round((tb.t - s.prev.t) / tb.P.DT);
    if ((!s.ok && !s.recover) || n < 0 || n > 8 || !Number.isFinite(o.x)) return;
    const obs = { d, x: o.x, prev: s.prev, n };
    if (s.recover) {
      if (s.checks.length >= 12) { s.checks.length = 0; s.witness = null; }
      s.checks.push(obs);
      return;
    }
    const ok = pushPhases(s).filter((dv) => pushFits(s, obs, d.k, dv));
    if (!ok.length) { if (++s.miss >= 3) pushLose(s); return; }
    s.miss = 0;
    if (ok.length > 1 && pushClock?.guess) {
      // A guessed sweep may match at more than one phase; the next landing's phases cut the list down
      s.hits = (s.hits ?? ok).filter((dv) => ok.includes(dv));
      if (s.hits.length === 1) ok.splice(0, ok.length, s.hits[0]);
      else { if (!s.hits.length) s.hits = ok; return; }
    }
    if (ok.length === 1) { pushFixPhase(s, ok[0]); s.fits++; }
  }
  // Rebuild from the second witness through every later drop, those still in flight included. A path's length varies
  // with a sky or rain roll, and each shower seen on the field took two draws after that frame's launch. The game's
  // own generator is at the far end of the rolling buffer already.
  function pushRelock(s, d, k, dv) {
    const drops = s.log.filter((p) => p.id >= d.id);
    if (drops[0] !== d || drops.length !== s.drops - d.id + 1 || k < s.tape.start) return false;
    let rains = d.rains, shower = 0;
    for (const p of drops) {
      k += 2 * (p.rains - rains); shower = Math.max(0, shower - (p.rains - rains));
      p.k = k; p.draws = null; rains = p.rains;
      const r = pushPath(s.tb.P, s.tb.P.W / 2, (i) => pushAt(s, k + i), p.gauge, p.need);
      k += r.n; shower += r.rain;
    }
    s.buf.length = 0; s.ahead = s.k = k + 2 * (s.rains - rains);
    s.shower = Math.max(0, shower - (s.rains - rains)); s.rainGuardUntil = s.tb.t + 3.6;
    s.ok = true; s.recover = false; s.miss = 0; s.fits += 2;
    s.checks.length = 0; s.witness = null; pushFixPhase(s, dv);
    pushLands = null;
    return true;
  }
  // Search for the first observation in small slices a frame; the second tests only the starts the first one's
  // matches imply, never a fresh window. Relocked only when exactly one candidate fits both.
  function pushRecover(s) {
    const now = () => globalThis.performance?.now() ?? Date.now(), until = now() + 3;
    for (let work = 0; s.checks.length && work < 64 && now() <= until; work++) {
      const o = s.checks[0], d = o.d;
      if (!o.hits) {
        const w = s.witness;
        o.proofs = w?.d.id === d.id - 1 ? w.hits : null;
        o.rainGap = w ? 2 * (d.rains - w.d.rains) : 0;
        o.hits = []; o.phases = pushPhases(s); o.j = 0;
        o.start = Math.max(s.tape.start, d.k - 50); o.end = d.k + 300;
      }
      let k, dv;
      if (o.proofs && o.j < o.proofs.length) {
        const p = o.proofs[o.j++]; k = p.next + o.rainGap; dv = p.dv;
      } else if (!o.proofs && o.start + Math.floor(o.j / o.phases.length) <= o.end) {
        k = o.start + Math.floor(o.j / o.phases.length); dv = o.phases[o.j++ % o.phases.length];
      } else {
        if (o.proofs && o.hits.length === 1 && pushRelock(s, d, o.hits[0].k, o.hits[0].dv)) return;
        if (o.proofs && !o.hits.length) { o.proofs = null; o.j = 0; continue; }
        s.witness = o.hits.length ? { d, hits: o.hits } : null;
        s.checks.shift(); continue;
      }
      if (k < s.tape.start) continue;
      const p = pushFits(s, o, k, dv);
      if (p) o.hits.push({ k, dv, next: k + p.n });
    }
  }
  // Every frame while the Game Corner is open (a click or the tick starts it): the table's start, then what it draws
  function pushWatch(stamp) {
    pushRaf = 0;
    if (NS?.App?.current !== 'casino') return;
    if (document.hidden) {
      pushAwake = Date.now();
      // The tool came back to life behind the hidden page: the wait it was holding is over.
      if (pushNote?.why === 'hidden') { pushNote = null; render(); }
    } else if (pushAwake) { pushAwake = 0; render(); }
    try {
      pushSync();
      if (pushRng && pushTable() === pushRng.tb) pushFollow(pushRng.tb, stamp);
    } catch {
      const s = pushRng;
      if (s) {
        pushGap(s, Number.isFinite(stamp) ? stamp : s.tb.t * 1000);
        s.t = s.tb.t; s.gauge = s.tb.gauge; s.need = s.tb.need;
      }
    }
    pushRaf = requestAnimationFrame(pushWatch);
  }
  function pushWake() { if (!pushRaf && NS) pushRaf = requestAnimationFrame(pushWatch); }
  // Where to land. Coins alone: the middle. In runs of the game's own model, hundreds of medals landing in one place
  // bring back about a third of what they cost when that place is within 20 px of the middle, and less the further out
  // (a tenth by the walls, where the pile spills into the side holes); what one medal pushes off in the next seconds is
  // when, not how much, so nothing is run for that. Prizes are another matter: one from the sky lands on the plate, and
  // medals landing in the middle crowd it along the plate to a wall and into a side hole (none of 982 was won in those
  // runs). So while a prize is not past the fences yet, medals push it: straight behind it within PUSH_BAND of a paying
  // lane's middle, else to its far side from that lane, which crowds it toward the lane. In the same model, on a table
  // warmed up in the middle, one prize from each sky slot pushed alone was won 28 times in 30 (off the lanes, 17 of 18
  // with an 18 px nudge, 14 with 10 px). With a prize every 100 medals, several are in play at once and each drop goes
  // behind the next in turn: in 8 runs of 1200 drops, 59 of the 85 settled were won with 18 px alone and 10 px in turn
  // (58 of 87 with 10 px always, 49 of 81 with 18 px; in 4 runs always pushing the frontmost, 14 of 39), coins back
  // falling from a third to 23%.
  // A prize past the fences in a paying lane is won whatever lands, and sooner with medals in the middle: on three
  // tables, 34 of 36 such prizes dropped in within 150 medals landing in the middle, 16 with medals straight behind
  // them, which brought back about half the coins. So no medal goes behind it.
  // Each ×N round waits 1.5–4 s. Within it each medal waits only for the game's launch cooldown and its own aimed
  // frame; if a whole sweep misses the spot, the closest observed landing will do.
  const PUSH_BAND = 23, PUSH_NUDGE = 18, PUSH_NUDGE_TURNS = 10;
  // The paying lanes' middles, from the table's bins
  function pushLanes(P) {
    const out = [];
    let at = 0;
    for (const b of Array.isArray(P.BINS) ? P.BINS : []) { if (b.k !== 'lost') out.push(at + b.w / 2); at += b.w; }
    return out;
  }
  // Push the goals' prizes in turn, the foremost of each; else the jackpots in turn, else all unsettled prizes, leaving
  // alone those the odds found hopeless (pushHopeless). With none, aim for the middle. The odds' copies of the table
  // pass their own turn and goals, and leave none alone.
  let pushTurn = 0;
  function pushSteer(tb, { lanes = pushLanes(tb.P), turn = pushTurn, goals = pushGoals, skip = pushHopeless(tb) } = {}) {
    const P = tb.P, mid = P.W / 2, fence = pushFenceY(P);
    if (!lanes.length) return { x: mid, o: null, all: [] };
    let all = [], rank = 3;
    for (const it of tb.coins.concat(tb.air)) {
      if (it.k !== 'it' || !(it.y < fence) || skip?.has(it)) continue;
      const p = pushPrizeFrom(it.item, it.g), r = goals.includes(pushKey(p)) ? 0 : pushTop(p) ? 1 : 2;
      if (r < rank) { all = [it]; rank = r; } else if (r === rank) all.push(it);
    }
    all.sort((a, b) => b.y - a.y);
    if (rank === 0) {
      const seen = new Set();
      all = all.filter((it) => { const k = pushKey(pushPrizeFrom(it.item, it.g)); if (seen.has(k)) return false; seen.add(k); return true; });
    }
    if (!all.length) return { x: mid, o: null, all };
    const o = all[turn % all.length];
    const c = lanes.reduce((a, b) => (Math.abs(b - o.x) < Math.abs(a - o.x) ? b : a));
    const x = Math.abs(o.x - c) <= PUSH_BAND ? o.x : o.x + Math.sign(o.x - c) * (all.length > 1 ? PUSH_NUDGE_TURNS : PUSH_NUDGE);
    return { x: Math.min(P.W - P.R - 2, Math.max(P.R + 2, x)), o, all };
  }
  // Where a medal from each of 129 spots along the launcher's sweep lands on the draws now, kept till they move on
  let pushLands = null;
  function pushReachAt(P, land) {
    const xs = [];
    for (let i = 0; i <= 128; i++) xs.push(land(pushAimAt(P, i / 256)));
    return xs;
  }
  function pushReach(P) {
    const s = pushRng;
    if (pushLands?.s !== s || pushLands.k !== s.k) {
      pushLands = { s, k: s.k, xs: pushReachAt(P, (x) => pushLandAt(P, x)) };
    }
    return pushLands.xs;
  }
  // The spot a medal is aimed at: pushSteer's, unless no medal can land there on the draws now (one strays up to ROWS
  // × STEP to one side, so a spot by a wall is out of reach on about half of them). Then the closest spot one can reach,
  // if that still pushes the prize the same way, else the middle.
  function pushWant(tb, s = pushSteer(tb), reach = null) {
    if (!s.o || (!reach && !pushExact(tb))) return s.x;
    let c = Infinity;
    for (const l of reach || pushReach(tb.P)) if (Math.abs(l - s.x) < Math.abs(c - s.x)) c = l;
    if (Math.abs(c - s.x) <= 2) return s.x;
    return (c - s.o.x) * (s.x - s.o.x) > 0 ? c : tb.P.W / 2;
  }
  let pushPend = null, pushNote = null;
  // The table Auto drop last worked the odds out for (or found none to work out): on another, or when switched on, it
  // works them out before its next medal (pushAutoNext)
  let pushAutoOdds = null;
  // The last frame that arrived with the page hidden: rAF does not tick a page the browser has put away, so frames
  // behind document.hidden mean a keep-alive tool holds the page awake and the game runs there for real.
  let pushAwake = 0;
  const pushAsleep = () => document.hidden && Date.now() - pushAwake > 2500;
  let pushTap = null, pushOther = null, pushSending = false;
  // A game launch or a player's tap can get ahead of ours in the game's own queue: the next tap waits as after any drop
  function pushOtherInput() {
    const tb = pushTable();
    if (tb) pushOther = { tb, t: tb.t };
  }
  function pushPointer(e) { if (!pushSending && e.target === pushBoard()) pushOtherInput(); }
  // The drop seen at the table time of our tap is that tap's: the next medal of the round may go
  function pushSawTap(tb, t) {
    if (pushTap?.tb === tb && pushTap.t === t) pushTap.observed = true;
  }
  const pushGameAuto = () => pushEl('.cs-uauto')?.getAttribute('aria-pressed') === 'true';
  const pushBoard = () => pushEl('.cs-ubox canvas:not(.cs-u3d)');
  const pushCoins = () => { try { return Math.max(0, +NS.Game.itemCount('coin') || 0); } catch { return 0; } };
  // Why a drop cannot go now, or ''
  function pushBlock(tb) {
    if (!rulesAccepted) return 'rules';
    if (!ownsGameLock()) return 'lock';
    if (pushAsleep()) return 'hidden';
    if (!tb) return 'closed';
    if (pushGameAuto()) return 'gameauto';
    if (!pushClock || pushClock.tb !== tb || pushClock.lost) return 'sync';
    if (pushCoins() - tb.P.COIN < pushKeep) return 'keep';
    if (!pushBoard()) return 'board';
    return '';
  }
  function pushCancel() {
    if (pushPend) { clearTimeout(pushPend.timer); if (pushPend.raf) cancelAnimationFrame(pushPend.raf); }
    pushPend = null;
  }
  // A drop that cannot go: the automatic drops stop
  function pushFail(why) {
    pushCancel();
    if (pushAuto) { pushAuto = false; store.set('pushAuto', false); pushRunSet(false); }
    pushNote = { why, auto: true };
    render();
  }
  function pushArm() {
    pushNote = null;
    pushRunSet(true); // an auto run restored by a reload opens its ledger as soon as the tallies are there
    // The game sweeps its launcher faster at ×100: the wait before a round shrinks with the sweep.
    const [lo, hi] = pushPeriod(pushGameQty()) < 3 ? [800, 2000] : [1500, 4000];
    pushPend = { left: pushQty(), timer: setTimeout(pushAim, randInt(lo, hi)), raf: 0 };
  }
  function pushAim() {
    const round = pushPend;
    if (!round) return;
    round.timer = null;
    const tb = pushTable(), why = pushBlock(tb);
    if (why === 'hidden') { pushCancel(); pushNote = { why }; render(); return; }
    if (why) return pushFail(why);
    const P = tb.P, span = P.W - 2 * (P.R + 2), start = tb.t, sweep = 1 / pushClock.rate, until = start + 2 * sweep;
    const lastDrop = pushRng?.tb === tb ? pushRng.lastDrop : undefined;
    let seen = tb.t, gauge = tb.gauge, moved = Number.isFinite(lastDrop) && lastDrop !== pushTap?.t ? lastDrop : -Infinity, best = Infinity;
    const frame = () => {
      if (pushPend !== round || pushGoalCheck()) return;
      round.raf = 0;
      awakeNow(); // an aiming frame is out: the keeper clock, if one runs behind this tab, should run full rate
      try {
        const now = pushTable(), no = pushBlock(now);
        if (no === 'hidden') { pushCancel(); pushNote = { why: no }; render(); return; }
        if (no || now !== tb) return pushFail(no || 'closed');
        // A medal the game is dropping (a launch of ×N still going) would queue the tap behind it, at another spot
        if (tb.gauge !== gauge) {
          if (pushTap?.tb !== tb || pushTap.t !== seen || pushTap.gauge !== gauge) moved = tb.t;
          gauge = tb.gauge;
        }
        if (pushOther?.tb === tb) moved = Math.max(moved, pushOther.t);
        // Where the medal lands moves as fast as the launcher, this far in one frame's steps
        const c = pushClock, near = 0.55 * 2 * span * c.rate * Math.max(P.DT, tb.t - seen);
        seen = tb.t;
        const x = pushAimAt(P, pushPhase(c, tb.t)), at = pushExact(tb) ? pushLandAt(P, x) : x, want = pushWant(tb), off = Math.abs(at - want);
        // Frames can step over the spot (they fall on the same phases every sweep, and a spot by a fold of the bounces
        // is passed in a moment): after a whole sweep, as close as it came will do
        const ready = pushTap?.tb !== tb || ((pushTap.observed || tb.gauge !== pushTap.gauge) && tb.t - pushTap.t >= pushTap.spacing);
        if (ready && (off <= near || (tb.t - start > sweep && off <= best + near)) && tb.t - moved >= 0.5) return pushFire(tb);
        if (tb.t - start <= sweep) best = Math.min(best, off);
        if (tb.t > until) return pushFail('miss');
        pushPend.raf = requestAnimationFrame(frame);
      } catch { pushFail('error'); }
    };
    pushPend.raf = requestAnimationFrame(frame);
  }
  function pushFire(tb) {
    const el = pushBoard();
    if (!el) return pushFail('board');
    const r = el.getBoundingClientRect(), Ev = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent;
    const at = { bubbles: true, cancelable: true, composed: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
    // The game's own ×N sets the gap before it takes the next medal
    pushTap = { tb, t: tb.t, gauge: tb.gauge, spacing: pushSpacing(pushGameQty()), observed: false };
    pushSending = true;
    try {
      el.dispatchEvent(new Ev('pointerdown', { ...at, buttons: 1 }));
      el.dispatchEvent(new Ev('pointerup', { ...at, buttons: 0 }));
    } finally { pushSending = false; }
    pushTurn++;
    if (--pushPend.left > 0) pushAim();
    else { pushPend = null; pushAutoNext(); }
    render();
  }
  // A round of Auto drop, once nothing blocks it. Before it, the odds (pushOddsStart), when switched on or on another
  // table, unless those worked out are up to date: so no medal goes for a prize no run of them got in (pushHopeless).
  // While odds are worked out, by it or by you, it waits, and goes on once they are in, or fail or stop. With no prize
  // open it drops at once; with the draws not followed yet it drops too (its landings find them), and works the odds
  // out before the first round after.
  function pushAutoNext() {
    if (pushGoalCheck() || !pushAuto || pushPend) return;
    pushSync();
    const tb = pushTable(), why = pushBlock(tb);
    // The background is a pause and not an end: the game stands still till the tab comes back, so waiting for it
    // is only waiting for the next round. Everything else that stops the drops ends them.
    if (why === 'hidden') { pushNote = { why }; render(); return; }
    if (why) return pushFail(why);
    if (pushAutoOdds !== tb) {
      const o = pushOdds;
      if ((o?.tb === tb && !o.error && o.done >= o.runs && !pushOddsStale()) || !pushOddsOpen(tb).length) pushAutoOdds = tb;
      // A save read late leaves the launcher guessed: one round's landing finds it, so that round goes without the
      // odds, which would be worked out on a phase they can't trust (and redone once the landing fixes it)
      else if (pushClock?.guess) return pushArm();
      else if (pushOddsStart()) { pushAutoOdds = tb; if (!pushOddsJob) return pushArm(); return; }
    }
    // The first trial's word decides the round: none starts while the odds wait for their snapshot or work it out.
    if (pushOddsJob?.o.tb === tb && !pushOddsJob.o.done && !pushOddsJob.o.error) return;
    pushArm();
  }
  // A page that comes back out of the background continues the wait it was holding, with no switching on again
  function pushVisible() {
    if (!document.hidden && pushAuto && pushNote?.why === 'hidden') { pushNote = null; pushAutoNext(); render(); }
  }
  document.addEventListener('visibilitychange', () => pushVisible());
  function setPushAuto(on) {
    pushCancel(); pushNote = null;
    pushAuto = on; store.set('pushAuto', on);
    pushRunSet(on);
    if (on) unpause('push');
    pushAutoOdds = null;
    if (on) pushAutoNext();
    syncControls();
    render();
  }
  function setPushKeep(v) { pushKeep = clampKeep(v); store.set('pushKeep', pushKeep); pushAutoNext(); }
  // The goals: each the game's count of that prize won at the pusher when it was set, or when this page first read it.
  // Once a count rises that goal is won and dropped; once none is left, the automatic drops stop. Pachinko pays its
  // stones and candies into the game's all-time count too, so an item goes by the pusher's own count
  // (S.casino.sess.push.items), taken again should you reset it; a gem by the all-time one (S.casino.n.items), which
  // counts it by tier and which only the pusher raises.
  let pushGoalAt = null;
  const pushWon = (key) => {
    try {
      const C = NS.Game.S.casino, won = key.startsWith('gem-') ? C?.n?.items : C?.sess?.push?.items;
      return Math.max(0, Math.floor(+won?.[key] || 0));
    } catch { return 0; }
  };
  const pushGoalSave = () => store.set('pushGoal', pushGoals.length ? pushGoals : null);
  function pushGoalToggle(key) {
    if (typeof key !== 'string' || !key) return;
    // Auto drop waiting for odds works them out again for the new goals
    const waited = pushAuto && !!pushOddsJob;
    pushOddsHalt();
    const who = trainerKey();
    if (pushGoalAt?.who !== who) pushGoalAt = { who, n: new Map() };
    if (pushGoals.includes(key)) { pushGoals = pushGoals.filter((k) => k !== key); pushGoalAt.n.delete(key); }
    else { pushGoals = [...pushGoals, key]; pushGoalAt.n.set(key, pushWon(key)); }
    pushGoalSave();
    if (waited) { pushAutoOdds = null; pushAutoNext(); }
    render();
  }
  function pushGoalCheck() {
    if (!pushGoals.length) return false;
    const who = trainerKey();
    if (pushGoalAt?.who !== who) pushGoalAt = { who, n: new Map() };
    const won = [];
    for (const key of pushGoals) {
      const n = pushWon(key);
      if (!pushGoalAt.n.has(key) || n < pushGoalAt.n.get(key)) pushGoalAt.n.set(key, n);
      else if (n > pushGoalAt.n.get(key)) won.push(key);
    }
    if (!won.length) return false;
    pushOddsHalt();
    pushGoals = pushGoals.filter((k) => !won.includes(k));
    for (const k of won) pushGoalAt.n.delete(k);
    pushGoalSave();
    if (pushGoals.length) { pushNote = { why: 'goalOne', auto: false, key: won[0] }; render(); return false; }
    const auto = pushAuto;
    pushCancel();
    if (pushAuto) { pushAuto = false; store.set('pushAuto', false); pushRunSet(false); }
    pushNote = { why: 'goal', auto, key: won[0] };
    render();
    return true;
  }
  function pushTick() {
    pushSync();
    if (NS.App?.current === 'casino') pushWake();
    pushAutoNext();
  }
  // The game's own count for the pusher (medals dropped, coins paid and won, all time), and where it stood when this
  // page first read it for this trainer
  let pushFrom = null;
  function pushStats() {
    let n = null;
    try { n = NS.Game.S.casino?.n?.push; } catch {}
    if (!n || typeof n !== 'object') return null;
    const s = { drops: Math.max(0, +n.coins || 0), paid: Math.max(0, +n.paid || 0), won: Math.max(0, +n.won || 0) };
    const who = trainerKey();
    if (pushFrom?.who !== who) pushFrom = { ...s, who };
    return { all: s, now: { drops: s.drops - pushFrom.drops, paid: s.paid - pushFrom.paid, won: s.won - pushFrom.won } };
  }

  // The idle ledger: one record per run of Auto drop, kept across loads so a night of it is readable in the
  // morning. The counts are the game's own pusher tallies read against the run's start, so a reload in the
  // middle of the night costs nothing; its prize tally belongs to the page's session and re-bases when the
  // page restarts underneath a running record. A run under 25 medals is noise and never recorded as last.
  let pushRun = store.get('pushRun') || null;
  const pushPrizeCount = () => { try { return { ...(NS.Game.S.casino?.sess?.push?.items || {}) }; } catch { return {}; } };
  function pushRunDone(run = pushRun) {
    const s = pushStats()?.all;
    if (!run?.t0 || !s) return null;
    if (s.drops < run.base.drops) return null; // the game's tallies restarted: this record cannot count them
    const items = pushPrizeCount(), won = {};
    for (const [k, n] of Object.entries(items)) {
      const d = n - (run.items[k] || 0);
      if (d > 0) won[k] = d; else if (d < 0) run.items[k] = n;
    }
    return { ms: Date.now() - run.t0, drops: s.drops - run.base.drops, spent: Math.max(0, s.paid - run.base.paid),
      items: Object.values(won).reduce((a, b) => a + b, 0) };
  }
  function pushRunSet(on) {
    const s = pushStats()?.all;
    if (on) {
      if (s && !pushRun?.t0) { pushRun = { t0: Date.now(), base: s, items: pushPrizeCount() }; store.set('pushRun', pushRun); }
      return;
    }
    if (!pushRun?.t0) return;
    const r = pushRunDone();
    pushRun = null; store.set('pushRun', null);
    if (r && r.drops >= 25) store.set('pushLast', { at: Date.now(), ms: r.ms, drops: r.drops, spent: r.spent, items: r.items });
  }
  function pushRunLast() {
    const l = store.get('pushLast');
    return l && Date.now() - l.at < 3 * 864e5 ? l : null;
  }
  // The pusher's prizes. Every SKY.every medals (the table's gauge counts them) the one that fills the gauge brings a
  // prize down from a sky slot: the k-th (S.casino.push.k, from 0) is fixedRoll('pushsky', k, ·)'s, a gem (its tier by
  // GEM_TIERS on roll 1, type on roll 2, a usable type instead on roll 4), a shop stone or evolution item (roll 3). It
  // falls from SKY.slots[[0, 1, 3, 4][k % 4]]. Alakazite falls from the middle slot once 3300 medals have counted
  // (push.mc): each that brings no prize, while it is not found both ways and none is out. Lost, it goes back to its
  // case and the count starts over. What drops off the front into a paying bin is won, the rest is lost; past the start
  // of the fences between the bins, a prize cannot change lanes.
  const PUSH_EVO = ['kings-rock', 'metal-coat', 'dragon-scale', 'prism-scale', 'deep-sea-tooth', 'deep-sea-scale'];
  const PUSH_AHEAD = 12, PUSH_SCAN = 300, PUSH_LIST = 6;
  const pushDef = () => pushCP()?.DEF ?? null;
  // In the game's order, once per scan. A legendary gem can become usable with a form of Arceus you own, so even at
  // the same prize count the list can change. Game.ownedMons may set up the Daycare on the save.
  function pushGems(D) {
    const G = NS.Game, U = NS.Underground;
    if (!U?.gemUsable) return null;
    return G.sandbox({ ...G.S }, () => D.GEM_TIERS.map((_, tier) => D.GEM_TYPES.filter((type) => U.gemUsable(`${type}:${tier}`) !== false)));
  }
  // The k-th prize from the sky: { id } or a gem { id: 'gem', type, tier }
  function pushPrizeOf(k, D, stones, gems) {
    const roll = (slot) => NS.Game.fixedRoll('pushsky', k, slot);
    let u = roll(0), kind = 'gem';
    for (const [key, w] of Object.entries(D.SKY.kinds)) if ((u -= w) < 0) { kind = key; break; }
    if (kind === 'stone' && stones.length) return { id: stones[Math.floor(roll(3) * stones.length)] };
    if (kind === 'evo') return { id: PUSH_EVO[Math.floor(roll(3) * PUSH_EVO.length)] };
    let v = roll(1), tier = 0;
    while (tier < D.GEM_TIERS.length - 1 && (v -= D.GEM_TIERS[tier]) >= 0) tier++;
    let type = D.GEM_TYPES[Math.floor(roll(2) * D.GEM_TYPES.length)];
    const usable = gems?.[tier];
    if (usable?.length && !usable.includes(type)) type = usable[Math.floor(roll(4) * usable.length)];
    return { id: 'gem', type, tier };
  }
  // The game's own jackpots: a rare or legendary gem, an evolution item, Alakazite
  const pushTop = (p) => (p.id === 'gem' ? p.tier >= 2 : p.id === PUSH_MEGA.gem || PUSH_EVO.includes(p.id));
  // A prize's key, as the game counts the ones won (S.casino.n.items): the item, a gem as gem-type:tier
  const pushKey = (p) => (p.id === 'gem' ? `gem-${p.type}:${p.tier}` : p.id);
  // A prize on the table: a gem's g is type.tier, Alakazite's item is mega
  function pushPrizeFrom(item, g) {
    if (item === 'gem') { const [type, t] = String(g || 'normal').split('.'); return { id: 'gem', type, tier: Math.max(0, Math.min(3, Math.floor(+t) || 0)) }; }
    return { id: item === 'mega' ? g || PUSH_MEGA.gem : String(item) };
  }
  // Where the fences between the bins start (none known: never)
  function pushFenceY(P) {
    const ys = (Array.isArray(P.FENCES) ? P.FENCES : []).filter(([x0, , x1]) => x0 === x1).map(([, y0]) => y0);
    return ys.length ? Math.min(...ys) : Infinity;
  }
  // The prizes on the table (riding the plate too), from the live table or else the save's
  function pushItems() {
    const tb = pushTable(), D = pushDef();
    if (tb) return tb.coins.concat(tb.air).filter((o) => o.k === 'it').map((o) => ({ ...pushPrizeFrom(o.item, o.g), x: o.x, y: o.y, o }));
    const s = NS.Game.S.casino?.push?.tb;
    if (!s || !D) return [];
    return [...(s.c || []), ...(s.a || [])].flatMap(([x, y, c]) => {
      const [k, item, g] = c ? String(c).split(':') : ['c'];
      return k === 'it' && item ? [{ ...pushPrizeFrom(item, g), x: x / 10, y: y / 10 }] : [];
    });
  }
  // Where a prize on the table ends, once that is sure (past the start of the fences): 'win', 'lose', else null
  function pushFate(P, o) {
    if (!(o.y >= pushFenceY(P)) || !Array.isArray(P.BINS)) return null;
    let at = 0, bin = P.BINS.length - 1;
    for (let i = 0; i < P.BINS.length; i++) if (o.x < (at += P.BINS[i].w)) { bin = i; break; }
    return P.BINS[bin].k === 'lost' ? 'lose' : 'win';
  }

  // Odds for each prize on the table not settled yet: physics and table draws are fixed. Only the round waits and (as
  // on the page) the shower positions/times vary. Each trial starts a new round, with enough coins for all its medals,
  // steers as Auto drop would now (goals, turns), and runs till all those prizes are settled or the limit.
  let pushOdds = null, pushOddsJob = null;
  function pushOddsOpen(tb) {
    const fence = pushFenceY(tb.P), out = [];
    for (const pile of ['coins', 'air']) tb[pile].forEach((o, index) => { if (o.k === 'it' && o.y < fence) out.push({ o, pile, index }); });
    return out;
  }
  const pushOddsDrops = () => +NS.Game.S.casino?.n?.push?.coins || 0;
  function pushOddsStale() {
    const o = pushOdds;
    if (!o) return false;
    const { tb } = o, fence = pushFenceY(tb.P);
    return tb !== pushTable() || !pushExact(tb) || o.observer !== pushRng || o.fixed !== pushRng.fixed || o.goals !== pushGoals.join('|')
      || o.qty !== pushQty() || o.gameQty !== pushGameQty() || Math.abs(pushOddsDrops() - o.drops) >= 10
      || o.track.some((p) => (!tb.coins.includes(p.o) && !tb.air.includes(p.o)) || p.o.y >= fence || Math.hypot(p.o.x - p.x, p.o.y - p.y) >= 20);
  }
  function pushOddsCancel() {
    if (pushOddsJob) { clearTimeout(pushOddsJob.timer); cancelAnimationFrame(pushOddsJob.raf); }
    pushOddsJob = pushOdds = null;
  }
  // The prizes Auto drop leaves alone: those every run of the odds pushed and none got in, while still unsettled within
  // 20 px of where they stood then. Odds for another table, unfinished or failed, leave none alone.
  function pushHopeless(tb) {
    const o = pushOdds, out = new Set();
    if (!o || o.tb !== tb || o.error || !o.done || o.done < o.runs) return out;
    const fence = pushFenceY(tb.P);
    for (const p of o.track) {
      const it = p.o;
      if (!p.wins && p.pushed === o.done && it.y < fence && Math.hypot(it.x - p.x, it.y - p.y) < 20 && (tb.coins.includes(it) || tb.air.includes(it))) out.add(it);
    }
    return out;
  }
  // Goals set or won change what Auto drop pushes: odds still being worked out stop; odds worked out stay, out of date
  // (pushOddsStale), still telling which prizes to leave alone
  const pushOddsHalt = () => { if (pushOddsJob) pushOddsCancel(); };
  // Odds worked out for a table outlive a reload of it: the save's table stands where it did, the same prizes at the
  // same spots, nothing dropped between. A prize since moved or settled says so by the same 20 px the odds are held
  // to while you watch (pushOddsStale), and the odds are worked out again.
  const pushOddsKey = (o) => `${o.item || ''}${o.g ? ':' + o.g : ''}`;
  function pushOddsLoad(tb, open) {
    const d = store.get('pushOdds', null), k = +NS.Game.S.casino?.push?.k || 0;
    if (!d || d.seed !== tb.seed || d.k !== k || d.qty !== pushQty() || d.gameQty !== pushGameQty() ||
      d.goals !== pushGoals.join('|') || Math.abs(pushOddsDrops() - d.drops) >= 10 || !(d.runs >= 1) || d.done < d.runs) return null;
    const saved = d.prizes || [];
    if (saved.length !== open.length) return null;
    const used = new Set();
    const track = open.map(({ o }) => {
      const at = saved.findIndex((s, i) => !used.has(i) && s.k === pushOddsKey(o) && Math.hypot(s.x - o.x, s.y - o.y) < 20);
      if (at < 0) return null;
      used.add(at);
      return { o, x: o.x, y: o.y, wins: +saved[at].w || 0, pushed: +saved[at].p || 0 };
    });
    if (track.some((p) => !p)) return null;
    return { tb, qty: d.qty, gameQty: d.gameQty, goals: d.goals, drops: d.drops, observer: pushRng, fixed: !!pushRng?.fixed,
      waiting: false, runs: d.runs, cap: 0, frameCap: 0, done: d.runs, capped: d.capped || 0, unresolved: d.unresolved || 0,
      spent: d.spent || 0, back: d.back || 0, error: false, cached: true, track };
  }
  function pushOddsSave(o, t) {
    try {
      store.set('pushOdds', { seed: o.tb.seed, t, k: +NS.Game.S.casino?.push?.k || 0, qty: o.qty, gameQty: o.gameQty,
        goals: o.goals, drops: o.drops, done: o.done, runs: o.runs, capped: o.capped, unresolved: o.unresolved,
        spent: o.spent, back: o.back,
        prizes: o.track.map((p) => ({ k: pushOddsKey(p.o), x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10,
          w: p.wins, p: p.pushed })) });
    } catch { /* nothing stored: the odds are simply worked out again next time */ }
  }
  const pushOddsNow = () => globalThis.performance?.now() ?? Date.now();
  const pushOddsPile = (a) => a.map((o) => ({ ...o })); // The model's pieces have only scalar fields.
  // The prizes followed: each with where it stood, the runs that won it and the runs that pushed it
  const pushOddsTrack = (open) => open.map(({ o }) => ({ o, x: o.x, y: o.y, wins: 0, pushed: 0 }));
  function pushOddsReady(tb, gameQty) {
    const cp = pushCP();
    return pushExact(tb) && pushClock?.tb === tb && !pushClock.lost && !!pushSpacing(gameQty)
      && typeof NS.Game.fixedRoll === 'function' && ['land', 'sky', 'rain'].every((k) => typeof cp?.[k] === 'function');
  }
  // Six full trials on 150 pieces took 98 s including timer yields. Larger piles need fewer trials and shorter horizons.
  function pushOddsRuns(tb, qty) {
    const pieces = tb.coins.length + tb.air.length, bigPile = pieces >= 100;
    return { runs: !bigPile ? (qty === 1 ? 4 : 6) : pieces >= 250 ? 3 : 4,
      cap: qty === 1 ? 64 : 160, frameCap: bigPile ? (pieces >= 250 ? 7000 : 8500) : (qty === 1 ? 12000 : 10000) };
  }
  // The button forces a fresh run; Auto drop takes the store's answer for a table that has not moved
  function pushOddsStart(random = Math.random, force = false) {
    pushOddsCancel();
    const tb = pushTable(), CP = pushCP(), qty = pushQty(), gameQty = pushGameQty(), open = tb ? pushOddsOpen(tb) : [];
    if (!open.length || !pushOddsReady(tb, gameQty)) return false;
    const cached = force ? null : pushOddsLoad(tb, open);
    if (cached) { pushOdds = cached; return true; }
    const o = pushOdds = { tb, qty, gameQty, goals: pushGoals.join('|'), track: pushOddsTrack(open), drops: pushOddsDrops(), observer: pushRng, fixed: pushRng.fixed, waiting: true,
      ...pushOddsRuns(tb, qty),
      done: 0, capped: 0, unresolved: 0, spent: 0, back: 0, error: false };
    const j = pushOddsJob = { o, CP, random, timer: 0, raf: 0 };
    pushOddsSlice(j);
    return true;
  }
  // The private launch/sky/shower queues cannot be copied. Wait for the observed medal and rain
  // queues to drain and for any sky to have landed (760 + 800 ms since the most recent sky launch).
  // The follower may run before or after the game's frame: a frame behind with no launch since takes no draws.
  function pushOddsSnapshot(j) {
    const { o, CP } = j, { tb } = o, s = pushRng;
    if (s.pend.length || s.shower > 0 || tb.t < s.rainGuardUntil || tb.t - s.t > 0.25 || s.gauge !== tb.gauge || tb.t - s.lastSky < 1.6) return false;
    const p = NS.Game.S.casino?.push || {}, P = JSON.parse(JSON.stringify(tb.P)), open = pushOddsOpen(tb);
    let stones = [];
    try { stones = (NS.Game.shopStones() || []).filter((id) => typeof id === 'string'); } catch {}
    const k = Math.max(0, Math.floor(+p.k || 0)), slots = P.SKY.slots.filter((_, i) => i !== P.SKY.megaSlot);
    const skies = [], first = Math.max(1, (tb.need || P.SKY.every) - tb.gauge), gems = first <= o.cap ? pushGems(P) : null;
    for (let n = first; n <= o.cap; n += P.SKY.every) {
      const i = k + skies.length, prize = pushPrizeOf(i, P, stones, gems);
      skies.push({ x: P.W * slots[i % slots.length][0], y: P.PMIN, item: prize.id, g: prize.id === 'gem' ? `${prize.type}.${prize.tier}` : undefined });
    }
    j.base = { P, seed: tb.seed, t: tb.t, yp: tb.yp, wallUntil: tb.wallUntil, gauge: tb.gauge, need: tb.need,
      coins: pushOddsPile(tb.coins), air: pushOddsPile(tb.air), track: open.map(({ pile, index }) => ({ pile, index })), goals: pushGoals.slice(),
      phase: pushPhase(pushClock, tb.t), rate: pushClock.rate, lanes: pushLanes(P), fence: pushFenceY(P), skies,
      mc: +p.mc || 0, megaOut: tb.coins.some((a) => a.item === 'mega') || tb.air.some((a) => a.item === 'mega'),
      megaNormal: gemFound(PUSH_MEGA.gem), megaShiny: gemFound(PUSH_MEGA.gem, true) };
    // Rebuild once, without touching tb.rand. The followed stream supplies an independent check,
    // not an RNG shared with the page. Skip in slices even on a long-running table.
    j.gen = CP.rng(tb.seed); j.skip = s.k; j.draws = [];
    j.check = Array.from({ length: 8 }, (_, i) => pushDraw(s, i));
    Object.assign(o, { track: pushOddsTrack(open), drops: pushOddsDrops(), observer: s, fixed: s.fixed, waiting: false });
    return true;
  }
  function pushOddsDraw(j, i) {
    while (j.draws.length <= i) j.draws.push(j.gen());
    return j.draws[i];
  }
  const pushOddsWait = (rand) => (1500 + Math.floor(rand() * 2501)) / 1000;
  function pushOddsTrial(j) {
    const b = j.base, tb = j.CP.create({ ...b.P, FILL: 0 }, b.seed);
    Object.assign(tb, { t: b.t, yp: b.yp, wallUntil: b.wallUntil, gauge: b.gauge, need: b.need,
      coins: pushOddsPile(b.coins), air: pushOddsPile(b.air), out: [] });
    const rand = j.CP.rng(Math.floor(j.random() * 0x100000000)), weather = j.CP.rng(Math.floor(j.random() * 0x100000000));
    const r = { tb, track: b.track.map(({ pile, index }) => ({ o: tb[pile][index], fate: null })), pushed: new Set(), turn: 0, rand, weather, pos: 0, reachAt: -1, frame: 0,
      clock: { at: b.t, acc: b.phase, rate: b.rate }, left: j.o.qty, last: -Infinity, start: pushOddsWait(rand), best: Infinity,
      medals: 0, back: 0, falling: [], skies: [], rains: [], sky: 0, mc: b.mc, megaOut: b.megaOut,
      normal: b.megaNormal, shiny: b.megaShiny, warpUntil: -Infinity };
    tb.rand = () => pushOddsDraw(j, r.pos++);
    r.landAt = (x) => {
      let i = r.pos;
      return j.CP.path({ P: tb.P, gauge: tb.gauge, need: tb.need, rand: () => pushOddsDraw(j, i++) }, x).x;
    };
    return r;
  }
  function pushOddsLaunch(j, r, t, x) {
    const { tb } = r, P = tb.P, p = j.CP.path(tb, x);
    if (p.sky) {
      p.sky = j.base.skies[r.sky++]; tb.need = P.SKY.every;
    } else if (!(r.normal && r.shiny) && !r.megaOut && t >= r.warpUntil && ++r.mc >= PUSH_MEGA.every) {
      r.mc = 0; r.megaOut = true;
      p.sky = { x: P.W * P.SKY.slots[P.SKY.megaSlot][0], y: P.PMIN, item: 'mega', g: PUSH_MEGA.gem };
    }
    r.falling.push({ at: t + 0.76, p });
    r.last = t; r.medals++; r.turn++; r.start = t; r.best = Infinity;
    if (!--r.left) { r.left = j.o.qty; r.start += pushOddsWait(r.rand); }
  }
  function pushOddsFrame(j, r) {
    const { tb } = r, P = tb.P, t = r.frame * P.DT, sweep = 1 / r.clock.rate;
    // The tap is on the previous displayed position, then this game frame runs launch, land,
    // sky, rain, step and payout in that order. The next tap is at least one frame later.
    if (t > r.start) {
      if (r.reachAt !== r.pos) { r.reach = pushReachAt(P, r.landAt); r.reachAt = r.pos; }
      const x = pushAimAt(P, pushPhase(r.clock, tb.t)), at = r.landAt(x), s = pushSteer(tb, { lanes: j.base.lanes, turn: r.turn, goals: j.base.goals, skip: null });
      const off = Math.abs(at - pushWant(tb, s, r.reach));
      const near = 1.1 * (P.W - 2 * (P.R + 2)) * r.clock.rate * P.DT, elapsed = t - r.start;
      if (t - r.last >= pushSpacing(j.o.gameQty) && (off <= near || (elapsed > sweep && off <= r.best + near))) { if (s.o) r.pushed.add(s.o); pushOddsLaunch(j, r, t, x); }
      else if (elapsed <= sweep) r.best = Math.min(r.best, off);
      else if (elapsed > 2 * sweep) return 'miss';
    }
    for (let i = r.falling.length - 1; i >= 0; i--) {
      const { at, p } = r.falling[i]; if (t < at) continue;
      j.CP.land(tb, p); r.falling.splice(i, 1);
      if (p.sky) r.skies.push({ at: t + 0.8, p: p.sky });
      if (p.rain) {
        const drops = [];
        for (let k = 0; k < p.rain.n; k++) drops.push({ x: P.R + r.weather() * (P.W - 2 * P.R),
          y: P.PMAX + (P.D - P.PMAX) * (0.06 + r.weather() * 0.74), n: 1, at: t + 1 + 1.8 * (k + r.weather() * 0.8) / p.rain.n });
        r.rains.push({ drops, next: 0 });
      }
    }
    for (let i = r.skies.length - 1; i >= 0; i--) if (t >= r.skies[i].at) { j.CP.sky(tb, r.skies[i].p); r.skies.splice(i, 1); }
    for (let i = r.rains.length - 1; i >= 0; i--) {
      const shower = r.rains[i];
      while (shower.next < shower.drops.length && t >= shower.drops[shower.next].at) j.CP.rain(tb, shower.drops[shower.next++]);
      if (shower.next === shower.drops.length) r.rains.splice(i, 1);
    }
    j.CP.step(tb); r.frame++;
    for (const e of tb.out) {
      r.back += e.jetons || 0;
      if (e.item !== 'mega') continue;
      r.megaOut = false;
      if (e.tp) r.warpUntil = t + 1.4;
      else if (!e.lost && e.kind !== 'hole') {
        if (!r.normal && (r.shiny || r.weather() >= 0.1)) r.normal = true; else r.shiny = true;
      }
    }
    tb.out.length = 0;
    let open = 0;
    for (const p of r.track) {
      if (p.fate) continue;
      const it = p.o;
      p.fate = it.x < 0 || it.x > P.W ? 'lose' : it.y >= j.base.fence ? pushFate(P, it) : !tb.coins.includes(it) && !tb.air.includes(it) ? 'lose' : null;
      if (!p.fate) open++;
    }
    if (!open) return 'done';
    return r.medals >= j.o.cap || r.frame >= j.o.frameCap ? 'cap' : null;
  }
  function pushOddsSlice(j) {
    if (pushOddsJob !== j) return;
    const o = j.o;
    if (pushTable() !== o.tb) { pushOddsCancel(); pushAutoNext(); render(); return; }
    // The frames a round spends aiming and launching medals are the game's: a starved launch frame drops two medals
    // at once, and the follower loses the draw tape over it. Waiting between rounds and coins merely falling are idle.
    if (pushPend?.raf) { j.timer = setTimeout(() => pushOddsSlice(j), 120); return; }
    try {
      if (o.waiting) {
        if (!pushExact(o.tb) || !pushOddsOpen(o.tb).length) { pushOddsCancel(); pushAutoNext(); render(); return; }
        if (!pushOddsSnapshot(j)) {
          // Read after every page/follower RAF, even if this request registered before theirs.
          j.raf = requestAnimationFrame(() => { if (pushOddsJob === j) j.timer = setTimeout(() => pushOddsSlice(j), 0); });
          return;
        }
      }
      const until = pushOddsNow() + 6;
      do {
        if (j.skip > 0) { const n = Math.min(512, j.skip); for (let i = 0; i < n; i++) j.gen(); j.skip -= n; continue; }
        if (j.check) {
          if (j.check.some((v, i) => v !== pushOddsDraw(j, i))) throw new Error('Pusher draw mismatch');
          j.check = null;
        }
        const r = j.trial ||= pushOddsTrial(j), end = pushOddsFrame(j, r);
        if (!end) continue;
        o.done++; o.spent += r.medals * r.tb.P.COIN; o.back += r.back;
        if (end !== 'done') { o.unresolved++; if (end === 'cap') o.capped++; }
        r.track.forEach((p, i) => { if (p.fate === 'win') o.track[i].wins++; if (r.pushed.has(p.o)) o.track[i].pushed++; });
        j.trial = null; render();
        // One trial's word is enough to start spending: the rounds go while the rest are worked out between them.
        if (o.done >= 1 && pushAuto && pushAutoOdds === o.tb) pushAutoNext();
        if (o.done === o.runs) { pushOddsSave(o, j.base.t); pushOddsJob = null; pushAutoNext(); render(); return; }
      } while (pushOddsNow() < until);
      j.timer = setTimeout(() => pushOddsSlice(j), 0);
    } catch { o.error = true; o.waiting = false; pushOddsJob = null; pushAutoNext(); render(); }
  }

  // The next prizes from the sky (at: medals from now), the jackpots among the next PUSH_SCAN, Alakazite, the prizes on
  // the table (the one medals push now marked), and the goal's next one
  let pushScan = null;
  function pushForecast() {
    const D = pushDef();
    if (!D?.SKY?.kinds || !D.GEM_TIERS || !D.GEM_TYPES || typeof NS.Game.fixedRoll !== 'function') return null;
    const p = NS.Game.S.casino?.push || {}, tb = pushTable();
    const k0 = Math.max(0, Math.floor(+p.k || 0)), need = Math.max(1, +(tb ? tb.need : 0) || D.SKY.every);
    const gauge = Math.max(0, Math.min(need - 1, Math.floor(+(tb ? tb.gauge : p.tb?.gg) || 0)));
    let stones = [];
    try { stones = (NS.Game.shopStones() || []).filter((id) => typeof id === 'string'); } catch {}
    const slots = D.SKY.slots.map((_, i) => i).filter((i) => i !== D.SKY.megaSlot);
    const gems = pushGems(D), sig = `${trainerKey()}|${k0}|${stones.join()}|${gems?.join('|')}`;
    if (pushScan?.sig !== sig) {
      const list = [];
      for (let j = 0; j < PUSH_SCAN; j++) {
        const k = k0 + j, slot = slots[k % slots.length];
        list.push({ ...pushPrizeOf(k, D, stones, gems), n: j + 1, x: D.W * D.SKY.slots[slot][0] });
      }
      pushScan = { sig, list };
    }
    const at = (e) => ({ ...e, at: need - gauge + (e.n - 1) * need, top: pushTop(e) });
    const next = pushScan.list.slice(0, PUSH_AHEAD).map(at);
    const top = pushScan.list.filter(pushTop).slice(0, PUSH_LIST).map(at);
    // Alakazite: found both ways, out on the table, or the medals until it falls
    const items = pushItems(), mg = PUSH_MEGA.gem;
    let mega = null;
    if (!(gemFound(mg) && gemFound(mg, true)) && !items.some((o) => o.id === mg)) {
      let g = gauge, c = Math.max(0, Math.floor(+p.mc || 0)), n = 0;
      while (c < PUSH_MEGA.every) { n++; if (++g >= need) g = 0; else c++; }
      mega = { id: mg, at: n, shiny: gemFound(mg) };
    }
    const steer = tb ? pushSteer(tb).all : [];
    const onTable = items.map((o) => ({ ...o, fate: pushFate(D, o), top: pushTop(o), pushed: steer.includes(o.o) }));
    // Each goal: its foremost prize on the table not settled yet (else a settled one), Alakazite, or its next to come
    const goals = pushGoals.map((key) => {
      const mine = onTable.filter((o) => pushKey(o) === key), here = mine.filter((o) => !o.fate).sort((a, b) => b.y - a.y)[0] || mine[0];
      const coming = pushScan.list.find((e) => pushKey(e) === key);
      return { key, g: here ? { ...here, on: true } : key === mg ? (mega ? { ...mega } : null) : coming ? at(coming) : null };
    });
    return { next, top, mega, need, gauge, items: onTable, goals, D };
  }

