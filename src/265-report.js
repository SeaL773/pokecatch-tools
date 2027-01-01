  // ---------- What a report needs ----------
  // The text the settings copy, to go into a report: this version, its manager and the game build, the browser, what is
  // switched on, the kinds of fight the battle port no longer plays (it ended apart from the game there), and what went
  // wrong on this page (faults). Nothing of the save: no trainer, no Pokémon, no queue.
  function reportText() {
    let via = '';
    try { via = [GM_info.scriptHandler, GM_info.version].filter(Boolean).join(' '); } catch {}
    const list = (of) => of.filter(Boolean).join(', ') || 'none', at = (t) => new Date(t).toTimeString().slice(0, 8);
    return [
      `PokeCatch Tools ${[VERSION, gfURL && 'Greasy Fork', via].filter(Boolean).join(' · ')}`,
      `Game build ${window.BUILD}${window.BUILD === BUILD ? '' : ` (made for ${BUILD})`} · panel ${lang}, tab ${tab} · window ${innerWidth}x${innerHeight}`,
      navigator.userAgent,
      `On: ${list([autoMode(), shinyAuto && 'steering', shinyFed() && 'shiny berries', huntBerry && 'target berry', legBerry && 'legend berry', btOut && 'battles count expeditions', renewKeys.size && `kept berries ${renewKeys.size}`, pushAuto && 'coin drops', eggFeed && 'egg berries'])}`,
      `Port off: ${list([...Object.keys(btTrialEng).filter((k) => !btTrialEng[k].on), !ugEngOn && 'expedition'])}`,
      `Errors: ${faults.length || 'none'}`,
      ...faults.map((x) => `${at(x.at)} x${x.n} ${x.where}: ${x.what}`),
    ].join('\n');
  }
  // Puts a text on the clipboard; false when the browser refuses
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch {}
    const box = document.createElement('textarea');
    box.value = text;
    panel.append(box);
    box.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch {}
    box.remove();
    return ok;
  }

