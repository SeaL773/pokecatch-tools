  // ---------- What the page would report about us ----------
  // The game keeps six page APIs under watch — Date, Date.now, performance.now, setTimeout, setInterval and
  // requestAnimationFrame — and uploads whatever stands hooked there with the save (its Clock module; the ban code
  // rt). This script may call through the page's window but must never replace one of the six. With cc-debug set to
  // 1, the set is watched from this moment, answered again eight seconds on, and answered from the console by
  // __ccAudit() whenever asked.
  if (localStorage.getItem('cc-debug') === '1') {
    const WATCH = ['Date', 'Date.now', 'performance.now', 'setTimeout', 'setInterval', 'requestAnimationFrame'];
    const at = (path) => { const [a, b] = path.split('.'); return b ? window[a]?.[b] : window[a]; };
    const native = (fn) => { try { return /\[native code\]\s*\}\s*$/.test(String(fn)); } catch { return false; } };
    const first = WATCH.map(at), keysAtStart = new Set(Object.keys(window));
    const audit = () => {
      const changed = WATCH.filter((path, i) => at(path) !== first[i] || !native(at(path)));
      const added = Object.keys(window).filter((k) => !keysAtStart.has(k));
      console.warn(`[cc-audit] ${WATCH.length - changed.length}/${WATCH.length} watched APIs native`
        + (changed.length ? `: ${changed.join(', ')} replaced` : '')
        + `; ${added.length} page keys added${added.length ? `: ${added.join(', ')}` : ''}`
        + `; bundle ${gate.mainBundle ?? 'a kept copy'}${gate.bundleVerified ? '' : ' not yet verified'}`);
      return { changed, added, bundle: gate.mainBundle ?? null, verified: !!gate.bundleVerified };
    };
    Object.defineProperty(window, '__ccAudit', { value: audit, configurable: true });
    setTimeout(() => { try { audit(); } catch {} }, 8000);
  }
