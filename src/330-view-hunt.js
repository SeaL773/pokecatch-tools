  // ---------- Rendering ----------
  // A spot's place: a fixed encounter's step, or the steps a stone drops at; a lone one named like the chapter is left out
  const spotWhere = (s) => {
    if (s.st) return `${placeName(s.ch)} · ${tr(s.st.name)} · ${T().types.static}`;
    const at = (s.at || []).map((n) => tr(n)), shown = at.length === 1 && at[0] === chapterName(s.ch) ? [] : at;
    return placeName(s.ch) + (shown.length ? ' · ' + shown.join(' / ') : '');
  };
  // The same place for a row that says from when as well: a named step stands for its chapter
  const spotNear = (s) => {
    const name = s.st ? `${tr(s.st.name)} · ${T().types.static}` : (s.at || []).map((n) => tr(n)).join(' / '), reg = regionOfCh(s.ch);
    return !name ? spotWhere(s) : reg && reg !== curRegion() ? `${regionName(reg)} · ${name}` : name;
  };
  // What a fixed encounter still waits for: items, registrations or an earlier story event
  const reqText = (req) => req.map((q) => (q.item ? T().reqItem(itemName(q.item), q.have, q.need)
    : q.caught ? (q.caught.length === 1 ? T().reqFirst(rawName(q.caught[0])) : T().reqCaught(q.have, q.need)) : T().reqAfter)).join(' · ');
  // What a legend zone waits for, in the game's own words where it has them
  function zoneStateText(z, id) {
    const t = T();
    if (z.spent) return t.zoneSpent;
    if (z.lost) return t.zoneLost;
    if (z.drops?.length) {
      const names = [...new Set(z.drops.filter((m) => m.id != null).map((m) => rawName(m.id)))].join(lang === 'zh' ? '、' : ', ');
      return t.zoneDrops(names, z.drops.length) + (z.aside ? t.zoneDropsAside(t.raidWhy(z.aside.why, z.aside.p, raidMin)) : t.zoneDropsFix);
    }
    // With no team of its own, once the queue would go: what it does about it, or why it does not go this hour
    if (z.bare && (z.aside || (z.state === 'open' && z.itsWeek))) return t.zoneBare + (z.aside ? t.zoneDropsAside(t.raidWhy(z.aside.why, z.aside.p, raidMin)) : t.zoneDropsFix);
    try {
      if (z.state === 'open') return z.itsWeek ? t.zoneOpen : t.zoneForm(rawName(z.foe));
      if (z.state === 'closed') return noEmoji(LZ().whenText(z.zone));
      if (z.state === 'locked') { const p = zoneRead(() => LZ().progress(z.zone)); return p.need > 1 ? `${p.text} ${p.have}/${p.need}` : p.text; }
    } catch {}
    return z.state === 'sealed' ? t.zoneSealed : z.state === 'wait' ? t.zoneWait : t.dexWait;
  }
  // Each method has its own line of restrictions; one-time and starter choices are never presented as repeatable.
  function howText(list) {
    const t = T();
    if (!list.length) return t.dexNoRoute;
    return list.map((h) => {
      const notes = [];
      if (h.choices?.length > 1) notes.push(h.k === 'egg' ? t.howRandom(h.choices.length) : t.howChoice(h.choices.length));
      else if (h.once || h.trade) notes.push(t.howOnce);
      if (h.normalOnly) notes.push(t.howNormalOnly);
      if (h.starter?.length) notes.push(t.howStarter(h.starter.map((id) => rawName(id)).join(' / ')));
      if (h.badge && h.k !== 'drop') notes.push(t.howAfter(tr(h.badge)));
      if (h.sureShiny) notes.push(t.howShiny);
      if (h.gone) notes.push(t.howGone);
      else if (h.done) notes.push(t.howDone);
      else if (h.blocked) notes.push(t.howBlocked);
      else if (h.locked && h.k !== 'later') notes.push(t.howLocked);
      return [howMethodText(h), ...notes].join(' · ');
    }).join('； ');
  }
  function howMethodText(h) {
    const t = T(), at = () => `${placeName(h.ch)} · ${tr(h.s.name)}`;
    switch (h?.k) {
      case 'later': return t.howLater(at() + (h.s.kind === 'static' ? ` · ${t.types.static}` : ''));
      case 'gift': return t.howGift(at());
      case 'egg': return t.howEgg(at());
      case 'fossil': return t.howFossil(itemName(h.item), at());
      case 'drop': return t.howDrop(at(), [h.e.badge && t.howAfter(tr(h.e.badge)), h.e.eggs && t.howEggs(h.e.eggs), h.e.team && t.howTeam(h.e.team.map((id) => rawName(id)).join(' / ')), h.e.skies?.map((k) => cond(k).name).join(' / ')].filter(Boolean).join(' · '), lootEggShiny(h.once, h.e));
      case 'trade': return t.howTrade(tr(h.place), rawName(h.give));
      case 'casino': return t.howCasino(tr(h.name), h.price);
      case 'lays': return t.howLays(rawName(h.from));
      case 'family': return t.howFamily(rawName(h.from));
      case 'honey': return h.weather ? t.howHoneyIn(cond(h.weather).name) : t.howHoney;
      case 'daily': return t.howDaily;
      case 'hatch': return t.howHatch(rawName(h.base), h.weather.map((k) => cond(k).name).join(' / '));
      case 'plate': return t.howPlate(tr(NS.CONFIG?.UNDERGROUND?.LOOT?.PLATES?.[h.plate] || h.plate));
      case 'boss': return t.howBoss;
      case 'unique': return t.howUnique;
      case 'evolve': return t.dexEvolve(rawName(h.from)) + (h.detail ? ' · ' + h.detail : '');
      default: return dexMethodText(h) || t.dexNoRoute;
    }
  }
  // What a species or spot off now waits for: its conditions, and the end of a berry that rules it out (held); any of
  // them will do, so they stay on one line together
  const offNeed = (s) => [...[...s.when].map((k) => cond(k).name), ...(s.held ? [T().dexBerryOff(itemName(s.held))] : [])].join('\u00a0/\u00a0');
  const monCell = (s, targets) => {
    const t = T(), tgt = targets.has(s.id), got = caughtHere(s.id);
    const w = !s.on && s.when.size ? condIcons(s.when) : '', need = s.on ? '' : offNeed(s);
    const ph = s.ph ? ` · ${t.phenom} · ${t.phKinds[s.ph] || s.ph} · ${t.rare}` : s.st ? ` · ${t.types.static}` : '';
    const tip = `${rawName(s.id)} · ${got ? t.caught : inDex(s.id) ? t.dexApart : t.uncaught}${ph}${need ? ' · ' + need : ''} · ${tgt ? t.monUnset : t.monSet}`;
    return `<button class="cc-mon${tgt ? ' cc-tgt' : ''}${got ? ' cc-got' : ' cc-new'}" type="button" data-id="${s.id}" title="${esc(tip)}">${spr(s.id)}${phIcon(s.ph, 'cc-ph')}${w ? `<span class="cc-w">${w}</span>` : ''}${tgt ? `<span class="cc-badge">${ico('check')}</span>` : ''}</button>`;
  };

  // What automation follows in the current chapter; with nothing running, the chapter's targets and the queue's hits
  // here alike. The run strip draws against these targets.
  function huntFocus() {
    const mode = autoMode();
    // Item replay marks item steps; step replay goes by its step, the chapter targets still marked
    if (mode === 'items') return { kind: 'items', targets: picks, active: true };
    if (mode === 'steps') return { kind: 'steps', targets: picks, active: true };
    if (mode === 'queue') {
      // The queue's targets here, its Pokémon and the stones dropped here alike, as its runs are played out for both;
      // the lead is the entry hunted now
      const pick = stoneDue() ? queuePlan(true).pick : queuePlan().pick;
      return { kind: 'queue', targets: queueTargetsHere(ADV().chapter), active: true, lead: pick && !pick.raid ? pick.id : null };
    }
    if (mode === 'chapter') return { kind: 'chapter', targets: picks, active: true };
    return { kind: 'chapter', targets: new Set([...picks, ...queueTargetsHere(ADV().chapter)]), active: false };
  }
  function roamAwayText(id) {
    const ch = roamChapter(id);
    return ch == null ? T().roamMoving : T().roamAway(rawName(id), placeName(ch));
  }
  // This chapter's drops so far (see trackDrops), with an hourly rate once ten minutes have passed
  function dropsHTML() {
    const t = T(), g = dropGains();
    if (!g) return '';
    const min = Math.floor(g.ms / 60000);
    const reset = dropsOpen ? `<button class="cc-help" type="button" data-drops-reset title="${esc(t.dropsReset)}" aria-label="${esc(t.dropsReset)}">${ico('reset')}</button>` : '';
    const head = `<div class="cc-label"><button class="cc-foldbtn" type="button" data-drops-toggle aria-expanded="${dropsOpen}">${ico('down')}<span>${t.drops}</span><span class="cc-meta" title="${esc(t.dropsTime)}">${t.shHM(Math.floor(min / 60), min % 60)}</span></button>${reset}${helpBtn('drops')}</div>`;
    if (!dropsOpen) return `<div class="cc-sec cc-drops">${head}</div>`;
    // Amounts from 10,000 shorten to K, M or B so a tile keeps its width; the exact number is the title
    const per = (n) => (g.ms >= 10 * 60000 && n > 0 ? Math.round(n / g.ms * HOUR) : 0);
    const tiles = [
      [pxi(PX.battle, 32), g.battles, t.dropsBattles, per(g.battles)],
      [pxi(PX.ball, 32), g.caught, t.dropsCaught, 0, '', g.shiny ? `<span class="cc-warn" title="${esc(t.dropsShiny(g.shiny))}">${spark()}${num(g.shiny)}</span>` : ''],
      g.hatched ? [pxi(GAME_PX.egg, 32), g.hatched, t.dropsHatched, 0] : null,
      [pxi(PX.xp, 32), g.xp, t.dropsXp, per(g.xp), '+'],
      [pxi(PX.money, 32), g.earned, t.dropsMoney, per(g.earned), '+'],
      g.coinIn ? [pxi(PX.slots, 32), g.coinIn, esc(itemName('coin')), 0, '+'] : null,
    ].filter(Boolean).map(([icon, n, label, r, sign = '', extra = '']) => `<div class="cc-tile"><span class="cc-tico">${icon}</span><span class="cc-tv"><b><span title="${sign}${num(n)}">${sign}${big(n)}</span>${extra}</b><small>${label}</small>${r ? `<small title="${esc(t.dropsRate(num(r)))}">${t.dropsRate(big(r))}</small>` : ''}</span></div>`).join('');
    // Mega Stones first, a shiny one with the shiny mark
    const megas = g.megas.map(([key, shiny, n]) => `<span title="${esc(`${itemName(key)}${shiny ? ` · ${t.shShiny}` : ''} ×${num(n)}`)}"><img src="${esc(itemSrc(key))}" width="24" height="24" alt="">${shiny ? spark() : ''}×${big(n)}</span>`).join('');
    const items = megas + g.items.map(([id, n]) => `<span title="${esc(`${itemName(id)} ×${num(n)}`)}"><img src="${esc(itemSrc(id))}" width="24" height="24" alt="">×${big(n)}</span>`).join('');
    return `<div class="cc-sec cc-drops">${head}<div class="cc-tiles">${tiles}</div><div class="cc-items" title="${esc(t.dropsItems)}">${pxi(PX.bag, 16)}${items || `<span class="cc-dim">${t.dropsNone}</span>`}</div></div>`;
  }

  // A step shows the game's own icon: the grass, or the phenomenon shaking it (faded on an item step), the Pokémon
  // Center, the gym's badge, and from the same icon set a static encounter's and an item's, or the item itself on a step
  // that finds a set one (a one-time or quest find); a trainer is a dot
  const stepIcon = (n, ph) => {
    if (ph) return phIcon(ph, n.type === 'wild' ? 'cc-si' : 'cc-si cc-phx');
    if (n.type === 'gym') { try { const b = NS.STORY.badgeHtml(n.gym?.badge, 1, 'cc-si'); if (b) return b; } catch {} }
    if (n.type === 'item' && n.find?.item) return `<img class="cc-si cc-item" src="${esc(itemSrc(n.find.item))}" alt="">`;
    return STEP_PX[n.type] ? `<img class="cc-si" src="${STEP_PX[n.type]}" alt="">` : '<i class="cc-dot"></i>';
  };

  // In a legend's zone, an event, a league or a tower there is no run to show: who is fought there, where, the chance of
  // a Ball, the team's share of wins once worked out, and a button to its fight on Battles
  function placeCard(adv) {
    const t = T(), { zone: z, event: v, league: l, tower } = adv, tierName = (n) => t.btTier(BT_ROMAN[n - 1] || n);
    let pic = '', name = '', view = '', reg = '', key = '', where = '', how = '', odds = false;
    if (tower) {
      const run = tower.kind || 'tower', candy = run === 'candy', floor = +NS.Game.S[run]?.run?.floor || 0;
      pic = `<img src="${esc(candy ? itemSrc('rare-candy') : BT_TOWER_PIC)}" width="48" height="${candy ? 32 : 48}" alt="">`;
      name = esc(candy ? t.btCandy : t.btTower); view = 'raid';
      if (floor) where = esc(t.btTowerAt(floor));
    } else if (z) {
      const zone = LZ().get(z.id), id = z.foe ?? z.id, star = z.chroma >= 1, tier = star ? BT_CHROMA : z.mcap ? BT_MCAP : +z.elite || 0;
      pic = spr(id, 48, 46, star); name = nameOf(id); reg = zone.region || '';
      view = z.mch ? 'mega' : zone.mega || zone.wb ? 'raid' : tier ? 'elite' : 'zone';
      if (view === 'elite') key = `elite:${z.id}:${btTierKey(tier, z.chroma)}`;
      if (view === 'zone') {
        key = `zone:${z.id}`;
        odds = !z.won && !z.riddle;
      }
      where = dotted(zoneName(zone));
      how = odds ? t.placeBall(pctText(legendBall(legTries(id))), num(legTries(id))) : star ? t.btChroma(cxPct(z.id)) : z.mcap ? t.btMcap(cxPct(z.id, false)) : tier ? tierName(tier) : '';
    } else if (l) {
      const last = NS.STORY.chaptersOf(l.reg).filter((ch) => NS.STORY.CHAPTERS[ch]?.league).pop();
      pic = spr(NS.STORY.CHAPTERS[last]?.steps?.find((s) => s.kind === 'gym')?.team?.at(-1)?.[0], 48, 46);
      name = esc(t.btLeagueName(regionName(l.reg))); how = tierName(l.tier); view = 'league'; key = `league:${l.reg}:${l.tier}`;
    } else if (v.raid && !v.fete) {
      const id = NS.Raids.formOf(v.id, v.reg, v.date), f = btRaidDays().find((x) => x.reg === v.reg && x.date === v.date);
      pic = spr(id, 48, 46, true); name = nameOf(id); view = 'raid'; key = `raid:${v.reg}:${v.date}`;
      where = esc(t.btRaid(regionName(v.reg))); how = f?.tries ? t.btRaidTries(f.tries) : '';
    } else {
      const id = v.id ?? adv.battle?.enemies?.[0]?.id;
      if (!id) return '';
      pic = spr(id, 48, 46); name = nameOf(id); where = t.btTabs.raid;
    }
    const x = btRes[key]?.now, wins = x?.n ? t.placeWins(Math.round((100 * x.wins) / x.n)) : '';
    const lines = (odds ? [[where, wins], [how]] : [[where], [how, wins]]).map((a) => a.filter(Boolean).join('\u00a0· ')).filter(Boolean).map((s) => `<small>${s}</small>`).join('');
    const go = view ? `<button type="button" class="cc-radd" data-goto="battle" data-gofight="${esc([view, reg, key].join(' '))}">${t.tabBattle}${ico('right')}</button>` : '';
    return `<div class="cc-sec cc-place"><span class="cc-sp">${pic}</span><span class="cc-qn"><b>${name}</b>${lines}</span>${go}<div class="cc-sub">${t.special}</div></div>`;
  }

  // The run: where you are, its steps with the targets, the wild shiny and the replay point, and one line on the hunt
  function runCard(species, focus) {
    const t = T(), adv = ADV(), ch = adv.chapter;
    if (special(adv)) {
      let card = '';
      try { card = placeCard(adv); } catch (e) { fault('place', e); }
      return card || `<div class="cc-sec cc-empty">${t.special}</div>`;
    }
    const { kind, targets, active } = focus;
    const r = runInfo(targets);
    const items = kind === 'items' ? itemRun() : null;
    const roamHere = [...targets].some((id) => isRoamer(id) && roamChapter(id) === ch);
    const targetNow = r.last >= 0 || roamHere || species.some((s) => s.on && targets.has(s.id))
      || queue.some((e) => e.gem && targets.has(e.id) && entrySpots(e).some((s) => s.ch === ch && s.on));
    let conds = '';
    try { const p = NS.DAYTIME.phase(); conds += condIcon(p.key, condName(p.key, p.name), p.icon); } catch {}
    const wKey = weatherAt(r.nodes[r.cur], ch);
    let indoor = false;
    try { indoor = !!NS.DAYTIME.indoorNode(r.nodes[r.cur]); } catch {}
    if (wKey) { const w = weatherInfo(wKey); conds += condIcon(w.key, w.name, w.icon); } else if (indoor) conds += condIcon('indoor', t.indoor, '');
    const sh = shinyStep(adv), lg = leagueRooms(adv), off = lg ? lg.before.length : 0;
    // The replay point, counted as the strip counts its steps: across a League, as a set step is too
    const after = items ? (active && items.last >= 0 ? replayAt(items) : null) : active && targetNow ? replayAt(r) : null;
    const end = kind === 'steps' ? stepReplayAt(adv, r.nodes, lg) : after == null ? -2 : off + after;
    // The strip's tab stop: the step you are at, the last one once the run is over
    const now = off + r.cur, stop = Math.min(now, off + r.nodes.length - 1);
    const step = (i) => `role="button" tabindex="${i === stop ? 0 : -1}"${i === now ? ' aria-current="step"' : ''}`;
    const cells = r.nodes.map((n, i) => {
      const catchable = CATCH_TYPES.has(n.type) && r.pools[i].some((e) => e.on);
      const hit = items ? items.wanted(n) : r.hits[i].length > 0;
      // A phenomenon shows from the start of the run: wild (bright icon) or an item (faded icon)
      const ph = typeof n.phenom === 'string' && n.phenom ? n.phenom : null;
      const cls = `cc-n${catchable ? ' cc-catch' : ''}${hit ? ' cc-hit' : ''}${i < r.cur ? ' cc-past' : ''}${i === r.cur ? ' cc-cur' : ''}${off + i === end ? ' cc-end' : ''}`;
      // A free roamer is the node's only encounter, so its label already names any hit
      const roam = n.roamer && roamFree(n.roamer) ? ` · ${t.roamHere} · ${rawName(n.roamer)}` : '';
      const shiny = sh?.i === i ? ` · ${t.shShiny} #${sh.n}` : '';
      // On an item step, the set item it finds, else the special items it may give, with their chances
      const loot = items && n.type === 'item' && !n.find ? items.wants.filter((w) => w.loot && w.step === n.name).flatMap((w) => w.loot) : [];
      const find = n.type === 'item' && n.find?.item ? ' · ' + findText(n.find) : loot.length ? ' · ' + t.lootMay(loot.map(lootText).join(' / ')) : '';
      const tip = `${off + i + 1} · ${lg && n.type === 'gym' ? chapterName(ch) : tr(n.name || '')} · ${t.types[n.type] || n.type}${find}${ph ? ' · ' + (t.phKinds[ph] || ph) : ''}${roam}${hit && !roam && !items ? ' · ' + r.hits[i].map(targetName).join(', ') : ''}${shiny}${off + i === end ? ' · ' + t.replayAt : ''}`;
      return `<span class="${cls}" ${step(off + i)} title="${esc(tip)}">${stepIcon(n, ph)}${shiny ? spark() : ''}</span>`;
    });
    // In a League, the other members' rooms either side of this one, the steps counted across the League; a member's
    // step named after the member, as each room's is the same
    if (lg) {
      const room = (n, at, cls) => `<span class="cc-n${cls}${at === end ? ' cc-end' : ''}" ${step(at)} title="${esc(`${at + 1} · ${n.ch != null ? chapterName(n.ch) : tr(n.name || '')} · ${t.types[n.type] || n.type}${at === end ? ' · ' + t.replayAt : ''}`)}">${stepIcon(n)}</span>`;
      cells.unshift(...lg.before.map((n, i) => room(n, i, ' cc-past')));
      cells.push(...lg.after.map((n, i) => room(n, off + r.nodes.length + i, '')));
    }
    // Name the species the hunt is about (the queue's current pick, or the only target), so the line reads
    // "Suicune at step 6" even when other targets share the run
    const solo = targets.size === 1 ? [...targets][0] : null;
    const lead = focus.lead ?? solo;
    const leadAt = lead == null ? -1 : r.hits.findIndex((h, i) => i >= r.cur && h.includes(lead));
    let sum;
    if (kind === 'steps') sum = t.willReplay(end + 1);
    else if (items) {
      const left = items.last - r.cur;
      sum = !itemRoutes(ch).length ? t.itemNoRoute : items.missing ? esc(t.itemWantNone(wantText(items.wants))) : items.last < 0 ? t.itemNone : left < 0 ? t.itemDone
        : `<b>${left === 0 ? t.itemHere : t.itemLast(off + items.last + 1, left)}</b>${end >= off + r.cur ? `<span class="cc-dim"> · ${t.replayAfter(Math.min(end, off + r.nodes.length - 1) + 1)}</span>` : ''}`;
    } else if (!targets.size) sum = '';
    else if (!targetNow) sum = solo != null && isRoamer(solo) ? esc(roamAwayText(solo)) : t.noneChapter;
    else if (r.last < 0) sum = solo != null && isRoamer(solo) ? t.roamNotRun(nameOf(solo)) : onlyPhenom(species, targets) ? t.noPhenom : t.noneAhead;
    else if (r.last < r.cur) sum = t.noneAhead;
    else {
      const named = leadAt >= r.cur, at = named ? leadAt : r.last, left = at - r.cur, name = named ? (queueGem(lead) ? esc(targetName(lead)) : nameOf(lead)) : null;
      // The queue's next hit is in the status bar already: only the replay point here
      if (kind === 'queue' && active && named) sum = end >= off + r.cur ? t.replayAfter(Math.min(end, off + r.nodes.length - 1) + 1) : '';
      else sum = `<b>${left === 0 ? (name ? t.hereName(name) : t.lastHere) : name ? t.atName(name, off + at + 1, left) : t.last(off + at + 1, left)}</b>`;
      if (end >= off + r.cur && !(kind === 'queue' && active && named)) sum += `<span class="cc-dim"> · ${t.replayAfter(Math.min(end, off + r.nodes.length - 1) + 1)}</span>`;
    }
    // Rows of at most 15 steps, 10 on a phone, whose steps a finger has to hit, a multiple of 5 each, so a long chapter
    // wraps and every row starts on a labelled step
    const len = cells.length, max = matchMedia(PHONE).matches ? 10 : 15, per = len <= max ? Math.max(1, len) : Math.ceil(len / Math.ceil(len / max) / 5) * 5;
    let route = '';
    for (let a = 0; a < len; a += per) {
      const ticks = cells.slice(a, a + per).map((_, j) => `<span>${j === 0 || (a + j + 1) % 5 === 0 ? a + j + 1 : ''}</span>`).join('');
      route += `<div class="cc-route">${cells.slice(a, a + per).join('')}</div><div class="cc-ticks" aria-hidden="true">${ticks}</div>`;
    }
    // A queued stone this chapter's Mega Raid gives: when the raid is up, marked while it is (it is entered from the map,
    // not met on a step)
    let raid = '';
    if (kind === 'queue') {
      const byGem = new Map();
      for (const e of pendingQueue()) {
        if (!e.gem || !regionOpen(e.reg) || raidLeft(e.gem, !!e.shiny) == null) continue;
        let at = null;
        try { at = MC().chapterOf(e.gem); } catch {}
        if (at === ch) byGem.set(e.gem, [...(byGem.get(e.gem) || []), qName(e)]);
      }
      for (const [gem, names] of byGem) {
        const st = raidState(gem), skip = raidSkipped(gem), when = esc(raidWhen(st, zoneRun?.raid === gem && ownZone(adv), skip));
        raid += `<div class="cc-sum">${t.raidHere(esc(names.join(t.listSep)), st.k === 'now' && !skip ? `<b>${when}</b>` : when)}</div>`;
      }
    }
    return `<div class="cc-sec cc-run"><div class="cc-where"><span class="cc-ch">${esc(chapterName(ch))}</span><span class="cc-conds">${conds}</span><span class="cc-stepn">${off + r.cur + 1}<small>/${len}</small></span>${helpBtn('route')}</div>
<div class="cc-routes" role="group" aria-label="${esc(chapterName(ch))}" style="--n:${per}">${route}</div>${sum ? `<div class="cc-sum">${sum}</div>` : ''}${raid}</div>`;
  }
  const speciesHere = () => { const adv = ADV(); return special(adv) ? [] : chapterSpecies(adv.chapter); };

  function chapterHTML() {
    const t = T(), species = speciesHere();
    const card = runCard(species, huntFocus());
    if (special(ADV())) return card;
    if (!species.length) return card + previewHTML() + dropsHTML();
    const now = species.filter((s) => s.on), off = species.filter((s) => !s.on), n = species.filter((s) => picks.has(s.id)).length;
    const cells = (list) => list.map((s) => monCell(s, picks)).join('');
    const mons = monsOpen ? `\n<div class="cc-mons">${cells(now)}</div>${off.length ? `<div class="cc-offlabel">${t.other}</div><div class="cc-mons cc-off">${cells(off)}</div>` : ''}` : '';
    return card + `<div class="cc-sec"><div class="cc-label"><button class="cc-foldbtn" type="button" data-mons-toggle aria-expanded="${monsOpen}">${ico('down')}<span>${t.secMons}</span>${n ? `<span class="cc-meta">${t.nTargets(n)}</span>` : ''}</button>${helpBtn('mons')}</div>${mons}</div>` + previewHTML() + dropsHTML();
  }
  // The chapters after the furthest reached (chapterPreview), a few lines each: the gym leader and level cap, the
  // leader's team, the species met there first (how often, as the Pokédex says it), gifts and their choices, fixed
  // encounters, trades, items found and eggs
  function previewHTML() {
    const t = T(), list = previewChapters();
    if (!list.length) return '';
    const pic = (id, tip, extra = '') => `<span class="cc-pic" title="${esc(tip)}">${spr(id)}${extra}</span>`;
    const img = (k) => `<img src="${esc(itemSrc(k))}" width="24" height="24" alt="" title="${esc(itemName(k))}">`;
    const row = (label, items) => (items.length ? `<div class="cc-pvr"><span class="cc-btl">${label}</span><span class="cc-pvs">${items.join('')}</span></div>` : '');
    const often = (id, s) => {
      const r = s ? shownRate(s) : 0, n = r > 0 ? Math.max(1, Math.round(1 / r)) : 0;
      return `<span class="cc-pvm">${pic(id, rawName(id) + (s ? rateText(s) : ''))}${n ? `<small>${esc(t.pvEvery(n))}</small>` : ''}</span>`;
    };
    const blocks = list.map((ch) => {
      let p;
      try { p = chapterPreview(ch); } catch { return ''; }
      const g = p.gym, head = `<div class="cc-pvh"><b>${esc(placeName(ch))}</b>${g ? `<small>${esc(`${tr(g.leader)} · ${t.btCapLv(g.cap)}`)}</small>` : ''}</div>`;
      return `<div class="cc-pv">${head}${row(t.pvGym, g ? g.team.map(([id, lv]) => pic(id, `${rawName(id)} Lv.${lv}`, `<i class="cc-lvb">${lv}</i>`)) : [])}`
        + row(t.pvNew, [...p.fresh.slice(0, PREVIEW_NEW).map((x) => often(x.id, x.spot)), ...(p.fresh.length > PREVIEW_NEW ? [`<span class="cc-pvm" title="${esc(p.fresh.slice(PREVIEW_NEW).map((x) => rawName(x.id)).join(lang === 'zh' ? '、' : ', '))}"><small>${esc(t.pvMore(p.fresh.length - PREVIEW_NEW))}</small></span>`] : [])])
        + row(t.pvGift, p.gifts.map((x) => { const k = x.choices.length + x.items.length; return `<span class="cc-pvm">${x.choices.map((id) => pic(id, rawName(id))).join('')}${x.items.map(img).join('')}${[k > 1 ? t.pvPick(k) : '', x.taken ? t.pvTaken : ''].filter(Boolean).map((s) => `<small>${esc(s)}</small>`).join('')}</span>`; }))
        + row(t.pvStatic, p.statics.map((x) => often(x.id, x.spot)))
        + row(t.pvTrade, p.trades.map((x) => `<span class="cc-pvm">${x.item ? img(x.item) : pic(x.give, rawName(x.give))}<small>→</small>${pic(x.id, rawName(x.id))}</span>`))
        + row(t.pvItems, p.items.map((k) => `<span class="cc-pvm">${img(k)}</span>`))
        + row(t.pvEggs, p.eggs.map((x) => `<span class="cc-pvm">${x.ids.map((id) => pic(id, rawName(id))).join('')}${x.ids.length > 1 ? `<small>${esc(t.pvRandom)}</small>` : ''}</span>`)) + '</div>';
    }).join('');
    return `<div class="cc-sec"><div class="cc-label"><span>${t.pvTitle}</span></div>${blocks}</div>`;
  }

  // The hunt tab: the auto card, the queue (its Pokémon and Mega Stones, top first), the berries, the least win rate
  // for raids and legend zones while the queue has one, and the roaming legendaries to add to it. The run is on 本章.
  function huntHTML() {
    normQueue();
    const left = queue.filter((e) => !isDone(e)), boss = left.some((e) => e.cx || (!e.gem && zoneFor(e.id))), fights = boss || left.some((e) => e.gem);
    return `${autoCardHTML()}${queueCard()}${berryCard()}${fights ? `<div class="cc-sec">${raidMinHTML()}${boss ? burnHTML() : ''}</div>` : ''}${roamCard()}`;
  }
  // The queue, top first, reordered by drag: a Pokémon where it can be caught, a Mega Stone where it drops and when its
  // chapter's Mega Raid comes up; the one being hunted marked
  function queueCard() {
    const t = T(), left = queue.filter((e) => !isDone(e)).length;
    const sort = left > 1 ? `<button type="button" class="cc-radd" data-qsort title="${esc(t.qSortTip)}">${t.qSort}</button>` : '';
    const head = `<div class="cc-label"><span>${t.secQueue}${left ? `<b class="cc-count">${left}</b>` : ''}</span>${helpBtn('queue')}${sort}</div>`;
    // A caught entry stays in the queue unseen: for good once caught while queued (got), else pending again when that
    // Pokémon is lost
    if (!left) return `<div class="cc-sec">${head}<div class="cc-empty"><span>${queue.length ? t.qCaught : t.qEmpty}</span><button class="cc-link" type="button" data-goto="dex" data-goview="mons">${ico('plus')}${t.qToDex}</button></div></div>`;
    const plan = queuePlan(), stones = queuePlan(true), due = stoneDue();
    const pick = qauto && !due ? plan.pick : null, gemPick = due ? stones.pick : null;
    const rows = queue.map((e, qi) => (isDone(e) ? '' : e.gem ? stoneRow(e, qi, stones, gemPick) : e.cx ? cxRow(e, qi, pick) : queueRow(e, qi, plan, pick))).join('');
    return `<div class="cc-sec">${head}<ol class="cc-q">${rows}</ol></div>`;
  }
  // The queue's target berry switch, with what it does now under it
  function huntBerryHTML() {
    const t = T(), B = NS.CONFIG?.BUFF_BERRIES || {}, keys = Object.keys(B).filter((k) => B[k]?.family === 'rare');
    if (!keys.length) return '';
    const s = huntBerry ? huntState : null, b = s?.key ? esc(itemName(s.key)) : '';
    const rate = (n) => (n > 0 ? t.qRate(Math.max(1, Math.round(runCost(s.upto) / n)), false) : t.qEatNever);
    const say = { soon: () => t.qEatSoon(b, rate(s.from), rate(s.to)), renew: () => t.qEatRenew(b), on: () => t.qEatOn(b, s.m), out: () => t.qEatOut(b, s.m),
      none: () => t.qEatNone(b), nohelp: () => t.qEatNoHelp, failed: () => t.qEatFailed(b), nobag: () => t.shEatNoBag(), wait: () => t.qEatWait, skip: () => t.qEatSkip }[s?.k];
    const names = keys.map((k) => itemName(k)).join(lang === 'zh' ? '、' : ', ');
    return tog('qberry', huntBerry, t.qEat, t.qEatTip(names)) + (say ? `<div class="cc-sub">${say()}</div>` : '');
  }
  // The queue's capture berry switch for a legend, with the Ball it goes for and what it does now under it
  function legBerryHTML() {
    const t = T(), keys = captureBerries().map(([k]) => k);
    if (!keys.length) return '';
    const s = legBerry ? legState : null, b = s?.key ? itemName(s.key) : '', n = s?.id != null ? qName(s) : '';
    const say = { at: () => t.legAt(n, b, s.ball, s.plain), soon: () => t.legSoon(n, b, s.ball, s.plain), on: () => t.legOn(n, b, s.ball, s.plain),
      nohelp: () => t.legNoHelp(n), failed: () => t.qEatFailed(b), nobag: () => t.renewNoBag(b), skip: () => t.legSkip }[s?.k];
    return tog('legberry', legBerry, t.legBerry, t.legBerryTip(keys.map((k) => itemName(k)).join(lang === 'zh' ? '、' : ', '))) + (say ? `<div class="cc-sub">${esc(say())}</div>` : '');
  }
  // The berries: the queue's target berry switch, then a button for each of the game's buff berries, lit while kept
  // working, the one working marked with its time left (its state on hover); under them the hours they are to have left
  // at the least, and what is due
  function berryCard() {
    const t = T(), B = NS.CONFIG?.BUFF_BERRIES || {}, keys = Object.keys(B).filter(keyLike);
    if (!keys.length) return '';
    const chips = keys.map((k) => {
      const on = renewKeys.has(k), left = berryKeyLeft(k), m = Math.ceil(left / 60000);
      const tip = [itemName(k), left > 0 ? t.renewLeft(m) : t.renewOff, t.renewHave(heldCount(k))].join(' · ');
      const cls = [on && 'cc-sel', left > 0 && 'cc-on'].filter(Boolean).join(' ');
      const badge = left > 0 ? `<i>${m < 60 ? `${m}m` : `${Math.floor(m / 60)}h`}</i>` : '';
      return `<button type="button" data-renew="${k}"${cls ? ` class="${cls}"` : ''} aria-pressed="${on}" title="${esc(tip)}"><img src="${esc(itemSrc(k))}" width="24" height="24" alt="${esc(itemName(k))}">${badge}</button>`;
    }).join('');
    const s = renewState, b = s?.key ? esc(itemName(s.key)) : '';
    const note = resting ? t.renewRest : !s ? '' : s.k === 'place' ? t.renewPlace : s.k === 'soon' ? (s.start ? t.keepStart(b) : t.renewSoon(b)) : s.k === 'none' ? t.renewNone(b) : s.k === 'nobag' ? t.renewNoBag(b) : t.renewFailed(b);
    const least = `<div class="cc-poprow"><span title="${esc(t.renewMinTip)}">${t.renewMin}</span><span><input class="cc-num" type="number" min="0" max="${renewMost()}" inputmode="numeric" data-renew-min value="${renewMin}" title="${esc(t.renewMinTip)}"><span class="cc-dim">${t.renewHrs}</span></span></div>`;
    return `<div class="cc-sec"><div class="cc-label"><span>${t.secBerries}</span>${helpBtn('berries')}</div>${huntBerryHTML()}${legBerryHTML()}<div class="cc-sub">${t.keepBerries}</div><div class="cc-renew">${chips}</div>${least}${note ? `<div class="cc-sub">${note}</div>` : ''}</div>`;
  }
  // A row's line, broken between its parts where each fits on one: a mark before the first, after the last the icons of
  // what it waits for, so every line starts with its words
  const partsHTML = (text, icons = '', mark = '') => text.split(' · ').map((x, i, all) => `<span class="cc-part">${i ? '' : mark}${esc(x)}${i < all.length - 1 ? ' ·' : icons}</span>`).join(' ');
  // Where a spot off now is and from when it is on (at), with the icons of what it waits for; when the next FAR days have
  // none of that, so, and its name too
  const offParts = (sp, at, note = '') => (at ? partsHTML(`${spotNear(sp)}${note} · ${at}`, phIcon(sp.ph) + condIcons(sp.when))
    : sp.when.size ? partsHTML(`${spotNear(sp)}${note} · ${T().qNoneFar(FAR)}`, condNamed(sp.when) + phIcon(sp.ph)) : partsHTML(spotWhere(sp) + note, phIcon(sp.ph)));
  // A row of the queue: its name over one line, where and from when, and the figure at its right
  const queueLi = (qi, { name, pic, line, tip, cls = '', tally = '' }) => `<li class="cc-qi${cls}" data-qi="${qi}" title="${esc(tip)}">${gripBtn(name)}${pic}
<span class="cc-qn"><b>${esc(name)}</b>${line}</span><span class="cc-end">${tally}<button class="cc-qx" type="button" data-qdel="${qi}" aria-label="${esc(T().aRemove)}">${ico('x')}</button></span></li>`;
  function queueRow(e, qi, plan, pick) {
    const t = T(), id = e.id, mine = !!pick && pick.id === id && pick.reg === e.reg;
    let line, cls = '', tip = regionName(e.reg), tally = '';
    if (!regionOpen(e.reg)) { line = `<small>${esc(regionName(e.reg))}</small>`; tip = t.qRegionLocked(regionName(e.reg)); }
    else if (zoneFor(id)) {
      // A legend zone: where it is and what the game says it waits for
      const z = zoneInfo(id), where = zoneName(z.zone), burn = mine ? burnRowText(id, false) : null;
      if (mine) {
        line = `<small class="cc-hunt">${ico('play')}${esc(burn || where)}</small>`; cls = ' cc-active';
        tip = burn ? `${t.dexZone(where)} · ${burn}` : ownZone(ADV()) ? t.qZoneIn(rawName(id), where) : t.qZoneGo(rawName(id), where);
      } else {
        const state = zoneStateText(z, id);
        line = `<small${z.open ? ' class="cc-ok"' : ''}>${esc(where)} · ${esc(state)}</small>`; tip = `${t.dexZone(where)} · ${state}`;
      }
    } else {
      const spots = plan.idx.get(qKey(e)) || [];
      const on = spots.filter((r) => r.on).sort((a, b) => spotRate(b) - spotRate(a));
      if (mine) {
        const sp = spots.find((r) => r.ch === pick.ch), where = pick.ch == null ? t.roamMoving : sp ? spotWhere(sp) : placeName(pick.ch);
        line = `<small class="cc-wrap cc-hunt">${partsHTML(where, phIcon(pick.ph), ico('play'))}</small>`; cls = ' cc-active'; tally = everyHTML(sp);
        tip = (pick.ph ? t.qPhenom(t.phKinds[pick.ph] || pick.ph, where) : pick.ch == null ? t.qRoamMoving(rawName(id)) : t.qActive(where)) + rateText(sp);
      } else if (on.length) {
        const where = spotWhere(on[0]);
        line = `<small class="cc-wrap cc-ok">${partsHTML(where, phIcon(on[0].ph))}</small>`; tally = everyHTML(on[0]);
        tip = (on[0].ph ? t.qPhenom(t.phKinds[on[0].ph] || on[0].ph, where) : t.qNow(where)) + rateText(on[0]);
      } else if (spots.length) {
        // Not now: the spot where it comes first within FAR days, and from when; else what a fixed encounter waits for
        const next = entryNext(e, spots), sp = next?.spot || spots.find((s) => !s.req) || spots[0], where = spotWhere(sp), at = next ? dayAt(next.at) : '';
        if (!next && sp.req) { const need = reqText(sp.req); line = `<small class="cc-wrap">${partsHTML(`${need} · ${where}`)}</small>`; tip = `${need} · ${where}`; }
        else {
          const need = offNeed(sp);
          line = `<small class="cc-wrap">${offParts(sp, at)}</small>`; tally = everyHTML(sp);
          tip = (next ? t.qNeedAt(need, where, at) : `${t.qNeed(need, where)} · ${t.qNotFar(FAR)}`) + rateText(sp);
        }
      } else if (isRoamer(id) && roamInfo(id).unlocked) { line = `<small>${t.roamMoving}</small>`; tip = t.roamMoving; }
      else { line = '<small>—</small>'; tip = t.qNowhere; }
    }
    return queueLi(qi, { name: rawName(id), pic: `<span class="cc-sp">${spr(id)}</span>`, line, tip, cls, tally });
  }
  // A ✦ or capture step in the queue: its zone and its chance a win, the Balls thrown there at its right; shut, when it
  // opens; set aside, why
  function cxRow(e, qi, pick) {
    const t = T(), id = e.id, cap = !!e.cap, z = LZ()?.get(id), pct = cxPct(id, !cap), where = z ? zoneName(z) : '', name = qName(e);
    const here = !!zoneRun?.cx && zoneRun.zone === id && !!zoneRun.cap === cap && ownZone(ADV()), thrown = num(cxTries(id, cap));
    let line, cls = '', tip, tally = '';
    if (!regionOpen(e.reg)) { line = `<small>${esc(regionName(e.reg))}</small>`; tip = t.qRegionLocked(regionName(e.reg)); }
    else {
      const mine = here || (!!pick?.cx && pick.id === id && !!pick.cap === cap), skip = !mine && cxSkipped(id), open = mine || cxOpen(id, cap), next = open ? null : cxNext(id, cap);
      const note = skip ? t.zoneDropsAside(t.raidWhy(skip.why, skip.p, raidMin)) : open ? '' : ` · ${next != null ? t.cxOpens(dayAt(next)) : z?.mega || z?.wb ? t.cxUnsaid : t.qNotFar(FAR)}`;
      const burn = mine ? burnRowText(id, true, cap) : null;
      line = `<small class="cc-wrap${mine ? ' cc-hunt' : open && !skip ? ' cc-ok' : ''}">${partsHTML(burn || `${where} · ${(cap ? t.btMcap : t.btChroma)(pct)}${note}`, '', mine ? ico('play') : '')}</small>`;
      tip = burn ? `${where} · ${burn}` : mine && !here ? t.qZoneGo(name, where) : t.cxIn(cap, name, where, pct, thrown) + note;
      if (mine) cls = ' cc-active';
      tally = tallyHTML(t.cxTries, thrown);
    }
    return queueLi(qi, { name, pic: `<span class="cc-sp">${spr(cap ? id : cxFoe(id), 44, 42, !cap)}</span>`, line, tip, cls, tally });
  }
  // The least share of wins a chapter's Mega Raid's best team needs for the queue to go in
  function raidMinHTML() {
    const t = T();
    return `<div class="cc-poprow"><span title="${esc(t.raidMinTip)}">${t.raidMin}</span><span><input class="cc-num cc-pct" type="number" min="5" max="95" step="5" inputmode="numeric" data-raid-min value="${raidMin}" title="${esc(t.raidMinTip)}"><span class="cc-dim">%</span></span></div>`;
  }
  // A stone in the queue: where and when it drops or is found, or when its chapter's Mega Raid comes up; at its right the
  // wins or tries still to go for it; the one being had marked. The game gives each stone one of the three ways.
  function stoneRow(e, qi, plan, pick) {
    const t = T(), { id, gem } = e, shiny = !!e.shiny, mine = !!pick && pick.gem === gem && !!pick.shiny === shiny;
    let line = '<small>—</small>', tip = t.qNowhere, active = false, tally = '';
    const say = (text, { cls = '', icons = '', mark = '' } = {}) => { line = `<small class="cc-wrap${cls}">${partsHTML(text, icons, mark)}</small>`; };
    const p = spotOf(gem), r = raidOf(gem), st = r && raidGives(gem, shiny) ? raidState(gem) : null;
    if (!regionOpen(e.reg)) { say(regionName(e.reg)); tip = t.qRegionLocked(regionName(e.reg)); }
    else if (!dropsOn()) { tip = p ? t.qSpotLocked : t.qDropLocked; say(tip); }
    else if (st) {
      const n = raidLeft(gem, shiny), skip = raidSkipped(gem), here = (mine && !!pick.raid) || (zoneRun?.raid === gem && ownZone(ADV()));
      const text = `${t.raidShort} · ${raidWhen(st, here, skip)}`;
      say(text, { cls: here ? ' cc-hunt' : st.k === 'now' && !skip ? ' cc-ok' : '', icons: r.when ? condIcons([r.when]) : '', mark: here ? ico('play') : '' });
      tip = `${raidWhere(r, st)} · ${text}`; active = here;
      if (n != null) { tally = tallyHTML(t.raidDrop, num(n)); tip += ` · ${tallyText(t.raidDrop, num(n))}`; }
    } else {
      const d = dropOf(gem), spots = plan.idx.get(qKey(e)) || [];
      // The wins (a drop, on average where hordes roll more than once) or tries (a spot) still to go; at a spot, one found
      // waits to be picked up
      const win = d ? dropWins(gem, shiny) : null, n = d ? win?.n ?? null : p ? spotLeft(gem, shiny) : null;
      // Between two tries at a spot, the battles still to start before a run built there tries again
      const gap = p && n ? spotGap(gem) : 0, note = p && n === 0 ? ` · ${t.qSpotWaits}` : gap ? ` · ${t.qSpotGap(num(gap))}` : '';
      const winsTip = n == null ? '' : ` · ${d ? t.qDropTip(num(n), d.fam.map((f) => rawName(f)).join(lang === 'zh' ? '或' : ' or '), win.about) : n ? t.qTriesTip(num(n), num(+NS.Mega?.SPOT_GAP || 0)) : t.qSpotWaitsTip(tr(spotStep(p)))}`;
      const rate = (sp) => (d ? rateText(sp) : '');
      if (n) tally = tallyHTML(d ? t.qDropLeft(win.about) : t.qTriesLeft, num(n));
      if (p && !spots.length && spotWaiting(gem) === undefined && !spotTeamOk(p)) {
        // No run there tries until the team holds what the spot lists: that, and what else it waits for, so the team is
        // not changed for nothing: whether it holds now, from when it does, or that the next FAR days have none of it.
        // The battles left between two tries (note) are told on hover, so the row stays short
        const need = t.qSpotTeam(tr(spotStep(p)), p.team.map((x) => rawName(x)).join(t.listSep)), there = spotPlaces(gem, spotRegion(p), true);
        const on = there.some((s) => s.on), next = on ? null : entryNext(e, there), sp = next?.spot || there[0], at = next ? dayAt(next.at) : '';
        const wants = on ? (p.when ? [p.when] : []) : [...(sp?.when || [])];
        say(need + (wants.length ? ` · ${on ? t.qMetNow : at || t.qNoneFar(FAR)}` : ''), { icons: condNamed(wants) });
        tip = (!wants.length ? need : on ? `${need} · ${t.qMetNow} ${cond(p.when).name}` : next ? t.qNeedAt(offNeed(sp), need, at) : `${t.qNeed(offNeed(sp), need)} · ${t.qNotFar(FAR)}`) + note + winsTip;
      } else if ((d || p) && spots.length) {
        const on = spots.filter((r) => r.on).sort((a, b) => spotRate(b) - spotRate(a));
        if (mine && !pick.raid) {
          const sp = spots.find((r) => r.ch === pick.ch), where = sp ? spotWhere(sp) : placeName(pick.ch);
          say(where + note, { cls: ' cc-hunt', mark: ico('play') }); tip = t.qFarmActive(where) + rate(sp) + winsTip; active = true;
        } else if (on.length) {
          const where = spotWhere(on[0]);
          say(where + note, { cls: ' cc-ok' }); tip = (d ? t.qFarmNow : t.qTryNow)(where) + rate(on[0]) + winsTip;
        } else {
          const next = entryNext(e, spots), sp = next?.spot || spots[0], where = spotWhere(sp), at = next ? dayAt(next.at) : '', need = offNeed(sp);
          line = `<small class="cc-wrap">${offParts(sp, at, note)}</small>`;
          tip = (next ? t.qNeedAt(need, where, at) : `${t.qNeed(need, where)} · ${t.qNotFar(FAR)}`) + winsTip;
        }
      }
    }
    const pic = `<span class="cc-sp cc-gemsp">${spr(id, 44, 42, shiny)}<img class="cc-gem" src="${esc(itemSrc(gem))}" alt=""></span>`;
    return queueLi(qi, { name: qName(e), pic, line, tip, cls: active ? ' cc-active' : '', tally });
  }
  const raidWhere = (r, st) => [Number.isInteger(st.ch) && st.ch >= 0 ? placeName(st.ch) : '', tr(r.at?.[0] || r.chapter || ''), r.when ? cond(r.when).name : ''].filter(Boolean).join(' · ');
  // The roaming legendaries still free, two to a row (one where English names stand beside a queue button): where each
  // is, green where you can meet it now, and a button that adds it to the queue, which hunts it. How long they stay is
  // said once beside the title while it is the same for all, as is that every one is between places. Once all are
  // caught there is no card
  function roamCard() {
    const t = T(), all = roamList(), list = all.filter((r) => !r.caught);
    if (all.length && !list.length) return '';
    const label = (meta = '') => `<div class="cc-label"><span>${t.secRoam}</span>${meta ? `<span class="cc-meta">${esc(meta)}</span>` : ''}${helpBtn('roam')}</div>`;
    if (!list.length) return `<div class="cc-sec">${label()}<div class="cc-empty">${t.roamNone}</div></div>`;
    const hunting = qauto && !stoneDue() ? queuePlan().pick?.id : null;
    const mins = list.map((r) => roamMins(r.at)), times = [...new Set(mins.filter((m) => m != null))];
    const rows = list.map((r, i) => {
      const active = hunting === r.id, m = mins[i], cls = active ? ' class="cc-hunt"' : m != null && roamChapter(r.id) != null ? ' class="cc-ok"' : '';
      // A place in another region has that region beside the name: both on one line are too long; each row as many lines
      const at = m != null ? placeName(r.at.ch) : '', near = m != null ? chapterName(r.at.ch) : '', apart = at !== near;
      const reg = apart ? ` <span class="cc-dim">${esc(at.slice(0, -near.length - 3))}</span>` : '', line = m != null ? dotted(apart ? near : at) : times.length ? t.roamMoving : '';
      const sub = (line || active ? `<small${cls}>${active ? ico('play') : ''}${line}</small>` : '') + (times.length > 1 ? `<small>${m != null ? t.roamLeft(m) : '&nbsp;'}</small>` : '');
      return `<li class="cc-qi cc-ri${active ? ' cc-active' : ''}" title="${esc(m != null ? t.roamAt(at, m) : t.roamMoving)}"><span class="cc-sp">${spr(r.id)}</span><span class="cc-qn"><b>${nameOf(r.id)}${reg}</b>${sub}</span>${queueBtn(r.id)}</li>`;
    }).join('');
    return `<div class="cc-sec">${label(!times.length ? t.roamMoving : times.length === 1 ? t.roamIn(times[0]) : '')}<ol class="cc-q cc-roams${lang !== 'zh' ? ' cc-long' : ''}">${rows}</ol></div>`;
  }

