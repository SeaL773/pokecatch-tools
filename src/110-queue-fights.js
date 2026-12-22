  // ---------- The queue in a chapter's Mega Raid ----------
  // A queued stone's raid up now: the Battles search works out its best team on a copy of the save, of those in the box
  // now (btCompute with home, as zoneTeamTick: one out on an expedition cannot go in; one search at a time, so one under
  // way is waited for). When that team wins at least raidMin percent of the search's fights it goes in as the raid's own
  // team (btApply), and the queue goes into the raid. Else the raid is set aside for the rest of its hour, as when its
  // search does not work out or twice finds a team that cannot go in.
  let raidGo = null;   // { gem, until, key, before, tries, p }: the raid being made ready, for its hour
  function raidTick(pick) {
    const t = T(), gem = pick.raid, name = qName(pick);
    const aside = (why, p = null) => {
      raidSkip.set(gem, { until: pick.until, why, p });
      raidGo = null; cancelQueued();
      status = t.raidAside(name, t.raidWhy(why, p, raidMin));
    };
    const f = btFights().find((x) => x.kind === 'mch' && x.mch === gem);
    if (!f) { cancelQueued(); status = t.raidWait(name); return; }
    if (raidGo?.gem !== gem || raidGo.until !== pick.until) raidGo = { gem, until: pick.until, key: null, before: null, tries: 0, p: null };
    const r = btRes[f.key];
    if (raidGo.key !== f.key || r === raidGo.before) {
      cancelQueued();
      if (btJob) { status = btJob.key === f.key ? t.raidSim(name) : t.raidSimWait(name); return; }
      if (raidGo.tries >= 2) { aside('sim'); return; }
      Object.assign(raidGo, { key: f.key, before: r, tries: raidGo.tries + 1 });
      status = t.raidSim(name);
      btCompute(f.key, { home: true });
      return;
    }
    if (!r?.best || r.update || r.failed || r.none || r.shut) { aside('sim'); return; }
    const p = r.best.n ? r.best.wins / r.best.n : 0;
    raidGo.p = p;
    if (p * 100 < raidMin) { aside('low', p); return; }
    const held = btHeld(f), uids = r.best.uids;
    if ((held.length !== uids.length || held.some((u, i) => u !== uids[i])) && !btApply(f.key, 'best')) {
      // A member gone or changed since the search: search again, once
      raidGo.key = null;
      if (raidGo.tries >= 2) aside('team');
      return;
    }
    status = t.raidGo(name, Math.round(p * 100));
    schedule('zone', pick.zone, () => stoneDue() && queuePlan(true).pick?.raid === gem);
  }
  // Fights in a row a raid's team may lose before the queue leaves: as many as a team winning p of them loses only once
  // in a hundred times, at least ZONE_LOSSES
  const raidMost = (p) => (p > 0 && p < 1 ? Math.max(ZONE_LOSSES, Math.ceil(Math.log(0.01) / Math.log(1 - p))) : ZONE_LOSSES);
  // In a raid the queue went into. The game fights it again, win or lose, while it is up, then goes back to the chapter
  // it came from by itself. The queue leaves earlier once no stone it is after is left there (found, out of the queue,
  // or the queue switched off), or once the team has lost run.most fights in a row, setting the raid aside for the rest
  // of its hour.
  function raidRunTick(run) {
    const t = T(), gem = run.raid, want = () => (qauto ? pendingQueue().filter((e) => e.gem === gem && raidLeft(gem, !!e.shiny) != null) : []);
    const left = want();
    if (!left.length) {
      status = t.raidLeave(tr(itemName(gem)));
      schedule('go', run.back, () => zoneRun === run && ownZone(ADV()) && !want().length);
      return;
    }
    zoneCount(run);
    if (run.lost < run.most) {
      cancelQueued();
      status = t.raidIn(zoneWhere(run), left.map((e) => t.raidDropK(qName(e), raidLeft(gem, !!e.shiny))).join(' · '));
      return;
    }
    status = t.raidOut(tr(itemName(gem)), run.lost);
    schedule('go', run.back, () => {
      if (zoneRun !== run || !ownZone(ADV())) return false;
      raidSkip.set(gem, { until: raidUp(gem)?.until ?? gameNow() + HOUR, why: 'lost' });
      return true;
    });
  }
  // A lower share tries again the raids, legend zones and ✦ steps set aside for winning too few
  function setRaidMin(v) {
    raidMin = clampPct(v, raidMin);
    store.set('raidMin', raidMin);
    for (const skip of [raidSkip, zoneSkip, cxSkip]) for (const [k, s] of skip) if (s.why === 'low' && s.p * 100 >= raidMin) skip.delete(k);
  }

  // ---------- The queue at a legend zone whose team the game would cut, or that has none ----------
  // The zone's own team holds one that cannot go in now (zoneDrops), which the game would drop from that team for good
  // as it reads it; or it holds none the game would keep (bare), so the game sends the main team, a team in training as
  // like as not. So, as for a chapter's Mega Raid (raidTick), the Battles search works out the zone's best team, of
  // those in the box now that can go in (btCompute with home: one out on an expedition would be dropped as well; one
  // search at a time, so one under way is waited for). When that team wins at least raidMin percent of the search's
  // fights it goes in as the zone's team (btApply), the same Pokémon or not, the main team left as it is, and the queue
  // goes in as to any zone. Else the zone is set aside for an hour, as when its search does not work out or twice finds
  // a team that cannot go in; but a zone with no team of its own whose search cannot be had (none listed, a game update
  // waiting, a search that failed) is gone into with the main team, which costs nothing kept, and searched again an hour
  // on. True while it holds the queue; false to go in.
  let zoneGo = null;   // { zid, until, key, before, tries }: the zone whose team is being made ready, for its hour
  function zoneTeamTick(pick, bare = false) {
    const t = T(), zid = pick.zone, name = qName(pick);
    const aside = (why, p = null) => {
      zoneSkip.set(zid, { until: gameNow() + HOUR, why, p });
      zoneGo = null; cancelQueued();
      status = t.zoneAside(name, t.raidWhy(why, p, raidMin));
      return true;
    };
    const none = () => (bare ? false : aside('sim'));
    const f = btFights().find((x) => x.kind === 'zone' && x.id === zid);
    if (!f) return none();
    if (zoneGo?.zid !== zid || !(gameNow() < zoneGo.until)) zoneGo = { zid, until: gameNow() + HOUR, key: null, before: null, tries: 0 };
    const r = btRes[f.key], sim = bare ? t.zoneSimBare(name) : t.zoneSim(name);
    if (zoneGo.key !== f.key || r === zoneGo.before) {
      if (btJob) { cancelQueued(); status = btJob.key === f.key ? sim : t.raidSimWait(name); return true; }
      if (zoneGo.tries >= 2) return none();
      cancelQueued();
      Object.assign(zoneGo, { key: f.key, before: r, tries: zoneGo.tries + 1 });
      status = sim;
      btCompute(f.key, { home: true });
      return true;
    }
    if (!r?.best || r.update || r.failed || r.none || r.shut) return none();
    const p = r.best.n ? r.best.wins / r.best.n : 0;
    if (p * 100 < raidMin) return aside('low', p);
    if (!btApply(f.key, 'best')) {
      // A member gone or changed since the search: search again, once
      zoneGo.key = null;
      return zoneGo.tries >= 2 ? aside('team') : true;
    }
    zoneGo = null; cancelQueued();
    status = t.zoneTeamSet(name, Math.round(p * 100));
    return true;
  }

  // ---------- The queue at a legend zone's ✦ step ----------
  // As for a chapter's Mega Raid (raidTick), the Battles search works out the ✦ fight's best team, at the stage the game
  // holds, of those in the box now that can go in (btCompute with home, as zoneTeamTick: the zone's own team is the one
  // sent); once a stage's hour. When that team wins at least raidMin percent of the search's fights it goes in as the
  // zone's team (btApply), and the queue goes in (enterCx). Else the step is set aside for the hour, as when its search
  // does not work out or twice finds a team that cannot go in. True while it holds the queue; false to go in.
  let cxGo = null;   // { id, stage, until, key, before, tries, p, ready }: the ✦ step made ready, for its hour
  function cxTeamTick(pick) {
    const t = T(), id = pick.id, name = qName(pick);
    const aside = (why, p = null) => {
      cxSkip.set(id, { until: gameNow() + HOUR, why, p });
      cxGo = null; cancelQueued();
      status = t.zoneAside(name, t.raidWhy(why, p, raidMin));
      return true;
    };
    if (cxGo?.id !== id || cxGo.stage !== pick.cx || !(gameNow() < cxGo.until)) cxGo = { id, stage: pick.cx, until: gameNow() + HOUR, key: null, before: null, tries: 0, p: null, ready: false };
    if (cxGo.ready) return false;
    const f = btFights().find((x) => x.kind === 'elite' && x.id === id && x.tier === BT_CHROMA);
    if (!f) return aside('sim');
    const r = btRes[f.key];
    if (cxGo.key !== f.key || r === cxGo.before) {
      cancelQueued();
      if (btJob) { status = btJob.key === f.key ? t.cxSim(name) : t.raidSimWait(name); return true; }
      if (cxGo.tries >= 2) return aside('sim');
      Object.assign(cxGo, { key: f.key, before: r, tries: cxGo.tries + 1 });
      status = t.cxSim(name);
      btCompute(f.key, { home: true });
      return true;
    }
    if (!r?.best || r.update || r.failed || r.none || r.shut) return aside('sim');
    const p = r.best.n ? r.best.wins / r.best.n : 0;
    cxGo.p = p;
    if (p * 100 < raidMin) return aside('low', p);
    const held = btHeld(f), uids = r.best.uids;
    if (held.length === uids.length && held.every((u, i) => u === uids[i])) { cxGo.ready = true; return false; }
    if (!btApply(f.key, 'best')) {
      // A member gone or changed since the search: search again, once
      cxGo.key = null;
      return cxGo.tries >= 2 ? aside('team') : true;
    }
    cxGo.ready = true; cancelQueued();
    status = t.cxTeamSet(name, Math.round(p * 100));
    return true;
  }
  // In the ✦ fight the queue went into. The game fights it again after each loss, and at stage 2 after each win whose
  // Ball does not catch; the stage-1 win and the catch end it. A fight that ends with no win (the save's win count as it
  // was) was lost: after run.most lost in a row (raidMost of the team's share) the queue goes back to the chapter it
  // came from and sets the step aside for the hour. It leaves too once the step is taken out of the queue.
  function cxRunTick(run) {
    const t = T(), id = run.zone, name = qName({ id, cx: true });
    if (!cxQueued(id)) {
      status = t.qZoneRemoved(name);
      schedule('go', run.back, () => zoneRun === run && ownZone(ADV()) && !cxQueued(id));
      return;
    }
    // Caught: the game leaves by itself, and the catch watcher says so
    if (cxStage(id) === 3) { cancelQueued(); return; }
    zoneCount(run);
    if (run.lost < run.most) {
      cancelQueued();
      status = t.cxIn(name, zoneWhere(run), cxPct(), num(cxTries(id)));
      return;
    }
    status = t.cxOut(name, run.lost);
    schedule('go', run.back, () => {
      if (zoneRun !== run || !ownZone(ADV())) return false;
      cxSkip.set(id, { until: gameNow() + HOUR, why: 'lost' });
      return true;
    });
  }

