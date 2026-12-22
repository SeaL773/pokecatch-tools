  // The shiny tab: wild shinies, or eggs
  function shinyTabHTML() {
    const t = T();
    const seg = `<div class="cc-seg cc-wide cc-views">${[['wild', t.shinyWild], ['eggs', t.shinyEggs]].map(([k, l]) => `<button type="button" data-shview="${k}"${k === shinyView ? ' class="cc-sel"' : ''}>${l}</button>`).join('')}</div>`;
    return seg + (shinyView === 'eggs' ? eggHTML() : shinyHTML());
  }

  // Whether battle n's shiny, at rate mult, can be caught anywhere in reach (berryCatches), for the shiny list's rows
  function shCatches(n, mult) {
    try { return berryCatches(n, mult); } catch (err) { fault('shCatches', err); return true; }
  }
  // ---- Worked out in turns ----
  // The tables of every route, the first time a page needs them (shRoutes), and a battle's draws over the next 24 hours
  // (laterSteps) take longer than a page may stand still: the tab draws what is known and has the rest worked out some
  // SH_SLICE ms a turn, one job at a time, then draws again, which asks for what is still missing. A job whose save moved
  // on (valid) is dropped, and that drawing starts it over; one that failed waits for the next tick's.
  const SH_SLICE = 25;
  let shWorking = false, shRoutesDone = false;
  function shinyWork(steps, valid, after = () => {}) {
    if (shWorking) return;
    shWorking = true;
    const turn = () => {
      let done = true, failed = false;
      try {
        const till = Date.now() + SH_SLICE;
        if (valid()) withShiny(() => { do done = steps.next().done; while (!done && Date.now() < till); });
      } catch (err) { fault('shinyWork', err); done = failed = true; }
      if (!done) { setTimeout(turn, 0); return; }
      shWorking = false;
      after();
      if (!failed) render();
    };
    setTimeout(turn, 0);
  }
  function* shRoutes(list) {
    const chapters = landChapters(null);
    for (const { n, mult } of list) {
      for (const ch of chapters) {
        yield;
        if (shinyAt(n, regionOfCh(ch), mult)) freshWilds(ch).forEach((w, k, all) => { if (w.step !== all[k - 1]?.step) landEntries(null, ch, n, [], w); });
      }
    }
  }
  // The next wild shiny: how far away and where on this run; steering and its berries; the targets; the shinies ahead;
  // and what the next one can be wherever steering can still put it. In an event, league, tower or legend zone its
  // battles take no number, and the rest still holds.
  function shinyHTML() {
    if (!shinyPass) return withShiny(shinyHTML);
    const t = T(), adv = ADV();
    try { normShinyPicks(); normChoice(); } catch (err) { fault('shinyPicks', err); }
    let f = null;
    try { f = shinyForecast(); } catch (err) { fault('shinyForecast', err); }
    if (!f || !(f.base > 0)) return `<div class="cc-sec cc-empty">${t.unknown}</div>`;
    const sub = (s, cls = '') => `<div class="cc-sub${cls}">${s}</div>`;
    const hm = (ms) => { const m = Math.max(1, Math.round(ms / 60000)); return t.shHM(Math.floor(m / 60), m % 60); };
    const pace = pacePerHour(), n = f.now, when = (m) => shinyWhen(m, f.w, pace);
    // The count names the shiny steering and the lists plan for: with a shiny berry eaten for it, the first battle only
    // the berry makes shiny when that comes first, with the next one that needs no berry under it
    let aim = null;
    try { aim = landNext(); } catch (err) { fault('landNext', err); }
    const bn = aim?.berry ? aim.n : null, hn = bn ?? n, bName = bn != null ? esc(itemName(aim.berry)) : '';
    let head = `<div class="cc-label"><span>${t.shNextLabel}</span>${helpBtn('shNext')}</div>`;
    if (f.live) head += sub(`<b class="cc-warn">${spark()} ${t.shOn} · ${nameOf(f.live.id)}</b>`);
    if (hn == null) head += sub(`<b>${t.shNone(num(SHINY_SCAN))}</b>`);
    else {
      // How far away, with one short line under it: when, and where it falls on this run.
      const k = hn - f.w, sh = adv && !special(adv) ? shinyStep(adv) : null;
      const bTip = bn != null ? esc(t.shOnlyBerry(itemName(aim.berry))) : '';
      const bi = bn != null ? `<img class="cc-hb" src="${esc(itemSrc(aim.berry))}" alt="${bTip}" title="${bTip}">` : '';
      head += `<div class="cc-hero"><b class="cc-big">${num(k)}</b><span>${bi}${k ? t.shAhead : t.shNextUp}</span></div>`;
      const where = !sh ? '' : sh.away?.length ? esc(t.shOnlyIn(sh.away.map(regionName))) : sh.i < 0 ? t.shNotRun : t.shStepHere(sh.i + 1, sh.i - Math.max(0, adv.node | 0));
      const eta = pace ? `<span title="${esc(t.shPace(Math.round(pace)))}">${t.shEta(hm(k / pace * HOUR))}</span>` : '';
      const line = [eta, where].filter(Boolean).join(' · ');
      if (line) head += sub(line);
      if (bn != null && n != null) head += sub(t.shPlainNext(num(n - f.w), bName));
    }
    const away1 = f.away.find((x) => x.plain);
    if (away1 && (hn == null || away1.n < hn)) head += sub(esc(t.shAwayFirst(num(away1.n - f.w), away1.away.map(regionName))));
    let have = 0;
    try { have = f.top ? Math.max(0, +NS.Game.itemCount(f.top[0]) || 0) : 0; } catch {}
    const EAT = { lasts: t.shEatLasts, at: t.shEatAt, soon: t.shEatSoon, none: t.shEatNone, failed: t.shEatFailed, nobag: t.shEatNoBag, miss: t.shEatMiss, place: () => t.renewPlace };
    const berry = f.top ? esc(itemName(f.top[0])) : '';
    // The switches: steering as the one switch row; under it, while it is on, two small toggles: picking for you and the
    // shiny berry (which, once on, also runs without steering, so it stays in view while it is on)
    const steerTip = t.shAutoTip(LAND_AHEAD) + '\n' + t.shAutoPickTip(LAND_AHEAD) + (f.top ? '\n' + t.shEatTip(itemName(f.top[0])) : '');
    const eat = (s, b = esc(itemName(s.key))) => (s.k === 'after' ? t.shEatAfter(b, esc(itemName(s.after))) : EAT[s.k](b, when(s.k === 'at' ? Math.max(s.n, f.w) : s.n)));
    const steer = tog('shauto', shinyAuto, t.shAuto) + (shinyAuto && catchState ? sub(eat(catchState)) : '')
      + (shinyAuto && drawState ? sub(eat(drawState)) : '');
    const pill = (act, on, label, tip) => `<button type="button" class="cc-ptog${on ? ' cc-on' : ''}" data-act="${act}" aria-pressed="${on}" title="${esc(tip)}">${on ? ico('check') : ''}${label}</button>`;
    let pills = shinyAuto ? pill('shautopick', shinyAutoPick, t.shAutoPick, t.shAutoPickTip(LAND_AHEAD)) : '', pillSub = '';
    // The list for the region you are in, with the shinies only another opened region gives up to its last row: the first
    // SHINY_LIST of them
    const list = shinyList(f).slice(0, SHINY_LIST);
    let seq = '';
    if (list.length) {
      const tip = (h) => {
        const b = berryWhen(h, f, pace);
        return b.covered ? (pace ? t.shBerryLasts : '') : !b.now ? t.shBerryAt(when(b.at)) : berryMiss(h, f, pace) ? t.shBerryMiss : t.shBerryNow;
      };
      const bIco = (k, label) => `<img class="cc-hb" src="${esc(itemSrc(k))}" alt="${esc(label)}" title="${esc(label)}">`;
      // A row: how far away, with the Pokémon picked for it; one that needs a berry says when to eat it, and its tooltip
      // when it comes. Its action column keeps both slots on every row: the shiny berry it needs, then the pick or that
      // nothing in reach would catch it, once that is worked out
      const rows = list.map((h) => {
        const k = h.n - f.w, c = choiceAt(h.n), mult = h.plain || !f.top ? 1 : +f.top[1].mult || 1;
        const more = h.plain ? (pace ? t.shAbout(hm(k / pace * HOUR)) : '') : tip(h);
        const where = h.away?.length ? `<small class="cc-warn">${esc(t.shOnlyIn(h.away.map(regionName)))}</small>` : '';
        const pk = c?.id ? `<span class="cc-picked" title="${esc((c.auto ? t.shPickedAuto : t.shPicked)(rawName(c.id)))}">${spr(c.id, 30, 26, true)}</span>`
          : !shRoutesDone || shCatches(h.n, mult) ? '' : `<span class="cc-nocatch" title="${esc(t.shNoCatchTip)}">${t.shNoCatch}</span>`;
        const bi = h.plain || !f.top ? '' : bIco(f.top[0], t.shOnlyBerry(itemName(f.top[0])));
        return `<li class="cc-qi cc-ri"${h.plain ? '' : ` title="${esc(when(h.n))}"`}><span class="cc-sp">${spark()}</span><span class="cc-qn"><b>${t.shToGo(num(k))}${c?.id ? ` · ${nameOf(c.id)}` : ''}</b>${more ? `<small>${more}</small>` : ''}${where}</span><span class="cc-tail"><span class="cc-tslot">${bi}</span><span class="cc-tslot cc-tpick">${pk}</span></span></li>`;
      }).join('');
      const state = f.active ? bIco(f.active, itemName(f.active)) + t.shBerryOn(esc(itemName(f.active)), Math.ceil(f.left / 60000)) : f.top ? bIco(f.top[0], itemName(f.top[0])) + t.shBerryHave(berry, num(have)) : '';
      // The berry's toggle: its icon and a short label, the full tip and how long the active one still covers as its title
      if (f.top && (shinyAuto || berryAuto)) {
        const lasts = berryAuto && berryState?.k === 'lasts', eatTip = t.shEatTip(itemName(f.top[0])) + (lasts ? '\n' + eat(berryState, itemName(f.top[0])) : '');
        pills += pill('shberry', berryAuto, `<img class="cc-hb" src="${esc(itemSrc(f.top[0]))}" alt="">${t.shEatShort}`, eatTip);
        if (berryAuto && resting) pillSub = sub(t.renewRest);
        else if (berryAuto && berryState && !lasts) pillSub = sub(eat(berryState, berry));
      }
      seq = `<div class="cc-sec"><div class="cc-label"><span>${t.shSeqLabel}</span>${state ? `<span class="cc-meta">${state}</span>` : ''}${helpBtn('shList')}</div><ol class="cc-q">${rows}</ol></div>`;
    }
    const switches = `<div class="cc-sec"><div class="cc-label"><span>${t.autoLabel}</span>${helpBtn('shSteer', steerTip)}</div>${steer}${pills ? `<div class="cc-ptogs">${pills}</div>` : ''}${pillSub}</div>`;
    const chips = [...shinyPicks].map((id, i) => `<button class="cc-chip" type="button" data-shpick="${id}" title="${esc([rawName(id), shinyHeldTip(id)].filter(Boolean).join(' · '))}">${shinyPicks.size > 1 ? `<b class="cc-chip-n">${i + 1}</b>` : ''}<span class="cc-sp">${spr(id, 22, 20, true)}</span>${nameOf(id)}${ico('x')}</button>`).join('');
    const addChip = `<button class="cc-chip cc-add${shSearchOpen ? ' cc-on' : ''}" type="button" data-shadd aria-expanded="${shSearchOpen}">${ico('plus')}${t.shAdd}</button>`;
    const targets = `<div class="cc-sec"><div class="cc-label"><span>${t.shTargets}</span>${helpBtn('shTargets')}</div><div class="cc-chips">${chips}${addChip}</div></div>`;
    // What a shiny can be wherever steering can still put it, one row per evolution line, to pick from: steering goes
    // for a pick alone with that shiny, and for the targets otherwise. Lines worth catching by default, or all. Above
    // it, the shinies to pick for: the next one, then the others in the list ahead, those only a shiny berry makes shiny
    // while one is in the bag. A pick for one of those has steering eat a berry for it.
    let where = '';
    const ln = aim;
    if (ln && !shRoutesDone) {
      shinyWork(shRoutes([ln, ...list.map((h) => ({ n: h.n, mult: h.plain || !f.top ? 1 : +f.top[1].mult || 1 }))]), () => true, () => { shRoutesDone = true; });
      where = `<div class="cc-sec"><div class="cc-label cc-wrapl"><span>${t.shCanBe}</span></div><div class="cc-empty">${t.shWorking}</div></div>`;
    } else if (ln) {
      const bm = f.top ? +f.top[1].mult || 1 : 1, more = new Map();
      for (const h of [...f.ahead, ...f.away]) if (h.plain || have > 0) more.set(h.n, h.plain ? { n: h.n, mult: 1, berry: null } : { n: h.n, mult: bm, berry: f.top[0] });
      const turns = [ln, ...[...more.values()].filter((x) => x.n > ln.n).sort((a, b) => a.n - b.n)].slice(0, SHINY_LIST);
      const sel = turns.find((x) => x.n === shinyOptN) || turns[0];
      const wn = sel.n, chosen = choiceFor(wn), d = wn - wildAfterMove();
      let r = { rows: [], opts: [], ahead: [], worth: 0, all: 0, pick: null, failed: true };
      // The next 24 hours join once they are worked out; until then no species is said to be out of reach
      const ready = laterReady(wn, sel.mult);
      if (!ready) { const key = laterKey(wn); shinyWork(laterSteps(wn, sel.mult), () => !laterHeld() && laterKey(wn) === key); }
      try { r = shinyRows(wn, sel.mult, shinyOptAll, ready); } catch (err) { fault('shinyRows', err); }
      const pages = Math.ceil(r.rows.length / SHINY_REC);
      shinyOptPage = Math.max(0, Math.min(shinyOptPage, pages - 1));
      const pageRows = r.rows.slice(shinyOptPage * SHINY_REC, (shinyOptPage + 1) * SHINY_REC);
      // A row: the name and chance, then the region whose Shiny Pokédex it counts in, the guide rank, the draw berries it
      // needs, the capture berry and an owned shiny as marks before where and when; one this battle gives only later
      // starts with what differs then (time of day, weather, tide) and when. The full place, route included, is its title.
      // A draw berry steering does not eat says when to eat one for this battle.
      const cueName = (k) => (k === 'clear' ? t.shClear : cond(k).name), eatAt = eatSpan(pace);
      const eatWhen = wn - f.w <= eatAt ? t.shBerryNow : t.shBerryAt(when(wn - eatAt));
      // Each row's region tag (shinyDexOf): gold while that Shiny Pokédex lacks the species, its count and how many more
      // raise the bonus a step in the title; grey once it has it, and for one counting in none
      const sdx = shinyDexBy();
      const dexTag = (id) => {
        const x = shinyDexOf(id, sdx);
        if (!x) return '';
        const reg = regionName(x.key), tip = !x.d ? t.shDexNone(reg) : x.got ? t.shDexHave(reg, x.d.n, x.d.all) : t.shDexNew(reg, x.d.n, x.d.all, x.d.need);
        return `<span class="cc-sdx${x.d && !x.got ? ' cc-new' : ''}" title="${esc(tip)}">${esc(reg)}</span>`;
      };
      const rows = pageRows.map((o) => {
        const on = o.base === r.pick, label = on ? t.shUnchoose : t.shChoose;
        // Line two wraps only between its parts, never inside "battles 1–3"
        const nw = (s) => `<span class="cc-nw">${s}</span>`;
        const when = o.stay != null ? t.shThisRun(o.stay + 1) : t.shFresh(o.from + 1, o.to + 1);
        const span = o.at ? (o.until ? t.shLaterSpan(fmtAt(o.at), fmtAt(o.until, o.at)) : t.shLaterFrom(fmtAt(o.at))) : '';
        const cue = o.at ? `${o.keys.map((k) => (k === 'clear' ? condIcon(k, t.shClear, '🌤️') : condIcons([k]))).join('')}${nw(span)} · ` : '';
        const place = o.stay != null ? nw(when) : `${nw(esc(placeName(o.ch)))} · ${nw(when)}${!o.at && d >= o.from && d <= o.to ? ` · ${nw(`<span class="cc-okc">${t.shFreshNow}</span>`)}` : ''}`;
        const full = (o.at ? `${[...o.keys.map(cueName), span].join(' · ')} · ` : '') + (o.stay != null ? when : `${placeName(o.ch)} · ${tr(o.step.name || '')} · ${when}`);
        const to = o.rec && lineDepth(o.rec.target) > lineDepth(o.id) ? rawName(o.rec.target) : '';
        const rank = o.rec ? `<span class="cc-rk" title="${esc(t.shOptRec(o.rec.rank, to))}">${ico('medal')}${o.rec.rank}</span>`
          : o.rare ? `<span class="cc-rk cc-rare" title="${esc(t.shOptRareTip(!shinyHeld(o.id)))}">${t.shOptRare}</span>` : '';
        // One the wild rarely gives, with its best share on hover, and a special form, with the species it is a form of
        const scarce = o.scarce != null ? `<span class="cc-rk cc-scarce" title="${esc(t.shOptScarceTip(o.scarce > 0 ? pctText(o.scarce / 100) : ''))}">${t.shOptScarce}</span>` : '';
        const form = o.form != null ? `<span class="cc-rk cc-form" title="${esc(t.shOptFormTip(rawName(o.form)))}">${t.shOptForm}</span>` : '';
        // One that Mega Evolves, as it is or once evolved: the game's Mega symbol, which Megas in its title
        const mega = o.mega ? `<img class="cc-bi cc-mega" src="${esc(GAME_PX.mega)}" width="16" height="16" alt="" title="${esc(megaTip(o))}">` : '';
        const draws = (o.draws || []).map((k) => {
          const auto = shinyAuto && heldCount(k, o.ch != null ? regionOfCh(o.ch) : null) > 0, b = itemName(k);
          return `<img class="cc-bi${auto ? '' : ' cc-need'}" src="${esc(itemSrc(k))}" width="16" height="16" alt="" title="${esc(auto ? (on ? t.shCatchEat(b) : t.shDrawEat(b)) : `${t.shCatchBerry(b)} · ${eatWhen}`)}">`;
        }).join('');
        const bn = o.berry ? itemName(o.berry) : '', btip = o.eat ? (on ? t.shCatchEat(bn) : t.shDrawEat(bn)) : o.lack ? t.shCatchLack(bn) : t.shCatchBerry(bn);
        const berry = o.ok ? '' : `<img class="cc-bi${o.eat ? '' : ' cc-need'}" src="${esc(itemSrc(o.berry))}" width="16" height="16" alt="" title="${esc(btip)}">`;
        // A shiny held of it, or of its family (which evolves or breeds into it), marked plainly
        const owned = shinyHeldMark(o.id);
        return `<li class="cc-qi cc-ri${on ? ' cc-chosen' : ''}"><span class="cc-sp">${spr(o.id, 32, 28, true)}</span><span class="cc-qn"><b class="cc-oname"><span class="cc-nm">${nameOf(o.id)}</span>${o.target != null ? `<span class="cc-chip-n">${o.target + 1}</span>` : ''}<span class="cc-dim" title="${esc(t.shOptShareTip(rawName(o.id)))}">${t.shOptShare(pctText(o.p))}</span></b><small class="cc-wrap" title="${esc(full)}">${dexTag(o.id)}${rank}${scarce}${form}${mega}${draws}${berry}${owned}${cue}${place}${o.places > 1 ? ` · ${nw(t.shMorePlaces(o.places - 1))}` : ''}</small></span><button class="cc-radd cc-pick${on ? ' cc-in' : ''}" type="button" data-shchoose="${on ? chosen : o.id}" data-shn="${wn}"${!on && o.draws ? ` data-shdraw="${esc(o.draws.join(','))}"` : ''} title="${label}">${ico(on ? 'x' : 'check')}<span>${label}</span></button></li>`;
      }).join('');
      const pager = pages > 1 ? `<div class="cc-pages"><button class="cc-radd" type="button" data-shopt-page="-1"${shinyOptPage ? '' : ' disabled'} aria-label="${t.dexPrev}">${ico('left')}</button><span>${t.dexPage(shinyOptPage + 1, pages)}</span><button class="cc-radd" type="button" data-shopt-page="1"${shinyOptPage < pages - 1 ? '' : ' disabled'} aria-label="${t.dexNext}">${ico('right')}</button></div>` : '';
      // Why this battle cannot land a species anywhere in reach: only at another time of day, weather or tide, a place
      // gives it too late or not to the one ball, or shinyMiss says why; null when it can
      const missOf = (id) => {
        const o = r.opts.find((x) => x.id === id);
        if (!ready || (o?.reach && (o.ok || o.berry))) return null;
        if (r.ahead.some((x) => x.id === id)) return 'later';
        if (o) return o.reach ? 'ball' : 'late';
        try { return shinyMiss(id, wn, sel.mult); } catch { return 'none'; }
      };
      // A pick this battle cannot catch now is marked, with why. It is judged again on every look and counts again once
      // it can be caught; meanwhile steering goes for the targets.
      const dead = chosen != null ? missOf(chosen) : null;
      // Each target this battle cannot be anywhere in reach, by why, so steering cannot land it this time
      const why = new Map();
      if (chosen == null || dead) {
        for (const id of shinyPicks) {
          const k = missOf(id);
          if (k) why.set(k, [...(why.get(k) || []), rawName(id)]);
        }
      }
      const MISS = { draw: t.shMissDraw, rate: t.shMissRate, roam: t.shMissRoam, none: t.shMissNone, ball: t.shMissBall, late: t.shMissLate, later: t.shMissLater };
      const missLine = [...why].map(([k, names]) => `<div class="cc-missline">${esc(MISS[k](names))}</div>`).join('');
      // The pick shows as its row; a line names it, to cancel, while that row is on another page or not listed
      const offPage = chosen != null && !pageRows.some((o) => o.base === r.pick);
      // A pick of yours can be held (holdFor): its switch, and once on, where battles pass (Stay put, or a region and
      // then its chapter) and the League waited in, as the Battles page's region buttons
      const own = choiceAt(wn), leagues = own?.id && !own.auto ? leaguesOpen() : [], held = leagues.length > 0 && !!own.hold;
      const deadTip = held && dead === 'later' && pickLater(wn, sel.mult) ? t.shPickParkTip(LAND_AHEAD, leagueName(holdLeague()[0])) : t.shPickDeadTip;
      let holdUi = leagues.length ? tog('shhold', held, t.shHold, t.shHoldTip(LAND_AHEAD), ` data-shn="${wn}"`) : '';
      if (held) {
        const idleSeg = (attr, items, on) => `<div class="cc-seg cc-wide cc-turns">${items.map(([k, label]) => `<button type="button" ${attr}="${esc(String(k))}"${k === on ? ' class="cc-sel"' : ''}>${esc(label)}</button>`).join('')}</div>`;
        const wild = wildChapters(), wsel = holdWild(), wreg = wsel == null ? '' : regionOfCh(wsel), lsel = (leagues.find((L) => L[0] === idleLeague) || leagues[0])[0];
        holdUi += `<div class="cc-idle"><span>${t.shIdleWild}</span>${idleSeg('data-idle-reg', [['', t.shIdleStay], ...[...new Set(wild.map(regionOfCh))].map((k) => [k, regionName(k)])], wreg)}`
          + (wsel == null ? '' : idleSeg('data-idle-wild', wild.filter((ch) => regionOfCh(ch) === wreg).map((ch) => [ch, chapterName(ch)]), wsel))
          + `<span>${t.shIdleLeague}</span>${idleSeg('data-idle-league', leagues.map((L) => [L[0], regionName(regionOfCh(L[0]))]), lsel)}</div>`;
      }
      const pick = (offPage ? sub(`${esc((choiceAt(wn)?.auto ? t.shPickedAuto : t.shPicked)(rawName(chosen)))}${dead ? ` · <b class="cc-warn">${dead === 'later' ? t.shPickWait : t.shPickDead}</b>` : ''} <button class="cc-link" type="button" data-shchoose="${chosen}" data-shn="${wn}">${t.shUnchoose}</button>`) : '')
        + (dead ? `<div class="cc-missline">${esc(MISS[dead]([rawName(chosen)]))}</div>${sub(esc(deadTip))}` : '')
        + holdUi
        + (chosen != null && !shinyAuto ? sub(esc(t.shChoiceOff), ' cc-warn') : '');
      const awayAt = shinyElsewhere(wn, sel.mult);
      // The title in a few words: whether anything can be caught, the berry it needs as the game's icon, and where else
      const bTip = sel.berry ? esc(t.shOnlyBerry(itemName(sel.berry))) : '';
      const label = (r.all || !ready ? t.shCanBe : t.shCanBeNone) + (sel.berry ? ` <img class="cc-hb" src="${esc(itemSrc(sel.berry))}" alt="${bTip}" title="${bTip}">` : '') + (awayAt ? esc(t.shWhenAway(awayAt.map(regionName))) : '');
      // Each battle to choose by how far it is, with the time and what it needs in its tooltip.
      const turnTip = (x) => { const a = shinyElsewhere(x.n, x.mult); return [when(x.n), x.berry ? t.shOnlyBerry(itemName(x.berry)) : '', a ? t.shOnlyIn(a.map(regionName)) : ''].filter(Boolean).join(' · '); };
      // Two to a row, each the same: how far, left, then the berry it needs and a pick's check in slots kept when empty,
      // so each column lines up
      const turnSeg = turns.length > 1 ? `<div class="cc-seg cc-wide cc-turns cc-grid2">${turns.map((x) => `<button type="button" data-shopt-n="${x.n}"${x === sel ? ' class="cc-sel"' : ''} title="${esc(turnTip(x))}"><span class="cc-tl">${t.shToGo(num(x.n - f.w))}</span><span class="cc-ts">${x.berry ? `<img src="${esc(itemSrc(x.berry))}" width="14" height="14" alt="">` : ''}</span><span class="cc-ts">${choiceFor(x.n) ? ico('check') : ''}</span></button>`).join('')}</div>` : '';
      const seg = r.all ? `<div class="cc-seg cc-wide">${[[false, t.shOptWorth(r.worth)], [true, t.shOptAll(r.all)]].map(([v, l]) => `<button type="button" data-shopt-view="${v ? 'all' : 'worth'}"${v === shinyOptAll ? ' class="cc-sel"' : ''}>${l}</button>`).join('')}</div>` : '';
      // Nothing to list says why, pointing to the other battles above when there are any
      const none = r.all || r.failed || !ready ? '' : `<div class="cc-empty">${esc(t.shNoneWhy(shinyNoneWhy(r)))}</div>`;
      const opts = r.rows.length ? `<ol class="cc-q">${rows}</ol>${pager}` : r.all && ready ? `<div class="cc-empty">${t.shOptNoWorth(r.all)}</div>` : none;
      where = `<div class="cc-sec"><div class="cc-label cc-wrapl"><span>${label}</span>${helpBtn('shOpts', t.help.shOpts + '\n' + t.shRecSrc)}</div>${turnSeg}${seg}${pick}${missLine}${opts ? `<div class="cc-optlist">${opts}</div>` : ''}${ready ? '' : `<div class="cc-empty">${t.shLaterWorking}</div>`}</div>`;
    }
    return `<div class="cc-sec">${head}</div>` + switches + targets + seq + where;
  }

