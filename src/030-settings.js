  // ---------- Settings ----------
  // A tab whose game another tab took over (TabLock.lost: the game's own notice is up, its saves stopped) leaves the
  // stored settings to that tab, which read them at its start and keeps them as it changes them
  const lockLost = () => { try { return NS?.TabLock?.lost === true; } catch { return false; } };
  const store = {
    get: (k, d) => { try { const v = localStorage.getItem('cc-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set: (k, v) => { if (lockLost()) return false; try { localStorage.setItem('cc-' + k, JSON.stringify(v)); return true; } catch { return false; } },
    del: (k) => { if (lockLost()) return; try { localStorage.removeItem('cc-' + k); } catch {} },
  };
  // What went wrong: where the script goes on past an error of its own, it notes it here, for this page only: the last
  // FAULTS apart, each with where it was, the error with its first lines, how often and when last. The settings count
  // them and copy them with what a report needs (report).
  const FAULTS = 20, faults = [];
  function fault(where, err) {
    const at = String(err?.stack || '').split('\n').map((s) => s.trim()).filter((s) => /:\d+:\d+\)?$/.test(s)).slice(0, 3);
    const what = [err?.message == null ? String(err) : `${err.name}: ${err.message}`, ...at].join(' < ').slice(0, 500);
    let x = faults.find((f) => f.where === where && f.what === what);
    if (!x) { faults.push((x = { where, what, n: 0 })); if (faults.length > FAULTS) faults.shift(); }
    x.n++; x.at = Date.now();
  }
  const RULES = '0.6.0';
  let rulesAccepted = store.get('riskOk', '') === RULES, showingRules = false;
  function acceptRules() {
    rulesAccepted = true;
    showingRules = false;
    store.set('riskOk', RULES);
    tick(true);
  }
  // Stored values reach timers and markup: anything malformed falls back to the default
  const oneOf = (v, list, d) => (list.includes(v) ? v : d);
  const clampExtra = (v, d) => { const n = Math.floor(+v); return Number.isFinite(n) ? Math.max(0, Math.min(20, n)) : d; };
  const clampStep = (v, d) => { const n = Math.floor(+v); return Number.isFinite(n) ? Math.max(1, Math.min(99, n)) : d; };
  const idList = (v) => (Array.isArray(v) ? v.map(Number).filter((n) => Number.isInteger(n) && n > 0) : []);
  // A queued Mega Stone (gem) keeps its Mega as its id; shiny marks the shiny stone; cx marks a legend zone's ✦ step,
  // its zone as its id, or with cap the Legendary Mega Raid's or Arceus's capture step. A species caught while queued
  // (got, isDone) and one for either side of an expedition (any, anyEntry) keep their marks
  const queueList = (v) => (Array.isArray(v) ? v.flatMap((e) => (e && typeof e === 'object'
    ? (Number.isInteger(+e.id) && +e.id > 0 && typeof e.reg === 'string' ? [{ id: +e.id, reg: e.reg, ...(typeof e.gem === 'string' && /^[\w-]{1,40}$/.test(e.gem) && { gem: e.gem, ...(e.shiny === true && { shiny: true }) }), ...(e.cx === true && { cx: true, ...(e.cap === true && { cap: true }) }), ...(e.got === true && { got: true }), ...(e.any === true && { any: true }) }] : [])
    : (Number.isInteger(+e) && +e > 0 ? [+e] : []))) : []);
  const gameLang = (() => { try { return localStorage.getItem('pokecatch.lang'); } catch { return null; } })();
  const defaultLang = /^zh/.test(gameLang || navigator.language) ? 'zh' : 'en';
  let lang = oneOf(store.get('lang', defaultLang), ['zh', 'en'], defaultLang);
  // Up to v4.3 roaming legendaries and eggs had tabs of their own; they live under the hunt and shiny tabs now
  const savedTab = store.get('tab', 'chapter');
  let tab = oneOf({ roam: 'queue', eggs: 'shiny' }[savedTab] || savedTab, ['chapter', 'queue', 'dex', 'shiny', 'slots', 'mine', 'battle'], 'chapter');
  let picks = new Set(idList(store.get('picks', [])));
  let queue = queueList(store.get('queue', []));
  // One automatic mode at a time (the mode bar). A saved pair from before it keeps the queue, then the item, then the
  // step switch
  let qauto = store.get('qauto', false) === true;
  let itemAuto = store.get('itemAuto', false) === true && !qauto;
  let stepAuto = store.get('stepAuto', false) === true && !qauto && !itemAuto;
  let auto = store.get('auto', false) === true && !qauto && !itemAuto && !stepAuto;
  const replayModes = ['chapter', 'items', 'steps'];
  // The replay condition last picked, for 重玩本章; and what Pause stopped, for Resume: the hunt mode, steering and the
  // pusher's automatic drops (push)
  let replayMode = oneOf(store.get('replayMode', null), replayModes, itemAuto ? 'items' : stepAuto ? 'steps' : 'chapter');
  let lastMode = (() => {
    const v = store.get('lastMode', null), mode = oneOf(v?.mode, [...replayModes, 'queue'], null), shiny = v?.shiny === true, push = v?.push === true;
    return mode || shiny || push ? { mode, shiny, ...(push && { push }) } : null;
  })();
  function setLast(v) {
    lastMode = v?.mode || v?.shiny || v?.push ? v : null;
    if (lastMode) store.set('lastMode', lastMode); else store.del('lastMode');
  }
  // Steering ('shiny') or the drops ('push') switched on by hand meanwhile are as you set them from then on: Resume
  // leaves them off once you switch them off again
  function unpause(key) { if (lastMode?.[key]) setLast({ ...lastMode, [key]: false }); }
  // Paused, the berry switches stay as you set them and eat nothing (resting), until Resume, or until a mode, steering or
  // a berry is switched on
  let resting = store.get('resting', false) === true;
  function setResting(on) {
    if (resting === on) return;
    resting = on;
    if (!on) { store.del('resting'); return; }
    store.set('resting', true);
    clearTimeout(berryQueued); clearTimeout(renewQueued); berryQueued = renewQueued = null;
  }
  // The step a step replay restarts after, before the extra steps
  let stepAt = clampStep(store.get('stepAt', 7), 7);
  let extraMin = clampExtra(store.get('extraMin', 0), 0);
  let extraMax = clampExtra(store.get('extraMax', 2), 2);
  store.del('previewOpen');   // the encounter preview is gone
  store.del('ugAheadFrom');   // the geodes ahead's start floor pick is gone
  store.del('shinyOptAll');   // the shiny list's switch between those worth catching and all is gone
  // The chapter tab's parts that fold away: its Pokémon, and its drops
  let monsOpen = store.get('monsOpen', true) !== false, dropsOpen = store.get('dropsOpen', true) !== false;
  // The shiny tab's targets the battle can't be, folded away until opened
  let missOpen = store.get('missOpen', false) === true;
  // The Pokédex view lives only in this page: the national Pokédex, every status
  let dexScope = 'national', dexFilter = 'all', dexQuery = '', dexForms = false, dexPage = 0, dexOpen = null;
  // Its Pokémon, the regions' Shiny Pokédexes or its Mega Stones
  const DEX_VIEWS = ['mons', 'shiny', 'stones'];
  let dexView = oneOf(store.get('dexView', 'mons'), DEX_VIEWS, 'mons');
  function setDexView(v) {
    dexView = oneOf(v, DEX_VIEWS, 'mons'); store.set('dexView', dexView);
    dexOpen = stoneOpen = sdexOpen = null;
  }
  // The region whose Shiny Pokédex is listed (none chosen: the one nearest its next step), its page and row opened
  let sdexReg = String(store.get('sdexReg', '') || ''), sdexPage = 0, sdexOpen = null;
  // The Mega Stones keep their own scope, status, way, search, page and row opened, also only in this page
  let stoneScope = 'national', stoneFilter = 'all', stoneWay = 'all', stoneQuery = '', stonePage = 0, stoneOpen = null;
  // The stones listed: the normal ones or the shiny ones, each with its own count, status and button
  let stoneKind = oneOf(store.get('stoneKind', 'normal'), ['normal', 'shiny'], 'normal');
  // Queued Mega Stones are hunted by the queue in its order, as its Pokémon are; a chapter's Mega Raid is fought only by
  // a team its search gives at least raidMin percent of wins
  const clampPct = (v, d) => { const n = Math.round(+v); return Number.isFinite(n) ? Math.max(5, Math.min(95, n)) : d; };
  let raidMin = clampPct(store.get('raidMin', 30), 30);
  // Whether a best team worked out on request may hold Pokémon out on an expedition (btCompute)
  let btOut = store.get('btOut', false) === true;
  // Species whose wild shiny the landing steers to, and its switch
  let shinyPicks = new Set(idList(store.get('shinyPicks', [])));
  let shinyAuto = store.get('shinyAuto', false) === true;
  // Picks from what a shiny battle can be, one a battle, for the next few shinies: steering goes for a pick alone with
  // that shiny. id 0 is a pick you cancelled, which the automatic pick leaves alone; auto marks one it made; draws keeps
  // the draw berries a pick counts on (drawsOf drops any that is not one once the game's berry table is there, so a start
  // before the game's modules keeps them). hold marks a pick of yours that waits for its time (holdFor). One battle keeps
  // its first pick; the single pick v3.7 saved is read as a list of one. The list to pick from is for the shiny chosen
  // above it (shinyOptN), of one region's Shiny Pokédex or, with shRegion empty, of all.
  const keyLike = (k) => typeof k === 'string' && /^[\w-]{1,40}$/.test(k);
  function choiceOf(v) {
    if (!v || !Number.isInteger(v.n) || v.n < 0 || !Number.isInteger(v.id) || v.id < 0 || typeof v.who !== 'string') return null;
    const draws = v.id > 0 && Array.isArray(v.draws) ? [...new Set(v.draws.filter(keyLike))] : [];
    return { n: v.n, id: v.id, who: v.who, ...(v.auto === true && { auto: true }), ...(draws.length && { draws }), ...(v.hold === true && v.id > 0 && v.auto !== true && { hold: true }) };
  }
  let shinyChoices = [store.get('shinyChoice', null)].flat().map(choiceOf).filter((c, i, all) => c && all.findIndex((x) => x && x.n === c.n && x.who === c.who) === i);
  let shinyAutoPick = store.get('shinyAutoPick', false) === true, shinyOptN = null, shinyOptPage = 0, shRegion = String(store.get('shRegion', '') || '');
  // The switch that eats the berries a shiny needs (shinyFed), null until you set it; the shiny berry's pending click,
  // tries and state
  let berryAuto = [true, false].find((x) => x === store.get('berryAuto', null)) ?? null, berryQueued = null, berryRun = { n: -1, tries: 0 }, berryState = null;
  let catchQueued = null, catchRun = { n: -1, tries: 0 }, catchState = null;   // the capture berry steering eats
  let drawQueued = null, drawRun = { n: -1, key: null, tries: 0 }, drawState = null;   // the draw berries a pick needs
  // The switch that has the queue eat the rare-family berry its target is met most with (huntTick), its pending click,
  // tries and state; and the berries the settings keep going (renewTick), theirs
  let huntBerry = store.get('huntBerry', false) === true, huntQueued = null, huntRun = { sig: '', tries: 0 }, huntState = null;
  // The switch that has it eat a capture berry for a legend's Ball (legTick), its pending click, tries and state
  let legBerry = store.get('legBerry', false) === true, legQueued = null, legRun = { sig: '', tries: 0 }, legState = null;
  let renewKeys = new Set([].concat(store.get('renew', [])).filter(keyLike)), renewQueued = null, renewRun = { sig: '', tries: 0 }, renewState = null;
  // The hours each of those has left at the least (0: another only as it runs out)
  const clampHours = (v, d) => { const n = Math.round(+v); return Number.isFinite(n) ? Math.max(0, Math.min(24, n)) : d; };
  let renewMin = clampHours(store.get('renewMin', 0), 0);
  let casinoView = oneOf(store.get('casinoView', 'slots'), ['slots', 'pachi', 'push'], 'slots');
  // The coin pusher's automatic drops (off until you turn them on), the medals in each of their rounds (×N, cycled as on
  // the game's button), the coins they keep, and the prizes to win (the automatic drops stop once all are won;
  // cc-pushGoal held a single one before)
  const clampKeep = (v) => { const n = Math.floor(+v); return Number.isFinite(n) ? Math.max(0, Math.min(1e9, n)) : 0; };
  let pushAuto = store.get('pushAuto', false) === true, pushKeep = clampKeep(store.get('pushKeep', 0)), pushRound = store.get('pushQty', 10);
  let pushGoals = [...new Set([].concat(store.get('pushGoal', null) ?? []).filter((k) => typeof k === 'string' && k))];
  // Feeding the daycare a Belue Berry when the next egg needs one to be shiny, off until you turn it on
  let eggFeed = store.get('eggFeed', false) === true, eggFeedState = null, eggFeedRun = { k: null, tries: 0 }, eggFeedLaid = null;
  let shinyView = savedTab === 'eggs' ? 'eggs' : oneOf(store.get('shinyView', 'wild'), ['wild', 'eggs'], 'wild');
  // Up to v2.5.2 a roaming legendary had its own lock; normQueue turns a saved one into a queue entry
  let legacyRoamLock = store.get('roamLock', null);
  const T = () => TEXT[lang];
  const saveQueue = () => { cancelQueued(); emptyRuns = 0; queueEmpty = null; store.set('queue', queue); };

  // ---------- Game helpers ----------
  // The game's text in the game's language; tr gives it in the panel's when the two differ (panelText)
  const gameTr = (s) => { try { return NS._t ? NS._t(s) : s; } catch { return s; } };
  const tr = (s) => panelText(s) ?? gameTr(s);
  const CATCH_TYPES = new Set(['wild', 'static']);
  const ADV = () => NS?.Game?.S?.adv;
  const ownsGameLock = () => { try { return NS?.TabLock?.mine() === true; } catch { return false; } };
  const special = (adv) => !!(adv.event || adv.zone || adv.league || adv.tower);
  const onAdventure = () => NS.App?.current === 'adventure';
  const inDex = (id) => { try { return !!NS.Game.inDex(id); } catch { return false; } };
  // The game's Pokédex state of a species ('caught', 'lost', 'seen', 'unknown'): since v0.6.2 the best of its own and
  // its forms' but a Mega's
  const dexStateOf = (id) => { try { return NS.Game.dexState(id); } catch { return 'unknown'; } };
  // Whether a species was ever registered, itself or in a form but a Mega (Game.dexAny): how the game's sidebar counts
  // its Pokédex since v0.6.231
  const dexAnyOf = (id) => { try { return !!NS.Game.dexAny(id); } catch { return false; } };
  // The live Pokédex requires current ownership; regional capture records are historical and survive evolution.
  const regionOfCh = (ch) => { try { return NS.STORY.regionOf(ch)?.key || null; } catch { return null; } };
  const curRegion = () => regionOfCh(ADV().chapter);
  // Held where it can be used. Until a new region's league joins its PC to the one before (S.link), the game keeps the
  // Pokémon of the two sides apart, and its auto capture catches a species again on the side without one; so does the
  // queue. `where`: the region, or a function of the species giving it, read only during such an expedition. Without
  // one this is inDex. The sides are read again after 300 ms, as the game rereads its own collection.
  let sideHeld = { at: 0, sets: new Map() };
  function ownedIn(id, where = curRegion) {
    if (!inDex(id)) return false;
    try {
      const G = NS.Game;
      if (!G.S.link) return true;
      const reg = typeof where === 'function' ? where(id) : where, side = G.groupOf(reg);
      if (Math.abs(Date.now() - sideHeld.at) > 300) sideHeld = { at: Date.now(), sets: new Map() };
      let ids = sideHeld.sets.get(side);
      if (!ids) sideHeld.sets.set(side, (ids = new Set(G.collection(reg).map((m) => m.id))));
      return ids.has(id);
    } catch { return true; }
  }
  const regionName = (reg) => tr(NS.STORY.REGIONS?.find((r) => r.key === reg)?.name || reg || '');
  // A region you can enter from the game's map: its first chapter unlocked and the region opened
  const regionOpen = (reg) => { if (reg === curRegion()) return true; try { return !!NS.STORY.regionUnlocked(reg, ADV()); } catch { return false; } };
  function frontierChapter() {
    let ch = Math.min(ADV().unlocked | 0, NS.STORY.CHAPTERS.length - 1);
    while (ch > 0 && !regionOpen(regionOfCh(ch))) ch--;
    return ch;
  }
  const regCaught = (id, reg) => { try { return !!NS.Game.S.dex?.[id]?.regs?.[reg]; } catch { return false; } };
  const caughtHere = (id) => ownedIn(id);
  // Every Pokémon you have, each once, and where the game keeps it (at): at the Daycare, out in the Underground (a
  // friend's borrowed to go along is not yours), in a trade, or in the box (null; box false leaves those out)
  function heldMons(box = true) {
    const S = NS.Game.S, list = (x) => (Array.isArray(x) ? x : []), seen = new Map();
    const put = (m, at) => { if (m && typeof m === 'object' && !seen.has(m.uid ?? m)) seen.set(m.uid ?? m, { m, at }); };
    for (const x of list(S.pension?.mons)) put(x?.mon, 'daycare');
    for (const x of list(S.under?.slots)) for (const m of list(x?.mons)) if (!m?.lent) put(m, 'under');
    for (const m of [S.tradeOut?.mon, ...list(S.worldOuts).map((x) => x?.mon), S.tradeIn?.mon, ...list(S.mktOut).map((x) => x?.mon)]) put(m, 'trade');
    if (box) for (const m of list(S.mons)) put(m, null);
    return [...seen.values()];
  }
