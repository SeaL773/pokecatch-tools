  // Underground, read only: nothing here sends, recalls or collects. Today's bays, each tunnel's teams and what each bay
  // sends (worked out on request), the expeditions out now, and the mining record.
  const ugGeodeSrc = (i) => `assets/ui/underground/geode-${UG_GEODES[i]}.png`;
  const ugGeodeName = (i) => tr(UGC().LOOT.GEODES?.[i] || '');
  const ugThemeName = (key) => { const x = ugTheme(key); return x ? tr(x.name) : ''; };
  // Each tunnel's icon and colour as the game's Underground screen shows them on its tunnel tags: a tag for headings,
  // the icon before the name in running text
  const UG_THEME_LOOK = { flooded: ['🌊', '#3b8fe0'], volcanic: ['🌋', '#ff7a3a'], crystal: ['💎', '#7fd4ff'], dark: ['🌑', '#8a6ad8'], ancient: ['🏛️', '#c9a24a'], galleries: ['⛏️', '#c08a4a'] };
  const ugThemeTag = (key) => { const look = UG_THEME_LOOK[key], name = esc(ugThemeName(key)); return look ? `<span class="cc-ugth" style="--th:${look[1]}"><i>${look[0]}</i>${name}</span>` : name; };
  const ugThemeText = (key) => { const look = UG_THEME_LOOK[key], name = esc(ugThemeName(key)); return look ? `${look[0]} ${name}` : name; };
  // A run's tunnel odds ([key, chance] each, the likeliest first) on a line of their own: each tunnel's icon, fainter the
  // less likely it is, its name and chance on hover
  const ugOddsHTML = (odds) => {
    const top = Math.max(...odds.map(([, p]) => p));
    return `<div class="cc-ugodds" title="${esc(T().ugLaterTip)}">${odds.map(([k, p]) => {
      const look = UG_THEME_LOOK[k], name = ugThemeName(k);
      return `<span class="cc-ugodd" style="--th:${look ? look[1] : 'var(--line2)'};opacity:${(0.35 + (0.65 * p) / top).toFixed(2)}" title="${esc(`${name} ${Math.round(p * 100)}%`)}">${look ? look[0] : esc(name)}</span>`;
    }).join('')}</div>`;
  };
  const ugHM = (ms) => { const m = Math.max(1, Math.ceil(ms / 60000)); return T().shHM(Math.floor(m / 60), m % 60); };
  // Loot as icons: geodes from the legendary down, plates, fossils and shards, then items by the game's price
  function ugChips(sum, max = 9) {
    const L = UGC().LOOT, chips = [];
    const add = (src, title, n) => chips.push(`<span class="cc-ugi" title="${esc(title)}"><img src="${esc(src)}" alt="">${n > 1 ? `<small>×${big(n)}</small>` : ''}</span>`);
    for (const i of [4, 3, 2, 1, 0]) if (sum.geodes[i]) add(ugGeodeSrc(i), ugGeodeName(i), sum.geodes[i]);
    for (const p of sum.plates) add(ugGeodeSrc(p.t), tr(L.PLATES?.[p.type] || ''), 1);
    const fossils = {};
    for (const id of sum.fossils) fossils[id] = (fossils[id] || 0) + 1;
    for (const [id, n] of Object.entries(fossils)) add(itemSrc(UG_FOSSIL_ITEM[id] || 'old-amber'), rawName(+id), n);
    if (sum.shards) add(itemSrc('event-shard'), itemName('event-shard'), sum.shards);
    for (const [id, n] of Object.entries(sum.items).sort((a, b) => ugItemPrice(b[0]) - ugItemPrice(a[0]))) add(itemSrc(id), itemName(id), n);
    const more = chips.length - max;
    return `<div class="cc-ugl">${chips.slice(0, max).join('')}${more > 0 ? `<span class="cc-ugi cc-dim">+${more}</span>` : ''}${sum.money ? `<span class="cc-ugm">${big(sum.money)} ₽</span>` : ''}</div>`;
  }
  // Several of one species among these: each with its level and stat total on hover (a shiny one shows by its sprite)
  function ugTwins(mons) {
    const G = NS.Game, t = T(), by = new Map(), out = new Map();
    const total = (m) => { try { return Object.values(G.statsOf(m)).reduce((s, v) => s + (+v || 0), 0); } catch { return 0; } };
    for (const m of mons) { if (!by.has(m.id)) by.set(m.id, new Map()); by.get(m.id).set(m.uid, m); }
    for (const set of by.values()) if (set.size > 1) for (const m of set.values()) out.set(m.uid, t.ugTwinTip(+m.level || 1, total(m)));
    return out;
  }
  // Why one of the teams cannot go now, '' when it can: it left your PC or is lent no more, went today since or was
  // borrowed elsewhere, or is on a Candy Factory run (the teams take it as it will go once the run ends)
  function ugOut(st, m, candy) {
    const t = T(), mon = NS.Game.getMon(m.uid);
    return !mon ? (m.lent ? t.ugOutLent : t.ugOutGone) : st.used[m.uid] ? t.ugOutUsed : lentOut(mon) ? t.ugOutLent : candy.has(m.uid) ? t.ugOutCandy : '';
  }
  // A team as tiles: each one's sprite with its rank, name and level (slim: the level on hover only), marking who leaves
  // the party or the buddy spot (the game takes them out when sent) or is on a Candy Factory run; faded, who cannot go
  // now (why, as ugOut has it; else who is on a Candy Factory run), all of it on hover
  function ugTeamHTML(mons, twins, why = null, slim = false) {
    const t = T(), S = NS.Game.S, party = new Set(S.team || []), buddy = S.buddy?.uid, candy = ugCandy();
    return `<div class="cc-ugmems">${mons.map((m) => {
      const tag = m.lent ? lentBy(m) : candy.has(m.uid) ? t.ugInCandy : party.has(m.uid) ? t.ugInParty : buddy && m.uid === buddy ? t.ugBuddy : '', tw = twins?.get(m.uid), r = rankOf(m);
      const out = why ? why(m) : candy.has(m.uid) ? tag : '';
      const tip = [rawName(m.id), tw || `Lv.${+m.level || 1}`, m.shiny && t.monShiny, r && t.rankTip(RANKS[r] || r), out || (m.lent ? t.btLentTag(tag) : tag)].filter(Boolean).join(' · ');
      const sub = `${slim ? '' : `Lv.${+m.level || 1}`}${tag ? `<em>${esc(tag)}</em>` : ''}`;
      return `<span class="cc-ugmem${out ? ' cc-ugout' : ''}" title="${esc(tip)}"><span class="cc-pic">${spr(m.id, 30, 26, !!m.shiny)}${shinyBadge(m)}${lentBadge(m)}${rankBadge(r)}</span><span><b>${nameOf(m.id)}</b>${sub ? `<small>${sub}</small>` : ''}</span></span>`;
    }).join('')}</div>`;
  }
  // Each bay once: a free one as a line, with what its team as it stands gets on known seeds on the run it leaves on
  // (ugNextRun: the k-th of the plan's order, else the next); one out with its expedition (where it is, its team, what is
  // still to come, all of it once back), as the game settled it: the floors its result holds as collecting checks them
  // (ugTop)
  function ugTodayHTML(st) {
    const t = T(), now = NS.Game.time(), name = (key) => (key ? ugThemeText(key) : t.ugUnknownTheme);
    // Times on the game's clock, which may run off the device's
    const rows = ugBays(st).map((b) => {
      const s = b.slot;
      if (!s) {
        const run = ugNextRun(st, b), nth = run ? run.n - ugSeedNext(st) + 1 : 0;
        return `<div class="cc-kv"><span>${t.ugBay(b.bay + 1)} · ${name(b.next)}</span><b class="cc-okc">${t.ugFree}</b></div>${run
          ? `<div class="cc-ugfoot"><span class="cc-ugn" title="${esc(nth > 1 ? t.ugIfNthTip : t.ugIfNextTip)}">${nth > 1 ? t.ugIfNth(nth, run.floors) : t.ugIfNext(run.floors)}</span>${ugChips(run.sum)}</div>` : ''}`;
      }
      if (!s.res || !Array.isArray(s.mons)) {
        const state = b.prog?.done ? `<b class="cc-okc">${t.ugBack}</b>` : `<b>${t.ugIn(ugHM(s.end - now))}</b>`;
        return `<div class="cc-kv"><span>${t.ugBay(b.bay + 1)} · ${name(s.theme)}<small>${t.ugThen(name(b.next))}</small></span>${state}</div>`;
      }
      let p = null, floors = Math.max(0, Math.floor(+s.res.floors || 0));
      try { p = NS.Underground.progress(s); } catch {}
      try { const top = ugTop(s); if (Number.isInteger(top)) floors = top; } catch {}
      const at = p ? Math.min(p.floor, floors) : 0, loot = Array.isArray(s.res.loot) ? s.res.loot : [];
      const state = p?.done ? `<b class="cc-ugd cc-okc">${t.ugBack}</b>` : `<b class="cc-ugd">${t.ugFloor(at, floors)}</b>`;
      const legend = p?.done ? [] : loot.flatMap((list, i) => (i >= at && i < floors ? list.filter((x) => (x.k === 'geode' || x.k === 'plate') && x.t >= 3).map((x) => ({ f: i + 1, t: x.t })) : []));
      const sum = ugPaid(s, p?.done ? ugTally(loot, at) : ugTally(loot.map((list, i) => (i >= at ? list : [])), floors));
      const sub = [!p?.done && t.ugIn(ugHM(s.end - now)), t.ugThen(name(b.next))].filter(Boolean).join(' · ');
      return `<div class="cc-ugs"><div class="cc-ughd"><b>${t.ugBay(b.bay + 1)} · ${ugThemeTag(s.theme)}</b>${state}</div><small class="cc-ugsub">${sub}</small>${ugTeamHTML(s.mons)}${legend.length ? ugLegendHTML(legend) : ''}
<div class="cc-ugfoot"><span class="cc-ugn">${p?.done ? t.ugGot : t.ugStill}</span>${ugChips(sum)}</div></div>`;
    }).join('');
    return `<div class="cc-sec"><div class="cc-label"><span>${t.ugToday}</span><span class="cc-meta">${t.ugLeft(st.left, st.perDay)}</span>${helpBtn('ugToday')}</div>${rows}</div>`;
  }
  // What to send (ugPlanHTML): a team for each bay whose next tunnel is known. A Pokémon that cannot go now shows faded,
  // why on hover (ugOut). A bay that has drawn a tunnel since while runs are left today asks to work it out again, as
  // does an expedition leaving out of the plan's order on known seeds (the runs after it changed).
  function ugTeamsHTML(st) {
    const t = T();
    const btn = ugJob ? `<button type="button" class="cc-radd" data-ug="stop">${t.ugStop}</button>`
      : `<button type="button" class="cc-radd" data-ug="plan" title="${esc(t.ugTeamsNone)}"${st.left ? '' : ' disabled'}>${ugBest ? t.ugRecalc : t.ugCalc}</button>`;
    let body = '', bar = '';
    if (ugJob) {
      const p = (ugJob.shown = Math.max(ugJob.shown || 0, Math.min(99, Math.round((100 * ugJob.done) / Math.max(1, ugJob.total)))));
      bar = `<div class="cc-empty">${ugJob.waits ? t.simWaits : t.ugCalcing(p)}</div><div class="cc-bar"><i style="width:${p}%"></i></div>`;
    } else if (!ugBest) body = st.left ? '' : `<div class="cc-empty">${t.ugNoneLeft}</div>`;
    else if (ugBest.failed) body = `<div class="cc-empty">${t.ugPlanFail}</div>`;
    else if (!ugBest.plan) body = `<div class="cc-empty">${ugBest.pool < 3 ? t.ugNoTeam : t.ugNoBay}</div>`;
    else {
      const bays = ugBays(st), live = ugLive(st), go = ugGoNow(st, bays, live), candy = ugCandy(), why = (m) => ugOut(st, m, candy);
      const twins = ugTwins([...ugBest.plan.steps, ...(ugBest.plan.later || [])].flatMap((x) => x.mons || [])), note = (s) => `<div class="cc-ugn cc-ugy cc-ugredo">${s}</div>`;
      // On known seeds the plan foresees each run leaving in its order, the tunnels they draw too: it asks to work it out
      // again once one leaves out of it, once one of its Pokémon is no longer as it was worked out, or once the round is
      // out (when every bay is back, its tunnels all known)
      const redo = ugBest.day !== st.day ? t.ugTeamsStale : !st.left ? '' : live.moved ? t.ugMoved : live.changed ? t.ugChanged
        : ugBest.n == null ? (live.since ? t.ugReplan : '') : live.steps.length ? '' : t.ugRoundOut;
      body = (redo ? note(redo) : '')
        + (st.left ? ugPlanHTML(st, bays, live, go, twins, why) : `<div class="cc-empty">${t.ugNoneLeft}</div>`);
    }
    // Whether the teams may take those friends lend, while any can be borrowed
    const lends = ugLends().length, tl = lends ? tog('uglend', ugLend, t.ugLend(lends), t.ugLendTip) : '';
    return `<div class="cc-sec"><div class="cc-label"><span>${t.ugPlan}</span>${helpBtn('ugPlan')}${btn}</div>${tl}${bar}${body}</div>`;
  }
  // What to send (ugLive): each planned bay with its tunnel and team, marked to send now or once back, numbered on known
  // seeds in the order to send them (gone once one leaves out of it), with its start floor and the floors it gets to and,
  // on its number, what it brings (exact while sent in that order, an estimate on server seeds). Then on known seeds the
  // day's later runs (ugDayPlan), numbered as they leave from now, round after round once every bay is back, each with
  // the bay likely to send it, its tunnel's odds and the floors it gets to on them (estimates) and its team; still there
  // once the plan's bays have all left. Any runs left today beyond these go to tunnels the bays draw as they leave, so
  // they are worked out then.
  function ugPlanHTML(st, bays, live, go, twins, why) {
    const t = T(), { steps } = live, exact = ugBest.n != null;
    const n = ugSeedNext(st), later = (ugBest.plan.later || []).filter((h) => h.seed >= n);
    if (!steps.length && !later.length) return '';
    // A row's floors at its right, from its start floor to those it gets to: exact on known seeds while sent in the plan's
    // order, with what the run brings by its number under its team; else an estimate; none once the order is broken
    const deep = (s, f, tip, about = false) => `<b class="cc-ugd" title="${esc(tip)}">${t.ugReach(s, f, about)}</b>`;
    const row = (head, tag, body, now, right = '') => `<div class="cc-uga${now ? ' cc-ugnow' : ''}"><div class="cc-ugw"><div class="cc-ughd"><b>${head}</b>${tag}${right}</div>${body}</div></div>`;
    let html = steps.map((x, i) => {
      const b = bays.find((y) => y.bay === x.bay), out = !!b?.slot && !b.prog?.done, bay = t.ugBay(x.bay + 1), first = go.includes(x);
      const tag = first ? `<span class="cc-pill cc-gold" title="${esc(t.ugSendTo(bay))}">${t.ugNowTag}</span>`
        : out ? `<span class="cc-pill" title="${esc(t.ugBackTo(bay))}">${t.ugBackTag}</span>` : '';
      const [apply, note] = x.mons ? ugApplyHTML(st, x, out) : ['', ''];
      const loot = exact && !live.moved && x.sum ? ugChips(x.sum) : '';
      const right = !x.mons || (exact && live.moved) ? '' : exact ? deep(x.start, x.floors, t.ugReachTip) : deep(x.start, x.floors, t.ugReachAboutTip, true);
      const body = x.mons ? `${ugTeamHTML(x.mons, twins, why, true)}${loot || apply ? `<div class="cc-ugfoot">${loot}${apply}</div>` : ''}${note}` : `<div class="cc-ugn">${t.ugAny}</div>`;
      return row([exact && t.ugNth(i + 1), bay, ugThemeTag(x.th)].filter(Boolean).join(' · '), tag, body, first, right);
    }).join('');
    // Each round under its line, but the first one left once the plan's bays have all left
    let round = steps.length ? 1 : later[0].round;
    for (const h of later) {
      if (h.round !== round) { round = h.round; html += `<div class="cc-ugh cc-uglater"><b>${t.ugRound}</b></div>`; }
      // A tunnel it surely goes to in the head, as for the plan's bays; else those it may go to on a line of their own
      const sure = h.odds.length === 1 ? h.odds[0][0] : null;
      html += row([t.ugNth(h.seed - n + 1), h.bay != null && t.ugBay(h.bay + 1), sure && ugThemeTag(sure)].filter(Boolean).join(' · '), '', `${sure ? '' : ugOddsHTML(h.odds)}${ugTeamHTML(h.mons, twins, why, true)}`, false, deep(h.start, h.floors, t.ugReachLaterTip, true));
    }
    const more = live.more - later.length;
    return `<div class="cc-ugs">${html}${more > 0 ? `<div class="cc-ugn">${t.ugMore(more)}</div>` : ''}</div>`;
  }
  // The floors of an expedition's legendary and Supreme geodes ({ f, t } each), by the game's icon for each tier
  const ugLegendHTML = (list) => [4, 3].map((i) => list.filter((x) => x.t === i).map((x) => x.f)).map((fs, j) => (fs.length
    ? `<div class="cc-ugleg" title="${esc(ugGeodeName(4 - j))}"><img src="${esc(ugGeodeSrc(4 - j))}" alt="">${esc(T().ugFloors(fs.join(lang === 'zh' ? '、' : ', '), fs.length))}</div>` : '')).join('');
  // ---- The runs left today, ahead: the geodes each brings (known seeds) ----
  // Each run left today leaves on its number (the k-th from now on S.under.n + k), which fixes its loot whatever the team
  // and tunnel (the port's ugLoot): its geodes by tier (a plate not had yet comes as the plate, so it is left out), the
  // legendary and Supreme ones by floor. A run the plan sends counts the floors its team gets there (exact while sent in
  // the plan's order), a later run of the day's plan the floors its team gets there on its tunnel's odds (ugDayPlan);
  // any other down to your deepest floor yet, UG_AHEAD floors at least, from its own best start: the one whose geodes
  // come to the most shards (ugGeodeW), the shallower of equals. Each row names the floor it starts from, one with no
  // team the floor it counts down to as well: a team's depth turns on its start (its foes and draws begin there, ugPlan),
  // so that start is a guess the plan's runs settle.
  const UG_AHEAD = 50;
  let ugAheadMemo = { stamp: '', map: new Map() };
  // A run's geodes on its number from a start floor to a floor: { g: the count by tier, top: the legendary and Supreme
  // ones by floor }, null without the port. Cached as ugExpect is.
  function ugAheadGeodes(n, start, to) {
    const E = btEngine();
    if (!E?.ugLoot) return null;
    const U = NS.Game.S.under || {}, stamp = [Math.floor(Date.now() / 60000), ADV()?.unlocked, (U.slots || []).length, Object.keys(U.plates || {}).length, ugMegaOpen()].join('|');
    if (ugAheadMemo.stamp !== stamp) ugAheadMemo = { stamp, map: new Map() };
    const key = `${n}|${start}|${to}`;
    if (!ugAheadMemo.map.has(key)) {
      let out = null;
      try {
        const loot = E.ugLoot(to, NS.Underground.themeOf(UGC().THEMES[0].key), start, n), g = [0, 0, 0, 0, 0], top = [];
        loot.forEach((list, i) => { for (const x of list) if (x.k === 'geode' && g[x.t] != null) { g[x.t]++; if (x.t >= 3) top.push({ f: i + 1, t: x.t }); } });
        out = { g, top };
      } catch {}
      ugAheadMemo.map.set(key, out);
    }
    return ugAheadMemo.map.get(key);
  }
  function ugAheadHTML(st) {
    if (!st.left || !ugSeeded() || !btEngine()?.ugLoot) return '';
    const t = T(), n0 = ugSeedNext(st), starts = ugStarts(st), plan = ugBest?.day === st.day ? ugBest.plan : null, live = plan ? ugLive(st) : null;
    const by = new Map();
    if (live && !live.moved) for (const x of live.steps) if (x.mons && x.seed != null) by.set(x.seed, { x, tag: t.ugBay(x.bay + 1) });
    for (const h of plan?.later || []) if (h.seed >= n0) by.set(h.seed, { x: h, tag: null });
    const W = ugGeodeW();
    const toOf = (s) => Math.min(+st.C.FLOORS || Infinity, Math.max(st.best, s + UG_AHEAD));
    const worth = (geo) => (geo ? geo.g.reduce((sum, c, i) => sum + c * W[i], 0) : -1);
    let rows = '';
    for (let k = 0; k < st.left; k++) {
      const n = n0 + k, p = by.get(n);
      let s = p ? p.x.start : null;
      if (s == null) {
        let most = -Infinity;
        for (const a of starts) { const v = worth(ugAheadGeodes(n, a, toOf(a))); if (v > most) { most = v; s = a; } }
      }
      const f = p ? p.x.floors : toOf(s), geo = f >= s ? ugAheadGeodes(n, s, f) : { g: [0, 0, 0, 0, 0], top: [] };
      if (!geo) return '';
      const sum = { money: 0, shards: 0, items: {}, fossils: [], plates: [], geodes: geo.g }, best = !p;
      rows += `<div class="cc-uga"><div class="cc-ugw"><div class="cc-ughd"><b>${t.ugNth(k + 1)}</b>${p?.tag ? `<span class="cc-pill">${esc(p.tag)}</span>` : ''}<b class="cc-ugd"${best ? ` title="${esc(t.ugAheadBestTip(f))}"` : ''}>${best ? t.ugAheadIf(s, f) : t.ugAheadAt(s)}</b></div>${geo.g.some(Boolean) ? ugChips(sum) + ugLegendHTML(geo.top) : `<div class="cc-ugn">${t.ugAheadNone}</div>`}</div></div>`;
    }
    return `<div class="cc-sec"><div class="cc-label"><span>${t.ugAhead}</span>${helpBtn('ugAhead')}</div>${rows}</div>`;
  }
  // A bay's Apply and what to say under it: the button while the bay is free or back, its three can still go and it is
  // not set as planned (its team, and the start floor the game sends it from, or that floor still to pick once the
  // Underground screen shows: ugFromWant; else what to pick there when the team is in but that floor is not); a bay
  // out waits for it to be back, a three one of which is on a Candy Factory run waits for it to end (why on hover), and
  // a three one of which went or left the PC asks to work it out again
  function ugApplyHTML(st, x, away) {
    const t = T();
    if (away) return [`<button type="button" class="cc-radd" disabled title="${esc(t.ugApplyAway)}">${t.btApply}</button>`, ''];
    if (!ugStepOk(st, x)) {
      const wait = ugStepOk(st, x, true), why = wait ? t.ugOutCandy : t.ugApplyStale;
      return [`<button type="button" class="cc-radd" disabled title="${esc(why)}">${t.btApply}</button>`, wait ? '' : `<div class="cc-ugn cc-ugy">${esc(why)}</div>`];
    }
    const held = ugHolds(x), from = ugFromOf(st, x.bay) === x.start, soon = held && !from && ugFromWant.get(x.bay) === x.start;
    const note = held && !from ? `<div class="cc-ugn${soon ? '' : ' cc-ugy'}">${esc(soon ? t.ugFromSoon(x.start) : t.ugFromPick(x.start))}</div>` : '';
    return [held && (from || soon) ? doneHTML(t.btApplied) : `<button type="button" class="cc-radd" data-ug-apply="${x.bay}" title="${esc(t.ugApplyTip)}">${t.btApply}</button>`, note];
  }
  // A team's names, each kept whole when they wrap
  const ugNames = (mons) => mons.map((m) => `<i>${nameOf(m.id)}</i>`).join(lang === 'zh' ? '、' : ', ');
  // Geodes by tier as icons, the legendary first, each count past one after its icon
  const ugGeodeIcons = (g) => g.map((n, i) => [i, n]).filter(([, n]) => n > 0).reverse().map(([i, n]) => `<span class="cc-ugi" title="${esc(ugGeodeName(i))}"><img src="${esc(ugGeodeSrc(i))}" alt="">${n > 1 ? `<small>×${big(n)}</small>` : ''}</span>`).join('');
  // This trainer's expeditions on one game day (ugLogDays), the deepest first: the day ugLogAt holds, else the latest.
  // Times are when each left. Above them, the geodes the day's runs brought, once each of its runs has its geodes (a
  // run recorded before they were kept has none).
  function ugLogHTML() {
    const t = T(), days = ugLogDays(trainerKey()), loc = lang === 'zh' ? 'zh-CN' : 'en-US';
    if (!days.length) return `<div class="cc-sec"><div class="cc-label"><span>${t.ugLog}</span></div><div class="cc-empty">${t.ugLogNone}</div></div>`;
    const i = Math.max(0, days.findIndex((x) => x.d === ugLogAt)), { d, runs } = days[i];
    let today = '';
    try { today = NS.Underground.dayKey(); } catch {}
    const [y, m, dd] = d.split('-').map(Number), year = y !== +today.slice(0, 4) ? 'numeric' : undefined;
    const date = Number.isInteger(dd) ? new Date(Date.UTC(y, m - 1, dd)).toLocaleDateString(loc, { year, month: 'short', day: 'numeric', timeZone: 'UTC' }) : d;
    const pager = `<div class="cc-pages cc-ugdays"><button class="cc-radd" type="button" data-uglog-page="1"${i < days.length - 1 ? '' : ' disabled'} aria-label="${t.ugLogPrev}">${ico('left')}</button><span>${t.ugLogDay(date, d === today)}</span><button class="cc-radd" type="button" data-uglog-page="-1"${i ? '' : ' disabled'} aria-label="${t.ugLogNext}">${ico('right')}</button></div>`;
    const time = (ms) => (ms > 0 ? new Date(ms).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '');
    const day = runs.every((e) => e.g) ? runs.reduce((sum, e) => sum.map((n, k) => n + e.g[k]), UG_GEODES.map(() => 0)) : null;
    const total = day ? `<div class="cc-ugtm cc-uglog"><b>${t.ugLogGeodes(day.reduce((a, n) => a + n, 0))}</b>${day.some(Boolean) ? `<span class="cc-ugl cc-uglg">${ugGeodeIcons(day)}</span>` : ''}</div>` : '';
    const rows = runs.map((e) => {
      // Its tunnel, start floor and time, each kept whole: beside its geodes they wrap between them, the dot ending a line
      const meta = [e.th && ugThemeText(e.th), e.from > 1 && t.ugStart(e.from), time(e.at)].filter(Boolean).map((s) => `<span>${s}</span>`).join('\u00a0· ');
      // The geodes it brought; nothing else of its loot
      const geodes = ugGeodeIcons(e.g || []);
      return `<div class="cc-ugtm cc-uglog"><span class="cc-ugsp">${e.mons.map((m) => `<span class="cc-pic">${spr(m.id, 30, 26, m.s)}${shinyBadge({ shiny: m.s })}${rankBadge(m.r)}</span>`).join('')}</span><b class="cc-ugd">${t.ugDeep(e.floors)}</b><span class="cc-ugnm">${ugNames(e.mons)}</span>${meta ? `<small class="cc-ugst">${meta}</small>` : ''}${geodes ? `<span class="cc-ugl cc-uglg">${geodes}</span>` : ''}</div>`;
    }).join('');
    return `<div class="cc-sec"><div class="cc-label"><span>${t.ugLog}</span><span class="cc-meta">${t.ugRuns(runs.length)}</span></div>${pager}${total}${rows}</div>`;
  }
  // The fossils' next shiny (fossilShiny), the highest rate first, its regions named when the rates differ, and whether
  // the expeditions out bring it back
  function ugFossilHTML(st) {
    const f = fossilShiny(st);
    if (!f) return '';
    const t = T(), sep = lang === 'zh' ? '、' : ', ';
    const rows = f.groups.map((x) => {
      const sub = [f.groups.length > 1 && esc(x.regs.map(regionName).join(sep)), x.k <= f.out && t.ugFossilOut(f.out)].filter(Boolean).join(' · ');
      return `<div class="cc-kv"><span>${t.ugFossilNext}${sub ? `<small>${sub}</small>` : ''}</span><b${x.k <= f.out ? ' class="cc-okc"' : ''}>${t.ugFossilAt(x.k)}</b></div>`;
    }).join('');
    return `<div class="cc-sec"><div class="cc-label"><span>${t.ugFossil}</span><span class="cc-meta">${t.ugFossilN(f.n)}</span>${helpBtn('ugFossil')}</div>${rows}</div>`;
  }
  // The next UG_GEODE_SHOW gems of each geode the game has (ugGeodeNext; the Supreme one while Mega Evolution is open):
  // those the geodes you hold give now marked, as are a gem a tier above its geode and a Mega Stone besides (shown for
  // it); what each gives on hover
  const UG_GEODE_SHOW = 8;
  function ugGeodeHTML() {
    const t = T(), X = NS.Game.S.under, names = UGC()?.LOOT?.GEODES || [];
    const rows = UG_GEODES.map((_, i) => {
      if (!names[i] || (i === 4 && !ugMegaOpen())) return '';
      const next = ugGeodeNext(i, UG_GEODE_SHOW), held = Math.max(0, Math.floor(+X?.geodes?.[i] || 0));
      if (!next.length) return '';
      const cells = next.map((g, k) => {
        const type = g.key.split(':')[0], gem = t.puGem(t.typeNames[type] || type, g.tier);
        const tip = g.stone ? `${gem} · ${g.stone.shiny ? t.stoneShinyName(itemName(g.stone.key)) : itemName(g.stone.key)}` : gem;
        const cls = [k < held && 'cc-have', g.stone ? 'cc-stone' : g.tier > i && 'cc-top'].filter(Boolean).map((c) => ' ' + c).join('');
        return `<span class="cc-cell${cls}" title="${esc(tip)}"><img src="${esc(itemSrc(g.stone ? g.stone.key : `gem-${type}`))}" width="24" height="24" alt=""><small>${k + 1}</small></span>`;
      }).join('');
      return `<div class="cc-kv"><span>${esc(ugGeodeName(i))}</span>${held ? `<b>${t.ugGeodeHeld(held)}</b>` : ''}</div><div class="cc-grid">${cells}</div>`;
    }).join('');
    return rows ? `<div class="cc-sec"><div class="cc-label"><span>${t.ugGeodeNext}</span>${helpBtn('ugGeode')}</div>${rows}</div>` : '';
  }
  function mineHTML() {
    const t = T();
    if (!ugOpen()) {
      const b = UGC()?.OPEN_BADGE || '';
      let icon = '';
      try { icon = NS.STORY.badgeHtml(b, 1, 'cc-si') || ''; } catch {}
      return `<div class="cc-sec cc-empty">${icon}<span>${esc(t.ugLocked(tr('Badge ' + b)))}</span></div>`;
    }
    const st = ugState();
    if (!st) return `<div class="cc-sec cc-empty">${t.ugNoSave}</div>`;
    let html = '';
    for (const part of [ugTodayHTML, ugTeamsHTML, ugAheadHTML, ugFossilHTML, ugGeodeHTML, ugLogHTML]) {
      try { html += part(st); } catch { html += `<div class="cc-sec cc-empty">${t.unknown}</div>`; }
    }
    return html;
  }

