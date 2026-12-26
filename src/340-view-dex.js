  function dexControls() {
    const t = T(), regions = (NS?.STORY?.REGIONS || []).filter((r) => Array.isArray(r.dex)), scopes = ['national', 'current', 'open', ...regions.map((r) => r.key)];
    if (!scopes.includes(dexScope)) dexScope = 'national';
    if (!scopes.includes(stoneScope)) stoneScope = 'national';
    const scopeList = [['national', t.dexNational], ['current', t.dexCurrent], ['open', t.dexOpen],
      ...regions.map((r) => [r.key, regionName(r.key) + (ADV() && regionOpen(r.key) ? '' : ` · ${t.dexLocked}`)])];
    setOptions(panel.querySelector('[data-dex-scope]'), scopeList, dexScope, t.dexScope);
    setOptions(panel.querySelector('[data-dex-filter]'), [['all', t.dexAll], ['missing', t.dexMissing], ['owned', t.dexHeld], ['lost', t.dexLost], ['never', t.dexNever]], dexFilter, t.dexFilter);
    const q = panel.querySelector('[data-dex-q]'), forms = panel.querySelector('[data-dex-forms]');
    q.placeholder = t.dexSearch;
    if (document.activeElement !== q && q.value !== dexQuery) q.value = dexQuery;
    forms.checked = dexForms;
    forms.parentElement.title = t.dexFormsTip;
    // The Mega Stones' bar, laid out as the Pokémon's: a search, then in the fold the kind of stone and the way, then
    // region and status (of that kind)
    setOptions(panel.querySelector('[data-stone-scope]'), scopeList, stoneScope, t.dexScope);
    stoneFilter = oneOf(stoneFilter, ['all', 'missing', 'got', 'use'], 'all');
    setOptions(panel.querySelector('[data-stone-filter]'), [['all', t.dexAll], ['missing', t.stoneMissing], ['got', t.stoneGot], ['use', t.stoneUnused]], stoneFilter, t.dexFilter);
    setOptions(panel.querySelector('[data-stone-way]'), [['all', t.stoneWays.all], ...STONE_CATS.map(([k]) => [k, t.stoneWays[k]])], stoneWay, t.stoneWay);
    const sq = panel.querySelector('[data-stone-q]');
    sq.placeholder = t.dexSearch;
    if (document.activeElement !== sq && sq.value !== stoneQuery) sq.value = stoneQuery;
    panel.querySelectorAll('[data-stonekind]').forEach((b) => {
      const on = b.dataset.stonekind === stoneKind;
      b.classList.toggle('cc-sel', on); b.setAttribute('aria-pressed', on);
      b.lastElementChild.textContent = t.stoneKind[b.dataset.stonekind];
    });
    panel.querySelectorAll('[data-dexview]').forEach((b) => { b.classList.toggle('cc-sel', b.dataset.dexview === dexView); b.setAttribute('aria-pressed', b.dataset.dexview === dexView); });
    // One row for the Pokémon and the stones: the search (and Forms), then Filter, which names how many filters are set
    // and opens the rest under the row; the Shiny Pokédex picks its region on its own page
    const stones = dexView === 'stones', open = store.get('dexFiltersOpen', false) === true;
    const set = stones ? [stoneKind !== 'normal', stoneWay !== 'all', stoneScope !== 'national', stoneFilter !== 'all'] : [dexScope !== 'national', dexFilter !== 'all'];
    const count = set.filter(Boolean).length;
    panel.querySelectorAll('.cc-dextop .cc-dexbar').forEach((el) => {
      el.hidden = dexView === 'shiny' || el.hasAttribute('data-stonebar') !== stones || (el.hasAttribute('data-dexfold') && !open);
    });
    panel.querySelectorAll('[data-dex-fold]').forEach((b) => {
      b.setAttribute('aria-expanded', open); b.classList.toggle('cc-on', count > 0);
      b.lastElementChild.textContent = count ? `${t.dexFilters} ${count}` : t.dexFilters;
    });
  }
  function setOptions(el, list, value, label) {
    const html = list.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
    if (el.innerHTML !== html) el.innerHTML = html;
    el.value = value;
    el.setAttribute('aria-label', label);
  }
  const spotText = (s) => spotWhere(s) + (s.on ? '' : ` · ${s.req ? reqText(s.req) : offNeed(s) || T().dexWait}`) + rateText(s);
  // Text that breaks after a dot or an arrow between its parts, never before one, nor inside a level
  const dotted = (s) => esc(s).replace(/ ([·→]) /g, '\u00a0$1 ').replaceAll('Lv ', 'Lv\u00a0');
  // HTML as the parts of a row's one line (.cc-line), cut before each dot, arrow, slash or comma and before a bracket, never
  // inside one, a tag or an element: a part that does not fit drops out of sight whole. The line's tooltip has all of it
  const lineBits = (html) => html.split(/(?![^（(]*[)）]|[^<>]*>|[^<]*<\/)(?=[，；（]|\s[·→]\s| \/ |\s\()/).map((x) => `<span class="cc-bit">${x}</span>`).join('');
  const lineTip = (html) => html.replace(/<span class="cc-rate">/g, ' · ').replace(/<img[^>]* alt="([^"]*)"[^>]*>|<[^>]+>/g, '$1');
  // A source as the rows show it: at, the start of its text, says where; what follows its dot stands apart
  const srcHTML = (text, at, cls = '') => {
    const rest = text.slice(at.length + 3);
    return `<span class="cc-src${cls}"><span class="cc-from">${lineBits(dotted(at))}</span>${rest ? `<span class="cc-rate">${lineBits(dotted(rest))}</span>` : ''}</span>`;
  };
  const howHTML = (h, cut = (x) => x) => srcHTML(cut(howText([h])), cut(howMethodText(h)), h.gone || h.done || h.blocked ? ' cc-gone' : '');
  const spotHTML = (s, rated = true) => { const all = spotText(s); return srcHTML(rated ? all : all.slice(0, all.length - rateText(s).length), spotWhere(s)); };
  // A figure at a row's right, large between its two words: how often a Pokémon comes, what a stone still takes
  const tallyHTML = ([a, b], n, tip = '') => `<span class="cc-every"${tip ? ` title="${esc(tip)}"` : ''}><span>${a ? a + ' ' : ''}<b>${n}</b></span><small>${b}</small></span>`;
  const tallyText = ([a, b], n) => [a, n, b].filter(Boolean).join(' ');
  // The same rate as a closed row has it at its right (its tooltip the whole line's words)
  const everyHTML = (s) => {
    const n = rateEvery(s);
    return n ? tallyHTML(T().dexEvery, num(n), rateText(s).slice(3)) : '';
  };
  // A row's source in one line: the lower form to evolve (the one you have, from its own stage on), its roaming or
  // legend zone state, its best spot or another method, one that still gives it first; the others show in the opened row
  function dexSourceHTML(r, rated = true) {
    const t = T();
    if (r.plan) {
      const own = r.held != null, via = t.dexVia(rawName(own ? r.held : r.plan.from), evolveHow(own ? stepsUp(r.held, r.id) : r.plan.steps), own);
      return srcHTML(via, via, own ? ' cc-ready' : '');
    }
    if (r.roamerCaught) return lineBits(dotted(t.dexRoamDone));
    if (r.zone) { const zone = t.dexZone(zoneName(r.zone.zone)); return srcHTML(`${zone} · ${zoneStateText(r.zone, r.id)}`, zone); }
    if (r.spot) return spotHTML(r.spot, rated);
    if (r.huntable) return lineBits(dotted(t.roamMoving));
    const how = howOf(r.id);
    return how.length ? howHTML(how.find((h) => !h.gone && !h.done && !h.blocked) || how[0]) : lineBits(dotted(t.dexNoRoute));
  }
  // Every source of an opened row: its lower form, roaming or zone line, each spot of every opened region by rate, then
  // each other method. A Mega or a pattern of another part of the world has no spot.
  function dexMore(r) {
    const lines = [], roam = isRoamer(r.id);
    if (r.plan || r.roamerCaught || r.zone || roam) lines.push(dexSourceHTML(r));
    if (!roam && !noHunt(r.id)) {
      const spots = [];
      for (const { key } of NS.STORY.REGIONS || []) if (key && regionOpen(key)) spots.push(...(spotIndex(key).get(r.id) || []));
      lines.push(...spots.sort((a, b) => spotRate(b) - spotRate(a) || shownRate(b) - shownRate(a)).map((s) => spotHTML(s)));
    }
    lines.push(...howOf(r.id).map((h) => howHTML(h)));
    return lines.length ? [...new Set(lines)] : [dotted(T().dexNoRoute)];
  }
  // The game's own Pokédex card, stepping through the rows listed here; it only shows
  function openDexCard(id) {
    const list = dexList().map((r) => r.id);
    Promise.resolve().then(() => NS.Screens?.pokedex?.openCard?.(id, list.includes(id) ? list : [id])).catch(() => {});
  }
  const DEX_PAGE = 30;
  // A list's title: what stands beside it at the right (meta) gives way part by part, the last first, and the row's
  // tooltip has all of it
  const listTitle = (title, meta, help = '') => `<div class="cc-label"${meta ? ` title="${esc(meta)}"` : ''}><span>${title}</span>${meta ? `<span class="cc-meta cc-fit">${lineBits(esc(meta))}</span>` : ''}${help}</div>`;
  // The mark of one held, a ball: it stands at a row's right end, where one to add has its button (.cc-end), and behind
  // the name only in a row that has both
  const ownBall = (tip) => `<span class="cc-own" title="${esc(tip)}">${ico('ball')}</span>`;
  // One you had and gave away has that ball in grey behind its name, in words once its row is opened
  function dexRowHTML(r) {
    const t = T(), open = dexOpen === r.id;
    const rate = r.spot && !r.plan && !r.roamerCaught && !r.zone ? everyHTML(r.spot) : '', btn = queueBtn(r.id, r), ball = r.owned ? ownBall(t.dexHeld) : '';
    const end = rate + (btn || ball);
    const more = open ? `<div class="cc-dexmore">${dexMore(r).map((s) => `<span>${s}</span>`).join('')}<button class="cc-link" type="button" data-dex-card="${r.id}">${ico('open')}${t.dexCard}</button></div>` : '';
    const lack = { apart: t.dexApart, form: t.dexOtherForm, lost: t.dexLost }[r.status];
    const mark = r.owned ? btn && ball
      : lack ? `${r.status === 'lost' ? `<span class="cc-own cc-lost" title="${esc(lack)}">${ico('ball')}</span>` : ''} <span class="cc-lack">${lack}</span>` : '';
    // Closed, an English form goes without the word its kind shares (Pattern, Forme): the name's tooltip has it
    const line = open ? '' : dexSourceHTML(r, false), name = nameOf(r.mon.id), short = open ? name : name.replace(/ (Forme?|Pattern|Flower|Size)\)$/, ')');
    return `<li class="cc-qi cc-ri cc-dexrow${open ? ' cc-open' : ''}" data-dex-id="${r.id}" tabindex="0" aria-expanded="${open}"><span class="cc-sp">${spr(r.id)}</span><span class="cc-qn"><b title="${name}"><span class="cc-no">#${dexBase(r.mon)}</span><span class="cc-nm">${short.replace(/\(.*\)$/, '<span class="cc-form">$&</span>')}</span>${mark}</b>${line && `<small class="cc-line" title="${lineTip(line)}">${line}</small>`}</span>${end && `<span class="cc-end">${end}</span>`}${more}</li>`;
  }
  function dexHTML() {
    const t = T(), rows = dexList(), pages = Math.max(1, Math.ceil(rows.length / DEX_PAGE));
    dexPage = Math.min(dexPage, pages - 1);
    const page = rows.slice(dexPage * DEX_PAGE, (dexPage + 1) * DEX_PAGE);
    // Sources take a lookup each, so only this page's rows get theirs
    for (const r of page) Object.assign(r, dexSource(r.id, r.owned));
    // As the game counts them, its species only, never a form on its own: registered in any form but a Mega, as its
    // sidebar does, and held now, as its Pokédex does
    const scope = dexSpecies(), species = dexForms ? scope.filter((m) => dexBase(m) === m.id) : scope;
    const reg = species.filter((m) => dexAnyOf(m.id)).length, held = species.filter((m) => dexStateOf(m.id) === 'caught').length;
    // Registered and held now are one figure when they match
    const same = held === reg, pct = species.length ? reg / species.length * 100 : 0;
    const meta = [rows.length !== scope.length && t.dexListed(num(rows.length)), !same && t.dexHeldN(num(held))].filter(Boolean).join(' · ');
    const pager = pagerHTML(dexPage, pages, 'data-dex-page');
    return `<div class="cc-sec">${listTitle(`${same ? t.dexRegHeld : t.dexReg}<b class="cc-count">${num(reg)}<small>/${num(species.length)}</small></b>`, meta, helpBtn('dex'))}<div class="cc-prog"><i style="width:${pct.toFixed(1)}%"></i></div></div>
<div class="cc-sec"><ol class="cc-q">${page.map(dexRowHTML).join('')}</ol>${rows.length ? '' : `<div class="cc-empty">${t.dexNone}</div>`}${pager}</div>`;
  }
  // Back and forth through a list's pages, the buttons carrying the step in attr; more (how many are in it) goes after
  // the page
  const pagerHTML = (at, pages, attr, more = '') => (pages > 1 ? `<div class="cc-pages"><button class="cc-radd" type="button" ${attr}="-1"${at ? '' : ' disabled'} aria-label="${T().dexPrev}">${ico('left')}</button><span>${T().dexPage(at + 1, pages)}${more && ` · ${more}`}</span><button class="cc-radd" type="button" ${attr}="1"${at < pages - 1 ? '' : ' disabled'} aria-label="${T().dexNext}">${ico('right')}</button></div>` : '');
  // ---- The regions' Shiny Pokédexes ----
  // Each as a card: its bonus now, how far along it is, notched where the bonus goes up a step, and how many more the
  // next step takes. Under them, what the chosen one still lacks (shinyDexPlan), SDEX_PAGE rows at a time.
  const SDEX_PAGE = 15;
  function sdexCardHTML({ key, d }, on) {
    const t = T(), open = regionOpen(key), next = d.need > 0 ? t.sdNext(num(d.need), pctText(d.bonus + d.per)) : t.sdFull;
    return `<button type="button" class="cc-sdreg${on ? ' cc-sel' : ''}" data-sdex-reg="${esc(key)}" aria-pressed="${on}" title="${esc(next)}"><b>${esc(regionName(key))}</b><i>+${pctText(d.bonus)}</i><span class="cc-sdbar" style="--st:${100 / d.steps}%"><span style="width:${(d.n / d.all * 100).toFixed(1)}%"></span></span><span class="cc-sdn">${num(d.n)}<small>/${num(d.all)}</small></span><small>${!open ? t.dexLocked : d.need > 0 ? t.sdNeed(num(d.need)) : t.sdFull}</small></button>`;
  }
  // The steps a Pokémon evolves by into a species, none when the game links the two otherwise
  function stepsUp(from, to) {
    const out = [];
    for (let l = evoLink(to), n = 0; l && n < 4; l = evoLink(l.from), n++) { out.unshift(l); if (l.from === from) return out; }
    return [];
  }
  // The routes a species is met on, in every opened region, where it comes most often first
  function routesOf(id) {
    const out = [];
    for (const { key } of NS.STORY.REGIONS || []) if (key && regionOpen(key)) out.push(...(spotIndex(key).get(id) || []).filter((s) => !s.st));
    return out.sort((a, b) => spotRate(b) - spotRate(a) || shownRate(b) - shownRate(a));
  }
  // A row: the shiny to get, the stages it goes through with those it does not fill dimmed, how to get it, how many
  // species one fills, and for one a route gives the button that makes it a shiny target. Opened, every route it is on.
  function sdexRowHTML(r) {
    const t = T(), key = r.way + r.id, open = sdexOpen === key, want = new Set(r.fills);
    const names = (id) => {
      const next = evoKids(id).map(names).filter(Boolean), own = want.has(eggBase(id));
      return own || next.length ? (own ? nameOf(id) : `<span class="cc-dim">${nameOf(id)}</span>`) + (next.length ? ` → ${next.join(' / ')}` : '') : '';
    };
    const place = (s) => spotWhere(s) + (s.on ? '' : ` · ${offNeed(s) || t.dexWait}`);
    const spots = r.way === 'wild' ? routesOf(r.id) : [], steps = r.way === 'evolve' ? stepsUp(r.id, r.fills[r.gain - 1]) : [];
    const how = r.way === 'evolve' ? t.sdEvolve(rawName(r.id), steps.length ? evolveHow(steps) : '')
      : r.way === 'wild' ? [t.sdCatch(pctText(r.odds)), r.times > 1 ? t.sdTimes(r.times) : '', spots.length ? place(spots[0]) : ''].filter(Boolean).join(' · ')
      : r.way === 'egg' ? t.sdEgg(rawName(r.from), Math.round(1 / r.odds), r.shiny) : howText(howOf(r.id).slice(0, 1));
    const on = shinyPicks.has(r.id);
    const add = r.way === 'wild' ? addBtn(`data-shpick="${r.id}"`, on, t.stonePick, t.stonePicked) : '';
    const lines = r.way === 'wild' ? [t.sdCatch(pctText(r.odds)) + (r.times > 1 ? ` · ${t.sdTimes(r.times)}` : ''), shinyHeldTip(r.id), ...spots.map(place)].filter(Boolean).map(dotted) : r.way === 'other' ? howOf(r.id).map((h) => howHTML(h)) : [dotted(how)];
    const more = open ? `<div class="cc-dexmore">${[...new Set(lines)].map((s) => `<span>${s}</span>`).join('')}<button class="cc-link" type="button" data-dex-card="${r.id}">${ico('open')}${t.dexCard}</button></div>` : '';
    return `<li class="cc-qi cc-ri cc-dexrow${open ? ' cc-open' : ''}" data-sdex="${key}" tabindex="0" aria-expanded="${open}"><span class="cc-sp">${spr(r.id, 44, 42, true)}</span><span class="cc-qn">${open ? `<b>${names(r.id)}</b>` : `<b class="cc-line" title="${lineTip(names(r.id))}">${lineBits(names(r.id))}</b><small class="cc-line" title="${esc(how)}">${lineBits(dotted(how))}</small>`}</span><span class="cc-sdend"><b class="cc-sdgain" title="${esc(t.sdGain(r.gain))}">+${r.gain}</b>${add}</span>${more}</li>`;
  }
  function shinyDexHTML() {
    const t = T(), regs = shinyDexes();
    if (!regs.length) return `<div class="cc-sec cc-empty">${t.unknown}</div>`;
    const total = (k) => regs.reduce((n, r) => n + r.d[k], 0), far = (r) => (regionOpen(r.key) ? 0 : 1e6) + (r.d.need || 1e5);
    const sel = regs.find((r) => r.key === sdexReg) || regs.reduce((a, b) => (far(b) < far(a) ? b : a)), { key, d } = sel, reg = regionName(key);
    let h = `<div class="cc-sec"><div class="cc-label"><span>${t.sdGot}<b class="cc-count">${num(total('n'))}<small>/${num(total('all'))}</small></b></span>${helpBtn('sdex', t.sdTip(pctText(d.per), pctText(d.per * d.steps)))}</div><div class="cc-sdgrid">${regs.map((r) => sdexCardHTML(r, r === sel)).join('')}</div></div>`;
    const rows = shinyDexPlan(d), pages = Math.max(1, Math.ceil(rows.length / SDEX_PAGE));
    if (!rows.length) return h;
    sdexPage = Math.min(sdexPage, pages - 1);
    const fills = (list) => list.reduce((n, r) => n + r.fills.length, 0);
    const list = rows.slice(sdexPage * SDEX_PAGE, (sdexPage + 1) * SDEX_PAGE).map((r, i, page) => (r.way !== page[i - 1]?.way
      ? `<li class="cc-offlabel">${t.sdWays[r.way]} · ${t.sdKinds(num(fills(rows.filter((x) => x.way === r.way))))}</li>` : '') + sdexRowHTML(r)).join('');
    const more = rows.reduce((n, r) => n + (r.way === 'evolve' ? 0 : r.times), 0);   // shinies still to get, past evolving
    // Targets do nothing until steering is on
    const idle = !shinyAuto && rows.some((r) => r.way === 'wild' && shinyPicks.has(r.id));
    h += `<div class="cc-sec cc-sdlist">${listTitle(`${esc(t.sdLeft(reg))}<b class="cc-count">${num(fills(rows))}</b>`, more ? t.sdToGet(num(more)) : '')}${idle ? `<div class="cc-empty"><span>${t.shChoiceOff}</span><button class="cc-link" type="button" data-goto="shiny">${t.sdSteer}</button></div>` : ''}<ol class="cc-q">${list}</ol>${pagerHTML(sdexPage, pages, 'data-sdex-page')}</div>`;
    return h;
  }
  // Every Mega Stone the game has (MEGA_GEMS) of the scope's regions (its Pokémon's, by Pokédex number), in its Pokémon's
  // order, found or not (gemSum, the shiny one apart), with the ways kalosHow reads for its Mega: the one to go for first
  // in short under the name (stoneBrief), all of them in an opened row. The normal stones or the shiny ones (stoneKind)
  // are listed, each kind with its own count, status, mark and button. As in the Pokédex, the count is the scope's and
  // the status, the kind of way (STONE_CATS) and the search narrow the list; a stone is under each kind it has a way of,
  // with that way under its name. STONE_PAGE at a time. A stone not found yet that the queue can go for (stoneCan) can be added to it. One
  // found and still in the bag (Unused) says who takes it (stoneUse), with a button for the Pokémon to catch.
  const STONE_CATS = [['drop', ['megaDrop']], ['spot', ['megaSpot']], ['raid', ['megaRaid']], ['story', ['megaStory']],
    ['under', ['megaUnder', 'megaRank']], ['tower', ['megaTower']], ['nurse', ['megaNurse', 'megaHatch']], ['push', ['megaPush']]];
  const STONE_WAYS = new Set(STONE_CATS.flatMap(([, ks]) => ks)), STONE_PAGE = 15;
  function stoneScopeList() {
    const rec = NS.Game.S?.mega || {}, kinds = stoneWay === 'all' ? STONE_WAYS : new Set(STONE_CATS.find(([k]) => k === stoneWay)?.[1] || []);
    const ranges = stoneScope === 'national' ? null : dexRegions(stoneScope).map((r) => r.dex);
    const no = (id) => { let b = id; try { b = NS.FORMS?.baseOf?.(id) ?? id; } catch {} return NS.Game.DEX?.[b]?.num ?? b; };
    return (NS.MEGA_GEMS || []).filter((g) => typeof g?.key === 'string' && Number.isInteger(g.mega))
      .map((g) => ({ key: g.key, mega: g.mega, no: no(g.mega) }))
      .filter((s) => !ranges || ranges.some(([a, b]) => s.no >= a && s.no <= b))
      .map((s) => { const all = howOf(s.mega), ways = all.filter((h) => STONE_WAYS.has(h.k)); return { ...s, got: gemSum(rec.g?.[s.key]) > 0, shiny: gemSum(rec.s?.[s.key]) > 0, ready: gemReady(rec.g?.[s.key]) > 0, readyS: gemReady(rec.s?.[s.key]) > 0, all, ways, first: ways.find((h) => kinds.has(h.k)) || null }; })
      .sort((a, b) => a.no - b.no || a.mega - b.mega);
  }
  // A number finds the stones of that Pokédex number; other text searches the stone's name and its Pokémon's in the
  // panel's language, the game's and the keys, as the Pokédex search does
  function stoneMatch(s) {
    const q = stoneQuery.trim().replace(/^#/, '');
    if (!q) return true;
    if (/^\d+$/.test(q)) return +q === s.no;
    const f = fold(q), names = [s.key, itemName(s.key), tr(itemName(s.key))];
    try { names.push(rawName(s.mega), rawName(NS.FORMS?.baseOf?.(s.mega) ?? s.mega)); } catch {}
    return names.some((x) => x && fold(x).includes(f));
  }
  const stoneHave = (s) => (stoneKind === 'shiny' ? s.shiny : s.got);
  const stoneKeep = (s) => (stoneWay === 'all' || !!s.first) && stoneMatch(s)
    && (stoneFilter === 'missing' ? !stoneHave(s) : stoneFilter === 'got' ? stoneHave(s) : stoneFilter === 'use' ? (stoneKind === 'shiny' ? s.readyS : s.ready) : true);
  const stoneList = () => stoneScopeList().filter(stoneKeep);
  // A way in short, for a closed row: its kind, then where it is, how far along it is, when the Mega Raid that still
  // gives the stone (raid) comes up, or why the story does not give it. A place in the region of the one before it goes
  // by its own name
  function stoneBrief(h, shiny, raid) {
    const t = T(), by = t.stoneBy, sky = h.when && cond(h.when).name, dots = (list) => list.filter(Boolean).join(' · ');
    const place = (ch, name) => dots([...new Set([ch != null && placeName(ch), tr(name || '')])]);
    // A drop that is not bound to places has none to say
    const spots = (list) => dots([list.map((a, i) => (i && a.reg === list[i - 1].reg && a.name !== '*' ? tr(a.name) : gemPlace(a))).join(' / '), sky]);
    const more = { megaDrop: () => spots(h.at), megaSpot: () => (h.waiting ? t.qSpotWaits : spots([h.at])), megaStory: () => (h.normalOnly ? t.howNormalOnly : h.blocked ? t.howBlocked : h.gone ? t.howGone : place(h.ch, h.s.name)), megaRaid: () => raid || dots([place(h.ch, h.place), sky]),
      megaUnder: () => by.under, megaRank: () => by.rank(rawName(h.base), h.rank), megaTower: () => by.tower(shiny ? h.shiny : h.floor),
      megaNurse: () => by.nurse(shiny ? h.shinyHave : h.have, h.need), megaHatch: () => by.hatch(rawName(h.base)), megaPush: () => by.push(h.have, h.need) }[h.k]();
    return `${h.k === 'megaRaid' ? t.raidShort : t.stoneWays[STONE_CATS.find(([, ks]) => ks.includes(h.k))[0]]}${more ? ` · ${more}` : ''}`;
  }
  function stoneRowHTML(s) {
    const t = T(), open = stoneOpen === s.key, name = tr(itemName(s.key)), shiny = stoneKind === 'shiny', have = stoneHave(s);
    // The row shows the stone's name, so a line does not start with it again. Story stones are only ever the normal ones.
    const cut = (x) => {
      if (!x.startsWith(`${name} · `)) return x;
      const y = x.slice(name.length + 3);
      return y.charAt(0).toUpperCase() + y.slice(1);
    };
    const ways = s.ways.map((h) => (shiny && h.k === 'megaStory' ? { ...h, normalOnly: true } : h)), first = s.first ? ways[s.ways.indexOf(s.first)] : ways[0], use = s.all.find((h) => h.k === 'mega');
    // Found, in either view, takes the ball the Pokédex marks a Pokémon held with: a spark reads as the stone's colour
    const ball = have ? ownBall(shiny ? t.stoneShiny : t.stoneGot) : '';
    // Not found yet and one the queue can go for: in it, or a button that adds it
    const queued = !have && stoneQueued(s.key, shiny), can = queued || (!have && stoneCan(s.key, shiny));
    const add = can ? addBtn(`data-stone-add="${esc(s.key)}" data-stone-shiny="${shiny ? 1 : 0}"`, queued, t.cardAdd) : '';
    // Not found yet: the wins or tries still to go for the kind shown, in its chapter's Mega Raid (with when that comes
    // up), where wild Pokémon drop it and at its item spot: above the ways of an opened row, and in a closed one, as the
    // queue has them, those of the way shown as the figure at its right
    const raidN = have ? null : raidLeft(s.key, shiny), drop = have ? null : dropWins(s.key, shiny), spotN = have ? null : spotLeft(s.key, shiny), wins = [];
    const raidAt = raidN != null ? raidWhen(raidState(s.key), zoneRun?.raid === s.key && ownZone(ADV()), raidSkipped(s.key)) : '';
    const tally = !first ? '' : first.k === 'megaRaid' && raidN != null ? tallyHTML(t.raidDrop, num(raidN)) : first.k === 'megaDrop' && drop ? tallyHTML(t.qDropLeft(drop.about), num(drop.n))
      : first.k === 'megaSpot' && spotN ? tallyHTML(t.qTriesLeft, num(spotN)) : '';
    if (raidN != null) wins.push(t.raidAt(t.raidDropK(t.stoneWays.raid, num(raidN)), raidAt));
    if (drop) wins.push(t.winsLeftK(t.stoneWays.drop, num(drop.n), drop.about));
    if (spotN) wins.push(t.triesLeftK(t.stoneWays.spot, num(spotN)));
    // Found and still in the bag: who takes it, and for the Pokémon to catch, the button that queues it or targets its
    // shiny
    const u = have ? stoneUse(s.key, shiny) : null;
    let usage = '', catchBtn = '';
    if (u?.k === 'ok') usage = t.stoneCan(rawName(u.mon.id), +u.mon.level || 1);
    else if (u?.k === 'held') usage = t.stoneHeldMega(rawName(u.mega));
    else if (u?.k === 'away') usage = t.stoneAway[u.where](rawName(u.mon.id));
    else if (u?.k === 'need') {
      usage = t.stoneNeed(rawName(u.base), shiny);
      // The Pokémon to catch for it: the queue button, or for a shiny stone the button that targets its shiny
      if (!shiny) catchBtn = queueBtn(u.base, u);
      else if (u.pick != null) catchBtn = addBtn(`data-stone-catch="${esc(s.key)}" data-stone-shiny="1"`, u.picked, t.stonePick, t.stonePicked);
    }
    const more = open ? `<div class="cc-dexmore">${[...[...wins, usage].filter(Boolean).map(dotted), ...(ways.length ? ways.map((h) => howHTML(h, cut)) : [dotted(t.stoneNoWay)]), ...(use ? [dotted(howText([use]))] : [])].map((x) => `<span>${x}</span>`).join('')}</div>` : '';
    const line = open ? '' : `<small class="cc-line" title="${esc([...wins, usage, first ? cut(howText([first])) : t.stoneNoWay].filter(Boolean).join('\n'))}">${lineBits(dotted(usage || (first ? stoneBrief(first, shiny, raidAt) : t.stoneNoWay)))}</small>`;
    const btn = add || catchBtn, end = tally + (btn || ball);
    return `<li class="cc-qi cc-ri cc-dexrow${open ? ' cc-open' : ''}" data-stone="${esc(s.key)}" tabindex="0" aria-expanded="${open}"><span class="cc-sp cc-gemsp">${spr(s.mega, 44, 42, shiny)}<img class="cc-gem" src="${esc(itemSrc(s.key))}" alt=""></span><span class="cc-qn"><b>${esc(name)}${btn && ball}</b>${line}</span>${end && `<span class="cc-end">${end}</span>`}${more}</li>`;
  }
  function stoneHTML() {
    const t = T();
    if (!(NS.MEGA_GEMS || []).length) return `<div class="cc-sec cc-empty">${t.unknown}</div>`;
    const scope = stoneScopeList(), list = scope.filter(stoneKeep), pages = Math.max(1, Math.ceil(list.length / STONE_PAGE));
    stonePage = Math.min(stonePage, pages - 1);
    const got = scope.filter(stoneHave).length, pct = scope.length ? got / scope.length * 100 : 0;
    const meta = list.length !== scope.length ? t.stoneListed(num(list.length)) : '';
    return `<div class="cc-sec">${listTitle(`${stoneKind === 'shiny' ? t.stoneShiny : t.stoneGot}<b class="cc-count">${num(got)}<small>/${num(scope.length)}</small></b>`, meta, helpBtn('stones'))}<div class="cc-prog"><i style="width:${pct.toFixed(1)}%"></i></div></div>
<div class="cc-sec"><ol class="cc-q">${list.slice(stonePage * STONE_PAGE, (stonePage + 1) * STONE_PAGE).map(stoneRowHTML).join('')}</ol>${list.length ? '' : `<div class="cc-empty">${t.stoneNone}</div>`}${pagerHTML(stonePage, pages, 'data-stone-page')}</div>`;
  }

