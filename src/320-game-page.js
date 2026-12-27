  // ---------- Pokédex: "add to queue" button on the species card ----------
  function dexIdOf(card) {
    for (const img of card.querySelectorAll('.dc-hero img')) {
      const m = (img.getAttribute('src') || '').match(/assets\/pokemon\/(?:[\w-]+\/)*(\d+)\.(?:png|gif)/);
      if (m) return +m[1];
    }
    const n = parseInt((card.querySelector('.dc-sum b')?.textContent || '').replace(/\D/g, ''), 10);
    return n || null;
  }
  function paintDexBtn(b) {
    const id = +b.dataset.id, ready = !!NS && !!ADV(), inQ = ready && inQueue(queueId(id));
    const state = `${lang}:${inQ}`;
    if (b.dataset.state === state) return;   // identical writes would retrigger the page observer
    b.dataset.state = state;
    // A tick or a plus in the 2px dots of the game's buttons
    b.innerHTML = `<svg viewBox="0 0 6 5" aria-hidden="true"><path d="${inQ ? 'M5 0h1v2H5v1H4v1H3v1H2V4H1V3H0V1h1v1h1v1h1V2h1V1h1z' : 'M2 0h1v2h2v1H3v2H2V3H0V2h2z'}"/></svg>${inQ ? T().cardIn : T().cardAdd}`;
    b.classList.toggle('cc-in', inQ);
  }
  function decorateDex() {
    document.querySelectorAll('.dexcard-modal:not(.pl-modal):not(.mon-modal):not(.cmax-modal) .dexcard').forEach((card) => {
      const sum = card.querySelector('.dc-head .dc-sum');
      const id = dexIdOf(card);
      if (!sum || !id) return;
      if (noHunt(id) || (evolveHeld(id) && !inQueue(id))) { sum.querySelector('.cc-dexadd')?.remove(); return; }
      let b = sum.querySelector('.cc-dexadd');
      if (!b) {
        b = document.createElement('button');
        b.type = 'button';
        b.className = 'cc-dexadd';
        b.onclick = (e) => { e.stopPropagation(); toggleQueue(+b.dataset.id); paintDexBtn(b); };
        sum.insertBefore(b, sum.querySelector('.dc-x'));
      }
      if (b.dataset.id !== String(id)) b.dataset.id = id;
      paintDexBtn(b);
    });
  }

  // ---------- Tastes: the Rainbow Pokéblock forecast in the game's tastes window ----------
  // The PokeCatch Online guide's taste pick for each Pokémon (EEEEEEEEdison/pokecatch-online-guide: tasteRec in
  // docs/.vitepress/data/pokedex-full.json at 846b677), grouped by role and second taste. The letter is the role: P a
  // physical attacker, S a special one, p and s a mixed attacker leaning physical or special, m a balanced one; the
  // digit, the second taste's place in TASTE_KEYS. The first taste is the role's attack stat, maxed alone; the
  // disliked one, the other attack stat.
  const TASTE_KEYS = ['atk', 'def', 'spa', 'spd', 'spe'];
  const TASTE_REC = 'P1:10,11,13,14,16,17,19,27,28,29,30,31,32,33,34,46,47,62,66,67,74,75,76,79,84,88,90,95,98,99,104,105,108,109,110,111,112,118,127,140,141,158,159,160,167,168,185,190,194,195,204,205,206,207,208,209,210,211,212,213,216,217,220,221,227,231,232,236,246,247,248,258,259,260,261,262,263,265,266,268,274,276,286,287,290,292,293,294,296,297,300,302,303,304,305,306,307,308,316,317,318,327,328,329,336,338,341,342,347,348,353,354,355,356,359,369,371,372,374,376,377,389,396,397,399,400,401,402,403,404,405,408,409,410,412,418,430,431,434,435,438,442,443,444,447,449,450,451,454,455,463,464,473,477,498,499,500,504,505,506,507,508,509,519,520,522,524,525,526,531,532,533,534,538,539,543,544,551,552,554,557,558,559,560,564,565,566,568,569,572,585,588,589,594,597,598,599,600,602,610,611,614,619,621,622,623,624,625,626,627,628,629,630,633,634,636,650,651,652,659,660,661,662,664,674,675,679,680,686,687,688,689,696,697,710,711,712,713,41201,41202,58501,58502,58503,71001,71002,71003,71102,71103,72081,72121,72141,72481,72601,73021,73031,73061 P3:15,21,23,24,39,41,48,56,68,83,89,106,107,119,130,133,136,143,147,148,149,161,197,214,234,235,237,313,349,352,427,446,475,529,530,708,709,71301,73541 P4:18,20,22,42,50,51,52,53,57,61,77,78,85,115,123,128,142,162,169,215,241,244,250,264,277,288,289,291,301,330,335,373,383,398,419,424,428,432,445,452,461,466,470,472,486,494,510,521,523,542,545,550,553,555,567,573,586,601,612,620,632,638,639,644,663,676,701,717,718,52101,55001,58601,58602,58603,64501,64601,64801,67601,67602,67603,67604,67605,67606,67607,67608,67609,70151,71101,71151,71271,71421,71501,72571,73081,73591,73731,74281,74451,74751 S1:80,81,82,102,103,114,116,117,120,129,138,139,175,177,183,184,191,201,202,203,218,219,222,223,224,245,267,278,279,285,299,309,320,321,324,331,332,360,361,362,363,364,365,366,368,415,416,433,436,437,462,465,471,481,485,489,495,496,501,502,503,511,513,515,527,535,536,546,548,556,562,563,570,595,604,605,607,608,609,613,631,666,667,684,703,719,721,20101,20102,20103,20104,20105,20106,20107,20108,20109,20110,20111,20112,20113,20114,20115,20116,20117,20118,20119,20120,20121,20122,20123,20124,20125,20126,20127,35101,35102,35103,41302,47901,47902,47903,47904,47905,55501,66601,66602,66603,66604,66605,66606,66607,66608,66609,66610,66611,66612,66613,66614,66615,66616,66617,66618,66619,70031,70091,70801,75311 S3:1,2,3,4,5,12,35,36,37,43,44,45,54,55,72,86,92,96,97,113,131,134,137,155,156,163,164,165,166,170,171,173,174,176,179,180,181,182,186,187,188,192,199,200,226,228,238,242,252,255,270,271,272,280,281,282,283,284,314,315,322,323,325,326,337,344,345,346,350,357,358,378,393,394,395,406,413,420,421,422,423,439,440,456,458,467,468,476,488,517,518,574,575,576,577,578,579,582,583,584,590,591,592,593,606,618,653,654,656,669,670,671,672,673,677,682,683,691,692,693,694,698,699,700,704,705,706,714,720,42101,42201,42301,59201,59301,66901,66902,66903,66904,67001,67002,67003,67004,67101,67102,67103,67104,71811,72001,73231 S4:6,25,26,38,49,63,64,65,93,94,100,101,121,122,124,125,135,145,146,150,151,157,178,189,193,196,229,239,243,253,254,310,311,312,370,380,381,382,385,386,407,417,429,441,457,469,474,479,480,482,483,484,490,491,492,493,497,512,514,516,528,547,549,561,571,587,596,615,617,635,637,641,642,643,647,648,655,657,658,668,678,695,702,715,38601,38602,38603,49201,49301,49302,49303,49304,49305,49306,49307,49308,49309,49310,49311,49312,49313,49314,49315,49316,64101,64201,64602,66801,67801,70062,70181,70651,70941,71502,72291,72541,72821,73101,73621,73801,73811,73821,77191,90025,90225 m1:132,379,453 m4:640 p1:7,8,69,257,275,298,351,375,387,388,537,580,685,690,707 p3:9,40,87,144,240,333,334,343 p4:59,198,319,478,581,645,73191,73761,73831,74481 s1:70,91,152,153,154,225,230,256,273,339,340,367,390,391,411,414,540,541,603,616,665,681,41301,68101,73341,74601 s3:58,71,172,233,269,295,425,426,459,460,17201 s4:60,73,126,249,251,384,392,448,487,646,649,716,48701,64901,64902,64903,64904,70061,73841';
  let tasteRecs = null;
  function tasteRecOf(id) {
    if (!tasteRecs) {
      tasteRecs = new Map();
      for (const group of TASTE_REC.split(' ')) {
        const [code, ids] = group.split(':');
        for (const n of ids.split(',')) tasteRecs.set(+n, code);
      }
    }
    let code = tasteRecs.get(id) ?? tasteRecs.get(NS.FORMS?.baseOf?.(id));
    // One the guide has not rated: its better attack stat, with no second taste
    const stats = NS.Game.DEX?.[id]?.stats;
    if (!code && stats) code = stats.atk >= stats.spa ? 'P' : 'S';
    if (!code) return null;
    const up = 'Ppm'.includes(code[0]) ? 'atk' : 'spa';
    return { role: code[0], up, dn: up === 'atk' ? 'spa' : 'atk', sub: TASTE_KEYS[code[1]] ?? null };
  }
  const ownMons = () => NS?.Game?.S?.mons || [];
  // A Rainbow Pokéblock draws through TASTES.draw from the tastes the Pokémon has, on Game.fixedRoll('taste',
  // '<uid>:<n>', slot), n the Rainbow Pokéblocks it had before (its td): the game's useMystery. Its draws are set
  // ahead, and only its own blocks move them on.
  const TASTE_LOOK = 99;   // draws looked through for the first right one
  function tasteDraws(m, n, t = m.taste || null) {
    const out = [], from = Math.max(0, Math.floor(+m.td || 0));
    for (let i = 0; i < n; i++) {
      const key = `${m.uid}:${from + i}`;
      let slot = 0;
      t = NS.TASTES.draw(t, () => NS.Game.fixedRoll('taste', key, slot++));
      out.push({ up: Object.keys(t.up)[0], dn: t.h });
    }
    return out;
  }
  // The save's tastes drawn again from none, each Pokémon's blocks in turn: the forecast shows only while every one
  // comes out as the save holds it. One from another trainer drew on that trainer's rolls, so it is left out.
  let tasteCheck = { key: null, ok: true };
  function tastesAgree() {
    const mons = ownMons().filter((m) => m.taste?.h && !m.ot && Math.floor(+m.td || 0) > 0);
    const key = mons.map((m) => `${m.uid}:${m.td}:${m.taste.h}`).join(' ');
    if (key !== tasteCheck.key) tasteCheck = { key, ok: mons.every((m) => tasteDraws({ uid: m.uid }, Math.floor(+m.td)).at(-1).dn === m.taste.h) };
    return tasteCheck.ok;
  }
  // The Pokémon a game card shows: its species and shininess by its sprite, then its level, its HP, its wins and its
  // experience; none when several are alike in all of them
  function monOfCard(card) {
    const id = dexIdOf(card);
    if (!id) return null;
    const shiny = [...card.querySelectorAll('.dc-hero img')].some((img) => /assets\/pokemon\/(?:[\w-]+\/)*shiny\//.test(img.getAttribute('src') || ''));
    const text = (el) => (el?.textContent || '').replace(/\s/g, '');
    const lv = +text(card.querySelector('.dc-fact .lvl')).replace(/\D/g, '');
    const hp = text(card.querySelector('.dc-fact .hp-now'));
    const wins = text(card.querySelectorAll('.dc-history .dc-fact b')[4]).replace(/\D/g, '');
    let fit = ownMons().filter((m) => m.id === id && !!m.shiny === shiny && (!lv || m.level === lv));
    if (fit.length > 1 && hp) fit = fit.filter((m) => { const h = NS.Game.cardHp?.(m); return !h || `${h.cur}/${h.max}` === hp; });
    if (fit.length > 1 && wins) fit = fit.filter((m) => String(m.wins ?? '') === wins);
    // Its bar says XP 1,234 / 5,678, or its cap once it is there
    const xp = text(card.querySelector('.xpbar > span')).replace(/\D/g, '');
    if (fit.length > 1 && xp) fit = fit.filter((m) => NS.Game.capped(m) || xp === `${Math.floor(m.xp)}${NS.Game.xpForNext(m.level, m)}`);
    return fit.length === 1 ? fit[0] : null;
  }
  // The block under the window's Rainbow Pokéblock: the guide's pick, the next draws (edged green where the dislike
  // is the pick's, gold where both tastes are), and the first block to get the dislike right, then both
  function tasteHTML(id, m) {
    const t = T(), rec = tasteRecOf(id);
    const icon = (k) => `<img src="${esc(itemSrc(NS.TASTES.ITEM[k]))}" alt="">`;
    const name = (k) => t.gtTaste(t.btTastes[k], t.gtStats[k]);
    const draws = m && tastesAgree() ? tasteDraws(m, TASTE_LOOK) : null;
    const now = draws && rec && m.taste?.h === rec.dn ? (m.taste.up?.[rec.up] > 0 ? t.gtDone : t.gtHateDone) : '';
    // The heading's help is the game's own button: its page script opens and places the tip
    const head = `<h5 class="cc-gt-h">${t.gtTitle}${NS.UI?.helpTip ? NS.UI.helpTip(esc(t.gtTitle), esc(t.gtTip)) : ''}</h5>`
      + (rec ? `<div class="cc-gt-rec">${icon(rec.up)}<div>${t.gtRecLine(`<b>${t.gtRoles[rec.role]}</b>`,
        `<span class="cc-up">${t.gtLike(t.gtStats[rec.up])}</span>`, `<span class="cc-dn">${t.gtDislike(t.gtStats[rec.dn])}</span>`)}`
        + `${rec.sub ? `<small>${t.gtSplit(t.gtStats[rec.up], t.gtStats[rec.sub])}</small>` : ''}${now ? `<small class="cc-gt-warn">${now}</small>` : ''}</div></div>` : '');
    if (!draws) return `${head}<p class="cc-gt-note">${m ? t.gtOff : t.gtWhich}</p>`;
    const hateAt = rec ? draws.findIndex((d) => d.dn === rec.dn) + 1 : 0;
    const bothAt = rec ? draws.findIndex((d) => d.dn === rec.dn && d.up === rec.up) + 1 : 0;
    const cells = draws.slice(0, 5).map((d, i) => {
      const hate = !!rec && d.dn === rec.dn, both = hate && d.up === rec.up;
      return `<div class="cc-gt-d${both ? ' cc-both' : hate ? ' cc-hate' : ''}" title="${esc(t.gtCell(name(d.up), name(d.dn)))}">`
        + `<span class="n">${i + 1}</span>${icon(d.up)}<span class="cc-up">↑${t.gtStats[d.up]}</span><small class="cc-dn">↓${t.gtStats[d.dn]}</small></div>`;
    }).join('');
    return `${head}<div class="cc-gt-ds">${cells}</div>`
      + (rec ? `<p class="cc-gt-sum"><span><i></i>${t.gtHateAt(hateAt, TASTE_LOOK)}</span> · <span><i class="cc-best"></i>${t.gtBothAt(bothAt, TASTE_LOOK)}</span></p>` : '');
  }
  // The game opens a Pokémon's tastes and candy windows from its card, which it closes first: that card's Pokémon, told
  // as the card comes up, before a fight moves its level on from the one it shows
  let cardMon = null;
  function noteCard() {
    const card = document.querySelector('.mon-card:not([data-cc-seen])'), id = card && dexIdOf(card);
    if (!id) return;
    card.dataset.ccSeen = '1';
    cardMon = { id, uid: monOfCard(card)?.uid ?? null };
  }
  function decorateTastes() {
    const body = document.querySelector('.gt-modal .modal-body');
    if (!body || !cardMon || !NS?.TASTES?.draw) return;
    const m = (cardMon.uid && ownMons().find((x) => x.uid === cardMon.uid)) || null;
    const state = [lang, cardMon.id, m?.uid, m?.td, m?.taste?.h, Object.keys(m?.taste?.up || {})].join('|');
    let el = body.querySelector('.cc-gt');
    if (!el) {
      el = document.createElement('div');
      el.className = 'cc-gt';
      body.append(el);
    }
    if (el.dataset.state === state) return;   // identical writes would retrigger the page observer
    el.dataset.state = state;
    el.innerHTML = tasteHTML(cardMon.id, m);
  }

  // ---------- Trades: how each world offer ends ----------
  // The game's world trade (build 921f27e475: Screens.trade's Oa) sets an offer's end as it goes up. A normal one: when
  // a trainer takes it (ready; none when that comes after it expires). A shiny: ticks from when it went up (at), the
  // first t0 minutes on (tx when none) and then every tx, each over the market's speed in the hour it starts from
  // (WorldTrade.speed, the same for everyone). As the game runs, its Je has the first tick whose draw (ie, on the offer's
  // id and the tick's number) is under max(tp, tf × tr^k), times ta past its target tt, take it (ready); one sure is
  // taken at that target, or 5 minutes before it expires, at the latest; none taken by then turns it down (no), as one
  // nobody wants (no tick) is as it goes up. One posted on v0.6.28 is turned down at ready when its roll is at least its
  // ask times the market's mood that hour (WorldTrade.mood), at most TAKE_MAX; one posted before had its no drawn as it
  // went up. Its Za then trades one taken, but a shiny that counts (d: it settles on the Paris day it went up, its day;
  // one with none, posted before v0.6.271, on any day) comes back uncounted with its fee once its rarity's shiny trades
  // of that day are used up; traded, it is counted. One turned down or that no trainer takes comes back uncounted with
  // its fee as it expires, a shiny holding one of the shiny trades of the day it went up until then. Withdrawn, one
  // comes back uncounted and its fee is not paid back. A shiny posted for a mystery one since v0.6.34 (myst) has other
  // ticks, which the game's WorldTrade.mystTick goes through (mystReady).
  const TAKE_MAX = 0.95;
  // A tick's draw (ie): FNV-1a of its text, mixed, over 2^32
  function tickDraw(s) {
    let h = 2166136261;
    for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    h ^= h >>> 15;
    h = Math.imul(h, 2246822507);
    h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  }
  // When the ticks of a shiny posted since v0.6.29 have a trainer take it, as Je finds it once the time comes: 0 for none
  function tickReady(o) {
    const W = NS.WorldTrade, end = o.expires - 5 * 6e4, top = o.tt ? o.at + o.tt * 6e4 : Infinity;
    for (let t = o.at, k = 0; k < 1e3; k++) {
      t += ((k === 0 && o.t0) || o.tx) * 6e4 / (W.speed(t) || 1);
      if (o.sure && t > Math.min(top, end)) return Math.round(Math.min(top, end));
      if (t > end) return 0;
      if (tickDraw(`${o.id}:${k}`) < Math.max(o.tp, (o.tf ?? o.tp) * (o.tr ?? 0) ** k) * (t > top ? o.ta ?? 1 : 1)) return Math.round(t);
    }
    return 0;
  }
  // The species a mystery shiny traded for this one can be (Screens.trade's Xe), in its order: those of its rarity in the
  // open regions that trade as a shiny, but its own; of them the ones no shiny of yours is, comes from or can only evolve
  // into, if any
  function mystPool(mon) {
    const G = NS.Game, S = G.S, base = (id) => NS.FORMS?.baseOf?.(id) ?? id, tier = G.tierIndex(mon.id);
    const open = new Set(NS.STORY.REGIONS.filter((r) => r.open && r.dex).map((r) => G.regionOfDex(r.dex[0])));
    const all = Object.keys(G.DEX).map(Number).filter((id) => {
      const d = G.DEX[id];
      return id < 1e4 && id !== mon.id && base(id) === id && G.tierIndex(id) === tier && open.has(G.regionOfDex(id))
        && !(d.legendary || d.mythical || d.unique || d.mega) && G.questTrade(id, true);
    });
    const have = new Set([...S.mons, ...(S.pension?.mons || []).map((x) => x.mon), ...G.underMons(), mon].filter((m) => m?.shiny).flatMap((m) => [m.id, base(m.id)]));
    for (const id of [...have]) {
      for (let p = G.PREVO[id]?.from; p != null; p = G.PREVO[p]?.from) have.add(p);
      for (let kids = G.familyKids(id); kids.length === 1; kids = G.familyKids(kids[0])) have.add(kids[0]);
    }
    const lack = all.filter((id) => !have.has(id));
    return lack.length ? lack : all;
  }
  // When a trainer takes a shiny posted for a mystery one, as things stand, 0 for none: the game's own steps up to its
  // end, on a copy, as they write what they find on the offer
  function mystReady(o) {
    const x = { ...o };
    NS.WorldTrade.mystTick(x, x.expires, () => mystPool(x.mon));
    return x.ready || 0;
  }
  // When a trainer takes an offer, 0 for none: the game's answer once it has one, else its ticks' or its roll's
  function takenAt(o) {
    if (o.no) return 0;
    if (o.myst && !o.ready) return mystReady(o);
    if (o.tx && !o.ready && o.no == null) return tickReady(o);
    if (o.ask != null && o.no == null && o.ready && o.roll >= Math.min(TAKE_MAX, o.ask * NS.WorldTrade.mood(o.ready))) return 0;
    return o.ready || 0;
  }
  let parisDays = null;
  const parisDay = (ms) => (parisDays ||= new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' })).format(ms);
  // Each world offer's end by its id, { at, end } with end 'done', 'cap' or 'back', and myst for one that may still
  // change (mystReady): the shinies taken settle in the order of their ready times, each that counts using one of its
  // rarity's shiny trades left on the day it settles on.
  // The day's count is the save's as WorldTrade.day (which writes it) reads it: on this build that starts the day over
  // once (worldReset1912), and a day after today, kept on a clock that was ahead, goes on as today
  function worldEnds(now = NS.Clock.steady()) {
    const S = NS.Game.S, W = NS.WorldTrade, caps = W.caps(), today = parisDay(now), outs = S.worldOuts || [];
    const used = S.worldReset1912 && S.worldDay?.d >= today ? S.worldDay.ns : [0, 0, 0];
    const left = new Map(), ends = new Map(), at = new Map(outs.map((o) => [o, takenAt(o)])), open = (o) => o.myst && !o.ready && !o.no && { myst: true };
    for (const o of outs) if (!at.get(o)) ends.set(o.id, { at: o.expires, end: 'back', ...open(o) });
    for (const o of outs.filter((x) => at.get(x)).sort((a, b) => at.get(a) - at.get(b))) {
      const ready = at.get(o);
      let end = 'done';
      const day = o.mon.shiny ? parisDay(Math.max(now, ready)) : null;
      if (day && (o.day || day) === day) {
        const tier = W.tier(o.mon.id), key = `${day}:${tier}`;
        const n = left.get(key) ?? caps[tier] - (day === today ? used[tier] : 0);
        end = n <= 0 ? 'cap' : 'done';
        left.set(key, end === 'cap' ? n : n - 1);
      }
      ends.set(o.id, { at: ready, end, ...open(o) });
    }
    return ends;
  }
  // Trades and the market go by the game's own clock since v0.6.342 (Clock.steady), put right by its server's: their
  // times are shown as the computer's clock will have them, however far off it is (skew), to the minute: that clock put
  // back by some ms leaves as much of a skew, which would show a whole hour as the minute before it
  const tradeTime = (at) => hourText(at - Math.round(NS.Clock.skew / 6e4) * 6e4);
  const worldEndText = (e) => T()[{ done: 'otDone', cap: 'otCap', back: 'otBack' }[e.end]](tradeTime(e.at));
  // A shiny's chance a trainer takes it, posted at now at a demand of n bars for a trainer's delay of d minutes
  // (WorldTrade.delayMin), as Oa sets its ticks: the first max(SHINY_MIN[n], d × SHINY_SLOW[n]) minutes on, times
  // 1 ± JITTER, then every SHINY_TICK[n] (none: never), each over the market's speed in the hour it starts from, up to
  // 5 minutes before SHINY_LIFE; tick k takes it at max(SHINY_TICK_P, SHINY_TICK_FIRST × SHINY_TICK_DECAY^k), times
  // SHINY_AFTER past SHINY_TARGET; SHINY_SURE always. Over the jitter the ticks move together until one meets an hour's
  // start, the target or the end, so the chance is summed piece by piece
  function takeChance(n, d, now) {
    const C = NS.CONFIG.WORLD_TRADE, W = NS.WorldTrade, M = 6e4, H = 36e5, tx = (C.SHINY_TICK?.[n] || 0) * M;
    if (!tx) return 0;
    if (C.SHINY_SURE?.[n]) return 1;
    const tp = (Array.isArray(C.SHINY_TICK_P) ? C.SHINY_TICK_P[n] : C.SHINY_TICK_P) || 0, tf = C.SHINY_TICK_FIRST?.[n] ?? tp, tr = C.SHINY_TICK_DECAY || 0;
    const end = now + (C.SHINY_LIFE - 5) * M, top = C.SHINY_TARGET?.[n] ? now + C.SHINY_TARGET[n] * M : Infinity, ta = C.SHINY_AFTER ?? 1;
    const speeds = new Map(), speed = (t) => {
      const h = Math.floor(t / H);
      if (!speeds.has(h)) speeds.set(h, W.speed(h * H) || 1);
      return speeds.get(h);
    };
    const first = Math.max(C.SHINY_MIN?.[n] || 0, d * (C.SHINY_SLOW?.[n] || 1)) * M / speed(now);
    const ticks = (j) => { const ts = []; for (let t = now + first * j; t <= end; t += tx / speed(t)) ts.push(t); return ts; };
    const chance = (j) => 1 - ticks(j).reduce((q, t, k) => q * (1 - Math.min(1, Math.max(tp, tf * tr ** k) * (t > top ? ta : 1))), 1);
    let sum = 0;
    for (let j = 1 - C.JITTER; j < 1 + C.JITTER; ) {
      let dt = Infinity;
      for (const t of ticks(j)) for (const b of [(Math.floor(t / H) + 1) * H, end, top]) if (b > t) dt = Math.min(dt, b - t);
      const j2 = Math.min(1 + C.JITTER, j + dt / first);
      sum += (j2 - j) * chance((j + j2) / 2);
      j = j2;
    }
    return sum / (2 * C.JITTER);
  }
  // What a trainer thinks of a shiny traded for want if posted at another time: its demand and delay. shinyDemand and
  // delayMin tell them for now. A species of the newest region has a bonus (WorldTrade.shinyLast) that since v0.6.331
  // shrinks by the day, so against one of another region they are worked out for that time, as those two do.
  function thoughtAt(m, want, at) {
    const C = NS.CONFIG.WORLD_TRADE, W = NS.WorldTrade, sides = !!W.isLast(m.id) - !!W.isLast(want);
    const drift = sides ? (W.shinyLast(at) / W.shinyLast()) ** sides : 1;
    if (drift === 1) return [W.shinyDemand(m, want), W.delayMin(m, want)];
    const quality = W.monScore(m) / W.score(m.id) / (W.monScore({ id: want, level: m.level, ivs: null }) / W.score(want));
    const worth = drift * quality * W.shinyScore(m.id) / W.shinyScore(want);
    return [C.SHINY_DEMAND.filter((x) => worth >= x).length, Math.max(C.MIN, C.BASE * (C.SHINY_WAIT / 1.2 / worth) ** C.K)];
  }
  // The post dialog's row of the exact chance, which the game draws on but does not show, offering a shiny of that
  // species, level and rank for the species wanted at the demand of n bars it shows: for each such shiny you hold in
  // that demand (its IVs count too: WorldTrade.shinyDemand), as the dialog does not say which it is, a range when they
  // differ. Then the hour of the next MARKET_HOURS it is best to post at, when it beats posting now by OT_BETTER
  // points: the market's speed changes with the hour, what a trainer thinks of the trade at most with the day.
  const OT_BETTER = 3;
  function postAskHTML(id, level, rank, want, n, now = NS.Clock.steady()) {
    const W = NS.WorldTrade;
    const mons = (NS.Game.S.mons || []).filter((m) => m.id === id && m.shiny && m.level === level && (m.rank || 0) === rank && W.shinyDemand(m, want) === n && W.delayMin(m, want) != null);
    if (!mons.length) return '';
    const ask = (at) => { const ps = mons.map((m) => +(takeChance(...thoughtAt(m, want, at), at) * 100).toFixed(1)); return { at, lo: Math.min(...ps), hi: Math.max(...ps) }; };
    const text = (a) => `${a.lo === a.hi ? a.lo : `${a.lo}–${a.hi}`}%`;
    const cur = ask(now), hour = Math.floor(now / HOUR) * HOUR;
    let best = cur;
    if (cur.lo < 100) for (let i = 1; i < MARKET_HOURS; i++) { const a = ask(hour + i * HOUR); if (a.lo + a.hi > best.lo + best.hi) best = a; }
    const later = best.lo + best.hi >= cur.lo + cur.hi + 2 * OT_BETTER ? `<small>${T().otAskAt(tradeTime(best.at), text(best))}</small>` : '';
    return `${T().otAsk}<b>${text(cur)}${later}</b>`;
  }
  const hourText = (at) => new Date(at).toLocaleTimeString(lang === 'zh' ? 'zh-CN' : 'en-US', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  // The market over the next MARKET_HOURS. The game draws its mood once an hour, the same for everyone (WorldTrade's
  // moodLevel, 0 quiet to 3 rush), and its Trade screen names this hour's only, over a band of sky. Under that band a
  // strip like the game's weather one has the clock with the mood now, then a tile at each hour it changes: a meter and
  // a tint of the mood from then on, with what it does in its title (mood: the shiny trades that suit you, speed: how
  // often trainers look at yours).
  const MARKET_HOURS = 24;
  function marketRuns(now = NS.Clock.steady()) {
    const W = NS.WorldTrade, hour = Math.floor(now / HOUR) * HOUR, runs = [];
    for (let i = 0; i < MARKET_HOURS; i++) {
      const at = hour + i * HOUR, lv = W.moodLevel(at);
      if (![0, 1, 2, 3].includes(lv)) return [];
      if (runs.at(-1)?.lv === lv) runs.at(-1).end = at + HOUR;
      else runs.push({ at, end: at + HOUR, lv, mood: W.mood(at), speed: W.speed(at) });
    }
    return runs;
  }
  function decorateMarket() {
    const band = document.querySelector('.map-region.ot > .mkt-fx'), old = document.querySelector('.map-region.ot > .cc-mkt');
    if (!band && !old) return;
    const runs = band && typeof NS?.WorldTrade?.moodLevel === 'function' ? marketRuns() : [];
    if (!runs.length) { old?.remove(); return; }
    const d = new Date(), state = `${lang}|${Math.floor(d / 6e4)}|${tradeTime(runs[0].at)}`;
    if (old?.dataset.state === state) return;   // identical writes would retrigger the page observer
    const t = T(), meter = '<i><u></u><u></u><u></u><u></u></i>';
    const tip = (r) => esc(t.mktTip(tradeTime(r.at), tradeTime(r.end), t.mktMoods[r.lv], r.mood, r.speed));
    const el = old || document.createElement('div');
    el.className = 'cc-mkt';
    el.dataset.state = state;
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', t.mktAhead);
    el.innerHTML = `<div>${runs.map((r, i) => (i ? `<span class="cc-mkh m${r.lv}" title="${tip(r)}">${meter}<b>${tradeTime(r.at)}</b></span>`
      : `<span class="cc-mknow m${r.lv}" title="${tip(r)}">${meter}<b>${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}</b></span>`)).join('')}</div>`;
    if (!old) band.after(el);
  }
  // The game's Trade screen: a line under each of your world offers, and the exact chance in the dialog posting a shiny
  // for a species a trainer wants, after the game's demand row: its give box marked shiny, the demand (only the world
  // trade's) not none; a mystery shiny wanted, the one the game draws unknown, has none
  function decorateTrade() {
    const btns = document.querySelectorAll('.ot-link [data-wd]'), ends = btns.length ? worldEnds() : null;
    for (const b of btns) {
      const card = b.closest('.ot-link'), end = ends.get(b.dataset.wd);
      let el = card.querySelector(':scope > .cc-ot');
      if (!end) { el?.remove(); continue; }
      if (!el) {
        el = document.createElement('div');
        card.append(el);
      }
      const text = worldEndText(end), state = `${lang}|${end.end}|${text}`;
      if (el.dataset.state === state) continue;   // identical writes would retrigger the page observer
      el.dataset.state = state;
      el.className = `cc-ot cc-ot-${end.end}`;
      const t = T();
      el.title = [end.myst ? t.otMyst : t.otTip, t.otTips[end.end]].filter(Boolean).join('\n');
      el.textContent = text;
    }
    const dem = document.querySelector('.ot-dlg .dc-facts .ot-dem:not(.d0)'), dlg = dem?.closest('.ot-dlg');
    const give = dlg?.querySelector('.ot-box.give'), img = give?.querySelector(':scope > .shiny-ico') && give.querySelector('img[data-id]');
    const want = img && dlg.querySelector('.ot-box.get img[data-id]');
    if (!want) return;
    const lv = give.querySelector('.ot-lv'), html = postAskHTML(+img.dataset.id, +/(\d+)\D*$/.exec(lv?.textContent)?.[1],
      RANKS.indexOf(lv?.querySelector('b')?.textContent ?? ''), +want.dataset.id, +/\bd(\d)\b/.exec(dem.className)[1]);
    const facts = dem.closest('.dc-facts');
    let row = facts.querySelector('.cc-otp');
    if (!html || row?.dataset.state === html) return;
    if (!row) {
      row = document.createElement('div');
      row.className = 'dc-fact cc-otp';
      facts.append(row);
    }
    row.dataset.state = html;
    row.title = T().otAskTip;
    row.innerHTML = html;
  }

  // ---------- The game's page: our additions to its cards, put back as it redraws them ----------
  let pageRaf = 0;
  function decoratePage() {
    pageRaf = 0;
    decorateDex();
    noteCard();
    decorateTastes();
    part('candies', decorateCandies);
    decorateMarket();
    decorateTrade();
    part('title', decorateTitle);
  }
  function watchPage() {
    const observer = new MutationObserver(() => { if (!pageRaf) pageRaf = requestAnimationFrame(decoratePage); });
    observer.observe(document.body, { childList: true, subtree: true });
    // A card's button can open its window before the frame that would note the card
    document.addEventListener('click', (e) => { if (e.target.closest?.('.mon-card')) noteCard(); }, true);
  }

