  // ---------- Queue planning ----------
  // Queue entries are { id, reg }: the species and its hunting destination, not an ownership boundary. A Mega Stone a
  // wild Pokémon drops also names the stone (gem; see enqueueStone).
  function normQueue() {
    // A roaming lock saved by v2.5.0–2.5.2 becomes the first queue entry, hunted by the queue
    if (legacyRoamLock != null && ROAM()) {
      const id = +legacyRoamLock, reg = ROAM().GROUPS?.find((g) => g.ids?.includes(id))?.regions?.[0];
      legacyRoamLock = null;
      for (const k of ['roamLock', 'roamFrom', 'roamReturn']) store.del(k);
      if (reg) {
        queue = [{ id, reg }, ...queue.filter((e) => !(typeof e === 'object' && e.id === id && e.reg === reg))];
        qauto = true; auto = itemAuto = stepAuto = false;
        for (const k of ['qauto', 'auto', 'itemAuto', 'stepAuto']) store.set(k, k === 'qauto');
        saveQueue();
      }
    }
    if (!queue.some((e) => typeof e !== 'object')) return;
    const reg = curRegion();
    queue = queue.map((e) => (typeof e === 'object' ? e : { id: +e, reg }));
    saveQueue();
  }
  // Ordinary species follow the live game Pokédex, not historical capture stamps, on the side of the entry's region
  // during an expedition (ownedIn), or on either side for an entry of one held on neither (anyEntry). One held while
  // queued stays done (got, set by the catch watcher): the game's level-ups evolve a catch into another species, which
  // would send the queue for another, and another. One lost before it was queued is hunted.
  // A roamer can only be caught once; never try to recatch one that was released. A Mega Stone is done once found, the
  // shiny one as the shiny; a ✦ or capture step once the game holds it caught (cxStage 3), which at Arceus is for that
  // time only, so its entry stays done as well (got).
  const isDone = (e) => (e.gem ? gemFound(e.gem, !!e.shiny) : e.cx ? !!e.got || cxCaught(e.id, !!e.cap) : isRoamer(e.id) ? roamInfo(e.id).caught : !!e.got || (anyEntry(e) ? inDex(e.id) : ownedIn(e.id, e.reg)));
  // During an expedition (S.link), an entry for a species held on neither side is for one from either (any): hunted on
  // both, and done once one is held anywhere, so a catch on the other side does not send the queue for another. Set on
  // adding; an entry saved without it takes it while its species is held nowhere, stored as is (saveQueue would restart
  // a run). Without an expedition there is one side and nothing to set.
  function anyEntry(e) {
    if (!e.any && NS.Game.S?.link && !inDex(e.id)) { e.any = true; store.set('queue', queue); }
    return !!e.any;
  }
  // An entry for a species listed (one done stays, hidden from the queue card), or one still to catch; a ✦ step's entry
  // is neither (cxQueued)
  const listed = (id) => queue.some((e) => e.id === id && !e.gem && !e.cx);
  const inQueue = (id) => queue.some((e) => e.id === id && !e.gem && !e.cx && !isDone(e));
  const stoneQueued = (gem, shiny) => queue.some((e) => e.gem === gem && !!e.shiny === shiny);
  // The stone a queued Mega id stands for
  const queueGem = (id) => queue.find((e) => e.id === id && e.gem)?.gem || null;
  // The region an entry is filed under, whose side it is caught for (ownedIn) unless held on neither (anyEntry): the
  // current region when it has a source, else the open region where it comes most often. It is hunted in every open
  // region on that side (huntSpots).
  // A roamer and a legend zone's Pokémon always belong to their own region.
  function queueReg(id) {
    if (isRoamer(id)) return roamInfo(id).regions[0] || curRegion();
    const zone = zoneFor(id);
    if (zone?.region) return zone.region;
    const here = curRegion();
    let best = null;
    try {
      if (spotIndex(here).has(id)) return here;
      for (const { key } of NS.STORY.REGIONS || []) {
        if (!key || key === here || !regionOpen(key)) continue;
        const spots = spotIndex(key).get(id);
        if (!spots?.length) continue;
        const rate = Math.max(...spots.map(spotRate));
        if (!best || rate > best.rate) best = { key, rate };
      }
    } catch {}
    return best?.key || here;
  }
  // The open regions on a region's side, that region first. The sides are the game's (groupOf): all regions are one,
  // except that until a new region's league joins its PC to the one before (S.link), that region is kept apart from the
  // rest; both sides with any.
  function sideRegions(reg, any = false) {
    const side = (k) => { try { return NS.Game.groupOf(k); } catch { return null; } }, mine = side(reg);
    return [reg, ...(NS.STORY.REGIONS || []).map((r) => r?.key).filter((k) => k && k !== reg && regionOpen(k) && (any || side(k) === mine))];
  }
  // Where a species is hunted for an entry of a region: in every open region on its side, so the queue goes wherever it
  // comes most often (pickSpot). One held on neither side (any) is hunted on both, as one from either will do.
  function huntSpots(id, reg, any = !inDex(id)) {
    return sideRegions(reg, any).flatMap((k) => spotIndex(k).get(id) || []);
  }
  // Adding takes the form the queue hunts (queueId) and puts it where sorting by place would, the rest left in your
  // order (placeNew). A form no wild battle gives (noHunt) is left out, never swapped for a lower form, which evolves
  // into the local form instead; so is one a lower form you hold evolves into, never met itself (evolveHeld), and one
  // held already, which would be done as it is added. One done while queued and lost since (evolved, released), hidden
  // from the queue card, makes way for the new entry.
  function enqueue(ids) {
    if (!NS || !ADV()) return 0;
    const fresh = [];
    for (const want of ids) {
      if (!Number.isInteger(want) || want <= 0 || noHunt(want) || evolveHeld(want)) continue;
      const id = queueId(want);
      if (inQueue(id)) continue;
      const e = { id, reg: queueReg(id) };
      if (isDone(e)) continue;
      queue = queue.filter((x) => x.id !== id || x.gem || x.cx);
      queue.push(e); anyEntry(e); fresh.push(e);
    }
    if (fresh.length) placeNew(fresh);
    return fresh.length;
  }
  // A missing form you can get by evolving a lower form that has a source: hunt that lower form and evolve it yourself.
  // Fewest item steps first, then the lowest stage. A level-up chain always qualifies; a chain that needs an item only
  // when the form has no source of its own, so a catchable form is never swapped for a shop purchase.
  // Family links without a level or item (Porygon2, Porygon-Z) are not evolutions in this game.
  const evoLink = (id) => { const l = NS.Game.PREVO?.[id]; return l && Number.isInteger(l.from) && (l.level || l.item) ? l : null; };
  // The lowest form of a species' line, which every stage of it shares, and how many evolutions a species is from it
  const lineBase = (id) => { let b = id; for (let l = evoLink(b), k = 0; l && k < 4; l = evoLink(l.from), k++) b = l.from; return b; };
  const lineDepth = (id) => { let k = 0; for (let l = evoLink(id); l && k < 4; l = evoLink(l.from)) k++; return k; };
  const hasSource = (id) => { const reg = queueReg(id); return regionOpen(reg) && huntSpots(id, reg).length > 0; };
  function evolvePlan(id, direct) {
    const steps = [];
    let best = null, items = 0;
    for (let link = evoLink(id), n = 0; link && n < 4; link = evoLink(link.from), n++) {
      steps.unshift(link);
      if (link.item) items++;
      if (hasSource(link.from) && (!best || items <= best.items)) best = { from: link.from, items, steps: [...steps] };
    }
    return best && !(best.items && direct) ? best : null;
  }
  // An evolution can also wait for the time of day, one of the weathers in its list (Goodra), or for you to hold your
  // device upside down (Malamar, CONFIG.FLIP_EVOLUTIONS)
  const evolveHow = (steps) => steps.map((s) => {
    const time = NS.CONFIG?.TIME_EVOLUTIONS?.[s.to], skies = Array.isArray(s.weather) ? s.weather : [];
    return (s.item ? itemName(s.item) : `Lv ${s.level}`) + (time ? ' ' + cond(time).name : '') +
      (skies.length ? ' ' + skies.map((w) => cond(w).name).join('/') : '') +
      (NS.CONFIG?.FLIP_EVOLUTIONS?.[s.to] ? ' · ' + T().howFlip : '') + (s.party ? ' + ' + rawName(s.party) : '');
  }).join(' → ');
  // The nearest lower form held now on the side of a region, which can evolve before the queue brings another
  function ownedLower(id, reg) {
    for (let link = evoLink(id), n = 0; link && n < 4; link = evoLink(link.from), n++) if (ownedIn(link.from, reg)) return link.from;
    return null;
  }
  // The form the queue hunts for a species: the lower form the same rule reaches it from while you hold none of its
  // lower forms, else the species itself (held where the queue hunts it, a roamer, or one a form you hold evolves into)
  const queueId = (id) => (isRoamer(id) || ownedIn(id, queueReg) || ownedLower(id, queueReg(id)) != null ? id : evolvePlan(id, hasSource(id))?.from ?? id);
  // A species a lower form you hold evolves into, with no wild source of its own: there is nothing to catch for it, so
  // nothing to queue (evolve that one)
  const evolveHeld = (id) => !isRoamer(id) && !zoneFor(id) && !ownedIn(id, queueReg) && !hasSource(id) && ownedLower(id, queueReg(id)) != null;
