  // ---------- Drop stats (game v0.6.1) ----------
  // What the game's own counters gained since this chapter started here (a League's rooms count as one, as its runs go
  // on through them and a defeat sends them back to the first: dropCh), or since a reset: battles, catches, eggs
  // hatched, prize money (Game.earn), coins, and every item into the bag but those bought (dropShops). Mega Stones never
  // reach the bag: the game keeps each one's [held, used] count in S.mega (g normal, s shiny), and their sum only grows.
  // EXP has no counter: each team member's level and progress is read every tick, with xpForNext for the levels in
  // between, so EXP lost at the level cap does not count, nor EXP over a reading candies were fed in (dropFed). Kept in
  // cc-drops: a reload carries on for the same trainer and chapter. What the Underground brought is no drop of the
  // chapter's: ugRecord tells it at each reading, and the start of each count moves up by as much, so the record needs
  // nothing more; the mining record shows it. Nor is what the daycare's supports brought (penBrought).
  const DROP_COUNTS = ['battles', 'caught', 'hatched', 'earned', 'coinIn'];
  const dropsState = (v) => (v && typeof v === 'object' && typeof v.who === 'string' && Number.isFinite(v.at) && Number.isFinite(v.xp)
    && v.base && typeof v.base === 'object' && v.team && typeof v.team === 'object' ? v : null);
  let drops = dropsState(store.get('drops', null));
  // The chapter drops count for: a League's first room for each of its rooms
  const dropCh = (ch) => { try { return NS.STORY.leagueOf(ch)?.[0] ?? ch; } catch { return ch; } };
  // A purchase is one call in the game: it takes the price and puts the item in the bag, counted in stats.itemIn as a
  // drop is. The shop's price is counted in stats.spent (shop, or candy for EXP Candies), the Battle Tower's Battle
  // Points in S.tower.bpOut; the event shop's shards have no such count, so those gone from S.events.shards stand for
  // it. At each reading what a shop took since the last one (dropSeen) bought the items that came in with it: its
  // costliest first, as many as both allow, so a drop of the same item in between stays a drop.
  const dropShops = () => {
    const C = NS.CONFIG || {}, G = NS.Game;
    const each = (list, price) => (Array.isArray(list) ? list : []).map((e) => ({ id: e.id, price: price(e), n: +e.amount || 1 })).filter((e) => e.price > 0);
    return [
      [(S) => (+S.stats?.spent?.shop || 0) + (+S.stats?.spent?.candy || 0), each(C.SHOP, (e) => { try { return +G.shopPrice(e) || 0; } catch { return 0; } })],
      [(S) => +S.tower?.bpOut || 0, each(C.TOWER?.SHOP, (e) => +e.price || 0)],
      [(S) => -(+S.events?.shards || 0), each((C.EVENT_SHOP || []).filter((e) => e.cost === 'shards'), (e) => +e.price || 0)],
    ];
  };
  // EXP Candies and Rare Candies fed from the bag go to any Pokémon, and the game counts them nowhere: so a reading over
  // which the bag lost one (those come in counted) adds no EXP, and a battle won within the same tick goes uncounted
  // rather than the candies counting. One sold does the same.
  const dropCandies = () => Object.fromEntries([...Object.keys(NS.CONFIG?.EXP_CANDIES || {}), 'rare-candy'].map((k) => [k, heldAny(k)]));
  const dropFed = (seen, now, held) => !!seen?.held && Object.entries(held).some(([k, n]) => (seen.held[k] || 0) + (now.items[k] || 0) - (seen.items[k] || 0) > n);
  let dropSeen = null, dropsWas = null;   // dropsWas: the record a reset put aside, for its undo
  const dropsLess = (base, took) => {
    base.earned += took.earned;
    for (const k of ['items', 'megas']) for (const [id, n] of Object.entries(took[k])) base[k][id] = (base[k][id] || 0) + n;
  };
  // Since v0.6.40 the daycare's supports bring money, berries and candies, counted by the game as drops are. Each works
  // toward a goal of its own (goal, got so far, of: what it brings) as the daycare's clock (tick) goes on, so its
  // progress at two readings tells how often it got there; the berries found are numbered (prep.found), each number with
  // its fixed roll, and so are Jirachi's wishes (S.wish.n), since v0.6.41 one a day of its own, wherever it is; until the
  // game first looks at that, a save from before still counts them at the daycare (prep.wishes). The geodes and eggs they
  // bring are in none of the counts. A support has no goal until the clock first goes on with it there.
  let penSeen = null;
  const wishCount = (S) => Math.max(+S.wish?.n || 0, +S.pension?.prep?.wishes || 0);
  // What wish n gives of these gifts (Game.wishGifts), as the game draws it by their weights
  function wishGift(gifts, n) {
    let roll = NS.Game.fixedRoll('wish', n) * gifts.reduce((sum, g) => sum + g.w, 0);
    return gifts.find((g) => (roll -= g.w) < 0) || gifts[0];
  }
  function penCounts() {
    const S = NS.Game.S, p = S.pension, prep = p?.prep || {}, at = new Map();
    for (const x of eggArr(p?.mons)) if (x?.sup && x.mon) at.set(x.mon.uid, x.goal > 0 ? { of: x.of, at: (+x.got || 0) / x.goal } : { at: 0 });
    return { tick: +p?.tick || 0, away: +prep.away || 0, found: +prep.found || 0, wishes: wishCount(S), at };
  }
  // What they brought between two readings, as { earned, items }; null for nothing
  function penBrought(was, now) {
    const G = NS.Game, P = eggPension(), mons = eggArr(G.S.pension?.mons), span = Math.min(now.tick - was.tick, (+P.OFFLINE_MS || 0) + was.away);
    const times = new Map(mons.flatMap((x) => {
      const a = x?.sup && was.at.get(x.mon?.uid), b = a && x.goal > 0 && now.at.get(x.mon.uid), n = b && (a.of ?? b.of) === b.of ? Math.round(a.at + span / x.goal - b.at) : 0;
      return n > 0 ? [[x, n]] : [];
    }));
    if (!times.size && now.wishes <= was.wishes) return null;
    const out = { earned: 0, items: {} }, add = (id, n) => { out.items[id] = (out.items[id] || 0) + n; };
    G.sandbox({ ...G.S }, () => {
      let found = was.found;
      for (const [x, k] of times) {
        const mon = G.supportKey(x.mon.id) === 'copy' ? G.supportCopy(x) : x.mon, key = mon && G.supportKey(mon.id), rank = mon && G.supportRank(mon);
        if (key === 'money') out.earned += k * G.supportFor(mon.id, rank) * P.SUPPORTS.money.every / 60;
        else if (key === 'sweet') add('rare-candy', k);
        else if (key === 'candy') add(`exp-candy-${P.SUPPORTS.candy.size[rank]}`, k);
        else if (key === 'seek') add(G.supportAim(mon.id), k);
        else if (key === 'find') {
          const ids = Object.keys(P.BERRIES), odds = P.SUPPORTS.find.odds[rank], shiny = G.findShiny(rank);
          for (let i = 0; i < k && found < now.found; i++) {
            let roll = G.fixedRoll('find', ++found) * 100;
            add(roll < shiny ? P.SHINY_BERRY : ids.find((_, j) => (roll -= odds[j]) < 0) || ids[0], 1);
          }
        }
      }
      const wish = now.wishes > was.wishes && G.wishMon();
      if (!wish) return;
      const gift = wishGift(G.wishGifts(G.wishRank(wish)), now.wishes);
      if (gift?.key === 'money') out.earned += gift.n;
      else if (gift && gift.t == null && !['hatch', 'levels', 'egg'].includes(gift.key)) add(gift.key, gift.n);
    });
    return out;
  }
  // What did not come from the chapter since the last reading: the Underground's (ugRecord), and the daycare supports'
  // and the wish's, of theirs no more than the counts rose by; null for nothing
  function dropsTook(now) {
    const who = trainerKey(), was = penSeen?.who === who ? penSeen : null, under = part('expedition log', () => ugRecord(now));
    penSeen = { who, now, ...penCounts() };
    const pen = was && part('daycare log', () => penBrought(was, penSeen));
    if (!pen) return under;
    const took = { earned: under?.earned || 0, items: { ...under?.items }, megas: under?.megas || {} };
    took.earned += Math.min(Math.round(pen.earned), Math.max(0, now.earned - was.now.earned - took.earned));
    for (const [id, n] of Object.entries(pen.items)) {
      const k = Math.min(n, (now.items[id] || 0) - (was.now.items[id] || 0) - (took.items[id] || 0));
      if (k > 0) took.items[id] = (took.items[id] || 0) + k;
    }
    return took;
  }
  function dropCounts() {
    const S = NS.Game.S, st = S.stats || {}, out = { items: {}, megas: {} };
    for (const k of DROP_COUNTS) out[k] = Math.max(0, Math.floor(+st[k] || 0));
    for (const [id, n] of Object.entries(st.itemIn && typeof st.itemIn === 'object' ? st.itemIn : {})) if (+n > 0) out.items[id] = Math.floor(+n);
    // A shiny Mega Stone counts under its key with a trailing *
    for (const [side, mark] of [['g', ''], ['s', '*']]) {
      const held = S.mega?.[side];
      for (const [key, v] of Object.entries(held && typeof held === 'object' ? held : {})) {
        const n = gemSum(v);
        if (n > 0) out.megas[key + mark] = n;
      }
    }
    return out;
  }
  // The EXP one Pokémon took in between two readings: the rest of its old level, the levels between, its new progress
  function xpBetween([lv, xp], m) {
    if (!(m.level > lv || (m.level === lv && m.xp > xp))) return 0;
    let sum = m.xp - xp;
    for (let l = lv; l < m.level; l++) sum += Math.max(0, +NS.Game.xpForNext?.(l, m) || 0);
    return Math.max(0, sum);
  }
  function trackDrops() {
    const adv = ADV(), S = NS.Game.S, who = trainerKey(), before = JSON.stringify(drops), now = dropCounts();
    const took = dropsTook(now), fresh = !drops || drops.who !== who || (!special(adv) && drops.ch !== dropCh(adv.chapter));
    if (took && dropsWas) dropsLess(dropsWas.base, took);
    if (fresh) {
      dropSeen = null;
      // A fresh start waits until the game has played any time away, which belongs to before it
      if (catchUpOwed()) {
        drops = null;
        if (before !== 'null') store.del('drops');
        return;
      }
      drops = { who, ch: special(adv) ? null : dropCh(adv.chapter), at: Date.now(), base: dropCounts(), xp: 0, team: {}, bought: {} };
    }
    // A counter the game started over counts again from nought
    const base = drops.base;
    for (const k of DROP_COUNTS) if (!Number.isFinite(base[k])) base[k] = now[k]; else if (now[k] < base[k]) base[k] = 0;
    for (const k of ['items', 'megas']) {
      if (!base[k] || typeof base[k] !== 'object') base[k] = { ...now[k] };
      for (const [id, n] of Object.entries(base[k])) if (!((now[k][id] || 0) >= n)) base[k][id] = 0;
    }
    if (took && !fresh) dropsLess(base, took);
    // What each shop took since the last reading bought the items that came in with it (dropShops)
    const shops = dropShops(), seen = dropSeen, held = dropCandies();
    const bought = drops.bought && typeof drops.bought === 'object' ? drops.bought : (drops.bought = {});
    dropSeen = { items: now.items, paid: shops.map(([paid]) => paid(S)), held };
    if (seen) {
      const came = {};
      for (const [id, n] of Object.entries(now.items)) if (n > (seen.items[id] || 0)) came[id] = n - (seen.items[id] || 0) - (took?.items[id] || 0);
      shops.forEach(([, list], i) => {
        let left = dropSeen.paid[i] - seen.paid[i];
        for (const e of list.filter((e) => came[e.id] >= e.n).sort((a, b) => b.price - a.price)) {
          const k = Math.min(Math.floor(left / e.price), Math.floor(came[e.id] / e.n));
          if (k > 0) { bought[e.id] = (bought[e.id] || 0) + k * e.n; came[e.id] -= k * e.n; left -= k * e.price; }
        }
      });
    }
    // The team fighting (the road's, as the game gives battles' EXP); a member that joins it counts from its first
    // reading
    const mons = new Map((S.mons || []).map((m) => [m.uid, m])), team = {}, fed = dropFed(seen, now, held);
    for (const uid of teamUidsNow()) {
      const m = mons.get(uid);
      if (!m || !Number.isFinite(m.level) || !Number.isFinite(m.xp)) continue;
      const was = drops.team[uid];
      if (!fed && Array.isArray(was) && Number.isFinite(was[0]) && Number.isFinite(was[1])) drops.xp += xpBetween(was, m);
      team[uid] = [m.level, m.xp];
    }
    drops.team = team;
    if (JSON.stringify(drops) !== before) store.set('drops', drops);
  }
  // What came in so far: the counts, the items not bought and the Mega Stones ([key, shiny, n]) by how many came in, and
  // the shinies caught or hatched since the start (an expedition's fossil is neither)
  function dropGains() {
    if (!drops) return null;
    const now = dropCounts(), base = drops.base, out = { ms: Math.max(0, Date.now() - drops.at), xp: Math.round(drops.xp) };
    for (const k of DROP_COUNTS) out[k] = Math.max(0, now[k] - (base[k] || 0));
    const gained = (k, less) => Object.entries(now[k]).map(([id, n]) => [id, n - (+base[k]?.[id] || 0) - (+less?.[id] || 0)]).filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    out.items = gained('items', drops.bought);
    out.megas = gained('megas').map(([id, n]) => [id.replace(/\*$/, ''), id.endsWith('*'), n]);
    const under = UGC()?.PLACE ?? null;
    // A wish's shiny comes as if hatched at the daycare, but without the number an egg laid there has (ek)
    const wished = (m) => m.egg && m.where === 'Pension' && m.ek == null;
    out.shiny = (NS.Game.S.mons || []).filter((m) => m.shiny && +m.caughtAt >= drops.at && m.where !== under && !wished(m)).length;
    return out;
  }
  // Starts the record over. Returns its undo: the former record, read up to the reset, goes on with the EXP and purchases
  // since added; its other counts come from the game's own counters, which never stopped, less what the Underground
  // and the daycare's supports brought meanwhile (dropsWas). Nothing once another chapter or trainer has begun a record
  // of its own.
  function resetDrops() {
    trackDrops();
    const was = dropsWas = drops;
    drops = null;
    trackDrops();
    return () => {
      trackDrops();
      const now = drops;
      if (!was || (now && (now.who !== was.who || (now.ch != null && now.ch !== was.ch)))) return;
      if (now) {
        was.xp += now.xp; was.team = now.team;
        for (const [id, n] of Object.entries(now.bought)) was.bought[id] = (was.bought[id] || 0) + n;
      }
      drops = was; dropsWas = null;
      store.set('drops', drops);
    };
  }

  // ---------- Eggs (game v0.6.1) ----------
  // Read-only daycare forecast (was Egg Stargazing). Egg #k: fixedRoll('egg', k, 1) picks the laying parent,
  // fixedRoll('egg', k, 2) makes a Pichu egg from Pikachu or Raichu the Spiky-eared Pichu, and the egg is shiny when
  // fixedRoll('egg', k) < rate. Who lays is the game's own check (Game.canLay); what it lays and the rates follow the
  // game's data, read live: its PENSION config, its pre-evolutions (Game.PREVO), form eggs (FORMS.LIST) and regions
  // (STORY.REGIONS). From v0.5.192 a game linked to an account asked the server whether a numbered egg is shiny when it
  // hatched (Cloud.eggOpen), which nothing here can foresee: for one, only who lays what is forecast. Since v0.6.24 the
  // game rolls every egg itself (serverRolls).
  const EGG_SEARCH = 30000, EGG_LATER = 16;   // eggs searched for the next of each tier; eggs listed after the next
  const eggPension = () => NS.CONFIG?.PENSION || {};
  // The game's egg shiny rates: base, a shiny parent (one laid by an older version), a Belue Berry's factor
  const eggRates = () => {
    const P = eggPension();
    return { base: +P.SHINY_RATE || 1 / 512, parent: +P.SHINY_PARENT_RATE || 1 / 16, old: +P.SHINY_PARENT_RATE_OLD || 0.1, berry: +P.SHINY_BERRY_MULT || 2 };
  };
  const eggBase = (id) => { try { return NS.FORMS?.baseOf?.(id) ?? id; } catch { return id; } };
  // The egg a form lays (Burmy's cloaks, Rotom's appliances, Deerling's seasons, Flabébé's flowers, Pumpkaboo's sizes)
  const eggFormEgg = (id) => { try { return (NS.FORMS?.LIST || []).find((f) => f.id === id)?.egg ?? null; } catch { return null; } };
  // Save fields are untrusted (imports, other tools): ids and egg numbers end up in markup and loops
  const eggArr = (v) => (Array.isArray(v) ? v : []);
  const eggIsId = (v) => Number.isInteger(v) && v > 0;
  const eggCount = (v) => (Number.isSafeInteger(v) && v >= 0 ? v : null);

  // A game linked to an account: these are the game's own account keys; only their existence is checked.
  const EGG_CLOUD_KEYS = ['pokecatch-cloud-user', 'sb-qglircqqrtgdvxawisoz-auth-token'];
  const eggLinked = () => EGG_CLOUD_KEYS.some((k) => { try { return !!localStorage.getItem(k); } catch { return false; } });
  // Whether the game asks its server what an egg, a Battle Tower egg or an expedition brings, as its Cloud.eggServer has
  // it (read from what that reads; never called): it did for a game linked to an account until v0.6.24, when the game
  // went solo (CONFIG.SOLO: an account only keeps the save online), and has rolled them all itself since, from the save,
  // as the panel does
  const serverRolls = () => !NS.CONFIG?.SOLO && eggLinked();
  // Those of these Pokémon that lay: the game's own check (its breeding Ditto, noEgg, the species it bars and their
  // quests, the Audino nurse, rarity), asked in its sandbox on a copy of the save, as the nurse's check fills in Mega's
  // record if missing
  function eggLayers(s, mons) {
    try { return mons.length ? NS.Game.sandbox({ ...s, mega: s.mega && JSON.parse(JSON.stringify(s.mega)) }, () => mons.filter((m) => NS.Game.canLay(m))) : []; } catch { return []; }
  }
  // What the daycare's supports (v0.6.40) do to the eggs laid with them in place, asked of the game in its sandbox:
  // boost, what a shiny Ditto among them multiplies an egg's shiny chance by (its egg keeps it: sd), since v0.6.41 also
  // beside a plain one in the place of its own to breed; twin, the percent of eggs that hold a second one
  function eggSupports(s) {
    const G = NS.Game;
    if (typeof G.penSupports !== 'function') return { boost: 1, twin: 0 };
    try {
      return G.sandbox({ ...s }, () => {
        const hatch = G.penSupports().find((x) => G.supportKey(x.mon.id) === 'hatch');
        return { boost: +G.support('eggs') || 1, twin: hatch ? +G.twinRate(G.supportRank(hatch.mon)) || 0 : 0 };
      });
    } catch { return { boost: 1, twin: 0 }; }
  }

  function eggRead() {
    let s;
    try { s = NS?.Game?.S; } catch { return null; }
    if (!s || typeof s !== 'object') return null;
    const p = s.pension && typeof s.pension === 'object' ? s.pension : {};
    const laid = eggArr(p.eggs);
    const eggs = laid.filter((e) => e && typeof e === 'object' && eggIsId(e.id));
    const regions = NS.STORY?.REGIONS || [];
    const ranges = ['kanto', ...eggArr(s.travel?.to), s.link?.to].filter((k) => typeof k === 'string')
      .map((k) => regions.find((r) => r.key === k)?.dex).filter((d) => Array.isArray(d) && d.length === 2);
    // The supports sit in the same list as the guests (sup) and lay nothing
    const mons = eggArr(p.mons).map((x) => x && !x.sup && x.mon).filter((m) => m && typeof m === 'object' && eggIsId(m.id));
    // Gift eggs waiting for room in the incubator take the next numbers: the game places them before the daycare lays
    const gifts = eggArr(p.wait).length, R = eggRates(), { boost, twin } = eggSupports(s);
    return {
      save: s,
      server: serverRolls(),
      eggs,
      roll: (k, slot = 0) => NS.Game.fixedRoll('egg', k, slot),
      gifts,
      next: (eggCount(p.laid) ?? eggCount((+s.stats?.hatched || 0) + laid.length) ?? 0) + gifts,
      parents: eggLayers(s, mons),
      charges: +p.bx || 0,
      rates: R,
      boost,
      tiers: [R.base, R.base * R.berry, R.parent, R.parent * R.berry].map((m) => m * boost),
      twin: (k, species) => !eggArr(eggPension().ONE_ONLY).includes(species) && twin > 0 && NS.Game.fixedRoll('two', k) * 100 < twin,
      // A species counts by its national number, as the game's own check does
      isOpen: (id) => { const b = eggBase(id), n = NS.Game.DEX?.[b]?.num ?? b; return ranges.some(([a, z]) => n >= a && n <= z); },
    };
  }

  const eggParentAt = (st, k) => (st.parents.length ? st.parents[Math.floor(st.roll(k, 1) * st.parents.length)] : null);
  // What parent pid lays: the game's LAYS, else its form's egg, else the earliest pre-evolution it reaches through open
  // regions. Given the egg number, a Pichu egg from Pikachu or Raichu is the Spiky-eared Pichu when
  // fixedRoll('egg', k, 2) < rate.
  function eggSpeciesOf(st, pid, k = null) {
    const P = eggPension(), prevo = NS.Game.PREVO || {};
    let sp = P.LAYS?.[pid] ?? eggFormEgg(pid);
    if (sp == null) {
      sp = eggBase(pid);
      while (prevo[sp] && st.isOpen(prevo[sp].from)) sp = prevo[sp].from;
    }
    const spiky = P.SPIKY_PICHU;
    if (k !== null && spiky && sp === spiky.egg && eggArr(spiky.parents).includes(pid) && st.roll(k, 2) < spiky.rate) sp = spiky.form;
    return sp;
  }
  // The next n eggs in the order they are numbered: { k, p (who lays it), species, twin }. One that holds a twin gives it
  // the next number, and the next Belue charge: the same species from the same parent, out as the first one hatches
  function eggLine(st, n) {
    const out = [];
    for (let k = st.next; out.length < n; k++) {
      const p = eggParentAt(st, k), species = eggSpeciesOf(st, p.id, k);
      out.push({ k, p, species });
      if (st.twin(k, species)) out.push({ k: ++k, p, species, twin: true });
    }
    return out.slice(0, n);
  }
  // bx: with a Belue charge of its own, or by those kept
  function eggWillBeShiny(st, k, p = eggParentAt(st, k), bx = k - st.next < st.charges) {
    const R = st.rates;
    if (!p) return false;
    return st.roll(k) < (p.shiny ? Math.max(R.parent, R.base) : R.base) * (bx ? R.berry : 1) * st.boost;
  }
  // Whether a Belue Berry is all egg k lacks to be shiny, with the parents and supports in place
  const eggNeedsBerry = (st, k, p) => !eggWillBeShiny(st, k, p) && eggWillBeShiny(st, k, p, true);
  // What egg k takes to be shiny from its own roll, whoever lays it (Egg Stargazing's tiers, st.tiers): 0 nothing, 1 a
  // Belue Berry, 2 a shiny parent, 3 both; -1 more than these
  const eggTier = (st, k) => { const r = st.roll(k); return st.tiers.findIndex((m) => r < m); };
  const eggRateOf = (sp, bx, R = eggRates(), sd = 1) => Math.max(sp ? (+sp === 2 ? R.parent : R.old) : 0, R.base) * (bx ? R.berry : 1) * (sd || 1);
  // The local formula for an egg already laid (the game's own fallback when it does not ask the server).
  // An egg without a number (laid before numbered eggs) rolls on a hash the game does not expose: unknown.
  const eggFormulaShiny = (st, e) => (Number.isInteger(e.k) ? st.roll(e.k) < eggRateOf(e.sp, e.bx, st.rates, e.sd) : null);
  // Settled result: the server's answer (so), a fixed result, or the formula when the game rolls locally.
  // null while the server has yet to settle it (serverRolls). Since v0.6.34 an egg of a species in SHINY_LOCK (Manaphy)
  // is shiny only when that is fixed, as for the one a quest gives.
  function eggResult(st, e) {
    const locked = eggArr(eggPension().SHINY_LOCK).includes(e.id);
    if (Number.isInteger(e.so) && !locked) return e.so === 1;
    if ('shiny' in e) return !!e.shiny;
    if (locked) return false;
    if (st.server && Number.isInteger(e.k)) return null;
    return eggFormulaShiny(st, e);
  }
  // The twin an egg holds (two), as the game puts it in the incubator once the egg hatches: the egg's own data under its
  // own number and Belue charge; null without one
  function eggTwin(e) {
    if (!e.two || typeof e.two !== 'object') return null;
    const { so, bx, two, ...rest } = e;
    return { ...rest, ...two, id: e.id };
  }

  // Plain data for the Eggs tab; null without a save. Shiny fields: true/false, or null when unknown (an egg the server
  // has yet to settle). twinOf: the number of the egg one is the twin of. later: the EGG_LATER eggs after the next one,
  // who lays each and what; rolled here, with what each takes to be shiny (tier: eggTier) and whether it is with the
  // parents, supports and Belue charges in place (shiny), or one Belue Berry short of it (berry; the next egg too). A
  // game whose eggs the server settles (server) gets who lays what only: no shiny forecast, no tiers. tiers: the next egg
  // of each tier, null when none within EGG_SEARCH.
  function eggView() {
    const st = eggRead();
    if (!st) return null;
    const now = gameNow();
    const view = {
      server: st.server, next: st.next, gifts: st.gifts, charges: eggCount(st.charges) ?? 0,
      hatched: eggCount(+st.save.stats?.hatched), noParent: !st.parents.length,
      incubator: st.eggs.flatMap((e) => {
        const hatchAt = +e.hatchAt || 0, span = hatchAt - (+e.laidAt || 0), left = Math.max(0, hatchAt - now), no = (x) => (Number.isInteger(x.k) ? x.k : null), twin = eggTwin(e);
        const egg = {
          k: no(e), id: e.id, left, ready: left <= 0,
          pct: span > 0 ? Math.max(0, Math.min(100, Math.round((1 - left / span) * 100))) : 100,
          shiny: eggResult(st, e),
        };
        return twin ? [egg, { ...egg, k: no(twin), shiny: eggResult(st, twin), twinOf: egg.k }] : [egg];
      }),
      nextEgg: null, later: [], tiers: st.server ? [] : st.tiers.map(() => null),
    };
    if (!st.parents.length) return view;
    const [first, ...later] = eggLine(st, 1 + EGG_LATER);
    view.nextEgg = { k: first.k, parent: first.p.id, parentShiny: !!first.p.shiny, species: first.species, shiny: st.server ? null : eggWillBeShiny(st, first.k), ...(!st.server && eggNeedsBerry(st, first.k, first.p) && { berry: true }) };
    view.later = later.map(({ k, p, species, twin }) => {
      const e = { k, parent: p.id, species, ...(twin ? { twinOf: k - 1 } : {}) };
      return st.server ? e : { ...e, tier: eggTier(st, k), shiny: eggWillBeShiny(st, k, p), ...(eggNeedsBerry(st, k, p) && { berry: true }) };
    });
    if (st.server) return view;
    // The first of each tier, in one pass ahead; counting steps, so even a huge egg number ends
    for (let i = 0, left = view.tiers.length; left && i < EGG_SEARCH; i++) {
      const tier = eggTier(st, st.next + i);
      if (tier >= 0 && tier < view.tiers.length && view.tiers[tier] == null) { view.tiers[tier] = st.next + i; left--; }
    }
    return view;
  }

  // ---- Feeding the daycare ----
  // With its switch on (eggFeed), a Belue Berry goes to the daycare as soon as the next egg is one berry short of being
  // shiny, two when it is that egg's twin. Each new egg uses up a charge, so none is fed for an egg further on. It is fed
  // at once, not after the wait other berries get, as daycare berries fed by hand can lay an egg within a second: every
  // tick, and on the daycare's screen as soon as an egg is laid (eggFeedLaid). By the berry's button on that screen when
  // it is there, else as that button does it (Game.feedDittoBerry, with its own checks). Two tries an egg.
  const eggBerryKey = () => eggPension().SHINY_BERRY;
  // The next egg and how many berries it is short of (n), its twin's counted; one: a single berry makes the egg itself
  // shiny. null when no berry helps, or with no Ditto there to breed, as the game takes no berry then.
  function eggFeedDue() {
    const st = eggRead();
    if (!st || st.server || !st.parents.length || !NS.Game.pensionHasDitto()) return null;
    const [egg, then] = eggLine(st, 2), one = eggNeedsBerry(st, egg.k, egg.p), twin = then.twin && eggNeedsBerry(st, then.k, then.p);
    const n = (twin ? 2 : one ? 1 : 0) - st.charges;
    return n > 0 ? { k: egg.k, n, one } : null;
  }
  function eggFeedTick() {
    const G = NS.Game;
    eggFeedState = null; eggFeedLaid = G.S.pension?.laid;
    const due = eggFeed && !resting ? eggFeedDue() : null;
    if (!due) return;
    const have = heldCount(eggBerryKey()), n = have >= due.n ? due.n : +(due.one && have > 0);
    if (!n) { eggFeedState = { k: 'none', egg: due.k }; return; }
    if (eggFeedRun.k !== due.k) eggFeedRun = { k: due.k, tries: 0 };
    if (eggFeedRun.tries >= BERRY_TRIES) { eggFeedState = { k: 'failed', egg: due.k }; return; }
    eggFeedRun.tries++;
    for (let i = 0; i < n; i++) {
      const button = NS.App?.current === 'pension' && document.querySelector(`#pen-berries [data-berry="${eggBerryKey()}"]:not(:disabled)`);
      if (button) button.click(); else if (G.feedDittoBerry()) G.save();
    }
  }
  // On the daycare's screen, an egg laid since the last look
  const eggFeedNow = () => eggFeed && rulesAccepted && !restoring && NS?.App?.current === 'pension' && NS.Game.S.pension?.laid !== eggFeedLaid && !document.hidden && ownsGameLock() && !catchUpOwed();
  function setEggFeed(on) { eggFeed = on; eggFeedRun = { k: null, tries: 0 }; store.set('eggFeed', eggFeed); berriesSet(on); tick(true); }

  // ---- Battle Tower eggs ----
  // A Battle Tower egg (S.tower.eggs: { w: its week, f: its floor }) hatches a shiny the game picks as it is opened, the
  // first one waiting first (Tower.openEgg): fixedRoll('tower', '<w>:<f>') over the species it can be, as the Tower lists
  // them then (towerEggPool). Each one opened puts its shiny in its home, which the list leaves out for the next, so the
  // eggs after the first go as if each before hatched what is shown. This week's eggs still to win come after those
  // waiting: the floors that give one (TOWER.STEPS.EGGS) past the last one paid out this week (S.tower.paid), once the
  // Tower is open. A game whose eggs the server settles (serverRolls) gets none: the server picks.
  // The species a Battle Tower egg can be, as the Tower lists them: those of Kanto and the regions you have completed,
  // not legendary, mythical or evolved, nor barred from eggs or held for quests (PENSION.NO_EGG, ONLINE_TRADE.QUEST); of
  // them, the first kind there are any of: none of whose family you ever had shiny, in the dex or owned, or else neither
  // shiny in the dex itself nor a duplicate in its home (Game.neverShiny, since v0.6.351; not called, as it reads the dex
  // of the save itself even in a sandbox, and so none of the eggs before); none of whose family is shiny in its home
  // (Game.famPool; a form counts as its species, since v0.6.35), not shiny there itself, its shiny no duplicate there
  // (Game.isDup), any; by national number, Pikachu when none. got: the shinies the eggs before put in each home.
  function towerEggPool(got = new Map()) {
    const G = NS.Game, C = NS.CONFIG, evolved = new Set(Object.values(NS.EVOLUTIONS || {}).flat().map((e) => e?.to));
    const regs = (NS.STORY?.REGIONS || []).filter((r) => Array.isArray(r.dex) && (r.key === 'kanto' || G.regionDone?.(r.key)));
    const barred = new Set([...(C.PENSION?.NO_EGG || []), ...(C.ONLINE_TRADE?.QUEST || [])]);
    const all = (NS.POKEDEX || []).filter((p) => G.DEX?.[p.id] && !p.legendary && !p.mythical && !evolved.has(p.id) && !barred.has(p.id)
      && regs.some((r) => p.id >= r.dex[0] && p.id <= r.dex[1])).map((p) => p.id);
    const home = (id) => G.nativeHome(id, undefined), before = new Set([...got.values()].flat()), unown = new Set(NS.UNOWN?.ids || []), dex = G.S.dex || {};
    const family = (id) => G.candyFamily(unown.has(+id) ? 201 : NS.FORMS?.baseOf?.(+id) ?? +id), twice = (id) => before.has(id) || G.isDup({ id, shiny: true }, home(id));
    const had = new Set([...Object.keys(dex).filter((id) => dex[id]?.shiny), ...[...G.ownedMons(), ...G.tradingMons()].filter((m) => m?.shiny).map((m) => m.id), ...before].map(family));
    const never = all.filter((id) => !had.has(family(id))), unseen = never.length ? never : all.filter((id) => !G.shinyGot(id) && !twice(id));
    if (unseen.length) return unseen.sort((a, b) => a - b);
    // Each home's shinies, as species and as families, with those the eggs before put there
    const pools = new Map();
    const pool = (h) => {
      if (!pools.has(h)) { const ids = [...G.famPool(h, true).map((m) => NS.FORMS?.baseOf?.(m.id) ?? m.id), ...(got.get(h) || [])]; pools.set(h, { ids: new Set(ids), roots: new Set(ids.map((id) => G.famRoot(id))) }); }
      return pools.get(h);
    };
    const fresh = all.filter((id) => !pool(home(id)).ids.has(id));
    const first = fresh.filter((id) => !pool(home(id)).roots.has(G.famRoot(id)));
    // Game.isDup holds a shiny a duplicate only when its home has one, so the third kind matters, and is asked, only when
    // every species' shiny is in its home
    const pick = first.length ? first : fresh.length ? fresh : all.filter((id) => !twice(id));
    return (pick.length ? pick : all.length ? all : [25]).slice().sort((a, b) => a - b);
  }
  // Each Battle Tower egg in the order it opens, with the shiny it hatches: { w, f, won (waiting, else still to win), id };
  // [] with none, null while the game cannot tell. Worked out again as what it turns on changes, or every few seconds.
  let towerCache = { stamp: '', list: null };
  // What the pick of a shiny turns on, read cheaply: who you are, how many Pokémon and shinies you have, the dex, the
  // regions completed; the rest (which home each shiny is in) every ten seconds
  function shinyStamp() {
    const G = NS.Game, mons = eggArr(G.S.mons), done = (NS.STORY?.REGIONS || []).map((r) => (G.regionDone?.(r.key) ? 1 : 0)).join('');
    return [trainerKey(), mons.length, mons.filter((m) => m?.shiny).length, Object.keys(G.S.dex || {}).length, done, Math.floor(Date.now() / 10000)];
  }
  function towerEggs() {
    const G = NS.Game, S = G?.S;
    if (!S || serverRolls() || ['fixedRoll', 'famPool', 'famRoot', 'nativeHome', 'isDup'].some((k) => typeof G[k] !== 'function')) return null;
    const tw = S.tower && typeof S.tower === 'object' ? S.tower : {}, steps = NS.CONFIG?.TOWER?.STEPS || {};
    let week = null;
    try { week = NS.Tower?.weekKey?.() ?? null; } catch {}
    const paid = week ? Math.max(0, +tw.paid?.[week] || 0) : 0;
    const open = typeof week === 'string' && (!!G.regionDone?.('hoenn') || !!tw.ignoreLock) && !(steps.from && week < steps.from);
    const list = [...eggArr(tw.eggs).filter((e) => e && typeof e.w === 'string' && Number.isInteger(e.f)).map((e) => ({ w: e.w, f: e.f, won: true })),
      ...(open ? eggArr(steps.EGGS).filter((f) => Number.isInteger(f) && f > paid).map((f) => ({ w: week, f, won: false })) : [])];
    if (!list.length) return [];
    const stamp = JSON.stringify([list, ...shinyStamp()]);
    if (towerCache.stamp === stamp) return towerCache.list;
    const got = new Map();
    const out = list.map((e) => {
      const pool = towerEggPool(got), id = pool[Math.floor(G.fixedRoll('tower', `${e.w}:${e.f}`) * pool.length)] || 25, h = G.nativeHome(id, undefined);
      got.set(h, [...(got.get(h) || []), id]);
      return { ...e, id };
    });
    towerCache = { stamp, list: out };
    return out;
  }

  // ---- Jirachi's daily wish ----
  // Since v0.6.41 the Jirachi you have, the one of the highest rank, grants one wish a day (days turn at midnight in
  // Paris). Each has its number (S.wish.n), whose fixed roll picks the gift out of those its rank can give and, for an
  // egg, the shiny out of the Battle Tower eggs' species (towerEggPool). So the day changes nothing; the rank does, and
  // so does what those gifts wait for (a badge, room in the box).
  const WISH_AHEAD = 7;
  let wishCache = { stamp: '', view: null };
  // The next WISH_AHEAD wishes, one a day: { rank, list: [{ at (from when, null for now), key, n, t (a geode's tier),
  // id (the shiny an egg gives) }] }; null without a Jirachi or in a game that has no such wish
  function wishView() {
    const G = NS.Game, S = G?.S;
    if (!S || ['wishMon', 'wishRank', 'wishGifts', 'wishLeft', 'fixedRoll', 'sandbox'].some((k) => typeof G[k] !== 'function')) return null;
    const next = wishCount(S) + 1, stamp = JSON.stringify([next, S.wish?.at, ...shinyStamp()]);
    if (wishCache.stamp === stamp) return wishCache.view;
    let view = null;
    try {
      const now = gameNow(), p = S.pension;
      // wishLeft moves an old save's count from the daycare to S.wish, so it is asked on copies of both. As if a wish had
      // just been made, it tells how long the day still is
      const got = G.sandbox({ ...S, wish: { ...S.wish }, pension: p && { ...p, prep: { ...p.prep } } }, () => {
        const mon = G.wishMon();
        if (!mon) return null;
        const rank = G.wishRank(mon), left = G.wishLeft();
        G.S.wish = { at: now, n: 0 };
        return { rank, ready: left === 0, day: now + G.wishLeft(), gifts: G.wishGifts(rank) };
      });
      if (got?.gifts.length) {
        const shinies = new Map();
        view = { rank: got.rank, list: Array.from({ length: WISH_AHEAD }, (_, i) => {
          const n = next + i, gift = wishGift(got.gifts, n), days = got.ready ? i - 1 : i;
          const row = { at: days < 0 ? null : got.day + days * 864e5, key: gift.key, n: gift.n, t: gift.t ?? null, id: null };
          if (gift.key === 'egg') {
            const pool = towerEggPool(shinies), h = G.nativeHome(row.id = pool[Math.floor(G.fixedRoll('wish', n, 1) * pool.length)], undefined);
            shinies.set(h, [...(shinies.get(h) || []), row.id]);
          }
          return row;
        }) };
      }
    } catch { view = null; }
    wishCache = { stamp, view };
    return view;
  }

