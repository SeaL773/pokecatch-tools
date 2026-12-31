  // ---- Training tried out, on a fight's card ----
  // A figure with its unit small beside it: the digits in the game's font, the words in the panel's
  const tryNum = (text) => esc(text).replace(/\d(?:[\d.,]*\d)?%?/g, (n) => `<i>${n}</i>`);
  // The time a catch takes on average, one Ball a win, each at the game's chance for it; the wins an hour
  const tryCatchMs = (f, r) => btRunSecs(tryPer(r)) * 1000 * cxBalls(f.id, f.tier === BT_CHROMA);
  const tryHourly = (r) => Math.round((36000 / btRunSecs(tryPer(r)))) / 10;
  // How far the runs got, to a tenth of a percent near the end, where little is left to tell by
  const tryFarPct = (r) => (r.far < 0.9 ? Math.round(100 * r.far) : Math.round(1000 * r.far) / 10);
  const tryCatches = (f) => f.tier === BT_CHROMA || f.tier === BT_MCAP;
  // A Pokémon as changed: its sprite with its rank, a spark when shiny, and its level when it is not at the top
  const tryPic = (m) => `<span class="cc-pic">${spr(m.id, 44, 42, !!m.shiny)}${shinyBadge(m)}${rankBadge(m.rank || 0)}${m.level < NS.CONFIG.MAX_LEVEL ? `<i class="cc-lvb">${m.level}</i>` : ''}</span>`;
  // What it is in words: level, rank, shininess (bare: its badges and settings show those two already) and the stats its
  // tastes raise and lower
  function trySays(m, bare = false) {
    const t = T(), { up, dn } = tryTasteOf(m), pct = (n) => Math.round(100 * n);
    return [`Lv.${m.level}`, !bare && m.rank && t.rankTip(RANKS[m.rank] || m.rank), !bare && m.shiny && t.monShiny, ...up.map(([k, n]) => t.tryUp(t.gtStats[k], pct(n))), dn && t.tryDn(t.gtStats[dn], pct(NS.CONFIG.TASTES.DIS0))].filter(Boolean).join(' · ');
  }
  // tryPic in a list's picture column, saying in words what it shows
  function trySp(m) {
    const says = esc(trySays(m));
    return `<span class="cc-sp" role="img" aria-label="${says}" title="${says}">${tryPic(m)}</span>`;
  }
  // The answer: the chance, a win's time, and the time to a catch or the wins an hour of a fight won again and again,
  // as the team is now, with what the team it started from had under each; while neither wins a run, how far they get in
  // place of the times. Green or red once clearly better or worse on the same runs (tryClear); not clearly either, the
  // chance says so.
  function tryResultHTML(f, x) {
    const t = T(), a = x.res.get(trySig(x.slots)), b = x.res.get(trySig(x.from)), same = trySig(x.slots) === trySig(x.from);
    const both = !same && a?.n === b?.n && a, side = !both ? 0 : tryClear(f, a, b) ? 1 : tryClear(f, b, a) ? -1 : 0;
    const secs = (r) => (r.wins ? t.trySecs(Math.round(btRunSecs(r.steps))) : '—'), win = [t.tryWin, (r) => `${Math.round((100 * r.wins) / r.n)}%`, (r) => r.wins / r.n, a && t.btWon(a.wins, a.n)];
    const figs = a && !a.wins && !b?.wins ? [win, [t.tryFar, (r) => `${tryFarPct(r)}%`, (r) => r.far, t.tryFarTip]] : [
      win,
      [t.tryTime, secs, (r) => -(r.wins ? r.steps : Infinity)],
      ...(tryCatches(f) ? [[t.tryCatch, (r) => (r.wins ? ugHM(tryCatchMs(f, r)) : '—'), (r) => -tryPer(r), t.tryCatchTip(cxPct(f.id, f.tier === BT_CHROMA))]]
        : tryAgain(f) ? [[t.tryHour, (r) => t.tryWins(r.wins ? tryHourly(r) : 0), (r) => -tryPer(r)]] : []),
    ];
    // Of the team as it started, the runs won in place of what it had before
    const note = both && a.n === x.nf && !side ? `<em title="${esc(t.btNear)}">${t.tryNear}</em>` : same && a ? `${a.wins}/${a.n}` : '';
    return `<div class="cc-tryfigs">${figs.map(([label, say, val, tip], i) => {
      const way = both ? Math.sign(val(a) - val(b)) || 0 : 0;
      return `<div${tip ? ` title="${esc(tip)}"` : ''}><small>${label}</small><b${side && way === side ? ` class="${side > 0 ? 'cc-okc' : 'cc-btlo'}"` : ''}>${a ? tryNum(say(a)) : x.slots.length ? '…' : '—'}</b><small>${same || !b ? '' : t.tryWas(esc(say(b)))}${i ? '' : note}</small></div>`;
    }).join('')}</div>`;
  }
  // What each of the team does in its runs, under its place, on the core (play.tally): its share of the damage, drawn
  // against the most of any, and how many of its attacks hit; each word over its figure where the card is narrow
  function tryDoesHTML(x) {
    if (x.nf !== BT_CORE_FINAL || !x.slots.length) return '';
    const t = T(), who = x.res.get(trySig(x.slots))?.who, pct = (v) => Math.round(100 * v), most = Math.max(...(who || []).map((w) => w.share), 0.01), say = (s) => esc(s).replace(/^(\S+) /, '<em>$1</em>');
    const one = (w) => { const hit = w.hit == null ? '–' : `${pct(w.hit)}%`; return `<div title="${esc(t.tryDoes(pct(w.share), hit))}"><i style="width:${pct(w.share / most)}%"></i><b>${say(t.tryDealt(pct(w.share)))}</b><small>${say(t.tryHits(hit))}</small></div>`; };
    return `<div class="cc-trydoes">${x.slots.map((_, i) => (who ? one(who[i]) : '<div></div>')).join('')}</div>`;
  }
  // The place picked: its Pokémon, what can be set on it, and what that takes of yours. It is not to be made shiny, or
  // left plain again, where the team would then hold it twice
  function tryEditHTML(f, x) {
    const t = T(), s = x.slots[x.sel], m = tryMon(s), own = !!btMon(s.mon.uid), C = NS.CONFIG, { up, dn } = tryTasteOf(m), ups = up.map(([k]) => k);
    const row = (label, items) => `<span>${label}</span><div class="cc-seg cc-wide" role="group" aria-label="${esc(label)}">${items}</div>`;
    const opt = (what, v, on, text, tip = '') => `<button type="button" data-try="${what}" data-tv="${v}"${on ? ' class="cc-sel"' : ''} aria-pressed="${on}"${tip ? ` title="${esc(tip)}"` : ''}>${text}</button>`;
    const block = (k) => `<img src="${esc(itemSrc(NS.TASTES.ITEM[k]))}" alt="">`, stat = (what, on) => NS.TASTES.ORDER.map((k) => opt(what, k, on(k), `${block(k)}${t.gtStats[k]}`, itemName(NS.TASTES.ITEM[k]))).join('');
    const pill = (what, on, text, off = false) => `<button type="button" class="cc-ptog${on ? ' cc-on' : ''}" data-try="${what}" aria-pressed="${on}"${off ? ' disabled' : ''}>${on ? ico('check') : ''}${text}</button>`;
    const btn = (what, text) => `<button type="button" class="cc-radd" data-try="${what}">${text}</button>`;
    // A rank up counts as levelled back to full, so there is no level left to set
    const other = () => x.slots.map((z) => (z === s ? { mon: s.mon, ed: { ...s.ed, shiny: !s.ed.shiny } } : z));
    const pills = [s.mon.level < C.MAX_LEVEL && !(s.ed.rank > (s.mon.rank || 0)) ? pill('full', !!s.ed.full, `Lv.${C.MAX_LEVEL}`) : '', s.mon.shiny ? '' : pill('shiny', !!s.ed.shiny, t.monShiny, !tryFits(f, other()))].join('');
    const cost = tryCostHTML(s);
    return `<div class="cc-tryed"><div class="cc-tryh"><b>${nameOf(m.id)}</b>`
      + `${btn('pick', t.trySwap)}${x.slots.length > 1 ? btn('drop', t.tryDrop) : ''}${tryWas(f, x, x.sel) ? btn('undo', t.tryUndo) : ''}</div><small>${esc(trySays(m, true))}${own ? '' : ` · ${t.tryNew}`}</small>`
      + `<div class="cc-tryrows">${row(t.tryRank, Array.from({ length: C.UNDERGROUND.RANK_MAX + 1 }, (_, r) => opt('rank', r, (m.rank || 0) === r, RANKS[r] || '0')).join(''))}`
      + `${NS.TASTES ? row(t.tryLike, stat('up', (k) => ups.includes(k))) + row(t.tryHate, stat('dn', (k) => dn === k)) : ''}</div>`
      + `${pills ? `<div class="cc-ptogs">${pills}</div>` : ''}${cost ? `<div class="cc-btc cc-tryneed">${t.tryNeeds}${cost}</div>` : ''}</div>`;
  }
  // What a change takes (tryCosts), as the game's pictures of it: the gems, of either type, with those you hold and how
  // many of the rest these can be fused into, the Pokéblocks, with those you hold where they are too few, and the level;
  // '' for one you have yet to get
  function tryCostHTML(s) {
    const t = T(), { rank, taste, full } = tryCosts(s), out = [];
    const chip = (icons, text, title) => out.push(`<span class="cc-tryc" title="${esc(title)}">${icons.map((id) => `<img src="${esc(itemSrc(id))}" width="16" height="16" alt="">`).join('')}${esc(text)}</span>`);
    if (rank) {
      const keys = rank.keys.map((k) => String(k).split(':'));
      chip(keys.map(([type]) => `gem-${type}`), t.tryGems(t.puTiers[keys[0][1]] || '', rank.need, rank.have, rank.fuse), keys.map(([type, tier]) => t.puGem(t.typeNames[type] || type, tier)).join(t.tryOr));
    }
    const block = (id, n) => { const have = NS.Game.itemCount(id) || 0; if (n) chip([id], t.tryBlocks(n, have < n ? have : null), itemName(id)); };
    if (taste) { block('mystery-candy', taste.rainbow); if (taste.k) block(NS.TASTES.ITEM[taste.k], taste.fed); }
    if (full) out.push(`<span class="cc-tryc">${esc(t.btTrained(NS.CONFIG.MAX_LEVEL))}</span>`);
    return out.join('');
  }
  // The box for the place picked, asked for as the game's boxes are: a search and a type, then the shiny or the favourite
  // ones, those you have yet to get, and the order; then a page of it, each one's name under it, those yet to get dashed
  function tryPickHTML(f, x) {
    const t = T(), b = x.box, list = x.pool ? tryList(f, x) : [], pages = Math.max(1, Math.ceil(list.length / TRY_PAGE));
    b.page = Math.max(0, Math.min(b.page, pages - 1));
    const pill = (k, icon, text) => `<button type="button" class="cc-ptog${b[k] ? ' cc-on' : ''}" data-try="box" data-tv="${k}" aria-pressed="${b[k]}">${icon}${text}</button>`;
    const menu = (k, label, now, items) => `<select data-try-ask="${k}" aria-label="${esc(label)}" title="${esc(label)}">${items.map(([v, text]) => `<option value="${esc(v)}"${v === now ? ' selected' : ''}>${esc(text)}</option>`).join('')}</select>`;
    const tile = ({ m, neu }) => `<button type="button" class="cc-trym${neu ? ' cc-new' : ''}" data-try="take" data-tv="${esc(m.uid)}" title="${esc([rawName(m.id), trySays(m), neu && t.tryNew].filter(Boolean).join(' · '))}">${tryPic(m)}<small>${nameOf(m.id)}</small></button>`;
    return `<div class="cc-tryed"><div class="cc-trybox"><input class="cc-search" type="search" data-try-ask="q" value="${esc(b.q)}" placeholder="${esc(t.trySearch)}" aria-label="${esc(t.trySearch)}">${menu('type', t.tryType, b.type, [['', t.tryTypes], ...Object.entries(t.typeNames)])}${x.slots.length ? `<button type="button" class="cc-radd" data-try="back">${t.tryBack}</button>` : ''}`
      + `<div class="cc-ptogs">${pill('shiny', spark(), t.monShiny)}${pill('fav', ico('star'), t.tryFav)}${pill('neu', '', t.tryNeu)}</div>${menu('sort', t.trySort, trySort, TRY_SORTS.map((k) => [k, t.trySorts[k]]))}</div>`
      + (list.length ? `<div class="cc-trygrid${pages > 1 ? ' cc-tryfull' : ''}">${list.slice(b.page * TRY_PAGE, (b.page + 1) * TRY_PAGE).map(tile).join('')}</div>${pagerHTML(b.page, pages, 'data-try="page" data-tv', t.tryCount(num(list.length)))}`
        : `<div class="cc-btc">${x.pool ? t.tryNoHit : t.tryWait}</div>`) + '</div>';
  }
  // A Pokémon to train as found: its name, what it evolves into with it; and its training in words: the rank or level now
  // and to be, and the stat its taste raises
  const tryName = (s) => { const m = tryMon(s); return m.id === s.mon.id ? nameOf(m.id) : esc(T().btEvolved(rawName(s.mon.id), rawName(m.id))); };
  function tryGrows({ mon, ed, ...s }) {
    const t = T(), up = ed.taste?.up[0], roman = (n) => RANKS[n] || n || 0;
    return [ed.rank != null ? t.tryPlanRank(roman(mon.rank), roman(ed.rank)) : ed.full ? t.tryPlanLevel(mon.level, tryMon({ mon, ed, ...s }).level) : '', up ? t.tryUp(t.gtStats[up], Math.round(100 * NS.CONFIG.TASTES.CAP)) : ''].filter(Boolean);
  }
  // × at the end of one found, which leaves it untrained and finds again; and those left so, each to train again
  const trySkipBtn = (s) => `<button type="button" class="cc-qx" data-try="skip" data-tv="${s.mon.id}" title="${esc(T().trySkip)}" aria-label="${esc(`${rawName(s.mon.id)}: ${T().trySkip}`)}">${ico('x')}</button>`;
  const trySkipsHTML = () => (trySkip.size ? `<div class="cc-chips cc-tryskips"><span class="cc-btc">${T().trySkips}</span>${[...trySkip].map((id) => `<button type="button" class="cc-chip" data-try="skip" data-tv="${id}" title="${esc(T().trySkipBack)}"><span class="cc-sp">${spr(id, 44, 42)}</span>${nameOf(id)}${ico('x')}</button>`).join('')}</div>` : '');
  // What Find what to train found, the best first: each Pokémon of the box with whom it takes the place of, its training
  // and what that takes, what it brings in this fight (the time to a catch it saves, or the wins an hour, the chance, or
  // how far it gets that it adds, or the time of a win it saves) over what that comes to, and Try, which puts it in the
  // team above, or takes it out again
  function tryFindsHTML(f, x) {
    const t = T(), F = x.find;
    if (!F?.list) return '';
    if (F.plan) return tryPlanHTML(f, x);
    if (!F.list.length) return `<div class="cc-btc">${F.sure ? t.trySure : t.tryNone(tryHave)}</div>`;
    const sig = trySig(x.slots), chance = (r) => Math.round((100 * r.wins) / r.n), hour = (r) => (r.wins ? tryHourly(r) : 0), secs = (r) => Math.round(btRunSecs(r.steps));
    // What it brings, then what that makes; a team that never won before has no time to save
    const far = (r, b) => [`+${+(tryFarPct(r) - tryFarPct(b)).toFixed(1)}%`, t.tryFarTo(tryFarPct(r))], less = (r, b) => tryPer(r) < tryPer(b);
    const gain = (r, b) => (!r.wins ? far(r, b)
      : tryAgain(f) && !b.wins ? [`${t.tryWin} ${chance(r)}%`, tryCatches(f) ? ugHM(tryCatchMs(f, r)) : t.tryPerHour(hour(r))]
      : tryCatches(f) && less(r, b) ? [`−${ugHM(tryCatchMs(f, b) - tryCatchMs(f, r))}`, ugHM(tryCatchMs(f, r))]
      : tryAgain(f) && less(r, b) ? [`+${t.tryWins(+(hour(r) - hour(b)).toFixed(1))}`, t.tryPerHour(hour(r))]
      : chance(r) > chance(b) ? [`+${chance(r) - chance(b)}%`, `${t.tryWin} ${chance(r)}%`]
      : r.wins < r.n ? far(r, b) : [`−${t.trySecs(secs(b) - secs(r))}`, t.trySecs(secs(r))]);
    const row = (it, n) => {
      const s = it.slots[it.i], was = F.team[it.i], r = it.r, on = trySig(it.slots) === sig, [more, makes] = gain(r, F.ref);
      const place = !was ? t.tryJoins : was.mon.uid === s.mon.uid ? t.tryIn : t.tryFor(tryMon(was).id === tryMon(s).id ? null : rawName(tryMon(was).id));
      return `<li>${trySp(tryMon(s))}<span class="cc-btname"><b>${tryName(s)}</b><small>${esc(place)}</small></span>`
        + `<span class="cc-btk" title="${esc(t.btWon(r.wins, r.n))}"><b class="cc-okc">${tryNum(more)}</b><span class="cc-btt">${esc(makes)}</span></span>`
        + `<small class="cc-trytake">${tryGrows(s).map((g) => `<span class="cc-tryc">${esc(g)}</span>`).join('')}${tryCostHTML(s)}</small>`
        + `<button type="button" class="cc-radd${on ? ' cc-in' : ''}" data-try="use" data-tv="${n}" aria-pressed="${on}">${on ? ico('check') : ''}${on ? t.tryUsed : t.tryUse}</button>${trySkipBtn(s)}</li>`;
    };
    return `<ol class="cc-tryfinds">${F.list.map(row).join('')}</ol>${F.sig === sig ? '' : `<div class="cc-btc">${t.tryOld}</div>`}`;
  }
  // The least training found for the fight (tryPlan): what the team comes to and takes in all, with what you are short of
  // (tryBill) and Try, which puts it in the editor, or the one before it back; then each of it, the most to train first:
  // its rank or level now and to be, the stat its taste raises, and what they take
  function tryPlanHTML(f, x) {
    const t = T(), { never, far, slots, r, most, but, have } = x.find.plan, pct = (v) => Math.round(100 * v);
    if (never) return `<div class="cc-btc">${t.tryPlanNever(pct(far), but, have)}</div>`;
    const on = trySig(x.slots) === trySig(slots), train = slots.filter((s) => Object.keys(s.ed).length), short = tryBill(train);
    const costs = train.map((s) => tryCosts(s)), sum = (of) => costs.reduce((n, c) => n + of(c), 0), gems = sum((c) => c.rank?.need || 0), blocks = sum((c) => (c.taste ? (c.taste.rainbow || 0) + c.taste.fed : 0));
    const when = tryCatches(f) ? `${t.tryCatch} ${ugHM(tryCatchMs(f, r))}` : tryAgain(f) ? t.tryPerHour(tryHourly(r)) : '';
    const row = (s) => {
      const grows = tryGrows(s), cost = tryCostHTML(s);
      return `<li>${trySp(tryMon(s))}<span class="cc-btname"><b>${tryName(s)}</b></span>`
        + `<span class="cc-btk">${grows.length ? `<b>${esc(grows[0])}</b>${grows[1] ? `<span class="cc-btt">${esc(grows[1])}</span>` : ''}` : `<span class="cc-okc">${t.tryPlanReady}</span>`}</span>`
        + `${cost ? `<small class="cc-trytake">${cost}</small>` : ''}${grows.length ? trySkipBtn(s) : ''}</li>`;
    };
    return `<ol class="cc-tryfinds cc-tryplan"><li class="cc-tryall"><span class="cc-btname"><b>${tryNum([t.tryPlanWin(Math.round((100 * r.wins) / r.n)), when].filter(Boolean).join(' · '))}</b>`
      + `<small>${esc(train.length ? t.tryPlanSum(train.length, [gems && t.tryGemsN(gems, short.gems), blocks && t.tryBlocksN(blocks, short.blocks)].filter(Boolean)) : t.tryPlanReady)}</small></span>`
      + `<button type="button" class="cc-radd${on ? ' cc-in' : ''}" data-try="use" data-tv="plan" aria-pressed="${on}">${on ? ico('check') : ''}${on ? t.tryUsed : t.tryUse}</button></li>`
      + `${[...slots].sort((a, b) => tryToll([b]) - tryToll([a])).map(row).join('')}</ol>${most < TRY_GOAL ? `<div class="cc-btc">${t.tryPlanMost(pct(most), but, have)}</div>` : ''}`;
  }
  // How far Find what to train has got: by the runs, of the strongest team half of it; then by the steps cutting its
  // training down, which are only counted, as how many it takes shows at the end. Never going back when one finds it has
  // more to play
  function tryFindAt(F, job) {
    const runs = job.total ? Math.min(1, job.runs / job.total) : 0;
    return (F.shown = Math.max(F.shown || 0, F.step === 'one' ? runs : F.step === 'most' ? runs / 2 : F.step ? 1 - 0.5 * 0.75 ** F.tries : 0));
  }

  // The fold under a fight worked out, and the editor in it: the answer, the team to pick a place of, with what each does
  // under it, that place or the Pokémon to put there, then Find what to train, held to what you hold if so asked, where
  // any training can be had. The bar keeps its place while nothing is played, so what is below does not move, and the
  // search keeps what is typed.
  function tryHTML(f) {
    trySync();
    const t = T(), x = btTry?.key === f.key ? btTry : null;
    const fold = `<div class="cc-tryfold"><button type="button" class="cc-foldbtn" data-try-open="${esc(f.key)}" aria-expanded="${!!x}">${ico('down')}<span>${t.tryOpen}</span></button>${helpBtn('try')}</div>`;
    if (!x) return `<div class="cc-try">${fold}</div>`;
    const sig = trySig(x.slots), F = x.find, on = btJob === x.job, r = x.res.get(sig), base = x.res.get(trySig(x.from));
    const p = F?.on && r?.n === x.nf ? tryFindAt(F, x.job) : ((r?.n || 0) + (base?.n || 0)) / (2 * x.nf), act = (what, text, off = false) => `<button type="button" class="cc-radd" data-try="${what}"${off ? ' disabled' : ''}>${text}</button>`;
    const held = tryRanks() || tryTastes() ? `<button type="button" class="cc-ptog${tryHave ? ' cc-on' : ''}" data-try="have" aria-pressed="${tryHave}">${tryHave ? ico('check') : ''}${t.tryHave}</button>` : '';
    const tile = (s, i) => {
      const m = tryMon(s), ed = trySig([s]) !== trySig([trySlot(s.mon)]) || !x.from.some((z) => z.mon.uid === s.mon.uid);
      return `<button type="button" class="cc-trym${i === x.sel ? ' cc-sel' : ''}${ed ? ' cc-mod' : ''}" data-try="slot" data-tv="${i}" aria-pressed="${i === x.sel}" title="${esc([rawName(m.id), trySays(m), ed && t.tryEdited].filter(Boolean).join(' · '))}">${tryPic(m)}</button>`;
    };
    const add = x.slots.length < btSize(f) ? `<button type="button" class="cc-trym cc-new${x.sel === x.slots.length ? ' cc-sel' : ''}" data-try="slot" data-tv="${x.slots.length}" aria-label="${esc(t.tryAdd)}" title="${esc(t.tryAdd)}">${ico('plus')}</button>` : '';
    const state = x.update ? t.btUpdWait : x.failed ? t.btFail : on && x.job.waits ? t.simWaits : !on && (btJob || btAll) && tryNext(x) ? t.btQueued
      : !F?.on ? '' : F.step === 'most' ? t.tryStepMost(tryHave) : F.step === 'less' ? t.tryStepLess(F.left, Math.round(100 * F.odds)) : F.step ? t.tryStepOne : '';
    return `<div class="cc-try">${fold}${tryResultHTML(f, x)}<div class="cc-bar"${on ? '' : ' hidden'}><i style="width:${Math.round(100 * Math.min(1, p))}%"></i></div>`
      + `<div class="cc-trybar" role="group" aria-label="${esc(t.tryTeam)}">${x.slots.map(tile).join('')}${add}</div>${tryDoesHTML(x)}${x.pick || !x.slots[x.sel] ? tryPickHTML(f, x) : tryEditHTML(f, x)}`
      + `<div class="cc-tryact">${F?.on ? act('stop', t.btStop) : act('find', t.tryFindBtn, !x.slots.length)}${held}${sig === trySig(x.from) ? '' : act('reset', t.tryReset)}${x.slots.length ? act('clear', t.tryClear) : ''}${state ? `<span class="cc-btc">${state}</span>` : ''}</div>${trySkipsHTML()}${tryFindsHTML(f, x)}</div>`;
  }
