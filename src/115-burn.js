
  // ---------- The queue's Balls thrown elsewhere first ----------
  // Since v0.6.40 every Ball thrown at a boss takes the next number of one count, whichever boss it is thrown at, and
  // each number's draw is set (bossBall). So the Ball that will catch the queue's legend, or what a ✦ or capture step
  // holds (the aim), is known, and those before it catch it nowhere: they can be thrown at a boss that falls faster.
  // With burnFirst on, the queue goes to the place that brings the catch soonest, fights there until BURN_LEFT Balls are
  // left up to that one, then goes in at its aim, all by the game's own way in to each. The place: today's raid with the
  // team you gave it, or another legend zone, ✦ step or capture step (the Legendary Mega Raid's, Arceus's) open now with
  // a team of its own, not caught yet; a Ball that holds there on the way is a catch more, and takes nothing from the
  // aim. Balls at wild Pokémon are counted apart (wildcatch), but those at a chapter's fixed encounter (Snorlax, Rotom,
  // the red Gyarados…) are not: one still to be caught is a place too (burnFixed), its chapter run with the main team up
  // to it and started again right after. Which Ball it is goes by the aim's own chance, as if none more were thrown at it
  // before (a legend's goes up only by those that missed at itself, a raid's sure one only by the raid's). A capture
  // berry lifts a legend's chance, not a step's, so an earlier Ball may hold: with one working, or the queue eating one
  // for it (legBerry), that Ball is the one the queue throws up to (burnAim).
  // How long a Ball takes at each is worked out once its team is in, on BURN_RUNS runs of the fight as it is (burnTime);
  // the queue goes only where that saves BURN_WORTH seconds. Its aim's team is made ready before it leaves for there
  // (zoneTeamTick, cxTeamTick), so the way back is one move.
  // It needs the tab in front: with the tab hidden or shut the game plays the time away on where it was left, with
  // nothing to stop it at that Ball. So as the tab hides the queue goes in at its aim at once (burnHide), where the time
  // away can throw as many as it takes, and out again once you are back, if that still saves enough.
  // BURN_TURN: the seconds a chapter started again takes, from the look that finds it due to the move
  const BURN_LEFT = 3, BURN_WORTH = 180, BURN_RUNS = 30, BURN_TURN = 4;
  let burnFirst = store.get('burnFirst', false) === true;
  const burnRes = new Map();    // fight key -> { sig, r }: how its team did ({ wins, n, all }), and the team it was (burnSig)
  const burnSkips = new Map();  // fight key -> until when it is left out, its team having lost too many there in a row
  let burnRest = 0;             // until when nothing is worked out: stopped by hand, or a game update waits
  let burnKept = { stamp: '', out: null };
  let burnRun = null;           // the fixed encounter thrown at: { key, n, nodes, runs }, see burnLost
  function setBurnFirst(on) {
    burnFirst = on;
    burnRest = 0; burnSkips.clear(); cancelQueued();
    store.set('burnFirst', burnFirst); tick(true);
  }
  // Whether a pick of the queue's is one whose Balls count, and whether the queue is throwing for it now
  const burnAims = (run, pick) => pick?.zone != null && !pick.raid && pick.id === run.burn.id && !!pick.cx === run.burn.cx && !!pick.cap === !!run.burn.cap;
  const burnOn = () => !!zoneRun?.burn && ownZone(ADV());
  // How many Balls are left up to the one that catches the aim (ball; 1: the next one), null with none ahead; and the
  // capture berry it takes (key), the strongest working there or, with the queue eating one (legBerry), in the bag, null
  // when that brings the catch no sooner. plain: the Balls with no berry
  function burnAim(pick) {
    const z = LZ()?.get(pick.zone);
    if (!z) return { ball: null, plain: null, key: null };
    const rate = pick.cx ? cxRate(pick.zone, !pick.cap)() : legendBall(legTries(zoneFoe(z) ?? z.id)), plain = bossBall(() => rate);
    let ball = plain, key = null;
    if (!pick.cx && !z.wb) {
      const on = buffOn('capture', z.region)?.key, top = captureBerries().findLast(([k]) => k === on || (legBerry && heldCount(k, z.region) > 0));
      const sooner = top && bossBall(() => rate * top[1].mult);
      if (sooner && !(plain <= sooner && plain)) { ball = sooner; key = top[0]; }
    }
    return { ball, plain, key };
  }
  const burnBall = (pick) => burnAim(pick).ball;
  const burnAimFight = (pick, fights) => fights.find((f) => (pick.cx ? cxFight(f, pick.zone, !!pick.cap) : f.id === pick.zone && f.kind === 'zone')) || null;
  // Where Balls can be thrown now with a team of the place's own that the game takes as it is. Whether it starts the raid
  // is asked of the game on a copy of the raid's team, which it takes those gone out of
  function burnPlace(f) {
    if (burnSkips.get(f.key) > gameNow()) return false;
    const S = NS.Game.S;
    if (f.kind === 'raid') {
      if (btOff(f)) return false;
      try { return NS.Game.sandbox({ ...S, eventTeams: { ...S.eventTeams, [f.team]: [...(S.eventTeams?.[f.team] || [])] } }, () => !NS.Raids.block(f.reg)); } catch { return false; }
    }
    const cap = cxCap(f), step = cap || (btElite(f) && f.tier === BT_CHROMA);
    if (!step && f.kind !== 'zone') return false;
    const z = LZ().get(f.id);
    if (!z || !regionOpen(f.reg) || (step ? f.shut || !cxOpen(f.id, cap) || cxSkipped(f.id) : f.state !== 'open' || zoneLost.has(f.foe))) return false;
    const drops = zoneDrops(z);
    return !drops.length && !zoneBare(z, drops);
  }
  // Whether the game throws a Ball at a chapter's fixed encounter (step) once it is beaten: none at one it holds as a
  // duplicate, or that its auto capture is set to let go
  function burnThrows(ch, step) {
    const G = NS.Game, S = G.S, cap = S.adv.capture || {}, w = { id: step.id, shiny: !!step.shiny };
    try {
      return !!cap.on && G.sandbox({ ...S, adv: { ...S.adv, chapter: ch, event: null, zone: null } }, () => !G.isDup(w, null) && !G.overRoom(w, null) &&
        ((w.shiny && cap.shiny) || !['new', 'missing'].includes(cap.target) || !G.ownsHere(w.id) || G.fitsFamily(w, null)));
    } catch { return false; }
  }
  // The fixed encounters Balls can be thrown at now, each as a fight on a run of its chapter (kind gym) up to it (fix).
  // Not in the newest chapter, whose run in progress would be lost, nor over a link, where another team and box wait
  function burnFixed() {
    const adv = ADV(), CH = NS.STORY.CHAPTERS || [], front = frontierChapter(), out = [];
    for (let ch = 0; ch <= (adv.unlocked | 0) && ch < CH.length; ch++) for (const [i, step] of (CH[ch].steps || []).entries()) {
      if (step.kind !== 'static' || ch === front || !sameSide(ch, adv.chapter) || !regionOpen(regionOfCh(ch))) continue;
      const key = `fix:${ch}:${i}`, st = staticSource(ch, step, true);
      if (st?.on && !(burnSkips.get(key) > gameNow()) && burnThrows(ch, step)) out.push({ kind: 'gym', key, ch, from: ch, reg: regionOfCh(ch), gym: null, boss: step, fix: { i, id: step.id, shiny: !!step.shiny, chance: st.chance } });
    }
    return out;
  }
  // Whether the game is in its chapter, and whether the run there has it still ahead
  const burnThere = (f) => !special(ADV()) && ADV().chapter === f.ch;
  const burnAhead = (f) => burnThere(f) && (ADV().nodes || []).some((n, i) => i >= (ADV().node | 0) && n?.type === 'static' && n.id === f.fix.id);
  const burnBegin = (key) => { if (burnRun?.key !== key) burnRun = { key, n: +NS.Game.S.bossN || 0, nodes: null, runs: 0 }; };
  // Counts the runs seen of its chapter (each has nodes of its own) since a Ball was last thrown: those started again
  // for it, and those the game starts itself after a defeat. More of them than bad luck alone would give leave it out
  // for an hour: true then
  function burnLost({ f, p }) {
    if (!burnThere(f)) return false;
    const { nodes } = ADV(), n = +NS.Game.S.bossN || 0;
    burnBegin(f.key);
    if (burnRun.n !== n) Object.assign(burnRun, { n, nodes, runs: 0 });
    if (burnRun.nodes === nodes) return false;
    burnRun.nodes = nodes;
    if (++burnRun.runs <= emptyLimit(false, p * f.fix.chance)) return false;
    burnSkips.set(f.key, gameNow() + HOUR);
    burnRun = null; burnKept.stamp = '';
    return true;
  }
  // Whether the queue is throwing at a fixed encounter for this pick now, between two of its runs too
  const burnFixOn = (pick) => { const b = burnKept.out; return burnFirst && qauto && !!burnRun && b?.f?.key === burnRun.key && !special(ADV()) && burnAims({ burn: b.aim }, pick); };
  // A place's team as the game sends it, and what tells it apart: its Pokémon as they fight, and a raid's trainers. The
  // main team gains levels as it plays the chapters, so there only every tenth tells
  const burnSig = (f) => JSON.stringify([btTeamNow(f).map((u) => { const m = btMon(u), k = m && btMonKey(m); return [u, f.fix ? m && `${m.id}/${Math.floor(m.level / 10)}` : k?.k, k?.ban]; }), f.kind === 'raid' ? NS.Game.S.raids?.pick?.[f.reg] : 0]);
  // The steps a Ball takes there (tryPer: a win throws one), undefined while its team has yet to be played there
  const burnPer = (f) => { const x = burnRes.get(f.key); return x && x.sig === burnSig(f) ? tryPer(x.r) : undefined; };
  // The same in seconds, with a fixed encounter's runs started again, those that came without it too
  const burnSecs = (f) => btRunSecs(burnPer(f)) + (f.fix ? BURN_TURN / f.fix.chance : 0);
  // How many Balls a place takes until one holds there, so many thrown elsewhere first (from): it is over then. At a
  // fixed encounter by the game's chance for it (catchProb), its own rate or its species'
  function burnHolds(f, from) {
    if (!f.fix) return castBall(f, from) || Infinity;
    const C = NS.CONFIG, d = NS.Game.DEX?.[f.fix.id] || {}, r = f.boss.rate ?? (d.legendary || d.mythical ? C.LEGENDARY_CAPTURE_RATE : null), k = berryMult('capture', f.reg);
    const hold = Math.min(C.CAPTURE_MAX, (r ?? d.captureRate * C.CAPTURE_BONUS) / 255) * k;
    return bossBall(() => hold, Infinity, from) || Infinity;
  }
  // Plays the teams of these fights, one after another, with no other search under way (btJob)
  async function burnTime(keys) {
    if (btJob || btAll) return;
    const job = btJob = { key: 'burn', runs: 0, t0: Date.now(), stop: false };
    try {
      await simWait(job);
      if (await btUpdateWaits()) { burnRest = Date.now() + 10 * 60000; return; }
      for (const key of keys) {
        await simWait(job);
        const f = (key.startsWith('fix:') ? burnFixed() : btFights(true)).find((x) => x.key === key);
        if (!f || job.stop) continue;
        const sig = burnSig(f), uids = btTeamNow(f);
        let rs = [];
        try {
          if (uids.length && f.kind === 'raid') { const lent = new Set(btLent(f).map((m) => m.uid)); rs = await btRaidPlayer(f, job).play({ mine: uids.filter((u) => !lent.has(u)), lent: uids.filter((u) => lent.has(u)) }, 1000, BURN_RUNS); }
          else if (uids.length) rs = await btPlayer(f, job, JSON.parse(JSON.stringify(NS.Game.S)), null, NS.Game.now()).play(uids, 1000, BURN_RUNS);
        } catch (e) { if (job.stop) break; fault(`burn ${key}`, e); }
        // One that would not play counts as never winning, so it is not tried again with that team
        burnRes.set(key, { sig, r: { wins: rs.filter((r) => r.win).length, n: rs.length || 1, all: rs.length ? rs.reduce((s, r) => s + r.steps, 0) / rs.length : 0 } });
      }
      if (job.stop) burnRest = Date.now() + 10 * 60000;
    } catch (e) { if (!job.stop) { fault('burn', e); burnRest = Date.now() + 10 * 60000; } }
    finally { if (btJob === job) btJob = null; burnKept.stamp = ''; tick(true); }
  }
  // Where the queue throws first for its pick: { f, aim, n: the Balls it takes there, left: those before it goes to its
  // aim, saves: seconds, p: the share won there }; { wait } while what a Ball takes is being worked out; null to go in at
  // once. The place a Ball takes the least at comes first, then, once one holds there, the next; saves counts them all.
  // Kept for the minute, the Ball and the teams set
  function burnFor(pick) {
    if (!burnFirst || !qauto || !pick || pick.zone == null || pick.raid || Date.now() < burnRest || !NS.Game.hasRoom()) return null;
    const ball = burnBall(pick);
    if (!ball || ball <= BURN_LEFT) return null;
    const S = NS.Game.S, adv = ADV(), stamp = JSON.stringify([pick.zone, goKind(pick), +S.bossN || 0, ball, Math.floor(gameNow() / 60000), burnSkips.size, S.eventTeams, S.team, adv.chapter, adv.capture]);
    if (burnKept.stamp === stamp && !burnKept.out?.wait) return burnKept.out;
    const keep = (out) => { burnKept = { stamp, out }; return out; };
    const fights = btFights(true), own = burnAimFight(pick, fights), places = own ? [...fights.filter((f) => f !== own && burnPlace(f)), ...burnFixed()] : [];
    if (!places.length) return keep(null);
    const lack = [own, ...places].filter((f) => burnPer(f) === undefined);
    if (lack.length) {
      const busy = btAll || (btJob && btJob.key !== 'burn');
      if (!btJob && !btAll) burnTime(lack.map((f) => f.key));
      return keep({ wait: busy ? T().raidSimWait(qName(pick)) : T().burnSim(qName(pick)) });
    }
    const per = burnSecs(own);
    if (!Number.isFinite(per)) return keep(null);   // its team never wins there: no Ball would be thrown at it
    const left = ball - BURN_LEFT, faster = places.map((f) => ({ f, secs: burnSecs(f) })).filter((x) => x.secs < per).sort((a, b) => a.secs - b.secs);
    if (!faster.length) return keep(null);
    const { f } = faster[0];
    // Thrown at its aim alone, the aim's own chance goes up with them, so an earlier one may hold
    let done = 0, saves = (Math.min(castBall(own) || Infinity, ball) - ball) * per, n = 0;
    for (const x of faster) {
      if (done >= left) break;
      const k = Math.min(burnHolds(x.f, done), left - done);
      n ||= k; done += k; saves += k * (per - x.secs);
    }
    // At a fixed encounter already, the queue stays while that saves anything
    if (!(saves >= (f.fix && burnRun?.key === f.key && burnThere(f) ? 0 : BURN_WORTH))) return keep(null);
    const { r } = burnRes.get(f.key);
    return keep({ f, aim: { id: pick.id, cx: !!pick.cx, cap: !!pick.cap }, n, left, saves, p: r.wins / r.n });
  }
  // A place's name: about to be gone to, and once there
  const burnName = (f) => (f.fix ? T().burnFix(f.fix.shiny ? T().cxName(rawName(f.fix.id)) : rawName(f.fix.id), placeName(f.ch)) : f.kind === 'raid' ? T().burnRaid(rawName(f.boss)) : f.kind === 'zone' ? rawName(f.foe) : qName({ id: f.id, cx: true, cap: cxCap(f) }));
  const burnWhere = (run) => (run.raidDay ? T().burnRaid(rawName(run.foe)) : qName({ id: run.cx ? run.zone : run.foe, cx: !!run.cx, cap: !!run.cap }));
  const burnGoes = (b, pick) => T().burnGo(qName(pick), burnName(b.f), b.n, ugHM(b.saves * 1000));
  // The place's own way in: the raid page's button, or the map's fight call (enterZone, enterCx)
  function enterBurn({ f, aim, p }) {
    if (f.fix) { burnBegin(f.key); return moveTo(burnThere(f) ? 'restart' : 'go', f.ch); }
    const more = { burn: { ...aim, key: f.key }, most: raidMost(p) };
    if (f.kind === 'zone') return enterZone(f.id, more);
    if (f.kind !== 'raid') return enterCx(f.id, { ...more, cap: cxCap(f) });
    if (!burnPlace(f)) return false;
    if (onAdventure()) NS.Screens.adventure.goRaid(f.reg); else NS.Adventure.startRaid(f.reg);
    const e = ADV().event;
    if (!e?.raid || e.fete || e.reg !== f.reg) return false;
    zoneIn({ id: f.key, foe: e.id, back: e.back }, { raidDay: { reg: e.reg, date: e.date }, ...more });
    return true;
  }
  // From the fight at its aim, the queue goes out to throw elsewhere once that saves enough; true while it is about to
  function burnFromAim(run) {
    const pick = queuePlan().pick, at = (p) => p?.zone === run.zone && !!p.cx === !!run.cx && !!p.cap === !!run.cap, b = at(pick) ? burnFor(pick) : null;
    if (!b?.f || Math.abs(Date.now() - lastSwitch) < 15000) return false;
    status = burnGoes(b, pick);
    schedule('burn', b, () => { const next = queuePlan().pick; return zoneRun === run && ownZone(ADV()) && at(next) && burnFor(next)?.f?.key === b.f.key; });
    return true;
  }
  // Whether the aim takes the team it holds as it is, as it did when the queue left for the place
  const burnReady = (pick) => { const z = !pick.cx && zoneInfo(pick.id); return !z || !(z.drops.length || z.bare); };
  // At a place the queue throws its Balls at. It goes to its aim with BURN_LEFT left up to the one that catches; back to
  // the chapter it came from once the queue has another pick, or the aim's team no longer can go in as it is; and there
  // too, leaving the place for an hour, once the team has lost run.most fights in a row.
  function burnTick(run) {
    const t = T(), pick = queuePlan().pick, name = qName(run.burn), here = () => zoneRun === run && ownZone(ADV()), aims = () => burnAims(run, queuePlan().pick);
    if (!burnFirst || !aims()) {
      status = t.burnOff(name, burnWhere(run));
      schedule('go', run.back, () => here() && !(burnFirst && aims()));
      return;
    }
    const { ball, key } = burnAim(pick);
    if (!ball || ball <= BURN_LEFT) {
      status = t.burnDone(name, ball || 0, key && itemName(key));
      const kind = burnReady(pick) ? goKind(pick) : 'go';
      schedule(kind, kind === 'go' ? run.back : pick.zone, () => here() && aims());
      return;
    }
    zoneCount(run);
    if (run.lost < run.most) { cancelQueued(); status = t.burnIn(name, burnWhere(run), ball - BURN_LEFT); return; }
    status = t.burnOut(burnWhere(run), run.lost);
    schedule('go', run.back, () => { if (!here()) return false; burnSkips.set(run.burn.key, gameNow() + HOUR); return true; });
  }
  // As the tab hides: in at the aim, for the time away to throw there; true when it went
  function burnHide() {
    if (!(burnOn() || burnRun) || !qauto || ADV().paused || catchUpOwed()) return false;
    const pick = queuePlan().pick;
    try {
      if (!(burnOn() ? burnAims(zoneRun, pick) : burnFixOn(pick)) || !burnReady(pick) || !moveTo(goKind(pick), pick.zone)) return false;
      lastSwitch = Date.now();
      return true;
    } catch (err) { fault('burn hide', err); return false; }
  }
  // What the queue's row of the aim says while its Balls are thrown elsewhere; null while they are not
  function burnRowText(id, cx, cap = false) {
    const at = burnOn(), r = at ? zoneRun.burn : burnRun && burnKept.out?.aim, pick = r?.id === id && r.cx === cx && !!r.cap === cap ? queuePlan().pick : null;
    if (!pick || !(at ? burnAims(zoneRun, pick) : burnFixOn(pick))) return null;
    return T().burnRow(at ? burnWhere(zoneRun) : burnName(burnKept.out.f), Math.max(0, (burnBall(pick) || 0) - BURN_LEFT));
  }
  // The switch, under the queue while a legend or a ✦ step is in it
  const burnHTML = () => tog('burn', burnFirst, T().burn, T().burnTip) + (burnFirst ? `<div class="cc-sub">${esc(T().burnSay)}</div>` : '');
