  // ---------- Roaming legendaries ----------
  // The game keeps each roamer's chapter in the save (S.roam.at[id] = { ch, until }) and shows it on its own map.
  // Every run in that chapter puts the roamer on one outdoor wild node. Once `until` passes, the game's 30-second
  // weather tick moves it to a random chapter of its region. Read the save only; never call Roaming.update().
  const ROAM = () => { try { return NS.CONFIG?.ROAMING || null; } catch { return null; } };
  const gameNow = () => { try { return NS.Game.time(); } catch { return Date.now(); } };
  function roamInfo(id) {
    const g = ROAM()?.GROUPS?.find((x) => x.ids?.includes(id)) || null;
    const S = NS.Game.S, R = S.roam || {};
    const unlocked = !!g && (typeof g.unlock === 'string' ? !!S.adv?.badges?.includes(g.unlock) : !!S.dex?.[g.unlock]);
    return { id, regions: g?.regions || [], unlocked, caught: !!R.caught?.includes(id), at: R.at?.[id] || null };
  }
  const roamFree = (id) => { const r = roamInfo(id); return r.unlocked && !r.caught; };
  const roamList = () => (ROAM()?.GROUPS || []).flatMap((g) => g.ids.map(roamInfo)).filter((r) => r.unlocked);
  // The chapter where a free roamer can be met now, in any region you can enter; null while it moves
  function roamChapter(id) {
    const r = roamInfo(id), ch = r.at?.ch;
    return r.unlocked && !r.caught && r.at && r.at.until > gameNow() && Number.isInteger(ch) && ch >= 0 &&
      ch <= (ADV().unlocked | 0) && regionOpen(regionOfCh(ch)) ? ch : null;
  }
  // About how many minutes a free roamer stays where it is (at: its S.roam.at), and that with the place; null while it moves
  function roamMins(at) {
    const ms = Number.isInteger(at?.ch) ? at.until - gameNow() : 0;
    return ms > 0 ? Math.ceil(ms / 60000) : null;
  }
  const roamStay = (at) => { const m = roamMins(at); return m == null ? null : T().roamAt(placeName(at.ch), m); };
  const isRoamer = (id) => !!ROAM()?.GROUPS?.some((g) => g.ids?.includes(id));
  // A roamer has no spawn table. Each run of the chapter the save puts it in meets it once, and a run built
  // before it moved still meets it on the node that holds it.
  function roamSpots(id) {
    if (!roamFree(id)) return [];
    const adv = ADV(), cur = adv.node | 0, nodes = Array.isArray(adv.nodes) ? adv.nodes : [], out = [];
    const spot = (ch, upto) => ({ ch, on: true, exp: 1, upto, when: new Set(), occ: [] });
    const at = nodes.findIndex((n, i) => i >= cur && n?.type === 'wild' && n.roamer === id);
    if (at >= 0) out.push(spot(adv.chapter, nodes.slice(cur, at + 1).filter((n) => n?.type === 'wild' || n?.type === 'trainer').length));
    const ch = roamChapter(id);
    if (ch != null && !out.some((s) => s.ch === ch)) out.push(spot(ch, battlesBy(ch).total));
    return out;
  }
  // It has just left its chapter; the game's next weather tick sets it down again, so wait rather than move on
  function roamLanding(id) {
    const r = roamInfo(id), now = gameNow();
    return r.unlocked && !r.caught && r.regions.some(regionOpen) && !!r.at && r.at.until <= now && now - r.at.until < 120000;
  }
  // Runs that keep missing a target: try other entries for a while. A roamer is skipped until the game moves it.
  const skipFor = (id) => { const at = isRoamer(id) && roamInfo(id).at; return at ? Math.max(60000, at.until - gameNow()) : 10 * 60000; };

  // ---------- Legend zones (game v0.6.1) ----------
  // A legend zone (the legendary panels on the map) holds one legendary, or one of its forms a week. Once you go in, the
  // game repeats the zone by itself, win or lose, until that Pokémon is caught or the zone's time window shuts, then goes
  // back to the chapter you came from. The queue goes in only in the game's own "open" state: a wall inscription, a
  // closed time or moon window and an unmet condition wait for you or the clock (Kalos adds a Cell count, hatched eggs,
  // knock-outs and an Elite item; the game's own progress text says which). Not among these: Arceus and the
  // Legendary Mega Raid (LegendZones.MEGA_ZONES, which zoneOf also returns: never "open", a weekly Elite-like raid),
  // queued by their steps instead (cxPick), and a chapter's Mega Raid (mch), whose boss cannot be caught.
  const LZ = () => { try { return NS.LegendZones || null; } catch { return null; } };
  const zoneFor = (id) => { try { const z = LZ()?.zoneOf(id); return z && !z.wb && !z.mega && !z.mch ? z : null; } catch { return null; } };
  // LegendZones' state and progress write the save as they read it: the doors' record made (zoneDoors), an egg count's
  // start marked (questFrom, as questEggs does) and the week's Aurora form drawn (aurora). Asked on a copy holding
  // those (the game's sandbox, which refuses to nest), the save is left as it is.
  const zoneRead = (fn) => { const S = NS.Game.S; return NS.Game.sandbox({ ...S, adv: S.adv && { ...S.adv, questFrom: { ...S.adv.questFrom } } }, fn); };
  // The legend a zone is fought for (LegendZones.foe) read without drawing it: of a zone of forms, the week's form the
  // game drew, else its first form while not registered, else the one form left; null while the game has yet to draw
  // among more, which it does as the zone is shown or gone into
  function zoneFoe(z) {
    if (z.boss != null) return z.boss;
    if (!z.forms) return z.id;
    const S = NS.Game.S, left = z.forms.filter((f) => !S.dex?.[f]);
    if (S.aurora?.week === NS.Tower.weekKey()) return S.aurora.id;
    if (!left.length) return z.id;
    return left.includes(z.forms[0]) ? z.forms[0] : left.length === 1 ? left[0] : null;
  }
  const ZONE_LOSSES = 5;
  // The zone the queue went into: { zone, foe, back, who }, for a chapter's Mega Raid its stone (raid), at a ✦ step cx,
  // at one it only throws Balls at what for (burn), today's raid among those by its region and day (raidDay);
  // and how it goes there (zoneCount): the runs lost in a row, the most it takes in a raid or at a ✦ step, the run under
  // way (nodes) and what counts as a run not lost (n, zoneGain: in a raid or at a ✦ step the save's wins, as a raid's own
  // count goes up on a loss too since v0.6.30). Kept in the browser but for its run, so a page loaded again goes on in
  // the zone the queue had gone into; over once the game is anywhere else (zoneOver).
  let zoneRun = ((v) => (v && typeof v === 'object' && v.zone != null && v.foe != null && typeof v.who === 'string'
    ? { ...v, lost: +v.lost || 0, n: +v.n || 0, nodes: null } : null))(store.get('zoneRun', null));
  function setZoneRun(run) {
    zoneRun = run;
    if (run) store.set('zoneRun', { ...run, nodes: undefined }); else store.del('zoneRun');
  }
  const zoneGain = (run) => (run.raid || run.cx || run.raidDay ? wonCount() : legTries(run.foe));
  const zoneBack = (zone) => (Number.isInteger(zone.back) ? zone.back : ADV().chapter);
  // The zone just gone into, as the queue's; more: what its kind adds
  function zoneIn(zone, more = {}) {
    const run = { zone: zone.id, foe: zone.foe, back: zoneBack(zone), who: trainerKey(), lost: 0, ...more };
    setZoneRun({ ...run, n: zoneGain(run), nodes: ADV().nodes });
  }
  // A new run in the zone: the one before was lost, unless what counts there went up meanwhile. After a reload the run
  // under way is counted from there.
  function zoneCount(run) {
    const nodes = ADV().nodes;
    if (nodes === run.nodes) return;
    const n = zoneGain(run);
    setZoneRun(Object.assign(run, { lost: n > run.n ? 0 : run.lost + (run.nodes ? 1 : 0), n, nodes }));
  }
  const zoneLost = new Set();  // Pokémon it gave up on, until queue hunting is switched off and on
  // A zone whose team the queue could not make ready (zoneTeamTick), set aside for an hour, and why (as raidSkip): the
  // best team that can go in wins too few (low, with p the share), its search did not work out (sim), or that team
  // could not go in (team)
  const zoneSkip = new Map();  // zone id -> { until, why, p }
  const zoneSkipped = (zid) => { const s = zoneSkip.get(zid); return s && s.until > gameNow() ? s : null; };
  // Since v0.6.35 one of a zone's or a League's own team (its key) that leaves the box (to the daycare, the Underground,
  // a trade) keeps its place: the game sets it apart (S.teamAway) as it reads the team (Game.eventTeam), and puts it back
  // in as it next reads it with that one home. Whether one is home and not back in yet:
  const teamBack = (key) => (NS.Game.S.teamAway?.[key] || []).some(([u]) => NS.Game.getMon(u));
  // A fight's own team as the game would read it now, the save left as it is
  function ownTeam(key) {
    const G = NS.Game, S = G.S, team = S.eventTeams?.[key] || [];
    if (!teamBack(key)) return team;
    return G.sandbox({ ...S, eventTeams: { ...S.eventTeams, [key]: [...team] }, teamAway: { ...S.teamAway, [key]: [...S.teamAway[key]] } }, () => [...G.eventTeam(key)]);
  }
  // The zone's own team as the save holds it, and of it those the game takes out the next time it reads it, as going in
  // or showing the zone's page does: any not in the box now, or kept out of the zone by the region's rules (Game.can);
  // each as the Pokémon where it is, for its name
  function zoneDrops(z) {
    const G = NS.Game, team = G.S.eventTeams?.[`zone:${z.id}`];
    if (!Array.isArray(team)) return [];
    const out = team.filter((u) => { const m = G.getMon(u); try { return !m || G.can(m, 'zone', z.id) != null; } catch { return false; } });
    if (!out.length) return out;
    const all = heldMons();
    return out.map((u) => all.find(({ m }) => m.uid === u)?.m || { uid: u });
  }
  // The zone's own team holds none the game would keep (none set, or all of it dropped, and none back home): going in,
  // the game sends the main team, a team in training as like as not
  const zoneBare = (z, drops) => { const key = `zone:${z.id}`, team = NS.Game.S.eventTeams?.[key]; return (!Array.isArray(team) || team.length <= drops.length) && !teamBack(key); };
  // A queued Pokémon's zone, its state and this week's form; open when the queue may go in now. Its week (itsWeek): the
  // week's form is it, or the game has yet to draw one among more and it is one not registered, which the game draws as
  // the queue goes in. While the game would drop some of the zone's team (zoneDrops), or send the main team as the zone
  // has none (bare), the queue first puts a team in that can go (zoneTeamTick), and leaves the zone for its hour once
  // that did not work out (aside).
  function zoneInfo(id) {
    const z = zoneFor(id);
    if (!z) return null;
    let state = 'locked', foe = null;
    try { state = zoneRead(() => LZ().state(z)); foe = zoneFoe(z); } catch {}
    const lost = zoneLost.has(id), spent = !!z.forms && !!NS.Game.S.dex?.[id], drops = zoneDrops(z), bare = zoneBare(z, drops), aside = drops.length || bare ? zoneSkipped(z.id) : null;
    const itsWeek = foe === id || (foe == null && !!z.forms?.includes(id));
    return { zone: z, state, foe, itsWeek, lost, spent, drops, bare, aside, open: state === 'open' && itsWeek && regionOpen(z.region) && !lost && !spent && !aside };
  }
  // A zone's name, its region before it on another side; the Legendary Mega Raid by its own, as the game shows it
  const zoneName = (z) => (z.mega && NS.MegaRaid?.PLACE ? tr(NS.MegaRaid.PLACE) : (z.region && z.region !== curRegion() ? `${regionName(z.region)} · ` : '') + tr(z.zone || ''));
  const legTries = (id) => { try { return +NS.Game.S.legTries?.[id] || 0; } catch { return 0; } };
  // The chance a Ball holds at a zone's legend after so many thrown at it (legTries), no capture berry counted: the
  // legends' own rate, up by LEGEND_PITY.STEP a Ball once FROM of them missed (since v0.6.33), capped as any catch. Not
  // for an Elite, a ✦, a Mega Raid, Arceus or a roaming legend, whose Balls hold at rates of their own
  function legendBall(tries) {
    const C = NS.CONFIG, P = C.LEGEND_PITY;
    return Math.min(C.CAPTURE_MAX, C.LEGENDARY_CAPTURE_RATE / 255 + (P ? Math.max(0, tries - P.FROM + 1) * P.STEP : 0));
  }
  // Still in the zone the queue went into, by what the save's zone says: the game keeps it as it is while it repeats the
  // zone, and over a reload. A step the queue did not go in for (a ✦ or the Legendary Mega Raid's capture, by zoneRun's
  // cx and cap) is not its own, nor is an Elite tier or a wall inscription ever.
  const ownZone = (adv) => {
    const z = adv.zone, r = zoneRun, e = adv.event;
    if (r?.raidDay) return !!e?.raid && !e.fete && e.reg === r.raidDay.reg && e.date === r.raidDay.date && zoneBack(e) === r.back && r.who === trainerKey();
    return !!z && !!r && z.id === r.zone && z.foe === r.foe && zoneBack(z) === r.back && !z.riddle && !!z.chroma === !!(r.cx && !r.cap) && !!z.mcap === !!(r.cap && z.id !== ARCEUS) && !!z.elite === !!(z.chroma || z.mcap) && r.who === trainerKey();
  };
  const zoneOver = () => { if (zoneRun && !ownZone(ADV())) setZoneRun(null); };
  const zoneWhere = (run) => zoneName(LZ().get(run.zone));
  // When a closed zone's time or moon window opens next, within FAR days
  function zoneNext(z) {
    const open = (t) => (z.moon ? condAt('night', t) && LZ().moon(t) === z.moon : z.when ? condAt(z.when === 'night' ? 'night' : 'day', t) : true);
    try { return changeTimes(gameNow(), FAR * 24).find(open) ?? null; } catch { return null; }
  }

  // ---------- A legend zone's ✦ step, for the queue ----------
  // Past Elite V the game holds the zone's legend, shiny, at the ✦ step while the zone's Elite is open (chromaStage: 2
  // to catch it, from Elite V on since v0.6.291, with no win needed first; 3 once caught). A zone of one of a legend's
  // forms (chromaOf: Genesect's Drives, since v0.6.24) has no Elite: its step is open at stage 2, once the legend's
  // shiny and the form are caught. The game fights it again after each loss and after each win whose Ball
  // (ELITE.CHROMA.CATCH) does not catch, until the catch; it keeps the Balls thrown (cxOf: for a zone of forms, this
  // week's form's). A step queued from its Battles row ({ id: its zone, reg, cx }) goes while open (cxPick), its team
  // made ready first (cxTeamTick).
  // So do the week's Legendary Mega Raid (its Mega the zone) and Arceus: both have a ✦ step, and before it a capture step
  // of their own (cap), fought the same way until the catch: the raid's at Elite I (BT_MCAP), open on its day; Arceus's
  // once its shield has fallen (WorldBoss, its zone fought at no tier). Arceus can be caught again, and its ✦, each time
  // it comes. The game's own check of Arceus's Elite asks its server anew, so what that check reads is read here instead.
  const ARCEUS = 493;
  // The Legendary Mega Raid's getters, asked on a copy of the records they set up in the save (as btFights does)
  const megaRead = (fn) => { const S = NS.Game.S, copy = (v) => (v == null ? v : JSON.parse(JSON.stringify(v))); return NS.Game.sandbox({ ...S, mega: copy(S.mega), megaRaid: copy(S.megaRaid) }, () => fn(NS.MegaRaid)); };
  function cxCaught(id, cap = false) {
    try { return !cap ? cxStage(id) === 3 : id === ARCEUS ? !!NS.WorldBoss.caught() : !!NS.MegaRaid.capDone(id); } catch { return false; }
  }
  function cxStage(id, cap = false) {
    try {
      if (!cap) return +LZ()?.chromaStage(id) || 0;
      if (cxCaught(id, true)) return 3;
      return (id === ARCEUS ? btWorldBoss().some((f) => f.kind === 'wbz') : megaRead((MR) => MR.on() && MR.unlocked() && MR.ready(id))) ? 2 : 0;
    } catch { return 0; }
  }
  function cxTries(id, cap = false) {
    try { return +(!cap ? zoneRead(() => LZ().cxOf(id))?.tries : id === ARCEUS ? NS.WorldBoss.tries() : NS.Game.S.elite?.[id]?.mc?.tries) || 0; } catch { return 0; }
  }
  const wonCount = () => { try { return +NS.Game.S.stats?.wins || 0; } catch { return 0; } };
  // The chance of a Ball there, by how many more miss before it (0: the next one). Flat at a legend zone, and at Arceus
  // (its capture's own, WORLDBOSS.CATCH); at a Legendary Mega Raid, where the capture step (not shiny) has Balls of its
  // own, it goes up since v0.6.40, by MEGA_RAID.PITY.STEP for each Ball once FROM have missed (MegaRaid.odds)
  function cxRate(id, shiny = true) {
    const C = NS.CONFIG, rate = (!shiny && id === ARCEUS ? C.WORLDBOSS?.CATCH : C.ELITE?.CHROMA?.CATCH) || 0, up = C.MEGA_RAID?.PITY;
    let mega = false;
    try { mega = !!LZ()?.get(id)?.mega; } catch {}
    if (!mega || !up) return () => rate;
    const rec = NS.Game.S.elite?.[id], tries = +(shiny ? rec?.cx : rec?.mc)?.tries || 0;
    return (more = 0) => pityChance(rate, tries + more, up.FROM + 1, up.STEP);
  }
  const cxPct = (id, shiny = true) => +(100 * cxRate(id, shiny)()).toFixed(2);
  // Which of the Balls thrown at a boss from now on holds (1: the next one). Since v0.6.40 the game draws each by how many
  // the save has thrown at bosses so far (bossN), those at legend zones, ✦ steps, raids, Arceus and roaming legends all in
  // one count, and no longer on the dice of the moment: coming in again draws none anew, but one thrown at another boss
  // meanwhile takes its turn. rate: the chance of a Ball after so many more have missed; sure: the one that always holds,
  // a raid's Master Ball. No capture berry counted, under which one may hold sooner. null: none of the next BOSS_BALLS.
  // from: so many thrown elsewhere before the first
  const BOSS_BALLS = 5000;
  function bossBall(rate, sure = Infinity, from = 0) {
    const G = NS.Game, thrown = (+G.S.bossN || 0) + from;
    for (let k = 1; k <= BOSS_BALLS; k++) {
      const hold = rate(k - 1) ** 0.25;
      if (k >= sure || [0, 1, 2, 3].every((i) => G.fixedRoll('bosscatch', thrown + k, i) < hold)) return k;
    }
    return null;
  }
  const cxQueued = (id, cap = false) => queue.some((e) => e.cx && e.id === id && !!e.cap === cap && !e.got);
  // Its shiny legend (Arceus's by the type its second shield takes, plain without one), and whether its Elite is open
  // now, asked on a copy as the zone's state is (zoneRead)
  function cxFoe(id) { try { const z = LZ().get(id); return !z || (z.wb && !NS.WorldBoss.state().second) ? id : zoneRead(() => LZ().eliteFoe(z)) ?? id; } catch { return id; } }
  function cxOpen(id, cap = false) {
    try {
      const z = LZ().get(id);
      if (!z) return false;
      if (z.mega) return !!megaRead((MR) => MR.open(id));
      if (z.wb) return cxStage(id, cap) === 2 && NS.WorldBoss.open() && NS.WorldBoss.state().phase === 'capture' && !NS.Cloud?.hold;
      return z.chromaOf != null ? cxStage(id) === 2 : !!zoneRead(() => LZ().eliteOpen(z));
    } catch { return false; }
  }
  // When a step that is shut opens next: one its zone's time or moon window shuts, within FAR days; the Legendary Mega
  // Raid's on its next day, once the game has said it is that Mega's
  function cxNext(id, cap = false) {
    if (cxStage(id, cap) !== 2 || cxOpen(id, cap)) return null;
    try {
      const z = LZ().get(id);
      if (z.mega) return megaRead((MR) => { const next = MR.closed() ? MR.next() : null; return next && (next.bosses || [next.boss]).includes(id) ? MR.weekEnds() : null; });
      return !z.wb && zoneRead(() => LZ().eliteShown(z)) ? zoneNext(z) : null;
    } catch { return null; }
  }
  // A step set aside for an hour, and why (as zoneSkip): its best team wins too few (low, with p the share), its search
  // did not work out (sim), that team could not go in (team), or it lost too many fights in a row (lost)
  const cxSkip = new Map();  // zone id -> { until, why, p }
  const cxSkipped = (id) => { const s = cxSkip.get(id); return s && s.until > gameNow() ? s : null; };
  function cxPick(e) {
    const cap = !!e.cap;
    return cxStage(e.id, cap) === 2 && !cxSkipped(e.id) && cxOpen(e.id, cap) ? { id: e.id, reg: e.reg, ch: null, ph: null, zone: e.id, cx: 2, ...(cap && { cap }) } : null;
  }
  // The queue button of a ✦ or capture step's row on Battles: takes the step's entry out again, else adds it while the
  // game holds the step (one done the time before makes way)
  function toggleCx(id, cap = false) {
    const was = cxQueued(id, cap), z = LZ()?.get(id);
    if (!was && (!z?.region || cxStage(id, cap) !== 2)) return false;
    queue = queue.filter((e) => !(e.cx && e.id === id && !!e.cap === cap));
    if (was) { saveQueue(); return true; }
    const e = { id, reg: z.region, cx: true, ...(cap && { cap }) };
    queue.push(e);
    placeNew([e]);
    return true;
  }

  // ---------- When a waiting entry can be caught next ----------
  // Day phases, tides and seasons follow the clock. The game draws each chapter's weather per hour from a fixed
  // seed and forecasts it itself (WEATHER.hours: 24 hours on its own pages, as far as asked here). Where a roamer moves
  // next is drawn when it moves. What does not come within 24 hours the queue looks for FAR days ahead, which hold each
  // season (3 days each) and all but the rarest weather.
  const HOUR = 3600e3, AHEAD = 24 * HOUR, FAR = 14;
  const CLOCK_KEYS = ['morning', 'day', 'night', 'tide-low', 'tide-high'];
  const isSeason = (k) => (NS.DAYTIME?.SEASONS || []).some((s) => s.key === k);
  // Like the game: a forced phase, or the first chapter until it is cleared (always day), holds whatever the clock says
  function phaseAt(t) {
    const D = NS.DAYTIME;
    if (t == null) { const k = D.phase().key; return k === 'night' ? 2 : k === 'morning' ? 0 : 1; }
    if (D.forced) return D.PHASES.findIndex((p) => p.key === D.forced);
    const adv = ADV();
    if (NS.STORY.CHAPTERS[adv.chapter]?.day && !(adv.unlocked > adv.chapter)) return 1;
    return D.indexAt(new Date(t));
  }
  // Whether a condition holds at time t (now when null); a weather key compares with the step's weather then
  function condAt(key, t = null, weather = null) {
    try {
      if (key === 'morning' || key === 'day' || key === 'night') { const i = phaseAt(t); return key === 'night' ? i === 2 : key === 'day' ? i !== 2 : i === 0; }
      if (key === 'tide-low' || key === 'tide-high') return NS.STORY.lowTide(t ?? undefined) === (key === 'tide-low');
      if (isSeason(key)) return NS.DAYTIME.season(t ?? undefined)?.key === key;
      return weather != null && weather === key;
    } catch { return false; }
  }
  // The game's own weather forecast for one step, kept for the current hour while the roaming berry's times stay:
  // since v0.6.33 it has a chapter's Mega Raid, and so its weather, stay an hour longer. Worked out anew as the time of
  // day turns, which some weather hangs on: in a time zone half an hour off, that falls within an hour.
  let wxCache = { stamp: '', map: new Map() };
  function stepForecast(ch, step, hours = 24) {
    const S = NS.Game.S, stamp = JSON.stringify([Math.floor(gameNow() / HOUR), NS.DAYTIME.phase().key, S.buffs?.roam, S.link?.side]);
    if (wxCache.stamp !== stamp) wxCache = { stamp, map: new Map() };
    const key = ch + '|' + step.kind + '|' + step.name + '|' + hours;   // a fixed encounter can share its route's name, not its climate
    if (!wxCache.map.has(key)) {
      let list = null;
      try { list = NS.WEATHER.hours({ ch, name: step.name, bg: step.bg, climate: step.climate, indoor: stepIndoor(step, ch), areas: step.areas }, hours); } catch {}
      wxCache.map.set(key, Array.isArray(list) ? list : null);
    }
    return wxCache.map.get(key);
  }
  const weatherIn = (list, t) => { let key = null; for (const h of list || []) { if (!(h.at <= t)) break; key = h.key; } return key; };
  // Moments in the next hours (24, or as many as asked) when a condition can change: weather hours (these hold midnight
  // in Paris, where the game's day and so the Friend Safari's type turn), tides, day phases, the seasons
  function changeTimes(now, hours = 24) {
    const end = now + hours * HOUR, out = new Set();
    const add = (t) => { if (t > now && t <= end) out.add(t); };
    const slot = Math.max(60000, +NS.CONFIG?.WEATHER?.SLOT_MS || HOUR), tide = Math.max(60000, +NS.STORY?.TIDE_MS || 3 * HOUR);
    for (let t = (Math.floor(now / slot) + 1) * slot; t <= end; t += slot) add(t);
    for (let t = (Math.floor(now / tide) + 1) * tide; t <= end; t += tide) add(t);
    const d = new Date(now);
    for (let day = 0; day <= Math.ceil(hours / 24); day++) for (const p of NS.DAYTIME?.PHASES || []) add(new Date(d.getFullYear(), d.getMonth(), d.getDate() + day, p.from).getTime());
    try { for (let t = now, next; (next = NS.DAYTIME.seasonUntil(t)) > t && next <= end; t = next) add(next); } catch {}
    return [...out].sort((a, b) => a - b);
  }
  // The first of those moments, or the end of a berry ruling it out (until), when one of the spot's steps gives the
  // species, or null
  function spotNext(spot, times, hours = 24) {
    let best = null;
    for (const o of spot.occ || []) {
      if (!o.any) continue;   // off for a reason the clock does not change
      const wx = [...o.need, ...o.any].every((k) => CLOCK_KEYS.includes(k) || isSeason(k)) ? null : stepForecast(spot.ch, o.step, hours);
      const holds = (t) => { const w = weatherIn(wx, t); return !(t < o.until) && o.need.every((k) => condAt(k, t, w)) && (!o.any.length || o.any.some((k) => condAt(k, t, w))); };
      const at = (o.until != null ? [...times, o.until].sort((a, b) => a - b) : times).find((t) => (best == null || t < best) && holds(t));
      if (at != null) best = at;
    }
    return best;
  }
  // When an entry that cannot be caught now first can be, within 24 hours, else within FAR days (cached per minute). One
  // with no spots is not kept: a stone whose spot wants another team has none for the plan, while its row asks for when
  // it could be tried.
  let nextCache = { stamp: '', map: new Map() };
  function entryNext(e, spots) {
    if (!spots?.length) return null;
    const stamp = spotCache.stamp + '|' + Math.floor(Date.now() / 60000);
    if (nextCache.stamp !== stamp) nextCache = { stamp, map: new Map() };
    if (!nextCache.map.has(qKey(e))) {
      const now = gameNow(), first = (hours) => {
        const times = changeTimes(now, hours);
        let best = null;
        // Of the places back at once, the one met most
        for (const s of spots) { const at = spotNext(s, times, hours); if (at != null && (!best || at < best.at || (at === best.at && shownRate(s) > shownRate(best.spot)))) best = { at, spot: s }; }
        return best;
      };
      nextCache.map.set(qKey(e), first(24) || first(FAR * 24));
    }
    return nextCache.map.get(qKey(e));
  }
  // The waiting entry that can be caught soonest, for the status line; with the game's auto capture off, only a stone
  // or a ✦ step
  function soonest(plan) {
    const capOff = ADV().capture?.on === false;
    let best = null;
    for (const e of plan.entries) {
      if (capOff && !e.gem && !e.cx) continue;
      const spots = plan.idx.get(qKey(e)) || [], zone = e.cx ? null : zoneInfo(e.id);
      let at = null;
      if (e.cx) at = cxSkipped(e.id) ? null : cxNext(e.id, !!e.cap);
      else if (zone) at = zone.state === 'closed' && !zone.lost ? zoneNext(zone.zone) : null;
      else if (!isRoamer(e.id) && !spots.some((r) => r.on)) at = entryNext(e, spots)?.at ?? null;
      if (at != null && (!best || at < best.at)) best = { id: e.id, gem: e.gem, ...(e.cx && { cx: true, cap: !!e.cap }), at };
    }
    return best;
  }
  // A moment's clock time, after "tomorrow" on another day than today, or than from's when given (a span's end)
  const fmtAt = (t, from = null) => {
    const d = new Date(t), hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    return d.toDateString() === new Date(from ?? gameNow()).toDateString() ? hm : `${T().tomorrow} ${hm}`;
  };
  // A moment days off: its day of the week and clock time
  const weekdayAt = (t) => {
    const d = new Date(t), loc = lang === 'zh' ? 'zh-CN' : 'en-US';
    return `${d.toLocaleDateString(loc, { weekday: 'short' })} ${d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`;
  };
  // A moment up to FAR days off: as fmtAt today and tomorrow, then by its day of the week, from a week on by its date
  const dayAt = (t) => {
    const d = new Date(t), n = new Date(gameNow()), days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5);
    return days < 2 ? fmtAt(t) : days < 7 ? weekdayAt(t) : `${T().monthDay(d)} ${fmtAt(t, t)}`;
  };

