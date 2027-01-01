  // Game Corner. Slots: every bet's next 777 and BAR. Pachinko: the items the middle hole gives next. Neither spins nor
  // launches. Coin pusher: where to drop, and drops through the game's own table when you ask for them.
  const num = (n) => Math.round(n).toLocaleString('en-US');
  // An amount from 10,000 up in three significant digits, a rounded 1,000 moving up a unit: 12.3K, 4.56M or 1.2B, and
  // in Chinese 1.23 万 or 4.56 亿
  const big = (n) => {
    n = Math.round(n);
    if (Math.abs(n) < 1e4) return num(n);
    if (lang === 'zh') {
      const w = +(n / 1e4).toPrecision(3);
      return Math.abs(w) < 1e4 ? `${w} 万` : `${+(n / 1e8).toPrecision(3)} 亿`;
    }
    let i = 0, v = n;
    while (Math.abs(v) >= 1e3 && i < 3) { v /= 1e3; i++; }
    let s = +v.toPrecision(3);
    if (Math.abs(s) >= 1e3 && i < 3) { s = +(v / 1e3).toPrecision(3); i++; }
    return s + ' KMB'[i];
  };
  const itemSrc = (id) => { try { return NS.UI.itemSrc(id); } catch { return `assets/items/${id}.png`; } };
  function slotHTML() {
    const t = T(), bet = slotBet();
    let money = 0, coins = 0;
    try { money = Math.max(0, +NS.Game.S.money || 0); } catch {}
    try { coins = Math.max(0, +NS.Game.itemCount('coin') || 0); } catch {}
    const L7 = '<span class="cc-j7">777</span>', LBAR = '<span class="cc-jbar">BAR</span>', LSM = `<span class="cc-jsm">${t.slSmall}</span>`;
    const jack = (label, j, afford, extra = '') => `<div class="cc-jack">${label}${j ? `${extra}<b${j.at <= afford ? ' class="cc-okc"' : ''}>${num(j.at)}</b><small>${t.slSpins(j.at)}</small>` : '<b class="cc-dim">—</b>'}</div>`;
    const cell = (j, afford, extra = '', lead = '') => (j ? `<td${j.at <= afford ? ' class="cc-okc"' : ''}>${lead}${num(j.at)}${extra}</td>` : '<td class="cc-dim">—</td>');
    // A small win shows its three symbols as the game draws them
    const three = (kind, s) => {
      const x = SLOT_ICON[kind], mon = typeof x === 'number';
      const icon = mon ? spr(x, 28, 28) : `<img src="${esc(itemSrc(x))}" width="${s}" height="${s}" alt="">`;
      return `<span class="cc-jsym" title="${esc(`${mon ? rawName(x) : itemName(x)} ×3`)}">${icon.repeat(3)}</span>`;
    };
    // Cards, or on a phone one row a bet (the stylesheet shows one of the two); the bet that pays the most in gold
    const cards = [], rows = [], best = slotBest(money, bet);
    for (const m of SLOT_MULTS) {
      const f = slotForecast(slotKey(m)), afford = Math.floor(money / (bet * m)), won = f.small ? `<i>+${big(f.small.pay * m)}</i>` : '';
      // What the spins the money affords pay in all; past the scan, at least what the scanned ones pay, cut down to two
      // figures, so a bound is never rounded up and its card stays one line
      const cut = afford > SLOT_SCAN, x = afford ? (slotPaid(slotKey(m), Math.min(afford, SLOT_SCAN))?.[1] || 0) * m : 0;
      const lo = 10 ** Math.max(0, Math.floor(Math.log10(x || 1)) - 1);
      const pays = afford ? big(cut ? Math.floor(x / lo) * lo : x) : null;
      const out = pays == null ? null : `${cut ? '≥' : ''}${pays}`;
      const outTip = pays == null ? '' : ` title="${esc(t.slPaysTip(big(afford), pays, cut ? num(SLOT_SCAN) : null))}"`;
      const cls = [afford ? '' : 'cc-poor', best?.m === m ? 'cc-top' : ''].filter(Boolean).join(' ');
      const tip = best?.m === m ? ` title="${esc(t.slBest(num(best.k), big(best.cost * bet), big(best.coins)))}"` : '';
      cards.push(`<div class="cc-bet${cls ? ` ${cls}` : ''}"${tip}><div class="cc-bet-h"><b>×${m}</b><span>${t.slCost(big(bet * m))}</span></div>
${jack(L7, f.seven, afford)}${jack(LBAR, f.bar, afford)}${jack(f.small ? three(f.small.kind, 18) : LSM, f.small, afford, won)}<div class="cc-bet-f"${outTip}><span>${t.slAffordH}</span><span>${t.slTimes(big(afford))}</span>${out ? `<span>${t.slPaysH}</span><b>${t.slCoins(out)}</b>` : ''}</div></div>`);
      rows.push(`<tr${cls ? ` class="${cls}"` : ''}${tip}><th>×${m}</th>${cell(f.seven, afford)}${cell(f.bar, afford)}${cell(f.small, afford, won, f.small ? three(f.small.kind, 14) : '')}<td>${big(afford)}</td><td${outTip}>${out ?? '—'}</td></tr>`);
    }
    const table = `<table class="cc-btab"><thead><tr><th></th><th>${L7}</th><th>${LBAR}</th><th>${LSM}</th><th>${t.slAffordH}</th><th>${t.slPaysH}</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
    return `<div class="cc-sec"><div class="cc-label"><span class="cc-wallet">${t.slWallet(big(money), big(coins))}</span><span class="cc-meta cc-btab-cost">${t.slTabCost(num(bet))}</span>${helpBtn('slots')}</div><div class="cc-bets">${cards.join('')}</div>${table}</div>`;
  }
  // The prizes the pachinko gave, by the game's own count less the gems the Coin Pusher adds to it, the best tier
  // first; then one grid: the next kept balls, and after a gap the good prizes further on
  function pachiHTML() {
    const t = T(), f = pachiForecast();
    const name = (b) => (b.id ? itemName(b.id) : t.pcStone);
    const icon = (b) => (b.id ? `<img src="${esc(itemSrc(b.id))}" width="24" height="24" alt="">` : '');
    let won = {};
    try { won = NS.Game.S.casino?.n?.items || {}; } catch {}
    const tierOf = new Map(PACHI_BOX.flatMap((tier, i) => tier.map(([k]) => [k, i])));
    const tier = (id) => tierOf.get(id) ?? (/-stone$/.test(id) ? tierOf.get('stone') : /^exp-candy-/.test(id) ? 1 : -1);
    const haul = Object.entries(won).filter(([id, n]) => +n > 0 && tier(id) >= 0).sort(([a, x], [b, y]) => tier(b) - tier(a) || y - x)
      .map(([id, n]) => `<span class="cc-ugi" title="${esc(itemName(id))}">${evi(itemSrc(id))}<small>×${num(n)}</small></span>`).join('');
    const cell = (b) => `<span class="cc-cell${b.top ? ' cc-top' : b.stone ? ' cc-stone' : ''}" title="${esc(`${t.pcAt(b.at)} · ${name(b)}`)}">${icon(b)}<small>${b.at}</small></span>`;
    const later = f.top.filter((b) => b.at > f.next.length);
    const cells = f.next.map(cell).join('') + (later.length ? `<span class="cc-cellgap" aria-hidden="true">…</span>${later.map(cell).join('')}` : '');
    const stats = haul || f.boxes ? `<div class="cc-sec"><div class="cc-label"><span>${t.pcWon}</span><span class="cc-meta">${t.pcBalls(num(f.boxes))}</span></div>${haul ? `<div class="cc-ugl">${haul}</div>` : ''}</div>\n` : '';
    return `${stats}<div class="cc-sec"><div class="cc-label"><span>${t.pcNext}</span>${helpBtn('pachi')}</div><div class="cc-grid">${cells}</div></div>`;
  }
  // The coin pusher: whether the landing is exact, what the pusher paid back by the game's own count, the drops and the
  // goals, the prizes on the table (sure once past the fences), and the prizes to come with the medals until each, the
  // jackpots among them to set as the goal. A goal is named once: in the goals, not again on the table or the jackpots.
  function pushHTML() {
    const t = T();
    if (!pushOn()) return `<div class="cc-sec cc-empty">${t.puLocked}</div>`;
    const tb = pushTable(), st = pushStats(), f = pushForecast();
    const name = (p) => (p.id === 'gem' ? t.puGem(t.typeNames[p.type] || p.type, p.tier) : itemName(p.id));
    const icon = (p) => `<img src="${esc(itemSrc(p.id === 'gem' ? `gem-${p.type}` : p.id))}" width="24" height="24" alt="">`;
    const row = (p, sub, end) => `<div class="cc-prow${pushTop(p) ? ' cc-top' : ''}">${icon(p)}<span class="cc-btname"><b>${esc(name(p))}</b>${sub ? `<small>${sub}</small>` : ''}</span>${end}</div>`;
    const goalBtn = (key) => (pushGoals.includes(key) ? `<button type="button" class="cc-radd cc-in" data-push-goal="${esc(key)}">${t.puGoalClear}</button>`
      : `<button type="button" class="cc-radd" data-push-goal="${esc(key)}">${t.puGoalSet}</button>`);
    const fateOf = (o) => (o.fate || (o.pushed ? 'push' : 'open'));
    const pill = (o) => { const k = fateOf(o); return `<span class="cc-pill${k === 'win' ? ' cc-good' : k === 'lose' ? ' cc-bad' : k === 'push' ? ' cc-gold' : ''}">${t.puFate[k]}</span>`; };
    let body;
    if (!tb) body = `<div class="cc-empty">${t.puClosed}</div>`;
    else {
      const lost = pushClock?.tb === tb && pushClock.lost, s = pushExact(tb) ? pushRng : null;
      const recovering = !lost && !s && pushRng?.tb === tb && pushRng.recover;
      const state = lost ? t.puRough : s ? (s.fixed ? t.puExact : t.puCal) : recovering ? t.puRecover : t.puRough;
      body = `<div class="cc-kv"><span>${t.puLand}</span><b>${state}</b></div>
${lost ? `<div class="cc-sub cc-warn">${t.puSync}</div>` : s || recovering ? '' : `<div class="cc-sub">${t.puReload}</div>`}`;
    }
    const back = (k, s) => (s.drops > 0 ? `<div class="cc-kv"><span>${k}</span><b>${t.puBack(big(s.drops), big(s.won), s.paid > 0 ? Math.round((100 * s.won) / s.paid) : 0)}</b></div>` : '');
    const stats = st ? back(t.puAll, st.all) + back(t.puNow, st.now) : '';
    // One line for the idle run going on, one for the last one that ended (three days it stays on the card)
    const dur = (ms) => t.puDur(Math.floor(ms / 36e5), Math.max(1, Math.round((ms % 36e5) / 6e4)));
    const run = pushRunDone(), last = pushRunLast();
    const ledger = (run && run.drops > 0 ? `<div class="cc-sub">${t.puRun(dur(run.ms), big(run.drops), big(run.spent), run.items)}</div>` : '')
      + (last ? `<div class="cc-sub">${t.puRunLast(dur(last.ms), big(last.drops), big(last.spent), last.items || 0)}</div>` : '');
    const why = pushNote && t.puWhy[pushNote.why];
    const note = why ? `<div class="cc-sub">${pushNote.auto ? t.puStopped(why) : why}</div>`
      : document.hidden && !pushAsleep() ? `<div class="cc-sub">${t.puAwake}</div>` : '';
    const wait = pushAuto && pushOddsJob ? `<div class="cc-sub">${pushOdds?.done ? t.puOddsRest : t.puAutoOdds}${pushOdds?.runs ? ` · ${pushOdds.done}/${pushOdds.runs}` : ''}</div>` : '';
    const qty = pushQty();
    const round = `<div class="cc-poprow cc-pkeeprow"><span title="${esc(t.puQtyTip)}">${t.puQty}</span><span><button type="button" class="cc-radd cc-pqty" data-push-qty title="${esc(t.puQtyTip)}">×${qty}</button></span></div>`;
    const keep = `<div class="cc-poprow cc-pkeeprow"><span title="${esc(t.puKeepTip)}">${t.puKeep}</span><span><input class="cc-num cc-pkeep" type="number" min="0" step="10" inputmode="numeric" data-push-keep value="${pushKeep}" title="${esc(t.puKeepTip)}"></span></div>`;
    // Each prize's odds, once all the runs are in: for one no run pushed, its odds left alone; one every run pushed in
    // vain is left alone now (pushHopeless)
    const o = pushOdds, odds = o && !o.error && o.done && o.done === o.runs ? o : null, hopeless = tb && odds ? pushHopeless(tb) : null;
    const chance = (it) => {
      const p = odds?.track.find((x) => x.o === it);
      if (!p) return '';
      const pct = Math.round(100 * p.wins / odds.done);
      return ` · ${hopeless?.has(it) ? t.puHopeless : p.pushed ? t.puChance(pct) : t.puChanceIdle(pct)}`;
    };
    // The goals: each on the table, coming (the medals until it), or not among the prizes to come
    let goal = '';
    const goals = pushGoals.length ? (f ? f.goals : pushGoals.map((key) => ({ key, g: null }))) : [];
    if (goals.length) {
      const rows = goals.map(({ key, g }) => {
        const gem = /^gem-([a-z]+):(\d)$/.exec(key), p = gem ? { id: 'gem', type: gem[1], tier: +gem[2] } : { id: key };
        const where = !g ? t.puGoalNone : g.on ? t.puFate[fateOf(g)] : g.n ? t.puAt(g.n, big(g.at)) : t.puIn(big(g.at));
        return row(p, `${esc(where)}${g?.on && !g.fate ? chance(g.o) : ''}`, goalBtn(key));
      });
      const many = pushGoals.length > 1;
      goal = `<div class="cc-psub" title="${esc(many ? t.puGoalsStop : t.puGoalStop)}">${many ? t.puGoals : t.puGoal}</div>${rows.join('')}`;
    }
    const named = goals.map(({ g }) => g).filter(Boolean);
    let prizes = '';
    if (f) {
      const items = f.items.slice().sort((a, b) => b.y - a.y);
      const shown = items.filter((it) => !named.some((g) => g.on && g.o === it.o));
      // Each with where it stands under its name and its odds once worked out; one not settled yet can be made a goal
      const table = shown.map((it) => row(it, `${pill(it)}${it.fate ? '' : chance(it.o)}`, it.fate ? '' : goalBtn(pushKey(it)))).join('');
      // Work out odds: for the prizes not settled yet, on the live table in sync
      const active = o && !o.error && o.done < o.runs, open = !!tb && items.some((it) => !it.fate), synced = open && pushOddsReady(tb, pushGameQty());
      const calc = open ? `<button type="button" class="cc-radd cc-podds" data-push-odds${active || !synced ? ' disabled' : ''}>${active ? t.puCalcing : t.puOdds}</button>` : '';
      let estimate = '';
      if (o?.error) estimate = t.puOddsSync;
      else if (active) estimate = o.waiting ? t.puOddsWait : '';
      else if (open && !synced && !o?.done) estimate = t.puOddsSync;
      if (o && !o.waiting && pushOddsStale()) estimate = [estimate, t.puStale].filter(Boolean).join(' · ');
      const cells = f.next.map((p) => `<span class="cc-cell${p.top ? ' cc-top' : ''}${pushGoals.includes(pushKey(p)) ? ' cc-goal' : ''}" title="${esc(`${t.puAt(p.n, big(p.at))} · ${name(p)}`)}">${icon(p)}<small>${p.n}</small></span>`).join('');
      const tops = f.top.filter((p) => !named.some((g) => !g.on && g.n === p.n)).map((p) => row(p, t.puAt(p.n, big(p.at)), goalBtn(pushKey(p))));
      if (f.mega && !pushGoals.includes(f.mega.id)) tops.unshift(row({ id: f.mega.id }, `${t.puIn(big(f.mega.at))}${f.mega.shiny ? ` · ${t.puShiny}` : ''}`, goalBtn(f.mega.id)));
      const anyTop = f.top.length || f.mega;
      const onTable = table || calc || estimate ? `<div class="cc-sec"><div class="cc-label"><span>${t.puOnTable}</span>${calc}</div>${table}${estimate ? `<div class="cc-sub">${esc(estimate)}</div>` : ''}</div>\n` : '';
      prizes = `${onTable}<div class="cc-sec"><div class="cc-label"><span>${t.puNext}</span><span class="cc-meta">${t.puNextIn(big(f.need - f.gauge))}</span></div><div class="cc-grid">${cells}</div>
${tops.length || !anyTop ? `<div class="cc-psub">${t.puTop}</div>${tops.length ? tops.join('') : `<div class="cc-empty">${t.puNoTop(PUSH_SCAN)}</div>`}` : ''}</div>`;
    }
    return `<div class="cc-sec">${body}${stats}${ledger}</div>
<div class="cc-sec">${tog('pushauto', pushAuto, t.puAuto, t.puAutoTip)}${round}${keep}${goal}${wait}${note}</div>
${prizes}`;
  }
  function casinoHTML() {
    const t = T();
    const seg = `<div class="cc-seg cc-wide cc-views">${[['slots', t.csSlots], ['pachi', t.csPachi], ['push', t.csPush]].map(([k, l]) => `<button type="button" data-casino="${k}"${k === casinoView ? ' class="cc-sel"' : ''}>${l}</button>`).join('')}</div>`;
    const html = part(`casino ${casinoView}`, casinoView === 'pachi' ? pachiHTML : casinoView === 'push' ? pushHTML : slotHTML) ?? `<div class="cc-sec cc-empty">${t.unknown}</div>`;
    // The pusher's card would only repeat the segment's name: its tip ends the segment row, as on Battles
    return `<div class="cc-btviews">${seg}${casinoView === 'push' ? helpBtn('push') : ''}</div>${html}`;
  }

