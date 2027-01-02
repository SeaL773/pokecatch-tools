  // Battles: each fight with the chance of the team the game sends now and of the best team found, worked out on demand
  // Why the game leaves one of the team held out of the fight, next to those it sends: one of each kind, a pair it keeps
  // apart, one legendary in Elite, or the region's rule
  function btCutWhy(f, sent, u) {
    const G = NS.Game, t = T();
    try {
      const m = G.getMon(u), with_ = sent.map((k) => G.getMon(k)).filter(Boolean);
      if (m && btCan(f, m) && f.kind !== 'gym') {
        if (G.isMegaMon(m) && with_.some((k) => G.isMegaMon(k))) return t.btCutMega;
        if (with_.some((k) => G.speciesOf(k) === G.speciesOf(m))) return t.btCutKind;
        const pair = with_.find((k) => G.teamApart(m, k));
        if (pair) return t.btCutApart(rawName(pair.id));
        if ((f.kind === 'elite' || f.kind === 'mraid' || f.kind === 'league') && G.isLegend(m.id)) return t.btCutLegend;
      }
    } catch {}
    return t.btCutHere;
  }
  // A team's Pokémon; those the game leaves out of the fight (cut, each with why) faded, and why on hover, as is whose a
  // borrowed one is; then any more given (a raid's allies)
  function btTeamHTML(uids, cut = null, more = '') {
    const t = T();
    return `<span class="cc-ugsp">${uids.map((u) => [u, btMon(u)]).filter(([, m]) => m).map(([u, m]) => {
      const out = !NS.Game.getMon(u), why = cut?.get(u);
      return sprRank(m, why ? 'cc-btcut' : out ? 'cc-btout' : '', why ? t.btCutNote(rawName(m.id), why) : out ? t.btAwayTag : m.lent ? t.btLentTag(lentBy(m)) : '');
    }).join('')}${more}</span>`;
  }
  // A raid's allies, after your two: those each friend lends, then each trainer's, set apart, with whose they are on hover
  const btAlliesHTML = (groups) => groups.map((g) => g.mons.map((m, i) => sprRank(m, i ? '' : 'cc-btsep', g.friend ? T().btLentTag(String(g.name).split('#')[0]) : g.name)).join('')).join('');
  // A story step's trainer (a gym leader, a chapter boss, a challenger) as the game draws them, from its own assets
  const btTrainerSrc = (s) => (/^[\w-]+$/.test(s?.sprite || '') ? `assets/trainers/${s.sprite}.png` : '');
  const BT_TOWER_PIC = 'assets/trainers/anabel.png';   // Anabel, a Tower Tycoon
  // An Event page fight whose day the game has not loaded yet; the tab says once which page to open
  const btUnloaded = (f) => (btDaily(f) && !f.day) || (f.kind === 'raid' && !f.ready);
  // Of a team, those out on an expedition and when they are back: the last of their expeditions to end, or back already
  function btAwayNote(uids) {
    const t = T(), out = uids.filter(btAwaySlot);
    if (!out.length) return '';
    const names = out.map((u) => rawName(btMon(u).id)).join(lang === 'zh' ? '、' : ', '), now = NS.Game.time();
    let ms = -1;
    for (const s of new Set(out.map(btAwaySlot))) {
      let p = null;
      try { p = NS.Underground.progress(s); } catch {}
      if (!p?.done) ms = Math.max(ms, (+s.end || 0) - now);
    }
    return ms < 0 ? t.btAwayBack(names) : t.btAwayIn(names, ugHM(ms));
  }
  // A team's result: its chance to win, with the time a win takes under it (for a raid, the turns the boss held; for a
  // team that never wins, how far it gets): of teams winning as often the faster is picked, which a best with fewer
  // Pokémon than the team in place shows. For the Pokéblock boss the step the boss is raised to, for the Candy Factory
  // the floor reached on average, and for Arceus the damage. Hovering tells the rest: the runs won, the boss's last bar
  // and the Pokéblocks it brings, the furthest floor, Arceus's spread; and any more given (what a catch adds). The runs a
  // chance is of stand over it, beside the row's label, as a few runs leave it some way off.
  function btScoreHTML(f, x, more = '') {
    const t = T();
    if (f.kind === 'bloc') {
      const s = NS.BlocBoss.stepsOf(f.day.taste)?.[x.step] || {};
      const items = Object.entries(x.items || {}).filter(([, n]) => n > 0).map(([id, n]) => `${itemName(id)} ×${n}`);
      return `<b class="cc-btp cc-okc" title="${esc([t.btBar(Math.round(100 * (1 - x.pct))), ...items].join(' · '))}">${tryNum(t.btStep(s.lv, s.r ? BT_ROMAN[s.r - 1] || s.r : 0))}</b>`;
    }
    if (f.kind === 'candy') return `<b class="cc-btp cc-okc" title="${esc(t.btFloors(Math.round(x.floor), x.top))}">${tryNum(t.btFloor(Math.round(x.floor)))}</b>`;
    if (f.kind === 'wb') return `<b class="cc-btp cc-okc" title="${esc(t.btWbTip(num(x.lo), num(x.hi), x.s))}">${tryNum(t.btWbDmg(num(x.dmg)))}</b>`;
    const p = Math.round((100 * x.wins) / Math.max(1, x.n));
    const secs = x.wins && Number.isFinite(x.steps) ? Math.round(btRunSecs(x.steps)) : NaN;
    const turns = f.kind === 'raid' && x.wins ? Math.round(10 * x.turns) / 10 : NaN;
    const won = turns > 0 ? t.btRaidWon(x.wins, x.n, turns) : secs > 0 ? t.btWonSecs(x.wins, x.n, secs) : t.btWon(x.wins, x.n);
    const tip = esc([won, more].filter(Boolean).join(' · ')), time = turns > 0 ? t.btTurns(turns) : secs > 0 ? t.btSecs(secs) : !x.wins && x.prog > 0 ? t.tryFarTo(Math.round(100 * x.prog)) : '';
    return `<small class="cc-btof" title="${tip}">${x.wins}/${x.n}</small><b class="cc-btp cc-btpct ${p >= 90 ? 'cc-okc' : p >= 60 ? 'cc-ugy' : 'cc-btlo'}" title="${tip}">${p}%</b>${time ? `<span class="cc-btt" title="${tip}">${esc(time)}</span>` : ''}`;
  }
  // A row of a fight's card: its label over its result, its Pokémon, then what can be done with it. Wide, those two
  // share one cell across the card, so a wider button there leaves the other rows' columns as they are.
  const btLineHTML = (label, score, mid, end = '', wide = false) => `<span class="cc-btk"><span class="cc-btl">${label}</span>${score}</span>${wide ? `<span class="cc-btw">${mid}<span class="cc-bte">${end}</span></span>` : `${mid}<span class="cc-bte">${end}</span>`}`;
  // Under a team's chance: about the same as the team in place (btNear)
  const btNearHTML = (x, now) => (btNear(x, now) ? `<span class="cc-btt">${T().btNear}</span>` : '');
  // A heading across a card's rows: a gym planned has its teams at their levels now, then trained to the cap
  const btHeadHTML = (s) => `<span class="cc-bthd">${esc(s)}</span>`;
  // What a result was played in (btSkyAt): the weather there as the game draws it, where there can be one, and night;
  // day only to tell it from the night of another (than)
  function btSkyHTML(sky, than = sky) {
    const t = T(), one = (k, name, icon) => `${condIcon(k, name, icon)}${esc(name)}`, w = sky.w && weatherInfo(sky.w), p = sky.night ? 'night' : than.night ? 'day' : '';
    return [w ? one(w.key, w.name, w.icon) : sky.can || than.w ? one('clear', t.shClear) : '', p ? one(p, cond(p).name, cond(p).icon) : ''].filter(Boolean).join(' ');
  }
  // The line telling it, or, once it is another there now, that the chance is out of date; for a fight played as at its
  // opening, once it will be another then. A zone has the weather of the chapter it is gone into from, so until the game
  // is in it (btBusy) one that is another only for that is told beside the one worked out for: the chapter you go in
  // from may yet be the one it was worked out in
  function btSkyNote(f, r) {
    const t = T(), a = r.sky, b = btSkyNow(f, r), html = btSkyHTML(a, b);
    if (a.w === b.w && a.night === b.night) return html ? `<div class="cc-btc cc-btsky">${t.btSky(html)}</div>` : '';
    if (a.night === b.night && btZone(f) && f.kind !== 'mch' && !btBusy(f)) return `<div class="cc-btc cc-btsky">${t.btSkyFrom(btSkyHTML(b, a), html)}</div>`;
    return `<div class="cc-btc cc-btlo cc-btsky">${(b.at ? t.btSkyThen : t.btSkyNow)(btSkyHTML(b, a), html)}</div>`;
  }
  // The main team Apply replaced, to put back (mainBack): its button, and a row of its own for a card that has no team
  // to show it beside, or for the page once no card is left to offer it (mainLone)
  const btBackHTML = (key) => `<button type="button" class="cc-radd" data-bt-apply="${esc(key)}" data-bt-which="back"${btJob ? ' disabled' : ''}>${T().btMainBack}</button>`;
  const btBackRow = (team, btn) => btLineHTML(T().btMainWas, '', btTeamHTML(team), btn, true);
  function btRowHTML(f, fights) {
    const t = T(), LZ = NS.LegendZones, ST = NS.STORY, r = btRes[f.key], job = btJob?.key === f.key ? btJob : null;
    // An Elite tier; the ✦ step, the shiny to catch with one Ball on each win at the game's rate; the Legendary Mega
    // Raid's capture step, caught that way too
    const tierText = (x) => (x === BT_CHROMA ? t.btChroma(cxPct(f.id)) : x === BT_MCAP ? t.btMcap(cxPct(f.id, false)) : t.btTier(BT_ROMAN[x - 1] || x));
    const tier = () => tierText(f.tier);
    // A type as the game's own badge, named on hover; the word when the game gives no badge. Without its data-type, on
    // whose hover the game opens its type chart, there under the panel
    const typeOf = (k) => { const n = esc(t.typeNames[k] || k); let b = ''; try { b = (NS.UI.typeBadge(k, true) || '').replace(/ data-type="[^"]*"/, ''); } catch {} return b ? `<span class="cc-bttype" title="${n}">${b}</span>` : n; };
    let icon = null, name = '', sub = '', stay = '', img = '', imgTip = '', badge = '', shiny = false;
    if (f.kind === 'wbz') {
      // Arceus's capture fight: how long it can still be caught
      icon = 493; name = nameOf(493);
      sub = t.btWbCap(ugHM(f.st.captureEnd - gameNow()));
    } else if (btZone(f)) {
      const when = () => { try { return esc(noEmoji(LZ.whenText(LZ.get(f.id)) || '')); } catch { return ''; } };
      icon = f.foe; name = nameOf(f.foe); shiny = f.tier === BT_CHROMA || !!f.shiny;
      // A chapter's Mega Raid: its chapter; when it is up, and whether the queue is in it or has left it this time; and
      // last the trainer whose challenge it is (Lucario at the Tower of Mastery) as the game's own message names them
      const raidAt = () => esc(raidWhen({ k: f.up ? 'now' : f.at != null ? 'next' : 'none', until: f.until ?? gameNow(), at: f.at }, zoneRun?.raid === f.mch && ownZone(ADV()), raidSkipped(f.mch)));
      sub = f.kind === 'mch' ? [esc(chapterName(f.ch)), raidAt(), f.shiny ? t.btShinyBoss : '', f.trainer ? esc(t.btMchTrainer(tr(f.trainer))) : ''].filter(Boolean).join(' · ')
        : f.kind === 'mraid' ? `${f.ahead ? t.btMegaNext(weekdayAt(f.at)) : t.btMegaWeek} · ${tier()}`
        : f.kind === 'elite' ? (f.shut ? `${when()} · ` : '') + tier() : f.state === 'open' ? t.btOpenNow : f.state === 'sealed' ? t.btSealed : when();
      if (f.trio) sub += ` · ${f.trio.map((k) => esc(t.typeNames[k] || k)).join(' / ')}`;
      // Arceus's Elite tiers close with its edition
      if (f.ends) sub += ` · ${t.btWbOpen(ugHM(f.ends - gameNow()))}`;
    } else if (f.kind === 'roam') {
      // A roaming legend: the chapter it is in, on hover how long it stays there too
      stay = roamStay(f.at);
      icon = f.foe; name = nameOf(f.foe);
      sub = esc(`${t.roamHere} · ${stay ? chapterName(f.ch) : t.roamMoving}`);
    } else if (f.kind === 'league') {
      // The champion's last Pokémon stands for the league
      const last = ST.chaptersOf(f.reg).filter((ch) => ST.CHAPTERS[ch]?.league).pop();
      icon = ST.CHAPTERS[last]?.steps?.find((s) => s.kind === 'gym')?.team?.at(-1)?.[0];
      name = esc(t.btLeagueName(regionName(f.reg))); sub = tier();
    } else if (f.kind === 'bloc') {
      icon = f.day?.boss; name = f.day ? nameOf(f.day.boss) : esc(t.btBloc);
      // With no boss of the day yet, the Pokéblock of all tastes
      if (!f.day) img = itemSrc('mystery-candy');
      // The day's taste as the game's Pokéblock of it (its rainbow one for all tastes), the taste named on hover
      const taste = () => {
        const k = f.day.taste, n = esc(t.btTastes[k] || k), fl = NS.CONFIG.TASTES?.FLAVORS?.[k], id = k === 'all' ? 'mystery-candy' : fl ? `taste-${fl}` : '';
        return id ? `<img class="cc-btic" src="${esc(itemSrc(id))}" alt="${n}" title="${n}">` : n;
      };
      sub = f.day ? [t.btBloc, taste(), f.played ? t.btPlayed : f.runs ? t.btRunsToday(f.runs, f.per) : ''].filter(Boolean).join(' · ') : '';
    } else if (f.kind === 'candy') {
      img = itemSrc('rare-candy'); name = esc(t.btCandy);
      sub = [f.day ? t.btCandySub(typeOf(f.day.type), f.best) : '', f.played ? t.btPlayed : f.runs ? t.btRunsToday(f.runs, f.per) : ''].filter(Boolean).join(' · ');
    } else if (f.kind === 'tower') {
      img = BT_TOWER_PIC; name = esc(t.btTower);
      sub = [f.best ? t.btTowerBest(f.best) : t.btTowerNone, f.floor ? t.btTowerAt(f.floor) : ''].filter(Boolean).join(' · ');
    } else if (f.kind === 'raid') {
      // The boss, shiny as the game shows it; today's tries and the Master Ball gauge, full as the game's ready
      const C = NS.CONFIG.RAID, here = esc(t.btRaid(regionName(f.reg)));
      icon = f.form ?? f.boss; shiny = true; name = f.boss != null ? nameOf(f.form ?? f.boss) : here;
      // Before the day's boss is known, the raid's picture on the game's Event page
      if (icon == null) img = 'assets/ui/shiny-charm.png';
      const ball = () => { const n = esc(itemName('master-ball')); return `<span class="cc-btball"><img src="${esc(itemSrc('master-ball'))}" alt="${n}" title="${n}">${f.pity >= C.PITY - 1 ? t.btRaidPityReady : `${f.pity}/${C.PITY}`}</span>`; };
      sub = [f.boss != null ? here : '', f.done ? t.btRaidDone : f.tries ? t.btRaidTries(f.tries) : '', !f.done && f.pity ? ball() : ''].filter(Boolean).join(' · ');
    } else if (f.kind === 'wb') {
      // Arceus: the day of its shield, the day's boost and today's attacks left; of its second shield, the type, with
      // which of its bars that is when each has its own, today's attacks left, and last, as a narrow card has no room for
      // it, how long it can still be hit
      const st = f.st, C = NS.CONFIG.WORLDBOSS;
      icon = 493; name = nameOf(493);
      sub = (st.two ? [t.btWbTwo, typeOf(st.type) + (st.types ? ` ${t.btWbBar(st.bars - st.barsLeft + 1, st.bars)}` : ''), t.btWbLeft(f.left), t.btWbHit(ugHM(st.shieldEnd - gameNow()))]
        : [t.btWbDay(st.day + 1, C.SHIELD_DAYS), st.boost > 1 ? t.btWbBoost(st.boost) : '', t.btWbLeft(f.left)]).filter(Boolean).join(' · ');
    } else {
      // A gym or a chapter with no gym: the chapter's name (a gym's named after its badge; with its region when another),
      // the chapter its way starts from when it is another (a League beaten goes by its own name), what it is best to
      // play again for, and whether you are at it; the leader or boss as the game draws them (named on hover), else the
      // boss's last Pokémon, as the opponent row shows the team
      const st = f.boss || f.gym;
      img = btTrainerSrc(st); imgTip = img ? tr(st.leader || st.trainer || st.name || '') : '';
      // A gym's badge as the game draws it, beside the name it gives the chapter
      if (st?.badge) try { const b = NS.STORY.badgeHtml(st.badge, 1, 'cc-si'); if (b) badge = `<span class="cc-btbadge" title="${esc(placeName(f.ch))}">${b}</span>`; } catch {}
      icon = btGymTeam(f).at(-1)?.[0];
      const whole = !f.next && f.from < f.ch;
      name = esc(whole ? t.btLeagueName(regionName(f.reg)) : placeName(f.ch));
      sub = [f.best ? t.btLoopFor[f.best] : '', f.from < f.ch && !whole ? esc(t.btWayFrom(placeName(f.from))) : '', f.here ? t.btHere : ''].filter(Boolean).join(' · ');
    }
    // A daily fight the game has yet to load says what loads it, and has nothing to work out until then
    const idle = btUnloaded(f);
    if (idle) sub = t.btNoDay;
    // A fight waiting its turn in Work out all says so
    const busy = btBusy(f), off = btOff(f), queued = !job && !!btAll && btAll.keys.indexOf(f.key) > btAll.at;
    // Worked out already, doing it again is the small arrow, which leaves the eye to the chance to win
    const again = r && !r.failed && !r.update, dead = btJob || btAll || off ? ' disabled' : '';
    const btn = idle ? '' : job ? `<button type="button" class="cc-radd" data-bt-stop>${t.btStop}</button>`
      : queued ? `<button type="button" class="cc-radd" disabled>${t.btQueued}</button>`
      : again ? `<button type="button" class="cc-iconbtn" data-bt-calc="${esc(f.key)}"${dead} title="${esc(t.btRecalc)}" aria-label="${esc(t.btRecalc)}">${ico('reset')}</button>`
      : `<button type="button" class="cc-radd" data-bt-calc="${esc(f.key)}"${dead}>${t.btCalc}</button>`;
    // The queue button of a ✦ step or a capture step the game holds (toggleCx), the Legendary Mega Raid's ahead of its
    // day too: the queue puts in its best team and fights it until the catch; a legend zone's or a roaming legend's, as
    // on the Pokédex (queueBtn): the queue goes into the zone once it is open, or to the chapter the legend is in, until
    // it is caught
    const cap = cxCap(f), cxOn = (cap || (btElite(f) && f.tier === BT_CHROMA)) && cxStage(f.id, cap) === 2 ? cxQueued(f.id, cap) : null;
    const qBtn = cxOn != null ? addBtn(`data-cx-add="${f.id}${cap ? ':cap' : ''}"`, cxOn, t.cxAdd)
      : f.kind === 'zone' || f.kind === 'roam' ? queueBtn(f.foe) : '';
    // A Legendary Mega Raid's steps as the game's reward track lays them out, each to be worked out, the one picked
    // marked: those beaten ticked (the capture made, an Elite tier beaten, the shiny caught), the one being worked out
    // dotted
    let steps = '';
    if (f.kind === 'mraid') {
      const MR = NS.MegaRaid, done = (x) => { try { return x === BT_MCAP ? !!MR.capDone(f.id) : x === BT_CHROMA ? LZ.chromaStage(f.id) === 3 : LZ.eliteBest(f.id) >= x; } catch { return false; } };
      steps = `<div class="cc-seg cc-wide cc-turns" role="group" aria-label="${esc(t.btMegaPick)}">${BT_MEGA_STEPS.map((x) => `<button type="button" data-bt-mstep="${f.id}:${x}"${x === f.tier ? ' class="cc-sel"' : ''} aria-pressed="${x === f.tier}"${btJob?.key === btMegaKey(f.id, f.week, x, f.ahead) ? ' data-busy' : ''} title="${esc(tierText(x))}">${x === BT_MCAP ? t.btMegaCap : x === BT_CHROMA ? '✦' : BT_ROMAN[x - 1]}${done(x) ? ico('check') : ''}</button>`).join('')}</div>`;
    }
    // The card's rows (a gym's opponents, then the teams), lined up as one grid, and what goes below them
    let body = '', rows = '', folds = '';
    const was = mainBack(f, fights), back = was ? btBackHTML(f.key) : '';
    const quiet = (s) => `<span class="cc-btc">${s}</span>`;
    // Those out on an expedition the search left out (btCompute)
    const left = r?.left ? `<div class="cc-btc">${t.btLeft(r.left)}</div>` : '';
    // How far it has got, by the runs it takes for the searches that reckon them, else by the time searches take; the
    // gym planner's by its three parts in turn; never going back when a search finds it has more to play
    if (job) {
      const frac = job.total ? Math.min(0.99, job.runs / job.total) : job.part ? 0 : Math.min(0.95, (btClock() - job.t0) / (BT_MS + 5000));
      const p = (job.shown = Math.max(job.shown || 0, Math.min(99, Math.round(100 * (job.part ? (job.part[0] + frac) / job.part[1] : frac)))));
      body = `<div class="cc-btc">${job.waits ? t.simWaits : t.btWorking(p)}</div><div class="cc-bar"><i style="width:${p}%"></i></div>`;
    }
    else if (btUnloaded(f)) body = '';
    else if (f.kind === 'raid' && !f.drawn && !f.done) body = `<div class="cc-btc">${t.btRaidNoAllies}</div>`;
    else if (f.kind === 'wb' && !f.left) body = `<div class="cc-btc">${t.btWbNoLeft}</div>`;
    else if (f.kind === 'candy' && busy && !r) body = `<div class="cc-btc">${t.btRunning}</div>`;
    else if (r?.update) body = `<div class="cc-btc cc-btlo">${t.btUpdWait}</div>`;
    else if (r?.failed) body = `<div class="cc-btc">${t.btFail}</div>`;
    else if (f.kind === 'tower' && r) {
      // The run under way, then a fresh one: the floors cleared on average; on hover the runs with the lowest and
      // highest, and where it starts from. Then the Tower's bans (btTowerBanHTML)
      const score = (x) => `<b class="cc-btp cc-okc" title="${esc(`${t.btTowerRuns(x.n, Math.round(x.floor), x.lo, x.hi)} · ${t.btTowerFrom(x.from, x.left)}`)}">${tryNum(t.btFloor(Math.round(x.floor)))}</b>`;
      const line = (label, x) => btLineHTML(label, score(x), '<span></span>'), ban = btTowerBanHTML(f, r, score);
      body = r.closed ? `<div class="cc-btc">${t.btTowerNo}</div>` : `<div class="cc-btg">${r.cont ? line(t.btTowerCont, r.cont) : ''}${line(t.btTowerFresh, r.fresh)}${ban.rows}</div>${ban.notes}`;
    }
    else if (f.kind === 'wb' && r && !r.none && !r.failed) {
      // The team the game sends next, then the best and Apply, or that it is the best, the rows settled by the team when
      // worked out (r.was, kept by Apply); then the day's later attacks and the day's damage, with the game's own picks'
      // when they deal less
      const line = (label, x, end = '') => btLineHTML(label, btScoreHTML(f, x), btTeamHTML(x.uids), end);
      const label = r.now.game ? t.btWbGame : t.btNow, base = 'was' in r ? r.was : r.now, put = r.best.uids.join() === r.now.uids.join();
      const head = r.best.uids.join() === base.uids.join() ? line(label, r.now, put ? (r.applied ? doneHTML(t.btApplied) : quiet(t.btSame)) : '')
        : line(label, r.now) + line(t.btBest, r.best, put ? doneHTML(t.btApplied) : `<button type="button" class="cc-radd" data-bt-apply="${esc(f.key)}"${btJob ? ' disabled' : ''}>${t.btApply}</button>`);
      body = `<div class="cc-btg">${head}${r.later.map((x, i) => line(t.btWbNext(i + 2), x)).join('')}</div>`
        + (r.later.length ? `<div class="cc-btc"${r.total > r.gameTotal ? ` title="${esc(t.btWbGameTotal(num(r.gameTotal)))}"` : ''}>${esc(t.btWbTotal(r.later.length + 1, num(r.total)))}</div>` : '')
        + (r.stale || btChanged(r, [r.now, r.best]) ? `<div class="cc-btc cc-btlo">${r.stale ? t.btStale : t.btChanged}</div>` : '');
    }
    else if (r?.none) body = `<div class="cc-btc">${t.btNoMons}</div>${left}`;
    else if (r?.shut) body = `<div class="cc-btc">${t.btShut}</div>`;
    else if (r) {
      // The team in place with its chance; then, when another team does better, the best with Apply. With no team
      // winning there is no best to put in: the one that gets furthest shows in its place, with the way to what to train
      // for a win (tryTrain). Which rows there are is settled by the team in place when worked out (r.was, kept by
      // Apply), so Apply changes what they hold and not the card's shape. The team in place shows as the game holds it,
      // those its rules leave out faded, why below and who on hover; a fight shut now was played as when it opens.
      // A best winning none of the runs but with moves set aside is offered as one winning some
      const sent = r.now?.uids || [], lost = !btDaily(f) && !r.best.wins && !r.best.ban, raid = f.kind === 'raid';
      const cut = new Map((r.now?.held || []).filter((u) => !sent.includes(u) && btMon(u)).map((u) => [u, btCutWhy(f, sent, u)]));
      // A raid's team is your two, then the borrowed and the trainers' as the game lists them
      const yours = (uids) => uids.filter((u) => !NS.FriendLend.isCopy(u));
      const team = (x) => (raid ? btTeamHTML(yours(x.uids), null, btAlliesHTML(x.allies)) : x === r.now ? btTeamHTML(x.held || x.uids, cut) : btTeamHTML(x.uids));
      const line = (label, x, end = '', near = '') => btLineHTML(label, btScoreHTML(f, x) + near, team(x), end);
      const same = (x, y) => !!x && !!y && x.uids.join() === y.uids.join();
      // The team the game sends changed since it was worked out, other than by Apply: the rows are of the team then. A
      // raid takes the borrowed out of its team as it starts, so while it is fought your two alone tell
      let moved = false;
      const told = (uids) => (raid && busy ? yours(uids) : uids).join();
      try { moved = !!r.now && told(btTeamNow(f)) !== told(r.now.uids); } catch {}
      // Apply bans can put in another team than the best (r.best.ban.now): both are shown then
      const base = 'was' in r ? r.was : r.now, split = !same(r.best, base) || same(r.now, r.best.ban?.now), put = !moved && same(r.now, r.best);
      const trains = TRY_KINDS.includes(f.kind) && !off, none = quiet(t.btNoWin), goes = trains ? `<button type="button" class="cc-radd" data-try-train="${esc(f.key)}">${t.btTrainGo}</button>` : none;
      // A best not clearly better than the team in place says so under its chance (btNearHTML)
      const near = split && !put && !lost ? btNearHTML(r.best, r.now) : '';
      if (r.trained) rows += btHeadHTML(t.btLvNow);
      if (r.now) rows += line(t.btNow, r.now, lost ? (split ? none : goes) : split ? '' : put ? back || (r.applied ? doneHTML(t.btApplied) : quiet(t.btSame)) : '');
      if (split || !r.now) rows += line(lost ? t.btClose : t.btBest, r.best, lost ? goes : put ? back || doneHTML(t.btApplied) : btApplyHTML(f, r.best.uids), near);
      if (r.trained) rows += btTrainedRowHTML(f, r, split, back);
      const warn = r.stale ? t.btStale : moved ? t.btMoved : btChanged(r, [r.now, (split || !r.now) && r.best, r.best.ban, r.trained]) ? t.btChanged : '';
      // A best team with a friend's Pokémon to borrow (btFindTeam): whose and which, and what the best of yours alone does
      const loan = r.own && r.best.uids.map(btMon).find((m) => m?.lent), alone = r.own && (r.own.wins ? `${Math.round((100 * r.own.wins) / r.own.n)}%` : t.tryFarTo(Math.round(100 * r.own.prog)));
      const notes = (loan ? `<div class="cc-btc">${esc(t.btLoan(lentBy(loan), rawName(loan.id), alone))}</div>` : '') + left
        + (cut.size ? `<div class="cc-btc">${esc(t.btCutLine([...new Set(cut.values())].join(t.btCutSep)))}</div>` : '')
        + (r.when > NS.Game.now() ? `<div class="cc-btc">${t.btAtOpen}</div>` : '') + (r.sky ? btSkyNote(f, r) : '') + (warn ? `<div class="cc-btc cc-btlo">${warn}</div>` : '');
      rows += btBanHTML(f, r);
      body = notes + (r.plan ? btPlanHTML(f, r) : '');
      if (trains) folds = tryHTML(f);
    }
    // Not worked out (results go with the page): the bans Apply bans set on the team held, with Put back; for the Battle
    // Tower, those set for it
    else if (btBanFight(f)) rows = btBanHTML(f);
    else if (f.kind === 'tower') { const ban = btTowerBanHTML(f, null); rows = ban.rows; body = ban.notes; }
    // Arceus's second shield up, yet to be hit by one who has not caught it
    if (f.locks) body = `<div class="cc-btc">${t.btWbLocks}</div>${body}`;
    // The main team to put back, where no row above offers it: not worked out since the page loaded, or on another card
    if (back && !job && !rows.includes(back)) rows += btBackRow(was.team, back);
    // What the time away brings there, where the game is at it before the fight is worked out too
    folds = castRowHTML(f, job ? null : r) + folds;
    // A gym's leader's team, its levels on the sprites, under the level cap there while it is ahead, heading the rows
    if (f.kind === 'gym') rows = btLineHTML(t.btFoeTeam, f.next ? `<span class="cc-btl">${esc(t.btCap(f.cap))}</span>` : '', `<span class="cc-ugsp">${btGymTeam(f).map(([id, lv]) => `<span class="cc-pic" title="${esc(`${rawName(id)} Lv.${lv}`)}">${spr(id, 44, 42)}<i class="cc-lvb">${lv}</i></span>`).join('')}</span>`) + rows;
    return `<div class="cc-bt"><div class="cc-bth"><span class="cc-sp">${img ? `<img${img.startsWith('assets/trainers/') ? ' class="cc-bthead"' : ''} src="${esc(img)}" alt=""${imgTip ? ` title="${esc(imgTip)}"` : ''}>` : icon != null ? spr(icon, 44, 42, shiny) : ''}</span><span class="cc-btname"><b>${name}${badge}</b>${sub && `<small class="cc-line" title="${stay ? esc(stay) : lineTip(sub)}">${lineBits(sub)}</small>`}</span>${qBtn}${btn}</div>${steps}${rows ? `<div class="cc-btg">${rows}</div>` : ''}${body}${folds}</div>`;
  }
  // Apply for a team (which: the best, or a gym planner's trained one; with bans, Apply bans), waiting for the fight, run
  // or raid under way and for Pokémon out on an expedition, saying why on hover
  function btApplyHTML(f, uids, which = 'best', label = T().btApply, bans = false) {
    const t = T(), busy = btBusy(f), away = btAwayNote(uids), why = busy ? (f.kind === 'candy' ? t.btRunning : f.kind === 'raid' ? t.btRaidBusy : t.btFighting) : away;
    return `<button type="button" class="cc-radd" data-bt-apply="${esc(f.key)}"${which === 'best' ? '' : ` data-bt-which="${which}"`}${bans ? ' data-bt-bans="1"' : ''}${busy || away || btJob ? ' disabled' : ''}${why ? ` title="${esc(why)}"` : ''}>${label}</button>`;
  }
  // The moves the best team sets aside (btBanTry), as a row of the card under its own heading: its chance with them, on
  // the runs its own row shows it without, with what each Pokémon changed uses then (btBanSay), then Apply bans (the
  // team put in too) or, once they are set, Put back. Without, or with the fight not worked out, a row of the bans Apply
  // bans set on the teams shown or held (banMine), with Put back. A move named in the panel's language (its pack's
  // moves), else as the game names it.
  const moveName = (k) => panelMoves()?.[k] || tr(NS.MOVES?.[k]?.name || k);
  const btBanTeams = (f) => { const r = btRes[f.key]; return r?.best ? [...new Set([...(r.now?.held || r.now?.uids || []), ...r.best.uids, ...(r.best.ban?.uids || [])])] : btHeld(f); };
  // What bans change for a Pokémon that had others (was), its damaging and its status moves each: allowed again, none
  // used, or the shorter of those it keeps and those it sets aside
  function btBanSay(m, ban, was) {
    const t = T(), know = (m && btKnows(m)) || { d: [], s: [] }, names = (list) => list.map(moveName).join(lang === 'zh' ? '、' : ', ');
    return [[know.d, t.btBanFree, t.btBanKeep], [know.s, t.btBanFreeSt, t.btBanKeepSt]].map(([list, free, only]) => {
      const off = list.filter((k) => ban.includes(k)), keep = list.filter((k) => !off.includes(k));
      if (banSame(off, list.filter((k) => was.includes(k)))) return '';
      return !off.length ? free : !keep.length ? t.btBanNoSt : keep.length <= off.length ? only(names(keep)) : t.btBanOff(names(off));
    }).filter(Boolean).join(lang === 'zh' ? '；' : '; ');
  }
  // list: uid → its bans and those it had
  const btKeepsHTML = (list) => `<span class="cc-btkeeps">${list.map(([u, ban, was]) => {
    const m = btMon(u);
    return `<span class="cc-btkeep">${m ? sprRank(m) : ''}${esc(btBanSay(m, ban, was))}</span>`;
  }).join('')}</span>`;
  const btUnbanHTML = (uids) => (uids.length ? `<button type="button" class="cc-radd" data-bt-unban="${esc(uids.join(' '))}">${T().btBanUndo}</button>` : '');
  const btBanMineHTML = (uids) => (uids.length ? btLineHTML(T().btBanMine, '', btKeepsHTML(uids.map((u) => [u, banSet[u].set, banSet[u].was])), btUnbanHTML(uids), true) : '');
  function btBanHTML(f, r = null) {
    const t = T(), b = r?.best.ban, mine = banMine(btBanTeams(f));
    if (!b) return btBanMineHTML(mine);
    // Another team than the best is shown whole, those keeping their moves first
    const shown = [...(b.now ? b.uids.filter((u) => !b.bans[u]).map((u) => [u, [], []]) : []), ...Object.entries(b.bans).map(([u, w]) => [u, w.ban, w.was])];
    const on = Object.entries(b.bans).every(([u, w]) => banSame(NS.Game.getMon(u)?.ban, w.ban));
    return btHeadHTML(t.btBanHead)
      + btLineHTML(t.btBanWith, btScoreHTML(f, { wins: b.wins, n: b.n }), btKeepsHTML(shown), on ? btUnbanHTML(mine) || doneHTML(t.btApplied) : btApplyHTML(f, b.uids, 'best', t.btBanSet, true), true);
  }
  // The Battle Tower's bans (btTowerBans) as rows of its card under their own heading: the floors fresh runs reach with
  // them (score: as the card shows a run's), how many Pokémon they cut, then Apply bans or, once set, Put back; under
  // them, when to set them. Without them (none doing better, not worked out, or a run under way, which holds the bans
  // it started with whatever was worked out before), a row of those Apply bans set for the Tower and still held, with
  // Put back, saying so once a run under way holds them.
  function btTowerBanHTML(f, r, score = null) {
    const t = T(), b = f.floor ? null : r?.ban, rank = BT_ROMAN[BT_TOWER_WEAK - 1] || BT_TOWER_WEAK;
    const mine = banMine(Object.keys(banSet).filter((u) => banSet[u].tw)), undo = btUnbanHTML(mine);
    const who = (n) => `<span class="cc-btc">${esc(t.btTowerBanWho(n, rank))}</span>`, note = (s) => `<div class="cc-btc">${s}</div>`;
    const stale = r?.stale ? `<div class="cc-btc cc-btlo">${t.btTowerBanStale}</div>` : '';
    if (!b) return mine.length ? { rows: btLineHTML(t.btBanMine, '', who(mine.length), undo, true), notes: note(f.floor ? t.btTowerBanBack : t.btTowerBanWhen) + stale } : { rows: '', notes: stale };
    const on = Object.entries(b.bans).every(([u, w]) => banSame(NS.Game.getMon(u)?.ban, w.ban));
    const apply = `<button type="button" class="cc-radd" data-tw-ban="${esc(f.key)}"${btJob ? ' disabled' : ''}>${t.btBanSet}</button>`;
    return { rows: btHeadHTML(t.btBanHead) + btLineHTML(t.btBanWith, score(b), who(Object.keys(b.bans).length), on ? undo || doneHTML(t.btApplied) : apply, true), notes: note(t.btTowerBanWhen) + stale };
  }
  // A gym planner's teams trained to the level cap, under their own heading, as the card's rows at their levels now are:
  // the team in place's, when the team worked out with was not the best trained (kept through Apply, which makes the
  // best or the trained team the team in place, so the card keeps its rows), then the best trained; the team in place
  // alone when it is that team. Their Pokémon as they would be, each marked with the levels it still needs from where it
  // is now (its name and levels on hover); beside the best, Apply to put it in to be trained, or that it is the best;
  // the best team's own Apply serves when that row shows the same team. back: the button putting the main team back, in
  // place of the applied mark
  function btTrainedRowHTML(f, r, bestShown, back) {
    const t = T(), cap = r.cap, x = r.trained, key = (y) => y?.uids.join();
    const pic = (m) => {
      const was = btMon(m.uid), from = Math.min(cap, +was?.level || cap), up = cap - from;
      const tip = `${was && was.id !== m.id ? t.btEvolved(rawName(was.id), rawName(m.id)) : rawName(m.id)} Lv.${from}${up ? ` → ${cap}` : ''}`;
      return `<span class="cc-pic" title="${esc(tip)}">${spr(m.id, 44, 42, !!m.shiny)}${shinyBadge(m)}${rankBadge(rankOf(m))}${up ? `<i class="cc-lvb cc-lvup">+${up}</i>` : ''}</span>`;
    };
    const row = (label, y, end = '', near = '') => btLineHTML(esc(label), btScoreHTML(f, y) + near, `<span class="cc-ugsp">${y.mons.filter(Boolean).map(pic).join('')}</span>`, end);
    const base = 'was' in r ? r.was : r.now, inPlace = !!r.now && key(r.now) === key(x), dup = bestShown && key(r.best) === key(x);
    const held = base && key(base) !== key(x) ? (inPlace ? x : r.atCap?.[key(r.now)]) : null;
    const end = inPlace ? back || (r.applied ? doneHTML(t.btApplied) : `<span class="cc-btc">${t.btSame}</span>`) : r.trainedNow && !dup ? btApplyHTML(f, x.uids, 'trained') : '';
    return btHeadHTML(t.btTrained(cap)) + (held ? row(t.btNow, held) : '') + row(held || !inPlace ? t.btBest : t.btNow, x, end, inPlace ? '' : btNearHTML(x, held));
  }
  // Below a gym planner's teams: the catches recommended, each as met in the wild, with where and how often (as the
  // Pokédex says it) and the chance of the trained team with it in, what it adds on hover; each gift with a choice, its
  // options' chances, the best marked, or those about the same
  function btPlanHTML(f, r) {
    const t = T();
    if (!r.trained) return '';
    const how = (c) => (c.how.k === 'spot' ? spotText(c.how.s) : howMethodText(c.how)) + (c.chance ? ` · ${t.btCatchRate(Math.round(100 * c.chance))}` : '');
    const name = (x) => esc(x.mon.id === x.id ? rawName(x.id) : t.btEvolved(rawName(x.id), rawName(x.mon.id)));
    const item = (x, sub, tag = '', more = '') => `<span class="cc-pic">${spr(x.id, 44, 42)}</span><span class="cc-btpn"><b>${name(x)}${tag}</b>${sub ? `<small title="${esc(sub)}">${esc(sub)}</small>` : ''}</span><span class="cc-btk">${btScoreHTML(f, x, more)}</span>`;
    const sec = (head, items) => `<div class="cc-btsec"><div class="cc-btsh">${head}</div><div class="cc-btpk">${items}</div></div>`;
    let h = '';
    if (!r.full) h += r.catches?.length ? sec(t.btCatchHead, r.catches.map((c) => item(c, how(c), '', t.btGain(Math.round((100 * c.gain) / Math.max(1, c.n))))).join('')) : `<div class="cc-btc">${t.btCatchNone}</div>`;
    for (const g of r.gifts || []) h += sec(esc(t.btGiftHead(`${placeName(g.ch)} · ${tr(g.s.name)}`)), g.options.map((o) => item(o, '', o.id === g.best ? `<span class="cc-pill cc-good">${t.btBest}</span>` : g.near.includes(o.id) ? `<span class="cc-pill">${t.btNear}</span>` : '')).join(''));
    return h + (r.cut ? `<div class="cc-btc">${t.btPlanCut}</div>` : '');
  }
  // Today's draw on the game's Events page, heading its tab: the raids it can fall on, each region's boss today shiny
  // as the game shows it, the one drawn marked, and those whose shiny the save holds, its family's too, to weigh a
  // reroll by; what a reroll would give, marked as well, or only that one is left when that can't be known; or that it
  // was used
  function btDrawHTML(d) {
    const t = T();
    if (!d?.lane.length) return '';
    const tile = (x) => {
      const on = x.reg === d.drawn, then = x === next, where = regionName(x.reg);
      return `<span${on ? ' class="cc-sel"' : then ? ' class="cc-next"' : ''} title="${esc(`${rawName(x.form)} · ${t.btRaid(where)}`)}">${spr(x.form, 44, 42, true)}<span><b>${nameOf(x.form)}</b><small>${shinyHeldMark(x.boss)}${esc(where)}${on ? ` · ${t.btDrawn}` : then ? ` · ${t.btDrawThen}` : ''}</small></span></span>`;
    };
    const next = d.next && d.lane.find((x) => x.reg === d.next);
    const sub = [t.btDrawSub(d.lane.length), d.rerolled ? t.btDrawRerolled : next ? t.btDrawNext(esc(rawName(next.form))) : d.reroll ? t.btDrawReroll : ''].filter(Boolean).join(' · ');
    return `<div class="cc-bt"><div class="cc-bth" title="${esc(t.btDrawTip)}"><span class="cc-sp"><img src="assets/ui/shiny-charm.png" alt=""></span><span class="cc-btname"><b>${t.btDraw}</b><small>${sub}</small></span></div><div class="cc-draw">${d.lane.map(tile).join('')}</div></div>`;
  }
  // The raids the game has yet to load today (no boss until its Event page is opened), as one card in their place: how
  // many, and what loads them
  function btRaidsIdleHTML(n) {
    const t = T();
    return `<div class="cc-bt"><div class="cc-bth"><span class="cc-sp"><img src="assets/ui/shiny-charm.png" alt=""></span><span class="cc-btname"><b>${t.btRaidsIdle(n)}</b><small>${t.btRaidsLoad}</small></span></div></div>`;
  }
  // Arceus with no fight to work out, as the game's Event page still shows it: caught this edition, the capture over
  // or the shield held, each with when the next edition starts, or the first edition to come once the game shows it;
  // the capture time left should its capture fight be missing. Caught (or with every form of it, which counts as much
  // once the second shield is there), with its second shield down, how long its Elite tiers stay open, until its shiny
  // is caught too, should its Elite fight be missing. Nothing while the game knows of no edition.
  function btWbIdleHTML() {
    const t = T(), WB = NS.WorldBoss, LZ = NS.LegendZones, S = NS.Game.S;
    let st, caught = false;
    try { if (!WB?.open?.()) return ''; st = WB.state(); caught = !!WB.caught(st) || !!(st.phase === 'capture' && st.second && LZ.wbFull?.()); } catch { return ''; }
    if (!st || st.phase === 'soon' || st.phase === 'shield') return '';
    let sub;
    if (st.phase === 'calm') {
      if (!st.next || !(S.wb?.live || S.seen?.[493] || S.dex?.[493])) return '';
      sub = t.btWbSoon(weekdayAt(st.next));
    } else if (st.phase === 'capture' && !caught) sub = t.btWbCap(ugHM(st.captureEnd - gameNow()));
    else if (st.phase === 'capture' && st.second?.fallAt && LZ.chromaStage?.(493) !== 3) sub = t.btWbElite(ugHM(st.captureEnd - gameNow()));
    else if (!st.next) return '';
    else sub = (caught ? t.btWbCaught : st.phase === 'gone' ? t.btWbGone : t.btWbOver)(weekdayAt(st.next));
    return `<div class="cc-bt"><div class="cc-bth"><span class="cc-sp">${spr(493, 44, 42)}</span><span class="cc-btname"><b>${nameOf(493)}</b><small>${esc(sub)}</small></span></div></div>`;
  }
  // The Battles page: tabs for the kinds of fight (the game's Event page as one, the chapters' Mega Raids as one, the
  // roaming legends after the legend zones) and, for legends and Elite legends, for the regions in the game's order,
  // then the fights of the tab picked. A tab holding the fight being worked out carries a dot, as the others wait.
  // Today's draw heads the Events tab, there with it alone before the game has drawn. Once both its shields are down
  // Arceus's Elite fight stands on the Events tab too, in its place there. A chapter's Mega Raid is left out
  // once you have found each kind of its stone, unless it is being worked out; the bans set for its team are then offered
  // to put back on their own, where no card left offers them.
  const raidDone = (f) => f.kind === 'mch' && !raidStones(f.mch).length && btJob?.key !== f.key;
  function battleHTML() {
    const t = T(), listed = btFights(), fights = listed.filter((f) => !raidDone(f)), kindOf = (f) => (btHub(f) ? 'raid' : f.kind === 'mch' ? 'mega' : f.kind === 'roam' ? 'zone' : f.kind);
    const draw = btRaidDraw(), views = BT_VIEWS.filter((v) => fights.some((f) => kindOf(f) === v) || (v === 'raid' && draw?.lane.length));
    const bansOf = (list) => banMine(list.filter(btBanFight).flatMap(btBanTeams)), left = [...new Set(bansOf(listed.filter(raidDone)))], shown = left.length ? bansOf(fights) : [];
    const lone = mainLone(fights), rows = (lone ? btBackRow(lone.team, btBackHTML('')) : '') + btBanMineHTML(left.filter((u) => !shown.includes(u)));
    const was = rows && `<div class="cc-bt"><div class="cc-btg">${rows}</div></div>`;
    if (!views.length) return `${was && `<div class="cc-sec">${was}</div>`}<div class="cc-sec cc-empty">${t.btNone}</div>`;
    const view = views.includes(btView) ? btView : views[0], job = btJob ? fights.find((f) => f.key === btJob.key) : null;
    const seg = (cls, attr, items, sel) => `<div class="cc-seg cc-wide cc-turns${cls}" role="group">${items.map(([k, label, busy]) => `<button type="button" ${attr}="${esc(k)}"${k === sel ? ' class="cc-sel"' : ''} aria-pressed="${k === sel}"${busy ? ' data-busy' : ''}>${label}</button>`).join('')}</div>`;
    let list = fights.filter((f) => kindOf(f) === view), regs = '';
    if (view === 'raid') list.unshift(...fights.filter((f) => f.kind === 'elite' && f.ends));
    if (view === 'zone' || view === 'elite') {
      // The region picked last, else the one you are in, else the first
      const order = (NS.STORY.REGIONS || []).map((r) => r.key), rank = (k) => (order.includes(k) ? order.indexOf(k) : order.length);
      const keys = [...new Set(list.map((f) => f.reg))].sort((a, b) => rank(a) - rank(b));
      const reg = keys.includes(btReg) ? btReg : keys.includes(curRegion()) ? curRegion() : keys[0];
      if (keys.length > 1) regs = seg(' cc-quiet', 'data-bt-reg', keys.map((k) => [k, esc(regionName(k)), job && kindOf(job) === view && job.reg === k]), reg);
      list = list.filter((f) => f.reg === reg);
      // Elite tiers as the game's Adventure page lists their zones, top to bottom (lzPlace)
      if (view === 'elite') {
        try {
          const LZ = NS.LegendZones, of = LZ.of(reg), at = new Map(list.map((f) => { const z = LZ.get(f.id), i = of.indexOf(z); return [f, [lzPlace(z), i < 0 ? of.length : i]]; }));
          list.sort((a, b) => at.get(a)[0] - at.get(b)[0] || at.get(a)[1] - at.get(b)[1]);
        } catch {}
      }
    }
    // The kind of fight is the one gold choice, "?" beside it; the regions under it are quieter. Work out all shares the
    // card's first row: the regions', else the least share of wins', else the title's
    const tabs = views.length > 1 ? `<div class="cc-btviews">${seg(' cc-views', 'data-bt-view', views.map((v) => [v, t.btTabs[v], job && kindOf(job) === v]), view)}${helpBtn('battle')}</div>` : '';
    // With no gym ahead, the maps to play again and again, and how to have any other worked out
    const loops = view === 'gym' && !list.some((f) => f.next);
    const title = { raid: t.btRaids, zone: t.btLegends, elite: t.btElite, mega: t.btMega, league: t.btLeague, gym: loops ? t.btLoops : t.btGyms }[view];
    // Work out all: the fights of this tab that can be worked out, in the list's order; while it runs, the one at and Stop
    const keys = list.filter((f) => !btOff(f)).map((f) => f.key);
    const all = btAll ? `<span class="cc-meta">${Math.min(btAll.at + 1, btAll.keys.length)}/${btAll.keys.length}</span><button type="button" class="cc-radd" data-bt-stop>${t.btStop}</button>`
      : keys.length > 1 ? `<button type="button" class="cc-radd" data-bt-all="${esc(keys.join(' '))}"${btJob ? ' disabled' : ''}>${t.btAll}</button>` : '';
    // The Mega and Legends tabs hold the least share of wins the queue goes into a chapter's Mega Raid with, or puts a
    // team in for a legend zone with (zoneTeamTick)
    const min = list.some((f) => f.kind === 'mch' || f.kind === 'zone') ? raidMinHTML() : '';
    const label = `<div class="cc-label"><span>${title}</span>${tabs ? '' : helpBtn('battle')}${regs || min ? '' : all}</div>`;
    const bar = regs || min ? `<div class="cc-btbar">${regs || min}${all}</div>${regs && min ? `<div class="cc-btbar">${min}</div>` : ''}` : '';
    // Whether those out on an expedition count, while any are, or to turn it off again
    const out = btOut || btAwayMons().length ? `<div class="cc-btbar">${tog('btout', btOut, t.btOut, t.btOutTip)}</div>` : '';
    const head = (tabs && (bar || !all) ? '' : label) + bar + out;
    // Raids not loaded stand as one card, in the place of the first, saying what loads them
    const idle = list.filter((f) => f.kind === 'raid' && !f.ready);
    const card = (f) => (!idle.includes(f) ? btRowHTML(f, fights) : f === idle[0] ? btRaidsIdleHTML(idle.length) : '');
    // Arceus keeps its place after the draw when it has no fight to work out
    const wbIdle = view === 'raid' && !list.some((f) => f.kind === 'wb' || f.kind === 'wbz' || f.kind === 'elite') ? btWbIdleHTML() : '';
    return `${tabs}<div class="cc-sec">${head}${loops ? `<div class="cc-btc">${t.btLoopAny}</div>` : ''}${was}${view === 'raid' ? btDrawHTML(draw) : ''}${wbIdle}${list.map(card).join('')}</div>`;
  }

