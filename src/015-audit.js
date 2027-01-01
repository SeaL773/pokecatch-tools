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
      // Keys the page adds after boot are mostly the game's own late modules (CoinPusher joins on opening the
      // casino), not this script's: only a replaced watched API is news worth a warning. The rest is a note.
      const added = Object.keys(window).filter((k) => !keysAtStart.has(k) && k.startsWith('__cc'));
      const other = Object.keys(window).filter((k) => !keysAtStart.has(k) && !k.startsWith('__cc'));
      const report = `${WATCH.length - changed.length}/${WATCH.length} watched APIs native`
        + (changed.length ? `: ${changed.join(', ')} replaced` : '')
        + `; ${added.length} keys added${added.length ? `: ${added.join(', ')}` : ''}`
        + (other.length ? `; ${other.length} the page added itself` : '')
        + `; bundle ${gate.mainBundle ?? 'a kept copy'}${gate.bundleVerified ? '' : ' not yet verified'}`;
      if (changed.length) console.warn(`[cc-audit] ${report}`); else console.info(`[cc-audit] ${report}`);
      return { changed, added, bundle: gate.mainBundle ?? null, verified: !!gate.bundleVerified };
    };
    Object.defineProperty(window, '__ccAudit', { value: audit, configurable: true });
    setTimeout(() => { try { audit(); } catch {} }, 8000);
  }
