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
  // The targets a battle can't be, by why (T().shMiss) as names: a line for each reason while they are few, else folded
  // away under how many they are, and opened, the reasons with their counts over the names
  const SH_MISS_LINES = 3;
  function shMissHTML(why) {
    const t = T(), n = [...why.values()].reduce((sum, names) => sum + names.length, 0), few = n <= SH_MISS_LINES;
    const lines = !few && !missOpen ? '' : Object.keys(t.shMiss).filter((k) => why.has(k)).map((k) => {
      const names = why.get(k), list = names.join(t.listSep);
      return `<div class="cc-missline">${few ? esc(t.shMissFor(list, t.shMiss[k])) : `<b>${esc(t.shMiss[k])} ·&nbsp;${names.length}</b>${esc(list)}`}</div>`;
    }).join('');
    return few ? lines : `<div class="cc-misses"><button type="button" class="cc-foldbtn" data-miss-toggle aria-expanded="${missOpen}">${ico('down')}<span>${t.shMissAll(n)}</span></button>${lines}</div>`;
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
    // The switch and the targets stand under the count in one card, so its one help button explains all three
    const names = (keys) => keys.map(itemName).join(t.listSep), eatTip = t.shEatTip(names(captureBerries().map(([k]) => k)), names(drawsOf(Object.keys(NS.CONFIG?.BUFF_BERRIES || {}))), f.top ? itemName(f.top[0]) : '');
    const steerTip = [t.shAutoTip(LAND_AHEAD), t.shAutoPickTip(LAND_AHEAD), eatTip].join('\n');
    let head = `<div class="cc-label"><span>${t.shNextLabel}</span>${helpBtn('shNext', [t.help.shNext, steerTip, t.help.shTargets].join('\n'))}</div>`;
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
    // The switches: steering as the one switch row; under it, while it is on, two small toggles: picking for you and
    // eating the berries its shinies need (which, once set on, also eats the shiny berry without steering, so it stays
    // in view then); under these, which berry it eats next, with its icon, and when. That the one working lasts is told
    // on hover
    const eat = (s, b = esc(itemName(s.key))) => (s.k === 'after' ? t.shEatAfter(b, esc(itemName(s.after))) : EAT[s.k](b, when(s.k === 'at' ? Math.max(s.n, f.w) : s.n)));
    const steer = tog('shauto', shinyAuto, t.shAuto);
    const pill = (act, on, label, tip) => `<button type="button" class="cc-ptog${on ? ' cc-on' : ''}" data-act="${act}" aria-pressed="${on}" title="${esc(tip)}">${on ? ico('check') : ''}${label}</button>`;
    let pills = shinyAuto ? pill('shautopick', shinyAutoPick, t.shAutoPick, t.shAutoPickTip(LAND_AHEAD)) : '', pillSub = '';
    if (shinyAuto || berryAuto) {
      const lasts = berryState?.k === 'lasts';
      pills += pill('shberry', shinyFed(), t.shEatShort, eatTip + (lasts ? '\n' + eat(berryState, itemName(f.top[0])) : ''));
      const eatSub = (key, line) => sub(`<img class="cc-hb" src="${esc(itemSrc(key))}" alt="">${line}`);
      if (shinyAuto) for (const s of [catchState, drawState]) if (s) pillSub += eatSub(s.key, eat(s));
      if (berryAuto && resting) pillSub += sub(t.renewRest);
      else if (berryState && !lasts) pillSub += eatSub(f.top[0], eat(berryState, berry));
    }
    // The list for the region you are in, with the shinies only another opened region gives up to its last row: the first
    // SHINY_LIST of them
    const list = shinyList(f).slice(0, SHINY_LIST);
    let seq = '';
    if (list.length) {
      // A time in a row, short enough to stay on one line: from an hour on in hours alone, the tooltip in full
      const soon = (k) => { const m = Math.max(1, Math.round(k * 60 / pace)); return m < 60 ? t.shHM(0, m) : t.shH((m / 60).toFixed(1)); };
      // What a row says of its berry, and the same in full
      const eatNote = (h) => {
        const b = berryWhen(h, f, pace), k = b.at - f.w;
        if (b.covered) return pace ? [t.shBerryLasts] : [];
        if (b.now) return [berryMiss(h, f, pace) ? t.shBerryMiss : t.shBerryNow];
        const full = t.shBerryAt(when(b.at));
        return pace && k > 0 ? [t.shBerryIn(soon(k)), full] : [full];
      };
      const bIco = (k, label) => `<img class="cc-hb" src="${esc(itemSrc(k))}" alt="${esc(label)}" title="${esc(label)}">`;
      // A row: how far away, then when it comes, or for one that needs a berry that berry and when to eat it (its tooltip
      // has both in full), then the Pokémon picked for it or, dimmed, that nothing in reach would catch it, once that is
      // worked out
      const rows = list.map((h) => {
        const k = h.n - f.w, c = choiceAt(h.n), mult = h.plain || !f.top ? 1 : +f.top[1].mult || 1;
        const [more, full] = h.plain ? [pace ? t.shAbout(soon(k)) : ''] : eatNote(h);
        const where = h.away?.length ? `<small class="cc-warn">${esc(t.shOnlyIn(h.away.map(regionName)))}</small>` : '';
        const lost = !c?.id && shRoutesDone && !shCatches(h.n, mult);
        const pk = c?.id ? `<span class="cc-picked" title="${esc((c.auto ? t.shPickedAuto : t.shPicked)(rawName(c.id)))}"><span>${nameOf(c.id)}</span><span class="cc-sp">${spr(c.id, 44, 42, true)}</span></span>`
          : lost ? `<span class="cc-nocatch" title="${esc(t.shNoCatchTip)}">${t.shNoCatch}</span>` : '';
        const bi = h.plain || !f.top ? '' : bIco(f.top[0], t.shOnlyBerry(itemName(f.top[0])));
        return `<li class="cc-qi cc-shrow${lost ? ' cc-shlost' : ''}" title="${esc([when(h.n), full].filter(Boolean).join('\n'))}"><span class="cc-shk">${t.shToGo(`<b>${num(k)}</b>`)}</span><span class="cc-tslot">${bi}</span><span class="cc-shat">${more ? `<small>${more}</small>` : ''}${where}</span>${pk}</li>`;
      }).join('');
      const state = f.active ? bIco(f.active, itemName(f.active)) + t.shBerryOn(esc(itemName(f.active)), Math.ceil(f.left / 60000)) : f.top ? bIco(f.top[0], itemName(f.top[0])) + t.shBerryHave(berry, num(have)) : '';
      seq = `<div class="cc-sec"><div class="cc-label"><span>${t.shSeqLabel}</span>${state ? `<span class="cc-meta">${state}</span>` : ''}${helpBtn('shList')}</div><ol class="cc-q cc-shlist">${rows}</ol></div>`;
    }
    const switches = `<div class="cc-shsteer">${steer}${pills ? `<div class="cc-ptogs">${pills}</div>` : ''}${pillSub}</div>`;
    // The targets in columns, each with the place it goes in, by which it is dragged to another (wireDrag), and a button
    // that drops it
    const chips = [...shinyPicks].map((id, i) => `<li class="cc-qi" data-si="${i}" title="${esc([rawName(id), shinyHeldTip(id)].filter(Boolean).join(' · '))}">${shinyPicks.size > 1 ? gripBtn(rawName(id), `<b class="cc-chip-n">${i + 1}</b>`) : ''}<span class="cc-sp">${spr(id, 44, 38, true)}</span><b>${nameOf(id)}</b><button class="cc-qx" type="button" data-shpick="${id}" aria-label="${esc(t.aRemove)}">${ico('x')}</button></li>`).join('');
    const addBtn = `<button class="cc-radd${shSearchOpen ? ' cc-in' : ''}" type="button" data-shadd aria-expanded="${shSearchOpen}">${ico('plus')}${t.shAdd}</button>`;
    const targets = `<div class="cc-shtargets"><div class="cc-shthead"><span>${t.shTargets}</span>${addBtn}</div>${chips ? `<ol class="cc-q cc-shpicks">${chips}</ol>` : ''}</div>`;
    // What a shiny can be wherever steering can still put it, one row per evolution line, to pick from: steering goes
    // for a pick alone with that shiny, and for the targets otherwise. Lines worth catching first, then the others, of
    // one region or all. Above it, the shinies to pick for: the next one, then the others in the list ahead, those only
    // a shiny berry makes shiny while one is in the bag. With the berry switch on, one is eaten for it.
    let where = '';
    const ln = aim;
    if (ln && !shRoutesDone) {
      shinyWork(shRoutes([ln, ...list.map((h) => ({ n: h.n, mult: h.plain || !f.top ? 1 : +f.top[1].mult || 1 }))]), () => true, () => { shRoutesDone = true; });
      where = `<div class="cc-sec"><div class="cc-label"><span>${t.shCanBe}</span></div><div class="cc-empty">${t.shWorking}</div></div>`;
    } else if (ln) {
      const bm = f.top ? +f.top[1].mult || 1 : 1, more = new Map();
      for (const h of [...f.ahead, ...f.away]) if (h.plain || have > 0) more.set(h.n, h.plain ? { n: h.n, mult: 1, berry: null } : { n: h.n, mult: bm, berry: f.top[0] });
      const turns = [ln, ...[...more.values()].filter((x) => x.n > ln.n).sort((a, b) => a.n - b.n)].slice(0, SHINY_LIST);
      const sel = turns.find((x) => x.n === shinyOptN) || turns[0];
      const wn = sel.n, chosen = choiceFor(wn), d = wn - wildAfterMove();
      let r = { rows: [], opts: [], ahead: [], worth: 0, pick: null, failed: true };
      // The next 24 hours join once they are worked out; until then no species is said to be out of reach
      const ready = laterReady(wn, sel.mult);
      if (!ready) { const key = laterKey(wn); shinyWork(laterSteps(wn, sel.mult), () => !laterHeld() && laterKey(wn) === key); }
      try { r = shinyRows(wn, sel.mult, ready); } catch (err) { fault('shinyRows', err); }
      // The regions to show alone, in the game's order: a row's is the one whose Shiny Pokédex it counts in, as its tag
      // says, and one counting in none has none. The region kept gives way to all while no row here is its.
      const sdx = shinyDexBy(), dexOf = new Map(r.rows.map((o) => [o, shinyDexOf(o.id, sdx)]));
      const regOf = (o) => { const x = dexOf.get(o); return x?.d ? x.key : ''; }, has = new Set(r.rows.map(regOf));
      const regs = (NS.STORY.REGIONS || []).map((x) => x.key).filter((k) => k && has.has(k));
      const only = regs.length > 1 && regs.includes(shRegion) ? shRegion : '', kept = (o) => !only || regOf(o) === only;
      const shown = r.rows.filter(kept), lead = r.rows.slice(0, r.worth).filter(kept).length;
      const pages = Math.ceil(shown.length / SHINY_REC);
      shinyOptPage = Math.max(0, Math.min(shinyOptPage, pages - 1));
      const first = shinyOptPage * SHINY_REC, pageRows = shown.slice(first, first + SHINY_REC);
      // A row, three lines of one height: the name and chance; its marks, being the region whose Shiny Pokédex it counts
      // in, the guide rank, what makes it worth catching, the berries it needs and a shiny owned; then where and when, for
      // one this battle gives only later the time and what differs then (time of day, weather, tide). A part that does
      // not fit is left out whole (.cc-optlist), so each line's title has all of it, the route included. A draw berry
      // steering does not eat says when to eat one for this battle.
      const cueName = (k) => (k === 'clear' ? t.shClear : cond(k).name), eatAt = eatSpan(pace);
      const eatWhen = wn - f.w <= eatAt ? t.shBerryNow : t.shBerryAt(when(wn - eatAt));
      // A row's clock time: another day by its short name, which the title has in full (fmtAt)
      const clock = (m, from) => { const hm = fmtAt(m, m); return fmtAt(m, from) === hm ? hm : `${t.shDay(m)} ${hm}`; };
      const rows = pageRows.map((o, i) => {
        const on = o.base === r.pick, label = on ? t.shUnchoose : t.shChoose;
        const marks = [], tips = [], put = (html, tip) => { marks.push(html); tips.push(tip); };
        const tag = (cls, tip, body) => put(`<span class="${cls}" title="${esc(tip)}">${body}</span>`, tip);
        const pic = (cls, src, tip) => put(`<img class="cc-bi${cls}" src="${esc(src)}" width="16" height="16" alt="" title="${esc(tip)}">`, tip);
        // Its region's tag is gold while that Shiny Pokédex lacks the species, its count and how many more raise the bonus
        // a step in the title; grey once it has it, and for one counting in none
        const x = dexOf.get(o), reg = x ? regionName(x.key) : '';
        if (x) tag(`cc-sdx${x.d && !x.got ? ' cc-new' : ''}`, !x.d ? t.shDexNone(reg) : x.got ? t.shDexHave(reg, x.d.n, x.d.all) : t.shDexNew(reg, x.d.n, x.d.all, x.d.need), esc(reg));
        if (o.rec) tag('cc-rk', t.shOptRec(o.rec.rank, lineDepth(o.rec.target) > lineDepth(o.id) ? rawName(o.rec.target) : ''), `${ico('medal')}${o.rec.rank}`);
        else if (o.rare) tag('cc-rk cc-rare', t.shOptRareTip(!shinyHeld(o.id)), t.shOptRare);
        // One the wild rarely gives, with its best share on hover, and a special form, with the species it is a form of
        if (o.scarce != null) tag('cc-rk cc-scarce', t.shOptScarceTip(o.scarce > 0 ? pctText(o.scarce / 100) : ''), t.shOptScarce);
        if (o.form != null) tag('cc-rk cc-form', t.shOptFormTip(rawName(o.form)), t.shOptForm);
        // One that Mega Evolves, as it is or once evolved: the game's Mega symbol, which Megas in its title
        if (o.mega) pic(' cc-mega', GAME_PX.mega, megaTip(o));
        for (const k of o.draws || []) {
          const auto = shinyAuto && shinyFed() && heldCount(k, o.ch != null ? regionOfCh(o.ch) : null) > 0, b = itemName(k);
          pic(auto ? '' : ' cc-need', itemSrc(k), auto ? (on ? t.shCatchEat(b) : t.shDrawEat(b)) : `${t.shCatchBerry(b)} · ${eatWhen}`);
        }
        const bn = o.berry ? itemName(o.berry) : '';
        if (!o.ok) pic(o.eat ? '' : ' cc-need', itemSrc(o.berry), o.eat ? (on ? t.shCatchEat(bn) : t.shDrawEat(bn)) : o.lack ? t.shCatchLack(bn) : t.shCatchBerry(bn));
        // A shiny held of it, or of its family (which evolves or breeds into it), marked plainly
        const owned = shinyHeldMark(o.id);
        if (owned) put(owned, shinyHeldTip(o.id));
        // Where and when: the place (its region before it, unless you are there) or this run's step, then what it waits
        // for and from when to when, or that a restart now lands it, or else which battles after one. A line drops its
        // last parts in the markup first: the other places, the battles of one that waits, then the region, which
        // .cc-ospot draws at the left as it runs from the right, then the end of the time
        const stay = o.stay != null, place = stay ? t.shThisRun(o.stay + 1) : chapterName(o.ch), pReg = stay ? null : regionOfCh(o.ch);
        const now = !stay && !o.at && d >= o.from && d <= o.to, more = o.places > 1 ? t.shMorePlaces(o.places - 1) : '';
        const nums = (inTip) => (stay ? '' : t.shFresh(o.from + 1, o.to + 1, inTip)), part = (s) => `<span>${s}</span>`;
        const time = o.at ? [` · ${o.keys.map((k) => (k === 'clear' ? condIcon(k, t.shClear) : condIcons([k]))).join('')}`, ` ${o.until ? clock(o.at) : t.shLaterFrom(clock(o.at))}`, o.until && `–${clock(o.until, o.at)}`]
          : now ? [` · <span class="cc-okc">${t.shFreshNow}</span>`] : stay ? [] : [` · ${nums()}`];
        const at = `<span class="cc-oat">${[esc(place), ...time].filter(Boolean).map(part).join('')}</span>${pReg && pReg !== curRegion() ? part(`${esc(regionName(pReg))} · `) : ''}`;
        const rest = [(o.at || now) && nums(), more].filter(Boolean).map((s) => part(` · ${s}`)).join('');
        const span = o.at ? (o.until ? t.shLaterSpan(fmtAt(o.at), fmtAt(o.until, o.at)) : t.shLaterFrom(fmtAt(o.at))) : '';
        const full = [...(o.at ? [...o.keys.map(cueName), span] : []), pReg && regionName(pReg), place, !stay && tr(o.step.name || ''), nums(true), now && t.shFreshNow, more].filter(Boolean).join(' · ');
        const share = t.shOptShare(pctText(o.p));
        return `${first + i === Math.max(lead, first) ? `<li class="cc-offlabel">${t.shOptOthers}</li>` : ''}<li class="cc-qi cc-ri${on ? ' cc-chosen' : ''}"><span class="cc-sp">${spr(o.id, 44, 42, true)}</span><span class="cc-qn"><b title="${esc(`${share}\n${t.shOptShareTip(rawName(o.id))}`)}"><span class="cc-nm">${nameOf(o.id)}</span>${o.target != null ? `<span class="cc-chip-n">${o.target + 1}</span>` : ''}<span class="cc-dim">${share}</span></b><small class="cc-omarks" title="${esc(tips.join('\n'))}">${marks.join('')}</small><small class="cc-owhere" title="${esc(full)}"><span class="cc-ospot">${at}</span>${rest}</small></span><button class="cc-radd cc-pick${on ? ' cc-in' : ''}" type="button" data-shchoose="${on ? chosen : o.id}" data-shn="${wn}"${!on && o.draws ? ` data-shdraw="${esc(o.draws.join(','))}"` : ''} title="${label}">${ico(on ? 'x' : 'check')}<span>${label}</span></button></li>`;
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
      // The pick shows as its row; a line names it, to cancel, while that row is on another page or not listed
      const offPage = chosen != null && !pageRows.some((o) => o.base === r.pick);
      // A pick of yours can be held (holdFor): its switch, and once on, where battles pass (Stay put, or a region and
      // then its chapter) and the League waited in, as the Battles page's region buttons
      const own = choiceAt(wn), leagues = own?.id && !own.auto ? leaguesOpen() : [], held = leagues.length > 0 && !!own.hold;
      const parks = held && dead === 'later' && !!pickLater(wn, sel.mult);
      const deadTip = parks ? t.shPickParkTip(LAND_AHEAD, leagueName(holdLeague()[0])) : t.shPickDeadTip;
      // Each target this battle cannot be anywhere in reach, by why, so steering cannot land it this time; none while the
      // battle is a pick's alone
      const why = new Map();
      if (chosen == null || (dead && !parks)) {
        for (const id of shinyPicks) {
          const k = missOf(id);
          if (k) why.set(k, [...(why.get(k) || []), rawName(id)]);
        }
      }
      let holdUi = leagues.length ? tog('shhold', held, t.shHold, t.shHoldTip(LAND_AHEAD), ` data-shn="${wn}"`) : '';
      if (held) {
        const idleSeg = (attr, items, on) => `<div class="cc-seg cc-wide cc-turns">${items.map(([k, label]) => `<button type="button" ${attr}="${esc(String(k))}"${k === on ? ' class="cc-sel"' : ''}>${esc(label)}</button>`).join('')}</div>`;
        const wild = wildChapters(), wsel = holdWild(), wreg = wsel == null ? '' : regionOfCh(wsel), lsel = (leagues.find((L) => L[0] === idleLeague) || leagues[0])[0];
        holdUi += `<div class="cc-idle"><span>${t.shIdleWild}</span>${idleSeg('data-idle-reg', [['', t.shIdleStay], ...[...new Set(wild.map(regionOfCh))].map((k) => [k, regionName(k)])], wreg)}`
          + (wsel == null ? '' : idleSeg('data-idle-wild', wild.filter((ch) => regionOfCh(ch) === wreg).map((ch) => [ch, chapterName(ch)]), wsel))
          + `<span>${t.shIdleLeague}</span>${idleSeg('data-idle-league', leagues.map((L) => [L[0], regionName(regionOfCh(L[0]))]), lsel)}</div>`;
      }
      const pick = (offPage ? sub(`${esc((choiceAt(wn)?.auto ? t.shPickedAuto : t.shPicked)(rawName(chosen)))}${dead ? ` · <b class="cc-warn">${dead === 'later' ? t.shPickWait : t.shPickDead}</b>` : ''} <button class="cc-link" type="button" data-shchoose="${chosen}" data-shn="${wn}">${t.shUnchoose}</button>`) : '')
        + (dead ? `<div class="cc-missline">${esc(t.shMissFor(rawName(chosen), t.shMiss[dead]))}</div>${sub(esc(deadTip))}` : '')
        + holdUi
        + (chosen == null ? '' : !shinyAuto ? sub(esc(t.shChoiceOff), ' cc-warn') : !shinyFed() && (sel.berry || r.rows.some((o) => o.base === r.pick && o.draws)) ? sub(esc(t.shChoiceNoEat), ' cc-warn') : '');
      const awayAt = shinyElsewhere(wn, sel.mult);
      // The title in a few words: whether anything can be caught, the berry it needs as the game's icon, and where else
      const bTip = sel.berry ? esc(t.shOnlyBerry(itemName(sel.berry))) : '';
      const label = (r.rows.length || !ready ? t.shCanBe : t.shCanBeNone) + (sel.berry ? ` <img class="cc-hb" src="${esc(itemSrc(sel.berry))}" alt="${bTip}" title="${bTip}">` : '') + (awayAt ? esc(t.shWhenAway(awayAt.map(regionName))) : '');
      // Each battle to choose by how far it is, with the time and what it needs in its tooltip.
      const turnTip = (x) => { const a = shinyElsewhere(x.n, x.mult); return [when(x.n), x.berry ? t.shOnlyBerry(itemName(x.berry)) : '', a ? t.shOnlyIn(a.map(regionName)) : ''].filter(Boolean).join(' · '); };
      // Two to a row, each the same: how far, left, then the berry it needs and a pick's check in slots kept when empty,
      // so each column lines up
      const turnSeg = turns.length > 1 ? `<div class="cc-seg cc-wide cc-turns cc-grid2">${turns.map((x) => `<button type="button" data-shopt-n="${x.n}"${x === sel ? ' class="cc-sel"' : ''} title="${esc(turnTip(x))}"><span class="cc-tl">${t.shToGo(num(x.n - f.w))}</span><span class="cc-ts">${x.berry ? `<img src="${esc(itemSrc(x.berry))}" width="14" height="14" alt="">` : ''}</span><span class="cc-ts">${choiceFor(x.n) ? ico('check') : ''}</span></button>`).join('')}</div>` : '';
      const regSeg = regs.length > 1 ? `<div class="cc-seg cc-wide cc-turns cc-quiet" role="group" aria-label="${t.shOptRegs}">${[['', t.shOptAll], ...regs.map((k) => [k, regionName(k)])].map(([k, l]) => `<button type="button" data-shopt-reg="${esc(k)}"${k === only ? ' class="cc-sel"' : ''} aria-pressed="${k === only}">${esc(l)}</button>`).join('')}</div>` : '';
      // Nothing to list says why, pointing to the other battles above when there are any
      const opts = r.rows.length ? `${regSeg}<ol class="cc-q">${rows}</ol>${pager}` : r.failed || !ready ? '' : `<div class="cc-empty">${esc(t.shNoneWhy(shinyNoneWhy(r)))}</div>`;
      where = `<div class="cc-sec"><div class="cc-label"><span>${label}</span>${helpBtn('shOpts', t.help.shOpts + '\n' + t.shRecSrc)}</div>${turnSeg}${pick}${shMissHTML(why)}${opts ? `<div class="cc-optlist">${opts}</div>` : ''}${ready ? '' : `<div class="cc-empty">${t.shLaterWorking}</div>`}</div>`;
    }
    return `<div class="cc-sec">${head}${switches}${targets}</div>` + seq + where;
  }

