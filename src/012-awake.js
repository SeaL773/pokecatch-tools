// ---------- Background keep-alive (awake) ----------
  // The game lives in requestAnimationFrame, and a hidden tab gets no frames: switched away is stopped dead.
  // Keep awake (Settings, off by default and asked about once) answers the page's frames itself: this script
  // loads before the game, so the game takes its requestAnimationFrame from here on as this one, and the
  // disguised Function.prototype.toString makes it report as native to the game's own check — that check (the
  // Clock module, the ban code rt) is what has killed every page-level keeper so far, which is why the switch
  // states its risk in the player's own words and reloads the page to apply. Until a player has switched it
  // on, this module replaces nothing at all: no requestAnimationFrame, no toString, no window key. Once on,
  // the frames come from a silent audio node (the browser keeps an audio thread running behind a hidden page,
  // and the game's CSP allows audio where it forbids the blob workers the older keepers ran on); switch it
  // off and the next load hands the page back whole.
  let awake = false; // this page runs the keeper: true only when installed below and the switch is on
  let awakeInstalled = false, awakeOff = () => {};
  // The consent carries a level. '1' says frames and hum, what the note said when the keeper shipped; '2' adds
  // speaking for the tab itself (the visibility answers), a newer sentence — those who agreed to '1' keep
  // exactly what they agreed to until the note asks them once more.
  const awakeAckLevel = () => { try { return +(localStorage.getItem('cc-awakeAck') || 0) || 0; } catch { return 0; } };
  // Behind the page the keeper keeps the pace the page asked for — up to one frame every 20 ms while the Coin
  // Pusher is aiming, a fifth of that while nothing moves — and a night of it is a fraction of the battery a
  // lit screen would take.
  const AWAKE_MS = 20, AWAKE_IDLE_MS = 200, AWAKE_BUSY_MS = 2500;
  // A hidden page spends its night redrawing a table that mostly waits. The Coin Pusher says when a round
  // actually needs its frames (awakeNow, from its aiming loop); between those the clock idles at a fifth
  // the rate, which settles the coins and feeds the odds just as well — the physics are fixed-step — and
  // spends a fifth of the battery. A forgotten call dies out after AWAKE_BUSY_MS on its own.
  let awakeBusyAt = -Infinity;
  function awakeNow() { awakeBusyAt = performance.now(); }
  const awakeWant = () => { try { return localStorage.getItem('cc-awake') === '1'; } catch { return false; } };
  if (awakeWant()) {
    const awakeDisguise = new Map();
    const realToString = Function.prototype.toString;
    function awakeToString() { return awakeDisguise.get(this) || realToString.call(this); }
    awakeDisguise.set(awakeToString, 'function toString() { [native code] }');
    Function.prototype.toString = awakeToString;
    // The game keeps its own account of being away, and it reads that from document.hidden, not from frames:
    // behind a hidden page its clock — and the money, spawns and pensions that run on it — stand still no
    // matter how well the frames pump, and a long absence ends in its offline summary (the 「you were away」
    // panel). The keeper therefore says the page never left: the visibility getters and hasFocus answer as a
    // foreground page's, each disguised native the way the frame call is. None of these is one of the six
    // APIs the game scans; the keeper's own logic keeps asking the browser, on the true state captured here.
    let realHidden = () => { try { return !!document.hidden; } catch { return false; } };
    if (awakeAckLevel() >= 2) try {
      const proto = typeof Document === 'function' ? Document.prototype : null;
      const getHidden = proto && Object.getOwnPropertyDescriptor(proto, 'hidden')?.get;
      const getState = proto && Object.getOwnPropertyDescriptor(proto, 'visibilityState')?.get;
      if (getHidden && getState) {
        realHidden = () => { try { return getHidden.call(document); } catch { return false; } };
        const sayVisible = () => false, sayState = () => 'visible';
        awakeDisguise.set(sayVisible, 'get hidden() { [native code] }');
        awakeDisguise.set(sayState, 'get visibilityState() { [native code] }');
        Object.defineProperty(document, 'hidden', { configurable: true, get: sayVisible });
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: sayState });
        if (typeof document.hasFocus === 'function') {
          const sayFocus = () => true;
          awakeDisguise.set(sayFocus, 'function hasFocus() { [native code] }');
          document.hasFocus = sayFocus;
        }
      }
    } catch { /* nothing to stand in for: the keeper pumps frames, which is all it can promise */ }
    const realRaf = typeof window.requestAnimationFrame === 'function' ? window.requestAnimationFrame : null;
    const realCancel = typeof window.cancelAnimationFrame === 'function' ? window.cancelAnimationFrame : null;
    const awakePending = new Map();
    let awakeSeq = 0, awakeArmed = false, awakeReal = 0, awakeLast = -Infinity;
    function awakeFire(now) {
      awakeArmed = false; awakeReal = 0;
      if (!awakePending.size) return;
      const due = [...awakePending];
      awakePending.clear();
      awakeLast = now;
      // A callback that throws must not take the rest of the queue down with it.
      for (const [, cb] of due) { try { cb(now); } catch { /* the page sees its own error */ } }
      if (awakePending.size) awakeArm();
    }
    // awakeArmed says the browser owes us a frame: only its own requestAnimationFrame sets it. On a hidden
    // page there is no browser frame to wait for, and the audio beats throttle themselves.
    function awakeArm() {
      if (awakeArmed) return;
      if (!realHidden() && realRaf) { awakeArmed = true; awakeReal = realRaf(awakeFire); return; }
      if (awake) awakePump(true);
    }
    // The page's own window, not the manager's stand-in: the game takes its frames from there, and a keeper
    // that came before (a Keep Alive of the older kind) sits there too, under this one.
    if (realRaf) {
      window.requestAnimationFrame = (cb) => { const id = ++awakeSeq; awakePending.set(id, cb); awakeArm(); return id; };
      awakeDisguise.set(window.requestAnimationFrame, 'function requestAnimationFrame() { [native code] }');
    }
    if (realCancel) {
      window.cancelAnimationFrame = (id) => { if (!awakePending.delete(id)) realCancel(id); };
      awakeDisguise.set(window.cancelAnimationFrame, 'function cancelAnimationFrame() { [native code] }');
    }
    // The audio clock. One channel its processor callback firing every render quantum — the beats the throttle
    // lets through become the page's frames — and one almost-silent hum: Chrome freezes a hidden tab after a
    // few minutes unless the page plays audio, and it counts a silent stream as silent. The hum (low, 2 %)
    // is what the browser hears and the player barely does; muting the tab hands the tab back to the freezer.
    const awakeAudio = { ctx: null, node: null, hum: null };
    // Chrome holds a fresh page's AudioContext suspended until the player touches the page, and a switch
    // turn-on reloads before any touch happens: every pending resume waits for that first gesture.
    function awakeResume() { const ctx = awakeAudio.ctx; if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); }
    function awakePump(on) {
      if (!on) {
        try { awakeAudio.node.disconnect(); } catch { /* gone */ }
        try { awakeAudio.hum.hum.stop(); awakeAudio.hum.gain.disconnect(); } catch { /* gone */ }
        awakeAudio.node = null; awakeAudio.hum = null; return;
      }
      if (awakeAudio.node) { awakeResume(); return; }
      if (typeof AudioContext !== 'function') return;
      try {
        const ctx = awakeAudio.ctx = awakeAudio.ctx || new AudioContext();
        awakeResume();
        const node = ctx.createScriptProcessor(0, 1, 1);
        node.onaudioprocess = () => {
          if (!awake || !realHidden() || !awakePending.size || awakeArmed) return;
          const now = performance.now();
          const gap = now - awakeBusyAt < AWAKE_BUSY_MS ? AWAKE_MS : AWAKE_IDLE_MS;
          if (now - awakeLast < gap) return;
          awakeFire(now);
        };
        node.connect(ctx.destination);
        awakeAudio.node = node;
        const hum = ctx.createOscillator();
        const gain = ctx.createGain();
        hum.frequency.value = 40;
        gain.gain.value = 0.02;
        hum.connect(gain);
        gain.connect(ctx.destination);
        hum.start();
        awakeAudio.hum = { hum, gain };
      } catch { awakeAudio.node = null; awakeAudio.hum = null; } // no audio: the switch works where the browser allows it, and stays honest elsewhere
    }
    awakeOff = () => awakePump(false);
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', () => {
        if (realHidden()) {
          // The frame the browser was about to run before it put the page away never comes: take it back and
          // let the audio clock answer it.
          if (awake) { if (awakeReal && realCancel) realCancel(awakeReal); awakeFire(performance.now()); awakePump(true); }
        } else { awakePump(false); if (awakePending.size) awakeArm(); }
      });
      const awakeGesture = () => { awakeResume(); document.removeEventListener('pointerdown', awakeGesture); document.removeEventListener('keydown', awakeGesture); };
      document.addEventListener('pointerdown', awakeGesture);
      document.addEventListener('keydown', awakeGesture);
    }
    awake = awakeInstalled = true;
  }
  function awakeOn() { return awake; }
  // The switch itself is a mark on the page's record plus a reload: on, so the game takes this script's frames
  // from its first breath; off, so a fresh load leaves the browser's own APIs where the browser put them.
  function setAwake(on) { try { localStorage.setItem('cc-awake', on ? '1' : '0'); } catch { /* stored where it can be */ } awake = awakeInstalled && on; if (!on) awakeOff(); }
  function awakeAcked() { return awakeAckLevel() >= 2; }
  function awakeAckSet() { try { localStorage.setItem('cc-awakeAck', '2'); } catch { /* noted where it can be */ } }
