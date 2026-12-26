  const { BUILD, VERSION, gfURL, INSTALL_URL, barred, mayAsk, askNote, newest, lastAsk, newer } = gate;   // from the boot gate
  if (window.__catchCompass) return;
  window.__catchCompass = true;
  // Egg Stargazing, now the Eggs tab, stands down when it sees either flag
  window.__pcTools = VERSION;
  window.__eggQuery = true;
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
            if (localStorage.getItem('cc-debug') === '1') window.__ccNS = NS;
          }
        } catch {}
      }
      return result;
    },
  });

