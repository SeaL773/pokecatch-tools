  // ---------- Pokédex (game v0.6.1) ----------
  // The national species in the game's regional Pokédex ranges, in its order. A form (Unown's letters, regional forms,
  // event Pokémon) belongs to its base species and is listed only with the forms switch; a form the game files under a
  // region of its own (the Megas, under Kalos) is listed after that region's species, as the game's Pokédex does.
  // Ownership comes from the game's own API, so daycare, underground and trading Pokémon count as they do there; an
  // evolved descendant is not its parent.
  function dexBase(mon) {
    const id = mon.id;
    let base = id;
    try { base = NS.FORMS?.baseOf?.(id) ?? id; } catch {}
    return base === id && Number.isInteger(mon.num) && mon.num !== id ? mon.num : base;
  }
  // The regions a scope takes in: the Pokédex's, or the Mega Stones' own
  function dexRegions(scope = dexScope) {
    const all = (NS.STORY.REGIONS || []).filter((r) => Array.isArray(r.dex));
    if (scope === 'national') return all;
    if (scope === 'open') return all.filter((r) => regionOpen(r.key));
    const key = scope === 'current' ? curRegion() : scope;
    return all.filter((r) => r.key === key);
  }
  // The game's Pokédex lists each Mega right after its species once Mega Evolution is open and the Kalos region unlocked
  // (v0.6.21); before that, with the other forms of a region at the end of Kalos
  function dexMegasAfterBase() {
    try {
      const ST = NS.STORY, k = (ST.REGIONS || []).find((r) => r.key === 'kalos'), key = k?.lockKey || k?.key;
      return !!NS.Mega?.open?.() && !!k && !(ST.firstChapterOf(key) > 0 && !ST.regionUnlocked(key, NS.Game.S.adv));
    } catch { return false; }
  }
  function dexSpecies() {
    const regions = dexRegions(), ranges = regions.map((r) => r.dex), forms = new Map(), regionForms = new Map(), out = [];
    const megaAfter = dexForms && dexMegasAfterBase();
    for (const mon of NS.POKEDEX || []) {
      if (!Number.isInteger(mon?.id)) continue;
      const base = dexBase(mon);
      if (base === mon.id) continue;
      let reg = null;
      try { reg = NS.FORMS?.regionOf?.(mon.id) || null; } catch {}
      if (reg && !(megaAfter && isMegaId(mon.id))) regionForms.set(reg, [...(regionForms.get(reg) || []), mon]);
      else forms.set(base, [...(forms.get(base) || []), mon]);
    }
    for (const mon of NS.POKEDEX || []) {
      if (!Number.isInteger(mon?.id) || dexBase(mon) !== mon.id || !ranges.some(([a, b]) => mon.id >= a && mon.id <= b)) continue;
      out.push(mon);
      if (dexForms) out.push(...(forms.get(mon.id) || []));
    }
    if (dexForms) for (const r of regions) out.push(...(regionForms.get(r.key) || []));
    return out;
  }
  // Each species' other forms in the game's Pokédex (dexBase), in its order, Megas and patterns included: what the
  // search lists under a species with its Forms switch on
  function formsByBase() {
    const map = new Map();
    for (const mon of NS.POKEDEX || []) {
      if (!Number.isInteger(mon?.id)) continue;
      const base = dexBase(mon);
      if (base !== mon.id) map.set(base, [...(map.get(base) || []), mon.id]);
    }
    return map;
  }
  // A Mega (or Primal) form: reached with a stone, or given by the Legendary Mega Raid, never met in the wild
  const isMegaId = (id) => { try { return !!NS.FORMS?.isMega?.(id); } catch { return false; } };
  // A Vivillon pattern: the game gives the patterns of your part of the world in the wild and when Spewpa evolves, each
  // with its share (vivShares); the others come by trade, two of them in shiny raids too (Raids.RAID_FORMS)
  function vivOf(id) {
    try {
      const F = NS.FORMS;
      if (!F?.vivillonPool || F.baseOf(id) !== 666) return null;
      if (NS.Raids?.RAID_FORMS?.[666]?.includes(id)) return { raid: true, away: true };
      const pool = vivPool(), share = vivShares(pool).get(id), local = share != null;
      return { local, away: !local, tier: local ? pool.find(([x]) => x === id)[1] : null, share: local ? share : null };
    } catch { return null; }
  }
  // The patterns of your part of the world, tier by tier: their labels in the panel's language with the share each
  // takes (plain Vivillon is the Meadow Pattern, which the game's packs do not label)
  function vivLocalText() {
    const F = NS.FORMS, tiers = new Map(), pool = vivPool(), shares = vivShares(pool);
    for (const [id, tier] of pool) {
      const label = id === VIVILLON ? T().vivBase : formLabel((F.LIST || []).find((f) => f.id === id) || { id });
      if (!tiers.has(tier)) tiers.set(tier, { k: shares.get(id), labels: [] });
      tiers.get(tier).labels.push(label);
    }
    return [...tiers].sort((a, b) => a[0] - b[0]).map(([, g]) => T().vivShare(g.labels, pctText(g.k))).join(' · ');
  }
  // Forms no battle the queue can play gives: a Mega, and a Vivillon pattern of another part of the world
  const noHunt = (id) => isMegaId(id) || !!vivOf(id)?.away;
  // A number finds exactly that Pokédex number; other text searches the name in the panel's language, the game's name
  // and its key, ignoring case and accents
  const fold = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function dexMatch(mon) {
    const q = dexQuery.trim().replace(/^#/, '');
    if (!q) return true;
    if (/^\d+$/.test(q)) return +q === mon.id || +q === mon.num;
    const f = fold(q);
    let name = '';
    try { name = rawName(mon.id); } catch {}
    return [name, mon.name, mon.key].some((s) => s && fold(s).includes(f));
  }
  // A species' status as the game's Pokédex gives it (since v0.6.2 through any of its forms but a Mega): 'owned' where
  // the queue hunts it, 'apart' (itself held only on the other side, so the queue still hunts it), 'form' (only another
  // of its forms held, so the queue still hunts it too), 'lost' (registered, none held now) or '' (never registered)
  const dexStatus = (id) => (ownedIn(id, queueReg) ? 'owned' : inDex(id) ? 'apart' : { caught: 'form', lost: 'lost' }[dexStateOf(id)] || '');
  // The rows the scope, status and search keep; the status filter follows the game's Pokédex
  function dexList() {
    const rows = [];
    for (const mon of dexSpecies()) {
      const id = mon.id;
      const status = dexStatus(id), held = status === 'owned' || status === 'apart' || status === 'form';
      if (dexFilter === 'owned' ? !held : dexFilter === 'missing' ? held : dexFilter === 'lost' ? status !== 'lost' : dexFilter === 'never' ? !!status : false) continue;
      if (dexMatch(mon)) rows.push({ id, mon, owned: status === 'owned', status });
    }
    return rows;
  }
  // Where a species comes from: its best spot in its hunting region, its roaming or legend zone state, and what to queue
  // for it (itself, or a lower form you evolve). An owned species is never queued; neither is a Mega, which no wild
  // battle gives, nor a Vivillon pattern from another part of the world, which only trades give.
  function dexSource(id, owned) {
    const reg = queueReg(id), roam = isRoamer(id), r = roam ? roamInfo(id) : null, zone = roam ? null : zoneInfo(id);
    const fixed = noHunt(id);
    const spots = fixed || !regionOpen(reg) ? [] : roam ? roamSpots(id) : huntSpots(id, reg);
    const best = spots.reduce((a, b) => !a || spotRate(b) > spotRate(a) || (spotRate(b) === spotRate(a) && shownRate(b) > shownRate(a)) ? b : a, null);
    // A legend zone's Pokémon waits in the queue until the game opens its zone
    const huntable = roam ? r.unlocked && !r.caught && regionOpen(reg) : zone ? regionOpen(reg) && !zone.spent : spots.length > 0;
    // The species to queue for this row: its lower form when you evolve it yourself, else itself when it has a source
    const plan = owned || roam || zone || fixed ? null : evolvePlan(id, huntable);
    // With a lower form held, only the species itself is hunted where it is met (queueId): without a source of its own
    // there is nothing to queue
    const held = plan ? ownedLower(id, reg) : null;
    const add = owned ? null : plan && held == null ? plan.from : huntable ? id : null;
    return { reg, huntable, plan, held, add, spot: best, zone, roamerCaught: !!r?.caught, queued: add != null && inQueue(add) };
  }
  // Whether a Pokédex row's add button (row: its species) may queue id, checked again for that row alone as it stands now
  const dexAddOk = (row, id) => Number.isInteger(row) && Number.isInteger(id) && dexSource(row, dexStatus(row) === 'owned').add === id;
  // How the game hands out a Pokémon outside the wild, read from the tables its own Pokédex "where to find" list uses:
  // story gifts (a calmed spirit's too), story eggs, revived fossils, eggs found on a route, trades, Game Corner prizes,
  // daycare eggs, honey trees, the weather a form hatches in, Arceus plates and the world boss; and since v0.6.0 Mega
  // stones and raids, Vivillon patterns, Furfrou trims, Zygarde Cells, Spiky-eared Pichu eggs, Hordes and the shiny ✦
  // tier. Shown, never automated here; the ✦ tier is queued from its row on Battles (toggleCx).
  let howCache = null, howBranchStamp = '', howBranches = [];
  // A few story gifts have live getters selected by the starter. Rebuild only when their exposed choices change.
  const howBranchKey = () => howBranches.map((s) => s.gift?.choices?.join(',') || '').join('|');
  function howIndex() {
    if (howCache && howBranchStamp === howBranchKey()) return howCache;
    const map = new Map(), CH = NS.STORY.CHAPTERS || [];
    const add = (id, h) => { if (!Number.isInteger(id)) return; if (!map.has(id)) map.set(id, []); map.get(id).push(h); };
    howBranches = [];
    CH.forEach((c, ch) => (c?.steps || []).forEach((s) => {
      const gift = s.kind === 'gift' ? s.gift : s.kind === 'static' ? s.reward : null;
      const give = (g, extra = {}) => { for (const id of g?.choices || []) add(id, { k: 'gift', ch, s, once: g.key, choices: g.choices, badge: s.badge, ...extra }); };
      if (s.kind === 'gift' && s.byStarter) {
        howBranches.push(s);
        const starterKey = s.byStarter.starter;
        const starterChoices = CH.flatMap((c) => c?.steps || []).find((s) => s.kind === 'gift' && s.gift?.key === starterKey)?.gift.choices || [];
        const branches = Object.entries(s.byStarter).filter(([, b]) => b?.gift);
        for (const [id, b] of branches) give(b.gift, { starterKey, starterChoices, starter: [+id] });
        if (!branches.some(([, b]) => b.gift.key === gift?.key && b.gift.choices?.join(',') === gift?.choices?.join(','))) {
          give(gift, { starterKey, starterChoices, starter: starterChoices.filter((id) => !s.byStarter[id]?.gift) });
        }
      } else give(gift);
      if (s.kind === 'egg') for (const id of [].concat(s.id)) add(id, { k: 'egg', ch, s, once: s.once, choices: [].concat(s.id) });
      if (s.kind === 'trade') for (const [item, id] of s.offers || []) add(id, { k: 'fossil', ch, s, item });
      if (s.kind === 'route') for (const [key, e] of Object.entries(s.loot || {})) { const id = lootEggId(key); if (id && e) add(id, { k: 'drop', ch, s, e, once: key, badge: e.badge }); }
    }));
    for (const [place, list] of Object.entries(NS.STORY.TOWN_TRADES || {})) {
      const ch = CH.findIndex((c) => c?.steps?.some((s) => s.kind === 'heal' && s.name === place));
      for (const [give, id] of list || []) add(id, { k: 'trade', ch: ch >= 0 ? ch : undefined, place, give, trade: `${give}>${id}` });
    }
    for (const c of NS.CONFIG?.CASINOS || []) for (const p of c.prizes || []) add(p.id, { k: 'casino', name: c.name, price: p.price, regions: c.regions, badge: c.after });
    for (const [from, id] of Object.entries(NS.CONFIG?.PENSION?.LAYS || {})) if (+from !== id) add(id, { k: 'lays', from: +from });
    howBranchStamp = howBranchKey();
    return (howCache = map);
  }
  // Availability is live, not part of the static index: claiming one gift must not hide another source. A source built
  // with its own state (done, locked) keeps it. A boss the save marks beaten (its once) never comes back, so its reward
  // not marked claimed is gone too.
  // Whether a gift or a town trade stands to bring a shiny: the game rolls when it makes the mon (Adventure's claim,
  // and Tt for a trade), on the gift's key or the give>get pair, under Game.shinyRate() asked without a region: the
  // plain rate, no Pokédex bonus, no berry. The dice belongs to the key, so the answer holds until the gift is given
  // or the deal struck, whoever takes it.
  function giftShiny(h) {
    const salt = h.k === 'gift' ? 'gift' : h.k === 'trade' ? 'npc' : null;
    const key = h.k === 'gift' ? h.once : h.trade;
    if (!salt || !key || h.done || h.gone) return false;
    try { return NS.Game.fixedRoll(salt, key, 0) < NS.Game.shinyRate(); } catch { return false; }
  }
  function howState(h) {
    const adv = ADV(), done = !!(h.done || h.once && adv.gifts?.[h.once] || h.trade && NS.Game.S.npcTrades?.includes(h.trade));
    const gone = !done && !!h.boss && !!adv.gifts?.[h.boss];
    let chosen = adv.gifts?.[h.starterKey];
    if (h.starterKey && NS.STORY.starterOf) chosen = NS.STORY.starterOf(h.starterKey, h.starterChoices);
    const blocked = !!h.starter && Number.isInteger(chosen) && !h.starter.includes(chosen);
    const locked = h.locked || h.k === 'later' || h.ch != null && (h.ch > (adv.unlocked | 0) || !regionOpen(regionOfCh(h.ch))) ||
      !!h.regions?.length && !h.regions.some(regionOpen) || !!h.badge && !adv.badges?.includes(h.badge) || !!h.starter && !Number.isInteger(chosen);
    const state = { ...h, done: done || gone, gone, blocked, locked: !!locked };
    state.sureShiny = giftShiny(state);
    return state;
  }
  // The first chapter you have not reached where a species is wild or a fixed encounter, rebuilt once an hour like the
  // game's own Pokédex list. A fixed encounter that cannot be caught (a chapter's Mega boss, nocatch) is not one. One no
  // chapter ahead has on its routes has the first whose phenomena give it (Drilbur).
  let laterCache = { stamp: '', map: null };
  function laterIndex() {
    const from = (ADV().unlocked | 0) + 1, stamp = from + '|' + Math.floor(gameNow() / HOUR);
    if (laterCache.stamp === stamp) return laterCache.map;
    const map = new Map(), CH = NS.STORY.CHAPTERS, add = (id, ch, s) => { if (!map.has(id)) map.set(id, { k: 'later', ch, s }); }, shaken = [];
    for (let ch = from; ch < CH.length; ch++) {
      if (!CH[ch] || CH[ch].league) continue;
      const steps = (CH[ch].steps || []).filter((s) => s.kind === 'route');
      steps.forEach((s, i) => { if (s.wild !== 0) for (const e of stepPool(ch, steps, i)) add(e.id, ch, s); });
      for (const s of CH[ch].steps || []) if (s.kind === 'static' && !s.spirit && !s.shiny && !s.nocatch && Number.isInteger(s.id) && s.id > 0) add(s.id, ch, s);
      for (const s of steps) { const kind = phenomKind(s, ch); if (kind) for (const id of phenomSpecies(kind).keys()) shaken.push([id, ch, s]); }
    }
    for (const x of shaken) add(...x);
    laterCache = { stamp, map };
    return map;
  }
  function howOf(id) {
    // A second egg of a species (its loot's after) once the first was had: until then it is no way to it
    const list = (howIndex().get(id) || []).filter((h) => !h.e?.after || NS.Game.S.dex?.[h.e.after]), later = laterIndex().get(id);
    if (later) list.push(later);
    const C = NS.CONFIG || {}, base = NS.FORMS?.baseOf?.(id) ?? id, form = (NS.FORMS?.LIST || []).find((f) => f.id === id);
    // A honey tree's pool, or since v0.6.24 its table for a weather (when: Cherrim's Sunshine Form in sun)
    const honey = (C.DAILY_SPOTS || []).filter((d) => d.honey);
    if (honey.some((d) => +d.pool?.[base] > 0)) list.push({ k: 'honey' });
    else for (const w of new Set(honey.flatMap((d) => Object.keys(d.when || {}).filter((k) => +d.when[k]?.[id] > 0)))) list.push({ k: 'honey', weather: w });
    if ((C.DAILY_SPOTS || []).some((d) => !d.honey && d.id === id)) list.push({ k: 'daily' });
    if (form?.weather) list.push({ k: 'hatch', base: form.base, weather: form.weather });
    if (form?.plate) list.push({ k: 'plate', plate: form.plate });
    if (id === 493 && C.WORLDBOSS) list.push({ k: 'boss' });
    const family = NS.Game.DEX?.[id]?.baby ? NS.EVOLUTIONS?.[id]?.[0]?.to : null;
    if (family) list.push({ k: 'family', from: family });
    // One of each colour only (PENSION.ONE_ONLY: the Spiky-eared Pichu, since v0.6.21) still comes from the Daycare
    if ((NS.POKEDEX || []).find((m) => m.id === id)?.unique && !(C.PENSION?.ONE_ONLY || []).includes(id)) list.push({ k: 'unique' });
    // Evolving gives a Vivillon the pattern of your part of the world, not the one the evolution table names: its own line says so
    // A female form the evolution table does not name (Pyroar's) is what its species evolves into half of the time
    const own = vivOf(id) ? null : evoLink(id), link = own || (form?.female ? evoLink(base) : null);
    if (link) {
      // The game never evolves a flip evolution (Inkay) by itself; a time or weather evolution waits for its phase or sky
      const time = C.TIME_EVOLUTIONS?.[id], skies = (link.weather || []).map((k) => cond(k).name).join(' / ');
      const detail = [time && cond(time).name, skies, C.FLIP_EVOLUTIONS?.[id] && T().howFlip, !own && T().howFemale].filter(Boolean).join(' · ');
      list.push({ k: 'evolve', from: link.from, ...(detail ? { detail } : {}) });
    }
    list.push(...kalosHow(id, base));
    const rank = (h) => h.done || h.blocked ? 2 : h.locked ? 1 : 0;
    return list.map(howState).sort((a, b) => rank(a) - rank(b));
  }
  // A Mega Stone's [held, used] count in S.mega (g normal, s shiny): Mega.found counts one once it is ready or used, and
  // the sum only grows
  function gemSum(r) { return Array.isArray(r) ? Math.max(0, Math.floor(+r[0] || 0)) + Math.max(0, Math.floor(+r[1] || 0)) : 0; }
  function gemReady(r) { return Array.isArray(r) ? Math.max(0, Math.floor(+r[0] || 0)) : 0; }
  // The ways v0.6.0 added, each read from the game's own data
  function kalosHow(id, base) {
    const out = [], C = NS.CONFIG || {}, G = NS.Game, LZm = LZ();
    const kalosDone = () => { try { return !!G.regionDone?.('kalos'); } catch { return false; } };
    let kalosCh;
    try { kalosCh = Math.max(0, NS.STORY.firstChapterOf('kalos')); } catch { kalosCh = undefined; }
    try {
      if (isMegaId(id)) {
        // Legendary Megas come from the Tuesday raid's capture step (since v0.6.245 its first, before Elites I to V: each
        // win throws one Ball at ELITE.CHROMA.CATCH, since v0.6.40 more once enough of them missed (MegaRaid.odds, which
        // only reads the save), and the step is fought again until it catches the Mega itself); the others from Mega
        // Evolving the Pokémon, ranked or not, with the stone. Every stone source is read from the game's tables (story
        // gifts and rewards, Mega.DROPS/SPOTS/RANK_GEMS/TOWER_GEM/NURSE, the Underground,
        // the chapters' Mega Raids) and the save as it is: Mega's own getters (found, ready, waitingAt, check) and
        // MegaRaid.unlocked create or move save records, so none of them is called. A chapter's Mega Raid boss is never caught.
        const MR = NS.MegaRaid, M = NS.Mega || {}, S = G.S || {}, rec = S.mega || {};
        const megaOn = (() => { try { return (M.open ? !!M.open() : true) && kalosDone(); } catch { return false; } })();
        if (MR?.BOSSES?.includes(id)) {
          // MegaRaid.unlocked as the game reckons it, without the save record its getter creates
          let open = false;
          try { open = !!MR.on?.() && (M.open ? !!M.open() : true) && (kalosDone() || !!S.megaRaid?.ignoreLock || !!NS.STORY?.KALOS_PREVIEW); } catch {}
          out.push({ k: 'megaLegend', id, base, week: (MR.bosses?.() || [MR.boss?.()]).includes(id), locked: !open });
          // Its shiny is the catch at the end of the raid, once its last tier is won
          const stage = LZm?.chromaOn ? +LZm.chromaStage(id) || 0 : 0;
          if (MR.on?.()) out.push({ k: 'chromaMega', done: stage >= 3, locked: stage < 2 });
        }
        const gem = M.byMega?.[id]?.key || (NS.MEGA_GEMS || []).find((g) => g.mega === id)?.key;
        if (gem) {
          // Mega.found, the shiny one apart; no source gives one found again
          const found = (shiny) => gemSum((shiny ? rec.s : rec.g)?.[gem]) > 0, both = found(false) && found(true);
          const atOf = (at) => { const s = String(at), i = s.indexOf(':'); return i < 0 ? { reg: null, name: s } : { reg: s.slice(0, i), name: s.slice(i + 1) }; };
          out.push({ k: 'mega', base, gem });
          // Story gifts (a starter's branch of one too, and a calmed boss's reward), each once by its own key; a boss's,
          // only for beating it (Mega.give: the normal stone), and only while its own once is not marked
          const CH = NS.STORY.CHAPTERS || [];
          CH.forEach((c, ch) => (c?.steps || []).forEach((s) => {
            const give = (g, extra = {}) => { if (g?.items?.includes(gem)) out.push({ k: 'megaStory', gem, ch, s, once: g.key, ...(g.items.length > 1 ? { choices: g.items } : {}), ...extra }); };
            if (s.kind === 'gift' && s.byStarter) {
              const starterKey = s.byStarter.starter, gift = s.gift;
              const starterChoices = CH.flatMap((x) => x?.steps || []).find((x) => x.kind === 'gift' && x.gift?.key === starterKey)?.gift.choices || [];
              const branches = Object.entries(s.byStarter).filter(([, b]) => b?.gift);
              for (const [sid, b] of branches) give(b.gift, { starterKey, starterChoices, starter: [+sid] });
              // The live getter gives the default gift to a starter with no branch of its own
              if (!branches.some(([, b]) => b.gift.key === gift?.key && b.gift.items?.join(',') === gift?.items?.join(','))) {
                give(gift, { starterKey, starterChoices, starter: starterChoices.filter((x) => !s.byStarter[x]?.gift) });
              }
            } else if (s.kind === 'gift') give(s.gift);
            if (s.reward) give(s.reward, s.kind === 'static' && s.once ? { boss: s.once, bossId: s.id } : {});
          }));
          // A wild Pokémon of the family beaten where and when the table says (Mega.drop's conditions, not its roll)
          for (const d of M.DROPS || []) {
            if (![].concat(d.gem).includes(gem)) continue;
            const at = (d.at || []).map(atOf), regions = at.every((a) => a.reg) ? at.map((a) => a.reg) : [];
            out.push({ k: 'megaDrop', gem, fam: d.fam || [], at, when: d.when || null, rate: +d.rate || 0, regions, done: both, locked: !megaOn });
          }
          // Found at a route's item spot with these Pokémon in the team (Mega.spot); one found waits there (S.mega.wait,
          // or S.mega.spot until the game files it) to be picked up
          for (const p of M.SPOTS || []) {
            if (p.gem !== gem) continue;
            const at = atOf(p.at), wait = rec.wait && typeof rec.wait === 'object' && !Array.isArray(rec.wait) ? rec.wait : {};
            const waiting = Object.prototype.hasOwnProperty.call(wait, gem) || rec.spot?.key === gem;
            out.push({ k: 'megaSpot', gem, at, when: p.when || null, team: p.team || [], waiting, regions: at.reg ? [at.reg] : [], done: both && !waiting, locked: !megaOn });
          }
          for (const [b, key] of Object.entries(M.RANK_GEMS || {})) {
            if (key === gem) out.push({ k: 'megaRank', gem, base: +b, rank: C.UNDERGROUND?.RANK_MAX || 5, done: both, locked: !megaOn });
          }
          const TG = M.TOWER_GEM;
          if (TG?.key === gem) {
            // Tower.top() sets up and migrates the save's Tower record; its record is read here as it stands
            const tw = S.tower || {}, top = Math.max(+tw.top || 0, +tw.prev?.floor || 0, +tw.best?.floor || 0);
            out.push({ k: 'megaTower', gem, floor: TG.floor, shiny: TG.shiny, top, done: both, locked: !megaOn });
          }
          // The daycare: eggs hatched while its nurse stays there (S.mega.au: normal, shiny), and a hatched Kangaskhan
          if (M.NURSE != null && base === M.NURSE) {
            const au = Array.isArray(rec.au) ? rec.au : [], need = +M.NURSE_EGGS || 0, n = (i) => Math.min(need, Math.max(0, Math.floor(+au[i] || 0)));
            out.push({ k: 'megaNurse', gem, base, need, have: n(0), shinyHave: n(1), done: both, locked: !megaOn });
          }
          if (base === KANGASKHAN) out.push({ k: 'megaHatch', gem, base, done: both, locked: !megaOn });
          if (C.UNDERGROUND?.MEGA_STONES?.KEYS?.includes(gem)) out.push({ k: 'megaUnder', gem, done: both, locked: !kalosDone() });
          // The Coin Pusher's prize: the medals dropped toward the next one, as its counter has them
          if (gem === PUSH_MEGA.gem) out.push({ k: 'megaPush', gem, have: Math.min(PUSH_MEGA.every, Math.max(0, Math.floor(+S.casino?.push?.mc || 0))), need: PUSH_MEGA.every, done: both, locked: !pushOn() });
          for (const r of NS.MegaChapters?.RAIDS || []) {
            if (r.key !== gem) continue;
            let ch = null;
            try { ch = NS.MegaChapters.chapterOf(r.key); } catch {}
            // A shiny boss gives the shiny stone, and the game stops raising that raid once it is found
            const rate = r.gem ?? C.MEGA_CHAPTER?.GEM;
            out.push({ k: 'megaRaid', gem, ch: Number.isInteger(ch) && ch >= 0 ? ch : undefined, place: r.at?.[0] || r.chapter, when: r.when || null, mega: r.mega,
              trainer: r.trainer || null, shiny: !!r.shiny, sure: +rate >= 1, done: r.shiny ? found(true) : both, locked: !megaOn });
          }
        }
        return out;
      }
      // The shiny of an area's legendary: the ✦ tier after Elite V (a Legendary Mega Raid's after its last tier); in a
      // zone of one of a legend's forms (chromaOf: Genesect's Drives), its raid once the legend's shiny and the form are
      // caught
      const z = LZm?.get?.(id);
      if (z && z.id === id && !z.wb && !z.mch && LZm.chromaOn?.()) {
        const stage = +LZm.chromaStage(id) || 0;
        out.push({ k: 'chroma', done: stage >= 3, locked: stage < 2, ...(z.chromaOf != null ? { of: z.chromaOf } : {}) });
      }
      // Arceus's shiny (v0.6.40), of a type of the edition's second shield: the world boss's ✦ tier, once per edition
      if (base === 493 && LZm?.get?.(493)?.wb && LZm.chromaFoe && LZm.chromaOn?.()) {
        const stage = +LZm.chromaStage(493) || 0;
        out.push({ k: 'chromaWb', got: stage >= 3, locked: stage < 2 });
      }
      // Zygarde: its zone's condition asks for Cells, which wild battles in Kalos drop once you own Xerneas and Yveltal.
      // As the game counts them: Cells held now (Game.keyHeld, a separated expedition's stash too) and owners held now
      const cells = C.CELLS, conds = z?.cond ? [z.cond, ...(z.cond.list || [])] : [];
      if (cells && conds.some((q) => q.item === cells.item)) {
        const have = Math.min(cells.need, +G.keyHeld?.(cells.item) || 0), owns = cells.owns || [];
        const owned = (o) => { try { return G.owns ? !!G.owns(o) : inDex(o); } catch { return false; } };
        out.push({ k: 'cells', have, need: cells.need, owns, done: have >= cells.need, locked: !regionOpen(cells.region) || !owns.every(owned) });
      }
      const viv = vivOf(id);
      if (viv?.raid) {
        // Since v0.6.422 each is given once too: one by a friend's gift, by chance or for sure at the SURE-th opened after
        // Kalos's League, the other for having had every other pattern. Read here: Vivillon.state() sets up the save's record
        const V = NS.Vivillon, give = C.VIVILLON, rec = G.S.viv || {};
        if (V && give && id === V.BALL) out.push({ k: 'vivGift', rate: +give.GIFT || 0, sure: give.SURE, n: Math.max(0, Math.floor(+rec.n || 0)), done: !!rec.ball, locked: !kalosDone() });
        if (V && id === V.FANCY) { const all = NS.FORMS.vivillonAll(); out.push({ k: 'vivSet', have: all.filter((x) => G.S.dex[x]).length, need: all.length, done: !!rec.fancy }); }
        out.push({ k: 'raidForm', form: id, locked: !kalosDone() });
      } else if (viv) out.push(viv.local ? { k: 'viv', tier: viv.tier, share: viv.share, ch: kalosCh } : { k: 'vivAway' });
      // Plain Vivillon, the species' one row while forms are not listed, names the patterns your part of the world gives
      if (viv && id === VIVILLON && vivShares().size) out.push({ k: 'vivLocal', ch: kalosCh });
      for (const [up, row] of Object.entries(C.FURFROU_TRIMS || {})) {
        const hates = Object.entries(row || {}).filter(([, to]) => to === id).map(([dn]) => dn);
        if (hates.length) out.push({ k: 'trim', up, hates, ch: kalosCh });
      }
      const spiky = C.PENSION?.SPIKY_PICHU;
      if (spiky?.form === id) out.push({ k: 'spiky', parents: spiky.parents || [], rate: spiky.rate, locked: !G.pensionUnlocked?.() });
      if (C.HORDE?.ONLY?.includes(id)) out.push({ k: 'horde' });
    } catch {}
    return out;
  }
  // A place a stone is found at, with its region when that is another; the region alone for anywhere in it
  const gemPlace = (a) => (a.reg && a.name === '*' ? regionName(a.reg) : a.reg && a.reg !== curRegion() ? `${regionName(a.reg)} · ${tr(a.name)}` : tr(a.name));
  // The text of a source kalosHow adds; howMethodText falls back to it
  function dexMethodText(h) {
    const t = T(), stone = () => tr(itemName(h.gem)), name = (o) => rawName(o), sky = (k) => (k ? cond(k).name : '');
    const or = lang === 'zh' ? '或' : ' or ', and = lang === 'zh' ? '和' : ' and ';
    switch (h?.k) {
      case 'mega': return t.howMega(name(h.base), stone());
      case 'megaStory': return h.bossId ? t.howMegaBoss(stone(), `${placeName(h.ch)} · ${tr(h.s.name)}`, name(h.bossId)) : t.howMegaStory(stone(), `${placeName(h.ch)} · ${tr(h.s.name)}`);
      case 'megaUnder': return t.howMegaUnder(stone());
      case 'megaDrop': {
        const pct = (p) => Math.round(p * 1000) / 10, horde = hordeOdds(h.rate);
        return t.howMegaDrop(stone(), h.fam.map(name).join(or), h.at.map(gemPlace).join(' / '), sky(h.when), pct(h.rate), horde && pct(horde), hordeSize());
      }
      case 'megaSpot': return t.howMegaSpot(stone(), gemPlace(h.at), h.team.map(name).join(and), sky(h.when)) + (h.waiting ? ` · ${t.howMegaWaiting(gemPlace(h.at))}` : '');
      case 'megaRank': return t.howMegaRank(stone(), name(h.base), h.rank);
      case 'megaTower': return t.howMegaTower(stone(), h.floor, h.shiny, h.top);
      case 'megaNurse': return t.howMegaNurse(stone(), name(h.base), h.need, h.have, h.shinyHave);
      case 'megaHatch': return t.howMegaHatch(stone(), name(h.base));
      case 'megaPush': return t.howMegaPush(stone(), h.have, h.need);
      case 'megaRaid': {
        const where = [h.ch != null ? placeName(h.ch) : '', tr(h.place || '')].filter(Boolean).join(' · ');
        return h.trainer ? t.howMegaTrainer(where, sky(h.when), tr(h.trainer), name(h.mega), stone(), h.shiny, h.sure) : t.howMegaRaid(where, sky(h.when), stone());
      }
      case 'megaLegend': return t.howMegaLegend(name(h.base), cxPct(h.id, false), NS.CONFIG.MEGA_RAID?.PITY) + (h.week ? ` · ${t.howWeek}` : '');
      case 'chroma': return h.of != null ? t.howChromaOf(name(h.of)) : t.howChroma;
      case 'chromaMega': return t.howChromaMega;
      case 'chromaWb': return t.howChromaWb(cxPct(), h.got);
      case 'cells': return t.howCells(h.owns.map(name).join(lang === 'zh' ? '和' : ' and '), h.have, h.need);
      case 'viv': return t.howVivHere(name(665), pctText(h.share), t.vivTiers[h.tier] || '');
      case 'vivAway': return t.howVivAway;
      case 'vivLocal': return t.howVivLocal(name(665), vivLocalText());
      case 'vivGift': return t.howVivGift(pctText(h.rate), h.sure, h.n);
      case 'vivSet': return t.howVivSet(h.need, h.have);
      case 'raidForm': return t.howRaidForm(name(h.form));
      // In the panel's own language, from the game's stat keys (its LIKES/FLAVOR labels follow the game's language)
      case 'trim': return t.howTrim(t.btTastes[h.up] || h.up, h.hates.map((k) => t.btTastes[k] || k).join(or));
      case 'spiky': return t.howSpiky(h.parents.map(name).join(' / '), Math.round((+h.rate || 0) * 1000) / 10);
      case 'horde': return t.howHorde;
      default: return null;
    }
  }
  const pendingQueue = () => queue.filter((e) => !isDone(e));
  const qKey = (e) => (e.gem ? `${e.gem}${e.shiny ? '*' : ''}:${e.reg}` : e.cx ? `cx:${e.id}${e.cap ? ':cap' : ''}` : e.id + ':' + e.reg);
  // An entry's spots: where a Mega Stone drops, where a roamer is, where a species is met (huntSpots); a ✦ step has none
  const entrySpots = (e) => (!regionOpen(e.reg) || e.cx ? [] : e.gem ? stoneSpots(e.gem, e.reg) : isRoamer(e.id) ? roamSpots(e.id) : huntSpots(e.id, e.reg));
  // An entry's name, and a target's: a Mega Stone by its own, the shiny one marked; a ✦ step by its shiny legend, a
  // capture step by its boss
  const qName = (e) => (e.gem ? (e.shiny ? T().stoneShinyName(tr(itemName(e.gem))) : tr(itemName(e.gem))) : e.cx && !e.cap ? T().cxName(rawName(cxFoe(e.id))) : rawName(e.id));
  const targetName = (id) => qName({ id, gem: queueGem(id) });
  const skipUntil = new Map();   // `${id}:${ch}` -> time; set when a chapter keeps giving runs without the target
  // Battles one run costs when it replays `upto` battles in: the extra steps after the target and the restart itself
  const runCost = (upto) => upto + (extraMin + extraMax) / 2 + 1;
  const spotRate = (s) => (s?.on ? s.exp / runCost(s.upto) : 0);
  // For display, a spot that is off gives its rate while its conditions hold; the berry note stays with spots on now,
  // since the game reports the share of an entry it leaves out without the berries
  const shownRate = (s) => (s?.on ? spotRate(s) : s?.offExp > 0 ? s.offExp / runCost(s.offUpto) : 0);
  // How many battles one comes in, none when it has no rate
  const rateEvery = (s) => { const r = shownRate(s); return r > 0 ? Math.max(1, Math.round(1 / r)) : null; };
  const rateText = (s) => { const n = rateEvery(s); return n ? ' · ' + T().qRate(n, s.on && !s.st && !s.ph && berryOn(regionOfCh(s.ch))) : ''; };
  // Of the chapters where a queued Pokémon can be caught now, go where it comes most often per battle played, or for a
  // stone where its drop is rolled most often (rolls, hordes counted).
  // Other queued Pokémon the same runs meet count half, as long as the first one keeps at least half its best
  // rate there; the current chapter stays unless another is more than 10% better.
  function pickSpot(spots, others, curCh) {
    const gain = (s) => s.rolls ?? s.exp;
    const scored = spots.map((s) => {
      let upto = s.upto, val = gain(s);
      for (const list of others) {
        const o = list.find((x) => x.ch === s.ch);
        if (o) { upto = Math.max(upto, o.upto); val += gain(o) / 2; }
      }
      const cost = runCost(upto);
      return { s, lead: gain(s) / cost, all: val / cost };
    });
    const top = Math.max(...scored.map((x) => x.lead));
    const fit = scored.filter((x) => x.lead >= top / 2).sort((a, b) => b.all - a.all || a.s.ch - b.s.ch);
    const here = fit.find((x) => x.s.ch === curCh);
    return (here && here.all >= fit[0].all * 0.9 ? here : fit[0]).s;
  }
  // The queue sorted with the planner's own rate/overlap choice, then grouped by destination: the current region and
  // chapter first. Entry regions and equal-destination order stay; unavailable sources go last in their region.
  function sortedQueue() {
    normQueue();
    const groups = new Map(), done = [], here = curRegion(), curCh = ADV().chapter;
    for (const e of queue) {
      if (isDone(e)) { done.push(e); continue; }
      const spots = entrySpots(e);
      if (!groups.has(e.reg)) groups.set(e.reg, []);
      groups.get(e.reg).push({ e, spots, on: spots.filter((s) => s.on), ch: Infinity });
    }
    const ordered = [];
    const regions = [...groups.keys()].sort((a, b) => Number(b === here) - Number(a === here));
    for (const reg of regions) {
      const rows = groups.get(reg);
      for (const r of rows) {
        if (r.on.length) r.ch = pickSpot(r.on, rows.filter((o) => o !== r).map((o) => o.on), curCh).ch;
        else if (r.spots.length) r.ch = Math.min(...r.spots.map((s) => s.ch));
      }
      rows.sort((a, b) => Number(b.ch === curCh) - Number(a.ch === curCh) || a.ch - b.ch);
      for (const r of rows) ordered.push(r.e);
    }
    return ordered.concat(done);
  }
  // Two entries for the same thing to get: a stone of a kind, a ✦ step or a species
  const sameEntry = (a, b) => (a.gem || b.gem ? a.gem === b.gem && !a.shiny === !b.shiny : a.id === b.id && !a.cx === !b.cx && !a.cap === !b.cap);
  // Sort (the queue's button): the whole queue by place. Returns its undo: the former order for the entries still there
  // (as they are by then, with their marks), one added since staying right after the entry it follows
  function sortQueue() {
    if (!NS || !ADV()) return null;
    const was = queue;
    queue = sortedQueue();
    saveQueue(); // Cancel a delayed move chosen for the old priority order.
    return () => {
      const out = was.map((e) => queue.find((x) => sameEntry(x, e))).filter(Boolean);
      queue.forEach((e, i) => { if (!out.includes(e)) out.splice(i ? out.indexOf(queue[i - 1]) + 1 : 0, 0, e); });
      queue = out;
      saveQueue();
    };
  }
  // Takes the entry at qi out. Returns its undo: back right after the nearest entry it followed that is still there, else
  // at the top; nothing when it is in the queue again
  function removeQueued(qi) {
    const e = queue[qi], ahead = queue.slice(0, qi).reverse();
    queue = queue.filter((x) => x !== e);
    saveQueue();
    return () => {
      if (queue.some((x) => sameEntry(x, e))) return;
      const prev = ahead.map((a) => queue.findIndex((x) => sameEntry(x, a))).find((i) => i >= 0) ?? -1;
      queue.splice(prev + 1, 0, e);
      saveQueue();
    };
  }
  // New entries (in the queue already) go where sorting would put them, the rest kept in your order, dragged or not:
  // each right after the entry sorting puts just before it, else right before the first one after it. A queue never
  // dragged comes out sorted, as before.
  function placeNew(fresh) {
    const sorted = sortedQueue(), isNew = new Set(fresh), out = queue.filter((e) => !isNew.has(e));
    sorted.forEach((e, i) => {
      if (!isNew.has(e)) return;
      const next = sorted.slice(i + 1).find((x) => !isNew.has(x));
      out.splice(i ? out.indexOf(sorted[i - 1]) + 1 : next ? out.indexOf(next) : out.length, 0, e);
    });
    queue = out;
    saveQueue();
  }

  // The first entry, in queue order, that can be caught somewhere right now, in any region you can enter: of the
  // Pokémon, or (stones) of the Mega Stones, in its chapter's Mega Raid while that is up for it, else where it drops.
  // The game swaps wallets and teams only across the two sides of an unfinished new-region expedition (S.link).
  function queuePlan(stones = false) {
    const entries = pendingQueue().filter((e) => !!e.gem === stones && regionOpen(e.reg));
    const idx = new Map();   // qKey -> spots
    if (!entries.length) return { entries, idx, pick: null };
    for (const e of entries) idx.set(qKey(e), entrySpots(e));
    // The game's auto capture only gates regular encounters; it always throws at a roamer or in a legend zone, and a
    // stone drops whether a ball is thrown or not
    const capOn = ADV().capture?.on !== false;
    const live = (e) => (capOn || isRoamer(e.id) || e.gem ? idx.get(qKey(e)).filter((r) => r.on && !((skipUntil.get(e.id + ':' + r.ch) || 0) > Date.now())) : []);
    let rest = null;
    for (const e of entries) {
      // A ✦ or capture step goes while the game holds it open (cxPick)
      if (e.cx) { const cx = cxPick(e); if (cx) return { entries, idx, pick: cx }; continue; }
      const raid = raidPick(e);
      if (raid) return { entries, idx, pick: raid };
      const { id, reg } = e, spots = live(e);
      if (!e.gem && zoneInfo(id)?.open) return { entries, idx, pick: { id, reg, ch: null, ph: null, zone: zoneFor(id).id } };
      if (!spots.length) {
        if (isRoamer(id) && roamLanding(id)) return { entries, idx, pick: { id, reg, ch: null, ph: null, zone: null } };
        continue;
      }
      const spot = pickSpot(spots, entries.filter((o) => o !== e).map(live), ADV().chapter);
      const pick = { id, reg, ch: spot.ch, ph: spot.ph || null, zone: null, chance: spot.chance ?? 1, ...(e.gem && { gem: e.gem, ...(e.shiny && { shiny: true }) }) };
      // A spot's stone resting between tries (spotRests) lets the entries after it go first, in a chapter on its side;
      // with none, it is the pick
      if (!(e.gem && spotRests(e.gem)) && (!rest || sameSide(pick.ch, rest.ch))) return { entries, idx, pick };
      rest ||= pick;
    }
    return { entries, idx, pick: rest };
  }
  // Use the same capture eligibility as the planner, including when a delayed replay is rechecked.
  function queueTargetsIn(plan, ch) {
    const capOn = ADV().capture?.on !== false;
    return new Set(plan.entries.filter((e) => (capOn || isRoamer(e.id) || e.gem) && (plan.idx.get(qKey(e)) || []).some((r) => r.ch === ch && r.on)).map((e) => e.id));
  }
  // The queue's targets in a chapter, its Pokémon and its stones alike: what a run there is played out for
  const queueTargetsHere = (ch) => new Set([...queueTargetsIn(queuePlan(), ch), ...queueTargetsIn(queuePlan(true), ch)]);
  // Where a plan's pick stands in the queue
  const queueAt = (p) => queue.findIndex((e) => (p.gem ? e.gem === p.gem && !!e.shiny === !!p.shiny : p.cx ? !!e.cx && e.id === p.id && !e.cap === !p.cap : !e.gem && !e.cx && e.id === p.id && e.reg === p.reg));

