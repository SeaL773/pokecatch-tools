  // Underground, read only: nothing here sends, recalls or collects. Today's bays, each tunnel's teams and what each bay
  // sends (worked out on request), the expeditions out now, and the mining record.
  const ugGeodeSrc = (i) => `assets/ui/underground/geode-${UG_GEODES[i]}.png`;
  const ugGeodeName = (i) => tr(UGC().LOOT.GEODES?.[i] || '');
  const ugThemeName = (key) => { const x = ugTheme(key); return x ? tr(x.name) : ''; };
  // Each tunnel's icon and colour as the game's Underground screen shows them on its tunnel tags: a tag for headings,
  // the icon before the name in running text
  const UG_THEME_LOOK = {
    flooded: ['🌊', '#3b8fe0'], volcanic: ['🌋', '#ff7a3a'], crystal: ['💎', '#7fd4ff'], dark: ['🌑', '#8a6ad8'], ancient: ['🏛️', '#c9a24a'], galleries: ['⛏️', '#c08a4a'],
    lush: ['🌿', '#5fb84a'], industrial: ['⚡', '#e0c030'], frozen: ['❄️', '#8fc8f0'], ossuary: ['🦴', '#b8a888'], hideout: ['🥊', '#d0603a'], meteor: ['☄️', '#c860d8'],
  };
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
  // A geode as an icon (box: how large), its count past one after it
  const ugGeodeChip = (i, n, box) => `<span class="cc-ugi" title="${esc(ugGeodeName(i))}">${evi(ugGeodeSrc(i), box)}${n > 1 ? `<small>×${big(n)}</small>` : ''}</span>`;
  const ugList = (floors) => floors.join(lang === 'zh' ? '、' : ', ');
  // The same with the floors those geodes lie on, in gold, in place of the count: the first n of them, all on hover
  // (the Chinese comma set closer, as wide as the English one)
  const ugFloorChip = (i, floors, n = floors.length) => `<span class="cc-ugi cc-ugat" title="${esc(`${ugGeodeName(i)} · ${T().ugFloors(ugList(floors), floors.length)}`)}">${evi(ugGeodeSrc(i))}<span>${floors.slice(0, n).join(lang === 'zh' ? '<i>、</i>' : ', ')}${n < floors.length ? '…' : ''}</span></span>`;
  // Of what a run brings its geodes show (their count by tier, as ugTally has it), from the Supreme down, a tier whose
  // floors at gives ({ tier: floors }) by those (floors: how many of them at most, a tier; else all)
  function ugGeodeRow(geodes, at = {}, floors = {}, box) {
    const row = [4, 3, 2, 1, 0].filter((i) => geodes[i]).map((i) => (at[i]?.length ? ugFloorChip(i, at[i], floors[i]) : ugGeodeChip(i, geodes[i], box))).join('');
    return row && `<div class="cc-uggs">${row}</div>`;
  }
  // How many floors a bay's one line of geodes has room for, the next ones first, the Supreme ones' before the legendary
  // ones' and one each at least. The line is 334 px, less in a window narrower than the panel is on a computer, 10 of
  // them between two tiers: an icon takes 25 and by its floors 3 more, a count 6 and 6 a digit, a floor with its comma up
  // to 31, the dots for those left out 9; the button for the rest (more: how many kinds) 30 and 6 a digit
  function ugFloorRoom(geodes, at, more) {
    let room = Math.min(334, innerWidth - 76) + 10 - (more ? 30 + 6 * String(more).length : 0);
    for (const [i, n] of geodes.entries()) if (n) room -= at[i]?.length ? 30 : 35 + (n > 1 ? 6 + 6 * String(n).length : 0);
    const fit = (i, keep) => {
      const all = at[i]?.length || 0, n = all * 31 <= room - keep ? all : Math.max(1, Math.floor((room - keep - 9) / 31));
      room -= n * 31 + (n < all ? 9 : 0);
      return n;
    };
    const legend = at[3]?.length || 0;
    return { 4: fit(4, legend && (legend > 1 ? 40 : 31)), 3: fit(3, 0) };
  }
  // All else as icons: Mega Stones from its geodes, plates (their floor, f, on hover), fossils and shards, then items by
  // the game's price. A shiny Mega Stone ({ k, s }) or fossil (its species with a trailing *) has the shiny mark
  function ugThings(sum) {
    const L = UGC().LOOT, t = T(), chips = [];
    const add = (src, title, n, shiny) => chips.push(`<span class="cc-ugi${n > 99 ? ' cc-ugmany' : ''}" title="${esc(shiny ? `${title} · ${t.monShiny}` : title)}">${evi(src)}${shinyBadge({ shiny })}${n > 1 ? `<small>×${big(n)}</small>` : ''}</span>`);
    for (const { k, s } of sum.stones || []) add(itemSrc(k), itemName(k), 1, s);
    for (const p of sum.plates) add(itemSrc(`plate-${p.type}`), [tr(L.PLATES?.[p.type] || ''), p.f && t.ugFloors(p.f, 1)].filter(Boolean).join(' · '), 1);
    const fossils = {};
    for (const id of sum.fossils) fossils[id] = (fossils[id] || 0) + 1;
    for (const [id, n] of Object.entries(fossils)) add(itemSrc(UG_FOSSIL_ITEM[parseInt(id)] || 'old-amber'), rawName(parseInt(id)), n, id.endsWith('*'));
    if (sum.shards) add(itemSrc('event-shard'), itemName('event-shard'), sum.shards);
    for (const [id, n] of Object.entries(sum.items).sort((a, b) => ugItemPrice(b[0]) - ugItemPrice(a[0]))) add(itemSrc(id), itemName(id), n);
    return chips;
  }
  // The button that says how many kinds of things more there are and shows them (ugLootOpen, by this key: a bay, a run)
  const ugMoreBtn = (key, n) => {
    const t = T(), open = ugLootOpen === key, tip = t.ugLootMore(n);
    return n ? `<button type="button" class="cc-ugi cc-ugmore" data-ug-loot="${esc(key)}" aria-expanded="${open}"${open ? '' : ` title="${tip}" aria-label="${tip}"`}>${open ? t.ugLootLess : `+${n}`}</button>` : '';
  };
  const ugThingsRow = (things) => (things.length ? `<div class="cc-ugts">${things.join('')}</div>` : '');
  // The geodes, on one line while closed, and at its end the button for all else, which opens under them in columns
  function ugLootHTML(sum, { at = {}, key = '' } = {}) {
    const things = ugThings(sum), open = ugLootOpen === key, geo = ugGeodeRow(sum.geodes, at, open ? {} : ugFloorRoom(sum.geodes, at, things.length));
    return geo || things.length ? `<div class="cc-ugln">${geo}${ugMoreBtn(key, things.length)}</div>${open ? ugThingsRow(things) : ''}` : '';
  }
  // Its money: at the right of the line above the icons, over Apply beside a suggested team's
  const ugMoney = (sum) => (sum.money ? `<span class="cc-ugm">${big(sum.money)} ₽</span>` : '');
  // Several of one species among these: each with its level and stat total on hover (a shiny one shows by its sprite)
  function ugTwins(mons) {
    const G = NS.Game, t = T(), by = new Map(), out = new Map();
    const total = (m) => { try { return Object.values(G.statsOf(m)).reduce((s, v) => s + (+v || 0), 0); } catch { return 0; } };
    for (const m of mons) { if (!by.has(m.id)) by.set(m.id, new Map()); by.get(m.id).set(m.uid, m); }
    for (const set of by.values()) if (set.size > 1) for (const m of set.values()) out.set(m.uid, t.ugTwinTip(+m.level || 1, total(m)));
    return out;
  }
  // Why one of the teams cannot go now, '' when it can: it left your PC or is lent no more, went today since or was
  // borrowed elsewhere, fights in a raid, or is on a Candy Factory run (the teams take it as it will go once the run ends)
  function ugOut(st, m, candy) {
    const t = T(), mon = NS.Game.getMon(m.uid);
    const rest = ugRest(st, mon);
    return !mon ? (m.lent ? t.ugOutLent : t.ugOutGone) : st.used[m.uid] ? t.ugOutUsed : rest === 'day' ? t.ugGodUsed : rest ? t.ugGodAway : raidLent().includes(m.uid) ? t.ugOutRaid : lentOut(mon) ? t.ugOutLent : candy.has(m.uid) ? t.ugOutCandy : '';
  }
  // A team as tiles: each one's sprite with its rank, beside it the name and under that who lends it, that it leaves the
  // party or the buddy spot (the game takes it out when sent) or is on a Candy Factory run, else its form; faded, who
  // cannot go now (why, as ugOut has it; else who is on a Candy Factory run), all of it and its level on hover
  function ugTeamHTML(mons, twins, why = null) {
    const t = T(), S = NS.Game.S, party = new Set(S.team || []), buddy = S.buddy?.uid, candy = ugCandy();
    return `<div class="cc-ugmems">${mons.map((m) => {
      const tag = m.lent ? lentBy(m) : candy.has(m.uid) ? t.ugInCandy : party.has(m.uid) ? t.ugInParty : buddy && m.uid === buddy ? t.ugBuddy : '', tw = twins?.get(m.uid), r = rankOf(m);
      const out = why ? why(m) : candy.has(m.uid) ? tag : '';
      const tip = [rawName(m.id), tw || `Lv.${+m.level || 1}`, m.shiny && t.monShiny, r && t.rankTip(RANKS[r] || r), out || (m.lent ? t.btLentTag(tag) : tag)].filter(Boolean).join(' · ');
      const [, name, form] = /^(.*?)(?: \((.*)\))?$/.exec(nameOf(m.id)), under = tag ? `<small>${esc(tag)}</small>` : form ? `<small class="cc-dim">${form}</small>` : '';
      return `<span class="cc-ugmem${out ? ' cc-ugout' : ''}${under ? ' cc-ugtag' : ''}" title="${esc(tip)}"><span class="cc-pic">${spr(m.id, 36, 34, !!m.shiny)}${shinyBadge(m)}${lentBadge(m)}${rankBadge(r)}</span><span><b>${name}</b>${under}</span></span>`;
    }).join('')}</div>`;
  }
  // Each bay a card, in its order: a free one with what its team as it stands gets on known seeds on the run it leaves on
  // (ugNextRun: the k-th of the plan's order, else the next); one out with its expedition (where it is, its team, what is
  // still to come, all of it once back), as the game settled it: the floors its result holds as collecting checks them
  // (ugTop). One line says which bay and when it is back, a quiet one the rest; then the team, and the geodes in one more:
  // with four bays out all of them stand in the panel at its full height on a computer
  function ugTodayHTML(st) {
    const t = T(), now = NS.Game.time(), tag = (key) => (key ? ugThemeTag(key) : t.ugUnknownTheme);
    const card = (head, state, { sub = '', got = '', sum = null, team = '', key = '', at } = {}) => {
      const loot = sum ? ugLootHTML(sum, { key, at }) : '';
      const line = sub ? `<div class="cc-ugsub"><span>${sub}</span>${loot ? `<span>${got}${ugMoney(sum)}</span>` : ''}</div>` : '';
      return `<div class="cc-ugs cc-ugbay"><div><div class="cc-ughd"><b>${head}</b>${state}</div>${line}</div>${team}${loot && `<div class="cc-ugloot">${loot}</div>`}</div>`;
    };
    // Free bays with no tunnel yet have nothing more to say: they share one, at the end
    const bare = [], free = `<b class="cc-ugd cc-okc">${t.ugFree}</b>`;
    // Times on the game's clock, which may run off the device's
    const rows = ugBays(st).map((b) => {
      const s = b.slot, bay = t.ugBay(b.bay + 1), key = `bay${b.bay}`;
      if (!s) {
        const run = ugNextRun(st, b), nth = run ? run.n - ugSeedNext(st) + 1 : 0;
        if (!run && !b.next) { bare.push(b.bay + 1); return ''; }
        const sub = run && `<span title="${esc(nth > 1 ? t.ugIfNthTip : t.ugIfNextTip)}">${nth > 1 ? t.ugIfNth(nth, run.floors) : t.ugIfNext(run.floors)}</span>`;
        return card(`${bay} · ${tag(b.next)}`, free, run ? { sub, sum: run.sum, key } : {});
      }
      const p = b.prog, head = `${bay} · ${tag(s.theme)}`, then = t.ugThen(b.next ? ugThemeText(b.next) : t.ugUnknownTheme);
      const state = p?.done ? `<b class="cc-ugd cc-okc">${t.ugBack}</b>` : `<b class="cc-ugd">${t.ugIn(ugHM(s.end - now))}</b>`;
      if (!s.res || !Array.isArray(s.mons)) return card(head, state, { sub: then });
      let floors = Math.max(0, Math.floor(+s.res.floors || 0));
      try { const top = ugTop(s); if (Number.isInteger(top)) floors = top; } catch {}
      const at = p ? Math.min(p.floor, floors) : 0, loot = Array.isArray(s.res.loot) ? s.res.loot : [];
      const sub = `${t.ugFloor(at, floors)} · ${then}`, team = ugTeamHTML(s.mons);
      if (p?.done) return card(head, state, { sub, got: t.ugGot, sum: ugPaid(s, ugTally(loot, at)), team, key });
      const ahead = loot.slice(0, floors).flatMap((list, i) => (i < at ? [] : list.map((x) => ({ ...x, f: i + 1 }))));
      const on = (tier) => ahead.filter((x) => x.k === 'geode' && x.t === tier).map((x) => x.f);
      return card(head, state, { sub, got: t.ugStill, sum: ugPaid(s, ugTally([ahead], 1)), team, key, at: { 4: on(4), 3: on(3) } });
    }).join('');
    return `<div class="cc-sec"><div class="cc-label"><span>${t.ugToday}</span><span class="cc-meta">${t.ugLeft(st.left, st.perDay)}</span>${helpBtn('ugToday')}</div>${rows}${bare.length ? card(`${t.ugBays(bare)} · ${t.ugUnknownTheme}`, free) : ''}</div>`;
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
    return `<div class="cc-sec"><div class="cc-label"><span>${t.ugPlan}</span>${helpBtn('ugPlan')}${btn}</div>${bar}${body}</div>`;
  }
  // What to send (ugLive): each planned bay with its tunnel and team, marked to send now or once back, numbered on known
  // seeds in the order to send them (gone once one leaves out of it), with its start floor and the floors it gets to and,
  // on its number, what it brings (exact while sent in that order, an estimate on server seeds). Then on known seeds the
  // day's later runs (ugDayPlan), numbered as they leave from now, round after round once every bay is back, each with
  // the bay likely to send it, its tunnel's odds and the floors it gets to on them (estimates) and its team; still there
  // once the plan's bays have all left. Any runs left today beyond these go to tunnels the bays draw as they leave, so
  // they are worked out then. Above them, when none has a friend's Pokémon, why (noLend).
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
      // What it brings, and at its right the money over Apply
      const sum = exact && !live.moved ? x.sum : null, loot = sum ? `<div class="cc-ugloot">${ugLootHTML(sum, { key: `plan${x.bay}` })}</div>` : '';
      const right = !x.mons || (exact && live.moved) ? '' : exact ? deep(x.start, x.floors, t.ugReachTip) : deep(x.start, x.floors, t.ugReachAboutTip, true);
      const body = x.mons ? `${ugTeamHTML(x.mons, twins, why)}${loot || apply ? `<div class="cc-ugfoot">${loot}<div class="cc-ugact">${sum ? ugMoney(sum) : ''}${apply}</div></div>` : ''}${note}` : `<div class="cc-ugn">${t.ugAny}</div>`;
      return row([exact && t.ugNth(i + 1), bay, ugThemeTag(x.th)].filter(Boolean).join(' · '), tag, body, first, right);
    }).join('');
    // Each round under its line, but the first one left once the plan's bays have all left
    let round = steps.length ? 1 : later[0].round;
    for (const h of later) {
      if (h.round !== round) { round = h.round; html += `<div class="cc-ugh cc-uglater"><b>${t.ugRound}</b></div>`; }
      // A tunnel it surely goes to in the head, as for the plan's bays; else those it may go to on a line of their own
      const sure = h.odds.length === 1 ? h.odds[0][0] : null;
      html += row([t.ugNth(h.seed - n + 1), h.bay != null && t.ugBay(h.bay + 1), sure && ugThemeTag(sure)].filter(Boolean).join(' · '), '', `${sure ? '' : ugOddsHTML(h.odds)}${ugTeamHTML(h.mons, twins, why)}`, false, deep(h.start, h.floors, t.ugReachLaterTip, true));
    }
    const more = live.more - later.length, no = ugBest.noLend, line = (s) => `<div class="cc-ugn">${s}</div>`;
    return `<div class="cc-ugs">${no ? line(t.ugLendShut[no] || t.ugLendNone(no)) : ''}${html}${more > 0 ? line(t.ugMore(more)) : ''}</div>`;
  }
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
  // A run's geodes on its number from a start floor to a floor: { g: the count by tier, at: the floors of the legendary
  // and Supreme ones by tier }, null without the port. Cached as ugExpect is.
  function ugAheadGeodes(n, start, to) {
    const E = btEngine();
    if (!E?.ugLoot) return null;
    const U = NS.Game.S.under || {}, stamp = [Math.floor(Date.now() / 60000), ADV()?.unlocked, (U.slots || []).length, Object.keys(U.plates || {}).length, ugMegaOpen()].join('|');
    if (ugAheadMemo.stamp !== stamp) ugAheadMemo = { stamp, map: new Map() };
    const key = `${n}|${start}|${to}`;
    if (!ugAheadMemo.map.has(key)) {
      let out = null;
      try {
        const loot = E.ugLoot(to, NS.Underground.themeOf(UGC().THEMES[0].key), start, n), g = [0, 0, 0, 0, 0], at = { 3: [], 4: [] };
        loot.forEach((list, i) => { for (const x of list) if (x.k === 'geode' && g[x.t] != null) { g[x.t]++; at[x.t]?.push(i + 1); } });
        out = { g, at };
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
    const runs = [];
    for (let k = 0; k < st.left; k++) {
      const n = n0 + k, p = by.get(n);
      let s = p ? p.x.start : null;
      if (s == null) {
        let most = -Infinity;
        for (const a of starts) { const v = worth(ugAheadGeodes(n, a, toOf(a))); if (v > most) { most = v; s = a; } }
      }
      const f = p ? p.x.floors : toOf(s), geo = f >= s ? ugAheadGeodes(n, s, f) : { g: [] };
      if (!geo) return '';
      runs.push({ k, p, s, f, geo });
    }
    // A row a run: its place in the order, its Supreme and legendary geodes by floor over the count of the others (a run
    // with only one of the two has one line, in the middle of a row as high as the rest), and from where to where
    const rows = runs.map(({ k, p, s, f, geo: { g, at } }) => {
      const lines = ugGeodeRow([0, 0, 0, g[3], g[4]], at) + ugGeodeRow(g.slice(0, 3));
      return `<div class="cc-ugrun"><b title="${esc(t.ugNth(k + 1))}">${k + 1}</b><div>${lines || `<div class="cc-ugn">${t.ugAheadNone}</div>`}</div><span class="cc-ugd"${p ? '' : ` title="${esc(t.ugAheadBestTip(f))}"`}>${t.ugAheadRun(s, f)}${p?.tag ? `<small>${esc(p.tag)}</small>` : ''}</span></div>`;
    }).join('');
    return `<div class="cc-sec"><div class="cc-label"><span>${t.ugAhead}</span>${helpBtn('ugAhead')}</div><div class="cc-ugruns">${rows}</div></div>`;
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
  // What some of the record's runs brought in all, with the Mega Stones found, as ugGeodeRow and ugThings show it
  function ugLogSum(runs, stones = []) {
    const sum = { money: 0, shards: 0, items: {}, geodes: UG_GEODES.map(() => 0), stones, fossils: [], plates: [] };
    for (const { g, b } of runs) {
      g?.forEach((n, i) => (sum.geodes[i] += n));
      sum.money += b?.m || 0; sum.shards += b?.s || 0;
      for (const [id, n] of Object.entries(b?.i || {})) sum.items[id] = (sum.items[id] || 0) + n;
      for (const [id, n] of Object.entries(b?.f || {})) sum.fossils.push(...Array(n).fill(id));
      for (const [type, t] of Object.entries(b?.p || {})) sum.plates.push({ type, t });
    }
    return sum;
  }
  // This trainer's expeditions on one game day (ugLogDays), the deepest first: the day ugLogAt holds, else the latest.
  // Each is a row of two lines beside its three: the tunnel, the floors it went and when it left, then its geodes with a
  // button for the rest it brought. Opened (ugLootOpen), its team by name, its money and all else stand under them. One
  // recorded before the rest was kept has no button, one from before its geodes were only the first line. Above them the
  // day in all, with the Mega Stones out of its geodes: the geodes alone when a run has no more, and none of it when one
  // has not even those.
  function ugLogHTML() {
    const t = T(), days = ugLogDays(trainerKey()), loc = lang === 'zh' ? 'zh-CN' : 'en-US';
    if (!days.length) return '';
    const i = Math.max(0, days.findIndex((x) => x.d === ugLogAt)), { d, runs, stones } = days[i];
    let today = '';
    try { today = NS.Underground.dayKey(); } catch {}
    const [y, m, dd] = d.split('-').map(Number), year = y !== +today.slice(0, 4) ? 'numeric' : undefined;
    const date = Number.isInteger(dd) ? new Date(Date.UTC(y, m - 1, dd)).toLocaleDateString(loc, { year, month: 'short', day: 'numeric', timeZone: 'UTC' }) : d;
    const pager = `<div class="cc-pages cc-ugdays"><button class="cc-radd" type="button" data-uglog-page="1"${i < days.length - 1 ? '' : ' disabled'} aria-label="${t.ugLogPrev}">${ico('left')}</button><span>${t.ugLogDay(date, d === today)}</span><button class="cc-radd" type="button" data-uglog-page="-1"${i ? '' : ' disabled'} aria-label="${t.ugLogNext}">${ico('right')}</button></div>`;
    const time = (ms) => (ms > 0 ? new Date(ms).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '');
    const geodes = runs.length > 0 && runs.every((e) => e.g), all = runs.every((e) => e.b);
    const day = ugLogSum(!geodes ? [] : all ? runs : runs.map(({ g }) => ({ g })), stones);
    const total = geodes || stones.length ? `<div class="cc-uglog">${geodes ? `<div class="cc-ughd"><b>${t.ugLogGeodes(day.geodes.reduce((a, n) => a + n, 0))}</b>${ugMoney(day)}</div>` : ''}${ugLootHTML(day, { key: `day ${d}` })}</div>` : '';
    // A sprite says its name, shiny and rank as sprRank's do
    const pic = (m) => {
      const tip = esc([rawName(m.id), m.s && t.monShiny, m.r && t.rankTip(RANKS[m.r] || m.r)].filter(Boolean).join(' · '));
      return `<span class="cc-pic" role="img" aria-label="${tip}" title="${tip}">${spr(m.id, 36, 34, m.s)}${shinyBadge({ shiny: m.s })}${rankBadge(m.r)}</span>`;
    };
    // The geodes beside a run's three sprites are smaller, for all five and the button to fit; no smaller on a phone
    const small = matchMedia(PHONE).matches ? 16 / PHONE_PIC : 16;
    const rows = runs.map((e) => {
      const key = `${e.k} ${e.at}`, open = ugLootOpen === key, at = time(e.at), sum = ugLogSum([e]), geo = ugGeodeRow(sum.geodes, {}, {}, small);
      const more = (sum.money > 0) + (sum.shards > 0) + sum.plates.length + new Set(sum.fossils).size + Object.keys(sum.items).length, btn = ugMoreBtn(key, more);
      const lines = `<div class="cc-ughd">${e.th ? ugThemeTag(e.th) : ''}<b>${t.ugAheadRun(e.from, e.floors)}</b>${at ? `<small>${at}</small>` : ''}</div>${geo || btn ? `<div class="cc-ughd">${geo}${btn}</div>` : ''}`;
      const rest = more && open ? `<div class="cc-ughd"><span class="cc-ugnm">${ugNames(e.mons)}</span>${ugMoney(sum)}</div>${ugThingsRow(ugThings(sum))}` : '';
      return `<div class="cc-uglog"><span class="cc-ugsp">${e.mons.map(pic).join('')}</span><div>${lines}</div>${rest}</div>`;
    }).join('');
    return `<div class="cc-sec"><div class="cc-label"><span>${t.ugLog}</span><span class="cc-meta">${runs.length ? t.ugRuns(runs.length) : ''}</span>${helpBtn('ugLog')}</div>${pager}${total}${rows}</div>`;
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
      return `<div class="cc-kv"><span>${esc(ugGeodeName(i))}</span>${held ? `<b>${t.ugGeodeHeld(held)}</b>` : ''}</div><div class="cc-grid cc-geogrid">${cells}</div>`;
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
    for (const sec of [ugTodayHTML, ugTeamsHTML, ugAheadHTML, ugFossilHTML, ugGeodeHTML, ugLogHTML]) html += part(sec.name, () => sec(st)) ?? `<div class="cc-sec cc-empty">${t.unknown}</div>`;
    return html;
  }

