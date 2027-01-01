  const { BUILD, VERSION, gfURL, INSTALL_URL, barred, mayAsk, askNote, newest, lastAsk, newer } = gate;   // from the boot gate
  // One flag for the family: another copy of this script, and Egg Stargazing (now its Eggs tab), stand down when they
  // see it. It stands non-enumerable: a script walking the page's keys finds nothing to point at.
  if (window.__pcTools) return;
  Object.defineProperty(window, '__pcTools', { value: VERSION, configurable: true });
  // Up to 6.7.5 a server tool warning turned the script off for good with this flag. A warning no longer stops it,
  // so a flag left behind goes
  try { localStorage.removeItem('seal-pc-off'); } catch {}

  // ---------- Read-only handle on the game's module table ----------
  // Forward freeze unchanged and retain the module table once. Keep the same callable
  // for this document: restoring it later would invalidate references held by the game.
  let NS = null, listening = true;
  const isNamespace = (o) => !!o && typeof o === 'object' &&
    'STORY' in o && 'Adventure' in o && 'Game' in o && 'DAYTIME' in o && 'WEATHER' in o;
  Object.freeze = new Proxy(Object.freeze, {
    apply(target, receiver, args) {
      const result = Reflect.apply(target, receiver, args);
      // The game's freeze already succeeded: nothing in this check may throw into its call
      if (listening) {
        try {
          if (isNamespace(result)) {
            NS = result;
            listening = false;
            gate.inTime();
            if (localStorage.getItem('cc-debug') === '1') Object.defineProperty(window, '__ccNS', { value: NS, configurable: true });
          }
        } catch {}
      }
      return result;
    },
  });

