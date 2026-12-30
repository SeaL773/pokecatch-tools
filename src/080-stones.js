  // ---------- Mega Stones dropped by wild Pokémon ----------
  // Once the Kalos League is won, a wild battle of a chapter run (no roamer, event, zone or tower) won against a Pokémon
  // of a family in Mega.DROPS at one of its places (at: "region:Place", a place in any region, or "region:*"; none:
  // anywhere) while its condition holds there (when: a day phase, morning counting as day, a weather or a season, as the
  // game reads the battle's node, none indoors but for an inside drop, whose day phase counts there as well: Houndoominite
  // since build 3590dc75ba) rolls for its stones not yet found both ways: once, or since v0.6.33 once
  // for each foe of a horde, up to the roll that gives a stone. Each roll takes the next number of the drop's count
  // (S.mega.n[tag]): fixedRoll('gem:'+tag, n) under its chance makes a stone fall, fixedRoll(…, n, 1) picks it from
  // those left, and fixedRoll(…, n, 2) under Mega.SHINY_FIRST makes it the shiny one when neither is found (else the
  // one missing). The chance is the drop's rate, which since v0.6.252 goes up by
  // DROP_PITY.STEP for each roll from the DROP_PITY.FROM[rate]-th (else the 1.5 / rate-th, rounded) in a row that
  // dropped nothing (Mega's own constants, not exported), up to 1: the save keeps that run (S.mega.nd[tag], back to 0 at
  // a stone); with none yet the game starts it at the drop's count while none of its stones is found either way, else
  // at 0. So the rolls still to go are known, and the wins on average (which battle is a horde is drawn as it starts).
  // The queue hunts such a stone as { id: its Mega, reg, gem }: in the chapter whose runs roll for it most per battle
  // where and when it drops, moving on as the condition comes and goes. Read only: Mega.drop rolls and counts and
  // Mega.dropChance sets the run up, so neither is called.
  const DROP_SCAN = 20000;
  // A chance that goes up after a run without success, as the game has it since v0.6.252 (wild drops, item spots, Mega
  // Raids, Supreme geodes): rate, and step more for each try from the from-th in a row (dry: the tries before this one
  // that failed), up to 1
  const pityChance = (rate, dry, from, step) => Math.min(1, rate + Math.max(0, dry + 2 - from) * step);
  const DROP_PITY = { STEP: 0.005, FROM: { 0.01: 100, 0.015: 75, 0.03: 50 } };
  const dropFrom = (rate) => DROP_PITY.FROM[rate] ?? Math.round(1.5 / rate);
  const dropOf = (gem) => { if (!gem) return null; try { return (NS.Mega?.DROPS || []).find((d) => [].concat(d.gem).includes(gem) && Array.isArray(d.fam)) || null; } catch { return null; } };
  const gemFound = (gem, shiny = false) => { try { return gemSum((shiny ? NS.Game.S.mega?.s : NS.Game.S.mega?.g)?.[gem]) > 0; } catch { return false; } };
  const dropsOn = () => { try { return (NS.Mega?.open ? !!NS.Mega.open() : true) && !!NS.Game.regionDone?.('kalos'); } catch { return false; } };
  const dropAt = (d, name, reg) => !d.at || d.at.some((a) => a === name || a === `${reg}:${name}` || a === `${reg}:*`);
  // Hordes, as the game draws them once their region is open (CONFIG.HORDE): the chance that a wild battle with a species
  // is one (never with the last form of an evolution line, always with those it only meets so), and the rolls for a
  // stone such a battle brings on average
  let lastForms = null;
  const hordeSize = () => Math.max(1, +NS.CONFIG?.HORDE?.SIZE || 1);
  function hordeChance(id, reg) {
    const H = NS.CONFIG?.HORDE;
    try {
      if (!H || !NS.STORY.regionUnlocked(H.REGION, ADV())) return 0;
      if (H.ONLY?.includes(id)) return 1;
      lastForms ||= new Set(Object.values(NS.EVOLUTIONS || {}).flat().map((e) => +e.to).filter((x) => !NS.EVOLUTIONS[x]));
      return lastForms.has(NS.FORMS?.baseOf?.(id) ?? id) ? 0 : Math.min(1, (+H.CHANCE || 0) * berryMult('horde', reg));
    } catch { return 0; }
  }
  const dropTries = (id, reg) => 1 + hordeChance(id, reg) * (hordeSize() - 1);
  // The chance that a whole horde beaten gives a stone at a drop's plain rate; null while the game has no hordes
  const hordeOdds = (rate) => (hordeSize() > 1 ? 1 - (1 - rate) ** hordeSize() : null);
  const indoorStep = (step, ch) => { try { return !!NS.DAYTIME.indoorNode({ ...step, ch, indoor: stepIndoor(step, ch) }); } catch { return false; } };
  // Whether a drop can fall at a route step at all: one of its places, outdoors for a condition that only holds there
  const dropStep = (d, step, ch, reg) => dropAt(d, step.name, reg) && (!d.when || !!d.inside || !indoorStep(step, ch));
  // A battle of a built run where the drop can fall now: a wild node at one of its places, its condition among the node's
  // as the game reads them (an inside one: or the day phase itself, where it is not day), and its family among the
  // node's Pokémon
  const dropMet = (d, node) => {
    if (!d.when) return true;
    try { const on = previewConditions(node); return on.has(d.when) || (!!d.inside && !on.has('day') && NS.DAYTIME.phase().key === d.when); } catch { return false; }
  };
  const dropHere = (d, node, reg, pool) => node?.type === 'wild' && dropAt(d, node.name, reg) && dropMet(d, node) && pool.some((e) => e.on && d.fam.includes(e.id));
  // Where a stone would drop in one region, a spot for each chapter reached with route steps at the drop's places whose
  // wild Pokémon hold its family (their names: at). On while the family is met there now under the drop's condition:
  // the family's battles a run meets there (exp), the rolls they bring, hordes counted (rolls), and the battles played by
  // the last such step (upto). Off, for the forecast, each step's needs and the condition (need: all of them) and the
  // family's own conditions (any: one of them), and the conditions not met now (when). Worked out again when the minute,
  // the day phase or the chapter changes. The queue farms them (stoneSpots) only once stones drop at all.
  let dropCache = { stamp: '', map: new Map() };
  // Where the queue farms a stone for its entry: in every open region on the side of the one it is filed under, as a
  // species is hunted (huntSpots), so it goes wherever the family comes most often where it drops (pickSpot); a spot's
  // stone at its spot (spotPlaces)
  const stoneSpots = (gem, reg) => (dropsOn() ? sideRegions(reg).flatMap((k) => [...dropPlaces(gem, k), ...spotPlaces(gem, k)]) : []);
  function dropPlaces(gem, reg) {
    const d = dropOf(gem), adv = ADV();
    if (!d) return [];
    let phase = '';
    try { phase = NS.DAYTIME.phase().key; } catch {}
    // A berry starting or ending changes the draw at once, as in sourceIndex
    const boost = (rareBerry(reg)?.key || '') + ':' + berryMult('dex', reg) + ':' + berryMult('horde', reg);
    const stamp = [adv.unlocked | 0, adv.chapter, phase, Math.floor(Date.now() / 60000)].join('|'), key = gem + '|' + reg + '|' + boost;
    if (dropCache.stamp !== stamp) dropCache = { stamp, map: new Map() };
    if (dropCache.map.has(key)) return dropCache.map.get(key);
    const CH = NS.STORY.CHAPTERS, out = [];
    for (let ch = 0; ch <= (adv.unlocked | 0) && ch < CH.length; ch++) {
      if (!CH[ch] || CH[ch].league || regionOfCh(ch) !== reg) continue;
      const steps = (CH[ch].steps || []).filter((s) => s.kind === 'route'), { by } = battlesBy(ch);
      let r = null;
      steps.forEach((step, i) => {
        if (step.wild === 0 || !dropStep(d, step, ch, reg)) return;
        const fam = stepPool(ch, steps, i).filter((e) => d.fam.includes(e.id));
        const live = fam.filter((e) => e.on || Array.isArray(e.any));
        if (!live.length) return;
        r ||= { ch, on: false, exp: 0, rolls: 0, upto: 0, offExp: 0, offRolls: 0, offUpto: 0, when: new Set(), occ: [], at: [] };
        if (!r.at.includes(step.name)) r.at.push(step.name);
        const wild = +step.wild || 0, share = fam.reduce((s, e) => s + (e.on ? +e.pct || 0 : 0), 0), wx = weatherAt(step, ch);
        if (share > 0 && (!d.when || condAt(d.when, null, wx))) {
          r.on = true; r.exp += wild * share; r.upto = Math.max(r.upto, by.get(step) || 0);
          r.rolls += wild * fam.reduce((s, e) => s + (e.on ? (+e.pct || 0) * dropTries(e.id, reg) : 0), 0);
          return;
        }
        const need = [...new Set([...stepNeeds(step), ...(d.when ? [d.when] : [])])];
        // The rare-family berry ruling the family out (held) keeps it off until the berry ends; the rest's conditions count
        const held = live.filter((e) => e.held), rest = live.filter((e) => !e.held);
        const any = rest.some((e) => !e.any?.length) ? [] : [...new Set(rest.flatMap((e) => e.any))];
        for (const k of [...need.filter((k) => !condAt(k, null, wx)), ...(any.some((k) => condAt(k, null, wx)) ? [] : any)]) r.when.add(k);
        r.occ.push({ step, need, any, ...(held.length && !rest.length && { until: held[0].until }) });
        if (held.length) r.held = held[0].held;
        r.offExp += wild * fam.reduce((s, e) => s + (+(e.plain ?? e.pct) || 0), 0);
        r.offRolls += wild * fam.reduce((s, e) => s + (+(e.plain ?? e.pct) || 0) * dropTries(e.id, reg), 0);
        r.offUpto = Math.max(r.offUpto, (by.get(step) || 0) + (stepWhen(step).length ? wild + (+step.trainers || 0) : 0));
      });
      if (r) out.push(r);
    }
    dropCache.map.set(key, out);
    return out;
  }
  // The rolls still to go where and when it drops before the stone (of the kind asked) falls, as the game's rolls fall,
  // in runs that each end at a stone, the last at this one; the stones the drop can give change as it gives them. null
  // when it cannot be told.
  const leftCache = new Map();
  function dropRuns(gem, want = false) {
    const d = dropOf(gem), G = NS.Game;
    if (!d || gemFound(gem, want) || typeof G.fixedRoll !== 'function') return null;
    const tag = d.tag || d.gem, rate = +d.rate || 0, gems = [].concat(d.gem), first = NS.Mega?.SHINY_FIRST ?? 0.1;
    const n0 = Math.max(0, Math.floor(+G.S.mega?.n?.[tag] || 0)), got = gems.map((k) => [gemFound(k), gemFound(k, true)]), nd = G.S.mega?.nd;
    let dry = nd && typeof nd === 'object' && Object.prototype.hasOwnProperty.call(nd, tag) ? +nd[tag] || 0 : got.flat().some(Boolean) ? 0 : n0;
    const key = [gem, want, n0, dry, got.flat().map(Number).join('')].join('|'), from = dropFrom(rate);
    if (leftCache.has(key)) return leftCache.get(key);
    const runs = [];
    let out = null, last = n0 - 1;
    try {
      for (let n = n0; n < n0 + DROP_SCAN && rate > 0; n++) {
        const left = gems.filter((_, i) => !(got[i][0] && got[i][1]));
        if (!left.length) break;
        if (G.fixedRoll('gem:' + tag, n) >= pityChance(rate, dry, from, DROP_PITY.STEP)) { dry++; continue; }
        dry = 0; runs.push(n - last); last = n;
        const k = left[Math.min(left.length - 1, Math.floor(G.fixedRoll('gem:' + tag, n, 1) * left.length))], f = got[gems.indexOf(k)];
        const shiny = f[0] ? true : f[1] ? false : G.fixedRoll('gem:' + tag, n, 2) < first;
        f[shiny ? 1 : 0] = true;
        if (k === gem && shiny === want) { out = runs; break; }
      }
    } catch {}
    if (leftCache.size > 50) leftCache.clear();
    leftCache.set(key, out);
    return out;
  }
  // How often the family's battles are hordes at the open place that meets it most
  function dropHordes(gem) {
    const size = hordeSize();
    if (size < 2) return 0;
    const spots = (NS.STORY.REGIONS || []).flatMap(({ key }) => (key && regionOpen(key) ? dropPlaces(gem, key) : []));
    const top = spots.reduce((a, s) => (!a || shownRate(s) > shownRate(a) ? s : a), null);
    const tries = top?.on ? top.rolls / top.exp : top?.offExp > 0 ? top.offRolls / top.offExp : dropTries(dropOf(gem).fam[0], curRegion());
    return (tries - 1) / (size - 1);
  }
  // The wins those rolls take: { n, about }, on average (about) where a horde can bring several, the rolls left of a
  // horde being lost once one gives a stone. null when it cannot be told.
  function dropWins(gem, want = false) {
    const runs = dropRuns(gem, want);
    if (!runs) return null;
    const left = runs.reduce((s, n) => s + n, 0), p = dropHordes(gem), size = hordeSize();
    if (!(p > 0) || left === runs.length) return { n: left, about: false };
    const w = [0];
    for (let i = 1, top = Math.max(...runs); i <= top; i++) w.push(1 + (1 - p) * w[i - 1] + p * w[Math.max(0, i - size)]);
    return { n: Math.max(1, Math.round(runs.reduce((s, n) => s + w[n], 0))), about: true };
  }

  // ---------- Mega Stones found at an item spot (Mega.SPOTS) ----------
  // Once the Kalos League is won, a run built in a chapter with the route step a spot names (at: "region:Place") tries
  // for its stone, once per run, while the team holds the Pokémon it lists (as base forms), its condition (when) holds
  // on that step, none of it waits there and it is not found both ways, and SPOT_GAP battles have started since the
  // last try (S.mega.qb, the battle count then). Each try takes the next number of the stone's count (S.mega.q):
  // fixedRoll('spot:'+gem, n, 0) under the spot's chance finds it, the shiny one when the normal one is found, the
  // normal one when the shiny one is, else when fixedRoll(…, n, 1) is under SHINY_FIRST. The chance is SPOT_RATE, which
  // goes up by SPOT_PITY.STEP for each try from the SPOT_PITY.FROM-th in a row that found nothing (pityChance, as
  // v0.6.252 has it; Mega's own constant, not exported), up to 1: the save keeps that run (S.mega.qd, back to 0 at a
  // find); with none yet the game starts it at the stone's count while neither kind is found, else at 0. Found, it waits
  // on that step (S.mega.wait) as an item of every run until picked up. So the tries still to go are known. Read only:
  // Mega.spot counts, Mega.spotChance sets the run up, and Game.teamMons trims the road team, so none is called.
  const SPOT_PITY = { FROM: 35, STEP: 0.005 };
  const BATTLE_NODES = new Set(['wild', 'trainer', 'gym', 'static']);
  const spotOf = (gem) => { try { return (NS.Mega?.SPOTS || []).find((p) => p?.gem === gem && typeof p.at === 'string' && p.at.includes(':')) || null; } catch { return null; } };
  const spotRegion = (p) => p.at.slice(0, p.at.indexOf(':')), spotStep = (p) => p.at.slice(p.at.indexOf(':') + 1);
  // The kind of the stone waiting at its spot (true: shiny), as Mega.waitingAt files it; undefined while none waits
  function spotWaiting(gem) {
    const m = NS.Game.S?.mega, wait = m?.wait && typeof m.wait === 'object' && !Array.isArray(m.wait) ? m.wait : {};
    if (Object.prototype.hasOwnProperty.call(wait, gem)) return !!wait[gem];
    return m?.spot?.key === gem ? !!m.spot.shiny : undefined;
  }
  // Battles still to start before a run built tries again; 0 when the next one does
  function spotGap(gem) {
    const S = NS.Game.S || {}, b = Math.max(0, Math.floor(+S.stats?.battles || 0)), qb = +S.mega?.qb?.[gem];
    return Number.isFinite(qb) && b >= qb ? Math.max(0, (+NS.Mega?.SPOT_GAP || 0) - (b - qb)) : 0;
  }
  // Between two tries a spot's stone rests, letting the queue's other targets on its side go first (queuePlan,
  // stoneDue): until the battles between tries have started (spotGap), and then, away from a chapter of its spot, until
  // the run the queue plays is through with its targets (freeSpots), so that run is not cut short. spotFreed holds,
  // for each stone let go, its last try then (S.mega.qb), kept for this page.
  const spotFreed = new Map();
  const spotIn = (p, ch) => Number.isInteger(ch) && !NS.STORY.CHAPTERS[ch]?.league && regionOfCh(ch) === spotRegion(p)
    && (NS.STORY.CHAPTERS[ch]?.steps || []).some((s) => s.kind === 'route' && s.name === spotStep(p));
  function spotRests(gem) {
    const p = spotOf(gem);
    if (!p || spotWaiting(gem) !== undefined) return false;
    if (spotGap(gem) > 0) return true;
    const qb = NS.Game.S?.mega?.qb?.[gem];
    return qb != null && spotFreed.get(gem) !== qb && !spotIn(p, ADV()?.chapter);
  }
  // At the end of a run the queue played: each queued spot's stone that rested only for that run can try again
  function freeSpots() {
    let freed = false;
    for (const e of pendingQueue()) {
      if (!e.gem || spotGap(e.gem) > 0 || !spotRests(e.gem)) continue;
      spotFreed.set(e.gem, NS.Game.S.mega.qb[e.gem]);
      freed = true;
    }
    return freed;
  }
  // Whether two chapters are on one side of the game's PCs (sideRegions)
  const sameSide = (a, b) => { try { return NS.Game.groupOf(regionOfCh(a)) === NS.Game.groupOf(regionOfCh(b)); } catch { return true; } };
  // Whether the team a run is built with holds every Pokémon the spot lists
  function spotTeamOk(p) {
    const base = (id) => { try { return NS.FORMS?.baseOf?.(id) ?? id; } catch { return id; } };
    const have = new Set(teamIdsNow().map(base));
    return (p.team || []).every((id) => have.has(id));
  }
  // The tries still to go before the stone of that kind is found, as the game's rolls fall: 0 while it waits at its
  // spot, one of the other kind waiting counting as found. null when that kind is found or it cannot be told.
  const spotLeftCache = new Map();
  function spotLeft(gem, want = false) {
    const p = spotOf(gem), G = NS.Game, rate = +NS.Mega?.SPOT_RATE || 0, first = NS.Mega?.SHINY_FIRST ?? 0.1;
    if (!p || gemFound(gem, want) || typeof G.fixedRoll !== 'function') return null;
    const waits = spotWaiting(gem);
    if (waits === want) return 0;
    const got = [gemFound(gem) || waits === false, gemFound(gem, true) || waits === true], qd = G.S.mega?.qd;
    const n0 = Math.max(0, Math.floor(+G.S.mega?.q?.[gem] || 0));
    let dry = qd && typeof qd === 'object' && Object.prototype.hasOwnProperty.call(qd, gem) ? +qd[gem] || 0 : got[0] || got[1] ? 0 : n0;
    const key = [gem, want, n0, dry, got.map(Number).join('')].join('|');
    if (spotLeftCache.has(key)) return spotLeftCache.get(key);
    let out = null;
    try {
      for (let n = n0; n < n0 + DROP_SCAN; n++) {
        if (G.fixedRoll('spot:' + gem, n, 0) >= pityChance(rate, dry, SPOT_PITY.FROM, SPOT_PITY.STEP)) { dry++; continue; }
        dry = 0;
        const shiny = got[0] ? true : got[1] ? false : G.fixedRoll('spot:' + gem, n, 1) < first;
        if (shiny === want) { out = n - n0 + 1; break; }
        got[shiny ? 1 : 0] = true;
      }
    } catch {}
    if (spotLeftCache.size > 50) spotLeftCache.clear();
    spotLeftCache.set(key, out);
    return out;
  }
  // Where the queue farms a spot's stone in one region: each chapter reached with its route step. On while a run built
  // there now tries for it (the team holds what it lists, its condition holds on the step) or picks it up (one waits,
  // whatever the team and the condition); a run counts as one try (exp) for the SPOT_GAP battles between tries, or for
  // the battles to the step while one waits (upto). Off, for the forecast, the step's needs and the condition (need)
  // and those not met now (when). None while the team lacks what it lists, which no clock changes, unless asked for
  // whatever the team (anyTeam: the queue's row says what else it waits for).
  function spotPlaces(gem, reg, anyTeam = false) {
    const p = spotOf(gem), adv = ADV();
    if (!p || spotRegion(p) !== reg) return [];
    const waits = spotWaiting(gem) !== undefined;
    if (!waits && !anyTeam && !spotTeamOk(p)) return [];
    const CH = NS.STORY.CHAPTERS, name = spotStep(p), when = waits ? null : p.when || null, gap = +NS.Mega?.SPOT_GAP || 0, out = [];
    for (let ch = 0; ch <= (adv.unlocked | 0) && ch < CH.length; ch++) {
      if (!CH[ch] || CH[ch].league || regionOfCh(ch) !== reg) continue;
      const step = (CH[ch].steps || []).find((s) => s.kind === 'route' && s.name === name);
      if (!step || (when && indoorStep(step, ch))) continue;
      const wx = weatherAt(step, ch), upto = waits ? battlesBy(ch).by.get(step) || 0 : gap;
      const need = [...new Set([...stepNeeds(step), ...(when ? [when] : [])])], off = need.filter((k) => !condAt(k, null, wx)), on = !off.length;
      out.push({ ch, on, exp: on ? 1 : 0, upto: on ? upto : 0, offExp: 1, offUpto: upto, when: new Set(off), occ: on ? [] : [{ step, need, any: [] }], at: [name] });
    }
    return out;
  }

  // The region a stone is filed under, as a species is (queueReg): a spot's stone, its spot's while open; else of the
  // open regions whose runs meet its family where it drops, the current one, else the one that meets it most per
  // battle; null while none does, as for a species with no source in an open region. It is farmed in every open
  // region on that side (stoneSpots). Before the Kalos League the stone can be queued already, and waits for it.
  function stoneReg(gem) {
    const p = spotOf(gem);
    if (p) return regionOpen(spotRegion(p)) ? spotRegion(p) : null;
    const here = curRegion();
    let best = null;
    for (const { key } of NS.STORY.REGIONS || []) {
      if (!key || !regionOpen(key)) continue;
      const spots = dropPlaces(gem, key);
      if (!spots.length) continue;
      const rate = key === here ? Infinity : Math.max(...spots.map(shownRate));
      if (!best || rate > best.rate) best = { key, rate };
    }
    return best?.key ?? null;
  }
  // Whether the queue can go for that kind of a stone: not found, and dropped in an open region or given by its
  // chapter's Mega Raid
  const stoneCan = (gem, shiny) => !gemFound(gem, shiny) && (stoneReg(gem) != null || raidGives(gem, shiny));
  // Queued under its Mega's id while not found, the shiny one apart: in the region where it drops, else in its Mega
  // Raid's
  function enqueueStone(gem, shiny = false) {
    if (!NS || !ADV()) return false;
    const mega = (NS.MEGA_GEMS || []).find((g) => g.key === gem)?.mega;
    if (!Number.isInteger(mega) || gemFound(gem, shiny) || stoneQueued(gem, shiny)) return false;
    const reg = stoneReg(gem) ?? (raidGives(gem, shiny) ? raidOf(gem).reg : null);
    if (!reg) return false;
    const e = { id: mega, reg, gem, ...(shiny && { shiny: true }) };
    queue.push(e);
    placeNew([e]);
    return true;
  }
  // A stone's queue button, as the one queue button does: takes its queued entry out again, else adds it
  function toggleStone(gem, shiny) {
    if (!stoneQueued(gem, shiny)) return enqueueStone(gem, shiny);
    queue = queue.filter((e) => e.gem !== gem || !!e.shiny !== shiny);
    saveQueue();
    spotCache.stamp = '';
    return true;
  }
  // A found stone of a kind still in the bag (S.mega g/s [in the bag, used]) and who takes it, by the game's own checks
  // (Mega.why, read here from the save: Mega's getters write it): its base species of its colour, ranked or not since
  // v0.6.2, not at the Daycare, out in the Underground or in a trade (a world trade's too, since v0.6.24), and during
  // an expedition (S.link) from the stone's
  // side; none once that Mega of that colour is held there. The highest level that can ('ok'); else one that can once
  // back ('away'); else the one to catch ('need'): for a normal stone the queue's entry for it (dexSource, none while the
  // species is held where the queue hunts), for a shiny one the shiny target steering can go for (shinyForm).
  function stoneUse(gem, shiny) {
    const G = NS.Game, S = G.S, def = (NS.MEGA_GEMS || []).find((g) => g?.key === gem);
    if (!def || !Number.isInteger(def.mega) || !gemReady((shiny ? S.mega?.s : S.mega?.g)?.[gem])) return null;
    let base = def.mega;
    try { base = NS.FORMS?.baseOf?.(def.mega) ?? def.mega; } catch {}
    const side = (reg) => { if (!S.link) return true; try { return G.groupOf(reg) === G.sideOf(def.region || 'kalos'); } catch { return true; } };
    const mine = heldMons().filter(({ m }) => !m.shiny === !shiny && side(m.reg));
    if (mine.some(({ m }) => m.id === def.mega)) return { k: 'held', mega: def.mega };
    const fit = mine.filter(({ m }) => m.id === base).sort((a, b) => (+b.m.level || 0) - (+a.m.level || 0));
    const ok = fit.find((e) => !e.at);
    if (ok) return { k: 'ok', mon: ok.m };
    if (fit.length) return { k: 'away', mon: fit[0].m, where: fit[0].at };
    if (shiny) {
      const form = shinyForm(base);
      return { k: 'need', base, pick: form ? form.id : null, picked: !!form && shinyPicks.has(form.id) };
    }
    const src = dexSource(base, ownedIn(base, queueReg));
    return { k: 'need', base, add: src.add, queued: src.queued };
  }

  // ---------- Mega Raids of the chapters (game v0.6.1) ----------
  // Once Mega Evolution is open and the Kalos League won (dropsOn), each raid of MegaChapters.RAIDS comes up on its
  // chapter's step for one weather slot (an hour) now and then, once that chapter is reached: the game counts the slots
  // back from one, up to 16, where WEATHER.chance('mraid:'+key, slot) falls under MEGA_CHAPTER.EVENT, and the raid is up
  // when that count is odd; since v0.6.332 (build e2057e16bb) one bound to rain or snow is up as well in each slot its
  // step draws that weather for (WEATHER.roll). Since v0.6.33 it stays for the next slot too when a roaming berry worked
  // at any moment of that one (raidBoosted). Slots in a row are one raid since v0.6.332, which the game knows by the
  // first of them, 12 back at most (here's ep). One bound to a weather (when) is up only in it: the slot puts that
  // weather on the step, unless the chapter's own weather or a roamer's holds the step then, as the game's forecast
  // (WEATHER.hours) shows.
  // The raid that only gives its shiny stone (shiny) is gone once that stone is found. Each fight, won or lost (a loss
  // since v0.6.30), moves the raid's count (S.mega.r[key]) on, and the count fixes the fight: fixedRoll('mraid:'+key,
  // count, 0) under MEGA_CHAPTER.SHINY makes the boss shiny (that raid's always is, and since v0.6.24 every raid's once
  // its normal stone is found), and fixedRoll(…, count, 1) under the stone's chance drops the stone of the boss's kind
  // when it is won, unless that one is found already. The chance (MegaChapters.gemChance) is the raid's own rate when it
  // has one; else MEGA_CHAPTER.GEM, which goes up by PITY.STEP for each win from the PITY.FROM-th in a row without the
  // normal stone (SHINY_STEP from the SHINY_FROM-th for a shiny boss and its stone; pityChance, as v0.6.252 has it), up
  // to 1. The save keeps those runs of wins (S.mega.dry[key] {n, s}, counted while that stone is not found, back to 0 as
  // it drops); with none yet the game starts them from the raid's count (all of it, its SHINY share for the shiny one).
  // So which fight from now drops either stone, if won, is known. Read only: the module's getters set up the save's Mega
  // records, so they are not called on the save (btFights asks them on a copy).
  const RAID_SCAN = 20000;
  const MC = () => { try { return NS.MegaChapters || null; } catch { return null; } };
  const raidOf = (gem) => { try { return (MC()?.RAIDS || []).find((r) => r.key === gem) || null; } catch { return null; } };
  const raidCount = (gem) => { try { return Math.max(0, Math.floor(+NS.Game.S.mega?.r?.[gem] || 0)); } catch { return 0; } };
  // Whether the raid gives that kind of its stone: the shiny raid only the shiny one; and the kinds it has still to give
  const raidGives = (gem, shiny) => { const r = raidOf(gem); return !!r && (shiny || !r.shiny); };
  const raidStones = (gem) => [false, true].filter((s) => raidGives(gem, s) && !gemFound(gem, s));
  // The stone's chance at a fight, the boss shiny or not, after the given runs of wins without each kind's stone
  function raidChance(r, C, shiny, dry) {
    const base = +(r.gem ?? C.GEM) || 0, P = C.PITY;
    if (r.gem != null || !P) return base;
    const from = +(shiny ? P.SHINY_FROM : P.FROM) || 0, step = +(shiny ? P.SHINY_STEP : P.STEP) || 0;
    return pityChance(base, shiny ? dry.s : dry.n, from, step);
  }
  // Which fight from now (1 the one under way or next) drops that kind of the raid's stone if won, as the game plays them
  // out from the count, all won (a loss before it takes one off, and past PITY.FROM leaves the chance where it was); null
  // when it gives none of that kind, that one is found, or it cannot be told
  const raidLeftCache = new Map();
  function raidLeft(gem, shiny) {
    const r = raidOf(gem), G = NS.Game, C = NS.CONFIG?.MEGA_CHAPTER || {};
    if (!raidGives(gem, shiny) || gemFound(gem, shiny) || typeof G.fixedRoll !== 'function') return null;
    const sr = +C.SHINY || 0, n0 = raidCount(gem), rec = G.S.mega?.dry?.[gem], found = { n: gemFound(gem, false), s: gemFound(gem, true) };
    const dry = rec && typeof rec === 'object' ? { n: +rec.n || 0, s: +rec.s || 0 } : { n: n0, s: Math.floor(n0 * sr) };
    const key = `${gem}|${shiny}|${n0}|${dry.n}|${dry.s}|${found.n}`;
    if (raidLeftCache.has(key)) return raidLeftCache.get(key);
    let out = null;
    try {
      for (let n = n0; n < n0 + RAID_SCAN; n++) {
        const boss = !!r.shiny || found.n || G.fixedRoll('mraid:' + gem, n, 0) < sr, c = boss ? 's' : 'n';
        if (found[c]) continue;
        if (!(G.fixedRoll('mraid:' + gem, n, 1) < raidChance(r, C, boss, dry))) { dry[c]++; continue; }
        if (boss === shiny) { out = n - n0 + 1; break; }
        found[c] = true;
      }
    } catch {}
    if (raidLeftCache.size > 50) raidLeftCache.clear();
    raidLeftCache.set(key, out);
    return out;
  }
  // Whether a slot brings the raid up by itself: as the game counts them, or by the rain or snow its step (node) draws
  function raidOnAt(r, node, slot) {
    const W = NS.WEATHER, ev = +NS.CONFIG?.MEGA_CHAPTER?.EVENT || 0;
    let k = 0;
    while (k < 16 && W.chance('mraid:' + r.key, slot - k) < ev) k++;
    return k % 2 === 1 || ((r.when === 'rain' || r.when === 'snow') && W.roll(node, slot) === r.when);
  }
  // Whether a roaming berry (buff family roam) works at any moment of a slot, as the game reckons it: the one eaten last,
  // from at to until (at missing on one eaten before v0.6.33: as long ago as a full stack lasts), or the one before it
  // (was); none on the side an unfinished link opened when it was eaten on the other
  function raidBoosted(slot) {
    const S = NS.Game.S, C = NS.CONFIG, b = S.buffs?.roam, ms = C.WEATHER.SLOT_MS, from = slot * ms;
    if (!b || (b.side === 'from' && S.link?.side === 'to')) return false;
    return [[b.at ?? b.until - C.BUFF_STACK * C.BUFF_MIN * 60000, b.until], b.was].some((x) => x && x[0] < from + ms && x[1] > from);
  }
  // Whether the berry keeps the raid up through a slot that does not bring it up, after one that does. Since v0.6.40 it
  // stays away from the slot after such a one, even one that would bring it up
  const raidKept = (r, node, slot) => raidBoosted(slot - 1) && !raidOnAt(r, node, slot) && raidOnAt(r, node, slot - 1) && !raidKept(r, node, slot - 2);
  // Whether the raid is up at a slot, brought up by it or kept by the berry from the one before
  const raidIn = (r, node, slot) => (raidOnAt(r, node, slot) ? !raidKept(r, node, slot - 1) : raidKept(r, node, slot));
  // The slot the game knows the raid up at a slot by, or null
  function raidSlot(r, node, slot) {
    if (!raidIn(r, node, slot)) return null;
    let ep = slot;
    while (slot - ep < 12 && raidIn(r, node, ep - 1)) ep--;
    return ep;
  }
  // The raids within the next hours (24, or as many as asked), the one up now first ({ at, until, now, ep: its first
  // slot }, on the game's clock); none while it cannot come up. Kept for the slot, the time of day (stepForecast) and
  // the berry.
  let raidTimeCache = { stamp: '', map: new Map() };
  function raidTimes(gem, hours = 24) {
    const r = raidOf(gem), M = MC(), adv = ADV();
    if (!r || !M || typeof NS.WEATHER?.chance !== 'function' || !dropsOn() || (r.shiny && gemFound(gem, true))) return [];
    const ms = Math.max(60000, +NS.CONFIG?.WEATHER?.SLOT_MS || HOUR), now = gameNow(), s0 = Math.floor(now / ms), stamp = `${s0}|${adv.unlocked | 0}|${JSON.stringify([NS.DAYTIME.phase().key, NS.Game.S.buffs?.roam, NS.Game.S.link?.side])}`;
    if (raidTimeCache.stamp !== stamp) raidTimeCache = { stamp, map: new Map() };
    const key = gem + '|' + hours;
    if (raidTimeCache.map.has(key)) return raidTimeCache.map.get(key);
    const out = [];
    try {
      const ch = M.chapterOf(gem), node = M.node(gem);
      if (Number.isInteger(ch) && ch >= 0 && ch <= (adv.unlocked ?? -1) && node) {
        const wx = r.when ? stepForecast(ch, node, hours) : null;
        for (let i = 0; i < hours; i++) {
          const at = (s0 + i) * ms, ep = raidSlot(r, node, s0 + i), last = out.at(-1);
          if (ep == null || (r.when && weatherIn(wx, Math.max(now, at)) !== r.when)) continue;
          if (last?.until === at) last.until = at + ms; else out.push({ at: Math.max(now, at), until: at + ms, now: i === 0, ep });
        }
      }
    } catch {}
    raidTimeCache.map.set(key, out);
    return out;
  }
  const raidUp = (gem) => (raidTimes(gem)[0]?.now ? raidTimes(gem)[0] : null);
  // A raid the queue set aside for as long as it is up (known by its first slot, ep), and why: its best team wins too few
  // (low, with p the share), its search did not work out (sim), its team could not go in (team) or it kept losing (lost)
  const raidSkip = new Map();   // gem -> { ep, why, p }
  const raidSkipped = (gem) => { const s = raidSkip.get(gem), up = s && raidUp(gem); return up && s.ep === up.ep ? s : null; };
  // A chapter's Mega Raid for the panel: k is off (stones do not drop yet), gone (its shiny stone, all it gives, found),
  // locked (its chapter not reached), now (until), next (at, within 24 hours), far (at, within FAR days) or none
  function raidState(gem) {
    let ch = null;
    try { ch = MC().chapterOf(gem); } catch {}
    const r = raidOf(gem), first = raidTimes(gem)[0];
    if (!dropsOn()) return { k: 'off', ch };
    if (r?.shiny && gemFound(gem, true)) return { k: 'gone', ch };
    if (Number.isInteger(ch) && ch > (ADV()?.unlocked ?? -1)) return { k: 'locked', ch };
    if (!first) { const far = raidTimes(gem, FAR * 24)[0]; return far ? { k: 'far', ch, at: far.at } : { k: 'none', ch }; }
    return first.now ? { k: 'now', ch, until: first.until } : { k: 'next', ch, at: first.at };
  }
  // When it is up, or why the queue is not in it this time; here when the queue is in it or on its way
  function raidWhen(st, here, skip) {
    const t = T();
    if (st.k === 'now') return [here && t.raidFighting, t.raidNow(fmtAt(st.until)), !here && skip && t.raidSkipped(t.raidWhy(skip.why, skip.p, raidMin))].filter(Boolean).join(' · ');
    return st.k === 'next' || st.k === 'far' ? t.raidNext(dayAt(st.at)) : st.k === 'locked' ? t.raidLocked(placeName(st.ch)) : st.k === 'gone' ? t.raidGone : st.k === 'off' ? t.raidOff : t.raidNone(FAR);
  }
  // A queued stone's raid as the queue's pick: up now, giving that kind, not set aside
  function raidPick(e) {
    const up = e.gem && raidLeft(e.gem, !!e.shiny) != null ? raidUp(e.gem) : null;
    if (!up || raidSkipped(e.gem)) return null;
    let zone = null;
    try { zone = MC().zoneId(e.gem); } catch {}
    return Number.isInteger(zone) ? { id: e.id, reg: e.reg, ch: null, ph: null, zone, gem: e.gem, ...(e.shiny && { shiny: true }), raid: e.gem, ep: up.ep } : null;
  }

