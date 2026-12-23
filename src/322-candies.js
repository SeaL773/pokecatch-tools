  // ---------- Candies: Rare Candies for the levels that take the most experience ----------
  // The window a card's Max opens (v0.6.30) feeds every EXP candy first and, with its Rare Candy switch on, Rare Candies
  // only once those are gone. A Rare Candy gives one level whatever that level takes, so with the switch on ours feeds
  // EXP candies up to the first level that takes candyAt of the biggest EXP candy (Big) or more, and Rare Candies from
  // there on: the chart of issue 19, CANDY_AT its best balance and CANDY_ZONE its choice zone, by the game's own
  // xpForNext. A row under the switch says from which level and lets you drag it, the window's own counts say what goes,
  // and its own button feeds it.
  const CANDY_AT = 5, CANDY_ZONE = [3, 8], RARE_CANDY = 'rare-candy';
  let candyAt = +store.get('candyAt', CANDY_AT);
  if (!(candyAt > 0 && candyAt < Infinity)) candyAt = CANDY_AT;
  // The EXP candies, the biggest first
  const candySizes = () => Object.keys(NS.CONFIG.EXP_CANDIES).sort((a, b) => NS.Game.expCandyXp(b) - NS.Game.expCandyXp(a));
  // The first level on from the Pokémon's own that takes n Big or more; its cap (top) when none does
  function candyLevel(m, top, n) {
    const big = NS.Game.expCandyXp(candySizes()[0]);
    let l = m.level;
    while (l < top && NS.Game.xpForNext(l, m) / big < n) l++;
    return l;
  }
  // The threshold that starts at a level: the default or the one held where it does, else what that level takes; for the
  // cap, more than the last level takes
  function candyDrag(m, top, l) {
    return [CANDY_AT, candyAt].find((n) => candyLevel(m, top, n) === l)
      ?? NS.Game.xpForNext(Math.min(l, top - 1), m) / NS.Game.expCandyXp(candySizes()[0]) * (l < top ? 1 : 1.01);
  }
  // What goes to a Pokémon with Rare Candies from level at on (use), the level its EXP candies take it to (start) and the
  // one it ends on (to). Too few Rare Candies for every level from at on go to the last ones, the dearest (from on); with
  // too few EXP candies to get to at they stay. A Rare Candy drops the experience its level has, so EXP candies end on a
  // whole level, in the order the window is set to: the biggest first as many as fit, the smallest first as few big ones
  // as the smaller ones leave.
  function candyPlan(m, top, at) {
    const G = NS.Game, ids = candySizes(), rare = G.itemCount(RARE_CANDY), from = Math.max(at, top - rare), use = {};
    let need = -m.xp, less = ids.reduce((s, id) => s + G.itemCount(id) * G.expCandyXp(id), 0), start = m.level, xp = m.xp;
    for (let l = m.level; l < from; l++) need += G.xpForNext(l, m);
    for (const id of ids) {
      const one = G.expCandyXp(id), have = G.itemCount(id);
      less -= have * one;   // what the smaller ones come to
      const few = Math.ceil((need - less) / one), n = Math.min(have, G.S.candyBig ? Math.max(few, Math.floor(need / one)) : few);
      if (n > 0) { use[id] = n; need -= n * one; xp += n * one; }
    }
    while (start < top && xp >= G.xpForNext(start, m)) xp -= G.xpForNext(start++, m);
    const last = start < at ? 0 : Math.min(rare, top - start);
    if (last) use[RARE_CANDY] = last;
    return { use, from, start, to: start + last };
  }
  // The open window's Pokémon, its cap, the level Rare Candies start at and what goes; null when its card was one of
  // several alike
  function candyNow(w) {
    const m = (cardMon?.uid && cardMon.id === dexIdOf(w) && ownMons().find((x) => x.uid === cardMon.uid)) || null;
    if (!m) return null;
    const top = NS.Game.capFor(m), at = candyLevel(m, top, candyAt);
    return { m, top, at, ...candyPlan(m, top, at) };
  }
  function candyNote({ m, top, at, use, from, start }) {
    const t = T(), id = candySizes()[0], big = `<img src="${esc(itemSrc(id))}" alt="${esc(itemName(id))}">`, n = +candyAt.toPrecision(2);
    const rare = use[RARE_CANDY];
    return start < at ? t.cmShort(start) : rare && from > at ? t.cmFew(rare, start) : at === top ? t.cmNever(big, n) : at === m.level ? t.cmAll : t.cmWorth(big, n);
  }
  // The row, and the window's own counts and level as the plan has them: identical writes would retrigger the page observer
  function paintCandies(w, row) {
    const t = T(), p = candyNow(w), put = (el, s) => { if (el && el.textContent !== s) el.textContent = s; };
    row.querySelector('.cc-cm-r').hidden = !p;
    put(row.querySelector('b'), !p ? t.cmTitle : p.at < p.top ? t.cmFrom(p.at) : t.cmNone);
    const note = row.querySelector('small'), html = p ? candyNote(p) : t.cmWhich;
    if (note.dataset.state !== html) { note.dataset.state = html; note.innerHTML = html; }
    if (!p) return;
    const { m, top, at, to, use } = p, pos = (l) => `${100 * (l - m.level) / Math.max(1, top - m.level)}%`;
    const bar = row.querySelector('.cc-cm-t'), input = row.querySelector('input'), best = candyLevel(m, top, CANDY_AT);
    put(row.querySelector('.cc-def'), at === best ? '' : t.cmBest(best < top ? best : 0));
    for (const [k, l] of [['at', at], ['best', best], ['lo', candyLevel(m, top, CANDY_ZONE[0])], ['hi', candyLevel(m, top, CANDY_ZONE[1])]]) bar.style.setProperty(`--cc-${k}`, pos(l));
    Object.assign(input, { min: m.level, max: top, value: at });
    input.setAttribute('aria-valuetext', row.querySelector('b').textContent);
    for (const cell of w.querySelectorAll('.cmax-list .dc-candy')) {
      const src = cell.querySelector('img').getAttribute('src'), n = use[[...candySizes(), RARE_CANDY].find((id) => itemSrc(id) === src)] || 0;
      cell.classList.toggle('on', n > 0);
      put(cell.querySelector('span'), n ? `−${n < 1e3 ? n : `${+(n / 1e3).toFixed(1)}k`}` : '—');
    }
    put(w.querySelector('.cmax-to'), String(to));
    const up = w.querySelector('.lvlup-banner');
    if (up) put(up, up.textContent.replace(/\d+/, to));
    w.classList.toggle('up', to > m.level);
    w.querySelector('.modal-actions .gold').disabled = to <= m.level;
  }
  // Feeds it as the window's own button does, one useItem a candy and one save at the end. Rare Candies go only from the
  // level planned: a game that takes its candies otherwise keeps them.
  function feedCandies({ m, use, start }) {
    const G = NS.Game, was = m.level;
    let evolve = null;
    G.holdSave(true);
    try {
      for (const id of [...candySizes(), RARE_CANDY]) {
        if (id === RARE_CANDY && m.level !== start) break;
        for (let i = 0; i < (use[id] || 0); i++) {
          const got = G.useItem(m.uid, id);
          if (!got) break;
          evolve = got.evolve || evolve;
        }
      }
    } finally { G.holdSave(false); }
    G.save();
    NS.App.refresh();
    NS.Screens?.adventure?.refreshTeam?.();
    if (m.level > was) NS.UI.toast(NS._t('{name} passe du Nv. {from} au Nv. {to} !', { name: NS.UI.monName(m), from: was, to: m.level }), NS.UI.monSrc(m.id, m.shiny), 'reward');
    // It evolves at once and the game plays it after the window, so the card brought back is the evolved one's. A shiny,
    // or one with several ways to evolve, has the button for it on that card.
    if (evolve && !m.shiny && G.levelEvolutions(m).length < 2 && !G.evoBlocked(m, evolve.to)) {
      const shell = G.evolveMon(m.uid, evolve.to);
      NS.UI.playEvolution({ uid: m.uid, from: shell.from, to: shell.to, done: true, shell });
    }
  }
  function candyRow(w, sw) {
    const t = T(), icon = (id) => `<img src="${esc(itemSrc(id))}" alt="">`, row = document.createElement('div');
    row.className = 'cc-cm';
    row.innerHTML = `<div class="cc-cm-h"><b></b>${NS.UI.helpTip(esc(t.cmTitle), esc(t.cmTip))}<span class="cc-def"></span></div><div class="cc-cm-r">${icon(candySizes()[0])}`
      + `<div class="cc-cm-t"><span><i class="cc-rare"></i><i class="cc-pick"></i><i class="cc-best"></i></span><input type="range" aria-label="${esc(t.cmTitle)}"><i class="cc-at"></i></div>${icon(RARE_CANDY)}</div><small></small>`;
    const input = row.querySelector('input');
    input.oninput = () => {
      const p = candyNow(w);
      if (!p) return;
      candyAt = candyDrag(p.m, p.top, +input.value);
      paintCandies(w, row);
    };
    input.onchange = () => store.set('candyAt', candyAt);
    sw.after(row);
    // Ahead of the window's own button: ours feeds, then its Cancel closes the window and brings the card back
    w.addEventListener('click', (e) => {
      const p = !row.hidden && e.target.closest('.modal-actions .gold') && candyNow(w);
      if (!p) return;
      e.stopPropagation();
      feedCandies(p);
      w.querySelector('.modal-actions .ghost').click();
    }, true);
    return row;
  }
  function decorateCandies() {
    const w = document.querySelector('.cmax-modal'), sw = w?.querySelector('.cmax-rare');
    if (!sw) return;
    const on = sw.getAttribute('aria-checked') === 'true', row = w.querySelector('.cc-cm') || (on ? candyRow(w, sw) : null);
    if (!row) return;
    row.hidden = !on;   // off, the window draws its own counts again
    if (on) paintCandies(w, row);
  }

