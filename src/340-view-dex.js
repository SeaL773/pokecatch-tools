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
    // One row each view: the search (and Forms), then Filter, which names how many filters are set and opens the rest
    // under the row
    const stones = dexView === 'stones', open = store.get('dexFiltersOpen', false) === true;
    const set = stones ? [stoneKind !== 'normal', stoneWay !== 'all', stoneScope !== 'national', stoneFilter !== 'all'] : [dexScope !== 'national', dexFilter !== 'all'];
    const count = set.filter(Boolean).length;
    panel.querySelectorAll('.cc-dextop .cc-dexbar').forEach((el) => {
      el.hidden = el.hasAttribute('data-stonebar') !== stones || (el.hasAttribute('data-dexfold') && !open);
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
  // A row's source in one line: the lower form to evolve, its roaming or legend zone state, its best spot or another method
  function dexSourceText(r) {
    const t = T();
    if (r.plan) return t.dexVia(rawName(r.plan.from), evolveHow(r.plan.steps), r.held != null ? rawName(r.held) : '');
    if (r.roamerCaught) return t.dexRoamDone;
    if (r.zone) return `${t.dexZone(zoneName(r.zone.zone))} · ${zoneStateText(r.zone, r.id)}`;
    if (r.spot) return spotText(r.spot);
    if (r.huntable) return t.roamMoving;
    return howText(howOf(r.id));
  }
  // Every source of an opened row: its lower form, roaming or zone line, each spot of every opened region by rate, then
  // each other method. A Mega or a pattern of another part of the world has no spot.
  function dexMore(r) {
    const lines = [], roam = isRoamer(r.id);
    if (r.plan || r.roamerCaught || r.zone || roam) lines.push(dexSourceText(r));
    if (!roam && !noHunt(r.id)) {
      const spots = [];
      for (const { key } of NS.STORY.REGIONS || []) if (key && regionOpen(key)) spots.push(...(spotIndex(key).get(r.id) || []));
      lines.push(...spots.sort((a, b) => spotRate(b) - spotRate(a) || shownRate(b) - shownRate(a)).map(spotText));
    }
    lines.push(...howOf(r.id).map((h) => howText([h])));
    return lines.length ? [...new Set(lines)] : [T().dexNoRoute];
  }
  // The game's own Pokédex card, stepping through the rows listed here; it only shows
  function openDexCard(id) {
    const list = dexList().map((r) => r.id);
    Promise.resolve().then(() => NS.Screens?.pokedex?.openCard?.(id, list.includes(id) ? list : [id])).catch(() => {});
  }
  const DEX_PAGE = 30;
  function dexRowHTML(r) {
    const t = T(), open = dexOpen === r.id;
    const add = queueBtn(r.id, r);
    const more = open ? `<div class="cc-dexmore">${dexMore(r).map((s) => `<span>${esc(s)}</span>`).join('')}<button class="cc-link" type="button" data-dex-card="${r.id}">${ico('open')}${t.dexCard}</button></div>` : '';
    const pill = { apart: t.dexApart, form: t.dexOtherForm, lost: t.dexLost }[r.status];
    const mark = r.owned ? `<span class="cc-own" title="${esc(t.dexHeld)}">${ico('ball')}</span>` : pill ? ` <span class="cc-pill">${pill}</span>` : '';
    return `<li class="cc-qi cc-ri cc-dexrow${open ? ' cc-open' : ''}" data-dex-id="${r.id}" tabindex="0" aria-expanded="${open}"><span class="cc-sp">${spr(r.id, 32, 30)}</span><span class="cc-qn"><b><span class="cc-no">#${dexBase(r.mon)}</span>${nameOf(r.mon.id)}${mark}</b><small>${esc(dexSourceText(r))}</small></span>${add}${more}</li>`;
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
    const meta = [!same && t.dexHeldN(num(held)), rows.length !== scope.length && t.dexListed(num(rows.length))].filter(Boolean).join(' · ');
    const pager = pagerHTML(dexPage, pages, 'data-dex-page');
    return `<div class="cc-sec cc-dexsum"><div class="cc-label"><span>${same ? t.dexRegHeld : t.dexReg}<b class="cc-count">${num(reg)}<small>/${num(species.length)}</small></b></span>${meta ? `<span class="cc-meta">${meta}</span>` : ''}${helpBtn('dex')}</div><div class="cc-prog"><i style="width:${pct.toFixed(1)}%"></i></div></div>
<div class="cc-sec"><ol class="cc-q">${page.map(dexRowHTML).join('')}</ol>${rows.length ? '' : `<div class="cc-empty">${t.dexNone}</div>`}${pager}</div>`;
  }
  // Back and forth through a list's pages, the buttons carrying the step in attr
  const pagerHTML = (at, pages, attr) => (pages > 1 ? `<div class="cc-pages"><button class="cc-radd" type="button" ${attr}="-1"${at ? '' : ' disabled'} aria-label="${T().dexPrev}">${ico('left')}</button><span>${T().dexPage(at + 1, pages)}</span><button class="cc-radd" type="button" ${attr}="1"${at < pages - 1 ? '' : ' disabled'} aria-label="${T().dexNext}">${ico('right')}</button></div>` : '');
  // Every Mega Stone the game has (MEGA_GEMS) of the scope's regions (its Pokémon's, by Pokédex number), in its Pokémon's
  // order, found or not (gemSum, the shiny one apart), with the ways kalosHow reads for its Mega: the one to go for first
  // under the name, all of them in an opened row. The normal stones or the shiny ones (stoneKind) are listed, each kind
  // with its own count, status, mark and button. As in the Pokédex, the count is the scope's and the status, the kind
  // of way (STONE_CATS) and the search narrow the list; a stone is under each kind it has a way of, with that way under
  // its name. STONE_PAGE at a time. A stone not found yet that the queue can go for (stoneCan) can be added to it. One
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
  function stoneRowHTML(s) {
    const t = T(), open = stoneOpen === s.key, name = tr(itemName(s.key)), shiny = stoneKind === 'shiny', have = stoneHave(s);
    // The row shows the stone's name, so a line does not start with it again. Story stones are only ever the normal ones.
    const text = (h) => {
      const x = howText([shiny && h.k === 'megaStory' ? { ...h, normalOnly: true } : h]);
      if (!x.startsWith(`${name} · `)) return x;
      const y = x.slice(name.length + 3);
      return y.charAt(0).toUpperCase() + y.slice(1);
    };
    const ways = s.ways.map(text), use = s.all.find((h) => h.k === 'mega');
    // Found, in either view, takes the ball the Pokédex marks a Pokémon held with: a spark reads as the stone's colour
    const mark = have ? `<span class="cc-own" title="${esc(shiny ? t.stoneShiny : t.stoneGot)}">${ico('ball')}</span>` : '';
    // Not found yet and one the queue can go for: in it, or a button that adds it
    const queued = !have && stoneQueued(s.key, shiny), can = queued || (!have && stoneCan(s.key, shiny));
    const add = can ? `<button type="button" class="cc-radd cc-qadd${queued ? ' cc-in' : ''}" data-stone-add="${esc(s.key)}" data-stone-shiny="${shiny ? 1 : 0}" aria-pressed="${queued}"${queued ? ` title="${esc(t.aRemove)}"` : ''}>${ico(queued ? 'check' : 'plus')}${queued ? t.dexIn : t.dexAdd}</button>` : '';
    // Not found yet: a line of its own with the wins or tries still to go for the kind shown, in its chapter's Mega Raid
    // (with when that comes up), where wild Pokémon drop it and at its item spot; it stays when the row is opened
    const raidN = have ? null : raidLeft(s.key, shiny), dropN = have ? null : dropLeft(s.key, shiny), spotN = have ? null : spotLeft(s.key, shiny), wins = [];
    if (raidN != null) wins.push(t.raidAt(t.raidDropK(t.stoneWays.raid, num(raidN)), raidWhen(raidState(s.key), zoneRun?.raid === s.key && ownZone(ADV()), raidSkipped(s.key))));
    if (dropN != null) wins.push(t.winsLeftK(t.stoneWays.drop, num(dropN)));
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
      else if (u.pick != null) catchBtn = `<button class="cc-radd${u.picked ? ' cc-in' : ''}" type="button" data-stone-catch="${esc(s.key)}" data-stone-shiny="1"${u.picked ? ' disabled' : ''}>${ico(u.picked ? 'check' : 'plus')}<span>${u.picked ? t.stonePicked : t.stonePick}</span></button>`;
    }
    const more = open ? `<div class="cc-dexmore">${[...(ways.length ? ways : [t.stoneNoWay]), ...(use ? [howText([use])] : [])].map((x) => `<span>${esc(x)}</span>`).join('')}</div>` : '';
    return `<li class="cc-qi cc-ri cc-dexrow${open ? ' cc-open' : ''}" data-stone="${esc(s.key)}" tabindex="0" aria-expanded="${open}"><span class="cc-sp cc-gemsp">${spr(s.mega, 32, 30, shiny)}<img class="cc-gem" src="${esc(itemSrc(s.key))}" alt=""></span><span class="cc-qn"><b>${esc(name)}${mark}</b><small>${esc(s.first ? text(s.first) : ways[0] || t.stoneNoWay)}</small>${wins.length ? `<small class="cc-wrap cc-wins">${esc(wins.join(' · '))}</small>` : ''}${usage ? `<small class="cc-wrap">${esc(usage)}</small>` : ''}</span>${add || catchBtn}${more}</li>`;
  }
  function stoneHTML() {
    const t = T();
    if (!(NS.MEGA_GEMS || []).length) return `<div class="cc-sec cc-empty">${t.unknown}</div>`;
    const scope = stoneScopeList(), list = scope.filter(stoneKeep), pages = Math.max(1, Math.ceil(list.length / STONE_PAGE));
    stonePage = Math.min(stonePage, pages - 1);
    const got = scope.filter(stoneHave).length, pct = scope.length ? got / scope.length * 100 : 0;
    const meta = list.length !== scope.length ? t.stoneListed(num(list.length)) : '';
    return `<div class="cc-sec cc-dexsum"><div class="cc-label"><span>${stoneKind === 'shiny' ? t.stoneShiny : t.stoneGot}<b class="cc-count">${num(got)}<small>/${num(scope.length)}</small></b></span>${meta ? `<span class="cc-meta">${meta}</span>` : ''}${helpBtn('stones')}</div><div class="cc-prog"><i style="width:${pct.toFixed(1)}%"></i></div></div>
<div class="cc-sec"><ol class="cc-q">${list.slice(stonePage * STONE_PAGE, (stonePage + 1) * STONE_PAGE).map(stoneRowHTML).join('')}</ol>${list.length ? '' : `<div class="cc-empty">${t.stoneNone}</div>`}${pagerHTML(stonePage, pages, 'data-stone-page')}</div>`;
  }

