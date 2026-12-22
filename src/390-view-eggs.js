  // Eggs: the incubator, the next egg, and the next shiny egg of each tier
  function eggHTML() {
    const t = T(), v = eggView();
    if (!v) return `<div class="cc-sec cc-empty">${t.eggNoSave}</div>`;
    const hm = (ms) => { const m = Math.ceil(ms / 60000); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
    const card = (title, meta, body, tools = '') => `<div class="cc-sec"><div class="cc-label"><span>${title}</span>${meta ? `<span class="cc-meta">${meta}</span>` : ''}${tools}</div>${body}</div>`;
    const row = (sprite, name, line, tail = '') => `<li class="cc-qi cc-ri"><span class="cc-sp">${sprite}</span><span class="cc-qn"><b>${name}</b><small>${line}</small></span>${tail}</li>`;
    const shinyPill = `<span class="cc-pill cc-shiny">${t.eggShiny}</span>`;

    const inc = v.incubator.map((e) => {
      const pill = e.shiny === true ? shinyPill : e.shiny === false ? '' : `<span class="cc-pill">${t.eggPending}</span>`;
      const line = `${e.k === null ? '' : `#${e.k} · `}${e.ready ? `<span class="cc-okc">${t.eggReady}</span>` : hm(e.left)}`;
      return `<li class="cc-qi cc-ri"><span class="cc-sp">${spr(e.id, 32, 28, e.shiny === true)}</span><span class="cc-qn"><b>${nameOf(e.id)}</b><small>${line}</small>${
        e.ready ? '' : `<div class="cc-bar"><i style="width:${e.pct}%"></i></div>`}</span>${pill}</li>`;
    }).join('');
    let h = card(t.eggInc, v.hatched ? t.eggHatched(num(v.hatched)) : '', inc ? `<ol class="cc-q">${inc}</ol>` : `<div class="cc-empty">${t.eggIncEmpty}</div>`, helpBtn('eggs'));

    if (!v.nextEgg) h += card(t.eggNext, '', `<div class="cc-empty">${t.eggNoParent}</div>`);
    else {
      const e = v.nextEgg, meta = [v.gifts ? t.eggGifts(v.gifts) : '', v.charges ? t.eggBerry(v.charges) : ''].filter(Boolean).join(' · ');
      h += card(t.eggNext, meta, `<div class="cc-eggno"><b class="cc-big">#${e.k}</b></div><ol class="cc-q">${
        row(spr(e.species, 32, 28, !!e.shiny), nameOf(e.species), t.eggFrom(nameOf(e.parent)), e.shiny ? shinyPill : '')}</ol>`);
      // The next shiny egg of each tier, in its tier's colour, with what it takes in its tooltip
      if (!v.server) {
        const key = v.tiers.map((k, i) => `<div title="${esc(t.eggTierTips[i])}"><span><i class="cc-et${i}"></i>${t.eggTiers[i]}</span><b>${k == null ? '—' : `#${k}`}</b></div>`).join('');
        h += card(t.eggByTier, '', `<div class="cc-eggkey">${key}</div>`);
      }
    }
    // The eggs after the next one, who lays what, as the pachinko's grid draws its balls; rolled here, each with the
    // colour of what it takes to be shiny, and shiny when the parents and Belue charges in place make it so
    if (v.later.length) {
      const cells = v.later.map((e) => {
        const tip = `#${e.k} · ${rawName(e.species)} · ${t.eggFrom(rawName(e.parent))}${e.tier >= 0 ? ` · ${t.eggTierTips[e.tier]}` : ''}`;
        return `<span class="cc-cell cc-eggcell${e.shiny ? ' cc-eggshiny' : ''}" title="${esc(tip)}">${spr(e.species, 30, 26, !!e.shiny)}${
          e.tier >= 0 ? `<i class="cc-eggmark cc-et${e.tier}"></i>` : ''}<small>#${e.k}</small></span>`;
      }).join('');
      h += card(t.eggLater(v.later.length), '', `<div class="cc-grid cc-egggrid">${cells}</div>`);
    }
    // Battle Tower eggs: the shiny each hatches, those waiting in the order they open, then this week's still to win
    const tower = towerEggs();
    if (tower?.length) {
      const rows = tower.map((e) => row(spr(e.id, 32, 28, true), nameOf(e.id), e.won ? t.twEggWaiting : t.twEggAt(e.f), shinyPill)).join('');
      h += card(t.twEggs, '', `<ol class="cc-q">${rows}</ol>`, helpBtn('twEggs'));
    }
    return h;
  }

