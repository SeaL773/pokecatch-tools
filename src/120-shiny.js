  // ---------- Wild shinies (game v0.6.1) ----------
  // A wild battle of a chapter run takes the save's next number (S.wildN) as it starts; a free roamer, an event, a
  // legend zone and a Mega Raid (a zone too) take none. The number fixes the battle: fixedRoll('wild', n) under the
  // region's shiny rate (doubled once that region's Pokédex is complete) times the shiny berry makes it shiny,
  // fixedRoll('wildsp', n, …) draws the species from the step's table, fixedRoll('vivillon', n, …) a Vivillon's pattern,
  // and fixedRoll('wildcatch', n, …) shakes the one ball thrown after a won wild battle. Only the evolution stage is
  // random, and whether the battle is a horde (Math.random, once Kalos is reached): a horde is five of the drawn species
  // with the same number, one of them (at random) shiny when the battle is. Leaving the chapter while its latest wild
  // battle is on hands the number back to the next wild battle. Read only: nothing here takes a number.
  const wildNext = () => { const S = NS.Game.S; return Number.isFinite(S.wildN) ? S.wildN : Math.max(0, Math.floor(+S.stats?.battles || 0)); };
  // The shiny of a numbered wild battle on now, or null: the one enemy of an ordinary battle, or the shiny member of a
  // horde (at a random place, the only one carrying the number) while it still stands
  function liveShiny(b) {
    if (b?.kind !== 'wild' || !Number.isInteger(b.wk) || !Array.isArray(b.enemies)) return null;
    return b.horde ? b.enemies.find((e) => e?.shiny && e.hp > 0) || null : b.enemies[0]?.shiny ? b.enemies[0] : null;
  }
  // The number the first wild battle after a restart or chapter switch made now takes
  function wildAfterMove() {
    const b = ADV()?.battle, n = wildNext();
    return b?.kind === 'wild' && Number.isInteger(b.wk) && n === b.wk + 1 ? b.wk : n;
  }
  // ---- One pass ----
  // One tick or one drawing works each thing out once: what reads the save (the run, the bags, the box, the berries, the
  // battle count) is kept in shinyPass while it runs and dropped at its end, so nothing old is ever shown. Picks and
  // targets can change within a tick, so nothing kept there depends on them.
  let shinyPass = null;
  function withShiny(read) {
    if (shinyPass) return read();
    shinyPass = { rates: new Map(), routes: new Map(), options: new Map(), draws: new Map(), owned: new Map() };
    try { return read(); } finally { shinyPass = null; }
  }
  function shinyBase(reg) {
    if (shinyPass?.rates.has(reg)) return shinyPass.rates.get(reg);
    try {
      const rate = Math.min(1, Math.max(0, +NS.Game.shinyRate(reg) || 0));
      shinyPass?.rates.set(reg, rate);
      return rate;
    } catch (err) { fault('shinyRate', err); return 0; }
  }
  const shinyRate = (reg) => Math.min(1, shinyBase(reg) * berryMult('shiny', reg));
  // Whether battle n is shiny in a region at the rate now, or with a shiny berry of `mult` eaten now. As in the game, one
  // eaten on the side an unfinished link leaves from does nothing once you are on the side the link opened.
  const berryFits = (reg) => { try { const L = NS.Game.S.link; return !(L?.side === 'from' && NS.Game.homeKey(reg) === L.to); } catch { return true; } };
  const shinyAt = (n, reg, mult = 1) => NS.Game.fixedRoll('wild', n) < Math.min(1, shinyBase(reg) * Math.max(berryMult('shiny', reg), mult > 1 && berryFits(reg) ? mult : 1));
  // Whether battle n is shiny with no shiny berry working, one eaten for it (mult) aside
  const shinyBare = (n, reg, mult = 1) => NS.Game.fixedRoll('wild', n) < Math.min(1, shinyBase(reg) * (mult > 1 && berryFits(reg) ? mult : 1));
  function shinyOwned(id) {
    if (shinyPass?.owned.has(id)) return shinyPass.owned.get(id);
    try {
      const owned = NS.Game.dexState(id, true) === 'caught';
      shinyPass?.owned.set(id, owned);
      return owned;
    } catch (err) { fault('shinyOwned', err); return false; }
  }
  const berryKey = (family) => { try { return NS.Game.S.buffs[family].key; } catch { return null; } };
  // The strongest berry of a family, as [key, berry]
  const topBerry = (family) => Object.entries(NS.CONFIG?.BUFF_BERRIES || {})
    .filter(([, b]) => b?.family === family && +b.mult > 1).sort((a, b) => b[1].mult - a[1].mult)[0] || null;
  // The capture berries of the game's table, weakest first, as [key, berry]
  const captureBerries = () => Object.entries(NS.CONFIG?.BUFF_BERRIES || {})
    .filter(([, b]) => b?.family === 'capture' && +b.mult > 1).sort((a, b) => a[1].mult - b[1].mult);
  // The first shiny number from `from` at a rate. A scan holds until the save passes the shiny it found.
  const SHINY_SCAN = 200000;
  let shinyScans = { who: null, map: new Map() };
  function nextShiny(from, rate) {
    if (!(rate > 0) || !Number.isInteger(from)) return null;
    const who = trainerKey();
    if (shinyScans.who !== who) shinyScans = { who, map: new Map() };
    const known = shinyScans.map.get(rate);
    if (known && known.from <= from && (known.n == null ? known.from === from : from <= known.n)) return known.n;
    let n = null;
    for (let k = from; k < from + SHINY_SCAN; k++) if (NS.Game.fixedRoll('wild', k) < rate) { n = k; break; }
    shinyScans.map.set(rate, { from, n });
    return n;
  }
  // The one ball thrown after a won wild battle lands when its capture chance tops the largest of its four shake rolls
  // to the fourth power. The chance is the game's: the species' capture rate (fixed for a legendary or mythical one),
  // capped, times the capture berry; the ball makes no difference. What Balls missed add (legendBall) is a legend zone's.
  const catchNeed = (n) => { let m = 0; for (let s = 0; s < 4; s++) m = Math.max(m, NS.Game.fixedRoll('wildcatch', n, s)); return m ** 4; };
  function catchChance(id, mult) {
    const C = NS.CONFIG, mon = NS.Game.DEX?.[id];
    if (!mon) return 0;
    const base = mon.legendary || mon.mythical ? C.LEGENDARY_CAPTURE_RATE / 255 : (+mon.captureRate || 0) * C.CAPTURE_BONUS / 255;
    return Math.min(C.CAPTURE_MAX * mult, base * mult) || 0;
  }
  // Wild battles an hour over the last hour this page watched; a jump (time away played at once) starts afresh
  const paceLog = [];
  function trackPace() {
    const n = wildNext(), t = Date.now(), last = paceLog.at(-1);
    if (last?.n === n) return;
    if (last && (n < last.n || n - last.n > 20 || t - last.t > 5 * 60000)) paceLog.length = 0;
    paceLog.push({ t, n });
    while (paceLog.length > 2 && t - paceLog[0].t > HOUR) paceLog.shift();
  }
  function pacePerHour() {
    const a = paceLog[0], b = paceLog.at(-1);
    return a && b.t - a.t >= 10 * 60000 && b.n - a.n >= 10 ? (b.n - a.n) / (b.t - a.t) * HOUR : 0;
  }
  // When battle n comes, w the next one's number, in words: how many battles are fought before it, and about how long
  // they take at the recent pace once it is known. A battle's own number means nothing to a player, so none is shown.
  function shinyWhen(n, w, pace) {
    const t = T(), k = n - w, m = pace ? Math.max(1, Math.round(k * 60 / pace)) : 0;
    return k > 0 ? t.shIn(k, m ? t.shHM(Math.floor(m / 60), m % 60) : '') : k ? t.shInNow : t.shInNext;
  }
  // The wild shinies ahead up to the SHINY_LIST-th that every opened region gives (floor: the lowest of their rates, at
  // most base), with every battle in between shiny here (plain) or that the strongest shiny berry makes shiny here
  // (under wide). So the list reaches the same battle wherever you are, and moving to a region whose complete Pokédex
  // doubles its rate never drops the later shinies, or the picks made for them. A scan carries on as the save moves, and
  // starts over when a number is handed back or for another trainer; one is kept for each pair of rates.
  // The list reaches the SHINY_LIST-th shiny every opened region gives, so it always has that many to show; it shows that
  // many, and as many are offered to pick for, in a fixed grid of three across
  const SHINY_LIST = 6;
  const shinyRuns = new Map();
  function shinyAhead(w, base, wide, floor = base) {
    if (!(floor > 0) || !Number.isInteger(w)) return [];
    const key = `${trainerKey()}|${wide}|${floor}`;
    let run = shinyRuns.get(key);
    if (!run || w < run.from) {
      if (shinyRuns.size >= 8) shinyRuns.clear();
      run = { from: w, end: w, hits: [] };
      shinyRuns.set(key, run);
    }
    run.from = w;
    run.hits = run.hits.filter((h) => h.n >= w);
    let low = run.hits.filter((h) => h.roll < floor).length;
    for (let k = Math.max(run.end, w); low < SHINY_LIST && k < w + SHINY_SCAN; k++) {
      const roll = NS.Game.fixedRoll('wild', k);
      if (roll < wide) { run.hits.push({ n: k, roll }); if (roll < floor) low++; }
      run.end = k + 1;
    }
    let seen = 0;
    return run.hits.filter((h) => seen < SHINY_LIST && (h.roll >= floor || ++seen)).map((h) => ({ n: h.n, plain: h.roll < base }));
  }
  // The opened regions where battle n is shiny at the rate now when it is not shiny in the region you are in, or null.
  // A region whose Pokédex is complete doubles its own rate, so some battles are shiny there only.
  const openRegions = () => (NS.STORY.REGIONS || []).map((r) => r.key).filter((reg) => reg && regionOpen(reg));
  function shinyElsewhere(n, mult = 1) {
    if (shinyAt(n, curRegion(), mult)) return null;
    const regs = openRegions().filter((reg) => shinyAt(n, reg, mult));
    return regs.length ? regs : null;
  }
  // The next shiny number at the rate now, the list of shinies ahead (both for the region you are in, which the berries
  // plan for), and over the same battles the shinies only another opened region gives (away): at its rate now, or only
  // with the strongest shiny berry (plain false), a complete Pokédex doubling a region's own rate. The list reaches as
  // far in every opened region.
  function shinyForecast() {
    if (!shinyPass) return withShiny(shinyForecast);
    if (shinyPass.forecast) return shinyPass.forecast;
    const adv = ADV(), reg = curRegion(), w = wildNext(), base = shinyBase(reg), mult = berryMult('shiny', reg), b = adv.battle;
    const sh = special(adv) ? null : liveShiny(b), live = sh ? { n: b.wk, id: sh.id } : null;
    const top = topBerry('shiny'), tm = top ? +top[1].mult || 1 : 1, regs = openRegions();
    const floor = Math.min(base, ...regs.map(shinyBase).filter((r) => r > 0));
    const any = Math.max(0, ...regs.map(shinyRate)), wide = Math.min(1, base * Math.max(mult, tm));
    const anyWide = Math.max(any, ...regs.map((r) => Math.min(1, shinyBase(r) * Math.max(berryMult('shiny', r), berryFits(r) ? tm : 1))));
    const away = (h) => {
      const now = shinyElsewhere(h.n), berry = !now && !shinyAt(h.n, reg, tm) && shinyElsewhere(h.n, tm);
      return now ? { n: h.n, plain: true, away: now } : berry ? { n: h.n, plain: false, away: berry } : null;
    };
    return shinyPass.forecast = {
      w, base, live, top, now: nextShiny(w, Math.min(1, base * mult)), active: mult > 1 ? berryKey('shiny') : null, left: berryLeft('shiny', reg),
      ahead: shinyAhead(w, base, wide, floor),
      away: any > shinyRate(reg) || anyWide > wide ? shinyAhead(w, base, anyWide, floor).map(away).filter(Boolean) : [],
    };
  }
  // The shiny list: the shinies ahead here, with those only another opened region gives up to its last row
  function shinyList(f) {
    const list = new Map(f.ahead.map((h) => [h.n, h]));
    for (const h of f.away) if (!f.ahead.length || h.n < f.ahead.at(-1).n) list.set(h.n, { ...list.get(h.n), ...(list.has(h.n) ? { away: h.away } : h) });
    return [...list.values()].sort((a, b) => a.n - b.n);
  }
  // When to eat the strongest shiny berry for battle h, which only a berry makes shiny. The active berry covers it when it
  // makes that battle shiny and, at the recent pace, lasts until then. Otherwise eat late (eatSpan), so the berry's time
  // runs on past h. Another of the same berry adds its time to the active one.
  const BERRY_BLIND = 5, BERRY_LEAD = 5, BERRY_NEAR = 3;
  // How many battles ahead of one to eat a berry for it: BERRY_LEAD minutes at the recent pace but no fewer than
  // BERRY_NEAR battles, and never more than a berry eaten then lasts with a tenth to spare; BERRY_BLIND with no pace yet
  const eatSpan = (pace) => (pace ? Math.min(Math.floor(pace * (+NS.CONFIG?.BUFF_MIN || 60) / 60 * 0.9), Math.max(BERRY_NEAR, Math.ceil(pace * BERRY_LEAD / 60))) : BERRY_BLIND);
  function berryWhen(h, f, pace) {
    const k = h.n - f.w, span = eatSpan(pace);
    const covered = [curRegion(), ...(h.away || [])].some((reg) => shinyAt(h.n, reg)) && (!pace || f.left >= k / pace * HOUR);
    return { n: h.n, covered, now: !covered && k <= span, at: h.n - span };
  }
  // Whether the berries a shiny needs are eaten for it: the capture berry its one ball needs and the draw berries its
  // pick needs, while steering is on, and the shiny berry of a battle only that makes shiny. The berry switch says so;
  // one never set goes by steering, which ate berries before the switch covered them all.
  const shinyFed = () => berryAuto ?? shinyAuto;
  // The battles a berry gets eaten for, the first first: those only a berry makes shiny here, and while steering is on
  // (it goes there) those only a berry makes shiny in another opened region
  const berryAims = (f) => (f.top && shinyFed() ? [...f.ahead, ...(shinyAuto ? f.away : [])].filter((x) => !x.plain).sort((a, b) => a.n - b.n) : []);
  // Whether battle n's shiny, at the strongest shiny berry's rate (mult), can be caught where steering can still put it:
  // a species in reach whose one ball holds, or holds with a capture berry in the bag (with the draw berries a pick for
  // it counts on). A berry due for a battle whose shiny cannot be caught is not eaten (berryMiss): it would be lost.
  function berryCatches(n, mult) {
    const draws = landDraw(n);
    return [[], ...(draws.length ? [draws] : [])].some((d) => shinyOptions(n, mult, d).some((o) => o.reach && (o.ok || (o.berry && !o.lack))));
  }
  const berryMiss = (h, f, pace = pacePerHour()) => berryWhen(h, f, pace).now && !berryCatches(h.n, +f.top[1].mult || 1);
  // The shiny that steering and the where list plan for: the next one at the rate now, here or only in another opened
  // region, or, with a berry held, the first battle ahead only the strongest shiny berry makes shiny that gets one eaten
  // for it (berryAims, past one due whose shiny cannot be caught: berryMiss) when it comes first, at the berry's rate,
  // since one is eaten before it comes
  function landNext() {
    const f = shinyForecast(), reg = curRegion(), away = f.away.find((x) => x.plain)?.n ?? null;
    const now = f.now == null || (away != null && away < f.now) ? away : f.now;
    const h = berryAims(f).find((x) => !shinyAt(x.n, reg) && !berryMiss(x, f));
    let have = 0;
    if (h) { try { have = +NS.Game.itemCount(f.top[0]) || 0; } catch {} }
    if (h && have > 0 && (now == null || h.n < now)) return { n: h.n, mult: +f.top[1].mult || 1, berry: f.top[0] };
    return now == null ? null : { n: now, mult: 1, berry: null };
  }
  // The step of this run where the next wild shiny comes (i -1 when it is not on this run, with the regions it is shiny
  // in when that is not this one), or the shiny battle on now
  function shinyStep(adv = ADV()) {
    try {
      if (!adv || special(adv)) return null;
      const b = adv.battle;
      if (liveShiny(b)) return { i: adv.node | 0, n: b.wk };
      const next = landNext();
      if (!next) return null;
      if (!shinyAt(next.n, regionOfCh(adv.chapter), next.mult)) return { i: -1, n: next.n, away: shinyElsewhere(next.n, next.mult) || [] };
      return numberedAhead(adv).find((x) => x.n === next.n) || { i: -1, n: next.n };
    } catch { return null; }
  }
  // Steering on but holding nothing, a shiny still due on this run at the rate here now, its battle ahead or on now
  // (live): every other mode waits until it is over. Leaving first would give its number to a wild battle elsewhere,
  // its species drawn again there, perhaps after a berry it needs has run out, or cut a shiny battle on now short.
  let runShiny = null;
  function shinyOnRun(adv = ADV()) {
    if (!adv || special(adv) || adv.capture?.on === false) return null;
    if (liveShiny(adv.battle)) return { i: adv.node | 0, live: true };
    const reg = regionOfCh(adv.chapter);
    return numberedAhead(adv).find((x) => shinyAt(x.n, reg)) || null;
  }

