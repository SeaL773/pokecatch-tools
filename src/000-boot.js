// ==UserScript==
// @name         PokeCatch Tools
// @name:zh-CN   PokeCatch 工具箱
// @namespace    seal.pokecatch.catchcompass
// @version      6.18.3
// @builds       6.18.2 25df107092 7f173c6f82
// @bundles      6.18.2 5af94fde34
// @description  Poke'Catch toolbox: what each chapter lets you catch, every Pokémon and Mega Stone with its sources, a hunting queue that replays on its own, the next wild shiny and steering it, the next daycare eggs, Game Corner slots, pachinko and Coin Pusher prizes ahead, Underground teams and the next geode gems, your odds in legend, Elite, gym and Mega Raid fights with the best team and moves worth banning, and today's raid, Arceus, the Pokéblock boss, the Candy Factory and the Battle Tower worked out.
// @description:zh-CN  Poke'Catch 工具箱：本章能抓什么、挂图拿到了什么、完整图鉴和全部超级石的获取途径、自动跑图的捕捉队列、下一只野生异色和卡异色、培育屋接下来的蛋、游戏城老虎机结果、弹珠台中间洞的奖品预测、推币机接下来的奖品和推奖品的投币位置、地下通道每个栏位该派的队伍、挖矿记录和晶洞接下来开出的宝石、传说/精英/道馆/超级团体战的胜率、PC 里的最佳队伍和值得禁用的招式，以及今日团体战（连同同伴）、阿尔宙斯、宝可方块首领、糖果工厂和对战塔的模拟。
// @license      MIT
// @author       SeaL773
// @copyright    2026, SeaL773 (https://github.com/SeaL773)
// @match        https://pokecatch-online.app/*
// @icon         https://pokecatch-online.app/assets/items/poke-ball.png
// @grant        GM_xmlhttpRequest
// @run-at       document-start
// @noframes
// @homepageURL  https://github.com/SeaL773/pokecatch-tools
// @supportURL   https://github.com/SeaL773/pokecatch-tools/issues
// @downloadURL  https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/pokecatch-catch-compass.user.js
// @updateURL    https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/pokecatch-catch-compass.user.js
// ==/UserScript==

// PokeCatch Tools (PokeCatch 工具箱), original author SeaL773: https://github.com/SeaL773/pokecatch-tools
// You may use, copy, modify, share and sell this script under the MIT License below. Every copy and every modified
// version must keep the copyright notice and the license text; please also name the original author with a link to
// the repository above. If it helps you, a star on GitHub is appreciated.
// To start in time, the script goes without most of its comments: the source with all of them is in src/ there.
// 原作者 SeaL773，原版见上方链接。本脚本按下面的 MIT 许可证开源，可以使用、复制、修改、转发和出售；任何副本和改版都
// 必须保留版权声明和许可证全文，也请注明原作者并附上原版链接。觉得好用的话，请到 GitHub 给原作者点个 Star。
// 为了及时启动，本文件省去了大部分注释，带全部注释的源码在上方链接的 src/ 里。
//
// MIT License
//
// Copyright (c) 2026 SeaL773
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.

