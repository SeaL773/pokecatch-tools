  // ---------- Automatic moves ----------
  // status says what the mode does or waits for, and statusKind how the bar's light shows it: '' as running, 'warn' when
  // it does nothing for now, 'bad' when it stopped on an error
  let emptyRuns = 0, pausedByGuard = false, status = '', statusKind = '', queued = null, lastSwitch = 0;
  const waitOn = (text) => { cancelQueued(); status = text; statusKind = 'warn'; };
  // Queue misses belong to its current priority target and chapter, not to incidental targets in the run.
  let queueEmpty = null;
  // The newest chapter's run that was in progress when the queue wanted to leave (its chapter and nodes); it is played
  // out first. A League is one run through its rooms, each a chapter with nodes of its own: it is under way from the
  // first step won in it to its last, and goes on in a later room, while a defeat starts another, from the first room.
  let frontWait = null;
  const frontGoes = (adv) => !frontWait || frontWait.nodes === adv.nodes || (adv.chapter > frontWait.ch && leagueRooms(adv)?.first <= frontWait.ch);
  const midRun = (adv) => (adv.node | 0) > 0 || !!leagueRooms(adv)?.before.length;
  // Runs in a row without an item step, counted per chapter. A chapter reaching here has item routes, so this only
  // trips when the game stops placing item steps there; another chapter or toggling the switch starts afresh. A run
  // misses the item steps that give a special item by chance, so those trip it only as often as bad luck alone would.
  const ITEM_EMPTY_RUNS = 10;
  let itemEmpty = null;
  const itemLimit = (r) => (r.missing ? emptyLimit(false, 1 - r.wants.reduce((s, w) => s * (1 - w.chance), 1)) : ITEM_EMPTY_RUNS);
  const itemPaused = (ch) => itemEmpty?.ch === ch && itemEmpty.count >= itemEmpty.limit;
  // The queue takes over from chapter replays, which follow targets, item steps or a set step
  const autoMode = () => (qauto ? 'queue' : itemAuto ? 'items' : stepAuto ? 'steps' : auto ? 'chapter' : null);
  // While shiny landing holds a run or moves for a shiny, every other mode waits, as it does while steering on holds
  // nothing but a shiny is still due on this run (runShiny); then the queue's stones, while one comes first in it;
  // after them, and after the queue, going back to the chapter they left comes first
  const moveMode = () => (landing ? 'shiny' : runShiny ? null : stoneDue() ? 'stones' : homeDue() ? 'back' : autoMode());
  // The queue's stones hold a Mega Raid they went into. Otherwise they come first, outside events, zones, Leagues and
  // towers, while the first entry of the queue that can be had now is a stone, but for a spot's stone resting between
  // tries (spotRests) while the queue's Pokémon can be had in a chapter on its side. A raid gone into is left alone while
  // the queue is paused: the game goes on fighting it.
  function stoneDue() {
    const adv = ADV();
    if (!adv) return false;
    if (zoneRun?.raid && ownZone(adv)) return qauto || lastMode?.mode !== 'queue';
    if (!qauto || special(adv)) return false;
    const s = queuePlan(true).pick;
    if (!s) return false;
    const m = queuePlan().pick;
    if (!m) return true;
    if (!s.raid && spotRests(s.gem) && m.ch != null && m.zone == null && sameSide(m.ch, s.ch)) return false;
    return queueAt(s) < queueAt(m);
  }
  // Whether the game still owes the time away: at the title screen, still starting up (CatchUp.launching, from the
  // title's end until the catch-up is over), its catch-up held, pending or under way, or not begun yet after a start or
  // another screen (the game stamps lastTick every few seconds while the adventure plays). The catch-up plays that time on
  // the loops as they are while it runs, so nothing is moved, switched or eaten meanwhile.
  function catchUpOwed() {
    const CU = NS?.CatchUp, last = +NS?.Game?.S?.lastTick;
    return document.body.classList.contains('titled') || !!(CU?.launching || CU?.held || CU?.pending || CU?.busy) || (last > 0 && NS.Game.time() - last > 60000);
  }
  // On another screen, with the run at a gym yet to be beaten, the game stops the adventure (Screens.adventure.parked)
  // and plays the time away once you are back
  const advParked = () => { try { return !!NS.Screens.adventure.parked; } catch { return false; } };
  // A fight or an expedition worked out on a copy of the save plays the game's own steps, and each of those, on a copy
  // too, stamps the moment the game counts the time away from (its own, out of reach here). One played while the game
  // still owes that time has it counted from there, and what came before, up to its 8 hours, is lost. So nothing is
  // worked out, and what is under way waits between two runs, while the tab is hidden, until the catch-up is over
  // (catchUpOwed) and while the game holds the adventure (advParked). Only the title screen's own line is, which plays
  // none of the game's steps (castPlay).
  const simHeld = () => document.hidden || catchUpOwed() || advParked();
  // Waits that out for a search (its job): the job says so meanwhile (waits) and keeps how long, in ms (held), which its
  // time limits and its progress leave out. Over at once when the search is stopped.
  async function simWait(job) {
    if (!simHeld()) return;
    const at = Date.now();
    job.waits = true;
    while (simHeld() && !job.stop) await new Promise((resolve) => setTimeout(resolve, 500));
    job.waits = false;
    job.held = (job.held || 0) + Date.now() - at;
  }
  function canAutomate() {
    if (!rulesAccepted) return false;
    const adv = ADV(), mode = moveMode();
    if (!ownsGameLock() || !mode || !adv || document.hidden || restoring || catchUpOwed() || adv.paused) return false;
    // A horde (CONFIG.HORDE) is one battle of 5 wild Pokémon under one wild number, each caught as it falls: no move
    // cuts it short, which would hand that number back and lose the catches still to come. Only shiny steering leaving
    // a shiny still standing in it (to meet it again where a fresh run gives a target) may go.
    const b = adv.battle;
    if (b?.horde && !(mode === 'shiny' && landing?.live && b.enemies?.some((e) => e?.shiny && e.hp > 0))) return false;
    if (mode === 'shiny') return shinyAuto && !special(adv);
    if (mode === 'back' || mode === 'stones') return !special(adv) || ownZone(adv);
    // Inside an event, League, tower or legend zone nothing moves, except the queue leaving a zone it went into
    if (special(adv)) return mode === 'queue' && ownZone(adv);
    if (mode === 'queue') return adv.capture?.on !== false || !!queuePlan().pick;
    if (mode === 'items') return itemRoutes(adv.chapter).length > 0 && !itemPaused(adv.chapter);
    if (mode === 'steps') return true;
    return !pausedByGuard && picks.size > 0;
  }
  // Moves use the game's own calls: on the Adventure screen its buttons' handlers; on any other screen the call those
  // handlers make, so the game stays on the screen you are using.
  function moveTo(kind, ch) {
    if (kind === 'zone') return enterZone(ch);
    if (kind === 'cx' || kind === 'cap') return enterCx(ch, { cap: kind === 'cap' });
    if (kind === 'burn') return enterBurn(ch);
    if (!onAdventure()) return NS.Adventure.setChapter(ch) === true;
    if (kind === 'go') NS.Screens.adventure.goChapter(ch);
    else NS.Screens.adventure.restartChapter(ch);
    return true;
  }
  // The map's fight call for a legend zone or a chapter's Mega Raid, only while the game calls the zone open: the same
  // call would also open a wall inscription, which is yours to read. more: what the queue goes in for (enterBurn)
  function enterZone(id, more = {}) {
    const L = LZ(), z = L?.get(id);
    if (!z || zoneRead(() => L.state(z)) !== 'open') return false;
    if (onAdventure()) NS.Screens.adventure.goZone(id); else NS.Adventure.startZone(id);
    const zone = ADV().zone;
    if (zone?.id !== id || zone.riddle || zone.elite) return false;
    const mch = zone.mch || z.mch;
    zoneIn(zone, { ...(mch && { raid: mch, most: raidMost(raidGo?.gem === mch ? raidGo.p : null) }), ...more });
    return true;
  }
  // The kind of move that goes in at a boss the queue picked
  const goKind = (pick) => (pick.cap ? 'cap' : pick.cx ? 'cx' : 'zone');
  // The map's fight call for a zone's ✦ step (its tier, BT_CHROMA) or, with cap, a capture step (the Legendary Mega
  // Raid's by its own, BT_MCAP; Arceus's by none), only while the game holds the step open
  function enterCx(id, more = {}) {
    const z = LZ()?.get(id), cap = !!more.cap, tier = !cap ? BT_CHROMA : id === ARCEUS ? undefined : BT_MCAP;
    if (!z || cxStage(id, cap) !== 2 || !cxOpen(id, cap)) return false;
    if (onAdventure()) NS.Screens.adventure.goZone(id, tier); else NS.Adventure.startZone(id, tier);
    const zone = ADV().zone;
    if (zone?.id !== id || (tier === BT_CHROMA ? !zone.chroma : tier ? !zone.mcap : zone.elite)) return false;
    zoneIn(zone, { cx: true, most: raidMost(cxGo?.id === id ? cxGo.p : null), ...more });
    return true;
  }
  function schedule(kind, ch, stillValid) {
    if (queued || !canAutomate()) return;
    const source = ADV(), nodes = source.nodes, chapter = source.chapter, mode = moveMode();
    queued = setTimeout(() => {
      queued = null;
      try {
        // Catch registration can change between watcher ticks and this callback.
        checkCatch();
        const adv = ADV();
        if (!canAutomate() || moveMode() !== mode || adv.nodes !== nodes || adv.chapter !== chapter || !stillValid()) return;
        if (!moveTo(kind, ch)) return;
        noteHome(chapter, mode);
        lastSwitch = Date.now();
      } catch (err) { fault(`move ${mode} ${kind}`, err); }
    }, randInt(1500, 4000));
  }
  const cancelQueued = () => { clearTimeout(queued); queued = null; };
  // Steering's move with the tab hidden, where none is scheduled: at once, by the calls the others make
  function moveHidden(ch, mode) {
    const adv = ADV(), from = adv.chapter;
    if (!ownsGameLock() || adv.paused || special(adv) || adv.battle?.horde || catchUpOwed() || !moveTo('go', ch)) return;
    noteHome(from, mode);
    lastSwitch = Date.now();
  }

  // The moment the game last counted play from (S.lastTick), as last seen here, kept about every minute. A save that has
  // moved away from it by the first look was played without the script (switched off, or in another browser), so what was
  // under way then is over: the chapter steering left and the zone the queue went into are let go.
  const SEEN_MS = 60e3, APART_MS = 5 * 60e3;
  let seen = +store.get('seen', 0) || 0, seenAsked = false;
  function noteSeen() {
    const t = +NS.Game.S.lastTick || 0;
    if (!seenAsked) {
      seenAsked = true;
      if (seen && Math.abs(t - seen) > APART_MS) { setHome(null); setZoneRun(null); }
    }
    if (Math.abs(t - seen) > SEEN_MS) { seen = t; store.set('seen', t); }
  }

  // ---------- Back to the chapter you were on ----------
  // A chapter mode replays the chapter in front of it, and steering moves elsewhere for its own ends. Left there, the
  // mode would replay that chapter from then on, its run never ending for the game's ↻ loop to take you back. So the
  // chapter it left is kept, a League by its first room, as the map lets you into it: { ch, to, runs, sw, who }, to being
  // where you are while away. It follows steering's moves and the game going on to another chapter by itself (playedOn
  // tells, a move by hand does not). Once steering lets go, the move back comes first; either on its own also goes back.
  // The queue picks its chapters, for its Pokémon and its stones alike: with it on none is kept. A move by hand, or
  // another mode, drops it: the modes work where you are.
  // The chapter a mode has something to replay in is kept from the moment steering holds its run (to being that
  // chapter): the mode cannot start the run again meanwhile, so the run's end would take you out of it.
  let landHome = store.get('landHome', null);
  // What the game counts as it goes on by itself, in one sum: the runs won, those a defeat ended, by chapter, and the
  // time away it played (ms), in which it leaves a gym for the next looped chapter, and a League's room for the next,
  // without counting a run
  const playedOn = (adv) => Object.values(adv.deaths || {}).reduce((n, x) => n + (x | 0), (adv.runs | 0) + (+NS.Game.S.stats?.awayMs || 0));
  const chapterSwitch = () => (itemAuto ? 'items' : stepAuto ? 'steps' : auto ? 'chapter' : null);
  // Whether the mode on has something to replay in a chapter: item steps, a target that lives there, or its step N
  const replaysIn = (ch) => (itemAuto ? itemRoutes(ch).length > 0 : stepAuto || (auto && chapterSpecies(ch).some((s) => picks.has(s.id))));
  const homeWho = () => !!landHome && Number.isInteger(landHome.ch) && landHome.who === trainerKey();
  const homeOwned = (sw = chapterSwitch(), steer = shinyAuto) => (landHome.sw ?? null) === sw && !!(landHome.sw || steer);
  const homeKept = () => homeWho() && homeOwned() && !qauto;
  const homeDue = () => homeKept() && ADV()?.chapter === landHome.to;
  // What Pause stopped keeps it too, for Resume to go on from: the replay paused goes back to it as well after steering
  // turned on alone meanwhile took you away
  const homePaused = () => homeWho() && !!lastMode && !autoMode() && (homeOwned(lastMode.mode, lastMode.shiny) || (landHome.sw == null && replayModes.includes(lastMode.mode)));
  function setHome(h) {
    landHome = h;
    if (h) store.set('landHome', h); else store.del('landHome');
  }
  const homeRoom = (ch) => NS.STORY.leagueOf?.(ch)?.[0] ?? ch;
  const homeFrom = (ch, adv = ADV()) => ({ ch, to: adv.chapter, runs: playedOn(adv), sw: chapterSwitch(), who: trainerKey() });
  // After a move from chapter `from` to another, or into a zone, which keeps its chapter. A chain of steering's moves
  // keeps the first chapter left; a queue move, or the one back there, drops it.
  function noteHome(from, mode) {
    const adv = ADV(), zone = !!adv.zone;
    if (adv.chapter === from && !zone) return;
    if (mode === 'queue' || mode === 'stones') { setHome(null); return; }
    const ch = homeWho() && landHome.to === from ? landHome.ch : homeRoom(from);
    setHome(ch === adv.chapter && !zone ? null : homeFrom(ch));
  }
  // Every tick, once steering has said whether it holds the run
  function normHome() {
    const h = landHome, adv = ADV(), away = special(adv);   // an event, zone, League or tower keeps the chapter it came from
    const runs = playedOn(adv), here = homeRoom(adv.chapter), held = () => !!(landing || runShiny) && replaysIn(adv.chapter);
    if (h) {
      if (!away && (!homeWho() || qauto || !(homeOwned() || homePaused()) || (here === h.ch && !held()))) setHome(null);
      else if (adv.chapter === h.to) { if (runs !== h.runs) setHome({ ...h, runs }); }
      else if (!away) setHome(runs !== h.runs ? { ...h, to: adv.chapter, runs } : null);
    }
    if (!landHome && !away && !qauto && held()) setHome(homeFrom(here));
  }
  function homeTick() {
    const adv = ADV(), h = landHome;
    if (special(adv) && !ownZone(adv)) return waitOn(T().specialWait);
    if (adv.paused) return waitOn(T().gamePaused);
    status = T().backTo(placeName(h.ch));
    schedule('go', h.ch, () => landHome === h && homeDue());
  }

  function chapterTick(m) {
    if (!auto || qauto || !m) return;
    if (m.special) return waitOn(T().specialWait);
    if (pausedByGuard) { status = T().paused; return; }
    if (m.adv.paused) return waitOn(T().gamePaused);
    if (!m.targetNow) return waitOn(picks.size ? T().noneChapter : T().noPicks);
    const after = replayAt(m);
    if (m.cur <= after) { if (m.last >= 0) emptyRuns = 0; status = T().willReplay(after + 1); return; }
    const nodes = m.nodes, ch = m.ch, limit = emptyLimit(m.phOnly, m.chance);
    schedule('restart', ch, () => {
      const r = runInfo(picks);
      if (r.nodes !== nodes || r.ch !== ch || r.cur <= replayAt(r)) return false;
      if (r.last < 0 && !chapterSpecies(ch).some((s) => s.on && picks.has(s.id))) return false;
      if (r.last === -1 && ++emptyRuns > limit) { pausedByGuard = true; status = T().paused; return false; }
      return true;
    });
  }

  // Item replay: once the run passes its last item step, restart the chapter; a run without one restarts right away
  function itemTick() {
    const adv = ADV();
    if (special(adv)) return waitOn(T().specialWait);
    if (adv.paused) return waitOn(T().gamePaused);
    const r = itemRun();
    if (!itemRoutes(r.ch).length) return waitOn(T().itemNoRoute);
    if (itemPaused(r.ch)) { status = itemEmpty.want ? T().itemWantPaused(itemEmpty.limit, itemEmpty.want) : T().itemPaused(itemEmpty.limit); return; }
    const after = replayAt(r);
    if (r.cur <= after) { status = T().willReplay(after + 1); return; }
    const { nodes, ch } = r;
    schedule('restart', ch, () => {
      const rr = itemRun();
      if (rr.nodes !== nodes || rr.ch !== ch || rr.cur <= replayAt(rr)) return false;
      if (itemEmpty?.ch !== ch) itemEmpty = { ch, count: 0, limit: ITEM_EMPTY_RUNS, want: null };
      if (rr.last >= 0) itemEmpty.count = 0;
      else {
        Object.assign(itemEmpty, { limit: itemLimit(rr), want: rr.missing ? wantText(rr.wants) : null });
        if (++itemEmpty.count >= itemEmpty.limit) return false;
      }
      return true;
    });
  }
  // Step replay: once the run passes the set step plus the extra steps, restart the chapter, targets or not. In a League
  // the steps count across its rooms, as the run strip shows them, and the run starts again at its first room, where a
  // defeat would send the team. A point past the run's end comes as the run reaches its last step, as replayAt's does;
  // with the game's ↻ loop on there the last step is played too, as the loop starts the run again itself.
  const stepReplayAt = (adv, nodes, lg = leagueRooms(adv)) => {
    const at = stepAt - 1 + extraFor(nodes), steps = nodes.length + (lg ? lg.before.length + lg.after.length : 0);
    return loopsHere(adv) ? at : Math.min(at, Math.max(0, steps - 2));
  };
  function stepTick() {
    const adv = ADV();
    if (special(adv)) return waitOn(T().specialWait);
    if (adv.paused) return waitOn(T().gamePaused);
    const nodes = Array.isArray(adv.nodes) ? adv.nodes : [], ch = adv.chapter, lg = leagueRooms(adv), after = stepReplayAt(adv, nodes, lg), off = lg ? lg.before.length : 0;
    if (off + Math.max(0, adv.node | 0) <= after) { status = T().willReplay(after + 1); return; }
    schedule('restart', lg ? lg.first : ch, () => { const a = ADV(); return a.nodes === nodes && a.chapter === ch && off + Math.max(0, a.node | 0) > stepReplayAt(a, nodes, lg); });
  }

  // The game's own loop (↻ on the map) set on the chapter you are in: with nothing to hunt, the queue leaves you there for
  // the game to replay. The loop the hunt points at its chapter for a hidden tab (onHide) is not yours; until restoreLoops
  // puts yours back, none counts.
  function loopsHere(adv = ADV()) {
    if (!adv || store.get(LOOP_KEY, null)) return false;
    try { return (adv.loops || []).includes(NS.Adventure.loopKey ? NS.Adventure.loopKey(adv.chapter) : adv.chapter); } catch { return false; }
  }
  // The loops you set, also while a hidden tab's hunt or steering has the game loop another place (LOOP_KEY, PARK_KEY)
  const yourLoops = (adv) => { const b = store.get(LOOP_KEY, null) || store.get(PARK_KEY, null); return (b && loopList(Array.isArray(b) ? b : b.loops)) || adv.loops || []; };
  // Where the queue waits with nothing to be had now, and how that is said: in the chapter you are in while you loop it;
  // else in the next one you loop (loop), in the game's own order (the first behind this one, else the first of them; a
  // League from its first room); with none looped, in the newest chapter, but for a League. Since v0.6.42 a run leads on
  // to no looped chapter of another region, so the queue goes there itself.
  function idlePlace(adv = ADV()) {
    const A = NS.Adventure, { CHAPTERS } = NS.STORY, loops = yourLoops(adv), front = frontierChapter();
    if (loops.includes(A.loopKey(adv.chapter))) return { ch: adv.chapter, say: T().qStayLoop };
    const first = (key) => (typeof key === 'string' ? CHAPTERS.findIndex((c, i) => c?.league && A.loopKey(i) === key) : key);
    const chs = loops.map(first).filter((ch) => ch >= 0 && ch <= (adv.unlocked | 0) && regionOpen(regionOfCh(ch))).sort((a, b) => a - b), ch = chs.find((x) => x > adv.chapter) ?? chs[0];
    if (ch == null) return { ch: CHAPTERS[front]?.league ? adv.chapter : front, say: T().qPushFront };
    return { ch, loop: true, say: ch === front ? T().qPushFront : T().qGoLoop(placeName(ch)) };
  }
  // The queue's Pokémon, or (stones) its Mega Stones while one comes first: a chapter where one is met or drops, a
  // legend zone, or a chapter's Mega Raid (raidTick). A run is played out for the queue's targets there of both kinds.
  function queueTick(stones = false) {
    const adv = ADV();
    if (!stones && !qauto) return;
    if (adv.paused) return waitOn(T().gamePaused);
    zoneOver();   // its zone ended: a catch, a shut window or a move away
    if (zoneRun) { zoneTick(); return; }
    if (special(adv)) return waitOn(T().specialWait);
    const plan = queuePlan(stones);
    if (plan.pick?.raid) { raidTick(plan.pick); return; }
    if (plan.pick?.cx) { if (cxTeamTick(plan.pick)) return; }
    else if (plan.pick?.zone != null) {
      const zi = zoneInfo(plan.pick.id);
      if ((zi?.drops.length || zi?.bare) && zoneTeamTick(plan.pick, !zi.drops.length)) return;
    }
    if (!plan.pick) queueEmpty = null;
    const frontier = frontierChapter(), idle = plan.pick ? null : idlePlace(adv);
    if (adv.chapter !== frontier || (idle || plan.pick).ch === adv.chapter) frontWait = null;
    // With the game's auto capture off, only roamers and legend zones can still be caught
    if (!plan.pick && !stones && adv.capture?.on === false) return waitOn(T().qCaptureOff);
    if (!plan.pick && stones) { cancelQueued(); return; }   // the stones have let go (stoneDue)
    if (!plan.pick) {
      // Nothing to be had now: wait where idlePlace says until the queue has something again, and name the entry due
      // next. The newest chapter's run in progress is played out first, as for a hunt elsewhere.
      const left = pendingQueue().length, next = left ? [soonest(plan), soonest(queuePlan(true))].filter(Boolean).sort((a, b) => a.at - b.at)[0] : null;
      const plays = (a) => a.chapter === frontierChapter() && midRun(a) && frontGoes(a), goes = idle.ch !== adv.chapter, wait = goes && plays(adv);
      const where = wait ? T().qThenLoop(placeName(idle.ch)) : idle.say;
      status = !left ? T().qAllDone(where) : next ? T().qIdleNext(qName(next), dayAt(next.at), where) : T().qIdle(where);
      if (wait) { cancelQueued(); frontWait = { ch: adv.chapter, nodes: adv.nodes }; return; }
      if (goes && Math.abs(Date.now() - lastSwitch) > 15000) schedule('go', idle.ch, () => { const a = ADV(); return idlePlace(a).ch === idle.ch && !plays(a) && !queuePlan().pick && !queuePlan(true).pick; });
      return;
    }
    const { id, reg, ch, zone } = plan.pick;
    if (!queueEmpty || queueEmpty.id !== id || queueEmpty.ch !== ch) queueEmpty = { id, ch, count: 0 };
    const guard = queueEmpty;
    const name = qName(plan.pick), hunting = (c) => (plan.pick.gem ? T().qFarm : T().qHunting)(name, placeName(c));
    if (ch == null && zone == null) { cancelQueued(); status = T().qRoamMoving(name); return; }
    if (zone != null || adv.chapter !== ch) {
      // Switching chapters restarts the run at step 1, and a zone builds its own. In the newest chapter the run in
      // progress is played out first; any later run is left at once, so a short first step cannot make the switch
      // miss its moment.
      if (adv.chapter === frontier && midRun(adv) && frontGoes(adv) && !burnFixOn(plan.pick)) {
        frontWait = { ch: adv.chapter, nodes: adv.nodes };
        status = T().qWaitFront(name);
        return;
      }
      // At a boss, its Balls may be thrown at a faster one first
      let burn = zone != null ? burnFor(plan.pick) : null;
      if (burn?.f?.fix && burnLost(burn)) burn = burnFor(plan.pick);
      if (burn?.wait) { cancelQueued(); status = burn.wait; return; }
      // At a chapter's fixed encounter: played up to it, and the run started again once it is behind or not in it
      const again = !!burn?.f.fix && burnThere(burn.f);
      if (again && burnAhead(burn.f)) { cancelQueued(); status = T().burnIn(name, burnName(burn.f), burn.left); return; }
      status = again ? T().burnIn(name, burnName(burn.f), burn.left) : burn ? burnGoes(burn, plan.pick) : zone != null ? T().qZoneGo(name, zoneName(plan.pick.cx ? LZ().get(id) : zoneFor(id))) : hunting(ch);
      // The computer's clock put back since leaves the last switch ahead of it: that holds up no more than one just made
      if (!again && Math.abs(Date.now() - lastSwitch) < 15000) return;
      const cx = !!plan.pick.cx, cap = !!plan.pick.cap;
      schedule(burn ? 'burn' : zone != null ? goKind(plan.pick) : 'go', burn || (zone ?? ch), () => {
        const a = ADV(), next = queuePlan(stones).pick;
        const played = a.chapter === frontierChapter() && midRun(a) && frontGoes(a) && !burnFixOn(next);
        return next?.id === id && next.reg === reg && next.ch === ch && next.zone === zone && !!next.cx === cx && !!next.cap === cap && !played && burnFor(next)?.f?.key === burn?.f.key;
      });
      return;
    }
    // In the right chapter: replay after the last step that still has something from the queue, of either kind
    const targets = queueTargetsHere(ch);
    const r = runInfo(targets);
    const after = replayAt(r);
    const nextHit = r.hits.findIndex((hit, i) => i >= r.cur && hit.includes(id));
    status = nextHit < 0 ? hunting(ch) : T().nextHit(name, nextHit + 1, nextHit - r.cur);
    if (r.hits.some((hit) => hit.includes(id))) guard.count = 0;
    if (r.cur <= after) return;
    // Through with them: a spot's stone that rested for this run goes first if it can try again (freeSpots)
    if (freeSpots()) return;
    const nodes = r.nodes;
    schedule('restart', ch, () => {
      const a = ADV(), fresh = queuePlan(stones);
      if (a.nodes !== nodes || a.chapter !== ch || fresh.pick?.id !== id || fresh.pick.ch !== ch || queueEmpty !== guard) return false;
      const rr = runInfo(queueTargetsHere(ch));
      if (rr.cur <= replayAt(rr)) return false;
      if (rr.hits.some((hit) => hit.includes(id))) guard.count = 0;
      else if (++guard.count > emptyLimit(!!fresh.pick.ph, fresh.pick.chance)) { skipUntil.set(id + ':' + ch, Date.now() + skipFor(id)); queueEmpty = null; return false; }
      return true;
    });
  }
  // In a legend zone the queue went into. The game repeats it until the catch; a run that ends without a throw at the
  // legendary was lost. After ZONE_LOSSES lost runs in a row, go back to the chapter the zone came from and leave that
  // Pokémon until queue hunting is switched off and on again.
  function zoneTick() {
    const run = zoneRun;
    if (run.burn) { burnTick(run); return; }
    if (run.raid) { raidRunTick(run); return; }
    if (run.cx) { cxRunTick(run); return; }
    const name = rawName(run.foe);
    if (!listed(run.foe)) {
      status = T().qZoneRemoved(name);
      schedule('go', run.back, () => zoneRun === run && ownZone(ADV()) && !listed(run.foe));
      return;
    }
    zoneCount(run);
    if (run.lost < ZONE_LOSSES) { if (!burnFromAim(run)) { cancelQueued(); status = T().qZoneIn(name, zoneWhere(run)); } return; }
    status = T().qZoneOut(name);
    schedule('go', run.back, () => {
      if (zoneRun !== run || !ownZone(ADV())) return false;
      zoneLost.add(run.foe);
      return true;
    });
  }

