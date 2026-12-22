  // ---------- Game Corner slots (game v0.6.1) ----------
  // A spin's three stops come from fixedRoll('slot', `${bet}x${tier}:${count}`, reel): one count per bet multiplier,
  // shared by every Game Corner and moved on only by a spin at that bet. The game always plays tier 3, all five lines:
  // its tier starts at 3 and the only call that sets it passes the current one. A reel shows its stop and the two
  // symbols below it. A spin costs the casino's bet times the multiplier. Read only: nothing here spins or touches a
  // count.
  const SLOT_REELS = [
    'seven berry psy koki pika bar magneti berry psy koki seven pika magneti berry koki psy bar pika magneti berry',
    'bar psy seven koki berry magneti pika koki psy bar berry magneti seven pika koki psy berry magneti pika koki',
    'koki seven psy berry magneti pika bar koki psy berry magneti psy pika koki bar berry magneti psy pika koki',
  ].map((s) => s.split(' '));
  const SLOT_LINES = [[1, 1, 1], [0, 0, 0], [2, 2, 2], [0, 1, 2], [2, 1, 0]];   // the row each reel shows on a line
  const SLOT_MULTS = [1, 5, 10, 50, 100, 250];
  const SLOT_SCAN = 10000;
  const slotKey = (mult) => `${mult}x3`;
  const slotCount = (key) => { try { return Math.max(0, Math.floor(+NS.Game.S.casino?.n?.sq?.[key] || 0)); } catch { return 0; } };
  // The bet of the Game Corner where the shop is, as the game takes it
  function slotBet() {
    try {
      const reg = NS.Game.shopRegion().key, list = NS.CONFIG.CASINOS || [];
      return +(list.find((c) => c.regions?.includes(reg)) || list[0])?.bet || 2500;
    } catch { return 2500; }
  }
  // The coins a line pays at ×1: three of a kind, else two berries or two Shellder starting it
  const SLOT_PAY = { seven: 220, bar: 66, pika: 15, magneti: 12, psy: 10, koki: 8, berry: 6 }, SLOT_PAIR = { berry: 2, koki: 1 };
  // The game's own symbols for the small wins: a Pokémon's sprite, or the Razz Berry
  const SLOT_ICON = { pika: 25, magneti: 81, psy: 54, koki: 90, berry: 'razz-berry' };
  // Spin i of a sequence (0 = its first ever): whether any of the five lines shows 777 or BAR, the best-paying other
  // kind any shows three of (kind), and the coins the spin pays at ×1; the game pays that times the multiplier
  function slotSpin(key, i) {
    const len = SLOT_REELS[0].length;
    const stops = SLOT_REELS.map((_, r) => Math.min(len - 1, Math.floor(NS.Game.fixedRoll('slot', `${key}:${i}`, r) * len)));
    let seven = false, bar = false, kind = null, pay = 0;
    for (const rows of SLOT_LINES) {
      const [a, b, c] = rows.map((row, r) => SLOT_REELS[r][(stops[r] + row) % len]);
      if (a === b && b === c) {
        seven ||= a === 'seven'; bar ||= a === 'bar'; pay += SLOT_PAY[a] || 0;
        if (a !== 'seven' && a !== 'bar' && !(SLOT_PAY[kind] >= SLOT_PAY[a])) kind = a;
      } else if (a === b) pay += SLOT_PAIR[a] || 0;
    }
    return { seven, bar, kind, pay };
  }
  // A sequence from its next spin, scanned as far as asked (at most SLOT_SCAN spins) and kept until the trainer or the
  // count changes: the spins to its next 777 and BAR, and to its next small win, three of another kind on a line without
  // either, with that kind and all the spin pays at ×1 (1 = the next spin); and each spin that pays, with all the
  // sequence pays at ×1 up to it.
  const slotScans = new Map();
  function slotScan(key, upto, done = () => false) {
    const who = trainerKey(), from = slotCount(key);
    let s = slotScans.get(key);
    if (!s || s.who !== who || s.from !== from) slotScans.set(key, (s = { who, from, key, spun: 0, total: 0, paid: [], seven: null, bar: null, small: null }));
    for (const end = Math.min(upto, SLOT_SCAN); s.spun < end && !done(s); ) {
      const x = slotSpin(key, from + s.spun), k = ++s.spun;
      if (x.seven && !s.seven) s.seven = { at: k };
      if (x.bar && !s.bar) s.bar = { at: k };
      if (x.kind && !x.seven && !x.bar && !s.small) s.small = { at: k, pay: x.pay, kind: x.kind };
      if (x.pay > 0) s.paid.push([k, (s.total += x.pay)]);
    }
    return s;
  }
  const slotForecast = (key) => slotScan(key, SLOT_SCAN, (s) => s.seven && s.bar && s.small);
  // A sequence's last paying spin within its next n (at most SLOT_SCAN) and what those spins pay at ×1 in all, up to
  // it: [k, total], or null when none pays
  function slotPaid(key, n) {
    const paid = slotScan(key, n).paid;
    let lo = 0, hi = paid.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (paid[mid][0] <= n) lo = mid + 1; else hi = mid; }
    return lo ? paid[lo - 1] : null;
  }
  // The one bet whose spins the money affords pay the most coins, as its card's footer counts them, and the spin of
  // its last win among them, where those coins are all in. On a tie the one that spends less to get there, then the
  // larger bet. Null when no affordable spin pays.
  function slotBest(money, bet) {
    let best = null;
    for (const m of SLOT_MULTS) {
      const last = slotPaid(slotKey(m), Math.min(SLOT_SCAN, Math.floor(money / (bet * m))));
      if (!last) continue;
      const k = last[0], coins = last[1] * m, cost = k * m;
      if (!best || coins > best.coins || (coins === best.coins && (cost < best.cost || (cost === best.cost && m > best.m)))) best = { m, k, coins, cost };
    }
    return best;
  }

  // ---------- Game Corner pachinko (game v0.6.1) ----------
  // The hole in the middle sometimes keeps a ball and gives an item: fixedRoll('mys', balls it kept so far) on the game's
  // weighted table; a stone takes fixedRoll('mys', n, 1) among the shop's stones, and an EXP candy steps down to the
  // largest one the shop sells. Every kept ball counts, however it got there. Which ball the hole keeps is the physics
  // (Math.random): only balls a reload interrupted are settled by their shot number, so shots are not forecast.
  const PACHI_BOX = [
    [['exp-candy-s', 19], ['berry-oran', 17], ['berry-pecha', 9], ['cheri-berry', 8.5]],
    [['exp-candy-m', 10], ['pinap-berry', 5], ['lansat-berry', 5], ['berry-sitrus', 5]],
    [['stone', 4], ['golden-razz-berry', 3], ['nanab-berry', 3], ['enigma-berry', 3], ['rowap-berry', 3]],
    [['rare-candy', 1], ['exp-candy-xl', 0.5], ['starf-berry', 1.5], ['belue-berry', 2.5]],
  ];
  const PACHI_TOP = new Set(PACHI_BOX[3].map(([k]) => k));
  const PACHI_AHEAD = 30, PACHI_SCAN = 400, PACHI_LIST = 8;
  // The kept balls so far, which the next prizes follow
  function pachiBoxes() {
    try { return Math.max(0, Math.floor(+NS.Game.S.casino?.n?.mys || 0)); } catch { return 0; }
  }
  // The table entry a roll in [0, 1) lands on, walked as the game walks it
  function pachiPick(u) {
    let z = u * 100;
    for (const tier of PACHI_BOX) for (const [k, w] of tier) if ((z -= w) < 0) return k;
    return 'exp-candy-s';
  }
  // The items the next kept balls give (at 1 = the next one) and the valuable ones among the next PACHI_SCAN.
  // Kept until the trainer, the count, the shop's stones or its candies change.
  let pachiScan = null;
  function pachiForecast() {
    const boxes = pachiBoxes();
    let stones = [];
    try { stones = (NS.Game.shopStones() || []).filter((id) => typeof id === 'string'); } catch {}
    const candies = Object.keys(NS.CONFIG?.EXP_CANDIES || {});
    const candy = (k) => {
      let c = candies.indexOf(k);
      if (c < 0) return k;
      try { while (c > 0 && !NS.Game.shopUnlocked({ id: candies[c] })) c--; } catch {}
      return candies[c];
    };
    const sig = `${trainerKey()}|${boxes}|${stones.join()}|${candies.map(candy).join()}`;
    if (pachiScan?.sig !== sig) {
      const next = [], top = [];
      for (let i = 0; i < PACHI_SCAN && (i < PACHI_AHEAD || top.length < PACHI_LIST); i++) {
        const n = boxes + i, k = pachiPick(NS.Game.fixedRoll('mys', n));
        const id = k === 'stone' ? stones[Math.floor(NS.Game.fixedRoll('mys', n, 1) * stones.length)] ?? null : candy(k);
        const box = { at: i + 1, id, stone: k === 'stone', top: PACHI_TOP.has(id) };
        if (i < PACHI_AHEAD) next.push(box);
        if (box.top && top.length < PACHI_LIST) top.push(box);
      }
      pachiScan = { sig, boxes, next, top };
    }
    return pachiScan;
  }

