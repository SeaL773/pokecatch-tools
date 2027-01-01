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
  let awakeAck = (() => { try { return localStorage.getItem('cc-awakeAck') === '1'; } catch { return false; } })();
  // One frame every 20 ms behind the page: the Coin Pusher's sweeps and the game's few timers keep their pace
  // near enough, and a night of it is a fraction of the battery a lit screen would take.
  const AWAKE_MS = 20;
  const awakeWant = () => { try { return localStorage.getItem('cc-awake') === '1'; } catch { return false; } };
  if (awakeWant()) {
    const awakeDisguise = new Map();
    const realToString = Function.prototype.toString;
    function awakeToString() { return awakeDisguise.get(this) || realToString.call(this); }
    awakeDisguise.set(awakeToString, 'function toString() { [native code] }');
    Function.prototype.toString = awakeToString;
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
      if (!document.hidden && realRaf) { awakeArmed = true; awakeReal = realRaf(awakeFire); return; }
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
          if (!awake || !document.hidden || !awakePending.size || awakeArmed) return;
          const now = performance.now();
          if (now - awakeLast < AWAKE_MS) return;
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
        if (document.hidden) {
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
  function awakeAcked() { try { localStorage.setItem('cc-awakeAck', '1'); } catch { /* noted where it can be */ } }
