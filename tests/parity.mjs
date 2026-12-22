#!/usr/bin/env node
// Holds the battle port (src/230-battle-port.js) to the live game: the same fights on the same seeds, played in the
// game's own steps and in the port, must end alike down to each figure. A throwaway headless Chrome loads the game with
// the userscript, on no save of anyone's: every fight is played in the game's sandbox on a new game's save holding
// Pokémon drawn at random (their species, levels, ranks and moves set aside), and only GET requests to the game's own
// origin pass, so nothing is written to its servers. The fights of the day (raids, the Candy Factory, the Pokéblock
// boss) wait for a day the server draws and are left out; a page holds the port to the game on those as it goes (btTrial).
//
//   node tests/parity.mjs [userscript.js] [--secs 90] [--seed 1] [--only zone,tower] [--out result.json]
//
// Exit code 0 when every kind of fight was held and none ended apart. Chrome: the one CHROME names, else the newest
// headless one in the puppeteer and playwright caches.
import { spawn } from 'node:child_process';
import { globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const GAME = 'https://pokecatch-online.app/', NAME = 'cc-userscript.js';
const argv = process.argv.slice(2), opt = (k) => { const i = argv.indexOf(`--${k}`); return i < 0 ? undefined : argv.splice(i, 2)[1]; };
const secs = +(opt('secs') ?? 90), seed = +(opt('seed') ?? 1), only = opt('only')?.split(',') ?? null, outPath = opt('out');
const file = argv[0] ?? fileURLToPath(new URL('../pokecatch-catch-compass.user.js', import.meta.url));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- Played in the page, in the userscript's own scope ----
// Kinds of fight, each drawing one at random (null: none to draw now) with the team it goes on and its way to play it on
// a copy of a save. Half the teams are drawn at random about the fight's level, half strong ones, so that some win.
async function parityPage({ secs, seed, only }) {
  const G = NS.Game, C = NS.CONFIG, ST = NS.STORY, LZ = NS.LegendZones, E = btMakeEngine();
  if (!E) return { error: 'no battle port on this page (btMakeEngine)' };
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (list) => list[Math.floor(rnd() * list.length)], int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
  const ids = Object.keys(G.DEX).map(Number).filter((id) => G.DEX[id]?.stats && !NS.FORMS?.isMega?.(id));
  let uid = 0;
  const total = (id) => Object.values(G.DEX[id].stats).reduce((s, x) => s + x, 0), best = [...ids].sort((x, y) => total(y) - total(x)).slice(0, 60);
  const mon = (level, strong) => {
    const id = pick(strong ? best : ids);
    const m = { ...G.makeMon(id, Math.max(1, Math.min(C.MAX_LEVEL, level)), { shiny: rnd() < 0.2 }), uid: `p${++uid}`, reg: NS.FORMS?.regionOf?.(id) || 'kanto' };
    if (strong || rnd() < 0.3) m.rank = strong ? 5 : int(1, 5);
    const moves = (G.learnOf(m) || []).map((x) => (typeof x === 'string' ? x : x?.move ?? x?.id ?? x?.[0])).filter((x) => typeof x === 'string');
    if (moves.length > 4 && rnd() < 0.3) m.ban = moves.filter(() => rnd() < 0.3).slice(0, moves.length - 2);
    return m;
  };
  const box = (n, level, strong) => Array.from({ length: n }, () => mon(level + (strong ? int(5, 25) : int(-8, 12)), strong));
  // A new game's save with the whole story behind it, holding those Pokémon, the first six its team. The game opens a
  // region on its own list of them as a save that travelled there loads.
  const regions = ST.REGIONS.filter((r) => r.key && ST.firstChapterOf(r.key) >= 0);
  for (const r of regions) r.open = true;
  const base = { ...JSON.parse(JSON.stringify(G.freshState())), trainer: { id: 'parity', name: 'Parity', feats: {} }, travel: { to: regions.map((r) => r.key), at: Date.now() }, roam: { at: {}, caught: [] }, muted: true };
  G.sandbox(base, () => Object.assign(NS.Adventure.ensure(), { unlocked: ST.CHAPTERS.length - 1, badges: ST.CHAPTERS.flatMap((c) => (c.steps || []).map((s) => s.badge)).filter(Boolean) }));
  const save = (mons) => ({ ...base, mons, team: mons.slice(0, C.TEAM_SIZE || 6).map((m) => m.uid) });
  const zones = (LZ.ZONES || []).filter((z) => !z.wb && z.chromaOf == null), chapters = (ST.CHAPTERS || []).map((c, ch) => ({ c, ch }));
  const gymOf = (c) => c.steps?.find((s) => s.kind === 'gym') || null;
  // When a place is open, on the game's clock: now (null), else the first hour it is
  const opens = new Map(), openAt = (id, open) => {
    if (!opens.has(id)) {
      opens.set(id, G.sandbox(save([]), () => {
        const now = G.now();
        try { for (let h = 0; h < 24 * 32; h++) { G.setClock(now + h * 36e5); if (open()) return h ? now + h * 36e5 : null; } } finally { G.setClock(null); }
        return null;
      }));
    }
    return opens.get(id);
  };
  const trial = (f, level, when = null) => ({ f, level, play: (state, n, use) => btTrialRun(f, state, n, when, use) });
  // The chapters a roaming legend goes to: those of its regions before their League, with a route that has wild ones
  const before = (ch) => ch < Math.min(...ST.chaptersOf(regionOfCh(ch)).filter((x) => ST.CHAPTERS[x].league));
  const roamers = (C.ROAMING?.GROUPS || []).flatMap((g) => g.ids.map((id) => ({ id, chs: chapters.filter((x) => g.regions.includes(regionOfCh(x.ch)) && before(x.ch) && x.c.steps?.some((s) => s.kind === 'route' && s.wild > 0)).map((x) => x.ch) })));
  const raids = NS.MegaChapters?.RAIDS || [], first = C.ELITE.TIERS[0], tiers = [first, first, first, ...C.ELITE.TIERS];   // the first Elite tier more often, as its fights last
  const legend = (kind, z, tier) => trial({ kind, key: `${kind}:${z.id}:${tier || ''}`, id: z.id, reg: z.region, foe: (tier ? LZ.eliteFoe(z) : zoneFoe(z)) ?? z.id, ...(tier ? { tier, chroma: tier === BT_CHROMA ? 2 : 0 } : {}) }, tier ? 100 : z.level, kind === 'mraid' ? null : openAt(z.id, () => !LZ.shut(z.id)));
  const KINDS = {
    zone: () => legend('zone', pick(zones)),
    elite: () => legend('elite', pick(zones), pick([...tiers, BT_CHROMA])),
    mraid: () => (LZ.MEGA_ZONES?.length ? legend('mraid', pick(LZ.MEGA_ZONES), pick([BT_MCAP, ...tiers, BT_CHROMA])) : null),
    mch: () => { const r = pick(raids), id = r && NS.MegaChapters.zoneId(r.key), z = id && LZ.get(id); return z ? trial({ kind: 'mch', key: `mch:${r.key}`, id, reg: z.region, foe: r.mega ?? z.id, mch: r.key }, z.level, openAt(r.key, () => NS.MegaChapters.active(r.key))) : null; },
    league: () => { const reg = pick(ST.REGIONS.filter((r) => ST.chaptersOf(r.key).some((ch) => ST.CHAPTERS[ch]?.league))).key, tier = pick(tiers); return trial({ kind: 'league', key: `league:${reg}:${tier}`, reg, tier }, 100); },
    gym: () => { const { c, ch } = pick(chapters.filter((x) => gymOf(x.c) || btBossOf(x.ch))), gym = gymOf(c); return trial({ kind: 'gym', key: `gym:${ch}`, ch, from: ch, reg: regionOfCh(ch), gym, boss: gym ? null : btBossOf(ch) }, Math.min(100, btGymCap(ch))); },
    roam: () => { const r = pick(roamers), ch = r && pick(r.chs); return r ? trial({ kind: 'roam', key: `roam:${r.id}:${ch}`, id: r.id, reg: regionOfCh(ch), foe: r.id, ch, at: { ch } }, 100) : null; },
    // As far as the first speed tie the port meets, past which a run tells nothing (btFloorCheck), or else to its end
    tower: () => {
      const f = { kind: 'tower', key: 'tower', week: NS.Tower.weekKey() }, clock = G.now(), stood = (x) => ({ floor: JSON.parse(x.mark)[0], mark: x.mark });
      let ported = null, broke = null;
      return { f, level: 90, size: 18, play: async (state, n, use) => {
        if (use.E) { if (broke) throw broke; return stood(ported); }
        try { ported = await btFloorRun(f, {}, JSON.parse(JSON.stringify(state)), n, true, E, clock, { held: true }); } catch (e) { broke = e; }
        return ported && !ported.upto ? null : stood(await btFloorRun(f, {}, state, n, true, null, clock, ported ? { max: ported.upto } : {}));
      } };
    },
    expedition: () => { const th = pick(C.UNDERGROUND.THEMES), start = pick([1, 1, ...(C.UNDERGROUND.START_FLOORS || [])]); return { f: { key: `expedition:${th.key}:${start}` }, level: int(30, 100), size: 3, sim: true, th, start }; },
  };
  const out = {}, t0 = performance.now(), names = Object.keys(KINDS).filter((k) => !only || only.includes(k)), pause = () => new Promise((r) => setTimeout(r, 0));
  for (const kind of names) out[kind] = { runs: 0, same: 0, won: 0, tied: 0, unported: 0, apart: 0, skipped: 0, ms: 0, cases: [] };
  const note = (k, text) => { if (k.cases.length < 5) k.cases.push(text); };
  for (let n = 0; performance.now() - t0 < secs * 1000; n++) {
    const kind = names[n % names.length], k = out[kind], x = KINDS[kind]();
    if (!x) { k.skipped++; continue; }
    const mons = box(x.size || 6, x.level, rnd() < 0.5), state = JSON.stringify(save(mons)), at = `${x.f.key} seed ${n}`, t1 = performance.now();
    const use = { E, ties: 0, noisy: false, failed: false }, ref = { E: null, ties: 0, noisy: false, failed: false };
    let port, game, failed = null;
    const play = async (u) => {
      if (!x.sim) return x.play(JSON.parse(state), n, u);
      if (!u.E) return NS.Underground.simulate(mons, NS.Underground.themeOf(x.th.key), x.start, n);
      const job = {}, r = E.ugSim(mons, NS.Underground.themeOf(x.th.key), x.start, n, job);
      u.ties = job.ties || 0;
      return r;
    };
    // A fight the game does not start on this save, or in which nothing was done to a foe, is none to hold the port to
    try { game = await play(ref); } catch (e) { note(k, `${at}: the game: ${String(e?.message || e).slice(0, 160)}`); }
    if (!(game?.win || game?.prog > 0 || game?.floor > 0 || game?.floors > 0)) { k.skipped++; continue; }
    try { port = await play(use); } catch (e) { failed = e; }
    const said = JSON.stringify(game);
    k.runs++;
    k.ms += performance.now() - t1;
    if (failed?.unported) k.unported++;
    else if (failed) { k.apart++; note(k, `${at}: the port failed: ${String(failed?.stack || failed).slice(0, 300)}`); }
    else if (JSON.stringify(port) === said) { k.same++; if (game.win || game.floor > 5 || game.floors > 5) k.won++; }
    else if (use.ties || use.noisy || ref.noisy) k.tied++;
    else { k.apart++; note(k, `${at}: the game ${said.slice(0, 200)}, the port ${JSON.stringify(port)?.slice(0, 200)}`); }
    await pause();
  }
  return { build: window.BUILD, kinds: out };
}

// ---- The page it is played in ----
function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const h = homedir(), found = [
    `${h}/.cache/puppeteer/chrome-headless-shell/linux-*/chrome-headless-shell-linux64/chrome-headless-shell`,
    `${h}/.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell`,
    `${h}/.omp/puppeteer/chrome/linux-*/chrome-linux64/chrome`, `${h}/.cache/puppeteer/chrome/linux-*/chrome-linux64/chrome`,
  ].flatMap((p) => globSync(p).sort((x, y) => y.localeCompare(x, 'en', { numeric: true })));
  return found[0] ?? null;
}
async function open(source) {
  const bin = findChrome();
  if (!bin) throw new Error('no headless Chrome found: name one in CHROME');
  const dir = mkdtempSync(join(tmpdir(), 'pc-parity-'));
  const proc = spawn(bin, [...(bin.endsWith('headless-shell') ? [] : ['--headless=new']), '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check',
    '--mute-audio', '--disable-extensions', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const close = async () => { proc.kill('SIGKILL'); await sleep(300); rmSync(dir, { recursive: true, force: true }); };
  try {
    const ws = await new Promise((resolve, reject) => {
      let err = '';
      const t = setTimeout(() => reject(new Error(`Chrome did not start: ${err.slice(-500)}`)), 30000);
      proc.stderr.on('data', (d) => { err += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(err); if (m) { clearTimeout(t); resolve(m[1]); } });
      proc.on('exit', (c) => { clearTimeout(t); reject(new Error(`Chrome exited (${c}): ${err.slice(-500)}`)); });
    });
    const sock = new WebSocket(ws), pending = new Map();
    await new Promise((res, rej) => { sock.onopen = res; sock.onerror = () => rej(new Error('no connection to Chrome')); });
    let id = 0, session;
    const send = (method, params = {}) => new Promise((resolve, reject) => { pending.set(++id, { resolve, reject }); sock.send(JSON.stringify({ id, method, params, ...(session ? { sessionId: session } : {}) })); });
    sock.onmessage = ({ data }) => {
      const msg = JSON.parse(data), p = msg.params;
      if (pending.has(msg.id)) { const { resolve, reject } = pending.get(msg.id); pending.delete(msg.id); if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result); } else if (msg.method === 'Fetch.requestPaused') {
        const u = p.request.url, ok = (p.request.method === 'GET' && u.startsWith(GAME)) || /^(data|blob):/.test(u);
        send(ok ? 'Fetch.continueRequest' : 'Fetch.failRequest', { requestId: p.requestId, ...(ok ? {} : { errorReason: 'BlockedByClient' }) }).catch(() => {});
      }
    };
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    session = (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    await send('Network.enable');
    await send('Network.setBypassServiceWorker', { bypass: true });
    await send('Fetch.enable', { patterns: [{ urlPattern: '*', requestStage: 'Request' }] });
    await send('Page.enable');
    await send('Page.addScriptToEvaluateOnNewDocument', { source });
    await send('Page.navigate', { url: GAME });
    const ev = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    return { ev, close };
  } catch (e) { await close(); throw e; }
}

const script = readFileSync(file, 'utf8'), end = script.lastIndexOf('});');
// The userscript with a way into its scope, for the fights alone
const source = `if (location.origin === ${JSON.stringify(GAME.slice(0, -1))}) { try { localStorage.setItem('cc-debug', '1'); localStorage.setItem('cc-open', 'false'); } catch {} }\n`
  + `${script.slice(0, end)}window.__ccIn = (code) => eval(code);\n${script.slice(end)}\n//# sourceURL=${NAME}\n`;
let page = null, res;
const t0 = Date.now();
try {
  page = await open(source);
  for (let i = 0; !(await page.ev('!!(window.__ccIn && window.__ccIn("NS") && window.__ccIn("NS").Game?.DEX)').catch(() => false)); i++) {
    if (i >= 240) throw new Error(`the game did not load with the script on it (game build ${await page.ev('window.BUILD').catch(() => '?')})`);
    await sleep(500);
  }
  await sleep(2000);
  res = await page.ev(`window.__ccIn(${JSON.stringify(`(${parityPage})(${JSON.stringify({ secs, seed, only })})`)})`);
} catch (e) { res = { error: String(e?.stack ?? e).slice(0, 2000) }; } finally { await page?.close(); }
const kinds = Object.entries(res.kinds ?? {});
// A kind none of whose runs could be held says as little as one never played
res.problems = [...(res.error ? [res.error] : []), ...kinds.flatMap(([kind, k]) => (k.apart ? [`${kind}: ${k.apart} of ${k.runs} runs ended apart from the game's\n  ${k.cases.join('\n  ')}`] : k.same ? [] : [`${kind}: no run held to the game\n  ${k.cases.join('\n  ')}`]))];
res.ok = !res.problems.length;
res.secs = Math.round((Date.now() - t0) / 1000);
if (outPath) writeFileSync(outPath, JSON.stringify(res, null, 1));
// A run that met a speed tie or a horde may differ between two runs of the game itself and tells nothing
for (const [kind, k] of kinds) console.log(`${kind.padEnd(11)}${k.same} of ${k.runs} alike (${k.won} won), ${k.apart} apart; left out: ${k.tied} with a speed tie or a horde, ${k.unported} the port leaves to the game, ${k.skipped} the game did not play`);
if (!res.ok) console.error(res.problems.join('\n'));
process.exit(res.ok ? 0 : 1);
