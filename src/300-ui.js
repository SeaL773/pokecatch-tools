  let btn, panel, body, statEl, qtop, sugEl, searchEl, formsEl;
  let shSearchOpen = false;   // the shiny tab's search, opened by its Add chip
  let searchForms = false;   // the search's Forms switch: other forms listed too, as in the Pokédex
  const els = {};
  const MODES = ['off', 'chapter', 'items', 'steps', 'queue'];
  // A newer version, as the last ask found it (newest and lastAsk, from the boot gate, which asks a copy from Greasy
  // Fork's own header there and never GitHub, as its rules ask): asked at most every UPDATE_EVERY (from Greasy Fork once a
  // day, the most its rules allow; a failed ask waits as long), where the script may ask by itself (mayAsk); Check now
  // asks at once, the settings saying what the manager will ask then (askNote). One whose code is this one's is none. A
  // newer version is told once in a toast, the first time it is seen, and stays in the head's chip, which opens the
  // install link where the userscript manager offers the update. Under a manager that can't ask (barred), the settings
  // have that link in place of Check now.
  const REPO = 'SeaL773/pokecatch-tools', UPDATE_EVERY = (gfURL ? 24 : 6) * 3600e3;
  let update = lastAsk(), updateAsking = false;
  let updateFailed = false;   // whether Check now's last ask failed
  const newVersion = () => newer(update);
  function checkUpdate(now = false) {
    if (updateAsking || (!now && ((update && Math.abs(Date.now() - update.at) < UPDATE_EVERY) || !mayAsk()))) return;
    updateAsking = true;
    newest(now).then((found) => {
      updateAsking = false;
      update = found;
      if (now) updateFailed = !found.ok;
      tellUpdate(now);
      render();
    });
  }
  // The toast: a newer version the first time it is seen; to Check now, its answer whatever it is
  function tellUpdate(now) {
    const t = T(), nv = newVersion();
    if (now && updateFailed) showToast(t.updFail);
    else if (nv && (now || store.get('updateTold', '') !== nv)) { store.set('updateTold', nv); showToast(t.updToast(nv)); }
    else if (now) showToast(t.updUpToDate(VERSION));
  }
  function mountUI(root) {
    if (btn) return;
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    btn = document.createElement('button');
    btn.id = 'cc-btn';
    btn.innerHTML = `<img src="${PX.emblem}" alt="">`;
    panel = document.createElement('div');
    panel.id = 'cc-panel';
    panel.innerHTML = `<button class="cc-grab" type="button" data-ta="aSheet"><i></i></button>
<div class="cc-head"><img class="cc-logo" src="${PX.emblem}" alt=""><b class="cc-title" data-t="title"></b><span class="cc-gap"></span><button class="cc-updchip" type="button" data-upd hidden></button><button class="cc-iconbtn" type="button" data-set>${ico('sliders')}</button><button class="cc-iconbtn" type="button" data-x data-ta="aClose">${ico('x')}</button></div>
<div class="cc-status"><div class="cc-statebar" data-state="off"><button class="cc-state" type="button" data-run><span class="cc-statei"><span data-state-icon></span><i class="cc-dot"></i></span><span class="cc-statet"><b data-state-title></b><small class="cc-stat"></small></span></button><button class="cc-radd cc-power" type="button" data-power hidden></button></div></div>
<nav class="cc-tabs">${TABS.map(([k, label, src]) => `<button type="button" data-tab="${k}"><span class="cc-tabi">${pxi(src, 32)}${k === 'queue' ? '<small class="cc-qbadge" data-q-count hidden></small>' : ''}</span><span data-t="${label}"></span></button>`).join('')}</nav>
<div class="cc-risk" data-risk hidden><b data-t="riskTitle"></b><p data-t="riskText"></p><button type="button" class="cc-link" data-riskok data-t="riskOk"></button></div>
<div class="cc-qtop" hidden><div class="cc-dexbar"><input class="cc-search" type="search" autocomplete="off"><label class="cc-dexforms"><input type="checkbox" data-q-forms>${ico('check')}<span data-t="dexForms"></span></label></div><div class="cc-sugs" hidden></div></div>
<div class="cc-dextop" data-for="dex"><div class="cc-seg cc-wide cc-views"><button type="button" data-dexview="mons" data-t="dexMons"></button><button type="button" data-dexview="shiny" data-t="dexShinies"></button><button type="button" data-dexview="stones" data-t="dexStones"></button></div><div class="cc-dexbar" data-monbar><input class="cc-search" type="search" autocomplete="off" data-dex-q><label class="cc-dexforms"><input type="checkbox" data-dex-forms>${ico('check')}<span data-t="dexForms"></span></label><button class="cc-dexforms cc-filterbtn" type="button" data-dex-fold aria-expanded="false">${ico('sliders')}<span></span></button></div><div class="cc-dexbar" data-monbar data-dexfold><select data-dex-scope></select><select data-dex-filter></select></div><div class="cc-dexbar" data-stonebar><input class="cc-search" type="search" autocomplete="off" data-stone-q><button class="cc-dexforms cc-filterbtn" type="button" data-dex-fold aria-expanded="false">${ico('sliders')}<span></span></button></div><div class="cc-dexbar" data-stonebar data-dexfold><span class="cc-seg" role="group"><button type="button" data-stonekind="normal"><span></span></button><button type="button" data-stonekind="shiny">${spark()}<span></span></button></span><select data-stone-way></select></div><div class="cc-dexbar" data-stonebar data-dexfold><select data-stone-scope></select><select data-stone-filter></select></div></div>
<div class="cc-body"></div>
<div class="cc-pop" data-pop hidden><b data-t="setTitle"></b>
  <div class="cc-poprow"><span data-t="setLang"></span><span class="cc-seg"><button type="button" data-l="zh">中文</button><button type="button" data-l="en">English</button></span></div>
  <div class="cc-poprow"><span data-t="extra"></span><span><input class="cc-num" type="number" min="0" max="20" data-min><span class="cc-dim">–</span><input class="cc-num" type="number" min="0" max="20" data-max><span class="cc-dim" data-t="extraUnit"></span></span></div>
  <div class="cc-poprow"><span data-t="setVer"></span><span><span data-ver></span><button type="button" class="cc-link" data-updnow></button></span></div>
  <div class="cc-dim" data-updask hidden></div>
  <div class="cc-poprow" data-updrow hidden><span data-updwhy></span><span><a class="cc-link" href="${INSTALL_URL}" target="_blank" rel="noopener" data-t="updGo"></a><a class="cc-link" target="_blank" rel="noopener" data-updnotes data-t="updNotes"></a></span></div>
  <div class="cc-poprow"><span data-t="setRisk"></span><span><button type="button" class="cc-link" data-riskshow data-t="riskShow"></button></span></div>
  <div class="cc-poprow"><span data-t="puAwakeOn"></span><span><button type="button" class="cc-tog" data-awake aria-pressed="false"><span class="cc-switch"><i></i></span></button></span></div>
  <div class="cc-risk" data-awakerisk hidden><b data-t="awakeRiskT"></b><p data-t="awakeRisk"></p><button type="button" class="cc-link" data-awakeok data-t="awakeOk"></button></div>
  <div class="cc-poprow"><span data-t="setReport"></span><span><button type="button" class="cc-link" data-report></button></span></div>
  <div class="cc-poprow"><span data-t="setAuthor"></span><span><a class="cc-link" href="https://github.com/${REPO.split('/')[0]}" target="_blank" rel="noopener">${REPO.split('/')[0]}</a><a class="cc-link" href="https://github.com/${REPO}" target="_blank" rel="noopener" data-t="setStar"></a></span></div>
</div>
<div class="cc-tip" data-tip role="tooltip" hidden></div>
<div class="cc-say" data-say aria-live="polite"></div>
<button class="cc-resize" type="button" tabindex="-1" aria-hidden="true"></button>`;
    root.append(btn, panel);
    hydrate(panel.querySelector('.cc-tabs'));
    body = panel.querySelector('.cc-body');
    statEl = panel.querySelector('.cc-stat');
    qtop = panel.querySelector('.cc-qtop');
    sugEl = panel.querySelector('.cc-sugs');
    searchEl = panel.querySelector('.cc-search');
    formsEl = panel.querySelector('[data-q-forms]');
    els.say = panel.querySelector('[data-say]');
    els.run = panel.querySelector('[data-run]');
    els.power = panel.querySelector('[data-power]');
    els.stateIcon = panel.querySelector('[data-state-icon]');
    els.stateTitle = panel.querySelector('[data-state-title]');
    els.qCount = panel.querySelector('[data-q-count]');
    els.set = panel.querySelector('[data-set]');
    els.upd = panel.querySelector('[data-upd]');
    els.ver = panel.querySelector('[data-ver]');
    els.updAsk = panel.querySelector('[data-updask]');
    els.updRow = panel.querySelector('[data-updrow]');
    els.updWhy = panel.querySelector('[data-updwhy]');
    els.updNotes = panel.querySelector('[data-updnotes]');
    els.updNow = panel.querySelector('[data-updnow]');
    els.report = panel.querySelector('[data-report]');
    els.min = panel.querySelector('[data-min]');
    els.max = panel.querySelector('[data-max]');
    els.min.value = extraMin;
    els.max.value = extraMax;
    syncControls();

    // Pin a fixed element at x, y, kept whole inside the page's visible area (the window less its scrollbars) with a
    // margin, so neither edge nor the button's status dot runs past it
    const EDGE = 8;
    const place = (el, x, y) => {
      const vw = document.documentElement.clientWidth || innerWidth, vh = document.documentElement.clientHeight || innerHeight;
      const p = { x: Math.max(EDGE, Math.min(vw - el.offsetWidth - EDGE, x)), y: Math.max(EDGE, Math.min(vh - el.offsetHeight - EDGE, y)) };
      Object.assign(el.style, { left: p.x + 'px', top: p.y + 'px', right: 'auto', bottom: 'auto' });
      return p;
    };
    // The saved drag targets, read from storage once. Keep them in memory too: store.set can silently fail when another
    // tab owns the game or storage is full, and a resize must still return to the spot the user just dragged to. place()
    // writes its clamped result to style only; these two stay the targets, so shrinking the window does not overwrite them.
    let panelPos = store.get('pos', null), btnPos = store.get('btnPos', null);
    const keepOnScreen = () => {
      if (panelPos && panel.classList.contains('cc-open')) place(panel, +panelPos.x || 0, +panelPos.y || 0);
      if (btnPos) place(btn, +btnPos.x || 0, +btnPos.y || 0);
    };
    const toFront = () => { window.__pcZ = (window.__pcZ || 100000) + 1; panel.style.zIndex = window.__pcZ; toastOver(); };
    window.addEventListener('resize', keepOnScreen);
    panel.addEventListener('pointerdown', toFront);
    // Closed from the keyboard (byKey) it leaves the focus on its button; closed with the pointer, on the page, so the next
    // key is the game's. On a phone that button lies where a message's Undo is, which goes with the panel
    const setOpen = (on, byKey = false) => {
      if (!on && matchMedia(PHONE).matches && toastEl?.classList.contains('cc-undo')) hideToast();
      if (byKey) btn.focus({ preventScroll: true });
      if (on) fontsNow();
      panel.classList.toggle('cc-open', on); store.set('open', on); if (on) toFront(); render(true); keepOnScreen();
    };
    // The button drags too: a press that moves 5px or more moves it instead of opening the panel
    let btnMoved = false;
    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const r = btn.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top, sx = e.clientX, sy = e.clientY;
      btnMoved = false;
      const move = (ev) => {
        if (!btnMoved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
        btnMoved = true;
        btnPos = place(btn, ev.clientX - dx, ev.clientY - dy);
      };
      const up = () => {
        btn.removeEventListener('pointermove', move); btn.removeEventListener('pointerup', up); btn.removeEventListener('pointercancel', up);
        if (btnMoved) store.set('btnPos', btnPos);
      };
      try { btn.setPointerCapture(e.pointerId); } catch {}
      btn.addEventListener('pointermove', move); btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up);
    });
    btn.onclick = () => { if (btnMoved) { btnMoved = false; return; } setOpen(!panel.classList.contains('cc-open')); };
    panel.querySelector('[data-x]').onclick = (e) => setOpen(false, e.detail === 0);
    // One popover at a time, the settings or a (?) text; a tap anywhere else or Esc closes it
    const pop = panel.querySelector('[data-pop]'), tip = panel.querySelector('[data-tip]');
    let tipKey = null, tipFor = null;   // the tip shown, and what it was opened from
    const closeTip = () => { tip.hidden = true; tipKey = tipFor = null; panel.querySelectorAll('.cc-help.cc-on').forEach((x) => x.classList.remove('cc-on')); };
    const closePop = () => {
      if (pop.contains(document.activeElement)) els.set.focus({ preventScroll: true });
      pop.hidden = true; els.set.classList.remove('cc-on'); els.set.setAttribute('aria-expanded', false);
    };
    // Each line of a tip is a paragraph, a short label before its first colon lit
    const TIP_LABEL = /^(?:[^：，。；]{1,12}(?=：)|[^:,.;]{1,32}(?=: ))/;
    const tipLine = (line) => {
      const p = document.createElement('p'), label = line.match(TIP_LABEL)?.[0] || '';
      if (label) p.appendChild(document.createElement('b')).textContent = label;
      p.append(line.slice(label.length));
      return p;
    };
    const showTip = (el, key, text) => {
      const same = tipKey === key;
      closePop(); closeTip();
      if (same || !text) return;
      tip.replaceChildren(...text.split('\n').filter(Boolean).map(tipLine)); tip.hidden = false; tipKey = key; tipFor = el;
      if (el.matches('.cc-help')) el.classList.add('cc-on');
      // Under what was tapped, or above it when that would run past the panel's bottom
      const pr = panel.getBoundingClientRect(), r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, below = r.bottom - pr.top + 6;
      tip.style.left = Math.max(8, Math.min(pr.width - w - 8, r.left - pr.left + r.width / 2 - w / 2)) + 'px';
      tip.style.top = (below + h <= pr.height - 8 ? below : Math.max(8, r.top - pr.top - h - 6)) + 'px';
    };
    els.set.onclick = () => { closeTip(); pop.hidden = !pop.hidden; els.set.classList.toggle('cc-on', !pop.hidden); els.set.setAttribute('aria-expanded', !pop.hidden); };
    closePop();
    // The game's rules on tools like this one: shown until read, and again from the settings
    panel.querySelector('[data-riskok]').onclick = acceptRules;
    panel.querySelector('[data-riskshow]').onclick = () => { showingRules = true; closePop(); render(true); };
    // A finger has no hover: a tap on what only its title explains shows that title. What acts on a tap keeps its action
    let touched = false;
    panel.addEventListener('pointerdown', (e) => { touched = e.pointerType !== 'mouse'; }, true);
    panel.addEventListener('click', (e) => {
      const h = e.target.closest('[data-help]');
      if (h) { showTip(h, 'h:' + h.dataset.help, h.dataset.text || T().help[h.dataset.help]); return; }
      const cell = e.target.closest('.cc-n[title]');
      if (cell) { showTip(cell, 'n:' + cell.title, cell.title); return; }
      const told = touched && !e.target.closest('button, a, input, select, label, .cc-stepseg, .cc-dexrow') && e.target.closest('#cc-panel [title]');
      if (told) showTip(told, 't:' + told.title, told.title);
    });
    // Rows that open and route cells answer Enter and Space as a tap does. The game's own keys never see the press: on
    // anything but a button, a link or a box, its Game Corner takes it for a spin or a drop
    panel.addEventListener('keydown', (e) => {
      if ((e.key !== 'Enter' && e.key !== ' ') || !(e.target instanceof Element) || !e.target.matches('.cc-dexrow, .cc-n, .cc-stepseg')) return;
      e.preventDefault();
      e.stopPropagation();
      e.target.click();
    });
    // The route strip is one tab stop, on the step you are at; the arrows go through its steps from there, Home and End
    // to its ends. A step taken draws it anew, the tab stop on the new step.
    panel.addEventListener('keydown', (e) => {
      if (!(e.target instanceof Element) || !e.target.matches('.cc-n')) return;
      const cells = [...body.querySelectorAll('.cc-n')], i = cells.indexOf(e.target), per = body.querySelector('.cc-route').children.length;
      const to = cells[{ ArrowLeft: i - 1, ArrowRight: i + 1, ArrowUp: i - per, ArrowDown: i + per, Home: 0, End: cells.length - 1 }[e.key]];
      if (!to) return;
      e.preventDefault();
      cells.forEach((c) => { c.tabIndex = c === to ? 0 : -1; });
      to.focus();
    });
    const outside = (e) => {
      const el = e.target instanceof Element ? e.target : null;
      if (!tip.hidden && !el?.closest('[data-tip], [data-help], .cc-n, [data-run]') && !tipFor.contains(el)) closeTip();
      if (!pop.hidden && !el?.closest('[data-pop], [data-set]')) closePop();
    };
    const onKey = (e) => { if (e.key === 'Escape') { closeTip(); closePop(); } };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', onKey);
    // The game's Collect button pays an expedition out at once: the drops and the mining record are read just before the
    // game's own handler (on the Underground screen's root) acts and again just after, so that what came in between is the
    // expedition's to the last piece
    const onCollect = (e) => { if (e.target instanceof Element && e.target.closest('[data-ug-take]') && ownsGameLock()) { try { trackDrops(); } catch {} } };
    document.addEventListener('click', onCollect, true);
    document.addEventListener('click', onCollect);
    const goTab = (k) => { tab = k; store.set('tab', tab); shSearchOpen = false; closeTip(); body.scrollTop = 0; render(true); };
    panel.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => goTab(b.dataset.tab)));
    // The status bar's text opens the tab that owns what it says: steering's shiny tab, the chapter a replay runs in, or
    // the Hunt tab with its 自动 card; a warning shows whole in a tip too
    els.run.onclick = () => {
      const detail = statEl.textContent, notice = els.run.hasAttribute('data-notice'), same = tipKey === 'status';
      if (els.run.dataset.owner === 'shiny') { shinyView = 'wild'; store.set('shinyView', shinyView); }
      if (els.run.dataset.owner === 'slots') { casinoView = 'push'; store.set('casinoView', casinoView); }
      goTab(els.run.dataset.owner || 'queue');
      if (notice && detail && !same) showTip(els.run, 'status', detail);
    };
    els.power.onclick = () => {
      if (autoMode() || shinyAuto || extrasOn().length) pauseAll();
      else if (lastMode || resting) resumeAll();
      else setMode('queue');
    };
    panel.querySelectorAll('[data-l]').forEach((b) => (b.onclick = () => {
      lang = b.dataset.l; store.set('lang', lang); render(true);
    }));
    // Keep awake: a mark plus one reload, on or off — the game takes the page's frames from whichever script
    // holds them when it loads. The first turn on reads the risk note first, once per save.
    const awakeBtn = panel.querySelector('[data-awake]'), awakeBox = panel.querySelector('[data-awakerisk]');
    const paintAwake = (on) => { awakeBtn.classList.toggle('cc-on', on); awakeBtn.setAttribute('aria-pressed', on); };
    paintAwake(awakeOn());
    awakeBtn.onclick = () => {
      if (awakeOn()) {
        // Those who agreed before the page began answering for the tab are asked once about that too
        if (!awakeAcked() && awakeBox.hidden) { awakeBox.hidden = false; return; }
        setAwake(false); paintAwake(false); awakeBox.hidden = true; return;
      }
      if (awakeAcked()) { setAwake(true); location.reload(); return; }
      awakeBox.hidden = false;
    };
    awakeBox.querySelector('[data-awakeok]').onclick = () => { awakeAckSet(); setAwake(true); location.reload(); };
    els.upd.onclick = () => window.open(INSTALL_URL, '_blank', 'noopener');
    els.updNow.onclick = () => { checkUpdate(true); render(); };
    els.report.onclick = async () => showToast(await copyText(reportText()) ? T().reportCopied : T().reportFail);
    // The 自动 card's step box only sets the step; an emptied box keeps the step it had
    body.addEventListener('change', (e) => {
      if (!e.target.matches?.('[data-stepat]')) return;
      if (e.target.value !== '') setStepAt(e.target.value);
      e.target.value = stepAt;
    });
    // setExtra clamps; the inputs show what it kept
    const onExtra = () => { setExtra(els.min.value, els.max.value); els.min.value = extraMin; els.max.value = extraMax; };
    els.min.addEventListener('change', onExtra);
    els.max.addEventListener('change', onExtra);
    const dexInput = (sel, type, set) => panel.querySelector(sel).addEventListener(type, (e) => { set(e.target); dexPage = 0; dexOpen = null; body.scrollTop = 0; render(true); });
    dexInput('[data-dex-scope]', 'change', (el) => { dexScope = el.value; });
    dexInput('[data-dex-filter]', 'change', (el) => { dexFilter = el.value; });
    dexInput('[data-dex-forms]', 'change', (el) => { dexForms = el.checked; });
    dexInput('[data-dex-q]', 'input', (el) => { dexQuery = el.value; });
    const stoneInput = (sel, type, set) => panel.querySelector(sel).addEventListener(type, (e) => { set(e.target); stonePage = 0; stoneOpen = null; body.scrollTop = 0; render(true); });
    stoneInput('[data-stone-scope]', 'change', (el) => { stoneScope = el.value; });
    stoneInput('[data-stone-filter]', 'change', (el) => { stoneFilter = el.value; });
    stoneInput('[data-stone-way]', 'change', (el) => { stoneWay = el.value; });
    stoneInput('[data-stone-q]', 'input', (el) => { stoneQuery = el.value; });
    panel.querySelectorAll('[data-dexview]').forEach((b) => b.addEventListener('click', () => {
      setDexView(b.dataset.dexview); body.scrollTop = 0; render(true);
    }));
    // The filters fold under the search row, one open state for both views
    panel.querySelectorAll('[data-dex-fold]').forEach((b) => b.addEventListener('click', () => {
      store.set('dexFiltersOpen', store.get('dexFiltersOpen', false) !== true); render(true);
    }));
    panel.querySelectorAll('[data-stonekind]').forEach((b) => b.addEventListener('click', () => {
      stoneKind = oneOf(b.dataset.stonekind, ['normal', 'shiny'], 'normal'); store.set('stoneKind', stoneKind); stonePage = 0; stoneOpen = null; body.scrollTop = 0; render(true);
    }));
    body.addEventListener('input', (e) => { const ask = e.target.dataset?.tryAsk; if (ask) tryAsk(ask, e.target.value); });
    // The Mega Raids' least share of wins; an emptied box keeps what it had
    body.addEventListener('change', (e) => {
      const min = e.target.closest?.('[data-raid-min]');
      if (!min) return;
      if (min.value !== '') setRaidMin(min.value);
      min.value = raidMin; tick(true);
    });
    // The hours the berries kept going have left at the least; an emptied box keeps what it had
    body.addEventListener('change', (e) => {
      const hours = e.target.closest?.('[data-renew-min]');
      if (!hours) return;
      if (hours.value !== '') setRenewMin(hours.value);
      hours.value = renewMin;
    });
    // The coins the pusher's drops keep; an emptied box keeps what it had
    body.addEventListener('change', (e) => {
      const keep = e.target.closest?.('[data-push-keep]');
      if (!keep) return;
      if (keep.value !== '') setPushKeep(keep.value);
      keep.value = pushKeep; render(true);
    });
    // A click may open the pusher (its table's first frame is watched), and its ×N button changes how fast the launcher
    // sweeps: seen before the game's own handler
    document.addEventListener('click', pushClick, true);
    document.addEventListener('pointerdown', pushPointer, true);
    body.addEventListener('click', (e) => {
      const go = e.target.closest('[data-goto]');
      if (go) {
        if (go.dataset.goview) setDexView(go.dataset.goview);
        // To a fight on Battles: its tab, its region, and its card brought into view
        const [view, reg, fight] = go.dataset.gofight?.split(' ') || [];
        if (view) { btView = oneOf(view, BT_VIEWS, 'raid'); store.set('btView', btView); }
        if (reg) { btReg = reg; store.set('btReg', btReg); }
        goTab(go.dataset.goto);
        if (fight) body.querySelector(`[data-bt-calc="${window.CSS.escape(fight)}"]`)?.closest('.cc-bt').scrollIntoView();
        return;
      }
      // The 自动 card: 重玩本章 picks the replay condition last used; the paused choice resumes; 关 is a real off
      const mode = e.target.closest('[data-mode]');
      if (mode) {
        if (e.target.closest('[data-stepat]')) return;
        const paused = !autoMode() && lastMode?.mode;
        const m = mode.dataset.mode === 'replay' ? (replayModes.includes(paused) ? paused : replayMode) : mode.dataset.mode;
        if (paused && m === paused) resumeAll(); else setMode(m);
        return;
      }
      const add = e.target.closest('[data-queue-row]');
      if (add) { toggleQueueRow(+add.dataset.queueRow, +add.dataset.queueId); return; }
      const page = e.target.closest('[data-dex-page]');
      if (page) { dexPage = Math.max(0, dexPage + +page.dataset.dexPage); dexOpen = null; body.scrollTop = 0; render(true); return; }
      const card = e.target.closest('[data-dex-card]');
      // On a phone the sheet sits over the game's card, so it steps aside for it
      if (card) { if (matchMedia(PHONE).matches) setOpen(false); openDexCard(+card.dataset.dexCard); return; }
      const row = e.target.closest('.cc-dexrow[data-dex-id]');
      if (row && !e.target.closest('button, .cc-dexmore')) { const id = +row.dataset.dexId; dexOpen = dexOpen === id ? null : id; render(true); return; }
      const sreg = e.target.closest('[data-sdex-reg]');
      if (sreg) { sdexReg = sreg.dataset.sdexReg; store.set('sdexReg', sdexReg); sdexPage = 0; sdexOpen = null; render(true); return; }
      const sPage = e.target.closest('[data-sdex-page]');
      if (sPage) { sdexPage = Math.max(0, sdexPage + +sPage.dataset.sdexPage); sdexOpen = null; render(true); body.querySelector('.cc-sdlist')?.scrollIntoView({ block: 'start' }); return; }
      const srow = e.target.closest('.cc-dexrow[data-sdex]');
      if (srow && !e.target.closest('button, .cc-dexmore')) { sdexOpen = sdexOpen === srow.dataset.sdex ? null : srow.dataset.sdex; render(true); return; }
      const stoneAdd = e.target.closest('[data-stone-add]');
      if (stoneAdd) { toggleStone(stoneAdd.dataset.stoneAdd, stoneAdd.dataset.stoneShiny === '1'); tick(true); return; }
      const stoneCatch = e.target.closest('[data-stone-catch]');
      if (stoneCatch) { stoneCatchGo(stoneCatch.dataset.stoneCatch, stoneCatch.dataset.stoneShiny === '1'); return; }
      const stonePg = e.target.closest('[data-stone-page]');
      if (stonePg) { stonePage = Math.max(0, stonePage + +stonePg.dataset.stonePage); stoneOpen = null; body.scrollTop = 0; render(true); return; }
      const stone = e.target.closest('.cc-dexrow[data-stone]');
      if (stone && !e.target.closest('button, .cc-dexmore')) { stoneOpen = stoneOpen === stone.dataset.stone ? null : stone.dataset.stone; render(true); return; }
      const view = e.target.closest('[data-shview]');
      if (view) { shinyView = oneOf(view.dataset.shview, ['wild', 'eggs'], 'wild'); store.set('shinyView', shinyView); shSearchOpen = false; body.scrollTop = 0; render(true); return; }
      if (e.target.closest('[data-shadd]')) { shSearchOpen = !shSearchOpen; render(true); if (shSearchOpen) searchEl.focus(); return; }
      const shpick = e.target.closest('[data-shpick]');
      if (shpick) { toggleShinyPick(+shpick.dataset.shpick); return; }
      const choose = e.target.closest('[data-shchoose]');
      if (choose) { chooseShiny(+choose.dataset.shchoose, +choose.dataset.shn, (choose.dataset.shdraw || '').split(',').filter(Boolean)); return; }
      const optPage = e.target.closest('[data-shopt-page]');
      if (optPage) { shinyOptPage = Math.max(0, shinyOptPage + +optPage.dataset.shoptPage); render(true); return; }
      const optReg = e.target.closest('[data-shopt-reg]');
      if (optReg) { shRegion = optReg.dataset.shoptReg; store.set('shRegion', shRegion); shinyOptPage = 0; render(true); return; }
      const optN = e.target.closest('[data-shopt-n]');
      if (optN) { shinyOptN = +optN.dataset.shoptN; shinyOptPage = 0; render(true); return; }
      // Where a held shiny passes battles (Stay put, or a region and then its chapter) and the League it waits in
      const idle = e.target.closest('[data-idle-reg],[data-idle-wild],[data-idle-league]');
      if (idle) {
        const d = idle.dataset;
        if (d.idleReg != null) setIdle('idleWild', d.idleReg === '' ? null : wildIn(d.idleReg));
        else if (d.idleWild != null) setIdle('idleWild', +d.idleWild);
        else setIdle('idleLeague', +d.idleLeague);
        return;
      }
      if (e.target.closest('[data-mons-toggle]')) { monsOpen = !monsOpen; store.set('monsOpen', monsOpen); render(true); return; }
      if (e.target.closest('[data-drops-toggle]')) { dropsOpen = !dropsOpen; store.set('dropsOpen', dropsOpen); render(true); return; }
      if (e.target.closest('[data-miss-toggle]')) { missOpen = !missOpen; store.set('missOpen', missOpen); render(true); return; }
      // What wipes or reorders can be taken back from its toast; a click without a pointer (detail 0) came from the keys
      const byKey = e.detail === 0;
      if (e.target.closest('[data-drops-reset]')) { const undo = resetDrops(); render(true); showToast(T().dropsCleared, undo, byKey); return; }
      const uga = e.target.closest('[data-ug-apply]');
      if (uga) { ugApply(+uga.dataset.ugApply); render(true); return; }
      const ugp = e.target.closest('[data-uglog-page]');
      if (ugp) {
        // The latest day shown, unset, follows a new day as it comes
        const days = ugLogDays(trainerKey()), i = Math.max(0, days.findIndex((x) => x.d === ugLogAt)), j = Math.min(days.length - 1, Math.max(0, i + +ugp.dataset.uglogPage));
        ugLogAt = j > 0 ? days[j].d : null; render(true); return;
      }
      const ugo = e.target.closest('[data-ug-loot]');
      if (ugo) { const key = ugo.dataset.ugLoot; ugLootOpen = ugLootOpen === key ? null : key; render(true); return; }
      const ug = e.target.closest('[data-ug]');
      if (ug) { if (ug.dataset.ug === 'plan') ugFind(); else if (ugJob) ugJob.stop = true; render(true); return; }
      const cxAdd = e.target.closest('[data-cx-add]');
      if (cxAdd) { const [id, cap] = cxAdd.dataset.cxAdd.split(':'); toggleCx(+id, !!cap); tick(true); return; }
      const btx = e.target.closest('[data-bt-all]');
      if (btx) { btComputeAll(btx.dataset.btAll.split(' ').filter(Boolean)); render(true); return; }
      const btc = e.target.closest('[data-bt-calc]');
      if (btc) { btCompute(btc.dataset.btCalc); render(true); return; }
      if (e.target.closest('[data-bt-stop]')) { if (btJob) btJob.stop = true; render(true); return; }
      const bta = e.target.closest('[data-bt-apply]');
      if (bta) { btApply(bta.dataset.btApply, bta.dataset.btWhich || 'best', bta.dataset.btBans === '1'); render(true); return; }
      const btw = e.target.closest('[data-tw-ban]');
      if (btw) { btTowerBan(btw.dataset.twBan); render(true); return; }
      const btu = e.target.closest('[data-bt-unban]');
      if (btu) { banUndo(btu.dataset.btUnban.split(' ').filter(Boolean)); render(true); return; }
      const btv = e.target.closest('[data-bt-view]');
      if (btv) { btView = oneOf(btv.dataset.btView, BT_VIEWS, 'raid'); store.set('btView', btView); render(true); return; }
      const btr = e.target.closest('[data-bt-reg]');
      if (btr) { btReg = btr.dataset.btReg; store.set('btReg', btReg); render(true); return; }
      // The hour of the catch is told on the title screen, once the game is left (castRowHTML): the panel shuts first, as
      // it would lie over it
      if (e.target.closest('[data-cast-see]')) { setOpen(false); location.reload(); return; }
      const tryo = e.target.closest('[data-try-open]');
      if (tryo) { tryToggle(tryo.dataset.tryOpen); render(true); return; }
      const trg = e.target.closest('[data-try-train]');
      if (trg) { tryTrain(trg.dataset.tryTrain); render(true); return; }
      const trb = e.target.closest('[data-try]');
      if (trb) {
        tryDo(trb.dataset.try, trb.dataset.tv);
        render(true);
        // The search shows what it now holds: a box kept from the place picked before still has what was typed for it
        const q = body.querySelector('[data-try-ask="q"]');
        if (q && btTry && q.value !== btTry.box.q) q.value = btTry.box.q;
        return;
      }
      const btm = e.target.closest('[data-bt-mstep]');
      if (btm) { const [id, step] = btm.dataset.btMstep.split(':').map(Number); btMegaPick[id] = step; render(true); return; }
      const casino = e.target.closest('[data-casino]');
      if (casino) { casinoView = oneOf(casino.dataset.casino, ['slots', 'pachi', 'push'], 'slots'); store.set('casinoView', casinoView); render(true); return; }
      if (e.target.closest('[data-push-qty]')) { cyclePushQty(); render(true); return; }
      if (e.target.closest('[data-push-odds]')) { pushOddsStart(Math.random, true); render(true); return; }
      const pgoal = e.target.closest('[data-push-goal]');
      if (pgoal) { pushGoalToggle(pgoal.dataset.pushGoal); render(true); return; }
      const rb = e.target.closest('[data-renew]');
      if (rb) { setRenew(rb.dataset.renew, !renewKeys.has(rb.dataset.renew)); return; }
      const act = e.target.closest('[data-act]');
      if (act) {
        if (act.dataset.act === 'shauto') setShinyAuto(!shinyAuto);
        else if (act.dataset.act === 'shberry') setBerryAuto(!shinyFed());
        else if (act.dataset.act === 'shautopick') setShinyAutoPick(!shinyAutoPick);
        else if (act.dataset.act === 'shhold') holdShiny(+act.dataset.shn);
        else if (act.dataset.act === 'qberry') setHuntBerry(!huntBerry);
        else if (act.dataset.act === 'legberry') setLegBerry(!legBerry);
        else if (act.dataset.act === 'btout') setBtOut(!btOut);
        else if (act.dataset.act === 'burn') setBurnFirst(!burnFirst);
        else if (act.dataset.act === 'pushauto') { setPushAuto(!pushAuto); render(true); }
        else if (act.dataset.act === 'eggfeed') setEggFeed(!eggFeed);
        return;
      }
      const del = e.target.closest('[data-qdel]');
      if (del) {
        const name = qName(queue[+del.dataset.qdel]), undo = removeQueued(+del.dataset.qdel);
        tick(true); showToast(T().qRemoved(name), undo, byKey); return;
      }
      if (e.target.closest('[data-qsort]')) { const undo = sortQueue(); tick(true); showToast(T().qSorted, undo, byKey); return; }
      const mon = e.target.closest('.cc-mon[data-id]');
      if (mon) togglePick(+mon.dataset.id);
    });
    wireDrag();
    wireSearch();

    if (panelPos) Object.assign(panel.style, { left: panelPos.x + 'px', top: panelPos.y + 'px', right: 'auto', bottom: 'auto' });
    if (btnPos) place(btn, +btnPos.x || 0, +btnPos.y || 0);
    // The head drags the panel, by mouse or touch, once it moves 5px, so a click on it leaves the panel where you last put
    // it, however far a small window pushed it in since; on a phone it moves the sheet up and down instead (below)
    const head = panel.querySelector('.cc-head');
    head.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button') || matchMedia(PHONE).matches) return;
      const r = panel.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      let moved = false;
      const move = (ev) => {
        if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 5) return;
        moved = true;
        panelPos = place(panel, ev.clientX - dx, ev.clientY - dy);
      };
      const up = () => {
        head.removeEventListener('pointermove', move); head.removeEventListener('pointerup', up); head.removeEventListener('pointercancel', up);
        if (moved) store.set('pos', panelPos);
      };
      try { head.setPointerCapture(e.pointerId); } catch {}
      head.addEventListener('pointermove', move); head.addEventListener('pointerup', up); head.addEventListener('pointercancel', up);
      e.preventDefault();
    });
    // Heights you set, by the bottom edge: on a computer the panel's; on a phone the sheet's, its top staying put.
    // Without one the panel has its default height and the sheet two thirds of the screen; a tap on the grabber switches the
    // sheet to the full height and back. The sheet's grabber and head move it up and down: sheetLift is how far above
    // the game's bottom bar it sits.
    const grab = panel.querySelector('.cc-grab'), sizer = panel.querySelector('.cc-resize'), phoneQ = matchMedia(PHONE);
    let sheetFull = !!store.get('sheetFull', false), sheetH = +store.get('sheetH', 0) || 0, panelH = +store.get('panelH', 0) || 0;
    let sheetLift = Math.max(0, +store.get('sheetLift', 0) || 0), sheetMoved = false;
    const applyHeight = () => {
      const phone = phoneQ.matches, h = phone ? (sheetFull ? 0 : sheetH) : panelH;
      panel.classList.toggle('cc-full', phone && sheetFull);
      panel.style.height = h ? h + 'px' : '';
      panel.style.setProperty('--cc-lift', (phone && !sheetFull ? sheetLift : 0) + 'px');
    };
    applyHeight();
    phoneQ.addEventListener('change', () => {
      applyHeight(); keepOnScreen();
      for (const img of panel.querySelectorAll('img[data-spr][src]')) img.removeAttribute('src');   // drawn anew at this width's size
      hydrate(panel);
    });
    sizer.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (phoneQ.matches) { sheetSize(e); return; }
      // Pinned by its top, so the bottom edge follows the pointer
      const r = panel.getBoundingClientRect(), y0 = e.clientY, vh = document.documentElement.clientHeight || innerHeight;
      let moved = false;
      const move = (ev) => {
        if (!moved && Math.abs(ev.clientY - y0) < 5) return;
        if (!moved) panelPos = place(panel, r.left, r.top);
        moved = true;
        panel.style.height = Math.max(240, Math.min(vh - r.top - EDGE, r.height + ev.clientY - y0)) + 'px';
      };
      const up = () => {
        sizer.removeEventListener('pointermove', move); sizer.removeEventListener('pointerup', up); sizer.removeEventListener('pointercancel', up);
        if (!moved) return;
        panelH = Math.round(panel.getBoundingClientRect().height);
        store.set('panelH', panelH); store.set('pos', panelPos);
      };
      try { sizer.setPointerCapture(e.pointerId); } catch {}
      sizer.addEventListener('pointermove', move); sizer.addEventListener('pointerup', up); sizer.addEventListener('pointercancel', up);
      e.preventDefault();
    });
    grab.onclick = () => { if (sheetMoved) sheetMoved = false; else { sheetFull = !sheetFull; store.set('sheetFull', sheetFull); applyHeight(); } };
    // The sheet's bottom edge: down as far as the game's bottom bar, up to 180px high
    const sheetSize = (e) => {
      const y0 = e.clientY, h0 = panel.offsetHeight, lift0 = sheetFull ? 0 : sheetLift;
      let moved = false;
      const move = (ev) => {
        if (!moved && Math.abs(ev.clientY - y0) < 6) return;
        moved = true;
        panel.classList.add('cc-drag');
        panel.classList.remove('cc-full');
        const h = Math.round(Math.max(180, Math.min(h0 + lift0, h0 + ev.clientY - y0)));
        panel.style.height = h + 'px';
        panel.style.setProperty('--cc-lift', lift0 + h0 - h + 'px');
      };
      const up = () => {
        sizer.removeEventListener('pointermove', move); sizer.removeEventListener('pointerup', up); sizer.removeEventListener('pointercancel', up);
        panel.classList.remove('cc-drag');
        if (!moved) return;
        sheetH = Math.round(parseFloat(panel.style.height)); sheetLift = Math.max(0, lift0 + h0 - sheetH); sheetFull = false;
        store.set('sheetFull', false); store.set('sheetH', sheetH); store.set('sheetLift', sheetLift);
        applyHeight();
      };
      try { sizer.setPointerCapture(e.pointerId); } catch {}
      sizer.addEventListener('pointermove', move); sizer.addEventListener('pointerup', up); sizer.addEventListener('pointercancel', up);
      e.preventDefault();
    };
    // The grabber and head move the sheet at its height, its top stopping where that height would start to shrink
    const sheetMove = (e) => {
      const b = e.target.closest('button');
      if (e.button !== 0 || (b && b !== grab) || !phoneQ.matches) return;
      sheetMoved = false;
      if (sheetFull) return;
      const el = e.currentTarget, y0 = e.clientY, lift0 = sheetLift;
      const room = Math.max(0, parseFloat(getComputedStyle(panel).maxHeight) + lift0 - panel.offsetHeight);
      const move = (ev) => {
        if (!sheetMoved && Math.abs(ev.clientY - y0) < 6) return;
        sheetMoved = true;
        panel.classList.add('cc-drag');
        sheetLift = Math.round(Math.max(0, Math.min(room, lift0 - (ev.clientY - y0))));
        panel.style.setProperty('--cc-lift', sheetLift + 'px');
      };
      const up = () => {
        el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
        panel.classList.remove('cc-drag');
        if (sheetMoved) store.set('sheetLift', sheetLift);
      };
      try { el.setPointerCapture(e.pointerId); } catch {}
      el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
      e.preventDefault();
    };
    grab.addEventListener('pointerdown', sheetMove);
    head.addEventListener('pointerdown', sheetMove);
    if (store.get('open', false)) { fontsNow(); panel.classList.add('cc-open'); requestAnimationFrame(keepOnScreen); }
    loadNames(lang);
    watchPage();
  }

  // The automatic mode: one at a time, so picking one turns the others off
  function setMode(m) {
    if (!MODES.includes(m)) return;
    if (lastMode) setLast(null);
    if (m !== 'off') setResting(false);
    if (replayModes.includes(m)) { replayMode = m; store.set('replayMode', m); }
    const next = { auto: m === 'chapter', itemAuto: m === 'items', stepAuto: m === 'steps', qauto: m === 'queue' };
    if (auto === next.auto && itemAuto === next.itemAuto && stepAuto === next.stepAuto && qauto === next.qauto) { tick(true); return; }
    ({ auto, itemAuto, stepAuto, qauto } = next);
    for (const k in next) store.set(k, next[k]);
    cancelQueued(); notice = ''; emptyRuns = 0; pausedByGuard = false; itemEmpty = null; queueEmpty = frontWait = null; zoneLost.clear(); raidSkip.clear(); raidGo = null; zoneGo = null; cxSkip.clear(); cxGo = null;
    syncControls();
    tick(true);
  }
  // A target of the chapter picked, or no longer. Picked while target replay is paused, it is for the chapter you are in:
  // the one steering took you from is let go
  function togglePick(id) {
    const on = !picks.delete(id);
    if (on) picks.add(id);
    if (on && lastMode?.mode === 'chapter' && homePaused()) setHome(null);
    cancelQueued(); emptyRuns = 0; pausedByGuard = false;
    store.set('picks', [...picks]);
    tick(true);
  }
  // What runs besides the hunt mode and steering: the berry switches ('berries') and the coin pusher's drops ('drops')
  const extrasOn = () => [...(berriesOn() && !resting ? ['berries'] : []), ...(pushAuto ? ['drops'] : [])];
  // Pause stops whatever runs: the hunt mode, shiny steering and the coin pusher's drops through their own setters, the
  // berry switches by a rest that leaves them as you set them. Resume brings all back. Merged with what an earlier pause
  // remembers, so steering turned on in between keeps the paused hunt mode. The chapter steering left (landHome) goes with
  // the replay paused or resumed: the switches' own ticks, one after the other, would let it go
  function pauseAll() {
    const mode = autoMode(), shiny = !!shinyAuto, push = pushAuto, prev = lastMode, home = landHome;
    if (!mode && !shiny && !extrasOn().length) return;
    if (mode) setMode('off');
    if (shiny) setShinyAuto(false);
    if (push) setPushAuto(false);
    setLast({ mode: mode || prev?.mode || null, shiny: shiny || !!prev?.shiny, ...((push || prev?.push) && { push: true }) });
    if (home) setHome(replayModes.includes(lastMode?.mode) ? { ...home, sw: lastMode.mode } : home);
    setResting(berriesOn());
    syncControls(); tick(true);
  }
  function resumeAll() {
    const was = lastMode, home = landHome;
    if (!was && !resting) return;
    setLast(null);
    setResting(false);
    if (was?.push) setPushAuto(true);
    if (was?.shiny) setShinyAuto(true);
    if (was?.mode) setMode(was.mode);
    if (home) setHome({ ...home, sw: chapterSwitch() });
    syncControls(); tick(true);
  }
  function syncControls() {
    if (btn) btn.classList.toggle('cc-on', rulesAccepted && !!(autoMode() || shinyAuto || extrasOn().length));
  }

