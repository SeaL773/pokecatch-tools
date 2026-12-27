  // ---------- The queue and the shiny targets: drag or arrow keys to reorder ----------
  // By pointer, so a finger works as well as a mouse: a finger drags a row by its grip (the rest of a row scrolls the
  // list), a mouse anywhere on it but its button. The row follows the pointer, a line marks where it goes (by the row
  // nearest the pointer held inside the list, as a finger drifts off its edges), and the list scrolls while the pointer
  // is near its top or bottom.
  let dragging = null;
  // Each list by its rows' data attribute, which holds an entry's place: its entries, an entry's name, and how it is kept
  const SORTS = {
    qi: { all: () => queue, name: (e) => qName(e), keep: (list) => { queue = list; saveQueue(); tick(true); } },
    si: { all: () => [...shinyPicks], name: (id) => rawName(id), keep: (list) => shinyPicksSet(list) },
  };
  const sortRow = (el) => el.closest('.cc-qi[data-qi],.cc-qi[data-si]'), sortKey = (li) => ('qi' in li.dataset ? 'qi' : 'si');
  // An entry goes right before or after another; false when that changes nothing or one of them is gone meanwhile
  function moveSorted(key, moved, over, before) {
    const all = SORTS[key].all();
    if (moved === over || !all.includes(moved) || !all.includes(over)) return false;
    const rest = all.filter((x) => x !== moved);
    rest.splice(rest.indexOf(over) + (before ? 0 : 1), 0, moved);
    if (rest.every((x, i) => x === all[i])) return false;
    SORTS[key].keep(rest);
    return true;
  }
  function wireDrag() {
    let d = null;
    const MARKS = ['cc-before', 'cc-after', 'cc-left', 'cc-right'];
    const unmark = () => body.querySelectorAll(MARKS.map((x) => `.${x}`).join()).forEach((x) => x.classList.remove(...MARKS));
    const follow = () => {
      // Within the list: past it the row would stretch what the list scrolls over, and the edge scroll would chase it
      const within = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v)), mx = within(d.x - d.x0, d.across), my = within(d.y - d.y0 + body.scrollTop - d.top0, d.down);
      d.li.style.transform = `translate(${mx}px,${my}px)`;
      unmark();
      const box = body.getBoundingClientRect(), y = Math.min(Math.max(d.y, box.top), box.bottom), cols = d.across[0] < d.across[1];
      let best = null, far = Infinity;
      for (const li of body.querySelectorAll(`.cc-qi[data-${d.key}]`)) {
        // In columns the row nearest both ways, and which side of it; nearest the place it came from, it stays there
        const own = li === d.li, r = li.getBoundingClientRect(), dy = y - (r.top + r.bottom) / 2 + (own ? my : 0), dx = cols ? d.x - (r.left + r.right) / 2 + (own ? mx : 0) : 0, off = Math.hypot(dx, dy);
        if (off < far) { far = off; best = own ? null : { li, before: (cols ? dx : dy) < 0 }; }
      }
      d.over = best && { entry: d.all[+best.li.dataset[d.key]], before: best.before };
      if (best) best.li.classList.add(MARKS[(cols ? 2 : 0) + (best.before ? 0 : 1)]);
    };
    const edge = () => {
      if (!d?.on) return;
      const r = body.getBoundingClientRect(), near = Math.min(40, r.height / 6);
      const v = d.y < r.top + near ? -Math.min(10, (r.top + near - d.y) / 3) : d.y > r.bottom - near ? Math.min(10, (d.y - r.bottom + near) / 3) : 0;
      const was = body.scrollTop;
      if (v) body.scrollTop += v;
      if (body.scrollTop !== was) follow();
      d.raf = requestAnimationFrame(edge);
    };
    body.addEventListener('pointerdown', (e) => {
      const li = sortRow(e.target);
      if (d || !li || e.button !== 0 || e.target.closest('button:not(.cc-grip)') || (e.pointerType !== 'mouse' && !e.target.closest('.cc-grip'))) return;
      if (e.pointerType === 'mouse') e.preventDefault();   // no text selection
      const key = sortKey(li);
      d = { id: e.pointerId, key, entry: SORTS[key].all()[+li.dataset[key]], x: e.clientX, x0: e.clientX, y: e.clientY, y0: e.clientY, top0: body.scrollTop, on: false, over: null, raf: 0 };
    });
    window.addEventListener('pointermove', (e) => {
      if (!d || e.pointerId !== d.id) return;
      d.x = e.clientX; d.y = e.clientY;
      if (!d.on) {
        if (Math.hypot(d.x - d.x0, d.y - d.y0) < 5) return;
        // A render since the press replaced the row, or its entry is gone; from here on none does (dragging)
        const all = SORTS[d.key].all(), li = body.querySelector(`.cc-qi[data-${d.key}="${all.indexOf(d.entry)}"]`);
        if (!li) { d = null; return; }
        const ol = li.parentElement, left = ol.offsetLeft - li.offsetLeft, top = ol.offsetTop - li.offsetTop;
        d.across = [left, left + ol.offsetWidth - li.offsetWidth]; d.down = [top, top + ol.offsetHeight - li.offsetHeight];
        d.on = true; d.all = all; d.li = li; dragging = d.entry;
        d.li.classList.add('cc-dragging');
        d.raf = requestAnimationFrame(edge);
      }
      follow();
    });
    const drop = (e) => {
      if (!d || e.pointerId !== d.id) return;
      const { on, over, key, entry, li, raf } = d;
      d = null;
      cancelAnimationFrame(raf);
      if (!on) return;
      dragging = null;
      li.classList.remove('cc-dragging'); li.style.transform = ''; unmark();
      if (e.type !== 'pointerup' || !over || !moveSorted(key, entry, over.entry, over.before)) render(true);
    };
    window.addEventListener('pointerup', drop);
    window.addEventListener('pointercancel', drop);
    // By keyboard: the up and down arrows on a row's grip move it past the row next to it, the focus going along, and its
    // new place is said
    body.addEventListener('keydown', (e) => {
      const up = e.key === 'ArrowUp';
      if ((!up && e.key !== 'ArrowDown') || !e.target.matches('.cc-grip')) return;
      e.preventDefault();
      const li = sortRow(e.target), next = up ? li.previousElementSibling : li.nextElementSibling;
      if (!next) return;
      const key = sortKey(li), { all, name } = SORTS[key], list = all(), moved = list[+li.dataset[key]];
      moveSorted(key, moved, list[+next.dataset[key]], up);
      const row = body.querySelector(`.cc-qi[data-${key}="${all().indexOf(moved)}"]`);
      if (!row) return;   // caught meanwhile
      row.querySelector('.cc-grip').focus();
      const rows = [...row.parentElement.children];
      els.say.textContent = T().qMoved(name(moved), rows.indexOf(row) + 1, rows.length);
    });
  }

  // ---------- Queue: search to add ----------
  function wireSearch() {
    const show = () => {
      const hits = searchHits(searchEl.value, searchForms ? formsByBase() : null);
      if (!hits.length) { sugEl.hidden = true; sugEl.innerHTML = ''; return; }
      // A shiny target is the species' best form; the row names it when that is a lower one. A form no wild battle gives
      // (noHunt) cannot be added, here as in the Pokédex, nor can a queue entry for one a form you hold evolves into,
      // never met itself (evolveHeld); a shiny target saved before stays removable.
      const label = (id) => {
        if (tab !== 'shiny') return inQueue(id) ? `${ico('check')}${T().dexIn}` : noHunt(id) ? T().qNoHunt : ownedIn(id, queueReg) ? T().dexHeld : evolveHeld(id) ? esc(T().qEvolveHeld(rawName(ownedLower(id, queueReg(id))))) : { apart: T().dexApart, form: T().dexOtherForm, lost: T().dexLost }[dexStatus(id)] || '';
        const form = shinyFormId(id);
        return (form !== id ? `→ ${esc(rawName(form))} ` : '') + (shinyPicks.has(form) ? ico('check') : noHunt(id) ? T().qNoHunt : shinyHeld(id) ? T().shOwned : '');
      };
      const can = (id) => (tab === 'shiny' ? !noHunt(id) || shinyPicks.has(id) : !noHunt(id) && !evolveHeld(id));
      sugEl.innerHTML = hits.map((id) => `<button class="cc-sug" type="button"${can(id) ? ` data-add="${id}"` : ' disabled'}><span class="cc-sp">${spr(id)}</span>${nameOf(id)}<small>${label(id)}</small></button>`).join('');
      sugEl.hidden = false;
      hydrate(sugEl);
    };
    searchEl.addEventListener('input', show);
    // The names of the panel's other language too, drawn once a download brings them
    searchEl.addEventListener('focus', () => {
      show();
      for (const l in NAME_LANG) loadNames(l).then((got) => { if (got && document.activeElement === searchEl) show(); });
    });
    formsEl.addEventListener('change', () => { searchForms = formsEl.checked; searchEl.focus(); show(); });
    searchEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { searchEl.value = ''; show(); }
      // Enter takes the first one listed, never a later one when that cannot be added; one that ends an input method's
      // word is not for the list
      if (e.key === 'Enter' && !e.isComposing) sugEl.querySelector('.cc-sug')?.click();
    });
    sugEl.addEventListener('mousedown', (e) => e.preventDefault());
    sugEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-add]');
      if (!b) return;
      if (tab === 'shiny') { shSearchOpen = false; toggleShinyPick(shinyFormId(+b.dataset.add)); } else addToQueue(+b.dataset.add);
      searchEl.value = '';
      show();
    });
    document.addEventListener('mousedown', (e) => { if (!qtop.contains(e.target)) sugEl.hidden = true; });
  }
  function addToQueue(id) { enqueue([id]); tick(true); }
  // A found stone's Pokémon to catch (stoneUse): its queue entry, or its shiny target
  function stoneCatchGo(gem, shiny) {
    const u = stoneUse(gem, shiny);
    if (u?.k !== 'need') return;
    if (shiny) { if (u.pick != null) toggleShinyPick(u.pick); } else if (u.add != null && !u.queued) addToQueue(u.add);
  }
  // The game's Pokédex card adds or removes the form the queue hunts for its species; a Mega or a pattern only trades give
  // has nothing to hunt, nor has a species a form you hold evolves into, never met itself, unless it is queued already
  function toggleQueue(id) {
    if (noHunt(id)) return;
    const q = queueId(id);
    if (inQueue(q)) queue = queue.filter((e) => e.id !== q || e.gem || e.cx); else { addToQueue(id); return; }
    saveQueue();
    spotCache.stamp = '';
    tick(true);
  }
  // A row's queue button: the entry it shows, still the one its row would add (or that row itself, queued)
  function toggleQueueRow(row, id) {
    if ((row === id && inQueue(id)) || dexAddOk(row, id)) toggleQueue(id);
  }

