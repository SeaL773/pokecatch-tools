import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { parts, source } from './source.mjs';

const built = readFileSync(new URL('../pokecatch-catch-compass.user.js', import.meta.url), 'utf8');
// Execute the shipped state machine with an isolated game, clock and storage.
const core = source.slice(source.indexOf('  // ---------- Read-only handle'), source.indexOf('  // ---------- Pokémon names,'));
const tick = source.slice(source.indexOf('  function tick(force)'), source.indexOf('  const start ='));
const acquisitionText = source.slice(source.indexOf('  function zoneStateText('), source.indexOf('  const monCell ='));
// The panel's number format, which status lines use too. Assigned rather than declared, so a test that declares its
// own num stub in the same context still can
const numDef = source.match(/^  const num = \(n\) => .*$/m)[0].replace(/^\s*const num =/, 'globalThis.num =');
// The language packs' section: game text in the panel's language, then Pokémon names
const namesSection = source.slice(source.indexOf('  // ---------- Game text in the panel'), source.indexOf('  // ---------- Static sprites'));

function game({ queueMode = false, overlap = false, stored = {}, more = () => ({}), globals = {} } = {}) {
  const values = new Map(Object.entries({
    'cc-riskOk': '"0.6.0"',
    'cc-lang': '"zh"', 'cc-picks': '[529]', 'cc-auto': String(!queueMode),
    'cc-qauto': String(queueMode), 'cc-queue': JSON.stringify(queueMode || overlap ? [{ id: 529, reg: 'unova' }] : []),
    'cc-extraMin': '2', 'cc-extraMax': '2', ...stored,
  }));
  const calls = [], timers = new Map(), frames = [];
  let timerId = 0;
  const adv = { chapter: 0, unlocked: 2, node: 0, nodes: [{ type: 'wild', name: 'Cave', bg: 'cave' }], paused: false, capture: { on: true }, loops: [2], badges: ['Maître Unys'] };
  const state = { adv, mons: [], dex: {}, buffs: {}, roam: { at: { 641: { ch: 1, until: Date.now() + 600000 } }, caught: [] } };
  const dust = { kind: 'route', name: 'Cave', bg: 'cave', wild: 2, species: [1] };
  const day = { kind: 'route', name: 'White Forest', bg: 'forest', day: true, wild: 2, species: [333] };
  let phase = 'day';
  const ns = {
    EVOLUTIONS: {}, ENCOUNTERS: {}, HABITATS: {}, FORMS: { baseOf: id => id },
    Game: {
      S: state, time: () => Date.now(), now: () => Date.now(), inDex: id => !!state.dex[id] && state.mons.some(m => m.id === id), save: () => calls.push(['save']),
      // As the game's before v0.6.2, from the Pokémon's own entry only
      dexState: id => (ns.Game.inDex(id) ? 'caught' : state.dex[id] ? 'lost' : state.seen?.[id] ? 'seen' : 'unknown'),
      // As the game's: its own entry or a form's but a Mega's
      dexAny: id => !!state.dex[id] || Object.keys(state.dex).some(k => state.dex[k] && +k !== id && ns.FORMS.baseOf(+k) === id && !ns.FORMS.isMega?.(+k)),
      groupOf: reg => reg, withWallet: (_group, fn) => fn(), homeKey: reg => reg, tierOf: () => ({ key: 'normal' }), caughtHere: () => false,
    },
    App: { current: 'adventure' }, CatchUp: { held: false, pending: false, busy: false },
    TabLock: { lost: false, mine() { return !this.lost; } },
    STORY: {
      CHAPTERS: [{ steps: [dust] }, { steps: [{ ...dust }] }, { steps: [day] }],
      REGIONS: [{ key: 'unova' }], regionOf: () => ({ key: 'unova' }), routeBand: () => [5, 10],
      chaptersOf: reg => ns.STORY.CHAPTERS.flatMap((_, ch) => (ns.STORY.regionOf(ch).key === reg ? [ch] : [])),
    },
    Adventure: {
      zonePool: node => (node.species || [1]).map(id => ({ id, on: true, pct: 10 })),
      toggleLoop: ch => { adv.loops = adv.loops.includes(ch) ? adv.loops.filter(c => c !== ch) : [...adv.loops, ch]; },
      isLooping: ch => adv.loops.includes(ch),
      loopKey: ch => { const c = ns.STORY.CHAPTERS[ch]; return c?.league ? c.reg && c.reg !== 'kanto' ? 'L:' + c.reg : 'L' : ch; },
      // The chapter call the map's buttons make: a fresh run of that chapter (building one leaves any zone)
      setChapter: ch => { calls.push(['set', ch]); adv.chapter = ch; adv.nodes = adv.nodes.map(n => ({ ...n })); adv.node = 0; adv.zone = null; return true; },
    },
    DAYTIME: { phase: () => ({ key: phase }) },
    WEATHER: {
      current: () => 'sun', hours: () => null,
      // As the game's since v0.6.33: a step told so and a night zone, whatever the hour; else by the clock, but never in a
      // zone, the Tower, an event or the sandbox
      nightHere: n => {
        const a = ns.Game.S.adv, z = a?.zone && ns.LegendZones?.get?.(a.zone.id);
        if (n?.night || (z && (z.night || z.when === 'night' || z.moon))) return true;
        return a?.zone || a?.tower || a?.event || ns.Game.inSandbox?.() ? false : ns.DAYTIME.phase().key === 'night';
      },
    },
    CONFIG: { BUFF_BERRIES: {}, ROAMING: { GROUPS: [{ ids: [641, 642], unlock: 'Maître Unys', regions: ['unova'] }, { ids: [243], unlock: 'Maître Johto', regions: ['johto'] }], CATCH: 0.04, MIN_LEVEL: 100 },
    PHENOMENA: { REGIONS: ['unova'], CHANCE: [0.05, 0.1], ITEM: 0.2, KINDS: {
      dust: { bg: ['cave'], pool: { 529: 5, 530: 1, local: 79, evolved: 15 } },
      grass: { bg: ['forest'], pool: { 531: 5, 587: 5, local: 75, evolved: 15 } },
    } } },
    ...more(),
    Screens: { adventure: {
      restartChapter: ch => { calls.push(['restart', ch]); adv.nodes = adv.nodes.map(n => ({ ...n })); adv.node = 0; },
      goChapter: ch => { calls.push(['go', ch]); adv.chapter = ch; adv.nodes = [{ type: 'wild', bg: 'cave', name: 'Cave' }]; adv.node = 0; adv.zone = null; },
    } },
  };
  // titled: the game's title screen is up (a class on the page's body)
  const page = { titled: false }, document = { hidden: false, title: 'Game', body: { classList: { contains: (c) => !!page[c] } }, addEventListener() {}, getElementById: () => null };
  const ctx = vm.createContext({
    ns, document, navigator: { language: 'zh-CN' }, console, location: { reload: () => calls.push(['reload']) },
    window: {}, frames,
    localStorage: { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, String(v)), removeItem: k => values.delete(k) },
    setTimeout: (fn, ms) => { const id = ++timerId; timers.set(id, { fn, ms }); return id; },
    clearTimeout: id => timers.delete(id),
    // A message to the page is a task of its own: it runs with the timers
    MessageChannel: class {
      constructor() {
        const port1 = { onmessage: null, close() {} };
        this.port1 = port1;
        this.port2 = { postMessage: data => { const id = ++timerId; timers.set(id, { fn: () => port1.onmessage?.({ data }), ms: 0 }); } };
      }
    },
    ...globals,
  });
  vm.runInContext(`${core}
    const rawName = id => String(id), formLabel = f => String(f.form || ''), syncControls = () => {};
    var decorateMarket = () => {};   // the game page's own, where a test loads that part, takes its place
    ${numDef}
    const render = () => frames.push(status);
    const dexEntries = () => dexList().map((r) => Object.assign(r, dexSource(r.id, r.owned)));   // the rows with their sources
    showToast = () => {};
    ${tick}
    ${acquisitionText}
    Object.freeze(ns);
    checkCatch();
  `, ctx);
  const run = code => vm.runInContext(code, ctx);
  const fire = () => { const next = timers.entries().next().value; assert.ok(next, 'expected scheduled move'); timers.delete(next[0]); next[1].fn(); };
  const catchMon = (id, reg = 'unova') => { state.mons.push({ id, reg }); (state.dex[id] ||= { regs: {} }).regs[reg] = true; };
  return { run, fire, calls, timers, frames, adv, state, ns, document, page, values, catchMon,
    phase: value => { phase = value; }, roamerFree: value => { state.roam.caught = value ? [] : [641]; } };
}

test('rules: saved automation waits for acknowledgement, including background handoff; confirmation resumes the saved mode', () => {
  // No battle of the run is shiny
  const none = (g) => { g.ns.Game.fixedRoll = () => 1; return g; };
  for (const previous of [null, '"older rules"']) {
    const g = none(game({ stored: { 'cc-riskOk': previous, 'cc-open': 'false', 'cc-shinyAuto': 'true', 'cc-berryAuto': 'true' } }));
    g.run('tick(); onHide()');
    assert.deepEqual(g.adv.loops, [2]); assert.deepEqual(g.calls, []); assert.equal(g.timers.size, 0);
    assert.deepEqual(Array.from(g.run('[auto, shinyAuto, berryAuto]')), [true, true, true]);
    g.run('acceptRules()');
    g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
    const reload = none(game({ stored: Object.fromEntries(g.values) }));
    reload.run('tick()'); reload.fire(); assert.deepEqual(reload.calls, [['restart', 0]]);
  }
});
// The panel's mode switch, Pause and Resume, which the slice of the core leaves out
const modesSource = source.slice(source.indexOf('  function setMode(m)'), source.indexOf('  function syncControls()'));
function withModes(g) {
  g.run(`const MODES = ['off', 'chapter', 'items', 'steps', 'queue']; ${modesSource}`);
  return g;
}
test('an error in the mode or in steering: nothing is moved, the status says so and the light turns red, the place is noted for the report; over once it no longer happens', () => {
  const broke = (g) => {
    assert.deepEqual([g.frames.at(-1), g.run('statusKind'), g.timers.size], ['出错停住了，设置里可复制诊断信息', 'bad', 0]);
    return Array.from(g.run('faults'), (x) => [x.where, x.what.split(' < ')[0], x.n]);
  };
  const g = game();
  g.run('const was = chapterTick; chapterTick = () => { throw new Error("shape"); }; tick(); tick()');
  assert.deepEqual(broke(g), [['mode', 'Error: shape', 2]]);
  g.run('chapterTick = was; tick()');
  assert.equal(g.run('statusKind'), ''); assert.equal(g.timers.size, 1);
  // Steering's error holds the mode too: its moves could leave the shiny steering waits for
  const s = shinyGame({ shiny: [], stored: { 'cc-auto': 'true' } });
  s.run('tick()'); assert.equal(s.timers.size, 1);
  s.run('const land = landTick; landTick = () => { throw new Error("steer"); }; tick()');
  assert.deepEqual(broke(s), [['steering', 'Error: steer', 1]]);
  // So does not knowing whether a shiny is still due on this run
  s.run('landTick = land; shinyOnRun = () => { throw new Error("due"); }; tick()');
  assert.deepEqual(broke(s).at(-1), ['shiny on this run', 'Error: due', 1]);
  // A berry steering cannot work out is noted, the move to the shiny going on
  const b = shinyGame();
  b.run('catchTick = () => { throw new Error("berry"); }; tick()');
  assert.deepEqual([Array.from(b.run('faults'), (x) => x.where), b.timers.size], [['capture berry'], 1]);
});
test('target replay: with no target picked, or none in the chapter, it says so instead of showing as running', () => {
  const g = game({ stored: { 'cc-picks': '[]' } });
  g.run('tick()'); assert.deepEqual([g.frames.at(-1), g.run('statusKind')], ['还没选目标：点本章的宝可梦选', 'warn']);
  g.run('picks = new Set([333]); tick()');
  assert.deepEqual([g.frames.at(-1), g.run('statusKind')], ['当前时段与天气下本章没有目标', 'warn']);
  g.adv.league = { tier: 1 }; g.run('picks = new Set([529]); tick()');
  assert.deepEqual([g.frames.at(-1), g.run('statusKind')], ['在活动、联盟、塔或传说区里，出来后继续', 'warn']);
  assert.equal(g.timers.size, 0);
});
test('target replay: a catch goes on for the other targets of the chapter, the one caught dropped from them, and turns off with the last', () => {
  const g = game({ stored: { 'cc-picks': '[529,1,333]' } });
  g.catchMon(529); g.run('checkCatch()');
  assert.equal(g.run('notice'), '抓到了529！还剩 1 个目标，继续重玩');
  assert.deepEqual([g.run('auto'), g.values.get('cc-picks')], [true, '[1,333]']);
  // 333 lives in another chapter, so 1 was the last one here
  g.catchMon(1); g.run('checkCatch()');
  assert.equal(g.run('notice'), '抓到了1！已关闭自动重玩，游戏会接着往下打');
  assert.deepEqual([g.run('auto'), g.values.get('cc-auto'), g.values.get('cc-picks')], [false, 'false', '[1,333]']);
});
test('catches: a target back from the Daycare, an expedition or a trade is no catch; one caught while others are out is', () => {
  const g = game({ stored: { 'cc-picks': '[529]' } }), mon = { uid: 'm1', id: 529, reg: 'unova' };
  g.state.dex[529] = { regs: { unova: true } };
  g.state.pension = { mons: [{ mon }] }; g.run('catchBase.clear(); checkCatch()');
  // Taken out, sent down the Underground, given in a trade, and back
  g.state.pension.mons = []; g.state.mons.push(mon); g.run('checkCatch()');
  g.state.mons.pop(); g.state.under = { slots: [{ mons: [mon] }] }; g.run('checkCatch()');
  g.state.under.slots = []; g.state.tradeOut = { mon }; g.run('checkCatch()');
  g.state.tradeOut = null; g.state.mons.push(mon); g.run('checkCatch()');
  assert.deepEqual([g.run('notice'), g.run('auto')], ['', true]);
  g.state.mons.push({ uid: 'm2', id: 529, reg: 'unova' }); g.run('checkCatch()');
  assert.match(g.run('notice'), /^抓到了529！/);
});
test('rules: a target caught before acknowledgement still ends target replay', () => {
  const g = game({ stored: { 'cc-riskOk': null } });
  g.catchMon(529); g.run('checkCatch()');
  assert.equal(g.run('auto'), false); assert.equal(g.values.get('cc-auto'), 'false');
  g.run('acceptRules()'); assert.equal(g.timers.size, 0); assert.deepEqual(g.calls, []);
});
test('rules: loops steering set to wait in a League go back while new rules wait to be accepted', () => {
  const g = leagueGame({ 'cc-riskOk': '"older rules"', 'cc-parkLoops': JSON.stringify({ who: '1:7', loops: [2], set: ['L'] }) });
  g.adv.loops = ['L'];
  g.run('tick()');
  assert.deepEqual(g.adv.loops, [2]); assert.equal(g.values.has('cc-parkLoops'), false);
});

for (const queueMode of [false, true]) {
  const mode = queueMode ? 'queue' : 'chapter';
  test(`${mode}: empty run replays after a bounded random wait`, () => {
    const g = game({ queueMode }); g.run('tick()');
    const delay = [...g.timers.values()][0].ms;
    assert.ok(delay >= 1500 && delay <= 4000);
    g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
  });
  test(`${mode}: game already paused does not schedule`, () => {
    const g = game({ queueMode }); g.adv.paused = true; g.run('tick()');
    assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /游戏已暂停/);
  });
  for (const [name, change] of [
    ['pause', g => { g.adv.paused = true; }],
    ['hidden tab', g => { g.document.hidden = true; }],
    ['catch-up', g => { g.ns.CatchUp.busy = true; }],
    ['game starting up', g => { g.ns.CatchUp.launching = true; }],
    ['new run', g => { g.adv.nodes = [...g.adv.nodes]; }],
    ['special adventure', g => { g.adv.event = {}; }],
    ['automation off', g => { g.run('auto = false; qauto = false'); }],
    ['lost game lock', g => { g.ns.TabLock.lost = true; }],
  ]) test(`${mode}: ${name} during delay cancels the move`, () => {
    const g = game({ queueMode }); g.run('tick()'); change(g); g.fire(); assert.deepEqual(g.calls, []);
  });
}
for (const queueMode of [false, true]) test(`${queueMode ? 'queue' : 'chapter'}: on another screen the replay uses the chapter call and the screen stays`, () => {
  const g = game({ queueMode }); g.ns.App.current = 'dex'; g.run('tick()'); g.fire();
  assert.deepEqual(g.calls, [['set', 0]]); assert.equal(g.ns.App.current, 'dex');
});
for (const queueMode of [false, true]) test(`${queueMode ? 'queue' : 'chapter'}: a horde in progress holds the replay until its battle ends`, () => {
  const g = game({ queueMode }); g.adv.battle = { kind: 'wild', horde: true }; g.run('tick()');
  assert.equal(g.timers.size, 0);
  g.adv.battle = null; g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
});
test('a horde that starts during the delay cancels the move', () => {
  const g = game(); g.run('tick()'); g.adv.battle = { kind: 'wild', horde: true }; g.fire(); assert.deepEqual(g.calls, []);
});
test('shiny steering leaves a horde only for a shiny still standing in it', () => {
  const g = game(); g.run('shinyAuto = true; landing = { live: { id: 1 } }');
  g.adv.battle = { kind: 'wild', horde: true, wk: 5, enemies: [{ id: 1, hp: 10 }, { id: 1, shiny: true, hp: 10 }] };
  assert.equal(g.run('canAutomate()'), true);
  g.adv.battle.enemies[1].hp = 0; assert.equal(g.run('canAutomate()'), false);
  g.adv.battle.enemies[1].hp = 10; g.run('landing = { live: null }'); assert.equal(g.run('canAutomate()'), false);
});

test('chapter: cleared picks cannot replay through a stale callback', () => {
  const g = game(); g.run('tick(); picks.clear()'); g.fire(); assert.deepEqual(g.calls, []);
});
test('queue: auto capture disabled during delay prevents replay', () => {
  const g = game({ queueMode: true }); g.run('tick()'); g.adv.capture.on = false; g.fire(); assert.deepEqual(g.calls, []);
});
test('queue: deleted destination is rechecked before switching', () => {
  const g = game({ queueMode: true }); g.adv.chapter = 1; g.adv.unlocked = 2;
  g.ns.STORY.CHAPTERS[1].steps = []; g.run('tick(); queue = []'); g.fire(); assert.deepEqual(g.calls, []);
});
test('queue: newest chapter that starts advancing is not abandoned', () => {
  const g = game({ queueMode: true }); g.adv.chapter = 2; g.run('tick()'); g.adv.node = 1; g.fire(); assert.deepEqual(g.calls, []);
});
test('queue: newly added target protects the current run', () => {
  const g = game({ queueMode: true });
  g.adv.nodes = [{ type: 'wild', name: 'Cave', bg: 'cave', species: [1] }];
  g.run('tick(); queue.push({id: 1, reg: "unova"})'); g.fire(); assert.deepEqual(g.calls, []);
});
test('queue: saving edits cancels the outstanding timer', () => {
  const g = game({ queueMode: true }); g.run('tick(); queue = []; saveQueue()'); assert.equal(g.timers.size, 0);
});
test('chapter: overlapping queued target still stops immediately on capture', () => {
  const g = game({ overlap: true }); g.run('tick()'); g.catchMon(529);
  // Exercise capture between the 700 ms watcher ticks and the actual move.
  g.fire(); assert.equal(g.run('auto'), false); assert.deepEqual(g.calls, []);
  assert.equal(g.values.get('cc-auto'), 'false'); assert.match(g.run('notice'), /已关闭自动重玩/);
});
test('queue: captured target does not execute its old replay', () => {
  const g = game({ queueMode: true }); g.run('tick()'); g.catchMon(529); g.fire();
  assert.deepEqual(g.calls, []); assert.equal(g.run('qauto'), true);
});
test('a historical registration in another region does not stop the current chapter hunt', () => {
  const g = game(); g.run('queue = [{id:529,reg:"kanto"}]; checkCatch()'); g.state.dex[529] = { regs: { kanto: true } };
  g.run('checkCatch()'); assert.equal(g.run('auto'), true);
});
test('chapter: empty-run guard stays visible and blocks background handoff', () => {
  const g = game(); g.run('emptyRuns = 100; tick()'); g.fire(); g.run('tick(); tick(); onHide()');
  assert.equal(g.run('pausedByGuard'), true); assert.match(g.frames.at(-1), /已暂停自动重玩/);
  assert.deepEqual(g.adv.loops, [2]); assert.equal(g.values.has('cc-loopsBackup'), false);
});
for (const queueMode of [false, true]) test(`background: paused game keeps user loops (${queueMode})`, () => {
  const g = game({ queueMode }); g.adv.paused = true; g.run('onHide()'); assert.deepEqual(g.adv.loops, [2]);
});
test('background: disabled auto capture does not hand off queue hunting', () => {
  const g = game({ queueMode: true }); g.adv.capture.on = false; g.run('onHide()'); assert.deepEqual(g.adv.loops, [2]);
});
test('background: active hunt still hands off and preserves original loops', () => {
  const g = game(); g.run('tick(); onHide()');
  assert.deepEqual(g.adv.loops, [0]); assert.deepEqual(JSON.parse(g.values.get('cc-loopsBackup')).loops, [2]); assert.equal(g.timers.size, 0);
});

// Item replay in chapter 0, whose route is marked with items; this run has item steps 2 and 4, then three more steps.
// The game fixture plays exactly 2 extra steps, so the replay point is step 6.
function itemGame(stored = {}) {
  const g = game({ stored: { 'cc-auto': 'false', 'cc-itemAuto': 'true', ...stored } });
  g.ns.STORY.CHAPTERS[0].steps[0].item = true;
  g.adv.nodes = ['wild', 'item', 'wild', 'item', 'wild', 'wild', 'wild'].map(type => ({ type, name: 'Cave', bg: 'cave' }));
  return g;
}
test('items: replays only once the run passes its last item step plus the extra steps, after a bounded random wait', () => {
  const g = itemGame(); g.adv.node = 3; g.run('tick()');
  assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /第 6 步之后重玩/);
  g.adv.node = 4; g.run('tick()'); assert.equal(g.timers.size, 0);
  g.adv.node = 5; g.run('tick()'); assert.equal(g.timers.size, 0);
  g.adv.node = 6; g.run('tick()');
  const delay = [...g.timers.values()][0].ms; assert.ok(delay >= 1500 && delay <= 4000);
  g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
});
test('items: the extra range is rolled once per run, and a zero range replays right after the last item step', () => {
  const none = itemGame({ 'cc-extraMin': '0', 'cc-extraMax': '0' }); none.adv.node = 4; none.run('tick()');
  assert.equal(none.timers.size, 1); none.fire(); assert.deepEqual(none.calls, [['restart', 0]]);
  const g = itemGame({ 'cc-extraMin': '1', 'cc-extraMax': '3' }); g.adv.nodes.push({ type: 'wild', name: 'Cave', bg: 'cave' }, { type: 'wild', name: 'Cave', bg: 'cave' }); g.run('Math.random = () => .99');
  g.adv.node = 4; g.run('tick()'); assert.match(g.frames.at(-1), /第 7 步之后重玩/);
  g.run('Math.random = () => 0'); g.adv.node = 6; g.run('tick()'); assert.equal(g.timers.size, 0);
  g.adv.node = 7; g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
});
test("items: the extra steps end with the run, never before its last item step: past one on the next-to-last step the run replays on reaching the last", () => {
  // At its end the game takes a run on to the next chapter (and the replay back), so it replays in the chapter instead
  const g = itemGame(); g.adv.nodes = ['wild', 'item', 'wild'].map(type => ({ type, name: 'Cave', bg: 'cave' }));
  g.adv.node = 1; g.run('tick()'); assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /第 2 步之后重玩/);
  g.adv.node = 2; g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
  // An item on the last step is taken: the run plays it out
  const last = itemGame(); last.adv.nodes = ['wild', 'wild', 'item'].map(type => ({ type, name: 'Cave', bg: 'cave' }));
  last.adv.node = 2; last.run('tick()'); assert.equal(last.timers.size, 0); assert.match(last.frames.at(-1), /第 3 步之后重玩/);
});
test("queue: the run replays in its chapter when the extra steps after its last target would run past its last step, and never before that target", () => {
  // Five steps, the queue's 529 met on step 4: the 2 extra steps would end past step 5, where the game takes the run on
  // to the next chapter, so it replays on step 5
  const g = game({ queueMode: true }), step = (id) => ({ type: 'wild', name: 'Cave', bg: 'cave', species: [id] });
  g.adv.nodes = [step(1), step(1), step(1), step(529), step(1)];
  g.adv.node = 3; g.run('tick()'); assert.equal(g.timers.size, 0);
  g.adv.node = 4; g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
  // Met on the last step itself, the run plays it
  g.adv.nodes = [step(1), step(1), step(1), step(1), step(529)]; g.adv.node = 4; g.run('tick()'); assert.equal(g.timers.size, 0);
});
test('items: changing the extra range cancels a pending replay and recomputes the run in progress', () => {
  const g = itemGame({ 'cc-extraMin': '0', 'cc-extraMax': '0' }); g.adv.node = 4; g.run('tick()');
  assert.equal(g.timers.size, 1);
  g.run('setExtra(2, 2)');
  assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /第 6 步之后重玩/);
  assert.deepEqual([g.values.get('cc-extraMin'), g.values.get('cc-extraMax')], ['2', '2']);
  g.run('setExtra(0, 0)'); assert.equal(g.timers.size, 1);
  g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
});
test('items: runs without an item step replay right away, whatever the extra range, until ten in a row pause that chapter', () => {
  const g = itemGame({ 'cc-extraMin': '5', 'cc-extraMax': '5' }); g.adv.nodes = [{ type: 'wild', name: 'Cave', bg: 'cave' }];
  g.run('tick()'); const delay = [...g.timers.values()][0].ms; assert.ok(delay >= 1500 && delay <= 4000);
  g.fire(); assert.equal(g.calls.length, 1);
  for (let i = 2; i < 10; i++) { g.run('tick()'); g.fire(); assert.equal(g.calls.length, i); }
  g.run('tick()'); g.fire(); assert.equal(g.calls.length, 9);
  g.run('tick()'); assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /连续 10 轮都没有道具点/);
  g.ns.STORY.CHAPTERS[1].steps[0].item = true; g.adv.chapter = 1; g.adv.nodes = [...g.adv.nodes];
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls.at(-1), ['restart', 1]);
});
test('items: while a quest find is still to make, a run without its item step replays right away and one with it replays after it; only bad luck alone pauses', () => {
  // Chapter 0's route gives Axew's Broken Tusks, an item step with one on a run in ten, until ten are held or the nest is found
  const g = itemGame();
  g.ns.STORY.CHAPTERS[0].steps[0].questFind = { item: 'axew-fang', p: 0.1, upTo: 10, until: 'axew-nest' };
  g.state.items = { 'axew-fang': 3 };
  // This run's two item steps hold no tusk: replayed right away
  g.run('tick()'); assert.equal(g.timers.size, 1); g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
  // A tusk on step 2: replayed after it, without waiting for the item step on step 4
  const tusk = (nodes) => nodes.map((n, i) => (i === 1 ? { ...n, find: { item: 'axew-fang', upTo: 10, until: 'axew-nest' } } : n));
  g.adv.nodes = tusk(g.adv.nodes);
  g.run('tick()'); assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /第 4 步之后重玩/);
  // Ten held, or the nest found: every item step counts again
  g.adv.nodes = g.adv.nodes.map(({ find, ...n }) => n);
  for (const done of [() => { g.state.items['axew-fang'] = 10; }, () => { g.state.items['axew-fang'] = 3; g.adv.gifts = { 'axew-nest': 1 }; }]) {
    done(); g.run('tick()'); assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /第 6 步之后重玩/);
  }
  // Missing it is luck, not a fault: 44 runs in a row without one (a 1% streak at one in ten) pause it, naming it
  const p = itemGame();
  p.ns.STORY.CHAPTERS[0].steps[0].questFind = { item: 'axew-fang', p: 0.1, upTo: 10, until: 'axew-nest' };
  for (let i = 1; i < 44; i++) { p.run('tick()'); p.fire(); assert.equal(p.calls.length, i); }
  p.run('tick()'); p.fire(); assert.equal(p.calls.length, 43);
  p.run('tick()'); assert.equal(p.timers.size, 0); assert.match(p.frames.at(-1), /连续 44 轮都没有能出axew-fang（已有 0\/10）的道具点，已暂停自动重玩/);
});
test('items: a route loot still to get, its conditions met, counts only the item steps that roll it; the panel never marks where a hatching count starts', () => {
  // Chapter 0's Cave rolls an Adamant Orb, once, as one of its item steps is taken while Uxie is held; Meadow has item steps too
  const g = itemGame();
  g.ns.STORY.CHAPTERS[0].steps[0].loot = { 'adamant-orb': { p: 0.05, owns: [480] } };
  g.ns.STORY.CHAPTERS[0].steps.push({ kind: 'route', name: 'Meadow', bg: 'grass', wild: 1, item: true });
  const meadow = (...at) => g.adv.nodes.map((n, i) => ({ ...n, name: at.includes(i) ? 'Meadow' : 'Cave' }));
  g.adv.nodes = meadow(3);
  // Uxie not held: no orb can drop, so every item step counts, the last on step 4
  g.run('tick()'); assert.match(g.frames.at(-1), /第 6 步之后重玩/);
  // Uxie at the daycare: only Cave's item step on step 2 counts; the orb is shown with its chance
  g.state.pension = { mons: [{ mon: { uid: 'x', id: 480 } }] };
  g.run('tick()'); assert.match(g.frames.at(-1), /第 4 步之后重玩/);
  assert.equal(g.run("itemRun().wants.map((w) => w.loot.map(lootText).join(' / ')).join()"), 'adamant-orb 5%');
  // A run whose item steps are all Meadow's replays right away
  g.adv.nodes = meadow(1, 3); g.run('tick()');
  assert.equal(g.timers.size, 1); g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
  // Found once: every item step counts again
  g.adv.gifts = { 'adamant-orb': true }; g.adv.nodes = meadow(3); g.run('tick()'); assert.match(g.frames.at(-1), /第 6 步之后重玩/);
  // Manaphy's Egg waits for 20 eggs hatched since a badge. The game marks where that count starts the first time it asks;
  // the panel only reads it
  const e = itemGame();
  e.ns.STORY.CHAPTERS[0].steps[0].loot = { 'egg:490': { p: 1, badge: 'B', eggs: 20 } };
  e.ns.STORY.CHAPTERS[0].steps.push({ kind: 'route', name: 'Meadow', bg: 'grass', wild: 1, item: true });
  e.adv.nodes = e.adv.nodes.map((n, i) => (i === 3 ? { ...n, name: 'Meadow' } : n));
  e.adv.badges = ['B']; e.state.stats = { hatched: 25 };
  e.run('tick()'); assert.match(e.frames.at(-1), /第 6 步之后重玩/); assert.equal(e.adv.questFrom, undefined);
  e.adv.questFrom = { 'egg:490': 5 }; e.run('tick()'); assert.match(e.frames.at(-1), /第 4 步之后重玩/);
});
test('items: the second Manaphy egg (v0.6.34) counts once a Manaphy was yours, one is on the road team and 100 eggs have hatched since; it is called shiny, but not while every Manaphy you have is', () => {
  const wants = (change = () => {}) => {
    const g = itemGame();
    g.ns.STORY.CHAPTERS[0].steps[0].loot = { 'egg:490:shiny': { p: 1, sure: true, badge: 'B', after: 490, eggs: 100, team: [490], shiny: true, plain: 'an egg' } };
    Object.assign(g.adv, { badges: ['B'], questFrom: { 'egg:490:shiny': 30 } });
    Object.assign(g.state, { stats: { hatched: 130 }, dex: { 490: { n: 1 } }, mons: [{ uid: 'm', id: 490 }], team: ['m'] });
    change(g);
    return g.run("itemWants(0).flatMap((w) => w.loot.map(lootText)).join().replaceAll(rawName(490), 'Manaphy')");
  };
  assert.equal(wants(), '异色Manaphy的蛋 100%');
  assert.equal(wants((g) => { g.run("lang = 'en'"); }), 'Shiny Manaphy Egg 100%');
  assert.equal(wants((g) => { g.ns.Game.lacksPlain = (id) => id === 490; }), 'Manaphy的蛋 100%');
  for (const miss of [
    (g) => { g.state.stats.hatched = 129; }, (g) => { delete g.state.dex[490]; }, (g) => { g.state.team = []; }, (g) => { g.adv.badges = []; },
    (g) => { g.adv.gifts = { 'egg:490:shiny': 'plain' }; },
  ]) assert.equal(wants(miss), '');
});
test('items: no replay or background handoff where no route can hold an item step now', () => {
  for (const setup of [
    g => { g.adv.chapter = 1; },
    g => { g.ns.STORY.CHAPTERS[2].steps[0].item = true; g.adv.chapter = 2; g.phase('night'); },
    g => { g.ns.STORY.CHAPTERS[0].league = true; },
  ]) {
    const g = itemGame(); g.adv.node = 6; setup(g); g.run('tick(); onHide()');
    assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /本章路线没有道具点/); assert.deepEqual(g.adv.loops, [2]);
  }
  const day = itemGame(); day.adv.node = 6; day.ns.STORY.CHAPTERS[2].steps[0].item = true; day.adv.chapter = 2;
  day.run('tick()'); assert.equal(day.timers.size, 1);
});
test('items: a caught chapter target leaves item replay running and names only the catch', () => {
  const g = itemGame(); g.adv.node = 6; g.run('tick()'); g.catchMon(529); g.fire();
  assert.equal(g.run('itemAuto'), true); assert.equal(g.values.get('cc-itemAuto'), 'true');
  assert.equal(g.run('notice'), '抓到了529！'); assert.deepEqual(g.calls, [['restart', 0]]);
});
test('background: item replay hands its chapter to the game loop', () => {
  const g = itemGame(); g.run('onHide()');
  assert.deepEqual(g.adv.loops, [0]); assert.deepEqual(JSON.parse(g.values.get('cc-loopsBackup')).loops, [2]);
});
// Step replay in chapter 0 after step 3, targets or not; with the fixture's 2 extra steps the replay point is step 5
function stepGame(stored = {}) {
  const g = game({ stored: { 'cc-auto': 'false', 'cc-stepAuto': 'true', 'cc-stepAt': '3', ...stored } });
  g.adv.nodes = Array.from({ length: 8 }, () => ({ type: 'wild', name: 'Cave', bg: 'cave' }));
  return g;
}
test('steps: replays once the run passes the set step plus the extra steps, without any target', () => {
  const g = stepGame({ 'cc-picks': '[]' }); g.adv.node = 4; g.run('tick()');
  assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /第 5 步之后重玩/);
  g.adv.node = 5; g.run('tick()');
  const delay = [...g.timers.values()][0].ms; assert.ok(delay >= 1500 && delay <= 4000);
  g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
});
test('steps: a new step applies to the run in progress, and a saved pair of switches keeps the step one over targets', () => {
  const g = stepGame(); g.adv.node = 4; g.run('tick()'); assert.equal(g.timers.size, 0);
  g.run('setStepAt(1)'); assert.equal(g.values.get('cc-stepAt'), '1'); assert.equal(g.timers.size, 1);
  g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
  g.run('setStepAt(0)'); assert.equal(g.run('stepAt'), 1);
  const both = game({ stored: { 'cc-auto': 'true', 'cc-stepAuto': 'true' } });
  assert.equal(both.run('autoMode()'), 'steps'); assert.equal(both.run('auto'), false);
});
test("steps: a set step at or past the run's end replays as the run reaches its last step, before the next chapter; with the game's loop on there the loop starts it again", () => {
  const g = stepGame({ 'cc-picks': '[]', 'cc-stepAt': '20' }); g.adv.loops = []; g.adv.node = 6; g.run('tick()');
  assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /第 7 步之后重玩/);
  g.adv.node = 7; g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
  const loop = stepGame({ 'cc-picks': '[]', 'cc-stepAt': '20' }); loop.adv.loops = [0]; loop.adv.node = 7; loop.run('tick()');
  assert.equal(loop.timers.size, 0);
});
test('steps: in a League the set step counts across its rooms, as the run strip shows them, and the run starts again at its first room', () => {
  // Chapters 0 to 2 a League, each room the Center, the two trainers the game planned and the member: at the second
  // room's Center the run is at League step 5, the replay point (step 3 plus 2 extra)
  const g = stepGame({ 'cc-picks': '[]' }), ST = g.ns.STORY;
  const room = { steps: [{ kind: 'heal', name: 'Center' }, { kind: 'route', name: 'Hall' }, { kind: 'gym', name: 'Room', leader: 'X' }], league: true };
  ST.CHAPTERS.splice(0, 3, room, room, room);
  ST.leagueOf = (ch) => (ST.CHAPTERS[ch]?.league ? [0, 1, 2] : null);
  Object.assign(g.adv, { chapter: 1, leaguePlan: { 0: ['a', 'b'], 1: ['c', 'd'], 2: ['e', 'f'] }, node: 0,
    nodes: [{ type: 'heal', name: 'Center' }, { type: 'trainer', name: 'Hall' }, { type: 'trainer', name: 'Hall' }, { type: 'gym', name: 'Room' }] });
  g.run('tick()');
  assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /第 5 步之后重玩/);
  g.adv.node = 1; g.run('tick()'); g.fire();
  assert.deepEqual(g.calls, [['restart', 0]]);
  // Hidden with a later room under way, the game's loop takes the League whole
  g.adv.chapter = 1; g.run('onHide()');
  assert.deepEqual(g.adv.loops, ['L']);
});
test('day-only route and its phenomena are unavailable at night, without dropping conditions or how often they come', () => {
  const g = game(); g.phase('night');
  const spot = id => `spotIndex('unova').get(${id}).find(s=>s.ch===2)`;
  for (const id of [333, 531]) {
    assert.equal(g.run(`chapterSpecies(2).find(s=>s.id===${id}).on`), false);
    assert.equal(g.run(`chapterSpecies(2).find(s=>s.id===${id}).when.has('day')`), true);
    assert.equal(g.run(`${spot(id)}.on`), false);
    assert.equal(g.run(`spotRate(${spot(id)})`), 0);
  }
  // The Pokédex shows the rate each gives by day
  const night = [333, 531].map(id => g.run(`shownRate(${spot(id)})`));
  assert.ok(night.every(r => r > 0));
  g.run('queue = [{id:333,reg:"unova"}]'); assert.equal(g.run('queuePlan().pick'), null);
  g.phase('day'); assert.equal(g.run('chapterSpecies(2).find(s=>s.id===333).on'), true);
  assert.equal(g.run('queuePlan().pick.ch'), 2);
  assert.deepEqual([333, 531].map(id => g.run(`spotRate(${spot(id)})`)), night);
});
test('night-only route keeps its original route-band index', () => {
  const g = game(); const seen = [];
  g.ns.STORY.CHAPTERS[2].steps.push({ kind: 'route', name: 'Night', night: true, wild: 1, species: [25] });
  g.ns.STORY.routeBand = (ch, index, count) => { seen.push([ch, index, count]); return [5, 10]; };
  assert.equal(g.run('chapterSpecies(2).find(s=>s.id===25).on'), false);
  assert.deepEqual(seen, [[2, 0, 2], [2, 1, 2]]);
  g.phase('night'); assert.equal(g.run('chapterSpecies(2).find(s=>s.id===25).on'), true);
});
test('free roaming encounter overrides both regular and phenomenon targets', () => {
  const g = game(); g.adv.nodes = [{ type: 'wild', name: 'Cave', bg: 'cave', phenom: 'dust', roamer: 641 }];
  assert.equal(g.run('runInfo(new Set([529,1])).last'), -1);
  assert.equal(g.run('runInfo(new Set([641])).last'), 0);
  g.roamerFree(false); assert.equal(g.run('runInfo(new Set([529])).last'), 0);
});
test('item phenomena remain non-targets; ordinary wild phenomena remain targets', () => {
  const g = game(); g.adv.nodes = [{ type: 'item', phenom: 'dust', bg: 'cave', name: 'Cave' }];
  assert.equal(g.run('runInfo(picks).last'), -1);
  g.adv.nodes[0].type = 'wild'; assert.equal(g.run('runInfo(picks).last'), 0);
  g.run('tick()'); assert.equal(g.timers.size, 0);
});

// Roamers are queue entries: queue order sets priority, and a catch moves on to the next entry
const roamQueue = (ids = [641, 529]) => game({ queueMode: true, stored: { 'cc-queue': JSON.stringify(ids.map(id => ({ id, reg: 'unova' }))) } });
const roamNode = { type: 'wild', name: 'Cave', bg: 'cave', roamer: 641 };
test('queue roamer: goes to its chapter after a bounded wait', () => {
  const g = roamQueue(); g.run('tick()'); assert.match(g.frames.at(-1), /正在抓641/);
  const delay = [...g.timers.values()][0].ms; assert.ok(delay >= 1500 && delay <= 4000);
  g.fire(); assert.deepEqual(g.calls, [['go', 1]]);
});
test('queue roamer: in its chapter, replays only after its step plus the extra steps', () => {
  const g = roamQueue(); g.adv.chapter = 1; g.adv.nodes = [{ ...roamNode }, ...Array.from({ length: 4 }, () => ({ type: 'wild', name: 'Cave', bg: 'cave' }))];
  g.run('tick()'); assert.equal(g.timers.size, 0);
  g.adv.node = 2; g.run('tick()'); assert.equal(g.timers.size, 0);   // 2 extra steps: step 3 is the replay point
  g.adv.node = 3; g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['restart', 1]]);
});
test('queue roamer: a run built before it moved still plays its encounter first', () => {
  const g = roamQueue(); g.adv.nodes = [{ type: 'wild', name: 'Cave', bg: 'cave' }, { ...roamNode }];
  g.run('tick()'); assert.equal(g.timers.size, 0); assert.equal(g.run('queuePlan().pick.ch'), 0);
  g.adv.node = 2; g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 1]]);
});
test('queue roamer: holds while the game moves it and drops a follow made stale by a move', () => {
  const g = roamQueue(); g.state.roam.at[641].until = Date.now() - 1;
  g.run('tick()'); assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /正在换地方/);
  g.state.roam.at[641] = { ch: 1, until: Date.now() + 60000 }; g.run('tick()');
  g.state.roam.at[641] = { ch: 2, until: Date.now() + 60000 }; g.fire(); assert.deepEqual(g.calls, []);
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
});
test('queue roamer: one the game has not placed lets the next entry go first', () => {
  const g = roamQueue(); delete g.state.roam.at[641];
  assert.equal(g.run('queuePlan().pick.id'), 529);
});
test('queue roamer: its catch moves straight on to the next entry', () => {
  const g = roamQueue(); g.adv.chapter = 1; g.run('tick()');
  g.state.roam.caught.push(641); g.catchMon(641); g.run('checkCatch()');
  assert.match(g.run('notice'), /抓到了641！队列还剩 1 只/);
  assert.equal(g.run('queuePlan().pick.id'), 529);
});
test('queue roamer: hunted with the game auto capture off, which never stops roamer throws', () => {
  const g = roamQueue(); g.adv.capture.on = false; g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 1]]);
});
test('queue roamer: runs that never meet it hand over to the next entry until it moves', () => {
  const g = roamQueue(); g.adv.chapter = 1; g.adv.node = 3;
  for (let i = 0; i < 5; i++) { g.adv.node = 3; g.run('tick()'); g.fire(); }
  assert.equal(g.calls.length, 5);
  g.calls.length = 0; g.adv.node = 3; g.run('tick()'); g.fire(); assert.deepEqual(g.calls, []);
  assert.equal(g.run('queuePlan().pick.id'), 529);
  g.state.roam.at[641] = { ch: 0, until: Date.now() + 120000 };
  assert.equal(g.run('queuePlan().pick.id'), 641); assert.equal(g.run('queuePlan().pick.ch'), 0);
});
test('queue roamer: added anywhere, it belongs to its own region', () => {
  const g = game(); g.ns.STORY.regionOf = () => ({ key: 'kanto' });
  assert.equal(g.run('queueReg(243)'), 'johto'); assert.equal(g.run('queueReg(529)'), 'kanto');
  g.run('queue = [{ id: 243, reg: queueReg(243) }]'); assert.equal(g.run('queuePlan().pick'), null);
});
test('a roaming lock saved by v2.5 becomes the first queue entry with the queue on', () => {
  const g = game({ stored: { 'cc-roamLock': '641', 'cc-roamFrom': '0', 'cc-roamReturn': 'null' } });
  assert.equal(g.run('queue[0].id'), 641); assert.equal(g.run('qauto'), true);
  assert.equal(g.values.has('cc-roamLock'), false); assert.equal(g.values.get('cc-qauto'), 'true');
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 1]]);
});
test('queue roamer: background hands its chapter to the game loop', () => {
  const g = roamQueue(); g.adv.chapter = 1; g.run('onHide()');
  assert.deepEqual(g.adv.loops, [1]); assert.deepEqual(JSON.parse(g.values.get('cc-loopsBackup')).loops, [2]);
});

const ordinaryNode = { type: 'wild', name: 'Cave', bg: 'cave', species: [1] };
for (const capture of [false, true]) test(`mixed queue: replay point respects capture eligibility (${capture})`, () => {
  const g = roamQueue([641, 1]); g.adv.chapter = 1; g.adv.capture.on = capture;
  g.adv.nodes = [{ ...roamNode }, { type: 'heal' }, { type: 'heal' }, { ...ordinaryNode }, { type: 'heal' }, { type: 'heal' }];
  g.adv.node = 3; g.run('tick()');
  if (capture) {
    assert.equal(g.timers.size, 0);
    g.adv.node = 6; g.run('tick()');
  }
  g.fire(); assert.deepEqual(g.calls, [['restart', 1]]);
});
test('mixed queue: enabling capture during delay protects a later ordinary target', () => {
  const g = roamQueue([641, 1]); g.adv.chapter = 1; g.adv.capture.on = false;
  g.adv.nodes = [{ ...roamNode }, { type: 'heal' }, { type: 'heal' }, { ...ordinaryNode }];
  g.adv.node = 3; g.run('tick()'); g.adv.capture.on = true; g.fire();
  assert.deepEqual(g.calls, []);
});
test('mixed queue: a missing roamer hands off despite ordinary targets in every run', () => {
  const g = roamQueue([641, 1]); g.adv.chapter = 1; g.adv.nodes = [{ ...ordinaryNode }];
  for (let i = 0; i < 5; i++) {
    g.run('tick(); tick()'); assert.equal(g.timers.size, 0);
    g.adv.node = 3; g.run('tick(); tick()'); g.fire();
  }
  assert.deepEqual(g.calls, Array.from({ length: 5 }, () => ['restart', 1]));
  g.run('tick()'); g.adv.node = 3; g.run('tick()'); g.fire();
  assert.equal(g.calls.length, 5);
  g.run('tick()'); assert.match(g.frames.at(-1), /正在抓1 ·/);
  g.fire(); assert.equal(g.calls.length, 6);
});
test('mixed queue: catching an incidental target does not reset roamer misses', () => {
  const g = roamQueue([641, 1, 529]); g.adv.chapter = 1; g.adv.nodes = [{ ...ordinaryNode }];
  for (let i = 0; i < 5; i++) { g.adv.node = 3; g.run('tick()'); g.fire(); }
  g.catchMon(1); g.run('checkCatch(); tick()'); g.fire();
  assert.equal(g.calls.length, 5);
  g.run('tick()'); assert.match(g.frames.at(-1), /正在抓529 ·/);
});
test('mixed queue: seeing the priority target resets only its consecutive misses', () => {
  const g = roamQueue([641, 1]); g.adv.chapter = 1; g.adv.nodes = [{ ...ordinaryNode }];
  for (let i = 0; i < 5; i++) { g.adv.node = 3; g.run('tick()'); g.fire(); }
  g.adv.nodes = [{ ...roamNode }]; g.adv.node = 3; g.run('tick()'); g.fire();
  g.adv.nodes = [{ ...ordinaryNode }]; g.adv.node = 3; g.run('tick()'); g.fire();
  assert.equal(g.calls.length, 7); assert.equal(g.run('queuePlan().pick.id'), 641);
});
test('queue: a newly selected target does not inherit the previous target misses', () => {
  const g = roamQueue([641, 642, 1]); g.adv.chapter = 1; g.adv.nodes = [{ ...ordinaryNode }];
  g.state.roam.at[642] = { ch: 1, until: Date.now() + 600000 };
  for (let i = 0; i < 5; i++) { g.adv.node = 3; g.run('tick()'); g.fire(); }
  delete g.state.roam.at[641];
  g.adv.node = 3; g.run('tick()'); g.fire();
  assert.equal(g.calls.length, 6); assert.equal(g.run('queuePlan().pick.id'), 642);
});
test('queue: misses in the previous chapter do not skip a roamer new location', () => {
  const g = roamQueue([641, 1]); g.adv.chapter = 1; g.adv.nodes = [{ ...ordinaryNode }];
  for (let i = 0; i < 5; i++) { g.adv.node = 3; g.run('tick()'); g.fire(); }
  g.state.roam.at[641] = { ch: 0, until: Date.now() + 600000 };
  g.adv.chapter = 0; g.adv.nodes = [{ ...ordinaryNode }]; g.adv.node = 3; g.run('tick()'); g.fire();
  assert.deepEqual(g.calls.at(-1), ['restart', 0]); assert.equal(g.run('queuePlan().pick.id'), 641);
});
test('queue: incidental ordinary targets do not shorten the phenomenon-only guard', () => {
  const g = roamQueue([529, 1]); g.adv.nodes = [{ ...ordinaryNode }];
  g.ns.STORY.CHAPTERS[1].steps = [];
  for (let i = 0; i < 100; i++) { g.run('tick()'); g.adv.node = 3; g.run('tick()'); g.fire(); }
  assert.equal(g.calls.length, 100);
  g.run('tick()'); g.adv.node = 3; g.run('tick()'); g.fire();
  assert.equal(g.calls.length, 100);
  g.run('tick()'); assert.match(g.frames.at(-1), /正在抓1 ·/);
  g.fire(); assert.deepEqual(g.calls.at(-1), ['restart', 0]);
});

// Regions: kanto holds chapters 0 and 1, johto chapter 2 (the newest); hoenn is not open
function regionGame(queue, stored = {}) {
  const g = game({ queueMode: true, stored: { 'cc-queue': JSON.stringify(queue), ...stored } });
  Object.assign(g.ns.STORY, {
    regionOf: ch => ({ key: ch === 2 ? 'johto' : 'kanto' }),
    REGIONS: [{ key: 'kanto' }, { key: 'johto' }, { key: 'hoenn' }],
    regionUnlocked: reg => reg !== 'hoenn',
  });
  g.adv.chapter = 2;
  return g;
}
test('queue: travels to another region in queue order, skipping one not open, then back to the newest chapter', () => {
  const g = regionGame([{ id: 999, reg: 'hoenn' }, { id: 1, reg: 'kanto' }]);
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 0]]);
  g.catchMon(1, 'kanto'); g.run('checkCatch(); lastSwitch = 0; tick()');
  assert.match(g.frames.at(-1), /推最新章节中/);
  g.fire(); assert.deepEqual(g.calls, [['go', 0], ['go', 2]]);
});
test("queue: with the computer's clock put back since it last changed chapters, it goes on changing them", () => {
  const g = regionGame([{ id: 1, reg: 'kanto' }]), putBack = () => g.run('lastSwitch = Date.now() + 3600e3');
  putBack(); g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 0]]);
  // On to the newest chapter with the queue empty, too
  g.catchMon(1, 'kanto'); g.run('checkCatch()'); putBack(); g.run('tick()');
  g.fire(); assert.deepEqual(g.calls, [['go', 0], ['go', 2]]);
});
test('queue: returning to the newest chapter never bypasses departure into an unopened region', () => {
  for (const screen of ['adventure', 'shop']) {
    const g = regionGame([]); g.adv.chapter = 0; g.adv.unlocked = 3; g.ns.App.current = screen;
    g.ns.STORY.CHAPTERS.push({ steps: [] });
    g.ns.STORY.regionOf = ch => ({ key: ch === 3 ? 'hoenn' : ch === 2 ? 'johto' : 'kanto' });
    g.run('tick()'); g.fire();
    assert.deepEqual(g.calls, [[screen === 'adventure' ? 'go' : 'set', 2]]);
    g.run('lastSwitch = 0; tick()'); assert.equal(g.timers.size, 0);
  }
});
test('queue: the return destination is rechecked if region access changes during the delay', () => {
  const g = regionGame([]); g.adv.chapter = 0;
  g.run('tick()'); g.ns.STORY.regionUnlocked = reg => reg === 'kanto'; g.fire();
  assert.deepEqual(g.calls, []);
});
test('queue: an unopened next region does not remove the current frontier run protection', () => {
  const g = regionGame([{ id: 1, reg: 'kanto' }]); g.adv.unlocked = 3; g.adv.node = 1;
  g.ns.STORY.CHAPTERS.push({ steps: [] });
  g.ns.STORY.regionOf = ch => ({ key: ch === 3 ? 'hoenn' : ch === 2 ? 'johto' : 'kanto' });
  g.run('tick()'); assert.equal(g.timers.size, 0);
  g.adv.nodes = [...g.adv.nodes]; g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 0]]);
});
test('queue: a Pokémon found only in another open region is queued for that region', () => {
  const g = regionGame([]); g.adv.chapter = 0;
  assert.equal(g.run('queueReg(333)'), 'johto');
  assert.equal(g.run('queueReg(1)'), 'kanto');
  assert.equal(g.run('queueReg(4242)'), 'kanto');
});
test('queue: a Pokémon met in several open regions is hunted where it comes most often; while a new region is apart, only on its side when held on the other', () => {
  // 7 comes at 0.05 in johto's chapter 2, the current one, and at 0.5 in kanto's chapter 0
  const setup = () => {
    const g = regionGame([{ id: 7, reg: 'johto' }]);
    g.ns.Adventure.zonePool = (node) => Object.entries(node.rates || {}).map(([id, pct]) => ({ id: +id, on: true, pct }));
    g.ns.STORY.CHAPTERS[0].steps = [{ kind: 'route', name: 'A', bg: 'grass', wild: 2, rates: { 7: 0.5 } }];
    g.ns.STORY.CHAPTERS[1].steps = [];
    g.ns.STORY.CHAPTERS[2].steps = [{ kind: 'route', name: 'C', bg: 'grass', wild: 2, rates: { 7: 0.05 } }];
    return g;
  };
  // Until johto's league joins the PCs, what each side holds counts apart
  const apart = (g) => {
    const G = g.ns.Game;
    g.state.link = { to: 'johto' };
    G.groupOf = (reg) => (reg === 'johto' ? 'to' : 'from');
    G.collection = (reg) => g.state.mons.filter((m) => G.groupOf(m.reg) === G.groupOf(reg));
  };
  let g = setup();
  g.ns.Game.groupOf = () => 'all';
  assert.equal(g.run('queueReg(7)'), 'johto');
  assert.equal(g.run('queuePlan().pick.ch'), 0);
  assert.equal(g.run('dexSource(7, false).spot.ch'), 0);
  // Held on neither side, one from either will do: still hunted where it comes most often, and a catch there ends it
  apart(g);
  assert.equal(g.run('queuePlan().pick.ch'), 0);
  assert.equal(g.run('dexSource(7, false).spot.ch'), 0);
  g.catchMon(7, 'kanto'); g.run('sideHeld.at = 0');
  assert.equal(g.run('pendingQueue().length'), 0);
  // What a side holds, once read, is read again too when the computer's clock has been put back since
  assert.equal(g.run('ownedIn(7, "kanto")'), true);
  g.state.mons.at(-1).reg = 'johto'; g.run('sideHeld.at = Date.now() + 3600e3');
  assert.deepEqual([g.run('ownedIn(7, "kanto")'), g.run('ownedIn(7, "johto")')], [false, true]);
  // Held only on the other side, it is hunted for this one: what kanto gives waits there
  g = setup(); apart(g); g.catchMon(7, 'kanto');
  assert.equal(g.run('queuePlan().pick.ch'), 2);
});
test('queue roamer: hunted in its own region from another one', () => {
  const g = regionGame([{ id: 243, reg: 'johto' }]); g.adv.chapter = 0; g.adv.badges.push('Maître Johto');
  g.state.roam.at[243] = { ch: 2, until: Date.now() + 600000 };
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
});
test('queue: the newest chapter finishes the run in progress, then the next run leaves at any step', () => {
  const g = game({ queueMode: true }); g.adv.chapter = 2; g.adv.node = 1;
  g.run('tick()'); assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /这一轮打完再去抓529/);
  g.adv.nodes = [{ type: 'wild', name: 'White Forest', bg: 'forest' }]; g.adv.node = 0;
  g.run('tick()'); g.adv.node = 1; g.fire(); assert.deepEqual(g.calls, [['go', 0]]);
});
test('queue: resumed after a pause in the middle of another run of the newest chapter, it plays that one out too', () => {
  const g = withModes(game({ queueMode: true })); g.adv.chapter = 2; g.adv.node = 1;
  g.run('tick()'); assert.match(g.frames.at(-1), /这一轮打完再去抓529/);
  g.run('pauseAll()');
  g.adv.nodes = [{ type: 'wild', name: 'White Forest', bg: 'forest' }, { type: 'wild', name: 'White Forest', bg: 'forest' }];
  g.run('resumeAll(); tick()');
  assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /这一轮打完再去抓529/);
});
test('queue: a League that is the newest chapter is one run through its rooms: once a step of it is won, it is played to its end before the queue leaves', () => {
  const make = () => {
    const g = game({ queueMode: true }), ST = g.ns.STORY, room = { league: true, steps: [{ kind: 'heal', name: 'Center' }, { kind: 'gym', name: 'Room' }] };
    ST.CHAPTERS.push(room, room);
    ST.leagueOf = (ch) => (ST.CHAPTERS[ch]?.league ? [3, 4] : null);
    return { g, enter: (chapter, node) => Object.assign(g.adv, { chapter, node, unlocked: Math.max(g.adv.unlocked, chapter), nodes: [{ type: 'heal', name: 'Center' }, { type: 'gym', name: 'Room' }] }) };
  };
  const { g, enter } = make();
  // At its first room's first step nothing is under way: the queue leaves
  enter(3, 0); g.run('tick()'); assert.equal(g.timers.size, 1);
  g.run('cancelQueued()');
  // A step on it stays, and in the next room too, at its first step
  enter(3, 1); g.run('tick()');
  assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /这一轮打完再去抓529/);
  enter(4, 0); g.run('tick()');
  assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /这一轮打完再去抓529/);
  // Beaten, it is back at the first room, no longer the newest chapter: the queue leaves
  enter(3, 0); g.run('tick()'); g.fire();
  assert.deepEqual(g.calls, [['go', 0]]);
  // Beaten in the first room itself, still the newest chapter, the game builds it anew: another run, left at once
  // however far it has got
  const h = make();
  h.enter(3, 1); h.g.run('tick()'); assert.equal(h.g.timers.size, 0);
  h.enter(3, 1); h.g.run('tick()'); h.g.fire();
  assert.deepEqual(h.g.calls, [['go', 0]]);
  // The run of the chapter before it is over as the League begins
  const e = make();
  e.enter(2, 1); e.g.run('tick()'); assert.equal(e.g.timers.size, 0);
  e.enter(3, 1); e.g.run('tick()'); e.g.fire();
  assert.deepEqual(e.g.calls, [['go', 0]]);
});
test('queue: with nothing catchable for now, a chapter you set the game\'s loop on is kept; without it the newest chapter is pushed', () => {
  const g = game({ queueMode: true, stored: { 'cc-queue': JSON.stringify([{ id: 25, reg: 'unova' }]) } });
  // Its only route, in chapter 1, comes by night; by day you are in chapter 1 with that chapter looped
  g.ns.STORY.CHAPTERS[1].steps.push({ kind: 'route', name: 'Night', bg: 'cave', night: true, wild: 1, species: [25] });
  g.adv.chapter = 1; g.adv.loops = [1];
  g.run('tick()');
  assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /这一章开着循环，留在这里/);
  // A move to the newest chapter on its way is dropped when the loop is set before it leaves
  g.adv.loops = []; g.run('tick()'); assert.match(g.frames.at(-1), /推最新章节中/);
  g.adv.loops = [1]; g.fire(); assert.deepEqual(g.calls, []);
  // Only another chapter looped: the newest chapter is pushed
  g.adv.loops = [2]; g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
});

// Chapter choice: zonePool gives each step's shares through `rates`
const rateGame = (queue) => {
  const g = game({ queueMode: true, stored: { 'cc-queue': JSON.stringify(queue.map(id => ({ id, reg: 'unova' }))) } });
  g.ns.Adventure.zonePool = node => Object.entries(node.rates || {}).map(([id, pct]) => ({ id: +id, on: true, pct }));
  return g;
};
test('queue: of several chapters, goes where the target comes most often per battle played', () => {
  const g = rateGame([25]);
  g.ns.STORY.CHAPTERS[0].steps = [{ kind: 'route', name: 'Long', bg: 'grass', wild: 4, trainers: 2, rates: { 10: 1 } }, { kind: 'route', name: 'Late', bg: 'grass', wild: 1, rates: { 25: 0.2 } }];
  g.ns.STORY.CHAPTERS[1].steps = [{ kind: 'route', name: 'Early', bg: 'grass', wild: 1, rates: { 25: 0.2 } }];
  assert.equal(g.run('queuePlan().pick.ch'), 1);
});
test('queue: a chapter that also gives later entries wins only while the first keeps half its best rate', () => {
  const g = rateGame([25, 26]);
  g.ns.STORY.CHAPTERS[0].steps = [{ kind: 'route', name: 'A', bg: 'grass', wild: 2, rates: { 25: 0.2 } }];
  g.ns.STORY.CHAPTERS[1].steps = [{ kind: 'route', name: 'B', bg: 'grass', wild: 2, rates: { 25: 0.15, 26: 0.5 } }];
  assert.equal(g.run('queuePlan().pick.ch'), 1);
  g.ns.STORY.CHAPTERS[1].steps[0].rates = { 25: 0.05, 26: 0.9 }; g.run('spotCache.stamp = ""');
  assert.equal(g.run('queuePlan().pick.ch'), 0);
});
test('queue sorting: groups destinations, keeps ties stable and preserves waiting and closed-region entries', () => {
  const entries = [
    { id: 20, reg: 'kanto' }, { id: 30, reg: 'johto' }, { id: 10, reg: 'kanto' },
    { id: 31, reg: 'johto' }, { id: 11, reg: 'kanto' }, { id: 99, reg: 'hoenn' },
    { id: 12, reg: 'kanto' }, { id: 40, reg: 'johto' }, { id: 21, reg: 'kanto' },
  ];
  const g = regionGame(entries);
  g.ns.STORY.CHAPTERS.forEach((c, ch) => { c.steps = [{ kind: 'route', name: `Area ${ch}`, wild: 2,
    rates: ch === 0 ? { 10: 0.3, 11: 0.3, 12: 0 } : ch === 1 ? { 20: 0.5, 21: 0.5 } : { 30: 0.5, 31: 0.5 } }]; });
  g.ns.Adventure.zonePool = node => Object.entries(node.rates || {}).map(([id, pct]) => ({ id: +id, pct, on: pct > 0, when: pct ? [] : ['rain'] }));
  g.catchMon(40, 'johto');
  g.run('sortQueue()');
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')), [30, 31, 10, 11, 12, 20, 21, 99, 40].map(id => entries.find(e => e.id === id)));
  assert.equal(g.run('queuePlan().pick.id'), 30);
  const saved = g.values.get('cc-queue'); g.run('sortQueue()'); assert.equal(g.values.get('cc-queue'), saved);
});
test('queue and shiny targets: dragging before or after another entry keeps the new order; one gone meanwhile, or dropped where it stands, changes nothing', () => {
  const entries = (ids) => ids.map((id) => ({ id, reg: 'unova' }));
  const g = game({ stored: { 'cc-queue': JSON.stringify(entries([1, 2, 3, 4])), 'cc-shinyPicks': '[1,2,3,4]' } });
  g.run(source.slice(source.indexOf('  let dragging = null;'), source.indexOf('  function wireDrag()')));
  for (const [i, over, before, order] of [
    [0, 2, true, [2, 1, 3, 4]], [1, 3, false, [2, 3, 4, 1]],
    [3, 1, false, [2, 3, 1, 4]], [2, 0, true, [1, 2, 3, 4]],
  ]) {
    assert.equal(g.run(`moveSorted('qi', queue[${i}], queue[${over}], ${before})`), true);
    assert.deepEqual(Array.from(g.run('queue'), (e) => e.id), order);
    assert.deepEqual(JSON.parse(g.values.get('cc-queue')), entries(order));
    assert.equal(g.run(`moveSorted('si', [...shinyPicks][${i}], [...shinyPicks][${over}], ${before})`), true);
    assert.deepEqual(Array.from(g.run('shinyPicks')), order);
    assert.deepEqual(JSON.parse(g.values.get('cc-shinyPicks')), order);
  }
  for (const [moved, over, before] of [[2, 1, false], [2, 3, true], [2, 2, true], [9, 1, true], [1, 9, true]]) assert.equal(g.run(`moveSorted('si', ${moved}, ${over}, ${before})`), false);
  assert.deepEqual(Array.from(g.run('shinyPicks')), [1, 2, 3, 4]);
});
test('queue undo: an entry removed goes back after the nearest one it followed that is still there, else to the top, and not when it is queued again', () => {
  const g = game(), order = () => Array.from(g.run('queue.map((e) => e.id)'));
  g.run('queue = [1, 2, 3, 4].map((id) => ({ id, reg: "unova" })); undo = removeQueued(2)');
  assert.deepEqual(order(), [1, 2, 4]);
  g.run('queue = [{ id: 9, reg: "unova" }, ...queue.filter((e) => e.id !== 2)]; undo()');
  assert.deepEqual(order(), [9, 1, 3, 4]);
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')).map((e) => e.id), [9, 1, 3, 4]);
  g.run('undo = removeQueued(0); undo()');
  assert.deepEqual(order(), [9, 1, 3, 4]);
  // Queued again meanwhile it stays where it is; a ✦ step and the species itself are two entries
  g.run('undo = removeQueued(1); queue.push({ id: 1, reg: "unova" }); undo()');
  assert.deepEqual(order(), [9, 3, 4, 1]);
  g.run('undo = removeQueued(3); queue.push({ id: 1, reg: "unova", cx: true }); undo()');
  assert.deepEqual(order(), [9, 3, 4, 1, 1]);
});
test('queue undo: a sort taken back restores the former order with the marks set since, without what was removed and with what was added after the entry it follows', () => {
  const g = regionGame([{ id: 20, reg: 'kanto' }, { id: 30, reg: 'johto' }, { id: 10, reg: 'kanto' }, { id: 31, reg: 'johto' }]);
  g.ns.STORY.CHAPTERS.forEach((c, ch) => { c.steps = [{ kind: 'route', name: `Area ${ch}`, wild: 2, rates: [{ 10: 0.3 }, { 20: 0.5 }, { 30: 0.5, 31: 0.5 }][ch] || {} }]; });
  g.ns.Adventure.zonePool = (node) => Object.entries(node.rates || {}).map(([id, pct]) => ({ id: +id, pct, on: true, when: [] }));
  const order = () => Array.from(g.run('queue.map((e) => e.id)'));
  g.run('undo = sortQueue()');
  assert.deepEqual(order(), [30, 31, 10, 20]);
  g.run('queue[1].got = true; queue = queue.filter((e) => e.id !== 10); queue.splice(1, 0, { id: 50, reg: "johto" }); queue.unshift({ id: 51, reg: "johto" }); undo()');
  assert.deepEqual(order(), [51, 20, 30, 50, 31]);
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')).at(-1), { id: 31, reg: 'johto', got: true });
});
test('queue sorting: shares a worthwhile chapter without grouping a target into a much worse source', () => {
  const g = rateGame([25, 27, 26, 28]); g.adv.chapter = 2;
  g.ns.STORY.CHAPTERS[0].steps = [{ kind: 'route', name: 'A', wild: 2, rates: { 25: 0.2, 27: 0.5 } }];
  g.ns.STORY.CHAPTERS[1].steps = [{ kind: 'route', name: 'B', wild: 2, rates: { 25: 0.15, 26: 0.5, 28: 0.3 } }];
  g.ns.STORY.CHAPTERS[2].steps = [];
  g.run('sortQueue()');
  assert.deepEqual(Array.from(g.run('queue.map(e => e.id)')), [27, 25, 26, 28]);
  g.ns.STORY.CHAPTERS[1].steps[0].rates[25] = 0.01;
  g.run('queue = [25, 27, 26, 28].map(id => ({id, reg:"unova"})); spotCache.stamp = ""; sortQueue()');
  assert.deepEqual(Array.from(g.run('queue.map(e => e.id)')), [25, 27, 26, 28]);
});
test('queue sorting: current-chapter roamer stays with local targets and cancels stale travel without enabling automation', () => {
  const g = rateGame([25, 26, 641]);
  g.ns.STORY.CHAPTERS[0].steps = [{ kind: 'route', name: 'A', wild: 2, rates: { 25: 0.4 } }];
  g.ns.STORY.CHAPTERS[1].steps = [{ kind: 'route', name: 'B', wild: 2, rates: { 26: 0.4 } }];
  g.ns.STORY.CHAPTERS[2].steps = [];
  g.adv.chapter = 1; g.run('tick()'); assert.equal(g.timers.size, 1);
  g.run('qauto = false; sortQueue()');
  assert.equal(g.timers.size, 0); assert.equal(g.run('qauto'), false);
  assert.deepEqual(Array.from(g.run('queue.map(e => e.id)')), [26, 641, 25]);
  g.run('qauto = true; tick()'); assert.equal(g.run('queuePlan().pick.id'), 26);
  assert.deepEqual(g.calls, []);
});
test('queue: adding keeps your order, each new entry where sorting would put it; Sort sorts the whole queue by place', () => {
  // You are in chapter 2: 25 and 27 come in chapter 0, 26 and 28 in chapter 1, 29 in chapter 2. The queue as dragged.
  const g = rateGame([28, 25, 26]); g.adv.chapter = 2;
  g.ns.STORY.CHAPTERS[0].steps = [{ kind: 'route', name: 'A', wild: 2, rates: { 25: 0.4, 27: 0.4 } }];
  g.ns.STORY.CHAPTERS[1].steps = [{ kind: 'route', name: 'B', wild: 2, rates: { 26: 0.4, 28: 0.4 } }];
  g.ns.STORY.CHAPTERS[2].steps = [{ kind: 'route', name: 'C', wild: 2, rates: { 29: 0.4 } }];
  const ids = () => Array.from(g.run('queue.map(e => e.id)'));
  // 27 goes after 25, which sorting puts just before it; the rest stay as dragged
  assert.equal(g.run('enqueue([27])'), 1);
  assert.deepEqual(ids(), [28, 25, 27, 26]);
  // 29, caught where you are, sorts first: it goes before 25, the first entry sorting puts after it, not over 28
  assert.equal(g.run('enqueue([29])'), 1);
  assert.deepEqual(ids(), [28, 29, 25, 27, 26]);
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')).map((e) => e.id), [28, 29, 25, 27, 26]);
  // Sort: your chapter first, then by chapter
  g.run('sortQueue()');
  assert.deepEqual(ids(), [29, 25, 27, 28, 26]);
});

test('Pokédex: an evolved-away base form is hunted despite its historic capture record; once the queue holds it, it stays done though it evolves away', () => {
  const g = rateGame([25]);
  g.ns.STORY.CHAPTERS[0].steps = [{ kind: 'route', name: 'Cave', wild: 2, rates: { 25: 1 } }];
  g.state.dex[25] = { regs: { unova: true } }; g.catchMon(26);
  g.run('checkCatch(); tick()'); assert.equal(g.run('queuePlan().pick.id'), 25);
  assert.equal(g.timers.size, 1);
  g.catchMon(25); g.run('checkCatch()');
  assert.equal(g.timers.size, 0); assert.equal(g.run('pendingQueue().length'), 0);
  // Levelled up into Raichu: the queue goes for no other Pikachu, after a reload too
  g.state.mons.find((m) => m.id === 25).id = 26;
  g.run('checkCatch()');
  assert.equal(g.run('pendingQueue().length'), 0); assert.equal(g.run('queuePlan().pick'), null);
  assert.equal(JSON.parse(g.values.get('cc-queue'))[0].got, true);
});
test('queue: an entry done while queued and evolved away since shows as not queued, and adding it again hunts it afresh; one held already is not added', () => {
  const g = rateGame([25]);
  g.ns.STORY.CHAPTERS[0].steps = [{ kind: 'route', name: 'Cave', wild: 2, rates: { 25: 1 } }];
  g.catchMon(25); g.run('checkCatch()');
  g.state.mons.find((m) => m.id === 25).id = 26;
  g.run('checkCatch()');
  assert.equal(g.run('pendingQueue().length'), 0);
  assert.equal(g.run('inQueue(25)'), false);
  assert.equal(g.run('enqueue([25])'), 1);
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')), [{ id: 25, reg: 'unova' }]);
  assert.equal(g.run('queuePlan().pick.id'), 25);
  const h = rateGame([]);
  h.ns.STORY.CHAPTERS[0].steps = [{ kind: 'route', name: 'Cave', wild: 2, rates: { 25: 1 } }];
  h.catchMon(25);
  assert.equal(h.run('enqueue([25])'), 0);
  assert.equal(h.run('queue.length'), 0);
});
test('Pokédex: current ownership in another region satisfies the queue without recapturing', () => {
  const g = regionGame([{ id: 1, reg: 'kanto' }]);
  g.catchMon(1, 'johto');
  assert.equal(g.run('pendingQueue().length'), 0);
  assert.equal(g.run('regCaught(1, "kanto")'), false);
});
function dexGame() {
  const g = regionGame([]); g.adv.chapter = 0;
  g.ns.STORY.REGIONS[0].dex = [1, 151]; g.ns.STORY.REGIONS[1].dex = [152, 386]; g.ns.STORY.REGIONS[2].dex = [387, 649];
  g.ns.Game.DEX = { 1: {}, 2: {}, 3: {}, 7: {}, 243: {}, 333: {}, 387: {} };
  g.run('NS = { ...NS, POKEDEX: Object.keys(NS.Game.DEX).map(id => ({ id: +id })) }');
  g.state.dex[1] = { regs: { kanto: true } }; g.catchMon(2, 'kanto');
  g.ns.Adventure.zonePool = node => node.name === 'Cave' ? [{ id: 1, on: true, pct: 0.5 }, { id: 7, on: false, pct: 0, when: ['rain'] }] : [{ id: 333, on: true, pct: 1 }];
  return g;
}
test('Pokédex: scope and status filters include lost forms but exclude owned and unopened regions from the missing view', () => {
  const g = dexGame(); g.run('dexScope = "current"; dexFilter = "missing"');
  assert.deepEqual(Array.from(g.run('dexEntries().map(r => r.id)')), [1, 3, 7]);
  assert.deepEqual(Array.from(g.run('dexFilter="lost"; dexEntries().map(r => r.id)')), [1]);
  assert.deepEqual(Array.from(g.run('dexFilter="never"; dexEntries().map(r => r.id)')), [3, 7]);
  assert.deepEqual(Array.from(g.run('dexFilter="owned"; dexEntries().map(r => r.id)')), [2]);
  assert.deepEqual(Array.from(g.run('dexScope="open"; dexFilter="missing"; dexEntries().map(r => r.id)')), [1, 3, 7, 243, 333]);
  assert.deepEqual(Array.from(g.run('dexScope="johto"; dexEntries().map(r => r.id)')), [243, 333]);
});
test('Pokédex: the default view is the complete national Pokédex, owned entries included but never queued', () => {
  const g = dexGame();
  assert.deepEqual(Array.from(g.run('[dexScope, dexFilter, dexQuery, dexForms]')), ['national', 'all', '', false]);
  assert.deepEqual(Array.from(g.run('dexEntries().map(r => r.id)')), [1, 2, 3, 7, 243, 333, 387]);
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(dexEntries().filter(r => [1, 2, 3].includes(r.id)).map(r => [r.id, r.owned, r.status, r.mon.id, r.add]))')),
    [[1, false, 'lost', 1, 1], [2, true, 'owned', 2, null], [3, false, '', 3, null]]);
  assert.deepEqual(Array.from(g.run('dexFilter = "owned"; dexEntries().map(r => r.id)')), [2]);
  assert.deepEqual(Array.from(g.run('dexFilter = "missing"; dexEntries().map(r => r.id)')), [1, 3, 7, 243, 333, 387]);
  assert.deepEqual(Array.from(g.run('dexFilter = "lost"; dexEntries().map(r => r.id)')), [1]);
  assert.deepEqual(Array.from(g.run('dexFilter = "never"; dexEntries().map(r => r.id)')), [3, 7, 243, 333, 387]);
  // A caught source species is listed as owned, and bulk addition from the full view leaves it out
  g.catchMon(1, 'kanto'); g.run('dexFilter = "all"');
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(dexEntries().filter(r => r.id === 1).map(r => [r.owned, r.add]))')), [[true, null]]);
  assert.equal(g.run('enqueue(dexEntries().filter(r => r.add != null && !r.queued).map(r => r.add))'), 2);
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')), [{ id: 7, reg: 'kanto' }, { id: 333, reg: 'johto' }]);
});
test("Pokédex: an add button is checked again for its row alone: the row's source queued, not an owned or sourceless row, nor another id", () => {
  const g = dexGame();
  assert.deepEqual([1, 2, 3].map((id) => g.run(`dexAddOk(${id}, ${id})`)), [true, false, false]);
  assert.equal(g.run('dexAddOk(7, 333)'), false); assert.equal(g.run('dexAddOk(NaN, 1)'), false);
});
test('Pokédex: an unopened region can be browsed but its sources are never queued', () => {
  const g = dexGame(); g.adv.unlocked = 3;
  g.ns.STORY.CHAPTERS.push({ steps: [{ kind: 'route', name: 'Hoenn', wild: 2, species: [387] }] });
  g.ns.STORY.regionOf = ch => ({ key: ch === 3 ? 'hoenn' : ch === 2 ? 'johto' : 'kanto' });
  const zonePool = g.ns.Adventure.zonePool;
  g.ns.Adventure.zonePool = (node, ...rest) => node.name === 'Hoenn' ? [{ id: 387, on: true, pct: 1 }] : zonePool(node, ...rest);
  g.run('dexScope = "hoenn"; dexFilter = "missing"');
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(dexEntries().map(r => [r.id, r.huntable, r.add]))')), [[387, false, null]]);
  assert.equal(g.run('enqueue(dexEntries().filter(r => r.add != null && !r.queued).map(r => r.add))'), 0);
  g.run('dexScope = "national"');
  assert.equal(g.run('dexEntries().find(r => r.id === 387).add'), null);
  assert.equal(g.run('enqueue(dexEntries().filter(r => r.add != null && !r.queued).map(r => r.add))'), 3);
  assert.deepEqual(Array.from(g.run('queue.map(e => e.id)')), [1, 7, 333]);
  assert.equal(g.run('queue.some(e => e.reg === "hoenn")'), false);
});
test('Pokédex: a numeric search finds that exact number; other text searches names and keys within the status filter', () => {
  const g = dexGame();
  g.run(`NS = { ...NS, POKEDEX: NS.POKEDEX.map(m => ({ ...m, ...{ 1: { name: 'Bulbasaur', key: 'bulbasaur' },
    2: { name: 'Ivysaur', key: 'ivysaur' }, 7: { name: 'Squirtle', key: 'squirtle' }, 243: { name: 'Raikou', key: 'raikou' } }[m.id] })) }`);
  const ids = query => Array.from(g.run(`dexQuery = ${JSON.stringify(query)}; dexEntries().map(r => r.id)`));
  assert.deepEqual(ids('3'), [3]);
  assert.deepEqual(ids('#333'), [333]);
  assert.deepEqual(ids('38'), []);
  assert.deepEqual(ids('Raik'), [243]);
  assert.deepEqual(ids('squirt'), [7]);
  assert.deepEqual(ids('saur'), [1, 2]);
  g.run('dexFilter = "owned"'); assert.deepEqual(ids('saur'), [2]);
  g.run('dexFilter = "missing"'); assert.deepEqual(ids('saur'), [1]);
  g.run('dexFilter = "all"'); assert.equal(ids('').length, 7);
});
test('Pokédex: the forms switch widens the list; a form follows its base species into a region', () => {
  const g = dexGame();
  g.ns.Game.DEX[10001] = {}; g.ns.Game.DEX[10002] = {};
  g.ns.FORMS.baseOf = id => ({ 10001: 3, 10002: 387 })[id] ?? id;
  g.run('NS = { ...NS, POKEDEX: Object.keys(NS.Game.DEX).map(id => ({ id: +id })) }');
  const ids = () => Array.from(g.run('dexEntries().map(r => r.id)')).sort((a, b) => a - b);
  assert.deepEqual(ids(), [1, 2, 3, 7, 243, 333, 387]);
  g.run('dexFilter = "missing"'); assert.deepEqual(ids(), [1, 3, 7, 243, 333, 387]);
  g.run('dexForms = true'); assert.deepEqual(ids(), [1, 3, 7, 243, 333, 387, 10001, 10002]);
  g.run('dexScope = "current"'); assert.deepEqual(ids(), [1, 3, 7, 10001]);
  g.run('dexForms = false'); assert.deepEqual(ids(), [1, 3, 7]);
  g.run('dexScope = "hoenn"; dexForms = true'); assert.deepEqual(ids(), [387, 10002]);
  g.run('dexFilter = "all"; dexScope = "national"');
});
test('Pokédex: a Mega is listed after its region, never hunted, with its stone and Mega Raid as sources; a nocatch boss is not a later catch', () => {
  const g = dexGame();
  g.ns.Game.DEX[70031] = {}; g.ns.Game.DEX[38701] = {};
  Object.assign(g.ns.FORMS, { baseOf: id => ({ 70031: 3, 38701: 387 })[id] ?? id, regionOf: id => (id === 70031 ? 'kanto' : undefined), isMega: id => id === 70031 });
  g.run(`NS = { ...NS, POKEDEX: Object.keys(NS.Game.DEX).map(id => ({ id: +id })), MEGA_GEMS: [{ key: 'venusaurite', mega: 70031 }],
    MegaChapters: { RAIDS: [{ key: 'venusaurite', mega: 70031, reg: 'kanto', at: ['Cave'], when: 'rain' }], chapterOf: () => 0 } }`);
  g.run('dexForms = true');
  assert.deepEqual(Array.from(g.run('dexEntries().map(r => r.id)')), [1, 2, 3, 7, 243, 333, 387, 38701, 70031]);
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(dexEntries().filter(r => r.id === 70031).map(r => [r.huntable, r.add, r.plan]))')), [[false, null, null]]);
  assert.equal(g.run('noHunt(70031)'), true);
  assert.deepEqual(Array.from(g.run('howOf(70031).map(h => h.k)')), ['mega', 'megaRaid']);
  assert.match(g.run('dexMethodText(howOf(70031).find(h => h.k === "megaRaid"))'), /venusaurite/);
  g.ns.STORY.CHAPTERS.push({ steps: [{ kind: 'static', name: 'Boss', id: 500, nocatch: true }, { kind: 'static', name: 'Lake', id: 501 }] });
  assert.deepEqual(Array.from(g.run('laterCache.stamp = ""; [laterIndex().has(500), laterIndex().has(501)]')), [false, true]);
});
test('Pokédex: since v0.6.21 a Mega sits right after its species once Mega Evolution is open and Kalos unlocked, as in the game; a registered Mega never counts for its species, since v0.6.231 another form does', () => {
  const g = dexTab(dexGame());
  g.ns.Game.DEX[70031] = {}; g.ns.Game.DEX[38701] = {};
  Object.assign(g.ns.FORMS, { baseOf: (id) => ({ 70031: 3, 38701: 387 })[id] ?? id, regionOf: (id) => (id === 70031 ? 'kalos' : undefined), isMega: (id) => id === 70031 });
  let kalos = false;
  g.ns.STORY.REGIONS.push({ key: 'kalos', dex: [650, 721] });
  Object.assign(g.ns.STORY, { firstChapterOf: (key) => (key === 'kalos' ? 40 : 0), regionUnlocked: (reg) => reg !== 'hoenn' && (reg !== 'kalos' || kalos) });
  g.run(`NS = { ...NS, POKEDEX: Object.keys(NS.Game.DEX).map(id => ({ id: +id })), MEGA_GEMS: [{ key: 'venusaurite', mega: 70031 }], Mega: { open: () => false } }`);
  g.state.dex[70031] = { regs: { kanto: true } };
  const ids = () => Array.from(g.run('dexList().map(r => r.id)'));
  const sum = () => Array.from(g.run('dexHTML()').match(/<b class="cc-count">(\d+)<small>\/(\d+)<\/small><\/b>/).slice(1));
  g.run('dexForms = true');
  assert.deepEqual(ids(), [1, 2, 3, 7, 243, 333, 387, 38701, 70031]);
  g.run('NS = { ...NS, Mega: { open: () => true } }');
  assert.deepEqual(ids(), [1, 2, 3, 7, 243, 333, 387, 38701, 70031]);
  kalos = true;
  assert.deepEqual(ids(), [1, 2, 3, 70031, 7, 243, 333, 387, 38701]);
  // Bulbasaur and Ivysaur registered: the registered Mega and the forms listed are left out, as the game counts
  assert.deepEqual(sum(), ['2', '7']);
  g.run('dexForms = false');
  assert.deepEqual(ids(), [1, 2, 3, 7, 243, 333, 387]);
  assert.deepEqual(sum(), ['2', '7']);
  // Since v0.6.231 the game's sidebar counts a species registered only in a form but a Mega: Turtwig's (387) brings it in
  g.state.dex[38701] = { regs: { sinnoh: true } };
  assert.deepEqual(sum(), ['3', '7']);
  g.run('dexForms = true');
  assert.deepEqual(sum(), ['3', '7']);
});
test('Pokédex: since v0.6.21 the Spiky-eared Pichu (PENSION.ONE_ONLY) comes from the Daycare, one of each colour, not as an event-only Pokémon', () => {
  const g = dexGame();
  g.ns.Game.DEX[17201] = {}; g.ns.Game.DEX[490] = {};
  g.ns.CONFIG.PENSION = { SPIKY_PICHU: { egg: 172, form: 17201, parents: [25, 26], rate: 0.01 }, ONE_ONLY: [17201] };
  g.run('NS = { ...NS, POKEDEX: [...NS.POKEDEX, { id: 17201, unique: true }, { id: 490, unique: true }] }');
  assert.deepEqual(Array.from(g.run('howOf(17201).map(h => h.k)')), ['spiky']);
  assert.match(g.run('dexMethodText(howOf(17201)[0])'), /同色只能有一只，再孵出的转为经验/);
  assert.deepEqual(Array.from(g.run('howOf(490).map(h => h.k)')), ['unique']);
});
test('Pokédex: a second egg of a species (v0.6.34: Manaphy) is told once the first was yours, with whom it takes on your team, and as shiny or plain as it comes or came', () => {
  const g = dexGame(), badge = 'Maître Sinnoh';
  g.ns.STORY.CHAPTERS[0].steps.push({ kind: 'route', name: 'Chenal', wild: 0, loot: {
    'egg:490': { p: 1, badge, eggs: 20 }, 'egg:490:shiny': { p: 1, sure: true, badge, after: 490, eggs: 100, team: [490], shiny: true, plain: 'an egg' },
  } });
  const ways = () => Array.from(g.run('howOf(490).map((h) => howText([h]))'));
  assert.equal(ways().length, 1);
  assert.match(ways()[0], /^路线拾获的蛋 · .*孵化 20 个蛋/);
  g.state.dex[490] = { n: 1 }; g.adv.gifts = { 'egg:490': true };
  assert.equal(ways().length, 2);
  assert.match(ways()[0], new RegExp(`^路线拾获的异色蛋 · .*获得${badge}后 · 培育屋孵化 100 个蛋 · 队伍中带着${g.run('rawName(490)')} · `));
  g.ns.Game.lacksPlain = (id) => id === 490;
  assert.match(ways()[0], /^路线拾获的蛋 · .*孵化 100 个蛋/);
  // Given: as it came, whatever you have now
  const given = (as) => { g.adv.gifts['egg:490:shiny'] = as; return ways().find((x) => /孵化 100 个蛋/.test(x)); };
  assert.match(given(true), /^路线拾获的异色蛋/);
  g.ns.Game.lacksPlain = () => false;
  assert.match(given('plain'), /^路线拾获的蛋/);
});
// Shapes copied from the game's own tables (Mega.DROPS/SPOTS/RANK_GEMS/TOWER_GEM/NURSE, MegaChapters.RAIDS, the Kalos
// story's starter-branched stone gift and a calmed boss's reward) and the Coin Pusher's Alakazite with its medal counter.
// Mega's, MegaRaid's and Tower's getters write the save.
function megaDexGame({ starter = 1, kalos = true } = {}) {
  const g = dexGame();
  const megas = { 70031: 3, 70061: 6, 70091: 9, 70651: 65, 70941: 94, 71151: 115, 71501: 150, 72481: 248, 72821: 282, 73761: 376, 74481: 448, 75311: 531 };
  const gems = { 70031: 'venusaurite', 70061: 'charizardite-x', 70091: 'blastoisinite', 70651: 'alakazite', 70941: 'gengarite', 71151: 'kangaskhanite', 72481: 'tyranitarite', 72821: 'gardevoirite', 73761: 'metagrossite', 74481: 'lucarionite', 75311: 'audinite' };
  for (const id of Object.keys(megas)) g.ns.Game.DEX[id] = {};
  Object.assign(g.ns.FORMS, { baseOf: id => megas[id] ?? id, isMega: id => id in megas });
  const touched = [], spy = name => () => { touched.push(name); throw new Error(`${name} writes the save`); };
  Object.assign(g.ns.Game, { regionDone: k => kalos && k === 'kalos' });
  g.adv.gifts = { 'starter-kanto-kalos': starter };
  g.state.mega = { g: { gengarite: [1, 0], metagrossite: [0, 1] }, s: { lucarionite: [0, 1] }, wait: { gengarite: 1 }, au: [37, 4] };
  g.state.tower = { top: 120, best: { week: '2026-11-30', floor: 150 } }; g.state.casino = { push: { mc: 750 } };
  const branches = { 4: { gift: { key: 'gem-kanto-kalos', items: ['charizardite-x', 'charizardite-y'] } }, 7: { gift: { key: 'gem-kanto-kalos', items: ['blastoisinite'] } } };
  g.ns.STORY.CHAPTERS[0].steps.push({ kind: 'gift', name: 'Labo Platane', gift: { key: 'starter-kanto-kalos', choices: [1, 4, 7] } });
  g.ns.STORY.CHAPTERS[1].steps.push(
    { kind: 'gift', name: 'Labo Platane', get gift() { return branches[g.adv.gifts['starter-kanto-kalos']]?.gift || { key: 'gem-kanto-kalos', items: ['venusaurite'] }; }, byStarter: { starter: 'starter-kanto-kalos', ...branches } },
    { kind: 'static', name: 'Route 18', id: 72481, once: 'mega-tyranitar', nocatch: true, reward: { key: 'gem-tyranitar', items: ['tyranitarite'] } });
  g.run('(x) => { NS = { ...NS, ...x }; }')({
    MEGA_GEMS: Object.entries(gems).map(([mega, key]) => ({ key, mega: +mega })), CasinoPushOn: () => kalos,
    Mega: {
      open: () => true, found: spy('Mega.found'), ready: spy('Mega.ready'), used: spy('Mega.used'), state: spy('Mega.state'), check: spy('Mega.check'),
      waitingAt: spy('Mega.waitingAt'), drop: spy('Mega.drop'), spot: spy('Mega.spot'), take: spy('Mega.take'), nurseCount: spy('Mega.nurseCount'),
      DROPS: [{ gem: ['charizardite-x', 'charizardite-y'], tag: 'charizardite', fam: [4, 5, 6], rate: 0.01, when: 'night', at: ['kanto:Route 3', 'kanto:Route 9'] },
        { gem: 'blastoisinite', fam: [7, 8, 9], rate: 0.01, when: 'rain', at: ['hoenn:Route 104'] }],
      SPOTS: [{ gem: 'gengarite', at: 'kanto:Tour Pokémon', team: [94] }],
      RANK_GEMS: { 282: 'gardevoirite' }, TOWER_GEM: { key: 'metagrossite', floor: 165, shiny: 200 }, NURSE: 531, NURSE_EGGS: 100,
    },
    MegaChapters: { RAIDS: [{ key: 'lucarionite', mega: 74481, reg: 'kalos', chapter: 'Badge Végétal', at: ['Tour Maîtrise'], trainer: 'Cornélia', shiny: true, gem: 1 }], chapterOf: () => 1 },
    MegaRaid: { BOSSES: [71501], on: () => true, boss: () => 71501, unlocked: spy('MegaRaid.unlocked'), open: spy('MegaRaid.open') },
    Tower: { top: spy('Tower.top'), best: spy('Tower.best') },
  });
  const of = (id, k) => JSON.parse(g.run(`JSON.stringify(howOf(${id}).filter(h => h.k === "${k}").map(h => ({ ...h, s: undefined, text: howText([h]) })))`));
  return Object.assign(g, { touched, of });
}
test('Pokédex: every Mega Stone source comes from the game tables and the save as it stands, never through a getter that writes it', () => {
  const g = megaDexGame();
  const before = JSON.stringify(g.state);
  const all = g.run('[70031, 70061, 70091, 70651, 70941, 71151, 71501, 72481, 72821, 73761, 74481, 75311].map(id => howText(howOf(id))).join("\\n")');
  assert.deepEqual(g.touched, []); assert.equal(JSON.stringify(g.state), before);
  assert.doesNotMatch(all, /undefined|NaN|null/);
  // The starter's branch of the story gift, the default for a starter without one, a calmed boss's reward
  assert.deepEqual(g.of(70031, 'megaStory').map(h => [h.ch, h.once, h.starter, h.blocked, h.done]), [[1, 'gem-kanto-kalos', [1], false, false]]);
  const zard = g.of(70061, 'megaStory');
  assert.deepEqual(zard.map(h => [h.starter, h.choices, h.blocked]), [[[4], ['charizardite-x', 'charizardite-y'], true]]);
  assert.match(zard[0].text, /2 选 1，仅一次 · 初始选择为4时 · 不符合当前初始选择/);
  assert.deepEqual(g.of(70091, 'megaStory').map(h => [h.starter, h.blocked]), [[[7], true]]);
  assert.deepEqual(g.of(72481, 'megaStory').map(h => [h.once, h.done]), [['gem-tyranitar', false]]);
  assert.match(g.of(72481, 'megaStory')[0].text, /^tyranitarite · 剧情 · .* · Route 18 · 打倒72481后获得 · 仅一次$/);
  // The boss marked beaten, its reward not marked claimed: it never comes back, so neither does its stone
  g.adv.gifts['mega-tyranitar'] = true;
  assert.deepEqual(g.of(72481, 'megaStory').map(h => [h.done, h.gone]), [[true, true]]);
  assert.match(g.of(72481, 'megaStory')[0].text, / · 仅一次 · 存档已记为打过这只 Boss，它不会再出现$/);
  g.adv.gifts['gem-kanto-kalos'] = true; g.adv.gifts['gem-tyranitar'] = true;
  assert.equal(g.of(70031, 'megaStory')[0].done, true);
  assert.deepEqual(g.of(72481, 'megaStory').map(h => [h.done, h.gone]), [[true, false]]);
  assert.match(g.of(72481, 'megaStory')[0].text, / · 已领取或使用，无法再次获得$/);
  // Wild drops: the family, places and sky the table names; a place in a region not open waits
  const drop = g.of(70061, 'megaDrop')[0];
  assert.equal(drop.locked, false);
  assert.equal(drop.text, 'charizardite-x · 打倒野生的4或5或6（Route 3 / Route 9），night时有 1% 几率掉落（卡洛斯联盟后）');
  assert.equal(g.of(70091, 'megaDrop')[0].locked, true);
  // An item-spot stone found and waiting is not spent; the team and place come from the table
  const spot = g.of(70941, 'megaSpot')[0];
  assert.deepEqual([spot.waiting, spot.done, spot.locked], [true, false, false]);
  assert.match(spot.text, /gengarite · Tour Pokémon的物品点 · 队伍中有94有时会发现.* · 已发现，在Tour Pokémon的物品点等你拾取/);
  assert.match(g.of(72821, 'megaRank')[0].text, /地下大洞穴：把一只282提升到 5 阶/);
  const tower = g.of(73761, 'megaTower')[0];
  assert.deepEqual([tower.top, tower.done], [150, false]); assert.match(tower.text, /第 165 层，第 200 层得异色石 · 目前第 150 层/);
  g.ns.CONFIG.UNDERGROUND = { MEGA_STONES: { KEYS: ['metagrossite'] } };
  assert.equal(g.of(73761, 'megaUnder')[0].done, false);
  assert.match(g.of(75311, 'megaNurse')[0].text, /531留在培育屋时孵化 100 个蛋.*37\/100 · 异色 4\/100/);
  assert.match(g.of(71151, 'megaHatch')[0].text, /孵化一只115的蛋/);
  // The Coin Pusher's own prize, with the medals dropped toward the next one
  const push = g.of(70651, 'megaPush')[0];
  assert.deepEqual([push.have, push.need, push.done, push.locked], [750, 3300, false, false]);
  assert.match(push.text, /^alakazite · 游戏城推币机：每投 3300 枚，顶上中间掉下一块，推进得分格就拿到.*· 已投 750\/3300（卡洛斯联盟后）$/);
  // Each source stops once both the normal and the shiny stone are found, as the game's own checks do
  g.state.mega = { g: { metagrossite: [1, 0] }, s: { metagrossite: [0, 1] } };
  assert.equal(g.of(73761, 'megaTower')[0].done, true); assert.equal(g.of(73761, 'megaTower')[0].locked, false);
  assert.equal(g.of(73761, 'megaUnder')[0].done, true);
  // Kalos's League not won: every after-League source waits; the weekly boss is still read, its getter never called
  const off = megaDexGame({ kalos: false });
  for (const [id, k] of [[70061, 'megaDrop'], [70941, 'megaSpot'], [72821, 'megaRank'], [73761, 'megaTower'], [75311, 'megaNurse'], [70651, 'megaPush'], [74481, 'megaRaid'], [71501, 'megaLegend']]) assert.equal(off.of(id, k)[0].locked, true, k);
  assert.deepEqual(off.of(71501, 'megaLegend').map(h => h.week), [true]); assert.equal(g.of(71501, 'megaLegend')[0].locked, false);
  // Since v0.6.245 the raid starts with its capture step, one Ball on each win at the game's ✦ rate: the line says so,
  // with the rate the game has
  g.ns.CONFIG.ELITE = { ...g.ns.CONFIG.ELITE, CHROMA: { CATCH: 0.01 } };
  assert.match(g.of(71501, 'megaLegend')[0].text, /^传说超级团体战 · 卡洛斯联盟后每周二 · 拥有150时先打捕获阶：每打赢一次有 1% 的几率抓到，没抓到要再打；抓到后才开放精英 I 到 V/);
  assert.deepEqual([...g.touched, ...off.touched], []);
});
test('Pokédex: a trainer Mega challenge without weather names the trainer, the shiny boss and its sure shiny stone', () => {
  const g = megaDexGame();
  g.state.mega = {};
  const [raid] = g.of(74481, 'megaRaid');
  assert.deepEqual([raid.ch, raid.when, raid.trainer, raid.shiny, raid.sure, raid.done, raid.locked], [1, null, 'Cornélia', true, true, false, false]);
  assert.equal(raid.text, '训练家挑战 · Tour Maîtrise · Cornélia派出异色的74481，无法捕捉 · 打倒后必得异色的lucarionite · 不限天气，部分天气时段出现（卡洛斯联盟后）');
  g.run('lang = "en"');
  assert.match(g.of(74481, 'megaRaid')[0].text, /^Trainer challenge · .*Cornélia sends out a shiny 74481, which cannot be caught · beating it gives the shiny lucarionite · any weather/);
  // The game no longer raises it once the shiny stone is found
  g.state.mega = { s: { lucarionite: [1, 0] } };
  assert.equal(g.of(74481, 'megaRaid')[0].done, true);
  assert.deepEqual(g.touched, []);
});
// The one queue button as the panel draws it
const queueBtnSource = source.slice(source.indexOf('  const addBtn = '), source.indexOf('\n  }\n', source.indexOf('  function queueBtn(')) + 4);
// The Pokédex tab as the panel draws it: its Pokémon and its Mega Stones (icons and sprites stubbed; its Pokémon rows
// too, else only their sources)
const dexTabSource = source.slice(source.indexOf('  const esc = '), source.indexOf('\n', source.indexOf('  const esc = ')))
  + '\n' + queueBtnSource
  + '\n' + source.slice(source.indexOf('  const dotted = '), source.indexOf('  // A row\'s source in one line'))
  + '\n' + ['listTitle', 'ownBall'].map((k) => source.slice(source.indexOf(`  const ${k} = `), source.indexOf('\n', source.indexOf(`  const ${k} = `)))).join('\n')
  + '\n' + source.slice(source.indexOf('  function dexHTML('), source.indexOf('  // The shiny tab: wild shinies, or eggs'));
const dexRowSource = source.slice(source.indexOf('  function dexRowHTML('), source.indexOf('  function dexHTML('));
function dexTab(g, rows = false) {
  g.run(`const num = (n) => String(n), ico = (k) => \`<i data-ico="\${k}"></i>\`, spark = () => '<i data-spark></i>', spr = (id, w, h, shiny) => \`<i data-sp="\${id}"\${shiny ? ' data-shiny' : ''}></i>\`,
    itemSrc = (k) => k, helpBtn = () => '', DEX_PAGE = 30;\n${rows
    ? `const nameOf = (id) => String(id), dexSourceHTML = () => '', dexMore = () => [];\n${dexRowSource}`
    : 'const dexRowHTML = (r) => `<li data-row="${r.id}"></li>`;'}\n${dexTabSource}`);
  return g;
}
// What a closed row says of a stone under its name, and that line's tooltip
const stoneSays = (html, key) => { const [, tip, line] = html.match(new RegExp(`<li [^>]*data-stone="${key}".*?<small class="cc-line" title="([^"]*)">(.*?)</small>`, 's')); return [line, tip].map((x) => x.replace(/<[^>]+>/g, '').replaceAll('\u00a0', ' ')); };
test('Mega Stones: every stone in its Pokémon\'s order, the normal or the shiny ones counted and marked, with its ways read as the Pokédex reads them', () => {
  const g = dexTab(megaDexGame()), before = JSON.stringify(g.state);
  // Found once held or used (Gengarite held, Metagrossite used); Lucarionite only as the shiny stone
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(stoneList().map(s => [s.key, s.got, s.shiny]))')), [['venusaurite', false, false], ['charizardite-x', false, false],
    ['blastoisinite', false, false], ['alakazite', false, false], ['gengarite', true, false], ['kangaskhanite', false, false], ['tyranitarite', false, false],
    ['gardevoirite', false, false], ['metagrossite', true, false], ['lucarionite', false, true], ['audinite', false, false]]);
  const html = g.run('stoneHTML()');
  assert.match(html, /<span>已获得<b class="cc-count">2<small>\/11<\/small><\/b><\/span><\/div>/);
  // The Coin Pusher's stone has no table of its own, yet its way is listed
  assert.equal(stoneSays(html, 'alakazite')[0], '推币机 · 已投 750/3300'); assert.match(stoneSays(html, 'alakazite')[1], /^游戏城推币机：每投 3300 枚/);
  // Under each name the way to go for first in short, or for one found who takes it; its tooltip has the way in full
  // without the stone's name again, a raid naming the stone in its own words. Lucarionite, found only as the shiny
  // stone, is not marked among the normal ones.
  assert.match(html, /data-stone="gengarite"[^>]*><span class="cc-sp cc-gemsp"><i data-sp="70941"><\/i><img class="cc-gem" src="gengarite" alt=""><\/span><span class="cc-qn"><b>gengarite<\/b><small (?:(?!<li ).)*<span class="cc-end"><span class="cc-own" title="已获得"><i data-ico="ball"><\/i><\/span><\/span><\/li>/s);
  assert.equal(stoneSays(html, 'gengarite')[0], '还需要一只94'); assert.match(stoneSays(html, 'gengarite')[1], /\nTour Pokémon的物品点 · 队伍中有94有时会发现/);
  assert.match(html, /data-stone="lucarionite".*?<img class="cc-gem" src="lucarionite" alt=""><\/span><span class="cc-qn"><b>lucarionite<\/b><small /);
  assert.match(stoneSays(html, 'lucarionite')[1], /^训练家挑战 · /);
  // Charizardite X: its wild drop first, then the story gift that went to another starter, then how its Mega is made.
  // No route here meets its family where it drops, so it cannot be queued.
  assert.deepEqual(stoneSays(html, 'charizardite-x'), ['野生掉落 · Route 3 / Route 9 · night', '打倒野生的4或5或6（Route 3 / Route 9），night时有 1% 几率掉落（卡洛斯联盟后）']);
  assert.doesNotMatch(html, /data-stone-add/);
  assert.doesNotMatch(html, /cc-dexmore/);
  g.run('stoneOpen = "charizardite-x"');
  assert.match(g.run('stoneHTML()').replace(/<span class="cc-bit">([^<]*)<\/span>/g, '$1'), /<div class="cc-dexmore"><span><span class="cc-src"><span class="cc-from">打倒野生的4或5或6[^<]*<\/span><\/span><\/span><span><span class="cc-src cc-gone"><span class="cc-from">剧情\u00a0· [^<]*<\/span><span class="cc-rate">2 选 1，仅一次\u00a0· 初始选择为4时\u00a0· 不符合当前初始选择<\/span><\/span><\/span><span>用charizardite-x让6超级进化<\/span><\/div>/);
  // The shiny stones: their own count, the shiny sprites, the ball the Pokédex marks a held Pokémon with on the one found
  // (a sparkle would read as the stone's colour) and none on the normal ones
  g.run('stoneOpen = null; stoneKind = "shiny"');
  const shiny = g.run('stoneHTML()');
  assert.match(shiny, /<span>已获得异色石<b class="cc-count">1<small>\/11<\/small><\/b><\/span><\/div>/);
  assert.match(shiny, /data-stone="lucarionite"[^>]*><span class="cc-sp cc-gemsp"><i data-sp="74481" data-shiny><\/i>.*?<b>lucarionite<\/b>(?:(?!<li ).)*<span class="cc-end"><span class="cc-own" title="已获得异色石"><i data-ico="ball"><\/i><\/span><\/span><\/li>/s);
  assert.match(shiny, /<b>gengarite<\/b>/);
  // A story stone is only ever the normal one: said under the shiny ones, not under the normal ones
  assert.equal(stoneSays(shiny, 'tyranitarite')[0], '剧情 · 只给普通石');
  assert.match(stoneSays(shiny, 'tyranitarite')[1], /^剧情 · .*打倒72481后获得 · 仅一次 · 只给普通石$/);
  assert.match(stoneSays(html, 'tyranitarite')[1], /^剧情 · .*打倒72481后获得 · 仅一次$/);
  assert.deepEqual(g.touched, []); assert.equal(JSON.stringify(g.state), before);
});
test('Mega Stones: a way lists the stones it gives, that way under each name, fifteen to a page, the count staying the region\'s', () => {
  const g = dexTab(megaDexGame());
  const keys = () => JSON.parse(g.run('JSON.stringify(stoneList().map(s => s.key))'));
  g.run('stoneWay = "drop"'); assert.deepEqual(keys(), ['charizardite-x', 'blastoisinite']);
  // Underground: a rank stone and a Mega made there; the Daycare: the eggs to hatch and an egg that hatches
  g.run('stoneWay = "under"'); assert.deepEqual(keys(), ['gardevoirite']);
  g.run('stoneWay = "nurse"'); assert.deepEqual(keys(), ['kangaskhanite', 'audinite']);
  // Charizardite X is under the story too, and there the story's way is the line under its name
  g.run('stoneWay = "story"');
  const story = g.run('stoneHTML()');
  assert.deepEqual(keys(), ['venusaurite', 'charizardite-x', 'blastoisinite', 'tyranitarite']);
  assert.match(stoneSays(story, 'charizardite-x')[0], /^剧情 · /);
  assert.match(story, /<span>已获得<b class="cc-count">2<small>\/11<\/small><\/b><\/span><span class="cc-meta cc-fit"><span class="cc-bit">共 4 块<\/span><\/span>/);
  assert.doesNotMatch(story, /data-stone-page/);
  // Twenty stones: fifteen, then five; a page past the end comes back to the last one
  g.run('NS.MEGA_GEMS.push(...Array.from({ length: 9 }, (_, i) => ({ key: "stone-" + i, mega: 80001 + i }))); stoneWay = "all"');
  const rows = (html) => (html.match(/<li /g) || []).length;
  const first = g.run('stoneHTML()');
  assert.equal(rows(first), 15);
  assert.match(first, /data-stone-page="-1" disabled.*第 1\/2 页.*data-stone-page="1" aria-label/);
  g.run('stonePage = 5');
  const last = g.run('stoneHTML()');
  assert.equal(rows(last), 5); assert.equal(g.run('stonePage'), 1);
  assert.match(last, /data-stone-page="-1" aria-label.*第 2\/2 页.*data-stone-page="1" disabled/);
  assert.deepEqual(g.touched, []);
});
test('Mega Stones: laid out as the Pokédex, a region takes its Pokémon\'s stones and sets the count; status and search narrow the list', () => {
  const g = dexTab(megaDexGame());
  const keys = () => JSON.parse(g.run('JSON.stringify(stoneList().map(s => s.key))'));
  // Kanto, the chapter's region, holds Pokémon 1-151; open adds Johto; Hoenn is not open but can be looked at
  g.run('stoneScope = "current"');
  assert.deepEqual(keys(), ['venusaurite', 'charizardite-x', 'blastoisinite', 'alakazite', 'gengarite', 'kangaskhanite']);
  assert.match(g.run('stoneHTML()'), /<span>已获得<b class="cc-count">1<small>\/6<\/small><\/b><\/span>(?!<span class="cc-meta)/);
  g.run('stoneScope = "open"'); assert.equal(keys().length, 9);
  g.run('stoneScope = "hoenn"'); assert.deepEqual(keys(), ['lucarionite', 'audinite']);
  // Found and not found, of the kind shown: the normal stones, then the shiny ones
  g.run('stoneScope = "national"; stoneFilter = "got"'); assert.deepEqual(keys(), ['gengarite', 'metagrossite']);
  g.run('stoneKind = "shiny"'); assert.deepEqual(keys(), ['lucarionite']);
  g.run('stoneFilter = "missing"'); assert.equal(keys().length, 10);
  g.run('stoneKind = "normal"'); assert.equal(keys().length, 9);
  assert.match(g.run('stoneHTML()'), /<span>已获得<b class="cc-count">2<small>\/11<\/small><\/b><\/span><span class="cc-meta cc-fit"><span class="cc-bit">共 9 块<\/span><\/span>/);
  // A number finds its Pokémon's stones; text the key or the game's name of the stone, case and accents aside
  g.run('stoneFilter = "all"; NS = { ...NS, ITEM_NAMES: { gengarite: "Ectoplasmite", alakazite: "Alakazamite" } }');
  const find = (q) => { g.run(`stoneQuery = ${JSON.stringify(q)}`); return keys(); };
  assert.deepEqual(find('#6'), ['charizardite-x']);
  assert.deepEqual(find('94'), ['gengarite']);
  assert.deepEqual(find('ECTOPLÀS'), ['gengarite']);
  assert.deepEqual(find('kazam'), ['alakazite']);
  assert.deepEqual(find('ite-x'), ['charizardite-x']);
  assert.match(g.run('stoneHTML()'), /<span class="cc-meta cc-fit"><span class="cc-bit">共 1 块<\/span><\/span>/);
  find('zzz'); assert.match(g.run('stoneHTML()'), /<div class="cc-empty">没有符合条件的超级石<\/div>/);
  assert.deepEqual(g.touched, []);
});
test('Mega Stones: a stone a wild Pokémon drops in an open region and not yet found is queued, once for each kind, under its Mega', () => {
  const g = dexTab(stoneGame({ queued: false }));
  assert.match(g.run('stoneHTML()'), /<button type="button" class="cc-radd cc-qadd" data-stone-add="charizardite-x" data-stone-shiny="0" aria-pressed="false" aria-label="加入队列" title="加入队列"><i data-ico="plus"><\/i><\/button><\/span><\/li>/);
  // Found ones, an unknown key, and Blastoisinite, which drops only in Hoenn, not open
  assert.deepEqual(Array.from(g.run('["gengarite", "metagrossite", "nope", "blastoisinite", "charizardite-x", "charizardite-x"].map((k) => enqueueStone(k))')), [false, false, false, false, true, false]);
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')), [{ id: 70061, reg: 'kanto', gem: 'charizardite-x' }]);
  const html = g.run('stoneHTML()');
  assert.match(html, /<button type="button" class="cc-radd cc-qadd cc-in" data-stone-add="charizardite-x" data-stone-shiny="0" aria-pressed="true" aria-label="加入队列" title="已加入，点按移除"><i data-ico="check"><\/i><\/button>/);
  assert.doesNotMatch(html, /data-stone-add="(?!charizardite-x)/);
  // The shiny one is its own entry, and its own button among the shiny stones
  g.run('stoneKind = "shiny"');
  assert.match(g.run('stoneHTML()'), /data-stone-add="charizardite-x" data-stone-shiny="1" aria-pressed="false" aria-label="加入队列" title="加入队列"><i data-ico="plus">/);
  assert.equal(g.run('enqueueStone("charizardite-x", true)'), true); assert.equal(g.run('enqueueStone("charizardite-x", true)'), false);
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')), [{ id: 70061, reg: 'kanto', gem: 'charizardite-x' }, { id: 70061, reg: 'kanto', gem: 'charizardite-x', shiny: true }]);
  assert.match(g.run('stoneHTML()'), /data-stone-add="charizardite-x" data-stone-shiny="1" aria-pressed="true"/);
  // Its button takes it out again, that kind only, and puts it back
  assert.equal(g.run('toggleStone("charizardite-x", true)'), true);
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')), [{ id: 70061, reg: 'kanto', gem: 'charizardite-x' }]);
  assert.equal(g.run('toggleStone("charizardite-x", true)'), true);
  assert.equal(g.run('stoneQueued("charizardite-x", true)'), true);
  // The queue keeps it through a reload; a malformed stone key is dropped from the entry
  const reload = game({ stored: { 'cc-queue': JSON.stringify([{ id: 70061, reg: 'kanto', gem: 'charizardite-x' }, { id: 1, reg: 'kanto', gem: '<b>' }]) } });
  assert.deepEqual(JSON.parse(reload.run('JSON.stringify(queue)')), [{ id: 70061, reg: 'kanto', gem: 'charizardite-x' }, { id: 1, reg: 'kanto' }]);
});
test('Mega Stones: a found stone still in the bag says who takes it by the game\'s rules, and the Pokémon to catch can be queued or targeted', () => {
  const g = dexTab(megaDexGame());
  // Gengar (94) is met in the Cave; Gengarite (its Mega 70941) is in the bag, Metagrossite used
  g.ns.Game.DEX[94] = {};
  const pool = g.ns.Adventure.zonePool;
  g.ns.Adventure.zonePool = (node, ...rest) => (node.name === 'Cave' ? [...pool(node, ...rest), { id: 94, on: true, pct: 0.5 }] : pool(node, ...rest));
  const row = () => g.run('stoneHTML()').match(/<li [^>]*data-stone="gengarite".*?<\/li>/s)[0];
  const said = () => stoneSays(row(), 'gengarite')[0];
  g.run('stoneFilter = "use"');
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(stoneList().map(s => s.key))')), ['gengarite']);
  // None held: the one to catch, with the queue's button at the row's right and the ball of the stone behind its name
  assert.equal(said(), '还需要一只94');
  assert.equal('pension' in g.state, false, 'read from the save, never through the game\'s getters that create its parts');
  assert.match(row(), /data-queue-row="94" data-queue-id="94" aria-pressed="false" aria-label="加入队列" title="加入队列">/);
  assert.match(row(), /<b>gengarite<span class="cc-own"/); assert.doesNotMatch(row(), /<span class="cc-end">.*cc-own/);
  g.run('enqueue([94])');
  assert.match(row(), /data-queue-row="94" data-queue-id="94" aria-pressed="true"/);
  g.run('queue.length = 0');
  // Ranked, it Mega Evolves too (since v0.6.2); the queue counts the species held, so there is nothing to queue
  g.state.mons.push({ uid: 'r', id: 94, reg: 'kanto', level: 70, rank: 2 }); g.state.dex[94] = { regs: { kanto: true } };
  assert.equal(said(), '可以超级进化：94 Lv.70');
  assert.doesNotMatch(row(), /data-stone-catch|data-queue-row/);
  g.state.mons = g.state.mons.filter((m) => m.uid !== 'r');
  // In the Daycare it can once taken back; in the PC it can now, the highest level named, a shiny not counted
  g.state.pension = { mons: [{ mon: { uid: 'd', id: 94, reg: 'kanto', level: 30 } }], eggs: [] };
  assert.equal(said(), '94在培育屋，取回后就能超级进化');
  g.state.mons.push({ uid: 'a', id: 94, reg: 'kanto', level: 40 }, { uid: 'b', id: 94, reg: 'kanto', level: 55 }, { uid: 's', id: 94, reg: 'kanto', level: 90, shiny: true });
  assert.equal(said(), '可以超级进化：94 Lv.55');
  // On an expedition (S.link) only the stone's side counts
  Object.assign(g.ns.Game, { sideOf: (reg) => (reg === 'kalos' ? 'to' : 'from'), groupOf: (reg) => (reg === 'kalos' ? 'to' : 'from'),
    collection: (reg) => g.state.mons.filter((m) => g.ns.Game.groupOf(m.reg) === g.ns.Game.groupOf(reg)) });
  g.state.link = { to: 'kalos' };
  assert.equal(said(), '还需要一只94');
  g.state.mons.push({ uid: 'k', id: 94, reg: 'kalos', level: 20 });
  assert.equal(said(), '可以超级进化：94 Lv.20');
  delete g.state.link;
  // The shiny stone: only the shiny Gengar takes it, ranked or not; with none held, its shiny is the target to set
  g.state.mega.s.gengarite = [1, 0]; g.run('stoneKind = "shiny"');
  assert.equal(said(), '可以超级进化：94 Lv.90');
  g.state.mons.find((m) => m.uid === 's').rank = 1;
  assert.equal(said(), '可以超级进化：94 Lv.90');
  g.state.mons = g.state.mons.filter((m) => m.uid !== 's');
  assert.equal(said(), '还需要一只异色94');
  assert.match(row(), /data-stone-catch="gengarite" data-stone-shiny="1" aria-pressed="false" aria-label="设为目标" title="设为目标"><i data-ico="plus">/);
  g.run('shinyPicks.add(94)');
  assert.match(row(), /data-stone-catch="gengarite" data-stone-shiny="1" aria-pressed="true" aria-label="设为目标" title="已是目标，点按移除"><i data-ico="check">/);
  // Its Mega of that colour held already: the stone has no use
  g.run('stoneKind = "normal"'); g.state.mons.push({ uid: 'm', id: 70941, reg: 'kanto', level: 60 });
  assert.equal(said(), '已有70941');
  assert.deepEqual(g.touched, []);
});
// Charizardite drops by night on Kanto's Routes 3 and 9: Route 3 opens chapter 1 with Charmander half its wild
// Pokémon, Route 9 opens chapter 0 with it a fifth
function stoneGame({ queued = true, ...opts } = {}) {
  const g = megaDexGame(opts);
  g.ns.DAYTIME.indoorNode = () => false;
  g.ns.STORY.CHAPTERS[1].steps.unshift({ kind: 'route', name: 'Route 3', bg: 'grass', wild: 2 });
  g.ns.STORY.CHAPTERS[0].steps.unshift({ kind: 'route', name: 'Route 9', bg: 'grass', wild: 2 });
  const pool = g.ns.Adventure.zonePool;
  g.ns.Adventure.zonePool = (node, ...rest) => (/^Route [39]$/.test(node.name) ? [{ id: 4, on: true, pct: node.name === 'Route 3' ? 0.5 : 0.2 }, { id: 16, on: true, pct: 0.5 }] : pool(node, ...rest));
  if (queued) g.run('enqueueStone("charizardite-x"); checkCatch()');
  return g;
}
test('queue Mega Stone: farmed by night where its family is met most, even with auto capture off; the day sends the queue on', () => {
  const g = stoneGame();
  assert.equal(g.run('queuePlan(true).pick'), null);
  assert.equal(g.run('[...stoneSpots("charizardite-x", "kanto")].map(s => s.ch + ":" + s.on + ":" + [...s.when].join()).join(" ")'), '0:false:night 1:false:night');
  g.phase('night'); g.adv.capture.on = false;
  assert.equal(g.run('JSON.stringify(queuePlan(true).pick)'), JSON.stringify({ id: 70061, reg: 'kanto', ch: 1, ph: null, zone: null, chance: 1, gem: 'charizardite-x' }));
  // A stone is not the Pokémon queue's
  assert.equal(g.run('queuePlan().pick'), null);
  g.run('tick()'); assert.match(g.frames.at(-1), /正在刷charizardite-x · /);
  g.fire(); assert.deepEqual(g.calls, [['go', 1]]);
  // A run there: the route by night holds a battle where the stone can fall, the cave does not
  g.adv.nodes = [{ type: 'wild', name: 'Route 3', bg: 'grass' }, { type: 'wild', name: 'Cave', bg: 'cave' }, { type: 'trainer' }, { type: 'trainer' }, { type: 'trainer' }];
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(runInfo(new Set([70061])).hits)')), [[70061], [], [], [], []]);
  g.adv.node = 2; g.run('lastSwitch = 0; tick()'); assert.equal(g.timers.size, 0);
  g.adv.node = 3; g.run('tick()'); g.fire(); assert.deepEqual(g.calls.at(-1), ['restart', 1]);
  // Day: no battle there drops it, and the queue goes back to the newest chapter
  g.phase('day');
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(runInfo(new Set([70061])).hits)')), [[], [], [], [], []]);
  g.adv.capture.on = true; g.run('lastSwitch = 0; tick()'); g.fire(); assert.deepEqual(g.calls.at(-1), ['go', 2]);
  assert.deepEqual(g.touched, []);
});
test('queue Mega Stone: the wins left follow the game rolls from its count, and finding it ends the entry', () => {
  const g = stoneGame();
  // Count 3, so the next battle rolls number 3: the 3rd battle gives Charizardite Y, the 7th the shiny X, the 10th the X
  const rolls = { 5: [0.7, 0.5], 9: [0.2, 0.05], 12: [0.3, 0.9] };
  g.ns.Game.fixedRoll = (key, n, k = 0) => { assert.equal(key, 'gem:charizardite'); return k === 0 ? (rolls[n] ? 0.005 : 0.5) : rolls[n][k - 1]; };
  g.state.mega.n = { charizardite: 3 };
  assert.equal(g.run('dropWins("charizardite-x").n'), 10);
  // The shiny X found already: the 7th battle gives the X itself
  g.state.mega.s = { ...g.state.mega.s, 'charizardite-x': [1, 0] };
  assert.equal(g.run('dropWins("charizardite-x").n'), 7);
  g.state.mega.g = { ...g.state.mega.g, 'charizardite-x': [1, 0] };
  g.run('checkCatch()');
  assert.equal(g.run('notice'), '拿到了charizardite-x！队列里的超级石都拿到了');
  assert.equal(g.run('dropWins("charizardite-x")'), null); assert.equal(g.run('pendingQueue().length'), 0);
  assert.deepEqual(g.touched, []);
});
test('queue Mega Stone: past a run of battles without a stone the chance goes up, from the run the save keeps or, with none, from its count while none of its stones is found', () => {
  const g = stoneGame();
  // Every roll a stone falls by is 0.302; the one that falls is the X (the first of those left), the normal one
  g.ns.Game.fixedRoll = (key, n, k = 0) => [0.302, 0, 0.5][k];
  // Count 40 and no run kept: the game starts it at 40 while no Charizardite is found. The chance, 1 % and 0.5 % more
  // for each battle from the 100th in a row, passes 0.302 at the 158th: 118 battles on
  g.state.mega.n = { charizardite: 40 };
  assert.equal(g.run('dropWins("charizardite-x").n'), 118);
  // The run the save keeps: 150 battles in a row without one leave 8
  g.state.mega.nd = { charizardite: 150 };
  assert.equal(g.run('dropWins("charizardite-x").n'), 8);
  // No run kept and the normal Y found: it starts at 0, so the X is 158 battles on
  delete g.state.mega.nd;
  g.state.mega.g = { ...g.state.mega.g, 'charizardite-y': [1, 0] };
  assert.equal(g.run('dropWins("charizardite-x").n'), 158);
  assert.deepEqual(g.touched, []);
});
test('queue Mega Stone: queued before the Kalos League, it waits, and is farmed once the League is won', () => {
  const g = dexTab(stoneGame({ kalos: false, queued: false }));
  g.phase('night');
  assert.match(g.run('stoneHTML()'), /data-stone-add="charizardite-x" data-stone-shiny="0" aria-pressed="false" aria-label="加入队列" title="加入队列"><i data-ico="plus">/);
  assert.equal(g.run('enqueueStone("charizardite-x")'), true);
  assert.equal(g.run('stoneSpots("charizardite-x", "kanto").length'), 0); assert.equal(g.run('queuePlan(true).pick'), null);
  g.ns.Game.regionDone = (k) => k === 'kalos';
  assert.equal(g.run('queuePlan(true).pick?.ch'), 1);
  assert.deepEqual(g.touched, []);
});
test('queue Mega Stone: one that drops anywhere is farmed where its family comes most often, in another open region too', () => {
  const g = stoneGame({ queued: false });
  // Tyranitarite drops wherever its family is met: Larvitar on chapter 0's Route 18 (Kanto, here) one battle in a hundred,
  // Pupitar on chapter 2's Route 15 (Johto) four in a hundred
  g.run('NS.Mega.DROPS.push({ gem: "tyranitarite", fam: [246, 247, 248], rate: 0.03 })');
  g.ns.STORY.CHAPTERS[0].steps.unshift({ kind: 'route', name: 'Route 18', bg: 'grass', wild: 2 });
  g.ns.STORY.CHAPTERS[2].steps.unshift({ kind: 'route', name: 'Route 15', bg: 'grass', wild: 2 });
  const pool = g.ns.Adventure.zonePool;
  g.ns.Adventure.zonePool = (node, ...rest) => (node.name === 'Route 18' ? [{ id: 246, on: true, pct: 0.01 }, { id: 16, on: true, pct: 0.99 }]
    : node.name === 'Route 15' ? [{ id: 247, on: true, pct: 0.04 }, { id: 16, on: true, pct: 0.96 }] : pool(node, ...rest));
  // Every region on one side, as once each League has joined its PC to the one before
  g.ns.Game.groupOf = () => 'all';
  assert.equal(g.run('enqueueStone("tyranitarite")'), true);
  assert.equal(g.run('queue.at(-1).reg'), 'kanto');
  assert.equal(g.run('queuePlan(true).pick?.ch'), 2);
  assert.deepEqual(g.touched, []);
});
test('queue Mega Stone: a night drop that falls indoors too (inside: Houndoominite since build 3590dc75ba) is farmed in a cave by night, not by day; one without it never falls there', () => {
  // Larvitar in chapter 0's cave, one battle in ten, two battles a run: whether the queue takes the stone, then by day and
  // by night its spots, the chapter the queue goes to, the stones the run built there can drop and the battles a run
  // meets its family in while it drops
  const byDayAndNight = (inside) => {
    const g = stoneGame({ queued: false }), pool = g.ns.Adventure.zonePool;
    g.ns.DAYTIME.indoorNode = (n) => n.bg === 'cave';
    g.run('(d) => { NS.Mega.DROPS.push(d); }')({ gem: 'tyranitarite', fam: [246, 247, 248], rate: 0.015, when: 'night', ...inside });
    g.ns.STORY.CHAPTERS[0].steps.unshift({ kind: 'route', name: 'Victory Road', bg: 'cave', wild: 2 });
    g.ns.Adventure.zonePool = (node, ...rest) => (node.name === 'Victory Road' ? [{ id: 246, on: true, pct: 0.1 }, { id: 16, on: true, pct: 0.9 }] : pool(node, ...rest));
    const queued = g.run('enqueueStone("tyranitarite")');
    g.adv.nodes = [{ type: 'wild', name: 'Victory Road', bg: 'cave' }, { type: 'trainer' }];
    const now = () => [g.run('[...stoneSpots("tyranitarite", "kanto")].map(s => s.ch + ":" + s.on + ":" + [...s.when].join()).join(" ")'), g.run('queuePlan(true).pick?.ch ?? null'),
      JSON.parse(g.run('JSON.stringify(runInfo(new Set([72481])).hits)'))[0], g.run('huntMeets(0, new Set([246]), { rare: null, dex: 1 }, dropOf("tyranitarite"))')];
    const day = now();
    g.phase('night');
    const night = now();
    assert.deepEqual(g.touched, []);
    return { queued, day, night };
  };
  assert.deepEqual(byDayAndNight({ inside: true }), { queued: true, day: ['0:false:night', null, [], 0], night: ['0:true:', 0, [72481], 0.2] });
  assert.deepEqual(byDayAndNight({}), { queued: false, day: ['', null, [], 0], night: ['', null, [], 0] });
});
test('Mega Stones from a horde: since v0.6.33 each of its foes rolls for the stone until one gives it, so the odds, the wins still to go and the places count the hordes', () => {
  const g = stoneGame();
  const text = () => g.of(70061, 'megaDrop')[0].text;
  assert.doesNotMatch(text(), /成群/);
  g.ns.EVOLUTIONS[4] = [{ to: 5 }]; g.ns.EVOLUTIONS[5] = [{ to: 6 }];
  g.ns.CONFIG.HORDE = { REGION: 'kalos', CHANCE: 1, SIZE: 5, ONLY: [703] };
  g.ns.STORY.regionUnlocked = () => true;
  g.phase('night');
  // 1 - 0.99^5
  assert.match(text(), /有 1% 几率掉落，成群（5 只）时 4\.9%（卡洛斯联盟后）$/);
  // The 3rd roll gives Charizardite Y, the 7th the shiny X, the 10th the X. All met in hordes of five, a horde ends its
  // rolls at a stone: three wins, though ten rolls in fives would be two
  const rolls = { 5: [0.7, 0.5], 9: [0.2, 0.05], 12: [0.3, 0.9] };
  g.ns.Game.fixedRoll = (key, n, k = 0) => (k === 0 ? (rolls[n] ? 0.005 : 0.5) : rolls[n][k - 1]);
  g.state.mega.n = { charizardite: 3 };
  const wins = () => { g.run('dropCache = { stamp: "", map: new Map() }'); return JSON.parse(g.run('JSON.stringify(dropWins("charizardite-x"))')); };
  assert.deepEqual(Array.from(g.run('dropRuns("charizardite-x")')), [3, 4, 3]);
  assert.deepEqual(wins(), { n: 3, about: true });
  assert.match(words(stoneRowOf(g, 'charizardite-x')), /再赢约 3 场就掉$/);
  // Half the battles hordes: 1.75, 1.875 and 1.75 wins on average for the 3, 4 and 3 rolls
  g.ns.CONFIG.HORDE.CHANCE = 0.5;
  assert.deepEqual(wins(), { n: 5, about: true });
  // The horde berry doubles their chance
  g.ns.CONFIG.BUFF_BERRIES.pomeg = { family: 'horde', mult: 2 };
  g.state.buffs.horde = { key: 'pomeg', until: Date.now() + 3600000 };
  assert.deepEqual(wins(), { n: 3, about: true });
  delete g.state.buffs.horde;
  // A line's last form never comes as a horde: every win is one roll, and of two places meeting the family alike the one
  // meeting its first form rolls more
  const pool = g.ns.Adventure.zonePool;
  g.ns.Adventure.zonePool = (node, ...rest) => (/^Route [39]$/.test(node.name) ? [{ id: 6, on: true, pct: 0.5 }] : pool(node, ...rest));
  assert.deepEqual(wins(), { n: 10, about: false });
  g.ns.Adventure.zonePool = (node, ...rest) => (/^Route [39]$/.test(node.name) ? [{ id: node.name === 'Route 3' ? 6 : 4, on: true, pct: 0.5 }] : pool(node, ...rest));
  g.run('dropCache = { stamp: "", map: new Map() }');
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(dropPlaces("charizardite-x", "kanto").map((s) => [s.ch, s.exp, s.rolls]))')), [[0, 1, 3], [1, 1, 1]]);
  assert.equal(g.run('queuePlan(true).pick.ch'), 0);
  assert.deepEqual(g.touched, []);
});
test('Mega Stones: a stone not found has at its right which raid fight drops the kind shown, if won, or the wins still to go where it drops, in words in its tooltip and above every way of the opened row', () => {
  const g = dexTab(stoneGame({ queued: false }));
  // The drop count is 3: the 3rd roll gives Charizardite Y, the 7th the shiny X, the 10th the X (as the queue test's
  // rolls); Lucarionite's raid drops its stone in the 2nd fight from its count
  const drops = { 5: [0.7, 0.5], 9: [0.2, 0.05], 12: [0.3, 0.9] };
  g.ns.Game.fixedRoll = (key, n, k = 0) => (key === 'gem:charizardite' ? (k === 0 ? (drops[n] ? 0.005 : 0.5) : drops[n][k - 1])
    : key === 'mraid:lucarionite' ? (k === 1 && n === 4 ? 0.5 : 1) : 0.9);
  Object.assign(g.state.mega, { n: { charizardite: 3 }, r: { lucarionite: 3 }, s: {} });
  const row = (key) => g.run('stoneHTML()').match(new RegExp(`<li [^>]*data-stone="${key}".*?</li>`, 's'))[0];
  const said = (key) => [words(row(key).match(/<span class="cc-every">.*?<\/small><\/span>/)?.[0] ?? ''), stoneSays(row(key), key)[1].split('\n')[0]];
  assert.deepEqual(said('charizardite-x'), ['再赢 10 场就掉', '野生掉落还要赢 10 场']);
  // Found, or with neither way: no such figure; Lucarionite's raid gives only the shiny stone
  assert.equal(said('gengarite')[0], ''); assert.equal(said('lucarionite')[0], '');
  g.run('stoneKind = "shiny"');
  assert.deepEqual(said('charizardite-x'), ['再赢 7 场就掉', '野生掉落还要赢 7 场']);
  assert.deepEqual(said('lucarionite'), ['第 2 场打赢就掉', '超级团体战第 2 场打赢就掉（14 天内不出现）']);
  assert.equal(stoneSays(row('lucarionite'), 'lucarionite')[0], '团体战 · 14 天内不出现');
  g.run('stoneOpen = "lucarionite"');
  assert.match(row('lucarionite'), /<div class="cc-dexmore"><span>超级团体战第 2 场打赢就掉（14 天内不出现）<\/span><span><span class="cc-src">/);
  assert.deepEqual(g.touched, []);
});
// Gengarite is found at Kanto's Pokémon Tower, a route step of chapter 1 here, with Gengar in the team: its count at
// 4, 10 battles started since its last try, neither kind found or waiting
function spotGame() {
  const g = stoneGame({ queued: false });
  g.run('Object.assign(NS.Mega, { SPOT_RATE: 0.01, SPOT_GAP: 15, SHINY_FIRST: 0.1 })');
  g.state.mega = { g: {}, s: {}, wait: {}, q: { gengarite: 4 }, qb: { gengarite: 100 } };
  g.state.stats = { battles: 110 };
  g.ns.STORY.CHAPTERS[1].steps.push({ kind: 'route', name: 'Tour Pokémon', bg: 'cave', wild: 3 });
  g.state.mons.push({ uid: 'gg', id: 94, reg: 'kanto', level: 50 });
  g.state.team = ['gg'];
  return g;
}
// Loads panel code into a harness, each stub (name: its line) only where the harness does not declare that name yet
function panelLoad(g, stubs, code) {
  g.run(Object.entries(stubs).filter(([name]) => g.run(`typeof ${name}`) === 'undefined').map(([, line]) => `${line}\n`).join('') + code);
}
const escLine = () => source.slice(source.indexOf('  const esc = '), source.indexOf('\n', source.indexOf('  const esc = ')));
const eviLine = () => source.slice(source.indexOf('  const evi = '), source.indexOf('\n', source.indexOf('  const evi = ')));
const words = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
// The queue's row for a stone, with the panel's place names; what the harness lacks of the panel stubbed
function stoneRowOf(g, gem) {
  const cut = (from, to) => source.slice(source.indexOf(from), source.indexOf(to));
  if (!g.run('typeof stoneRow === "function"')) {
    panelLoad(g, {
      esc: escLine(), num: 'const num = String;', ico: 'const ico = (k) => `<i data-ico="${k}"></i>`;', spr: 'const spr = (id) => `<i data-sp="${id}"></i>`;', gripBtn: "const gripBtn = () => '';",
      itemSrc: 'const itemSrc = (k) => k;', condIcons: "const condIcons = () => '';", condNamed: 'const condNamed = (ks) => [...ks].map((k) => `[${k}]`).join("");', phIcon: "const phIcon = () => '';", offNeed: "const offNeed = (s) => [...s.when].join(' / ');",
      spotWhere: cut('  const spotWhere = ', '  // What a legend zone waits for'), tallyHTML: cut('  const tallyHTML = ', '  // The same rate as a closed row'),
    }, cut('  const partsHTML = ', '  const raidWhere = '));
  }
  return g.run(`(() => { const qi = queue.findIndex((e) => e.gem === ${JSON.stringify(gem)}), plan = queuePlan(true); return stoneRow(queue[qi], qi, plan, stoneDue() ? plan.pick : null); })()`);
}
test('Mega Stone at an item spot: the tries left follow the game rolls from its count, the kind found changing as they are found, one waiting counted as found', () => {
  const g = dexTab(spotGame());
  // From count 4, the 3rd try (number 6) finds one, the normal one by its second roll, and the 6th (9) the next
  const rolls = { 6: [0.005, 0.5], 9: [0.005, 0.5] };
  g.ns.Game.fixedRoll = (key, n, k = 0) => (key === 'spot:gengarite' ? rolls[n]?.[k] ?? 0.5 : 0.9);
  assert.equal(g.run('spotLeft("gengarite")'), 3);
  // The normal one found first, the next find is the shiny one whatever its roll
  assert.equal(g.run('spotLeft("gengarite", true)'), 6);
  // A second roll under SHINY_FIRST makes the first find the shiny one, and the normal one comes next
  rolls[6][1] = 0.05; g.run('spotLeftCache.clear()');
  assert.equal(g.run('spotLeft("gengarite", true)'), 3);
  assert.equal(g.run('spotLeft("gengarite")'), 6);
  const row = () => g.run('stoneHTML()').match(/<li [^>]*data-stone="gengarite".*?<\/li>/s)[0];
  assert.match(words(row()), /再试 6 次就有/);
  // The normal one waiting at the Tower: no tries for it, and the shiny one comes with the next find
  g.state.mega.wait = { gengarite: 0 };
  assert.equal(g.run('spotLeft("gengarite")'), 0);
  assert.doesNotMatch(row(), /cc-every/); assert.equal(stoneSays(row(), 'gengarite')[0], '物品点 · 已发现，去拿');
  assert.equal(g.run('spotLeft("gengarite", true)'), 3);
  // Found both ways: none left
  Object.assign(g.state.mega, { wait: {}, g: { gengarite: [1, 0] }, s: { gengarite: [1, 0] } });
  assert.equal(g.run('spotLeft("gengarite")'), null); assert.equal(g.run('spotLeft("gengarite", true)'), null);
  assert.deepEqual(g.touched, []);
});
test('Mega Stone at an item spot: past a run of tries without its stone the chance goes up, from the run the save keeps or, with none, from its count while neither kind is found', () => {
  const g = spotGame();
  g.ns.Game.fixedRoll = () => 0.302;
  // Count 40 and no run kept: the game starts it at 40 while neither kind is found. The chance, 1 % and 0.5 % more for
  // each try from the 35th in a row, passes 0.302 at the 93rd: 53 tries on
  g.state.mega.q.gengarite = 40;
  assert.equal(g.run('spotLeft("gengarite")'), 53);
  // The run the save keeps: 80 tries in a row without it leave 13
  g.state.mega.qd = { gengarite: 80 };
  assert.equal(g.run('spotLeft("gengarite")'), 13);
  // No run kept and the normal one found: it starts at 0, so the shiny one is 93 tries on
  delete g.state.mega.qd;
  g.state.mega.g = { gengarite: [1, 0] };
  assert.equal(g.run('spotLeft("gengarite", true)'), 93);
  assert.deepEqual(g.touched, []);
});
test('queue Mega Stone at an item spot: with the wrong team its row says the weather or time it waits for as well, as it does with the right one, and the queue does not wait for it', () => {
  const g = spotGame(), H = 3600e3, spot = g.run('NS.Mega.SPOTS[0]');
  g.ns.Game.fixedRoll = () => 0.5;
  g.ns.STORY.CHAPTERS[1].steps.at(-1).bg = 'grass';
  spot.when = 'fog'; g.state.stats.battles = 130;
  assert.equal(g.run('enqueueStone("gengarite")'), true);
  const slot = (Math.floor(g.run('gameNow()') / H) + 1) * H, at = slot + 2 * H;
  const sky = (key, hours) => { Object.assign(g.ns.WEATHER, { current: () => key, hours: () => hours }); g.run('wxCache = { stamp: "", map: new Map() }; nextCache = { stamp: "", map: new Map() }'); };
  const row = () => { const h = stoneRowOf(g, 'gengarite'); return [words(h.match(/<small.*?<\/small>/s)[0]), h.match(/title="([^"]*)"/)[1]]; };
  const team = (on) => { g.state.team = on ? ['gg'] : []; };
  const soonest = () => g.run('soonest(queuePlan(true))');
  // Fog in a while: from when, whoever is in the team; the queue's own forecast counts it only with the team it takes,
  // whichever of the two asks first
  sky('sun', [{ at: slot - H, key: 'sun' }, { at, key: 'fog' }]);
  const clock = g.run(`fmtAt(${at})`);
  team(false);
  assert.equal(soonest(), null);
  let [line, tip] = row();
  assert.equal(line, `Tour Pokémon · 要带94 · ${clock}[fog]`); assert.ok(tip.startsWith(`需 fog · Tour Pokémon · 要带94 · 约 ${clock} 起`), tip);
  assert.equal(soonest(), null);
  team(true);
  assert.equal(soonest().at, at);
  assert.ok(row()[0].endsWith(`Tour Pokémon · ${clock}`), row()[0]);
  // None of it in the next 14 days: in words on the row either way, after the battles still to go between two tries
  sky('sun', [{ at: slot - H, key: 'sun' }]); g.state.stats.battles = 110;
  [line, tip] = row();
  assert.match(line, /Tour Pokémon · 再打 5 场可再试 · 14 天内没有\[fog\]$/); assert.match(tip, /14 天内条件不满足/);
  team(false);
  [line, tip] = row();
  assert.equal(line, 'Tour Pokémon · 要带94 · 14 天内没有[fog]'); assert.match(tip, /14 天内条件不满足 · 再打 5 场可再试 · /);
  // Days off: by its day of the week, from a week on by its date, past 14 days not at all
  const inDays = (n) => { const d = new Date(g.run('gameNow()')); d.setDate(d.getDate() + n); d.setHours(12, 0, 0, 0); return new Date(Math.ceil(d / H) * H); };
  const said = (n, l) => { g.run(`lang = ${JSON.stringify(l)}`); sky('sun', [{ at: slot - H, key: 'sun' }, { at: +inDays(n), key: 'fog' }]); return row()[0]; };
  const hm = (n) => inDays(n).toTimeString().slice(0, 5);
  assert.equal(said(1, 'zh'), `Tour Pokémon · 要带94 · 明天 ${hm(1)}[fog]`);
  assert.equal(said(3, 'zh'), `Tour Pokémon · 要带94 · ${inDays(3).toLocaleDateString('zh-CN', { weekday: 'short' })} ${hm(3)}[fog]`);
  assert.equal(said(9, 'zh'), `Tour Pokémon · 要带94 · ${inDays(9).getMonth() + 1} 月 ${inDays(9).getDate()} 日 ${hm(9)}[fog]`);
  assert.equal(said(9, 'en'), `Tour Pokémon · bring 94 · ${inDays(9).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${hm(9)}[fog]`);
  assert.equal(said(16, 'zh'), 'Tour Pokémon · 要带94 · 14 天内没有[fog]');
  // The queue's own forecast looks as far, with the team it takes
  team(true); said(3, 'zh');
  assert.equal(soonest().at, +inDays(3));
  team(false);
  // Fog now: only the team is missing
  sky('fog', [{ at: slot - H, key: 'fog' }]); g.state.stats.battles = 130;
  assert.equal(row()[0], 'Tour Pokémon · 要带94 · 现在[fog]');
  assert.equal(g.run('queuePlan(true).pick'), null);
  team(true);
  assert.equal(g.run('queuePlan(true).pick?.gem'), 'gengarite');
  // A spot that asks for no weather names the team alone
  delete spot.when; team(false);
  assert.equal(row()[0], 'Tour Pokémon · 要带94');
  assert.deepEqual(g.touched, []);
});
test('queue Mega Stone at an item spot: tried in its chapter while the team holds what it lists, each run played until the next one built tries; one found is picked up', () => {
  const g = spotGame();
  g.ns.Game.fixedRoll = () => 0.5;
  assert.equal(g.run('enqueueStone("gengarite")'), true);
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')), [{ id: 70941, reg: 'kanto', gem: 'gengarite' }]);
  assert.equal(g.run('JSON.stringify(queuePlan(true).pick)'), JSON.stringify({ id: 70941, reg: 'kanto', ch: 1, ph: null, zone: null, chance: 1, gem: 'gengarite' }));
  assert.match(stoneRowOf(g, 'gengarite'), /<small class="cc-wrap cc-hunt"><span class="cc-part"><i data-ico="play"><\/i>/);
  g.run('tick()'); assert.match(g.frames.at(-1), /正在刷gengarite · /);
  g.fire(); assert.deepEqual(g.calls, [['go', 1]]);
  // 5 battles to go: the next run built tries once the 5th battle after this step has started
  g.adv.nodes = [{ type: 'wild', name: 'Tour Pokémon', bg: 'cave' }, { type: 'heal' }, { type: 'wild' }, { type: 'trainer' }, { type: 'item' }, { type: 'wild' }, { type: 'trainer' }, { type: 'gym' }, { type: 'trainer' }];
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(runInfo(new Set([70941])).hits)')), [[], [], [], [], [], [], [], [70941], []]);
  g.state.stats.battles = 113; g.adv.node = 6; g.run('lastSwitch = 0; tick()'); assert.equal(g.timers.size, 0);
  // All 15 started: the next run tries, so it replays at once
  g.state.stats.battles = 115; g.adv.node = 8;
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(runInfo(new Set([70941])).hits)')).flat(), []);
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls.at(-1), ['restart', 1]);
  // Without Gengar in the team no run tries: nothing to farm, and the row says what the team needs; with the chance
  // rising past a run of tries without it, every roll of 0.5 still finds it in the end, 129 tries on
  g.state.team = [];
  assert.equal(g.run('queuePlan(true).pick'), null);
  assert.match(words(stoneRowOf(g, 'gengarite')), / Tour Pokémon · 要带94 再试 129 次就有$/);
  // Found by a try: it waits on its step whatever the team, and a run is played to its item step
  g.state.mega.wait = { gengarite: 0 };
  assert.equal(g.run('queuePlan(true).pick?.ch'), 1);
  assert.match(words(stoneRowOf(g, 'gengarite')), / · 已发现，去拿$/);
  g.adv.nodes = [{ type: 'wild', name: 'Tour Pokémon', bg: 'cave' }, { type: 'item', name: 'Tour Pokémon', find: { gem: 'gengarite' } }, { type: 'trainer' }];
  g.adv.node = 0;
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(runInfo(new Set([70941])).hits)')), [[], [70941], []]);
  // Picked up: the entry is done
  Object.assign(g.state.mega, { wait: {}, g: { gengarite: [1, 0] } });
  g.run('checkCatch()'); assert.equal(g.run('pendingQueue().length'), 0);
  assert.deepEqual(g.touched, []);
});
test('queue Mega Stone at an item spot: between tries the queue hunts what comes after it, and goes back once that run is through with it and the battles are in', () => {
  const g = spotGame();
  // The 3rd try from count 4 finds it; Pidgey, queued after it, only on Route 9 in chapter 0
  g.ns.Game.fixedRoll = (key, n, k = 0) => (key === 'spot:gengarite' && n === 6 && k === 0 ? 0.005 : 0.5);
  g.ns.Adventure.zonePool = (node) => (node.name === 'Route 9' ? [{ id: 16, on: true, pct: 0.5 }] : []);
  g.run('spotCache.stamp = ""; enqueueStone("gengarite"); queue.push({ id: 16, reg: "kanto" }); saveQueue()');
  // At the Tower with 5 battles still to start before a run tries again: Pidgey goes first, and the stone's row says why
  g.adv.chapter = 1;
  assert.deepEqual([g.run('stoneDue()'), g.run('moveMode()'), g.run('queuePlan().pick?.ch')], [false, 'queue', 0]);
  assert.match(words(stoneRowOf(g, 'gengarite')), / · 再打 5 场可再试 再试 3 次就有$/);
  g.run('lastSwitch = 0; tick()'); g.fire(); assert.deepEqual(g.calls.at(-1), ['go', 0]);
  // Its run there meets Pidgey on the second step; all 15 battles in before it, the run is played out to it first
  Object.assign(g.adv, { chapter: 0, node: 0, nodes: [{ type: 'trainer' }, { type: 'wild', name: 'Route 9', bg: 'grass' }, ...Array.from({ length: 6 }, () => ({ type: 'trainer' }))] });
  g.state.stats.battles = 115;
  assert.equal(g.run('stoneDue()'), false);
  g.run('lastSwitch = 0; tick()'); assert.equal(g.timers.size, 0);
  // Through with it: the stone goes next, rather than another run here
  g.adv.node = 7; g.run('tick()'); assert.equal(g.timers.size, 0);
  assert.deepEqual([g.run('stoneDue()'), g.run('moveMode()')], [true, 'stones']);
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls.at(-1), ['go', 1]);
  // The run built at the Tower tries, as the game counts it: Pidgey goes first again
  Object.assign(g.adv, { chapter: 1, node: 0 });
  Object.assign(g.state.mega, { q: { gengarite: 5 }, qb: { gengarite: 115 } });
  assert.deepEqual([g.run('stoneDue()'), g.run('moveMode()')], [false, 'queue']);
  g.run('lastSwitch = 0; tick()'); g.fire(); assert.deepEqual(g.calls.at(-1), ['go', 0]);
  assert.deepEqual(g.touched, []);
});
test('queue Mega Stone: while a berry rules its family out, it waits for the berry to end, at the place met most once it does', () => {
  const g = stoneGame();
  const now = Date.now();
  g.ns.Game.time = g.ns.Game.now = () => now;
  g.ns.Game.tierOf = (id) => ({ key: id === 16 ? 'common' : 'rare' });
  g.ns.CONFIG.BUFF_BERRIES.cheri = { family: 'rare', mult: 1, only: 'common' };
  g.state.buffs.rare = { key: 'cheri', until: now + 600000 };
  g.phase('night'); g.ns.DAYTIME.indexAt = () => 2;
  // Night, when both routes drop it, but Cheri leaves only Pidgey there: off on both, for the berry alone
  assert.equal(g.run('queuePlan(true).pick'), null);
  assert.equal(g.run('stoneSpots("charizardite-x", "kanto").map((s) => [s.ch, s.on, [...s.when].join(), s.held].join(":")).join(" ")'), '0:false::cheri 1:false::cheri');
  // Back as the berry ends, not at the next hour, on Route 3, where Charmander comes most
  assert.deepEqual(JSON.parse(g.run('JSON.stringify((({ at, spot }) => ({ at, ch: spot.ch }))(entryNext(queue[0], stoneSpots("charizardite-x", "kanto"))))')), { at: now + 600000, ch: 1 });
  // The berry over, the stone is farmed there at once
  g.state.buffs.rare.until = now - 1;
  assert.equal(g.run('queuePlan(true).pick?.ch'), 1);
  assert.deepEqual(g.touched, []);
});
test('queue: Pokémon and Mega Stones share one order: a stone below a Pokémon to catch waits and moved above it comes first; a run is played out past the steps of both', () => {
  const g = stoneGame({ queued: false });
  // Pidgey on a meadow early in chapter 1; Charmander, of Charizardite's family, on Route 3 later in it
  const pool = g.ns.Adventure.zonePool;
  g.ns.Adventure.zonePool = (node, ...rest) => (node.name === 'Meadow' ? [{ id: 16, on: true, pct: 0.5 }]
    : /^Route [39]$/.test(node.name) ? [{ id: 4, on: true, pct: node.name === 'Route 3' ? 0.5 : 0.2 }] : pool(node, ...rest));
  g.ns.STORY.CHAPTERS[1].steps.unshift({ kind: 'route', name: 'Meadow', bg: 'grass', wild: 2 });
  g.phase('night'); g.adv.chapter = 1;
  g.run('spotCache.stamp = ""; queue = [{ id: 16, reg: "kanto" }]; saveQueue(); enqueueStone("charizardite-x")');
  assert.deepEqual([g.run('queuePlan().pick?.ch'), g.run('queuePlan(true).pick?.ch')], [1, 1]);
  assert.deepEqual([g.run('stoneDue()'), g.run('moveMode()')], [false, 'queue']);
  // The run: the meadow first, Route 3 two steps on
  g.adv.nodes = [{ type: 'wild', name: 'Meadow', bg: 'grass' }, { type: 'trainer' }, { type: 'wild', name: 'Route 3', bg: 'grass' }, ...Array.from({ length: 4 }, () => ({ type: 'trainer' }))];
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(runInfo(queueTargetsHere(1)).hits)')), [[16], [], [70061], [], [], [], []]);
  // Hunting Pidgey, the run still goes on to Route 3 (and its two extra steps) before it replays
  g.adv.node = 3; g.run('lastSwitch = 0; tick()'); assert.equal(g.timers.size, 0);
  g.adv.node = 5; g.run('tick()'); g.fire(); assert.deepEqual(g.calls.at(-1), ['restart', 1]);
  // The stone moved above Pidgey comes first
  g.run('queue = [queue[1], queue[0]]; saveQueue()');
  assert.deepEqual([g.run('stoneDue()'), g.run('moveMode()')], [true, 'stones']);
  assert.deepEqual(g.touched, []);
});
test('Pokédex: Furfrou trims name each taste once in the panel language; Zygarde Cells count what is held now', () => {
  const g = dexGame();
  g.ns.CONFIG.FURFROU_TRIMS = { spe: { atk: 67601, spd: 67601, def: 67604 } };
  g.run('(x) => { NS = { ...NS, ...x }; }')({
    Tastes: { LIKES: () => ({ spe: 'Aime le Sucré' }), FLAVOR: () => ({ atk: 'Épicé', spd: 'Amer' }) },
    LegendZones: { get: id => (id === 718 ? { id: 718, cond: { kind: 'all', list: [{ kind: 'owns', ids: [716, 717] }, { kind: 'items', item: 'zygarde-cell', need: 100 }] } } : null) },
  });
  assert.equal(g.run('howText(howOf(67601).filter(h => h.k === "trim"))'), '多丽米亚的造型随口味变化 · 最喜欢的口味：甜 · 讨厌的口味：辣或苦');
  g.run('lang = "en"');
  assert.equal(g.run('howText(howOf(67601).filter(h => h.k === "trim"))'), 'Furfrou’s trim follows its tastes · favorite flavor: Sweet · disliked flavor: Spicy or Bitter');
  g.run('lang = "zh"');
  // The game's own checks: Game.keyHeld for Cells, Game.owns for Xerneas and Yveltal held now (not the Pokédex record)
  g.ns.CONFIG.CELLS = { item: 'zygarde-cell', need: 100, region: 'kanto', owns: [716, 717] };
  const owned = new Set([716, 717]);
  Object.assign(g.ns.Game, { keyHeld: k => (k === 'zygarde-cell' ? 42 : 0), owns: id => owned.has(id) });
  const cells = () => g.run('JSON.stringify(howOf(718).filter(h => h.k === "cells").map(h => [h.have, h.done, h.locked]))');
  assert.equal(cells(), '[[42,false,false]]');
  assert.match(g.run('howText(howOf(718).filter(h => h.k === "cells"))'), /42\/100/);
  owned.delete(717); assert.equal(cells(), '[[42,false,true]]');
});
test('Pokédex: a Vivillon pattern of another part of the world comes only by trade; one of yours says its share, and plain Vivillon lists yours', () => {
  const g = dexGame();
  Object.assign(g.ns.FORMS, { baseOf: id => (id > 66600 && id < 66620 ? 666 : id), vivillonPool: () => [666, 66602, 66609], vivillonTier: id => [666, 66602, 66609].indexOf(id) });
  g.run(`NS = { ...NS, Raids: { RAID_FORMS: { 666: [66604, 66613] } } }`);
  assert.deepEqual(JSON.parse(g.run('JSON.stringify([vivOf(66601), vivOf(66602), vivOf(66604), vivOf(25)])')),
    [{ local: false, away: true, tier: null, share: null }, { local: true, away: false, tier: 1, share: 0.3 }, { raid: true, away: true }, null]);
  assert.deepEqual(Array.from(g.run('[noHunt(66601), noHunt(66602)]')), [true, false]);
  assert.deepEqual(Array.from(g.run('howOf(66601).map(h => h.k)')), ['vivAway']);
  assert.deepEqual(Array.from(g.run('howOf(66604).map(h => h.k)')), ['raidForm']);
  assert.equal(g.run('dexSource(66601, false).add'), null);
  // The raid's line names the pattern it shows that day
  assert.equal(g.run('howText(howOf(66604))'), '异色团体战（活动页）· 当天首领是66604时 · 尚未解锁');
  // Mainland China's part of the world: two patterns a tier, plain Vivillon (the Meadow Pattern) not among them. Spewpa
  // never evolves into it there, so it has no evolution line, and it lists the patterns that part of the world gives
  const china = [66603, 66616, 66605, 66619, 66615, 66608];
  Object.assign(g.ns.FORMS, { vivillonPool: () => china, vivillonTier: id => Math.floor(china.indexOf(id) / 2),
    LIST: [[66603, 'Elegant'], [66616, 'Sandstorm'], [66605, 'Garden'], [66619, 'Tundra'], [66615, 'River'], [66608, 'Jungle']].map(([id, form]) => ({ id, base: 666, form })) });
  g.ns.Game.PREVO = { 666: { from: 665, level: 12 } };
  assert.equal(g.run('howText(howOf(66605))'), '你所在地区的花纹 · 野生遇到或由665进化时，15% 抽到这种（少见）');
  assert.equal(g.run('howText(howOf(666))'), '其他地区的花纹 · 只能交换获得； 你所在地区的花纹，野生遇到或由665进化时：Elegant、Sandstorm 各 30% · Garden、Tundra 各 15% · River、Jungle 各 5%');
});
test('hunt limits: the queue, its search and shiny targets refuse a form no wild battle gives, as the Pokédex does, and never swap in a lower form', () => {
  const g = dexGame(); g.run('tick = () => {}; catchChance = () => 0.5');
  // Here Vivillon's own Meadow pattern (666) is another part of the world's; Scatterbug's line is stood in for by 1
  Object.assign(g.ns.FORMS, { baseOf: id => (id > 66600 && id < 66620 ? 666 : id), vivillonPool: () => [66602, 66609], vivillonTier: id => [66602, 66609].indexOf(id) });
  g.ns.Game.PREVO = { 666: { from: 1, level: 12 }, 66601: { from: 1, level: 12 }, 66602: { from: 1, level: 12 } };
  assert.deepEqual(Array.from(g.run('[noHunt(666), noHunt(66601), noHunt(66602)]')), [true, true, false]);
  const before = g.values.get('cc-queue');
  assert.equal(g.run('enqueue([666, 66601])'), 0); assert.equal(g.values.get('cc-queue'), before);
  assert.equal(g.run('dexSource(666, false).add'), null);
  // A local pattern still queues the lower form that evolves into it
  assert.equal(g.run('enqueue([66602])'), 1); assert.deepEqual(Array.from(g.run('queue.map(e => e.id)')), [1]);
  assert.equal(g.run('shinyFormId(666)'), 666);
  g.run('toggleShinyPick(666)'); assert.equal(g.run('shinyPicks.has(666)'), false); assert.equal(g.run('shinyPicks.has(1)'), false);
  // One saved before stays as it is, and still goes when clicked
  g.run('shinyPicks.add(666); normShinyPicks()'); assert.deepEqual(Array.from(g.run('[...shinyPicks]')), [666]);
  g.run('toggleShinyPick(666)'); assert.equal(g.run('shinyPicks.size'), 0);
});
test('Pokédex: bulk addition puts entries in order of place, includes waiting sources and skips unavailable methods', () => {
  const g = dexGame(); g.run('dexScope="open"; dexFilter="missing"; enqueue([333])');
  g.run('enqueue(dexEntries().filter(r => r.add != null && !r.queued).map(r => r.add))');
  // Kanto, where you are, comes first; Squirtle waits for rain in the same chapter
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')), [{ id: 1, reg: 'kanto' }, { id: 7, reg: 'kanto' }, { id: 333, reg: 'johto' }]);
  assert.equal(g.run('enqueue([1, 7, 333])'), 0);
  assert.equal(g.run('queuePlan().pick.id'), 1);
  g.catchMon(1, 'kanto'); assert.equal(g.run('queuePlan().pick.id'), 333);
  g.catchMon(333, 'johto'); assert.equal(g.run('queuePlan().pick'), null);
  assert.deepEqual(Array.from(g.run('pendingQueue().map(e => e.id)')), [7]);
});
test('Pokédex: use the game ownership result for Pokémon outside the box and never re-hunt a caught roamer', () => {
  const g = dexGame(); g.run('dexScope="open"; dexFilter="missing"');
  const inDex = g.ns.Game.inDex; g.ns.Game.inDex = id => id === 1 || inDex(id); // e.g. daycare, underground or pending trade
  g.adv.badges.push('Maître Johto'); g.state.roam.caught.push(243);
  assert.equal(g.run('dexEntries().some(r => r.id===1)'), false);
  assert.deepEqual(JSON.parse(g.run('dexFilter="all"; JSON.stringify(dexEntries().filter(r => r.id===1).map(r => [r.owned, r.add]))')), [[true, null]]);
  assert.equal(g.run('dexFilter="missing"; dexEntries().find(r => r.id===243).huntable'), false);
  g.run('enqueue([243])'); assert.equal(g.run('pendingQueue().length'), 0);
});
test('Pokédex: during a separated expedition a species held only on the other side counts as missing where the queue hunts it', () => {
  const g = dexGame(), G = g.ns.Game; g.adv.chapter = 2; g.run('dexScope = "open"');
  // The game's split until Johto's league: what was caught before stays on the Kanto side, as its collection returns it
  g.state.link = { from: 'kanto', to: 'johto', side: 'to' };
  G.groupOf = (reg) => (reg === 'johto' ? 'to' : 'from');
  G.collection = (reg) => g.state.mons.filter((m) => G.groupOf(m.reg) === G.groupOf(reg));
  const row = (id) => JSON.parse(g.run(`JSON.stringify(dexEntries().filter(r => r.id === ${id}).map(r => [r.owned, r.status, r.add]))`));
  // Held only in Kanto and met in Johto: missing there, so it is queued and hunted, and not caught on the chapter
  g.catchMon(333, 'kanto');
  assert.deepEqual(row(333), [[false, 'apart', 333]]);
  assert.equal(g.run('caughtHere(333)'), false);
  assert.equal(g.run('enqueue([333])'), 1); assert.equal(g.run('queuePlan().pick.id'), 333);
  // Caught in Johto, the entry is done (the sides are read again after 300 ms)
  g.catchMon(333, 'johto'); g.run('sideHeld.at = 0');
  assert.equal(g.run('pendingQueue().length'), 0); assert.deepEqual(row(333), [[true, 'owned', null]]);
  // The side is the one of the region the queue hunts it in: Bulbasaur, held only in Johto, is hunted in Kanto
  g.catchMon(1, 'johto'); g.run('sideHeld.at = 0');
  assert.deepEqual(row(1), [[false, 'apart', 1]]);
  // Without an expedition every Pokémon counts
  g.state.link = null;
  assert.deepEqual(row(1), [[true, 'owned', null]]);
});
test('Pokédex: its count is the game\'s, registered as its sidebar counts and held now as its Pokédex does, which the status filter follows', () => {
  const g = dexTab(dexGame()), G = g.ns.Game;
  const sum = () => Array.from(g.run('dexHTML()').match(/<span>(.*?)<b class="cc-count">(\d+)<small>\/(\d+)<\/small><\/b><\/span><span class="cc-meta cc-fit">(.*?)<\/span><\/span>/).slice(1), (x) => x.replace(/<[^>]+>/g, ''));
  // Bulbasaur registered and gone, Ivysaur held: the list's size shows once a filter narrows it
  assert.deepEqual(sum(), ['已收录', '2', '7', '已拥有 1']);
  g.run('dexFilter = "missing"'); assert.deepEqual(sum(), ['已收录', '2', '7', '共 6 种 · 已拥有 1']);
  // A separated expedition: those held only on the other side count as the game counts them (Ivysaur, caught in Kanto, too)
  // and the queue still hunts one here
  g.adv.chapter = 2; g.state.link = { from: 'kanto', to: 'johto', side: 'to' };
  G.groupOf = (reg) => (reg === 'johto' ? 'to' : 'from');
  G.collection = (reg) => g.state.mons.filter((m) => G.groupOf(m.reg) === G.groupOf(reg));
  g.catchMon(333, 'kanto');
  g.run('dexFilter = "all"'); assert.deepEqual(sum(), ['已收录', '3', '7', '已拥有 2']);
  assert.deepEqual(JSON.parse(g.run('dexFilter = "owned"; JSON.stringify(dexEntries().map(r => [r.id, r.status, r.add]))')), [[2, 'apart', null], [333, 'apart', 333]]);
  assert.deepEqual(Array.from(g.run('dexFilter = "missing"; dexEntries().map(r => r.id)')), [1, 3, 7, 243, 387]);
});
test("Pokédex: since v0.6.2 a species held only in another form counts as held, as the game's Pokédex has it, and can still be queued", () => {
  const g = dexTab(dexGame(), true), G = g.ns.Game, exact = G.dexState;
  const add = () => g.run('dexFilter = "all"; dexEntries().find(r => r.id === 7).add');
  assert.equal(add(), 7);
  // As the game's dexState has them: a form of Squirtle (7) held, a form of Venusaur (3) once held and gone
  G.dexState = (id) => (id === 7 ? 'caught' : id === 3 ? 'lost' : exact(id));
  // Registered and held now match, so the count says both once
  assert.deepEqual(Array.from(g.run('dexHTML()').match(/<span>(.*?)<b class="cc-count">(\d+)<small>\/(\d+)<\/small><\/b><\/span>(<span class="cc-meta)?/).slice(1)), ['已收录 · 已拥有', '2', '7', undefined]);
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(dexEntries().filter(r => [3, 7].includes(r.id)).map(r => [r.id, r.owned, r.status]))')), [[3, false, 'lost'], [7, false, 'form']]);
  assert.equal(add(), 7);
  assert.match(g.run('dexRowHTML(dexEntries().find(r => r.id === 7))'), /<span class="cc-lack">已有其他形态<\/span>/);
  // At a row's right end one held has its ball; the grey one of one held no more stays behind the name
  const [held, gone] = [2, 3].map((id) => g.run(`dexRowHTML(dexEntries().find(r => r.id === ${id}))`));
  assert.match(held, /<span class="cc-end">(<span class="cc-every".*?<\/small><\/span>)?<span class="cc-own" title="已拥有">/); assert.doesNotMatch(held, /cc-qadd/);
  assert.match(gone, /<\/span><span class="cc-own cc-lost" title="曾有现缺">.*<\/b>/); assert.doesNotMatch(gone, /cc-end/);
  assert.deepEqual(Array.from(g.run('dexFilter = "owned"; dexEntries().map(r => r.id)')), [2, 7]);
  assert.deepEqual(Array.from(g.run('dexFilter = "lost"; dexEntries().map(r => r.id)')), [1, 3]);
  assert.deepEqual(Array.from(g.run('dexFilter = "never"; dexEntries().map(r => r.id)')), [243, 333, 387]);
});
// Caterpie (10) -> Metapod (11, Lv 7) -> Butterfree (12, Lv 10); Pichu (172) -> Pikachu (25) -> Raichu (26) need items.
// Kanto's cave gives Caterpie, a rare wild Metapod and Pikachu; Pichu comes only from Johto.
function evoGame() {
  const g = dexGame(); g.run('dexScope = "open"; dexFilter = "missing"');
  g.ns.Game.DEX = { 10: {}, 11: {}, 12: {}, 25: {}, 26: {}, 172: {} };
  g.ns.Game.PREVO = {
    11: { from: 10, to: 11, level: 7 }, 12: { from: 11, to: 12, level: 10 },
    25: { from: 172, to: 25, item: 'soothe-bell' }, 26: { from: 25, to: 26, item: 'thunder-stone' },
  };
  g.ns.Adventure.zonePool = node => node.name === 'Cave'
    ? [{ id: 10, on: true, pct: 0.6 }, { id: 11, on: true, pct: 0.05 }, { id: 25, on: true, pct: 0.3 }]
    : [{ id: 172, on: true, pct: 0.2 }];
  g.run('NS = { ...NS, POKEDEX: Object.keys(NS.Game.DEX).map(id => ({ id: +id })) }; spotCache.stamp = ""');
  return g;
}
test('Pokédex: level-up forms queue their lowest huntable form; item forms only when they have no source', () => {
  const g = evoGame();
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(dexEntries().map(r => [r.id, r.add]))')), [[10, 10], [11, 10], [12, 10], [25, 25], [26, 25], [172, 172]]);
  g.run('enqueue(dexEntries().filter(r => r.add != null && !r.queued).map(r => r.add))');
  assert.deepEqual(Array.from(g.run('queue.map(e => e.id)')), [10, 25, 172]);
  // The lower form stays queued: evolving it away makes the queue catch another
  g.catchMon(10, 'kanto'); assert.equal(g.run('queuePlan().pick.id'), 25);
  g.state.mons = g.state.mons.filter(m => m.id !== 10); g.catchMon(11, 'kanto');
  assert.equal(g.run('queuePlan().pick.id'), 10);
});
test('queue: adding takes the lower form an entry evolves from, keeps catchable item forms, and puts them in order of place', () => {
  const g = evoGame(); g.catchMon(12, 'kanto');
  // Metapod levels up from Caterpie; Raichu has no source, so it takes Pikachu, which keeps its own over Pichu's item
  assert.equal(g.run('enqueue([172, 11, 26, 25])'), 3);
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')), [{ id: 10, reg: 'kanto' }, { id: 25, reg: 'kanto' }, { id: 172, reg: 'johto' }]);
  // A caught form is its own queue form; held, it has nothing to hunt, so nothing is added
  assert.equal(g.run('queueId(12)'), 12);
  assert.equal(g.run('enqueue([12])'), 0);
});
test('Pokédex: with a lower form held, a species never met in the wild has nothing to queue; one met is queued as itself', () => {
  const g = evoGame(); g.catchMon(10, 'kanto');
  // Caterpie is held: Butterfree only evolves from it, Metapod is also wild; nothing of Pikachu's line is held
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(dexEntries().map(r => [r.id, r.add]))')), [[11, 11], [12, null], [25, 25], [26, 25], [172, 172]]);
  assert.equal(g.run('dexEntries().find(r => r.id === 12).held'), 10);
  assert.equal(g.run('enqueue([12])'), 0);
  assert.equal(g.run('enqueue([11, 26])'), 2);
  assert.deepEqual(Array.from(g.run('queue.map(e => e.id)')), [11, 25]);
});

test('queue: names the waiting entry due next from the game weather forecast', () => {
  const g = game({ queueMode: true, stored: { 'cc-queue': JSON.stringify([{ id: 60, reg: 'unova' }]) } });
  const next = (Math.floor(Date.now() / 3600e3) + 1) * 3600e3;
  g.ns.Adventure.zonePool = node => (node.name === 'Cave' ? [{ id: 60, on: false, when: ['rain'], pct: 0.1 }] : []);
  g.ns.WEATHER.hours = () => [{ at: next - 3600e3, key: 'sun' }, { at: next, key: 'rain' }];
  g.run('tick()'); assert.match(g.frames.at(-1), /60预计 (明天 )?\d\d:00 起能抓/);
});
test('a step of another chapter is indoors by its own scene, not by the chapter you are in', () => {
  const g = game({ more: () => ({ SCENES: {} }) }), D = g.ns.DAYTIME, W = g.ns.WEATHER;
  // As the game: a scene is looked up among those of the chapter given, else of the one you are in, 0 here, whose Cave is
  // indoors; chapter 1's is open to the sky. No weather indoors
  g.ns.SCENES.resolve = (x, ch = g.state.adv.chapter) => (x.name === 'Cave' ? { indoor: ch !== 1 } : null);
  D.indoorNode = (n) => (typeof n.indoor === 'boolean' ? n.indoor : g.ns.SCENES.resolve(n)?.indoor ?? n.bg === 'gym');
  W.current = (n) => (D.indoorNode(n) ? null : 'rain');
  W.hours = (n) => [{ at: 0, key: W.current(n) }];
  g.ns.Adventure.zonePool = (n) => [{ id: D.indoorNode(n) ? 1 : 60, on: true, pct: 10 }];
  const at = (ch, step) => {
    const s = JSON.stringify({ kind: 'route', wild: 1, bg: 'cave', ...step });
    return Array.from(g.run(`[indoorStep(${s}, ${ch}), weatherAt(${s}, ${ch}), staticWeather(${ch}, ${s}), stepForecast(${ch}, ${s})[0].key, stepPool(${ch}, [${s}], 0)[0].id, NS.DAYTIME.indoorNode(routeNode(${ch}, { step: ${s}, i: 0, len: 1 }))]`));
  };
  const inside = [true, null, null, null, 1, true], outside = [false, 'rain', 'rain', 'rain', 60, false];
  assert.deepEqual([at(0, { name: 'Cave' }), at(1, { name: 'Cave' })], [inside, outside]);
  // A step that says so itself, and one with no scene, which the game judges by its background
  assert.deepEqual([at(2, { name: 'Tower', indoor: true }), at(2, { name: 'Hall', bg: 'gym' }), at(2, { name: 'Road' })], [inside, inside, outside]);
});
test('weather forecast: kept for the hour, but asked for again once a roaming berry is eaten or its side changes, as it has a chapter\'s Mega Raid stay longer', () => {
  const g = game(), H = 3600e3, hour = Math.floor(Date.now() / H) * H;
  let asked = 0;
  g.ns.Game.time = () => hour + 60e3;
  // The raid's storm goes on into the next hour only while the berry works there
  g.ns.WEATHER.hours = () => { asked++; const b = g.state.buffs.roam; return [{ at: hour, key: 'storm' }, { at: hour + H, key: b && !(b.side === 'from' && g.state.link?.side === 'to') ? 'storm' : 'sun' }]; };
  const next = () => g.run(`stepForecast(0, { kind: 'route', name: 'Cave' })[1].key`);
  assert.deepEqual([next(), next(), asked], ['sun', 'sun', 1]);
  g.state.buffs.roam = { key: 'rowap', at: hour, until: hour + H, side: 'from' };
  assert.deepEqual([next(), next(), asked], ['storm', 'storm', 2]);
  g.state.link = { side: 'to' };
  assert.deepEqual([next(), asked], ['sun', 3]);
});
test('queue: the first chapter stays day until it is cleared, so a night entry there gets no time', () => {
  const g = game({ queueMode: true, stored: { 'cc-queue': JSON.stringify([{ id: 43, reg: 'unova' }]) } });
  const hour = d => d.getHours();
  Object.assign(g.ns.DAYTIME, { PHASES: [{ key: 'morning', from: 8 }, { key: 'day', from: 10 }, { key: 'night', from: 20 }],
    indexAt: d => (hour(d) >= 20 || hour(d) < 8 ? 2 : hour(d) >= 10 ? 1 : 0) });
  g.ns.Adventure.zonePool = node => (node.name === 'Cave' ? [{ id: 43, on: false, when: ['night'], pct: 0.2 }] : []);
  g.ns.STORY.CHAPTERS[0].day = true; g.adv.unlocked = 0;
  assert.equal(g.run('soonest(queuePlan())'), null);
  g.adv.unlocked = 1;
  assert.equal(g.run('soonest(queuePlan()).id'), 43);
  g.ns.DAYTIME.forced = 'day'; g.run('nextCache.stamp = ""');
  assert.equal(g.run('soonest(queuePlan())'), null);
});
test('a low-tide room is out until low tide', () => {
  const g = game({ queueMode: true, stored: { 'cc-queue': JSON.stringify([{ id: 363, reg: 'unova' }]) } });
  let low = false; g.ns.STORY.lowTide = () => low;
  g.ns.STORY.CHAPTERS[1].steps = [{ kind: 'route', name: 'Ice Room', bg: 'ice', tide: 'low', wild: 2, species: [363] }];
  assert.equal(g.run('chapterSpecies(1).find(s=>s.id===363).when.has("tide-low")'), true);
  assert.equal(g.run('queuePlan().pick'), null);
  low = true; g.run('spotCache.stamp = ""');
  assert.equal(g.run('queuePlan().pick.ch'), 1);
});

// Fixed encounters sit on chapter 1's path, after its cave route
const fixedGame = (id, step) => {
  const g = game({ queueMode: true, stored: { 'cc-queue': JSON.stringify([{ id, reg: 'unova' }]) } });
  g.adv.chapter = 2; g.ns.STORY.CHAPTERS[1].steps.push({ kind: 'static', name: 'Tower', id, ...step });
  return g;
};
test('queue fixed encounter: hunted while its time holds; items it costs and catches it wants first wait without a forecast', () => {
  const g = fixedGame(442, { night: true, needs: 'soul', needN: 108, caught: [92], once: 'spiritomb' });
  let souls = 37; g.ns.Game.itemCount = k => (k === 'soul' ? souls : 0);
  assert.equal(g.run('queuePlan().pick'), null);
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(spotIndex("unova").get(442)[0].req)')), [{ item: 'soul', have: 37, need: 108 }, { caught: [92], have: 0, need: 1 }]);
  assert.equal(g.run('soonest(queuePlan())'), null);
  souls = 108; g.state.dex[92] = { regs: {} }; g.run('spotCache.stamp = ""');
  assert.equal(g.run('queuePlan().pick'), null); assert.equal(g.run('[...spotIndex("unova").get(442)[0].when].join()'), 'night');
  g.phase('night'); g.run('spotCache.stamp = ""');
  assert.equal(g.run('queuePlan().pick.ch'), 1);
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 1]]);
  // The run holds it after the cave: replay only once the run passes it and the extra steps
  g.adv.nodes = [{ type: 'wild', name: 'Cave', bg: 'cave', species: [1] }, { type: 'static', id: 442 }, { type: 'trainer' }, { type: 'trainer' }, { type: 'trainer' }];
  g.adv.node = 3; g.run('lastSwitch = 0; tick()'); assert.equal(g.timers.size, 0);
  g.adv.node = 4; g.run('tick()'); g.fire(); assert.deepEqual(g.calls.at(-1), ['restart', 1]);
  g.adv.gifts = { spiritomb: true }; g.catchMon(442); g.adv.node = 2; g.run('spotCache.stamp = ""');
  assert.equal(g.run('spotIndex("unova").has(442)'), false);
});
test('fixed encounter: a spirit battle and a shiny one-off are never sources or targets', () => {
  const g = fixedGame(105, { spirit: true, reward: { choices: [104] } });
  g.ns.STORY.CHAPTERS[1].steps.push({ kind: 'static', name: 'Lake', id: 130, shiny: true, once: 'red-gyarados' });
  assert.equal(g.run('spotIndex("unova").has(105) || spotIndex("unova").has(130)'), false);
  assert.equal(g.run('chapterSpecies(1).some(s => s.id === 105 || s.id === 130)'), false);
  assert.deepEqual(Array.from(g.run('poolOfNode({ type: "static", id: 105, spirit: true }, 1)')), []);
});
test('queue fixed encounter: its weather comes from its own climate, and its chance per run lengthens the miss guard', () => {
  const g = fixedGame(47904, { climate: { storm: 3 }, skies: ['storm'], chance: 0.25 });
  g.ns.WEATHER.current = node => (node.climate?.storm ? 'storm' : 'sun');
  assert.equal(g.run('queuePlan().pick.chance'), 0.25);
  assert.equal(g.run('chapterSpecies(1).find(s => s.id === 47904).on'), true);
  g.adv.chapter = 1; g.adv.nodes = [{ type: 'wild', name: 'Cave', bg: 'cave', species: [1] }];
  for (let i = 0; i < 17; i++) { g.run('tick()'); g.fire(); }
  assert.equal(g.calls.length, 17); assert.equal(g.run('skipUntil.size'), 0);
  g.run('tick()'); g.fire();
  assert.equal(g.calls.length, 17); assert.equal(g.run('skipUntil.size'), 1);
});

for (const condition of ['night', 'weather', 'prerequisite']) {
  for (const queueMode of [false, true]) test(`generated fixed encounter: ${condition} ending does not abandon the pending fight (${queueMode ? 'queue' : 'chapter'})`, () => {
    const step = condition === 'night' ? { night: true } : condition === 'weather' ? { skies: ['rain'] } : { needs: 'soul', needN: 108 };
    const g = fixedGame(442, step);
    let weather = 'rain', souls = 108;
    g.ns.WEATHER.current = () => weather; g.ns.Game.itemCount = () => souls; g.phase('night');
    g.adv.chapter = 1;
    g.adv.nodes = [{ type: 'trainer' }, { type: 'trainer' }, { type: 'trainer' }, { type: 'static', id: 442 }, { type: 'trainer' }];
    g.adv.node = 2;
    g.run('queue.push({ id: 333, reg: "unova" }); picks = new Set([442])');
    if (!queueMode) g.run('qauto = false; auto = true');
    assert.equal(g.run('queuePlan().pick.id'), 442);
    g.phase('day'); weather = 'sun'; souls = 0;
    assert.equal(g.run('chapterSpecies(1).find(s => s.id === 442)?.on'), true);
    assert.equal(g.run('spotIndex("unova").get(442).some(s => s.ch === 1 && s.on)'), true);
    assert.equal(g.run('queuePlan().pick.id'), 442);
    assert.equal(g.run('queueTargetsIn(queuePlan(), 1).has(442)'), true);
    g.run('tick()'); assert.equal(g.timers.size, 0); assert.deepEqual(g.calls, []);
    g.adv.node = 3;
    assert.equal(g.run('queueTargetsIn(queuePlan(), 1).has(442)'), true);
    g.run('tick()'); assert.equal(g.timers.size, 0);
    g.adv.node = 4;
    assert.equal(g.run('chapterSpecies(1).some(s => s.id === 442 && s.on)'), false);
    assert.equal(g.run('queueTargetsIn(queuePlan(), 1).has(442)'), false);
    assert.notEqual(g.run('queuePlan().pick?.id'), 442);
  });
  test(`generated fixed encounter: a new run drops the expired ${condition} source`, () => {
    const g = fixedGame(442, condition === 'night' ? { night: true } : condition === 'weather' ? { skies: ['rain'] } : { needs: 'soul', needN: 108 });
    g.ns.Game.itemCount = () => 0; g.ns.WEATHER.current = () => 'sun';
    g.adv.chapter = 1; g.adv.nodes = [{ type: 'static', id: 442 }];
    assert.equal(g.run('queuePlan().pick.id'), 442);
    g.adv.nodes = [{ type: 'trainer' }]; // Only the generated run changes, not its chapter or node index.
    assert.equal(g.run('chapterSpecies(1).some(s => s.id === 442 && s.on)'), false);
    assert.equal(g.run('queueTargetsIn(queuePlan(), 1).has(442)'), false);
    assert.equal(g.run('queuePlan().pick'), null);
  });
}
test('generated fixed encounter: special adventures, spirits and shiny battles do not create hunt sources', () => {
  for (const special of [null, 'event', 'zone', 'league', 'tower']) {
    const g = fixedGame(442, { night: true }); g.adv.chapter = 1;
    g.adv.nodes = [{ type: 'static', id: 105, spirit: true }, { type: 'static', id: 130, shiny: true }];
    if (special) { g.adv[special] = {}; g.adv.nodes.push({ type: 'static', id: 442 }); }
    assert.equal(g.run('chapterSpecies(1).some(s => [105, 130, 442].includes(s.id) && s.on)'), false);
    assert.equal(g.run('queuePlan().pick'), null);
  }
});
test('fixed encounter: requirements use the destination split wallet and restore the active wallet', () => {
  const g = regionGame([{ id: 442, reg: 'kanto' }]);
  g.ns.STORY.CHAPTERS[1].steps.push({ kind: 'static', name: 'Tower', id: 442, needs: 'soul', needN: 108 });
  const wallets = { mainland: { soul: 37 }, islands: { soul: 108 } };
  g.state.items = wallets.islands;
  const reads = [];
  g.ns.Game.groupOf = reg => reg === 'kanto' ? 'mainland' : 'islands';
  g.ns.Game.withWallet = (group, fn) => {
    const active = g.state.items; g.state.items = wallets[group];
    try { return fn(); } finally { g.state.items = active; }
  };
  g.ns.Game.itemCount = item => { reads.push(g.state.items); return g.state.items[item] || 0; };
  assert.equal(g.run('queuePlan().pick'), null);
  assert.equal(g.run('spotIndex("kanto").get(442)[0].req[0].have'), 37);
  assert.ok(reads.length > 0); assert.ok(reads.every(wallet => wallet === wallets.mainland));
  assert.strictEqual(g.state.items, wallets.islands);
  wallets.mainland.soul = 108; wallets.islands.soul = 0; g.run('spotCache.stamp = ""');
  assert.equal(g.run('queuePlan().pick.ch'), 1);
  assert.strictEqual(g.state.items, wallets.islands);
  assert.deepEqual(wallets, { mainland: { soul: 108 }, islands: { soul: 0 } });
  assert.deepEqual(g.calls, []);
});

// Legend zones: 144 alone, 386 with a weekly form. The fight call builds a zone record the game keeps while it
// repeats the zone; a chapter call leaves it.
function zoneGame(ids, { state = 'open', foe = null, stored = {} } = {}) {
  const zones = { 144: { id: 144, zone: 'Seafoam', region: 'unova', level: 50 }, 386: { id: 386, zone: 'Birth Island', region: 'unova', level: 80, forms: [386, 38601] } };
  const lz = { state }, week = '2026-12-07';
  const g = game({ queueMode: true, stored: { 'cc-queue': JSON.stringify(ids.map(id => ({ id, reg: 'unova' }))), ...stored }, more: () => ({ LegendZones: {
    zoneOf: id => Object.values(zones).find(z => z.id === id || z.forms?.includes(id)), get: id => zones[id],
    state: () => lz.state, foe: z => (z.forms ? g.state.aurora?.id ?? z.id : z.id), moon: () => 'wax',
    whenText: () => 'Opens at night', progress: () => ({ text: 'Catch every Ice-type Pokémon', have: 1, need: 4 }),
  }, Tower: { weekKey: () => week } }) });
  // The week's form the game drew, as its save keeps it; and its sandbox, the save swapped while it reads
  if (foe != null) g.state.aurora = { week, id: foe };
  const G = g.ns.Game;
  G.sandbox = (s, fn) => { const real = G.S; G.S = s; try { return fn(); } finally { G.S = real; } };
  const enter = kind => id => {
    g.calls.push([kind, id]);
    if (lz.state !== 'open') return false;
    g.adv.zone = { id, foe: g.ns.LegendZones.foe(zones[id]), level: zones[id].level, back: g.adv.chapter };
    g.adv.nodes = [{ type: 'wild', way: true }, { type: 'static', id: g.adv.zone.foe, zone: id }]; g.adv.node = 0;
    return true;
  };
  g.ns.Screens.adventure.goZone = enter('zone'); g.ns.Adventure.startZone = enter('startZone');
  g.adv.chapter = 2;
  return Object.assign(g, { lz, week, lose: () => { g.adv.nodes = [...g.adv.nodes]; g.run('tick()'); } });
}
test('queue legend zone: goes in through the fight call only while the game calls it open', () => {
  for (const state of ['locked', 'closed', 'sealed']) {
    const g = zoneGame([144], { state }); g.run('tick()');
    assert.equal(g.timers.size, 0); assert.deepEqual(g.calls, []);
    // Only a time window opens by itself; an inscription or a condition waits for you
    assert.equal(g.run('soonest(queuePlan())?.id ?? null'), state === 'closed' ? 144 : null);
  }
  for (const screen of ['adventure', 'dex']) {
    const g = zoneGame([144]); g.ns.App.current = screen;
    g.run('tick()'); assert.match(g.frames.at(-1), /去传说区域抓144/);
    g.fire(); assert.deepEqual(g.calls, [[screen === 'adventure' ? 'zone' : 'startZone', 144]]);
    g.run('tick()'); assert.match(g.frames.at(-1), /游戏会一直重打到抓到144/); assert.equal(g.timers.size, 0);
  }
});
test('queue legend zone: does not go in with a zone team the game would drop a Pokémon from; with no team found to put in instead it waits the hour, and goes once none would be dropped', () => {
  const g = zoneGame([144]), G = g.ns.Game;
  // The zone's team as you set it: one in the box, one out in the Underground, one the region's rules keep out there
  g.state.mons.push({ uid: 'a', id: 1, level: 50 }, { uid: 'c', id: 4, level: 50 });
  g.state.under = { slots: [{ mons: [{ uid: 'b', id: 7, level: 50 }] }] };
  g.state.eventTeams = { 'zone:144': ['a', 'b', 'c'] };
  let barred = 4;
  G.getMon = (u) => g.state.mons.find((m) => m.uid === u) || null;
  G.can = (m, kind, id) => (kind === 'zone' && id === 144 && m.id === barred ? 'kept out' : null);
  // Battles lists no fight for this zone here, so no team can be worked out to put in: the zone is set aside, its team kept
  g.run('tick()');
  assert.equal(g.timers.size, 0); assert.deepEqual(g.calls, []);
  assert.match(g.frames.at(-1), /144：模拟没有结果，传说区域这一小时不去/);
  assert.match(g.run('zoneStateText(zoneInfo(144), 144)'), /^队伍里的7、4现在上不了场（.+）.+；模拟没有结果，这一小时先不去$/);
  assert.deepEqual(g.state.eventTeams['zone:144'], ['a', 'b', 'c']);
  // Back from the Underground, and let in: the queue goes in, set aside or not
  g.state.mons.push(g.state.under.slots[0].mons.pop()); barred = null;
  g.run('tick()'); g.fire();
  assert.deepEqual(g.calls, [['zone', 144]]);
});
test('queue legend zone: five lost runs in a row go back to the chapter it came from; a throw starts the count again', () => {
  const g = zoneGame([144, 529]);
  g.run('tick()'); g.fire(); g.run('tick()');
  for (let i = 0; i < 4; i++) g.lose();
  g.state.legTries = { 144: 1 }; g.lose();   // this run reached the legendary and threw
  for (let i = 0; i < 4; i++) g.lose();
  assert.equal(g.timers.size, 0);
  g.lose(); assert.match(g.frames.at(-1), /连输 5 轮/);
  g.fire(); assert.deepEqual(g.calls.at(-1), ['go', 2]); assert.equal(g.adv.zone, null);
  assert.equal(g.run('zoneInfo(144).lost'), true); assert.equal(g.run('queuePlan().pick.id'), 529);
});
test('queue legend zone: a page loaded again goes on in the zone the queue went into, the runs lost there counted on; once the save was played without the script, or by another trainer, the zone is left alone', () => {
  const g = zoneGame([144]), now = Date.now();
  g.state.trainer = { since: 1, id: 7 }; g.state.lastTick = now;
  g.run('tick()'); g.fire(); g.run('tick()');
  for (let i = 0; i < 3; i++) g.lose();
  // The save read back: the zone's record is another object, and so is its run
  const again = (stored = {}, trainer = 7, zone = {}) => {
    const n = zoneGame([144], { stored: { ...Object.fromEntries(g.values), ...stored } });
    n.state.trainer = { since: 1, id: trainer }; n.state.lastTick = now + 1000;
    Object.assign(n.adv, { zone: { ...g.adv.zone, ...zone }, nodes: [{ type: 'wild', way: true }], node: 0 });
    n.run('tick()');
    return n;
  };
  const b = again();
  assert.match(b.frames.at(-1), /游戏会一直重打到抓到144/); assert.equal(b.timers.size, 0);
  b.lose(); assert.equal(b.timers.size, 0);
  b.lose(); assert.match(b.frames.at(-1), /连输 5 轮/);
  b.fire(); assert.deepEqual(b.calls, [['go', 2]]);
  b.run('tick()'); assert.equal(b.values.has('cc-zoneRun'), false);
  // Played 6 minutes past what was seen here; another trainer; another way in; its capture step
  for (const n of [again({ 'cc-seen': String(now - 6 * 60e3) }), again({}, 8), again({}, 7, { back: 1 }), again({}, 7, { elite: 1, mcap: true })]) {
    assert.match(n.frames.at(-1), /出来后继续/); assert.equal(n.values.has('cc-zoneRun'), false);
    for (let i = 0; i < 6; i++) n.lose();
    assert.equal(n.timers.size, 0); assert.deepEqual(n.calls, []);
  }
});
test('legend zone: a Ball holds at the game\'s rate, going up from the 250th missed on, never past the cap', () => {
  const g = game();
  Object.assign(g.ns.CONFIG, { CAPTURE_MAX: 0.6, LEGENDARY_CAPTURE_RATE: 3, LEGEND_PITY: { FROM: 250, STEP: 0.001 } });
  // 3 / 255, with 0.001 more at 250 missed and 0.151 more at 400
  for (const [tries, p] of [[0, 0.0117647], [249, 0.0117647], [250, 0.0127647], [400, 0.1627647], [2000, 0.6]]) {
    assert.ok(Math.abs(g.run(`legendBall(${tries})`) - p) < 1e-6, `${tries} missed`);
  }
});
test('queue legend zone: never steers a zone you went into, and waits for the week of its own form', () => {
  const g = zoneGame([144]); g.adv.zone = { id: 144, foe: 144, back: 2 };
  g.run('tick()'); assert.match(g.frames.at(-1), /传说区里，出来后继续/);
  for (let i = 0; i < 6; i++) g.lose();
  assert.equal(g.timers.size, 0); assert.deepEqual(g.calls, []);
  const f = zoneGame([38601], { foe: 386 });
  assert.equal(f.run('queuePlan().pick'), null); assert.equal(f.run('zoneInfo(38601).open'), false);
  f.state.aurora.id = 38601; f.run('tick()'); f.fire(); assert.deepEqual(f.calls, [['zone', 386]]);
});
test('queue legend zone: reads a zone without writing the save; with the week\'s form still to draw among more, goes in for the game to draw it', () => {
  const g = zoneGame([38601]), LZ = g.ns.LegendZones, G = g.ns.Game;
  LZ.get(386).forms.push(38602); g.state.dex[386] = { caught: 1 };
  // As the game's: asking a zone's state makes the doors' record, marks an egg count's start and draws the week's form
  const state = LZ.state;
  LZ.state = (z) => { const S = G.S; S.zoneDoors ||= {}; (S.adv.questFrom ||= {})['legend:386'] ??= 0; if (z.forms) S.aurora = { week: g.week, id: 38602 }; return state(z); };
  g.run('tick()');
  assert.deepEqual([g.state.zoneDoors, g.state.adv.questFrom, g.state.aurora], [undefined, undefined, undefined]);
  assert.match(g.frames.at(-1), /去传说区域抓38601/);
  // Gone in, the game draws another form: no longer its week
  const go = g.ns.Screens.adventure.goZone;
  g.ns.Screens.adventure.goZone = (id) => { g.state.aurora = { week: g.week, id: 38602 }; return go(id); };
  g.fire(); assert.deepEqual(g.calls, [['zone', 386]]);
  assert.equal(g.run('zoneInfo(38601).open'), false);
  assert.match(g.run('zoneStateText(zoneInfo(38601), 38601)'), /本周形态：38602/);
});
test('queue legend zone: deleting its target returns to the original chapter without blacklisting it', () => {
  const g = zoneGame([144]); g.run('tick()'); g.fire();
  g.run('queue = []; saveQueue(); tick()');
  assert.equal(g.timers.size, 1);
  const delay = [...g.timers.values()][0].ms; assert.ok(delay >= 1500 && delay <= 4000);
  g.fire(); assert.deepEqual(g.calls, [['zone', 144], ['go', 2]]); assert.equal(g.adv.zone, null);
  assert.equal(g.run('zoneInfo(144).lost'), false);
  g.run('enqueue([144]); lastSwitch = 0; tick()'); g.fire();
  assert.deepEqual(g.calls.at(-1), ['zone', 144]);
});
test('queue legend zone: re-adding a deleted target before the callback cancels departure', () => {
  const g = zoneGame([144]); g.run('tick()'); g.fire();
  g.run('queue = []; saveQueue(); tick()');
  assert.equal(g.timers.size, 1);
  g.run('queue.push({ id: 144, reg: "unova" })'); g.fire();
  assert.deepEqual(g.calls, [['zone', 144]]); assert.equal(g.adv.zone.foe, 144);
  assert.equal(g.run('zoneInfo(144).lost'), false);
  g.run('tick()'); assert.equal(g.timers.size, 0);
});
test('queue: a Pokémon caught while queued stays done after a reload once it has evolved away; the marks reload as saved', () => {
  const g = game({ queueMode: true, stored: { 'cc-queue': JSON.stringify([{ id: 1, reg: 'unova' }, { id: 3, reg: 'unova', any: true }]) } });
  g.state.dex[1] = { caught: 1 }; g.state.mons.push({ uid: 'a', id: 1, level: 20 });
  g.run('checkCatch()');
  // It evolves, so no species 1 is held now, and the page reloads
  const again = game({ queueMode: true, stored: Object.fromEntries(g.values) });
  assert.deepEqual(JSON.parse(again.run('JSON.stringify(queue)')), [{ id: 1, reg: 'unova', got: true }, { id: 3, reg: 'unova', any: true }]);
  assert.deepEqual(JSON.parse(again.run('JSON.stringify(pendingQueue().map((e) => e.id))')), [3]);
});
test('queue legend zone: leaving manually during the deletion delay invalidates the return', () => {
  const g = zoneGame([144]); g.run('tick()'); g.fire();
  g.run('queue = []; saveQueue(); tick()');
  g.adv.zone = null; g.adv.chapter = 1; g.fire();
  assert.deepEqual(g.calls, [['zone', 144]]); assert.equal(g.adv.chapter, 1);
  assert.equal(g.run('zoneInfo(144).lost'), false);
});
test('queue legend zone: disabling queue automation leaves the zone running even after deletion', () => {
  const g = zoneGame([144]); g.run('tick()'); g.fire();
  g.run('queue = []; saveQueue(); qauto = false; tick()');
  assert.equal(g.timers.size, 0); assert.equal(g.adv.zone.foe, 144);
  assert.deepEqual(g.calls, [['zone', 144]]);
});
test('back to the chapter: the queue keeps no chapter, so a mode picked after it works where the queue left you, in a legend zone too', () => {
  const g = game({ queueMode: true, stored: { 'cc-itemAuto': 'true' } }); g.adv.chapter = 2;
  // A queue and item pair saved before the mode bar loads as the queue alone
  assert.deepEqual(Array.from(g.run('[qauto, itemAuto]')), [true, false]);
  g.run('tick()'); g.fire(); assert.equal(g.calls.at(-1)[0], 'go');
  const away = g.adv.chapter; assert.notEqual(away, 2); assert.equal(g.values.has('cc-landHome'), false);
  g.run('qauto = false; itemAuto = true; tick()');
  assert.doesNotMatch(g.frames.at(-1), /回到原来的/); assert.equal(g.adv.chapter, away);
  const z = zoneGame([144]); z.run('tick()'); z.fire();
  assert.deepEqual(z.calls, [['zone', 144]]);
  z.run('qauto = false; itemAuto = true; tick()');
  assert.equal(z.timers.size, 0); assert.equal(z.adv.zone.foe, 144); assert.deepEqual(z.calls, [['zone', 144]]);
});
test('Pokédex: a historical zone form is spent, but another form and repeatable zones remain huntable', () => {
  const g = zoneGame([386, 144], { foe: 386 });
  g.ns.STORY.REGIONS[0].dex = [1, 99999];
  g.run('NS = { ...NS, POKEDEX: [144, 386, 38601].map(id => ({ id })) }; dexScope = "current"; dexFilter = "missing"');
  g.state.dex[386] = { regs: { unova: true } }; g.state.dex[144] = { regs: { unova: true } };
  assert.equal(g.run('zoneInfo(386).spent'), true); assert.equal(g.run('zoneInfo(386).open'), false);
  assert.equal(g.run('zoneInfo(144).spent'), false); assert.equal(g.run('zoneInfo(144).open'), true);
  assert.equal(g.run('zoneInfo(38601).spent'), false);
  assert.equal(g.run('dexEntries().find(r => r.id === 386).huntable'), false);
  assert.equal(g.run('dexEntries().find(r => r.id === 386).add'), null);
  assert.equal(g.run('dexEntries().find(r => r.id === 144).add'), 144);
  assert.equal(g.run('dexEntries().find(r => r.id === 38601).add'), 38601);
  assert.equal(g.run('queuePlan().pick.id'), 144);
  g.run('queue = []; enqueue(dexEntries().filter(r => r.add != null).map(r => r.add))');
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')).map(e => e.id), [144, 38601]);
});

test('Pokédex: legend zones and fixed encounters queue while they wait; other methods name what the game uses', () => {
  const g = zoneGame([], { state: 'locked' });
  g.ns.STORY.REGIONS[0].dex = [1, 999];
  g.ns.Game.DEX = { 104: {}, 138: {}, 144: {}, 172: { baby: true }, 442: {}, 489: {} };
  g.ns.EVOLUTIONS[172] = [{ to: 25 }];
  g.ns.CONFIG.PENSION = { LAYS: { 489: 489, 490: 489 } };
  g.ns.STORY.CHAPTERS[1].steps.push(
    { kind: 'static', name: 'Tower', id: 105, spirit: true, reward: { choices: [104] } },
    { kind: 'static', name: 'Tower', id: 442, night: true, needs: 'soul', needN: 108 },
    { kind: 'trade', name: 'Lab', offers: [['helix-fossil', 138]] });
  g.run('NS = { ...NS, POKEDEX: Object.keys(NS.Game.DEX).map(id => ({ id: +id })) }; dexScope = "current"; dexFilter = "missing"');
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(dexEntries().map(r => [r.id, r.add, r.zone?.state ?? null, r.spot?.req?.[0]?.item ?? null]))')),
    [[104, null, null, null], [138, null, null, null], [144, 144, 'locked', null], [172, null, null, null], [442, 442, null, 'soul'], [489, null, null, null]]);
  assert.deepEqual(JSON.parse(g.run('JSON.stringify([104, 138, 172, 489].map(id => howOf(id).map(h => h.k)))')), [['gift'], ['fossil'], ['family'], ['lays']]);
});
test('Pokédex: available methods come before later chapters without discarding either source', () => {
  const g = game(); g.adv.unlocked = 1;
  g.ns.CONFIG.CASINOS = [{ name: 'Casino', prizes: [{ id: 333, price: 100 }] }];
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(howOf(333).map(h => [h.k, h.ch ?? null]))')), [['casino', null], ['later', 2]]);
  g.ns.STORY.CHAPTERS[1].steps.push({ kind: 'gift', name: 'Lab', gift: { choices: [333] } }); g.run('howCache = null');
  assert.equal(g.run('howOf(333).some(h => h.k === "gift" && h.ch === 1 && !h.locked && !h.done)'), true);
  assert.equal(g.run('howOf(333).at(-1).k'), 'later');
  assert.deepEqual(Array.from(g.run('howOf(999)')), []);
});
test('Pokédex: a honey tree gives the Pokémon of its pool, and one of its table for a weather (Cherrim\'s Sunshine Form in sun) in that weather', () => {
  const g = game();
  g.ns.CONFIG.DAILY_SPOTS = [{ id: 'honey', honey: true, pool: { 420: 10 }, when: { sun: { 42101: 10 } } }];
  g.ns.DAYTIME.cond = (k) => ({ icon: '', name: k === 'sun' ? '晴天' : k });
  assert.deepEqual(JSON.parse(g.run('JSON.stringify([420, 42101, 421].map(id => howOf(id).filter(h => h.k === "honey").map(h => h.weather ?? null)))')), [[null], ['sun'], []]);
  assert.equal(g.run('howText(howOf(42101).filter(h => h.k === "honey"))'), '甜甜蜜树 · 每日更换地点 · 晴天时');
});

test('Pokédex: an available 600-coin Porygon prize is not hidden by the chapter 51 gift', () => {
  const g = regionGame([]); g.adv.badges.push('Foudre');
  g.ns.STORY.CHAPTERS[51] = { name: 'Veilstone', steps: [{ kind: 'gift', name: 'House', gift: { key: 'porygon', choices: [137], level: 25 } }] };
  g.ns.CONFIG.CASINOS = [{ name: 'Celadon', city: 'Celadon', regions: ['kanto'], after: 'Foudre', prizes: [{ id: 137, price: 600 }] }];
  assert.deepEqual(Array.from(g.run('howOf(137).map(h => h.k)')), ['casino', 'gift']);
  assert.equal(g.run('howOf(137)[1].ch'), 51); assert.equal(g.run('howOf(137)[1].locked'), true);
  assert.match(g.run('howText(howOf(137))'), /600/);
  assert.match(g.run('howText(howOf(137).filter(h => h.k === "gift"))'), /未|尚|later|reach|unlock/i);
  g.adv.badges = g.adv.badges.filter(b => b !== 'Foudre');
  assert.equal(g.run('howOf(137).find(h => h.k === "casino").locked'), true);
  g.adv.badges.push('Foudre');
  assert.equal(g.run('howOf(137)[0].k'), 'casino'); assert.equal(g.run('howOf(137)[0].locked'), false);
  g.ns.STORY.regionUnlocked = reg => reg !== 'kanto';
  assert.equal(g.run('howOf(137).find(h => h.k === "casino").locked'), true);
});
test('Pokédex: consuming one gift keeps another gift and the casino ahead of the exhausted source', () => {
  const g = game();
  g.ns.STORY.CHAPTERS[0].steps.push({ kind: 'gift', name: 'First House', gift: { key: 'first-porygon', choices: [137] } });
  g.ns.STORY.CHAPTERS[1].steps.push({ kind: 'gift', name: 'Second House', gift: { key: 'second-porygon', choices: [137] } });
  g.ns.CONFIG.CASINOS = [{ name: 'Casino', prizes: [{ id: 137, price: 600 }] }];
  assert.equal(g.run('howOf(137).length'), 3);
  g.adv.gifts = { 'first-porygon': true }; g.state.dex[137] = { regs: { unova: true } };
  assert.equal(g.run('howOf(137).at(-1).done'), true);
  assert.equal(g.run('howOf(137).at(-1).ch'), 0);
  assert.equal(g.run('howOf(137).slice(0, 2).every(h => !h.done && !h.locked && !h.blocked)'), true);
  assert.equal(g.run('howOf(137).some(h => h.k === "gift" && h.ch === 1 && !h.done)'), true);
  assert.match(g.run('howText(howOf(137).filter(h => h.done))'), /已|领取|claimed|received|spent/i);
  g.adv.gifts['second-porygon'] = true;
  assert.equal(g.run('howOf(137)[0].k'), 'casino');
  assert.equal(g.run('howOf(137).filter(h => h.done).length'), 2);
});
test('Pokédex: all egg, fossil, drop, town trade and daycare alternatives survive the index', () => {
  const g = game();
  for (const ch of [0, 1]) g.ns.STORY.CHAPTERS[ch].steps.push(
    { kind: 'egg', name: 'Nursery', id: [138], once: `egg-${ch}` },
    { kind: 'trade', name: 'Lab', offers: [['helix-fossil', 138]] },
    { kind: 'route', name: 'Egg Route', wild: 0, loot: { 'egg:138': { eggs: 2 } } });
  g.ns.STORY.TOWN_TRADES = { TownA: [[25, 138]], TownB: [[26, 138]] };
  g.ns.CONFIG.PENSION = { LAYS: { 139: 138, 140: 138 } };
  assert.deepEqual(Array.from(g.run('howOf(138).map(h => h.k).sort()')), ['drop', 'drop', 'egg', 'egg', 'fossil', 'fossil', 'lays', 'lays', 'trade', 'trade']);
  g.adv.gifts = { 'egg-0': true };
  assert.equal(g.run('howOf(138).find(h => h.k === "egg" && h.ch === 0).done'), true);
  assert.equal(g.run('howOf(138).find(h => h.k === "egg" && h.ch === 1).done'), false);
});
for (const choices of [[1, 4, 7], [138, 140]]) test(`Pokédex: ${choices.length}-way gifts disclose the one-time choice and mark every alternative spent`, () => {
  const g = game();
  g.ns.STORY.CHAPTERS[0].steps.push({ kind: 'gift', name: 'Choice', gift: { key: 'choice', choices } });
  for (const id of choices) {
    assert.match(g.run(`howText(howOf(${id}))`), /选|choose|choice|one of/i);
    assert.equal(g.run(`howOf(${id})[0].done`), false);
  }
  g.adv.gifts = { choice: choices[0] };
  for (const id of choices) {
    assert.equal(g.run(`howOf(${id})[0].done`), true);
    assert.match(g.run(`howText(howOf(${id}))`), /已|领取|claimed|received|spent/i);
  }
});
test('Pokédex: a spirit task being completed does not consume its separately keyed reward', () => {
  const g = game();
  g.ns.STORY.CHAPTERS[1].steps.push({ kind: 'static', name: 'Tower', id: 105, spirit: true, once: 'tower', reward: { key: 'marowak-child', choices: [104] } });
  g.adv.gifts = { tower: true };
  assert.equal(g.run('howOf(104)[0].done'), false);
  g.adv.gifts['marowak-child'] = true;
  assert.equal(g.run('howOf(104)[0].done'), true);
});
test('Pokédex: starter-dependent gifts keep their branches when the live gift getter changes', () => {
  const g = game(); g.adv.gifts = { 'starter-unova': 495 };
  const gifts = {
    495: { key: 'ogoesse-monkey', choices: [515], level: 10 },
    498: { key: 'ogoesse-monkey', choices: [511], level: 10 },
    501: { key: 'ogoesse-monkey', choices: [513], level: 10 },
  };
  g.ns.STORY.starterOf = (key, choices) => choices.includes(g.adv.gifts[key]) ? g.adv.gifts[key] : null;
  g.ns.STORY.CHAPTERS[0].steps.push({ kind: 'gift', name: 'Starter Lab', gift: { key: 'starter-unova', choices: [495, 498, 501] } });
  g.ns.STORY.CHAPTERS[1].steps.push({
    kind: 'gift', name: 'Dreamyard',
    get gift() { return gifts[g.adv.gifts['starter-unova']] || gifts[501]; },
    byStarter: { starter: 'starter-unova', 495: { gift: gifts[495] }, 498: { gift: gifts[498] } },
  });
  assert.equal(g.run('howOf(515).some(h => h.k === "gift" && !h.blocked && !h.done)'), true);
  assert.equal(g.run('howOf(511).find(h => h.k === "gift").blocked'), true);
  assert.match(g.run('howText(howOf(511).filter(h => h.k === "gift"))'), /初始|初选|御三家|starter/i);
  g.adv.gifts['starter-unova'] = 498;
  assert.equal(g.run('howOf(511).some(h => h.k === "gift" && !h.blocked && !h.done)'), true);
  assert.equal(g.run('howOf(515).find(h => h.k === "gift").blocked'), true);
  g.adv.gifts['starter-unova'] = 501;
  assert.equal(g.run('howOf(513).some(h => h.k === "gift" && !h.blocked && !h.done)'), true);
  assert.equal(g.run('howOf(515).find(h => h.k === "gift").blocked'), true);
  g.adv.gifts['ogoesse-monkey'] = true;
  for (const id of [511, 513, 515]) assert.equal(g.run(`howOf(${id}).find(h => h.k === "gift").done`), true);
});

function previewGame() {
  const g = game();
  Object.assign(g.ns.Game, { fixedRoll: () => .4, capFor: () => 0, isLegend: () => false, DEX: {}, PREVO: {} });
  Object.assign(g.ns.CONFIG, { STAGE_ODDS: [70, 25, 5], MAX_LEVEL: 100, CONDITIONAL_WILD: { RULES: [] } });
  Object.assign(g.ns.STORY, { regionOf: () => ({ key: 'unova', dex: [1, 649] }), firstChapterOf: () => 0, RARE_WILD: {} });
  Object.assign(g.ns.DAYTIME, { indoorNode: () => false });
  Object.assign(g.ns.WEATHER, { encounterMult: () => 1 });
  g.ns.Adventure.habitatKey = n => n.habitat;
  g.adv.nodes = [{ type: 'wild', species: [1], lv: [20, 20] }];
  return g;
}
// What the next numbered wild battle on node i draws, through the numbering steering uses
const drawAt = (g, i = 0) => g.run(`previewWild(ADV().nodes[${i}], ADV().chapter, numberedAhead().find((x) => x.i === ${i}).n)`);
test('preview: original encounter order and per-entry levels determine the expected species', () => {
  const g = previewGame();
  g.adv.nodes[0].pool = [{ id: 20, w: 1, min: 5, max: 5 }, { id: 1, w: 3, min: 8, max: 8 }];
  g.ns.Game.fixedRoll = () => .1;
  const r = drawAt(g);
  assert.equal(r.entries[0].id, 20); assert.equal(r.level, 5); assert.equal(r.kind, 'guess');
});
test('preview: habitat display sorting is reversed before the deterministic draw', () => {
  const g = previewGame(); g.adv.nodes[0].habitat = 'test'; g.ns.HABITATS.test = { base: { 1: 1, 20: 9 } };
  g.ns.Adventure.zonePool = () => [{ id: 20, w: 9, min: 8, max: 8, on: true }, { id: 1, w: 1, min: 5, max: 5, on: true }];
  g.ns.Game.fixedRoll = () => .05;
  const r = drawAt(g); assert.equal(r.entries[0].id, 1); assert.equal(r.level, 5);
});
test('preview: evolution stays probabilistic, weighted by active buffs', () => {
  const g = previewGame(); g.ns.EVOLUTIONS[1] = [{ to: 2, level: 16 }];
  g.ns.Game.tierOf = id => ({ key: id === 2 ? 'rare' : 'normal' });
  g.ns.CONFIG.BUFF_BERRIES.razz = { family: 'rare', mult: 2, tier: 'rare' }; g.state.buffs.rare = { key: 'razz', until: Date.now() + 600000 };
  const r = drawAt(g);
  assert.deepEqual(Array.from(r.entries, e => e.id), [1, 2]);
  assert.ok(Math.abs(r.entries[0].p - 70 / 120) < 1e-12);
  assert.ok(Math.abs(r.entries[1].p - 50 / 120) < 1e-12);
});
test('preview: a habitat draw applies an active berry exactly once', () => {
  const g = previewGame(); g.adv.nodes[0].habitat = 'test'; g.ns.HABITATS.test = { base: { 1: 1, 20: 1 } };
  g.ns.Adventure.zonePool = () => [{ id: 20, w: 1, min: 5, max: 5, on: true }, { id: 1, w: 1, min: 5, max: 5, on: true }];
  g.ns.Game.tierOf = id => ({ key: id === 20 ? 'rare' : 'normal' });
  g.state.dex[1] = { regs: { unova: true } }; g.state.dex[20] = { regs: { unova: true } };
  g.ns.CONFIG.BUFF_BERRIES.razz = { family: 'rare', mult: 3, tier: 'rare' }; g.state.buffs.rare = { key: 'razz', until: Date.now() + 600000 };
  // Weights 1 and 3 of 4: a roll of .2 stays on 1 (a double boost would reach 20), .3 reaches 20 (no boost would stay on 1)
  g.ns.Game.fixedRoll = () => .2; assert.equal(drawAt(g).entries[0].id, 1);
  g.ns.Game.fixedRoll = () => .3; assert.equal(drawAt(g).entries[0].id, 20);
  delete g.state.buffs.rare; assert.equal(drawAt(g).entries[0].id, 1);
});
test('preview: a berry eaten for a battle weighs its draw as one working then; one working now stops counting once it runs out before the battle at the recent pace', () => {
  const g = previewGame(); g.adv.nodes[0].habitat = 'test'; g.ns.HABITATS.test = { base: { 1: 1, 20: 1 } };
  g.ns.Adventure.zonePool = () => [{ id: 20, w: 1, min: 5, max: 5, on: true }, { id: 1, w: 1, min: 5, max: 5, on: true }];
  g.ns.Game.tierOf = id => ({ key: id === 20 ? 'rare' : 'normal' });
  g.state.dex[1] = { regs: { unova: true } }; g.state.dex[20] = { regs: { unova: true } };
  g.ns.CONFIG.BUFF_BERRIES.razz = { family: 'rare', mult: 3, tier: 'rare' };
  g.ns.Game.fixedRoll = () => .3;   // 1 with no berry, 20 under it
  g.state.wildN = 50;
  const draw = (k, draws = []) => g.run(`previewWild(ADV().nodes[0], ADV().chapter, ${50 + k}, drawBoosts(${50 + k}, "unova", ${JSON.stringify(draws)})).entries[0].id`);
  assert.equal(draw(0), 1); assert.equal(draw(0, ['razz']), 20);
  // Ten minutes left: before the pace is known it counts; at 10 battles an hour it covers the next battle (6 minutes
  // away), not the one after (12)
  g.state.buffs.rare = { key: 'razz', until: Date.now() + 600000 };
  assert.equal(draw(2), 20);
  g.run('paceLog.splice(0, paceLog.length, { t: Date.now() - 3600e3, n: 40 }, { t: Date.now(), n: 50 })');
  assert.equal(draw(1), 20); assert.equal(draw(2), 1);
  assert.equal(draw(2, ['razz']), 20);
  // One eaten for it counts on the other side of a link too: steering eats it once on that side (onLandSide), so from
  // the side the link leaves from it still works in the region the link opened
  delete g.state.buffs.rare; g.ns.Game.homeKey = (reg) => reg; g.state.link = { to: 'unova', side: 'from' };
  assert.equal(draw(0, ['razz']), 20);
});
test("preview: a conditional rule adds a species the region has met as the game works them out, at a chapter's first draw for the page's life", () => {
  const g = previewGame();
  // 30 is met on the way in the morning only; out of rain the rule adds it at the share it has then, as much as 1
  g.phase('morning');
  g.ns.DAYTIME.weight = (id, w, when) => (when && when !== g.ns.DAYTIME.phase().key ? 0 : w);
  g.ns.ENCOUNTERS.dawn = [[30, 5, 5, 10, 'walk', 'morning']];
  g.ns.STORY.CHAPTERS[0].steps = [{ kind: 'route', name: 'Dawn', areas: ['dawn'], lv: [5, 5] }];
  Object.assign(g.ns.CONFIG.CONDITIONAL_WILD, { OFF: 1, DROP: 1, RULES: [{ bg: 'grass', when: ['rain'], add: [[30, 1]] }] });
  g.adv.nodes[0].bg = 'grass';
  g.ns.Game.fixedRoll = () => .75;
  assert.equal(drawAt(g).entries[0].id, 30);
  // By day the game still has it met, as worked out in the morning
  g.phase('day');
  assert.equal(drawAt(g).entries[0].id, 30);
});

// Encounter shares under the berries the game has active. Species 1 and 3 are ordinary, 2 is rare; the fixture zonePool
// gives every species of a node the same 10 share, which is what the game reports with no berry active.
function buffGame() {
  const g = previewGame();
  let now = Date.now();
  g.ns.Game.now = g.ns.Game.time = () => now;
  g.ns.Game.tierOf = id => ({ key: id === 2 || id === 529 ? 'rare' : 'normal' });
  Object.assign(g.ns.CONFIG.BUFF_BERRIES, { razz: { family: 'rare', mult: 3, tier: 'rare' }, nanab: { family: 'dex', mult: 2 } });
  g.adv.nodes = [{ type: 'wild', name: 'Grass', species: [1, 2], lv: [20, 20] }];
  for (const id of [1, 2, 3]) g.state.dex[id] = { regs: { unova: true } };
  const eat = (family, key, ms = 600000, side) => { g.state.buffs[family] = { key, until: now + ms, ...(side ? { side } : {}) }; };
  const shares = (ch = 0, node = 'ADV().nodes[0]') => Object.fromEntries(Array.from(g.run(`encounterPool(${node}, ${ch})`), e => [e.id, e.pct]));
  return { ...g, eat, shares, at: t => { now = t; }, now: () => now };
}
const near = (actual, expected) => {
  for (const [id, p] of Object.entries(expected)) assert.ok(Math.abs(actual[id] - p) < 1e-9, `${id}: ${actual[id]} != ${p}`);
  assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort());
};
test('buffs: an active rare berry reweights the encounter shares until it runs out, without touching the save', () => {
  const g = buffGame(), same = 'JSON.stringify(encounterPool(ADV().nodes[0], 0)) === JSON.stringify(NS.Adventure.zonePool(ADV().nodes[0], 0, true, null, true, true))';
  near(g.shares(), { 1: 10, 2: 10 }); assert.equal(g.run(same), true);
  g.eat('rare', 'razz');
  const before = JSON.stringify(g.state);
  near(g.shares(), { 1: 5, 2: 15 }); assert.equal(JSON.stringify(g.state), before);
  // Entries that are off now keep the game's own conditions
  const base = g.ns.Adventure.zonePool;
  g.ns.Adventure.zonePool = (...args) => [...base(...args), { id: 7, on: false, pct: 0, when: ['rain'] }];
  const off = g.run('encounterPool(ADV().nodes[0], 0).find(e => e.id === 7)');
  assert.equal(off.on, false); assert.deepEqual(Array.from(off.when), ['rain']);
  near(g.shares(), { 1: 5, 2: 15, 7: 0 });
  g.ns.Adventure.zonePool = base;
  g.at(g.now() + 599999); near(g.shares(), { 1: 5, 2: 15 });
  g.at(g.now() + 2); near(g.shares(), { 1: 10, 2: 10 }); assert.equal(g.run(same), true);
  // A buff naming no known berry does nothing
  g.state.buffs.rare = { key: 'mystery', until: g.now() + 600000 }; near(g.shares(), { 1: 10, 2: 10 });
});
test('buffs: rare and Pokédex berries stack, and the shares are renormalized rather than multiplied', () => {
  const g = buffGame(); g.adv.nodes[0].species = [1, 2, 3];
  delete g.state.dex[2]; delete g.state.dex[3];
  g.eat('rare', 'razz'); g.eat('dex', 'nanab');
  // Weights 1, 3 × 2 and 2 of 9, over the same total share of 30
  near(g.shares(), { 1: 30 / 9, 2: 20, 3: 60 / 9 });
  // A registration elsewhere does not count; one in the destination's home Pokédex does
  g.state.dex[3] = { regs: { kanto: true } }; near(g.shares(), { 1: 30 / 9, 2: 20, 3: 60 / 9 });
  g.ns.Game.homeKey = reg => reg === 'unova' ? 'home' : reg;
  g.state.dex[1] = { regs: { home: true } }; g.state.dex[3] = { regs: { home: true } };
  near(g.shares(), { 1: 30 / 8, 2: 22.5, 3: 30 / 8 });
  g.state.buffs = {}; near(g.shares(), { 1: 10, 2: 10, 3: 10 });
});
test('buffs: shares are those of the destination region, its split side and its own registrations', () => {
  const g = buffGame(); g.adv.nodes[0].species = [1, 3];
  g.ns.STORY.regionOf = ch => ({ key: ch === 2 ? 'johto' : 'unova', dex: [1, 649] });
  delete g.state.dex[3]; g.state.dex[1] = { regs: { unova: true, johto: true } };
  g.eat('dex', 'nanab');
  near(g.shares(0), { 1: 20 / 3, 3: 40 / 3 });
  g.state.dex[3] = { regs: { unova: true } };
  near(g.shares(0), { 1: 10, 3: 10 });
  near(g.shares(2), { 1: 20 / 3, 3: 40 / 3 });
  // A berry eaten on the side the link leaves from does not follow you into the linked region
  g.state.dex[3] = { regs: {} }; g.eat('dex', 'nanab', 600000, 'from'); g.state.link = { to: 'johto', side: 'from' };
  near(g.shares(0), { 1: 20 / 3, 3: 40 / 3 });
  near(g.shares(2), { 1: 10, 3: 10 });
});
test('buffs: source rates follow a berry within the same minute; phenomena and fixed encounters keep their own odds', () => {
  const g = buffGame();
  g.ns.STORY.CHAPTERS[0].steps = [{ kind: 'route', name: 'Grass', wild: 2, species: [1, 2] }, { kind: 'static', name: 'Gate', id: 143 }];
  const exp = (id, ch = 0) => g.run(`spotIndex("unova").get(${id}).find(s => s.ch === ${ch}).exp`);
  const all = () => [exp(1), exp(2), exp(143), exp(529, 1)].map(v => Math.round(v * 1e9) / 1e9);
  const [, , fixed, phenom] = all();
  assert.deepEqual(all().slice(0, 2), [20, 20]);
  g.eat('rare', 'razz');
  assert.deepEqual(all(), [10, 30, fixed, phenom]);
  g.eat('dex', 'nanab'); assert.deepEqual(all(), [10, 30, fixed, phenom]);   // 143 and 529 are unregistered
  g.at(g.now() + 600001); assert.deepEqual(all(), [20, 20, fixed, phenom]);
  // Registering a species changes its Pokédex berry share at once
  delete g.state.dex[2]; g.eat('dex', 'nanab');
  assert.ok(Math.abs(exp(1) - 40 / 3) < 1e-9 && Math.abs(exp(2) - 80 / 3) < 1e-9);
  g.catchMon(2, 'unova'); assert.deepEqual(all(), [20, 20, fixed, phenom]);
  assert.deepEqual(g.calls, []);
});
test('buffs: Cheri keeps only Common species, Bluk doubles Uncommon ones, and a table with no Common is drawn as without a berry', () => {
  const g = buffGame(); g.adv.nodes[0].species = [1, 2, 3];
  g.ns.Game.tierOf = id => ({ key: id === 1 ? 'common' : id === 2 ? 'rare' : 'uncommon' });
  Object.assign(g.ns.CONFIG.BUFF_BERRIES, { cheri: { family: 'rare', mult: 1, only: 'common' }, bluk: { family: 'rare', mult: 2, tier: 'uncommon' } });
  g.eat('rare', 'cheri'); near(g.shares(), { 1: 30, 2: 0, 3: 0 });
  // The ones it rules out are off only while it works, with their share without it
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(encounterPool(ADV().nodes[0], 0).map(e => [e.id, e.on, e.plain ?? null, e.held ?? null, e.until ?? null]))')),
    [[1, true, null, null, null], [2, false, 10, 'cheri', g.now() + 600000], [3, false, 10, 'cheri', g.now() + 600000]]);
  assert.equal(g.run('berryOn("unova")'), true);
  g.eat('rare', 'bluk'); near(g.shares(), { 1: 7.5, 2: 7.5, 3: 15 });
  g.ns.Game.tierOf = () => ({ key: 'rare' }); g.eat('rare', 'cheri'); near(g.shares(), { 1: 10, 2: 10, 3: 10 });
});
test('buffs: a species Cheri rules out stays a source, off until the berry ends at its rate without it, and a shiny target on it keeps its form', () => {
  const g = buffGame();
  g.ns.STORY.CHAPTERS[0].steps = [{ kind: 'route', name: 'Grass', wild: 2, species: [1, 2, 3] }];
  g.ns.Game.tierOf = id => ({ key: id === 1 ? 'common' : 'rare' });
  g.ns.CONFIG.BUFF_BERRIES.cheri = { family: 'rare', mult: 1, only: 'common' };
  g.ns.Game.PREVO[2] = { from: 1, level: 16 };
  g.run('catchChance = () => 0.5');
  const spot = id => JSON.parse(g.run(`JSON.stringify((({ on, exp, offExp, held }) => ({ on, exp, offExp, held: held ?? null }))(spotIndex("unova").get(${id}).find(s => s.ch === 0)))`));
  assert.deepEqual(spot(2), { on: true, exp: 20, offExp: 0, held: null });
  g.eat('rare', 'cheri');
  assert.deepEqual(spot(1), { on: true, exp: 60, offExp: 0, held: null });
  assert.deepEqual(spot(2), { on: false, exp: 0, offExp: 20, held: 'cheri' });
  assert.equal(g.run('hasSource(2)'), true);
  // Catchable again as the berry ends, not before
  assert.equal(g.run('entryNext({ id: 2, reg: "unova" }, spotIndex("unova").get(2)).at'), g.now() + 600000);
  // A shiny target the berry rules out for now is not moved to its lower form for good
  g.run('shinyPicks = new Set([2]); normShinyPicks()');
  assert.deepEqual(Array.from(g.run('[...shinyPicks]')), [2]);
  assert.equal(g.values.has('cc-shinyPicks'), false);
  g.at(g.now() + 600001); assert.deepEqual(spot(2), { on: true, exp: 20, offExp: 0, held: null });
});
test('forms: a Vivillon entry splits into the patterns of your part of the world by the game\'s tier odds', () => {
  const g = buffGame(); g.adv.nodes[0].species = [1, 666];
  Object.assign(g.ns.FORMS, { baseOf: id => (id > 66600 && id < 66700 ? 666 : id), vivillonPool: () => [666, 66602, 66609], vivillonTier: id => [666, 66602, 66609].indexOf(id) });
  near(g.shares(), { 1: 10, 666: 6, 66602: 3, 66609: 1 });
  g.ns.FORMS.vivillonPool = () => [66603, 66616, 66605, 66619, 66615, 66608];
  g.ns.FORMS.vivillonTier = id => Math.floor([66603, 66616, 66605, 66619, 66615, 66608].indexOf(id) / 2);
  near(g.shares(), { 1: 10, 66603: 3, 66616: 3, 66605: 1.5, 66619: 1.5, 66615: 0.5, 66608: 0.5 });
});
test('forms: a species with a female form is half each form in the chapter pool; a battle names the form its number gives, as the game does', () => {
  const forms = { LIST: [{ id: 52101, base: 521, female: true }], baseOf: (id) => (id === 52101 ? 521 : id), femaleHere: (id, k) => (id === 521 && k != null && k % 2 ? 52101 : id) };
  const g = buffGame(); g.adv.nodes[0].species = [1, 521];
  Object.assign(g.ns.FORMS, forms);
  near(g.shares(), { 1: 10, 521: 5, 52101: 5 });
  // The game draws the base species, then its fixed roll on the battle's number picks the form
  const p = previewGame(); p.adv.nodes[0].species = [521];
  Object.assign(p.ns.FORMS, forms);
  p.state.wildN = 7; assert.deepEqual(Array.from(drawAt(p).entries, (e) => e.id), [52101]);
  p.state.wildN = 8; assert.deepEqual(Array.from(drawAt(p).entries, (e) => e.id), [521]);
});
test('statics: a Mega boss on the route (nocatch) is no catch source, and a waiting Mega Stone makes its route an item route', () => {
  const g = game({ more: () => ({ Mega: { SPOTS: [{ gem: 'gengarite', at: 'unova:Grass', team: [94] }] } }) });
  g.ns.STORY.CHAPTERS[0].steps = [{ kind: 'route', name: 'Grass', wild: 2, species: [1] }, { kind: 'static', name: 'Cave', id: 73031, once: 'mega-mawile', nocatch: true }];
  assert.equal(g.run('chapterSpecies(0).some(s => s.id === 73031)'), false);
  assert.equal(g.run('spotIndex("unova").has(73031)'), false);
  assert.deepEqual(g.run('poolOfNode({ type: "static", id: 73031, nocatch: true }, 0)').length, 0);
  assert.equal(g.run('itemRoutes(0).length'), 0);
  g.state.mega = { wait: { gengarite: 0 } };
  assert.deepEqual(Array.from(g.run('itemRoutes(0)'), s => s.name), ['Grass']);
  g.state.mega = { wait: {}, spot: { key: 'gengarite', shiny: false } };
  assert.deepEqual(Array.from(g.run('itemRoutes(0)'), s => s.name), ['Grass']);
});
test('preview: a drawn Vivillon takes the pattern of its battle number; Cheri and Bluk weigh the draw by tier; a Mega Raid node is no pool and takes no number', () => {
  const g = previewGame(); g.adv.nodes[0].species = [666];
  Object.assign(g.ns.FORMS, { baseOf: id => (id > 66600 && id < 66700 ? 666 : id), vivillonHere: (id, k) => (id === 666 ? (k == null ? 66603 : 66605) : id) });
  assert.deepEqual(Array.from(drawAt(g).entries, e => e.id), [66605]);
  g.adv.nodes[0].species = [1, 20];
  g.ns.Game.tierOf = id => ({ key: id === 20 ? 'uncommon' : 'common' });
  Object.assign(g.ns.CONFIG.BUFF_BERRIES, { cheri: { family: 'rare', mult: 1, only: 'common' }, bluk: { family: 'rare', mult: 3, tier: 'uncommon' } });
  g.state.dex[1] = { regs: { unova: true } }; g.state.dex[20] = { regs: { unova: true } };
  // Weights 1 and 1: a roll of .6 reaches 20; under Cheri only 1 is left; under Bluk (×3) .3 reaches 20
  g.ns.Game.fixedRoll = () => .6; assert.equal(drawAt(g).entries[0].id, 20);
  g.state.buffs.rare = { key: 'cheri', until: Date.now() + 600000 }; assert.equal(drawAt(g).entries[0].id, 1);
  g.ns.Game.fixedRoll = () => .3; g.state.buffs.rare = { key: 'bluk', until: Date.now() + 600000 }; assert.equal(drawAt(g).entries[0].id, 20);
  delete g.state.buffs.rare;
  assert.equal(g.run('JSON.stringify(drawBoosts(60, "unova", ["bluk"]))'), '{"rare":"bluk","dex":1}');
  assert.equal(g.run('drawHas(drawBoosts(60, "unova", ["cheri"]), "bluk")'), false);
  g.state.wildN = 9; g.adv.nodes = [{ type: 'wild', megaRaid: 'gyaradosite' }, { type: 'wild', species: [1], lv: [20, 20] }];
  assert.equal(g.run('poolOfNode(ADV().nodes[0], 0).length'), 0);
  assert.equal(g.run('JSON.stringify(numberedAhead().map(x => [x.i, x.n]))'), '[[1,9]]');
});
// The v0.6.22 FORMS, as the game builds them: the save keeps the part of the world Vivillon patterns come from
// (S.vivz), which every Vivillon drawn settles first: the device's when none is kept, or when it is another and 30
// days have gone by since the last move. The game's sandbox swaps the save and refuses to nest.
function vivWorld(g, device) {
  const G = g.ns.Game, odds = [0.6, 0.3, 0.1];
  const zones = { eu: [[66609], [66602], [66601]], cn: [[66603, 66616], [66605, 66619], [66615, 66608]] };
  let boxed = false;
  G.sandbox = (state, fn) => { if (boxed) throw new Error('sandbox'); const real = G.S; G.S = state; boxed = true; try { return fn(); } finally { G.S = real; boxed = false; } };
  G.inSandbox = () => boxed;
  const zone = (settle = false) => {
    const S = G.S, kept = S.vivz && zones[S.vivz.z] ? S.vivz.z : null, now = G.time();
    if (!settle) return kept ?? device;
    if (kept == null || (kept !== device && now - (S.vivz.at || 0) >= 30 * 864e5)) { S.vivz = { z: device, at: now }; return device; }
    return kept;
  };
  const tiers = (settle = false) => zones[zone(settle)];
  Object.assign(g.ns.FORMS, {
    baseOf: (id) => (id > 66600 && id < 66700 ? 666 : id), vivillonZone: zone,
    vivillonPool: () => tiers().flat(), vivillonTier: (id) => tiers().findIndex((t) => t.includes(id)),
    vivillonHere: (id, n = null) => {
      if (id !== 666) return id;
      if (n == null) return tiers()[0][0];
      const t = tiers(true), roll = (k) => G.fixedRoll('vivillon', n, k);
      let y = roll(0), p = 0;
      while (p < t.length - 1 && y >= odds[p]) y -= odds[p++];
      return t[p][Math.min(t[p].length - 1, Math.floor(roll(1) * t[p].length))];
    },
  });
}
test('Vivillon: the patterns come from the part of the world the save keeps, as the next draw settles it, worked out on a copy so the live save keeps its own', () => {
  const g = previewGame(); g.adv.nodes[0].species = [666];
  vivWorld(g, 'cn');
  const DAY = 864e5, shares = () => JSON.parse(g.run('JSON.stringify([...vivShares()].map(([id, k]) => [id, Math.round(k * 1000) / 1000]))'));
  const cn = [[66603, 0.3], [66616, 0.3], [66605, 0.15], [66619, 0.15], [66615, 0.05], [66608, 0.05]], eu = [[66609, 0.6], [66602, 0.3], [66601, 0.1]];
  // None kept yet: the device's (Mainland China's here), which the draw would keep; nothing is kept by working it out
  assert.equal(drawAt(g).entries[0].id, 66603);
  assert.deepEqual(shares(), cn);
  assert.equal(g.state.vivz, undefined);
  // Kept 10 days ago elsewhere: still that part of the world
  const kept = { z: 'eu', at: Date.now() - 10 * DAY };
  g.state.vivz = kept;
  assert.equal(drawAt(g).entries[0].id, 66609);
  assert.deepEqual(shares(), eu);
  assert.deepEqual(JSON.parse(g.run('JSON.stringify([vivOf(66609), vivOf(66603)])')),
    [{ local: true, away: false, tier: 0, share: 0.6 }, { local: false, away: true, tier: null, share: null }]);
  // Kept 40 days ago: the next Vivillon moves it to the device's, and the panel shows that one before the game moves it
  kept.at = Date.now() - 40 * DAY;
  assert.equal(drawAt(g).entries[0].id, 66603);
  assert.deepEqual(shares(), cn);
  assert.equal(g.run('vivOf(66609).away'), true);
  assert.equal(g.state.vivz, kept); assert.deepEqual({ ...kept, at: 0 }, { z: 'eu', at: 0 });
});
test('shiny: a horde\'s shiny counts wherever it stands while it stands; an ordinary battle reads its one enemy', () => {
  const g = previewGame();
  const live = (b) => { g.adv.battle = b; return g.run('liveShiny(ADV().battle)?.id ?? null'); };
  const horde = (hp) => ({ kind: 'wild', wk: 9, horde: true, enemies: [{ id: 1, hp: 5 }, { id: 1, hp: 5 }, { id: 1, shiny: true, hp, wk: 9 }, { id: 1, hp: 5 }, { id: 1, hp: 5 }] });
  assert.equal(live(horde(5)), 1);
  assert.equal(live(horde(0)), null);
  assert.equal(live({ kind: 'wild', wk: 9, enemies: [{ id: 4, shiny: true }] }), 4);
  assert.equal(live({ kind: 'wild', wk: 9, enemies: [{ id: 4 }] }), null);
});
test('preview: an ongoing battle, a free roamer and static nodes take no wild number', () => {
  const g = previewGame(), numbers = []; g.state.wildN = 9;
  const wild = { type: 'wild', species: [1], lv: [20, 20] };
  g.adv.nodes = [wild, { ...wild, roamer: 641 }, { type: 'static', id: 25, level: 5 }, { ...wild }];
  g.adv.battle = { kind: 'wild', wk: 8, enemies: [{ id: 20, level: 18 }] };
  g.ns.Game.fixedRoll = (key, n) => { numbers.push(n); return .4; };
  const before = JSON.stringify(g.state);
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(numberedAhead())')), [{ i: 3, n: 9 }]);
  assert.equal(drawAt(g, 3).entries[0].id, 1);
  assert.deepEqual(numbers, [9, 9]); assert.equal(JSON.stringify(g.state), before); assert.deepEqual(g.calls, []);
});
test('preview: missing wild counter is derived without initializing the game save', () => {
  const g = previewGame(), numbers = []; g.state.stats = { battles: 17 };
  g.ns.Game.fixedRoll = (key, n) => { numbers.push(n); return .4; };
  drawAt(g); assert.deepEqual(numbers, [17, 17]); assert.equal('wildN' in g.state, false);
});
test('preview: phenomenon draw accounts for the initial level roll and local branch', () => {
  const g = previewGame(); g.adv.nodes[0].phenom = 'dust';
  const slots = [];
  g.ns.Game.fixedRoll = (key, n, slot) => { slots.push(slot); return slot === 2 ? .2 : .4; };
  assert.equal(drawAt(g).entries[0].id, 1);
  assert.deepEqual(slots, [0, 1, 2, 3, 4]);
  g.ns.Game.fixedRoll = (key, n, slot) => slot === 2 ? .01 : .4;
  assert.equal(drawAt(g).entries[0].id, 529);
});
test('preview: environmental changes recompute predictions and leave automation targets untouched', () => {
  const g = previewGame(); g.adv.nodes[0] = { type: 'wild', special: true, pool: [
    { id: 1, w: 1, min: 5, max: 5, when: ['sun'] }, { id: 20, w: 1, min: 5, max: 5, when: ['rain'] },
  ] };
  assert.equal(drawAt(g).entries[0].id, 1);
  g.ns.WEATHER.current = () => 'rain'; assert.equal(drawAt(g).entries[0].id, 20);
  assert.deepEqual(Array.from(g.run('picks')), [529]);
});
test('preview: a draw that cannot be made gives steering no chance on that node instead of a guess', () => {
  const g = previewGame(); g.ns.Game.fixedRoll = () => { throw new Error('unavailable'); };
  const r = g.run('landOdds(ADV().nodes[0], ADV().chapter, 9)');
  assert.equal(r.p, 0); assert.deepEqual(Array.from(r.entries), []); assert.deepEqual(Array.from(r.hits), []);
});

// Wild shinies. Battle numbers run from 100; fixedRoll('wild', n) is under the rate only for the numbers in `shiny`.
// This run (chapter 0) holds two wild nodes of species 1; chapter 2's daytime route gives 333, two wild Pokémon a run.
// A draw is the node's first species, so where a number lands decides what it meets.
function shinyGame({ wildN = 100, shiny = [101], stored = {}, more } = {}) {
  const g = game({ stored: { 'cc-auto': 'false', 'cc-shinyAuto': 'true', 'cc-shinyPicks': '[333]', ...stored }, more });
  const set = new Set(shiny), rolls = { wild: [], catch: [0.1, 0.1, 0.1, 0.1] };
  g.state.wildN = wildN; g.state.trainer = { since: 1, id: 7 };
  Object.assign(g.ns.CONFIG, { SHINY_RATE: 0.01, CAPTURE_MAX: 0.6, CAPTURE_BONUS: 0.6, LEGENDARY_CAPTURE_RATE: 3 });
  Object.assign(g.ns.Game, {
    shinyRate: () => 0.01, capFor: () => 0, isLegend: () => false, PREVO: {},
    DEX: { 1: { captureRate: 255, types: ['grass'] }, 333: { captureRate: 45, types: ['normal'] } },
    fixedRoll: (key, n, slot) => key === 'wild' ? (rolls.wild.push(n), set.has(n) ? 0.001 : 0.9) : key === 'wildcatch' ? rolls.catch[slot] : 0.4,
  });
  g.adv.nodes = [1, 1].map(id => ({ type: 'wild', name: 'Cave', bg: 'cave', species: [id] }));
  g.run('previewWild = (node) => ({ kind: "guess", level: 5, entries: [{ id: node.species?.[0] ?? 1, p: 1 }] })');
  return { ...g, set, rolls };
}
test('shiny: a scan holds until the save passes the shiny it found, and starts over for another trainer', () => {
  const g = shinyGame({ shiny: [105, 130] }), next = () => g.run('nextShiny(wildNext(), shinyRate("unova"))');
  assert.equal(next(), 105); assert.deepEqual(g.rolls.wild, [100, 101, 102, 103, 104, 105]);
  g.state.wildN = 104; assert.equal(next(), 105); assert.equal(g.rolls.wild.length, 6);
  g.state.wildN = 106; assert.equal(next(), 130); assert.equal(g.rolls.wild.length, 6 + 25);
  g.state.trainer = { since: 1, id: 8 }; assert.equal(next(), 130); assert.equal(g.rolls.wild.length, 6 + 25 + 25);
});
test('shiny: the active shiny berry decides the next number, and a wild battle on now hands its number back', () => {
  const g = shinyGame({ shiny: [] });
  g.ns.Game.fixedRoll = (key, n) => (key === 'wild' ? ({ 103: 0.015, 110: 0.005, 120: 0.03 })[n] ?? 0.9 : 0.4);
  g.ns.CONFIG.BUFF_BERRIES.starf = { family: 'shiny', mult: 2 };
  let f = g.run('shinyForecast()');
  assert.deepEqual([f.now, f.active], [110, null]);
  // 103 is shiny only under the berry's doubled rate, 120 under neither; the list holds both kinds either way
  assert.deepEqual(Array.from(f.ahead, (h) => [h.n, h.plain]), [[103, false], [110, true]]);
  g.state.buffs.shiny = { key: 'starf', until: Date.now() + 600000 };
  f = g.run('shinyForecast()');
  assert.deepEqual([f.now, f.active], [103, 'starf']);
  assert.deepEqual(Array.from(f.ahead, (h) => [h.n, h.plain]), [[103, false], [110, true]]);
  g.adv.battle = { kind: 'wild', wk: 99, enemies: [{ id: 1, level: 5 }] };
  assert.equal(g.run('wildAfterMove()'), 99);
  g.state.wildN = 101; assert.equal(g.run('wildAfterMove()'), 101);
});
// 103 is shiny only under the shiny berry's doubled rate, 110 at the base rate. The berry switch clicks the berry's cell in
// the game's Consumables box; here a click either eats (the game sets the buff) or is not taken.
function berryGame({ wildN, eats, stored = {} }) {
  const g = shinyGame({ wildN, shiny: [], stored: { 'cc-shinyAuto': 'false', 'cc-berryAuto': 'true', ...stored } });
  g.ns.Game.fixedRoll = (key, n) => (key === 'wild' ? ({ 103: 0.015, 110: 0.005 })[n] ?? 0.9 : 0.4);
  g.ns.CONFIG.BUFF_BERRIES.starf = { family: 'shiny', mult: 2 };
  const clicks = [];
  let have = 2;
  g.ns.Game.itemCount = (key) => (key === 'starf' ? have : 0);
  g.document.querySelector = (sel) => (sel !== '#bag-panel .bag-cell[data-k="starf"]:not(.empty)' ? null : { click: () => {
    clicks.push(g.state.wildN);
    if (eats) { have--; g.state.buffs.shiny = { key: 'starf', until: Date.now() + 3600e3 }; }
  } });
  const berry = () => { g.run('tick()'); return JSON.parse(g.run('JSON.stringify(berryState)')); };
  const pace = (n) => g.run(`paceLog.splice(0, paceLog.length, { t: Date.now() - 3600e3, n: ${n - 10} }, { t: Date.now(), n: ${n} })`);
  return { ...g, clicks, berry, pace, setHave: (n) => { have = n; } };
}
test('shiny berry: with no pace yet, eats within 5 battles of the battle only the berry makes shiny, then holds while it lasts', () => {
  const g = berryGame({ wildN: 90, eats: true });
  assert.deepEqual(g.berry(), { k: 'at', n: 98 });
  assert.equal(g.timers.size, 0);
  g.state.wildN = 98;
  assert.deepEqual(g.berry(), { k: 'soon', n: 103 });
  g.fire();
  assert.deepEqual(g.clicks, [98]);
  assert.deepEqual(g.berry(), { k: 'lasts', n: 103 });
  assert.equal(g.timers.size, 0);
  // Without a berry left nothing is clicked
  delete g.state.buffs.shiny; g.setHave(0);
  assert.deepEqual(g.berry(), { k: 'none', n: 103 });
  assert.equal(g.timers.size, 0);
});
test('shiny berry: in a League, where no wild battle passes, the one due waits, until steering is about to leave it for the battle; one already on its way is not eaten once in a League or with the adventure paused', () => {
  const league = (g) => { const ST = g.ns.STORY; ST.CHAPTERS[0].league = true; ST.leagueOf = (ch) => (ch === 0 ? [0] : null); };
  const g = berryGame({ wildN: 98, eats: true }); league(g);
  assert.deepEqual(g.berry(), { k: 'place', n: 103 });
  assert.equal(g.timers.size, 0);
  // Steering lands 103 on chapter 2: it leaves the League, and the berry goes in before it does
  const out = berryGame({ wildN: 102, eats: true, stored: { 'cc-shinyAuto': 'true' } }); league(out);
  assert.deepEqual(out.berry(), { k: 'soon', n: 103 });
  for (let i = 0; i < 4 && out.timers.size; i++) out.fire();
  assert.deepEqual([out.clicks, out.calls[0]], [[102], ['go', 2]]);
  for (const stop of [league, (x) => { x.adv.paused = true; }]) {
    const late = berryGame({ wildN: 98, eats: true });
    assert.deepEqual(late.berry(), { k: 'soon', n: 103 });
    stop(late); late.fire();
    assert.deepEqual(late.clicks, []);
  }
});
test('shiny berry: at the recent pace, eats 5 minutes and at least 3 battles ahead, tops up a berry that runs out first, drops a click no longer due, stops after two clicks not taken', () => {
  const g = berryGame({ wildN: 90, eats: false });
  // 120 battles an hour: 5 minutes are 10 battles
  g.run('paceLog.splice(0, paceLog.length, { t: Date.now() - 600e3, n: 70 }, { t: Date.now(), n: 90 })');
  assert.deepEqual(g.berry(), { k: 'at', n: 93 });
  // 10 battles an hour: 5 minutes are under one battle, so it eats 3 battles ahead
  g.pace(90);
  assert.deepEqual(g.berry(), { k: 'at', n: 100 });
  g.state.wildN = 100; g.pace(100);
  // The active berry ends in 10 minutes, before battle 103 comes 18 minutes from now
  g.state.buffs.shiny = { key: 'starf', until: Date.now() + 10 * 60000 };
  assert.deepEqual(g.berry(), { k: 'soon', n: 103 });
  g.state.buffs.shiny.until = Date.now() + 20 * 60000;
  assert.deepEqual(g.berry(), { k: 'lasts', n: 103 });
  g.fire();
  assert.deepEqual(g.clicks, []);
  delete g.state.buffs.shiny;
  g.berry(); g.fire(); g.berry(); g.fire();
  assert.deepEqual(g.clicks, [100, 100]);
  assert.deepEqual(g.berry(), { k: 'failed', n: 103 });
  assert.equal(g.timers.size, 0);
});
test('shiny berry: with berries in the bag and the switch off, a pick for a battle only the berry makes shiny has steering plan for it and eat one in time', () => {
  const g = berryGame({ wildN: 98, eats: true, stored: { 'cc-shinyAuto': 'true', 'cc-berryAuto': 'false', 'cc-shinyPicks': '[]' } });
  assert.equal(g.berry(), null);
  assert.equal(g.run('landNext().n'), 110);
  g.run('chooseShiny(1, 103)');
  const next = g.run('landNext()');
  assert.deepEqual([next.n, next.mult, next.berry], [103, 2, 'starf']);
  assert.deepEqual(g.berry(), { k: 'soon', n: 103 });
  // Steering's move for 103 is due in the same tick; both run
  for (let i = 0; i < 4 && g.timers.size; i++) g.fire();
  assert.deepEqual(g.clicks, [98]);
  // With steering off the pick steers nothing, so no berry is eaten for it
  const off = berryGame({ wildN: 98, eats: true, stored: { 'cc-berryAuto': 'false', 'cc-shinyPicks': '[]' } });
  off.run('chooseShiny(1, 103)');
  assert.equal(off.berry(), null);
  assert.equal(off.run('landNext().n'), 110);
});
// The queue hunts Uncommon 2 on a route with Common 1 and Rare 3, each at the same share; the switch for the target's
// berry on. A click on a berry's cell eats it as the game does: the same berry working adds its hour, another or none
// working starts one on the side the player is on.
function huntGame({ tiers = { 1: 'common', 2: 'uncommon', 3: 'rare' }, bag = { cheri: 1, bluk: 2, nanab: 1 }, stored = {}, more } = {}) {
  const g = game({ queueMode: true, stored: { 'cc-queue': JSON.stringify([{ id: 2, reg: 'unova' }]), 'cc-huntBerry': 'true', ...stored }, more });
  let now = Date.now();
  g.ns.Game.time = g.ns.Game.now = () => now;
  g.ns.Game.tierOf = (id) => ({ key: tiers[id] || 'normal' });
  Object.assign(g.ns.CONFIG.BUFF_BERRIES, { cheri: { family: 'rare', mult: 1, only: 'common' }, bluk: { family: 'rare', mult: 2, tier: 'uncommon' }, nanab: { family: 'rare', mult: 2, tier: 'rare' }, pinap: { family: 'xp', mult: 1.25 } });
  g.ns.STORY.CHAPTERS[0].steps = [{ kind: 'route', name: 'Grass', wild: 2, species: [1, 2, 3] }];
  g.adv.nodes = [{ type: 'wild', name: 'Grass', species: [1, 2, 3] }];
  g.run('spotCache = { stamp: "", maps: new Map() }');
  g.ns.Game.itemCount = (k) => bag[k] || 0;
  const clicks = [];
  g.document.querySelector = (sel) => {
    const k = /data-k="([\w-]+)"/.exec(sel)?.[1], fam = g.ns.CONFIG.BUFF_BERRIES[k]?.family;
    return fam && bag[k] > 0 ? { click: () => {
      clicks.push(k); bag[k]--;
      const b = g.state.buffs[fam], on = b?.key === k && b.until > now && !(b.side === 'from' && g.state.link?.side === 'to');
      g.state.buffs[fam] = { key: k, until: (on ? b.until : now) + 3600e3, side: g.state.link?.side };
    } } : null;
  };
  // The pending click of a switch, as its timer fires
  const fireTimer = (name) => { const id = g.run(name), t = g.timers.get(id); assert.ok(t, `${name} scheduled`); g.timers.delete(id); t.fn(); };
  // A tick, then what a switch says
  const look = (name) => { g.run('tick()'); return JSON.parse(g.run(`JSON.stringify(${name})`)); };
  return { ...g, bag, clicks, fireTimer, look, at: (t) => { now = t; }, now: () => now };
}
test('queue target berry: eats the rarity berry its target is met most with in the chapter you are in, keeps it going, then says when none is left', () => {
  const g = huntGame();
  // A run's share of 2 is 20 battles' worth; Bluk takes it to 30, Nanab to 15, Cheri rules it out
  assert.deepEqual(g.look('huntState'), { key: 'bluk', from: 20, to: 30, upto: 2, sig: 'bluk<null', k: 'soon', rules: true });
  g.fireTimer('huntQueued');
  assert.deepEqual(g.clicks, ['bluk']);
  assert.deepEqual(g.look('huntState'), { k: 'on', key: 'bluk', m: 60, rules: true });
  assert.equal(g.run('huntQueued'), null);
  // With under 2 minutes left, another of the same adds its hour
  g.at(g.now() + 3600e3 - 90e3);
  assert.equal(g.look('huntState').k, 'renew');
  g.fireTimer('huntQueued');
  assert.deepEqual(g.clicks, ['bluk', 'bluk']);
  assert.deepEqual(g.look('huntState'), { k: 'on', key: 'bluk', m: 62, rules: true });
  // The bag empty, it says so as the berry runs out
  g.at(g.state.buffs.rare.until - 60e3);
  assert.deepEqual(g.look('huntState'), { k: 'out', key: 'bluk', m: 1, rules: true });
  assert.equal(g.run('huntQueued'), null);
  assert.deepEqual(g.calls.filter(([k]) => k === 'save'), []);
});
test('queue target berry: replaces another rarity berry only for 10% more, names one it lacks, drops a click no longer due, and waits for the hunted chapter', () => {
  const g = huntGame();
  // Nanab eaten by hand: Bluk doubles the target's battles, so it replaces it
  g.state.buffs.rare = { key: 'nanab', until: g.now() + 600e3 };
  assert.deepEqual(g.look('huntState'), { key: 'bluk', from: 15, to: 30, upto: 2, sig: 'bluk<nanab', k: 'soon', rules: true });
  // Without Bluk, nothing in the bag beats Nanab's 15 by 10% (Cheri rules the target out); Bluk is named, and the click
  // waiting for it is dropped
  g.bag.bluk = 0;
  assert.deepEqual(g.look('huntState'), { k: 'none', key: 'bluk', rules: true });
  g.fireTimer('huntQueued');
  assert.deepEqual(g.clicks, []);
  // A target no rarity berry favours: nothing is eaten
  const plain = huntGame({ tiers: {} });
  assert.deepEqual(plain.look('huntState'), { k: 'nohelp', rules: true });
  assert.equal(plain.run('huntQueued'), null);
  // Hunted in another chapter: it waits there; the switch off: nothing
  g.bag.bluk = 2; g.adv.chapter = 1;
  assert.deepEqual(g.look('huntState'), { k: 'wait', rules: false });
  g.adv.chapter = 0; g.run('setHuntBerry(false)');
  assert.equal(g.look('huntState'), null);
  assert.equal(g.values.get('cc-huntBerry'), 'false');
});
test('queue target berry: a stone is farmed with the berry its family is met most with where and when it drops', () => {
  const g = stoneGame();
  g.phase('night'); g.run('tick()'); g.fire();
  assert.equal(g.adv.chapter, 1);
  g.run('huntBerry = true');
  // Route 3 by night meets Charmander (Uncommon) half the time: Bluk takes its family to two thirds
  g.ns.Game.tierOf = (id) => ({ key: id === 4 ? 'uncommon' : 'common' });
  Object.assign(g.ns.CONFIG.BUFF_BERRIES, { cheri: { family: 'rare', mult: 1, only: 'common' }, bluk: { family: 'rare', mult: 2, tier: 'uncommon' } });
  g.ns.Game.itemCount = (k) => (k === 'bluk' ? 1 : 0);
  g.document.querySelector = (sel) => (sel === '#bag-panel .bag-cell[data-k="bluk"]:not(.empty)' ? { click() {} } : null);
  g.run('tick()');
  const s = JSON.parse(g.run('JSON.stringify(huntState)'));
  assert.equal(s.k, 'soon'); assert.equal(s.key, 'bluk'); assert.equal(s.from, 1); assert.ok(Math.abs(s.to - 4 / 3) < 1e-9);
  // Hordes counted, each of their foes rolling: 1 + 0.025 × 4 rolls a battle
  g.ns.CONFIG.HORDE = { REGION: 'kalos', CHANCE: 0.025, SIZE: 5, ONLY: [] };
  g.ns.STORY.regionUnlocked = () => true;
  assert.ok(Math.abs(g.run('huntMeets(1, new Set([4]), { rare: null, dex: 1 }, dropOf("charizardite-x"))') - 1.1) < 1e-9);
  assert.equal(g.run('huntMeets(1, new Set([4]), { rare: null, dex: 1 })'), 1);
  // By day it drops nowhere, so no berry is eaten for it
  g.phase('day'); g.run('tick()');
  assert.notEqual(JSON.parse(g.run('JSON.stringify(huntState)'))?.k, 'soon');
  assert.deepEqual(g.touched, []);
});
test('berries kept working: a lit berry goes in while its family has none working, the strongest lit one in the bag first, and again with under 2 minutes left', () => {
  const g = huntGame({ stored: { 'cc-huntBerry': 'false', 'cc-renew': '["pinap","razz","golden"]' }, bag: { pinap: 3, razz: 2, golden: 0 } });
  Object.assign(g.ns.CONFIG.BUFF_BERRIES, { razz: { family: 'capture', mult: 1.25, rank: 1 }, golden: { family: 'capture', mult: 1.5, rank: 2 } });
  // Nothing working: Pinap goes in, then Razz, with no Golden Razz in the bag
  assert.deepEqual(g.look('renewState'), { k: 'soon', key: 'pinap', start: true });
  g.fireTimer('renewQueued');
  assert.deepEqual(g.look('renewState'), { k: 'soon', key: 'razz', start: true });
  g.fireTimer('renewQueued');
  assert.deepEqual(g.clicks, ['pinap', 'razz']);
  assert.equal(g.look('renewState'), null);
  // A Golden Razz in the bag now does not replace the Razz working
  g.bag.golden = 1;
  assert.equal(g.look('renewState'), null);
  // Under 2 minutes left: the same again, its hour stacking on
  g.at(g.now() + 3600e3 - 90e3);
  assert.deepEqual(g.look('renewState'), { k: 'soon', key: 'pinap' });
  g.fireTimer('renewQueued');
  assert.equal(g.state.buffs.xp.until - g.now(), 90e3 + 3600e3);
  assert.deepEqual(g.look('renewState'), { k: 'soon', key: 'razz' });
  g.fireTimer('renewQueued');
  // Both long run out (the page closed, say): back in, the Golden Razz ahead of the Razz
  g.at(g.state.buffs.capture.until + 3 * 3600e3);
  assert.deepEqual(g.look('renewState'), { k: 'soon', key: 'pinap', start: true });
  g.fireTimer('renewQueued');
  assert.deepEqual(g.look('renewState'), { k: 'soon', key: 'golden', start: true });
  g.fireTimer('renewQueued');
  assert.deepEqual(g.clicks, ['pinap', 'razz', 'pinap', 'razz', 'pinap', 'golden']);
});
test('berries kept working: with hours set, every lit berry is topped up until it has more than that left, the one with the least first, and never past what the game stacks; one the bag runs out of is said', () => {
  const g = huntGame({ stored: { 'cc-huntBerry': 'false', 'cc-renew': '["pinap","razz"]', 'cc-renewMin': '3' }, bag: { pinap: 20, razz: 3 } });
  Object.assign(g.ns.CONFIG, { BUFF_STACK: 8, BUFF_MIN: 60 });
  Object.assign(g.ns.CONFIG.BUFF_BERRIES, { razz: { family: 'capture', mult: 1.25, rank: 1 } });
  const eat = () => { let n = 0; while (g.look('renewState')?.k === 'soon') { g.fireTimer('renewQueued'); assert.ok(++n < 30); } return g.clicks.splice(0); };
  const left = (fam) => (g.state.buffs[fam].until - g.now()) / 3600e3;
  // Turn about, until each has more than 3 hours; the Razz runs out of the bag on its way there
  assert.deepEqual(eat(), ['pinap', 'razz', 'pinap', 'razz', 'pinap', 'razz', 'pinap']);
  assert.deepEqual([left('xp'), left('capture')], [4, 3]);
  assert.deepEqual(g.look('renewState'), { k: 'none', key: 'razz' });
  // An hour on, one more; just before it, none
  g.at(g.now() + 3599e3); assert.deepEqual(eat(), []);
  g.at(g.now() + 1e3); assert.deepEqual(eat(), ['pinap']);
  // The most there is to set: 7, from where another adds its whole hour; more asked for is cut to that, 0 goes back to
  // the last minutes, and what is no number changes nothing
  g.run('setRenewMin(12)'); assert.equal(g.values.get('cc-renewMin'), '7');
  eat(); assert.equal(left('xp'), 8);
  g.run('setRenewMin("x")'); assert.equal(g.run('renewMin'), 7);
  g.run('setRenewMin(0)'); g.at(g.now() + 7.9 * 3600e3); assert.deepEqual(eat(), []);
  g.at(g.now() + 5 * 60e3); assert.deepEqual(eat(), ['pinap']);
  // Another berry of the family eaten by hand is not topped up, nor replaced
  g.ns.CONFIG.BUFF_BERRIES.lansat = { family: 'xp', mult: 1.5 };
  g.state.buffs.xp = { key: 'lansat', until: g.now() + 600e3 }; g.run('setRenewMin(7)');
  assert.deepEqual(eat(), []);
});
test("berries kept working: never over another berry of the family, nor while paused or where the queue's target berry rules; one the bag lacks is said when nothing else is due", () => {
  const g = huntGame({ stored: { 'cc-huntBerry': 'false', 'cc-renew': '["pinap","nanab"]' }, bag: { pinap: 0, nanab: 1, bluk: 1 } });
  // Bluk eaten by hand: Nanab waits for it to run out; Pinap is due but none is held, so that is what it says
  g.state.buffs.rare = { key: 'bluk', until: g.now() + 60e3 };
  assert.deepEqual(g.look('renewState'), { k: 'none', key: 'pinap', start: true });
  assert.equal(g.run('renewQueued'), null);
  // Bluk out: Nanab goes in, ahead of the Pinap the bag lacks
  g.at(g.now() + 61e3);
  assert.deepEqual(g.look('renewState'), { k: 'soon', key: 'nanab', start: true });
  g.adv.paused = true; assert.equal(g.look('renewState'), null); g.adv.paused = false;
  // The queue's target berry rules the rare family: Bluk is its pick, and Nanab is left to it
  g.run('huntBerry = true');
  assert.equal(g.look('huntState').key, 'bluk');
  assert.deepEqual(g.look('renewState'), { k: 'none', key: 'pinap', start: true });
  // Turned off: forgotten
  g.run('setRenew("pinap", false)');
  assert.equal(g.values.get('cc-renew'), '["nanab"]');
  assert.equal(g.look('renewState'), null);
});
test('berries kept working: where no wild battle passes, the berries only wild battles use wait, and that is said once one of them has run out; the capture berry is kept wherever a Ball is thrown, but at Arceus, whose Ball holds at a fixed rate', () => {
  const g = huntGame({ stored: { 'cc-huntBerry': 'false', 'cc-qauto': 'false', 'cc-renew': '["bluk"]' }, bag: { bluk: 2 }, more: () => ({ LegendZones: { ZONES: [], ROAM_ZONES: [], get: (id) => ({ id, wb: id === 493 }) } }) });
  const at = (adv) => { Object.assign(g.adv, { event: null, zone: null, league: null, tower: null, chapter: 0 }, adv); return Array.from(g.run('WILD_FAMILIES.filter((f) => worksHere(f))')); };
  g.ns.STORY.CHAPTERS.push({ league: true, steps: [{ kind: 'gym', name: 'Room' }] });
  const all = ['capture', 'dex', 'horde', 'rare', 'roam', 'shiny'];
  assert.deepEqual(at({}), all);
  assert.deepEqual(at({ event: { key: 'x' } }), ['capture']);
  assert.deepEqual(at({ zone: { id: 1, foe: 1, back: 0 } }), ['capture']);
  for (const adv of [{ zone: { id: 493, foe: 493, back: 0 } }, { zone: { id: 1, foe: 1, elite: 2 } }, { zone: { id: 1, foe: 1, mch: 'x' } }, { zone: { id: 1, foe: 1, riddle: true } }, { league: { tier: 1 } }, { tower: { floor: 1 } }, { chapter: 3 }]) assert.deepEqual(at(adv), [], JSON.stringify(adv));
  assert.equal(g.run('worksHere("xp") && worksHere("money")'), true);
  // In the League: Bluk is not eaten, and the card says why; on a route again it goes in
  assert.deepEqual(g.look('renewState'), { k: 'place' }); assert.equal(g.run('renewQueued'), null);
  at({});
  assert.deepEqual(g.look('renewState'), { k: 'soon', key: 'bluk', start: true });
  g.fireTimer('renewQueued');
  // Still working when you come back to the League: nothing to say
  at({ chapter: 3 }); assert.equal(g.look('renewState'), null);
});
test('pause: the hunt, the berry switches and the coin drops stop together, the switches staying as set, and eat nothing until Resume, after a reload too', () => {
  const stored = { 'cc-huntBerry': 'false', 'cc-renew': '["pinap"]', 'cc-berryAuto': 'true', 'cc-pushAuto': 'true' };
  // The coin pusher's table is open and takes every drop
  const make = (kept) => { const g = withModes(huntGame({ stored: { ...stored, ...kept }, bag: { pinap: 3 } })); g.run('pushAutoNext = () => {}'); return g; };
  const g = make();
  const on = (x) => [x.run('autoMode()'), x.run('pushAuto'), x.run('berryAuto'), x.run('[...renewKeys].join()'), x.run('extrasOn().join()')];
  assert.deepEqual(on(g), ['queue', true, true, 'pinap', 'berries,drops']);
  assert.equal(g.look('renewState').k, 'soon');
  g.run('pauseAll()');
  assert.deepEqual(on(g), [null, false, true, 'pinap', '']);
  assert.equal(g.look('renewState'), null);
  assert.equal(g.timers.size, 0); assert.deepEqual(g.clicks, []);
  const again = make(Object.fromEntries(g.values));
  assert.deepEqual(on(again), [null, false, true, 'pinap', '']); assert.equal(again.look('renewState'), null);
  again.run('resumeAll()');
  assert.deepEqual(on(again), ['queue', true, true, 'pinap', 'berries,drops']);
  assert.equal(again.look('renewState').k, 'soon');
  assert.deepEqual([again.values.has('cc-resting'), again.values.has('cc-lastMode')], [false, false]);
});
test('pause: steering or the coin drops switched on by hand after it, then off again, stay off through Resume, which brings back the rest', () => {
  const g = withModes(huntGame({ stored: { 'cc-shinyAuto': 'true', 'cc-pushAuto': 'true' } }));
  g.run('pushAutoNext = () => {}');
  const on = () => [g.run('autoMode()'), g.run('shinyAuto'), g.run('pushAuto')];
  g.run('pauseAll(); setPushAuto(true); setPushAuto(false)');
  assert.deepEqual(on(), [null, false, false]);
  g.run('resumeAll()');
  assert.deepEqual(on(), ['queue', true, false]);
  g.run('pauseAll(); setShinyAuto(true); setShinyAuto(false); resumeAll()');
  assert.deepEqual(on(), ['queue', false, false]);
  // Left on, a second Pause takes them again
  g.run('pauseAll(); setPushAuto(true); pauseAll(); resumeAll()');
  assert.deepEqual(on(), ['queue', false, true]);
  // The drops alone were paused: off again, nothing is left to bring back
  g.run('setMode("off"); pauseAll(); setPushAuto(true); setPushAuto(false)');
  assert.deepEqual([g.run('lastMode'), g.values.has('cc-lastMode')], [null, false]);
});
test('pause: with the berry switches alone on, Pause rests them and Resume wakes them; so does switching a berry on, or a mode', () => {
  const make = () => withModes(huntGame({ stored: { 'cc-huntBerry': 'false', 'cc-qauto': 'false', 'cc-renew': '["pinap"]' }, bag: { pinap: 3, bluk: 3 } }));
  const g = make(), rests = () => [g.run('resting'), g.look('renewState')?.k ?? null];
  assert.deepEqual(rests(), [false, 'soon']);
  g.run('pauseAll()'); assert.deepEqual([...rests(), g.run('lastMode'), g.timers.size], [true, null, null, 0]);
  g.run('resumeAll()'); assert.deepEqual(rests(), [false, 'soon']);
  g.run('pauseAll(); setRenew("bluk", true)'); assert.deepEqual(rests(), [false, 'soon']);
  g.run('pauseAll(); setMode("queue")'); assert.deepEqual(rests(), [false, 'soon']);
  g.run('setMode("off"); pauseAll()'); assert.equal(g.run('resting'), true);
  // The last one switched off: nothing is left to rest
  g.run('setRenew("pinap", false); setRenew("bluk", false)');
  assert.deepEqual([g.run('resting'), g.values.has('cc-resting')], [false, false]);
});
test('berries kept working: on the side an expedition opened, a berry eaten before it works not, so it is shown out and the lit one goes in afresh', () => {
  const g = huntGame({ stored: { 'cc-huntBerry': 'false', 'cc-renew': '["pinap"]' }, bag: { pinap: 2 } });
  g.ns.Game.homeKey = (reg) => reg;
  g.state.buffs.xp = { key: 'pinap', until: g.now() + 5 * 3600e3, side: 'from' };
  g.state.link = { from: 'kanto', to: 'unova', side: 'to' };
  assert.equal(g.run('berryKeyLeft("pinap")'), 0);
  assert.deepEqual(g.look('renewState'), { k: 'soon', key: 'pinap', start: true });
  g.fireTimer('renewQueued');
  assert.deepEqual(g.clicks, ['pinap']);
  assert.equal(g.run('berryKeyLeft("pinap")'), 3600e3);
  assert.equal(g.look('renewState'), null);
});
test("shiny berry: none is eaten for a battle whose shiny nothing in reach catches, even with the capture berries in the bag; steering plans for the next shiny", () => {
  // The one ball misses at 103 whatever is met there (its shake rolls beat 0.6, the chance cap); a capture berry doubling
  // the chance makes it hold
  const uncaught = (capture) => {
    const g = berryGame({ wildN: 98, eats: true }), roll = g.ns.Game.fixedRoll, count = g.ns.Game.itemCount;
    g.ns.Game.fixedRoll = (key, n, slot) => (key === 'wildcatch' && n === 103 ? 0.99 : roll(key, n, slot));
    g.ns.CONFIG.BUFF_BERRIES.lum = { family: 'capture', mult: 2 };
    g.ns.Game.itemCount = (key) => (key === 'lum' ? capture : count(key));
    return g;
  };
  const g = uncaught(0);
  assert.deepEqual(g.berry(), { k: 'miss', n: 103 });
  assert.equal(g.timers.size, 0);
  assert.equal(g.run('landNext().n'), 110);
  // With that capture berry in the bag it is caught, so a shiny berry is eaten for it
  const held = uncaught(1);
  assert.deepEqual(held.berry(), { k: 'soon', n: 103 });
  held.fire();
  assert.deepEqual(held.clicks, [98]);
  assert.equal(held.run('landNext().n'), 103);
});
// Kanto holds chapter 2 and its Pokédex is complete, which doubles its rate: 101 is shiny only there, 130 anywhere
function completeGame(picks, stored = {}) {
  const g = shinyGame({ shiny: [], stored: { 'cc-shinyPicks': JSON.stringify(picks), ...stored } });
  Object.assign(g.ns.STORY, { REGIONS: [{ key: 'unova' }, { key: 'kanto' }], regionOf: (ch) => ({ key: ch === 2 ? 'kanto' : 'unova' }), regionUnlocked: () => true });
  Object.assign(g.ns.Game, {
    shinyRate: (reg) => (reg === 'kanto' ? 0.02 : 0.01),
    fixedRoll: (key, n) => (key === 'wild' ? ({ 101: 0.015, 130: 0.001 })[n] ?? 0.9 : key === 'wildcatch' ? 0.1 : 0.4),
  });
  return g;
}
test('shiny: a battle shiny only in a region whose Pokédex is complete is listed with that region, steered there, and never held on a run elsewhere', () => {
  const g = completeGame([333]), f = g.run('shinyForecast()');
  assert.equal(f.now, 130);
  assert.deepEqual(Array.from(f.away, (h) => [h.n, Array.from(h.away)]), [[101, ['kanto']]]);
  assert.equal(g.run('landNext().n'), 101);
  g.run('tick()'); g.fire();
  assert.deepEqual(g.calls, [['go', 2]]);
  // Only Unova gives species 1: this run meets 101, which is not shiny there, so steering holds nothing and moves nowhere
  const u = completeGame([1]);
  assert.equal(u.run('numberedAhead(ADV()).some((x) => x.n === 101)'), true);
  u.run('tick()');
  assert.equal(u.timers.size, 0);
  assert.deepEqual(u.calls, []);
  assert.equal(u.run('landPlan().stay'), null);
  const s = u.run('shinyStep()');
  assert.deepEqual([s.i, s.n, Array.from(s.away)], [-1, 101, ['kanto']]);
});
test('shiny landing: pioneering a new region, a target shiny only back where the Pokédex is complete is steered to with the capture berry in the bag kept there, eaten once across', () => {
  // Unova is the side the expedition opened (to); Kanto's bag, with the one Golden Razz Berry, waits on the side it left
  // from, the game swapping the bags as you cross
  const g = completeGame([333]), link = { from: 'kanto', to: 'unova', side: 'to' }, bags = { to: {}, from: { 'golden-razz': 1 } }, eaten = [];
  const roll = g.ns.Game.fixedRoll, go = g.ns.Screens.adventure.goChapter;
  g.state.link = link;
  g.ns.CONFIG.BUFF_BERRIES['golden-razz'] = { family: 'capture', mult: 1.5 };
  g.ns.Game.DEX[333].captureRate = 255;   // 0.6 alone, 0.9 with the berry
  Object.assign(g.ns.Game, {
    fixedRoll: (key, n, slot) => (key === 'wildcatch' ? [0.2, 0.9, 0.3, 0.1][slot] : roll(key, n, slot)),   // the one ball needs 0.9 ** 4
    groupOf: (reg) => (reg === link.to ? 'to' : 'from'),
    itemCount: (key) => bags[link.side][key] || 0,
    withWallet: (side, fn) => { const was = link.side; link.side = side; try { return fn(); } finally { link.side = was; } },
  });
  g.ns.Screens.adventure.goChapter = (ch) => { go(ch); link.side = ch === 2 ? 'from' : 'to'; };
  g.document.querySelector = (sel) => {
    const k = /data-k="([^"]+)"/.exec(sel)?.[1];
    return k && bags[link.side][k] > 0 ? { click() { eaten.push(`${k}@${link.side}`); bags[link.side][k]--; g.state.buffs.capture = { key: k, until: Date.now() + 3600000, side: link.side }; } } : null;
  };
  // The berry in Kanto's bag holds the ball there
  const hit = JSON.parse(g.run('JSON.stringify(landOdds({ type: "wild", species: [333] }, 2, 101).hits[0])'));
  assert.deepEqual([hit.berry, hit.eat, !!hit.lack], ['golden-razz', true, false]);
  // Steering crosses to Kanto first, the berry waiting for it
  g.run('tick()');
  assert.equal(g.timers.size, 1); assert.equal(JSON.parse(g.run('JSON.stringify(catchState)')).k, 'soon');
  g.fire();
  assert.deepEqual(g.calls, [['go', 2]]); assert.deepEqual(eaten, []);
  // Across, it comes out of Kanto's bag ahead of the landing restart
  g.run('tick()'); g.fire(); g.fire();
  assert.deepEqual(eaten, ['golden-razz@from']); assert.deepEqual(g.calls.at(-1), ['restart', 2]);
});
test('shiny list: reaches the same battle in every opened region, so moving where a complete Pokédex doubles the rate keeps the later shinies listed', () => {
  // Unova at 0.01 is shiny at 110, 120 and 140; Kanto, its Pokédex complete, at 0.02 at 105, 115, 125 and 135 as well
  const g = completeGame([333]);
  const roll = { 105: 0.015, 110: 0.005, 115: 0.015, 120: 0.005, 125: 0.015, 135: 0.015, 140: 0.005 };
  g.ns.Game.fixedRoll = (key, n) => (key === 'wild' ? roll[n] ?? 0.9 : key === 'wildcatch' ? 0.1 : 0.4);
  const listed = () => Array.from(g.run('shinyList(shinyForecast())'), (h) => [h.n, h.away ? Array.from(h.away) : []]);
  // In Unova those only Kanto gives are marked as Kanto's
  assert.deepEqual(listed(), [[105, ['kanto']], [110, []], [115, ['kanto']], [120, []], [125, ['kanto']], [135, ['kanto']], [140, []]]);
  // In Kanto every one is shiny here, and the list runs as far
  g.adv.chapter = 2;
  assert.deepEqual(listed(), [[105, []], [110, []], [115, []], [120, []], [125, []], [135, []], [140, []]]);
});
test('shiny: a battle only the shiny berry makes shiny in a region whose Pokédex is complete is listed with that region, and steering alone goes there and eats one for it', () => {
  // With a berry doubling the rate, 115 (rolling 0.03) is shiny in Kanto (0.04) and not in Unova (0.02)
  const berried = (stored) => {
    const g = completeGame([333], { 'cc-berryAuto': 'true', ...stored }), roll = g.ns.Game.fixedRoll;
    g.state.wildN = 105;
    g.ns.Game.fixedRoll = (key, n) => (key === 'wild' && n === 115 ? 0.03 : roll(key, n));
    g.ns.CONFIG.BUFF_BERRIES.starf = { family: 'shiny', mult: 2 };
    g.ns.Game.itemCount = (key) => (key === 'starf' ? 2 : 0);
    return g;
  };
  const g = berried({});
  assert.deepEqual(Array.from(g.run('shinyForecast()').away, (h) => [h.n, h.plain, Array.from(h.away)]), [[115, false, ['kanto']]]);
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(landNext())')), { n: 115, mult: 2, berry: 'starf' });
  assert.equal(g.run('berryDue().n'), 115);
  // Steering off, nothing takes you to Kanto: no berry for it, and the next shiny is the plain one
  const off = berried({ 'cc-shinyAuto': 'false' });
  assert.equal(off.run('berryDue()'), null);
  assert.equal(off.run('landNext().n'), 130);
});
test("shiny: battles shiny only in another region are marked over the whole list, not only up to the third shiny at that region's rate", () => {
  // 101 to 104 are shiny only in Kanto (0.015 under its doubled 0.02); the list runs to 130, the next shiny here
  const g = completeGame([333]);
  g.ns.Game.fixedRoll = (key, n) => (key === 'wild' ? ({ 101: 0.015, 102: 0.015, 103: 0.015, 104: 0.015, 130: 0.001 })[n] ?? 0.9 : key === 'wildcatch' ? 0.1 : 0.4);
  assert.deepEqual(Array.from(g.run('shinyForecast()').away, (h) => h.n), [101, 102, 103, 104]);
});
test('shiny list: runs to the sixth shiny at the base rate, carries on as the save moves, starts over on a handback', () => {
  const g = shinyGame({ shiny: [] }), rolls = [];
  const plan = { 102: 0.005, 104: 0.015, 107: 0.005, 109: 0.005, 111: 0.015, 115: 0.005, 118: 0.005, 120: 0.005, 122: 0.015, 125: 0.005 };
  g.ns.Game.fixedRoll = (key, n) => (key === 'wild' ? (rolls.push(n), plan[n] ?? 0.9) : 0.4);
  const ahead = () => Array.from(g.run('shinyAhead(wildNext(), 0.01, 0.02)'), (h) => (h.plain ? h.n : -h.n));
  assert.deepEqual(ahead(), [102, -104, 107, 109, -111, 115, 118, 120]);
  assert.equal(rolls.length, 21);   // 100 to 120
  g.state.wildN = 105;
  assert.deepEqual(ahead(), [107, 109, -111, 115, 118, 120, -122, 125]);
  assert.equal(rolls.length, 26);   // only 121 to 125 are new
  g.state.wildN = 104;
  assert.deepEqual(ahead(), [-104, 107, 109, -111, 115, 118, 120, -122, 125]);
  assert.equal(rolls.length, 48);   // 104 to 125 again
});
test('shiny recommendations: the guide order, the wild form whose one ball lands most often, the lower on a tie, none whose shiny is held', () => {
  const g = shinyGame();
  Object.assign(g.ns.Game.PREVO, { 289: { from: 288, level: 36 }, 288: { from: 287, level: 18 }, 445: { from: 444, level: 48 }, 444: { from: 443, level: 24 } });
  Object.assign(g.ns.Game.DEX, { 287: { captureRate: 255 }, 288: { captureRate: 120 }, 443: { captureRate: 45 }, 444: { captureRate: 45 }, 589: { captureRate: 75 }, 609: { captureRate: 45 }, 530: { captureRate: 60 }, 235: { captureRate: 45 } });
  g.ns.STORY.CHAPTERS[2].league = true;
  g.run(`spotIndex = () => new Map([[287, [{ ch: 1 }]], [288, [{ ch: 0 }]], [443, [{ ch: 0 }]], [444, [{ ch: 1 }]],
    [589, [{ ch: 0, st: {} }]], [609, [{ ch: 1, ph: 'dust' }]], [530, [{ ch: 2 }]], [235, [{ ch: 0 }]]])`);
  const recs = g.run('shinyRecs()');
  assert.deepEqual(Array.from(recs, (r) => [r.rank, r.target, r.id, r.score, +r.p.toFixed(4)]), [[2, 289, 287, 98, 0.6], [7, 445, 443, 69, 0.1059]]);
  assert.deepEqual(Array.from(recs[0].steps, (s) => s.level), [18, 36]);
  // 589 only as a fixed encounter, 609 only from a phenomenon and 530 only in a league chapter are left out, and 235
  // on a route all the same: the guide ranks it past its first 100
  // A shiny held now, of the species or of a lower form that evolves into it, drops the species at once, while the
  // route list is still cached; one no longer held (lost) does not
  g.ns.Game.dexState = (id, shiny) => (shiny && id === 289 ? 'caught' : 'seen');
  assert.deepEqual(Array.from(g.run('shinyRecs()'), (r) => r.target), [445]);
  g.ns.Game.dexState = (id, shiny) => (shiny && id === 444 ? 'caught' : shiny && id === 288 ? 'lost' : 'seen');
  assert.deepEqual(Array.from(g.run('shinyRecs()'), (r) => r.target), [289]);
});
test('shiny owned: a species counts as owned with its own shiny held, a lower form\'s (which evolves into it), a higher one\'s (which breeds the eggs it hatches from) or a Mega\'s', () => {
  const g = shinyGame();
  Object.assign(g.ns.Game.PREVO, { 289: { from: 288, level: 36 }, 288: { from: 287, level: 18 }, 445: { from: 444, level: 48 }, 444: { from: 443, level: 24 } });
  Object.assign(g.ns.Game.DEX, { 287: {}, 443: {}, 70289: { mega: true } });
  g.ns.FORMS.baseOf = (id) => (id === 70289 ? 289 : id);
  const held = () => [287, 288, 289, 443, 444, 445].map((id) => g.run(`shinyFamilyHeld(${id})`));
  g.ns.Game.dexState = () => 'seen';
  assert.deepEqual(held(), [null, null, null, null, null, null]);
  g.ns.Game.dexState = (id, shiny) => (shiny && id === 287 ? 'caught' : 'seen');
  assert.deepEqual(held(), [287, 287, 287, null, null, null]);
  // One no longer held (lost) does not count
  g.ns.Game.dexState = (id, shiny) => (shiny && id === 289 ? 'caught' : shiny && id === 444 ? 'lost' : 'seen');
  assert.deepEqual(held(), [289, 289, 289, null, null, null]);
  // A shiny 289 that Mega Evolved, held as its Mega, counts for the line, though the game's Pokédex has 289 lost
  g.ns.Game.dexState = (id, shiny) => (shiny && id === 70289 ? 'caught' : shiny && id === 289 ? 'lost' : 'seen');
  assert.deepEqual(held(), [70289, 70289, 70289, null, null, null]);
});
test('shiny targets: a species stands for its best wild form; a stored target no route gives moves to it', () => {
  const g = shinyGame({ stored: { 'cc-shinyPicks': '[289, 288, 445]' } });
  Object.assign(g.ns.Game.PREVO, { 289: { from: 288, level: 36 }, 288: { from: 287, level: 18 } });
  Object.assign(g.ns.Game.DEX, { 287: { captureRate: 255 }, 288: { captureRate: 120 } });
  g.run('spotIndex = () => new Map([[287, [{ ch: 1 }]], [288, [{ ch: 0 }]]])');
  // What the search adds: the form whose one ball lands most often, the species itself when no route gives any
  assert.deepEqual([289, 288, 287, 445].map((id) => g.run(`shinyFormId(${id})`)), [287, 287, 287, 445]);
  // 289 moves to 287; 288, which a route gives, and 445, with no route form, stay
  g.run('normShinyPicks()');
  assert.deepEqual(JSON.parse(g.values.get('cc-shinyPicks')), [288, 445, 287]);
  // On a tie the lower form, which a wild line shows far more often (70:25:5): Deino for Hydreigon, all three on routes
  Object.assign(g.ns.Game.PREVO, { 635: { from: 634, level: 64 }, 634: { from: 633, level: 50 } });
  Object.assign(g.ns.Game.DEX, { 633: { captureRate: 45 }, 634: { captureRate: 45 }, 635: { captureRate: 45 } });
  g.run(`routeWildCache = { key: '', ids: new Set() }; spotIndex = () => new Map([[633, [{ ch: 1 }]], [634, [{ ch: 1 }]], [635, [{ ch: 1 }]]])`);
  assert.equal(g.run('shinyFormId(635)'), 633);
});
test('shiny landing goal: earlier targets first while the tries left still land them more likely than not', () => {
  const g = shinyGame();
  const o = (...hits) => ({ hits: hits.map(([id, p, ok = true]) => ({ id, p, ok })) });
  const goal = (opts, picks, left) => Array.from(g.run(`landGoal(${JSON.stringify(opts)}, new Set(${JSON.stringify(picks)}), ${left})`));
  // The first target goes first wherever a place gives it at a fair chance, even with a later one likelier elsewhere
  assert.deepEqual(goal([o([588, 0.263]), o([607, 0.737])], [588, 607], 10), [588]);
  // A target this battle gives nowhere, or only where its ball fails, hands over to the next
  assert.deepEqual(goal([o([607, 0.737])], [588, 607], 10), [588, 607]);
  assert.deepEqual(goal([o([588, 0.737, false]), o([607, 0.737])], [588, 607], 10), [588, 607]);
  // A long shot keeps first place only while the tries left make it likely: 10% a try is 65% over ten, 47% over six
  assert.deepEqual(goal([o([588, 0.1]), o([607, 0.737])], [588, 607], 10), [588]);
  assert.deepEqual(goal([o([588, 0.1]), o([607, 0.737])], [588, 607], 6), [588, 607]);
  // A third target waits while the first two are in reach
  assert.deepEqual(goal([o([607, 0.737]), o([43, 1])], [588, 607, 43], 10), [588, 607]);
});
test('shiny landing: moves where a fresh run puts the shiny on a target, after a bounded wait', () => {
  const g = shinyGame();
  g.run('tick()');
  assert.equal(g.timers.size, 1); assert.match(g.frames.at(-1), /重开到/);
  const delay = [...g.timers.values()][0].ms; assert.ok(delay >= 1500 && delay <= 4000);
  g.fire(); assert.deepEqual(g.calls, [['go', 2]]); assert.equal(g.run('landRun.moves'), 1);
});
test('shiny landing: holds a run that already puts the shiny on a target; the chapter replay waits until it passes', () => {
  const g = shinyGame({ stored: { 'cc-auto': 'true' } });
  g.adv.nodes[1].species = [333];
  g.run('tick()');
  assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /^本轮第 2 步：333/);
  g.state.wildN = 102; g.adv.node = 2; g.run('tick()');
  assert.equal(g.timers.size, 1); g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
});
test('shiny landing: a shiny met on another species is met again where a fresh run gives a target; a target is left to the game', () => {
  const g = shinyGame({ wildN: 101, shiny: [100] });
  g.adv.battle = { kind: 'wild', wk: 100, enemies: [{ id: 1, level: 5, shiny: true }] };
  g.run('tick()'); assert.match(g.frames.at(-1), /这只异色是1，不是目标/);
  g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
  const h = shinyGame({ wildN: 101, shiny: [100] });
  h.adv.battle = { kind: 'wild', wk: 100, enemies: [{ id: 333, level: 5, shiny: true }] };
  h.run('tick()'); assert.equal(h.timers.size, 0); assert.match(h.frames.at(-1), /异色333出现了/);
});
test('shiny landing: a move is dropped when its shiny passes, the targets go or the destination stops giving one', () => {
  for (const change of [
    g => { g.state.wildN = 102; },
    g => { g.run('shinyPicks.clear()'); },
    g => { g.phase('night'); },
  ]) {
    const g = shinyGame(); g.run('tick()'); change(g); g.fire(); assert.deepEqual(g.calls, []);
  }
});
test("shiny landing: the battle's own shake rolls decide the one ball, so a target it misses is never steered to", () => {
  const g = shinyGame();
  g.rolls.catch = [0.2, 0.9, 0.3, 0.1];
  assert.ok(Math.abs(g.run('catchNeed(101)') - 0.9 ** 4) < 1e-12);
  g.ns.Game.DEX[333].captureRate = 255;
  assert.equal(g.run('catchChance(333, 1)'), 0.6); assert.ok(Math.abs(g.run('catchChance(333, 1.5)') - 0.9) < 1e-12);
  g.ns.CONFIG.BUFF_BERRIES['golden-razz'] = { family: 'capture', mult: 1.5 };
  const o = g.run('landOdds({ type: "wild", species: [333] }, 2, 101)');
  assert.deepEqual([o.p, o.hits[0].ok, o.hits[0].berry], [0, false, 'golden-razz']);
  assert.equal(g.run('landOdds({ type: "wild", species: [333], veil: ["normal"] }, 2, 101).hits.length'), 0);
  // Nothing is steered to; the shiny, step 2 of this run, holds the other modes until its battle is over
  g.run('tick()'); assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /^本轮第 2 步是异色/);
  g.state.buffs.capture = { key: 'golden-razz', until: Date.now() + 600000 };
  g.run('tick()'); assert.equal(g.timers.size, 1);
});
test('shiny landing: a shiny too far ahead is only named, capture off holds back, ten misses give a number up', () => {
  const far = shinyGame({ shiny: [141] }); far.run('tick()');
  assert.equal(far.timers.size, 0); assert.match(far.frames.at(-1), /异色还要 41 场/);
  const off = shinyGame(); off.adv.capture.on = false; off.run('tick()');
  assert.equal(off.timers.size, 0); assert.match(off.frames.at(-1), /自动捕捉没开/);
  const g = shinyGame();
  for (let i = 0; i < 10; i++) { g.run('tick()'); g.fire(); }
  assert.deepEqual(g.calls.slice(0, 2), [['go', 2], ['restart', 2]]); assert.equal(g.calls.length, 10);
  // Given up, steering lets go: back to the chapter it left, where it names the miss
  g.run('tick()'); assert.match(g.frames.at(-1), /回到原来的/); g.fire(); assert.deepEqual(g.calls.at(-1), ['go', 0]);
  g.run('tick()'); assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /已重开 10 次/);
});
test('shiny landing: a target caught with the planned shiny leaves the targets, even with no shiny after it', () => {
  const g = shinyGame(); g.adv.nodes[1].species = [333];
  g.run('tick()');
  g.state.mons.push({ id: 333, shiny: true, wk: 101 }); g.state.wildN = 102; g.adv.node = 2;
  g.run('tick()');
  assert.deepEqual(JSON.parse(g.values.get('cc-shinyPicks')), []); assert.match(g.run('notice'), /抓到了异色333/);
  assert.equal(g.timers.size, 0);
});
test('back to the chapter: once steering lets go, a chapter switch, or steering on its own, goes back to the chapter it left, also after the game moved on; a move by hand or a switch turned off stays', () => {
  const setup = (stored = {}) => {
    const g = shinyGame({ stored });
    for (const ch of [0, 2]) g.ns.STORY.CHAPTERS[ch].steps[0].item = true;
    g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
    g.state.wildN = 102;   // the shiny has passed, and no other is in reach
    return g;
  };
  for (const stored of [{ 'cc-itemAuto': 'true' }, {}]) {
    const g = setup(stored);
    assert.deepEqual(JSON.parse(g.values.get('cc-landHome')), { ch: 0, to: 2, runs: 0, sw: stored['cc-itemAuto'] ? 'items' : null, who: '1:7' });
    g.run('tick()'); assert.match(g.frames.at(-1), /回到原来的/);
    // Back there, it is let go at once: an event entered before the next look, and a run ending after it, leave it so
    g.fire(); assert.deepEqual(g.calls.at(-1), ['go', 0]);
    assert.equal(g.values.has('cc-landHome'), false);
  }
  // The game finished that run and moved on to the next chapter: still away
  const on = setup({ 'cc-itemAuto': 'true' }); on.adv.chapter = 1; on.adv.runs = 1;
  on.run('tick()'); on.fire(); assert.deepEqual(on.calls.at(-1), ['go', 0]);
  // Hidden before going back, the game's loop is pointed at the chapter it goes back to
  const bg = setup({ 'cc-itemAuto': 'true' }); bg.run('onHide()'); assert.deepEqual(bg.adv.loops, [0]);
  for (const [stored, change] of [
    [{ 'cc-itemAuto': 'true' }, g => { g.adv.chapter = 1; }],   // moved by hand
    // Moved by hand after an event, whose loops the game counts with the chapters' runs
    [{ 'cc-itemAuto': 'true' }, g => { g.adv.event = { id: 'x' }; g.adv.runs = 3; g.run('tick()'); g.adv.event = null; g.adv.chapter = 1; }],
    [{ 'cc-itemAuto': 'true' }, g => { g.run('itemAuto = false'); }],
    [{}, g => { g.run('shinyAuto = false'); }],
  ]) {
    const g = setup(stored); change(g); g.run('tick()');
    assert.equal(g.values.has('cc-landHome'), false); assert.equal(g.timers.size, 0);
  }
});
test('back to the chapter: while steering holds its run a replay cannot start it again, so the chapter is kept when the run ends before steering has left; one with nothing to replay there keeps none', () => {
  const moveOn = (g, ch) => { Object.assign(g.adv, { chapter: ch, runs: (g.adv.runs | 0) + 1, node: 0, nodes: [...g.adv.nodes] }); };
  const make = (stored, here = true) => {
    const g = shinyGame({ stored });
    if (here) g.ns.STORY.CHAPTERS[0].steps[0].item = true;
    g.run('tick()'); assert.equal(g.timers.size, 1);   // steering is about to go to chapter 2
    return g;
  };
  // The run ends in the seconds before the move: steering leaves from the chapter the game went on to, and comes back
  // to the one replayed; steering alone comes back to where it left
  for (const [stored, home, here] of [[{ 'cc-itemAuto': 'true' }, 0], [{ 'cc-stepAuto': 'true' }, 0], [{ 'cc-auto': 'true', 'cc-picks': '[1]' }, 0], [{ 'cc-itemAuto': 'true' }, 1, false], [{ 'cc-auto': 'true', 'cc-picks': '[333]' }, 1], [{}, 1]]) {
    const g = make(stored, here);
    moveOn(g, 1);
    g.run('tick()'); g.fire(); g.run('tick()'); g.fire();
    assert.deepEqual(g.calls, [['go', 2]]);
    g.state.wildN = 102;
    g.run('tick()'); g.fire(); assert.deepEqual(g.calls.at(-1), ['go', home], JSON.stringify([stored, here]));
  }
  // Steering lets go before it left: back all the same. Moved by hand meanwhile, you stay there
  const off = make({ 'cc-stepAuto': 'true' }); moveOn(off, 1); off.state.wildN = 102;
  off.run('cancelQueued(); tick()'); off.fire(); assert.deepEqual(off.calls, [['go', 0]]);
  const hand = make({ 'cc-stepAuto': 'true' }); hand.adv.chapter = 1; hand.state.wildN = 102;
  hand.run('cancelQueued(); tick()'); assert.deepEqual([hand.timers.size, hand.values.has('cc-landHome')], [0, false]);
  // Nothing is kept once steering lets go of a run still in its chapter
  const stay = make({ 'cc-stepAuto': 'true' }); assert.equal(stay.values.has('cc-landHome'), true);
  stay.state.wildN = 102; stay.run('cancelQueued(); tick()'); assert.equal(stay.values.has('cc-landHome'), false);
  // The last target caught there: the replay is over, and nothing brings you back
  const got = shinyGame({ stored: { 'cc-auto': 'true', 'cc-picks': '[1]' } });
  got.run('tick()'); got.catchMon(1); got.run('checkCatch()');
  assert.deepEqual([got.run('auto'), got.values.has('cc-landHome')], [false, false]);
});
test('back to the chapter: a target caught while steering is away leaves target replay on for the others of the chapter it goes back to; the last one turns it off, and steering goes back alone', () => {
  for (const [picks, left] of [[[333, 1], [1]], [[333], null]]) {
    const g = shinyGame({ stored: { 'cc-auto': 'true', 'cc-picks': JSON.stringify(picks) } });
    g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
    g.state.wildN = 102; g.catchMon(333);
    g.run('checkCatch()');
    assert.deepEqual([g.run('auto'), JSON.parse(g.values.get('cc-picks'))], [!!left, left || [333]]);
    g.run('tick()'); g.fire(); assert.deepEqual(g.calls.at(-1), ['go', 0]);
  }
  // The game moved on as it played the time away, to the next chapter or through the one it goes back to and on, and the
  // catch is seen meanwhile: still the others of the chapter it goes back to, and it goes back there
  for (const mid of [1, 0]) {
    const on = shinyGame({ stored: { 'cc-auto': 'true', 'cc-picks': '[333,1]' } });
    on.run('tick()'); on.fire(); assert.deepEqual(on.calls, [['go', 2]]);
    on.ns.CatchUp.busy = true;
    on.adv.chapter = mid; on.state.wildN = 102; on.catchMon(333);
    on.run('checkCatch(); tick()');
    assert.deepEqual([on.run('auto'), JSON.parse(on.values.get('cc-picks'))], [true, [1]]);
    on.ns.CatchUp.busy = false; on.adv.chapter = 1; on.state.stats = { awayMs: 60000 };
    on.run('tick()'); on.fire(); assert.deepEqual(on.calls.at(-1), ['go', 0]);
  }
});
test('back to the chapter: Pause while steering is away keeps the way home, after a reload too, and Resume goes back; not once you moved by hand meanwhile', () => {
  const away = (stored = {}) => {
    const g = withModes(shinyGame({ stored: { 'cc-auto': 'true', 'cc-picks': '[1]', ...stored } }));
    return g;
  };
  const g = away();
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
  g.state.wildN = 102;
  g.run('pauseAll(); tick()');
  assert.equal(g.timers.size, 0, 'nothing moves while paused');
  const back = (x) => { x.run('resumeAll()'); x.run('cancelQueued(); tick()'); return x.timers.size ? (x.fire(), x.calls.at(-1)) : null; };
  const again = away(Object.fromEntries(g.values));
  Object.assign(again.adv, { chapter: 2 }); again.state.wildN = 102;
  again.run('tick()'); assert.equal(again.timers.size, 0);
  assert.deepEqual(back(again), ['go', 0]);
  assert.deepEqual(back(g), ['go', 0]);
  const moved = away();
  moved.run('tick()'); moved.fire(); moved.state.wildN = 102;
  moved.run('pauseAll()'); moved.adv.chapter = 1; moved.run('tick()');
  assert.equal(moved.values.has('cc-landHome'), false);
  // Steering turned on alone during the pause: Resume brings the replay back, and it goes on where it was
  const alone = away({ 'cc-shinyAuto': 'false' });
  alone.run('tick(); pauseAll(); setShinyAuto(true); cancelQueued(); tick()'); alone.fire();
  assert.deepEqual(alone.calls, [['go', 2]]);
  alone.state.wildN = 102;
  assert.deepEqual(back(alone), ['go', 0]);
  // That steering off again before Resume: the replay still goes back, but not once a target was picked where it took you
  for (const [pick, to] of [['', ['go', 0]], ['togglePick(333);', null]]) {
    const off = away({ 'cc-shinyAuto': 'false' });
    off.run('tick(); pauseAll(); setShinyAuto(true); cancelQueued(); tick()'); off.fire();
    assert.deepEqual(off.calls, [['go', 2]]);
    off.state.wildN = 102;
    off.run(`setShinyAuto(false); cancelQueued(); tick(); ${pick}`);
    assert.deepEqual(back(off), to);
  }
});
test('back to the chapter: a target picked while paused is for the chapter you are in, and Off after a pause is off: the replay started then stays there', () => {
  const make = () => {
    const g = withModes(shinyGame({ stored: { 'cc-auto': 'true', 'cc-picks': '[1]' } }));
    g.adv.nodes[0].species = [333];
    g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
    g.state.wildN = 102;
    g.run('pauseAll()');
    assert.equal(g.values.has('cc-landHome'), true);
    return g;
  };
  const picked = make();
  picked.run('togglePick(1)');
  assert.equal(picked.values.has('cc-landHome'), true, 'one dropped says nothing of where');
  picked.run('togglePick(333); resumeAll()');
  assert.deepEqual([picked.values.has('cc-landHome'), picked.values.get('cc-picks'), picked.run('auto')], [false, '[333]', true]);
  const off = make();
  off.run('setMode("off"); setMode("chapter")');
  assert.deepEqual([off.values.has('cc-landHome'), off.run('auto')], [false, true]);
  // With no chapter left behind there is none to let go: it joins the others
  const still = withModes(shinyGame({ stored: { 'cc-auto': 'true', 'cc-picks': '[1]', 'cc-shinyAuto': 'false' } }));
  still.run('tick(); pauseAll(); togglePick(333); resumeAll()');
  assert.deepEqual([still.values.get('cc-picks'), still.run('auto')], ['[1,333]', true]);
});
test('back to the chapter: with the queue on none is kept, so turning it off later leaves you where it took you', () => {
  const g = shinyGame({ stored: { 'cc-qauto': 'true', 'cc-queue': '[333]' } });
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
  g.run('tick()');
  assert.equal(g.values.has('cc-landHome'), false);
  g.state.wildN = 102;
  g.run('cancelQueued(); qauto = false; tick()');
  assert.equal(g.timers.size, 0);
});
test('back to the chapter: a defeat that ends the run, which the game counts by chapter, keeps the way home, sent back to the first room of a League or on to the next looped chapter', () => {
  for (const league of [true, false]) {
    const g = shinyGame({ stored: { 'cc-itemAuto': 'true' } });
    for (const ch of [0, 2]) g.ns.STORY.CHAPTERS[ch].steps[0].item = true;
    if (league) g.ns.STORY.leagueOf = (ch) => (ch === 1 || ch === 2 ? [1, 2] : null);
    g.adv.deaths = { 0: 4 };
    g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
    g.state.wildN = 102;
    Object.assign(g.adv, { chapter: 1, deaths: { 0: 4, 2: 1 } });
    g.run('tick()');
    assert.deepEqual(JSON.parse(g.values.get('cc-landHome')), { ch: 0, to: 1, runs: 5, sw: 'items', who: '1:7' });
    g.fire(); assert.deepEqual(g.calls.at(-1), ['go', 0]);
  }
});
test('back to the chapter: the time away the game played keeps the way home, though it went on past a gym or through a League\'s rooms without counting a run', () => {
  const g = shinyGame({ stored: { 'cc-itemAuto': 'true' } });
  for (const ch of [0, 2]) g.ns.STORY.CHAPTERS[ch].steps[0].item = true;
  g.state.stats = { awayMs: 5000 };
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
  g.state.wildN = 102;
  g.adv.chapter = 1; g.state.stats.awayMs += 1800e3;
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls.at(-1), ['go', 0]);
});
test("back to the chapter: from a League's later room steering goes back to its first, the only one the map lets you into", () => {
  const g = shinyGame({ stored: { 'cc-itemAuto': 'true' } });
  g.ns.STORY.CHAPTERS[2].steps[0].item = true;
  g.ns.STORY.leagueOf = (ch) => (ch === 0 || ch === 1 ? [0, 1] : null);
  g.adv.chapter = 1;
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
  const way = g.values.get('cc-landHome');
  g.state.wildN = 102;
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls.at(-1), ['go', 0]);
  // Brought back into it by the game's own loop, it is there in whichever room
  g.run(`setHome(${way}); cancelQueued()`); Object.assign(g.adv, { chapter: 1, runs: 1 });
  g.run('tick()'); assert.deepEqual([g.timers.size, g.values.has('cc-landHome')], [0, false]);
});
test('shiny landing: with the berry switch on and a berry held, steering plans for a battle only the berry makes shiny when it comes first', () => {
  const make = (have, plan) => {
    const g = shinyGame({ shiny: [], stored: { 'cc-berryAuto': 'true' } });
    g.ns.Game.fixedRoll = (key, n, slot) => (key === 'wild' ? plan[n] ?? 0.9 : key === 'wildcatch' ? g.rolls.catch[slot] : 0.4);
    g.ns.CONFIG.BUFF_BERRIES.starf = { family: 'shiny', mult: 2 };
    g.ns.Game.itemCount = (key) => (key === 'starf' ? have : 0);
    g.document.querySelector = () => ({ click() {} });
    return g;
  };
  // 101 is shiny only under the berry's doubled rate, 120 at the base rate
  const g = make(2, { 101: 0.015, 120: 0.005 });
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(landNext())')), { n: 101, mult: 2, berry: 'starf' });
  assert.equal(g.run('shinyOptions(101, 2).some((o) => o.id === 333 && o.reach && o.ok)'), true); assert.equal(g.run('shinyOptions(101).length'), 0);
  g.run('tick()');
  assert.match(g.frames.at(-1), /重开到/);
  g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
  // With no berry left the plan is the base-rate shiny, which no fresh run reaches yet
  assert.equal(make(0, { 101: 0.015, 120: 0.005 }).run('landPlan().n'), 120);
  // Too far ahead, the status names the berry
  const far = make(2, { 141: 0.015, 160: 0.005 }); far.run('tick()');
  assert.equal(far.timers.size, 0); assert.match(far.frames.at(-1), /吃了starf才有的异色还要 41 场/);
});
test('shiny landing: within reach it goes ahead to the chapter of a landing still to come, holds it, starts it again when its wild battles run out, and restarts on time', () => {
  // Too far ahead, the status already names where it will go
  const far = shinyGame({ shiny: [141] }); far.run('tick()');
  assert.equal(far.timers.size, 0); assert.match(far.frames.at(-1), /还要 41 场；剩 40 场时去.*守着/);
  // 120 is 20 wild battles away: no fresh run reaches that far, but chapter 2's does once one or none are left
  const g = shinyGame({ shiny: [120] });
  g.run('tick()');
  assert.match(g.frames.at(-1), /去.*守着这只异色：333/);
  g.fire(); assert.deepEqual(g.calls, [['go', 2]]); assert.equal(g.run('landRun.moves'), 0);
  // There it waits, holding the other modes back
  g.run('tick()');
  assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /^还要 20 场，到还差 1 场时重开：333/); assert.equal(g.run('landing != null'), true);
  // With this run's wild battles done, the chapter starts again rather than letting the game move on
  g.adv.node = 1; g.run('tick()');
  assert.match(g.frames.at(-1), /重开本章接着守/);
  g.fire(); assert.deepEqual(g.calls.at(-1), ['restart', 2]); assert.equal(g.run('landRun.moves'), 0);
  // One battle left: the restart that lands it, counted as a try
  g.state.wildN = 119; g.run('tick()');
  assert.match(g.frames.at(-1), /重开到/);
  g.fire(); assert.deepEqual(g.calls.at(-1), ['restart', 2]); assert.equal(g.run('landRun.moves'), 1);
});
test('shiny landing: a target whose one ball needs the capture berry is steered to while one is held, and the berry is eaten in time', () => {
  const make = (have, opts) => {
    const g = shinyGame(opts), clicks = [];
    g.rolls.catch = [0.2, 0.9, 0.3, 0.1];   // the one ball needs 0.9 ** 4
    g.ns.Game.DEX[333].captureRate = 255;   // 0.6 alone, 0.9 with the berry
    g.ns.CONFIG.BUFF_BERRIES['golden-razz'] = { family: 'capture', mult: 1.5 };
    g.ns.Game.itemCount = (key) => (key === 'golden-razz' ? have : 0);
    g.document.querySelector = () => ({ click() { clicks.push(1); have--; g.state.buffs.capture = { key: 'golden-razz', until: Date.now() + 3600000 }; } });
    return { g, clicks };
  };
  // None held: the target is out of reach as before
  const none = make(0).g; none.run('tick()');
  assert.equal(none.timers.size, 0); assert.match(none.frames.at(-1), /^本轮第 2 步是异色/);
  // One held: steering goes, and the berry is eaten first, one battle ahead
  const { g, clicks } = make(1);
  g.run('tick()');
  assert.match(g.frames.at(-1), /重开到.+333/); assert.equal(g.timers.size, 2);
  g.fire(); g.fire();
  assert.equal(clicks.length, 1); assert.deepEqual(g.calls, [['go', 2]]);
  // The berry eaten covers the ball: the landing restart goes on without another
  g.run('tick()'); g.fire();
  assert.equal(clicks.length, 1); assert.deepEqual(g.calls.at(-1), ['restart', 2]);
  // A target's shiny on now with the berry not yet eaten: eaten at once, the battle left to the game
  const live = make(1, { wildN: 101, shiny: [100] });
  live.g.adv.battle = { kind: 'wild', wk: 100, enemies: [{ id: 333, level: 5, shiny: true }] };
  live.g.run('tick()');
  assert.match(live.g.frames.at(-1), /异色333出现了/); assert.equal(live.g.timers.size, 1);
  live.g.fire(); assert.equal(live.clicks.length, 1); assert.deepEqual(live.g.calls, []);
  // None goes in while the adventure is paused, its hour running on: neither one due then nor one on its way
  const still = make(1, { wildN: 101, shiny: [100] });
  still.g.adv.battle = { kind: 'wild', wk: 100, enemies: [{ id: 333, level: 5, shiny: true }] };
  still.g.run('tick()'); assert.equal(still.g.timers.size, 1);
  still.g.adv.paused = true; still.g.fire(); still.g.run('tick()');
  assert.deepEqual([still.clicks, still.g.timers.size, still.g.run('catchState')], [[], 0, null]);
  still.g.adv.paused = false; still.g.run('tick()'); still.g.fire();
  assert.equal(still.clicks.length, 1);
});
test('shiny landing: of the capture berries that hold the one ball, steering eats the weakest one in the bag; with none there the row names the weakest and says so', () => {
  const make = (held, rolls = [0.2, 0.9, 0.3, 0.1]) => {
    const g = shinyGame(), eaten = [], have = { ...held };
    g.rolls.catch = rolls;
    g.ns.Game.DEX[333].captureRate = 255;   // 0.6 alone, 0.75 with a Razz Berry, 0.9 with a Golden one
    Object.assign(g.ns.CONFIG.BUFF_BERRIES, { 'golden-razz': { family: 'capture', mult: 1.5 }, razz: { family: 'capture', mult: 1.25 } });
    g.ns.Game.itemCount = (key) => have[key] || 0;
    g.document.querySelector = (sel) => {
      const k = /data-k="([^"]+)"/.exec(sel)?.[1];
      return k && have[k] > 0 ? { click() { eaten.push(k); have[k]--; g.state.buffs.capture = { key: k, until: Date.now() + 3600000 }; } } : null;
    };
    return { g, eaten };
  };
  const hit = (g) => { const e = JSON.parse(g.run('JSON.stringify(landOdds({ type: "wild", species: [333] }, 2, 101).hits[0])')); return [e.berry, e.eat, !!e.lack]; };
  // The one ball needs 0.9 ** 4 (0.66): a Razz Berry holds it, and is the one eaten while both are in the bag
  const both = make({ razz: 1, 'golden-razz': 1 });
  assert.deepEqual(hit(both.g), ['razz', true, false]);
  both.g.run('tick()'); both.g.fire(); both.g.fire();
  assert.deepEqual(both.eaten, ['razz']);
  // Only a Golden one in the bag: that one
  const golden = make({ 'golden-razz': 1 });
  assert.deepEqual(hit(golden.g), ['golden-razz', true, false]);
  golden.g.run('tick()'); golden.g.fire(); golden.g.fire();
  assert.deepEqual(golden.eaten, ['golden-razz']);
  // None: the weakest that would hold it is named as missing, and nothing is steered to
  const none = make({});
  assert.deepEqual(hit(none.g), ['razz', false, true]);
  none.g.run('tick()'); assert.equal(none.g.timers.size, 0); assert.match(none.g.frames.at(-1), /^本轮第 2 步是异色/);
  // A ball a Razz Berry does not hold (0.95 ** 4, 0.81) takes the Golden one
  const hard = make({ razz: 1, 'golden-razz': 1 }, [0.2, 0.95, 0.3, 0.1]);
  assert.deepEqual(hit(hard.g), ['golden-razz', true, false]);
  // A Golden one working that runs out before the battle: the game asks before a Razz Berry takes its place, so another
  // Golden one is eaten on top of it, and with none in the bag the Razz Berry waits until it has run out
  const rank = (g) => { g.ns.CONFIG.BUFF_BERRIES['golden-razz'].rank = 2; g.ns.CONFIG.BUFF_BERRIES.razz.rank = 1; };
  const soon = (g) => { rank(g); g.run('captureAt = () => 1'); g.state.buffs.capture = { key: 'golden-razz', until: Date.now() + 60e3 }; };
  const top = make({ razz: 1, 'golden-razz': 1 });
  soon(top.g); top.g.run('tick()'); top.g.fire(); top.g.fire();
  assert.deepEqual(top.eaten, ['golden-razz']);
  const wait = make({ razz: 1 });
  soon(wait.g); wait.g.run('tick()');
  assert.equal(wait.g.run('catchQueued'), null);
  assert.deepEqual(JSON.parse(wait.g.run('JSON.stringify(catchState)')), { k: 'after', n: 101, key: 'razz', after: 'golden-razz' });
  delete wait.g.state.buffs.capture;
  wait.g.run('tick()'); wait.g.fire(); wait.g.fire();
  assert.deepEqual(wait.eaten, ['razz']);
});
// With an Enigma Berry working as battle 101 starts, its draws anywhere are 444, a species the save has not caught;
// without, this run's step 2 is 1 and the forest is 333. Clicking the berry's cell in the bag eats one.
function drawGame({ have = 1, stored = {} } = {}) {
  const g = shinyGame({ stored }), clicks = [];
  g.ns.CONFIG.BUFF_BERRIES.enigma = { family: 'dex', mult: 3 };
  g.ns.Game.DEX[444] = { captureRate: 255, types: ['normal'] };
  g.run('previewWild = (node, ch, n, bm) => ({ kind: "guess", level: 5, entries: [{ id: bm && bm.dex > 1 ? 444 : node.species?.[0] ?? 1, p: 1 }] })');
  g.run('shinyRecs = () => []');
  g.ns.Game.itemCount = (key) => (key === 'enigma' ? have : 0);
  g.document.querySelector = (sel) => (sel !== '#bag-panel .bag-cell[data-k="enigma"]:not(.empty)' ? null : { click() {
    clicks.push(g.state.wildN); have--; g.state.buffs.dex = { key: 'enigma', until: Date.now() + 3600e3 };
  } });
  return { ...g, clicks, setHave: (k) => { have = k; } };
}
test('shiny draw berry: what the shiny is only with a berry in the bag is listed with that berry; Pick for me passes it over', () => {
  const g = drawGame();
  const rows = () => JSON.parse(g.run('JSON.stringify(shinyRows(101).rows.map((r) => [r.id, r.draws || null]))'));
  assert.deepEqual(rows(), [[333, null], [1, null], [444, ['enigma']]]);
  g.setHave(0); assert.deepEqual(rows(), [[333, null], [1, null]]);
  // One working until the battle draws it as things are: nothing to eat
  g.setHave(1); g.state.buffs.dex = { key: 'enigma', until: Date.now() + 3600e3 };
  assert.deepEqual(rows(), [[444, null]]);
  // Pick for me takes the best-ranked one that needs no berry
  const auto = drawGame({ stored: { 'cc-shinyPicks': '[]', 'cc-shinyAutoPick': 'true' } });
  auto.run('shinyRecs = () => [{ target: 444, id: 444, rank: 1 }, { target: 1, id: 1, rank: 4 }]');
  auto.run('tick()');
  assert.deepEqual(JSON.parse(auto.values.get('cc-shinyChoice')), [{ n: 101, id: 1, who: '1:7', auto: true }]);
  assert.deepEqual(auto.clicks, []);
});
// Counts the draws made from here on
const countDraws = (g) => { g.run('var draws = 0; previewWild = ((draw) => (...a) => (draws++, draw(...a)))(previewWild)'); return () => g.run('draws'); };
test('shiny once: within a pass a battle is drawn once whoever asks; the routes keep their draws after it, for as long as what they read stays', () => {
  // 101 falls on this run, 110 past it, so only routes give that one
  const g = shinyGame({ shiny: [101, 110] }), draws = countDraws(g);
  g.run('withShiny(() => { shinyRows(101); landPlan(); })');
  const once = draws();
  assert.ok(once > 0);
  const h = shinyGame({ shiny: [101, 110] }), again = countDraws(h);
  h.run('withShiny(() => { shinyRows(101); landPlan(); berryCatches(101, 1); shinyRows(101); landPlan(); })');
  assert.equal(again(), once);
  h.run('shinyRows(110)');
  const made = again();
  h.run('shinyRows(110); shinyRows(110); berryCatches(110, 1)');
  assert.equal(again(), made);
});
test('shiny once: the battle count, the chapters unlocked, the weather hour, a berry starting, a catch and a pick each give a fresh answer', () => {
  const ids = (g, n = 101) => Array.from(g.run('shinyOptions(' + n + ')'), (o) => o.id).sort((a, b) => a - b);
  // The count: 101 moves from this run's step 2 to its step 1
  const g = shinyGame(), stay = () => g.run('shinyOptions(101).find((o) => o.id === 1).stay');
  assert.equal(stay(), 1);
  g.state.wildN = 101; assert.equal(stay(), 0);
  // The chapters unlocked: the forest goes with chapter 2
  assert.deepEqual(ids(g), [1, 333]);
  g.adv.unlocked = 1; assert.deepEqual(ids(g), [1]);
  // The weather hour: rain in the forest from the next whole hour
  const w = laterGame();
  assert.deepEqual(ids(w), [1, 333]);
  w.setReal(w.base + 60e3); assert.deepEqual(ids(w), [1, 60]);
  // A Pokédex berry starting, then the species it favours registered
  const b = drawGame();
  b.run('previewWild = (node, ch, n, bm) => ({ kind: "guess", level: 5, entries: [{ id: bm.dex > 1 && !regCaught(444, "unova") ? 444 : node.species?.[0] ?? 1, p: 1 }] })');
  assert.deepEqual(ids(b), [1, 333]);
  b.state.buffs.dex = { key: 'enigma', until: Date.now() + 3600e3 }; assert.deepEqual(ids(b), [444]);
  b.catchMon(444); assert.deepEqual(ids(b), [1, 333]);
  // A shiny caught, its line after those still lacking
  const c = shinyGame({ stored: { 'cc-shinyPicks': '[]' } }), rows = () => Array.from(c.run('shinyRows(101).rows'), (r) => r.id);
  c.ns.Game.dexState = () => 'seen'; assert.deepEqual(rows(), [1, 333]);
  c.ns.Game.dexState = (id, shiny) => (shiny && id === 1 ? 'caught' : 'seen'); assert.deepEqual(rows(), [333, 1]);
  // A pick, first in the rows and alone in the plan
  c.run('setChoice(101, { n: 101, id: 1, who: trainerKey() })');
  assert.deepEqual(rows(), [1, 333]); assert.deepEqual(Array.from(c.run('[...landPlan().ids]')), [1]);
});
test('shiny once: the tables of now and those ahead follow a roaming berry eaten, which has a chapter\'s Mega Raid, and its weather, stay longer', () => {
  const g = laterGame();
  // Rain in the forest, by day, for as long as the berry has it
  g.ns.WEATHER.current = (node) => (node?.bg === 'forest' && g.state.buffs.roam?.until > g.ns.Game.now() ? 'rain' : 'sun');
  g.run('previewWild = (node) => ({ kind: "guess", level: 5, entries: [{ id: node.bg !== "forest" ? 1 : ns.WEATHER.current(node) === "rain" ? 60 : 333, p: 1 }] })');
  const now = () => Array.from(g.run('shinyOptions(101)'), (o) => o.id).sort((a, b) => a - b);
  // What the forest gives ahead and from which hour on (the cave is drawn again at night, giving 1 as now)
  const ahead = () => Array.from(g.run('shinyLater(101)')).filter((o) => o.id !== 1).map((o) => [o.id, (o.at - g.base) / g.H]);
  assert.deepEqual([now(), ahead()], [[1, 333], []]);
  assert.equal(g.run('laterReady(101, 1)'), true);
  g.state.buffs.roam = { key: 'rowap', at: g.base - g.H, until: g.base + g.H };
  assert.equal(g.run('laterReady(101, 1)'), false);
  // Rain now, and 333 again once it is over
  assert.deepEqual([now(), ahead()], [[1, 60], [[333, 1]]]);
  // Another one adds its hour to it, up to the night, which shuts the forest until hour 10
  g.state.buffs.roam = { ...g.state.buffs.roam, until: g.base + 2 * g.H };
  assert.equal(g.run('laterReady(101, 1)'), false);
  assert.deepEqual([now(), ahead()], [[1, 60], [[333, 10]]]);
});
test('shiny once: the look ahead follows a berry eaten, a species registered under one and a new weather', () => {
  const g = laterGame();
  g.ns.CONFIG.BUFF_BERRIES.enigma = { family: 'dex', mult: 3 };
  g.ns.Game.DEX[444] = { captureRate: 255, types: ['normal'] };
  g.run('previewWild = ((draw) => (node, ch, n, bm) => (bm.dex > 1 && !regCaught(444, "unova") ? { entries: [{ id: 444, p: 1 }] } : draw(node)))(previewWild)');
  const later = () => Array.from(g.run('shinyLater(101)'), (o) => o.id).sort((a, b) => a - b);
  assert.deepEqual(later(), [41, 60]);
  g.state.buffs.dex = { key: 'enigma', until: g.base + 48 * g.H }; assert.deepEqual(later(), [444]);
  g.catchMon(444); assert.deepEqual(later(), [41, 60]);
  // Forced to one weather, the game rains nowhere
  g.ns.WEATHER.forced = 'clear'; g.ns.WEATHER.current = () => null;
  g.run('previewWild = (node) => ({ entries: [{ id: ns.WEATHER.current(node) ? 60 : ns.DAYTIME.phase().key === "night" ? 41 : 1, p: 1 }] }); laterMemo.clear()');
  assert.deepEqual(later(), [41]);
});
// The shiny tab as the panel draws it, its icons and sprites stubbed; rendered, how often a job asked for a new drawing
const shinyTabSource = source.slice(source.indexOf('  // The shiny tab: wild shinies, or eggs'), source.indexOf('  // Game Corner. Slots:'));
function shinyTab(g) {
  panelLoad(g, {
    esc: escLine(), ico: 'const ico = (k) => "";', spark: "const spark = () => '';", spr: "const spr = () => '';", itemSrc: 'const itemSrc = (k) => k;',
    nameOf: 'const nameOf = (id) => String(id);', helpBtn: "const helpBtn = () => '';", GAME_PX: 'const GAME_PX = {};',
    tog: 'const tog = (act, on, label) => label;', shinyHeldTip: "const shinyHeldTip = () => '';", shinyHeldMark: "const shinyHeldMark = () => '';", shSearchOpen: 'let shSearchOpen = false;',
    condIcon: 'const condIcon = (k) => "[" + k + "]";', condIcons: 'const condIcons = (ks) => ks.map(condIcon).join("");',
  }, shinyTabSource);
  const html = () => g.run('shinyHTML()'), rows = () => [...html().matchAll(/data-shchoose="(\d+)"/g)].map((m) => +m[1]);
  // Runs the jobs drawing asks for, to the end
  const settle = () => { html(); for (let i = 0; g.timers.size && i < 200; i++) { g.fire(); if (!g.timers.size) html(); } return html(); };
  return { ...g, html, rows, settle };
}
test('shiny tab: the first drawing shows what is known, the rows then those of the next 24 hours joining as they are worked out', () => {
  const g = shinyTab(laterGame({ 'cc-shinyAuto': 'false' }));
  assert.match(g.html(), /正在算这一场能是哪些宝可梦/); assert.deepEqual(g.rows(), []);
  assert.equal(g.timers.size, 1);   // drawn again meanwhile, still one job
  while (g.timers.size) g.fire();
  assert.deepEqual(g.rows(), [333, 1]); assert.match(g.html(), /正在算之后 24 小时/);
  assert.doesNotMatch(g.settle(), /正在算/);
  assert.deepEqual(g.rows(), [333, 1, 60, 41]);
  assert.equal(g.clock(), null); assert.equal(g.timers.size, 0);
  // The game takes its clock over while a job is under way: the job stops, and nothing is drawn ahead
  const h = shinyTab(laterGame({ 'cc-shinyAuto': 'false' }));
  h.html(); while (h.timers.size) h.fire();
  h.html(); assert.equal(h.timers.size, 1);
  h.ns.CatchUp.busy = true; h.fire();
  assert.deepEqual(h.rows(), [333, 1]); assert.equal(h.timers.size, 0); assert.equal(h.clock(), null);
});
test('shiny tab: the list shows one region\'s Shiny Pokédex at a time when it holds several; a region kept without a row here shows all, unforgotten', () => {
  const g = shinyGame({ stored: { 'cc-shinyPicks': '[]', 'cc-shinyAuto': 'false', 'cc-shRegion': '"johto"' } });
  // The cave meets 1 and 4 of Kanto, the 5 of Hoenn the game ranks Rare, and 150, which counts in no Shiny Pokédex
  Object.assign(g.ns.Game.DEX, Object.fromEntries([4, 5, 150].map((id) => [id, { captureRate: 255, types: ['water'] }])));
  g.run('shinyRecs = () => []; previewWild = (node) => ({ kind: "guess", level: 5, entries: (node.species?.[0] ?? 1) === 1 ? [{ id: 1, p: 0.4 }, { id: 4, p: 0.3 }, { id: 5, p: 0.2 }, { id: 150, p: 0.1 }] : [{ id: 1, p: 1 }] })');
  g.ns.STORY.REGIONS = [...g.ns.STORY.REGIONS, ...['kanto', 'johto', 'hoenn'].map((key) => ({ key, name: key, dex: [1, 2] }))];
  const lists = { kanto: [1, 4], johto: [152], hoenn: [5] };
  Object.assign(g.ns.Game, { shinyDex: (k) => lists[k] && { ids: lists[k], n: 0, all: lists[k].length, need: 1 }, shinyGot: () => false, regionOfDex: () => 'kanto', tierOf: (id) => ({ key: id === 5 ? 'rare' : 'common' }) });
  const s = shinyTab(g);
  // The buttons as [region, lit], and how many rows stand before the line that opens the others, null with none
  const regs = () => [...s.html().matchAll(/data-shopt-reg="(\w*)"( class="cc-sel")?/g)].map((m) => [m[1], !!m[2]]);
  const cut = () => { const h = s.html(), i = h.indexOf('<li class="cc-offlabel">其他<'); return i < 0 ? null : (h.slice(0, i).match(/data-shchoose=/g) || []).length; };
  s.settle();
  // Johto, kept from before, has no row: all of them, and the choice stays
  assert.deepEqual(regs(), [['', true], ['kanto', false], ['hoenn', false]]);
  assert.deepEqual([s.rows(), cut()], [[5, 1, 4, 150], 1]);
  assert.equal(JSON.parse(g.values.get('cc-shRegion')), 'johto');
  // Kanto: its own two, neither recommended, so all of them under the line; Hoenn: its one alone
  g.run('shRegion = "kanto"'); assert.deepEqual([s.rows(), cut(), regs()[1]], [[1, 4], 0, ['kanto', true]]);
  g.run('shRegion = "hoenn"'); assert.deepEqual([s.rows(), cut()], [[5], null]);
  // Steering knows nothing of it: a pick outside the region is named over the list
  g.run('chooseShiny(4, 101)'); assert.match(s.html(), /已选定4/); assert.deepEqual(s.rows(), [4, 5]);
  // One region's rows alone need no buttons, whatever is kept
  lists.hoenn = []; assert.deepEqual([regs(), s.rows()], [[], [4, 5, 1, 150]]);
});
test('shiny tab: the targets a battle can\'t be each show why while they are few; more fold away under their number, opened by reason', () => {
  const g = shinyTab(laterGame({ 'cc-shinyAuto': 'false' }));
  const html = (why) => g.run(`shMissHTML(new Map(${JSON.stringify(why)}))`);
  assert.equal(html([]), '');
  assert.equal(html([['none', ['A', 'B']], ['later', ['C']]]),
    '<div class="cc-missline">C：要等它那一行标的时段或天气</div><div class="cc-missline">A、B：当前没有道路能遇到</div>');
  const many = [['none', ['A', 'B', 'D']], ['later', ['C']]];
  assert.match(html(many), /aria-expanded="false".*4 个目标现在抓不到/); assert.doesNotMatch(html(many), /cc-missline/);
  g.run('missOpen = true');
  assert.match(html(many), /aria-expanded="true".*<b>要等它那一行标的时段或天气 ·&nbsp;1<\/b>C<\/div>.*<b>当前没有道路能遇到 ·&nbsp;3<\/b>A、B、D<\/div>/);
});
test("shiny tab: when to eat a berry reads as battles left and, once the pace is known, about how long; no battle's own number is shown", () => {
  const make = (stored) => {
    const g = shinyTab(shinyGame({ wildN: 5000, stored: { 'cc-shinyAuto': 'false', 'cc-berryAuto': 'true', ...stored } }));
    g.ns.Game.fixedRoll = (key, n, slot) => (key === 'wild' ? ({ 5041: 0.015, 5060: 0.005 })[n] ?? 0.9 : key === 'wildcatch' ? g.rolls.catch[slot] : 0.4);
    g.ns.CONFIG.BUFF_BERRIES.starf = { family: 'shiny', mult: 2 };
    g.ns.Game.itemCount = () => 2;
    return g;
  };
  const text = (g) => { const h = g.settle(); assert.doesNotMatch(h.replace(/data-[\w-]+="[^"]*"/g, ''), /50[0-6]\d/); return h; };
  const pace = (g) => g.run('paceLog.splice(0, paceLog.length, { t: Date.now() - 3600e3, n: 4940 }, { t: Date.now(), n: 5000 })');
  // No pace yet: 5 battles before it, so 36 from now
  const g = make();
  g.run('berryTick()'); assert.match(text(g), /<small>36 场后使用<\/small>/); assert.match(text(g), /36 场后使用starf/);
  // 60 an hour: as many minutes as battles
  pace(g); g.run('berryTick()');
  assert.match(text(g), /<small>约 36 分钟后使用<\/small>/); assert.match(text(g), /title="41 场后（约 41 分钟）\n36 场后（约 36 分钟）使用"/);
  // The states the switch reports, for the shiny on now, the next one and one further
  const say = (g, k, n) => { g.run('berryState = { k: ' + JSON.stringify(k) + ', n: ' + n + ' }'); return text(g); };
  assert.match(say(g, 'miss', 5000), /下一场的异色：抓不住/); assert.match(say(g, 'failed', 4999), /这一场的异色：使用starf失败/);
  assert.match(say(g, 'lasts', 5041), /41 场后（约 41 分钟）的异色：当前starf管得到/);
  const en = make({ 'cc-lang': '"en"' });
  en.run('berryTick()'); assert.match(text(en), /<small>eat in 36 battles<\/small>/);
  pace(en); en.run('berryTick()'); assert.match(text(en), /eats a starf in 36 battles \(about 36 min\)/); assert.match(text(en), /<small>eat in 36 min<\/small>/);
  assert.match(say(en, 'soon', 5001), /eating a starf for the shiny in 1 battle \(about 1 min\)/);
  // Steering's own line says how far, not which; its capture berry waits for a stronger one to end
  const far = make({ 'cc-shinyAuto': 'true', 'cc-lang': '"en"', 'cc-berryAuto': 'false' });
  far.run('tick()'); assert.match(far.frames.at(-1), /^Next shiny: 60 to go; /);
  far.run('catchState = { k: "after", n: 5060, key: "razz", after: "golden-razz" }');
  assert.match(text(far), /waits for the active golden-razz to end, then eats a razz/);
  // Paused, the berries eat nothing until Resume
  g.run('resting = true'); assert.match(text(g), /已暂停，点「继续」后再吃/);
});
test('shiny draw berry: a pick only the berry gives has steering count on it and eat one in time, once; with none held the targets take over', () => {
  // With no pace, eaten within 5 battles of the battle
  assert.deepEqual(JSON.parse(drawGame().run('JSON.stringify(drawDue({ n: 110, w: 100, draws: ["enigma"] }))')), { key: 'enigma', n: 110, now: false, at: 105 });
  const g = drawGame();
  g.run('chooseShiny(444, 101, ["enigma", "mystery"])');
  assert.deepEqual(JSON.parse(g.values.get('cc-shinyChoice')), [{ n: 101, id: 444, who: '1:7', draws: ['enigma'] }]);
  // No place gives 444 without it: this run's step 2 does with it, and one is eaten a battle ahead
  g.run('tick()');
  assert.match(g.frames.at(-1), /^本轮第 2 步：444/); assert.equal(g.timers.size, 1);
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(drawState)')), { k: 'soon', n: 101, key: 'enigma' });
  g.fire(); assert.deepEqual(g.clicks, [100]);
  // Working until then, it is not eaten again, and the run still lands 444
  g.run('tick()');
  assert.equal(g.timers.size, 0); assert.equal(g.run('drawState'), null); assert.match(g.frames.at(-1), /^本轮第 2 步：444/);
  // Paused, none goes in until the adventure goes on
  const still = drawGame();
  still.run('chooseShiny(444, 101, ["enigma"]); tick()'); assert.equal(still.timers.size, 1);
  still.adv.paused = true; still.fire(); still.run('tick()');
  assert.deepEqual([still.clicks, still.timers.size, still.run('drawState')], [[], 0, null]);
  still.adv.paused = false; still.run('tick()'); still.fire();
  assert.deepEqual(still.clicks, [100]);
  // None held: the pick gives way to the targets, and nothing is eaten
  const none = drawGame({ have: 0 });
  none.run('chooseShiny(444, 101, ["enigma"])'); none.run('tick()');
  assert.match(none.frames.at(-1), /重开到.+333/); none.fire(); assert.deepEqual(none.clicks, []);
  // Steering off eats none
  const off = drawGame({ stored: { 'cc-shinyAuto': 'false' } });
  off.run('chooseShiny(444, 101, ["enigma"])'); off.run('tick()');
  assert.equal(off.timers.size, 0); assert.deepEqual(off.clicks, []);
});
test('shiny draw berry: a saved pick keeps its draw berries over a reload, read before the game is there; malformed, repeated and non-draw keys go, older picks still load', () => {
  const saved = JSON.stringify([
    { n: 101, id: 444, who: '1:7', draws: ['enigma', 'enigma', 'x"]', 7, null, 'mystery'] },
    { n: 101, id: 1, who: '1:7' }, { n: -1, id: 1, who: '1:7' }, { n: 102, id: 0, who: '1:7', draws: ['enigma'] }, 'junk',
  ]);
  const make = () => drawGame({ stored: { 'cc-shinyChoice': saved } });
  const g = make();
  // The script reads its settings before the game's modules exist: every well-formed key stays until they do
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(shinyChoices)')), [{ n: 101, id: 444, who: '1:7', draws: ['enigma', 'mystery'] }, { n: 102, id: 0, who: '1:7' }]);
  g.run('tick()');
  assert.deepEqual(JSON.parse(g.values.get('cc-shinyChoice')), [{ n: 101, id: 444, who: '1:7', draws: ['enigma'] }, { n: 102, id: 0, who: '1:7' }]);
  // Steering counts on the berry as when the pick was made, and eats it from its non-empty bag cell after 1.5 to 4 s
  assert.match(g.frames.at(-1), /^本轮第 2 步：444/);
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(drawState)')), { k: 'soon', n: 101, key: 'enigma' });
  const [{ ms }] = [...g.timers.values()];
  assert.ok(ms >= 1500 && ms <= 4000);
  g.fire(); assert.deepEqual(g.clicks, [100]);
  // An empty cell is never clicked
  const empty = make(); empty.document.querySelector = () => null; empty.run('tick()');
  assert.equal(empty.timers.size, 0); assert.deepEqual(JSON.parse(empty.run('JSON.stringify(drawState)')), { k: 'nobag', n: 101, key: 'enigma' });
  // Without the game's berry table the keys are left as saved
  const bare = make(); delete bare.ns.CONFIG.BUFF_BERRIES; bare.run('normChoice()');
  assert.deepEqual(JSON.parse(bare.run('JSON.stringify(shinyChoices[0].draws)')), ['enigma', 'mystery']);
  // A pick saved before draws were kept, and the single pick v3.7 saved, still load
  const old = drawGame({ stored: { 'cc-shinyChoice': JSON.stringify({ n: 101, id: 444, who: '1:7' }) } });
  assert.deepEqual(JSON.parse(old.run('JSON.stringify(shinyChoices)')), [{ n: 101, id: 444, who: '1:7' }]);
});
test('shiny pick: the next shiny lists every species it can be where steering can still put it; a pick steers for it alone until it passes', () => {
  const g = shinyGame();
  const opts = () => JSON.parse(g.run('JSON.stringify(shinyOptions(101).map((o) => [o.id, o.reach, o.ok, o.stay != null ? "run" : "ch" + o.ch, o.places]).sort())'));
  // 101 is this run's step 2 (species 1), or a fresh cave or forest run's second wild battle; chapter 1 holds a roamer
  assert.deepEqual(opts(), [[1, true, true, 'run', 2], [333, true, true, 'ch2', 1]]);
  g.run('chooseShiny(1, 101)');
  assert.deepEqual(JSON.parse(g.values.get('cc-shinyChoice')), [{ n: 101, id: 1, who: '1:7' }]);
  // The pick keeps this run, where 101 is species 1, instead of moving to the target's forest
  g.run('tick()');
  assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /^本轮第 2 步：1/);
  // Picking it again drops it, and the target takes over
  g.run('chooseShiny(1, 101)'); assert.equal(g.values.has('cc-shinyChoice'), false);
  g.run('tick()'); assert.equal(g.timers.size, 1); assert.match(g.frames.at(-1), /重开到/);
  g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
  // A pick is over once its battle has passed
  g.run('chooseShiny(333, 101)'); g.state.wildN = 102; g.run('tick()');
  assert.equal(g.values.has('cc-shinyChoice'), false); assert.equal(g.run('shinyChoices.length'), 0);
});
test('shiny pick: what the next shiny can be comes one row per evolution line, those worth catching first, then every other line', () => {
  const g = shinyGame();
  // A cave draw is a line in stages, 1 → 2 → 3 at 70/25/5; the forest's 333 stands alone
  g.ns.Game.PREVO = { 2: { from: 1, level: 16 }, 3: { from: 2, level: 36 } };
  Object.assign(g.ns.Game.DEX, { 2: { captureRate: 120, types: ['grass'] }, 3: { captureRate: 45, types: ['grass'] } });
  g.run('previewWild = (node) => ({ kind: "guess", level: 5, entries: (node.species?.[0] ?? 1) === 1 ? [{ id: 1, p: 0.7 }, { id: 2, p: 0.25 }, { id: 3, p: 0.05 }] : [{ id: node.species[0], p: 1 }] })');
  g.run('shinyRecs = () => []');
  const rows = () => JSON.parse(g.run('(() => { const r = shinyRows(101); return JSON.stringify([r.worth, r.rows.map((x) => [x.id, x.base, x.target, x.rec && x.rec.rank])]); })()'));
  // Only the target's line is worth catching; line 1 follows as its first stage, the largest share
  assert.deepEqual(rows(), [1, [[333, 333, 0, null], [1, 1, null, null]]]);
  // A guide recommendation for the line's last stage makes it worth catching, after the targets
  g.run('shinyRecs = () => [{ target: 3, id: 1, rank: 7 }]');
  assert.deepEqual(rows(), [2, [[333, 333, 0, null], [1, 1, null, 7]]]);
  // A pick comes first
  g.run('chooseShiny(1, 101)');
  assert.deepEqual(rows()[1].map((r) => r[0]), [1, 333]);
});
test('shiny pick: the lines worth catching come before every other, those owned already last in either part, no line twice, and a pick of any before all', () => {
  const g = shinyGame({ stored: { 'cc-shinyPicks': '[]' } });
  // The cave meets 1, 2 and 3 as well as 4, a first stage of the 5 the guide recommends; the forest's 333 is Rare
  Object.assign(g.ns.Game.DEX, Object.fromEntries([2, 3, 4, 5].map((id) => [id, { captureRate: 255, types: ['water'] }])));
  g.ns.Game.PREVO = { 5: { from: 4, level: 20 } };
  g.ns.Game.tierOf = (id) => ({ key: id === 333 ? 'rare' : 'common' });
  g.run('shinyRecs = () => [{ target: 5, id: 4, rank: 9 }]');
  g.run('previewWild = (node) => ({ kind: "guess", level: 5, entries: (node.species?.[0] ?? 1) === 1 ? [{ id: 1, p: 0.4 }, { id: 2, p: 0.3 }, { id: 3, p: 0.1 }, { id: 4, p: 0.15 }, { id: 5, p: 0.05 }] : [{ id: node.species[0], p: 1 }] })');
  const rows = () => JSON.parse(g.run('(() => { const r = shinyRows(101); return JSON.stringify([r.worth, r.rows.map((x) => x.id)]); })()'));
  assert.deepEqual(rows(), [2, [4, 333, 1, 2, 3]]);
  // Owned, a recommendation goes behind the Rare one and an other behind the others, each in its own part
  g.ns.Game.dexState = (id, shiny) => (shiny && (id === 4 || id === 1) ? 'caught' : 'seen');
  assert.deepEqual(rows(), [2, [333, 4, 2, 3, 1]]);
  // Picked, one of the others leads them all and stands there alone
  g.run('chooseShiny(3, 101)');
  assert.deepEqual(rows(), [3, [3, 333, 4, 2, 1]]);
});
test('shiny pick: later shinies can be picked ahead of time, each steered for once it is next', () => {
  const g = shinyGame({ shiny: [101, 120] });
  g.run('chooseShiny(1, 120); chooseShiny(333, 101)');
  assert.deepEqual(JSON.parse(g.values.get('cc-shinyChoice')), [{ n: 101, id: 333, who: '1:7' }, { n: 120, id: 1, who: '1:7' }]);
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
  assert.deepEqual(JSON.parse(g.run('JSON.stringify([...landPlan().ids])')), [333]);
  g.state.wildN = 102; g.run('tick()');
  assert.deepEqual(JSON.parse(g.run('JSON.stringify([...landPlan().ids])')), [1]);
  assert.deepEqual(JSON.parse(g.values.get('cc-shinyChoice')), [{ n: 120, id: 1, who: '1:7' }]);
});
test('shiny pick: with the automatic pick on, a near shiny with no pick and no target in reach gets the best-ranked recommendation; a cancel holds', () => {
  const make = (stored = {}, shiny = [101]) => {
    const g = shinyGame({ shiny, stored: { 'cc-shinyPicks': '[]', 'cc-shinyAutoPick': 'true', ...stored } });
    g.run('shinyRecs = () => [{ target: 333, id: 333, rank: 9 }, { target: 1, id: 1, rank: 4 }]');
    return g;
  };
  const g = make(); g.run('tick()');
  assert.deepEqual(JSON.parse(g.values.get('cc-shinyChoice')), [{ n: 101, id: 1, who: '1:7', auto: true }]);
  assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /^本轮第 2 步：1/);
  // Cancelled, that shiny gets no other pick
  g.run('chooseShiny(1, 101)');
  assert.deepEqual(JSON.parse(g.values.get('cc-shinyChoice')), [{ n: 101, id: 0, who: '1:7' }]);
  g.run('tick()'); assert.equal(g.run('choiceFor(101)'), null); assert.equal(g.timers.size, 0);
  // A battle only the shiny berry makes shiny gets one too, with the berry switch on and a berry held
  const berry = make({ 'cc-berryAuto': 'true' }, []);
  berry.ns.Game.fixedRoll = (key, n, slot) => (key === 'wild' ? ({ 101: 0.015 })[n] ?? 0.9 : key === 'wildcatch' ? berry.rolls.catch[slot] : 0.4);
  berry.ns.CONFIG.BUFF_BERRIES.starf = { family: 'shiny', mult: 2 };
  berry.ns.Game.itemCount = (key) => (key === 'starf' ? 2 : 0);
  berry.document.querySelector = () => ({ click() {} });
  berry.run('tick()');
  assert.deepEqual(JSON.parse(berry.values.get('cc-shinyChoice')), [{ n: 101, id: 1, who: '1:7', auto: true }]);
  // A target in reach steers as before; a shiny still far gets nothing yet; the switch off drops what it picked
  const t = make({ 'cc-shinyPicks': '[333]' }); t.run('tick()');
  assert.equal(t.values.has('cc-shinyChoice'), false); t.fire(); assert.deepEqual(t.calls, [['go', 2]]);
  const far = make({}, [141]); far.run('tick()'); assert.equal(far.values.has('cc-shinyChoice'), false);
  const off = make(); off.run('tick()'); off.run('setShinyAutoPick(false)');
  assert.equal(off.values.has('cc-shinyChoice'), false); assert.equal(off.values.get('cc-shinyAutoPick'), 'false');
});
test('shiny pick: picked for you, a guide pick you lack comes first, then what fills the most of the Shiny Pokédex as it evolves, then a shiny you do not hold now, had once or never, then any; one you got meanwhile gives way', () => {
  const g = shinyGame({ stored: { 'cc-shinyPicks': '[]', 'cc-shinyAutoPick': 'true' } }), G = g.ns.Game, got = new Set(), caught = new Set();
  // The cave meets 1 (a line of one), 10 (evolves twice), 20 (once) and 900, which no Shiny Pokédex lists; the forest 333
  const ids = [1, 10, 11, 12, 20, 21, 333, 900];
  Object.assign(G.DEX, Object.fromEntries(ids.map((id) => [id, { captureRate: 255, types: ['water'] }])));
  G.PREVO = { 11: { from: 10, level: 20 }, 12: { from: 11, level: 40 }, 21: { from: 20, level: 20 } };
  g.ns.STORY.REGIONS[0].dex = [1, 400];
  const listed = ids.filter((id) => id !== 900), first = g.ns.STORY.REGIONS[0].key;
  Object.assign(G, { shinyDex: (k) => (k === first ? { ids: listed, n: 0, all: listed.length, need: 1 } : { ids: [], all: 0 }), shinyGot: (id) => got.has(id), dexState: (id, shiny) => (shiny && caught.has(id) ? 'caught' : 'seen') });
  g.run('previewWild = (node) => ({ kind: "guess", level: 5, entries: (node.species?.[0] ?? 1) === 1 ? [{ id: 1, p: 0.4 }, { id: 10, p: 0.1 }, { id: 20, p: 0.2 }, { id: 900, p: 0.3 }] : [{ id: node.species[0], p: 1 }] })');
  g.run('shinyRecs = () => recs'); g.run('var recs = [{ target: 1, id: 1, rank: 9 }]');
  const pick = () => { g.run('tick()'); const c = JSON.parse(g.values.get('cc-shinyChoice') ?? '[]')[0]; return c ? [c.id, !!c.auto] : null; };
  const have = (...list) => { for (const id of list) { got.add(id); caught.add(id); } };
  assert.deepEqual(pick(), [1, true]);
  // The guide's got by another way before the battle comes: three species, then two, then one
  g.run('recs = []'); have(1); assert.deepEqual(pick(), [10, true]);
  have(10, 11, 12); assert.deepEqual(pick(), [20, true]);
  // One you hold fills its evolution by itself; catching another adds nothing
  have(20); g.state.mons.push({ uid: 's20', id: 20, shiny: true, level: 5 }); assert.deepEqual(pick(), [333, true]);
  // None listed left, the one you lack; with that too, any
  have(333); assert.deepEqual(pick(), [900, true]);
  have(900); assert.ok(pick()[1]);
  // Had once but gone since: first the one with none of its family left, else the one whose later stages are still there
  caught.delete(10); assert.deepEqual(pick(), [10, true]);
  caught.delete(20); assert.deepEqual(pick(), [20, true]);
  caught.add(10).add(20);
  // A better one back in reach takes the place of what was picked for you, never of your own pick or cancel
  got.delete(1); caught.delete(1); assert.deepEqual(pick(), [1, true]);
  g.run('chooseShiny(20, 101)'); assert.deepEqual(pick(), [20, false]);
  g.run('chooseShiny(20, 101)'); assert.deepEqual(pick(), [0, false]);
});
test('shiny pick: a pick no place can catch now gives way to the targets, kept, and takes over again once it can be caught', () => {
  // At 101 the one ball needs 0.85 ** 4: the target holds alone, the pick only after a capture berry
  const g = shinyGame();
  g.rolls.catch = [0.2, 0.85, 0.3, 0.1];
  g.ns.Game.DEX[333].captureRate = 255;   // 0.6
  g.ns.Game.DEX[1].captureRate = 200;     // 0.47, and 0.71 with the berry
  g.ns.CONFIG.BUFF_BERRIES['golden-razz'] = { family: 'capture', mult: 1.5 };
  let have = 0;
  g.ns.Game.itemCount = (key) => (key === 'golden-razz' ? have : 0);
  g.document.querySelector = () => ({ click() {} });
  g.run('chooseShiny(1, 101)');
  // No berry held: steering goes for the target instead, the pick kept
  g.run('tick()');
  assert.match(g.frames.at(-1), /重开到.*333/);
  assert.deepEqual(JSON.parse(g.values.get('cc-shinyChoice')), [{ n: 101, id: 1, who: '1:7' }]);
  // One held, the pick takes over: this run's step 2 is species 1
  have = 1;
  g.run('cancelQueued(); tick()');
  assert.match(g.frames.at(-1), /^本轮第 2 步：1/);
});
test('shiny pick: a stage the game ranks Rare is worth catching after the guide picks, its shiny owned or not; those whose shiny the save lacks first', () => {
  const g = shinyGame({ stored: { 'cc-shinyPicks': '[]' } });
  g.run('shinyRecs = () => [{ target: 333, id: 333, rank: 9 }]');
  g.ns.Game.tierOf = (id) => ({ key: id === 1 ? 'rare' : 'common' });
  const rows = () => JSON.parse(g.run('JSON.stringify(shinyRows(101).rows.map((r) => [r.id, r.rec ? r.rec.rank : null, r.rare]))'));
  assert.deepEqual(rows(), [[333, 9, false], [1, null, true]]);
  // Its shiny caught, it stays: a shiny's stats are higher
  g.ns.Game.dexState = (id, shiny) => (shiny && id === 1 ? 'caught' : 'seen');
  assert.deepEqual(rows(), [[333, 9, false], [1, null, true]]);
  // Both Rare with no guide pick: the one whose shiny the save lacks comes first
  g.run('shinyRecs = () => []');
  g.ns.Game.tierOf = () => ({ key: 'rare' });
  assert.deepEqual(rows().map((r) => r[0]), [333, 1]);
});
test('shiny pick: a line that Mega Evolves, as caught or once evolved, is worth catching after the Rare ones, its Megas named; one whose shiny the save holds comes after every one it lacks', () => {
  const g = shinyGame({ stored: { 'cc-shinyPicks': '[]' } });
  // The cave's line 1 → 2 → 3, whose last stage takes a Mega Stone; the forest's 333 takes none
  g.ns.Game.PREVO = { 2: { from: 1, level: 16 }, 3: { from: 2, level: 36 } };
  Object.assign(g.ns.Game.DEX, { 2: { captureRate: 120, types: ['grass'] }, 3: { captureRate: 45, types: ['grass'] } });
  g.ns.FORMS.baseOf = (id) => (id === 70031 ? 3 : id);
  g.run('previewWild = (node) => ({ kind: "guess", level: 5, entries: (node.species?.[0] ?? 1) === 1 ? [{ id: 1, p: 0.7 }, { id: 2, p: 0.25 }, { id: 3, p: 0.05 }] : [{ id: node.species[0], p: 1 }] })');
  g.run('shinyRecs = () => []');
  const rows = () => JSON.parse(g.run('(() => { const r = shinyRows(101); return JSON.stringify(r.rows.slice(0, r.worth).map((x) => [x.id, x.rare, !!x.mega])); })()'));
  assert.deepEqual(rows(), []);
  g.run("NS = { ...NS, MEGA_GEMS: [{ key: 'venusaurite', mega: 70031 }] }");
  assert.deepEqual(rows(), [[1, false, true]]);
  assert.equal(g.run('megaTip(shinyRows(101).rows[0])'), '进化为3后可超级进化：70031');
  // A Rare one comes first
  g.ns.Game.tierOf = (id) => ({ key: id === 333 ? 'rare' : 'common' });
  assert.deepEqual(rows(), [[333, true, false], [1, false, true]]);
  // Its shiny owned, it stays before a line not worth catching, and goes after another Mega line
  const all = () => JSON.parse(g.run('JSON.stringify(shinyRows(101).rows.map((r) => r.id))'));
  g.ns.Game.tierOf = () => ({ key: 'common' });
  g.ns.Game.dexState = (id, shiny) => (shiny && id === 1 ? 'caught' : 'seen');
  assert.deepEqual(all(), [1, 333]);
  g.ns.FORMS.baseOf = (id) => ({ 70031: 3, 70333: 333 })[id] ?? id;
  g.run("NS = { ...NS, MEGA_GEMS: [{ key: 'venusaurite', mega: 70031 }, { key: 'x-ite', mega: 70333 }] }");
  assert.deepEqual(all(), [333, 1]);
});
test('shiny pick: a row names the region whose Shiny Pokédex it counts in, a regional form with its species, and whether that Shiny Pokédex has it', () => {
  const g = shinyGame();
  // Kanto's Shiny Pokédex lists 19 and 37, not the legendary 150; 3701 is a form of 37 the game files under Alola
  g.ns.STORY.REGIONS = [{ key: 'kanto', name: 'Kanto', dex: [1, 151] }, { key: 'alola', name: 'Alola', dex: [722, 809] }];
  const lists = { kanto: { ids: [19, 37], n: 1, all: 2, need: 1 }, alola: { ids: [722], n: 0, all: 1, need: 1 } };
  Object.assign(g.ns.Game, { shinyDex: (k) => lists[k], shinyGot: (id) => id === 19, regionOfDex: (id) => (id === 3701 || id >= 722 ? 'alola' : 'kanto') });
  g.ns.FORMS.baseOf = (id) => (id === 3701 ? 37 : id);
  // [the region named, whether it counts in that Shiny Pokédex, whether that one has it yet]
  const tag = (id) => { const x = JSON.parse(g.run(`JSON.stringify(shinyDexOf(${id}, shinyDexBy()))`)); return [x.key, !!x.d, x.got]; };
  assert.deepEqual(tag(3701), ['kanto', true, false]);
  assert.deepEqual(tag(19), ['kanto', true, true]);
  assert.deepEqual(tag(150), ['kanto', false, false]);
});
test('Shiny Pokédex: one shiny fills every stage it evolves through, those held first; a line that branches takes one for each branch; what nothing here gives comes last', () => {
  const g = shinyGame(), got = new Set([1]);
  Object.assign(g.ns.Game, {
    PREVO: { 2: { from: 1, level: 16 }, 3: { from: 2, level: 32 }, 11: { from: 10, level: 7 }, 134: { from: 133, item: 'water-stone' }, 135: { from: 133, item: 'thunder-stone' } },
    shinyGot: (id) => got.has(id),
  });
  // The shiny 1 evolves into 2 and 3; the wild has 10, the 11 it evolves into, and 133
  g.state.mons = [{ uid: 's', id: 1, shiny: true }, { uid: 'n', id: 10 }];
  g.run('spotIndex = () => new Map([10, 11, 133].map((id) => [id, [{ ch: 1 }]]))');
  const plan = () => JSON.parse(g.run('JSON.stringify(shinyDexPlan({ ids: [1, 2, 3, 10, 11, 30, 133, 134, 135] }).map((r) => [r.way, r.id, r.fills, r.times]))'));
  const wild = [['wild', 10, [10, 11], 1], ['wild', 133, [133, 134, 135], 2]], other = ['other', 30, [30], 1];
  assert.deepEqual(plan(), [['evolve', 1, [2, 3], 1], ...wild, other]);
  // With a rank the game evolves it no more
  g.state.mons[0].rank = 1;
  assert.deepEqual(plan(), [...wild, ['other', 2, [2, 3], 1], other]);
  got.add(2).add(3);
  assert.deepEqual(plan(), [...wild, other]);
  // 30 lays an egg, 137, which the game lets lay none, does not
  g.state.mons.push({ uid: 'p', id: 137 }, { uid: 'q', id: 30 });
  Object.assign(g.ns.Game, { pensionUnlocked: () => true, canLay: (m) => m.id !== 137, sandbox: (state, fn) => fn() });
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(shinyDexPlan({ ids: [30, 137] }).map((r) => [r.way, r.id]))')), [['egg', 30], ['other', 137]]);
});
test('shiny pick: a line the wild rarely gives, or a special form, is worth catching after the Rare ones and before those that Mega Evolve', () => {
  const g = shinyGame({ stored: { 'cc-shinyPicks': '[]' } });
  // The cave meets 1, 4, 5001 (a form of 5), 5002 (a female 5) and 6001 (a pattern of 6, drawn as 6); the forest meets 333
  Object.assign(g.ns.Game.DEX, Object.fromEntries([4, 5001, 5002, 6001].map((id) => [id, { captureRate: 255, types: ['water'] }])));
  g.ns.FORMS.baseOf = (id) => ({ 5001: 5, 5002: 5, 6001: 6, 70333: 333 })[id] ?? id;
  g.ns.FORMS.LIST = [{ id: 5001, base: 5 }, { id: 5002, base: 5, female: true }, { id: 6001, base: 6 }];
  g.run('previewWild = (node) => ({ kind: "guess", level: 5, entries: (node.species?.[0] ?? 1) === 1 ? [{ id: 1, p: 0.6 }, { id: 4, p: 0.2 }, { id: 5001, p: 0.1 }, { id: 5002, p: 0.05 }, { id: 6001, p: 0.05 }] : [{ id: node.species[0], p: 1 }] })');
  g.run('shinyRecs = () => []');
  const rows = () => JSON.parse(g.run('(() => { const r = shinyRows(101); return JSON.stringify(r.rows.slice(0, r.worth).map((x) => [x.id, x.rare, x.scarce == null ? null : Math.round(x.scarce * 10) / 10, x.form, !!x.mega])); })()'));
  // With no encounter tables to tell, only the forms count, a female's looks not one
  assert.deepEqual(rows(), [[5001, false, null, 5, false], [6001, false, null, 6, false]]);
  // 4 is 1 of the cave's 99 by day and 3 of 100 at night, the night table laid over the base one; the quest table, where
  // it is all there is, and the level range count for nothing. 5001 goes by its own share, 5002 and 6001 by their
  // species': 5 is common, 6 is 2 in 100
  g.run("NS = { ...NS, HABITATS: { 'Cave|x:cave': { base: { 1: 60, 4: 1, 5001: 38 }, night: { 1: 59, 4: 3 }, 'quest:nest': { 4: 1 }, lv: [5, 8] }, 'Forest|x:forest': { base: { 333: 60, 5: 38, 6: 2 } } } }");
  assert.deepEqual(rows(), [[6001, false, 2, 6, false], [4, false, 3, null, false], [5001, false, null, 5, false]]);
  // A female 7 the tables never name, 7 neither, goes by the stage 7 evolves from: 1, common
  g.ns.Game.PREVO = { 7: { from: 1, level: 20 } };
  g.ns.FORMS.baseOf = (id) => ({ 5001: 5, 5002: 5, 6001: 6, 7001: 7, 70333: 333 })[id] ?? id;
  g.ns.Game.DEX[7001] = { captureRate: 255, types: ['water'] };
  assert.equal(g.run('scarceShare(7001)'), null);
  // A Rare one comes first, one that Mega Evolves last
  g.ns.Game.tierOf = (id) => ({ key: id === 1 ? 'rare' : 'common' });
  g.run("NS = { ...NS, MEGA_GEMS: [{ key: 'x-ite', mega: 70333 }] }");
  assert.deepEqual(rows(), [[1, true, null, null, false], [6001, false, 2, 6, false], [4, false, 3, null, false], [5001, false, null, 5, false], [333, false, null, null, true]]);
});
test('shiny pick: a battle that catches nothing says why: the one ball missing whatever steering can put there, or no place making it shiny', () => {
  // Every throw at 101 misses: nothing is caught there, and no capture berry would hold
  const g = shinyGame();
  g.rolls.catch = [0.99, 0.99, 0.99, 0.99];
  assert.equal(g.run('shinyRows(101).rows.length'), 0);
  assert.equal(g.run('shinyNoneWhy(shinyRows(101))'), 'ball');
  // Battle 101 a shiny nowhere steering goes
  const plain = shinyGame({ shiny: [] });
  assert.equal(plain.run('shinyNoneWhy(shinyRows(101))'), 'none');
});
// The game's clock as the look ahead moves it: the real clock stays at t0, setClock moves what Game.now(), the time of day
// and the weather read. Counted in hours from the next whole hour: night from hour 2 to 10 (the cave gives 41 then, 1
// otherwise) and rain in the forest for hours 0 and 1 (60 then, 333 otherwise); day before and after.
function laterGame(stored = {}, more) {
  const g = shinyGame({ stored, more });
  const H = 3600e3, t0 = Date.now(), base = (Math.floor(t0 / H) + 1) * H;
  let real = t0, clock = null;
  const hour = (t) => Math.floor((t - base) / H), night = (t) => hour(t) >= 2 && hour(t) < 10;
  Object.assign(g.ns.Game, { time: () => real, now: () => clock ?? real, setClock: (t) => { clock = t; } });
  Object.assign(g.ns.Game.DEX, { 41: { captureRate: 255, types: ['poison'] }, 60: { captureRate: 255, types: ['water'] } });
  Object.assign(g.ns.DAYTIME, {
    PHASES: [{ key: 'morning' }, { key: 'day' }, { key: 'night' }],
    indexAt: (d) => (night(d.getTime()) ? 2 : 1),
    phase: () => ({ key: night(g.ns.Game.now()) ? 'night' : 'day' }),
  });
  g.ns.WEATHER.current = (node) => (node?.bg === 'forest' && hour(g.ns.Game.now()) >= 0 && hour(g.ns.Game.now()) < 2 ? 'rain' : 'sun');
  g.run(`previewWild = (node) => {
    const h = Math.floor((ns.Game.now() - ${base}) / 3600000), forest = node.bg === 'forest';
    return { kind: 'guess', level: 5, entries: [{ id: forest ? (h >= 0 && h < 2 ? 60 : 333) : h >= 2 && h < 10 ? 41 : node.species?.[0] ?? 1, p: 1 }] };
  }`);
  return { ...g, base, H, clock: () => clock, setReal: (t) => { real = t; } };
}
test('shiny pick: the options add what the shiny can be at another time of day or weather in the next 24 hours, with the conditions and when', () => {
  const g = laterGame();
  const later = JSON.parse(g.run(`JSON.stringify(shinyLater(101).map((o) => [o.id, o.stay != null ? 'run' : o.ch, o.keys, (o.at - ${g.base}) / ${g.H}, o.until == null ? null : (o.until - ${g.base}) / ${g.H}, o.places]).sort((a, b) => a[0] - b[0]))`));
  // 41 at night in the cave, a fresh run or this run's step 2 (chapter 1 holds a roamer); 60 while the forest rains, by
  // day only; the hours like now add nothing
  assert.deepEqual(later, [[41, 0, ['night'], 2, 10, 2], [60, 2, ['rain'], 0, 2, 1]]);
  assert.equal(g.clock(), null);
  // After the lines caught now, those caught later, earliest first; without later, as before
  const rows = (later) => JSON.parse(g.run(`JSON.stringify(shinyRows(101, 1, ${later}).rows.map((r) => [r.id, r.keys || null]))`));
  assert.deepEqual(rows(true), [[333, null], [1, null], [60, ['rain']], [41, ['night']]]);
  assert.deepEqual(rows(false), [[333, null], [1, null]]);
});
test("shiny pick: the Friend Safari is drawn ahead only until the game's day turns, midnight in Paris, when its type changes", () => {
  // The forest is the Safari here and the game's day turns at hour 1: its rain gives 60 at hour 0 only; the cave as before
  let turn = 0;
  const g = laterGame({}, () => ({ Underground: { dayKey: (t) => (t < turn ? 'd1' : 'd2') } }));
  turn = g.base + g.H;
  g.ns.Adventure.isSafari = (node) => node?.bg === 'forest';
  const later = JSON.parse(g.run(`JSON.stringify(shinyLater(101).map((o) => [o.id, o.stay != null ? 'run' : o.ch, (o.at - ${g.base}) / ${g.H}, o.until == null ? null : (o.until - ${g.base}) / ${g.H}]).sort((a, b) => a[0] - b[0]))`));
  assert.deepEqual(later, [[41, 0, 2, 10], [60, 2, 0, 1]]);
});
test('shiny pick: a draw berry working now counts in the next 24 hours only until it runs out, which is a moment of its own', () => {
  const g = laterGame();
  g.ns.CONFIG.BUFF_BERRIES.enigma = { family: 'dex', mult: 3 };
  g.ns.Game.DEX[444] = { captureRate: 255, types: ['normal'] };
  g.run(`previewWild = ((draw) => (node, ch, n, bm) => (bm && bm.dex > 1 ? { kind: 'guess', level: 5, entries: [{ id: 444, p: 1 }] } : draw(node)))(previewWild)`);
  // Working until half past the first hour: the forest's rain then gives 60, the cave by day 1
  g.state.buffs.dex = { key: 'enigma', until: g.base + 1.5 * g.H };
  const later = JSON.parse(g.run(`JSON.stringify(shinyLater(101).filter((o) => o.id === 1 || o.id === 60).map((o) => [o.id, (o.at - ${g.base}) / ${g.H}]).sort((a, b) => a[0] - b[0]))`));
  assert.deepEqual(later, [[1, 1.5], [60, 1.5]]);
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(shinyRows(101).rows.map((r) => r.id))')), [444]);
});
test('shiny pick: ahead, a battle shiny only by the shiny berry working now counts only until it runs out, and a capture berry holds the one ball only while it lasts', () => {
  const make = (buffs) => {
    const g = laterGame();
    g.ns.Game.fixedRoll = ((roll) => (key, n, slot) => (key === 'wild' && n === 101 ? 0.015 : roll(key, n, slot)))(g.ns.Game.fixedRoll);
    Object.assign(g.ns.CONFIG.BUFF_BERRIES, { starf: { family: 'shiny', mult: 2 }, razz: { family: 'capture', mult: 1.25 } });
    for (const [family, key, h] of buffs) g.state.buffs[family] = { key, until: g.base + h * g.H };
    return g;
  };
  const at41 = (g) => JSON.parse(g.run(`JSON.stringify(shinyLater(101).filter((o) => o.id === 41).map((o) => [(o.at - ${g.base}) / ${g.H}, o.until == null ? null : (o.until - ${g.base}) / ${g.H}, o.ok]))`));
  // The Starf Berry makes 101 shiny until hour 3: 41 at night from hour 2 until then; run out at hour 1, never
  assert.deepEqual(at41(make([['shiny', 'starf', 3]])), [[2, 3, true]]);
  assert.deepEqual(at41(make([['shiny', 'starf', 1]])), []);
  // The one ball needs the Razz Berry (0.6 alone, 0.75 with it): working until hour 1, it holds no more at night
  const g = make([['shiny', 'starf', 12], ['capture', 'razz', 1]]);
  g.rolls.catch = [0.9, 0.9, 0.9, 0.9];
  assert.deepEqual(at41(g), [[2, 10, false]]);
});
test('shiny pick: ahead, a stretch too short to fight battle n in, as between two berries eaten together running out a moment apart, gives nothing to pick', () => {
  // 101 is shiny only by the Starf Berry, working until hour 3; while the Pokédex berry works every step gives 444
  const make = (dexLeftOver) => {
    const g = laterGame();
    g.ns.Game.fixedRoll = ((roll) => (key, n, slot) => (key === 'wild' && n === 101 ? 0.015 : roll(key, n, slot)))(g.ns.Game.fixedRoll);
    Object.assign(g.ns.CONFIG.BUFF_BERRIES, { starf: { family: 'shiny', mult: 2 }, enigma: { family: 'dex', mult: 3 } });
    g.ns.Game.DEX[444] = { captureRate: 255, types: ['normal'] };
    g.run(`previewWild = ((draw) => (node, ch, n, bm) => (bm && bm.dex > 1 ? { kind: 'guess', level: 5, entries: [{ id: 444, p: 1 }] } : draw(node)))(previewWild)`);
    g.state.buffs.shiny = { key: 'starf', until: g.base + 3 * g.H };
    g.state.buffs.dex = { key: 'enigma', until: g.base + 3 * g.H - dexLeftOver };
    return g;
  };
  const later = (g) => JSON.parse(g.run(`JSON.stringify(shinyLater(101).filter((o) => o.id === 41).map((o) => [Math.round((o.at - ${g.base}) / 60000), Math.round((o.until - ${g.base}) / 60000)]))`));
  // The Pokédex berry runs out a second before the Starf Berry: only that second gives the cave's 41 at night
  assert.deepEqual(later(make(1000)), []);
  // Ten minutes before: those ten minutes give it
  assert.deepEqual(later(make(600e3)), [[170, 180]]);
});
test('shiny pick: the look ahead keeps what it found for each of the last few battles asked about, so asking about two in turn draws nothing again', () => {
  const g = laterGame();
  g.run('var drawsMade = 0; previewWild = ((draw) => (...a) => (drawsMade++, draw(...a)))(previewWild)');
  g.run('shinyLater(101); shinyLater(102)');
  const made = g.run('drawsMade');
  assert.ok(made > 0);
  g.run('shinyLater(101); shinyLater(102)');
  assert.equal(g.run('drawsMade'), made);
});
test('shiny pick: one the shiny can be only later is never picked for you; picked with no League to wait in, the targets steer until its time comes, then it takes over', () => {
  const auto = laterGame({ 'cc-shinyPicks': '[]', 'cc-shinyAutoPick': 'true' });
  auto.run('shinyRecs = () => [{ target: 41, id: 41, rank: 1 }, { target: 1, id: 1, rank: 4 }]');
  auto.run('tick()');
  assert.deepEqual(JSON.parse(auto.values.get('cc-shinyChoice')), [{ n: 101, id: 1, who: '1:7', auto: true }]);
  const g = laterGame();
  g.run('chooseShiny(41, 101)');
  g.run('tick()');
  assert.match(g.frames.at(-1), /重开到.*333/);
  assert.deepEqual(JSON.parse(g.values.get('cc-shinyChoice')), [{ n: 101, id: 41, who: '1:7' }]);
  // Night: this run's step 2 is 41
  g.setReal(g.base + 3 * g.H);
  g.run('cancelQueued(); tick()');
  assert.match(g.frames.at(-1), /^本轮第 2 步：41/);
});
// Kanto's League after the story's chapters, unlocked: two rooms (3, 4), each a Pokémon Center and its member, the first
// League in story order. At night the cave's table gives 41, so steering can land it there then.
function leagueGame(stored = {}) {
  const g = laterGame(stored), ST = g.ns.STORY, room = () => ({ league: true, steps: [{ kind: 'heal', name: 'Plateau' }, { kind: 'gym', name: 'Salle 4' }] });
  ST.CHAPTERS.push(room(), room());
  ST.leagueOf = (ch) => (ST.CHAPTERS[ch]?.league ? [3, 4] : null);
  g.adv.unlocked = 4;
  g.ns.Adventure.zonePool = (node) => (g.ns.DAYTIME.phase().key === 'night' && node.bg === 'cave' ? [41] : node.species || [1]).map((id) => ({ id, on: true, pct: 10 }));
  const enter = (ch) => { g.adv.chapter = ch; g.adv.nodes = [{ type: 'heal', name: 'Plateau' }, { type: 'gym', name: 'Salle 4' }]; g.adv.node = 0; };
  return { ...g, enter, goes: () => g.calls.filter((c) => c[0] === 'go') };
}
test('shiny hold: far off, a held pick passes battles where you set, or leaves you be, the League looping alone while the tab is hidden', () => {
  const g = leagueGame();
  g.state.wildN = 50;
  g.run('chooseShiny(41, 101); tick()');
  assert.match(g.frames.at(-1), /还要 51 场；剩 40 场以内才开始安排/);
  // Held: within 40 it waits in the League; with no chapter set you are left be, but a hidden tab loops the League
  g.run('holdShiny(101)');
  assert.match(g.frames.at(-1), /还要 51 场；剩 40 场时去.+联盟挂机，等到 .*\d\d:\d\d/);
  assert.deepEqual(g.adv.loops, [2]); assert.equal(g.timers.size, 0);
  g.run('onHide()');
  assert.deepEqual(g.adv.loops, ['L']);
  // Back, the game owes the time away until its catch-up has played it (its tick a minute old): the League keeps looping
  g.state.lastTick = g.run('NS.Game.time()') - 5 * 60000;
  g.run('tick()'); assert.deepEqual(g.adv.loops, ['L']);
  g.state.lastTick = g.run('NS.Game.time()');
  g.run('tick()');
  assert.deepEqual(g.adv.loops, [2]); assert.equal(g.values.has('cc-parkLoops'), false);
  // A chapter set to pass battles: steering goes there, the game looping it alone
  g.run("setIdle('idleWild', 1)");
  assert.match(g.frames.at(-1), /异色留给41，先去.*刷场次/);
  assert.deepEqual(g.adv.loops, [1]);
  g.fire(); assert.deepEqual(g.goes(), [['go', 1]]);
  g.run('tick()');
  assert.match(g.frames.at(-1), /在.*刷场次：异色还要 51 场；剩 40 场时去.+联盟挂机/);
  assert.equal(g.timers.size, 0);
  // Hidden, the League loops; back, the game plays the time away on it first, and only then do battles pass here again
  g.run('onHide()'); assert.deepEqual(g.adv.loops, ['L']);
  g.ns.CatchUp.busy = true; g.run('tick()'); assert.deepEqual(g.adv.loops, ['L']);
  g.ns.CatchUp.busy = false; g.run('tick()'); assert.deepEqual(g.adv.loops, [1]);
  // Let go, your loops come back
  g.run('holdShiny(101)');
  assert.deepEqual(g.adv.loops, [2]); assert.equal(g.values.has('cc-parkLoops'), false);
});
test('shiny hold: near, a held pick no place lands now waits in a League the game loops alone until its time, then lands; a plain one gives way', () => {
  const g = leagueGame();
  g.run('chooseShiny(41, 101); tick()');
  assert.match(g.frames.at(-1), /重开到.*333/);
  // Held: off to the League's first room, the game looping it alone and your loops kept
  g.run('holdShiny(101)');
  assert.match(g.frames.at(-1), /41要到 .*\d\d:\d\d 才落得到，先去.+联盟挂机/);
  assert.deepEqual(g.adv.loops, ['L']);
  assert.deepEqual(JSON.parse(g.values.get('cc-parkLoops')), { who: '1:7', loops: [2], set: ['L'] });
  g.fire(); assert.deepEqual(g.goes(), [['go', 3]]);
  // A reload keeps it held
  const again = leagueGame(Object.fromEntries(g.values));
  again.run('tick()');
  assert.match(again.frames.at(-1), /41要到 .*\d\d:\d\d 才落得到，先去.+联盟挂机/);
  // A room short of the last waits, and a hidden tab leaves the League's loop be
  g.enter(3);
  g.run('tick()');
  assert.match(g.frames.at(-1), /在.+联盟挂机，.*\d\d:\d\d 再去抓41：异色还要 1 场/);
  assert.equal(g.timers.size, 0);
  g.run('onHide()');
  assert.deepEqual(g.adv.loops, ['L']); assert.equal(g.values.has('cc-loopsBackup'), false);
  // Back, the game plays the time away first: steering, which knows no later moment meanwhile, lets the League loop
  g.ns.CatchUp.busy = true; g.run('tick()'); assert.deepEqual(g.adv.loops, ['L']); g.ns.CatchUp.busy = false;
  // The last room leads back to the first while the game loops the League alone; looping more, steering goes back itself
  g.enter(4);
  g.run('tick()'); assert.equal(g.timers.size, 0);
  g.adv.loops = ['L', 2];
  g.run('tick()'); g.fire();
  assert.deepEqual(g.goes(), [['go', 3], ['go', 3]]);
  // Night: the cave gives 41, so steering leaves to land it and puts your loops back
  g.adv.loops = ['L']; g.enter(3);
  g.setReal(g.base + 3 * g.H);
  g.run('cancelQueued(); tick()');
  assert.match(g.frames.at(-1), /重开到.*41/);
  assert.deepEqual(g.adv.loops, [2]); assert.equal(g.values.has('cc-parkLoops'), false);
  // Another species picked for the held battle keeps it held
  g.run('chooseShiny(1, 101)');
  assert.equal(g.run('choiceAt(101)?.hold === true'), true);
});
test('shiny hold: waiting in a League, the berries kept working that only wild battles use are let run out; the others are kept', () => {
  const g = leagueGame({ 'cc-renew': '["starf","pinap"]' });
  Object.assign(g.ns.CONFIG.BUFF_BERRIES, { starf: { family: 'shiny', mult: 2 }, pinap: { family: 'xp', mult: 2 } });
  g.ns.Game.itemCount = (k) => ({ starf: 3, pinap: 3 })[k] || 0;
  g.run('chooseShiny(41, 101); holdShiny(101)');
  g.enter(3); g.run('tick()');
  assert.match(g.frames.at(-1), /在.+联盟挂机/);
  assert.equal(JSON.parse(g.run('JSON.stringify(renewDue())')).key, 'pinap');
  // Night: steering leaves to land it, and on the route the shiny berry is kept working again
  g.setReal(g.base + 3 * g.H);
  g.run('cancelQueued(); tick()');
  assert.equal(JSON.parse(g.run('JSON.stringify(renewDue())')).key, 'pinap');
  g.fire(); g.run('tick()');
  assert.notEqual(g.adv.chapter, 3);
  assert.equal(JSON.parse(g.run('JSON.stringify(renewDue())')).key, 'starf');
});
test('shiny hold: a held pick waits in the League with its shiny battle under way as another species, leaving it handing the number back, and with the moves to land it spent', () => {
  const g = leagueGame();
  g.state.wildN = 102;
  g.adv.battle = { kind: 'wild', wk: 101, enemies: [{ id: 333, level: 5, shiny: true }] };
  g.run('chooseShiny(41, 101); holdShiny(101)');
  assert.match(g.frames.at(-1), /41要到 .*\d\d:\d\d 才落得到，先去.+联盟挂机/);
  g.fire(); assert.deepEqual(g.goes(), [['go', 3]]);
  const spent = leagueGame();
  spent.run('chooseShiny(41, 101); landRun = { n: 101, moves: LAND_TRIES }; holdShiny(101)');
  assert.match(spent.frames.at(-1), /41要到 .*\d\d:\d\d 才落得到，先去.+联盟挂机/);
  spent.fire(); assert.deepEqual(spent.goes(), [['go', 3]]);
});
test('shiny hold: on another screen at a gym yet to be beaten, where the game stops the adventure and plays the time away later, a held shiny far off has the League looped as for a hidden tab', () => {
  const g = leagueGame();
  g.state.wildN = 50;
  g.run('chooseShiny(41, 101); holdShiny(101)');
  assert.deepEqual(g.adv.loops, [2]);
  g.ns.Screens.adventure.parked = true;
  g.run('tick()'); assert.deepEqual(g.adv.loops, ['L']);
  g.ns.Screens.adventure.parked = false;
  g.run('tick()'); assert.deepEqual(g.adv.loops, [2]); assert.equal(g.values.has('cc-parkLoops'), false);
  // Passing battles in a chapter set for it: the League while stopped, tick after tick, then that chapter again
  g.run("setIdle('idleWild', 1)"); g.fire(); g.run('tick()');
  assert.deepEqual(g.adv.loops, [1]);
  g.ns.Screens.adventure.parked = true;
  g.run('tick()'); g.run('tick()'); assert.deepEqual(g.adv.loops, ['L']);
  g.ns.Screens.adventure.parked = false;
  g.run('tick()'); assert.deepEqual(g.adv.loops, [1]);
});

const settle = () => new Promise((resolve) => setImmediate(resolve));
test('background: a loop backup is restored only for the same trainer and untouched hunt loops', async () => {
  const hidden = () => { const g = game(); g.state.trainer = { since: 1, id: 2 }; g.run('tick(); onHide()'); assert.deepEqual(g.adv.loops, [0]); return g; };
  const restore = async (g) => { g.run('restoreLoops()'); g.fire(); await settle(); assert.equal(g.values.has('cc-loopsBackup'), false); };
  let g = hidden(); await restore(g); assert.deepEqual(g.adv.loops, [2]);
  g = hidden(); g.adv.loops = [0, 1]; await restore(g); assert.deepEqual(g.adv.loops, [0, 1]);
  g = hidden(); g.state.trainer = { since: 3, id: 4 }; await restore(g); assert.deepEqual(g.adv.loops, [0]);
});
test('background: a v2.7.0 loop backup is restored only while a single hunt loop is set', async () => {
  for (const [loops, want] of [[[0], [2]], [[0, 1], [0, 1]]]) {
    const g = game({ stored: { 'cc-loopsBackup': '[2]' } }); g.adv.loops = loops;
    g.run('restoreLoops()'); g.fire(); await settle();
    assert.deepEqual(g.adv.loops, want); assert.equal(g.values.has('cc-loopsBackup'), false);
  }
});
test('background: ordinary and League loop keys survive restoration', async () => {
  const g = game();
  g.ns.STORY.CHAPTERS.push({ league: true, reg: 'kanto' }, { league: true, reg: 'johto' });
  const loops = [2, 'L', 'L:johto']; g.adv.loops = [...loops];
  g.run('onHide()'); assert.deepEqual(g.adv.loops, [0]);
  const restored = g.run('restoreLoops()'); g.fire(); await restored;
  assert.deepEqual(g.adv.loops, loops); assert.equal(g.values.has('cc-loopsBackup'), false);
});
test('background: a failed backup write leaves all user loops untouched', () => {
  const g = game(); g.adv.loops = [1, 2];
  g.run('localStorage.setItem = () => { throw new Error("quota"); }; onHide()');
  assert.deepEqual(g.adv.loops, [1, 2]); assert.deepEqual(g.calls, []);
  assert.equal(g.values.has('cc-loopsBackup'), false);
});
test('background: a lost game lock blocks handoff and leaves a shared backup for the active tab', async () => {
  const old = game(), active = game();
  old.adv.loops = [1, 2]; old.run('onHide()'); old.calls.length = 0;
  const backup = old.values.get('cc-loopsBackup');
  active.adv.loops = [...old.adv.loops];
  Object.assign(active.run('localStorage'), {
    getItem: k => old.values.get(k) ?? null,
    setItem: (k, v) => old.values.set(k, String(v)), removeItem: k => old.values.delete(k),
  });
  old.ns.TabLock.lost = true;
  old.run('tick(); onHide()'); await old.run('restoreLoops()');
  assert.deepEqual(old.calls, []); assert.equal(old.timers.size, 0);
  assert.equal(old.values.get('cc-loopsBackup'), backup);
  const restored = active.run('restoreLoops()'); active.fire(); await restored;
  assert.deepEqual(active.adv.loops, [1, 2]); assert.equal(old.values.has('cc-loopsBackup'), false);
  const displaced = game(); displaced.ns.TabLock.lost = true; displaced.run('onHide()');
  assert.deepEqual(displaced.adv.loops, [2]); assert.equal(displaced.values.has('cc-loopsBackup'), false);
});
test('background: losing the game lock while waiting for catch-up preserves the backup', async () => {
  const g = game(); g.run('onHide()'); const backup = g.values.get('cc-loopsBackup'); g.calls.length = 0;
  g.ns.CatchUp.busy = true;
  const restored = g.run('restoreLoops()'); g.fire(); await settle();
  g.ns.TabLock.lost = true; g.fire(); await restored;
  assert.deepEqual(g.adv.loops, [0]); assert.deepEqual(g.calls, []);
  assert.equal(g.values.get('cc-loopsBackup'), backup); assert.equal(g.run('restoring'), false);
});
test('a tab whose game another tab took leaves the stored settings to that tab, and says so', () => {
  const g = game({ stored: { 'cc-auto': 'true' } });
  g.ns.TabLock.lost = true;
  g.run('tick()');
  assert.match(g.frames.at(-1), /游戏已在另一个标签页打开.*这里的改动不会保存/);
  assert.equal(g.run('store.set("auto", false)'), false); g.run('store.del("auto")');
  assert.equal(g.values.get('cc-auto'), 'true');
});
test('stored settings: malformed values fall back instead of driving replays or markup', () => {
  const g = game({ stored: {
    'cc-extraMin': '"x"', 'cc-extraMax': '{}', 'cc-picks': '5', 'cc-queue': '{"id":1}', 'cc-lang': '"constructor"',
    'cc-tab': '"__proto__"', 'cc-shinyView': '"\\" onfocus=\\"x"', 'cc-auto': '"false"',
  } });
  assert.deepEqual(Array.from(g.run('[extraMin, extraMax, lang, tab, shinyView, auto, picks.size, queue.length]')),
    [0, 2, 'zh', 'chapter', 'wild', false, 0, 0]);
  // Tabs merged away open where their content went
  for (const [saved, want] of [['roam', ['queue', 'wild']], ['eggs', ['shiny', 'eggs']]]) {
    assert.deepEqual(Array.from(game({ stored: { 'cc-tab': JSON.stringify(saved) } }).run('[tab, shinyView]')), want);
  }
  const h = game({ queueMode: true, stored: { 'cc-queue': '[529,"x",{"id":"25","reg":"unova"},{"id":3},null]' } });
  assert.deepEqual(JSON.parse(h.run('JSON.stringify(queue.map((e) => typeof e === "object" ? e.id : e))')), [529, 25]);
});
test('markup helpers: unknown phenomenon kinds and non-numeric ids add no attributes', () => {
  const g = game();
  assert.match(g.run('phIcon("dust")'), /phenom-dust\.svg/);
  assert.equal(g.run(`phIcon('x" onerror="alert(1)')`), '');
  const ctx = vm.createContext({});
  vm.runInContext(source.slice(source.indexOf('  const spr = '), source.indexOf('  // ---------- UI ----------')), ctx);
  assert.match(vm.runInContext('spr(25)', ctx), /assets\/pokemon\/25\.png/);
  assert.equal(vm.runInContext(`spr('1" onerror="alert(1)')`, ctx), '');
});
test('module capture never throws into the game freeze call', () => {
  const hook = source.slice(source.indexOf('  let NS = null, listening = true;'), source.indexOf('  // ---------- Text ----------'));
  let told = 0;
  const ctx = vm.createContext({ localStorage: { getItem: () => null }, window: {}, gate: { inTime: () => { told++; } } });
  vm.runInContext(`${hook}; globalThis.captured = () => NS;`, ctx);
  const freeze = vm.runInContext('Object.freeze', ctx);
  const hostile = vm.runInContext('new Proxy({}, { has() { throw new Error("hostile"); } })', ctx);
  assert.equal(freeze(hostile), hostile);
  const ns = vm.runInContext('({ STORY: {}, Adventure: {}, Game: {}, DAYTIME: {}, WEATHER: {} })', ctx);
  freeze(ns); assert.equal(vm.runInContext('captured()', ctx), ns);
  assert.equal(told, 1);
});
test('names: language files are fetched only from the game origin, even when caching fails', async () => {
  const names = namesSection;
  for (const [file, fetches] of [['https://evil.example/bundle/lang-en.1.js', 0], ['https://pokecatch-online.app/bundle/lang-en.1.js', 1]]) {
    const fetched = [];
    const ctx = vm.createContext({
      URL, lang: 'en', window: { LANG_FILES: { en: [file] } },
      location: { href: 'https://pokecatch-online.app/', origin: 'https://pokecatch-online.app' },
      localStorage: { getItem: () => null, setItem: () => { throw new Error('quota'); } },
      fetch: async (url) => { fetched.push(url); return { text: async () => 'pokemon:{25:["Pikachu"]}' }; },
    });
    vm.runInContext(names, ctx);
    await vm.runInContext('loadNames("en")', ctx);
    assert.equal(fetched.length, fetches);
    assert.equal(vm.runInContext('rawName(25)', ctx), fetches ? 'Pikachu' : '#25');
  }
});
test('names: a form goes by its own name as the game writes it, not by its species; a Mega the pack does not name, by the panel\'s pattern', () => {
  const names = namesSection;
  const pokemon = { 646: ['酋雷姆'], 641: ['龙卷云'], 648: ['美洛耶塔'], 493: ['阿尔宙斯'], 201: ['未知图腾'], 25: ['皮卡丘'], 6: ['喷火龙'], 382: ['盖欧卡'] };
  const ctx = vm.createContext({
    lang: 'zh', T: () => ({ typeNames: { water: '水' }, megaNames: { M: '超级{name}', XY: '超级{name}{xy}', P: '原始{name}' } }),
    window: { I18N_DATA: { 'zh-Hans': { pokemon } }, I18N: { 'zh-Hans': { 'Kyurem Noir': '暗黑酋雷姆', 'Forme Totémique': '灵兽形态' } } },
    NS: {
      FORMS: {
        LIST: [{ id: 64601, base: 646, form: 'Kyurem Noir', full: true }, { id: 64101, base: 641, form: 'Forme Totémique' }, { id: 64801, base: 648, form: 'Forme Danse' }, { id: 49302, base: 493, form: 'Eau', plate: 'water' },
          { id: 70061, base: 6, form: 'Méga X', tag: 'MX', mega: true }, { id: 73821, base: 382, form: 'Primo', tag: 'P', mega: true }],
        // The game's own label, in the game's language: used when this language's pack has none
        label: (id) => ({ 64801: '舞步形态' }[id] || null),
      },
      UNOWN: { letterOf: (id) => (id === 20102 ? 'C' : null) },
      Game: { DEX: { 90025: { num: 25 } } },
    },
  });
  vm.runInContext(names, ctx);
  vm.runInContext('loadNames("zh")', ctx);
  const name = (id) => vm.runInContext(`rawName(${id})`, ctx);
  assert.deepEqual([646, 64601, 64101, 64801, 49302, 20102, 90025, 70061, 73821].map(name), ['酋雷姆', '暗黑酋雷姆', '龙卷云 (灵兽形态)', '美洛耶塔 (舞步形态)', '阿尔宙斯 (水)', '未知图腾 C', '皮卡丘', '超级喷火龙X', '原始盖欧卡']);
});
test('search: with the Forms switch on, a species is followed by those of its forms whose name or number holds the search (Heat Rotom under "洛托姆" or "加热"); off, by none', () => {
  const cut = (from, to) => source.slice(source.indexOf(from), source.indexOf(to));
  const pokemon = { 6: ['喷火龙'], 25: ['皮卡丘'], 479: ['洛托姆'] };
  const LIST = [{ id: 47901, base: 479, form: 'Forme Chaleur' }, { id: 47902, base: 479, form: 'Forme Lavage' }, { id: 70061, base: 6, form: 'Méga X', tag: 'MX', mega: true }];
  const ctx = vm.createContext({
    lang: 'zh', T: () => ({ typeNames: {}, megaNames: { M: '超级{name}', XY: '超级{name}{xy}', P: '原始{name}' } }),
    window: { I18N_DATA: { 'zh-Hans': { pokemon } }, I18N: { 'zh-Hans': { 'Forme Chaleur': '加热形态', 'Forme Lavage': '清洗形态' } } },
    NS: { FORMS: { LIST, baseOf: (id) => LIST.find((f) => f.id === id)?.base ?? id }, POKEDEX: [6, 25, 479, 47901, 47902, 70061].map((id) => ({ id })) },
  });
  vm.runInContext(`${namesSection}\n${cut('  function dexBase(mon)', '  // The regions a scope takes in')}\n${cut("  // Each species' other forms", '  // A Mega (or Primal) form:')}`, ctx);
  vm.runInContext('loadNames("zh")', ctx);
  const hits = (q, forms) => Array.from(vm.runInContext(`searchHits(${JSON.stringify(q)}, ${forms ? 'formsByBase()' : 'null'})`, ctx));
  assert.deepEqual(hits('洛托姆', false), [479]);
  assert.deepEqual(hits('洛托姆', true), [479, 47901, 47902]);
  assert.deepEqual(hits('加热', true), [47901]);
  assert.deepEqual(hits(' 47902 ', true), [47902]);
  assert.deepEqual(hits('喷火龙', true), [6, 70061]);
});
test('search: a whole name or number comes first, then names that start with the search, then the rest, each in the Pokédex\'s order, in any language the panel has names in', () => {
  const ctx = vm.createContext({ lang: 'en', T: () => ({}), TEXT: { zh: {} }, window: {}, NS: { FORMS: { LIST: [] } } });
  vm.runInContext(namesSection, ctx);
  const names = { en: { 15: 'Beedrill', 52: 'Meowth', 150: 'Mewtwo', 151: 'Mew', 199: 'Slomew', 215: 'Mewling' }, zh: { 15: '大针蜂', 52: '喵喵', 150: '超梦', 151: '梦幻', 199: '呆梦', 215: '梦' } };
  vm.runInContext(`Object.assign(nameDict, ${JSON.stringify(names)})`, ctx);
  const hits = (q, max) => Array.from(vm.runInContext(`searchHits(${JSON.stringify(q)}, null, ${max || 8})`, ctx));
  assert.deepEqual(hits('mew'), [151, 150, 215, 199]);
  assert.deepEqual(hits('MEW', 1), [151]);
  assert.deepEqual(hits('me'), [52, 150, 151, 215, 199]);
  assert.deepEqual(hits('15'), [15]);
  assert.deepEqual(hits('梦'), [215, 151, 150, 199]);
});
test('names: in a language the game has not loaded, form labels come from its pack, fetched once and kept', async () => {
  const names = namesSection;
  // A pack with names enough to be kept (a cache of 100 or fewer is taken for a broken one)
  const mons = { ...Object.fromEntries(Array.from({ length: 120 }, (_, i) => [i + 1, `Mon ${i + 1}`])), 641: 'Tornadus', 646: 'Kyurem' };
  const pack = `window.I18N_DATA["en"]={pokemon:{${Object.entries(mons).map(([id, n]) => `${id}:["${n}"]`).join(',')}}};(window.I18N=window.I18N||{})["en"]={"Forme Totémique":"Therian Forme","Kyurem Noir":"Black Kyurem"};`;
  const kept = new Map(), fetched = [];
  const page = () => {
    const ctx = vm.createContext({
      URL, lang: 'en', T: () => ({ typeNames: {} }), window: { LANG_FILES: { en: ['https://pokecatch-online.app/bundle/lang-en.1.js'] } },
      location: { href: 'https://pokecatch-online.app/', origin: 'https://pokecatch-online.app' },
      localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)) },
      fetch: async (url) => { fetched.push(url); return { text: async () => pack }; },
      // The game plays in Chinese: its own labels are not this language's
      NS: { FORMS: { LIST: [{ id: 64601, base: 646, form: 'Kyurem Noir', full: true }, { id: 64101, base: 641, form: 'Forme Totémique' }], label: () => '灵兽形态' } },
    });
    vm.runInContext(names, ctx);
    return ctx;
  };
  for (const n of [1, 1]) {
    const ctx = page();
    await vm.runInContext('loadNames("en")', ctx);
    assert.deepEqual([64101, 64601].map((id) => vm.runInContext(`rawName(${id})`, ctx)), ['Tornadus (Therian Forme)', 'Black Kyurem']);
    assert.equal(fetched.length, n);
  }
});
test("names: labels asked for before the game's forms are there are read once they are, without fetching the pack again", async () => {
  const names = namesSection;
  const mons = { ...Object.fromEntries(Array.from({ length: 120 }, (_, i) => [i + 1, `Mon ${i + 1}`])), 641: 'Tornadus', 521: 'Unfezant' };
  // The file writes a key that is a plain word bare (Femelle)
  const pack = `window.I18N_DATA["en"]={pokemon:{${Object.entries(mons).map(([id, n]) => `${id}:["${n}"]`).join(',')}}};(window.I18N=window.I18N||{})["en"]={"Méga-{name} {xy}":"Mega {name} {xy}","Forme Totémique":"Therian Forme",Femelle:"Female"};`;
  const fetched = [], forms = { label: () => null };
  const ctx = vm.createContext({
    URL, lang: 'en', T: () => ({ typeNames: {} }), window: { LANG_FILES: { en: ['https://pokecatch-online.app/bundle/lang-en.1.js'] } },
    location: { href: 'https://pokecatch-online.app/', origin: 'https://pokecatch-online.app' },
    localStorage: { getItem: () => null, setItem: () => {} },
    fetch: async (url) => { fetched.push(url); return { text: async () => pack }; },
    NS: { FORMS: forms },
  });
  vm.runInContext(names, ctx);
  await vm.runInContext('loadNames("en")', ctx);
  forms.LIST = [{ id: 70061, base: 6, form: 'Méga X', tag: 'MX', mega: true }, { id: 64101, base: 641, form: 'Forme Totémique' }, { id: 52101, base: 521, form: 'Femelle', female: true }];
  await vm.runInContext('loadNames("en")', ctx);
  assert.deepEqual([70061, 64101, 52101].map((id) => vm.runInContext(`rawName(${id})`, ctx)), ['Mega Mon 6 X', 'Tornadus (Therian Forme)', 'Unfezant (Female)']);
  assert.equal(fetched.length, 1);
});
// A page with the names section, a game that comes in later (NS set on the context), and the panel's own render step
function namesPage({ stored = {}, files = true, fetchText = null } = {}) {
  const names = namesSection;
  const at = source.indexOf('    const names = loadNames(lang);'), step = source.slice(at, source.indexOf('    let html;', at));
  const kept = new Map(Object.entries(stored)), fetched = [];
  const ctx = vm.createContext({
    URL, NS: null, lang: 'en', T: () => ({ typeNames: {} }), window: files ? { LANG_FILES: { en: ['https://pokecatch-online.app/bundle/lang-en.1.js'] } } : {},
    location: { href: 'https://pokecatch-online.app/', origin: 'https://pokecatch-online.app' },
    localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)) },
    fetch: async (url) => { fetched.push(url); return { text: async () => fetchText() } },
  });
  // Capped so a redraw loop fails the test instead of hanging it
  vm.runInContext(`${names}
    let namesJob = null, renders = 0;
    function render() { if (++renders > 50) return; ${step} }`, ctx);
  return { ctx, kept, fetched, run: (code) => vm.runInContext(code, ctx) };
}
const monsTo = (top, extra = {}) => ({ ...Object.fromEntries(Array.from({ length: top }, (_, i) => [i + 1, `Mon ${i + 1}`])), ...extra });
const packOf = (mons, labels = {}) => `window.I18N_DATA["en"]={pokemon:{${Object.entries(mons).map(([id, n]) => `${id}:["${n}"]`).join(',')}}};(window.I18N=window.I18N||{})["en"]=${JSON.stringify(labels)};`;
const kalosGame = () => ({
  STORY: { REGIONS: [{ dex: [1, 649] }, { dex: [650, 721] }] },
  FORMS: { LIST: [{ id: 64101, base: 641, form: 'Forme Totémique' }], label: () => '灵兽形态', baseOf: (id) => (id === 64101 ? 641 : id) },
});
test('names: the panel\'s other language, which the search asks for, is wanted by its names alone: once kept, its file is not read again on a later load; the panel\'s own is, for the game\'s text', async () => {
  const load = async (lang, stored = {}) => {
    const p = namesPage({ stored, fetchText: () => packOf(monsTo(721), { 'Forme Totémique': 'Therian Forme' }) });
    Object.assign(p.ctx, { lang, NS: { ...kalosGame(), I18n: { lang: 'zh-Hans' } } });
    await p.run('loadNames("en")');
    return [p.fetched.length, p.run('nameDict.en[25]'), Object.fromEntries(p.kept)];
  };
  const [n, name, kept] = await load('zh');
  assert.deepEqual([n, name], [1, 'Mon 25']);
  assert.deepEqual((await load('zh', kept)).slice(0, 2), [0, 'Mon 25']);
  assert.deepEqual((await load('en', kept)).slice(0, 2), [1, 'Mon 25']);
});
test('names: a panel drawn before the game\'s modules does not keep a 649-species cache and old form labels for good', async () => {
  const p = namesPage({
    stored: { 'eggq-names-en': JSON.stringify(monsTo(649)), 'cc-formNames-en': '{}' },
    fetchText: () => packOf(monsTo(721, { 641: 'Tornadus', 721: 'Volcanion' }), { 'Forme Totémique': 'Therian Forme' }),
  });
  // Before the modules nothing says the cache is old: it is shown, and nothing is downloaded
  p.run('render()'); await settle();
  assert.deepEqual([p.run('rawName(25)'), p.run('rawName(721)'), p.fetched.length], ['Mon 25', '#721', 0]);
  // Once they are, the next render reads the language file once and draws what it brought
  p.ctx.NS = kalosGame();
  p.run('render()'); await settle();
  assert.deepEqual([p.run('rawName(721)'), p.run('rawName(64101)'), p.fetched.length, p.run('renders')], ['Volcanion', 'Tornadus (Therian Forme)', 1, 3]);
  assert.equal(JSON.parse(p.kept.get('eggq-names-en'))[721], 'Volcanion');
  assert.equal(JSON.parse(p.kept.get('cc-formNames-en')).labels['Forme Totémique'], 'Therian Forme');
  for (let i = 0; i < 3; i++) p.run('render()');
  await settle();
  assert.deepEqual([p.fetched.length, p.run('renders')], [1, 6]);
  // The next page takes the updated cache at once, with no download
  const next = namesPage({ stored: Object.fromEntries(p.kept) });
  next.ctx.NS = kalosGame();
  next.run('render()'); await settle();
  assert.deepEqual([next.run('rawName(721)'), next.run('rawName(64101)'), next.fetched.length, next.run('renders')], ['Volcanion', 'Tornadus (Therian Forme)', 0, 1]);
});
test('names: plain Vivillon is named with its Meadow Pattern once the game has patterns, as its other patterns are', async () => {
  const labels = { 'Motif Monarchie': 'Elegant Pattern', 'Méga-{name}': null, 'Méga-{name} {xy}': null, 'Primo-{name}': null };
  const p = namesPage({ files: false, stored: { 'eggq-names-en': JSON.stringify(monsTo(721, { 666: 'Vivillon' })), 'cc-formNames-en': JSON.stringify({ v: 2, labels }) } });
  p.ctx.T = () => ({ typeNames: {}, vivBase: 'Meadow Pattern' });
  p.ctx.NS = { STORY: { REGIONS: [{ dex: [1, 721] }] }, FORMS: { LIST: [{ id: 66603, base: 666, form: 'Motif Monarchie' }], baseOf: (id) => (id === 66603 ? 666 : id) } };
  p.run('render()'); await settle();
  assert.deepEqual([p.run('rawName(666)'), p.run('rawName(66603)')], ['Vivillon', 'Vivillon (Elegant Pattern)']);
  p.ctx.NS.FORMS.vivillonPool = () => [66603];
  assert.deepEqual([p.run('rawName(666)'), p.run('rawName(66603)')], ['Vivillon (Meadow Pattern)', 'Vivillon (Elegant Pattern)']);
});
test('names: a cache read again and again, a failed download or an incomplete pack draws once, not in a loop', async () => {
  // Old labels and no language file to read them from: the cache is not parsed into a new object each render
  const cached = namesPage({ files: false, stored: { 'eggq-names-en': JSON.stringify(monsTo(721)), 'cc-formNames-en': '{}' } });
  cached.ctx.NS = kalosGame();
  cached.run('render()'); await settle();
  const dict = cached.run('nameDict.en');
  cached.run('render()'); await settle();
  assert.deepEqual([cached.run('renders'), cached.run('rawName(64101)'), cached.run('nameDict.en') === dict], [2, 'Mon 641 (灵兽形态)', true]);
  // A failed download is not retried and draws nothing more
  const failed = namesPage({ fetchText: () => { throw new Error('offline'); } });
  failed.ctx.NS = kalosGame();
  for (let i = 0; i < 3; i++) { failed.run('render()'); await settle(); }
  assert.deepEqual([failed.fetched.length, failed.run('renders'), failed.run('rawName(25)')], [1, 3, '#25']);
  // An error page is not cached as names
  const page = namesPage({ fetchText: () => '<html>502</html>' });
  page.ctx.NS = kalosGame();
  for (let i = 0; i < 3; i++) { page.run('render()'); await settle(); }
  assert.deepEqual([page.fetched.length, page.run('renders'), page.kept.size], [1, 3, 0]);
  // A pack that lacks the last species is taken as it is, drawn once
  const short = namesPage({ fetchText: () => packOf(monsTo(649), { 'Forme Totémique': 'Therian Forme' }) });
  short.ctx.NS = kalosGame();
  for (let i = 0; i < 3; i++) { short.run('render()'); await settle(); }
  assert.deepEqual([short.fetched.length, short.run('renders'), short.run('rawName(649)'), short.run('rawName(721)')], [1, 4, 'Mon 649', '#721']);
});
test('names: switching to the game\'s loaded pack replaces a cache once', async () => {
  const p = namesPage({ files: false, stored: { 'eggq-names-en': JSON.stringify(monsTo(721)), 'cc-formNames-en': JSON.stringify({ v: 2, labels: { 'Forme Totémique': 'Old', 'Méga-{name}': null, 'Méga-{name} {xy}': null, 'Primo-{name}': null } }) } });
  p.ctx.NS = kalosGame();
  p.run('render()');
  assert.equal(p.run('rawName(64101)'), 'Mon 641 (Old)');
  p.ctx.window.I18N_DATA = { en: { pokemon: { 641: ['Tornadus'] } } };
  p.ctx.window.I18N = { en: { 'Forme Totémique': 'Therian Forme' } };
  p.run('render()');
  const dict = p.run('nameDict.en');
  p.run('render()'); await settle();
  assert.deepEqual([p.run('rawName(64101)'), p.run('nameDict.en') === dict, p.run('renders')], ['Tornadus (Therian Forme)', true, 3]);
});
test('names: with the game\'s own form mapping, an Unown letter still goes by its species; other forms are unchanged', () => {
  const names = namesSection;
  const pokemon = { 641: ['龙卷云'], 201: ['未知图腾'], 25: ['皮卡丘'], 6: ['喷火龙'], 646: ['酋雷姆'] };
  const list = [{ id: 64601, base: 646, form: 'Kyurem Noir', full: true }, { id: 64101, base: 641, form: 'Forme Totémique' }, { id: 70061, base: 6, form: 'Méga X', tag: 'MX', mega: true }];
  for (const dex of [{ 90025: { num: 25 } }, { 90025: { num: 25 }, 20102: { num: 201 } }]) {
    const ctx = vm.createContext({
      lang: 'zh', T: () => ({ typeNames: {}, megaNames: { M: '超级{name}', XY: '超级{name}{xy}', P: '原始{name}' } }),
      window: { I18N_DATA: { 'zh-Hans': { pokemon } }, I18N: { 'zh-Hans': { 'Kyurem Noir': '暗黑酋雷姆', 'Forme Totémique': '灵兽形态' } } },
      NS: {
        // As the game's: a form's base, else the id itself (Unown letters are not forms)
        FORMS: { LIST: list, label: () => null, baseOf: (id) => list.find((f) => f.id === id)?.base ?? id },
        UNOWN: { ids: [201, 20101, 20102], letterOf: (id) => ['A', 'B', 'C'][[201, 20101, 20102].indexOf(id)] },
        Game: { DEX: dex },
      },
    });
    vm.runInContext(names, ctx);
    vm.runInContext('loadNames("zh")', ctx);
    assert.deepEqual([201, 20102, 64601, 64101, 70061, 90025, 99999].map((id) => vm.runInContext(`rawName(${id})`, ctx)),
      ['未知图腾', '未知图腾 C', '暗黑酋雷姆', '龙卷云 (灵兽形态)', '超级喷火龙X', '皮卡丘', '#99999']);
  }
});

// ---------- Game text in the panel's language ----------
// The game's strings as its language packs have them (French source → that language), and its item names by id
const GAME_DICTS = {
  en: { 'Forêt de Jade': 'Viridian Forest', 'Badge Âme': 'Soul Badge', Grotte: 'Cave', Pluie: 'Rain', Brume: 'Fog', Brouillard: 'Fog', 'Champ Psychique': 'Psychic Terrain', Nuit: 'Night' },
  'zh-Hans': { 'Forêt de Jade': '常磐森林', 'Badge Âme': '粉红徽章', Pluie: '下雨', Brume: '雾', Brouillard: '起雾', 'Champ Psychique': '精神场地', Nuit: '夜晚' },
};
const GAME_ITEMS = { en: { venusaurite: 'Venusaurite' }, 'zh-Hans': { venusaurite: '妙蛙花进化石' } };
// The same strings as the game's language files write them: minified, keys bare or in "" or '', values in "", '' or ``
const LANG_FILE_TEXT = {
  'zh-Hans': '(window.I18N_DATA=window.I18N_DATA||{})["zh-Hans"]={pokemon:{1:["妙蛙种子","种子宝可梦","它会吸收背上种子里储存着的营养成长。"],3:["妙蛙花","种子宝可梦","花朵散发出迷人的香味。"]},moves:{"vine-whip":"藤鞭",rollout:"滚动"},items:{"fire-stone":"火之石",venusaurite:"妙蛙花进化石"}};'
    + '(window.I18N=window.I18N||{})["zh-Hans"]={"Forêt de Jade":"常磐森林",\'Badge Âme\':\'粉红徽章\',Pluie:"下雨",Brume:"雾",Brouillard:`起雾`,"Champ Psychique":"精神场地",Nuit:"夜晚","Il s\'ouvre à la réception.":"收到后立即打开。"};\n',
  en: '(window.I18N_DATA=window.I18N_DATA||{}).en={pokemon:{1:["Bulbasaur","Seed Pokémon","It grows by absorbing the nutrients stored in its seed."]},moves:{"vine-whip":"Vine Whip"},items:{"fire-stone":"Fire Stone",venusaurite:"Venusaurite"}};'
    + '(window.I18N=window.I18N||{}).en={"Forêt de Jade":"Viridian Forest",\'Badge Âme\':\'Soul Badge\',Grotte:"Cave",Pluie:"Rain",Brume:"Fog",Brouillard:"Fog","Champ Psychique":"Psychic Terrain",Nuit:"Night"};\n',
};
// The panel over a game playing in `gameKey` (fr: no pack loaded), with its translation, the names it replaced at start
// in its own language (weathers, day phases, items) and the panel's own render step; `files` serves language files
function panelLangPage({ panel = 'zh', gameKey = 'en', stored = {}, files = { 'zh-Hans': () => LANG_FILE_TEXT['zh-Hans'], en: () => LANG_FILE_TEXT.en } } = {}) {
  const names = source.slice(source.indexOf('  // ---------- Pokémon names,'), source.indexOf('  // ---------- Static sprites'));
  const at = source.indexOf('    const names = loadNames(lang);'), step = source.slice(at, source.indexOf('    let html;', at));
  const dict = GAME_DICTS[gameKey] || {}, t = (s) => dict[s] ?? s;
  const types = { rain: { name: t('Pluie'), icon: '🌧️' }, fog: { name: t('Brouillard'), icon: '🌫️' }, psyche: { name: t('Champ Psychique'), icon: '🔮' } };
  const phases = [{ key: 'night', name: t('Nuit'), icon: '🌙' }];
  const ns = {
    I18n: { lang: gameKey }, _t: t, ITEM_NAMES: { venusaurite: GAME_ITEMS[gameKey]?.venusaurite || 'Florizarrite' },
    CONFIG: { WEATHER: { TYPES: types } },
    DAYTIME: { PHASES: phases, phase: () => phases[0], cond: (k) => phases.find((p) => p.key === k) || types[k] },
    WEATHER: { info: (k) => types[k] },
    STORY: { CHAPTERS: [{ name: 'Forêt de Jade', steps: [] }, { name: 'Grotte', steps: [] }], REGIONS: [{ key: 'kanto', name: 'Kanto' }], regionOf: () => ({ key: 'kanto' }) },
    Adventure: {}, Game: { S: { adv: { chapter: 0, unlocked: 1, node: 0, nodes: [] } } },
  };
  const live = gameKey in GAME_DICTS;
  const kept = new Map([['cc-lang', JSON.stringify(panel)], ['cc-riskOk', '"0.6.0"'], ...Object.entries(stored)]), fetched = [];
  const ctx = vm.createContext({
    ns, console, URL, navigator: { language: 'zh-CN' },
    document: { hidden: false, title: 'Game', body: { classList: { contains: () => false } }, addEventListener() {}, getElementById: () => null },
    location: { href: 'https://pokecatch-online.app/', origin: 'https://pokecatch-online.app', reload() {} },
    window: {
      I18N: live ? { [gameKey]: dict } : {},
      I18N_DATA: live ? { [gameKey]: { pokemon: { 1: [t('Bulbizarre')] }, items: GAME_ITEMS[gameKey] } } : {},
      LANG_FILES: Object.fromEntries(Object.keys(files).map((k) => [k, [`https://pokecatch-online.app/bundle/lang-${k}.1.js`]])),
    },
    localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) },
    setTimeout: () => 0, clearTimeout() {},
    fetch: async (url) => { fetched.push(url); const k = /lang-(.+)\.1\.js$/.exec(url)[1]; return { text: async () => files[k]() }; },
  });
  // Capped so a redraw loop fails the test instead of hanging it
  vm.runInContext(`${core}${names}
    const syncControls = () => {};
    let namesJob = null, renders = 0;
    function render() { if (++renders > 50) return; ${step} }
    Object.freeze(ns);`, ctx);
  const run = (code) => vm.runInContext(code, ctx);
  // What the panel shows for a chapter, the weathers and day phase, the Mega Stone, and a Mega Raid's line using them
  const texts = () => ({
    chapter: run('chapterName(0)'), missing: run('chapterName(1)'), rain: run('weatherInfo("rain").name'), fog: run('cond("fog").name'),
    night: run('cond("night").name'), stone: run('itemName("venusaurite")'),
    raid: run('dexMethodText({ k: "megaRaid", ch: 0, place: "Badge Âme", when: "rain", gem: "venusaurite" })'),
  });
  return { run, texts, fetched, kept };
}
test('panel language: with the game in English, a Chinese panel shows places, weathers and Mega Stones from the Chinese pack, fetched once', async () => {
  // Names and form labels already kept from an earlier page: the file is fetched for the game's text alone
  const p = panelLangPage({ stored: { 'eggq-names-zh-Hans': JSON.stringify(monsTo(120)), 'cc-formNames-zh-Hans': '{}' } });
  // Before the file is in: the game's own text, as before
  assert.equal(p.texts().chapter, 'Viridian Forest');
  for (let i = 0; i < 3; i++) { p.run('render()'); await settle(); }
  const zh = p.texts();
  // Fog and Brume are both "Fog" in English: the weather is still the one the game shows
  assert.deepEqual({ ...zh, raid: undefined }, { chapter: '常磐森林', missing: 'Cave', rain: '下雨', fog: '起雾', night: '夜晚', stone: '妙蛙花进化石', raid: undefined });
  assert.equal(p.run('weatherInfo("psyche").name'), '精神场地');
  for (const s of ['常磐森林', '粉红徽章', '下雨', '妙蛙花进化石']) assert.ok(zh.raid.includes(s), `${s} in ${zh.raid}`);
  assert.doesNotMatch(zh.raid, /[A-Za-z]/);
  // One download, drawn once it came in; the dictionary is not stored
  assert.deepEqual([p.fetched, p.run('renders')], [['https://pokecatch-online.app/bundle/lang-zh-Hans.1.js'], 4]);
  assert.ok([...p.kept.values()].every((v) => !v.includes('常磐森林')));
  // Back to the game's language: its own text again, with nothing more downloaded
  p.run('lang = "en"; render()'); await settle();
  const en = p.texts();
  assert.deepEqual([en.chapter, en.rain, en.fog, en.stone, p.fetched.length], ['Viridian Forest', 'Rain', 'Fog', 'Venusaurite', 1]);
});
test('panel language: names kept from an earlier page give way to those of the pack downloaded now, which are kept in their place', async () => {
  const p = panelLangPage({ stored: { 'eggq-names-zh-Hans': JSON.stringify(monsTo(120, { 1: '旧名字' })), 'cc-formNames-zh-Hans': '{}' } });
  for (let i = 0; i < 3; i++) { p.run('render()'); await settle(); }
  assert.equal(p.run('rawName(1)'), '妙蛙种子');
  assert.equal(JSON.parse(p.kept.get('eggq-names-zh-Hans'))[1], '妙蛙种子');
});
test('panel language: with the game in French, an English panel reads the English pack; switching the panel to Chinese redraws in Chinese', async () => {
  const p = panelLangPage({ panel: 'en', gameKey: 'fr' });
  assert.deepEqual([p.texts().chapter, p.texts().rain, p.texts().stone], ['Forêt de Jade', 'Pluie', 'Florizarrite']);
  p.run('render()'); await settle();
  const en = p.texts();
  assert.deepEqual({ ...en, raid: undefined }, { chapter: 'Viridian Forest', missing: 'Cave', rain: 'Rain', fog: 'Fog', night: 'Night', stone: 'Venusaurite', raid: undefined });
  for (const s of ['Viridian Forest', 'Soul Badge', 'Rain', 'Venusaurite']) assert.ok(en.raid.includes(s), `${s} in ${en.raid}`);
  assert.doesNotMatch(en.raid, /Forêt|Badge Âme|Pluie|Florizarrite/);
  p.run('lang = "zh"; render()'); await settle();
  const zh = p.texts();
  // An entry the Chinese pack lacks falls back to the English one already read
  assert.deepEqual([zh.chapter, zh.missing, zh.rain, zh.fog, zh.stone, p.fetched.length, p.run('renders')], ['常磐森林', 'Cave', '下雨', '起雾', '妙蛙花进化石', 2, 4]);
});
test('panel language: an error page, a failed download or no language file keeps the game\'s text, fetched at most once, drawn once', async () => {
  for (const [files, fetches] of [
    [{ 'zh-Hans': () => '<html>502 Bad Gateway</html>' }, 1],
    [{ 'zh-Hans': () => { throw new Error('offline'); } }, 1],
    [{ 'zh-Hans': () => 'console.log("not a language file")' }, 1],
    [{}, 0],
  ]) {
    const p = panelLangPage({ files });
    const before = p.texts();
    for (let i = 0; i < 3; i++) { p.run('render()'); await settle(); }
    assert.deepEqual(p.texts(), before);
    assert.equal(before.chapter, 'Viridian Forest');
    assert.deepEqual([p.fetched.length, p.run('renders')], [fetches, 3]);
  }
});
test('panel language: when the panel and the game share a language, text is the game\'s own and nothing is fetched', async () => {
  for (const [panel, gameKey] of [['zh', 'zh-Hans'], ['en', 'en']]) {
    const p = panelLangPage({ panel, gameKey });
    for (let i = 0; i < 2; i++) { p.run('render()'); await settle(); }
    const d = GAME_DICTS[gameKey];
    assert.deepEqual({ ...p.texts(), raid: undefined },
      { chapter: d['Forêt de Jade'], missing: d.Grotte ?? 'Grotte', rain: d.Pluie, fog: d.Brouillard, night: d.Nuit, stone: GAME_ITEMS[gameKey].venusaurite, raid: undefined });
    assert.deepEqual([p.fetched.length, p.run('renders')], [0, 2]);
  }
});

// ---------- Game Corner ----------
// Reel stops (by reel) for each outcome; worked out by hand from the reel strips: lose pays on none of the five lines,
// seven and bar fill their middle line only, sevenTop the top line only, topBerries starts the top line with two
// berries, pikas fills the middle line with Pikachu, kokis starts the middle line with two Shellder
const SLOT_STOPS = { lose: [2, 5, 0], seven: [9, 1, 0], bar: [4, 8, 5], sevenTop: [0, 2, 1], topBerries: [1, 4, 0], pikas: [3, 5, 4], kokis: [2, 2, 1] };
function slotGame(plans) {
  const g = game();
  g.state.casino = { n: { sq: { '50x3': 7 } } };
  g.rolls = [];
  g.ns.Game.fixedRoll = (key, n, slot = 0) => {
    g.rolls.push([key, n, slot]);
    const [seq, i] = String(n).split(':');
    return (SLOT_STOPS[plans[seq]?.[+i] || 'lose'][slot] + 0.5) / 20;
  };
  return g;
}
test('slots: each bet reads its own count and sequence; jackpots and the next three of another kind count from the next spin', () => {
  const g = slotGame({ '50x3': { 8: 'topBerries', 9: 'bar', 10: 'pikas', 11: 'seven' } });
  const before = JSON.stringify(g.state);
  const f = g.run('slotForecast("50x3")');
  assert.equal(f.from, 7);
  // The two berries at spin 2 pay, but a small win needs three of a kind
  assert.deepEqual([{ ...f.bar }, { ...f.seven }, { ...f.small }], [{ at: 3 }, { at: 5 }, { at: 4, pay: 15, kind: 'pika' }]);
  assert.deepEqual(g.rolls.slice(0, 3), [['slot', '50x3:7', 0], ['slot', '50x3:7', 1], ['slot', '50x3:7', 2]]);
  assert.ok(g.rolls.every(([key, n]) => key === 'slot' && /^50x3:\d+$/.test(n)));
  // Kept until the count moves; then it starts from the new count
  const n = g.rolls.length;
  g.run('slotForecast("50x3")');
  assert.equal(g.rolls.length, n);
  g.state.casino.n.sq['50x3'] = 10;
  const later = g.run('slotForecast("50x3")');
  assert.deepEqual([{ ...later.seven }, { ...later.small }], [{ at: 2 }, { at: 1, pay: 15, kind: 'pika' }]);
  assert.equal(later.bar, null);   // none within the scan bound
  // 777 is three of a kind too, but no small win
  g.state.casino.n.sq['50x3'] = 11;
  const last = g.run('slotForecast("50x3")');
  assert.deepEqual([{ ...last.seven }, last.small], [{ at: 1 }, null]);
  // Every bet plays tier 3; another bet has its own count, from 0 when the save has none
  assert.equal(g.run('slotKey(250)'), '250x3');
  assert.equal(g.run('slotForecast(slotKey(5)).from'), 0);
  assert.equal(JSON.stringify(g.state), before.replace('"50x3":7', '"50x3":11'));
});
test('slots: 777, BAR or three of another kind on any of the five lines, naming that kind; a spin pays each line of three, or of two berries or Shellder starting it', () => {
  const g = slotGame({ '1x3': { 0: 'sevenTop', 1: 'topBerries', 2: 'bar', 3: 'pikas', 4: 'kokis' } });
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => { const s = g.run(`slotSpin("1x3", ${i})`); return [s.seven, s.bar, s.kind, s.pay]; }),
    [[true, false, null, 220], [false, false, null, 2], [false, true, null, 66], [false, false, 'pika', 15], [false, false, null, 1], [false, false, null, 0]]);
});
test('slots: the gold bet pays the most coins of any one bet with the spins the money affords, stopping at its last win among them', () => {
  // From count 7, ×50 pays BAR (66) at its 2nd spin, Pikachu (15) at its 4th and 777 (220) at its 5th; ×1 pays Pikachu
  // at its 1st and 777 at its 30th; every other spin of any bet loses. A spin costs 100 ₽ times the bet.
  const g = slotGame({ '50x3': { 8: 'bar', 10: 'pikas', 11: 'seven' }, '1x3': { 0: 'pikas', 29: 'seven' } });
  const before = JSON.stringify(g.state);
  const best = (money) => { const b = g.run(`slotBest(${money}, 100)`); return b && [b.m, b.k, b.coins]; };
  // Two ×50 spins pay 3,300, past all 100 ×1 spins (235)
  assert.deepEqual(best(10000), [50, 2, 3300]);
  // One bet, never ×50 and ×1 together
  assert.deepEqual(best(13000), [50, 2, 3300]);
  // Three ×50 spins: their last win is the 2nd
  assert.deepEqual(best(15000), [50, 2, 3300]);
  assert.deepEqual(best(25000), [50, 5, 15050]);
  // A ₽ short of the second ×50 spin, ×1's 777 at its 30th spin
  assert.deepEqual(best(9999), [1, 30, 235]);
  assert.equal(best(99), null);
  assert.equal(JSON.stringify(g.state), before);
});
test('slots: what the spins the money affords pay in all, to the last paying spin within them, each bet on its own sequence', () => {
  // As above: from count 7, ×50 pays BAR (66) at its 2nd spin, Pikachu (15) at its 4th and 777 (220) at its 5th; ×1
  // pays Pikachu at its 1st and 777 at its 30th
  const g = slotGame({ '50x3': { 8: 'bar', 10: 'pikas', 11: 'seven' }, '1x3': { 0: 'pikas', 29: 'seven' } });
  const before = JSON.stringify(g.state);
  // The forecast has scanned ×50 to its 777 already; spins past n do not count
  g.run('slotForecast("50x3")');
  const paid = (key, n) => JSON.parse(g.run(`JSON.stringify(slotPaid("${key}", ${n}))`));
  assert.deepEqual([0, 1, 2, 3, 4, 5, 40].map((n) => paid('50x3', n)), [null, null, [2, 66], [2, 66], [4, 81], [5, 301], [5, 301]]);
  assert.deepEqual(paid('50x3', 4), [4, 81]);
  assert.deepEqual([1, 29, 30].map((n) => paid('1x3', n)), [[1, 15], [1, 15], [30, 235]]);
  assert.equal(JSON.stringify(g.state), before);
});
test('drops: what came in since the chapter started, the team\'s EXP across level-ups, and another chapter starts over', () => {
  const g = game();
  g.state.stats = { battles: 10, caught: 2, hatched: 1, earned: 500, coinIn: 4, itemIn: { 'poke-ball': 3 } };
  g.state.team = ['a', 'b'];
  g.state.mons = [{ uid: 'a', id: 4, level: 5, xp: 10 }, { uid: 'b', id: 7, level: 100, xp: 0 }, { uid: 'c', id: 1, level: 3, xp: 0 }];
  g.ns.Game.xpForNext = (level) => level * 10;
  // Time away the game has not played yet belongs to before the start
  g.state.lastTick = Date.now() - 5 * 60000;
  g.run('trackDrops()');
  assert.equal(g.run('dropGains()'), null);
  g.state.lastTick = Date.now();
  g.run('trackDrops()');
  const zero = g.run('dropGains()');
  assert.deepEqual([zero.battles, zero.caught, zero.earned, zero.xp, zero.items.length], [0, 0, 0, 0, 0]);
  // Three battles, a catch, 120 ₽, two balls and a berry; the starter goes from level 5 (10 of 50) to 7 (4 of 70),
  // and a Pokémon outside the team levelling counts for nothing
  Object.assign(g.state.stats, { battles: 13, caught: 3, earned: 620, itemIn: { 'poke-ball': 5, 'berry-oran': 1 } });
  Object.assign(g.state.mons[0], { level: 7, xp: 4 });
  g.state.mons[2].level = 9;
  g.run('trackDrops()');
  const got = g.run('dropGains()');
  assert.deepEqual([got.battles, got.caught, got.hatched, got.earned, got.coinIn, got.xp], [3, 1, 0, 120, 0, 40 + 60 + 4]);
  assert.deepEqual(Array.from(got.items, ([id, n]) => [id, n]), [['poke-ball', 2], ['berry-oran', 1]]);
  assert.equal(JSON.parse(g.values.get('cc-drops')).xp, 104);
  g.adv.chapter = 1;
  g.run('trackDrops()');
  const fresh = g.run('dropGains()');
  assert.deepEqual([fresh.battles, fresh.earned, fresh.xp, fresh.items.length], [0, 0, 0, 0]);
});
test('drops: a reset taken back brings the record back with what dropped since; once another chapter has its own, it does nothing', () => {
  const g = game();
  g.state.stats = { battles: 10, earned: 500, itemIn: { 'poke-ball': 3 } };
  g.state.team = ['a'];
  g.state.mons = [{ uid: 'a', id: 4, level: 10, xp: 0 }];
  g.ns.Game.xpForNext = () => 100;
  const gains = () => { g.run('trackDrops()'); const x = g.run('dropGains()'); return [x.battles, x.earned, x.xp, Array.from(x.items, ([id, n]) => [id, n])]; };
  g.run('trackDrops()');
  Object.assign(g.state.stats, { battles: 12, earned: 600, itemIn: { 'poke-ball': 5 } }); g.state.mons[0].xp = 30;
  g.run('undo = resetDrops()');
  assert.deepEqual(gains(), [0, 0, 0, []]);
  Object.assign(g.state.stats, { battles: 13, earned: 650, itemIn: { 'poke-ball': 6 } }); g.state.mons[0].xp = 45;
  assert.deepEqual(gains(), [1, 50, 15, [['poke-ball', 1]]]);
  g.run('undo()');
  assert.deepEqual(gains(), [3, 150, 45, [['poke-ball', 3]]]);
  assert.equal(JSON.parse(g.values.get('cc-drops')).xp, 45);
  g.run('undo = resetDrops()'); g.adv.chapter = 1; g.run('trackDrops(); undo()');
  assert.deepEqual(gains(), [0, 0, 0, []]);
});
test('drops: a reload carries on, a counter the game started over counts from nought, a member joining counts from then', () => {
  const g = game();
  g.state.stats = { battles: 50, earned: 1000, itemIn: { 'poke-ball': 9 } };
  g.state.team = ['a'];
  g.state.mons = [{ uid: 'a', id: 4, level: 10, xp: 0 }, { uid: 'b', id: 7, level: 20, xp: 5 }];
  g.ns.Game.xpForNext = () => 100;
  g.run('trackDrops()');
  g.state.stats.battles = 52;
  g.state.mons[0].xp = 30;
  g.run('trackDrops()');
  const h = game({ stored: { 'cc-drops': g.values.get('cc-drops') } });
  Object.assign(h.state, { stats: { battles: 55, earned: 300, itemIn: { 'poke-ball': 2 } }, team: ['a', 'b'],
    mons: [{ uid: 'a', id: 4, level: 11, xp: 10 }, { uid: 'b', id: 7, level: 20, xp: 5 }] });
  h.ns.Game.xpForNext = () => 100;
  h.run('trackDrops()');
  const got = h.run('dropGains()');
  assert.deepEqual([got.battles, got.earned, got.xp, Array.from(got.items, ([id, n]) => [id, n])], [5, 300, 30 + 80, [['poke-ball', 2]]]);
  h.state.mons[1].xp = 25;
  h.run('trackDrops()');
  assert.equal(h.run('dropGains().xp'), 130);
});
test('drops: items bought in the shop, the Battle Tower or the event shop are not counted; one of them dropping as it is bought still is', () => {
  const g = game(), C = g.ns.CONFIG;
  C.SHOP = [{ id: 'exp-candy-s', qty: true }, { id: 'fire-stone', price: 100000 }];
  C.TOWER = { SHOP: [{ id: 'rare-candy', price: 100 }] };
  C.EVENT_SHOP = [{ id: 'rare-candy', cost: 'shards', price: 30, amount: 3 }];
  // An EXP Candy's price follows the shop region's economy
  g.ns.Game.shopPrice = (e) => (e.id === 'exp-candy-s' ? 1200 : e.price);
  Object.assign(g.state, { stats: { battles: 0, itemIn: {}, spent: {} }, tower: { bp: 500, bpOut: 0 }, events: { shards: 100 } });
  g.run('trackDrops()');
  // Ten EXP Candies S bought as a battle drops another and a Fire Stone
  Object.assign(g.state.stats, { battles: 1, spent: { candy: 12000 }, itemIn: { 'exp-candy-s': 11, 'fire-stone': 1 } });
  g.run('trackDrops()');
  // A Rare Candy for Battle Points and three for event shards, then a Fire Stone bought
  g.state.tower.bpOut = 100; g.state.events.shards = 70; g.state.stats.itemIn['rare-candy'] = 4;
  g.run('trackDrops()');
  g.state.stats.spent.shop = 100000; g.state.stats.itemIn['fire-stone'] = 2;
  g.run('trackDrops()');
  const items = (x) => Array.from(x.run('dropGains()').items, ([id, n]) => [id, n]);
  assert.deepEqual(items(g), [['exp-candy-s', 1], ['fire-stone', 1]]);
  // A reload carries on without them
  const h = game({ stored: { 'cc-drops': g.values.get('cc-drops') } });
  h.state.stats = g.state.stats;
  assert.deepEqual(items(h), [['exp-candy-s', 1], ['fire-stone', 1]]);
});
test('drops: Mega Stones count by key, a shiny one apart, from what the game holds and has used', () => {
  const g = game();
  g.state.stats = { battles: 1 };
  g.state.mega = { g: { venusaurite: [1, 0] }, s: {} };
  g.run('trackDrops()');
  // One Venusaurite used and another found, a Charizardite X and a shiny Venusaurite found
  g.state.mega = { g: { venusaurite: [0, 2], 'charizardite-x': [1, 0] }, s: { venusaurite: [1, 0] }, n: { venusaurite: 40 } };
  g.run('trackDrops()');
  assert.deepEqual(Array.from(g.run('dropGains().megas'), (x) => Array.from(x)), [['charizardite-x', false, 1], ['venusaurite', false, 1], ['venusaurite', true, 1]]);
  assert.deepEqual(Array.from(g.run('dropGains().items')), []);
});
test('drops: a League counts as one chapter through its rooms and back to the first after a defeat; EXP over a reading candies were fed in does not count', () => {
  const g = game();
  // Chapters 1 and 2 are one League's rooms
  g.ns.STORY.leagueOf = (ch) => (ch === 1 || ch === 2 ? [1, 2] : null);
  g.ns.CONFIG.EXP_CANDIES = { 'exp-candy-s': {} };
  const bag = { 'exp-candy-s': 5, 'rare-candy': 1 };
  g.ns.Game.itemCount = (k) => bag[k] || 0;
  g.ns.Game.xpForNext = () => 100;
  Object.assign(g.state, { stats: { battles: 0, earned: 0, itemIn: {} }, team: ['a'], mons: [{ uid: 'a', id: 4, level: 50, xp: 0 }] });
  g.adv.chapter = 1;
  g.run('trackDrops()');
  // A battle won in the first room, one in the second, then a defeat back to the first: one count all along
  Object.assign(g.state.stats, { battles: 1, earned: 100 }); g.state.mons[0].xp = 10; g.adv.chapter = 2;
  g.run('trackDrops()');
  Object.assign(g.state.stats, { battles: 2, earned: 200 }); g.state.mons[0].xp = 20; g.adv.chapter = 1;
  g.run('trackDrops()');
  let got = g.run('dropGains()');
  assert.deepEqual([got.battles, got.earned, got.xp], [2, 200, 20]);
  // Two EXP Candies and the Rare Candy fed, as another EXP Candy drops: the two levels they bring do not count
  bag['exp-candy-s'] = 4; bag['rare-candy'] = 0; g.state.stats.itemIn['exp-candy-s'] = 1;
  Object.assign(g.state.mons[0], { level: 52, xp: 40 });
  g.run('trackDrops()');
  assert.equal(g.run('dropGains().xp'), 20);
  // A battle after them counts again
  g.state.stats.battles = 3; g.state.mons[0].xp = 55;
  g.run('trackDrops()');
  got = g.run('dropGains()');
  assert.deepEqual([got.battles, got.xp], [3, 35]);
  // Another chapter starts over
  g.adv.chapter = 3;
  g.run('trackDrops()');
  assert.equal(g.run('dropGains().battles'), 0);
});
test("drops: EXP counts for the team fighting: a League challenge's team on the road, not the main team", () => {
  const g = game();
  g.ns.Game.xpForNext = () => 100;
  Object.assign(g.state, { stats: { battles: 0, earned: 0, itemIn: {} }, team: ['d'], road: ['a', 'gone'],
    mons: [{ uid: 'a', id: 4, level: 50, xp: 0 }, { uid: 'd', id: 7, level: 50, xp: 0 }] });
  g.run('trackDrops()');
  Object.assign(g.state.stats, { battles: 1 }); g.state.mons[0].xp = 30; g.state.mons[1].xp = 5;
  g.run('trackDrops()');
  assert.equal(g.run('dropGains().xp'), 30);
});
test('pachinko: box prizes follow the box count, the shop\'s stones and its largest candy', () => {
  const g = game();
  g.state.casino = { n: { mys: 46 } };
  g.ns.CONFIG.EXP_CANDIES = { 'exp-candy-s': {}, 'exp-candy-m': {}, 'exp-candy-xl': {}, 'exp-candy-big': {} };
  let xl = false;
  g.ns.Game.shopStones = () => ['fire-stone', 'water-stone'];
  g.ns.Game.shopUnlocked = ({ id }) => id === 'exp-candy-s' || id === 'exp-candy-m' || (xl && id === 'exp-candy-xl');
  const table = { 46: 0.10, 47: 0.95, 48: 0.80, 49: 0.958, 50: 0.99, 51: 0.97 };
  const rolls = [];
  g.ns.Game.fixedRoll = (key, n, slot = 0) => { rolls.push([key, n, slot]); return slot ? 0.6 : table[n] ?? 0.30; };
  const before = JSON.stringify(g.state);
  let f = g.run('pachiForecast()');
  assert.equal(f.boxes, 46); assert.equal(f.shots, undefined);
  assert.deepEqual(Array.from(f.next.slice(0, 6), (b) => ({ ...b })), [
    { at: 1, id: 'exp-candy-s', stone: false, top: false },
    { at: 2, id: 'rare-candy', stone: false, top: true },
    { at: 3, id: 'water-stone', stone: true, top: false },
    { at: 4, id: 'exp-candy-m', stone: false, top: false },   // an XL candy the shop does not sell yet comes as M
    { at: 5, id: 'belue-berry', stone: false, top: true },
    { at: 6, id: 'starf-berry', stone: false, top: true },
  ]);
  assert.equal(f.next.length, 30); assert.equal(f.next[6].id, 'berry-oran');
  assert.deepEqual(Array.from(f.top, (b) => [b.at, b.id]), [[2, 'rare-candy'], [5, 'belue-berry'], [6, 'starf-berry']]);
  assert.ok(rolls.every(([key, n, slot]) => key === 'mys' && n >= 46 && (slot === 0 || n === 48)));
  const n = rolls.length;
  g.run('pachiForecast()');
  assert.equal(rolls.length, n);
  xl = true;   // the shop starts selling XL candies
  assert.deepEqual({ ...g.run('pachiForecast()').next[3] }, { at: 4, id: 'exp-candy-xl', stone: false, top: true });
  g.state.casino.n.mys = 47;
  f = g.run('pachiForecast()');
  assert.equal(f.next[0].id, 'rare-candy');
  assert.equal(JSON.stringify(g.state), before.replace('"mys":46', '"mys":47'));
  // Since v0.6.0 the Cheri Berry has the Razz Berry's share
  assert.equal(g.run('pachiPick(0.5)'), 'cheri-berry');
});

// ---------- Game Corner coin pusher ----------
// A small stand-in for the game's CoinPusher (a page global), in its shape: a table's rand is the seed's rng; laying a
// table out draws two a coin (FILL of them; one from a save is laid out with FILL 0); a drop's path draws two a bounce
// row (the side, a jitter) off the walls, moves the gauge on and draws once more, every 4th drop bringing a shower of
// two coins; a step moves the time on, has the medals riding the plate push one another apart along it and puts each
// on the field 20 steps after it landed. Its bins, fences, sky and gems are the game's. pusherGame plays the game's
// side of each frame: a tap on the table drops a medal from where the launcher is, which lands 46 frames later, a
// shower's coins (two draws each) a few after; the table steps; the launcher sweeps from the table's second frame on
// (the first only notes the time). Every model call the script makes records the table it ran on.
const PUSH_DEF = {
  W: 272, D: 254, R: 7, ROWS: 8, STEP: 7, COIN: 10, DT: 1 / 60, PERIOD: 2.4, FILL: 20,
  BINS: [{ k: 'lost', w: 30 }, { k: 'coin', w: 66 }, { k: 'lost', w: 80 }, { k: 'coin', w: 66 }, { k: 'lost', w: 30 }],
  FENCES: [[-6, 166, 44, 118, 4], [278, 166, 228, 118, 4], [30, 204, 30, 254, 3], [96, 204, 96, 254, 3], [176, 204, 176, 254, 3], [242, 204, 242, 254, 3]],
  SKY: { every: 100, slots: [[0.3, 0], [0.4, 1], [0.5, 0], [0.6, 1], [0.7, 0]], megaSlot: 2, kinds: { gem: 0.55, stone: 0.3, evo: 0.15 } },
  GEM_TIERS: [0.6, 0.28, 0.1, 0.02],
  GEM_TYPES: ['normal', 'fire', 'water', 'grass', 'electric', 'ice', 'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'],
};
const standInRng = (seed) => { let s = (seed % 2147483646) + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
// Where the game's launcher is at phase u: across the plate (from R + 2 to W - R - 2) and back
const launcherAt = (u) => { u = ((u % 1) + 1) % 1; return 9 + 254 * (u < 0.5 ? 2 * u : 2 - 2 * u); };
function pusherGame({ stored = {} } = {}) {
  const calls = [], rafs = new Map(), ui = { gameAuto: false, coins: 500 }, drops = [], falling = [], shower = [];
  let rafId = 0, live = null, f = 0, el = 0, began = false, taps = 0, ours = true, foreign = 0, nudge = null;
  const CP = {
    DEF: PUSH_DEF,
    rng(seed) { calls.push(['rng', null]); return standInRng(seed); },
    create(cfg = {}, seed = 1) {
      calls.push(['create', null]);
      const P = { ...PUSH_DEF, ...cfg }, rand = standInRng(seed);
      for (let i = 0; i < 2 * P.FILL; i++) rand();
      return { P, t: 0, coins: [], air: [], out: [], wallUntil: -1, gauge: 0, seed, need: 100, rand };
    },
    path(tb, x) {
      if (ours) calls.push(['path', tb]);
      const P = tb.P;
      for (let r = 0; r < P.ROWS; r++) {
        x += (tb.rand() < 0.5 ? -P.STEP : P.STEP) + (tb.rand() - 0.5) * 0.6;
        if (x < P.R) x = 2 * P.R - x; else if (x > P.W - P.R) x = 2 * (P.W - P.R) - x;
      }
      tb.gauge++;
      tb.rand();
      return { x, y: P.R + 0.5, rain: tb.gauge % 4 === 0 ? { n: 2 } : null };
    },
    step(tb) {
      if (ours) calls.push(['step', tb]);
      tb.t += tb.P.DT;
      const A = tb.air;
      for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
        const p = A[i], q = A[j], gap = q.x - p.x, need = p.r + q.r;
        if (Math.abs(gap) >= need || Math.abs(q.y - p.y) > 2) continue;
        const push = ((need - Math.abs(gap)) / 2) * (gap < 0 ? -1 : 1);
        p.x -= push; q.x += push;
      }
      for (let i = A.length - 1; i >= 0; i--) if ((A[i].age = (A[i].age || 0) + 1) >= 20) { const o = A.splice(i, 1)[0]; o.y = 150; tb.coins.push(o); }
    },
    land(tb, d) {
      calls.push(['land', tb]); tb.air.push({ x: d.x, y: d.y, k: 'c', r: tb.P.R });
      if (d.wall) { tb.wallUntil = tb.t + tb.P.WALL.s; tb.out.push({ wall: true }); }
    },
    sky(tb, s) { calls.push(['sky', tb]); tb.air.push({ ...s, k: 'it', r: tb.P.IR }); },
    rain(tb, d) {
      calls.push(['rain', tb]);
      for (let i = 0; i < d.n; i++) tb.coins.push({ x: d.x + tb.rand(), y: d.y + tb.rand(), k: 'c', r: tb.P.R, shower: true });
    },
  };
  const game = (fn) => { ours = false; try { return fn(); } finally { ours = true; } };
  const g = game_({ stored, CP, rafs, ui, next: () => ++rafId });
  const board = { events: [], dispatchEvent(e) { this.events.push({ type: e.type, x: e.clientX, t: live.t }); if (e.type === 'pointerdown') taps++; return true; }, getBoundingClientRect: () => ({ left: 10, top: 20, width: 300, height: 338 }) };
  const qty = { textContent: '×10' };
  const screen = { dataset: { tab: 'push' }, querySelector: (sel) => ({
    '.cs-ubox canvas:not(.cs-u3d)': board, '.cs-uqty': qty, '.cs-uauto': { getAttribute: (k) => (k === 'aria-pressed' ? String(ui.gameAuto) : null) },
  })[sel] ?? null };
  const els = { 'screen-casino': screen, 'cs-root': { hidden: false }, 'cc-panel': { classList: { contains: (c) => c === 'cc-open' } } };
  g.document.getElementById = (id) => els[id] ?? null;
  g.ns.App.current = 'casino';
  g.ns.Screens.casino = { pushT: () => live };
  g.ns.Game.itemCount = (id) => (id === 'coin' ? ui.coins : 0);
  // The game's side of a frame, then what waits for a frame runs. A nudged medal lands dx off its path, or with a
  // prize riding beside where it lands, put there a few frames before.
  const spacing = { 1: 0.26, 5: 0.2, 10: 0.14, 50: 0.07, 100: 0.035 };
  let nextDrop = 0;
  function gameFrame() {
    if (live.t - nextDrop > 0.3) nextDrop = live.t;
    if (taps > 0 && live.t >= nextDrop) {
      taps--; ui.coins -= live.P.COIN;
      const gap = spacing[Number(qty.textContent.slice(1))];
      nextDrop = Math.max(nextDrop + gap, live.t - 2 * gap);
      const x0 = launcherAt(el), p = game(() => CP.path(live, x0)), drop = { t: live.t, x0, x: p.x };
      drops.push(drop);
      falling.push({ p, at: f + 46, nudge, drop }); nudge = null;
      if (p.rain) for (let k = 0; k < p.rain.n; k++) shower.push(f + 50 + 3 * k);
    }
    f++;
    for (const d of falling) if (d.nudge?.beside && d.at - f === 3) live.air.push({ x: d.p.x + 8, y: d.p.y, k: 'it', item: 'gem', r: 7 });
    while (falling.length && falling[0].at <= f) {
      const { p, nudge: n, drop } = falling.shift();
      drop.medal = { x: p.x + (n?.dx || 0), y: p.y, k: 'c', r: 7 };
      live.air.push(drop.medal);
    }
    while (shower.length && shower[0] <= f) { shower.shift(); game(() => live.coins.push({ x: 20 + 230 * live.rand(), y: 60 + 100 * live.rand(), k: 'c', r: 7, z: 0 })); }
    game(() => CP.step(live));
    if (began) el = (el + PUSH_DEF.DT / (/×100/.test(qty.textContent) ? 1.6 : 3.2)) % 1;
    began = true;
  }
  return {
    g, CP, calls, ui, board, screen, qty, drops,
    get live() { return live; },
    get foreign() { return foreign; },
    // The casino opens the pusher: its table from the save (at the time the save held) or a new one. The click that
    // opens it has the script watch the frames.
    open(t0 = 5, { fromSave = true, seed = 99 } = {}) {
      g.state.casino = { ...g.state.casino, push: fromSave ? { tb: { t: t0, gg: 0 } } : {} };
      g.run('pushSync()');
      live = CP.create(fromSave ? { FILL: 0 } : {}, seed);
      Object.assign(live, { t: fromSave ? t0 : 0, yp: 12, coins: [{ x: 100, y: 200, k: 'c', r: 7, z: 0 }, { x: 60, y: 220, k: 'it', item: 'gem', g: 'fire.1', r: 7.2, z: 1 }], air: [{ x: 60, y: 9, k: 'c', r: 7 }] });
      const rand = live.rand;
      live.rand = () => { if (ours) foreign++; return rand(); };
      g.run('pushWake()');
      return live;
    },
    frame(n = 1) {
      for (let i = 0; i < n; i++) {
        gameFrame();
        const due = [...rafs.values()]; rafs.clear();
        for (const fn of due) fn();
      }
    },
    launcher: () => launcherAt(el),
    // The game drops a medal on the next frame (the player's own tap, a launch of ×N)
    tap: () => { taps++; },
    // The next medal to land: dx off its path, or beside a prize riding where it lands
    nudge: (dx, beside = false) => { nudge = { dx, beside }; },
    clickQty: () => g.run('pushClick({ target: { closest: (s) => s === "#screen-casino .cs-uqty" } })'),
  };
}
function game_({ stored, CP, rafs, next }) {
  return game({
    stored: { 'cc-tab': '"slots"', 'cc-casinoView': '"push"', ...stored },
    more: () => ({ CasinoPushOn: () => true, Underground: {} }),
    globals: {
      window: { CoinPusher: CP },
      requestAnimationFrame: (fn) => { const id = next(); rafs.set(id, fn); return id; },
      cancelAnimationFrame: (id) => rafs.delete(id),
      PointerEvent: class { constructor(type, init) { Object.assign(this, init, { type }); } },
    },
  });
}
test('coin pusher: follows the table\'s draws from its start, so it knows where each medal lands; the live table is only read', () => {
  for (const fromSave of [true, false]) {
    const p = pusherGame();
    const live = p.open(5, { fromSave });
    p.frame(30);
    assert.equal(p.g.run('pushExact(pushTable())'), true);
    for (let i = 0; i < 12; i++) {
      p.frame(20 + 7 * i);
      const x0 = p.launcher(), at = p.g.run(`pushLandAt(pushTable().P, ${x0})`);
      p.tap(); p.frame();
      assert.equal(p.drops.at(-1).x, at, `${fromSave} drop ${i}`);
    }
    p.frame(120);
    // Showers came with every 4th drop; each landing fit, the first setting the launcher's phase
    assert.equal(p.g.run('pushRng.ok && pushRng.fixed'), true);
    assert.ok(p.g.run('pushRng.fits') >= 10, `fits ${p.g.run('pushRng.fits')}`);
    const u = p.g.run('pushAimAt(pushTable().P, pushPhase(pushClock, pushTable().t))');
    assert.ok(Math.abs(u - p.launcher()) < 1e-6, `${u} vs ${p.launcher()}`);
    // The model ran on stand-ins only, never landing anything, and the table's own draws were the game's
    assert.ok(p.calls.some(([k]) => k === 'path') && p.calls.some(([k]) => k === 'step') && p.calls.every(([, tb]) => tb !== live));
    assert.ok(!p.calls.some(([k]) => k === 'land'));
    assert.equal(p.foreign, 0);
  }
  // A table the game dropped on before the first look: its draws are unknown, the drops go by the launcher
  const q = pusherGame();
  q.open().gauge = 3;
  q.frame();
  assert.equal(q.g.run('pushExact(pushTable())'), false);
  q.g.run('setPushAuto(true)');
  assert.equal(q.g.timers.size, 1);
});
test('coin pusher: a landing the riders push aside still fits; three running that fit nothing end the exact landings', () => {
  const p = pusherGame();
  p.open(); p.frame(30);
  p.tap(); p.frame(60);
  assert.equal(p.g.run('pushRng.fixed'), true); assert.equal(p.g.run('pushRng.fits'), 1);
  // Beside a prize riding where it lands, the medal ends a few pixels off its path, as the replay has it
  p.tap(); p.nudge(0, true); p.frame(60);
  const pushed = p.drops.at(-1);
  assert.ok(Math.abs(pushed.medal.x - pushed.x) > 1, `${pushed.medal.x} vs ${pushed.x}`);
  assert.equal(p.g.run('pushRng.fits'), 2); assert.equal(p.g.run('pushRng.miss'), 0);
  // Off its path for nothing the riders show: a miss, gone with the next fit
  p.tap(); p.nudge(30); p.frame(60);
  assert.equal(p.g.run('pushRng.miss'), 1);
  p.tap(); p.frame(60);
  assert.equal(p.g.run('pushRng.miss'), 0); assert.equal(p.g.run('pushExact(pushTable())'), true);
  for (const dx of [30, -30]) { p.tap(); p.nudge(dx); p.frame(60); }
  assert.equal(p.g.run('pushExact(pushTable())'), true);
  p.tap(); p.nudge(30); p.frame(60);
  assert.equal(p.g.run('pushExact(pushTable())'), false);
});
test('coin pusher: recovers a shifted draw stream only after two consecutive witnesses, including drops still in flight', () => {
  const p = pusherGame(), live = p.open(); p.frame(30);
  p.tap(); p.frame(70);
  p.g.run('pushSeek(pushRng, pushRng.k + 4)'); // Follower four draws ahead; the game is untouched.
  for (let i = 0; i < 3; i++) { p.tap(); p.frame(70); }
  assert.equal(p.g.run('!pushRng.ok && pushRng.recover'), true);
  p.tap(); p.frame(70);
  assert.equal(p.g.run('!pushRng.ok && pushRng.recover'), true, 'one landing is insufficient');
  p.tap(); p.frame(30);
  p.tap(); p.frame(25);
  assert.equal(p.g.run('pushRng.ok && !pushRng.recover && pushRng.pend.length === 1'), true);
  const fits = p.g.run('pushRng.fits');
  p.frame(45);
  assert.equal(p.g.run('pushRng.fits'), fits + 1, 'the already-falling medal was rebuilt');
  const predicted = p.g.run(`pushLandAt(pushTable().P, ${p.launcher()})`);
  p.tap(); p.frame();
  assert.equal(p.drops.at(-1).x, predicted);
  assert.equal(p.g.run('pushRng.k'), 17 * 8 + 4, 'next draw includes the first two rain coins');
  assert.ok(p.calls.every(([, tb]) => tb !== live)); assert.equal(p.foreign, 0);
  p.g.run('pushClock.lost = true'); p.frame();
  assert.equal(p.g.run('!pushRng.ok && !pushRng.recover'), true, 'no independent launch position to verify');
});
test('coin pusher: medals reaching the field on their landing frame are matched, never counted as rain', () => {
  const p = pusherGame(), live = p.open(); p.frame(30);
  const step = p.CP.step;
  p.CP.step = (tb) => {
    if (tb === live && p.drops.at(-1)?.medal && tb.air.includes(p.drops.at(-1).medal)) {
      const m = p.drops.at(-1).medal;
      tb.air.splice(tb.air.indexOf(m), 1); tb.coins.push(m);
    }
    step(tb);
  };
  for (let i = 1; i <= 5; i++) {
    p.tap(); p.frame(46);
    assert.equal(p.g.run('pushRng.pend.length'), 0, `field landing ${i} consumed its own launch`);
    if (i === 4) assert.equal(p.g.run('pushRng.shower'), 2);
    p.frame(14);
  }
  assert.equal(p.g.run('pushRng.k'), 17 * 5 + 4);
  assert.equal(p.g.run('pushRng.shower'), 0); assert.equal(p.foreign, 0);
});
test('coin pusher: auto drop waits 1.5–4 s before each round, then taps the table on the frame its medal lands in the middle', () => {
  const one = { stored: { 'cc-pushQty': '1' } };
  const p = pusherGame(one);
  p.open(); p.frame(30);
  p.g.run('setPushAuto(true)');
  for (let n = 0; n < 8; n++) {
    const wait = [...p.g.timers.values()];
    assert.equal(wait.length, 1);
    assert.ok(wait[0].ms >= 1500 && wait[0].ms <= 4000);
    p.frame(5);
    assert.equal(p.board.events.length, 2 * n);
    p.g.fire();
    const from = p.live.t;
    for (let i = 0; i < 400 && p.board.events.length === 2 * n; i++) p.frame();
    assert.deepEqual(p.board.events.slice(2 * n).map((e) => [e.type, e.x]), [['pointerdown', 160], ['pointerup', 160]]);
    assert.ok(p.board.events[2 * n].t - from <= 1.6 + 2 * PUSH_DEF.DT);
    // Within a frame's move of the middle (half a step more before a landing has set the launcher's phase)
    p.frame();
    assert.ok(Math.abs(p.drops.at(-1).x - 136) <= 3, `lands ${p.drops.at(-1).x}`);
    p.frame(60);
  }
  // While the game is still dropping a launch of ×N (a medal every 140 ms), the tap waits until half a second after
  const r = pusherGame(one);
  r.open(); r.frame(30);
  r.g.run('setPushAuto(true)'); r.g.fire();
  let last = 0;
  for (let i = 0; i < 600 && !r.board.events.length; i++) {
    if (i < 150 && i % 8 === 0) { r.tap(); last = r.live.t + PUSH_DEF.DT; }
    r.frame();
  }
  assert.equal(r.board.events.filter((e) => e.type === 'pointerup').length, 1);
  const mine = r.board.events.find((e) => e.type === 'pointerup');
  assert.ok(mine.t - last >= 0.5 - 1e-9, `${mine.t} after ${last}`);
  // Without the draws (a table with no seed), on the frame the launcher passes the middle: from the first frame (one
  // step after the save's time) at 3.2 s a sweep, the player going ×10 → ×50 at once and → ×100 a while later, which
  // halves the sweep
  const s = pusherGame(one);
  s.open();
  s.live.seed = undefined;
  s.g.run('pushRng = null; pushSync()');
  const t0 = 5 + PUSH_DEF.DT;
  s.frame(37);
  const t1 = s.live.t;
  s.clickQty(); s.qty.textContent = '×50';
  s.frame(23);
  const t2 = s.live.t;
  s.clickQty(); s.qty.textContent = '×100';
  const phase = (t) => (t1 - t0) / 3.2 + (Math.min(t, t2) - t1) / 3.2 + Math.max(0, t - t2) / 1.6;
  assert.equal(s.g.run('pushExact(pushTable())'), false);
  s.g.run('setPushAuto(true)'); s.g.fire();
  for (let i = 0; i < 400 && !s.board.events.length; i++) s.frame();
  const at = s.board.events[0].t;
  assert.ok(Math.abs(launcherAt(phase(at)) - 136) <= 6, `aim ${launcherAt(phase(at))}`);
  // A table the script did not see made has an unknown launcher: no drop
  const q = pusherGame();
  q.g.state.casino = {};
  q.open(5);
  q.g.run('pushClock = null; pushBase = null; pushSync()');
  q.g.run('setPushAuto(true)');
  assert.equal(q.g.timers.size, 0); assert.equal(q.g.run('pushNote.why'), 'sync'); assert.equal(q.g.run('pushAuto'), false);
});
test('coin pusher: a round of the script\'s own ×N aims each tap, one wait per round, the coins kept checked per medal and the game\'s ×N setting the gap', () => {
  // The script's ×10 with the game's ×10 (140 ms apart), its ×5 with the game's ×1 (260 ms apart)
  for (const [qty, game, gap] of [[10, '×10', 0.14], [5, '×1', 0.26]]) {
    const p = pusherGame({ stored: { 'cc-pushKeep': '100', 'cc-pushQty': String(qty) } });
    p.qty.textContent = game;
    p.open(); p.frame(30);
    p.g.run('setPushAuto(true)');
    assert.equal(p.g.timers.size, 1);
    p.g.fire();
    for (let i = 0; i < 2600 && p.drops.length < qty; i++) p.frame();
    assert.equal(p.drops.length, qty); assert.equal(p.board.events.length, 2 * qty);
    assert.equal(p.g.run('pushTurn'), qty);
    assert.ok(p.drops.every((d) => Math.abs(d.x - 136) <= 3), p.drops.map((d) => d.x).join(' '));
    assert.ok(p.drops.slice(1).every((d, i) => d.t - p.drops[i].t >= gap - 1e-9));
    // The next round waits its turn
    assert.equal(p.g.timers.size, 1);
    p.frame(240); assert.equal(p.drops.length, qty);
  }
  const p = pusherGame({ stored: { 'cc-pushKeep': '100' } });
  p.open(); p.frame(30); p.g.run('setPushAuto(true)'); p.g.fire();
  p.ui.coins = 110;
  for (let i = 0; i < 500 && !p.drops.length; i++) p.frame();
  p.frame(400);
  assert.equal(p.drops.length, 1); assert.equal(p.g.run('pushNote.why'), 'keep');
  assert.equal(p.g.run('pushAuto'), false);
});
for (const [name, change, why] of [
  ['coins would go below what it keeps', (p) => { p.ui.coins = 109; }, 'keep'],
  ['the pusher closes', (p) => { p.screen.dataset.tab = 'shop'; }, 'closed'],
  ['the page goes to the background', (p) => { p.g.document.hidden = true; }, 'hidden'],
  ['the game\'s own auto play is on', (p) => { p.ui.gameAuto = true; }, 'gameauto'],
  ['the game lock is lost', (p) => { p.g.ns.TabLock.lost = true; }, 'lock'],
]) test(`coin pusher: auto drop stops when ${name}, while waiting or aiming`, () => {
  for (const stage of ['wait', 'aim']) {
    const p = pusherGame({ stored: { 'cc-pushKeep': '100' } });
    p.open();
    p.g.run('setPushAuto(true)');
    assert.equal(p.g.values.get('cc-pushAuto'), 'true'); assert.equal(p.g.timers.size, 1);
    if (stage === 'aim') p.g.fire();
    change(p);
    if (stage === 'wait') p.g.fire(); else p.frame(400);
    assert.equal(p.board.events.length, 0, stage);
    // A tab that lost the game stops its own, leaving the stored setting to the tab that has the game now
    assert.equal(p.g.run('pushAuto'), false); assert.equal(p.g.values.get('cc-pushAuto'), why === 'lock' ? 'true' : 'false');
    assert.deepEqual({ ...p.g.run('pushNote') }, { why, auto: true });
  }
});
test('coin pusher: auto drop needs the rules acknowledged, and each drop arms the next at once', () => {
  const p = pusherGame({ stored: { 'cc-riskOk': null } });
  p.open();
  p.g.run('setPushAuto(true)');
  assert.equal(p.g.timers.size, 0); assert.equal(p.g.run('pushAuto'), false); assert.equal(p.g.run('pushNote.why'), 'rules');
  const q = pusherGame({ stored: { 'cc-pushKeep': '100', 'cc-pushQty': '1' } });
  q.open(); q.frame(30);
  q.g.run('setPushAuto(true)');
  for (let n = 1; n <= 6; n++) {
    q.g.fire();
    for (let i = 0; i < 400 && q.board.events.length < 2 * n; i++) q.frame();
    assert.equal(q.board.events.length, 2 * n);
    const wait = [...q.g.timers.values()];
    assert.equal(wait.length, 1); assert.ok(wait[0].ms >= 1500 && wait[0].ms <= 4000);
  }
  q.frame();
  assert.equal(q.drops.length, 6);
  assert.ok(q.drops.every((d) => Math.abs(d.x - 136) <= 3), q.drops.map((d) => d.x.toFixed(1)).join(' '));
  assert.equal(q.g.run('pushAuto'), true);
});
// The game's fixedRoll for the prizes from the sky: prize k's rolls by slot (kind, gem tier, gem type, which item),
// else those of a Common Normal Gem
const skyRolls = (rolls) => (key, n, slot) => (key === 'pushsky' ? (rolls[n] || [0.2, 0.1, 0, 0])[slot] : 0.5);
test('coin pusher: medals push a prize not yet past the fences toward a paying lane, the goal\'s first, then a jackpot', () => {
  const p = pusherGame({ stored: { 'cc-pushQty': '1' } });
  const live = p.open(); p.frame(30);
  const aim = () => p.g.run('pushSteer(pushTable()).x');
  // The one prize is past the fences: the middle
  assert.equal(aim(), 136);
  // Riding the plate in the middle lane: 18 px to its far side from the nearest paying lane's middle (63); within
  // 23 px of that middle, straight behind it; by the wall, from the wall's side (as far out as medals land)
  const gem = { x: 100, y: 9, k: 'it', item: 'gem', g: 'water.0', r: 7.2 };
  live.air.push(gem);
  assert.equal(aim(), 118);
  gem.x = 80; assert.equal(aim(), 80);
  gem.x = 20; assert.equal(aim(), 9);
  // Two of a kind: each drop goes behind the next in turn, frontmost first, 10 px off a lane instead of 18
  gem.x = 100;
  const gem2 = { x: 200, y: 30, k: 'it', item: 'gem', g: 'fire.0', r: 7.2 };
  live.air.push(gem2);
  assert.equal(aim(), 200);
  p.g.run('pushTurn++'); assert.equal(aim(), 110);
  p.g.run('pushTurn++'); assert.equal(aim(), 200);
  live.air.splice(live.air.indexOf(gem2), 1);
  // A jackpot goes first, though further back; the goal before it
  live.air.push({ x: 230, y: 8, k: 'it', item: 'dragon-scale', r: 7.2 });
  assert.equal(aim(), 230);
  p.g.run('pushGoalToggle("gem-water:0")');
  assert.equal(aim(), 118); assert.equal(p.g.values.get('cc-pushGoal'), '["gem-water:0"]');
  // The drop lands there
  p.g.run('setPushAuto(true)'); p.g.fire();
  for (let i = 0; i < 400 && !p.board.events.length; i++) p.frame();
  p.frame();
  assert.ok(Math.abs(p.drops.at(-1).x - 118) <= 3, `lands ${p.drops.at(-1).x}`);
  // Out of reach on the draws now (five rows stray left, then three right: 14 px left of where they start, so 249 at
  // most): the closest spot a medal can reach while that still pushes the prize away from the wall, else the middle
  p.g.run('pushRng.buf = [0.1, 0.5, 0.1, 0.5, 0.1, 0.5, 0.1, 0.5, 0.1, 0.5, 0.9, 0.5, 0.9, 0.5, 0.9, 0.5, 0.5]; pushLands = null');
  const want = () => p.g.run('pushWant(pushTable())');
  gem.x = 245; assert.equal(aim(), 263); assert.equal(want(), 249);
  gem.x = 250; assert.equal(want(), 136);
  gem.x = 200; assert.equal(want(), 200);
  // Within reach, but only 2 px short of the spot (seven rows left, one right: 221 at most), so no frame comes within a
  // frame's step of it: after a whole sweep the drop goes as close as it came, and auto drop does not stop on a miss
  p.frame(60);
  p.g.run('pushRng.buf = [0.1, 0.5, 0.1, 0.5, 0.1, 0.5, 0.1, 0.5, 0.1, 0.5, 0.1, 0.5, 0.1, 0.5, 0.9, 0.5, 0.5]; pushLands = null');
  gem.x = 223; assert.equal(want(), 223);
  const taps = p.board.events.length, from = p.live.t;
  p.g.fire(); // the next round, armed once the last one dropped
  for (let i = 0; i < 800 && p.board.events.length === taps; i++) p.frame();
  assert.equal(p.g.run('pushNote'), null);
  assert.ok(p.board.events.length > taps && p.board.events.at(-1).t - from > 3.2, `tap at ${p.board.events.at(-1).t - from}`);
});
test('coin pusher: the prizes to come are the game\'s fixed rolls, with the medals until each and Alakazite\'s count', () => {
  const p = pusherGame();
  const live = p.open(); p.frame(30);
  Object.assign(p.g.state.casino.push, { k: 7, mc: 3290 });
  p.g.ns.Game.shopStones = () => ['fire-stone', 'water-stone'];
  p.g.ns.Game.fixedRoll = skyRolls({ 7: [0.1, 0.95, 0.5, 0], 8: [0.7, 0, 0, 0.6], 9: [0.9, 0, 0, 0.4] });
  live.gauge = 40;
  const f = p.g.run('pushForecast()');
  assert.deepEqual(Array.from(f.next.slice(0, 4), (e) => [e.id === 'gem' ? `gem-${e.type}:${e.tier}` : e.id, e.n, e.at, e.top]), [
    ['gem-flying:2', 1, 60, true], ['water-stone', 2, 160, false], ['dragon-scale', 3, 260, true], ['gem-normal:0', 4, 360, false]]);
  assert.equal(f.next.length, 12);
  assert.deepEqual(Array.from(f.top, (e) => e.n), [1, 3]);
  // Each medal that brings no prize counts toward Alakazite: 10 more; none while one is on the table
  assert.deepEqual({ ...f.mega }, { id: 'alakazite', at: 10, shiny: false });
  live.coins.push({ x: 140, y: 90, k: 'it', item: 'mega', g: 'alakazite', r: 7.2 });
  assert.equal(p.g.run('pushForecast().mega'), null);
  // On the table: sure once past the fences, by the bin below
  const fates = p.g.run('pushForecast().items');
  assert.deepEqual(Array.from(fates, (o) => [o.id, o.fate]), [['gem', 'win'], ['alakazite', null]]);
  live.coins[1].x = 150;
  assert.equal(p.g.run('pushForecast().items[0].fate'), 'lose');
});
test('coin pusher: an unusable sky gem takes roll 4 among usable types of its tier, keeping the draw if none fit', () => {
  const p = pusherGame(), { g } = p, G = g.ns.Game;
  p.open();
  G.sandbox = (state, fn) => { const real = G.S; G.S = state; try { return fn(); } finally { G.S = real; } };
  g.ns.Underground.gemUsable = (key) => {
    if (['normal:0', 'fire:3', 'water:3', 'psychic:3'].includes(key)) return true;
    G.S.pension ||= { mons: [] };
    return key === 'bug:3' && G.S.mons.some((m) => m.base === 493 && m.type === 'bug');
  };
  // Fire stays, Bug becomes Water (second of Fire, Water, Psychic), and there is no replacement for rare Flying.
  G.fixedRoll = skyRolls({ 0: [0.1, 0.99, 0.07, 0, 0.95], 1: [0.1, 0.99, 0.62, 0.9, 0.4], 2: [0.1, 0.95, 0.5, 0, 0.7] });
  g.run('pushGoalToggle("gem-water:3")');
  const forecast = () => g.run('pushForecast()'), f = forecast();
  assert.deepEqual(Array.from(f.next.slice(0, 3), (x) => [x.type, x.tier]), [['fire', 3], ['water', 3], ['flying', 2]]);
  assert.equal(f.goals[0].g.n, 2);
  assert.equal(g.state.pension, undefined);
  // A gem already on the table is not drawn again, even when its type is no longer usable.
  assert.deepEqual([f.items[0].type, f.items[0].tier], ['fire', 1]);
  g.state.mons.push({ base: 493, type: 'bug' });
  const changed = forecast();
  assert.equal(changed.next[1].type, 'bug');
  assert.equal(changed.goals[0].g, null);
});
test('coin pusher: a goal is pushed first and its next one shown; once the game counts it won, auto drop stops', () => {
  const p = pusherGame({ stored: { 'cc-pushKeep': '100' } });
  const live = p.open(); p.frame(30);
  p.g.state.casino.push.k = 7;
  p.g.state.casino.sess = { push: { items: { 'dragon-scale': 2 } } };
  p.g.ns.Game.fixedRoll = skyRolls({ 9: [0.9, 0, 0, 0.4] });
  p.g.run('pushGoalToggle("dragon-scale")');
  let goal = p.g.run('pushForecast().goals[0]');
  assert.deepEqual([goal.key, goal.g.n, goal.g.at, !!goal.g.on], ['dragon-scale', 3, 300, false]);
  // Switched on with no prize open: no odds to work out, a round at once; the goal falls from the sky meanwhile
  p.g.run('setPushAuto(true)');
  assert.equal(p.g.run('!!pushOddsJob'), false); assert.equal(p.g.timers.size, 1);
  live.air.push({ x: 150, y: 9, k: 'it', item: 'dragon-scale', r: 7.2 }, { x: 60, y: 10, k: 'it', item: 'gem', g: 'dragon.3', r: 7.2 });
  assert.equal(p.g.run('pushSteer(pushTable()).o.item'), 'dragon-scale');
  goal = p.g.run('pushForecast().goals[0]');
  assert.equal(goal.g.on, true);
  p.g.fire();
  for (let i = 0; i < 400 && !p.board.events.length; i++) p.frame();
  assert.equal(p.board.events.length, 2); assert.equal(p.g.timers.size, 0);
  p.g.state.casino.sess.push.items['dragon-scale'] = 3;
  p.frame(200); // the goal was won inside the round, before a second tap
  assert.equal(p.board.events.length, 2);
  assert.equal(p.g.run('pushAuto'), false); assert.equal(p.g.run('pushGoals.length'), 0); assert.equal(p.g.timers.size, 0);
  assert.equal(p.g.values.get('cc-pushAuto'), 'false'); assert.equal(p.g.values.get('cc-pushGoal'), 'null');
  assert.deepEqual({ ...p.g.run('pushNote') }, { why: 'goal', auto: true, key: 'dragon-scale' });
});
test('coin pusher: several goals are pushed in turn, the foremost of each; each is crossed off once won, auto drop stopping after the last', () => {
  // A single goal as saved before several could be set
  const p = pusherGame({ stored: { 'cc-pushKeep': '100', 'cc-pushGoal': '"dragon-scale"' } });
  assert.deepEqual([...p.g.run('pushGoals')], ['dragon-scale']);
  const live = p.open(); p.frame(30);
  p.g.state.casino.n = { items: {} }; p.g.state.casino.sess = { push: { items: { 'dragon-scale': 2 } } };
  p.g.run('pushGoalToggle("gem-water:0")');
  assert.equal(p.g.values.get('cc-pushGoal'), '["dragon-scale","gem-water:0"]');
  live.air.push({ x: 150, y: 9, k: 'it', item: 'dragon-scale', r: 7.2 }, { x: 100, y: 12, k: 'it', item: 'gem', g: 'water.0', r: 7.2 },
    { x: 200, y: 8, k: 'it', item: 'gem', g: 'water.0', r: 7.2 }, { x: 230, y: 30, k: 'it', item: 'gem', g: 'dragon.3', r: 7.2 });
  const steer = () => Array.from(p.g.run('pushSteer(pushTable()).all'), (o) => o.x);
  assert.deepEqual(steer(), [100, 150]);
  assert.equal(p.g.run('pushSteer(pushTable()).o.x'), 100);
  p.g.run('pushTurn++'); assert.equal(p.g.run('pushSteer(pushTable()).o.x'), 150);
  p.g.run('setPushAuto(true)');
  // One won: crossed off, the drops go on for the other
  p.g.state.casino.n.items['gem-water:0'] = 1;
  assert.equal(p.g.run('pushGoalCheck()'), false);
  assert.deepEqual([...p.g.run('pushGoals')], ['dragon-scale']); assert.equal(p.g.values.get('cc-pushGoal'), '["dragon-scale"]');
  assert.equal(p.g.run('pushAuto'), true); assert.equal(p.g.timers.size, 1); assert.equal(p.g.run('pushNote.why'), 'goalOne');
  assert.deepEqual(steer(), [150]);
  // The last won: auto drop stops
  p.g.state.casino.sess.push.items['dragon-scale'] = 3;
  assert.equal(p.g.run('pushGoalCheck()'), true);
  assert.equal(p.g.run('pushAuto'), false); assert.equal(p.g.timers.size, 0); assert.equal(p.g.values.get('cc-pushGoal'), 'null');
  assert.deepEqual({ ...p.g.run('pushNote') }, { why: 'goal', auto: true, key: 'dragon-scale' });
  // With no goal, the jackpots in turn
  assert.deepEqual(steer(), [230, 150]);
});
test("coin pusher: a stone pachinko pays leaves a goal of it standing; the pusher's own count, once reset, is taken again", () => {
  const p = pusherGame(); p.open();
  p.g.state.casino.n = { items: { 'fire-stone': 1 } };
  p.g.state.casino.sess = { push: { items: { 'fire-stone': 1 } } };
  p.g.run('pushGoalToggle("fire-stone")');
  // Pachinko's middle hole: the all-time count and pachinko's own rise
  p.g.state.casino.n.items['fire-stone'] = 2; p.g.state.casino.sess.pachi = { items: { 'fire-stone': 1 } };
  assert.equal(p.g.run('pushGoalCheck()'), false); assert.deepEqual([...p.g.run('pushGoals')], ['fire-stone']);
  // The pusher's count reset, then one won there
  delete p.g.state.casino.sess.push;
  assert.equal(p.g.run('pushGoalCheck()'), false);
  p.g.state.casino.sess.push = { items: { 'fire-stone': 1 } };
  assert.equal(p.g.run('pushGoalCheck()'), true); assert.equal(p.g.run('pushGoals.length'), 0);
});
// Exercise the page/model boundary. A small table pays 10 for each shower coin and settles the prizes followed on the
// second one, so the oracle doesn't rely on timing a dense pile.
function pusherOddsGame(outcome = 'win', other = null) {
  const p = pusherGame(), tb = p.open(), trace = [];
  Object.assign(tb.P, { PMIN: 12, PMAX: 54, IR: 7.2, WALL: { s: 10 } });
  tb.need = 4;
  // After a namesake already past the fences: the prize followed, and maybe a second one further back
  const target = { x: 63, y: 190, z: 2, r: 7.2, k: 'it', item: 'gem', g: 'fire.1', settle: outcome };
  const second = other ? { ...target, x: 209, y: 180, settle: other } : null;
  tb.coins.push(target, ...(second ? [second] : []));
  p.g.ns.Game.fixedRoll = skyRolls({ 0: [0.9, 0, 0, 0.4] });
  const path = p.CP.path, step = p.CP.step;
  p.CP.path = function (t, x) {
    const drop = path.call(this, t, x);
    drop.rain = null; // One shower on the first gauge wrap: never two overlapping showers in this oracle.
    if (t.gauge === t.need) { t.gauge = 0; drop.sky = { kind: 'gem' }; drop.wall = true; drop.rain = { n: 2 }; }
    if (t.out && t !== tb) trace.push(['launch', t.t, x, drop.x]);
    return drop;
  };
  const land = p.CP.land, sky = p.CP.sky, rain = p.CP.rain;
  p.CP.land = (t, d) => { trace.push(['land', t.t, d.x]); land(t, d); };
  p.CP.sky = (t, s) => { trace.push(['sky', t.t, s.x, s.item]); sky(t, s); };
  p.CP.rain = (t, d) => { rain(t, d); const o = t.coins.at(-1); trace.push(['rain', t.t, d.x, d.y, o.x, o.y]); };
  p.CP.step = function (t) {
    step.call(this, t);
    for (let i = t.coins.length - 1; i >= 0; i--) if (t.coins[i]?.shower) {
      t.coins.splice(i, 1); t.out.push({ k: 'c', jetons: 10 }); t.refunds = (t.refunds || 0) + 1;
      if (t.refunds !== 2) continue;
      for (const o of t.coins.filter((c) => c.settle === 'win')) o.y = 205;
      for (const o of t.coins.filter((c) => c.settle === 'hole')) { o.x = -1; t.coins.splice(t.coins.indexOf(o), 1); t.out.push({ k: 'it', kind: 'hole', jetons: 0 }); }
    }
  };
  p.frame(30); p.tap(); p.frame(120); // Mid-stream, after a verified live landing and a clear sky window.
  p.g.run('let oddsClock = 0; globalThis.performance = { now: () => oddsClock += .25 }');
  const start = () => p.g.run('pushOddsStart(window.CoinPusher.rng(77123))');
  function finish() {
    for (let i = 0; i < 4096 && p.g.timers.size; i++) p.g.fire();
    assert.equal(p.g.timers.size, 0, 'the simulation finished');
    return p.g.run('(({ done, runs, capped, unresolved, spent, back, error, track }) => ({ done, runs, capped, unresolved, spent, back, error, wins: track.map((t) => t.wins) }))(pushOdds)');
  }
  return { ...p, tb, target, second, trace, start, finish };
}
test('coin pusher odds: seeded rounds reproduce the same launches, skies, rain and refunds on copies only', () => {
  const p = pusherOddsGame(), { tb, target } = p;
  assert.deepEqual(Array.from(p.g.run('pushOddsOpen(pushTable())'), (x) => x.o), [target]);
  assert.equal(p.g.run('pushSteer(pushTable()).o'), target);
  assert.equal(p.g.run('pushSteer(pushTable()).all.length'), 1);
  const before = JSON.stringify(tb);
  for (const [n, runs, frameCap] of [[99, 6, 10000], [150, 4, 8500], [300, 3, 7000]]) {
    assert.deepEqual({ ...p.g.run(`pushOddsRuns({coins: Array(${n}), air: []}, 10)`) }, { runs, frameCap, cap: 160 });
  }
  p.g.run(`const helpBtn = () => '';\n${pushPanelSource}`);
  let first = null;
  for (let i = 0; i < 2; i++) {
    p.trace.length = 0;
    assert.equal(p.start(), true);
    assert.equal(p.g.run('pushOdds.done < pushOdds.runs'), true, 'work spans slices');
    assert.match(p.g.run('pushHTML()'), /data-push-odds disabled>计算中…</);
    const result = { ...p.finish() };
    assert.equal(result.error, false); assert.equal(result.done, 6); assert.equal(result.runs, 6);
    assert.deepEqual([...result.wins], [6]); assert.equal(result.capped + result.unresolved, 0);
    assert.equal(result.back, 6 * 20);
    assert.equal(result.spent, p.trace.filter(([k]) => k === 'launch').length * 10);
    assert.ok(result.spent >= 6 * 3 * 10);
    const html = p.g.run('pushHTML()');
    assert.match(html, /<b>火宝石（少见）<\/b><small><span class="cc-pill cc-gold">正在推它<\/span> · 推进去约 100%<\/small>/);
    const [, , x0, landing] = p.trace.find(([k]) => k === 'launch');
    assert.equal(landing, p.g.run(`pushLandAt(pushTable().P, ${x0})`), 'trial starts at the next followed draw');
    const skies = p.trace.filter(([k]) => k === 'sky');
    assert.equal(skies.length, 6); assert.ok(skies.every(([, , x, id]) => x === 272 * 0.3 && id === 'dragon-scale'));
    assert.equal(p.trace.filter(([k]) => k === 'rain').length, 12);
    const copies = new Set(p.calls.filter(([k]) => k === 'sky').map(([, t]) => t));
    for (const t of copies) { assert.ok(t.wallUntil > t.t); assert.equal(t.need, 100); assert.equal(t.out.length, 0); }
    assert.ok(p.calls.every(([, t]) => t !== tb)); assert.equal(p.foreign, 0);
    assert.deepEqual(JSON.stringify(tb), before); assert.equal(p.g.run('pushOddsStale()'), false);
    if (!first) first = { result, trace: [...p.trace] };
    else assert.deepEqual({ result, trace: p.trace }, first);
  }
  // Stale estimates aren't silently relabelled with new medals per round, the game's ×N, a drop count or a prize settled
  p.g.run('cyclePushQty()'); assert.equal(p.g.run('pushOddsStale()'), true);
  assert.match(p.g.run('pushHTML()'), /台面已变，结果仅供参考/);
  p.g.run('pushRound = 10'); assert.equal(p.g.run('pushOddsStale()'), false);
  p.qty.textContent = '×1'; assert.equal(p.g.run('pushOddsStale()'), true);
  p.qty.textContent = '×10'; p.g.state.casino.n = { push: { coins: 10 } }; assert.equal(p.g.run('pushOddsStale()'), true);
  p.g.state.casino.n.push.coins = 0; target.y = 205; assert.equal(p.g.run('pushOddsStale()'), true);
});
test('coin pusher odds: counts a non-sky medal toward Alakazite, with separate land and sky delays', () => {
  const p = pusherOddsGame(); p.g.state.casino.push.mc = 3299;
  assert.equal(p.start(), true); const result = p.finish(); assert.deepEqual([...result.wins], [6]);
  const mega = p.trace.filter(([k, , , id]) => k === 'sky' && id === 'mega');
  assert.equal(mega.length, 6); assert.ok(mega.every(([, , x]) => x === 136));
  const launched = p.trace.find(([k]) => k === 'launch')[1], landed = p.trace.find(([k]) => k === 'land')[1];
  assert.ok(landed - launched >= 0.76 && landed - launched <= 0.76 + PUSH_DEF.DT);
  assert.ok(mega[0][1] - landed >= 0.8 - 1e-9 && mega[0][1] - landed <= 0.8 + PUSH_DEF.DT + 1e-9);
});
test('coin pusher odds: distinguish removal, unresolved horizon, stale draws and cancellation during flight', () => {
  const p = pusherOddsGame('hole');
  assert.equal(p.start(), true);
  const lost = p.finish(); assert.deepEqual([...lost.wins], [0]); assert.equal(lost.done, lost.runs); assert.equal(lost.unresolved, 0);
  const stuck = pusherOddsGame('unsettled'); stuck.g.run('pushRound = 1');
  assert.equal(stuck.start(), true); assert.equal(stuck.g.run('pushOdds.cap'), 64); assert.equal(stuck.g.run('pushOdds.frameCap'), 12000);
  const limit = stuck.finish(); assert.equal(limit.runs, 4); assert.equal(limit.capped, 4); assert.equal(limit.unresolved, 4);
  assert.deepEqual([...limit.wins], [0]); assert.ok(limit.spent > 0 && limit.spent <= 4 * 64 * 10);
  p.g.run('pushDraw(pushRng, 0); pushRng.buf[0] = -1');
  assert.equal(p.start(), true); assert.equal(p.g.run('pushOdds.error'), true); assert.equal(p.g.run('pushOdds.done'), 0);
  const q = pusherOddsGame(); q.tap(); q.frame();
  assert.equal(q.start(), true); assert.equal(q.g.run('pushOdds.waiting'), true);
  q.screen.dataset.tab = 'shop'; q.frame(); if (q.g.timers.size) q.g.fire();
  assert.equal(q.g.run('pushOdds'), null); assert.ok(q.calls.every(([, t]) => t !== q.tb));
  const changed = pusherOddsGame(); changed.start(); changed.g.run('pushGoalToggle("dragon-scale")');
  assert.equal(changed.g.run('pushOdds'), null); assert.equal(changed.g.timers.size, 0);
});
test('coin pusher odds: the follower running a frame before the game\'s, no launch since, still takes the snapshot', () => {
  const p = pusherOddsGame();
  p.tb.t += PUSH_DEF.DT; // the game's frame after the follower's
  assert.equal(p.start(), true); assert.equal(p.g.run('pushOdds.waiting'), false);
  const result = p.finish(); assert.equal(result.error, false); assert.deepEqual([...result.wins], [result.runs]);
});
test('coin pusher odds: each prize on the table not settled yet gets its own chance, pushed in turn or, with a goal, only the goal', () => {
  const p = pusherOddsGame('win', 'hole');
  assert.deepEqual(Array.from(p.g.run('pushOddsOpen(pushTable())'), (x) => x.o), [p.target, p.second]);
  p.g.run(`const helpBtn = () => '';\n${pushPanelSource}`);
  const lands = () => p.trace.filter(([k]) => k === 'launch').map(([, , , x]) => x);
  assert.equal(p.start(), true);
  let result = p.finish();
  assert.deepEqual([...result.wins], [6, 0]); assert.equal(result.unresolved, 0);
  // In turn: behind the one in front (63), then the one further back (209)
  assert.ok(lands().some((x) => Math.abs(x - 63) < 20) && lands().some((x) => Math.abs(x - 209) < 20), lands().join(' '));
  // The one pushed in every run and never got in is left alone now
  const html = p.g.run('pushHTML()');
  assert.match(html, /正在推它<\/span> · 推进去约 100%/); assert.match(html, /<span class="cc-pill">还没定<\/span> · 推进去约 0%，不推它了/);
  assert.deepEqual(Array.from(p.g.run('pushSteer(pushTable()).all')), [p.target]);
  // Both are Uncommon Fire Gems: as the goal, only the foremost is pushed, in the copies too
  p.g.run('pushGoalToggle("gem-fire:1")');
  p.trace.length = 0;
  assert.equal(p.start(), true);
  result = p.finish();
  assert.deepEqual([...result.wins], [6, 0]);
  assert.ok(lands().length && lands().every((x) => Math.abs(x - 63) < 20), lands().join(' '));
});
test('coin pusher odds: Auto drop leaves alone a prize every run pushed and none got in, till it moves; changed goals keep the odds', () => {
  // Alone on the table and lost in every run: the medals go to the middle
  const one = pusherOddsGame('hole');
  one.g.run(`const helpBtn = () => '';\n${pushPanelSource}`);
  assert.equal(one.start(), true); one.finish();
  assert.deepEqual([...one.g.run('pushOdds.track.map((t) => t.pushed)')], [6]);
  assert.equal(one.g.run('pushSteer(pushTable()).o'), null); assert.equal(one.g.run('pushSteer(pushTable()).x'), 136);
  let html = one.g.run('pushHTML()');
  assert.match(html, /<span class="cc-pill">还没定<\/span> · 推进去约 0%，不推它了/);
  // Moved 20 px by the pile: pushed again
  one.target.x += 20;
  assert.equal(one.g.run('pushSteer(pushTable()).o'), one.target);
  // As the goal, only the foremost of two was pushed in the runs: the other, never pushed, is not left alone
  const two = pusherOddsGame('hole', 'hole');
  two.g.run(`const helpBtn = () => '';\n${pushPanelSource}`);
  two.g.run('pushGoalToggle("gem-fire:1")');
  assert.equal(two.start(), true); two.finish();
  assert.deepEqual([...two.g.run('pushOdds.track.map((t) => t.pushed)')], [6, 0]);
  assert.equal(two.g.run('pushSteer(pushTable()).o'), two.second);
  html = two.g.run('pushHTML()');
  assert.match(html, /推进去约 0%，不推它了/); assert.match(html, /不推它时约 0%/);
  // The goal unset keeps the odds, out of date, and what they found
  two.g.run('pushGoalToggle("gem-fire:1")');
  assert.equal(two.g.run('pushOdds.done'), 6); assert.equal(two.g.run('pushOddsStale()'), true);
  assert.deepEqual(Array.from(two.g.run('pushSteer(pushTable()).all')), [two.second]);
  assert.match(two.g.run('pushHTML()'), /台面已变，结果仅供参考/);
});
test('coin pusher odds: switched on with a prize open, Auto drop works the odds out before its first medal, then leaves alone the prize they found hopeless; odds up to date are kept', () => {
  const p = pusherOddsGame('hole');
  p.g.run(`const helpBtn = () => '';\n${pushPanelSource}`);
  const taps = p.board.events.length;
  p.g.run('setPushAuto(true)');
  assert.equal(p.g.run('!!pushOddsJob'), true);
  assert.match(p.g.run('pushHTML()'), /先算完概率再投币/);
  for (let i = 0; i < 4096 && p.g.run('!!pushOddsJob'); i++) {
    assert.ok([...p.g.timers.values()].every((x) => x.ms === 0), 'no round while the odds are worked out');
    p.g.fire();
  }
  assert.equal(p.g.run('pushOdds.done === pushOdds.runs && !pushOdds.error'), true);
  assert.equal(p.board.events.length, taps);
  assert.doesNotMatch(p.g.run('pushHTML()'), /先算完概率再投币/);
  // Switched off and on again with those odds up to date: a round at once, the odds not worked out again
  p.g.run('setPushAuto(false); setPushAuto(true)');
  assert.equal(p.g.run('!!pushOddsJob'), false);
  const round = [...p.g.timers.values()];
  assert.equal(round.length, 1); assert.ok(round[0].ms >= 1500 && round[0].ms <= 4000);
  // Its medal goes to the middle: the prize every run pushed in vain is left alone
  p.g.fire();
  for (let i = 0; i < 400 && p.board.events.length === taps; i++) p.frame();
  assert.equal(p.board.events.length, taps + 2);
  p.frame(); assert.ok(Math.abs(p.drops.at(-1).x - 136) <= 3, `lands ${p.drops.at(-1).x}`);
});

// The pusher's panel as the panel draws it (help buttons stubbed, switches as the panel draws them)
const lineOf = (s) => source.slice(source.indexOf(s), source.indexOf('\n', source.indexOf(s)));
const pushPanelSource = `${lineOf('  const esc = ')}\n${lineOf('  const itemSrc = ')}\n${lineOf('  const tog = ')}\n`
  + source.slice(source.indexOf('  const num = (n) => Math.round(n)'), source.indexOf('\n  };\n', source.indexOf('  const big = (n) => {')) + 5)
  + source.slice(source.indexOf('  // The coin pusher: whether the landing is exact'), source.indexOf('  function casinoHTML('));
test('coin pusher: the panel shows whether the landing is exact, the prizes on the table and to come, each goal once, and what it paid back', () => {
  const p = pusherGame();
  p.g.run(`const helpBtn = () => '';\n${pushPanelSource}`);
  p.g.state.casino = { n: { push: { coins: 1200, paid: 12000, won: 4100 } } };
  p.open(); p.frame(30);
  let html = p.g.run('pushHTML()');
  assert.doesNotMatch(html, /下一枚/);
  assert.match(html, /落点<\/span><b>校准中<\/b>/);
  // One switch drops and pushes the prizes; the medals per round cycle as on the game's ×N button, which stays put
  assert.match(html, /data-act="pushauto"[^>]*><span>自动投币<\/span>/);
  assert.match(html, /每轮投币<\/span><span><button type="button" class="cc-radd cc-pqty" data-push-qty[^>]*>×10<\/button>/);
  assert.doesNotMatch(html, /按建议投|推奖品|data-push-once/);
  const qtys = [];
  for (let i = 0; i < 5; i++) { p.g.run('cyclePushQty()'); qtys.push(p.g.run('pushQty()')); }
  assert.deepEqual(qtys, [50, 100, 1, 5, 10]); assert.equal(p.g.values.get('cc-pushQty'), '10'); assert.equal(p.g.run('pushGameQty()'), 10);
  p.g.run('cyclePushQty()'); assert.match(p.g.run('pushHTML()'), /data-push-qty[^>]*>×50</); p.g.run('pushRound = 10');
  assert.doesNotMatch(html, /role="meter"/);
  assert.match(html, /累计<\/span><b>投 1,200 枚 · 返还 4,100 代币（34%）/);
  assert.doesNotMatch(html.replace(/ title="[^"]*"/g, ''), /本次|刷新页面|台面上的奖品/);
  p.g.state.casino.n.push = { coins: 1210, paid: 12100, won: 4140 };
  p.tap(); p.frame(60); p.tap(); p.frame(60);
  html = p.g.run('pushHTML()');
  assert.match(html, /落点<\/span><b>精确<\/b><\/div>/); assert.doesNotMatch(html, /role="meter"|枚里/);
  assert.match(html, /本次<\/span><b>投 10 枚 · 返还 40 代币（40%）/);
  // With the game's rolls: frontmost first, the prize past the fences above a paying bin sure, the one riding the
  // plate pushed and, not settled yet, one to set as the goal; the next ones with the medals until each, a jackpot to
  // set as the goal
  p.g.ns.Game.fixedRoll = skyRolls({ 0: [0.9, 0, 0, 0.4] });
  p.live.air.push({ x: 100, y: 9, k: 'it', item: 'gem', g: 'water.3', r: 7.2 });
  html = p.g.run('pushHTML()');
  assert.doesNotMatch(html, /下一枚/);
  assert.match(html, /<b>火宝石（少见）<\/b><small><span class="cc-pill cc-good">肯定能拿到<\/span><\/small><\/span><\/div>.*<b>水宝石（传说）<\/b><small><span class="cc-pill cc-gold">正在推它<\/span><\/small><\/span><button type="button" class="cc-radd" data-push-goal="gem-water:3">设为目标/s);
  assert.match(html, /下一件还要投 98 枚/);
  assert.match(html, /<b>dragon-scale<\/b><small>第 1 件 · 还要投 98 枚<\/small><\/span><button type="button" class="cc-radd" data-push-goal="dragon-scale">设为目标/);
  assert.match(html, /<b>alakazite<\/b><small>还要投 [\d,]+ 枚<\/small>/);
  // A goal on the table, being pushed; the odds for the prizes not settled yet
  p.g.run('pushGoalToggle("gem-water:3")');
  html = p.g.run('pushHTML()');
  assert.match(html, /<div class="cc-psub" title="拿到后停止自动投币">目标<\/div>.*<b>水宝石（传说）<\/b><small>正在推它<\/small><\/span><button type="button" class="cc-radd cc-in" data-push-goal="gem-water:3">取消目标<\/button><\/div>/s);
  assert.equal(html.split('<b>水宝石（传说）</b>').length, 2, 'the goal is not shown again on the table');
  assert.match(html, /台面上的奖品<\/span><button type="button" class="cc-radd cc-podds" data-push-odds>算概率</);
  // A second goal, to come: pushed in turn, auto drop stopping once both are won
  p.g.run('pushGoalToggle("dragon-scale")');
  html = p.g.run('pushHTML()');
  assert.match(html, /title="轮流推，全部拿到后停止自动投币">目标<\/div>.*<b>dragon-scale<\/b><small>第 1 件 · 还要投 98 枚<\/small><\/span><button type="button" class="cc-radd cc-in" data-push-goal="dragon-scale">取消目标<\/button>/s);
  assert.equal(html.split('<b>dragon-scale</b>').length, 2, 'the goal is not shown again among the jackpots');
  p.g.run('pushGoalToggle("gem-water:3")');
  assert.deepEqual([...p.g.run('pushGoals')], ['dragon-scale']);
  // No prize on the table left to settle: nothing to work out
  p.live.air.pop();
  assert.doesNotMatch(p.g.run('pushHTML()'), /data-push-odds/);
  p.g.run('pushRng.ok = false');
  assert.match(p.g.run('pushHTML()'), /落点<\/span><b>不精确<\/b>.*刷新页面再打开推币机，落点才精确/s);
  p.g.run('pushRng.recover = {}');
  assert.match(p.g.run('pushHTML()'), /落点<\/span><b>重新校准中<\/b>/);
  assert.doesNotMatch(p.g.run('pushHTML()'), /刷新页面再打开推币机/);
  p.screen.dataset.tab = 'slots';
  assert.match(p.g.run('pushHTML()'), /在游戏城打开推币机/);
});

// ---------- Eggs ----------
// The game's fixedRoll(key, n, slot): its cyrb53-style hash of `${since}:${id}|${key}|${n}|${slot}`, in [0, 1)
function eggHash01(str) {
  const SEED = [24348, 41597, 15337, 49222];
  let a = 1779033703 ^ ((SEED[0] << 16) | SEED[1]), b = 3144134277 ^ ((SEED[2] << 16) | SEED[3]);
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)) / 9007199254740992;
}
// The game's v0.6.0 daycare data the forecast reads: PENSION config, pre-evolutions (family links included), rarity
// flags, form eggs and region ranges, trimmed to the species these tests use
const EGG_PENSION = {
  LAYS: { 490: 489, 489: 489 }, NO_EGG: [137, 442, 479, 47901, 47902, 47903, 47904, 47905, 556, 707],
  QUEST_EGG: [442, 479, 47901, 47902, 47903, 47904, 47905], SPIKY_PICHU: { egg: 172, form: 17201, parents: [25, 26], rate: 0.01 }, NO_EGG_FORMS: [17201],
  SHINY_RATE: 1 / 512, SHINY_PARENT_RATE: 1 / 16, SHINY_PARENT_RATE_OLD: 0.1, SHINY_BERRY_MULT: 2,
};
const EGG_PREVO = { 5: { from: 4 }, 6: { from: 5 }, 25: { from: 172 }, 26: { from: 25 }, 233: { from: 137, family: true }, 474: { from: 233, family: true },
  413: { from: 412 }, 41301: { from: 41201 }, 41302: { from: 41202 }, 586: { from: 585 }, 58601: { from: 58501 }, 58602: { from: 58502 }, 58603: { from: 58503 },
  654: { from: 653 }, 655: { from: 654 }, 670: { from: 669 }, 671: { from: 670 }, 67001: { from: 66901 }, 67101: { from: 67001 } };
const EGG_DEX = { 150: { legendary: true }, 489: { mythical: true }, 490: { mythical: true }, 716: { legendary: true }, 721: { mythical: true },
  6: {}, 70061: { mega: true }, 25: {}, 26: {}, 172: {}, 17201: {} };
const EGG_FORMS = [[41201, 41201], [41202, 41202], [41301, 41201], [41302, 41202], ...[1, 2, 3, 4, 5].map((i) => [47900 + i, 47900 + i]),
  ...[1, 2, 3].flatMap((i) => [[58500 + i, 58500 + i], [58600 + i, 58500 + i]]), ...[1, 2, 3, 4].flatMap((i) => [669, 670, 671].map((b) => [b * 100 + i, 66900 + i])),
  [17201, null]].map(([id, egg]) => ({ id, base: Math.floor(id / 100), ...(egg ? { egg } : {}) }));
const EGG_REGIONS = [['kanto', 1, 151], ['johto', 152, 251], ['hoenn', 252, 386], ['sinnoh', 387, 493], ['unova', 494, 649], ['kalos', 650, 721]]
  .map(([key, a, b]) => ({ key, dex: [a, b] }));
function eggGame(mons, { linked = false, patch = () => {}, stored = {}, more } = {}) {
  const g = game({ stored: { ...stored, ...(linked ? { 'pokecatch-cloud-user': 'test' } : {}) }, more });
  Object.assign(g.ns.FORMS, { baseOf: (id) => (id >= 10000 ? Math.floor(id / 100) : id), LIST: EGG_FORMS });
  Object.assign(g.ns.Game, { PREVO: EGG_PREVO, DEX: EGG_DEX });
  g.ns.CONFIG.PENSION = EGG_PENSION;
  g.ns.STORY.REGIONS = EGG_REGIONS;
  Object.assign(g.state, { trainer: { since: 1, id: 2 }, pension: { mons: mons.map((mon) => ({ mon })), laid: 5, bx: 1 } });
  patch(g.state);
  g.rolls = [];
  g.ns.Game.fixedRoll = (key, n, slot = 0) => { g.rolls.push([key, n, slot]); return eggHash01(`${g.state.trainer?.since}:${g.state.trainer?.id}|${key}|${n}|${slot}`); };
  // The game's own check of who lays, as far as these tests need it: not its breeding Ditto (the first saved, by
  // identity), not noEgg, not a species it bars; and its sandbox, the save swapped while it is asked
  const G = g.ns.Game;
  G.canLay = (m) => m !== G.S.pension.mons.find((x) => x?.mon?.id === 132)?.mon && !m.noEgg && !EGG_PENSION.NO_EGG.includes(m.id);
  G.sandbox = (state, fn) => { const real = G.S; G.S = state; try { return fn(); } finally { G.S = real; } };
  return g;
}
const eggSaveText = (g) => JSON.stringify(g.state);
// The Eggs tab drawn as the panel draws it, the panel's sprites and help button stubbed
function eggTab(g) {
  panelLoad(g, {
    esc: escLine(), num: 'const num = (n) => String(n);', nameOf: 'const nameOf = (id) => String(id);',
    spr: "const spr = (id, w, h, shiny) => `<i data-sp=\"${id}\"${shiny ? ' data-shiny' : ''}></i>`;",
    spark: "const spark = () => '<i data-spark></i>';",
    helpBtn: 'const helpBtn = (k, text = \'\') => `<button data-help="${k}" data-text="${esc(text)}"></button>`;',
  }, source.slice(source.indexOf('  function eggHTML()'), source.indexOf('  // The page drawn anew goes into the panel')));
  return g;
}
test('eggs: rolls come from fixedRoll("egg", k, slot) on the live save', () => {
  const g = eggGame([{ id: 132 }, { id: 6 }]);
  g.run('var eggSt = eggRead()');
  assert.equal(g.run('eggSt.roll(9, 1)'), eggHash01('1:2|egg|9|1'));
  assert.equal(g.run('eggSt.roll(9)'), eggHash01('1:2|egg|9|0'));
  assert.deepEqual(g.rolls, [['egg', 9, 1], ['egg', 9, 0]]);
  g.state.pension.laid = 7;
  assert.equal(g.run('eggRead().next'), 7);
});
test('eggs: only the first saved Ditto is the breeder; a second Ditto can lay Ditto eggs', () => {
  const g = eggGame([{ id: 132, uid: 'first' }, { id: 132, uid: 'second', shiny: true }]);
  assert.deepEqual(Array.from(g.run('eggRead().parents'), (m) => m.uid), ['second']);
  assert.equal(g.run('eggSpeciesOf(eggRead(), eggParentAt(eggRead(), 5).id)'), 132);
  g.run('var eggSt = eggRead(); eggSt.roll = (k, slot) => slot ? 0 : .1');
  assert.equal(g.run('eggWillBeShiny(eggSt, 5)'), true);    // shiny parent 1/16, berry x2 on the next egg
  assert.equal(g.run('eggWillBeShiny(eggSt, 6)'), false);
});
test('eggs: saved order changes which Ditto contributes the shiny parent rate', () => {
  const g = eggGame([{ id: 132, uid: 'shiny', shiny: true }, { id: 132, uid: 'plain' }, { id: 6, uid: 'charizard' }]);
  assert.deepEqual(Array.from(g.run('eggRead().parents'), (m) => m.uid), ['plain', 'charizard']);
  g.run('var eggSt = eggRead(); eggSt.roll = (k, slot) => slot ? 0 : .01');
  assert.equal(g.run('eggWillBeShiny(eggSt, 5)'), false);
});
test('eggs: a lone Ditto, noEgg and prohibited species cannot become a parent', () => {
  const g = eggGame([{ id: 132, uid: 'first' }, { id: 132, uid: 'blocked', noEgg: true }, { id: 137, uid: 'porygon' }]);
  assert.deepEqual(Array.from(g.run('eggRead().parents')), []);
  const v = g.run('eggView()');
  assert.equal(v.noParent, true); assert.equal(v.nextEgg, null);
});
test('eggs: form eggs, LAYS and pre-evolutions follow the regions the trainer has opened', () => {
  const g = eggGame([{ id: 132 }]);
  g.run('var eggSt = eggRead()');
  assert.equal(g.run('eggSpeciesOf(eggSt, 41302)'), 41202);   // Wormadam form lays its Burmy form
  assert.equal(g.run('eggSpeciesOf(eggSt, 58602)'), 58502);
  assert.equal(g.run('eggSpeciesOf(eggSt, 490)'), 489);       // Manaphy lays Phione
  assert.equal(g.run('eggSpeciesOf(eggSt, 26)'), 25);         // Pichu (Johto) is not open yet
  g.state.travel = { to: ['johto'] };
  assert.equal(g.run('eggSpeciesOf(eggRead(), 26)'), 172);
  for (const id of [47901, 47902, 47903, 47904, 47905]) assert.equal(g.run(`eggSpeciesOf(eggSt, ${id})`), id);   // a Rotom appliance lays its own
});
test("eggs: who lays is the game's own check, asked on the daycare's Pokémon in its sandbox, so a Mega it lets lay is a parent and what it fills in stays out of the save", () => {
  const g = eggGame([{ id: 132, uid: 'ditto' }, { id: 70061, uid: 'mega' }, { id: 6, uid: 'charizard' }]);
  const G = g.ns.Game, asked = [];
  // As the game's Audino nurse check does, the check fills in Mega's record when the save has none
  G.canLay = (m) => { asked.push(m.uid); (G.S.mega ||= { g: {}, s: {} }).s ||= {}; return m !== G.S.pension.mons[0].mon; };
  assert.deepEqual(Array.from(g.run('eggRead().parents'), (m) => m.uid), ['mega', 'charizard']);
  assert.deepEqual(asked, ['ditto', 'mega', 'charizard']);
  assert.equal(g.state.mega, undefined, 'no Mega record made in the save');
  g.state.mega = { g: { audinite: [0, 1] } };
  g.run('eggView()');
  assert.deepEqual(g.state.mega, { g: { audinite: [0, 1] } }, "the save's own record left as it was");
});
test('eggs: Kalos forms and chains lay as the game does', () => {
  const g = eggGame([{ id: 132 }, { id: 67102 }, { id: 655 }]);
  g.run('var eggSt = eggRead()');
  assert.equal(g.run('eggSpeciesOf(eggSt, 67102)'), 66902);   // a Florges flower lays its Flabébé flower
  assert.equal(g.run('eggSpeciesOf(eggSt, 655)'), 655);       // Fennekin's line waits for Kalos to open
  g.state.travel = { to: ['kalos'] };
  assert.equal(g.run('eggSpeciesOf(eggRead(), 655)'), 653);
});
test('eggs: a Pichu egg from Pikachu or Raichu is the Spiky-eared Pichu when fixedRoll("egg", k, 2) < 1%', () => {
  const g = eggGame([{ id: 132 }, { id: 26 }], { patch: (s) => { s.travel = { to: ['johto'] }; } });
  g.run('var eggSt = eggRead(); eggSt.roll = (k, slot) => (slot === 2 && k === 9 ? 0.005 : 0.5)');
  assert.deepEqual([[26, 9], [26, 10], [25, 9], [26, null]].map(([id, k]) => g.run(`eggSpeciesOf(eggSt, ${id}, ${k})`)), [17201, 172, 17201, 172]);
  // Before Johto opens a Raichu lays Pikachu, which is never the Spiky-eared Pichu
  g.state.travel = { to: [] };
  g.run('eggSt = eggRead(); eggSt.roll = () => 0');
  assert.equal(g.run('eggSpeciesOf(eggSt, 26, 9)'), 25);
  // The live roll is the egg's third slot
  g.state.travel = { to: ['johto'] };
  g.rolls.length = 0;
  g.run('eggSpeciesOf(eggRead(), 26, 12)');
  assert.deepEqual(g.rolls, [['egg', 12, 2]]);
  // The next egg shows it when it falls on that egg
  g.ns.Game.fixedRoll = (key, n, slot = 0) => (slot === 2 && n === 6 ? 0.001 : 0.5);
  assert.deepEqual([5, 6, 7].map((laid) => { g.state.pension.laid = laid; return g.run('eggView()').nextEgg.species; }), [172, 17201, 172]);
});
test('eggs: berry charges double the rate only for the next bx eggs', () => {
  const g = eggGame([{ id: 132 }, { id: 6 }], { patch: (s) => { s.pension.bx = 2; } });
  g.run('var eggSt = eggRead(); eggSt.roll = (k, slot) => slot ? 0 : 1.5 / 512');
  assert.deepEqual([5, 6, 7].map((k) => g.run(`eggWillBeShiny(eggSt, ${k})`)), [true, true, false]);
  assert.equal(g.run('eggRateOf(2, 1)'), 1 / 8);
  assert.equal(g.run('eggRateOf(1, 0)'), 0.1);
  assert.equal(g.run('eggRateOf(0, 0)'), 1 / 512);
});
test("eggs: gift eggs waiting for room take the next numbers first, so the daycare's next egg and its Belue charge come after them", () => {
  const g = eggGame([{ id: 132 }, { id: 6 }], { patch: (s) => { s.pension.wait = [{ id: 172 }, { id: 175 }]; } });
  // Eggs 5 and 6 are the gift eggs; egg 7, the daycare's first, rolls between the base rate and twice it: shiny with
  // the one Belue charge, which it gets
  g.ns.Game.fixedRoll = (key, n, slot = 0) => (slot ? 0 : n === 7 ? 1.5 / 512 : 0.5);
  const v = g.run('eggView()');
  assert.deepEqual([v.next, v.gifts], [7, 2]);
  assert.deepEqual({ ...v.nextEgg }, { k: 7, parent: 6, parentShiny: false, species: 4, shiny: true });
  assert.match(eggTab(g).run('eggHTML()'), /赠送蛋 2 颗排在前面 · 靛莓果加成 1 颗/);
});
test('eggs: since v0.6.40 the supports lay nothing, a shiny Ditto lifts the shiny chances by what they add, and an egg can hold a twin, which takes the next number and Belue charge', () => {
  const g = eggGame([{ id: 6 }], { patch: (s) => { s.pension.mons.push({ mon: { id: 132, shiny: true }, sup: 1 }, { mon: { id: 113, rank: 1 }, sup: 1 }); s.pension.bx = 0; } }), G = g.ns.Game;
  const twoAsked = [], sups = () => G.S.pension.mons.filter((x) => x.sup);
  Object.assign(G, {
    penSupports: sups, pensionDitto: () => sups().find((x) => x.mon.id === 132)?.mon || null, supportKey: (id) => (id === 113 ? 'hatch' : null),
    support: (key) => (key === 'eggs' ? 2 : null), supportRank: (m) => m.rank, twinRate: (rank) => [10, 20][rank],
    // Egg 6 holds a twin; eggs 5, 7 and 9 roll between the base rate and twice it
    fixedRoll: (key, n, slot = 0) => { if (key === 'two') { twoAsked.push(n); return n === 6 ? 0.15 : 0.5; } return slot ? 0 : [2, 5, 7, 9].includes(n) ? 1.5 / 512 : 0.9; },
  });
  const seen = () => { const v = g.run('eggView()'); return [v.nextEgg, ...v.later].slice(0, 5).map((e) => [e.k, e.parent, e.shiny, e.twinOf ?? null]); };
  const before = eggSaveText(g);
  assert.deepEqual(seen(), [[5, 6, true, null], [6, 6, false, null], [7, 6, true, 6], [8, 6, false, null], [9, 6, true, null]]);
  assert.ok(!twoAsked.includes(7));   // a twin holds none
  assert.equal(g.run('eggView()').later.length, 16);
  assert.equal(eggSaveText(g), before);
  // A Ditto that is not shiny adds nothing; a Belue Berry then reaches the next egg alone, and the egg and its twin one each
  g.state.pension.mons[1].mon.shiny = false;
  assert.deepEqual(seen().map((x) => x[2]), [false, false, false, false, false]);
  g.state.pension.bx = 2;
  assert.deepEqual(seen().map((x) => x[2]), [true, false, false, false, false]);
  g.state.pension.bx = 3;
  assert.deepEqual(seen().map((x) => x[2]), [true, false, true, false, false]);
  // A lower rank's rate misses that twin, and a species there is one of never holds any
  g.state.pension.mons[2].mon.rank = 0;
  assert.deepEqual(seen().map((x) => x[3]), [null, null, null, null, null]);
  g.state.pension.mons[2].mon.rank = 1;
  g.ns.CONFIG.PENSION = { ...EGG_PENSION, ONE_ONLY: [4] };
  assert.deepEqual(seen().map((x) => x[3]), [null, null, null, null, null]);
  // In the incubator an egg keeps what its Ditto added (sd), and its twin rolls on its own number and charge
  const now = G.now();
  g.state.pension.eggs = [{ k: 1, id: 4, sd: 2, bx: 1, laidAt: now - 1000, hatchAt: now + 60000, two: { uid: 'b', k: 2 } }, { k: 2, id: 4, laidAt: now - 1000, hatchAt: now + 60000 }];
  assert.deepEqual(g.run('eggView()').incubator.map((e) => [e.k, e.id, e.shiny, e.twinOf ?? null]), [[1, 4, false, null], [2, 4, true, 1], [2, 4, false, null]]);
  assert.match(eggTab(g).run('eggHTML()'), /#2 · #1 的双胞胎 · /);
});
test("eggs: an egg's colour is what it takes to be shiny from its own roll; the sparkle follows the parents and Belue charges in place", () => {
  // Eggs 5 to 9: under the base rate, under twice it, under the shiny-parent rate, under twice that, above them all
  const rolls = { 5: 0.5 / 512, 6: 1.5 / 512, 7: 0.03, 8: 0.1, 9: 0.5 };
  const g = eggGame([{ id: 132 }, { id: 6 }]);
  g.ns.Game.fixedRoll = (key, n, slot = 0) => (slot ? 0 : rolls[n] ?? 0.5);
  const shiny = (bx, parentShiny) => {
    g.state.pension.bx = bx;
    g.state.pension.mons[1].mon.shiny = parentShiny;
    return Array.from(g.run('var eggSt = eggRead(); [5, 6, 7, 8, 9].map((k) => eggWillBeShiny(eggSt, k))'));
  };
  assert.deepEqual(Array.from(g.run('var eggSt = eggRead(); [5, 6, 7, 8, 9].map((k) => eggTier(eggSt, k))')), [0, 1, 2, 3, -1]);
  assert.deepEqual(Array.from(g.run('eggView()').tiers), [5, 6, 7, 8]);
  // One Belue charge reaches egg 5 only, two egg 6 too; a shiny parent brings egg 7, and four charges with it egg 8
  assert.deepEqual(shiny(1, false), [true, false, false, false, false]);
  assert.deepEqual(shiny(2, false), [true, true, false, false, false]);
  assert.deepEqual(shiny(2, true), [true, true, true, false, false]);
  assert.deepEqual(shiny(4, true), [true, true, true, true, false]);
  // The next egg of each tier starts at the next egg: with egg 5 laid, no Sure egg is left in reach
  g.state.pension.laid = 6;
  assert.deepEqual(Array.from(g.run('eggView()').tiers), [null, 6, 7, 8]);
});
test('eggs: a new parent changes future parent slots and rates, not eggs laid, and the save is untouched', () => {
  const g = eggGame([{ id: 132 }, { id: 6 }, { id: 25, shiny: true }], { linked: true });
  const before = eggSaveText(g);
  g.run('var eggSt = eggRead(); eggSt.roll = (k, slot) => slot ? .75 : .1');
  assert.deepEqual(Array.from(g.run('eggSt.parents'), (m) => m.id), [6, 25]);
  assert.equal(g.run('eggParentAt(eggSt, 5).id'), 25);
  assert.equal(g.run('eggWillBeShiny(eggSt, 5)'), true);
  assert.equal(g.run('eggWillBeShiny(eggSt, 6)'), false);
  assert.equal(g.run('eggFormulaShiny(eggSt, { k: 5 })'), false);
  assert.equal(g.run('eggResult(eggSt, { k: 5, sp: 2, bx: 1 })'), null);
  assert.equal(g.run('eggResult(eggSt, { k: 5, sp: 2, bx: 1, so: 0 })'), false);
  g.run('eggView()');
  assert.equal(eggSaveText(g), before);
});
test('eggs: server results override local predictions and linked unsettled eggs stay unknown', () => {
  const g = eggGame([{ id: 132 }, { id: 132, shiny: true }], { linked: true });
  g.run('var eggSt = eggRead(); eggSt.roll = () => 0');
  assert.equal(g.run('eggResult(eggSt, { k: 5 })'), null);
  assert.equal(g.run('eggResult(eggSt, { k: 5, so: 0 })'), false);
  assert.equal(g.run('eggResult(eggSt, { k: 5, so: 1 })'), true);
  assert.equal(g.run('eggResult(eggSt, { k: 5, shiny: true })'), true);
  // Unlinked, the formula settles a numbered egg; an unnumbered one rolls on a hash the game does not expose
  const u = eggGame([{ id: 132 }, { id: 6 }]);
  u.run('var eggSt = eggRead(); eggSt.roll = () => 0');
  assert.equal(u.run('eggResult(eggSt, { k: 5 })'), true);
  assert.equal(u.run('eggResult(eggSt, { uid: "old" })'), null);
});
test('eggs: one of a species never shiny by chance (PENSION.SHINY_LOCK since v0.6.34: Manaphy) is shiny only when that is fixed, whatever its roll or the server says', () => {
  for (const linked of [true, false]) {
    const g = eggGame([{ id: 132 }, { id: 6 }], { linked });
    g.ns.CONFIG.PENSION = { ...EGG_PENSION, SHINY_LOCK: [490] };
    g.run('var eggSt = eggRead(); eggSt.roll = () => 0');
    const result = (e) => g.run(`eggResult(eggSt, ${JSON.stringify({ k: 5, ...e })})`);
    assert.deepEqual([{ id: 490 }, { id: 490, so: 1 }, { id: 490, shiny: false, so: 1 }, { id: 490, shiny: true }, { id: 4, so: 1 }].map(result), [false, false, false, true, true]);
    assert.equal(result({ id: 4 }), linked ? null : true);
  }
});
test('eggs: malformed save entries are dropped before they reach the tab or its loops', () => {
  const g = eggGame([{ id: '6" onerror="x' }, { id: 6, uid: 'ok' }, null], { patch: (s) => {
    s.pension.eggs = [{ id: '1" onerror="x', k: 1 }, { id: 25, k: '<img src=x onerror=alert(1)>', hatchAt: 'x' }, null];
    s.pension.laid = 2 ** 60;
    s.pension.bx = 'lots';
    s.stats = { hatched: 4 };
    Object.assign(s, { travel: { to: 5 }, link: { to: '__proto__' }, mons: 'x', under: { slots: {} }, mktOut: 7 });
  } });
  g.run('var eggSt = eggRead()');
  assert.deepEqual(Array.from(g.run('eggSt.eggs'), (e) => e.id), [25]);
  assert.deepEqual(Array.from(g.run('eggSt.parents'), (m) => m.uid), ['ok']);
  assert.equal(g.run('eggSt.next'), 7);   // hatched plus every saved egg entry, as the game counts them
  assert.equal(g.run('eggSt.isOpen(25)'), true);
  const v = g.run('eggView()');
  assert.deepEqual(JSON.parse(JSON.stringify(v.incubator)), [{ k: null, id: 25, left: 0, ready: true, pct: 100, shiny: null }]);
  assert.equal(v.charges, 0); assert.equal(v.hatched, 4); assert.equal(v.next, 7);
});
test('eggs: no save gives null; the next egg of each tier stops at its search bound, and the list after the next at 16 eggs, even at a huge egg number', () => {
  const g = eggGame([{ id: 132 }, { id: 6 }]);
  g.ns.Game.fixedRoll = (key, n, slot = 0) => (slot ? 0 : 0.99);
  let v = g.run('eggView()');
  assert.deepEqual({ ...v.nextEgg }, { k: 5, parent: 6, parentShiny: false, species: 4, shiny: false }); assert.deepEqual(Array.from(v.tiers), [null, null, null, null]);
  g.state.pension.laid = Number.MAX_SAFE_INTEGER - 5;
  v = g.run('eggView()');
  assert.equal(v.next, Number.MAX_SAFE_INTEGER - 5); assert.deepEqual(Array.from(v.tiers), [null, null, null, null]);
  assert.equal(v.later.length, 16);
  g.ns.Game.S = null;
  assert.equal(g.run('eggView()'), null);
});
test('eggs: the view lists the incubator, the next egg and the next egg of each tier', () => {
  const now = Date.now();
  const g = eggGame([{ id: 132 }, { id: 6, shiny: true }], { patch: (s) => {
    s.pension.eggs = [{ id: 4, k: 3, laidAt: now - 1800e3, hatchAt: now + 1800e3 }, { id: 4, k: 4, so: 1, laidAt: now - 7200e3, hatchAt: now - 1 }];
  } });
  // A parent roll of 0 picks the only parent, Charizard; egg 8 is the first one under the shiny-parent rate
  g.ns.Game.fixedRoll = (key, n, slot = 0) => (slot ? 0 : n === 8 ? 0.01 : 0.5);
  const v = g.run('eggView()');
  assert.equal(v.server, false); assert.equal(v.charges, 1);
  const [a, b] = v.incubator;
  assert.equal(a.ready, false); assert.ok(Math.abs(a.pct - 50) <= 1); assert.equal(a.shiny, false);
  assert.equal(b.ready, true); assert.equal(b.shiny, true);
  assert.deepEqual({ ...v.nextEgg }, { k: 5, parent: 6, parentShiny: true, species: 4, shiny: false });
  assert.deepEqual(Array.from(v.tiers), [null, null, 8, null]);
});
test('eggs: a linked account before the solo game is shown who lays what, with no shiny forecast; the tab lists the 16 eggs after the next', () => {
  const now = Date.now();
  const g = eggGame([{ id: 132 }, { id: 6, shiny: true }], { linked: true, patch: (s) => {
    s.pension.eggs = [{ id: 4, k: 3, sp: 2, laidAt: now, hatchAt: now + 60e3 }, { id: 4, k: 4, sp: 2, so: 1, laidAt: now - 60e3, hatchAt: now - 1 }];
  } });
  g.ns.Game.fixedRoll = (key, n, slot = 0) => (slot ? 0 : 0.01);   // every egg shiny by the local formula
  const v = g.run('eggView()');
  assert.equal(v.server, true);
  assert.deepEqual(Array.from(v.incubator, (e) => e.shiny), [null, true], "one still to ask the server, one it answered");
  assert.deepEqual({ ...v.nextEgg }, { k: 5, parent: 6, parentShiny: true, species: 4, shiny: null });
  assert.equal(v.tiers.length, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(v.later)), Array.from({ length: 16 }, (_, i) => ({ k: 6 + i, parent: 6, species: 4 })));
  const html = eggTab(g).run('eggHTML()');
  assert.ok(html.includes(g.run('T().eggPending')) && html.includes(g.run('T().eggLater(16)')));
  assert.equal((html.match(/class="cc-cell cc-eggcell"/g) || []).length, 16);
  assert.match(html, /<span class="cc-cell cc-eggcell" title="#6 · 4 · 亲代 6"><i data-sp="4"><\/i><small>#6<\/small><\/span>/);
  assert.ok(!html.includes('cc-eggkey') && !html.includes('data-spark'), 'no tiers, no sparkle');
  assert.equal((html.match(/cc-shiny/g) || []).length, 1, 'only the egg the server settled shiny');
});
test('eggs: in the solo game (CONFIG.SOLO) a linked account gets the whole forecast, as the game rolls every egg itself, the 16 eggs after the next each in the colour of what it takes to be shiny', () => {
  const now = Date.now();
  const g = eggGame([{ id: 132 }, { id: 6, shiny: true }], { linked: true, patch: (s) => {
    s.pension.eggs = [{ id: 4, k: 3, laidAt: now - 1800e3, hatchAt: now + 1800e3 }, { id: 4, k: 4, so: 1, laidAt: now - 7200e3, hatchAt: now - 1 }];
  } });
  g.ns.CONFIG.SOLO = true;
  // As unlinked: a parent roll of 0 picks Charizard; egg 8 is the first one under the shiny-parent rate
  g.ns.Game.fixedRoll = (key, n, slot = 0) => (slot ? 0 : n === 8 ? 0.01 : 0.5);
  const v = g.run('eggView()');
  assert.equal(v.server, false);
  assert.deepEqual(Array.from(v.incubator, (e) => e.shiny), [false, true]);
  assert.deepEqual({ ...v.nextEgg }, { k: 5, parent: 6, parentShiny: true, species: 4, shiny: false });
  assert.deepEqual(Array.from(v.tiers), [null, null, 8, null]);
  // The 16 after the next: egg 8 takes a shiny parent, and Charizard, who lays it, is one
  assert.deepEqual(JSON.parse(JSON.stringify(v.later)), Array.from({ length: 16 }, (_, i) => ({ k: 6 + i, parent: 6, species: 4, tier: i === 2 ? 2 : -1, shiny: i === 2 })));
  const html = eggTab(g).run('eggHTML()');
  assert.ok(html.includes('cc-eggkey') && html.includes(g.run('T().eggLater(16)')) && !html.includes(g.run('T().eggPending')));
  assert.equal((html.match(/class="cc-cell cc-eggcell[ "]/g) || []).length, 16);
  assert.match(html, /<span class="cc-cell cc-eggcell cc-eggshiny" title="#8 · 4 · 亲代 6 · 亲代是异色才是异色"><i data-sp="4" data-shiny><\/i><i class="cc-eggmark cc-et2"><\/i><small>#8<\/small><\/span>/);
  assert.match(html, /<span class="cc-cell cc-eggcell" title="#9 · 4 · 亲代 6"><i data-sp="4"><\/i><small>#9<\/small><\/span>/);
});
// Battle Tower eggs on a fake solo game: Kanto's Bulbasaur and Ivysaur (1, 2), Charmander (4), Squirtle (7, held for a
// trade quest), Pikachu (25, evolved from Pichu), Ditto (132, barred from eggs), Mewtwo and Mew; Johto's Chikorita
// (152) and Pichu (172). A shiny's home is its region. Johto and Hoenn are completed, so the Tower is open; this week is
// 2026-12-07, paid out up to floor 80, and floors 80, 150 and 200 give an egg.
function twEggGame({ linked = true, solo = true, done = ['johto', 'hoenn'], shinies = [], tower = {}, rolls = {} } = {}) {
  const ids = [1, 2, 4, 7, 25, 132, 150, 151, 152, 172];
  const g = game({ stored: linked ? { 'pokecatch-cloud-user': 'test' } : {}, more: () => ({
    Tower: { weekKey: () => '2026-12-07' }, POKEDEX: ids.map((id) => ({ id, legendary: id === 150, mythical: id === 151 })),
  }) });
  Object.assign(g.ns.EVOLUTIONS, { 1: [{ to: 2 }], 172: [{ to: 25 }] });
  g.ns.STORY.REGIONS = [{ key: 'kanto', dex: [1, 151] }, { key: 'johto', dex: [152, 251] }, { key: 'hoenn', dex: [252, 386] }];
  Object.assign(g.ns.CONFIG, { SOLO: solo, PENSION: { NO_EGG: [132] }, ONLINE_TRADE: { QUEST: [7] }, TOWER: { STEPS: { from: '2026-11-09', EGGS: [80, 150, 200] } } });
  const home = (id) => (id <= 151 ? 'kanto' : 'johto');
  Object.assign(g.ns.Game, {
    DEX: Object.fromEntries(ids.map((id) => [id, {}])), regionDone: (key) => done.includes(key),
    nativeHome: home, famRoot: (id) => ({ 2: 1, 25: 172 })[id] ?? id, candyFamily: (id) => ({ 2: 1, 25: 172 })[id] ?? id,
    ownedMons: () => g.state.mons, tradingMons: () => [], shinyGot: (id) => !!g.state.dex[id]?.shiny || g.state.mons.some((m) => m.shiny && m.id === id),
    famPool: (h, shiny) => g.state.mons.filter((m) => !!m.shiny === shiny && home(m.id) === h),
    isDup: (m, h) => g.state.mons.some((o) => o.shiny && o.id === m.id && home(o.id) === h),
    fixedRoll: (key, n) => { g.rolls.push(`${key}|${n}`); return rolls[n] ?? 0; },
  });
  g.rolls = [];
  Object.assign(g.state, { trainer: { since: 1, id: 2 }, tower: { paid: { '2026-12-07': 80 }, ...tower } });
  g.state.mons.push(...shinies.map((id, i) => ({ uid: `s${i}`, id, shiny: true })));
  return g;
}
const twEggList = (g) => JSON.parse(g.run('JSON.stringify(towerEggs())'));
test('Battle Tower eggs: each hatches the shiny the game picks from its week and floor, those waiting first, then this week’s still to win, each leaving the pick for the eggs after it', () => {
  // The waiting egg (last week, floor 200) picks 152 of [1, 4, 152, 172]; this week's floor-150 egg then 172 of
  // [1, 4, 172], and the floor-200 one 1 of [1, 4]
  const g = twEggGame({ tower: { eggs: [{ w: '2026-11-30', f: 200 }] }, rolls: { '2026-11-30:200': 0.6, '2026-12-07:150': 0.9, '2026-12-07:200': 0.3 } });
  assert.deepEqual(twEggList(g), [{ w: '2026-11-30', f: 200, won: true, id: 152 }, { w: '2026-12-07', f: 150, won: false, id: 172 }, { w: '2026-12-07', f: 200, won: false, id: 1 }]);
  assert.deepEqual(g.rolls, ['tower|2026-11-30:200', 'tower|2026-12-07:150', 'tower|2026-12-07:200']);
  // The Eggs tab lists them in that order, each a shiny
  const html = eggTab(g).run('eggHTML()');
  assert.ok(html.includes(g.run('T().twEggs')) && html.includes(g.run('T().twEggWaiting')) && html.includes(g.run('T().twEggAt(150)')));
  assert.deepEqual([...html.matchAll(/data-sp="(\d+)" data-shiny/g)].map((m) => +m[1]), [152, 172, 1]);
  // A shiny Ivysaur takes Bulbasaur's family out first, a shiny Charmander Charmander: the floor-150 egg picks 172 of
  // [152, 172], the floor-200 one 152
  assert.deepEqual(twEggList(twEggGame({ shinies: [2, 4], rolls: { '2026-12-07:150': 0.99 } })).map((e) => e.id), [172, 152]);
  // Every family has a shiny, Bulbasaur itself none: 1; then every species has one: any of them, 152 by its roll
  assert.deepEqual(twEggList(twEggGame({ shinies: [2, 4, 152, 172], rolls: { '2026-12-07:200': 0.5 } })).map((e) => e.id), [1, 152]);
});
test('Battle Tower eggs: a shiny of another form counts as its species, as the Tower counts it since v0.6.35', () => {
  // A shiny of a form of Charmander (10004) in Kanto's box: the floor-150 egg picks 152 of [1, 152, 172], not Charmander
  // of [1, 4, 152, 172], and the floor-200 one 1 of [1, 172]
  const g = twEggGame({ rolls: { '2026-12-07:150': 0.4 } }), pool = g.ns.Game.famPool, form = { uid: 'form', id: 10004, shiny: true };
  g.ns.FORMS.baseOf = (id) => (id === 10004 ? 4 : id);
  g.ns.Game.famPool = (h, shiny) => [...pool(h, shiny), ...(h === 'kanto' && shiny ? [form] : [])];
  g.ns.Game.ownedMons = () => [...g.state.mons, form];
  assert.deepEqual(twEggList(g).map((e) => e.id), [152, 1]);
});
test('Battle Tower eggs: a family whose shiny you had and no longer own, or have up for trade, counts as had, as the game counts it since v0.6.351; with every family had, a species not shiny in the dex comes first', () => {
  // Ivysaur's shiny released and Charmander's up for trade: the floor-150 egg picks 172 of [152, 172], then 152
  const g = twEggGame({ rolls: { '2026-12-07:150': 0.5 } });
  g.state.dex = { 2: { shiny: 1 } };
  g.ns.Game.tradingMons = () => [{ uid: 't', id: 4, shiny: true }];
  assert.deepEqual(twEggList(g).map((e) => e.id), [172, 152]);
  // Every family had, none of it owned: 1, whose own shiny the dex lacks; then every species was had, and as none is in
  // its home, any but 1 and its family, 152 by its roll
  const all = twEggGame({ rolls: { '2026-12-07:150': 0.99, '2026-12-07:200': 0.5 } });
  all.state.dex = Object.fromEntries([2, 4, 152, 172].map((id) => [id, { shiny: 1 }]));
  assert.deepEqual(twEggList(all).map((e) => e.id), [1, 152]);
});
test('Battle Tower eggs: none before the solo game for a linked account (the server picked); this week’s only while the Tower is open, past the floor paid out', () => {
  assert.equal(twEggGame({ solo: false }).run('towerEggs()'), null);
  assert.deepEqual(twEggList(twEggGame({ solo: false, linked: false })).map((e) => e.f), [150, 200]);
  // Hoenn not completed: the Tower is shut, and no egg waits
  assert.deepEqual(twEggList(twEggGame({ done: ['johto'] })), []);
  // Paid out to floor 200 this week: only the egg waiting
  assert.deepEqual(twEggList(twEggGame({ tower: { paid: { '2026-12-07': 200 }, eggs: [{ w: '2026-12-07', f: 150 }] } })).map((e) => [e.f, e.won]), [[150, true]]);
});
test("build check: any of the game's own bundles passes under the verified BUILD; another build, origin, path, query or hash does not, each refusal named", () => {
  const check = source.slice(source.indexOf('  const BUILD ='), source.indexOf('  // Turned off, the script touches nothing'));
  const window = { BUILD: '4e68b45bee', get top() { return window; } };
  const refusal = vm.runInNewContext(`(() => {\n${check}\nreturn refusal; })()`, { window, location: { origin: 'https://pokecatch-online.app' }, URL });
  const ok = (href, script = true) => refusal(new URL(href), script) === null;
  const base = 'https://pokecatch-online.app/bundle/app.';
  for (const h of ['8a5d825966', '04653a29e3']) assert.equal(ok(`${base}${h}.js`), true);
  assert.equal(ok(`${base}8a5d825966.js?r=4e68b45bee`), true);
  assert.equal(ok(`${base}8a5d825966.js?r=4e68b45bee`, false), false);
  assert.equal(ok(`${base}8a5d825966.js?r=cf7808a773`), false);
  for (const href of [`${base}f203bbb4dc.js?r=x`, `${base}f203bbb4dc.js#x`, `${base}F203BBB4DC.js`, `${base}f203bbb4d.js`,
    'https://pokecatch-online.app/bundle/app.js', 'https://example.com/bundle/app.f203bbb4dc.js', 'https://pokecatch-online.app/assets/app.f203bbb4dc.js']) {
    assert.equal(refusal(new URL(href), true), 'url', href);
  }
  // Poke'Catch Keep Alive's copy, a blob: URL of the game's origin (mainURL takes one only in the main script's place):
  // as a script only, and not of another origin
  const kept = 'blob:https://pokecatch-online.app/0f5c3b2e-43d6-4a79-9f51-99bb3b25d000';
  assert.deepEqual([ok(kept), ok(kept, false)], [true, false]);
  assert.equal(refusal(new URL('blob:https://example.com/0f5c3b2e-43d6-4a79-9f51-99bb3b25d000'), true), 'url');
  window.BUILD = 'ffffffffff'; assert.equal(refusal(new URL(`${base}f203bbb4dc.js`), true), 'build');
  // Not readable (a script running outside the page sees no window.BUILD), whatever the address
  delete window.BUILD; assert.equal(refusal(new URL('https://example.com/x.js'), true), 'unread');
});
// The boot gate on a faked page, clock, storage and userscript manager. nodes: those in when it runs; add() inserts
// more as one batch the MutationObserver sees, as boot.js and Poke'Catch Keep Alive insert them. What it does: the
// notices it puts on the page as text, the lines it writes to the console, the asks it makes through the manager (each
// answered by the next of answers: a file's text, of which it gets the part asked for, or the manager's whole response;
// null finds no network, an Error fails it with its message as the manager's, TIMEOUT never answers, at REFUSED the
// player refuses it; at SILENT the manager calls nothing back, at THROWS it throws; after(ms, x) begins that late, as
// when the player answers a question first, far(ms, x) at once, x coming that late over the network), its timers, and
// what it hands the script on starting it (kit; null until then, starts counting them). gm: the manager's GM_info, none
// when not given; ua: the browser's user agent; vendor: its maker. site and framed: the page it runs on, the game's own
// unless given; standIn: the window the manager gives it. grants: whether the manager gives it GM_xmlhttpRequest; tells:
// whether that tells when an ask begins; allowed: whether it was allowed for good before, so the script asks by itself.
// skip(ms): the page is busy, or the computer asleep, that long.
const GATE_AT = Date.UTC(2026, 11, 14, 12), GATE_MAIN = 'https://pokecatch-online.app/bundle/app.0123456789.js';
const MADE_FOR = source.match(/^ {2}const BUILD = '([0-9a-f]+)';$/m)[1], THIS = source.match(/^ {2}const VERSION = '([\d.]+)';$/m)[1];
const gateNode = (tagName, props) => ({ tagName, isConnected: true, nodeType: 1, querySelectorAll: () => [], on: {}, addEventListener(k, fn) { this.on[k] = fn; }, ...props });
const scriptNode = (src) => gateNode('SCRIPT', { src }), preloadNode = (href) => gateNode('LINK', { rel: 'preload', as: 'script', href });
// The header of a version whose code is the one of low's, verified on builds
const verHead = (ver, low, ...builds) => `// ==UserScript==\n// @name         PokeCatch Tools\n// @version      ${ver}\n// @builds       ${[low, ...builds].join(' ')}\n// ==/UserScript==\n`;
const TIMEOUT = Symbol('timeout'), REFUSED = Symbol('refused'), SILENT = Symbol('silent'), THROWS = Symbol('throws');
const after = (late, reply) => ({ late, reply }), far = (away, reply) => ({ away, reply });
function gatePage({ build = MADE_FOR, nodes: first = [], stored = {}, answers = [], lang = 'zh-CN', gm = null, ua = '', beside = false, worker = false, online = true, tab = {}, hidden = false, body = [], wiped = false, ran = body.length > 0, copy = false, age = 0, behind = 0, gecko = beside || /Firefox\//.test(ua), touch = 0, vendor = '', site = 'https://pokecatch-online.app', framed = false, standIn = null, grants = true, tells = true, allowed = true } = {}) {
  const boot = source.slice(source.indexOf('(function (names) {'), source.indexOf('  // ---------- Read-only handle')), end = source.slice(source.lastIndexOf('});'));
  const from = /@downloadURL (\S+)/.exec(gm?.scriptMetaStr)?.[1] ?? 'https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/pokecatch-catch-compass.user.js';
  const values = new Map(Object.entries({ ...(allowed && { 'cc-mayAsk': JSON.stringify(`${gm?.scriptHandler ?? ''} ${from}`) }), ...stored })), asks = [], timers = new Map(), shown = [], warned = [], nodes = [...first];
  let id = 0, now = GATE_AT, kit = null, starts = 0, seen = null, turned = null, loaded = null;
  const reloads = [], session = new Map(Object.entries(tab));
  const text = (e) => (typeof e === 'string' ? e : (e.textContent || '') + e.children.map(text).join(''));
  const hrefs = (e) => (typeof e === 'string' ? [] : [...(e.href ? [e.href] : []), ...e.children.flatMap(hrefs)]);
  const el = (tag) => {
    const e = { tag, get isConnected() { return shown.includes(e); }, children: [], attrs: {}, style: {}, textContent: '', listeners: {} };
    return Object.assign(e, {
      append: (...xs) => e.children.push(...xs), setAttribute: (k, v) => { e.attrs[k] = v; }, addEventListener: (k, fn) => { e.listeners[k] = fn; },
      remove: () => { const i = shown.indexOf(e); if (i >= 0) shown.splice(i, 1); },
    });
  };
  // What the page's own window has: its Math, frozen once the game has run, and the mark of another copy that started. A
  // script beside the page finds it in wrappedJSObject only
  const page = { Math: ran ? Object.freeze({}) : {}, ...(copy ? { __catchCompass: true } : {}) };
  const own = { BUILD: build, ...(beside ? { Math: {}, wrappedJSObject: page } : page), ...(gecko ? { mozInnerScreenX: 0 } : {}) };
  own.top = framed ? {} : own;
  const ctx = {
    window: standIn ?? own, location: { origin: site, reload: (...a) => reloads.push(a) },
    navigator: { language: lang, userAgent: ua, vendor, maxTouchPoints: touch, onLine: online, serviceWorker: { controller: worker ? {} : null } }, URL,
    sessionStorage: { getItem: (k) => session.get(k) ?? null, setItem: (k, v) => session.set(k, String(v)), removeItem: (k) => session.delete(k) },
    document: {
      defaultView: own, get scripts() { return nodes.filter((n) => n.tagName === 'SCRIPT'); },
      querySelectorAll: (sel) => nodes.filter((n) => n.tagName === 'LINK' && (!sel.endsWith('[href]') || n.href)), querySelector: (sel) => (wiped && sel === '.cl-wiped' ? {} : shown.find((e) => `.${e.className}` === sel) ?? null),
      body: { append: (e) => shown.push(e), classList: { contains: (c) => body.includes(c) } }, createElement: el, readyState: 'interactive', hidden,
      addEventListener: (k, fn) => { if (k === 'visibilitychange') turned = fn; if (k === 'load') loaded = fn; },
      removeEventListener: () => { loaded = null; },
    },
    matchMedia: (q) => ({ matches: q === '(pointer:coarse)' && touch > 0 }),
    MutationObserver: class { constructor(fn) { seen = fn; } observe() {} disconnect() { seen = null; } },
    console: { warn: (s) => warned.push(s) }, localStorage: { getItem: (k) => values.get(k) ?? null, setItem: (k, v) => values.set(k, String(v)) },
    // The computer's clock may have been set back since the browser started (behind)
    Date: { now: () => now - behind }, performance: { timeOrigin: GATE_AT - age, now: () => now - GATE_AT + age },
    setTimeout: (fn, ms) => { timers.set(++id, { fn, at: now + ms }); return id; }, clearTimeout: (t) => timers.delete(t),
    ...(grants && { GM_xmlhttpRequest: (ask) => {
      asks.push({ ...ask, at: now });
      const next = answers.shift(), upTo = +/^bytes=0-(\d+)$/.exec(ask.headers.Range)[1] + 1;
      const begin = () => { if (tells) ask.onloadstart({ readyState: 1 }); };
      const reply = (a) => {
        if (a == null) ask.onerror({ status: 408, statusText: 'Failed to fetch' });
        else ask.onload(typeof a === 'string' ? { status: 206, responseText: a.slice(0, upTo) } : a);
      };
      const answer = (a) => {
        if (a instanceof Error) ask.onerror({ error: a.message });
        else if (a === REFUSED) ask.onerror({ status: 0, statusText: '', error: `Refused to connect to "${ask.url}": Request was blocked by the user` });
        else { begin(); if (a === TIMEOUT) ctx.setTimeout(() => ask.ontimeout({}), ask.timeout); else if (a?.away) ctx.setTimeout(() => reply(a.reply), a.away); else reply(a); }
      };
      if (next === THROWS) throw new Error('no bridge');
      if (next?.late) ctx.setTimeout(() => answer(next.reply), next.late);
      else if (next !== SILENT) setImmediate(() => answer(next));
    } }),
    start: (with_) => { kit = with_; starts++; },
    ...(gm ? { GM_info: gm } : {}),
  };
  vm.runInNewContext(`${boot}  start({ ...gate, requestAnimationFrame, cancelAnimationFrame });\n${end}`, ctx);
  // Runs the timers due within ms in their order, each ask's answer read before the next
  const settle = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r)); };
  const advance = async (ms) => {
    const end = now + ms;
    for (;;) {
      await settle();
      const [due] = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at);
      if (!due) break;
      timers.delete(due[0]); now = Math.max(now, due[1].at); due[1].fn();
    }
    now = end;
  };
  const close = () => shown[0].children.at(-1).listeners.click();
  const press = () => shown[0].children.flatMap((e) => e.children).find((e) => e.tag === 'button').listeners.click();
  // The game's main script runs, then its load; before it, that of any other
  const runs = () => { loaded?.(); Object.freeze(page.Math); loaded?.(); };
  // Another copy's notice
  const says = (textContent) => shown.push(Object.assign(el('div'), { className: 'cc-stopped', textContent }));
  return { asks, timers, values, warned, reloads, session, page, own, advance, skip: (ms) => { now += ms; }, close, press, runs, says, front: () => { ctx.document.hidden = false; turned(); }, now: () => now, add: (...xs) => { nodes.push(...xs); seen?.([{ type: 'childList', addedNodes: xs }]); },
    notices: () => shown.map(text), links: () => shown.flatMap(hrefs), kit: () => kit, starts: () => starts, started: () => starts > 0 };
}
// The same with the game's title screen up, by default under another build than BUILD; loaded again as often as it may be
// for coming after the game (cc-late)
const refusedPage = (opts = {}) => gatePage({ build: 'ffffffffff', nodes: [scriptNode(GATE_MAIN)], body: ['launching', 'titled'], tab: { 'cc-late': '3' }, ...opts });
test('build check: on another game build the script stays off, and its notice asks its own address on GitHub, as text, whether a version for that build is out: at once, then every 5 minutes; once out it says so, shown again if closed', async () => {
  const BUILD = MADE_FOR, at = GATE_AT;
  const URL0 = 'https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/pokecatch-catch-compass.user.js';
  // GitHub still has this version: the notice says the check goes on, and the next ask waits 5 minutes
  const p = refusedPage({ answers: [verHead(THIS, THIS, BUILD), null, verHead('99.0.1', '99.0.1', 'ffffffffff')] });
  await p.advance(0);
  assert.equal(p.started(), false);
  assert.equal(p.asks.length, 1);
  assert.ok(p.asks[0].url.startsWith(`${URL0}?t=`));
  assert.deepEqual([p.asks[0].method, p.asks[0].anonymous, p.asks[0].timeout, { ...p.asks[0].headers }], ['GET', true, 20000, { Range: 'bytes=0-8191', 'Cache-Control': 'no-cache' }]);
  assert.deepEqual(p.notices(), ['PokeCatch 工具箱这次没有启动：游戏更新了，这版插件还没适配。新版一般在游戏更新后半小时内发布，这里每 5 分钟查一次，出来了会提示；也可以现在更新插件试试，装好后刷新游戏。×']);
  assert.deepEqual(p.links(), [URL0]);
  assert.deepEqual(JSON.parse(p.values.get('cc-update')), { ver: THIS, low: THIS, builds: [BUILD], at, ok: true });
  // Closed, it stays closed while none is out; a failed ask counts as none
  p.close();
  await p.advance(5 * 60000 - 1);
  assert.equal(p.asks.length, 1);
  await p.advance(1);
  assert.deepEqual([p.asks.length, p.notices()], [2, []]);
  // The version for this build: told at once, the notice shown again, and no more asks
  await p.advance(5 * 60000);
  assert.equal(p.asks.length, 3);
  assert.deepEqual(p.notices(), ['PokeCatch 工具箱新版 v99.0.1 已适配这次游戏更新：更新插件，装好后刷新游戏。×']);
  assert.deepEqual(p.links(), [URL0]);
  assert.equal(p.timers.size, 0);
  assert.deepEqual(JSON.parse(p.values.get('cc-update')), { ver: '99.0.1', low: '99.0.1', builds: ['ffffffffff'], at: at + 10 * 60000, ok: true });
  assert.equal(p.values.has('cc-builds'), true);   // of the first ask, whose header is this version's own
  await p.advance(60 * 60000);
  assert.equal(p.asks.length, 3);
  // A reload once it was found tells it without asking
  const found = refusedPage({ stored: { 'cc-update': p.values.get('cc-update') }, lang: 'en-US' });
  await found.advance(0);
  assert.deepEqual([found.asks.length, found.notices()], [0, ['PokeCatch Tools 99.0.1 is out for this game update: Update the userscript, then reload the game.×']]);
  // One within 5 minutes of an ask that found none, the panel's own among them, waits out the rest; a version out for
  // another build only is not one for this build
  const past = (min) => ({ 'cc-update': JSON.stringify({ ver: '99.0.0', low: '99.0.0', builds: ['eeeeeeeeee'], at: at - min * 60000, ok: true }) });
  const soon = refusedPage({ stored: past(2) });
  await soon.advance(3 * 60000 - 1);
  assert.equal(soon.asks.length, 0);
  assert.match(soon.notices()[0], /^PokeCatch 工具箱这次没有启动：游戏更新了/);
  await soon.advance(1);
  assert.equal(soon.asks.length, 1);
  const longer = refusedPage({ stored: past(5) });
  await longer.advance(0);
  assert.equal(longer.asks.length, 1);
  // Off on BUILD itself (injected too late) with a loops backup stored: its notice and the loops' line, nothing asked
  const late = refusedPage({ build: BUILD, stored: { 'cc-loopsBackup': '[2]', 'cc-lang': '"zh"' } });
  await late.advance(60 * 60000);
  assert.deepEqual([late.asks.length, late.timers.size, late.started()], [0, 0, false]);
  assert.match(late.notices()[0], /^PokeCatch 工具箱这次没有启动：它比游戏晚启动了。请按 Ctrl\+F5 刷新游戏。它为追捕或「等条件再抓」切换过的游戏循环可能还开着/);
});
test("build check: under a manager with no function to ask with, the notice says to update after a while instead of promising to look, and nothing is asked", async () => {
  const p = refusedPage({ grants: false });
  await p.advance(60 * 60000);
  assert.deepEqual([p.notices(), p.links()], [['PokeCatch 工具箱这次没有启动：游戏更新了，这版插件还没适配。新版一般在游戏更新后半小时内发布，过一会儿更新插件，装好后刷新游戏。×'], ['https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/pokecatch-catch-compass.user.js']]);
  assert.deepEqual([p.timers.size, p.values.has('cc-update')], [0, false]);
  assert.deepEqual(refusedPage({ grants: false, lang: 'en-US' }).notices(), ['PokeCatch Tools did not start: the game has updated and this version is not checked against it yet. A new version usually follows within half an hour: in a while, update the userscript, then reload the game.×']);
  // On its build it starts all the same
  const on = gatePage({ grants: false });
  on.add(scriptNode(GATE_MAIN));
  assert.deepEqual([on.starts(), on.own.__pcTools], [1, THIS]);
  // What a version before this one kept, the page having stopped its asks, keeps this one from none
  const after = refusedPage({ stored: { 'cc-update': JSON.stringify({ at: GATE_AT, ok: false, barred: true }) }, answers: [verHead('99.0.1', '99.0.1', 'ffffffffff')] });
  assert.match(after.notices()[0], /这里每 5 分钟查一次/);
  await after.advance(5 * 60000);
  assert.match(after.notices()[0], /^PokeCatch 工具箱新版 v99\.0\.1 已适配这次游戏更新/);
});
test("build check: a manager that puts its question to the player first is made to only by the notice's button; once allowed for good the notice asks by itself, until a refusal", async () => {
  const gm = { scriptHandler: 'Tampermonkey', scriptMetaStr: '' }, own = verHead(THIS, THIS, MADE_FOR);
  const off = 'PokeCatch 工具箱这次没有启动：游戏更新了，这版插件还没适配。新版一般在游戏更新后半小时内发布，过一会儿更新插件，装好后刷新游戏。';
  const note = '，检查时油猴管理器会问一次能不能访问 GitHub，请选「总是允许」。×';
  const p = refusedPage({ gm, allowed: false, answers: [REFUSED, after(4000, null), after(4000, own), far(5000, own), REFUSED] });
  await p.advance(60 * 60000);
  assert.deepEqual([p.asks.length, p.timers.size, p.notices()], [0, 0, [`${off}检查更新${note}`]]);
  // Refused, or without a network: nothing more until the next press
  for (const n of [1, 2]) {
    p.press();
    assert.deepEqual([p.asks.length, p.notices()], [n, [`${off}${n > 1 ? '没查成。' : ''}检查中…${note}`]]);
    await p.advance(60 * 60000);
    assert.deepEqual([p.asks.length, p.timers.size, p.notices()], [n, 0, [`${off}没查成。检查更新${note}`]]);
  }
  // Let through, and once more at once, which begins with no time for a question, however far the network
  p.press();
  await p.advance(9000);
  assert.match(p.notices()[0], /这里每 5 分钟查一次/);
  await p.advance(5 * 60000);
  assert.deepEqual([p.asks.map((a) => a.timeout), p.timers.size, p.notices()], [[60000, 60000, 60000, 60000, 20000], 0, [`${off}没查成。检查更新${note}`]]);
  await p.advance(60 * 60000);
  assert.equal(p.asks.length, 5);
  // Closed, a refusal does not bring it back
  const shut = refusedPage({ gm, answers: [REFUSED] });
  shut.close();
  await shut.advance(0);
  assert.deepEqual([shut.asks.length, shut.notices()], [1, []]);
  // ScriptCat's words for a refusal or no answer; a lost connection, whatever is said of it, is neither
  for (const [says, asks] of [['permission not allowed', 1], ['permission denied', 1], ['permission confirm timeout', 1], ['NetworkError when attempting to fetch resource.', 2], ['', 2]]) {
    const q = refusedPage({ gm, answers: [new Error(says)] });
    await q.advance(5 * 60000);
    assert.equal(q.asks.length, asks, says);
  }
  // What one manager let through says nothing of another; Violentmonkey never asks the player
  const kept = { 'cc-mayAsk': refusedPage({ gm }).values.get('cc-mayAsk') };
  const cat = refusedPage({ gm: { ...gm, scriptHandler: 'ScriptCat' }, stored: kept, lang: 'en-US' });
  await cat.advance(0);
  assert.equal(cat.asks.length, 0);
  assert.match(cat.notices()[0], /Check now\. When it checks, your userscript manager asks once whether the script may reach GitHub: choose Permanent, then Allow\.×$/);
  assert.match(refusedPage({ allowed: false }).notices()[0], /检查时油猴管理器可能会问一次/);
  const violent = refusedPage({ gm: { ...gm, scriptHandler: 'Violentmonkey' }, allowed: false, answers: [own] });
  await violent.advance(0);
  assert.equal(violent.asks.length, 1);
  assert.match(violent.notices()[0], /这里每 5 分钟查一次/);
  assert.match(refusedPage({ gm: { ...gmFrom(GF_URL), scriptHandler: 'Tampermonkey' }, allowed: false }).notices()[0], /能不能访问 Greasy Fork，/);
});
test("build check: no question of the manager's comes up but at a press: an ask the player let through alone is followed by one more at once, which tells; one that comes up by itself, the leave having run out, is the last, and so is a refusal that comes after the script gave up on it, or in another tab", async () => {
  const gm = { scriptHandler: 'ScriptCat' }, own = verHead(THIS, THIS, MADE_FOR), button = /检查更新，检查时油猴管理器会问一次能不能访问 GitHub，请选「永久」，再点「允许」。×$/;
  // The second question answered as the first, refused, left open, or answered with the network gone: the first answer
  // counts, there at once, and none is asked later
  for (const second of [after(1000, own), REFUSED, SILENT, after(1000, null)]) {
    const p = refusedPage({ gm, allowed: false, answers: [after(2000, own), second] });
    p.press();
    await p.advance(2000);
    assert.equal(JSON.parse(p.values.get('cc-update')).ok, true);
    await p.advance(60 * 60000);
    assert.deepEqual([p.asks.length, p.timers.size, JSON.parse(p.values.get('cc-update')).at], [2, 0, GATE_AT + 2000]);
    assert.match(p.notices()[0], /刷新游戏。上次查时新版还没出。检查更新，/);
    assert.match(p.notices()[0], button);
  }
  // Allowed for good already, or a manager that never puts a question and tells of no beginning: one ask is enough
  for (const [opts, answer] of [[{ gm }, far(5000, own)], [{ gm }, far(5000, null)], [{ gm: { scriptHandler: 'Via' }, tells: false }, after(5000, own)]]) {
    const p = refusedPage({ ...opts, allowed: false, answers: [answer] });
    p.press();
    await p.advance(5000);
    assert.deepEqual([p.asks.length, p.timers.size], [1, 1]);
    assert.match(p.notices()[0], /这里每 5 分钟查一次/);
  }
  // By itself: a manager that has to wake up first is no question, nor is a page too busy to hear of the beginning; the
  // leave run out and given again, for that once, is one
  const woke = refusedPage({ gm, answers: [after(4000, own), after(6000, own), after(6000, own)] });
  await woke.advance(4000);
  await woke.advance(5 * 60000);
  woke.skip(8000);
  await woke.advance(0);
  assert.deepEqual([woke.asks.length, woke.timers.size], [2, 1]);
  assert.match(woke.notices()[0], /这里每 5 分钟查一次/);
  await woke.advance(60 * 60000);
  assert.deepEqual([woke.asks.length, woke.timers.size], [3, 0]);
  assert.match(woke.notices()[0], button);
  // ScriptCat 0.16.13 tells of the beginning once more as an ask ends, here with no answer in 20 seconds
  const old = refusedPage({ gm, answers: [TIMEOUT, own] });
  await old.advance(19000);
  old.asks[0].onloadstart({});
  await old.advance(1000 + 5 * 60000);
  assert.deepEqual([old.asks.length, old.timers.size], [2, 1]);
  // A question left open: the script's clock ends its ask after 21 seconds, the manager refuses it after 40
  const late = refusedPage({ gm, answers: [after(40000, REFUSED)] });
  await late.advance(60 * 60000);
  assert.deepEqual([late.asks.length, late.timers.size], [1, 0]);
  assert.match(late.notices()[0], button);
  const during = refusedPage({ gm, answers: [after(2000, own)] });
  await during.advance(1000);
  during.values.set('cc-mayAsk', 'false');
  await during.advance(60 * 60000);
  assert.deepEqual([during.asks.length, during.timers.size], [1, 0]);
  const other = refusedPage({ gm, answers: [own] });
  await other.advance(0);
  assert.match(other.notices()[0], /这里每 5 分钟查一次/);
  other.values.set('cc-mayAsk', 'false');
  await other.advance(60 * 60000);
  assert.deepEqual([other.asks.length, other.timers.size], [1, 0]);
  assert.match(other.notices()[0], button);
});
test("build check: an ask that finds no network, gets no answer in 20 seconds, or an answer that is no script or stops within its header, keeps what was read before and is made again after 5 minutes", async () => {
  const before = { ver: THIS, low: THIS, builds: [MADE_FOR] }, good = verHead('99.0.1', '99.0.1', 'ffffffffff');
  // Cut within its version, which reads as another one then
  const p = refusedPage({ stored: { 'cc-update': JSON.stringify({ ...before, at: GATE_AT - 60 * 60000, ok: true }) }, answers: [null, '404: Not Found', good.slice(0, good.indexOf('.1\n')), TIMEOUT, good] });
  const kept = () => JSON.parse(p.values.get('cc-update'));
  for (let i = 0; i < 3; i++) {
    await p.advance(i && 5 * 60000);
    assert.deepEqual([p.asks.length, kept()], [i + 1, { ...before, at: GATE_AT + i * 5 * 60000, ok: false }]);
  }
  await p.advance(5 * 60000 + 20000 - 1);
  assert.deepEqual([p.asks.length, kept().at], [4, GATE_AT + 10 * 60000]);
  await p.advance(1);
  assert.deepEqual(kept(), { ...before, at: GATE_AT + 15 * 60000 + 20000, ok: false });
  assert.match(p.notices()[0], /这里每 5 分钟查一次/);
  await p.advance(5 * 60000);
  assert.match(p.notices()[0], /^PokeCatch 工具箱新版 v99\.0\.1 已适配这次游戏更新/);
  assert.deepEqual([p.asks.length, p.timers.size], [5, 0]);
});
test("build check: a manager that calls nothing back, or throws, as a phone's browser that runs userscripts itself may, leaves no ask hanging: a pressed one ends after 61 seconds, one by itself after 21", async () => {
  const gm = { scriptHandler: 'Via' }, again = /没查成。检查更新，检查时油猴管理器可能会问一次能不能访问 GitHub，请选「总是允许」。×$/;
  const p = refusedPage({ gm, allowed: false, answers: [SILENT, THROWS] });
  p.press();
  await p.advance(61000 - 1);
  assert.match(p.notices()[0], /检查中…，/);
  await p.advance(1);
  assert.match(p.notices()[0], again);
  p.press();
  await p.advance(0);
  assert.match(p.notices()[0], again);
  assert.deepEqual([p.asks.length, p.timers.size, JSON.parse(p.values.get('cc-update'))], [2, 0, { at: GATE_AT + 61000, ok: false }]);
  // Where it may ask by itself it does so again 5 minutes later
  const own = refusedPage({ gm, answers: [SILENT, THROWS, verHead('99.0.1', '99.0.1', 'ffffffffff')] });
  for (const wait of [21000, 5 * 60000, 5 * 60000]) await own.advance(wait);
  assert.deepEqual(own.asks.map((a) => a.at - GATE_AT), [0, 21000 + 5 * 60000, 21000 + 10 * 60000]);
  assert.match(own.notices()[0], /^PokeCatch 工具箱新版 v99\.0\.1 已适配这次游戏更新/);
  assert.equal(own.timers.size, 0);
});
test('build check: a later version that changed nothing but the build it names lets this one run on that build too, once its header has said so: at once when the answer comes before the main script, else from the next load; one with other code does not', async () => {
  const bundle = 'https://pokecatch-online.app/bundle/', preloads = [preloadNode(`${bundle}vendor.1a2b3c4d5e.js`), preloadNode(GATE_MAIN)];
  const same = verHead('99.0.1', THIS, MADE_FOR, 'ffffffffff');
  // The main script's preload shows the build: asked at once, the answer in before the script itself, which starts it as
  // on its own build, asked again by boot.js (?r=) or not
  for (const main of [GATE_MAIN, `${GATE_MAIN}?r=ffffffffff`]) {
    const p = gatePage({ build: 'ffffffffff', answers: [same] });
    p.add(...preloads);
    assert.deepEqual([p.asks.length, p.started()], [1, false]);
    await p.advance(0);
    p.add(scriptNode(main));
    assert.deepEqual([p.starts(), p.notices(), p.warned, p.timers.size], [1, [], [], 0]);
    assert.deepEqual([p.kit().BUILD, p.kit().VERSION], [MADE_FOR, THIS]);
    assert.deepEqual(JSON.parse(p.values.get('cc-builds')), { v: THIS, builds: [MADE_FOR, 'ffffffffff'] });
  }
  // Too late for this load: off, and the notice asks for no update, only a reload, which starts it without asking
  const slow = gatePage({ build: 'ffffffffff', answers: [same] });
  slow.add(...preloads);
  slow.add(scriptNode(GATE_MAIN));
  assert.equal(slow.started(), false);
  assert.match(slow.notices()[0], /^PokeCatch 工具箱这次没有启动：游戏更新了/);
  await slow.advance(60 * 60000);
  assert.deepEqual([slow.asks.length, slow.started(), slow.links(), slow.timers.size], [1, false, [], 0]);
  assert.deepEqual(slow.notices(), ['PokeCatch 工具箱已核对过这次游戏更新，不用更新插件，刷新游戏就能用。×']);
  const again = gatePage({ build: 'ffffffffff', stored: Object.fromEntries(slow.values) });
  again.add(...preloads);
  again.add(scriptNode(GATE_MAIN));
  assert.deepEqual([again.starts(), again.asks.length, again.notices()], [1, 0, []]);
  // Kept for another version of the script, the builds are not this one's; and a newer version with other code, whose
  // line starts after this one, is an update
  const kept = refusedPage({ stored: { 'cc-builds': JSON.stringify({ v: '1.0.0', builds: ['ffffffffff'] }) }, answers: [verHead('99.0.2', '99.0.1', 'ffffffffff')] });
  await kept.advance(0);
  assert.equal(kept.started(), false);
  assert.match(kept.notices()[0], /^PokeCatch 工具箱新版 v99\.0\.2 已适配这次游戏更新/);
  // Builds verified after this version came out are kept while versions with other code follow
  const later = gatePage({ build: 'ffffffffff', stored: { ...Object.fromEntries(slow.values), 'cc-update': kept.values.get('cc-update') } });
  later.add(...preloads);
  later.add(scriptNode(GATE_MAIN));
  assert.equal(later.starts(), 1);
});
test("build check: of a whole file sent in answer to the ask for its first part, only the header counts", async () => {
  const body = `// @version      98.0.0\n// @builds       ${THIS} ffffffffff\n`;
  const p = refusedPage({ answers: [{ status: 200, responseText: `// ==UserScript==\n// @version      99.0.1\n// ==/UserScript==\n${body.repeat(9999)}` }] });
  await p.advance(0);
  assert.deepEqual(JSON.parse(p.values.get('cc-update')), { ver: '99.0.1', low: '', builds: [], at: GATE_AT, ok: true });
  assert.match(p.notices()[0], /这里每 5 分钟查一次/);
});
test("build check: started after the game's main script on its build, the notice says how to load the game so that it is in time, on Firefox with Tampermonkey the setting that keeps it late, and the console says why with the version and manager; a build it can't read, the sandbox setting", async () => {
  const BUILD = MADE_FOR;
  const tm = { scriptHandler: 'Tampermonkey', version: '5.5.1', script: { version: '6.12.24' }, scriptMetaStr: '' };
  const firefox = 'Mozilla/5.0 (X11; Linux x86_64; rv:162.0) Gecko/20100101 Firefox/162.0';
  const late = refusedPage({ build: BUILD, gm: tm, ua: firefox, lang: 'en-US' });
  await late.advance(60 * 60000);
  assert.deepEqual([late.asks.length, late.timers.size, late.started()], [0, 0, false]);
  assert.deepEqual(late.notices(), ["PokeCatch Tools did not start: it started after the game. In Tampermonkey's Settings set Config mode to Advanced, then under Security set Content Script API to UserScripts API, the default (UserScripts API Dynamic starts it only after the game has loaded), and click Save, then reload the game.×"]);
  assert.deepEqual(late.warned, ["[PokeCatch Tools / PokeCatch 工具箱 6.12.24 · Tampermonkey 5.5.1] 已停用：启动太晚，游戏主脚本已在页面上。见页面顶部的提示。Disabled: it started too late, after the game's main script was on the page. See the notice at the top of the page."]);
  // Elsewhere: the keys that load the page past its service worker, or on a phone or tablet a new tab, whatever the user
  // agent says; with Violentmonkey its synchronous page mode besides
  const vm = { scriptHandler: 'Violentmonkey', version: '2.31.0', script: { version: '6.12.24' } }, windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0', macs = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/140.0';
  for (const [more, zh, en] of [[{ ua: windows }, '请按 Ctrl+F5 刷新游戏。', 'Press Ctrl+F5 to reload the game.'], [{ ua: macs }, '请按 Cmd+Shift+R 刷新游戏。', 'Press Cmd+Shift+R to reload the game.'],
    [{ ua: windows, touch: 5 }, '请关掉这个标签页，再重新打开游戏。', 'Close this tab and open the game again.'], [{ ua: macs, touch: 5 }, '请关掉这个标签页，再重新打开游戏。', 'Close this tab and open the game again.']]) {
    for (const [gm, moreZh, moreEn] of [[tm, '', ''], [null, '', ''], [vm, '经常这样的话，在 Violentmonkey 的「设置」→「高级」里打开「同步 page 模式」。', " If it happens often, turn on Synchronous page mode in Violentmonkey's Settings, under Advanced."]]) {
      for (const [lang, says] of [['zh-CN', `PokeCatch 工具箱这次没有启动：它比游戏晚启动了。${zh}${moreZh}×`], ['en-US', `PokeCatch Tools did not start: it started after the game. ${en}${moreEn}×`]]) {
        const p = refusedPage({ build: BUILD, gm, lang, ...more });
        await p.advance(0);
        assert.deepEqual(p.notices(), [says]);
      }
    }
  }
  const unnamed = refusedPage({ build: BUILD });
  await unnamed.advance(0);
  assert.match(unnamed.warned[0], /^\[PokeCatch Tools \/ PokeCatch 工具箱\] 已停用：启动太晚/);
  // window.BUILD unread on Firefox, where the page's Content-Security-Policy can keep these two managers beside the
  // page: Tampermonkey's settings, another manager for Violentmonkey
  for (const [m, says] of [['Tampermonkey', 'Tampermonkey 没能把它放进游戏页面。请刷新一次游戏；还这样的话，把 Tampermonkey「设置」里「安全」一栏的选项改回默认，再刷新游戏，或改用 Edge。'],
    ['Violentmonkey', '游戏网站新的安全设置，不让 Firefox 上的 Violentmonkey 在游戏页面里运行脚本。请改用 Tampermonkey，在里面装好并启用插件，再刷新游戏；你的设置都还在。']]) {
    const p = refusedPage({ build: null, gm: { ...tm, scriptHandler: m }, ua: firefox });
    await p.advance(0);
    assert.deepEqual(p.notices(), [`PokeCatch 工具箱这次没有启动：${says}×`]);
  }
  const cat = refusedPage({ build: null, gm: { ...tm, scriptHandler: 'ScriptCat' }, ua: firefox });
  await cat.advance(0);
  assert.match(cat.notices()[0], /油猴管理器把它放在沙盒里运行的话/);
  // Elsewhere (a sandbox): Tampermonkey's Sandbox Mode, said as a maybe
  const unread = refusedPage({ build: null, gm: tm, lang: 'en-US' });
  await unread.advance(0);
  assert.deepEqual(unread.notices(), ["PokeCatch Tools did not start: it can't read the game's version. If your userscript manager runs it in a sandbox, in Tampermonkey's Settings, under Security, set Sandbox Mode to Default and click Save (set Config mode to Advanced if it isn't there), then reload the game; if not, the game may have changed: wait for a new version.×"]);
  assert.match(unread.warned[0], /已停用：读不到游戏构建（window\.BUILD），可能没有运行在页面里。见页面顶部的提示。Disabled: it can't read the game build \(window\.BUILD\), so it may not be running in the page\. See the notice at the top of the page\.$/);
  // The browser is told by its engine, not by the user agent, which a player can set (雨见, built on Firefox's)
  const chrome = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36', phone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1';
  const said = async (more) => { const p = refusedPage({ gm: tm, ...more }); await p.advance(0); return p.notices()[0]; };
  for (const build of [BUILD, null]) {
    const own = await said({ build, ua: firefox });
    for (const ua of [chrome, phone]) assert.equal(await said({ build, ua, gecko: true }), own);
    assert.notEqual(await said({ build, ua: firefox, gecko: false }), own);
  }
  // Safari's engine, whatever its user agent: no manager runs it in the page there. On an iPhone or iPad, which may call
  // itself a Macintosh, another browser may; on a Mac others do. Started late, the notice is the one of its manager
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.1 Safari/605.1.15', vendor = 'Apple Computer, Inc.';
  for (const more of [{ ua: phone }, { ua: phone.replaceAll('iPhone', 'iPad') }, { ua: mac, touch: 5 }, { ua: chrome }]) for (const scriptHandler of ['Tampermonkey', 'tamp', 'Userscripts']) {
    assert.equal(await said({ build: null, vendor, gm: { ...tm, scriptHandler }, ...more }), 'PokeCatch 工具箱这次没有启动：游戏网站新的安全设置，不让 Safari 上的油猴管理器在游戏页面里运行脚本。可以试试 Gear 浏览器（App Store 里免费，自带脚本功能），或用安卓手机上的 Edge 加 Tampermonkey，或用电脑。×');
  }
  assert.equal(await said({ build: null, vendor, ua: phone, lang: 'en-US' }), "PokeCatch Tools did not start: the game's site has a new security policy that keeps Safari's userscript managers from running scripts in the game's page. Try Gear, a free browser in the App Store that runs userscripts itself, or use Edge with Tampermonkey on an Android phone, or a computer.×");
  assert.match(await said({ build: null, vendor, ua: mac }), /不让 Safari 上的油猴管理器在游戏页面里运行脚本。请改用 Chrome、Edge 或 Firefox 加 Tampermonkey。×$/);
  assert.match(await said({ build: null, vendor, ua: mac, lang: 'en-US' }), /in the game's page\. Use Chrome, Edge or Firefox with Tampermonkey instead\.×$/);
  assert.match(await said({ build: null, ua: macs, vendor: 'Google Inc.' }), /Sandbox Mode/);
  assert.match(await said({ build: BUILD, vendor, ua: phone }), /它比游戏晚启动了/);
  // Via's and X浏览器's own scripts have no setting for when they start
  for (const scriptHandler of ['Via', 'XMonkey']) {
    const gm = { ...tm, scriptHandler };
    assert.equal(await said({ build: BUILD, gm, ua: chrome }), 'PokeCatch 工具箱这次没有启动：它比游戏晚启动了。请再刷新一两次游戏；还这样的话，把浏览器更新到最新版，或改用 Edge 加 Tampermonkey。×');
    assert.equal(await said({ build: BUILD, gm, ua: chrome, lang: 'en-US' }), 'PokeCatch Tools did not start: it started after the game. Reload the game once or twice; if this shows again, update your browser, or use Edge with Tampermonkey.×');
    assert.match(await said({ build: null, gm, ua: chrome }), /请在油猴管理器的设置里让它在页面里运行/);
  }
  // Another build, even started late: both builds named, and the update notice
  const other = refusedPage({ gm: tm });
  assert.match(other.warned[0], new RegExp(`已停用：游戏构建 ffffffffff，这版适配的是 ${BUILD}。请更新插件并刷新。Disabled: game build ffffffffff, this version is for ${BUILD}\\. Update the userscript and reload\\.$`));
  assert.match(other.notices()[0], /^PokeCatch 工具箱这次没有启动：游戏更新了/);
});
test("boot gate: Poke'Catch Keep Alive's copy of the main script (a blob: URL of the game's origin, inserted once boot.js's other scripts are in) starts it, its preload's href taken off or not; a blob: script before then, or of another origin, does not; started after the copy has run, or on another build, it stays off as for the main script", async () => {
  const BUILD = MADE_FOR, script = scriptNode;
  const G = 'https://pokecatch-online.app/bundle/', vendor = `${G}vendor.1a2b3c4d5e.js`, lang = `${G}lang-fr.6f7a8b9c0d.js`;
  const kept = 'blob:https://pokecatch-online.app/0f5c3b2e-43d6-4a79-9f51-99bb3b25d000';
  const preloads = (main) => [preloadNode(vendor), preloadNode(lang), preloadNode(main)];
  // Keep Alive from document-start, as in Chrome: the main script's preload has no href; a blob: script before the
  // language script is in is not the main script's place
  const p = gatePage();
  p.add(...preloads(''));
  p.add(script(vendor));
  p.add(script(kept));
  assert.equal(p.starts(), 0);
  p.add(script(lang));
  p.add(script(kept));
  assert.deepEqual([p.starts(), p.warned], [1, []]);
  // Run once the page is parsed (Tampermonkey's default on Firefox): the preloads keep their href. A language script
  // boot.js asked again (?r=), and a blob: script of another origin in the main script's place, which is not the copy
  const q = gatePage({ nodes: [...preloads(`${G}app.3e8639af06.js`), script(vendor)] });
  q.add(script(`${lang}?r=${BUILD}`));
  q.add(script('blob:https://example.com/0f5c3b2e-43d6-4a79-9f51-99bb3b25d000'));
  assert.equal(q.starts(), 0);
  q.add(script(kept));
  assert.deepEqual([q.starts(), q.warned], [1, []]);
  // Started after the copy was in: in time while it has yet to run, else too late
  const nodes = [...preloads(''), script(vendor), script(lang), script(kept)];
  assert.equal(gatePage({ nodes }).starts(), 1);
  const late = refusedPage({ build: BUILD, nodes });
  await late.advance(0);
  assert.equal(late.starts(), 0);
  assert.match(late.warned[0], /已停用：启动太晚，游戏主脚本已在页面上/);
  // Another build: off, both builds named
  const other = gatePage({ build: 'ffffffffff', nodes: [...preloads(''), script(vendor), script(lang)] });
  other.add(script(kept));
  assert.equal(other.starts(), 0);
  assert.match(other.warned[0], new RegExp(`已停用：游戏构建 ffffffffff，这版适配的是 ${BUILD}`));
});
// The manager's GM_info of a copy whose header names url to update from: ours on GitHub, or the one Greasy Fork writes
const GF_URL = 'https://update.greasyfork.org/scripts/612345/PokeCatch%20Tools.user.js';
const gmFrom = (url) => ({ scriptMetaStr: `// ==UserScript==\n// @name         PokeCatch Tools\n// @version      6.12.13\n// @downloadURL ${url}\n// @updateURL ${url.replace(/\.user\.js$/, '.meta.js')}\n// ==/UserScript==\n` });
// As browsers that run userscripts themselves may do: every site and frame given it, whatever the header says, or a
// window of the manager's own, in which nothing the page set is seen
test("boot gate: it runs on the game's own page alone, and reads the page's window whatever window the manager gives it", async () => {
  for (const more of [{ site: 'https://example.com' }, { framed: true }]) for (const build of [MADE_FOR, null, 'ffffffffff']) {
    for (const nodes of [[], [scriptNode(GATE_MAIN)], [scriptNode('https://example.com/bundle/app.js')]]) {
      const p = gatePage({ build, nodes, stored: { 'cc-loopsBackup': '{}' }, ...more });
      p.add(scriptNode(GATE_MAIN));
      await p.advance(60 * 60000);
      assert.deepEqual([p.started(), p.notices(), p.warned, p.asks, p.reloads, p.timers.size], [false, [], [], [], [], 0]);
    }
  }
  for (const [build, says] of [[MADE_FOR, null], ['ffffffffff', /游戏更新了/]]) {
    const p = gatePage({ build, standIn: {} });
    p.add(scriptNode(GATE_MAIN));
    await p.advance(0);
    assert.equal(p.started(), !says);
    assert.ok(says ? says.test(p.notices()[0]) : !p.notices().length);
  }
});
test("boot gate: the page's own frames are the ones asked for, even when replaced after the script starts", () => {
  const standIn = {}, p = gatePage({ standIn }), asked = [];
  p.add(scriptNode(GATE_MAIN));
  assert.deepEqual([p.starts(), p.own.__catchCompass, p.own.__pcTools, '__pcTools' in standIn], [1, true, THIS, false]);
  // Poke'Catch Keep Alive may replace them later
  for (const id of [7, 8]) {
    p.own.requestAnimationFrame = (fn) => { asked.push(fn); return id; };
    p.own.cancelAnimationFrame = (n) => asked.push(n);
    p.kit().cancelAnimationFrame(p.kit().requestAnimationFrame('frame'));
  }
  assert.deepEqual(asked, ['frame', 7, 'frame', 8]);
});
// Any other name goes through the manager's stand-in for the window: 10 s instead of 0.6 for 10^8 rounds
test('boot gate: every name of the language the script uses is taken from its window once', () => {
  const taken = new Set(/^ {2}const \{([^}]+)\} = names;$/m.exec(source)[1].split(',').map((s) => s.trim()));
  const code = source.slice(source.indexOf('(function runOnVerifiedBuild')).replace(/^\s*\/\/.*$/gm, '');
  const used = [...vm.runInNewContext('Object.getOwnPropertyNames(globalThis)')].filter((name) => name !== 'console' && new RegExp(`(?<![\\w$.'"-])${name}(?=[.(]|\\?\\.)|(?:new|instanceof) ${name}\\b`).test(code));
  assert.ok(used.includes('Math'));
  assert.deepEqual(used.filter((name) => !taken.has(name)), []);
});
test("build check: beside the page on Firefox with Tampermonkey, where the game's service worker answered with its kept copy, the page is loaded once more past the worker, before the game starts or from its title screen; not again within 5 s, nor under another manager, offline, without the worker or past the title screen", async () => {
  const gm = { scriptHandler: 'Tampermonkey', version: '5.5.1', script: { version: THIS }, scriptMetaStr: '' };
  const beside = { build: null, beside: true, worker: true, gm }, off = (p) => [p.reloads.length, p.started()];
  const first = gatePage(beside);
  assert.deepEqual([first.reloads, first.notices(), first.timers.size], [[[true]], [], 0]);
  // The page it asked for, come from the network: in the page, it starts and loads nothing again. The game reloaded
  // right after comes from the worker: once more
  const fresh = gatePage({ gm, tab: Object.fromEntries(first.session) });
  fresh.add(scriptNode(GATE_MAIN));
  assert.deepEqual([fresh.reloads.length, fresh.starts(), fresh.notices()], [0, 1, []]);
  assert.equal(gatePage({ ...beside, tab: Object.fromEntries(fresh.session) }).reloads.length, 1);
  // Beside the page all the same: no loop, the notice says what to do
  for (const worker of [true, false]) {
    const stuck = gatePage({ ...beside, worker, tab: Object.fromEntries(first.session), ua: 'Firefox/162.0' });
    stuck.add(scriptNode(GATE_MAIN));
    stuck.runs();
    await stuck.advance(0);
    assert.deepEqual(off(stuck), [0, false]);
    assert.match(stuck.notices()[0], /^PokeCatch 工具箱这次没有启动：Tampermonkey 没能把它放进游戏页面/);
  }
  // Nor a loop with the computer's clock set back since the browser started
  const back = gatePage({ ...beside, behind: 60000 });
  assert.deepEqual([back, gatePage({ ...beside, behind: 60000, tab: Object.fromEntries(back.session) })].map((p) => p.reloads.length), [1, 0]);
  // The next visit in the same tab: once more, from 5 seconds on
  assert.equal(gatePage({ ...beside, tab: { 'cc-fresh': String(GATE_AT - 4999) } }).reloads.length, 0);
  assert.equal(gatePage({ ...beside, tab: { 'cc-fresh': String(GATE_AT - 5000) } }).reloads.length, 1);
  // The game's main script is in: at the title screen it still is; past it, launching or in play, or over the game's word
  // on a wiped save it is not, nor on the page it asked for, however long that took to load
  const nodes = [scriptNode(GATE_MAIN)], titled = ['launching', 'titled'], slow = { tab: { 'cc-fresh': String(GATE_AT - 35000) }, age: 34990 };
  for (const [more, times] of [[{}, 1], [{ body: titled }, 1], [{ body: ['launching'] }, 0], [{ ran: true }, 0], [{ body: titled, wiped: true }, 0], [slow, 0]]) {
    const p = gatePage({ ...beside, nodes, ...more });
    await p.advance(0);
    p.runs();
    await p.advance(0);
    assert.deepEqual([...off(p), p.notices().length], [times, false, 1 - times], JSON.stringify(more));
  }
  for (const other of [{ gm: { ...gm, scriptHandler: 'Violentmonkey' } }, { gm: null }, { online: false }, { worker: false }]) {
    assert.deepEqual(off(gatePage({ ...beside, ...other })), [0, false], JSON.stringify(other));
  }
  // In the page itself, as on Chrome, whatever answered; there, the next visit may ask again, the main script in or not
  assert.equal(gatePage({ worker: true, gm }).reloads.length, 0);
  for (const first of [[], nodes]) assert.equal(gatePage({ gm, nodes: first, tab: { 'cc-fresh': String(GATE_AT) } }).session.size, 0);
});
test('build check: on Firefox a return 6 seconds after an interrupted reload tries again, but the page it loads never makes a third, however slowly it comes', async () => {
  const beside = { build: null, beside: true, worker: true, gm: { scriptHandler: 'Tampermonkey' } };
  const back = gatePage({ ...beside, tab: { 'cc-fresh': String(GATE_AT - 6000) } });
  assert.deepEqual(back.reloads, [[true]]);
  // Its reload begins 200 ms after the mark but takes 12 s before the manager runs the script, still beside the page.
  // gatePage's clock starts at GATE_AT again; shift the mark back by those 12.2 s.
  const mark = Number(back.session.get('cc-fresh'));
  const again = gatePage({ ...beside, age: 12000, tab: { 'cc-fresh': String(mark - 12200) } });
  again.add(scriptNode(GATE_MAIN));
  again.runs();
  await again.advance(30000);
  assert.deepEqual([again.reloads, again.notices().length], [[], 1]);
});
test("build check: beside the page on Firefox with Violentmonkey, the notice comes up once the game has run without another copy of the script, 3 s later; not while one runs in the page, loads it again or says itself why it is off", async () => {
  const gm = { scriptHandler: 'Violentmonkey', version: '2.50.0', script: { version: THIS }, scriptMetaStr: '' };
  const visit = (more) => gatePage({ build: null, beside: true, worker: true, gm, ua: 'Firefox/162.0', ...more });
  const said = (p) => [p.notices().length, p.warned.length, p.reloads.length, p.started()], NONE = [0, 0, 0, false], OWN = [1, 1, 0, false];
  // Alone: nothing before the game has run, as another copy may still start; a page loaded again before is no other copy
  for (const tab of [{}, { 'cc-fresh': String(GATE_AT - 40) }]) {
    const alone = visit({ tab });
    alone.add(preloadNode(GATE_MAIN));
    alone.add(scriptNode(GATE_MAIN));
    await alone.advance(3600e3);
    assert.deepEqual(said(alone), NONE);
    alone.runs();
    await alone.advance(2999);
    assert.deepEqual(said(alone), NONE);
    await alone.advance(1);
    assert.deepEqual(said(alone), OWN);
    assert.match(alone.notices()[0], /请改用 Tampermonkey，在里面装好并启用插件/);
  }
  // Another copy: in the page, started after this one; Tampermonkey's, loading the page again from its start, or late,
  // while the game goes on in the old page; or with a notice of its own
  const inPage = (p) => { p.page.__catchCompass = true; }, asks = (p) => p.session.set('cc-fresh', String(p.now())), tells = (p) => p.says('Tampermonkey');
  for (const [before, after, shown] of [[inPage, null, 0], [asks, null, 0], [null, asks, 0], [null, tells, 1], [tells, null, 1]]) {
    const p = visit();
    p.add(scriptNode(GATE_MAIN));
    before?.(p);
    p.runs();
    await p.advance(1000);
    after?.(p);
    await p.advance(3600e3);
    assert.deepEqual(said(p), [shown, 0, 0, false], `${before?.name} ${after?.name}`);
  }
  // Started after the game: the same
  for (const [copy, then] of [[true, NONE], [false, OWN]]) {
    const p = visit({ nodes: [scriptNode(GATE_MAIN)], body: ['launching', 'titled'], copy });
    await p.advance(3000);
    assert.deepEqual(said(p), then);
  }
  // Nor does Tampermonkey's load the page again over a copy that runs in it
  const over = visit({ gm: { ...gm, scriptHandler: 'Tampermonkey' }, nodes: [scriptNode(GATE_MAIN)], body: ['launching', 'titled'], copy: true });
  await over.advance(0);
  assert.deepEqual(said(over), NONE);
  // A notice that comes after another copy's takes its place: Tampermonkey's says the more of the two
  const late = visit({ gm: { ...gm, scriptHandler: 'Tampermonkey' }, tab: { 'cc-fresh': String(GATE_AT - 40) } });
  late.says('Violentmonkey');
  late.add(scriptNode(GATE_MAIN));
  late.runs();
  await late.advance(0);
  assert.deepEqual([late.notices().length, /Tampermonkey 没能把它放进游戏页面/.test(late.notices()[0])], [1, true]);
});
test("build check: started after the game's main script has run, the script has the page loaded again, past the worker too, once it is in front, up to three times in a row in a tab before the notice; not on another build, past the title screen or over the game's word on a wiped save", async () => {
  const AGAIN = [[[true]], 0, false], OFF = [[], 1, false], seen = (p) => [p.reloads, p.notices().length, p.started()];
  const late = async (tab, more) => { const p = refusedPage({ build: MADE_FOR, tab, ...more }); await p.advance(0); return p; };
  let tab = {};
  for (let i = 0; i < 3; i++) { const p = await late(tab); assert.deepEqual(seen(p), AGAIN); tab = Object.fromEntries(p.session); }
  assert.deepEqual(seen(await late(tab)), OFF);
  // Behind another tab it waits, however long, for the title screen to be looked at
  for (const [at, then] of [[{}, AGAIN], [tab, OFF]]) {
    const behind = await late(at, { hidden: true });
    await behind.advance(3600e3);
    assert.deepEqual(seen(behind), [[], 0, false]);
    behind.front();
    await behind.advance(0);
    assert.deepEqual(seen(behind), then);
  }
  for (const more of [{ build: 'ffffffffff' }, { build: 'ffffffffff', hidden: true }, { body: ['launching'] }, { body: [], ran: true }, { wiped: true }]) assert.deepEqual(seen(await late({}, more)), OFF, JSON.stringify(more));
  // Started behind another tab while the game launches, and in play by the time the player is back
  const body = ['launching'], back = await late({}, { hidden: true, body });
  body.length = 0;
  back.front();
  await back.advance(0);
  assert.deepEqual(seen(back), OFF);
  // Another copy of the script has the page already: nothing, whether the game has run or not
  for (const ran of [true, false]) assert.deepEqual(seen(await late({}, { copy: true, ran })), [[], 0, false]);
});
test("build check: started with the game's main script in the page but not run yet, the script starts; its load tells whether the game's modules were caught, and if not the page is loaded again", async () => {
  for (const [caught, hidden, reloads] of [[true, false, 0], [false, false, 1], [false, true, 0]]) {
    const main = scriptNode(GATE_MAIN), p = gatePage({ nodes: [main], tab: { 'cc-late': '1' }, hidden });
    assert.deepEqual([p.starts(), p.reloads.length], [1, 0]);
    if (caught) p.kit().inTime();
    main.on.load();
    await p.advance(1000);
    assert.deepEqual([p.starts(), p.reloads.length, p.notices(), p.session.get('cc-late')], [1, reloads, [], caught ? undefined : String(1 + reloads)]);
  }
});
test("build check: a copy from Greasy Fork (the @downloadURL Greasy Fork writes into its header) stays off on another game build too, asking only its own header there, once a day with the panel's check, as Greasy Fork's rules ask, and links to its own address there; one whose header names ours on GitHub asks there as before", async () => {
  const GF = GF_URL, URL0 = 'https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/pokecatch-catch-compass.user.js', head = gmFrom;
  // The panel asked 3 hours ago: the next ask is due in 21
  const p = refusedPage({ gm: head(GF), stored: { 'cc-update': JSON.stringify({ ver: THIS, low: THIS, builds: [MADE_FOR], at: GATE_AT - 3 * 3600e3, ok: true }) }, answers: [null, verHead('99.0.1', THIS, MADE_FOR, 'ffffffffff')] });
  await p.advance(21 * 3600e3 - 1);
  assert.deepEqual([p.asks.length, p.started()], [0, false]);
  assert.deepEqual(p.notices(), ['PokeCatch 工具箱这次没有启动：游戏更新了，这版插件还没适配。新版一般在游戏更新后半小时内发布，过一会儿更新插件，装好后刷新游戏。检查更新×']);
  assert.deepEqual(p.links(), [GF]);
  await p.advance(1);
  assert.deepEqual(p.asks.map((a) => a.url), ['https://update.greasyfork.org/scripts/612345/PokeCatch%20Tools.meta.js']);
  await p.advance(24 * 3600e3 - 1);
  assert.equal(p.asks.length, 1);
  await p.advance(1);
  assert.deepEqual([p.asks.length, p.timers.size, p.notices()], [2, 0, ['PokeCatch 工具箱已核对过这次游戏更新，不用更新插件，刷新游戏就能用。×']]);
  const en = refusedPage({ gm: head(GF), lang: 'en-US' });
  await en.advance(0);
  assert.deepEqual(en.notices(), ['PokeCatch Tools did not start: the game has updated and this version is not checked against it yet. A new version usually follows within half an hour: in a while, update the userscript, then reload the game.Check now×']);
  // Pressed, however often, it says what came of it, and still looks by itself once a day
  const again = refusedPage({ gm: head(GF), answers: [null, verHead(THIS, THIS, MADE_FOR), null] });
  await again.advance(0);
  for (const says of [/刷新游戏。上次查时新版还没出。检查更新×$/, /刷新游戏。没查成。检查更新×$/]) {
    await again.advance(3600e3);
    again.press();
    await again.advance(0);
    assert.match(again.notices()[0], says);
  }
  assert.deepEqual([again.asks.length, again.timers.size], [3, 1]);
  await again.advance(24 * 3600e3 - 1);
  assert.equal(again.asks.length, 3);
  await again.advance(1);
  assert.equal(again.asks.length, 4);
  const gh = refusedPage({ gm: head(URL0) });
  await gh.advance(0);
  assert.equal(gh.asks.length, 1);
  assert.ok(gh.asks[0].url.startsWith(`${URL0}?t=`));
  assert.deepEqual(gh.links(), [URL0]);
});
// The panel's check for a newer version, with what the boot gate hands it on starting it (gatePage): the version it
// finds, the toasts it shows
function updatePanel(opts) {
  const p = gatePage(opts), toasts = [], kept = new Map();
  p.add(scriptNode(GATE_MAIN));
  const block = source.slice(source.indexOf('  // A newer version, as the last ask found it'), source.indexOf('  function mountUI(root) {'));
  // The settings as shown: the version, Check now, why there is none beside the links, and what the manager will ask
  const row = source.slice(source.indexOf('    const nv = newVersion(), blind'), source.indexOf('    els.report.textContent'));
  const t = { updFail: 'fail', updToast: (v) => `toast ${v}`, updUpToDate: (v) => `latest ${v}`, updChip: (v) => `chip ${v}`, updTip: () => '', updLatest: 'latest', updNow: 'now', updAsking: 'asking', updBlind: 'blind', updBarred: 'barred' };
  const settings = `() => { const t = T(), els = { upd: {}, ver: {}, updNow: {}, updAsk: {}, updRow: {}, updWhy: {}, updNotes: {} };\n${row}\nreturn [els.ver.textContent, els.updNow.hidden ? null : els.updNow.textContent, els.updRow.hidden ? null : els.updWhy.textContent, els.updAsk.hidden ? null : els.updAsk.textContent]; }`;
  const api = vm.runInNewContext(`${block}; ({ checkUpdate, newVersion, settings: ${settings} })`, { ...p.kit(), lang: 'en', Date: { now: p.now }, T: () => t, showToast: (s) => toasts.push(s), render() {},
    store: { get: (k, d) => (kept.has(k) ? kept.get(k) : d), set: (k, v) => kept.set(k, v) } });
  return { ...p, ...api, toasts };
}
test("updates: a copy from GitHub reads the header of the script there at most every 6 hours; one from Greasy Fork only its own header there, at most once a day, as Greasy Fork's rules ask, and its update link goes there; Check now asks at once; a newer version whose code is this one's is no news", async () => {
  const URL0 = 'https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/pokecatch-catch-compass.user.js';
  const at = (v) => verHead(v, v, 'eeeeeeeeee');
  const gh = updatePanel({ answers: [at('99.0.1'), at('99.0.2'), null] });
  gh.checkUpdate(); await gh.advance(0);
  assert.deepEqual([gh.asks.length, gh.asks[0].url.startsWith(`${URL0}?t=`)], [1, true]);
  assert.equal(gh.asks[0].anonymous, true);
  assert.deepEqual([gh.newVersion(), gh.toasts], ['99.0.1', ['toast 99.0.1']]);
  assert.equal(gh.kit().INSTALL_URL, URL0);
  await gh.advance(6 * 3600e3 - 1); gh.checkUpdate(); await gh.advance(0);
  assert.equal(gh.asks.length, 1);
  await gh.advance(1); gh.checkUpdate(); await gh.advance(0);
  assert.deepEqual([gh.asks.length, gh.newVersion()], [2, '99.0.2']);
  // A failed ask keeps the version found before, and says so to Check now alone
  gh.checkUpdate(true); await gh.advance(0);
  assert.deepEqual([gh.asks.length, gh.newVersion(), gh.toasts.at(-1)], [3, '99.0.2', 'fail']);
  const gf = updatePanel({ gm: gmFrom(GF_URL), answers: [at('99.0.1'), at('99.0.2'), at('99.0.3')] });
  gf.checkUpdate(); await gf.advance(0);
  assert.deepEqual(gf.asks.map((a) => a.url), ['https://update.greasyfork.org/scripts/612345/PokeCatch%20Tools.meta.js']);
  assert.deepEqual([gf.newVersion(), gf.kit().INSTALL_URL, gf.toasts], ['99.0.1', GF_URL, ['toast 99.0.1']]);
  await gf.advance(24 * 3600e3 - 1); gf.checkUpdate(); await gf.advance(0);
  assert.equal(gf.asks.length, 1);
  gf.checkUpdate(true); await gf.advance(0);
  assert.deepEqual([gf.asks.length, gf.newVersion(), gf.toasts.at(-1)], [2, '99.0.2', 'toast 99.0.2']);
  await gf.advance(24 * 3600e3); gf.checkUpdate(); await gf.advance(0);
  assert.deepEqual([gf.asks.length, gf.newVersion()], [3, '99.0.3']);
  assert.ok(gf.asks.every((a) => a.url.startsWith('https://update.greasyfork.org/')));
  // The settings: the version, Check now, and the links to a newer version
  assert.deepEqual([...gf.settings()], [`${THIS} → 99.0.3`, 'now', '', null]);
  const row = updatePanel({ answers: [at(THIS), null] });
  row.checkUpdate(true);
  assert.deepEqual([...row.settings()], [THIS, 'asking', null, null]);
  await row.advance(0);
  assert.deepEqual([[...row.settings()], row.toasts], [[`${THIS} · latest`, 'now', null, null], [`latest ${THIS}`]]);
  row.checkUpdate(true); await row.advance(0);
  assert.deepEqual([[...row.settings()], row.toasts.at(-1)], [[THIS, 'now', null, null], 'fail']);
  // A manager with no function to ask with: nothing asked, and the settings give the link instead of Check now
  const out = updatePanel({ grants: false });
  out.checkUpdate(); await out.advance(0);
  assert.deepEqual([out.newVersion(), out.toasts, [...out.settings()], out.values.has('cc-update')], [null, [], [THIS, null, 'blind', null], false]);
  // A manager that puts its question to the player first: nothing asked before Check now, beside which the settings say
  // so, nor after a refusal, nor once an ask was let through alone; allowed for good, every 6 hours by itself, a network
  // gone meanwhile or not
  const note = 'When it checks, your userscript manager may ask once whether the script may reach GitHub: choose Always allow';
  const held = updatePanel({ allowed: false, answers: [REFUSED, after(2000, at(THIS)), after(2000, at(THIS)), after(2000, at(THIS)), at(THIS), null, REFUSED] }), later = async () => { await held.advance(6 * 3600e3); held.checkUpdate(); await held.advance(0); };
  await later();
  assert.deepEqual([held.asks.length, [...held.settings()]], [0, [THIS, 'now', null, note]]);
  held.checkUpdate(true); await held.advance(0);
  await later();
  assert.deepEqual([held.asks.length, held.toasts, held.settings()[3]], [1, ['fail'], note]);
  held.checkUpdate(true); await held.advance(4000);
  await later();
  assert.deepEqual([held.asks.length, held.toasts.at(-1), [...held.settings()]], [3, `latest ${THIS}`, [THIS, 'now', null, note]]);
  held.checkUpdate(true); await held.advance(2000);
  assert.deepEqual([held.asks.length, held.toasts.at(-1), [...held.settings()]], [5, `latest ${THIS}`, [`${THIS} · latest`, 'now', null, null]]);
  await later();
  await later();
  assert.deepEqual([held.asks.map((a) => a.timeout), held.settings()[3]], [[60000, 60000, 60000, 60000, 60000, 20000, 20000], note]);
  await later();
  assert.deepEqual([held.asks.length, held.toasts.length], [7, 3]);
  // Only the build moved on: nothing to update to, and the builds it is good on are kept for the next loads
  const same = updatePanel({ answers: [verHead('99.0.1', THIS, MADE_FOR, 'ffffffffff')] });
  same.checkUpdate(true); await same.advance(0);
  assert.deepEqual([same.newVersion(), same.toasts], [null, [`latest ${THIS}`]]);
  assert.deepEqual(JSON.parse(same.values.get('cc-builds')), { v: THIS, builds: [MADE_FOR, 'ffffffffff'] });
});
test('team search: the core plays the runs of each team on their own dice, in parts, the page having its turn whenever one is due; stopped in such a turn, it plays no more', async () => {
  const block = source.slice(source.indexOf('  const BT_PART = '), source.indexOf('  // ---- The battle port')), n = 500, dice = Int32Array.from({ length: n * 4 }, (_, i) => i);
  const search = async (job) => {
    let most = 0, since = 0, turns = 0;
    // A core whose run gives its first Pokémon and its dice back; a turn is due once 60 runs were played
    const btCore = () => ({ runs(team, course, own, k, out, at) { for (let i = 0; i < k; i++) out[at + i * 5] = team[0] + own[i * 4]; most = Math.max(most, since += k); } });
    const { btCorePlay } = vm.runInNewContext(`${block}\n({ btCorePlay })`, { btCore, btDue: () => since >= 60, btYield: async () => { since = 0; if (++turns === 3 && job.stops) job.stop = true; } });
    const out = await btCorePlay(job, { K: {}, box: [10000, 20000], course: {}, core: null }, [[0], [1]], dice, n);
    return { out, most, turns };
  };
  const { out, most, turns } = await search({ runs: 0 });
  assert.deepEqual([out.length, out[0], out[499 * 5], out[500 * 5], out[999 * 5]], [5000, 10000, 10000 + 499 * 4, 20000, 20000 + 499 * 4]);
  assert.ok(most < 90 && turns > 10, `${most} runs without a turn, ${turns} turns`);
  const job = { runs: 0, stops: true };
  await assert.rejects(search(job), /stopped/);
  assert.equal(job.runs, 180);
});
// Read as code, each block left out of the userscript must be a comment: with a sign no code may hold in its place, the
// part no longer compiles. Within a string or a template, where the line would be missed, it still does
test('build: the userscript is what src/ holds, less comments, with both licences whole', () => {
  const lines = built.split('\n');
  let at = 0;
  for (const [i, [name, text]] of parts.entries()) {
    const own = text.split('\n').slice(0, -1), gone = own.map((l) => l !== lines[at] || !++at);
    const compile = (t) => new vm.Script(i === 0 ? t + parts.at(-1)[1] : i === parts.length - 1 ? parts[0][1] + t : `(function () {${t}\n})`);
    compile(text);
    for (let a = gone.indexOf(true), b; a >= 0; a = gone.indexOf(true, b)) {
      b = gone.indexOf(false, a);
      if (b < 0) b = own.length;
      assert.throws(() => compile([...own.slice(0, a), '@', ...own.slice(b), ''].join('\n')), SyntaxError, `src/${name}:${a + 1} is no comment, or the userscript is older than src/: run node build.mjs`);
    }
  }
  assert.equal(at, lines.length - 1, 'src/ changed since: run node build.mjs');
  const file = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'), said = (s) => s.replace(/^ *\/\/ ?/gm, '').split(/\s+/).filter(Boolean).join(' ');
  const ofl = file('licenses/fonts/jersey-OFL.txt'), all = said(built);
  for (const text of [file('LICENSE'), ofl.slice(ofl.indexOf('PREAMBLE'))]) assert.ok(all.includes(said(text)), text.slice(0, 30));
});
// Copies installed run on every build of the @builds line, so a release may only take over the line of the one before it
// when its code is the same
test('build: a release takes over the builds of the one before only with the same code', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cc-build-')), boot = (v, line, build) => `// @version      ${v}\n// @builds       ${line}\n  const BUILD = '${build}';\n  const VERSION = '${v}';\n`;
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const build = (...args) => { try { execFileSync(process.execPath, ['build.mjs', ...args], { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] }); return null; } catch (e) { return String(e.stderr); } };
  const line = () => /@builds +(.+)/.exec(readFileSync(join(dir, 'pokecatch-catch-compass.user.js'), 'utf8'))[1];
  const part = (text) => writeFileSync(join(dir, 'src/100-part.js'), text), release = (v) => { git('add', '-A'); git('commit', '-qm', v); git('tag', `v${v}`); };
  try {
    mkdirSync(join(dir, 'src'));
    copyFileSync(new URL('../build.mjs', import.meta.url), join(dir, 'build.mjs'));
    writeFileSync(join(dir, 'src/000-boot.js'), boot('1.0.0', '1.0.0 aaaaaaaaaa', 'aaaaaaaaaa'));
    part('one\n'); git('init', '-q'); build(); release('1.0.0');
    assert.equal(build('--version', '1.0.1', '--build', 'bbbbbbbbbb'), null);
    assert.equal(line(), '1.0.0 aaaaaaaaaa bbbbbbbbbb');
    release('1.0.1');
    part('two\n'); build('--version', '1.0.2', '--build', 'cccccccccc');
    assert.equal(line(), '1.0.2 cccccccccc');
    part('  // said in a comment\none\n'); build('--version', '1.0.2', '--build', 'cccccccccc');   // changed back before its release, but for a comment
    assert.equal(line(), '1.0.0 aaaaaaaaaa bbbbbbbbbb cccccccccc');
    assert.equal(build('--check'), null);
    // The code changed with the line left as it was: no copy may take it for the same
    part('three\n'); build();
    assert.match(build('--check'), /has changed since/);
    release('1.0.2'); git('tag', '-d', 'v1.0.2');
    assert.match(build('--version', '1.0.3'), /git fetch --tags/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
// Greasy Fork refuses a version whose @name or @description, in any language, runs past 100 or 500 characters, or whose
// code passes 2 MB (in characters): synced from GitHub, the copies installed from there would stay on the last one taken
test("greasy fork: every @name and @description fits Greasy Fork's limits, and the script its size limit", () => {
  const head = source.slice(0, source.indexOf('// ==/UserScript=='));
  const keys = [...head.matchAll(/^\/\/ @(name|description)(?::[\w-]+)? +(.+)$/gm)];
  assert.ok(keys.length >= 4);
  for (const [line, key, value] of keys) assert.ok([...value].length <= { name: 100, description: 500 }[key], line.slice(0, 40));
  assert.ok(built.length <= 2 * 1024 * 1024);
});
// The Underground on a fake game, the game's simulate faked; every wall roll draws money or a geode of the given tier
// alike. Each simulation yields a turn to the page in between. The game is linked to an account and, as before the solo
// game, the server seeds its expeditions; seeded: the solo game (CONFIG.SOLO), which seeds them itself.
function ugGame({ simulate, geode = 0, mons = [], ug = {}, under = {}, dex = {}, stored = {}, holdsOne = () => false, beingOf = (m) => m.uid, mega = false, dayKey = () => 'd1', seeded = false, mods = {} }) {
  const g = game({ stored: { 'pokecatch-cloud-user': 'test', ...stored }, more: () => ({ Underground: { dayKey, themeOf: (key) => ({ key }), arceusOut: () => false, progress: () => null, simulate, wallMs: (rank) => 45e3 * [1.8, 1.8, 1.2, 1][rank] }, ...(mega ? { Mega: { open: () => true } } : {}), ...mods }) });
  Object.assign(g.ns.Game, { statsOf: (mon) => ({ hp: mon.power }), can: () => null, holdsOne, beingOf, DEX: dex, getMon: (uid) => g.state.mons.find((m) => m.uid === uid) || null });
  Object.assign(g.ns.CONFIG, { UNDERGROUND: {
    OPEN_BADGE: 'Forêt', PER_DAY: 2, PER_BOUGHT: [1, 1, 0], SLOTS: 1, SLOT_BUY: [150, 500, 1000], STEP_MS: 2800, GUARD_EVERY: 0, FLOORS: 1000, FLOOR_EXTRA: 0.83, WALL_SLOW: [1.8, 1.8, 1.2, 1],
    START_FLOORS: [], START_BONUS: {}, MILESTONES: [], GEODE_UP: [], GEM_PRICE: [100, 170, 340, 1000, 5000], THEMES: [{ key: 'volcanic', name: 'Volcaniques', types: [] }],
    LOOT: { BANDS: [1], FIGHT: [100], MONEY: [100], SHARDS: [1], GUARD_SHARDS: [1], GUARD_MULT: 3, WALL_ROLLS: 1, GUARD_ROLLS: 0, PLATE_THEME: 4,
      ITEMS: [{ id: 'money', kind: 'money', w: [1] }, { id: `geode${geode}`, kind: 'geode', tier: geode, w: [1] }], PLATES: {}, FOSSILS: {}, GEODES: [] },
    ...ug,
  } });
  g.state.under = { day: 'd1', sent: 0, used: {}, slots: [], next: {}, n: 0, best: 25, ...under };
  g.ns.CONFIG.SOLO = seeded;
  g.state.mons.push(...mons);
  return g;
}
// Works out what to send, as the button does
async function ugTeamsOf(g) {
  let out = null;
  g.run('ugFindTeams(ugState(), { done: 0, total: 0, stop: false }).then((r) => (ugBest = r))').then((r) => { out = r; });
  for (let i = 0; i < 5000 && !out; i++) {
    await new Promise((resolve) => setImmediate(resolve));
    for (const [id, t] of [...g.timers]) { g.timers.delete(id); t.fn(); }
  }
  assert.ok(out, 'the teams were worked out');
  return out;
}
// A team gets as deep as what each of its Pokémon gets alone in that tunnel, added up
const ugDepths = (deep) => async (team, theme) => ({ floors: team.reduce((sum, m) => sum + deep[m.uid][theme.key], 0) });
const ugMon = (uid, power) => ({ uid, id: 1, power });
const ugUids = (team) => Array.from(team.mons, (m) => m.uid).sort();
// The plan's bays as [bay, tunnel, kept its tunnel's top (0) or chose among the Pokémon the others leave (null), team, floors]
const ugSent = (plan) => Array.from(plan.steps, (x) => [x.bay, x.th, x.k, ugUids(x), x.floors]);
const UG_TWO = [{ key: 'volcanic', name: 'Volcaniques', types: [] }, { key: 'flooded', name: 'Inondées', types: [] }];
test('underground teams: each bay sends the three going deepest in its next tunnel in the simulation, not the strongest on paper', async () => {
  // The highest stats are "paper"'s, but it gets nowhere; the a's dig Volcanic, the c's Flooded, the b's some of both
  const deep = { paper: { volcanic: 0, flooded: 0 } };
  for (const i of [1, 2, 3]) Object.assign(deep, { [`a${i}`]: { volcanic: 30, flooded: 5 }, [`b${i}`]: { volcanic: 10, flooded: 10 }, [`c${i}`]: { volcanic: 3, flooded: 20 } });
  const g = ugGame({ simulate: ugDepths(deep), ug: { THEMES: UG_TWO }, under: { extra: 1, next: { 0: 'volcanic', 1: 'flooded' } },
    mons: [ugMon('paper', 999), ...[1, 2, 3].flatMap((i) => [ugMon(`a${i}`, 300), ugMon(`b${i}`, 200), ugMon(`c${i}`, 100)])] });
  const out = await ugTeamsOf(g);
  assert.deepEqual(ugSent(out.plan), [[0, 'volcanic', 0, ['a1', 'a2', 'a3'], 90], [1, 'flooded', 0, ['c1', 'c2', 'c3'], 60]]);
});
// The Underground's runs in the battle port (btEngine().ugSim) are held to the game's simulate: the first runs of a page,
// and one in UG_ENG_EVERY after, are played both ways and the game's run taken, so a port that tells a run apart from
// the game's, or fails, is turned off before its floors can reach the plan.
test("underground teams: the port of the game's simulate is held to it, so one that runs apart from it, or fails, is turned off and the plan stays the game's", async () => {
  const deep = {};
  for (const i of [1, 2, 3]) Object.assign(deep, { [`a${i}`]: { volcanic: 30, flooded: 5 }, [`b${i}`]: { volcanic: 10, flooded: 10 }, [`c${i}`]: { volcanic: 3, flooded: 20 } });
  const plan = async (port) => {
    const g = ugGame({ simulate: ugDepths(deep), ug: { THEMES: UG_TWO }, under: { extra: 1, next: { 0: 'volcanic', 1: 'flooded' } },
      mons: [1, 2, 3].flatMap((i) => [ugMon(`a${i}`, 300), ugMon(`b${i}`, 200), ugMon(`c${i}`, 100)]) });
    if (port) g.run(`btEng = { ugSim: ${port} }`);
    const out = await ugTeamsOf(g);
    return { sent: JSON.stringify(ugSent(out.plan)), on: g.run('ugEngOn') };
  };
  const game = await plan(null);
  assert.equal(game.sent, JSON.stringify([[0, 'volcanic', 0, ['a1', 'a2', 'a3'], 90], [1, 'flooded', 0, ['c1', 'c2', 'c3'], 60]]));
  // One playing as the game's stays on; one with the tunnels swapped, or failing, is turned off
  const depths = (swap) => `(team, theme) => ({ floors: team.reduce((sum, m) => sum + ${JSON.stringify(deep)}[m.uid][${swap ? "theme.key === 'volcanic' ? 'flooded' : 'volcanic'" : 'theme.key'}], 0) })`;
  assert.deepEqual(await plan(depths(false)), { sent: game.sent, on: true });
  assert.deepEqual(await plan(depths(true)), { sent: game.sent, on: false });
  assert.deepEqual(await plan('() => { throw new Error("port"); }'), { sent: game.sent, on: false });
});
// A run the two end apart on once is no proof: the browser has the game draw a speed tie of its own again, once a page,
// and the save moves on under what a search's runs share.
test('underground teams: a run its port ends apart from the game on is played again, so one the game plays another way once, or a save that changed under the search, does not turn the port off', async () => {
  const mons = [1, 2, 3, 4].map((i) => ugMon(`a${i}`, 300 - i)), deep = Object.fromEntries(mons.map((m, i) => [m.uid, { volcanic: 30 - i }])), themes = [UG_TWO[0]];
  const depth = ugDepths(deep), port = `(team) => ({ floors: team.reduce((sum, m) => sum + ${JSON.stringify(deep)}[m.uid].volcanic, 0) })`;
  const sent = [[0, 'volcanic', 0, ['a1', 'a2', 'a3'], 87]];
  // The game's third run goes another way, the same run played again as the port's
  let plays = 0;
  const once = ugGame({ simulate: async (team, theme) => { const r = await depth(team, theme); return ++plays === 3 ? { floors: r.floors - 1 } : r; }, ug: { THEMES: themes }, under: { next: { 0: 'volcanic' } }, mons });
  once.run(`btEng = { ugSim: ${port} }`);
  assert.deepEqual(ugSent((await ugTeamsOf(once)).plan), sent);
  assert.deepEqual([once.run('ugEngOn'), once.run('faults.length'), plays > 3], [true, 0, true]);
  // The loot holds the plates still to find: one is found while the search is on, which the port's runs share from before
  let runs = 0;
  const moved = ugGame({ simulate: async (team, theme) => { if (++runs === 3) moved.state.plates = 1; return { ...(await depth(team, theme)), plates: moved.state.plates || 0 }; }, ug: { THEMES: themes }, under: { next: { 0: 'volcanic' } }, mons });
  moved.run(`btEng = { ugSim: (team, theme, start, n, job) => ({ ...(${port})(team), plates: (job.plates ??= NS.Game.S.plates || 0) }) }`);
  assert.deepEqual(ugSent((await ugTeamsOf(moved)).plan), sent);
  assert.deepEqual([moved.run('ugEngOn'), moved.run('faults.length')], [true, 0]);
});
test("underground teams: no three the game's team picker keeps from going together is played, two plain ones of a kind or Zekrom with Black Kyurem", async () => {
  // Black Kyurem (64601) and Zekrom (644) go deepest, then two plain Dragonite (149) and a shiny one. As the game's
  // holdsOne has it, Zekrom never goes with Black Kyurem, and a team holds one plain Dragonite and a shiny one besides.
  const apart = [[643, [646, 64602]], [644, [646, 64601]]], being = (m) => `${m.shiny ? 'shiny' : 'mon'}:${m.id}`;
  const mons = [['bk', 64601, 50], ['zk', 644, 40], ['d1', 149, 30], ['d2', 149, 30], ['sh', 149, 25, true], ['w', 1, 5]].map(([uid, id, floors, shiny], i) => ({ uid, id, power: 600 - i * 10, shiny: !!shiny, floors }));
  const byUid = new Map(mons.map((m) => [m.uid, m])), plays = [];
  const holdsOne = (uids, m) => Array.from(uids, (u) => byUid.get(u)).some((o) => being(o) === being(m) || apart.some(([a, list]) => (o.id === a && list.includes(m.id)) || (m.id === a && list.includes(o.id))));
  const g = ugGame({ simulate: async (team) => { plays.push(team.map((m) => m.uid)); return { floors: team.reduce((sum, m) => sum + m.floors, 0) }; }, holdsOne, beingOf: being, mons, under: { next: { 0: 'volcanic' } } });
  const out = await ugTeamsOf(g);
  assert.deepEqual([ugUids(out.plan.steps[0]), out.plan.steps[0].floors], [['bk', 'd1', 'sh'], 105]);
  assert.ok(plays.length > 0 && plays.every((t) => !(t.includes('bk') && t.includes('zk')) && !(t.includes('d1') && t.includes('d2'))));
});
test('underground teams: with more strong Mega Pokémon than a search weighs, of which a team holds one, each bay still sends one with two others, however far those are behind', async () => {
  // Twelve Mega Pokémon, and four others with a ninth of their stats, as in a box where only the Mega ones were trained
  const mons = [...Array.from({ length: 12 }, (_, i) => ({ uid: `m${i}`, id: 71501 + i, power: 900 - i, floors: 40 - i })), ...[1, 2, 3, 4].map((i) => ({ uid: `w${i}`, id: i, power: 100, floors: i }))];
  const being = (m) => (m.id > 70000 ? 'mega' : `mon:${m.id}`), byUid = new Map(mons.map((m) => [m.uid, m])), holdsOne = (uids, m) => Array.from(uids, (u) => byUid.get(u)).some((o) => being(o) === being(m));
  const plan = (box) => ugTeamsOf(ugGame({ simulate: async (team) => ({ floors: team.reduce((sum, m) => sum + m.floors, 0) }), holdsOne, beingOf: being, mons: box, ug: { THEMES: UG_TWO }, under: { extra: 1, next: { 0: 'volcanic', 1: 'flooded' } } }));
  assert.deepEqual(Array.from((await plan(mons)).plan.steps, (x) => [x.mons && ugUids(x), x.floors]), [[['m0', 'w3', 'w4'], 47], [['m1', 'w1', 'w2'], 42]]);
  // Of the Mega ones and one other no team can be made, which is said as for a box of two
  const few = await plan(mons.slice(0, 13));
  assert.deepEqual([few.plan, few.pool], [null, 2]);
});
test('underground teams: a Pokémon another of its kind matches or beats in level and every stat is never played while that one is free; a bay choosing among the Pokémon another bay leaves takes it once that one is sent', async () => {
  // x2 is a copy of x and y2 a weaker y; a team holds one of a kind, as the game's holdsOne has it. Each gets as deep
  // in either tunnel: bay 0, to Volcanic, sends x, y and z, bay 1, to Flooded, the deepest three of the rest.
  const mons = [['x', 10, 300, 30], ['x2', 10, 300, 30], ['y', 11, 290, 20], ['y2', 11, 100, 8], ['z', 12, 280, 10], ['w', 13, 200, 5], ['v', 14, 190, 4]]
    .map(([uid, id, power, floors]) => ({ uid, id, power, level: 50, floors }));
  const byUid = new Map(mons.map((m) => [m.uid, m])), plays = [];
  const holdsOne = (uids, m) => Array.from(uids, (u) => byUid.get(u)).some((o) => o.id === m.id);
  const g = ugGame({ simulate: async (team) => { plays.push(team.map((m) => m.uid)); return { floors: team.reduce((sum, m) => sum + m.floors, 0) }; }, holdsOne, beingOf: (m) => m.id, mons,
    ug: { THEMES: UG_TWO }, under: { extra: 1, next: { 0: 'volcanic', 1: 'flooded' } } });
  const out = await ugTeamsOf(g);
  assert.deepEqual(Array.from(out.plan.steps, (x) => [x.k, ugUids(x), x.floors]), [[0, ['x', 'y', 'z'], 60], [null, ['w', 'x2', 'y2'], 43]]);
  assert.ok(plays.every((t) => !(t.includes('x2') && (t.includes('y') || t.includes('z'))) && !(t.includes('y2') && (t.includes('x') || t.includes('z')))));
});
test('underground teams: Pokémon on a Candy Factory run are recommended as usual, faded with why on hover, and their bay sends them once the run ends', async () => {
  // Dialga and Ho-Oh go deepest but are on a Candy Factory run, with Reshiram, which went underground earlier today.
  // Bay 0 is free and goes to Volcanic next.
  const mons = [['dialga', 483, 10], ['hooh', 250, 10], ['reshiram', 643, 10], ['w1', 1, 3], ['w2', 2, 2], ['w3', 3, 1]].map(([uid, id, floors]) => ({ uid, id, power: 100 * floors, floors }));
  const g = ugGame({ simulate: async (team) => ({ floors: team.reduce((sum, m) => sum + m.floors, 0) }), mons, under: { used: { reshiram: 1 }, next: { 0: 'volcanic' } } });
  g.state.candy = { run: { mons: ['dialga', 'hooh', 'reshiram'].map((src) => ({ uid: `c:${src}`, src })) } };
  g.state.eventTeams = {};
  g.ns.Game.eventTeam = (key) => (g.state.eventTeams[key] ||= []);
  g.document.querySelector = () => null;
  // What to send takes them as they will go once the run ends; Reshiram, gone today, is left
  const out = await ugTeamsOf(g);
  assert.deepEqual(ugSent(out.plan), [[0, 'volcanic', 0, ['dialga', 'hooh', 'w1'], 23]]);
  // While the run lasts they show faded, why on hover: the bay does not send now, and its Apply waits, saying why
  // (working it out again would find them again)
  g.run(source.slice(source.indexOf('  function ugOut('), source.indexOf('  // A team as tiles')));
  const why = () => ['dialga', 'hooh', 'w1'].map((uid) => g.run(`ugOut(ugState(), NS.Game.getMon('${uid}'), ugCandy())`));
  const goNow = () => Array.from(g.run('(() => { const st = ugState(); return ugGoNow(st, ugBays(st), ugLive(st)).map((x) => x.bay); })()'));
  const candy = g.run('T().ugOutCandy');
  assert.deepEqual(why(), [candy, candy, '']);
  assert.deepEqual(goNow(), []);
  assert.equal(g.run('ugApply(0)'), false);
  g.run(`${escSource}\nconst doneHTML = (s) => s;\n${ugApplySource}`);
  assert.deepEqual(Array.from(g.run('ugApplyHTML(ugState(), ugLive(ugState()).by.get(0), false)')), [`<button type="button" class="cc-radd" disabled title="${candy}">${g.run('T().btApply')}</button>`, '']);
  // The run ends: the same plan sends them now, and Apply puts them in
  g.state.candy.run = null;
  assert.deepEqual(why(), ['', '', '']);
  assert.deepEqual(goNow(), [0]);
  assert.equal(g.run('ugApply(0)'), true);
  assert.deepEqual(Array.from(g.state.eventTeams['under:0']).sort(), ['dialga', 'hooh', 'w1']);
});
test('underground teams: three that go deep only together are found when alone each falls to the same guard', async () => {
  // Alone every Pokémon falls on floor 9; together a three gets 30 floors deeper for each part of the tunnel it covers.
  // The six strongest cover one part, the two weakest the others: only one of the six with both of those covers all.
  const parts = ['a', 'a', 'a', 'a', 'a', 'a', 'b', 'c'];
  const mons = parts.map((part, i) => ({ uid: `x${i + 1}`, id: 1, power: 900 - 10 * i, part }));
  const g = ugGame({ simulate: async (team) => ({ floors: team.length === 1 ? 9 : 10 + 30 * new Set(team.map((m) => m.part)).size }), mons, under: { next: { 0: 'volcanic' } } });
  const [first] = (await ugTeamsOf(g)).plan.steps;
  assert.equal(first.floors, 100);
  assert.deepEqual(Array.from(first.mons, (m) => m.part).sort(), ['a', 'b', 'c']);
});
test("underground teams: a team starts deeper when the start floor's bonus brings more there on average, and from floor 1 when it falls on the floor it would start on", async () => {
  // From floor 1 the strong three get 10 floors deep and any other team 3; started at floor 25 the strong three get to 32
  // while the others fall on floor 25. Every wall roll finds a legendary geode half the time, and floor 25's bonus
  // doubles each roll: 5 on average from floor 1 to 10, 8 from floor 25 to 32. Either tunnel alike: bay 0 goes to
  // Volcanic, bay 1 to Flooded with the weak three bay 0 leaves.
  const g = ugGame({
    simulate: async (team, _theme, start) => ({ floors: team.every((m) => m.uid.startsWith('strong')) ? (start > 1 ? 32 : 10) : (start > 1 ? start - 1 : 3) }),
    geode: 3, ug: { THEMES: UG_TWO, START_FLOORS: [25], START_BONUS: { 25: 2 } }, under: { extra: 1, next: { 0: 'volcanic', 1: 'flooded' } },
    mons: [1, 2, 3].flatMap((i) => [ugMon(`strong${i}`, 900), ugMon(`weak${i}`, 300)]),
  });
  const { plan } = await ugTeamsOf(g);
  assert.deepEqual(Array.from(plan.steps, (x) => [ugUids(x), x.start, x.floors]), [[['strong1', 'strong2', 'strong3'], 25, 32], [['weak1', 'weak2', 'weak3'], 1, 3]]);
});
test('underground teams: the start floor and the order go by what a run brings, a legendary geode counting 1000 shards on its gem: a deeper start for a hair more of them but far fewer geodes gives way', async () => {
  // Floors 1–24 roll money or a common geode alike, from floor 25 a legendary geode now and then too (0.1 to 1 and 1);
  // floor 25's start bonus makes each roll 1.5 draws. A common geode counts 100, a legendary one 1000 and 1000 more.
  // The a's get to floor 32 from either start: 0.57 legendary geodes from 25 against 0.38 from floor 1, but 5.7 common
  // ones against 15.8: 1714 against 2343, so floor 1. The b's get to 24 from floor 1 and to 34 from 25: 0.71 legendary
  // geodes from 25 against none outweigh the 4.9 common ones fewer: 2143 against 1200, so floor 25. The a's bring more,
  // so they are the top of either tunnel, which bay 0 sends to Volcanic, though the b's go deeper and bring more
  // legendary geodes; bay 1 sends the b's to Flooded.
  const g = ugGame({
    simulate: async (team, _theme, start) => {
      const all = (k) => team.every((m) => m.uid.startsWith(k));
      return { floors: all('a') ? 32 : all('b') ? (start > 1 ? 34 : 24) : (start > 1 ? start - 1 : 3) };
    },
    ug: { THEMES: UG_TWO, START_FLOORS: [25], START_BONUS: { 25: 1.5 } }, under: { extra: 1, next: { 0: 'volcanic', 1: 'flooded' } },
    mons: [1, 2, 3].flatMap((i) => [ugMon(`a${i}`, 900), ugMon(`b${i}`, 300)]),
  });
  Object.assign(g.ns.CONFIG.UNDERGROUND.LOOT, { BANDS: [1, 25], FIGHT: [100, 100], MONEY: [100, 100], SHARDS: [1, 1], GUARD_SHARDS: [1, 1],
    ITEMS: [{ id: 'money', kind: 'money', w: [1, 1] }, { id: 'geode0', kind: 'geode', tier: 0, w: [1, 1] }, { id: 'geode3', kind: 'geode', tier: 3, w: [0, 0.1] }] });
  const { plan } = await ugTeamsOf(g);
  assert.deepEqual(Array.from(plan.steps, (x) => [ugUids(x), x.start, x.floors]), [[['a1', 'a2', 'a3'], 1, 32], [['b1', 'b2', 'b3'], 25, 34]]);
});
test('underground average loot: LOOT_MULT adds draws by chance, and the Mega Geode drops only while Mega Evolution is open', () => {
  // Each wall roll draws money or a geode alike, and again 20% of the time (LOOT_MULT 1.2): 0.6 geodes a floor
  const ug = { LOOT_MULT: 1.2 };
  const shut = ugGame({ simulate: async () => ({ floors: 0 }), ug });
  shut.ns.CONFIG.UNDERGROUND.LOOT.ITEMS.push({ id: 'geode4', kind: 'geode', tier: 4, w: [1] });
  const at = (g) => JSON.parse(g.run('JSON.stringify(ugExpect(1).tiers[9].map((x) => Math.round(x * 100) / 100))'));
  assert.deepEqual(at(shut), [6, 0, 0, 0, 0]);
  const open = ugGame({ simulate: async () => ({ floors: 0 }), ug, mega: true });
  open.ns.CONFIG.UNDERGROUND.LOOT.ITEMS.push({ id: 'geode4', kind: 'geode', tier: 4, w: [1] });
  assert.deepEqual(at(open), [4, 0, 0, 0, 4]);
  assert.equal(Math.round(open.run('ugExpect(1).legend[9]') * 100) / 100, 4);
});
// The plan's bays as [bay, tunnel, kept its tunnel's top (0) or chose among the Pokémon the others leave (null)]
const ugSteps = (plan) => Array.from(plan.steps, (x) => [x.bay, x.th, x.k]);
test("underground plan: each free bay sends a team for its next tunnel, no Pokémon sent twice, the most floors in all", async () => {
  // "star" goes deepest in both tunnels, so both tunnels' tops have it and bring as much: bay 0, first, sends Volcanic's
  // (star, v1 and v2), and Flooded's bay the deepest three the plan leaves there, f1, f2 and x1
  const deep = { star: { volcanic: 50, flooded: 50 } };
  for (const i of [1, 2]) Object.assign(deep, { [`v${i}`]: { volcanic: 20, flooded: 10 }, [`f${i}`]: { volcanic: 1, flooded: 20 } });
  for (const i of [1, 2, 3]) deep[`x${i}`] = { volcanic: 5, flooded: 5 };
  const g = ugGame({ simulate: ugDepths(deep), ug: { THEMES: UG_TWO }, under: { extra: 1, next: { 0: 'volcanic', 1: 'flooded' } }, mons: Object.keys(deep).map((uid, i) => ugMon(uid, 100 - i)) });
  const out = await ugTeamsOf(g);
  assert.deepEqual(ugSent(out.plan), [[0, 'volcanic', 0, ['star', 'v1', 'v2'], 90], [1, 'flooded', null, ['f1', 'f2', 'x1'], 45]]);
});
test("underground search: only the tunnels the plan's bays go to next are played, and with none known nothing is", async () => {
  const deep = { star: { volcanic: 50, flooded: 50, dark: 50 } };
  for (const i of [1, 2]) Object.assign(deep, { [`v${i}`]: { volcanic: 20, flooded: 10, dark: 1 }, [`f${i}`]: { volcanic: 1, flooded: 20, dark: 10 } });
  for (const i of [1, 2, 3]) deep[`x${i}`] = { volcanic: 5, flooded: 5, dark: 5 };
  const found = async (next) => {
    const plays = [];
    const g = ugGame({ simulate: (team, theme, ...rest) => { plays.push(theme.key); return ugDepths(deep)(team, theme, ...rest); },
      ug: { THEMES: [...UG_TWO, { key: 'dark', name: 'Sombres', types: [] }] }, under: { next }, mons: Object.keys(deep).map((uid, i) => ugMon(uid, 100 - i)) });
    return { out: await ugTeamsOf(g), plays };
  };
  // Bay 0 goes to Flooded next: Flooded alone is played
  const { out, plays } = await found({ 0: 'flooded' });
  assert.deepEqual([...new Set(plays)], ['flooded']);
  assert.deepEqual(ugSent(out.plan), [[0, 'flooded', 0, ['f1', 'f2', 'star'], 90]]);
  // No bay's next tunnel known: nothing is played, and there is nothing to send
  const none = await found({});
  assert.deepEqual([none.plays.length, none.out.plan], [0, null]);
});
test("underground apply: a bay's three go in its team as the game's team picker keeps them, out of any other bay's, and not once one has gone", async () => {
  // As in the test above: bay 0 sends star, v1 and v2, bay 1 f1, f2 and x1. Bay 0's team holds x3 as you left it,
  // bay 1's star and x2.
  const deep = { star: { volcanic: 50, flooded: 50 } };
  for (const i of [1, 2]) Object.assign(deep, { [`v${i}`]: { volcanic: 20, flooded: 10 }, [`f${i}`]: { volcanic: 1, flooded: 20 } });
  for (const i of [1, 2, 3]) deep[`x${i}`] = { volcanic: 5, flooded: 5 };
  const g = ugGame({ simulate: ugDepths(deep), ug: { THEMES: UG_TWO }, under: { extra: 1, next: { 0: 'volcanic', 1: 'flooded' } }, mons: Object.keys(deep).map((uid, i) => ugMon(uid, 100 - i)) });
  g.state.eventTeams = { 'under:0': ['x3'], 'under:1': ['star', 'x2'] };
  g.ns.Game.eventTeam = (key) => (g.state.eventTeams[key] ||= []);
  g.document.querySelector = () => null;
  await ugTeamsOf(g);
  const teams = () => Object.fromEntries(Object.entries(g.state.eventTeams).map(([key, list]) => [key, Array.from(list).sort()]));
  assert.equal(g.run('ugApply(0)'), true);
  assert.deepEqual(teams(), { 'under:0': ['star', 'v1', 'v2'], 'under:1': ['x2'] });
  assert.deepEqual(g.calls, [['save']]);
  assert.equal(g.run('ugHolds(ugPlanOf(ugState()).get(0))'), true);
  // f1 has gone since the plan was worked out: bay 1's team is left as it is, and offered no more
  g.state.under.used = { f1: true };
  assert.equal(g.run('ugApply(1)'), false);
  assert.deepEqual(teams(), { 'under:0': ['star', 'v1', 'v2'], 'under:1': ['x2'] });
  assert.equal(g.run('ugStepOk(ugState(), ugPlanOf(ugState()).get(1))'), false);
});
// A bay's Apply and the line under it as the Underground tab draws them (the done mark stubbed)
const ugApplySource = source.slice(source.indexOf('  function ugApplyHTML('), source.indexOf('  // A team\'s names, each kept whole'));
test('underground apply: away from the Underground screen the start floor is picked once the screen shows, and only then, so a floor picked there after stays', async () => {
  // As above: the strong three go deepest from floor 25, which bay 0, going to Volcanic next, can start from
  const g = ugGame({
    simulate: async (team, _theme, start) => ({ floors: team.every((m) => m.uid.startsWith('strong')) ? (start > 1 ? 32 : 10) : (start > 1 ? start - 1 : 3) }),
    geode: 3, ug: { START_FLOORS: [25], START_BONUS: { 25: 2 } }, under: { next: { 0: 'volcanic' } },
    mons: [1, 2, 3].flatMap((i) => [ugMon(`strong${i}`, 900), ugMon(`weak${i}`, 300)]),
  });
  g.state.eventTeams = {};
  g.ns.Game.eventTeam = (key) => (g.state.eventTeams[key] ||= []);
  let screen = null;
  g.document.querySelector = (sel) => (screen && sel === '#ug-root select[data-ug-from="0"]' ? screen : null);
  g.run('globalThis.Event = class { constructor(type) { this.type = type; } }');
  await ugTeamsOf(g);
  const line = () => {
    if (!g.run('typeof ugApplyHTML === "function"')) g.run(`${escSource}\nconst doneHTML = (s) => s;\n${ugApplySource}`);
    return Array.from(g.run('ugApplyHTML(ugState(), ugLive(ugState()).by.get(0), false)')).join('');
  };
  // Applied on another screen: the team goes in, and its floor is to be picked once the Underground screen shows
  assert.equal(g.run('ugApply(0)'), true);
  assert.deepEqual(Array.from(g.state.eventTeams['under:0']).sort(), ['strong1', 'strong2', 'strong3']);
  g.run('tick()');
  assert.ok(line().startsWith(g.run('T().btApplied')) && line().includes(g.run('T().ugFromSoon(25)')));
  // The screen shows, its picker at floor 1: the next look picks 25 there, which the game's own change keeps
  const changes = [];
  screen = { value: '1', options: [{ value: '1' }, { value: '25' }], dispatchEvent: (e) => { changes.push([e.type, screen.value]); g.values.set('pc-ug-from', JSON.stringify({ 0: +screen.value })); } };
  g.run('tick()');
  assert.deepEqual(changes, [['change', '25']]);
  assert.equal(line(), g.run('T().btApplied'));
  // Floor 1 picked there after stays, with Apply offered again
  screen.value = '1';
  g.values.set('pc-ug-from', JSON.stringify({ 0: 1 }));
  g.run('tick()');
  assert.deepEqual(changes, [['change', '25']]);
  assert.ok(line().includes('data-ug-apply="0"') && line().includes(g.run('T().ugFromPick(25)')));
});
test("underground plan: a bay sent before the other leaves it its team and Apply, never a gone Pokémon; reading never makes a bay's team", async () => {
  // As below: bay 0 sends the s's to Volcanic, bay 1 the f's to Flooded, both now
  const deep = {};
  for (const i of [1, 2, 3]) Object.assign(deep, { [`s${i}`]: { volcanic: 12, flooded: 2, dark: 1 }, [`v${i}`]: { volcanic: 4, flooded: 1, dark: 1 }, [`f${i}`]: { volcanic: 1, flooded: 8, dark: 1 } });
  const g = ugGame({
    simulate: ugDepths(deep),
    ug: { THEMES: [...UG_TWO, { key: 'dark', name: 'Sombres', types: [] }], PER_DAY: 4 }, under: { extra: 1, next: { 0: 'volcanic', 1: 'flooded' } }, mons: Object.keys(deep).map((uid, i) => ugMon(uid, 100 - i)),
  });
  g.state.eventTeams = {};
  g.ns.Game.eventTeam = (key) => (g.state.eventTeams[key] ||= []);
  g.document.querySelector = () => null;
  const out = await ugTeamsOf(g);
  assert.deepEqual(ugSteps(out.plan), [[0, 'volcanic', 0], [1, 'flooded', 0]]);
  const live = () => JSON.parse(g.run('(() => { const x = ugLive(ugState()); return JSON.stringify([x.steps.map((y) => [y.bay, y.th]), x.more, x.since]); })()'));
  const goNow = () => JSON.parse(g.run('(() => { const st = ugState(); return JSON.stringify(ugGoNow(st, ugBays(st), ugLive(st)).map((x) => x.bay)); })()'));
  assert.deepEqual(live(), [[[0, 'volcanic'], [1, 'flooded']], 3, false]);
  assert.deepEqual(goNow(), [0, 1]);
  assert.equal(g.run('ugHolds(ugLive(ugState()).steps[0])'), false);
  assert.deepEqual(Object.keys(g.state.eventTeams), []);
  // Bay 1 goes first, with s1 among its three: bay 0 keeps Volcanic, but its three cannot go
  const slot = (id, bay, theme) => ({ id, bay, theme, start: 0, end: 9e15, mons: [], res: { floors: 1 } });
  Object.assign(g.state.under, { sent: 1, used: { s1: 1, f1: 1, f2: 1 }, slots: [slot('e1', 1, 'flooded')], next: { 0: 'volcanic', 1: 'dark' } });
  assert.deepEqual(live(), [[[0, 'volcanic']], 3, true]);
  assert.deepEqual(goNow(), []);
  assert.equal(g.run('ugApply(0)'), false);
  assert.equal(g.run('ugApply(1)'), false);
  assert.deepEqual(Object.keys(g.state.eventTeams), []);
  // It went with the f's alone: bay 0's three go now, and Apply puts them in bay 0 alone
  g.state.under.used = { f1: 1, f2: 1, f3: 1 };
  assert.deepEqual(goNow(), [0]);
  assert.equal(g.run('ugApply(1)'), false);
  assert.equal(g.run('ugApply(0)'), true);
  assert.deepEqual(Object.fromEntries(Object.entries(g.state.eventTeams).map(([key, list]) => [key, Array.from(list).sort()])), { 'under:0': ['s1', 's2', 's3'] });
  // Bay 0 goes too: nothing planned is left, and the runs left go to the tunnels drawn since
  Object.assign(g.state.under, { sent: 2, slots: [slot('e1', 1, 'flooded'), slot('e2', 0, 'volcanic')], next: { 0: 'dark', 1: 'dark' } });
  assert.deepEqual(live(), [[], 3, true]);
});
test('underground plan: no bay waits, as no expedition is known before it leaves: each free bay sends now; a bay gone or whose next tunnel changed leaves the plan', async () => {
  // The s's get 36 floors deep in Volcanic (bay 0's next tunnel), the f's 24 in Flooded (bay 1's): each free bay sends
  // its tunnel's first team now
  const deep = {};
  for (const i of [1, 2, 3]) Object.assign(deep, { [`s${i}`]: { volcanic: 12, flooded: 2, dark: 1 }, [`v${i}`]: { volcanic: 4, flooded: 1, dark: 1 }, [`f${i}`]: { volcanic: 1, flooded: 8, dark: 1 } });
  const g = ugGame({
    simulate: ugDepths(deep),
    ug: { THEMES: [...UG_TWO, { key: 'dark', name: 'Sombres', types: [] }], PER_DAY: 4 }, under: { extra: 1, next: { 0: 'volcanic', 1: 'flooded' } }, mons: Object.keys(deep).map((uid, i) => ugMon(uid, 100 - i)),
  });
  const out = await ugTeamsOf(g);
  assert.deepEqual(ugSteps(out.plan), [[0, 'volcanic', 0], [1, 'flooded', 0]]);
  assert.deepEqual(ugUids(out.plan.steps[0]), ['s1', 's2', 's3']);
  const kept = () => JSON.parse(g.run('JSON.stringify([...ugPlanOf(ugState()).keys()])'));
  // Bay 0 has gone as planned, its next tunnel drawn: bay 1 is still planned
  const slot = (id, bay, theme) => ({ id, bay, theme, start: 0, end: 9e15, mons: [], res: { floors: 1 } });
  Object.assign(g.state.under, { sent: 1, slots: [slot('e1', 0, 'volcanic')], next: { 0: 'dark', 1: 'flooded' } });
  assert.deepEqual(kept(), [1]);
  // Bay 1's next tunnel was drawn again before it went: it leaves the plan
  Object.assign(g.state.under, { next: { 0: 'dark', 1: 'volcanic' } });
  assert.deepEqual(kept(), []);
});
test("underground plan: a bay's team is the three going deepest on average over the sample runs, not on the first alone", async () => {
  // a3 shines on samples 1 and 2 but less on sample 0, where b1 does (and the same on the samples after, in threes): on
  // average over the sample runs the a's go deepest, so the bay sends them too
  const deep = { a1: [30, 30, 30], a2: [30, 30, 30], a3: [10, 40, 40], b1: [25, 0, 0], c1: [5, 5, 5], c2: [5, 5, 5], c3: [5, 5, 5] };
  const sample = (seed) => +String(seed).split('.').pop() % 3;
  const g = ugGame({ simulate: async (team, _theme, _start, seed) => ({ floors: team.reduce((sum, m) => sum + deep[m.uid][sample(seed)], 0) }),
    under: { next: { 0: 'volcanic' } }, mons: Object.keys(deep).map((uid, i) => ugMon(uid, 100 - i)) });
  const out = await ugTeamsOf(g);
  assert.deepEqual([ugUids(out.plan.steps[0]), out.plan.steps[0].floors], [['a1', 'a2', 'a3'], 90]);
});
test("underground teams: of threes close on the search's 3 sample runs, the deepest over more of them is the team", async () => {
  // With x, the a's go 45 floors on the first three runs and 10 on the nine after, the b's 40 on every run; any other
  // three 5. Five Pokémon make ten threes, all played on the first run.
  const sample = (seed) => +String(seed).split('.').pop();
  const is = (team, ...uids) => team.length === 3 && uids.every((u) => team.some((m) => m.uid === u));
  const g = ugGame({
    simulate: async (team, _theme, _start, seed) => ({ floors: is(team, 'x', 'a1', 'a2') ? (sample(seed) < 3 ? 45 : 10) : is(team, 'x', 'b1', 'b2') ? 40 : 5 }),
    mons: ['x', 'a1', 'a2', 'b1', 'b2'].map((uid) => ugMon(uid, 100)), under: { next: { 0: 'volcanic' } },
  });
  const [step] = (await ugTeamsOf(g)).plan.steps;
  assert.deepEqual([ugUids(step), step.floors], [['b1', 'b2', 'x'], 40]);
});
test('underground teams: the three bringing more is sent, though the first search passed it over', async () => {
  // Six alike make twenty threes, of which the first search plays twelve and the b's are not one of them; the a's lead
  // on the first three runs (45 floors), then get 10 on the nine after, where the b's get 40 on all. The second search,
  // among the Pokémon the a's leave, finds the b's.
  const sample = (seed) => +String(seed).split('.').pop();
  const all = (team, k) => team.every((m) => m.uid.startsWith(k));
  const g = ugGame({
    simulate: async (team, _theme, _start, seed) => ({ floors: all(team, 'a') ? (sample(seed) < 3 ? 45 : 10) : all(team, 'b') ? 40 : 5 }),
    mons: ['a1', 'a2', 'a3', 'b1', 'b2', 'b3'].map((uid) => ugMon(uid, 100)), under: { next: { 0: 'volcanic' } },
  });
  const [step] = (await ugTeamsOf(g)).plan.steps;
  assert.deepEqual([ugUids(step), step.floors], [['b1', 'b2', 'b3'], 40]);
});
test("underground plan: a free bay whose tunnel's top another bay sends gets the three going deepest there of the Pokémon the plan leaves", async () => {
  // The s's then the v's lead every tunnel: bay 0 sends the s's, bay 1 the deepest three they leave, the v's, and bay 2
  // the deepest three those leave, the w's
  const deep = {};
  for (const i of [1, 2, 3]) Object.assign(deep, { [`s${i}`]: 10, [`v${i}`]: 5, [`w${i}`]: 3, [`z${i}`]: 1 });
  const g = ugGame({
    simulate: async (team) => ({ floors: team.reduce((sum, m) => sum + deep[m.uid], 0) }),
    ug: { THEMES: [...UG_TWO, { key: 'crystal', name: 'Cristaux', types: [] }] }, under: { extra: 2, next: { 0: 'volcanic', 1: 'flooded', 2: 'crystal' } },
    mons: Object.keys(deep).map((uid, i) => ugMon(uid, 100 - i)),
  });
  const out = await ugTeamsOf(g);
  assert.deepEqual(ugSent(out.plan), [[0, 'volcanic', 0, ['s1', 's2', 's3'], 30], [1, 'flooded', null, ['v1', 'v2', 'v3'], 15], [2, 'crystal', null, ['w1', 'w2', 'w3'], 9]]);
});
test('underground plan: bays choosing from the Pokémon the others leave take turns choosing first, and the turn bringing the most in all is sent', async () => {
  // p, q and s3 lead Volcanic, and the other tunnels' tops hold p, so bay 0 sends them and bays 1 and 2 choose from
  // the rest. The a's lead Crystal by far and Flooded by a little, where the b's do nearly as well: Flooded choosing
  // first would take the a's and leave Crystal about 6 floors; Crystal choosing first leaves Flooded the b's.
  const deep = { p: { volcanic: 40, flooded: 30, crystal: 30 }, q: { volcanic: 40, flooded: 11, crystal: 11 }, s3: { volcanic: 40, flooded: 0, crystal: 0 } };
  for (const i of [1, 2]) deep[`a${i}`] = { volcanic: 1, flooded: 12, crystal: 20 };
  for (const i of [1, 2, 3, 4]) deep[`b${i}`] = { volcanic: 1, flooded: 9, crystal: i === 1 ? 3 : 2 };
  const g = ugGame({
    simulate: ugDepths(deep), ug: { THEMES: [...UG_TWO, { key: 'crystal', name: 'Cristaux', types: [] }] }, under: { extra: 2, next: { 0: 'volcanic', 1: 'flooded', 2: 'crystal' } },
    mons: Object.keys(deep).map((uid, i) => ugMon(uid, 100 - i)),
  });
  const out = await ugTeamsOf(g);
  assert.deepEqual(ugSteps(out.plan), [[0, 'volcanic', 0], [1, 'flooded', null], [2, 'crystal', null]]);
  assert.deepEqual(Array.from(out.plan.steps, (x) => [ugUids(x), x.floors]), [[['p', 'q', 's3'], 120], [['b2', 'b3', 'b4'], 27], [['a1', 'a2', 'b1'], 43]]);
});
test('underground plan: the free bay sends now, then the bays out once back, in the order they come back', async () => {
  // The s's then the v's lead every tunnel. Bay 1 is free, bay 2 is back before bay 0: bay 1 sends the s's, bay 2 the
  // deepest three they leave, the v's, and bay 0 the w's.
  const deep = {};
  for (const i of [1, 2, 3]) Object.assign(deep, { [`s${i}`]: 10, [`v${i}`]: 5, [`w${i}`]: 3, [`z${i}`]: 1 });
  const out = (id, bay, theme, end) => ({ id, bay, theme, start: 0, end, mons: [], res: { floors: 1 } });
  const g = ugGame({
    simulate: async (team) => ({ floors: team.reduce((sum, m) => sum + deep[m.uid], 0) }),
    ug: { THEMES: [...UG_TWO, { key: 'crystal', name: 'Cristaux', types: [] }] },
    under: { extra: 2, next: { 0: 'volcanic', 1: 'flooded', 2: 'crystal' }, slots: [out('e1', 0, 'crystal', 5e15), out('e2', 2, 'volcanic', 4e15)] },
    mons: Object.keys(deep).map((uid, i) => ugMon(uid, 100 - i)),
  });
  const plan = (await ugTeamsOf(g)).plan;
  assert.deepEqual(ugSent(plan), [[1, 'flooded', 0, ['s1', 's2', 's3'], 30], [2, 'crystal', null, ['v1', 'v2', 'v3'], 15], [0, 'volcanic', null, ['w1', 'w2', 'w3'], 9]]);
});
test('underground sample runs: the same all game day whatever number the game is on, each team played once a day until one of it changes', async () => {
  const plays = [], deep = {};
  for (const i of [1, 2, 3]) Object.assign(deep, { [`s${i}`]: 10, [`v${i}`]: 5 });
  let day = 'd1';
  const g = ugGame({
    simulate: async (team, _theme, _start, seed) => { plays.push([team.map((m) => m.uid).sort().join(','), seed]); return { floors: team.reduce((sum, m) => sum + deep[m.uid], 0) }; },
    dayKey: () => day, under: { next: { 0: 'volcanic' } }, mons: Object.keys(deep).map((uid, i) => ugMon(uid, 100 - i)),
  });
  const seedsOf = (list) => [...new Set(list.map(([, seed]) => seed))].sort();
  await ugTeamsOf(g);
  const day1 = Array.from({ length: 12 }, (_, k) => `cc.d1.${k}`).sort();
  assert.deepEqual(seedsOf(plays), day1);
  // An expedition has left since and the game is on another number: working it out again plays nothing new
  let seen = plays.length;
  Object.assign(g.state.under, { n: 1, sent: 1 });
  await ugTeamsOf(g);
  assert.equal(plays.length, seen);
  // s1 has levelled up: only threes with it are played again
  g.state.mons.find((m) => m.uid === 's1').level = 5;
  await ugTeamsOf(g);
  assert.ok(plays.length > seen && plays.slice(seen).every(([uids]) => uids.split(',').includes('s1')));
  // A new game day: new sample runs
  seen = plays.length; day = 'd2';
  await ugTeamsOf(g);
  assert.deepEqual(seedsOf(plays.slice(seen)), day1.map((s) => s.replace('d1', 'd2')));
});
// The Underground tab's bays and teams as the panel draws them; sprites, ranks and help buttons stubbed
const ugTabSource = source.slice(source.indexOf('  const ugGeodeSrc = '), source.indexOf('  // ---- The runs left today, ahead'));
function ugTab(g) {
  if (g.run('typeof ugTeamsHTML') !== 'function') {
    panelLoad(g, {
      innerWidth: 'const innerWidth = 1280;', esc: escLine(), big: 'const big = String;', itemSrc: 'const itemSrc = (k) => k;', nameOf: 'const nameOf = (id) => String(id);',
      spr: "const spr = (id) => `<i data-sp=\"${id}\"></i>`;", helpBtn: "const helpBtn = () => '';", doneHTML: 'const doneHTML = (s) => s;',
      RANKS: "const RANKS = [''];", rankOf: 'const rankOf = () => 0;', rankBadge: "const rankBadge = () => '';", shinyBadge: "const shinyBadge = () => '';",
      lentBadge: "const lentBadge = () => '';", evi: eviLine(),
    }, ugTabSource + ugApplySource);
  }
  return g;
}
// The solo game's Underground, on number 7: bay 0 is free and goes to Volcanic next, then bay 1 to Flooded. In Volcanic
// the a's get 10 floors each, the b's 3 and the c's 1, and 6 more on number 7 with a3 among them; in Flooded the a's 1, the
// b's 7 and the c's 10, each b's floors bringing a rare geode apiece. Any other floor brings 100 ₽.
function ugExactGame(plays = [], mods = {}) {
  const depth = { volcanic: { a: 10, b: 3, c: 1 }, flooded: { a: 1, b: 7, c: 10 } };
  const simulate = async (team, theme, _start, seed) => {
    plays.push(`${theme.key}:${seed}`);
    const loot = team.flatMap((m) => Array.from({ length: depth[theme.key][m.uid[0]] }, () => [theme.key === 'flooded' && m.uid[0] === 'b' ? { k: 'geode', t: 2 } : { k: 'money', n: 100 }]));
    if (theme.key === 'volcanic' && seed === 7 && team.some((m) => m.uid === 'a3')) loot.push(...Array.from({ length: 6 }, () => [{ k: 'money', n: 100 }]));
    return { floors: loot.length, loot };
  };
  const g = ugGame({ seeded: true, simulate, mods, ug: { THEMES: [...UG_TWO, { key: 'dark', name: 'Sombres', types: [] }] }, under: { n: 7, extra: 1, next: { 0: 'volcanic', 1: 'flooded' } },
    mons: [1, 2, 3].flatMap((i) => [ugMon(`a${i}`, 300), ugMon(`b${i}`, 200), ugMon(`c${i}`, 100)]) });
  g.state.eventTeams = {};
  g.ns.Game.eventTeam = (key) => (g.state.eventTeams[key] ||= []);
  g.document.querySelector = () => null;
  return g;
}
test('underground exact runs: in the solo game each bay free now is played on each number it may leave with and sends the run bringing the most by its own loot, its three strongest first; the day\'s later run in the one tunnel its bay can draw', async () => {
  const plays = [], g = ugExactGame(plays);
  const out = await ugTeamsOf(g);
  // Bay 0 on number 7 or 8, bay 1 on the other; the third run today (9) from bay 0 once both are back, to the one tunnel
  // no bay shows as it leaves: Dark
  assert.deepEqual([out.n, [...new Set(plays)].sort()], [7, ['dark:9', 'flooded:7', 'flooded:8', 'volcanic:7', 'volcanic:8']]);
  // Bay 0 sends the a's on 7, for a3's bonus floors there; bay 1 the b's, fewer floors than the c's but a rare
  // geode on each
  assert.deepEqual(Array.from(out.plan.steps, (x) => [x.bay, x.seed, Array.from(x.mons, (m) => m.uid), x.floors]),
    [[0, 7, ['a1', 'a2', 'a3'], 36], [1, 8, ['b1', 'b2', 'b3'], 21]]);
  // Apply puts them in in that order; in another order they are not the plan's team
  assert.equal(g.run('ugApply(0)'), true);
  assert.deepEqual(Array.from(g.state.eventTeams['under:0']), ['a1', 'a2', 'a3']);
  assert.equal(g.run('ugHolds(ugPlanOf(ugState()).get(0))'), true);
  g.state.eventTeams['under:0'] = ['a3', 'a1', 'a2'];
  assert.equal(g.run('ugHolds(ugPlanOf(ugState()).get(0))'), false);
  // Drawn numbered in the order to send, each with its bay and tunnel, its team, its start floor and the floors it gets
  // to, and what it brings on its number; then the round once both bays are back, its floors an estimate
  const t = (k) => g.run(`T().${k}`), html = ugTab(g).run('ugTeamsHTML(ugState())');
  const heads = [...html.matchAll(/class="cc-ugh(?:d| cc-uglater)"><b>(.*?)<\/b>/g)].map((m) => m[1].replace(/<[^>]+>/g, ''));
  assert.deepEqual(heads, [`${t('ugNth(1)')} · ${t('ugBay(1)')} · 🌋Volcaniques`, `${t('ugNth(2)')} · ${t('ugBay(2)')} · 🌊Inondées`, t('ugRound'), `${t('ugNth(3)')} · ${t('ugBay(1)')} · 🌑Sombres`]);
  const later = out.plan.later[0];
  assert.deepEqual([...html.matchAll(/class="cc-ugd"[^>]*>([^<]*)</g)].map((m) => m[1]), [t('ugReach(1, 36)'), t('ugReach(1, 21)'), t(`ugReach(${later.start}, ${later.floors}, true)`)]);
  // The a's 36 floors of 100 ₽ on number 7; the b's 21 rare geodes on 8
  assert.ok(html.includes(`${g.run('big(3600)')} ₽`) && html.includes('×21'));
});
// The solo game on number 7, its one bay to Volcanic next and 2 runs a day: the s's get 10 floors each, the w's 3. Every
// floor brings 100 ₽, but on number 8 when rich each floor from the 20th a legendary geode.
function ugHoldGame(rich) {
  const depth = { s: 10, w: 3 };
  const simulate = async (team, _theme, _start, seed) => {
    const floors = team.reduce((sum, m) => sum + depth[m.uid[0]], 0);
    return { floors, loot: Array.from({ length: floors }, (_, i) => [rich && seed === 8 && i + 1 >= 20 ? { k: 'geode', t: 3 } : { k: 'money', n: 100 }]) };
  };
  return ugGame({ seeded: true, simulate, under: { n: 7, next: { 0: 'volcanic' } }, mons: [1, 2, 3].flatMap((i) => [ugMon(`s${i}`, 300), ugMon(`w${i}`, 100)]) });
}
test('underground day plan: on known seeds every run left today gets a team, a strong one kept for a later run whose deep floors only it reaches, its bay sending the best three left', async () => {
  const kept = (await ugTeamsOf(ugHoldGame(true))).plan;
  assert.deepEqual(Array.from(kept.steps, (x) => [ugUids(x), x.floors]), [[['w1', 'w2', 'w3'], 9]]);
  // The later run from its one bay, to the one tunnel there is, with the strong team's floors and legendary geodes there
  assert.deepEqual(Array.from(kept.later, (h) => [h.seed, h.bay, Array.from(h.odds, ([k, p]) => `${k}:${p}`), ugUids(h), h.floors, h.geodes[3]]),
    [[8, 0, ['volcanic:1'], ['s1', 's2', 's3'], 30, 11]]);
  // Nothing better later: the strong team goes now, the other on the later run
  const sent = (await ugTeamsOf(ugHoldGame(false))).plan;
  assert.deepEqual(Array.from(sent.steps, (x) => [ugUids(x), x.floors]), [[['s1', 's2', 's3'], 30]]);
  assert.deepEqual(Array.from(sent.later, (h) => [h.seed, ugUids(h), h.floors]), [[8, ['w1', 'w2', 'w3'], 9]]);
});
test('underground exact runs: the threes just behind the best from the first floor play each start floor too, as one may get far deeper from a deeper start', async () => {
  // One run left today, from floor 1 or 25. From the first floor the x's get 10 floors each and y 9; from the 25th the
  // x's 1 each and y 40: the three x's go deepest from the first floor, two x's and y far deeper from the 25th
  const simulate = async (team, _theme, start) => {
    const floors = start === 1 ? team.reduce((sum, m) => sum + (m.uid[0] === 'x' ? 10 : 9), 0) : start - 1 + team.reduce((sum, m) => sum + (m.uid[0] === 'x' ? 1 : 40), 0);
    return { floors, loot: Array.from({ length: floors }, () => [{ k: 'money', n: 100 }]) };
  };
  const g = ugGame({ seeded: true, simulate, ug: { PER_DAY: 1, START_FLOORS: [25] }, under: { n: 7, next: { 0: 'volcanic' } },
    mons: [ugMon('x1', 300), ugMon('x2', 300), ugMon('x3', 300), ugMon('y1', 200)] });
  const [x] = (await ugTeamsOf(g)).plan.steps;
  assert.deepEqual([x.start, x.floors, ugUids(x).filter((u) => u[0] === 'y')], [25, 66, ['y1']]);
});
test('underground day plan: two runs trade one Pokémon each way when that brings more in all, as when a later run needs one of the first round\'s three far more', async () => {
  // Every floor brings a common geode. On number 7 (its bay now) a, b and c get 10 floors each, d 9, e and f 1; on 8
  // (the bay again once back) a gets 20, the others 2 at most. Each run in turn taking its best three leaves 8 with d, e
  // and f, and the two trading teams gains nothing; a for d brings 18 floors more in all.
  const depth = { 7: { a: 10, b: 10, c: 10, d: 9, e: 1, f: 1 }, 8: { a: 20, b: 2, c: 2, d: 1, e: 2, f: 2 } };
  const simulate = async (team, _theme, _start, seed) => {
    const floors = team.reduce((sum, m) => sum + depth[seed][m.uid], 0);
    return { floors, loot: Array.from({ length: floors }, () => [{ k: 'geode', t: 0 }]) };
  };
  const g = ugGame({ seeded: true, simulate, under: { n: 7, next: { 0: 'volcanic' } }, mons: ['a', 'b', 'c', 'd', 'e', 'f'].map((u) => ugMon(u, 100)) });
  const { plan } = await ugTeamsOf(g);
  assert.deepEqual([...Array.from(plan.steps, (x) => [ugUids(x), x.floors]), ...Array.from(plan.later, (h) => [ugUids(h), h.floors])], [[['b', 'c', 'd'], 29], [['a', 'e', 'f'], 24]]);
});
// Four bays, all free, to Dark, Crystal, Volcanic and Ancient next, of six tunnels; eight runs a day
test('underground day plan: later runs go round after round once every bay is back, to tunnels on the odds the game\'s draws give them, a bay drawing anew a tunnel a bay out or before it shows', () => {
  const THEMES = ['flooded', 'volcanic', 'crystal', 'dark', 'ancient', 'galleries'].map((key) => ({ key, name: key, types: [] }));
  const g = ugGame({ seeded: true, ug: { THEMES, PER_DAY: 6 }, under: { n: 7, extra: 3, next: { 0: 'dark', 1: 'crystal', 2: 'volcanic', 3: 'ancient' } } });
  // The four bays now, then each again once all are back
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(ugSends(ugState(), [0, 1, 2, 3]))')), { sends: [0, 1, 2, 3, 0, 1, 2, 3], rounds: [4] });
  // Bay 0 leaving draws Flooded or Galleries, the two no bay shows or has next, and bay 1 then the other; bays 2 and 3,
  // with every tunnel shown or next, either of the two no bay shows. All back and collected, bays 0 and 1 go to theirs;
  // bay 2's and 3's next is the tunnel bay 0's or 1's expedition shows by then, so each draws anew: any of the other four
  const odds = JSON.parse(g.run('JSON.stringify(ugOdds(ugState(), [0, 1, 2, 3, 0, 1, 2, 3], [4]))')).map((list) => Object.fromEntries(list.map(([k, p]) => [k, Math.round(p * 1000) / 1000])));
  const any = { volcanic: 0.25, crystal: 0.25, dark: 0.25, ancient: 0.25 };
  assert.deepEqual(odds, [{ dark: 1 }, { crystal: 1 }, { volcanic: 1 }, { ancient: 1 }, { flooded: 0.5, galleries: 0.5 }, { flooded: 0.5, galleries: 0.5 }, any, any]);
});
// The same four bays of twelve tunnels (since v0.6.35), ten runs a day. Told by name, the ways three rounds can go are
// in the millions: the page would stand still, then run out of memory
test('underground day plan: with twelve tunnels and four bays, the odds of a third round\'s runs are worked out at once', () => {
  const now = ['dark', 'crystal', 'volcanic', 'ancient'], other = ['flooded', 'galleries', 'lush', 'industrial', 'frozen', 'ossuary', 'hideout', 'meteor'];
  const g = ugGame({ seeded: true, ug: { THEMES: [...now, ...other].map((key) => ({ key, name: key, types: [] })), PER_DAY: 8 }, under: { n: 7, extra: 3, next: { ...now } } });
  const odds = JSON.parse(g.run('JSON.stringify(ugOdds(ugState(), [0, 1, 2, 3, 0, 1, 2, 3, 0, 1], [4, 8]))')).map((list) => Object.fromEntries(list.map(([k, p]) => [k, Math.round(p * 1e6) / 1e6])));
  // Each bay leaving draws one of the eight no bay shows or has next, no two bays the same. In the third round one of
  // the eight those four runs did not go to: each of the first four always is, each other half the time
  const all = (keys, p) => Object.fromEntries(keys.map((k) => [k, p])), second = all(other, 0.125), third = { ...all(now, 0.125), ...all(other, 0.0625) };
  assert.deepEqual(odds, [...now.map((k) => ({ [k]: 1 })), second, second, second, second, third, third]);
});
// Two bays, both free, to the first two of some tunnels next; six runs a day. How many floors a Pokémon gets turns on it
// and the tunnel, each floor a common geode; a team not going strongest first gets four more
test('underground day plan: a later run is worked out in one tunnel it may go to, so many tunnels hardly take more runs than a few, and its floors are told over all of them; a team\'s floors are those it gets in the order it goes in', async () => {
  const plan = async (tunnels) => {
    const keys = ['volcanic', 'flooded', 'crystal', 'dark', 'ancient', 'galleries', 'lush', 'industrial', 'frozen', 'ossuary', 'hideout', 'meteor'].slice(0, tunnels), plays = [];
    const depth = (team, key) => Array.from(team).reduce((sum, m, i, all) => sum + 5 + ((+m.uid * 7 + keys.indexOf(key) * 5) % 11) + (i && +m.uid < +all[i - 1].uid ? 4 : 0), 0);
    const simulate = async (team, theme, start, seed) => {
      plays.push([team.map((m) => m.uid).sort(), theme.key, start, seed].join('|'));
      return { floors: depth(team, theme.key), loot: Array.from({ length: depth(team, theme.key) }, () => [{ k: 'geode', t: 0 }]) };
    };
    const g = ugGame({ seeded: true, simulate, ug: { THEMES: keys.map((key) => ({ key, name: key, types: [] })), PER_DAY: 5 }, under: { n: 7, extra: 1, next: { 0: 'volcanic', 1: 'flooded' } },
      mons: Array.from({ length: 24 }, (_, i) => ugMon(String(i), 300 - i)) });
    const { steps, later } = (await ugTeamsOf(g)).plan;
    assert.deepEqual([steps.length, later.length], [2, 4]);
    for (const x of steps) assert.equal(x.floors, depth(x.mons, x.th));
    for (const h of later) {
      const floors = Array.from(h.odds).reduce((sum, [th, p]) => sum + p * depth(h.mons, th), 0);
      assert.deepEqual([h.floors, h.geodes[0].toFixed(6)], [Math.round(floors), floors.toFixed(6)]);
    }
    // A three played on a run is not played on it again, in no other order either
    assert.equal(new Set(plays).size, plays.length);
    return { plays: plays.length, may: Math.max(...Array.from(later, (h) => h.odds.length)) };
  };
  const few = await plan(4), many = await plan(12);
  assert.ok(many.may >= 10 && many.plays < 1.5 * few.plays, `${few.plays} runs with 4 tunnels, ${many.plays} with 12, of ${many.may} at most`);
});
// The game cuts an expedition's result at a floor reached sooner than its wall allows; from floor 250 a wall takes 5 s
// instead of 30 (since v0.6.35)
test('underground: an expedition past floor 250 counts all its floors, the walls there being faster', () => {
  const g = ugGame({ seeded: true });
  g.ns.Underground.wallMs = (up, from, f) => (f >= 250 ? 5e3 : 30e3) * [1.8, 1.8, 1.2, 1][up];
  g.run(`globalThis.run = (fast) => { const at = []; for (let f = 1, t = 0; f <= 260; f++) at.push(t += f >= fast ? 3 : 12); return ugTop({ from: 1, res: { floors: 260, at } }); }`);
  assert.equal(g.run('run(250)'), 260);
  // Walls that fast before floor 250 are still not the game's
  assert.equal(g.run('run(240)'), 239);
});
// The solo game on number 7, two runs today, both bays free: to Volcanic and Flooded next. The s's get 10 floors each in
// Volcanic and 1 in Flooded, the w's 3 anywhere. Every floor brings 100 ₽, but on number 8 each from the 20th a
// legendary geode.
test('underground day plan: the bays free now leave in the order bringing the most, the number whose deep floors only a strong team reaches going to the tunnel it gets deepest in', async () => {
  const depth = { volcanic: { s: 10, w: 3 }, flooded: { s: 1, w: 3 } };
  const simulate = async (team, theme, _start, seed) => {
    const floors = team.reduce((sum, m) => sum + depth[theme.key][m.uid[0]], 0);
    return { floors, loot: Array.from({ length: floors }, (_, i) => [seed === 8 && i + 1 >= 20 ? { k: 'geode', t: 3 } : { k: 'money', n: 100 }]) };
  };
  const g = ugGame({ seeded: true, simulate, ug: { THEMES: UG_TWO, PER_BOUGHT: [0, 0, 0] }, under: { n: 7, extra: 1, next: { 0: 'volcanic', 1: 'flooded' } },
    mons: [1, 2, 3].flatMap((i) => [ugMon(`s${i}`, 300), ugMon(`w${i}`, 100)]) });
  const { plan } = await ugTeamsOf(g);
  // Bay 1 first, on 7, with the w's; then bay 0, on 8, with the s's down to its legendary geodes
  assert.deepEqual(Array.from(plan.steps, (x) => [x.bay, x.seed, ugUids(x), x.floors]), [[1, 7, ['w1', 'w2', 'w3'], 9], [0, 8, ['s1', 's2', 's3'], 30]]);
});
// The solo game on number 7, one run left today, both bays free: to Volcanic and Flooded next. The s's get 1 floor each
// in Volcanic and 10 in Flooded, a common geode on each.
test('underground day plan: with fewer runs left than free bays, the run goes from the bay whose tunnel brings the most', async () => {
  const depth = { volcanic: 1, flooded: 10 };
  const simulate = async (team, theme) => { const floors = team.length * depth[theme.key]; return { floors, loot: Array.from({ length: floors }, () => [{ k: 'geode', t: 0 }]) }; };
  const g = ugGame({ seeded: true, simulate, ug: { THEMES: UG_TWO, PER_BOUGHT: [0, 0, 0] }, under: { n: 7, sent: 1, extra: 1, next: { 0: 'volcanic', 1: 'flooded' } },
    mons: [1, 2, 3].map((i) => ugMon(`s${i}`, 300)) });
  const { plan } = await ugTeamsOf(g);
  assert.deepEqual(Array.from(plan.steps, (x) => [x.bay, x.th, x.floors]), [[1, 'flooded', 30]]);
});
test('underground: the floors to start from follow your deepest floor, kept apart from the record since v0.6.34 (U.top, U.best)', () => {
  const starts = (under) => Array.from(ugGame({ ug: { START_FLOORS: [25, 50, 100] }, under }).run('ugStarts(ugState())'));
  assert.deepEqual(starts({ top: 60, best: 0 }), [1, 25, 50]);
  assert.deepEqual(starts({ best: 60 }), [1, 25, 50]);   // as the save was before
});
// The geodes ahead on numbers 7 and 8, your deepest floor 100: on 7 a common geode on each floor from floor 1, from a
// deeper start a rare one on each floor instead; on 8 a rare one on each floor from any start
const ugAheadSource = source.slice(source.indexOf('  // ---- The runs left today, ahead'), source.indexOf('  // A bay\'s Apply and what to say under it'));
test('underground geodes ahead: a run with no team counts from the start whose geodes come to the most shards, not the most geodes', () => {
  const g = ugTab(ugGame({ seeded: true, ug: { START_FLOORS: [25, 50] }, under: { n: 7, best: 100 } }));
  panelLoad(g, {}, ugAheadSource);
  g.run('btEng = { ugLoot: (to, theme, start, n) => Array.from({ length: to }, (_, i) => (i + 1 < start ? [] : [{ k: \'geode\', t: n === 7 && start === 1 ? 0 : 2 }])) }');
  const t = (k) => g.run(`T().${k}`), view = () => [...g.run('ugAheadHTML(ugState())').matchAll(/class="cc-ugd"[^>]*>([^<]*)</g)].map((m) => m[1]);
  // From floor 25 on 7: 76 rare geodes (25,840 shards) over 100 common ones (10,000); from floor 1 on 8. Both down to
  // your deepest floor, 100, which the row says it counts to
  assert.deepEqual(view(), [t('ugAheadRun(25, 100)'), t('ugAheadRun(1, 100)')]);
});
// Down to floor 60 number 7 brings a Supreme geode on 60, legendary ones on 40 and 52, three rare and one common; number
// 8 two uncommon ones
test('underground geodes ahead: a run says each tier it brings once, Supreme and legendary by floor above the counts of the rest, and leaves no place for the others', () => {
  const g = ugTab(ugGame({ seeded: true, under: { n: 7, best: 60 } }));
  panelLoad(g, {}, ugAheadSource);
  g.run('btEng = { ugLoot: (to, theme, start, n) => { const at = n === 7 ? { 1: 0, 2: 2, 3: 2, 4: 2, 40: 3, 52: 3, 60: 4 } : { 5: 1, 6: 1 }; return Array.from({ length: to }, (_, i) => (i + 1 in at ? [{ k: \'geode\', t: at[i + 1] }] : [])); } }');
  const rows = g.run('ugAheadHTML(ugState())').split('class="cc-ugrun"').slice(1, 3).map((row) => row.split('class="cc-uggs"').slice(1)
    .map((line) => [...line.split('<span class="cc-ugd"')[0].matchAll(/<span class="cc-ev">.*?<\/span>(?:<small>|<span>)?(.*?)<\/s/g)].map((m) => m[1].replace(/<[^>]+>/g, ''))));
  assert.deepEqual(rows, [[['60', g.run('ugList([40, 52])')], ['×3', '']], [['×2']]]);
});
test('underground exact runs: one leaving out of the plan’s order changes the runs after it; a free bay shows what its team as it stands gets if sent now', async () => {
  const g = ugExactGame();
  await ugTeamsOf(g);
  const slot = (id, bay, theme) => ({ id, bay, theme, start: 0, end: 9e15, mons: [], res: { floors: 1 } });
  const moved = () => g.run('ugLive(ugState()).moved');
  // Bay 0 leaves first, as planned: bay 1 still leaves on number 8
  Object.assign(g.state.under, { n: 8, sent: 1, slots: [slot('e1', 0, 'volcanic')], next: { 0: 'dark', 1: 'flooded' } });
  assert.equal(moved(), false);
  // Bay 1 leaves first instead: bay 0 now leaves on 8, so its run is no longer shown, and it asks to work it out again
  Object.assign(g.state.under, { slots: [slot('e1', 1, 'flooded')], next: { 0: 'volcanic', 1: 'dark' } });
  assert.equal(moved(), true);
  const t = (k) => g.run(`T().${k}`), html = ugTab(g).run('ugTeamsHTML(ugState())');
  assert.ok(html.includes(t('ugMoved')));
  // Bay 0's floors and loot on number 7 are gone with it
  assert.ok(!html.includes(t('ugReach(1, 36)')) && !html.includes(' ₽'));
  // Bay 0's team as it stands leaves on 8 if sent now: 30 floors, worked out in the background
  g.state.eventTeams['under:0'] = ['a3', 'a1', 'a2'];
  const next = () => g.run('ugNextRun(ugState(), ugBays(ugState()).find((b) => b.bay === 0))');
  assert.equal(next(), null);
  for (let i = 0; i < 50 && g.run('ugNextBusy'); i++) {
    await new Promise((resolve) => setImmediate(resolve));
    for (const [id, x] of [...g.timers]) { g.timers.delete(id); x.fn(); }
  }
  assert.deepEqual([next().floors, next().start, next().sum.money], [30, 1, 3000]);
  assert.ok(g.run('ugTodayHTML(ugState())').includes(`>${t('ugIfNext(30)')}<`));
});
test('underground exact runs: a Pokémon of the plan that levelled up or had its moves changed since asks to work it out again; one out of the box says nothing', async () => {
  const g = ugExactGame();
  await ugTeamsOf(g);
  const t = (k) => g.run(`T().${k}`), says = () => [g.run('ugLive(ugState()).changed'), ugTab(g).run('ugTeamsHTML(ugState())').includes(t('ugChanged'))];
  const a3 = g.state.mons.find((m) => m.uid === 'a3');
  assert.deepEqual(says(), [false, false]);
  a3.level = 51; assert.deepEqual(says(), [true, true]);
  delete a3.level; assert.deepEqual(says(), [false, false]);
  a3.ban = ['slash']; assert.deepEqual(says(), [true, true]);
  delete a3.ban;
  // The team's stats, as a taste given moves them
  a3.power = 310; assert.deepEqual(says(), [true, true]);
  a3.power = 300;
  g.state.mons.splice(g.state.mons.indexOf(a3), 1); assert.deepEqual(says(), [false, false]);
  // Worked out again with it changed, it is the plan's again
  g.state.mons.push(Object.assign(a3, { level: 51 }));
  await ugTeamsOf(g);
  assert.deepEqual(says(), [false, false]);
});
test('underground exact runs: a Pokémon of the plan that levels up while the search is under way has it asked again too; one a zone holds to a lower level or rank meanwhile does not', async () => {
  const g = ugExactGame(), a3 = g.state.mons.find((m) => m.uid === 'a3'), sim = g.ns.Underground.simulate, changed = () => g.run('ugLive(ugState()).changed');
  let n = 0;
  a3.level = 50;
  g.ns.Underground.simulate = async (...x) => { if (++n === 5) a3.level = 51; return sim(...x); };
  await ugTeamsOf(g);
  assert.ok(n > 5 && changed());
  // The game's stats of a Pokémon where it stands: an Elite zone holds its rank to the tier, unless asked for in full
  const z = ugExactGame();
  z.state.mons.find((m) => m.uid === 'a3').rank = 5;
  z.ns.Game.statsOf = (m, full) => ({ hp: m.power * (1 + (full || !z.adv.zone?.elite ? m.rank || 0 : Math.min(m.rank || 0, z.adv.zone.elite))) });
  await ugTeamsOf(z);
  z.adv.zone = { id: 145, elite: 1 };
  assert.equal(z.run('ugLive(ugState()).changed'), false);
});
test('underground exact runs: while the game still owes the time away, no run is played: a search waits and goes on after, and what a free bay gets is asked again later', async () => {
  const plays = [], g = ugExactGame(plays);
  const pump = async (n = 30) => {
    for (let i = 0; i < n; i++) {
      await new Promise((resolve) => setImmediate(resolve));
      for (const [id, x] of [...g.timers]) { g.timers.delete(id); x.fn(); }
    }
  };
  let out = null;
  g.document.hidden = true;
  g.run('ugJob = { done: 0, total: 0, stop: false }; ugFindTeams(ugState(), ugJob).then((r) => (ugBest = r))').then((r) => { out = r; });
  await pump(); assert.deepEqual([plays.length, g.run('ugJob.waits')], [0, true]);
  // Back, the game plays the time away first
  g.document.hidden = false; g.ns.CatchUp.busy = true;
  await pump(); assert.deepEqual([plays.length, out], [0, null]);
  g.ns.CatchUp.busy = false;
  await pump(500); assert.deepEqual([out.plan.steps.length, g.run('ugJob.waits')], [2, false]);
  plays.length = 0;
  // Bay 0 as it stands: not asked for while held, nor played when the tab is hidden before its turn comes
  g.state.eventTeams['under:0'] = ['a3', 'a1', 'a2'];
  const next = () => g.run('ugNextRun(ugState(), ugBays(ugState()).find((b) => b.bay === 0))');
  g.ns.CatchUp.busy = true; assert.equal(next(), null); await pump(); assert.equal(g.run('ugNextBusy'), false);
  g.ns.CatchUp.busy = false; assert.equal(next(), null); assert.equal(g.run('ugNextBusy'), true);
  g.document.hidden = true; await pump(); assert.deepEqual([plays, g.run('ugNextBusy')], [[], false]);
  g.document.hidden = false; assert.equal(next(), null); await pump();
  assert.deepEqual([plays, next().floors], [['volcanic:7'], 36]);
});
test('underground exact runs: a free bay of the plan’s shows what its team as it stands gets on the number it leaves on in the plan’s order, not on the next one', async () => {
  const plays = [], g = ugExactGame(plays);
  await ugTeamsOf(g);
  // Both bays take their planned teams: bay 0 leaves first, on 7; bay 1 second, on 8
  assert.equal(g.run('ugApply(0)'), true);
  assert.equal(g.run('ugApply(1)'), true);
  const run = async (bay) => {
    const next = () => g.run(`ugNextRun(ugState(), ugBays(ugState()).find((b) => b.bay === ${bay}))`);
    next();
    for (let i = 0; i < 50 && g.run('ugNextBusy'); i++) {
      await new Promise((resolve) => setImmediate(resolve));
      for (const [id, x] of [...g.timers]) { g.timers.delete(id); x.fn(); }
    }
    return next();
  };
  plays.length = 0;
  const first = await run(0), second = await run(1);
  assert.deepEqual([plays, first.floors, second.floors], [['volcanic:7', 'flooded:8'], 36, 21]);
  // EXP gained since moves its run: played again, once, with the last one shown meanwhile
  plays.length = 0;
  g.state.mons.find((m) => m.uid === g.state.eventTeams['under:0'][0]).xp = 40;
  assert.equal(g.run('ugNextRun(ugState(), ugBays(ugState()).find((b) => b.bay === 0))').floors, 36);
  assert.equal(g.run('ugNextBusy'), true);
  assert.deepEqual([(await run(0)).floors, (await run(0)).floors, plays], [36, 36, ['volcanic:7']]);
  const t = (k) => g.run(`T().${k}`), html = ugTab(g).run('ugTodayHTML(ugState())');
  assert.ok(html.includes(`>${t('ugIfNext(36)')}<`));
  assert.ok(html.includes(`>${t('ugIfNth(2, 21)')}<`));
});
test('underground exact runs: sent in the plan’s order, the round’s other runs stand with no call to work it out again; once the round is out it asks for that when every bay is back, the later round still shown', async () => {
  const g = ugExactGame();
  await ugTeamsOf(g);
  const slot = (id, bay, theme) => ({ id, bay, theme, start: 0, end: 9e15, mons: [], res: { floors: 1 } });
  const t = (k) => g.run(`T().${k}`), html = () => ugTab(g).run('ugTeamsHTML(ugState())');
  const heads = (h) => [...h.matchAll(/class="cc-ugh(?:d| cc-uglater)"><b>(.*?)<\/b>/g)].map((m) => m[1].replace(/<[^>]+>/g, ''));
  const notes = (h) => ['ugReplan', 'ugMoved', 'ugRoundOut'].filter((k) => h.includes(t(k)));
  // Bay 0 leaves first, on 7, as planned, and draws its next tunnel: bay 1 is still to send on 8
  Object.assign(g.state.under, { n: 8, sent: 1, slots: [slot('e1', 0, 'volcanic')], next: { 0: 'dark', 1: 'flooded' } });
  let h = html();
  assert.deepEqual([notes(h), heads(h)], [[], [`${t('ugNth(1)')} · ${t('ugBay(2)')} · 🌊Inondées`, t('ugRound'), `${t('ugNth(2)')} · ${t('ugBay(1)')} · 🌑Sombres`]]);
  // Bay 1 then, on 8: the round is out
  Object.assign(g.state.under, { n: 9, sent: 2, slots: [slot('e1', 0, 'volcanic'), slot('e2', 1, 'flooded')], next: { 0: 'dark', 1: 'dark' } });
  h = html();
  assert.deepEqual([notes(h), heads(h)], [['ugRoundOut'], [`${t('ugNth(1)')} · ${t('ugBay(1)')} · 🌑Sombres`]]);
});
test('underground exact runs: a bay is marked to send now only once each run before it in the order can go too, so none leaves out of it', async () => {
  const g = ugExactGame();
  await ugTeamsOf(g);
  const now = () => Array.from(g.run('ugGoNow(ugState(), ugBays(ugState()), ugLive(ugState()))'), (x) => x.bay);
  assert.deepEqual(now(), [0, 1]);
  // a1, of bay 0's three, is on a Candy Factory run: bay 1, though free, waits for bay 0 to leave first
  g.state.candy = { run: { mons: [{ src: 'a1' }] } };
  assert.deepEqual(now(), []);
});
test("underground exact runs: a bay with a friend's Pokémon in its three cannot send it once it was borrowed today, nor, since v0.6.312, once three others of that friend's were, as the game holds it back then", async () => {
  // The game's own rule (FriendLend.lock)
  const used = {}, lock = (m) => (used[m.uid] || Object.keys(used).filter((u) => u.startsWith(`f:${m.lent.from}:`)).length >= 3 ? 'used' : null);
  const lea = lentMon(300), g = ugTab(ugExactGame([], { FriendLend: { lock } })), { getMon } = g.ns.Game;
  g.state.fl = { used, copies: { [lea.uid]: lea } };
  g.ns.Game.getMon = (uid) => getMon(uid) || g.state.fl.copies[uid] || null;
  await ugTeamsOf(g);
  // Hers goes in bay 0's three, in place of the last
  g.run(`ugBest.plan.steps[0].mons[2] = NS.Game.getMon('${lea.uid}')`);
  const free = [[0, 1], true, ''], held = [[], false, g.run('T().ugOutLent')];
  const now = () => [Array.from(g.run('ugGoNow(ugState(), ugBays(ugState()), ugLive(ugState()))'), (x) => x.bay), g.run('ugApply(0)'), g.run(`ugOut(ugState(), NS.Game.getMon('${lea.uid}'), ugCandy())`)];
  assert.deepEqual(now(), free);
  assert.deepEqual(Array.from(g.state.eventTeams['under:0']), ['a1', 'a2', lea.uid]);
  // Two others of hers gone today, and three of another friend's: it still can
  for (const u of ['f:u9:m2', 'f:u9:m3', 'f:u8:m1', 'f:u8:m2', 'f:u8:m3']) used[u] = 1;
  assert.deepEqual(now(), free);
  used['f:u9:m4'] = 1;
  assert.deepEqual(now(), held);
  for (const u of Object.keys(used)) delete used[u];
  used[lea.uid] = 1;
  assert.deepEqual(now(), held);
});
test('mining record: an expedition counts once it is over, with the floors the game credits as it is collected and the rank each Pokémon went at; a team keeps its deepest run whatever order its Pokémon went in; a malformed record starts over', () => {
  const g = ugGame({ simulate: async () => ({ floors: 0 }), stored: { 'cc-ugLog': '{"teams":5}' } });
  g.ns.Game.rankOf = (m) => m?.rank || 0;   // as the game reads it: the Pokémon's own rank, 0 when it has none
  const STEP = 2800;
  let clock = 0;
  // As Underground.progress: the floors reached by the time it was back or recalled, all of its result once back
  g.ns.Underground.progress = (s) => {
    const end = s.recalled ?? clock, steps = (end - s.start) / STEP, done = end >= s.end || s.recalled != null;
    let floor = 0;
    while (floor < s.res.at.length && s.res.at[floor] <= steps) floor++;
    return { floor: done && s.recalled == null ? s.res.floors : floor, done };
  };
  const ids = { a: 289, b: 445, c: 149, d: 25 };
  // Each floor 20 steps after the one before, where a wall takes 16 at least
  const slot = (id, order, floors, more = {}) => ({ id, bay: 0, theme: 'volcanic', from: 150, start: 1000, end: 1000 + (floors * 20 + 1) * STEP,
    mons: order.map((uid) => ({ uid, id: ids[uid], level: 100, shiny: uid === 'b', ...(uid === 'a' ? { rank: 4 } : {}) })), res: { floors, at: Array.from({ length: floors }, (_, i) => (i + 1) * 20) }, ...more });
  const log = () => JSON.parse(g.values.get('cc-ugLog'));
  g.state.under.slots = [slot('e1', ['a', 'b', 'c'], 190)];
  // Under way: nothing yet
  clock = 1000 + 100 * 20 * STEP;
  g.run('ugRecord()');
  assert.equal(g.values.get('cc-ugLog'), '{"teams":5}');
  clock = g.state.under.slots[0].end;
  g.run('ugRecord()'); g.run('ugRecord()');
  assert.deepEqual(log().teams.map((e) => [e.k, e.best, e.runs, e.from, e.th]), [['a|b|c', 190, 1, 150, 'volcanic']]);
  assert.deepEqual(log().teams[0].mons, [{ id: 289, s: false, r: 4 }, { id: 445, s: true, r: 0 }, { id: 149, s: false, r: 0 }]);
  // The same three in another order, not as deep: one more run, the deepest kept
  g.state.under.slots.push(slot('e2', ['c', 'a', 'b'], 150, { from: 1 }));
  g.run('ugRecord()');
  assert.deepEqual(log().teams.map((e) => [e.best, e.runs, e.from]), [[190, 2, 150]]);
  // Collected, then recalled on floor 200 of a result going to 300 from floor 1: 200 counts. Another team whose result
  // reaches floor 61 sooner than a wall allows: 60 count, as the game credits.
  const fast = slot('e4', ['a', 'b', 'd'], 120, { from: 1 });
  fast.res.at[60] = fast.res.at[59] + 5;
  g.state.under.slots = [slot('e3', ['b', 'c', 'a'], 300, { from: 1, recalled: 1000 + (200 * 20 + 5) * STEP }), fast];
  clock = fast.end;
  g.run('ugRecord()');
  assert.deepEqual(log().teams.map((e) => [e.k, e.best, e.runs, e.from]), [['a|b|c', 200, 3, 1], ['a|b|d', 60, 1, 1]]);
  // A void result (the game hands the day's expedition back) and one whose Pokémon is in the PC already (collecting
  // gives nothing) do not count
  g.state.mons.push({ uid: 'd', id: 25 });
  g.state.under.slots = [slot('e5', ['a', 'c', 'd'], 10), { ...slot('e6', ['a', 'b', 'c'], 0), res: { floors: 0, steps: 3e5, at: [] } }];
  clock = 9e15;
  g.run('ugRecord()');
  assert.deepEqual(log().teams.map((e) => [e.k, e.best, e.runs]), [['a|b|c', 200, 3], ['a|b|d', 60, 1]]);
  assert.deepEqual(log().seen, ['e1', 'e2', 'e3', 'e4']);
  assert.deepEqual(log().runs.map((r) => [r.d, r.k, r.floors, r.from]), [['d1', 'a|b|c', 190, 150], ['d1', 'a|b|c', 150, 1], ['d1', 'a|b|c', 200, 1], ['d1', 'a|b|d', 60, 1]]);
});
// Since v0.6.30 one of the three may be a friend's (lent), which the game finds by its uid as if it were in the PC, and
// which brings more money, shards and items (s.fb, that friend's share)
test('mining record: a run with a friend\'s Pokémon along counts as any other', () => {
  const g = ugGame({ simulate: async () => ({ floors: 0 }) }), lent = lentMon(100), getMon = g.ns.Game.getMon;
  g.state.fl = { used: { [lent.uid]: 'd1' }, copies: { [lent.uid]: lent } };
  g.ns.Game.getMon = (uid) => getMon(uid) || g.state.fl.copies[uid] || null;
  g.ns.Underground.progress = (s) => ({ floor: s.res.floors, done: true });
  g.state.under.slots = [{ id: 'e1', bay: 0, theme: 'volcanic', from: 1, start: 1000, end: 2000,
    mons: [{ uid: 'a', id: 289, level: 50 }, { uid: 'b', id: 445, level: 50 }, { ...lent }], res: { floors: 40, at: Array.from({ length: 40 }, (_, i) => (i + 1) * 20) } }];
  g.run('ugRecord()');
  assert.deepEqual(JSON.parse(g.values.get('cc-ugLog')).teams.map((e) => [e.k, e.best, e.runs]), [['a|b|f:u9:m1', 40, 1]]);
});
test('underground today: an expedition with a friend\'s Pokémon along brings its money, shards and items with that friend\'s share more, its geodes as they are; a share the game would not pay changes nothing', () => {
  const g = ugTab(ugGame({ simulate: async () => ({ floors: 0 }) }));
  g.run("ugLootOpen = 'bay0'");
  const loot = [[{ k: 'money', n: 1000 }, { k: 'shards', n: 14 }], [{ k: 'geode', t: 2 }, { k: 'item', id: 'potion' }], Array.from({ length: 5 }, () => ({ k: 'item', id: 'elixir' }))];
  const shown = (fb) => {
    g.state.under.slots = [{ id: 'e1', bay: 0, theme: 'volcanic', from: 1, start: 0, end: 9e15, mons: [{ uid: 'a', id: 289 }], res: { floors: 3, loot, at: [20, 40, 60] }, ...(fb == null ? {} : { fb }) }];
    const html = g.run('ugTodayHTML(ugState())'), n = (src) => +(new RegExp(`data-spr="${src}"[^>]*></span>(?:<small>×(\\d+)</small>)?`).exec(html)?.[1] ?? 1);
    return [+/([\d]+) ₽/.exec(html)[1], n('event-shard'), n('elixir'), n('potion'), (html.match(/geode/g) || []).length > 0];
  };
  assert.deepEqual(shown(), [1000, 14, 5, 1, true]);
  assert.deepEqual(shown(0.15), [1150, 16, 6, 1, true]);
  assert.deepEqual(shown(0.9), [1000, 14, 5, 1, true]);
});
test('underground today: a bay out shows its geodes alone, in one row, the Supreme and legendary ones still ahead by the next floors that fit; all else is behind one button that shows every floor as well', () => {
  const g = ugTab(ugGame({ simulate: async () => ({ floors: 0 }) })), items = (n) => Array.from({ length: n }, (_, i) => ({ k: 'item', id: `berry-${i}` }));
  g.ns.Underground.progress = () => ({ floor: 2, done: false });
  // Two floors are behind it, with a legendary geode; those ahead lie on the floors given, the lower tiers on the sixth
  const shown = (n, legend = [3, 5], low = 0) => {
    const loot = Array.from({ length: 400 }, (_, i) => (i === 0 || legend.includes(i + 1) ? [{ k: 'geode', t: 3 }] : i === 3 ? [{ k: 'geode', t: 4 }, ...items(n)] : i === 1 ? [] : i === 5 ? [0, 1, 2].flatMap((t) => Array.from({ length: low }, () => ({ k: 'geode', t }))) : []));
    g.state.under.slots = [{ id: 'e1', bay: 0, theme: 'volcanic', from: 1, start: 0, end: 9e15, mons: [{ uid: 'a', id: 289 }], res: { floors: 400, loot, at: loot.map((_, i) => (i + 1) * 20) } }];
    const html = g.run('ugTodayHTML(ugState())');
    return [[...html.matchAll(/cc-ugat"[^>]*><span class="cc-ev"><img[^>]*geode-(\w+)[^>]*><\/span><span>(.*?)<\/span>/g)].map((m) => [m[1], m[2].replace(/<[^>]+>/g, '')]), (html.match(/data-spr="berry-/g) || []).length, /data-ug-loot="(\w+)"[^>]*>([^<]*)</.exec(html)?.slice(1) ?? null];
  };
  const mega = ['mega', '4'], floors = [mega, ['legendary', '3、5']];
  assert.deepEqual(shown(0), [floors, 0, null]);
  assert.deepEqual(shown(1), [floors, 0, ['bay0', '+1']]);
  assert.deepEqual(shown(8), [floors, 0, ['bay0', '+8']]);
  // Six legendary floors beside all other tiers: the next ones that fit, and dots; every one of them once opened, or on hover
  const six = [144, 191, 211, 270, 310, 312];
  assert.deepEqual(shown(8, six, 3)[0], [mega, ['legendary', '144、191…']]);
  assert.ok(g.run('ugTodayHTML(ugState())').includes(six.join('、')));
  g.run("ugLootOpen = 'bay0'");
  assert.deepEqual(shown(8, six, 3), [[mega, ['legendary', six.join('、')]], 8, ['bay0', '收起']]);
});
test('underground exact runs: a free bay whose team holds a friend\'s Pokémon shows no run, as playing one would change the friend\'s', async () => {
  const plays = [], g = ugExactGame(plays), lent = lentMon(300), getMon = g.ns.Game.getMon;
  g.ns.Game.getMon = (uid) => getMon(uid) || (uid === lent.uid ? lent : null);
  const next = () => g.run('ugNextRun(ugState(), ugBays(ugState()).find((b) => b.bay === 0))');
  g.state.eventTeams['under:0'] = ['a1', 'a2', lent.uid];
  assert.equal(next(), null);
  assert.equal(g.run('ugNextBusy'), false);
  assert.equal(plays.length, 0);
  // Its own three instead: worked out as before
  g.state.eventTeams['under:0'] = ['a1', 'a2', 'a3'];
  assert.equal(next(), null);
  assert.equal(g.run('ugNextBusy'), true);
});
// As the game's: a state played on in place of the save, which is back after
const ugSandbox = (g) => (state, fn) => { const G = g.ns.Game, was = G.S; G.S = state; try { return fn(); } finally { G.S = was; } };
// A friend's list, fixed for their day, changes as they first play that day: until then you are offered the day before's
test('underground day plan: no more of one friend\'s go than that friend still lends today, three a day with those gone counted, though three others are offered since', async () => {
  for (const gone of [0, 1, 2, 3]) {
    const lent = [1, 2, 3].map((i) => ({ uid: `f:u1:m${i}`, id: 900 + i, level: 100, power: 900, lent: { from: 'u1', name: 'Léa#1', u: `m${i}` } }));
    // The game's own rule (FriendLend.lock)
    const lock = (m) => { const { used } = g.ns.Game.S.fl; return used[m.uid] || Object.keys(used).filter((u) => u.startsWith(`f:${m.lent.from}:`)).length >= 3 ? 'used' : null; };
    const g = ugExactGame([], { FriendLend: { offers: () => lent, lock, hereLock: () => null, regionOk: () => true, lootBonus: () => 0.1 } }), { getMon } = g.ns.Game;
    const used = Object.fromEntries(Array.from({ length: gone }, (_, i) => [`f:u1:old${i}`, 1]));
    g.state.fl = { used: { ...used }, copies: {} };
    Object.assign(g.ns.Game, { sandbox: ugSandbox(g), getMon: (u) => getMon(u) || lent.find((m) => m.uid === u) || null });
    // Each of theirs brings nine rare geodes, so that all three runs left today would take one
    g.run(`btEng = { ugSim: (team) => ({ floors: 9, loot: team.flatMap((m) => (m.lent ? Array.from({ length: 9 }, () => [{ k: 'geode', t: 2 }]) : [[{ k: 'money', n: 100 }]])) }) }`);
    g.ns.Underground.simulate = async (team, theme) => g.run('btEng.ugSim')(team, theme);
    const { plan } = await ugTeamsOf(g), runs = [...plan.steps, ...plan.later];
    assert.deepEqual([runs.length, runs.flatMap((x) => Array.from(x.mons)).filter((m) => m.lent).length], [3, 3 - gone], `${gone} gone today`);
    // Counted on a copy: nothing is marked in the save
    assert.deepEqual(g.state.fl.used, used);
  }
});
test('underground exact runs: with the port, a team takes one of those friends lend where it brings a geode more than yours, one a team, played by the port alone; with none in, the line over the teams says why', async () => {
  // geodes: the rare ones each of two lent brings on its one floor; more: how the game lends them; port: whether it plays
  const of = async (geodes, more = {}, port = true) => {
    const lent = [1, 2].map((i) => ({ uid: `f:u${i}:m1`, id: 900 + i, level: 100, power: 900, lent: { from: `u${i}`, name: `Léa${i}#1`, u: 'm1' } }));
    const plays = [], asked = [], used = {}, g = ugExactGame(plays, { FriendLend: { offers: () => lent, lock: (m) => (used[m.uid] ? 'used' : null), hereLock: () => null, regionOk: () => true, lootBonus: () => 0.1, ...more } });
    const { getMon } = g.ns.Game;
    g.state.fl = { used, copies: {} };
    g.ns.Game.getMon = (u) => getMon(u) || lent.find((m) => m.uid === u) || null;
    g.ns.Game.sandbox ||= ugSandbox(g);
    // The port, which the game's own simulate agrees with: yours get as many floors as elsewhere here (100 ₽ each), a
    // friend's one floor of rare geodes
    g.run(`btEng = { ugSim: (team, theme) => {
      const deep = { volcanic: { a: 10, b: 3, c: 1 }, flooded: { a: 1, b: 7, c: 10 } }[theme.key] || {};
      const loot = team.flatMap((m) => Array.from({ length: m.lent ? 1 : deep[m.uid[0]] || 1 }, () => (m.lent ? Array.from({ length: ${geodes} }, () => ({ k: 'geode', t: 2 })) : [{ k: 'money', n: 100 }])));
      return { floors: loot.length, loot };
    } }`);
    const ugSim = g.run('btEng.ugSim');
    g.ns.Underground.simulate = async (team, theme) => { asked.push(...team.filter((m) => m.lent)); return ugSim(team, theme); };
    if (!port) g.run('btEng = null');
    const out = await ugTeamsOf(g), teams = [...out.plan.steps, ...out.plan.later].map((x) => Array.from(x.mons || [], (m) => m.uid).filter((u) => u.startsWith('f:')));
    return { g, out, teams, asked, lent };
  };
  const { g, out, teams, asked, lent } = await of(3);
  assert.ok(teams.every((t) => t.length < 2) && new Set(teams.flat()).size === 2 && teams.flat().length === 2, JSON.stringify(teams));
  assert.deepEqual(asked, []);
  const step = out.plan.steps.find((x) => x.mons.some((m) => m.lent));
  if (step) {
    assert.equal(g.run(`ugApply(${step.bay})`), true);
    assert.ok(g.state.eventTeams[`under:${step.bay}`].some((u) => u.startsWith('f:')));
    // Borrowed elsewhere since: its bay asks to work it out again
    const u = step.mons.find((m) => m.lent).uid;
    g.state.fl.used[u] = 1;
    assert.equal(g.run(`ugApply(${step.bay})`), false);
  }
  assert.match(ugTab(g).run('ugTeamsHTML(ugState())'), /Léa\d/);
  assert.equal(lent.some((m) => 'hp' in m), false);
  // With one in a team there is nothing to tell; else how many were weighed, or why none could be; nothing without any
  const told = ({ g: x }) => { const page = ugTab(x).run('ugTeamsHTML(ugState())'), all = x.run('[T().ugLendNone(2), ...Object.values(T().ugLendShut)]'); return Array.from(all).flatMap((s, i) => (page.includes(s) ? [i] : [])); };
  assert.deepEqual(told({ g }), []);
  const shut = [[{}], [{ hereLock: () => 'league' }], [{ lock: () => 'used' }], [{ lock: () => 'region', regionOk: () => false }], [{}, false], [{ offers: () => [] }]], lines = [];
  for (const how of shut) { const x = await of(0, ...how); assert.deepEqual([x.teams.flat(), x.asked], [[], []]); lines.push(told(x)); }
  assert.deepEqual(lines, [[0], [1], [2], [3], [4], []]);
});
test('mining record: runs go under the game day they left on, the latest day first and each day deepest first; a record from before keeps its teams and starts the days from their deepest runs', () => {
  // Game days turn at 10000 on this clock, now 20000. An older record holds two teams' deepest runs, one with no time.
  const dayKey = (t = 20000) => (t < 10000 ? '2026-12-06' : '2026-12-07');
  const old = { teams: [
    { k: 'a|b|c', who: '', mons: [{ id: 289 }, { id: 445 }, { id: 149 }], best: 120, runs: 4, th: 'volcanic', from: 1, at: 5000 },
    { k: 'x|y|z', who: '', mons: [{ id: 25 }, { id: 26 }, { id: 172 }], best: 30, runs: 1, th: '', from: 1, at: 0 },
  ], seen: ['e0'] };
  const g = ugGame({ simulate: async () => ({ floors: 0 }), dayKey, stored: { 'cc-ugLog': JSON.stringify(old) } });
  g.ns.Underground.progress = (s) => ({ floor: s.res.floors, done: true });
  const slot = (id, uids, floors, start) => ({ id, bay: 0, theme: 'flooded', from: 1, start, end: start + 1,
    mons: uids.map((uid, i) => ({ uid, id: 10 + i, level: 50 })), res: { floors, at: Array.from({ length: floors }, (_, i) => (i + 1) * 20) } });
  const days = () => JSON.parse(g.run('JSON.stringify(ugLogDays(trainerKey()).map((x) => [x.d, x.runs.map((r) => r.floors)]))'));
  assert.deepEqual(days(), [['2026-12-06', [120]]]);
  // e3 left before the day turned and came back after
  g.state.under.slots = [slot('e1', ['p', 'q', 'r'], 40, 12000), slot('e2', ['p', 'q', 's'], 90, 15000), slot('e3', ['t', 'u', 'v'], 70, 9000)];
  g.run('ugRecord()');
  assert.deepEqual(days(), [['2026-12-07', [90, 40]], ['2026-12-06', [120, 70]]]);
  const log = JSON.parse(g.values.get('cc-ugLog'));
  assert.deepEqual(log.teams.map((e) => [e.k, e.best]), [['a|b|c', 120], ['p|q|s', 90], ['t|u|v', 70], ['p|q|r', 40], ['x|y|z', 30]]);
  assert.deepEqual(log.seen, ['e0', 'e1', 'e2', 'e3']);
});
test('mining record: a run keeps the geodes collecting pays out: of the floors credited, a plate of a kind you have counting as a geode of its tier (a new one as a plate), Mega ones only while Mega Evolution is open; a run recorded before has none', () => {
  for (const mega of [false, true]) {
    const g = ugGame({ simulate: async () => ({ floors: 0 }), mega });
    // The Flame Plate held, Arceus's Meadow form owned, the Splash Plate new
    g.state.under.plates = { flame: 1 };
    g.ns.FORMS.plateForm = (type) => `arceus-${type}`;
    g.ns.Game.owns = (form) => form === 'arceus-meadow';
    // Recalled on floor 3 of a result going to 4
    g.ns.Underground.progress = () => ({ floor: 3, done: true });
    const loot = [[{ k: 'geode', t: 0 }, { k: 'money', n: 100 }, { k: 'plate', type: 'meadow', t: 1 }], [{ k: 'geode', t: 3 }, { k: 'plate', type: 'flame', t: 2 }],
      [{ k: 'geode', t: 4 }, { k: 'plate', type: 'splash', t: 1 }], [{ k: 'geode', t: 3 }]];
    g.state.under.slots = [{ id: 'e1', bay: 0, theme: 'volcanic', from: 1, start: 1000, end: 2000, mons: [{ uid: 'a', id: 289, level: 100 }], res: { floors: 4, at: [20, 40, 60, 80], loot } }];
    g.run('ugRecord()');
    assert.deepEqual(JSON.parse(g.values.get('cc-ugLog')).runs.map((r) => [r.floors, r.g, r.b]), [[3, [1, 1, 1, 1, mega ? 1 : 0], { m: 100, p: { splash: 1 } }]]);
  }
  const g = ugGame({ simulate: async () => ({ floors: 0 }) });
  const run = (k, more) => ({ k, mons: [{ id: 1 }], floors: 3, ...more });
  const kept = JSON.parse(g.run(`JSON.stringify(ugLogOf(${JSON.stringify({ teams: [], seen: [], runs: [run('a'), run('b', { g: [1, 2] }), run('c', { g: [0, 1, 0, 0, -1] }), run('d', { g: [0, 1, 0, 0, 2] })] })}).runs.map((r) => r.g))`));
  assert.deepEqual(kept, [null, null, null, [0, 1, 0, 0, 2]]);
});
// The record's days as { the day in all, its rows }, each with its geodes, the money, the other icons (picture, count) and
// what its button says; open: the run that shows whole
function ugLogPage(g) {
  panelLoad(ugTab(g), { ico: "const ico = (k) => `<i data-ico=\"${k}\"></i>`;", PHONE: "const PHONE = '', PHONE_PIC = 1;", matchMedia: 'const matchMedia = () => ({ matches: false });' }, source.slice(source.indexOf("  // A team's names, each kept whole"), source.indexOf("  // The fossils' next shiny (fossilShiny)")));
  const read = (html) => ({
    text: (/^<div class="cc-ughd"><b>([^<]*)<\/b>/.exec(html) || [])[1] ?? null, money: +(/cc-ugm">([\d.]+) ₽/.exec(html) || [])[1] || 0, more: (/>(\+\d+|收起)<\/button>/.exec(html) || [])[1] ?? null,
    geodes: [...html.matchAll(/geode-(\w+)\.png"[^>]*><\/span>(?:<small>×(\d+)<\/small>)?/g)].map((m) => [m[1], +(m[2] || 1)]),
    rest: [...html.matchAll(/<img data-spr="(?![^"]*geode-)([^"]+)"[^>]*><\/span>(?:<small>×(\d+)<\/small>)?/g)].map((m) => [m[1], +(m[2] || 1)]),
  });
  return (d, open = null) => {
    g.run(`ugLogAt = ${JSON.stringify(d)}; ugLootOpen = ${JSON.stringify(open)}`);
    const lines = g.run('ugLogHTML()').split('<div class="cc-uglog">').slice(1);
    return { total: lines.filter((x) => !x.startsWith('<span class="cc-ugsp">')).map(read)[0] || null, rows: lines.filter((x) => x.startsWith('<span class="cc-ugsp">')).map(read) };
  };
}
test('mining record: a day shows the geodes its runs brought above them, all else opened, added up the same way; the geodes alone when a run was recorded before the rest was kept, nothing above when one has not even those; a Mega Stone from a geode joins its day; a run says how many kinds more it brought and shows them opened', () => {
  const run = (d, floors, g, b) => ({ d, k: `${d}-${floors}`, mons: [{ id: 1 }], floors, ...(g ? { g } : {}), ...(b ? { b } : {}) });
  const runs = [run('d1', 4, [0, 0, 0, 0, 0]), run('d2', 6, [1, 0, 0, 0, 0]), run('d2', 2), run('d3', 4, [3, 0, 0, 2, 0], { m: 100, s: 2, i: { potion: 1 } }), run('d3', 5, [2, 1, 0, 1, 0]),
    run('d4', 9, [1, 0, 0, 0, 0], { m: 250, s: 3, i: { potion: 2 }, f: { 138: 1 }, p: { fire: 2 } }), run('d4', 8, [0, 0, 1, 0, 0], { m: 50, s: 1, i: { potion: 1, elixir: 1 } })];
  const stones = [{ d: 'd4', k: 'steelixite', s: false }, { d: 'd5', k: 'sablenite', s: true }];
  const g = ugGame({ simulate: async () => ({ floors: 0 }), stored: { 'cc-ugLog': JSON.stringify({ teams: [], seen: [], runs, stones }) } }), day = ugLogPage(g);
  const d4 = { text: '带回 2 个晶洞', money: 300, geodes: [['rare', 1], ['common', 1]] };
  assert.deepEqual(day('d4', 'day d4').total, { ...d4, more: '收起', rest: [['steelixite', 1], ['plate-fire', 1], ['helix-fossil', 1], ['event-shard', 4], ['potion', 3], ['elixir', 1]] });
  assert.deepEqual(day('d4'), {
    total: { ...d4, more: '+6', rest: [] },
    rows: [{ text: null, money: 0, more: '+5', geodes: [['common', 1]], rest: [] }, { text: null, money: 0, more: '+4', geodes: [['rare', 1]], rest: [] }],
  });
  assert.deepEqual(day('d4', 'd4-9 0').rows, [{ text: null, money: 250, more: '收起', geodes: [['common', 1]], rest: [['plate-fire', 1], ['helix-fossil', 1], ['event-shard', 3], ['potion', 2]] },
    { text: null, money: 0, more: '+4', geodes: [['rare', 1]], rest: [] }]);
  const d3 = day('d3');
  assert.deepEqual(d3.total, { text: '带回 9 个晶洞', money: 0, more: null, geodes: [['legendary', 3], ['uncommon', 1], ['common', 5]], rest: [] });
  assert.deepEqual(d3.rows.map((x) => [x.more, x.geodes.length]), [[null, 3], ['+3', 2]]);
  const d2 = day('d2');
  assert.deepEqual([d2.total, d2.rows.map((x) => x.geodes)], [null, [[['common', 1]], []]]);
  assert.deepEqual(day('d1').total, { text: '带回 0 个晶洞', money: 0, more: null, geodes: [], rest: [] });
  // A day with a stone and no run
  assert.deepEqual(day('d5'), { total: { text: null, money: 0, more: '+1', geodes: [], rest: [] }, rows: [] });
  assert.deepEqual(day('d5', 'day d5').total.rest, [['sablenite', 1]]);
  g.run('lang = "en"');
  assert.equal(day('d3').total.text, '9 geodes');
});
test("underground and pachinko icons: a drawing that names no size (the Link Cable's .svg) shows as the game has it; cut out of a canvas it came out in part, and blank in Firefox 128", () => {
  const g = ugGame({ simulate: async () => ({ floors: 0 }) });
  panelLoad(g, { esc: escLine(), evi: eviLine() }, '');
  assert.match(g.run("evi('assets/ui/link-cable.svg')"), /<img src="assets\/ui\/link-cable\.svg" alt="">/);
  assert.match(g.run("evi('assets/items/metal-coat.png')"), /<img data-spr="assets\/items\/metal-coat\.png"/);
});
test('mining record: what a run brought is kept only when well formed, so a tampered record shows its geodes alone', () => {
  const g = ugGame({ simulate: async () => ({ floors: 0 }) });
  const good = { m: 5, s: 1, i: { potion: 2 }, f: { 138: 1, '142*': 1 }, p: { fire: 0 } };
  const bad = [undefined, 5, [], { m: -1 }, { s: 1.5 }, { i: [1] }, { i: { '"><b>': 1 } }, { i: { potion: '2' } }, { f: { helix: 1 } }, { p: { fire: 5 } }];
  const runs = [good, { m: 0, i: {} }, ...bad].map((b, i) => ({ k: `${i}`, mons: [{ id: 1 }], floors: 3, g: [0, 1, 0, 0, 0], b }));
  const kept = JSON.parse(g.run(`JSON.stringify(ugLogOf(${JSON.stringify({ teams: [], seen: [], runs, stones: [{ d: 'd1', k: 'sablenite', s: 1 }, { k: 'x' }, null] })}))`));
  assert.deepEqual(kept.runs.map((r) => r.b), [good, {}, ...bad.map(() => null)]);
  assert.deepEqual(kept.stones, [{ d: 'd1', who: '', k: 'sablenite', s: false }]);
});
// The Underground's payouts as the game makes them (Underground.collect, recycleGems and openGeode, with Game.earn and
// addItem under them): in its counters, among everything else's. up: how the part of a piece a friend's share leaves is
// drawn, in the order the game draws them.
function ugPayGame(stored = {}) {
  const g = ugGame({ simulate: async () => ({ floors: 0 }), mega: true, stored, under: { gems: {}, geodes: [0, 0, 0, 0, 3], opened: [0, 0, 0, 0, 0], plates: {}, miles: {} } }), S = g.state, C = g.ns.CONFIG;
  Object.assign(C.UNDERGROUND, { PLACE: 'Souterrains', GEM_SHARDS: [5, 10, 20, 50], MEGA_STONES: { KEYS: ['steelixite', 'sablenite'] }, MILESTONES: [{ floor: 3, geode: 3 }, { floor: 4 }] });
  Object.assign(S, { stats: { battles: 0, earned: 1000, itemIn: { potion: 4 } }, team: [], mega: { g: {}, s: {} } });
  g.ns.Game.owns = () => false; g.ns.FORMS.plateForm = (type) => `arceus-${type}`;
  g.ns.Underground.progress = (s) => ({ floor: s.res.floors, done: true });
  const earn = (n) => { S.stats.earned += n; }, add = (id, n = 1) => { S.stats.itemIn[id] = (S.stats.itemIn[id] || 0) + n; };
  const send = (id, loot, more = {}) => S.under.slots.push({ id, bay: 0, theme: 'volcanic', from: 1, start: 1000 + S.under.slots.length, end: 2000, mons: [{ uid: `m${id}`, id: 25, level: 100 }], res: { floors: loot.length, at: loot.map((_, i) => (i + 1) * 20), loot }, ...more });
  const collect = (id, { up = [], shiny = false } = {}) => {
    const s = S.under.slots.find((x) => x.id === id), draws = [...up], times = (n) => { const x = n * (1 + (s.fb || 0)); return Math.floor(x) + (x % 1 > 1e-9 && draws.shift() ? 1 : 0); };
    S.under.slots = S.under.slots.filter((x) => x !== s);
    S.mons.push(...s.mons);
    const all = s.res.loot.flat(), of = (k) => all.filter((x) => x.k === k), sum = (k) => of(k).reduce((a, x) => a + x.n, 0), items = {};
    for (const x of of('item')) items[x.id] = (items[x.id] || 0) + 1;
    earn(times(sum('money')));
    if (sum('shards')) add('event-shard', times(sum('shards')));
    for (const [k, n] of Object.entries(items)) add(k, times(n));
    for (const x of of('plate')) S.under.plates[x.type] = 1;
    for (const x of of('fossil')) S.mons.push({ uid: `f${id}${x.id}`, id: x.id, level: 40, shiny, caughtAt: Date.now(), where: 'Souterrains' });
    if (s.res.floors >= 3) S.under.miles[3] = 1;
  };
  const gains = () => { g.run('trackDrops()'); const x = g.run('dropGains()'); return { earned: x.earned, items: Object.fromEntries(Array.from(x.items, (e) => Array.from(e))), megas: Array.from(x.megas, (e) => Array.from(e)), shiny: x.shiny }; };
  const kept = () => JSON.parse(g.values.get('cc-ugLog')), brought = () => kept().runs.map((r) => ({ g: r.g, ...r.b }));
  return { g, S, earn, add, send, collect, gains, kept, brought };
}
const ugLoot1 = [[{ k: 'money', n: 100 }, { k: 'item', id: 'potion' }], [{ k: 'money', n: 110 }, { k: 'shards', n: 5 }, { k: 'geode', t: 1 }, { k: 'item', id: 'potion' }], [{ k: 'money', n: 90 }, { k: 'fossil', id: 142 }, { k: 'plate', type: 'fire', t: 2 }, { k: 'plate', type: 'fire', t: 2 }]];
const NO_GAINS = { earned: 0, items: {}, megas: [], shiny: 0 };
test('drops: an expedition collected between two readings adds nothing to the chapter, whether it came back before the last one or since, and the mining record has it whole; a wild drop of the same item with it counts', () => {
  const whole = { g: [0, 1, 1, 1, 0], m: 300, s: 5, i: { potion: 2 }, f: { '142*': 1 }, p: { fire: 2 } };
  for (const back of [true, false]) {
    const { S, g, send, collect, gains, brought, earn, add } = ugPayGame();
    if (!back) g.ns.Underground.progress = () => ({ floor: 0, done: false });
    send('e1', ugLoot1);
    assert.deepEqual(gains(), NO_GAINS);
    if (back) assert.deepEqual(brought(), [{ ...whole, f: { 142: 1 } }]);
    g.ns.Underground.progress = (s) => ({ floor: s.res.floors, done: true });
    collect('e1', { shiny: true });
    earn(77); add('potion'); add('berry-oran');
    S.mons.push({ uid: 'w', id: 1, shiny: true, caughtAt: Date.now(), where: 'Cave' });
    assert.deepEqual(gains(), { earned: 77, items: { potion: 1, 'berry-oran': 1 }, megas: [], shiny: 1 });
    assert.deepEqual(gains(), { earned: 77, items: { potion: 1, 'berry-oran': 1 }, megas: [], shiny: 1 });
    assert.deepEqual(brought(), [whole]);
  }
});
test("drops: a friend's share, its part of a piece drawn by chance, stays out of the chapter however it falls, and the record has what was paid; two expeditions collected at once are each told", () => {
  // 303 ₽ and 5 shards at 15 % more: 348.45 and 5.75; 3 potions 3.45
  const loot = [[{ k: 'money', n: 303 }, { k: 'shards', n: 5 }, ...Array.from({ length: 3 }, () => ({ k: 'item', id: 'potion' }))]];
  for (const up of [[0, 0, 0], [1, 1, 1], [1, 0, 1]]) {
    const { send, collect, gains, brought } = ugPayGame();
    send('e1', loot, { fb: 0.15 });
    gains();
    collect('e1', { up });
    assert.deepEqual(gains(), NO_GAINS, `${up}`);
    assert.deepEqual(brought(), [{ g: [0, 0, 0, 0, 0], m: 348 + up[0], s: 5 + up[1], i: { potion: 3 + up[2] } }]);
  }
  // With a wild fight won and two potions dropped in the same second: more than it can have paid, so the likeliest is its
  const one = ugPayGame();
  one.send('e1', loot, { fb: 0.15 });
  one.gains();
  one.collect('e1');
  one.earn(500); one.add('potion', 2);
  assert.deepEqual(one.gains(), { earned: 500, items: { potion: 2 }, megas: [], shiny: 0 });
  const two = ugPayGame();
  two.send('e1', loot, { fb: 0.15 }); two.send('e2', ugLoot1);
  two.gains();
  two.collect('e1', { up: [1, 0, 0] }); two.collect('e2');
  two.add('elixir');
  assert.deepEqual(two.gains(), { earned: 0, items: { elixir: 1 }, megas: [], shiny: 0 });
  assert.deepEqual(two.brought(), [{ g: [0, 0, 0, 0, 0], m: 349, s: 5, i: { potion: 3 } }, { g: [0, 1, 1, 1, 0], m: 300, s: 5, i: { potion: 2 }, f: { 142: 1 }, p: { fire: 2 } }]);
});
test('drops: a bay emptied with nothing paid takes nothing out of the chapter', () => {
  const { S, send, gains, add, earn, brought } = ugPayGame();
  send('e1', ugLoot1);
  gains();
  S.under.slots = [];
  add('potion', 2); earn(20);
  assert.deepEqual(gains(), { earned: 20, items: { potion: 2 }, megas: [], shiny: 0 });
  assert.equal(brought()[0].m, 300);
});
test("drops: shards from recycled gems and a Supreme Geode's Mega Stone are not the chapter's; shards dropped and a stone found meanwhile are; the stone joins the day in the record, the shards do not", () => {
  const { S, gains, add, kept } = ugPayGame();
  Object.assign(S.under.gems, { 'fire:0': 6, 'water:2': 3 });
  gains();
  // Four common and two rare gems recycled, one common spent, as three shards drop
  Object.assign(S.under.gems, { 'fire:0': 2, 'water:2': 1 }); S.under.recycled = 6;
  add('event-shard', 4 * 5 + 2 * 20 + 3);
  assert.deepEqual(gains(), { ...NO_GAINS, items: { 'event-shard': 3 } });
  // Two Supreme Geodes opened, the second with a stone, as a raid gives another
  S.under.opened[4] = 2; S.under.stoneDry = 0;
  S.mega.s.steelixite = [1, 0]; S.mega.g.venusaurite = [1, 0];
  assert.deepEqual(gains(), { ...NO_GAINS, items: { 'event-shard': 3 }, megas: [['venusaurite', false, 1]] });
  assert.deepEqual([kept().runs, kept().stones], [[], [{ d: 'd1', who: '', k: 'steelixite', s: true }]]);
  // One opened that gave none, as a wild one of the same kind drops
  S.under.opened[4] = 3; S.under.stoneDry = 1; S.mega.g.steelixite = [1, 0];
  assert.deepEqual(gains().megas, [['steelixite', false, 1], ['venusaurite', false, 1]]);
});
test('drops: the Underground stays out over a record stored before, a reset and its undo, a counter started over and a new chapter', () => {
  // As stored by a version that counted it in: 200 ₽ and a potion so far
  const stored = { who: '', ch: 0, at: Date.now() - 60000, base: { battles: 0, caught: 0, hatched: 0, earned: 800, coinIn: 0, items: { potion: 3 }, megas: {} }, xp: 0, team: {}, bought: {} };
  const { g, S, send, collect, gains, earn, add } = ugPayGame({ 'cc-drops': JSON.stringify(stored) });
  send('e1', ugLoot1); send('e2', ugLoot1); send('e3', ugLoot1);
  const was = { ...NO_GAINS, earned: 200, items: { potion: 1 } };
  assert.deepEqual(gains(), was);
  collect('e1');
  assert.deepEqual(gains(), was);
  g.run('undo = resetDrops()');
  assert.deepEqual(gains(), NO_GAINS);
  collect('e2'); earn(30); add('potion');
  assert.deepEqual(gains(), { ...NO_GAINS, earned: 30, items: { potion: 1 } });
  g.run('undo()');
  assert.deepEqual(gains(), { ...NO_GAINS, earned: 230, items: { potion: 2 } });
  collect('e3'); earn(5);
  assert.deepEqual(gains(), { ...NO_GAINS, earned: 235, items: { potion: 2 } });
  // Collected just before the reset, read by it
  send('e4', ugLoot1); gains();
  collect('e4'); g.run('undo = resetDrops(); undo()');
  assert.deepEqual(gains(), { ...NO_GAINS, earned: 235, items: { potion: 2 } });
  // The game's counters started over: from nought, as before
  S.stats.earned = 40; S.stats.itemIn = { potion: 1 };
  assert.deepEqual(gains(), { ...NO_GAINS, earned: 40, items: { potion: 1 } });
  // A chapter begun in the reading an expedition is collected in
  send('e5', ugLoot1); gains();
  collect('e5'); g.adv.chapter = 1;
  assert.deepEqual(gains(), NO_GAINS);
  earn(9);
  assert.deepEqual(gains(), { ...NO_GAINS, earned: 9 });
});
test('Underground fossils: the next shiny is the revival the game rolls under the shiny rate of its region, from the save fossil count, for each rate among the regions that give one; what the expeditions out bring back comes first', () => {
  const g = ugGame({ simulate: async () => ({ floors: 0 }) });
  const L = g.ns.CONFIG.UNDERGROUND.LOOT;
  L.ITEMS.push({ id: 'fossil', kind: 'fossil', w: [1] });
  L.FOSSILS = { kanto: [[138, 20], [140, 20]], hoenn: [[345, 20]], kalos: [[696, 20]] };
  g.ns.STORY.regionUnlocked = (reg) => reg !== 'hoenn';
  // Kalos's Pokédex complete doubles its rate: revival 7 (counted from 0) is shiny only for a Kalos fossil, 9 for any
  g.ns.Game.shinyRate = (reg) => (reg === 'kalos' ? 2 : 1) / 4096;
  const rolls = { 7: 3 / 8192, 9: 1 / 8192 };
  g.ns.Game.fixedRoll = (key, n) => (key === 'fossil' ? rolls[n] ?? 0.5 : 0.5);
  const of = () => JSON.parse(g.run('JSON.stringify(fossilShiny(ugState()))'));
  g.state.fossilN = 5;
  assert.deepEqual(of(), { n: 5, out: 0, groups: [{ rate: 2 / 4096, regs: ['kalos'], k: 3 }, { rate: 1 / 4096, regs: ['kanto'], k: 5 }] });
  // No count yet: the game starts it at 0
  delete g.state.fossilN;
  assert.deepEqual(of().groups.map((x) => x.k), [8, 10]);
  // An expedition out brings back two, its Kanto fossil first: the Kalos rate's next shiny is among them
  g.state.fossilN = 6;
  g.state.under.slots = [{ id: 'e1', bay: 0, theme: 'volcanic', from: 1, start: 1000, end: 2000, mons: [{ uid: 'a', id: 289, level: 100 }],
    res: { floors: 2, at: [20, 40], loot: [[{ k: 'fossil', id: 138, lv: 20, reg: 'kanto' }], [{ k: 'money', n: 100 }, { k: 'fossil', id: 696, lv: 20, reg: 'kalos' }]] } }];
  assert.deepEqual(of(), { n: 6, out: 2, groups: [{ rate: 2 / 4096, regs: ['kalos'], k: 2 }, { rate: 1 / 4096, regs: ['kanto'], k: 4 }] });
  panelLoad(g, { esc: escLine(), helpBtn: "const helpBtn = () => '';" }, source.slice(source.indexOf('  function ugFossilHTML('), source.indexOf('  function mineHTML(')));
  assert.equal(g.run('ugFossilHTML(ugState())'), '<div class="cc-sec"><div class="cc-label"><span>化石</span><span class="cc-meta">已复活 6 只</span></div>'
    + '<div class="cc-kv"><span>下一只异色<small>kalos · 探险中的队伍带回的 2 只里就有</small></span><b class="cc-okc">往后第 2 只</b></div>'
    + '<div class="cc-kv"><span>下一只异色<small>kanto</small></span><b>往后第 4 只</b></div></div>');
  // Recalled on floor 1, it brings one; back with one of its team in your PC already, collecting gives nothing
  g.ns.Underground.progress = () => ({ floor: 1, done: true });
  assert.equal(of().out, 1);
  g.state.mons.push({ uid: 'a', id: 289, level: 100 });
  assert.equal(of().out, 0);
});
test('Underground geodes: the next gems of a tier are drawn as the game opens them, from the count opened: a tier up under GEODE_UP, the tier below when one has no gems, and a Supreme one with a Mega Stone not yet found both ways', () => {
  // The game's fixedRoll as a table (0.5 where none is given)
  const rolls = {
    // The 6th common geode goes up to uncommon (0.05 under 0.1) and no further (0.5 not under 0.06): the last uncommon gem
    'geode0:5:0': 0.05, 'geode0:5:1': 0.5, 'geode0:5:9': 0.99,
    // The 7th stays common: the first common gem
    'geode0:6:0': 0.2, 'geode0:6:9': 0,
    // The first Supreme one gives a stone (0.05 under RATE), the first not found both ways: a, its normal one found, so
    // the shiny one; the second gives one too, a found both ways by then, so b, the normal one (0.9 not under SHINY_FIRST)
    'geode4:0:9': 0, 'geode4:0:20': 0.05, 'geode4:0:21': 0,
    'geode4:1:9': 0.5, 'geode4:1:20': 0.05, 'geode4:1:21': 0, 'geode4:1:22': 0.9,
  };
  const g = ugGame({ simulate: async () => ({ floors: 0 }), mega: true, under: { opened: [5, 0, 0, 0, 0], geodes: [1, 0, 0, 0, 2] },
    ug: { GEODE_UP: [0.1, 0.06, 0.03], MEGA_STONES: { KEYS: ['a', 'b'], RATE: 0.1, PITY: { FROM: 10, STEP: 0.025 } } } });
  Object.assign(g.ns.Game, { fixedRoll: (name, n, slot) => rolls[`${name}:${n}:${slot}`] ?? 0.5, regionDone: (r) => r === 'kalos' });
  g.ns.Underground.gemKinds = () => [['bug:0', 'fire:0'], ['water:1', 'rock:1'], [], ['ice:3'], ['dragon:4', 'fairy:4']];
  Object.assign(g.ns.Mega, { byKey: { a: {}, b: {} }, found: (k, shiny) => k === 'a' && !shiny, SHINY_FIRST: 0.5 });
  const next = (tier, n) => JSON.parse(JSON.stringify(g.run(`ugGeodeNext(${tier}, ${n})`)));
  assert.deepEqual(next(0, 2), [{ key: 'rock:1', tier: 1, stone: null }, { key: 'bug:0', tier: 0, stone: null }]);
  // No rare gem to draw: an uncommon one (0.5 of two)
  assert.deepEqual(next(2, 1), [{ key: 'rock:1', tier: 1, stone: null }]);
  assert.deepEqual(next(4, 2), [{ key: 'dragon:4', tier: 4, stone: { key: 'a', shiny: true } }, { key: 'fairy:4', tier: 4, stone: { key: 'b', shiny: false } }]);
  // Mega Evolution not open: no stone
  g.ns.Mega.open = () => false;
  assert.equal(next(4, 1)[0].stone, null);
});
test('Underground geodes: past a run of Supreme geodes without a Mega Stone its chance goes up, from the run the save keeps or, with none, from the Supreme ones opened while no stone is found', () => {
  const g = ugGame({ simulate: async () => ({ floors: 0 }), mega: true, under: { opened: [0, 0, 0, 0, 12], geodes: [0, 0, 0, 0, 1] },
    ug: { GEODE_UP: [0.1, 0.06, 0.03], MEGA_STONES: { KEYS: ['a', 'b'], RATE: 0.1, PITY: { FROM: 10, STEP: 0.025 } } } });
  Object.assign(g.ns.Game, { fixedRoll: (name, n, slot) => (slot === 20 ? 0.302 : 0.5), regionDone: (r) => r === 'kalos' });
  g.ns.Underground.gemKinds = () => [['bug:0'], ['water:1'], ['fire:2'], ['ice:3'], ['dragon:4']];
  Object.assign(g.ns.Mega, { byKey: { a: {}, b: {} }, found: () => false, SHINY_FIRST: 0.1 });
  const first = (n) => g.run(`ugGeodeNext(4, ${n}).findIndex((x) => x.stone)`);
  // 12 opened and no run kept: the game starts it at 12 while no stone is found. The chance, 10 % and 2.5 % more for
  // each Supreme geode from the 10th in a row, passes 0.302 at the 18th: the 6th geode on
  assert.equal(first(10), 5);
  // The run the save keeps: 17 in a row without one, so the next geode gives it
  g.state.under.stoneDry = 17;
  assert.equal(first(10), 0);
  // No run kept and a stone found: it starts at 0, so the 18th geode on gives it
  delete g.state.under.stoneDry;
  g.ns.Mega.found = (k, shiny) => k === 'a' && !shiny;
  assert.equal(first(20), 17);
});

// Battles on a fake game: its team rules as the game has them (one of each Pokémon, Reshiram and Zekrom kept apart from
// Kyurem, one legendary in Elite, one Mega to a team: Pokémon with an id from 70000 are Megas), and an engine where a run
// is won when the team's power reaches what that run's seed asks (or, with rule, when rule(team, seed) says so). The
// legend's battle starts at the first step, the share of its health the team's power falls short of left in it, and each
// battle is settled pace(team, seed) steps on (the next by default). As in the game, the legend's step is left either
// way: with the victory, or with the legend fleeing once the team is down; and a zone shut on the game's clock
// (shut(time)) sends the team out at the first step. A friend's Pokémon borrowed for a fight (its uid from f:) is found
// where the game keeps it, in S.fl.copies, never in the box. mods gives more of the game's modules.
function battleGame({ mons, need, strong = (m) => m.power, rule = null, pace = null, zoneTeam = null, elite = false, shut = () => false, mods = () => ({}), globals = {} }) {
  const zone = { id: 145, region: 'unova', level: 100, zone: 'Zone', dex: [1, 649] };
  let clock = null;
  const now = () => clock ?? Date.now();
  const g = game({ globals, more: () => ({ LegendZones: {
    ZONES: [zone], ROAM_ZONES: [], get: () => zone, state: () => (elite ? 'done' : 'open'), foe: (z) => z.id, eliteFoe: (z) => z.id,
    eliteBest: () => 0, eliteShown: () => elite, eliteOpen: () => true, whenText: () => '', leagueOpen: () => false, leagueBest: () => 0,
    shut: () => shut(now()),
  }, ...mods() }) });
  g.clock = () => clock;
  const G = g.ns.Game, mega = (m) => m.id >= 70000, being = (m) => m && (mega(m) ? 'mega' : `mon:${m.id}`), species = (m) => m && (mega(m) ? 'mega' : `sp:${m.id}`);
  const apart = (a, b) => !!a && !!b && [[643, [646]], [644, [646]]].some(([x, ys]) => (a.id === x && ys.includes(b.id)) || (b.id === x && ys.includes(a.id)));
  const getMon = (u) => (String(u).startsWith('f:') ? G.S.fl?.copies?.[u] : G.S.mons.find((m) => m.uid === u)), isLegend = (id) => [150, 249, 250, 643, 644, 646].includes(id);
  const oneSpecies = (list) => {
    const keys = new Set(), kept = [];
    return list.filter((u) => { const m = getMon(u), k = species(m); if (!k || keys.has(k) || kept.some((x) => apart(m, x))) return false; keys.add(k); kept.push(m); return true; });
  };
  let dice = null, boxed = false;
  Object.assign(G, {
    sandbox: (state, fn) => { const real = G.S; G.S = state; boxed = state !== real; try { return fn(); } finally { G.S = real; boxed = false; } }, inSandbox: () => boxed,
    awayDice: (seed) => ({ seed: +String(seed).split('|').pop() }), setDice: (d) => { dice = d; }, now, setClock: (t) => { clock = t; },
    enterRegion: () => false, healTeam: () => {}, activeTeam: () => G.S.team, maxHp: () => 100, can: () => null, statsOf: (m) => ({ hp: m.power }),
    teamMons: () => G.S.team.map(getMon).filter(Boolean), curHp: (m) => m.hp ?? 100,
    getMon, allMons: () => [...G.S.mons], underMons: () => (G.S.under?.slots || []).flatMap((s) => s.mons || []), isLegend, speciesOf: species, beingOf: being, oneSpecies, rankOf: (m) => m?.rank || 0,
    eliteTeam: (list) => { let n = 0; return oneSpecies(list).filter((u) => !isLegend(getMon(u)?.id) || n++ < 1); },
    holdsOne: (list, m) => list.some((u) => being(getMon(u)) === being(m) || apart(m, getMon(u))),
    sideOf: (reg) => (G.S.link ? (reg === G.S.link.to ? 'to' : 'from') : null),
    eventTeam: (key) => (G.S.eventTeams[key] ||= []),
  });
  Object.assign(g.ns.Adventure, {
    ensure: () => G.S.adv, counterParts: (m) => ({ value: m.power, dot: 0, para: 0 }),
    counterTeam: (entries, size) => [...entries].sort((a, b) => b.value - a.value).slice(0, size).map((e) => e.uid),
    step: () => {
      const S = G.S, power = S.team.map(getMon).filter(Boolean).reduce((sum, m) => sum + strong(m), 0);
      if (shut(now())) { S.adv.nodes = []; return [{ type: 'zoneShut' }]; }
      if (!S.adv.battle) { S.adv.battle = { enemies: [{ hp: Math.max(0, Math.round(100 - (100 * power) / need(dice.seed))) }], left: pace ? pace(S.team, dice.seed) : 1 }; return [{ type: 'battleStart' }]; }
      if (--S.adv.battle.left > 0) return [];
      S.adv.battle.left = pace ? pace(S.team, dice.seed) : 1;
      S.adv.node++;
      if (!(rule ? rule(S.team, dice.seed) : power >= need(dice.seed))) return [{ type: 'allyKo' }, { type: 'fled' }];
      // The stronger, the more health it has left: all of it from a quarter more than it takes
      for (const m of S.team.map(getMon)) if (m) m.hp = 100 * Math.min(1, Math.max(0.01, 5 * (1 - need(dice.seed) / power)));
      return [{ type: 'victory' }];
    },
  });
  Object.assign(g.ns.CONFIG, { TEAM_SIZE: 6, MAX_LEVEL: 100, ELITE: { TIERS: [1, 2, 3, 4, 5], LEGENDS: 1 }, LEGEND_ZONE: { WILD: 4, WILD_LV: [12, 6] } });
  g.state.mons.push(...mons);
  g.state.team = [];
  g.state.eventTeams = zoneTeam ? { 'zone:145': zoneTeam } : {};
  return g;
}
// Works a listed fight out (the first, or the first of a kind), yielding to the page in between as on the page, and
// keeps the result for Apply
async function battleOf(g, kind = null) {
  let res = null;
  g.run(`(() => { const f = btFights().find((x) => ${kind ? `x.kind === '${kind}'` : 'true'}); return btSearchOf(f)(f, { runs: 0, stop: false }).then((r) => { btRes[f.key] = r; return r; }); })()`).then((r) => { res = r; });
  for (let i = 0; i < 2000 && !res; i++) {
    await new Promise((resolve) => setImmediate(resolve));
    for (const [id, t] of [...g.timers]) { g.timers.delete(id); t.fn(); }
  }
  assert.ok(res, 'the fight was worked out');
  return res;
}
// Works a listed fight out as its Calc button does (btCompute), yielding to the page in between, and gives its
// result
async function computeOf(g, key, use = {}) {
  let done = false;
  g.run(`btCompute(${JSON.stringify(key)}, ${JSON.stringify(use)})`).then(() => { done = true; });
  for (let i = 0; i < 2000 && !done; i++) {
    await new Promise((resolve) => setImmediate(resolve));
    for (const [id, t] of [...g.timers]) { g.timers.delete(id); t.fn(); }
  }
  assert.ok(done, 'the fight was worked out');
  return g.run(`btRes[${JSON.stringify(key)}]`);
}
// A fight's row on the Battles page, drawn as the panel draws it with the helpers it draws with (names and sprites
// stubbed)
const btRowSource = source.slice(source.indexOf('  function btCutWhy('), source.indexOf('  // The Battles page: tabs'));
const escSource = source.slice(source.indexOf('  const esc = '), source.indexOf('\n', source.indexOf('  const esc = ')));
// A row's line of parts, and the tooltip with all of them
const lineSource = source.slice(source.indexOf('  const lineBits = '), source.indexOf('  // A source as the rows show it'));
const tryNumSource = source.slice(source.indexOf('  const tryNum = '), source.indexOf('\n', source.indexOf('  const tryNum = ')));
function rowOf(g, pick, pic = "() => ''") {
  if (!g.run('typeof btRowHTML === "function"')) g.run(`${g.run('typeof esc') === 'function' ? '' : escSource}\n${g.run('typeof ico') === 'function' ? '' : "const ico = () => '';"}\n${g.run('typeof queueBtn') === 'function' ? '' : queueBtnSource}\nconst nameOf = (id) => String(id), spr = () => '', sprRank = ${pic}, doneHTML = (s) => s, num = String, ugHM = () => '', condIcon = (k) => \`[\${k}]\`, castRowHTML = () => '', tryHTML = () => '';\n${g.run('typeof lineBits') === 'function' ? '' : lineSource}\n${tryNumSource}\n${btRowSource}`);
  return g.run(`btRowHTML(btFights().find(${pick}))`);
}
// A result of a fight worked out (now or best) as its chance shows on the Battles page, its details in the tip
const btScoreSource = source.slice(source.indexOf('  function btScoreHTML('), source.indexOf('  // A row of a fight\'s card'));
function scoreOf(g, pick, which) {
  if (!g.run('typeof btScoreHTML === "function"')) g.run(`${g.run('typeof esc') === 'function' ? '' : escSource}\n${btScoreSource}`);
  return g.run(`(() => { const f = btFights().find(${pick}); return btScoreHTML(f, btRes[f.key].${which}); })()`);
}
const fillers = () => [1, 2, 3, 4, 5, 6].map((id) => ({ uid: `f${id}`, id, power: 10 }));
test('battles: the best team keeps to the game\'s team rules: Reshiram or Zekrom never with Kyurem, one legendary at most in Elite', async () => {
  // Every run asks 140 power: Kyurem with five others gets there, and Zekrom and Reshiram with it would get there easier
  const zone = await battleOf(battleGame({ need: () => 140, mons: [{ uid: 'kyurem', id: 646, power: 100 }, { uid: 'zekrom', id: 644, power: 95 }, { uid: 'reshiram', id: 643, power: 90 }, ...fillers()] }));
  assert.deepEqual(Array.from(zone.best.uids), ['kyurem', 'f1', 'f2', 'f3', 'f4', 'f5']);
  assert.equal(zone.best.wins, 60);
  // In Elite one legendary: Mewtwo with five others, not Lugia and Ho-Oh as well
  const elite = await battleOf(battleGame({ elite: true, need: () => 140, mons: [{ uid: 'mewtwo', id: 150, power: 100 }, { uid: 'lugia', id: 249, power: 95 }, { uid: 'hooh', id: 250, power: 90 }, ...fillers()] }));
  assert.deepEqual(Array.from(elite.best.uids), ['mewtwo', 'f1', 'f2', 'f3', 'f4', 'f5']);
  // The zone's team as the game holds it, three legendaries in it: the game sends Mewtwo and the others only, which the
  // chance is worked out for, and the team in place keeps the whole team to show who stays out
  const held = ['mewtwo', 'lugia', 'f1', 'hooh', 'f2', 'f3'];
  const cut = await battleOf(battleGame({ elite: true, need: () => 140, zoneTeam: held, mons: [{ uid: 'mewtwo', id: 150, power: 100 }, { uid: 'lugia', id: 249, power: 95 }, { uid: 'hooh', id: 250, power: 90 }, ...fillers()] }));
  assert.deepEqual(Array.from(cut.now.uids), ['mewtwo', 'f1', 'f2', 'f3']);
  assert.deepEqual(Array.from(cut.now.held), held);
});
test('battles: below Elite V the box is weighed as it fights at the tier, a rank past the tier counting a tenth, so of two of a kind the one stronger there is kept', async () => {
  // Two Charizards: one ranked up to V and levelled back to 80 only, one at rank II and level 100. The game's matchup
  // reckoning rates a Pokémon at its full rank (here its power, × 1.15 a rank, times the stat multiplier it is handed)
  const mons = [{ uid: 'r5', id: 6, power: 80, rank: 5 }, { uid: 'r2', id: 6, power: 100, rank: 2 }];
  const pool = async (elite) => {
    const g = battleGame({ elite, need: () => 140, mons });
    g.ns.CONFIG.ELITE.OVER = 0.1;
    g.ns.CONFIG.UNDERGROUND = { RANK_STAT: 1.15 };
    g.ns.Adventure.counterParts = (m) => ({ value: m.power * (m.statMult || 1) * 1.15 ** (m.rank || 0), dot: 0, para: 0 });
    let res = null;
    g.run('btPool(btFights()[0], [{ id: 145, level: 100, boss: true }], { stop: false })').then((r) => { res = r; });
    for (let i = 0; i < 50 && !res; i++) {
      await new Promise((resolve) => setImmediate(resolve));
      for (const [id, t] of [...g.timers]) { g.timers.delete(id); t.fn(); }
    }
    return Array.from(res, (p) => [p.mon.uid, Math.round(p.value)]);
  };
  // Elite I counts rank V as 1.4 and rank II as 1.1: 80 × 1.15^1.4 ≈ 97 against 100 × 1.15^1.1 ≈ 117
  assert.deepEqual(await pool(true), [['r2', 117]]);
  // The legend zone itself counts ranks in full: 80 × 1.15^5 ≈ 161 against 100 × 1.15^2 ≈ 132
  assert.deepEqual(await pool(false), [['r5', 161]]);
});
test('battles: of a kind that is many species, as all Megas are one, each species is searched with, the strongest of it, and no more than three of the kind take the places of the strongest', async () => {
  const mega = (uid, id, power) => ({ uid, id, power, level: 100 });
  const g = battleGame({ need: () => 140, mons: [mega('a1', 70001, 90), mega('a2', 70001, 80), mega('b', 70002, 70), mega('c', 70003, 60), mega('d', 70004, 50), { uid: 'p1', id: 6, power: 40 }, { uid: 'p2', id: 6, power: 30 }, { uid: 'q', id: 7, power: 20 }] });
  g.ns.Game.beingOf = (m) => (m.id > 70000 ? 'mega' : `mon:${m.id}`);
  g.ns.Adventure.counterParts = (m) => ({ value: m.power, dot: 0, para: 0 });
  let res = null;
  g.run('btPool(btFights()[0], [{ id: 145, level: 100, boss: true }], { stop: false }).then((pool) => [pool.map((p) => p.mon.uid), btCands(pool, 4, new Map(pool.map((p) => [p.mon.uid, p.value])))])').then((r) => { res = r; });
  for (let i = 0; i < 50 && !res; i++) {
    await new Promise((resolve) => setImmediate(resolve));
    for (const [id, t] of [...g.timers]) { g.timers.delete(id); t.fn(); }
  }
  assert.deepEqual(Array.from(res, (list) => Array.from(list)), [['a1', 'b', 'c', 'd', 'p1', 'q'], ['a1', 'b', 'c', 'p1']]);
});
test('battles: a team winning every run the search plays is played on more, and a swap winning the runs it loses there is offered', async () => {
  // Every run asks 140 power, but one in twenty past the search's own runs asks 200: the team in place, Kyurem and five
  // others (150), wins every run the search plays and loses those, which Lugia in for one of the others (235) wins
  const g = battleGame({ need: (seed) => (seed >= 200 && seed % 20 === 7 ? 200 : 140), zoneTeam: ['kyurem', 'f1', 'f2', 'f3', 'f4', 'f5'],
    mons: [{ uid: 'kyurem', id: 646, power: 100 }, { uid: 'lugia', id: 249, power: 95 }, ...fillers()] });
  const r = await battleOf(g);
  assert.equal(r.now.wins, 57);
  assert.equal(r.best.wins, 60);
  assert.ok(['kyurem', 'lugia'].every((u) => Array.from(r.best.uids).includes(u)));
  assert.notDeepEqual(Array.from(r.best.uids), Array.from(r.now.uids));
});
test('battles: of teams winning every run, a fight the queue plays again and again takes the faster, and a chance shows the time a win takes at the game speed', async () => {
  // Every run asks 140 power. The zone's team, Kyurem and five others (150), wins them all with four steps to settle a
  // battle; with Jirachi (5) in for one of the others (145) a team wins them all with two
  const g = battleGame({ need: () => 140, pace: (team) => (team.includes('jirachi') ? 2 : 4), zoneTeam: ['kyurem', 'f1', 'f2', 'f3', 'f4', 'f5'],
    mons: [{ uid: 'kyurem', id: 646, power: 100 }, { uid: 'jirachi', id: 385, power: 5 }, ...fillers()] });
  const r = await battleOf(g);
  assert.equal(r.now.wins, 60);
  assert.equal(r.best.wins, 60);
  assert.ok(['kyurem', 'jirachi'].every((u) => Array.from(r.best.uids).includes(u)));
  // A run is the step starting the legend's battle and those settling it: 5 steps against 3, each 2.8 s in the game at
  // the pace of speed 4 (2.5): about 6 s against 3, in the tip and under the chance, where it shows why the best is
  // picked over the team in place winning as often
  Object.assign(g.ns.CONFIG, { ACTION_MS: 2800, SPEEDS: [1, 4], SPEED_PACE: { 4: 2.5 } });
  g.state.adv.speed = 4;
  const now = scoreOf(g, '(x) => x.kind === "zone"', 'now'), best = scoreOf(g, '(x) => x.kind === "zone"', 'best');
  assert.ok(now.includes(g.run('T().btWonSecs(60, 60, 6)')));
  assert.ok(best.includes(g.run('T().btWonSecs(60, 60, 3)')));
  assert.ok(now.includes(`>${g.run('T().btSecs(6)')}</span>`));
  assert.ok(best.includes(`>${g.run('T().btSecs(3)')}</span>`));
});
test('battles: in a fight the queue plays again and again, a team a Pokémon or two short is offered when it wins as often and faster', async () => {
  // Every run asks 140 power, and each Pokémon in the team adds a step to settle a battle. Four strong ones (40 each,
  // 160) win every run alone in four steps; the six strongest (those four and two others, 180) win them in six
  const strong = [101, 102, 103, 104].map((id) => ({ uid: `s${id}`, id, power: 40 }));
  const r = await battleOf(battleGame({ need: () => 140, pace: (team) => team.length, mons: [...strong, ...fillers()] }));
  assert.deepEqual(Array.from(r.best.uids).sort(), strong.map((m) => m.uid));
  assert.equal(r.best.wins, 60);
});
test('battles: the copy of the save a team plays on keeps your Megas, so the game finds a Mega for each Mega Stone used and puts none back with a message on screen', async () => {
  // Venusaurite used on the Mega Venusaur in the box (a Mega's id from 70000), too weak to be in any team kept
  const g = battleGame({ need: () => 50, mons: [...fillers(), { uid: 'mv', id: 70003, power: 1 }], mods: () => ({ Mega: { byMega: { 70003: { key: 'venusaurite', mega: 70003 } } } }) });
  g.state.mega = { g: { venusaurite: [0, 1] }, s: {} };
  // As the game: on each save it is handed, a stone used that it finds no Mega for goes back, with a message
  const back = [];
  let seen = null;
  const A = g.ns.Adventure, M = g.ns.Mega, { ensure, step } = A;
  M.releasedBack = () => {
    const S = g.ns.Game.S;
    if (!S.mega || seen === S) return;
    seen = S;
    for (const [key, [, used]] of Object.entries(S.mega.g)) {
      const mega = Object.values(M.byMega).find((x) => x.key === key).mega;
      if (used > S.mons.filter((m) => m.id === mega).length) back.push(key);
    }
  };
  Object.assign(A, { ensure: () => (M.releasedBack(), ensure()), step: () => (M.releasedBack(), step()) });
  const r = await battleOf(g);
  assert.equal(r.best.wins, 60);
  assert.ok(!Array.from(r.best.uids).includes('mv'));
  assert.deepEqual(back, []);
});
test('battles: the chances count the runs won past the fight\'s last step, the current team being the zone\'s own; Apply puts the best team in the zone\'s team and saves', async () => {
  // The zone's team (150 power) loses every run whose seed is a multiple of 4, which asks 200; the box's six strongest
  // (300) win them all
  const weak = [11, 12, 13, 14, 15, 16].map((id) => ({ uid: `w${id}`, id, power: 25 }));
  const strong = [21, 22, 23, 24, 25, 26].map((id) => ({ uid: `s${id}`, id, power: 50 }));
  const g = battleGame({ need: (seed) => (seed % 4 === 0 ? 200 : 100), mons: [...weak, ...strong], zoneTeam: weak.map((m) => m.uid) });
  const res = await battleOf(g);
  assert.deepEqual([res.now.wins, res.now.n, res.best.wins, res.best.n], [45, 60, 60, 60]);
  assert.equal(g.run('btApply("zone:145")'), true);
  assert.deepEqual(Array.from(g.state.eventTeams['zone:145']), strong.map((m) => m.uid));
  assert.ok(g.calls.some((c) => c[0] === 'save'));
});
test('battles: once the team in the game changes after it was worked out, the card says so rather than calling the old one applied', async () => {
  const weak = [11, 12, 13, 14, 15, 16].map((id) => ({ uid: `w${id}`, id, power: 25 }));
  const strong = [21, 22, 23, 24, 25, 26].map((id) => ({ uid: `s${id}`, id, power: 50 }));
  const g = battleGame({ need: (seed) => (seed % 4 === 0 ? 200 : 100), mons: [...weak, ...strong], zoneTeam: weak.map((m) => m.uid) });
  await battleOf(g);
  assert.equal(g.run('btApply("zone:145")'), true);
  const row = () => rowOf(g, '(x) => x.key === "zone:145"');
  assert.ok(row().includes(g.run('T().btApplied')) && !row().includes(g.run('T().btMoved')));
  g.state.eventTeams['zone:145'].splice(0, 1, 'w11');   // a member swapped in the game
  assert.ok(row().includes(g.run('T().btMoved')) && !row().includes(g.run('T().btApplied')));
});
test('battles: a legend zone\'s row queues its legend as the Pokédex does, and takes it out again', async () => {
  const g = battleGame({ need: () => 100, mons: fillers() });
  const LZ = g.ns.LegendZones;
  LZ.zoneOf = (id) => (id === 145 ? LZ.get(145) : null);
  // The queue button's click, as the panel takes it
  g.run(source.slice(source.indexOf('  function addToQueue('), source.indexOf('  // ---------- Pokédex: "add to queue" button')));
  const row = () => rowOf(g, '(x) => x.key === "zone:145"');
  assert.match(row(), /data-queue-row="145" data-queue-id="145" aria-pressed="false"/);
  g.run('toggleQueueRow(145, 145)');
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')).map((e) => [e.id, e.reg]), [[145, 'unova']]);
  assert.match(row(), /data-queue-row="145" data-queue-id="145" aria-pressed="true"/);
  g.run('toggleQueueRow(145, 145)');
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')), []);
});
// Roaming legends on the fake game: Tornadus (641) in chapter 1 and Thundurus (642) in chapter 2 of Unova, each as the
// save has it (S.roam). As the game does, a run of a chapter built on a save has the one in it on an outdoor step while
// its stay lasts there; beaten, it has a Ball thrown at it, and that catch kept, unless it cannot be caught, when it
// leaves calm; and a team down on a chapter is a defeat. Kept: the runs built and the Balls thrown.
function roamBattle({ need, mons, team = [] }) {
  const g = battleGame({ need, mons, mods: () => ({ Roaming: { level: () => 100 } }) });
  const G = g.ns.Game, A = g.ns.Adventure, step = A.step, live = { built: [], balls: 0 };
  g.ns.STORY.CHAPTERS.forEach((c, ch) => { c.name = `Badge ${ch}`; });
  Object.assign(g.state, { team, roam: { at: { 641: { ch: 1, until: Date.now() + 600000 }, 642: { ch: 2, until: Date.now() + 600000 } }, caught: [] } });
  A.buildChapter = (ch) => {
    const S = G.S, id = Object.keys(S.roam.at).find((k) => S.roam.at[k].ch === ch && S.roam.at[k].until > G.now());
    live.built.push({ ch, S });
    Object.assign(S.adv, { chapter: ch, node: 0, battle: null, zone: null, nodes: [{ type: 'trainer' }, { type: 'wild', bg: 'sea', ...(id && { roamer: +id }) }] });
  };
  A.step = () => {
    const S = G.S, n = S.adv.nodes[S.adv.node], b = S.adv.battle, ev = step();
    if (!b) { S.adv.battle.roam = n.roamer || null; return ev; }
    if (!ev.some((e) => e.type === 'victory')) return ev.map((e) => (e.type === 'fled' ? { type: 'defeat' } : e));
    if (!b.roam || b.enemies[0].nocatch) return [{ type: 'fled', calm: true }];
    live.balls++;
    S.roam.caught.push(b.roam);
    return ev;
  };
  return { g, live };
}
const roamKeys = (g) => Array.from(g.run('btFights().filter((f) => f.kind === "roam").map((f) => [f.key, f.ch, f.reg])'), (x) => Array.from(x));
test('battles: each roaming legend still free is listed in the chapter the save has it in, while it moves too, and only in a region open', () => {
  const { g } = roamBattle({ need: () => 140, mons: fillers() });
  const chapters = [['roam:641', 1, 'unova'], ['roam:642', 2, 'unova']];
  assert.deepEqual(roamKeys(g), chapters);
  // Its stay over, until the game moves it on; there, the same fight
  g.state.roam.at[641].until = Date.now() - 1000;
  assert.deepEqual(roamKeys(g), chapters);
  g.state.roam.at[641] = { ch: 0, until: Date.now() + 600000 };
  assert.deepEqual(roamKeys(g), [['roam:641', 0, 'unova'], ['roam:642', 2, 'unova']]);
  // Caught, not placed yet, in a region not open or past the furthest chapter reached
  g.state.roam.caught.push(641);
  assert.deepEqual(roamKeys(g), [['roam:642', 2, 'unova']]);
  g.ns.STORY.regionOf = (ch) => ({ key: ch === 2 ? 'johto' : 'unova' });
  g.ns.STORY.regionUnlocked = (reg) => reg === 'unova';
  assert.deepEqual(roamKeys(g), []);
  g.ns.STORY.regionUnlocked = () => true;
  assert.deepEqual(roamKeys(g), [['roam:642', 2, 'johto']]);
  g.adv.unlocked = 1;
  assert.deepEqual(roamKeys(g), []);
  g.adv.unlocked = 2;
  delete g.state.roam.at[642];
  assert.deepEqual(roamKeys(g), []);
  // Before the region's Champion is beaten there are none
  const early = roamBattle({ need: () => 140, mons: fillers() }).g;
  early.adv.badges = [];
  assert.deepEqual(roamKeys(early), []);
});
test('battles: a roaming legend is met on a run of its chapter on copies of the save, where it stays and no Ball is thrown; the main team is the one weighed, and Apply puts the best in as it', async () => {
  // Every run asks 140 power: Kyurem with five others gets there, the main team (60) does not. Its stay ends before it
  // is worked out: the copies keep it in its chapter
  const weak = ['f1', 'f2', 'f3', 'f4', 'f5', 'f6'];
  const { g, live } = roamBattle({ need: () => 140, mons: [{ uid: 'kyurem', id: 646, power: 100 }, ...fillers()], team: [...weak] });
  g.state.roam.at[641].until = Date.now() - 1000;
  const before = JSON.stringify(g.state);
  const res = await battleOf(g, 'roam');
  assert.deepEqual([Array.from(res.now.uids), res.now.wins, res.best.wins, res.best.n], [weak, 0, 60, 60]);
  assert.deepEqual(Array.from(res.best.uids), ['kyurem', 'f1', 'f2', 'f3', 'f4', 'f5']);
  assert.ok(live.built.length >= 120 && live.built.every((x) => x.ch === 1 && x.S !== g.state));
  assert.equal(live.balls, 0);
  assert.equal(JSON.stringify(g.state), before);
  assert.ok(!g.calls.some((c) => c[0] === 'save'));
  assert.equal(g.run('btApply("roam:641")'), true);
  assert.deepEqual(Array.from(g.state.team), ['kyurem', 'f1', 'f2', 'f3', 'f4', 'f5']);
  assert.deepEqual(Object.keys(g.state.eventTeams), []);
  assert.ok(g.calls.some((c) => c[0] === 'save'));
});
test('battles: during an expedition a roaming legend on the other side is weighed against, and Apply sets, the main team kept there, the one in use here left alone', async () => {
  const kept = ['f1', 'f2', 'f3'];
  const { g } = roamBattle({ need: () => 140, mons: [{ uid: 'kyurem', id: 646, power: 100 }, ...fillers()], team: ['f6'] });
  g.state.link = { from: 'unova', to: 'kalos', side: 'to', stash: { team: [...kept] } };
  const res = await battleOf(g, 'roam');
  assert.deepEqual(Array.from(res.now.uids), kept);
  assert.equal(g.run('btApply("roam:641")'), true);
  assert.deepEqual(Array.from(g.state.link.stash.team), Array.from(res.best.uids));
  assert.deepEqual(Array.from(g.state.team), ['f6']);
  // Arceus is of no region: fought from the side you are on
  assert.deepEqual(Array.from(g.run('btHeld({ kind: "wb", key: "wb:1:1", team: "wb" })')), ['f6']);
  // Back on its side, the main team is the one in use
  Object.assign(g.state.link, { side: 'from', stash: { team: ['f6'] } });
  g.state.team = [...kept];
  assert.deepEqual(Array.from(g.run('btTeamNow(btFights().find((f) => f.key === "roam:641"))')), kept);
});
test('battles: a roaming legend\'s row tells its chapter and how long it stays there, or that it is moving, and queues it', () => {
  const { g } = roamBattle({ need: () => 140, mons: fillers() });
  const row = () => rowOf(g, '(x) => x.key === "roam:641"');
  assert.ok(words(row()).includes(`${g.run('T().roamHere')} · Badge 1`));
  assert.ok(row().includes(`title="${g.run('T().roamAt("Badge 1", 10)')}"`));
  assert.match(row(), /data-bt-calc="roam:641"/);
  assert.match(row(), /data-queue-row="641" data-queue-id="641" aria-pressed="false"/);
  g.state.roam.at[641].until = Date.now() - 1000;
  assert.ok(words(row()).includes(`${g.run('T().roamHere')} · ${g.run('T().roamMoving')}`) && !row().includes('Badge 1'));
});
test('battles: when no team wins, the team from the box coming closest is still offered, full, and Apply puts it in', async () => {
  // Every run asks 1000 power, more than any team has: the zone's team, Kyurem alone (100), takes a tenth of the
  // legend's health, and Kyurem with five others (150) more
  const g = battleGame({ need: () => 1000, zoneTeam: ['kyurem'], mons: [{ uid: 'kyurem', id: 646, power: 100 }, ...fillers()] });
  const res = await battleOf(g);
  assert.deepEqual([res.now.wins, res.best.wins], [0, 0]);
  assert.deepEqual(Array.from(res.now.uids), ['kyurem']);
  assert.deepEqual(Array.from(res.best.uids), ['kyurem', 'f1', 'f2', 'f3', 'f4', 'f5']);
  assert.equal(g.run('btApply("zone:145")'), true);
  assert.deepEqual(Array.from(g.state.eventTeams['zone:145']), ['kyurem', 'f1', 'f2', 'f3', 'f4', 'f5']);
});
// Move bans on the fake engine: Charizard's flamethrower can burn the legend and its slash cannot. Banned slash, it hits
// with flamethrower only, which adds bonus(seed) to the team's power on that run; fire-blast it learns past its level,
// and will-o-wisp it has banned already. The legend can get any status.
function banGame(bonus, globals = {}) {
  const need = (seed) => (seed % 2 ? 100 : 130);
  const g = battleGame({ need, globals, mods: () => ({ STATUS: { MOVES: { flamethrower: ['burn', 10], 'will-o-wisp': ['burn', 85], 'fire-blast': ['burn', 10] }, canGet: () => true } }),
    rule: (team, seed) => {
      const mons = g.ns.Game.S.mons, power = team.reduce((s, u) => s + (mons.find((m) => m.uid === u)?.power || 0), 0);
      return power + (team.includes('fire') && mons.find((m) => m.uid === 'fire')?.ban?.includes('slash') ? bonus(seed) : 0) >= need(seed);
    },
    mons: [{ uid: 'fire', id: 6, power: 60, level: 50, ban: ['will-o-wisp'] }, ...fillers().slice(0, 5)] });
  Object.assign(g.ns.Game, {
    learnAllOf: (m) => (m.id === 6 ? [[1, 'slash'], [1, 'flamethrower'], [1, 'will-o-wisp'], [60, 'fire-blast']] : [[1, 'tackle']]),
    movePower: (k) => ({ slash: 70, flamethrower: 90, 'fire-blast': 110, tackle: 40 })[k] || 0,
  });
  return g;
}
test('battles: moves set aside for the best team are offered when it wins more with them, on the shown runs and on fresh ones, with the bans it holds kept; a cut doing better on the shown runs only is not', async () => {
  // The six (110 power) win the odd runs only; Charizard banning slash wins them all. Both chances are those of the
  // fresh runs, one a team
  const g = banGame(() => 30), r = await battleOf(g);
  assert.deepEqual([r.best.wins, r.best.n], [60, 120]);
  assert.deepEqual(JSON.parse(JSON.stringify(r.best.ban)), {
    bans: { fire: { ban: ['will-o-wisp', 'slash'], cut: ['slash'], k: 'd', keep: ['flamethrower'] } }, wins: 120, n: 120,
  });
  assert.deepEqual(Array.from(rowOf(g, '(x) => x.key === "zone:145"').matchAll(/<small class="cc-btof"[^>]*>(\d+\/\d+)</g), (m) => m[1]), ['60/120', '120/120']);
  // Banning slash wins the shown runs (from 1000) by luck, and past them no more than without
  const lucky = await battleOf(banGame((seed) => (seed < 2000 ? 30 : 0)));
  assert.equal(lucky.best.ban, undefined);
  assert.deepEqual([lucky.best.wins, lucky.best.n], [30, 60]);
});
test('battles: the runs a search tells it takes are those it plays, whether a cut of moves is kept, kept and not offered, or none is, and with one of yours taking the place of a borrowed one', async () => {
  // Whether bans are offered, and the runs told less those played
  const ends = async (g) => {
    g.run('globalThis.asked = { runs: 0, stop: false }');
    let r = null;
    g.run('btSearch(btFights()[0], asked)').then((x) => { r = x; });
    for (let i = 0; i < 2000 && !r; i++) {
      await new Promise((resolve) => setImmediate(resolve));
      for (const [id, t] of [...g.timers]) { g.timers.delete(id); t.fn(); }
    }
    return [!!r.best.ban, g.run('asked.total - asked.runs')];
  };
  assert.deepEqual(await ends(banGame(() => 0)), [false, 0], 'none kept');
  assert.deepEqual(await ends(banGame((seed) => (seed < 2000 ? 30 : 0))), [false, 0], 'kept, not offered');
  assert.deepEqual(await ends(banGame(() => 30)), [true, 0], 'offered');
  // The team in place, another than the best, is played beside it on the fresh runs too
  const g = banGame(() => 30);
  g.state.eventTeams = { 'zone:145': ['f1', 'f2'] };
  assert.deepEqual(await ends(g), [true, 0], 'offered, with a team in place');
  const lent = lentMon(100), h = battleGame({ mons: [...fillers(), { uid: 'own', id: 381, level: 100, power: 100 }], need: () => 140, zoneTeam: [lent.uid, 'f1', 'f2', 'f3', 'f4', 'f5'] });
  h.state.fl = { used: {}, copies: { [lent.uid]: lent } };
  assert.deepEqual(await ends(h), [false, 0], 'the first of yours tried does as well');
});
test('battles: bans are offered only when clearly better on the fresh runs and by five of them at least', async () => {
  // Past the shown runs, slash banned wins some even runs the team without loses, and loses some odd ones it wins
  const offered = async (won, lost) => !!(await battleOf(banGame((seed) => (seed < 2000 ? 30 : seed % 2 ? (seed < 2000 + 2 * lost ? -30 : 0) : seed < 2000 + 2 * won ? 30 : 0)))).best.ban;
  assert.equal(await offered(5, 0), true);
  assert.equal(await offered(4, 0), false, 'clear, but four runs');
  assert.equal(await offered(10, 4), false, 'six runs more, not clear');
  assert.equal(await offered(12, 4), true);
});
test('battles: a team does clearly better when the runs only it wins are ahead of those only the other wins by twice the root of both', () => {
  const g = game();
  // both: runs both win, which tell nothing
  const clear = (w, l, both = 0) => g.run(`btClear({ won: [${[...Array(w).fill(1), ...Array(l).fill(0), ...Array(both).fill(1)]}] }, { won: [${[...Array(w).fill(0), ...Array(l).fill(1), ...Array(both).fill(1)]}] })`);
  assert.deepEqual([clear(4, 0), clear(3, 0), clear(0, 4)], [true, false, false]);
  assert.deepEqual([clear(10, 3), clear(10, 4), clear(6, 1), clear(5, 1)], [false, false, false, false]);
  assert.deepEqual([clear(12, 4), clear(11, 4), clear(4, 0, 50), clear(0, 0, 60)], [true, false, true, false]);
});
test('battles: a best team not clearly better than the team in place says about the same and keeps its Apply; one clearly better does not', async () => {
  const row = async (more) => {
    // Kyurem's team wins the odd runs and more of the even ones than the team in place
    const rule = (team, seed) => seed % 2 === 1 || (team.includes('kyurem') && seed % 60 < more);
    const g = battleGame({ need: () => 1000, rule, zoneTeam: fillers().map((m) => m.uid), mons: [...fillers(), { uid: 'kyurem', id: 646, power: 50 }] });
    const r = await battleOf(g), html = rowOf(g, '(x) => x.key === "zone:145"');
    assert.ok(r.best.uids.includes('kyurem') && html.includes('data-bt-apply="zone:145"'));
    return html.includes(g.run('T().btNear'));
  };
  // From run 1000 (40 past a round of 60) on, the even runs under `more` of each 60
  assert.deepEqual([await row(6), await row(20)], [true, false]);
});
test('battles: a result tells the weather its runs were played in, and once it is another there, to work it out again; the hour, which a zone does not go by, is neither told nor asked about', async () => {
  const g = battleGame({ need: () => 60, mons: fillers() });
  let w = 'rain';
  g.adv.zone = { id: 145 };
  Object.assign(g.ns.WEATHER, { current: () => w, hours: () => [], info: (k) => ({ name: k, icon: '' }) });
  const name = (k) => g.run(`condName(${JSON.stringify(k)}, ${JSON.stringify(k)})`), row = () => rowOf(g, '(x) => x.key === "zone:145"');
  // Read again a minute on at the latest
  const next = () => { delete g.run('btRes["zone:145"]').skyNow; return row(); };
  const r = await battleOf(g);
  assert.deepEqual([r.sky.w, r.sky.night], ['rain', false]);
  assert.ok(row().includes(`[rain]${name('rain')}`) && !row().includes('cc-btlo cc-btsky'));
  w = null;
  assert.match(next(), /cc-btlo cc-btsky">[^<]*\[clear\][^<]*\[rain\]/);
  w = 'rain';
  assert.ok(!next().includes('cc-btlo cc-btsky'));
  g.phase('night');
  assert.ok(!next().includes('cc-btlo cc-btsky') && !row().includes('[night]'));
});
test('battles: a legend\'s fight is worked out for the weather it has from the chapter the game is in then; from another, its card says beside that which it would be, and only in the fight that the chance is out of date', async () => {
  const g = battleGame({ need: () => 60, mons: fillers() });
  Object.assign(g.ns.WEATHER, { current: (node) => ['rain', 'sun'][node.ch], hours: () => [], info: (k) => ({ name: k, icon: '' }) });
  const line = () => rowOf(g, '(x) => x.key === "zone:145"').match(/<div class="(cc-btc[^"]*cc-btsky)">([^<]*)</).slice(1);
  const at = (more) => Object.assign(g.adv, more), says = (key, ...w) => g.run('(key, ...w) => T()[key](...w.map((k) => `[${k}]${esc(condName(k, k))}`))')(key, ...w), quiet = 'cc-btc cc-btsky';
  at({ chapter: 0 });
  assert.equal((await battleOf(g)).sky.w, 'rain');
  assert.deepEqual(line(), [quiet, says('btSky', 'rain')]);
  at({ chapter: 1 });
  assert.deepEqual(line(), [quiet, says('btSkyFrom', 'sun', 'rain')]);
  // Asked again there; gone in from there, it is as worked out
  assert.equal((await battleOf(g)).sky.w, 'sun');
  assert.deepEqual(line(), [quiet, says('btSky', 'sun')]);
  at({ zone: { id: 145 } });
  assert.deepEqual(line(), [quiet, says('btSky', 'sun')]);
  // Gone in from the other instead
  at({ chapter: 0 });
  assert.deepEqual(line(), ['cc-btc cc-btlo cc-btsky', says('btSkyNow', 'rain', 'sun')]);
});
test('battles: a fight played as at its opening tells that hour\'s weather and a night zone\'s night, and is out of date only once that hour is another', async () => {
  const opens = Date.now() + 5 * 3600e3;
  const g = battleGame({ need: () => 60, shut: (t) => t < opens, mons: fillers() });
  // Rain by day now, and at its opening, by night, what the forecast says
  let sky = 'sun';
  const open = () => g.ns.Game.now() >= opens;
  g.ns.LegendZones.get(145).when = 'night';
  Object.assign(g.ns.WEATHER, { current: () => (open() ? sky : 'rain'), hours: () => [], info: (k) => ({ name: k, icon: '' }) });
  g.ns.DAYTIME.phase = () => ({ key: open() ? 'night' : 'day' });
  const r = await battleOf(g), row = () => { delete r.skyNow; return rowOf(g, '(x) => x.key === "zone:145"'); };
  assert.deepEqual([r.sky.w, r.sky.night], ['sun', true]);
  assert.ok(row().includes(g.run('T().btAtOpen')) && !row().includes('cc-btlo cc-btsky'));
  sky = 'storm';
  assert.match(row(), /<div class="cc-btc cc-btsky">[^<]*\[sun\][^<]*\[storm\]/);
  // Gone into from here, that is the weather it will have
  g.adv.zone = { id: 145 };
  assert.ok(row().includes(g.run('T().btSkyThen("", "")').slice(0, 5)) && row().includes('cc-btlo cc-btsky'));
  assert.equal(g.clock(), null);
});
test('battles: a fight worked out while open and shut now goes by what its next opening will be, not by now', async () => {
  // It shuts with rain, and by its next opening the sun is back
  let shut = false, then = 'sun';
  const opens = Date.now() + 5 * 3600e3, closed = (t) => shut && t < opens;
  const g = battleGame({ need: () => 60, shut: closed, mons: fillers() });
  Object.assign(g.ns.WEATHER, { current: () => (closed(g.ns.Game.now()) ? 'rain' : then), hours: () => [], info: (k) => ({ name: k, icon: '' }) });
  g.adv.zone = { id: 145 };
  const r = await battleOf(g), row = () => { delete r.skyNow; return rowOf(g, '(x) => x.key === "zone:145"'); };
  assert.deepEqual([r.when, r.sky.w], [null, 'sun']);
  shut = true;
  assert.ok(!row().includes('cc-btlo cc-btsky') && !row().includes('[rain]'));
  then = 'storm';
  assert.ok(row().includes(g.run('T().btSkyThen("", "")').slice(0, 5)));
  assert.equal(g.clock(), null);
});
test('battles: on the copy a run is played on, by night the steps of a gym, a League and a roaming legend are told so, as the game leaves the hour out there, and those of a zone or a raid never; a Mega zone\'s step has its damage by type', () => {
  const g = gymGame({ mons: [{ uid: 'a', id: 70, level: 38 }], need: () => 30 });
  Object.assign(g.ns.STORY.CHAPTERS[1], { league: true });
  g.ns.STORY.CHAPTERS[1].steps[0].roam = 641;
  Object.assign(g.ns.LegendZones.get(145), { weather: 'psyche', weatherDamage: { psychic: 1.1 } });
  // The night of each step as the game's battle reads it there, after the run is laid out
  const laid = (f) => g.run(`(f) => { const G = NS.Game, state = JSON.parse(JSON.stringify(G.S)); return G.sandbox(state, () => { state.adv.zone = null; btStage(f, state.adv, f.ch); return JSON.stringify(state.adv.nodes.map((n) => [!!NS.WEATHER.nightHere(n), n.weatherDamage || null])); }); }`)(f);
  const fights = [{ kind: 'gym', ch: 1, from: 1, gym: true }, { kind: 'league', reg: 'unova', tier: 1 }, { kind: 'roam', id: 641, ch: 1, at: { ch: 1 } }];
  for (const night of [false, true]) {
    g.phase(night ? 'night' : 'day');
    for (const f of fights) {
      const nodes = JSON.parse(laid(f));
      assert.ok(nodes.length && nodes.every(([dark]) => dark === night), `${f.kind} by ${night ? 'night' : 'day'}`);
    }
    assert.deepEqual(JSON.parse(laid({ kind: 'zone', id: 145, foe: 145 })), [[false, { psychic: 1.1 }]]);
    assert.equal(g.run('btNight({ kind: "raid" })'), false);
  }
  // A zone that opens by night is a night one at any hour
  g.phase('day');
  g.ns.LegendZones.get(145).when = 'night';
  assert.deepEqual(JSON.parse(laid({ kind: 'zone', id: 145, foe: 145 })).map(([dark]) => dark), [true]);
});
test('battles: a legend tried 250 times or more is fought on a copy that has none counted, so that its Ball, whose rate is put to 0, cannot hold there; the save keeps its count', async () => {
  const g = battleGame({ need: () => 60, mons: fillers() }), step = g.ns.Adventure.step, seen = new Set();
  g.state.legTries = { 145: 400 };
  g.ns.Adventure.step = () => { seen.add(JSON.stringify([g.ns.Game.S.legTries, g.ns.Game.S.adv.battle?.rate ?? 0])); return step(); };
  await battleOf(g);
  assert.deepEqual([...seen], ['[{},0]']);
  assert.deepEqual(g.state.legTries, { 145: 400 });
});
test('battles: a Mega Raid ahead of its day is met in an open zone of its region that has no night of its own', () => {
  const g = battleGame({ need: () => 60, mons: fillers() }), LZ = g.ns.LegendZones;
  LZ.ZONES = [{ id: 1, region: 'kalos', when: 'night' }, { id: 2, region: 'kalos', moon: 'full' }, { id: 3, region: 'unova' }, { id: 4, region: 'kalos' }, { id: 5, region: 'kalos' }];
  Object.assign(LZ, { get: () => ({ region: 'kalos' }), over: (id) => id === 4, shut: () => false });
  assert.equal(g.run('btStandIn({ id: 77191, level: 100 }).id'), 5);
});
test('battles: a chapter\'s Mega Raid has the weather it has from the chapter you are in, a gym that of its way\'s, in its runs and after', async () => {
  const { g } = chapterRaidGame({ mons: [{ uid: 'megaA', id: 70031, power: 100 }, ...fillers()] });
  g.adv.chapter = 0;
  g.ns.WEATHER.current = () => (g.ns.Game.S.adv.chapter === 0 ? 'rain' : null);
  const key = g.run('btFights().find((x) => x.kind === "mch").key'), raid = await computeOf(g, key);
  assert.equal(raid.sky.w, 'rain');
  assert.ok(!rowOf(g, `(x) => x.key === ${JSON.stringify(key)}`).includes('cc-btlo cc-btsky'));
  // The second room of a League, fought from its first on
  const way = gymGame({ mons: [{ uid: 'a', id: 70, level: 38 }], need: () => 30 });
  way.ns.STORY.leagueOf = (ch) => ([1, 2].includes(ch) ? [1, 2] : null);
  way.ns.WEATHER.current = () => (way.ns.Game.S.adv.chapter === 1 ? 'rain' : null);
  Object.assign(way.ns.WEATHER, { hours: () => [], info: (k) => ({ name: k, icon: '' }) });
  way.adv.chapter = 0;
  assert.equal((await computeOf(way, 'gym:2')).sky.w, 'rain');
  assert.ok(!gymRowOf(way, 'gym:2').includes('cc-btlo cc-btsky'));
});
test('battles: a fight over or shut by the time its search can start has no result, and the rest of Work out all goes on; a Mega Raid whose hour ended meanwhile is played as at its next', async () => {
  const mons = [{ uid: 'a', id: 70, level: 38 }], g = gymGame({ mons, need: () => 30 });
  let state = 'open';
  g.ns.LegendZones.state = () => state;
  g.document.hidden = true;
  g.run('btComputeAll(["zone:145", "gym:1"])');
  assert.equal(g.run('btJob.key'), 'zone:145');
  state = 'done'; g.document.hidden = false;
  for (let i = 0; i < 4; i++) await searched(g);
  assert.deepEqual([g.run('btRes["zone:145"]'), g.run('btRes["gym:1"].now.wins'), g.run('btAll')], [undefined, 60, null]);
  const { g: m, live, t0, s0 } = chapterRaidGame({ mons: [{ uid: 'megaA', id: 70031, power: 100 }, ...fillers()], on: [0, 3] });
  m.ns.WEATHER.hours = () => [{ at: t0 - HOUR, key: 'rain' }];
  m.run('wxCache = { hour: -1, map: new Map() }; raidTimeCache = { stamp: "", map: new Map() }');
  const key = m.run('btFights().find((x) => x.kind === "mch").key'), next = (s0 + 3) * HOUR;
  m.document.hidden = true;
  m.run(`btCompute(${JSON.stringify(key)})`);
  live.raid = false; m.ns.Game.time = () => t0 + HOUR;
  m.ns.MegaChapters.active = () => m.ns.Game.now() === next;
  m.document.hidden = false;
  await searched(m);
  assert.deepEqual([m.run(`btRes[${JSON.stringify(key)}].when`), m.run(`btRes[${JSON.stringify(key)}].best.wins`)], [next, 60]);
});
test('battles: with bans offered, the team in place and the best without them show their chances on the same fresh runs', async () => {
  // Charizard is not in the team in place
  const g = banGame(() => 30);
  g.state.eventTeams['zone:145'] = ['f1', 'f2', 'f3', 'f4', 'f5'];
  const r = await battleOf(g);
  assert.ok(r.best.ban && r.now.uids.join() !== r.best.uids.join());
  assert.deepEqual([r.now.n, r.best.n, r.now.won.length, r.best.won.length], [120, 120, 60, 60]);
});
test('battles: a member levelled, ranked up or given other moves since is told; Apply bans and Put back on the card are not', async () => {
  const g = banGame(() => 30, { setInterval: () => 0, clearInterval: () => {} }), fire = () => g.state.mons.find((m) => m.uid === 'fire');
  const told = () => rowOf(g, '(x) => x.key === "zone:145"').includes(g.run('T().btChanged'));
  await computeOf(g, 'zone:145');
  assert.equal(told(), false);
  assert.equal(g.run('btApply("zone:145", "best", true)'), true);
  assert.equal(told(), false, 'the bans the card offers, set by it');
  g.run('banUndo(["fire"])');
  assert.equal(told(), false, 'put back');
  fire().ban = ['flamethrower'];
  assert.equal(told(), true, 'other moves set aside by hand');
  fire().ban = ['will-o-wisp'];
  fire().level++;
  assert.equal(told(), true);
  fire().level--;
  fire().rank = 1;
  assert.equal(told(), true);
});
test('battles: Apply puts the best team in without its bans and Apply bans with them, set once as the moves screen sets them; Put back gives the bans it had. Bans changed since it was worked out leave it stale, and bans changed by hand after are yours', async () => {
  const g = banGame(() => 30), fire = () => g.state.mons.find((m) => m.uid === 'fire'), ban = () => Array.from(fire().ban || []);
  const row = () => rowOf(g, '(x) => x.key === "zone:145"');
  await battleOf(g);
  assert.equal(g.run('btApply("zone:145")'), true);
  assert.deepEqual(ban(), ['will-o-wisp']);
  assert.ok(row().includes('data-bt-bans="1"'));
  // Apply bans: set and saved, then Put back offered
  const saves = g.calls.length;
  assert.equal(g.run('btApply("zone:145", "best", true)'), true);
  assert.deepEqual(ban(), ['will-o-wisp', 'slash']);
  assert.ok(g.calls.slice(saves).some((c) => c[0] === 'save'));
  assert.ok(row().includes('data-bt-unban="fire"') && !row().includes('data-bt-bans="1"'));
  // The page reloaded: its results gone and what was set read back from storage, the card still offers Put back
  g.run('globalThis.kept = btRes["zone:145"]; delete btRes["zone:145"]; banSet = banSetOf(store.get("banSet", {}))');
  assert.ok(row().includes('data-bt-unban="fire"'));
  g.run('btRes["zone:145"] = globalThis.kept');
  g.run('banUndo(["fire"])');
  assert.deepEqual(ban(), ['will-o-wisp']);
  assert.ok(row().includes('data-bt-bans="1"') && !row().includes('data-bt-unban'));
  // Changed since it was worked out: nothing set
  fire().ban = ['flamethrower'];
  assert.equal(g.run('btApply("zone:145", "best", true)'), false);
  assert.deepEqual(ban(), ['flamethrower']);
  assert.equal(g.run('btRes["zone:145"].stale'), true);
  // Set again, then changed by hand: Put back is no longer offered and leaves them
  fire().ban = ['will-o-wisp'];
  assert.equal(g.run('btApply("zone:145", "best", true)'), true);
  fire().ban = ['slash'];
  assert.ok(!row().includes('data-bt-unban'));
  g.run('banUndo(["fire"])');
  assert.deepEqual(ban(), ['slash']);
});
test('battles: a team in place short of a full one stays the best as it is when filled up it wins fewer of the same runs', async () => {
  // Five in place reach the 140 every run asks; the one Pokémon left in the box drags any team it joins below it
  const five = [1, 2, 3, 4, 5].map((id) => ({ uid: `a${id}`, id, power: 30 }));
  const g = battleGame({ need: () => 140, zoneTeam: five.map((m) => m.uid), mons: [...five, { uid: 'drag', id: 6, power: -40 }] });
  const res = await battleOf(g);
  assert.deepEqual([res.now.wins, res.best.wins], [60, 60]);
  assert.deepEqual(Array.from(res.best.uids), five.map((m) => m.uid));
});
test('battles: a swap winning the first runs by luck is not offered: the best swaps of a round must do better on more runs', async () => {
  // Kyurem in for f1 wins the first 8 runs, which teams are first weighed on, and none after; Reshiram in for any of
  // the six wins three runs in four
  const rule = (team, seed) => (team.includes('kyurem') && !team.includes('f1') ? seed < 8 : team.includes('reshiram') && seed % 4 !== 3);
  const res = await battleOf(battleGame({ need: () => 1000, rule, mons: [...fillers(), { uid: 'kyurem', id: 646, power: 5 }, { uid: 'reshiram', id: 643, power: 5 }] }));
  assert.equal(res.best.wins, 45);
  assert.ok(res.best.uids.includes('reshiram'));
});
// A clock moving 20 s on at every look: a search's time cap is past as soon as it is looked at again
const slowClock = () => { let t = Date.now(); return class extends Date { static now() { return (t += 20000); } }; };
test('battles: a search under way waits between two runs while the game still owes the time away, its time limits and progress standing still, and ends as if it had not; stopped meanwhile, it plays no more', async () => {
  // Every step of the game's takes 40 ms, so the page gets its turn after each run
  const make = () => {
    let t = Date.now(), steps = 0;
    const g = battleGame({ need: (seed) => (seed % 3 ? 100 : 145), mons: [{ uid: 'kyurem', id: 646, power: 100 }, ...fillers()], globals: { Date: class extends Date { static now() { return t; } }, setInterval: () => 0, clearInterval: () => {} } });
    const step = g.ns.Adventure.step;
    g.ns.Adventure.step = () => { steps++; t += 40; return step(); };
    const pump = async (until, n = 4000) => {
      for (let i = 0; i < n && !until?.(); i++) {
        await new Promise((resolve) => setImmediate(resolve));
        for (const [id, x] of [...g.timers]) { g.timers.delete(id); t += x.ms; x.fn(); }
      }
    };
    const key = g.run('btFights()[0].key');
    return { g, key, pump, steps: () => steps, pass: (ms) => { t += ms; }, start: () => { g.run(`btCompute(${JSON.stringify(key)})`); }, busy: () => g.run('!!btJob'),
      res: () => g.run(`(() => { const r = btRes[${JSON.stringify(key)}]; return r && JSON.stringify([r.runs, r.now, r.best]); })()`) };
  };
  const plain = make(); plain.start(); await plain.pump(() => !plain.busy());
  assert.ok(plain.res());
  const held = make(); held.start(); await held.pump(() => held.steps() > 40);
  for (const [on, off] of [
    [() => { held.g.document.hidden = true; }, () => { held.g.document.hidden = false; }],
    [() => { held.g.page.titled = true; }, () => { held.g.page.titled = false; }],
    [() => { held.g.ns.CatchUp.busy = true; }, () => { held.g.ns.CatchUp.busy = false; }],
    [() => { held.g.ns.Screens.adventure.parked = true; }, () => { held.g.ns.Screens.adventure.parked = false; }],
  ]) {
    on(); await held.pump(() => held.g.run('!!btJob?.waits'));
    const at = held.steps(), clock = held.g.run('btClock() - btJob.t0');
    held.pass(3 * 3600e3); await held.pump(null, 20);
    assert.equal(held.steps(), at);
    off(); await held.pump(() => held.steps() > at);
    assert.ok(held.g.run('btClock() - btJob.t0') - clock < 2000, 'the wait is not counted');
    await held.pump(() => held.steps() > at + 40);
  }
  await held.pump(() => !held.busy());
  assert.equal(held.res(), plain.res());
  // Stopped while it waits
  const cut = make(); cut.start(); await cut.pump(() => cut.steps() > 40);
  cut.g.document.hidden = true; await cut.pump(() => cut.g.run('!!btJob?.waits'));
  const at = cut.steps(); cut.g.run('btJob.stop = true');
  await cut.pump(() => !cut.busy()); assert.deepEqual([cut.busy(), cut.steps(), cut.res()], [false, at, undefined]);
});
test('battles: swaps doing better at different places are tried together, so one round takes a team several swaps on', async () => {
  // The game's matchup reckoning has it backwards here, so the search starts from the six weakest, and the clock lets one
  // round of swaps start. 1, 2 or 3 in for any of them comes closer; only the three together win
  const weak = Array.from({ length: 6 }, (_, i) => ({ uid: `w${i}`, id: 20 + i, power: 1 }));
  const g = battleGame({ need: () => 80, mons: [...weak, ...[1, 2, 3].map((id) => ({ uid: `s${id}`, id, power: 30 }))], globals: { Date: slowClock() } });
  g.ns.Adventure.counterParts = (m) => ({ value: -m.power, dot: 0, para: 0 });
  const res = await battleOf(g);
  assert.deepEqual([res.best.wins, res.best.n], [60, 60]);
  assert.deepEqual(Array.from(res.best.uids).filter((u) => u.startsWith('s')).sort(), ['s1', 's2', 's3']);
});
test('battles: Pokémon out on an expedition count as the box\'s, under the game\'s rules; Apply waits until they are collected', async () => {
  // Every run asks 140 power. The Kyurem out on an expedition with five others gets there; the weaker one in the box does
  // not, and both Kyurems together, which the rules forbid, would
  const g = battleGame({ need: () => 140, mons: [{ uid: 'kyurem2', id: 646, power: 60 }, ...fillers()] });
  g.state.under = { slots: [{ mons: [{ uid: 'kyurem', id: 646, power: 100 }], end: Date.now() + 3600000 }] };
  const res = await battleOf(g);
  assert.deepEqual(Array.from(res.best.uids), ['kyurem', 'f1', 'f2', 'f3', 'f4', 'f5']);
  assert.equal(res.best.wins, 60);
  // Out, the game would drop it from the team: nothing is written, and the team is not called unfit
  assert.equal(g.run('btApply("zone:145")'), false);
  assert.equal(g.state.eventTeams['zone:145'], undefined);
  assert.ok(!g.run('btRes["zone:145"].stale'));
  // Collected, it is back in the box
  g.state.mons.push(...g.state.under.slots[0].mons);
  g.state.under.slots = [];
  assert.equal(g.run('btApply("zone:145")'), true);
  assert.deepEqual(Array.from(g.state.eventTeams['zone:145']), ['kyurem', 'f1', 'f2', 'f3', 'f4', 'f5']);
});
// As the game reads a zone's own team since v0.6.35: one of it that left the box keeps its place (S.teamAway: its uid and
// place), and is put back once home; and as it sends that team to the zone's fights, with any in it
function keepsPlaces(g) {
  const G = g.ns.Game;
  G.eventTeam = (key) => {
    const S = G.S, team = (S.eventTeams[key] ||= []), away = S.teamAway?.[key] || [], home = away.filter(([u]) => G.getMon(u));
    for (const [u, at] of home) if (team.length < 6 && !team.includes(u)) team.splice(at, 0, u);
    if (home.length) S.teamAway[key] = away.filter((x) => !home.includes(x));
    return team;
  };
  G.healTeam = () => { const own = G.S.adv?.zone ? G.eventTeam(`zone:${G.S.adv.zone.id}`) : []; if (own.length) G.S.team = own; };
}
test('battles: a zone team that keeps a place for one out on an expedition: each team tried goes in whole; once home that one counts as in the team, the save left as it is', async () => {
  // Every run asks 140 power: the Kyurem out with five others gets there, and sent alone, being the one a place is kept
  // for, would not
  const five = ['f1', 'f2', 'f3', 'f4', 'f5'], g = battleGame({ need: () => 140, mons: fillers(), zoneTeam: [...five] });
  keepsPlaces(g);
  g.state.under = { slots: [{ mons: [{ uid: 'kyurem', id: 646, power: 100 }], end: Date.now() + 3600000 }] };
  g.state.teamAway = { 'zone:145': [['kyurem', 0]] };
  const res = await battleOf(g), held = () => Array.from(g.run('btHeld(btFights().find((x) => x.key === "zone:145"))'));
  assert.deepEqual([Array.from(res.best.uids).sort(), res.best.wins], [[...five, 'kyurem'], 60]);
  assert.deepEqual(held(), five);
  g.state.mons.push(...g.state.under.slots[0].mons);
  g.state.under.slots = [];
  assert.deepEqual(held(), ['kyurem', ...five]);
  assert.deepEqual([Array.from(g.state.eventTeams['zone:145']), JSON.stringify(g.state.teamAway)], [five, '{"zone:145":[["kyurem",0]]}']);
});
test('battles: of two teams doing as well, the one without Pokémon out on an expedition, so it can go in now', async () => {
  // Every run asks 140 power: the Kyurem out on an expedition (150 with five others) and the one in the box (145) both
  // get there
  const g = battleGame({ need: () => 140, mons: [{ uid: 'kyurem2', id: 646, power: 95 }, ...fillers()] });
  g.state.under = { slots: [{ mons: [{ uid: 'kyurem', id: 646, power: 100 }], end: Date.now() + 3600000 }] };
  const res = await battleOf(g);
  assert.deepEqual(Array.from(res.best.uids), ['kyurem2', 'f1', 'f2', 'f3', 'f4', 'f5']);
  assert.equal(g.run('btApply("zone:145")'), true);
});
test('battles: of two teams doing as well, the one with the shiny Pokémon: a plain one in the team in place gives way to a shiny one of it as strong, whether the game counts the two one kind or two', async () => {
  // Every run asks 140 power. The team in place, a plain Kyurem with five others, gets there; the shiny Kyurem in the box
  // is as strong, so the box's one of that kind is the shiny one and the plain one in place is not among them
  const team = ['kyurem', 'f1', 'f2', 'f3', 'f4', 'f5'], shiny = ['kyurem-s', 'f1', 'f2', 'f3', 'f4', 'f5'];
  const mons = () => [{ uid: 'kyurem', id: 646, power: 100 }, { uid: 'kyurem-s', id: 646, power: 100, shiny: true }, ...fillers()];
  assert.deepEqual(Array.from((await battleOf(battleGame({ need: () => 140, zoneTeam: team, mons: mons() }))).best.uids), shiny);
  // As the game counts most Pokémon (beingOf), a shiny one a kind apart from the plain ones: both among the box's
  const g = battleGame({ need: () => 140, zoneTeam: team, mons: mons() });
  g.ns.Game.beingOf = (m) => m && `${m.shiny ? 'shiny' : 'mon'}:${m.id}`;
  assert.deepEqual(Array.from((await battleOf(g)).best.uids), shiny);
});
test('battles: a zone shut now by its time window is played as when it next opens, the game\'s clock put back after; one that does not open says so', async () => {
  // The zone opens in five hours; until then the game sends the team out at the first step, which no team gets past
  const opens = Date.now() + 5 * 3600e3;
  const g = battleGame({ need: () => 140, shut: (t) => t < opens, mons: [{ uid: 'kyurem', id: 646, power: 100 }, ...fillers()] });
  const res = await battleOf(g);
  assert.equal(res.best.wins, 60);
  assert.ok(res.when >= opens && res.when < opens + 3600e3, 'played in the first hour it is open');
  assert.equal(g.clock(), null);
  // Shut for good (a phase the game holds): nothing is played, and the result says so
  const never = await battleOf(battleGame({ need: () => 140, shut: () => true, mons: fillers() }));
  assert.equal(never.shut, true);
});
test('battles: past Elite V the ✦ step is listed and played as the game plays it, Elite V against the shiny legend, with no tier\'s rewards handed out and no Ball thrown on the copy', async () => {
  const g = battleGame({ elite: true, need: () => 140, mons: [{ uid: 'mewtwo', id: 150, power: 100 }, ...fillers()] });
  Object.assign(g.ns.LegendZones, { eliteBest: () => 5, chromaStage: () => 2 });
  g.state.elite = { 145: { t: 5, r: { t: 5, ats: {} } } };
  const seen = [], step = g.ns.Adventure.step;
  g.ns.Adventure.step = () => { const S = g.ns.Game.S; seen.push([S.adv.zone?.elite, S.adv.zone?.chroma, S.adv.nodes.at(-1).shiny, S.adv.nodes.at(-1).nocatch, S.elite?.[145]?.r?.t]); return step(); };
  const f = g.run('btFights().find((x) => x.kind === "elite")');
  assert.deepEqual([f.key, f.tier, f.chroma], ['elite:145:c2', 6, 2]);
  const res = await battleOf(g, 'elite');
  assert.equal(res.best.wins, 60);
  // Its stage 2, the shiny let go once beaten: a catch would have the game send the cloud save at once
  assert.deepEqual(seen[0], [5, 2, true, true, 5]);
  assert.deepEqual(JSON.parse(JSON.stringify(g.state.elite)), { 145: { t: 5, r: { t: 5, ats: {} } } });
  // Elite I, never beaten: the copy holds it beaten, so a win hands no reward out; the save holds no Elite record still
  const g1 = battleGame({ elite: true, need: () => 140, mons: [{ uid: 'mewtwo', id: 150, power: 100 }, ...fillers()] }), seen1 = [], step1 = g1.ns.Adventure.step;
  g1.ns.Adventure.step = () => { const S = g1.ns.Game.S; seen1.push([S.adv.zone?.elite, S.adv.zone?.chroma, S.elite?.[145]?.r?.t]); return step1(); };
  await battleOf(g1, 'elite');
  assert.deepEqual(seen1[0], [1, undefined, 5]);
  assert.equal(g1.state.elite, undefined);
});
test('battles: Elite V already won, which since v0.6.33 can be fought again for nothing, is not listed; the ✦ step past it still is', () => {
  const g = battleGame({ elite: true, need: () => 140, mons: fillers() }), cx = { stage: 0 };
  Object.assign(g.ns.LegendZones, { eliteBest: () => 5, eliteReplay: () => true, chromaStage: () => cx.stage });
  const tiers = () => JSON.parse(g.run('JSON.stringify(btFights().filter((x) => x.kind === "elite").map((x) => x.tier))'));
  assert.deepEqual(tiers(), []);
  cx.stage = 2;
  assert.deepEqual(tiers(), [6]);
  // Its shiny caught: nothing is left to win there
  cx.stage = 3;
  assert.deepEqual(tiers(), []);
  g.ns.LegendZones.eliteBest = () => 4;
  assert.deepEqual(tiers(), [5]);
});
// The battle port (btEngine) on the fake, put in place of the one the page makes: a port that plays the fake's own
// battles agrees with the game; one ending them the other way, or failing, must not reach the odds; one meeting a
// branch it does not play leaves that run to the game and stays on.
test('battles: an Elite fight\'s battle port is held to the game\'s steps, so one that ends runs apart from them, or fails, is turned off before it changes the odds shown', async () => {
  // Mewtwo and five others make 150: a run asking 100 is won, one in three asks 200 and is lost
  const search = async (port) => {
    const g = battleGame({ elite: true, need: (seed) => (seed % 3 === 0 ? 200 : 100), mons: [{ uid: 'mewtwo', id: 150, power: 100 }, ...fillers()] });
    if (port) g.run(`btEng = { fight: ${port} }`);
    const res = await battleOf(g, 'elite');
    return { best: JSON.stringify([res.best.uids, res.best.wins, res.best.n, res.best.prog, res.best.steps]), on: g.run('btTrialEng.elite.on') };
  };
  const plays = (flip) => `(adv, max) => {
    let steps = 0, ev = [];
    while (steps < max && !ev.some((e) => e.type === 'victory' || e.type === 'fled')) { ev = NS.Adventure.step(); steps++; }
    if (${flip}) ev = ev.some((e) => e.type === 'victory') ? [{ type: 'fled' }] : [{ type: 'victory' }];
    return { ev, steps, ties: 0 };
  }`;
  const game = await search(null);
  assert.match(game.best, /^\[\["mewtwo","f1","f2","f3","f4","f5"\],40,60,/);
  assert.deepEqual(await search(plays(false)), { best: game.best, on: true });
  assert.deepEqual(await search(plays(true)), { best: game.best, on: false });
  assert.deepEqual(await search('() => { throw new Error("port"); }'), { best: game.best, on: false });
  assert.deepEqual(await search('() => { throw Object.assign(new Error("gone"), { unported: true }); }'), { best: game.best, on: true });
});
for (const own of [true, false]) test(`battles: a run ${own ? 'the game' : 'its port'} plays another way once, as the browser has the game draw a speed tie again, does not turn the port off`, async () => {
  // Every run is lost, but for the first the game's own steps play, or the port, which is won
  const g = battleGame({ elite: true, need: () => 200, mons: [{ uid: 'mewtwo', id: 150, power: 100 }, ...fillers()] });
  let odd = 1, inPort = false;
  const step = g.ns.Adventure.step;
  g.run('globalThis').portIn = (v) => { inPort = v; };
  g.ns.Adventure.step = () => { const ev = step(); return inPort !== own && odd && ev?.some((e) => e.type === 'fled') ? (odd--, [{ type: 'victory' }]) : ev; };
  g.run(`btEng = { fight: (adv, max) => {
    let steps = 0, ev = [];
    portIn(true);
    while (steps < max && !ev.some((e) => e.type === 'fled')) { ev = NS.Adventure.step(); steps++; }
    portIn(false);
    return { ev, steps, ties: 0 };
  } }`);
  await battleOf(g, 'elite');
  // The core has nothing of this game's to lay the fight out from, which it says
  assert.deepEqual([g.run('btTrialEng.elite.on'), Array.from(g.run('faults'), (x) => x.where), odd], [true, ['core elite'], 0]);
});
test('battles: a roaming legend\'s runs in the battle port are held to the game\'s steps too, and a port ending them apart is turned off', async () => {
  const search = async (port) => {
    const { g } = roamBattle({ need: (seed) => (seed % 3 === 0 ? 200 : 100), mons: [{ uid: 'mewtwo', id: 150, power: 100 }, ...fillers()] });
    if (port) g.run(`btEng = { fight: ${port} }`);
    const res = await battleOf(g, 'roam');
    return { best: JSON.stringify([res.best.uids, res.best.wins, res.best.n, res.best.steps]), on: g.run('btTrialEng.roam.on') };
  };
  const plays = (end) => `(adv, max) => {
    let steps = 0, ev = [];
    while (steps < max && !ev.some((e) => e.type === 'defeat' || e.type === 'fled')) { ev = NS.Adventure.step(); steps++; }
    return { ev: ${end}, steps, ties: 0 };
  }`;
  const game = await search(null);
  assert.match(game.best, /,40,60,/);
  assert.deepEqual(await search(plays('ev')), { best: game.best, on: true });
  assert.deepEqual(await search(plays("[{ type: 'fled', calm: true }]")), { best: game.best, on: false });
});
// The game's update hook (Update.between) on the fake: called in the same step as a lost fight's team goes down, as the
// game's defeat does. Its boot.js names the build given (or fails to load, or stalls until the check gives it up), the
// running build being BUILD, which the page holds as boot.js left it (window.BUILD), not the game's module table.
function updateGame({ boot, reloaded = null }) {
  const BUILD = 'e221ebe30d', CDN = 'https://pokecatch-online.app/';
  const live = { boot, between: 0, steps: 0, fetched: [] };
  const weak = [11, 12, 13, 14, 15, 16].map((id) => ({ uid: `w${id}`, id, power: 25 }));
  const strong = [21, 22, 23, 24, 25, 26].map((id) => ({ uid: `s${id}`, id, power: 50 }));
  const g = battleGame({ need: (seed) => (seed % 4 === 0 ? 200 : 100), mons: [...weak, ...strong], zoneTeam: weak.map((m) => m.uid),
    mods: () => ({ Update: { between: () => { live.between++; } } }),
    globals: {
      window: { BUILD, CDN },
      fetch: async (url, opts) => {
        live.fetched.push({ url, cache: opts?.cache, credentials: opts?.credentials });
        if (live.boot == null) throw new Error('offline');
        if (live.boot === 'stall') {
          live.cut = [...g.timers.values()].some((t) => t.ms === 2000);
          return new Promise((_, reject) => opts?.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
        }
        return { ok: true, text: async () => `window.CDN="${CDN}",window.BUILD="${live.boot}",window.ONLINE=100;` };
      },
      AbortController,
      sessionStorage: { getItem: (k) => (k === 'pokecatch.update' ? reloaded : null) },
      setInterval: () => 0, clearInterval: () => {},
    } });
  const step = g.ns.Adventure.step;
  g.ns.Adventure.step = () => { live.steps++; const ev = step(); if (ev.some((e) => e.type === 'allyKo')) g.ns.Update.between(); return ev; };
  return { g, live, BUILD, CDN };
}
test('battles: while a game update waits, a fight played in the game\'s steps is not worked out, so no lost run reaches the game\'s update hook; with none waiting it is worked out as before', async () => {
  // boot.js names another build: refused before a single step, the hook never called, nothing to apply, and the row says why
  const up = updateGame({ boot: 'f00ba12345' });
  const refused = await computeOf(up.g, 'zone:145');
  assert.equal(refused.update, true);
  assert.deepEqual([up.live.steps, up.live.between], [0, 0]);
  assert.deepEqual(up.live.fetched, [{ url: `${up.CDN}boot.js`, cache: 'no-cache', credentials: 'omit' }]);
  assert.equal(up.g.run('btApply("zone:145")'), false);
  assert.ok(rowOf(up.g, '(x) => x.key === "zone:145"').includes(up.g.run('T().btUpdWait')));
  // The game keeps a build it has seen until the page reloads: so does the check, which fetches no more
  up.live.boot = up.BUILD;
  assert.equal((await computeOf(up.g, 'zone:145')).update, true);
  assert.deepEqual([up.live.steps, up.live.between, up.live.fetched.length], [0, 0, 1]);
  // The same build: worked out as before (the zone's team loses the runs asking 200), the check kept a minute
  const same = updateGame({ boot: 'e221ebe30d' });
  const res = await computeOf(same.g, 'zone:145');
  assert.deepEqual([res.update, res.now.wins, res.now.n, res.best.wins, res.best.n], [undefined, 45, 60, 60, 60]);
  assert.ok(same.live.between > 0, 'the fake hook does see lost runs when nothing waits');
  await computeOf(same.g, 'zone:145');
  assert.equal(same.live.fetched.length, 1);
  // The build this tab was last reloaded for, or a check that fails, is no update waiting, as for the game
  const reloaded = await computeOf(updateGame({ boot: 'f00ba12345', reloaded: 'f00ba12345' }).g, 'zone:145');
  assert.deepEqual([reloaded.update, reloaded.best.wins], [undefined, 60]);
  const offline = updateGame({ boot: null });
  const off = await computeOf(offline.g, 'zone:145');
  assert.deepEqual([off.update, off.best.wins, offline.live.fetched.length], [undefined, 60, 1]);
});
test("battles: an update check that stalls is given up after 2 s, as the game's own is, and the fight is worked out", async () => {
  const up = updateGame({ boot: 'stall' });
  const res = await computeOf(up.g, 'zone:145');
  assert.equal(up.live.cut, true);
  assert.deepEqual([res.update, res.best.wins], [undefined, 60]);
});

// The gym planner on the fake game: four Unova chapters, each with a route and a gym (chapter 0's beaten) and named
// after its badge as the game names them, then a fifth in Johto, not open yet; the level cap of a chapter 20 + 10 × the
// chapter, and while one is to clear, as the game's nextGymOf has it, that of the next chapter with a gym, or its own in
// a region capping every chapter (everyCap). A chapter is laid out as the game lays it out, step by step, a route's two
// wild battles then its trainers; a step wanting a choice (a gift) holds the run, as the game's does until it is made.
// A Pokémon's strength is its species' (POW) times its level; a team wins a battle when its strength reaches what the
// battle asks: a gym what the run asks (need), a trainer or a fixed encounter its own ask, a wild Pokémon nothing. A
// battle lost on the way is the game's defeat; at a gym the team falls and the leader stays. A fixed encounter that
// cannot be caught (nocatch, as a chapter's boss may be) leaves calm once beaten. Kept: each wild or fixed encounter's
// capture rate as it ends (rates) and each roaming legend met (roamers). Species 10 evolves into 11 at level 25 (the
// game's own check, Game.levelEvolutions); 30 only by items, to 31 or 32. 50 is wild from chapter 1; chapter 2 also has
// a gift of 60 or 61, a fixed encounter (81), a fossil revived (140), a town's trade (70 for 82), an item found and an
// egg (172 or 173).
const POW = { 11: 3, 31: 5, 32: 5, 50: 4, 60: 4 };
function gymGame({ mons, need, chapter = 1, unlocked = 1, johto = false, pow = POW, globals = {} }) {
  const strength = (m) => (pow[m?.id] ?? 1) * (+m?.level || 1);
  const g = battleGame({ need, mons, globals: { setInterval: () => 0, clearInterval: () => {}, ...globals } });
  const G = g.ns.Game, A = g.ns.Adventure, ST = g.ns.STORY;
  const route = (name, species) => ({ kind: 'route', name, bg: 'prairie', wild: 2, trainers: 0, species });
  const gym = (leader, badge, team) => ({ kind: 'gym', name: `${leader} Gym`, bg: 'gym', leader, badge, team });
  ST.CHAPTERS.splice(0, ST.CHAPTERS.length,
    { name: 'Badge A', steps: [route('Route 0', [70]), gym('Ann', 'A', [[70, 12]])] },
    { name: 'Badge B', steps: [route('Route 1', [71, 50]), gym('Bea', 'B', [[71, 20], [50, 25]])] },
    { name: 'Badge C', steps: [route('Route 2', [50, 80]), { kind: 'gift', name: 'Lab', bg: 'town', gift: { key: 'pick', choices: [60, 61], level: 10 } },
      { kind: 'static', name: 'Cave', bg: 'cave', id: 81 }, { kind: 'trade', name: 'Lab', bg: 'town', level: 30, offers: [['dome-fossil', 140]] },
      { kind: 'heal', name: 'Town', bg: 'town' }, { kind: 'find', name: 'Museum', bg: 'town', item: 'old-amber', once: 'amber' },
      { kind: 'egg', name: 'Daycare', bg: 'town', id: [172, 173], once: 'odd' }, gym('Cid', 'C', [[80, 30], [81, 35]])] },
    { name: 'Badge D', steps: [route('Route 3', [71]), gym('Dee', 'D', [[71, 40]])] },
    { name: 'Badge E', reg: 'johto', steps: [route('Route 4', [90]), gym('Eve', 'E', [[90, 50]])] });
  Object.assign(ST, {
    regionOf: (ch) => ({ key: ST.CHAPTERS[ch]?.reg || 'unova' }), regionUnlocked: (reg) => reg === 'unova' || johto,
    aceOf: (ch) => 15 + 10 * ch, capOf: (ch) => 20 + 10 * ch, gymTeam: (ch, s) => s.team, TOWN_TRADES: { Town: [[70, 82]] },
    chaptersOf: (reg) => ST.CHAPTERS.flatMap((_, ch) => (ST.regionOf(ch).key === reg ? [ch] : [])),
    nextGymOf: (reg, adv) => ST.chaptersOf(reg).find((ch) => ch >= (adv?.unlocked || 0) && (ST.REGIONS.find((r) => r.key === reg)?.everyCap || ST.CHAPTERS[ch].steps.some((s) => s.kind === 'gym'))) ?? null,
    staticLevel: (ch, s) => s.level ?? ST.aceOf(ch), trainerTeam: (ch, s) => s.team,
  });
  Object.assign(g.ns.EVOLUTIONS, { 10: [{ to: 11, level: 25 }], 30: [{ to: 31, item: 'x' }, { to: 32, item: 'y' }] });
  const setDice = G.setDice;
  let seed = 0;
  Object.assign(G, {
    setDice: (d) => { seed = d?.seed; setDice(d); },
    levelEvolutions: (m) => (g.ns.EVOLUTIONS[m.id] || []).filter((e) => e.level && m.level >= e.level),
    // A Pokémon's stats are its strength, all in its HP
    statsOf: (m) => ({ hp: strength(m), atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }),
  });
  Object.assign(A, {
    counterParts: (m) => ({ value: strength(m), dot: 0, para: 0 }),
    // A route's roaming legend (roam) met on its first wild battle
    buildChapter: (ch) => {
      const nodes = [];
      for (const s of ST.CHAPTERS[ch].steps) {
        const at = { name: s.name, bg: s.bg };
        if (s.kind === 'route') {
          for (let i = 0; i < s.wild; i++) nodes.push({ ...at, type: 'wild', areas: [s.name], ...(i === 0 && s.roam ? { roamer: s.roam } : {}) });
          for (let i = 0; i < s.trainers; i++) nodes.push({ ...at, type: 'trainer', classes: ['youngster'], ask: s.ask });
        } else if (s.kind === 'gym') nodes.push({ ...at, type: 'gym', gym: s, team: s.team });
        else if (s.kind === 'trainer') nodes.push({ ...at, type: 'trainer', trainer: s.trainer, team: s.team, ask: s.ask, chapterBoss: s.chapterBoss });
        else if (s.kind === 'static') nodes.push({ ...at, type: 'static', id: s.id, level: s.level, ask: s.ask, rate: 45, nocatch: s.nocatch, chapterBoss: s.chapterBoss });
        else if (s.kind === 'heal') nodes.push({ ...at, type: 'heal' });
        else nodes.push({ ...at, type: s.kind === 'gift' ? 'gift' : 'item' });
      }
      Object.assign(G.S.adv, { chapter: ch, nodes, node: 0, battle: null, pending: null });
    },
    step: () => {
      const S = G.S, adv = S.adv, n = adv.nodes[adv.node], power = S.team.reduce((sum, u) => sum + strength(S.mons.find((m) => m.uid === u)), 0);
      if (n?.type === 'heal') { adv.node++; return [{ type: 'heal' }]; }
      if (!['wild', 'trainer', 'static', 'gym'].includes(n?.type)) return [{ type: 'waiting' }];
      if (!adv.battle) {
        adv.battle = { kind: n.type, enemies: [{ hp: 50, nocatch: !!n.nocatch }], rate: n.rate ?? null };
        if (n.roamer) g.roamers.push(n.roamer);
        return [{ type: 'battleStart' }];
      }
      const b = adv.battle;
      adv.battle = null;
      adv.node++;
      if (b.kind === 'wild' || b.kind === 'static') g.rates.push(b.rate);
      if (power >= (n.type === 'gym' ? need(seed) : n.ask || 0)) return [b.enemies[0].nocatch ? { type: 'fled', calm: true } : { type: 'victory' }];
      return n.type === 'gym' ? [{ type: 'allyKo' }, { type: 'fled' }] : [{ type: 'allyKo' }, { type: 'defeat' }];
    },
  });
  Object.assign(g, { rates: [], roamers: [] });
  Object.assign(g.adv, { chapter, unlocked, badges: ['A'], gifts: {} });
  g.state.team = mons.map((m) => m.uid);
  return g;
}
// A gym's row as the panel draws it, with the Pokédex's where-and-how-often words (sprites stubbed to species:level)
const spotSource = source.slice(source.indexOf('  const spotWhere = '), source.indexOf('  // What a legend zone waits for'))
  + source.slice(source.indexOf('  const spotText = '), source.indexOf('\n', source.indexOf('  const spotText = ')));
function loadBattleRows(g) {
  if (!g.run('typeof btRowHTML === "function"')) g.run(`${escSource}\nconst nameOf = (id) => String(id), spr = (id) => \`<i data-sp="\${id}"></i>\`, sprRank = (m) => \`<i data-mon="\${m.id}:\${m.level}"></i>\`, condIcon = (k) => \`[\${k}]\`, doneHTML = (s) => s, num = String, ugHM = () => '', itemSrc = (k) => k, shinyBadge = () => '', rankBadge = () => '', rankOf = () => 0, ico = () => '', castRowHTML = () => '', tryHTML = () => '';\n${lineSource}\n${tryNumSource}\n${spotSource}\n${btRowSource}`);
}
function gymRowOf(g, key) {
  loadBattleRows(g);
  return g.run(`btRowHTML(btFights().find((x) => x.key === ${JSON.stringify(key)}))`);
}
// The whole page of its tab
const btPageSource = source.slice(source.indexOf('  // The Battles page: tabs'), source.indexOf('  // ---- Training tried out'));
function btPageOf(g) {
  if (!g.run('typeof battleHTML === "function"')) {
    loadBattleRows(g);
    g.run(`const helpBtn = () => '', raidMinHTML = () => '', queueBtn = () => '';\n${btPageSource}`);
  }
  return g.run('battleHTML()');
}
const gymKeys = (g) => Array.from(g.run('btFights().filter((f) => f.kind === "gym").map((f) => [f.key, f.cap, f.here])'), (x) => Array.from(x));
test('gym planner: lists the gym of a chapter being replayed and the next three unbeaten, in story order while their region is open, each with its level cap and leader\'s team', () => {
  const mons = [{ uid: 'a', id: 10, level: 12 }];
  assert.deepEqual(gymKeys(gymGame({ mons })), [['gym:1', 30, true], ['gym:2', 40, false], ['gym:3', 50, false]]);
  assert.deepEqual(gymKeys(gymGame({ mons, chapter: 0 })), [['gym:0:again', null, true], ['gym:1', 30, false], ['gym:2', 40, false], ['gym:3', 50, false]]);
  // Johto shut: the list stops at its border; open, its gym follows; a badge held skips its gym
  assert.deepEqual(gymKeys(gymGame({ mons, chapter: 2, unlocked: 2 })), [['gym:2', 40, true], ['gym:3', 50, false]]);
  const open = gymGame({ mons, chapter: 2, unlocked: 2, johto: true });
  open.adv.badges.push('D');
  assert.deepEqual(gymKeys(open), [['gym:2', 40, true], ['gym:4', 60, false]]);
  const row = gymRowOf(gymGame({ mons }), 'gym:2');
  assert.ok(row.includes('<b>Badge C</b>') && !row.includes('Cid'), 'named after its chapter, not its leader');
  assert.ok(row.includes('上限 Lv.40'), 'the level cap shown');
  assert.ok(row.includes('<i data-sp="80"></i><i class="cc-lvb">30</i>') && row.includes('<i data-sp="81"></i><i class="cc-lvb">35</i>'), 'the leader\'s team with levels');
});
test('gym planner: by night a gym shows the leader\'s team of then, and a chance worked out by day says to work it out again; back by day, not', async () => {
  const g = gymGame({ mons: [{ uid: 'a', id: 70, level: 38 }], need: () => 30 });
  g.ns.WEATHER.current = () => null;
  Object.assign(g.ns.STORY.CHAPTERS[1].steps.at(-1), { atNight: { leader: 'Nyx', team: [[80, 25]] } });
  const r = await computeOf(g, 'gym:1');
  const row = () => { delete r.skyNow; return gymRowOf(g, 'gym:1'); };
  assert.ok(row().includes('<i data-sp="71"></i><i class="cc-lvb">20</i>') && !row().includes('cc-btsky'));
  g.phase('night');
  assert.ok(row().includes('<i data-sp="80"></i><i class="cc-lvb">25</i>') && !row().includes('<i data-sp="71">'));
  assert.match(row(), /cc-btlo cc-btsky">[^<]*\[night\][^<]*\[day\]/);
  g.phase('day');
  assert.ok(!row().includes('cc-btsky'));
});
test('gym planner: with every gym of the open regions beaten, the last chapter among them, whose leader has no badge, the one you are in and the maps best to play again stand in their place; until then that chapter is ahead', () => {
  const mons = [{ uid: 'a', id: 10, level: 12 }];
  // The story's last chapter ends on a leader without a badge, and stays the furthest reached once beaten
  const last = (done = {}) => {
    const g = gymGame({ mons, chapter: 1, unlocked: 4, johto: true });
    Object.assign(g.ns.STORY.CHAPTERS[4].steps.at(-1), { leader: 'AZ', badge: null });
    g.adv.badges = ['A', 'B', 'C', 'D'];
    Object.assign(g.adv, done);
    return g;
  };
  const ahead = [['gym:1:again', null, true], ['gym:4', 60, false]], beaten = [['gym:1:again', null, true], ['gym:3:again', null, false]];
  assert.deepEqual(gymKeys(last()), ahead);
  // Beaten by the game's records: its reward paid, or a win counted
  for (const done of [{ paidLeaders: { '4:AZ': 1 } }, { gyms: { 4: { AZ: { w: 1, l: 2 } } } }]) assert.deepEqual(gymKeys(last(done)), beaten);
  assert.deepEqual(gymKeys(last({ gyms: { 4: { AZ: { w: 0, l: 2 } } } })), ahead);
  // The region ahead still shut: the same, and the one you are in once only
  const shut = gymGame({ mons, chapter: 0, unlocked: 3 });
  shut.adv.badges = ['A', 'B', 'C', 'D'];
  assert.deepEqual(gymKeys(shut), [['gym:0:again', null, true], ['gym:3:again', null, false]]);
  shut.adv.chapter = 3;
  assert.deepEqual(gymKeys(shut), [['gym:3:again', null, true]]);
});
test('gym planner: a beaten League is one fight from its first member to its champion, worked out with nothing to train or catch; the page names the maps to play again, what for, and says any other shows once entered', async () => {
  const g = gymGame({ mons: [{ uid: 'a', id: 10, level: 100 }, { uid: 'b', id: 11, level: 100 }], need: () => 250, chapter: 2, unlocked: 6, johto: true });
  const ST = g.ns.STORY, { regionUnlocked } = ST, A = g.ns.Adventure, { buildChapter } = A, went = [];
  const room = (leader, badge) => ({ name: `Room of ${leader}`, reg: 'kanto', league: true, steps: [{ kind: 'heal', name: 'Plateau', bg: 'town' }, { kind: 'gym', name: 'Room', bg: 'gym', leader, badge, team: [[131, 56]] }] });
  ST.CHAPTERS.push(room('Lorelei', 'L1'), room('Blue', 'L2'));
  Object.assign(ST, { regionUnlocked: (reg) => reg === 'kanto' || regionUnlocked(reg), leagueOf: (ch) => (ch === 5 || ch === 6 ? [5, 6] : null) });
  A.buildChapter = (ch) => { went.push(ch); return buildChapter(ch); };
  g.ns.Game.regionDone = () => true;
  g.adv.badges = ['A', 'B', 'C', 'D', 'E', 'L1', 'L2'];
  assert.deepEqual(gymKeys(g), [['gym:2:again', null, true], ['gym:6:again', null, false], ['gym:3:again', null, false]]);
  g.run('btView = "gym"');
  const page = btPageOf(g), text = (s) => g.run(`T().${s}`);
  for (const s of ['btLoops', 'btLoopAny', 'btLoopFor.xp', 'btLoopFor.both', 'btHere']) assert.ok(page.includes(text(s)), s);
  assert.ok(!page.includes(text('btGyms')) && !page.includes('上限'), 'nothing ahead, no level cap to reach');
  assert.ok(page.includes(`<b>${g.run('T().btLeagueName(regionName("kanto"))')}</b>`) && !page.includes('Room of'), 'the League by its own name');
  // In any of its rooms you are at the League
  g.adv.chapter = 5;
  assert.deepEqual(gymKeys(g), [['gym:6:again', null, true], ['gym:3:again', null, false]]);
  const r = await computeOf(g, 'gym:6:again');
  assert.deepEqual([Array.from(new Set(went)), r.best.wins, r.best.n, r.plan], [[5, 6], 60, 60, undefined]);
  // One still ahead: the maps give way to it
  g.adv.badges.pop();
  g.ns.Game.regionDone = () => false;
  assert.deepEqual(gymKeys(g), [['gym:5', 70, true], ['gym:6', 80, false]]);
  assert.ok(!btPageOf(g).includes(text('btLoopAny')));
});
test('gym planner: the box trained to the cap evolves by level as the game would, beats a gym the current levels lose, and the real save is never touched', async () => {
  // 10 and 30 at level 12: 24 against the 150 every run asks. At the cap of 40, 10 has become 11 (3 × 40) and 30, which
  // evolves only by items, stays: 160
  const g = gymGame({ mons: [{ uid: 'a', id: 10, level: 12 }, { uid: 'b', id: 30, level: 12 }], need: () => 150 });
  const before = JSON.stringify(g.state);
  const r = await computeOf(g, 'gym:2');
  assert.deepEqual([r.plan, r.cap, r.now.wins, r.best.wins, r.trained.wins, r.trained.n, r.full], [true, 40, 0, 0, 60, 60, true]);
  assert.deepEqual(Array.from(r.trained.mons, (m) => `${m.id}:${m.level}`).sort(), ['11:40', '30:40']);
  assert.equal(r.catches.length, 0, 'nothing recommended when the trained team wins every run');
  assert.equal(JSON.stringify(g.state), before, 'the save is as it was');
  assert.ok(!g.calls.some(([c]) => c === 'save'), 'never saved');
  assert.deepEqual(Array.from(g.state.mons, (m) => `${m.id}:${m.level}`), ['10:12', '30:12']);
  const row = gymRowOf(g, 'gym:2');
  assert.match(row, /练到 Lv\.40[^]*title="10（练成11） Lv\.12 → 40"><i data-sp="11"><\/i><i class="cc-lvb cc-lvup">\+28<\/i>/, 'the trained team as it would be, with the levels to gain');
  assert.match(row, /title="30 Lv\.12 → 40"><i data-sp="30"><\/i><i class="cc-lvb cc-lvup">\+28<\/i>/);
  assert.ok(!row.includes(g.run('T().btCatchHead')) && !row.includes(g.run('T().btCatchNone')), 'nothing to catch when it wins every run');
  assert.ok(row.includes(g.run('T().btNoWin')), 'at current levels no team wins');
  const trained = row.slice(row.indexOf('cc-bthd">练到 Lv.40<'));
  assert.ok(row.indexOf('cc-bthd">现在的等级<') < row.indexOf('cc-bthd">练到 Lv.40<'), 'levels now, then trained to the cap, each under its heading');
  assert.deepEqual(Array.from(trained.matchAll(/class="cc-btl">([^<]*)</g), (m) => m[1]), ['当前'], 'the team in place being the best trained, it has one row there');
  assert.ok(trained.includes('已是最佳'));
});
test('gym planner: of trained teams winning every run, the stronger at the cap is taken, though it needs more levels than one caught higher; of two as strong, the one needing least training, with the levels it needs', async () => {
  // One a team, against the 155 every run asks. 60 at level 38 (152 now, 4 × 40 = 160 at the cap of 40), the team in
  // place, and 31 at level 5 (25 now, 200 at the cap) both win at the cap: 31, the stronger there, is taken
  const g = gymGame({ mons: [{ uid: 'b', id: 31, level: 5 }, { uid: 'a', id: 60, level: 38 }], need: () => 155 });
  g.ns.CONFIG.TEAM_SIZE = 1; g.state.team = ['a'];
  const r = await computeOf(g, 'gym:2');
  assert.deepEqual([r.best.wins, r.trained.wins, r.trained.n, Array.from(r.trained.uids)], [0, 60, 60, ['b']]);
  assert.match(gymRowOf(g, 'gym:2'), /title="31 Lv\.5 → 40"><i data-sp="31"><\/i><i class="cc-lvb cc-lvup">\+35<\/i>/, 'the levels to gain on its sprite');
  // 50 at level 30, the team in place, and 60 at level 38 are as strong at the cap (160): the one two levels short
  const even = gymGame({ mons: [{ uid: 'c', id: 50, level: 30 }, { uid: 'a', id: 60, level: 38 }], need: () => 155 });
  even.ns.CONFIG.TEAM_SIZE = 1; even.state.team = ['c'];
  assert.deepEqual(Array.from((await computeOf(even, 'gym:2')).trained.uids), ['a']);
  assert.match(gymRowOf(even, 'gym:2'), /title="60 Lv\.38 → 40"><i data-sp="60"><\/i><i class="cc-lvb cc-lvup">\+2<\/i>/);
});
test('gym planner: on a slow device the trained search goes on swapping while its best loses runs, so the first compute finds what another would', async () => {
  // Three a team, against the 420 every run asks, the clock past the planner's time cap at every look. The game's
  // matchup reckoning has it backwards, so the search starts from the team in place, 71, 72 and 73 (40 each at the cap
  // of 40); only 50, 60 and 11 together win (160 + 160 + 120 at the cap), three swaps away
  const mons = [[71, 40], [72, 40], [73, 40], [50, 20], [60, 20], [11, 20]].map(([id, level], i) => ({ uid: 'abcdef'[i], id, level }));
  const g = gymGame({ mons, need: () => 420, globals: { Date: slowClock() } });
  g.ns.CONFIG.TEAM_SIZE = 3; g.state.team = ['a', 'b', 'c'];
  g.ns.Adventure.counterParts = (m) => ({ value: -(POW[m.id] ?? 1), dot: 0, para: 0 });
  const r = await computeOf(g, 'gym:2');
  assert.deepEqual([r.trained.wins, r.trained.n, Array.from(r.trained.uids).sort()], [60, 60, ['d', 'e', 'f']]);
});
test('gym planner: the trained team, when not the best now, has its own Apply, which puts it in to be trained; it is then the team in place, as it plays now; the team in place has its chance at the cap beside it', async () => {
  // One a team, against the 170 every run asks: 60 at level 38 (152 now, 160 at the cap of 40), the team in place,
  // comes closest now; only 31 at level 5 (25 now, 200 at the cap) wins once trained
  const g = gymGame({ mons: [{ uid: 'a', id: 60, level: 38 }, { uid: 'b', id: 31, level: 5 }], need: () => 170 });
  g.ns.CONFIG.TEAM_SIZE = 1; g.state.team = ['a'];
  const r = await computeOf(g, 'gym:2');
  assert.deepEqual([Array.from(r.now.uids), Array.from(r.best.uids), Array.from(r.trained.uids), r.trained.wins], [['a'], ['a'], ['b'], 60]);
  assert.deepEqual([r.atCap.a.wins, r.atCap.a.n, Array.from(r.atCap.a.mons, (m) => `${m.id}:${m.level}`)], [0, 60, ['60:40']]);
  // A row of a section: the rows after its heading, up to the next row or heading
  const labels = () => Array.from(gymRowOf(g, 'gym:2').matchAll(/class="cc-btk"><span class="cc-btl">([^<]*)</g), (m) => m[1]);
  const lineIn = (row, head, label) => { const part = row.slice(row.indexOf(`cc-bthd">${head}<`)); return part.slice(part.indexOf(`cc-btl">${label}<`)).split(/<span class="cc-btk">|<span class="cc-bthd">|<\/div>/)[0]; };
  const line = (head, label) => lineIn(gymRowOf(g, 'gym:2'), head, label);
  const share = (html) => [html.match(/class="cc-btof"[^>]*>([^<]*)</)[1], html.match(/cc-btpct[^>]*>([^<]*)</)[1]];
  // No team wins now, so there is no best to put in: the team in place, then at the cap it and the trained team
  assert.deepEqual(labels(), ['对手', '当前', '当前', '最佳']);
  assert.deepEqual(share(line('练到 Lv.40', '当前')), ['0/60', '0%']);
  assert.ok(line('练到 Lv.40', '当前').includes('title="60 Lv.38 → 40"><i data-sp="60"></i><i class="cc-lvb cc-lvup">+2</i>'), 'the team in place at the cap, with the levels to gain');
  assert.ok(!line('练到 Lv.40', '当前').includes('</button>'), 'nothing to apply: it is in place');
  assert.ok(line('练到 Lv.40', '最佳').includes('>应用</button>'), 'Apply beside the trained team');
  assert.equal(g.run('btApply("gym:2", "trained")'), true);
  assert.deepEqual(Array.from(g.state.team), ['b']);
  assert.ok(g.calls.some(([c]) => c === 'save'), 'saved');
  const now = g.run('btRes["gym:2"].now');
  assert.deepEqual([Array.from(now.uids), now.wins, now.n], [['b'], 0, 60]);
  assert.ok(line('练到 Lv.40', '最佳').includes('data-bt-which="back"') && !line('练到 Lv.40', '最佳').includes('>应用</button>'), 'put in: the team before can be put back');
  assert.deepEqual(labels(), ['对手', '当前', '当前', '最佳'], 'the card keeps its rows');
  assert.deepEqual(share(line('练到 Lv.40', '当前')), ['60/60', '100%']);
  assert.ok(line('练到 Lv.40', '当前').includes('data-sp="31"'), 'the team now in place at the cap');
  // With a best now to put in (50 at level 39, 156 now, 160 at the cap, against 155), its Apply makes it the team in
  // place, the row then showing it at the cap
  const b2 = gymGame({ mons: [{ uid: 'a', id: 60, level: 38 }, { uid: 'c', id: 50, level: 39 }, { uid: 'b', id: 31, level: 5 }], need: () => 155 });
  b2.ns.CONFIG.TEAM_SIZE = 1; b2.state.team = ['a'];
  const r2 = await computeOf(b2, 'gym:2');
  assert.deepEqual([Array.from(r2.best.uids), r2.best.wins, Array.from(r2.trained.uids), Object.keys(r2.atCap).sort()], [['c'], 60, ['b'], ['a', 'c']]);
  assert.equal(b2.run('btApply("gym:2")'), true);
  const held = lineIn(gymRowOf(b2, 'gym:2'), '练到 Lv.40', '当前');
  assert.deepEqual(share(held), ['60/60', '100%'], 'the best put in, at the cap');
  assert.ok(held.includes('title="50 Lv.39 → 40"'));
});
// A main team of 70 and 71 at a gym only 32 beats, one a team: Apply puts 32 in
const plain0 = (x) => JSON.parse(JSON.stringify(x));
function mainGame(teamSets) {
  const g = gymGame({ mons: [{ uid: 'a', id: 70, level: 38 }, { uid: 'b', id: 32, level: 38 }, { uid: 'c', id: 71, level: 30 }], need: () => 155 });
  g.ns.CONFIG.TEAM_SIZE = 1; g.state.team = ['a', 'c'];
  if (teamSets) g.state.teamSets = teamSets;
  // The game's saved teams, as it draws them: the one in use takes the main team, else the first holding the same one is
  const draw = () => { const S = g.state, T = (S.teamSets ||= { list: [[...S.team], null, null], on: 0 }); if (T.on == null) { const i = T.list.findIndex((x) => x?.join() === S.team.join()); if (i >= 0) T.on = i; } else T.list[T.on] = [...S.team]; };
  const plain = (x) => JSON.parse(JSON.stringify(x)), row = (key = 'gym:2') => gymRowOf(g, key);
  return { g, draw, plain, row, back: (key = 'gym:2') => row(key).includes('data-bt-which="back"') };
}
test('battles: Apply on a gym keeps the main team it replaces, through a second Apply and a reload, and puts it back with the game\'s saved team in use as it was', async () => {
  const sets = { list: [['b'], ['a', 'c'], null], on: 1 }, { g, draw, plain, row, back } = mainGame(plain0(sets));
  await computeOf(g, 'gym:2');
  assert.equal(back(), false);
  assert.equal(g.run('btApply("gym:2")'), true);
  draw();
  assert.deepEqual([plain(g.state.team), plain(g.state.teamSets.list[1]), back()], [['b'], ['b'], true]);
  // A second Apply, of another team: the first one's original stays
  g.run('btRes["gym:2"].best = { ...btRes["gym:2"].best, uids: ["c"] }');
  assert.equal(g.run('btApply("gym:2")'), true);
  draw();
  // The page reloaded: no result, and what was kept read back from storage
  g.run('delete btRes["gym:2"]; mainWas = store.get("mainWas", null)');
  assert.ok(back() && row().includes(g.run('T().btMainWas')));
  assert.equal(back('gym:3'), false, 'on the card it was put in from');
  assert.equal(g.run('btApply("gym:2", "back")'), true);
  draw();
  assert.deepEqual([plain(g.state.team), plain(g.state.teamSets)], [['a', 'c'], sets]);
  assert.equal(back(), false);
  // Worked out and applied again, put back: the card offers Apply as before
  await computeOf(g, 'gym:2');
  g.run('btApply("gym:2"); btApply("gym:2", "back")');
  assert.ok(!back() && row().includes('data-bt-apply="gym:2"') && !row().includes(g.run('T().btMoved')));
});
test('battles: a main team kept before the game has made its saved teams goes back into the first, and is no longer kept once that one holds a team of yours applied over', async () => {
  const { g, draw, plain, back } = mainGame();
  await computeOf(g, 'gym:2');
  g.run('btApply("gym:2")');
  draw();
  assert.deepEqual(plain(g.state.teamSets), { list: [['b'], null, null], on: 0 });
  g.run('btApply("gym:2", "back")');
  draw();
  assert.deepEqual(plain(g.state.teamSets), { list: [['a', 'c'], null, null], on: 0 });
  delete g.state.teamSets;
  g.run('btApply("gym:2")');
  draw();
  g.state.team = ['c'];
  g.run('btApply("gym:2"); btApply("gym:2", "back")');
  assert.deepEqual(plain(g.state.team), ['c']);
  g.state.team = ['b'];
  assert.equal(back(), false);
});
test('battles: with no saved team in use before Apply, putting the main team back leaves the saved one holding the applied team as it is', async () => {
  const sets = { list: [['b'], null, null], on: null }, { g, draw, plain } = mainGame(plain0(sets));
  await computeOf(g, 'gym:2');
  g.run('btApply("gym:2")');
  draw();
  assert.equal(g.state.teamSets.on, 0, 'the game takes the saved team holding the same Pokémon as the one in use');
  g.run('btApply("gym:2", "back")');
  draw();
  assert.deepEqual([plain(g.state.team), plain(g.state.teamSets)], [['a', 'c'], sets]);
});
test('battles: the main team is still offered back with one of the team put in out of the box, on an expedition or traded, and once it is back', async () => {
  const g = gymGame({ mons: [{ uid: 'a', id: 70, level: 38 }, { uid: 'b', id: 32, level: 38 }, { uid: 'd', id: 31, level: 38 }, { uid: 'c', id: 71, level: 30 }], need: () => 155 });
  g.ns.CONFIG.TEAM_SIZE = 2; g.state.team = ['a', 'c'];
  // Each tick notes who is out of the box
  const back = () => { g.run('mainOut()'); return gymRowOf(g, 'gym:2').includes('data-bt-which="back"'); };
  await computeOf(g, 'gym:2');
  assert.equal(g.run('btApply("gym:2")'), true);
  assert.deepEqual(Array.from(g.state.team).sort(), ['b', 'd']);
  // The game takes one that leaves the box out of the team too, and puts it back in a free place
  const [out] = g.state.team, mon = g.state.mons.find((m) => m.uid === out);
  const leave = () => { g.state.mons.splice(g.state.mons.indexOf(mon), 1); g.state.team.splice(g.state.team.indexOf(out), 1); g.state.under = { slots: [{ mons: [mon] }] }; };
  leave();
  assert.equal(back(), true);
  g.state.under = { slots: [] }; g.state.mons.push(mon); g.state.team.unshift(out);
  assert.equal(back(), true);
  // One caught since takes the free place by itself, and the one back finds none; one you had already is in by your hand
  leave(); assert.equal(back(), true);
  g.state.mons.push({ uid: 'new', id: 90, level: 5, caughtAt: Date.now() + 1000 }, { uid: 'old', id: 91, level: 5, caughtAt: Date.now() - 1000 });
  g.state.team.push('new');
  assert.equal(back(), true);
  g.state.under = { slots: [] }; g.state.mons.push(mon);
  assert.equal(back(), true);
  g.state.team[1] = 'old';
  assert.equal(back(), false);
  g.state.team[1] = 'new';
  assert.equal(g.run('btApply("gym:2", "back")'), true);
  assert.deepEqual(Array.from(g.state.team), ['a', 'c']);
  assert.equal(back(), false);
  // A place left free with the one put in there in the box is your doing, and the team as you left it is the next one kept
  assert.equal(g.run('btApply("gym:2")'), true);
  g.state.team.pop();
  const left = Array.from(g.state.team);
  assert.equal(back(), false);
  assert.equal(g.run('btApply("gym:2")'), true);
  assert.equal(g.run('btApply("gym:2", "back")'), true);
  assert.deepEqual(Array.from(g.state.team), left);
});
test('battles: the main team is still offered back once a Pokémon out on an expedition when it was put in comes home into a free place; a team you made of others, one put in left out, is yours and the next one kept', async () => {
  const mons = [{ uid: 'a', id: 70, level: 38 }, { uid: 'b', id: 32, level: 38 }, { uid: 'd', id: 31, level: 38 }, { uid: 'c', id: 71, level: 30 }];
  const make = async () => {
    const away = { uid: 'x', id: 50, level: 5, caughtAt: 1 }, g = gymGame({ mons: plain0(mons), need: () => 155 });
    g.ns.CONFIG.TEAM_SIZE = 3; g.state.team = ['a', 'c']; g.state.under = { slots: [{ mons: [away] }] };
    await computeOf(g, 'gym:2');
    g.run('btRes["gym:2"].best = { ...btRes["gym:2"].best, uids: ["b", "d"] }');
    assert.equal(g.run('btApply("gym:2")'), true);
    return { g, away, back: () => { g.run('mainOut()'); return gymRowOf(g, 'gym:2').includes('data-bt-which="back"'); } };
  };
  const { g, away, back } = await make();
  assert.equal(back(), true);
  g.state.under.slots = []; g.state.mons.push(away); g.state.team.push('x');
  assert.deepEqual([back(), back()], [true, true]);
  assert.equal(g.run('btApply("gym:2", "back")'), true);
  assert.deepEqual(Array.from(g.state.team), ['a', 'c']);
  // One put in swapped for one caught since, by your hand: the one put in is in the box
  const own = await make();
  own.g.state.mons.push({ uid: 'new', id: 90, level: 5, caughtAt: Date.now() + 1000 });
  own.g.state.team = ['b', 'new'];
  assert.equal(own.back(), false);
  assert.equal(own.g.run('btApply("gym:2") && btApply("gym:2", "back")'), true);
  assert.deepEqual(Array.from(own.g.state.team), ['b', 'new']);
  // One put in evolves into the species of another put in: the game keeps one of the two in the team, the other in the
  // box, and the one kept evolves again
  const evo = await make();
  evo.g.state.mons.find((m) => m.uid === 'd').id = 32;
  evo.g.state.team = ['d'];
  assert.equal(evo.back(), true);
  evo.g.state.mons.find((m) => m.uid === 'd').id = 99;
  assert.equal(evo.back(), true);
  assert.equal(evo.g.run('btApply("gym:2") && btApply("gym:2", "back")'), true);
  assert.deepEqual(Array.from(evo.g.state.team), ['a', 'c']);
});
test('battles: each of the game\'s saved teams in use at Apply keeps the main team it had, offered back while it is in use', async () => {
  const { g, draw, plain, back } = mainGame({ list: [['a', 'c'], ['c'], null], on: 0 });
  await computeOf(g, 'gym:2');
  g.run('btApply("gym:2")'); draw();
  // The other saved team looked at and replaced as well
  Object.assign(g.state, { team: ['c'] }); g.state.teamSets.on = 1; draw();
  assert.equal(back(), false);
  g.run('btApply("gym:2")'); draw();
  assert.deepEqual([plain(g.state.teamSets.list), back()], [[['b'], ['b'], null], true]);
  g.state.teamSets.on = 0;
  g.run('btApply("gym:2", "back")'); draw();
  assert.deepEqual([plain(g.state.team), back()], [['a', 'c'], false]);
  g.state.team = ['b']; g.state.teamSets.on = 1; draw();
  assert.equal(back(), true);
  g.run('btApply("gym:2", "back")'); draw();
  assert.deepEqual(plain(g.state.teamSets), { list: [['a', 'c'], ['c'], null], on: 1 });
});
test('battles: a team put in from one gym then one from another: put back, neither card says the team changed', async () => {
  const { g, plain, back, row } = mainGame();
  await computeOf(g, 'gym:1'); await computeOf(g, 'gym:2');
  g.run('btRes["gym:1"].best = { ...btRes["gym:1"].best, uids: ["b"] }; btRes["gym:2"].best = { ...btRes["gym:2"].best, uids: ["c"] }; btApply("gym:1"); btApply("gym:2")');
  assert.deepEqual([plain(g.state.team), back('gym:1'), back('gym:2')], [['c'], false, true]);
  assert.equal(g.run('btApply("gym:2", "back")'), true);
  assert.deepEqual(plain(g.state.team), ['a', 'c']);
  for (const key of ['gym:1', 'gym:2']) assert.ok(!row(key).includes(g.run('T().btMoved')) && row(key).includes(`data-bt-apply="${key}"`), key);
});
// Unova's side and Johto's played apart, each with a main team of its own, one Pokémon a team
function sidesGame() {
  const g = gymGame({ mons: [{ uid: 'A', id: 50, level: 60, reg: 'unova' }, { uid: 'C', id: 30, level: 30, reg: 'unova' }, { uid: 'a', id: 50, level: 70, reg: 'johto' }, { uid: 'c', id: 30, level: 40, reg: 'johto' }], need: () => 155, unlocked: 4, johto: true });
  g.ns.CONFIG.TEAM_SIZE = 1; g.state.team = ['C'];
  g.state.travel = { to: ['johto'] };
  g.state.link = { from: 'unova', to: 'johto', side: 'from', stash: { team: ['a'] } };
  g.ns.Game.can = (m, kind, reg) => (kind !== 'region' || !g.state.link || (reg === 'johto') === (m.reg === 'johto') ? null : 'linked');
  return g;
}
test('battles: with every gym beaten the main team is offered back on the card of the chapter you are in; with no card of its side, by the page on its own, for a day', async () => {
  const page = (g) => btPageOf(g).includes('data-bt-apply="" data-bt-which="back"');
  const { g, plain, back } = mainGame();
  await computeOf(g, 'gym:2');
  g.run('btApply("gym:2")');
  g.adv.badges.push('B', 'C', 'D');
  Object.assign(g.adv, { chapter: 1, unlocked: 3 });
  assert.deepEqual([back('gym:1:again'), back('gym:3:again'), page(g)], [true, false, false]);
  assert.equal(g.run('btApply("gym:1:again", "back")'), true);
  assert.deepEqual([plain(g.state.team), back('gym:1:again'), g.values.has('cc-mainWas')], [['a', 'c'], false, false]);
  // Unova's gyms beaten, in a legend zone of its side entered from Johto's chapters
  const alone = async () => {
    const x = sidesGame();
    await computeOf(x, 'gym:1:again');
    x.run('btApply("gym:1:again")');
    Object.assign(x.adv, { badges: ['A', 'B', 'C', 'D'], chapter: 4 });
    assert.equal(page(x), true);
    return x;
  };
  const now = await alone();
  assert.deepEqual([now.run('btApply("", "back")'), Array.from(now.state.team), page(now), now.values.has('cc-mainWas')], [true, ['C'], false, false]);
  const late = await alone();
  late.run('const real = Date.now; Date.now = () => real() + 25 * 3600e3');
  assert.deepEqual([page(late), late.run('btApply("", "back")'), Array.from(late.state.team)], [false, false, ['A']]);
});
test('battles: the main team is not offered back while you have another one in, and is again once the one put in is back; a Pokémon gone since is left out; with the gym beaten the next gym\'s card offers it', async () => {
  const hand = mainGame();
  await computeOf(hand.g, 'gym:2');
  hand.g.run('btApply("gym:2")');
  assert.equal(hand.back(), true);
  hand.g.state.team = ['c'];
  assert.deepEqual([hand.back(), hand.g.run('btApply("gym:2", "back")')], [false, false]);
  hand.g.state.team = ['b'];
  assert.equal(hand.back(), true, 'another saved team was only looked at');
  // Applied over a team of your own, that one is the team to go back to
  hand.g.state.team = ['c'];
  assert.equal(hand.g.run('btApply("gym:2") && btApply("gym:2", "back")'), true);
  assert.deepEqual([hand.plain(hand.g.state.team), hand.g.values.has('cc-mainWas')], [['c'], false]);
  const gone = mainGame();
  await computeOf(gone.g, 'gym:1');
  gone.g.run('btRes["gym:1"].best = { ...btRes["gym:1"].best, uids: ["b"] }; btApply("gym:1")');
  gone.g.state.mons.splice(0, 1);
  gone.g.adv.badges.push('B');
  Object.assign(gone.g.adv, { chapter: 2, unlocked: 2 });
  assert.deepEqual([gone.back('gym:2'), gone.back('gym:3')], [true, false]);
  assert.equal(gone.g.run('btApply("gym:2", "back")'), true);
  assert.deepEqual(gone.plain(gone.g.state.team), ['c']);
});
test('battles: during an expedition the main team put back is the one of the gym\'s side', async () => {
  const g = gymGame({ mons: [{ uid: 'a', id: 50, level: 60, reg: 'johto' }, { uid: 'c', id: 30, level: 30, reg: 'johto' }, { uid: 'b', id: 90, level: 30, reg: 'unova' }], need: () => 150, chapter: 4, unlocked: 4, johto: true });
  g.state.team = ['b'];
  g.state.link = { from: 'unova', to: 'johto', side: 'from', stash: { team: ['c'] } };
  g.ns.Game.can = (m, kind, reg) => (kind !== 'region' || (reg === 'johto') === ((m.reg || 'kanto') === 'johto') ? null : 'linked');
  await computeOf(g, 'gym:4');
  g.run('btApply("gym:4")');
  // Crossed over since: the game swaps the two sides' teams
  const L = g.state.link;
  [g.state.team, L.stash.team, L.side] = [L.stash.team, g.state.team, 'to'];
  assert.equal(g.run('btApply("gym:4", "back")'), true);
  assert.deepEqual([Array.from(g.state.team), Array.from(L.stash.team)], [['c'], ['b']]);
});
test('battles: a main team put in while a new region is played apart is still offered back once the regions are joined, the saved teams the game then numbers anew left as they are', async () => {
  const g = gymGame({ mons: [{ uid: 'a', id: 50, level: 60, reg: 'johto' }, { uid: 'c', id: 30, level: 30, reg: 'johto' }, { uid: 'b', id: 90, level: 30, reg: 'unova' }], need: () => 150, chapter: 4, unlocked: 4, johto: true });
  g.state.team = ['c']; g.state.teamSets = { list: [['c'], ['a', 'c']], on: 0 };
  g.state.travel = { to: ['johto'] };
  g.state.link = { from: 'unova', to: 'johto', side: 'to', stash: { team: ['b'], teamSets: { list: [['b']], on: 0 } } };
  g.ns.Game.can = (m, kind, reg) => (kind !== 'region' || !g.state.link || (reg === 'johto') === ((m.reg || 'kanto') === 'johto') ? null : 'linked');
  await computeOf(g, 'gym:4');
  g.run('btApply("gym:4")');
  // Joined, the main team is that of the side you are on, and the saved teams of both are one list, none in use until
  // the game draws them
  delete g.state.link;
  g.state.teamSets = { list: [['b'], ['a', 'c'], ['a']], on: 2 };
  assert.ok(gymRowOf(g, 'gym:4').includes('data-bt-which="back"'));
  assert.equal(g.run('btApply("gym:4", "back")'), true);
  assert.deepEqual([Array.from(g.state.team), JSON.parse(JSON.stringify(g.state.teamSets))], [['c'], { list: [['b'], ['a', 'c'], ['a']], on: null }]);
});
test('battles: of two Pokémon alike, one from each side, the game keeps one as the regions are joined; it stands for the other in the main team put in and in the one put back', async () => {
  const g = gymGame({ mons: [{ uid: 'a', id: 50, level: 60, reg: 'johto' }, { uid: 'c', id: 30, level: 30, reg: 'johto' }, { uid: 'A', id: 50, level: 70, reg: 'unova' }, { uid: 'C', id: 30, level: 40, reg: 'unova' }, { uid: 'S', id: 30, level: 40, reg: 'unova', shiny: true }], need: () => 150, chapter: 4, unlocked: 4, johto: true });
  g.state.team = ['c'];
  g.state.travel = { to: ['johto'] };
  g.state.link = { from: 'unova', to: 'johto', side: 'to', stash: { team: ['A'] } };
  g.ns.Game.can = (m, kind, reg) => (kind !== 'region' || !g.state.link || (reg === 'johto') === ((m.reg || 'kanto') === 'johto') ? null : 'linked');
  await computeOf(g, 'gym:4');
  g.run('btApply("gym:4")');
  assert.deepEqual(Array.from(g.state.team), ['c', 'a']);
  delete g.state.link;
  g.state.mons = g.state.mons.filter((m) => 'SAC'.includes(m.uid)).reverse();
  g.state.team = ['C', 'A'];
  assert.ok(gymRowOf(g, 'gym:4').includes('data-bt-which="back"'));
  assert.equal(g.run('btApply("gym:4", "back")'), true);
  assert.deepEqual(Array.from(g.state.team), ['C']);
});
test('battles: a main team kept for one side is not offered on the other\'s gyms, though that one has one alike in, nor once the regions are joined; and one alike of the other side does not stand for one that is gone', async () => {
  const g = sidesGame(), back = (key) => gymRowOf(g, key).includes('data-bt-which="back"');
  await computeOf(g, 'gym:1:again');
  g.run('btApply("gym:1:again")');
  assert.deepEqual([Array.from(g.state.team), back('gym:1:again'), back('gym:4')], [['A'], true, false]);
  g.state.mons = g.state.mons.filter((m) => m.uid !== 'C');
  assert.equal(back('gym:1:again'), false);
  // Offered on its own, its side's gyms beaten, in a legend zone of its side entered from the other's chapters
  const { badges, chapter } = g.adv, alone = () => Array.from(g.run('mainLone()?.team || []'));
  Object.assign(g.adv, { badges: ['A', 'B', 'C', 'D'], chapter: 4 });
  assert.deepEqual(alone(), []);
  g.state.mons.push({ uid: 'C', id: 30, level: 30, reg: 'unova' });
  assert.deepEqual(alone(), ['C']);
  Object.assign(g.adv, { badges, chapter });
  assert.equal(back('gym:1:again'), true);
  // Joined: the other side's team is the main one, with the one the game kept of the two alike in it
  delete g.state.link;
  g.state.mons = g.state.mons.filter((m) => m.uid !== 'a');
  assert.deepEqual([Array.from(g.state.team), back('gym:1:again'), back('gym:4')], [['A'], false, false]);
});
test('gym planner: every part of the plan is played at the moment it starts, as its chances are compared', async () => {
  const g = gymGame({ mons: [{ uid: 'a', id: 10, level: 12 }, { uid: 'b', id: 30, level: 12 }], need: () => 150 });
  const step = g.ns.Adventure.step, clocks = new Set();
  g.ns.Adventure.step = () => { clocks.add(g.clock()); return step(); };
  await computeOf(g, 'gym:2');
  assert.deepEqual([clocks.size, clocks.has(null), g.clock()], [1, false, null]);
});
test('gym planner: the team in place trained stands for the trained team when it wins more of the runs shown, though the search took another', async () => {
  // One a team: 60 at level 38, the team in place (160 at the cap of 40), and 31 at level 5 (158 at the cap, its stats
  // there the higher). Both win every run the search weighs (150 asked), so it takes 31, the stronger by its stats; of
  // the runs shown, the odd ask 159, which only 60 reaches
  const make = (need) => {
    const g = gymGame({ mons: [{ uid: 'a', id: 60, level: 38 }, { uid: 'b', id: 31, level: 5 }], need, pow: { ...POW, 31: 3.95 } });
    g.ns.CONFIG.TEAM_SIZE = 1; g.state.team = ['a'];
    const statsOf = g.ns.Game.statsOf;
    g.ns.Game.statsOf = (m) => (m?.id === 31 ? { ...statsOf(m), hp: 1000 } : statsOf(m));
    return g;
  };
  assert.deepEqual(Array.from((await computeOf(make(() => 150), 'gym:2')).trained.uids), ['b'], 'the search takes 31 when the runs shown agree');
  const g = make((seed) => (seed >= 1000 && seed % 2 ? 159 : 150));
  const r = await computeOf(g, 'gym:2');
  assert.deepEqual([Array.from(r.trained.uids), r.trained.wins, r.trained.n], [['a'], 60, 60]);
  const row = gymRowOf(g, 'gym:2'), trained = row.slice(row.indexOf('cc-bthd">练到 Lv.40<'));
  assert.deepEqual(Array.from(trained.matchAll(/class="cc-btl">([^<]*)</g), (m) => m[1]), ['当前'], 'one row: the team in place');
  assert.ok(/cc-btof"[^>]*>60\/60</.test(trained) && /cc-btpct[^>]*>100%</.test(trained) && trained.includes('已是最佳') && !trained.includes('</button>'));
});
test('gym planner: a catch on the way that wins more runs is recommended with where and how often it is met, and a gift\'s options are compared', async () => {
  // Odd runs ask 150, even ones 250: the trained pair (160) wins only the odd. Species 50 (4 × 40) from Route 1 wins
  // them all; of the rest only gift option 60 does as well, 61 adds nothing. The catch's chance and gain are those of
  // 120 fresh runs, half of them odd
  const g = gymGame({ mons: [{ uid: 'a', id: 10, level: 12 }, { uid: 'b', id: 30, level: 12 }], need: (seed) => (seed % 2 ? 150 : 250) });
  const before = JSON.stringify(g.state);
  const r = await computeOf(g, 'gym:2');
  assert.ok(r.trained.wins > 0 && r.trained.wins < r.trained.n, 'the trained pair wins some runs');
  assert.equal(r.full, false);
  assert.deepEqual(Array.from(r.catches, (c) => [c.id, c.how.k, c.how.ch, c.wins, c.n, c.gain]), [[50, 'spot', 1, 120, 120, 60]]);
  assert.match(r.catches[0].mon.uid, /^cc-plan-/);
  assert.equal(r.gifts.length, 1);
  assert.deepEqual(Array.from(r.gifts[0].options, (o) => [o.id, o.wins]), [[60, 60], [61, r.trained.wins]]);
  assert.equal(r.gifts[0].best, 60);
  assert.equal(JSON.stringify(g.state), before);
  assert.ok(!g.calls.some(([c]) => c === 'save'));
  const row = gymRowOf(g, 'gym:2'), how = g.run('spotText(btRes["gym:2"].catches[0].how.s)');
  assert.match(how, /约 \d+ 场一遇/, 'the Pokédex says how often');
  assert.ok(row.includes(g.run('T().btCatchHead')) && row.includes('data-sp="50"') && row.includes(g.run('esc')(how)), 'the catch, as met, with where and how often');
  assert.ok(row.includes('+50%') && row.includes('120/120'), 'the runs it adds, and of how many');
  assert.match(row, /礼物选择 · [^<]*Lab/);
  assert.match(row, /data-sp="60"[^]*?cc-pill cc-good">最佳/);
});
test('gym planner: a catch winning a few of the shown runs more by luck is not recommended, and the card says none makes a clear difference; gift options as good as each other are marked about the same', async () => {
  // Shown, the even runs ask 250, which the trained pair (160) loses and 50, 60 or 61 (4 × 40 more) wins; on the fresh
  // runs all but two of the 120 ask what the pair has
  const g = gymGame({ mons: [{ uid: 'a', id: 10, level: 12 }, { uid: 'b', id: 30, level: 12 }], need: (seed) => ((seed < 3000 ? seed % 2 : seed > 3001) ? 150 : 250), pow: { ...POW, 61: 4 } });
  const r = await computeOf(g, 'gym:2'), row = gymRowOf(g, 'gym:2');
  assert.deepEqual([r.full, r.catches.length], [false, 0]);
  assert.ok(row.includes(g.run('T().btCatchNone')) && !row.includes(g.run('T().btCatchHead')));
  assert.deepEqual([r.gifts[0].best, Array.from(r.gifts[0].near).sort()], [null, [60, 61]]);
  assert.equal(row.split(`<span class="cc-pill">${g.run('T().btNear')}</span>`).length - 1, 2);
});
test('gym planner: during an expedition a catch on the way is from the region it is met in, and one of a species held only on the other side is still offered', async () => {
  // Linked to Johto, only Johto's Pokémon fight there (the game's rule; one with no region is Kanto's). The Johto 50
  // (4 × 60 at the cap) loses the 500 every run asks at Eve's gym, and the 90 held is Unova's; 90 from Route 4, a
  // Johto catch (10 × 60), wins them all
  const g = gymGame({ mons: [{ uid: 'a', id: 50, level: 30, reg: 'johto' }, { uid: 'b', id: 90, level: 30, reg: 'unova' }], need: () => 500, chapter: 4, unlocked: 4, johto: true, pow: { ...POW, 90: 10 } });
  g.state.link = { to: 'johto', side: 'to' };
  g.ns.Game.can = (m, kind, reg) => (kind !== 'region' || (reg === 'johto') === ((m.reg || 'kanto') === 'johto') ? null : 'linked');
  const r = await computeOf(g, 'gym:4');
  assert.deepEqual(Array.from(r.catches, (c) => [c.id, c.how.ch, c.wins, c.n]), [[90, 4, 120, 120]]);
});
test('gym planner: during an expedition a gym on the other side is weighed against, and Apply sets, the main team kept there, the one in use here left alone', async () => {
  // You are on Unova's side, its 90 in use. Eve's gym, in Johto, asks 150: more than the 30 kept there has (3 × 30),
  // less than Johto's 50 (4 × 60)
  const g = gymGame({ mons: [{ uid: 'a', id: 50, level: 60, reg: 'johto' }, { uid: 'c', id: 30, level: 30, reg: 'johto' }, { uid: 'b', id: 90, level: 30, reg: 'unova' }], need: () => 150, chapter: 4, unlocked: 4, johto: true });
  g.state.team = ['b'];
  g.state.link = { from: 'unova', to: 'johto', side: 'from', stash: { team: ['c'] } };
  g.ns.Game.can = (m, kind, reg) => (kind !== 'region' || (reg === 'johto') === ((m.reg || 'kanto') === 'johto') ? null : 'linked');
  const r = await computeOf(g, 'gym:4');
  assert.deepEqual([Array.from(r.now.uids), r.now.wins, r.best.wins], [['c'], 0, 60]);
  assert.ok(r.best.uids.includes('a') && !r.best.uids.includes('b'));
  assert.equal(g.run('btApply("gym:4")'), true);
  assert.deepEqual([Array.from(g.state.link.stash.team), Array.from(g.state.team)], [Array.from(r.best.uids), ['b']]);
});
test('gym planner: a catch you can get now comes before one further on, even adding fewer runs, a spot with its catch rate', async () => {
  // Runs ask 150, 250 and 300 in turn: the trained pair (160) wins a third. 50 from Route 1 (a chapter reached) at
  // 2.5 × 40 makes 260, two thirds; 80 from Route 2 (not reached yet) at 6 × 40 wins them all, yet comes second
  const g = gymGame({ mons: [{ uid: 'a', id: 10, level: 12 }, { uid: 'b', id: 30, level: 12 }], need: (seed) => [150, 250, 300][seed % 3], pow: { ...POW, 50: 2.5, 80: 6 } });
  Object.assign(g.ns.CONFIG, { CAPTURE_BONUS: 1, CAPTURE_MAX: 1 });
  g.ns.Game.DEX = { ...g.ns.Game.DEX, 50: { captureRate: 51 } };
  const r = await computeOf(g, 'gym:2');
  assert.equal(r.trained.wins, 20);
  assert.deepEqual(Array.from(r.catches, (c) => [c.id, c.how.ch, c.now, c.wins]), [[50, 1, true, 80], [80, 2, false, 120]]);
  assert.equal(r.catches[0].chance, 0.2);
  assert.match(gymRowOf(g, 'gym:2'), /data-sp="50"[^]*?约 \d+ 场一遇 · 捕获率 20%/);
});
test('gym planner: a run plays the gym\'s chapter from its start, so a trainer on the way the team loses to fails it; no Ball holds in a wild or fixed encounter and no roaming legend is met', async () => {
  // Each run asks 150 at Dee's gym and Route 3's trainer asks 200: 31 at level 35 (175) beats Dee but not the
  // trainer, so it wins no run; 32 at level 42 (210) wins them all
  const g = gymGame({ mons: [{ uid: 'a', id: 31, level: 35 }, { uid: 'b', id: 32, level: 42 }], need: () => 150 });
  Object.assign(g.ns.STORY.CHAPTERS[3].steps[0], { trainers: 1, ask: 200, roam: 243 });
  g.ns.CONFIG.TEAM_SIZE = 1; g.state.team = ['a'];
  const r = await computeOf(g, 'gym:3');
  assert.deepEqual([r.now.wins, Array.from(r.best.uids), r.best.wins], [0, ['b'], 60]);
  assert.ok(g.rates.length && g.rates.every((x) => x === 0), 'every wild battle ends with its capture rate at 0');
  assert.deepEqual(g.roamers, [], 'the roaming legend is never met');
});
test('gym planner: a chapter with no gym is a fight of its own, from its start to its boss, at the cap the game holds there; a gym\'s run is its own chapter\'s, and a League member\'s from the League\'s first, where a defeat sends the team back', async () => {
  // After Cid's chapter (2), one with no gym (3): its boss a fixed encounter asking 300 that cannot be caught, leaving
  // calm once beaten, then a gift; Dee's gym (4) asks 150. 32 at level 50 (250) beats Dee, not the boss; 60 at level 80
  // (320) the boss too
  const mons = [{ uid: 'a', id: 32, level: 50 }, { uid: 'b', id: 60, level: 80 }];
  const g = gymGame({ mons, need: () => 150, chapter: 2, unlocked: 2 });
  g.ns.STORY.CHAPTERS.splice(3, 0, { name: 'Lair', steps: [{ kind: 'route', name: 'Route 2b', bg: 'prairie', wild: 2, trainers: 0, species: [71] },
    { kind: 'static', name: 'Lair', bg: 'cave', id: 150, ask: 300, nocatch: true, chapterBoss: true }, { kind: 'gift', name: 'Lair', bg: 'cave', gift: { key: 'lair', choices: [151] } }] });
  const list = (x) => Array.from(x.run('btFights().filter((f) => f.kind === "gym").map((f) => [f.key, f.from, f.cap])'), (w) => Array.from(w));
  // The boss at the cap of Dee's gym, the next the region caps at
  assert.deepEqual(list(g), [['gym:2', 2, 40], ['gym:3', 3, 60], ['gym:4', 4, 60]]);
  g.ns.CONFIG.TEAM_SIZE = 1; g.state.team = ['a'];
  const boss = await computeOf(g, 'gym:3');
  assert.deepEqual([boss.now.wins, Array.from(boss.best.uids), boss.best.wins], [0, ['b'], 60]);
  assert.equal((await computeOf(g, 'gym:4')).now.wins, 60, 'Dee\'s run starts in Dee\'s chapter');
  const row = gymRowOf(g, 'gym:3');
  assert.ok(row.includes('<b>Lair</b></span>') && row.includes('<i data-sp="150"></i><i class="cc-lvb">45</i>'), 'named after its chapter, the boss at its level, played from its own chapter');
  // In a region capping every chapter, the chapter's own cap
  g.ns.STORY.REGIONS[0].everyCap = true;
  assert.deepEqual(list(g)[1], ['gym:3', 3, 50]);
  // A trainer for the boss, with the team the game gives it; the row named after the chapter, not the trainer
  const tb = gymGame({ mons, need: () => 150, chapter: 2, unlocked: 2 });
  tb.ns.STORY.CHAPTERS.splice(3, 0, { name: 'Team Lab', steps: [{ kind: 'trainer', name: 'Lab', bg: 'town', trainer: 'Lysandre', chapterBoss: true, team: [[150, 61], [151, 62]], ask: 300 }] });
  const lab = gymRowOf(tb, 'gym:3');
  assert.match(lab, /<b>Team Lab<\/b>[^]*<i data-sp="150"><\/i><i class="cc-lvb">61<\/i>[^]*<i data-sp="151"><\/i><i class="cc-lvb">62<\/i>/);
  assert.ok(!lab.includes('Lysandre'));
  // Cid's and Dee's chapters a League's: at Dee's, both are listed, each run starting at Cid's
  const lg = gymGame({ mons, need: () => 150, chapter: 3, unlocked: 3 });
  const ST = lg.ns.STORY;
  for (const ch of [2, 3]) ST.CHAPTERS[ch].league = true;
  ST.leagueOf = (ch) => (ST.CHAPTERS[ch]?.league ? [2, 3] : null);
  assert.deepEqual(list(lg), [['gym:2', 2, 40], ['gym:3', 2, 50]]);
  assert.match(gymRowOf(lg, 'gym:3').replace(/<\/?span[^>]*>/g, ''), /<b>Badge D<\/b><small [^>]*>从Badge C打起 · 本章<\/small>/, 'the chapter, where its run starts, and that you are at it');
});
test('gym planner: reached and not beaten, a League lists its fights all and nothing past it, wherever a defeat sent the team; beaten, the next fights again', () => {
  const g = gymGame({ mons: [{ uid: 'a', id: 10, level: 12 }], chapter: 2, unlocked: 2, johto: true });
  const ST = g.ns.STORY;
  for (const ch of [1, 2, 3]) ST.CHAPTERS[ch].league = true;
  ST.leagueOf = (ch) => (ST.CHAPTERS[ch]?.league ? [1, 2, 3] : null);
  const list = () => Array.from(g.run('btFights().filter((f) => f.kind === "gym").map((f) => [f.key, f.from, f.here])'), (x) => Array.from(x));
  const league = [['gym:1', 1, false], ['gym:2', 1, false], ['gym:3', 1, false]];
  const at = (ch) => league.map(([k, from, h], i) => [k, from, h || i + 1 === ch]);
  // At its second fight, and at its first after a defeat at its third
  assert.deepEqual(list(), at(2));
  Object.assign(g.adv, { chapter: 1, unlocked: 3 });
  assert.deepEqual(list(), at(1));
  // Replaying a chapter before it: that chapter first
  g.adv.chapter = 0;
  assert.deepEqual(list(), [['gym:0:again', 0, true], ...league]);
  // The League beaten, though the game keeps the furthest chapter at its last (as at the end of the story), and past it
  Object.assign(g.adv, { chapter: 3, unlocked: 3 });
  g.ns.Game.regionDone = (reg) => reg === 'unova';
  assert.deepEqual(list(), [['gym:3', 1, true], ['gym:4', 4, false]]);
  Object.assign(g.adv, { chapter: 4, unlocked: 4 });
  assert.deepEqual(list(), [['gym:4', 4, true]]);
});
// The chapters ahead on the Chapter tab, as drawn (sprites stubbed to their species)
const previewSource = source.slice(source.indexOf('  function previewHTML('), source.indexOf('  // The hunt tab:'));
test('chapter preview: the next chapters list the species met there first, gifts and their choices, fixed encounters, trades, items, eggs and the gym\'s level cap', () => {
  const g = gymGame({ mons: [{ uid: 'a', id: 10, level: 12 }], johto: true });
  assert.deepEqual(Array.from(g.run('previewChapters()')), [2, 3, 4]);
  const p = g.run('chapterPreview(2)');
  // 50 was met in chapter 1 already: only 80 is new here
  assert.deepEqual(Array.from(p.fresh, (x) => x.id), [80]);
  assert.ok(p.fresh[0].spot.ch === 2 && g.run('shownRate')(p.fresh[0].spot) > 0, 'with its spot and odds');
  assert.deepEqual(JSON.parse(JSON.stringify([p.gym.leader, p.gym.cap, p.gym.team, p.gifts.map((x) => [x.choices, x.items, x.taken]), p.statics.map((x) => x.id), p.trades, p.items, p.eggs])),
    ['Cid', 40, [[80, 30], [81, 35]], [[[60, 61], [], false]], [81], [{ item: 'dome-fossil', id: 140 }, { give: 70, id: 82 }], ['old-amber'], [{ ids: [172, 173] }]]);
  g.adv.gifts.pick = 60;
  assert.equal(g.run('chapterPreview(2)').gifts[0].taken, true);
  g.run(`${escSource}\nconst spr = (id) => \`<i data-sp="\${id}"></i>\`, itemSrc = (k) => k;\n${previewSource}`);
  const html = g.run('previewHTML()');
  assert.ok(html.includes('后续章节') && html.includes('等级上限 Lv.40') && html.includes('等级上限 Lv.50'), 'the section and each gym\'s cap');
  assert.ok(html.includes('2 选 1') && html.includes('已领') && html.includes('随机一只'), 'gift choice and eggs');
  assert.match(html, /新宝可梦<\/span><span class="cc-pvs"><span class="cc-pvm"><span class="cc-pic" title="80 · [^"]+"><i data-sp="80"><\/i><\/span><small>约 \d+ 场<\/small>/);
  assert.match(html, /<img src="dome-fossil"[^>]*><small>→<\/small><span class="cc-pic" title="140"><i data-sp="140">/);
  assert.match(html, /<i data-sp="70"><\/i><\/span><small>→<\/small><span class="cc-pic" title="82">/);
});

// The Mega Raids on the fake game: a chapter's (Slowbro's, in the rain of Route 12-13, its boss met on that step as a
// wild battle) and the week's Legendary Mega Raid (an Elite area of Kalos). Their modules as the game has them: their
// getters set the save's Mega records up the first time (S.mega, S.megaRaid), a chapter raid won counts in them, and a
// loss sends the team back to the raid's step to try again. What must never be called (the leaderboard's and the
// cloud's) is counted, and the first step played is kept. With trainer, the game's trainer challenge as well: Korrina's
// shiny Mega Lucario at the Tower of Mastery, in any weather (a raid with a trainer and no `when`).
function megaGame({ mons, need, shinyBoss = false, zoneTeams = {}, trainer = false, globals = {} }) {
  const live = { raid: true, week: true, held: true, cap: true, next: null, opens: null, fought: null, won: [], banned: [], seen: [] };
  const chapterZone = { id: 9070801, mch: 'slowbronite', zone: 'Route 12-13', boss: 70801, region: 'kanto', weather: 'rain', level: 100 };
  const towerZone = { id: 9074481, mch: 'lucarionite', zone: 'Tour Maîtrise', boss: 74481, region: 'kalos', level: 100 };
  const weekZone = { id: 71501, mega: true, base: 150, region: 'kalos', zone: 'Raid Méga légendaire', bg: 'sky', level: 100, dex: [1, 721] };
  const lucario = { key: 'lucarionite', mega: 74481, reg: 'kalos', chapter: 'Badge Végétal', at: ['Tour Maîtrise'], trainer: 'Cornélia', shiny: true, gem: 1 };
  let G = null;
  const records = () => ((G.S.mega ||= { g: {}, s: {} }).r ||= {});
  const onDay = () => live.week || (live.opens != null && G.now() >= live.opens);
  const g = battleGame({ need, mons, globals, mods: () => ({
    MegaChapters: {
      RAIDS: [{ key: 'slowbronite', mega: 70801, reg: 'kanto', at: ['Route 12-13'], when: 'rain' }, ...(trainer ? [lucario] : [])],
      active: (key) => (key === 'slowbronite' || (trainer && key === 'lucarionite')) && live.raid,
      zoneId: (key) => (key === 'lucarionite' ? towerZone.id : chapterZone.id), chapterOf: (key) => (key === 'lucarionite' ? 2 : 1),
      node: () => ({ kind: 'route', name: 'Route 12-13', bg: 'route', ch: 1, areas: ['grass'] }),
      foe: (key) => (key === 'lucarionite' ? { id: 74481, level: 100, shiny: true } : { id: 70801, level: 100, shiny: shinyBoss && !records()[key] }),
      won: (key) => { records()[key] = (records()[key] || 0) + 1; live.won.push(G.S); return null; },
    },
    MegaRaid: {
      PLACE: 'Raid Méga légendaire', weekKey: () => '2026-12-01', loadWeek: () => { live.banned.push('loadWeek'); },
      open: (id) => { G.S.megaRaid ||= {}; return id === weekZone.id && live.week; },
      // A day without the raid, by the clock a run is played at (Game.now, since v0.6.311); this week's boss, while the
      // game holds the week
      closed: () => !onDay(), isBoss: (id) => id === weekZone.id && live.week && live.held,
      // The next raid as the game names it on the days between, and when it opens; Kalos's League won, the boss's base
      // Pokémon owned
      next: () => live.next, weekEnds: () => live.opens, unlocked: () => true, ready: (id) => id === weekZone.id, capDone: () => live.cap,
      // As the game has it: the capture step until the Mega is caught, then the next Elite tier, then the ✦ step
      nextStep: (id) => {
        const LZ = g.ns.LegendZones, best = LZ.eliteBest(id);
        return id !== weekZone.id ? 0 : !live.cap ? 7 : best < 5 ? best + 1 : LZ.chromaStage?.(id) === 2 ? 6 : 0;
      },
    },
  }) });
  G = g.ns.Game;
  const ban = (name) => () => { live.banned.push(name); };
  const shut = g.ns.LegendZones.shut;
  Object.assign(g.ns.LegendZones, {
    ZONES: [], MEGA_ZONES: [weekZone], get: (id) => [chapterZone, towerZone, weekZone].find((z) => z.id === id), foe: (z) => z.boss ?? z.id,
    // A Mega zone's Elite rewards as CONFIG.MEGA_RAID.REWARDS has them
    eliteReward: (tier, id) => (id === weekZone.id ? { 1: 'gem', 2: 'gem', 3: 'frame', 4: 'gem', 5: 'gem' }[tier] : undefined),
    // The week's zone as the game shuts it since v0.6.247 (MegaRaid.gone): on a day without the raid; on its day, a week
    // the game does not hold is asked of the server (loadWeek) and the zone left open meanwhile
    shut: (id) => (id === weekZone.id ? !onDay() || (!live.held && (live.banned.push('loadWeek'), false)) : shut(id)),
    record: ban('record'), flush: ban('flush'), loadBoard: ban('loadBoard'), board: ban('board'),
  });
  const step = g.ns.Adventure.step, MC = g.ns.MegaChapters;
  g.ns.Adventure.step = () => {
    const adv = G.S.adv, node = adv.nodes[adv.node];
    if (!live.seen.length) live.seen.push(JSON.parse(JSON.stringify({ zone: adv.zone, node, elite: G.S.elite || null })));
    // As the game meets a zone's foe: the zone checked first, the team sent out of one shut
    if (!adv.battle && adv.zone && g.ns.LegendZones.shut(adv.zone.id)) { Object.assign(adv, { zone: null, nodes: [], node: 0 }); return [{ type: 'zoneShut' }]; }
    // The zone the battle is fought in, and the game's clock then
    if (adv.battle && !live.fought) live.fought = { zone: JSON.parse(JSON.stringify(adv.zone)), at: G.now() };
    if (!node?.megaRaid) return step();
    if (!MC.active(node.megaRaid)) { Object.assign(adv, { zone: null, nodes: [], node: 0, battle: null }); return [{ type: 'megaRaidGone' }]; }
    if (!adv.battle) return step();
    const ev = step();
    if (ev.some((e) => e.type === 'victory')) { MC.won(node.megaRaid); return [...ev, { type: 'megaRaidWon' }]; }
    Object.assign(adv, { nodes: [{ ...node }], node: 0, battle: null });
    return [{ type: 'allyKo' }, { type: 'defeat' }];
  };
  g.state.eventTeams = { ...zoneTeams };
  return { g, live };
}
test('battles: a chapter Mega Raid open now is listed with its boss as the game draws it, asked on a copy of the save; worked out on its chapter step, one Mega to a team, the raid won only on copies; Apply puts the team in the raid\'s own and waits while it is gone', async () => {
  // Every run asks 140 power: one Mega with five others gets there, and the two Megas together would get there easier
  const mons = [{ uid: 'megaA', id: 70031, power: 100 }, { uid: 'megaB', id: 70061, power: 95 }, ...fillers()];
  const { g, live } = megaGame({ need: () => 140, mons });
  const f = g.run('btFights().find((x) => x.kind === "mch")');
  assert.deepEqual([f.key, f.id, f.reg, f.foe, f.level, f.shiny, f.ch, f.mch, f.team], ['mch:slowbronite:', 9070801, 'kanto', 70801, 100, false, 1, 'slowbronite', 'zone:9070801']);
  assert.deepEqual([g.state.mega, g.state.megaRaid], [undefined, undefined]);
  const res = await battleOf(g, 'mch');
  assert.deepEqual(Array.from(res.best.uids), ['megaA', 'f1', 'f2', 'f3', 'f4', 'f5']);
  assert.equal(res.best.wins, 60);
  // As the game enters it: the raid's zone and boss, the chapter's step met as a wild battle
  const { zone, node } = live.seen[0];
  assert.deepEqual([zone.id, zone.foe, zone.level, zone.mch, node.type, node.megaRaid, node.name, node.ch], [9070801, 70801, 100, 'slowbronite', 'wild', 'slowbronite', 'Route 12-13', 1]);
  // Each run won counts on its copy of the save, never on the save; nothing is saved, recorded or sent
  assert.ok(live.won.length >= 60 && live.won.every((S) => S !== g.state));
  assert.equal(g.state.mega, undefined);
  assert.deepEqual(live.banned, []);
  assert.ok(!g.calls.some((c) => c[0] === 'save'));
  // Once its weather is over the raid is gone: not listed, nothing put in
  live.raid = false;
  assert.equal(g.run('btFights().some((x) => x.kind === "mch")'), false);
  assert.equal(g.run('btApply("mch:slowbronite:")'), false);
  assert.equal(g.state.eventTeams['zone:9070801'], undefined);
  live.raid = true;
  assert.equal(g.run('btApply("mch:slowbronite:")'), true);
  assert.deepEqual(Array.from(g.state.eventTeams['zone:9070801']), ['megaA', 'f1', 'f2', 'f3', 'f4', 'f5']);
  assert.ok(g.calls.some((c) => c[0] === 'save'));
  // A shiny boss is a fight of its own
  const shiny = megaGame({ need: () => 140, mons, shinyBoss: true }).g;
  const s = shiny.run('btFights().find((x) => x.kind === "mch")');
  assert.deepEqual([s.key, s.shiny], ['mch:slowbronite:s', true]);
  assert.equal(shiny.state.mega, undefined);
});
test('battles: a trainer\'s Mega challenge is listed with the trainer from the game\'s raid table and its chapter; a chapter Mega Raid keeps its own line', () => {
  const { g } = megaGame({ need: () => 140, mons: fillers(), trainer: true });
  g.ns.STORY.CHAPTERS[1].name = 'Route 12';
  g.ns.STORY.CHAPTERS[2].name = 'Badge Végétal';
  const f = g.run('btFights().find((x) => x.mch === "lucarionite")');
  assert.deepEqual([f.key, f.id, f.reg, f.foe, f.shiny, f.ch, f.trainer, f.team], ['mch:lucarionite:s', 9074481, 'kalos', 74481, true, 2, 'Cornélia', 'zone:9074481']);
  assert.equal(g.state.mega, undefined);
  const row = rowOf(g, '(x) => x.mch === "lucarionite"');
  assert.match(words(row), /Badge Végétal .*· Cornélia/);
  const plain = rowOf(g, '(x) => x.mch === "slowbronite"');
  assert.equal(g.run('btFights().find((x) => x.mch === "slowbronite").trainer'), null);
  assert.ok(plain.includes('Route 12') && !plain.includes('Cornélia'), plain);
});
test('battles: a chapter Mega Raid stays until each stone it gives is found or its search finishes', () => {
  const { g } = megaGame({ need: () => 140, mons: fillers(), trainer: true });
  g.run('btView = "mega"');
  g.state.mega = { g: { slowbronite: [1, 0] }, s: {} };
  const both = btPageOf(g);
  assert.match(both, /data-bt-view="mega"/);
  assert.match(both, /data-bt-calc="mch:slowbronite:"/);
  assert.match(both, /data-bt-calc="mch:lucarionite:s"/);
  g.state.mega.s.slowbronite = [0, 1];
  const trainer = btPageOf(g);
  assert.doesNotMatch(trainer, /data-bt-calc="mch:slowbronite:"/);
  assert.match(trainer, /data-bt-calc="mch:lucarionite:s"/);
  assert.ok(g.run('btFights().some((f) => f.mch === "slowbronite")'));
  g.state.mega.s.lucarionite = [0, 1];
  assert.doesNotMatch(btPageOf(g), /data-bt-view="mega"|data-bt-calc="mch:/);
  g.run('btJob = { key: "mch:slowbronite:", runs: 1, total: 10 }');
  const working = btPageOf(g);
  assert.match(working, /data-bt-view="mega"/);
  assert.match(working, /<b>70801<\/b>.*data-bt-stop/);
  assert.doesNotMatch(working, /data-bt-calc="mch:lucarionite:s"/);
});
test('battles: bans set for a Mega Raid left out are offered back once, even on a shared team', () => {
  const { g } = megaGame({ need: () => 140, mons: fillers(), trainer: true, zoneTeams: { 'zone:9070801': ['f1'] } });
  g.state.mega = { g: { slowbronite: [1, 0] }, s: { slowbronite: [0, 1] } };
  g.state.mons[0].ban = ['x'];
  g.run('btView = "mega"; banSet.f1 = { was: [], set: ["x"], k: "s", keep: ["y"] }');
  const undo = /data-bt-unban="f1"/g;
  assert.equal(btPageOf(g).match(undo)?.length, 1);
  g.state.eventTeams['zone:9074481'] = ['f1'];
  assert.match(rowOf(g, '(f) => f.mch === "lucarionite"'), undo);
  assert.equal(btPageOf(g).match(undo)?.length, 1);
  g.state.mega.s.lucarionite = [0, 1];
  assert.doesNotMatch(btPageOf(g), /data-bt-view="mega"/);
  assert.equal(btPageOf(g).match(undo)?.length, 1);
});
// The stone hunt and the chapters' Mega Raids on the fake game: Mega Evolution open, the Kalos League won, Kanto open,
// the clock half an hour into a slot. Slowbro's raid is on in the slots given (on: hours from now, its chance under
// EVENT, counted back from one as the game does), its step rains this hour, and its battles roll from the table given
// (rolls: battle n -> [boss, drop]; any other neither shiny nor dropping). The map's fight call goes into the raid's zone.
const HOUR = 3600000;
function chapterRaidGame({ mons, need = () => 140, on = [0], rolls = {}, trainer = false } = {}) {
  const { g, live } = megaGame({ need, mons, trainer, globals: { setInterval: () => 0, clearInterval: () => {} } });
  const G = g.ns.Game, t0 = Math.floor(Date.UTC(2026, 11, 8, 10) / HOUR) * HOUR + HOUR / 2, s0 = t0 / HOUR - 0.5;
  Object.assign(G, { time: () => t0, regionDone: () => true, fixedRoll: (key, n, k = 0) => rolls[key]?.[n]?.[k] ?? 0.5 });
  g.ns.STORY.regionUnlocked = () => true;
  Object.assign(g.ns.CONFIG, { MEGA_CHAPTER: { GEM: 0.05, SHINY: 0.1, EVENT: 0.075 }, WEATHER: { SLOT_MS: HOUR } });
  g.ns.WEATHER.chance = (key, slot) => (key === 'mraid:slowbronite' && on.includes(slot - s0) ? 0.01 : 0.5);
  g.ns.WEATHER.roll = () => null;
  g.ns.WEATHER.hours = () => [{ at: t0 - HOUR, key: 'rain' }, { at: (s0 + 1) * HOUR, key: 'sun' }];
  g.run('(x) => { NS = { ...NS, ...x }; }')({ MEGA_GEMS: [{ key: 'slowbronite', mega: 70801 }, { key: 'lucarionite', mega: 74481 }] });
  g.ns.Screens.adventure.goZone = (id) => {
    g.calls.push(['zone', id]);
    const z = g.ns.LegendZones.get(id);
    Object.assign(g.adv, { zone: { id, foe: z.boss, mch: z.mch, level: z.level, back: g.adv.chapter }, nodes: [{ type: 'wild', megaRaid: z.mch, name: z.zone }], node: 0 });
  };
  return { g, live, t0, s0 };
}
// Yields to the page, its timers run, until this holds there
async function until(g, held, what) {
  for (let i = 0; i < 2000 && !g.run(held); i++) {
    await new Promise((resolve) => setImmediate(resolve));
    for (const [id, t] of [...g.timers]) { g.timers.delete(id); t.fn(); }
  }
  assert.ok(g.run(held), what);
}
// Lets a search under way (btCompute) finish
function searched(g) { return until(g, '!btJob', 'the search finished'); }
test('Mega Raids: which fight from now drops each stone, if won, follows the game\'s rolls from the raid\'s count; its hours follow its slots, its weather and its chapter', () => {
  // Count 2: battle 2 a normal boss dropping nothing, 3 a shiny boss dropping (the shiny stone), 4 a normal one dropping
  const { g, live, t0, s0 } = chapterRaidGame({ mons: fillers(), trainer: true, on: [0, 3, 4, 5], rolls: { 'mraid:slowbronite': { 3: [0.05, 0.01], 4: [0.5, 0.02] } } });
  // Read without the getters, which would set the save's Mega records up
  assert.equal(g.run('raidTimes("slowbronite").length'), 1);
  assert.equal(g.state.mega, undefined);
  g.state.mega = { g: {}, s: {}, r: { slowbronite: 2 } };
  assert.deepEqual([g.run('raidLeft("slowbronite", false)'), g.run('raidLeft("slowbronite", true)')], [3, 2]);
  // Lucario's: its boss always shiny and every win dropping; no normal stone
  assert.deepEqual([g.run('raidLeft("lucarionite", false)'), g.run('raidLeft("lucarionite", true)')], [null, 1]);
  g.state.mega.g = { slowbronite: [1, 0] };
  assert.equal(g.run('raidLeft("slowbronite", false)'), null);
  // Up now till the slot ends; 3 hours on too, but dry then; 4 the second of a run, so off; 5 on, raining again
  g.ns.WEATHER.hours = () => [{ at: t0 - HOUR, key: 'rain' }, { at: (s0 + 1) * HOUR, key: 'sun' }, { at: (s0 + 5) * HOUR, key: 'rain' }];
  g.run('wxCache = { hour: -1, map: new Map() }; raidTimeCache = { stamp: "", map: new Map() }');
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(raidTimes("slowbronite"))')), [{ at: t0, until: (s0 + 1) * HOUR, now: true, ep: s0 }, { at: (s0 + 5) * HOUR, until: (s0 + 6) * HOUR, now: false, ep: s0 + 5 }]);
  // Not within 24 hours but 40 on: told with its day
  g.ns.WEATHER.chance = (key, slot) => (key === 'mraid:slowbronite' && slot === s0 + 40 ? 0.01 : 0.5);
  g.ns.WEATHER.hours = () => [{ at: t0 - HOUR, key: 'rain' }];
  g.run('wxCache = { stamp: "", map: new Map() }; raidTimeCache = { stamp: "", map: new Map() }');
  assert.deepEqual(JSON.parse(g.run('JSON.stringify([raidTimes("slowbronite").length, raidState("slowbronite")])')), [0, { k: 'far', ch: g.run('MC().chapterOf("slowbronite")'), at: (s0 + 40) * HOUR }]);
  assert.equal(g.run('raidWhen(raidState("slowbronite"))'), g.run(`T().raidNext(dayAt(${(s0 + 40) * HOUR}))`));
  // Its chapter not reached, it does not come up
  g.adv.unlocked = 0;
  assert.equal(g.run('raidTimes("slowbronite").length'), 0);
  assert.deepEqual(live.banned, []);
});
test('Mega Raids: since v0.6.33 a raid stays a second hour when a roaming berry worked at any moment of its own', () => {
  const { g, live, t0, s0 } = chapterRaidGame({ mons: fillers() }), MIN = 60000;
  Object.assign(g.ns.CONFIG, { BUFF_STACK: 8, BUFF_MIN: 60 });
  g.ns.WEATHER.hours = () => [{ at: t0 - 2 * HOUR, key: 'rain' }];
  let on = [];
  g.ns.WEATHER.chance = (key, slot) => (key === 'mraid:slowbronite' && on.includes(slot - s0) ? 0.01 : 0.5);
  // Its raids as [first slot, from, until, up now], in hours from the slot under way; only the berry changes in between
  const times = (slots, roam = null, link = null) => {
    if (slots.join() !== on.join()) { on = slots; g.run('raidTimeCache = { stamp: "", map: new Map() }'); }
    g.state.buffs = roam ? { roam: { key: 'rowap', ...roam } } : {}; g.state.link = link;
    return JSON.parse(g.run('JSON.stringify(raidTimes("slowbronite"))')).map((x) => [x.ep - s0, x.at / HOUR - s0, x.until / HOUR - s0, x.now]);
  };
  // Never eaten
  assert.deepEqual(times([0, 3]), [[0, 0.5, 1, true], [3, 3, 4, false]]);
  // Working now, up to before the next raid, then up to into it
  assert.deepEqual(times([0, 3], { at: t0 - 5 * MIN, until: t0 + 55 * MIN }), [[0, 0.5, 2, true], [3, 3, 4, false]]);
  assert.deepEqual(times([0, 3], { at: t0 - 5 * MIN, until: (s0 + 3) * HOUR + MIN }), [[0, 0.5, 2, true], [3, 3, 5, false]]);
  // Since v0.6.40 it is away the hour after the one the berry gave it, even one that would bring it up, and back after
  assert.deepEqual(times([0, 2], { at: t0, until: t0 + HOUR }), [[0, 0.5, 2, true]]);
  const rain = (...slots) => { g.ns.WEATHER.roll = (node, slot) => (slots.includes(slot - s0) ? 'rain' : null); on = ['new']; };
  rain(3);
  assert.deepEqual(times([0, 2], { at: t0, until: t0 + HOUR }), [[0, 0.5, 2, true], [3, 3, 4, false]]);
  // Two hours in a row of its own need no berry, which then gives the hour after the second
  rain(1);
  assert.deepEqual(times([0], { at: t0, until: t0 + HOUR }), [[0, 0.5, 3, true]]);
  rain();
  // Its own hour over: eaten in its last minute it is still up, for this hour; eaten since, it is not
  assert.deepEqual(times([-1], { at: s0 * HOUR - MIN, until: (s0 + 1) * HOUR - MIN }), [[-1, 0.5, 1, true]]);
  assert.deepEqual(times([-1], { at: s0 * HOUR, until: (s0 + 1) * HOUR }), []);
  // Worn off since, it keeps that raid up and not the next one
  assert.deepEqual(times([-1, 3], { at: (s0 - 1) * HOUR - 50 * MIN, until: (s0 - 1) * HOUR + 10 * MIN }), [[-1, 0.5, 1, true], [3, 3, 4, false]]);
  // Worn off before the raid's hour
  assert.deepEqual(times([-1], { at: (s0 - 3) * HOUR, until: (s0 - 1) * HOUR }), []);
  // The berry before the one eaten last counts (was), and one with no start is as old as a full stack
  assert.deepEqual(times([-1], { at: t0 - MIN, until: t0 + HOUR, was: [(s0 - 2) * HOUR, s0 * HOUR - 30 * MIN] }), [[-1, 0.5, 1, true]]);
  assert.deepEqual(times([-1], { until: t0 + 10 * MIN }), [[-1, 0.5, 1, true]]);
  // Eaten on the side an unfinished link left from, it does nothing on the side the link opened
  assert.deepEqual(times([-1], { until: t0 + 10 * MIN, side: 'from' }, { side: 'to' }), []);
  assert.deepEqual(times([-1], { until: t0 + 10 * MIN, side: 'from' }, { side: 'from' }), [[-1, 0.5, 1, true]]);
  // Its row on the Battles page
  times([0], { at: t0, until: t0 + HOUR });
  assert.equal(g.run('btFights().find((x) => x.kind === "mch").until'), (s0 + 2) * HOUR);
  assert.ok(rowOf(g, '(x) => x.kind === "mch"').includes(g.run(`T().raidNow(fmtAt(${(s0 + 2) * HOUR}))`)));
  assert.deepEqual(live.banned, []);
});
test('Mega Raids: since v0.6.332 one bound to rain or snow is up as well in each hour its step draws that weather for, hours in a row one raid; one bound to a storm is not', () => {
  const { g, live, t0, s0 } = chapterRaidGame({ mons: fillers() }), raid = g.ns.MegaChapters.RAIDS.find((r) => r.key === 'slowbronite');
  // Its raids as in the test above, its own slots and those its step draws a weather for given; its weather holds
  // throughout, so that only these bring it up
  const times = (own, draws, when = 'rain') => {
    raid.when = when;
    g.ns.WEATHER.chance = (key, slot) => (key === 'mraid:slowbronite' && own.includes(slot - s0) ? 0.01 : 0.5);
    g.ns.WEATHER.roll = (node, slot) => { assert.ok(raid.at.includes(node.name)); return draws[slot - s0] ?? null; };
    g.ns.WEATHER.hours = () => [{ at: t0 - 30 * HOUR, key: when }];
    g.run('raidTimeCache = { stamp: "", map: new Map() }; wxCache = { stamp: "", map: new Map() }');
    return JSON.parse(g.run('JSON.stringify(raidTimes("slowbronite"))')).map((x) => [x.ep - s0, x.at / HOUR - s0, x.until / HOUR - s0, x.now]);
  };
  assert.deepEqual(times([], { 0: 'rain', 3: 'rain', 5: 'sun' }), [[0, 0.5, 1, true], [3, 3, 4, false]]);
  assert.deepEqual(times([], { 0: 'snow' }, 'snow'), [[0, 0.5, 1, true]]);
  assert.deepEqual(times([], { 0: 'storm' }, 'storm'), []);
  assert.deepEqual(times([0], { 1: 'storm' }, 'storm'), [[0, 0.5, 1, true]]);
  // In a row with those of its own: one raid from its first hour to the end of its last, also the one coming
  assert.deepEqual(times([-1, 1, 6], { '-2': 'rain', 0: 'rain', 5: 'rain', 7: 'rain' }), [[-2, 0.5, 2, true], [5, 5, 8, false]]);
  // Known by the hour 12 back once it has lasted longer
  assert.deepEqual(times([], Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i - 17, 'rain']))), [[-12, 0.5, 3, true]]);
  // The step holding another weather for an hour in between, it is away then, and the same raid after
  g.run('raidTimeCache = { stamp: "", map: new Map() }; wxCache = { stamp: "", map: new Map() }');
  g.ns.WEATHER.hours = () => [{ at: t0 - 30 * HOUR, key: 'rain' }, { at: (s0 + 1) * HOUR, key: 'gale' }, { at: (s0 + 2) * HOUR, key: 'rain' }];
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(raidTimes("slowbronite"))')).map((x) => [x.ep - s0, x.at / HOUR - s0, x.until / HOUR - s0, x.now]), [[-12, 0.5, 1, true], [-10, 2, 3, false]]);
  // Night falling within an hour of weather (in a time zone half an hour off) can turn it: gone at once then
  assert.deepEqual(times([], { 0: 'rain' }), [[0, 0.5, 1, true]]);
  g.ns.WEATHER.hours = () => [{ at: t0 - 30 * HOUR, key: 'storm' }];
  g.phase('night');
  assert.equal(g.run('raidTimes("slowbronite").length'), 0);
  assert.deepEqual(live.banned, []);
});
test('queue Mega Raid: a raid up for hours in a row, kept by the berry or another starting right after, is one, made ready or set aside; the chapter\'s next raid, and another chapter\'s, is a new one', () => {
  const { g, t0, s0 } = chapterRaidGame({ mons: fillers(), trainer: true, rolls: { 'mraid:slowbronite': { 1: [0.5, 0.01] } } });
  Object.assign(g.ns.CONFIG, { BUFF_STACK: 8, BUFF_MIN: 60 });
  g.ns.WEATHER.hours = () => [{ at: t0 - HOUR, key: 'rain' }];
  g.ns.WEATHER.chance = (key, slot) => ((key === 'mraid:slowbronite' ? [0, 4] : [1]).includes(slot - s0) ? 0.01 : 0.5);
  const raid = g.ns.MegaChapters.RAIDS.find((r) => r.key === 'slowbronite');
  g.ns.WEATHER.roll = (node, slot) => (slot === s0 + 1 && raid.at.includes(node.name) ? 'rain' : null);
  g.state.buffs = { roam: { key: 'rowap', at: t0, until: t0 + 40 * 60000 } };
  let now = t0;
  Object.assign(g.ns.Game, { time: () => now, now: () => now });
  g.run('enqueueStone("slowbronite"); auto = false; qauto = true; tick()');
  const go = () => JSON.parse(g.run('JSON.stringify([raidGo.ep, raidGo.tries])'));
  assert.deepEqual(go(), [s0, 1]);
  now = t0 + HOUR; g.run('tick()');
  assert.deepEqual(go(), [s0, 1]);
  now = t0 + 2 * HOUR; g.run('tick()');
  assert.deepEqual(go(), [s0, 1]);
  now = t0 + 4 * HOUR; g.run('tick()');
  assert.deepEqual(go(), [s0 + 4, 0]);
  // Set aside in its first hour
  now = t0;
  const aside = () => g.run('[!!raidSkipped("slowbronite"), !!raidSkipped("lucarionite"), stoneDue()]').join();
  g.run('raidSkip.set("slowbronite", { ep: raidUp("slowbronite").ep, why: "sim" })');
  assert.equal(aside(), 'true,false,false');
  now = t0 + HOUR;
  assert.equal(g.run('raidUp("lucarionite").ep'), s0 + 1);
  assert.equal(aside(), 'true,false,false');
  now = t0 + 2 * HOUR;
  assert.equal(aside(), 'true,false,false');
  now = t0 + 4 * HOUR;
  assert.equal(aside(), 'false,false,true');
});
test('Mega Raids: past a run of wins without a stone its chance goes up, from the runs the save keeps or, with none, from the raid\'s count; once the normal stone is found every boss is shiny', () => {
  const { g, live } = chapterRaidGame({ mons: fillers() });
  g.ns.CONFIG.MEGA_CHAPTER.PITY = { FROM: 30, STEP: 0.02, SHINY_FROM: 5, SHINY_STEP: 0.1 };
  // Every fight rolls 0.5: no boss shiny by its roll, no drop at the base 5 %. Count 40 and no runs kept: the game
  // starts them at 40 wins without the normal stone and 4 without the shiny one. The normal stone drops once its chance
  // (0.05, and 0.02 more for each win from the 30th in a row) passes 0.5, at the 52nd: 12 wins on. Every boss is shiny
  // from there, the shiny stone's chance 0.1 more for each shiny win from the 5th in a row without it, past 0.5 at the
  // 9th: 5 wins more
  g.state.mega = { g: {}, s: {}, r: { slowbronite: 40 } };
  assert.deepEqual([g.run('raidLeft("slowbronite", false)'), g.run('raidLeft("slowbronite", true)')], [12, 17]);
  // The runs the save keeps: 50 wins in a row without the normal stone leave 2 wins to go
  g.state.mega.dry = { slowbronite: { n: 50, s: 9 } };
  assert.equal(g.run('raidLeft("slowbronite", false)'), 2);
  // The normal stone found: the boss is shiny at once, and its 10th shiny win without the stone drops it
  g.state.mega.g = { slowbronite: [1, 0] };
  assert.deepEqual([g.run('raidLeft("slowbronite", false)'), g.run('raidLeft("slowbronite", true)')], [null, 1]);
  assert.deepEqual(live.banned, []);
});
test('Mega Stones: a Pokémon out in a world trade takes its stone once back, as the game counts one in a trade', () => {
  const { g } = chapterRaidGame({ mons: fillers() });
  g.run('NS.FORMS = { ...(NS.FORMS || {}), baseOf: (id) => (id === 70801 ? 80 : id) }');
  g.state.mega = { g: { slowbronite: [1, 0] }, s: {}, r: {} };
  g.state.worldOuts = [{ id: 'w1', mon: { uid: 'slow', id: 80, level: 40 } }];
  const use = () => JSON.parse(g.run('JSON.stringify(stoneUse("slowbronite", false))'));
  assert.deepEqual(use(), { k: 'away', mon: { uid: 'slow', id: 80, level: 40 }, where: 'trade' });
  // Back in the box, it takes it
  g.state.mons.push(g.state.worldOuts.pop().mon);
  assert.deepEqual(use(), { k: 'ok', mon: { uid: 'slow', id: 80, level: 40 } });
});
test('Mega Stones: a friend\'s Pokémon borrowed for an expedition is not one of yours that could take a stone once back', () => {
  const { g } = chapterRaidGame({ mons: fillers() });
  g.run('NS.FORMS = { ...(NS.FORMS || {}), baseOf: (id) => (id === 70801 ? 80 : id) }');
  g.state.mega = { g: { slowbronite: [1, 0] }, s: {}, r: {} };
  const use = () => g.run('stoneUse("slowbronite", false).k');
  g.state.under = { slots: [{ mons: [{ uid: 'slow', id: 80, level: 40 }] }] };
  assert.equal(use(), 'away');
  g.state.under.slots[0].mons = [lentMon(100, 80)];
  assert.equal(use(), 'need');
});
test('queue Mega Raid: a queued stone\'s Mega Raid up now is worked out, its best team put in and the raid gone into; once the stone is found the queue leaves for the chapter it came from', async () => {
  // Count 0: battle 1 drops the normal stone
  const mons = [{ uid: 'megaA', id: 70031, power: 100 }, ...fillers()];
  const { g, live } = chapterRaidGame({ mons, rolls: { 'mraid:slowbronite': { 1: [0.5, 0.01] } } });
  assert.equal(g.run('enqueueStone("slowbronite")'), true);
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')), [{ id: 70801, reg: 'kanto', gem: 'slowbronite' }]);
  // Outside queue mode, the stone waits
  assert.equal(g.run('stoneDue()'), false);
  g.run('auto = false; qauto = true; tick()');
  assert.match(g.frames.at(-1), /slowbronite：正在模拟超级团体战的最佳队伍/);
  await searched(g);
  g.run('tick()');
  assert.match(g.frames.at(-1), /slowbronite：最佳队伍胜率 100%，已换上，前往超级团体战/);
  assert.deepEqual(Array.from(g.state.eventTeams['zone:9070801']), ['megaA', 'f1', 'f2', 'f3', 'f4', 'f5']);
  g.fire(); assert.deepEqual(g.calls.filter((c) => c[0] !== 'save'), [['zone', 9070801]]);
  g.run('tick()'); assert.match(g.frames.at(-1), /超级团体战 · kanto · Route 12-13 · slowbronite第 2 场打赢就掉/);
  assert.equal(g.timers.size, 0);
  // A win counts; the stone found ends the hunt there
  g.state.mega = { g: {}, s: {}, r: { slowbronite: 1 } }; g.state.stats = { wins: 1 }; g.adv.nodes = [{ ...g.adv.nodes[0] }];
  g.run('tick()'); assert.match(g.frames.at(-1), /slowbronite第 1 场打赢就掉/);
  // As the page's watcher sees it
  g.state.mega.g = { slowbronite: [1, 0] };
  g.run('checkCatch(); tick()');
  assert.equal(g.run('notice'), '拿到了slowbronite！队列里的超级石都拿到了');
  assert.match(g.frames.at(-1), /slowbronite的超级团体战没有要拿的了，退出/);
  g.fire(); assert.deepEqual(g.calls.at(-1), ['go', 0]);
  assert.equal(g.run('stoneDue()'), false);
  assert.deepEqual(live.banned, []);
});
// Since v0.6.30 a raid's count goes up with every fight, won or lost, and only the save's wins tell which it was
test('queue Mega Raid: a fight lost moves the raid on to its next fight, yet counts as lost: after as many in a row as the raid takes the queue leaves it for its hour, a win between starting them afresh', async () => {
  // Count 0: battle 12 drops the normal stone
  const mons = [{ uid: 'megaA', id: 70031, power: 100 }, ...fillers()];
  const { g, live } = chapterRaidGame({ mons, rolls: { 'mraid:slowbronite': { 12: [0.5, 0.01] } } });
  g.state.stats = { wins: 40 };
  g.run('enqueueStone("slowbronite"); auto = false; qauto = true; tick()');
  await searched(g);
  g.run('tick()'); g.fire();
  g.run('tick()'); assert.match(g.frames.at(-1), /slowbronite第 13 场打赢就掉/);
  // A fight over, as the game leaves it: the raid's count one on, a win counted in the save, the raid built again
  const fight = (won) => {
    const r = ((g.state.mega ||= { g: {}, s: {} }).r ||= {});
    r.slowbronite = (r.slowbronite || 0) + 1;
    if (won) g.state.stats.wins++;
    g.adv.nodes = [{ ...g.adv.nodes[0] }];
    g.run('tick()');
  };
  for (let i = 0; i < 4; i++) fight(false);
  assert.match(g.frames.at(-1), /slowbronite第 9 场打赢就掉/);
  fight(true);
  assert.match(g.frames.at(-1), /slowbronite第 8 场打赢就掉/);
  for (let i = 0; i < 4; i++) fight(false);
  assert.match(g.frames.at(-1), /slowbronite第 4 场打赢就掉/);
  fight(false);
  assert.match(g.frames.at(-1), /slowbronite的超级团体战连输 5 场，退出，这次不打/);
  g.fire(); assert.deepEqual(g.calls.at(-1), ['go', 0]);
  assert.equal(g.run('stoneDue()'), false);
  assert.deepEqual(live.banned, []);
});
test('queue Mega Raid: a Mega Raid whose best team wins less often than the least share set is left for its hour; a lower share tries it again', async () => {
  // The team wins one fight in four or so
  const { g } = chapterRaidGame({ mons: fillers(), need: (seed) => (seed % 4 === 0 ? 50 : 1000), rolls: { 'mraid:slowbronite': { 1: [0.5, 0.01] } } });
  g.run('enqueueStone("slowbronite"); auto = false; qauto = true; tick()');
  await searched(g);
  const p = g.run('btRes["mch:slowbronite:"].best.wins / btRes["mch:slowbronite:"].best.n');
  assert.ok(p > 0.05 && p < 0.3, String(p));
  g.run('tick()');
  assert.match(g.frames.at(-1), new RegExp(`slowbronite：最佳队伍胜率 ${Math.round(p * 100)}%，低于 30%，这次不打`));
  assert.equal(g.run('stoneDue()'), false);
  assert.equal(g.state.eventTeams['zone:9070801'], undefined);
  assert.ok(!g.calls.some((c) => c[0] === 'zone'));
  // A share at or under its rate takes it back, kept for the next load
  g.run(`setRaidMin(${Math.floor(p * 100)})`);
  assert.equal(g.values.get('cc-raidMin'), String(Math.floor(p * 100)));
  assert.equal(g.run('stoneDue()'), true);
});
// Since v0.6.30 the game files the damage report of each zone fight in a history it keeps in the browser, which its
// sandbox does not hold back, once a battle ends that is not marked as reported (meterDone)
test('battles: the fights of a search on the copy leave nothing in the game\'s fight history', async () => {
  const g = battleGame({ mons: fillers(), need: (seed) => (seed % 2 ? 40 : 1000), zoneTeam: ['f1', 'f2'] });
  const hist = [], step = g.ns.Adventure.step;
  let ends = 0;
  g.ns.Adventure.step = () => {
    const b = g.ns.Game.S.adv.battle, ev = step();
    if (!ev.some((e) => e.type === 'victory' || e.type === 'fled')) return ev;
    ends++;
    if (!b.meterDone) { b.meterDone = true; hist.push(g.ns.Game.S.eventTeams); }
    return ev;
  };
  const res = await battleOf(g);
  assert.ok(ends > 60 && res.best.wins > 0 && res.best.wins < res.best.n, `${ends} fights, ${res.best.wins} of ${res.best.n} won`);
  assert.equal(hist.length, 0);
});
// A friend's Pokémon borrowed for a fight since v0.6.30: in that fight's own team by its uid, itself in S.fl.copies with
// lent on it, till it has won there; the game then takes it out of every team for the day
const lentMon = (power, id = 380) => ({ uid: 'f:u9:m1', id, level: 100, power, lent: { from: 'u9', name: 'Léa#1234', u: 'm1' } });
test('battles: a friend\'s Pokémon a zone\'s team has borrowed fights in the runs and stays in the best team, the save as it was; once it has won and gone, Apply puts nothing in and says to work it out again', async () => {
  // Every run asks 140: the borrowed one (100) with five of the box gets there, the box alone does not
  const lent = lentMon(100), g = battleGame({ mons: fillers(), need: () => 140, zoneTeam: [lent.uid, 'f1'], globals: { setInterval: () => 0, clearInterval: () => {} } });
  g.state.fl = { used: {}, copies: { [lent.uid]: lent } };
  const was = JSON.stringify([g.state.fl, g.state.mons, g.state.eventTeams]);
  const res = await computeOf(g, 'zone:145');
  assert.deepEqual([res.now.wins, Array.from(res.now.uids)], [0, [lent.uid, 'f1']]);
  assert.equal(res.best.wins, res.best.n);
  assert.deepEqual(Array.from(res.best.uids).sort(), ['f1', 'f2', 'f3', 'f4', 'f5', lent.uid]);
  assert.equal(JSON.stringify([g.state.fl, g.state.mons, g.state.eventTeams]), was);
  const says = () => rowOf(g, '(x) => x.key === "zone:145"');
  assert.doesNotMatch(says(), /请重新计算/);
  // The friend's one changed since, as the game takes it over again
  g.state.fl.copies[lent.uid] = { ...lent, level: 90 };
  assert.match(says(), /有队员的等级、等阶或招式变了，请重新计算/);
  g.state.fl.copies[lent.uid] = lent;
  // Apply keeps it in the team
  assert.equal(g.run('btApply("zone:145")'), true);
  assert.deepEqual(Array.from(g.state.eventTeams['zone:145']).sort(), ['f1', 'f2', 'f3', 'f4', 'f5', lent.uid]);
  // It wins there: out of the team, though the game still finds it by its uid while the friend lends it
  g.state.eventTeams['zone:145'].splice(g.state.eventTeams['zone:145'].indexOf(lent.uid), 1);
  assert.match(says(), /游戏里的队伍已换过，请重新计算/);
  assert.equal(g.run('btApply("zone:145")'), false);
  assert.ok(!g.state.eventTeams['zone:145'].includes(lent.uid));
  assert.match(says(), /有队员已不能上场，请重新计算/);
});
test('battles: a friend\'s legendary the Elite team holds beside a weaker one of yours, left out as its second, is the one the best team keeps', async () => {
  // Every run asks 140: with your own legendary (30) and five others 80, with the friend's (100) 150
  const lent = lentMon(100, 249), g = battleGame({ elite: true, need: () => 140, mons: [{ uid: 'mewtwo', id: 150, power: 30 }, ...fillers()], zoneTeam: ['mewtwo', lent.uid, 'f1', 'f2', 'f3', 'f4'] });
  g.state.fl = { used: {}, copies: { [lent.uid]: lent } };
  const res = await battleOf(g, 'elite');
  assert.ok(res.now.wins === 0 && !res.now.uids.includes(lent.uid));
  assert.equal(res.best.wins, res.best.n);
  assert.ok(res.best.uids.includes(lent.uid) && !res.best.uids.includes('mewtwo'));
});
test('battles: a friend\'s Pokémon borrowed for another fight is not put in a zone\'s best team', async () => {
  const lent = lentMon(500), g = battleGame({ mons: fillers(), need: (seed) => (seed % 2 ? 40 : 300), zoneTeam: ['f1'] });
  g.state.fl = { used: {}, copies: { [lent.uid]: lent } };
  g.state.eventTeams['zone:9'] = [lent.uid];
  const res = await battleOf(g);
  assert.ok(res.best.wins > 0 && res.best.wins < res.best.n);
  assert.ok(!res.best.uids.includes(lent.uid));
});
// The friends' side of a fight: what they offer to lend (FriendLend), those borrowed today locked, and the regions whose
// League is not won lending none; found by their uid as the game finds them, borrowed or only offered
function lendGame(need, offers, shut = []) {
  const used = {}, g = battleGame({ mons: fillers(), need, zoneTeam: ['f1'], globals: { setInterval: () => 0, clearInterval: () => {} }, mods: () => ({ FriendLend: {
    isCopy: (u) => String(u).startsWith('f:'), offers: () => offers, lock: (m) => (used[m.uid] ? 'used' : null), hereLock: (reg) => (shut.includes(reg) ? 'shut' : null) } }) });
  const { getMon } = g.ns.Game, find = (u) => getMon(u) || offers.find((m) => m.uid === u) || null;
  g.state.fl = { used, copies: {} };
  g.ns.Game.getMon = find;
  return Object.assign(g, { used });
}
const lentOne = (i, power, id = 380 + i) => ({ ...lentMon(power, id), uid: `f:u${i}:m1`, lent: { from: `u${i}`, name: `Léa${i}#1`, u: 'm1' } });
test('battles: where yours lose, the best team takes one of those friends can lend, never two, said on the card with what yours do alone; Apply borrows it; the queue, a region not won and one used today take none', async () => {
  // Every run asks 140: six of the box make 60, one lent (100) with five of them 150; two lent would make 240
  const offers = [lentOne(1, 100), lentOne(2, 90)], make = (need, shut) => lendGame(need, offers, shut);
  const g = make(() => 140), was = JSON.stringify([g.state.fl, g.state.mons, g.state.eventTeams]);
  const lentIn = (r) => Array.from(r.best.uids).filter((u) => u.startsWith('f:')), res = await computeOf(g, 'zone:145');
  assert.deepEqual([res.now.wins, res.best.wins, lentIn(res)], [0, res.best.n, [offers[0].uid]]);
  assert.equal(res.own.wins, 0);
  assert.equal(JSON.stringify([g.state.fl, g.state.mons, g.state.eventTeams]), was);
  assert.match(rowOf(g, '(x) => x.key === "zone:145"'), /要借 Léa1 的.*；只用自己的：打到 \d+%/);
  assert.equal(g.run('btApply("zone:145")'), true);
  assert.ok(g.state.eventTeams['zone:145'].includes(offers[0].uid));
  // Used today: gone from what can be lent, so the other goes in, and the first is not put in again
  const g2 = make(() => 140);
  g2.used[offers[0].uid] = 1;
  assert.deepEqual(lentIn(await computeOf(g2, 'zone:145')), [offers[1].uid]);
  g2.used[offers[1].uid] = 1;
  assert.equal(g2.run('btApply("zone:145")'), false);
  const g3 = make(() => 140, ['unova']);
  assert.deepEqual(lentIn(await computeOf(g3, 'zone:145')), []);
  const g4 = make(() => 140);
  await computeOf(g4, 'zone:145', { home: true });
  assert.deepEqual(lentIn(g4.run('btRes["zone:145"]')), []);
});
test('battles: a friend\'s Pokémon stays out where yours win every run, or lose no more than luck tells apart', async () => {
  const offers = [lentOne(1, 100)], make = (need) => lendGame(need, offers);
  for (const need of [() => 50, (seed) => (seed === 1003 ? 140 : 50)]) {
    const r = await computeOf(make(need), 'zone:145');
    assert.ok(r.best.wins >= r.best.n - 1 && !r.own && !r.best.uids.some((u) => u.startsWith('f:')));
  }
});
// The queue at a legend zone on the Battles fake game (battleGame): zone 145 queued, open, its team as given, and the
// Pokémon given out on an expedition; the map's fight call goes in
function zoneTeamGame({ mons, need, zoneTeam, under = [] }) {
  const g = battleGame({ mons, need, zoneTeam, globals: { setInterval: () => 0, clearInterval: () => {} } });
  const LZ = g.ns.LegendZones;
  LZ.zoneOf = (id) => (id === 145 ? LZ.get(145) : null);
  g.state.under = { slots: [{ mons: under }] };
  g.ns.Screens.adventure.goZone = (id) => { g.calls.push(['zone', id]); return true; };
  g.run('queue = [{ id: 145, reg: "unova" }]; auto = false; qauto = true');
  return g;
}
test('queue legend zone: a zone whose team holds one that can\'t go in gets the best team of those in the box, worked out first, when it wins at least the share set; then the queue goes in', async () => {
  // The strongest of all is out in the Underground, so the game would drop it: with it a team wins every fight, the
  // box's four without it every other one, which is enough
  const box = [{ uid: 's1', id: 10, power: 50 }, { uid: 's2', id: 11, power: 50 }, { uid: 's3', id: 12, power: 50 }, { uid: 'weak', id: 13, power: 1 }];
  const g = zoneTeamGame({ mons: box, need: (seed) => (seed % 2 ? 140 : 300), zoneTeam: ['away', 'weak'], under: [{ uid: 'away', id: 485, power: 500 }] });
  assert.match(g.run('zoneStateText(zoneInfo(145), 145)'), /^队伍里的485现在上不了场.+；队列会先模拟，胜率够就换上能上场的最佳队伍再进$/);
  g.run('tick()');
  assert.match(g.frames.at(-1), /145：队伍里有上不了场的，正在模拟能上场的最佳队伍/);
  await searched(g);
  assert.deepEqual(g.calls.filter((c) => c[0] !== 'save'), []);
  const p = g.run('btRes["zone:145"].best.wins / btRes["zone:145"].best.n');
  assert.ok(p >= 0.3 && p < 1, String(p));
  g.run('tick()');
  assert.match(g.frames.at(-1), new RegExp(`145：能上场的最佳队伍胜率 ${Math.round(p * 100)}%，已换上传说区域的队伍`));
  assert.deepEqual(Array.from(g.state.eventTeams['zone:145']).sort(), ['s1', 's2', 's3', 'weak']);
  g.run('tick()'); assert.match(g.frames.at(-1), /去传说区域抓145/);
  g.fire(); assert.deepEqual(g.calls.filter((c) => c[0] !== 'save'), [['zone', 145]]);
});
test('queue legend zone: a zone whose best team that can go in wins less often than the share set is left for its hour, its team as it was; a lower share tries it again', async () => {
  // The team wins one fight in four or so
  const g = zoneTeamGame({ mons: fillers(), need: (seed) => (seed % 4 === 0 ? 50 : 1000), zoneTeam: ['away'], under: [{ uid: 'away', id: 485, power: 500 }] });
  g.run('tick()');
  await searched(g);
  const p = g.run('btRes["zone:145"].best.wins / btRes["zone:145"].best.n'), pct = Math.round(p * 100);
  assert.ok(p > 0.05 && p < 0.3, String(p));
  g.run('tick()');
  assert.match(g.frames.at(-1), new RegExp(`145：最佳队伍胜率 ${pct}%，低于 30%，传说区域这一小时不去`));
  assert.deepEqual(Array.from(g.state.eventTeams['zone:145']), ['away']);
  assert.equal(g.run('zoneInfo(145).open'), false);
  assert.match(g.run('zoneStateText(zoneInfo(145), 145)'), new RegExp(`；最佳队伍胜率 ${pct}%，低于 30%，这一小时先不去$`));
  assert.notEqual(g.run('queuePlan().pick?.id ?? null'), 145);
  assert.ok(!g.calls.some((c) => c[0] === 'zone'));
  // A share at or under its rate takes it back
  g.run(`setRaidMin(${Math.floor(p * 100)})`);
  assert.equal(g.run('zoneInfo(145).open'), true);
});
test('queue legend zone: a zone with no team of its own, where the game would send the main team in training, gets the box\'s best team as its own first, the main team left as it is; then the queue goes in', async () => {
  // The main team is one in training; the box's three strong with it win every other fight
  const box = [{ uid: 's1', id: 10, power: 50 }, { uid: 's2', id: 11, power: 50 }, { uid: 's3', id: 12, power: 50 }, { uid: 'trainee', id: 13, power: 1 }];
  const g = zoneTeamGame({ mons: box, need: (seed) => (seed % 2 ? 140 : 300) });
  g.state.team = ['trainee'];
  assert.match(g.run('zoneStateText(zoneInfo(145), 145)'), /^区域没单独配队，进去会用主队伍；队列会先模拟，胜率够就换上能上场的最佳队伍再进$/);
  g.run('tick()');
  assert.match(g.frames.at(-1), /145：传说区域没单独配队，正在模拟最佳队伍/);
  await searched(g);
  assert.deepEqual(g.calls.filter((c) => c[0] !== 'save'), []);
  const p = g.run('btRes["zone:145"].best.wins / btRes["zone:145"].best.n');
  assert.ok(p >= 0.3 && p < 1, String(p));
  g.run('tick()');
  assert.match(g.frames.at(-1), new RegExp(`145：能上场的最佳队伍胜率 ${Math.round(p * 100)}%，已换上传说区域的队伍`));
  assert.deepEqual(Array.from(g.state.eventTeams['zone:145']).sort(), ['s1', 's2', 's3', 'trainee']);
  assert.deepEqual(Array.from(g.state.team), ['trainee']);
  g.run('tick()'); assert.match(g.frames.at(-1), /去传说区域抓145/);
  g.fire(); assert.deepEqual(g.calls.filter((c) => c[0] !== 'save'), [['zone', 145]]);
});
test('queue legend zone: a zone team that was all out in the Underground is there again once home: the queue goes in, no other team worked out to put in its place', () => {
  const mine = { uid: 'mine', id: 485, power: 500 }, g = zoneTeamGame({ mons: fillers(), need: () => 140, zoneTeam: [], under: [mine] });
  keepsPlaces(g);
  g.state.teamAway = { 'zone:145': [['mine', 0]] };
  // All of it out, the game would send the main team
  assert.match(g.run('zoneStateText(zoneInfo(145), 145)'), /^区域没单独配队，进去会用主队伍/);
  g.state.mons.push(mine); g.state.under.slots = [];
  g.run('tick()'); assert.match(g.frames.at(-1), /去传说区域抓145/);
  g.fire(); assert.deepEqual(g.calls, [['zone', 145]]);
  assert.equal(g.run('btJob'), null);
});
test('queue legend zone: a zone with no team of its own whose search fails is gone into with the main team for the hour, then searched again', async () => {
  const box = [{ uid: 's1', id: 10, power: 50 }, { uid: 's2', id: 11, power: 50 }, { uid: 's3', id: 12, power: 50 }, { uid: 'trainee', id: 13, power: 1 }];
  const g = zoneTeamGame({ mons: box, need: (seed) => (seed % 2 ? 140 : 300) });
  g.state.team = ['trainee'];
  let now = Date.now();
  g.ns.Game.time = () => now;
  const step = g.ns.Adventure.step;
  g.ns.Adventure.step = () => { throw new Error('engine'); };
  g.run('tick()');
  await searched(g);
  assert.equal(g.run('btRes["zone:145"].failed'), true);
  g.ns.Adventure.step = step;
  // Within the hour the main team goes in, with no search again
  g.run('tick()'); assert.match(g.frames.at(-1), /去传说区域抓145/);
  now += 30 * 60e3;
  g.run('tick()'); assert.match(g.frames.at(-1), /去传说区域抓145/);
  assert.equal(g.run('!!btJob'), false);
  // An hour on, it is searched again, and its best team put in
  now += 31 * 60e3;
  g.run('tick()'); assert.match(g.frames.at(-1), /正在模拟最佳队伍/);
  await searched(g);
  g.run('tick()'); assert.match(g.frames.at(-1), /已换上传说区域的队伍/);
  assert.deepEqual(Array.from(g.state.eventTeams['zone:145']).sort(), ['s1', 's2', 's3', 'trainee']);
});
test('queue legend zone: a zone with no team of its own whose best team wins less often than the share set is left for its hour, given no team, the main team as it was', async () => {
  // The box wins one fight in four or so
  const g = zoneTeamGame({ mons: fillers(), need: (seed) => (seed % 4 === 0 ? 50 : 1000) });
  g.state.team = ['f1'];
  g.run('tick()');
  await searched(g);
  const p = g.run('btRes["zone:145"].best.wins / btRes["zone:145"].best.n'), pct = Math.round(p * 100);
  assert.ok(p > 0.05 && p < 0.3, String(p));
  g.run('tick()');
  assert.match(g.frames.at(-1), new RegExp(`145：最佳队伍胜率 ${pct}%，低于 30%，传说区域这一小时不去`));
  assert.equal(g.state.eventTeams['zone:145'], undefined);
  assert.deepEqual(Array.from(g.state.team), ['f1']);
  assert.equal(g.run('zoneInfo(145).open'), false);
  assert.match(g.run('zoneStateText(zoneInfo(145), 145)'), new RegExp(`^区域没单独配队，进去会用主队伍；最佳队伍胜率 ${pct}%，低于 30%，这一小时先不去$`));
  assert.ok(!g.calls.some((c) => c[0] === 'zone'));
});
// The queue at a zone's ✦ step on the Battles fake game: zone 145 past its Elite V, its shiny at the stage cx holds and
// its Elite open while cx says so; the map's fight call goes in only at the ✦ tier, building the fight the game repeats
// (fight: the game's next one), the save counting wins as the game does
function cxGame({ mons, need, stage = 2 }) {
  const g = battleGame({ elite: true, mons, need, globals: { setInterval: () => 0, clearInterval: () => {} } });
  const LZ = g.ns.LegendZones, cx = { stage, open: true };
  Object.assign(LZ, { eliteBest: () => 5, chromaStage: () => cx.stage, eliteOpen: () => cx.open, cxOf: (id) => g.state.elite?.[id]?.cx || null, zoneOf: (id) => (id === 145 ? LZ.get(145) : null) });
  g.ns.CONFIG.ELITE.CHROMA = { ON: true, CATCH: 0.01 };
  g.state.elite = { 145: { t: 5, r: { t: 5, ats: {} } } };
  g.state.stats = { wins: 0 };
  g.ns.Screens.adventure.goZone = (id, tier) => {
    g.calls.push(['zone', id, tier]);
    if (tier !== 6 || !cx.open) return false;
    g.adv.zone = { id, foe: id, level: 100, back: g.adv.chapter, elite: 5, chroma: cx.stage };
    g.adv.nodes = [{ type: 'static', id, zone: id, elite: 5, chroma: cx.stage, shiny: true }]; g.adv.node = 0;
    return true;
  };
  g.adv.chapter = 2;
  g.run('auto = false; qauto = true');
  return Object.assign(g, { cx, fight: () => { g.adv.nodes = [...g.adv.nodes]; g.run('tick()'); } });
}
const cxBox = () => [{ uid: 'mewtwo', id: 150, power: 100 }, ...fillers()];
test('queue ✦: a zone\'s ✦ step added on its Battles row is an entry of its own; its best team is worked out and put in, the queue goes in at the ✦ tier, and as many lost fights in a row as the team should lose once in a hundred times leave it for the hour', async () => {
  const g = cxGame({ mons: cxBox(), need: () => 140 });
  const row = () => rowOf(g, '(x) => x.kind === "elite"');
  assert.match(row(), /data-cx-add="145" aria-pressed="false"/);
  assert.equal(g.run('toggleCx(145)'), true);
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')), [{ id: 145, reg: 'unova', cx: true }]);
  assert.match(row(), /data-cx-add="145" aria-pressed="true"/);
  // Not the legend's own entry: holding the legend does not make it done
  g.state.mons.push({ uid: 'own', id: 145, power: 0 }); g.state.dex[145] = 1;
  g.run('checkCatch()');
  assert.deepEqual(Array.from(g.run('[listed(145), inQueue(145), isDone(queue[0]), !!queue[0].got]')), [false, false, false, false]);
  g.run('tick()');
  assert.match(g.frames.at(-1), /异色145：正在模拟精英 ✦ 的最佳队伍/);
  await searched(g);
  assert.deepEqual(g.calls.filter((c) => c[0] !== 'save'), []);
  g.run('tick()');
  assert.match(g.frames.at(-1), /异色145：精英 ✦ 的最佳队伍胜率 100%，已换上传说区域的队伍/);
  assert.ok(Array.from(g.state.eventTeams['zone:145']).includes('mewtwo'));
  g.run('tick()'); assert.match(g.frames.at(-1), /去传说区域抓异色145/);
  g.fire(); assert.deepEqual(g.calls.filter((c) => c[0] !== 'save'), [['zone', 145, 6]]);
  g.run('tick()'); assert.match(g.frames.at(-1), /精英 ✦ · 异色145 · .+ · 每胜 1% · 已投 0 球/);
  assert.equal(g.timers.size, 0);
  // The game fights again after each loss: four lost, one won, then four lost leave it in; the fifth in a row does not
  for (let i = 0; i < 4; i++) g.fight();
  g.state.stats.wins++; g.fight();
  for (let i = 0; i < 4; i++) g.fight();
  assert.equal(g.timers.size, 0);
  g.fight(); assert.match(g.frames.at(-1), /异色145的精英 ✦ 连输 5 场，退出，这一小时不打/);
  g.fire(); assert.deepEqual(g.calls.at(-1), ['go', 2]);
  assert.equal(g.run('queuePlan().pick'), null);
});
test('queue ✦: at stage 2 the queue goes in to catch, the Balls thrown so far shown; a win whose Ball misses is no loss, and the catch makes the entry done and is announced', async () => {
  const g = cxGame({ mons: cxBox(), need: () => 140, stage: 2 });
  g.state.elite[145].cx = { won: 1, tries: 3 };
  g.run('toggleCx(145); tick()');
  await searched(g);
  assert.equal(g.run('btRes["elite:145:c2"].best.wins > 0'), true);
  g.run('tick(); tick()'); g.fire();
  assert.deepEqual(g.calls.filter((c) => c[0] !== 'save'), [['zone', 145, 6]]);
  g.run('tick()'); assert.match(g.frames.at(-1), /精英 ✦ · 异色145 · .+ · 每胜 1% · 已投 3 球/);
  g.state.stats.wins++; g.state.elite[145].cx.tries = 4; g.fight();
  assert.match(g.frames.at(-1), /已投 4 球/);
  assert.equal(g.run('zoneRun.lost'), 0);
  // Caught: the game holds it caught and leaves the zone
  g.cx.stage = 3; g.adv.zone = null;
  g.run('checkCatch(); tick()');
  assert.match(g.run('notice'), /^抓到了异色145！队列都抓完了/);
  assert.deepEqual(Array.from(g.run('[pendingQueue().length, zoneRun]')), [0, null]);
});
test('queue ✦: a zone of one of a legend\'s forms (chromaOf), with no Elite, lists its ✦ step once the game holds it at stage 2, open whatever its Elite says, and the queue goes in at the ✦ tier', async () => {
  const g = cxGame({ mons: cxBox(), need: () => 140, stage: 0 });
  g.ns.LegendZones.get(145).chromaOf = 649;
  Object.assign(g.ns.LegendZones, { eliteShown: () => false, eliteOpen: () => false });
  // Before the legend's shiny and the form are caught: nothing
  assert.equal(g.run('btFights().some((x) => x.kind === "elite")'), false);
  g.cx.stage = 2;
  const f = g.run('btFights().find((x) => x.kind === "elite")');
  assert.deepEqual([f.tier, f.chroma, f.shut], [6, 2, false]);
  assert.equal(g.run('toggleCx(145)'), true);
  g.run('tick()');
  await searched(g);
  g.run('tick(); tick()'); g.fire();
  assert.deepEqual(g.calls.filter((c) => c[0] !== 'save'), [['zone', 145, 6]]);
});
test('queue ✦: a step whose best team wins less often than the share set is left for its hour, the zone\'s team as it was; a lower share tries it again', async () => {
  // The box wins one fight in four or so
  const g = cxGame({ mons: fillers(), need: (seed) => (seed % 4 === 0 ? 50 : 1000) });
  g.run('toggleCx(145); tick()');
  await searched(g);
  const p = g.run('btRes["elite:145:c2"].best.wins / btRes["elite:145:c2"].best.n'), pct = Math.round(p * 100);
  assert.ok(p > 0.05 && p < 0.3, String(p));
  g.run('tick()');
  assert.match(g.frames.at(-1), new RegExp(`异色145：最佳队伍胜率 ${pct}%，低于 30%，传说区域这一小时不去`));
  assert.equal(g.state.eventTeams['zone:145'], undefined);
  assert.equal(g.run('queuePlan().pick'), null);
  assert.ok(!g.calls.some((c) => c[0] === 'zone'));
  g.run(`setRaidMin(${Math.floor(p * 100)})`);
  assert.equal(g.run('queuePlan().pick?.cx'), 2);
});
test('queue ✦: a step taken out of the queue during its fight goes back to the chapter it came from', async () => {
  const g = cxGame({ mons: cxBox(), need: () => 140 });
  g.run('toggleCx(145); tick()');
  await searched(g);
  g.run('tick(); tick()'); g.fire();
  assert.equal(g.run('zoneRun?.cx'), true);
  g.run('toggleCx(145)');
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')), []);
  g.run('tick()'); assert.match(g.frames.at(-1), /异色145已移出队列，退出传说区域/);
  g.fire(); assert.deepEqual(g.calls.at(-1), ['go', 2]);
});
test('battles: a chapter Mega Raid not up now is listed with its next hour and worked out as at that hour; with no hour within 24 hours it is not listed', async () => {
  const mons = [{ uid: 'megaA', id: 70031, power: 100 }, ...fillers()];
  const { g, live, t0, s0 } = chapterRaidGame({ mons, on: [3] });
  // Rain all day: the raid's next hour is three slots on
  g.ns.WEATHER.hours = () => [{ at: t0 - HOUR, key: 'rain' }];
  g.run('wxCache = { hour: -1, map: new Map() }; raidTimeCache = { stamp: "", map: new Map() }');
  live.raid = false;
  const at = (s0 + 3) * HOUR, f = g.run('btFights().find((x) => x.kind === "mch")');
  assert.deepEqual([f.up, f.at, g.run('btWhen(btFights().find((x) => x.kind === "mch"))')], [false, at, at]);
  assert.ok(rowOf(g, '(x) => x.kind === "mch"').includes(g.run(`T().raidNext(fmtAt(${at}))`)));
  // The game lets the raid be fought only in its hour: the search plays it then
  g.ns.MegaChapters.active = (key) => key === 'slowbronite' && (live.raid || g.ns.Game.now() === at);
  const res = await battleOf(g, 'mch');
  assert.equal(res.best.wins, 60);
  assert.deepEqual(live.banned, []);
  const none = chapterRaidGame({ mons, on: [] });
  none.live.raid = false;
  assert.equal(none.g.run('btFights().some((x) => x.kind === "mch")'), false);
});
test('battles: a chapter Mega Raid shut by a legend roaming its chapter, whose weather holds there, is worked out as at its next hour with the legend gone', async () => {
  const { g, live, t0, s0 } = chapterRaidGame({ mons: [{ uid: 'megaA', id: 70031, power: 100 }, ...fillers()], on: [0, 3] });
  g.ns.WEATHER.hours = () => [{ at: t0 - HOUR, key: 'storm' }, { at: (s0 + 1) * HOUR, key: 'rain' }];
  g.run('wxCache = { hour: -1, map: new Map() }; raidTimeCache = { stamp: "", map: new Map() }');
  live.raid = false;
  const f = g.run('btFights().find((x) => x.kind === "mch")'), next = (s0 + 3) * HOUR;
  assert.deepEqual([f.up, f.at], [false, next]);
  g.state.roam = { at: { 243: { ch: f.ch, until: t0 + 600000 } }, caught: [] };
  // One neither caught nor anywhere is put somewhere by the game, the raid's chapter too
  const there = () => { const R = g.ns.Game.S.roam; return !R.caught.includes(243) && (R.at[243]?.ch ?? f.ch) === f.ch; };
  g.ns.WEATHER.current = () => (there() ? 'storm' : 'rain');
  g.ns.MegaChapters.active = () => !there() && g.ns.Game.now() === next;
  const res = await battleOf(g, 'mch');
  assert.deepEqual([res.best.wins, res.sky.w], [60, 'rain']);
  assert.ok(!rowOf(g, '(x) => x.kind === "mch"').includes('cc-btlo cc-btsky'));
  assert.deepEqual(g.state.roam, { at: { 243: { ch: f.ch, until: t0 + 600000 } }, caught: [] });
});
test('battles: the week\'s Legendary Mega Raid is listed only while the game opens it, at its next tier, asked on a copy of the save; played as that Elite tier with the copy at that step (its capture made, the tiers before it beaten, every reward held as got), one legendary and one Mega to a team; Apply puts the team in the raid\'s own', async () => {
  // Every run asks 230 power: Mewtwo, Mega A and four others get there; with Lugia or Mega B as well, which the Elite
  // rules leave out, a team would get there easier
  const mons = [{ uid: 'mewtwo', id: 150, power: 100 }, { uid: 'lugia', id: 249, power: 95 }, { uid: 'megaA', id: 70031, power: 90 }, { uid: 'megaB', id: 70061, power: 85 }, ...fillers()];
  const held = ['mewtwo', 'lugia', 'megaA', 'megaB', 'f1', 'f2'];
  const { g, live } = megaGame({ need: () => 230, mons, zoneTeams: { 'zone:71501': [...held] } });
  const f = g.run('btFights().find((x) => x.kind === "mraid")');
  assert.deepEqual([f.key, f.id, f.reg, f.foe, f.tier, f.chroma, f.team], ['mraid:71501:2026-12-01:1', 71501, 'kalos', 71501, 1, 0, 'zone:71501']);
  assert.equal(g.state.megaRaid, undefined);
  const res = await battleOf(g, 'mraid');
  // The game sends the team held cut by its rules: Lugia and Mega B stay out
  assert.deepEqual(Array.from(res.now.uids), ['mewtwo', 'megaA', 'f1', 'f2']);
  assert.deepEqual(Array.from(res.now.held), held);
  assert.deepEqual(Array.from(res.best.uids), ['mewtwo', 'megaA', 'f1', 'f2', 'f3', 'f4']);
  assert.deepEqual([res.now.wins, res.best.wins], [0, 60]);
  const { zone, node, elite } = live.seen[0];
  assert.deepEqual([zone.id, zone.foe, zone.elite, zone.level, node.type, node.id, node.elite, node.where], [71501, 71501, 1, 100, 'static', 71501, 1, 'Raid Méga légendaire']);
  // Since v0.6.245 the game ends a Legendary Mega Raid fight whose step it is not at: on the copy its capture is made
  // and the tiers before this one are beaten, and a win hands nothing out, every tier's reward held as got
  assert.deepEqual([elite[71501].r.t, elite[71501].mc.caught, elite[71501].got], [0, 1, { 1: 'gem', 2: 'gem', 3: 'frame', 4: 'gem', 5: 'gem' }]);
  assert.deepEqual([g.state.elite, g.state.megaRaid], [undefined, undefined]);
  assert.deepEqual(live.banned, []);
  assert.ok(!g.calls.some((c) => c[0] === 'save'));
  assert.equal(g.run('btApply("mraid:71501:2026-12-01:1")'), true);
  assert.deepEqual(Array.from(g.state.eventTeams['zone:71501']), ['mewtwo', 'megaA', 'f1', 'f2', 'f3', 'f4']);
  assert.ok(g.calls.some((c) => c[0] === 'save'));
  // Any day but the raid's it is not listed
  live.week = false;
  assert.equal(g.run('btFights().some((x) => x.kind === "mraid")'), false);
  // Past its Elite V, the ✦ step (the shiny to catch)
  const c = megaGame({ need: () => 230, mons }).g;
  Object.assign(c.ns.LegendZones, { eliteBest: () => 5, chromaStage: () => 2 });
  const fc = c.run('btFights().find((x) => x.kind === "mraid")');
  assert.deepEqual([fc.key, fc.tier, fc.chroma], ['mraid:71501:2026-12-01:c2', 6, 2]);
});
test('battles: the week\'s Legendary Mega Raid sits at its capture step until the Mega is caught; worked out as the Elite I fight it is, with no Ball and nothing written', async () => {
  const mons = [{ uid: 'mewtwo', id: 150, power: 100 }, { uid: 'megaA', id: 70031, power: 90 }, ...fillers()];
  const { g, live } = megaGame({ need: () => 230, mons });
  live.cap = false;
  g.ns.CONFIG.ELITE.CHROMA = { CATCH: 0.01 };
  const f = g.run('btFights().find((x) => x.kind === "mraid")');
  assert.deepEqual([f.key, f.tier, f.chroma], ['mraid:71501:2026-12-01:7', 7, 0]);
  assert.match(rowOf(g, '(x) => x.kind === "mraid"'), /本周传说超级团体战 · 捕获 · 每胜 1% 抓到/);
  const res = await battleOf(g, 'mraid');
  assert.deepEqual(Array.from(res.best.uids), ['mewtwo', 'megaA', 'f1', 'f2', 'f3', 'f4']);
  assert.equal(res.best.wins, 60);
  // No mcap on the copy, so no Ball; the copy at Elite I with its capture made, so the game plays the fight through
  const { zone, node, elite } = live.seen[0];
  assert.deepEqual([zone.elite, zone.mcap, node.elite, elite[71501].r.t, elite[71501].mc.caught], [1, undefined, 1, 0, 1]);
  assert.deepEqual([g.state.elite, g.state.megaRaid], [undefined, undefined]);
  assert.deepEqual(live.banned, []);
  assert.ok(!g.calls.some((c) => c[0] === 'save'));
});
test('battles: a Legendary Mega Raid row worked out once the game no longer holds its week says the raid is not up, without asking the server for the week', async () => {
  const mons = [{ uid: 'mewtwo', id: 150, power: 100 }, { uid: 'megaA', id: 70031, power: 90 }, ...fillers()];
  const { g, live } = megaGame({ need: () => 230, mons });
  live.held = false;
  const res = await battleOf(g, 'mraid');
  assert.equal(res.shut, true);
  assert.deepEqual([live.seen, live.banned], [[], []]);
});
test('battles: on the days between, the next Legendary Mega Raid is listed once the game names it, at the step picked on its card (else the game\'s), and worked out as when it opens, its boss met in the place of an open zone of its region, so that the game never asks its server whose week it is; Apply puts the team in ahead', async () => {
  // Every run asks 230 power: Mewtwo, Mega A and four others get there
  const mons = [{ uid: 'mewtwo', id: 150, power: 100 }, { uid: 'megaA', id: 70031, power: 90 }, ...fillers()];
  const { g, live } = megaGame({ need: () => 230, mons });
  // The raid shut, the next one named, opening in five hours; the game holds no week
  const opens = Date.now() + 5 * HOUR;
  Object.assign(live, { week: false, held: false, next: { week: '2026-12-08', boss: 71501, stage: 5 }, opens });
  const f = g.run('btFights().find((x) => x.kind === "mraid")');
  assert.deepEqual([f.key, f.tier, f.chroma, f.ahead, f.at, f.team], ['mraid:71501:2026-12-08:1:ahead', 1, 0, true, opens, 'zone:71501']);
  // Its card: when the raid opens, then its step; the steps as the game's reward track has them, the game's picked
  const row = rowOf(g, '(x) => x.kind === "mraid"');
  assert.match(words(row), /传说超级团体战 · \S+ \d\d:\d\d 开放 · 精英 I /);
  assert.deepEqual([...row.matchAll(/data-bt-mstep="71501:(\d)"( class="cc-sel")?/g)].map((m) => [+m[1], !!m[2]]), [[7, false], [1, true], [2, false], [3, false], [4, false], [5, false], [6, false]]);
  // Zones of its region: one over, one shut at that hour, one open; and one of another region
  Object.assign(g.ns.LegendZones, { ZONES: [[144, 'kanto'], [716, 'kalos'], [717, 'kalos'], [718, 'kalos']].map(([id, region]) => ({ id, region, zone: `Z${id}`, level: 70 })), over: (id) => id === 716, shut: (id) => id === 717 });
  const res = await battleOf(g, 'mraid');
  assert.deepEqual([res.best.wins, res.when], [60, opens]);
  // The step meeting the boss played in the open zone's place, at the raid's level and step (the game's check, on the
  // raid's day by the run's clock, would ask its server whose week it is), the battle in its own, that clock at the opening
  assert.deepEqual([live.seen[0].zone.id, live.seen[0].zone.level, live.seen[0].zone.elite], [718, 100, 1]);
  assert.deepEqual([live.fought.zone.id, live.fought.zone.elite, live.fought.at], [71501, 1, opens]);
  assert.deepEqual(live.banned, []);
  assert.deepEqual([g.state.elite, g.state.megaRaid], [undefined, undefined]);
  assert.ok(!g.calls.some((c) => c[0] === 'save'));
  assert.equal(g.run('btApply("mraid:71501:2026-12-08:1:ahead")'), true);
  assert.deepEqual(Array.from(g.state.eventTeams['zone:71501']), Array.from(res.best.uids));
  // Its ✦ picked, the shiny caught already: played on a copy with every tier beaten, the capture made, the shiny not caught
  g.state.elite = { 71501: { r: { t: 5 }, mc: { caught: 1 }, cx: { caught: 1 } } };
  g.run('btMegaPick[71501] = 6');
  const fc = g.run('btFights().find((x) => x.kind === "mraid")');
  assert.deepEqual([fc.key, fc.tier, fc.chroma], ['mraid:71501:2026-12-08:c2:ahead', 6, 2]);
  Object.assign(live, { seen: [], fought: null });
  assert.equal((await battleOf(g, 'mraid')).best.wins, 60);
  const copy = live.seen[0].elite[71501];
  assert.deepEqual([copy.r.t, copy.mc.caught, copy.cx, live.fought.zone.elite, live.fought.zone.chroma], [5, 1, null, 5, 2]);
  assert.deepEqual(live.banned, []);
  // On the raid's day, the week held: the step picked, the tiers before it beaten on the copy
  Object.assign(live, { week: true, held: true, next: null, opens: null, seen: [], fought: null });
  g.run('btMegaPick[71501] = 3');
  const fo = g.run('btFights().find((x) => x.kind === "mraid")');
  assert.deepEqual([fo.key, fo.tier, fo.ahead], ['mraid:71501:2026-12-01:3', 3, undefined]);
  await battleOf(g, 'mraid');
  assert.deepEqual([live.seen[0].zone.elite, live.seen[0].elite[71501].r.t, live.fought.zone.elite], [3, 2, 3]);
  // Another boss named next: not listed
  Object.assign(live, { week: false, next: { week: '2026-12-08', boss: 73801, stage: 5 } });
  assert.equal(g.run('btFights().some((x) => x.kind === "mraid")'), false);
});
test('battles: an Elite League is listed at its next tier and played as the game starts it, each member at full level behind their chapter\'s Pokémon Center; one legendary to a team and none the region keeps out; Apply puts the team in the league\'s own', async () => {
  // Every run asks 150 power: Mewtwo with five others gets there; the one from across a link (999) or Lugia as well,
  // which the rules leave out, would get there easier
  const mons = [{ uid: 'link', id: 999, power: 200 }, { uid: 'mewtwo', id: 150, power: 100 }, { uid: 'lugia', id: 249, power: 95 }, ...fillers()];
  const held = ['link', 'mewtwo', 'lugia', 'f1'];
  const g = battleGame({ need: () => 150, mons });
  const G = g.ns.Game, ST = g.ns.STORY;
  const gym = (leader, ids) => ({ kind: 'gym', name: `${leader}'s room`, bg: 'gym', leader, team: ids.map((id) => [id, 60]) });
  ST.CHAPTERS.push({ league: true, reg: 'unova', steps: [{ kind: 'heal', name: 'Center 1', bg: 'town' }, gym('Shauntal', [355, 356])] },
    { league: true, reg: 'unova', steps: [{ kind: 'heal', name: 'Center 2', bg: 'town' }, gym('Iris', [610, 612])] });
  ST.chaptersOf = (reg) => (reg === 'unova' ? [3, 4] : []);
  Object.assign(g.ns.LegendZones, { leagueOpen: (reg) => reg === 'unova' });
  g.ns.CONFIG.ELITE.LEAGUE = { POWER: { 1: 1.5 } };
  G.can = (m, kind, key) => (m.id === 999 && kind === 'region' && key === 'unova' ? 'linked' : null);
  g.state.eventTeams['league:unova'] = [...held];
  const seen = [], step = g.ns.Adventure.step;
  g.ns.Adventure.step = () => { const adv = G.S.adv; if (!seen.length) seen.push(JSON.parse(JSON.stringify({ league: adv.league, nodes: adv.nodes }))); return step(); };
  const f = g.run('btFights().find((x) => x.kind === "league")');
  assert.deepEqual([f.key, f.reg, f.tier, f.team], ['league:unova:1', 'unova', 1, 'league:unova']);
  const res = await battleOf(g, 'league');
  // The game sends the league's team cut by its rules: Lugia over one legendary, then the one the region keeps out
  assert.deepEqual(Array.from(res.now.uids), ['mewtwo', 'f1']);
  assert.deepEqual(Array.from(res.now.held), held);
  assert.deepEqual(Array.from(res.best.uids), ['mewtwo', 'f1', 'f2', 'f3', 'f4', 'f5']);
  assert.deepEqual([res.now.wins, res.best.wins], [0, 60]);
  const { league, nodes } = seen[0];
  assert.deepEqual([league.reg, league.tier], ['unova', 1]);
  assert.deepEqual(nodes.map((n) => [n.type, n.name, n.ch]), [['heal', 'Center 1', 3], ['gym', "Shauntal's room", 3], ['heal', 'Center 2', 4], ['gym', "Iris's room", 4]]);
  assert.deepEqual([nodes[0].bg, nodes[0].fallback], ['pokecenter', 'town']);
  assert.deepEqual([nodes[3].leagueElite, nodes[3].gym.power, nodes[3].gym.badge, nodes[3].team], [1, 1.5, null, [[610, 100], [612, 100]]]);
  assert.ok(!g.calls.some((c) => c[0] === 'save'));
  assert.equal(g.run('btApply("league:unova:1")'), true);
  assert.deepEqual(Array.from(g.state.eventTeams['league:unova']), ['mewtwo', 'f1', 'f2', 'f3', 'f4', 'f5']);
  assert.ok(g.calls.some((c) => c[0] === 'save'));
});

// The daily modes on a fake game. The Pokéblock boss's attack comes from a stand-in for the game's plan, worked out from
// the team in order and the day: later places strike more often, and each of its four steps is a bar of 100. A Candy
// Factory run, started as the game's newRun starts one (once a day, with the mode's own team), has one of its team go
// down a step and reaches a floor set by the team's power and the run's seed. The module reads the run's Pokémon from a
// cache, made anew by a new run and emptied by finish only when there is a run, as the game's. Pokémon with id 999 come
// from across a link, which neither mode lets in.
function dailyGame({ mons, teams = {}, played = false }) {
  let cache = null;
  const own = () => (cache ||= (G.S.candy.run?.mons || []));
  const day = { day: '2026-03-01', boss: 143, taste: 'atk', type: 'fire' }, days = [];
  const STEPS = [{ lv: 50 }, { lv: 70 }, { lv: 85 }, { lv: 100 }];
  const plan = (team, d) => {
    days.push(d?.day);
    const dmg = d ? team.reduce((s, m, i) => s + m.power * (i + 1), 0) : 0, step = Math.min(STEPS.length - 1, Math.floor(dmg / 100));
    return { step, pct: Math.max(0, 1 - (dmg - 100 * step) / 100), dmg, items: { 'taste-spicy': step } };
  };
  const g = game({ more: () => ({
    LegendZones: { ZONES: [], ROAM_ZONES: [], leagueOpen: () => false, leagueBest: () => 0 },
    BlocBoss: { TEAM_KEY: 'bloc', unlocked: () => true, today: () => day, allowed: (m) => m.id !== 999, stepsOf: () => STEPS, plan },
    CandyRun: { TEAM_KEY: 'candy', unlocked: () => true, today: () => day, allowed: (m) => m.id !== 999, poolOf: () => [{ id: 4 }], finish: () => { if (G.S.candy.run) { G.S.candy.run = null; cache = null; } } },
  }) });
  const G = g.ns.Game, getMon = (u) => G.S.mons.find((m) => m.uid === u);
  let dice = null;
  Object.assign(G, {
    sandbox: (state, fn) => { const real = G.S; G.S = state; try { return fn(); } finally { G.S = real; } },
    awayDice: (seed) => ({ seed: +String(seed).split('|').pop() }), setDice: (d) => { dice = d; }, setClock: (t) => { g.clock = t; },
    getMon, allMons: () => [...G.S.mons], underMons: () => [], isLegend: () => false, speciesOf: (m) => m && `sp:${m.id}`,
    // As the game's: every Mega (an id from 70000) one being, so a team holds one Mega
    beingOf: (m) => m && (m.id >= 70000 ? 'mega' : `mon:${m.id}`), holdsOne: (list, m) => list.some((u) => G.beingOf(getMon(u)) === G.beingOf(m)),
    eventTeam: (key) => (G.S.eventTeams[key] ||= []),
  });
  Object.assign(g.ns.Adventure, {
    ensure: () => G.S.adv, counterParts: (m) => ({ value: m.power, dot: 0, para: 0 }),
    startTower: (_ignore, kind, from) => {
      const S = G.S;
      if (kind !== 'candy' || S.candy?.run || S.candy?.played === day.day) return false;
      S.candy = { ...S.candy, played: day.day, run: { floor: from, team: [...S.eventTeams.candy], mons: S.eventTeams.candy.map((u) => ({ id: getMon(u).id, hp: 1 })) } };
      cache = null;
      S.adv.tower = { kind };
      return true;
    },
    step: () => {
      const S = G.S, power = S.candy.run.team.reduce((s, u) => s + (getMon(u)?.power || 0), 0);
      const up = own().find((m) => m.hp > 0);
      if (up) { up.hp = 0; return [{ type: 'enemyKo' }]; }
      S.adv.tower = null;
      g.ns.CandyRun.finish();
      return [{ type: 'towerEnd', floor: Math.floor(power / 10) + (dice.seed % 3) }];
    },
  });
  Object.assign(g.ns.CONFIG, { TEAM_SIZE: 6, BLOC_BOSS: { TEAM: 10 }, CANDY_RUN: { TEAM: 6 } });
  g.state.mons.push(...mons);
  g.state.team = [];
  g.state.eventTeams = teams;
  g.state.candy = { played: played ? day.day : null, run: null, best: 0 };
  return { ...g, days };
}
test('battles: the Pokéblock boss is worked out exactly from today\'s boss, the best team found with its order, which Apply keeps', async () => {
  // Ten that may go, the strongest striking last does most; the strongest of all comes from across a link
  const mons = [...Array.from({ length: 10 }, (_, i) => ({ uid: `b${i + 1}`, id: 101 + i, power: i + 1 })), { uid: 'x', id: 999, power: 50 }];
  const g = dailyGame({ mons, teams: { bloc: ['b1', 'b2', 'b3', 'b4', 'b5'] } });
  const res = await battleOf(g, 'bloc');
  assert.deepEqual(Array.from(res.best.uids), ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9', 'b10']);
  assert.deepEqual([res.best.step, Math.round(100 * res.best.pct), res.now.step, Math.round(100 * res.now.pct)], [3, 15, 0, 45]);
  assert.ok(g.days.length && g.days.every((d) => d === '2026-03-01'));
  assert.equal(g.run('btApply("bloc:2026-03-01")'), true);
  assert.deepEqual(Array.from(g.state.eventTeams.bloc), Array.from(res.best.uids));
});
test('battles: a Pokéblock boss team never pairs two Pokémon the game keeps apart, as Reshiram and White Kyurem', async () => {
  // Ten that may go, and Reshiram and White Kyurem far stronger: a team of both would do most, but the game keeps them
  // apart (CONFIG.TEAM_APART, which its holdsOne asks), so the best holds Reshiram, the stronger, which Apply keeps
  const mons = [...Array.from({ length: 10 }, (_, i) => ({ uid: `b${i + 1}`, id: 101 + i, power: i + 1 })), { uid: 'res', id: 643, power: 40 }, { uid: 'kyw', id: 64602, power: 30 }];
  const g = dailyGame({ mons });
  const G = g.ns.Game, apart = [[643, [64602]], [644, [64601]]], being = G.holdsOne;
  G.teamApart = (a, b) => !!a && !!b && apart.some(([x, ys]) => (a.id === x && ys.includes(b.id)) || (b.id === x && ys.includes(a.id)));
  G.holdsOne = (list, m) => being(list, m) || list.some((u) => G.teamApart(m, G.getMon(u)));
  const res = await battleOf(g, 'bloc'), uids = Array.from(res.best.uids);
  assert.deepEqual([uids.length, uids.includes('res'), uids.includes('kyw')], [10, true, false]);
  assert.equal(g.run('btApply("bloc:2026-03-01")'), true);
  assert.deepEqual(Array.from(g.state.eventTeams.bloc), uids);
});
test('battles: Candy Factory runs start fresh from floor 1 even after today\'s, teams ranked by the floor reached; Apply waits while a run is under way', async () => {
  // Eight that may go, 10 to 80 power, and a far stronger one from across a link; a run gets a floor per 10 power, and
  // 0 to 2 more by its seed
  const mons = [...Array.from({ length: 8 }, (_, i) => ({ uid: `c${i + 1}`, id: 201 + i, power: 10 * (i + 1) })), { uid: 'x', id: 999, power: 500 }];
  const g = dailyGame({ mons, teams: { candy: ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'] }, played: true });
  const res = await battleOf(g, 'candy');
  assert.deepEqual(Array.from(res.best.uids).sort(), ['c3', 'c4', 'c5', 'c6', 'c7', 'c8']);
  assert.deepEqual([res.now.floor, res.now.top, res.best.floor, res.best.top, res.best.n], [22, 23, 34, 35, 12]);
  assert.deepEqual([g.state.candy.played, g.state.candy.run], ['2026-03-01', null]);
  g.state.candy.run = { floor: 5 };
  assert.equal(g.run('btApply("candy:2026-03-01")'), false);
  assert.deepEqual(Array.from(g.state.eventTeams.candy), ['c1', 'c2', 'c3', 'c4', 'c5', 'c6']);
  g.state.candy.run = null;
  assert.equal(g.run('btApply("candy:2026-03-01")'), true);
  assert.deepEqual(Array.from(g.state.eventTeams.candy), Array.from(res.best.uids));
});
test('battles: the Candy Factory\'s port playing as the game does stays on, each part of a run checked read from its own run; one playing apart is turned off and the floors shown stay the game\'s', async () => {
  const search = async (port) => {
    const mons = Array.from({ length: 6 }, (_, i) => ({ uid: `c${i + 1}`, id: 201 + i, power: 10 * (i + 1) }));
    const g = dailyGame({ mons, teams: { candy: mons.map((m) => m.uid) } });
    if (port) g.run(`btEng = { tower: (adv, max) => {
      let steps = 0, end = null;
      while (!end && adv.tower && steps < max) { end = (NS.Adventure.step() || []).find((e) => e.type === 'towerEnd') || null; steps++; ${port} }
      return { end, steps, ties: 0 };
    } }`);
    const res = await battleOf(g, 'candy');
    return [res.now.floor, res.now.top, res.now.n, port ? g.run('btTrialEng.candy.on') : null];
  };
  assert.deepEqual(await search(null), [22, 23, 12, null]);
  assert.deepEqual(await search('/* as the game */'), [22, 23, 12, true]);
  assert.deepEqual(await search('if (end) end.floor += 5;'), [22, 23, 12, false]);
});
test('battles: a Candy Factory team in place short of a full one is offered full, even when the one more adds no floor', async () => {
  // Five strong ones in place and a weak one whose power adds no floor to theirs: the five alone get as far
  const mons = [...Array.from({ length: 5 }, (_, i) => ({ uid: `a${i + 1}`, id: 301 + i, power: 100 })), { uid: 'w', id: 310, power: 5 }];
  const g = dailyGame({ mons, teams: { candy: ['a1', 'a2', 'a3', 'a4', 'a5'] } });
  const res = await battleOf(g, 'candy');
  assert.deepEqual(Array.from(res.now.uids), ['a1', 'a2', 'a3', 'a4', 'a5']);
  assert.deepEqual(Array.from(res.best.uids), ['a1', 'a2', 'a3', 'a4', 'a5', 'w']);
});
test('battles: a Candy Factory team holds one Mega, as every team picker of the game keeps it to', async () => {
  // Two Megas far stronger than the rest: a team of both would get furthest, but the game keeps one Mega a team
  const mons = [...Array.from({ length: 6 }, (_, i) => ({ uid: `c${i + 1}`, id: 201 + i, power: 10 * (i + 1) })), { uid: 'm1', id: 70001, power: 300 }, { uid: 'm2', id: 70002, power: 290 }];
  const res = await battleOf(dailyGame({ mons }), 'candy');
  assert.deepEqual(Array.from(res.best.uids).sort(), ['c2', 'c3', 'c4', 'c5', 'c6', 'm1']);
});
test('battles: a daily mode is played for the day once its plays a day are used, one more for each region of its MORE whose League is won', () => {
  const g = dailyGame({ mons: fillers(), played: true });
  Object.assign(g.ns.CONFIG.CANDY_RUN, { MORE: ['kalos'] });
  Object.assign(g.ns.CONFIG.BLOC_BOSS, { MORE: ['kalos'] });
  const runs = (kind) => { const f = g.run(`btFights().find((x) => x.kind === "${kind}")`); return [f.runs, f.per, f.played]; };
  g.run('globalThis.itemSrc = () => ""');
  // Kalos not won: one a day, played already
  g.ns.Game.regionDone = () => false;
  assert.deepEqual(runs('candy'), [1, 1, true]);
  // Kalos won: two a day; the record of a day played without a count is one play
  g.ns.Game.regionDone = (r) => r === 'kalos';
  assert.deepEqual(runs('candy'), [1, 2, false]);
  assert.match(rowOf(g, '(x) => x.kind === "candy"'), /今天已打 1 \/ 2 次/);
  g.state.candy.runs = 2;
  assert.deepEqual(runs('candy'), [2, 2, true]);
  assert.match(rowOf(g, '(x) => x.kind === "candy"'), /今天已打过/);
  // The Pokéblock boss: not played today, then once, then an earlier day's record
  assert.deepEqual(runs('bloc'), [0, 2, false]);
  g.state.bloc = { played: '2026-03-01', runs: 1 };
  assert.deepEqual(runs('bloc'), [1, 2, false]);
  g.state.bloc = { played: '2026-02-28', runs: 2 };
  assert.deepEqual(runs('bloc'), [0, 2, false]);
});

// The Battle Tower on a fake game, kept as the game's Tower module keeps it: this week's run in the save, and a cache of
// the run's Pokémon, read from the run the first time and emptied only by finish. A run starts as the game's starts it
// (newRun): the one under way, else a fresh one from floor 1 with the whole box, copies holding the bans their Pokémon
// hold. On every second floor the first Pokémon standing goes down; with none left the run ends, 0 to 2 floors further
// by its seed, and banFloors more for each copy holding tackle banned. Clearing a tenth floor above the week's record
// posts it to the news feed, as the game does. mods: more of the game's modules.
function towerGame({ mons, run = null, hold = false, banFloors = 0, mods = {} }) {
  const week = '2026-11-30', posts = [];
  let cache = null;
  const g = game({ more: () => ({
    LegendZones: { ZONES: [], ROAM_ZONES: [], leagueOpen: () => false, leagueBest: () => 0 },
    News: { share: (x) => posts.push(x) },
    Tower: {
      weekKey: () => week,
      finish: () => { const S = g.ns.Game.S; S.tower ||= { best: null, run: null }; S.tower.run = null; cache = null; },
      left: () => [...own().values()].filter((m) => m.hp > 0).length,
      newRun: () => {
        const S = g.ns.Game.S;
        cache = null;
        return (S.tower.run = { week, floor: 1, mons: S.mons.map((m) => ({ uid: `t:${m.uid}`, src: m.uid, id: m.id, level: m.level, hp: 1, ...(m.ban?.length ? { ban: [...m.ban] } : {}) })) });
      },
    },
    ...mods,
  }) });
  const G = g.ns.Game, own = () => (cache ||= new Map((G.S.tower?.run?.mons || []).map((m) => [m.uid, m])));
  let dice = null;
  Object.assign(G, {
    sandbox: (state, fn) => { const real = G.S; G.S = state; try { return fn(); } finally { G.S = real; } },
    awayDice: (seed) => ({ seed: +String(seed).split('|').pop() }), setDice: (d) => { dice = d; }, setClock: (t) => { g.clock = t; }, regionDone: (k) => k === 'hoenn',
  });
  Object.assign(g.ns.Adventure, {
    ensure: () => G.S.adv,
    startTower: (_ignore, kind) => {
      const S = G.S;
      if (kind !== 'tower' || hold) return false;
      S.tower.run ||= g.ns.Tower.newRun();
      S.adv.tower = { kind };
      return true;
    },
    step: () => {
      const S = G.S, run = S.tower.run, up = [...own().values()].filter((m) => m.hp > 0);
      if (!up.length) {
        const floor = run.floor - 1 + (dice.seed % 3) + banFloors * run.mons.filter((m) => (m.ban || []).includes('tackle')).length;
        S.adv.tower = null;
        g.ns.Tower.finish();
        return [{ type: 'towerEnd', kind: 'tower', floor }];
      }
      if (run.floor % 2 === 0) up[0].hp = 0;
      const record = S.tower.best?.week === week ? S.tower.best.floor : 0;
      if (run.floor % 10 === 0 && run.floor > record) g.ns.News.share({ k: 'tower', n: run.floor });
      if (run.floor > record) S.tower.best = { week, floor: run.floor, ms: 0 };
      run.floor++;
      return [{ type: 'towerFloor', kind: 'tower', floor: run.floor - 1 }];
    },
  });
  g.state.mons.push(...mons);
  g.state.tower = { best: null, run };
  return { ...g, posts };
}
const towerMons = (n) => Array.from({ length: n }, (_, i) => ({ uid: `m${i + 1}`, id: 301 + i }));
test('battles: the Battle Tower is played fresh from floor 1 and on from the run under way; the save, its run and the news feed stay as they were', async () => {
  // Six in the box: a fresh run is down to none on floor 12 and ends 0 to 2 floors on. The run under way stands on
  // floor 5 with one left, which the game has read into its cache
  const mons = towerMons(6);
  const g = towerGame({ mons, run: { week: '2026-11-30', floor: 5, mons: mons.map((m, i) => ({ uid: `t:${m.uid}`, id: m.id, hp: i ? 0 : 1 })) } });
  assert.equal(g.ns.Tower.left(), 1);
  const before = JSON.stringify(g.state.tower);
  const res = await battleOf(g, 'tower');
  assert.deepEqual([res.fresh.floor, res.fresh.lo, res.fresh.hi, res.fresh.from, res.fresh.left], [13, 12, 14, 1, 6]);
  assert.deepEqual([res.cont.floor, res.cont.lo, res.cont.hi, res.cont.from, res.cont.left], [7, 6, 8, 5, 1]);
  assert.equal(JSON.stringify(g.state.tower), before);
  assert.equal(g.ns.Tower.left(), 1);
  assert.deepEqual(g.posts, []);
});
test('battles: a Battle Tower run of an earlier week is not under way; a Tower the game will not start says so', async () => {
  const old = await battleOf(towerGame({ mons: towerMons(2), run: { week: '2026-11-23', floor: 9, mons: [] } }), 'tower');
  assert.deepEqual([old.fresh.from, old.fresh.left, old.cont], [1, 2, null]);
  const held = await battleOf(towerGame({ mons: towerMons(2), hold: true }), 'tower');
  assert.equal(held.closed, true);
});
// The Battle Tower's runs in the battle port (btEngine().tower) are held to the game's steps: the first runs of a page,
// and one in BT_ENG_EVERY after, are played both ways and the game's run taken, so a port that ends a run apart from
// the game's, or fails, is turned off before its floors can reach what is shown.
test("battles: the Battle Tower's port is held to the game's steps, so one that ends runs apart from them, or fails, is turned off and the floors shown stay the game's", async () => {
  const search = async (port) => {
    const mons = towerMons(6);
    const g = towerGame({ mons, run: { week: '2026-11-30', floor: 5, mons: mons.map((m, i) => ({ uid: `t:${m.uid}`, id: m.id, hp: i ? 0 : 1 })) } });
    if (port) g.run(`btEng = { tower: ${port} }`);
    const res = await battleOf(g, 'tower');
    return { shown: JSON.stringify([res.fresh, res.cont].map((x) => [x.floor, x.lo, x.hi, x.from, x.left])), on: g.run('btTrialEng.tower.on') };
  };
  // A port playing the game's steps, its end reported some floors higher
  const plays = (more) => `(adv, max) => {
    let steps = 0, end = null;
    while (!end && adv.tower && steps < max) { end = (NS.Adventure.step() || []).find((e) => e.type === 'towerEnd') || null; steps++; }
    return { end: end && { ...end, floor: end.floor + ${more} }, steps, ties: 0 };
  }`;
  const game = await search(null);
  assert.equal(game.shown, JSON.stringify([[13, 12, 14, 1, 6], [7, 6, 8, 5, 1]]));
  assert.deepEqual(await search(plays(0)), { shown: game.shown, on: true });
  assert.deepEqual(await search(plays(5)), { shown: game.shown, on: false });
  assert.deepEqual(await search('() => { throw new Error("port"); }'), { shown: game.shown, on: false });
});
test('battles: a part of a Battle Tower run the game plays another way once, and then as its port does, does not turn the port off', async () => {
  // The first of its own steps the game plays on a run takes one Pokémon more down
  const g = towerGame({ mons: towerMons(6) });
  let odd = 1, inPort = false;
  const step = g.ns.Adventure.step;
  g.run('globalThis').portIn = (v) => { inPort = v; };
  g.ns.Adventure.step = () => { const ev = step(); if (!inPort && odd) { odd--; g.ns.Game.S.tower.run.mons[5].hp = 0; } return ev; };
  g.run(`btEng = { tower: (adv, max) => {
    let steps = 0, end = null;
    portIn(true);
    while (!end && adv.tower && steps < max) { end = (NS.Adventure.step() || []).find((e) => e.type === 'towerEnd') || null; steps++; }
    portIn(false);
    return { end, steps, ties: 0 };
  } }`);
  const res = await battleOf(g, 'tower');
  assert.deepEqual([res.fresh.floor, g.run('btTrialEng.tower.on'), g.run('faults.length'), odd], [13, true, 0, 0]);
});
test("battles: a Battle Tower port playing apart from the game only deep in a run, past a speed tie, is found out by the part of a run checked there", async () => {
  // 60 in the box: a run is some 120 steps. The port ties on its first step and, from floor 90 on, leaves one standing
  // that the game has down
  const search = async (from) => {
    const g = towerGame({ mons: towerMons(60) });
    g.run(`btEng = { tower: (adv, max) => {
      let steps = 0, end = null, ties = 0;
      while (!end && adv.tower && steps < max) {
        const run = NS.Game.S.tower.run;
        if (run.floor === 1) ties++;
        end = (NS.Adventure.step() || []).find((e) => e.type === 'towerEnd') || null; steps++;
        if (!end && run.floor === ${from}) run.mons[59].hp = 0;
      }
      return { end, steps, ties };
    } }`);
    const res = await battleOf(g, 'tower');
    return [res.fresh.floor, res.fresh.lo, res.fresh.hi, g.run('btTrialEng.tower.on')];
  };
  assert.deepEqual(await search(0), [121, 120, 122, true]);
  assert.deepEqual(await search(90), [121, 120, 122, false]);
});
test('battles: the Battle Tower\'s week ending while it is worked out ends the search, and its port stays on', async () => {
  const g = towerGame({ mons: towerMons(6) });
  g.run(`btEng = { tower: (adv, max) => {
    let steps = 0, end = null;
    while (!end && adv.tower && steps < max) { end = (NS.Adventure.step() || []).find((e) => e.type === 'towerEnd') || null; steps++; }
    return { end, steps, ties: 0 };
  } }`);
  // The new week starts some looks into the search
  const weekKey = g.ns.Tower.weekKey;
  let looks = 0, failed = null;
  g.ns.Tower.weekKey = () => (++looks > 10 ? '2026-12-07' : weekKey());
  g.run('(() => { const f = btFights().find((x) => x.kind === "tower"); return btSearchOf(f)(f, { runs: 0, stop: false }); })()').catch((e) => { failed = e; });
  for (let i = 0; i < 2000 && !failed; i++) {
    await new Promise((resolve) => setImmediate(resolve));
    for (const [id, t] of [...g.timers]) { g.timers.delete(id); t.fn(); }
  }
  assert.ok(failed?.over);
  assert.equal(g.run('btTrialEng.tower.on'), true);
});
test('battles: while a Battle Tower run waits its turn, the game\'s dice and clock are its own again and its module reads the live run', async () => {
  const mons = towerMons(6);
  const g = towerGame({ mons, run: { week: '2026-11-30', floor: 5, mons: mons.map((m, i) => ({ uid: `t:${m.uid}`, id: m.id, hp: i ? 0 : 1 })) } });
  let dice = null, seen = 0, t = Date.now();
  const setDice = g.ns.Game.setDice, live = g.state.tower.run;
  g.ns.Game.setDice = (d) => { dice = d; setDice(d); };
  // Every look at the clock is 40 ms on, so each step is a piece of its own
  g.run('globalThis.Date = class extends Date { static now() { return globalThis.lookAt(); } }');
  g.run('globalThis').lookAt = () => (t += 40);
  let res = null;
  g.run('(() => { const f = btFights().find((x) => x.kind === "tower"); return btTowerSearch(f, { runs: 0, stop: false }); })()').then((r) => { res = r; });
  for (let i = 0; i < 5000 && !res; i++) {
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual([dice, g.clock ?? null, g.ns.Tower.left(), g.state.tower.run === live, live.floor], [null, null, 1, true, 5]);
    for (const [id, timer] of [...g.timers]) { g.timers.delete(id); timer.fn(); seen++; }
  }
  assert.ok(seen > 50, 'in pieces');
  assert.deepEqual([res.fresh.lo, res.fresh.hi, res.cont.lo, res.cont.hi], [12, 14, 6, 8]);
});
// The Battle Tower's bans on the fake game (towerGame, each copy holding tackle banned taking a run banFloors on):
// Seviper (rank 0, level 100) hits with tackle or sludge bomb, which poisons 30% of the time, and has glare banned
// already; Zangoose (rank 0) knows tackle only; Swellow ranks V; Taillow is under the level of the Tower's top floors
function towerBanGame(banFloors = 2) {
  const status = { MOVES: { 'sludge-bomb': ['poison', 30], toxic: ['poison', 90], glare: ['paralysis', 100] }, capOf: (k) => (k === 'sludge-bomb' ? 30 : 75) };
  const g = towerGame({ banFloors, mods: { STATUS: status }, mons: [
    { uid: 'swe', id: 277, level: 100, rank: 5 }, { uid: 'sev', id: 336, level: 100, ban: ['glare'] },
    { uid: 'zan', id: 335, level: 100 }, { uid: 'tai', id: 276, level: 50 },
  ] });
  const moves = { 277: ['aerial-ace', 'toxic'], 336: ['tackle', 'glare', 'sludge-bomb'], 335: ['tackle'], 276: ['tackle', 'sludge-bomb'] };
  const power = { tackle: 40, 'sludge-bomb': 90, 'aerial-ace': 60 };
  Object.assign(g.ns.Game, {
    rankOf: (m) => m.rank || 0, learnAllOf: (m) => (moves[m.id] || []).map((k) => [1, k]), movePower: (k) => power[k] || 0,
    getMon: (u) => g.ns.Game.S.mons.find((m) => m.uid === u) || null,
  });
  g.ns.CONFIG.TOWER = { MARGIN: 10, LEVEL_MAX: 100 };
  return g;
}
const towerRunOf = (g) => ({ week: '2026-11-30', floor: 5, mons: g.state.mons.map((m) => ({ uid: `t:${m.uid}`, src: m.uid, id: m.id, hp: 1, ...(m.ban ? { ban: [...m.ban] } : {}) })) });
test('battles: with no Battle Tower run under way, its weaker Pokémon at its top level cut their damaging moves to those that burn or poison, offered when the same runs go a floor higher; set marked for the Tower, they are put back for the runs without them, and Put back stays offered once a run holds them', async () => {
  const g = towerBanGame(), key = 'tower:2026-11-30', sev = () => g.state.mons.find((m) => m.uid === 'sev');
  const row = () => rowOf(g, '(x) => x.kind === "tower"');
  const res = await battleOf(g, 'tower');
  assert.deepEqual([res.fresh.n, res.fresh.floor, res.ban.n, res.ban.floor, res.ban.lo, res.ban.hi], [30, 9, 30, 11, 10, 12]);
  assert.deepEqual(JSON.parse(JSON.stringify(res.ban.bans)), { sev: { ban: ['glare', 'tackle'], cut: ['tackle'], k: 'd', keep: ['sludge-bomb'] } });
  assert.ok(row().includes(`data-tw-ban="${key}"`) && row().includes('1 只等阶 II 及以下的') && row().includes('新的一局开始前'));
  // Apply bans: set and saved, marked for the Tower; then Put back offered
  const saves = g.calls.length;
  assert.equal(g.run(`btTowerBan("${key}")`), true);
  assert.deepEqual(Array.from(sev().ban), ['glare', 'tackle']);
  assert.equal(g.run('banSet.sev.tw'), true);
  assert.ok(g.calls.slice(saves).some((c) => c[0] === 'save'));
  assert.ok(row().includes('data-bt-unban="sev"') && !row().includes('data-tw-ban'));
  // Worked out again: fresh runs play the box without them, which show as set
  const again = await battleOf(g, 'tower');
  assert.deepEqual([again.fresh.floor, again.ban.floor], [9, 11]);
  assert.ok(row().includes('data-bt-unban="sev"') && !row().includes('data-tw-ban'));
  // A run under way holds them: the page reloaded, Put back is offered saying so; worked out, none are tried
  g.state.tower.run = towerRunOf(g);
  g.run(`delete btRes["${key}"]; banSet = banSetOf(store.get("banSet", {}))`);
  assert.ok(row().includes('data-bt-unban="sev"') && row().includes('这一局已按禁用开始'));
  const under = await battleOf(g, 'tower');
  assert.ok(under.cont && !('ban' in under));
  assert.ok(row().includes('data-bt-unban="sev"') && !row().includes('data-tw-ban'));
  g.run('banUndo(["sev"])');
  assert.deepEqual(Array.from(sev().ban), ['glare']);
  assert.ok(!row().includes('data-bt-unban'));
});
test('battles: Battle Tower bans going less than a floor higher on the same runs are not offered; worked out before a run started, or before bans changed by hand, Apply bans sets none and says to work it out again', async () => {
  const none = await battleOf(towerBanGame(0), 'tower');
  assert.deepEqual([none.fresh.n, none.ban], [30, null]);
  const g = towerBanGame(), key = 'tower:2026-11-30', sev = () => g.state.mons.find((m) => m.uid === 'sev');
  await battleOf(g, 'tower');
  g.state.tower.run = towerRunOf(g);
  assert.equal(g.run(`btTowerBan("${key}")`), false);
  assert.deepEqual(Array.from(sev().ban), ['glare']);
  assert.ok(rowOf(g, '(x) => x.kind === "tower"').includes('开始了新的一局，或手动改过禁用'));
  g.state.tower.run = null;
  g.run(`btRes["${key}"].stale = false`);
  sev().ban = ['tackle'];
  assert.equal(g.run(`btTowerBan("${key}")`), false);
  assert.deepEqual(Array.from(sev().ban), ['tackle']);
});

// Today's raid on a fake game, kept as the game's Raids module keeps it: its record in the save, which its getters set
// up (they count each read there) and in which they draw a region's trainers at random when it has none. What your
// friends lend comes from the friends list the game has loaded, the accepted ones only (uid f:friend:n), asked for in
// the save too (counted); one used today, or of a region whose League you have not won (far), cannot be borrowed. A raid
// starts as the game's starts it: two of yours from the raid's team, the first legendary alone, with the borrowed in it
// (four at most) and the trainers' in the places left made into allies, the borrowed used up for the day and out of
// every team, new trainers drawn, the event written; a team of more than those places, which the game's picker never
// makes, fails. From the next step the team deals its power to the boss each turn, a borrowed one its power times its
// friendship's bonus; the boss falls when its health (400 to 600 by the run's seed) runs out, and the team after 4
// turns. At the fall the game throws its ball: any catch rate left catches the boss and posts it to the news feed; then
// it records the throw, which has its Raids page redrawn. A boss that cannot be caught (nocatch, as the game marks a
// chapter's boss) leaves calm instead: no ball, nothing recorded. As in the game, a sandbox opens no other.
function raidGame({ mons, held, friends = [], raids, used = [], more = {} }) {
  const date = '2026-12-06', posts = [], emits = [], teamKey = (r) => `raid:${r}`;
  const g = game({ more: () => ({
    ...more,
    LegendZones: { ZONES: [], ROAM_ZONES: [], leagueOpen: () => false, leagueBest: () => 0 },
    News: { share: (x) => posts.push(x) },
    Cloud: { friends: { list: friends } },
    FriendGifts: { bonus: (pts) => (pts >= 80 ? 1.15 : 1) },
    FriendLend: {
      isCopy: (u) => String(u).startsWith('f:'), friendOf: (u) => accepted().find((x) => x.uid === u) || null, total: (x) => x?.pts || 0,
      offers: () => { G.S.fl.reads = (G.S.fl.reads || 0) + 1; return lends(); }, lock: (m) => (m.far ? 'far' : G.S.fl.used[m.uid] ? 'used' : null),
    },
    Raids: {
      dateKey: () => date, ready: () => true, regions: () => (rec(), [{ key: 'kanto' }]), bossOn: () => 6, teamKey,
      done: (r) => !!rec().done[r], tried: () => 0, pity: () => 0, emit: () => emits.push(g.ns.Game.S === g.state),
      mine: (r) => { let n = 0; return G.eventTeam(teamKey(r)).filter((u) => !FL.isCopy(u) && !(G.isLegend(getMon(u).id) && n++)); },
      lentOf: (r) => G.eventTeam(teamKey(r)).filter((u) => FL.isCopy(u) && !FL.lock(getMon(u))).slice(0, 4),
      lentGroups: (r) => {
        const out = [];
        for (const u of RD.lentOf(r)) {
          const { lent, ...m } = getMon(u), who = FL.friendOf(lent.from), key = `f-${lent.from}`, k = g.ns.FriendGifts.bonus(FL.total(who));
          if (!out.some((x) => x.key === key)) out.push({ key, name: who?.name || lent.name, friend: true, mons: [] });
          const { name, mons } = out.find((x) => x.key === key);
          mons.push({ ...m, uid: `rl-${key}-${mons.length}`, bot: true, owner: name, copy: u, ...(k > 1 ? { statMult: k } : {}) });
        }
        let room = 4 - out.reduce((s, x) => s + x.mons.length, 0);
        for (const b of bots(r)) { if (room <= 0) break; const mons = b.mons.slice(0, room); room -= mons.length; out.push({ key: b.key, name: b.name, mons }); }
        return out;
      },
    },
  }) });
  const G = g.ns.Game, FL = g.ns.FriendLend, RD = g.ns.Raids, accepted = () => g.ns.Cloud.friends.list.filter((x) => x.status === 'accepted');
  const raidPower = (m) => m.power * (m.statMult || 1) * (m.shiny ? 1 + (m.sb ?? 10) / 100 : 1);
  const lends = () => accepted().flatMap((x) => x.lend.map((m, i) => ({ ...m, uid: `f:${x.uid}:${i}`, level: 100, lent: { from: x.uid, name: x.name, u: String(i) } })));
  const getMon = (u) => (FL.isCopy(u) ? G.S.fl.copies[u] || lends().find((m) => m.uid === u) : G.S.mons.find((m) => m.uid === u)) || null;
  const rec = () => { const R = (G.S.raids ||= { done: {}, pick: {}, bots: {}, botsV: 3, allies: [] }); R.reads = (R.reads || 0) + 1; return R; };
  const draw = (r) => (rec().bots[r] = Array.from({ length: 6 }, (_, i) => ({ key: `bot-new${i}`, name: `New ${i}`, mons: [0, 1].map((k) => ({ uid: `bot-new${i}-${k}`, id: 40 + 2 * i + k, power: 1 })) })));
  const bots = (r) => ((rec().bots[r]?.length || 0) < 6 ? draw(r) : rec().bots[r]);
  let dice = null, clock = null, inside = false;
  Object.assign(G, {
    sandbox: (state, fn) => { if (inside) throw new Error('sandbox'); const real = G.S; G.S = state; inside = true; try { return fn(); } finally { G.S = real; inside = false; } },
    awayDice: (seed) => ({ seed: +String(seed).split('|').pop() }), setDice: (d) => { dice = d; }, setClock: (t) => { clock = t; }, maxHp: (e) => e.max,
    getMon, allMons: () => [...G.S.mons], underMons: () => [], isLegend: (id) => id >= 140 && id < 150, beingOf: (m) => m && (m.mega ? 'mega' : `mon:${m.id}`),
    holdsOne: (list, m) => list.some((u) => G.beingOf(getMon(u)) === G.beingOf(m)),
    eventTeam: (key) => { const list = (G.S.eventTeams[key] ||= []); for (let i = list.length - 1; i >= 0; i--) if (!getMon(list[i])) list.splice(i, 1); return list; },
  });
  Object.assign(g.ns.Adventure, {
    ensure: () => G.S.adv, counterParts: (m) => ({ value: raidPower(m), dot: 0, para: 0 }),
    startRaid: (r) => {
      const S = G.S, R = rec(), lent = G.eventTeam(teamKey(r)).filter(FL.isCopy).length;
      if (lent > 4 || G.eventTeam(teamKey(r)).length - lent > 2) throw new Error('more than the raid takes');
      if (R.done[r] || !RD.mine(r).length) return false;
      R.allies = RD.lentGroups(r).flatMap((x) => x.mons.map((m) => ({ ...m })));
      for (const m of R.allies) if (m.copy) { S.fl.used[m.copy] = 1; for (const t of Object.values(S.eventTeams)) if (t.includes(m.copy)) t.splice(t.indexOf(m.copy), 1); delete m.copy; }
      draw(r);
      Object.assign(S.adv, { event: { raid: true, reg: r, date }, nodes: [{ type: 'static', raid: true, rate: 2.55 }], node: 0, battle: null });
      return true;
    },
    step: () => {
      const S = G.S, adv = S.adv, hp = 400 + 100 * (dice.seed % 3);
      if (!adv.battle) { const n = adv.nodes[0]; adv.battle = { turn: 0, rate: n.rate, enemies: [{ hp, max: hp, nocatch: !!n.nocatch }] }; return [{ type: 'battleStart' }]; }
      const b = adv.battle, power = [...RD.mine(adv.event.reg).slice(0, 2).map(getMon), ...rec().allies].reduce((s, m) => s + raidPower(m), 0);
      b.turn++;
      b.enemies[0].hp -= power;
      if (b.enemies[0].hp <= 0) {
        adv.battle = null;
        if (b.enemies[0].nocatch) return [{ type: 'fled', enemy: b.enemies[0], calm: true }];
        const caught = b.rate > 0;
        if (caught) { rec().done[adv.event.reg] = 1; g.ns.News.share({ k: 'raid' }); }
        g.ns.Raids.emit();
        return [{ type: caught ? 'capture' : 'raidMiss', success: caught }, { type: 'victory' }];
      }
      if (b.turn >= 4) { adv.battle = null; return [{ type: 'defeat', raid: true }]; }
      return [{ type: 'turn' }];
    },
  });
  Object.assign(g.ns.CONFIG, { TEAM_SIZE: 6, RAID: { UNLOCK: 'Maître', MINE: 2, ALLIES: 2, LENT: 4, LEGENDS: 1, BOTS: 6, PITY: 150, LEVEL: 100 } });
  g.state.adv.badges.push('Maître');
  g.state.mons.push(...mons);
  g.state.team = [];
  g.state.eventTeams = { 'raid:kanto': held };
  g.state.fl = { copies: {}, used: Object.fromEntries(used.map((u) => [u, 1])) };
  if (raids) g.state.raids = raids;
  return { ...g, posts, emits, clock: () => clock };
}
// What a friend lends, by power, of species id and on; and a raid's record with its six trainers drawn, two Pokémon each,
// as strong as given, else 10
const lender = (uid, name, id, powers, more = {}) => ({ uid, name, status: 'accepted', lend: powers.map((power, i) => ({ id: id + i, power })), ...more });
const raidRec = (...powers) => ({ done: {}, pick: {}, botsV: 3, botsBoss: { kanto: 6 }, allies: [], bots: { kanto: [0, 1, 2, 3, 4, 5].map((i) => ({
  key: `bot-${i}`, name: `Trainer ${i + 1}`, mons: [0, 1].map((k) => ({ uid: `bot-${i}-${k}`, id: 40 + 2 * i + k, power: powers[i] || 10 })),
})) } });
const lentIn = (uids) => Array.from(uids).filter((u) => u.startsWith('f:')).sort(), RAID_ROW = '(x) => x.kind === "raid"', RAID_KEY = '"raid:kanto:2026-12-06"';
test('raids: your best two with the best your friends can lend, the faster of two always winning, more friends of two alike; trainers take the places left; the save and the news feed stay as they were and the Events page is never redrawn; Apply puts them all in the raid\'s team', async () => {
  // Your two in place (35 each) with a weak one borrowed (4), three places left to trainers (10 each), take down only the
  // weakest boss. The strongest two (60 each) win every run with whoever beside them, in two turns with any four worth
  // 180: Ash's three and Brock's, or, no slower and with one friend more, two of Ash's, Brock's and Cilan's. A pending
  // friend's, one used today and one of a region whose League you have not won are never borrowed. One Cilan lends no
  // more is left out, for the game alone to take out of the save's team.
  const friends = [lender('ash', 'Ash#11', 200, [80, 70, 58]), lender('misty', 'Misty', 210, [300], { status: 'pending' }), lender('brock', 'Brock', 220, [50, 400, 400]), lender('cilan', 'Cilan#77', 230, [4])];
  friends[2].lend[2].far = true;
  const g = raidGame({
    mons: [['a', 60], ['b', 60], ['c', 35], ['d', 35], ['e', 5]].map(([uid, power], i) => ({ uid, id: 101 + i, power })), held: ['c', 'd', 'f:cilan:0', 'f:cilan:1'], friends, raids: raidRec(), used: ['f:brock:1'],
  });
  const before = JSON.stringify(g.state);
  const res = await battleOf(g, 'raid');
  assert.deepEqual(Array.from(res.now.uids), ['c', 'd', 'f:cilan:0']);
  assert.deepEqual(Array.from(res.best.uids).slice(0, 2).sort(), ['a', 'b']);
  assert.deepEqual([lentIn(res.best.uids).length, [...new Set(lentIn(res.best.uids).map((u) => u.split(':')[1]))]], [4, ['ash', 'brock', 'cilan']]);
  assert.ok(lentIn(res.best.uids).includes('f:brock:0'));
  assert.deepEqual([res.best.wins, res.best.turns, res.now.wins], [60, 2, 20]);
  // Whose each Pokémon beside your two is: the borrowed by friend, then the trainers', in turn, as far as there is room
  const beside = (x) => JSON.parse(JSON.stringify(x.allies.map((y) => [y.name, y.friend, y.mons.length])));
  assert.deepEqual(beside(res.now), [['Cilan#77', true, 1], ['Trainer 1', false, 2], ['Trainer 2', false, 1]]);
  assert.ok(!beside(res.best).some(([, friend]) => !friend));
  assert.ok(rowOf(g, RAID_ROW, '(m, cls, more) => `<${m.id} ${more}>`').includes('<103 ><104 ><230 向 Cilan 借的><40 Trainer 1><41 Trainer 1><42 Trainer 2>'));
  // Nothing caught, posted or recorded, so the game's Raids page is never redrawn; the save as it was. Apply redraws it
  // from the save
  assert.deepEqual(g.posts, []);
  assert.equal(JSON.stringify(g.state), before);
  assert.deepEqual(g.emits, []);
  assert.equal(g.run(`btApply(${RAID_KEY})`), true);
  assert.deepEqual(g.emits, [true]);
  assert.deepEqual(Array.from(g.state.eventTeams['raid:kanto']), Array.from(res.best.uids));
  assert.ok(g.calls.some((c) => c[0] === 'save'));
});
test('raids: one legendary of yours at most, one Mega and one of each Pokémon across yours and the borrowed; a borrowed one adding nothing is left out', async () => {
  // Without the rules the strongest would be both legendaries with the borrowed Mega, or your legendary and your Mega
  // with it, down in one turn on a boss of 500 too. By them these two go with the 90, 60 and 40, a trainer's (10) doing
  // in the last place as well as the 20 would
  const lend = [{ id: 300, power: 97, mega: true }, { id: 301, power: 90 }, { id: 302, power: 60 }, { id: 303, power: 40 }, { id: 304, power: 20 }];
  const g = raidGame({
    mons: [{ uid: 'l1', id: 140, power: 120 }, { uid: 'l2', id: 141, power: 118 }, { uid: 'm', id: 102, power: 95, mega: true }, { uid: 'k', id: 103, power: 50 }],
    held: ['l1', 'l2'], friends: [{ ...lender('ash', 'Ash', 0, []), lend }, lender('brock', 'Brock', 220, [])], raids: raidRec(),
  });
  const r = await battleOf(g, 'raid');
  // The game sends the first legendary of a team alone
  assert.deepEqual(Array.from(r.now.uids), ['l1']);
  assert.deepEqual([Array.from(r.best.uids).slice(0, 2).sort(), lentIn(r.best.uids)], [['l1', 'm'], ['f:ash:1', 'f:ash:2', 'f:ash:3']]);
  // One of the kind you send is not borrowed beside it
  const twin = raidGame({ mons: [{ uid: 'a', id: 101, power: 100 }, { uid: 'b', id: 102, power: 90 }], held: ['a', 'b'], friends: [{ ...lender('ash', 'Ash', 0, []), lend: [{ id: 101, power: 99 }, { id: 301, power: 80 }] }], raids: raidRec() });
  assert.deepEqual(Array.from((await battleOf(twin, 'raid')).best.uids), ['a', 'b', 'f:ash:1']);
});
test('raids: of two friends lending the same Pokémon the one stronger with the stats your friendship adds is borrowed, and fights with them', async () => {
  // Beside your two and three trainers, Ash's (100) falls short of a boss of 500 in one turn; Brock's (95) with his 15%
  // does not
  const r = await battleOf(raidGame({
    mons: ['a', 'b'].map((uid, i) => ({ uid, id: 101 + i, power: 100 })), held: ['a', 'b'], raids: raidRec(65, 65),
    friends: [lender('ash', 'Ash', 200, [100]), lender('brock', 'Brock', 200, [95], { pts: 80 })],
  }), 'raid');
  assert.deepEqual([Array.from(r.best.uids), Math.round(3 * r.best.turns)], [['a', 'b', 'f:brock:0'], 4]);
});
test('raids: a borrowed shiny keeps its owner’s bonus in the matchup and the fight, on top of friendship', async () => {
  // Beside 395 power it takes 105 to beat the middle boss in one turn. Ash lends 102 with no shiny bonus,
  // Brock 77 × 1.15 × 1.20 = 106.26. Without the owner’s bonus neither would be picked for that win.
  const ash = lender('ash', 'Ash', 200, [102]), brock = lender('brock', 'Brock', 200, [77], { pts: 80 });
  Object.assign(ash.lend[0], { shiny: true, sb: 0 });
  Object.assign(brock.lend[0], { shiny: true, sb: 20 });
  const r = await battleOf(raidGame({
    mons: ['a', 'b'].map((uid, i) => ({ uid, id: 101 + i, power: 100 })), held: ['a', 'b'], raids: raidRec(65, 65), friends: [ash, brock],
  }), 'raid');
  assert.deepEqual(lentIn(r.best.uids), ['f:brock:0']);
  assert.equal(Math.round(3 * r.best.turns), 4);
});
test('raids: a best team no surer than the one in place but faster is offered for that, not as about the same, the borrowed left out for stronger trainers; all runs are played at the moment the search starts', async () => {
  const g = raidGame({
    mons: ['a', 'b'].map((uid, i) => ({ uid, id: 101 + i, power: 60 })), held: ['a', 'b', 'f:gary:0', 'f:tracey:0'],
    friends: [lender('gary', 'Gary', 200, [10]), lender('tracey', 'Tracey', 210, [10])], raids: raidRec(101, 100),
  });
  const step = g.ns.Adventure.step, clocks = new Set();
  g.ns.Adventure.step = () => { clocks.add(g.clock()); return step(); };
  const r = await battleOf(g, 'raid'), row = rowOf(g, RAID_ROW);
  assert.deepEqual([r.now.wins, r.best.wins, r.best.turns < r.now.turns, Array.from(r.best.uids)], [60, 60, true, ['a', 'b']]);
  assert.ok(row.includes('data-bt-apply') && !row.includes(g.run('T().btNear')));
  assert.deepEqual([clocks.size, clocks.has(null), g.clock()], [1, false, null]);
});
test('raids: a raid takes the borrowed out of its team as it starts and uses them up for the day: its card keeps to the team put in while the raid is fought, then says it changed; Apply puts none of them in again', async () => {
  const g = raidGame({ mons: ['a', 'b'].map((uid, i) => ({ uid, id: 101 + i, power: 60 })), held: ['a', 'b'], friends: [lender('ash', 'Ash', 200, [200])], raids: raidRec() });
  const team = () => Array.from(g.state.eventTeams['raid:kanto']), row = () => { g.run('btRaidMemo = null'); return rowOf(g, RAID_ROW); }, moved = g.run('T().btMoved');
  await battleOf(g, 'raid');
  assert.equal(g.run(`btApply(${RAID_KEY})`), true);
  assert.deepEqual(team(), ['a', 'b', 'f:ash:0']);
  assert.ok(!row().includes(moved));
  assert.equal(g.ns.Adventure.startRaid('kanto'), true);
  assert.deepEqual(team(), ['a', 'b']);
  assert.ok(!row().includes(moved) && row().includes(g.run('T().btApplied')));
  g.state.adv.event = null;
  assert.ok(row().includes(moved));
  assert.equal(g.run(`btApply(${RAID_KEY})`), false);
  assert.ok(row().includes(g.run('T().btStale')));
  assert.deepEqual(team(), ['a', 'b']);
  assert.deepEqual(Array.from((await battleOf(g, 'raid')).best.uids), ['a', 'b']);
});
test('raids: a region whose trainers the game has not drawn in the save, or would draw again as it opens (for another boss, or with another stat), waits for you to open it there, the save left as it was; a Battles tab kept from an earlier version opens on Raids', () => {
  const none = { done: {}, pick: {}, bots: {}, botsV: 3, allies: [] }, other = { ...raidRec(), botsBoss: { kanto: 7 } }, weak = raidRec();
  for (const b of weak.bots.kanto) for (const m of b.mons) m.statMult = 0.9;
  for (const raids of [undefined, none, other, weak]) {
    const g = raidGame({ mons: [{ uid: 'a', id: 101, power: 60 }, { uid: 'b', id: 102, power: 60 }], held: ['a', 'b'], friends: [lender('ash', 'Ash', 200, [50])], raids });
    const before = JSON.stringify(g.state);
    const f = g.run('btFights().find((x) => x.kind === "raid")');
    assert.deepEqual([f.ready, f.drawn, f.lend.length, g.run(`btOff(btFights().find((x) => x.kind === "raid"))`)], [true, false, 0, true]);
    assert.equal(JSON.stringify(g.state), before);
  }
  assert.equal(game({ stored: { 'cc-btView': '"daily"' } }).run('btView'), 'raid');
  assert.equal(game({ stored: { 'cc-btView': '"tower"' } }).run('btView'), 'raid');
});
test('raids: today\'s draw lists the raids it can fall on, a region whose League you have beaten, each boss as fought today, then the one drawn and whether a reroll is left; read on a copy of the save', () => {
  const g = raidGame({ mons: [{ uid: 'a', id: 101, power: 60 }, { uid: 'b', id: 102, power: 60 }], held: ['a', 'b'] });
  let drawn = null, used = false;
  // The game's getters set their record up in the save as they read it
  const mark = () => { (g.ns.Game.S.raids ||= {}).seen = 'x'; };
  Object.assign(g.ns.Raids, {
    drawing: () => true, formOf: (id) => (id === 666 ? 66604 : id), canReroll: () => !!drawn && !used, rerolledToday: () => used,
    lane: () => (mark(), [{ key: 'kanto', boss: 6, won: true }, { key: 'johto', boss: 666, won: true }, { key: 'hoenn', boss: 300, won: false }]),
    drawn: () => (mark(), drawn),
  });
  const before = JSON.stringify(g.state);
  const read = () => { g.run('btRaidMemo = null'); return JSON.parse(g.run('JSON.stringify(btRaidDraw())')); };
  assert.deepEqual(read(), { date: '2026-12-06', lane: [{ reg: 'kanto', boss: 6, form: 6 }, { reg: 'johto', boss: 666, form: 66604 }], drawn: null, reroll: false, next: null, rerolled: false });
  drawn = 'johto';
  let d = read();
  assert.deepEqual([d.drawn, d.reroll, d.rerolled], ['johto', true, false]);
  used = true;
  d = read();
  assert.deepEqual([d.drawn, d.reroll, d.rerolled], ['johto', false, true]);
  assert.equal(JSON.stringify(g.state), before);
  // With no draw, each region's raid stands on its own
  g.ns.Raids.drawing = () => false;
  assert.equal(read(), null);
});
test('raids: what a reroll of today\'s draw would give, as the game draws it from its file of the day; without that file, or once used, nothing is said', () => {
  const date = '2026-12-06', regs = ['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos'];
  const DayFile = { on: () => true, file: { day: date, raids: { seed: 'abc' } } }, g = raidGame({ mons: [], held: [], more: { DayFile } });
  let left = true;
  Object.assign(g.ns.Raids, {
    drawing: () => true, formOf: (id) => id, canReroll: () => left, rerolledToday: () => !left, drawn: () => g.state.dayDraw.reg,
    lane: () => regs.map((key, i) => ({ key, boss: 101 + i, won: true })),
  });
  g.state.trainer = { id: 'me' };
  g.state.dayDraw = { day: date, reg: 'sinnoh', regs, rerolled: null };
  const read = () => { g.run('btRaidMemo = null'); const d = g.run('btRaidDraw()'); return [d.reroll, d.next]; };
  // Drawn by the game itself (build 4e68b45bee, DayFile.raidReroll) for this seed and player
  assert.deepEqual(read(), [true, 'unova']);
  // One of the regions the draw was from alone
  g.state.dayDraw.regs = ['sinnoh', 'johto'];
  assert.deepEqual(read(), [true, 'johto']);
  g.state.dayDraw.regs = regs;
  for (const file of [null, { day: '2026-12-05', raids: { seed: 'abc' } }, { day: date, raids: {} }]) {
    DayFile.file = file;
    assert.deepEqual(read(), [true, null]);
  }
  DayFile.file = { day: date, raids: { seed: 'abc' } };
  left = false;
  assert.deepEqual(read(), [false, null]);
});

// Arceus on a fake game: its World Boss module's state (the shield's second day, damage ×1.5) and its reckoning as the
// game's: a team holds 60 s times the square root of its power over 1300, from 20 s up to 80 s, each Pokémon dealing its
// power for each second held, ±10% by the roll. The module's getters that set the day up in the save, and the attack,
// are counted. Pokémon of the same id are the same Pokémon to the game's rules.
function wbGame({ mons, wb = null }) {
  const calls = [], dur = (P) => Math.min(80, Math.max(20, 60 * Math.sqrt(P / 1300)));
  // Against the second shield those of the type strong against its own deal half as much again
  const mul = (m, st) => (st?.two && m.good === st.type ? 1.5 : 1);
  const plan = (team, boost = 1, r = Math.random(), st = null) => {
    const d = dur(team.reduce((s, m) => s + m.power, 0)), rows = team.map((m) => ({ uid: m.uid, id: m.id, dmg: Math.round(m.power * d * (1 + 0.1 * (2 * r - 1)) * boost * mul(m, st)) }));
    return { dur: d, boost, rows, dmg: rows.reduce((s, x) => s + x.dmg, 0) };
  };
  const g = game({ more: () => ({
    LegendZones: { ZONES: [], ROAM_ZONES: [], leagueOpen: () => false, leagueBest: () => 0 },
    WorldBoss: {
      state: () => ({ phase: 'shield', n: 4, day: 1, boost: 1.5 }), open: () => true, power: (m) => m.power, duration: (t) => dur(t.reduce((s, m) => s + m.power, 0)), plan,
      second: () => null, typeMul: mul, barred: () => null,
      ...Object.fromEntries(['mine', 'left', 'resting', 'autoTeam', 'why', 'attack'].map((k) => [k, () => { calls.push(k); throw new Error(k); }])),
    },
  }) });
  const G = g.ns.Game, getMon = (u) => G.S.mons.find((m) => m.uid === u);
  Object.assign(G, {
    getMon, isArceus: (id) => id === 493, beingOf: (m) => m && `mon:${m.id}`, teamApart: () => false, holdsOne: (list, m) => list.some((u) => getMon(u)?.id === m?.id),
    eventTeam: (key) => (G.S.eventTeams[key] ||= []), can: () => 'not here',
  });
  Object.assign(g.ns.CONFIG, { TEAM_SIZE: 6, WORLDBOSS: { PER_DAY: 3, TEAM: 6, SHIELD_DAYS: 3 } });
  g.state.mons.push(...mons);
  g.state.eventTeams = {};
  if (wb) g.state.wb = wb;
  return { ...g, wbCalls: calls };
}
test('Arceus: today\'s attacks left are planned together, past the cap the strongest shared out so the day deals more than the game\'s own picks; who attacked today rests; Apply puts the next team in and keeps it', async () => {
  // Six strong (500) and six weak (250), and the strongest of all attacked today. Two attacks left: the game's own picks
  // put the six strong together, past the cap; three and three hold nearly as long each and deal more in all. Arceus,
  // stronger than any, may not attack (v0.6.40)
  const strong = [1, 2, 3, 4, 5, 6].map((i) => ({ uid: `s${i}`, id: 100 + i, power: 500 })), weak = [1, 2, 3, 4, 5, 6].map((i) => ({ uid: `w${i}`, id: 200 + i, power: 250 }));
  const g = wbGame({ mons: [...strong, ...weak, { uid: 'r', id: 300, power: 900 }, { uid: 'god', id: 493, power: 1000 }], wb: { ed: 4, day: 1, used: { r: 1 }, n: 1, dmg: 1 } });
  const before = JSON.stringify(g.state);
  const res = await battleOf(g, 'wb');
  const kinds = (x) => Array.from(x.uids).map((u) => u[0]).sort().join('');
  assert.equal(res.later.length, 1);
  assert.deepEqual([kinds(res.best), kinds(res.later[0])], ['ssswww', 'ssswww']);
  assert.ok(res.total > res.gameTotal, `${res.total} > ${res.gameTotal}`);
  assert.ok(![...res.best.uids, ...res.later[0].uids].includes('r'));
  // With no pick made today, the game sends its own: the six strongest not resting
  assert.deepEqual([res.now.game, Array.from(res.now.uids)], [true, strong.map((m) => m.uid)]);
  assert.deepEqual(g.wbCalls, []);
  assert.equal(JSON.stringify(g.state), before);
  assert.equal(g.run('btApply("wb:4:1")'), true);
  assert.deepEqual(Array.from(g.state.eventTeams.wb), Array.from(res.best.uids));
  assert.deepEqual([g.state.wb.pick, g.state.wb.n, JSON.stringify(g.state.wb.used)], ['4:1', 1, '{"r":1}']);
  assert.ok(g.calls.some((c) => c[0] === 'save'));
});
test('Arceus: none of your own Arceus is sent against it, neither planned nor taken for the team in place; the game puts its own pick in for a team holding one', async () => {
  const mons = [1, 2, 3, 4, 5, 6, 7].map((i) => ({ uid: `s${i}`, id: 100 + i, power: 500 - i })), god = { uid: 'god', id: 493, power: 900 };
  const g = wbGame({ mons: [god, ...mons], wb: { ed: 4, day: 1, used: {}, n: 2, dmg: 1, pick: '4:1' } });
  g.state.eventTeams = { wb: ['god', 's1', 's2'] };
  const res = await battleOf(g, 'wb'), six = ['s1', 's2', 's3', 's4', 's5', 's6'];
  assert.deepEqual([Array.from(res.best.uids), res.now.game, Array.from(res.now.uids)], [six, true, six]);
  assert.deepEqual([g.run('btCan(btFights().find((x) => x.kind === "wb"), btMon("god"))'), g.run('btCan(btFights().find((x) => x.kind === "wb"), btMon("s1"))')], [false, true]);
});
test('Arceus: its second shield is its own fight for each type it takes, with its own attacks and who made them; those strong against the type come first, unless a stronger one left out makes the team deal more; one yet to catch Arceus is told to', async () => {
  // Six of the type hit for 300 and a half more (450). Of the plain ones, 440 deals a little less by itself but adds to
  // how long all hold; 301 adds next to nothing
  const typed = [1, 2, 3, 4, 5, 6].map((i) => ({ uid: `t${i}`, id: 100 + i, power: 300, good: 'dragon' }));
  const plain = [{ uid: 'big', id: 201, power: 440 }, { uid: 'low', id: 202, power: 301 }], tired = { uid: 'r1', id: 203, power: 440 };
  const g = wbGame({ mons: [...typed, ...plain, tired], wb: { ed: 4, day: 2, used: { t1: 1 }, n: 3, pick: '4:2', s2: { ed: 4, day: 3, used: { r1: 1 }, n: 2 } } }), H = 3600e3;
  const s2 = { two: true, phase: 'shield', n: 4, day: 3, boost: 1, type: 'dragon', types: ['dragon', null, null], bars: 3, barsLeft: 3, shieldEnd: Date.now() + 5 * H };
  let barred = null, second = s2, caught = true;
  Object.assign(g.ns.LegendZones, { get: (id) => (id === 493 ? { id: 493, wb: true, region: 'sinnoh', level: 100 } : undefined) });
  Object.assign(g.ns.WorldBoss, { state: () => ({ phase: 'capture', n: 4, captureEnd: Date.now() + 5 * H }), catchable: () => !caught, second: () => second, barred: () => barred });
  const fights = () => JSON.parse(g.run('JSON.stringify(btFights().filter((x) => x.kind === "wb" || x.kind === "wbz").map((x) => [x.key, x.left ?? null, x.used ?? null, !!x.locks]))'));
  // The first shield's attacks, all made, count for nothing here
  assert.deepEqual(fights(), [['wb:4:3:dragon', 1, ['r1'], false]]);
  const res = await battleOf(g, 'wb');
  const kinds = Array.from(res.best.uids).map((u) => u.replace(/^t\d$/, 't')).sort().join(' ');
  assert.equal(kinds, 'big t t t t t');
  assert.ok(res.total > res.gameTotal, `${res.total} > ${res.gameTotal}`);
  assert.deepEqual([res.now.game, Array.from(res.now.uids)], [true, typed.map((m) => m.uid)]);
  assert.equal(res.now.dmg, g.ns.WorldBoss.plan(typed, 1, 0.5, s2).dmg);
  // Apply marks today's pick on the second shield's record alone, and it is the team in place from then on
  assert.equal(g.run('btApply("wb:4:3:dragon")'), true);
  assert.deepEqual([g.state.wb.pick, g.state.wb.s2.pick, g.state.wb.s2.n], ['4:2', '4:3', 2]);
  const put = await battleOf(g, 'wb'); assert.deepEqual([put.now.game, Array.from(put.now.uids)], [false, Array.from(res.best.uids)]);
  // The next bar brings another type: what was worked out for the last is not shown for it. The game's own pick for the
  // last type gives way to one for this; a team of yours stays
  second = { ...s2, type: 'ice', types: ['dragon', 'ice', null], barsLeft: 2 };
  assert.deepEqual([fights()[0][0], g.run('btRes["wb:4:3:ice"] || null'), g.run('btApply("wb:4:3:dragon")')], ['wb:4:3:ice', null, false]);
  assert.equal((await battleOf(g, 'wb')).now.game, false);
  g.state.wb.s2.auto = ['dragon', g.state.eventTeams.wb.join()];
  assert.equal((await battleOf(g, 'wb')).now.game, true);
  // Arceus yet to be caught: its capture fight alone, which says so; caught in an earlier edition, both
  caught = false; barred = 'Capture d\'abord Arceus';
  assert.deepEqual(fights(), [['wbz:4', null, null, true]]);
  assert.match(rowOf(g, '(x) => x.kind === "wbz"'), /第二面护盾已出现，抓到阿尔宙斯后才能攻击/);
  barred = null;
  assert.doesNotMatch(rowOf(g, '(x) => x.kind === "wbz"'), /第二面护盾/);
  const told = rowOf(g, '(x) => x.kind === "wb"').replace(/<[^>]*>/g, '');
  assert.match(told, /第二面护盾 · 冰 第 2\/3 条 · 今天剩 1 次 · 还能打 /);
  assert.deepEqual(fights().map((x) => [x[0], x[3]]), [['wbz:4', false], ['wb:4:3:ice', false]]);
  // Down, it is hit no more
  second = { ...s2, phase: 'capture', fallAt: Date.now() }; caught = true;
  assert.deepEqual(fights(), []);
});
test('Arceus: once its shield is down its capture fight is worked out as the game\'s legend zone of it, with that zone\'s team; the copy plays Arceus as a spirit, so no Ball is thrown; caught, its fight is gone', () => {
  const g = wbGame({ mons: [] });
  const zone = { id: 493, wb: true, region: 'sinnoh', level: 100, zone: 'Salle Originelle', bg: 'mountain', dex: [387, 493] };
  let caught = false;
  Object.assign(g.ns.LegendZones, { get: (id) => (id === 493 ? zone : undefined) });
  Object.assign(g.ns.WorldBoss, { state: () => ({ phase: 'capture', n: 4, captureEnd: Date.now() + 5 * 3600e3 }), catchable: () => !caught });
  const f = g.run('btFights().find((x) => x.kind === "wbz")');
  assert.deepEqual([f.key, f.id, f.foe, f.team, f.reg], ['wbz:4', 493, 493, 'zone:493', 'sinnoh']);
  assert.match(rowOf(g, '(x) => x.kind === "wbz"'), /<button type="button" class="cc-radd" data-bt-calc="wbz:4">/);
  const node = g.run('(() => { const adv = { chapter: 0 }; btStage(btFights().find((x) => x.kind === "wbz"), adv); return adv.nodes.at(-1); })()');
  assert.deepEqual([node.type, node.id, node.zone, node.spirit], ['static', 493, 493, true]);
  caught = true;
  assert.equal(g.run('btFights().some((x) => x.kind === "wbz" || x.kind === "wb")'), false);
});
test('Arceus: with no fight to work out, the Events page still shows it as the game does, with the next edition: caught this edition, the capture over, the shield held, or the first edition once the game shows it; nothing while it can be fought or before the game knows of an edition', () => {
  const g = wbGame({ mons: [] });
  g.run(`${g.run('typeof esc') === 'function' ? '' : escSource}\nconst nameOf = (id) => String(id), spr = () => '', sprRank = () => '', doneHTML = (s) => s, num = String, ugHM = () => '1:00';\n${btRowSource}`);
  let st = null, caught = false;
  Object.assign(g.ns.WorldBoss, { state: () => st, caught: () => caught, catchable: () => st?.phase === 'capture' && !caught });
  // The next edition as its weekday and time apart, zh spacing its numbers
  const next = Date.UTC(2026, 11, 18, 17, 0), when = '(周. \\d\\d:\\d\\d)', whenEn = '([A-Z][a-z]{2} \\d\\d:\\d\\d)';
  const card = () => g.run('btWbIdleHTML()'), sub = () => /<small>([^<]*)<\/small>/.exec(card())?.[1] ?? null;
  // Caught this edition, while the capture still runs and once it is over; a card to read, with nothing to press
  st = { phase: 'capture', n: 4, captureEnd: Date.now() + 3600e3, next }; caught = true;
  assert.match(sub(), new RegExp(`^这一期已抓到 · 下一期 ${when}$`));
  assert.match(card(), /<b>493<\/b>/);
  assert.doesNotMatch(card(), /<button/);
  st = { phase: 'over', n: 4, captureEnd: Date.now() - 3600e3, next };
  assert.match(sub(), new RegExp(`^这一期已抓到 · 下一期 ${when}$`));
  // Its second shield down as well: how long its Elite tiers stay open
  st = { phase: 'capture', n: 4, captureEnd: Date.now() + 3600e3, next, second: { fallAt: Date.now() - 1 } };
  assert.equal(sub(), '两面护盾都已倒下 · 精英还开放 1:00');
  st = { phase: 'over', n: 4, captureEnd: Date.now() - 3600e3, next };
  caught = false;
  assert.match(sub(), new RegExp(`^捕获已结束 · 下一期 ${when}$`));
  st = { phase: 'gone', n: 4, next };
  assert.match(sub(), new RegExp(`^护盾撑住了 · 下一期 ${when}$`));
  g.run('lang = "en"');
  assert.match(sub(), new RegExp(`^the shield held · next edition ${whenEn}$`));
  g.run('lang = "zh"');
  // Still catchable with its capture fight missing: the capture time left
  st = { phase: 'capture', n: 4, captureEnd: Date.now() + 3600e3, next };
  assert.equal(sub(), '还能抓 1:00');
  // The first edition to come, once the game shows it: Arceus seen
  st = { phase: 'calm', n: 0, next };
  assert.equal(card(), '');
  g.state.seen = { 493: 1 };
  assert.match(sub(), new RegExp(`^${when} 开始$`));
  // Its shield's row stands for it while it can be hit; nothing before the game knows of an edition, or before Sinnoh's
  // League is beaten
  for (const phase of ['shield', 'soon']) { st = { phase, n: 4, day: 0, boost: 1, next }; assert.equal(card(), ''); }
  st = { phase: 'gone', n: 4, next };
  g.ns.WorldBoss.open = () => false;
  assert.equal(card(), '');
  assert.deepEqual(g.wbCalls, []);
});

// ---------- Tastes: the Rainbow Pokéblock forecast ----------
const TASTE_ORDER = ['atk', 'def', 'spa', 'spd', 'spe'];
// The game's TASTES (v0.6.247) as far as the forecast reads it: draw (a disliked taste other than the one held, then
// a liked one other than that, at +10 %) and each taste's Pokéblock
const GAME_TASTES = {
  ORDER: TASTE_ORDER,
  ITEM: { atk: 'taste-spicy', def: 'taste-sour', spa: 'taste-dry', spd: 'taste-bitter', spe: 'taste-sweet' },
  draw(prev, rnd = Math.random) {
    const dis = TASTE_ORDER.filter((k) => k !== prev?.h), h = dis[Math.floor(rnd() * dis.length)];
    const like = TASTE_ORDER.filter((k) => k !== h), up = like[Math.floor(rnd() * like.length)];
    return { h, up: { [up]: 9 }, sw: {}, n: 0 };
  },
};
// The save's Pokémon, the game's rolls (its fixedRoll for trainer 1:2) and card HP, then the Pokédex card and tastes
// sections as the page runs them
function tasteGame(mons) {
  const g = game({ more: () => ({ TASTES: GAME_TASTES }) });
  Object.assign(g.state, { trainer: { since: 1, id: 2 }, mons });
  Object.assign(g.ns.Game, {
    fixedRoll: (key, n, slot = 0) => eggHash01(`1:2|${key}|${n}|${slot}`),
    cardHp: (m) => ({ cur: m.hp, max: m.maxHp }),
    DEX: { 99001: { stats: { atk: 60, spa: 95 } } },
  });
  panelLoad(g, { esc: escLine(), itemSrc: 'const itemSrc = (id) => `i/${id}.png`;' },
    source.slice(source.indexOf('  // ---------- Pokédex: "add to queue"'), source.indexOf("  // ---------- The game's page:")));
  return g;
}
// The game's useMystery: its draw on fixedRoll('taste', '<uid>:<td>', slot++) from the tastes held, then td + 1
function feedRainbow(g, m) {
  const key = `${m.uid}:${m.td || 0}`;
  let slot = 0;
  m.taste = GAME_TASTES.draw(m.taste || null, () => g.ns.Game.fixedRoll('taste', key, slot++));
  m.td = (m.td || 0) + 1;
}
const tasteOf = (m) => ({ up: Object.keys(m.taste.up)[0], dn: m.taste.h });
const forecast = (g, i, n) => JSON.parse(g.run(`JSON.stringify(tasteDraws(ownMons()[${i}], ${n}))`));
test("tastes: the forecast is the game's own next draws, and only that Pokémon's Rainbow Pokéblocks move it on", () => {
  const g = tasteGame([{ uid: 'pal', id: 484, td: 1, taste: { h: 'def', up: { spd: 9 } } }, { uid: 'exe', id: 103 }]);
  const [pal, exe] = g.state.mons, palAhead = forecast(g, 0, 6), exeAhead = forecast(g, 1, 2);
  for (const want of exeAhead) {
    feedRainbow(g, exe);
    assert.deepEqual(tasteOf(exe), want);
  }
  assert.deepEqual(forecast(g, 0, 6), palAhead);
  for (const want of palAhead) {
    feedRainbow(g, pal);
    assert.deepEqual(tasteOf(pal), want);
  }
});
test("tastes: the window's block gives the guide's pick, edges the draws that fit it and counts the blocks to them", () => {
  const g = tasteGame([{ uid: 'pal', id: 484 }]);
  feedRainbow(g, g.state.mons[0]);   // one Rainbow Pokéblock had, its tastes as the game drew them
  // The game's draws from here, on a copy: Palkia is a special attacker, so Sp. Atk liked and Attack disliked
  const copy = { ...g.state.mons[0] }, draws = [];
  for (let n = 0; n < 99; n++) {
    feedRainbow(g, copy);
    draws.push(tasteOf(copy));
  }
  const hateAt = draws.findIndex((d) => d.dn === 'atk') + 1, bothAt = draws.findIndex((d) => d.dn === 'atk' && d.up === 'spa') + 1;
  const html = g.run('tasteHTML(484, ownMons()[0])');
  assert.match(html, /特攻手/);
  assert.match(html, /class="cc-gt-rec"><img src="i\/taste-dry\.png"/);
  assert.match(html, /喜欢 特攻 \+20%/);
  assert.match(html, /讨厌 攻击 −20%/);
  assert.match(html, /或分摊 特攻 \+ 速度（合计 \+20%）/);
  const at = (n) => (n ? `第 ${n} 颗` : '前 99 颗都没有');
  assert.equal(html.match(/class="cc-gt-sum">(.*?)<\/p>/)?.[1].replace(/<[^>]*>/g, ''), `讨厌对上：${at(hateAt)} · 完全符合：${at(bothAt)}`);
  const marks = draws.slice(0, 5).map((d) => (d.dn !== 'atk' ? '' : d.up === 'spa' ? 'cc-both' : 'cc-hate'));
  assert.ok(marks.some(Boolean));
  assert.deepEqual([...html.matchAll(/class="cc-gt-d(?: ([^"]*))?"/g)].map((m) => m[1] || ''), marks);
  assert.doesNotMatch(html, /cc-gt-warn|cc-gt-note/);
});
test('tastes: one at the pick is warned off another Rainbow Pokéblock; one not told apart gets no forecast', () => {
  const g = tasteGame([
    { uid: 'k', id: 64602, taste: { h: 'atk', up: { spa: 9, def: 3 } } },   // likes Sp. Atk, dislikes Attack: the pick
    { uid: 'h', id: 64602, taste: { h: 'atk', up: { spe: 9 } } },           // the dislike only
  ]);
  assert.match(g.run('tasteHTML(64602, ownMons()[0])'), /class="cc-gt-warn">已经是推荐的口味：再喂彩虹方块，讨厌的口味一定会换掉</);
  assert.match(g.run('tasteHTML(64602, ownMons()[1])'), /class="cc-gt-warn">讨厌的口味已经对了：再喂彩虹方块会先把它换掉</);
  const which = g.run('tasteHTML(64602, null)');
  assert.match(which, /特攻手/);
  assert.match(which, /有几只一模一样，分不出是哪一只/);
  assert.doesNotMatch(which, /cc-gt-ds/);
});
test('tastes: one whose tastes its own count of Rainbow Pokéblocks does not give (issue 31) stops no forecast, its own next draws included', () => {
  const g = tasteGame([{ uid: 'odd', id: 464 }, { uid: 'exe', id: 103 }]), [odd] = g.state.mons;
  feedRainbow(g, odd);
  odd.taste = { ...odd.taste, h: TASTE_ORDER.find((k) => k !== odd.taste.h && !odd.taste.up[k]) };
  for (const [i, m] of g.state.mons.entries()) {
    assert.match(g.run(`tasteHTML(${m.id}, ownMons()[${i}])`), /cc-gt-ds/);
    for (const want of forecast(g, i, 4)) {
      feedRainbow(g, m);
      assert.deepEqual(tasteOf(m), want);
    }
  }
});
test("tastes: the card's Pokémon is told by its sprite, level, HP, wins and experience; two alike in all of them are not guessed", () => {
  const g = tasteGame([
    { uid: 'a', id: 103, level: 100, hp: 300, maxHp: 300, wins: 1234 },
    { uid: 'b', id: 103, level: 100, hp: 250, maxHp: 300, wins: 9 },
    { uid: 'c', id: 103, level: 100, hp: 300, maxHp: 300, wins: 9 },
    { uid: 'd', id: 103, level: 100, hp: 300, maxHp: 300, wins: 9 },
    { uid: 's', id: 103, level: 100, hp: 300, maxHp: 300, wins: 9, shiny: true },
    { uid: 'l', id: 103, level: 60, hp: 300, maxHp: 300, wins: 9 },
    { uid: 'x', id: 103, level: 5, hp: 20, maxHp: 20, wins: 9, xp: 0 },
    { uid: 'y', id: 103, level: 5, hp: 20, maxHp: 20, wins: 9, xp: 1200 },
  ]);
  Object.assign(g.ns.Game, { capped: (m) => m.level === 100, xpForNext: (l) => l * 1000 });
  // The card as the game draws it: the art sprite (a shiny's under shiny/), Lv., HP, and its history with the wins fifth
  g.run(`var cardOf = (o) => ({
    querySelectorAll: (sel) => (sel === '.dc-hero img' ? [{ getAttribute: () => 'assets/pokemon/art/' + (o.shiny ? 'shiny/' : '') + '103.gif' }]
      : sel === '.dc-history .dc-fact b' ? ['3 Dec', 'Route 1', 'Kanto', 'Red', o.wins].map((textContent) => ({ textContent })) : []),
    querySelector: (sel) => ({ '.dc-fact .lvl': { textContent: 'Lv. ' + (o.lv || 100) }, '.dc-fact .hp-now': { textContent: o.hp }, '.xpbar > span': { textContent: o.xp || 'Max level' } })[sel] || null,
  })`);
  const uid = (o) => g.run(`monOfCard(cardOf(${JSON.stringify(o)}))?.uid ?? null`);
  assert.equal(uid({ hp: '250/300', wins: '9' }), 'b');
  assert.equal(uid({ hp: '300/300', wins: '1,234' }), 'a');
  assert.equal(uid({ hp: '300/300', wins: '9' }), null);
  assert.equal(uid({ hp: '300/300', wins: '9', shiny: true }), 's');
  assert.equal(uid({ lv: 60, hp: '300/300', wins: '9' }), 'l');
  assert.equal(uid({ lv: 5, hp: '20/20', wins: '9', xp: 'XP 1,200 / 5,000' }), 'y');
  assert.equal(uid({ lv: 5, hp: '20/20', wins: '9', xp: 'XP 0 / 5,000' }), 'x');
});

// The game's candies with levels easy to reckon: EXP candies of 10, 50 and 100 (Big), a level taking 50 from Lv. 5 to 6
// and 50 more each level on, twice that at rank I; the cap Lv. 15. at is the threshold held, in Big; bag, what is held
function candyGame(bag, { at = 3, big = false, gives = 1 } = {}) {
  const xp = { s: 10, m: 50, big: 100 }, need = (l, m) => (l - 4) * 50 * (m.rank ? 2 : 1), fed = { saves: 0, held: false, toasts: 0 };
  const g = game({ stored: { 'cc-candyAt': String(at) }, more: () => ({ _t: (s) => s, UI: { toast: () => fed.toasts++, monName: () => '', monSrc: () => '' } }) });
  g.fed = fed;
  g.ns.App.refresh = () => {};
  g.ns.CONFIG.EXP_CANDIES = { s: {}, m: {}, big: {} };
  Object.assign(g.state, { candyBig: big, items: { ...bag } });
  Object.assign(g.ns.Game, {
    expCandyXp: (id) => xp[id], xpForNext: need, itemCount: (id) => g.state.items[id] || 0, capFor: () => 15,
    holdSave: (on) => { g.fed.held = on; }, save: () => { assert.equal(g.fed.held, false); g.fed.saves++; },
    useItem: (uid, id) => {
      const m = g.state.mons.find((x) => x.uid === uid);
      if (!g.state.items[id] || m.level >= 15) return null;
      g.state.items[id]--;
      if (id === 'rare-candy') Object.assign(m, { level: m.level + 1, xp: 0 });
      else for (m.xp += xp[id] * gives; m.level < 15 && m.xp >= need(m.level, m);) m.xp -= need(m.level++, m);
      return { levels: 1, evolve: null };
    },
  });
  panelLoad(g, { esc: escLine(), itemSrc: 'const itemSrc = (id) => id;' }, source.slice(source.indexOf('  // ---------- Candies:'), source.indexOf('  // ---------- The title screen:')));
  g.plan = (m) => JSON.parse(g.run(`JSON.stringify((() => { const m = ${JSON.stringify(m)}; return candyPlan(m, 15, candyLevel(m, 15, candyAt)); })())`));
  return g;
}
test('candies: EXP candies up to the first level worth a Rare Candy, Rare Candies on from it, in either order; short of one or the other, the Rare Candies go to the last levels or stay', () => {
  const young = { level: 5, xp: 0 }, plan = (bag, m = young, o) => { const { use, start, to } = candyGame(bag, o).plan(m); return [use, start, to]; };
  // Lv. 5 to 10 takes 750; a level takes 3 Big from Lv. 10 on
  const all = { s: 20, m: 4, big: 9, 'rare-candy': 9 };
  assert.deepEqual(plan(all), [{ big: 4, m: 3, s: 20, 'rare-candy': 5 }, 10, 15]);
  assert.deepEqual(plan(all, young, { big: true }), [{ big: 7, m: 1, 'rare-candy': 5 }, 10, 15]);
  assert.deepEqual(plan({ big: 9, 'rare-candy': 9 }, young, { big: true }), [{ big: 8, 'rare-candy': 5 }, 10, 15]);   // whole Big only: up to the level, no further
  assert.deepEqual(plan({ s: 99, 'rare-candy': 9 }, { level: 5, xp: 40 }), [{ s: 71, 'rare-candy': 5 }, 10, 15]);       // what the level has counts
  assert.deepEqual(plan({ big: 40, 'rare-candy': 2 }), [{ big: 18, 'rare-candy': 2 }, 13, 15]);                        // two Rare Candies: the last two levels
  assert.deepEqual(plan({ big: 4, 'rare-candy': 9 }), [{ big: 4 }, 8, 8]);                                             // short of Lv. 10: none goes
  assert.deepEqual(plan({ big: 12, 'rare-candy': 2 }), [{ big: 12, 'rare-candy': 2 }, 11, 13]);                        // past it, short of the last two
  assert.deepEqual(plan({ big: 40, 'rare-candy': 9 }, { level: 12, xp: 20 }), [{ 'rare-candy': 3 }, 12, 15]);
  assert.deepEqual(plan({ big: 40, 'rare-candy': 9 }, { level: 12, xp: 20 }, { at: 9 }), [{ big: 14 }, 15, 15]);       // no level takes 9 Big: EXP candies alone
});
test('candies: dragged to a level, the threshold is what that level takes, for other Pokémon too; where the default or the one held starts, it is that one', () => {
  const g = candyGame({}), at = (l, m) => +g.run(`candyDrag(${JSON.stringify(m)}, 15, ${l})`).toFixed(4), from = (n, m) => g.run(`candyLevel(${JSON.stringify(m)}, 15, ${n})`);
  const young = { level: 5, xp: 0 }, ranked = { level: 5, xp: 0, rank: 1 };
  assert.deepEqual([at(7, young), at(10, young), at(14, young)], [1.5, 3, 5]);
  assert.deepEqual([from(1.5, young), from(1.5, ranked)], [7, 6]);
  assert.equal(from(at(15, young), young), 15);
  assert.equal(at(12, { level: 12, xp: 0 }), 3);   // past where the one held starts, the left end is still it
  for (const bad of ['-1', '0', '"x"', 'null']) assert.equal(candyGame({}, { at: bad }).run('candyDrag({ level: 5, xp: 0 }, 15, 14)'), 5);
});
test('candies: fed as shown, in one save; a game that takes its candies otherwise keeps its Rare Candies', () => {
  const bag = { s: 20, m: 4, big: 9, 'rare-candy': 9 };
  const feed = (o) => {
    const g = candyGame(bag, o);
    g.state.mons.push({ uid: 'a', level: 5, xp: 0 });
    g.run('(() => { const m = NS.Game.S.mons[0]; feedCandies({ m, ...candyPlan(m, 15, candyLevel(m, 15, candyAt)) }); })()');
    return [g.state.mons[0].level, g.state.items, g.fed.saves, g.fed.toasts];
  };
  assert.deepEqual(feed(), [15, { s: 0, m: 1, big: 5, 'rare-candy': 4 }, 1, 1]);
  const [level, items] = feed({ gives: 1.5 });
  assert.ok(level > 10);
  assert.equal(items['rare-candy'], 9);
});
test("tastes: the guide's pick by role, the other attack disliked; a form it lacks takes its species' pick, a species it lacks its better attack", () => {
  const g = tasteGame([]);
  const rec = (id) => JSON.parse(g.run(`JSON.stringify(tasteRecOf(${id}))`));
  assert.deepEqual(rec(589), { role: 'P', up: 'atk', dn: 'spa', sub: 'def' });   // Escavalier
  assert.deepEqual(rec(6), { role: 'S', up: 'spa', dn: 'atk', sub: 'spe' });     // Charizard
  assert.deepEqual(rec(640), { role: 'm', up: 'atk', dn: 'spa', sub: 'spe' });   // Virizion
  g.ns.FORMS.baseOf = (id) => (id >= 10000 ? Math.floor(id / 100) : id);
  assert.deepEqual(rec(64699), { role: 's', up: 'spa', dn: 'atk', sub: 'spe' }); // a Kyurem form
  assert.deepEqual(rec(99001), { role: 'S', up: 'spa', dn: 'atk', sub: null });
  assert.equal(rec(99002), null);
});

// The game's world trade as the panel reads it: WorldTrade's shiny trades a day by rarity, the market's mood by the
// hour (moods, by the hour's index: 1 unless given; its speed 1) and a trainer's delay and demand for one of your
// shinies (delays and demands, by its uid and the species wanted), the save's offers and count of the day (kept since
// the game started the day over, once, unless reset is false) and its Pokémon. A species' rarity is its id's hundreds
// less one: 1xx common, 2xx uncommon, 3xx rare. None is of the newest region, unless more has another WorldTrade.isLast.
// The game's clock goes with the computer's, unless clock is another
const tradeTier = (id) => Math.floor((id % 1e4) / 100) - 1;
function tradeGame({ outs = [], worldDay, reset = true, mons = [], moods = {}, speeds = {}, delays = {}, demands = {}, more = {}, clock = { steady: () => Date.now(), skew: 0 } } = {}) {
  const g = game({ more: () => ({ Clock: clock, WorldTrade: {
    caps: () => [2, 2, 1], tier: (id) => Math.min(2, tradeTier(id)), mood: (t) => moods[Math.floor(t / HOUR)] ?? 1,
    speed: (t) => speeds[Math.floor(t / HOUR)] ?? 1, delayMin: (m, want) => delays[`${m.uid}>${want}`] ?? null,
    shinyDemand: (m, want) => demands[`${m.uid}>${want}`] ?? 0, isLast: () => false, ...more,
  } }) });
  Object.assign(g.state, { worldOuts: outs, worldDay, mons, ...(reset && { worldReset1912: 1 }) });
  g.ns.CONFIG.WORLD_TRADE = { SHINY_TICK: [0, 20, 8, 12], SHINY_TICK_FIRST: [0, 0.06, 0.13, 0.8], SHINY_TICK_DECAY: 0.82, SHINY_TICK_P: [0, 0.009, 0.009, 0.12],
    SHINY_SURE: [0, 0, 0, 1], SHINY_TARGET: [180, 180, 90, 120], SHINY_AFTER: 0.25, SHINY_MIN: [3, 3, 3, 12], SHINY_SLOW: [3, 3, 3, 12], SHINY_LIFE: 180, JITTER: 0.2 };
  panelLoad(g, {}, source.slice(source.indexOf('  // ---------- Trades:'), source.indexOf("  // ---------- The game's page:")));
  return g;
}
const MIN = 60000;
const endsOf = (g, now) => Object.fromEntries(JSON.parse(g.run(`JSON.stringify([...worldEnds(${now})])`)));
test('trades: each world offer ends as the game set it on posting, the shinies taken in the order they settle; one past the day\'s shiny trades of its rarity comes back uncounted, and one turned down comes back as it expires', () => {
  // 09:00 in Paris: one of the day's common shiny trades used, and the rare one; the market's mood 2 this hour, 0.3 the
  // next and 3 the one after
  const now = Date.UTC(2026, 11, 19, 8), h = now / HOUR;
  const shiny = (id, ready, more) => ({ id: `world-${id}`, mon: { id, shiny: true }, day: '2026-12-19', ready: now + ready * MIN, expires: now + 180 * MIN, ...more });
  const g = tradeGame({ worldDay: { d: '2026-12-19', ns: [1, 0, 1] }, moods: { [h]: 2, [h + 1]: 0.3, [h + 2]: 3 }, outs: [
    shiny(103, 50),                   // the third common one: none left by then
    shiny(101, 20, { no: true }),     // turned down as it went up, before v0.6.28: back as it expires, leaving the last common one to 102
    shiny(102, 40),
    shiny(301, 30, { no: true }),     // turned down: back as it expires, the rare one used up or not
    shiny(302, 35),                   // taken, but the rare one is used up: back uncounted
    // Its roll against its ask times the mood of the hour a trainer comes, at most 95%
    shiny(203, 15, { ask: 0.4, roll: 0.5 }),     // 0.8: taken
    shiny(204, 70, { ask: 0.4, roll: 0.5 }),     // 0.12: turned down
    shiny(205, 130, { ask: 0.7, roll: 0.94 }),   // 0.95: taken, the day's second uncommon one
    shiny(206, 140, { ask: 0.7, roll: 0.95 }),   // 0.95: turned down
    { id: 'world-201', mon: { id: 201 }, ready: 0, expires: now + 60 * MIN },   // no trainer takes it
    { id: 'world-202', mon: { id: 202 }, ready: now + 10 * MIN, expires: now + 60 * MIN },
  ] });
  assert.deepEqual(endsOf(g, now), {
    'world-101': { at: now + 180 * MIN, end: 'back' }, 'world-102': { at: now + 40 * MIN, end: 'done' }, 'world-103': { at: now + 50 * MIN, end: 'cap' },
    'world-301': { at: now + 180 * MIN, end: 'back' }, 'world-302': { at: now + 35 * MIN, end: 'cap' },
    'world-203': { at: now + 15 * MIN, end: 'done' }, 'world-204': { at: now + 180 * MIN, end: 'back' },
    'world-205': { at: now + 130 * MIN, end: 'done' }, 'world-206': { at: now + 180 * MIN, end: 'back' },
    'world-201': { at: now + 60 * MIN, end: 'back' }, 'world-202': { at: now + 10 * MIN, end: 'done' },
  });
  // The line under the one turned down: how it ends, and when
  const at = new Date(now + 180 * MIN).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  assert.equal(g.run(`worldEndText(worldEnds(${now}).get('world-101'))`), `${at} 没人接，到期退回`);
});
test('trades: a shiny counts against the shiny trades of the Paris day it went up, settling that day; a count the save keeps from an earlier day is none, and the game starts the day over once', () => {
  // 23:30 in Paris, the day's rare shiny trade used
  const now = Date.UTC(2026, 11, 19, 22, 30);
  const ends = (outs, { worldDay = { d: '2026-12-19', ns: [0, 0, 1] }, reset } = {}) => {
    const e = endsOf(tradeGame({ worldDay, reset, outs: outs.map(([ready, day], i) => ({ id: `w${i}`, mon: { id: 301, shiny: true },
      ready: now + ready * MIN, expires: now + 180 * MIN, ...(day && { day }) })) }), now);
    return outs.map((_, i) => e[`w${i}`].end);
  };
  assert.deepEqual(ends([[20, '2026-12-19']]), ['cap']);   // 23:50
  // 00:30 and 00:40, a new day: posted the day before, neither counts
  assert.deepEqual(ends([[60, '2026-12-19'], [70, '2026-12-19']]), ['done', 'done']);
  // Posted before the game kept an offer's day: each counts against the day it settles on, the new day's one rare trade
  assert.deepEqual(ends([[60], [70]]), ['done', 'cap']);
  assert.deepEqual(ends([[20, '2026-12-19']], { worldDay: { d: '2026-12-18', ns: [0, 0, 1] } }), ['done']);
  // One from the day after, kept on a clock that was ahead: the game goes on with it as today's
  assert.deepEqual(ends([[20, '2026-12-19']], { worldDay: { d: '2026-12-20', ns: [0, 0, 1] } }), ['cap']);
  assert.deepEqual(ends([[20, '2026-12-19']], { reset: false }), ['done']);
});
test("trades: a shiny posted since v0.6.29 is taken at the first tick whose draw is under its chance, each tick over the market's speed in the hour it starts from; one sure at its target at the latest; one no tick takes by 5 minutes before it expires comes back", () => {
  // Posted at 08:50 UTC, the market twice as fast from 09:00 to 10:00
  const at = Date.UTC(2026, 11, 19, 8, 50), h = Math.floor(at / HOUR);
  const tick = (n, id, more) => ({ id: `world-${n}`, mon: { id, shiny: true }, day: '2026-12-19', at, expires: at + 180 * MIN, ready: 0,
    t0: 15, tx: 20, tp: 0, tf: 0, tr: 0.82, tt: 180, ta: 0.25, ...more });
  const g = tradeGame({ worldDay: { d: '2026-12-19', ns: [0, 0, 0] }, speeds: { [h + 1]: 2 }, outs: [
    tick(1, 101, { tf: 1 }),                             // its first tick, 15 minutes on at the speed it went up at
    tick(2, 102),                                        // no tick ever takes it
    tick(3, 201, { sure: true, tt: 30 }),                // sure: ticks at 15, 25 (at 2 from 09:00) and 35, past its target
    // Even odds: the game's draws for world-7 are .617, .629, .953, .543 and .332, its fifth tick at 55
    tick(7, 202, { tp: 0.5, tf: 0.5, tr: 1 }),
    tick(4, 103, { tf: 1, tt: 10, ta: 0 }),              // its first tick past its target, at nothing, and none after
    // world-8's draws .960 and .564: its first tick at 160 (11:30, at 1), the next past 175
    tick(8, 104, { t0: 160, tp: 0.5, tf: 0.5, tr: 1 }),
    tick(5, 105, { ready: at + 40 * MIN, no: false }),   // taken already: the game's answer
  ] });
  assert.deepEqual(endsOf(g, at + 5 * MIN), {
    'world-1': { at: at + 15 * MIN, end: 'done' }, 'world-2': { at: at + 180 * MIN, end: 'back' }, 'world-3': { at: at + 30 * MIN, end: 'done' },
    'world-7': { at: at + 55 * MIN, end: 'done' }, 'world-4': { at: at + 180 * MIN, end: 'back' }, 'world-8': { at: at + 180 * MIN, end: 'back' },
    'world-5': { at: at + 40 * MIN, end: 'done' },
  });
});
test("trades: a shiny posted for a mystery one since v0.6.34 ends as the game's own steps up to its end have it, gone through on a copy", () => {
  const at = Date.UTC(2026, 11, 27, 9), asked = [];
  const myst = (n, id, more) => ({ id: `world-${n}`, mon: { id, shiny: true }, myst: true, pop: 0.5, sure: false, day: '2026-12-27', at, expires: at + 180 * MIN, ...more });
  const g = tradeGame({ worldDay: { d: '2026-12-27', ns: [0, 0, 0] }, outs: [
    myst(1, 101), myst(2, 201, { unlucky: true }), myst(3, 102, { ready: at + 25 * MIN, anyId: 103, mb: 0, no: false }),   // the last one taken already
  ], more: { mystTick: (o, until, pool) => {
    asked.push([o.id, until, Array.from(pool())]);
    Object.assign(o, { mk: 3, mt: at + 30 * MIN }, o.unlucky ? { no: true } : { ready: at + 40 * MIN, anyId: 102, mb: 0, no: false });
  } } });
  g.run('mystPool = (mon) => [mon.id]');
  const before = JSON.stringify(g.state);
  assert.deepEqual(endsOf(g, at + 20 * MIN), {
    'world-1': { at: at + 40 * MIN, end: 'done', myst: true }, 'world-2': { at: at + 180 * MIN, end: 'back', myst: true }, 'world-3': { at: at + 25 * MIN, end: 'done' },
  });
  assert.deepEqual(asked, [['world-1', at + 180 * MIN, [101]], ['world-2', at + 180 * MIN, [201]]]);
  assert.equal(JSON.stringify(g.state), before);
});
test('trades: a mystery shiny is one of the rarity of yours, from the open regions, that trades: of those the ones no shiny of yours is, comes from or can only evolve into, if any', () => {
  const g = tradeGame(), G = g.ns.Game;
  // 103 evolves into 104, 105 into 106, 110 into 111 or 112. 120 is of a region not open yet, 121 does not trade as a shiny
  const kids = { 103: [104], 105: [106], 110: [111, 112] };
  Object.assign(G, {
    DEX: { ...Object.fromEntries([101, 102, 103, 104, 105, 106, 107, 110, 111, 112, 120, 121, 201, 10201].map((id) => [id, {}])), 113: { legendary: true }, 114: { mythical: true }, 115: { unique: true }, 116: { mega: true } },
    PREVO: { 104: { from: 103 }, 106: { from: 105 }, 111: { from: 110 }, 112: { from: 110 } }, familyKids: (id) => kids[id] || [],
    tierIndex: tradeTier, questTrade: (id, shiny) => !(id === 121 && shiny), underMons: () => [{ id: 105, shiny: true }], regionOfDex: (id) => (id >= 120 && id < 121 ? 'later' : 'kanto'),
  });
  g.ns.FORMS.baseOf = (id) => (id >= 10000 ? Math.floor(id / 100) : id);
  g.ns.STORY.REGIONS = [{ key: 'kanto', dex: [1, 119], open: true }, { key: 'later', dex: [120, 120] }];
  g.state.pension = { mons: [{ mon: { id: 104, shiny: true } }] };
  const pool = () => Array.from(g.run('mystPool({ id: 101, shiny: true })'));
  // Shiny 104 at the daycare takes 103 out, 105 in the Underground 106; a plain 107 takes nothing out
  g.state.mons = [{ id: 107 }];
  assert.deepEqual(pool(), [102, 107, 110, 111, 112]);
  // One that evolves into either of two takes neither out; a form's shiny counts for its species
  g.state.mons = [{ id: 110, shiny: true }, { id: 10201, shiny: true }];
  assert.deepEqual(pool(), [107, 111, 112]);
  // None lacked: any of them but its own
  g.state.mons = [102, 107, 110, 111, 112].map((id) => ({ id, shiny: true }));
  assert.deepEqual(pool(), [102, 103, 104, 105, 106, 107, 110, 111, 112]);
});
test("trades: a shiny's chance is that of any of its ticks taking it, over the post's jitter and the market's speed in the hour each tick starts from; one in high demand always, one nobody wants never; the post dialog gives it for each shiny it may offer", () => {
  // Tick k's chance at a demand of n bars, a quarter of it from tick `past` on (past the target); K ticks' chance
  const p = (k, n, past = Infinity) => Math.max(0.009, [0, 0.06, 0.13][n] * 0.82 ** k) * (k >= past ? 0.25 : 1);
  const P = (K, n, past) => 1 - Array.from({ length: K }, (_, k) => 1 - p(k, n, past)).reduce((a, b) => a * b, 1);
  // Hour h and the three after it at speed 1; s at 1 and the four after it at 2
  const h = Date.UTC(2026, 11, 19, 8) / HOUR, s = h + 24, at = (hour, min) => hour * HOUR + min * MIN;
  const demands = { 'a>301': 3, 'b>301': 1, 'c>301': 1, 'd>301': 1, 'e>301': 1 };
  const g = tradeGame({
    demands, speeds: { [s + 1]: 2, [s + 2]: 2, [s + 3]: 2, [s + 4]: 2 },
    mons: [
      { uid: 'a', id: 202, shiny: true, level: 50, rank: 2 }, { uid: 'b', id: 202, shiny: true, level: 50 }, { uid: 'c', id: 202, shiny: true, level: 50 },
      { uid: 'd', id: 202, level: 50 }, { uid: 'e', id: 202, shiny: true, level: 40 }, { uid: 'f', id: 202, shiny: true, level: 50 },
    ],
    delays: { 'a>301': 5, 'b>301': 5, 'c>301': 20, 'd>301': 5, 'e>301': 5 },
  });
  const chance = (n, d, now) => g.run(`takeChance(${n}, ${d}, ${now})`);
  const one = (P(9, 1) + P(8, 1)) / 2;
  near({
    sure: chance(3, 5, at(h, 0)), none: chance(0, 5, at(h, 0)),
    // A 5 minutes' delay: the first tick 15 minutes on, give or take a fifth (12 to 18), then one every 20 up to 175:
    // 9 ticks up to 15, 8 past
    one: chance(1, 5, at(h, 0)),
    // Every 8 minutes: 21 ticks up to 15, 20 past; from the 11th, past the target at 90, at a quarter
    two: chance(2, 5, at(h, 0)),
    // Posted at :50, the first tick 62 to 68 minutes after s, in s + 1 at 2: then every 10 minutes up to 225, 17 ticks
    // up to 65, 16 past
    fast: chance(1, 5, at(s, 50)),
    // At :46, 58 to 64: before 60 the first tick is at 1, the next 20 minutes on and then every 10 up to 221, 16 ticks;
    // from 60 every 10 minutes, 17 up to 61 and 16 past
    straddle: chance(1, 5, at(s, 46)),
    // Posted at 2, the first tick 7.5 minutes on, give or take a fifth, then every 10: 17 ticks
    posted: chance(1, 5, at(s + 1, 10)),
  }, {
    sure: 1, none: 0, one, two: (P(21, 2, 10) + P(20, 2, 10)) / 2, fast: (P(17, 1) + P(16, 1)) / 2,
    straddle: (5 * P(16, 1) + P(17, 1)) / 6, posted: P(17, 1),
  });
  // The least first tick and the slowing go by demand: at 2 bars, slowed 6 times, it is 24 to 36 minutes on, the first
  // past the target the 10th up to 26, the 9th up to 34, then the 8th. At 1 bar, 60 minutes at least, it is 48 to 72
  const C = g.ns.CONFIG.WORLD_TRADE;
  C.SHINY_SLOW = [3, 3, 6, 12];
  near({ two: chance(2, 5, at(h, 0)), one: chance(1, 5, at(h, 0)) }, { two: (2 * P(19, 2, 9) + 5 * P(19, 2, 8) + 3 * P(18, 2, 8) + 2 * P(18, 2, 7)) / 12, one });
  C.SHINY_SLOW = [3, 3, 3, 12];
  C.SHINY_MIN = [3, 60, 3, 12];
  near({ two: chance(2, 5, at(h, 0)), one: chance(1, 5, at(h, 0)) }, { two: (P(21, 2, 10) + P(20, 2, 10)) / 2, one: (7 * P(7, 1) + 17 * P(6, 1)) / 24 });
  C.SHINY_MIN = [3, 3, 3, 12];
  // The dialog: the one shiny of that species, level and rank held, at 3 bars of demand and at 1
  const pc = (x) => +(x * 100).toFixed(1);
  assert.equal(g.run(`postAskHTML(202, 50, 2, 301, 3, ${at(h, 0)})`), '接受率<b>100%</b>');
  demands['a>301'] = 1;
  assert.equal(g.run(`postAskHTML(202, 50, 2, 301, 1, ${at(h, 0)})`), `接受率<b>${pc(one)}%</b>`);
  // Two alike but for their delays: c's first tick 48 to 72 minutes on, 7 ticks up to 55 and 6 past. f, no trainer
  // would want, the one not shiny (d) and the one of another level (e) are not it
  assert.equal(g.run(`postAskHTML(202, 50, 0, 301, 1, ${at(h, 0)})`), `接受率<b>${pc((7 * P(7, 1) + 17 * P(6, 1)) / 24)}–${pc(one)}%</b>`);
  assert.equal(g.run(`postAskHTML(202, 60, 0, 301, 1, ${at(h, 0)})`), '');
  // Alike, but their IVs put c in another demand: only the one in the demand shown counts
  demands['c>301'] = 2;
  assert.equal(g.run(`postAskHTML(202, 50, 0, 301, 1, ${at(h, 0)})`), `接受率<b>${pc(one)}%</b>`);
});
test('trades: the post dialog names the hour of the next day with the best chance once it beats posting now by 3 points, and none for a shiny always taken', () => {
  // The market twice as fast from hour h + 6 to h + 9: a post at h + 6 has all its ticks in it
  const h = Date.UTC(2026, 11, 19, 8) / HOUR, fast = Object.fromEntries([6, 7, 8, 9].map((i) => [h + i, 2]));
  const ask = (speeds, n) => tradeGame({ speeds, mons: [{ uid: 'a', id: 202, shiny: true, level: 50 }], delays: { 'a>301': 5 }, demands: { 'a>301': n } }).run(`postAskHTML(202, 50, 0, 301, ${n}, ${h * HOUR})`);
  const at = new Date((h + 6) * HOUR).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const [, now, when, then] = /^接受率<b>([\d.]+)%<small>(\d\d:\d\d) 挂出 ([\d.]+)%<\/small><\/b>$/.exec(ask(fast, 1)) || [];
  assert.equal(when, at);
  assert.ok(then - now > 3, `${now} ${then}`);
  assert.equal(ask({}, 1), `接受率<b>${now}%</b>`);
  assert.equal(ask(fast, 3), '接受率<b>100%</b>');
});
test('trades: a later hour past the day\'s turn counts with that day\'s demand and delay, as the bonus of the newest region\'s species shrinks by the day', () => {
  // The game's own reckoning, for any time: the bonus 1 + 2 × 0.5^(days / 18), the IVs worth a tenth more
  const h = Date.UTC(2026, 11, 19, 8) / HOUR, turn = h + 16, rules = { SHINY_DEMAND: [0.45, 0.8, 2.5], SHINY_WAIT: 1.5, BASE: 8, K: 2.5, MIN: 1 };
  const play = (newest, worth, speeds = {}) => {
    const bonus = (t) => 1 + 2 * 0.5 ** (Math.floor((t - Date.UTC(2026, 11, 7)) / (24 * HOUR)) / 18), clock = h * HOUR;
    const base = { 202: worth, 301: 1 }, score = (id, t) => base[id] * (id === newest ? bonus(t) : 1);
    const monScore = (m) => m.id * (1 + m.level / 100) * (m.ivs ? 1.1 : 1);
    const ratio = (m, want, t) => score(m.id, t) / score(want, t) * 1.1;
    const demand = (m, want, t = clock) => rules.SHINY_DEMAND.filter((x) => ratio(m, want, t) >= x).length;
    const delay = (m, want, t = clock) => Math.max(rules.MIN, rules.BASE * (rules.SHINY_WAIT / 1.2 / ratio(m, want, t)) ** rules.K);
    const mon = { uid: 'a', id: 202, shiny: true, level: 50, ivs: [31, 31, 31, 31, 31, 31] };
    const g = tradeGame({ speeds, mons: [mon], more: { isLast: (id) => id === newest, shinyLast: (t = clock) => bonus(t), score: (id) => +id, monScore, shinyScore: (id) => score(id, clock),
      shinyDemand: (m, want) => demand(m, want), delayMin: (m, want) => delay(m, want) } });
    Object.assign(g.ns.CONFIG.WORLD_TRADE, rules);
    const chance = (hour) => +(g.run(`takeChance(${demand(mon, 301, hour * HOUR)}, ${delay(mon, 301, hour * HOUR)}, ${hour * HOUR})`) * 100).toFixed(1);
    return { n: [demand(mon, 301), demand(mon, 301, turn * HOUR)], chance, text: g.run(`postAskHTML(202, 50, 0, 301, ${demand(mon, 301)}, ${clock})`) };
  };
  const at = new Date(turn * HOUR).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  // Wanting the newest region's, whose bonus has shrunk by then: from the turn of the day on, worth a second bar
  const up = play(301, 0.79 / 1.1 * (1 + 2 * 0.5 ** (12 / 18)));
  assert.deepEqual(up.n, [1, 2]);
  assert.equal(up.text, `接受率<b>${up.chance(h)}%<small>${at} 挂出 ${up.chance(turn)}%</small></b>`);
  // Giving it: down to one bar by then, so that a market twice as fast from 2 hours later on, which no trade posted
  // before the turn of the day lives to see, is no better than now
  const fast = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [turn + 2 + i, 2])), down = play(202, 0.81 / 1.1 / (1 + 2 * 0.5 ** (12 / 18)), fast);
  assert.deepEqual(down.n, [2, 1]);
  assert.equal(down.text, `接受率<b>${down.chance(h)}%</b>`);
});
test("trades: on a computer whose clock is off, trades and the market go by the game's clock, and their times are shown as the computer's will have them", () => {
  // 00:05 in Paris by the game's clock, 23:35 the day before by the computer's, half an hour slow
  const skew = 30 * MIN, now = Date.UTC(2026, 11, 19, 23, 5), h = Math.floor(now / HOUR), clock = { steady: () => now, skew };
  const text = (at, by = skew) => new Date(at - by).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const g = tradeGame({ clock, worldDay: { d: '2026-12-20', ns: [0, 0, 1] }, speeds: { [h + 5]: 3 }, delays: { 'a>301': 5 }, demands: { 'a>301': 1 }, mons: [{ uid: 'a', id: 202, shiny: true, level: 50 }],
    outs: [{ id: 'w', mon: { id: 302, shiny: true }, day: '2026-12-20', ready: now + 40 * MIN, expires: now + 180 * MIN }] });
  // The new day's rare shiny trade is used up already
  assert.equal(g.run("worldEndText(worldEnds().get('w'))"), `${text(now + 40 * MIN)} 次数用完，会退回`);
  g.ns.WorldTrade.moodLevel = (t) => (Math.floor(t / HOUR) === h + 5 ? 3 : 1);
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(marketRuns().map((r) => r.at))')), [h * HOUR, (h + 5) * HOUR, (h + 6) * HOUR]);
  assert.match(g.run('postAskHTML(202, 50, 0, 301, 1)'), new RegExp(`<small>${text((h + 5) * HOUR)} 挂出`));
  // The computer's clock put back by some ms leaves them as far apart: a whole hour is not shown as the minute before it
  clock.skew = 5;
  assert.match(g.run('postAskHTML(202, 50, 0, 301, 1)'), new RegExp(`<small>${text((h + 5) * HOUR, 0)} 挂出`));
});
test("trades: the market ahead has an entry for each change of its mood over 24 hours, on the game's own reading; none from a game without it", () => {
  const h = Date.UTC(2026, 11, 19, 8) / HOUR, levels = { [h]: 2, [h + 1]: 2, [h + 2]: 0, [h + 5]: 3, [h + 24]: 3 };
  const g = tradeGame({ moods: { [h + 5]: 4 }, speeds: { [h + 5]: 3 } });
  const runs = () => JSON.parse(g.run(`JSON.stringify(marketRuns(${h * HOUR + 20 * MIN}))`)).map((r) => [r.at / HOUR - h, r.end / HOUR - h, r.lv, r.mood, r.speed]);
  g.ns.WorldTrade.moodLevel = (t) => levels[Math.floor(t / HOUR)] ?? 1;
  assert.deepEqual(runs(), [[0, 2, 2, 1, 1], [2, 3, 0, 1, 1], [3, 5, 1, 1, 1], [5, 6, 3, 4, 3], [6, 24, 1, 1, 1]]);
  g.ns.WorldTrade.moodLevel = () => null;
  assert.deepEqual(runs(), []);
});

// ---------- Training tried out on a fight ----------
test("training: the team it starts from has the chance on the fight's card, a change is played on copies, and once the fight is worked out again it starts from the new best team with the changes still to make", async () => {
  // Mewtwo's 100 and five others' 10 against 140 to 230, by the run; each rank adds 10
  let g = null;
  const power = (u) => { const m = g.ns.Game.S.mons.find((x) => x.uid === u); return m.power + 10 * (m.rank || 0); };
  g = battleGame({ elite: true, need: () => 140, mons: cxBox().map((m) => ({ ...m, level: 100 })), globals: { setInterval: () => 0, clearInterval: () => {} },
    rule: (team, seed) => team.reduce((sum, u) => sum + power(u), 0) >= 140 + (seed % 10) * 10 });
  g.ns.CONFIG.UNDERGROUND = { RANK_STAT: 1.15 };
  const key = 'elite:145:1', wins = (of) => g.run(`btTry.res.get(trySig(btTry.${of})).wins`), eds = () => JSON.parse(g.run('JSON.stringify(btTry.slots.map((s) => [s.mon.uid, s.ed]).filter(([, ed]) => Object.keys(ed).length))'));
  await computeOf(g, key);
  assert.equal(g.run(`btRes['${key}'].best.wins`), 12);
  const save = JSON.stringify(g.state);
  g.run(`tryToggle('${key}')`);
  await searched(g);
  assert.equal(wins('from'), 12);
  // Mewtwo, the first place, at rank V, and the next one at II: 220
  g.run(`btTry.sel = btTry.slots.findIndex((s) => s.mon.uid === 'mewtwo'); tryDo('rank', '5'); btTry.sel = btTry.slots.findIndex((s) => s.mon.uid === 'f1'); tryDo('rank', '2')`);
  await searched(g);
  assert.deepEqual([wins('slots'), wins('from'), JSON.stringify(g.state) === save], [54, 12, true]);
  // Mewtwo is brought to rank V in the game: 200, with only the other's change left to make
  g.state.mons.find((m) => m.uid === 'mewtwo').rank = 5;
  await computeOf(g, key);
  g.run('tryRun()');   // as each tick does
  await searched(g);
  assert.deepEqual([eds(), wins('from'), wins('slots')], [[['f1', { rank: 2 }]], 42, 54]);
  g.run(`tryToggle('${key}')`);
  assert.equal(g.run('btTry'), null);
});
test("training: the box leaves out the team's own and those the fight has no room for, goes by its filters and orders from its first page on, and stays on its page while an emptied team is filled; the save is left alone", async () => {
  // Mewtwo and six others, Lugia, a legendary as Mewtwo is, and sixty weak ones: one in ten shiny, one in four a favourite
  const weak = Array.from({ length: 60 }, (_, i) => ({ uid: `x${i}`, id: 10 + i, power: 1, level: 40 + ((i * 7) % 60), caughtAt: 1000 + ((i * 13) % 61), ...(i % 10 ? {} : { shiny: true }), ...(i % 4 ? {} : { fav: true }) }));
  const g = battleGame({ elite: true, need: () => 140, globals: { setInterval: () => 0, clearInterval: () => {} },
    mons: [...cxBox().map((m) => ({ ...m, level: 100, caughtAt: 1 })), { uid: 'lugia', id: 249, power: 1, level: 100, caughtAt: 2 }, ...weak] });
  const key = 'elite:145:1', list = () => Array.from(g.run('tryList(tryFight(btTry.key), btTry).map((z) => z.m.uid)')), at = () => Array.from(g.run('[btTry.slots.length, btTry.sel, btTry.box.page, btTry.pick]'));
  await computeOf(g, key);
  const save = JSON.stringify(g.state);
  g.run(`tryToggle('${key}')`);
  await searched(g);
  const team = Array.from(g.run('btTry.slots.map((s) => s.mon.uid)')), place = (u) => g.run(`btTry.sel = btTry.slots.findIndex((s) => s.mon.uid === '${u}'); tryDo('pick')`);
  assert.ok(team.includes('mewtwo'));
  place('mewtwo');
  await until(g, '!!btTry.pool', 'the box was rated');
  // In Mewtwo's place Lugia may go, beside Mewtwo not
  assert.deepEqual([list().length, list().includes('lugia'), list().some((u) => team.includes(u))], [68 - team.length, true, false]);
  place(team.find((u) => u !== 'mewtwo'));
  assert.equal(list().includes('lugia'), false);
  g.run("tryDo('page', '1'); tryDo('box', 'shiny')");
  assert.deepEqual([list().sort(), at()[2]], [['x0', 'x10', 'x20', 'x30', 'x40', 'x50'], 0]);
  g.run("tryDo('box', 'fav')");
  assert.deepEqual(list().sort(), ['x0', 'x20', 'x40']);
  g.run("tryDo('box', 'shiny'); tryDo('box', 'fav'); tryDo('page', '1'); tryAsk('sort', 'recent')");
  const dates = list().map((u) => g.state.mons.find((m) => m.uid === u).caughtAt);
  assert.deepEqual([dates, at()[2], g.values.get('cc-trySort')], [[...dates].sort((a, b) => b - a), 0, '"recent"']);
  // Emptied, then six from its second page, one after the other
  g.run("tryDo('clear'); tryDo('page', '1')");
  assert.deepEqual(at(), [0, 0, 1, true]);
  const taken = [];
  for (let n = 1; n <= 6; n++) {
    taken.push(list()[25]);
    g.run(`tryDo('take', '${taken.at(-1)}')`);
    assert.deepEqual(at(), n < 6 ? [n, n, 1, true] : [6, 5, 0, false]);
    assert.ok(n === 6 || !list().some((u) => taken.includes(u)));
  }
  assert.deepEqual(Array.from(g.run('btTry.slots.map((s) => s.mon.uid)')), taken);
  await searched(g);
  assert.equal(JSON.stringify(g.state), save);
});
test("training: Undo gives a place back the Pokémon it was taken from, however the places moved since, while the fight lets that one in beside the others, or else its own with nothing changed; with neither to give back there is none", async () => {
  const g = battleGame({ elite: true, need: () => 140, globals: { setInterval: () => 0, clearInterval: () => {} },
    mons: [...cxBox().map((m) => ({ ...m, level: 100 })), { uid: 'lugia', id: 249, power: 1, level: 100 }, { uid: 'x', id: 10, power: 1, level: 100 }, { uid: 'y', id: 11, power: 1, level: 100 }] });
  await computeOf(g, 'elite:145:1');
  g.run("tryToggle('elite:145:1')");
  await searched(g);
  const team = () => Array.from(g.run('btTry.slots.map((s) => s.mon.uid)')), undo = () => g.run('!!tryWas(tryFight(btTry.key), btTry, btTry.sel)');
  const put = async (i, u) => {
    g.run(`tryDo('slot', ${i}); tryDo('pick')`);
    await until(g, '!!btTry.pool', 'the box was rated');
    g.run(`tryList(tryFight(btTry.key), btTry); tryDo('take', '${u}')`);
    assert.equal(team()[i], u);
  };
  const from = team(), legend = from.indexOf('mewtwo'), plain = legend ? 0 : 1;
  g.run("tryDo('slot', 0)");
  assert.equal(undo(), false);
  // The first taken out, the one now first swapped twice: that one comes back
  g.run("tryDo('drop')");
  await put(0, 'x');
  await put(0, 'y');
  assert.equal(undo(), true);
  g.run("tryDo('undo')");
  assert.deepEqual([team(), undo()], [from.slice(1), false]);
  // Its legendary swapped out and another put in: the fight takes one, so the first does not come back
  g.run("tryDo('reset')");
  await put(legend, 'x');
  await put(plain, 'lugia');
  g.run(`tryDo('slot', ${legend})`);
  assert.equal(undo(), false);
  g.run("tryDo('undo')");
  assert.equal(team()[legend], 'x');
  // One put in an empty place: only what is changed on it
  g.run("tryDo('reset'); tryDo('slot', 5); tryDo('drop')");
  await put(5, 'y');
  assert.equal(undo(), false);
  g.run("tryDo('rank', '2')");
  assert.equal(undo(), true);
  g.run("tryDo('undo')");
  assert.deepEqual([team()[5], g.run('JSON.stringify(btTry.slots[5].ed)'), undo()], ['y', '{}', false]);
});
test("training: full level evolves a Pokémon only into one the box does not hold, as the game does, and no change puts one twice in a team", async () => {
  const g = battleGame({ need: () => 200, globals: { setInterval: () => 0, clearInterval: () => {} }, mods: () => ({ EVOLUTIONS: { 148: [{ to: 149, level: 55 }] }, Underground: { unlocked: () => true } }),
    mons: [{ uid: 'a', id: 10, power: 100, level: 100 }, { uid: 'b', id: 10, shiny: true, power: 100, level: 100 }, { uid: 'dragonair', id: 148, power: 1, level: 40 }, { uid: 'dragonite', id: 149, power: 1, level: 100 }] });
  const G = g.ns.Game, beingOf = (m) => m && `${m.shiny ? 'shiny' : 'mon'}:${m.id}`;
  Object.assign(G, { beingOf, holdsOne: (list, m) => list.some((u) => beingOf(G.getMon(u)) === beingOf(m)), levelEvolutions: (m) => (G.S.mons.some((o) => o.uid !== m.uid && o.id === 149) ? [] : [{ to: 149 }]) });
  g.ns.CONFIG.UNDERGROUND = { RANK_STAT: 1.15, RANK_MAX: 5 };
  const key = g.run('btFights()[0].key');
  await computeOf(g, key);
  g.run(`tryToggle('${key}')`);
  await searched(g);
  const grown = () => g.run("tryMon({ mon: { uid: 'dragonair', id: 148, level: 40 }, ed: { full: true } }).id");
  assert.equal(grown(), 148);
  g.run("btTry.base.mons = btTry.base.mons.filter((m) => m.uid !== 'dragonite')");
  assert.equal(grown(), 149);
  // A plain one and a shiny one of a kind may go together, two shiny ones not
  g.run("btTry.sel = btTry.slots.findIndex((s) => s.mon.uid === 'a'); tryDo('shiny')");
  assert.equal(g.run('JSON.stringify(btTry.slots[btTry.sel].ed)'), '{}');
  g.run("btTry.slots = btTry.slots.filter((s) => s.mon.uid !== 'b'); btTry.sel = btTry.slots.findIndex((s) => s.mon.uid === 'a'); tryDo('shiny')");
  assert.equal(g.run('JSON.stringify(btTry.slots[btTry.sel].ed)'), '{"shiny":true}');
  await searched(g);
});
test("training: from 80% on, the one Pokémon to train is looked for in the whole box, each trained to the full in the place of the weakest, one of the team in its own; the best first, Try puts it in or takes it out again, and finding again goes on from there; × leaves a species as it is and finds the others", async () => {
  // A team is as strong as its powers, a fifth more for each rank. The best one, 1476, wins 48 runs of 60, those asking
  // 1450; its last at rank V makes 1520, one of the box there at rank V 1540, a weak one 1340; old is at rank V already.
  // twin, of the last's kind and stronger trained (1524), takes more to train: both are shown
  const strong = (m) => m.power * (1 + (m.rank || 0) / 5), need = (seed) => ({ 0: 1530, 5: 1500 })[seed % 10] || 1450;
  const mons = [1, 2, 3, 4, 5].map((id) => ({ uid: `ready${id}`, id, power: 130, rank: 5, level: 100 })).concat({ uid: 'mine', id: 6, power: 110, rank: 3, level: 100 }, { uid: 'raw', id: 7, power: 120, level: 100 }, { uid: 'twin', id: 6, power: 112, level: 100 }, { uid: 'weak', id: 8, power: 20, level: 100 }, { uid: 'old', id: 9, power: 60, rank: 5, level: 100 });
  const g = battleGame({ mons, need, strong, globals: { setInterval: () => 0, clearInterval: () => {} }, mods: () => ({ Underground: { unlocked: () => true, rankKeys: () => ['water:1'] } }) });
  g.ns.CONFIG.UNDERGROUND = { RANK_STAT: 1.15, RANK_MAX: 5, GEM_PRICE: [100, 170, 340, 1000, 5000] };
  g.ns.Adventure.counterParts = (m) => ({ value: strong(m), dot: 0, para: 0 });
  g.ns.Game.beingOf = (m) => m.id;
  const save = JSON.stringify(g.state), found = () => JSON.parse(g.run('JSON.stringify([btTry.find.ref.wins, btTry.find.list.map((it) => [it.slots[it.i].mon.uid, btTry.find.team[it.i]?.mon.uid, it.slots[it.i].ed.rank, it.r.wins])])'));
  await computeOf(g, 'zone:145');
  g.run("tryToggle('zone:145')");
  await searched(g);
  g.run("tryDo('find')");
  await searched(g);
  assert.deepEqual(found(), [48, [['raw', 'mine', 5, 60], ['twin', 'mine', 5, 54], ['mine', 'mine', 5, 54]]]);
  const team = () => JSON.parse(g.run('JSON.stringify(btTry.slots.map((s) => [s.mon.uid, s.ed.rank ?? 0]).filter(([u, r]) => r || !u.startsWith("ready")))')), at = (u) => g.run(`tryDo('use', String(btTry.find.list.findIndex((it) => it.slots[it.i].mon.uid === '${u}')))`);
  at('mine');
  assert.deepEqual(team(), [['mine', 5]]);
  at('raw');
  assert.deepEqual(team(), [['raw', 5]]);
  at('raw');
  assert.deepEqual(team(), [['mine', 0]]);
  // ×, with the one it is on tried on: the team is as it was before that, and the others are found; both of a species go
  // at once, and pressed again under the button it is trained again
  at('raw');
  const skip = async (id) => { g.run(`tryDo('skip', '${id}')`); await searched(g); return [found()[1].map(([u]) => u), team(), g.values.get('cc-trySkip')]; };
  assert.deepEqual(await skip(7), [['twin', 'mine'], [['mine', 0]], '[7]']);
  assert.deepEqual(await skip(6), [[], [['mine', 0]], '[7,6]']);
  assert.deepEqual(await skip(7), [['raw'], [['mine', 0]], '[6]']);
  assert.deepEqual(await skip(6), [['raw', 'twin', 'mine'], [['mine', 0]], '[]']);
  at('raw');
  await searched(g);
  g.run("tryDo('find')");
  await searched(g);
  assert.deepEqual([found()[0], JSON.stringify(g.state) === save], [60, true]);
});

test('battles: one of yours goes in before one a friend lends that does no better, even with the borrowed one in the team now', async () => {
  const lent = lentMon(100), g = battleGame({ mons: [...fillers(), { uid: 'own', id: 381, level: 100, power: 100 }], need: () => 140, zoneTeam: [lent.uid, 'f1', 'f2', 'f3', 'f4', 'f5'], globals: { setInterval: () => 0, clearInterval: () => {} } });
  g.state.fl = { used: {}, copies: { [lent.uid]: lent } };
  const res = await battleOf(g, 'zone');
  assert.deepEqual([res.now.wins, res.best.wins], [60, 60]);
  assert.deepEqual([res.best.uids.includes('own'), res.best.uids.includes(lent.uid)], [true, false]);
});
test('training: one caught since the editor was opened is found too, with what was changed on the team kept', async () => {
  // Six at rank V win nothing, with the one caught later in for one of them every run
  const strong = (m) => m.power * (1 + (m.rank || 0) / 5), mons = [1, 2, 3, 4, 5, 6].map((id) => ({ uid: `ready${id}`, id, power: 100, rank: 5, level: 100 }));
  const g = battleGame({ need: () => 1300, mons, strong, globals: { setInterval: () => 0, clearInterval: () => {} }, mods: () => ({ Underground: { unlocked: () => true, rankKeys: () => ['water:1'] } }) });
  g.ns.CONFIG.UNDERGROUND = { RANK_STAT: 1.15, RANK_MAX: 5, GEM_PRICE: [100, 170, 340, 1000, 5000] };
  g.ns.Adventure.counterParts = (m) => ({ value: strong(m), dot: 0, para: 0 });
  await computeOf(g, 'zone:145');
  g.run("tryTrain('zone:145')");
  await searched(g);
  assert.equal(g.run('btTry.find.plan.never'), true);
  g.run("btTry.sel = 0; tryDo('shiny')");
  await searched(g);
  const team = () => JSON.parse(g.run('JSON.stringify(btTry.slots.map((s) => [s.mon.uid, s.ed]))')), was = team();
  g.state.mons.push({ uid: 'caught', id: 20, power: 200, rank: 5, level: 100 });
  g.run("tryDo('find')");
  assert.deepEqual(team(), was);
  await searched(g);
  assert.deepEqual([g.run("btTry.find.plan.slots.some((s) => s.mon.uid === 'caught')"), g.run('btTry.find.plan.r.wins')], [true, 60]);
});
test('training: what is caught while the editor is open leaves the place picked, a rank set lower and a search under way alone', async () => {
  const strong = (m) => m.power * (1 + (m.rank || 0) / 5), mons = [1, 2, 3, 4, 5, 6].map((id) => ({ uid: `ready${id}`, id, power: 100, rank: 5, level: 90 }));
  const g = battleGame({ need: () => 1300, mons, strong, globals: { setInterval: () => 0, clearInterval: () => {} }, mods: () => ({ Underground: { unlocked: () => true, rankKeys: () => ['water:1'] } }) });
  g.ns.CONFIG.UNDERGROUND = { RANK_STAT: 1.15, RANK_MAX: 5, GEM_PRICE: [100, 170, 340, 1000, 5000] };
  g.ns.Adventure.counterParts = (m) => ({ value: strong(m), dot: 0, para: 0 });
  await computeOf(g, 'zone:145');
  g.run("tryToggle('zone:145')");
  await searched(g);
  const uids = () => Array.from(g.run('btTry.slots.map((s) => s.mon.uid)')), was = uids(), caught = (id) => g.state.mons.push({ uid: `caught${id}`, id, power: 200, rank: 5, level: 100 });
  // The fourth picked, nothing changed yet
  g.run("tryDo('slot', 3)");
  caught(20);
  g.run("tryDo('pick')");
  await searched(g);
  g.run("tryList(tryFight(btTry.key), btTry); tryDo('take', 'caught20')");
  assert.deepEqual(uids(), was.map((u, i) => (i === 3 ? 'caught20' : u)));
  g.run("tryDo('slot', 1); tryDo('rank', 3)");
  caught(21);
  g.run("tryDo('pick')");
  assert.deepEqual([g.run('btTry.sel'), g.run('JSON.stringify(btTry.slots[1].ed)')], [1, '{"rank":3}']);
  g.run("tryDo('back'); tryDo('find')");
  caught(22);
  g.run("tryDo('slot', 0)");
  assert.equal(g.run('btTry.find.on'), true);
  g.run("tryDo('pick')");
  assert.deepEqual([g.run('btTry.sel'), g.run('btTry.find.on')], [0, true]);
  await searched(g);
  assert.deepEqual([g.run('btTry.find.on'), g.run('btTry.failed')], [false, false]);
});
test("training: what to train is the least that wins 80% of the runs: from the strongest team with all of it trained, those trained already come in for as long as it holds; short of that at most, the goal is just under the most there is; when nothing ever wins it says so, and the card shows the team that gets furthest; a species left as it is is not trained, and the others are", async () => {
  // Six at rank V, six stronger ones at none: a team is as strong as its powers, a fifth more for each rank
  const mons = [1, 2, 3, 4, 5, 6].map((id) => ({ uid: `ready${id}`, id, power: 100, rank: 5, level: 100 })).concat([11, 12, 13, 14, 15, 16].map((id) => ({ uid: `raw${id}`, id, power: 130, level: 100 })));
  const planOf = async (need, then = () => {}) => {
    const strong = (m) => m.power * (1 + (m.rank || 0) / 5);
    const g = battleGame({ need, mons, strong, globals: { setInterval: () => 0, clearInterval: () => {} }, mods: () => ({ Underground: { unlocked: () => true, rankKeys: () => ['water:1'] } }) });
    g.ns.CONFIG.UNDERGROUND = { RANK_STAT: 1.15, RANK_MAX: 5, GEM_PRICE: [100, 170, 340, 1000, 5000] };
    g.ns.Adventure.counterParts = (m) => ({ value: strong(m), dot: 0, para: 0 });
    const save = JSON.stringify(g.state);
    await computeOf(g, 'zone:145');
    const row = rowOf(g, '(x) => x.key === "zone:145"');
    g.run("tryTrain('zone:145')");
    await searched(g);
    assert.equal(JSON.stringify(g.state), save);
    const plan = JSON.parse(g.run('JSON.stringify({ ...btTry.find.plan, slots: btTry.find.plan.slots?.map((s) => [s.mon.uid.replace(/\\d+/, \'\'), s.ed.rank ?? null]).sort() })'));
    await then(g);
    return { row, plan };
  };
  // Four at rank V already and two of the others trained: 1320 of the 1300 asked, one fewer 1260
  const least = [...Array(2).fill(['raw', 5]), ...Array(4).fill(['ready', null])];
  const { row, plan } = await planOf(() => 1300);
  assert.match(row, /最接近[\s\S]*打到[\s\S]*data-try-train="zone:145"/);
  assert.deepEqual([plan.slots, plan.r.wins, plan.goal, plan.most], [least, 60, 0.8, 1]);
  const some = (await planOf((seed) => (seed % 5 < 3 ? 1300 : 1e9))).plan;
  assert.deepEqual([some.slots, some.r.wins, Math.round(100 * some.most), Math.round(100 * some.goal)], [least, 36, 60, 55]);
  assert.equal((await planOf(() => 1e9)).plan.never, true);
  // One after another left as it is, with the plan tried on: others are trained for the same wins each time, from the
  // team as it was before, until one is left, which wins nothing; the last one back, so is the plan of before, unplayed
  let runs = 0;
  await planOf(() => (runs++, 1300), async (g) => {
    const trained = () => JSON.parse(g.run('JSON.stringify(btTry.find.plan.slots?.filter((s) => s.ed.rank).map((s) => s.mon.id) ?? null)')), left = [];
    const skip = async (id) => { g.run(`tryDo('skip', '${id}')`); await searched(g); return trained(); };
    let last = null;
    for (let by = trained(); by; by = await skip(left.at(-1))) {
      assert.deepEqual([by.some((id) => left.includes(id)), g.run('btTry.find.plan.r.wins')], [false, 60]);
      g.run("tryDo('use', 'plan')");
      left.push((last = by)[0]);
    }
    assert.deepEqual([left.length, g.run('btTry.find.plan.never && btTry.find.plan.but'), g.run('trySig(btTry.slots) === trySig(btTry.from)')], [5, true, true]);
    const was = runs;
    assert.deepEqual([await skip(left.pop()), runs - was], [last, 0]);
  });
});
test('training: with only what you hold, it finds what the gems are enough for, those of the tier below fused, all of the team out of one stock; without that, it tells how many are short', async () => {
  // Six at rank V, six stronger ones at none, each taking 15 gems to rank V: a team wins with two of them trained
  const mons = [1, 2, 3, 4, 5, 6].map((id) => ({ uid: `ready${id}`, id, power: 100, rank: 5, level: 100 })).concat([11, 12, 13, 14, 15, 16].map((id) => ({ uid: `raw${id}`, id, power: 130, level: 100 })));
  const strong = (m) => m.power * (1 + (m.rank || 0) / 5), Underground = { unlocked: () => true, rankKeys: () => ['water:1'], fuseTo: (k) => (k === 'water:0' ? 'water:1' : null), fuseCost: () => 3 };
  const planOf = async (gems) => {
    const g = battleGame({ need: () => 1300, mons, strong, globals: { setInterval: () => 0, clearInterval: () => {} }, mods: () => ({ Underground }) });
    g.ns.CONFIG.UNDERGROUND = { RANK_STAT: 1.15, RANK_MAX: 5, GEM_PRICE: [100, 170, 340, 1000, 5000] };
    g.ns.Adventure.counterParts = (m) => ({ value: strong(m), dot: 0, para: 0 });
    g.state.under = { gems };
    await computeOf(g, 'zone:145');
    g.run("tryTrain('zone:145')");
    await searched(g);
    // Whether nothing wins, else the team, what a rank up of it takes and how many gems it is short of in all
    const plan = () => JSON.parse(g.run(`(({ never, slots }) => JSON.stringify(never ?? [slots.map((s) => [s.mon.uid.replace(/\\d+/, ''), s.ed.rank ?? null]).sort(), tryCosts(slots.find((s) => s.ed.rank)).rank, tryBill(slots).gems]))(btTry.find.plan)`));
    return { g, plan, async have() { g.run("tryDo('have')"); await searched(g); } };
  };
  const least = [...Array(2).fill(['raw', 5]), ...Array(4).fill(['ready', null])];
  const rank = { keys: ['water:1'], need: 15, have: 5, fuse: 10 };
  // 5 held and 25 fused: just enough for both
  const some = await planOf({ 'water:0': 75, 'water:1': 5 });
  await some.have();
  assert.deepEqual([some.plan(), some.g.values.get('cc-tryHave')], [[least, rank, 0], 'true']);
  // Fifteen fewer in the tier below are five short, so with only these no team wins
  const few = await planOf({ 'water:0': 60, 'water:1': 5 });
  assert.deepEqual(few.plan(), [least, rank, 5]);
  await few.have();
  assert.equal(few.plan(), true);
  await few.have();
  assert.deepEqual(few.plan(), [least, rank, 5]);
});

// ---------- The title screen: what the time away brings ----------
// The title screen over a save left at a legend's ✦, its line (its look and what it says) read once the time away is
// played. The port is the test's own: played in two goes, it ends as ends has it for the dice, those of the moment the
// save was left, and notes what it was asked for (and, of a Tower run, the week's record on the copy it plays). rests:
// each time a run's cache was emptied, with the run its module was given to end and whether on the save itself.
const titleSource = source.slice(source.indexOf('  // ---------- The title screen:'), source.indexOf('  // ---------- Rendering'));
function titleGame(ends) {
  const asked = [], rests = [];
  let dice = null, line = null;
  const module = (kind) => ({ finish: () => { const S = g.ns.Game.S; rests.push([kind, S[kind].run, S === g.state]); } });
  const g = game({ more: () => ({ LegendZones: { get: (id) => ({ id, wb: id === 493 }) }, Clock: { sure: true }, Cloud: { checking: false }, Roaming: {}, WEATHER: {}, Raids: {}, FriendLend: { isCopy: (u) => u.startsWith('f:'), friendOf: (uid) => ({ uid }) }, WorldBoss: {}, MegaRaid: { capDone: () => false }, Tower: module('tower'), CandyRun: module('candy'), MegaChapters: { RAIDS: [{ key: 'gyaradosite', mega: 71301 }] } }), globals: {
    port: { away: (adv, from, every, steps, loose) => {
      let goes = 0;
      asked.push({ dice, from, every, steps, loose, ...(adv.tower && !adv.tower.kind ? { record: g.ns.Game.S.tower.best.floor } : {}) });
      // Under the weather of a roaming legend, where a test has them, as that has it
      return { out: { won: 0, lost: 0, tied: null, ...(ends[dice]?.[g.ns.WEATHER.current?.() || 'own'] ?? ends[dice]) }, run: () => ++goes > 1 };
    } },
  } });
  const go = { parentElement: { querySelector: () => line }, after: (el) => { line = el; } };
  g.document.querySelector = (sel) => (sel === '.title-fx .ti-go' ? go : null);
  g.document.createElement = () => ({ dataset: {}, remove() { line = null; } });
  Object.assign(g.state, { team: ['a', 'b'], mons: [{ uid: 'a', id: 644 }, { uid: 'b', id: 248 }] });
  Object.assign(g.adv, { zone: { id: 145, foe: 145, chroma: 2 }, nodes: [{ type: 'static', weather: null }] });
  Object.assign(g.ns.Game, {
    activeTeam: () => g.state.team, teamMons: () => g.state.mons, getMon: (u) => g.state.mons.find((m) => m.uid === u),
    awayDice: (x) => x, setDice: (d) => { dice = d; }, setClock: () => {},
    sandbox: (state, fn) => { const real = g.ns.Game.S; g.ns.Game.S = state; try { return fn(); } finally { g.ns.Game.S = real; } },
  });
  Object.assign(g.ns.CONFIG, { ACTION_MS: 2800, OFFLINE_STEP_MS: 1120, OFFLINE_MAX_MS: 8 * HOUR });
  g.ns.Adventure.speed = () => 1;
  g.run(`${escSource}
    const hourText = (at) => String(Math.floor(at / 60000)), spr = () => '', itemSrc = String, BT_TOWER_PIC = 'tower', helpBtn = () => '', morph = (el, html) => { el.html = html; }, hydrate = () => {}, loadNames = () => {}, setInterval = () => 1, clearInterval = () => {};
    ${titleSource}
    btEngine = () => port;`);
  const say = () => line && [line.className, ...line.html.match(/<(b|small)>.*?<\/\1>/g).map((x) => x.replace(/<[^>]*>/g, ''))];
  return { g, asked, rests, say, head: () => line.html.match(/<span>(.*?)<\/span>/)[1], async shown() {
    g.run('decorateTitle()');
    for (let i = 0; i < 5; i++) {
      await new Promise((resolve) => setImmediate(resolve));
      for (const [id, x] of [...g.timers]) { g.timers.delete(id); x.fn(); }
    }
    return say();
  } };
}
test("title: left at a ✦, the line under Continue says from when on the time away holds the catch and by when to enter, as the port plays it from the moment the save was left; left anew it is worked out anew, those too many of which are equally fast are named, and at any other step there is none", async () => {
  // The hours said are minutes counted from m, the one it was left at
  const left = Math.floor(Date.now() / MIN) * MIN - 3 * MIN, m = left / MIN, long = left - 10 * HOUR;
  const t = titleGame({ [left]: { end: 'caught', steps: 1000 }, [left + 1]: { end: 'caught', steps: 3 }, [left + 2]: { end: 'tie', steps: 5, tied: [644, 248, 245] },
    [left + 3]: { end: 'tie', steps: 1000, tied: [248, 245, 145] }, [left + 4]: { end: null, steps: 25715 }, [long]: { end: 'caught', steps: 25000 }, [long + 1]: { end: 'turn', steps: 900 } });
  const from = (last) => { t.g.state.lastTick = last; return t.shown(); };
  t.g.state.lastTick = left;
  t.g.run('decorateTitle()');
  assert.deepEqual([t.head(), t.say()], ['离线预测 · 145 ✦', ['cc-cast', '正在算什么时候能抓到…']]);
  // Nothing is sure before the game's clock is set and the save online looked at
  t.g.ns.Clock.sure = false;
  assert.deepEqual(await t.shown(), ['cc-cast', '正在算什么时候能抓到…']);
  Object.assign(t.g.ns.Clock, { sure: true }); t.g.ns.Cloud.checking = true;
  assert.deepEqual(await t.shown(), ['cc-cast', '正在算什么时候能抓到…']);
  t.g.ns.Cloud.checking = false;
  // The thousandth step 18 min 40 s after, and 2 s for the start: the minute after that, 3 to 4 of them gone, up to 8
  // hours after it was left; asked for once
  const [look, news, todo, by, redo] = await t.shown();
  assert.deepEqual([look, news, by, redo], ['cc-cast cc-wait', `${m + 19} 后进，一定抓到`, `${m + 479} 后不保证`, '嫌久就进一次游戏再退出：随机数换一组，时间重新算，可能更早，也可能更晚']);
  assert.match(todo, /^还有 1[45] 分 \d+ 秒，提前进就作废$/);
  await t.shown();
  assert.deepEqual(t.asked, [{ dice: left, from: left, every: 1120, steps: 25715, loose: 0 }]);
  // Entered early and left again, in a tab out of sight: caught at a step long past, which the tab's title tells
  t.g.document.hidden = true;
  assert.deepEqual(await from(left + 1), ['cc-cast cc-now', '现在进，一定抓到', `${m + 479} 后不保证`]);
  assert.equal(t.g.document.title, '★ 现在进，一定抓到 · 145 ✦');
  t.g.document.hidden = false;
  assert.deepEqual(await from(left + 2), ['cc-cast', '算不准什么时候抓到', '644、248、245速度一样，换掉一只才能算']);
  assert.deepEqual(await from(left + 3), ['cc-cast', `${m + 18} 前抓不到`, '之后算不准：248、245、145速度一样，换掉一只才能算']);
  assert.deepEqual(await from(left + 4), ['cc-cast', '这次离线抓不到', '不用等：进一次游戏再退出，随机数换一组，结果可能不同']);
  // Away longer than the game plays: the last 8 hours, on the dice of the moment left, sure only up to the first turn of
  // the weather or the hour, as the start moves on
  assert.deepEqual(await from(long), ['cc-cast cc-now', '现在进，一定抓到', '再等就不一定了']);
  const { dice, from: start, loose } = t.asked.at(-1);
  assert.deepEqual([dice, loose, Math.abs(start - (Date.now() - 8 * HOUR)) < 5000], [long, 2 * MIN, true]);
  // The game's clock set back by its server's: from that much sooner
  const time = t.g.ns.Game.time;
  t.g.ns.Game.time = () => Date.now() - 5 * MIN;
  await t.shown();
  assert.ok(Math.abs(t.asked.at(-1).from - (Date.now() - 8 * HOUR - 5 * MIN)) < 5000);
  t.g.ns.Game.time = time;
  assert.deepEqual(await from(long + 1), ['cc-cast', '离开超过 8 小时，算不准', '不用等，随时可以进']);
  // On a chapter nothing is told but of a roaming legend on its way, not caught yet: the time away never meets it
  const n = t.asked.length;
  t.g.state.roam = { at: {}, caught: [] };
  Object.assign(t.g.adv, { zone: null, nodes: [{ type: 'wild' }, { type: 'wild', roamer: 244 }] });
  assert.deepEqual([await from(left), t.head()], [['cc-cast', '离线时碰不到，开着游戏才会遇到', '不用等，随时可以进'], '离线预测 · 244']);
  t.g.state.roam.caught = [244];
  assert.equal(await from(left + 1), null);
  // Left in the middle of its fight, which the time away ends
  Object.assign(t.g.state.roam, { caught: [] });
  t.g.adv.battle = { roam: 244 };
  assert.deepEqual(await from(left), ['cc-cast', '正在打的这场会打完，之后离线碰不到', '不用等，随时可以进']);
  t.g.adv.battle = null;
  t.g.state.roam.caught = [244];
  // An Elite tier is not played while away; nor is anything said with the port off
  t.g.adv.zone = { id: 145, foe: 145, elite: 1 };
  assert.equal(await from(left), null);
  t.g.adv.zone = { id: 145, foe: 145, chroma: 2 };
  t.g.run('btEngine = () => null');
  assert.equal(await from(left), null);
  assert.equal(t.asked.length, n);
});
test("title: where a roaming legend still free may bring its weather, drawn only as the game is entered, the time away is played under each: sure from the last catch of them, and the chance by the likeliest's before that; a chance alone where one of them has none; and while they stay where they are, what their weather now brings", async () => {
  const left = Math.floor(Date.now() / MIN) * MIN - 3 * MIN, m = left / MIN, ends = {}, t = titleGame({ [left]: ends }), { g } = t;
  // Two of them, each moved on once its time is up, as the game does: to one of its ten chapters but the one it is in,
  // here by turns, five of them apart, so that both are never in one
  const node = Object.assign(g.adv.nodes[0], { ch: 20, weather: undefined }), turn = { 243: 0, 245: 5 }, WEATHER = { 243: 'storm', 245: 'rain' };
  g.ns.CONFIG.ROAMING = { GROUPS: [{ ids: [243, 245] }], WEATHER };
  g.ns.Roaming.here = (ch) => {
    const { at, caught } = g.ns.Game.S.roam;
    for (const id of [243, 245]) {
      if (caught.includes(id)) { delete at[id]; continue; }
      if (at[id]?.until > Date.now()) continue;
      const to = Array.from({ length: 10 }, (_, i) => 20 + i).filter((c) => c !== at[id]?.ch);
      at[id] = { ch: to[turn[id]++ % to.length], until: Date.now() + 15 * MIN };
    }
    const id = Object.keys(at).find((x) => at[x].ch === ch);
    return id ? { id: +id, ...at[id] } : null;
  };
  g.ns.WEATHER.current = () => WEATHER[g.ns.Roaming.here(node.ch)?.id] ?? null;
  g.state.lastTick = left;
  const caught = (steps) => ({ end: 'caught', steps }), none = { end: null, steps: 25715 };
  const say = async (own, rain, storm, roam) => {
    Object.assign(ends, { own, rain, storm });
    t.asked.length = 0;
    g.state.roam = roam;
    const was = structuredClone(roam), said = await t.shown();
    assert.deepEqual(g.state.roam, was);   // the save's own stay where they are
    assert.ok(t.asked.every((x) => x.dice === left && x.from === left));
    g.run('cast = null');
    return [t.asked.length, ...said.filter((s) => !/^还有/.test(s))];
  };
  const early = (min) => `${m + min} 后进，一定抓到`, by = (min) => `${m + min} 后不保证`, maybe = '游荡神兽可能来改变天气', redo = '嫌久就进一次游戏再退出：随机数换一组，时间重新算，可能更早，也可能更晚';
  const odds = (min, p) => `${m + min} 后进，${p}% 能抓到`, free = (at = {}) => ({ at, caught: [243] });
  // Steps of 1.12 s: the 1000th after 18 min 40 s, the 3000th after 56 min; one chapter in ten
  assert.deepEqual(await say(caught(1000), caught(3000), none, free()), [2, 'cc-cast cc-wait', early(57), odds(19, 90), by(479), redo]);
  assert.deepEqual(await say(caught(3000), caught(1000), none, free()), [2, 'cc-cast cc-wait', early(57), by(479), redo]);
  assert.deepEqual(await say(caught(1000), caught(1000), none, free()), [2, 'cc-cast cc-wait', early(19), by(479), redo]);
  assert.deepEqual(await say(caught(1000), none, none, free()), [2, 'cc-cast cc-wait', odds(19, 90), maybe, by(479), redo]);
  assert.deepEqual(await say(none, caught(1000), none, free()), [2, 'cc-cast', '这次离线抓不到', maybe, '不用等：进一次游戏再退出，随机数换一组，结果可能不同']);
  assert.deepEqual(await say(caught(3), none, none, free()), [2, 'cc-cast cc-now', '现在进，90% 能抓到', maybe, by(479)]);
  // Two free: a sooner catch under one of the weathers counts for the chance too
  assert.deepEqual(await say(caught(1000), caught(500), none, { at: {}, caught: [] }), [3, 'cc-cast cc-wait', odds(19, 90), maybe, by(479), redo]);
  // Elsewhere until 40 minutes after: sure until then, whatever the rain would bring; a catch past that is not
  const stays = (ch) => free({ 245: { ch, until: left + 40 * MIN } });
  assert.deepEqual(await say(caught(1000), none, none, stays(25)), [2, 'cc-cast cc-wait', early(19), by(39), redo]);
  assert.deepEqual(await say(caught(3000), none, none, stays(25)), [2, 'cc-cast cc-wait', odds(57, 89), maybe, by(479), redo]);
  // There until then: under the rain while it is, and never after, as it moves on
  assert.deepEqual(await say(caught(1000), none, none, stays(20)), [2, 'cc-cast cc-wait', early(41), by(479), redo]);
  assert.deepEqual(await say(none, caught(1000), none, stays(20)), [2, 'cc-cast cc-wait', early(19), by(39), redo]);
  // All of them caught, none that comes to the chapter, or a weather of the zone's own: played once, as the save has it
  const once = [1, 'cc-cast cc-wait', early(19), by(479), redo];
  assert.deepEqual(await say(caught(1000), none, none, { at: {}, caught: [243, 245] }), once);
  node.ch = 40;
  assert.deepEqual(await say(caught(1000), none, none, free()), once);
  Object.assign(node, { ch: 20, weather: null });
  g.ns.WEATHER.current = () => null;
  assert.deepEqual(await say(caught(1000), none, none, free()), once);
});
test("title: the line tells of a legend's zone, Arceus's capture, a raid and a chapter's Mega Raid, whose stone it goes by, each up to when the game shuts it; what the game does not play while away, or has no more to give, has none", async () => {
  const left = Math.floor(Date.now() / MIN) * MIN - 3 * MIN, m = left / MIN, long = left - 10 * HOUR, t = titleGame({ [left]: { end: 'caught', steps: 1000 }, [left + 1]: { end: 'caught', steps: 3 }, [left + 2]: { end: null, steps: 25715 }, [left + 3]: { end: 'shut', steps: 1000 }, [left + 4]: { end: 'shut', steps: 0 }, [long]: { end: 'caught', steps: 25000 } });
  const { g } = t, at = (adv) => Object.assign(g.adv, { zone: null, event: null, league: null, ...adv }), from = async (last) => { g.state.lastTick = last; const say = await t.shown(); return say && [t.head().replace('离线预测 · ', ''), ...say.slice(1).filter((s) => !/^(还有|嫌久)/.test(s))]; };
  const again = '不用等：进一次游戏再退出，随机数换一组，结果可能不同';
  at({ zone: { id: 145, foe: 145 } });
  assert.deepEqual(await from(left), ['145', `${m + 19} 后进，一定抓到`, `${m + 479} 后不保证`]);
  assert.deepEqual(await from(left + 3), ['145', `${m + 18} 关门前抓不到`, again]);
  // A zone of forms, up to its week's turn, when the game draws another; the first form stays until it is caught
  g.ns.LegendZones.get = (id) => ({ id, wb: id === 493, ...(id === 386 ? { forms: [386, 38601] } : {}) });
  g.ns.Tower.weekEnds = () => left + 2 * HOUR;
  at({ zone: { id: 386, foe: 38601 } });
  assert.deepEqual(await from(left + 1), ['38601', '现在进，一定抓到', `${m + 120} 关门，之后抓不到`]);
  at({ zone: { id: 386, foe: 386 } });
  assert.deepEqual(await from(left + 1), ['386', '现在进，一定抓到', `${m + 479} 后不保证`]);
  // Arceus, while its capture lasts
  g.ns.WorldBoss.state = () => ({ phase: 'capture', captureEnd: left + 2 * HOUR });
  at({ zone: { id: 493, foe: 493 } });
  assert.deepEqual(await from(left + 1), ['493', '现在进，一定抓到', `${m + 120} 关门，之后抓不到`]);
  // Its shiny, at the ✦ of its Elite tiers, no longer than that
  at({ zone: { id: 493, foe: 49316, elite: 5, chroma: 1 } });
  assert.deepEqual(await from(left + 1), ['49316 ✦', '现在进，一定抓到', `${m + 120} 关门，之后抓不到`]);
  // A raid, as today's; one the day ends for before the catch, or not caught by then
  let day = '2026-12-22';
  Object.assign(g.ns.Raids, { dateKey: () => day, nextDay: () => left + HOUR, formOf: (id) => id * 100 + 4, teamKey: (reg) => `raid:${reg}` });
  const raid = { raid: true, reg: 'kalos', date: day, id: 666 };
  at({ event: raid });
  assert.deepEqual(await from(left), ['66604', `${m + 19} 后进，一定抓到`, `${m + 60} 关门，之后抓不到`]);
  assert.deepEqual(await from(left + 2), ['66604', `${m + 60} 关门前抓不到`, again]);
  // Away longer than the game plays, it is good for the moment, not up to the day's end
  assert.deepEqual(await from(long), ['66604', '现在进，一定抓到', '再等就不一定了']);
  // One lent by a friend, picked while the raid is on, joins at its next try: worked out anew as it is picked, and as the
  // list of friends comes with your friendship; one of yours in the team, or not lent any more, changes nothing
  await from(left);
  const goes = async () => { const n = t.asked.length; await t.shown(); return t.asked.length - n; };
  let pts = 0;
  g.ns.FriendLend.total = () => pts;
  g.state.fl = { copies: { 'f:ash:1': { uid: 'f:ash:1', id: 94, level: 100, lent: { from: 'ash', u: '1' } } } };
  g.state.eventTeams = { 'raid:kalos': ['a', 'f:ash:2'] };
  assert.deepEqual([await goes(), (g.state.eventTeams['raid:kalos'].push('f:ash:1'), await goes()), await goes()], [0, 1, 0]);
  pts = 80;
  assert.deepEqual([await goes(), await goes()], [1, 0]);
  delete g.state.eventTeams;
  day = '2026-12-23';
  assert.deepEqual(await from(left + 4), ['66604', '已经关门，抓不到了', '不用等，随时可以进']);
  // A chapter's Mega Raid, until both of its stones are had
  at({ zone: { id: 9000001, foe: 71301, mch: 'gyaradosite' } });
  assert.deepEqual(await from(left), ['71301', `${m + 19} 后进，一定拿到石头`, `${m + 479} 后不保证`]);
  assert.deepEqual(await from(left + 1), ['71301', '现在进，一定拿到石头', `${m + 479} 后不保证`]);
  assert.deepEqual(await from(left + 3), ['71301', `${m + 18} 关门前拿不到石头`, again]);
  g.state.mega = { g: { gyaradosite: [1, 0] }, s: {} };
  assert.deepEqual(await from(left + 2), ['71301', '这次离线拿不到石头', again]);
  g.state.mega.s.gyaradosite = [1, 0];
  assert.equal(await from(left), null);
  // A zone caught or still at its riddle, an event that is no raid of the day, a league, a chapter, a raid caught
  const n = t.asked.length;
  g.state.raids = { done: { 'kalos|2026-12-22': 1 } };
  for (const adv of [{ zone: { id: 145, foe: 145, won: true } }, { zone: { id: 378, foe: 378, riddle: 'regi' } }, { event: { id: 151, seq: 3 } }, { event: { ...raid, fete: true } }, { league: { reg: 'kanto' } }, {}, { event: raid }]) {
    at(adv);
    assert.equal(await from(left), null);
  }
  assert.equal(t.asked.length, n);
});
test("title: a Legendary Mega Raid is played up to the end of its day whenever one comes in, so a catch before that stays sure once the day is over; one of a week gone by, or in a week known to be another boss's, is shut", async () => {
  const left = Math.floor(Date.now() / MIN) * MIN - 3 * MIN, m = left / MIN, t = titleGame({ [left]: { end: 'caught', steps: 1000 }, [left + 1]: { end: 'caught', steps: 3 }, [left + 2]: { end: 'shut', steps: 1000 }, [left + 3]: { end: 'shut', steps: 60 } });
  const { g } = t, from = async (last) => { g.state.lastTick = last; const say = await t.shown(); return [t.head().replace('离线预测 · ', ''), ...say.slice(1).filter((s) => !/^(还有|嫌久)/.test(s))]; };
  // Its day over a minute after it was left, so that the game names no boss of the week any more
  let boss = null, turn = Infinity;
  g.ns.LegendZones.get = (id) => ({ id, mega: true });
  Object.assign(g.ns.MegaRaid, { closed: () => true, weekEnds: () => left + MIN, week: () => boss && { boss }, isBoss: (id) => id === boss, weekKey: (at = Date.now()) => (at < turn ? 'w1' : 'w2') });
  const cap = { id: 10079, foe: 384, elite: 1, mcap: true };
  for (const [zone, name] of [[cap, '384'], [{ id: 10079, foe: 384, elite: 5, chroma: 2 }, '384 ✦']]) {
    g.adv.zone = zone;
    assert.deepEqual(await from(left), [name, `${m + 19} 后进，一定抓到`, `${m + 479} 后不保证`]);
    assert.deepEqual(await from(left + 1), [name, '现在进，一定抓到', `${m + 479} 后不保证`]);
    // Come in for new dice while its day lasts; with the day over there is nothing left to roll for
    assert.deepEqual(await from(left + 2), [name, `${m + 18} 关门前抓不到`, '不用等：进一次游戏再退出，随机数换一组，结果可能不同']);
    assert.deepEqual(await from(left + 3), [name, `${m + 1} 关门前抓不到`, '不用等，随时可以进']);
  }
  // Nothing is played for one that is shut
  const n = t.asked.length, over = ['384', '已经关门，抓不到了', '不用等，随时可以进'];
  g.adv.zone = cap;
  boss = 10080;
  assert.deepEqual(await from(left), over);
  Object.assign(g.ns.MegaRaid, { week: () => null });
  turn = left + 2 * MIN;
  assert.deepEqual(await from(left), over);
  assert.equal(t.asked.length, n);
});
test("title: a run of the Battle Tower or the Candy Factory says when it is over and on which floor, played on a copy whose week's record is out of reach and with the modules' cache emptied around each go; a run of a week gone by has none and stays in the save", async () => {
  const left = Math.floor(Date.now() / MIN) * MIN - 3 * MIN, m = left / MIN, t = titleGame({ [left]: { end: 'over', steps: 1000, floor: 57 }, [left + 1]: { end: 'over', steps: 3, floor: 12 }, [left + 2]: { end: null, steps: 25715, floor: 63 }, [left + 3]: { end: 'tie', steps: 1000, tied: [644, 248, 234] } });
  const { g } = t, from = async (last) => { g.state.lastTick = last; const say = await t.shown(); return say && [t.head().replace('离线预测 · ', ''), ...say]; };
  let week = 'w1', end = left + 48 * HOUR;
  Object.assign(g.ns.Tower, { weekKey: () => week, weekEnds: () => end });
  Object.assign(g.adv, { zone: null, tower: { back: 3 } });
  Object.assign(g.state, { tower: { run: { week, floor: 5, mons: [] }, best: { week, floor: 60, ms: 1 } }, candy: { run: { floor: 7, mons: [] } } });
  // The Tower's own steps: none asked of the module on the save
  const save = JSON.stringify(g.state);
  const [name, look, news, todo, redo] = await from(left);
  assert.deepEqual([name, look, news, redo], ['对战塔', 'cc-cast cc-wait', `${m + 19} 打完，到第 57 层`, '嫌久就进一次游戏再退出：随机数换一组，时间和层数都重新算']);
  assert.match(todo, /^还有 1[45] 分 \d+ 秒$/);
  assert.equal(t.asked[0].record, Number.MAX_SAFE_INTEGER);
  // Two goes, each between two, on the copy as it is played and never on the save, the run itself never ended
  assert.deepEqual(t.rests, Array(4).fill(['tower', null, false]));
  assert.equal(JSON.stringify({ ...g.state, lastTick: JSON.parse(save).lastTick }), save);
  assert.deepEqual(await from(left + 1), ['对战塔', 'cc-cast', '已经打完，到第 12 层', '不用等，随时可以进']);
  assert.deepEqual(await from(left + 2), ['对战塔', 'cc-cast', '离线 8 小时还打不完，到第 63 层', '不用等：进一次游戏再退出，随机数换一组，结果可能不同']);
  assert.deepEqual(await from(left + 3), ['对战塔', 'cc-cast', `${m + 18} 前打不完`, '之后算不准：644、248、234速度一样，谁先动是随机的']);
  g.adv.tower = { back: 3, kind: 'candy' };
  assert.deepEqual((await from(left)).slice(0, 3), ['糖果工厂', 'cc-cast cc-wait', `${m + 19} 打完，到第 57 层`]);
  assert.equal(JSON.stringify(t.rests.at(-1)), '["candy",{"mons":[]},false]');
  // A week over before the run is: nothing to say; one over already, neither, the run left for the game to tell of
  g.adv.tower = { back: 3 };
  end = left + 10 * MIN;
  assert.equal(await from(left), null);
  week = 'w2';
  const n = t.asked.length;
  assert.equal(await from(left), null);
  assert.deepEqual([t.asked.length, g.state.tower.run.floor], [n, 5]);
});
// The Offline forecast's row on a fight's card: its button (null for none), then the lines
const castRowOf = (g, f, r) => {
  const h = g.run(`castRowHTML(${JSON.stringify(f)}, ${JSON.stringify(r)})`), b = h.match(/data-cast-see( disabled)?>(.*?)</);
  return h && [b && (b[1] ? `(${b[2]})` : b[2]), ...h.match(/<span>.*?<\/span>(?=<)/g).map((x) => x.replace(/<[^>]*>/g, ''))];
};
test("battles: a ✦'s card says how likely 8 hours away bring the catch with each of its teams and, where the game is at it, has the button that reloads the page for the hour, or what would leave it untold, looked at once for a team; elsewhere the chance alone, on one line; with the title screen up, what stands there", async () => {
  const left = Math.floor(Date.now() / MIN) * MIN - 3 * MIN, ends = { 0: { end: null }, [left]: { end: 'caught', steps: 3 } }, t = titleGame(ends);
  const { g } = t, see = '刷新看时间', how = '刷新后，标题画面写着几点进去一定抓到';
  g.ns.CONFIG.ELITE = { CHROMA: { CATCH: 0.01 } };
  const at = { kind: 'elite', tier: 6, id: 145, foe: 145 };
  const row = (r = null, f = at) => castRowOf(g, f, r);
  const team = (uids, wins, all) => ({ uids, wins, n: 60, all });
  // 25,714 steps in 8 hours, a fight taking its own and one more, a hundredth of the wins a catch: 1 - 0.99 ** 302.5
  const sure = { now: team(['a', 'b'], 60, 84), best: team(['a', 'b'], 60, 84) }, odds = '离线 8 小时抓到的机会：95%';
  assert.deepEqual(row(), [see, how]);
  assert.deepEqual(row(sure), [see, odds, how]);
  assert.deepEqual(row({ now: team(['a', 'b'], 0, 60), best: team(['a', 'c'], 30, 99) }), [see, '离线 8 小时抓到的机会：当前 0% · 最佳 73%', how]);
  assert.deepEqual(t.asked.map((x) => [x.dice, x.every, x.steps]), [[0, 1120, 400]]);
  // The Legendary Mega Raid's capture, and none at an Elite tier
  const cap = { kind: 'mraid', tier: 7, id: 10079, foe: 384 };
  g.adv.zone = { id: 10079, foe: 384, mcap: true };
  assert.deepEqual(row(null, cap), [see, how]);
  // Its week over in 2 hours: 1 - 0.99 ** 75.6. The next one, which opens then, has all 8; and none once it is made
  const shut = Math.floor(Date.now() / MIN) + 120;
  g.ns.MegaRaid.weekEnds = () => shut * MIN;
  assert.deepEqual(row(sure, cap), [see, `离线到 ${shut} 关门抓到的机会：53%`, how]);
  assert.deepEqual(row(sure, { ...cap, id: 10080, ahead: true }), [null, odds]);
  g.ns.MegaRaid.capDone = () => true;
  assert.equal(row(sure, cap), '');
  g.adv.zone = { id: 145, foe: 145, elite: 5 };
  assert.equal(row(sure, { ...at, tier: 5 }), '');
  // Anywhere else only the chance, once worked out
  assert.equal(row(), '');
  assert.deepEqual(row(sure), [null, odds]);
  g.adv.zone = { id: 145, foe: 145, chroma: 2 };
  // Too many as fast as each other, with another team
  g.state.mons[0].rank = 5;
  ends[0] = { end: 'tie', tied: [644, 248, 145] };
  const tie = '算不准几点抓到：644、248、145速度一样，换掉一只才能算';
  assert.deepEqual([row(), row(sure)], [[null, tie], [null, odds, tie]]);
  g.state.lastTick = left;
  await t.shown();
  assert.deepEqual(row(sure), [null, odds, '现在进，一定抓到', `${left / MIN + 479} 后不保证`]);
  // The port off: nothing of the hour
  g.run('btEngine = () => null');
  assert.deepEqual([row(), row(sure)], ['', [null, odds]]);
});
test("battles: the cards of a legend's zone, Arceus's capture and a raid have that row too, each by its own Ball, a raid's sure once enough are thrown; a chapter's Mega Raid and a run of the Battle Tower or the Candy Factory only where the game is at them, with the button and no odds", () => {
  const t = titleGame({ 0: { end: null } }), { g } = t;
  Object.assign(g.ns.CONFIG, { CAPTURE_MAX: 0.6, LEGENDARY_CAPTURE_RATE: 3, RAID: { CATCH: 0.01, PITY: 150 }, WORLDBOSS: { CATCH: 0.02 } });
  const row = (f, r = null) => castRowOf(g, f, r);
  const at = (adv) => Object.assign(g.adv, { zone: null, event: null, tower: null, ...adv }), team = (wins) => ({ best: { uids: ['a', 'b'], wins, n: 60, all: 84 } });
  const odds = (p) => `离线 8 小时抓到的机会：${p}%`, how = '刷新后，标题画面写着几点进去一定抓到';
  let hours = 24;
  const m = Math.floor(Date.now() / MIN), ends = () => (m + 60 * hours) * MIN, early = (p) => `离线到 ${m + 60 * hours} 关门抓到的机会：${p}%`;
  Object.assign(g.ns.Raids, { dateKey: () => 'd', nextDay: ends, teamKey: (reg) => `raid:${reg}` });
  g.ns.WorldBoss.state = () => ({ phase: 'capture', captureEnd: ends() });
  // 302.5 fights in 8 hours: 1 - (252/255) ** 302.5, 1 - 0.98 ** 100.8; a raid's 100.8 thrown, 150 of them or 60 to go
  const zone = { kind: 'zone', id: 145, foe: 145 }, wbz = { kind: 'wbz', id: 493, foe: 493 }, raid = { kind: 'raid', reg: 'kalos', date: 'd', pity: 0 };
  at({});
  const roam = { kind: 'roam', id: 244, foe: 244 };
  assert.deepEqual([row(roam), row(roam, team(30))], ['', [null, '离线时碰不到，开着游戏才会遇到']]);
  assert.deepEqual([row(zone), row(zone, team(60)), row(wbz, team(20)), row(raid, team(20)), row({ ...raid, pity: 90 }, team(20)), row(raid, team(0))],
    ['', [null, odds(97)], [null, odds(87)], [null, odds(64)], [null, odds(99)], [null, odds(0)]]);
  // Balls missed before raise the later ones at a legend's zone, by its own foe, over the 100.8 or the 5 thrown; not
  // Arceus's, though the game counts those too
  g.ns.CONFIG.LEGEND_PITY = { FROM: 250, STEP: 0.001 };
  const missed = (n, f, wins) => { g.state.legTries = { [f.foe]: n }; return row(f, team(wins))[1]; };
  assert.deepEqual([0, 200].map((n) => missed(n, zone, 20)), [odds(70), odds(92)]);
  assert.deepEqual([0, 249, 250, 400].map((n) => missed(n, zone, 1)), [odds(6), odds(7), odds(7), odds(60)]);
  assert.deepEqual([missed(400, { ...zone, id: 386, foe: 38601 }, 1), missed(400, wbz, 20)], [odds(60), odds(87)]);
  delete g.state.legTries; delete g.ns.CONFIG.LEGEND_PITY;
  // Shut in 2 hours, a legend's zone with no hours of its own never: 75.6 fights by then, Arceus's won one in three
  hours = 2;
  assert.deepEqual([row(zone, team(60)), row(wbz, team(20)), row(raid, team(60)), row({ ...raid, pity: 90 }, team(60))],
    [[null, odds(97)], [null, early(40)], [null, early(53)], [null, early(99)]]);
  assert.equal(row({ ...raid, done: true }, team(60)), '');
  // A zone with its hours: open for 2 more; then shut for 4, and open for 3 from there on, 113.4 fights
  let clock = null, open = [-9, 120];
  Object.assign(g.ns.Game, { now: () => clock ?? Date.now(), setClock: (at) => { clock = at; } });
  Object.assign(g.ns.LegendZones, { get: (id) => ({ id, ...(id === 249 ? { when: 'day' } : {}) }), shut: () => { const at = g.ns.Game.now() / MIN - m; return at < open[0] || at >= open[1]; } });
  const lugia = { kind: 'zone', id: 249, foe: 249 };
  assert.deepEqual(row(lugia, team(60)), [null, early(59)]);
  open = [240, 420];
  assert.deepEqual([row(lugia, team(60)), clock], [[null, `离线到 ${m + 420} 关门抓到的机会：74%`], null]);
  // At the zone, but not at its ✦ or an Elite tier; at the raid, today's of that region
  at({ zone: { id: 145, foe: 145 } });
  assert.deepEqual([row(zone), row(wbz)], [['刷新看时间', how], '']);
  at({ zone: { id: 145, foe: 145, elite: 6, chroma: 1 } });
  assert.equal(row(zone), '');
  at({ event: { raid: true, reg: 'kalos', date: 'd', id: 666 } });
  assert.deepEqual([row(raid), row({ ...raid, reg: 'johto' }), row({ ...raid, date: 'e' })], [['刷新看时间', how], '', '']);
  // Looked at once, however long the game has been at it
  const looks = t.asked.length;
  g.adv.event.runMs = 5000;
  assert.deepEqual([row(raid), t.asked.length], [['刷新看时间', how], looks]);
  // A chapter's Mega Raid, while it has a stone to give
  const mch = { kind: 'mch', id: 9000001, foe: 71301, mch: 'gyaradosite' };
  assert.equal(row(mch, team(60)), '');
  at({ zone: { id: 9000001, foe: 71301, mch: 'gyaradosite' } });
  assert.deepEqual(row(mch, team(60)), ['刷新看时间', '刷新后，标题画面写着几点进去一定拿到石头']);
  g.state.mega = { g: { gyaradosite: [1, 0] }, s: { gyaradosite: [0, 1] } };
  assert.equal(row(mch), '');
  // A run: only the one under way, nothing of it played ahead
  const n = t.asked.length, end = ['刷新看结果', '刷新后，标题画面写着这一局几点打完、到第几层'];
  at({ tower: { back: 3 } });
  assert.deepEqual([row({ kind: 'tower' }), row({ kind: 'candy' })], [end, '']);
  at({ tower: { back: 3, kind: 'candy' } });
  assert.deepEqual([row({ kind: 'tower' }), row({ kind: 'candy' })], ['', end]);
  assert.equal(t.asked.length, n);
});

// The panel's and floating button's placement, resize handler and drag handlers, taken from the shipped script. They
// only need the small DOM below; everything else in mountUI (rendering, tabs, the game) is left out.
const positionCode = source.slice(source.indexOf('    const EDGE = 8;'), source.indexOf('    const toFront ='));
const positionButtonCode = source.slice(source.indexOf('    let btnMoved = false;'), source.indexOf('    btn.onclick ='));
const positionPanelCode = source.slice(source.indexOf('    if (panelPos) Object.assign(panel.style'), source.indexOf('    grab.onclick ='));

function positionHarness(stored = {}) {
  const values = new Map(Object.entries(stored));
  let rejectWrites = false;
  const store = {
    get: (key, fallback) => values.has(key) ? JSON.parse(values.get(key)) : fallback,
    set: (key, value) => { if (!rejectWrites) values.set(key, JSON.stringify(value)); },
  };
  const makeStyle = () => ({ setProperty(name, value) { this[name] = value; } });
  const makeElement = (width, height) => ({
    _width: width, _height: height, _listeners: {}, style: makeStyle(),
    get offsetWidth() { return this._width; },
    get offsetHeight() { return parseFloat(this.style.height) || this._height; },
    classList: { contains: (name) => name === 'cc-open', add() {}, remove() {}, toggle() {} },
    addEventListener(type, fn) { (this._listeners[type] ||= []).push(fn); },
    removeEventListener(type, fn) { const list = this._listeners[type] || [], i = list.indexOf(fn); if (i >= 0) list.splice(i, 1); },
    setPointerCapture() {},
    getBoundingClientRect() {
      const left = parseFloat(this.style.left) || 0, top = parseFloat(this.style.top) || 0;
      return { left, top, width: this.offsetWidth, height: this.offsetHeight, right: left + this.offsetWidth, bottom: top + this.offsetHeight };
    },
  });
  const panel = makeElement(400, 600), btn = makeElement(48, 48), head = makeElement(400, 40), grab = makeElement(400, 20), sizer = makeElement(400, 8);
  const parts = { '.cc-head': head, '.cc-grab': grab, '.cc-resize': sizer };
  panel.querySelector = (selector) => parts[selector];
  const viewport = { width: 1600, height: 900 };
  const document = { documentElement: {
    get clientWidth() { return viewport.width; },
    get clientHeight() { return viewport.height; },
  } };
  const phone = { matches: false, addEventListener() {} };
  const context = vm.createContext({
    document, innerWidth: viewport.width, innerHeight: viewport.height, store, panel, btn, PHONE: '(max-width: 640px)',
    matchMedia: () => phone, Math, parseFloat, console,
  });
  vm.runInContext(`${positionCode}
    ${positionButtonCode}
    ${positionPanelCode}
    globalThis.positionState = () => ({ panelPos, btnPos, panelH });
  `, context);
  const fire = (target, type, event = {}) => {
    for (const fn of [...(target._listeners[type] || [])]) fn({ button: 0, pointerId: 1, preventDefault() {}, ...event });
  };
  const drag = (target, fromX, fromY, toX, toY, extra = {}) => {
    fire(target, 'pointerdown', { clientX: fromX, clientY: fromY, ...extra });
    fire(target, 'pointermove', { clientX: toX, clientY: toY });
    fire(target, 'pointerup', { clientX: toX, clientY: toY });
  };
  return {
    panel, btn, values,
    state: () => vm.runInContext('positionState()', context),
    rejectWrites(value) { rejectWrites = value; },
    resize(width, height) { viewport.width = width; viewport.height = height; vm.runInContext('keepOnScreen()', context); },
    dragPanel(toX, toY) {
      const r = panel.getBoundingClientRect(), dx = 30, dy = 20;
      drag(head, r.left + dx, r.top + dy, toX + dx, toY + dy, { target: { closest: () => null } });
    },
    dragButton(toX, toY) {
      const r = btn.getBoundingClientRect(), dx = 10, dy = 10;
      drag(btn, r.left + dx, r.top + dy, toX + dx, toY + dy);
    },
    // A press on the head and one on the bottom edge that move by less than the hand shakes
    pressPanel() {
      const r = panel.getBoundingClientRect(), x = r.left + 30;
      drag(head, x, r.top + 20, x + 2, r.top + 22, { target: { closest: () => null } });
      drag(sizer, x, r.top + r.height - 4, x, r.top + r.height - 2);
    },
    resizePanelHeight(delta) {
      const r = panel.getBoundingClientRect(), y = r.top + r.height - 4;
      fire(sizer, 'pointerdown', { clientX: r.left + 50, clientY: y });
      fire(sizer, 'pointermove', { clientX: r.left + 50, clientY: y + delta });
      fire(sizer, 'pointerup', { clientX: r.left + 50, clientY: y + delta });
    },
  };
}

const positionStyles = (g) => [g.panel.style.left, g.panel.style.top, g.btn.style.left, g.btn.style.top];

test('position: shrinking the window clamps the panel and button, and enlarging restores their saved targets', () => {
  const g = positionHarness({ pos: JSON.stringify({ x: 1160, y: 250 }), btnPos: JSON.stringify({ x: 1500, y: 830 }) });
  const saved = new Map(g.values);
  g.resize(1600, 900);
  assert.deepEqual(positionStyles(g), ['1160px', '250px', '1500px', '830px']);

  g.resize(900, 223);
  assert.deepEqual(positionStyles(g), ['492px', '8px', '844px', '167px']);

  g.resize(1600, 900);
  assert.deepEqual(positionStyles(g), ['1160px', '250px', '1500px', '830px']);
  assert.deepEqual(g.values, saved, 'temporary viewport clamping must not change the saved targets');
});

test('position: dragging in a small window keeps the new in-memory targets even when storage cannot save them', () => {
  const g = positionHarness({ pos: JSON.stringify({ x: 1160, y: 250 }), btnPos: JSON.stringify({ x: 1500, y: 830 }) });
  const saved = new Map(g.values);
  g.resize(900, 223);
  g.rejectWrites(true);
  g.dragPanel(120, 40);
  g.dragButton(100, 50);
  // Both drag handlers move their target in memory. The panel's top is clamped before it is saved, as on screen.
  assert.deepEqual([g.state().panelPos.x, g.state().panelPos.y], [120, 8]);
  assert.deepEqual([g.state().btnPos.x, g.state().btnPos.y], [100, 50]);
  assert.deepEqual(positionStyles(g), ['120px', '8px', '100px', '50px']);
  assert.deepEqual(g.values, saved, 'the simulated full storage refused every write');

  g.resize(1600, 900);
  assert.deepEqual(positionStyles(g), ['120px', '8px', '100px', '50px']);
});

test('position: after changing the panel height, a larger window uses the new in-memory position', () => {
  const g = positionHarness({ pos: JSON.stringify({ x: 1160, y: 250 }), btnPos: JSON.stringify({ x: 1500, y: 830 }) });
  g.resize(900, 700);
  g.rejectWrites(true);
  g.resizePanelHeight(-100);
  assert.equal(g.panel.style.height, '500px');
  assert.equal(g.panel.style.left, '492px');
  assert.equal(g.state().panelH, 500);
  assert.deepEqual([g.state().panelPos.x, g.state().panelPos.y], [492, 92]);

  g.resize(1600, 900);
  assert.equal(g.panel.style.left, '492px');
  assert.equal(g.panel.style.top, '92px');
});

test('position: a press on the head or the bottom edge that drags nothing leaves the place and the height set before', () => {
  const g = positionHarness({ pos: JSON.stringify({ x: 1160, y: 250 }), btnPos: JSON.stringify({ x: 1500, y: 830 }) });
  const saved = new Map(g.values);
  g.resize(900, 223);
  g.pressPanel();
  g.resize(1600, 900);
  assert.deepEqual([positionStyles(g), g.panel.style.height, g.state().panelH], [['1160px', '250px', '1500px', '830px'], '', 0]);
  assert.deepEqual(g.values, saved);
});

test('position: elements never dragged keep their default CSS right/bottom anchor', () => {
  const g = positionHarness({});
  g.resize(900, 223);
  assert.deepEqual([g.panel.style.left, g.btn.style.left], [undefined, undefined]);
  g.resize(1600, 900);
  assert.deepEqual([g.panel.style.left, g.btn.style.left], [undefined, undefined]);
});

// ---------- The Chapter tab away from a chapter, and the roaming legendaries' card ----------
const hunkOf = (name) => source.slice(source.indexOf(`  function ${name}(`), source.indexOf('\n  }\n', source.indexOf(`  function ${name}(`)) + 4);
function huntCards(g) {
  g.run(`${escSource}\nconst nameOf = (id) => 'N' + id, itemSrc = (k) => k, helpBtn = () => '', ico = () => '', spr = (id, w, h, shiny) => \`<img data-spr="\${id}\${shiny ? 's' : ''}">\`, BT_TOWER_PIC = 'tower', dotted = (s) => esc(s);
${queueBtnSource}\n${hunkOf('placeCard')}\n${hunkOf('roamCard')}`);
  return g;
}
test('chapter tab: in a zone, a raid, a league or the Tower it names who is fought, where and at what odds, with a way to that fight', () => {
  const g = huntCards(game({ more: () => ({ LegendZones: { get: (id) => ({ id, zone: 'Cave', region: 'unova' }) }, Raids: { formOf: (id) => id } }) })), t = (s) => g.run(`T().${s}`), at = (adv) => { Object.assign(g.adv, { zone: null, event: null, league: null, tower: null }, adv); return g.run('placeCard(ADV())'); };
  Object.assign(g.ns.CONFIG, { CAPTURE_MAX: 0.9, LEGENDARY_CAPTURE_RATE: 3, LEGEND_PITY: { FROM: 10, STEP: 0.01 } });
  g.state.legTries = { 144: 11 };
  const zone = at({ zone: { id: 144, foe: 144, level: 70 } });
  assert.ok(zone.includes('data-spr="144"') && zone.includes('<b>N144</b>') && zone.includes('Cave') && zone.includes('data-gofight="zone unova zone:144"'));
  assert.ok(zone.includes(t("placeBall('3.2%', 11)")));
  // A legend caught, or one behind an inscription, takes no Ball
  assert.ok(!at({ zone: { id: 144, foe: 144, won: true } }).includes(t("placeBall('3.2%', 11)")));
  g.run("btRes['elite:144:2'] = { now: { wins: 110, n: 500 } }");
  const elite = at({ zone: { id: 144, foe: 144, elite: 2 } });
  assert.ok(elite.includes(t("btTier('II')")) && elite.includes(t('placeWins(22)')) && elite.includes('data-gofight="elite unova elite:144:2"'));
  const star = at({ zone: { id: 144, foe: 144, elite: 5, chroma: 2 } });
  assert.ok(star.includes('data-spr="144s"') && star.includes('data-gofight="elite unova elite:144:c2"'));
  assert.match(at({ zone: { id: 9, foe: 445, mch: 'garchompite' } }), /data-gofight="mega unova "/);
  g.state.tower = { run: { floor: 34 } };
  assert.ok(at({ tower: { kind: 'tower' } }).includes(t('btTowerAt(34)')));
  assert.match(at({ event: { raid: true, reg: 'unova', date: 'd', id: 150 } }), /data-spr="150s".*data-gofight="raid {2}raid:unova:d"/);
  // An event that has no card on Battles gives no button there
  assert.doesNotMatch(at({ event: { id: 151 } }), /data-goto/);
});
test('hunt tab: the roaming legendaries say how long they stay once while it is the same for all, each its own otherwise, and give no card once all are caught', () => {
  const g = huntCards(game()), now = Date.now(), min = (m) => now + m * 60000 - 1000, card = () => g.run('roamCard()'), count = (s, x) => s.split(x).length - 1;
  g.ns.Game.time = () => now;
  g.ns.CONFIG.ROAMING = { GROUPS: [{ regions: ['unova'], unlock: 'B', ids: [641, 642] }] };
  g.adv.badges.push('B'); g.ns.STORY.CHAPTERS.forEach((c, i) => { c.name = `Badge ${i}`; });
  const stay = (m) => g.run(`T().roamIn(${m})`), left = (m) => g.run(`T().roamLeft(${m})`);
  g.state.roam = { at: { 641: { ch: 1, until: min(15) }, 642: { ch: 0, until: min(15) } }, caught: [] };
  let html = card();
  assert.equal(count(html, `>${stay(15)}<`), 1); assert.equal(count(html, 'data-queue-row'), 2); assert.equal(count(html, '<small class="cc-ok">'), 2);
  g.state.roam.at[642].until = min(4);
  html = card();
  assert.ok(html.includes(`<small>${left(15)}</small>`) && html.includes(`<small>${left(4)}</small>`));
  g.state.roam.at[642].until = now - 1000;
  assert.ok(card().includes(`<small>${g.run('T().roamMoving')}</small>`));
  g.state.roam.caught = [641, 642];
  assert.equal(card(), '');
  g.state.roam.caught = []; g.adv.badges = [];
  assert.ok(card().includes(g.run('T().roamNone')));
});
