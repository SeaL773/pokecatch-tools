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
      const line = `${e.k === null ? '' : `#${e.k} · `}${e.twinOf == null ? '' : `${t.eggTwin(e.twinOf)} · `}${e.ready ? `<span class="cc-okc">${t.eggReady}</span>` : hm(e.left)}`;
      return `<li class="cc-qi cc-ri"><span class="cc-sp">${spr(e.id, 44, 42, e.shiny === true)}</span><span class="cc-qn"><b>${nameOf(e.id)}</b><small>${line}</small></span>${pill}<div class="cc-bar"><i style="width:${e.pct}%"></i></div></li>`;
    }).join('');
    // An empty incubator has no card: the page's help goes to the next egg's, its count to the last one drawn here
    const hatched = v.hatched ? t.eggHatched(num(v.hatched)) : '', help = helpBtn('eggs');
    let h = inc ? card(t.eggInc, hatched, `<ol class="cc-q">${inc}</ol>`, help) : '';

    if (!v.nextEgg) h += card(t.eggNext, inc ? '' : hatched, `<div class="cc-empty">${t.eggNoParent}</div>`, inc ? '' : help);
    else {
      const said = !eggFeed ? '' : resting ? t.renewRest : eggFeedState ? t.eggFeedSay[eggFeedState.k](eggFeedState.egg) : '';
      const e = v.nextEgg, meta = [v.gifts ? t.eggGifts(v.gifts) : '', v.charges ? t.eggBerry(v.charges) : ''].filter(Boolean).join(' · ');
      h += card(t.eggNext, meta, `<div class="cc-eggno"><b class="cc-big">#${e.k}</b></div><ol class="cc-q">${
        row(spr(e.species, 44, 42, !!e.shiny), nameOf(e.species), t.eggFrom(nameOf(e.parent)), e.shiny ? shinyPill : e.berry ? `<span class="cc-pill" title="${esc(t.eggTierTips[1])}">${t.eggBerryPill}</span>` : '')}</ol>${
        v.server ? '' : tog('eggfeed', eggFeed, t.eggFeed, t.eggFeedTip) + (said ? `<div class="cc-sub"><img class="cc-hb" src="${esc(itemSrc(eggBerryKey()))}" alt="">${said}</div>` : '')}`, inc ? '' : help);
      // The next shiny egg of each tier, in its tier's colour, with what it takes in its tooltip
      if (!v.server) {
        const key = v.tiers.map((k, i) => `<div title="${esc(t.eggTierTips[i])}"><span><i class="cc-et${i}"></i>${t.eggTiers[i]}</span><b>${k == null ? '—' : `#${k}`}</b></div>`).join('');
        h += card(t.eggByTier, '', `<div class="cc-eggkey">${key}</div>`);
      }
    }
    // The eggs after the next one, who lays what, as the pachinko's grid draws its balls; rolled here, each with the
    // colour of what it takes to be shiny, shiny when the parents and Belue charges in place make it so, and with the
    // berry on it when that is all it lacks
    if (v.later.length) {
      const cells = v.later.map((e) => {
        const tip = `#${e.k} · ${rawName(e.species)} · ${t.eggFrom(rawName(e.parent))}${e.twinOf == null ? '' : ` · ${t.eggTwin(e.twinOf)}`}${e.berry ? ` · ${e.twinOf == null ? t.eggBerryTip : t.eggBerryTwin(e.twinOf)}` : e.tier >= 0 ? ` · ${t.eggTierTips[e.tier]}` : ''}`;
        return `<span class="cc-cell cc-eggcell${e.shiny ? ' cc-eggshiny' : e.berry ? ' cc-eggfeed' : ''}" title="${esc(tip)}">${spr(e.species, 40, 36, !!e.shiny)}${
          e.berry ? `<img class="cc-eggfruit" src="${esc(itemSrc(eggBerryKey()))}" alt="">` : ''}${
          e.tier >= 0 ? `<i class="cc-eggmark cc-et${e.tier}"></i>` : ''}<small>#${e.k}</small></span>`;
      }).join('');
      h += card(t.eggLater(v.later.length), inc ? '' : hatched, `<div class="cc-grid cc-egggrid">${cells}</div>`);
    }
    // Battle Tower eggs: the shiny each hatches, those waiting in the order they open, then this week's still to win
    const tower = towerEggs();
    if (tower?.length) {
      const rows = tower.map((e) => row(spr(e.id, 44, 42, true), nameOf(e.id), e.won ? t.twEggWaiting : t.twEggAt(e.f), shinyPill)).join('');
      h += card(t.twEggs, '', `<ol class="cc-q">${rows}</ol>`, helpBtn('twEggs'));
    }
    // Jirachi's next wishes, one a day: what each gives, from when
    const wish = wishView();
    if (wish) {
      const pic = (src) => `<img data-spr="${esc(src)}" data-w="34" data-h="34" data-even="1" alt="">`, count = (name, n) => esc(name) + (n > 1 ? ` ×${num(n)}` : '');
      const gift = ({ key, n, t: tier, id }) => (key === 'egg' ? [spr(id, 44, 42, true), nameOf(id)]
        : key === 'money' ? [pic('assets/ui/nugget.png'), `${num(n)} ₽`]
        : key === 'hatch' ? [pic('assets/items/mystery-egg.png'), t.wishHatch]
        : key === 'levels' ? [pic('assets/ui/exp-share.png'), t.wishLevels(n)]
        : tier != null ? [pic(ugGeodeSrc(tier)), count(ugGeodeName(tier), n)] : [pic(itemSrc(key)), count(itemName(key), n)]);
      const rows = wish.list.map((e) => row(...gift(e), e.at == null ? `<span class="cc-okc">${t.wishNow}</span>` : t.shLaterFrom(dayAt(e.at)), e.key === 'egg' ? shinyPill : '')).join('');
      h += card(t.wishTitle, wish.rank ? t.wishRank(RANKS[wish.rank] || wish.rank) : '', `<ol class="cc-q">${rows}</ol>`, helpBtn('wish'));
    }
    return h;
  }

