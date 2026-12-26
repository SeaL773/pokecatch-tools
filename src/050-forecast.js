  // ---------- Read-only encounter forecast (game v0.6.1) ----------
  // zonePool sorts and merges entries for display. A roll needs the original order and level ranges.
  // Never call nextWild, random, simulate, step or a save-mutating initialization method here.
  const previewInRegion = (id, ch) => (NS.FORMS?.baseOf(id) ?? id) <= (NS.STORY.regionOf(ch)?.dex?.[1] ?? 151);
  const previewInNode = (id, node) => !node.dex || (id >= node.dex[0] && id <= node.dex[1]);
  function previewChain(id, level, ch, item = false, limit = 3) {
    const chain = [id];
    while (chain.length < limit) {
      const evo = (NS.EVOLUTIONS[id] || []).find((e) => previewInRegion(e.to, ch) &&
        (e.level ? e.level <= level : item && level >= NS.CONFIG.TRAINER_ITEM_EVO_LEVEL));
      if (!evo) break;
      id = evo.to; chain.push(id);
    }
    return chain;
  }
  // The stage odds of an evolution line, weighed by the berries when boosted; like the game, a line the berries leave
  // nothing of (Cheri, no Common stage) keeps its plain odds
  function previewStages(id, level, ch, boosted = true, bm = null) {
    const chain = previewChain(id, level, ch), odds = NS.CONFIG.STAGE_ODDS;
    let entries = chain.map((id, i) => ({ id, p: odds[i] * (boosted ? previewBoost(id, ch, bm) : 1) }));
    let total = entries.reduce((n, e) => n + e.p, 0);
    if (!(total > 0)) { entries = chain.map((id, i) => ({ id, p: odds[i] })); total = entries.reduce((n, e) => n + e.p, 0); }
    return entries.map((e) => ({ id: e.id, p: e.p / total }));
  }
  // The berry weight a species drawn in the chapter's region gets, with the berries bm sets (those working now if null)
  const previewBoost = (id, ch, bm = null) => boostOf(id, regionOfCh(ch), bm);
  // Each table entry weighed by its line's berry weight; a table the berries leave nothing of is drawn plain, as in the
  // game
  function previewBoostPool(pool, ch, bm = null) {
    if (bm ? !(bm.rare || bm.dex > 1) : !berryOn(regionOfCh(ch))) return pool;
    const out = pool.map((e) => ({ ...e, w: e.w * previewStages(e.id, e.max, ch, false)
      .reduce((n, s) => n + s.p * previewBoost(s.id, ch, bm), 0) }));
    return out.some((e) => e.w > 0) ? out : pool;
  }
  function previewAreas(areas, ch, lv) {
    const pool = [], game = NS.Game, story = NS.STORY;
    for (const area of areas || []) {
      const entries = NS.ENCOUNTERS[area] || [], allStatic = entries.every((e) => /static/.test(e[4]));
      for (const [id, low, high, weight, method, when] of entries) {
        if ((/gift|static|npc-trade|pokeflute|squirt-bottle|roaming|honey-tree|pokemon-ranger|feebas-tile/.test(method) &&
          !/walk|surf|rod/.test(method) && !(allStatic && /static/.test(method))) || high >= 100) continue;
        let w = NS.DAYTIME ? NS.DAYTIME.weight(id, weight, when, area) : weight, max = high;
        if (!w) continue;
        if (/rod/.test(method) && !/walk|surf/.test(method)) { w *= .15; max = Math.min(max, low + 10); }
        else if (/surf/.test(method) && !/walk/.test(method)) w *= .5;
        else if (/headbutt|rock-smash/.test(method) && !/walk/.test(method)) w *= .25;
        if (!game.isLegend(id) && !game.DEX[id]?.baby) pool.push({ id, min: lv ? lv[0] : story.levelAt(ch, low), max: lv ? lv[1] : story.levelAt(ch, max), w });
      }
    }
    const rare = (areas || []).flatMap((a) => story.RARE_WILD[a] || []);
    if (pool.length && rare.length) {
      const total = pool.reduce((n, e) => n + e.w, 0), min = Math.min(...pool.map((e) => e.min)), max = Math.max(...pool.map((e) => e.max));
      for (const value of rare) {
        const e = typeof value === 'number' ? { id: value } : value;
        const id = lv ? previewChain(e.id, (lv[0] + lv[1]) / 2, ch, false, Infinity).at(-1) : e.id;
        const share = e.final != null && id !== e.id && !(NS.EVOLUTIONS[id] || []).length ? e.final : e.share ?? story.RARE_SHARE;
        pool.push({ id, min, max, w: total * share });
      }
    }
    const ids = new Set(pool.map((e) => e.id)), extra = [];
    for (const e of pool) {
      let id = e.id;
      while (game.PREVO[id] && !game.DEX[game.PREVO[id].from]?.baby) id = game.PREVO[id].from;
      if (id !== e.id && !ids.has(id) && !game.isLegend(id)) { ids.add(id); e.w /= 2; extra.push({ ...e, id }); }
    }
    return pool.concat(extra);
  }
  const previewExplicit = (node) => node.pool || (node.species && node.lv ? node.species.filter((id) => !NS.Game.DEX[id]?.baby)
    .map((id) => ({ id, min: node.lv[0], max: node.lv[1], w: 1 })) : null);
  function previewConditions(node) {
    const out = new Set(), day = NS.DAYTIME;
    if (!day || day.indoorNode(node)) return out;
    const phase = day.phase().key;
    out.add(phase === 'morning' ? 'day' : phase);
    const weather = NS.WEATHER?.current(node.special ? { ...node, bg: 'prairie', climate: null } : node);
    if (weather) out.add(weather);
    if (day.season) out.add(day.season().key);
    return out;
  }
  // The species met in a chapter's region up to it, which a conditional rule adds only once met: as the game works them
  // out, once a chapter for the page's life (its M), at the day phase of then
  const previewSeenAt = new Map();
  function previewSeen(ch) {
    let seen = previewSeenAt.get(ch);
    if (seen) return seen;
    const story = NS.STORY;
    seen = new Set();
    for (let c = Math.max(0, story.firstChapterOf(story.regionOf(ch)?.key || 'kanto')); c <= ch; c++) {
      for (const step of story.CHAPTERS[c]?.steps || []) for (const e of previewExplicit(step) || (step.areas ? previewAreas(step.areas, c, step.lv) : [])) seen.add(e.id);
    }
    previewSeenAt.set(ch, seen);
    return seen;
  }
  function previewConditional(pool, node, ch) {
    if (!NS.WEATHER || !pool.length) return pool;
    pool = pool.map((e) => ({ ...e, w: e.w * NS.WEATHER.encounterMult(node, e.id) }));
    if (!node.bg) return pool;
    const cfg = NS.CONFIG.CONDITIONAL_WILD, story = NS.STORY, game = NS.Game;
    const indoor = NS.DAYTIME.indoorNode(node), conditions = new Set([NS.DAYTIME.phase().key, NS.WEATHER.current(node)]);
    const dexMax = node.dex?.[1] ?? story.regionOf(ch)?.dex?.[1] ?? 151, seen = previewSeen(ch);
    const total = pool.reduce((n, e) => n + e.w, 0), min = Math.min(...pool.map((e) => e.min)), max = Math.max(...pool.map((e) => e.max));
    for (const rule of cfg.RULES) {
      if (rule.area || rule.place ? !(rule.area ? (node.areas || []).includes(rule.area) : node.name === rule.place) : indoor || rule.bg && rule.bg !== node.bg) continue;
      const on = rule.when.every((k) => conditions.has(k));
      if (on && rule.drop) pool = pool.map((e) => rule.drop.includes(e.id) ? { ...e, w: e.w * cfg.DROP } : e);
      for (const [base, share] of rule.add || []) {
        const id = rule.evolve ? previewChain(base, (min + max) / 2, ch, false, Infinity).at(-1) : base;
        if (id <= dexMax && !game.isLegend(id) && !game.DEX[id]?.baby && (rule.only || seen.has(id))) pool.push({ id, min, max, w: total * share * (on ? 1 : cfg.OFF) });
      }
    }
    return pool;
  }
  function previewPool(node, ch) {
    const key = NS.Adventure.habitatKey(node);
    // Habitat entries are unique numeric object keys: zonePool preserves their weights/ranges but sorts by probability.
    // All game habitats have eligible base entries on this verified build; restore numeric-key order for the draw.
    // zonePool shows Vivillon as a pattern; the table holds it as the base species, which the order goes by.
    // A zone's way is walked from any chapter: one of an earlier region may let in none of the habitat's species, and
    // zonePool then answers with the chapter's own. Asked at the highest level, only the habitat's come out at it.
    const top = NS.CONFIG.MAX_LEVEL;
    if (NS.HABITATS?.[key] && (!node.way || NS.Adventure.zonePool({ ...node, lv: [top, top] }, ch, false, null, false, false).some((e) => e.min === top))) {
      const pool = NS.Adventure.zonePool(node, ch, false, null, false, false).filter((e) => e.on && e.w > 0)
        .map((e) => (drawBase(e.id) === VIVILLON ? { ...e, id: VIVILLON } : e)).sort((a, b) => a.id - b.id);
      if (pool.length) return pool.filter((e) => previewInNode(e.id, node));
    }
    let pool;
    if (node.special && node.pool) {
      const conditions = previewConditions(node);
      pool = node.pool.filter((e) => !e.when || e.when.some((k) => conditions.has(k)));
    }
    if (!pool?.length) {
      const explicit = previewExplicit(node), areas = explicit ? null : previewAreas(node.areas, ch, node.lv);
      pool = explicit || areas.length ? previewConditional(explicit || areas, node, ch)
        : previewAreas(NS.STORY.CHAPTERS[ch].steps.flatMap((s) => s.areas || []), ch, NS.STORY.bandOf(ch));
    }
    return pool.filter((e) => previewInNode(e.id, node));
  }
  function previewDraw(pool, roll) {
    if (!pool.length) throw new Error('No encounter pool');
    let value = roll() * pool.reduce((n, e) => n + e.w, 0);
    for (const e of pool) if ((value -= e.w) <= 0) return { id: e.id, level: e.min + Math.floor(roll() * (e.max - e.min + 1)) };
    return { id: pool[0].id, level: pool[0].min };
  }
  // bm: the draw berries the battle meets (drawBoosts), those working now when null. entriesOnly leaves
  // the level uncapped, as the cap goes over the whole box and the shares do not read it. table keeps a node's pool
  // (pool) between draws: neither the battle nor the berries change it.
  function previewWild(node, ch, number, bm = null, entriesOnly = false, table = null) {
    const game = NS.Game, story = NS.STORY;
    let slot = 0;
    const roll = () => game.fixedRoll('wildsp', number, slot++);
    let encounter, local = false;
    if (node.phenom) {
      const pool = previewPool(node, ch), level = previewDraw(pool, roll).level;
      const weather = node.phenomW && NS.WEATHER?.current(node);
      const choices = [...Object.entries(NS.CONFIG.PHENOMENA.KINDS[node.phenom].pool), ...Object.entries(weather && node.phenomW[weather] || {})];
      let value = roll() * choices.reduce((n, [, w]) => n + w, 0), kind = choices[0][0];
      for (const [k, w] of choices) if ((value -= w) <= 0) { kind = k; break; }
      if (kind === 'local') { encounter = previewDraw(previewBoostPool(pool, ch, bm), roll); local = true; }
      else if (kind === 'evolved') {
        const ids = pool.map((e) => (NS.EVOLUTIONS[e.id] || []).find((v) => previewInRegion(v.to, ch) && !game.isLegend(v.to))?.to).filter(Boolean);
        encounter = ids.length ? { id: ids[Math.floor(roll() * ids.length)], level: Math.min(NS.CONFIG.MAX_LEVEL, level + (NS.CONFIG.WILD_EVOLVED_LEVELS || 0)) }
          : { id: +choices[0][0], level };
      } else encounter = { id: +kind, level };
    } else {
      const myth = story.regionOf(ch).mythical;
      encounter = myth && !node.event && !node.way && roll() < story.MEW_CHANCE
        ? { id: myth.id, level: story.levelAt(ch, myth.level), myth: true }
        : previewDraw(previewBoostPool(table ? table.pool ??= previewPool(node, ch) : previewPool(node, ch), ch, bm), roll);
    }
    let entries = [{ id: encounter.id, p: 1 }];
    if (node.way) entries[0].id = previewChain(encounter.id, encounter.level, node.dexCh ?? ch, true, Infinity).at(-1);
    else if (!node.event && (!node.phenom || local)) entries = previewStages(encounter.id, encounter.level, ch, true, bm);
    // A drawn Vivillon then takes its pattern from the battle's number (FORMS.vivillonHere, a fixed roll, through
    // vivNext as the draw settles your part of the world first), and a species with a female form takes it on half of
    // the numbers (FORMS.femaleHere, another); never a mythical
    const pattern = (id) => {
      if (encounter.myth) return id;
      let out = id;
      try { if (out === VIVILLON && NS.FORMS?.vivillonHere) out = vivNext(() => NS.FORMS.vivillonHere(out, number)) ?? out; } catch {}
      try { if (NS.FORMS?.femaleHere) out = NS.FORMS.femaleHere(out, number) ?? out; } catch {}
      return out;
    };
    const merged = new Map();
    for (const e of entries) {
      let id = e.id;
      while (!previewInNode(id, node) && game.PREVO[id]) id = game.PREVO[id].from;
      id = pattern(id);
      merged.set(id, (merged.get(id) || 0) + e.p);
    }
    const cap = !entriesOnly && !encounter.myth && !node.event ? game.capFor({ reg: story.regionOf(ch)?.key }) : 0;
    const level = cap > 0 ? Math.min(encounter.level, cap) : encounter.level;
    return { kind: 'guess', level, entries: [...merged].map(([id, p]) => ({ id, p })) };
  }
  // The wild battles this run still numbers, in step order: the next number goes to the first wild node ahead whose
  // battle has not started; a free roamer's node and a Mega Raid's take none
  function numberedAhead(adv = ADV()) {
    const nodes = Array.isArray(adv?.nodes) ? adv.nodes : [], out = [];
    let n = wildNext();
    for (let i = Math.max(0, adv.node | 0); i < nodes.length; i++) {
      const node = nodes[i];
      if (node?.type !== 'wild' || node.megaRaid || (i === adv.node && adv.battle?.enemies?.[0]) || (!node.event && node.roamer && roamFree(node.roamer))) continue;
      out.push({ i, n: n++ });
    }
    return out;
  }

  // Extra steps to play after the last target, picked once per run
  const runExtra = new WeakMap();
  const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  function extraFor(nodes) {
    if (!runExtra.has(nodes)) runExtra.set(nodes, randInt(Math.min(extraMin, extraMax), Math.max(extraMin, extraMax)));
    return runExtra.get(nodes);
  }
  // A new extra range applies to the run in progress at once: its roll is redone and a pending replay recomputed
  function setExtra(min, max) {
    extraMin = clampExtra(min, 0); extraMax = clampExtra(max, 0);
    store.set('extraMin', extraMin); store.set('extraMax', extraMax);
    const adv = NS && ADV();
    if (adv && Array.isArray(adv.nodes)) runExtra.delete(adv.nodes);
    cancelQueued();
    tick(true);
  }
  // A new step applies to the run in progress at once, like a new extra range
  function setStepAt(v) {
    stepAt = clampStep(v, stepAt); store.set('stepAt', stepAt);
    cancelQueued();
    tick(true);
  }

  // The current run, measured against a set of targets: species, and a queued Mega Stone by its Mega's id, which a wild
  // battle where it can drop now (dropHere) hits
  function runInfo(targets) {
    const adv = ADV();
    const ch = adv.chapter;
    const nodes = Array.isArray(adv.nodes) ? adv.nodes : [];
    const cur = Math.max(0, adv.node | 0);
    const pools = nodes.map((n) => poolOfNode(n, ch));
    const drops = [...targets].flatMap((id) => { const d = dropOf(queueGem(id)); return d ? [[id, d]] : []; }), reg = regionOfCh(ch);
    const hits = pools.map((p, i) => [...p.filter((e) => e.on && targets.has(e.id)).map((e) => e.id), ...drops.filter(([, d]) => dropHere(d, nodes[i], reg, p)).map(([id]) => id)]);
    // A spot's stone (Mega.SPOTS): picked up at its item step while it waits; else played for until enough battles have
    // started since its last try that the next run built tries again (the whole run when it has fewer)
    for (const id of targets) {
      const gem = queueGem(id);
      if (!gem || !spotOf(gem)) continue;
      let at = -1;
      if (spotWaiting(gem) !== undefined) at = nodes.findIndex((n) => n?.type === 'item' && n.find?.gem === gem);
      else {
        let need = spotGap(gem);
        for (let i = cur + 1; i < nodes.length && need > 0; i++) if (BATTLE_NODES.has(nodes[i]?.type)) { need--; at = i; }
        if (need > 0) at = nodes.length - 1;
      }
      if (at >= 0) hits[at].push(id);
    }
    let last = -1;
    hits.forEach((h, i) => { if (h.length) last = i; });
    return { adv, ch, nodes, cur, pools, hits, last, extra: extraFor(nodes) };
  }
  // In a League, the steps of its other members' rooms, before and after the one you are in, as the game's own
  // timeline shows them: each room's Pokémon Center, the trainers the game has planned there (leaguePlan) and the member,
  // with the member's chapter (ch); and its first room's chapter, where a defeat sends the team
  function leagueRooms(adv) {
    let chs = null;
    try { chs = NS.STORY.leagueOf(adv.chapter); } catch {}
    if (!chs) return null;
    const plan = adv.leaguePlan || {};
    const room = (ch) => {
      const steps = NS.STORY.CHAPTERS[ch]?.steps || [], heal = steps.find((s) => s.kind === 'heal'), route = steps.find((s) => s.kind === 'route'), gym = steps.find((s) => s.kind === 'gym');
      return [...(heal ? [{ type: 'heal', name: heal.name }] : []), ...(plan[ch] || []).map((sprite) => ({ type: 'trainer', name: route?.name, sprite })), ...(gym ? [{ type: 'gym', name: gym.name, gym, ch }] : [])];
    };
    return { first: chs[0], before: chs.filter((c) => c < adv.chapter).flatMap(room), after: chs.filter((c) => c > adv.chapter).flatMap(room) };
  }
  // A run with no target at all replays right away; otherwise after the last target plus the extra steps, within the
  // run: one played to its end takes you on to the next chapter (unless the game's ↻ loop is on there), and back, so a
  // replay due past its last step comes as the run reaches that step instead, though never before the last target
  const replayAt = (r) => (r.last < 0 ? -1 : Math.max(r.last, Math.min(r.last + r.extra, r.nodes.length - 2)));
  // Runs in a row without a target before giving up for a while. A phenomenon is rare by nature; a fixed encounter that a
  // run holds only by chance gets enough runs that bad luck alone trips this 1% of the time.
  const emptyLimit = (phenomOnly, chance = 1) => (phenomOnly ? PH_EMPTY_RUNS : chance < 1 ? Math.max(5, Math.ceil(Math.log(0.01) / Math.log(1 - chance))) : 5);
  // A chapter's special items still to get from item steps, by the game's rules, each with its route step and the share
  // of runs built now that hold an item step able to give it (chance). A quest find (a route step's questFind: Axew's
  // Broken Tusks in Mistralton Cave) gets its own item step in a share p of the runs, while fewer than upTo are held and
  // what they lead to (until) is not found. A route's loot (the Deep Sea Tooth, the Adamant Orb, Manaphy's Egg…) is
  // rolled, once each, as one of its item steps is taken, while its conditions hold (lootOk); the route gets one in
  // ITEM_EVENT_CHANCE of the runs, in every run while a sure one waits.
  function itemWants(ch) {
    const adv = ADV() || {}, gifts = adv.gifts || {}, items = NS.Game.S?.items || {}, chance = +NS.CONFIG?.ITEM_EVENT_CHANCE || 0.7, out = [];
    for (const s of itemRoutes(ch)) {
      const q = s.questFind;
      if (q?.item && !gifts[q.until] && (+items[q.item] || 0) < (+q.upTo || 0)) out.push({ step: s.name, quest: q, chance: +q.p || 0 });
      const loot = s.item ? Object.entries(s.loot || {}).filter(([k, v]) => !gifts[k] && lootOk(k, v, s, ch)) : [];
      if (loot.length) out.push({ step: s.name, loot, chance: loot.some(([, v]) => v?.sure) ? 1 : chance });
    }
    return out;
  }
  // The team a run is built with, read off the save (Game.teamMons trims S.road as it reads it): the road team (a
  // League challenge's, a zone's or the main one), else the main team, by uid
  function teamUidsNow() {
    const S = NS.Game.S || {}, arr = (x) => (Array.isArray(x) ? x : []), had = new Set(arr(S.mons).map((m) => m?.uid));
    const road = arr(S.road).filter((u) => had.has(u));
    return road.length ? road : arr(S.team);
  }
  function teamIdsNow() {
    const mons = new Map((Array.isArray(NS.Game.S?.mons) ? NS.Game.S.mons : []).map((m) => [m?.uid, m]));
    return teamUidsNow().map((u) => mons.get(u)?.id);
  }
  // A loot's conditions as the game checks them when the item step is taken (Adventure's Ye), read off the save: held
  // (in the PC or team, the daycare or the Underground), on the road team, a badge, a species had once (after), the
  // step's weather, daytime, eggs hatched since that badge or species, fewer than upTo held, what it leads to (until) not
  // found. The game marks where the hatching count starts (questFrom) on first asking it, so a loot not marked yet has
  // none hatched.
  function lootOk(key, v, step, ch) {
    if (typeof v === 'number') return true;
    if (!v || typeof v !== 'object') return false;
    const S = NS.Game.S || {}, adv = ADV() || {}, arr = (x) => (Array.isArray(x) ? x : []);
    const held = (id) => [...arr(S.mons), ...arr(S.pension?.mons).map((x) => x?.mon), ...arr(S.under?.slots).flatMap((x) => arr(x?.mons))].some((m) => m?.id === id && !m.lent);
    const team = teamIdsNow();
    let night = false;
    try { night = NS.DAYTIME.phase().key === 'night'; } catch {}
    const from = adv.questFrom?.[key];
    return (!v.upTo || (+S.items?.[key] || 0) < v.upTo) && (!v.until || !adv.gifts?.[v.until])
      && (!v.owns || v.owns.every(held)) && (!v.badge || arr(adv.badges).includes(v.badge)) && (!v.after || !!S.dex?.[v.after])
      && (!v.skies || v.skies.includes(weatherAt(step, ch))) && (!v.team || v.team.every((id) => team.includes(id)))
      && (!v.day || !night) && (!v.eggs || (from != null && (+S.stats?.hatched || 0) - from >= v.eggs));
  }
  // Item steps on the current run: route items, town events, one-time finds and item phenomena. Like a target, the last
  // one is followed by the extra steps before the replay. While the chapter has special items still to get (itemWants),
  // only the item steps that can give one count (wanted): a quest find's own, or one of the route's that rolls its loot
  // (named after the route); a run without one is a run without any (missing), replayed right away.
  function itemRun() {
    const adv = ADV(), nodes = Array.isArray(adv.nodes) ? adv.nodes : [], wants = itemWants(adv.chapter);
    const wanted = (n) => n?.type === 'item' && (!wants.length || wants.some((w) => (w.quest ? n.find?.item === w.quest.item : !n.find && n.name === w.step)));
    let last = -1;
    nodes.forEach((n, i) => { if (wanted(n)) last = i; });
    return { ch: adv.chapter, nodes, cur: Math.max(0, adv.node | 0), last, extra: extraFor(nodes), wants, wanted, missing: wants.length > 0 && last < 0 };
  }
  // The set item a step finds, a quest find's with how many of those it takes are held
  const findText = (f) => { const name = tr(itemName(f.item)); return f.upTo ? T().findHave(name, +NS.Game.S?.items?.[f.item] || 0, f.upTo) : name; };
  // The species in an egg a route holds, by its loot key (egg:ID, a second one's egg:ID:shiny), 0 for another loot; and
  // whether it is a shiny one: fixed so, but plain instead (plain) while each of that species you have is shiny, and
  // once given as the save tells
  const lootEggId = (k) => +(/^egg:(\d+)/.exec(k)?.[1] ?? 0);
  function lootEggShiny(k, v) {
    const got = ADV()?.gifts?.[k];
    return !!v?.shiny && !(got ? got === 'plain' : v.plain && NS.Game.lacksPlain?.(lootEggId(k)));
  }
  // A loot's name, an egg's after its species, and with its chance on taking the item step
  const lootName = ([k, v]) => (lootEggId(k) ? T().lootEgg(rawName(lootEggId(k)), lootEggShiny(k, v)) : tr(itemName(k)));
  const lootText = ([k, v]) => `${lootName([k, v])} ${Math.round((typeof v === 'number' ? v : +v?.p || 0) * 1000) / 10}%`;
  // A chapter's special items still to get, by name: a quest find's with how many are held
  const wantText = (wants) => wants.flatMap((w) => (w.quest ? [findText(w.quest)] : w.loot.map(lootName))).join(' / ');