(function (names) {
  'use strict';
  // A userscript manager looks every name not declared in here up through a stand-in for the window, which is slow: those
  // the script's long calculations use are taken once, from the world the script runs in. The window's would be the
  // page's, which fail the script where it runs beside the page (on Firefox)
  const { Array, Boolean, DataView, Date, Error, Float64Array, Function, Infinity, Int32Array, Intl, JSON, Map, Math, NaN, Number, Object,
    Promise, Proxy, Reflect, RegExp, Set, String, Uint8Array, WeakMap, WeakSet, document, globalThis, parseFloat, parseInt, undefined } = names;
  // The page's own window, taken from its document: a manager gives the script a stand-in for it, which lacks what the
  // page set there
  const window = document.defaultView;
  // The page's at each call: Poke'Catch Keep Alive puts its own there, which go on while the tab is hidden
  const requestAnimationFrame = (fn) => window.requestAnimationFrame(fn), cancelAnimationFrame = (id) => window.cancelAnimationFrame(id);

(function runOnVerifiedBuild(start) {
  // Start only when the game's main script is inserted under a verified build (checked), before it executes; Poke'Catch
  // Keep Alive's copy of it (keptCopy) counts as it. BUILD, the one this version was made for, and URL are deployment
  // identifiers, not a digest of the response bytes.
  const BUILD = '7f173c6f82';
  const VERSION = '6.18.3';
  // boot.js may use different same-origin bundle names under the same deployment identifier.
  const MAIN = /^\/bundle\/app\.[0-9a-f]{10}\.js$/;
  const GAME_ORIGIN = 'https://pokecatch-online.app';
  // The content hash a main script's name carries, or null when its name carries none (a blob:)
  const bundleOf = (url) => (url && /^\/bundle\/app\.([0-9a-f]{10})\.js$/.exec(url.pathname)?.[1]) || null;
  // Nowhere but on the game's own page, as the header says (@match, @noframes): a browser that runs userscripts itself
  // may not go by that
  if (location.origin !== GAME_ORIGIN || window.top !== window) return;
  // Covers slow CSS, vendor and language downloads plus boot.js's bounded waits.
  const MAX_WAIT_MS = 180000;
  const mainURL = (node) => {
    const raw = node.tagName === 'SCRIPT' ? node.src
      : node.tagName === 'LINK' && node.rel === 'preload' && node.as === 'script' ? node.href : '';
    if (!raw) return null;
    try {
      const url = new URL(raw);
      return /^\/bundle\/app(?:[.-][^/]*)?\.js$/.test(url.pathname) || keptCopy(node, url) ? url : null;
    } catch { return null; }
  };
  // Poke'Catch Keep Alive (Greasy Fork 608271, for background tabs) holds back the main script boot.js inserts, then
  // inserts that same element with its src a blob: URL of the game's origin: the bundle with two of the game's loops
  // patched. boot.js inserts the scripts it preloads one after the other, the main script last, so such a script
  // inserted once all the others are in holds the main script's place. Keep Alive may have taken the href off the main
  // script's preload: the preloads counted are those with one.
  const keptCopy = (node, url) => {
    if (node.tagName !== 'SCRIPT' || url.protocol !== 'blob:' || url.origin !== GAME_ORIGIN) return false;
    const inserted = new Set([...document.scripts].map((s) => s.src.replace(/[?&]r=[0-9a-f]+$/, '')));
    const rest = [...document.querySelectorAll('link[rel="preload"][as="script"][href]')].filter((link) => !mainURL(link));
    return rest.length > 0 && rest.every((link) => inserted.has(link.href));
  };
  // Why a main script is refused, or null for the one checked: the game build boot.js set (window.BUILD, which a script
  // running outside the page can't read), then its address (a blob: one: Keep Alive's copy, which mainURL takes only in
  // the main script's place)
  const refusal = (url, script) => typeof window.BUILD !== 'string'
    // The game may rewrite boot.js alone, leaving this script's checked bundle in place: with the deployment
    // identifier unreadable in the page itself, a checked content hash carries the start.
    ? !window.wrappedJSObject && url.origin === GAME_ORIGIN && MAIN.test(url.pathname) && !url.hash && checkedBundle(bundleOf(url)) ? null : 'unread'
    : !checked(window.BUILD) ? 'build'
    : url.origin === GAME_ORIGIN && (url.protocol === 'blob:' ? script : MAIN.test(url.pathname) && !url.hash &&
      (!url.search || (script && url.search === '?r=' + window.BUILD))) ? null : 'url';
  // Off, the console says why, with this version and its manager, for reports: started after the game's main script
  // ('late'), the game build unread or another one, an unexpected main script, or none in MAX_WAIT_MS
  const warn = async (why, url) => {
    if (why === 'unread' && (await taken())) return;
    const [zh, en] = {
      late: ['启动太晚，游戏主脚本已在页面上', "it started too late, after the game's main script was on the page"],
      unread: ['读不到游戏构建（window.BUILD），可能没有运行在页面里', "it can't read the game build (window.BUILD), so it may not be running in the page"],
      build: [`游戏构建 ${window.BUILD}，这版适配的是 ${BUILD}`, `game build ${window.BUILD}, this version is for ${BUILD}`],
      url: [`游戏主脚本不在预期内：${url}`, `unexpected game main script: ${url}`],
      timeout: [`${MAX_WAIT_MS / 1000} 秒内没等到游戏主脚本`, `no game main script within ${MAX_WAIT_MS / 1000} s`],
    }[why];
    const [doZh, doEn] = why === 'late' || why === 'unread' ? ['见页面顶部的提示', 'See the notice at the top of the page']
      : why === 'timeout' ? ['请刷新游戏', 'Reload the game'] : ['请更新插件并刷新', 'Update the userscript and reload'];
    console.warn(`[PokeCatch Tools / PokeCatch 工具箱${who && ` ${who}`}] 已停用：${zh}。${doZh}。Disabled: ${en}. ${doEn}.`);
    stoppedNotice(why);
  };
  // A copy from Greasy Fork: its address there, the @downloadURL Greasy Fork writes in place of ours into the header of
  // the copies it serves, as the manager keeps that header (GM_info, given without a @grant); else null. Such a
  // copy updates from Greasy Fork only, as its rules ask: it never asks GitHub, and every link to update it goes there.
  let gfURL = null;
  try { gfURL = /^\/\/ @downloadURL +(https:\/\/(?:update\.)?greasyfork\.org\/\S+\.user\.js)\s*$/m.exec(GM_info.scriptMetaStr)?.[1] || null; } catch {}
  // The main-script contents this file is verified on (the header's @bundles): the hashes boot.js puts in the main
  // script's name. The deployment identifier alone lets a hotfix of the same name and build pass unseen; these say
  // which bytes are known to run.
  let ownBundles = [];
  try { ownBundles = (/^\/\/ @bundles +\S+((?: [0-9a-f]{10})*)\s*$/m.exec(GM_info.scriptMetaStr)?.[1] ?? '').trim().split(/\s+/).filter(Boolean); } catch {}
  // The manager running it ('Tampermonkey', 'Violentmonkey'...), whose settings a notice names, and this version with
  // it for the console (both from GM_info; '' without one)
  let manager = '', who = '';
  try {
    manager = String(GM_info.scriptHandler || '');
    who = [GM_info.script?.version, [manager, GM_info.version].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
  } catch {}
  // The userscript's own address (@downloadURL): opened, the manager shows its update page
  const INSTALL_URL = gfURL || 'https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/pokecatch-catch-compass.user.js';
  // How long a page this version is off on waits before asking there again: from GitHub about as long as it is cached,
  // from Greasy Fork a day, the most often its rules allow
  const RECHECK_MS = gfURL ? 24 * 3600e3 : 5 * 60000;
  const stored = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const keep = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
  const VER = /^\d{1,4}(\.\d{1,4}){0,3}$/;
  // Below 0 when version a comes before b
  const byVersion = (a, b) => {
    const x = a.split('.'), y = b.split('.');
    for (let i = 0; i < 4; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
    return 0;
  };
  // Most game updates change nothing this script reads, and the version that follows one changes only the build it names.
  // So the header's @builds line gives the lowest version whose code is this one's, then the game builds that code is
  // verified on, and a copy installed before runs on them too, once it has read that line.
  // The newest version as last read: its number (ver), its @builds line (low, builds), when it was asked (at) and
  // whether that ask got through (ok); null before the first
  const lastAsk = () => { const v = stored('cc-update'); return Number.isFinite(v?.at) ? v : null; };
  const sameCode = (v) => VER.test(v?.ver) && VER.test(v.low) && byVersion(v.low, VERSION) <= 0 && byVersion(VERSION, v.ver) <= 0;
  // Its number when it is newer than this one with other code, else null
  const newer = (v) => (VER.test(v?.ver) && byVersion(v.ver, VERSION) > 0 && !sameCode(v) ? v.ver : null);
  // The builds this version was found verified on after it came out are kept (cc-builds), for itself alone
  const checked = (build) => {
    if (build === BUILD) return true;
    const own = stored('cc-builds');
    return own?.v === VERSION && Array.isArray(own.builds) && own.builds.includes(build);
  };
  // Whether these main-script bytes are ones this code is known to run on: named in this file's header, learned from
  // a newer header of the same code, or kept here beside the builds they pair with (cc-builds)
  const checkedBundle = (hash) => {
    if (!hash) return false;
    if (ownBundles.includes(hash)) return true;
    const last = lastAsk();
    if (sameCode(last) && last.bundles?.includes(hash)) return true;
    const own = stored('cc-builds');
    return own?.v === VERSION && Array.isArray(own.bundles) && own.bundles.includes(hash);
  };
  // Whether the manager has no function to ask with. The page has none either: since its build 3590dc75ba the game lets
  // its page reach nothing but the game itself (its Content-Security-Policy).
  const barred = typeof GM_xmlhttpRequest !== 'function';
  // Violentmonkey lets a script ask anywhere; the other managers may put it to the player first, in a tab of their own.
  // That question is not to come up by itself, so there the script asks by itself only once it is allowed for good, kept
  // for that manager and address (cc-mayAsk), and no more after a refusal, until the next press (newest).
  const LEAVE = `${manager} ${INSTALL_URL}`;
  const mayAsk = () => !barred && (manager === 'Violentmonkey' || stored('cc-mayAsk') === LEAVE);
  // What the player is told of that question, beside the button that brings it up
  const askNote = (zh) => {
    const site = gfURL ? 'Greasy Fork' : 'GitHub', cat = manager === 'ScriptCat', sure = cat || manager === 'Tampermonkey';
    return zh ? `检查时油猴管理器${sure ? '会' : '可能会'}问一次能不能访问 ${site}，请选${cat ? '「永久」，再点「允许」' : '「总是允许」'}`
      : `When it checks, your userscript manager ${sure ? 'asks' : 'may ask'} once whether the script may reach ${site}: choose ${cat ? 'Permanent, then Allow' : 'Always allow'}`;
  };
  // What Tampermonkey and ScriptCat say of an ask the player refused or left open; a lost connection reads differently
  // in every manager and browser
  const REFUSED = /^Refused to connect|permission (denied|not allowed|confirm timeout)/;
  // Reads the newest version's header, the first part of the file at this copy's own address (Greasy Fork serves the
  // header by itself, as .meta.js): the manager asks, without cookies, and the answer is only read as text, never run;
  // null when none came. The script's own clock ends it too, as some phones' browsers may throw or never answer.
  // Tampermonkey and ScriptCat tell when an ask begins, let through but not yet on the network: within QUICK_MS no
  // question was answered first (quick). Twice LATE_MS after, more than a manager takes to wake up, one probably was, by
  // a player who may have let it through that once alone: the script asks no more by itself. Two timers, one after the
  // other, as in a page busy for seconds, or on a computer that slept, one would be up before the word of the beginning.
  const QUICK_MS = 500, LATE_MS = 2500;
  const ask = (timeout) => new Promise((done) => {
    const from = Date.now(), cut = setTimeout(() => end(null), timeout + 1000);
    let quick = null, late = false, wait = setTimeout(() => { wait = setTimeout(() => { late = true; }, LATE_MS); }, LATE_MS);
    const end = (text) => { clearTimeout(cut); clearTimeout(wait); done({ text, quick: quick ?? (text != null) }); };
    try {
      GM_xmlhttpRequest({
        method: 'GET', url: gfURL ? gfURL.replace(/\.user\.js$/, '.meta.js') : `${INSTALL_URL}?t=${Date.now()}`,
        headers: { Range: 'bytes=0-8191', 'Cache-Control': 'no-cache' }, anonymous: true, timeout,
        onloadstart: () => {
          if (quick !== null) return;   // ScriptCat 0.16.13 says it again at the end
          quick = Date.now() - from < QUICK_MS;
          if (late) keep('cc-mayAsk', false);
        },
        onload: (res) => end(res.responseText || ''), ontimeout: () => end(null),
        onerror: (res) => { if (REFUSED.test(res?.error)) keep('cc-mayAsk', false); end(null); },
      });
    } catch { end(null); }
  });
  // Asks for the newest version and gives what lastAsk does from then on; an ask that fails, or whose answer stops
  // before the header ends, keeps what the one before it read. A pressed one leaves the player a minute for the
  // manager's question, the most Tampermonkey gives; let through, but not quick, it is followed by one more at once,
  // which is if the player's word holds from now on.
  async function newest(pressed = false) {
    const { text, quick } = await ask(pressed ? 60000 : 20000);
    const head = text?.slice(0, Math.max(0, text.indexOf('// ==/UserScript=='))) ?? '';
    const line = (key) => (new RegExp(`^// @${key} +(.+?)\\s*$`, 'm').exec(head)?.[1] ?? '').split(/\s+/);
    const [ver] = line('version'), [low, ...builds] = line('builds'), [, ...bundles] = line('bundles');
    const ok = VER.test(ver), was = lastAsk();
    const last = { ...(ok ? { ver, low, builds, bundles } : { ver: was?.ver, low: was?.low, builds: was?.builds, bundles: was?.bundles }), at: Date.now(), ok };
    keep('cc-update', last);
    if (ok && sameCode(last)) keep('cc-builds', { v: VERSION, builds, bundles });
    if (pressed && (quick || (text != null && (await ask(60000)).quick))) keep('cc-mayAsk', LEAVE);
    return last;
  }
  // On a game build this version is not checked against, whether that has changed (answer): 'same' once its code turned
  // out to run there as it is, the number of a newer version once one is out for it. The last ask tells it while it is
  // recent; then, for as long as the script may ask by itself, it is asked at once and every RECHECK_MS while the page
  // stays open, until there is an answer. The first ask starts as soon as the build is seen, so 'same' may still come in
  // time to start (inspect). look asks at once, for the notice's button; told hears of what changes the notice.
  let answer = null, told = null, look = null;
  function askAbout(build) {
    if (look) return;
    let next = 0;
    const read = () => {
      const v = lastAsk();
      answer = !v?.builds?.includes(build) ? null : checked(build) ? 'same' : newer(v);
      return !!answer;
    };
    look = async (pressed) => {
      if (pressed || mayAsk()) await newest(pressed);
      clearTimeout(next);
      if (!read() && mayAsk()) next = setTimeout(look, RECHECK_MS);
      if (answer || pressed || !mayAsk()) told?.();
    };
    if (read() || !mayAsk()) return;
    const last = lastAsk(), wait = last ? Math.min(RECHECK_MS, Math.max(0, last.at + RECHECK_MS - Date.now())) : 0;
    if (wait) next = setTimeout(look, wait); else look();
  }
  // Turned off, the script touches nothing of the game; the page says so where it matters. Under a game build it is not
  // checked against (boot.js's window.BUILD), with a link to update the userscript, and a button to ask for a new
  // version where the script may not ask by itself, or once a day only (from Greasy Fork); once there is an answer
  // (askAbout), the notice gives it, shown again if it was closed. Started after the game, or unable to read its build,
  // with how to have it start, as that can repeat on every load. While a backup of game loops it switched (for hunting
  // with the tab hidden, or a held shiny waiting) is still stored, as it cannot put them back and the game goes on
  // looping as they were left.
  function stoppedNotice(why) {
    const other = why === 'build', setup = why === 'late' || why === 'unread';
    let zh = /^zh/i.test(navigator.language || ''), loops = false;
    try {
      loops = ['cc-loopsBackup', 'cc-parkLoops'].some((k) => localStorage.getItem(k) != null);
      if (loops) zh = /^"?zh/.test(localStorage.getItem('cc-lang') || localStorage.getItem('pokecatch.lang') || navigator.language || '');
    } catch {}
    if (!other && !setup && !loops) return;
    // Firefox's engine, told by what only it has: a player can set another user agent, as in 雨见, a browser built on it.
    // Safari's, which every browser on an iPhone or iPad has, told by the maker it names.
    const gecko = 'mozInnerScreenX' in window, webkit = /^Apple/.test(navigator.vendor), agent = navigator.userAgent || '';
    let box = null, tried = false;
    const show = () => {
      const ready = other && answer;
      if (!document.body) return;
      document.querySelector('.cc-stopped')?.remove();   // its own, or another copy's
      box = document.createElement('div');
      box.className = 'cc-stopped';
      const x = document.createElement('button');
      box.setAttribute('role', 'alert');
      // The game's own type, as the script's faces are not in the page: system type at 14px where even its stylesheet is
      // missing. A frame of shadows as the toast's: a line, an outline around it and a hard shadow, in dots of 2px
      const edge = ready ? '#3f9a62' : '#a87a2a', ink = '#1b1b22';
      box.style.cssText = `position:fixed;top:12px;left:0;right:0;margin:0 auto;z-index:2147483647;box-sizing:border-box;width:fit-content;max-width:min(92vw,560px);padding:10px 44px 10px 14px;background:${ready ? '#173b26' : '#3b2c12'};color:${ready ? '#d2f7dc' : '#ffe7b0'};font:400 var(${zh ? '--fs-caption' : '--fs-sm'},14px)/${zh ? 22 : 24}px var(--font,system-ui,sans-serif);text-align:left;text-wrap:pretty;box-shadow:0 -2px ${edge},0 2px ${edge},-2px 0 ${edge},2px 0 ${edge},-2px -2px ${ink},2px -2px ${ink},-2px 2px ${ink},2px 2px ${ink},0 -4px ${ink},0 4px ${ink},-4px 0 ${ink},4px 0 ${ink},4px 8px rgba(0,0,0,.5)`;
      const line = (...parts) => {
        const p = document.createElement('div');
        p.append(...parts);
        box.append(p);
      };
      const linkCss = `color:${ready ? '#8be8a8' : '#ffcb05'};text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:3px`;
      const link = (text) => {
        const a = document.createElement('a');
        a.href = INSTALL_URL; a.target = '_blank'; a.rel = 'noopener noreferrer';
        a.textContent = text;
        a.style.cssText = linkCss;
        return a;
      };
      if (ready === 'same') {
        line(zh ? 'PokeCatch 工具箱已核对过这次游戏更新，不用更新插件，刷新游戏就能用。' : 'PokeCatch Tools works with this game update as it is: reload the game to start it.');
      } else if (ready) {
        line(zh ? `PokeCatch 工具箱新版 v${ready} 已适配这次游戏更新：` : `PokeCatch Tools ${ready} is out for this game update: `,
          link(zh ? '更新插件' : 'Update the userscript'), zh ? '，装好后刷新游戏。' : ', then reload the game.');
      } else if (other) {
        const head = zh ? 'PokeCatch 工具箱这次没有启动：游戏更新了，这版插件还没适配。新版一般在游戏更新后半小时内发布' : 'PokeCatch Tools did not start: the game has updated and this version is not checked against it yet. A new version usually follows within half an hour';
        if (gfURL || !mayAsk()) line(head + (zh ? '，过一会儿' : ': in a while, '), link(zh ? '更新插件' : 'update the userscript'), zh ? '，装好后刷新游戏。' : ', then reload the game.');
        else line(head + (zh ? '，这里每 5 分钟查一次，出来了会提示；也可以现在' : '; this notice checks every 5 minutes and says so once it is out. You can also '), link(zh ? '更新插件' : 'update the userscript'), zh ? '试试，装好后刷新游戏。' : ' now, then reload the game.');
        if (!barred && (gfURL || !mayAsk())) {
          const check = document.createElement('button');
          check.type = 'button'; check.textContent = zh ? '检查更新' : 'Check now';
          check.style.cssText = `padding:0;border:0;background:none;font:inherit;cursor:pointer;${linkCss}`;
          check.addEventListener('click', () => { tried = check.disabled = true; check.textContent = zh ? '检查中…' : 'Checking…'; look(true); });
          line(!tried ? '' : lastAsk()?.ok ? (zh ? '上次查时新版还没出。' : 'It was not out at the last check. ') : (zh ? '没查成。' : 'Could not check. '), check, mayAsk() ? '' : zh ? `，${askNote(zh)}。` : `. ${askNote(zh)}.`);
        }
      } else if (why === 'late' && (manager === 'Via' || manager === 'XMonkey')) {
        // Phone browsers with scripts built in (XMonkey is X浏览器's), with no setting for when they start
        line(zh ? 'PokeCatch 工具箱这次没有启动：它比游戏晚启动了。请再刷新一两次游戏；还这样的话，把浏览器更新到最新版，或改用 Edge 加 Tampermonkey。'
          : 'PokeCatch Tools did not start: it started after the game. Reload the game once or twice; if this shows again, update your browser, or use Edge with Tampermonkey.');
      } else if (why === 'late' && gecko && manager === 'Tampermonkey') {
        // Tampermonkey on Firefox sets up UserScripts API Dynamic's scripts from the page's answer from the network: on
        // the page the game's service worker answers from the copy it kept (every visit but the first) it runs them only
        // once the page has loaded. Its default UserScripts API runs them once the page is parsed, before boot.js
        // inserts the main script.
        line(zh ? 'PokeCatch 工具箱这次没有启动：它比游戏晚启动了。请在 Tampermonkey 的「设置」里把「配置模式」改为「高级」，再在「安全」里把「Content Script API」设为默认的「UserScripts API」（设成「UserScripts API Dynamic」的话，它要等游戏加载完才启动），点「保存」，再刷新游戏。'
          : "PokeCatch Tools did not start: it started after the game. In Tampermonkey's Settings set Config mode to Advanced, then under Security set Content Script API to UserScripts API, the default (UserScripts API Dynamic starts it only after the game has loaded), and click Save, then reload the game.");
      } else if (why === 'late') {
        // Loaded by these keys the page has no service worker, which the game waits for before it runs: the script was in
        // time in 10 of 10 loads (Tampermonkey on Chromium 159). Where the finger is the pointer, there are no such keys
        const [doZh, doEn] = matchMedia('(pointer:coarse)').matches ? ['请关掉这个标签页，再重新打开游戏。', 'Close this tab and open the game again.']
          : /Macintosh/.test(agent) ? ['请按 Cmd+Shift+R 刷新游戏。', 'Press Cmd+Shift+R to reload the game.'] : ['请按 Ctrl+F5 刷新游戏。', 'Press Ctrl+F5 to reload the game.'];
        line(zh ? `PokeCatch 工具箱这次没有启动：它比游戏晚启动了。${doZh}` : `PokeCatch Tools did not start: it started after the game. ${doEn}`,
          manager !== 'Violentmonkey' ? '' : zh ? '经常这样的话，在 Violentmonkey 的「设置」→「高级」里打开「同步 page 模式」。'
            : " If it happens often, turn on Synchronous page mode in Violentmonkey's Settings, under Advanced.");
      } else if (why === 'unread' && webkit) {
        // Safari's managers insert a script into the page as an element, which its Content-Security-Policy refuses there
        // from an extension too. A browser that runs userscripts itself can start it in the page. An iPad may call itself
        // a Macintosh, which has no touch screen
        const [doZh, doEn] = /Macintosh/.test(agent) && !(navigator.maxTouchPoints > 1) ? ['请改用 Chrome、Edge 或 Firefox 加 Tampermonkey。', 'Use Chrome, Edge or Firefox with Tampermonkey instead.']
          : ['可以试试 Gear 浏览器（App Store 里免费，自带脚本功能），或用安卓手机上的 Edge 加 Tampermonkey，或用电脑。', 'Try Gear, a free browser in the App Store that runs userscripts itself, or use Edge with Tampermonkey on an Android phone, or a computer.'];
        line(zh ? `PokeCatch 工具箱这次没有启动：游戏网站新的安全设置，不让 Safari 上的油猴管理器在游戏页面里运行脚本。${doZh}`
          : `PokeCatch Tools did not start: the game's site has a new security policy that keeps Safari's userscript managers from running scripts in the game's page. ${doEn}`);
      } else if (why === 'unread' && gecko && manager === 'Tampermonkey') {
        // Loaded past the worker (loadedFresh) and beside the page all the same, or not to be loaded so
        line(zh ? 'PokeCatch 工具箱这次没有启动：Tampermonkey 没能把它放进游戏页面。请刷新一次游戏；还这样的话，把 Tampermonkey「设置」里「安全」一栏的选项改回默认，再刷新游戏，或改用 Edge。'
          : "PokeCatch Tools did not start: Tampermonkey could not put it into the game's page. Reload the game; if this shows again, set the options under Security in Tampermonkey's Settings back to their defaults and reload, or use Edge.");
      } else if (why === 'unread' && gecko && manager === 'Violentmonkey') {
        // It adds no such pass, whatever its settings. Its copy may stay: it does nothing, and says nothing once one runs
        // under Tampermonkey (taken)
        line(zh ? 'PokeCatch 工具箱这次没有启动：游戏网站新的安全设置，不让 Firefox 上的 Violentmonkey 在游戏页面里运行脚本。请改用 Tampermonkey，在里面装好并启用插件，再刷新游戏；你的设置都还在。'
          : "PokeCatch Tools did not start: the game's site has a new security policy that keeps Violentmonkey on Firefox from running scripts in the game's page. Use Tampermonkey instead, with this userscript installed and turned on in it, then reload the game; your settings stay.");
      } else if (why === 'unread') {
        const fix = manager === 'Tampermonkey'
          ? (zh ? '在 Tampermonkey 的「设置」→「安全」里把「Sandbox Mode」设为「默认」，点「保存」（看不到时先把「配置模式」改为「高级」）' : "in Tampermonkey's Settings, under Security, set Sandbox Mode to Default and click Save (set Config mode to Advanced if it isn't there)")
          : manager === 'Violentmonkey' ? (zh ? '在 Violentmonkey 的「设置」里把注入模式设为 page' : "in Violentmonkey's Settings set the injection mode to page")
            : (zh ? '在油猴管理器的设置里让它在页面里运行' : 'set your userscript manager to run it in the page');
        line(zh ? `PokeCatch 工具箱这次没有启动：读不到游戏的版本。油猴管理器把它放在沙盒里运行的话，请${fix}，再刷新游戏；不然可能是游戏改了，请等新版插件。`
          : `PokeCatch Tools did not start: it can't read the game's version. If your userscript manager runs it in a sandbox, ${fix}, then reload the game; if not, the game may have changed: wait for a new version.`);
      }
      if (loops) {
        line(zh
          ? `${other || setup ? '' : 'PokeCatch 工具箱这次没有启动（游戏可能更新了）。'}它为追捕或「等条件再抓」切换过的游戏循环可能还开着：请在游戏里改回你的循环，或更新插件后刷新。`
          : `${other || setup ? '' : 'PokeCatch Tools did not start this time (the game may have updated). '}Game loops it switched for hunting or Wait for its time may still be on: set your loops back in the game, or update the userscript and reload.`);
      }
      x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', zh ? '关闭' : 'Close');
      x.style.cssText = 'position:absolute;top:4px;right:4px;width:32px;height:32px;padding:0;border:0;background:none;color:inherit;font:400 28px/1 var(--font,system-ui,sans-serif);cursor:pointer';
      x.addEventListener('click', () => box.remove());
      box.append(x);
      document.body.append(box);
    };
    if (other) { told = () => { if (answer || box?.isConnected) show(); }; askAbout(window.BUILD); }
    if (document.body) show(); else document.addEventListener('DOMContentLoaded', show, { once: true });
  }
  // The page's own window, which a script beside the page on Firefox has in wrappedJSObject.
  const page = window.wrappedJSObject || window;
  // The game freezes the page's Math first thing as it runs. Loading the page again takes nothing from the player before
  // that and on the title screen after it, unless the game has word of a save wiped or given back (.cl-wiped), which it
  // tells once.
  const ran = () => Object.isFrozen(page.Math);
  const untouched = () => (!ran() || document.body.classList.contains('titled')) && !document.querySelector('.cl-wiped');
  // Tampermonkey on Firefox gets a script past the page's Content-Security-Policy (the game's since its build
  // 3590dc75ba) by a pass it adds to the page's answer from the network. The game's service worker answers every visit
  // but the first from the copy it keeps, without one: there the script runs beside the page, whose window it finds as
  // wrappedJSObject. It then loads the page once more past the worker, as Ctrl+F5 does: not from a page that began to load
  // within FRESH_MS of the last time, unless the script got into one in between (cc-fresh, which goes then), and not
  // offline, where only the kept copy opens the game. The mark is from the clock timeOrigin goes by, which a computer's
  // clock set back leaves ahead of Date.now(). The reload begins within a fraction of a second of that mark even on a
  // slow line. If interrupted, it must not keep a player returning a few seconds later from starting the script.
  const FRESH_MS = 5000;
  if (!window.wrappedJSObject) try { sessionStorage.removeItem('cc-fresh'); } catch {}
  const loadedFresh = () => {
    try {
      if (!window.wrappedJSObject || manager !== 'Tampermonkey' || !navigator.serviceWorker?.controller || navigator.onLine === false || !untouched() || performance.timeOrigin - sessionStorage.getItem('cc-fresh') < FRESH_MS) return false;
      sessionStorage.setItem('cc-fresh', performance.timeOrigin + performance.now());
    } catch { return false; }
    location.reload(true);
    return true;
  };
  // Beside the page on Firefox, whether another copy of the script sees to it, so that this one has nothing to say: the
  // notice there leads Violentmonkey's players to Tampermonkey, and their first copy often stays. A copy in the page is
  // there (__pcTools) by the time the game has run, not before that for sure. Tampermonkey's may be about to load the
  // page again (cc-fresh, marked on this very page), or say itself why it is off (.cc-stopped): the others leave it
  // OTHER_MS for that.
  const OTHER_MS = 3000;
  const taken = async () => {
    if (page === window) return false;
    if (!ran()) await new Promise((go) => {
      const loaded = () => { if (ran()) { document.removeEventListener('load', loaded, true); go(); } };
      document.addEventListener('load', loaded, true);   // of any script, the game's among them
    });
    if (manager !== 'Tampermonkey') {
      await new Promise((go) => setTimeout(go, OTHER_MS));
      if (document.querySelector('.cc-stopped')) return true;
      try { if (sessionStorage.getItem('cc-fresh') >= performance.timeOrigin) return true; } catch {}
    }
    return !!page.__pcTools;
  };
  // Tampermonkey asks its background for the script once the page has begun, and has it running 100 to 300 ms later, the
  // longer the script the later. On a page loaded again the browser has the game's scripts at hand, all but boot.js,
  // which it asks the server about each time: the later that answer, the more often the script is in before the game runs
  // (Chromium 159, one load each: of 54 in 18 with the answer at once, of 26 in 24 with it 40 ms later). So the page is
  // loaded again, past the worker too, which Firefox needs to be in time: LATE_LOADS times in a row in a tab at most
  // (cc-late, which goes once the game's modules are caught).
  const LATE_LOADS = 3;
  let caught = false;
  const inTime = () => { caught = true; try { sessionStorage.removeItem('cc-late'); } catch {} };
  const loadedAgain = () => {
    try {
      const n = +sessionStorage.getItem('cc-late') || 0;
      if (n >= LATE_LOADS || !untouched()) return false;
      sessionStorage.setItem('cc-late', n + 1);
    } catch { return false; }
    location.reload(true);
    return true;
  };
  // Too late (why null), or beside the page ('unread') with the game's main script in. A turn later, as the game puts
  // .cl-wiped up a turn after it ran; and too late only once the tab is in front, as behind another the next load is too
  const tooLate = async (why) => {
    await new Promise((go) => setTimeout(go, 0));
    if (why === null && document.hidden) await new Promise((go) => document.addEventListener('visibilitychange', go, { once: true }));
    if (!caught && !(why === null ? loadedAgain() : loadedFresh())) warn(why ?? 'late');
  };

  let settled = false;
  let observer = null;
  let deadline = 0;
  // The main script's content hash once the one that runs is known (a kept copy's blob carries none)
  let mainBundle = null;
  // Settles once: null starts the script, 'quiet' stops it without a word, any other reason warns (warn)
  const finish = (why, url) => {
    if (settled) return;
    settled = true;
    if (observer) observer.disconnect();
    clearTimeout(deadline);
    if (why !== null) { if (why !== 'quiet') warn(why, url); return; }
    const bundleVerified = checkedBundle(mainBundle);
    // A hotfix under the same deployment identifier shows here first: a note for whoever keeps the list, not for the player
    if (mainBundle && !bundleVerified && stored('cc-debug') === '1') {
      console.warn(`[PokeCatch Tools / PokeCatch 工具箱${who && ` ${who}`}] 主脚本 ${mainBundle} 还不在核对名单里;功能正常的话请把它记进 @bundles。main script ${mainBundle} is not on the verified list yet.`);
    }
    start({ BUILD, VERSION, gfURL, INSTALL_URL, barred, mayAsk, askNote, newest, lastAsk, newer, inTime, mainBundle, bundleVerified });
  };
  // The main script is in already: in time all the same if the game has yet to run, which its load tells. Nothing to do
  // for a second copy of this script, once another has the page.
  const early = [...document.scripts].find(mainURL);
  if (!early && loadedFresh()) return;
  if (early) {
    if (page.__pcTools) return;
    mainBundle = bundleOf(mainURL(early));
    const why = refusal(mainURL(early), true);
    if (why === 'build' || why === 'url') warn(why === 'url' ? 'late' : why);
    else if (why === null && !ran()) { early.addEventListener('load', () => tooLate(null), { once: true }); finish(null); }
    else tooLate(why);
    return;
  }
  // Pages without the game's boot script (such as /privacy) are not the game: stop quietly.
  const checkGamePage = () => {
    if (window.BUILD === undefined && !document.querySelector('script[src*="/boot.js"]')) finish('quiet');
  };
  // Returns true once a verdict has been reached.
  const inspect = (nodes) => {
    let found = false;
    for (const node of nodes) {
      if (!node.isConnected) continue;
      const url = mainURL(node);
      if (!url) continue;
      const script = node.tagName === 'SCRIPT';
      // A second main script in the same batch is not one checked either
      const why = refusal(url, script) || (script && found ? 'url' : null);
      // Its preload already shows a build it is not checked against; what is known as the script itself comes in counts
      if (why === 'build' && !script) { askAbout(window.BUILD); continue; }
      if (why) { finish(why, url); return true; }
      if (script) { found = true; mainBundle = bundleOf(url); }
    }
    if (found) finish(null);
    return found;
  };
  // A userscript-manager start after boot.js but before the main script is still early enough.
  if (inspect(document.querySelectorAll('link[rel="preload"][as="script"]'))) return;
  observer = new MutationObserver((records) => {
    const nodes = new Set();
    for (const record of records) {
      if (record.type === 'attributes') nodes.add(record.target);
      else for (const node of record.addedNodes) {
        if (node.nodeType !== 1) continue;
        nodes.add(node);
        node.querySelectorAll('script[src], link[rel="preload"][as="script"]').forEach((child) => nodes.add(child));
      }
    }
    inspect(nodes);
  });
  deadline = setTimeout(() => finish('timeout'), MAX_WAIT_MS);
  observer.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'href', 'rel', 'as'] });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', checkGamePage, { once: true });
  else checkGamePage();
})(function (gate) {
