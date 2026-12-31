  // ---------- Battles (game v0.6.1): the chance to win a fight, and the best team in the box for it ----------
  // A fight is played by the game's own battle engine on a copy of the save, as the game's Underground planner plays
  // expeditions (Game.sandbox: the game's save does nothing in there, and the real save stays as it was). Each run seeds
  // the game's dice, so on the same run two teams meet the same rolls and the better one shows in fewer runs.
  // A team is weighed on BT_SCREEN runs; the BT_KEEP best of a round go on BT_CONFIRM runs more, and a team takes over
  // only when it does better there (btTop). The swaps take the BT_CANDS strongest by the game's matchup reckoning and
  // the BT_CANDS strongest by stats (btCands), up to BT_ROUNDS times, none begun past BT_CAP however slow the fights.
  // BT_MS is the time the other searches take.
  const BT_SCREEN = 4, BT_CONFIRM = 24, BT_KEEP = 3, BT_CANDS = 10, BT_ROUNDS = 4, BT_CAP = 30000, BT_FINAL = 60, BT_MS = 15000;
  // A best winning every run of a search plays BT_PROBE runs more, from run BT_PROBE_AT on (apart from the others), and
  // the swaps are screened on BT_HARD at most of the runs it loses (btSearch)
  const BT_PROBE_AT = 200, BT_PROBE = 60, BT_HARD = 4;
  const btSeq = (from, n) => Array.from({ length: n }, (_, k) => from + k);
  // A Candy Factory run goes on until the team falls, so fewer of them and fewer candidates; its floors count out of BT_TOP
  const BT_CANDY_SCREEN = 3, BT_CANDY_CONFIRM = 6, BT_CANDY_CANDS = 4, BT_CANDY_FINAL = 12, BT_TOP = 1000;
  // A Battle Tower run also goes on until no Pokémon is left: as many as the time allows, at least BT_TOWER_MIN and at
  // most BT_TOWER_RUNS, for a fresh run and as many again for the run under way. With its bans tried (btTowerBans), at
  // least BT_TOWER_BAN_MIN fresh and as many with them, offered when they go BT_TOWER_BAN_SURE floors higher on average
  const BT_TOWER_MIN = 4, BT_TOWER_RUNS = 30, BT_TOWER_BAN_MIN = 8, BT_TOWER_BAN_SURE = 1;
  // Of two teams winning as often, the one winning in this share of the other's game time or less counts as faster:
  // each loop of a raid throws one ball, and a fight the queue plays again and again gives more wins an hour with it
  const BT_FASTER = 0.97;
  // Fights played again and again: a chapter's Mega Raid, for its stone's wins, a legend zone, replayed by the queue
  // until the catch, Arceus's capture fight, each win a Ball at the game's rate, and a chapter beaten already (btGymList).
  // Their search goes on past a team winning every run, within its cap, for one as sure and faster.
  const btFarmed = (f) => f.kind === 'mch' || f.kind === 'zone' || f.kind === 'wbz' || (f.kind === 'gym' && !f.next);
  // The steps a team's won runs took on average (btTrial); Infinity with none won
  const btWonSteps = (rs) => { const won = rs.filter((r) => r.win && r.steps > 0); return won.length ? won.reduce((s, r) => s + r.steps, 0) / won.length : Infinity; };
  // A run of these steps in seconds of the game's time at the speed set: each step one action, ACTION_MS at the pace of
  // the speed (the game's own reckoning: SPEED_PACE, else the speed; one not offered counts as the fastest offered below
  // it). NaN without the game's numbers.
  function btRunSecs(steps) {
    const C = NS.CONFIG, ms = +C?.ACTION_MS, set = Math.max(1, +ADV()?.speed || 1), speeds = C?.SPEEDS || [1];
    const sp = speeds.includes(set) ? set : Math.max(1, ...speeds.filter((x) => x <= set));
    return ms > 0 ? (steps * ms) / (C.SPEED_PACE?.[sp] ?? sp) / 1000 : NaN;
  }
  const BT_ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  // The ✦ step past Elite V, as the game numbers it when it starts it: the area's legend fought as a shiny at Elite V
  const BT_CHROMA = 6;
  // The Legendary Mega Raid's capture step, as the game numbers it (MegaRaid.nextStep; since v0.6.245 its first step,
  // until MegaRaid.capDone): the Mega fought as at Elite I, one Ball thrown on each win, Elites I to V open once caught
  const BT_MCAP = 7;
  // Its steps as the game's reward track lays them out: the capture, Elite I to V, the ✦
  const BT_MEGA_STEPS = [BT_MCAP, 1, 2, 3, 4, 5, BT_CHROMA];
  let btRes = {}, btJob = null, btAll = null;
  // The step picked on a Legendary Mega Raid's card, by its zone, for the page's life: its fight is worked out at that
  // step, else at the one the game has it at
  const btMegaPick = {};
  // The tab picked on the Battles page: a kind of fight (the game's Event page as one: Arceus, the raids, the daily
  // modes and the Battle Tower; the Mega Raids as one; the roaming legends with the legend zones) and, for legend zones
  // and Elite legends, a region. One with no fight left falls back to the first with one; one kept from an earlier
  // version (the daily modes' or the Tower's own) to the Events one (kept as 'raid').
  const BT_VIEWS = ['raid', 'zone', 'elite', 'mega', 'league', 'gym'];
  let btView = oneOf(store.get('btView', 'raid'), BT_VIEWS, 'raid'), btReg = String(store.get('btReg', '') || '');
  // Fought as the game fights a legend zone: legend zones, Elite tiers, the week's Legendary Mega Raid (tier by tier, as
  // an Elite area), the Mega Raids of the chapters and Arceus's capture fight (the game's legend zone of it, wbz); the
  // second and third as an Elite tier
  const btZone = (f) => f.kind === 'zone' || f.kind === 'elite' || f.kind === 'mraid' || f.kind === 'mch' || f.kind === 'wbz';
  const btElite = (f) => f.kind === 'elite' || f.kind === 'mraid';
  // The Elite tier the game fights at: the ✦ step is Elite V, the capture step Elite I
  const btFightTier = (f) => (f.tier === BT_CHROMA ? 5 : f.tier === BT_MCAP ? 1 : f.tier);
  // The fights the game's Event page holds, the week's Legendary Mega Raid among them
  const btHub = (f) => f.kind === 'wb' || f.kind === 'wbz' || f.kind === 'raid' || f.kind === 'mraid' || f.kind === 'bloc' || f.kind === 'candy' || f.kind === 'tower';
  // A turn for the page (ugTask) between two runs of the search under way, or two pieces of a long one, which waits there
  // while none may be played (simWait), and whether one is due, BT_TURN ms after the last; and the clock its time limits
  // go by, which stands still in that wait
  const BT_TURN = 30;
  let btTurnAt = 0;
  const btYield = async () => { await ugTask(); if (btJob) await simWait(btJob); btTurnAt = Date.now(); };
  const btDue = () => Math.abs(Date.now() - btTurnAt) > BT_TURN;
  const btClock = () => Date.now() - (btJob?.held || 0);
  // The Elite tier an area fights next: the one after the best beaten, or past Elite V the ✦ step while the game holds
  // it (its chroma stage 2, the shiny to catch: one Ball on each win); in a zone of one of a legend's forms (chromaOf)
  // only that step; 0 with none left. Elite V once beaten can be fought again since v0.6.33 (LegendZones.eliteReplay),
  // but gives nothing, so it is not listed
  function btTierOf(z) {
    const LZ = NS.LegendZones;
    if (z.chromaOf != null) return LZ.chromaStage?.(z.id) === 2 ? BT_CHROMA : 0;
    const tier = (LZ.eliteBest(z.id) || 0) + 1;
    if ((NS.CONFIG.ELITE?.TIERS || []).includes(tier)) return tier;
    return LZ.chromaStage?.(z.id) === 2 ? BT_CHROMA : 0;
  }
  const btTierKey = (tier, chroma) => (tier === BT_CHROMA ? `c${chroma}` : tier);
  // A Legendary Mega Raid's fight: its week and step (its ✦ always the shiny to catch), one ahead of its day apart
  const btMegaKey = (id, week, tier, ahead) => `mraid:${id}:${week}:${btTierKey(tier, tier === BT_CHROMA ? 2 : 0)}${ahead ? ':ahead' : ''}`;
  // A legend zone's place in its region's list on the game's Adventure page (Screens.map), top to bottom: the chapters
  // before the League, each followed by the zones it holds, the League, the zones no chapter holds, then the chapters
  // after the League with theirs. A zone's chapter as the game finds it: none for an end zone, the one it names (at),
  // else the chapter before the League whose leader (its last gym) gives the zone's badge, else the one with a route of
  // the zone's name. In a chapter the zones go as LegendZones.of has them.
  function lzPlace(z) {
    const ST = NS.STORY, chs = ST.chaptersOf(z.region), leagues = chs.filter((c) => ST.CHAPTERS[c]?.league);
    const badge = (c) => ST.CHAPTERS[c].steps.filter((s) => s.kind === 'gym').pop()?.badge;
    const ch = z.end ? null : z.at ? NS.LegendZones.atChapter(z)
      : chs.find((c) => (z.badge ? !ST.CHAPTERS[c].league && badge(c) === z.badge : ST.CHAPTERS[c].steps.some((s) => s.kind === 'route' && s.name === (z.near || z.zone)))) ?? null;
    return ch != null && ch >= 0 ? ch : leagues.length ? leagues[leagues.length - 1] + 0.5 : Infinity;
  }
  // The fights: legend zones whose legend is still to catch, the next Elite tier of each caught legend (the ✦ step past
  // Elite V) and of each league, the roaming legends still free, the chapters' Mega Raids open now, the gyms the planner
  // lists (btGymList); then, as the game's Event page lists them, Arceus, today's raids, the week's Legendary Mega Raid,
  // the daily modes and the Battle Tower. asGame: the Legendary Mega Raid at the step the game has it at, whichever its
  // card shows.
  function btFights(asGame = false) {
    const LZ = NS.LegendZones, adv = ADV(), list = [];
    if (!LZ?.ZONES || !adv) return list;
    const tiers = NS.CONFIG.ELITE?.TIERS || [];
    // Asked on a copy (zoneRead), as an Elite tier's shown and open ask the zone's state too
    try {
      zoneRead(() => {
        // Arceus has no ordinary zone in the list. Once the second shield falls, its Elite belongs to this
        // edition and these types. Ask the parts of eliteOpen that do not refresh the boss from the server.
        const WB = NS.WorldBoss, st = WB?.state?.();
        if (st?.phase === 'capture' && st.second?.fallAt && !NS.Cloud?.hold) {
          const z = LZ.get(493);
          if (z?.wb && LZ.eliteShown(z) && LZ.wbNormal()) {
            const tier = btTierOf(z), chroma = tier === BT_CHROMA ? 2 : 0, trio = WB.trio(st), foe = chroma ? LZ.chromaFoe(z) : LZ.eliteFoe(z);
            if (tier) list.push({ kind: 'elite', key: `elite:${z.id}:${btTierKey(tier, chroma)}:${st.n}:${trio?.join('-') || foe}`, id: z.id, reg: z.region, foe, tier, chroma, ed: st.n, trio, team: `zone:${z.id}` });
          }
        }
        for (const z of [...LZ.ZONES, ...(LZ.ROAM_ZONES || [])]) {
          if (z.wb) continue;
          try {
            // A legend still to catch in a region reached; an Elite tier needs the legend caught, so its region was reached
            const st = LZ.state(z), tier = btTierOf(z), chroma = tier === BT_CHROMA ? LZ.chromaStage(z.id) : 0;
            if (!z.roam && regionOpen(z.region) && (st === 'open' || st === 'closed' || st === 'sealed')) list.push({ kind: 'zone', key: `zone:${z.id}`, id: z.id, reg: z.region, foe: zoneFoe(z) ?? z.id, state: st, team: `zone:${z.id}` });
            if (tier && (z.chromaOf != null || LZ.eliteShown(z))) list.push({ kind: 'elite', key: `elite:${z.id}:${btTierKey(tier, chroma)}`, id: z.id, reg: z.region, foe: LZ.eliteFoe(z) ?? z.id, tier, chroma, shut: z.chromaOf == null && !LZ.eliteOpen(z), team: `zone:${z.id}` });
          } catch {}
        }
      });
    } catch {}
    // Each roaming legend still free, in the chapter the save has it in (while it moves, the one it leaves); keyed by its
    // id, so what was worked out stays once it has moved
    for (const r of roamList()) {
      const ch = r.at?.ch;
      if (!r.caught && Number.isInteger(ch) && ch >= 0 && ch <= (adv.unlocked | 0) && regionOpen(regionOfCh(ch))) list.push({ kind: 'roam', key: `roam:${r.id}`, id: r.id, reg: regionOfCh(ch), foe: r.id, ch, at: r.at });
    }
    // The week's Legendary Mega Raid while the game lets it be fought (Tuesdays, once Kalos's League is won and its
    // base Pokémon owned) and, on the days between, the next one once the game names it (MegaRaid.next, as its Event
    // page does), ahead of its day as that day would let it be fought: at the step picked on its card (btMegaPick), else
    // the one the game has it at (MegaRaid.nextStep: its capture step until the Mega is caught, then its next tier, then
    // its ✦), kept for its place among the Events below; and each chapter's Mega Raid up now or within 24 hours in a
    // chapter reached, with its boss as the game draws it: the ones up now first, then by when they next come. Asked on
    // a deep copy of the save's Mega records, which these modules' getters set up in the save the first time and fill in
    // below the top level.
    const MR = NS.MegaRaid, MC = NS.MegaChapters, weekly = [];
    if (MR || MC) {
      try {
        const S = NS.Game.S, copy = (v) => (v == null ? v : JSON.parse(JSON.stringify(v))), raids = [];
        NS.Game.sandbox({ ...S, mega: copy(S.mega), megaRaid: copy(S.megaRaid) }, () => {
          const next = MR?.closed() ? MR.next() : null;
          for (const z of MR ? LZ.MEGA_ZONES || [] : []) {
            const step = MR.nextStep(z.id), ahead = !!next && (next.bosses || [next.boss]).includes(z.id);
            if (!step || !(ahead ? MR.unlocked() && MR.ready(z.id) : MR.open(z.id))) continue;
            const tier = (!asGame && btMegaPick[z.id]) || step, week = ahead ? next.week : MR.weekKey();
            weekly.push({ kind: 'mraid', key: btMegaKey(z.id, week, tier, ahead), id: z.id, reg: z.region, foe: LZ.eliteFoe(z) ?? z.id, tier, chroma: tier === BT_CHROMA ? 2 : 0, week, ...(ahead ? { ahead, at: MR.weekEnds() } : {}), team: `zone:${z.id}` });
          }
          for (const r of MC?.RAIDS || []) {
            const st = raidState(r.key), up = MC.active(r.key);
            if (!up && st.k !== 'now' && st.k !== 'next') continue;
            const id = MC.zoneId(r.key), z = LZ.get(id), foe = z && MC.foe(r.key);
            if (foe) raids.push({ kind: 'mch', key: `mch:${r.key}:${foe.shiny ? 's' : ''}`, id, reg: z.region, foe: foe.id, shiny: !!foe.shiny, level: foe.level, mch: r.key, ch: MC.chapterOf(r.key), trainer: r.trainer || null, up, at: up ? null : st.at ?? null, until: st.until ?? null, team: `zone:${id}` });
          }
        });
        list.push(...raids.sort((a, b) => (a.up ? 0 : 1) - (b.up ? 0 : 1) || (a.at ?? 0) - (b.at ?? 0)));
      } catch {}
    }
    for (const r of NS.STORY.REGIONS || []) {
      try {
        const tier = (LZ.leagueBest(r.key) || 0) + 1;
        if (tiers.includes(tier) && LZ.leagueOpen(r.key)) list.push({ kind: 'league', key: `league:${r.key}:${tier}`, reg: r.key, tier, team: `league:${r.key}` });
      } catch {}
    }
    list.push(...btGymList(adv));
    // Arceus while its shield can be hit, then its capture fight until caught and its second shield, today's raids and
    // the week's Legendary Mega Raid
    try { list.push(...btWorldBoss()); } catch {}
    try { list.push(...btRaidDays()); } catch {}
    list.push(...weekly);
    // The Candy Factory and the Pokéblock boss once open, with today's type or boss as the game loaded it (none before
    // it has); its plays today out of those a day (dailyRuns) and the record read from the save
    try {
      const CR = NS.CandyRun, S = NS.Game.S;
      if (CR?.unlocked()) { const day = CR.today(); list.push({ kind: 'candy', key: `candy:${day?.day || ''}`, team: CR.TEAM_KEY, day, from: 1, ...dailyRuns(NS.CONFIG.CANDY_RUN, S.candy, day), best: +S.candy?.best || 0 }); }
    } catch {}
    try {
      const BB = NS.BlocBoss;
      if (BB?.unlocked()) { const day = BB.today(); list.push({ kind: 'bloc', key: `bloc:${day?.day || ''}`, team: BB.TEAM_KEY, day, ...dailyRuns(NS.CONFIG.BLOC_BOSS, NS.Game.S.bloc, day) }); }
    } catch {}
    // The Battle Tower once open (Hoenn beaten), with this week's record and the run under way read from the save as it
    // stands: the Tower's own getters would set their record up in the save
    try {
      const TW = NS.Tower, S = NS.Game.S, week = TW?.weekKey();
      if (week && typeof TW.finish === 'function' && (NS.Game.regionDone('hoenn') || S.tower?.ignoreLock)) {
        list.push({ kind: 'tower', key: `tower:${week}`, week, best: S.tower?.best?.week === week ? +S.tower.best.floor || 0 : 0, floor: S.tower?.run?.week === week ? +S.tower.run.floor || 1 : 0 });
      }
    } catch {}
    return list;
  }
  // A daily mode's plays today out of those it allows a day, from its record in the save as the game counts them
  // (CandyRun, BlocBoss): one a day, and since v0.6.24 one more for each region of its MORE whose League is won; played
  // once none is left
  function dailyRuns(cfg, rec, day) {
    let per = 1;
    for (const r of cfg?.MORE || []) { try { if (NS.Game.regionDone(r)) per++; } catch {} }
    const runs = day && rec?.played === day.day ? +(rec.runs ?? 1) || 0 : 0;
    return { runs, per, played: !!day && runs >= per };
  }
  // The fights ahead in the story (next): BT_GYMS of them from the furthest chapter reached, in story order and on into
  // the next regions while they are open: each gym not beaten yet (a League's members as well) and each chapter with no
  // gym, ended by its boss (the step the game marks so, else its last battle).
  // Once the furthest chapter reached is a League's, until the League is beaten (Game.regionDone),
  // the League's fights all instead, as a defeat at any of them sends the team back to its first. A chapter is played
  // alone from its start (from), as a defeat sends the team back there; a League's member from its first member's,
  // where a defeat in a League sends it. Each with the level cap the game holds while the chapter is the one to clear,
  // as STORY.levelCap has it: the cap (STORY.capOf: an ace's level and margin) of the next chapter its region caps
  // (STORY.nextGymOf: one with a gym, or any where the region caps every chapter), at most the top level. The story's
  // last chapter stays the furthest once beaten, its leader told by the game's own records (gymBeaten).
  // Before them the chapter you are in when it is beaten already, to play again: a League whole, as the game goes on
  // from each member to the next. With nothing left ahead in the regions open, it is there wherever you are, before the
  // maps best to play again and again: the last of these regions, Kanto's being its League, and what for (best).
  const BT_GYMS = 3, BT_LOOPS = { kanto: 'xp', unova: 'both', kalos: 'money' };
  function btGymCap(ch) {
    const ST = NS.STORY, top = NS.CONFIG.MAX_LEVEL || 100;
    try {
      const at = ST.nextGymOf(regionOfCh(ch), { ...ADV(), unlocked: ch }) ?? ch, c = ST.aceOf(at) != null ? +ST.capOf(at) : NaN;
      return Number.isFinite(c) ? Math.min(top, c) : top;
    } catch { return top; }
  }
  const btBossOf = (ch) => { const steps = (NS.STORY.CHAPTERS[ch]?.steps || []).filter((s) => s.kind === 'trainer' || s.kind === 'static'); return steps.find((s) => s.chapterBoss) || steps.at(-1) || null; };
  // Beaten as the game has it: the badge held, or, for a leader without one, its reward paid or a win over it counted
  const gymBeaten = (adv, ch, gym) => !!(gym.badge && adv.badges?.includes(gym.badge)) || !!adv.paidLeaders?.[`${ch}:${gym.leader}`] || !!adv.gyms?.[ch]?.[gym.leader]?.w;
  function btGymList(adv) {
    const CH = NS.STORY.CHAPTERS || [], here = adv.chapter | 0, top = adv.unlocked | 0, out = [];
    const gymsOf = (ch) => (CH[ch]?.steps || []).filter((s) => s.kind === 'gym'), gymOf = (ch) => gymsOf(ch)[0] || null;
    const league = (ch) => { try { return NS.STORY.leagueOf(ch) || null; } catch { return null; } };
    const add = (ch, next, best = null) => {
      const gym = gymNow(gymOf(ch)), boss = gym ? null : btBossOf(ch), way = league(ch) || [ch];
      if (!gym && !boss) return false;
      out.push({ kind: 'gym', key: `gym:${ch}${next ? '' : ':again'}`, ch, from: way[0], reg: regionOfCh(ch), gym, boss, here: next ? ch === here : way.includes(here), next, best, cap: next ? btGymCap(ch) : null });
      return true;
    };
    const reg = regionOfCh(top);
    let lg = reg && regionOpen(reg) ? league(top) : null;
    try { if (lg && NS.Game.regionDone(reg)) lg = null; } catch {}
    if (lg) for (const ch of lg) add(ch, true);
    else {
      for (let ch = top, n = 0; ch < CH.length && n < BT_GYMS; ch++) {
        const reg = regionOfCh(ch), gyms = gymsOf(ch);
        if (!reg || !regionOpen(reg)) break;
        if (gyms.length && gyms.every((g) => gymBeaten(adv, ch, g))) continue;
        if (add(ch, true)) n++;
      }
    }
    const done = !out.length, at = league(here)?.at(-1) ?? here;
    if (done) for (const [reg, best] of Object.entries(BT_LOOPS)) {
      const ch = NS.STORY.chaptersOf(reg).at(-1);
      if (ch <= top && regionOpen(reg)) add(ch, false, best);
    }
    if ((done || here < top) && regionOpen(regionOfCh(here)) && !lg?.includes(here) && !out.some((f) => f.ch === at) && add(at, false)) out.unshift(out.pop());
    return out;
  }
  // The team met at the end: the leader's as the game fields it at its gym, levels and all, or the boss's as the game
  // builds its step
  const btGymTeam = (f) => {
    const ST = NS.STORY, b = f.boss;
    try { return (b ? (b.kind === 'static' ? [[b.id, ST.staticLevel(f.ch, b)]] : ST.trainerTeam(f.ch, b)) : ST.gymTeam(f.ch, f.gym)) || (b || f.gym).team || []; } catch { return (b || f.gym).team || []; }
  };
  // Who may fight here: a daily mode's own rule; in a raid or against Arceus anyone, as their team pickers ask nothing
  // (Arceus's those who attacked today rest, which its plan keeps to); else the game's link rule for the zone or for
  // the region
  const btDaily = (f) => f.kind === 'bloc' || f.kind === 'candy';
  const btCan = (f, m) => { try { return f.kind === 'raid' || (f.kind === 'wb' ? !NS.Game.isArceus(m.id) : btDaily(f) ? !!(f.kind === 'bloc' ? NS.BlocBoss : NS.CandyRun).allowed(m) : NS.Game.can(m, btZone(f) ? 'zone' : 'region', btZone(f) ? f.id : f.reg) == null); } catch { return false; } };
  const btSize = (f) => (f.kind === 'bloc' ? NS.CONFIG.BLOC_BOSS?.TEAM : f.kind === 'candy' ? NS.CONFIG.CANDY_RUN?.TEAM : 0) || NS.CONFIG.TEAM_SIZE || 6;
  // The game's team rules, asked of its own functions: one of each Pokémon (of each species in Elite fights and Elite
  // Leagues), one Mega, no pair it keeps apart (Reshiram with White Kyurem, Zekrom with Black Kyurem), and in Elite
  // fights and Elite Leagues one legendary or mythical at most. Every team the game holds keeps to the first three: its
  // team pickers drop what breaks them, the daily modes' too, and a Pokémon made a Mega drops another Mega from each team
  // holding it. A raid's keeps yours and the borrowed to them together, and one legendary of yours at most (since
  // v0.6.31); any other fight's holds one borrowed at most. Asked of the box given (the gym planner's, trained), else of
  // yours.
  function btFits(f, uids, box = null) {
    const G = NS.Game, check = () => (btElite(f) || f.kind === 'league' ? G.eliteTeam(uids).length === uids.length
      : uids.every((u, i) => !G.holdsOne(uids.slice(0, i), G.getMon(u))) && (f.kind !== 'raid' || uids.filter((u) => !NS.FriendLend.isCopy(u) && G.isLegend(G.getMon(u).id)).length <= NS.CONFIG.RAID.LEGENDS));
    const S = G.S;
    if (f.kind !== 'raid' && uids.filter((u) => G.getMon(u)?.lent).length > 1) return false;
    if (box) return G.sandbox({ ...S, mons: box }, check);
    if (uids.every((u) => G.getMon(u))) return check();
    // The rules look their Pokémon up in the box: with one out on an expedition they are asked in the game's sandbox, on
    // a copy of the save holding those out too
    return G.sandbox({ ...S, mons: [...S.mons, ...btAwayMons()] }, check);
  }
  // Fought on a run of a chapter, with the main team: a gym, a roaming legend
  const btOnRun = (f) => f.kind === 'gym' || f.kind === 'roam';
  // The main team the game sends in a region: while a new region is played apart (S.link), each side has its own, and
  // that of the side you are not on is kept aside until you cross over; a fight of no region (Arceus) crosses to none
  const btMainTeam = (reg) => { const G = NS.Game, S = G.S, L = S.link; return L && reg && G.sideOf(reg) !== L.side ? L.stash.team : S.team; };
  // The team the game holds for a fight, as its team screen shows it: the fight's own team or else the main one, without
  // the Pokémon the zone does not let in (the game drops those itself); for a daily mode its own team, as many as go; for
  // a raid yours, then those borrowed for it, as the game's Raids module tells them, asked on a copy of the raid's team,
  // which the game takes those gone out of
  function btHeld(f) {
    const G = NS.Game, S = G.S, has = (u) => { const m = G.getMon(u); return m && !G.godOut?.(m); };
    if (f.kind === 'raid') {
      return G.sandbox({ ...S, eventTeams: { ...S.eventTeams, [f.team]: [...(S.eventTeams?.[f.team] || [])] } },
        () => [...NS.Raids.mine(f.reg).slice(0, NS.CONFIG.RAID.MINE), ...NS.Raids.lentOf(f.reg)]);
    }
    if (btDaily(f)) return (S.eventTeams?.[f.team] || []).filter((u) => has(u) && btCan(f, G.getMon(u))).slice(0, btSize(f));
    const own = btOnRun(f) ? [] : ownTeam(f.team).filter((u) => has(u) && (!btZone(f) || btCan(f, G.getMon(u))));
    return own.length ? own : (btMainTeam(f.reg) || []).filter(has);
  }
  // The team the game sends now, picked as it picks it: the team held, cut down by the fight's rules, then without the
  // Pokémon the region does not let in; a daily mode's or a raid's as held
  function btTeamNow(f) {
    const G = NS.Game, list = btHeld(f);
    if (btDaily(f) || f.kind === 'raid') return list;
    // At Arceus the game removes every face of its own before it counts the one legend allowed in Elite.
    if (f.id === 493) { const team = list.filter((u) => btCan(f, G.getMon(u))); return btElite(f) ? G.eliteTeam(team) : team; }
    return (btElite(f) || f.kind === 'league' ? G.eliteTeam(list) : list).filter((u) => btCan(f, G.getMon(u)));
  }
  // The steps of the fight as the game lays them out when it starts it, from the first one played to the last; for a
  // gym, those of one chapter of its way (ch)
  function btStage(f, adv, ch = null) {
    const C = NS.CONFIG, LZ = NS.LegendZones, ST = NS.STORY;
    if (f.kind === 'mch') {
      // As the game enters a Mega Raid: the chapter's step it stands on, its boss met there as a wild battle
      const z = LZ.get(f.id), n = NS.MegaChapters.node(f.mch);
      if (!n) throw new Error('no mega raid');
      adv.zone = { id: f.id, foe: LZ.foe(z), level: z.level, back: adv.chapter, mch: f.mch };
      adv.nodes = [{ name: n.name, bg: n.bg, fallback: n.fallback, scene: n.scene, indoor: n.indoor, climate: n.climate, habitat: n.habitat, ch: n.ch, type: 'wild', areas: n.areas, megaRaid: f.mch }];
      return { from: 0, to: 0 };
    }
    if (btZone(f)) {
      // As the game enters a zone: four wild battles on the way, then the legend; an Elite tier is the legend alone. The ✦
      // step is Elite V against the shiny legend, its stage 2 (since v0.6.291 the only one), one Ball thrown on each win;
      // Arceus's capture fight throws its Ball at the game's own rate (WORLDBOSS.CATCH) whatever the battle's. A catch
      // has the cloud save sent at once, so on the copy neither throws one: the shiny legend is one the game lets go once
      // beaten (nocatch), Arceus a spirit (let go the same), the fight itself the same.
      const z = LZ.get(f.id), elite = btElite(f) ? btFightTier(f) : null, chroma = f.tier === BT_CHROMA ? 2 : 0, J = C.LEGEND_ZONE;
      const at = { name: z.zone, bg: z.bg, fallback: z.fallback, scene: z.scene, sky: z.sky, habitat: z.habitat, ch: adv.chapter, ...('weather' in z ? { weather: z.weather } : {}), ...(z.weatherDamage ? { weatherDamage: z.weatherDamage } : {}) };
      adv.zone = { id: z.id, foe: f.foe, level: elite ? C.MAX_LEVEL : z.level, back: adv.chapter, ...(elite ? { elite } : {}), ...(chroma ? { chroma } : {}) };
      const way = !elite && z.areas?.length ? Array.from({ length: J.WILD }, () => ({ ...at, type: 'wild', way: true, dexCh: ST.firstChapterOf(z.region), dex: [1, z.dex[1]], areas: z.areas, lv: [z.level - J.WILD_LV[0], z.level - J.WILD_LV[1]] })) : [];
      adv.nodes = [...way, { ...at, type: 'static', id: f.foe, level: elite ? C.MAX_LEVEL : z.level, zone: z.id, ...(elite ? { elite } : {}), ...(chroma ? { chroma, shiny: true, nocatch: true } : {}), ...(z.mega ? { where: NS.MegaRaid?.PLACE } : {}), ...(f.kind === 'wbz' ? { spirit: true } : {}) }];
      return { from: 0, to: adv.nodes.length - 1 };
    }
    if (f.kind === 'league') {
      // As the game starts a league in Elite: each member at full level, behind the Pokémon Center of their chapter
      const nodes = [];
      for (const ch of ST.chaptersOf(f.reg)) {
        if (!ST.CHAPTERS[ch]?.league) continue;
        const steps = ST.CHAPTERS[ch].steps, heal = steps.find((s) => s.kind === 'heal'), g = gymNow(steps.find((s) => s.kind === 'gym'));
        if (!g) continue;
        const at = { name: g.name, bg: g.bg, fallback: g.fallback, scene: g.scene, ch, night: btNight(f) };
        if (heal) nodes.push({ ...at, name: heal.name, type: 'heal', bg: 'pokecenter', fallback: heal.bg });
        nodes.push({ ...at, type: 'gym', gym: { ...g, badge: null, keep: false, power: (g.power || 1) * (C.ELITE.LEAGUE?.POWER?.[f.tier] ?? 1) }, leagueElite: f.tier, team: g.team.map(([id]) => [id, C.MAX_LEVEL]) });
      }
      adv.league = { reg: f.reg, tier: f.tier, back: adv.chapter, tries: 1 };
      adv.nodes = nodes;
      return { from: 0, to: nodes.length - 1 };
    }
    if (f.kind === 'roam') {
      // A run of the chapter a roaming legend is in, as the game builds it: the legend on one of its outdoor routes, in
      // the weather it brings. Only that step is played. On the copy it stays there for good, and is placed before any
      // other: the game's own check of the roamers there moves on those whose time is up, never two to a chapter.
      NS.Game.S.roam.at = { [f.id]: { ...f.at, until: Infinity } };
      adv.chapter = f.ch;
      NS.Adventure.buildChapter(f.ch);
      const n = adv.nodes.find((x) => x.roamer === f.id);
      if (!n) throw new Error('no roamer');
      adv.nodes = [{ ...n, night: btNight(f) }];
      return { from: 0, to: 0 };
    }
    // A gym or a chapter's boss: a chapter of its way built afresh, as the game builds it when the team enters it, and
    // played from its start: its battles and Pokémon Centers, to the leader or the boss (the step the game marks so, else
    // the last battle) in the fight's chapter and through the last step in the others. Left out: steps that want a
    // choice or hand something out (gifts, trades, items, eggs), a roaming legend met there (the game's Roaming module
    // records its catch) and what a fixed encounter hands out once beaten. Up to a fixed encounter (fix) instead of the
    // last battle: it is built without what it waits for, as the game keeps the hour out of its sandbox and draws some.
    adv.chapter = ch;
    if (f.fix) {
      const steps = ST.CHAPTERS[ch].steps, step = steps[f.fix.i];
      steps[f.fix.i] = { ...step, night: false, day: false, skies: null, chance: 0 };
      try { NS.Adventure.buildChapter(ch); } finally { steps[f.fix.i] = step; }
    } else NS.Adventure.buildChapter(ch);
    let nodes = adv.nodes.filter((n) => BT_WAY.has(n.type)).map((n) => { const x = { ...n, night: btNight(f) }; delete x.roamer; delete x.reward; return x; });
    if (ch === f.ch) {
      const boss = nodes.findIndex((n) => n.chapterBoss);
      const to = f.gym ? nodes.findIndex((n) => n.type === 'gym') : f.fix ? nodes.findIndex((n) => n.type === 'static' && n.id === f.fix.id) : boss >= 0 ? boss : nodes.findLastIndex((n) => n.type === 'trainer' || n.type === 'static');
      if (to < 0) throw new Error('no gym');
      nodes = nodes.slice(0, to + 1);
    }
    adv.nodes = nodes;
    return { from: 0, to: nodes.length - 1 };
  }
  const BT_WAY = new Set(['wild', 'trainer', 'static', 'heal', 'gym']);
  // The chapters a run to a gym plays in turn: from the first of its way to the gym's
  const btWay = (f) => Array.from({ length: f.ch - f.from + 1 }, (_, i) => f.from + i);
  // The Pokémon met, for the game's matchup reckoning: the legend or the Mega Raid's boss, or every trainer's, fixed
  // encounter's and leader's Pokémon on the way; the Pokéblock boss or the raid's (in the form the game gives it today);
  // for the Candy Factory, some of the day's type, at 100 as past its first floors; a roaming legend, at the level the
  // game meets it at
  function btFoes(f) {
    const C = NS.CONFIG, G = NS.Game;
    if (f.kind === 'bloc') return [{ id: f.day.boss, level: 100, boss: true }];
    if (f.kind === 'raid') return [{ id: f.form ?? f.boss, level: C.RAID?.LEVEL || 100, boss: true }];
    if (f.kind === 'candy') return NS.CandyRun.poolOf(f.day.type).slice(0, 12).map((d) => ({ id: d.id, level: 100, boss: false }));
    if (f.kind === 'mch') return [{ id: f.foe, level: f.level || C.MAX_LEVEL, boss: true }];
    if (f.kind === 'roam') return [{ id: f.foe, level: NS.Roaming.level(), boss: true }];
    if (btZone(f)) {
      const e = btElite(f) ? btFightTier(f) : 0, ids = f.trio?.map((type) => NS.FORMS.plateForm(type) ?? f.foe) || [f.foe];
      return ids.map((id) => ({ id, level: e ? C.MAX_LEVEL : NS.LegendZones.get(f.id).level, boss: true, ...(e ? { rank: e, elite: e } : {}), ...(f.trio ? { trio: ids } : {}), ...(f.chroma ? { shiny: true, sb: C.ELITE.CHROMA.STAT * 100 } : {}) }));
    }
    const seen = new Map();
    G.sandbox(JSON.parse(JSON.stringify(G.S)), () => {
      const adv = NS.Adventure.ensure();
      for (const ch of f.kind === 'gym' ? btWay(f) : [null]) {
        const span = btStage(f, adv, ch);
        for (const n of adv.nodes.slice(span.from, span.to + 1)) {
          for (const [id, level] of n.team || n.gym?.team || (n.type === 'static' ? [[n.id, n.level]] : (n.pool || []).map((p) => [p.id, p.max]))) if (id && !seen.has(id)) seen.set(id, { id, level: level || C.MAX_LEVEL, boss: false });
        }
      }
    });
    return [...seen.values()];
  }
  // When to play a zone or Elite fight: now (null), or, shut now by its time or moon window, as when it next opens, since
  // the game sends a team out of a shut zone at its first step. Found with the game's own check on its clock, an hour at
  // a time up to a month ahead; NaN when it does not open. A chapter's Mega Raid is fought only while it is up, so one
  // not up now is played at the start of its next hour within 24 hours. The week's Legendary Mega Raid only while it is
  // up too: its zone's check (LegendZones.shut, since v0.6.247 MegaRaid.gone) asks the server for a week the game does
  // not hold, so its pure parts are asked instead (shut on a day without the raid, or with this week's boss another);
  // the next one, ahead of its day, as when it opens.
  function btWhen(f) {
    const G = NS.Game, LZ = NS.LegendZones, MR = NS.MegaRaid;
    if (f.kind === 'mch') return f.up ? null : f.at ?? NaN;
    if (f.kind === 'mraid') return f.ahead ? f.at : MR.closed() || !MR.isBoss(f.id) ? NaN : null;
    if (!btZone(f) || !LZ.shut(f.id)) return null;
    const t0 = G.now();
    try {
      for (let h = 1; h <= 24 * 32; h++) { G.setClock(t0 + h * HOUR); if (!LZ.shut(f.id)) return t0 + h * HOUR; }
    } finally { G.setClock(null); }
    return NaN;
  }
  // The weather a fight's step (node) has on the save and at the time set (null for none; can: whether it could have
  // one), and whether it counts as night: each scales the damage of some types (WEATHER.damageMult). With the chapter
  // played in (ch), by which the game tells the weather
  const btSkyAt = (node) => ({ node, ch: NS.Game.S.adv.chapter, w: NS.WEATHER.current(node) || null, can: !!NS.WEATHER.hours(node, 1), night: !!NS.WEATHER.nightHere(node) });
  // Whether a fight's steps count as night by the clock: since v0.6.33 those of the chapters and of a League alone, a
  // zone having a night of its own or none, whatever the hour, and a raid none (WEATHER.nightHere). The game leaves the
  // hour out of its sandbox, so each step laid out there is told it (night)
  const btNight = (f) => !btZone(f) && f.kind !== 'raid' && NS.DAYTIME.phase().key === 'night';
  // The roaming legends of the save (roam) as a fight is played on a copy: each stays where it is, as the game moves on
  // those whose time is up, by chance, and one gives the chapter it is in its weather. None for a chapter's Mega Raid: one
  // in its chapter keeps it shut with that weather, and is gone by the hour it is up
  const btRoam = (f, roam) => (f.kind === 'mch' ? { at: {}, caught: (NS.CONFIG.ROAMING?.GROUPS || []).flatMap((g) => g.ids) }
    : { caught: [], ...roam, at: Object.fromEntries(Object.entries(roam?.at || {}).map(([id, x]) => [id, { ...x, until: Infinity }])) });
  // The same for a fight worked out (r.sky, as its runs were played), now, or, for one shut now, as it next opens (at),
  // as it would be played then (btWhen): of the step they were played on. A gym is played in its way's chapter, a roaming
  // legend in the one it is in, any other in the one you go in from, a chapter's Mega Raid too. Asked on a copy with the
  // roaming legends as its runs have them (btRoam), and kept a minute
  function btSkyNow(f, r) {
    const G = NS.Game, S = G.S, ch = f.kind === 'gym' ? r.sky.ch : f.kind === 'roam' ? f.ch : S.adv.chapter, stamp = [Math.floor(gameNow() / 60000), ch, f.up, NS.WEATHER.forced].join();
    if (r.skyNow?.stamp === stamp) return r.skyNow;
    const at = btWhen(f) || null, node = f.kind === 'roam' || (btZone(f) && f.kind !== 'mch') ? { ...r.sky.node, ch } : r.sky.node;
    const copy = { ...S, adv: { ...S.adv, chapter: ch, zone: btZone(f) ? { id: f.id } : null }, roam: btRoam(f, S.roam), mega: JSON.parse(JSON.stringify(S.mega || {})) };
    return (r.skyNow = { stamp, at, ...G.sandbox(copy, () => {
      G.setClock(at);
      try { return btSkyAt({ ...node, night: btNight(f) }); } finally { G.setClock(null); }
    }) });
  }
  // A run of a fight (play: btTrialRun or btRaidTrial, on the copy of the save state() makes; with use, its battles
  // played in the battle port, use.E) in the port while there is one, else all of it in the game's steps. The port is
  // held to the game's steps as it goes, by kind of fight: the first BT_ENG_FIRST runs of a kind on a page, and one in
  // BT_ENG_EVERY after, are played both ways on copies of the same save, and the game's run is taken. A run the two end
  // apart on twice, or one the port fails on, turns it off for that kind for the page; one meeting a branch the port does
  // not play is the game's alone, as is one of whose battles the port played none (played), with nothing to hold it to.
  // Once is no proof: the first speed tie the game's turn order meets after V8 has compiled it, on nearly every page
  // since Chrome 149, has the sort start over, so the game draws on it again and that run goes another way: its own, or
  // the port's, whose first turn the game orders as the fight begins. The code knows ties from then on, so the same run
  // played both ways again ends alike. One with a speed tie that leaves a turn order unset tells nothing: V8 orders one
  // as the code calling its sort happens to be compiled (the game's comparator draws on a tie), so the game's own runs of
  // such a fight can differ from one another; nor does one meeting a horde on either side, the game drawing those on
  // Math.random and not on the run's dice. share: a map the port keeps figures in from one run to the next, for runs on
  // one save at one time (matchup).
  const BT_ENG_FIRST = 8, BT_ENG_EVERY = 50;
  const btTrialEng = {};
  function btTrial(kind, play, state, share = null) {
    const k = (btTrialEng[kind] ||= { on: true, runs: 0 }), E = k.on ? btEngine() : null;
    if (!E) return play(state(), null);
    const n = k.runs++, use = { E, share }, ref = { E: null, ties: 0, noisy: false, failed: false };
    const port = () => {
      Object.assign(use, { played: false, ties: 0, noisy: false, failed: false });
      try { return play(state(), use); } catch (e) { if (!use.failed) throw e; if (!e.unported) { k.on = false; fault(`port ${kind}`, e); } return null; }
    };
    let r = port();
    if (!use.failed && (!use.played || (n >= BT_ENG_FIRST && n % BT_ENG_EVERY))) return r;
    let game = play(state(), ref);
    const apart = () => !use.failed && !use.ties && !use.noisy && !ref.noisy && JSON.stringify(r) !== JSON.stringify(game);
    if (apart()) {
      r = port();
      game = play(state(), ref);
      if (apart()) { k.on = false; fault(`port ${kind}`, 'ended apart from the game'); }
    }
    return game;
  }
  // The save, in the game's sandbox, as a run of a fight finds it: out of any other run, in the fight's region with the
  // team tried, its Elite tier open and none of its rewards left to hand out (btTrialRun); the run's adv. No Ball counted
  // yet: from the 250th at a legend on, each holds oftener than its battle's rate tells (LEGEND_PITY, since v0.6.33)
  function btEnter(f) {
    const G = NS.Game, S = G.S, adv = NS.Adventure.ensure(), team = [...S.team];
    Object.assign(adv, { event: null, tower: null, league: null, zone: null, battle: null, pending: null });
    // Going to the fight's region over a link swaps in the team kept on that side: the team tried goes back in
    G.enterRegion(f.reg);
    // No team of the fight's own, nor one of it away (teamAway): the game would send that one alone, were it tried
    Object.assign(S, { team, road: null, eventTeams: {}, teamAway: {}, legTries: {}, roam: btRoam(f, S.roam) });
    if (btElite(f)) {
      const LZ = NS.LegendZones, id = f.id === 493 && !f.trio ? f.foe : f.id, rec = S.elite?.[id], tiers = NS.CONFIG.ELITE?.TIERS || [], top = Math.max(5, ...tiers);
      (S.elite ||= {})[id] = f.kind === 'mraid'
        ? { ...rec, mc: { ...rec?.mc, caught: rec?.mc?.caught || 1 }, cx: null, r: { t: f.tier === BT_CHROMA ? top : btFightTier(f) - 1, ats: {} }, got: Object.fromEntries(tiers.map((x) => [x, LZ.eliteReward(x, f.id)])) }
        : { ...rec, ...(f.trio ? { ed: f.ed } : {}), r: { t: top, ats: {} } };
    }
    return adv;
  }
  // The dice a run lays its steps out on (btStage): its own, but for a roaming legend's, whose chapter is built the same
  // on each run
  const btLaying = (f, dice) => (f.kind === 'roam' ? NS.Game.awayDice(`cc|${f.key}`) : dice);
  // The zone the step that meets the boss of a Legendary Mega Raid ahead of its day is played in: its own, but for its
  // id, another zone's of its region that is open then and, as its own, has no night of its own (WEATHER.nightHere,
  // which scales the damage telling who comes in). The game's check of the zone at that step (LegendZones.shut,
  // MegaRaid.gone) takes the day from the run's clock (since v0.6.311) but the week's boss from its own (MegaRaid.week,
  // by Game.time): another one, so it would shut the raid, or one it has yet to learn, so it would ask its server. The
  // battle is drawn from the step alone; who comes in and who goes first is set there, by stats that count the rank and
  // the level as far as this zone does, and by the Pokémon its region lets in.
  const btStandIn = (zone) => { const LZ = NS.LegendZones, { region } = LZ.get(zone.id); return { ...zone, id: LZ.ZONES.find((z) => z.region === region && !z.night && z.when !== 'night' && !z.moon && !LZ.over(z.id) && !LZ.shut(z.id))?.id }; };
  // One run of the fight in the game's steps, on a copy of the save holding only the team, at the time given (on the
  // game's clock, as its own catch-up sets it); with use (btTrial), each battle in the battle port (use.E) from the step
  // meeting its foe on to its end, and use.noisy set on meeting a horde. Won on the game's victory at the last step, or
  // there on a foe that cannot be caught leaving once beaten (a chapter's boss, a roaming legend, calm), in the engine's
  // steps it took (Adventure.step, an action each: the game's time for the run, btRunSecs); lost on its defeat, on the
  // legend fleeing once the team is down (the game then moves on as after a win), or on leaving the steps any other way,
  // in the steps to there.
  // A gym's way is played a chapter at a time, the team healed on entering each as the game heals it there, and won with
  // the leader or the chapter's boss beaten at its end. A loss also tells how far it got (steps cleared, and the share of
  // the foes' health taken; on a gym's way, chapters too), which steers the search while the teams tried lose. Nothing is
  // handed out on the copy: an Elite win gives its tier's rewards (gems, a frame, items, a catch) only for a tier not yet
  // beaten, so the copy holds the area's tiers all beaten. The Legendary Mega Raid, since v0.6.245, ends a fight whose
  // step it is not at (as its getters tell: the capture made, the tier the next one): on the copy its capture is made,
  // the tiers before the one fought are beaten (all of them for its ✦, its shiny not caught) and every tier's reward is
  // held as got, so a win hands nothing out there either. Each battle is marked as reported (meterDone): at a zone
  // fight's end the game files its damage report in a history it keeps in the browser (LegendZones.histAdd, since
  // v0.6.30), which its sandbox does not hold back. One ahead of its day meets its boss in a stand-in for its zone
  // (btStandIn), which goes back in for the battle. The capture
  // rate is put to 0 at the last step of every zone fight and in every wild or fixed encounter on a gym's way, so no
  // Ball the game throws holds (a catch of a legend or a shiny records it and has the game's cloud save sent at once);
  // Arceus, whose Ball that rate does not hold, is fought as a spirit (btStage), and the Legendary Mega Raid's capture
  // step as the Elite I fight it is, without its Ball. A roaming legend's Ball, which that rate does not hold either (a
  // Master Ball goes by itself), is not thrown: once met it is one the game lets go once beaten (nocatch).
  function btTrialRun(f, state, seed, when = null, use = null) {
    const G = NS.Game, A = NS.Adventure;
    let r = { win: false, prog: 0 }, steps = 0;
    G.sandbox(state, () => {
      const dice = G.awayDice(`cc|${f.key}|${seed}`);
      G.setDice(btLaying(f, dice));
      if (when != null) G.setClock(when);
      try {
        const adv = btEnter(f), legs = f.kind === 'gym' ? btWay(f) : [null];
        for (const [k, ch] of legs.entries()) {
          const span = btStage(f, adv, ch), nodes = adv.nodes, last = k === legs.length - 1;
          G.setDice(dice);
          f.sky ||= btSkyAt(nodes[span.to]);
          // This edition was checked when listed. Skip the step's live WorldBoss.refresh on the trial copy.
          if (adv.zone?.id === 493) adv.zone.won = true;
          let held = f.ahead ? adv.zone : null;
          if (held) adv.zone = btStandIn(held);
          adv.node = span.from;
          G.healTeam();
          if (adv.league) adv.league.team = [...G.activeTeam()];
          // Lost at a step (at): how far the run got, the share of the foes' health taken in the battle then (b) counting
          const lose = (at, b) => {
            const foes = b?.enemies || [], all = foes.reduce((s, e) => s + (+G.maxHp(e) || 0), 0), left = foes.reduce((s, e) => s + Math.max(0, +e.hp || 0), 0);
            r = { win: false, prog: Math.min(1, Math.max(0, (k + (at - span.from + (all ? 1 - left / all : 0)) / (span.to - span.from + 1)) / legs.length)) };
          };
          // A chapter on the way is left once its last step is behind: the next is built as the game builds it
          for (let i = 0; last || adv.node <= span.to; i++) {
            if (i >= 20000) return;
            if (held && adv.battle) { adv.zone = held; held = null; }
            const b = adv.battle, at = adv.node;
            if (b) b.meterDone = true;
            if (b && (btZone(f) ? at === span.to : f.kind === 'gym' && (b.kind === 'wild' || b.kind === 'static'))) b.rate = 0;
            if (b && f.kind === 'roam') for (const e of b.enemies) e.nocatch = true;
            // A battle, its foe met, played on in the port to its end (none for one it does not play)
            let res = null;
            if (b?.horde && use) use.noisy = true;
            if (b && use?.E) try { res = use.E.fight(adv, 20000 - i, use.share); } catch (e) { use.failed = true; throw e; }
            if (res) { use.played = true; use.ties += res.ties; i += res.steps - 1; }
            const ev = res ? res.ev : A.step() || [], has = (t) => ev.some((e) => e?.type === t);
            steps += res ? res.steps : 1;
            if (last && at === span.to && (has('victory') || ev.some((e) => e?.type === 'fled' && (e.calm || e.spirit)))) {
              const mons = G.teamMons();
              r = { win: true, prog: 1, left: mons.reduce((s, m) => s + Math.max(0, +G.curHp(m) || 0), 0) / mons.reduce((s, m) => s + (+G.maxHp(m) || 0), 0) };
              return;
            }
            if (has('defeat') || (last && at === span.to && has('fled')) || adv.nodes !== nodes || adv.node > span.to + (last ? 0 : 1)) { lose(at, b); return; }
          }
        }
      } finally { G.setDice(null); if (when != null) G.setClock(null); }
    });
    return { ...r, steps };
  }
  // The modules' cache of a Battle Tower or Candy Factory run's Pokémon emptied, inside a sandbox of the save (state). A
  // module's finish does so, and ends the run of the save it is called on: called with a record of its own in place of the
  // save's, it leaves the run as it is. The Candy Factory's does so only when there is a run to end, so it is given an
  // empty one; the Tower's always does, and given none it hands out no gift.
  function btFloorRest(kind, state) {
    const rec = state[kind], candy = kind === 'candy';
    state[kind] = { ...rec, run: candy ? { mons: [] } : null };
    try { (candy ? NS.CandyRun : NS.Tower).finish(); } finally { state[kind] = rec; }
  }
  // A Battle Tower run of this week (fresh, from floor 1 with the whole box, else on from the run under way) or a Candy
  // Factory run of today (from floor 1 with the team), on a copy of the save (state), played in the battle port (E) or in
  // the game's steps until no Pokémon can go on, for max steps at most. A run in the game's steps takes seconds, so it is
  // played in pieces of BT_SLICE ms with a turn for the page between them, in which the live adventure plays steps of its
  // own: the dice and the clock are set for each piece and let go after it, and the modules' cache of a run's Pokémon is
  // emptied before a piece and after it (btFloorRest), so each run is always played with its own. The attackers that
  // missed are kept by Pokémon, on both sides, and no two runs share one. The Tower's week record is put out of reach, so no run
  // sets a record, queues one for the leaderboard or posts one to the news feed. The clock stays at the search's start
  // (clock), as night adds to some damage. from: play on from a copy kept in mid-run, on dice of its own. keepAt: keep
  // such a copy once past that many steps. held: keep where the run stood (mark) at its last look before the first speed
  // tie, and the steps to there (upto), for btFloorCheck; without it, where it stood at the end.
  const BT_SLICE = 30;
  async function btFloorRun(f, job, state, seed, fresh, E, clock, { max = 5000000, from = null, keepAt = 0, held = false } = {}) {
    const G = NS.Game, A = NS.Adventure, candy = f.kind === 'candy', mode = candy ? NS.CandyRun : NS.Tower;
    const out = { r: null, steps: 0, upto: 0, mark: null, kept: null }, at = {};
    let dice = null, adv = null, end = null, ties = 0;
    const rest = () => btFloorRest(f.kind, state);
    // Where a run stands: its floor and the health of all in it, or how it ended. Not the foes' uids, which hold the time
    const mark = () => { const hp = (m) => [m.id, m.hp, m.status], run = state[f.kind].run; return JSON.stringify(end ? [end.floor] : [run?.floor, run?.mons?.map(hp), adv.battle?.enemies?.map(hp)]); };
    const begin = () => {
      if (!candy) {
        const run = fresh ? null : state.tower?.run || null;
        mode.finish();
        Object.assign(state.tower, { run, best: { week: f.week, floor: Number.MAX_SAFE_INTEGER, ms: 0 } });
      }
      adv = A.ensure();
      Object.assign(adv, { event: null, tower: null, league: null, zone: null, battle: null, pending: null });
      if (!A.startTower(false, f.kind, f.from)) return false;
      if (!candy) Object.assign(at, { from: +state.tower.run?.floor || 1, left: mode.left() });
      return true;
    };
    for (let on = true; on;) {
      if (job.stop) throw new Error('stopped');
      // The game drops the run of a week gone by
      if (!candy && mode.weekKey() !== f.week) throw Object.assign(new Error('the week is over'), { over: true });
      G.sandbox(state, () => {
        G.setDice(dice ||= G.awayDice(`cc|${f.key}|${from == null ? '' : `${from}|`}${seed}`));
        G.setClock(clock);
        try {
          if (adv) rest();
          else if (from != null) { rest(); adv = A.ensure(); }
          else if (!begin()) { on = false; return; }
          const until = Date.now() + BT_SLICE;
          do {
            // A batch of the port's ends where the copy is due, so the parts checked leave no steps out between them
            if (E) { const x = E.tower(adv, Math.min(held ? 8 : 32, (keepAt > out.steps ? keepAt : max) - out.steps)); out.steps += x.steps; ties += x.ties; end = x.end; }
            else { end = (A.step() || []).find((e) => e?.type === 'towerEnd') || null; out.steps++; }
            on = !end && !!adv.tower && out.steps < max;
            if (held && !ties) { out.mark = mark(); out.upto = out.steps; }
            if (keepAt && !out.kept && on && out.steps >= keepAt) out.kept = JSON.stringify(state);
          } while (on && !(held && ties) && Date.now() < until);
          if (held && ties) on = false;
        } finally { G.setDice(null); G.setClock(null); rest(); }
      });
      if (on) await btYield();
    }
    if (!held && adv) out.mark = mark();
    const floor = Math.max(0, +end?.floor || 0);
    if (candy) out.r = { win: false, prog: floor / BT_TOP, floor };
    else if (end) out.r = { floor, ...at };
    return out;
  }
  // The port held to the game's steps on a Battle Tower or Candy Factory run. Such a run is thousands of steps, in the
  // game's seconds long, and hardly one goes by without a speed tie, past which it tells nothing (btTrial). So of the
  // first BT_ENG_FIRST runs of a kind on a page each has its own part checked, one after the other as many parts of a
  // run, the last to its end; after those, one run in BT_ENG_EVERY has the next part. Both sides play the part from the
  // same copy, kept as the port's run got there, on the same dice, and must stand the same at the last look before the
  // first tie, the game's side the second time it is played at the latest (btTrial). A run over before its part has its
  // start checked.
  async function btFloorCheck(play, kept, base, part, steps) {
    const from = kept ? part : null, max = part === BT_ENG_FIRST - 1 ? undefined : Math.max(1, Math.ceil(steps / BT_ENG_FIRST));
    const x = await play(kept || base, btEngine(), { max, from, held: true });
    const same = async () => (await play(kept || base, null, { max: x.upto, from })).mark === x.mark;
    return !x.upto || (await same()) || same();
  }
  // A Battle Tower or Candy Factory run's result: the port's while there is one and it holds, else the game's. One the
  // port fails on, or whose part checked ends apart from the game, turns it off for that kind for the page, as in
  // btTrial, and ends the search (portOff), as runs it counts already are that port's: btFloorSearch starts it over.
  async function btFloorTrial(f, job, base, seed, fresh = true) {
    const k = (btTrialEng[f.kind] ||= { on: true, runs: 0, steps: 0 }), clock = (job.clock ??= NS.Game.now());
    const play = (state, E, opt) => btFloorRun(f, job, JSON.parse(state), seed, fresh, E, clock, opt);
    if (k.on && btEngine()) {
      const n = k.runs++, part = n < BT_ENG_FIRST ? n : n % BT_ENG_EVERY ? -1 : (n / BT_ENG_EVERY) % BT_ENG_FIRST;
      try {
        const x = await play(base, btEngine(), { keepAt: part > 0 ? Math.floor((part * k.steps) / BT_ENG_FIRST) : 0 });
        k.steps = x.steps;
        if (part < 0 || (await btFloorCheck(play, x.kept, base, part, x.steps))) return x.r;
        throw new Error('ended apart from the game');
      } catch (e) {
        if (job.stop || e.over) throw e;
        if (!e.unported) { k.on = false; fault(`port ${f.kind}`, e); throw Object.assign(new Error('port off'), { portOff: true }); }
      }
    }
    return (await play(base, null)).r;
  }
  // A search of such runs (search), started over in the game's steps should the port be turned off under it
  const btFloorSearch = (search) => async (f, job, use) => {
    try { return await search(f, job, use); } catch (e) { if (!e.portOff) throw e; }
    job.runs = 0;
    return search(f, job, use);
  };
  // How far the Battle Tower goes this week. The game fields its team itself, the strongest standing of about the floor's
  // level, so there is no team to find: fresh runs from floor 1, then, with a run under way this week, that run gone on
  // from where it stands, each as many as half the time allows (all of it with no run under way), on the same seeds.
  // Closed when the game does not start a run now. Fresh runs play the box with the Tower's bans put back (btTowerPlain).
  // With no run under way, its bans (btTowerBans) are played too, on as many fresh runs on the same seeds, the fresh runs
  // then taking half the time.
  async function btTowerSearch(f, job) {
    const G = NS.Game, base = btTowerPlain(), t0 = btClock(), under = G.S.tower?.run?.week === f.week;
    const bans = under ? null : btTowerBans(base);
    // Counted apart from the turns btFloorRun gives (btDue): so one follows each run, as the next starts with a long piece
    let slice = Date.now();
    const series = async (fresh, until, state = base, min = BT_TOWER_MIN, max = BT_TOWER_RUNS) => {
      const rs = [];
      for (let i = 0; i < max && (i < min || btClock() < until); i++) {
        if (job.stop) throw new Error('stopped');
        const r = await btFloorTrial(f, job, state, i, fresh);
        job.runs++;
        if (!r) return null;
        rs.push(r);
        if (Math.abs(Date.now() - slice) > 30) { await btYield(); slice = Date.now(); }
      }
      const floors = rs.map((r) => r.floor);
      return { n: rs.length, floor: floors.reduce((s, x) => s + x, 0) / rs.length, lo: Math.min(...floors), hi: Math.max(...floors), from: rs[0].from, left: rs[0].left };
    };
    if (bans) job.total = 2 * BT_TOWER_BAN_MIN;
    const fresh = await series(true, t0 + (under || bans ? BT_MS / 2 : BT_MS), base, bans ? BT_TOWER_BAN_MIN : BT_TOWER_MIN);
    if (!fresh) return { closed: true, at: Date.now() };
    if (under) return { fresh, cont: await series(false, t0 + BT_MS), at: Date.now() };
    let ban = null;
    if (bans) {
      job.total = job.runs + fresh.n;
      const x = await series(true, 0, btTowerWith(base, bans), fresh.n, fresh.n);
      if (x && x.floor >= fresh.floor + BT_TOWER_BAN_SURE) ban = { ...x, bans };
    }
    return { fresh, cont: null, ban, at: Date.now() };
  }
  // The save as it stands with the Battle Tower's bans put back: those Apply bans set for it (btTowerBan) and its
  // Pokémon still hold
  function btTowerPlain() {
    const S = JSON.parse(JSON.stringify({ ...NS.Game.S, muted: true }));
    for (const m of S.mons || []) {
      const o = m && banSet[m.uid];
      if (o?.tw && banSame(m.ban, o.set)) { if (o.was.length) m.ban = [...o.was]; else delete m.ban; }
    }
    return JSON.stringify(S);
  }
  // The save given (btTowerPlain) with the bans given set
  function btTowerWith(base, bans) {
    const S = JSON.parse(base);
    for (const m of S.mons || []) if (m && bans[m.uid]) m.ban = [...bans[m.uid].ban];
    return JSON.stringify(S);
  }
  // The Battle Tower's bans (game v0.6.x) on the save given (btTowerPlain), as btBanTry gives a team's (uid → { ban: all
  // it would set aside, its own too; cut: those cut; k; keep }), else null. A run of the Tower plays copies of the box
  // made as it starts (Tower.newRun), each holding the bans its Pokémon holds then, all run long whatever the box holds
  // after. High in the Tower one of rank BT_TOWER_WEAK or below does little with its strongest move, where a burn or a
  // poison takes an eighth of a foe's health a turn whoever dealt it: so of those the game fields (the strongest of each
  // kind) at the level of its top floors (less its MARGIN), each of those ranks cuts its damaging moves to those burning
  // or poisoning BT_TOWER_DOT_MIN% of the time at least, as the game caps a damaging move's chance (capOf). One knowing
  // none of those, or only those, keeps its moves, as does one out on an expedition, which Apply bans cannot reach.
  // Played over the floors on a box, no other cut did better: status moves cut to burns and poisons, to sleep, or none
  // at all; the strong ones' moves cut as well; a lower chance kept.
  const BT_TOWER_WEAK = 2, BT_TOWER_DOT_MIN = 20;
  function btTowerBans(base) {
    const G = NS.Game, ST = NS.STATUS, TW = NS.Tower, C = NS.CONFIG.TOWER || {};
    if (!ST?.MOVES || typeof TW?.newRun !== 'function' || typeof G.learnAllOf !== 'function' || typeof G.movePower !== 'function' || typeof G.rankOf !== 'function') return null;
    const lv = C.MARGIN == null ? 0 : (+C.LEVEL_MAX || 100) - C.MARGIN, S = JSON.parse(base);
    let srcs = [];
    try {
      G.sandbox(S, () => {
        try { TW.finish(); srcs = (TW.newRun()?.mons || []).filter((m) => (+m.level || 1) >= lv).map((m) => m.src); }
        finally { try { TW.finish(); } catch {} }
      });
    } catch { return null; }
    const box = new Map((S.mons || []).map((m) => [m?.uid, m])), fx = (k) => ST.MOVES[k] || null, out = {};
    const cap = (k) => { try { const c = +ST.capOf(k); return Number.isFinite(c) ? c : Infinity; } catch { return Infinity; } };
    for (const u of srcs) {
      const m = box.get(u);
      if (!m || G.rankOf(m) > BT_TOWER_WEAK) continue;
      const own = strList(m.ban);
      let dmg;
      try { dmg = [...new Set((G.learnAllOf(m) || []).filter((x) => x[0] <= (+m.level || 1)).map((x) => x[1]))].filter((k) => !own.includes(k) && G.movePower(k, m) > 0); } catch { continue; }
      const keep = dmg.filter((k) => BT_BAN_DOT.includes(fx(k)?.[0]) && Math.min(+fx(k)[1] || 0, cap(k)) >= BT_TOWER_DOT_MIN);
      if (keep.length && keep.length < dmg.length) { const cut = dmg.filter((k) => !keep.includes(k)); out[u] = { ban: [...own, ...cut], cut, k: 'd', keep }; }
    }
    return Object.keys(out).length ? out : null;
  }
