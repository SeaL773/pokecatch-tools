  // Every species battle n can be where steering can still put it, with the draw berries eaten for it (draws): on this
  // run, or on a fresh run of any chapter steering uses, at a step a restart can still give n (reach). Each species keeps
  // its best place: in reach, the one ball holding, then the larger share; places counts those in reach. Worked out once
  // a pass (shinyPass), whoever asks: the list's rows, the berry switch and steering.
  function shinyOptions(n, mult = 1, draws = []) {
    if (!shinyPass) return withShiny(() => shinyOptions(n, mult, draws));
    const key = `${n}|${mult}|${draws.join()}`;
    if (shinyPass.options.has(key)) return shinyPass.options.get(key);
    const adv = ADV(), out = new Map(), d = n - wildAfterMove();
    const score = (x) => (x.reach ? 4 : 0) + (x.ok ? 2 : x.berry ? 1 : 0);
    const add = (entries, place) => {
      for (const e of entries) {
        if (e.veiled) continue;
        const x = { ...e, ...place }, b = out.get(e.id), places = (b?.places || 0) + (place.reach ? 1 : 0);
        if (!b || score(x) > score(b) || (score(x) === score(b) && x.p > b.p + 1e-9)) out.set(e.id, { ...x, places });
        else b.places = places;
      }
    };
    const at = adv && !special(adv) ? numberedAhead(adv).find((x) => x.n === n) : null;
    if (at && shinyAt(n, regionOfCh(adv.chapter), mult)) add(landEntries(adv.nodes[at.i], adv.chapter, n, draws), { ch: adv.chapter, stay: at.i, reach: true });
    for (const ch of shinyPass.chapters ??= landChapters(null)) {
      if (!shinyAt(n, regionOfCh(ch), mult)) continue;
      if (!shinyPass.routes.has(ch)) shinyPass.routes.set(ch, freshWilds(ch));
      const list = shinyPass.routes.get(ch);
      list.forEach((w, k) => {
        if (k && list[k - 1].step === w.step) return;
        let to = k;
        while (list[to + 1]?.step === w.step) to++;
        add(landEntries(null, ch, n, draws, w), { ch, step: w.step, from: k, to, reach: k <= d });
      });
    }
    const opts = [...out.values()];
    shinyPass.options.set(key, opts);
    return opts;
  }
  // ---------- What a shiny can be later ----------
  // The game draws a wild battle's species as the battle starts, from its step's table as the game's clock has it then:
  // the time of day and the step's weather that hour (drawn from a fixed seed, so known ahead) change the table, and so
  // the species the battle's fixed roll lands on, while day and night routes and rooms open only at low tide change
  // which steps a fresh run holds. So the draws are made again at each moment of the next 24 hours where one of those
  // changes (changeTimes), on the game's clock: Game.setClock, put back before anything else runs, and only while the
  // game has not set its clock itself (as it does catching up). The berries battle n meets there are those working now
  // that last until then, and a moment one runs out is one more change (drawBoosts); a battle shiny only by the shiny
  // berry working now is drawn only until it runs out, another such moment, and its one ball counts a capture berry
  // working now only while that lasts. In a chapter, a moment whose time of
  // day, tide, step weathers and berries match one made already gives the same, and one matching now what shinyOptions
  // gives. Two tables the game reads off the real clock instead: past a change of season, a step whose habitat changes
  // with the seasons is left out, and past midnight in Paris so is the Friend Safari, which keeps only the species of
  // the game's day's type (Adventure.safariType); so is this run's step once a roamer in its chapter moves on (its
  // weather goes with it). Each species in reach keeps, of its places, the earliest stretch of moments in a row giving it
  // there that battle n can be fought in (spanOf): when it starts and ends (until: null past the 24 hours; the shiny
  // there running out ends it too), and what differs there from now: the time of day, the step's weather ('clear' for
  // none) or the tide. A step's draw is kept while what it reads stays (laterKey: the battle, the berries eaten, the
  // chapters unlocked, the gifts, the region, a link, Pokédex registrations under a Pokédex berry, the game's day and
  // season), and each step's weather at a moment while routeWorld does, so a new minute only looks the draws up again;
  // draws and result are kept for the last few battles asked about (LATER_KEEP), as the panel and steering may each ask
  // about another. Drawing a battle for the first time takes longer than a page may stand still, so the work comes in
  // steps (laterSteps), with the game's clock back between two: steering takes them at once, the panel a few at a time
  // (shinyWork), showing what is known meanwhile (laterReady).
  // A stretch battle n can be fought in lasts a minute at least, and as long as the battles up to it after a move there
  // take at the recent pace: a shorter one, as between two berries eaten together running out a moment apart, cannot be
  // landed
  const laterMemo = new Map(), LATER_KEEP = 6, LATER_MIN = 60e3;
  let laterWx = { key: '', at: new Map() };   // each chapter's step weathers at a moment, by the moment
  // While the game's clock is not its own to set (catching up, a copy of the save), nothing is drawn ahead
  function laterHeld() {
    const G = NS.Game, catchUp = NS.CatchUp;
    return !ADV() || G.inSandbox?.() || catchUp?.busy || catchUp?.pending || Math.abs(G.now() - G.time()) > 1000;
  }
  const gameDay = () => { try { return NS.Underground.dayKey(NS.Game.time()); } catch { return ''; } };
  function laterKey(n) {
    const S = NS.Game.S, adv = ADV();
    const buffs = Object.entries(S.buffs || {}).filter(([, b]) => b?.until > NS.Game.time()).map(([f, b]) => `${f}:${b.key}:${b.side || ''}`).join();
    return [trainerKey(), n, adv.unlocked | 0, curRegion(), buffs, JSON.stringify([S.link, adv.gifts, S.buffs?.roam]), shinyDrawKey(berryMult('dex', curRegion()) > 1), gameDay(), NS.DAYTIME?.season?.()?.key].join('|');
  }
  // Whether battle n's draws ahead are made, so that shinyLater only looks them up
  function laterReady(n, mult) {
    if (laterHeld()) return true;
    const memo = laterMemo.get(n);
    return !!memo?.done.has(mult) && memo.drawKey === laterKey(n);
  }
  function shinyLater(n, mult = 1) {
    if (!shinyPass) return withShiny(() => shinyLater(n, mult));
    const steps = laterSteps(n, mult);
    for (;;) { const s = steps.next(); if (s.done) return s.value; }
  }
  function* laterSteps(n, mult) {
    if (laterHeld()) return [];
    const G = NS.Game, S = G.S, adv = ADV(), nodes = adv.nodes, CH = NS.STORY.CHAPTERS;
    const now = gameNow(), d = n - wildAfterMove(), at = !special(adv) ? numberedAhead(adv).find((x) => x.n === n) : null;
    const today = gameDay(), drawKey = laterKey(n), world = routeWorld();
    const key = [drawKey, world, mult, Math.floor(now / 60000), d, at?.i ?? '', JSON.stringify(S.buffs || {}), bagKey()].join('|');
    let memo = laterMemo.get(n);
    if (memo?.key === key && memo.nodes === nodes) return memo.val;
    if (memo?.drawKey !== drawKey) memo = { drawKey, drawn: new Map(), done: new Set() };
    laterMemo.delete(n); laterMemo.set(n, memo);
    while (laterMemo.size > LATER_KEEP) laterMemo.delete(laterMemo.keys().next().value);
    const shinyEnd = (reg) => (shinyBare(n, reg, mult) ? Infinity : now + berryLeft('shiny', reg));
    const ends = [...DRAW_FAMILIES.map((f) => berryLeft(f, curRegion())), shinyEnd(curRegion()) - now].filter((ms) => ms > 0 && ms <= AHEAD).map((ms) => now + ms);
    const drawn = memo.drawn, times = [...new Set([...changeTimes(now), ...ends])].sort((a, b) => a - b);
    let seasonEnd = Infinity, dayEnd = now;
    try { seasonEnd = NS.DAYTIME.seasonUntil(now); } catch {}
    // The game's day turns at midnight in Paris (Underground.dayKey's), on one of the weather hours
    try { dayEnd = times.find((t) => NS.Underground.dayKey(t) !== today) ?? Infinity; } catch {}
    const seasons = new Set((NS.DAYTIME?.SEASONS || []).map((s) => s.key));
    const seasonal = (node) => {
      try {
        const h = NS.HABITATS?.[NS.Adventure.habitatKey(node)];
        return !!h && Object.entries(h).some(([k, tbl]) => seasons.has(k) || Object.keys(tbl || {}).some((id) => NS.FORMS?.seasonOf?.(+id)));
      } catch { return false; }
    };
    const isSafari = (node) => { try { return !!NS.Adventure.isSafari?.(node); } catch { return false; } };
    // Until when a step can be drawn ahead: the season's end for one whose habitat changes with the seasons (and this
    // run's special step), the day's end for the Safari
    const stopOf = (node, special = false) => Math.min(special || seasonal(node) ? seasonEnd : Infinity, isSafari(node) ? dayEnd : Infinity);
    const wx = (node) => { try { return NS.WEATHER.current(node) || ''; } catch { return ''; } };
    if (laterWx.key !== world) laterWx = { key: world, at: new Map() };
    const wxAt = laterWx.at;
    for (const t of wxAt.keys()) if (t <= now) wxAt.delete(t);
    // The weathers of a place's steps at time t; now's, and this run's step's, are read each time
    const wxOf = (p, t) => {
      if (t == null || p.stay != null) return p.nodes.map(wx);
      let by = wxAt.get(t);
      if (!by) wxAt.set(t, by = new Map());
      if (!by.has(p.ch)) by.set(p.ch, p.nodes.map(wx));
      return by.get(p.ch);
    };
    const tide = (t) => { try { return NS.STORY.lowTide(t) ? 'tide-low' : 'tide-high'; } catch { return ''; } };
    // A step's draw with the berries bm sets, kept by its key (none for this run's step)
    const draw = (node, ch, k, bm) => {
      if (k && drawn.has(k)) return drawn.get(k);
      let r = null;
      try { r = previewWild(node, ch, n, bm, true); } catch {}
      const out = (r?.entries || []).filter((e) => !veiledOn(node, e.id));
      if (k) drawn.set(k, out);
      return out;
    };
    const roamUntil = new Map();
    for (const r of roamList()) { const ch = r.caught ? null : roamChapter(r.id); if (ch != null) roamUntil.set(ch, r.at.until); }
    // Fresh runs of the chapters steering uses, and this run where n falls on it
    const places = [];
    for (let ch = 0; ch <= (adv.unlocked | 0) && ch < CH.length; ch++) {
      const c = CH[ch], reg = regionOfCh(ch);
      if (!c || c.league || !regionOpen(reg) || roamUntil.has(ch) || !shinyAt(n, reg, mult)) continue;
      const routes = (c.steps || []).filter((s) => s.kind === 'route');
      if (!routes.some((s) => +s.wild > 0)) continue;
      const nodes = routes.map((step, i) => routeNode(ch, { step, i, len: routes.length }));
      places.push({ ch, nodes, tides: routes.some((s) => s.tides || s.tide), stop: nodes.map((node) => stopOf(node)), until: shinyEnd(reg) });
    }
    if (at && shinyAt(n, regionOfCh(adv.chapter), mult)) {
      const node = adv.nodes[at.i];
      places.push({ ch: adv.chapter, nodes: [node], tides: false, stop: [stopOf(node, !!node?.special)], stay: at.i, until: Math.min(roamUntil.get(adv.chapter) ?? Infinity, shinyEnd(regionOfCh(adv.chapter))) });
    }
    // What a place's draws depend on at time t (now when null): the time of day, the tide where a step waits for one,
    // each step's weather, and the draw berries battle n meets there (bm, bk as text)
    const stateOf = (p, t) => {
      const bm = drawBoosts(n, regionOfCh(p.ch), [], t == null ? 0 : t - now);
      return { ph: phaseAt(t), tide: p.tides ? tide(t ?? now) : '', wx: wxOf(p, t), bm, bk: `${bm.rare}:${bm.dex}` };
    };
    // Which steps are past their stop at t, as text
    const pastOf = (p, t) => p.stop.map((x) => (t >= x ? 1 : 0)).join('');
    const sigOf = (s, past) => [s.ph, s.tide, s.wx.join(','), s.bk, past].join('|');
    // A step whose time of day, tide, weather and berries are those now is numbered and drawn as shinyOptions has it: left
    // out
    const runDraws = (p, t, s) => {
      const same = (i) => s.ph === p.s0.ph && s.tide === p.s0.tide && s.wx[i] === p.s0.wx[i] && s.bk === p.s0.bk;
      if (p.stay != null) return t >= p.stop[0] || same(0) ? [] : [{ i: 0, entries: draw(p.nodes[0], p.ch, null, s.bm) }];
      const list = freshWilds(p.ch, t), out = [];
      list.forEach((w, k) => {
        if ((k && list[k - 1].step === w.step) || k > d || t >= p.stop[w.i] || same(w.i)) return;
        let to = k;
        while (list[to + 1]?.step === w.step) to++;
        out.push({ i: w.i, step: w.step, from: k, to, entries: draw(p.nodes[w.i], p.ch, `${p.ch}|${w.i}|${s.ph}|${s.wx[w.i]}|${s.bk}`, s.bm) });
      });
      return out;
    };
    for (const p of places) { p.s0 = stateOf(p, null); p.sig0 = sigOf(p.s0, pastOf(p, now)); p.made = new Map(); }
    for (const [w, t] of times.entries()) {
      yield;
      G.setClock(t);
      try {
        for (const p of places) {
          if (t >= (p.until ?? Infinity)) continue;
          const s = stateOf(p, t), sig = sigOf(s, pastOf(p, t));
          if (sig === p.sig0) continue;
          let m = p.made.get(sig);
          if (!m) p.made.set(sig, m = { s, wins: [], steps: runDraws(p, t, s) });
          m.wins.push(w);
        }
      } finally { G.setClock(null); }
    }
    // Each species at each place: the moments that give it, each with its state and draw there
    const found = new Map();
    for (const p of places) {
      for (const m of p.made.values()) {
        for (const st of m.steps) {
          for (const e of st.entries) {
            const k = `${e.id}|${p.ch}|${p.stay != null ? 'run' : st.i}`;
            let f = found.get(k);
            if (!f) found.set(k, f = { id: e.id, place: p, i: st.i, wins: new Map() });
            for (const w of m.wins) f.wins.set(w, { s: m.s, p: e.p, step: st.step, from: st.from, to: st.to });
          }
        }
      }
    }
    // Its first stretch of moments in a row there long enough for battle n (LATER_MIN), with the state at its start
    const pace = pacePerHour();
    const spanOf = (f) => {
      const ws = [...f.wins.keys()].sort((a, b) => a - b);
      for (let i = 0, j = 0; i < ws.length; i = j + 1) {
        for (j = i; ws[j + 1] === ws[j] + 1; j++);
        const x = f.wins.get(ws[i]), at = times[ws[i]], end = Math.min(ws[j] + 1 < times.length ? times[ws[j] + 1] : Infinity, f.place.until ?? Infinity);
        if (end - at >= Math.max(LATER_MIN, pace ? ((x.from ?? 0) + 1) / pace * HOUR : 0)) return { ...x, at, until: end < Infinity ? end : null };
      }
      return null;
    };
    const keysOf = (f, s) => {
      const s0 = f.place.s0, out = [];
      if (s.ph !== s0.ph) out.push(NS.DAYTIME.PHASES?.[s.ph]?.key);
      if (s.wx[f.i] !== s0.wx[f.i]) out.push(s.wx[f.i] || 'clear');
      if (s.tide !== s0.tide) out.push(s.tide);
      return out.filter(Boolean);
    };
    const best = new Map(), odds = new Map(), sc = (x) => (x.ok ? 2 : x.berry ? 1 : 0);
    for (const f of found.values()) {
      const x = spanOf(f);
      if (!x) continue;
      const ch = f.place.ch, reg = regionOfCh(ch), at = x.at, ok = `${f.id}|${reg}|${captureAt(n, reg, at)}`;
      if (!odds.has(ok)) odds.set(ok, catchOdds(f.id, n, reg, landEats(reg), at));
      const o = { id: f.id, p: x.p, ch, step: x.step, from: x.from, to: x.to, stay: f.place.stay, reach: true, at, until: x.until, keys: keysOf(f, x.s), ...odds.get(ok) };
      const b = best.get(f.id);
      if (!b || o.at < b.at || (o.at === b.at && (sc(o) > sc(b) || (sc(o) === sc(b) && o.p > b.p + 1e-9)))) best.set(f.id, { ...o, places: (b?.places || 0) + 1 });
      else b.places++;
    }
    const val = [...best.values()];
    Object.assign(memo, { key, nodes, val });
    memo.done.add(mult);
    return val;
  }
  // What a battle can be, one row per evolution line: the stage to catch (the earliest, in reach, the one ball holding,
  // the larger share, then the lower stage), with the line's target number, its best guide recommendation, whether
  // that stage is one the game ranks Rare or above (rare), one the wild rarely gives (scarce: its best share) or a
  // special form (form: the species it is a form of), and the Megas it becomes (mega)
  function shinyLines(opts) {
    const score = (x) => (x.reach ? 4 : 0) + (x.ok ? 2 : x.berry ? 1 : 0), time = (x) => x.at ?? 0;
    const best = new Map(), target = new Map(), rec = new Map();
    for (const o of opts) {
      const base = lineBase(o.id), b = best.get(base);
      if (!b || time(o) < time(b) || (time(o) === time(b) && (score(o) > score(b) || (score(o) === score(b) && (o.p > b.p + 1e-9 || (o.p > b.p - 1e-9 && lineDepth(o.id) < lineDepth(b.id))))))) best.set(base, { ...o, base });
    }
    [...shinyPicks].forEach((id, i) => { const b = lineBase(id); if (!target.has(b)) target.set(b, i); });
    try { for (const r of shinyRecs()) { const b = lineBase(r.target); if (!rec.has(b)) rec.set(b, r); } } catch {}
    return [...best.values()].map((x) => ({ ...x, target: target.has(x.base) ? target.get(x.base) : null, rec: rec.get(x.base) || null, rare: rareTier(x.id), scarce: scarceShare(x.id), form: formOf(x.id), mega: megaReach(x.id) }));
  }
  // The game's own rarity tiers: Rare, Legendary and Unique, those it gives an Ultra or Master Ball
  const rareTier = (id) => { try { return ['rare', 'legendary', 'unique'].includes(NS.Game.tierOf(id)?.key); } catch { return false; } };
  // A Pokémon the wild rarely gives: under SCARCE percent of the encounters wherever the game's tables meet it, or a stage
  // before it, the game's own cut for a rare encounter as its rarity tier counts it. A form goes by its own line when the
  // tables hold any of it (a Flabébé's flower), by its species' line when the draw makes it (a female, a Vivillon's
  // pattern). Its best share, 0 when no table holds it; null when it is met more often, or with no tables to tell.
  // Legendaries rank apart.
  const SCARCE = 5;
  let wildBest = null;
  function scarceShare(id) {
    const H = NS.HABITATS;
    if (!wildBest || wildBest.H !== H) {
      // Each habitat's base table and each of its conditions' merged into it, quest tables aside; a form on its own
      const map = new Map();
      for (const h of Object.values(H || {})) {
        const base = h?.base || {};
        const tables = [base, ...Object.entries(h || {}).filter(([k]) => k !== 'base' && k !== 'lv' && !k.startsWith('quest:')).map(([, v]) => ({ ...base, ...v }))];
        for (const tb of tables) {
          const sum = Object.values(tb).reduce((s, w) => s + (+w > 0 ? +w : 0), 0);
          if (sum > 0) for (const [k, w] of Object.entries(tb)) if (+w > 0) map.set(+k, Math.max(map.get(+k) || 0, 100 * w / sum));
        }
      }
      wildBest = { H, map };
    }
    const dex = NS.Game.DEX?.[id];
    if (!wildBest.map.size || !dex || dex.legendary || dex.mythical) return null;
    const line = (k0) => { const out = [k0]; for (let l = evoLink(k0), k = 0; l && k < 4; l = evoLink(l.from), k++) out.push(l.from); return out; };
    let ids = line(id);
    if (!ids.some((k) => wildBest.map.has(k))) {
      let b = id;
      try { b = NS.FORMS?.baseOf?.(id) ?? id; } catch {}
      if (b !== id) ids = line(b);
    }
    const s = Math.max(...ids.map((k) => wildBest.map.get(k) || 0));
    return s < SCARCE ? s : null;
  }
  // A form of another species (a Basculin's stripes, a Flabébé's flower, a Pumpkaboo's size…): the species it is a form
  // of, or null for a Mega and for a female's looks, met as often as a male
  let formList = null;
  function formOf(id) {
    try {
      const b = NS.FORMS?.baseOf?.(id), list = NS.FORMS?.LIST;
      if (b == null || b === id || NS.Game.DEX?.[id]?.mega) return null;
      if (!formList || formList.list !== list) formList = { list, map: new Map((Array.isArray(list) ? list : []).map((e) => [e?.id, e])) };
      return formList.map.get(id)?.female ? null : b;
    } catch { return null; }
  }
  // The Megas a Pokémon becomes, as it is or once evolved (evoLink, as a line's stages run): those the game has a Mega
  // Stone for (MEGA_GEMS), by the species that takes the stone, the nearest first; null when none
  let megaBases = null;
  function megaReach(id) {
    const gems = NS.MEGA_GEMS;
    if (!megaBases || megaBases.gems !== gems) {
      const map = new Map();
      for (const g of Array.isArray(gems) ? gems : []) {
        if (!Number.isInteger(g?.mega)) continue;
        let base = g.mega;
        try { base = NS.FORMS?.baseOf?.(g.mega) ?? g.mega; } catch {}
        if (base !== g.mega) map.set(base, [...(map.get(base) || []), g.mega]);
      }
      megaBases = { gems, map };
    }
    const out = [];
    for (const [base, megas] of megaBases.map) {
      let k = base, d = 0;
      for (let l = evoLink(k); k !== id && l && d < 4; l = evoLink(k)) { k = l.from; d++; }
      if (k === id) out.push({ from: base, megas, d });
    }
    return out.length ? out.sort((a, b) => a.d - b.d || a.from - b.from) : null;
  }
  // A shiny option's Mega title: for each species that takes a stone, the Megas it becomes
  const megaTip = (o) => (o.mega || []).map((x) => T().shOptMega(x.from === o.id ? '' : rawName(x.from), x.megas.map((id) => rawName(id)).join(' / '))).join(' · ');
  // Each region's Shiny Pokédex as the game counts it (Game.shinyDex), as { key, d }, in its order of the regions
  function shinyDexes() {
    const out = [];
    for (const r of NS.STORY.REGIONS || []) {
      if (!Array.isArray(r.dex)) continue;
      let d = null;
      try { d = NS.Game.shinyDex(r.key); } catch {}
      if (d?.all > 0) out.push({ key: r.key, d });
    }
    return out;
  }
  // The region whose Shiny Pokédex a shiny of a species counts in: the one listing its base species, so a regional form
  // counts with its species; legendaries, mythicals and trade-quest Pokémon count in none. By base species, with that
  // region's Shiny Pokédex as it is now.
  function shinyDexBy() {
    const out = new Map();
    for (const { key, d } of shinyDexes()) for (const id of d.ids) out.set(id, { key, d });
    return out;
  }
  // The region a shiny option names: the Shiny Pokédex it counts in, as { key, d (that Shiny Pokédex), got (whether it
  // has the species yet) }; for one counting in none, its region in the game's Pokédex with no d
  function shinyDexOf(id, by) {
    let base = id;
    try { base = NS.FORMS?.baseOf?.(id) ?? id; } catch {}
    const x = by.get(base);
    if (x) {
      let got = false;
      try { got = !!NS.Game.shinyGot(base); } catch {}
      return { ...x, got };
    }
    let key = null;
    try { key = NS.Game.regionOfDex(id) || null; } catch {}
    return key && { key, d: null, got: false };
  }
  // The rows of what battle n can catch, those worth catching first (worth: how many): the pick, the targets in order,
  // the guide's recommendations by rank, then the Rare ones, those the wild rarely gives, special forms, then those that
  // Mega Evolve as they are or once evolved; on a tie, those needing no berry, then those caught now before those caught
  // later. Every other line follows. Past the pick and the targets, all those whose shiny the save lacks come before
  // those it holds, its own or its family's, in either part: the shiny stat bonus grows with the species of a region's
  // Shiny Pokédex, so a second one adds nothing. With later, the lines battle n gives in reach only at another time of
  // day, weather or tide in the next 24 hours join (ahead), each at its earliest moment. Then those only draw berries in
  // the bag give now (drawWorlds), each with the berries it needs (draws), fewest first. A pick steering
  // eats a berry for (landDraw) shows with that berry, and by its way later without one only while no berry gives it.
  // opts holds every option so found.
  function shinyRows(n, mult = 1, later = false) {
    if (!shinyPass) return withShiny(() => shinyRows(n, mult, later));
    const id = choiceFor(n), pick = id == null ? null : lineBase(id), opts = [], lines = [], seen = new Set();
    const take = (list) => { for (const x of list) if (!seen.has(x.base)) { seen.add(x.base); lines.push(x); } };
    const eats = landDraw(n).length ? pick : null;
    let ahead = [], last = [];
    for (const draws of drawWorlds(n)) {
      const o = shinyOptions(n, mult, draws).map((x) => (draws.length ? { ...x, draws } : x));
      opts.push(...o);
      take(shinyLines(o.filter((x) => x.reach && (x.ok || x.berry))));
      if (later && !draws.length) {
        const late = shinyLines(ahead = shinyLater(n, mult).filter((x) => x.ok || x.berry));
        take(late.filter((x) => x.base !== eats)); last = late.filter((x) => x.base === eats);
      }
    }
    take(last);
    const good = (x) => x.target != null || !!x.rec || x.rare || x.scarce != null || x.form != null || !!x.mega || x.base === pick;
    // Past the pick and the targets, a shiny held, its own or its family's, sorts after every one not held
    const heldMemo = new Map(), held = (x) => { if (!heldMemo.has(x)) heldMemo.set(x, shinyHeld(x) ? 1 : 0); return heldMemo.get(x); };
    const rows = lines.sort((a, b) => good(b) - good(a) || (b.base === pick) - (a.base === pick)
      || (a.target ?? 1e9) - (b.target ?? 1e9) || held(a.id) - held(b.id) || (a.rec?.rank ?? 1e9) - (b.rec?.rank ?? 1e9) || b.rare - a.rare
      || (b.scarce != null) - (a.scarce != null) || (b.form != null) - (a.form != null) || !!b.mega - !!a.mega
      || (a.draws?.length || 0) - (b.draws?.length || 0) || (a.at ?? 0) - (b.at ?? 0)
      || b.ok - a.ok || b.p - a.p || a.id - b.id);
    return { rows, opts, ahead, worth: rows.filter(good).length, pick };
  }
  // Why battle n catches nothing where steering can put it, from shinyRows' options: no place makes it shiny ('none'), a
  // restart reaches none in time ('late'), or the one ball misses whatever it can be there, capture berries included ('ball')
  const shinyNoneWhy = (r) => (!r.opts.length ? 'none' : r.opts.some((o) => o.reach) ? 'ball' : 'late');
  // Why battle n lands a target nowhere, over the places steering uses: a route gives it (or will once a berry ruling it
  // out ends), but n is another Pokémon there ('draw') or no shiny in its region ('rate'); every chapter giving it holds
  // a free roamer ('roam'); or no route gives it now ('none')
  function shinyMiss(id, n, mult = 1) {
    const roamAt = new Set(roamList().filter((r) => !r.caught).map((r) => roamChapter(r.id)));
    let why = 'none';
    for (const { key } of NS.STORY.REGIONS || []) {
      if (!key || !regionOpen(key)) continue;
      for (const s of spotIndex(key).get(id) || []) {
        if (!(s.on || s.held) || s.st || s.ph || NS.STORY.CHAPTERS[s.ch]?.league) continue;
        if (roamAt.has(s.ch)) { if (why === 'none') why = 'roam'; }
        else if (!shinyAt(n, key, mult)) why = 'rate';
        else return 'draw';
      }
    }
    return why;
  }

  // ---------- Recommended shinies ----------
  // The PokeCatch Online guide's shiny priority, its "All Endgame" view (EEEEEEEEdison/pokecatch-online-guide: the
  // systems.shiny endgame scores of docs/.vitepress/data/priority-2d.json at bff2cfc, in the order that view ranks
  // them: endgame score, then resource score, then number), as the game's number and endgame score, best first: the
  // SHINY_GUIDE_TOP its page lists.
  const SHINY_GUIDE = '589:100 289:98 530:80 475:80 464:79 248:72 445:69 462:68 609:67 365:66 373:64 409:64 149:62 555:57 130:55 103:54 534:51 45:50 560:50 350:47 214:46 68:43 465:40 59:37 637:32 623:29 376:29 212:29 471:28 620:28 286:28 526:27 625:26 369:26 297:25 448:24 442:23 606:23 389:23 539:22 473:21 76:21 196:20 395:20 521:19 567:19 282:19 476:19 106:19 549:19 579:19 635:19 628:19 181:18 461:17 500:16 260:16 6:16 272:16 556:15 185:15 131:15 598:15 192:14 615:14 584:14 169:14 136:13 423:13 3:12 42301:12 142:12 435:12 254:11 407:11 398:10 614:10 332:10 354:10 470:10 135:10 430:10 359:10 468:9 47903:9 85:9 604:9 553:9 62:8 160:8 80:8 302:8 321:7 230:7 257:7 91:7 157:7 467:6 26:6 279:6';
  const SHINY_GUIDE_TOP = 100, SHINY_REC = 5;   // the guide's longest list; rows a page
  // Species met on a route in an opened region, the only places steering lands a shiny, whether or not the route gives
  // them now (a berry ruling one out for a while does not take it off); kept a minute, while the chapters unlocked, the
  // time of day and the step under way, whose fixed encounter stands in for its chapter's routes (spotIndex), stay
  let routeWildCache = { key: '', ids: new Set() };
  function routeWild() {
    const adv = ADV(), key = [trainerKey(), adv.unlocked, adv.chapter, adv.node, openRegions().join(), NS.DAYTIME?.phase?.().key, Math.floor(gameNow() / 60000)].join('|');
    if (routeWildCache.key === key) return routeWildCache.ids;
    const ids = new Set();
    for (const { key: reg } of NS.STORY.REGIONS || []) {
      if (!reg || !regionOpen(reg)) continue;
      for (const [id, spots] of spotIndex(reg)) if (spots.some((s) => !s.st && !s.ph && !NS.STORY.CHAPTERS[s.ch]?.league)) ids.add(id);
    }
    routeWildCache = { key, ids };
    return ids;
  }
  // The form to catch for a species' shiny: of the species and the lower forms that evolve into it, the one met on a
  // route whose single ball lands most often, the lower form on a tie. The battle number fixes the ball, while each
  // retry draws the stage again, and a wild line shows its stages 70:25:5. null when no route gives any, and for a form
  // no wild battle gives (noHunt): its lower forms evolve into the local one, not into it.
  function shinyForm(id, wild = routeWild()) {
    if (noHunt(id)) return null;
    let best = wild.has(id) ? { id, steps: [], p: catchChance(id, 1) } : null;
    const steps = [];
    for (let link = evoLink(id), n = 0; link && n < 4; link = evoLink(link.from), n++) {
      steps.unshift(link);
      const p = wild.has(link.from) ? catchChance(link.from, 1) : -1;
      if (p >= 0 && p > (best ? best.p : -1) - 1e-12) best = { id: link.from, steps: [...steps], p };
    }
    return best;
  }
  const shinyFormId = (id) => shinyForm(id)?.id ?? id;
  // A target no route gives, kept from before targets took their best form, becomes the lower form a route gives
  function normShinyPicks() {
    if (!shinyPicks.size) return;
    const wild = routeWild();
    let moved = false;
    for (const id of [...shinyPicks]) {
      const form = wild.has(id) ? null : shinyForm(id, wild);
      if (form) { shinyPicks.delete(id); shinyPicks.add(form.id); moved = true; }
    }
    if (moved) store.set('shinyPicks', [...shinyPicks]);
  }
  // The shiny held now (the game's Pokédex: caught, not lost) that stands for a species': its own, else one of its
  // evolution family's, all that share its first form by the game's pre-evolutions (Game.PREVO) or its lower forms: a
  // lower one evolves into it, a higher one breeds the eggs it hatches from, a Mega as the species it Mega Evolves from
  // (the game keeps no pre-evolution for a Mega, and its Pokédex has the species lost once that shiny Mega Evolves).
  // null without.
  let famIndex = null;
  function familyOf(id) {
    const G = NS.Game;
    const root = (i) => {
      let b = i;
      try { if (G.DEX?.[i]?.mega) b = NS.FORMS?.baseOf?.(i) ?? i; } catch {}
      // The family's first form: pre-evolutions (and their family links, as Porygon's) walked from it
      const prevo = G.PREVO || {};
      while (prevo[b]) b = prevo[b].from;
      return b;
    };
    if (!famIndex?.size) {
      famIndex = new Map();
      for (const k of new Set([...Object.keys(G.DEX || {}), ...Object.keys(G.PREVO || {})])) {
        const i = +k;
        if (!Number.isInteger(i) || i <= 0) continue;
        const r = root(i);
        if (!famIndex.has(r)) famIndex.set(r, []);
        famIndex.get(r).push(i);
      }
    }
    return famIndex.get(root(id)) || [];
  }
  function shinyFamilyHeld(id) {
    if (shinyOwned(id)) return id;
    for (let link = evoLink(id), n = 0; link && n < 4; link = evoLink(link.from), n++) if (shinyOwned(link.from)) return link.from;
    return familyOf(id).find((m) => m !== id && shinyOwned(m)) ?? null;
  }
  const shinyHeld = (id) => shinyFamilyHeld(id) != null;
  // What each species evolves into (evoLink), its forms as the game links them
  let evoKidMap = null;
  function evoKids(id) {
    if (!evoKidMap?.size) {
      evoKidMap = new Map();
      for (const k of Object.keys(NS.Game.PREVO || {})) { const l = evoLink(+k); if (l) evoKidMap.set(l.from, [...(evoKidMap.get(l.from) || []), +k]); }
    }
    return evoKidMap.get(id) || [];
  }
  // The most species still missing (left) that one shiny of id fills from there on, along one way it evolves, itself too
  // when it is caught or hatched for it (own)
  function dexPath(id, own, left) {
    let best = [];
    for (const k of evoKids(id)) { const p = dexPath(k, true, left); if (p.length > best.length) best = p; }
    return own && left.has(eggBase(id)) ? [eggBase(id), ...best] : best;
  }
  // Those the shinies you hold (held) evolve into, taken out of the missing ones (left) by take: the nearest stage first,
  // each shiny for one path; none with a rank, as the game evolves no such one
  function dexEvolve(left, held, take) {
    for (const m of held.filter((x) => x.shiny && !(x.rank > 0)).sort((a, b) => lineDepth(b.id) - lineDepth(a.id))) { const p = dexPath(m.id, false, left); if (p.length) take(m.id, p); }
  }
  // The species the opened regions' Shiny Pokédexes lack, all together, without those the shinies you hold evolve into
  function shinyLacks() {
    const left = new Set(shinyDexes().filter((x) => regionOpen(x.key)).flatMap((x) => x.d.ids).filter((id) => !NS.Game.shinyGot(id)));
    if (left.size) dexEvolve(left, heldMons().map((x) => x.m).filter((m) => eggIsId(m.id)), (_, p) => { for (const x of p) left.delete(x); });
    return left;
  }
  // What a Shiny Pokédex still lacks, by the shiny to get for it. A species counts once its shiny was ever yours, so one
  // shiny that evolves fills every stage it goes through. First those you hold that evolve into a missing one
  // ('evolve': dexEvolve), then those a route gives ('wild'), then those a Pokémon you hold lays the egg of ('egg', a
  // shiny parent before another), then the rest ('other'); each kind by how many species one shiny fills (gain), then by
  // its one ball's chance or its egg's. fills holds all of them a row fills, over the shinies it takes (times).
  const SDEX_WAYS = ['evolve', 'wild', 'egg', 'other'];
  function shinyDexPlan(d) {
    const G = NS.Game, left = new Set(d.ids.filter((id) => !G.shinyGot(id))), rows = new Map();
    const path = (id, own) => dexPath(id, own, left);
    const take = (way, id, p, more = {}) => {
      for (const x of p) left.delete(x);
      const r = rows.get(way + id);
      if (r) { r.fills.push(...p); r.times++; } else rows.set(way + id, { way, id, fills: p, gain: p.length, times: 1, odds: 0, ...more });
    };
    const held = left.size ? heldMons().map((x) => x.m).filter((m) => eggIsId(m.id)) : [];
    dexEvolve(left, held, (id, p) => take('evolve', id, p));
    const lines = new Map();
    for (const id of left.size ? routeWild() : []) {
      if (noHunt(id) || !path(id, true).length) continue;
      const b = lineBase(id);
      lines.set(b, [...(lines.get(b) || []), { id, odds: catchChance(id, 1) }]);
    }
    for (const line of lines.values()) {
      for (;;) {
        let best = null;
        for (const x of line) { const p = path(x.id, true); if (p.length && (!best || p.length > best.p.length || (p.length === best.p.length && x.odds > best.x.odds))) best = { x, p }; }
        if (!best) break;
        take('wild', best.x.id, best.p, { odds: best.x.odds });
      }
    }
    if (left.size && G.pensionUnlocked?.()) {
      const st = eggRead(), lay = new Map(), rates = eggRates();
      for (const m of new Map(eggLayers(G.S, held).map((x) => [`${x.id}|${!!x.shiny}`, x])).values()) { const egg = eggSpeciesOf(st, m.id); if (!lay.has(egg) || (m.shiny && !lay.get(egg).shiny)) lay.set(egg, m); }
      for (const [egg, m] of lay) for (let p; (p = path(egg, true)).length;) take('egg', egg, p, { from: m.id, shiny: !!m.shiny, odds: (m.shiny ? Math.max(rates.parent, rates.base) : rates.base) * (st?.boost ?? 1) });
    }
    for (const id of [...left].sort((a, b) => lineDepth(a) - lineDepth(b) || a - b)) if (left.has(id)) take('other', id, path(id, true));
    return [...rows.values()].sort((a, b) => SDEX_WAYS.indexOf(a.way) - SDEX_WAYS.indexOf(b.way) || b.gain - a.gain || b.odds - a.odds || a.id - b.id);
  }
  // The guide's first SHINY_GUIDE_TOP that a route gives, directly or as a lower form, in its order, without those whose
  // shiny the save holds, its own or its family's (shinyHeld). The route part is kept a minute; a shiny caught drops
  // out at once.
  let shinyRecCache = { key: '', list: [] };
  function shinyRecs() {
    const wild = routeWild();
    if (shinyRecCache.key !== routeWildCache.key) {
      const list = [];
      for (const [i, entry] of SHINY_GUIDE.split(' ').slice(0, SHINY_GUIDE_TOP).entries()) {
        const [id, score] = entry.split(':').map(Number), form = shinyForm(id, wild);
        if (form) list.push({ rank: i + 1, target: id, score, ...form });
      }
      shinyRecCache = { key: routeWildCache.key, list };
    }
    return shinyRecCache.list.filter((r) => !shinyHeld(r.target));
  }

