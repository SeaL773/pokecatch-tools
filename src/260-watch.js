  // ---------- Catch watcher ----------
  // The game fires no catch event, so watch the save: a species counts as caught when you have more of it, wherever the
  // game keeps them (heldMons: one back from the Daycare or an expedition is no catch), or it gets newly registered in
  // the Pokédex.
  let notice = '', noticeAt = 0, toastEl = null, titleBefore = null;
  const catchBase = new Map();
  function checkCatch() {
    if (!ownsGameLock()) return;
    const S = NS?.Game?.S;
    if (!S || !Array.isArray(S.mons) || !ADV()) return;
    normQueue();
    // A queued species held now stays done (isDone), as does a step of Arceus's caught this time it came; stored as is
    // (saveQueue would restart a run)
    let got = false;
    for (const e of queue) if (!e.gem && !e.got && (e.cx ? e.id === ARCEUS && isDone(e) : !isRoamer(e.id) && (anyEntry(e) ? inDex(e.id) : ownedIn(e.id, e.reg)))) { e.got = true; got = true; }
    if (got) store.set('queue', queue);
    const here = curRegion();
    const watch = new Map();
    if (!qauto) for (const id of picks) watch.set(id + ':' + here, { id, reg: here, queued: false, pick: true });
    for (const e of queue) {
      const key = e.gem ? `gem:${e.gem}${e.shiny ? '*' : ''}` : e.cx ? `cx:${e.id}${e.cap ? ':cap' : ''}` : e.id + ':' + e.reg;
      watch.set(key, { ...e, queued: true, pick: !!watch.get(key)?.pick });
    }
    // Caught entries stay queued, so what you have is counted once rather than once for each of them
    const counts = new Map();
    if (watch.size) for (const { m } of heldMons()) counts.set(m.id, (counts.get(m.id) || 0) + 1);
    for (const [k, w] of watch) {
      // A queued Mega Stone counts once found, the shiny one as the shiny; a ✦ or capture step once caught there
      const now = w.gem || w.cx ? { found: isDone(w) } : { n: counts.get(w.id) || 0, dex: regCaught(w.id, w.reg), owned: ownedIn(w.id, w.reg) };
      const prev = catchBase.get(k);
      catchBase.set(k, now);
      if (prev && (w.gem || w.cx ? now.found && !prev.found : (w.queued && now.owned && !prev.owned) || (now.dex && !prev.dex) || (w.reg === here && now.n > prev.n))) onCaught(w.id, w.queued, w.pick, w.gem, !!w.shiny, !!w.cx, !!w.cap);
    }
    for (const k of [...catchBase.keys()]) if (!watch.has(k)) catchBase.delete(k);
  }
  function onCaught(id, isQueued, isPick, gem = null, shiny = false, cx = false, cap = false) {
    let msg;
    cancelQueued();
    emptyRuns = 0;
    if (queueEmpty?.id === id) queueEmpty = null;
    if (isQueued) spotCache.stamp = '';
    if (isPick && !qauto) {
      // Target replay goes on for the other targets that live in the chapter it replays, the one caught no longer one of
      // them, and turns off with the last; item replay keeps going. While steering is away from that chapter it is the
      // one counted, wherever the game's catch-up, under way as its catches are seen, has got to; off then, target
      // replay leaves the way back to steering alone
      const away = homeKept(), left = auto ? chapterSpecies(away ? landHome.ch : ADV().chapter).filter((s) => s.id !== id && picks.has(s.id)).length : 0;
      msg = left ? T().gotMore(rawName(id), left) : auto ? T().got(rawName(id)) : T().gotPick(rawName(id));
      if (left) { picks.delete(id); store.set('picks', [...picks]); }
      else if (auto) { auto = false; store.set('auto', false); if (away) setHome(homeRoom(landHome.to) === landHome.ch ? null : { ...landHome, sw: null }); }
    } else {
      // The queue's Pokémon and its stones are counted apart, as the hunt tab lists them
      const left = pendingQueue().filter((e) => !e.gem === !gem).length, name = qName({ id, gem, shiny, cx, cap });
      msg = gem ? (left ? T().qGotStone(name, left) : T().qGotStoneAll(name)) : left ? T().qGot(name, left) : T().qGotAll(name, idlePlace().say.replace(T().qPushFront, T().qBackFront));
    }
    announce(msg);
  }
  function announce(msg) {
    notice = msg;
    noticeAt = Date.now();
    showToast(msg);
    if (document.hidden) {
      if (titleBefore == null) titleBefore = document.title;
      document.title = '★ ' + msg;
    }
    syncControls();
    render(true);
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && titleBefore != null) { document.title = titleBefore; titleBefore = null; }
  });
  // One message at a time, for 8 s. With undo it ends in a button that takes the action back; an action made from the
  // keyboard (byKey) puts the focus on that button, far from the row in the page's order, and the focus goes back to where
  // it was in the panel, else to the open tab, as the toast leaves or another message takes its place.
  let toastBack = null;
  const toastBlur = () => { if (toastEl.contains(document.activeElement)) (toastBack?.isConnected ? toastBack : panel.querySelector('[data-tab].cc-sel')).focus({ preventScroll: true }); };
  const hideToast = () => { clearTimeout(showToast.t); toastBlur(); toastEl.classList.remove('cc-show'); };
  // Over the panel, however often that is brought to front
  const toastOver = () => { if (toastEl) toastEl.style.zIndex = String((window.__pcZ || 100000) + 1); };
  function showToast(msg, undo = null, byKey = false) {
    fontsNow();
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = 'cc-toast';
      toastEl.setAttribute('role', 'status');
      panel.parentElement.appendChild(toastEl);
    }
    toastBlur();
    toastEl.textContent = msg;
    toastEl.classList.toggle('cc-undo', !!undo);
    toastOver();
    toastEl.classList.add('cc-show');
    if (undo) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = T().undo;
      b.onclick = () => { hideToast(); undo(); tick(true); };
      toastEl.appendChild(b);
      if (byKey) { toastBack = panel.contains(document.activeElement) ? document.activeElement : null; b.focus({ preventScroll: true }); }
    }
    clearTimeout(showToast.t);
    showToast.t = setTimeout(hideToast, 8000);
  }

  // ---------- Background mode ----------
  // While the tab is hidden the game pauses its live loop and simulates the time away when you come back,
  // so nothing can replay at the right step. Before the tab hides, point the game's own chapter loop (the ↻
  // button on the map) at the chapter being hunted, and put your loops back once the catch-up has run. Since v0.6.42 the
  // run under way leads on to no looped chapter of another region: one there is gone to itself (moveHidden).
  const LOOP_KEY = 'loopsBackup';
  // A held shiny still far off is taken to a League in another region only with the tab hidden this long, in ms, so that
  // a glance at another tab costs no run
  const HIDE_GO = 30000;
  let hideQueued = null;
  function huntingChapter() {
    const adv = ADV();
    if (!adv || adv.paused || special(adv)) return null;
    // A switch steering took elsewhere hands over the chapter it goes back to
    const at = homeDue() ? landHome.ch : adv.chapter;
    let ch = null;
    if (stoneDue()) {
      const plan = queuePlan(true); if (plan.pick && plan.pick.ch === adv.chapter) ch = adv.chapter;
    } else if (qauto) {
      const plan = queuePlan(); if (plan.pick && plan.pick.ch === adv.chapter) ch = adv.chapter;
    } else if (itemAuto) {
      if (itemRoutes(at).length && !itemPaused(at)) ch = at;
    } else if (stepAuto) ch = at;
    else if (auto && !pausedByGuard && picks.size && chapterSpecies(at).some((x) => x.on && picks.has(x.id))) ch = at;
    return ch != null && ch !== (adv.unlocked | 0) ? ch : null;
  }
  // Chapter numbers and the game's canonical League loop keys are both valid saved loops.
  const loopList = (v) => Array.isArray(v) ? v.filter((key) => Number.isInteger(key)
    ? key >= 0 && key < NS.STORY.CHAPTERS.length
    : typeof key === 'string' && NS.STORY.CHAPTERS.some((ch, i) => ch?.league && NS.Adventure.loopKey(i) === key)) : null;
  const trainerKey = () => { const t = NS.Game.S.trainer; return t ? `${t.since ?? ''}:${t.id ?? ''}` : ''; };
  function setLoops(list) {
    if (!ownsGameLock() || !ADV()) return false;
    const A = NS.Adventure;
    for (const c of [...(ADV().loops || [])]) if (!list.includes(c)) A.toggleLoop(c);
    for (const c of list) if (!A.isLooping(c)) A.toggleLoop(c);
    try { NS.Game.save(); } catch {}
    return true;
  }
  function onHide() {
    cancelQueued(); clearTimeout(hideQueued);
    if (!rulesAccepted || !NS || !ADV() || !ownsGameLock()) return;
    // Balls thrown elsewhere for the queue's legend: the time away is left to its own zone, with nothing to loop there
    if (burnHide() || store.get(LOOP_KEY, null)) return;
    // A held shiny: the game's catch-up, which nothing can steer, plays only a League, where no battle passes, once the
    // run under way is over; one that leads to none is left for the League, unless it lands the shiny. A place steering
    // holds in otherwise keeps its loop
    if (holding) {
      const { ch, far, lands } = holding;
      const go = () => { try { moveHidden(ch, 'shiny'); } catch (err) { fault('held shiny hide', err); } };
      try {
        if (holdLoops(holding) || lands) return;
        if (!far) return go();
        const from = ADV().chapter;
        hideQueued = setTimeout(() => { if (document.hidden && ADV()?.chapter === from) go(); }, HIDE_GO);
      } catch (err) { fault('held shiny hide', err); }
      return;
    }
    if (store.get(PARK_KEY, null)) return;
    let ch = null, key = null;
    try { ch = huntingChapter(); if (ch != null) key = NS.Adventure.loopKey(ch); } catch {}   // a League loops whole, from its first room
    try {
      if (key == null) {
        // A queue with nothing to hunt, not yet in the chapter you loop (idlePlace): there at once
        const at = moveMode() === 'queue' && ADV().capture?.on !== false && !queuePlan().pick && !queuePlan(true).pick && idlePlace();
        if (at?.loop) moveHidden(at.ch, 'queue');
        return;
      }
      if (!store.set(LOOP_KEY, { who: trainerKey(), loops: [...(ADV().loops || [])], set: [key] }) || !setLoops([key])) return;
      if (regionOfCh(ch) !== regionOfCh(ADV().chapter)) moveHidden(ch, 'back');
    } catch (err) { fault('hide', err); }
  }
  // A backup belongs to one trainer and is applied only while the loops are still what the hunt set.
  // Up to v2.7.0 it was a bare list: restore that only while a single hunt loop is still set.
  function backupFits(backup, loops) {
    if (Array.isArray(backup)) return loops.length === 1;
    return !!backup && typeof backup === 'object' && backup.who === trainerKey() && Array.isArray(backup.set) &&
      loops.length === backup.set.length && loops.every((c) => backup.set.includes(c));
  }
  let restoring = false;
  async function restoreLoops() {
    if (restoring || !NS || !ADV() || !ownsGameLock()) return;
    const backup = store.get(LOOP_KEY, null);
    if (!backup) return;
    restoring = true;
    try {
      await new Promise((r) => setTimeout(r, 1500));
      for (let i = 0; i < 1200; i++) {   // wait for the game's catch-up to finish first
        if (document.hidden || !ownsGameLock()) return;
        if (!catchUpOwed()) break;
        await new Promise((r) => setTimeout(r, 500));
      }
      if (document.hidden || !ownsGameLock() || catchUpOwed()) return;
      const loops = loopList(Array.isArray(backup) ? backup : backup.loops);
      if (loops && backupFits(backup, ADV().loops || []) && !setLoops(loops)) return;
      store.del(LOOP_KEY);
    } catch {} finally { restoring = false; }
    tick(true);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) onHide(); else { clearTimeout(hideQueued); restoreLoops(); } });

