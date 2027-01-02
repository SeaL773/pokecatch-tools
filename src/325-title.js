
  // ---------- The title screen: what the time away brings ----------
  // Left in a legend's zone, at its ✦, at a Legendary Mega Raid's capture, at a raid, at a chapter's Mega Raid or in a run
  // of the Battle Tower or the Candy Factory, the game goes on with it while it is shut: once Continue is pressed it plays
  // the time away (Adventure.offline, OFFLINE_MAX_MS of it at most) on dice drawn from the moment it was left (the save's
  // lastTick). By then all of it is settled but how much is played, so it is played here first, in the battle port on a
  // copy of the save (away), and a line under Continue says from when on the catch or the stone is in it, and by when to
  // enter, or when the run is over and on which floor. Entered before, the game goes on from there on dice of the moment.
  // They settle how long the fights take and how far a run goes, which leaving once more draws anew, but not which win
  // brings the catch or the stone: the save counts the Balls thrown at bosses and a raid's tries for its stone, and each
  // is drawn by its number alone (bossBall; the stones, raidStones). So the line names that Ball. Past the longest time
  // away only the last hours of it are played, so its first step moves on with the clock: the same fights, but each under
  // the weather and the hour of another time. What comes of it is then sure only when neither turns before it, looked at
  // anew every minute (CAST_LOOSE: for how long what is said holds). Nothing is sure before the game has set its clock by
  // its server's (Clock.sure; kept: going on from where it was, with no answer) and, for one signed in, looked whether
  // the save online is the newer one (Cloud.checking). A roaming legend still free may bring its weather by then, or not,
  // by chance: it is played under each (castSkies), and sure is what comes of all of them, or else its chance is told
  // (castWeigh). None of the game's own steps is played here, which would have it forget the time away (simHeld).
  // cast, while the title screen is up: what it was left at (castAt), what it was played for (key), the moment the game
  // counts from (last), the first step's and how long one takes (from, every), how far from was moved on past the longest
  // time away (late), until when it is to be entered (until), what came of it (out: castSkies, each with its end and the
  // steps to it, null meanwhile; was, a minute ago) and whether the tab was told of the catch (told).
  const CAST_LEAST = 15e3, CAST_SPARE = 2e3;   // a shorter time away is not played at all (Sa); what the start may take
  const CAST_LONG = 6e5;   // a wait for a run's end past which the line tells how to have it drawn anew
  const CAST_LOOSE = 12e4;
  const CAST_DRAWS = 400;   // how often the game is asked where the roaming legends go, for the chance of each weather
  let cast = null, castBeat = null;
  // How long a step of the time away takes: the game's at the speed set, or OFFLINE_STEP_MS when that is shorter
  const castEvery = () => { const C = NS.CONFIG; return C.ACTION_MS / Math.max(NS.Adventure.speed(), C.ACTION_MS / C.OFFLINE_STEP_MS); };
  // What the save was left at, null when the time away is not played there or goes by more than its dice: the Elite tiers
  // and the leagues wait or are left, and the wild ones of a chapter are met on draws of the moment. kind: 'catch', the
  // legend or the boss (id, shiny, star: at its ✦); 'gem', a chapter's Mega Raid while it has a stone left to give; 'run',
  // of the Battle Tower or the Candy Factory (run); 'roam', a roaming legend on the way of the chapter it was left at,
  // which the time away never meets: the game has a wild one in its place then; 'fight', the same left in the middle of
  // its fight, which the time away ends. boss: a catch's fight as its card on Battles has it, for castSet. ends: when the
  // game shuts it to one coming in (castEnds); shut: it has by now. Read only: the Tower's module drops a run of a week
  // gone by from the save when asked for it, which the game still tells of as it plays the time away
  function castAt() {
    const { LegendZones: LZ, MegaRaid: MR, Raids: RD, Tower: TW } = NS, S = NS.Game.S, { zone: z, event: v, tower } = S.adv;
    const at = (x) => ({ kind: 'catch', id: null, shiny: false, star: false, run: null, ends: Infinity, shut: false, ...x });
    if (tower) {
      const run = tower.kind || 'tower', on = S[run]?.run;
      if (run === 'candy') return on ? at({ kind: 'run', run }) : null;
      return on?.week === TW.weekKey() ? at({ kind: 'run', run, ends: TW.weekEnds() }) : null;
    }
    if (v) return v.raid && !v.fete && !S.raids?.done?.[`${v.reg}|${v.date}`] ? at({ id: RD.formOf(v.id, v.reg, v.date), shiny: true, boss: { kind: 'raid', reg: v.reg, pity: RD.pity(v.reg, v.date) || 0 }, ends: castEnds('raid', v.date) }) : null;
    if (!z) {
      const met = S.adv.battle?.roam, id = met || S.adv.nodes.find((n) => n.roamer && !S.roam?.caught?.includes(n.roamer))?.roamer;
      return id ? at({ kind: met ? 'fight' : 'roam', id, shut: true }) : null;
    }
    const zone = LZ.get(z.id);
    if (!zone || z.won || z.riddle) return null;
    // Arceus's capture is over by what was last read online, but the fall of its second shield, which opens it again, may
    // not have been read yet: the game reads it as it is continued (since v0.6.422), and no line says it is shut before
    if (zone.wb && NS.WorldBoss.unread?.()) return null;
    if (z.mch) {
      const left = raidStones(z.mch);
      return left.length ? at({ kind: 'gem', id: z.foe ?? zone.boss, shiny: left[0] }) : null;
    }
    const star = z.chroma >= 1, id = z.foe ?? z.id;
    if (z.elite && !star && !z.mcap) return null;
    // A Legendary Mega Raid is played up to the end of its day whenever one comes in (since v0.6.311), which the port looks
    // at; shut once another week is on, or when the week's boss is known to be another
    const boss = star || zone.mega ? { kind: zone.mega ? 'mraid' : 'elite', id: z.id, tier: star ? BT_CHROMA : BT_MCAP } : { kind: zone.wb ? 'wbz' : 'zone', reg: zone.region, foe: id };
    if (zone.mega) return at({ id, shiny: star, star, boss, shut: MR.weekKey() !== MR.weekKey(S.lastTick) || (!!MR.week() && !MR.isBoss(z.id)) });
    return at({ id, shiny: star, star, boss, ends: castEnds(z.elite ? 'elite' : zone.wb ? 'wbz' : 'zone', null, z.id, id) });
  }
  // When the game shuts a fight by itself, by the kind its card has (Infinity: never): a raid with its day, one of a day
  // gone by staying as it is; a Legendary Mega Raid with its own day; Arceus, its Elite tiers and its shiny too (since
  // v0.6.40), with its capture; a zone of forms (Deoxys's) with its week, as the game then draws another of those yet to
  // be caught, the first one alone staying until it is. The game goes by the moment one comes in, not by that of the
  // steps played, but for a Legendary Mega Raid (castAt)
  function castEnds(kind, date, id, foe) {
    const { LegendZones: LZ, MegaRaid: MR, Raids: RD, Tower: TW, WorldBoss: WB } = NS, wb = kind !== 'raid' && LZ.get(id)?.wb ? WB.state() : null, forms = kind === 'zone' && LZ.get(id)?.forms;
    if (kind === 'raid') return date === RD.dateKey() ? RD.nextDay() : Infinity;
    if (forms) return foe === forms[0] ? Infinity : TW.weekEnds();
    return kind === 'mraid' ? MR.weekEnds() : wb?.phase === 'capture' ? wb.captureEnd : Infinity;
  }
  // The team, with what its fights turn on: one a friend lends changes as they raise it. With a raid's, those lent that
  // join it at its next try, each with your friendship, which comes with the list of friends
  const castTeam = () => {
    const { Game: G, Raids: RD, FriendLend: FL } = NS, S = G.S, v = S.adv.event, of = (m) => [m.uid, m.id, m.level, m.rank, m.taste];
    const join = v?.raid ? (S.eventTeams?.[RD.teamKey(v.reg)] || []).map((u) => FL.isCopy(u) && S.fl?.copies?.[u]).filter(Boolean) : [];
    return [...G.teamMons().map(of), ...join.map((m) => [...of(m), m.shiny, m.sb, FL.total(FL.friendOf(m.lent.from))])];
  };
  function castUp() {
    const G = NS?.Game, C = NS?.CONFIG, S = G?.S, adv = S?.adv, last = Math.round(+S?.lastTick);
    const at = rulesAccepted && ownsGameLock() && last > 0 && adv?.nodes?.length && !adv.pending && btEngine() ? castAt() : null;
    if (!at || !(at.run || G.teamMons().length)) { cast = null; return; }
    const key = JSON.stringify([last, at, adv.zone, adv.event, adv.battle?.turn, at.run ? S[at.run].run.floor : castTeam(), S.roam?.at]), late = Math.max(0, G.time() - last - C.OFFLINE_MAX_MS), same = cast?.key === key;
    if (same && (!cast.out || (!late === !cast.late && Math.abs(late - cast.late) < 6e4))) return;
    const every = castEvery(), until = Math.min(late ? Infinity : last + C.OFFLINE_MAX_MS - CAST_SPARE, at.ends);
    cast = { ...at, key, last, late, from: last + late, every, until, out: at.shut ? castOne('shut') : null, was: same ? cast.out : null, told: same && cast.told };
    if (!at.shut) castPlay(cast, Math.ceil(C.OFFLINE_MAX_MS / every));
  }
  // One outcome whatever the weather (end: null while it is yet to be played), as castSkies has them
  const castOne = (end) => ({ skies: [{ p: 1, end, steps: 0 }], here: null, held: 0 });
  // The weathers the time away may be played under (skies: w, '' for the place's own), by where that has the roaming
  // legends (roam, none for as the save has them), each with its chance (p), the likeliest first. The game has one still
  // free move on once its quarter of an hour is up, to a chapter drawn by chance, but only while it is open: so once more
  // as the time away is played, and one that comes where the save was left gives it its weather for all of that time.
  // Where they go, and whether the place takes on the weather, the game itself tells, on copies. here: the one of these
  // that where they are now makes, as it stays until held, when the first of them is to move on, or the one that is there
  function castSkies(S) {
    const G = NS.Game, now = G.time(), { GROUPS = [], WEATHER: brings } = NS.CONFIG.ROAMING || {}, ids = GROUPS.flatMap((g) => g.ids);
    const n = S.adv.nodes[0], ch = n.ch ?? S.adv.chapter, { at: was = {}, caught = [] } = S.roam || {}, skies = new Map();
    // The weather the one that is there brings with them so placed; at is brought up to now, as the game does
    const sky = (at, gone) => G.sandbox({ ...S, roam: { at, caught: gone } }, () => { const w = brings[NS.Roaming.here(ch)?.id]; return w && NS.WEATHER.current(n) === w ? w : ''; });
    const free = n.weather === undefined ? ids.filter((id) => !caught.includes(id) && sky({ [id]: { ch, until: Infinity } }, ids.filter((x) => x !== id))) : [];
    if (!free.length) return castOne(null);
    const stay = (at, until) => Object.fromEntries(Object.entries(at).map(([id, x]) => [id, { ...x, until }]));
    const add = (at, p) => {
      const w = sky(at, caught), x = skies.get(w) || { w, p: 0, roam: { at: stay(at, Infinity), caught } };
      x.p += p;
      skies.set(w, x);
      return x;
    };
    const there = free.find((id) => was[id]?.ch === ch && was[id].until > now), held = there ? was[there].until : Math.min(...free.map((id) => was[id]?.until ?? 0));
    const here = held > now ? add({ ...was }, 0) : null;
    for (let i = 0; i < CAST_DRAWS; i++) add(stay(was, 0), 1 / CAST_DRAWS);
    return { skies: [...skies.values()].sort((a, b) => b.p - a.p), here, held };
  }
  // Plays it in slices, so the title screen goes on moving; dropped once the title screen is left. The modules' cache of a
  // run's Pokémon is emptied before each and after it, so the game never takes the copy's for the save's
  async function castPlay(c, steps) {
    const G = NS.Game, text = JSON.stringify(G.S);
    try {
      const out = castSkies(G.S);
      for (const x of out.skies) {
        const save = JSON.parse(text), dice = G.awayDice(c.last), rest = () => { if (c.run) btFloorRest(c.run, save); };
        if (x.roam) save.roam = x.roam;
        // The Tower's week record put out of reach, as in btFloorRun: a floor past it is told to the news feed
        if (c.run === 'tower') save.tower.best = { week: save.tower.run.week, floor: Number.MAX_SAFE_INTEGER, ms: 0 };
        for (let run = null, done = false; !done;) {
          G.sandbox(save, () => {
            G.setDice(dice);
            try { rest(); run ||= btEngine().away(save.adv, c.from, c.every, steps, c.late ? CAST_LOOSE : 0); done = run.run(Date.now() + (document.hidden ? 200 : 16)); }
            finally { G.setDice(null); G.setClock(null); rest(); }
          });
          if (done) Object.assign(x, run.out);
          else await new Promise((resolve) => setTimeout(resolve, 0));
          if (cast !== c) return;
        }
      }
      c.out = out;
    } catch (err) { fault('title', err); c.out = castOne('failed'); }
    if (cast === c) decorateTitle();
  }
  // Why there is no telling what comes of it ('' when there is): too many as fast as each other, named; one of your team
  // can be swapped out, but for a run's
  const castWhy = (o, kind) => (o.end === 'tie' ? T().castTie(o.tied.map((id) => rawName(id)), kind !== 'run') : '');
  // The moment Continue brings an outcome from, not before since
  const castReady = (c, o, since) => Math.max(c.from + o.steps * c.every, c.last + CAST_LEAST, since) + CAST_SPARE;
  // Which of the skies' outcomes is told of (o), from since on and until when. As long as the roaming legends stay where
  // they are, that one's, once it has the catch; past that they are drawn. Is it caught under every sky, then the last of
  // them, by which it is sure, with the likeliest's where that is a minute sooner (soon: at, and p, the chance in % by
  // then). Else the likeliest's, with that chance when it has the catch (p), and that it may be otherwise (maybe)
  function castWeigh(c, now) {
    const { skies, here, held } = c.out || c.was, since = here?.w ? held : 0, stay = Math.min(c.until, held - CAST_SPARE);
    if (here && now < stay && (c.late || (here.end === 'caught' && castReady(c, here, 0) < stay - 6e4))) return { o: here, since: 0, until: stay };
    const all = skies.filter((x) => x.p), top = all[0], at = castReady(c, top, since), got = (x) => x.end === 'caught' && castReady(c, x, since) < c.until, sure = all.every(got);
    const o = sure ? all.reduce((a, b) => (b.steps > a.steps ? b : a)) : top, p = Math.min(99, Math.round(100 * all.reduce((sum, x) => sum + (got(x) && x.steps <= top.steps ? x.p : 0), 0)));
    return { o, since, until: c.until, p: !sure && got(top) ? p : 0, soon: castReady(c, o, since) - at > 6e4 ? { at, p } : null, maybe: !sure && all.length > 1 };
  }
  // Which Ball the catch comes with (n), and that entering early or again changes nothing. Where a capture berry brings it
  // forward that holds only while the berry works, which may be up by then: the Ball with it and the one without
  function castSet(c, n) {
    const t = T(), key = c.boss && NS.Game.S.buffs?.capture?.key, bare = key && castBall(c.boss, 0, true), on = key && Math.min(n ?? Infinity, castBall(c.boss) ?? Infinity);
    return key && on < (bare ?? Infinity) ? t.castBallOn(itemName(key), on, bare) : t.castSet(c.kind, n);
  }
  // The line's look, and what it says: the news, then what to do about it
  function castSay(c) {
    // The game counts on its own clock; the hours said are the device's
    const t = T(), now = NS.Game.time(), clock = (at) => hourText(Date.now() + at - now), whole = (at) => hourText(Math.ceil((Date.now() + at - now) / 6e4) * 6e4);
    if (!(c.out || c.was) || NS.Cloud?.checking || !(NS.Clock.sure || NS.Clock.kept)) return ['', t.castRun(c.kind)];
    const { o, since, until, p, soon, maybe } = castWeigh(c, now), also = maybe ? [t.castRoam] : [];
    if (o.end === 'failed') return null;
    // Its last step, and the moment Continue brings its end from, said as the first whole minute after it; by when to enter
    // stands on a line of its own, with why: the game shuts it then, or that is the longest time away. Past that, it is
    // good for the moment only, whenever the game shuts it
    const end = c.from + o.steps * c.every, at = castReady(c, o, since), left = c.late ? 0 : at - now, hours = NS.CONFIG.OFFLINE_MAX_MS / 36e5;
    const togo = t.castLeft(t.castSpan(Math.ceil(left / 1000)));
    if (o.end === 'caught' && at < until) {
      const by = c.late || until === Infinity ? t.castSoon : (until === c.ends ? t.castCloses : t.castBy)(clock(until));
      if (left <= 0) return ['now', t.castNow(c.kind, p), ...also, by];
      const early = soon ? [soon.at > now ? t.castFrom(whole(soon.at), c.kind, soon.p) : t.castNow(c.kind, soon.p)] : [];
      return ['wait', t.castFrom(whole(at), c.kind, p), togo, ...early, ...also, by, castSet(c, o.won)];
    }
    if (o.end === 'over') return at >= until ? null : left > 0 ? ['wait', t.castEnds(whole(at), o.floor), togo, ...also, ...(left > CAST_LONG ? [t.castRedo] : [])] : ['', t.castEnded(o.floor), ...also, t.castGo];
    const why = castWhy(o, c.kind);
    if (why) return [...(end - c.from < 6e5 ? ['', t.castNo(c.kind), why] : ['', t.castTill(clock(end), c.kind), t.castThen(why)]), ...also];
    if (o.end === 'shut' && !o.steps) return ['', t.castOver(c.kind), t.castGo];
    if (o.end === 'shut' || c.ends < end) return ['', t.castShut(clock(Math.min(end, c.ends)), c.kind), t.castGo];
    if (o.end === 'turn') return ['', t.castLate(hours), t.castGo];
    // New dice may bring a run what these do not
    return c.run ? ['', t.castOn(hours, o.floor), ...also, t.castAgain] : ['', t.castNone(c.kind), ...also, castSet(c, c.boss && castBall(c.boss))];
  }
  // What it was left at, as the line names and shows it: the run's pictures are those of its card on Battles
  const castName = (c) => (c.run ? (c.run === 'candy' ? T().btCandy : T().btTower) : rawName(c.id) + (c.star ? ' ✦' : ''));
  const castPic = (c) => (c.run ? `<img src="${esc(c.run === 'candy' ? itemSrc('rare-candy') : BT_TOWER_PIC)}" width="56" height="${c.run === 'candy' ? 32 : 48}" alt="">` : spr(c.id, 56, 48, c.shiny));
  function decorateTitle() {
    const go = document.querySelector('.title-fx .ti-go');
    if (!go) { cast = null; clearInterval(castBeat); castBeat = null; return; }
    castBeat ||= setInterval(() => part('title', decorateTitle), 1000);
    castUp();
    const say = cast && castSay(cast);
    let el = go.parentElement.querySelector(':scope > .cc-cast');
    if (!say) { el?.remove(); return; }
    loadNames(lang);
    const [look, news, ...todo] = say, name = castName(cast);
    if (look === 'now' && !cast.told) { cast.told = true; if (document.hidden) announce(`${news} · ${name}`); }
    if (!el) {
      el = document.createElement('div');
      go.after(el);
    }
    // The game's font draws its figures small beside Chinese text
    const big = (s) => (lang === 'zh' ? esc(s).replace(/\d[\d:]*/g, '<em>$&</em>') : esc(s));
    const html = `${castPic(cast)}<span>${esc(`${T().castName} · ${name}`)}</span><b>${big(news)}</b>${todo.map((s) => `<small>${big(s)}</small>`).join('')}`;
    if (el.dataset.state === `${look}${html}`) return;   // identical writes would retrigger the page observer
    el.dataset.state = `${look}${html}`;
    el.className = `cc-cast${look ? ` cc-${look}` : ''}`;
    el.title = T().help.cast;
    morph(el, html);
    hydrate(el);
  }

  // ---- On the fight's card (Battles), for it to be known of while playing ----
  // Which Ball holds is known while the game runs too (castBall), and about how long each of the card's teams takes to
  // it; the dice of the fights before it are set the moment the game is left. So the hour takes a reload, which a button
  // does where the game is at that fight. What would leave the hour untold is said here first, while the team can still
  // be changed.
  const CAST_PEEK = 400;   // the steps looked ahead for too many as fast as each other: a fight or two
  let castSeen = null;
  // What the time away brings at a card's fight, as castAt tells it: null where the game does not play it, or by more than
  // its dice, or has it no more to give (a Legendary Mega Raid's capture made); and whether the game is at it now
  const castKind = (f) => (f.kind === 'tower' || f.kind === 'candy' ? 'run' : f.kind === 'mch' ? 'gem' : (f.kind === 'raid' && !f.done) || f.kind === 'zone' || f.kind === 'wbz' || (btElite(f) && (f.tier === BT_CHROMA || (f.tier === BT_MCAP && !NS.MegaRaid.capDone(f.id)))) ? 'catch' : null);
  function castHere(f) {
    const { zone: z, event: v, tower } = ADV() || {};
    if (f.kind === 'tower' || f.kind === 'candy') return !!tower && (tower.kind || 'tower') === f.kind;
    if (f.kind === 'raid') return !!v?.raid && !v.fete && v.reg === f.reg && v.date === f.date;
    if (!z || z.won || z.riddle || z.id !== f.id) return false;
    if (f.kind === 'mch') return z.mch === f.mch && raidStones(z.mch).length > 0;
    return (z.foe ?? z.id) === f.foe && (btElite(f) ? !!z[f.tier === BT_CHROMA ? 'chroma' : 'mcap'] : !z.elite && !z.mch);
  }
  // Which of the Balls thrown at a card's boss from now on holds (bossBall), each at the game's chance for it: at a
  // legend's zone and a Legendary Mega Raid by those thrown there before it; a raid's is sure once PITY have been thrown.
  // A capture berry working there lifts a raid's chance and a zone's, and no other (bare: as without it). from: so many
  // thrown elsewhere first
  function castBall(f, from = 0, bare = false) {
    const C = NS.CONFIG, n = f.kind === 'zone' ? legTries(f.foe) : 0, up = bare ? 1 : berryMult('capture', f.reg);
    if (f.kind === 'raid') return bossBall(() => C.RAID.CATCH * up, C.RAID.PITY - f.pity, from);
    return bossBall(f.kind === 'zone' ? (k) => legendBall(n + k) * up : f.kind === 'wbz' ? () => C.WORLDBOSS.CATCH : cxRate(f.id, f.tier === BT_CHROMA), Infinity, from);
  }
  // The same as the card says it: with a capture berry that makes it an earlier one, the one without too
  function castBallText(f, ball) {
    const on = buffOn('capture', f.reg), bare = on ? castBall(f, 0, true) : ball;
    return ball === bare ? T().castBall(ball) : T().castBallOn(itemName(on.key), ball, bare);
  }
  // How long a team as worked out (x) takes to that Ball on average, Infinity when it never wins: each win throws one, and
  // a step goes to the next fight
  const castTakes = (x, ball) => (x.wins ? ball * x.n / x.wins * (x.all + 1) * castEvery() : Infinity);
  // From when to when a card's fight can be left to the time away: now, or, shut now, as it next opens (btWhen), up to
  // when the game shuts it (castEnds). A zone with its hours or its moon sends you out as they turn, found by the game's
  // own check on its clock: an hour at a time, then to the minute, looked at once a minute. The next Legendary Mega Raid
  // has yet to open, on the day this one's week is over
  function castStay(f, r) {
    const G = NS.Game, LZ = NS.LegendZones, now = G.time(), zone = btZone(f) && LZ.get(f.id), minute = Math.floor(now / 6e4);
    if (f.ahead) return [now, Infinity];
    if (!zone?.when && !zone?.moon) return [now, castEnds(f.kind, f.date, f.id, f.foe)];
    if (r.stay?.minute !== minute) {
      const from = btWhen(f) || now, last = from + NS.CONFIG.OFFLINE_MAX_MS, shut = (at) => { G.setClock(at); return LZ.shut(f.id); };
      let end = Infinity;
      try {
        for (let on = from; end === Infinity && on < last; on += HOUR) {
          if (!shut(on + HOUR)) continue;
          let off = on + HOUR;
          for (let mid; off - on > 6e4;) if (shut(mid = (on + off) / 2)) off = mid; else on = mid;
          end = Math.floor(off / 6e4) * 6e4;
        }
      } finally { G.setClock(null); }
      r.stay = { minute, span: [from, end] };
    }
    return r.stay.span;
  }
  // What would leave it untold where the game is (castWhy), looked at once for a place and a team: where the foe is always
  // the same one, those of the team too many of which are as fast. The place by what names it, as the game keeps on it how
  // long it was played
  function castHalt(kind) {
    const G = NS.Game, S = G.S, { zone: z, event: v } = S.adv, key = JSON.stringify([z && [z.id, z.foe, z.mch, z.elite, z.chroma, z.mcap], v && [v.reg, v.date, v.id], castTeam()]);
    if (castSeen?.key !== key) {
      castSeen = { key, out: {} };
      if (kind === 'catch' && S.adv.nodes.length === 1) try {
        const save = JSON.parse(JSON.stringify(S));
        G.sandbox(save, () => {
          G.setDice(G.awayDice(0));
          try { const run = btEngine().away(save.adv, G.time(), castEvery(), CAST_PEEK); run.run(Infinity); castSeen.out = run.out; }
          finally { G.setDice(null); G.setClock(null); }
        });
      } catch (err) { fault('title', err); }
    }
    return castWhy(castSeen.out, kind);
  }
  // r: the fight worked out, if it is. Then which Ball holds, about how long its teams take to it, and when the game shuts
  // it should that be sooner. Where the game is not at it, or the port is off, there is no hour to tell: that alone, on
  // one line. With the title screen up it says what stands there. A stone's and a run's is there only where the game is
  // at them. A roaming legend's, once worked out, says that the time away never meets it
  function castRowHTML(f, r) {
    const t = T(), kind = castKind(f), on = !!btEngine(), here = on && !!kind && castHere(f), ball = kind === 'catch' && castBall(f), best = ball && r?.best?.n ? r.best : null;
    if (f.kind === 'roam') return r?.best?.n ? `<div class="cc-btcast cc-btone"><span>${t.castOver('roam')}</span></div>` : '';
    if (!here && !best) return '';
    const lines = [], why = here && !cast && kind !== 'run' ? castHalt(kind) : '';
    if (best) {
      const [from, end] = castStay(f, r), off = end - NS.Game.time(), late = best.wins && castTakes(best, ball) > end - from;
      const takes = (x, who = '') => `<span class="cc-nw">${who}${x.wins ? t.castAbout(`<i>${esc(ugHM(castTakes(x, ball)))}</i>`) : t.castNever}</span>`;
      const teams = best.wins && r.now?.n && r.now.uids.join() !== best.uids.join() ? [takes(r.now, `${t.btNow} `), takes(best, `${t.btBest} `)] : [takes(best)];
      lines.push([esc(castBallText(f, ball)), ...teams, ...(late ? [t.castShut((off < 24 * HOUR ? hourText : weekdayAt)(Date.now() + off), kind)] : [])].join(' · '));
    } else if (ball && !cast) lines.push(esc(castBallText(f, ball)));
    if (!here) return `<div class="cc-btcast cc-btone"${on ? ` title="${esc(t.castHere)}"` : ''}><span>${lines[0]}</span>${helpBtn('cast')}</div>`;
    if (cast) lines.push(...(castSay(cast) || ['', t.castNo(kind)]).slice(1).map((s) => esc(s)));
    else lines.push(esc(why ? t.castHalt(why, kind) : t.castHow(kind)));
    const see = why || cast ? '' : `<button type="button" class="cc-radd" data-cast-see${btJob ? ' disabled' : ''}>${t.castSee(kind)}</button>`;
    return `<div class="cc-btcast"><b>${t.castName}</b>${helpBtn('cast')}${see}${lines.map((s) => `<span>${s}</span>`).join('')}</div>`;
  }
