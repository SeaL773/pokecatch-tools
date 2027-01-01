#!/usr/bin/env node
// Holds the battle port (src/230-battle-port.js) and the battle core (src/225-battle-core.js, of the kinds of fight it
// plays) to the live game: the same fights on the same seeds, played in the game's own steps, in the port and in the
// core, must end alike down to each figure. A throwaway headless Chrome loads the game with the userscript, on no save
// of anyone's: every fight is played in the game's sandbox on a new game's save holding Pokémon drawn at random (their
// species, levels, ranks and moves set aside), and only GET requests to the game's own origin pass, so nothing is
// written to its servers. The fights of the day (raids, the Candy Factory, the Pokéblock boss) wait for a day the server
// draws and are left out; a page holds the port to the game on those as it goes (btTrial). What a reroll of the day's
// raid draw gives, as the panel tells it (btRerollTo), is held to the game's own reroll as well, and so is what the next
// Rainbow Pokéblocks draw (tasteDraws) to the game's own feeding of them.
//
//   node tests/parity.mjs [userscript.js] [--secs 90] [--seed 1] [--only zone,tower] [--out result.json]
//   node tests/parity.mjs --pusher [--secs 160] [--out result.json]
//
// The fights are drawn anew each time; --seed draws again those of the run that told it. Exit code 0 when every kind of
// fight was held and none ended apart. Chrome: the one CHROME names, else the newest headless one in the puppeteer and
// playwright caches.
// With --pusher no fight is played: the Coin Pusher is held to a live table instead (see pusherParity).
// pokecatch-autodeploy's parts/live.mjs cuts this file by its text (the page it is played in, and its end):
// change those and run live.mjs once there.
import { spawn } from 'node:child_process';
import { globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const GAME = 'https://pokecatch-online.app/', NAME = 'cc-userscript.js';
const argv = process.argv.slice(2), opt = (k) => { const i = argv.indexOf(`--${k}`); return i < 0 ? undefined : argv.splice(i, 2)[1]; };
const pusher = argv.includes('--pusher');
const secs = +(opt('secs') ?? (pusher ? 160 : 90)), seed = +(opt('seed') ?? Math.floor(Math.random() * 1e9)), only = opt('only')?.split(',') ?? null, outPath = opt('out');
const file = argv.find((a) => !a.startsWith('-')) ?? fileURLToPath(new URL('../pokecatch-catch-compass.user.js', import.meta.url));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- Played in the page, in the userscript's own scope ----
// Kinds of fight, each drawing one at random (null: none to draw now) with the team it goes on and its way to play it on
// a copy of a save. Half the teams are drawn at random about the fight's level, half strong ones, so that some win.
async function parityPage({ secs, seed, only }) {
  const G = NS.Game, C = NS.CONFIG, ST = NS.STORY, LZ = NS.LegendZones, E = btMakeEngine();
  if (!E) return { error: 'no battle port on this page (btMakeEngine)' };
  const dice = (a) => () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rnd = dice(seed >>> 0), five = C.HORDE?.SIZE;
  const pick = (list) => list[Math.floor(rnd() * list.length)], int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
  const all = Object.keys(G.DEX).map(Number).filter((id) => G.DEX[id]?.stats), ids = all.filter((id) => !NS.FORMS.isMega(id)), megas = all.filter((id) => NS.FORMS.isMega(id));
  let uid = 0;
  const total = (id) => Object.values(G.DEX[id].stats).reduce((s, x) => s + x, 0), ranked = [...ids].sort((x, y) => total(y) - total(x)), best = ranked.slice(0, 60);
  const mon = (level, strong, from = strong ? best : ids) => {
    const id = pick(from);
    const m = { ...G.makeMon(id, Math.max(1, Math.min(C.MAX_LEVEL, level)), { shiny: rnd() < 0.2 }), uid: `p${++uid}`, reg: NS.FORMS?.regionOf?.(id) || 'kanto' };
    if (strong || rnd() < 0.3) m.rank = strong ? 5 : int(1, 5);
    const moves = G.learnOf(m).map(([, key]) => key), taste = rnd() < 0.2 ? tasteRecOf(id) : null;
    if (taste) m.taste = tryTaste({ up: [taste.up], dn: taste.dn });
    if (moves.length > 4 && rnd() < 0.3) m.ban = moves.filter(() => rnd() < 0.3).slice(0, moves.length - 2);
    return m;
  };
  const box = (n, level, strong) => Array.from({ length: n }, () => mon(level + (strong ? int(5, 25) : int(-8, 12)), strong));
  // Draw a species that learns each conditional move and set aside its other attacks so the move gets used.
  const powers = Object.keys({ ...C.POWER_IF, ...C.POWER_HP }).map((key) => [key, ids.filter((id) => G.attacksOf({ id, level: C.MAX_LEVEL }).some((x) => x.key === key))]).filter(([, pool]) => pool.length);
  // Those with no move that does damage
  const bare = ids.filter((id) => !G.learnOf({ id, level: C.MAX_LEVEL }).some(([lv, k]) => lv <= C.MAX_LEVEL && !C.MOVE_BLACKLIST.includes(k) && G.movePower(k) > 0));
  // A new game's save with the whole story behind it, holding those Pokémon, the first six its team, and the roaming
  // legends each in a place, as the game draws one with Math.random whenever it finds none, and their weather with it.
  // The game opens a region on its own list of them as a save that travelled there loads.
  const regions = ST.REGIONS.filter((r) => r.key && ST.firstChapterOf(r.key) >= 0);
  for (const r of regions) r.open = true;
  const base = { ...JSON.parse(JSON.stringify(G.freshState())), trainer: { id: 'parity', name: 'Parity', feats: {} }, travel: { to: regions.map((r) => r.key), at: Date.now() }, roam: { at: {}, caught: [] }, muted: true };
  G.sandbox(base, () => {
    Object.assign(NS.Adventure.ensure(), { unlocked: ST.CHAPTERS.length - 1, badges: ST.CHAPTERS.flatMap((c) => (c.steps || []).map((s) => s.badge)).filter(Boolean) });
    NS.Roaming?.update();
  });
  const save = (mons) => ({ ...base, mons, team: mons.slice(0, C.TEAM_SIZE || 6).map((m) => m.uid) });
  const zones = (LZ.ZONES || []).filter((z) => !z.wb && z.chromaOf == null), chapters = (ST.CHAPTERS || []).map((c, ch) => ({ c, ch }));
  // Where an Elite tier is fought besides: at a roaming legend's place once it is caught, and in a zone of one of a legend's forms, there the ✦ step alone
  const more = [...(LZ.ROAM_ZONES || []), ...(LZ.ZONES || []).filter((z) => z.chromaOf != null)];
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
  const trial = (f, level, when = null) => ({ f, level, when, again: true, play: (state, n, use) => btTrialRun(f, state, n, when, use) });
  // A run of a fight in the core, as the game tells it; null for a fight it leaves to the port
  const inCore = ({ f, when }, S, n) => {
    // Whom a region still played apart lets in is asked of the page's save
    G.S.link = S.link;
    const A = btArena(f, S, when), out = new Float64Array(5);
    delete G.S.link;
    if (!A) return null;
    // Those the fight's rules let in, as the game sends them; the dice go by whose save it is
    const [sent, own] = G.sandbox(S, () => {
      const team = f.id === 493 ? S.team.filter((u) => !G.isArceus(G.getMon(u).id)) : S.team;
      return [btElite(f) || f.kind === 'league' ? G.eliteTeam(team) : team, btDice(`cc|${f.key}|${n}`)];
    });
    btCore(A.K).runs(sent.map((u) => A.box[A.place(S.mons.find((m) => m.uid === u) || S.fl.copies[u])]), A.course, own, 1, out);
    return { ties: out[3], said: figures(out[0] > 0 ? { win: true, prog: 1, left: out[1], steps: out[2] } : { win: false, prog: out[1], steps: out[2] }) };
  };
  const figures = (r) => [r.win, r.prog, r.left, r.steps].join();
  // The chapters a roaming legend goes to: those of its regions before their League, with a route that has wild ones
  const before = (ch) => ch < Math.min(...ST.chaptersOf(regionOfCh(ch)).filter((x) => ST.CHAPTERS[x].league));
  const wilds = (x) => x.c.steps?.some((s) => s.kind === 'route' && s.wild > 0);
  const roamers = (C.ROAMING?.GROUPS || []).flatMap((g) => g.ids.map((id) => ({ id, chs: chapters.filter((x) => g.regions.includes(regionOfCh(x.ch)) && before(x.ch) && wilds(x)).map((x) => x.ch) })));
  const cleared = chapters.filter((x) => gymOf(x.c) || btBossOf(x.ch));
  const chapter = ({ c, ch }) => { const gym = gymOf(c); return trial({ kind: 'gym', key: `gym:${ch}`, ch, from: ch, reg: regionOfCh(ch), gym, boss: gym ? null : btBossOf(ch) }, Math.min(100, btGymCap(ch))); };
  const raids = NS.MegaChapters?.RAIDS || [], first = C.ELITE.TIERS[0], tiers = [first, first, first, ...C.ELITE.TIERS];   // the first Elite tier more often, as its fights last
  // A Legendary Mega Raid is played on its day, which the game takes from the run's clock (since v0.6.311); a zone at an
  // hour of the day drawn (hour), if it is open then, as some wild ones on its way sleep by night
  const whenOf = (kind, z) => (kind === 'mraid' ? openAt(kind, () => !NS.MegaRaid.closed()) : openAt(z.id, () => !LZ.shut(z.id)));
  const legend = (kind, z, tier, when = whenOf(kind, z), more = null) => trial({ kind, key: `${kind}:${z.id}:${tier || ''}`, id: z.id, reg: z.region, foe: z.forms ? pick(z.forms) : (tier ? LZ.eliteFoe(z) : zoneFoe(z)) ?? z.id, ...(tier ? { tier, chroma: tier === BT_CHROMA ? 2 : 0 } : {}), ...more }, tier ? 100 : z.level, when);
  const isOpen = (z, at) => G.sandbox(save([]), () => { G.setClock(at); try { return !LZ.shut(z.id); } finally { G.setClock(null); } });
  // A last knockout, which both engines can resume directly. The usual trials compare progress and health, not
  // a trainer's experience, the horde's stone rolls or a zone's catch probability. Keep the Ball from holding.
  function knockout(kind, tries = 0, shiny = false) {
    const horde = kind === 'horde', zone = kind === 'zone', id = horde ? 303 : zone ? 144 : 87;
    const play = (port) => {
      const S = JSON.parse(JSON.stringify(save([{ id: 3, uid: 'ally', reg: 'kanto', level: 25, xp: 0 }])));
      return G.sandbox(S, () => {
        const adv = NS.Adventure.ensure(), node = { name: horde ? 'Grotte Granite' : zone ? LZ.get(id).zone : 'Salle', bg: 'cave' };
        const enemies = Array.from({ length: horde ? five : 1 }, (_, i) => ({ id, uid: `foe${i}`, level: 50, foe: true, hp: 0, shiny }));
        const b = { kind: horde ? 'wild' : zone ? 'static' : 'trainer', enemies, allies: S.team, foes: [], queue: [], meterDone: true };
        Object.assign(adv, { node: 0, nodes: [node], battle: b });
        if (horde) {
          Object.assign(b, { horde: true, rate: 0 });
          adv.chapter = ST.CHAPTERS.findIndex((c) => c.steps.some((s) => s.name === node.name));
          // Two rolls at Mawilite: miss, then hit. The rest of the horde must not roll again.
          const { gem, rate } = NS.Mega.DROPS.find((d) => d.fam.includes(id));
          let n = 0;
          while (G.fixedRoll(`gem:${gem}`, n) < rate || G.fixedRoll(`gem:${gem}`, n + 1) >= rate) {
            if (++n === 1000) throw new Error('no second-roll stone drop found');
          }
          S.mega = { g: {}, s: {}, n: { [gem]: n }, nd: { [gem]: 0 } };
        } else if (zone) {
          b.zone = id;
          adv.zone = { id, foe: id, level: 100, back: adv.chapter };
          S.legTries = { [id]: tries };
          S.buffs.capture = { key: 'razz-berry', until: G.time() + 6e4 };
        } else {
          b.league = true;
          adv.chapter = ST.CHAPTERS.findIndex((c) => c.league);
          if (!G.regionDone(regionOfCh(adv.chapter))) throw new Error('expected a League replay');
        }
        let seed = 0;
        while (zone && G.fixedRoll('bosscatch', seed + 1, 0) < (C.CAPTURE_MAX * G.buffMult('capture')) ** 0.25) {
          if (++seed === 1000) throw new Error('no first-shake miss found');
        }
        if (zone) S.bossN = seed;
        G.setDice(G.awayDice(seed));
        try {
          const ev = port ? E.fight(adv, 1).ev : NS.Adventure.step(), gem = ev.find((x) => x.type === 'megaGem'), ball = ev.find((x) => x.type === 'capture');
          if (!port && (horde ? !gem : zone ? !ball || ball.success : !ev.some((x) => x.type === 'xp' && x.amount))) throw new Error(`no ${kind} reward to compare`);
          return JSON.stringify([S.mons[0].level, S.mons[0].xp, gem?.key, gem?.shiny, S.mega?.n, S.mega?.nd, ball?.prob, ball?.shakes, S.legTries, S.bossN, G.random()]);
        } finally { G.setDice(null); }
      });
    };
    const game = play(false), port = play(true);
    if (game !== port) throw new Error(`${kind} knockout (${tries} misses, shiny ${shiny}): the game ${game}, the port ${port}`);
  }
  // What a reroll of today's raid draw gives, as the panel tells it and as the game then draws it: on a file of the day
  // made up (source), today's for this alone, with another seed, player and regions each time
  async function rerolls() {
    const DF = NS.DayFile, S = G.S, { trainer, dayDraw } = S, regs = NS.Raids.REGIONS().map((r) => r.key), day = DF.dayOf(G.time());
    DF.file.day = day;
    for (let i = 0; i < 300; i++) {
      const from = regs.filter(() => rnd() < 0.7);
      if (!from.length) continue;
      DF.file.raids.seed = String(rnd());
      S.trainer = { ...trainer, id: String(rnd()) };
      S.dayDraw = { day, reg: pick(from), regs: from, rerolled: null };
      const was = S.dayDraw.reg, told = btRerollTo(day), { data } = await DF.raidReroll(), got = data.error ? null : data.draw;
      if (told !== got) throw new Error(`a reroll of today's raid, ${was} of ${from.join(', ')}: the game ${got ?? data.error}, the panel ${told}`);
    }
    Object.assign(S, { trainer, dayDraw });
    DF.file.day = '';
  }
  // What a Pokémon's next Rainbow Pokéblocks draw, as the panel tells it and as the game then feeds them: with no tastes
  // yet, or some, however many it had (td, which a save can lack), for another player each time
  function tastes() {
    const { ORDER, BASE } = NS.TASTES;
    for (let i = 0; i < 300; i++) {
      const m = mon(50, false), dn = pick(ORDER), had = rnd() < 0.7;
      m.uid += `-${rnd()}`;
      if (had) m.taste = { h: dn, up: { [pick(ORDER.filter((k) => k !== dn))]: BASE() }, sw: {}, n: 0 }; else delete m.taste;
      if (rnd() < 0.7) m.td = int(0, 12);
      G.sandbox({ ...save([m]), trainer: { id: String(rnd()), since: int(1, 1e9), feats: {} } }, () => {
        G.addItem('mystery-candy', 6);
        const held = G.S.mons[0], was = JSON.stringify([held.td, held.taste]), told = tasteDraws(held, 6).map((d) => `${d.up}-${d.dn}`);
        const got = told.map(() => { const t = G.useMystery(held.uid)?.taste; return t ? `${Object.keys(t.up)[0]}-${t.h}` : 'none'; });
        if (told.join() !== got.join()) throw new Error(`the Rainbow Pokéblocks of ${held.uid}, ${was}: the game ${got}, the panel ${told}`);
      });
    }
  }
  const KINDS = {
    zone: () => { const z = pick(zones), hour = G.now() + int(0, 23) * 36e5; return legend('zone', z, 0, isOpen(z, hour) ? hour : undefined); },
    // Arceus's capture, its shield fallen an hour ago: the game fights it on such a save alone (held)
    wbz: () => ({ ...legend('wbz', LZ.get(493)), held: { wb: { fight: { first: NS.WorldBoss.at18(G.time(), -3), n: 1, fallAt: G.time() - 36e5 } } } }),
    elite: () => { const z = pick([...zones, ...more]); return legend('elite', z, z.chromaOf != null ? BT_CHROMA : pick([...tiers, BT_CHROMA])); },
    // After the second shield falls: one type or a trio, the latter shuffled anew on each run.
    arceus: () => {
      const trio = rnd() < 0.75 ? pick([['normal', 'fighting', 'ghost'], ['electric', 'dragon', 'ground'], ['water', 'grass', 'fire']]) : null;
      const type = pick(Object.keys(NS.TYPE_CHART)), foe = trio ? 493 : NS.FORMS.plateForm(type) ?? 493, tier = pick([...tiers, BT_CHROMA, BT_CHROMA]);
      const fight = { first: NS.WorldBoss.at18(G.time(), -3), n: 1, fallAt: G.time() - 36e5, s2: G.time() - 6e4, type, types: trio };
      return { ...legend('elite', LZ.get(493), tier, null, { foe, ed: 1, trio }), held: { wb: { caught: 1, fight } } };
    },
    // One in two ahead of its day, as its card has it till then
    mraid: () => (LZ.MEGA_ZONES?.length ? legend('mraid', pick(LZ.MEGA_ZONES), pick([BT_MCAP, ...tiers, BT_CHROMA]), ...(rnd() < 0.5 ? [NS.MegaRaid.weekEnds(), { ahead: true }] : [])) : null),
    mch: () => { const r = pick(raids), id = r && NS.MegaChapters.zoneId(r.key), z = id && LZ.get(id); return z ? { ...trial({ kind: 'mch', key: `mch:${r.key}`, id, reg: z.region, foe: r.mega ?? z.id, mch: r.key }, z.level, openAt(r.key, () => NS.MegaChapters.active(r.key))), held: { mega: { g: {}, s: {}, ...base.mega, r: { [r.key]: int(0, 400) } } } } : null; },
    league: () => { const reg = pick(ST.REGIONS.filter((r) => ST.chaptersOf(r.key).some((ch) => ST.CHAPTERS[ch]?.league))).key, tier = pick(tiers); return trial({ kind: 'league', key: `league:${reg}:${tier}`, reg, tier }, 100); },
    gym: () => chapter(pick(cleared)),
    // Chapters where near half the wild ones come as a horde, as often of two as of five: the five are as fast as each
    // other, which leaves the turns' order unset, the two leave it set and hold everything else
    horde: () => (five ? { ...chapter(pick(cleared.filter(wilds))), horde: pick([2, five]) } : null),
    roam: () => { const r = pick(roamers), ch = r && pick(r.chs); return r ? trial({ kind: 'roam', key: `roam:${r.id}:${ch}`, id: r.id, reg: regionOfCh(ch), foe: r.id, ch, at: { ch } }, 100) : null; },
    // As far as the first speed tie the port meets, past which a run tells nothing (btFloorCheck), or else to its end:
    // fresh, or on from a run under way led by two unique Pokémon, as one begun before v0.6.32 may be, which the game
    // no longer fields
    tower: () => {
      const f = { kind: 'tower', key: 'tower', week: NS.Tower.weekKey() }, clock = G.now(), stood = (x) => ({ floor: JSON.parse(x.mark)[0], mark: x.mark });
      const ones = ids.filter((id) => G.DEX[id].unique), lead = ones.length && rnd() < 0.5 ? [1, 2].map(() => mon(C.MAX_LEVEL, true, ones)) : [];
      const floor = rnd() < 0.4 ? pick(C.TOWER.SHINY.FLOORS) : 1;
      let ported = null, broke = null;
      return { f, level: 90, size: 18, play: async (state, n, use) => {
        if (use.E) { if (broke) throw broke; return stood(ported); }
        const fresh = !lead.length && floor === 1;
        if (!fresh) G.sandbox(state, () => {
          const run = NS.Tower.newRun();
          run.floor = floor;
          run.mons.unshift(...lead.map((m) => ({ uid: `t:${m.uid}`, src: m.uid, id: m.id, level: Math.min(m.level, C.TOWER.LEVEL_MAX), xp: 0, shiny: m.shiny, rank: m.rank })));
          btFloorRest('tower', state);
        });
        try { ported = await btFloorRun(f, {}, JSON.parse(JSON.stringify(state)), n, fresh, E, clock, { held: true }); } catch (e) { broke = e; }
        return ported && !ported.upto ? null : stood(await btFloorRun(f, {}, state, n, fresh, null, clock, ported ? { max: ported.upto } : {}));
      } };
    },
    // The time away (away) against the game's own (Adventure.offline): at a ✦, in a zone, at Arceus's capture, in a
    // chapter's Mega Raid (the clock put on to one, now and then to its last minutes), at a Legendary Mega Raid's capture
    // or its ✦ (on its day, as often as not so late that it ends in the time away), at a raid, its allies, those lent that
    // join it on the way (since v0.6.351) and its misses so far drawn, or in a run of the Battle Tower or the Candy Factory
    // (its day's type drawn here). The team is the one the game's matchup reckoning puts first of every species, at its
    // best or still growing, no three as fast as each other and, half the time, no two, now and then only three to five of
    // them, as the foe's rage goes by how many stand (since v0.6.354); a run's is drawn at random. Now and then left a few
    // steps in. Left at the first moment of a few whose catch comes in it, if any's does, else at one whose turns' order is
    // set: as many steps before the catch (or before the place shuts, and the game leaves it, or the run is over), the same
    // fights won and lost, all left as they were. The roaming legends are caught, as the game draws where one goes with its
    // weather each time it is played; nor is a raid held whose day ends in the time away, or a run of the Tower whose week
    // does.
    // The game counts that time from the last step it played, on a clock that reads Date.now and never goes back: a step
    // is played on another copy, then Date.now put on by the time away, nothing else of the page's running meanwhile.
    // Put right by the server's after that, the clock stands still until it is past where it was: put on to there first.
    // Since v0.6.342 it takes no jump of Date.now's that performance.now does not make too: both are put on (__ccTick)
    away: () => {
      const A = NS.Adventure, MC = NS.MegaChapters, RD = NS.Raids, WB = NS.WorldBoss, every = C.ACTION_MS / Math.max(A.speed(), C.ACTION_MS / C.OFFLINE_STEP_MS);
      const what = pick(['elite', 'zone', 'zone', 'raid', 'mch', 'mraid', 'wbz', 'arceus', 'tower', 'candy']), r = pick(raids), reg = pick(RD.REGIONS()).key;
      const climb = what === 'tower' || what === 'candy', steps = climb ? 1500 : 600, tier = what === 'elite' || what === 'arceus' ? BT_CHROMA : what === 'mraid' ? pick([BT_MCAP, BT_CHROMA]) : 0;
      const z = what === 'mch' ? LZ.get(MC.zoneId(r.key)) : what === 'wbz' || what === 'arceus' ? LZ.get(493) : what === 'mraid' ? pick(LZ.MEGA_ZONES) : pick(G.sandbox(save([]), () => zones.filter((x) => !LZ.shut(x.id))));
      const f = climb ? { kind: what, reg: 'kanto', foe: '' } : what === 'raid' ? { kind: what, reg, foe: pick(RD.pool(reg)) }
        : { kind: what === 'arceus' ? 'elite' : what, id: z.id, reg: z.region, foe: what === 'mch' ? r.mega : (tier ? LZ.eliteFoe(z) : zoneFoe(z)) ?? z.id, ...(tier ? { tier, chroma: tier === BT_CHROMA ? 2 : 0 } : {}), mch: r.key };
      f.key = `away:${what}:${f.reg}:${f.foe}`;
      // The Pokémon sent, a raid's allies with them, and what else the time away goes by; a catch joins them only in the game
      const sent = (s) => (climb ? s[what].run?.mons || [] : [...s.mons.filter((m) => team.includes(m.uid)), ...Object.values(s.fl?.copies || {}), ...(s.adv.event ? s.raids.allies : [])]).map((m) => [m.uid, m.hp ?? null, m.level, m.xp]);
      const told = (s, end, n, won, lost, floor = null) => ({ win: end === 'caught' || end === 'over', prog: 1, steps: n, won, lost, floor, mark: end !== 'shut' && JSON.stringify([s.adv.battle && [s.adv.battle.turn, s.adv.battle.enemies.map((m) => [m.id, m.level, m.hp])],
        sent(s), s.money, s.mega?.r, end === 'caught' || [s.legTries, s.raids?.pity]]) });
      const box1 = (s) => climb && btFloorRest(what, s);   // the modules' cache of the run's Pokémon, no other copy's
      const on = (s, dice, run) => G.sandbox(s, () => { G.setDice(G.awayDice(dice)); box1(s); try { return run(s.adv); } finally { G.setDice(null); G.setClock(null); box1(s); } });
      function stage(S) {
        const adv = A.ensure(), fast = {}, most = pick([1, 2]), grown = !!tier || rnd() < 0.5, level = grown ? C.MAX_LEVEL : int(75, 99);
        if (climb) {
          // A run just begun, the Tower's with the whole box, no floor of it a record, which the page would tell of
          S.mons = box(what === 'tower' ? int(6, 24) : C.CANDY_RUN.TEAM, int(30, 90), rnd() < 0.5);
          if (what === 'tower') { S.tower = { run: null }; NS.Tower.newRun(); S.tower.best = { week: NS.Tower.weekKey(), floor: Number.MAX_SAFE_INTEGER, ms: 0 }; }
          else S.candy = { v: NS.CandyRun.state().v, played: null, best: 0, total: {}, last: null, run: { day: RD.dateKey(), type: pick(NS.CandyRun.TYPES), from: 1, floor: 1, ms: 0, at: G.time(), mons: S.mons.map((m) => ({ ...m, uid: `c:${m.uid}`, src: m.uid })), got: {}, skipPaid: true } };
          if (!A.startTower(true, what)) throw new Error(`no run of the ${what}`);
          return;
        }
        S.mons = ids.filter((id) => id !== f.foe && id !== f.id).map((id) => ({ ...G.makeMon(id, level), uid: `a${id}`, rank: grown ? 5 : 3 }));
        const worth = new Map(S.mons.map((m) => [m.uid, +A.counterParts(m, { id: f.foe, level: C.MAX_LEVEL, boss: true }).value || 0]));
        const apart = (u) => { const v = G.statsOf(G.getMon(u)).spe; return (fast[v] = (fast[v] || 0) + 1) <= most; };
        const able = [...worth.keys()].sort((x, y) => worth.get(y) - worth.get(x)).filter((u) => btCan(f, G.getMon(u)) && apart(u));
        team = G.eliteTeam(able).slice(0, what !== 'raid' && rnd() < 0.3 ? int(3, 5) : C.TEAM_SIZE || 6);
        // Half of the raids have one to four more lent, by two friends, picked while it runs: they join it at its next try
        const late = what === 'raid' && rnd() < 0.5 ? able.map(G.getMon).filter((m) => !team.includes(m.uid) && !G.isLegend(m.id)).slice(0, int(1, C.RAID.LENT)).map((m, i) => ({ ...m, uid: `f:${i < 2 ? 'pal' : 'mate'}:${m.uid}`, lent: { from: i < 2 ? 'pal' : 'mate', name: i < 2 ? 'Pal' : 'Mate', u: m.uid } })) : [];
        S.mons = S.mons.filter((m) => team.includes(m.uid));
        // Hardly any team wins at a Legendary Mega Raid: half of them made twice as strong there, for its Ball to be thrown
        if (what === 'mraid' && rnd() < 0.5) for (const m of S.mons) m.statMult = 2;
        // Now and then one of a zone's is lent by a friend: the save keeps it apart from the box, and it never grows
        if (what !== 'raid' && rnd() < 0.3) {
          const i = int(0, team.length - 1), m = G.getMon(team[i]), uid = `f:pal:${m.uid}`;
          S.mons = S.mons.filter((x) => x !== m);
          (S.fl ||= {}).copies = { [uid]: { ...m, uid, ...(m.shiny ? { sb: 0 } : {}), lent: { from: 'pal', name: 'Pal', u: m.uid } } };
          team[i] = uid;
        }
        Object.assign(adv, { event: null, tower: null, league: null, zone: null, battle: null, pending: null, node: 0 });
        G.enterRegion(f.reg);
        // Berries at work, which may run out on the way, and a companion some knockouts into its next candy
        Object.assign(S, { team: S.mons.map((m) => m.uid), road: null, eventTeams: { [`zone:${f.id}`]: [...team] }, buddy: { uid: pick(S.mons).uid, ko: int(0, 99) }, buffs: {} });
        for (const [key, b] of Object.entries(C.BUFF_BERRIES)) if (['capture', 'xp', 'money'].includes(b.family) && rnd() < 0.3) S.buffs[b.family] = { key, until: G.time() + int(1, 14) * 6e4 };
        if (what !== 'raid') {
          if (what === 'zone') S.legTries = { [f.foe]: pick([0, C.LEGEND_PITY.FROM - 1, C.LEGEND_PITY.FROM, 500]) };
          if (what === 'mch') {
            (S.mega ||= { g: {}, s: {} }).r = { [r.key]: int(0, 400) };
            if (rnd() < 0.5) S.buffs.roam = { key: 'rowap-berry', at: G.time(), until: G.time() + 6e4 };
          }
          btStage(f, adv);
          for (const x of adv.nodes) { delete x.nocatch; delete x.spirit; }
          // A Legendary Mega Raid at its capture, or at its ✦ with every step before it behind
          if (what === 'mraid') S.elite = { [f.id]: tier === BT_CHROMA ? { r: { t: C.ELITE.TIERS.at(-1), ats: {} }, mc: { caught: 1 } } : { r: { t: 0, ats: {} } } };
          if (tier === BT_MCAP) adv.zone.mcap = true;
          if (what === 'mraid') S.elite[f.id][adv.zone.mcap ? 'mc' : 'cx'] = { tries: pick([0, C.MEGA_RAID.PITY.FROM, 500]) };
        } else {
          // Your two and the allies' four, the rest of the six the raid takes, some of them a friend's, made stronger for it
          const own = team.slice(0, C.RAID.MINE), date = RD.dateKey();
          const allies = S.mons.filter((m) => !own.includes(m.uid)).map((m, i) => ({ ...m, uid: `ally${i}`, xp: 0, rank: int(1, 3), bot: true, owner: 'ally', ...(rnd() < 0.5 ? { statMult: 1 + int(1, 5) / 50 } : {}) }));
          S.mons = S.mons.filter((m) => own.includes(m.uid));
          S.fl = { copies: Object.fromEntries(late.map((m) => [m.uid, m])) };
          const allyFrom = [['f-pal', 0, 2], ['bot-1', 2, 4]].map(([key, i, j]) => ({ key, name: key, sprite: 'red', mons: allies.slice(i, j).map((m) => m.uid) }));
          Object.assign(S, { team: own, eventTeams: { [RD.teamKey(f.reg)]: [...own, ...late.map((m) => m.uid)] }, raids: { ...S.raids, done: {}, allies, allyFrom, pity: { [f.reg]: { n: pick([0, int(0, C.RAID.PITY - 1), C.RAID.PITY - int(1, 8)]), whole: true, date } } } });
          adv.event = { raid: true, reg: f.reg, date, id: f.foe, seq: `R:${f.reg}:${date}`, level: C.RAID.LEVEL, back: adv.chapter, loops: 0, loopMs: 0, loopSteps: 0, loopAway: 0, runMs: 0 };
          adv.nodes = RD.buildRun(adv.event);
        }
        G.healTeam();
      }
      let ported = null, broke = null, team = [];
      return { f, level: 100, play: async (state, n, use) => {
        if (use.E) { if (broke) throw broke; if (ported.end === 'tie') use.ties = 1; return ported.said; }
        const now = Date.now, put = () => { for (const was = G.time(); G.time() <= was;) at += 6e4; };
        let at = now.call(Date), left = null;
        const start = at - performance.now();
        Date.now = () => at;
        window.__ccTick = () => at - start;
        try {
          put();
          if (what === 'mch' || what === 'mraid') {
            const open = G.sandbox(JSON.parse(JSON.stringify(state)), () => {
              const mch = what === 'mch', from = G.time(), isUp = (t) => { G.setClock(t); return mch ? MC.active(r.key) : !NS.MegaRaid.closed(); }, ends = (t) => (mch ? NS.WEATHER.endsAt() : NS.MegaRaid.weekEnds(t));
              try { for (let h = 0; h < 24 * 32; h++) if (isUp(from + h * 36e5)) { G.setClock(from + h * 36e5); return rnd() < (mch ? 0.3 : 0.5) ? ends(from + h * 36e5) - int(2, 9) * 6e4 : from + h * 36e5; } } finally { G.setClock(null); }
              return null;
            });
            if (open == null) return null;
            at += Math.max(0, open - G.time());
          }
          state.roam = { at: {}, caught: C.ROAMING.GROUPS.flatMap((g) => g.ids) };
          if (what === 'wbz' || what === 'arceus') state.wb = { fight: { first: WB.at18(G.time(), -3), n: 1, fallAt: G.time() - 36e5 } };
          if (what === 'arceus') {
            state.wb.caught = 1;
            Object.assign(state.wb.fight, { s2: G.time() - 6e4, types: ['dragon', 'electric', 'normal'] });
            state.elite = { 493: { ed: 1, r: { t: 5, ats: {} } } };
          }
          G.sandbox(state, () => stage(G.S));
          left = JSON.stringify(state);
          if (rnd() < 0.4) {
            const s = JSON.parse(left);
            on(s, n, () => { for (let i = int(1, 60); i > 0; i--) A.step(); });
            if ((s.adv.zone || s.adv.event || s.adv.tower) && !s.adv.pending) left = JSON.stringify(s);
          }
          for (let i = 0; i < 12 ? (climb ? !ported || ported.end === 'tie' : ported?.end !== 'caught') : i < 40 && ported.end === 'tie'; i++) {
            const s = JSON.parse(left), last = (at++, G.time()), w = on(s, last, (adv) => { const x = E.away(adv, last, every, steps); x.run(Infinity); return x.out; });
            ported = { end: w.end, said: told(s, w.end, w.steps, w.won, w.lost, w.floor) };
          }
        } catch (e) { broke = e; }
        try {
          if (!left) return null;
          on(JSON.parse(left), 'left', () => A.step());
          const s = JSON.parse(left), away = Math.floor((steps - 1) * every) + 1;
          at += away;
          if (what === 'raid' ? s.adv.event.date !== RD.dateKey() : what === 'tower' && s.tower.run.week !== NS.Tower.weekKey()) return null;
          return G.sandbox(s, () => {
            box1(s);
            try {
              const o = A.offline(away), ended = () => (o.sum.captures.length || o.sum.gems?.length ? 'caught' : s.adv.zone || s.adv.event || s.adv.tower ? null : climb ? 'over' : 'shut');
              let k = 0;
              while (!ended() && !o.run(0)) k++;
              return climb ? told(s, ended(), ended() ? k - 1 : k, 0, 0, o.sum.tower.floor) : told(s, ended(), ended() ? k - 1 : k, o.sum.battles, o.sum.defeats);
            } finally { box1(s); }
          });
        } finally { Date.now = now; window.__ccTick = null; }
      } };
    },
    expedition: () => { const th = pick(C.UNDERGROUND.THEMES), start = pick([1, 1, ...(C.UNDERGROUND.START_FLOORS || [])]); return { f: { key: `expedition:${th.key}:${start}` }, level: int(30, 100), size: 3, sim: true, th, start }; },
  };
  // A team the core finds, for the kinds of fight hardly a drawn one wins (hard), so that their end is held to the game
  // too: the best of some hundred out of a pool of strong ones, few of them legends, as the rules of these fights let
  // few in; then one after another changed for any other that does better. On dice of its own
  const hard = ['elite', 'mraid', 'league'], legends = ranked.filter((id) => G.isLegend(id)).slice(0, 40), others = ranked.filter((id) => !G.isLegend(id)).slice(0, 160);
  async function found({ f, when }) {
    const pool = Array.from({ length: 48 }, (_, i) => mon(C.MAX_LEVEL, true, i < 8 ? legends : others)), S = { ...base, mons: pool, team: [] }, A = btArena(f, S, when);
    if (!A) return null;
    const runs = 12, job = { runs: 0 }, rolls = new Int32Array(4 * runs), six = () => { const t = new Set(); while (t.size < 6) t.add(int(0, pool.length - 1)); return [...t]; };
    for (let r = 0; r < runs; r++) rolls.set(btDice(`cc|${f.key}|${1000 + r}`), 4 * r);
    const bestOf = async (list) => {
      const teams = G.sandbox(S, () => list.filter((t) => new Set(t).size === 6 && G.eliteTeam(t.map((i) => pool[i].uid)).length === 6));
      const got = await btCorePlay(job, A, teams.map((t) => t.map((i) => A.place(pool[i]))), rolls, runs);
      let top = null;
      for (const [i, team] of teams.entries()) {
        let worth = 0;
        for (let o = 5 * i * runs; o < 5 * (i + 1) * runs; o += 5) worth += got[o] > 0 ? 1 : got[o + 1] / 2;
        if (!top || worth > top.worth) top = { team, worth };
      }
      return top;
    };
    let top = await bestOf(Array.from({ length: 400 }, six));
    for (let round = 0; top && round < 5; round++) {
      const next = await bestOf(top.team.flatMap((_, i) => pool.map((_, j) => top.team.map((x, k) => (k === i ? j : x)))));
      if (next.worth <= top.worth) break;
      top = next;
    }
    return top && top.team.map((i) => pool[i]);
  }
  const out = {}, t0 = performance.now(), names = Object.keys(KINDS).filter((k) => !only || only.includes(k)), pause = () => new Promise((r) => setTimeout(r, 0));
  for (const kind of names) out[kind] = { runs: 0, same: 0, won: 0, tied: 0, odd: 0, unported: 0, apart: 0, skipped: 0, ms: 0, core: BT_CORE.has(kind) || kind === 'arceus' ? { runs: 0, same: 0, tied: 0, apart: 0, left: 0 } : null, cases: [] };
  const note = (k, text) => { if (k.cases.length < 5) k.cases.push(text); };
  if (names.includes('gym')) knockout('gym');
  if (names.includes('horde')) knockout('horde');
  if (names.includes('zone')) {
    for (const n of [C.LEGEND_PITY.FROM - 1, C.LEGEND_PITY.FROM, 500, 1000]) knockout('zone', n);
    knockout('zone', 500, true);
  }
  await rerolls();
  tastes();
  // The time away puts the page's clock on, past the stay of the roaming legends the other kinds' save was made with:
  // played last, for the last sixth of the time
  for (let n = 0; performance.now() - t0 < secs * 1000; n++) {
    const last = performance.now() - t0 > secs * 1000 * 5 / 6, turn = names.filter((k) => (k === 'away') === last), kind = turn.length ? turn[n % turn.length] : names[n % names.length], k = out[kind], x = KINDS[kind]();
    if (!x) { k.skipped++; continue; }
    // Now and then fewer than six come, or one of a kind of its own: a Ditto, which fights as its target does, or one
    // with no move that does damage; there is a companion, or a berry for experience; or they come in in their own order
    const strong = hard.includes(kind) && rnd() < 1 / 3 ? await found(x) : null, mons = strong || box(x.size || (rnd() < 0.2 ? int(1, 5) : 6), x.level, rnd() < 0.5);
    for (let k = !strong && rnd() < 0.2 ? int(1, 2) : 0; k > 0; k--) mons[int(0, mons.length - 1)] = mon(x.level, false, rnd() < 0.5 ? [G.DITTO] : bare);
    // A Mega among them, more of them in the box at home, and one lent by a friend, which the save holds apart from the box
    const trialed = BT_CORE.has(kind), rest = x.again && rnd() < 0.5 ? Array.from({ length: pick([3, 40]) }, () => mon(int(5, 100), false, rnd() < 0.3 ? megas : ids)) : [];
    if (!strong && x.again && rnd() < 0.2) mons[int(0, mons.length - 1)] = mon(x.level, true, megas);
    if (x.again && !strong && rnd() < 0.3) {
      const [key, pool] = pick(powers), m = mon(C.MAX_LEVEL, true, pool);
      delete m.ban;
      m.ban = G.attacksOf(m).map((x) => x.key).filter((k) => k !== key);
      mons[int(0, mons.length - 1)] = m;
    }
    if (x.again && !strong && x.f.id !== 493 && rnd() < 0.15) {
      const m = mons[0] = mon(x.level, true, [493]);
      for (const id of [49301, 49302, 49303, 49304, 49313]) rest.push({ ...mon(x.level, true, [id]), shiny: m.shiny });
    }
    if (kind === 'arceus' && rnd() < 0.5) for (const m of mons) m.statMult = 2;
    const pal = trialed && btZone(x.f) && !strong && rnd() < 0.2 ? pick(mons) : null;
    if (pal) Object.assign(pal, { lent: { from: 'pal', name: 'Pal', u: pal.uid }, uid: `f:pal:${pal.uid}`, ...(pal.shiny ? { sb: Math.round(C.SHINY_DEX.MAX * 100) } : {}) });
    // Those below the top level (low) on their way to the next, as often as not right before it: so close that the last
    // foe's experience gets one there, or as far as the companion's candy does
    const low = mons.filter((m) => m.level < C.MAX_LEVEL && m !== pal);
    G.sandbox(save(mons), () => { for (const m of low) m.xp = Math.floor(G.xpForNext(m.level, m) * (rnd() < 0.5 ? rnd() : 1 - pick([0.005, 0.03]) * rnd())); });
    // A region still played apart (link), seen from either side: only its own Pokémon fight there, and only the others elsewhere
    const i = int(1, regions.length - 1), link = trialed && x.f.reg && rnd() < 0.15 ? { from: regions[i - 1].key, to: regions[i].key, side: pick(['from', 'to']), at: 1, stash: { money: 0, items: {}, team: [], balls: { balls: 0, free: 0 } } } : null;
    if (link) for (const m of mons) m.reg = x.f.reg;
    const mate = rnd() < 0.3 ? pick(low.length ? low : mons) : null, own = { ...(mate ? { buddy: { uid: mate.uid, ko: Math.max(0, G.buddyGoal(mate) - int(1, 6)) } } : {}), ...(rnd() < 0.2 ? { buffs: { xp: { key: 'pinap-berry', until: G.time() + 1e10 } } } : {}), ...(rnd() < 0.1 ? { autoSwitch: false } : {}), ...(link ? { link } : {}) };
    const state = JSON.stringify({ ...save(mons), mons: [...mons.filter((m) => m !== pal), ...rest], ...(pal ? { fl: { copies: { [pal.uid]: pal } } } : {}), ...own, ...x.held }), at = `${x.f.key} seed ${n}`, t1 = performance.now();
    const share = new Map(), use = { E, share, ties: 0, noisy: false, failed: false }, ref = { E: null, ties: 0, noisy: false, failed: false };
    let port, game, failed = null;
    const play = async (u, seed = n) => {
      if (x.again) {
        // Whether a wild one is a horde, the game draws on Math.random (in reach here, see source): the same numbers
        // for every run on a seed, and low ones among them for the hordes wanted
        const next = dice(seed);
        window.__ccRandom = () => { const v = next(); return x.horde && v < 0.4 ? 0 : v; };
        if (five) C.HORDE.SIZE = x.horde || five;
        try { return x.play(JSON.parse(state), seed, u); } finally { window.__ccRandom = null; if (five) C.HORDE.SIZE = five; }
      }
      if (!x.sim) return x.play(JSON.parse(state), seed, u);
      if (!u.E) return NS.Underground.simulate(mons, NS.Underground.themeOf(x.th.key), x.start, n);
      const job = { share: u.share }, r = E.ugSim(u.first ? [...mons].reverse() : mons, NS.Underground.themeOf(x.th.key), x.start, n, job);
      u.ties = job.ties || 0;
      return r;
    };
    // A fight the game does not start on this save, or in which nothing was done to a foe, is none to hold the port to;
    // nor is a run for the hordes that met none
    try { game = await play(ref); } catch (e) { note(k, `${at}: the game: ${String(e?.message || e).slice(0, 160)}`); }
    if (!(game?.win || game?.prog > 0 || game?.floor > 0 || game?.floors > 0) || (x.horde && !ref.noisy)) { k.skipped++; continue; }
    // On other dice first, an expedition's team in another order, so that what the port keeps from one run of a save to
    // the next (share) is held to the game too
    if (x.again || x.sim) try { await play({ E, share, ties: 0, first: true }, n + 1e6); } catch {}
    try { port = await play(use); } catch (e) { failed = e; }
    const said = JSON.stringify(game);
    k.runs++;
    k.ms += performance.now() - t1;
    if (failed?.unported) k.unported++;
    else if (failed) { k.apart++; note(k, `${at}: the port failed: ${String(failed?.stack || failed).slice(0, 300)}`); }
    else if (JSON.stringify(port) === said) { k.same++; if (game.win || game.floor > 5 || game.floors > 5) k.won++; }
    else if (use.ties) k.tied++;
    // Chrome 149 and later sort a turn order over once, drawing on its speed tie again, as they first meet one in code
    // just compiled: that run of the game's alone ends another way, and as the port's when played again
    else if (JSON.stringify(port) === JSON.stringify(await play(ref))) k.odd++;
    else { k.apart++; note(k, `${at}: the game ${said.slice(0, 200)}, the port ${JSON.stringify(port)?.slice(0, 200)}`); }
    const c = k.core;
    if (c) {
      let r = null, why = null;
      try { r = inCore(x, JSON.parse(state), n); } catch (e) { why = String(e?.stack || e).slice(0, 300); }
      if (!r && !why) c.left++;
      else if (r?.ties) c.tied++;
      else if (r && (r.said === figures(game) || r.said === figures(await play(ref)))) { c.runs++; c.same++; }
      else { c.runs++; c.apart++; note(k, `${at}: the game ${figures(game)}, the core ${why || r.said}`); }
    }
    await pause();
  }
  return { build: window.BUILD, kinds: out };
}

// ---- The pusher held to a live table (with --pusher) ----
// The tool follows the game's Coin Pusher medal by medal: its launcher's sweep, the game's own draws, the medal's path
// to its bin (pushRng). Here that follow is held to the live game in a throwaway page on no one's save: medals the
// game's own launch button drops must settle where the model says they settled (its fits), none may settle outside it
// (three of those and the model gives its lock up), and both ways back from a lost lock are held too: a reload of the
// page (the model re-locks onto the continued table's own start) and a forced loss (the model must rebuild its place
// from the witnesses the next medals leave). The fights of --pusher are physics, so it runs on the page's real time,
// with the page's own Game Corner open; the dayfile and dice stubs of the fights above are of no use down there.
async function pusherParity(page, { secs }) {
  const ev = (code) => page.ev(`window.__ccIn(${JSON.stringify(code)})`);
  const problems = [];
  const run = { drops: 0, fits: 0, miss: 0, losses: 0, reload: null, recover: null };
  const settle = async () => {
    for (let i = 0; ; i++) {
      if (await page.ev('!!(window.__ccIn && window.__ccIn("NS")?.Game?.S)').catch(() => false)) break;
      if (i > 120) throw new Error('the game did not load with the script on it (pusher run)');
      await sleep(500);
    }
    // headless Chrome shows no compositor frames: the boot splash's fade animation never finishes, and the game
    // waits on it before it builds its screens — finish it by hand, then clear what an unfinished one leaves
    for (let i = 0; i < 60; i++) {
      if (await page.ev('(() => { for (const a of document.getAnimations ? document.getAnimations() : []) { try { a.finish(); } catch { /* gone */ } } return !document.body.classList.contains("titled"); })()')) break;
      if (i === 59) await page.ev('(() => { document.querySelectorAll(".title-fx,.ti-logo").forEach((e) => e.closest("div")?.remove()); document.body.classList.remove("titled"); return 1; })()');
      await sleep(500);
    }
    await sleep(1000);
  };
  const snap = () => ev('(() => { const s = pushRng; return s ? { ok: !!s.ok, miss: s.miss, fits: s.fits, drops: s.drops, rec: !!s.recover } : null; })()');
  const openTable = async () => {
    await ev('(() => { NS.Screens.casino.init(); NS.App.show("casino"); return 1; })()');
    await sleep(800);
    await ev('(() => { const b = [...document.querySelectorAll("#screen-casino button")].find((x) => /coin pusher/i.test(x.textContent)); b?.click(); return !!b; })()');
    for (let i = 0; !(await ev('!!(pushTable() && pushBoard())').catch(() => false)); i++) {
      if (i > 30) return false;
      await sleep(500);
    }
    await ev('(() => { const m = document.querySelector(".modal-root.open"); if (m) [...m.querySelectorAll("button")].pop()?.click(); return 1; })()'); // the rules, read once
    await ev('(() => { pushWake(); return 1; })()');
    await sleep(800);
    return true;
  };
  // Launch through the game's own button and watch the model: it counts its own observed medals (drops), its settled
  // agreements (fits) and its refusals (miss); a step from ok to not-ok is a lock given up. With before named the
  // watch stops the moment that flag turns true, and says how many medals it took.
  const watch = async (want, capMs, { before = null } = {}) => {
    const t0 = Date.now(); let prev = await snap(), got = 0;
    while (Date.now() - t0 < capMs) {
      await ev('(() => { const b = document.querySelector(".cs-ulaunch"); if (b) b.click(); return !!b; })()');
      await sleep(2300);
      const s = await snap();
      if (!s) continue;
      run.miss = Math.max(run.miss, s.miss);
      if (prev && prev.ok && !s.ok) run.losses++;
      if (prev) { if (s.drops > prev.drops) { got++; run.drops += s.drops - prev.drops; } run.fits = Math.max(run.fits, s.fits); }
      prev = s;
      if ((before && s[before] && got) || got >= want) return { s, got };
    }
    return { s: prev, got };
  };
  // A fresh save first: the whole story behind it and coins enough, then one clean load to play it all on
  await settle();
  await ev('(() => { const NS = window.__ccNS; if (NS.CasinoPushOn?.() !== true) Object.assign(NS.Adventure.ensure(), { unlocked: NS.STORY.CHAPTERS.length - 1 }); NS.Game.addItem("coin", 300000); NS.Game.save(); return 1; })()');
  await page.ev('location.reload()').catch(() => {}); // the load is on its way: the answer may drown
  await settle();
  if (!(await openTable())) { problems.push('pusher: the Game Corner opened on no Coin Pusher table'); return { pusher: run, problems }; }
  const a = await watch(40, secs * 1000 / 2);
  if (!a.s?.ok || a.got < 15) problems.push(`pusher: only ${a.got} medals went and the model says ${JSON.stringify(a.s)}`);
  if (run.miss >= 3 || run.losses) problems.push(`pusher: the model gave up its lock ${run.losses} times over ${run.drops} medals (worst miss ${run.miss})`);
  // The reload: the table goes on from the save, and the model must find that table's own start in its tape again
  await page.ev('location.reload()').catch(() => {});
  await settle();
  if (!(await openTable())) { problems.push('pusher: the table did not reopen after the reload'); return { pusher: run, problems }; }
  const b = await watch(12, 60000, { before: 'ok' });
  run.reload = b.got;
  if (!b.s?.ok) problems.push(`pusher: after the reload the model stayed unlocked over ${b.got} medals`);
  // The forced loss: from here the model may only find its place again through what the next medals witness
  await ev('(() => { pushLose(pushRng); return !!pushRng.recover; })()');
  const c = await watch(14, 80000, { before: 'ok' });
  run.recover = c.got;
  if (!c.s?.ok) problems.push(`pusher: after a forced loss the model did not re-lock within ${c.got} medals`);
  return { pusher: run, problems };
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
// The userscript with a way into its scope, for the fights alone. The game locks Math and its own settings as it loads:
// before that Math.random and performance.now are put within reach, and the settings of its hordes are left open. It
// finds a file of no day in its storage, which rerolls fills
const source = `if (location.origin === ${JSON.stringify(GAME.slice(0, -1))}) { try { localStorage.setItem('cc-debug', '1'); localStorage.setItem('cc-open', 'false'); localStorage.setItem('pokecatch.dayfile', '{"v":1,"day":"","raids":{}}'); } catch {} }\n`
  + `{ const real = Math.random, freeze = Object.freeze; Math.random = () => (window.__ccRandom ?? real)(); Object.freeze = (o) => (typeof o?.RIPOSTE === 'number' ? o : freeze(o)); }\n`
  + `{ const tick = performance.now.bind(performance); performance.now = () => (window.__ccTick ?? tick)(); }\n`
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
  res = pusher ? await pusherParity(page, { secs })
    : await page.ev(`window.__ccIn(${JSON.stringify(`(${parityPage})(${JSON.stringify({ secs, seed, only })})`)})`);
} catch (e) { res = { error: String(e?.stack ?? e).slice(0, 2000) }; } finally { await page?.close(); }
const kinds = Object.entries(res.kinds ?? {});
// A kind none of whose runs could be held says as little as one never played
const held = (what, k, cases) => (k.apart ? [`${what}: ${k.apart} of ${k.runs} runs ended apart from the game's\n  ${cases.join('\n  ')}`] : k.same ? [] : [`${what}: no run held to the game\n  ${cases.join('\n  ')}`]);
res.problems = [...(res.error ? [res.error] : []), ...(res.problems ?? []), ...kinds.flatMap(([kind, k]) => [...held(kind, k, k.cases), ...(k.core ? held(`${kind} in the core`, k.core, k.cases) : [])])];
res.ok = !res.problems.length;
res.seed = seed;
res.secs = Math.round((Date.now() - t0) / 1000);
if (outPath) writeFileSync(outPath, JSON.stringify(res, null, 1));
console.log(`seed ${seed}`);
// A run that met a speed tie may differ between two runs of the game itself and tells nothing
for (const [kind, k] of kinds) console.log(`${kind.padEnd(11)}${k.same} of ${k.runs} alike (${k.won} won), ${k.apart} apart; left out: ${k.tied} with a speed tie, ${k.odd} the game played another way once, ${k.unported} the port leaves to the game, ${k.skipped} the game did not play`
  + (k.core ? `\n${''.padEnd(11)}in the core ${k.core.same} of ${k.core.runs} alike, ${k.core.apart} apart; left out: ${k.core.tied} with a speed tie, ${k.core.left} the core leaves to the port` : ''));
if (res.pusher) console.log(`pusher     ${res.pusher.drops} medals dropped, ${res.pusher.fits} held to the game, worst miss ${res.pusher.miss}, ${res.pusher.losses} locks given up; re-locked ${res.pusher.reload ?? 'never'} medals after a reload, ${res.pusher.recover ?? 'never'} after a forced loss`);
if (!res.ok) console.error(res.problems.join('\n'));
process.exit(res.ok ? 0 : 1);
