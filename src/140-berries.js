  // ---------- Shiny berry ----------
  // For the first battle ahead that only a berry makes shiny, with the berry switch on (shinyFed), eats the strongest
  // shiny berry when berryWhen says so: it clicks that berry in the game's Consumables box after the usual 1.5–4 second
  // wait, so the game's own handler eats it with its own checks. One battle gets two tries at most. A battle due whose
  // shiny cannot be caught then gets none (berryMiss), and is named while no other is due. In a League no wild battle
  // passes, so it waits there too (shinyEats), but for steering about to leave for the battle's landing.
  const BERRY_TRIES = 2;
  // What each wait before a berry's click checks again as it ends: the page is still the game's, and the adventure goes on
  const eatsNow = () => ownsGameLock() && !document.hidden && !ADV().paused && !catchUpOwed();
  const shinyEats = () => worksHere('shiny') || (!special(ADV()) && !!landing && !idling);
  // The game lists every buff berry there, one you hold none of as an empty cell
  const berryCell = (key) => document.querySelector(`#bag-panel .bag-cell[data-k="${key}"]:not(.empty)`);
  function berryDue() {
    const f = shinyForecast(), pace = pacePerHour();
    let miss = null;
    for (const h of berryAims(f)) {
      const d = berryWhen(h, f, pace);
      if (!d.now || berryCatches(h.n, +f.top[1].mult || 1)) return { f, ...d, miss };
      miss ??= h.n;
    }
    return miss == null ? null : { f, n: miss, covered: false, now: false, at: null, miss };
  }
  function berryTick() {
    berryState = null;
    const adv = ADV();
    if (!shinyFed() || (resting && !shinyAuto) || special(adv) || adv.paused || catchUpOwed()) return;
    const d = berryDue();
    if (!d) return;
    if (holding && !holding.steer && d.n >= holding.n) return;   // a held shiny's battle, and any after it, wait for it to land: a berry eaten for them now would run out first
    const key = d.f.top[0], say = (k, n = d.n) => { berryState = { k, n }; };
    if (!d.now && d.miss != null) return say('miss', d.miss);
    if (d.covered) return say('lasts');
    if (!d.now) return say('at', d.at);
    if (!shinyEats()) return say('place');
    let have = 0;
    try { have = +NS.Game.itemCount(key) || 0; } catch {}
    if (!(have > 0)) return say('none');
    if (berryRun.n === d.n && berryRun.tries >= BERRY_TRIES) return say('failed');
    if (!berryCell(key)) return say('nobag');
    say('soon');
    if (berryQueued) return;
    berryQueued = setTimeout(() => {
      berryQueued = null;
      try {
        if (!eatsNow() || !shinyEats()) return;
        const again = berryDue(), cell = again && berryCell(again.f.top[0]);
        if (!cell || again.n !== d.n || !again.now) return;
        berryRun = { n: d.n, tries: berryRun.n === d.n ? berryRun.tries + 1 : 1 };
        cell.click();
      } catch (err) { fault('shiny berry', err); }
    }, randInt(1500, 4000));
  }
  function setBerryAuto(on) {
    berryAuto = on; clearTimeout(berryQueued); berryQueued = null; berryRun = { n: -1, tries: 0 };
    store.set('berryAuto', berryAuto); berriesSet(on); tick(true);
  }
  // The berry switches working without a hunt mode or steering: the shinies', the berries kept going and the eggs'. One
  // switched on ends their rest (resting), as does the last one switched off.
  const berriesOn = () => berryAuto || renewKeys.size > 0 || eggFeed;
  const berriesSet = (on) => { if (on || !berriesOn()) setResting(false); };
  // ---------- Capture berry for steering ----------
  // When the shiny steering goes for needs a capture berry for its one ball, the berry switch eats one the shiny
  // berry's way: by its cell in the game's Consumables box after the usual 1.5–4 second wait, once the battle is
  // BERRY_LEAD minutes away at the recent pace but no fewer than BERRY_NEAR battles (within BERRY_BLIND while no pace is
  // known), and at once while that battle is on. A berry eaten then lasts its hour past the battle. Of the berries its
  // species need (catchOdds), the strongest, so whichever of them comes is caught. While a stronger one still works, the
  // game asks before a weaker takes its place (its rank): that one is eaten again when the bag has another, else the
  // weaker waits for it to end (after). Two tries a shiny. For a landing on the other side of an unfinished link it waits
  // until steering has crossed (onLandSide): the berry counted is in that side's bag, and one eaten on the side the link
  // leaves from does nothing on the side it opened. None is eaten while the adventure is paused, its hour running on.
  const onLandSide = (o) => { const L = NS.Game.S?.link; if (!L || o?.ch == null) return true; try { return NS.Game.groupOf(regionOfCh(o.ch)) === L.side; } catch { return true; } };
  function catchDue(plan, o) {
    const want = plan.live ? plan.ids : plan.goal, mult = (k) => +NS.CONFIG?.BUFF_BERRIES?.[k]?.mult || 0;
    const keys = (o?.hits || []).filter((e) => e.eat && e.berry && want.has(e.id)).map((e) => e.berry).sort((a, b) => mult(b) - mult(a));
    if (!keys.length) return null;
    const k = plan.n - plan.w, span = eatSpan(pacePerHour()), rank = (key) => +NS.CONFIG.BUFF_BERRIES[key]?.rank || 0;
    const cur = buffOn('capture')?.key, top = cur && rank(cur) > rank(keys[0]) ? cur : null, again = top && heldCount(top) > 0;
    return { key: again ? top : keys[0], ...(top && !again && { after: top }), n: plan.n, now: !!plan.live || k <= span, at: plan.n - span };
  }
  function catchTick(plan, o) {
    const due = ADV().paused ? null : catchDue(plan, o);
    if (!due) return;
    const say = (k, n = due.n) => { catchState = { k, n, key: due.key, after: due.after }; };
    if (!due.now) return say('at', due.at);
    if (due.after) return say('after');
    if (!onLandSide(o)) return say('soon');
    let have = 0;
    try { have = +NS.Game.itemCount(due.key) || 0; } catch {}
    if (!(have > 0)) return say('none');
    if (catchRun.n === due.n && catchRun.tries >= BERRY_TRIES) return say('failed');
    if (!berryCell(due.key)) return say('nobag');
    say('soon');
    if (catchQueued) return;
    catchQueued = setTimeout(() => {
      catchQueued = null;
      try {
        if (!shinyAuto || !eatsNow() || special(ADV())) return;
        const p = landPlan(), a = p && !p.far ? landAct(p) : null, again = a && a.kind !== 'none' ? catchDue(p, a.o) : null;
        const cell = again && again.now && !again.after && again.n === due.n && onLandSide(a.o) && berryCell(again.key);
        if (!cell) return;
        catchRun = { n: due.n, tries: catchRun.n === due.n ? catchRun.tries + 1 : 1 };
        cell.click();
      } catch (err) { fault('capture berry', err); }
    }, randInt(1500, 4000));
  }
  // ---------- Draw berries for a pick ----------
  // A pick only draw berries give, planned with them, has steering eat each one battle n does not meet yet the capture
  // berry's way: by its cell in the game's Consumables box after the usual 1.5–4 second wait, once the battle is
  // eatSpan battles away, so the berry still works as the battle starts and its species is drawn: those held in the bag
  // of the place it lands, once on that side (onLandSide), and not while the adventure is paused. Two tries a berry and
  // shiny.
  function drawDue(plan, o) {
    if (plan.live || !plan.draws?.length) return null;
    const meets = drawBoosts(plan.n, curRegion()), reg = o?.ch != null ? regionOfCh(o.ch) : curRegion();
    const key = plan.draws.find((k) => !drawHas(meets, k) && heldCount(k, reg) > 0);
    if (!key) return null;
    const span = eatSpan(pacePerHour());
    return { key, n: plan.n, now: plan.n - plan.w <= span, at: plan.n - span };
  }
  function drawTick(plan, o) {
    const due = ADV().paused ? null : drawDue(plan, o);
    if (!due) return;
    const say = (k, n = due.n) => { drawState = { k, n, key: due.key }; }, same = (r) => r.n === due.n && r.key === due.key;
    if (!due.now) return say('at', due.at);
    if (!onLandSide(o)) return say('soon');
    if (!(heldCount(due.key) > 0)) return say('none');
    if (same(drawRun) && drawRun.tries >= BERRY_TRIES) return say('failed');
    if (!berryCell(due.key)) return say('nobag');
    say('soon');
    if (drawQueued) return;
    drawQueued = setTimeout(() => {
      drawQueued = null;
      try {
        if (!shinyAuto || !eatsNow() || special(ADV())) return;
        const p = landPlan(), a = p && !p.far ? landAct(p) : null, again = a && a.kind !== 'none' ? drawDue(p, a.o) : null;
        const cell = again && again.now && same(again) && onLandSide(a.o) && berryCell(again.key);
        if (!cell) return;
        drawRun = { n: due.n, key: due.key, tries: same(drawRun) ? drawRun.tries + 1 : 1 };
        cell.click();
      } catch (err) { fault('draw berry', err); }
    }, randInt(1500, 4000));
  }
  // ---------- The queue's target berry ----------
  // While the queue hunts a Pokémon met in wild battles, or a Mega Stone where its family drops it, in the chapter you
  // are in, the rare-family berry (Cheri: Common alone, Bluk: Uncommon ×2, Nanab: Rare ×2) a run there meets the target
  // with most (huntMeets) is the one to have working. Eaten from the bag when it meets the target at least HUNT_GAIN
  // times as often as the one working now, or none, replacing it; eaten again while it does so against none, with
  // fewer than RENEW_LEFT left on it. Not for a fixed encounter, a phenomenon, a roamer, a legend zone or a Mega Raid:
  // no berry changes those. The shiny berry's way: by its cell in the game's Consumables box after the usual 1.5–4
  // second wait; two tries a time. While it hunts there, it rules the rare family: the berries kept going leave it.
  const HUNT_GAIN = 1.1, RENEW_LEFT = 2 * 60e3;
  // The target's battles a run of chapter ch meets with the draw berries bm (boostOf): each route step on now, its wild
  // battles times the share of the target's species (ids) in its table, as the queue's rates reckon it; for a stone's
  // drop (d), only the steps where and when it falls, a horde counting as the rolls it brings (dropTries)
  function huntMeets(ch, ids, bm, d = null) {
    const steps = (NS.STORY.CHAPTERS[ch]?.steps || []).filter((s) => s.kind === 'route'), reg = regionOfCh(ch);
    let n = 0;
    steps.forEach((step, i) => {
      if (!(+step.wild > 0) || stepWhen(step).length) return;
      if (d && (!dropStep(d, step, ch, reg) || (d.when && !condAt(d.when, null, weatherAt(step, ch))))) return;
      for (const e of stepPool(ch, steps, i, bm)) if (e.on && ids.has(e.id)) n += (+step.wild || 0) * (+e.pct || 0) * (d ? dropTries(e.id, reg) : 1);
    });
    return n;
  }
  // What the queue's pick (stones: its Mega Stone) meets its target with in the chapter you are in, by rare-family berry:
  // none, the one working (cur, now), each of them (all), the best in the bag (best) and the best there is (top); with
  // the battles a run there plays (upto). wait: hunted in another chapter, not reached yet; null when no berry counts.
  function huntPlan(stones) {
    const adv = ADV(), plan = queuePlan(stones), p = plan.pick;
    if (!p || p.zone != null || p.raid || p.ph || p.ch == null) return null;
    if (p.ch !== adv.chapter) return { wait: true };
    const e = queue[queueAt(p)], spot = e && (plan.idx.get(qKey(e)) || []).find((s) => s.ch === p.ch);
    const reg = regionOfCh(p.ch), d = p.gem ? dropOf(p.gem) : null;
    if (!spot || spot.st || spot.ph || (p.gem && !d) || !berryFits(reg)) return null;
    const ids = new Set(d ? d.fam : [p.id]), B = NS.CONFIG?.BUFF_BERRIES || {}, dex = berryMult('dex', reg);
    const meets = (rare) => huntMeets(p.ch, ids, { rare, dex }, d);
    const cur = rareBerry(reg)?.key || null, none = meets(null), now = cur ? meets(cur) : none;
    const all = Object.keys(B).filter((k) => B[k]?.family === 'rare' && keyLike(k)).map((key) => ({ key, n: key === cur ? now : meets(key) }));
    const most = (list) => list.reduce((a, x) => (!a || x.n > a.n ? x : a), null);
    return { cur, left: berryLeft('rare', reg), none, now, all, best: most(all.filter((x) => heldCount(x.key) > 0)), top: most(all), upto: spot.upto || 0 };
  }
  // The berry due for the target (key; renew: the one working, eaten again), or what it does instead (k)
  function huntDue(stones) {
    const h = huntPlan(stones);
    if (!h) return { k: 'skip' };
    if (h.wait) return { k: 'wait' };
    const beats = (a, b) => a > 0 && a >= b * HUNT_GAIN, until = NS.Game.S.buffs?.rare?.until || 0;
    if (h.best && h.best.key !== h.cur && beats(h.best.n, h.now)) return { key: h.best.key, from: h.now, to: h.best.n, upto: h.upto, sig: `${h.best.key}<${h.cur}` };
    if (h.cur && beats(h.now, h.none)) {
      const m = Math.max(1, Math.ceil(h.left / 60000));
      if (h.left > RENEW_LEFT) return { k: 'on', key: h.cur, m };
      return heldCount(h.cur) > 0 ? { key: h.cur, renew: true, sig: `${h.cur}:${until}` } : { k: 'out', key: h.cur, m };
    }
    return h.top && beats(h.top.n, h.now) ? { k: 'none', key: h.top.key } : { k: 'nohelp' };
  }
  function huntTick(mode) {
    huntState = null;
    if (!huntBerry || (mode !== 'queue' && mode !== 'stones')) return;
    const adv = ADV();
    if (special(adv) || adv.paused || catchUpOwed()) return;
    const stones = mode === 'stones', due = huntDue(stones);
    // It rules the rare family while it weighs a berry for a target in the chapter you are in
    const rules = !['skip', 'wait'].includes(due.k), say = (k) => { huntState = { ...due, k, rules }; };
    if (!due.sig) return say(due.k);
    if (huntRun.sig === due.sig && huntRun.tries >= BERRY_TRIES) return say('failed');
    if (!berryCell(due.key)) return say('nobag');
    say(due.renew ? 'renew' : 'soon');
    if (huntQueued) return;
    huntQueued = setTimeout(() => {
      huntQueued = null;
      try {
        if (!huntBerry || !eatsNow() || special(ADV()) || moveMode() !== (stones ? 'stones' : 'queue')) return;
        const again = huntDue(stones), cell = again.sig === due.sig && berryCell(due.key);
        if (!cell) return;
        huntRun = { sig: due.sig, tries: huntRun.sig === due.sig ? huntRun.tries + 1 : 1 };
        cell.click();
      } catch (err) { fault('target berry', err); }
    }, randInt(1500, 4000));
  }
  function setHuntBerry(on) {
    huntBerry = on; clearTimeout(huntQueued); huntQueued = null; huntRun = { sig: '', tries: 0 };
    store.set('huntBerry', huntBerry); tick(true);
  }
  // ---------- The queue's capture berry at a legend ----------
  // With its switch on (legBerry), the queue's legend is caught by the Ball the strongest capture berry makes hold when
  // that comes before the one that holds without (burnAim). That berry is kept working all the while the queue fights for
  // it, in the legend's zone and where it throws its Balls first, so the time away has it too: eaten again with fewer than
  // the hours set left (renewLeast), as the berries kept going. None at a ✦ or a capture step, whose Balls hold at a fixed
  // chance. Where Balls are thrown first, only with no link under way: one eaten on the side a link leaves does nothing
  // on the side it opened (buffOn). The shiny berry's way: by its cell in the game's Consumables box after the usual
  // 1.5–4 second wait; two tries a time. While another as strong works, none is eaten.
  function legDue() {
    const pick = queuePlan().pick;
    if (!pick || pick.zone == null || pick.raid || pick.cx) return { k: 'skip' };
    const { ball, plain, key } = burnAim(pick), id = pick.id;
    if (!key) return { k: 'nohelp', id };
    const reg = LZ().get(pick.zone).region, on = buffOn('capture', reg), left = berryLeft('capture', reg), due = { key, id, ball, plain };
    const renew = on?.key === key && left <= renewLeast() && heldCount(key, reg) > 0;
    if (on && !renew && +on.berry.mult >= +NS.CONFIG.BUFF_BERRIES[key].mult) return { ...due, k: 'on', key: on.key };
    const r = ownZone(ADV()) ? zoneRun : null, here = r && !r.burn ? !r.cx && !r.raid && r.zone === pick.zone : (r ? burnAims(r, pick) : burnFixOn(pick)) && !NS.Game.S.link;
    if (!here) return { ...due, k: on ? 'on' : 'at' };
    return { ...due, k: 'soon', sig: `${key}:${(+NS.Game.S.bossN || 0) + ball}:${renew ? NS.Game.S.buffs.capture.until : 0}` };
  }
  function legTick(mode) {
    legState = null;
    if (!legBerry || mode !== 'queue' || ADV().paused || catchUpOwed()) return;
    const due = legDue(), say = (k) => { legState = { ...due, k }; };
    if (!due.sig) return say(due.k);
    if (legRun.sig === due.sig && legRun.tries >= BERRY_TRIES) return say('failed');
    if (!berryCell(due.key)) return say('nobag');
    say('soon');
    if (legQueued) return;
    legQueued = setTimeout(() => {
      legQueued = null;
      try {
        if (!legBerry || !eatsNow() || moveMode() !== 'queue') return;
        const cell = legDue().sig === due.sig && berryCell(due.key);
        if (!cell) return;
        legRun = { sig: due.sig, tries: legRun.sig === due.sig ? legRun.tries + 1 : 1 };
        cell.click();
      } catch (err) { fault('legend berry', err); }
    }, randInt(1500, 4000));
  }
  function setLegBerry(on) {
    legBerry = on; clearTimeout(legQueued); legQueued = null; legRun = { sig: '', tries: 0 };
    store.set('legBerry', legBerry); tick(true);
  }
  // ---------- Berries kept working ----------
  // The Hunt tab's lit berries stay working. With none of a family working, its lit berry that does most (its mult; the
  // first lit on a tie) is eaten from the bag; the one working, when lit, is eaten again with fewer than RENEW_LEFT left,
  // or than the hours you set (renewMin), the same berry adding its hour, so the game asks nothing. Of those due, the one
  // with the least left goes first, so all of them build up together. Another berry of the family working (eaten by hand)
  // is left to run out. A due berry the bag lacks is said only when no other is due. The shiny berry's way: by its cell in
  // the game's Consumables box after the usual 1.5–4 second wait; two tries a time. Not while the adventure is paused,
  // nor in a family the queue's target berry rules (skip).
  // The families only wild battles use are let run out where none passes, and kept working again once back on a route: in
  // an event, a legend zone, a League and the Battle Tower, and once steering is about to wait in a League for a held
  // shiny. The capture berry works on every Ball thrown at a rate of the Pokémon's own, so in an event and at a legend a
  // zone lets you catch too, but not at Arceus, whose Ball holds at a fixed one. The roaming berry also has a chapter's
  // Mega Raid stay 2 hours (since v0.6.33); it is not eaten for that, in the raid either.
  const WILD_FAMILIES = ['capture', 'dex', 'horde', 'rare', 'roam', 'shiny'];
  function worksHere(fam, adv = ADV()) {
    if (!WILD_FAMILIES.includes(fam)) return true;
    if (fam === 'capture' && special(adv)) return !adv.league && !adv.tower && !(adv.zone && (adv.zone.elite || adv.zone.mch || adv.zone.riddle || LZ()?.get(adv.zone.id)?.wb));
    return !special(adv) && !NS.STORY.CHAPTERS[adv.chapter]?.league && idling?.kind !== 'park' && idling?.kind !== 'parked';
  }
  // The most hours that can be kept: the game stacks a berry up to BUFF_STACK times its time, and one eaten with more
  // left than all but one of them would add only part of its own
  const renewMost = () => Math.floor(((+NS.CONFIG.BUFF_STACK || 1) - 1) * (+NS.CONFIG.BUFF_MIN || 60) / 60);
  // The time left on a berry at which another goes in: the hours you set, RENEW_LEFT at the least
  const renewLeast = () => Math.max(RENEW_LEFT, Math.min(renewMin, renewMost()) * 3600e3);
  function renewDue(skip = null) {
    const G = NS.Game, B = NS.CONFIG?.BUFF_BERRIES || {}, now = G.time(), fams = new Map(), least = renewLeast();
    for (const key of renewKeys) {
      const fam = B[key]?.family;
      if (fam && fam !== skip && worksHere(fam)) fams.set(fam, [...(fams.get(fam) || []), key]);
    }
    let next = null, lacking = null;
    for (const [fam, keys] of fams) {
      // The one working here: eaten on the side a link leaves from, it does nothing on the side the link opened, where
      // the game eats another from scratch
      const cur = buffOn(fam) ? G.S.buffs[fam] : null, left = cur ? cur.until - now : 0;
      let due = null;
      if (cur) { if (keys.includes(cur.key) && left <= least) due = { key: cur.key, until: cur.until }; }
      else {
        const best = keys.slice().sort((a, b) => (+B[b].mult || 0) - (+B[a].mult || 0));
        due = { key: best.find((k) => heldCount(k) > 0) || best[0], until: 0, start: true };
      }
      if (!due) continue;
      if (!(heldCount(due.key) > 0)) lacking ||= due;
      else if (!next || left < next.left) next = { due, left };
    }
    return next ? next.due : lacking;
  }
  function renewTick(skip = null) {
    renewState = null;
    const adv = ADV();
    if (!renewKeys.size || resting || adv.paused || catchUpOwed()) return;
    const d = renewDue(skip);
    if (!d) {
      // None due, and one of them run out that does nothing here
      const fam = (key) => NS.CONFIG?.BUFF_BERRIES?.[key]?.family;
      if ([...renewKeys].some((key) => fam(key) && fam(key) !== skip && !worksHere(fam(key), adv) && !(berryLeft(fam(key)) > 0))) renewState = { k: 'place' };
      return;
    }
    const sig = `${d.key}:${d.until}`, say = (k) => { renewState = { k, key: d.key, ...(d.start ? { start: true } : {}) }; };
    if (!(heldCount(d.key) > 0)) return say('none');
    if (renewRun.sig === sig && renewRun.tries >= BERRY_TRIES) return say('failed');
    if (!berryCell(d.key)) return say('nobag');
    say('soon');
    if (renewQueued) return;
    renewQueued = setTimeout(() => {
      renewQueued = null;
      try {
        if (!eatsNow()) return;
        const again = renewDue(skip), cell = again?.key === d.key && again.until === d.until && berryCell(d.key);
        if (!cell) return;
        renewRun = { sig, tries: renewRun.sig === sig ? renewRun.tries + 1 : 1 };
        cell.click();
      } catch (err) { fault('kept berry', err); }
    }, randInt(1500, 4000));
  }
  function setRenew(key, on) {
    if (!keyLike(key)) return;
    if (on) renewKeys.add(key); else renewKeys.delete(key);
    clearTimeout(renewQueued); renewQueued = null; renewRun = { sig: '', tries: 0 };
    store.set('renew', [...renewKeys]); berriesSet(on); tick(true);
  }
  function setRenewMin(v) {
    renewMin = Math.min(clampHours(v, renewMin), renewMost());
    store.set('renewMin', renewMin); tick(true);
  }
