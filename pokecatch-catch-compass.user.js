// ==UserScript==
// @name         PokeCatch Tools
// @name:zh-CN   PokeCatch 工具箱
// @namespace    seal.pokecatch.catchcompass
// @version      6.11.1
// @description  Poke'Catch toolbox: what each chapter lets you catch now and has given you so far, a full Pokédex and every Mega Stone with every source, a hunting queue that travels and replays on its own, the next wild shiny and steering it to a target, the next daycare eggs, the Game Corner slot results, what the pachinko's middle hole gives next, the Coin Pusher's next prizes and drops that push them in, the teams to send to the Underground with a mining record and the next gems of each geode, your odds in legend, Elite, gym and Mega Raid fights with the best team from your PC and the moves worth banning, and today's raid with its allies, Arceus, the Pokéblock boss, the Candy Factory and the Battle Tower worked out.
// @description:zh-CN  Poke'Catch 工具箱：本章能抓什么、挂图拿到了什么、完整图鉴和全部超级石的获取途径、自动跑图的捕捉队列、下一只野生异色和卡异色、培育屋接下来的蛋、游戏城老虎机结果、弹珠台中间洞的奖品预测、推币机接下来的奖品和推奖品的投币位置、地下通道每个栏位该派的队伍、挖矿记录和晶洞接下来开出的宝石、传说/精英/道馆/超级团体战的胜率、PC 里的最佳队伍和值得禁用的招式，以及今日团体战（连同同伴）、阿尔宙斯、宝可方块首领、糖果工厂和对战塔的模拟。
// @license      MIT
// @author       SeaL773
// @copyright    2026, SeaL773 (https://github.com/SeaL773)
// @match        https://pokecatch-online.app/*
// @match        https://pokecatch-online.pages.dev/*
// @icon         https://pokecatch-online.app/assets/items/poke-ball.png
// @grant        none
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
// 原作者 SeaL773，原版见上方链接。本脚本按下面的 MIT 许可证开源，可以使用、复制、修改、转发和出售；任何副本和改版都
// 必须保留版权声明和许可证全文，也请注明原作者并附上原版链接。觉得好用的话，请到 GitHub 给原作者点个 Star。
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

(function runOnVerifiedBuild(start) {
  'use strict';
  // Start only when the game's main script is inserted under the verified BUILD, before it executes.
  // BUILD and URL are deployment identifiers, not a digest of the response bytes.
  const BUILD = '19ed988358';
  // boot.js may use different same-origin bundle names under the same deployment identifier.
  const MAIN = /^\/bundle\/app\.[0-9a-f]{10}\.js$/;
  const GAME_ORIGIN = 'https://pokecatch-online.app';
  // Covers slow CSS, vendor and language downloads plus boot.js's bounded waits.
  const MAX_WAIT_MS = 180000;
  if (location.origin !== GAME_ORIGIN) return; // pages.dev only redirects to the game origin.
  const mainURL = (node) => {
    const raw = node.tagName === 'SCRIPT' ? node.src
      : node.tagName === 'LINK' && node.rel === 'preload' && node.as === 'script' ? node.href : '';
    if (!raw) return null;
    try {
      const url = new URL(raw);
      return /^\/bundle\/app(?:[.-][^/]*)?\.js$/.test(url.pathname) ? url : null;
    } catch { return null; }
  };
  const verified = (url, script) => window.BUILD === BUILD && url.origin === GAME_ORIGIN && MAIN.test(url.pathname) &&
    !url.hash && (!url.search || (script && url.search === '?r=' + BUILD));
  const warn = () => {
    console.warn('[PokeCatch Tools / PokeCatch 工具箱] 已停用：游戏构建未验证、加载超时或脚本启动过晚。请更新插件并刷新。Disabled: unverified game build, load timeout or late injection. Update the userscript and reload.');
    stoppedNotice();
  };
  // The userscript's own address (@downloadURL): opened, the manager shows its update page
  const INSTALL_URL = 'https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/pokecatch-catch-compass.user.js';
  // How long a page this version is off on waits before asking that address again (it is cached about as long)
  const RECHECK_MS = 5 * 60000;
  // Whether a version checked against the game build running is out: the script at its own address, fetched as text
  // without cookies or referrer and only read (its BUILD line naming that build, then its @version), never run. Asked at
  // once, then every RECHECK_MS while the page stays open, until one is out; a failed ask counts as one finding none.
  // The last ask is kept (cc-updateCheck: the build, when, the version found), so a reload within RECHECK_MS of it waits
  // out the rest, and one after a version was found tells it at once.
  function updateCheck(build, found) {
    const KEY = 'cc-updateCheck';
    let last = null;
    try { last = JSON.parse(localStorage.getItem(KEY)); } catch {}
    if (last?.build !== build || !Number.isFinite(last.at)) last = null;
    if (typeof last?.ver === 'string') { found(last.ver); return; }
    const ask = async () => {
      let ver = null;
      const ctl = new AbortController(), cut = setTimeout(() => ctl.abort(), 20000);
      try {
        const res = await fetch(`${INSTALL_URL}?t=${Date.now()}`, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: ctl.signal });
        const src = res.ok ? await res.text() : '';
        if (/^ {2}const BUILD = '([0-9a-f]+)';$/m.exec(src)?.[1] === build) ver = /^\/\/ @version +(\d+(?:\.\d+){0,3})$/m.exec(src)?.[1] || null;
      } catch {} finally { clearTimeout(cut); }
      try { localStorage.setItem(KEY, JSON.stringify(ver ? { build, at: Date.now(), ver } : { build, at: Date.now() })); } catch {}
      if (ver) found(ver); else setTimeout(ask, RECHECK_MS);
    };
    setTimeout(ask, last ? Math.min(RECHECK_MS, Math.max(0, last.at + RECHECK_MS - Date.now())) : 0);
  }
  // Turned off, the script touches nothing of the game; the page says so where it matters. Under a game build other
  // than BUILD (boot.js's window.BUILD), with a link to update the userscript; once a version checked against that build
  // is out (updateCheck), the notice says so, shown again if it was closed. While a backup of game loops it switched
  // (for hunting with the tab hidden, or a held shiny waiting) is still stored, as it cannot put them back and the
  // game goes on looping as they were left.
  function stoppedNotice() {
    const other = typeof window.BUILD === 'string' && window.BUILD !== BUILD;
    let zh = /^zh/i.test(navigator.language || ''), loops = false;
    try {
      loops = ['cc-loopsBackup', 'cc-parkLoops'].some((k) => localStorage.getItem(k) != null);
      if (loops) zh = /^"?zh/.test(localStorage.getItem('cc-lang') || localStorage.getItem('pokecatch.lang') || navigator.language || '');
    } catch {}
    if (!other && !loops) return;
    let box = null, ready = null;
    const show = () => {
      if (!document.body) return;
      if (box) box.remove();
      box = document.createElement('div');
      const x = document.createElement('button');
      box.setAttribute('role', 'alert');
      box.style.cssText = `position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;box-sizing:border-box;width:max-content;max-width:min(92vw,560px);padding:10px 40px 10px 14px;border-radius:10px;background:${ready ? '#173b26' : '#3b2c12'};color:${ready ? '#d2f7dc' : '#ffe7b0'};font:14px/1.5 system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.45)`;
      const line = (...parts) => {
        const p = document.createElement('div');
        p.append(...parts);
        box.append(p);
      };
      const link = (text) => {
        const a = document.createElement('a');
        a.href = INSTALL_URL; a.target = '_blank'; a.rel = 'noopener noreferrer';
        a.textContent = text;
        a.style.cssText = `color:${ready ? '#8be8a8' : '#ffd27a'};font-weight:600;text-decoration:underline`;
        return a;
      };
      if (ready) {
        line(zh ? `PokeCatch 工具箱新版 v${ready} 已适配这次游戏更新：` : `PokeCatch Tools ${ready} is out for this game update: `,
          link(zh ? '更新插件' : 'Update the userscript'), zh ? '，装好后刷新游戏。' : ', then reload the game.');
      } else if (other) {
        line(zh ? 'PokeCatch 工具箱这次没有启动：游戏更新了，这版插件还没适配。新版一般在游戏更新后半小时内发布，这里每 5 分钟查一次，出来了会提示；也可以现在' : 'PokeCatch Tools did not start: the game has updated and this version is not checked against it yet. A new version usually follows within half an hour; this notice checks every 5 minutes and says so once it is out. You can also ',
          link(zh ? '更新插件' : 'update the userscript'), zh ? '试试，装好后刷新游戏。' : ' now, then reload the game.');
      }
      if (loops) {
        line(zh
          ? `${other ? '' : 'PokeCatch 工具箱这次没有启动（游戏可能更新了）。'}它为追捕或「等条件再抓」切换过的游戏循环可能还开着：请在游戏里改回你的循环，或更新插件后刷新。`
          : `${other ? '' : 'PokeCatch Tools did not start this time (the game may have updated). '}Game loops it switched for hunting or Wait for its time may still be on: set your loops back in the game, or update the userscript and reload.`);
      }
      x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', zh ? '关闭' : 'Close');
      x.style.cssText = 'position:absolute;top:4px;right:6px;padding:4px 6px;border:0;background:none;color:inherit;font:20px/1 system-ui,sans-serif;cursor:pointer';
      x.addEventListener('click', () => box.remove());
      box.append(x);
      document.body.append(box);
    };
    if (document.body) show(); else document.addEventListener('DOMContentLoaded', show, { once: true });
    if (other) updateCheck(window.BUILD, (ver) => { ready = ver; show(); });
  }
  if ([...document.scripts].some(mainURL)) { warn(); return; }

  let settled = false;
  let observer = null;
  let deadline = 0;
  const finish = (allowed, quiet) => {
    if (settled) return;
    settled = true;
    if (observer) observer.disconnect();
    clearTimeout(deadline);
    if (allowed) start(); else if (!quiet) warn();
  };
  // Pages without the game's boot script (such as /privacy) are not the game: stop quietly.
  const checkGamePage = () => {
    if (window.BUILD === undefined && !document.querySelector('script[src*="/boot.js"]')) finish(false, true);
  };
  // Returns true once a verdict has been reached.
  const inspect = (nodes) => {
    let found = false;
    for (const node of nodes) {
      if (!node.isConnected) continue;
      const url = mainURL(node);
      if (!url) continue;
      const script = node.tagName === 'SCRIPT';
      if (!verified(url, script) || (script && found)) { finish(false); return true; }
      if (script) found = true;
    }
    if (found) finish(true);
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
  deadline = setTimeout(() => finish(false), MAX_WAIT_MS);
  observer.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'href', 'rel', 'as'] });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', checkGamePage, { once: true });
  else checkGamePage();
})(function () {
  'use strict';
  if (window.__catchCompass) return;
  window.__catchCompass = true;
  // Egg Stargazing, now the Eggs tab, stands down when it sees either flag
  const VERSION = '6.11.1';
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
            if (localStorage.getItem('cc-debug') === '1') window.__ccNS = NS;
          }
        } catch {}
      }
      return result;
    },
  });

  // ---------- Text ----------
  const ordinal = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
  const TEXT = {
    zh: {
      title: 'PokeCatch 工具箱', tabChapter: '本章', tabHunt: '追捕', tabDex: '图鉴', tabShiny: '异色', tabSlots: '游戏城', tabMine: '地下', tabBattle: '对战',
      aHelp: '说明', aClose: '关闭', aResize: '调整大小', aRemove: '移除',
      indoor: '室内', other: '其他时段或天气', uncaught: '未收录', unknown: '无法推算',
      last: (s, n) => `最后目标在第 ${s} 步，还剩 ${n} 步`, lastHere: '本步即最后目标',
      noneAhead: '后续没有目标', noneChapter: '当前时段与天气下本章没有目标',
      autoLabel: '自动', modes: { off: '关', replay: '重玩本章', chapter: '抓到目标后', items: '拿到道具后', queue: '追捕队列' }, modeShiny: '异色定位',
      modeTips: { chapter: '走过本章最后一个目标后重玩', items: '拿完本轮道具后重玩；本章还有特殊道具（如断牙、金刚宝珠）时，只等能出它的道具点', steps: (n) => `走到第 ${num(n)} 步后重玩`, queue: '按队列顺序跨章节追捕' },
      modeStepA: '第', modeStepB: '步', stepNum: '第几步后重玩', setTitle: '设置', setLang: '语言', extra: '重玩前追加', extraUnit: '步',
      pause: '暂停', resume: '继续', autoOff: '自动已关', autoPaused: '已暂停', lastRun: (m) => `上次：${m}`, offHere: '这里能抓',
      offNext: (n, what) => `队列 ${num(n)}${what ? ` · ${what}` : ''}`, nextHit: (n, s, d) => `第 ${num(s)} 步 ${n} · 还剩 ${num(d)} 步`, shinyWatch: '等待下一只异色',
      setVer: '版本', setAuthor: '原作者', setStar: '去 GitHub 点个 Star', updLatest: '已是最新', updNotes: '更新内容', updNow: '检查更新', updAsking: '检查中…',
      secBerries: '果子', keepBerries: '保持生效', renewLeft: (m) => `生效中，剩 ${m} 分钟`, renewOff: '没在生效', renewHave: (n) => `背包 ${n} 个`,
      renewSoon: (b) => `即将再吃一颗${b}续上`, keepStart: (b) => `即将吃${b}`, renewNone: (b) => `背包里没有${b}了`, renewNoBag: (b) => `该吃${b}了，需在冒险页面`, renewFailed: (b) => `吃${b}失败，这次不再尝试`,
      riskTitle: '游戏规则风险', riskText: '游戏 v0.6.0 起，替你玩或提前读取抽取结果都算作弊，本工具两样都有。确认作弊会清空存档；再犯，或清空的存档又回来，永久封号。首次确认后，已开启的自动操作才会运行。', riskOk: '我知道了', setRisk: '游戏规则', riskShow: '风险说明',
      updChip: (v) => `新版本 ${v}`, updGo: '更新', updTip: (v, cur) => `点击安装 ${v}（当前 ${cur}）`,
      updToast: (v) => `PokeCatch 工具箱有新版本 ${v}，点面板顶部的「新版本 ${v}」更新`, updUpToDate: (v) => `已是最新版本 ${v}`, updFail: '检查更新失败，请稍后再试',
      willReplay: (s) => `本轮会在第 ${s} 步之后重玩`, itemNext: (s, d) => `下个道具点在第 ${num(s)} 步 · 还剩 ${num(d)} 步`, replayIn: (d) => `还剩 ${num(d)} 步重玩`,
      special: '活动、联盟、塔和传说区域里不计算',
      loading: '等待游戏加载…', noHook: '未能连接游戏，请刷新页面', paused: '连续几轮路线里都没有目标，已暂停自动重玩',
      tabLost: '游戏已在另一个标签页打开，工具箱在那边运行；这里的改动不会保存',
      gamePaused: '游戏已暂停，自动操作等待恢复',
      backTo: (place) => `回到原来的${place}`,
      caught: '已收录', monSet: '点击设为目标', monUnset: '点击取消目标', replayAt: '重玩点',
      got: (n) => `抓到了${n}！已关闭自动重玩，游戏会接着往下打`,
      gotPick: (n) => `抓到了${n}！`,
      itemLast: (s, n) => `最后道具点在第 ${s} 步，还剩 ${n} 步`, itemHere: '本步即最后道具点',
      itemNone: '本轮没有道具点', itemDone: '本轮道具点已取完', itemNoRoute: '本章路线没有道具点，不会自动重玩',
      itemPaused: (n) => `连续 ${n} 轮都没有道具点，已暂停自动重玩`,
      itemWantNone: (x) => `本轮没有能出${x}的道具点`, itemWantPaused: (n, x) => `连续 ${n} 轮都没有能出${x}的道具点，已暂停自动重玩`, findHave: (x, n, need) => `${x}（已有 ${n}/${need}）`, lootMay: (x) => `可能出${x}`, lootEgg: (x) => `${x}的蛋`,
      types: { wild: '野生', static: '定点', trainer: '训练家', item: '道具', heal: '回复', gym: '道馆', berry: '树果', gift: '礼物', riddle: '碑文' },
      qSearch: '搜索宝可梦加入队列', secQueue: '队列', qEmpty: '队列为空', qCaught: '队列里的都拿到了', qToDex: '去图鉴添加',
      qSort: '排序', qSortTip: '按地点重排整个队列：你所在的地区和章节在前',
      qNow: (c) => `可捕获 · ${c}`, qActive: (c) => `捕捉中 · ${c}`,
      qNeed: (w, c) => `需 ${w} · ${c}`, qNeedAt: (w, c, at) => `需 ${w} · ${c} · 约 ${at} 起`, qNotSoon: '24 小时内条件不满足',
      qNowhere: '已解锁地图中无法捕获', qRegionLocked: (r) => `尚未到达${r}`, tomorrow: '明天',
      qRate: (n, b) => `约 ${n} 场一遇${b ? '（含果子加成）' : ''}`,
      qHunting: (n, c) => `正在抓${n} · ${c}`, qWaitFront: (n) => `推图中，这一轮打完再去抓${n}`,
      qEat: '按目标稀有度吃果子', qEatTip: (names) => `队列追捕时，吃最能让目标出现的稀有度果子（${names}）`,
      qEatSoon: (b, a, c) => `即将使用${b}：${a} → ${c}`, qEatNever: '遇不到', qEatRenew: (b) => `即将再吃一颗${b}续上`,
      qEatOn: (b, m) => `${b}生效中，剩 ${m} 分钟`, qEatOut: (b, m) => `${b}生效中，剩 ${m} 分钟，背包里没有了`, qEatNone: (b) => `${b}能让目标更常出现，背包里没有`,
      qEatNoHelp: '这里没有果子能让目标更常出现', qEatFailed: (b) => `使用${b}失败，不再尝试`, qEatWait: '到了追捕的章节再吃', qEatSkip: '这个目标不受果子影响',
      qIdle: (w) => `队列里暂时没有能抓的，${w}`, qIdleNext: (n, at, w) => `队列里暂时没有能抓的，${w}；${n}预计 ${at} 起能抓`, qAllDone: (w) => `队列都抓完了，${w}`,
      qPushFront: '推最新章节中', qBackFront: '回去推最新章节', qStayLoop: '这一章开着循环，留在这里',
      qCaptureOff: '游戏的自动捕捉没开，抓不到', qGot: (n, k) => `抓到了${n}！队列还剩 ${k} 只`,
      qGotAll: (n, w) => `抓到了${n}！队列都抓完了，${w}`,
      qFarm: (n, c) => `正在刷${n} · ${c}`, qFarmNow: (c) => `可刷 · ${c}`, qFarmActive: (c) => `刷取中 · ${c}`, qDropLeft: (n) => `还要赢 ${n} 场`,
      qDropTip: (n, fam) => `在掉落的地点和时段再打赢 ${n} 场野生的${fam}就会掉落`, qDropLocked: '卡洛斯联盟后才会掉落',
      qTriesLeft: (n) => `还要尝试 ${n} 次`, qTriesTip: (n, g) => `按游戏定好的结果，再尝试 ${n} 次就会发现：在那一章每开始一轮算一次，两次之间至少打 ${g} 场`, qTryNow: (c) => `可尝试 · ${c}`, qSpotGap: (n) => `再打 ${n} 场可再试`,
      qSpotWaits: '已发现，去拿', qSpotWaitsTip: (p) => `已发现，在${p}等你去拿`, qSpotTeam: (p, team) => `${p} · 队伍里要有${team}`, qSpotLocked: '卡洛斯联盟后才会发现',
      qGotStone: (n, k) => `拿到了${n}！超级石还剩 ${k} 块`, qGotStoneAll: (n) => `拿到了${n}！队列里的超级石都拿到了`,
      stoneShinyName: (n) => `异色${n}`,
      raidMin: '队列最低胜率', raidMinTip: '去打超级团体战或传说区域前先模拟，最佳队伍胜率低于这个值就跳过',
      raidWait: (n) => `${n}：超级团体战还没出现在对战页，稍候`,
      raidSim: (n) => `${n}：正在模拟超级团体战的最佳队伍…`, raidSimWait: (n) => `${n}：等对战页正在进行的模拟结束`,
      raidGo: (n, p) => `${n}：最佳队伍胜率 ${p}%，已换上，前往超级团体战`,
      raidWhy: (why, p, min) => ({ low: `最佳队伍胜率 ${Math.round(p * 100)}%，低于 ${min}%`, sim: '模拟没有结果', team: '最佳队伍无法上场', lost: '连输太多' })[why] || '',
      raidAside: (n, why) => `${n}：${why}，这一小时不打`,
      zoneSim: (n) => `${n}：传说区域的队伍里有上不了场的，正在模拟能上场的最佳队伍…`, zoneSimBare: (n) => `${n}：传说区域没单独配队，进去会用主队伍；正在模拟最佳队伍…`,
      zoneTeamSet: (n, p) => `${n}：能上场的最佳队伍胜率 ${p}%，已换上传说区域的队伍`,
      zoneAside: (n, why) => `${n}：${why}，传说区域这一小时不去`,
      raidIn: (w, list) => `超级团体战 · ${w} · 游戏会一直重打 · ${list}`, raidWins: (n, k) => `${n}还要赢 ${k} 场`,
      raidOut: (n, k) => `${n}的超级团体战连输 ${k} 场，退出，这一小时不打`, raidLeave: (n) => `${n}的超级团体战没有要拿的了，退出`,
      raidShort: '团体战', raidOff: '超级进化开放并打败卡洛斯联盟后出现', raidHere: (n, w) => `本章超级团体战（${n}）：${w}`, listSep: '、',
      raidNow: (at) => `进行中 · 到 ${at}`, raidNext: (at) => `下次 ${at}`, raidNone: '24 小时内不出现', raidLocked: (c) => `到达${c}后出现`, raidGone: '已结束（异色石已获得）',
      raidFighting: '正在打', raidSkipped: (why) => `这一小时不打：${why}`, winsLeftK: (k, n) => `${k}还要赢 ${n} 场`, triesLeftK: (k, n) => `${k}还要尝试 ${n} 次`, raidAt: (w, when) => `${w}（${when}）`,
      stoneKind: { normal: '普通石', shiny: '异色石' },
      dexAdd: '加入', dexIn: '已加入', cardAdd: '加入队列', cardIn: '已在队列',
      dexScope: '图鉴范围', dexNational: '全国图鉴', dexCurrent: '当前地区', dexOpen: '已开放地区', dexLocked: '未开放', dexFilter: '收录状态',
      dexAll: '全部状态', dexMissing: '缺失', dexHeld: '已拥有', dexLost: '曾有现缺', dexNever: '从未收录', dexApart: '在另一台电脑', dexOtherForm: '已有其他形态',
      dexForms: '形态', dexFormsTip: '包含其他形态', dexSearch: '搜索名称或编号', dexFilters: '筛选',
      dexReg: '已收录', dexRegHeld: '已收录 · 已拥有', dexHeldN: (n) => `已拥有 ${n}`, dexListed: (n) => `共 ${n} 种`, dexMons: '宝可梦', dexStones: '超级石',
      stoneGot: '已获得', stoneShiny: '已获得异色石', stoneNoWay: '暂无已知途径', stoneWay: '获得途径', stoneNone: '没有符合条件的超级石',
      stoneMissing: '未获得', stoneListed: (n) => `共 ${n} 块`, stoneUnused: '待使用', stoneCan: (n, lv) => `可以超级进化：${n} Lv.${lv}`, stoneHeldMega: (n) => `已有${n}`,
      stoneAway: { daycare: (n) => `${n}在培育屋，取回后就能超级进化`, under: (n) => `${n}在地下大洞穴，回来后就能超级进化`, trade: (n) => `${n}在交换中，取消交换后就能超级进化` },
      stoneNeed: (n, shiny) => `还需要一只${shiny ? '异色' : ''}${n}`, stonePick: '设为目标', stonePicked: '已是目标',
      stoneWays: { all: '全部途径', drop: '野生掉落', spot: '物品点', raid: '超级团体战', story: '剧情', under: '地下大洞穴', tower: '对战塔', nurse: '培育屋', push: '推币机' },
      dexVia: (n, how, own) => `由${n}进化（${how}）${own ? ` · 已有${own}` : ''}`,
      dexNone: '没有符合条件的宝可梦', dexNoRoute: '暂无捕捉来源，特殊途径见游戏图鉴',
      dexEvolve: (n) => `由${n}进化（手动）`,
      dexRoamDone: '已捕获，无法再次追捕', dexWait: '等待条件', qNoHunt: '野外遇不到', qEvolveHeld: (n) => `进化已有的${n}`, dexBerryOff: (b) => `${b}生效时遇不到，结束后恢复`,
      dexPrev: '上一页', dexNext: '下一页', dexPage: (n, k) => `第 ${n}/${k} 页`, dexCard: '打开游戏图鉴卡片',
      typeNames: { normal: '一般', fire: '火', water: '水', grass: '草', electric: '电', ice: '冰', fighting: '格斗', poison: '毒', ground: '地面', flying: '飞行', psychic: '超能力', bug: '虫', rock: '岩石', ghost: '幽灵', dragon: '龙', dark: '恶', steel: '钢', fairy: '妖精' },
      megaNames: { M: '超级{name}', XY: '超级{name}{xy}', P: '原始{name}' },
      phenom: '现象', rare: '稀有', phKinds: { grass: '摇晃的草丛', dust: '尘土飞扬', shadow: '掠过的影子', ripple: '水面涟漪' },
      noPhenom: '本轮没有能出目标的野生现象', qPhenom: (k, c) => `现象 · ${k} · ${c}`,
      secRoam: '游荡神兽', roamNone: '击败地区冠军后出现', roamAllCaught: '已全部捕获',
      roamAt: (c, m) => `${c} · 约 ${m} 分钟后移动`, roamMoving: '正在换地方…', roamHere: '游荡',
      qRoamMoving: (n) => `${n}正在换地方，等它落脚`,
      roamAway: (n, c) => `${n}在${c}`, roamNotRun: (n) => `本轮路线没有${n}`,
      atName: (n, s, k) => `${n}在第 ${s} 步，还剩 ${k} 步`, hereName: (n) => `${n}在本步`, replayAfter: (s) => `第 ${s} 步后重玩`,
      secMons: '本章宝可梦', nTargets: (n) => `目标 ${n}`,
      pvTitle: '后续章节', pvGym: '道馆', pvNew: '新宝可梦', pvGift: '礼物', pvStatic: '定点', pvTrade: '交换', pvItems: '道具', pvEggs: '蛋',
      pvEvery: (n) => `约 ${n} 场`, pvPick: (n) => `${n} 选 1`, pvTaken: '已领', pvRandom: '随机一只', pvMore: (n) => `另 ${n} 种`,
      drops: '掉落统计', dropsReset: '清零', dropsNone: '暂无',
      dropsTime: '时长', dropsBattles: '战斗', dropsCaught: '抓到', dropsHatched: '孵化', dropsXp: '经验', dropsMoney: '金钱', dropsItems: '道具',
      dropsRate: (n) => `${n}/时`, dropsShiny: (n) => `异色 ${n}`,
      reqItem: (n, a, b) => `需要${n} ${a}/${b}`, reqFirst: (n) => `需先捕获${n}`, reqCaught: (a, b) => `需先收录指定的 ${b} 种（已有 ${a} 种）`, reqAfter: '需先完成前置剧情',
      zoneOpen: '可挑战', zoneForm: (n) => `本周形态：${n}`, zoneSealed: '需先解开地图上的石壁铭文', zoneWait: '本周形态已收录，下周一更换',
      zoneLost: '连输 5 轮已退出；调整队伍后重新开关队列模式再试', dexZone: (z) => `传说区域 · ${z}`,
      qZoneGo: (n, z) => `去传说区域抓${n} · ${z}`, qZoneIn: (n, z) => `传说区域 · ${z} · 游戏会一直重打到抓到${n}`,
      qZoneOut: (n) => `传说区域连输 5 轮，一次都没能对${n}投球，退出`,
      qZoneRemoved: (n) => `${n}已移出队列，退出传说区域`, zoneSpent: '此形态已收录，区域不再开放捕捉',
      cxName: (n) => `异色${n}`, cxSim: (n) => `${n}：正在模拟精英 ✦ 的最佳队伍…`,
      cxTeamSet: (n, p) => `${n}：精英 ✦ 的最佳队伍胜率 ${p}%，已换上传说区域的队伍`,
      cxBeatIn: (n, z) => `精英 ✦ · ${z} · 先打赢${n}一次，输了游戏会重打`,
      cxIn: (n, z, p, k) => `精英 ✦ · ${z} · 游戏会一直重打到抓到${n} · 每赢一次 ${p}% · 已投 ${k} 球`,
      cxOut: (n, k) => `${n}的精英 ✦ 连输 ${k} 场，退出，这一小时不打`,
      cxBeat: '精英 ✦ · 先打赢一次', cxTries: (p, k) => `精英 ✦ · 每赢一次 ${p}% · 已投 ${k} 球`, cxOpens: (at) => `${at} 开放`,
      cxAdd: '加入追捕队列：换上胜率最高的队伍反复打，直到抓到',
      zoneDrops: (names, n) => `${names ? `队伍里的${names}` : `队伍里有 ${n} 只`}现在上不了场（不在电脑里，或这个地区不让上），一进区域游戏就会把它们移出队伍`,
      zoneBare: '区域没单独配队，进去会用主队伍', zoneDropsFix: '；队列会先模拟，胜率够就换上能上场的最佳队伍再进', zoneDropsAside: (why) => `；${why}，这一小时先不去`,
      howGift: (p) => `剧情赠送 · ${p}`, howEgg: (p) => `剧情赠蛋 · ${p}`, howFossil: (i, p) => `复活${i} · ${p}`,
      howDrop: (p, c) => `路线拾获的蛋 · ${p}${c ? ` · ${c}` : ''}`, howAfter: (b) => `获得${b}后`, howEggs: (n) => `培育屋孵化 ${n} 个蛋`,
      howTrade: (p, n) => `交换 · ${p} · 以${n}交换`, howCasino: (c, n) => `${c} · ${n} 代币`,
      howLays: (n) => `培育屋：${n}产的蛋`, howFamily: (n) => `培育屋：${n}一族产的蛋`, howHatch: (n, w) => `培育屋孵化${n}的蛋 · 点孵化时培育屋公园${w}`,
      howHoney: '甜甜蜜树 · 每日更换地点', howDaily: '每日在不同地点出现', howPlate: (p) => `在阿尔宙斯详情页交予${p}`,
      howHoneyIn: (w) => `甜甜蜜树 · 每日更换地点 · ${w}时`,
      howBoss: '世界 Boss · 每周五', howUnique: '特殊个体，仅限活动或赠送', howLater: (p) => `${p} · 章节未解锁`,
      howOnce: '仅一次', howChoice: (n) => `${n} 选 1，仅一次`, howRandom: (n) => `随机 ${n} 种之一，仅一次`, howDone: '已领取或使用，无法再次获得',
      howGone: '存档已记为打过这只 Boss，它不会再出现', howNormalOnly: '只给普通石',
      howStarter: (n) => `初始选择为${n}时`, howBlocked: '不符合当前初始选择', howLocked: '尚未解锁',
      howMega: (n, s) => `用${s}让${n}超级进化`, howMegaStory: (s, p) => `${s} · 剧情 · ${p}`, howMegaBoss: (s, p, n) => `${s} · 剧情 · ${p} · 打倒${n}后获得`, howMegaUnder: (s) => `${s} · 地下大洞穴的至尊晶洞（卡洛斯联盟后）`,
      howMegaRaid: (p, w, s) => `超级团体战 · ${p} · ${w ? `${w}时` : '不限天气'} · 首领无法捕捉，可能掉落${s}（卡洛斯联盟后）`,
      howMegaTrainer: (p, w, who, mon, s, shiny, sure) => `训练家挑战 · ${p} · ${who}派出${shiny ? '异色的' : ''}${mon}，无法捕捉 · 打倒后${sure ? '必得' : '可能得到'}${shiny ? '异色的' : ''}${s} · ${w ? `${w}时出现` : '不限天气，部分天气时段出现'}（卡洛斯联盟后）`,
      howMegaDrop: (s, fam, at, w, p) => `${s} · 打倒野生的${fam}${at ? `（${at}）` : ''}${w ? `，${w}时` : ''}有 ${p}% 几率掉落（卡洛斯联盟后）`,
      howMegaSpot: (s, p, team, w) => `${s} · ${p}的物品点 · 队伍中有${team}${w ? `，${w}时` : ''}有时会发现（卡洛斯联盟后）`, howMegaWaiting: (p) => `已发现，在${p}的物品点等你拾取`,
      howMegaRank: (s, n, r) => `${s} · 地下大洞穴：把一只${n}提升到 ${r} 阶（异色的得异色石，卡洛斯联盟后）`,
      howMegaTower: (s, a, b, n) => `${s} · 对战塔：最高纪录到第 ${a} 层，第 ${b} 层得异色石${n ? ` · 目前第 ${n} 层` : ''}（卡洛斯联盟后）`,
      howMegaNurse: (s, n, k, a, b) => `${s} · 培育屋：${n}留在培育屋时孵化 ${k} 个蛋；拿到前，培育屋里有百变怪以外的亲代时，它不下自己的蛋（异色${n}另计）· ${a}/${k} · 异色 ${b}/${k}（卡洛斯联盟后）`,
      howMegaHatch: (s, n) => `${s} · 培育屋：孵化一只${n}的蛋（异色的得异色石，卡洛斯联盟后）`,
      howMegaPush: (s, n, k) => `${s} · 游戏城推币机：每投 ${k} 枚，顶上中间掉下一块，推进得分格就拿到（先给还没有的，都没有时 10% 是异色）· 已投 ${n}/${k}（卡洛斯联盟后）`,
      howMegaLegend: (n, p) => `传说超级团体战 · 卡洛斯联盟后每周二 · 拥有${n}时先打捕获阶：每打赢一次有 ${p}% 的几率抓到，没抓到要再打；抓到后才开放精英 I 到 V`, howWeek: '本周就是它',
      howChroma: '异色：精英 V 之后的 ✦ 阶，再在团体战中捕获（每球 1%，仅一次）', howChromaMega: '异色：打完传说超级团体战的最后一阶后捕获（仅一次）',
      howChromaOf: (n) => `异色：抓到异色${n}和这个形态后，在它的团体战中捕获（每球 1%，仅一次）`,
      howCells: (a, n, k) => `收集基格尔德细胞：拥有${a}后，在卡洛斯打倒野生宝可梦有时掉落 · ${n}/${k}`,
      howVivHere: (n, p, tier) => `你所在地区的花纹 · 野生遇到或由${n}进化时，${p} 抽到这种（${tier}）`, howVivAway: '其他地区的花纹 · 只能交换获得', vivTiers: ['常见', '少见', '稀有'],
      howVivLocal: (n, list) => `你所在地区的花纹，野生遇到或由${n}进化时：${list}`, vivShare: (l, p) => `${l.join('、')} ${l.length > 1 ? '各 ' : ''}${p}`, vivBase: '花园花纹',
      howRaidForm: (n) => `异色团体战（活动页）· 当天首领是${n}时`,
      howTrim: (like, hate) => `多丽米亚的造型随口味变化 · 最喜欢的口味：${like} · 讨厌的口味：${hate}`,
      howSpiky: (a, p) => `培育屋：${a}产下的皮丘蛋 · ${p}% 几率 · 同色只能有一只，再孵出的转为经验`, howHorde: '总是成群出现（一次 5 只）', howFlip: '升级后把它的卡片倒过来',
      shNextLabel: '下一只野生异色', shToGo: (k) => `还要 ${k} 场`, shOn: '异色正在进行', shNone: (k) => `之后 ${k} 场野生内没有异色`,
      shEta: (s) => `约 ${s}后`, shPace: (n) => `每小时 ${n} 场`,
      shHM: (h, m) => (h ? `${h} 小时 ${m} 分钟` : `${m} 分钟`),
      shBerryOn: (b, m) => `${b}生效中 · 剩 ${m} 分钟`,
      shBerryNow: '现在使用即可', shBerryAt: (n) => `第 ${n} 场后使用`, shBerryLasts: '当前效果可持续到此', shBerryMiss: '抓不住，不用吃',
      shOnlyBerry: (b) => `需${b}生效`, shBerryHave: (b, n) => `${b} ×${n}`,
      shOnlyIn: (regs) => `仅在${regs.join('、')}为异色`, shWhenAway: (regs) => `（仅在${regs.join('、')}为异色）`,
      shAwayFirst: (k, regs) => `更早一只还要 ${k} 场，仅在${regs.join('、')}为异色`,
      shEatShort: '自动使用', shEatLeft: (b, k) => `当前${b}还能管 ${k} 场`, shEatTip: (b) => `自动使用${b}：只有${b}生效才是异色的那一场，按「后续野生异色」里写的时间吃一颗；生效中的那颗撑得到就不吃，那一场的异色在能安排到的地方都抓不住（算上背包里的捕获果子）也不吃。`,
      shEatAt: (b, n) => `第 ${num(n)} 场后使用${b}`, shEatLasts: (b, n) => `当前${b}可持续到第 ${num(n)} 场`, shEatSoon: (b, n) => `即将为第 ${num(n)} 场使用${b}`,
      shEatNone: (b) => `${b}已用完`, shEatNoBag: () => '需在冒险页面使用', shEatFailed: (b, n) => `第 ${num(n)} 场使用${b}失败，本场不再尝试`, shEatMiss: (b, n) => `第 ${num(n)} 场的异色抓不住，不使用${b}`,
      shAhead: '场后为异色', shNextUp: '下一场即为异色',
      shPlainNext: (k, b) => `不用${b}：还要 ${k} 场`,
      shSeqLabel: '后续野生异色', shAbout: (s) => `约 ${s}后`,
      shCatchBerry: (b) => `需先使用${b}`, shCatchLack: (b) => `需先使用${b}，背包里没有`, shCatchEat: (b) => `届时自动使用${b}`, shDrawEat: (b) => `选定后届时自动使用${b}`,
      shStepHere: (s, k) => (k > 0 ? `第 ${s} 步，还剩 ${k} 步` : '就在本步'), shNotRun: '这一轮遇不到', shShiny: '异色',
      shTargets: '异色目标', shSearch: '搜索宝可梦，设为异色目标', shOwned: '已有异色', shHave: '已有', shOwnedFam: (n) => `已有异色${n}（同一进化链，进化或孵蛋就有）`, shAdd: '添加',
      shAuto: '异色定位', shAutoTip: (a) => `异色定位：下一只异色还有 ${a} 场以内时，换到能让它落在目标上的章节，在合适的时候重开（需打开游戏的自动捕捉）。要吃果子才抓得住或才出现时，到时替你吃一颗。选定后打开「等条件再抓」，这一场异色就只留给它：没到它的时段或天气时，先去联盟挂机等着。这一轮里还有异色要打（在前面或正在打）时，追捕队列和其他自动先等这一场打完。`,
      shAutoPick: '自动选定', shAutoPickTip: (a) => `自动选定：下一只异色还有 ${a} 场以内、你没选、目标也落不到时，从「推荐」里选攻略名次最高、抓得住的那只（不选要吃樱子果、墨莓果、蕉香果或谜芝果的）。可以改选或取消。`,
      shCanBe: '可以是哪只', shCanBeNone: '这一场抓不到', shBattle: (n) => `第 ${n} 场`, shNoCatch: '抓不到', shNoCatchTip: '能安排到的地方现在都抓不住这只异色',
      shNoneWhy: (k) => ({ none: '能去的章节里都不是异色', late: '太近了，重开也赶不上', ball: '投球抓不住，吃捕获果子也不行' })[k],
      shOptWorth: (k) => `推荐 ${k}`, shOptAll: (k) => `全部 ${k}`, shOptNoWorth: (k) => `本场没有目标或推荐的宝可梦；「全部」中有 ${k} 种`,
      shOptRec: (k, to) => `攻略推荐第 ${k} 名${to ? `，进化为${to}` : ''}`,
      shOptMega: (to, m) => `${to ? `进化为${to}后` : ''}可超级进化：${m}`,
      shDexNew: (reg, n, all, need) => `${reg}异色图鉴还没有它：已收集 ${num(n)}/${num(all)}${need > 0 ? `，再收 ${num(need)} 只加成升一档` : ''}`,
      shDexHave: (reg, n, all) => `已在${reg}异色图鉴中：已收集 ${num(n)}/${num(all)}`,
      shDexNone: (reg) => `${reg}的宝可梦，不计入异色图鉴（传说、幻之宝可梦和交换任务的宝可梦都不计入）`,
      shOptRare: '稀有', shOptRareTip: (lack) => (lack ? '游戏里的「稀有」宝可梦，你还没有它的异色' : '游戏里的「稀有」宝可梦，你已有它的异色；再抓一只不会提高异色图鉴加成'),
      shOptScarce: '难遇', shOptScarceTip: (p) => (p ? `野外很难遇到：最多只占 ${p} 的遭遇` : '野外遭遇表里没有，只在特殊情况遇到'), shOptForm: '形态', shOptFormTip: (n) => `${n}的特殊形态`,
      shOptShare: (p) => `出现 ${p}`, shOptShareTip: (n) => `这一场在这里遇到的是这条进化链，哪一阶段每次重开重新抽：以${n}出现的机会。捕获由场次固定，遇到就抓得住（有果子图标的要先吃捕获果子）`,
      shMissDraw: (names) => `${names.join('、')}：这一场在其出没处都是别的宝可梦`, shMissRate: (names) => `${names.join('、')}：这一场在其地区不是异色`,
      shMissRoam: (names) => `${names.join('、')}：所在章节有游荡宝可梦，无法安排`, shMissNone: (names) => `${names.join('、')}：当前没有道路能遇到`,
      shMissBall: (names) => `${names.join('、')}：这一场投球无法捕获`, shMissLate: (names) => `${names.join('、')}：这一场已来不及安排`,
      shMissLater: (names) => `${names.join('、')}：这一场现在落不到，要等它那一行标的时段或天气`, shPickWait: '待条件', shClear: '无天气', shLaterFrom: (a) => `${a} 起`, shLaterSpan: (a, b) => `${a}–${b}`,
      shFresh: (a, b) => (a === b ? `重开后第 ${a} 场` : `重开后第 ${a}–${b} 场`), shFreshNow: '立即重开即可',
      shFar: (n, k, then) => `第 ${num(n)} 场是异色，还要 ${num(k)} 场；${then}`, shFarBerry: (n, k, b, then) => `第 ${num(n)} 场吃了${b}是异色，还要 ${num(k)} 场；${then}`,
      shFarAt: (a) => `剩 ${a} 场以内才开始安排`, shFarGo: (a, to) => `剩 ${a} 场时去${to}守着`, shFarPark: (a, place, at) => `剩 ${a} 场时去${place}挂机，等到 ${at}`,
      shChoose: '选定', shUnchoose: '取消', shChoiceOff: '开启「异色定位」后生效',
      shPicked: (n) => `已选定${n}`, shPickedAuto: (n) => `已自动选定${n}`,
      shPickDead: '失效', shPickDeadTip: '这一场先按异色目标安排；条件恢复后自动换回，也可以改选或取消',
      shPickParkTip: (a, place) => `异色还剩 ${a} 场时先去${place}挂机（联盟只有训练家，不用掉场次），到它那一行的时段再回来抓；也可以改选或取消`,
      shThisRun: (s) => `本轮第 ${s} 步`, shMorePlaces: (k) => `另 ${k} 处`, shGotPick: (n) => `抓到了异色${n}！`,
      shStay: (s, who) => `本轮第 ${num(s)} 步：${who}`, shMove: (place, who) => `重开到${place}：${who}`,
      shDue: (s) => (s ? `本轮第 ${num(s)} 步是异色：这一场打完，队列和其他自动再继续` : '正在和异色对战：这一场打完，队列和其他自动再继续'),
      shGoWait: (place, who) => `去${place}守着这只异色：${who}`, shWait: (k, j, who) => `还要 ${num(k)} 场，${j ? `到还差 ${num(j)} 场时重开` : '到下一场就是它时重开'}：${who}`, shKeep: '这一轮的野生打完了，重开本章接着守',
      shParkGo: (place, at, who) => `${who}要到 ${at} 才落得到，先去${place}挂机`, shParked: (k, place, at, who) => `在${place}挂机，${at} 再去抓${who}：异色还要 ${num(k)} 场`,
      shHold: '等条件再抓', shHoldTip: (a) => `这一场异色只留给选定的这只，等它的时段或天气到了再抓：离它超过 ${a} 场时，在「刷场次」选的章节打（选「原地」就不动）；剩 ${a} 场时还落不到，就去联盟挂机（联盟只有训练家，不用掉场次），到时再回来抓。期间游戏只循环那个章节或联盟，之后恢复你的循环；切到后台时只循环联盟，不涨场次（后台的时间由游戏自己补算，脚本管不了）。`,
      shIdleWild: '刷场次', shIdleStay: '原地', shIdleLeague: '联盟挂机', shFarming: (place, s) => `在${place}刷场次：${s}`, shFarmGo: (place, who) => `异色留给${who}，先去${place}刷场次`,
      shReroll: (n, place) => `这只异色是${n}，不是目标；重开到${place}再遇一次`, shHere: (n) => `异色${n}出现了，交给游戏捕捉`,
      shNoWay: '这只异色在已解锁的地图里出不了抓得到的目标，照常进行', shGaveUp: (k) => `已重开 ${num(k)} 次仍没对上，这只异色不再安排`,
      shGot: (n) => `抓到了异色${n}！已从异色目标里移除`, shCapOff: '游戏的自动捕捉没开，异色出现了也不会抓',
      shRecSrc: '「攻略推荐」的名次来自 PokeCatch Online 攻略站「异色推荐」的「全部终局」排名（作者 EEEEEEEEdison）',
      shinyWild: '野生', shinyEggs: '孵蛋',
      slWallet: (m, c) => `${m} ₽ · ${c} 币`, slCost: (c) => `每转 ${c} ₽`, slTabCost: (c) => `每转 ${c} ₽ × 倍率`, slSpins: () => '转', slSmall: '小奖', slAfford: (n, c) => `可转 ${n} 次${c == null ? '' : ` · ${c} 币`}`, slAffordH: '可转', slPaysH: '产出',
      slBest: (k, c, w) => `按现在的钱得币最多：转到第 ${k} 次（最后一次中奖）就停，花 ${c} ₽，得 ${w} 币`,
      slPaysTip: (n, c, scan) => (scan ? `钱够转 ${n} 次；只算前 ${scan} 次，至少得 ${c} 币` : `钱够转 ${n} 次，转完共得 ${c} 币`),
      csSlots: '老虎机', csPachi: '弹珠台',
      pcWon: '奖励统计', pcBalls: (n) => `进洞 ${n} 次`, pcWonNone: '还没有拿到奖品', pcNext: '后续进洞',
      pcAt: (n) => `第 ${n} 次进洞`, pcStone: '进化石',
      csPush: '推币机', puLocked: '打败卡洛斯联盟后开放推币机。', puClosed: '在游戏城打开推币机',
      puLand: '落点', puExact: '精确', puCal: '校准中', puRough: '不精确', puRecover: '重新校准中',
      puReload: '刷新页面再打开推币机，落点才精确', puAll: '累计', puNow: '本次', puBack: (n, c, p) => `投 ${n} 枚 · 返还 ${c} 代币（${p}%）`,
      puAuto: '自动投币', puAutoTip: '先算概率，再把台面上的奖品推进奖励口：先推目标，再推大奖',
      puQty: '每轮投币', puQtyTip: '按一下换一档',
      puKeep: '保留代币', puKeepTip: '代币少于这个数就不再投',
      puSync: '投币口没对上：刷新页面再打开推币机', puStopped: (why) => `自动投币已停止：${why}`, puAutoOdds: '先算完概率再投币',
      puWhy: { keep: '代币到了保留数', closed: '推币机没打开', hidden: '页面在后台', rules: '还没确认使用须知', lock: '游戏在别的标签页运行',
        gameauto: '游戏自带的自动投币开着', sync: '投币口的位置没对上', error: '出错了', board: '找不到推币机的画面', miss: '没等到投币时机', goal: '目标都拿到了', goalOne: '拿到一个目标，接着推其余目标' },
      puOnTable: '台面上的奖品', puNoPrize: '台面上没有奖品', puFate: { win: '肯定能拿到', lose: '拿不到了', push: '正在推它', open: '还没定' },
      puNext: '接下来的奖品', puNextIn: (n) => `下一件还要投 ${n} 枚`, puTop: '大奖', puNoTop: (n) => `接下来 ${n} 件里没有大奖`,
      puAt: (n, m) => `第 ${n} 件 · 还要投 ${m} 枚`, puIn: (m) => `还要投 ${m} 枚`, puShiny: '异色',
      puGoal: '目标', puGoals: '目标', puGoalSet: '设为目标', puGoalClear: '取消目标', puGoalStop: '拿到后停止自动投币', puGoalsStop: '轮流推，全部拿到后停止自动投币', puGoalNone: '接下来没有这件奖品',
      puOdds: '算概率', puCalcing: '计算中…', puOddsWait: '等投币和奖励落定…', puOddsSync: '投币口还没对上', puStale: '台面已变，结果仅供参考',
      puChance: (p) => `推进去约 ${p}%`,
      puChanceIdle: (p) => `不推它时约 ${p}%`, puHopeless: '推进去约 0%，不推它了',
      puGem: (type, tier) => `${type}宝石（${['常见', '少见', '稀有', '传说', '至尊'][tier] || ''}）`,
      eggNoSave: '尚未读取存档',
      eggInc: '孵化器', eggIncEmpty: '孵化器为空', eggReady: '可孵化',
      eggNext: '下一颗', eggNoParent: '培育屋中没有可生蛋的宝可梦', eggFrom: (p) => `亲代 ${p}`, eggBerry: (n) => `靛莓果加成 ${n} 颗`, eggGifts: (n) => `赠送蛋 ${n} 颗排在前面`,
      eggByTier: '各档下一颗异色蛋', eggLater: (n) => `接下来 ${n} 颗`,
      eggTiers: ['必中', '喂果', '异色亲代', '亲代+果'],
      eggTierTips: ['谁生都是异色', '喂了靛莓果就是异色', '亲代是异色才是异色', '异色亲代加靛莓果才是异色'],
      eggShiny: '异色', eggPending: '待定',
      eggHatched: (n) => `累计孵化 ${n}`,
      twEggs: '对战塔的蛋', twEggWaiting: '待打开', twEggAt: (f) => `本周打到第 ${f} 层`,
      ugLocked: (b) => `获得${b}后开放`, ugNoSave: '在游戏里打开地下通道',
      ugToday: '今天', ugLeft: (n, of) => `还能派 ${n}/${of} 次`,
      ugBay: (b) => `${b} 号栏位`, ugFree: '空闲', ugBack: '已回来，可领取', ugFloor: (f, of) => `第 ${f}/${of} 层`, ugIn: (d) => `${d}后回来`,
      ugThen: (x) => `之后：${x}`, ugUnknownTheme: '通道未定',
      ugPlan: '推荐队伍', ugCalc: '计算', ugRecalc: '重新计算', ugStop: '停止', ugCalcing: (p) => `计算中 ${p}%`,
      ugTeamsNone: '为每个栏位找出要派的队伍',
      ugTeamsStale: '已经过了一天，重新计算一下。', ugPlanFail: '计算失败，请重试。',
      ugOutCandy: '在糖果工厂里：这趟跑完才能派', ugOutUsed: '今天已经派过', ugOutGone: '已不在电脑里',
      ugNoneLeft: '今天的次数用完了。', ugNoTeam: '可派的宝可梦不足 3 只。', ugNoBay: '还没有栏位抽到下一条通道。',
      ugDeep: (f, exact) => (exact ? `${f} 层` : `约 ${f} 层`), ugDeepTip: (list) => (list.length ? `估计：${list.length} 次模拟的平均，最浅第 ${Math.min(...list)} 层，最深第 ${Math.max(...list)} 层` : '估计'),
      ugAvgTip: (g) => `${g}：平均数量（估计）`,
      ugSendTo: (b) => `${b}现在派`, ugStart: (f) => `${f} 层出发`,
      ugBackTo: (b) => `${b}回来后派`,
      ugOrder: '派遣建议', ugAny: '任选计划外的 3 只', ugTwinTip: (lv, sum) => `Lv.${lv} · 能力值总和 ${sum}`,
      ugRest: '剩下最强的三只', ugShiny: '(闪)',
      ugNowTag: '现在派', ugBackTag: '回来后派', rankTip: (r) => `等阶 ${r}`, monShiny: '异色',
      ugApplyTip: '把这三只放进这个栏位的队伍并选好出发层，不会派出', ugApplyAway: '栏位回来后才能应用',
      ugFromPick: (n) => `出发层要在地下页选第 ${n} 层`, ugFromSoon: (n) => `打开地下页时自动选第 ${n} 层出发`, ugApplyStale: '这支队伍有宝可梦已经派出或不在电脑里，请重新计算。',
      ugMore: (n) => `今天还能派 ${n} 次：栏位出发后再算`, ugReplan: '有栏位抽到了新通道，重新计算一下',
      ugMoved: '没按顺序派，结果变了，请重新计算', ugInOrder: '按编号顺序派，结果才准',
      ugNth: (i) => `第 ${i} 个派`, ugExactTip: '确切结果',
      ugIfNext: (f) => `现在派出：到第 ${f} 层`, ugIfNextTip: '现在这支队伍派出后的结果',
      ugInParty: '队伍中', ugBuddy: '伙伴', ugInCandy: '糖果工厂',
      ugLog: '挖矿记录', ugLogNone: '还没有记录', ugLogDay: (d, today) => (today ? `${d}（今天）` : d), ugRuns: (n) => `共 ${n} 次`, ugLogPrev: '前一天', ugLogNext: '后一天',
      ugFloors: (fs) => `${fs}\u00a0层`,
      ugStill: '还会拿到', ugGot: '带回',
      ugFossil: '化石', ugFossilN: (n) => `已复活 ${n} 只`, ugFossilNext: '下一只异色', ugFossilAt: (k) => (k === 1 ? '就是下一只' : `往后第 ${k} 只`),
      ugGeodeNext: '晶洞接下来开出', ugGeodeHeld: (n) => `持有 ${n} 个`,
      ugFossilOut: (n) => `探险中的队伍带回的 ${n} 只里就有`,
      btLegends: '传说', btElite: '精英·传说', btLeague: '精英·联盟', btGyms: '开荒', btMega: '超级团体战',
      btTabs: { raid: '活动', zone: '传说', elite: '精英', mega: '超级', league: '联盟', gym: '开荒' },
      btCalc: '计算', btRecalc: '重新计算', btStop: '停止', btApply: '应用', btNow: '当前', btBest: '最佳',
      btWorking: (p) => `模拟中 ${p}%`, btWon: (w, n) => `${n} 场赢 ${w} 场`, btWonSecs: (w, n, s) => `${n} 场赢 ${w} 场，赢一场约 ${s} 秒`,
      btSame: '已是最佳', btApplied: '已应用', btNoWin: '都打不过', btAll: '全部计算', btQueued: '排队中',
      btAwayIn: (s, d) => `${s} 在地下探险，${d}后回来，领取后才能应用`, btAwayBack: (s) => `${s} 已探险回来，领取后才能应用`, btAwayTag: '探险中',
      btNoMons: '没有能在这里出战的宝可梦', btFail: '计算失败，再试一次', btNone: '现在没有可以计算的对战',
      btUpdWait: '刷新游戏后才能计算',
      btBanHead: '禁用招式', btBanWith: '禁用后', btBanWithout: '不禁用', btBanKeep: (m) => `只用 ${m}`, btBanKeepSt: (m) => `变化招式只用 ${m}`,
      btBanSet: '应用禁用', btBanUndo: '还原禁用', btBanMine: '已禁用',
      btOpenNow: '开放中', btSealed: '封印未解', btTier: (r) => `精英 ${r}`, btMcap: (p) => `捕获 · 每赢一次 ${p}% 抓到`, btLeagueName: (r) => `${r}联盟`,
      btChroma: (catching, p) => (catching ? `精英 ✦ · 每赢一次 ${p}% 抓到` : '精英 ✦'),
      btMegaWeek: '本周传说超级团体战', btMch: (c) => `超级团体战 · ${c}`, btMchTrainer: (who, c) => `训练家挑战 · ${who} · ${c}`, btShinyBoss: '异色',
      btHere: '本章', btWayFrom: (c) => `从${c}打起`, btFighting: '这场对战正在进行，打完再应用', btStale: '有队员已不能上场，请重新计算', btMoved: '游戏里的队伍已换过，请重新计算',
      btCapLv: (lv) => `等级上限 Lv.${lv}`, btCap: (lv) => `上限 Lv.${lv}`, btFoeTeam: '对手', btLvNow: '现在的等级', btTrained: (lv) => `练到 Lv.${lv}`, btEvolved: (a, b) => `${a}（练成${b}）`,
      btCatchHead: '推荐捕捉', btCatchNone: '路上能抓到的都提不高胜率', btGain: (p) => `+${p}%`,
      btCatchRate: (p) => `捕获率 ${p}%`,
      btGiftHead: (at) => `礼物选择 · ${at}`, btPlanCut: '时间用完，还有几只没算。',
      btCutKind: '同种宝可梦只能带一只', btCutApart: (s) => `不能和${s}同队`, btCutLegend: '精英战和精英联盟只能带一只传说宝可梦', btCutMega: '每队只能带一只超级进化', btCutHere: '不能在这里出战',
      btCutNote: (s, why) => `${s}不会出战：${why}`, btAtOpen: '区域现在关闭，按开放时计算', btShut: '一个月内不开放，算不出来',
      btRaids: '活动', btBloc: '宝可方块首领', btCandy: '糖果工厂', btPlayed: '今天已打过',
      btRunsToday: (i, n) => `今天已打 ${i} / ${n} 次`,
      btTastes: { atk: '辣', def: '酸', spa: '涩', spd: '苦', spe: '甜', all: '全部口味' },
      btCandySub: (type, best) => `今日 ${type}${best ? ` · 记录第 ${best} 层` : ''}`,
      btNoDay: '在游戏里打开一次「活动」页', btRunning: '糖果工厂这一局结束后再计算和应用',
      btStep: (lv, r) => (r ? `${r} 阶` : `Lv.${lv}`), btBar: (p) => `最后一条血打掉 ${p}%`,
      btFloor: (n) => `第 ${n} 层`, btFloors: (mean, top) => `平均到第 ${mean} 层，最远第 ${top} 层`,
      btTower: '对战塔', btTowerBest: (n) => `本周记录第 ${n} 层`, btTowerNone: '本周还没有记录', btTowerAt: (n) => `这一局在第 ${n} 层`,
      btTowerCont: '这一局', btTowerFresh: '重新开始', btTowerFrom: (floor, n) => `从第 ${floor} 层起，${n} 只能上场`,
      btTowerRuns: (n, mean, lo, hi) => `${n} 局：平均到第 ${mean} 层，最低第 ${lo} 层，最高第 ${hi} 层`, btTowerNo: '对战塔现在不能开始',
      btRaid: (r) => `${r}团体战`, btRaidTries: (n) => `今天挑战 ${n} 次`, btRaidPityReady: '已就绪', btRaidDone: '今天已抓到',
      btDraw: '今日抽签', btDrawSub: (n) => `${n} 场里抽 1 场`, btDrawTip: '每天从打败过联盟的地区里抽一场', btDrawn: '抽中', btDrawReroll: '还能重抽 1 次', btDrawRerolled: '今天已重抽',
      btRaidNoAllies: '在游戏里打开一次这场团体战',
      btRaidFriend: (s) => `好友 ${s}`, btRaidWon: (w, n, turns) => `${n} 场赢 ${w} 场，平均 ${turns} 回合打倒首领`, btRaidBusy: '正在打这场团体战，离开后再应用',
      btWbDay: (d, n) => `护盾第 ${d}/${n} 天`, btWbBoost: (x) => `×${x}`, btWbLeft: (n) => `今天剩 ${n} 次`, btWbCap: (left) => `还能抓 ${left}`,
      btWbCaught: (w) => `这一期已抓到 · 下一期 ${w}`, btWbOver: (w) => `捕获已结束 · 下一期 ${w}`, btWbGone: (w) => `护盾撑住了 · 下一期 ${w}`, btWbSoon: (w) => `${w} 开始`,
      btWbNoLeft: '今天的攻击已用完', btWbDmg: (n) => `伤害 ${n}`, btWbTip: (lo, hi, s) => `实际在 ${lo} 到 ${hi} 之间（游戏随机 ±10%）；这支队伍撑 ${s} 秒`,
      btWbGame: '游戏自选', btWbNext: (k) => `第 ${k} 次`, btWbTotal: (k, total) => `今天 ${k} 次合计伤害 ${total}`, btWbGameTotal: (n) => `全按游戏自选是 ${n}`,
      help: {
        route: '每格是一步，下面是步数。金框是目标，绿线是重玩点，星星是野生异色那一场，白框是当前这一步。',
        mons: '点一下设为目标，再点取消；绿点是还没抓到，变淡是已经有了。自动按目标重玩时，走过最后一个目标就重玩本章。',
        drops: '从开始挂这一章（或清零）起拿到的，按游戏自己的计数。商店买的道具和喂糖得到的经验不算。',
        auto: '重玩本章：满足所选条件后重开本章，重玩前多走的步数在设置里调。追捕队列：按队列顺序跨章节去抓宝可梦、拿超级石。',
        queue: '从上往下追，拖把手调整顺序，「排序」按地点重排。抓到一只，那一项就完成了。对战页「精英 ✦」那一行也能加入：队列换上胜率最高的队伍反复打，直到抓到异色。',
        berries: '按目标稀有度吃果子：队列追捕时，吃最能让目标出现的那颗。保持生效：点亮的果子快用完时再吃一颗。',
        roam: '打败地区冠军后出现，过一阵会换地方。加入队列就会去追。',
        dex: '已收录：得到过的种类，有其他形态（Mega 除外）也算，和游戏侧栏的图鉴数一致。已拥有：现在还留着的，有其他形态（Mega 除外）也算，和游戏图鉴页一致。\n缺的才能加入队列；靠升级进化得到的，会改为抓它的低阶。已有它的低阶、它自己野外又遇不到的，没有加入按钮，进化那只就行。赠送、化石、交换等只列出来。点一行看全部获取途径。\n勾选「形态」会把其他形态也列出来，但它们不单独计数；超级进化开放、卡洛斯解锁后，Mega 排在本体后面，和游戏图鉴一样。\n彩粉蝶每种花纹在图鉴里各占一格，勾选「形态」才全部列出，不勾时那一行是花园花纹。野生遇到和粉蝶蛹进化出的花纹看你所在的地区：遇到第一只彩粉蝶时设备的时区，每 30 天最多换一次；进化抽到已有的花纹时，改为本地区的下一种，都有了才暂停。其他花纹只能交换获得。',
        stones: '游戏里的每块超级石，上方切换普通/异色，可以搜索，并按地区、获得状态和获得途径筛选；地区按它的宝可梦算。拿到过的，名字后面有绿色的球；下面一行是怎么拿到，点一行看全部途径。\n还没拿到的，再下一行是这一种（普通或异色）在超级团体战和野生掉落各还要赢几场，括号里是团体战什么时候出现。团体战每章一场，不定时出现，每次一小时，有的还要特定天气；Boss 有时是异色，拿到普通石后就一直是异色；打赢异色 Boss 才掉异色石。连续赢了很多场都没掉，之后每赢一场掉率都会提高一点。胜场记在存档里，这一小时打不完，下次出现接着算。\n野生掉落或章节超级团体战给的，可以加入追捕页的队列；卡洛斯联盟前加入的，等打完联盟才开始。\n拿到了还没用掉的（筛选「待使用」），再下一行是谁能用它，按游戏自己的规则：同色（升过阶的也行），不在培育屋、地下大洞穴或交换中。有能超级进化的，写等级最高的那只；只是暂时不在，写它在哪里；已经有这只超级宝可梦（同色），这块就用不上；一只都没有，写还需要哪一只：普通石可以把它（或它的低阶）加入队列，但已有这种宝可梦时队列不会再抓；异色石按「设为目标」，把这只宝可梦设为异色页的目标。',
        shNext: '每场野生战斗都有编号，编号决定这一场是不是异色、球能不能抓住。战斗打到一半重开或换章，编号不算用掉。',
        shList: '亮星：异色。暗星：要标题旁那种果子生效才是异色。右边是这一场选定的宝可梦。',
        shTargets: '下一只异色快到时，排在前面的目标优先。下面还可以给某一场单独选一只。添加时打开搜索框右边的「形态」，也能搜到其他形态（比如洛托姆的各种形态）。',
        shOpts: '选定一只，这一场异色就只为它安排，之后再按目标来。\n「推荐」：异色目标、攻略推荐（奖牌上是攻略名次）、游戏标「稀有」的、野外很难遇到的（「难遇」：哪里都只占不到 5% 的遭遇，悬停看最多占多少）、特殊形态，和能超级进化的宝可梦（Mega 标志：悬停看能变成哪只超级宝可梦，要先进化的也写明）。已有异色的（标着「已有」，同一进化链的也算）排在没有的后面。\n没写条件的现在就能落到；带时段、天气或潮汐图标的，要等到那个时候。选定这样一只再打开「等条件再抓」，会先去联盟挂机，不用掉场次，到时再回来抓。\n「出现」后的百分比：这一场异色是这个形态的机会（每次重开重新抽）。列出的都抓得住。\n第二行开头的地区：这只异色计入哪个地区的异色图鉴（地区形态算它原本的物种）。金色是那里还没有它，抓到能多收一只；灰色是已经有了，或者不计入（传说、幻之宝可梦和交换任务的宝可梦）。悬停看那个地区收集了多少。\n果子图标：要先吃这种果子，灰色表示不会替你吃。樱子果、墨莓果、蕉香果、谜芝果改变出现哪只，不改变是不是异色；包里有的，才会列出吃了它才遇到的宝可梦。',
        eggs: '根据存档推算孵化器里的蛋、下一颗蛋和之后的蛋。之后的蛋用档位的颜色标出怎样才是异色，按现在的亲代和靛莓果就是异色的会显示成异色。每颗新蛋用掉一次靛莓果加成，所以「喂果」的蛋等它成为下一颗时喂 1 颗就够。',
        twEggs: '每颗蛋孵出哪只异色已经定好，按打开顺序列出。得到新的异色后可能会变。',
        slots: '数字是到下一次中奖还要转几次。绿色表示你的钱够转到那一次。卡片底部是钱够转几次 · 转完共得多少币；金框是其中币最多的倍率（悬停看转到第几次就停）。',
        pachi: '中间的洞留住弹珠时会给一件道具，第几颗给什么是定好的。金框是好奖品，「…」后面是更往后的好奖品。',
        push: '下一件奖品是什么、从哪里掉，由游戏的固定随机数定好，所以能列出接下来每一件和还要投多少枚。胡地进化石另算，每计满 3300 枚从正中间掉下。',
        ugToday: '派遣次数每天巴黎时间午夜恢复，每只宝可梦每天只能去一次。空闲栏位下面是现在的队伍派出后的结果。',
        ugFossil: '复活的化石是不是异色，由存档里的化石计数事先定好，所以能算出往后第几只是异色。',
        ugGeode: '晶洞开出哪颗宝石，由存档里这一档已开的数量事先定好，所以能列出接下来每一颗。宝石从你拥有的宝可梦的属性里抽，抓到新属性后可能会变。金框比晶洞高一档，蓝框还会掉超级进化石，绿框是手上的晶洞现在开就会得到的。',
        ugPlan: '用游戏自己的模拟（不存档）为每个栏位的下一条通道找出要派的队伍，同一只宝可梦不会派两次。灰色的现在派不出去，鼠标移上去看原因。\n层数和战利品是确切结果，前提是按编号顺序派，并用「应用」设好队伍顺序和出发层。',
        battle: '「计算」在存档副本上模拟这场对战，找出 PC 里胜率最高的队伍。「应用」像在游戏里选队一样换上它，道馆换的是主队伍。传说区域、精英和超级团体战还会试禁用招式（只留能让对手中毒、灼伤或麻痹的招式），明显更好、另测 120 场仍然更好才列出，胜率按那 120 场算。「应用禁用」换上队伍并设一次禁用，和在招式界面手动设一样；之后它们在所有对战里都不用这些招式，工具不会再自动改动，「还原禁用」改回原来的设置（之后手动改过的不动）。追捕队列换队时不设禁用。',
      },
    },
    en: {
      title: 'PokeCatch Tools', tabChapter: 'Chapter', tabHunt: 'Hunt', tabDex: 'Dex', tabShiny: 'Shiny', tabSlots: 'Casino', tabMine: 'Mining', tabBattle: 'Battles',
      aHelp: 'Help', aClose: 'Close', aResize: 'Resize', aRemove: 'Remove',
      indoor: 'Indoors', other: 'Needs another time or weather', uncaught: 'Not caught', unknown: 'Unavailable',
      last: (s, n) => `Last target at step ${s}, ${n} to go`, lastHere: 'This is the last target step',
      noneAhead: 'No targets ahead', noneChapter: 'No targets here at this time and weather',
      autoLabel: 'Auto', modes: { off: 'Off', replay: 'Replay chapter', chapter: 'After targets', items: 'After items', queue: 'Hunt queue' }, modeShiny: 'Shiny steering',
      modeTips: { chapter: 'Replay after passing the chapter’s last target', items: 'Replay after this run’s items; while the chapter has a special item (such as the Broken Tusks or the Adamant Orb), only its item steps count', steps: (n) => `Replay after step ${num(n)}`, queue: 'Hunt the queue in order, across chapters' },
      modeStepA: 'Step', modeStepB: '', stepNum: 'Replay after this step', setTitle: 'Settings', setLang: 'Language', extra: 'Extra steps before a replay', extraUnit: '',
      pause: 'Pause', resume: 'Resume', autoOff: 'Auto off', autoPaused: 'Paused', lastRun: (m) => `Last: ${m}`, offHere: 'catchable here',
      offNext: (n, what) => `Queue ${num(n)}${what ? ` · ${what}` : ''}`, nextHit: (n, s, d) => `${n} at step ${num(s)} · ${num(d)} to go`, shinyWatch: 'Waiting for the next shiny',
      setVer: 'Version', setAuthor: 'Original author', setStar: 'Star it on GitHub', updLatest: 'Up to date', updNotes: "What's new", updNow: 'Check now', updAsking: 'Checking…',
      secBerries: 'Berries', keepBerries: 'Keep on', renewLeft: (m) => `working, ${m} min left`, renewOff: 'not working now', renewHave: (n) => `${n} in the bag`,
      renewSoon: (b) => `eating another ${b} to keep it going`, keepStart: (b) => `eating a ${b}`, renewNone: (b) => `no ${b} left in the bag`, renewNoBag: (b) => `a ${b} is due; it goes in on the Adventure screen`, renewFailed: (b) => `eating a ${b} did not work; not trying again this time`,
      riskTitle: "The game's rules", riskText: 'Since v0.6.0, the game counts playing for you or reading draws in advance as cheating. This tool does both. Confirmed cheating resets your save; a repeat or a restored reset save means a permanent ban. Enabled automatic actions run only after you acknowledge these rules.', riskOk: 'Got it', setRisk: 'Game rules', riskShow: 'Risk note',
      updChip: (v) => `Update ${v}`, updGo: 'Update', updTip: (v, cur) => `Click to install ${v} (you have ${cur})`,
      updToast: (v) => `PokeCatch Tools ${v} is out: click "Update ${v}" at the top of the panel`, updUpToDate: (v) => `Up to date: ${v}`, updFail: 'Could not check for updates; try again later',
      willReplay: (s) => `This run replays after step ${s}`, itemNext: (s, d) => `Next item step ${num(s)} · ${num(d)} to go`, replayIn: (d) => `Replays in ${num(d)} steps`,
      special: 'Not tracked in events, leagues, the tower or legendary zones',
      loading: 'Waiting for the game…', noHook: 'Could not attach to the game. Reload the page.', paused: 'Several runs in a row had no targets, so auto replay is paused',
      tabLost: 'The game is open in another tab, where the tools now run; changes made here are not saved',
      gamePaused: 'Game paused; automatic moves wait until it resumes',
      backTo: (place) => `Going back to ${place}, where you were`,
      caught: 'Caught', monSet: 'Click to target', monUnset: 'Click to drop the target', replayAt: 'Replay point',
      got: (n) => `Caught ${n}! Auto replay is off, the run carries on`,
      gotPick: (n) => `Caught ${n}!`,
      itemLast: (s, n) => `Last item step at step ${s}, ${n} to go`, itemHere: 'This is the last item step',
      itemNone: 'No item step on this run', itemDone: 'This run’s item steps are done', itemNoRoute: 'No route here has item steps, so it does not replay',
      itemPaused: (n) => `${n} runs in a row had no item step, so auto replay is paused`,
      itemWantNone: (x) => `No item step on this run can give ${x}`, itemWantPaused: (n, x) => `${n} runs in a row had no item step that can give ${x}, so auto replay is paused`, findHave: (x, n, need) => `${x} (${n}/${need} held)`, lootMay: (x) => `may give ${x}`, lootEgg: (x) => `${x} Egg`,
      types: { wild: 'Wild', static: 'Static', trainer: 'Trainer', item: 'Item', heal: 'Heal', gym: 'Gym', berry: 'Berry tree', gift: 'Gift', riddle: 'Inscription' },
      qSearch: 'Search a Pokémon to queue', secQueue: 'Queue', qEmpty: 'The queue is empty', qCaught: 'Everything in the queue is caught or found', qToDex: 'Add from the Pokédex',
      qSort: 'Sort', qSortTip: 'Reorder the whole queue by place: your region and chapter first',
      qNow: (c) => `Catchable now · ${c}`, qActive: (c) => `Hunting · ${c}`,
      qNeed: (w, c) => `Needs ${w} · ${c}`, qNeedAt: (w, c, at) => `Needs ${w} · ${c} · from about ${at}`, qNotSoon: 'Not within the next 24 hours',
      qNowhere: 'Not in any unlocked chapter', qRegionLocked: (r) => `${r} is not open yet; hunted once you get there`, tomorrow: 'tomorrow',
      qRate: (n, b) => `about once every ${n} battles${b ? ', berries included' : ''}`,
      qHunting: (n, c) => `Hunting ${n} · ${c}`, qWaitFront: (n) => `Finishing this run first, then ${n}`,
      qEat: 'Eat a rarity berry for the target', qEatTip: (names) => `While the queue hunts, eats the rarity berry (${names}) that brings its target most often`,
      qEatSoon: (b, a, c) => `eating a ${b}: ${a} → ${c}`, qEatNever: 'never', qEatRenew: (b) => `eating another ${b} to keep it going`,
      qEatOn: (b, m) => `${b} working, ${m} min left`, qEatOut: (b, m) => `${b} working, ${m} min left; none left in the bag`, qEatNone: (b) => `a ${b} would bring the target more often; none in the bag`,
      qEatNoHelp: 'no berry brings the target more often here', qEatFailed: (b) => `eating a ${b} did not work; not trying again`, qEatWait: 'eats once in the hunted chapter', qEatSkip: 'berries do not change how this target comes',
      qIdle: (w) => `Nothing in the queue is catchable now, ${w}`, qIdleNext: (n, at, w) => `Nothing in the queue is catchable now, ${w}; ${n} from about ${at}`, qAllDone: (w) => `Queue done, ${w}`,
      qPushFront: 'pushing the newest chapter', qBackFront: 'heading back to the newest chapter', qStayLoop: 'staying in this chapter, which is set to loop',
      qCaptureOff: "The game's auto capture is off, so nothing gets caught", qGot: (n, k) => `Caught ${n}! ${k} left in the queue`,
      qGotAll: (n, w) => `Caught ${n}! Queue done, ${w}`,
      qFarm: (n, c) => `Farming the ${n} · ${c}`, qFarmNow: (c) => `Drops now · ${c}`, qFarmActive: (c) => `Farming · ${c}`, qDropLeft: (n) => `${n} more wins`,
      qDropTip: (n, fam) => `${n} more wins against a wild ${fam} where and when it drops`, qDropLocked: 'Drops after the Kalos League',
      qTriesLeft: (n) => `${n} more tries`, qTriesTip: (n, g) => `Found ${n} tries from now, by the game's fixed rolls: each run started in that chapter is a try, at least ${g} battles apart`, qTryNow: (c) => `Can be tried now · ${c}`, qSpotGap: (n) => `next try in ${n} battles`,
      qSpotWaits: 'found; go get it', qSpotWaitsTip: (p) => `Found; it waits at ${p}`, qSpotTeam: (p, team) => `${p} · needs ${team} in your team`, qSpotLocked: 'Found after the Kalos League',
      qGotStone: (n, k) => `Got the ${n}! ${k} stones left`, qGotStoneAll: (n) => `Got the ${n}! Every stone in the queue is found`,
      stoneShinyName: (n) => `shiny ${n}`,
      raidMin: 'Queue min. win rate', raidMinTip: 'Before a Mega Raid or a legendary zone, the queue simulates the fight and skips it below this win rate',
      raidWait: (n) => `${n}: the Mega Raid is not in Battles yet; waiting`,
      raidSim: (n) => `${n}: working out the best team for its Mega Raid…`, raidSimWait: (n) => `${n}: waiting for the search under way in Battles`,
      raidGo: (n, p) => `${n}: the best team wins ${p}%; put in, heading to the Mega Raid`,
      raidWhy: (why, p, min) => ({ low: `the best team wins ${Math.round(p * 100)}%, under ${min}%`, sim: 'the search found nothing', team: 'the best team cannot go in', lost: 'too many losses' })[why] || '',
      raidAside: (n, why) => `${n}: ${why}; skipping this hour`,
      zoneSim: (n) => `${n}: one in the legendary zone’s team can’t go in; working out the best team that can…`, zoneSimBare: (n) => `${n}: the legendary zone has no team of its own, so your main team would go in; working out the best team…`,
      zoneTeamSet: (n, p) => `${n}: the best team that can go in wins ${p}%; put in as the legendary zone’s team`,
      zoneAside: (n, why) => `${n}: ${why}; skipping the legendary zone this hour`,
      raidIn: (w, list) => `Mega Raid · ${w} · the game repeats it · ${list}`, raidWins: (n, k) => `${n}: ${k} more wins`,
      raidOut: (n, k) => `Lost ${k} Mega Raid fights in a row for the ${n}; leaving for this hour`, raidLeave: (n) => `Nothing left to get from the ${n} Mega Raid; leaving`,
      raidShort: 'Mega Raid', raidOff: 'They come up once Mega Evolution is open and the Kalos League won', raidHere: (n, w) => `This chapter’s Mega Raid (${n}): ${w}`, listSep: ', ',
      raidNow: (at) => `Up now · until ${at}`, raidNext: (at) => `Next ${at}`, raidNone: 'Not in the next 24 hours', raidLocked: (c) => `Comes up once you reach ${c}`, raidGone: 'Over (shiny stone found)',
      raidFighting: 'Fighting', raidSkipped: (why) => `Skipped this hour: ${why}`, winsLeftK: (k, n) => `${k}: ${n} more wins`, triesLeftK: (k, n) => `${k}: ${n} more tries`, raidAt: (w, when) => `${w} (${when})`,
      stoneKind: { normal: 'Normal', shiny: 'Shiny' },
      dexAdd: 'Queue', dexIn: 'Queued', cardAdd: 'Add to queue', cardIn: 'In queue',
      dexScope: 'Pokédex scope', dexNational: 'National', dexCurrent: 'Current region', dexOpen: 'Opened regions', dexLocked: 'not open', dexFilter: 'Status',
      dexAll: 'All statuses', dexMissing: 'Missing', dexHeld: 'Owned', dexLost: 'No longer owned', dexNever: 'Never registered', dexApart: 'In your other PC', dexOtherForm: 'Owned in another form',
      dexForms: 'Forms', dexFormsTip: 'List other forms too', dexSearch: 'Name or number', dexFilters: 'Filter',
      dexReg: 'Registered', dexRegHeld: 'Registered · owned', dexHeldN: (n) => `${n} owned`, dexListed: (n) => `${n} listed`, dexMons: 'Pokémon', dexStones: 'Mega Stones',
      stoneGot: 'Found', stoneShiny: 'Shiny stone found', stoneNoWay: 'No known way yet', stoneWay: 'Way to get it', stoneNone: 'No Mega Stone matches',
      stoneMissing: 'Not found', stoneListed: (n) => `${n} listed`, stoneUnused: 'Unused', stoneCan: (n, lv) => `Can Mega Evolve: ${n} Lv.${lv}`, stoneHeldMega: (n) => `${n} owned already`,
      stoneAway: { daycare: (n) => `${n} is at the Daycare; taken back, it can Mega Evolve`, under: (n) => `${n} is out in the Underground; back, it can Mega Evolve`, trade: (n) => `${n} is in a trade; with it called off, it can Mega Evolve` },
      stoneNeed: (n, shiny) => `Needs a ${shiny ? 'shiny ' : ''}${n}`, stonePick: 'Target it', stonePicked: 'Targeted',
      stoneWays: { all: 'All ways', drop: 'Wild drops', spot: 'Item spots', raid: 'Mega Raids', story: 'Story', under: 'Underground', tower: 'Battle Tower', nurse: 'Daycare', push: 'Coin Pusher' },
      dexVia: (n, how, own) => `Evolves from ${n} (${how})${own ? ` · own ${own}` : ''}`,
      dexNone: 'Nothing in this scope matches', dexNoRoute: 'No regular source in opened chapters; check the game Pokédex for special methods',
      dexEvolve: (n) => `Evolves from ${n} (by hand)`,
      dexRoamDone: 'Roamer already caught; cannot hunt it again', dexWait: 'Waiting for conditions', qNoHunt: 'Never met in the wild', qEvolveHeld: (n) => `Evolve your ${n}`, dexBerryOff: (b) => `Not while ${b} works; back once it ends`,
      dexPrev: 'Previous', dexNext: 'Next', dexPage: (n, k) => `Page ${n}/${k}`, dexCard: 'Open the game’s Pokédex card',
      typeNames: { normal: 'Normal', fire: 'Fire', water: 'Water', grass: 'Grass', electric: 'Electric', ice: 'Ice', fighting: 'Fighting', poison: 'Poison', ground: 'Ground', flying: 'Flying', psychic: 'Psychic', bug: 'Bug', rock: 'Rock', ghost: 'Ghost', dragon: 'Dragon', dark: 'Dark', steel: 'Steel', fairy: 'Fairy' },
      megaNames: { M: 'Mega {name}', XY: 'Mega {name} {xy}', P: 'Primal {name}' },
      phenom: 'Phenomenon', rare: 'Rare', phKinds: { grass: 'Rustling grass', dust: 'Dust cloud', shadow: 'Passing shadow', ripple: 'Rippling water' },
      noPhenom: 'No wild phenomenon in this run can give a target', qPhenom: (k, c) => `Phenomenon · ${k} · ${c}`,
      secRoam: 'Roaming legendaries', roamNone: 'They appear after a region’s Champion', roamAllCaught: 'All caught',
      roamAt: (c, m) => `${c} · moves in about ${m} min`, roamMoving: 'Moving…', roamHere: 'Roaming',
      qRoamMoving: (n) => `${n} is moving; waiting for it to land`,
      roamAway: (n, c) => `${n} is in ${c} now`, roamNotRun: (n) => `${n} is not on this run`,
      atName: (n, s, k) => `${n} at step ${s}, ${k} to go`, hereName: (n) => `${n} is at this step`, replayAfter: (s) => `replays after step ${s}`,
      secMons: 'Pokémon here', nTargets: (n) => `${n} targeted`,
      pvTitle: 'Chapters ahead', pvGym: 'Gym', pvNew: 'New', pvGift: 'Gifts', pvStatic: 'Fixed', pvTrade: 'Trades', pvItems: 'Items', pvEggs: 'Eggs',
      pvEvery: (n) => `1 in ${n}`, pvPick: (n) => `pick 1 of ${n}`, pvTaken: 'taken', pvRandom: 'one at random', pvMore: (n) => `+${n} more`,
      drops: 'Drops', dropsReset: 'Reset', dropsNone: 'None yet',
      dropsTime: 'Time', dropsBattles: 'Battles', dropsCaught: 'Caught', dropsHatched: 'Hatched', dropsXp: 'EXP', dropsMoney: 'Money', dropsItems: 'Items',
      dropsRate: (n) => `${n}/h`, dropsShiny: (n) => `${n} shiny`,
      reqItem: (n, a, b) => `Needs ${n} ${a}/${b}`, reqFirst: (n) => `Catch ${n} first`, reqCaught: (a, b) => `Register the ${b} listed species first (${a} so far)`, reqAfter: 'Finish the story event before it first',
      zoneOpen: 'Open now', zoneForm: (n) => `${n} this week`, zoneSealed: 'Solve the wall inscription on the map first', zoneWait: 'This week’s form is registered; the next comes on Monday',
      zoneLost: 'Left after losing five runs in a row; adjust your team, then switch queue hunting off and on', dexZone: (z) => `Legendary zone · ${z}`,
      qZoneGo: (n, z) => `Heading to the legendary zone for ${n} · ${z}`, qZoneIn: (n, z) => `Legendary zone · ${z} · the game repeats it until ${n} is caught`,
      qZoneOut: (n) => `Lost five legendary zone runs in a row without a throw at ${n}; leaving`,
      qZoneRemoved: (n) => `${n} was removed from the queue; leaving the legendary zone`, zoneSpent: 'This form was already registered; the zone cannot offer it again',
      cxName: (n) => `shiny ${n}`, cxSim: (n) => `${n}: working out the best team for Elite ✦…`,
      cxTeamSet: (n, p) => `${n}: the best team for Elite ✦ wins ${p}%; put in as the legendary zone’s team`,
      cxBeatIn: (n, z) => `Elite ✦ · ${z} · beat ${n} once first; the game repeats a lost fight`,
      cxIn: (n, z, p, k) => `Elite ✦ · ${z} · the game repeats it until ${n} is caught · ${p}% a win · ${k} Balls thrown`,
      cxOut: (n, k) => `Lost ${k} Elite ✦ fights in a row for ${n}; leaving for this hour`,
      cxBeat: 'Elite ✦ · win it once first', cxTries: (p, k) => `Elite ✦ · ${p}% a win · ${k} Balls thrown`, cxOpens: (at) => `opens ${at}`,
      cxAdd: 'Add to the hunt queue: it puts in the best team and fights until the catch',
      zoneDrops: (names, n) => `${names || `${n} Pokémon`} in its team can’t go in now (not in your PC, or kept out of this region), and going in would drop them from the team for good`,
      zoneBare: 'The zone has no team of its own, so going in would send your main team', zoneDropsFix: '; the queue first works out the best team that can go in, and puts it in when it wins often enough', zoneDropsAside: (why) => `; ${why}, so not this hour`,
      howGift: (p) => `Story gift · ${p}`, howEgg: (p) => `Story egg · ${p}`, howFossil: (i, p) => `Revive the ${i} · ${p}`,
      howDrop: (p, c) => `Egg found on a route · ${p}${c ? ` · ${c}` : ''}`, howAfter: (b) => `after ${b}`, howEggs: (n) => `hatch ${n} eggs at the daycare`,
      howTrade: (p, n) => `Trade · ${p} · for your ${n}`, howCasino: (c, n) => `${c} · ${n} coins`,
      howLays: (n) => `Daycare: an egg laid by ${n}`, howFamily: (n) => `Daycare: an egg from the ${n} family`, howHatch: (n, w) => `Hatch a ${n} egg at the daycare · ${w} at the Day-Care Park when you tap to hatch`,
      howHoney: 'Honey trees · a different place each day', howDaily: 'Appears in a different place each day', howPlate: (p) => `Give an Arceus the ${p} from its page`,
      howHoneyIn: (w) => `Honey trees · a different place each day · in ${w}`,
      howBoss: 'World boss · every Friday', howUnique: 'Unique Pokémon from events or gifts only', howLater: (p) => `${p} · chapter not unlocked yet`,
      howOnce: 'Once only', howChoice: (n) => `Choose one of ${n}, once only`, howRandom: (n) => `One of ${n} at random, once only`, howDone: 'Already claimed or used; no repeat from this source',
      howGone: 'Your save marks this boss beaten, so it won\'t appear again', howNormalOnly: 'Normal stone only',
      howStarter: (n) => `With ${n} as your starter`, howBlocked: 'Not for your current starter', howLocked: 'Not unlocked yet',
      howMega: (n, s) => `Mega Evolve ${n} with the ${s}`, howMegaStory: (s, p) => `${s} · story · ${p}`, howMegaBoss: (s, p, n) => `${s} · story · ${p} · for beating ${n}`, howMegaUnder: (s) => `${s} · Supreme Geode in the Underground (after the Kalos League)`,
      howMegaRaid: (p, w, s) => `Mega Raid · ${p} · ${w ? `in ${w}` : 'any weather'} · the boss cannot be caught; it may leave the ${s} (after the Kalos League)`,
      howMegaTrainer: (p, w, who, mon, s, shiny, sure) => `Trainer challenge · ${p} · ${who} sends out ${shiny ? 'a shiny ' : ''}${mon}, which cannot be caught · beating it ${sure ? 'gives' : 'may give'} the ${shiny ? 'shiny ' : ''}${s} · ${w ? `in ${w}` : 'any weather, during some weather periods'} (after the Kalos League)`,
      howMegaDrop: (s, fam, at, w, p) => `${s} · ${p} % chance from a wild ${fam} beaten${at ? ` (${at})` : ''}${w ? `, ${w} only` : ''} (after the Kalos League)`,
      howMegaSpot: (s, p, team, w) => `${s} · item spot of ${p} · sometimes found with ${team} in your team${w ? `, ${w} only` : ''} (after the Kalos League)`, howMegaWaiting: (p) => `found; waiting at the item spot of ${p}`,
      howMegaRank: (s, n, r) => `${s} · Underground: raise a ${n} to rank ${r} (a shiny one gives the shiny stone; after the Kalos League)`,
      howMegaTower: (s, a, b, n) => `${s} · Battle Tower: reach floor ${a}, floor ${b} for the shiny one${n ? ` · best so far: floor ${n}` : ''} (after the Kalos League)`,
      howMegaNurse: (s, n, k, a, b) => `${s} · Daycare: hatch ${k} eggs while a ${n} stays there; until then it lays none of its own while a parent other than a Ditto is there (a shiny one counts apart) · ${a}/${k} · shiny ${b}/${k} (after the Kalos League)`,
      howMegaHatch: (s, n) => `${s} · Daycare: hatch a ${n} egg (a shiny one gives the shiny stone; after the Kalos League)`,
      howMegaPush: (s, n, k) => `${s} · Coin Pusher: every ${k} medals, one falls from the top middle slot; push it into a scoring bin (the one you lack first; with neither, 10% shiny) · ${n}/${k} dropped (after the Kalos League)`,
      howMegaLegend: (n, p) => `Legendary Mega Raid · Tuesdays after the Kalos League · while owning ${n}, its first step is the capture: each win has a ${p}% chance to catch it, and it is fought again on a miss; Elites I to V open once it is caught`, howWeek: 'this week’s boss',
      howChroma: 'Shiny: the ✦ tier after Elite V, then catch it in a raid (1 % per Ball, once)', howChromaMega: 'Shiny: caught at the end of its Legendary Mega Raid, after the last tier (once)',
      howChromaOf: (n) => `Shiny: once the shiny ${n} and this form are caught, catch it in its raid (1 % per Ball, once)`,
      howCells: (a, n, k) => `Zygarde Cells: once you own ${a}, a wild Pokémon beaten in Kalos sometimes leaves one · ${n}/${k}`,
      howVivHere: (n, p, tier) => `Pattern of your part of the world · drawn for ${p} of those met wild or evolved from ${n} (${tier})`, howVivAway: 'Pattern of another part of the world · by trade only', vivTiers: ['Common', 'Uncommon', 'Rare'],
      howVivLocal: (n, list) => `Patterns of your part of the world, met wild or evolved from ${n}: ${list}`, vivShare: (l, p) => `${l.join(', ')} ${p}${l.length > 1 ? ' each' : ''}`, vivBase: 'Meadow Pattern',
      howRaidForm: (n) => `Shiny raid (Event tab) · on a day ${n} is the boss`,
      howTrim: (like, hate) => `Furfrou’s trim follows its tastes · favorite flavor: ${like} · disliked flavor: ${hate}`,
      howSpiky: (a, p) => `Daycare: a Pichu egg laid by ${a} · ${p} % chance · one of each colour only; another hatches as XP`, howHorde: 'Always comes as a Horde (5 at once)', howFlip: 'then turn its card upside down',
      shNextLabel: 'Next wild shiny', shToGo: (k) => `${k} to go`, shOn: 'A shiny is on now', shNone: (k) => `No shiny in the next ${k} wild battles`,
      shEta: (s) => `Due in about ${s}`, shPace: (n) => `${n} battles an hour`,
      shHM: (h, m) => (h ? `${h} h ${m} min` : `${m} min`),
      shBerryOn: (b, m) => `${b} active, ${m} min left`,
      shBerryNow: 'eating one now covers it', shBerryAt: (n) => `eat one after battle ${n}`, shBerryLasts: 'the active one lasts', shBerryMiss: "can't be caught: not worth a berry",
      shOnlyBerry: (b) => `shiny only while a ${b} is active`, shBerryHave: (b, n) => `${b} ×${n}`,
      shOnlyIn: (regs) => `shiny only in ${regs.join(', ')}`, shWhenAway: (regs) => ` (shiny only in ${regs.join(', ')})`,
      shAwayFirst: (k, regs) => `An earlier one, ${k} to go, is shiny only in ${regs.join(', ')}`,
      shEatShort: 'Auto-eat', shEatLeft: (b, k) => `The active ${b} covers the next ${k} battles`, shEatTip: (b) => `Eat a ${b} when it's time: for a battle only the ${b} makes shiny, eats one at the time its row under Wild shinies ahead gives. Not while the active one lasts until then, nor for a shiny that can't be caught anywhere in reach, even with the capture berries in your bag.`,
      shEatAt: (b, n) => `eats a ${b} after battle ${num(n)}`, shEatLasts: (b, n) => `the active ${b} lasts until battle ${num(n)}`, shEatSoon: (b, n) => `eating a ${b} for battle ${num(n)}`,
      shEatNone: (b) => `no ${b} left`, shEatNoBag: () => 'eats on the Adventure screen', shEatFailed: (b, n) => `eating a ${b} for battle ${num(n)} did not work; not trying again for it`, shEatMiss: (b, n) => `battle ${num(n)}'s shiny can't be caught anywhere in reach: no ${b} eaten for it`,
      shAhead: 'wild battles to go', shNextUp: 'The next wild battle is shiny',
      shPlainNext: (k, b) => `Without a ${b}: ${k} to go`,
      shSeqLabel: 'Wild shinies ahead', shAbout: (s) => `in about ${s}`,
      shCatchBerry: (b) => `needs a ${b} first`, shCatchLack: (b) => `needs a ${b} first; none in the bag`, shCatchEat: (b) => `eats a ${b} in time`, shDrawEat: (b) => `eats a ${b} in time once picked`,
      shStepHere: (s, k) => (k > 0 ? `Step ${s}, ${k} steps away` : 'At this step'), shNotRun: 'Not on this run', shShiny: 'Shiny',
      shTargets: 'Shiny targets', shSearch: 'Search a Pokémon to target its shiny', shOwned: 'shiny owned', shHave: 'owned', shOwnedFam: (n) => `Shiny ${n} owned (same family: it evolves or breeds into this one)`, shAdd: 'Add',
      shAuto: 'Steer to shinies', shAutoTip: (a) => `Steer to shinies: when the next shiny is within ${a} wild battles, moves to a chapter where it lands on a target and restarts at the right moment (the game's auto capture must be on). When a berry is needed to catch it or make it appear, eats one in time. Turn on Wait for its time under a pick, and that shiny is kept for it alone, idling in a League until its time of day or weather. A shiny still ahead on this run, or in battle now, is played out before the hunt queue or any other automatic move goes on.`,
      shAutoPick: 'Pick for me', shAutoPickTip: (a) => `Pick for me: when the next shiny is within ${a} wild battles, has no pick and lands on no target, picks the top-ranked one in Worth it that can be caught (never one needing a Cheri, Bluk, Nanab or Enigma Berry). Change or cancel it anytime.`,
      shCanBe: 'What it can be', shCanBeNone: 'Nothing can be caught', shBattle: (n) => `Battle ${n}`, shNoCatch: "Can't be caught", shNoCatchTip: "Nothing steering can reach would catch this shiny now",
      shNoneWhy: (k) => ({ none: 'No chapter in reach makes it a shiny', late: 'Too close for a restart to reach', ball: 'The one ball misses, even with capture berries' })[k],
      shOptWorth: (k) => `Worth it ${k}`, shOptAll: (k) => `All ${k}`, shOptNoWorth: (k) => `No target or guide pick at this battle; All has ${k}`,
      shOptRec: (k, to) => `Guide rank ${k}${to ? `, evolves into ${to}` : ''}`,
      shOptMega: (to, m) => (to ? `Mega Evolves once evolved into ${to}: ${m}` : `Mega Evolves: ${m}`),
      shDexNew: (reg, n, all, need) => `Not yet in the ${reg} Shiny Pokédex: ${num(n)}/${num(all)} so far${need > 0 ? `; ${num(need)} more raise its bonus a step` : ''}`,
      shDexHave: (reg, n, all) => `Already in the ${reg} Shiny Pokédex: ${num(n)}/${num(all)}`,
      shDexNone: (reg) => `From ${reg}; counts in no Shiny Pokédex (legendaries, mythicals and trade-quest Pokémon don’t)`,
      shOptRare: 'Rare', shOptRareTip: (lack) => (lack ? 'A Pokémon the game ranks Rare, whose shiny you do not have yet' : 'A Pokémon the game ranks Rare, whose shiny you have; another one adds nothing to the Shiny Pokédex bonus'),
      shOptScarce: 'Scarce', shOptScarceTip: (p) => (p ? `Rarely met in the wild: ${p} of encounters at most` : 'Not in the wild tables; met only in special encounters'), shOptForm: 'Form', shOptFormTip: (n) => `A special form of ${n}`,
      shOptShare: (p) => `${p} chance`, shOptShareTip: (n) => `This battle here meets this evolution line, its stage drawn anew on each restart: the chance it shows as ${n}. The capture is fixed by the battle: met is caught (with a berry icon, after a capture berry)`,
      shMissDraw: (names) => `${names.join(', ')}: this battle is another Pokémon wherever it appears`, shMissRate: (names) => `${names.join(', ')}: this battle is no shiny in its region`,
      shMissRoam: (names) => `${names.join(', ')}: a roamer holds its chapters, so it cannot be steered there`, shMissNone: (names) => `${names.join(', ')}: no route gives it now`,
      shMissBall: (names) => `${names.join(', ')}: the one ball does not hold in this battle`, shMissLate: (names) => `${names.join(', ')}: this battle is too close to steer`,
      shMissLater: (names) => `${names.join(', ')}: this battle cannot be it now, only at the time of day or weather its row shows`, shPickWait: 'waits for its time', shClear: 'No weather', shLaterFrom: (a) => `from ${a}`, shLaterSpan: (a, b) => `${a}–${b}`,
      shFresh: (a, b) => (a === b ? `battle ${a} after a restart` : `battles ${a}–${b} after a restart`), shFreshNow: 'restart now',
      shFar: (n, k, then) => `Battle ${num(n)} is shiny, ${num(k)} to go; ${then}`, shFarBerry: (n, k, b, then) => `Battle ${num(n)} is shiny with a ${b}, ${num(k)} to go; ${then}`,
      shFarAt: (a) => `steering starts within ${a}`, shFarGo: (a, to) => `moving to ${to} within ${a}`, shFarPark: (a, place, at) => `idling in the ${place} within ${a} until ${at}`,
      shChoose: 'Pick', shUnchoose: 'Cancel', shChoiceOff: 'Takes effect with Steer to shinies on',
      shPicked: (n) => `Picked: ${n}`, shPickedAuto: (n) => `Picked for you: ${n}`,
      shPickDead: 'not catchable now', shPickDeadTip: 'Meanwhile steering goes for your targets; the pick takes over again once conditions allow, or pick another, or cancel',
      shPickParkTip: (a, place) => `With ${a} battles to go, steering idles in the ${place} (only trainers there, so no battles are used up) and comes back for it at the time its row shows; or pick another, or cancel`,
      shThisRun: (s) => `step ${s} of this run`, shMorePlaces: (k) => `+${k} more`, shGotPick: (n) => `Caught a shiny ${n}!`,
      shStay: (s, who) => `Step ${num(s)} of this run: ${who}`, shMove: (place, who) => `Restarting at ${place}: ${who}`,
      shDue: (s) => (s ? `Step ${num(s)} of this run is a shiny: the queue and the other automatic moves go on once its battle is over` : 'A shiny battle is on: the queue and the other automatic moves go on once it is over'),
      shGoWait: (place, who) => `Moving to ${place} to wait for the shiny: ${who}`, shWait: (k, j, who) => `${num(k)} battles to go; ${j ? `restarting when ${num(j)} remain` : 'restarting right before it'}: ${who}`, shKeep: "This run's wild battles are done; restarting the chapter to keep waiting",
      shParkGo: (place, at, who) => `${who} is in reach only from ${at}: idling in the ${place} meanwhile`, shParked: (k, place, at, who) => `Idling in the ${place}; at ${at}, on to ${who}: shiny in ${num(k)} battles`,
      shHold: 'Wait for its time', shHoldTip: (a) => `Keeps this shiny for the pick alone, caught once its time of day or weather comes. More than ${a} battles off, steering plays the chapter set under Battles at (Stay put leaves you be); within ${a}, while the pick cannot land, it idles in a League (only trainers there, so no battles are used up) and comes back for it then. Meanwhile the game loops only that chapter or League, and your loops come back after; with the tab hidden only the League loops, so no battles pass (the game works out a hidden tab's time itself, out of the script's reach).`,
      shIdleWild: 'Battles at', shIdleStay: 'Stay put', shIdleLeague: 'League to wait in', shFarming: (place, s) => `Playing battles at ${place}: ${s}`, shFarmGo: (place, who) => `Keeping the shiny for ${who}: off to ${place} to play battles`,
      shReroll: (n, place) => `This shiny is ${n}, not a target; restarting at ${place} to meet it again`, shHere: (n) => `A shiny ${n} is here; the game's capture takes over`,
      shNoWay: 'This shiny gives no catchable target in any unlocked chapter; the run carries on', shGaveUp: (k) => `Still missed after ${num(k)} restarts; leaving this shiny`,
      shGot: (n) => `Caught a shiny ${n}! Removed from the shiny targets`, shCapOff: "The game's auto capture is off, so a shiny would not be caught",
      shRecSrc: "Guide ranks come from the All Endgame ranking of the PokeCatch Online guide's shiny priority page (by EEEEEEEEdison)",
      shinyWild: 'Wild', shinyEggs: 'Eggs',
      slWallet: (m, c) => `${m} ₽ · ${c} coins`, slCost: (c) => `${c} ₽/spin`, slTabCost: (c) => `${c} ₽ × bet per spin`, slSpins: (n) => (n === 1 ? 'spin' : 'spins'), slSmall: 'Small', slAfford: (n, c) => `${n} ${n === '1' ? 'spin' : 'spins'}${c == null ? '' : ` · ${c} coins`}`, slAffordH: 'Afford', slPaysH: 'Pays',
      slBest: (k, c, w) => `Most coins for your money: stop at spin ${k} (its last win), ${c} ₽ for ${w} coins`,
      slPaysTip: (n, c, scan) => (scan ? `Your money affords ${n} spins; counting the first ${scan}, they pay at least ${c} coins` : `Your money affords ${n} spins; they pay ${c} coins in all`),
      csSlots: 'Slots', csPachi: 'Pachinko',
      pcWon: 'Prizes won', pcBalls: (n) => `${n} kept`, pcWonNone: 'Nothing won yet', pcNext: 'Next kept balls',
      pcAt: (n) => `${ordinal(n)} ball it keeps`, pcStone: 'Evolution stone',
      csPush: 'Coin Pusher', puLocked: 'The Coin Pusher opens once you beat the Kalos League.', puClosed: 'Open the Coin Pusher in the Game Corner',
      puLand: 'Landing', puExact: 'exact', puCal: 'calibrating', puRough: 'not exact', puRecover: 'recalibrating',
      puReload: 'Reload the page, then open the Coin Pusher, to make it exact', puAll: 'All time', puNow: 'This session', puBack: (n, c, p) => `${n} dropped · ${c} coins back (${p}%)`,
      puAuto: 'Auto drop', puAutoTip: 'Works out the odds, then pushes prizes on the table into a paying bin: goals first, then jackpots',
      puQty: 'Medals per round', puQtyTip: 'Press to change',
      puKeep: 'Keep coins', puKeepTip: 'No drop that would take your coins below this',
      puSync: 'Out of sync: reload the page, then open the Coin Pusher', puStopped: (why) => `Auto drop stopped: ${why}`, puAutoOdds: 'Dropping once the odds are worked out',
      puWhy: { keep: 'coins down to what you keep', closed: 'the Coin Pusher is not open', hidden: 'the page is in the background', rules: 'the rules are not acknowledged yet', lock: 'the game runs in another tab',
        gameauto: 'the game\'s own auto play is on', sync: 'the launcher position is out of sync', error: 'something went wrong', board: 'the Coin Pusher table is not on the page', miss: 'the medal never came to land on its spot', goal: 'every goal is won', goalOne: 'a goal is won; pushing the others' },
      puOnTable: 'Prizes on the table', puNoPrize: 'No prize on the table', puFate: { win: 'Sure to be won', lose: 'Lost', push: 'Being pushed', open: 'Not settled yet' },
      puNext: 'Prizes to come', puNextIn: (n) => `next in ${n} medals`, puTop: 'Jackpots', puNoTop: (n) => `none in the next ${n}`,
      puAt: (n, m) => `${ordinal(n)} · in ${m} medals`, puIn: (m) => `in ${m} medals`, puShiny: 'shiny',
      puGoal: 'Goal', puGoals: 'Goals', puGoalSet: 'Set as goal', puGoalClear: 'Clear goal', puGoalStop: 'Auto drop stops once it is won', puGoalsStop: 'Pushed in turn; Auto drop stops once all are won', puGoalNone: 'Not among the prizes to come',
      puOdds: 'Work out odds', puCalcing: 'Working out…', puOddsWait: 'Waiting for medals and bonuses to land…', puOddsSync: 'The launcher is out of sync', puStale: 'The table has changed; this estimate is out of date',
      puChance: (p) => `about ${p}% won`,
      puChanceIdle: (p) => `about ${p}% won unpushed`, puHopeless: 'about 0% won, left alone',
      puGem: (type, tier) => `${['Common', 'Uncommon', 'Rare', 'Legendary', 'Supreme'][tier] || ''} ${type} Gem`,
      eggNoSave: 'No save yet',
      eggInc: 'Incubator', eggIncEmpty: 'Incubator is empty', eggReady: 'Ready',
      eggNext: 'Next egg', eggNoParent: 'Nothing here can breed', eggFrom: (p) => `from ${p}`, eggBerry: (n) => `Belue ×2: ${n} left`, eggGifts: (n) => `${n} gift ${n === 1 ? 'egg' : 'eggs'} ahead`,
      eggByTier: 'Next shiny egg by tier', eggLater: (n) => `Next ${n} eggs`,
      eggTiers: ['Sure', 'Berry', 'Shiny parent', 'Both'],
      eggTierTips: ['Shiny whoever lays it', 'Shiny with a Belue Berry fed', 'Shiny only from a shiny parent', 'Shiny with a shiny parent and a Belue Berry'],
      eggShiny: 'Shiny', eggPending: 'Pending',
      eggHatched: (n) => `${n} hatched`,
      twEggs: 'Battle Tower eggs', twEggWaiting: 'Unopened', twEggAt: (f) => `At floor ${f} this week`,
      ugLocked: (b) => `Opens after the ${b}`, ugNoSave: 'Open the Underground in the game',
      ugToday: 'Today', ugLeft: (n, of) => `${n} of ${of} left`,
      ugBay: (b) => `Bay ${b}`, ugFree: 'Free', ugBack: 'Back, ready to collect', ugFloor: (f, of) => `floor ${f}/${of}`, ugIn: (d) => `back in ${d}`,
      ugThen: (x) => `then ${x}`, ugUnknownTheme: 'tunnel not drawn yet',
      ugPlan: 'Teams', ugCalc: 'Work it out', ugRecalc: 'Again', ugStop: 'Stop', ugCalcing: (p) => `Working it out ${p}%`,
      ugTeamsNone: 'Finds the team each bay sends',
      ugTeamsStale: 'A new day began since: work it out again.', ugPlanFail: 'Could not work it out; try again.',
      ugOutCandy: 'On a Candy Factory run: can go once it ends', ugOutUsed: 'Already went today', ugOutGone: 'No longer in your PC',
      ugNoneLeft: 'No expeditions left today.', ugNoTeam: 'Fewer than 3 Pokémon can go.', ugNoBay: 'No bay has drawn its next tunnel yet.',
      ugDeep: (f, exact) => (exact ? `floor ${f}` : `~floor ${f}`), ugDeepTip: (list) => (list.length ? `Estimate: the mean of ${list.length} simulated runs, from floor ${Math.min(...list)} to ${Math.max(...list)}` : 'Estimate'),
      ugAvgTip: (g) => `${g}: average count (estimate)`,
      ugSendTo: (b) => `${b}: send now`, ugStart: (f) => `from floor ${f}`,
      ugBackTo: (b) => `${b}: once back`,
      ugOrder: 'What to send', ugAny: 'any three the others leave', ugTwinTip: (lv, sum) => `Lv.${lv} · stat total ${sum}`,
      ugRest: 'best three left', ugShiny: ' (shiny)',
      ugNowTag: 'Now', ugBackTag: 'Once back', rankTip: (r) => `Rank ${r}`, monShiny: 'Shiny',
      ugApplyTip: "Puts these three in the bay's team with the start floor; it does not send them", ugApplyAway: 'Once the bay is back',
      ugFromPick: (n) => `Pick start floor ${n} on the Underground screen`, ugFromSoon: (n) => `Start floor ${n} is picked once you open the Underground screen`, ugApplyStale: 'One of this team has gone or left the PC: work it out again.',
      ugMore: (n) => `${n} more today: work it out again once a bay leaves`, ugReplan: 'A bay drew a new tunnel: work it out again',
      ugMoved: 'Sent out of order, so the results changed: work it out again', ugInOrder: 'Send in the numbered order for these results',
      ugNth: (i) => `Send ${ordinal(i)}`, ugExactTip: 'Exact result',
      ugIfNext: (f) => `If sent now: floor ${f}`, ugIfNextTip: 'What the current team gets if sent now',
      ugInParty: 'In party', ugBuddy: 'Buddy', ugInCandy: 'Candy run',
      ugLog: 'Mining record', ugLogNone: 'No record yet', ugLogDay: (d, today) => (today ? `${d} (today)` : d), ugRuns: (n) => `${n} ${n > 1 ? 'runs' : 'run'}`, ugLogPrev: 'Day before', ugLogNext: 'Day after',
      ugFloors: (fs, n) => `${n > 1 ? 'floors' : 'floor'} ${fs}`,
      ugStill: 'Still to come', ugGot: 'Bringing back',
      ugFossil: 'Fossils', ugFossilN: (n) => `${n} revived`, ugFossilNext: 'Next shiny', ugFossilAt: (k) => (k === 1 ? 'the next one' : `the ${ordinal(k)} from now`),
      ugGeodeNext: 'Next from geodes', ugGeodeHeld: (n) => `${n} held`,
      ugFossilOut: (n) => `among the ${n} the expeditions out bring back`,
      btLegends: 'Legends', btElite: 'Elite legends', btLeague: 'Elite leagues', btGyms: 'Next gyms', btMega: 'Mega Raids',
      btTabs: { raid: 'Events', zone: 'Legends', elite: 'Elite', mega: 'Mega', league: 'Leagues', gym: 'Next gyms' },
      btCalc: 'Work it out', btRecalc: 'Again', btStop: 'Stop', btApply: 'Apply', btNow: 'Current', btBest: 'Best',
      btWorking: (p) => `Playing it out ${p}%`, btWon: (w, n) => `Won ${w} of ${n}`, btWonSecs: (w, n, s) => `Won ${w} of ${n}; a win takes about ${s} s`,
      btSame: 'Best', btApplied: 'Applied', btNoWin: 'Can’t win', btAll: 'Work out all', btQueued: 'Queued',
      btAwayIn: (s, d) => `${s} out on an expedition, back in ${d}; Apply once collected`, btAwayBack: (s) => `${s} back from the expedition; Apply once collected`, btAwayTag: 'On an expedition',
      btNoMons: 'No Pokémon can fight here', btFail: 'Could not work it out; try again', btNone: 'No fight to work out right now',
      btUpdWait: 'Reload the game to work it out',
      btBanHead: 'Move bans', btBanWith: 'With', btBanWithout: 'Without', btBanKeep: (m) => `only ${m}`, btBanKeepSt: (m) => `status moves: only ${m}`,
      btBanSet: 'Apply bans', btBanUndo: 'Put back', btBanMine: 'Banned',
      btOpenNow: 'Open now', btSealed: 'Still sealed', btTier: (r) => `Elite ${r}`, btMcap: (p) => `Capture · ${p}% to catch per win`, btLeagueName: (r) => `${r} League`,
      btChroma: (catching, p) => (catching ? `Elite ✦ · ${p}% to catch per win` : 'Elite ✦'),
      btMegaWeek: 'Legendary Mega Raid of the week', btMch: (c) => `Mega Raid · ${c}`, btMchTrainer: (who, c) => `Trainer challenge · ${who} · ${c}`, btShinyBoss: 'shiny',
      btHere: 'This chapter', btWayFrom: (c) => `from ${c}`, btFighting: 'This fight is under way; apply once it is over', btStale: 'A team member can no longer fight; work it out again', btMoved: 'The team changed in the game; work it out again',
      btCapLv: (lv) => `Level cap ${lv}`, btCap: (lv) => `Cap Lv.${lv}`, btFoeTeam: 'Opponent', btLvNow: 'Levels now', btTrained: (lv) => `Trained to Lv.${lv}`, btEvolved: (a, b) => `${a} (as ${b})`,
      btCatchHead: 'Worth catching', btCatchNone: 'Nothing to catch on the way raises it', btGain: (p) => `+${p}%`,
      btCatchRate: (p) => `catch rate ${p}%`,
      btGiftHead: (at) => `Gift choice · ${at}`, btPlanCut: 'Out of time: a few options were not tried.',
      btCutKind: 'one of each kind', btCutApart: (s) => `not with ${s}`, btCutLegend: 'Elite fights take one legendary', btCutMega: 'one Mega per team', btCutHere: 'cannot fight here',
      btCutNote: (s, why) => `${s} will not fight: ${why}`, btAtOpen: 'Zone shut now; worked out as when it opens', btShut: 'Not open within a month; cannot be worked out',
      btRaids: 'Events', btBloc: 'Pokéblock boss', btCandy: 'Candy Factory', btPlayed: 'Done today',
      btRunsToday: (i, n) => `Played ${i} of ${n} today`,
      btTastes: { atk: 'Spicy', def: 'Sour', spa: 'Dry', spd: 'Bitter', spe: 'Sweet', all: 'All flavours' },
      btCandySub: (type, best) => `Today ${type}${best ? ` · record: floor ${best}` : ''}`,
      btNoDay: 'Open the Event page in the game once', btRunning: 'Work it out and apply once this Candy Factory run ends',
      btStep: (lv, r) => (r ? `Rank ${r}` : `Lv.${lv}`), btBar: (p) => `${p}% of its last bar`,
      btFloor: (n) => `Floor ${n}`, btFloors: (mean, top) => `floor ${mean} on average, ${top} at best`,
      btTower: 'Battle Tower', btTowerBest: (n) => `week's record: floor ${n}`, btTowerNone: 'No record this week', btTowerAt: (n) => `this run on floor ${n}`,
      btTowerCont: 'This run', btTowerFresh: 'Start over', btTowerFrom: (floor, n) => `from floor ${floor}, ${n} Pokémon able to fight`,
      btTowerRuns: (n, mean, lo, hi) => `${n} runs: floor ${mean} on average, ${lo} at worst, ${hi} at best`, btTowerNo: 'The Battle Tower can’t start now',
      btRaid: (r) => `${r} raid`, btRaidTries: (n) => `${n} ${n === 1 ? 'try' : 'tries'} today`, btRaidPityReady: 'ready', btRaidDone: 'Caught today',
      btDraw: 'Today’s draw', btDrawSub: (n) => `1 of ${n} raids`, btDrawTip: 'One raid a day, drawn from the regions whose League you have beaten', btDrawn: 'Drawn', btDrawReroll: '1 reroll left', btDrawRerolled: 'Rerolled today',
      btRaidNoAllies: 'Open this raid in the game once',
      btRaidFriend: (s) => `friend ${s}`, btRaidWon: (w, n, turns) => `Won ${w} of ${n}, the boss down in ${turns} turns on average`, btRaidBusy: 'This raid is under way; apply once you leave it',
      btWbDay: (d, n) => `shield day ${d}/${n}`, btWbBoost: (x) => `×${x}`, btWbLeft: (n) => `${n} left today`, btWbCap: (left) => `catchable for ${left}`,
      btWbCaught: (w) => `caught this edition · next edition ${w}`, btWbOver: (w) => `capture over · next edition ${w}`, btWbGone: (w) => `the shield held · next edition ${w}`, btWbSoon: (w) => `starts ${w}`,
      btWbNoLeft: 'No attacks left today', btWbDmg: (n) => `${n} damage`, btWbTip: (lo, hi, s) => `${lo} to ${hi} as the game rolls it (±10%); this team holds ${s} s`,
      btWbGame: 'Game’s pick', btWbNext: (k) => `Attack ${k}`, btWbTotal: (k, total) => `Today’s ${k} attacks: ${total} damage`, btWbGameTotal: (n) => `The game’s own picks: ${n}`,
      help: {
        route: 'Each cell is a step, numbered below. A gold frame is a target, the green line is the replay point, the star is the wild shiny battle and the white frame is where you are.',
        mons: 'Click to target a Pokémon, again to drop it; a green dot is not caught yet, faded means you have it. Replaying on targets, the chapter replays after the last one.',
        drops: 'What you’ve gained since this chapter started here (or since Reset), by the game’s own counters. Shop items and EXP from candies don’t count.',
        auto: 'Replay chapter restarts this chapter once the chosen condition is met; set the extra steps before a replay in Settings. Hunt queue works through the queue in order across chapters, Pokémon and Mega Stones alike.',
        queue: 'Hunted top to bottom; drag a handle to reorder, or Sort by place. Once one is caught, its entry is done. An Elite ✦ row on Battles can be queued too: the queue puts in the best team and fights until the shiny is caught.',
        berries: 'Rarity berry: while the queue hunts, eats the berry that brings its target most often. Keep on: lit berries get another before they run out.',
        roam: 'They appear after a region’s Champion is beaten and move every so often; queue one to chase it.',
        dex: 'Registered: species you have ever had, in any form but a Mega, as the game’s sidebar counts them. Owned: those you still keep, in any form but a Mega, as the game’s Pokédex counts them.\nOnly missing species can be queued; one you get by levelling up queues its lower form. One a lower form you hold evolves into, never met in the wild itself, has no Queue button: evolve that one. Gifts, fossils and trades are listed only. Click a row for every source.\nForms lists the other forms too, which never count as entries of their own; once Mega Evolution is open and Kalos unlocked, each Mega sits right after its species, as in the game’s Pokédex.\nEach Vivillon pattern has its own Pokédex entry; tick Forms to list them all, otherwise its row is the Meadow Pattern. The patterns met wild or evolved from Spewpa depend on your part of the world: your device’s time zone at your first Vivillon, which can change only once every 30 days. A Spewpa that draws a pattern you already own evolves into the next one of your part of the world, and waits only once you own them all. The others come by trade only.',
        stones: 'Every Mega Stone in the game, normal or shiny (the switch at the top), with a search and filters for region, status and way; the region is its Pokémon’s. A green ball after the name marks the ones found; the line below says how to get it, and a click on a row shows every way.\nFor one not found yet, the next line has the wins still to go for that kind in its Mega Raid and where wild Pokémon drop it, with when the raid comes up in brackets. There is one raid per chapter; it comes up now and then for an hour, some only in a given weather. Its boss is sometimes shiny, and always once the normal stone is found; only a shiny boss drops the shiny stone. After a long run of wins without the stone, each further win raises its chance a little. Wins are kept in your save: a raid not finished within its hour goes on from there the next time it comes up.\nOne that wild Pokémon drop or a chapter’s Mega Raid gives can be added to the Hunt tab’s queue; added before the Kalos League, it starts once the League is won.\nFor one found and not used yet (the Unused status), the next line says who can take it, by the game’s own rules: its colour, ranked or not, not at the Daycare, out in the Underground or in a trade. Of those that can Mega Evolve now, the highest level; else one only away for now, and where; with that Mega of that colour owned already, the stone has no use; with none at all, the one still needed: for a normal stone it (or its lower form) can be queued, though not while you hold that species, which the queue counts as done; for a shiny stone, Target it makes that Pokémon a target on the Shiny tab.',
        shNext: 'Every wild battle gets a number, and the number decides whether it is shiny and whether the ball holds. Leaving mid-battle doesn’t use the number up.',
        shList: 'Bright star: shiny. Dim star: shiny only with the berry named in the header working. On the right: the Pokémon picked for that battle.',
        shTargets: 'When a shiny is near, earlier targets go first. Below, you can also pick one for a single battle. To add another form (Rotom’s, say), turn on Forms beside the search.',
        shOpts: 'Pick one, and that shiny is steered for it alone; then your targets take over again.\nWorth it: your shiny targets, guide picks (the medal is the guide rank), Pokémon the game ranks Rare, those the wild rarely gives (Scarce: under 5% of encounters wherever met; hover it for the most), special forms, and those that Mega Evolve, as they are or once evolved (the Mega symbol: hover it for which Mega). Shinies you already own (marked owned, family included) come after those you don’t.\nA row with no condition can be landed now; one with a time, weather or tide icon needs that condition first. Pick one of those and turn on Wait for its time, and steering idles in a League meanwhile, using up no battles, then comes back for it.\nThe chance after the name: how likely the shiny shows as that form (redrawn on each restart). Every row listed is caught.\nThe region starting the second line: the Shiny Pokédex this shiny counts in (a regional form counts as its species). Gold while that Shiny Pokédex lacks it, so catching it adds one; grey once it has it, or when it counts in none (legendaries, mythicals and trade-quest Pokémon). Hover it for that region’s count.\nA berry icon means eat that berry first; greyed, it won’t be eaten for you. Cheri, Bluk, Nanab and Enigma Berries change which Pokémon appears, not whether it’s shiny; a Pokémon only one of them brings is listed while that berry is in your bag.',
        eggs: 'The eggs in the incubator, the next egg and those after it, worked out from your save. Those after it carry the colour of the tier that makes them shiny, and show shiny when the parents and Belue charges in place already do. Each new egg uses up one Belue charge, so for a Berry egg one berry fed once it is the next egg is enough.',
        twEggs: 'Each egg’s shiny is already decided; listed in the order you open them. A new shiny can change them.',
        slots: 'Numbers are spins until each win. Green: your money lasts that long. Each card ends with the spins your money affords · the coins they pay in all; gold marks the bet that pays the most (hover for the spin to stop at).',
        pachi: 'The middle hole sometimes keeps a ball and gives an item; what each kept ball gives is fixed. Gold marks a good prize; after the “…” come good prizes further on.',
        push: 'The game fixes ahead which prize comes next and where it falls, so each one to come and the medals until it are listed. Alakazite counts apart and falls from the middle every 3,300 medals.',
        ugToday: 'Expeditions refill at midnight Paris time; each Pokémon can go once a day. Under a free bay: what its current team gets if sent now.',
        ugFossil: 'Whether a revived fossil is shiny is fixed in advance by the fossil count in your save, so the next shiny is known.',
        ugGeode: 'Which gem a geode gives is fixed in advance by how many of that kind you have opened, so each one to come is listed. Gems are drawn from the types of the Pokémon you own, so a new type caught can change them. Gold: a tier above its geode; blue: a Mega Stone too; green: what the geodes you hold give now.',
        ugPlan: 'Uses the game’s own simulation (nothing saved) to find the team each bay sends to its next tunnel, no Pokémon going twice. Faded ones cannot go now: hover for why.\nFloors and loot are exact if you send in the numbered order, with Apply setting the team order and start floor.',
        battle: 'Work it out simulates the fight on a copy of your save and finds the best team in your PC. Apply puts it in as the game’s team picker does; for a gym, as your main team. For legend zones, Elite and Mega Raids it also tries banning moves (keeping only those that can poison, burn or paralyse the foe) and lists the bans when they clearly help and still do on 120 other runs, with the chances on those runs. Apply bans puts the team in and sets the bans once, as the game’s moves screen does; from then on those Pokémon leave the moves out of every fight, and the panel never changes them on its own. Put back gives them the bans they had (unless you changed them since). The hunt queue puts teams in without bans.',
      },
    },
  };

  // ---------- Settings ----------
  // A tab whose game another tab took over (TabLock.lost: the game's own notice is up, its saves stopped) leaves the
  // stored settings to that tab, which read them at its start and keeps them as it changes them
  const lockLost = () => { try { return NS?.TabLock?.lost === true; } catch { return false; } };
  const store = {
    get: (k, d) => { try { const v = localStorage.getItem('cc-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set: (k, v) => { if (lockLost()) return false; try { localStorage.setItem('cc-' + k, JSON.stringify(v)); return true; } catch { return false; } },
    del: (k) => { if (lockLost()) return; try { localStorage.removeItem('cc-' + k); } catch {} },
  };
  const RULES = '0.6.0';
  let rulesAccepted = store.get('riskOk', '') === RULES, showingRules = false;
  function acceptRules() {
    rulesAccepted = true;
    showingRules = false;
    store.set('riskOk', RULES);
    tick(true);
  }
  // Stored values reach timers and markup: anything malformed falls back to the default
  const oneOf = (v, list, d) => (list.includes(v) ? v : d);
  const clampExtra = (v, d) => { const n = Math.floor(+v); return Number.isFinite(n) ? Math.max(0, Math.min(20, n)) : d; };
  const clampStep = (v, d) => { const n = Math.floor(+v); return Number.isFinite(n) ? Math.max(1, Math.min(99, n)) : d; };
  const idList = (v) => (Array.isArray(v) ? v.map(Number).filter((n) => Number.isInteger(n) && n > 0) : []);
  // A queued Mega Stone (gem) keeps its Mega as its id; shiny marks the shiny stone; cx marks a legend zone's ✦ step,
  // its zone as its id. A species caught while queued (got, isDone) and one for either side of an expedition (any,
  // anyEntry) keep their marks
  const queueList = (v) => (Array.isArray(v) ? v.flatMap((e) => (e && typeof e === 'object'
    ? (Number.isInteger(+e.id) && +e.id > 0 && typeof e.reg === 'string' ? [{ id: +e.id, reg: e.reg, ...(typeof e.gem === 'string' && /^[\w-]{1,40}$/.test(e.gem) && { gem: e.gem, ...(e.shiny === true && { shiny: true }) }), ...(e.cx === true && { cx: true }), ...(e.got === true && { got: true }), ...(e.any === true && { any: true }) }] : [])
    : (Number.isInteger(+e) && +e > 0 ? [+e] : []))) : []);
  const gameLang = (() => { try { return localStorage.getItem('pokecatch.lang'); } catch { return null; } })();
  const defaultLang = /^zh/.test(gameLang || navigator.language) ? 'zh' : 'en';
  let lang = oneOf(store.get('lang', defaultLang), ['zh', 'en'], defaultLang);
  // Up to v4.3 roaming legendaries and eggs had tabs of their own; they live under the hunt and shiny tabs now
  const savedTab = store.get('tab', 'chapter');
  let tab = oneOf({ roam: 'queue', eggs: 'shiny' }[savedTab] || savedTab, ['chapter', 'queue', 'dex', 'shiny', 'slots', 'mine', 'battle'], 'chapter');
  let picks = new Set(idList(store.get('picks', [])));
  let queue = queueList(store.get('queue', []));
  // One automatic mode at a time (the mode bar). A saved pair from before it keeps the queue, then the item, then the
  // step switch
  let qauto = store.get('qauto', false) === true;
  let itemAuto = store.get('itemAuto', false) === true && !qauto;
  let stepAuto = store.get('stepAuto', false) === true && !qauto && !itemAuto;
  let auto = store.get('auto', false) === true && !qauto && !itemAuto && !stepAuto;
  const replayModes = ['chapter', 'items', 'steps'];
  // The replay condition last picked, for 重玩本章; and what Pause stopped, for Resume: the hunt mode and steering
  let replayMode = oneOf(store.get('replayMode', null), replayModes, itemAuto ? 'items' : stepAuto ? 'steps' : 'chapter');
  let lastMode = (() => {
    const v = store.get('lastMode', null), mode = oneOf(v?.mode, [...replayModes, 'queue'], null), shiny = v?.shiny === true;
    return mode || shiny ? { mode, shiny } : null;
  })();
  // The step a step replay restarts after, before the extra steps
  let stepAt = clampStep(store.get('stepAt', 7), 7);
  let extraMin = clampExtra(store.get('extraMin', 0), 0);
  let extraMax = clampExtra(store.get('extraMax', 2), 2);
  store.del('previewOpen');   // the encounter preview is gone
  let dropsOpen = store.get('dropsOpen', true) !== false;
  // The Pokédex view lives only in this page: the national Pokédex, every status
  let dexScope = 'national', dexFilter = 'all', dexQuery = '', dexForms = false, dexPage = 0, dexOpen = null;
  // Its Pokémon or its Mega Stones; the stones keep their own scope, status, way, search, page and row opened, also only
  // in this page
  let dexView = oneOf(store.get('dexView', 'mons'), ['mons', 'stones'], 'mons');
  let stoneScope = 'national', stoneFilter = 'all', stoneWay = 'all', stoneQuery = '', stonePage = 0, stoneOpen = null;
  // The stones listed: the normal ones or the shiny ones, each with its own count, status and button
  let stoneKind = oneOf(store.get('stoneKind', 'normal'), ['normal', 'shiny'], 'normal');
  // Queued Mega Stones are hunted by the queue in its order, as its Pokémon are; a chapter's Mega Raid is fought only by
  // a team its search gives at least raidMin percent of wins
  const clampPct = (v, d) => { const n = Math.round(+v); return Number.isFinite(n) ? Math.max(5, Math.min(95, n)) : d; };
  let raidMin = clampPct(store.get('raidMin', 30), 30);
  // Species whose wild shiny the landing steers to, and its switch
  let shinyPicks = new Set(idList(store.get('shinyPicks', [])));
  let shinyAuto = store.get('shinyAuto', false) === true;
  // Picks from what a shiny battle can be, one a battle, for the next few shinies: steering goes for a pick alone with
  // that shiny. id 0 is a pick you cancelled, which the automatic pick leaves alone; auto marks one it made; draws keeps
  // the draw berries a pick counts on (drawsOf drops any that is not one once the game's berry table is there, so a start
  // before the game's modules keeps them). The list shows the lines worth catching, or all of them, for the shiny chosen
  // above it. hold marks a pick of yours that waits for its time (holdFor). One battle keeps its first pick; the single
  // pick v3.7 saved is read as a list of one.
  const keyLike = (k) => typeof k === 'string' && /^[\w-]{1,40}$/.test(k);
  function choiceOf(v) {
    if (!v || !Number.isInteger(v.n) || v.n < 0 || !Number.isInteger(v.id) || v.id < 0 || typeof v.who !== 'string') return null;
    const draws = v.id > 0 && Array.isArray(v.draws) ? [...new Set(v.draws.filter(keyLike))] : [];
    return { n: v.n, id: v.id, who: v.who, ...(v.auto === true && { auto: true }), ...(draws.length && { draws }), ...(v.hold === true && v.id > 0 && v.auto !== true && { hold: true }) };
  }
  let shinyChoices = [store.get('shinyChoice', null)].flat().map(choiceOf).filter((c, i, all) => c && all.findIndex((x) => x && x.n === c.n && x.who === c.who) === i);
  let shinyAutoPick = store.get('shinyAutoPick', false) === true, shinyOptN = null, shinyOptPage = 0, shinyOptAll = store.get('shinyOptAll', false) === true;
  // The switch that eats a shiny berry for a battle only a berry makes shiny, its pending click, tries and state
  let berryAuto = store.get('berryAuto', false) === true, berryQueued = null, berryRun = { n: -1, tries: 0 }, berryState = null;
  let catchQueued = null, catchRun = { n: -1, tries: 0 }, catchState = null;   // the capture berry steering eats
  let drawQueued = null, drawRun = { n: -1, key: null, tries: 0 }, drawState = null;   // the draw berries a pick needs
  // The switch that has the queue eat the rare-family berry its target is met most with (huntTick), its pending click,
  // tries and state; and the berries the settings keep going (renewTick), theirs
  let huntBerry = store.get('huntBerry', false) === true, huntQueued = null, huntRun = { sig: '', tries: 0 }, huntState = null;
  let renewKeys = new Set([].concat(store.get('renew', [])).filter(keyLike)), renewQueued = null, renewRun = { sig: '', tries: 0 }, renewState = null;
  let casinoView = oneOf(store.get('casinoView', 'slots'), ['slots', 'pachi', 'push'], 'slots');
  // The coin pusher's automatic drops (off until you turn them on), the medals in each of their rounds (×N, cycled as on
  // the game's button), the coins they keep, and the prizes to win (the automatic drops stop once all are won;
  // cc-pushGoal held a single one before)
  const clampKeep = (v) => { const n = Math.floor(+v); return Number.isFinite(n) ? Math.max(0, Math.min(1e9, n)) : 0; };
  let pushAuto = store.get('pushAuto', false) === true, pushKeep = clampKeep(store.get('pushKeep', 0)), pushRound = store.get('pushQty', 10);
  let pushGoals = [...new Set([].concat(store.get('pushGoal', null) ?? []).filter((k) => typeof k === 'string' && k))];
  let shinyView = savedTab === 'eggs' ? 'eggs' : oneOf(store.get('shinyView', 'wild'), ['wild', 'eggs'], 'wild');
  // Up to v2.5.2 a roaming legendary had its own lock; normQueue turns a saved one into a queue entry
  let legacyRoamLock = store.get('roamLock', null);
  const T = () => TEXT[lang];
  const saveQueue = () => { cancelQueued(); emptyRuns = 0; queueEmpty = null; store.set('queue', queue); };

  // ---------- Game helpers ----------
  // The game's text in the game's language; tr gives it in the panel's when the two differ (panelText)
  const gameTr = (s) => { try { return NS._t ? NS._t(s) : s; } catch { return s; } };
  const tr = (s) => panelText(s) ?? gameTr(s);
  const CATCH_TYPES = new Set(['wild', 'static']);
  const ADV = () => NS?.Game?.S?.adv;
  const ownsGameLock = () => { try { return NS?.TabLock?.mine() === true; } catch { return false; } };
  const special = (adv) => !!(adv.event || adv.zone || adv.league || adv.tower);
  const onAdventure = () => NS.App?.current === 'adventure';
  const inDex = (id) => { try { return !!NS.Game.inDex(id); } catch { return false; } };
  // The game's Pokédex state of a species ('caught', 'lost', 'seen', 'unknown'): since v0.6.2 the best of its own and
  // its forms' but a Mega's
  const dexStateOf = (id) => { try { return NS.Game.dexState(id); } catch { return 'unknown'; } };
  // Whether a species was ever registered, itself or in a form but a Mega (Game.dexAny): how the game's sidebar counts
  // its Pokédex since v0.6.231
  const dexAnyOf = (id) => { try { return !!NS.Game.dexAny(id); } catch { return false; } };
  // The live Pokédex requires current ownership; regional capture records are historical and survive evolution.
  const regionOfCh = (ch) => { try { return NS.STORY.regionOf(ch)?.key || null; } catch { return null; } };
  const curRegion = () => regionOfCh(ADV().chapter);
  // Held where it can be used. Until a new region's league joins its PC to the one before (S.link), the game keeps the
  // Pokémon of the two sides apart, and its auto capture catches a species again on the side without one; so does the
  // queue. `where`: the region, or a function of the species giving it, read only during such an expedition. Without
  // one this is inDex. The sides are read again after 300 ms, as the game rereads its own collection.
  let sideHeld = { at: 0, sets: new Map() };
  function ownedIn(id, where = curRegion) {
    if (!inDex(id)) return false;
    try {
      const G = NS.Game;
      if (!G.S.link) return true;
      const reg = typeof where === 'function' ? where(id) : where, side = G.groupOf(reg);
      if (Date.now() - sideHeld.at > 300) sideHeld = { at: Date.now(), sets: new Map() };
      let ids = sideHeld.sets.get(side);
      if (!ids) sideHeld.sets.set(side, (ids = new Set(G.collection(reg).map((m) => m.id))));
      return ids.has(id);
    } catch { return true; }
  }
  const regionName = (reg) => tr(NS.STORY.REGIONS?.find((r) => r.key === reg)?.name || reg || '');
  // A region you can enter from the game's map: its first chapter unlocked and the region opened
  const regionOpen = (reg) => { if (reg === curRegion()) return true; try { return !!NS.STORY.regionUnlocked(reg, ADV()); } catch { return false; } };
  function frontierChapter() {
    let ch = Math.min(ADV().unlocked | 0, NS.STORY.CHAPTERS.length - 1);
    while (ch > 0 && !regionOpen(regionOfCh(ch))) ch--;
    return ch;
  }
  const regCaught = (id, reg) => { try { return !!NS.Game.S.dex?.[id]?.regs?.[reg]; } catch { return false; } };
  const caughtHere = (id) => ownedIn(id);
  // ---------- Berry buffs (game v0.6.1) ----------
  // The game keeps one buff per family in S.buffs[family] = { key, until, side }, working while `until` is ahead of its
  // clock, read here on the real clock, so draws made ahead on the game's clock (shinyLater) see those working now, and
  // drawBoosts tells which still work then. One eaten on the side an unfinished link leaves from (side "from") does
  // nothing in the region the link opened. A wild draw weighs a species by the berry of the rare family working: one with
  // `only` keeps that tier alone (Cheri: Common), one with `tier` multiplies that tier (Bluk: Uncommon, Nanab: Rare); and
  // by the Pokédex berry while the species is not registered in that region's Pokédex. Read only: nothing here eats or
  // changes a buff.
  function buffOn(family, reg) {
    try {
      const G = NS.Game, b = G.S.buffs?.[family], berry = b && NS.CONFIG?.BUFF_BERRIES?.[b.key];
      if (!berry || !(b.until > G.time())) return null;
      if (b.side === 'from' && G.S.link && G.homeKey(reg ?? curRegion()) === G.S.link.to) return null;
      return { key: b.key, berry };
    } catch { return null; }
  }
  const berryMult = (family, reg) => { const on = buffOn(family, reg); return on && +on.berry.mult > 1 ? +on.berry.mult : 1; };
  // Time left on a family's buff working in a region (0 when none works there)
  const berryLeft = (family, reg) => { try { return buffOn(family, reg) ? Math.max(0, NS.Game.S.buffs[family].until - NS.Game.time()) : 0; } catch { return 0; } };
  // Time left on a berry itself working in a region (0 when another of its family works there, or none does)
  const berryKeyLeft = (key, reg) => { const fam = NS.CONFIG?.BUFF_BERRIES?.[key]?.family; return fam && buffOn(fam, reg)?.key === key ? berryLeft(fam, reg) : 0; };
  const homeOf = (reg) => { try { return NS.Game.homeKey(reg) ?? reg; } catch { return reg; } };
  // A rare-family berry changes the draw even at ×1 (Cheri), so any one working counts
  const rareBerry = (reg) => buffOn('rare', reg);
  const berryOn = (reg) => !!rareBerry(reg) || berryMult('dex', reg) > 1;
  // The weight a rare-family berry (its BUFF_BERRIES entry) gives a species, by the species' tier
  function rareWeight(id, b) {
    if (!b) return 1;
    let tier = null;
    try { tier = NS.Game.tierOf(id)?.key ?? null; } catch {}
    return b.only ? (tier === b.only ? 1 : 0) : tier === b.tier ? +b.mult || 1 : 1;
  }
  // The game draws Vivillon as its base species and picks the pattern after the draw (FORMS.vivillonHere), so its berry
  // weight is the base species'
  const VIVILLON = 666;
  // Mega.check and Mega.hatched hard-code the species whose hatched egg gives its stone
  const KANGASKHAN = 115;
  // The Coin Pusher hard-codes its own Mega Stone prize: after every 3300 medals dropped (S.casino.push.mc) while that
  // stone is not found both ways and none is in play, it falls from the top middle slot
  const PUSH_MEGA = { gem: 'alakazite', every: 3300 };
  // The species with a female form (FORMS.LIST entries marked female) are drawn as the base species too; after the draw
  // a wild one is the female form on half of the battle numbers (FORMS.femaleHere, a fixed roll). Base id to female id.
  let femaleForms = null;
  const femaleOf = () => {
    if (!femaleForms) { femaleForms = new Map(); try { for (const f of NS.FORMS?.LIST || []) if (f?.female && Number.isInteger(f.base)) femaleForms.set(f.base, f.id); } catch {} }
    return femaleForms;
  };
  const drawBase = (id) => {
    try {
      const base = NS.FORMS?.baseOf?.(id);
      return base === VIVILLON ? VIVILLON : base != null && base !== id && femaleOf().get(base) === id ? base : id;
    } catch { return id; }
  };
  // The berry weight a species drawn in a region gets: the rare-family berry's for its tier, times the Pokédex berry's
  // while the species is not registered there. bm sets the two ({ rare: key or null, dex: multiplier }) for a draw at
  // another time or with berries eaten for it (drawBoosts); null takes those working now.
  function boostOf(id, reg, bm = null) {
    const base = drawBase(id), rare = bm ? (bm.rare && NS.CONFIG?.BUFF_BERRIES?.[bm.rare]) || null : rareBerry(reg)?.berry;
    return rareWeight(base, rare) * (regCaught(base, homeOf(reg)) ? 1 : bm ? bm.dex : berryMult('dex', reg));
  }
  // Since v0.6.22 the save keeps the part of the world Vivillon patterns come from (S.vivz): your device's time zone at
  // your first Vivillon, moved to the one it has by the first Vivillon drawn 30 days or more after the last move. Every
  // Vivillon the game draws, met wild or evolved, settles it first (FORMS.vivillonZone(true), a save write), so read()
  // runs on a copy of the save with it settled there: FORMS as the next draw sees them, the live save left as it is.
  // Already on a copy (a sandbox), read() runs as it is; a build without the setting writes nothing.
  function vivNext(read) {
    const G = NS.Game, F = NS.FORMS;
    if (!F?.vivillonZone || G.inSandbox?.()) return read();
    return G.sandbox({ ...G.S }, () => { F.vivillonZone(true); return read(); });
  }
  // [pattern id, tier] for each pattern the next Vivillon drawn can take (FORMS.vivillonPool), in the game's order
  function vivPool() {
    const F = NS.FORMS;
    try { return vivNext(() => (F?.vivillonPool?.() || []).map((id) => [id, Math.max(0, F.vivillonTier(id))])); } catch { return []; }
  }
  // The share of the Vivillon drawn that takes each of those patterns: its tier's odds (VIV_TIERS; the last tier takes
  // what is left) shared evenly within the tier. Other patterns only come by trade. Pattern id to share; empty while
  // the game has no patterns.
  const VIV_TIERS = [0.6, 0.3, 0.1], FEMALE_SHARE = 0.5;
  function vivShares(pool = vivPool()) {
    const out = new Map();
    if (!pool.length) return out;
    const last = Math.max(...pool.map(([, t]) => t));
    for (const [id, t] of pool) {
      const p = t < last ? VIV_TIERS[t] : 1 - VIV_TIERS.slice(0, last).reduce((s, x) => s + x, 0);
      out.set(id, p / pool.filter(([, x]) => x === t).length);
    }
    return out;
  }
  // A Vivillon entry split into those patterns by their shares; then a species with a female form split in half
  // between its two forms (FEMALE_SHARE: the game's fixed roll below one half).
  function vivillonSplit(pool) {
    const F = NS.FORMS, part = (e, id, k) => ({ ...e, id, pct: (+e.pct || 0) * k, ...(e.plain != null && { plain: e.plain * k }) });
    const females = F?.femaleHere ? femaleOf() : new Map(), byFemale = (list) => (females.size ? list.flatMap((e) => (females.has(e.id) ? [part(e, e.id, 1 - FEMALE_SHARE), part(e, females.get(e.id), FEMALE_SHARE)] : [e])) : list);
    const shares = pool.some((e) => drawBase(e.id) === VIVILLON) ? vivShares() : new Map();
    if (!shares.size) return byFemale(pool);
    return byFemale(pool.flatMap((e) => (drawBase(e.id) === VIVILLON ? [...shares].map(([id, k]) => part(e, id, k)) : [e])));
  }
  // zonePool's shares with the berries working in the chapter's region, or those bm sets (boostOf). The game weighs each
  // species it can draw by that species' boost, so every share that is on scales by its boost and the shares that are
  // on keep their total; shares that are off stay as the game reports them. A species the berry rules out (Cheri: all
  // but Common) is off only while it works: share 0, with its share without the berry (plain), the berry (held) and
  // when it ends on the game's clock (until), so it stays a source. A table it leaves nothing of is drawn as if no berry
  // worked, as in the game.
  function encounterPool(node, ch, bm = null) {
    const pool = NS.Adventure.zonePool(node, ch, true, null, true) || [], reg = regionOfCh(ch);
    if (bm ? !(bm.rare || bm.dex > 1) : !berryOn(reg)) return vivillonSplit(pool);
    let total = 0, sum = 0;
    const w = pool.map((e) => { if (!e.on) return 0; const p = +e.pct || 0, x = p * boostOf(e.id, reg, bm); total += p; sum += x; return x; });
    if (!(sum > 0)) return vivillonSplit(pool);
    const held = bm ? bm.rare : rareBerry(reg)?.key, until = gameNow() + berryLeft('rare', reg);
    return vivillonSplit(pool.flatMap((e, i) => (!e.on ? [e] : w[i] > 0 ? [{ ...e, pct: w[i] / sum * total }]
      : held && +e.pct > 0 ? [{ ...e, on: false, pct: 0, plain: +e.pct, held, until }] : [])));
  }
  const chapterName = (ch) => tr(NS.STORY.CHAPTERS[ch]?.name || '');
  // A chapter's name, with its region when that is not the one you are in
  const placeName = (ch) => { const reg = regionOfCh(ch); return reg && reg !== curRegion() ? `${regionName(reg)} · ${chapterName(ch)}` : chapterName(ch); };
  // An item's name: the panel language's pack names it by its id; else the game's name, put in the panel's language
  function itemName(k) {
    const shown = NS.ITEM_NAMES?.[k];
    if (panelOwn()) {
      const v = panelItems()?.[k];
      if (typeof v === 'string' && v) return v;
      const t = panelText(shown);
      if (t) return t;
    }
    return shown || k;
  }

  function poolOfNode(node, ch) {
    if (!node) return [];
    // A spirit battle ends in a gift, not a catch, and a Mega boss on the route (nocatch) only leaves its stone
    if (node.type === 'static') return node.id && !node.spirit && !node.nocatch ? [{ id: node.id, on: true }] : [];
    // A Mega Raid's boss (megaRaid, in its own zone) cannot be caught
    if (node.type !== 'wild' || node.megaRaid) return [];
    // A free roamer takes precedence over both the regular and phenomenon encounter pools.
    if (node.roamer && roamFree(node.roamer)) return [{ id: node.roamer, on: true }];
    let pool = [];
    try { pool = encounterPool(node, ch); } catch {}
    if (!node.phenom) return pool;
    // A wild phenomenon can also give its own species; which one is only drawn when the battle starts
    const extra = [...phenomSpecies(node.phenom, node.phenomW, weatherAt(node, ch)).keys()]
      .filter((id) => !pool.some((e) => e.on && e.id === id)).map((id) => ({ id, on: true, ph: node.phenom }));
    return [...pool, ...extra];
  }
  // Conditions a whole route step needs: day or night routes, and the cave room open only at low tide.
  // The game leaves such a step out of the runs it builds at other times.
  function stepNeeds(step) {
    const out = [];
    if (step.day || step.night) out.push(step.night ? 'night' : 'day');
    if (step.tide === 'low' || step.tide === 'high') out.push('tide-' + step.tide);
    return out;
  }
  // The conditions a step waits for now, or at time t
  const stepWhen = (step, t = null) => stepNeeds(step).filter((k) => !condAt(k, t));
  // Route steps that can hold an item step in a run built now. The game rolls one for each route marked with
  // items, at ITEM_EVENT_CHANCE per run, and puts a Mega Stone found earlier and still waiting on its route step
  // (Mega.SPOTS, kept in S.mega.wait) in every run; League chapters line up only trainers.
  function itemRoutes(ch) {
    const chapter = NS.STORY.CHAPTERS[ch];
    if (!chapter || chapter.league) return [];
    const gems = gemSteps(ch);
    return (chapter.steps || []).filter((s) => s.kind === 'route' && (s.item || gems.has(s.name)) && !stepWhen(s).length);
  }
  // Names of a chapter's route steps where a Mega Stone waits to be picked up. Read off the save, since the game's
  // Mega.waitingAt also files a stone just found (S.mega.spot) into S.mega.wait; that one counts here too.
  function gemSteps(ch) {
    const out = new Set();
    try {
      const m = NS.Game.S.mega, reg = regionOfCh(ch);
      const wait = new Set([...(m?.wait && typeof m.wait === 'object' && !Array.isArray(m.wait) ? Object.keys(m.wait) : []), ...(m?.spot?.key ? [m.spot.key] : [])]);
      if (!wait.size) return out;
      for (const s of NS.Mega?.SPOTS || []) {
        const i = String(s.at).indexOf(':');
        if (wait.has(s.gem) && s.at.slice(0, i) === reg) out.add(s.at.slice(i + 1));
      }
    } catch {}
    return out;
  }
  // Each entry keeps what its step needs (need: all of it) and its own conditions (any: one is enough;
  // null when it is off for a reason the clock does not change; a berry that rules it out ends on the clock, at until),
  // for the forecast. The node carries its chapter, as a built run's does, so a roamer's or a Mega Raid's weather
  // (MegaChapters.weatherAt) reads the right chapter.
  function stepPool(ch, steps, i, bm = null) {
    try {
      const pool = encounterPool({ ...steps[i], ch, lv: steps[i].lv || NS.STORY.routeBand(ch, i, steps.length) }, ch, bm);
      const need = stepNeeds(steps[i]), when = need.filter((k) => !condAt(k));
      return pool.map((e) => {
        const any = e.when?.length ? e.when : e.on || e.held ? [] : null;
        return when.length ? { ...e, on: false, when: [...new Set([...when, ...(e.when || [])])], need, any } : { ...e, need, any };
      });
    } catch { return []; }
  }
  // A fixed encounter on a chapter's path (Snorlax, Rotom and its appliance forms, Spiritomb, Axew…). A run built now
  // holds it when all of the game's checks pass: no catch through it yet (once), the unlock it waits for, the items it
  // costs (spent only on a catch), the species it wants registered first, the time of day, its weather and a chance per
  // run. Like the game's Pokédex, a spirit battle (it ends in a gift) and a shiny one-off are not sources, nor is a Mega
  // boss on the route (nocatch: it only leaves its stone), though it stays a battle of the run.
  // need/any are clock conditions as for route steps; req lists what the clock does not change.
  function staticSource(ch, step) {
    const adv = ADV(), dex = NS.Game.S.dex || {};
    if (step?.kind !== 'static' || step.spirit || step.shiny || step.nocatch || !Number.isInteger(step.id) || step.id <= 0 || (step.once && adv.gifts?.[step.once])) return null;
    const req = [];
    if (step.after && !adv.gifts?.[step.after]) req.push({ after: step.after });
    if (step.needs) {
      const need = +step.needN || 1;
      let have = 0;
      try { have = +NS.Game.withWallet(NS.Game.groupOf(regionOfCh(ch)), () => NS.Game.itemCount(step.needs)) || 0; } catch {}
      if (have < need) req.push({ item: step.needs, have, need });
    }
    if (Array.isArray(step.caught)) {
      const have = step.caught.filter((id) => dex[id]).length;
      if (have < step.caught.length) req.push({ caught: step.caught, have, need: step.caught.length });
    }
    const need = step.night ? ['night'] : step.day ? ['day'] : [], any = Array.isArray(step.skies) ? step.skies : [];
    const when = need.filter((k) => !condAt(k));
    if (any.length && !any.includes(staticWeather(ch, step))) when.push(...any);
    const chance = +step.chance > 0 && +step.chance < 1 ? +step.chance : 1;
    return { id: step.id, on: !req.length && !when.length, when, need, any, req, chance };
  }
  // The weather the game checks it against: the encounter's own climate in its chapter
  function staticWeather(ch, step) {
    try { return NS.WEATHER.current({ name: step.name, bg: step.bg, fallback: step.fallback, scene: step.scene, indoor: step.indoor, climate: step.climate, habitat: step.habitat, loot: step.loot, ch }); } catch { return null; }
  }
  // The game checks these conditions when building a run, not when fighting its already placed encounters.
  // Keep this separate from the minute-cached generation sources: passing a node or replacing the run expires it.
  function runStatics(ch) {
    const adv = ADV(), out = [];
    if (special(adv) || adv.chapter !== ch) return out;
    let upto = 0;
    for (let i = adv.node | 0; i < (adv.nodes?.length || 0); i++) {
      const node = adv.nodes[i];
      if (CATCH_TYPES.has(node?.type) || node?.type === 'trainer' || node?.type === 'gym') upto++;
      if (node?.type === 'static' && !node.spirit && !node.shiny && !node.nocatch && Number.isInteger(node.id) && node.id > 0) out.push({ node, upto });
    }
    return out;
  }

  // Every species one chapter can give, with whether it shows up right now.
  // ph marks species only a phenomenon adds here (rare).
  function chapterSpecies(ch) {
    const steps = (NS.STORY.CHAPTERS[ch]?.steps || []).filter((s) => s.kind === 'route');
    const out = new Map();
    steps.forEach((step, i) => {
      if (step.wild === 0) return;
      for (const e of stepPool(ch, steps, i)) {
        const m = out.get(e.id) || { id: e.id, on: false, when: new Set() };
        if (e.on) m.on = true; else { (e.when || []).forEach((w) => m.when.add(w)); if (e.held) m.held = e.held; }
        out.set(e.id, m);
      }
    });
    steps.forEach((step) => {
      const kind = phenomKind(step, ch);
      if (!kind) return;
      const blocked = stepWhen(step);
      const add = (id, w) => {
        let m = out.get(id);
        if (m && m.on && !m.ph) return;   // a regular encounter here already gives it
        if (!m) out.set(id, (m = { id, on: false, when: new Set(), ph: kind }));
        if (w || blocked.length) { if (!m.on) { blocked.forEach((k) => m.when.add(k)); if (w) m.when.add(w); } return; }
        m.on = true; m.ph = kind;
      };
      // While the step itself is out, its weather extras wait for their weather too
      const now = blocked.length ? null : weatherAt(step, ch);
      for (const id of phenomSpecies(kind, step.phenom, now).keys()) add(id);
      for (const [w, pool] of Object.entries(step.phenom || {})) {
        if (w !== now) for (const [id, n] of Object.entries(pool || {})) if (n > 0) add(+id, w);
      }
    });
    // Fixed encounters whose unlocks, items and catches are done; chance marks one a run holds only sometimes
    for (const step of NS.STORY.CHAPTERS[ch]?.steps || []) {
      const st = staticSource(ch, step);
      if (!st || st.req.length) continue;
      let m = out.get(st.id);
      if (!m) out.set(st.id, (m = { id: st.id, on: false, when: new Set(), st: true, chance: st.chance }));
      if (st.on) { m.on = true; m.ph = undefined; } else st.when.forEach((w) => m.when.add(w));
    }
    for (const { node } of runStatics(ch)) {
      const m = out.get(node.id) || { id: node.id, when: new Set(), st: true };
      m.on = true; m.ph = undefined; m.chance = 1;
      out.set(node.id, m);
    }
    return [...out.values()];
  }

  // Battles a run of this chapter has played by the end of each route step: its wild Pokémon and trainers, and one
  // for each trainer or gym step before it. A step the game leaves out now adds none. A fixed encounter, which a run
  // does not always hold, counts as one more battle for itself only.
  function battlesBy(ch) {
    const by = new Map();
    let n = 0;
    for (const s of NS.STORY.CHAPTERS[ch]?.steps || []) {
      if (s.kind === 'route') { if (!stepWhen(s).length) n += (+s.wild || 0) + (+s.trainers || 0); by.set(s, n); }
      else if (s.kind === 'trainer' || s.kind === 'gym') n++;
      else if (s.kind === 'static') by.set(s, n + 1);
    }
    return { by, total: n };
  }
  // Where each species can be caught in the unlocked chapters of one region, cached per minute: route steps, phenomena
  // and fixed encounters. A spot that is on keeps how often a run meets it (exp, expected encounters) and the battles
  // played by its last step (upto); one that is off keeps each step's conditions (occ) for the forecast, or what a fixed
  // encounter still waits for (req), and the same two for while it holds (offExp, offUpto), from the game's share for an
  // entry it leaves out (its share without the berry for one the rare-family berry rules out, held), for display. st
  // marks a spot only a fixed encounter gives, with its chance per run.
  let spotCache = { stamp: '', maps: new Map() };
  function sourceIndex(reg) {
    const adv = ADV();
    const unlocked = adv.unlocked | 0;
    let phase = '';
    try { phase = NS.DAYTIME.phase().key; } catch {}
    const stamp = [unlocked, adv.chapter, phase, Math.floor(Date.now() / 60000)].join('|');
    if (spotCache.stamp !== stamp) spotCache = { stamp, maps: new Map() };
    // Berry shares follow a berry starting or running out, and a Pokédex berry species getting registered
    const boost = (rareBerry(reg)?.key || '') + ':' + berryMult('dex', reg), home = homeOf(reg), known = spotCache.maps.get(reg);
    if (known && known.boost === boost && !known.unreg.some((id) => regCaught(id, home))) return known.map;
    const map = new Map();
    const CH = NS.STORY.CHAPTERS;
    for (let ch = 0; ch <= unlocked && ch < CH.length; ch++) {
      if (!CH[ch] || CH[ch].league || regionOfCh(ch) !== reg) continue;
      addChapterSpots(map, ch);
    }
    spotCache.maps.set(reg, { map, boost, unreg: berryMult('dex', reg) > 1 ? [...new Set([...map.keys()].map(drawBase))].filter((id) => !regCaught(id, home)) : [] });
    return map;
  }
  // One chapter's spots, as sourceIndex reckons them, added to a map of each species to its spots
  function addChapterSpots(map, ch) {
    const CH = NS.STORY.CHAPTERS;
    const steps = (CH[ch].steps || []).filter((s) => s.kind === 'route');
    const { by } = battlesBy(ch);
    const spotOf = (id, ph) => {
      const list = map.get(id) || [];
      let r = list.find((x) => x.ch === ch);
      if (!r) { r = { ch, on: false, exp: 0, upto: 0, offExp: 0, offUpto: 0, when: new Set(), occ: [], ph }; list.push(r); map.set(id, list); }
      return r;
    };
    steps.forEach((step, i) => {
      if (step.wild === 0) return;
      // A step the clock leaves out of runs now counts its own battles towards the rate it gives while it is in
      const offBy = (by.get(step) || 0) + (stepWhen(step).length ? (+step.wild || 0) + (+step.trainers || 0) : 0);
      for (const e of stepPool(ch, steps, i)) {
        const r = spotOf(e.id);
        if (e.on) { r.on = true; r.exp += (+step.wild || 0) * (+e.pct || 0); r.upto = Math.max(r.upto, by.get(step) || 0); }
        else {
          (e.when || []).forEach((w) => r.when.add(w)); r.occ.push({ step, need: e.need, any: e.any, ...(e.held && { until: e.until }) });
          if (e.held) r.held = e.held;
          r.offExp += (+step.wild || 0) * (+(e.plain ?? e.pct) || 0); r.offUpto = Math.max(r.offUpto, offBy);
        }
      }
    });
    // Phenomenon-only spots, used where no regular encounter gives the species
    steps.forEach((step) => {
      const kind = phenomKind(step, ch);
      if (!kind) return;
      const need = stepNeeds(step), blocked = need.filter((k) => !condAt(k));
      const offBy = (by.get(step) || 0) + (blocked.length ? (+step.wild || 0) + (+step.trainers || 0) : 0);
      const add = (id, share, w) => {
        const known = map.get(id)?.find((x) => x.ch === ch);
        if (known && known.on && !known.ph) return;
        const r = known || spotOf(id, kind);
        if (w || blocked.length) {
          if (!r.on) {
            blocked.forEach((k) => r.when.add(k)); if (w) r.when.add(w); r.occ.push({ step, need, any: w ? [w] : [] });
            if (share > 0) { r.offExp += phenomRun() * share; r.offUpto = Math.max(r.offUpto, offBy); }
          }
          return;
        }
        r.on = true; r.ph = kind;
        r.exp += phenomRun() * share;   // a rough share of one run, far below any regular spot
        r.upto = Math.max(r.upto, by.get(step) || 0);
      };
      const now = blocked.length ? null : weatherAt(step, ch);
      for (const [id, share] of phenomSpecies(kind, step.phenom, now)) add(id, share);
      for (const [w, pool] of Object.entries(step.phenom || {})) {
        if (w !== now) for (const [id, n] of Object.entries(pool || {})) if (n > 0 && /^\d+$/.test(id)) add(+id, 0, w);
      }
    });
    // Fixed encounters: one a run while their conditions hold, or the chance of one
    for (const step of CH[ch].steps || []) {
      const st = staticSource(ch, step);
      if (!st) continue;
      const known = map.get(st.id)?.find((x) => x.ch === ch);
      const r = known || Object.assign(spotOf(st.id), { st: step, chance: st.chance });
      if (st.on) { r.on = true; r.ph = undefined; r.exp += st.chance; r.upto = Math.max(r.upto, by.get(step) || 0); }
      else {
        r.offExp += st.chance; r.offUpto = Math.max(r.offUpto, by.get(step) || 0);
        if (st.req.length) r.req = st.req;
        else { st.when.forEach((w) => r.when.add(w)); r.occ.push({ step, need: st.need, any: st.any }); }
      }
    }
  }
  function spotIndex(reg) {
    const base = sourceIndex(reg), ch = ADV().chapter;
    if (regionOfCh(ch) !== reg) return base;
    const placed = runStatics(ch);
    if (!placed.length) return base;
    const map = new Map(base);
    for (const { node, upto } of placed) {
      const spots = map.get(node.id) || [], known = spots.find((s) => s.ch === ch);
      const live = { ...known, ch, on: true, exp: Math.max(1, known?.exp || 0), upto, when: new Set(), occ: [], st: node, chance: 1, ph: undefined, req: undefined };
      map.set(node.id, known ? spots.map((s) => s === known ? live : s) : [...spots, live]);
    }
    return map;
  }
  // One chapter's spots, reached or not, each species to its spot there, as the Pokédex reckons them; worked out again
  // when the clock's phase, the minute or the region's berries change
  let chSpotCache = new Map();
  function chapterSpots(ch) {
    const CH = NS.STORY.CHAPTERS, reg = regionOfCh(ch);
    if (!CH[ch] || CH[ch].league) return new Map();
    let phase = '';
    try { phase = NS.DAYTIME.phase().key; } catch {}
    const stamp = [phase, Math.floor(Date.now() / 60000), rareBerry(reg)?.key || '', berryMult('dex', reg)].join('|'), known = chSpotCache.get(ch);
    if (known?.stamp === stamp) return known.map;
    const all = new Map();
    addChapterSpots(all, ch);
    const map = new Map([...all].map(([id, list]) => [id, list[0]]));
    chSpotCache.set(ch, { stamp, map });
    return map;
  }
  // The chapter where the story first has each species wild or as a fixed encounter, up to a chapter; rebuilt once an
  // hour, like laterIndex
  let firstCache = { stamp: '', map: null };
  function firstSeenIndex(upto) {
    const stamp = upto + '|' + Math.floor(gameNow() / HOUR);
    if (firstCache.stamp === stamp) return firstCache.map;
    const map = new Map(), CH = NS.STORY.CHAPTERS, add = (id, ch) => { if (Number.isInteger(id) && id > 0 && !map.has(id)) map.set(id, ch); };
    for (let ch = 0; ch <= upto && ch < CH.length; ch++) {
      if (!CH[ch] || CH[ch].league) continue;
      const steps = (CH[ch].steps || []).filter((s) => s.kind === 'route');
      steps.forEach((s, i) => { if (s.wild !== 0) for (const e of stepPool(ch, steps, i)) add(e.id, ch); });
      for (const s of CH[ch].steps || []) if (s.kind === 'static' && !s.spirit && !s.shiny && !s.nocatch) add(s.id, ch);
    }
    firstCache = { stamp, map };
    return map;
  }
  // A chapter ahead, as the story tables lay it out: its gym (leader, badge, the leader's team and the level cap), the
  // species the story first has there (wild, each with its spot as the Pokédex reckons it; a phenomenon's alone left
  // out, as rare), its gifts (a choice of Pokémon or items; taken or not), fixed encounters, trades (a fossil revived, a
  // town's trade), items found and eggs. Shown, never acted on.
  // At most PREVIEW_NEW new species are drawn per chapter, the most often met first; the rest named on hover
  const PREVIEW_CHAPTERS = 3, PREVIEW_NEW = 10;
  const previewChapters = () => { const CH = NS.STORY.CHAPTERS || [], from = (ADV().unlocked | 0) + 1; return Array.from({ length: PREVIEW_CHAPTERS }, (_, i) => from + i).filter((ch) => CH[ch]); };
  function chapterPreview(ch) {
    const ST = NS.STORY, adv = ADV(), steps = ST.CHAPTERS[ch]?.steps || [], gym = steps.find((s) => s.kind === 'gym');
    const spots = chapterSpots(ch), first = firstSeenIndex((adv.unlocked | 0) + PREVIEW_CHAPTERS);
    let team = [];
    if (gym) { try { team = ST.gymTeam(ch, gym) || gym.team || []; } catch { team = gym.team || []; } }
    const out = { ch, gym: gym ? { leader: gym.leader || gym.name, badge: gym.badge || null, team, cap: btGymCap(ch) } : null, fresh: [], gifts: [], statics: [], trades: [], items: [], eggs: [] };
    for (const [id, s] of spots) if (!s.st && !s.ph && first.get(id) === ch) out.fresh.push({ id, spot: s });
    out.fresh.sort((a, b) => shownRate(b.spot) - shownRate(a.spot));
    for (const s of steps) {
      if (s.kind === 'gift' && s.gift) out.gifts.push({ s, choices: (s.gift.choices || []).filter(Number.isInteger), items: [...(s.gift.items || [])], taken: !!(s.gift.key && adv.gifts?.[s.gift.key]) });
      else if (s.kind === 'static' && !s.spirit && !s.shiny && !s.nocatch && Number.isInteger(s.id) && s.id > 0) out.statics.push({ id: s.id, s, spot: spots.get(s.id) || null });
      else if (s.kind === 'trade') for (const [item, id] of s.offers || []) out.trades.push({ item, id });
      else if (s.kind === 'heal') for (const [give, id] of ST.TOWN_TRADES?.[s.name] || []) { if (!out.trades.some((x) => x.give === give && x.id === id)) out.trades.push({ give, id }); }
      else if (s.kind === 'find' && s.item && !out.items.includes(s.item)) out.items.push(s.item);
      else if (s.kind === 'egg') out.eggs.push({ ids: [].concat(s.id).filter(Number.isInteger) });
      if (s.kind === 'route') for (const [key, e] of Object.entries(s.loot || {})) { const m = /^egg:(\d+)$/.exec(key); if (m && e) out.eggs.push({ ids: [+m[1]] }); }
    }
    return out;
  }

  function weatherAt(node, ch) {
    if (!node) return null;
    const step = (NS.STORY.CHAPTERS[ch]?.steps || []).find((s) => s.kind === 'route' && s.name === node.name);
    try {
      return NS.WEATHER.current({ ch, name: node.name, bg: node.bg, climate: step?.climate, indoor: step?.indoor, areas: node.areas });
    } catch { return null; }
  }
  const cond = (k) => { try { const c = NS.DAYTIME.cond(k); return { icon: c.icon, name: condName(k, c.name) }; } catch { return { icon: '', name: k }; } };
  const weatherInfo = (k) => { try { const i = NS.WEATHER.info(k); return { key: k, icon: i.icon, name: condName(k, i.name) }; } catch { return { key: k, ...cond(k) }; } };

  // ---------- Phenomena: rustling grass, dust clouds, passing shadows, rippling water ----------
  // Every node of a run is fixed when the run starts. In a phenomenon region, a step with wild Pokémon
  // may turn one of its wild nodes into a phenomenon (node.phenom); some of those are items instead.
  // The species is only drawn when the battle starts: the kind's own species, the step's weather extras,
  // or the step's usual Pokémon. Like the game's Pokédex, only the species a phenomenon adds are tracked.
  const PH_ICON = (k) => `assets/ui/phenom-${k}.svg`;
  const PH_EMPTY_RUNS = 100;   // runs without a matching phenomenon are common; pause only after this many
  const PHENOM = () => { try { return NS.CONFIG?.PHENOMENA || null; } catch { return null; } };
  function phenomKind(step, ch) {
    const P = PHENOM();
    if (!P || !step?.wild || !P.REGIONS?.includes(regionOfCh(ch))) return null;
    return Object.entries(P.KINDS || {}).find(([, v]) => v?.bg?.includes(step.bg))?.[0] || null;
  }
  // Species a phenomenon of this kind can add, with their share of its encounters
  function phenomSpecies(kind, extra, weather) {
    const P = PHENOM();
    const all = [...Object.entries(P?.KINDS?.[kind]?.pool || {}), ...Object.entries((weather && extra?.[weather]) || {})];
    const total = all.reduce((a, [, w]) => a + (+w || 0), 0) || 1;
    const out = new Map();
    for (const [k, w] of all) if (/^\d+$/.test(k) && +w > 0) out.set(+k, (out.get(+k) || 0) + w / total);
    return out;
  }
  // Average chance that one step's phenomenon is a wild one
  const phenomRun = () => { const P = PHENOM(); return P ? ((+P.CHANCE?.[0] || 0) + (+P.CHANCE?.[1] || 0)) / 2 * (1 - (+P.ITEM || 0)) : 0; };
  // Only the game's own phenomenon kinds become an icon path
  const phIcon = (k, cls = 'cc-phq') => (k && Object.hasOwn(PHENOM()?.KINDS || {}, k) ? `<img class="${cls}" src="${PH_ICON(k)}" alt="">` : '');
  // True when the targets catchable here right now only come from phenomena
  const onlyPhenom = (species, targets) => { const hit = species.filter((s) => s.on && targets.has(s.id)); return hit.length > 0 && hit.every((s) => s.ph); };
  // A run holds the targets catchable here now only by chance when all of them are such fixed encounters: the best chance
  const pickChance = (species, targets) => { const hit = species.filter((s) => s.on && targets.has(s.id)); return hit.length && hit.every((s) => s.chance < 1) ? Math.max(...hit.map((s) => s.chance)) : 1; };

  // ---------- Read-only encounter forecast (game v0.6.1) ----------
  // zonePool sorts and merges entries for display. A roll needs the original order and level ranges.
  // Never call nextWild, random, simulate, step or a save-mutating initialization method here.
  const previewInRegion = (id, ch) => (NS.FORMS?.baseOf(id) ?? id) <= (NS.STORY.regionOf(ch)?.dex?.[1] ?? 151);
  const previewInNode = (id, node) => !node.dex || (id >= node.dex[0] && id <= node.dex[1]);
  function previewChain(id, level, ch, item = false, limit = 3) {
    const chain = [id];
    while (chain.length < limit) {
      const evo = (NS.EVOLUTIONS[id] || []).find((e) => previewInRegion(e.to, ch) &&
        (e.level ? e.level <= level : item && level >= NS.CONFIG.TRAINER_ITEM_EVO_LEVEL));
      if (!evo) break;
      id = evo.to; chain.push(id);
    }
    return chain;
  }
  // The stage odds of an evolution line, weighed by the berries when boosted; like the game, a line the berries leave
  // nothing of (Cheri, no Common stage) keeps its plain odds
  function previewStages(id, level, ch, boosted = true, bm = null) {
    const chain = previewChain(id, level, ch), odds = NS.CONFIG.STAGE_ODDS;
    let entries = chain.map((id, i) => ({ id, p: odds[i] * (boosted ? previewBoost(id, ch, bm) : 1) }));
    let total = entries.reduce((n, e) => n + e.p, 0);
    if (!(total > 0)) { entries = chain.map((id, i) => ({ id, p: odds[i] })); total = entries.reduce((n, e) => n + e.p, 0); }
    return entries.map((e) => ({ id: e.id, p: e.p / total }));
  }
  // The berry weight a species drawn in the chapter's region gets, with the berries bm sets (those working now if null)
  const previewBoost = (id, ch, bm = null) => boostOf(id, regionOfCh(ch), bm);
  // Each table entry weighed by its line's berry weight; a table the berries leave nothing of is drawn plain, as in the
  // game
  function previewBoostPool(pool, ch, bm = null) {
    if (bm ? !(bm.rare || bm.dex > 1) : !berryOn(regionOfCh(ch))) return pool;
    const out = pool.map((e) => ({ ...e, w: e.w * previewStages(e.id, e.max, ch, false)
      .reduce((n, s) => n + s.p * previewBoost(s.id, ch, bm), 0) }));
    return out.some((e) => e.w > 0) ? out : pool;
  }
  function previewAreas(areas, ch, lv) {
    const pool = [], game = NS.Game, story = NS.STORY;
    for (const area of areas || []) {
      const entries = NS.ENCOUNTERS[area] || [], allStatic = entries.every((e) => /static/.test(e[4]));
      for (const [id, low, high, weight, method, when] of entries) {
        if ((/gift|static|npc-trade|pokeflute|squirt-bottle|roaming|honey-tree|pokemon-ranger|feebas-tile/.test(method) &&
          !/walk|surf|rod/.test(method) && !(allStatic && /static/.test(method))) || high >= 100) continue;
        let w = NS.DAYTIME ? NS.DAYTIME.weight(id, weight, when, area) : weight, max = high;
        if (!w) continue;
        if (/rod/.test(method) && !/walk|surf/.test(method)) { w *= .15; max = Math.min(max, low + 10); }
        else if (/surf/.test(method) && !/walk/.test(method)) w *= .5;
        else if (/headbutt|rock-smash/.test(method) && !/walk/.test(method)) w *= .25;
        if (!game.isLegend(id) && !game.DEX[id]?.baby) pool.push({ id, min: lv ? lv[0] : story.levelAt(ch, low), max: lv ? lv[1] : story.levelAt(ch, max), w });
      }
    }
    const rare = (areas || []).flatMap((a) => story.RARE_WILD[a] || []);
    if (pool.length && rare.length) {
      const total = pool.reduce((n, e) => n + e.w, 0), min = Math.min(...pool.map((e) => e.min)), max = Math.max(...pool.map((e) => e.max));
      for (const value of rare) {
        const e = typeof value === 'number' ? { id: value } : value;
        const id = lv ? previewChain(e.id, (lv[0] + lv[1]) / 2, ch, false, Infinity).at(-1) : e.id;
        const share = e.final != null && id !== e.id && !(NS.EVOLUTIONS[id] || []).length ? e.final : e.share ?? story.RARE_SHARE;
        pool.push({ id, min, max, w: total * share });
      }
    }
    const ids = new Set(pool.map((e) => e.id)), extra = [];
    for (const e of pool) {
      let id = e.id;
      while (game.PREVO[id] && !game.DEX[game.PREVO[id].from]?.baby) id = game.PREVO[id].from;
      if (id !== e.id && !ids.has(id) && !game.isLegend(id)) { ids.add(id); e.w /= 2; extra.push({ ...e, id }); }
    }
    return pool.concat(extra);
  }
  const previewExplicit = (node) => node.pool || (node.species && node.lv ? node.species.filter((id) => !NS.Game.DEX[id]?.baby)
    .map((id) => ({ id, min: node.lv[0], max: node.lv[1], w: 1 })) : null);
  function previewConditions(node) {
    const out = new Set(), day = NS.DAYTIME;
    if (!day || day.indoorNode(node)) return out;
    const phase = day.phase().key;
    out.add(phase === 'morning' ? 'day' : phase);
    const weather = NS.WEATHER?.current(node.special ? { ...node, bg: 'prairie', climate: null } : node);
    if (weather) out.add(weather);
    if (day.season) out.add(day.season().key);
    return out;
  }
  // The species met in a chapter's region up to it, which a conditional rule adds only once met: as the game works them
  // out, once a chapter for the page's life (its M), at the day phase of then
  const previewSeenAt = new Map();
  function previewSeen(ch) {
    let seen = previewSeenAt.get(ch);
    if (seen) return seen;
    const story = NS.STORY;
    seen = new Set();
    for (let c = Math.max(0, story.firstChapterOf(story.regionOf(ch)?.key || 'kanto')); c <= ch; c++) {
      for (const step of story.CHAPTERS[c]?.steps || []) for (const e of previewExplicit(step) || (step.areas ? previewAreas(step.areas, c, step.lv) : [])) seen.add(e.id);
    }
    previewSeenAt.set(ch, seen);
    return seen;
  }
  function previewConditional(pool, node, ch) {
    if (!NS.WEATHER || !pool.length) return pool;
    pool = pool.map((e) => ({ ...e, w: e.w * NS.WEATHER.encounterMult(node, e.id) }));
    if (!node.bg) return pool;
    const cfg = NS.CONFIG.CONDITIONAL_WILD, story = NS.STORY, game = NS.Game;
    const indoor = NS.DAYTIME.indoorNode(node), conditions = new Set([NS.DAYTIME.phase().key, NS.WEATHER.current(node)]);
    const dexMax = node.dex?.[1] ?? story.regionOf(ch)?.dex?.[1] ?? 151, seen = previewSeen(ch);
    const total = pool.reduce((n, e) => n + e.w, 0), min = Math.min(...pool.map((e) => e.min)), max = Math.max(...pool.map((e) => e.max));
    for (const rule of cfg.RULES) {
      if (rule.area || rule.place ? !(rule.area ? (node.areas || []).includes(rule.area) : node.name === rule.place) : indoor || rule.bg && rule.bg !== node.bg) continue;
      const on = rule.when.every((k) => conditions.has(k));
      if (on && rule.drop) pool = pool.map((e) => rule.drop.includes(e.id) ? { ...e, w: e.w * cfg.DROP } : e);
      for (const [base, share] of rule.add || []) {
        const id = rule.evolve ? previewChain(base, (min + max) / 2, ch, false, Infinity).at(-1) : base;
        if (id <= dexMax && !game.isLegend(id) && !game.DEX[id]?.baby && (rule.only || seen.has(id))) pool.push({ id, min, max, w: total * share * (on ? 1 : cfg.OFF) });
      }
    }
    return pool;
  }
  function previewPool(node, ch) {
    const key = NS.Adventure.habitatKey(node);
    // Habitat entries are unique numeric object keys: zonePool preserves their weights/ranges but sorts by probability.
    // All game habitats have eligible base entries on this verified build; restore numeric-key order for the draw.
    // zonePool shows Vivillon as a pattern; the table holds it as the base species, which the order goes by.
    if (NS.HABITATS?.[key]) {
      const pool = NS.Adventure.zonePool(node, ch, false, null, false, false).filter((e) => e.on && e.w > 0)
        .map((e) => (drawBase(e.id) === VIVILLON ? { ...e, id: VIVILLON } : e)).sort((a, b) => a.id - b.id);
      if (pool.length) return pool.filter((e) => previewInNode(e.id, node));
    }
    let pool;
    if (node.special && node.pool) {
      const conditions = previewConditions(node);
      pool = node.pool.filter((e) => !e.when || e.when.some((k) => conditions.has(k)));
    }
    if (!pool?.length) {
      const explicit = previewExplicit(node), areas = explicit ? null : previewAreas(node.areas, ch, node.lv);
      pool = explicit || areas.length ? previewConditional(explicit || areas, node, ch)
        : previewAreas(NS.STORY.CHAPTERS[ch].steps.flatMap((s) => s.areas || []), ch, NS.STORY.bandOf(ch));
    }
    return pool.filter((e) => previewInNode(e.id, node));
  }
  function previewDraw(pool, roll) {
    if (!pool.length) throw new Error('No encounter pool');
    let value = roll() * pool.reduce((n, e) => n + e.w, 0);
    for (const e of pool) if ((value -= e.w) <= 0) return { id: e.id, level: e.min + Math.floor(roll() * (e.max - e.min + 1)) };
    return { id: pool[0].id, level: pool[0].min };
  }
  // bm: the draw berries the battle meets (drawBoosts), those working now when null
  function previewWild(node, ch, number, bm = null) {
    const game = NS.Game, story = NS.STORY;
    let slot = 0;
    const roll = () => game.fixedRoll('wildsp', number, slot++);
    let encounter, local = false;
    if (node.phenom) {
      const pool = previewPool(node, ch), level = previewDraw(pool, roll).level;
      const weather = node.phenomW && NS.WEATHER?.current(node);
      const choices = [...Object.entries(NS.CONFIG.PHENOMENA.KINDS[node.phenom].pool), ...Object.entries(weather && node.phenomW[weather] || {})];
      let value = roll() * choices.reduce((n, [, w]) => n + w, 0), kind = choices[0][0];
      for (const [k, w] of choices) if ((value -= w) <= 0) { kind = k; break; }
      if (kind === 'local') { encounter = previewDraw(previewBoostPool(pool, ch, bm), roll); local = true; }
      else if (kind === 'evolved') {
        const ids = pool.map((e) => (NS.EVOLUTIONS[e.id] || []).find((v) => previewInRegion(v.to, ch) && !game.isLegend(v.to))?.to).filter(Boolean);
        encounter = ids.length ? { id: ids[Math.floor(roll() * ids.length)], level: Math.min(NS.CONFIG.MAX_LEVEL, level + (NS.CONFIG.WILD_EVOLVED_LEVELS || 0)) }
          : { id: +choices[0][0], level };
      } else encounter = { id: +kind, level };
    } else {
      const myth = story.regionOf(ch).mythical;
      encounter = myth && !node.event && !node.way && roll() < story.MEW_CHANCE
        ? { id: myth.id, level: story.levelAt(ch, myth.level), myth: true }
        : previewDraw(previewBoostPool(previewPool(node, ch), ch, bm), roll);
    }
    let entries = [{ id: encounter.id, p: 1 }];
    if (node.way) entries[0].id = previewChain(encounter.id, encounter.level, node.dexCh ?? ch, true, Infinity).at(-1);
    else if (!node.event && (!node.phenom || local)) entries = previewStages(encounter.id, encounter.level, ch, true, bm);
    // A drawn Vivillon then takes its pattern from the battle's number (FORMS.vivillonHere, a fixed roll, through
    // vivNext as the draw settles your part of the world first), and a species with a female form takes it on half of
    // the numbers (FORMS.femaleHere, another); never a mythical
    const pattern = (id) => {
      if (encounter.myth) return id;
      let out = id;
      try { if (out === VIVILLON && NS.FORMS?.vivillonHere) out = vivNext(() => NS.FORMS.vivillonHere(out, number)) ?? out; } catch {}
      try { if (NS.FORMS?.femaleHere) out = NS.FORMS.femaleHere(out, number) ?? out; } catch {}
      return out;
    };
    const merged = new Map();
    for (const e of entries) {
      let id = e.id;
      while (!previewInNode(id, node) && game.PREVO[id]) id = game.PREVO[id].from;
      id = pattern(id);
      merged.set(id, (merged.get(id) || 0) + e.p);
    }
    const cap = !encounter.myth && !node.event ? game.capFor({ reg: story.regionOf(ch)?.key }) : 0;
    const level = cap > 0 ? Math.min(encounter.level, cap) : encounter.level;
    return { kind: 'guess', level, entries: [...merged].map(([id, p]) => ({ id, p })) };
  }
  // The wild battles this run still numbers, in step order: the next number goes to the first wild node ahead whose
  // battle has not started; a free roamer's node and a Mega Raid's take none
  function numberedAhead(adv = ADV()) {
    const nodes = Array.isArray(adv?.nodes) ? adv.nodes : [], out = [];
    let n = wildNext();
    for (let i = Math.max(0, adv.node | 0); i < nodes.length; i++) {
      const node = nodes[i];
      if (node?.type !== 'wild' || node.megaRaid || (i === adv.node && adv.battle?.enemies?.[0]) || (!node.event && node.roamer && roamFree(node.roamer))) continue;
      out.push({ i, n: n++ });
    }
    return out;
  }

  // Extra steps to play after the last target, picked once per run
  const runExtra = new WeakMap();
  const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  function extraFor(nodes) {
    if (!runExtra.has(nodes)) runExtra.set(nodes, randInt(Math.min(extraMin, extraMax), Math.max(extraMin, extraMax)));
    return runExtra.get(nodes);
  }
  // A new extra range applies to the run in progress at once: its roll is redone and a pending replay recomputed
  function setExtra(min, max) {
    extraMin = clampExtra(min, 0); extraMax = clampExtra(max, 0);
    store.set('extraMin', extraMin); store.set('extraMax', extraMax);
    const adv = NS && ADV();
    if (adv && Array.isArray(adv.nodes)) runExtra.delete(adv.nodes);
    cancelQueued();
    tick(true);
  }
  // A new step applies to the run in progress at once, like a new extra range
  function setStepAt(v) {
    stepAt = clampStep(v, stepAt); store.set('stepAt', stepAt);
    cancelQueued();
    tick(true);
  }

  // The current run, measured against a set of targets: species, and a queued Mega Stone by its Mega's id, which a wild
  // battle where it can drop now (dropHere) hits
  function runInfo(targets) {
    const adv = ADV();
    const ch = adv.chapter;
    const nodes = Array.isArray(adv.nodes) ? adv.nodes : [];
    const cur = Math.max(0, adv.node | 0);
    const pools = nodes.map((n) => poolOfNode(n, ch));
    const drops = [...targets].flatMap((id) => { const d = dropOf(queueGem(id)); return d ? [[id, d]] : []; }), reg = regionOfCh(ch);
    const hits = pools.map((p, i) => [...p.filter((e) => e.on && targets.has(e.id)).map((e) => e.id), ...drops.filter(([, d]) => dropHere(d, nodes[i], reg, p)).map(([id]) => id)]);
    // A spot's stone (Mega.SPOTS): picked up at its item step while it waits; else played for until enough battles have
    // started since its last try that the next run built tries again (the whole run when it has fewer)
    for (const id of targets) {
      const gem = queueGem(id);
      if (!gem || !spotOf(gem)) continue;
      let at = -1;
      if (spotWaiting(gem) !== undefined) at = nodes.findIndex((n) => n?.type === 'item' && n.find?.gem === gem);
      else {
        let need = spotGap(gem);
        for (let i = cur + 1; i < nodes.length && need > 0; i++) if (BATTLE_NODES.has(nodes[i]?.type)) { need--; at = i; }
        if (need > 0) at = nodes.length - 1;
      }
      if (at >= 0) hits[at].push(id);
    }
    let last = -1;
    hits.forEach((h, i) => { if (h.length) last = i; });
    return { adv, ch, nodes, cur, pools, hits, last, extra: extraFor(nodes) };
  }
  // In a League, the steps of its other members' rooms, before and after the one you are in, as the game's own
  // timeline shows them: each room's Pokémon Center, the trainers the game has planned there (leaguePlan) and the member,
  // with the member's chapter (ch); and its first room's chapter, where a defeat sends the team
  function leagueRooms(adv) {
    let chs = null;
    try { chs = NS.STORY.leagueOf(adv.chapter); } catch {}
    if (!chs) return null;
    const plan = adv.leaguePlan || {};
    const room = (ch) => {
      const steps = NS.STORY.CHAPTERS[ch]?.steps || [], heal = steps.find((s) => s.kind === 'heal'), route = steps.find((s) => s.kind === 'route'), gym = steps.find((s) => s.kind === 'gym');
      return [...(heal ? [{ type: 'heal', name: heal.name }] : []), ...(plan[ch] || []).map((sprite) => ({ type: 'trainer', name: route?.name, sprite })), ...(gym ? [{ type: 'gym', name: gym.name, gym, ch }] : [])];
    };
    return { first: chs[0], before: chs.filter((c) => c < adv.chapter).flatMap(room), after: chs.filter((c) => c > adv.chapter).flatMap(room) };
  }
  // A run with no target at all replays right away; otherwise after the last target plus the extra steps, within the
  // run: one played to its end takes you on to the next chapter (unless the game's ↻ loop is on there), and back, so a
  // replay due past its last step comes as the run reaches that step instead, though never before the last target
  const replayAt = (r) => (r.last < 0 ? -1 : Math.max(r.last, Math.min(r.last + r.extra, r.nodes.length - 2)));
  // Runs in a row without a target before giving up for a while. A phenomenon is rare by nature; a fixed encounter that a
  // run holds only by chance gets enough runs that bad luck alone trips this 1% of the time.
  const emptyLimit = (phenomOnly, chance = 1) => (phenomOnly ? PH_EMPTY_RUNS : chance < 1 ? Math.max(5, Math.ceil(Math.log(0.01) / Math.log(1 - chance))) : 5);
  // A chapter's special items still to get from item steps, by the game's rules, each with its route step and the share
  // of runs built now that hold an item step able to give it (chance). A quest find (a route step's questFind: Axew's
  // Broken Tusks in Mistralton Cave) gets its own item step in a share p of the runs, while fewer than upTo are held and
  // what they lead to (until) is not found. A route's loot (the Deep Sea Tooth, the Adamant Orb, Manaphy's Egg…) is
  // rolled, once each, as one of its item steps is taken, while its conditions hold (lootOk); the route gets one in
  // ITEM_EVENT_CHANCE of the runs, in every run while a sure one waits.
  function itemWants(ch) {
    const adv = ADV() || {}, gifts = adv.gifts || {}, items = NS.Game.S?.items || {}, chance = +NS.CONFIG?.ITEM_EVENT_CHANCE || 0.7, out = [];
    for (const s of itemRoutes(ch)) {
      const q = s.questFind;
      if (q?.item && !gifts[q.until] && (+items[q.item] || 0) < (+q.upTo || 0)) out.push({ step: s.name, quest: q, chance: +q.p || 0 });
      const loot = s.item ? Object.entries(s.loot || {}).filter(([k, v]) => !gifts[k] && lootOk(k, v, s, ch)) : [];
      if (loot.length) out.push({ step: s.name, loot, chance: loot.some(([, v]) => v?.sure) ? 1 : chance });
    }
    return out;
  }
  // The team a run is built with, read off the save (Game.teamMons trims S.road as it reads it): the road team (a
  // League challenge's, a zone's or the main one), else the main team, by uid
  function teamUidsNow() {
    const S = NS.Game.S || {}, arr = (x) => (Array.isArray(x) ? x : []), had = new Set(arr(S.mons).map((m) => m?.uid));
    const road = arr(S.road).filter((u) => had.has(u));
    return road.length ? road : arr(S.team);
  }
  function teamIdsNow() {
    const mons = new Map((Array.isArray(NS.Game.S?.mons) ? NS.Game.S.mons : []).map((m) => [m?.uid, m]));
    return teamUidsNow().map((u) => mons.get(u)?.id);
  }
  // A loot's conditions as the game checks them when the item step is taken (Adventure's Ye), read off the save: held
  // (in the PC or team, the daycare or the Underground), on the road team, a badge, the step's weather, daytime, eggs
  // hatched since that badge, fewer than upTo held, what it leads to (until) not found. The game marks where the hatching
  // count starts (questFrom) on first asking it, so a loot not marked yet has none hatched.
  function lootOk(key, v, step, ch) {
    if (typeof v === 'number') return true;
    if (!v || typeof v !== 'object') return false;
    const S = NS.Game.S || {}, adv = ADV() || {}, arr = (x) => (Array.isArray(x) ? x : []);
    const held = (id) => [...arr(S.mons), ...arr(S.pension?.mons).map((x) => x?.mon), ...arr(S.under?.slots).flatMap((x) => arr(x?.mons))].some((m) => m?.id === id);
    const team = teamIdsNow();
    let night = false;
    try { night = NS.DAYTIME.phase().key === 'night'; } catch {}
    const from = adv.questFrom?.[key];
    return (!v.upTo || (+S.items?.[key] || 0) < v.upTo) && (!v.until || !adv.gifts?.[v.until])
      && (!v.owns || v.owns.every(held)) && (!v.badge || arr(adv.badges).includes(v.badge))
      && (!v.skies || v.skies.includes(weatherAt(step, ch))) && (!v.team || v.team.every((id) => team.includes(id)))
      && (!v.day || !night) && (!v.eggs || (from != null && (+S.stats?.hatched || 0) - from >= v.eggs));
  }
  // Item steps on the current run: route items, town events, one-time finds and item phenomena. Like a target, the last
  // one is followed by the extra steps before the replay. While the chapter has special items still to get (itemWants),
  // only the item steps that can give one count (wanted): a quest find's own, or one of the route's that rolls its loot
  // (named after the route); a run without one is a run without any (missing), replayed right away.
  function itemRun() {
    const adv = ADV(), nodes = Array.isArray(adv.nodes) ? adv.nodes : [], wants = itemWants(adv.chapter);
    const wanted = (n) => n?.type === 'item' && (!wants.length || wants.some((w) => (w.quest ? n.find?.item === w.quest.item : !n.find && n.name === w.step)));
    let last = -1;
    nodes.forEach((n, i) => { if (wanted(n)) last = i; });
    return { ch: adv.chapter, nodes, cur: Math.max(0, adv.node | 0), last, extra: extraFor(nodes), wants, wanted, missing: wants.length > 0 && last < 0 };
  }
  // The set item a step finds, a quest find's with how many of those it takes are held
  const findText = (f) => { const name = tr(itemName(f.item)); return f.upTo ? T().findHave(name, +NS.Game.S?.items?.[f.item] || 0, f.upTo) : name; };
  // A loot's name, an egg's after the species it holds (egg:ID), and with its chance on taking the item step
  const lootName = (k) => (String(k).startsWith('egg:') ? T().lootEgg(rawName(+String(k).slice(4))) : tr(itemName(k)));
  const lootText = ([k, v]) => `${lootName(k)} ${Math.round((typeof v === 'number' ? v : +v?.p || 0) * 1000) / 10}%`;
  // A chapter's special items still to get, by name: a quest find's with how many are held
  const wantText = (wants) => wants.flatMap((w) => (w.quest ? [findText(w.quest)] : w.loot.map(([k]) => lootName(k)))).join(' / ');

  // ---------- Queue planning ----------
  // Queue entries are { id, reg }: the species and its hunting destination, not an ownership boundary. A Mega Stone a
  // wild Pokémon drops also names the stone (gem; see enqueueStone).
  function normQueue() {
    // A roaming lock saved by v2.5.0–2.5.2 becomes the first queue entry, hunted by the queue
    if (legacyRoamLock != null && ROAM()) {
      const id = +legacyRoamLock, reg = ROAM().GROUPS?.find((g) => g.ids?.includes(id))?.regions?.[0];
      legacyRoamLock = null;
      for (const k of ['roamLock', 'roamFrom', 'roamReturn']) store.del(k);
      if (reg) {
        queue = [{ id, reg }, ...queue.filter((e) => !(typeof e === 'object' && e.id === id && e.reg === reg))];
        qauto = true; auto = itemAuto = stepAuto = false;
        for (const k of ['qauto', 'auto', 'itemAuto', 'stepAuto']) store.set(k, k === 'qauto');
        saveQueue();
      }
    }
    if (!queue.some((e) => typeof e !== 'object')) return;
    const reg = curRegion();
    queue = queue.map((e) => (typeof e === 'object' ? e : { id: +e, reg }));
    saveQueue();
  }
  // Ordinary species follow the live game Pokédex, not historical capture stamps, on the side of the entry's region
  // during an expedition (ownedIn), or on either side for an entry of one held on neither (anyEntry). One held while
  // queued stays done (got, set by the catch watcher): the game's level-ups evolve a catch into another species, which
  // would send the queue for another, and another. One lost before it was queued is hunted.
  // A roamer can only be caught once; never try to recatch one that was released. A Mega Stone is done once found, the
  // shiny one as the shiny; a ✦ step once the game holds its shiny caught (cxStage 3).
  const isDone = (e) => (e.gem ? gemFound(e.gem, !!e.shiny) : e.cx ? cxStage(e.id) === 3 : isRoamer(e.id) ? roamInfo(e.id).caught : !!e.got || (anyEntry(e) ? inDex(e.id) : ownedIn(e.id, e.reg)));
  // During an expedition (S.link), an entry for a species held on neither side is for one from either (any): hunted on
  // both, and done once one is held anywhere, so a catch on the other side does not send the queue for another. Set on
  // adding; an entry saved without it takes it while its species is held nowhere, stored as is (saveQueue would restart
  // a run). Without an expedition there is one side and nothing to set.
  function anyEntry(e) {
    if (!e.any && NS.Game.S?.link && !inDex(e.id)) { e.any = true; store.set('queue', queue); }
    return !!e.any;
  }
  // An entry for a species listed (one done stays, hidden from the queue card), or one still to catch; a ✦ step's entry
  // is neither (cxQueued)
  const listed = (id) => queue.some((e) => e.id === id && !e.gem && !e.cx);
  const inQueue = (id) => queue.some((e) => e.id === id && !e.gem && !e.cx && !isDone(e));
  const stoneQueued = (gem, shiny) => queue.some((e) => e.gem === gem && !!e.shiny === shiny);
  // The stone a queued Mega id stands for
  const queueGem = (id) => queue.find((e) => e.id === id && e.gem)?.gem || null;
  // The region an entry is filed under, whose side it is caught for (ownedIn) unless held on neither (anyEntry): the
  // current region when it has a source, else the open region where it comes most often. It is hunted in every open
  // region on that side (huntSpots).
  // A roamer and a legend zone's Pokémon always belong to their own region.
  function queueReg(id) {
    if (isRoamer(id)) return roamInfo(id).regions[0] || curRegion();
    const zone = zoneFor(id);
    if (zone?.region) return zone.region;
    const here = curRegion();
    let best = null;
    try {
      if (spotIndex(here).has(id)) return here;
      for (const { key } of NS.STORY.REGIONS || []) {
        if (!key || key === here || !regionOpen(key)) continue;
        const spots = spotIndex(key).get(id);
        if (!spots?.length) continue;
        const rate = Math.max(...spots.map(spotRate));
        if (!best || rate > best.rate) best = { key, rate };
      }
    } catch {}
    return best?.key || here;
  }
  // The open regions on a region's side, that region first. The sides are the game's (groupOf): all regions are one,
  // except that until a new region's league joins its PC to the one before (S.link), that region is kept apart from the
  // rest; both sides with any.
  function sideRegions(reg, any = false) {
    const side = (k) => { try { return NS.Game.groupOf(k); } catch { return null; } }, mine = side(reg);
    return [reg, ...(NS.STORY.REGIONS || []).map((r) => r?.key).filter((k) => k && k !== reg && regionOpen(k) && (any || side(k) === mine))];
  }
  // Where a species is hunted for an entry of a region: in every open region on its side, so the queue goes wherever it
  // comes most often (pickSpot). One held on neither side (any) is hunted on both, as one from either will do.
  function huntSpots(id, reg, any = !inDex(id)) {
    return sideRegions(reg, any).flatMap((k) => spotIndex(k).get(id) || []);
  }
  // Adding takes the form the queue hunts (queueId) and puts it where sorting by place would, the rest left in your
  // order (placeNew). A form no wild battle gives (noHunt) is left out, never swapped for a lower form, which evolves
  // into the local form instead; so is one a lower form you hold evolves into, never met itself (evolveHeld), and one
  // held already, which would be done as it is added. One done while queued and lost since (evolved, released), hidden
  // from the queue card, makes way for the new entry.
  function enqueue(ids) {
    if (!NS || !ADV()) return 0;
    const fresh = [];
    for (const want of ids) {
      if (!Number.isInteger(want) || want <= 0 || noHunt(want) || evolveHeld(want)) continue;
      const id = queueId(want);
      if (inQueue(id)) continue;
      const e = { id, reg: queueReg(id) };
      if (isDone(e)) continue;
      queue = queue.filter((x) => x.id !== id || x.gem || x.cx);
      queue.push(e); anyEntry(e); fresh.push(e);
    }
    if (fresh.length) placeNew(fresh);
    return fresh.length;
  }
  // A missing form you can get by evolving a lower form that has a source: hunt that lower form and evolve it yourself.
  // Fewest item steps first, then the lowest stage. A level-up chain always qualifies; a chain that needs an item only
  // when the form has no source of its own, so a catchable form is never swapped for a shop purchase.
  // Family links without a level or item (Porygon2, Porygon-Z) are not evolutions in this game.
  const evoLink = (id) => { const l = NS.Game.PREVO?.[id]; return l && Number.isInteger(l.from) && (l.level || l.item) ? l : null; };
  // The lowest form of a species' line, which every stage of it shares, and how many evolutions a species is from it
  const lineBase = (id) => { let b = id; for (let l = evoLink(b), k = 0; l && k < 4; l = evoLink(l.from), k++) b = l.from; return b; };
  const lineDepth = (id) => { let k = 0; for (let l = evoLink(id); l && k < 4; l = evoLink(l.from)) k++; return k; };
  const hasSource = (id) => { const reg = queueReg(id); return regionOpen(reg) && huntSpots(id, reg).length > 0; };
  function evolvePlan(id, direct) {
    const steps = [];
    let best = null, items = 0;
    for (let link = evoLink(id), n = 0; link && n < 4; link = evoLink(link.from), n++) {
      steps.unshift(link);
      if (link.item) items++;
      if (hasSource(link.from) && (!best || items <= best.items)) best = { from: link.from, items, steps: [...steps] };
    }
    return best && !(best.items && direct) ? best : null;
  }
  // An evolution can also wait for the time of day, one of the weathers in its list (Goodra), or for you to hold your
  // device upside down (Malamar, CONFIG.FLIP_EVOLUTIONS)
  const evolveHow = (steps) => steps.map((s) => {
    const time = NS.CONFIG?.TIME_EVOLUTIONS?.[s.to], skies = Array.isArray(s.weather) ? s.weather : [];
    return (s.item ? itemName(s.item) : `Lv ${s.level}`) + (time ? ' ' + cond(time).icon : '') +
      (skies.length ? ' ' + skies.map((w) => cond(w).icon).join('/') : '') +
      (NS.CONFIG?.FLIP_EVOLUTIONS?.[s.to] ? ' · ' + T().howFlip : '') + (s.party ? ' + ' + rawName(s.party) : '');
  }).join(' → ');
  // The nearest lower form held now on the side of a region, which can evolve before the queue brings another
  function ownedLower(id, reg) {
    for (let link = evoLink(id), n = 0; link && n < 4; link = evoLink(link.from), n++) if (ownedIn(link.from, reg)) return link.from;
    return null;
  }
  // The form the queue hunts for a species: the lower form the same rule reaches it from while you hold none of its
  // lower forms, else the species itself (held where the queue hunts it, a roamer, or one a form you hold evolves into)
  const queueId = (id) => (isRoamer(id) || ownedIn(id, queueReg) || ownedLower(id, queueReg(id)) != null ? id : evolvePlan(id, hasSource(id))?.from ?? id);
  // A species a lower form you hold evolves into, with no wild source of its own: there is nothing to catch for it, so
  // nothing to queue (evolve that one)
  const evolveHeld = (id) => !isRoamer(id) && !zoneFor(id) && !ownedIn(id, queueReg) && !hasSource(id) && ownedLower(id, queueReg(id)) != null;
  // ---------- Pokédex (game v0.6.1) ----------
  // The national species in the game's regional Pokédex ranges, in its order. A form (Unown's letters, regional forms,
  // event Pokémon) belongs to its base species and is listed only with the forms switch; a form the game files under a
  // region of its own (the Megas, under Kalos) is listed after that region's species, as the game's Pokédex does.
  // Ownership comes from the game's own API, so daycare, underground and trading Pokémon count as they do there; an
  // evolved descendant is not its parent.
  function dexBase(mon) {
    const id = mon.id;
    let base = id;
    try { base = NS.FORMS?.baseOf?.(id) ?? id; } catch {}
    return base === id && Number.isInteger(mon.num) && mon.num !== id ? mon.num : base;
  }
  // The regions a scope takes in: the Pokédex's, or the Mega Stones' own
  function dexRegions(scope = dexScope) {
    const all = (NS.STORY.REGIONS || []).filter((r) => Array.isArray(r.dex));
    if (scope === 'national') return all;
    if (scope === 'open') return all.filter((r) => regionOpen(r.key));
    const key = scope === 'current' ? curRegion() : scope;
    return all.filter((r) => r.key === key);
  }
  // The game's Pokédex lists each Mega right after its species once Mega Evolution is open and the Kalos region unlocked
  // (v0.6.21); before that, with the other forms of a region at the end of Kalos
  function dexMegasAfterBase() {
    try {
      const ST = NS.STORY, k = (ST.REGIONS || []).find((r) => r.key === 'kalos'), key = k?.lockKey || k?.key;
      return !!NS.Mega?.open?.() && !!k && !(ST.firstChapterOf(key) > 0 && !ST.regionUnlocked(key, NS.Game.S.adv));
    } catch { return false; }
  }
  function dexSpecies() {
    const regions = dexRegions(), ranges = regions.map((r) => r.dex), forms = new Map(), regionForms = new Map(), out = [];
    const megaAfter = dexForms && dexMegasAfterBase();
    for (const mon of NS.POKEDEX || []) {
      if (!Number.isInteger(mon?.id)) continue;
      const base = dexBase(mon);
      if (base === mon.id) continue;
      let reg = null;
      try { reg = NS.FORMS?.regionOf?.(mon.id) || null; } catch {}
      if (reg && !(megaAfter && isMegaId(mon.id))) regionForms.set(reg, [...(regionForms.get(reg) || []), mon]);
      else forms.set(base, [...(forms.get(base) || []), mon]);
    }
    for (const mon of NS.POKEDEX || []) {
      if (!Number.isInteger(mon?.id) || dexBase(mon) !== mon.id || !ranges.some(([a, b]) => mon.id >= a && mon.id <= b)) continue;
      out.push(mon);
      if (dexForms) out.push(...(forms.get(mon.id) || []));
    }
    if (dexForms) for (const r of regions) out.push(...(regionForms.get(r.key) || []));
    return out;
  }
  // Each species' other forms in the game's Pokédex (dexBase), in its order, Megas and patterns included: what the
  // search lists under a species with its Forms switch on
  function formsByBase() {
    const map = new Map();
    for (const mon of NS.POKEDEX || []) {
      if (!Number.isInteger(mon?.id)) continue;
      const base = dexBase(mon);
      if (base !== mon.id) map.set(base, [...(map.get(base) || []), mon.id]);
    }
    return map;
  }
  // A Mega (or Primal) form: reached with a stone, or given by the Legendary Mega Raid, never met in the wild
  const isMegaId = (id) => { try { return !!NS.FORMS?.isMega?.(id); } catch { return false; } };
  // A Vivillon pattern: the game gives the patterns of your part of the world in the wild and when Spewpa evolves, each
  // with its share (vivShares); the others come by trade, two of them in shiny raids too (Raids.RAID_FORMS)
  function vivOf(id) {
    try {
      const F = NS.FORMS;
      if (!F?.vivillonPool || F.baseOf(id) !== 666) return null;
      if (NS.Raids?.RAID_FORMS?.[666]?.includes(id)) return { raid: true, away: true };
      const pool = vivPool(), share = vivShares(pool).get(id), local = share != null;
      return { local, away: !local, tier: local ? pool.find(([x]) => x === id)[1] : null, share: local ? share : null };
    } catch { return null; }
  }
  // The patterns of your part of the world, tier by tier: their labels in the panel's language with the share each
  // takes (plain Vivillon is the Meadow Pattern, which the game's packs do not label)
  function vivLocalText() {
    const F = NS.FORMS, tiers = new Map(), pool = vivPool(), shares = vivShares(pool);
    for (const [id, tier] of pool) {
      const label = id === VIVILLON ? T().vivBase : formLabel((F.LIST || []).find((f) => f.id === id) || { id });
      if (!tiers.has(tier)) tiers.set(tier, { k: shares.get(id), labels: [] });
      tiers.get(tier).labels.push(label);
    }
    return [...tiers].sort((a, b) => a[0] - b[0]).map(([, g]) => T().vivShare(g.labels, pctText(g.k))).join(' · ');
  }
  // Forms no battle the queue can play gives: a Mega, and a Vivillon pattern of another part of the world
  const noHunt = (id) => isMegaId(id) || !!vivOf(id)?.away;
  // A number finds exactly that Pokédex number; other text searches the name in the panel's language, the game's name
  // and its key, ignoring case and accents
  const fold = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function dexMatch(mon) {
    const q = dexQuery.trim().replace(/^#/, '');
    if (!q) return true;
    if (/^\d+$/.test(q)) return +q === mon.id || +q === mon.num;
    const f = fold(q);
    let name = '';
    try { name = rawName(mon.id); } catch {}
    return [name, mon.name, mon.key].some((s) => s && fold(s).includes(f));
  }
  // A species' status as the game's Pokédex gives it (since v0.6.2 through any of its forms but a Mega): 'owned' where
  // the queue hunts it, 'apart' (itself held only on the other side, so the queue still hunts it), 'form' (only another
  // of its forms held, so the queue still hunts it too), 'lost' (registered, none held now) or '' (never registered)
  const dexStatus = (id) => (ownedIn(id, queueReg) ? 'owned' : inDex(id) ? 'apart' : { caught: 'form', lost: 'lost' }[dexStateOf(id)] || '');
  // The rows the scope, status and search keep; the status filter follows the game's Pokédex
  function dexList() {
    const rows = [];
    for (const mon of dexSpecies()) {
      const id = mon.id;
      const status = dexStatus(id), held = status === 'owned' || status === 'apart' || status === 'form';
      if (dexFilter === 'owned' ? !held : dexFilter === 'missing' ? held : dexFilter === 'lost' ? status !== 'lost' : dexFilter === 'never' ? !!status : false) continue;
      if (dexMatch(mon)) rows.push({ id, mon, owned: status === 'owned', status });
    }
    return rows;
  }
  // Where a species comes from: its best spot in its hunting region, its roaming or legend zone state, and what to queue
  // for it (itself, or a lower form you evolve). An owned species is never queued; neither is a Mega, which no wild
  // battle gives, nor a Vivillon pattern from another part of the world, which only trades give.
  function dexSource(id, owned) {
    const reg = queueReg(id), roam = isRoamer(id), r = roam ? roamInfo(id) : null, zone = roam ? null : zoneInfo(id);
    const fixed = noHunt(id);
    const spots = fixed || !regionOpen(reg) ? [] : roam ? roamSpots(id) : huntSpots(id, reg);
    const best = spots.reduce((a, b) => !a || spotRate(b) > spotRate(a) || (spotRate(b) === spotRate(a) && shownRate(b) > shownRate(a)) ? b : a, null);
    // A legend zone's Pokémon waits in the queue until the game opens its zone
    const huntable = roam ? r.unlocked && !r.caught && regionOpen(reg) : zone ? regionOpen(reg) && !zone.spent : spots.length > 0;
    // The species to queue for this row: its lower form when you evolve it yourself, else itself when it has a source
    const plan = owned || roam || zone || fixed ? null : evolvePlan(id, huntable);
    // With a lower form held, only the species itself is hunted where it is met (queueId): without a source of its own
    // there is nothing to queue
    const held = plan ? ownedLower(id, reg) : null;
    const add = owned ? null : plan && held == null ? plan.from : huntable ? id : null;
    return { reg, huntable, plan, held, add, spot: best, zone, roamerCaught: !!r?.caught, queued: add != null && inQueue(add) };
  }
  // Whether a Pokédex row's add button (row: its species) may queue id, checked again for that row alone as it stands now
  const dexAddOk = (row, id) => Number.isInteger(row) && Number.isInteger(id) && dexSource(row, dexStatus(row) === 'owned').add === id;
  // How the game hands out a Pokémon outside the wild, read from the tables its own Pokédex "where to find" list uses:
  // story gifts (a calmed spirit's too), story eggs, revived fossils, eggs found on a route, trades, Game Corner prizes,
  // daycare eggs, honey trees, the weather a form hatches in, Arceus plates and the world boss; and since v0.6.0 Mega
  // stones and raids, Vivillon patterns, Furfrou trims, Zygarde Cells, Spiky-eared Pichu eggs, Hordes and the shiny ✦
  // tier. Shown, never automated here; the ✦ tier is queued from its row on Battles (toggleCx).
  let howCache = null, howBranchStamp = '', howBranches = [];
  // A few story gifts have live getters selected by the starter. Rebuild only when their exposed choices change.
  const howBranchKey = () => howBranches.map((s) => s.gift?.choices?.join(',') || '').join('|');
  function howIndex() {
    if (howCache && howBranchStamp === howBranchKey()) return howCache;
    const map = new Map(), CH = NS.STORY.CHAPTERS || [];
    const add = (id, h) => { if (!Number.isInteger(id)) return; if (!map.has(id)) map.set(id, []); map.get(id).push(h); };
    howBranches = [];
    CH.forEach((c, ch) => (c?.steps || []).forEach((s) => {
      const gift = s.kind === 'gift' ? s.gift : s.kind === 'static' ? s.reward : null;
      const give = (g, extra = {}) => { for (const id of g?.choices || []) add(id, { k: 'gift', ch, s, once: g.key, choices: g.choices, badge: s.badge, ...extra }); };
      if (s.kind === 'gift' && s.byStarter) {
        howBranches.push(s);
        const starterKey = s.byStarter.starter;
        const starterChoices = CH.flatMap((c) => c?.steps || []).find((s) => s.kind === 'gift' && s.gift?.key === starterKey)?.gift.choices || [];
        const branches = Object.entries(s.byStarter).filter(([, b]) => b?.gift);
        for (const [id, b] of branches) give(b.gift, { starterKey, starterChoices, starter: [+id] });
        if (!branches.some(([, b]) => b.gift.key === gift?.key && b.gift.choices?.join(',') === gift?.choices?.join(','))) {
          give(gift, { starterKey, starterChoices, starter: starterChoices.filter((id) => !s.byStarter[id]?.gift) });
        }
      } else give(gift);
      if (s.kind === 'egg') for (const id of [].concat(s.id)) add(id, { k: 'egg', ch, s, once: s.once, choices: [].concat(s.id) });
      if (s.kind === 'trade') for (const [item, id] of s.offers || []) add(id, { k: 'fossil', ch, s, item });
      if (s.kind === 'route') for (const [key, e] of Object.entries(s.loot || {})) { const m = /^egg:(\d+)$/.exec(key); if (m && e) add(+m[1], { k: 'drop', ch, s, e, once: key, badge: e.badge }); }
    }));
    for (const [place, list] of Object.entries(NS.STORY.TOWN_TRADES || {})) {
      const ch = CH.findIndex((c) => c?.steps?.some((s) => s.kind === 'heal' && s.name === place));
      for (const [give, id] of list || []) add(id, { k: 'trade', ch: ch >= 0 ? ch : undefined, place, give, trade: `${give}>${id}` });
    }
    for (const c of NS.CONFIG?.CASINOS || []) for (const p of c.prizes || []) add(p.id, { k: 'casino', name: c.name, price: p.price, regions: c.regions, badge: c.after });
    for (const [from, id] of Object.entries(NS.CONFIG?.PENSION?.LAYS || {})) if (+from !== id) add(id, { k: 'lays', from: +from });
    howBranchStamp = howBranchKey();
    return (howCache = map);
  }
  // Availability is live, not part of the static index: claiming one gift must not hide another source. A source built
  // with its own state (done, locked) keeps it. A boss the save marks beaten (its once) never comes back, so its reward
  // not marked claimed is gone too.
  function howState(h) {
    const adv = ADV(), done = !!(h.done || h.once && adv.gifts?.[h.once] || h.trade && NS.Game.S.npcTrades?.includes(h.trade));
    const gone = !done && !!h.boss && !!adv.gifts?.[h.boss];
    let chosen = adv.gifts?.[h.starterKey];
    if (h.starterKey && NS.STORY.starterOf) chosen = NS.STORY.starterOf(h.starterKey, h.starterChoices);
    const blocked = !!h.starter && Number.isInteger(chosen) && !h.starter.includes(chosen);
    const locked = h.locked || h.k === 'later' || h.ch != null && (h.ch > (adv.unlocked | 0) || !regionOpen(regionOfCh(h.ch))) ||
      !!h.regions?.length && !h.regions.some(regionOpen) || !!h.badge && !adv.badges?.includes(h.badge) || !!h.starter && !Number.isInteger(chosen);
    return { ...h, done: done || gone, gone, blocked, locked: !!locked };
  }
  // The first chapter you have not reached where a species is wild or a fixed encounter, rebuilt once an hour like the
  // game's own Pokédex list. A fixed encounter that cannot be caught (a chapter's Mega boss, nocatch) is not one.
  let laterCache = { stamp: '', map: null };
  function laterIndex() {
    const from = (ADV().unlocked | 0) + 1, stamp = from + '|' + Math.floor(gameNow() / HOUR);
    if (laterCache.stamp === stamp) return laterCache.map;
    const map = new Map(), CH = NS.STORY.CHAPTERS, add = (id, ch, s) => { if (!map.has(id)) map.set(id, { k: 'later', ch, s }); };
    for (let ch = from; ch < CH.length; ch++) {
      if (!CH[ch] || CH[ch].league) continue;
      const steps = (CH[ch].steps || []).filter((s) => s.kind === 'route');
      steps.forEach((s, i) => { if (s.wild !== 0) for (const e of stepPool(ch, steps, i)) add(e.id, ch, s); });
      for (const s of CH[ch].steps || []) if (s.kind === 'static' && !s.spirit && !s.shiny && !s.nocatch && Number.isInteger(s.id) && s.id > 0) add(s.id, ch, s);
    }
    laterCache = { stamp, map };
    return map;
  }
  function howOf(id) {
    const list = [...(howIndex().get(id) || [])], later = laterIndex().get(id);
    if (later) list.push(later);
    const C = NS.CONFIG || {}, base = NS.FORMS?.baseOf?.(id) ?? id, form = (NS.FORMS?.LIST || []).find((f) => f.id === id);
    // A honey tree's pool, or since v0.6.24 its table for a weather (when: Cherrim's Sunshine Form in sun)
    const honey = (C.DAILY_SPOTS || []).filter((d) => d.honey);
    if (honey.some((d) => +d.pool?.[base] > 0)) list.push({ k: 'honey' });
    else for (const w of new Set(honey.flatMap((d) => Object.keys(d.when || {}).filter((k) => +d.when[k]?.[id] > 0)))) list.push({ k: 'honey', weather: w });
    if ((C.DAILY_SPOTS || []).some((d) => !d.honey && d.id === id)) list.push({ k: 'daily' });
    if (form?.weather) list.push({ k: 'hatch', base: form.base, weather: form.weather });
    if (form?.plate) list.push({ k: 'plate', plate: form.plate });
    if (id === 493 && C.WORLDBOSS) list.push({ k: 'boss' });
    const family = NS.Game.DEX?.[id]?.baby ? NS.EVOLUTIONS?.[id]?.[0]?.to : null;
    if (family) list.push({ k: 'family', from: family });
    // One of each colour only (PENSION.ONE_ONLY: the Spiky-eared Pichu, since v0.6.21) still comes from the Daycare
    if ((NS.POKEDEX || []).find((m) => m.id === id)?.unique && !(C.PENSION?.ONE_ONLY || []).includes(id)) list.push({ k: 'unique' });
    // Evolving gives a Vivillon the pattern of your part of the world, not the one the evolution table names: its own line says so
    const link = vivOf(id) ? null : evoLink(id);
    if (link) {
      // The game never evolves a flip evolution (Inkay) by itself; a time or weather evolution waits for its phase or sky
      const time = C.TIME_EVOLUTIONS?.[id], skies = (link.weather || []).map((k) => cond(k).name).join(' / ');
      const detail = [time && cond(time).name, skies, C.FLIP_EVOLUTIONS?.[id] && T().howFlip].filter(Boolean).join(' · ');
      list.push({ k: 'evolve', from: link.from, ...(detail ? { detail } : {}) });
    }
    list.push(...kalosHow(id, base));
    const rank = (h) => h.done || h.blocked ? 2 : h.locked ? 1 : 0;
    return list.map(howState).sort((a, b) => rank(a) - rank(b));
  }
  // A Mega Stone's [held, used] count in S.mega (g normal, s shiny): Mega.found counts one once it is ready or used, and
  // the sum only grows
  function gemSum(r) { return Array.isArray(r) ? Math.max(0, Math.floor(+r[0] || 0)) + Math.max(0, Math.floor(+r[1] || 0)) : 0; }
  function gemReady(r) { return Array.isArray(r) ? Math.max(0, Math.floor(+r[0] || 0)) : 0; }
  // The ways v0.6.0 added, each read from the game's own data
  function kalosHow(id, base) {
    const out = [], C = NS.CONFIG || {}, G = NS.Game, LZm = LZ();
    const kalosDone = () => { try { return !!G.regionDone?.('kalos'); } catch { return false; } };
    let kalosCh;
    try { kalosCh = Math.max(0, NS.STORY.firstChapterOf('kalos')); } catch { kalosCh = undefined; }
    try {
      if (isMegaId(id)) {
        // Legendary Megas come from the Tuesday raid's capture step (since v0.6.245 its first, before Elites I to V: each
        // win throws one Ball at ELITE.CHROMA.CATCH, and the step is fought again until it catches the Mega
        // itself); the others from Mega Evolving the Pokémon, ranked or not, with the stone. Every stone source is read
        // from the game's tables (story gifts and rewards, Mega.DROPS/SPOTS/RANK_GEMS/TOWER_GEM/NURSE, the Underground,
        // the chapters' Mega Raids) and the save as it is: Mega's own getters (found, ready, waitingAt, check) and
        // MegaRaid.unlocked create or move save records, so none of them is called. A chapter's Mega Raid boss is never caught.
        const MR = NS.MegaRaid, M = NS.Mega || {}, S = G.S || {}, rec = S.mega || {};
        const megaOn = (() => { try { return (M.open ? !!M.open() : true) && kalosDone(); } catch { return false; } })();
        if (MR?.BOSSES?.includes(id)) {
          // MegaRaid.unlocked as the game reckons it, without the save record its getter creates
          let open = false;
          try { open = !!MR.on?.() && (M.open ? !!M.open() : true) && (kalosDone() || !!S.megaRaid?.ignoreLock || !!NS.STORY?.KALOS_PREVIEW); } catch {}
          out.push({ k: 'megaLegend', base, week: MR.boss?.() === id, locked: !open });
          // Its shiny is the catch at the end of the raid, once its last tier is won
          const stage = LZm?.chromaOn ? +LZm.chromaStage(id) || 0 : 0;
          if (MR.on?.()) out.push({ k: 'chromaMega', done: stage >= 3, locked: stage < 2 });
        }
        const gem = M.byMega?.[id]?.key || (NS.MEGA_GEMS || []).find((g) => g.mega === id)?.key;
        if (gem) {
          // Mega.found, the shiny one apart; no source gives one found again
          const found = (shiny) => gemSum((shiny ? rec.s : rec.g)?.[gem]) > 0, both = found(false) && found(true);
          const atOf = (at) => { const s = String(at), i = s.indexOf(':'); return i < 0 ? { reg: null, name: s } : { reg: s.slice(0, i), name: s.slice(i + 1) }; };
          out.push({ k: 'mega', base, gem });
          // Story gifts (a starter's branch of one too, and a calmed boss's reward), each once by its own key; a boss's,
          // only for beating it (Mega.give: the normal stone), and only while its own once is not marked
          const CH = NS.STORY.CHAPTERS || [];
          CH.forEach((c, ch) => (c?.steps || []).forEach((s) => {
            const give = (g, extra = {}) => { if (g?.items?.includes(gem)) out.push({ k: 'megaStory', gem, ch, s, once: g.key, ...(g.items.length > 1 ? { choices: g.items } : {}), ...extra }); };
            if (s.kind === 'gift' && s.byStarter) {
              const starterKey = s.byStarter.starter, gift = s.gift;
              const starterChoices = CH.flatMap((x) => x?.steps || []).find((x) => x.kind === 'gift' && x.gift?.key === starterKey)?.gift.choices || [];
              const branches = Object.entries(s.byStarter).filter(([, b]) => b?.gift);
              for (const [sid, b] of branches) give(b.gift, { starterKey, starterChoices, starter: [+sid] });
              // The live getter gives the default gift to a starter with no branch of its own
              if (!branches.some(([, b]) => b.gift.key === gift?.key && b.gift.items?.join(',') === gift?.items?.join(','))) {
                give(gift, { starterKey, starterChoices, starter: starterChoices.filter((x) => !s.byStarter[x]?.gift) });
              }
            } else if (s.kind === 'gift') give(s.gift);
            if (s.reward) give(s.reward, s.kind === 'static' && s.once ? { boss: s.once, bossId: s.id } : {});
          }));
          // A wild Pokémon of the family beaten where and when the table says (Mega.drop's conditions, not its roll)
          for (const d of M.DROPS || []) {
            if (![].concat(d.gem).includes(gem)) continue;
            const at = (d.at || []).map(atOf), regions = at.every((a) => a.reg) ? at.map((a) => a.reg) : [];
            out.push({ k: 'megaDrop', gem, fam: d.fam || [], at, when: d.when || null, rate: +d.rate || 0, regions, done: both, locked: !megaOn });
          }
          // Found at a route's item spot with these Pokémon in the team (Mega.spot); one found waits there (S.mega.wait,
          // or S.mega.spot until the game files it) to be picked up
          for (const p of M.SPOTS || []) {
            if (p.gem !== gem) continue;
            const at = atOf(p.at), wait = rec.wait && typeof rec.wait === 'object' && !Array.isArray(rec.wait) ? rec.wait : {};
            const waiting = Object.prototype.hasOwnProperty.call(wait, gem) || rec.spot?.key === gem;
            out.push({ k: 'megaSpot', gem, at, when: p.when || null, team: p.team || [], waiting, regions: at.reg ? [at.reg] : [], done: both && !waiting, locked: !megaOn });
          }
          for (const [b, key] of Object.entries(M.RANK_GEMS || {})) {
            if (key === gem) out.push({ k: 'megaRank', gem, base: +b, rank: C.UNDERGROUND?.RANK_MAX || 5, done: both, locked: !megaOn });
          }
          const TG = M.TOWER_GEM;
          if (TG?.key === gem) {
            // Tower.top() sets up and migrates the save's Tower record; its record is read here as it stands
            const tw = S.tower || {}, top = Math.max(+tw.top || 0, +tw.prev?.floor || 0, +tw.best?.floor || 0);
            out.push({ k: 'megaTower', gem, floor: TG.floor, shiny: TG.shiny, top, done: both, locked: !megaOn });
          }
          // The daycare: eggs hatched while its nurse stays there (S.mega.au: normal, shiny), and a hatched Kangaskhan
          if (M.NURSE != null && base === M.NURSE) {
            const au = Array.isArray(rec.au) ? rec.au : [], need = +M.NURSE_EGGS || 0, n = (i) => Math.min(need, Math.max(0, Math.floor(+au[i] || 0)));
            out.push({ k: 'megaNurse', gem, base, need, have: n(0), shinyHave: n(1), done: both, locked: !megaOn });
          }
          if (base === KANGASKHAN) out.push({ k: 'megaHatch', gem, base, done: both, locked: !megaOn });
          if (C.UNDERGROUND?.MEGA_STONES?.KEYS?.includes(gem)) out.push({ k: 'megaUnder', gem, done: both, locked: !kalosDone() });
          // The Coin Pusher's prize: the medals dropped toward the next one, as its counter has them
          if (gem === PUSH_MEGA.gem) out.push({ k: 'megaPush', gem, have: Math.min(PUSH_MEGA.every, Math.max(0, Math.floor(+S.casino?.push?.mc || 0))), need: PUSH_MEGA.every, done: both, locked: !pushOn() });
          for (const r of NS.MegaChapters?.RAIDS || []) {
            if (r.key !== gem) continue;
            let ch = null;
            try { ch = NS.MegaChapters.chapterOf(r.key); } catch {}
            // A shiny boss gives the shiny stone, and the game stops raising that raid once it is found
            const rate = r.gem ?? C.MEGA_CHAPTER?.GEM;
            out.push({ k: 'megaRaid', gem, ch: Number.isInteger(ch) && ch >= 0 ? ch : undefined, place: r.at?.[0] || r.chapter, when: r.when || null, mega: r.mega,
              trainer: r.trainer || null, shiny: !!r.shiny, sure: +rate >= 1, done: r.shiny ? found(true) : both, locked: !megaOn });
          }
        }
        return out;
      }
      // The shiny of an area's legendary: the ✦ tier after Elite V (a Legendary Mega Raid's after its last tier); in a
      // zone of one of a legend's forms (chromaOf: Genesect's Drives), its raid once the legend's shiny and the form are
      // caught
      const z = LZm?.get?.(id);
      if (z && z.id === id && !z.wb && !z.mch && LZm.chromaOn?.()) {
        const stage = +LZm.chromaStage(id) || 0;
        out.push({ k: 'chroma', done: stage >= 3, locked: stage < 1, ...(z.chromaOf != null ? { of: z.chromaOf } : {}) });
      }
      // Zygarde: its zone's condition asks for Cells, which wild battles in Kalos drop once you own Xerneas and Yveltal.
      // As the game counts them: Cells held now (Game.keyHeld, a separated expedition's stash too) and owners held now
      const cells = C.CELLS, conds = z?.cond ? [z.cond, ...(z.cond.list || [])] : [];
      if (cells && conds.some((q) => q.item === cells.item)) {
        const have = Math.min(cells.need, +G.keyHeld?.(cells.item) || 0), owns = cells.owns || [];
        const owned = (o) => { try { return G.owns ? !!G.owns(o) : inDex(o); } catch { return false; } };
        out.push({ k: 'cells', have, need: cells.need, owns, done: have >= cells.need, locked: !regionOpen(cells.region) || !owns.every(owned) });
      }
      const viv = vivOf(id);
      if (viv?.raid) out.push({ k: 'raidForm', form: id, locked: !kalosDone() });
      else if (viv) out.push(viv.local ? { k: 'viv', tier: viv.tier, share: viv.share, ch: kalosCh } : { k: 'vivAway' });
      // Plain Vivillon, the species' one row while forms are not listed, names the patterns your part of the world gives
      if (viv && id === VIVILLON && vivShares().size) out.push({ k: 'vivLocal', ch: kalosCh });
      for (const [up, row] of Object.entries(C.FURFROU_TRIMS || {})) {
        const hates = Object.entries(row || {}).filter(([, to]) => to === id).map(([dn]) => dn);
        if (hates.length) out.push({ k: 'trim', up, hates, ch: kalosCh });
      }
      const spiky = C.PENSION?.SPIKY_PICHU;
      if (spiky?.form === id) out.push({ k: 'spiky', parents: spiky.parents || [], rate: spiky.rate, locked: !G.pensionUnlocked?.() });
      if (C.HORDE?.ONLY?.includes(id)) out.push({ k: 'horde' });
    } catch {}
    return out;
  }
  // The text of a source kalosHow adds; howMethodText falls back to it
  function dexMethodText(h) {
    const t = T(), stone = () => tr(itemName(h.gem)), name = (o) => rawName(o), sky = (k) => (k ? cond(k).name : '');
    const or = lang === 'zh' ? '或' : ' or ', and = lang === 'zh' ? '和' : ' and ';
    const at = (a) => (a.reg && a.name === '*' ? regionName(a.reg) : a.reg && a.reg !== curRegion() ? `${regionName(a.reg)} · ${tr(a.name)}` : tr(a.name));
    switch (h?.k) {
      case 'mega': return t.howMega(name(h.base), stone());
      case 'megaStory': return h.bossId ? t.howMegaBoss(stone(), `${placeName(h.ch)} · ${tr(h.s.name)}`, name(h.bossId)) : t.howMegaStory(stone(), `${placeName(h.ch)} · ${tr(h.s.name)}`);
      case 'megaUnder': return t.howMegaUnder(stone());
      case 'megaDrop': return t.howMegaDrop(stone(), h.fam.map(name).join(or), h.at.map(at).join(' / '), sky(h.when), Math.round(h.rate * 1000) / 10);
      case 'megaSpot': return t.howMegaSpot(stone(), at(h.at), h.team.map(name).join(and), sky(h.when)) + (h.waiting ? ` · ${t.howMegaWaiting(at(h.at))}` : '');
      case 'megaRank': return t.howMegaRank(stone(), name(h.base), h.rank);
      case 'megaTower': return t.howMegaTower(stone(), h.floor, h.shiny, h.top);
      case 'megaNurse': return t.howMegaNurse(stone(), name(h.base), h.need, h.have, h.shinyHave);
      case 'megaHatch': return t.howMegaHatch(stone(), name(h.base));
      case 'megaPush': return t.howMegaPush(stone(), h.have, h.need);
      case 'megaRaid': {
        const where = [h.ch != null ? placeName(h.ch) : '', tr(h.place || '')].filter(Boolean).join(' · ');
        return h.trainer ? t.howMegaTrainer(where, sky(h.when), tr(h.trainer), name(h.mega), stone(), h.shiny, h.sure) : t.howMegaRaid(where, sky(h.when), stone());
      }
      case 'megaLegend': return t.howMegaLegend(name(h.base), cxPct()) + (h.week ? ` · ${t.howWeek}` : '');
      case 'chroma': return h.of != null ? t.howChromaOf(name(h.of)) : t.howChroma;
      case 'chromaMega': return t.howChromaMega;
      case 'cells': return t.howCells(h.owns.map(name).join(lang === 'zh' ? '和' : ' and '), h.have, h.need);
      case 'viv': return t.howVivHere(name(665), pctText(h.share), t.vivTiers[h.tier] || '');
      case 'vivAway': return t.howVivAway;
      case 'vivLocal': return t.howVivLocal(name(665), vivLocalText());
      case 'raidForm': return t.howRaidForm(name(h.form));
      // In the panel's own language, from the game's stat keys (its LIKES/FLAVOR labels follow the game's language)
      case 'trim': return t.howTrim(t.btTastes[h.up] || h.up, h.hates.map((k) => t.btTastes[k] || k).join(or));
      case 'spiky': return t.howSpiky(h.parents.map(name).join(' / '), Math.round((+h.rate || 0) * 1000) / 10);
      case 'horde': return t.howHorde;
      default: return null;
    }
  }
  const pendingQueue = () => queue.filter((e) => !isDone(e));
  const qKey = (e) => (e.gem ? `${e.gem}${e.shiny ? '*' : ''}:${e.reg}` : e.cx ? `cx:${e.id}` : e.id + ':' + e.reg);
  // An entry's spots: where a Mega Stone drops, where a roamer is, where a species is met (huntSpots); a ✦ step has none
  const entrySpots = (e) => (!regionOpen(e.reg) || e.cx ? [] : e.gem ? stoneSpots(e.gem, e.reg) : isRoamer(e.id) ? roamSpots(e.id) : huntSpots(e.id, e.reg));
  // An entry's name, and a target's: a Mega Stone by its own, the shiny one marked; a ✦ step by its shiny legend
  const qName = (e) => (e.gem ? (e.shiny ? T().stoneShinyName(tr(itemName(e.gem))) : tr(itemName(e.gem))) : e.cx ? T().cxName(rawName(cxFoe(e.id))) : rawName(e.id));
  const targetName = (id) => qName({ id, gem: queueGem(id) });
  const skipUntil = new Map();   // `${id}:${ch}` -> time; set when a chapter keeps giving runs without the target
  // Battles one run costs when it replays `upto` battles in: the extra steps after the target and the restart itself
  const runCost = (upto) => upto + (extraMin + extraMax) / 2 + 1;
  const spotRate = (s) => (s?.on ? s.exp / runCost(s.upto) : 0);
  // For display, a spot that is off gives its rate while its conditions hold; the berry note stays with spots on now,
  // since the game reports the share of an entry it leaves out without the berries
  const shownRate = (s) => (s?.on ? spotRate(s) : s?.offExp > 0 ? s.offExp / runCost(s.offUpto) : 0);
  const rateText = (s) => { const r = shownRate(s); return r > 0 ? ' · ' + T().qRate(Math.max(1, Math.round(1 / r)), s.on && !s.st && !s.ph && berryOn(regionOfCh(s.ch))) : ''; };
  // Of the chapters where a queued Pokémon can be caught now, go where it comes most often per battle played.
  // Other queued Pokémon the same runs meet count half, as long as the first one keeps at least half its best
  // rate there; the current chapter stays unless another is more than 10% better.
  function pickSpot(spots, others, curCh) {
    const scored = spots.map((s) => {
      let upto = s.upto, val = s.exp;
      for (const list of others) {
        const o = list.find((x) => x.ch === s.ch);
        if (o) { upto = Math.max(upto, o.upto); val += o.exp / 2; }
      }
      const cost = runCost(upto);
      return { s, lead: s.exp / cost, all: val / cost };
    });
    const top = Math.max(...scored.map((x) => x.lead));
    const fit = scored.filter((x) => x.lead >= top / 2).sort((a, b) => b.all - a.all || a.s.ch - b.s.ch);
    const here = fit.find((x) => x.s.ch === curCh);
    return (here && here.all >= fit[0].all * 0.9 ? here : fit[0]).s;
  }
  // The queue sorted with the planner's own rate/overlap choice, then grouped by destination: the current region and
  // chapter first. Entry regions and equal-destination order stay; unavailable sources go last in their region.
  function sortedQueue() {
    normQueue();
    const groups = new Map(), done = [], here = curRegion(), curCh = ADV().chapter;
    for (const e of queue) {
      if (isDone(e)) { done.push(e); continue; }
      const spots = entrySpots(e);
      if (!groups.has(e.reg)) groups.set(e.reg, []);
      groups.get(e.reg).push({ e, spots, on: spots.filter((s) => s.on), ch: Infinity });
    }
    const ordered = [];
    const regions = [...groups.keys()].sort((a, b) => Number(b === here) - Number(a === here));
    for (const reg of regions) {
      const rows = groups.get(reg);
      for (const r of rows) {
        if (r.on.length) r.ch = pickSpot(r.on, rows.filter((o) => o !== r).map((o) => o.on), curCh).ch;
        else if (r.spots.length) r.ch = Math.min(...r.spots.map((s) => s.ch));
      }
      rows.sort((a, b) => Number(b.ch === curCh) - Number(a.ch === curCh) || a.ch - b.ch);
      for (const r of rows) ordered.push(r.e);
    }
    return ordered.concat(done);
  }
  // Sort (the queue's button): the whole queue by place
  function sortQueue() {
    if (!NS || !ADV()) return;
    queue = sortedQueue();
    saveQueue(); // Cancel a delayed move chosen for the old priority order.
  }
  // New entries (in the queue already) go where sorting would put them, the rest kept in your order, dragged or not:
  // each right after the entry sorting puts just before it, else right before the first one after it. A queue never
  // dragged comes out sorted, as before.
  function placeNew(fresh) {
    const sorted = sortedQueue(), isNew = new Set(fresh), out = queue.filter((e) => !isNew.has(e));
    sorted.forEach((e, i) => {
      if (!isNew.has(e)) return;
      const next = sorted.slice(i + 1).find((x) => !isNew.has(x));
      out.splice(i ? out.indexOf(sorted[i - 1]) + 1 : next ? out.indexOf(next) : out.length, 0, e);
    });
    queue = out;
    saveQueue();
  }

  // The first entry, in queue order, that can be caught somewhere right now, in any region you can enter: of the
  // Pokémon, or (stones) of the Mega Stones, in its chapter's Mega Raid while that is up for it, else where it drops.
  // The game swaps wallets and teams only across the two sides of an unfinished new-region expedition (S.link).
  function queuePlan(stones = false) {
    const entries = pendingQueue().filter((e) => !!e.gem === stones && regionOpen(e.reg));
    const idx = new Map();   // qKey -> spots
    if (!entries.length) return { entries, idx, pick: null };
    for (const e of entries) idx.set(qKey(e), entrySpots(e));
    // The game's auto capture only gates regular encounters; it always throws at a roamer or in a legend zone, and a
    // stone drops whether a ball is thrown or not
    const capOn = ADV().capture?.on !== false;
    const live = (e) => (capOn || isRoamer(e.id) || e.gem ? idx.get(qKey(e)).filter((r) => r.on && !((skipUntil.get(e.id + ':' + r.ch) || 0) > Date.now())) : []);
    let rest = null;
    for (const e of entries) {
      // A ✦ step goes while the game holds it open (cxPick)
      if (e.cx) { const cx = cxPick(e); if (cx) return { entries, idx, pick: cx }; continue; }
      const raid = raidPick(e);
      if (raid) return { entries, idx, pick: raid };
      const { id, reg } = e, spots = live(e);
      if (!e.gem && zoneInfo(id)?.open) return { entries, idx, pick: { id, reg, ch: null, ph: null, zone: zoneFor(id).id } };
      if (!spots.length) {
        if (isRoamer(id) && roamLanding(id)) return { entries, idx, pick: { id, reg, ch: null, ph: null, zone: null } };
        continue;
      }
      const spot = pickSpot(spots, entries.filter((o) => o !== e).map(live), ADV().chapter);
      const pick = { id, reg, ch: spot.ch, ph: spot.ph || null, zone: null, chance: spot.chance ?? 1, ...(e.gem && { gem: e.gem, ...(e.shiny && { shiny: true }) }) };
      // A spot's stone resting between tries (spotRests) lets the entries after it go first, in a chapter on its side;
      // with none, it is the pick
      if (!(e.gem && spotRests(e.gem)) && (!rest || sameSide(pick.ch, rest.ch))) return { entries, idx, pick };
      rest ||= pick;
    }
    return { entries, idx, pick: rest };
  }
  // Use the same capture eligibility as the planner, including when a delayed replay is rechecked.
  function queueTargetsIn(plan, ch) {
    const capOn = ADV().capture?.on !== false;
    return new Set(plan.entries.filter((e) => (capOn || isRoamer(e.id) || e.gem) && (plan.idx.get(qKey(e)) || []).some((r) => r.ch === ch && r.on)).map((e) => e.id));
  }
  // The queue's targets in a chapter, its Pokémon and its stones alike: what a run there is played out for
  const queueTargetsHere = (ch) => new Set([...queueTargetsIn(queuePlan(), ch), ...queueTargetsIn(queuePlan(true), ch)]);
  // Where a plan's pick stands in the queue
  const queueAt = (p) => queue.findIndex((e) => (p.gem ? e.gem === p.gem && !!e.shiny === !!p.shiny : p.cx ? !!e.cx && e.id === p.id : !e.gem && !e.cx && e.id === p.id && e.reg === p.reg));

  // ---------- Mega Stones dropped by wild Pokémon ----------
  // Once the Kalos League is won, a wild battle of a chapter run (no roamer, event, zone or tower) won against a Pokémon
  // of a family in Mega.DROPS at one of its places (at: "region:Place", a place in any region, or "region:*"; none:
  // anywhere) while its condition holds there (when: a day phase, morning counting as day, a weather or a season, as the
  // game reads the battle's node, none indoors) rolls for its stones not yet found both ways. Each such battle takes the
  // next number of the drop's count (S.mega.n[tag]): fixedRoll('gem:'+tag, n) under its chance makes a stone fall,
  // fixedRoll(…, n, 1) picks it from those left, and fixedRoll(…, n, 2) under Mega.SHINY_FIRST makes it the shiny one
  // when neither is found (else the one missing). The chance is the drop's rate, which since v0.6.252 goes up by
  // DROP_PITY.STEP for each battle from the DROP_PITY.FROM[rate]-th (else the 1.5 / rate-th, rounded) in a row that
  // dropped nothing (Mega's own constants, not exported), up to 1: the save keeps that run (S.mega.nd[tag], back to 0 at
  // a stone); with none yet the game starts it at the drop's count while none of its stones is found either way, else
  // at 0. So the battles still to win are known. The queue hunts such a stone as { id: its Mega, reg, gem }: in the
  // chapter whose runs meet the family most per battle where and when it drops, moving on as the condition comes and
  // goes. Read only: Mega.drop rolls and counts and Mega.dropChance sets the run up, so neither is called.
  const DROP_SCAN = 20000;
  // A chance that goes up after a run without success, as the game has it since v0.6.252 (wild drops, item spots, Mega
  // Raids, Supreme geodes): rate, and step more for each try from the from-th in a row (dry: the tries before this one
  // that failed), up to 1
  const pityChance = (rate, dry, from, step) => Math.min(1, rate + Math.max(0, dry + 2 - from) * step);
  const DROP_PITY = { STEP: 0.005, FROM: { 0.01: 100, 0.015: 75, 0.03: 50 } };
  const dropFrom = (rate) => DROP_PITY.FROM[rate] ?? Math.round(1.5 / rate);
  const dropOf = (gem) => { if (!gem) return null; try { return (NS.Mega?.DROPS || []).find((d) => [].concat(d.gem).includes(gem) && Array.isArray(d.fam)) || null; } catch { return null; } };
  const gemFound = (gem, shiny = false) => { try { return gemSum((shiny ? NS.Game.S.mega?.s : NS.Game.S.mega?.g)?.[gem]) > 0; } catch { return false; } };
  const dropsOn = () => { try { return (NS.Mega?.open ? !!NS.Mega.open() : true) && !!NS.Game.regionDone?.('kalos'); } catch { return false; } };
  const dropAt = (d, name, reg) => !d.at || d.at.some((a) => a === name || a === `${reg}:${name}` || a === `${reg}:*`);
  const indoorStep = (step, ch) => { try { return !!NS.DAYTIME.indoorNode({ ...step, ch }); } catch { return false; } };
  // A battle of a built run where the drop can fall now: a wild node at one of its places, the node's conditions as the
  // game reads them holding its own, and its family among the node's Pokémon
  const nodeHas = (node, key) => { try { return previewConditions(node).has(key); } catch { return false; } };
  const dropHere = (d, node, reg, pool) => node?.type === 'wild' && dropAt(d, node.name, reg) && (!d.when || nodeHas(node, d.when)) && pool.some((e) => e.on && d.fam.includes(e.id));
  // Where a stone would drop in one region, a spot for each chapter reached with route steps at the drop's places whose
  // wild Pokémon hold its family (their names: at). On while the family is met there now under the drop's condition:
  // the family's battles a run meets there (exp) and the battles played by the last such step (upto). Off, for the
  // forecast, each step's needs and the condition (need: all of them) and the family's own conditions (any: one of
  // them), and the conditions not met now (when). Worked out again when the minute, the day phase or the chapter
  // changes. The queue farms them (stoneSpots) only once stones drop at all.
  let dropCache = { stamp: '', map: new Map() };
  // Where the queue farms a stone for its entry: in every open region on the side of the one it is filed under, as a
  // species is hunted (huntSpots), so it goes wherever the family comes most often where it drops (pickSpot); a spot's
  // stone at its spot (spotPlaces)
  const stoneSpots = (gem, reg) => (dropsOn() ? sideRegions(reg).flatMap((k) => [...dropPlaces(gem, k), ...spotPlaces(gem, k)]) : []);
  function dropPlaces(gem, reg) {
    const d = dropOf(gem), adv = ADV();
    if (!d) return [];
    let phase = '';
    try { phase = NS.DAYTIME.phase().key; } catch {}
    // A berry starting or ending changes the draw at once, as in sourceIndex
    const boost = (rareBerry(reg)?.key || '') + ':' + berryMult('dex', reg);
    const stamp = [adv.unlocked | 0, adv.chapter, phase, Math.floor(Date.now() / 60000)].join('|'), key = gem + '|' + reg + '|' + boost;
    if (dropCache.stamp !== stamp) dropCache = { stamp, map: new Map() };
    if (dropCache.map.has(key)) return dropCache.map.get(key);
    const CH = NS.STORY.CHAPTERS, out = [];
    for (let ch = 0; ch <= (adv.unlocked | 0) && ch < CH.length; ch++) {
      if (!CH[ch] || CH[ch].league || regionOfCh(ch) !== reg) continue;
      const steps = (CH[ch].steps || []).filter((s) => s.kind === 'route'), { by } = battlesBy(ch);
      let r = null;
      steps.forEach((step, i) => {
        if (step.wild === 0 || !dropAt(d, step.name, reg) || (d.when && indoorStep(step, ch))) return;
        const fam = stepPool(ch, steps, i).filter((e) => d.fam.includes(e.id));
        const live = fam.filter((e) => e.on || Array.isArray(e.any));
        if (!live.length) return;
        r ||= { ch, on: false, exp: 0, upto: 0, offExp: 0, offUpto: 0, when: new Set(), occ: [], at: [] };
        if (!r.at.includes(step.name)) r.at.push(step.name);
        const wild = +step.wild || 0, share = fam.reduce((s, e) => s + (e.on ? +e.pct || 0 : 0), 0), wx = weatherAt(step, ch);
        if (share > 0 && (!d.when || condAt(d.when, null, wx))) { r.on = true; r.exp += wild * share; r.upto = Math.max(r.upto, by.get(step) || 0); return; }
        const need = [...new Set([...stepNeeds(step), ...(d.when ? [d.when] : [])])];
        // The rare-family berry ruling the family out (held) keeps it off until the berry ends; the rest's conditions count
        const held = live.filter((e) => e.held), rest = live.filter((e) => !e.held);
        const any = rest.some((e) => !e.any?.length) ? [] : [...new Set(rest.flatMap((e) => e.any))];
        for (const k of [...need.filter((k) => !condAt(k, null, wx)), ...(any.some((k) => condAt(k, null, wx)) ? [] : any)]) r.when.add(k);
        r.occ.push({ step, need, any, ...(held.length && !rest.length && { until: held[0].until }) });
        if (held.length) r.held = held[0].held;
        r.offExp += wild * fam.reduce((s, e) => s + (+(e.plain ?? e.pct) || 0), 0);
        r.offUpto = Math.max(r.offUpto, (by.get(step) || 0) + (stepWhen(step).length ? wild + (+step.trainers || 0) : 0));
      });
      if (r) out.push(r);
    }
    dropCache.map.set(key, out);
    return out;
  }
  // The battles still to win where and when it drops before the stone (of the kind asked) falls, as the game's rolls
  // fall; the stones the drop can give change as it gives them. null when it cannot be told.
  const leftCache = new Map();
  function dropLeft(gem, want = false) {
    const d = dropOf(gem), G = NS.Game;
    if (!d || gemFound(gem, want) || typeof G.fixedRoll !== 'function') return null;
    const tag = d.tag || d.gem, rate = +d.rate || 0, gems = [].concat(d.gem), first = NS.Mega?.SHINY_FIRST ?? 0.1;
    const n0 = Math.max(0, Math.floor(+G.S.mega?.n?.[tag] || 0)), got = gems.map((k) => [gemFound(k), gemFound(k, true)]), nd = G.S.mega?.nd;
    let dry = nd && typeof nd === 'object' && Object.prototype.hasOwnProperty.call(nd, tag) ? +nd[tag] || 0 : got.flat().some(Boolean) ? 0 : n0;
    const key = [gem, want, n0, dry, got.flat().map(Number).join('')].join('|'), from = dropFrom(rate);
    if (leftCache.has(key)) return leftCache.get(key);
    let out = null;
    try {
      for (let n = n0; n < n0 + DROP_SCAN && rate > 0; n++) {
        const left = gems.filter((_, i) => !(got[i][0] && got[i][1]));
        if (!left.length) break;
        if (G.fixedRoll('gem:' + tag, n) >= pityChance(rate, dry, from, DROP_PITY.STEP)) { dry++; continue; }
        dry = 0;
        const k = left[Math.min(left.length - 1, Math.floor(G.fixedRoll('gem:' + tag, n, 1) * left.length))], f = got[gems.indexOf(k)];
        const shiny = f[0] ? true : f[1] ? false : G.fixedRoll('gem:' + tag, n, 2) < first;
        f[shiny ? 1 : 0] = true;
        if (k === gem && shiny === want) { out = n - n0 + 1; break; }
      }
    } catch {}
    if (leftCache.size > 50) leftCache.clear();
    leftCache.set(key, out);
    return out;
  }

  // ---------- Mega Stones found at an item spot (Mega.SPOTS) ----------
  // Once the Kalos League is won, a run built in a chapter with the route step a spot names (at: "region:Place") tries
  // for its stone, once per run, while the team holds the Pokémon it lists (as base forms), its condition (when) holds
  // on that step, none of it waits there and it is not found both ways, and SPOT_GAP battles have started since the
  // last try (S.mega.qb, the battle count then). Each try takes the next number of the stone's count (S.mega.q):
  // fixedRoll('spot:'+gem, n, 0) under the spot's chance finds it, the shiny one when the normal one is found, the
  // normal one when the shiny one is, else when fixedRoll(…, n, 1) is under SHINY_FIRST. The chance is SPOT_RATE, which
  // goes up by SPOT_PITY.STEP for each try from the SPOT_PITY.FROM-th in a row that found nothing (pityChance, as
  // v0.6.252 has it; Mega's own constant, not exported), up to 1: the save keeps that run (S.mega.qd, back to 0 at a
  // find); with none yet the game starts it at the stone's count while neither kind is found, else at 0. Found, it waits
  // on that step (S.mega.wait) as an item of every run until picked up. So the tries still to go are known. Read only:
  // Mega.spot counts, Mega.spotChance sets the run up, and Game.teamMons trims the road team, so none is called.
  const SPOT_PITY = { FROM: 35, STEP: 0.005 };
  const BATTLE_NODES = new Set(['wild', 'trainer', 'gym', 'static']);
  const spotOf = (gem) => { try { return (NS.Mega?.SPOTS || []).find((p) => p?.gem === gem && typeof p.at === 'string' && p.at.includes(':')) || null; } catch { return null; } };
  const spotRegion = (p) => p.at.slice(0, p.at.indexOf(':')), spotStep = (p) => p.at.slice(p.at.indexOf(':') + 1);
  // The kind of the stone waiting at its spot (true: shiny), as Mega.waitingAt files it; undefined while none waits
  function spotWaiting(gem) {
    const m = NS.Game.S?.mega, wait = m?.wait && typeof m.wait === 'object' && !Array.isArray(m.wait) ? m.wait : {};
    if (Object.prototype.hasOwnProperty.call(wait, gem)) return !!wait[gem];
    return m?.spot?.key === gem ? !!m.spot.shiny : undefined;
  }
  // Battles still to start before a run built tries again; 0 when the next one does
  function spotGap(gem) {
    const S = NS.Game.S || {}, b = Math.max(0, Math.floor(+S.stats?.battles || 0)), qb = +S.mega?.qb?.[gem];
    return Number.isFinite(qb) && b >= qb ? Math.max(0, (+NS.Mega?.SPOT_GAP || 0) - (b - qb)) : 0;
  }
  // Between two tries a spot's stone rests, letting the queue's other targets on its side go first (queuePlan,
  // stoneDue): until the battles between tries have started (spotGap), and then, away from a chapter of its spot, until
  // the run the queue plays is through with its targets (freeSpots), so that run is not cut short. spotFreed holds,
  // for each stone let go, its last try then (S.mega.qb), kept for this page.
  const spotFreed = new Map();
  const spotIn = (p, ch) => Number.isInteger(ch) && !NS.STORY.CHAPTERS[ch]?.league && regionOfCh(ch) === spotRegion(p)
    && (NS.STORY.CHAPTERS[ch]?.steps || []).some((s) => s.kind === 'route' && s.name === spotStep(p));
  function spotRests(gem) {
    const p = spotOf(gem);
    if (!p || spotWaiting(gem) !== undefined) return false;
    if (spotGap(gem) > 0) return true;
    const qb = NS.Game.S?.mega?.qb?.[gem];
    return qb != null && spotFreed.get(gem) !== qb && !spotIn(p, ADV()?.chapter);
  }
  // At the end of a run the queue played: each queued spot's stone that rested only for that run can try again
  function freeSpots() {
    let freed = false;
    for (const e of pendingQueue()) {
      if (!e.gem || spotGap(e.gem) > 0 || !spotRests(e.gem)) continue;
      spotFreed.set(e.gem, NS.Game.S.mega.qb[e.gem]);
      freed = true;
    }
    return freed;
  }
  // Whether two chapters are on one side of the game's PCs (sideRegions)
  const sameSide = (a, b) => { try { return NS.Game.groupOf(regionOfCh(a)) === NS.Game.groupOf(regionOfCh(b)); } catch { return true; } };
  // Whether the team a run is built with holds every Pokémon the spot lists
  function spotTeamOk(p) {
    const base = (id) => { try { return NS.FORMS?.baseOf?.(id) ?? id; } catch { return id; } };
    const have = new Set(teamIdsNow().map(base));
    return (p.team || []).every((id) => have.has(id));
  }
  // The tries still to go before the stone of that kind is found, as the game's rolls fall: 0 while it waits at its
  // spot, one of the other kind waiting counting as found. null when that kind is found or it cannot be told.
  const spotLeftCache = new Map();
  function spotLeft(gem, want = false) {
    const p = spotOf(gem), G = NS.Game, rate = +NS.Mega?.SPOT_RATE || 0, first = NS.Mega?.SHINY_FIRST ?? 0.1;
    if (!p || gemFound(gem, want) || typeof G.fixedRoll !== 'function') return null;
    const waits = spotWaiting(gem);
    if (waits === want) return 0;
    const got = [gemFound(gem) || waits === false, gemFound(gem, true) || waits === true], qd = G.S.mega?.qd;
    const n0 = Math.max(0, Math.floor(+G.S.mega?.q?.[gem] || 0));
    let dry = qd && typeof qd === 'object' && Object.prototype.hasOwnProperty.call(qd, gem) ? +qd[gem] || 0 : got[0] || got[1] ? 0 : n0;
    const key = [gem, want, n0, dry, got.map(Number).join('')].join('|');
    if (spotLeftCache.has(key)) return spotLeftCache.get(key);
    let out = null;
    try {
      for (let n = n0; n < n0 + DROP_SCAN; n++) {
        if (G.fixedRoll('spot:' + gem, n, 0) >= pityChance(rate, dry, SPOT_PITY.FROM, SPOT_PITY.STEP)) { dry++; continue; }
        dry = 0;
        const shiny = got[0] ? true : got[1] ? false : G.fixedRoll('spot:' + gem, n, 1) < first;
        if (shiny === want) { out = n - n0 + 1; break; }
        got[shiny ? 1 : 0] = true;
      }
    } catch {}
    if (spotLeftCache.size > 50) spotLeftCache.clear();
    spotLeftCache.set(key, out);
    return out;
  }
  // Where the queue farms a spot's stone in one region: each chapter reached with its route step. On while a run built
  // there now tries for it (the team holds what it lists, its condition holds on the step) or picks it up (one waits,
  // whatever the team and the condition); a run counts as one try (exp) for the SPOT_GAP battles between tries, or for
  // the battles to the step while one waits (upto). Off, for the forecast, the step's needs and the condition (need)
  // and those not met now (when). None while the team lacks what it lists, which no clock changes.
  function spotPlaces(gem, reg) {
    const p = spotOf(gem), adv = ADV();
    if (!p || spotRegion(p) !== reg) return [];
    const waits = spotWaiting(gem) !== undefined;
    if (!waits && !spotTeamOk(p)) return [];
    const CH = NS.STORY.CHAPTERS, name = spotStep(p), when = waits ? null : p.when || null, gap = +NS.Mega?.SPOT_GAP || 0, out = [];
    for (let ch = 0; ch <= (adv.unlocked | 0) && ch < CH.length; ch++) {
      if (!CH[ch] || CH[ch].league || regionOfCh(ch) !== reg) continue;
      const step = (CH[ch].steps || []).find((s) => s.kind === 'route' && s.name === name);
      if (!step || (when && indoorStep(step, ch))) continue;
      const wx = weatherAt(step, ch), upto = waits ? battlesBy(ch).by.get(step) || 0 : gap;
      const need = [...new Set([...stepNeeds(step), ...(when ? [when] : [])])], off = need.filter((k) => !condAt(k, null, wx)), on = !off.length;
      out.push({ ch, on, exp: on ? 1 : 0, upto: on ? upto : 0, offExp: 1, offUpto: upto, when: new Set(off), occ: on ? [] : [{ step, need, any: [] }], at: [name] });
    }
    return out;
  }

  // The region a stone is filed under, as a species is (queueReg): a spot's stone, its spot's while open; else of the
  // open regions whose runs meet its family where it drops, the current one, else the one that meets it most per
  // battle; null while none does, as for a species with no source in an open region. It is farmed in every open
  // region on that side (stoneSpots). Before the Kalos League the stone can be queued already, and waits for it.
  function stoneReg(gem) {
    const p = spotOf(gem);
    if (p) return regionOpen(spotRegion(p)) ? spotRegion(p) : null;
    const here = curRegion();
    let best = null;
    for (const { key } of NS.STORY.REGIONS || []) {
      if (!key || !regionOpen(key)) continue;
      const spots = dropPlaces(gem, key);
      if (!spots.length) continue;
      const rate = key === here ? Infinity : Math.max(...spots.map(shownRate));
      if (!best || rate > best.rate) best = { key, rate };
    }
    return best?.key ?? null;
  }
  // Whether the queue can go for that kind of a stone: not found, and dropped in an open region or given by its
  // chapter's Mega Raid
  const stoneCan = (gem, shiny) => !gemFound(gem, shiny) && (stoneReg(gem) != null || raidGives(gem, shiny));
  // Queued under its Mega's id while not found, the shiny one apart: in the region where it drops, else in its Mega
  // Raid's
  function enqueueStone(gem, shiny = false) {
    if (!NS || !ADV()) return false;
    const mega = (NS.MEGA_GEMS || []).find((g) => g.key === gem)?.mega;
    if (!Number.isInteger(mega) || gemFound(gem, shiny) || stoneQueued(gem, shiny)) return false;
    const reg = stoneReg(gem) ?? (raidGives(gem, shiny) ? raidOf(gem).reg : null);
    if (!reg) return false;
    const e = { id: mega, reg, gem, ...(shiny && { shiny: true }) };
    queue.push(e);
    placeNew([e]);
    return true;
  }
  // A stone's queue button, as the one queue button does: takes its queued entry out again, else adds it
  function toggleStone(gem, shiny) {
    if (!stoneQueued(gem, shiny)) return enqueueStone(gem, shiny);
    queue = queue.filter((e) => e.gem !== gem || !!e.shiny !== shiny);
    saveQueue();
    spotCache.stamp = '';
    return true;
  }
  // A found stone of a kind still in the bag (S.mega g/s [in the bag, used]) and who takes it, by the game's own checks
  // (Mega.why, read here from the save: Mega's getters write it): its base species of its colour, ranked or not since
  // v0.6.2, not at the Daycare, out in the Underground or in a trade (a world trade's too, since v0.6.24), and during
  // an expedition (S.link) from the stone's
  // side; none once that Mega of that colour is held there. The highest level that can ('ok'); else one that can once
  // back ('away'); else the one to catch ('need'): for a normal stone the queue's entry for it (dexSource, none while the
  // species is held where the queue hunts), for a shiny one the shiny target steering can go for (shinyForm).
  function stoneUse(gem, shiny) {
    const G = NS.Game, S = G.S, def = (NS.MEGA_GEMS || []).find((g) => g?.key === gem);
    if (!def || !Number.isInteger(def.mega) || !gemReady((shiny ? S.mega?.s : S.mega?.g)?.[gem])) return null;
    let base = def.mega;
    try { base = NS.FORMS?.baseOf?.(def.mega) ?? def.mega; } catch {}
    // Each Pokémon once, where Mega.why finds it first
    const list = (x) => (Array.isArray(x) ? x : []), seen = new Map();
    const put = (m, at) => { if (m && typeof m === 'object' && !seen.has(m.uid ?? m)) seen.set(m.uid ?? m, { m, at }); };
    for (const x of list(S.pension?.mons)) put(x?.mon, 'daycare');
    for (const x of list(S.under?.slots)) for (const m of list(x?.mons)) put(m, 'under');
    for (const m of [S.tradeOut?.mon, ...list(S.worldOuts).map((x) => x?.mon), S.tradeIn?.mon, ...list(S.mktOut).map((x) => x?.mon)]) put(m, 'trade');
    for (const m of list(S.mons)) put(m, null);
    const side = (reg) => { if (!S.link) return true; try { return G.groupOf(reg) === G.sideOf(def.region || 'kalos'); } catch { return true; } };
    const mine = [...seen.values()].filter(({ m }) => !m.shiny === !shiny && side(m.reg));
    if (mine.some(({ m }) => m.id === def.mega)) return { k: 'held', mega: def.mega };
    const fit = mine.filter(({ m }) => m.id === base).sort((a, b) => (+b.m.level || 0) - (+a.m.level || 0));
    const ok = fit.find((e) => !e.at);
    if (ok) return { k: 'ok', mon: ok.m };
    if (fit.length) return { k: 'away', mon: fit[0].m, where: fit[0].at };
    if (shiny) {
      const form = shinyForm(base);
      return { k: 'need', base, pick: form ? form.id : null, picked: !!form && shinyPicks.has(form.id) };
    }
    const src = dexSource(base, ownedIn(base, queueReg));
    return { k: 'need', base, add: src.add, queued: src.queued };
  }

  // ---------- Mega Raids of the chapters (game v0.6.1) ----------
  // Once Mega Evolution is open and the Kalos League won (dropsOn), each raid of MegaChapters.RAIDS comes up on its
  // chapter's step for one weather slot (an hour) now and then, once that chapter is reached: the game counts the slots
  // back from one, up to 16, where WEATHER.chance('mraid:'+key, slot) falls under MEGA_CHAPTER.EVENT, and the raid is up
  // when that count is odd. One bound to a weather (when) is up only in it: the slot puts that weather on the step,
  // unless the chapter's own weather or a roamer's holds the step then, as the game's forecast (WEATHER.hours) shows.
  // The raid that only gives its shiny stone (shiny) is gone once that stone is found. Each win moves the raid's count
  // (S.mega.r[key]) on, and the count fixes the fight: fixedRoll('mraid:'+key, count, 0) under MEGA_CHAPTER.SHINY makes
  // the boss shiny (that raid's always is, and since v0.6.24 every raid's once its normal stone is found), and
  // fixedRoll(…, count, 1) under the stone's chance drops the stone of the boss's kind, unless that one is found
  // already. The chance (MegaChapters.gemChance) is the raid's own rate when it has one; else MEGA_CHAPTER.GEM, which
  // goes up by PITY.STEP for each win from the PITY.FROM-th in a row without the normal stone (SHINY_STEP from the
  // SHINY_FROM-th for a shiny boss and its stone; pityChance, as v0.6.252 has it), up to 1. The save keeps those runs
  // (S.mega.dry[key] {n, s}, counted while that stone is not found, back to 0 as it drops); with none yet the game
  // starts them from the raid's count (all its wins, their SHINY share for the shiny one). So the wins still to go for
  // either stone are known. Read only: the module's getters set up the save's Mega records, so they are not called on
  // the save (btFights asks them on a copy).
  const RAID_SCAN = 20000;
  const MC = () => { try { return NS.MegaChapters || null; } catch { return null; } };
  const raidOf = (gem) => { try { return (MC()?.RAIDS || []).find((r) => r.key === gem) || null; } catch { return null; } };
  const raidCount = (gem) => { try { return Math.max(0, Math.floor(+NS.Game.S.mega?.r?.[gem] || 0)); } catch { return 0; } };
  // Whether the raid gives that kind of its stone: the shiny raid only the shiny one
  const raidGives = (gem, shiny) => { const r = raidOf(gem); return !!r && (shiny || !r.shiny); };
  // The stone's chance at a fight, the boss shiny or not, after the given runs of wins without each kind's stone
  function raidChance(r, C, shiny, dry) {
    const base = +(r.gem ?? C.GEM) || 0, P = C.PITY;
    if (r.gem != null || !P) return base;
    const from = +(shiny ? P.SHINY_FROM : P.FROM) || 0, step = +(shiny ? P.SHINY_STEP : P.STEP) || 0;
    return pityChance(base, shiny ? dry.s : dry.n, from, step);
  }
  // The wins still to go before the raid drops that kind of its stone, the fights played out from the count as the
  // game plays them; null when it gives none of that kind, that one is found, or it cannot be told
  const raidLeftCache = new Map();
  function raidLeft(gem, shiny) {
    const r = raidOf(gem), G = NS.Game, C = NS.CONFIG?.MEGA_CHAPTER || {};
    if (!raidGives(gem, shiny) || gemFound(gem, shiny) || typeof G.fixedRoll !== 'function') return null;
    const sr = +C.SHINY || 0, n0 = raidCount(gem), rec = G.S.mega?.dry?.[gem], found = { n: gemFound(gem, false), s: gemFound(gem, true) };
    const dry = rec && typeof rec === 'object' ? { n: +rec.n || 0, s: +rec.s || 0 } : { n: n0, s: Math.floor(n0 * sr) };
    const key = `${gem}|${shiny}|${n0}|${dry.n}|${dry.s}|${found.n}`;
    if (raidLeftCache.has(key)) return raidLeftCache.get(key);
    let out = null;
    try {
      for (let n = n0; n < n0 + RAID_SCAN; n++) {
        const boss = !!r.shiny || found.n || G.fixedRoll('mraid:' + gem, n, 0) < sr, c = boss ? 's' : 'n';
        if (found[c]) continue;
        if (!(G.fixedRoll('mraid:' + gem, n, 1) < raidChance(r, C, boss, dry))) { dry[c]++; continue; }
        if (boss === shiny) { out = n - n0 + 1; break; }
        found[c] = true;
      }
    } catch {}
    if (raidLeftCache.size > 50) raidLeftCache.clear();
    raidLeftCache.set(key, out);
    return out;
  }
  // Whether the raid's slot is on, as the game counts it
  function raidOnAt(gem, slot) {
    const W = NS.WEATHER, ev = +NS.CONFIG?.MEGA_CHAPTER?.EVENT || 0;
    let k = 0;
    while (k < 16 && W.chance('mraid:' + gem, slot - k) < ev) k++;
    return k % 2 === 1;
  }
  // The raid's hours within the next 24, the one up now first ({ at, until, now }, on the game's clock); none while it
  // cannot come up. Kept for the slot.
  let raidTimeCache = { stamp: '', map: new Map() };
  function raidTimes(gem) {
    const r = raidOf(gem), M = MC(), adv = ADV();
    if (!r || !M || typeof NS.WEATHER?.chance !== 'function' || !dropsOn() || (r.shiny && gemFound(gem, true))) return [];
    const ms = Math.max(60000, +NS.CONFIG?.WEATHER?.SLOT_MS || HOUR), now = gameNow(), s0 = Math.floor(now / ms), stamp = `${s0}|${adv.unlocked | 0}`;
    if (raidTimeCache.stamp !== stamp) raidTimeCache = { stamp, map: new Map() };
    if (raidTimeCache.map.has(gem)) return raidTimeCache.map.get(gem);
    const out = [];
    try {
      const ch = M.chapterOf(gem), node = M.node(gem);
      if (Number.isInteger(ch) && ch >= 0 && ch <= (adv.unlocked ?? -1) && node) {
        const wx = r.when ? stepForecast(ch, node) : null;
        for (let i = 0; i < 24; i++) {
          const at = (s0 + i) * ms;
          if (raidOnAt(gem, s0 + i) && (!r.when || weatherIn(wx, Math.max(now, at)) === r.when)) out.push({ at: Math.max(now, at), until: at + ms, now: i === 0 });
        }
      }
    } catch {}
    raidTimeCache.map.set(gem, out);
    return out;
  }
  const raidUp = (gem) => (raidTimes(gem)[0]?.now ? raidTimes(gem)[0] : null);
  // A raid the queue set aside for the rest of its hour, and why: its best team wins too few (low, with p the
  // share), its search did not work out (sim), its team could not go in (team) or it kept losing (lost)
  const raidSkip = new Map();   // gem -> { until, why, p }
  const raidSkipped = (gem) => { const s = raidSkip.get(gem); return s && s.until > gameNow() ? s : null; };
  // A chapter's Mega Raid for the panel: k is off (stones do not drop yet), gone (its shiny stone, all it gives, found),
  // locked (its chapter not reached), now (until), next (at) or none within 24 hours
  function raidState(gem) {
    let ch = null;
    try { ch = MC().chapterOf(gem); } catch {}
    const r = raidOf(gem), first = raidTimes(gem)[0];
    if (!dropsOn()) return { k: 'off', ch };
    if (r?.shiny && gemFound(gem, true)) return { k: 'gone', ch };
    if (Number.isInteger(ch) && ch > (ADV()?.unlocked ?? -1)) return { k: 'locked', ch };
    if (!first) return { k: 'none', ch };
    return first.now ? { k: 'now', ch, until: first.until } : { k: 'next', ch, at: first.at };
  }
  // When it is up, or why the queue is not in it this hour; here when the queue is in it or on its way
  function raidWhen(st, here, skip) {
    const t = T();
    if (st.k === 'now') return [here && t.raidFighting, t.raidNow(fmtAt(st.until)), !here && skip && t.raidSkipped(t.raidWhy(skip.why, skip.p, raidMin))].filter(Boolean).join(' · ');
    return st.k === 'next' ? t.raidNext(fmtAt(st.at)) : st.k === 'locked' ? t.raidLocked(placeName(st.ch)) : st.k === 'gone' ? t.raidGone : st.k === 'off' ? t.raidOff : t.raidNone;
  }
  // A queued stone's raid as the queue's pick: up now, giving that kind, not set aside
  function raidPick(e) {
    const up = e.gem && raidLeft(e.gem, !!e.shiny) != null ? raidUp(e.gem) : null;
    if (!up || raidSkipped(e.gem)) return null;
    let zone = null;
    try { zone = MC().zoneId(e.gem); } catch {}
    return Number.isInteger(zone) ? { id: e.id, reg: e.reg, ch: null, ph: null, zone, gem: e.gem, ...(e.shiny && { shiny: true }), raid: e.gem, until: up.until } : null;
  }

  // ---------- Roaming legendaries ----------
  // The game keeps each roamer's chapter in the save (S.roam.at[id] = { ch, until }) and shows it on its own map.
  // Every run in that chapter puts the roamer on one outdoor wild node. Once `until` passes, the game's 30-second
  // weather tick moves it to a random chapter of its region. Read the save only; never call Roaming.update().
  const ROAM = () => { try { return NS.CONFIG?.ROAMING || null; } catch { return null; } };
  const gameNow = () => { try { return NS.Game.time(); } catch { return Date.now(); } };
  function roamInfo(id) {
    const g = ROAM()?.GROUPS?.find((x) => x.ids?.includes(id)) || null;
    const S = NS.Game.S, R = S.roam || {};
    const unlocked = !!g && (typeof g.unlock === 'string' ? !!S.adv?.badges?.includes(g.unlock) : !!S.dex?.[g.unlock]);
    return { id, regions: g?.regions || [], unlocked, caught: !!R.caught?.includes(id), at: R.at?.[id] || null };
  }
  const roamFree = (id) => { const r = roamInfo(id); return r.unlocked && !r.caught; };
  const roamList = () => (ROAM()?.GROUPS || []).flatMap((g) => g.ids.map(roamInfo)).filter((r) => r.unlocked);
  // The chapter where a free roamer can be met now, in any region you can enter; null while it moves
  function roamChapter(id) {
    const r = roamInfo(id), ch = r.at?.ch;
    return r.unlocked && !r.caught && r.at && r.at.until > gameNow() && Number.isInteger(ch) && ch >= 0 &&
      ch <= (ADV().unlocked | 0) && regionOpen(regionOfCh(ch)) ? ch : null;
  }
  const isRoamer = (id) => !!ROAM()?.GROUPS?.some((g) => g.ids?.includes(id));
  // A roamer has no spawn table. Each run of the chapter the save puts it in meets it once, and a run built
  // before it moved still meets it on the node that holds it.
  function roamSpots(id) {
    if (!roamFree(id)) return [];
    const adv = ADV(), cur = adv.node | 0, nodes = Array.isArray(adv.nodes) ? adv.nodes : [], out = [];
    const spot = (ch, upto) => ({ ch, on: true, exp: 1, upto, when: new Set(), occ: [] });
    const at = nodes.findIndex((n, i) => i >= cur && n?.type === 'wild' && n.roamer === id);
    if (at >= 0) out.push(spot(adv.chapter, nodes.slice(cur, at + 1).filter((n) => n?.type === 'wild' || n?.type === 'trainer').length));
    const ch = roamChapter(id);
    if (ch != null && !out.some((s) => s.ch === ch)) out.push(spot(ch, battlesBy(ch).total));
    return out;
  }
  // It has just left its chapter; the game's next weather tick sets it down again, so wait rather than move on
  function roamLanding(id) {
    const r = roamInfo(id), now = gameNow();
    return r.unlocked && !r.caught && r.regions.some(regionOpen) && !!r.at && r.at.until <= now && now - r.at.until < 120000;
  }
  // Runs that keep missing a target: try other entries for a while. A roamer is skipped until the game moves it.
  const skipFor = (id) => { const at = isRoamer(id) && roamInfo(id).at; return at ? Math.max(60000, at.until - gameNow()) : 10 * 60000; };

  // ---------- Legend zones (game v0.6.1) ----------
  // A legend zone (the legendary panels on the map) holds one legendary, or one of its forms a week. Once you go in, the
  // game repeats the zone by itself, win or lose, until that Pokémon is caught or the zone's time window shuts, then goes
  // back to the chapter you came from. The queue goes in only in the game's own "open" state: a wall inscription, a
  // closed time or moon window and an unmet condition wait for you or the clock (Kalos adds a Cell count, hatched eggs,
  // knock-outs and an Elite item; the game's own progress text says which). The world boss is not hunted, nor the
  // Legendary Mega Raid (LegendZones.MEGA_ZONES, which zoneOf also returns: never "open", a weekly Elite-like raid) or a
  // chapter's Mega Raid (mch), whose boss cannot be caught.
  const LZ = () => { try { return NS.LegendZones || null; } catch { return null; } };
  const zoneFor = (id) => { try { const z = LZ()?.zoneOf(id); return z && !z.wb && !z.mega && !z.mch ? z : null; } catch { return null; } };
  // LegendZones' state and progress write the save as they read it: the doors' record made (zoneDoors), an egg count's
  // start marked (questFrom, as questEggs does) and the week's Aurora form drawn (aurora). Asked on a copy holding
  // those (the game's sandbox, which refuses to nest), the save is left as it is.
  const zoneRead = (fn) => { const S = NS.Game.S; return NS.Game.sandbox({ ...S, adv: S.adv && { ...S.adv, questFrom: { ...S.adv.questFrom } } }, fn); };
  // The legend a zone is fought for (LegendZones.foe) read without drawing it: of a zone of forms, the week's form the
  // game drew, else its first form while not registered, else the one form left; null while the game has yet to draw
  // among more, which it does as the zone is shown or gone into
  function zoneFoe(z) {
    if (z.boss != null) return z.boss;
    if (!z.forms) return z.id;
    const S = NS.Game.S, left = z.forms.filter((f) => !S.dex?.[f]);
    if (S.aurora?.week === NS.Tower.weekKey()) return S.aurora.id;
    if (!left.length) return z.id;
    return left.includes(z.forms[0]) ? z.forms[0] : left.length === 1 ? left[0] : null;
  }
  const ZONE_LOSSES = 5;
  let zoneRun = null;          // the zone the queue went into on this page: { ref, zone, foe, back, where, nodes, lost, tries }; at a ✦ step cx, wins, most
  const zoneLost = new Set();  // Pokémon it gave up on, until queue hunting is switched off and on
  // A zone whose team the queue could not make ready (zoneTeamTick), set aside for an hour, and why (as raidSkip): the
  // best team that can go in wins too few (low, with p the share), its search did not work out (sim), or that team
  // could not go in (team)
  const zoneSkip = new Map();  // zone id -> { until, why, p }
  const zoneSkipped = (zid) => { const s = zoneSkip.get(zid); return s && s.until > gameNow() ? s : null; };
  // The zone's own team as the save holds it, and of it those the game drops from it for good the next time it reads it,
  // as going in or showing the zone's page does (Game.eventTeam): any not in the box now (at the daycare, out in the
  // Underground, in a trade) or kept out of the zone by the region's rules (Game.can); each as the Pokémon where it is,
  // for its name
  function zoneDrops(z) {
    const G = NS.Game, S = G.S, team = S.eventTeams?.[`zone:${z.id}`], list = (x) => (Array.isArray(x) ? x : []);
    if (!Array.isArray(team)) return [];
    const out = team.filter((u) => { const m = G.getMon(u); try { return !m || G.can(m, 'zone', z.id) != null; } catch { return false; } });
    if (!out.length) return out;
    const all = [...list(S.mons), ...list(S.pension?.mons).map((x) => x?.mon), ...list(S.under?.slots).flatMap((x) => list(x?.mons)), S.tradeOut?.mon, ...list(S.worldOuts).map((x) => x?.mon), S.tradeIn?.mon, ...list(S.mktOut).map((x) => x?.mon)];
    return out.map((u) => all.find((m) => m?.uid === u) || { uid: u });
  }
  // The zone's own team holds none the game would keep (none set, or all of it dropped): going in, the game sends the
  // main team, a team in training as like as not
  const zoneBare = (z, drops) => { const team = NS.Game.S.eventTeams?.[`zone:${z.id}`]; return !Array.isArray(team) || team.length <= drops.length; };
  // A queued Pokémon's zone, its state and this week's form; open when the queue may go in now. Its week (itsWeek): the
  // week's form is it, or the game has yet to draw one among more and it is one not registered, which the game draws as
  // the queue goes in. While the game would drop some of the zone's team (zoneDrops), or send the main team as the zone
  // has none (bare), the queue first puts a team in that can go (zoneTeamTick), and leaves the zone for its hour once
  // that did not work out (aside).
  function zoneInfo(id) {
    const z = zoneFor(id);
    if (!z) return null;
    let state = 'locked', foe = null;
    try { state = zoneRead(() => LZ().state(z)); foe = zoneFoe(z); } catch {}
    const lost = zoneLost.has(id), spent = !!z.forms && !!NS.Game.S.dex?.[id], drops = zoneDrops(z), bare = zoneBare(z, drops), aside = drops.length || bare ? zoneSkipped(z.id) : null;
    const itsWeek = foe === id || (foe == null && !!z.forms?.includes(id));
    return { zone: z, state, foe, itsWeek, lost, spent, drops, bare, aside, open: state === 'open' && itsWeek && regionOpen(z.region) && !lost && !spent && !aside };
  }
  const zoneName = (z) => (z.region && z.region !== curRegion() ? `${regionName(z.region)} · ` : '') + tr(z.zone || '');
  const legTries = (id) => { try { return +NS.Game.S.legTries?.[id] || 0; } catch { return 0; } };
  // Still in the zone the queue went into: the game keeps the same zone record while it repeats the zone
  const ownZone = (adv) => !!adv.zone && adv.zone === zoneRun?.ref;
  // When a closed zone's time or moon window opens next, within 24 hours
  function zoneNext(z) {
    const open = (t) => (z.moon ? condAt('night', t) && LZ().moon(t) === z.moon : z.when ? condAt(z.when === 'night' ? 'night' : 'day', t) : true);
    try { return changeTimes(gameNow()).find(open) ?? null; } catch { return null; }
  }

  // ---------- A legend zone's ✦ step, for the queue ----------
  // Past Elite V the game holds the zone's legend, shiny, at the ✦ step while the zone's Elite is open (chromaStage: 1
  // to beat it once, 2 to catch it, 3 once caught; the Legendary Mega Raid's own ✦ is not this). A zone of one of a
  // legend's forms (chromaOf: Genesect's Drives, since v0.6.24) has no Elite: its step is open at stage 2, once the
  // legend's shiny and the form are caught. The game fights it again after each loss, and at stage 2 after each win
  // whose Ball (ELITE.CHROMA.CATCH) does not catch, until the catch; it keeps the Balls thrown (cxOf: for a zone of
  // forms, this week's form's). A step queued from its Battles row ({ id: its zone, reg, cx }) goes while open
  // (cxPick), its team made ready first (cxTeamTick).
  function cxStage(id) { try { return +LZ()?.chromaStage(id) || 0; } catch { return 0; } }
  const cxTries = (id) => { try { return +zoneRead(() => LZ().cxOf(id))?.tries || 0; } catch { return 0; } };
  const cxWins = () => { try { return +NS.Game.S.stats?.wins || 0; } catch { return 0; } };
  const cxPct = () => +(100 * (NS.CONFIG.ELITE?.CHROMA?.CATCH || 0)).toFixed(2);
  const cxQueued = (id) => queue.some((e) => e.cx && e.id === id);
  // Its shiny legend, and whether its Elite is open now, asked on a copy as the zone's state is (zoneRead)
  function cxFoe(id) { try { const z = LZ().get(id); return (z && zoneRead(() => LZ().eliteFoe(z))) ?? id; } catch { return id; } }
  function cxOpen(id) { try { const z = LZ().get(id); return !!z && (z.chromaOf != null ? cxStage(id) === 2 : !!zoneRead(() => LZ().eliteOpen(z))); } catch { return false; } }
  // When a step its zone's time or moon window shuts opens next, within 24 hours
  function cxNext(id) {
    const st = cxStage(id);
    if ((st !== 1 && st !== 2) || cxOpen(id)) return null;
    try { const z = LZ().get(id); return z && zoneRead(() => LZ().eliteShown(z)) ? zoneNext(z) : null; } catch { return null; }
  }
  // A step set aside for an hour, and why (as zoneSkip): its best team wins too few (low, with p the share), its search
  // did not work out (sim), that team could not go in (team), or it lost too many fights in a row (lost)
  const cxSkip = new Map();  // zone id -> { until, why, p }
  const cxSkipped = (id) => { const s = cxSkip.get(id); return s && s.until > gameNow() ? s : null; };
  function cxPick(e) {
    const st = cxStage(e.id);
    return (st === 1 || st === 2) && !cxSkipped(e.id) && cxOpen(e.id) ? { id: e.id, reg: e.reg, ch: null, ph: null, zone: e.id, cx: st } : null;
  }
  // The ✦ row's queue button on Battles: takes the step's entry out again, else adds it while the game holds the step
  function toggleCx(id) {
    if (cxQueued(id)) { queue = queue.filter((e) => !(e.cx && e.id === id)); saveQueue(); return true; }
    const z = LZ()?.get(id), st = cxStage(id);
    if (!z?.region || (st !== 1 && st !== 2)) return false;
    const e = { id, reg: z.region, cx: true };
    queue.push(e);
    placeNew([e]);
    return true;
  }

  // ---------- When a waiting entry can be caught next ----------
  // Day phases, tides and seasons follow the clock. The game draws each chapter's weather per hour from a fixed
  // seed and forecasts it itself (WEATHER.hours, 24 hours ahead). Where a roamer moves next is drawn when it moves.
  const HOUR = 3600e3, AHEAD = 24 * HOUR;
  const CLOCK_KEYS = ['morning', 'day', 'night', 'tide-low', 'tide-high'];
  const isSeason = (k) => (NS.DAYTIME?.SEASONS || []).some((s) => s.key === k);
  // Like the game: a forced phase, or the first chapter until it is cleared (always day), holds whatever the clock says
  function phaseAt(t) {
    const D = NS.DAYTIME;
    if (t == null) { const k = D.phase().key; return k === 'night' ? 2 : k === 'morning' ? 0 : 1; }
    if (D.forced) return D.PHASES.findIndex((p) => p.key === D.forced);
    const adv = ADV();
    if (NS.STORY.CHAPTERS[adv.chapter]?.day && !(adv.unlocked > adv.chapter)) return 1;
    return D.indexAt(new Date(t));
  }
  // Whether a condition holds at time t (now when null); a weather key compares with the step's weather then
  function condAt(key, t = null, weather = null) {
    try {
      if (key === 'morning' || key === 'day' || key === 'night') { const i = phaseAt(t); return key === 'night' ? i === 2 : key === 'day' ? i !== 2 : i === 0; }
      if (key === 'tide-low' || key === 'tide-high') return NS.STORY.lowTide(t ?? undefined) === (key === 'tide-low');
      if (isSeason(key)) return NS.DAYTIME.season(t ?? undefined)?.key === key;
      return weather != null && weather === key;
    } catch { return false; }
  }
  // The game's own 24-hour weather forecast for one step, kept for the current hour
  let wxCache = { hour: -1, map: new Map() };
  function stepForecast(ch, step) {
    const hour = Math.floor(gameNow() / HOUR);
    if (wxCache.hour !== hour) wxCache = { hour, map: new Map() };
    const key = ch + '|' + step.kind + '|' + step.name;   // a fixed encounter can share its route's name, not its climate
    if (!wxCache.map.has(key)) {
      let list = null;
      try { list = NS.WEATHER.hours({ ch, name: step.name, bg: step.bg, climate: step.climate, indoor: step.indoor, areas: step.areas }, 24); } catch {}
      wxCache.map.set(key, Array.isArray(list) ? list : null);
    }
    return wxCache.map.get(key);
  }
  const weatherIn = (list, t) => { let key = null; for (const h of list || []) { if (!(h.at <= t)) break; key = h.key; } return key; };
  // Moments in the next 24 hours when a condition can change: weather hours (these hold midnight in Paris, where the
  // game's day and so the Friend Safari's type turn), tides, day phases, the season
  function changeTimes(now) {
    const end = now + AHEAD, out = new Set();
    const add = (t) => { if (t > now && t <= end) out.add(t); };
    const slot = Math.max(60000, +NS.CONFIG?.WEATHER?.SLOT_MS || HOUR), tide = Math.max(60000, +NS.STORY?.TIDE_MS || 3 * HOUR);
    for (let t = (Math.floor(now / slot) + 1) * slot; t <= end; t += slot) add(t);
    for (let t = (Math.floor(now / tide) + 1) * tide; t <= end; t += tide) add(t);
    const d = new Date(now);
    for (let day = 0; day <= 1; day++) for (const p of NS.DAYTIME?.PHASES || []) add(new Date(d.getFullYear(), d.getMonth(), d.getDate() + day, p.from).getTime());
    try { add(NS.DAYTIME.seasonUntil(now)); } catch {}
    return [...out].sort((a, b) => a - b);
  }
  // The first of those moments, or the end of a berry ruling it out (until), when one of the spot's steps gives the
  // species, or null
  function spotNext(spot, times) {
    let best = null;
    for (const o of spot.occ || []) {
      if (!o.any) continue;   // off for a reason the clock does not change
      const wx = [...o.need, ...o.any].every((k) => CLOCK_KEYS.includes(k) || isSeason(k)) ? null : stepForecast(spot.ch, o.step);
      const holds = (t) => { const w = weatherIn(wx, t); return !(t < o.until) && o.need.every((k) => condAt(k, t, w)) && (!o.any.length || o.any.some((k) => condAt(k, t, w))); };
      const at = (o.until != null ? [...times, o.until].sort((a, b) => a - b) : times).find((t) => (best == null || t < best) && holds(t));
      if (at != null) best = at;
    }
    return best;
  }
  // When an entry that cannot be caught now first can be, within 24 hours (cached per minute)
  let nextCache = { stamp: '', map: new Map() };
  function entryNext(e, spots) {
    const stamp = spotCache.stamp + '|' + Math.floor(Date.now() / 60000);
    if (nextCache.stamp !== stamp) nextCache = { stamp, map: new Map() };
    if (!nextCache.map.has(qKey(e))) {
      const times = changeTimes(gameNow());
      let best = null;
      // Of the places back at once, the one met most
      for (const s of spots || []) { const at = spotNext(s, times); if (at != null && (!best || at < best.at || (at === best.at && shownRate(s) > shownRate(best.spot)))) best = { at, spot: s }; }
      nextCache.map.set(qKey(e), best);
    }
    return nextCache.map.get(qKey(e));
  }
  // The waiting entry that can be caught soonest, for the status line; with the game's auto capture off, only a stone
  // or a ✦ step
  function soonest(plan) {
    const capOff = ADV().capture?.on === false;
    let best = null;
    for (const e of plan.entries) {
      if (capOff && !e.gem && !e.cx) continue;
      const spots = plan.idx.get(qKey(e)) || [], zone = e.cx ? null : zoneInfo(e.id);
      let at = null;
      if (e.cx) at = cxSkipped(e.id) ? null : cxNext(e.id);
      else if (zone) at = zone.state === 'closed' && !zone.lost ? zoneNext(zone.zone) : null;
      else if (!isRoamer(e.id) && !spots.some((r) => r.on)) at = entryNext(e, spots)?.at ?? null;
      if (at != null && (!best || at < best.at)) best = { id: e.id, gem: e.gem, ...(e.cx && { cx: true }), at };
    }
    return best;
  }
  // A moment's clock time, after "tomorrow" on another day than today, or than from's when given (a span's end)
  const fmtAt = (t, from = null) => {
    const d = new Date(t), hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    return d.toDateString() === new Date(from ?? gameNow()).toDateString() ? hm : `${T().tomorrow} ${hm}`;
  };

  // ---------- Automatic moves ----------
  let emptyRuns = 0, pausedByGuard = false, status = '', queued = null, lastSwitch = 0;
  // Queue misses belong to its current priority target and chapter, not to incidental targets in the run.
  let queueEmpty = null;
  // The newest chapter's run that was in progress when the queue wanted to leave; it is played out first
  let frontWait = null;
  // Runs in a row without an item step, counted per chapter. A chapter reaching here has item routes, so this only
  // trips when the game stops placing item steps there; another chapter or toggling the switch starts afresh. A run
  // misses the item steps that give a special item by chance, so those trip it only as often as bad luck alone would.
  const ITEM_EMPTY_RUNS = 10;
  let itemEmpty = null;
  const itemLimit = (r) => (r.missing ? emptyLimit(false, 1 - r.wants.reduce((s, w) => s * (1 - w.chance), 1)) : ITEM_EMPTY_RUNS);
  const itemPaused = (ch) => itemEmpty?.ch === ch && itemEmpty.count >= itemEmpty.limit;
  // The queue takes over from chapter replays, which follow targets, item steps or a set step
  const autoMode = () => (qauto ? 'queue' : itemAuto ? 'items' : stepAuto ? 'steps' : auto ? 'chapter' : null);
  // While shiny landing holds a run or moves for a shiny, every other mode waits, as it does while steering on holds
  // nothing but a shiny is still due on this run (runShiny); then the queue's stones, while one comes first in it;
  // after them, and after the queue, going back to the chapter they left comes first
  const moveMode = () => (landing ? 'shiny' : runShiny ? null : stoneDue() ? 'stones' : homeDue() ? 'back' : autoMode());
  // The queue's stones hold a Mega Raid they went into. Otherwise they come first, outside events, zones, Leagues and
  // towers, while the first entry of the queue that can be had now is a stone, but for a spot's stone resting between
  // tries (spotRests) while the queue's Pokémon can be had in a chapter on its side
  function stoneDue() {
    const adv = ADV();
    if (!adv) return false;
    if (zoneRun?.raid && ownZone(adv)) return true;
    if (!qauto || special(adv)) return false;
    const s = queuePlan(true).pick;
    if (!s) return false;
    const m = queuePlan().pick;
    if (!m) return true;
    if (!s.raid && spotRests(s.gem) && m.ch != null && m.zone == null && sameSide(m.ch, s.ch)) return false;
    return queueAt(s) < queueAt(m);
  }
  // Whether the game still owes the time away: still starting up (CatchUp.launching, from the title screen until the
  // catch-up of the time away is over), its catch-up held, pending or under way, or not begun yet after a start or
  // another screen (the game stamps lastTick every few seconds while the adventure plays). The catch-up plays that time on
  // the loops as they are while it runs, so nothing is moved, switched or eaten meanwhile.
  function catchUpOwed() {
    const CU = NS?.CatchUp, last = +NS?.Game?.S?.lastTick;
    return !!(CU?.launching || CU?.held || CU?.pending || CU?.busy) || (last > 0 && NS.Game.time() - last > 60000);
  }
  // On another screen, with the run at a gym yet to be beaten, the game stops the adventure (Screens.adventure.parked)
  // and plays the time away once you are back
  const advParked = () => { try { return !!NS.Screens.adventure.parked; } catch { return false; } };
  function canAutomate() {
    if (!rulesAccepted) return false;
    const adv = ADV(), mode = moveMode();
    if (!ownsGameLock() || !mode || !adv || document.hidden || restoring || catchUpOwed() || adv.paused) return false;
    // A horde (CONFIG.HORDE) is one battle of 5 wild Pokémon under one wild number, each caught as it falls: no move
    // cuts it short, which would hand that number back and lose the catches still to come. Only shiny steering leaving
    // a shiny still standing in it (to meet it again where a fresh run gives a target) may go.
    const b = adv.battle;
    if (b?.horde && !(mode === 'shiny' && landing?.live && b.enemies?.some((e) => e?.shiny && e.hp > 0))) return false;
    if (mode === 'shiny') return shinyAuto && !special(adv);
    if (mode === 'back' || mode === 'stones') return !special(adv) || ownZone(adv);
    // Inside an event, League, tower or legend zone nothing moves, except the queue leaving a zone it went into
    if (special(adv)) return mode === 'queue' && ownZone(adv);
    if (mode === 'queue') return adv.capture?.on !== false || !!queuePlan().pick;
    if (mode === 'items') return itemRoutes(adv.chapter).length > 0 && !itemPaused(adv.chapter);
    if (mode === 'steps') return true;
    return !pausedByGuard && picks.size > 0;
  }
  // Moves use the game's own calls: on the Adventure screen its buttons' handlers; on any other screen the call those
  // handlers make, so the game stays on the screen you are using.
  function moveTo(kind, ch) {
    if (kind === 'zone') return enterZone(ch);
    if (kind === 'cx') return enterCx(ch);
    if (!onAdventure()) return NS.Adventure.setChapter(ch) === true;
    if (kind === 'go') NS.Screens.adventure.goChapter(ch);
    else NS.Screens.adventure.restartChapter(ch);
    return true;
  }
  // The map's fight call for a legend zone or a chapter's Mega Raid, only while the game calls the zone open: the same
  // call would also open a wall inscription, which is yours to read
  function enterZone(id) {
    const L = LZ(), z = L?.get(id);
    if (!z || zoneRead(() => L.state(z)) !== 'open') return false;
    if (onAdventure()) NS.Screens.adventure.goZone(id); else NS.Adventure.startZone(id);
    const adv = ADV(), zone = adv.zone;
    if (zone?.id !== id || zone.riddle || zone.elite) return false;
    zoneRun = { ref: zone, zone: id, foe: zone.foe, back: Number.isInteger(zone.back) ? zone.back : adv.chapter, where: zoneName(z), nodes: adv.nodes, lost: 0, tries: legTries(zone.foe) };
    const mch = zone.mch || z.mch;
    if (mch) Object.assign(zoneRun, { raid: mch, wins: raidCount(mch), most: raidMost(raidGo?.gem === mch ? raidGo.p : null) });
    return true;
  }
  // The map's fight call for a zone's ✦ step (its tier, BT_CHROMA), only while the game holds the step open
  function enterCx(id) {
    const z = LZ()?.get(id), st = cxStage(id);
    if (!z || (st !== 1 && st !== 2) || !cxOpen(id)) return false;
    if (onAdventure()) NS.Screens.adventure.goZone(id, BT_CHROMA); else NS.Adventure.startZone(id, BT_CHROMA);
    const adv = ADV(), zone = adv.zone;
    if (zone?.id !== id || !zone.chroma) return false;
    zoneRun = { ref: zone, zone: id, foe: zone.foe, back: Number.isInteger(zone.back) ? zone.back : adv.chapter, where: zoneName(z), nodes: adv.nodes, lost: 0, cx: true, wins: cxWins(), most: raidMost(cxGo?.id === id ? cxGo.p : null) };
    return true;
  }
  function schedule(kind, ch, stillValid) {
    if (queued || !canAutomate()) return;
    const source = ADV(), nodes = source.nodes, chapter = source.chapter, mode = moveMode();
    queued = setTimeout(() => {
      queued = null;
      try {
        // Catch registration can change between watcher ticks and this callback.
        checkCatch();
        const adv = ADV();
        if (!canAutomate() || moveMode() !== mode || adv.nodes !== nodes || adv.chapter !== chapter || !stillValid()) return;
        if (!moveTo(kind, ch)) return;
        if (mode === 'shiny' || mode === 'queue' || mode === 'stones') noteHome(chapter, mode);
        lastSwitch = Date.now();
      } catch {}
    }, randInt(1500, 4000));
  }
  const cancelQueued = () => { clearTimeout(queued); queued = null; };

  // ---------- Back to the chapter you were on ----------
  // A chapter mode replays the chapter in front of it, and steering moves elsewhere for its own ends. Left there, the
  // mode would replay that chapter from then on, its run never ending for the game's ↻ loop to take you back. So the
  // chapter it left is kept: { ch, to, runs, sw, who }, to being where you are while away. It follows steering's moves,
  // the game moving on at the end of a run (adv.runs counts those, a move by hand does not) and a League's rooms, which a
  // defeat sends back to its first one without counting a run. Once steering lets go,
  // the move back comes first; either on its own also goes back. The queue picks its chapters and keeps none, for its
  // Pokémon and its stones alike. A move by hand, or another mode, drops it: the modes work where you are.
  let landHome = store.get('landHome', null);
  const chapterSwitch = () => (itemAuto ? 'items' : stepAuto ? 'steps' : auto ? 'chapter' : null);
  const homeWho = () => !!landHome && Number.isInteger(landHome.ch) && landHome.who === trainerKey();
  const homeOwned = () => (landHome.sw ?? null) === chapterSwitch() && !!(landHome.sw || shinyAuto);
  const homeDue = () => homeWho() && homeOwned() && !qauto && ADV()?.chapter === landHome.to;
  function setHome(h) {
    landHome = h;
    if (h) store.set('landHome', h); else store.del('landHome');
  }
  // After a move steering made from chapter `from`: to another chapter, or into a zone, which keeps its chapter. A
  // chain of moves keeps the first chapter left; a queue move drops it.
  function noteHome(from, mode) {
    const adv = ADV(), zone = !!adv.zone;
    if (adv.chapter === from && !zone) return;
    if (mode === 'queue' || mode === 'stones') { setHome(null); return; }
    const ch = homeWho() && landHome.to === from ? landHome.ch : from;
    setHome(ch === adv.chapter && !zone ? null : { ch, to: adv.chapter, runs: adv.runs | 0, sw: chapterSwitch(), who: trainerKey() });
  }
  function normHome() {
    const h = landHome, adv = ADV();
    if (!h || special(adv)) return;   // an event, zone, League or tower keeps the chapter it came from
    if (!homeWho() || !homeOwned() || adv.chapter === h.ch) { setHome(null); return; }
    const runs = adv.runs | 0;
    if (adv.chapter === h.to) { if (runs !== h.runs) setHome({ ...h, runs }); return; }
    let league = null;
    try { league = NS.STORY.leagueOf(h.to); } catch {}
    setHome(runs !== h.runs || league?.includes(adv.chapter) ? { ...h, to: adv.chapter, runs } : null);
  }
  function homeTick() {
    const adv = ADV(), h = landHome;
    if (special(adv) && !ownZone(adv)) { cancelQueued(); status = T().special; return; }
    if (adv.paused) { cancelQueued(); status = T().gamePaused; return; }
    status = T().backTo(placeName(h.ch));
    schedule('go', h.ch, () => landHome === h && homeDue());
  }

  function chapterTick(m) {
    if (!auto || qauto || !m || m.special) return;
    if (pausedByGuard) { status = T().paused; return; }
    if (m.adv.paused) { cancelQueued(); status = T().gamePaused; return; }
    if (!m.targetNow) { cancelQueued(); return; }
    const after = replayAt(m);
    if (m.cur <= after) { if (m.last >= 0) emptyRuns = 0; status = T().willReplay(after + 1); return; }
    const nodes = m.nodes, ch = m.ch, limit = emptyLimit(m.phOnly, m.chance);
    schedule('restart', ch, () => {
      const r = runInfo(picks);
      if (r.nodes !== nodes || r.ch !== ch || r.cur <= replayAt(r)) return false;
      if (r.last < 0 && !chapterSpecies(ch).some((s) => s.on && picks.has(s.id))) return false;
      if (r.last === -1 && ++emptyRuns > limit) { pausedByGuard = true; status = T().paused; return false; }
      return true;
    });
  }

  // Item replay: once the run passes its last item step, restart the chapter; a run without one restarts right away
  function itemTick() {
    const adv = ADV();
    if (special(adv)) { cancelQueued(); status = T().special; return; }
    if (adv.paused) { cancelQueued(); status = T().gamePaused; return; }
    const r = itemRun();
    if (!itemRoutes(r.ch).length) { cancelQueued(); status = T().itemNoRoute; return; }
    if (itemPaused(r.ch)) { status = itemEmpty.want ? T().itemWantPaused(itemEmpty.limit, itemEmpty.want) : T().itemPaused(itemEmpty.limit); return; }
    const after = replayAt(r);
    if (r.cur <= after) { status = T().willReplay(after + 1); return; }
    const { nodes, ch } = r;
    schedule('restart', ch, () => {
      const rr = itemRun();
      if (rr.nodes !== nodes || rr.ch !== ch || rr.cur <= replayAt(rr)) return false;
      if (itemEmpty?.ch !== ch) itemEmpty = { ch, count: 0, limit: ITEM_EMPTY_RUNS, want: null };
      if (rr.last >= 0) itemEmpty.count = 0;
      else {
        Object.assign(itemEmpty, { limit: itemLimit(rr), want: rr.missing ? wantText(rr.wants) : null });
        if (++itemEmpty.count >= itemEmpty.limit) return false;
      }
      return true;
    });
  }
  // Step replay: once the run passes the set step plus the extra steps, restart the chapter, targets or not. In a League
  // the steps count across its rooms, as the run strip shows them, and the run starts again at its first room, where a
  // defeat would send the team
  const stepReplayAt = (nodes) => stepAt - 1 + extraFor(nodes);
  function stepTick() {
    const adv = ADV();
    if (special(adv)) { cancelQueued(); status = T().special; return; }
    if (adv.paused) { cancelQueued(); status = T().gamePaused; return; }
    const nodes = Array.isArray(adv.nodes) ? adv.nodes : [], ch = adv.chapter, after = stepReplayAt(nodes), lg = leagueRooms(adv), off = lg ? lg.before.length : 0;
    if (off + Math.max(0, adv.node | 0) <= after) { status = T().willReplay(after + 1); return; }
    schedule('restart', lg ? lg.first : ch, () => { const a = ADV(); return a.nodes === nodes && a.chapter === ch && off + Math.max(0, a.node | 0) > stepReplayAt(nodes); });
  }

  // The game's own loop (↻ on the map) set on the chapter you are in: with nothing to hunt, the queue leaves you there for
  // the game to replay. The loop the hunt points at its chapter for a hidden tab (onHide) is not yours; until restoreLoops
  // puts yours back, none counts.
  function loopsHere(adv = ADV()) {
    if (!adv || store.get(LOOP_KEY, null)) return false;
    try { return (adv.loops || []).includes(NS.Adventure.loopKey ? NS.Adventure.loopKey(adv.chapter) : adv.chapter); } catch { return false; }
  }
  // The queue's Pokémon, or (stones) its Mega Stones while one comes first: a chapter where one is met or drops, a
  // legend zone, or a chapter's Mega Raid (raidTick). A run is played out for the queue's targets there of both kinds.
  function queueTick(stones = false) {
    const adv = ADV();
    if (!stones && !qauto) return;
    if (adv.paused) { cancelQueued(); status = T().gamePaused; return; }
    if (zoneRun && !ownZone(adv)) zoneRun = null;   // its zone ended: a catch, a shut window or a move away
    if (zoneRun) { zoneTick(adv); return; }
    if (special(adv)) { cancelQueued(); status = T().special; return; }
    const plan = queuePlan(stones);
    if (plan.pick?.raid) { raidTick(plan.pick); return; }
    if (plan.pick?.cx) { if (cxTeamTick(plan.pick)) return; }
    else if (plan.pick?.zone != null) {
      const zi = zoneInfo(plan.pick.id);
      if ((zi?.drops.length || zi?.bare) && zoneTeamTick(plan.pick, !zi.drops.length)) return;
    }
    if (!plan.pick) queueEmpty = null;
    const frontier = frontierChapter();
    if (adv.chapter !== frontier || !plan.pick || plan.pick.ch === adv.chapter) frontWait = null;
    // With the game's auto capture off, only roamers and legend zones can still be caught
    if (!plan.pick && !stones && adv.capture?.on === false) { cancelQueued(); status = T().qCaptureOff; return; }
    if (!plan.pick && stones) { cancelQueued(); return; }   // the stones have let go (stoneDue)
    if (!plan.pick) {
      // Nothing to be had now: push the newest chapter, in whichever region, and name the entry due next. A chapter you
      // set the game's loop on is kept instead: the game replays it until the queue has something again.
      const left = pendingQueue().length, next = left ? [soonest(plan), soonest(queuePlan(true))].filter(Boolean).sort((a, b) => a.at - b.at)[0] : null;
      const stay = loopsHere(adv), where = stay ? T().qStayLoop : T().qPushFront;
      status = !left ? T().qAllDone(where) : next ? T().qIdleNext(qName(next), fmtAt(next.at), where) : T().qIdle(where);
      if (!stay && adv.chapter !== frontier && !NS.STORY.CHAPTERS[frontier]?.league && Date.now() - lastSwitch > 15000) schedule('go', frontier, () =>
        frontierChapter() === frontier && !loopsHere() && !queuePlan().pick && !queuePlan(true).pick);
      return;
    }
    const { id, reg, ch, zone } = plan.pick;
    if (!queueEmpty || queueEmpty.id !== id || queueEmpty.ch !== ch) queueEmpty = { id, ch, count: 0 };
    const guard = queueEmpty;
    const name = qName(plan.pick), hunting = (c) => (plan.pick.gem ? T().qFarm : T().qHunting)(name, placeName(c));
    if (ch == null && zone == null) { cancelQueued(); status = T().qRoamMoving(name); return; }
    if (zone != null || adv.chapter !== ch) {
      // Switching chapters restarts the run at step 1, and a zone builds its own. In the newest chapter the run in
      // progress is played out first; any later run is left at once, so a short first step cannot make the switch
      // miss its moment.
      if (adv.chapter === frontier && (adv.node | 0) > 0) {
        if (!frontWait) frontWait = adv.nodes;
        if (frontWait === adv.nodes) { status = T().qWaitFront(name); return; }
      }
      status = zone != null ? T().qZoneGo(name, zoneName(plan.pick.cx ? LZ().get(id) : zoneFor(id))) : hunting(ch);
      if (Date.now() - lastSwitch < 15000) return;
      const cx = !!plan.pick.cx;
      schedule(cx ? 'cx' : zone != null ? 'zone' : 'go', zone ?? ch, () => {
        const a = ADV(), next = queuePlan(stones).pick;
        const latest = frontierChapter();
        const midRun = a.chapter === latest && (a.node | 0) > 0 && (!frontWait || frontWait === a.nodes);
        return next?.id === id && next.reg === reg && next.ch === ch && next.zone === zone && !!next.cx === cx && !midRun;
      });
      return;
    }
    // In the right chapter: replay after the last step that still has something from the queue, of either kind
    const targets = queueTargetsHere(ch);
    const r = runInfo(targets);
    const after = replayAt(r);
    const nextHit = r.hits.findIndex((hit, i) => i >= r.cur && hit.includes(id));
    status = nextHit < 0 ? hunting(ch) : T().nextHit(name, nextHit + 1, nextHit - r.cur);
    if (r.hits.some((hit) => hit.includes(id))) guard.count = 0;
    if (r.cur <= after) return;
    // Through with them: a spot's stone that rested for this run goes first if it can try again (freeSpots)
    if (freeSpots()) return;
    const nodes = r.nodes;
    schedule('restart', ch, () => {
      const a = ADV(), fresh = queuePlan(stones);
      if (a.nodes !== nodes || a.chapter !== ch || fresh.pick?.id !== id || fresh.pick.ch !== ch || queueEmpty !== guard) return false;
      const rr = runInfo(queueTargetsHere(ch));
      if (rr.cur <= replayAt(rr)) return false;
      if (rr.hits.some((hit) => hit.includes(id))) guard.count = 0;
      else if (++guard.count > emptyLimit(!!fresh.pick.ph, fresh.pick.chance)) { skipUntil.set(id + ':' + ch, Date.now() + skipFor(id)); queueEmpty = null; return false; }
      return true;
    });
  }
  // In a legend zone the queue went into. The game repeats it until the catch; a run that ends without a throw at the
  // legendary was lost. After ZONE_LOSSES lost runs in a row, go back to the chapter the zone came from and leave that
  // Pokémon until queue hunting is switched off and on again.
  function zoneTick(adv) {
    const run = zoneRun;
    if (run.raid) { raidRunTick(adv, run); return; }
    if (run.cx) { cxRunTick(adv, run); return; }
    const name = rawName(run.foe);
    if (!listed(run.foe)) {
      status = T().qZoneRemoved(name);
      schedule('go', run.back, () => zoneRun === run && ownZone(ADV()) && !listed(run.foe));
      return;
    }
    if (adv.nodes !== run.nodes) {
      run.lost = legTries(run.foe) > run.tries ? 0 : run.lost + 1;
      run.nodes = adv.nodes;
      run.tries = legTries(run.foe);
    }
    if (run.lost < ZONE_LOSSES) { cancelQueued(); status = T().qZoneIn(name, run.where); return; }
    status = T().qZoneOut(name);
    schedule('go', run.back, () => {
      if (zoneRun !== run || !ownZone(ADV())) return false;
      zoneLost.add(run.foe);
      return true;
    });
  }

  // ---------- The queue in a chapter's Mega Raid ----------
  // A queued stone's raid up now: the Battles search works out its best team on a copy of the save, as its button does
  // (btCompute, one search at a time, so one under way is waited for). When that team wins at least raidMin percent of
  // the search's fights it goes in as the raid's own team (btApply), and the queue goes into the raid. Else the raid is
  // set aside for the rest of its hour, as when its search does not work out or twice finds a team that cannot go in.
  let raidGo = null;   // { gem, until, key, before, tries, p }: the raid being made ready, for its hour
  function raidTick(pick) {
    const t = T(), gem = pick.raid, name = qName(pick);
    const aside = (why, p = null) => {
      raidSkip.set(gem, { until: pick.until, why, p });
      raidGo = null; cancelQueued();
      status = t.raidAside(name, t.raidWhy(why, p, raidMin));
    };
    const f = btFights().find((x) => x.kind === 'mch' && x.mch === gem);
    if (!f) { cancelQueued(); status = t.raidWait(name); return; }
    if (raidGo?.gem !== gem || raidGo.until !== pick.until) raidGo = { gem, until: pick.until, key: null, before: null, tries: 0, p: null };
    const r = btRes[f.key];
    if (raidGo.key !== f.key || r === raidGo.before) {
      cancelQueued();
      if (btJob) { status = btJob.key === f.key ? t.raidSim(name) : t.raidSimWait(name); return; }
      if (raidGo.tries >= 2) { aside('sim'); return; }
      Object.assign(raidGo, { key: f.key, before: r, tries: raidGo.tries + 1 });
      status = t.raidSim(name);
      btCompute(f.key);
      return;
    }
    if (!r?.best || r.update || r.failed || r.none || r.shut) { aside('sim'); return; }
    const p = r.best.n ? r.best.wins / r.best.n : 0;
    raidGo.p = p;
    if (p * 100 < raidMin) { aside('low', p); return; }
    const held = btHeld(f), uids = r.best.uids;
    if ((held.length !== uids.length || held.some((u, i) => u !== uids[i])) && !btApply(f.key, 'best')) {
      // A member gone or changed since the search: search again, once
      raidGo.key = null;
      if (raidGo.tries >= 2) aside('team');
      return;
    }
    status = t.raidGo(name, Math.round(p * 100));
    schedule('zone', pick.zone, () => stoneDue() && queuePlan(true).pick?.raid === gem);
  }
  // Fights in a row a raid's team may lose before the queue leaves: as many as a team winning p of them loses only once
  // in a hundred times, at least ZONE_LOSSES
  const raidMost = (p) => (p > 0 && p < 1 ? Math.max(ZONE_LOSSES, Math.ceil(Math.log(0.01) / Math.log(1 - p))) : ZONE_LOSSES);
  // In a raid the queue went into. The game fights it again, win or lose, while it is up, then goes back to the chapter
  // it came from by itself. The queue leaves earlier once no stone it is after is left there (found, out of the queue,
  // or the queue switched off), or once the team has lost run.most fights in a row, setting the raid aside for the rest
  // of its hour.
  function raidRunTick(adv, run) {
    const t = T(), gem = run.raid, want = () => (qauto ? pendingQueue().filter((e) => e.gem === gem && raidLeft(gem, !!e.shiny) != null) : []);
    const left = want();
    if (!left.length) {
      status = t.raidLeave(tr(itemName(gem)));
      schedule('go', run.back, () => zoneRun === run && ownZone(ADV()) && !want().length);
      return;
    }
    if (adv.nodes !== run.nodes) {
      const w = raidCount(gem);
      run.lost = w > run.wins ? 0 : run.lost + 1;
      run.wins = w; run.nodes = adv.nodes;
    }
    if (run.lost < run.most) {
      cancelQueued();
      status = t.raidIn(run.where, left.map((e) => t.raidWins(qName(e), raidLeft(gem, !!e.shiny))).join(' · '));
      return;
    }
    status = t.raidOut(tr(itemName(gem)), run.lost);
    schedule('go', run.back, () => {
      if (zoneRun !== run || !ownZone(ADV())) return false;
      raidSkip.set(gem, { until: raidUp(gem)?.until ?? gameNow() + HOUR, why: 'lost' });
      return true;
    });
  }
  // A lower share tries again the raids, legend zones and ✦ steps set aside for winning too few
  function setRaidMin(v) {
    raidMin = clampPct(v, raidMin);
    store.set('raidMin', raidMin);
    for (const skip of [raidSkip, zoneSkip, cxSkip]) for (const [k, s] of skip) if (s.why === 'low' && s.p * 100 >= raidMin) skip.delete(k);
  }

  // ---------- The queue at a legend zone whose team the game would cut, or that has none ----------
  // The zone's own team holds one that cannot go in now (zoneDrops), which the game would drop from that team for good
  // as it reads it; or it holds none the game would keep (bare), so the game sends the main team, a team in training as
  // like as not. So, as for a chapter's Mega Raid (raidTick), the Battles search works out the zone's best team, of
  // those in the box now that can go in (btCompute with home: one out on an expedition would be dropped as well; one
  // search at a time, so one under way is waited for). When that team wins at least raidMin percent of the search's
  // fights it goes in as the zone's team (btApply), the same Pokémon or not, the main team left as it is, and the queue
  // goes in as to any zone. Else the zone is set aside for an hour, as when its search does not work out or twice finds
  // a team that cannot go in; but a zone with no team of its own whose search cannot be had (none listed, a game update
  // waiting, a search that failed) is gone into with the main team, which costs nothing kept, and searched again an hour
  // on. True while it holds the queue; false to go in.
  let zoneGo = null;   // { zid, until, key, before, tries }: the zone whose team is being made ready, for its hour
  function zoneTeamTick(pick, bare = false) {
    const t = T(), zid = pick.zone, name = qName(pick);
    const aside = (why, p = null) => {
      zoneSkip.set(zid, { until: gameNow() + HOUR, why, p });
      zoneGo = null; cancelQueued();
      status = t.zoneAside(name, t.raidWhy(why, p, raidMin));
      return true;
    };
    const none = () => (bare ? false : aside('sim'));
    const f = btFights().find((x) => x.kind === 'zone' && x.id === zid);
    if (!f) return none();
    if (zoneGo?.zid !== zid || !(gameNow() < zoneGo.until)) zoneGo = { zid, until: gameNow() + HOUR, key: null, before: null, tries: 0 };
    const r = btRes[f.key], sim = bare ? t.zoneSimBare(name) : t.zoneSim(name);
    if (zoneGo.key !== f.key || r === zoneGo.before) {
      if (btJob) { cancelQueued(); status = btJob.key === f.key ? sim : t.raidSimWait(name); return true; }
      if (zoneGo.tries >= 2) return none();
      cancelQueued();
      Object.assign(zoneGo, { key: f.key, before: r, tries: zoneGo.tries + 1 });
      status = sim;
      btCompute(f.key, { home: true });
      return true;
    }
    if (!r?.best || r.update || r.failed || r.none || r.shut) return none();
    const p = r.best.n ? r.best.wins / r.best.n : 0;
    if (p * 100 < raidMin) return aside('low', p);
    if (!btApply(f.key, 'best')) {
      // A member gone or changed since the search: search again, once
      zoneGo.key = null;
      return zoneGo.tries >= 2 ? aside('team') : true;
    }
    zoneGo = null; cancelQueued();
    status = t.zoneTeamSet(name, Math.round(p * 100));
    return true;
  }

  // ---------- The queue at a legend zone's ✦ step ----------
  // As for a chapter's Mega Raid (raidTick), the Battles search works out the ✦ fight's best team, at the stage the game
  // holds, of those in the box now that can go in (btCompute with home, as zoneTeamTick: the zone's own team is the one
  // sent); once a stage's hour. When that team wins at least raidMin percent of the search's fights it goes in as the
  // zone's team (btApply), and the queue goes in (enterCx). Else the step is set aside for the hour, as when its search
  // does not work out or twice finds a team that cannot go in. True while it holds the queue; false to go in.
  let cxGo = null;   // { id, stage, until, key, before, tries, p, ready }: the ✦ step made ready, for its hour
  function cxTeamTick(pick) {
    const t = T(), id = pick.id, name = qName(pick);
    const aside = (why, p = null) => {
      cxSkip.set(id, { until: gameNow() + HOUR, why, p });
      cxGo = null; cancelQueued();
      status = t.zoneAside(name, t.raidWhy(why, p, raidMin));
      return true;
    };
    if (cxGo?.id !== id || cxGo.stage !== pick.cx || !(gameNow() < cxGo.until)) cxGo = { id, stage: pick.cx, until: gameNow() + HOUR, key: null, before: null, tries: 0, p: null, ready: false };
    if (cxGo.ready) return false;
    const f = btFights().find((x) => x.kind === 'elite' && x.id === id && x.tier === BT_CHROMA);
    if (!f) return aside('sim');
    const r = btRes[f.key];
    if (cxGo.key !== f.key || r === cxGo.before) {
      cancelQueued();
      if (btJob) { status = btJob.key === f.key ? t.cxSim(name) : t.raidSimWait(name); return true; }
      if (cxGo.tries >= 2) return aside('sim');
      Object.assign(cxGo, { key: f.key, before: r, tries: cxGo.tries + 1 });
      status = t.cxSim(name);
      btCompute(f.key, { home: true });
      return true;
    }
    if (!r?.best || r.update || r.failed || r.none || r.shut) return aside('sim');
    const p = r.best.n ? r.best.wins / r.best.n : 0;
    cxGo.p = p;
    if (p * 100 < raidMin) return aside('low', p);
    const held = btHeld(f), uids = r.best.uids;
    if (held.length === uids.length && held.every((u, i) => u === uids[i])) { cxGo.ready = true; return false; }
    if (!btApply(f.key, 'best')) {
      // A member gone or changed since the search: search again, once
      cxGo.key = null;
      return cxGo.tries >= 2 ? aside('team') : true;
    }
    cxGo.ready = true; cancelQueued();
    status = t.cxTeamSet(name, Math.round(p * 100));
    return true;
  }
  // In the ✦ fight the queue went into. The game fights it again after each loss, and at stage 2 after each win whose
  // Ball does not catch; the stage-1 win and the catch end it. A fight that ends with no win (the save's win count as it
  // was) was lost: after run.most lost in a row (raidMost of the team's share) the queue goes back to the chapter it
  // came from and sets the step aside for the hour. It leaves too once the step is taken out of the queue.
  function cxRunTick(adv, run) {
    const t = T(), id = run.zone, name = qName({ id, cx: true });
    if (!cxQueued(id)) {
      status = t.qZoneRemoved(name);
      schedule('go', run.back, () => zoneRun === run && ownZone(ADV()) && !cxQueued(id));
      return;
    }
    // Caught: the game leaves by itself, and the catch watcher says so
    if (cxStage(id) === 3) { cancelQueued(); return; }
    if (adv.nodes !== run.nodes) {
      const w = cxWins();
      run.lost = w > run.wins ? 0 : run.lost + 1;
      run.wins = w; run.nodes = adv.nodes;
    }
    if (run.lost < run.most) {
      cancelQueued();
      status = cxStage(id) === 2 ? t.cxIn(name, run.where, cxPct(), num(cxTries(id))) : t.cxBeatIn(name, run.where);
      return;
    }
    status = t.cxOut(name, run.lost);
    schedule('go', run.back, () => {
      if (zoneRun !== run || !ownZone(ADV())) return false;
      cxSkip.set(id, { until: gameNow() + HOUR, why: 'lost' });
      return true;
    });
  }

  // ---------- Wild shinies (game v0.6.1) ----------
  // A wild battle of a chapter run takes the save's next number (S.wildN) as it starts; a free roamer, an event, a
  // legend zone and a Mega Raid (a zone too) take none. The number fixes the battle: fixedRoll('wild', n) under the
  // region's shiny rate (doubled once that region's Pokédex is complete) times the shiny berry makes it shiny,
  // fixedRoll('wildsp', n, …) draws the species from the step's table, fixedRoll('vivillon', n, …) a Vivillon's pattern,
  // and fixedRoll('wildcatch', n, …) shakes the one ball thrown after a won wild battle. Only the evolution stage is
  // random, and whether the battle is a horde (Math.random, once Kalos is reached): a horde is five of the drawn species
  // with the same number, one of them (at random) shiny when the battle is. Leaving the chapter while its latest wild
  // battle is on hands the number back to the next wild battle. Read only: nothing here takes a number.
  const wildNext = () => { const S = NS.Game.S; return Number.isFinite(S.wildN) ? S.wildN : Math.max(0, Math.floor(+S.stats?.battles || 0)); };
  // The shiny of a numbered wild battle on now, or null: the one enemy of an ordinary battle, or the shiny member of a
  // horde (at a random place, the only one carrying the number) while it still stands
  function liveShiny(b) {
    if (b?.kind !== 'wild' || !Number.isInteger(b.wk) || !Array.isArray(b.enemies)) return null;
    return b.horde ? b.enemies.find((e) => e?.shiny && e.hp > 0) || null : b.enemies[0]?.shiny ? b.enemies[0] : null;
  }
  // The number the first wild battle after a restart or chapter switch made now takes
  function wildAfterMove() {
    const b = ADV()?.battle, n = wildNext();
    return b?.kind === 'wild' && Number.isInteger(b.wk) && n === b.wk + 1 ? b.wk : n;
  }
  const shinyBase = (reg) => { try { return Math.min(1, Math.max(0, +NS.Game.shinyRate(reg) || 0)); } catch { return 0; } };
  const shinyRate = (reg) => Math.min(1, shinyBase(reg) * berryMult('shiny', reg));
  // Whether battle n is shiny in a region at the rate now, or with a shiny berry of `mult` eaten now. As in the game, one
  // eaten on the side an unfinished link leaves from does nothing once you are on the side the link opened.
  const berryFits = (reg) => { try { const L = NS.Game.S.link; return !(L?.side === 'from' && NS.Game.homeKey(reg) === L.to); } catch { return true; } };
  const shinyAt = (n, reg, mult = 1) => NS.Game.fixedRoll('wild', n) < Math.min(1, shinyBase(reg) * Math.max(berryMult('shiny', reg), mult > 1 && berryFits(reg) ? mult : 1));
  // Whether battle n is shiny with no shiny berry working, one eaten for it (mult) aside
  const shinyBare = (n, reg, mult = 1) => NS.Game.fixedRoll('wild', n) < Math.min(1, shinyBase(reg) * (mult > 1 && berryFits(reg) ? mult : 1));
  const shinyOwned = (id) => { try { return NS.Game.dexState(id, true) === 'caught'; } catch { return false; } };
  const berryKey = (family) => { try { return NS.Game.S.buffs[family].key; } catch { return null; } };
  // The strongest berry of a family, as [key, berry]
  const topBerry = (family) => Object.entries(NS.CONFIG?.BUFF_BERRIES || {})
    .filter(([, b]) => b?.family === family && +b.mult > 1).sort((a, b) => b[1].mult - a[1].mult)[0] || null;
  // The capture berries of the game's table, weakest first, as [key, berry]
  const captureBerries = () => Object.entries(NS.CONFIG?.BUFF_BERRIES || {})
    .filter(([, b]) => b?.family === 'capture' && +b.mult > 1).sort((a, b) => a[1].mult - b[1].mult);
  // The first shiny number from `from` at a rate. A scan holds until the save passes the shiny it found.
  const SHINY_SCAN = 200000;
  let shinyScans = { who: null, map: new Map() };
  function nextShiny(from, rate) {
    if (!(rate > 0) || !Number.isInteger(from)) return null;
    const who = trainerKey();
    if (shinyScans.who !== who) shinyScans = { who, map: new Map() };
    const known = shinyScans.map.get(rate);
    if (known && known.from <= from && (known.n == null ? known.from === from : from <= known.n)) return known.n;
    let n = null;
    for (let k = from; k < from + SHINY_SCAN; k++) if (NS.Game.fixedRoll('wild', k) < rate) { n = k; break; }
    shinyScans.map.set(rate, { from, n });
    return n;
  }
  // The one ball thrown after a won wild battle lands when its capture chance tops the largest of its four shake rolls
  // to the fourth power. The chance is the game's: the species' capture rate (fixed for a legendary or mythical one),
  // capped, times the capture berry; the ball makes no difference.
  const catchNeed = (n) => { let m = 0; for (let s = 0; s < 4; s++) m = Math.max(m, NS.Game.fixedRoll('wildcatch', n, s)); return m ** 4; };
  function catchChance(id, mult) {
    const C = NS.CONFIG, mon = NS.Game.DEX?.[id];
    if (!mon) return 0;
    const base = mon.legendary || mon.mythical ? C.LEGENDARY_CAPTURE_RATE / 255 : (+mon.captureRate || 0) * C.CAPTURE_BONUS / 255;
    return Math.min(C.CAPTURE_MAX * mult, base * mult) || 0;
  }
  // Wild battles an hour over the last hour this page watched; a jump (time away played at once) starts afresh
  const paceLog = [];
  function trackPace() {
    const n = wildNext(), t = Date.now(), last = paceLog.at(-1);
    if (last?.n === n) return;
    if (last && (n < last.n || n - last.n > 20 || t - last.t > 5 * 60000)) paceLog.length = 0;
    paceLog.push({ t, n });
    while (paceLog.length > 2 && t - paceLog[0].t > HOUR) paceLog.shift();
  }
  function pacePerHour() {
    const a = paceLog[0], b = paceLog.at(-1);
    return a && b.t - a.t >= 10 * 60000 && b.n - a.n >= 10 ? (b.n - a.n) / (b.t - a.t) * HOUR : 0;
  }
  // The wild shinies ahead up to the SHINY_LIST-th that every opened region gives (floor: the lowest of their rates, at
  // most base), with every battle in between shiny here (plain) or that the strongest shiny berry makes shiny here
  // (under wide). So the list reaches the same battle wherever you are, and moving to a region whose complete Pokédex
  // doubles its rate never drops the later shinies, or the picks made for them. A scan carries on as the save moves, and
  // starts over when a number is handed back or for another trainer; one is kept for each pair of rates.
  // The list reaches the SHINY_LIST-th shiny every opened region gives, so it always has that many to show; it shows that
  // many, and as many are offered to pick for, in a fixed grid of three across
  const SHINY_LIST = 6;
  const shinyRuns = new Map();
  function shinyAhead(w, base, wide, floor = base) {
    if (!(floor > 0) || !Number.isInteger(w)) return [];
    const key = `${trainerKey()}|${wide}|${floor}`;
    let run = shinyRuns.get(key);
    if (!run || w < run.from) {
      if (shinyRuns.size >= 8) shinyRuns.clear();
      run = { from: w, end: w, hits: [] };
      shinyRuns.set(key, run);
    }
    run.from = w;
    run.hits = run.hits.filter((h) => h.n >= w);
    let low = run.hits.filter((h) => h.roll < floor).length;
    for (let k = Math.max(run.end, w); low < SHINY_LIST && k < w + SHINY_SCAN; k++) {
      const roll = NS.Game.fixedRoll('wild', k);
      if (roll < wide) { run.hits.push({ n: k, roll }); if (roll < floor) low++; }
      run.end = k + 1;
    }
    let seen = 0;
    return run.hits.filter((h) => seen < SHINY_LIST && (h.roll >= floor || ++seen)).map((h) => ({ n: h.n, plain: h.roll < base }));
  }
  // The opened regions where battle n is shiny at the rate now when it is not shiny in the region you are in, or null.
  // A region whose Pokédex is complete doubles its own rate, so some battles are shiny there only.
  const openRegions = () => (NS.STORY.REGIONS || []).map((r) => r.key).filter((reg) => reg && regionOpen(reg));
  function shinyElsewhere(n, mult = 1) {
    if (shinyAt(n, curRegion(), mult)) return null;
    const regs = openRegions().filter((reg) => shinyAt(n, reg, mult));
    return regs.length ? regs : null;
  }
  // The next shiny number at the rate now, the list of shinies ahead (both for the region you are in, which the berries
  // plan for), and over the same battles the shinies only another opened region gives (away): at its rate now, or only
  // with the strongest shiny berry (plain false), a complete Pokédex doubling a region's own rate. The list reaches as
  // far in every opened region.
  function shinyForecast() {
    const adv = ADV(), reg = curRegion(), w = wildNext(), base = shinyBase(reg), mult = berryMult('shiny', reg), b = adv.battle;
    const sh = special(adv) ? null : liveShiny(b), live = sh ? { n: b.wk, id: sh.id } : null;
    const top = topBerry('shiny'), tm = top ? +top[1].mult || 1 : 1, regs = openRegions();
    const floor = Math.min(base, ...regs.map(shinyBase).filter((r) => r > 0));
    const any = Math.max(0, ...regs.map(shinyRate)), wide = Math.min(1, base * Math.max(mult, tm));
    const anyWide = Math.max(any, ...regs.map((r) => Math.min(1, shinyBase(r) * Math.max(berryMult('shiny', r), berryFits(r) ? tm : 1))));
    const away = (h) => {
      const now = shinyElsewhere(h.n), berry = !now && !shinyAt(h.n, reg, tm) && shinyElsewhere(h.n, tm);
      return now ? { n: h.n, plain: true, away: now } : berry ? { n: h.n, plain: false, away: berry } : null;
    };
    return {
      w, base, live, top, now: nextShiny(w, Math.min(1, base * mult)), active: mult > 1 ? berryKey('shiny') : null, left: berryLeft('shiny', reg),
      ahead: shinyAhead(w, base, wide, floor),
      away: any > shinyRate(reg) || anyWide > wide ? shinyAhead(w, base, anyWide, floor).map(away).filter(Boolean) : [],
    };
  }
  // The shiny list: the shinies ahead here, with those only another opened region gives up to its last row
  function shinyList(f) {
    const list = new Map(f.ahead.map((h) => [h.n, h]));
    for (const h of f.away) if (!f.ahead.length || h.n < f.ahead.at(-1).n) list.set(h.n, { ...list.get(h.n), ...(list.has(h.n) ? { away: h.away } : h) });
    return [...list.values()].sort((a, b) => a.n - b.n);
  }
  // When to eat the strongest shiny berry for battle h, which only a berry makes shiny. The active berry covers it when it
  // makes that battle shiny and, at the recent pace, lasts until then. Otherwise eat late (eatSpan), so the berry's time
  // runs on past h. Another of the same berry adds its time to the active one.
  const BERRY_BLIND = 5, BERRY_LEAD = 5, BERRY_NEAR = 3;
  // How many battles ahead of one to eat a berry for it: BERRY_LEAD minutes at the recent pace but no fewer than
  // BERRY_NEAR battles, and never more than a berry eaten then lasts with a tenth to spare; BERRY_BLIND with no pace yet
  const eatSpan = (pace) => (pace ? Math.min(Math.floor(pace * (+NS.CONFIG?.BUFF_MIN || 60) / 60 * 0.9), Math.max(BERRY_NEAR, Math.ceil(pace * BERRY_LEAD / 60))) : BERRY_BLIND);
  function berryWhen(h, f, pace) {
    const k = h.n - f.w, span = eatSpan(pace);
    const covered = [curRegion(), ...(h.away || [])].some((reg) => shinyAt(h.n, reg)) && (!pace || f.left >= k / pace * HOUR);
    return { n: h.n, covered, now: !covered && k <= span, at: h.n - span };
  }
  // A battle only a shiny berry makes shiny gets a berry eaten for it with the berry switch on, or when you picked for it
  // with steering on
  const berryFor = (n) => berryAuto || (shinyAuto && choiceFor(n) != null);
  // The battles a berry gets eaten for, the first first: those only a berry makes shiny here, and while steering is on
  // (it goes there) those only a berry makes shiny in another opened region
  const berryAims = (f) => (f.top ? [...f.ahead, ...(shinyAuto ? f.away : [])].filter((x) => !x.plain && berryFor(x.n)).sort((a, b) => a.n - b.n) : []);
  // Whether battle n's shiny, at the strongest shiny berry's rate (mult), can be caught where steering can still put it:
  // a species in reach whose one ball holds, or holds with a capture berry in the bag (with the draw berries a pick for
  // it counts on). A berry due for a battle whose shiny cannot be caught is not eaten (berryMiss): it would be lost.
  function berryCatches(n, mult) {
    const draws = landDraw(n);
    return [[], ...(draws.length ? [draws] : [])].some((d) => shinyOptions(n, mult, d).some((o) => o.reach && (o.ok || (o.berry && !o.lack))));
  }
  const berryMiss = (h, f, pace = pacePerHour()) => berryWhen(h, f, pace).now && !berryCatches(h.n, +f.top[1].mult || 1);
  // The shiny that steering and the where list plan for: the next one at the rate now, here or only in another opened
  // region, or, with a berry held, the first battle ahead only the strongest shiny berry makes shiny that gets one eaten
  // for it (berryAims, past one due whose shiny cannot be caught: berryMiss) when it comes first, at the berry's rate,
  // since one is eaten before it comes
  function landNext() {
    const f = shinyForecast(), reg = curRegion(), away = f.away.find((x) => x.plain)?.n ?? null;
    const now = f.now == null || (away != null && away < f.now) ? away : f.now;
    const h = berryAims(f).find((x) => !shinyAt(x.n, reg) && !berryMiss(x, f));
    let have = 0;
    if (h) { try { have = +NS.Game.itemCount(f.top[0]) || 0; } catch {} }
    if (h && have > 0 && (now == null || h.n < now)) return { n: h.n, mult: +f.top[1].mult || 1, berry: f.top[0] };
    return now == null ? null : { n: now, mult: 1, berry: null };
  }
  // The step of this run where the next wild shiny comes (i -1 when it is not on this run, with the regions it is shiny
  // in when that is not this one), or the shiny battle on now
  function shinyStep(adv = ADV()) {
    try {
      if (!adv || special(adv)) return null;
      const b = adv.battle;
      if (liveShiny(b)) return { i: adv.node | 0, n: b.wk };
      const next = landNext();
      if (!next) return null;
      if (!shinyAt(next.n, regionOfCh(adv.chapter), next.mult)) return { i: -1, n: next.n, away: shinyElsewhere(next.n, next.mult) || [] };
      return numberedAhead(adv).find((x) => x.n === next.n) || { i: -1, n: next.n };
    } catch { return null; }
  }
  // Steering on but holding nothing, a shiny still due on this run at the rate here now, its battle ahead or on now
  // (live): every other mode waits until it is over. Leaving first would give its number to a wild battle elsewhere,
  // its species drawn again there, perhaps after a berry it needs has run out, or cut a shiny battle on now short.
  let runShiny = null;
  function shinyOnRun(adv = ADV()) {
    if (!adv || special(adv) || adv.capture?.on === false) return null;
    if (liveShiny(adv.battle)) return { i: adv.node | 0, live: true };
    const reg = regionOfCh(adv.chapter);
    return numberedAhead(adv).find((x) => shinyAt(x.n, reg)) || null;
  }

  // ---------- Shiny landing ----------
  // A fresh run numbers its wild battles in step order, so restarting or switching chapters at the right moment picks the
  // step, and so the table, the shiny number draws from. A shiny met on the wrong species can be met again: leaving during
  // its battle hands the number back. Moves are the map's own buttons, paced like every other move. A phenomenon, roamer
  // or item step can still shift a fresh run, so every tick plans again from the run the game actually built.
  const LAND_AHEAD = 40;     // more wild battles than a fresh run of any chapter holds
  const LAND_TRIES = 10;     // moves for one shiny number before leaving it be
  const LAND_MARGIN = 0.05;  // the run in progress keeps a shiny unless a move gives a target this much more often
  let landing = null;        // the plan holding the run or moving for a shiny this tick
  let landRun = { n: -1, moves: 0 };
  // The species steering goes for at battle n: the pick made for it, or the targets. A pick is over once its battle has
  // passed, or on another trainer's save.
  const choiceAt = (n) => shinyChoices.find((c) => c.n === n && c.who === trainerKey()) || null;
  const choiceFor = (n) => choiceAt(n)?.id || null;
  // A pick steering found no place for this tick gives way to the targets (pickOff: its battle)
  let pickOff = -1;
  const landIds = (n) => { const id = n === pickOff ? null : choiceFor(n); return id ? new Set([id]) : shinyPicks; };
  function saveChoices(list) {
    shinyChoices = list.sort((a, b) => a.n - b.n);
    if (list.length) store.set('shinyChoice', list); else store.del('shinyChoice');
  }
  const setChoice = (n, c) => saveChoices([...shinyChoices.filter((x) => x.n !== n), ...(c ? [c] : [])]);
  // Picks for battles passed or of another trainer go; once the game's berry table is there, so do saved draw berries
  // that are not draw berries
  function normChoice() {
    const who = trainerKey(), w = wildAfterMove(), table = !!NS?.CONFIG?.BUFF_BERRIES;
    let changed = false;
    const keep = shinyChoices.flatMap((c) => {
      if ((who && c.who !== who) || c.n < w) { changed = true; return []; }
      if (!table || !c.draws) return [c];
      const draws = drawsOf(c.draws);
      if (draws.length === c.draws.length) return [c];
      changed = true;
      const { draws: _, ...rest } = c;
      return [draws.length ? { ...rest, draws } : rest];
    });
    if (changed) saveChoices(keep);
  }
  // A veiled draw (a ghost before the Silph Scope) cannot be caught
  const veiledOn = (node, id) => { try { return !!node?.veil?.some((k) => NS.Game.DEX[id].types.includes(k)) || !!node?.veilIds?.includes(id); } catch { return false; } };
  // The capture berry battle n meets: the active one while it lasts until then, at the recent pace, or until the moment
  // given (at)
  function captureAt(n, reg, at = null) {
    const m = berryMult('capture', reg);
    if (!(m > 1)) return m;
    const left = berryLeft('capture', reg);
    if (at != null) return left <= at - gameNow() ? 1 : m;
    const pace = pacePerHour();
    return pace && left < (n - wildNext()) / pace * HOUR ? 1 : m;
  }
  // ---------- Draw berries ----------
  // The rare-family berries (Cheri, Bluk, Nanab) and the Pokédex berry change which species a wild battle draws, not
  // whether it is shiny: the game weighs the table by them as the battle starts. Battle n meets, in a region, each one
  // working now while it lasts until then (at the recent pace, and no sooner than `after` ms from now for a draw at a
  // later moment), and the berries eaten for it (draws, their keys), which steering eats on that region's side of an
  // unfinished link (onLandSide), so they work there. One family holds one buff, so a rare-family berry eaten replaces
  // the one working. As { rare: key or null, dex: multiplier } (boostOf).
  const DRAW_FAMILIES = ['rare', 'dex'];
  // The draw berries of a list, once each, in its order: keys of the game's berry table in a draw family
  const drawsOf = (list) => [...new Set((Array.isArray(list) ? list : []).filter((k) => keyLike(k) && Object.hasOwn(NS?.CONFIG?.BUFF_BERRIES || {}, k) && DRAW_FAMILIES.includes(NS.CONFIG.BUFF_BERRIES[k]?.family)))];
  function drawBoosts(n, reg, draws = [], after = 0) {
    const pace = pacePerHour(), wait = Math.max(after, pace ? Math.max(0, n - wildNext()) / pace * HOUR : 0);
    const lasts = (f) => berryLeft(f, reg) > wait;
    const out = { rare: lasts('rare') ? rareBerry(reg).key : null, dex: lasts('dex') ? berryMult('dex', reg) : 1 };
    for (const key of draws) {
      const b = NS.CONFIG?.BUFF_BERRIES?.[key];
      if (!b) continue;
      if (b.family === 'rare') out.rare = key;
      else if (b.family === 'dex') out.dex = Math.max(out.dex, +b.mult || 1);
    }
    return out;
  }
  // Whether battle n meeting `meets` (drawBoosts) already has what berry `key` would give its draw
  const drawHas = (meets, key) => { const b = NS.CONFIG?.BUFF_BERRIES?.[key]; return !b || (b.family === 'rare' ? meets.rare === key : meets[b.family] >= (+b.mult || 1)); };
  // A berry held in the bag a region's battles take from, or in the bag you have now (no region). Until a new region's
  // league joins its PC to the one before (S.link), each side keeps its own bag and the game swaps them as you cross,
  // so a berry for a battle on the other side comes from that side's (Game.withWallet reads it); heldAny counts both
  const heldCount = (key, reg = null) => {
    try { const G = NS.Game, n = reg == null ? G.itemCount(key) : G.withWallet(G.groupOf(reg), () => G.itemCount(key)); return Math.max(0, +n || 0); } catch { return 0; }
  };
  const heldAny = (key) => { const L = NS.Game.S?.link; return L ? heldCount(key, L.from) + heldCount(key, L.to) : heldCount(key); };
  // The draw berries to list what battle n gives with, those held that change what it meets: each rare-family berry
  // (they work differently, none is the strongest) and the strongest Pokédex berry; each alone, then each rare-family
  // one with the Pokédex one. The first, none. One held on either side of an expedition counts where its bag is
  // (landOdds).
  function drawWorlds(n) {
    const meets = drawBoosts(n, curRegion()), B = NS.CONFIG?.BUFF_BERRIES || {};
    const rare = Object.keys(B).filter((k) => B[k]?.family === 'rare' && heldAny(k) > 0 && !drawHas(meets, k));
    const top = topBerry('dex'), dex = top && heldAny(top[0]) > 0 && !drawHas(meets, top[0]) ? top[0] : null;
    return [[], ...rare.map((k) => [k]), ...(dex ? [[dex], ...rare.map((k) => [k, dex])] : [])];
  }
  // The draw berries steering can eat for battle n: those its pick needs, held, with steering on
  const landDraw = (n) => (shinyAuto && n !== pickOff ? drawsOf(choiceAt(n)?.draws).filter((k) => heldAny(k) > 0) : []);
  // Steering eats a capture berry for a shiny whose one ball needs one: with its switch on and one held in the bag of
  // the region it lands in
  const landEats = (reg) => { try { return shinyAuto && captureBerries().some(([k]) => heldCount(k, reg) > 0); } catch { return false; } };
  // Whether the one ball after battle n catches a species in region reg: with the capture berry it meets (ok; at a later
  // moment, at); else the weakest capture berry in that region's bag that makes it hold, so a stronger one is kept for a
  // harder ball, or the weakest there is that does when none there does (lack) (berry); and whether steering eats it
  // for it (eat)
  function catchOdds(id, n, reg, eat = landEats(reg), at = null) {
    const need = catchNeed(n), ok = catchChance(id, captureAt(n, reg, at)) > need;
    if (ok) return { ok, berry: null, eat: false };
    const fit = captureBerries().filter(([, b]) => catchChance(id, +b.mult) > need), held = fit.find(([k]) => heldCount(k, reg) > 0);
    const berry = held || fit[0];
    return berry ? { ok, berry: berry[0], eat: !!(eat && held), ...(!held && { lack: true }) } : { ok, berry: null, eat: false };
  }
  // What steering's berries are now, for what caches catchOdds and the draws: its switch, and the capture and draw
  // berries held in each bag
  const bagKey = () => {
    try {
      const L = NS.Game.S.link, keys = [...captureBerries().map(([k]) => k), ...drawsOf(Object.keys(NS.CONFIG?.BUFF_BERRIES || {}))];
      return `${shinyAuto ? 1 : 0}:${(L ? [L.from, L.to] : [null]).map((r) => keys.filter((k) => heldCount(k, r) > 0).join(',')).join('/')}`;
    } catch { return ''; }
  };
  // What battle n gives on a node, with the draw berries it meets and those eaten for it (draws, those held in the bag of
  // the chapter's region): its draw, each species with catchOdds, a veiled one caught by nothing; and in it the species
  // steering goes for (hits). p adds up those caught, with the capture berry steering eats.
  function landOdds(node, ch, n, draws = []) {
    const reg = regionOfCh(ch);
    let r = null;
    try { r = previewWild(node, ch, n, drawBoosts(n, reg, draws.filter((k) => heldCount(k, reg) > 0))); } catch {}
    if (!r?.entries?.length) return { p: 0, hits: [], entries: [] };
    const ids = landIds(n), eat = landEats(reg);
    const entries = r.entries.map((e) => (veiledOn(node, e.id) ? { ...e, ok: false, berry: null, eat: false, veiled: true } : { ...e, ...catchOdds(e.id, n, reg, eat) }));
    const hits = entries.filter((e) => ids.has(e.id) && !e.veiled);
    return { p: hits.reduce((s, e) => s + (e.ok || e.eat ? e.p : 0), 0), hits, entries };
  }
  // A chapter's wild battles in the order a run built now (or at time t) numbers them: each route step on then, once
  // per wild Pokémon
  function freshWilds(ch, t = null) {
    const c = NS.STORY.CHAPTERS[ch], out = [];
    if (!c || c.league) return out;
    const routes = (c.steps || []).filter((s) => s.kind === 'route');
    routes.forEach((step, i) => { if (!stepWhen(step, t).length) for (let k = 0; k < (+step.wild || 0); k++) out.push({ step, i, len: routes.length }); });
    return out;
  }
  // The node such a run puts a route step's wild Pokémon on, field by field as the game builds it
  function routeNode(ch, { step, i, len }) {
    const node = { name: step.name, bg: step.bg, fallback: step.fallback, scene: step.scene, indoor: step.indoor, climate: step.climate, habitat: step.habitat, loot: step.loot, ch };
    if (step.tides || step.tide) node.tides = true;
    const lv = step.lv || NS.STORY.routeBand(ch, i, len);
    if (lv) node.lv = lv;
    if (step.species) node.species = step.species;
    if (step.veil && !ADV().gifts?.[step.veil.after]) { node.veil = step.veil.types || []; node.veilIds = step.veil.ids; }
    return { ...node, type: 'wild', areas: step.areas };
  }
  // Kept a minute, by battle, the species steering goes for and the draw berries counted on
  let landCache = { key: '', map: new Map() };
  function landOddsAt(ch, at, n, draws = []) {
    let key = '';
    try { key = [Math.floor(Date.now() / 60000), NS.DAYTIME?.phase?.().key, JSON.stringify(NS.Game.S.buffs || {}), bagKey()].join('|'); } catch {}
    if (landCache.key !== key) landCache = { key, map: new Map() };
    const k = [n, [...landIds(n)].join(), draws.join(), ch, at.i].join('|');
    if (!landCache.map.has(k)) landCache.map.set(k, landOdds(routeNode(ch, at), ch, n, draws));
    return landCache.map.get(k);
  }
  // Chapters whose route steps can give one of the species now, or once a berry ruling it out ends (held: landOdds draws
  // with the berries the battle meets), any species when ids is null, from the minute-cached source index; never a
  // League, nor where a roamer would take one of the run's wild nodes
  function landChapters(ids = shinyPicks) {
    const out = new Set(), roamAt = new Set(roamList().filter((r) => !r.caught).map((r) => roamChapter(r.id)));
    for (const { key } of NS.STORY.REGIONS || []) {
      if (!key || !regionOpen(key)) continue;
      const idx = spotIndex(key);
      for (const spots of ids ? [...ids].map((id) => idx.get(id) || []) : idx.values()) {
        for (const s of spots) if ((s.on || s.held) && !s.st && !s.ph && !roamAt.has(s.ch) && !NS.STORY.CHAPTERS[s.ch]?.league) out.add(s.ch);
      }
    }
    return [...out].sort((a, b) => a - b);
  }
  // The next shiny number and where it lands: on this run (stay), on a fresh run of a chapter started now (move), or on
  // one started later, once only j battles are left before it (later), each the place that gives its goal most often.
  // The goal is the first target, or the first two and so on, as soon as the best place for them lands the shiny more
  // likely than not within the tries left; all targets when none does. So earlier targets come first, and a later one
  // takes over once an earlier one is out of reach. A shiny battle on now keeps its number when the run is left.
  // A pick made for that shiny stands in for the targets.
  const goalP = (o, goal) => o.hits.reduce((s, e) => s + ((e.ok || e.eat) && goal.has(e.id) ? e.p : 0), 0);
  function landGoal(opts, picks, left) {
    const ids = [...picks];
    for (let k = 1; k < ids.length; k++) {
      const goal = new Set(ids.slice(0, k)), p = Math.max(0, ...opts.map((o) => goalP(o, goal)));
      if (1 - (1 - p) ** left >= 0.5) return goal;
    }
    return new Set(ids);
  }
  function landPlan() {
    const adv = ADV();
    if ((!shinyPicks.size && !shinyChoices.length) || !adv || special(adv)) return null;
    const w = wildNext(), b = adv.battle;
    const live = b?.wk === w - 1 ? liveShiny(b) : null;
    const next = live ? { n: b.wk, mult: 1, berry: null } : landNext();
    if (!next) return null;
    const ids = landIds(next.n);
    if (!ids.size) return null;
    // A pick needing draw berries is planned without them first, and counts on them (draws) only when no place lands it
    // otherwise; never for a battle on now, its species drawn
    const draws = live ? [] : landDraw(next.n), plan = landWith(adv, w, live, next, ids, []);
    return draws.length && ![plan.stay, plan.move, plan.later].some((o) => o?.g > 0) ? landWith(adv, w, live, next, ids, draws) : plan;
  }
  function landWith(adv, w, live, next, ids, draws) {
    const n = next.n, plan = { n, w, live, ids, draws, berry: next.berry, mult: next.mult, far: n - w > LAND_AHEAD, stay: null, move: null, later: null, goal: new Set(ids) };
    const at = live || plan.far ? null : numberedAhead(adv).find((x) => x.n === n);
    if (at && shinyAt(n, regionOfCh(adv.chapter), next.mult)) plan.stay = { i: at.i, ...landOdds(adv.nodes[at.i], adv.chapter, n, draws) };
    // A move now puts the shiny at index d of the fresh run, a restart once j battles are left at index j
    const d = n - wildAfterMove(), moves = [], later = [];
    for (const ch of landChapters(ids)) {
      if (!shinyAt(n, regionOfCh(ch), next.mult)) continue;
      const list = freshWilds(ch);
      for (let j = Math.min(d, list.length - 1); j >= 0; j--) {
        const o = landOddsAt(ch, list[j], n, draws);
        if (o.p > 0) (j === d ? moves : later).push({ ch, step: list[j].step, j, ...o });
      }
    }
    plan.goal = landGoal([...(plan.stay ? [plan.stay] : []), ...moves, ...later], ids, Math.max(1, LAND_TRIES - (landRun.n === n ? landRun.moves : 0)));
    if (plan.stay) plan.stay.g = goalP(plan.stay, plan.goal);
    for (const o of moves) {
      const g = goalP(o, plan.goal), best = plan.move;
      if (g > 0 && (!best || g > best.g + 1e-9 || (g > best.g - 1e-9 && o.ch === adv.chapter))) plan.move = { ...o, g };
    }
    // Of equal places ahead, this chapter's first, then the first one the battles reach
    for (const o of later) {
      const g = goalP(o, plan.goal), best = plan.later;
      if (g > 0 && (!best || g > best.g + 1e-9 || (g > best.g - 1e-9 && o.ch === adv.chapter && best.ch !== adv.chapter))) plan.later = { ...o, g };
    }
    return plan;
  }
  const pctText = (p) => `${Math.round(p * 1000) / 10}%`;
  const whoText = (o) => o.hits.filter((e) => e.ok || e.eat).map((e) => rawName(e.id) + (e.p < 0.9995 ? ' ' + pctText(e.p) : '')).join(' / ');
  function liveCatchable(plan) {
    const adv = ADV(), c = catchOdds(plan.live.id, plan.n, curRegion());
    return !veiledOn(adv.nodes?.[adv.node | 0], plan.live.id) && (c.ok || c.eat);
  }
  // What steering does with a plan: hold a shiny on now that it goes for (here), or leave it to meet it again where a
  // fresh run gives a target (reroll); hold this run (stay); restart or switch now (move). While a better landing is
  // still ahead it goes to that chapter (go), starts it again once its run has no wild battle left before the shiny, so
  // the game does not move on to the next chapter (keep), and waits there (wait). none: nothing in reach.
  function landAct(plan) {
    const adv = ADV(), { live, stay, move, later, goal } = plan;
    if (live) {
      if (plan.ids.has(live.id) && (!move || (goal.has(live.id) && liveCatchable(plan)))) return { kind: 'here', o: { hits: [{ id: live.id, p: 1, ...catchOdds(live.id, plan.n, curRegion()) }] } };
      return move ? { kind: 'reroll', ch: move.ch, o: move } : { kind: 'none' };
    }
    if (later && later.g > Math.max(stay?.g || 0, move?.g || 0) + LAND_MARGIN) {
      if (later.ch !== adv.chapter) return { kind: 'go', ch: later.ch, o: later };
      const b = adv.battle;
      if (!numberedAhead(adv).length && !(b?.kind === 'wild' && b.enemies?.[0])) return { kind: 'keep', ch: later.ch, o: later };
      return { kind: 'wait', o: later };
    }
    if (stay && stay.g > 0 && stay.g >= (move?.g || 0) - LAND_MARGIN) return { kind: 'stay', o: stay };
    return move ? { kind: 'move', ch: move.ch, o: move } : { kind: 'none' };
  }
  // ---------- Holding a shiny ----------
  // A pick of yours you hold (Wait for its time) keeps its shiny for it whatever it takes. Further than LAND_AHEAD
  // battles off, steering plays the chapter you set to pass battles in (idleWild; none leaves you be). Within them, while
  // no place lands the pick now but a time ahead in the next 24 hours does (shinyLater), it idles in a League, whose
  // rooms hold only trainers and so take no wild number: the one you are in, else the one you set (idleLeague), else the
  // first unlocked (Kanto's). Then it lands the pick as any. A run played to its end takes you on to the next looped
  // chapter or the next one, and a hidden tab is played on by the game's catch-up, which nothing can steer, so meanwhile
  // the game loops the place held in alone, and the League while the tab is hidden. Your loops are kept (PARK_KEY) and
  // put back once steering lets go, while they are still what it set; should they change meanwhile, steering takes you
  // from the League's last room back to its first itself.
  const PARK_KEY = 'parkLoops';
  let idleWild = store.get('idleWild', null), idleLeague = store.get('idleLeague', null);
  let holding = null;   // this tick's held shiny: its battle (n), the League's loop key, and whether steering lands it now
  let idling = null;    // this tick's place held in (holdFor)
  const heldAt = (n) => { const c = choiceAt(n); return c?.id && c.hold && !c.auto ? c : null; };
  // The pick's earliest moment ahead for battle n, its one ball holding or a capture berry eaten for it; else null
  const pickLater = (n, mult = 1) => { const id = choiceFor(n); return id == null ? null : shinyLater(n, mult).find((x) => x.id === id && (x.ok || x.eat)) || null; };
  // The Leagues unlocked, each as its rooms' chapters, in story order
  function leaguesOpen(adv = ADV()) {
    const out = [];
    try { NS.STORY.CHAPTERS.forEach((c, i) => { const L = c?.league && i <= (adv.unlocked | 0) ? NS.STORY.leagueOf(i) : null; if (L?.[0] === i) out.push(L); }); } catch {}
    return out;
  }
  function holdLeague(adv = ADV()) {
    try { const here = NS.STORY.leagueOf(adv.chapter); if (here?.length) return here; } catch {}
    const open = leaguesOpen(adv);
    return open.find((L) => L[0] === idleLeague) || open[0] || null;
  }
  const leagueName = (ch) => T().btLeagueName(regionName(regionOfCh(ch)));
  // The chapters battles can pass in: unlocked, with wild battles, no League
  const wildChapters = (adv = ADV()) => (NS.STORY.CHAPTERS || []).flatMap((c, i) => (i <= (adv.unlocked | 0) && c && !c.league && (c.steps || []).some((s) => s.kind === 'route' && s.wild !== 0) ? [i] : []));
  const holdWild = (adv = ADV()) => (idleWild != null && wildChapters(adv).includes(idleWild) ? idleWild : null);
  // The chapter a region picked to pass battles in gives: the one set when it is there, else the one you are in, else its first
  const wildIn = (reg, adv = ADV()) => { const chs = wildChapters(adv).filter((ch) => regionOfCh(ch) === reg); return [idleWild, adv.chapter].find((ch) => chs.includes(ch)) ?? chs[0] ?? null; };
  // Whether the game loops that place alone, so a run there played out starts it again (a League: from its first room)
  const loopsAlone = (key, adv = ADV()) => { const l = adv.loops || []; return l.length > 0 && l.every((k) => k === key); };
  // Where steering holds battle n's shiny for your held pick (plan): far off, in the chapter set to pass battles in
  // (farm: going; farming: there); near, while no place lands the pick now but a time ahead does, in the League (park:
  // going; parked: short of its last room, or there while the game loops it alone), its battle under way too, as
  // leaving that hands its number back to the game. Null otherwise.
  function holdFor(plan) {
    const L = heldAt(plan.n) ? holdLeague() : null;
    if (!L) return null;
    const adv = ADV();
    if (plan.far) {
      const ch = holdWild(adv);
      return ch == null ? null : { kind: ch === adv.chapter ? 'farming' : 'farm', ch, key: NS.Adventure.loopKey(ch) };
    }
    const o = pickLater(plan.n, plan.mult), key = NS.Adventure.loopKey(L[0]);
    return o ? { kind: L.includes(adv.chapter) && (adv.chapter !== L.at(-1) || loopsAlone(key, adv)) ? 'parked' : 'park', ch: L[0], key, o } : null;
  }
  // A move to the place held in is checked again when it fires, like landMove's; it counts toward no tries
  function holdMove(plan, a) {
    const { n, far } = plan;
    schedule('go', a.ch, () => {
      const p = landPlan();
      if (!p || p.n !== n || p.far !== far || (!far && landRun.moves < LAND_TRIES && landAct(p).kind !== 'none')) return false;
      const b = holdFor(p);
      return b?.kind === a.kind && b.ch === a.ch;
    });
  }
  // The game loops the place held in alone: your loops kept the first time, and switched while they are still what
  // steering set, so loops you change meanwhile stay. The backup is written first; a switch that fails puts it back.
  function idleLoops(key) {
    if (restoring || !ownsGameLock() || store.get(LOOP_KEY, null) || loopsAlone(key)) return;
    const loops = ADV().loops || [], b = store.get(PARK_KEY, null);
    if (!b) { if (store.set(PARK_KEY, { who: trainerKey(), loops: [...loops], set: [key] })) setLoops([key]); }
    else if (backupFits(b, loops) && store.set(PARK_KEY, { ...b, set: [key] }) && !setLoops([key])) store.set(PARK_KEY, b);
  }
  // Steering holds no place: your loops come back while they are still what it set (backupFits)
  function releaseLoops() {
    const b = store.get(PARK_KEY, null);
    if (!b || restoring || !ADV()) return;
    const loops = loopList(b.loops);
    if (loops && backupFits(b, ADV().loops || []) && !setLoops(loops)) return;
    store.del(PARK_KEY);
  }
  // Hold this run while the shiny lands on a target, move where it does, or get ready for a landing still ahead. Other
  // modes wait meanwhile.
  function landTick() {
    try { normShinyPicks(); } catch {}
    const t = T(), adv = ADV(), done = landRun.n;
    catchState = drawState = null;
    // The shiny planned before is over once the save passes it and its battle has ended:
    // name it when the game caught a target or the pick with it, even if no further shiny is in reach
    if (done >= 0 && wildNext() > done && !(adv.battle?.kind === 'wild' && adv.battle.wk === done)) {
      landRun = { n: -1, moves: 0 };
      const mon = NS.Game.S.mons?.find((m) => m?.wk === done && m.shiny), picked = choiceFor(done);
      normChoice();
      if (mon && shinyPicks.delete(mon.id)) { store.set('shinyPicks', [...shinyPicks]); announce(t.shGot(rawName(mon.id))); return; }
      if (mon && mon.id === picked) { announce(t.shGotPick(rawName(mon.id))); return; }
    }
    normChoice();
    try { autoChoose(); } catch {}
    pickOff = -1;
    let plan = landPlan();
    if (!plan) return;
    if (landRun.n !== plan.n) landRun = { n: plan.n, moves: 0 };
    if (plan.far) {
      // A held pick no place lands now waits in the League within LAND_AHEAD, named here with when; far off, battles
      // pass in the chapter set for it, the other modes waiting
      const held = !plan.live && heldAt(plan.n), L = held ? holdLeague() : null;
      if (L) holding = { n: plan.n, league: NS.Adventure.loopKey(L[0]), steer: false };
      const later = L && ![plan.move, plan.later].some((o) => o?.g > 0) ? pickLater(plan.n, plan.mult) : null;
      const then = later ? t.shFarPark(LAND_AHEAD, leagueName(L[0]), fmtAt(later.at))
        : plan.later && plan.later.ch !== adv.chapter ? t.shFarGo(LAND_AHEAD, placeName(plan.later.ch)) : t.shFarAt(LAND_AHEAD);
      status = plan.berry ? t.shFarBerry(plan.n, plan.n - plan.w, itemName(plan.berry), then) : t.shFar(plan.n, plan.n - plan.w, then);
      const h = L ? holdFor(plan) : null;
      if (!h) return;
      landing = plan; idling = h;
      if (!advParked()) idleLoops(h.key);   // with the adventure stopped, the League's loop stays (tick)
      if (h.kind === 'farming') { cancelQueued(); status = t.shFarming(placeName(h.ch), status); }
      else { status = t.shFarmGo(placeName(h.ch), rawName(held.id)); holdMove(plan, h); }
      return;
    }
    if (ADV().capture?.on === false) { status = t.shCapOff; return; }
    // A held pick no place can catch now waits in a League while a time ahead gives it (holdFor), the moves spent on
    // landing it as well; any other gives way to the targets, and takes over again as soon as it can be caught. Held,
    // its shiny stays its own meanwhile: a hidden tab loops the League (onHide) and no berry is eaten for it early
    // (berryTick).
    const spent = landRun.moves >= LAND_TRIES;
    let a = spent ? { kind: 'none' } : landAct(plan);
    const held = heldAt(plan.n), L = held ? holdLeague() : null, lk = L ? NS.Adventure.loopKey(L[0]) : null;
    let hold = L && a.kind !== 'none' ? { n: plan.n, league: lk, steer: true } : null;
    if (a.kind === 'none' && choiceFor(plan.n)) {
      const h = L ? holdFor(plan) : null;
      if (h) { a = h; hold = { n: plan.n, league: lk, steer: false }; }
      else if (!spent && shinyPicks.size) {
        pickOff = plan.n;
        const alt = landPlan();
        if (alt && !alt.far) { plan = alt; a = landAct(alt); }
      }
    }
    if (a.kind === 'none') { status = spent ? t.shGaveUp(landRun.moves) : t.shNoWay; return; }
    landing = plan; holding = hold;
    if (a.kind === 'park' || a.kind === 'parked') {
      idling = a;
      idleLoops(a.key);
      const place = leagueName(a.ch), at = fmtAt(a.o.at), who = rawName(a.o.id);
      if (a.kind === 'parked') { cancelQueued(); status = t.shParked(plan.n - plan.w, place, at, who); return; }
      status = t.shParkGo(place, at, who);
      holdMove(plan, a);
      return;
    }
    try { catchTick(plan, a.o); } catch { catchState = null; }
    try { drawTick(plan, a.o); } catch { drawState = null; }
    if (a.kind === 'here' || a.kind === 'stay' || a.kind === 'wait') {
      cancelQueued();
      status = a.kind === 'here' ? t.shHere(rawName(plan.live.id)) : a.kind === 'stay' ? t.shStay(a.o.i + 1, whoText(a.o)) : t.shWait(plan.n - plan.w, a.o.j, whoText(a.o));
      return;
    }
    status = a.kind === 'reroll' ? t.shReroll(rawName(plan.live.id), placeName(a.ch)) : a.kind === 'go' ? t.shGoWait(placeName(a.ch), whoText(a.o))
      : a.kind === 'keep' ? t.shKeep : t.shMove(placeName(a.ch), whoText(a.o));
    landMove(plan, a);
  }
  // The move is checked again when it fires: the same shiny number and the same move to the same chapter. Moves that
  // land the shiny count toward its tries; going ahead to a chapter and keeping it there do not.
  function landMove(plan, a) {
    const { n } = plan, { kind, ch } = a;
    schedule(ch === ADV().chapter ? 'restart' : 'go', ch, () => {
      const p = landPlan();
      if (!p || p.far || p.n !== n || landRun.n !== n || landRun.moves >= LAND_TRIES) return false;
      const b = landAct(p);
      if (b.kind !== kind || b.ch !== ch) return false;
      if (kind === 'move' || kind === 'reroll') landRun.moves++;
      return true;
    });
  }
  // A target can always be dropped; a form no wild battle gives (noHunt) is never added
  function toggleShinyPick(id) {
    if (!Number.isInteger(id) || id <= 0) return;
    if (!shinyPicks.delete(id)) { if (noHunt(id)) return; shinyPicks.add(id); }
    store.set('shinyPicks', [...shinyPicks]);
    landRun = { n: -1, moves: 0 };
    cancelQueued();
    tick(true);
  }
  // Picking a species from what a shiny can be steers for it alone with that shiny, counting on the draw berries its row
  // needs (draws), which steering eats in time; picking it again cancels it. Another species picked for a held battle
  // keeps it held.
  function chooseShiny(id, n, draws = []) {
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(n) || n < 0) return;
    const who = trainerKey(), keep = drawsOf(draws), hold = !!choiceAt(n)?.hold;
    setChoice(n, choiceFor(n) !== id ? { n, id, who, ...(keep.length ? { draws: keep } : {}), ...(hold && { hold: true }) } : shinyAutoPick ? { n, id: 0, who } : null);
    if (landRun.n === n) landRun = { n: -1, moves: 0 };
    cancelQueued();
    tick(true);
  }
  // Holding a pick of yours keeps its shiny for it whatever it takes (holdFor); again lets it go
  function holdShiny(n) {
    const c = choiceAt(n);
    if (!c?.id || c.auto) return;
    const { hold, ...rest } = c;
    setChoice(n, hold ? rest : { ...rest, hold: true });
    cancelQueued();
    tick(true);
  }
  // Where held shinies pass battles (idleWild; none: where you are) and wait (idleLeague)
  function setIdle(key, v) {
    v = Number.isInteger(v) ? v : null;
    if (key === 'idleWild') idleWild = v; else idleLeague = v;
    store.set(key, v);
    cancelQueued();
    tick(true);
  }
  // With the switch on, the next shiny within LAND_AHEAD battles that has no pick and lands on no target gets one: of
  // what it can be in reach whose one ball holds, or holds after a capture berry in the bag, the guide's best-ranked
  // recommendation, never one only draw berries give. It stays while it stays in reach; you can change or cancel it.
  function autoChoose() {
    const next = shinyAutoPick ? landNext() : null;
    if (!next || next.n - wildNext() > LAND_AHEAD) return;
    const c = choiceAt(next.n);
    if (c && !c.auto) return;
    const r = shinyRows(next.n, next.mult), can = r.rows.filter((o) => (o.ok || o.eat) && !o.draws);
    if (c && can.some((o) => o.base === r.pick)) return;
    const best = can.some((o) => o.target != null) ? null : can.filter((o) => o.rec).sort((a, b) => a.rec.rank - b.rec.rank)[0];
    if (best || c) setChoice(next.n, best ? { n: next.n, id: best.id, who: trainerKey(), auto: true } : null);
  }
  function setShinyAutoPick(on) {
    shinyAutoPick = on; store.set('shinyAutoPick', on);
    if (!on) saveChoices(shinyChoices.filter((c) => c.id > 0 && !c.auto));
    cancelQueued();
    tick(true);
  }
  function setShinyAuto(on) {
    shinyAuto = on; cancelQueued(); clearTimeout(catchQueued); catchQueued = null; catchRun = { n: -1, tries: 0 }; landRun = { n: -1, moves: 0 }; notice = '';
    clearTimeout(drawQueued); drawQueued = null; drawRun = { n: -1, key: null, tries: 0 };
    store.set('shinyAuto', shinyAuto); syncControls(); tick(true);
  }
  // ---------- Shiny berry ----------
  // For the first battle ahead that only a berry makes shiny and gets one (berryFor: the berry switch on, or a pick for it
  // with steering on), eats the strongest shiny berry when berryWhen says so: it clicks that berry in the game's
  // Consumables box after the usual 1.5–4 second wait, so the game's own handler eats it with its own checks. One
  // battle gets two tries at most. A battle due whose shiny cannot be caught then gets none (berryMiss), and is named
  // while no other is due.
  const BERRY_TRIES = 2;
  // The game lists every buff berry there, one you hold none of as an empty cell
  const berryCell = (key) => document.querySelector(`#bag-panel .bag-cell[data-k="${key}"]:not(.empty)`);
  function berryDue() {
    const f = shinyForecast(), pace = pacePerHour();
    let miss = null;
    for (const h of berryAims(f)) {
      const d = berryWhen(h, f, pace);
      if (!d.now || berryCatches(h.n, +f.top[1].mult || 1)) return { f, ...d, miss };
      miss ??= h.n;
    }
    return miss == null ? null : { f, n: miss, covered: false, now: false, at: null, miss };
  }
  function berryTick() {
    berryState = null;
    const adv = ADV();
    if ((!berryAuto && !shinyAuto) || special(adv) || adv.paused || catchUpOwed()) return;
    const d = berryDue();
    if (!d) return;
    if (holding && !holding.steer && d.n >= holding.n) return;   // a held shiny's battle, and any after it, wait for it to land: a berry eaten for them now would run out first
    const key = d.f.top[0], say = (k, n = d.n) => { berryState = { k, n }; };
    if (!d.now && d.miss != null) return say('miss', d.miss);
    if (d.covered) return say('lasts');
    if (!d.now) return say('at', d.at);
    let have = 0;
    try { have = +NS.Game.itemCount(key) || 0; } catch {}
    if (!(have > 0)) return say('none');
    if (berryRun.n === d.n && berryRun.tries >= BERRY_TRIES) return say('failed');
    if (!berryCell(key)) return say('nobag');
    say('soon');
    if (berryQueued) return;
    berryQueued = setTimeout(() => {
      berryQueued = null;
      try {
        if (!ownsGameLock() || document.hidden || special(ADV())) return;
        const again = berryDue(), cell = again && berryCell(again.f.top[0]);
        if (!cell || again.n !== d.n || !again.now) return;
        berryRun = { n: d.n, tries: berryRun.n === d.n ? berryRun.tries + 1 : 1 };
        cell.click();
      } catch {}
    }, randInt(1500, 4000));
  }
  function setBerryAuto(on) {
    berryAuto = on; clearTimeout(berryQueued); berryQueued = null; berryRun = { n: -1, tries: 0 };
    store.set('berryAuto', berryAuto); tick(true);
  }
  // ---------- Capture berry for steering ----------
  // When the shiny steering goes for needs a capture berry for its one ball, the steering switch eats one the shiny
  // berry's way: by its cell in the game's Consumables box after the usual 1.5–4 second wait, once the battle is
  // BERRY_LEAD minutes away at the recent pace but no fewer than BERRY_NEAR battles (within BERRY_BLIND while no pace is
  // known), and at once while that battle is on. A berry eaten then lasts its hour past the battle. Of the berries its
  // species need (catchOdds), the strongest, so whichever of them comes is caught. Two tries a shiny. For a landing on
  // the other side of an unfinished link it waits until steering has crossed (onLandSide): the berry counted is in that
  // side's bag, and one eaten on the side the link leaves from does nothing on the side it opened.
  const onLandSide = (o) => { const L = NS.Game.S?.link; if (!L || o?.ch == null) return true; try { return NS.Game.groupOf(regionOfCh(o.ch)) === L.side; } catch { return true; } };
  function catchDue(plan, o) {
    const want = plan.live ? plan.ids : plan.goal, mult = (k) => +NS.CONFIG?.BUFF_BERRIES?.[k]?.mult || 0;
    const keys = (o?.hits || []).filter((e) => e.eat && e.berry && want.has(e.id)).map((e) => e.berry).sort((a, b) => mult(b) - mult(a));
    if (!keys.length) return null;
    const k = plan.n - plan.w, span = eatSpan(pacePerHour());
    return { key: keys[0], n: plan.n, now: !!plan.live || k <= span, at: plan.n - span };
  }
  function catchTick(plan, o) {
    const due = catchDue(plan, o);
    if (!due) return;
    const say = (k, n = due.n) => { catchState = { k, n, key: due.key }; };
    if (!due.now) return say('at', due.at);
    if (!onLandSide(o)) return say('soon');
    let have = 0;
    try { have = +NS.Game.itemCount(due.key) || 0; } catch {}
    if (!(have > 0)) return say('none');
    if (catchRun.n === due.n && catchRun.tries >= BERRY_TRIES) return say('failed');
    if (!berryCell(due.key)) return say('nobag');
    say('soon');
    if (catchQueued) return;
    catchQueued = setTimeout(() => {
      catchQueued = null;
      try {
        if (!shinyAuto || !ownsGameLock() || document.hidden || special(ADV())) return;
        const p = landPlan(), a = p && !p.far ? landAct(p) : null, again = a && a.kind !== 'none' ? catchDue(p, a.o) : null;
        const cell = again && again.now && again.n === due.n && onLandSide(a.o) && berryCell(again.key);
        if (!cell) return;
        catchRun = { n: due.n, tries: catchRun.n === due.n ? catchRun.tries + 1 : 1 };
        cell.click();
      } catch {}
    }, randInt(1500, 4000));
  }
  // ---------- Draw berries for a pick ----------
  // A pick only draw berries give, planned with them, has steering eat each one battle n does not meet yet the capture
  // berry's way: by its cell in the game's Consumables box after the usual 1.5–4 second wait, once the battle is
  // eatSpan battles away, so the berry still works as the battle starts and its species is drawn: those held in the bag
  // of the place it lands, once on that side (onLandSide). Two tries a berry and shiny.
  function drawDue(plan, o) {
    if (plan.live || !plan.draws?.length) return null;
    const meets = drawBoosts(plan.n, curRegion()), reg = o?.ch != null ? regionOfCh(o.ch) : curRegion();
    const key = plan.draws.find((k) => !drawHas(meets, k) && heldCount(k, reg) > 0);
    if (!key) return null;
    const span = eatSpan(pacePerHour());
    return { key, n: plan.n, now: plan.n - plan.w <= span, at: plan.n - span };
  }
  function drawTick(plan, o) {
    const due = drawDue(plan, o);
    if (!due) return;
    const say = (k, n = due.n) => { drawState = { k, n, key: due.key }; }, same = (r) => r.n === due.n && r.key === due.key;
    if (!due.now) return say('at', due.at);
    if (!onLandSide(o)) return say('soon');
    if (!(heldCount(due.key) > 0)) return say('none');
    if (same(drawRun) && drawRun.tries >= BERRY_TRIES) return say('failed');
    if (!berryCell(due.key)) return say('nobag');
    say('soon');
    if (drawQueued) return;
    drawQueued = setTimeout(() => {
      drawQueued = null;
      try {
        if (!shinyAuto || !ownsGameLock() || document.hidden || special(ADV())) return;
        const p = landPlan(), a = p && !p.far ? landAct(p) : null, again = a && a.kind !== 'none' ? drawDue(p, a.o) : null;
        const cell = again && again.now && same(again) && onLandSide(a.o) && berryCell(again.key);
        if (!cell) return;
        drawRun = { n: due.n, key: due.key, tries: same(drawRun) ? drawRun.tries + 1 : 1 };
        cell.click();
      } catch {}
    }, randInt(1500, 4000));
  }
  // ---------- The queue's target berry ----------
  // While the queue hunts a Pokémon met in wild battles, or a Mega Stone where its family drops it, in the chapter you
  // are in, the rare-family berry (Cheri: Common alone, Bluk: Uncommon ×2, Nanab: Rare ×2) a run there meets the target
  // with most (huntMeets) is the one to have working. Eaten from the bag when it meets the target at least HUNT_GAIN
  // times as often as the one working now, or none, replacing it; eaten again while it does so against none, with
  // fewer than RENEW_LEFT left on it. Not for a fixed encounter, a phenomenon, a roamer, a legend zone or a Mega Raid:
  // no berry changes those. The shiny berry's way: by its cell in the game's Consumables box after the usual 1.5–4
  // second wait; two tries a time. While it hunts there, it rules the rare family: the berries kept going leave it.
  const HUNT_GAIN = 1.1, RENEW_LEFT = 2 * 60e3;
  // The target's battles a run of chapter ch meets with the draw berries bm (boostOf): each route step on now, its wild
  // battles times the share of the target's species (ids) in its table, as the queue's rates reckon it; for a stone's
  // drop (d), only the steps where and when it falls
  function huntMeets(ch, ids, bm, d = null) {
    const steps = (NS.STORY.CHAPTERS[ch]?.steps || []).filter((s) => s.kind === 'route'), reg = regionOfCh(ch);
    let n = 0;
    steps.forEach((step, i) => {
      if (!(+step.wild > 0) || stepWhen(step).length) return;
      if (d && (!dropAt(d, step.name, reg) || (d.when && (indoorStep(step, ch) || !condAt(d.when, null, weatherAt(step, ch)))))) return;
      for (const e of stepPool(ch, steps, i, bm)) if (e.on && ids.has(e.id)) n += (+step.wild || 0) * (+e.pct || 0);
    });
    return n;
  }
  // What the queue's pick (stones: its Mega Stone) meets its target with in the chapter you are in, by rare-family berry:
  // none, the one working (cur, now), each of them (all), the best in the bag (best) and the best there is (top); with
  // the battles a run there plays (upto). wait: hunted in another chapter, not reached yet; null when no berry counts.
  function huntPlan(stones) {
    const adv = ADV(), plan = queuePlan(stones), p = plan.pick;
    if (!p || p.zone != null || p.raid || p.ph || p.ch == null) return null;
    if (p.ch !== adv.chapter) return { wait: true };
    const e = queue[queueAt(p)], spot = e && (plan.idx.get(qKey(e)) || []).find((s) => s.ch === p.ch);
    const reg = regionOfCh(p.ch), d = p.gem ? dropOf(p.gem) : null;
    if (!spot || spot.st || spot.ph || (p.gem && !d) || !berryFits(reg)) return null;
    const ids = new Set(d ? d.fam : [p.id]), B = NS.CONFIG?.BUFF_BERRIES || {}, dex = berryMult('dex', reg);
    const meets = (rare) => huntMeets(p.ch, ids, { rare, dex }, d);
    const cur = rareBerry(reg)?.key || null, none = meets(null), now = cur ? meets(cur) : none;
    const all = Object.keys(B).filter((k) => B[k]?.family === 'rare' && keyLike(k)).map((key) => ({ key, n: key === cur ? now : meets(key) }));
    const most = (list) => list.reduce((a, x) => (!a || x.n > a.n ? x : a), null);
    return { cur, left: berryLeft('rare', reg), none, now, all, best: most(all.filter((x) => heldCount(x.key) > 0)), top: most(all), upto: spot.upto || 0 };
  }
  // The berry due for the target (key; renew: the one working, eaten again), or what it does instead (k)
  function huntDue(stones) {
    const h = huntPlan(stones);
    if (!h) return { k: 'skip' };
    if (h.wait) return { k: 'wait' };
    const beats = (a, b) => a > 0 && a >= b * HUNT_GAIN, until = NS.Game.S.buffs?.rare?.until || 0;
    if (h.best && h.best.key !== h.cur && beats(h.best.n, h.now)) return { key: h.best.key, from: h.now, to: h.best.n, upto: h.upto, sig: `${h.best.key}<${h.cur}` };
    if (h.cur && beats(h.now, h.none)) {
      const m = Math.max(1, Math.ceil(h.left / 60000));
      if (h.left > RENEW_LEFT) return { k: 'on', key: h.cur, m };
      return heldCount(h.cur) > 0 ? { key: h.cur, renew: true, sig: `${h.cur}:${until}` } : { k: 'out', key: h.cur, m };
    }
    return h.top && beats(h.top.n, h.now) ? { k: 'none', key: h.top.key } : { k: 'nohelp' };
  }
  function huntTick(mode) {
    huntState = null;
    if (!huntBerry || (mode !== 'queue' && mode !== 'stones')) return;
    const adv = ADV();
    if (special(adv) || adv.paused || catchUpOwed()) return;
    const stones = mode === 'stones', due = huntDue(stones);
    // It rules the rare family while it weighs a berry for a target in the chapter you are in
    const rules = !['skip', 'wait'].includes(due.k), say = (k) => { huntState = { ...due, k, rules }; };
    if (!due.sig) return say(due.k);
    if (huntRun.sig === due.sig && huntRun.tries >= BERRY_TRIES) return say('failed');
    if (!berryCell(due.key)) return say('nobag');
    say(due.renew ? 'renew' : 'soon');
    if (huntQueued) return;
    huntQueued = setTimeout(() => {
      huntQueued = null;
      try {
        if (!huntBerry || !ownsGameLock() || document.hidden || special(ADV()) || moveMode() !== (stones ? 'stones' : 'queue')) return;
        const again = huntDue(stones), cell = again.sig === due.sig && berryCell(due.key);
        if (!cell) return;
        huntRun = { sig: due.sig, tries: huntRun.sig === due.sig ? huntRun.tries + 1 : 1 };
        cell.click();
      } catch {}
    }, randInt(1500, 4000));
  }
  function setHuntBerry(on) {
    huntBerry = on; clearTimeout(huntQueued); huntQueued = null; huntRun = { sig: '', tries: 0 };
    store.set('huntBerry', huntBerry); tick(true);
  }
  // ---------- Berries kept working ----------
  // The Hunt tab's lit berries stay working. With none of a family working, its lit berry that does most (its mult; the
  // first lit on a tie) is eaten from the bag; the one working, when lit, is eaten again with fewer than RENEW_LEFT left,
  // the same berry adding its hour, so the game asks nothing. Another berry of the family working (eaten by hand) is
  // left to run out. A due berry the bag lacks is said only when no other is due. The shiny berry's way: by its cell in
  // the game's Consumables box after the usual 1.5–4 second wait; two tries a time. Not while the adventure is paused,
  // nor in a family the queue's target berry rules (skip).
  // The families only wild battles use: waiting in a League for a held shiny, where no wild battle passes, they are let run
  // out, and kept working again once steering leaves
  const WILD_FAMILIES = ['capture', 'dex', 'horde', 'rare', 'roam', 'shiny'];
  function renewDue(skip = null) {
    const G = NS.Game, B = NS.CONFIG?.BUFF_BERRIES || {}, now = G.time(), fams = new Map();
    const league = idling?.kind === 'park' || idling?.kind === 'parked';
    for (const key of renewKeys) {
      const fam = B[key]?.family;
      if (fam && fam !== skip && !(league && WILD_FAMILIES.includes(fam))) fams.set(fam, [...(fams.get(fam) || []), key]);
    }
    let lacking = null;
    for (const [fam, keys] of fams) {
      // The one working here: eaten on the side a link leaves from, it does nothing on the side the link opened, where
      // the game eats another from scratch
      const cur = buffOn(fam) ? G.S.buffs[fam] : null, left = (+cur?.until || 0) - now;
      let due = null;
      if (left > 0) { if (keys.includes(cur.key) && left <= RENEW_LEFT) due = { key: cur.key, until: cur.until }; }
      else {
        const best = keys.slice().sort((a, b) => (+B[b].mult || 0) - (+B[a].mult || 0));
        due = { key: best.find((k) => heldCount(k) > 0) || best[0], until: +cur?.until || 0, start: true };
      }
      if (!due) continue;
      if (heldCount(due.key) > 0) return due;
      lacking ||= due;
    }
    return lacking;
  }
  function renewTick(skip = null) {
    renewState = null;
    const adv = ADV();
    if (!renewKeys.size || adv.paused || catchUpOwed()) return;
    const d = renewDue(skip);
    if (!d) return;
    const sig = `${d.key}:${d.until}`, say = (k) => { renewState = { k, key: d.key, ...(d.start ? { start: true } : {}) }; };
    if (!(heldCount(d.key) > 0)) return say('none');
    if (renewRun.sig === sig && renewRun.tries >= BERRY_TRIES) return say('failed');
    if (!berryCell(d.key)) return say('nobag');
    say('soon');
    if (renewQueued) return;
    renewQueued = setTimeout(() => {
      renewQueued = null;
      try {
        if (!ownsGameLock() || document.hidden) return;
        const again = renewDue(skip), cell = again?.key === d.key && again.until === d.until && berryCell(d.key);
        if (!cell) return;
        renewRun = { sig, tries: renewRun.sig === sig ? renewRun.tries + 1 : 1 };
        cell.click();
      } catch {}
    }, randInt(1500, 4000));
  }
  function setRenew(key, on) {
    if (!keyLike(key)) return;
    if (on) renewKeys.add(key); else renewKeys.delete(key);
    clearTimeout(renewQueued); renewQueued = null; renewRun = { sig: '', tries: 0 };
    store.set('renew', [...renewKeys]); tick(true);
  }
  // Every species battle n can be where steering can still put it, with the draw berries eaten for it (draws): on this
  // run, or on a fresh run of any chapter steering uses, at a step a restart can still give n (reach). Each species keeps
  // its best place: in reach, the one ball holding, then the larger share; places counts those in reach.
  function shinyOptions(n, mult = 1, draws = []) {
    const adv = ADV(), out = new Map(), d = n - wildAfterMove();
    const score = (x) => (x.reach ? 4 : 0) + (x.ok ? 2 : x.berry ? 1 : 0);
    const add = (o, place) => {
      for (const e of o.entries) {
        if (e.veiled) continue;
        const x = { ...e, ...place }, b = out.get(e.id), places = (b?.places || 0) + (place.reach ? 1 : 0);
        if (!b || score(x) > score(b) || (score(x) === score(b) && x.p > b.p + 1e-9)) out.set(e.id, { ...x, places });
        else b.places = places;
      }
    };
    const at = adv && !special(adv) ? numberedAhead(adv).find((x) => x.n === n) : null;
    if (at && shinyAt(n, regionOfCh(adv.chapter), mult)) add(landOdds(adv.nodes[at.i], adv.chapter, n, draws), { ch: adv.chapter, stay: at.i, reach: true });
    for (const ch of landChapters(null)) {
      if (!shinyAt(n, regionOfCh(ch), mult)) continue;
      const list = freshWilds(ch);
      list.forEach((w, k) => {
        if (k && list[k - 1].step === w.step) return;
        let to = k;
        while (list[to + 1]?.step === w.step) to++;
        add(landOddsAt(ch, w, n, draws), { ch, step: w.step, from: k, to, reach: k <= d });
      });
    }
    return [...out.values()];
  }
  // ---------- What a shiny can be later ----------
  // The game draws a wild battle's species as the battle starts, from its step's table as the game's clock has it then:
  // the time of day and the step's weather that hour (drawn from a fixed seed, so known ahead) change the table, and so
  // the species the battle's fixed roll lands on, while day and night routes and rooms open only at low tide change
  // which steps a fresh run holds. So the draws are made again at each moment of the next 24 hours where one of those
  // changes (changeTimes), on the game's clock: Game.setClock, put back before anything else runs, and only while the
  // game has not set its clock itself (as it does catching up). The berries battle n meets there are those working now
  // that last until then, and a moment one runs out is one more change (drawBoosts); a battle shiny only by the shiny
  // berry working now is drawn only until it runs out, another such moment, and its one ball counts a capture berry
  // working now only while that lasts. In a chapter, a moment whose time of
  // day, tide, step weathers and berries match one made already gives the same, and one matching now what shinyOptions
  // gives. Two tables the game reads off the real clock instead: past a change of season, a step whose habitat changes
  // with the seasons is left out, and past midnight in Paris so is the Friend Safari, which keeps only the species of
  // the game's day's type (Adventure.safariType); so is this run's step once a roamer in its chapter moves on (its
  // weather goes with it). Each species in reach keeps, of its places, the earliest stretch of moments in a row giving it
  // there that battle n can be fought in (spanOf): when it starts and ends (until: null past the 24 hours; the shiny
  // there running out ends it too), and what differs there from now: the time of day, the step's weather ('clear' for
  // none) or the tide. A step's draw is kept while what it reads stays (the battle, the berries eaten, the chapters
  // unlocked, the region, a link, Pokédex registrations, the game's day), so a new minute or battle only reads the
  // weather and tides again; draws and result are kept for the last few battles asked about (LATER_KEEP), as the panel
  // and steering may each ask about another.
  // A stretch battle n can be fought in lasts a minute at least, and as long as the battles up to it after a move there
  // take at the recent pace: a shorter one, as between two berries eaten together running out a moment apart, cannot be
  // landed
  const laterMemo = new Map(), LATER_KEEP = 4, LATER_MIN = 60e3;
  function shinyLater(n, mult = 1) {
    const G = NS.Game, S = G.S, adv = ADV(), CH = NS.STORY.CHAPTERS, catchUp = NS.CatchUp;
    if (!adv || G.inSandbox?.() || catchUp?.busy || catchUp?.pending || Math.abs(G.now() - G.time()) > 1000) return [];
    const now = gameNow(), d = n - wildAfterMove(), at = !special(adv) ? numberedAhead(adv).find((x) => x.n === n) : null;
    const buffs = Object.entries(S.buffs || {}).filter(([, b]) => b?.until > G.time()).map(([f, b]) => `${f}:${b.key}:${b.side || ''}`).join();
    const regs = Object.values(S.dex || {}).reduce((s, x) => s + Object.keys(x?.regs || {}).length, 0);
    let today = '';
    try { today = NS.Underground.dayKey(G.time()); } catch {}
    const drawKey = [trainerKey(), n, adv.unlocked | 0, curRegion(), buffs, JSON.stringify(S.link || null), regs, today].join('|');
    const key = [drawKey, mult, Math.floor(now / 60000), d, at?.i ?? '', bagKey()].join('|');
    let memo = laterMemo.get(n);
    if (memo?.key === key && memo.nodes === adv.nodes) return memo.val;
    if (memo?.drawKey !== drawKey) memo = { drawKey, drawn: new Map() };
    laterMemo.delete(n); laterMemo.set(n, memo);
    while (laterMemo.size > LATER_KEEP) laterMemo.delete(laterMemo.keys().next().value);
    const shinyEnd = (reg) => (shinyBare(n, reg, mult) ? Infinity : now + berryLeft('shiny', reg));
    const ends = [...DRAW_FAMILIES.map((f) => berryLeft(f, curRegion())), shinyEnd(curRegion()) - now].filter((ms) => ms > 0 && ms <= AHEAD).map((ms) => now + ms);
    const drawn = memo.drawn, times = [...new Set([...changeTimes(now), ...ends])].sort((a, b) => a - b);
    let seasonEnd = Infinity, dayEnd = now;
    try { seasonEnd = NS.DAYTIME.seasonUntil(now); } catch {}
    // The game's day turns at midnight in Paris (Underground.dayKey's), on one of the weather hours
    try { dayEnd = times.find((t) => NS.Underground.dayKey(t) !== today) ?? Infinity; } catch {}
    const seasons = new Set((NS.DAYTIME?.SEASONS || []).map((s) => s.key));
    const seasonal = (node) => {
      try {
        const h = NS.HABITATS?.[NS.Adventure.habitatKey(node)];
        return !!h && Object.entries(h).some(([k, tbl]) => seasons.has(k) || Object.keys(tbl || {}).some((id) => NS.FORMS?.seasonOf?.(+id)));
      } catch { return false; }
    };
    const isSafari = (node) => { try { return !!NS.Adventure.isSafari?.(node); } catch { return false; } };
    // Until when a step can be drawn ahead: the season's end for one whose habitat changes with the seasons (and this
    // run's special step), the day's end for the Safari
    const stopOf = (node, special = false) => Math.min(special || seasonal(node) ? seasonEnd : Infinity, isSafari(node) ? dayEnd : Infinity);
    const wx = (node) => { try { return NS.WEATHER.current(node) || ''; } catch { return ''; } };
    const tide = (t) => { try { return NS.STORY.lowTide(t) ? 'tide-low' : 'tide-high'; } catch { return ''; } };
    // A step's draw with the berries bm sets, kept by its key (none for this run's step)
    const draw = (node, ch, k, bm) => {
      if (k && drawn.has(k)) return drawn.get(k);
      let r = null;
      try { r = previewWild(node, ch, n, bm); } catch {}
      const out = (r?.entries || []).filter((e) => !veiledOn(node, e.id));
      if (k) drawn.set(k, out);
      return out;
    };
    const roamUntil = new Map();
    for (const r of roamList()) { const ch = r.caught ? null : roamChapter(r.id); if (ch != null) roamUntil.set(ch, r.at.until); }
    // Fresh runs of the chapters steering uses, and this run where n falls on it
    const places = [];
    for (let ch = 0; ch <= (adv.unlocked | 0) && ch < CH.length; ch++) {
      const c = CH[ch], reg = regionOfCh(ch);
      if (!c || c.league || !regionOpen(reg) || roamUntil.has(ch) || !shinyAt(n, reg, mult)) continue;
      const routes = (c.steps || []).filter((s) => s.kind === 'route');
      if (!routes.some((s) => +s.wild > 0)) continue;
      const nodes = routes.map((step, i) => routeNode(ch, { step, i, len: routes.length }));
      places.push({ ch, nodes, tides: routes.some((s) => s.tides || s.tide), stop: nodes.map((node) => stopOf(node)), until: shinyEnd(reg) });
    }
    if (at && shinyAt(n, regionOfCh(adv.chapter), mult)) {
      const node = adv.nodes[at.i];
      places.push({ ch: adv.chapter, nodes: [node], tides: false, stop: [stopOf(node, !!node?.special)], stay: at.i, until: Math.min(roamUntil.get(adv.chapter) ?? Infinity, shinyEnd(regionOfCh(adv.chapter))) });
    }
    // What a place's draws depend on at time t (now when null): the time of day, the tide where a step waits for one,
    // each step's weather, and the draw berries battle n meets there (bm, bk as text)
    const stateOf = (p, t) => {
      const bm = drawBoosts(n, regionOfCh(p.ch), [], t == null ? 0 : t - now);
      return { ph: phaseAt(t), tide: p.tides ? tide(t ?? now) : '', wx: p.nodes.map(wx), bm, bk: `${bm.rare}:${bm.dex}` };
    };
    // Which steps are past their stop at t, as text
    const pastOf = (p, t) => p.stop.map((x) => (t >= x ? 1 : 0)).join('');
    const sigOf = (s, past) => [s.ph, s.tide, s.wx.join(','), s.bk, past].join('|');
    // A step whose time of day, tide, weather and berries are those now is numbered and drawn as shinyOptions has it: left
    // out
    const runDraws = (p, t, s) => {
      const same = (i) => s.ph === p.s0.ph && s.tide === p.s0.tide && s.wx[i] === p.s0.wx[i] && s.bk === p.s0.bk;
      if (p.stay != null) return t >= p.stop[0] || same(0) ? [] : [{ i: 0, entries: draw(p.nodes[0], p.ch, null, s.bm) }];
      const list = freshWilds(p.ch, t), out = [];
      list.forEach((w, k) => {
        if ((k && list[k - 1].step === w.step) || k > d || t >= p.stop[w.i] || same(w.i)) return;
        let to = k;
        while (list[to + 1]?.step === w.step) to++;
        out.push({ i: w.i, step: w.step, from: k, to, entries: draw(p.nodes[w.i], p.ch, `${p.ch}|${w.i}|${s.ph}|${s.wx[w.i]}|${s.bk}`, s.bm) });
      });
      return out;
    };
    for (const p of places) { p.s0 = stateOf(p, null); p.sig0 = sigOf(p.s0, pastOf(p, now)); p.made = new Map(); }
    try {
      times.forEach((t, w) => {
        G.setClock(t);
        for (const p of places) {
          if (t >= (p.until ?? Infinity)) continue;
          const s = stateOf(p, t), sig = sigOf(s, pastOf(p, t));
          if (sig === p.sig0) continue;
          let m = p.made.get(sig);
          if (!m) p.made.set(sig, m = { s, wins: [], steps: runDraws(p, t, s) });
          m.wins.push(w);
        }
      });
    } finally { G.setClock(null); }
    // Each species at each place: the moments that give it, each with its state and draw there
    const found = new Map();
    for (const p of places) {
      for (const m of p.made.values()) {
        for (const st of m.steps) {
          for (const e of st.entries) {
            const k = `${e.id}|${p.ch}|${p.stay != null ? 'run' : st.i}`;
            let f = found.get(k);
            if (!f) found.set(k, f = { id: e.id, place: p, i: st.i, wins: new Map() });
            for (const w of m.wins) f.wins.set(w, { s: m.s, p: e.p, step: st.step, from: st.from, to: st.to });
          }
        }
      }
    }
    // Its first stretch of moments in a row there long enough for battle n (LATER_MIN), with the state at its start
    const pace = pacePerHour();
    const spanOf = (f) => {
      const ws = [...f.wins.keys()].sort((a, b) => a - b);
      for (let i = 0, j = 0; i < ws.length; i = j + 1) {
        for (j = i; ws[j + 1] === ws[j] + 1; j++);
        const x = f.wins.get(ws[i]), at = times[ws[i]], end = Math.min(ws[j] + 1 < times.length ? times[ws[j] + 1] : Infinity, f.place.until ?? Infinity);
        if (end - at >= Math.max(LATER_MIN, pace ? ((x.from ?? 0) + 1) / pace * HOUR : 0)) return { ...x, at, until: end < Infinity ? end : null };
      }
      return null;
    };
    const keysOf = (f, s) => {
      const s0 = f.place.s0, out = [];
      if (s.ph !== s0.ph) out.push(NS.DAYTIME.PHASES?.[s.ph]?.key);
      if (s.wx[f.i] !== s0.wx[f.i]) out.push(s.wx[f.i] || 'clear');
      if (s.tide !== s0.tide) out.push(s.tide);
      return out.filter(Boolean);
    };
    const best = new Map(), odds = new Map(), sc = (x) => (x.ok ? 2 : x.berry ? 1 : 0);
    for (const f of found.values()) {
      const x = spanOf(f);
      if (!x) continue;
      const ch = f.place.ch, reg = regionOfCh(ch), at = x.at, ok = `${f.id}|${reg}|${captureAt(n, reg, at)}`;
      if (!odds.has(ok)) odds.set(ok, catchOdds(f.id, n, reg, landEats(reg), at));
      const o = { id: f.id, p: x.p, ch, step: x.step, from: x.from, to: x.to, stay: f.place.stay, reach: true, at, until: x.until, keys: keysOf(f, x.s), ...odds.get(ok) };
      const b = best.get(f.id);
      if (!b || o.at < b.at || (o.at === b.at && (sc(o) > sc(b) || (sc(o) === sc(b) && o.p > b.p + 1e-9)))) best.set(f.id, { ...o, places: (b?.places || 0) + 1 });
      else b.places++;
    }
    const val = [...best.values()];
    Object.assign(memo, { key, nodes: adv.nodes, val });
    return val;
  }
  // What a battle can be, one row per evolution line: the stage to catch (the earliest, in reach, the one ball holding,
  // the larger share, then the lower stage), with the line's target number, its best guide recommendation, whether
  // that stage is one the game ranks Rare or above (rare), one the wild rarely gives (scarce: its best share) or a
  // special form (form: the species it is a form of), and the Megas it becomes (mega)
  function shinyLines(opts) {
    const score = (x) => (x.reach ? 4 : 0) + (x.ok ? 2 : x.berry ? 1 : 0), time = (x) => x.at ?? 0;
    const best = new Map(), target = new Map(), rec = new Map();
    for (const o of opts) {
      const base = lineBase(o.id), b = best.get(base);
      if (!b || time(o) < time(b) || (time(o) === time(b) && (score(o) > score(b) || (score(o) === score(b) && (o.p > b.p + 1e-9 || (o.p > b.p - 1e-9 && lineDepth(o.id) < lineDepth(b.id))))))) best.set(base, { ...o, base });
    }
    [...shinyPicks].forEach((id, i) => { const b = lineBase(id); if (!target.has(b)) target.set(b, i); });
    try { for (const r of shinyRecs()) { const b = lineBase(r.target); if (!rec.has(b)) rec.set(b, r); } } catch {}
    return [...best.values()].map((x) => ({ ...x, target: target.has(x.base) ? target.get(x.base) : null, rec: rec.get(x.base) || null, rare: rareTier(x.id), scarce: scarceShare(x.id), form: formOf(x.id), mega: megaReach(x.id) }));
  }
  // The game's own rarity tiers: Rare, Legendary and Unique, those it gives an Ultra or Master Ball
  const rareTier = (id) => { try { return ['rare', 'legendary', 'unique'].includes(NS.Game.tierOf(id)?.key); } catch { return false; } };
  // A Pokémon the wild rarely gives: under SCARCE percent of the encounters wherever the game's tables meet it, or a stage
  // before it, the game's own cut for a rare encounter as its rarity tier counts it. A form goes by its own line when the
  // tables hold any of it (a Flabébé's flower), by its species' line when the draw makes it (a female, a Vivillon's
  // pattern). Its best share, 0 when no table holds it; null when it is met more often, or with no tables to tell.
  // Legendaries rank apart.
  const SCARCE = 5;
  let wildBest = null;
  function scarceShare(id) {
    const H = NS.HABITATS;
    if (!wildBest || wildBest.H !== H) {
      // Each habitat's base table and each of its conditions' merged into it, quest tables aside; a form on its own
      const map = new Map();
      for (const h of Object.values(H || {})) {
        const base = h?.base || {};
        const tables = [base, ...Object.entries(h || {}).filter(([k]) => k !== 'base' && k !== 'lv' && !k.startsWith('quest:')).map(([, v]) => ({ ...base, ...v }))];
        for (const tb of tables) {
          const sum = Object.values(tb).reduce((s, w) => s + (+w > 0 ? +w : 0), 0);
          if (sum > 0) for (const [k, w] of Object.entries(tb)) if (+w > 0) map.set(+k, Math.max(map.get(+k) || 0, 100 * w / sum));
        }
      }
      wildBest = { H, map };
    }
    const dex = NS.Game.DEX?.[id];
    if (!wildBest.map.size || !dex || dex.legendary || dex.mythical) return null;
    const line = (k0) => { const out = [k0]; for (let l = evoLink(k0), k = 0; l && k < 4; l = evoLink(l.from), k++) out.push(l.from); return out; };
    let ids = line(id);
    if (!ids.some((k) => wildBest.map.has(k))) {
      let b = id;
      try { b = NS.FORMS?.baseOf?.(id) ?? id; } catch {}
      if (b !== id) ids = line(b);
    }
    const s = Math.max(...ids.map((k) => wildBest.map.get(k) || 0));
    return s < SCARCE ? s : null;
  }
  // A form of another species (a Basculin's stripes, a Flabébé's flower, a Pumpkaboo's size…): the species it is a form
  // of, or null for a Mega and for a female's looks, met as often as a male
  let formList = null;
  function formOf(id) {
    try {
      const b = NS.FORMS?.baseOf?.(id), list = NS.FORMS?.LIST;
      if (b == null || b === id || NS.Game.DEX?.[id]?.mega) return null;
      if (!formList || formList.list !== list) formList = { list, map: new Map((Array.isArray(list) ? list : []).map((e) => [e?.id, e])) };
      return formList.map.get(id)?.female ? null : b;
    } catch { return null; }
  }
  // The Megas a Pokémon becomes, as it is or once evolved (evoLink, as a line's stages run): those the game has a Mega
  // Stone for (MEGA_GEMS), by the species that takes the stone, the nearest first; null when none
  let megaBases = null;
  function megaReach(id) {
    const gems = NS.MEGA_GEMS;
    if (!megaBases || megaBases.gems !== gems) {
      const map = new Map();
      for (const g of Array.isArray(gems) ? gems : []) {
        if (!Number.isInteger(g?.mega)) continue;
        let base = g.mega;
        try { base = NS.FORMS?.baseOf?.(g.mega) ?? g.mega; } catch {}
        if (base !== g.mega) map.set(base, [...(map.get(base) || []), g.mega]);
      }
      megaBases = { gems, map };
    }
    const out = [];
    for (const [base, megas] of megaBases.map) {
      let k = base, d = 0;
      for (let l = evoLink(k); k !== id && l && d < 4; l = evoLink(k)) { k = l.from; d++; }
      if (k === id) out.push({ from: base, megas, d });
    }
    return out.length ? out.sort((a, b) => a.d - b.d || a.from - b.from) : null;
  }
  // A shiny option's Mega title: for each species that takes a stone, the Megas it becomes
  const megaTip = (o) => (o.mega || []).map((x) => T().shOptMega(x.from === o.id ? '' : rawName(x.from), x.megas.map(rawName).join(' / '))).join(' · ');
  // The region whose Shiny Pokédex a shiny of a species counts in, as the game counts it (Game.shinyDex): the one listing
  // its base species, so a regional form counts with its species; legendaries, mythicals and trade-quest Pokémon count
  // in none. By base species, with that region's Shiny Pokédex as it is now.
  function shinyDexBy() {
    const out = new Map();
    for (const r of NS.STORY.REGIONS || []) {
      if (!Array.isArray(r.dex)) continue;
      let d = null;
      try { d = NS.Game.shinyDex(r.key); } catch {}
      for (const id of d?.ids || []) out.set(id, { key: r.key, d });
    }
    return out;
  }
  // The region a shiny option names: the Shiny Pokédex it counts in, as { key, d (that Shiny Pokédex), got (whether it
  // has the species yet) }; for one counting in none, its region in the game's Pokédex with no d
  function shinyDexOf(id, by) {
    let base = id;
    try { base = NS.FORMS?.baseOf?.(id) ?? id; } catch {}
    const x = by.get(base);
    if (x) {
      let got = false;
      try { got = !!NS.Game.shinyGot(base); } catch {}
      return { ...x, got };
    }
    let key = null;
    try { key = NS.Game.regionOfDex(id) || null; } catch {}
    return key && { key, d: null, got: false };
  }
  // The rows of what battle n can catch: those worth catching (the pick, the targets in order, the guide's
  // recommendations by rank, then the Rare ones, those the wild rarely gives, special forms, then those that Mega Evolve
  // as they are or once evolved; on a tie, those needing no berry, then those caught now before those caught later) or,
  // with all, every line after them; with both counts. Past the pick and the targets, all those whose shiny the save
  // lacks come before those it holds, its own or its family's: the shiny stat bonus grows with the species of a
  // region's Shiny Pokédex, so a second one adds nothing. With later, the lines battle n gives in reach only at another
  // time of day, weather or tide in the next 24 hours join (ahead), each at its earliest moment. Then those only draw
  // berries in the bag give now (drawWorlds), each with the berries it needs (draws), fewest first. opts holds every
  // option so found.
  function shinyRows(n, mult = 1, all = false, later = false) {
    const id = choiceFor(n), pick = id == null ? null : lineBase(id), opts = [], lines = [], seen = new Set();
    const take = (list) => { for (const x of list) if (!seen.has(x.base)) { seen.add(x.base); lines.push(x); } };
    let ahead = [];
    for (const draws of drawWorlds(n)) {
      const o = shinyOptions(n, mult, draws).map((x) => (draws.length ? { ...x, draws } : x));
      opts.push(...o);
      take(shinyLines(o.filter((x) => x.reach && (x.ok || x.berry))));
      if (later && !draws.length) take(shinyLines(ahead = shinyLater(n, mult).filter((x) => x.ok || x.berry)));
    }
    const worth = lines.filter((x) => x.target != null || x.rec || x.rare || x.scarce != null || x.form != null || x.mega || x.base === pick);
    // Past the pick and the targets, a shiny held, its own or its family's, sorts after every one not held
    const heldMemo = new Map(), held = (x) => { if (!heldMemo.has(x)) heldMemo.set(x, shinyHeld(x) ? 1 : 0); return heldMemo.get(x); };
    const rows = (all ? lines : worth).sort((a, b) => (b.base === pick) - (a.base === pick)
      || (a.target ?? 1e9) - (b.target ?? 1e9) || held(a.id) - held(b.id) || (a.rec?.rank ?? 1e9) - (b.rec?.rank ?? 1e9) || b.rare - a.rare
      || (b.scarce != null) - (a.scarce != null) || (b.form != null) - (a.form != null) || !!b.mega - !!a.mega
      || (a.draws?.length || 0) - (b.draws?.length || 0) || (a.at ?? 0) - (b.at ?? 0)
      || b.ok - a.ok || b.p - a.p || a.id - b.id);
    return { rows, opts, ahead, worth: worth.length, all: lines.length, pick };
  }
  // Why battle n catches nothing where steering can put it, from shinyRows' options: no place makes it shiny ('none'), a
  // restart reaches none in time ('late'), or the one ball misses whatever it can be there, capture berries included ('ball')
  const shinyNoneWhy = (r) => (!r.opts.length ? 'none' : r.opts.some((o) => o.reach) ? 'ball' : 'late');
  // Why battle n lands a target nowhere, over the places steering uses: a route gives it (or will once a berry ruling it
  // out ends), but n is another Pokémon there ('draw') or no shiny in its region ('rate'); every chapter giving it holds
  // a free roamer ('roam'); or no route gives it now ('none')
  function shinyMiss(id, n, mult = 1) {
    const roamAt = new Set(roamList().filter((r) => !r.caught).map((r) => roamChapter(r.id)));
    let why = 'none';
    for (const { key } of NS.STORY.REGIONS || []) {
      if (!key || !regionOpen(key)) continue;
      for (const s of spotIndex(key).get(id) || []) {
        if (!(s.on || s.held) || s.st || s.ph || NS.STORY.CHAPTERS[s.ch]?.league) continue;
        if (roamAt.has(s.ch)) { if (why === 'none') why = 'roam'; }
        else if (!shinyAt(n, key, mult)) why = 'rate';
        else return 'draw';
      }
    }
    return why;
  }

  // ---------- Recommended shinies ----------
  // The PokeCatch Online guide's shiny priority, its "All Endgame" view (EEEEEEEEdison/pokecatch-online-guide: the
  // systems.shiny endgame scores of docs/.vitepress/data/priority-2d.json at bff2cfc, in the order that view ranks
  // them: endgame score, then resource score, then number), as the game's number and endgame score, best first: the
  // SHINY_GUIDE_TOP its page lists.
  const SHINY_GUIDE = '589:100 289:98 530:80 475:80 464:79 248:72 445:69 462:68 609:67 365:66 373:64 409:64 149:62 555:57 130:55 103:54 534:51 45:50 560:50 350:47 214:46 68:43 465:40 59:37 637:32 623:29 376:29 212:29 471:28 620:28 286:28 526:27 625:26 369:26 297:25 448:24 442:23 606:23 389:23 539:22 473:21 76:21 196:20 395:20 521:19 567:19 282:19 476:19 106:19 549:19 579:19 635:19 628:19 181:18 461:17 500:16 260:16 6:16 272:16 556:15 185:15 131:15 598:15 192:14 615:14 584:14 169:14 136:13 423:13 3:12 42301:12 142:12 435:12 254:11 407:11 398:10 614:10 332:10 354:10 470:10 135:10 430:10 359:10 468:9 47903:9 85:9 604:9 553:9 62:8 160:8 80:8 302:8 321:7 230:7 257:7 91:7 157:7 467:6 26:6 279:6';
  const SHINY_GUIDE_TOP = 100, SHINY_REC = 5;   // the guide's longest list; rows a page
  // Species met on a route in an opened region, the only places steering lands a shiny, whether or not the route gives
  // them now (a berry ruling one out for a while does not take it off); kept a minute
  let routeWildCache = { key: '', ids: new Set() };
  function routeWild() {
    const key = `${trainerKey()}|${Math.floor(Date.now() / 60000)}`;
    if (routeWildCache.key === key) return routeWildCache.ids;
    const ids = new Set();
    for (const { key: reg } of NS.STORY.REGIONS || []) {
      if (!reg || !regionOpen(reg)) continue;
      for (const [id, spots] of spotIndex(reg)) if (spots.some((s) => !s.st && !s.ph && !NS.STORY.CHAPTERS[s.ch]?.league)) ids.add(id);
    }
    routeWildCache = { key, ids };
    return ids;
  }
  // The form to catch for a species' shiny: of the species and the lower forms that evolve into it, the one met on a
  // route whose single ball lands most often, the lower form on a tie. The battle number fixes the ball, while each
  // retry draws the stage again, and a wild line shows its stages 70:25:5. null when no route gives any, and for a form
  // no wild battle gives (noHunt): its lower forms evolve into the local one, not into it.
  function shinyForm(id, wild = routeWild()) {
    if (noHunt(id)) return null;
    let best = wild.has(id) ? { id, steps: [], p: catchChance(id, 1) } : null;
    const steps = [];
    for (let link = evoLink(id), n = 0; link && n < 4; link = evoLink(link.from), n++) {
      steps.unshift(link);
      const p = wild.has(link.from) ? catchChance(link.from, 1) : -1;
      if (p >= 0 && p > (best ? best.p : -1) - 1e-12) best = { id: link.from, steps: [...steps], p };
    }
    return best;
  }
  const shinyFormId = (id) => shinyForm(id)?.id ?? id;
  // A target no route gives, kept from before targets took their best form, becomes the lower form a route gives
  function normShinyPicks() {
    const wild = routeWild();
    let moved = false;
    for (const id of [...shinyPicks]) {
      const form = wild.has(id) ? null : shinyForm(id, wild);
      if (form) { shinyPicks.delete(id); shinyPicks.add(form.id); moved = true; }
    }
    if (moved) store.set('shinyPicks', [...shinyPicks]);
  }
  // The shiny held now (the game's Pokédex: caught, not lost) that stands for a species': its own, else one of its
  // evolution family's, all that share its first form by the game's pre-evolutions (Game.PREVO) or its lower forms: a
  // lower one evolves into it, a higher one breeds the eggs it hatches from, a Mega as the species it Mega Evolves from
  // (the game keeps no pre-evolution for a Mega, and its Pokédex has the species lost once that shiny Mega Evolves).
  // null without.
  let famIndex = null;
  function familyOf(id) {
    const G = NS.Game;
    const root = (i) => {
      let b = i;
      try { if (G.DEX?.[i]?.mega) b = NS.FORMS?.baseOf?.(i) ?? i; } catch {}
      // The family's first form: pre-evolutions (and their family links, as Porygon's) walked from it
      const prevo = G.PREVO || {};
      while (prevo[b]) b = prevo[b].from;
      return b;
    };
    if (!famIndex?.size) {
      famIndex = new Map();
      for (const k of new Set([...Object.keys(G.DEX || {}), ...Object.keys(G.PREVO || {})])) {
        const i = +k;
        if (!Number.isInteger(i) || i <= 0) continue;
        const r = root(i);
        if (!famIndex.has(r)) famIndex.set(r, []);
        famIndex.get(r).push(i);
      }
    }
    return famIndex.get(root(id)) || [];
  }
  function shinyFamilyHeld(id) {
    if (shinyOwned(id)) return id;
    for (let link = evoLink(id), n = 0; link && n < 4; link = evoLink(link.from), n++) if (shinyOwned(link.from)) return link.from;
    return familyOf(id).find((m) => m !== id && shinyOwned(m)) ?? null;
  }
  const shinyHeld = (id) => shinyFamilyHeld(id) != null;
  // The guide's first SHINY_GUIDE_TOP that a route gives, directly or as a lower form, in its order, without those whose
  // shiny the save holds, its own or its family's (shinyHeld). The route part is kept a minute; a shiny caught drops
  // out at once.
  let shinyRecCache = { key: '', list: [] };
  function shinyRecs() {
    const wild = routeWild();
    if (shinyRecCache.key !== routeWildCache.key) {
      const list = [];
      for (const [i, entry] of SHINY_GUIDE.split(' ').slice(0, SHINY_GUIDE_TOP).entries()) {
        const [id, score] = entry.split(':').map(Number), form = shinyForm(id, wild);
        if (form) list.push({ rank: i + 1, target: id, score, ...form });
      }
      shinyRecCache = { key: routeWildCache.key, list };
    }
    return shinyRecCache.list.filter((r) => !shinyHeld(r.target));
  }

  // ---------- Game Corner slots (game v0.6.1) ----------
  // A spin's three stops come from fixedRoll('slot', `${bet}x${tier}:${count}`, reel): one count per bet multiplier,
  // shared by every Game Corner and moved on only by a spin at that bet. The game always plays tier 3, all five lines:
  // its tier starts at 3 and the only call that sets it passes the current one. A reel shows its stop and the two
  // symbols below it. A spin costs the casino's bet times the multiplier. Read only: nothing here spins or touches a
  // count.
  const SLOT_REELS = [
    'seven berry psy koki pika bar magneti berry psy koki seven pika magneti berry koki psy bar pika magneti berry',
    'bar psy seven koki berry magneti pika koki psy bar berry magneti seven pika koki psy berry magneti pika koki',
    'koki seven psy berry magneti pika bar koki psy berry magneti psy pika koki bar berry magneti psy pika koki',
  ].map((s) => s.split(' '));
  const SLOT_LINES = [[1, 1, 1], [0, 0, 0], [2, 2, 2], [0, 1, 2], [2, 1, 0]];   // the row each reel shows on a line
  const SLOT_MULTS = [1, 5, 10, 50, 100, 250];
  const SLOT_SCAN = 10000;
  const slotKey = (mult) => `${mult}x3`;
  const slotCount = (key) => { try { return Math.max(0, Math.floor(+NS.Game.S.casino?.n?.sq?.[key] || 0)); } catch { return 0; } };
  // The bet of the Game Corner where the shop is, as the game takes it
  function slotBet() {
    try {
      const reg = NS.Game.shopRegion().key, list = NS.CONFIG.CASINOS || [];
      return +(list.find((c) => c.regions?.includes(reg)) || list[0])?.bet || 2500;
    } catch { return 2500; }
  }
  // The coins a line pays at ×1: three of a kind, else two berries or two Shellder starting it
  const SLOT_PAY = { seven: 220, bar: 66, pika: 15, magneti: 12, psy: 10, koki: 8, berry: 6 }, SLOT_PAIR = { berry: 2, koki: 1 };
  // The game's own symbols for the small wins: a Pokémon's sprite, or the Razz Berry
  const SLOT_ICON = { pika: 25, magneti: 81, psy: 54, koki: 90, berry: 'razz-berry' };
  // Spin i of a sequence (0 = its first ever): whether any of the five lines shows 777 or BAR, the best-paying other
  // kind any shows three of (kind), and the coins the spin pays at ×1; the game pays that times the multiplier
  function slotSpin(key, i) {
    const len = SLOT_REELS[0].length;
    const stops = SLOT_REELS.map((_, r) => Math.min(len - 1, Math.floor(NS.Game.fixedRoll('slot', `${key}:${i}`, r) * len)));
    let seven = false, bar = false, kind = null, pay = 0;
    for (const rows of SLOT_LINES) {
      const [a, b, c] = rows.map((row, r) => SLOT_REELS[r][(stops[r] + row) % len]);
      if (a === b && b === c) {
        seven ||= a === 'seven'; bar ||= a === 'bar'; pay += SLOT_PAY[a] || 0;
        if (a !== 'seven' && a !== 'bar' && !(SLOT_PAY[kind] >= SLOT_PAY[a])) kind = a;
      } else if (a === b) pay += SLOT_PAIR[a] || 0;
    }
    return { seven, bar, kind, pay };
  }
  // A sequence from its next spin, scanned as far as asked (at most SLOT_SCAN spins) and kept until the trainer or the
  // count changes: the spins to its next 777 and BAR, and to its next small win, three of another kind on a line without
  // either, with that kind and all the spin pays at ×1 (1 = the next spin); and each spin that pays, with all the
  // sequence pays at ×1 up to it.
  const slotScans = new Map();
  function slotScan(key, upto, done = () => false) {
    const who = trainerKey(), from = slotCount(key);
    let s = slotScans.get(key);
    if (!s || s.who !== who || s.from !== from) slotScans.set(key, (s = { who, from, key, spun: 0, total: 0, paid: [], seven: null, bar: null, small: null }));
    for (const end = Math.min(upto, SLOT_SCAN); s.spun < end && !done(s); ) {
      const x = slotSpin(key, from + s.spun), k = ++s.spun;
      if (x.seven && !s.seven) s.seven = { at: k };
      if (x.bar && !s.bar) s.bar = { at: k };
      if (x.kind && !x.seven && !x.bar && !s.small) s.small = { at: k, pay: x.pay, kind: x.kind };
      if (x.pay > 0) s.paid.push([k, (s.total += x.pay)]);
    }
    return s;
  }
  const slotForecast = (key) => slotScan(key, SLOT_SCAN, (s) => s.seven && s.bar && s.small);
  // A sequence's last paying spin within its next n (at most SLOT_SCAN) and what those spins pay at ×1 in all, up to
  // it: [k, total], or null when none pays
  function slotPaid(key, n) {
    const paid = slotScan(key, n).paid;
    let lo = 0, hi = paid.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (paid[mid][0] <= n) lo = mid + 1; else hi = mid; }
    return lo ? paid[lo - 1] : null;
  }
  // The one bet whose spins the money affords pay the most coins, as its card's footer counts them, and the spin of
  // its last win among them, where those coins are all in. On a tie the one that spends less to get there, then the
  // larger bet. Null when no affordable spin pays.
  function slotBest(money, bet) {
    let best = null;
    for (const m of SLOT_MULTS) {
      const last = slotPaid(slotKey(m), Math.min(SLOT_SCAN, Math.floor(money / (bet * m))));
      if (!last) continue;
      const k = last[0], coins = last[1] * m, cost = k * m;
      if (!best || coins > best.coins || (coins === best.coins && (cost < best.cost || (cost === best.cost && m > best.m)))) best = { m, k, coins, cost };
    }
    return best;
  }

  // ---------- Game Corner pachinko (game v0.6.1) ----------
  // The hole in the middle sometimes keeps a ball and gives an item: fixedRoll('mys', balls it kept so far) on the game's
  // weighted table; a stone takes fixedRoll('mys', n, 1) among the shop's stones, and an EXP candy steps down to the
  // largest one the shop sells. Every kept ball counts, however it got there. Which ball the hole keeps is the physics
  // (Math.random): only balls a reload interrupted are settled by their shot number, so shots are not forecast.
  const PACHI_BOX = [
    [['exp-candy-s', 19], ['berry-oran', 17], ['berry-pecha', 9], ['cheri-berry', 8.5]],
    [['exp-candy-m', 10], ['pinap-berry', 5], ['lansat-berry', 5], ['berry-sitrus', 5]],
    [['stone', 4], ['golden-razz-berry', 3], ['nanab-berry', 3], ['enigma-berry', 3], ['rowap-berry', 3]],
    [['rare-candy', 1], ['exp-candy-xl', 0.5], ['starf-berry', 1.5], ['belue-berry', 2.5]],
  ];
  const PACHI_TOP = new Set(PACHI_BOX[3].map(([k]) => k));
  const PACHI_AHEAD = 30, PACHI_SCAN = 400, PACHI_LIST = 8;
  // The kept balls so far, which the next prizes follow
  function pachiBoxes() {
    try { return Math.max(0, Math.floor(+NS.Game.S.casino?.n?.mys || 0)); } catch { return 0; }
  }
  // The table entry a roll in [0, 1) lands on, walked as the game walks it
  function pachiPick(u) {
    let z = u * 100;
    for (const tier of PACHI_BOX) for (const [k, w] of tier) if ((z -= w) < 0) return k;
    return 'exp-candy-s';
  }
  // The items the next kept balls give (at 1 = the next one) and the valuable ones among the next PACHI_SCAN.
  // Kept until the trainer, the count, the shop's stones or its candies change.
  let pachiScan = null;
  function pachiForecast() {
    const boxes = pachiBoxes();
    let stones = [];
    try { stones = (NS.Game.shopStones() || []).filter((id) => typeof id === 'string'); } catch {}
    const candies = Object.keys(NS.CONFIG?.EXP_CANDIES || {});
    const candy = (k) => {
      let c = candies.indexOf(k);
      if (c < 0) return k;
      try { while (c > 0 && !NS.Game.shopUnlocked({ id: candies[c] })) c--; } catch {}
      return candies[c];
    };
    const sig = `${trainerKey()}|${boxes}|${stones.join()}|${candies.map(candy).join()}`;
    if (pachiScan?.sig !== sig) {
      const next = [], top = [];
      for (let i = 0; i < PACHI_SCAN && (i < PACHI_AHEAD || top.length < PACHI_LIST); i++) {
        const n = boxes + i, k = pachiPick(NS.Game.fixedRoll('mys', n));
        const id = k === 'stone' ? stones[Math.floor(NS.Game.fixedRoll('mys', n, 1) * stones.length)] ?? null : candy(k);
        const box = { at: i + 1, id, stone: k === 'stone', top: PACHI_TOP.has(id) };
        if (i < PACHI_AHEAD) next.push(box);
        if (box.top && top.length < PACHI_LIST) top.push(box);
      }
      pachiScan = { sig, boxes, next, top };
    }
    return pachiScan;
  }

  // ---------- Game Corner coin pusher (game v0.6.1) ----------
  // The pusher is a table of the game's CoinPusher model (a page global, window.CoinPusher: the namespace leaves it
  // out), which the casino screen steps every frame while the pusher shows (pushT hands it out); the live table is only
  // read. A medal starts where the launcher is, bounces ROWS times STEP to either side off the walls and lands on the
  // pusher plate 760 ms later.
  // The bounces come from the table's own rng (CoinPusher.rng on the table's seed). Only a drop's path draws from it (two
  // a bounce row, then the sky, wall, coin shower and landing checks), and each coin a shower drops (two), and laying a
  // new table out (none for one from the save): stepping and landing draw nothing. Followed frame by frame from the
  // table's start, each drop (the gauge moving on) is replayed on a copy of the rng, so the next drop's bounces are
  // known: where a medal from any spot lands.
  // The launcher sweeps the plate and back over 3.2 s of the table's time, 1.6 s at ×100 medals a launch, counted from
  // the table's first frame (it starts at the time the save held; that frame steps it none to a few times) and never
  // reset until a reload: the ×N button's clicks are the only other input. A tap on the table, the game's own control,
  // drops one medal from where the launcher is on that frame. Its landing shows whether all this holds: the medals
  // riding the plate push one another (and nothing else does), so the frame it lands in, replayed from the riders of
  // the frame before, puts it exactly where it is.
  const PUSH_QTY = [1, 5, 10, 50, 100];
  const pushOn = () => { try { return NS.CasinoPushOn?.() === true; } catch { return false; } };
  // The game's model, read only, while it has what following the draws takes; it runs on stand-in tables alone
  const pushCP = () => { const CP = window.CoinPusher; return CP && ['create', 'path', 'rng', 'step'].every((k) => typeof CP[k] === 'function') ? CP : null; };
  const pushEl = (sel) => document.getElementById('screen-casino')?.querySelector(sel) ?? null;
  // The live table while the pusher shows, else null
  function pushTable() {
    try {
      if (NS.App?.current !== 'casino' || document.getElementById('screen-casino')?.dataset.tab !== 'push' || document.getElementById('cs-root')?.hidden !== false) return null;
      const tb = NS.Screens?.casino?.pushT?.();
      return tb && tb.P && Array.isArray(tb.coins) && Array.isArray(tb.air) && Number.isFinite(tb.t) ? tb : null;
    } catch { return null; }
  }
  const pushPeriod = (qty) => (qty >= 100 ? 1.6 : 3.2);
  // The game's ×N sets the launcher's speed and the gap between medals; the script's own sets the medals in its rounds
  function pushGameQty() { const m = /×\s*(\d+)/.exec(pushEl('.cs-uqty')?.textContent || ''); return m ? +m[1] : 10; }
  const pushQty = () => (PUSH_QTY.includes(pushRound) ? pushRound : 10);
  function cyclePushQty() {
    pushRound = PUSH_QTY[(PUSH_QTY.indexOf(pushQty()) + 1) % PUSH_QTY.length];
    store.set('pushQty', pushRound);
    render();
  }
  const PUSH_SPACING = { 1: 0.26, 5: 0.20, 10: 0.14, 50: 0.07, 100: 0.035 };
  const pushSpacing = (qty) => PUSH_SPACING[qty];
  // The launcher's phase: the time it has swept since the table's first frame, at the speed of each stretch. The
  // save's table, read while there is no live one, is where the next one starts.
  let pushClock = null, pushBase = null, pushRng = null, pushRaf = 0;
  function pushSync() {
    let tb = null;
    try { tb = NS.Screens?.casino?.pushT?.() || null; } catch {}
    if (!tb) {
      pushClock = null; pushRng = null; pushTap = null; pushOther = null; pushLands = null;
      try { const s = NS.Game.S.casino?.push?.tb; pushBase = { had: !!s, t: +s?.t || 0, gg: +s?.gg || 0 }; } catch { pushBase = null; }
      return;
    }
    // A table made before this page's script saw the save has an unknown phase and draws. The launcher starts half a
    // step past the save's time, give or take a step or so, till a landing tells.
    if (pushClock?.tb !== tb) {
      const rate = 1 / pushPeriod(pushGameQty());
      pushClock = pushBase == null ? { tb, lost: true } : { tb, at: pushBase.t + tb.P.DT / 2, acc: 0, rate, rate0: rate };
    }
    if (pushRng?.tb !== tb) pushRngStart(tb);
  }
  const pushPhase = (c, t) => (((c.acc + (t - c.at) * c.rate) % 1) + 1) % 1;
  const pushAimAt = (P, u) => { const e = P.R + 2; return e + (P.W - 2 * e) * (u < 0.5 ? u * 2 : 2 - u * 2); };
  // A click anywhere may open the pusher: its first frame is watched. The ×N button: the game reads the new count from
  // the next frame on. This runs first (capture), on the old one.
  function pushClick(e) {
    try {
      pushWake();
      if (e.target?.closest?.('#screen-casino .cs-ulaunch, #screen-casino .cs-uauto')) pushOtherInput();
      if (!e.target?.closest?.('#screen-casino .cs-uqty')) return;
      pushSync();
      const c = pushClock;
      if (!c || c.lost) return;
      const next = PUSH_QTY[(PUSH_QTY.indexOf(pushGameQty()) + 1) % PUSH_QTY.length];
      c.acc += (c.tb.t - c.at) * c.rate; c.at = c.tb.t; c.rate = 1 / pushPeriod(next);
    } catch {}
  }
  // The table's draws from now on, the i-th without taking it
  const pushDraw = (s, i) => { while (s.buf.length <= i) s.buf.push(s.gen()); return s.buf[i]; };
  // A drop from x0 on the draws d(i): where it lands, and the gauge after it
  function pushPath(P, x0, d, gauge, need) {
    let n = 0;
    const tb = { P, gauge, need, rand: () => d(n++) };
    const p = pushCP().path(tb, x0);
    return { x: p.x, y: p.y, rain: p.rain ? Math.max(0, Math.round(+p.rain.n) || 0) : 0, n, gauge: tb.gauge };
  }
  // Where the next medal from x0 lands, while the draws are followed
  const pushLandAt = (P, x0) => pushPath(P, x0, (i) => pushDraw(pushRng, i), pushRng.gauge, pushRng.need).x;
  const pushExact = (tb) => !!(pushRng && pushRng.ok && pushRng.tb === tb);
  // Keep enough consumed draws to rewind around a landing, even with other medals still in flight.
  // The working set slides with the game; a long session never replays the seed from index zero.
  const PUSH_HISTORY = 2048, PUSH_FLIGHT = 760;
  function pushAt(s, k) {
    const tape = s.tape, i = k - tape.start;
    while (tape.draws.length <= i) tape.draws.push(tape.gen());
    return tape.draws[i];
  }
  // The absolute tape is independent of the prediction cursor. Discard old history in batches
  // rather than shifting thousands of draw values for every medal on a long-running table.
  function pushSeek(s, k) {
    if (k > s.k) pushDraw(s, k - s.k - 1);
    const used = s.buf.splice(0, k - s.k);
    s.ahead = Math.max(s.ahead, k); s.k = k;
    const trim = k - PUSH_HISTORY - s.tape.start;
    if (trim >= 256) { pushAt(s, k - 1); s.tape.draws.splice(0, trim); s.tape.start += trim; }
    return used;
  }
  function pushLose(s) {
    s.ok = false; s.witness = null; s.checks.length = 0;
    s.recover = !!(s.gen && pushClock?.tb === s.tb && !pushClock.lost);
  }
  function pushGap(s, frame) {
    pushLose(s); s.log.length = 0; s.pend.length = 0; s.ignoreUntil = frame + PUSH_FLIGHT;
  }
  function pushRngStart(tb) {
    const seen = new WeakSet(tb.coins);
    for (const o of tb.air) seen.add(o);
    const s = pushRng = { tb, ok: false, recover: false, gauge: tb.gauge, need: tb.need, t: tb.t, pend: [], seen,
      checks: [], log: [], shower: 0, rains: 0, rainGuardUntil: -Infinity, drops: 0, lastDrop: -Infinity, lastSky: tb.t,
      mc: NS.Game.S.casino?.push?.mc || 0, fixed: false, miss: 0, fits: 0, prev: pushRiders(tb) };
    const CP = pushCP(), base = pushBase;
    if (!CP || !base || !Number.isFinite(tb.seed)) return;
    const next = CP.create(base.had ? { FILL: 0 } : {}, tb.seed).rand(), gen = CP.rng(tb.seed), past = [];
    for (let k = 0; k < 4096; k++) {
      const v = gen();
      if (v !== next) { past.push(v); continue; }
      past.push(next);
      Object.assign(s, { tape: { gen, draws: past, start: 0 }, gen: () => pushAt(s, s.ahead++), ahead: k + 1,
        buf: [next], k, ok: (base.had ? base.gg : 0) === tb.gauge });
      if (!s.ok) pushLose(s);
      return;
    }
  }
  const pushRiders = (tb) => ({ t: tb.t, yp: tb.yp, wall: tb.wallUntil, air: tb.air.map((o) => ({ ...o })) });
  // es() calls path before land/sky/rain, then the game steps the table. Path includes the sky,
  // wall and rain rolls. Fixed sky loot, the mega counter and refilling the Auto queue draw nothing
  // from this stream; rain() alone takes another two draws per coin, on the frame it appears.
  function pushFollow(tb, stamp) {
    const s = pushRng, P = tb.P, frame = Number.isFinite(stamp) ? stamp : tb.t * 1000;
    if (pushClock?.lost && (s.ok || s.recover)) pushLose(s);
    if (s.frame === undefined && !s.ok) s.ignoreUntil = frame + PUSH_FLIGHT;
    // An observed drop which was already due on the previous game frame cannot own a new
    // coordinate now. It may have left the field before we saw it. Check both possible RAF orders.
    const age = (d, late) => Number.isFinite(stamp) ? (late ? s.frame - d.before : frame - d.at) : (tb.t - d.t) * 1000;
    const wasDue = (d) => Number.isFinite(stamp) ? s.frame - d.at >= PUSH_FLIGHT && s.olderFrame - d.before >= PUSH_FLIGHT : (s.t - d.t) * 1000 >= PUSH_FLIGHT;
    while (s.pend.length && wasDue(s.pend[0])) s.pend.shift();
    if (tb.gauge !== s.gauge) {
      const d = { t: s.t, at: frame, before: s.frame, k: s.k, gauge: s.gauge, need: s.need,
        rains: s.rains, id: ++s.drops, u: pushClock && !pushClock.lost ? pushPhase(pushClock, s.t) : NaN };
      pushSawTap(tb, s.t);
      s.lastDrop = s.t;
      const mc = NS.Game.S.casino?.push?.mc || 0;
      if (tb.gauge < s.gauge || (s.mc && !mc)) s.lastSky = s.t;
      s.mc = mc;
      if (!s.gen && tb.gauge !== s.gauge + 1 && !(tb.gauge === 0 && s.gauge + 1 >= (s.need || P.SKY.every))) {
        pushGap(s, frame);
      } else if (s.gen) {
        const r = pushPath(P, P.W / 2, (i) => pushDraw(s, i), s.gauge, s.need);
        d.draws = pushSeek(s, s.k + r.n);
        if (r.gauge !== tb.gauge) {
          // Missed launches: neither their clock phases nor the ownership of their medals are known.
          pushGap(s, frame);
        } else {
          s.pend.push(d); s.log.push(d); if (s.log.length > 80) s.log.shift();
          if (s.ok) s.shower += r.rain;
        }
      } else s.pend.push(d);
      s.gauge = tb.gauge;
    }
    s.need = tb.need;
    const air = [], field = [];
    let newRider = false;
    for (const o of tb.air) if (!s.seen.has(o)) {
      s.seen.add(o);
      if (o.k === 'c') air.push(o); else newRider = true;
    }
    for (const o of tb.coins) if (!s.seen.has(o)) {
      s.seen.add(o);
      if (o.k === 'c') field.push(o);
    }
    // A medal pushed off the plate on its first frame is in the coins already. Rain goes straight into the coins
    // before the step moves riders there; riders keep their identity. The page's frame order can put this watcher on
    // either side of the game's: when the two possible game times disagree on what is due during a shower, no medal
    // is credited.
    let direct = 0, ambiguous = false;
    if (field.length && s.pend.length) {
      const due = (late) => {
        let n = 0;
        for (const d of s.pend) {
          if (!(age(d, late) + 1e-6 >= PUSH_FLIGHT)) break;
          n++;
        }
        return Math.min(field.length, Math.max(0, n - air.length));
      };
      const a = due(false), b = due(true);
      // Rain is added first, so the last direct new coin is the (single) due medal.
      if (a !== b && (!s.ok || s.shower || tb.t <= s.rainGuardUntil)) ambiguous = true;
      else direct = Math.max(a, b);
    }
    if (ambiguous || s.pend.length > 64) {
      pushGap(s, frame);
    } else {
      const n = air.length + direct;
      for (let i = 0; i < n; i++) {
        const d = s.pend[0];
        if (!d || frame <= s.ignoreUntil) break;
        if (!(age(d, false) + 1e-6 >= PUSH_FLIGHT || age(d, true) + 1e-6 >= PUSH_FLIGHT)) break;
        s.pend.shift();
        // Several arrivals in one frame don't identify the source of each observed coordinate.
        if (n !== 1) { s.witness = null; continue; }
        const o = air[0] || field[field.length - 1];
        // Field physics includes the whole pile. Its position is observable, but the riders-only
        // replay can't verify it. A simultaneous new sky rider also changes the collision order.
        if (air.length && !newRider && Number.isFinite(d.u)) pushCheck(d, o, tb);
        else s.witness = null;
      }
      const rain = field.length - direct;
      if (rain && s.gen) {
        s.rains += rain; s.shower = Math.max(0, s.shower - rain);
        pushSeek(s, s.k + 2 * rain);
      }
    }
    s.prev = pushRiders(tb); s.t = tb.t; s.olderFrame = s.frame; s.frame = frame;
    if (s.recover && s.checks.length) pushRecover(s);
  }
  // Replay only an observed air medal: it was still on the plate, so field coins could not have
  // nudged it. Reuse one stand-in for every candidate for this observation. With no other riders
  // its x cannot change at all. Never advance the live table or its private generator.
  function pushFits(s, obs, k, dv) {
    const { d, prev, n, x } = obs, P = s.tb.P;
    const u = ((d.u + dv) % 1 + 1) % 1;
    const p = pushPath(P, pushAimAt(P, u), s.ok && d.draws ? (i) => d.draws[i] : (i) => pushAt(s, k + i), d.gauge, d.need);
    if (n && (prev.air.length || s.ok)) {
      const cp = pushCP(), ride = obs.ride ||= cp.create({ FILL: 0 }, 1);
      const m = { x: p.x, y: p.y, k: 'c', r: P.R };
      Object.assign(ride, { P, t: prev.t, yp: prev.yp, wallUntil: prev.wall, air: [...prev.air.map((o) => ({ ...o })), m] });
      ride.coins.length = 0; ride.out.length = 0;
      for (let i = 0; i < n; i++) cp.step(ride);
      if (!ride.air.includes(m)) return null;
      p.x = m.x;
    }
    return Math.abs(p.x - x) < 1e-6 ? p : null;
  }
  function pushFixPhase(s, dv) {
    pushClock.acc += dv; s.fixed = true;
    for (const d of s.pend) d.u += dv;
  }
  const pushPhases = (s) => s.fixed ? [0] : [-1, 0, 1, 2, 3, 4].map((j) => (0.5 - j) * s.tb.P.DT * pushClock.rate0);
  function pushCheck(d, o, tb) {
    const s = pushRng, n = Math.round((tb.t - s.prev.t) / tb.P.DT);
    if ((!s.ok && !s.recover) || n < 0 || n > 8 || !Number.isFinite(o.x)) return;
    const obs = { d, x: o.x, prev: s.prev, n };
    if (s.recover) {
      if (s.checks.length >= 12) { s.checks.length = 0; s.witness = null; }
      s.checks.push(obs);
      return;
    }
    const ok = pushPhases(s).filter((dv) => pushFits(s, obs, d.k, dv));
    if (!ok.length) { if (++s.miss >= 3) pushLose(s); return; }
    s.miss = 0;
    if (ok.length === 1) { pushFixPhase(s, ok[0]); s.fits++; }
  }
  // Rebuild from the second witness through every later drop, those still in flight included. A path's length varies
  // with a sky or rain roll, and each shower seen on the field took two draws after that frame's launch. The game's
  // own generator is at the far end of the rolling buffer already.
  function pushRelock(s, d, k, dv) {
    const drops = s.log.filter((p) => p.id >= d.id);
    if (drops[0] !== d || drops.length !== s.drops - d.id + 1 || k < s.tape.start) return false;
    let rains = d.rains, shower = 0;
    for (const p of drops) {
      k += 2 * (p.rains - rains); shower = Math.max(0, shower - (p.rains - rains));
      p.k = k; p.draws = null; rains = p.rains;
      const r = pushPath(s.tb.P, s.tb.P.W / 2, (i) => pushAt(s, k + i), p.gauge, p.need);
      k += r.n; shower += r.rain;
    }
    s.buf.length = 0; s.ahead = s.k = k + 2 * (s.rains - rains);
    s.shower = Math.max(0, shower - (s.rains - rains)); s.rainGuardUntil = s.tb.t + 3.6;
    s.ok = true; s.recover = false; s.miss = 0; s.fits += 2;
    s.checks.length = 0; s.witness = null; pushFixPhase(s, dv);
    pushLands = null;
    return true;
  }
  // Search for the first observation in small slices a frame; the second tests only the starts the first one's
  // matches imply, never a fresh window. Relocked only when exactly one candidate fits both.
  function pushRecover(s) {
    const now = () => globalThis.performance?.now() ?? Date.now(), until = now() + 3;
    for (let work = 0; s.checks.length && work < 64 && now() <= until; work++) {
      const o = s.checks[0], d = o.d;
      if (!o.hits) {
        const w = s.witness;
        o.proofs = w?.d.id === d.id - 1 ? w.hits : null;
        o.rainGap = w ? 2 * (d.rains - w.d.rains) : 0;
        o.hits = []; o.phases = pushPhases(s); o.j = 0;
        o.start = Math.max(s.tape.start, d.k - 50); o.end = d.k + 300;
      }
      let k, dv;
      if (o.proofs && o.j < o.proofs.length) {
        const p = o.proofs[o.j++]; k = p.next + o.rainGap; dv = p.dv;
      } else if (!o.proofs && o.start + Math.floor(o.j / o.phases.length) <= o.end) {
        k = o.start + Math.floor(o.j / o.phases.length); dv = o.phases[o.j++ % o.phases.length];
      } else {
        if (o.proofs && o.hits.length === 1 && pushRelock(s, d, o.hits[0].k, o.hits[0].dv)) return;
        if (o.proofs && !o.hits.length) { o.proofs = null; o.j = 0; continue; }
        s.witness = o.hits.length ? { d, hits: o.hits } : null;
        s.checks.shift(); continue;
      }
      if (k < s.tape.start) continue;
      const p = pushFits(s, o, k, dv);
      if (p) o.hits.push({ k, dv, next: k + p.n });
    }
  }
  // Every frame while the Game Corner is open (a click or the tick starts it): the table's start, then what it draws
  function pushWatch(stamp) {
    pushRaf = 0;
    if (NS?.App?.current !== 'casino') return;
    try {
      pushSync();
      if (pushRng && pushTable() === pushRng.tb) pushFollow(pushRng.tb, stamp);
    } catch {
      const s = pushRng;
      if (s) {
        pushGap(s, Number.isFinite(stamp) ? stamp : s.tb.t * 1000);
        s.t = s.tb.t; s.gauge = s.tb.gauge; s.need = s.tb.need;
      }
    }
    pushRaf = requestAnimationFrame(pushWatch);
  }
  function pushWake() { if (!pushRaf && NS) pushRaf = requestAnimationFrame(pushWatch); }
  // Where to land. Coins alone: the middle. In runs of the game's own model, hundreds of medals landing in one place
  // bring back about a third of what they cost when that place is within 20 px of the middle, and less the further out
  // (a tenth by the walls, where the pile spills into the side holes); what one medal pushes off in the next seconds is
  // when, not how much, so nothing is run for that. Prizes are another matter: one from the sky lands on the plate, and
  // medals landing in the middle crowd it along the plate to a wall and into a side hole (none of 982 was won in those
  // runs). So while a prize is not past the fences yet, medals push it: straight behind it within PUSH_BAND of a paying
  // lane's middle, else to its far side from that lane, which crowds it toward the lane. In the same model, on a table
  // warmed up in the middle, one prize from each sky slot pushed alone was won 28 times in 30 (off the lanes, 17 of 18
  // with an 18 px nudge, 14 with 10 px). With a prize every 100 medals, several are in play at once and each drop goes
  // behind the next in turn: in 8 runs of 1200 drops, 59 of the 85 settled were won with 18 px alone and 10 px in turn
  // (58 of 87 with 10 px always, 49 of 81 with 18 px; in 4 runs always pushing the frontmost, 14 of 39), coins back
  // falling from a third to 23%.
  // A prize past the fences in a paying lane is won whatever lands, and sooner with medals in the middle: on three
  // tables, 34 of 36 such prizes dropped in within 150 medals landing in the middle, 16 with medals straight behind
  // them, which brought back about half the coins. So no medal goes behind it.
  // Each ×N round waits 1.5–4 s. Within it each medal waits only for the game's launch cooldown and its own aimed
  // frame; if a whole sweep misses the spot, the closest observed landing will do.
  const PUSH_BAND = 23, PUSH_NUDGE = 18, PUSH_NUDGE_TURNS = 10;
  // The paying lanes' middles, from the table's bins
  function pushLanes(P) {
    const out = [];
    let at = 0;
    for (const b of Array.isArray(P.BINS) ? P.BINS : []) { if (b.k !== 'lost') out.push(at + b.w / 2); at += b.w; }
    return out;
  }
  // Push the goals' prizes in turn, the foremost of each; else the jackpots in turn, else all unsettled prizes, leaving
  // alone those the odds found hopeless (pushHopeless). With none, aim for the middle. The odds' copies of the table
  // pass their own turn and goals, and leave none alone.
  let pushTurn = 0;
  function pushSteer(tb, { lanes = pushLanes(tb.P), turn = pushTurn, goals = pushGoals, skip = pushHopeless(tb) } = {}) {
    const P = tb.P, mid = P.W / 2, fence = pushFenceY(P);
    if (!lanes.length) return { x: mid, o: null, all: [] };
    let all = [], rank = 3;
    for (const it of tb.coins.concat(tb.air)) {
      if (it.k !== 'it' || !(it.y < fence) || skip?.has(it)) continue;
      const p = pushPrizeFrom(it.item, it.g), r = goals.includes(pushKey(p)) ? 0 : pushTop(p) ? 1 : 2;
      if (r < rank) { all = [it]; rank = r; } else if (r === rank) all.push(it);
    }
    all.sort((a, b) => b.y - a.y);
    if (rank === 0) {
      const seen = new Set();
      all = all.filter((it) => { const k = pushKey(pushPrizeFrom(it.item, it.g)); if (seen.has(k)) return false; seen.add(k); return true; });
    }
    if (!all.length) return { x: mid, o: null, all };
    const o = all[turn % all.length];
    const c = lanes.reduce((a, b) => (Math.abs(b - o.x) < Math.abs(a - o.x) ? b : a));
    const x = Math.abs(o.x - c) <= PUSH_BAND ? o.x : o.x + Math.sign(o.x - c) * (all.length > 1 ? PUSH_NUDGE_TURNS : PUSH_NUDGE);
    return { x: Math.min(P.W - P.R - 2, Math.max(P.R + 2, x)), o, all };
  }
  // Where a medal from each of 129 spots along the launcher's sweep lands on the draws now, kept till they move on
  let pushLands = null;
  function pushReachAt(P, land) {
    const xs = [];
    for (let i = 0; i <= 128; i++) xs.push(land(pushAimAt(P, i / 256)));
    return xs;
  }
  function pushReach(P) {
    const s = pushRng;
    if (pushLands?.s !== s || pushLands.k !== s.k) {
      pushLands = { s, k: s.k, xs: pushReachAt(P, (x) => pushLandAt(P, x)) };
    }
    return pushLands.xs;
  }
  // The spot a medal is aimed at: pushSteer's, unless no medal can land there on the draws now (one strays up to ROWS
  // × STEP to one side, so a spot by a wall is out of reach on about half of them). Then the closest spot one can reach,
  // if that still pushes the prize the same way, else the middle.
  function pushWant(tb, s = pushSteer(tb), reach = null) {
    if (!s.o || (!reach && !pushExact(tb))) return s.x;
    let c = Infinity;
    for (const l of reach || pushReach(tb.P)) if (Math.abs(l - s.x) < Math.abs(c - s.x)) c = l;
    if (Math.abs(c - s.x) <= 2) return s.x;
    return (c - s.o.x) * (s.x - s.o.x) > 0 ? c : tb.P.W / 2;
  }
  let pushPend = null, pushNote = null;
  // The table Auto drop last worked the odds out for (or found none to work out): on another, or when switched on, it
  // works them out before its next medal (pushAutoNext)
  let pushAutoOdds = null;
  let pushTap = null, pushOther = null, pushSending = false;
  // A game launch or a player's tap can get ahead of ours in the game's own queue: the next tap waits as after any drop
  function pushOtherInput() {
    const tb = pushTable();
    if (tb) pushOther = { tb, t: tb.t };
  }
  function pushPointer(e) { if (!pushSending && e.target === pushBoard()) pushOtherInput(); }
  // The drop seen at the table time of our tap is that tap's: the next medal of the round may go
  function pushSawTap(tb, t) {
    if (pushTap?.tb === tb && pushTap.t === t) pushTap.observed = true;
  }
  const pushGameAuto = () => pushEl('.cs-uauto')?.getAttribute('aria-pressed') === 'true';
  const pushBoard = () => pushEl('.cs-ubox canvas:not(.cs-u3d)');
  const pushCoins = () => { try { return Math.max(0, +NS.Game.itemCount('coin') || 0); } catch { return 0; } };
  // Why a drop cannot go now, or ''
  function pushBlock(tb) {
    if (!rulesAccepted) return 'rules';
    if (!ownsGameLock()) return 'lock';
    if (document.hidden) return 'hidden';
    if (!tb) return 'closed';
    if (pushGameAuto()) return 'gameauto';
    if (!pushClock || pushClock.tb !== tb || pushClock.lost) return 'sync';
    if (pushCoins() - tb.P.COIN < pushKeep) return 'keep';
    if (!pushBoard()) return 'board';
    return '';
  }
  function pushCancel() {
    if (pushPend) { clearTimeout(pushPend.timer); if (pushPend.raf) cancelAnimationFrame(pushPend.raf); }
    pushPend = null;
  }
  // A drop that cannot go: the automatic drops stop
  function pushFail(why) {
    pushCancel();
    if (pushAuto) { pushAuto = false; store.set('pushAuto', false); }
    pushNote = { why, auto: true };
    render();
  }
  function pushArm() {
    pushNote = null;
    pushPend = { left: pushQty(), timer: setTimeout(pushAim, randInt(1500, 4000)), raf: 0 };
  }
  function pushAim() {
    const round = pushPend;
    if (!round) return;
    round.timer = null;
    const tb = pushTable(), why = pushBlock(tb);
    if (why) return pushFail(why);
    const P = tb.P, span = P.W - 2 * (P.R + 2), start = tb.t, sweep = 1 / pushClock.rate, until = start + 2 * sweep;
    const lastDrop = pushRng?.tb === tb ? pushRng.lastDrop : undefined;
    let seen = tb.t, gauge = tb.gauge, moved = Number.isFinite(lastDrop) && lastDrop !== pushTap?.t ? lastDrop : -Infinity, best = Infinity;
    const frame = () => {
      if (pushPend !== round || pushGoalCheck()) return;
      round.raf = 0;
      try {
        const now = pushTable(), no = pushBlock(now);
        if (no || now !== tb) return pushFail(no || 'closed');
        // A medal the game is dropping (a launch of ×N still going) would queue the tap behind it, at another spot
        if (tb.gauge !== gauge) {
          if (pushTap?.tb !== tb || pushTap.t !== seen || pushTap.gauge !== gauge) moved = tb.t;
          gauge = tb.gauge;
        }
        if (pushOther?.tb === tb) moved = Math.max(moved, pushOther.t);
        // Where the medal lands moves as fast as the launcher, this far in one frame's steps
        const c = pushClock, near = 0.55 * 2 * span * c.rate * Math.max(P.DT, tb.t - seen);
        seen = tb.t;
        const x = pushAimAt(P, pushPhase(c, tb.t)), at = pushExact(tb) ? pushLandAt(P, x) : x, want = pushWant(tb), off = Math.abs(at - want);
        // Frames can step over the spot (they fall on the same phases every sweep, and a spot by a fold of the bounces
        // is passed in a moment): after a whole sweep, as close as it came will do
        const ready = pushTap?.tb !== tb || ((pushTap.observed || tb.gauge !== pushTap.gauge) && tb.t - pushTap.t >= pushTap.spacing);
        if (ready && (off <= near || (tb.t - start > sweep && off <= best + near)) && tb.t - moved >= 0.5) return pushFire(tb);
        if (tb.t - start <= sweep) best = Math.min(best, off);
        if (tb.t > until) return pushFail('miss');
        pushPend.raf = requestAnimationFrame(frame);
      } catch { pushFail('error'); }
    };
    pushPend.raf = requestAnimationFrame(frame);
  }
  function pushFire(tb) {
    const el = pushBoard();
    if (!el) return pushFail('board');
    const r = el.getBoundingClientRect(), Ev = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent;
    const at = { bubbles: true, cancelable: true, composed: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
    // The game's own ×N sets the gap before it takes the next medal
    pushTap = { tb, t: tb.t, gauge: tb.gauge, spacing: pushSpacing(pushGameQty()), observed: false };
    pushSending = true;
    try {
      el.dispatchEvent(new Ev('pointerdown', { ...at, buttons: 1 }));
      el.dispatchEvent(new Ev('pointerup', { ...at, buttons: 0 }));
    } finally { pushSending = false; }
    pushTurn++;
    if (--pushPend.left > 0) pushAim();
    else { pushPend = null; pushAutoNext(); }
    render();
  }
  // A round of Auto drop, once nothing blocks it. Before it, the odds (pushOddsStart), when switched on or on another
  // table, unless those worked out are up to date: so no medal goes for a prize no run of them got in (pushHopeless).
  // While odds are worked out, by it or by you, it waits, and goes on once they are in, or fail or stop. With no prize
  // open it drops at once; with the draws not followed yet it drops too (its landings find them), and works the odds
  // out before the first round after.
  function pushAutoNext() {
    if (pushGoalCheck() || !pushAuto || pushPend || pushOddsJob) return;
    pushSync();
    const tb = pushTable(), why = pushBlock(tb);
    if (why) return pushFail(why);
    if (pushAutoOdds !== tb) {
      const o = pushOdds;
      if ((o?.tb === tb && !o.error && o.done >= o.runs && !pushOddsStale()) || !pushOddsOpen(tb).length) pushAutoOdds = tb;
      else if (pushOddsStart()) { pushAutoOdds = tb; return; }
    }
    pushArm();
  }
  function setPushAuto(on) {
    pushCancel(); pushNote = null;
    pushAuto = on; store.set('pushAuto', on);
    pushAutoOdds = null;
    if (on) pushAutoNext();
    render();
  }
  function setPushKeep(v) { pushKeep = clampKeep(v); store.set('pushKeep', pushKeep); pushAutoNext(); }
  // The goals: each the game's count of that prize won at the pusher when it was set, or when this page first read it.
  // Once a count rises that goal is won and dropped; once none is left, the automatic drops stop. Pachinko pays its
  // stones and candies into the game's all-time count too, so an item goes by the pusher's own count
  // (S.casino.sess.push.items), taken again should you reset it; a gem by the all-time one (S.casino.n.items), which
  // counts it by tier and which only the pusher raises.
  let pushGoalAt = null;
  const pushWon = (key) => {
    try {
      const C = NS.Game.S.casino, won = key.startsWith('gem-') ? C?.n?.items : C?.sess?.push?.items;
      return Math.max(0, Math.floor(+won?.[key] || 0));
    } catch { return 0; }
  };
  const pushGoalSave = () => store.set('pushGoal', pushGoals.length ? pushGoals : null);
  function pushGoalToggle(key) {
    if (typeof key !== 'string' || !key) return;
    // Auto drop waiting for odds works them out again for the new goals
    const waited = pushAuto && !!pushOddsJob;
    pushOddsHalt();
    const who = trainerKey();
    if (pushGoalAt?.who !== who) pushGoalAt = { who, n: new Map() };
    if (pushGoals.includes(key)) { pushGoals = pushGoals.filter((k) => k !== key); pushGoalAt.n.delete(key); }
    else { pushGoals = [...pushGoals, key]; pushGoalAt.n.set(key, pushWon(key)); }
    pushGoalSave();
    if (waited) { pushAutoOdds = null; pushAutoNext(); }
    render();
  }
  function pushGoalCheck() {
    if (!pushGoals.length) return false;
    const who = trainerKey();
    if (pushGoalAt?.who !== who) pushGoalAt = { who, n: new Map() };
    const won = [];
    for (const key of pushGoals) {
      const n = pushWon(key);
      if (!pushGoalAt.n.has(key) || n < pushGoalAt.n.get(key)) pushGoalAt.n.set(key, n);
      else if (n > pushGoalAt.n.get(key)) won.push(key);
    }
    if (!won.length) return false;
    pushOddsHalt();
    pushGoals = pushGoals.filter((k) => !won.includes(k));
    for (const k of won) pushGoalAt.n.delete(k);
    pushGoalSave();
    if (pushGoals.length) { pushNote = { why: 'goalOne', auto: false, key: won[0] }; render(); return false; }
    const auto = pushAuto;
    pushCancel();
    if (pushAuto) { pushAuto = false; store.set('pushAuto', false); }
    pushNote = { why: 'goal', auto, key: won[0] };
    render();
    return true;
  }
  function pushTick() {
    pushSync();
    if (NS.App?.current === 'casino') pushWake();
    pushAutoNext();
  }
  // The game's own count for the pusher (medals dropped, coins paid and won, all time), and where it stood when this
  // page first read it for this trainer
  let pushFrom = null;
  function pushStats() {
    let n = null;
    try { n = NS.Game.S.casino?.n?.push; } catch {}
    if (!n || typeof n !== 'object') return null;
    const s = { drops: Math.max(0, +n.coins || 0), paid: Math.max(0, +n.paid || 0), won: Math.max(0, +n.won || 0) };
    const who = trainerKey();
    if (pushFrom?.who !== who) pushFrom = { ...s, who };
    return { all: s, now: { drops: s.drops - pushFrom.drops, paid: s.paid - pushFrom.paid, won: s.won - pushFrom.won } };
  }

  // The pusher's prizes. Every SKY.every medals (the table's gauge counts them) the one that fills the gauge brings a
  // prize down from a sky slot: the k-th (S.casino.push.k, from 0) is fixedRoll('pushsky', k, ·)'s, a gem (its tier by
  // GEM_TIERS on roll 1, its type on roll 2), a stone the shop sells or an evolution item (roll 3 picks which), and it
  // falls from SKY.slots[[0, 1, 3, 4][k % 4]]. Alakazite falls from the middle slot once 3300 medals have counted
  // (push.mc): each that brings no prize, while it is not found both ways and none is out. Lost, it goes back to its
  // case and the count starts over. What drops off the front into a paying bin is won, the rest is lost; past the start
  // of the fences between the bins, a prize cannot change lanes.
  const PUSH_EVO = ['kings-rock', 'metal-coat', 'dragon-scale', 'prism-scale', 'deep-sea-tooth', 'deep-sea-scale'];
  const PUSH_AHEAD = 12, PUSH_SCAN = 300, PUSH_LIST = 6;
  const pushDef = () => pushCP()?.DEF ?? null;
  // The k-th prize from the sky: { id } or a gem { id: 'gem', type, tier }
  function pushPrizeOf(k, D, stones) {
    const roll = (slot) => NS.Game.fixedRoll('pushsky', k, slot);
    let u = roll(0), kind = 'gem';
    for (const [key, w] of Object.entries(D.SKY.kinds)) if ((u -= w) < 0) { kind = key; break; }
    if (kind === 'stone' && stones.length) return { id: stones[Math.floor(roll(3) * stones.length)] };
    if (kind === 'evo') return { id: PUSH_EVO[Math.floor(roll(3) * PUSH_EVO.length)] };
    let v = roll(1), tier = 0;
    while (tier < D.GEM_TIERS.length - 1 && (v -= D.GEM_TIERS[tier]) >= 0) tier++;
    return { id: 'gem', type: D.GEM_TYPES[Math.floor(roll(2) * D.GEM_TYPES.length)], tier };
  }
  // The game's own jackpots: a rare or legendary gem, an evolution item, Alakazite
  const pushTop = (p) => (p.id === 'gem' ? p.tier >= 2 : p.id === PUSH_MEGA.gem || PUSH_EVO.includes(p.id));
  // A prize's key, as the game counts the ones won (S.casino.n.items): the item, a gem as gem-type:tier
  const pushKey = (p) => (p.id === 'gem' ? `gem-${p.type}:${p.tier}` : p.id);
  // A prize on the table: a gem's g is type.tier, Alakazite's item is mega
  function pushPrizeFrom(item, g) {
    if (item === 'gem') { const [type, t] = String(g || 'normal').split('.'); return { id: 'gem', type, tier: Math.max(0, Math.min(3, Math.floor(+t) || 0)) }; }
    return { id: item === 'mega' ? g || PUSH_MEGA.gem : String(item) };
  }
  // Where the fences between the bins start (none known: never)
  function pushFenceY(P) {
    const ys = (Array.isArray(P.FENCES) ? P.FENCES : []).filter(([x0, , x1]) => x0 === x1).map(([, y0]) => y0);
    return ys.length ? Math.min(...ys) : Infinity;
  }
  // The prizes on the table (riding the plate too), from the live table or else the save's
  function pushItems() {
    const tb = pushTable(), D = pushDef();
    if (tb) return tb.coins.concat(tb.air).filter((o) => o.k === 'it').map((o) => ({ ...pushPrizeFrom(o.item, o.g), x: o.x, y: o.y, o }));
    const s = NS.Game.S.casino?.push?.tb;
    if (!s || !D) return [];
    return [...(s.c || []), ...(s.a || [])].flatMap(([x, y, c]) => {
      const [k, item, g] = c ? String(c).split(':') : ['c'];
      return k === 'it' && item ? [{ ...pushPrizeFrom(item, g), x: x / 10, y: y / 10 }] : [];
    });
  }
  // Where a prize on the table ends, once that is sure (past the start of the fences): 'win', 'lose', else null
  function pushFate(P, o) {
    if (!(o.y >= pushFenceY(P)) || !Array.isArray(P.BINS)) return null;
    let at = 0, bin = P.BINS.length - 1;
    for (let i = 0; i < P.BINS.length; i++) if (o.x < (at += P.BINS[i].w)) { bin = i; break; }
    return P.BINS[bin].k === 'lost' ? 'lose' : 'win';
  }

  // Odds for each prize on the table not settled yet: physics and table draws are fixed. Only the round waits and (as
  // on the page) the shower positions/times vary. Each trial starts a new round, with enough coins for all its medals,
  // steers as Auto drop would now (goals, turns), and runs till all those prizes are settled or the limit.
  let pushOdds = null, pushOddsJob = null;
  function pushOddsOpen(tb) {
    const fence = pushFenceY(tb.P), out = [];
    for (const pile of ['coins', 'air']) tb[pile].forEach((o, index) => { if (o.k === 'it' && o.y < fence) out.push({ o, pile, index }); });
    return out;
  }
  const pushOddsDrops = () => +NS.Game.S.casino?.n?.push?.coins || 0;
  function pushOddsStale() {
    const o = pushOdds;
    if (!o) return false;
    const { tb } = o, fence = pushFenceY(tb.P);
    return tb !== pushTable() || !pushExact(tb) || o.observer !== pushRng || o.fixed !== pushRng.fixed || o.goals !== pushGoals.join('|')
      || o.qty !== pushQty() || o.gameQty !== pushGameQty() || Math.abs(pushOddsDrops() - o.drops) >= 10
      || o.track.some((p) => (!tb.coins.includes(p.o) && !tb.air.includes(p.o)) || p.o.y >= fence || Math.hypot(p.o.x - p.x, p.o.y - p.y) >= 20);
  }
  function pushOddsCancel() {
    if (pushOddsJob) { clearTimeout(pushOddsJob.timer); cancelAnimationFrame(pushOddsJob.raf); }
    pushOddsJob = pushOdds = null;
  }
  // The prizes Auto drop leaves alone: those every run of the odds pushed and none got in, while still unsettled within
  // 20 px of where they stood then. Odds for another table, unfinished or failed, leave none alone.
  function pushHopeless(tb) {
    const o = pushOdds, out = new Set();
    if (!o || o.tb !== tb || o.error || !o.done || o.done < o.runs) return out;
    const fence = pushFenceY(tb.P);
    for (const p of o.track) {
      const it = p.o;
      if (!p.wins && p.pushed === o.done && it.y < fence && Math.hypot(it.x - p.x, it.y - p.y) < 20 && (tb.coins.includes(it) || tb.air.includes(it))) out.add(it);
    }
    return out;
  }
  // Goals set or won change what Auto drop pushes: odds still being worked out stop; odds worked out stay, out of date
  // (pushOddsStale), still telling which prizes to leave alone
  const pushOddsHalt = () => { if (pushOddsJob) pushOddsCancel(); };
  const pushOddsNow = () => globalThis.performance?.now() ?? Date.now();
  const pushOddsPile = (a) => a.map((o) => ({ ...o })); // The model's pieces have only scalar fields.
  // The prizes followed: each with where it stood, the runs that won it and the runs that pushed it
  const pushOddsTrack = (open) => open.map(({ o }) => ({ o, x: o.x, y: o.y, wins: 0, pushed: 0 }));
  function pushOddsReady(tb, gameQty) {
    const cp = pushCP();
    return pushExact(tb) && pushClock?.tb === tb && !pushClock.lost && !!pushSpacing(gameQty)
      && typeof NS.Game.fixedRoll === 'function' && ['land', 'sky', 'rain'].every((k) => typeof cp?.[k] === 'function');
  }
  // Six full trials on 150 pieces took 98 s including timer yields. Larger piles need fewer trials and shorter horizons.
  function pushOddsRuns(tb, qty) {
    const pieces = tb.coins.length + tb.air.length, bigPile = pieces >= 100;
    return { runs: !bigPile ? (qty === 1 ? 4 : 6) : pieces >= 250 ? 3 : 4,
      cap: qty === 1 ? 64 : 160, frameCap: bigPile ? (pieces >= 250 ? 7000 : 8500) : (qty === 1 ? 12000 : 10000) };
  }
  function pushOddsStart(random = Math.random) {
    pushOddsCancel();
    const tb = pushTable(), CP = pushCP(), qty = pushQty(), gameQty = pushGameQty(), open = tb ? pushOddsOpen(tb) : [];
    if (!open.length || !pushOddsReady(tb, gameQty)) return false;
    const o = pushOdds = { tb, qty, gameQty, goals: pushGoals.join('|'), track: pushOddsTrack(open), drops: pushOddsDrops(), observer: pushRng, fixed: pushRng.fixed, waiting: true,
      ...pushOddsRuns(tb, qty),
      done: 0, capped: 0, unresolved: 0, spent: 0, back: 0, error: false };
    const j = pushOddsJob = { o, CP, random, timer: 0, raf: 0 };
    pushOddsSlice(j);
    return true;
  }
  // The private launch/sky/shower queues cannot be copied. Wait for the observed medal and rain
  // queues to drain and for any sky to have landed (760 + 800 ms since the most recent sky launch).
  // The follower may run before or after the game's frame: a frame behind with no launch since takes no draws.
  function pushOddsSnapshot(j) {
    const { o, CP } = j, { tb } = o, s = pushRng;
    if (s.pend.length || s.shower > 0 || tb.t < s.rainGuardUntil || tb.t - s.t > 0.25 || s.gauge !== tb.gauge || tb.t - s.lastSky < 1.6) return false;
    const p = NS.Game.S.casino?.push || {}, P = JSON.parse(JSON.stringify(tb.P)), open = pushOddsOpen(tb);
    let stones = [];
    try { stones = (NS.Game.shopStones() || []).filter((id) => typeof id === 'string'); } catch {}
    const k = Math.max(0, Math.floor(+p.k || 0)), slots = P.SKY.slots.filter((_, i) => i !== P.SKY.megaSlot);
    const skies = [], first = Math.max(1, (tb.need || P.SKY.every) - tb.gauge);
    for (let n = first; n <= o.cap; n += P.SKY.every) {
      const i = k + skies.length, prize = pushPrizeOf(i, P, stones);
      skies.push({ x: P.W * slots[i % slots.length][0], y: P.PMIN, item: prize.id, g: prize.id === 'gem' ? `${prize.type}.${prize.tier}` : undefined });
    }
    j.base = { P, seed: tb.seed, t: tb.t, yp: tb.yp, wallUntil: tb.wallUntil, gauge: tb.gauge, need: tb.need,
      coins: pushOddsPile(tb.coins), air: pushOddsPile(tb.air), track: open.map(({ pile, index }) => ({ pile, index })), goals: pushGoals.slice(),
      phase: pushPhase(pushClock, tb.t), rate: pushClock.rate, lanes: pushLanes(P), fence: pushFenceY(P), skies,
      mc: +p.mc || 0, megaOut: tb.coins.some((a) => a.item === 'mega') || tb.air.some((a) => a.item === 'mega'),
      megaNormal: gemFound(PUSH_MEGA.gem), megaShiny: gemFound(PUSH_MEGA.gem, true) };
    // Rebuild once, without touching tb.rand. The followed stream supplies an independent check,
    // not an RNG shared with the page. Skip in slices even on a long-running table.
    j.gen = CP.rng(tb.seed); j.skip = s.k; j.draws = [];
    j.check = Array.from({ length: 8 }, (_, i) => pushDraw(s, i));
    Object.assign(o, { track: pushOddsTrack(open), drops: pushOddsDrops(), observer: s, fixed: s.fixed, waiting: false });
    return true;
  }
  function pushOddsDraw(j, i) {
    while (j.draws.length <= i) j.draws.push(j.gen());
    return j.draws[i];
  }
  const pushOddsWait = (rand) => (1500 + Math.floor(rand() * 2501)) / 1000;
  function pushOddsTrial(j) {
    const b = j.base, tb = j.CP.create({ ...b.P, FILL: 0 }, b.seed);
    Object.assign(tb, { t: b.t, yp: b.yp, wallUntil: b.wallUntil, gauge: b.gauge, need: b.need,
      coins: pushOddsPile(b.coins), air: pushOddsPile(b.air), out: [] });
    const rand = j.CP.rng(Math.floor(j.random() * 0x100000000)), weather = j.CP.rng(Math.floor(j.random() * 0x100000000));
    const r = { tb, track: b.track.map(({ pile, index }) => ({ o: tb[pile][index], fate: null })), pushed: new Set(), turn: 0, rand, weather, pos: 0, reachAt: -1, frame: 0,
      clock: { at: b.t, acc: b.phase, rate: b.rate }, left: j.o.qty, last: -Infinity, start: pushOddsWait(rand), best: Infinity,
      medals: 0, back: 0, falling: [], skies: [], rains: [], sky: 0, mc: b.mc, megaOut: b.megaOut,
      normal: b.megaNormal, shiny: b.megaShiny, warpUntil: -Infinity };
    tb.rand = () => pushOddsDraw(j, r.pos++);
    r.landAt = (x) => {
      let i = r.pos;
      return j.CP.path({ P: tb.P, gauge: tb.gauge, need: tb.need, rand: () => pushOddsDraw(j, i++) }, x).x;
    };
    return r;
  }
  function pushOddsLaunch(j, r, t, x) {
    const { tb } = r, P = tb.P, p = j.CP.path(tb, x);
    if (p.sky) {
      p.sky = j.base.skies[r.sky++]; tb.need = P.SKY.every;
    } else if (!(r.normal && r.shiny) && !r.megaOut && t >= r.warpUntil && ++r.mc >= PUSH_MEGA.every) {
      r.mc = 0; r.megaOut = true;
      p.sky = { x: P.W * P.SKY.slots[P.SKY.megaSlot][0], y: P.PMIN, item: 'mega', g: PUSH_MEGA.gem };
    }
    r.falling.push({ at: t + 0.76, p });
    r.last = t; r.medals++; r.turn++; r.start = t; r.best = Infinity;
    if (!--r.left) { r.left = j.o.qty; r.start += pushOddsWait(r.rand); }
  }
  function pushOddsFrame(j, r) {
    const { tb } = r, P = tb.P, t = r.frame * P.DT, sweep = 1 / r.clock.rate;
    // The tap is on the previous displayed position, then this game frame runs launch, land,
    // sky, rain, step and payout in that order. The next tap is at least one frame later.
    if (t > r.start) {
      if (r.reachAt !== r.pos) { r.reach = pushReachAt(P, r.landAt); r.reachAt = r.pos; }
      const x = pushAimAt(P, pushPhase(r.clock, tb.t)), at = r.landAt(x), s = pushSteer(tb, { lanes: j.base.lanes, turn: r.turn, goals: j.base.goals, skip: null });
      const off = Math.abs(at - pushWant(tb, s, r.reach));
      const near = 1.1 * (P.W - 2 * (P.R + 2)) * r.clock.rate * P.DT, elapsed = t - r.start;
      if (t - r.last >= pushSpacing(j.o.gameQty) && (off <= near || (elapsed > sweep && off <= r.best + near))) { if (s.o) r.pushed.add(s.o); pushOddsLaunch(j, r, t, x); }
      else if (elapsed <= sweep) r.best = Math.min(r.best, off);
      else if (elapsed > 2 * sweep) return 'miss';
    }
    for (let i = r.falling.length - 1; i >= 0; i--) {
      const { at, p } = r.falling[i]; if (t < at) continue;
      j.CP.land(tb, p); r.falling.splice(i, 1);
      if (p.sky) r.skies.push({ at: t + 0.8, p: p.sky });
      if (p.rain) {
        const drops = [];
        for (let k = 0; k < p.rain.n; k++) drops.push({ x: P.R + r.weather() * (P.W - 2 * P.R),
          y: P.PMAX + (P.D - P.PMAX) * (0.06 + r.weather() * 0.74), n: 1, at: t + 1 + 1.8 * (k + r.weather() * 0.8) / p.rain.n });
        r.rains.push({ drops, next: 0 });
      }
    }
    for (let i = r.skies.length - 1; i >= 0; i--) if (t >= r.skies[i].at) { j.CP.sky(tb, r.skies[i].p); r.skies.splice(i, 1); }
    for (let i = r.rains.length - 1; i >= 0; i--) {
      const shower = r.rains[i];
      while (shower.next < shower.drops.length && t >= shower.drops[shower.next].at) j.CP.rain(tb, shower.drops[shower.next++]);
      if (shower.next === shower.drops.length) r.rains.splice(i, 1);
    }
    j.CP.step(tb); r.frame++;
    for (const e of tb.out) {
      r.back += e.jetons || 0;
      if (e.item !== 'mega') continue;
      r.megaOut = false;
      if (e.tp) r.warpUntil = t + 1.4;
      else if (!e.lost && e.kind !== 'hole') {
        if (!r.normal && (r.shiny || r.weather() >= 0.1)) r.normal = true; else r.shiny = true;
      }
    }
    tb.out.length = 0;
    let open = 0;
    for (const p of r.track) {
      if (p.fate) continue;
      const it = p.o;
      p.fate = it.x < 0 || it.x > P.W ? 'lose' : it.y >= j.base.fence ? pushFate(P, it) : !tb.coins.includes(it) && !tb.air.includes(it) ? 'lose' : null;
      if (!p.fate) open++;
    }
    if (!open) return 'done';
    return r.medals >= j.o.cap || r.frame >= j.o.frameCap ? 'cap' : null;
  }
  function pushOddsSlice(j) {
    if (pushOddsJob !== j) return;
    const o = j.o;
    if (pushTable() !== o.tb) { pushOddsCancel(); pushAutoNext(); render(); return; }
    try {
      if (o.waiting) {
        if (!pushExact(o.tb) || !pushOddsOpen(o.tb).length) { pushOddsCancel(); pushAutoNext(); render(); return; }
        if (!pushOddsSnapshot(j)) {
          // Read after every page/follower RAF, even if this request registered before theirs.
          j.raf = requestAnimationFrame(() => { if (pushOddsJob === j) j.timer = setTimeout(() => pushOddsSlice(j), 0); });
          return;
        }
      }
      const until = pushOddsNow() + 6;
      do {
        if (j.skip > 0) { const n = Math.min(512, j.skip); for (let i = 0; i < n; i++) j.gen(); j.skip -= n; continue; }
        if (j.check) {
          if (j.check.some((v, i) => v !== pushOddsDraw(j, i))) throw new Error('Pusher draw mismatch');
          j.check = null;
        }
        const r = j.trial ||= pushOddsTrial(j), end = pushOddsFrame(j, r);
        if (!end) continue;
        o.done++; o.spent += r.medals * r.tb.P.COIN; o.back += r.back;
        if (end !== 'done') { o.unresolved++; if (end === 'cap') o.capped++; }
        r.track.forEach((p, i) => { if (p.fate === 'win') o.track[i].wins++; if (r.pushed.has(p.o)) o.track[i].pushed++; });
        j.trial = null; render();
        if (o.done === o.runs) { pushOddsJob = null; pushAutoNext(); render(); return; }
      } while (pushOddsNow() < until);
      j.timer = setTimeout(() => pushOddsSlice(j), 0);
    } catch { o.error = true; o.waiting = false; pushOddsJob = null; pushAutoNext(); render(); }
  }

  // The next prizes from the sky (at: medals from now), the jackpots among the next PUSH_SCAN, Alakazite, the prizes on
  // the table (the one medals push now marked), and the goal's next one
  let pushScan = null;
  function pushForecast() {
    const D = pushDef();
    if (!D?.SKY?.kinds || !D.GEM_TIERS || !D.GEM_TYPES || typeof NS.Game.fixedRoll !== 'function') return null;
    const p = NS.Game.S.casino?.push || {}, tb = pushTable();
    const k0 = Math.max(0, Math.floor(+p.k || 0)), need = Math.max(1, +(tb ? tb.need : 0) || D.SKY.every);
    const gauge = Math.max(0, Math.min(need - 1, Math.floor(+(tb ? tb.gauge : p.tb?.gg) || 0)));
    let stones = [];
    try { stones = (NS.Game.shopStones() || []).filter((id) => typeof id === 'string'); } catch {}
    const slots = D.SKY.slots.map((_, i) => i).filter((i) => i !== D.SKY.megaSlot);
    const sig = `${trainerKey()}|${k0}|${stones.join()}`;
    if (pushScan?.sig !== sig) {
      const list = [];
      for (let j = 0; j < PUSH_SCAN; j++) {
        const k = k0 + j, slot = slots[k % slots.length];
        list.push({ ...pushPrizeOf(k, D, stones), n: j + 1, x: D.W * D.SKY.slots[slot][0] });
      }
      pushScan = { sig, list };
    }
    const at = (e) => ({ ...e, at: need - gauge + (e.n - 1) * need, top: pushTop(e) });
    const next = pushScan.list.slice(0, PUSH_AHEAD).map(at);
    const top = pushScan.list.filter(pushTop).slice(0, PUSH_LIST).map(at);
    // Alakazite: found both ways, out on the table, or the medals until it falls
    const items = pushItems(), mg = PUSH_MEGA.gem;
    let mega = null;
    if (!(gemFound(mg) && gemFound(mg, true)) && !items.some((o) => o.id === mg)) {
      let g = gauge, c = Math.max(0, Math.floor(+p.mc || 0)), n = 0;
      while (c < PUSH_MEGA.every) { n++; if (++g >= need) g = 0; else c++; }
      mega = { id: mg, at: n, shiny: gemFound(mg) };
    }
    const steer = tb ? pushSteer(tb).all : [];
    const onTable = items.map((o) => ({ ...o, fate: pushFate(D, o), top: pushTop(o), pushed: steer.includes(o.o) }));
    // Each goal: its foremost prize on the table not settled yet (else a settled one), Alakazite, or its next to come
    const goals = pushGoals.map((key) => {
      const mine = onTable.filter((o) => pushKey(o) === key), here = mine.filter((o) => !o.fate).sort((a, b) => b.y - a.y)[0] || mine[0];
      const coming = pushScan.list.find((e) => pushKey(e) === key);
      return { key, g: here ? { ...here, on: true } : key === mg ? (mega ? { ...mega } : null) : coming ? at(coming) : null };
    });
    return { next, top, mega, need, gauge, items: onTable, goals, D };
  }

  // ---------- Drop stats (game v0.6.1) ----------
  // What the game's own counters gained since this chapter started here (a League's rooms count as one, as its runs go
  // on through them and a defeat sends them back to the first: dropCh), or since a reset: battles, catches, eggs
  // hatched, prize money (Game.earn), coins, and every item into the bag but those bought (dropShops). Mega Stones never
  // reach the bag: the game keeps each one's [held, used] count in S.mega (g normal, s shiny), and their sum only grows.
  // EXP has no counter: each team member's level and progress is read every tick, with xpForNext for the levels in
  // between, so EXP lost at the level cap does not count, nor EXP over a reading candies were fed in (dropFed). Kept in
  // cc-drops: a reload carries on for the same trainer and chapter.
  const DROP_COUNTS = ['battles', 'caught', 'hatched', 'earned', 'coinIn'];
  const dropsState = (v) => (v && typeof v === 'object' && typeof v.who === 'string' && Number.isFinite(v.at) && Number.isFinite(v.xp)
    && v.base && typeof v.base === 'object' && v.team && typeof v.team === 'object' ? v : null);
  let drops = dropsState(store.get('drops', null));
  // The chapter drops count for: a League's first room for each of its rooms
  const dropCh = (ch) => { try { return NS.STORY.leagueOf(ch)?.[0] ?? ch; } catch { return ch; } };
  // A purchase is one call in the game: it takes the price and puts the item in the bag, counted in stats.itemIn as a
  // drop is. The shop's price is counted in stats.spent (shop, or candy for EXP Candies), the Battle Tower's Battle
  // Points in S.tower.bpOut; the event shop's shards have no such count, so those gone from S.events.shards stand for
  // it. At each reading what a shop took since the last one (dropSeen) bought the items that came in with it: its
  // costliest first, as many as both allow, so a drop of the same item in between stays a drop.
  const dropShops = () => {
    const C = NS.CONFIG || {}, G = NS.Game;
    const each = (list, price) => (Array.isArray(list) ? list : []).map((e) => ({ id: e.id, price: price(e), n: +e.amount || 1 })).filter((e) => e.price > 0);
    return [
      [(S) => (+S.stats?.spent?.shop || 0) + (+S.stats?.spent?.candy || 0), each(C.SHOP, (e) => { try { return +G.shopPrice(e) || 0; } catch { return 0; } })],
      [(S) => +S.tower?.bpOut || 0, each(C.TOWER?.SHOP, (e) => +e.price || 0)],
      [(S) => -(+S.events?.shards || 0), each((C.EVENT_SHOP || []).filter((e) => e.cost === 'shards'), (e) => +e.price || 0)],
    ];
  };
  // EXP Candies and Rare Candies fed from the bag go to any Pokémon, and the game counts them nowhere: so a reading over
  // which the bag lost one (those come in counted) adds no EXP, and a battle won within the same tick goes uncounted
  // rather than the candies counting. One sold does the same.
  const dropCandies = () => Object.fromEntries([...Object.keys(NS.CONFIG?.EXP_CANDIES || {}), 'rare-candy'].map((k) => [k, heldCount(k)]));
  const dropFed = (seen, now, held) => !!seen?.held && Object.entries(held).some(([k, n]) => (seen.held[k] || 0) + (now.items[k] || 0) - (seen.items[k] || 0) > n);
  let dropSeen = null;
  function dropCounts() {
    const S = NS.Game.S, st = S.stats || {}, out = { items: {}, megas: {} };
    for (const k of DROP_COUNTS) out[k] = Math.max(0, Math.floor(+st[k] || 0));
    for (const [id, n] of Object.entries(st.itemIn && typeof st.itemIn === 'object' ? st.itemIn : {})) if (+n > 0) out.items[id] = Math.floor(+n);
    // A shiny Mega Stone counts under its key with a trailing *
    for (const [side, mark] of [['g', ''], ['s', '*']]) {
      const held = S.mega?.[side];
      for (const [key, v] of Object.entries(held && typeof held === 'object' ? held : {})) {
        const n = gemSum(v);
        if (n > 0) out.megas[key + mark] = n;
      }
    }
    return out;
  }
  // The EXP one Pokémon took in between two readings: the rest of its old level, the levels between, its new progress
  function xpBetween([lv, xp], m) {
    if (!(m.level > lv || (m.level === lv && m.xp > xp))) return 0;
    let sum = m.xp - xp;
    for (let l = lv; l < m.level; l++) sum += Math.max(0, +NS.Game.xpForNext?.(l, m) || 0);
    return Math.max(0, sum);
  }
  function trackDrops() {
    const adv = ADV(), S = NS.Game.S, who = trainerKey(), before = JSON.stringify(drops);
    if (!drops || drops.who !== who || (!special(adv) && drops.ch !== dropCh(adv.chapter))) {
      dropSeen = null;
      // A fresh start waits until the game has played any time away, which belongs to before it
      if (catchUpOwed()) {
        drops = null;
        if (before !== 'null') store.del('drops');
        return;
      }
      drops = { who, ch: special(adv) ? null : dropCh(adv.chapter), at: Date.now(), base: dropCounts(), xp: 0, team: {}, bought: {} };
    }
    // A counter the game started over counts again from nought
    const now = dropCounts(), base = drops.base;
    for (const k of DROP_COUNTS) if (!Number.isFinite(base[k])) base[k] = now[k]; else if (now[k] < base[k]) base[k] = 0;
    for (const k of ['items', 'megas']) {
      if (!base[k] || typeof base[k] !== 'object') base[k] = { ...now[k] };
      for (const [id, n] of Object.entries(base[k])) if (!((now[k][id] || 0) >= n)) base[k][id] = 0;
    }
    // What each shop took since the last reading bought the items that came in with it (dropShops)
    const shops = dropShops(), seen = dropSeen, held = dropCandies();
    const bought = drops.bought && typeof drops.bought === 'object' ? drops.bought : (drops.bought = {});
    dropSeen = { items: now.items, paid: shops.map(([paid]) => paid(S)), held };
    if (seen) {
      const came = {};
      for (const [id, n] of Object.entries(now.items)) if (n > (seen.items[id] || 0)) came[id] = n - (seen.items[id] || 0);
      shops.forEach(([, list], i) => {
        let left = dropSeen.paid[i] - seen.paid[i];
        for (const e of list.filter((e) => came[e.id] >= e.n).sort((a, b) => b.price - a.price)) {
          const k = Math.min(Math.floor(left / e.price), Math.floor(came[e.id] / e.n));
          if (k > 0) { bought[e.id] = (bought[e.id] || 0) + k * e.n; came[e.id] -= k * e.n; left -= k * e.price; }
        }
      });
    }
    // The team fighting (the road's, as the game gives battles' EXP); a member that joins it counts from its first
    // reading
    const mons = new Map((S.mons || []).map((m) => [m.uid, m])), team = {}, fed = dropFed(seen, now, held);
    for (const uid of teamUidsNow()) {
      const m = mons.get(uid);
      if (!m || !Number.isFinite(m.level) || !Number.isFinite(m.xp)) continue;
      const was = drops.team[uid];
      if (!fed && Array.isArray(was) && Number.isFinite(was[0]) && Number.isFinite(was[1])) drops.xp += xpBetween(was, m);
      team[uid] = [m.level, m.xp];
    }
    drops.team = team;
    if (JSON.stringify(drops) !== before) store.set('drops', drops);
  }
  // What came in so far: the counts, the items not bought and the Mega Stones ([key, shiny, n]) by how many came in, and
  // the shinies caught or hatched since the start
  function dropGains() {
    if (!drops) return null;
    const now = dropCounts(), base = drops.base, out = { ms: Math.max(0, Date.now() - drops.at), xp: Math.round(drops.xp) };
    for (const k of DROP_COUNTS) out[k] = Math.max(0, now[k] - (base[k] || 0));
    const gained = (k, less) => Object.entries(now[k]).map(([id, n]) => [id, n - (+base[k]?.[id] || 0) - (+less?.[id] || 0)]).filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    out.items = gained('items', drops.bought);
    out.megas = gained('megas').map(([id, n]) => [id.replace(/\*$/, ''), id.endsWith('*'), n]);
    out.shiny = (NS.Game.S.mons || []).filter((m) => m.shiny && +m.caughtAt >= drops.at).length;
    return out;
  }
  const resetDrops = () => { drops = null; trackDrops(); };

  // ---------- Eggs (game v0.6.1) ----------
  // Read-only daycare forecast (was Egg Stargazing). Egg #k: fixedRoll('egg', k, 1) picks the laying parent,
  // fixedRoll('egg', k, 2) makes a Pichu egg from Pikachu or Raichu the Spiky-eared Pichu, and the egg is shiny when
  // fixedRoll('egg', k) < rate. Who lays is the game's own check (Game.canLay); what it lays and the rates follow the
  // game's data, read live: its PENSION config, its pre-evolutions (Game.PREVO), form eggs (FORMS.LIST) and regions
  // (STORY.REGIONS). From v0.5.192 a game linked to an account asked the server whether a numbered egg is shiny when it
  // hatched (Cloud.eggOpen), which nothing here can foresee: for one, only who lays what is forecast. Since v0.6.24 the
  // game rolls every egg itself (serverRolls).
  const EGG_SEARCH = 30000, EGG_LATER = 16;   // eggs searched for the next of each tier; eggs listed after the next
  const eggPension = () => NS.CONFIG?.PENSION || {};
  // The game's egg shiny rates: base, a shiny parent (one laid by an older version), a Belue Berry's factor
  const eggRates = () => {
    const P = eggPension();
    return { base: +P.SHINY_RATE || 1 / 512, parent: +P.SHINY_PARENT_RATE || 1 / 16, old: +P.SHINY_PARENT_RATE_OLD || 0.1, berry: +P.SHINY_BERRY_MULT || 2 };
  };
  const eggBase = (id) => { try { return NS.FORMS?.baseOf?.(id) ?? id; } catch { return id; } };
  // The egg a form lays (Burmy's cloaks, Rotom's appliances, Deerling's seasons, Flabébé's flowers, Pumpkaboo's sizes)
  const eggFormEgg = (id) => { try { return (NS.FORMS?.LIST || []).find((f) => f.id === id)?.egg ?? null; } catch { return null; } };
  // Save fields are untrusted (imports, other tools): ids and egg numbers end up in markup and loops
  const eggArr = (v) => (Array.isArray(v) ? v : []);
  const eggIsId = (v) => Number.isInteger(v) && v > 0;
  const eggCount = (v) => (Number.isSafeInteger(v) && v >= 0 ? v : null);

  // A game linked to an account: these are the game's own account keys; only their existence is checked.
  const EGG_CLOUD_KEYS = ['pokecatch-cloud-user', 'sb-qglircqqrtgdvxawisoz-auth-token'];
  const eggLinked = () => EGG_CLOUD_KEYS.some((k) => { try { return !!localStorage.getItem(k); } catch { return false; } });
  // Whether the game asks its server what an egg, a Battle Tower egg or an expedition brings, as its Cloud.eggServer has
  // it (read from what that reads; never called): it did for a game linked to an account until v0.6.24, when the game
  // went solo (CONFIG.SOLO: an account only keeps the save online), and has rolled them all itself since, from the save,
  // as the panel does
  const serverRolls = () => !NS.CONFIG?.SOLO && eggLinked();

  function eggRead() {
    let s;
    try { s = NS?.Game?.S; } catch { return null; }
    if (!s || typeof s !== 'object') return null;
    const p = s.pension && typeof s.pension === 'object' ? s.pension : {};
    const laid = eggArr(p.eggs);
    const eggs = laid.filter((e) => e && typeof e === 'object' && eggIsId(e.id));
    const regions = NS.STORY?.REGIONS || [];
    const ranges = ['kanto', ...eggArr(s.travel?.to), s.link?.to].filter((k) => typeof k === 'string')
      .map((k) => regions.find((r) => r.key === k)?.dex).filter((d) => Array.isArray(d) && d.length === 2);
    const mons = eggArr(p.mons).map((x) => x && x.mon).filter((m) => m && typeof m === 'object' && eggIsId(m.id));
    // Who lays: the game's own check (its breeding Ditto, noEgg, the species it bars and their quests, the Audino
    // nurse, rarity), asked in its sandbox on a copy of the save, as the nurse's check fills in Mega's record if missing
    let parents = [];
    try { if (mons.length) parents = NS.Game.sandbox({ ...s, mega: s.mega && JSON.parse(JSON.stringify(s.mega)) }, () => mons.filter((m) => NS.Game.canLay(m))); } catch {}
    // Gift eggs waiting for room in the incubator take the next numbers: the game places them before the daycare lays
    const gifts = eggArr(p.wait).length, R = eggRates();
    return {
      save: s,
      server: serverRolls(),
      eggs,
      roll: (k, slot = 0) => NS.Game.fixedRoll('egg', k, slot),
      gifts,
      next: (eggCount(p.laid) ?? eggCount((+s.stats?.hatched || 0) + laid.length) ?? 0) + gifts,
      parents,
      charges: +p.bx || 0,
      rates: R,
      tiers: [R.base, R.base * R.berry, R.parent, R.parent * R.berry],
      // A species counts by its national number, as the game's own check does
      isOpen: (id) => { const b = eggBase(id), n = NS.Game.DEX?.[b]?.num ?? b; return ranges.some(([a, z]) => n >= a && n <= z); },
    };
  }

  const eggParentAt = (st, k) => (st.parents.length ? st.parents[Math.floor(st.roll(k, 1) * st.parents.length)] : null);
  // What parent pid lays: the game's LAYS, else its form's egg, else the earliest pre-evolution it reaches through open
  // regions. Given the egg number, a Pichu egg from Pikachu or Raichu is the Spiky-eared Pichu when
  // fixedRoll('egg', k, 2) < rate.
  function eggSpeciesOf(st, pid, k = null) {
    const P = eggPension(), prevo = NS.Game.PREVO || {};
    let sp = P.LAYS?.[pid] ?? eggFormEgg(pid);
    if (sp == null) {
      sp = eggBase(pid);
      while (prevo[sp] && st.isOpen(prevo[sp].from)) sp = prevo[sp].from;
    }
    const spiky = P.SPIKY_PICHU;
    if (k !== null && spiky && sp === spiky.egg && eggArr(spiky.parents).includes(pid) && st.roll(k, 2) < spiky.rate) sp = spiky.form;
    return sp;
  }
  function eggWillBeShiny(st, k) {
    const p = eggParentAt(st, k), R = st.rates;
    if (!p) return false;
    return st.roll(k) < (p.shiny ? Math.max(R.parent, R.base) : R.base) * (k - st.next < st.charges ? R.berry : 1);
  }
  // What egg k takes to be shiny from its own roll, whoever lays it (Egg Stargazing's tiers, st.tiers): 0 nothing, 1 a
  // Belue Berry, 2 a shiny parent, 3 both; -1 more than these
  const eggTier = (st, k) => { const r = st.roll(k); return st.tiers.findIndex((m) => r < m); };
  const eggRateOf = (sp, bx, R = eggRates()) => Math.max(sp ? (+sp === 2 ? R.parent : R.old) : 0, R.base) * (bx ? R.berry : 1);
  // The local formula for an egg already laid (the game's own fallback when it does not ask the server).
  // An egg without a number (laid before numbered eggs) rolls on a hash the game does not expose: unknown.
  const eggFormulaShiny = (st, e) => (Number.isInteger(e.k) ? st.roll(e.k) < eggRateOf(e.sp, e.bx, st.rates) : null);
  // Settled result: the server's answer (so), a fixed result, or the formula when the game rolls locally.
  // null while the server has yet to settle it (serverRolls).
  function eggResult(st, e) {
    if (Number.isInteger(e.so)) return e.so === 1;
    if ('shiny' in e) return !!e.shiny;
    if (st.server && Number.isInteger(e.k)) return null;
    return eggFormulaShiny(st, e);
  }

  // Plain data for the Eggs tab; null without a save. Shiny fields: true/false, or null when unknown (an egg the server
  // has yet to settle). later: the EGG_LATER eggs after the next one, who lays each and what; rolled here, with what each
  // takes to be shiny (tier: eggTier) and whether it is with the parents and Belue charges in place (shiny). A game whose
  // eggs the server settles (server) gets who lays what only: no shiny forecast, no tiers. tiers: the next egg of each
  // tier, null when none within EGG_SEARCH.
  function eggView() {
    const st = eggRead();
    if (!st) return null;
    const now = gameNow();
    const view = {
      server: st.server, next: st.next, gifts: st.gifts, charges: eggCount(st.charges) ?? 0,
      hatched: eggCount(+st.save.stats?.hatched), noParent: !st.parents.length,
      incubator: st.eggs.map((e) => {
        const hatchAt = +e.hatchAt || 0, span = hatchAt - (+e.laidAt || 0), left = Math.max(0, hatchAt - now);
        return {
          k: Number.isInteger(e.k) ? e.k : null, id: e.id, left, ready: left <= 0,
          pct: span > 0 ? Math.max(0, Math.min(100, Math.round((1 - left / span) * 100))) : 100,
          shiny: eggResult(st, e),
        };
      }),
      nextEgg: null, later: [], tiers: st.server ? [] : st.tiers.map(() => null),
    };
    const p0 = eggParentAt(st, st.next);
    if (!p0) return view;
    view.nextEgg = { k: st.next, parent: p0.id, parentShiny: !!p0.shiny, species: eggSpeciesOf(st, p0.id, st.next), shiny: st.server ? null : eggWillBeShiny(st, st.next) };
    // The EGG_LATER eggs after the next one, counting steps, so even a huge egg number ends
    for (let i = 1; i <= EGG_LATER; i++) {
      const k = st.next + i, p = eggParentAt(st, k), e = { k, parent: p.id, species: eggSpeciesOf(st, p.id, k) };
      view.later.push(st.server ? e : { ...e, tier: eggTier(st, k), shiny: eggWillBeShiny(st, k) });
    }
    if (st.server) return view;
    // The first of each tier, in one pass ahead; counting steps, so even a huge egg number ends
    for (let i = 0, left = view.tiers.length; left && i < EGG_SEARCH; i++) {
      const tier = eggTier(st, st.next + i);
      if (tier >= 0 && tier < view.tiers.length && view.tiers[tier] == null) { view.tiers[tier] = st.next + i; left--; }
    }
    return view;
  }

  // ---- Battle Tower eggs ----
  // A Battle Tower egg (S.tower.eggs: { w: its week, f: its floor }) hatches a shiny the game picks as it is opened, the
  // first one waiting first (Tower.openEgg): fixedRoll('tower', '<w>:<f>') over the species it can be, as the Tower lists
  // them then (towerEggPool). Each one opened puts its shiny in its home, which the list leaves out for the next, so the
  // eggs after the first go as if each before hatched what is shown. This week's eggs still to win come after those
  // waiting: the floors that give one (TOWER.STEPS.EGGS) past the last one paid out this week (S.tower.paid), once the
  // Tower is open. A game whose eggs the server settles (serverRolls) gets none: the server picks.
  // The species a Battle Tower egg can be, as the Tower lists them: those of Kanto and the regions you have completed,
  // not legendary, mythical or evolved, nor barred from eggs or held for quests (PENSION.NO_EGG, ONLINE_TRADE.QUEST); of
  // them, the first kind there are any of: none of whose family is shiny in its home (Game.famPool), not shiny there
  // itself, its shiny no duplicate there (Game.isDup), any; by national number, Pikachu when none. got: the shinies the
  // eggs before put in each home.
  function towerEggPool(got = new Map()) {
    const G = NS.Game, C = NS.CONFIG, evolved = new Set(Object.values(NS.EVOLUTIONS || {}).flat().map((e) => e?.to));
    const regs = (NS.STORY?.REGIONS || []).filter((r) => Array.isArray(r.dex) && (r.key === 'kanto' || G.regionDone?.(r.key)));
    const barred = new Set([...(C.PENSION?.NO_EGG || []), ...(C.ONLINE_TRADE?.QUEST || [])]);
    const all = (NS.POKEDEX || []).filter((p) => G.DEX?.[p.id] && !p.legendary && !p.mythical && !evolved.has(p.id) && !barred.has(p.id)
      && regs.some((r) => p.id >= r.dex[0] && p.id <= r.dex[1])).map((p) => p.id);
    // Each home's shinies, as species and as families, with those the eggs before put there
    const home = (id) => G.nativeHome(id, undefined), pools = new Map();
    const pool = (h) => {
      if (!pools.has(h)) { const ids = [...G.famPool(h, true).map((m) => m.id), ...(got.get(h) || [])]; pools.set(h, { ids: new Set(ids), roots: new Set(ids.map((id) => G.famRoot(id))) }); }
      return pools.get(h);
    };
    const fresh = all.filter((id) => !pool(home(id)).ids.has(id));
    const first = fresh.filter((id) => !pool(home(id)).roots.has(G.famRoot(id)));
    // Game.isDup holds a shiny a duplicate only when its home has one, so the third kind matters, and is asked, only when
    // every species' shiny is in its home
    const pick = first.length ? first : fresh.length ? fresh : all.filter((id) => !(got.get(home(id)) || []).includes(id) && !G.isDup({ id, shiny: true }, home(id)));
    return (pick.length ? pick : all.length ? all : [25]).slice().sort((a, b) => a - b);
  }
  // Each Battle Tower egg in the order it opens, with the shiny it hatches: { w, f, won (waiting, else still to win), id };
  // [] with none, null while the game cannot tell. Worked out again as what it turns on changes, or every few seconds.
  let towerCache = { stamp: '', list: null };
  function towerEggs() {
    const G = NS.Game, S = G?.S;
    if (!S || serverRolls() || ['fixedRoll', 'famPool', 'famRoot', 'nativeHome', 'isDup'].some((k) => typeof G[k] !== 'function')) return null;
    const tw = S.tower && typeof S.tower === 'object' ? S.tower : {}, steps = NS.CONFIG?.TOWER?.STEPS || {};
    let week = null;
    try { week = NS.Tower?.weekKey?.() ?? null; } catch {}
    const paid = week ? Math.max(0, +tw.paid?.[week] || 0) : 0;
    const open = typeof week === 'string' && (!!G.regionDone?.('hoenn') || !!tw.ignoreLock) && !(steps.from && week < steps.from);
    const list = [...eggArr(tw.eggs).filter((e) => e && typeof e.w === 'string' && Number.isInteger(e.f)).map((e) => ({ w: e.w, f: e.f, won: true })),
      ...(open ? eggArr(steps.EGGS).filter((f) => Number.isInteger(f) && f > paid).map((f) => ({ w: week, f, won: false })) : [])];
    if (!list.length) return [];
    // What the list turns on, read cheaply: who you are, the eggs, how many Pokémon and shinies you have, the dex, the
    // regions completed; the rest (which home each shiny is in) every ten seconds
    const mons = eggArr(S.mons), done = (NS.STORY?.REGIONS || []).map((r) => (G.regionDone?.(r.key) ? 1 : 0)).join('');
    const stamp = JSON.stringify([trainerKey(), list, mons.length, mons.filter((m) => m?.shiny).length, Object.keys(S.dex || {}).length, done, Math.floor(Date.now() / 10000)]);
    if (towerCache.stamp === stamp) return towerCache.list;
    const got = new Map();
    const out = list.map((e) => {
      const pool = towerEggPool(got), id = pool[Math.floor(G.fixedRoll('tower', `${e.w}:${e.f}`) * pool.length)] || 25, h = G.nativeHome(id, undefined);
      got.set(h, [...(got.get(h) || []), id]);
      return { ...e, id };
    });
    towerCache = { stamp, list: out };
    return out;
  }

  // ---------- Underground (game v0.6.1) ----------
  // An expedition is settled when it leaves: Underground.send takes a seed, plays simulate(team, tunnel, start, seed),
  // keeps the result and moves the number S.under.n on. Its fights run on awayDice('under|<seed>|…') and each floor's
  // loot on fixedRoll('under', '<seed>:<floor>'). While the game seeds expeditions itself (ugSeeded: always since
  // v0.6.24) the seed is that number, so the next ones are known before they leave: each is played here on the number
  // it will leave with, its team in the order it goes in, and what it brings is its own loot (ugRun). While the server
  // seeds them (Cloud.underSeed: the number and a secret) nothing of one is known before it leaves: simulate runs on
  // sample seeds of the panel's own (ugSeeds), as sample runs of how deep a team gets (an estimate), and what a run
  // brings is the game's average loot by floor (ugExpect). simulate plays in the game's sandbox, where nothing is saved,
  // and runs here only when asked. A bay's next tunnel is drawn by chance (Math.random) when its expedition leaves, so
  // one tunnel per bay is known ahead.
  const UGC = () => NS.CONFIG?.UNDERGROUND;
  const UG_GEODES = ['common', 'uncommon', 'rare', 'legendary', 'mega'];
  const UG_FOSSIL_ITEM = { 138: 'helix-fossil', 140: 'dome-fossil', 142: 'old-amber', 345: 'root-fossil', 347: 'claw-fossil', 408: 'skull-fossil', 410: 'armor-fossil', 564: 'cover-fossil', 566: 'plume-fossil', 696: 'jaw-fossil', 698: 'sail-fossil' };
  const ugOpen = () => { try { return (ADV()?.badges || []).includes(UGC().OPEN_BADGE); } catch { return false; } };
  const ugBand = (floor) => { let band = 0; UGC().LOOT.BANDS.forEach((from, i) => { if (floor >= from) band = i; }); return band; };
  // The Supreme Geode (the Mega Geode before v0.6.2) drops only while Mega Evolution is open in the game (Mega.open, a pure getter)
  const ugMegaOpen = () => { try { return !!NS.Mega?.open?.(); } catch { return false; } };
  // The gems the next n geodes of a tier bring (game v0.6.x), as the game's Underground.openGeode draws them, read only.
  // The count of that tier opened (S.under.opened) fixes each: fixedRoll('geode'+tier, count, t) under GEODE_UP[t] takes
  // it a tier up from t (up to legendary), then slot 9 picks among that tier's gems of the species you own
  // (Underground.gemKinds, the tier below when it has none: a catch of a new type can change them). A Supreme one gives a
  // Mega Stone besides while Mega Evolution is open and Kalos is done: under its chance (slot 20) one of those not
  // found both ways (slot 21; those the geodes before give count as found), the shiny one when the normal one is found,
  // else by slot 22 under Mega.SHINY_FIRST. The chance is MEGA_STONES.RATE, which since v0.6.252 goes up by PITY.STEP
  // for each Supreme geode from the PITY.FROM-th in a row without a stone (pityChance), up to 1: the save keeps that run
  // (S.under.stoneDry, back to 0 at a stone); with none yet the game starts it at the Supreme ones opened before while
  // no stone of MEGA_STONES.KEYS is found either way, else at 0. Each { key: the gem's (type:tier), tier, stone: { key,
  // shiny } or null }.
  function ugGeodeNext(tier, n) {
    const G = NS.Game, U = NS.Underground, C = UGC();
    if (!C || typeof G.fixedRoll !== 'function' || typeof U?.gemKinds !== 'function') return [];
    const kinds = U.gemKinds() || [], up = C.GEODE_UP || [], from = Math.max(0, Math.floor(+G.S.under?.opened?.[tier] || 0));
    const M = NS.Mega, S = C.MEGA_STONES, got = new Set(), out = [];
    const stones = tier === 4 && !!S && !!M?.byKey && ugMegaOpen() && !!G.regionDone?.('kalos');
    const kept = G.S.under?.stoneDry;
    let dry = !stones ? 0 : Number.isFinite(kept) ? kept : (S.KEYS || []).some((k) => M.found(k, false) || M.found(k, true)) ? 0 : from;
    const has = (k, shiny) => got.has(`${k}:${shiny}`) || !!M.found(k, shiny);
    for (let i = 0; i < n; i++) {
      const roll = (s) => G.fixedRoll('geode' + tier, from + i, s);
      let q = tier;
      while (q < 3 && roll(q) < (+up[q] || 0)) q++;
      while (q > 0 && !kinds[q]?.length) q--;
      if (!kinds[q]?.length) break;
      const g = { key: kinds[q][Math.floor(roll(9) * kinds[q].length)], tier: q, stone: null };
      const left = stones ? (S.KEYS || []).filter((k) => M.byKey[k] && !(has(k, false) && has(k, true))) : [];
      if (left.length && roll(20) >= pityChance(S.RATE, dry, S.PITY.FROM, S.PITY.STEP)) dry++;
      else if (left.length) {
        dry = 0;
        const k = left[Math.min(left.length - 1, Math.floor(roll(21) * left.length))];
        g.stone = { key: k, shiny: has(k, false) ? true : has(k, true) ? false : roll(22) < M.SHINY_FIRST };
        got.add(`${k}:${g.stone.shiny}`);
      }
      out.push(g);
    }
    return out;
  }
  // What a start floor multiplies the loot by: its bonus times the game's LOOT_MULT
  const ugBonus = (start) => (+UGC().START_BONUS?.[start] || 1) * (+UGC().LOOT_MULT || 1);
  // S.under as the game reads it today: on a new day (midnight in Paris) the count and who went start over, which the
  // game writes only on its next look
  function ugState() {
    const C = UGC(), G = NS.Game, U = G?.S?.under;
    if (!C || !U || typeof U !== 'object' || Array.isArray(U)) return null;
    let day;
    try { day = NS.Underground.dayKey(G.time()); } catch { return null; }
    const fresh = U.day !== day, extra = Math.min(Math.max(0, Math.floor(+U.extra || 0)), C.SLOT_BUY.length);
    const slots = Array.isArray(U.slots) ? U.slots.filter((s) => s && typeof s === 'object') : [];
    const perDay = C.PER_BOUGHT.reduce((sum, x, i) => sum + (i < extra ? x : 0), C.PER_DAY), sent = fresh ? 0 : Math.max(0, +U.sent || 0);
    return {
      C, U, day, slots, perDay, sent, left: Math.max(0, perDay - sent), used: fresh ? {} : U.used || {},
      best: +U.best || 0, miles: U.miles || {},
      bayCount: Math.max(C.SLOTS + extra, slots.length, ...slots.map((s) => (Number.isInteger(s.bay) ? s.bay : -1) + 1)),
    };
  }
  // Whether the next expeditions are known before they leave: the game seeds them itself (serverRolls), the k-th to
  // leave from now with the number S.under.n + k, as send reads it (0 unless a whole number)
  const ugSeeded = () => !serverRolls();
  const ugSeedNext = (st) => (Number.isInteger(st.U.n) && st.U.n >= 0 ? st.U.n : 0);
  const ugStarts = (st) => [1, ...(st.C.START_FLOORS || []).filter((f) => st.best >= f)];
  const ugTheme = (key) => UGC().THEMES.find((x) => x.key === key) || null;
  // Each bay with its expedition and the tunnel its next one gets when that is known: the game draws again a free bay's
  // tunnel that a busy bay, or a free one before it, already shows
  function ugBays(st) {
    const next = st.U.next || {}, at = (b) => st.slots.find((s) => s.bay === b) || null, shown = (b) => at(b)?.theme || next[b] || null;
    const all = Array.from({ length: st.bayCount }, (_, b) => b);
    return all.map((b) => {
      const slot = at(b), key = ugTheme(next[b]) ? next[b] : null;
      const redraw = !slot && key != null && all.some((m) => m !== b && shown(m) === key && (at(m) || m < b));
      let prog = null;
      if (slot?.res) { try { prog = NS.Underground.progress(slot); } catch {} }
      return { bay: b, slot, prog, next: redraw ? null : key };
    });
  }
  // What the game's loot draws from now, as Underground's own pool: items of opened regions, fossils (a region's after
  // its League only once its family is in your Pokédex), plates while Arceus is out and not had yet, the Supreme Geode
  // while Mega Evolution is open
  function ugLootPool() {
    const G = NS.Game, L = UGC().LOOT, S = G.S, U = S.under || {};
    const regionOk = (reg) => { try { return !!NS.STORY.regionUnlocked(reg, S.adv); } catch { return false; } };
    const itemOk = (id) => {
      if (id.endsWith('-stone') && !/^(fire|water|thunder|leaf|moon)-/.test(id)) return regionOk(id === 'sun-stone' ? 'johto' : 'sinnoh');
      const evos = Object.values(NS.EVOLUTIONS || {}).flatMap((list) => list.filter((e) => e.item === id));
      return !evos.length || evos.some((e) => regionOk(G.regionOfDex(e.to)));
    };
    const fam = (id) => G.famIds(id).some((m) => S.dex?.[m]);
    const fossils = Object.entries(L.FOSSILS).filter(([reg]) => regionOk(reg))
      .flatMap(([reg, list]) => list.filter(([id]) => !L.FOSSIL_AFTER?.includes(reg) || fam(id)).map(([id, lv]) => ({ id, lv, reg })));
    let arceus = false;
    try { arceus = !!NS.Underground.arceusOut(); } catch {}
    const mega = ugMegaOpen();
    const items = L.ITEMS.map((x) => ({ ...x, of: x.kind === 'item' ? (x.of || [x.id]).filter(itemOk) : x.kind === 'fossil' ? fossils : null }))
      .filter((x) => (!x.of || x.of.length) && (x.kind !== 'plate' || arceus) && (x.tier !== 4 || mega));
    const pending = new Set((Array.isArray(U.slots) ? U.slots : []).flatMap((s) => (s?.res?.loot || []).flat()).filter((x) => x?.k === 'plate').map((x) => x.type));
    const plates = Object.keys(L.PLATES).filter((p) => !U.plates?.[p] && !G.owns(NS.FORMS?.plateForm(p)) && !pending.has(p));
    return { items, plates };
  }
  // What a geode counts for: the shard price of the gem it opens into, a tier higher by chance as the game rolls it. A
  // plate the game already gave turns into its geode, so it counts as that geode. A Supreme Geode opens into a Supreme
  // Gem (an Opal before v0.6.2), worth its GEM_PRICE, though the counter no longer offers one since v0.6.21.
  function ugGeodeW() {
    const U = UGC();
    return [0, 1, 2, 3, 4].map((t) => {
      if (t > 3) return +U.GEM_PRICE?.[4] || 0;
      let reach = 1, gems = 0;
      for (let k = t; k <= 3; k++) { const stay = k < 3 ? 1 - (+U.GEODE_UP?.[k] || 0) : 1; gems += reach * stay * (+U.GEM_PRICE?.[k] || 0); reach *= 1 - stay; }
      return gems;
    });
  }
  // An item's price in the game (sell value, else Exp. Candy or shop price), only to show the dearest loot first
  const ugItemPrice = (id) => { const C = NS.CONFIG; return +C.SELL?.VALUE?.[id] || +C.EXP_CANDIES?.[id]?.price || +(C.SHOP || []).find((x) => x.id === id && x.price > 0)?.price || 0; };
  // The loot each floor brings on average from a start floor, by the game's own odds, added up by floor: geodes by
  // tier, their worth (ugGeodeW) and the legendary and Mega ones. Each roll draws once, and again by the loot multiplier's
  // chance (the game checks it before every pass: 1 + (multiplier − 1) draws on average); a plate, while one is left to
  // find, comes with a geode of its band, so it counts as one. Cached a minute (what the game can give follows the save
  // slowly).
  let ugCache = { stamp: '', map: new Map() };
  function ugExpect(start) {
    const U = NS.Game.S.under || {}, stamp = [Math.floor(Date.now() / 60000), ADV()?.unlocked, (U.slots || []).length, Object.keys(U.plates || {}).length, ugMegaOpen()].join('|');
    if (ugCache.stamp !== stamp) ugCache = { stamp, map: new Map() };
    if (ugCache.map.has(start)) return ugCache.map.get(start);
    const C = UGC(), L = C.LOOT, { items, plates } = ugLootPool(), W = ugGeodeW(), passes = 1 + Math.min(1, Math.max(0, ugBonus(start) - 1));
    const sum = [0, 0, 0, 0, 0], tiers = [], geodes = [], legend = [];
    let worth = 0, best = 0;
    const roll = (band, guard, count) => {
      const pool = items.filter((x) => x.w[band] > 0 && (!guard || x.guard)), all = pool.reduce((s, x) => s + x.w[band], 0);
      if (!all) return;
      const geo = pool.filter((x) => x.kind === 'geode'), geoAll = geo.reduce((s, x) => s + x.w[band], 0);
      const plate = plates.length ? pool.filter((x) => x.kind === 'plate').reduce((s, x) => s + x.w[band], 0) / all : 0;
      for (const x of geo) {
        const p = count * passes * (x.w[band] / all + (geoAll ? (plate * x.w[band]) / geoAll : 0));
        sum[x.tier] += p; worth += p * (W[x.tier] || 0); if (x.tier >= 3) best += p;
      }
    };
    for (let f = 1; f <= (+C.FLOORS || 1000); f++) {
      if (f >= start) {
        const band = ugBand(f);
        roll(band, false, L.WALL_ROLLS);
        if (C.GUARD_EVERY && f % C.GUARD_EVERY === 0) roll(band, true, L.GUARD_ROLLS);
      }
      tiers.push([...sum]); geodes.push(worth); legend.push(best);
    }
    const e = { start, tiers, geodes, legend };
    ugCache.map.set(start, e);
    return e;
  }
  // What a run to a floor brings, on average: its legendary and Supreme geodes, the worth of all its geodes (ugGeodeW) and
  // the floors it clears
  function ugGain(start, floors) {
    if (floors < start) return { legend: 0, geodes: 0, floors: 0 };
    const e = ugExpect(start), i = Math.min(floors, e.legend.length) - 1;
    return { legend: e.legend[i], geodes: e.geodes[i], floors: floors - start + 1 };
  }
  // What a run brings, as one number for a team's start floor and the bays' plan alike: its geodes' worth (ugGeodeW),
  // each legendary or Supreme geode counting UG_LEGEND shards more, as they come first, then (below any geode) the floors
  // it clears, as the rest of the loot comes with depth. So a deep start clearing a few floors, a hair more legendary
  // geodes for far fewer geodes in all, gives way to a shallower one clearing many more.
  const UG_LEGEND = 1000, UG_GEODE = 1e4;
  const ugValue = (g) => (g.geodes + g.legend * UG_LEGEND) * UG_GEODE + g.floors;
  // What a run on its own seed brings, in ugValue's terms, from its own loot: the geodes of the floors it clears (a plate
  // counting as a geode of its tier, as on average; a Supreme one only while Mega Evolution is open) and those floors;
  // with its floors and the whole of that loot (ugTally), to show
  function ugRun(r, floors, start) {
    const sum = ugTally(Array.isArray(r?.loot) ? r.loot : [], floors), W = ugGeodeW(), g = [...sum.geodes];
    for (const p of sum.plates) if (Number.isInteger(p?.t) && p.t >= 0 && p.t < g.length) g[p.t]++;
    if (!ugMegaOpen()) g[4] = 0;
    const gain = floors < start ? { legend: 0, geodes: 0, floors: 0 } : { legend: g[3] + g[4], geodes: g.reduce((s, k, t) => s + k * (W[t] || 0), 0), floors: floors - start + 1 };
    return { floors, value: ugValue(gain), sum };
  }
  // The loot of floors from..to added up as the game pays it out
  function ugTally(floors, to) {
    const sum = { money: 0, shards: 0, items: {}, geodes: [0, 0, 0, 0, 0], fossils: [], plates: [] };
    for (const list of floors.slice(0, Math.max(0, to))) {
      for (const x of list) {
        if (x.k === 'money') sum.money += x.n;
        else if (x.k === 'shards') sum.shards += x.n;
        else if (x.k === 'item') sum.items[x.id] = (sum.items[x.id] || 0) + 1;
        else if (x.k === 'geode') sum.geodes[x.t]++;
        else if (x.k === 'fossil') sum.fossils.push(x.id);
        else if (x.k === 'plate') sum.plates.push(x);
      }
    }
    return sum;
  }
  // Who is on a Candy Factory run now, by uid, read from the save as Underground.inCandy reads it (CandyRun.run() may
  // write it): the game keeps them from going
  const ugCandy = () => new Set((Array.isArray(NS.Game.S.candy?.run?.mons) ? NS.Game.S.candy.run.mons : []).map((m) => m?.src));
  // Who can go, as Underground.why has it: in your PC, party and buddy included, allowed in Sinnoh while the regions are
  // apart, and not gone yet today; those on a Candy Factory run too, which the game keeps from going till it ends, as
  // they will go then (the teams show them faded: ugOut). With their stats now and the sum of them, and how their types
  // fare in each tunnel (ugFit), which pick who goes alone first there.
  function ugPool(st) {
    const G = NS.Game, out = [], themes = st.C.THEMES.map((x) => x.key);
    for (const mon of G.S.mons || []) {
      if (!mon?.uid || st.used[mon.uid]) continue;
      try { if (G.can(mon, 'region', 'sinnoh')) continue; } catch { continue; }
      let stats = {};
      try { stats = G.statsOf(mon) || {}; } catch {}
      const power = Object.values(stats).reduce((s, v) => s + (+v || 0), 0);
      out.push({ mon, stats, power, fit: Object.fromEntries(themes.map((th) => [th, ugFit(mon, th)])) });
    }
    return out;
  }
  // Of some Pokémon, those worth a try: none that another of its kind the game's team picker keeps it from going with
  // (Game.holdsOne, a shiny one and a plain one counting apart) beats or matches in level and in every stat, as it goes
  // no deeper in its place, and a copy the simulation cannot tell apart would only be played for nothing. Of two alike,
  // the one with more experience, else the first.
  const UG_STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  const ugCovers = (q, p) => q.mon.id === p.mon.id && (+q.mon.level || 0) >= (+p.mon.level || 0) && UG_STATS.every((k) => (+q.stats[k] || 0) >= (+p.stats[k] || 0)) && NS.Game.holdsOne([q.mon.uid], p.mon);
  const ugField = (list) => list.filter((p, i) => !list.some((q, j) => j !== i && ugCovers(q, p)
    && (!ugCovers(p, q) || (+q.mon.xp || 0) > (+p.mon.xp || 0) || ((+q.mon.xp || 0) === (+p.mon.xp || 0) && j < i))));
  // How a Pokémon's types fare in a tunnel by the game's type chart: the wild Pokémon and guards there all share one of
  // the tunnel's types, and each side attacks with its best move, its own types getting a bonus. So: the best of its
  // types against the tunnel's, over what the tunnel's types do to it; 1 when either side's types are unknown.
  function ugFit(mon, th) {
    const chart = NS.TYPE_CHART || {}, mine = NS.Game.DEX?.[mon.id]?.types || [], theirs = ugTheme(th)?.types || [];
    if (!mine.length || !theirs.length) return 1;
    const eff = (a, d) => chart[a]?.[d] ?? 1;
    const hit = theirs.reduce((sum, d) => sum + Math.max(...mine.map((a) => eff(a, d))), 0) / theirs.length;
    const take = theirs.reduce((sum, a) => sum + mine.reduce((p, d) => p * eff(a, d), 1), 0) / theirs.length;
    return (hit + 0.5) / (take + 0.5);
  }
  // ---- A tunnel's team: the three going deepest there ----
  // Found by the game's own simulate, in the game's sandbox, which saves nothing. How deep three go together is no sum
  // of how deep each goes alone (alone, nearly all fall to the same guard): it turns on how their types meet the
  // tunnel's foes and on each run's dice, so threes are played, never guessed. Each is played on the same UG_NUMS sample
  // runs (ugSeeds), so how deep a team gets is an estimate. The candidates are the UG_CANDS strongest by stats and the
  // UG_CANDS strongest by stats and types (ugFit) of those with UG_FLOOR of the strongest one's stats at least (a weaker
  // one, however its types fare, goes down far sooner), less those not worth a try (ugField). A search starts from the
  // threes already played that those Pokémon can make and the UG_SEEDS threes of the candidates strongest by either
  // measure: the UG_KEEP deepest of them on the first sample go on the others too, and the deepest on average is where
  // it starts. Then, up to UG_ROUNDS times, each place of that three takes each other candidate the game lets go with
  // the two left (ugCanGo); the UG_KEEP deepest of those on the first sample go on the others too, and the deepest on
  // average takes over when it gets deeper by more than UG_STEP (a smaller step is well within one run's swing, and each
  // step plays a new set of threes). The UG_FINAL deepest threes on those runs then go on as many runs again, and the
  // deeper half of them on as many more; the deepest on average is the team: one run swings by 20 floors and more
  // (strong threes at Rank V: 15 to 30 from one run to the next), so of threes close on UG_NUMS runs, the one ahead is
  // often behind on more. The bays' plan (ugPlanBays) searches the same way among the Pokémon its other bays leave.
  // Each team then starts from the floor you have opened that brings the most on average: each is played on the first
  // sample run, and the UG_TRY bringing the most there on the search's others too, by what each brings (ugValue). From
  // there it plays all UG_SURE. A team's Pokémon go strongest first: the order hardly matters, as they fight one at a
  // time. On a known seed (ugSeeded) each run is exact: a bay's search plays its threes on its own seed alone, by what
  // each run brings (ugRun), taking any gain, for up to UG_XROUNDS rounds; its team then plays each start floor you
  // have opened, and each order it can go in from the best of those (who leads each fight changes the run).
  const UG_CANDS = 10, UG_FLOOR = 0.6, UG_SEEDS = 12, UG_KEEP = 3, UG_ROUNDS = 3, UG_STEP = 0.01, UG_XROUNDS = 4;
  const UG_NUMS = 3, UG_FINAL = 4, UG_TRY = 2, UG_SURE = 12;
  // The simulations a search takes, about, and with a team's start floor, for the progress bar
  const UG_PICK = UG_SEEDS + 3 * UG_KEEP * (UG_NUMS - 1) + 2 * 3 * UG_CANDS + (UG_FINAL + UG_FINAL / 2) * UG_NUMS;
  const ugOne = (starts) => UG_PICK + starts.length - 1 + UG_TRY * (UG_NUMS - 1) + UG_SURE - UG_NUMS;
  const ugOneX = (starts) => UG_SEEDS + UG_XROUNDS * 3 * UG_CANDS + starts.length + 5;
  let ugBest = null, ugJob = null;
  // The sample runs a team is played on: UG_SURE seeds of the panel's own for the game day, a search's first UG_NUMS.
  // While the server seeds expeditions the numbers ahead are no better (a seed is its secret, drawn as one leaves), and
  // these stay the same all day, so the floors played carry over from one working out to the next (ugMemo).
  const ugSeeds = (day) => Array.from({ length: UG_SURE }, (_, k) => `cc.${day}.${k}`);
  // A team's floors in a tunnel from a start floor on a sample run, whatever order its Pokémon go in (the game's
  // simulate gets as deep in any), kept for the game day by what sets them: each one's species, level and rank. On a
  // known seed a run goes by its order too, and is kept for one working out (what it brings follows the save).
  let ugMemo = { day: null, map: new Map() };
  const ugMemoOf = (day) => (ugMemo.day === day ? ugMemo.map : (ugMemo = { day, map: new Map() }).map);
  // Each simulation starts on a task of its own, which lets the page draw in between: the game's simulate pauses on
  // timers within a long run, which the browser holds back for a few ms each once timers nest (one set from another's
  // callback), as they would from one simulation into the next. That task waits behind the page's own work where the
  // browser can tell (scheduler.postTask at background priority), else it is a message to the page. A run plays in one
  // go between the game's pauses (up to 400 steps, a tenth of a second and more), so while you are using the page (your
  // input within UG_BUSY ms) the search rests between simulations as long as the last one took, at most UG_REST ms: the
  // page then has about half the time to itself.
  const UG_BUSY = 1500, UG_REST = 400;
  let ugInputAt = 0;
  for (const k of ['pointerdown', 'keydown', 'wheel', 'touchstart']) document.addEventListener(k, (e) => { if (e.isTrusted) ugInputAt = Date.now(); }, { capture: true, passive: true });
  const ugTask = () => (globalThis.scheduler?.postTask ? globalThis.scheduler.postTask(() => {}, { priority: 'background' })
    : new Promise((resolve) => { const ch = new MessageChannel(); ch.port1.onmessage = () => { ch.port1.close(); resolve(); }; ch.port2.postMessage(null); }));
  async function ugSim(team, themeKey, start, n, job) {
    const ids = team.map((m) => `${m.uid}:${m.id}:${m.level}:${m.rank || 0}`);
    const key = `${(job.exact ? ids : ids.sort()).join(',')}|${themeKey}|${start}|${n}`, memo = (job.memo ||= new Map());
    if (memo.has(key)) return memo.get(key);
    const rest = Date.now() - ugInputAt < UG_BUSY ? Math.min(UG_REST, job.last || 0) : 0;
    if (rest) await new Promise((resolve) => setTimeout(resolve, rest));
    await ugTask();
    if (job.stop) throw new Error('stopped');
    const at = Date.now();
    let r = null;
    try { r = await NS.Underground.simulate(team, NS.Underground.themeOf(themeKey), start, n); } catch {}
    job.last = Date.now() - at;
    job.done++;
    const floors = Math.max(0, Math.floor(+r?.floors || 0)), out = job.exact ? ugRun(r, floors, start) : floors;
    memo.set(key, out);
    return out;
  }
  const ugMean = (list) => list.reduce((sum, v) => sum + v, 0) / Math.max(1, list.length);
  function ugThrees(list) {
    const out = [];
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) for (let c = b + 1; c < list.length; c++) out.push([list[a], list[b], list[c]]);
    return out;
  }
  // A three in each order it can go in, the given one first
  const ugOrders = (list) => (list.length < 2 ? [list] : list.flatMap((m, i) => ugOrders([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [m, ...rest])));
  // A three the game's team picker lets go together, as Game.holdsOne has it: no two of one Pokémon (a shiny one and a
  // plain one of a kind count apart) and no pair it keeps apart (Reshiram with Kyurem or White Kyurem, Zekrom with
  // Kyurem or Black Kyurem)
  const ugCanGo = (ps) => ps.every((p, i) => !NS.Game.holdsOne(ps.slice(0, i).map((q) => q.mon.uid), p.mon));
  async function ugTunnel(th, pool, starts, nums, job) {
    const exact = !!job.exact, score = (p) => p.power * p.fit[th], power = (p) => p.power;
    // On a known seed a three goes strongest first, as Apply puts it in, and counts by what its run brings
    const lead = (ps) => (exact ? [...ps].sort((a, b) => b.power - a.power || (a.mon.uid < b.mon.uid ? -1 : 1)) : ps).map((p) => p.mon);
    // Each three's floors by sample run, by its uids; and the threes searches found, which later searches start from
    const played = new Map(), found = [];
    const three = (ps) => {
      const key = ps.map((p) => p.mon.uid).sort().join('|');
      if (!played.has(key)) played.set(key, { ps, by: new Map() });
      return played.get(key);
    };
    const on = async (x, n) => { if (!x.by.has(n)) { const r = await ugSim(lead(x.ps), th, 1, n, job); x.by.set(n, exact ? r.value : r); } return x.by.get(n); };
    const mean = (x, ns) => ugMean(ns.map((n) => x.by.get(n)));
    // Of some threes, the UG_KEEP deepest on the first of some sample runs, played on the others too: the deepest on
    // average, of two as deep the deeper on the first
    const deepest = async (list, ns) => {
      const few = [...new Set(list)];
      for (const x of few) await on(x, ns[0]);
      few.sort((a, b) => b.by.get(ns[0]) - a.by.get(ns[0])).splice(UG_KEEP);
      for (const x of few) for (const n of ns.slice(1)) await on(x, n);
      return few.sort((a, b) => mean(b, ns) - mean(a, ns) || b.by.get(ns[0]) - a.by.get(ns[0]))[0] || null;
    };
    // The three going deepest on the sample runs among the Pokémon a set of uids leaves
    const look = nums.slice(0, UG_NUMS);
    const pick = async (taken, ns = look) => {
      const free = pool.filter((p) => !taken.has(p.mon.uid)), top = (list, f) => [...list].sort((a, b) => f(b) - f(a)).slice(0, UG_CANDS);
      const floor = UG_FLOOR * Math.max(0, ...free.map(power)), sum = (f) => (ps) => ps.reduce((s, p) => s + f(p), 0);
      const cands = ugField([...new Set([...top(free, power), ...top(free.filter((p) => p.power >= floor), score)])]);
      // It starts from the threes found before and those already played on the first sample run that these Pokémon
      // make, and the UG_SEEDS new threes of the candidates strongest by either measure
      const seeds = [...new Set([...found, ...played.values()])].filter((x) => x.ps.every((p) => !taken.has(p.mon.uid)) && (found.includes(x) || x.by.has(ns[0])));
      const seen = new Set(seeds), all = ugThrees(cands).filter(ugCanGo);
      const byScore = [...all].sort((a, b) => sum(score)(b) - sum(score)(a)), byPower = [...all].sort((a, b) => sum(power)(b) - sum(power)(a));
      for (let i = 0, fresh = 0; fresh < UG_SEEDS && i < all.length; i++) {
        for (const ps of [byScore[i], byPower[i]]) {
          const x = fresh < UG_SEEDS && three(ps);
          if (x && !seen.has(x)) { seen.add(x); seeds.push(x); fresh++; }
        }
      }
      let cur = await deepest(seeds, ns);
      // Then each place of the deepest takes each other candidate
      for (let r = 0; cur && r < (exact ? UG_XROUNDS : UG_ROUNDS); r++) {
        const next = [];
        for (let i = 0; i < 3; i++) for (const p of cands) {
          if (cur.ps.includes(p)) continue;
          const ps = cur.ps.map((q, j) => (j === i ? p : q));
          if (ugCanGo(ps)) next.push(three(ps));
        }
        const won = await deepest(next, ns);
        if (!won || mean(won, ns) <= mean(cur, ns) * (exact ? 1 : 1 + UG_STEP)) break;
        cur = won;
      }
      // Then the UG_FINAL deepest threes of the Pokémon free on as many sample runs again, and the deeper half of them
      // on as many more
      const close = [...played.values()].filter((x) => x.ps.every((p) => !taken.has(p.mon.uid)) && ns.every((n) => x.by.has(n)))
        .sort((a, b) => mean(b, ns) - mean(a, ns)).slice(0, UG_FINAL);
      const more = nums.slice(0, 2 * UG_NUMS), most = nums.slice(0, 3 * UG_NUMS);
      for (const x of close) for (const n of more) await on(x, n);
      const last = close.sort((a, b) => mean(b, more) - mean(a, more) || mean(b, ns) - mean(a, ns)).slice(0, UG_FINAL / 2);
      for (const x of last) for (const n of most) await on(x, n);
      if (last.length) cur = last.sort((a, b) => mean(b, most) - mean(a, most) || mean(b, more) - mean(a, more))[0];
      if (cur && !found.includes(cur)) found.push(cur);
      // With the runs it was played on, the first ones: its start floor plays the rest
      return cur && { ps: [...cur.ps].sort((a, b) => b.power - a.power), at: nums.filter((n) => cur.by.has(n)).map((n) => cur.by.get(n)) };
    };
    // A three found, from the start floor you have opened bringing the most on average on the search's runs, then
    // played from there on all of them: each deeper start on the first run, the UG_TRY bringing the most there on the
    // search's others too
    const team = async (x) => {
      const mons = x.ps.map((p) => p.mon), gain = (s, at) => {
        const all = at.map((r) => ugGain(s, r)), mean = (k) => ugMean(all.map((g) => g[k]));
        return { legend: mean('legend'), geodes: mean('geodes'), floors: mean('floors') };
      };
      let best = { start: 1, at: x.at.slice(0, UG_NUMS) };
      best.gain = gain(1, best.at);
      const tried = [];
      for (const s of starts.slice(1)) {
        const r = await ugSim(mons, th, s, look[0], job);
        if (r < s) break;   // it falls on the floor it starts on: deeper starts are no better
        tried.push({ start: s, at: [r], gain: gain(s, [r]) });
      }
      tried.sort((a, b) => ugValue(b.gain) - ugValue(a.gain));
      for (const c of tried.slice(0, UG_TRY)) {
        for (const n of look.slice(1)) c.at.push(await ugSim(mons, th, c.start, n, job));
        c.gain = gain(c.start, c.at);
        if (ugValue(c.gain) > ugValue(best.gain)) best = c;
      }
      const at = best.start === 1 ? [...x.at] : [...best.at];
      for (const n of nums.slice(at.length)) at.push(await ugSim(mons, th, best.start, n, job));
      return { mons, start: best.start, nums, at, floors: Math.round(ugMean(at)), value: ugValue(gain(best.start, at)) };
    };
    // On a known seed: the three from each start floor you have opened, while it gets past the floor it starts on, then
    // in each other order from the best of those; the run bringing the most (ugRun) is the team's, in its order
    const teamExact = async (x) => {
      const n = nums[0], first = lead(x.ps);
      let best = null;
      const play = async (mons, s) => { const r = await ugSim(mons, th, s, n, job); if (!best || r.value > best.r.value) best = { mons, start: s, r }; return r; };
      for (const s of starts) {
        const r = await play(first, s);
        if (s > 1 && r.floors < s) break;   // it falls on the floor it starts on: deeper starts are no better
      }
      for (const mons of ugOrders(first).slice(1)) await play(mons, best.start);
      return { mons: best.mons, start: best.start, nums: [n], at: [best.r.floors], floors: best.r.floors, value: best.r.value, sum: best.r.sum };
    };
    const settle = exact ? teamExact : team;
    // Its top: of two searches, the second among the Pokémon the first leaves, the three bringing more (ugValue). The
    // first plays its threes on UG_NUMS runs at first, so it may pass over one that brings more on all the sample runs.
    const first = await pick(new Set()), second = first && await pick(new Set(first.ps.map((p) => p.mon.uid)));
    const tops = [];
    for (const x of [first, second].filter(Boolean)) tops.push(await settle(x));
    tops.sort((a, b) => b.value - a.value);
    // With the search itself and the start floor's pick, for the plan's searches among the Pokémon other bays leave
    return { top: tops[0] || null, pick, team: settle };
  }
  // The tunnels the plan's bays go to (ugPlanned), then what to send. A tunnel's search stands alone (its own threes,
  // its own floors in the memo), so the order changes nothing found. On known seeds each bay's search is its own: its
  // tunnel on the number it leaves with, the k-th in the plan's order on S.under.n + k.
  async function ugFindTeams(st, job) {
    const pool = ugPool(st), starts = ugStarts(st), seeded = ugSeeded(), n0 = ugSeedNext(st);
    const out = { day: st.day, ids: st.slots.map(ugSlotId).filter(Boolean), pool: pool.length, plan: null, n: seeded ? n0 : null };
    if (pool.length < 3) return out;
    const bays = ugPlanned(st).map((b, k) => ({ bay: b.bay, th: b.next, seed: seeded ? n0 + k : null, key: seeded ? `${b.next}|${n0 + k}` : b.next }));
    // The simulations, about, for the progress bar: two searches for each tunnel (each bay on known seeds), then the
    // plan's as if one bay kept its tunnel's top (ugPlanBays)
    const keys = [...new Set(bays.map((b) => b.key))], one = seeded ? ugOneX(starts) : ugOne(starts), seeds = ugSeeds(st.day);
    job.total = (2 * keys.length + ugPlanFinds(Math.max(0, bays.length - 1))) * one;
    job.exact = seeded;
    job.memo = seeded ? new Map() : ugMemoOf(st.day);
    const searches = new Map();
    for (const key of keys) {
      const from = job.done, b = bays.find((x) => x.key === key);
      searches.set(key, await ugTunnel(b.th, pool, starts, seeded ? [b.seed] : seeds, job));
      job.done = Math.max(job.done, from + 2 * one);
    }
    out.plan = await ugPlanBays(bays, searches, job, one);
    return out;
  }
  async function ugFind() {
    const st = ugState();
    if (ugJob || !st || !st.left) return;
    const job = ugJob = { done: 0, total: 1, stop: false };
    // The progress bar drawn twice a second while the Underground tab shows
    const beat = setInterval(() => { if (tab === 'mine') render(); }, 500);
    try { ugBest = await ugFindTeams(st, job); } catch { if (!job.stop) ugBest = { day: st.day, plan: null, failed: true }; }
    finally { clearInterval(beat); ugJob = null; render(true); }
  }
  // ---- What to send: a team for each bay's known tunnel ----
  // Each bay free now sends now, each bay out sends once back, and the runs after go as bays come back, to tunnels drawn
  // as they leave. So the plan takes the bays whose next tunnel is known in that order (of the bays out, the first back
  // first), UG_HOLD at most and no more than the runs left today, and gives each a three, no Pokémon going twice. While
  // the server seeds expeditions none is known before it leaves, so no run is worth more than another and no bay waits;
  // on known seeds that order is the one they leave in, each on its number (ugFindTeams).
  const UG_HOLD = 6, UG_TURNS = 2;
  function ugPlanned(st) {
    const out = (b) => (b.slot && !b.prog?.done ? +b.slot.end || 0 : 0);
    return ugBays(st).filter((b) => b.next).sort((a, b) => out(a) - out(b) || a.bay - b.bay).slice(0, Math.min(st.left, UG_HOLD));
  }
  // The searches the plan takes when n bays choose among the Pokémon the others leave: one for each choosing first,
  // then the rest of each of the UG_TURNS turns
  function ugPlanFinds(n) { return n + Math.min(UG_TURNS, n) * Math.max(0, n - 1); }
  async function ugPlanBays(plan, searches, job, one) {
    const bays = plan.map((b) => ({ ...b, top: searches.get(b.key)?.top || null }));
    if (!bays.length) return null;
    // A bay sends its tunnel's team (the three going deepest there of all) when it can: of the bays whose teams can go
    // together, those bringing the most in all by what each brings (ugValue; of two alike, those first in the order)
    const used = new Set(), keep = [];
    let best = null;
    const walk = (i, sum) => {
      if (i === bays.length) { if (!best || sum > best.sum + 0.5) best = { sum, keep: [...keep] }; return; }
      const uids = bays[i].top?.mons.map((m) => m.uid) || [];
      if (uids.length && !uids.some((u) => used.has(u))) {
        uids.forEach((u) => used.add(u)); keep.push(i);
        walk(i + 1, sum + bays[i].top.value);
        keep.pop(); uids.forEach((u) => used.delete(u));
      }
      walk(i + 1, sum);
    };
    walk(0, 0);
    // The others send the three going deepest in their tunnels of the Pokémon the rest leave, from the start floor
    // bringing the most. They choose in turn, and the first to choose gets the strongest left: the UG_TURNS bringing the
    // most choosing first (the others keeping their teams) each lead a turn, the rest after in the order above, and the
    // turn bringing the most in all is sent (of two alike, the first). The one bringing the most choosing first did not
    // always lead the best turn of all, one of those two did on every plan tried, and each turn costs a search for each
    // bay. A tunnel is searched once with the same Pokémon taken.
    const kept = new Map(best.keep.map((i) => [i, bays[i].top])), redo = bays.map((b, i) => i).filter((i) => !kept.has(i));
    const found = new Map();
    let left = ugPlanFinds(redo.length);
    const find = (i, by) => {
      const key = bays[i].key, taken = new Set([...by].flatMap(([j, t]) => (j === i || !t ? [] : t.mons.map((m) => m.uid))));
      const id = `${key}|${[...taken].sort().join(',')}`;
      if (!found.has(id)) {
        job.total = job.done + left-- * one;
        found.set(id, (async () => { const s = searches.get(key), got = await s?.pick(taken); return got ? s.team(got) : null; })());
      }
      return found.get(id);
    };
    const lead = new Map();
    for (const i of redo) lead.set(i, (await find(i, kept))?.value ?? -Infinity);
    let sent = null;
    for (const h of [...redo].sort((a, b) => lead.get(b) - lead.get(a) || a - b).slice(0, UG_TURNS)) {
      const by = new Map(kept);
      for (const i of [h, ...redo.filter((j) => j !== h)]) by.set(i, await find(i, by));
      const sum = redo.reduce((s, i) => s + (by.get(i)?.value || 0), 0);
      if (!sent || sum > sent.sum) sent = { sum, by };
    }
    const chosen = sent?.by || kept;
    // Free bays first, then those out in the order they come back; k 0: the bay keeps its tunnel's team
    return { steps: bays.map((b, i) => {
      const team = chosen.get(i);
      return { bay: b.bay, th: b.th, k: kept.has(i) ? 0 : null, mons: team?.mons || null, start: team?.start || 1, floors: team?.floors || 0, at: team?.at || [], seed: b.seed, sum: team?.sum || null };
    }) };
  }
  // The plan's bays still to send, at most as many as the runs left today. A bay leaves the plan once it has gone since
  // the plan was worked out (it holds an expedition it did not hold then, or its next tunnel is not the one planned);
  // since says an expedition has left since, and so a bay has drawn a tunnel the plan does not know. On known seeds the
  // steps left keep the numbers they were worked out on while the expeditions leave in the plan's order; one leaving out
  // of it moves them (moved), and so the runs of all those after it.
  function ugLive(st) {
    const out = { steps: [], by: new Map(), more: 0, since: false, moved: false }, plan = ugBest?.plan;
    if (!plan || ugBest.day !== st.day) return out;
    const had = new Set(ugBest.ids || []), next = new Map(ugBays(st).map((b) => [b.bay, b.next]));
    out.since = st.slots.some((s) => !had.has(ugSlotId(s)));
    const gone = (x) => next.get(x.bay) !== x.th || st.slots.some((s) => s.bay === x.bay && !had.has(ugSlotId(s)));
    for (const x of plan.steps) {
      if (out.steps.length >= st.left || gone(x)) continue;
      out.steps.push(x);
      out.by.set(x.bay, x);
    }
    out.more = Math.max(0, st.left - out.steps.length);
    if (ugBest.n != null) { const n = ugSeedNext(st); out.moved = out.steps.some((x, i) => x.seed !== n + i); }
    return out;
  }
  // The plan's bays still to send, by bay
  const ugPlanOf = (st) => ugLive(st).by;
  // Whether a bay's three can still go together: in the PC, not gone today or on a Candy Factory run (wait: once it
  // ends), allowed in Sinnoh, kept apart by nothing (any three the plan leaves always can)
  function ugStepOk(st, x, wait = false) {
    if (!x.mons) return true;
    const G = NS.Game, candy = wait ? new Set() : ugCandy(), mons = x.mons.map((m) => G.getMon(m.uid));
    const allowed = (m) => { try { return G.can(m, 'region', 'sinnoh') == null; } catch { return false; } };
    return !mons.some((m) => !m || st.used[m.uid] || candy.has(m.uid) || !allowed(m)) && ugCanGo(mons.map((mon) => ({ mon })));
  }
  // The plan's bays that send now: each free now (or back) whose three can still go, whatever the others do
  const ugGoNow = (st, bays, live) => live.steps.filter((x) => { const b = bays.find((y) => y.bay === x.bay); return !!b && !(b.slot && !b.prog?.done) && ugStepOk(st, x); });
  // ---- Apply: a bay's planned team put in it, as the Underground screen's team picker does; never sent ----
  // A bay's team lives in the save (S.eventTeams['under:<bay>']), a Pokémon in one bay's team at most. Only Apply goes
  // through Game.eventTeam, which makes the team in the save when missing; anything shown reads S.eventTeams. Its start
  // floor lives in that screen, which reads pc-ug-from as the game loads and keeps it in hand: so it is picked through
  // the screen's own start-floor picker, at once while the screen is on the page, else once it is (ugFromSync).
  const ugTeamKey = (bay) => `under:${bay}`;
  // A bay's team as the save holds it, read only
  const ugTeamOf = (bay) => { const team = NS.Game.S.eventTeams?.[ugTeamKey(bay)]; return Array.isArray(team) ? team : []; };
  // The start floor the game sends a bay from: the screen's pick for it, as saved, while still open to you
  function ugFromOf(st, bay) {
    let from = 1;
    try { from = +JSON.parse(localStorage.getItem('pc-ug-from'))?.[bay] || 1; } catch {}
    return ugStarts(st).includes(from) ? from : 1;
  }
  // Whether a bay's team is a step's three: in any order, or on a known seed in its own (who leads each fight)
  function ugHolds(x) {
    const team = ugTeamOf(x.bay);
    return team.length === x.mons.length && (x.seed != null ? x.mons.every((m, i) => team[i] === m.uid) : x.mons.every((m) => team.includes(m.uid)));
  }
  // Start floors Apply could not pick yet, by bay (the Underground screen was not on the page): each is picked once, as
  // the screen shows, so a floor picked there after stays
  const ugFromWant = new Map();
  // Picks a bay's start floor through the screen's own picker, which saves it and draws the screen again (a floor it
  // does not offer is left); false while the screen is not on the page
  function ugPickFrom(st, bay, start) {
    const pick = document.querySelector(`#ug-root select[data-ug-from="${bay}"]`);
    if (!pick) return false;
    if (ugFromOf(st, bay) !== start && [...pick.options].some((o) => +o.value === start)) {
      pick.value = String(start);
      pick.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return true;
  }
  // Puts a bay's planned team in it when the bay is free or back and its three can still go together
  function ugApply(bay) {
    const G = NS.Game, st = ugState(), x = st && ugLive(st).by.get(bay);
    const b = x?.mons && ugBays(st).find((y) => y.bay === x.bay);
    if (!b || (b.slot && !b.prog?.done) || !ugStepOk(st, x)) return false;
    const uids = x.mons.map((m) => m.uid);
    for (const y of ugBays(st)) {
      const team = y.bay === x.bay ? null : G.S.eventTeams?.[ugTeamKey(y.bay)];
      if (Array.isArray(team)) for (let i = team.length - 1; i >= 0; i--) if (uids.includes(team[i])) team.splice(i, 1);
    }
    const team = G.eventTeam(ugTeamKey(x.bay));
    team.splice(0, team.length, ...uids);
    G.save();
    // Its start floor: now on the Underground screen, else once that is on the page
    ugFromWant.delete(x.bay);
    if (!ugPickFrom(st, x.bay, x.start) && ugFromOf(st, x.bay) !== x.start) ugFromWant.set(x.bay, x.start);
    try { NS.App.refresh(); } catch {}
    return true;
  }
  // Each start floor Apply left to pick, as the Underground screen shows (on each look); dropped once its bay is out,
  // holds another team or is planned from another floor
  function ugFromSync() {
    if (!ugFromWant.size) return;
    const st = ugState(), live = st && ugLive(st);
    for (const [bay, start] of [...ugFromWant]) {
      const x = live?.by.get(bay), b = x?.mons && ugBays(st).find((y) => y.bay === bay);
      if (!b || (b.slot && !b.prog?.done) || x.start !== start || !ugHolds(x) || ugPickFrom(st, bay, start)) ugFromWant.delete(bay);
    }
  }
  // ---- A free bay's team as it stands, leaving next (known seeds) ----
  // The run the team in a free bay's picker makes as the next expedition to leave, from the start floor picked for it:
  // played in the background once for what sets it (the three in their order, their levels and ranks, the tunnel, the
  // start floor, the number), one at a time, and drawn once known. null while it is worked out or cannot go.
  const ugNextRuns = new Map();
  let ugNextBusy = false;
  function ugNextRun(st, b) {
    if (!ugSeeded() || b.slot || !b.next) return null;
    const uids = ugTeamOf(b.bay), mons = uids.map((u) => NS.Game.getMon(u));
    if (uids.length !== (+st.C.TEAM || 3) || mons.some((m) => !m) || !ugStepOk(st, { mons })) return null;
    const from = ugFromOf(st, b.bay), n = ugSeedNext(st);
    const key = `${mons.map((m) => `${m.uid}:${m.id}:${m.level}:${m.rank || 0}`).join(',')}|${b.next}|${from}|${n}|${st.day}`;
    if (ugNextRuns.has(key) || ugNextBusy) return ugNextRuns.get(key) || null;
    ugNextBusy = true;
    ugNextRuns.set(key, null);
    (async () => {
      let run = null;
      try {
        await ugTask();
        const r = await NS.Underground.simulate(mons, NS.Underground.themeOf(b.next), from, n);
        run = { ...ugRun(r, Math.max(0, Math.floor(+r?.floors || 0)), from), start: from };
      } catch {}
      if (ugNextRuns.size > 30) ugNextRuns.clear();
      ugNextRuns.set(key, run);
      ugNextBusy = false;
      if (tab === 'mine') render();
    })();
    return null;
  }
  // ---- Mining record: every expedition by the game day it left on, and each team's deepest ----
  // An expedition counts once it is over (back, or recalled), by its id, with the floors the game credits it as it is
  // collected (ugSettled). It is kept as a run under the game day it left on (Underground.dayKey: days turn at midnight
  // Paris time, as the day's expeditions do) with its Pokémon (each with the rank it went at), floors, tunnel, start
  // floor and time, the last UG_LOG_RUNS of them; and its Pokémon as a team (by their uids, in any order, for this
  // trainer) keep that team's deepest floor, with the tunnel, start floor and day of that run, and how many times the
  // team went. Collecting takes it out of its bay, so it is read on each look and once more just before the game's
  // Collect button acts. A record from before runs were kept starts them from each team's deepest run; one from before
  // ranks were kept has none (0).
  const UG_LOG_TEAMS = 40, UG_LOG_SEEN = 50, UG_LOG_RUNS = 300;
  // The game day of a time, '' while the game cannot tell
  const ugDayOf = (ms) => { try { const d = NS.Underground.dayKey(ms); return typeof d === 'string' ? d : ''; } catch { return ''; } };
  function ugLogOf(v) {
    const ok = !!v && typeof v === 'object' && Array.isArray(v.teams) && Array.isArray(v.seen), int = (x, min) => Number.isInteger(x) && x >= min;
    const str = (x) => (typeof x === 'string' ? x : ''), monsOk = (ms) => Array.isArray(ms) && ms.length > 0 && ms.every((m) => m && int(m.id, 1));
    const mons = (ms) => ms.slice(0, 3).map((m) => ({ id: m.id, s: m.s === true, r: int(m.r, 0) ? m.r : 0 })), from = (x) => (int(x, 1) ? x : 1), at = (x) => (Number.isFinite(x) ? x : 0);
    // The geodes a run brought, by tier as UG_GEODES counts them; none kept for a run recorded before they were
    const geodes = (g) => (Array.isArray(g) && g.length === UG_GEODES.length && g.every((n) => int(n, 0)) ? [...g] : null);
    const teams = ok ? v.teams.filter((e) => e && typeof e.k === 'string' && monsOk(e.mons) && int(e.best, 0) && int(e.runs, 1)) : [];
    const out = {
      teams: teams.slice(0, UG_LOG_TEAMS).map((e) => ({ k: e.k, who: str(e.who), mons: mons(e.mons), best: e.best, runs: e.runs, th: str(e.th), from: from(e.from), at: at(e.at) })),
      seen: ok ? v.seen.filter((x) => typeof x === 'string').slice(-UG_LOG_SEEN) : [],
    };
    // A run read before the game is up may have no day yet: ugLogDays asks again
    const runs = !ok ? [] : Array.isArray(v.runs) ? v.runs.filter((r) => r && typeof r.k === 'string' && monsOk(r.mons) && int(r.floors, 0))
      : out.teams.filter((e) => e.at > 0).sort((a, b) => a.at - b.at).map((e) => ({ d: ugDayOf(e.at), who: e.who, k: e.k, mons: e.mons, floors: e.best, th: e.th, from: e.from, at: e.at }));
    out.runs = runs.slice(-UG_LOG_RUNS).map((r) => ({ d: str(r.d), who: str(r.who), k: r.k, mons: mons(r.mons), floors: r.floors, th: str(r.th), from: from(r.from), at: at(r.at), g: geodes(r.g) }));
    return out;
  }
  let ugLog = ugLogOf(store.get('ugLog', null)), ugLogAt = null;
  // A trainer's runs by the game day they left on, the latest day first, each day's deepest first
  function ugLogDays(who) {
    const by = new Map();
    for (const r of ugLog.runs) {
      const d = r.who === who && (r.d || ugDayOf(r.at));
      if (d) by.set(d, [...(by.get(d) || []), r]);
    }
    return [...by].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([d, runs]) => ({ d, runs: runs.sort((a, b) => b.floors - a.floors || a.at - b.at) }));
  }
  const ugSlotId = (s) => (s && (typeof s.id === 'string' || typeof s.id === 'number') ? String(s.id) : null);
  // How deep an expedition's result goes as Underground.collect checks it: its floors, within FLOORS and the floors it
  // has times for, cut at the first floor from its start one reached sooner after the one before than a wall allows
  function ugTop(s) {
    const C = UGC(), r = s.res, at = Array.isArray(r.at) ? r.at : [], from = Math.max(1, s.from || 1);
    const gap = Math.floor(C.FLOOR_EXTRA + (NS.Underground.wallMs(0, from) / C.WALL_SLOW[0]) * Math.min(...C.WALL_SLOW) / C.STEP_MS);
    let top = Math.max(0, Math.min(Math.floor(+r.floors || 0), C.FLOORS, at.length));
    for (let f = from; f <= top; f++) if (!(at[f - 1] - (f > from ? at[f - 2] : 0) >= gap)) { top = f - 1; break; }
    return top;
  }
  // The floors the game credits an expedition with as it is collected: those reached by the time it was back or
  // recalled (Underground.progress), within its checked result (ugTop). null while it is under way, for a void result
  // (the game hands the day's expedition back) and when one of its Pokémon is in the PC already (collecting gives
  // nothing then).
  function ugSettled(s) {
    const r = s?.res;
    if (!r || !Array.isArray(s.mons) || (!r.floors && r.steps > 2e5)) return null;
    const p = NS.Underground.progress(s);
    if (!p?.done || s.mons.some((m) => NS.Game.getMon(m?.uid))) return null;
    const floors = Math.min(p.floor, ugTop(s));
    return Number.isInteger(floors) && floors >= 0 ? floors : null;
  }
  // The fossils' next shiny. An expedition's fossils are revived as it is collected, in the order of its floors, each
  // taking the next number of the save's fossil count (Game.nextFossil, which counts as it reads: S.fossilN from 0).
  // fixedRoll('fossil', n) under the shiny rate of the fossil's region (Game.shinyRate: doubled once that region's
  // Pokédex is complete; no berry counts) makes it shiny, so which revival from now is the next shiny is known: for
  // each rate among the regions whose fossils can come (the loot pool's and those of the expeditions out), the highest
  // first. What the expeditions out bring back comes first, in the order they are collected: all the floors they get
  // to, those the game credits once back (none when collecting gives nothing: ugSettled).
  const FOSSIL_SCAN = 50000, fossilCache = new Map();
  function fossilShiny(st) {
    const G = NS.Game;
    if (typeof G.fixedRoll !== 'function') return null;
    const out = st.slots.flatMap((s) => {
      if (!s.res || !Array.isArray(s.res.loot)) return [];
      let floors = 0;
      try { floors = NS.Underground.progress(s)?.done ? ugSettled(s) ?? 0 : ugTop(s); } catch {}
      return s.res.loot.slice(0, floors).flat().filter((x) => x?.k === 'fossil');
    });
    let pool = [];
    try { pool = ugLootPool().items.filter((x) => x.kind === 'fossil').flatMap((x) => x.of); } catch {}
    const byRate = new Map();
    for (const reg of new Set([...pool, ...out].map((x) => x.reg))) { const r = shinyBase(reg); if (r > 0) byRate.set(r, [...(byRate.get(r) || []), reg]); }
    const n = Number.isFinite(G.S.fossilN) ? G.S.fossilN : 0, who = trainerKey();
    const groups = [...byRate].sort((a, b) => b[0] - a[0]).map(([rate, regs]) => {
      const key = `${who}|${n}|${rate}`;
      if (!fossilCache.has(key)) {
        let k = null;
        try { for (let i = 0; i < FOSSIL_SCAN; i++) if (G.fixedRoll('fossil', n + i) < rate) { k = i + 1; break; } } catch {}
        if (fossilCache.size > 30) fossilCache.clear();
        fossilCache.set(key, k);
      }
      return { rate, regs, k: fossilCache.get(key) };
    }).filter((x) => x.k);
    return groups.length ? { n, out: out.length, groups } : null;
  }
  // The geodes an expedition pays out as collecting it does (Underground.collect): those of the floors it is credited
  // with, and each plate of a kind you have already as a geode of its tier; Mega ones only while Mega Evolution is open
  function ugGeodesOf(s, floors) {
    const G = NS.Game, U = G.S.under || {}, sum = ugTally(Array.isArray(s.res?.loot) ? s.res.loot : [], floors), g = [...sum.geodes];
    for (const p of sum.plates) if (U.plates?.[p.type] || G.owns(NS.FORMS?.plateForm(p.type))) g[p.t]++;
    if (!ugMegaOpen()) g[4] = 0;
    return g;
  }
  function ugRecord() {
    const slots = NS?.Game?.S?.under?.slots;
    if (!Array.isArray(slots)) return;
    const over = [];
    for (const s of slots) {
      const id = ugSlotId(s);
      if (!id || ugLog.seen.includes(id)) continue;
      let floors = null;
      try { floors = ugSettled(s); } catch {}
      if (floors != null) over.push({ s, id, floors });
    }
    if (!over.length) return;
    ugLog = ugLogOf(store.get('ugLog', null));   // another tab may have written it since
    const who = trainerKey();
    let changed = false;
    for (const { s, id, floors } of over) {
      const mons = s.mons.filter((m) => m && m.uid != null && Number.isInteger(m.id) && m.id > 0).slice(0, 3);
      if (ugLog.seen.includes(id) || !mons.length) continue;
      const k = mons.map((m) => String(m.uid)).sort().join('|');
      let e = ugLog.teams.find((x) => x.k === k && x.who === who);
      if (!e) ugLog.teams.push((e = { k, who, mons: [], best: -1, runs: 0, th: '', from: 1, at: 0 }));
      e.mons = mons.map((m) => ({ id: m.id, s: !!m.shiny, r: +NS.Game.rankOf?.(m) || 0 }));
      e.runs++;
      const run = { th: typeof s.theme === 'string' ? s.theme : '', from: Math.max(1, Math.floor(+s.from || 1)), at: Number.isFinite(+s.start) && +s.start > 0 ? +s.start : 0 };
      if (floors > e.best) Object.assign(e, { best: floors, ...run });
      let g = null;
      try { g = ugGeodesOf(s, floors); } catch {}
      ugLog.runs.push({ d: ugDayOf(run.at || undefined), who, k, mons: e.mons, floors, ...run, g });
      ugLog.seen.push(id);
      changed = true;
    }
    if (!changed) return;
    ugLog.teams.sort((a, b) => b.best - a.best);
    ugLog = { teams: ugLog.teams.slice(0, UG_LOG_TEAMS), seen: ugLog.seen.slice(-UG_LOG_SEEN), runs: ugLog.runs.slice(-UG_LOG_RUNS) };
    store.set('ugLog', ugLog);
  }

  // ---------- Battles (game v0.6.1): the chance to win a fight, and the best team in the box for it ----------
  // A fight is played by the game's own battle engine on a copy of the save, as the game's Underground planner plays
  // expeditions (Game.sandbox: the game's save does nothing in there, and the real save stays as it was). Each run seeds
  // the game's dice, so on the same run two teams meet the same rolls and the better one shows in fewer runs.
  // A team is weighed on BT_SCREEN runs; the BT_KEEP best of a round go on BT_CONFIRM runs more, and a team takes over
  // only when it does better there (btTop). The swaps take the BT_CANDS strongest by the game's matchup reckoning and
  // the BT_CANDS strongest by stats (btCands), up to BT_ROUNDS times, none begun past BT_CAP however slow the fights.
  // BT_MS is the time the other searches take.
  const BT_SCREEN = 4, BT_CONFIRM = 24, BT_KEEP = 3, BT_CANDS = 10, BT_ROUNDS = 4, BT_CAP = 30000, BT_FINAL = 60, BT_MS = 15000;
  // A best winning every run of a search plays BT_PROBE runs more, from run BT_PROBE_AT on (apart from the others), and
  // the swaps are screened on BT_HARD at most of the runs it loses (btSearch)
  const BT_PROBE_AT = 200, BT_PROBE = 60, BT_HARD = 4;
  const btSeq = (from, n) => Array.from({ length: n }, (_, k) => from + k);
  // A Candy Factory run goes on until the team falls, so fewer of them and fewer candidates; its floors count out of BT_TOP
  const BT_CANDY_SCREEN = 3, BT_CANDY_CONFIRM = 6, BT_CANDY_CANDS = 4, BT_CANDY_FINAL = 12, BT_TOP = 1000;
  // A Battle Tower run also goes on until no Pokémon is left: as many as the time allows, at least BT_TOWER_MIN and at
  // most BT_TOWER_RUNS, for a fresh run and as many again for the run under way
  const BT_TOWER_MIN = 4, BT_TOWER_RUNS = 30;
  // Of two teams winning as often, the one winning in this share of the other's game time or less counts as faster:
  // each loop of a raid throws one ball, and a fight the queue plays again and again gives more wins an hour with it
  const BT_FASTER = 0.97;
  // Fights played again and again: a chapter's Mega Raid, for its stone's wins, a legend zone, replayed by the queue
  // until the catch, and Arceus's capture fight, each win a Ball at the game's rate. Their search goes on past a team
  // winning every run, within its cap, for one as sure and faster.
  const btFarmed = (f) => f.kind === 'mch' || f.kind === 'zone' || f.kind === 'wbz';
  // The steps a team's won runs took on average (btTrial); Infinity with none won
  const btWonSteps = (rs) => { const won = rs.filter((r) => r.win && r.steps > 0); return won.length ? won.reduce((s, r) => s + r.steps, 0) / won.length : Infinity; };
  // A run of these steps in seconds of the game's time at the speed set: each step one action, ACTION_MS at the pace of
  // the speed (the game's own reckoning: SPEED_PACE, else the speed; one not offered counts as the fastest offered below
  // it). NaN without the game's numbers.
  function btRunSecs(steps) {
    const C = NS.CONFIG, ms = +C?.ACTION_MS, set = Math.max(1, +ADV()?.speed || 1), speeds = C?.SPEEDS || [1];
    const sp = speeds.includes(set) ? set : Math.max(1, ...speeds.filter((x) => x <= set));
    return ms > 0 ? (steps * ms) / (C.SPEED_PACE?.[sp] ?? sp) / 1000 : NaN;
  }
  const BT_ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  // The ✦ step past Elite V, as the game numbers it when it starts it: the area's legend fought as a shiny at Elite V
  const BT_CHROMA = 6;
  // The Legendary Mega Raid's capture step, as the game numbers it (MegaRaid.nextStep; since v0.6.245 its first step,
  // until MegaRaid.capDone): the Mega fought as at Elite I, one Ball thrown on each win, Elites I to V open once caught
  const BT_MCAP = 7;
  let btRes = {}, btJob = null, btAll = null;
  // The tab picked on the Battles page: a kind of fight (the game's Event page as one: Arceus, the raids, the daily
  // modes and the Battle Tower; the Mega Raids as one) and, for legend zones and Elite legends, a region. One with no
  // fight left falls back to the first with one; one kept from an earlier version (the daily modes' or the Tower's own)
  // to the Events one (kept as 'raid').
  const BT_VIEWS = ['raid', 'zone', 'elite', 'mega', 'league', 'gym'];
  let btView = oneOf(store.get('btView', 'raid'), BT_VIEWS, 'raid'), btReg = String(store.get('btReg', '') || '');
  // Fought as the game fights a legend zone: legend zones, Elite tiers, the week's Legendary Mega Raid (tier by tier, as
  // an Elite area), the Mega Raids of the chapters and Arceus's capture fight (the game's legend zone of it, wbz); the
  // second and third as an Elite tier
  const btZone = (f) => f.kind === 'zone' || f.kind === 'elite' || f.kind === 'mraid' || f.kind === 'mch' || f.kind === 'wbz';
  const btElite = (f) => f.kind === 'elite' || f.kind === 'mraid';
  // The Elite tier the game fights at: the ✦ step is Elite V, the capture step Elite I
  const btFightTier = (f) => (f.tier === BT_CHROMA ? 5 : f.tier === BT_MCAP ? 1 : f.tier);
  // The fights the game's Event page holds, the week's Legendary Mega Raid among them
  const btHub = (f) => f.kind === 'wb' || f.kind === 'wbz' || f.kind === 'raid' || f.kind === 'mraid' || f.kind === 'bloc' || f.kind === 'candy' || f.kind === 'tower';
  const btYield = () => new Promise((resolve) => setTimeout(resolve, 0));
  // The Elite tier an area fights next: the one after the best beaten, or past Elite V the ✦ step while the game holds
  // it (its chroma stage 1, the shiny to beat, or 2, the shiny to catch: one Ball on each win); in a zone of one of a
  // legend's forms (chromaOf) only that step, at stage 2; 0 with none left
  function btTierOf(z) {
    const LZ = NS.LegendZones;
    if (z.chromaOf != null) return LZ.chromaStage?.(z.id) === 2 ? BT_CHROMA : 0;
    const tier = (LZ.eliteBest(z.id) || 0) + 1;
    if ((NS.CONFIG.ELITE?.TIERS || []).includes(tier)) return tier;
    const st = LZ.chromaStage?.(z.id);
    return st === 1 || st === 2 ? BT_CHROMA : 0;
  }
  const btTierKey = (tier, chroma) => (tier === BT_CHROMA ? `c${chroma}` : tier);
  // The fights: legend zones whose legend is still to catch, the next Elite tier of each caught legend (the ✦ step past
  // Elite V) and of each league, the chapters' Mega Raids open now, the gyms the planner lists (btGymList); then, as the
  // game's Event page lists them, Arceus, today's raids, the week's Legendary Mega Raid, the daily modes and the Battle
  // Tower.
  function btFights() {
    const LZ = NS.LegendZones, adv = ADV(), list = [];
    if (!LZ?.ZONES || !adv) return list;
    const tiers = NS.CONFIG.ELITE?.TIERS || [];
    // Asked on a copy (zoneRead), as an Elite tier's shown and open ask the zone's state too
    try {
      zoneRead(() => {
        for (const z of [...LZ.ZONES, ...(LZ.ROAM_ZONES || [])]) {
          if (z.wb) continue;
          try {
            // A legend still to catch in a region reached; an Elite tier needs the legend caught, so its region was reached
            const st = LZ.state(z), tier = btTierOf(z), chroma = tier === BT_CHROMA ? LZ.chromaStage(z.id) : 0;
            if (!z.roam && regionOpen(z.region) && (st === 'open' || st === 'closed' || st === 'sealed')) list.push({ kind: 'zone', key: `zone:${z.id}`, id: z.id, reg: z.region, foe: zoneFoe(z) ?? z.id, state: st, team: `zone:${z.id}` });
            if (tier && (z.chromaOf != null || LZ.eliteShown(z))) list.push({ kind: 'elite', key: `elite:${z.id}:${btTierKey(tier, chroma)}`, id: z.id, reg: z.region, foe: LZ.eliteFoe(z) ?? z.id, tier, chroma, shut: z.chromaOf == null && !LZ.eliteOpen(z), team: `zone:${z.id}` });
          } catch {}
        }
      });
    } catch {}
    // The week's Legendary Mega Raid while the game lets it be fought (Tuesdays, once Kalos's League is won and its
    // base Pokémon owned), at the step the game has it at (MegaRaid.nextStep: its capture step until the Mega is
    // caught, then its next tier, then its ✦), kept for its place among the Events below; and each chapter's Mega Raid
    // up now or within 24 hours in a chapter reached, with its boss as the game draws it: the ones up now first, then by
    // when they next come. Asked on a deep copy of the save's Mega records, which these modules' getters set up in the
    // save the first time and fill in below the top level.
    const MR = NS.MegaRaid, MC = NS.MegaChapters, weekly = [];
    if (MR || MC) {
      try {
        const S = NS.Game.S, copy = (v) => (v == null ? v : JSON.parse(JSON.stringify(v))), raids = [];
        NS.Game.sandbox({ ...S, mega: copy(S.mega), megaRaid: copy(S.megaRaid) }, () => {
          for (const z of MR ? LZ.MEGA_ZONES || [] : []) {
            const tier = MR.nextStep(z.id), chroma = tier === BT_CHROMA ? LZ.chromaStage(z.id) : 0;
            if (tier && MR.open(z.id)) weekly.push({ kind: 'mraid', key: `mraid:${z.id}:${MR.weekKey()}:${btTierKey(tier, chroma)}`, id: z.id, reg: z.region, foe: LZ.eliteFoe(z) ?? z.id, tier, chroma, team: `zone:${z.id}` });
          }
          for (const r of MC?.RAIDS || []) {
            const st = raidState(r.key), up = MC.active(r.key);
            if (!up && st.k !== 'now' && st.k !== 'next') continue;
            const id = MC.zoneId(r.key), z = LZ.get(id), foe = z && MC.foe(r.key);
            if (foe) raids.push({ kind: 'mch', key: `mch:${r.key}:${foe.shiny ? 's' : ''}`, id, reg: z.region, foe: foe.id, shiny: !!foe.shiny, level: foe.level, mch: r.key, ch: MC.chapterOf(r.key), trainer: r.trainer || null, up, at: up ? null : st.at ?? null, until: st.until ?? null, team: `zone:${id}` });
          }
        });
        list.push(...raids.sort((a, b) => (a.up ? 0 : 1) - (b.up ? 0 : 1) || (a.at ?? 0) - (b.at ?? 0)));
      } catch {}
    }
    for (const r of NS.STORY.REGIONS || []) {
      try {
        const tier = (LZ.leagueBest(r.key) || 0) + 1;
        if (tiers.includes(tier) && LZ.leagueOpen(r.key)) list.push({ kind: 'league', key: `league:${r.key}:${tier}`, reg: r.key, tier, team: `league:${r.key}` });
      } catch {}
    }
    list.push(...btGymList(adv));
    // Arceus while its shield can be hit, then its capture fight until caught, today's raids and the week's Legendary
    // Mega Raid
    try { const w = btWorldBoss(); if (w) list.push(w); } catch {}
    try { list.push(...btRaidDays()); } catch {}
    list.push(...weekly);
    // The Candy Factory and the Pokéblock boss once open, with today's type or boss as the game loaded it (none before
    // it has); its plays today out of those a day (dailyRuns) and the record read from the save
    try {
      const CR = NS.CandyRun, S = NS.Game.S;
      if (CR?.unlocked()) { const day = CR.today(); list.push({ kind: 'candy', key: `candy:${day?.day || ''}`, team: CR.TEAM_KEY, day, from: 1, ...dailyRuns(NS.CONFIG.CANDY_RUN, S.candy, day), best: +S.candy?.best || 0 }); }
    } catch {}
    try {
      const BB = NS.BlocBoss;
      if (BB?.unlocked()) { const day = BB.today(); list.push({ kind: 'bloc', key: `bloc:${day?.day || ''}`, team: BB.TEAM_KEY, day, ...dailyRuns(NS.CONFIG.BLOC_BOSS, NS.Game.S.bloc, day) }); }
    } catch {}
    // The Battle Tower once open (Hoenn beaten), with this week's record and the run under way read from the save as it
    // stands: the Tower's own getters would set their record up in the save
    try {
      const TW = NS.Tower, S = NS.Game.S, week = TW?.weekKey();
      if (week && typeof TW.finish === 'function' && (NS.Game.regionDone('hoenn') || S.tower?.ignoreLock)) {
        list.push({ kind: 'tower', key: `tower:${week}`, week, best: S.tower?.best?.week === week ? +S.tower.best.floor || 0 : 0, floor: S.tower?.run?.week === week ? +S.tower.run.floor || 1 : 0 });
      }
    } catch {}
    return list;
  }
  // A daily mode's plays today out of those it allows a day, from its record in the save as the game counts them
  // (CandyRun, BlocBoss): one a day, and since v0.6.24 one more for each region of its MORE whose League is won; played
  // once none is left
  function dailyRuns(cfg, rec, day) {
    let per = 1;
    for (const r of cfg?.MORE || []) { try { if (NS.Game.regionDone(r)) per++; } catch {} }
    const runs = day && rec?.played === day.day ? +(rec.runs ?? 1) || 0 : 0;
    return { runs, per, played: !!day && runs >= per };
  }
  // The fights ahead in the story: the chapter played when you replay it (beaten already), then the next BT_GYMS from
  // the furthest chapter reached, in story order and on into the next regions while they are open: each gym not beaten
  // yet (a League's members as well) and each chapter with no gym, ended by its boss (the step the game marks so, else
  // its last battle). Once the furthest chapter reached is a League's, until the League is beaten (Game.regionDone),
  // the League's fights all instead, as a defeat at any of them sends the team back to its first. A chapter is played
  // alone from its start (from), as a defeat sends the team back there; a League's member from its first member's,
  // where a defeat in a League sends it. Each with the level cap the game holds while the chapter is the one to clear,
  // as STORY.levelCap has it: the cap (STORY.capOf: an ace's level and margin) of the next chapter its region caps
  // (STORY.nextGymOf: one with a gym, or any where the region caps every chapter), at most the top level.
  const BT_GYMS = 3;
  function btGymCap(ch) {
    const ST = NS.STORY, top = NS.CONFIG.MAX_LEVEL || 100;
    try {
      const at = ST.nextGymOf(regionOfCh(ch), { ...ADV(), unlocked: ch }) ?? ch, c = ST.aceOf(at) != null ? +ST.capOf(at) : NaN;
      return Number.isFinite(c) ? Math.min(top, c) : top;
    } catch { return top; }
  }
  const btBossOf = (ch) => { const steps = (NS.STORY.CHAPTERS[ch]?.steps || []).filter((s) => s.kind === 'trainer' || s.kind === 'static'); return steps.find((s) => s.chapterBoss) || steps.at(-1) || null; };
  function btGymList(adv) {
    const CH = NS.STORY.CHAPTERS || [], here = adv.chapter | 0, top = adv.unlocked | 0, out = [], gymOf = (ch) => CH[ch]?.steps?.find((s) => s.kind === 'gym') || null;
    const league = (ch) => { try { return NS.STORY.leagueOf(ch) || null; } catch { return null; } };
    const add = (ch, next) => {
      const gym = gymOf(ch), boss = gym ? null : btBossOf(ch);
      if (!gym && !boss) return false;
      out.push({ kind: 'gym', key: `gym:${ch}`, ch, from: league(ch)?.[0] ?? ch, reg: regionOfCh(ch), gym, boss, here: ch === here, next, cap: btGymCap(ch) });
      return true;
    };
    const reg = regionOfCh(top);
    let lg = reg && regionOpen(reg) ? league(top) : null;
    try { if (lg && NS.Game.regionDone(reg)) lg = null; } catch {}
    if (here < top && regionOpen(regionOfCh(here)) && !lg?.includes(here)) add(here, false);
    if (lg) {
      for (const ch of lg) add(ch, true);
      return out;
    }
    for (let ch = top, n = 0; ch < CH.length && n < BT_GYMS; ch++) {
      const reg = regionOfCh(ch), badge = gymOf(ch)?.badge;
      if (!reg || !regionOpen(reg)) break;
      if (badge && adv.badges?.includes(badge)) continue;
      if (add(ch, true)) n++;
    }
    return out;
  }
  // The team met at the end: the leader's as the game fields it at its gym, levels and all, or the boss's as the game
  // builds its step
  const btGymTeam = (f) => {
    const ST = NS.STORY, b = f.boss;
    try { return (b ? (b.kind === 'static' ? [[b.id, ST.staticLevel(f.ch, b)]] : ST.trainerTeam(f.ch, b)) : ST.gymTeam(f.ch, f.gym)) || (b || f.gym).team || []; } catch { return (b || f.gym).team || []; }
  };
  // Who may fight here: a daily mode's own rule; in a raid or against Arceus anyone, as their team pickers ask nothing
  // (Arceus's those who attacked today rest, which its plan keeps to); else the game's link rule for the zone or for
  // the region
  const btDaily = (f) => f.kind === 'bloc' || f.kind === 'candy';
  const btCan = (f, m) => { try { return f.kind === 'raid' || f.kind === 'wb' || (btDaily(f) ? !!(f.kind === 'bloc' ? NS.BlocBoss : NS.CandyRun).allowed(m) : NS.Game.can(m, btZone(f) ? 'zone' : 'region', btZone(f) ? f.id : f.reg) == null); } catch { return false; } };
  const btSize = (f) => (f.kind === 'bloc' ? NS.CONFIG.BLOC_BOSS?.TEAM : f.kind === 'candy' ? NS.CONFIG.CANDY_RUN?.TEAM : f.kind === 'raid' ? NS.CONFIG.RAID?.MINE : 0) || NS.CONFIG.TEAM_SIZE || 6;
  // The game's team rules, asked of its own functions: one of each Pokémon (of each species in Elite fights and Elite
  // Leagues), one Mega, no pair it keeps apart (Reshiram with White Kyurem, Zekrom with Black Kyurem), and in Elite
  // fights and Elite Leagues one legendary or mythical at most. The daily modes' pickers ask only who may go; a raid's
  // keeps your two to its rules for a zone. Asked of the box given (the gym planner's, trained), else of yours.
  function btFits(f, uids, box = null) {
    if (btDaily(f)) return true;
    const G = NS.Game, check = () => (btElite(f) || f.kind === 'league' ? G.eliteTeam(uids).length === uids.length
      : uids.every((u, i) => !G.holdsOne(uids.slice(0, i), G.getMon(u))));
    const S = G.S;
    if (box) return G.sandbox({ ...S, mons: box }, check);
    if (uids.every((u) => G.getMon(u))) return check();
    // The rules look their Pokémon up in the box: with one out on an expedition they are asked in the game's sandbox, on
    // a copy of the save holding those out too
    return G.sandbox({ ...S, mons: [...S.mons, ...btAwayMons()] }, check);
  }
  // The team the game holds for a fight, as its team screen shows it: the fight's own team or else the main one, without
  // the Pokémon the zone does not let in (the game drops those itself); for a daily mode or a raid its own team, as many
  // as go
  function btHeld(f) {
    const G = NS.Game, S = G.S, has = (u) => !!G.getMon(u);
    if (btDaily(f) || f.kind === 'raid') return (S.eventTeams?.[f.team] || []).filter((u) => has(u) && btCan(f, G.getMon(u))).slice(0, btSize(f));
    const own = f.kind === 'gym' ? [] : (S.eventTeams?.[f.team] || []).filter((u) => has(u) && (!btZone(f) || btCan(f, G.getMon(u))));
    return own.length ? own : (S.team || []).filter(has);
  }
  // The team the game sends now, picked as it picks it: the team held, cut down by the fight's rules, then without the
  // Pokémon the region does not let in; a daily mode's or a raid's as held
  function btTeamNow(f) {
    const G = NS.Game, list = btHeld(f);
    if (btDaily(f) || f.kind === 'raid') return list;
    return (btElite(f) || f.kind === 'league' ? G.eliteTeam(list) : list).filter((u) => btCan(f, G.getMon(u)));
  }
  // The steps of the fight as the game lays them out when it starts it, from the first one played to the last; for a
  // gym, those of one chapter of its way (ch)
  function btStage(f, adv, ch = null) {
    const C = NS.CONFIG, LZ = NS.LegendZones, ST = NS.STORY;
    if (f.kind === 'mch') {
      // As the game enters a Mega Raid: the chapter's step it stands on, its boss met there as a wild battle
      const z = LZ.get(f.id), n = NS.MegaChapters.node(f.mch);
      if (!n) throw new Error('no mega raid');
      adv.zone = { id: f.id, foe: LZ.foe(z), level: z.level, back: adv.chapter, mch: f.mch };
      adv.nodes = [{ name: n.name, bg: n.bg, fallback: n.fallback, scene: n.scene, indoor: n.indoor, climate: n.climate, habitat: n.habitat, ch: n.ch, type: 'wild', areas: n.areas, megaRaid: f.mch }];
      return { from: 0, to: 0 };
    }
    if (btZone(f)) {
      // As the game enters a zone: four wild battles on the way, then the legend; an Elite tier is the legend alone. The ✦
      // step is Elite V against the shiny legend: played as its first stage, as the second (the catch) is the same fight
      // with one Ball thrown on each win. Arceus's capture fight throws its Ball at the game's own rate (WORLDBOSS.CATCH)
      // whatever the battle's, and a catch has the cloud save sent at once: on the copy Arceus is a spirit, which the game
      // lets go once beaten (no Ball), the fight itself the same.
      const z = LZ.get(f.id), elite = btElite(f) ? btFightTier(f) : null, chroma = f.tier === BT_CHROMA ? 1 : 0, J = C.LEGEND_ZONE;
      const at = { name: z.zone, bg: z.bg, fallback: z.fallback, scene: z.scene, sky: z.sky, habitat: z.habitat, ch: adv.chapter, ...('weather' in z ? { weather: z.weather } : {}) };
      adv.zone = { id: z.id, foe: f.foe, level: elite ? C.MAX_LEVEL : z.level, back: adv.chapter, ...(elite ? { elite } : {}), ...(chroma ? { chroma } : {}) };
      const way = !elite && z.areas?.length ? Array.from({ length: J.WILD }, () => ({ ...at, type: 'wild', way: true, dexCh: ST.firstChapterOf(z.region), dex: [1, z.dex[1]], areas: z.areas, lv: [z.level - J.WILD_LV[0], z.level - J.WILD_LV[1]] })) : [];
      adv.nodes = [...way, { ...at, type: 'static', id: f.foe, level: elite ? C.MAX_LEVEL : z.level, zone: z.id, ...(elite ? { elite } : {}), ...(chroma ? { chroma, shiny: true } : {}), ...(z.mega ? { where: NS.MegaRaid?.PLACE } : {}), ...(f.kind === 'wbz' ? { spirit: true } : {}) }];
      return { from: 0, to: adv.nodes.length - 1 };
    }
    if (f.kind === 'league') {
      // As the game starts a league in Elite: each member at full level, behind the Pokémon Center of their chapter
      const nodes = [];
      for (const ch of ST.chaptersOf(f.reg)) {
        if (!ST.CHAPTERS[ch]?.league) continue;
        const steps = ST.CHAPTERS[ch].steps, heal = steps.find((s) => s.kind === 'heal');
        let g = steps.find((s) => s.kind === 'gym');
        if (!g) continue;
        if (g.atNight && NS.DAYTIME?.phase().key === 'night') g = { ...g, ...g.atNight };
        const at = { name: g.name, bg: g.bg, fallback: g.fallback, scene: g.scene, ch };
        if (heal) nodes.push({ ...at, name: heal.name, type: 'heal', bg: 'pokecenter', fallback: heal.bg });
        nodes.push({ ...at, type: 'gym', gym: { ...g, badge: null, keep: false, power: (g.power || 1) * (C.ELITE.LEAGUE?.POWER?.[f.tier] ?? 1) }, leagueElite: f.tier, team: g.team.map(([id]) => [id, C.MAX_LEVEL]) });
      }
      adv.league = { reg: f.reg, tier: f.tier, back: adv.chapter, tries: 1 };
      adv.nodes = nodes;
      return { from: 0, to: nodes.length - 1 };
    }
    // A gym or a chapter's boss: a chapter of its way built afresh, as the game builds it when the team enters it, and
    // played from its start: its battles and Pokémon Centers, to the leader or the boss (the step the game marks so, else
    // the last battle) in the fight's chapter and through the last step in the others. Left out: steps that want a
    // choice or hand something out (gifts, trades, items, eggs), a roaming legend met there (the game's Roaming module
    // records its catch) and what a fixed encounter hands out once beaten.
    adv.chapter = ch;
    NS.Adventure.buildChapter(ch);
    let nodes = adv.nodes.filter((n) => BT_WAY.has(n.type)).map((n) => { const x = { ...n }; delete x.roamer; delete x.reward; return x; });
    if (ch === f.ch) {
      const boss = nodes.findIndex((n) => n.chapterBoss);
      const to = f.gym ? nodes.findIndex((n) => n.type === 'gym') : boss >= 0 ? boss : nodes.findLastIndex((n) => n.type === 'trainer' || n.type === 'static');
      if (to < 0) throw new Error('no gym');
      nodes = nodes.slice(0, to + 1);
    }
    adv.nodes = nodes;
    return { from: 0, to: nodes.length - 1 };
  }
  const BT_WAY = new Set(['wild', 'trainer', 'static', 'heal', 'gym']);
  // The chapters a run to a gym plays in turn: from the first of its way to the gym's
  const btWay = (f) => Array.from({ length: f.ch - f.from + 1 }, (_, i) => f.from + i);
  // The Pokémon met, for the game's matchup reckoning: the legend or the Mega Raid's boss, or every trainer's, fixed
  // encounter's and leader's Pokémon on the way; the Pokéblock boss or the raid's (in the form the game gives it today);
  // for the Candy Factory, some of the day's type, at 100 as past its first floors
  function btFoes(f) {
    const C = NS.CONFIG, G = NS.Game;
    if (f.kind === 'bloc') return [{ id: f.day.boss, level: 100, boss: true }];
    if (f.kind === 'raid') return [{ id: f.form ?? f.boss, level: C.RAID?.LEVEL || 100, boss: true }];
    if (f.kind === 'candy') return NS.CandyRun.poolOf(f.day.type).slice(0, 12).map((d) => ({ id: d.id, level: 100, boss: false }));
    if (f.kind === 'mch') return [{ id: f.foe, level: f.level || C.MAX_LEVEL, boss: true }];
    if (btZone(f)) { const e = btElite(f) ? btFightTier(f) : 0; return [{ id: f.foe, level: e ? C.MAX_LEVEL : NS.LegendZones.get(f.id).level, boss: true, ...(e ? { rank: e, elite: e } : {}) }]; }
    const seen = new Map();
    G.sandbox(JSON.parse(JSON.stringify(G.S)), () => {
      const adv = NS.Adventure.ensure();
      for (const ch of f.kind === 'gym' ? btWay(f) : [null]) {
        const span = btStage(f, adv, ch);
        for (const n of adv.nodes.slice(span.from, span.to + 1)) {
          for (const [id, level] of n.team || n.gym?.team || (n.type === 'static' ? [[n.id, n.level]] : (n.pool || []).map((p) => [p.id, p.max]))) if (id && !seen.has(id)) seen.set(id, { id, level: level || C.MAX_LEVEL, boss: false });
        }
      }
    });
    return [...seen.values()];
  }
  // When to play a zone or Elite fight: now (null), or, shut now by its time or moon window, as when it next opens, since
  // the game sends a team out of a shut zone at its first step. Found with the game's own check on its clock, an hour at
  // a time up to a month ahead; NaN when it does not open. A chapter's Mega Raid is fought only while it is up, so one
  // not up now is played at the start of its next hour within 24 hours. The week's Legendary Mega Raid only while it is
  // up too: its zone's check (LegendZones.shut, since v0.6.247 MegaRaid.gone) asks the server for a week the game does
  // not hold, so its pure parts are asked instead (shut on a day without the raid, or with this week's boss another).
  function btWhen(f) {
    const G = NS.Game, LZ = NS.LegendZones, MR = NS.MegaRaid;
    if (f.kind === 'mch') return f.up ? null : f.at ?? NaN;
    if (f.kind === 'mraid') return MR.closed() || !MR.isBoss(f.id) ? NaN : null;
    if (!btZone(f) || !LZ.shut(f.id)) return null;
    const t0 = G.now();
    try {
      for (let h = 1; h <= 24 * 32; h++) { G.setClock(t0 + h * HOUR); if (!LZ.shut(f.id)) return t0 + h * HOUR; }
    } finally { G.setClock(null); }
    return NaN;
  }
  // One run of the fight, its save given as JSON: an Elite fight's battle played in the battle port (btEngine) while
  // there is one, else all of it in the game's steps (btTrialRun). The port is held to the game's steps as it goes: the
  // first BT_ENG_FIRST Elite runs of a page, and one in BT_ENG_EVERY after, are played both ways on copies of the same
  // save, and the game's run is taken. A run the two end apart on (won or lost, the steps, how far), or one the port
  // fails on, turns it off for the page. One with a speed tie drawn on in a turn order tells nothing: V8 orders a tie as
  // the code calling its sort happens to be compiled (the game's comparator draws on a tie), so the game's own runs of
  // such a fight can differ from one another.
  const BT_ENG_FIRST = 8, BT_ENG_EVERY = 50;
  let btEngRuns = 0;
  function btTrial(f, json, seed, when = null) {
    const E = f.kind === 'elite' ? btEngine() : null;
    if (!E) return btTrialRun(f, JSON.parse(json), seed, when);
    const n = btEngRuns++, use = { E, ties: 0, failed: false };
    let r = null;
    try { r = btTrialRun(f, JSON.parse(json), seed, when, use); } catch (e) { if (!use.failed) throw e; btEng = null; }
    if (r && n >= BT_ENG_FIRST && n % BT_ENG_EVERY) return r;
    const game = btTrialRun(f, JSON.parse(json), seed, when);
    if (r && !use.ties && (r.win !== game.win || r.prog !== game.prog || r.steps !== game.steps)) btEng = null;
    return game;
  }
  // One run of the fight in the game's steps, on a copy of the save holding only the team, at the time given (on the
  // game's clock, as its own catch-up sets it); with use (btTrial), the fight's battle at its last step in the battle
  // port from the step meeting the foe on. Won on the game's victory at the last step, or there on a foe that
  // cannot be caught leaving once beaten (a chapter's boss, calm), in the engine's steps it took (Adventure.step, an
  // action each: the game's time for the run, btRunSecs); lost on its defeat, on the legend fleeing once the team is
  // down (the game then moves on as after a win), or on leaving the steps any other way.
  // A gym's way is played a chapter at a time, the team healed on entering each as the game heals it there, and won with
  // the leader or the chapter's boss beaten at its end. A loss also tells how far it got (steps cleared, and the share of
  // the foes' health taken; on a gym's way, chapters too), which steers the search while the teams tried lose. Nothing is
  // handed out on the copy: an Elite win gives its tier's rewards (gems, a frame, items, a catch) only for a tier not yet
  // beaten, so the copy holds the area's tiers all beaten. The Legendary Mega Raid, since v0.6.245, ends a fight whose
  // step it is not at (as its getters tell: the capture made, the tier the next one): on the copy its capture is made,
  // the tiers before the one fought are beaten and every tier's reward is held as got, so a win hands nothing out there
  // either. The capture rate is put to 0 at the last step of every zone fight and in every wild or fixed encounter on a
  // gym's way, so no Ball the game throws holds (a catch of a legend or a shiny records it and has the game's cloud save
  // sent at once); Arceus, whose Ball that rate does not hold, is fought as a spirit (btStage), and the Legendary Mega
  // Raid's capture step as the Elite I fight it is, without its Ball.
  function btTrialRun(f, state, seed, when = null, use = null) {
    const G = NS.Game, A = NS.Adventure;
    let r = { win: false, prog: 0 }, steps = 0;
    G.sandbox(state, () => {
      G.setDice(G.awayDice(`cc|${f.key}|${seed}`));
      if (when != null) G.setClock(when);
      try {
        const S = G.S, adv = A.ensure(), team = [...S.team];
        Object.assign(adv, { event: null, tower: null, league: null, zone: null, battle: null, pending: null });
        // Going to the fight's region over a link swaps in the team kept on that side: the team tried goes back in
        G.enterRegion(f.reg);
        Object.assign(S, { team, road: null, eventTeams: {} });
        if (btElite(f)) {
          const LZ = NS.LegendZones, rec = S.elite?.[f.id], tiers = NS.CONFIG.ELITE?.TIERS || [];
          (S.elite ||= {})[f.id] = f.kind === 'mraid' && f.tier !== BT_CHROMA
            ? { ...rec, mc: { ...rec?.mc, caught: rec?.mc?.caught || 1 }, r: { t: btFightTier(f) - 1, ats: {} }, got: Object.fromEntries(tiers.map((x) => [x, LZ.eliteReward(x, f.id)])) }
            : { ...rec, r: { t: Math.max(5, ...tiers), ats: {} } };
        }
        const legs = f.kind === 'gym' ? btWay(f) : [null];
        for (const [k, ch] of legs.entries()) {
          const span = btStage(f, adv, ch), nodes = adv.nodes, last = k === legs.length - 1;
          adv.node = span.from;
          G.healTeam();
          if (adv.league) adv.league.team = [...G.activeTeam()];
          // Lost at a step (at): how far the run got, the share of the foes' health taken in the battle then (b) counting
          const lose = (at, b) => {
            const foes = b?.enemies || [], all = foes.reduce((s, e) => s + (+G.maxHp(e) || 0), 0), left = foes.reduce((s, e) => s + Math.max(0, +e.hp || 0), 0);
            r = { win: false, prog: Math.min(1, Math.max(0, (k + (at - span.from + (all ? 1 - left / all : 0)) / (span.to - span.from + 1)) / legs.length)) };
          };
          // A chapter on the way is left once its last step is behind: the next is built as the game builds it
          for (let i = 0; last || adv.node <= span.to; i++) {
            if (i >= 20000) return;
            const b = adv.battle, at = adv.node;
            if (b && (btZone(f) ? at === span.to : f.kind === 'gym' && (b.kind === 'wild' || b.kind === 'static'))) b.rate = 0;
            // The fight's battle, its foe met, played on in the port (none for a battle not of its shape)
            if (b && use && last && at === span.to) {
              let res;
              try { res = use.E.run(adv, 20000 - i); } catch (e) { use.failed = true; throw e; }
              if (res) {
                use.ties = res.ties; steps += res.steps;
                if (res.win) r = { win: true, prog: 1, steps };
                else if (res.end) lose(at, b);
                return;
              }
            }
            const ev = A.step() || [], has = (t) => ev.some((e) => e?.type === t);
            steps++;
            if (last && at === span.to && (has('victory') || ev.some((e) => e?.type === 'fled' && (e.calm || e.spirit)))) { r = { win: true, prog: 1, steps }; return; }
            if (has('defeat') || (last && at === span.to && has('fled')) || adv.nodes !== nodes || adv.node > span.to + (last ? 0 : 1)) { lose(at, b); return; }
          }
        }
      } finally { G.setDice(null); if (when != null) G.setClock(null); }
    });
    return r;
  }
  // One Candy Factory run in the game's engine, on a copy of the save holding only the team: a fresh run of today's
  // from floor 1, started as the game starts it and played until the team falls, the game's own end of the run. Scored
  // by the floor reached. The game's Candy module keeps a run's Pokémon in a cache of its own, which the run's end
  // empties; so none is worked out while a real run is under way.
  function btCandyTrial(f, state, seed) {
    const G = NS.Game, A = NS.Adventure;
    let r = { win: false, prog: 0, floor: 0 };
    G.sandbox(state, () => {
      G.setDice(G.awayDice(`cc|${f.key}|${seed}`));
      try {
        const adv = A.ensure();
        Object.assign(adv, { event: null, tower: null, league: null, zone: null, battle: null, pending: null });
        if (!A.startTower(false, 'candy', f.from)) return;
        for (let i = 0; i < 500000 && adv.tower; i++) {
          const end = (A.step() || []).find((e) => e?.type === 'towerEnd');
          if (end) { const floor = Math.max(0, +end.floor || 0); r = { win: false, prog: floor / BT_TOP, floor }; return; }
        }
      } finally { G.setDice(null); }
    });
    return r;
  }
  // One Battle Tower run of this week in the game's engine, on a copy of the save, started as the game starts it: from the
  // run under way, or for a fresh one from none, so the game starts it at floor 1 with the whole box. Played until no
  // Pokémon can go on, the game's own end of the run, and scored by the floors cleared. The copy's week record is put
  // out of reach, so no run sets a record, queues one for the leaderboard or posts one to the game's news feed. The
  // game's Tower module keeps a run's Pokémon in a cache of its own, which its finish empties: it is called on the copy
  // before the run, so the run plays the copy's Pokémon and never the save's, and after it, so the game reads the save's.
  function btTowerTrial(f, state, seed, fresh) {
    const G = NS.Game, A = NS.Adventure, TW = NS.Tower;
    let r = null;
    G.sandbox(state, () => {
      G.setDice(G.awayDice(`cc|${f.key}|${seed}`));
      try {
        const S = G.S, run = fresh ? null : S.tower?.run || null;
        TW.finish();
        Object.assign(S.tower, { run, best: { week: f.week, floor: Number.MAX_SAFE_INTEGER, ms: 0 } });
        const adv = A.ensure();
        Object.assign(adv, { event: null, tower: null, league: null, zone: null, battle: null, pending: null });
        if (!A.startTower(false, 'tower')) return;
        const from = +S.tower.run?.floor || 1, left = TW.left();
        for (let i = 0; i < 5000000 && adv.tower; i++) {
          const end = (A.step() || []).find((e) => e?.type === 'towerEnd');
          if (end) { r = { floor: Math.max(0, +end.floor || 0), from, left }; return; }
        }
      } finally { G.setDice(null); try { TW.finish(); } catch {} }
    });
    return r;
  }
  // How far the Battle Tower goes this week. The game fields its team itself, the strongest standing, so there is no team
  // to find: fresh runs from floor 1, then, with a run under way this week, that run gone on from where it stands, each
  // as many as half the time allows (all of it with no run under way), on the same seeds. Closed when the game does not
  // start a run now.
  async function btTowerSearch(f, job) {
    const G = NS.Game, base = JSON.stringify({ ...G.S, muted: true }), t0 = Date.now(), under = G.S.tower?.run?.week === f.week;
    let slice = Date.now();
    const series = async (fresh, until) => {
      const rs = [];
      for (let i = 0; i < BT_TOWER_RUNS && (i < BT_TOWER_MIN || Date.now() < until); i++) {
        if (job.stop) throw new Error('stopped');
        const r = btTowerTrial(f, JSON.parse(base), i, fresh);
        job.runs++;
        if (!r) return null;
        rs.push(r);
        if (Date.now() - slice > 30) { await btYield(); slice = Date.now(); }
      }
      const floors = rs.map((r) => r.floor);
      return { n: rs.length, floor: floors.reduce((s, x) => s + x, 0) / rs.length, lo: Math.min(...floors), hi: Math.max(...floors), from: rs[0].from, left: rs[0].left };
    };
    const fresh = await series(true, t0 + (under ? BT_MS / 2 : BT_MS));
    if (!fresh) return { closed: true, at: Date.now() };
    return { fresh, cont: under ? await series(false, t0 + BT_MS) : null, at: Date.now() };
  }
  // Pokémon out on an expedition are the box's too: the search may pick them, the game fields them once collected
  const btAwayMons = () => { try { return NS.Game.underMons() || []; } catch { return []; } };
  const btAwaySlot = (uid) => (NS.Game.S.under?.slots || []).find((s) => Array.isArray(s?.mons) && s.mons.some((m) => m?.uid === uid)) || null;
  const btMon = (uid) => NS.Game.getMon(uid) || btAwayMons().find((m) => m?.uid === uid) || null;
  // The box for this fight, expeditions included, each with the game's matchup reckoning against its foes (the one its
  // Optimiser sorts by; on average for gyms and leagues), strongest first; of each kind its rules count once, the
  // strongest kept, apart for those out. Of the box given (the gym planner's, trained), else of yours. With cost (the
  // gym planner's training each needs), of a kind's Pokémon as strong, the one needing least.
  const btParts = (m, foes) => {
    try { return foes.length === 1 ? NS.Adventure.counterParts(m, foes[0]) : { value: foes.reduce((s, x) => s + (+NS.Adventure.counterParts(m, x).value || 0), 0) / Math.max(1, foes.length) }; } catch { return {}; }
  };
  // The reckoning rates a Pokémon at its full rank, where an Elite or league fight counts a rank above its tier as the
  // tier's and a tenth of each rank past it (CONFIG.ELITE.OVER): it is handed each one as strong as it fights there, its
  // stat multiplier scaled down to that rank, so one ranked up and not yet levelled back does not hide one of its kind
  // stronger at the tier
  const btAtTier = (f, m) => {
    const C = NS.CONFIG, tier = btElite(f) ? btFightTier(f) : f.kind === 'league' ? f.tier : 0, over = tier ? NS.Game.rankOf(m) - tier : 0;
    return over > 0 ? { ...m, statMult: (m.statMult || 1) * C.UNDERGROUND.RANK_STAT ** (over * ((C.ELITE?.OVER || 0) - 1)) } : m;
  };
  async function btPool(f, foes, job, box = null, cost = null) {
    const G = NS.Game, kind = btElite(f) || f.kind === 'league' ? G.speciesOf : G.beingOf;
    const away = new Set(btAwayMons().map((m) => m?.uid)), uids = new Set(), out = [];
    let slice = Date.now();
    for (const m of box || [...G.allMons(), ...btAwayMons()]) {
      if (job.stop) throw new Error('stopped');
      if (!m || uids.has(m.uid) || !btCan(f, m)) continue;
      uids.add(m.uid);
      const p = btParts(btAtTier(f, m), foes);
      out.push({ mon: m, out: away.has(m.uid), value: +p.value || 0, dot: +p.dot || 0, para: +p.para || 0, legend: !!G.isLegend(m.id) });
      if (Date.now() - slice > 30) { await btYield(); slice = Date.now(); }
    }
    // Of each kind the strongest in the box and the strongest out, so one out never hides one that can fight now
    const keyOf = (p) => { const k = kind(p.mon); return k && k + (p.out ? '|out' : ''); }, keep = new Map();
    out.sort((a, b) => b.value - a.value);
    for (const p of out) {
      const key = keyOf(p), top = key && keep.get(key);
      if (key && (!top || (cost && p.value === top.value && (cost.get(p.mon.uid) || 0) < (cost.get(top.mon.uid) || 0)))) keep.set(key, p);
    }
    return out.filter((p) => { const key = keyOf(p); return !key || keep.get(key) === p; });
  }
  // The stats of each of a pool as the game's battles reckon them in this fight, summed, by uid. The game's own
  // reckoning rates each Pokémon at its full rank and level; in a fight its stats count its rank only up to the Elite
  // tier or league tier fought (each rank above counting a tenth), its level only up to the zone's or raid's, and the
  // Shiny Pokédex bonus of its region: so the stats are asked on a copy of the save standing in that fight.
  function btStats(pool, f) {
    const G = NS.Game, S = G.S, C = NS.CONFIG, adv = { ...S.adv, zone: null, league: null, event: null, tower: null };
    if (btZone(f)) {
      const z = NS.LegendZones.get(f.id), e = btElite(f) ? btFightTier(f) : 0;
      adv.zone = { id: f.id, foe: f.foe, level: e ? C.MAX_LEVEL : z?.level, ...(e ? { elite: e } : {}), ...(f.mch ? { mch: f.mch } : {}) };
    } else if (f.kind === 'league') adv.league = { reg: f.reg, tier: f.tier };
    else if (f.kind === 'raid') adv.event = { raid: true, reg: f.reg, level: C.RAID?.LEVEL };
    const stat = new Map();
    try {
      G.sandbox({ ...S, adv }, () => {
        for (const p of pool) { let v = 0; try { const s = G.statsOf(p.mon); v = s.hp + s.atk + s.def + s.spa + s.spd + s.spe; } catch {} stat.set(p.mon.uid, v || 0); }
      });
    } catch {}
    return stat;
  }
  // The candidates a search swaps in: the n strongest here by the game's matchup reckoning (the pool's order) and the n
  // strongest by their stats in this fight (stat, btStats)
  function btCands(pool, n, stat) {
    const of = (p) => stat.get(p.mon.uid) || 0;
    return [...new Set([...pool.slice(0, n), ...[...pool].sort((a, b) => of(b) - of(a)).slice(0, n)].map((p) => p.mon.uid))];
  }
  // Of some teams, the BT_KEEP doing best on the first runs played on more (from run 100 on, apart from those and from
  // the runs shown): the best there, as a search reckons it (measure plays a team on some runs, before tells whether
  // one does better than another). A team doing well on a few runs by luck seldom keeps it up on more. more, handed the
  // teams as played on the first runs, gives teams to play there too.
  async function btTop(teams, measure, before, screen, confirm, more = null) {
    const order = (a, b) => (before(a, b) ? -1 : before(b, a) ? 1 : 0), few = [];
    for (const team of teams) few.push({ team, ...(await measure(team, 0, screen)) });
    if (more) for (const team of more([...few])) few.push({ team, ...(await measure(team, 0, screen)) });
    few.sort(order).splice(BT_KEEP);
    for (const [i, x] of few.entries()) few[i] = { team: x.team, ...(await measure(x.team, 100, confirm)) };
    return few.sort(order)[0] || null;
  }
  // The best team. The one in place (filled up with the strongest that fit when short of a full one), the game's
  // Optimiser pick, the strongest by matchup and the strongest in the box alone are played on a few runs, the best of
  // them on more (btTop); then each place of the best takes each candidate (btCands), the swaps doing better on the
  // first runs at different places are made together too, and the best of those takes over when it does better on more
  // runs. Of two doing as well, the one with fewer Pokémon out on an expedition, so it can go in now, then the faster
  // (its won runs taking fewer of the game's steps, BT_FASTER). Last, the team in place and the best are played on 60
  // runs not used to pick, the chances shown; the best must win more of them to be shown, or as many faster, or, when
  // neither wins any, come closer. Rounds of swaps start within a cap on the time from the starts played, or with sure,
  // while the best loses some runs, until none does better (BT_ROUNDS at most): so the best found does not hang on how
  // fast the device is. A fight the queue plays again and again (btFarmed) goes on to them past a best winning every
  // run, for a faster one. A best winning every run, where no swap can win more, is played on more runs and swapped on
  // those it loses (below). The gym planner gives a box of its own (trained, box) to search with its
  // own player (play, holding those and more), with no team in place weighed, and a cap of its own; with the training
  // each Pokémon needs (cost, uid to amount), of two doing as well the one stronger by its stats in this fight wins
  // (btStats: at the cap, so a raised Pokémon beats a fresh catch of a higher level but weaker kind, which falls behind
  // past this gym), then the one needing less training; swaps go on while a team winning every run needs any, and its
  // own starts and candidates (yours at their levels) are tried too.
  async function btSearch(f, job, use = {}) {
    const G = NS.Game, A = NS.Adventure, base = use.play ? null : JSON.parse(JSON.stringify(G.S)), box = use.box || null;
    const when = btWhen(f);
    if (Number.isNaN(when)) return { shut: true, at: Date.now() };
    const { mons, play, score } = use.play || btPlayer(f, job, base, null, when);
    const cost = use.cost || null, costOf = (team) => (cost ? team.reduce((s, u) => s + (cost.get(u) || 0), 0) : 0);
    // With home, only those in the box now: a team to put in at once (the queue's for a legend zone, zoneTeamTick)
    const pool = (await btPool(f, btFoes(f), job, box, cost)).filter((p) => !(use.home && p.out)), size = Math.min(btSize(f), pool.length);
    const now = btTeamNow(f).filter((u) => mons.has(u)), held = btHeld(f).filter((u) => mons.has(u));
    if (!size) return { none: true, at: Date.now() };
    // Filled up to a full team with the strongest that fit the rules, the given ones first while they fit; with home,
    // none out on an expedition
    const away = new Set(pool.filter((p) => p.out).map((p) => p.mon.uid)), outN = (team) => team.filter((u) => away.has(u)).length;
    const fill = (start, home = false) => {
      const team = [];
      for (const u of [...start, ...pool.filter((p) => !(home && p.out)).map((p) => p.mon.uid)]) if (team.length < size && !team.includes(u) && btFits(f, [...team, u], box)) team.push(u);
      return team;
    };
    let opt = [];
    try { opt = A.counterTeam(pool.map((p) => ({ uid: p.mon.uid, value: p.value, dot: p.dot, para: p.para, legend: p.legend })), size, btElite(f) || f.kind === 'league' ? NS.CONFIG.ELITE.LEGENDS : Infinity) || []; } catch {}
    // A team in place short of a full one is searched from filled up with the strongest that fit; as it is, it is only
    // weighed at the end
    const full = fill(now), starts = [];
    for (const t of [...(use.starts || []).map((s) => fill(s.filter((u) => mons.has(u)))), ...(full.length > now.length ? [] : [now]), full, fill(opt), fill([]), fill(now, true)]) if (t.length && !starts.some((s) => s.join() === t.join())) starts.push(t);
    const candy = f.kind === 'candy', screen = candy ? BT_CANDY_SCREEN : BT_SCREEN, confirm = candy ? BT_CANDY_CONFIRM : BT_CONFIRM, inPool = new Set(pool.map((p) => p.mon.uid));
    const stat = btStats(pool, f), statOf = (team) => team.reduce((s, u) => s + (stat.get(u) || 0), 0);
    const cands = [...new Set([...btCands(pool, candy ? BT_CANDY_CANDS : BT_CANDS, stat), ...(use.cands || []).filter((u) => inPool.has(u))])];
    const tie = (x, y) => (cost ? statOf(x.team) - statOf(y.team) || costOf(y.team) - costOf(x.team) : 0);
    const before = (x, y) => x.s > y.s || (x.s === y.s && (outN(x.team) < outN(y.team) || (outN(x.team) === outN(y.team) && (tie(x, y) > 0 || (!tie(x, y) && x.steps < y.steps * BT_FASTER)))));
    // The runs this takes, about, for the progress shown: the starts, two rounds of swaps (one taking over, one finding
    // none better) and the final runs, each team's once; each round reckons again from its own swaps, as if one more
    // followed, and once none follows only the final runs are left
    const nf = candy ? BT_CANDY_FINAL : BT_FINAL, round = (k) => k * screen + Math.min(BT_KEEP, k) * confirm;
    const finals = (team) => new Set([team ? team.join() : null, ...(now.length ? [now.join()] : []), ...(now.length && full.length > now.length ? [full.join()] : [])]).size * nf;
    job.total = job.runs + round(starts.length) + 2 * round(size * Math.max(1, cands.length - size)) + finals(null);
    let best = await btTop(starts, score, before, screen, confirm);
    const t0 = Date.now();
    for (let r = 0; r < BT_ROUNDS && !(best.s === 1 && !outN(best.team) && !costOf(best.team) && !btFarmed(f)) && ((use.sure && best.s < 1) || Date.now() - t0 < (use.cap ?? BT_CAP)); r++) {
      const next = [], moves = [];
      for (let i = 0; i < best.team.length; i++) for (const u of cands) {
        const team = best.team.map((x, j) => (j === i ? u : x));
        if (!best.team.includes(u) && btFits(f, team, box)) { next.push(team); moves.push([i, u]); }
      }
      // The swaps doing better than the best on the first runs made together, the best first, one a place: a team far
      // from the best gets there in fewer rounds
      const was = { team: best.team, ...(await score(best.team, 0, screen)) };
      const more = (few) => {
        const team = [...best.team], done = new Set(), out = [];
        for (const k of [...few.keys()].filter((k) => before(few[k], was)).sort((a, b) => (before(few[a], few[b]) ? -1 : before(few[b], few[a]) ? 1 : 0))) {
          const [i, u] = moves[k], t = team.map((x, j) => (j === i ? u : x));
          if (done.has(i) || team.includes(u) || !btFits(f, t, box)) continue;
          team.splice(0, team.length, ...t); done.add(i);
          if (done.size > 1) out.push([...team]);
        }
        return out;
      };
      job.total = job.runs + round(next.length) * (r + 1 < BT_ROUNDS ? 2 : 1) + finals(null);
      const won = await btTop(next, score, before, screen, confirm, more);
      if (!won || !before(won, best)) break;
      best = won;
    }
    // A best winning every run played so far ties there with each swap winning them too, yet can lose others: it is
    // played on BT_PROBE runs more, the swaps are screened on the runs of all those it loses (BT_HARD at most), and of
    // the BT_KEEP winning most of those, one winning more of all the runs than the best takes over. Again with the new
    // best while it loses any, BT_ROUNDS at most, none begun past the cap. With training to weigh (cost), a team winning
    // every run goes on with the swaps above instead; a Candy Factory run is not won, only reaches a floor.
    if (best.s === 1 && !cost && f.kind !== 'candy') {
      const all = [...btSeq(0, screen), ...btSeq(100, confirm), ...btSeq(BT_PROBE_AT, BT_PROBE)];
      const wins = async (team, seeds = all) => (await play.at(team, seeds)).map((x) => !!x.win), count = (w) => w.filter(Boolean).length;
      job.total = job.runs + BT_PROBE + finals(best.team);
      let mine = await wins(best.team);
      for (let r = 0; r < BT_ROUNDS && mine.includes(false) && Date.now() - t0 < (use.cap ?? BT_CAP); r++) {
        const hard = all.filter((_, k) => !mine[k]).slice(0, BT_HARD), next = [], few = [];
        for (let i = 0; i < best.team.length; i++) for (const u of cands) {
          const team = best.team.map((x, j) => (j === i ? u : x));
          if (!best.team.includes(u) && btFits(f, team, box)) next.push(team);
        }
        job.total = job.runs + next.length * hard.length + BT_KEEP * all.length + finals(best.team);
        for (const team of next) { const h = count(await wins(team, hard)); if (h) few.push({ team, h }); }
        let lead = null;
        for (const x of few.sort((a, b) => b.h - a.h).slice(0, BT_KEEP)) { const w = await wins(x.team); if (count(w) > count(lead ? lead.w : mine)) lead = { team: x.team, w }; }
        if (!lead) break;
        best = { team: lead.team };
        mine = lead.w;
      }
    }
    job.total = job.runs + finals(best.team);
    // Played on runs not used to pick: the runs won and how close the others come; for the Candy Factory the floor
    // reached on average and at best
    const final = (team) => play.final(team, nf);
    // The team in place keeps the team held, as the game shows it, which its rules may cut down
    const cur = now.length && !box ? { ...(await final(now)), held } : null;
    let top = await final(best.team);
    // The best must win more of these runs than the team in place, or as many faster; when neither wins any, come
    // closer; for the Candy Factory, reach further on average. A team in place short of a full one is weighed filled up
    // with the strongest that fit as well, which stands for it unless the team as it is does better on these runs (one
    // Pokémon more changes how the game's engine plays a fight, and can lose it): so what is offered never does worse
    // than the team in place.
    const beats = (a, b) => (f.kind === 'candy' ? a.floor > b.floor : a.wins > b.wins || (a.wins > 0 && a.wins === b.wins && a.steps < b.steps * BT_FASTER) || (!a.wins && !b.wins && a.prog > b.prog));
    let bar = cur;
    if (cur && full.length > now.length) { const filled = await final(full); if (!beats(cur, filled)) bar = filled; }
    if (bar && !beats(top, bar)) top = bar;
    // Moves set aside for the best (btBanTry): a fight with one foe, played with your box as it is; not for the queue,
    // which puts teams in without them
    if (base && !box && !cost && !use.home && btBanFight(f) && top.wins < nf) {
      const ban = await btBanTry(f, job, base, mons, top.uids, nf, when, top.wins);
      if (ban) top = { ...top, ban };
    }
    return { now: cur, best: top, pool: pool.length, at: Date.now(), when };
  }
  // The Pokémon of a copy of the save (base) holding only a team: the team's (mons: uids to Pokémon), fresh, and your
  // Megas besides. On each save it is handed the game counts the Mega Stones used against the Megas it finds there
  // (Mega.releasedBack, from Adventure.ensure), and one it finds none for goes back in the bag, with a message on screen.
  function btTeamMons(base, mons, team) {
    const megas = NS.Mega?.byMega || {};
    return [...team.map((u) => { const m = { ...mons.get(u) }; delete m.hp; delete m.status; return m; }),
      ...(base.mons || []).filter((m) => m && megas[m.id] && !team.includes(m.uid))];
  }
  // A fight played on runs: each team's runs at their seeds, kept, so a team played again on the same runs is not played
  // again. Each team plays on a copy of the save (base) holding only it (btTeamMons), its Pokémon as the box given holds
  // them (mons: uids to Pokémon, the gym planner's trained ones), else as yours do. play plays n runs from one on, and
  // play.at the runs given; score weighs runs for a search (a loss counting half of how far it got); final plays the
  // runs the chances are shown on: the runs won and how close the others come, for the Candy Factory the floor reached
  // on average and at best.
  function btPlayer(f, job, base, mons = null, when = null) {
    mons ||= new Map([...(base.mons || []), ...(base.under?.slots || []).flatMap((s) => (Array.isArray(s?.mons) ? s.mons : []))].filter(Boolean).map((m) => [m.uid, m]));
    const runs = new Map();
    let slice = Date.now();
    const at = async (team, seeds) => {
      const key = team.join(), rs = runs.get(key) || runs.set(key, []).get(key);
      let state = null;
      for (const i of seeds) {
        if (rs[i]) continue;
        if (job.stop) throw new Error('stopped');
        state ||= JSON.stringify({ ...base, mons: btTeamMons(base, mons, team), team, road: null, muted: true,
          ...(f.kind === 'candy' ? { eventTeams: { [f.team]: team }, candy: { ...base.candy, run: null, played: null } } : { eventTeams: {} }) });
        rs[i] = f.kind === 'candy' ? btCandyTrial(f, JSON.parse(state), i) : btTrial(f, state, i, when);
        job.runs++;
        if (Date.now() - slice > 30) { await btYield(); slice = Date.now(); }
      }
      return seeds.map((i) => rs[i]);
    };
    const play = (team, from, n) => at(team, btSeq(from, n));
    play.at = at;
    play.final = async (team, nf, from = 1000) => {
      const rs = await play(team, from, nf);
      return { uids: team, wins: rs.filter((r) => r.win).length, n: nf, prog: rs.reduce((s, r) => s + r.prog, 0) / nf, steps: btWonSteps(rs), floor: rs.reduce((s, r) => s + (r.floor || 0), 0) / nf, top: Math.max(0, ...rs.map((r) => r.floor || 0)) };
    };
    const score = async (team, from, n) => { const rs = await play(team, from, n); return { s: rs.reduce((s, r) => s + (r.win ? 1 : r.prog / 2), 0) / n, steps: btWonSteps(rs) }; };
    return { mons, play, score };
  }
  // ---- The battle port (game v0.6.252) ----
  // An Elite fight played on without the game's Adventure.step: the step's battle branch and all it calls, ported one
  // to one from the game's Adventure module, so that on the same save and dice it takes the same actions, draws the
  // same numbers in the same order and ends on the same step as the game's steps. About six times as fast as those: it
  // works out once a fight what does not change in it (stats, max HP and levels, the move each Pokémon picks on each
  // foe, each move's least damage on a foe) and leaves out what the game's step does besides the battle. It runs in
  // Game.sandbox, the game's own formulas (statsOf, maxHp, movePower, moveAcc, learnOf, STATUS, WEATHER) reading the
  // copy. Only an Elite fight's shape is played (one foe in a legend zone: no horde, no Mega Raid, a drawn-out fight
  // lost); run hands back null on another, for the game's steps to play it. None when the game lacks a part it reads,
  // or when this browser does not sort as V8 does.
  function btMakeEngine() {
    const G = NS.Game, C = NS.CONFIG, MOVES = NS.MOVES, CHART = NS.TYPE_CHART, ST = NS.STATUS, LZ = NS.LegendZones, WX = NS.WEATHER, DITTO = 132;
    const reads = ['random', 'statsOf', 'maxHp', 'lvl', 'learnOf', 'movePower', 'moveAcc', 'minPower', 'hitPowers', 'bestMoveAgainst', 'activeTeam', 'teamMons', 'getMon'];
    if (!G?.DEX || !C || !MOVES || !CHART || !ST || !LZ || reads.some((k) => typeof G[k] !== 'function')) return null;
    const rnd = () => G.random(), pick = (list) => list[Math.floor(rnd() * list.length)];
    // A turn's order: V8's Array.prototype.sort, comparison for comparison. The game breaks a speed tie with a draw in
    // its comparator, so the pairs the sort compares decide the draws and the order. The builtin cannot be called here:
    // once V8 optimizes the calling code it may put an insertion sort of its own in place of the call, comparing other
    // pairs. Under 64 entries the builtin is a binary insertion sort, from some length on after taking a natural run
    // (16 entries in Chrome 153, 8 in Chrome 147).
    function v8sort(a, cmp, run) {
      const n = a.length;
      let i = 1;
      if (run && n > 1) {
        const desc = cmp(a[1], a[0]) < 0;
        let prev = a[1];
        for (i = 2; i < n; i++) { const o = cmp(a[i], prev); if (desc ? o >= 0 : o < 0) break; prev = a[i]; }
        if (desc) for (let x = 0, y = i - 1; x < y; x++, y--) { const t = a[x]; a[x] = a[y]; a[y] = t; }
      }
      for (; i < n; i++) {
        const x = a[i];
        let lo = 0, hi = i;
        while (lo < hi) { const mid = lo + ((hi - lo) >> 1); if (cmp(x, a[mid]) < 0) hi = mid; else lo = mid + 1; }
        for (let j = i; j > lo; j--) a[j] = a[j - 1];
        a[lo] = x;
      }
    }
    // Whether this browser's builtin takes a run first, by length (2 to 24, the last for longer ones), found once on
    // arrays full of ties; no port when it compares as neither way does (not V8)
    const takesRun = (() => {
      let s = 7;
      const r = () => (s = (s * 16807) % 2147483647) / 2147483647, out = [];
      for (let n = 2; n <= 24; n++) {
        let pure = true, run = true;
        for (let t = 0; t < 6 && (pure || run); t++) {
          const items = Array.from({ length: n }, (_, i) => ({ i, v: Math.floor(r() * 3) })), draws = Array.from({ length: 4 * n * n }, r);
          const log = (sort) => { const q = items.slice(), got = []; let k = 0; sort(q, (x, y) => { const d = y.v - x.v || draws[k++] - 0.5; got.push(x.i, y.i, d); return d; }); return got.join(); };
          const real = log((q, c) => q.sort(c));
          pure &&= real === log((q, c) => v8sort(q, c, false));
          run &&= real === log((q, c) => v8sort(q, c, true));
        }
        if (!pure && !run) return null;
        out[n] = !pure;
      }
      return out;
    })();
    if (!takesRun) return null;

    // An Elite fight under way (adv.battle, as the step meeting its foe left it) played on for max steps at most:
    // { win, end ('win', 'lose', null when not over), steps, ties (the draws on a speed tie in turn orders) }; null for
    // a fight of another shape
    function run(adv, max) {
      const S = G.S, b0 = adv.battle;
      if (!b0?.zone || !b0.elite || b0.horde || b0.megaRaid || b0.enemies?.length !== 1) return null;
      const node = () => adv.nodes?.[adv.node];
      let ended = null, ties = 0;
      const noMiss = new WeakSet(); // an attacker that missed does not miss its next attack
      const memo = new Map(); // matchups
      // The game's figures for the fight, worked out once: none changes while it lasts (a Pokémon's form aside)
      const figs = new WeakMap(); // by Pokémon: its stats, max HP and level
      const fig = (m) => { let x = figs.get(m); if (!x || x.id !== m.id) figs.set(m, (x = { id: m.id, s: G.statsOf(m), hp: G.maxHp(m), lv: G.lvl(m) })); return x; };
      const statsOf = (m) => fig(m).s, maxHp = (m) => fig(m).hp, lvl = (m) => fig(m).lv;
      const curHp = (m) => (m.hp == null ? maxHp(m) : Math.min(m.hp, maxHp(m)));
      const inTeam = G.activeTeam(), teamList = G.teamMons(); // the team that went in, the same all fight
      const byUid = new Map(S.mons.map((m) => [m.uid, m])), getMon = (u) => byUid.get(u) ?? G.getMon(u);
      const weathers = new Map(); // by type

      function typeEff(type, defTypes, raw = false) {
        let m = 1;
        for (const d of defTypes) m *= CHART[type]?.[d] ?? 1;
        return raw ? m : Math.min(C.TYPE_EFF_MAX, Math.max(C.TYPE_EFF_MIN, m));
      }
      const statMult = (mon, stat) => { const x = C.STATUS_FX.STAT[mon.status]; return x && x[0] === stat ? x[1] : 1; };
      function struggle() {
        const m = MOVES.struggle;
        return { key: 'struggle', name: m.name, type: m.type, cat: m.cat, power: G.movePower('struggle'), acc: G.moveAcc('struggle'), typeless: true };
      }
      const weatherMult = (type) => { let v = weathers.get(type); if (v === undefined) weathers.set(type, (v = WX?.damageMult(node(), type) ?? 1)); return v; };

      // The move a Pokémon uses on its targets, the most damage expected: the same all fight long for the same Pokémon
      // and statuses, so worked out once
      const picks = new Map();
      function bestMove(att, targets) {
        if (!Array.isArray(targets)) targets = [targets];
        let key = `${att.uid}|${att.id}|${att.status || ''}`;
        for (const d of targets) key += `|${d.uid}|${d.id}|${d.status || ''}`;
        let mv = picks.get(key);
        if (!mv) picks.set(key, (mv = pickMove(att, targets)));
        return mv;
      }
      function pickMove(att, targets) {
        const types = G.DEX[att.id].types, st = statsOf(att);
        const defs = targets.map((d) => { const s = statsOf(d); return { types: G.DEX[d.id].types, def: s.def * statMult(d, 'def'), spd: s.spd * statMult(d, 'spd') }; });
        let best = null, top = 0, any = false;
        for (const [lv, key] of G.learnOf(att)) {
          if (lv > att.level || C.MOVE_BLACKLIST.includes(key)) continue;
          const mv = MOVES[key], power = mv ? G.movePower(key, att) : 0;
          if (power <= 0) continue;
          any = true;
          const phys = mv.cat === 'phys', a = phys ? st.atk * statMult(att, 'atk') : st.spa * statMult(att, 'spa');
          const w = G.moveAcc(key, att) / 100 * (types.includes(mv.type) ? 1.5 : 1) * weatherMult(mv.type);
          let sum = 0;
          for (const { types: dt, def, spd } of defs) sum += ((2 * lvl(att) / 5 + 2) * power * a / Math.max(1, phys ? def : spd) / 50 + 2) * w * typeEff(mv.type, dt);
          if (sum > top) { top = sum; best = key; }
        }
        if (!best) return any ? struggle() : G.bestMoveAgainst(att, defs[0].types);
        const m = MOVES[best];
        return { key: best, name: m.name, type: m.type, cat: m.cat, power: G.movePower(best, att), acc: G.moveAcc(best, att) };
      }

      // One attack's roll: hit, effectiveness, hits, crit, damage (who: the attacker as its misses are kept)
      function roll(att, def, move = null, who = att) {
        if (!move && att.id === DITTO && def.id !== DITTO) att = { ...att, id: def.id };
        const mv = move || bestMove(att, def), r = { move: mv, damage: 0, miss: false, crit: false, eff: 1, nothing: false };
        if (mv.power <= 0) { r.nothing = true; return r; }
        if (who && noMiss.has(who)) noMiss.delete(who);
        else if (rnd() * 100 > mv.acc) { if (who) noMiss.add(who); r.miss = true; return r; }
        r.eff = mv.typeless ? 1 : typeEff(mv.type, G.DEX[def.id].types);
        if (r.eff === 0) return r;
        const powers = mv.typeless ? null : G.hitPowers(mv.key);
        if (powers) {
          r.hits = powers.map((p) => { const crit = rnd() < C.CRIT_CHANCE; return { d: damage(att, def, { ...mv, power: p }, r.eff, crit, 0.85 + rnd() * 0.15), crit }; });
          sumHits(r);
          return r;
        }
        r.crit = rnd() < C.CRIT_CHANCE;
        r.damage = damage(att, def, mv, r.eff, r.crit, 0.85 + rnd() * 0.15);
        return r;
      }
      function sumHits(r) { r.damage = r.hits.reduce((s, h) => s + h.d, 0); r.crit = r.hits.some((h) => h.crit); }
      function scale(r, k) {
        if (!r.damage) return;
        if (!r.hits) { r.damage = Math.max(1, Math.round(r.damage * k)); return; }
        for (const h of r.hits) h.d = Math.max(1, Math.round(h.d * k));
        sumHits(r);
      }
      function trimHits(r, def) { // hits past the target's fall do not land
        if (!r.hits || !r.damage) return;
        let hp = r.from = curHp(def), n = 0;
        for (; n < r.hits.length && hp > 0;) hp -= r.hits[n++].d;
        r.hits.length = n; sumHits(r);
      }
      function damage(att, def, mv, eff, crit, k) {
        const a = statsOf(att), d = statsOf(def), phys = mv.cat === 'phys';
        const atk = phys ? a.atk * statMult(att, 'atk') : a.spa * statMult(att, 'spa'), dfn = phys ? d.def * statMult(def, 'def') : d.spd * statMult(def, 'spd');
        const stab = mv.typeless ? 1 : (G.DEX[att.id].types.includes(mv.type) ? 1.5 : 1) * weatherMult(mv.type);
        const base = (2 * lvl(att) / 5 + 2) * mv.power * atk / dfn / 50 + 2, gap = C.LEVEL_GAP ** (lvl(att) - lvl(def));
        return Math.max(1, Math.floor(base * stab * eff * gap * (crit ? C.CRIT_MULT : 1) * k));
      }
      const foeDamage = (b) => (C.ENEMY_DAMAGE[b.kind] ?? 1) * (b.power || 1);
      // The move that surely knocks the target out, the most accurate, else the strongest of those: each move's least
      // damage worked out once a fight for the same Pokémon and statuses, held against the target's health of the moment
      const sure = new Map();
      function finisher(b, att, def, ally) {
        const a = att.id === DITTO && def.id !== DITTO ? { ...att, id: def.id } : att, hp = curHp(def);
        const key = `${a.uid}|${a.id}|${a.status || ''}|${def.uid}|${def.id}|${def.status || ''}|${ally ? 1 : 0}`;
        let list = sure.get(key);
        if (!list) {
          list = [];
          const types = G.DEX[def.id].types, k = ally ? 1 : foeDamage(b);
          for (const [lv, mk] of G.learnOf(a)) {
            if (lv > a.level || C.MOVE_BLACKLIST.includes(mk)) continue;
            const mv = MOVES[mk], power = mv ? G.movePower(mk, a) : 0;
            if (power <= 0) continue;
            const m = { key: mk, name: mv.name, type: mv.type, cat: mv.cat, power, acc: G.moveAcc(mk, a) }, eff = typeEff(mv.type, types);
            if (eff === 0) continue;
            const dmg = damage(a, def, { ...m, power: G.minPower(mk) }, eff, false, 0.85);
            list.push([m, ally ? dmg : Math.max(1, Math.round(dmg * k))]);
          }
          sure.set(key, list);
        }
        let best = null;
        for (const [m, dmg] of list) if (!(dmg < hp) && (!best || m.acc > best.acc || (m.acc === best.acc && m.power > best.power))) best = m;
        return best && { att: a, mv: best };
      }

      // Statuses: a boss's resistance growing with each landed, its sleep and freeze fading
      const resist = (n) => Math.max(C.STATUS_RESIST.FLOOR, C.STATUS_RESIST.STEP ** n);
      const resistAvg = () => { const n = C.STATUS_RESIST.EDGE_LANDS; let s = 0; for (let i = 0; i < n; i++) s += resist(i); return s / n; };
      const resisted = (s) => C.STATUS_RESIST.ON.includes(s);
      const chanceMult = (mon, b, s) => (mon?.elite ? C.ELITE.RESIST[mon.elite] ?? 1 : 1) * (resisted(s) ? (b ? resist(b.sr?.[mon.uid] || 0) : resistAvg()) : 1);
      const fade = (s, n) => { const f = C.BOSS_STATUS.FADE?.[s]; return f?.length ? f[Math.min(n, f.length) - 1] : null; };
      function landed(b, mon, s) {
        if (!resisted(s)) return;
        const n = (b.sr ||= {})[mon.uid] = (b.sr[mon.uid] || 0) + 1, cap = mon.rageMax != null && fade(s, n);
        if (cap) { mon.stCap = cap; if (s === 'sleep') mon.sleep = 1 + Math.floor(rnd() * cap); }
      }
      const paraTurns = (mon) => mon.stCap ?? C.STATUS_FX.PARA_TURNS;
      const bossHurt = (mon) => (mon.elite ? C.ELITE.HURT[mon.elite] ?? C.BOSS_STATUS.HURT : C.BOSS_STATUS.HURT);

      // Who is where
      const alive = () => teamList.filter((m) => curHp(m) > 0);
      const enemiesUp = (b) => b.enemies.filter((m) => m.hp > 0);
      const alliesIn = (b) => b.allies.map((u) => getMon(u)).filter((m) => m && curHp(m) > 0 && inTeam.includes(m.uid));
      const foesIn = (b) => b.foes.map((u) => b.enemies.find((m) => m.uid === u)).filter((m) => m && m.hp > 0);
      const foeSlots = (b) => b.foeSlots || Math.min(b.slots, 3);

      // Sending in: the team ordered by matchup (how many hits each side needs), the Pokémon picked first
      function matchup(mon, foe) {
        const key = `${mon.uid}|${mon.id}|${mon.level}|${mon.rank || 0}|${foe.uid}|${foe.id}`;
        let v = memo.get(key);
        if (v == null) {
          const calm = (m) => (m.status ? { ...m, status: null } : m);
          const hits = (a, d, hp) => {
            a = calm(a); d = calm(d);
            const x = a.id === DITTO && d.id !== DITTO ? { ...a, id: d.id } : a, mv = bestMove(x, d);
            const eff = mv.power <= 0 ? 0 : mv.typeless ? 1 : typeEff(mv.type, G.DEX[d.id].types);
            const per = eff ? damage(x, d, mv, eff, false, 0.925) * (mv.acc ?? 100) / 100 : 0;
            return per > 0 ? Math.max(1, hp / per) : 1e3;
          };
          v = Math.log2(hits(foe, mon, maxHp(mon)) / hits(mon, foe, maxHp(foe)));
          memo.set(key, v);
        }
        return v;
      }
      function order(mons, foes, cur = []) {
        if (S.autoSwitch === false || !foes.length) return mons;
        const s = (m) => foes.reduce((t, f) => t + matchup(m, f), 0) / foes.length + (cur.includes(m.uid) ? 0.1 : 0);
        return mons.map((m, i) => ({ m, i, s: s(m) })).sort((x, y) => y.s - x.s || x.i - y.i).map((x) => x.m);
      }
      function fill(slots, want, n) {
        const out = [];
        for (let i = 0; i < n; i++) {
          const cur = slots[i];
          if (cur && want.includes(cur)) continue;
          const next = want.find((u) => !slots.includes(u)) || null;
          if (next || cur) { slots[i] = next; out.push({ slot: i, out: cur || null, uid: next }); }
        }
        while (slots.length && !slots[slots.length - 1]) slots.pop();
        return out;
      }
      function sendIn(b) {
        const ev = [], foes = enemiesUp(b).slice(0, foeSlots(b));
        let mons = order(alive(), foes, b.allies);
        const pk = mons.find((m) => m.uid === b.pick);
        if (pk) mons = [pk, ...mons.filter((m) => m !== pk)];
        for (const x of fill(b.allies, mons.slice(0, b.slots).map((m) => m.uid), b.slots)) {
          const was = x.out && getMon(x.out);
          if (was) delete was.confused;
          ev.push({ type: 'send', side: 'ally', ...x, outKo: !was || curHp(was) <= 0 || !inTeam.includes(was.uid) });
        }
        const n = foeSlots(b);
        for (const x of fill(b.foes, enemiesUp(b).slice(0, n).map((m) => m.uid), n)) ev.push({ type: 'send', side: 'enemy', ...x, outKo: true });
        if (ev.length) b.queue = b.queue.filter((q) => (q.side === 'ally' ? b.allies : b.foes).includes(q.uid));
        return ev;
      }

      // A turn's order (fastest first, a tie drawn on), an ally's target
      function queue(b) {
        const spe = (m) => statsOf(m).spe * (m.status === 'paralysis' ? 0.25 : 1), q = alliesIn(b).map((m) => ({ side: 'ally', uid: m.uid, spe: spe(m) }));
        for (const m of foesIn(b)) q.push({ side: 'enemy', uid: m.uid, spe: spe(m) });
        v8sort(q, (x, y) => y.spe - x.spe || (ties++, rnd() - 0.5), takesRun[Math.min(q.length, takesRun.length - 1)]);
        b.queue = q.map((x) => ({ side: x.side, uid: x.uid }));
      }
      function target(att, foes) {
        let best = foes[0], top = -1;
        for (const f of foes) {
          const types = G.DEX[f.id].types, mv = bestMove(att.id === DITTO && f.id !== DITTO ? { ...att, id: f.id } : att, f);
          const s = Math.max(0, mv.power) * (mv.typeless ? 1 : typeEff(mv.type, types)) / Math.max(1, f.hp) * (0.95 + rnd() * 0.1);
          if (s > top) { top = s; best = f; }
        }
        return best;
      }

      // Damage taken, a Pokémon down, the end
      function hurt(mon, n) {
        mon.hp = Math.max(0, curHp(mon) - n);
        if (n > 0 && mon.mask) { delete mon.mask; mon.unmasked = true; }
        return mon.hp;
      }
      const reveal = (mon) => (mon.unmasked ? (delete mon.unmasked, [{ type: 'reveal', uid: mon.uid }]) : []);
      function drain(att, r, hpBefore) {
        const k = C.DRAIN[r.move.key], got = Math.min(r.damage, hpBefore);
        if (!k || !got || curHp(att) <= 0) return;
        const n = Math.min(maxHp(att) - curHp(att), Math.max(1, Math.ceil(maxHp(att) * k)));
        if (n > 0) { att.hp = curHp(att) + n; Object.assign(r, { drain: n, attHp: att.hp }); }
      }
      // The foe down: a spirit or a Pokémon that cannot be caught leaves calm (won); a veiled one flees (lost, as
      // btTrial counts it); else the fight is won
      function foeDown(b, mon) {
        const dex = G.DEX[mon.id], flees = ((dex.legendary || dex.mythical) && !b.event && !b.zone && !b.roam) || !!mon.veiled || !!mon.spirit;
        ended = mon.spirit || mon.nocatch || !flees ? 'win' : 'lose';
        adv.battle = null;
        return [{ type: ended === 'win' ? 'victory' : 'fled' }];
      }
      function ko(b, mon, mine) {
        if (curHp(mon) > 0) return [];
        if (!mine) return enemiesUp(b).length ? [] : foeDown(b, mon);
        const ev = [{ type: 'allyKo', uid: mon.uid }];
        if (!alive().length) { ended = 'lose'; adv.battle = null; ev.push({ type: 'defeat' }); }
        return ev;
      }

      // An action: a status first (asleep, frozen, paralysed, confused), the attack or status move, burn or poison after
      function before(b, mon, mine) {
        const ev = [], e = { type: 'status', uid: mon.uid, side: mine ? 'ally' : 'enemy' };
        if ((mon.status === 'sleep' || mon.status === 'freeze') && !mine && mon.rageMax != null) {
          const s = mon.status, lost = mon.lost || 0;
          if (lost < Math.min(C.BOSS_STATUS.LOCK_MAX, mon.stCap ?? Infinity) && (s === 'sleep' ? lost < mon.sleep : rnd() >= C.THAW_CHANCE)) { mon.lost = lost + 1; return { ev: [{ ...e, status: s, what: 'stuck' }], skip: true }; }
          unstatus(mon); ev.push({ ...e, status: s, what: 'end' });
        } else if (mon.status === 'sleep') {
          if (mon.sleep > 0) { mon.sleep--; return { ev: [{ ...e, status: 'sleep', what: 'stuck' }], skip: true }; }
          delete mon.status; delete mon.sleep; ev.push({ ...e, status: 'sleep', what: 'end' });
        } else if (mon.status === 'freeze') {
          if (rnd() >= C.THAW_CHANCE) return { ev: [{ ...e, status: 'freeze', what: 'stuck' }], skip: true };
          delete mon.status; ev.push({ ...e, status: 'freeze', what: 'end' });
        } else if (mon.status === 'paralysis' && ((mon.bit = (mon.bit || 0) + 1), rnd() < C.FULL_PARA_CHANCE)) return { ev: [{ ...e, status: 'paralysis', what: 'stuck' }], skip: true };
        if (mon.confused) {
          if (--mon.confused <= 0) { delete mon.confused; ev.push({ ...e, status: 'confusion', what: 'end' }); }
          else if (rnd() < C.CONFUSION_SELF_HIT) {
            const s = statsOf(mon), n = Math.max(1, Math.floor((2 * lvl(mon) / 5 + 2) * 40 * s.atk / s.def / 50 + 2));
            b.calm = 0;
            ev.push({ ...e, status: 'confusion', what: 'hurt', damage: n, hp: hurt(mon, n) }, ...ko(b, mon, mine));
            return { ev, skip: true };
          }
        }
        return { ev, skip: false };
      }
      function unstatus(mon) { delete mon.status; delete mon.sleep; delete mon.lost; delete mon.stCap; if (mon.rageMax != null) mon.lockCd = C.BOSS_STATUS.LOCK_CD + 1; }
      function after(b, mon, mine) {
        if (mon.status === 'paralysis') {
          const n = paraTurns(mon);
          if (!n || (mon.bit || 0) < n) return [];
          delete mon.status; delete mon.bit; delete mon.stCap;
          return [{ type: 'status', uid: mon.uid, side: mine ? 'ally' : 'enemy', status: 'paralysis', what: 'end' }];
        }
        if (mon.status !== 'burn' && mon.status !== 'poison') return [];
        const boss = !mine && (b.boss || mon.rageMax != null), n = Math.max(1, Math.floor(maxHp(mon) / (boss ? bossHurt(mon) : 8)));
        b.calm = 0;
        const e = { type: 'status', uid: mon.uid, side: mine ? 'ally' : 'enemy', status: mon.status };
        const ev = [{ ...e, what: 'hurt', damage: n, hp: hurt(mon, n) }, ...ko(b, mon, mine)], turns = boss ? C.BOSS_STATUS.DOT_TURNS : C.STATUS_FX.DOT_TURNS;
        mon.bit = (mon.bit || 0) + 1;
        if (turns && mon.bit >= turns && curHp(mon) > 0) { delete mon.status; delete mon.bit; ev.push({ ...e, what: 'end' }); }
        return ev;
      }
      function statusMove(att, def) {
        let out = null;
        const types = G.DEX[def.id].types;
        for (const [lv, key] of G.learnOf(att)) {
          if (lv > att.level || G.movePower(key) > 0) continue;
          const fx = ST.MOVES[key];
          if (fx && MOVES[key] && ST.canGet(def, fx[0]) && typeEff(MOVES[key].type, types, true) !== 0) out = { key, status: fx[0], chance: Math.min(MOVES[key].acc || fx[1], ST.capOf(key)) };
        }
        return out;
      }
      function landEffect(b, def, r) { // after damage: a fire move thaws, a move's status lands
        if (def.status === 'freeze' && r.move.type === 'fire') { unstatus(def); r.thaw = true; }
        const fx = ST.effectOf(r.move.key);
        if (fx && rnd() * 100 < fx.chance * chanceMult(def, b, fx.status) && ST.canGet(def, fx.status)) { ST.inflict(def, fx.status); landed(b, def, fx.status); r.inflict = fx.status; }
      }
      function attack(b, att, def, mine) {
        const e = { type: 'attack', side: mine ? 'ally' : 'enemy', uid: att.uid, target: def.uid }, fin = finisher(b, att, def, mine), sm = !fin && statusMove(att, def);
        if (sm && (rnd() < C.STATUS_MOVE_CHANCE || bestMove(att.id === DITTO && def.id !== DITTO ? { ...att, id: def.id } : att, def).typeless)) {
          const mv = MOVES[sm.key], r = { move: { key: sm.key, type: mv.type, power: 0, acc: sm.chance }, damage: 0, miss: false, crit: false, eff: 1, statusMove: true };
          if (typeEff(mv.type, G.DEX[def.id].types, true) === 0) r.eff = 0;
          else if (rnd() * 100 >= sm.chance * chanceMult(def, b, sm.status)) r.miss = true;
          else { ST.inflict(def, sm.status); landed(b, def, sm.status); r.inflict = sm.status; b.calm = 0; }
          return [{ ...e, ...r, hp: curHp(def) }];
        }
        const r = fin ? roll(fin.att, def, fin.mv, att) : roll(att, def);
        if (!mine) scale(r, foeDamage(b));
        if (r.damage) b.calm = 0;
        trimHits(r, def);
        const hp0 = curHp(def);
        hurt(def, r.damage); drain(att, r, hp0);
        if (r.damage && curHp(def) > 0) landEffect(b, def, r);
        return [{ ...e, ...r, hp: curHp(def) }, ...reveal(def), ...ko(b, def, !mine)];
      }

      // The legend's rage: hit, it strikes back, all of the team at once when its rage is full
      function moveFor(att, def, key = null) {
        if (key && MOVES[key] && !(def && typeEff(MOVES[key].type, G.DEX[def.id].types, true) === 0)) {
          const m = MOVES[key];
          return { key, name: m.name, type: m.type, cat: m.cat, power: G.movePower(key, att), acc: G.moveAcc(key, att) };
        }
        const top = def ? bestMove(att, def) : null, dt = def ? G.DEX[def.id].types : [];
        const keys = G.learnOf(att).filter(([lv, k]) => lv <= att.level && !C.MOVE_BLACKLIST.includes(k) && MOVES[k] && G.movePower(k, att) > 0 && k !== top?.key && typeEff(MOVES[k].type, dt, true) !== 0).map(([, k]) => k);
        const own = G.DEX[att.id].types, off = keys.filter((k) => !own.includes(MOVES[k].type));
        const k = (off.length ? off : keys).sort((x, y) => G.movePower(x, att) - G.movePower(y, att))[0];
        if (!k) return top;
        const m = MOVES[k];
        return { key: k, name: m.name, type: m.type, cat: m.cat, power: G.movePower(k, att), acc: G.moveAcc(k, att) };
      }
      function midMove(att, def) {
        const own = G.DEX[att.id].types, dt = G.DEX[def.id].types;
        const keys = [...new Set(G.learnOf(att).filter(([lv, k]) => lv <= att.level && !C.MOVE_BLACKLIST.includes(k) && MOVES[k] && G.movePower(k, att) > 0 && own.includes(MOVES[k].type) && typeEff(MOVES[k].type, dt, true) !== 0).map(([, k]) => k))].sort((x, y) => G.movePower(x, att) - G.movePower(y, att));
        if (!keys.length) return moveFor(att, def);
        const k = keys[(keys.length - 1) >> 1], m = MOVES[k];
        return { key: k, name: m.name, type: m.type, cat: m.cat, power: G.movePower(k, att), acc: G.moveAcc(k, att) };
      }
      function rage(b, done) {
        const boss = foesIn(b).find((m) => m.rageMax);
        if (!boss || !done.some((x) => x.type === 'attack' && x.target === boss.uid && x.damage > 0)) return [];
        if (boss.status === 'sleep' || boss.status === 'freeze') return [];
        if (boss.status === 'paralysis' && rnd() < C.BOSS_STATUS.PARA_BLOCK) return [{ type: 'status', uid: boss.uid, side: 'enemy', status: 'paralysis', what: 'block' }];
        const LEG = C.LEGEND_ZONE, ev = [], z = LZ.get(b.zone) || {};
        boss.rage = Math.min(boss.rageMax, boss.rage + 1);
        const full = boss.rage >= boss.rageMax;
        ev.push({ type: 'rage', uid: boss.uid, rage: boss.rage, full });
        const mons = alliesIn(b);
        if (!mons.length) return ev;
        const strike = (def, k, n) => {
          const dodge = z.burst && typeEff(MOVES[z.burst]?.type, G.DEX[def.id].types, true) === 0;
          const mv = full ? (z.burst && !dodge ? moveFor(boss, def, z.burst) : bestMove(boss, dodge ? def : mons)) : z.counter ? moveFor(boss, def, z.counter) : midMove(boss, def);
          const r = roll(boss, def, mv);
          if (r.damage) { scale(r, (C.ENEMY_DAMAGE.static ?? 1) * (b.power || 1) * k); b.calm = 0; }
          trimHits(r, def); hurt(def, r.damage);
          return { type: 'attack', side: 'enemy', uid: boss.uid, target: def.uid, counter: !full, rage: full, ...(n > 1 ? { zone: true } : {}), ...r, hp: curHp(def) };
        };
        if (full) {
          boss.rage = 0;
          mons.forEach((def) => ev.push(strike(def, LEG.BURST, mons.length)));
          ev.push({ type: 'rage', uid: boss.uid, rage: 0 });
          for (const def of mons) if (adv.battle === b) ev.push(...ko(b, def, true));
        } else {
          const def = pick(mons);
          ev.push(strike(def, LEG.COUNTER, 1));
          if (adv.battle === b) ev.push(...ko(b, def, true));
        }
        return ev;
      }

      // A step of the fight: the game's step, its battle branch
      function step() {
        const b = adv.battle;
        if (!b) return [];
        if (!teamList.length) return [{ type: 'noTeam' }];
        if (!b.allies) Object.assign(b, { slots: 1, calm: 0, allies: [], foes: [], queue: [] });
        if (b.enemies?.length && !enemiesUp(b).length) return foeDown(b, b.enemies[b.enemies.length - 1]);
        const sent = sendIn(b);
        if (sent.some((x) => x.uid)) return sent;
        if (sent.length) return [...sent, ...step()];
        if (!b.queue.length) {
          b.turn++;
          for (const m of b.enemies) if (m.lockCd > 0) m.lockCd--;
          // drawn out: an Elite fight is lost however the health stands, the game's defeat
          if (++b.calm > C.STALL_ROUNDS || b.turn > C.MAX_ROUNDS) { ended = 'lose'; adv.battle = null; return [{ type: 'defeat', reason: 'stall' }]; }
          queue(b);
        }
        const q = b.queue.shift();
        if (!q) return [];
        const mine = q.side === 'ally', mon = mine ? getMon(q.uid) : b.enemies.find((m) => m.uid === q.uid), foes = mine ? foesIn(b) : alliesIn(b);
        if (!mon || curHp(mon) <= 0 || !(mine ? b.allies : b.foes).includes(mon.uid) || !foes.length) return step();
        const pre = before(b, mon, mine), ev = pre.ev;
        if (!pre.skip) ev.push(...attack(b, mon, mine ? target(mon, foes) : pick(foes), mine));
        if (adv.battle === b && curHp(mon) > 0) ev.push(...after(b, mon, mine));
        if (mine && adv.battle === b && !pre.skip) ev.push(...rage(b, ev));
        return ev;
      }

      let steps = 0;
      while (!ended && adv.battle && steps < max) { step(); steps++; }
      return { win: ended === 'win', end: ended, steps, ties };
    }
    return { run };
  }
  // The battle port of the page: made on the first Elite run; null where there is none, or once turned off (btTrial)
  let btEng;
  function btEngine() {
    if (btEng === undefined) { try { btEng = btMakeEngine(); } catch { btEng = null; } }
    return btEng;
  }
  // ---- Move bans (game v0.6.x) ----
  // On its moves screen a Pokémon can have moves set aside (S.mons[].ban; a team's copy reads its own Pokémon's): the
  // game leaves them out of every battle that Pokémon plays (Game.learnOf), unless that leaves it no damaging move it
  // knows, when it plays them all. It hits with its most effective damaging move, and now and then uses a status move
  // first while the foe can get that status: so against a boss a weaker move that can burn or poison it can do more,
  // the boss's health worn down each turn and its attack cut. Once the best team of a fight with one foe is found (a
  // legend zone, an Elite tier, a Mega Raid), each of its Pokémon in turn tries its damaging moves cut to those that can
  // burn or poison this foe, and its status moves cut to those that burn or poison, or to those that paralyse (other
  // cuts did no better on the game's legends). Of a Pokémon's cuts the one winning most of the shown runs is kept when
  // it wins BT_BAN_GAIN more than without, those of the Pokémon before kept and the bans each holds already as well;
  // none starts once BT_BAN_MS have gone. Picked as the best of the shown runs, they can be ahead there by luck: so
  // those kept are played again on twice as many runs past them (from BT_BAN_FRESH) beside the team without, and offered
  // only when they win BT_BAN_SURE more there, with their chances on those runs.
  const BT_BAN_GAIN = 3, BT_BAN_SURE = 5, BT_BAN_MS = 20000, BT_BAN_FRESH = 2000, BT_BAN_DOT = ['burn', 'poison'];
  const btBanFight = (f) => (f.kind === 'zone' || f.kind === 'elite' || f.kind === 'mraid' || f.kind === 'mch') && f.foe != null;
  const strList = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
  // The cuts a Pokémon can try against a fight's foe, its own bans (own) left as they are: each the moves it sets aside
  // (ban) and those it keeps (keep), of its damaging moves (k 'd') or of its status moves (k 's'); none cutting nothing
  function btBanWays(f, m, own = []) {
    const G = NS.Game, ST = NS.STATUS, foe = { id: f.foe };
    if (!ST?.MOVES || typeof ST.canGet !== 'function' || typeof G.learnAllOf !== 'function' || typeof G.movePower !== 'function') return [];
    const fx = (k) => ST.MOVES[k] || null, gets = (s) => { try { return !!ST.canGet(foe, s); } catch { return false; } };
    const hits = (k) => { try { return G.movePower(k, m) > 0; } catch { return false; } };
    let known;
    try { known = [...new Set((G.learnAllOf(m) || []).filter((x) => x[0] <= (+m.level || 1)).map((x) => x[1]))].filter((k) => !own.includes(k)); } catch { return []; }
    const dmg = known.filter(hits), st = known.filter((k) => !hits(k) && fx(k)), out = [];
    for (const [k, list, want] of [['d', dmg, BT_BAN_DOT], ['s', st, BT_BAN_DOT], ['s', st, ['paralysis']]]) {
      const keep = list.filter((x) => want.includes(fx(x)?.[0]) && gets(fx(x)[0]));
      if (keep.length && keep.length < list.length) out.push({ k, ban: list.filter((x) => !keep.includes(x)), keep });
    }
    return out;
  }
  // The cuts kept for a team (as above), each Pokémon as mons holds it, from the shown runs it wins without (was):
  // { bans: uid → { ban: all it would set aside, its own too; cut: those cut; k, keep }, wins, was: of the n runs past
  // the shown ones }; else null
  async function btBanTry(f, job, base, mons, team, nf, when, was) {
    const t0 = Date.now(), own = (u) => strList(mons.get(u)?.ban);
    const ways = team.map((u) => [u, mons.get(u) ? btBanWays(f, mons.get(u), own(u)) : []]);
    const tries = ways.reduce((s, [, w]) => s + w.length, 0);
    if (!tries) return null;
    job.total = job.runs + (tries + 4) * nf;
    // Each set of cuts on a player of its own, as a player keeps a team's runs whatever its Pokémon hold
    const wins = async (cut, from, n = nf) => {
      const held = new Map(mons);
      for (const [u, w] of Object.entries(cut)) held.set(u, { ...mons.get(u), ban: [...own(u), ...w.ban] });
      return (await btPlayer(f, job, base, held, when).play.final(team, n, from)).wins;
    };
    let cut = {}, now = was;
    for (const [u, list] of ways) {
      let pick = null;
      for (const w of list) {
        if (Date.now() - t0 > BT_BAN_MS) break;
        const c = { ...cut, [u]: w }, n = await wins(c, 1000);
        if (!pick || n > pick.n) pick = { c, n };
      }
      if (pick && pick.n >= now + BT_BAN_GAIN) { cut = pick.c; now = pick.n; }
    }
    if (!Object.keys(cut).length) return null;
    const n = 2 * nf, fresh = await wins(cut, BT_BAN_FRESH, n), plain = await wins({}, BT_BAN_FRESH, n);
    if (fresh < plain + BT_BAN_SURE) return null;
    const bans = Object.fromEntries(Object.entries(cut).map(([u, w]) => [u, { ban: [...new Set([...own(u), ...w.ban])], cut: w.ban, k: w.k, keep: w.keep }]));
    return { bans, wins: fresh, was: plain, n };
  }
  // ---- Bans set by Apply bans ----
  // Apply bans (btApply with bans) puts the best team in and sets on those Pokémon the bans it was worked out with,
  // once, as the game's moves screen sets bans. Nothing changes them after: those Pokémon fight so everywhere. banSet
  // keeps what each had and what was set, so Put back gives each what it had while its bans are still those set; one
  // changed by hand since is yours, and left as you set it.
  const banSame = (a, b) => { const x = strList(a), y = strList(b); return x.length === y.length && x.every((k) => y.includes(k)); };
  function banSetOf(v) {
    const out = {};
    for (const [u, o] of Object.entries(v && typeof v === 'object' ? v : {})) {
      if (o && typeof o === 'object') out[u] = { was: strList(o.was), set: strList(o.set), k: o.k === 's' ? 's' : 'd', keep: strList(o.keep) };
    }
    return out;
  }
  let banSet = banSetOf(store.get('banSet', {}));
  // Each Pokémon's bans as when worked out, or those to set: else its chances were of other bans
  const banFits = (bans) => Object.entries(bans).every(([u, w]) => {
    const b = strList(NS.Game.getMon(u)?.ban);
    return banSame(b, w.ban) || banSame(b, w.ban.filter((k) => !w.cut.includes(k)));
  });
  // As the game's moves screen sets them (none left, no list); saved by the caller, then its screens told (banTold)
  const banPut = (m, list) => { m.ban = list.length ? [...list] : undefined; };
  const banTold = (uids) => { for (const u of uids) try { window.dispatchEvent(new CustomEvent('mon-moves', { detail: u })); } catch {} };
  // Sets the bans, giving those Pokémon changed; one already holding them is left as it is
  function banApply(bans) {
    const G = NS.Game, done = [];
    for (const [u, o] of Object.entries(banSet)) { const m = G.getMon(u); if (m && !banSame(m.ban, o.set)) delete banSet[u]; }
    for (const [u, w] of Object.entries(bans)) {
      const m = G.getMon(u);
      if (!m || banSame(m.ban, w.ban)) continue;
      banSet[u] = { was: banSet[u]?.was || strList(m.ban), set: [...w.ban], k: w.k, keep: w.keep };
      banPut(m, w.ban); done.push(u);
    }
    store.set('banSet', banSet);
    return done;
  }
  // Those of uids whose bans are still those Apply bans set
  const banMine = (uids) => uids.filter((u) => { const o = banSet[u], m = o && NS.Game.getMon(u); return !!m && banSame(m.ban, o.set); });
  // Put back: each of those gets the bans it had
  function banUndo(uids) {
    const done = banMine(uids);
    for (const u of done) { banPut(NS.Game.getMon(u), banSet[u].was); delete banSet[u]; }
    store.set('banSet', banSet);
    if (!done.length) return;
    NS.Game.save();
    banTold(done);
  }
  // ---- The gym planner ----
  // Pokémon trained up to a level cap, as copies: one below it at the cap (the game gives no experience past it), then
  // evolved there while the game's own check (Game.levelEvolutions, asked on a copy of the save holding these and the
  // others given) has it evolve and its line has no other way on. A branching line, or one going on by an item, a trade,
  // friendship or a flip, keeps its species, as does one the game holds back (a ranked Pokémon, a time of day or
  // weather not met now).
  function btTrain(list, cap, others = [], state = null) {
    const G = NS.Game, EV = NS.EVOLUTIONS || {}, flip = NS.CONFIG.FLIP_EVOLUTIONS || {};
    const out = list.map((m) => ({ ...m })), up = out.filter((m) => (+m.level || 1) < cap);
    for (const m of up) { m.level = cap; m.xp = 0; delete m.hp; delete m.status; }
    if (!up.length) return out;
    G.sandbox({ ...(state || JSON.parse(JSON.stringify(G.S))), mons: [...others, ...out] }, () => {
      for (const m of up) {
        for (let k = 0; k < 3; k++) {
          const ways = (EV[m.id] || []).filter((e) => !flip[e.to]);
          if (ways.length !== 1 || !ways[0].level) break;
          let ev = [];
          try { ev = G.levelEvolutions(m) || []; } catch {}
          if (ev.length !== 1 || !Number.isInteger(ev[0]?.to)) break;
          m.id = ev[0].to;
        }
      }
    });
    return out;
  }
  // What you can get on the way to a gym, from the chapter played to the gym's, each species once, the first way met:
  // the chapters' wild Pokémon and fixed encounters where the Pokédex finds them (a phenomenon's alone left out, as
  // rare), their single gifts not taken yet, their fossils revived and their towns' trades not made yet. Each kept with
  // how it is got, in the Pokédex's own shapes.
  function btGymSources(f) {
    const ST = NS.STORY, CH = ST.CHAPTERS, adv = ADV(), out = new Map(), done = NS.Game.S.npcTrades || [];
    const add = (id, how) => { if (Number.isInteger(id) && id > 0 && !out.has(id)) out.set(id, how); };
    for (let ch = Math.min(adv.chapter | 0, f.ch); ch <= f.ch; ch++) {
      if (!CH[ch] || !regionOpen(regionOfCh(ch))) continue;
      for (const [id, s] of chapterSpots(ch)) if (!s.ph) add(id, { k: 'spot', ch, s });
      for (const s of CH[ch].steps || []) {
        const g = s.kind === 'gift' ? s.gift : null;
        if (g?.choices?.length === 1 && !(g.key && adv.gifts?.[g.key])) add(g.choices[0], { k: 'gift', ch, s });
        if (s.kind === 'trade') for (const [item, id] of s.offers || []) add(id, { k: 'fossil', ch, s, item });
        if (s.kind === 'heal') for (const [give, id] of ST.TOWN_TRADES?.[s.name] || []) if (!done.includes(`${give}>${id}`)) add(id, { k: 'trade', ch, place: s.name, give });
      }
    }
    return out;
  }
  // The gifts with a choice before a gym not taken yet: each its chapter, step and options (a starter's branch as the
  // game's own gift gives it now)
  function btGymGifts(f) {
    const CH = NS.STORY.CHAPTERS, adv = ADV(), out = [];
    for (let ch = 0; ch <= f.ch; ch++) {
      if (!CH[ch] || !regionOpen(regionOfCh(ch))) continue;
      for (const s of CH[ch].steps || []) {
        const g = s.kind === 'gift' ? s.gift : null;
        if (g?.choices?.length > 1 && !(g.key && adv.gifts?.[g.key])) out.push({ ch, s, key: g.key, choices: g.choices.filter(Number.isInteger) });
      }
    }
    return out;
  }
  // A Pokémon you do not have, as the game makes one (Game.makeMon's shape, with no moves stored, so its battles take
  // the moves its species learns by its level, as the game does for any): a uid of the panel's own, which never
  // matches the game's (letters and digits only), filed under the region of the chapter it is got in (ch), as the game
  // files a catch or a gift under the region played and a regional form under its own; an expedition's rules go by it
  let btHypoN = 0;
  const btHypo = (id, ch) => ({ uid: `cc-plan-${++btHypoN}`, id, reg: NS.FORMS?.regionOf?.(id) || regionOfCh(ch), level: 1, xp: 0, caughtAt: Date.now(), shiny: false });
  // A gym planned: (a) the team in place and (b) the best team in the box at their levels, as for any fight (Apply puts
  // (b) in); (c) the team with the box trained to the gym's level cap (btTrain) winning the most runs and, of those
  // doing as well, the strongest by its stats there, then needing the least training (the experience each lacks to the
  // cap, Game.xpForNext, else the levels), (b) tried first; searched on a player holding the trained box and the
  // Pokémon you could add. (c)'s team is played at its levels too, as (a) and (b) are: Apply can put it in, to be
  // trained, and it is then the team in place; (a) and (b) are played trained too, to show the team in place's chance
  // at the cap beside (c)'s, and the team in place trained is (c) when it wins more of those runs. Then each of those in
  // that team, taking the place that does best (or a free one), as a search's swaps do (btTop): the options of each
  // gift with a choice before the gym, and of what you can get on the way (btGymSources), each trained to the cap,
  // those whose species the trained box holds already, of those that may fight it, left out; those you can get now
  // (nowOf) first, the BT_PLAN_TRY strongest by the game's matchup reckoning.
  // Played on the runs (c) is shown on; of those adding runs won, three are recommended: those you can get now first,
  // then by the runs they add in tenths, then the fewest battles a catch takes (how often it is met, times the one
  // ball's chance; a gift, fossil or trade none). With (c) winning all of them, none is: nothing more can help. The
  // tries stop starting once BT_PLAN_MS have gone.
  const BT_PLAN_TRY = 6, BT_PLAN_CAP = 12000, BT_PLAN_MS = 20000, BT_PLAN_SHOW = 3;
  async function btGymPlan(f, job) {
    const G = NS.Game, part = (k) => { job.part = [k, 3]; job.runs = 0; job.total = 0; };
    part(0);
    const now0 = btPlayer(f, job, JSON.parse(JSON.stringify(G.S)));
    const res = await btSearch(f, job, { cap: BT_PLAN_CAP, play: now0 });
    if (!res.best) return res;
    part(1);
    const base = JSON.parse(JSON.stringify(G.S)), copy = JSON.parse(JSON.stringify(G.S)), foes = btFoes(f);
    const orig = [...(base.mons || []), ...(base.under?.slots || []).flatMap((s) => (Array.isArray(s?.mons) ? s.mons : []))].filter(Boolean);
    const box = btTrain(orig, f.cap, [], copy), xpOk = typeof G.xpForNext === 'function';
    const lacks = (m) => {
      const lv = +m.level || 1;
      if (lv >= f.cap) return 0;
      if (!xpOk) return f.cap - lv;
      let xp = -(+m.xp || 0);
      try { for (let L = lv; L < f.cap; L++) xp += +G.xpForNext(L, m) || 0; } catch {}
      return Math.max(1, xp);
    };
    const cost = new Map(orig.map((m) => [m.uid, lacks(m)]));
    const has = new Set(box.filter((m) => btCan(f, m)).map((m) => m.id)), gifts = btGymGifts(f), src = [...btGymSources(f)], reached = ADV()?.unlocked | 0;
    const hypos = btTrain([...gifts.flatMap((g) => g.choices.map((id) => btHypo(id, g.ch))), ...src.map(([id, how]) => btHypo(id, how.ch))], f.cap, box, copy);
    const opts = gifts.map((g) => ({ ...g, options: g.choices.map((id) => ({ id, mon: hypos.shift() })) }));
    // Can be got now: a chapter reached, and a spot on now, a fossil's item held, a trade's Pokémon to give had; and
    // for a spot, the one ball's chance on it and the catches a battle gives
    const nowOf = (how) => how.ch <= reached && (how.k === 'spot' ? !!how.s?.on : how.k === 'fossil' ? heldCount(how.item) > 0 : how.k === 'trade' ? (G.S.mons || []).some((m) => m?.id === how.give) : true);
    const chanceOf = (c) => { try { return c.how.k === 'spot' ? catchChance(c.id, 1) || null : null; } catch { return null; } };
    const rateOf = (c) => { if (c.how.k !== 'spot') return Infinity; try { return shownRate(c.how.s) * (c.chance || 1); } catch { return 0; } };
    const seen = new Set(), cands = src.map(([id, how]) => ({ id, how, mon: hypos.shift() }))
      .filter((c) => !has.has(c.mon.id) && btCan(f, c.mon) && !seen.has(c.mon.id) && seen.add(c.mon.id))
      .map((c) => { const x = { ...c, value: +btParts(c.mon, foes).value || 0, now: nowOf(c.how), chance: chanceOf(c) }; x.rate = rateOf(x); return x; })
      .sort((a, b) => b.now - a.now || b.value - a.value).slice(0, BT_PLAN_TRY);
    const all = [...box, ...opts.flatMap((g) => g.options.map((o) => o.mon)), ...cands.map((c) => c.mon)], player = btPlayer(f, job, base, new Map(all.map((m) => [m.uid, m])));
    const top = await btSearch(f, job, { box, play: player, cap: BT_PLAN_CAP, sure: true, cost, starts: [res.best.uids], cands: res.best.uids });
    const out = { ...res, plan: true, cap: f.cap, at: Date.now() };
    if (!top.best) return out;
    // The team in place, and the best now when it wins some (Apply then offered for it), trained as well, by team: the
    // card shows the team in place's beside (c), Apply making either the team in place
    out.atCap = {};
    for (const x of [res.now, res.best?.wins ? res.best : null]) {
      const k = x?.uids?.join();
      if (!k || k === top.best.uids.join() || out.atCap[k]) continue;
      out.atCap[k] = { ...(await player.play.final(x.uids, BT_FINAL)), mons: x.uids.map((u) => player.mons.get(u)) };
    }
    // The team in place trained stands for (c) when it wins more of the runs shown, or, when neither wins any, comes
    // closer: what is offered never does worse there than the team you have (as btSearch's best against it)
    const held = res.now ? out.atCap[res.now.uids.join()] : null;
    const stays = !!held && (held.wins > top.best.wins || (!held.wins && !top.best.wins && held.prog > top.best.prog));
    const pick = stays ? held : { ...top.best, mons: top.best.uids.map((u) => player.mons.get(u)) };
    out.trained = pick;
    out.trainedNow = stays ? res.now : await now0.play.final(pick.uids, BT_FINAL);
    part(2);
    const T = pick.uids, size = btSize(f), full = pick.wins === pick.n;
    const tries = [...opts.flatMap((g) => g.options), ...(full ? [] : cands)], per = Math.min(size, T.length + 1);
    job.total = tries.length * (per * BT_SCREEN + Math.min(BT_KEEP, per) * BT_CONFIRM + BT_FINAL);
    const t0 = Date.now();
    for (const x of tries) {
      if (Date.now() - t0 > BT_PLAN_MS) { out.cut = true; break; }
      const teams = [...(T.length < size ? [[...T, x.mon.uid]] : []), ...T.map((_, i) => T.map((u, j) => (j === i ? x.mon.uid : u)))].filter((t) => btFits(f, t, all));
      if (!teams.length) continue;
      const won = await btTop(teams, player.score, (a, b) => a.s > b.s, BT_SCREEN, BT_CONFIRM);
      x.res = await player.play.final(won.team, BT_FINAL);
    }
    const gain = (x) => x.res.wins - pick.wins, tenths = (x) => Math.round((10 * gain(x)) / Math.max(1, x.res.n)), battles = (x) => (x.rate > 0 ? 1 / x.rate : Infinity);
    out.full = full;
    out.catches = cands.filter((c) => c.res && gain(c) > 0)
      .sort((a, b) => b.now - a.now || tenths(b) - tenths(a) || battles(a) - battles(b) || gain(b) - gain(a) || b.res.prog - a.res.prog).slice(0, BT_PLAN_SHOW)
      .map((c) => ({ id: c.id, how: c.how, mon: c.mon, ...c.res, gain: gain(c), now: c.now, chance: c.chance }));
    out.gifts = opts.map((g) => {
      const options = g.options.filter((o) => o.res).map((o) => ({ id: o.id, mon: o.mon, ...o.res }));
      const top1 = options.reduce((a, o) => (!a || o.wins > a.wins || (o.wins === a.wins && o.prog > a.prog) ? o : a), null);
      // The best when it wins more than another, or comes closer when none wins
      const best = top1 && options.some((o) => o.wins < top1.wins || (!top1.wins && o.prog < top1.prog)) ? top1.id : null;
      return { ch: g.ch, s: g.s, key: g.key, options, best };
    }).filter((g) => g.options.length);
    out.at = Date.now();
    return out;
  }
  // The Pokéblock boss: the game settles its attack from the day and the team in order (BlocBoss.plan, which its attack
  // plays), so a team is worked out once, exactly. Ranked by how far the boss is taken (bars emptied, then the share of
  // the last one), then fewer out on an expedition, then damage. Each place takes each of the strongest by matchup and
  // the places swap, as the order sets when each strikes and the attack's dice.
  async function btBlocSearch(f, job) {
    const BB = NS.BlocBoss, pool = await btPool(f, btFoes(f), job), size = Math.min(btSize(f), pool.length), now = btTeamNow(f);
    if (!size) return { none: true, at: Date.now() };
    const done = new Map();
    let slice = Date.now();
    const play = async (team) => {
      const key = team.join();
      if (!done.has(key)) {
        if (job.stop) throw new Error('stopped');
        const r = BB.plan(team.map(btMon), f.day);
        done.set(key, { uids: team, step: r.step, pct: r.pct, dmg: r.dmg, items: r.items || {} });
        job.runs++;
        if (Date.now() - slice > 30) { await btYield(); slice = Date.now(); }
      }
      return done.get(key);
    };
    const away = new Set(pool.filter((p) => p.out).map((p) => p.mon.uid)), outN = (team) => team.filter((u) => away.has(u)).length;
    const far = (x) => x.step + 1 - x.pct;
    const better = (x, y) => !y || far(x) > far(y) + 1e-9 || (far(x) > far(y) - 1e-9 && (outN(x.uids) < outN(y.uids) || (outN(x.uids) === outN(y.uids) && x.dmg > y.dmg)));
    const fill = (start, home = false) => {
      const team = [];
      for (const u of [...start, ...pool.filter((p) => !(home && p.out)).map((p) => p.mon.uid)]) if (team.length < size && !team.includes(u)) team.push(u);
      return team;
    };
    let best = null;
    for (const t of [now, fill(now), fill([]), fill(now, true)]) if (t.length) { const x = await play(t); if (better(x, best)) best = x; }
    const t0 = Date.now(), short = pool.slice(0, 24).map((p) => p.mon.uid);
    search: for (let pass = 0; pass < 6; pass++) {
      let moved = false;
      const tries = [];
      for (let i = 0; i < best.uids.length; i++) for (const u of short) tries.push({ i, u });
      for (let i = 0; i < best.uids.length; i++) for (let j = i + 1; j < best.uids.length; j++) tries.push({ i, j });
      for (const m of tries) {
        const t = best.uids;
        if (m.u != null && t.includes(m.u)) continue;
        const x = await play(m.u != null ? t.map((v, k) => (k === m.i ? m.u : v)) : t.map((v, k) => (k === m.i ? t[m.j] : k === m.j ? t[m.i] : v)));
        if (better(x, best)) { best = x; moved = true; }
        if (Date.now() - t0 > BT_MS) break search;
      }
      if (!moved) break;
    }
    const cur = now.length ? await play(now) : null;
    return { now: cur, best: cur && !better(best, cur) ? cur : best, pool: pool.length, at: Date.now() };
  }
  // Today's raids as the game's Raids module lists them (one for each region, Kalos once its League is won, or the one
  // drawn for you), each with its boss in the form the game fights it in today (a Vivillon's pattern), today's tries and
  // the Master Ball gauge, and the allies it offers: your friends' pairs first, as the game
  // shows them, from what it has loaded of your friends, then its trainers'. Asked in the game's sandbox on a copy of
  // the save, as the module's getters set their record up in the save and draw a region's trainers the first time; a
  // region whose trainers the game has not drawn in your save yet, or would draw again as it opens (since v0.6.24 for
  // another boss, or with another stat than its trainers' BOT_STATS), waits for you to open it there, as trainers drawn
  // on a copy would not be yours. Kept a few seconds, the list being drawn on each refresh.
  // With the game drawing one raid a day, today's draw as well (btRaidDraw): the raids it can fall on, one for each
  // region whose League you have beaten (the game's lane, those it marks won), each with its boss as fought today; the
  // region drawn once the game has drawn it; whether a reroll is left, or was used.
  let btRaidMemo = null;
  function btRaidDays() {
    const G = NS.Game, RD = NS.Raids, C = NS.CONFIG.RAID, S = G.S, R = S.raids;
    if (!RD?.regions || !C || !(S.adv?.badges?.includes(C.UNLOCK) || R?.ignoreLock)) return [];
    if (btRaidMemo?.S === S && Date.now() - btRaidMemo.at < 5000) return btRaidMemo.list;
    let list = [], draw = null;
    try {
      list = G.sandbox(JSON.parse(JSON.stringify(S)), () => {
        const date = RD.dateKey(), ready = RD.ready();
        try {
          if (ready && RD.drawing?.()) {
            const lane = (RD.lane?.() || []).filter((x) => x.won && x.boss != null).map((x) => ({ reg: x.key, boss: x.boss, form: RD.formOf?.(x.boss, x.key, date) ?? x.boss }));
            draw = { date, lane, drawn: RD.drawn?.() ?? null, reroll: !!RD.canReroll?.(), rerolled: !!RD.rerolledToday?.() };
          }
        } catch { draw = null; }
        return RD.regions().map((r) => {
          const reg = r.key, boss = ready ? RD.bossOn(reg) ?? null : null, bots = R?.bots?.[reg];
          const drawn = R?.botsV === 3 && (bots?.length || 0) >= C.BOTS && String(R.botsBoss?.[reg] ?? '') === String(boss ?? '') && !bots.some((b) => b?.mons?.some((m) => (m?.statMult || 1) !== (C.BOT_STATS || 1)));
          return {
            kind: 'raid', key: `raid:${reg}:${date}`, reg, date, boss, form: boss != null ? RD.formOf?.(boss, reg, date) ?? boss : null, team: RD.teamKey(reg), ready: boss != null, drawn,
            done: boss != null && RD.done(reg), tries: RD.tried(reg, date) || 0, pity: RD.pity(reg, date) || 0,
            offers: boss != null && drawn ? RD.offers(reg).map((o) => ({ key: o.key, name: o.name, friend: !!o.friend, mons: o.mons.map((m) => ({ ...m })) })) : [],
          };
        });
      }) || [];
    } catch {}
    btRaidMemo = { S, at: Date.now(), list, draw };
    return list;
  }
  const btRaidDraw = () => (btRaidDays(), btRaidMemo?.S === NS.Game.S ? btRaidMemo.draw : null);
  // One raid run in the game's engine, on a copy of the save holding only your two, with the allies picked: the raid
  // started as the game starts it (the picks made into allies, the team healed), and the boss fought until it falls or
  // the team does. In the copy the boss is one that cannot be caught, as the game makes a chapter's boss: at its fall
  // the game throws no ball and only says it fled, calm, so nothing is caught, recorded or shared, and the Raids module
  // never has its Events page redrawn (each redraw rebuilds the page, its scenes flickering); its catch rate is put to
  // 0 and the Master Ball gauge emptied as well. Won with the boss down, in the turns it took; lost with the team down,
  // the share of the boss's health taken telling how close; null when the game would not start it.
  function btRaidTrial(f, state, seed) {
    const G = NS.Game, A = NS.Adventure;
    let r = null;
    G.sandbox(state, () => {
      G.setDice(G.awayDice(`cc|${f.key}|${seed}`));
      try {
        const S = G.S, adv = A.ensure();
        Object.assign(adv, { event: null, tower: null, league: null, zone: null, battle: null, pending: null });
        if (S.raids?.pity) delete S.raids.pity[f.reg];
        if (!A.startRaid(f.reg)) return;
        const nodes = adv.nodes;
        r = { win: false, prog: 0, turns: 0 };
        for (let i = 0; i < 5000; i++) {
          for (const n of adv.nodes || []) if (n?.raid) Object.assign(n, { rate: 0, nocatch: true });
          if (adv.battle) { adv.battle.rate = 0; for (const e of adv.battle.enemies || []) e.nocatch = true; }
          const b = adv.battle, ev = A.step() || [], has = (t) => ev.some((e) => e?.type === t);
          if (has('victory') || ev.some((e) => e?.type === 'fled' && e.calm)) { r = { win: true, prog: 1, turns: +b?.turn || 0 }; return; }
          if (has('defeat') || has('fled') || has('raidOver') || has('raidDone') || adv.nodes !== nodes) {
            const foes = b?.enemies || [], all = foes.reduce((s, e) => s + (+G.maxHp(e) || 0), 0), left = foes.reduce((s, e) => s + Math.max(0, +e.hp || 0), 0);
            r = { win: false, prog: all ? Math.min(1, Math.max(0, 1 - left / all)) : 0, turns: 0 };
            return;
          }
        }
      } finally { G.setDice(null); }
    });
    return r;
  }
  // Today's raid: your two and two allies, each a friend's pair or a trainer's as the game offers them. Your two come
  // from the box's strongest by the game's matchup reckoning against the boss, expeditions included, under its team
  // rules; the allies from all it offers. The two in place with the allies picked, and the strongest by matchup with
  // those allies and with the strongest allies, are played as the best team's search plays them (btTop); then each
  // place, yours and the allies', takes each candidate (btCands) or offer, and the best of those takes over when it
  // does better: more runs won, then the boss down in fewer turns (each loop of a raid throws one ball, so a faster team
  // throws more), then fewer out on an expedition, then more friends. Last, the team in place and the best are played
  // on 60 runs not used to pick; the best is offered when it wins more of them, or as many in fewer turns.
  async function btRaidSearch(f, job) {
    const G = NS.Game, C = NS.CONFIG.RAID, base = JSON.parse(JSON.stringify(G.S));
    const mons = new Map([...(base.mons || []), ...(base.under?.slots || []).flatMap((s) => (Array.isArray(s?.mons) ? s.mons : []))].filter(Boolean).map((m) => [m.uid, m]));
    const offers = f.offers, mine = C.MINE, two = C.ALLIES, foes = btFoes(f), pool = await btPool(f, foes, job);
    if (pool.length < mine || offers.length < two) return { none: true, at: Date.now() };
    // The allies by their pair's matchup, friends first of two alike
    const ov = new Map(offers.map((o) => [o.key, o.mons.reduce((s, m) => { try { return s + (+NS.Adventure.counterParts(m, foes[0]).value || 0); } catch { return s; } }, 0)]));
    const ranked = [...offers].sort((a, b) => ov.get(b.key) - ov.get(a.key) || b.friend - a.friend).map((o) => o.key), friend = new Set(offers.filter((o) => o.friend).map((o) => o.key));
    const held = btHeld(f).filter((u) => mons.has(u)), picked = [...new Set(base.raids?.pick?.[f.reg] || [])].filter((k) => k && ov.has(k));
    const runs = new Map();
    let slice = Date.now();
    const play = async (t, from, n) => {
      const key = `${t.mine.join()}|${t.allies.join()}`, rs = runs.get(key) || runs.set(key, []).get(key);
      let state = null;
      for (let i = from; i < from + n; i++) {
        if (rs[i]) continue;
        if (job.stop) throw new Error('stopped');
        state ||= JSON.stringify({ ...base, mons: btTeamMons(base, mons, t.mine), team: [...t.mine], road: null, muted: true,
          eventTeams: { [f.team]: [...t.mine] }, raids: { ...base.raids, pick: { ...base.raids?.pick, [f.reg]: [...t.allies] } } });
        rs[i] = btRaidTrial(f, JSON.parse(state), i);
        if (!rs[i]) throw new Error('the raid would not start');
        job.runs++;
        if (Date.now() - slice > 30) { await btYield(); slice = Date.now(); }
      }
      return rs.slice(from, from + n);
    };
    const away = new Set(pool.filter((p) => p.out).map((p) => p.mon.uid)), outN = (t) => t.mine.filter((u) => away.has(u)).length, friends = (t) => t.allies.filter((k) => friend.has(k)).length;
    const score = async (t, from, n) => {
      const rs = await play(t, from, n), won = rs.filter((r) => r.win);
      return { s: rs.reduce((s, r) => s + (r.win ? 1 : r.prog / 2), 0) / n, turns: won.length ? won.reduce((s, r) => s + r.turns, 0) / won.length : Infinity };
    };
    const better = (x, y) => {
      if (Math.abs(x.s - y.s) > 1e-9) return x.s > y.s;
      if (x.turns < y.turns * BT_FASTER) return true;
      if (y.turns < x.turns * BT_FASTER) return false;
      return outN(x.team) < outN(y.team) || (outN(x.team) === outN(y.team) && friends(x.team) > friends(y.team));
    };
    // Your two filled up with the strongest that fit the rules, the given ones first while they fit (with home, none out
    // on an expedition); the allies with the strongest, the given ones first
    const fill = (start, home = false) => {
      const team = [];
      for (const u of [...start, ...pool.filter((p) => !(home && p.out)).map((p) => p.mon.uid)]) if (team.length < mine && !team.includes(u) && btFits(f, [...team, u])) team.push(u);
      return team;
    };
    const allies = (start) => [...new Set([...start, ...ranked])].slice(0, two);
    const cur = held.length === mine && picked.length === two ? { mine: held, allies: picked } : null, starts = [];
    for (const t of [cur, { mine: fill(held), allies: allies(picked) }, { mine: fill([]), allies: allies(picked) }, { mine: fill([]), allies: allies([]) }, { mine: fill([], true), allies: allies([]) }]) {
      if (t && t.mine.length === mine && t.allies.length === two && !starts.some((s) => s.mine.join() === t.mine.join() && s.allies.join() === t.allies.join())) starts.push(t);
    }
    if (!starts.length) return { none: true, at: Date.now() };
    const cands = btCands(pool, BT_CANDS, btStats(pool, f)), t0 = Date.now(), round = (k) => k * BT_SCREEN + Math.min(BT_KEEP, k) * BT_CONFIRM;
    const key = (t) => `${t.mine.join()}|${t.allies.join()}`, finals = (t) => (cur && !(t && key(t) === key(cur)) ? 2 : 1) * BT_FINAL;
    // The runs this takes, about, for the progress shown, reckoned as the best team's search does
    job.total = job.runs + round(starts.length) + 2 * round(mine * Math.max(1, cands.length - mine) + two * Math.max(1, ranked.length - two)) + finals(null);
    let best = await btTop(starts, score, better, BT_SCREEN, BT_CONFIRM);
    for (let r = 0; r < BT_ROUNDS && Date.now() - t0 < BT_CAP; r++) {
      const { mine: ms, allies: as } = best.team, next = [];
      for (let i = 0; i < mine; i++) for (const u of cands) {
        const t = { mine: ms.map((x, l) => (l === i ? u : x)), allies: as };
        if (!ms.includes(u) && btFits(f, t.mine)) next.push(t);
      }
      for (let j = 0; j < two; j++) for (const a of ranked) if (!as.includes(a)) next.push({ mine: ms, allies: as.map((x, l) => (l === j ? a : x)) });
      job.total = job.runs + round(next.length) * (r + 1 < BT_ROUNDS ? 2 : 1) + finals(null);
      const won = await btTop(next, score, better, BT_SCREEN, BT_CONFIRM);
      if (!won || !better(won, best)) break;
      best = won;
    }
    job.total = job.runs + finals(best.team);
    // Played on runs not used to pick: the runs won, how close the others come, and the turns the boss held
    const final = async (t) => {
      const rs = await play(t, 1000, BT_FINAL), won = rs.filter((r) => r.win);
      return { uids: t.mine, allies: t.allies, wins: won.length, n: BT_FINAL, prog: rs.reduce((s, r) => s + r.prog, 0) / BT_FINAL, turns: won.length ? won.reduce((s, r) => s + r.turns, 0) / won.length : 0 };
    };
    const now = cur ? await final(cur) : null;
    let top = await final(best.team);
    if (now && !(top.wins > now.wins || (top.wins && top.wins === now.wins && top.turns < now.turns * BT_FASTER) || (!top.wins && !now.wins && top.prog > now.prog))) top = now;
    // The allies shown as offered when worked out
    const who = new Map(offers.map((o) => [o.key, o]));
    return { now, best: top, pool: pool.length, at: Date.now(), allies: Object.fromEntries([...new Set([...(now?.allies || []), ...top.allies])].map((x) => [x, who.get(x)])) };
  }
  // Arceus, the World Boss, as the game's World Boss module tells it (its state: the phase, the day of the shield and its
  // boost), with today's attacks left and the Pokémon that attacked today read from the save as it stands, as the
  // module's own getters set the day up in the save; shown while its shield can be hit. Once it is down, while the game
  // lets Arceus be caught (not caught yet this edition), its capture fight: the game's legend zone of Arceus, fought with
  // that zone's team (zone:493) as any legend zone is.
  function btWorldBoss() {
    const WB = NS.WorldBoss, C = NS.CONFIG.WORLDBOSS, S = NS.Game.S;
    if (!WB?.state || !C || !WB.open()) return null;
    const st = WB.state();
    if (st.phase === 'capture') {
      const z = NS.LegendZones.get(493);
      return z?.wb && WB.catchable(st) ? { kind: 'wbz', key: `wbz:${st.n}`, id: z.id, reg: z.region, foe: zoneFoe(z) ?? z.id, team: `zone:${z.id}`, st } : null;
    }
    if (st.phase !== 'shield') return null;
    const wb = S.wb || {}, today = wb.ed === st.n && wb.day === st.day;
    return { kind: 'wb', key: `wb:${st.n}:${st.day}`, team: 'wb', st, left: Math.max(0, C.PER_DAY - (today ? +wb.n || 0 : 0)), used: today ? Object.keys(wb.used || {}) : [] };
  }
  // Arceus's attacks: the game settles each from the team's power alone (WorldBoss.plan, which its attack plays: the
  // longer a team holds the more it deals, and how long it holds grows with its power, up to a cap), so they are worked
  // out exactly, at the middle of the game's ±10% spread. Today's attacks left are planned together, a Pokémon attacking
  // once a day: first as the game picks each attack's team (the strongest by power not resting, one of each Pokémon,
  // none it keeps apart), then Pokémon are swapped between the attacks while the day's damage grows, as past the cap a
  // team's power adds less than it would to another; the strongest attack first. The team in place is the one the game
  // sends: the attack's team as held, or the game's own pick, which it puts in when its page opens with none picked today
  // or with one that attacked today in it.
  async function btWbSearch(f) {
    const G = NS.Game, WB = NS.WorldBoss, C = NS.CONFIG.WORLDBOSS, S = G.S, boost = f.st.boost || 1, used = new Set(f.used);
    const box = (S.mons || []).filter((m) => m && !used.has(m.uid)), pw = new Map(box.map((m) => [m.uid, +WB.power(m) || 0]));
    const sorted = [...box].sort((a, b) => pw.get(b.uid) - pw.get(a.uid));
    const dmg = (t) => (t.length ? WB.plan(t, boost, 0.5).dmg : 0), sum = (ts) => ts.reduce((s, t) => s + dmg(t), 0);
    const ok = (t) => t.every((m, i) => t.slice(0, i).every((x) => G.beingOf(x) !== G.beingOf(m) && !G.teamApart(m, x)));
    const gamePick = (skip) => {
      const beings = new Set(), team = [];
      for (const m of sorted) {
        if (team.length >= C.TEAM) break;
        const b = G.beingOf(m);
        if (skip.has(m.uid) || beings.has(b) || team.some((x) => G.teamApart(m, x))) continue;
        beings.add(b); team.push(m);
      }
      return team;
    };
    const game = [], taken = new Set();
    for (let k = 0; k < f.left; k++) { const t = gamePick(taken); if (!t.length) break; t.forEach((m) => taken.add(m.uid)); game.push(t); }
    if (!game.length) return { none: true, at: Date.now() };
    const plan = game.map((t) => [...t]);
    for (let pass = 0; pass < 50; pass++) {
      let moved = false;
      for (let i = 0; i < plan.length; i++) for (let j = i + 1; j < plan.length; j++) for (let a = 0; a < plan[i].length; a++) for (let b = 0; b < plan[j].length; b++) {
        const ti = plan[i].map((m, x) => (x === a ? plan[j][b] : m)), tj = plan[j].map((m, x) => (x === b ? plan[i][a] : m));
        if (ok(ti) && ok(tj) && dmg(ti) + dmg(tj) > dmg(plan[i]) + dmg(plan[j])) { plan[i] = ti; plan[j] = tj; moved = true; }
      }
      if (!moved) break;
    }
    plan.sort((a, b) => dmg(b) - dmg(a));
    const held = (S.eventTeams?.wb || []).map((u) => G.getMon(u)).filter(Boolean);
    const keeps = S.wb?.pick === `${f.st.n}:${f.st.day}` && held.length > 0 && !held.some((m) => used.has(m.uid));
    const row = (t) => ({ uids: t.map((m) => m.uid), dmg: dmg(t), lo: WB.plan(t, boost, 0).dmg, hi: WB.plan(t, boost, 1).dmg, s: Math.round(WB.duration(t)) });
    return { now: { ...row(keeps ? held : game[0]), game: !keeps }, best: row(plan[0]), later: plan.slice(1).map(row), total: sum(plan), gameTotal: sum(game), at: Date.now() };
  }
  // A fight under way keeps its team, as does a Candy Factory run and a raid being played
  const btBusy = (f) => {
    const adv = ADV();
    return btZone(f) ? adv?.zone?.id === f.id : f.kind === 'league' ? adv?.league?.reg === f.reg : f.kind === 'candy' ? !!NS.Game.S.candy?.run
      : f.kind === 'raid' ? !!adv?.event?.raid && adv.event.reg === f.reg : false;
  };
  // A daily mode waits for the game to load today's, and the Candy Factory for a run under way to end; a raid for its
  // boss and trainers, and none is left once its boss is caught; Arceus for an attack left today; a chapter's Mega Raid
  // for an hour it is up within 24 hours
  const btOff = (f) => (f.kind === 'raid' ? !f.ready || !f.drawn || f.done : f.kind === 'wb' ? !f.left
    : f.kind === 'mch' ? !f.up && f.at == null : btDaily(f) && (!f.day || (f.kind === 'candy' && btBusy(f))));
  // Puts the best team in as the game's own team pickers do: the fight's team in place (the main team for a gym), saved;
  // for a raid its allies picked too, and for Arceus today's pick marked made, so the game keeps it rather than putting
  // its own in when its page opens. For a gym planned, its trained team (which: 'trained') can go in instead, to be
  // trained: the team in place then shows as that team plays at its levels now. With bans (Apply bans) the best team's
  // moves set aside are set too (banApply); the queue puts teams in without.
  function btApply(key, which = 'best', bans = false) {
    const G = NS.Game, f = btFights().find((x) => x.key === key), r = btRes[key], pick = which === 'trained' ? r?.trainedNow : r?.best;
    if (!f || !pick || btJob || btBusy(f)) return false;
    const uids = pick.uids, cuts = bans ? pick.ban?.bans : null;
    if (uids.some((u) => !G.getMon(u) && btAwaySlot(u))) return false;
    if (!uids.every((u) => { const m = G.getMon(u); return m && btCan(f, m); }) || !btFits(f, uids)
      || (f.kind === 'raid' && !r.best.allies.every((k) => f.offers.some((o) => o.key === k)))
      || (f.kind === 'wb' && uids.some((u) => f.used.includes(u))) || (cuts && !banFits(cuts))) { r.stale = true; return false; }
    const list = f.kind === 'gym' ? G.S.team : G.eventTeam(f.team);
    list.splice(0, list.length, ...uids);
    if (f.kind === 'raid') (G.S.raids.pick ||= {})[f.reg] = [...r.best.allies];
    if (f.kind === 'wb') (G.S.wb ||= {}).pick = `${f.st.n}:${f.st.day}`;
    const set = cuts ? banApply(cuts) : [];
    G.save();
    banTold(set);
    btRaidMemo = null;
    try { NS.App.refresh(); } catch {}
    if (f.kind === 'raid') try { NS.Raids.emit(); } catch {}
    // The team in place when worked out stays known, as it settles which rows the card shows
    if (!('was' in r)) r.was = r.now;
    r.now = { ...pick };
    r.applied = which;
    return true;
  }
  // The search for a fight's kind
  const btSearchOf = (f) => ({ tower: btTowerSearch, bloc: btBlocSearch, raid: btRaidSearch, wb: btWbSearch, gym: btGymPlan })[f.kind] || btSearch;
  // The game applies an update of its own between battles: once its boot.js names another build, Update.between()
  // reloads the page or asks to. Its engine calls that hook in the very step that ends a lost zone, Elite, Mega Raid,
  // league or raid fight (the team down, or a stalled Elite fight), and after each floor of the Battle Tower and the
  // Candy Factory, won or not: run in the sandbox, it would act on the real page. A gym lost calls it not, nor do the
  // Pokéblock boss's and Arceus's searches, which play no step. Whether an update waits is the game's own secret, so it
  // is read as the game reads it, only as a search that steps the engine starts: its boot.js, fetched as the game
  // fetches it, naming a build other than the one running and than the one this tab was last reloaded for (the
  // pokecatch.update key of the session). The running build and the CDN are boot.js's globals (window.BUILD,
  // window.CDN), which the game's namespace falls back to; its module table (NS) holds neither. Kept a minute; another
  // build, for good, as the game keeps it. A check that fails lets the search go on, the game's own having failed as well;
  // it is given up after 2 s, as the game's own is, so a stalled request holds up no search or queue step.
  const btSteps = (f) => btZone(f) || f.kind === 'league' || f.kind === 'raid' || f.kind === 'candy' || f.kind === 'tower';
  let btUpd = null;
  async function btUpdateWaits() {
    const build = window.BUILD, cdn = window.CDN;
    if (!build || !cdn) return false;
    if (btUpd && (btUpd.waits || Date.now() - btUpd.at < 60000)) return btUpd.waits;
    let seen = null;
    const ctl = new AbortController(), cut = setTimeout(() => ctl.abort(), 2000);
    try {
      const res = await fetch(cdn + 'boot.js', { cache: 'no-cache', mode: 'cors', credentials: 'omit', signal: ctl.signal });
      seen = /BUILD\s*=\s*"([0-9a-f]+)"/.exec(res.ok ? await res.text() : '')?.[1] || null;
    } catch {} finally { clearTimeout(cut); }
    if (!seen) return false;
    let reloaded = null;
    try { reloaded = sessionStorage.getItem('pokecatch.update'); } catch {}
    btUpd = { at: Date.now(), waits: seen !== build && seen !== reloaded };
    return btUpd.waits;
  }
  async function btCompute(key, use = {}) {
    const f = btFights().find((x) => x.key === key);
    if (btJob || !f || btOff(f)) return null;
    const job = btJob = { key, runs: 0, t0: Date.now(), stop: false };
    const beat = setInterval(() => render(), 500);
    try { btRes[key] = btSteps(f) && (await btUpdateWaits()) ? { update: true } : await btSearchOf(f)(f, job, use); } catch { if (!job.stop) btRes[key] = { failed: true }; }
    finally { clearInterval(beat); btJob = null; render(true); }
    return job;
  }
  // Every fight of a list worked out in turn, as the list showed them; stopping the one under way stops the rest
  async function btComputeAll(keys) {
    if (btJob || btAll || !keys.length) return;
    const all = btAll = { keys, at: 0 };
    try {
      for (; all.at < keys.length; all.at++) if ((await btCompute(keys[all.at]))?.stop) break;
    } finally { btAll = null; render(true); }
  }

  // ---------- Catch watcher ----------
  // The game fires no catch event, so watch the save: a species counts as caught when
  // more of it shows up in the box, or it gets newly registered in the Pokédex.
  let notice = '', noticeAt = 0, toastEl = null, titleBefore = null;
  const catchBase = new Map();
  function checkCatch() {
    if (!ownsGameLock()) return;
    const S = NS?.Game?.S;
    if (!S || !Array.isArray(S.mons) || !ADV()) return;
    normQueue();
    // A queued species held now stays done (isDone), stored as is (saveQueue would restart a run)
    let got = false;
    for (const e of queue) if (!e.gem && !e.cx && !e.got && !isRoamer(e.id) && (anyEntry(e) ? inDex(e.id) : ownedIn(e.id, e.reg))) { e.got = true; got = true; }
    if (got) store.set('queue', queue);
    const here = curRegion();
    const watch = new Map();
    if (!qauto) for (const id of picks) watch.set(id + ':' + here, { id, reg: here, queued: false, pick: true });
    for (const e of queue) {
      const key = e.gem ? `gem:${e.gem}${e.shiny ? '*' : ''}` : e.cx ? `cx:${e.id}` : e.id + ':' + e.reg;
      watch.set(key, { ...e, queued: true, pick: !!watch.get(key)?.pick });
    }
    // Caught entries stay queued, so the box is counted once rather than once for each of them
    const counts = new Map();
    for (const mm of S.mons) if (mm) counts.set(mm.id, (counts.get(mm.id) || 0) + 1);
    for (const [k, w] of watch) {
      // A queued Mega Stone counts once found, the shiny one as the shiny; a ✦ step once its shiny is caught there
      const now = w.gem || w.cx ? { found: isDone(w) } : { n: counts.get(w.id) || 0, dex: regCaught(w.id, w.reg), owned: ownedIn(w.id, w.reg) };
      const prev = catchBase.get(k);
      catchBase.set(k, now);
      if (prev && (w.gem || w.cx ? now.found && !prev.found : (w.queued && now.owned && !prev.owned) || (now.dex && !prev.dex) || (w.reg === here && now.n > prev.n))) onCaught(w.id, w.queued, w.pick, w.gem, !!w.shiny, !!w.cx);
    }
    for (const k of [...catchBase.keys()]) if (!watch.has(k)) catchBase.delete(k);
  }
  function onCaught(id, isQueued, isPick, gem = null, shiny = false, cx = false) {
    let msg;
    cancelQueued();
    emptyRuns = 0;
    if (queueEmpty?.id === id) queueEmpty = null;
    if (isQueued) spotCache.stamp = '';
    if (isPick && !qauto) {
      // Only target replay turns off on a catch; item replay keeps going
      msg = auto ? T().got(rawName(id)) : T().gotPick(rawName(id));
      if (auto) { auto = false; store.set('auto', false); }
    } else {
      // The queue's Pokémon and its stones are counted apart, as the hunt tab lists them
      const left = pendingQueue().filter((e) => !e.gem === !gem).length, name = qName({ id, gem, shiny, cx });
      msg = gem ? (left ? T().qGotStone(name, left) : T().qGotStoneAll(name)) : left ? T().qGot(name, left) : T().qGotAll(name, loopsHere() ? T().qStayLoop : T().qBackFront);
    }
    announce(msg);
  }
  function announce(msg) {
    notice = msg;
    noticeAt = Date.now();
    showToast(msg);
    if (document.hidden) {
      if (titleBefore == null) titleBefore = document.title;
      document.title = '★ ' + msg;
    }
    syncControls();
    render(true);
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && titleBefore != null) { document.title = titleBefore; titleBefore = null; }
  });
  function showToast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = 'cc-toast';
      toastEl.setAttribute('role', 'status');
      panel.parentElement.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.style.zIndex = String((window.__pcZ || 100000) + 1);   // over the panel, however often it was brought to front
    toastEl.classList.add('cc-show');
    clearTimeout(showToast.t);
    showToast.t = setTimeout(() => toastEl.classList.remove('cc-show'), 8000);
  }

  // ---------- Background mode ----------
  // While the tab is hidden the game pauses its live loop and simulates the time away when you come back,
  // so nothing can replay at the right step. Before the tab hides, point the game's own chapter loop (the ↻
  // button on the map) at the chapter being hunted, and put your loops back once the catch-up has run.
  const LOOP_KEY = 'loopsBackup';
  function huntingChapter() {
    const adv = ADV();
    if (!adv || adv.paused || special(adv)) return null;
    // A switch steering took elsewhere hands over the chapter it goes back to
    const at = homeDue() ? landHome.ch : adv.chapter;
    let ch = null;
    if (stoneDue()) {
      const plan = queuePlan(true); if (plan.pick && plan.pick.ch === adv.chapter) ch = adv.chapter;
    } else if (qauto) {
      const plan = queuePlan(); if (plan.pick && plan.pick.ch === adv.chapter) ch = adv.chapter;
    } else if (itemAuto) {
      if (itemRoutes(at).length && !itemPaused(at)) ch = at;
    } else if (stepAuto) ch = at;
    else if (auto && !pausedByGuard && picks.size && chapterSpecies(at).some((x) => x.on && picks.has(x.id))) ch = at;
    return ch != null && ch !== (adv.unlocked | 0) ? ch : null;
  }
  // Chapter numbers and the game's canonical League loop keys are both valid saved loops.
  const loopList = (v) => Array.isArray(v) ? v.filter((key) => Number.isInteger(key)
    ? key >= 0 && key < NS.STORY.CHAPTERS.length
    : typeof key === 'string' && NS.STORY.CHAPTERS.some((ch, i) => ch?.league && NS.Adventure.loopKey(i) === key)) : null;
  const trainerKey = () => { const t = NS.Game.S.trainer; return t ? `${t.since ?? ''}:${t.id ?? ''}` : ''; };
  function setLoops(list) {
    if (!ownsGameLock() || !ADV()) return false;
    const A = NS.Adventure;
    for (const c of [...(ADV().loops || [])]) if (!list.includes(c)) A.toggleLoop(c);
    for (const c of list) if (!A.isLooping(c)) A.toggleLoop(c);
    try { NS.Game.save(); } catch {}
    return true;
  }
  function onHide() {
    cancelQueued();
    if (!rulesAccepted || !NS || !ADV() || !ownsGameLock() || store.get(LOOP_KEY, null)) return;
    // A held shiny: the game's catch-up, which nothing can steer, plays only the League, where no battle passes; a place
    // steering holds in otherwise keeps its loop
    if (holding) { try { idleLoops(holding.league); } catch {} return; }
    if (store.get(PARK_KEY, null)) return;
    let ch = null;
    try { ch = huntingChapter(); } catch {}
    if (ch == null) return;
    try {
      if (store.set(LOOP_KEY, { who: trainerKey(), loops: [...(ADV().loops || [])], set: [ch] })) setLoops([ch]);
    } catch {}
  }
  // A backup belongs to one trainer and is applied only while the loops are still what the hunt set.
  // Up to v2.7.0 it was a bare list: restore that only while a single hunt loop is still set.
  function backupFits(backup, loops) {
    if (Array.isArray(backup)) return loops.length === 1;
    return !!backup && typeof backup === 'object' && backup.who === trainerKey() && Array.isArray(backup.set) &&
      loops.length === backup.set.length && loops.every((c) => backup.set.includes(c));
  }
  let restoring = false;
  async function restoreLoops() {
    if (restoring || !NS || !ADV() || !ownsGameLock()) return;
    const backup = store.get(LOOP_KEY, null);
    if (!backup) return;
    restoring = true;
    try {
      await new Promise((r) => setTimeout(r, 1500));
      for (let i = 0; i < 1200; i++) {   // wait for the game's catch-up to finish first
        if (document.hidden || !ownsGameLock()) return;
        if (!catchUpOwed()) break;
        await new Promise((r) => setTimeout(r, 500));
      }
      if (document.hidden || !ownsGameLock() || catchUpOwed()) return;
      const loops = loopList(Array.isArray(backup) ? backup : backup.loops);
      if (loops && backupFits(backup, ADV().loops || []) && !setLoops(loops)) return;
      store.del(LOOP_KEY);
    } catch {} finally { restoring = false; }
    tick(true);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) onHide(); else restoreLoops(); });

  // ---------- Game text in the panel's language (game v0.6.1) ----------
  // The panel's languages and the game's language packs they read
  const NAME_LANG = { zh: 'zh-Hans', en: 'en' };
  // What loadNames read from the file of a language the game has not loaded: its dictionary (the game's French strings
  // → that language) and its item names by id. Kept in memory only
  const packTexts = {};
  const PACK_MARK = '(window.I18N=window.I18N||{})';
  // One entry of a pack's dictionary, as the minified file writes it: a key in "", '' or ``, or bare (Célosia); a value
  // in "", '' or `` (no ${} in it); then , or the closing }
  const PACK_ENTRY = /\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`((?:[^`\\$]|\\.|\$(?!\{))*)`|([^"'`\s:,{}]+))\s*:\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`((?:[^`\\$]|\\.|\$(?!\{))*)`)\s*([,}])/y;
  const PACK_ESC = { '"': '\\"', '\n': '\\n', '\r': '\\r', '\t': '\\t' };
  // A JS string's body read as JSON: \' \` \$ and \xNN are not JSON escapes, quotes and raw line breaks must be escaped
  const packStr = (b) => JSON.parse(`"${b.replace(/\\(x[\da-fA-F]{2}|[\s\S])|["\n\r\t]/g, (m, e) => (e == null ? PACK_ESC[m] : e.length === 3 ? '\\u00' + e.slice(1) : "'`$".includes(e) ? e : m))}"`);
  // The string pairs of the object opening at `at`; an entry it cannot read is skipped, anything else ends it
  function packDict(txt, at) {
    const out = Object.create(null);
    if (txt[at] !== '{') return out;
    PACK_ENTRY.lastIndex = at + 1;
    for (let m; (m = PACK_ENTRY.exec(txt));) {
      try { out[m[4] ?? packStr(m[1] ?? m[2] ?? m[3])] = packStr(m[5] ?? m[6] ?? m[7]); } catch {}
      if (m[8] === '}') break;
    }
    return out;
  }
  // A language file's dictionary, move names and item names; null when it has no dictionary (not a language file)
  function packTextsOf(txt) {
    const at = txt.indexOf(PACK_MARK), eq = at < 0 ? -1 : txt.indexOf('={', at + PACK_MARK.length);
    const dict = eq < 0 ? null : packDict(txt, eq + 1);
    let any = false;
    for (const k in dict) { any = true; break; }
    if (!any) return null;
    const mv = txt.indexOf('moves:{'), it = txt.indexOf('items:{', Math.max(0, mv));
    return { dict, moves: mv >= 0 && mv < at ? packDict(txt, mv + 6) : null, items: it >= 0 && it < at ? packDict(txt, it + 6) : null };
  }
  // The language the game plays in now (its pack key; fr has none)
  const gameLangKey = () => { try { const k = NS?.I18n?.lang; return typeof k === 'string' ? k : null; } catch { return null; } };
  // The panel shows the game's text in its own language: the game's language known and not the panel's
  const panelOwn = (l = lang) => { const g = gameLangKey(); return g != null && g !== NAME_LANG[l]; };
  // A panel language's dictionary and item names: the game's own when it loaded that pack, else those read from its file
  const panelDict = (l) => window.I18N?.[NAME_LANG[l]] || packTexts[l]?.dict || null;
  const panelItems = () => window.I18N_DATA?.[NAME_LANG[lang]]?.items || packTexts[lang]?.items || null;
  const panelMoves = () => window.I18N_DATA?.[NAME_LANG[lang]]?.moves || packTexts[lang]?.moves || null;
  // The French source of a string the game wrote in its own language (its weathers, day phases and items are replaced
  // at start): found back through the game's dictionary; null for a French string the dictionary has as a key
  let gameRev = { d: null, m: null };
  function frenchOf(s) {
    const d = window.I18N?.[gameLangKey()];
    if (!d || typeof d[s] === 'string') return null;
    if (gameRev.d !== d) {
      const m = new Map();
      for (const k in d) if (typeof d[k] === 'string' && !m.has(d[k])) m.set(d[k], k);
      gameRev = { d, m };
    }
    return gameRev.m.get(s) ?? null;
  }
  // The game's text in the panel's language when the game plays in another: the panel's dictionary, else the English
  // one when there is one; a string the game already wrote in its own language through its French source. null when
  // neither has it (tr then keeps the game's)
  function panelText(s) {
    if (typeof s !== 'string' || !s || !panelOwn()) return null;
    const dicts = [panelDict(lang), panelDict('en')];
    const pick = (k) => { for (const d of dicts) { const v = d?.[k]; if (typeof v === 'string') return v; } return null; };
    const v = pick(s);
    if (v != null) return v;
    const f = frenchOf(s);
    return f != null ? pick(f) : null;
  }
  // The French names of day phases, weathers, seasons and days, which the game replaces with its own language's at
  // start (Brouillard and Brume are both Fog in English, so they are not found back reliably): one is used while the
  // game's own text for it is still what it shows, else the name goes by tr
  const COND_FR = {
    morning: 'Matin', day: 'Jour', night: 'Nuit',
    rain: 'Pluie', storm: 'Orage', sun: 'Soleil ardent', sand: 'Tempête de sable', snow: 'Neige', ash: 'Cendres', fog: 'Brouillard', blizzard: 'Blizzard', breeze: 'Vent léger', gale: 'Bourrasque',
    spring: 'Printemps', summer: 'Été', autumn: 'Automne', winter: 'Hiver',
    sunday: 'Dimanche', monday: 'Lundi', tuesday: 'Mardi', wednesday: 'Mercredi', thursday: 'Jeudi', friday: 'Vendredi', saturday: 'Samedi',
  };
  function condName(k, shown) {
    const fr = Object.hasOwn(COND_FR, k) ? COND_FR[k] : null;
    if (fr && panelOwn() && gameTr(fr) === shown) { const v = panelText(fr); if (v != null) return v; }
    return tr(shown);
  }

  // ---------- Pokémon names, read from the game's own language packs (game v0.6.1) ----------
  // nameState[l]: what the names were last checked against (sig), whether names and labels fit it, the game's live pack
  // read, the language file asked for once (tried), its text kept for labels while the game's forms are not there, and
  // the download in flight
  const nameDict = {}, formDict = {}, nameState = {};
  // Settled: nothing came in that the panel has not drawn; one promise, so a render waits on a download at most once
  const NAMES_SETTLED = Promise.resolve(false);
  // The game names a Mega or Primal form with these strings of its packs, not with a form label
  const MEGA_NAMES = { M: 'Méga-{name}', XY: 'Méga-{name} {xy}', P: 'Primo-{name}' };
  // The labels this version's forms need; one the pack has no string for is kept as null, so it is not asked again
  function formLabelKeys() {
    const want = new Set();
    try { for (const f of NS.FORMS.LIST) if (f.form && !f.plate) want.add(f.form); } catch {}
    if (want.size) for (const k of Object.values(MEGA_NAMES)) want.add(k);
    return want;
  }
  // What the game's modules ask of the names: the last species of its Pokédex and its forms' labels. Before the modules
  // are there neither is known, so names and labels taken then are checked again once they are
  function namesWant() {
    let top = 0;
    try { for (const r of NS.STORY.REGIONS || []) if (Array.isArray(r.dex)) top = Math.max(top, +r.dex[1] || 0); } catch {}
    const keys = formLabelKeys();
    return { top, keys, sig: `${top}\n${[...keys].join('\n')}` };
  }
  // A names list from before a region was added (kept by an older version of the game or of the Eggs script) lacks the
  // last species of the game's Pokédex; it is read again from the pack, under the same key
  const namesComplete = (d, top) => !top || d?.[top] != null;
  const labelsComplete = (fl, keys) => [...keys].every((k) => k in fl);
  // A form's label (Forme Totémique) in a language whose pack the game has not loaded: the pack's own string for it, read
  // from its dictionary as the file writes it (a bare key too: Femelle)
  function formLabelsOf(txt, want, dict = packTextsOf(txt)?.dict) {
    const out = {};
    for (const k of want) out[k] = typeof dict?.[k] === 'string' ? dict[k] : null;
    return out;
  }
  // Labels are kept with the version of their reading: those an older reading missed (bare keys) are read again
  const FORM_LABELS_V = 2;
  // Takes from a language file its names and form labels, the newest there are, over those kept (packNames, packLabels:
  // taken from this page's download), then what is still missing; true when something came in. Its text is kept until
  // the game's forms are there to read their labels, so they come without a second download; its dictionary is read once
  function readPack(l, txt) {
    const key = NAME_LANG[l], s = nameState[l], { keys } = namesWant(), st = txt.indexOf('pokemon:{');
    let got = false;
    // Not a language file (an error page), or the game loaded its own pack meanwhile: nothing taken, kept or cached
    if (st < 0 || s.live) { s.text = null; return false; }
    if (!s.textsRead) {
      s.textsRead = true;
      const p = packTextsOf(txt);
      if (p) { packTexts[l] = p; got = true; }
    }
    if (!s.namesOk || !s.packNames) {
      const out = {}, re = /(\d+):\["((?:[^"\\]|\\.)*)"/g;
      re.lastIndex = st;
      let mm, lastI = st;
      while ((mm = re.exec(txt))) {
        if (mm.index - lastI > 3000) break;
        try { out[mm[1]] = JSON.parse(`"${mm[2]}"`); } catch {}
        lastI = mm.index;
      }
      // The newest list there is: taken as it is, even when it lacks the last species
      s.namesOk = s.packNames = true;
      if (Object.keys(out).length) {
        nameDict[l] = out; got = true;
        try { localStorage.setItem('eggq-names-' + key, JSON.stringify(out)); } catch {}
      }
    }
    if ((!s.labelsOk || !s.packLabels) && keys.size) {
      const fl = formLabelsOf(txt, keys, packTexts[l]?.dict);
      formDict[l] = fl; s.labelsOk = s.packLabels = got = true;
      try { localStorage.setItem('cc-formNames-' + key, JSON.stringify({ v: FORM_LABELS_V, labels: fl })); } catch {}
    }
    s.text = keys.size ? null : txt;
    return got;
  }
  // Names and labels for a language: the game's own once its pack is loaded; else those kept, checked against what the
  // game's modules need now; else read from its language file, downloaded once from the game's own origin. The same
  // download brings the game's text in that language while the game plays in another (panelText). Resolves true when a
  // download brought something new; a call that finds nothing to wait for returns NAMES_SETTLED
  function loadNames(l) {
    const key = NAME_LANG[l], s = (nameState[l] ||= {});
    const live = window.I18N_DATA?.[key]?.pokemon;
    if (live) {
      if (s.live !== live) { const d = {}; for (const k in live) d[k] = live[k][0]; nameDict[l] = d; s.live = live; }
      const fl = window.I18N?.[key];
      if (fl && formDict[l] !== fl) formDict[l] = fl;
      return NAMES_SETTLED;
    }
    const { top, keys, sig } = namesWant();
    if (s.sig !== sig) {
      s.sig = sig;
      s.namesOk = !!nameDict[l] && namesComplete(nameDict[l], top);
      // With no forms known yet (the game's modules not there) no label is wanted
      s.labelsOk = !keys.size || (!!formDict[l] && labelsComplete(formDict[l], keys));
      // Names are kept as the Eggs script keeps them; form labels apart, under this script's own key
      try {
        const c = !s.namesOk && JSON.parse(localStorage.getItem('eggq-names-' + key) || 'null');
        if (c && typeof c === 'object' && Object.keys(c).length > 100 && namesComplete(c, top)) { nameDict[l] = c; s.namesOk = true; }
      } catch {}
      try {
        const c = !s.labelsOk && JSON.parse(localStorage.getItem('cc-formNames-' + key) || 'null'), fl = c?.v === FORM_LABELS_V ? c.labels : null;
        if (fl && typeof fl === 'object' && !Array.isArray(fl) && labelsComplete(fl, keys)) { formDict[l] = fl; s.labelsOk = true; }
      } catch {}
    }
    const texts = !s.textsRead && !window.I18N?.[key] && panelOwn(l);
    if (s.namesOk && s.labelsOk && !texts) return NAMES_SETTLED;
    if (s.job) return s.job;
    if (s.text != null) {   // what it adds is drawn by the render that asked
      if (!s.namesOk || keys.size) readPack(l, s.text);
      return NAMES_SETTLED;
    }
    // The game's boot script lists its language files; fetch one only from the game's own origin, and only once
    const src = window.LANG_FILES?.[key]?.[0];
    let url = null;
    try { url = typeof src === 'string' ? new URL(src, location.href) : null; } catch {}
    if (!url || url.origin !== location.origin || s.tried === url.href) return NAMES_SETTLED;   // a later render tries again
    s.tried = url.href;
    return (s.job = fetch(url.href).then((r) => r.text()).then((txt) => readPack(l, txt), () => false).finally(() => { s.job = null; }));
  }
  // A form's species: the game's own mapping (a Mega's id is not its species ×100 + n: 73031 is Mega Mawile, 303), else
  // the forms' numbering
  const baseId = (id) => { try { const b = NS?.FORMS?.baseOf?.(id); if (b != null) return b; } catch {} return id >= 10000 ? Math.floor(id / 100) : id; };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // A form's label in this language: from its pack (the game's own when loaded), else the game's; a plate's by its type
  function formLabel(f) {
    let label = f.plate ? T().typeNames[f.plate] : formDict[lang]?.[f.form];
    if (!label) { try { label = NS.FORMS.label(f.id); } catch {} }
    return String(label || f.form || '');
  }
  // A form as the game names it: a full one by its label alone (Black Kyurem), a Mega or Primal by the pack's own
  // pattern (Mega Charizard X), another as its species and label (Tornadus (Therian Forme)), an Unown by its letter. An
  // entry of its own (an event Pokémon) goes by its species.
  function formName(id, d) {
    let f = null, letter = null;
    try { f = NS.FORMS.LIST.find((x) => x.id === id) || null; } catch {}
    if (f?.mega) {
      // The pack's own pattern; the panel's where the pack has none (the game's Chinese pack names no Mega)
      const tag = String(f.tag || ''), kind = tag === 'P' ? 'P' : tag.length > 1 ? 'XY' : 'M', tpl = formDict[lang]?.[MEGA_NAMES[kind]] || T().megaNames?.[kind];
      if (tpl) return tpl.replace('{name}', d[f.base] || `#${f.base}`).replace('{xy}', tag.slice(1));
    }
    if (f) {
      const label = formLabel(f);
      return f.full ? label : `${d[f.base] || `#${f.base}`} (${label})`;
    }
    // The species: the game's own number for the entry (an event Pokémon, an Unown letter). The game's forms give an
    // Unown letter's own id back as its species; such a letter goes by the first of the game's Unown ids, else by the
    // forms' numbering
    const num = NS?.Game?.DEX?.[id]?.num;
    let base = Number.isInteger(num) ? num : baseId(id);
    try { letter = NS.UNOWN.letterOf(id); } catch {}
    if (letter && base === id) {
      let first = null;
      try { first = NS.UNOWN.ids[0]; } catch {}
      base = Number.isInteger(first) && first !== id ? first : id >= 10000 ? Math.floor(id / 100) : id;
    }
    return letter ? `${d[base] || `#${id}`} ${letter}` : d[base] || `#${id}`;
  }
  // Plain Vivillon (666) is the Meadow Pattern, a Pokédex entry of its own as each of its other patterns is: named with it
  // once the game has patterns, its packs having no label for it
  const rawName = (id) => {
    const d = nameDict[lang];
    if (!d) return `#${id}`;
    return id === 666 && d[id] && NS?.FORMS?.vivillonPool ? `${d[id]} (${T().vivBase})` : d[id] || formName(id, d);
  };
  const nameOf = (id) => esc(rawName(id));
  // The search's suggestions, the first max: species by name or number in the Pokédex's order, each followed, given the
  // species' other forms (formsByBase), by those whose name or number holds the search too. A form's name holds its
  // species' ("rotom" finds Rotom and its forms, "heat" Heat Rotom).
  function searchHits(text, forms = null, max = 8) {
    const q = String(text).trim().toLowerCase(), d = nameDict[lang], hits = new Set();
    if (!q || !d) return [];
    const has = (id, name) => String(name).toLowerCase().includes(q) || String(id) === q;
    for (const k in d) {
      const id = +k;
      if (!id || id > 9999) continue;
      if (has(id, d[k])) hits.add(id);
      if (forms) for (const f of forms.get(id) || []) if (has(f, rawName(f))) hits.add(f);
      if (hits.size >= max) break;
    }
    return [...hits].slice(0, max);
  }

  // ---------- Static sprites: trim transparent padding so they render larger ----------
  const sprites = new Map(), spriteJobs = new Map();
  function crop(src) {
    if (spriteJobs.has(src)) return spriteJobs.get(src);
    const job = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth, h = img.naturalHeight;
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0);
          const d = ctx.getImageData(0, 0, w, h).data;
          let x0 = w, y0 = h, x1 = -1, y1 = -1;
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            if (d[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
          }
          if (x1 < 0) return resolve({ url: src, w, h });
          const o = document.createElement('canvas');
          o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
          o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
          resolve({ url: o.toDataURL(), w: o.width, h: o.height });
        } catch { resolve({ url: src, w: img.naturalWidth, h: img.naturalHeight }); }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    }).then((s) => { if (s) sprites.set(src, s); return s; });
    spriteJobs.set(src, job);
    return job;
  }
  // Fit the trimmed sprite to its box; a pixel icon (data-px) only grows by whole steps, so its pixels stay square
  function paint(img, s) {
    if (!s) { img.style.visibility = 'hidden'; return; }
    const bw = +img.dataset.w || 30, bh = +img.dataset.h || 26, fit = Math.min(bw / s.w, bh / s.h);
    const k = img.dataset.px && fit >= 1 ? Math.floor(fit) : fit;
    img.src = s.url;
    img.style.width = Math.round(s.w * k) + 'px';
    img.style.height = Math.round(s.h * k) + 'px';
  }
  // Paints the sprites drawn anew; one the panel kept from before (see morph) is painted already
  function hydrate(root) {
    root.querySelectorAll('img[data-spr]:not([src])').forEach((img) => {
      const src = img.dataset.spr;
      if (sprites.has(src)) paint(img, sprites.get(src));
      else crop(src).then((s) => paint(img, s));
    });
  }
  const spr = (id, w = 30, h = 26, shiny = false) => (Number.isInteger(+id) && +id > 0 ? `<img data-spr="assets/pokemon/${shiny ? 'shiny/' : ''}${+id}.png" data-w="${w}" data-h="${h}" alt="">` : '');
  // A Pokémon's rank as the game counts it (none, then I to V), from the PC's copy while it is there; and its sprite
  // carrying the rank in a corner as the game's boxes do and a spark in the other when it is shiny, with its name,
  // level, shininess, rank and anything more on hover
  const RANKS = ['', 'I', 'II', 'III', 'IV', 'V'];
  function rankOf(m) {
    try { return Math.max(0, Math.floor(+NS.Game.rankOf((m?.uid && NS.Game.getMon(m.uid)) || m) || 0)); } catch { return 0; }
  }
  const rankBadge = (r) => (r > 0 ? `<i class="cc-rn">${RANKS[r] || r}</i>` : '');
  const shinyBadge = (m) => (m?.shiny ? `<img class="cc-shm" src="${GAME_PX.spark}" alt="">` : '');
  function sprRank(m, cls = '', more = '') {
    const r = rankOf(m), tip = [`${rawName(m.id)} Lv.${+m.level || 1}`, m.shiny && T().monShiny, r && T().rankTip(RANKS[r] || r), more].filter(Boolean).join(' · ');
    return `<span class="cc-pic${cls ? ` ${cls}` : ''}" title="${esc(tip)}">${spr(m.id, 30, 26, !!m.shiny)}${shinyBadge(m)}${rankBadge(r)}</span>`;
  }
  // Something done, said with a check: a team applied
  const doneHTML = (text) => `<span class="cc-done">${ico('check')}${text}</span>`;

  // ---------- UI ----------
  // Pixel icons in the style of the game's item sprites: the game's own where it has one (GAME_PX), drawn ones for the
  // rest and for the tabs, which need one size and weight
  const PX = {
    emblem: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgBAMAAACBVGfHAAAAMFBMVEUAAADpKjMlERXy7+uxFRuTlaD8oqafDxr7bW+FFB37Bwqwsr3R09zBHCmCfoonFhcEd9PuAAAAAXRSTlMAQObYZgAAAT5JREFUeNqF0TFLHGEQxvHfvu5pcznFwirg5poUSbGgYGNhoaRJcY19KgOp8hGsAiEhhIC1foRFbESwSWGjIFhYKMcbSBfIGTkJsmbPYu/OkCZTDX/mmXmYh38qAW3QhQDT/dVer9drQ4oQjn53ObnOYi0J0wvw56wZ6wkLVUQjvxxKqm9lRHg2XjpZX3wVaxDaNaadkZJdHfdX0FweBBJhvpoYXCGZGfxqxZSbDvbje9xuSzxZKwutD15kSH6G0CgLLjgEWVBA3uioXQShoLW5ulbGIapgnXVDUKL6/nJvccfYuv5Mf6W5+RfwnN26SzXh+uzRLOSXqc4xbnKPC15XkvrBE0tv351CN/G0g6lzXz6j/JSygTD3Zm4DW6MrVS6OjNmBk69wR3CRwY8DUEj5eDcO9raSjIL1EO9/6h5jeVqLUtesGQAAAABJRU5ErkJggg==',
    dex: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgBAMAAACBVGfHAAAAMFBMVEUAAAC3HSscEhv8sLviMTh4EBwFV7Z1dIDe3ev6VVsvIS0wm/f8foT37T3Gw9EVIE+J5RfrAAAAAXRSTlMAQObYZgAAATtJREFUeNplkLFKA0EURc+8nSwxVUCxECLrRrQNCIIgiOQHUohgqiVCCgu1TGd+wF5SBQULxeAnpNYsBItUEkasxCKxUVnJxmKzYaOvmeHMmzP3DfwpBYhDfwa6nY6b7FjJQ7oHQB80kg+NODcA7BkUUtzKVMoA48+DYwR37tRaMAAqU3cQMBnaeABqDAJYhXt7M35FA++3F2sPVIGvMxSry3fZ10p03LONgOwMKpAF+AEhfFncBzWcOiRbhcY4IfWOConBJFps3/fijvAcKAdcR8Bi/uQD24cR8GYPoysBh16UHh0pPL1tBwlp2Cf+RT3BzwHNyTZ11SVwQiNxjm8PuISlmWCBm2tCfeqABpD2AYWbHtQntLbbQmOtt2vk2mwM0YAiVQKeSrQK8GgQRt3p6CMDCsSJQWj4X7+2pVNkH5tR/AAAAABJRU5ErkJggg==',
    map: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgBAMAAACBVGfHAAAAMFBMVEUAAAClYTSUzlUkFBPxtX1Cne42eTjem1bPLij96sFdNh702Kd0oYu1bD+wikmKTiaQA1QJAAAAAXRSTlMAQObYZgAAATxJREFUeNqdkb9LAnEYhx+/38sUCyJBQUVC2sI4+EYQFFxDQw2NBUFwEPgXBA4urW1W0BAEB0Hg0NAYGVxrcHXQEBn9AAevtUhM7rDhILSxz/a+vB94eR74T6QamGB+6cPrX8jkI17/jSonByv5hXzHA1Qm05Iv15Lca7qZ9lAlpVreSEOSG744vBuf2PIvJ4veU08jkLAG3wfF3fJi4lwDYqOOb6Oc0v7qLQJ4s9CQAWNkQQOMKXxZdFnJ7sVdIQ3At3FJGFBFABVsNuELaCNg1q9jWieEfYHbhqiFqWvLAAKADQ2AHUDgWFHTMmDbgDgICjFSdh0dCICIrFytVykDztBcrelGZCN1Cl2LqFl4rzVdQeHsiO6x49xYHTckBkoPYT83dCL99KaFM+jj4f6PoN5n+P5vZoJ/mf4BRZhdIj6IetQAAAAASUVORK5CYII=',
    ball: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgBAMAAACBVGfHAAAAMFBMVEUAAAD8mZkvMDTvJyrx8fOWDBsWERS3ucRCQUglJCpcJi3JyM79/P0gICb3LCyeDhm0gt/qAAAAAXRSTlMAQObYZgAAASlJREFUeNqF0TFLXFEQBeBv7z6ucU3jP5BtAqkeCJayotv7C5LX5KXdLpAmlpbWVrcRW3+CWLsgpDakTFLc3WazsoIvxXtrIAScZpiZMzPncPgnem2qcQ4KiNUprBICVC0srtfih5xzznmvG6jz9nbOOee6A+Tb27bRVBTPFyyOX7+hEF89Gd8zxtkqBZS6GoLqZDFkATZjS2w9v+6Y3q/hftOLP/7u31S2AouxOsGwQnBxbHA06GT1BLGSPk5Sq/1QYOPz0nIg7JiOKGjmTh8MKT6hWE13sXF9BKYpcMWX+Qg8UfB4OZqExxnNHD3x3ffNM8sJ/bL5lQpYjsMOys6GuN8S3+VnElgNQZ9Z6mxoX2ienau/0S+9f9sC+Xow65dmN3f/8/bl+APun1vgbFcezgAAAABJRU5ErkJggg==',
    shiny: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgBAMAAACBVGfHAAAAMFBMVEUAAAD97EM4Fwb9xwH8fQH8+8GDcSP9ogE0Fgb97pHBWQP98HBJLAjDrTMzFQf82CpHUU8OAAAAAXRSTlMAQObYZgAAASRJREFUeNp9kT1Lw1AUhp97zXARCYm/4BKcdEyHTFJRoZvVKdDF0clZEOGCVld/gThYcZDOCg7q6OQitOBwh3QSKgSFIKU4pJHEimd7D+fj/YA/yrUlMAOIufvqxGC5BOTvfQmy/jk54gISdVgjzjsvgMN+F0a7AFxbDahktdawygBvFiTZIl6k211o72xZHEhXngwfHsN1RFy8VXwx33T8qxwZlB9a3JPhjxZ3MzSQ2Jxpqtmb5RwudcFXDVphBAoQAOrg+S6glZqJONU/Bei4FnDA7S2tjSTQwWoE6rYJBIDP+ExLsofHIAhA+CR1jQDU6/Y7+CSxyY9mC3UPgRMXX8jG4BEZCh6QbPjOTdnkC4gqrh9PhXfUqOaSTgfV+y/wSn0DukRLBPDRozsAAAAASUVORK5CYII=',
    slots: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgBAMAAACBVGfHAAAAMFBMVEUAAACUDBb8894hDAv70D7clAvIJzJXUFfgzbPzZGj97Hx7AhC6DhS2GCfzwDH931jlcNIxAAAAAXRSTlMAQObYZgAAAVxJREFUeNplkb9LAnEYhx+/3ytJQqygwaDEXTg8p7AQojYxCJ2vBv+ApqbmpvYa4mhscq9AaqlBuqkh0MSKq4hOSi9B7my4O4r68MILz/uDz8sLfxQBQAPX/AFSrcJhQCSQtScsq3hjASBAjhSgoashUHsFpfXCrQxG5G7UazYeo4mk+wxIsuwfX8UHPfE2tOQIgfSKl1LVPhvSkKqKINo02/TdeNss4GgoALjwkZKomovC19z78ADK9EvdmktE3u2EZ+xtSNeMyE27HYDkQ/QaAfe2XbK7JbsbOgUMMII2AbETww9mfODofujGVjiig44BRt4HT2DAGiTqIIgxBRVIgNcABcar1NaHYwxpAgqDybPT7RplVl8BInIxdICTAYTrtdLznfRyJ91q+8ZEqqI7lYJTESn/L0tHwXFiNgNArjTy5a0AKIwupoOlCz4wc/k6gJI/Dwqa9jv90zfcw36p5q0TswAAAABJRU5ErkJggg==',
    morning: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAAsEBP9gUD2XnT8z8P81hz8exT2XUAqDxIrEBMAAAAAAAAAAAAAAAAAAAAAAAAWqX1RAAAAAXRSTlMAQObYZgAAAHJJREFUeNplwaENwkAAAMBrS5MnmCIQnQOLYwIcs6DeNGkdgpB0BaZgBEZAIHB9haAkxeC446dAt7mS4wN5IBJkzRjLUbOQ7RF2WIW2LSs4bdeRwvyV3B9yh2lK72jGkKjkYUgMT7pl3fd9fczON3Dx5wu9DB2tTZwkLwAAAABJRU5ErkJggg==',
    day: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAA4EgD5iAH97in79+f8ygH97Wj1ewH8owH8uwEAAAAAAAAAAAAAAAAAAAAAAACtiUesAAAAAXRSTlMAQObYZgAAAHhJREFUeNo9w7EJAkEQQNE/Mxxs5qwaeCDYwp0VWI2Y2oEYC7ZiDVZgGYLCLiYOJmsiPngA2QH9RWWkISOGdIg/QpDZerI8o7BZcQHN82llm1310IAjlq4LLJ3Q8rzZ8ClV4TU0QOgD0ruq7Iq2+x5wescxgo4I/r7EyhyVPHIZfQAAAABJRU5ErkJggg==',
    night: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAD96aYiHBL95x3bu3D6+Or4vwL9+rokHRP13yUAAAAAAAAAAAAAAAAAAAAAAADjmsodAAAAAXRSTlMAQObYZgAAAGtJREFUeNptzbsJwlAYgNHjT8BHd0VLwVdwCZtsoCvoIjddxhBcQ8QtbEQySFAL23zNKT96apq/5TFliHlaQ3z3w7cxVimzW4rCRRymokN9K7I6ZXE+iauHz+ZOVLMsGNgunqOW8Kombd/ZD+YrE0/nVa/HAAAAAElFTkSuQmCC',
    indoor: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAADFIzX858AkFBb8nKHbvY5zOCGo2fakVjPsOEoAAAAAAAAAAAAAAAAAAAAAAAAMNqNdAAAAAXRSTlMAQObYZgAAAHZJREFUeNo9wbEKAXEcAOCv3/+ymAxnvtSt/HWyK6vyCMpTeQjewWqQzqzuBcSsTjbfBykjMN+nLEjld/aGxWE0zkIqP1VPWG7b+kuRdpfXveoEbbmp5RTlYDg4jxV9+8TkGHrrlZvABEKikgWNriFcpyfNw98Pf+oZ7Hl0EEoAAAAASUVORK5CYII=',
    rain: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAABopOsIGjMpVJhJesLy+v2i1fw2mfshc9B3wPwAAAAAAAAAAAAAAAAAAAAAAACmxhxuAAAAAXRSTlMAQObYZgAAAHRJREFUeNo9xTEKwkAURdE7749gpcEq5WcU0gpxCS4guBRXmsp6ekGHgBAIjFbxNAcgJUCgy9tBcFyYwEj24FxmcX1iYyBqoYfRLWRroX3F2n/LvpCN3DCXTwGQsyZHnAZ5d0OEw2aoDSDv7nIiNW93NfP3A9StHkfdRR5IAAAAAElFTkSuQmCC',
    storm: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAAxPWj97AIODRx7i7dGVYX6twImLlWgrNT9+okAAAAAAAAAAAAAAAAAAAAAAAA2eUeLAAAAAXRSTlMAQObYZgAAAHpJREFUeNpNzEEKAQEYQOFv5tc0G4W9FGUtk6SsXMDC1sLKTVzACaycYy6gxhEslAMoErGYjbd5i1cPokAQu2d2E0yv+fkhNem23ulKxMy7XHzyJDrzEr2G9WHrdZQowAmxHwKz/qYeZi7LSoP2917VbTyqbQAp0fTPD8hvFrQqeb5+AAAAAElFTkSuQmCC',
    sun: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAD8dwE5EwT93SfcBA798Lj8uAH7UgG+FANVHAMAAAAAAAAAAAAAAAAAAAAAAAD2YpvMAAAAAXRSTlMAQObYZgAAAHpJREFUeNplzS0KAlEUR/Ez//cW4Es2uSqYVIZJZjflCqyuxRW4A42C4MAFi8kPBMvAxSBYPOnXDoAMEMAX2dQwQsRzTBmQqBb36+v9ELFscjgVwzy/THsbaRJeb2WKlgQHT9zWdKcjoH4pK8gwS/XeXHD2bmfwN/31AfIkHr2Co4BHAAAAAElFTkSuQmCC',
    sand: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAABBIA3suHCNVjDKjUT83KnwvXb89NOfaDbmrWQAAAAAAAAAAAAAAAAAAAAAAAA2S5RrAAAAAXRSTlMAQObYZgAAAHxJREFUeNpNxTEOAVEQgOF/3ttCOZvNRiXZpd3EGXABdDpX0jmOAyg0Si+iUjGvso2MQiS+5hMQxY0Iw/n0Th+ptxya3gJiqckTLWSZnheriFL62XgNAv7I6xYLDqtTq0SuozTObgXe3Y7xDbBQ2StAJZsZANS77/xG+fcB7AYk4P/EakAAAAAASUVORK5CYII=',
    snow: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAABLrPgLFjaY2/zp+/wpXZZGn7tiuPyJ1vxNh68AAAAAAAAAAAAAAAAAAAAAAACjrWIKAAAAAXRSTlMAQObYZgAAAIJJREFUeNpNzTEOwVAcx/Gv37/0GYr3JiNd7I4gZnEKF3CJjuJE3SwSq602MbWRaELCM1h8LvAxIB82ICBfAwKLBhjCV7eIafF+tWF6FXVAowsi0cSvwGL37OMhbYy5XG8zKxPds8ez3SNiRdxtsU7qlsfsVINcUQgAjcPv+vQH/PkCc3wgMAVXowkAAAAASUVORK5CYII=',
    ash: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAABhYGsdDg9XLCjpsYaFhI+FSTs4Ghi+vcacWUoAAAAAAAAAAAAAAAAAAAAAAACYUIPlAAAAAXRSTlMAQObYZgAAAGdJREFUeNo9xrENgkAUANDHP02oVHSB84LuYKLDGFqHcSRGoLNzBmqjaEHiq16Csh4llM5DEN3wzRKtd1+PODRNAbHfIpis5sQi5rht5pT6mqk47qbTXYjLSxBazsssfAZ6KpHx9PcDdt8R6wo7IsMAAAAASUVORK5CYII=',
    fog: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAADAwcgtLS2WmKTs7PR9f41gYma8vst7fYqQk6AAAAAAAAAAAAAAAAAAAAAAAAAYANmyAAAAAXRSTlMAQObYZgAAAFlJREFUeNpjYCAMGJmcjH+ve8DAwJIqsIfJ6AEDAyODEgPDvwcMDCyKSswGDH8OvGUWZvh27x6r8xlGBgYmBQaGewyMDAzqAQx72J4zMjAwqXOxvrpHhFUMAJHYE25yoXIvAAAAAElFTkSuQmCC',
    blizzard: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAB3ja8dIi/1+v1TY4PA3vsvNktugaTO4/lNXHoAAAAAAAAAAAAAAAAAAAAAAABazFVnAAAAAXRSTlMAQObYZgAAAIFJREFUeNpFwT0KwkAURtH7vhmiAWHSphuDBCsJgqWrEAuxcQluwzW5CTcg1gqiY+EPFmPpOQ7QMNzxQHvOIBivEAhtYLbF0+4oui+ihvW+F72cmySrMUbxVFSXuaFoAbs6cqo+5S2LZgGAkwaPQPly+Sl791OQlt3RLB9QE9GUvx9aLBvxGLcX9gAAAABJRU5ErkJggg==',
    breeze: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAABStjoNKQ/m+q4tayeA0jy42fchVB8rhD+Ouu0AAAAAAAAAAAAAAAAAAAAAAACnP1stAAAAAXRSTlMAQObYZgAAAFdJREFUeNp9xbENggAUBcDjEbUmdFQ/JCa2rMIEjMAYlE7gJGxg3MER3EALa73m+KXy/axBptE9mEa7kHgT2sqreWZRhscqR9Kfbrgeum6DzJetIKX89QH4pwq3t+KmKgAAAABJRU5ErkJggg==',
    gale: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAD9/f00OUy83vx5qupjh7fd7PyAsO632/sxNkgAAAAAAAAAAAAAAAAAAAAAAAAmoM5zAAAAAXRSTlMAQObYZgAAAH1JREFUeNplwTEKwjAYgNEvfwI2UpCI2LqoOYVn8QS6GQqCTq7d6tjDeBq3dmkUoSKILm6+Bz8aQPwoCsDiNkYDglcDDajh+/URoArXPQpkuksfFvDl0a4RpO+y5QpjT92smNwxuCS4grMCm2/qw9NQR9omJsI2vcx7F/jzBfi1G53a6VSDAAAAAElFTkSuQmCC',
    time: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAADmjgUnFQ+s1PV2TCXAaAdeOyH4+/yzfDjkzWwAAAAAAAAAAAAAAAAAAAAAAAAYuGWtAAAAAXRSTlMAQObYZgAAAG5JREFUeNo9zTEOAUEUANA3f6dUyNYiSETrCHsZTuUkonEKKjs6layGZi0V7wIvscBFFpuWfckcGz2ZyUFQ+Tya8/Okor4N15egTMuUijRat53McH8XghinGcGSmqDfFiTmXX7fZbFq9LuSfvvfFw3pIOOV7CO2AAAAAElFTkSuQmCC',
    battle: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAD9/f0ZFyK5wda3fkhDR1bhuUpPJR387aZmanoAAAAAAAAAAAAAAAAAAAAAAAD85+kDAAAAAXRSTlMAQObYZgAAAINJREFUeNo1zjEOwVAcx/Fvf68iBpV0MuljNPQKHMEF3MEZnM1sMEv7WolNNS8Sg6R/C58TfODHafkEVjOX2LxHyVj4CIVHQzSvaCHlvrYk35/FuyfaAUFtvgMBrYAUinzxAcextWYyfYhT39VsEWEThtcVp/KSxbLNNCqrMFS33X/BFz0ILFEiWs1YAAAAAElFTkSuQmCC',
    xp: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAAppfwBG1RP0fsFX+b9/fyr9fwMbPNe2fwbmfsAAAAAAAAAAAAAAAAAAAAAAABBa/+AAAAAAXRSTlMAQObYZgAAAHRJREFUeNpjYEACTDBCXgHCYAoPgIq8E4IwVD+wMjAwMCsJBjJzGb3kZ/r/5aEC+7H3DCyPhXhXMzAwP2D6o32BgeGfDgMDA4uwsfEUBgZGBiZDtl//zzEwM2hwc/L/YfnAxMAQfe92AgMDAwOTAgODEpITAM1aGD4GilzZAAAAAElFTkSuQmCC',
    money: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAAwEQD8wQHSbAH986bzoQKUSAD81yz953fyjAEAAAAAAAAAAAAAAAAAAAAAAAAfpXe4AAAAAXRSTlMAQObYZgAAAIdJREFUeNo9wT0OAVEYhtHnvYOIau6EmIb4qzXqCYUF3EQswApswVJsRENhEzImOoVkohIyH51zALwHIpTMUng5fGJFY4PD9Qs+QhoC1O+OABBwHAOsL0R6d9J0Oj5I4ZxZfqscp/lo8txRY6DcYkNa9fY0Ww/RXla2sK1QN7P8WgoU8y35+wGZwyMdKASjiQAAAABJRU5ErkJggg==',
    bag: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAACrXz4mDQl7Qiz72bVCHhPlox7AfU1oNy2bUzcAAAAAAAAAAAAAAAAAAAAAAADNITqPAAAAAXRSTlMAQObYZgAAAINJREFUeNo9wTEOAUEAhtFv/t3YUVnbKDSTiQMQrTOII6jUjuAIbuAYStkDSJQ66wQzopHJZOm8B+A9UICo6kgJDgyIoQ8hOsT0CvsG8QZOG4xGYG11F9hDqnGFOTJb3XI2+MXjtT5/So2b71MJsWsn236AYDmH1ImQL7HtMXig7/j7AemNIbcnuCJTAAAAAElFTkSuQmCC',
  };
  const GAME_PX = { egg: 'assets/items/mystery-egg.png', spark: 'assets/ui/sparkle.svg', mine: 'assets/ui/explorer-kit.png', mega: 'assets/ui/mega-symbol.png' };
  // The game's icons for a step's kind: its timeline's grass and Pokémon Center, and its icon set's other kinds
  const STEP_PX = { wild: 'assets/ui/tallgrass-icon.png', heal: 'assets/ui/pokecenter.png', item: 'assets/ui/calcium.png', static: 'assets/ui/shiny-charm.png', berry: 'assets/ui/berry-leppa.png', gift: 'assets/items/premier-ball.png' };
  const TABS = [['chapter', 'tabChapter', PX.map], ['queue', 'tabHunt', PX.ball], ['dex', 'tabDex', PX.dex], ['shiny', 'tabShiny', PX.shiny], ['slots', 'tabSlots', PX.slots], ['mine', 'tabMine', GAME_PX.mine], ['battle', 'tabBattle', PX.battle]];
  // Control glyphs: 24-unit line drawings in the text colour
  const SVG = {
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.4a2.6 2.6 0 0 1 5 .9c0 1.8-2.5 2.2-2.5 3.9"/><path d="M12 17.3v.1"/>',
    grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    left: '<path d="m15 18-6-6 6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    reset: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9"/><path d="M4.5 4.5V9H9"/>',
    open: '<path d="M14 4h6v6M20 4l-8.5 8.5M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
    ball: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h5.6M14.9 12h5.6"/><circle cx="12" cy="12" r="2.9"/>',
    medal: '<circle cx="12" cy="9" r="5.5"/><path d="M8.6 13.4 7 21l5-2.6 5 2.6-1.6-7.6"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
  };
  const ico = (k) => `<svg class="cc-ico" viewBox="0 0 24 24" aria-hidden="true">${SVG[k]}</svg>`;
  // A pixel icon trimmed to its art and grown by whole steps into a box (see paint)
  const pxi = (src, box, cls = '', title = '') => `<img class="cc-px${cls ? ' ' + cls : ''}" data-spr="${esc(src)}" data-w="${box}" data-h="${box}" data-px="1" alt=""${title ? ` title="${esc(title)}"` : ''}>`;
  const spark = () => `<img class="cc-spark" src="${GAME_PX.spark}" alt="">`;
  // Daytime and weather by the game's keys; a key without an icon keeps the game's own symbol
  const condIcon = (k, name, glyph) => (PX[k] ? pxi(PX[k], 16, '', name) : `<span class="cc-glyph" title="${esc(name)}">${esc(glyph || '')}</span>`);
  const condIcons = (keys) => [...keys].map((k) => { const c = cond(k); return condIcon(k, c.name, c.icon); }).join('');
  // A (?) button: its text is the language's help entry, or one passed in that depends on the state
  const helpBtn = (k, text = '') => `<button class="cc-help" type="button" data-help="${k}"${text ? ` data-text="${esc(text)}"` : ''} aria-label="${esc(T().aHelp)}">${ico('help')}</button>`;
  // A switch row: what it does (its tip on hover), lit while on; its click goes by data-act
  const tog = (act, on, label, tip = '', attrs = '') => `<button class="cc-tog${on ? ' cc-on' : ''}" type="button" data-act="${act}"${attrs} aria-pressed="${on}"${tip ? ` title="${esc(tip)}"` : ''}><span>${label}</span><span class="cc-switch"><i></i></span></button>`;
  // The one queue button: + 加入, then ✓ 已加入, which takes it out again. Forms use the game's numeric form id; a
  // Pokédex row can pass its already computed source. Nothing to queue, no button.
  function queueBtn(id, source = dexSource(id, dexStatus(id) === 'owned')) {
    const add = source.add ?? (inQueue(id) ? id : null);
    if (add == null) return '';
    const t = T(), on = !!source.queued || inQueue(add);
    return `<button type="button" class="cc-radd cc-qadd${on ? ' cc-in' : ''}" data-queue-row="${id}" data-queue-id="${add}" aria-pressed="${on}"${on ? ` title="${esc(t.aRemove)}"` : ''}>${ico(on ? 'check' : 'plus')}${on ? t.dexIn : t.dexAdd}</button>`;
  }
  // The Hunt tab's first card: off, replay this chapter (by one of three conditions) or hunt the queue. While paused, the
  // paused choice stays selected in amber, and pressing it resumes
  function autoCardHTML() {
    const t = T(), mode = autoMode(), paused = !mode && lastMode?.mode ? lastMode.mode : null, shown = mode || paused;
    const replay = replayModes.includes(shown), cls = `cc-seg cc-wide cc-mode${paused ? ' cc-paused' : ''}`;
    const tip = (k) => (k === 'steps' ? t.modeTips.steps(stepAt) : t.modeTips[k] || '');
    const b = (k, sel, title = '') => `<button type="button" data-mode="${k}" aria-pressed="${sel}"${sel ? ' class="cc-sel"' : ''}${title ? ` title="${esc(title)}"` : ''}>${esc(t.modes[k])}</button>`;
    const main = `<div class="${cls}" role="group" aria-label="${esc(t.autoLabel)}">${b('off', !shown)}${b('replay', replay)}${b('queue', shown === 'queue', tip('queue'))}</div>`;
    const step = shown === 'steps';
    const sub = replay ? `<div class="${cls}" role="group" aria-label="${esc(t.modes.replay)}">${b('chapter', shown === 'chapter', tip('chapter'))}${b('items', shown === 'items', tip('items'))}`
      + `<div class="cc-stepseg${step ? ' cc-sel' : ''}" role="button" tabindex="0" data-mode="steps" aria-pressed="${step}" title="${esc(tip('steps'))}"><span>${esc(t.modeStepA)}</span>`
      + `<input class="cc-stepin" type="number" min="1" max="99" inputmode="numeric" value="${stepAt}" data-stepat aria-label="${esc(t.stepNum)}"><span>${esc(t.modeStepB)}</span></div></div>` : '';
    return `<div class="cc-sec cc-autocard"><div class="cc-label"><span>${esc(t.autoLabel)}</span>${helpBtn('auto')}</div>${main}${sub}</div>`;
  }
  // The game's own breakpoint: below it, its menu becomes a bar along the bottom
  const PHONE = '(max-width: 640px)';
  const CSS = `
#cc-btn{position:fixed;right:76px;bottom:18px;z-index:99998;width:48px;height:48px;padding:0;border-radius:14px;border:1px solid #2c3450;background:linear-gradient(180deg,#1d2335,#131826);cursor:pointer;display:grid;place-items:center;box-shadow:0 6px 18px rgba(0,0,0,.45);touch-action:none;user-select:none}
#cc-btn:hover{border-color:#f6c445}
#cc-btn:focus-visible{outline:2px solid #f6c445;outline-offset:2px}
#cc-btn>img{width:32px;height:32px;image-rendering:pixelated}
#cc-btn.cc-on::after{content:"";position:absolute;top:-4px;right:-4px;width:11px;height:11px;border-radius:50%;background:#56d27a;border:2px solid #0f1320;box-shadow:0 0 8px rgba(86,210,122,.6)}
#cc-panel{--bg:#0e121c;--head:#121726;--card:#161b29;--card2:#1e2436;--line:#262d44;--line2:#363f5f;--text:#eef1f8;--soft:#c9cfe2;--dim:#9aa4bc;--faint:#737e9b;--acc:#f6c445;--ink:#1a1405;--good:#56d27a;--shiny:#ffb648;--bad:#ff7b7b;position:fixed;right:76px;bottom:76px;z-index:99999;width:400px;height:600px;max-height:calc(100vh - 96px);overflow:hidden;display:none;flex-direction:column;background:var(--bg);color:var(--text);border:1px solid var(--line2);border-radius:14px;box-shadow:0 18px 48px rgba(0,0,0,.55);font:13px/1.45 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;text-align:left;text-autospace:normal}
#cc-panel.cc-open{display:flex}
#cc-panel *{box-sizing:border-box}
#cc-panel img{image-rendering:pixelated}
#cc-panel button{font:inherit;color:inherit}
#cc-panel button:focus-visible,#cc-panel select:focus-visible,#cc-panel input:focus-visible,#cc-panel .cc-stepseg:focus-visible,#cc-panel .cc-dexrow:focus-visible,#cc-panel .cc-n:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
#cc-panel [hidden]{display:none!important}
#cc-panel .cc-ico{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
#cc-panel .cc-px{flex:none}
#cc-panel .cc-spark{width:14px;height:14px;flex:none;vertical-align:-2px}
#cc-panel .cc-glyph{font-size:14px;line-height:1}
#cc-panel .cc-head,#cc-panel .cc-status,#cc-panel .cc-tabs,#cc-panel .cc-qtop,#cc-panel .cc-dextop{flex:none}
#cc-panel .cc-status{padding:0 8px 8px;background:var(--head)}
#cc-panel .cc-statebar{display:flex;align-items:center;gap:8px;padding:6px 6px 6px 8px;background:var(--card);border:1px solid rgba(255,255,255,.04);border-radius:12px}
#cc-panel .cc-state{flex:1;display:flex;align-items:center;gap:10px;min-width:0;padding:2px 4px 2px 2px;border:0;border-radius:8px;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
#cc-panel .cc-state:hover{background:rgba(255,255,255,.04)}
#cc-panel .cc-statei{position:relative;display:grid;place-items:center;flex:none;width:32px;height:32px}
#cc-panel .cc-statei .cc-dot{position:absolute;right:-2px;bottom:-2px;width:10px;height:10px;border:2px solid var(--card);border-radius:50%;background:var(--faint)}
#cc-panel .cc-statebar[data-state="good"] .cc-dot{background:var(--good);box-shadow:0 0 6px rgba(86,210,122,.8)}
#cc-panel .cc-statebar[data-state="warn"] .cc-dot,#cc-panel .cc-statebar[data-state="paused"] .cc-dot{background:var(--shiny)}
#cc-panel .cc-statebar[data-state="bad"] .cc-dot{background:var(--bad)}
#cc-panel .cc-statebar[data-state="off"] .cc-statei .cc-px,#cc-panel .cc-statebar[data-state="paused"] .cc-statei .cc-px{filter:grayscale(.75) brightness(.8);opacity:.85}
#cc-panel .cc-statet{display:flex;flex-direction:column;gap:1px;min-width:0}
#cc-panel .cc-statet>b{overflow:hidden;font-size:13px;font-weight:600;color:var(--text);white-space:nowrap;text-overflow:ellipsis}
#cc-panel .cc-statet .cc-spark{width:12px;height:12px;margin-left:4px;vertical-align:-1px}
#cc-panel .cc-statebar[data-state="warn"] .cc-stat,#cc-panel .cc-statebar[data-state="paused"] .cc-stat{color:var(--shiny)}
#cc-panel .cc-statebar[data-state="bad"] .cc-stat{color:var(--bad)}
#cc-panel .cc-power{flex:none}
#cc-panel .cc-head{display:flex;align-items:center;gap:8px;height:44px;padding:0 6px 0 10px;background:var(--head);cursor:move;user-select:none;touch-action:none}
#cc-panel .cc-logo{width:24px;height:24px;flex:none}
#cc-panel .cc-title{min-width:0;font-weight:700;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-gap{flex:1}
#cc-panel .cc-updchip{display:inline-flex;align-items:center;gap:5px;flex:none;height:24px;padding:0 9px 0 8px;border:1px solid rgba(246,196,69,.45);border-radius:999px;background:rgba(246,196,69,.12);color:var(--acc);font-size:11.5px;font-weight:600;line-height:1;white-space:nowrap;cursor:pointer}
#cc-panel .cc-updchip::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--acc);box-shadow:0 0 6px rgba(246,196,69,.8)}
#cc-panel .cc-iconbtn{display:grid;place-items:center;flex:none;width:32px;height:32px;padding:0;border:0;border-radius:8px;background:none;color:var(--dim);cursor:pointer}
#cc-panel .cc-iconbtn:hover,#cc-panel .cc-iconbtn.cc-on{color:var(--text);background:var(--card2)}
#cc-panel .cc-iconbtn .cc-ico{width:18px;height:18px}
#cc-panel .cc-grab{display:none;flex:none;justify-content:center;align-items:center;width:100%;height:16px;padding:0;border:0;background:var(--head);cursor:grab;touch-action:none}
#cc-panel .cc-grab i{width:38px;height:4px;border-radius:2px;background:var(--line2)}
#cc-panel .cc-resize{position:absolute;left:14px;right:14px;bottom:0;height:7px;cursor:ns-resize;touch-action:none;z-index:1}
#cc-panel .cc-resize::after{content:"";position:absolute;left:50%;bottom:2px;width:38px;height:3px;margin-left:-19px;border-radius:2px;background:var(--line2);opacity:0;transition:opacity .15s}
#cc-panel:hover .cc-resize::after{opacity:1}
#cc-panel .cc-tabs{display:grid;grid-template-columns:repeat(${TABS.length},minmax(0,1fr));gap:4px;padding:0 8px 8px;background:var(--head);border-bottom:1px solid var(--line);user-select:none}
#cc-panel .cc-tabs button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-width:0;height:58px;padding:0;border:0;border-radius:10px;background:none;color:var(--dim);font-size:11.5px;font-weight:500;line-height:1.1;cursor:pointer;transition:background .15s,color .15s}
#cc-panel .cc-tabi{position:relative;display:grid;place-items:center;width:32px;height:32px;flex:none}
#cc-panel .cc-qbadge{position:absolute;top:-3px;right:-9px;min-width:16px;height:16px;padding:0 4px;border:2px solid var(--head);border-radius:999px;box-sizing:content-box;background:var(--acc);color:var(--ink);font:600 10.5px/16px system-ui,sans-serif;text-align:center}
#cc-panel .cc-tabs .cc-px{filter:grayscale(.75) brightness(.8);opacity:.85;transition:filter .15s,opacity .15s}
#cc-panel .cc-tabs button>span:last-child{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#cc-panel .cc-tabs button:hover{color:var(--text);background:rgba(255,255,255,.04)}
#cc-panel .cc-tabs button:hover .cc-px,#cc-panel .cc-tabs button.cc-sel .cc-px{filter:none;opacity:1}
#cc-panel .cc-tabs button.cc-sel{color:var(--acc);background:rgba(246,196,69,.12)}
#cc-panel .cc-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-gutter:stable;scrollbar-width:thin;scrollbar-color:var(--line2) transparent;padding:10px 4px 12px 10px;display:flex;flex-direction:column;gap:10px}
#cc-panel .cc-body>*{flex:none}
#cc-panel .cc-sec{padding:12px;background:var(--card);border:1px solid rgba(255,255,255,.04);border-radius:12px}
#cc-panel .cc-label{display:flex;align-items:center;gap:6px;min-height:22px;margin:-2px 0 10px;font-size:12px;font-weight:600;color:var(--dim)}
#cc-panel .cc-label>span:first-child{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#cc-panel .cc-meta{flex:none;font-weight:500;color:var(--faint);white-space:nowrap}
#cc-panel .cc-help{display:inline-grid;place-items:center;flex:none;width:24px;height:24px;margin:-2px -5px -2px 0;padding:0;border:0;border-radius:50%;background:none;color:var(--faint);cursor:pointer}
#cc-panel .cc-help:hover,#cc-panel .cc-help.cc-on{color:var(--acc);background:rgba(246,196,69,.12)}
#cc-panel .cc-help .cc-ico{width:15px;height:15px}
#cc-panel .cc-sub{margin-top:6px;font-size:12px;color:var(--dim)}
#cc-panel .cc-note{margin:6px 0 0;font-size:11.5px;color:var(--faint)}
#cc-panel .cc-empty{display:flex;align-items:center;flex-wrap:wrap;gap:4px 12px;font-size:12.5px;color:var(--dim)}
#cc-panel .cc-dim{color:var(--dim)}
#cc-panel .cc-okc{color:var(--good)}
#cc-panel .cc-warn{color:var(--acc)}
#cc-panel .cc-risk{flex:none;display:flex;flex-direction:column;align-items:flex-start;gap:6px;margin:8px 8px 0;padding:10px 12px;border:1px solid rgba(246,196,69,.4);border-radius:10px;background:rgba(246,196,69,.07);font-size:12px;line-height:1.5;color:var(--soft)}
#cc-panel .cc-risk[hidden]{display:none}
#cc-panel .cc-risk b{color:var(--acc);font-size:12.5px}
#cc-panel .cc-risk p{margin:0}
#cc-panel .cc-big{font:44px/.8 "Jersey 10",system-ui;letter-spacing:.5px;color:var(--text)}
#cc-panel .cc-kv{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:4px 0;font-size:12.5px}
#cc-panel .cc-kv>span{color:var(--dim)}
#cc-panel .cc-kv>b{display:inline-flex;align-items:center;gap:6px;font-weight:600;text-align:right}
#cc-panel .cc-pill{display:inline-flex;align-items:center;gap:3px;height:20px;padding:0 8px;border-radius:999px;background:rgba(255,255,255,.07);color:var(--dim);font-size:11px;font-weight:600;line-height:1;white-space:nowrap}
#cc-panel .cc-pill.cc-good{background:rgba(86,210,122,.14);color:var(--good)}
#cc-panel .cc-pill.cc-shiny{background:rgba(255,182,72,.16);color:var(--shiny)}
#cc-panel .cc-pill.cc-gold{background:rgba(246,196,69,.15);color:var(--acc)}
#cc-panel .cc-pill.cc-bad{background:rgba(255,123,123,.14);color:var(--bad)}
#cc-panel .cc-link{display:inline-flex;align-items:center;gap:4px;margin:-4px -6px;padding:4px 6px;border:0;border-radius:6px;background:none;color:var(--acc);font-size:12px;font-weight:600;text-decoration:none;cursor:pointer}
#cc-panel .cc-link:hover{background:rgba(246,196,69,.1)}
#cc-panel .cc-link .cc-ico{width:14px;height:14px}
#cc-panel .cc-prog{height:6px;border-radius:99px;background:var(--card2);overflow:hidden}
#cc-panel .cc-prog>i{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,#f6c445,#ffd978)}
#cc-panel .cc-pop,#cc-panel .cc-tip{position:absolute;z-index:5;border:1px solid var(--line2);border-radius:12px;background:#20263a;box-shadow:0 12px 32px rgba(0,0,0,.6)}
#cc-panel .cc-pop{top:46px;right:8px;width:270px;display:flex;flex-direction:column;gap:12px;padding:12px}
#cc-panel .cc-pop>b{font-size:12px;color:var(--dim)}
#cc-panel .cc-poprow{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12.5px;color:var(--soft)}
#cc-panel .cc-poprow>span:last-child{display:inline-flex;align-items:center;gap:6px}
#cc-panel .cc-renew{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0 2px}
#cc-panel .cc-renew>button{position:relative;display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;padding:0;border:1px solid var(--line);border-radius:8px;background:var(--card);cursor:pointer;opacity:.45}
#cc-panel .cc-renew>button:hover,#cc-panel .cc-renew>button.cc-on{opacity:.85}
#cc-panel .cc-renew>button.cc-sel{opacity:1;border-color:rgba(246,196,69,.55);background:rgba(246,196,69,.1)}
#cc-panel .cc-renew img{width:24px;height:24px}
#cc-panel .cc-renew i{position:absolute;right:-5px;bottom:-6px;padding:0 3px;border-radius:5px;background:#2f8f57;color:#fff;font-size:9px;font-style:normal;font-weight:700;line-height:13px;pointer-events:none}
#cc-panel .cc-tip{max-width:min(300px,calc(100% - 16px));max-height:calc(100% - 16px);overflow-y:auto;overscroll-behavior:contain;padding:10px 12px;color:var(--soft);font-size:12.5px;line-height:1.55;white-space:pre-line}
#cc-panel .cc-where{display:flex;align-items:center;gap:8px}
#cc-panel .cc-ch{flex:1;min-width:0;font-weight:700;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-conds{display:inline-flex;align-items:center;gap:4px;flex:none}
#cc-panel .cc-stepn{flex:none;font:24px/1 "Jersey 10",system-ui;color:var(--text);white-space:nowrap}
#cc-panel .cc-stepn small{font-size:16px;color:var(--faint)}
#cc-panel .cc-route,#cc-panel .cc-ticks{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:3px}
#cc-panel .cc-route{margin-top:16px}
#cc-panel .cc-n{position:relative;display:flex;align-items:center;justify-content:center;height:22px;border-radius:5px;background:var(--card2);cursor:pointer}
#cc-panel .cc-n.cc-catch{background:#2e375a}
#cc-panel .cc-n.cc-hit{background:rgba(246,196,69,.3);box-shadow:inset 0 0 0 1.5px var(--acc)}
#cc-panel .cc-n.cc-past{opacity:.3}
#cc-panel .cc-n.cc-cur{box-shadow:0 0 0 2px var(--card),0 0 0 3.5px var(--text)}
#cc-panel .cc-n.cc-hit.cc-cur{box-shadow:inset 0 0 0 1.5px var(--acc),0 0 0 2px var(--card),0 0 0 3.5px var(--text)}
#cc-panel .cc-n.cc-end::after{content:"";position:absolute;left:1px;right:1px;bottom:-6px;height:3px;border-radius:2px;background:var(--good)}
#cc-panel .cc-n img.cc-si{width:auto;max-width:100%;height:16px;object-fit:contain;image-rendering:pixelated;pointer-events:none}
#cc-panel .cc-n .cc-si.cc-phx{opacity:.45}
#cc-panel .cc-n .cc-dot{width:6px;height:6px;border-radius:2px;background:var(--faint);opacity:.6}
#cc-panel .cc-n .cc-spark{position:absolute;left:50%;top:-14px;width:12px;height:12px;transform:translateX(-50%);pointer-events:none}
#cc-panel .cc-ticks{margin-top:9px;font:13px/1 "Jersey 10",system-ui;color:var(--faint)}
#cc-panel .cc-ticks span{text-align:center}
#cc-panel .cc-sum{margin-top:10px;font-size:12.5px;color:var(--soft)}
#cc-panel .cc-sum b{color:var(--acc);font-weight:600}
#cc-panel .cc-mons{display:grid;grid-template-columns:repeat(auto-fill,minmax(42px,1fr));gap:6px}
#cc-panel .cc-mon{position:relative;height:42px;display:flex;align-items:center;justify-content:center;padding:0;border:1px solid transparent;border-radius:10px;background:var(--card2);cursor:pointer;transition:border-color .12s,background .12s}
#cc-panel .cc-mon:hover{border-color:var(--line2)}
#cc-panel .cc-mon>img[data-spr]{max-width:none;max-height:none;flex:none}
#cc-panel .cc-mon.cc-got>img[data-spr]{opacity:.45}
#cc-panel .cc-mon.cc-new::before{content:"";position:absolute;top:5px;left:5px;width:6px;height:6px;border-radius:50%;background:var(--good)}
#cc-panel .cc-mon.cc-tgt{border-color:var(--acc);background:rgba(246,196,69,.13)}
#cc-panel .cc-mon.cc-tgt>img[data-spr]{opacity:1}
#cc-panel .cc-badge{position:absolute;top:-6px;right:-6px;display:grid;place-items:center;width:17px;height:17px;border-radius:50%;background:var(--acc);color:var(--ink);box-shadow:0 0 0 2px var(--card)}
#cc-panel .cc-badge .cc-ico{width:11px;height:11px;stroke-width:3.2}
#cc-panel .cc-mon .cc-w{position:absolute;right:1px;bottom:1px;display:flex}
#cc-panel .cc-mon .cc-ph{position:absolute;left:3px;bottom:3px;width:12px;height:12px}
#cc-panel .cc-offlabel{display:flex;align-items:center;gap:8px;margin:14px 0 8px;font-size:11.5px;color:var(--faint)}
#cc-panel .cc-offlabel::after{content:"";flex:1;height:1px;background:var(--line)}
#cc-panel .cc-off .cc-mon{background:transparent;border:1px dashed var(--line2)}
#cc-panel .cc-foldbtn{display:flex;align-items:center;gap:6px;flex:1;min-width:0;padding:0;border:0;background:none;color:var(--dim);font-size:12px;font-weight:600;text-align:left;cursor:pointer}
#cc-panel .cc-foldbtn>span:nth-child(2){flex:1}
#cc-panel .cc-foldbtn .cc-ico{width:14px;height:14px;transition:transform .15s}
#cc-panel .cc-foldbtn[aria-expanded="false"] .cc-ico{transform:rotate(-90deg)}
#cc-panel .cc-drops>.cc-label{margin-bottom:0}
#cc-panel .cc-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:6px;margin-top:10px}
#cc-panel .cc-tile{display:flex;align-items:center;gap:8px;min-width:0;padding:8px 8px 8px 6px;border-radius:10px;background:var(--card2)}
#cc-panel .cc-tico{display:grid;place-items:center;flex:none;width:32px;height:32px}
#cc-panel .cc-tv{display:flex;flex-direction:column;gap:3px;min-width:0}
#cc-panel .cc-tile b{display:flex;align-items:center;gap:3px;font:20px/1 "Jersey 10",system-ui;color:var(--text);white-space:nowrap}
#cc-panel .cc-tile small{font-size:11px;line-height:1.2;color:var(--faint);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-tile small+small{color:var(--dim)}
#cc-panel .cc-items{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;margin-top:10px;font-size:12px;color:var(--soft);font-variant-numeric:tabular-nums}
#cc-panel .cc-items>span{display:inline-flex;align-items:center}
#cc-panel .cc-drops .cc-link{margin-top:6px}
#cc-panel .cc-qtop{position:relative;padding:8px 8px 0}
#cc-panel .cc-dextop{display:flex;flex-direction:column;gap:6px;padding:8px 8px 0}
#cc-panel .cc-search{width:100%;height:34px;padding:0 12px;background:var(--card);border:1px solid var(--line);border-radius:10px;color:var(--text);font:13px system-ui,"PingFang SC","Microsoft YaHei",sans-serif}
#cc-panel .cc-search::placeholder{color:var(--faint)}
#cc-panel .cc-search:focus{outline:none;border-color:var(--acc);box-shadow:0 0 0 3px rgba(246,196,69,.14)}
#cc-panel .cc-sugs{position:absolute;left:8px;right:8px;top:46px;z-index:4;background:var(--card2);border:1px solid var(--line2);border-radius:10px;box-shadow:0 10px 24px rgba(0,0,0,.5);overflow:hidden}
#cc-panel .cc-sug{display:flex;align-items:center;gap:8px;width:100%;height:38px;padding:0 10px;background:none;border:0;cursor:pointer;text-align:left}
#cc-panel .cc-sug:not(:disabled):hover,#cc-panel .cc-sug:focus-visible{background:rgba(255,255,255,.05);outline:none}
#cc-panel .cc-sug:disabled{cursor:default;opacity:.55}
#cc-panel .cc-sug .cc-sp{width:28px}
#cc-panel .cc-sug small{display:inline-flex;align-items:center;gap:4px;margin-left:auto;font-size:11px;color:var(--dim)}
#cc-panel .cc-sug small .cc-ico{width:13px;height:13px;color:var(--acc)}
#cc-panel .cc-dexbar{display:flex;align-items:center;gap:6px}
#cc-panel .cc-dexbar .cc-search{flex:1;min-width:0}
#cc-panel .cc-dextop select{flex:1 1 0;width:0;min-width:0;height:34px;padding:0 24px 0 10px;background:var(--card) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%239aa4bc' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E") no-repeat right 8px center/13px 13px;color:var(--text);border:1px solid var(--line);border-radius:10px;font:12.5px system-ui,"PingFang SC","Microsoft YaHei",sans-serif;appearance:none;-webkit-appearance:none;color-scheme:dark;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-dextop select:hover{border-color:var(--line2)}
#cc-panel .cc-dextop select:focus{outline:none;border-color:var(--acc);box-shadow:0 0 0 3px rgba(246,196,69,.14)}
#cc-panel .cc-dextop option{background:var(--card);color:var(--text)}
/* Where the browser lets a select's list be styled, it matches the panel instead of the system menu. A phone keeps the
   system picker: there the 16px label of a long option would push the styled select's icon out of its box. */
@media not all and ${PHONE}{@supports (appearance:base-select){
#cc-panel .cc-dextop select,#cc-panel .cc-dextop select::picker(select){appearance:base-select}
#cc-panel .cc-dextop select{display:flex;align-items:center;gap:4px;padding:0 8px 0 10px;background-image:none}
#cc-panel .cc-dextop select::picker-icon{color:var(--faint);transition:rotate .15s}
#cc-panel .cc-dextop select:open::picker-icon{rotate:180deg}
#cc-panel .cc-dextop select::picker(select){margin-top:4px;padding:4px;border:1px solid var(--line2);border-radius:10px;background:var(--card);color:var(--text);box-shadow:0 12px 28px rgba(0,0,0,.5);max-height:min(340px,55vh)}
#cc-panel .cc-dextop option{gap:6px;padding:7px 10px;border-radius:7px;font-size:13px;background:none;cursor:pointer}
#cc-panel .cc-dextop option:hover,#cc-panel .cc-dextop option:focus-visible{background:rgba(246,196,69,.1);outline:none}
#cc-panel .cc-dextop option:checked{color:var(--acc);font-weight:600}
#cc-panel .cc-dextop option::checkmark{color:var(--acc)}
}}
#cc-panel .cc-dexforms{position:relative;display:inline-flex;align-items:center;gap:4px;flex:none;height:34px;padding:0 11px;border:1px solid var(--line);border-radius:10px;background:var(--card);font-size:12.5px;color:var(--soft);cursor:pointer;white-space:nowrap;user-select:none}
#cc-panel .cc-dexforms:hover{border-color:var(--line2)}
#cc-panel .cc-dexforms:has(input:checked){border-color:rgba(246,196,69,.55);background:rgba(246,196,69,.08);color:var(--acc)}
#cc-panel .cc-dexforms:has(input:focus-visible){outline:2px solid var(--acc);outline-offset:1px}
#cc-panel .cc-dexforms input{position:absolute;width:1px;height:1px;margin:0;opacity:0;pointer-events:none}
#cc-panel .cc-dexforms .cc-ico{display:none;width:13px;height:13px}
#cc-panel .cc-dexforms:has(input:checked) .cc-ico{display:block}
#cc-panel .cc-filterbtn .cc-ico{display:block}
#cc-panel .cc-filterbtn[aria-expanded="true"]{border-color:var(--line2)}
#cc-panel .cc-filterbtn.cc-on{border-color:rgba(246,196,69,.55);background:rgba(246,196,69,.08);color:var(--acc)}
#cc-panel .cc-filterbtn:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
#cc-panel .cc-q{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
#cc-panel .cc-tog+.cc-q,#cc-panel .cc-sub+.cc-q{margin-top:8px}
#cc-panel .cc-qi{display:grid;grid-template-columns:22px 36px minmax(0,1fr) auto;align-items:center;gap:8px;min-height:48px;padding:4px 6px 4px 2px;border-radius:10px;background:var(--card2);border:1px solid transparent}
#cc-panel .cc-qi.cc-ri{grid-template-columns:36px minmax(0,1fr) auto;padding-left:6px}
#cc-panel .cc-qi.cc-active,#cc-panel .cc-qi.cc-chosen{border-color:rgba(246,196,69,.7);background:rgba(246,196,69,.07)}
#cc-panel .cc-qi.cc-dragging{position:relative;z-index:2;background:var(--card);box-shadow:0 6px 16px rgba(0,0,0,.45)}
#cc-panel .cc-qi.cc-before{box-shadow:inset 0 2px 0 var(--acc)}
#cc-panel .cc-qi.cc-after{box-shadow:inset 0 -2px 0 var(--acc)}
#cc-panel .cc-grip{align-self:stretch;display:flex;align-items:center;justify-content:center;color:var(--faint);cursor:grab;user-select:none;touch-action:none}
#cc-panel .cc-grip .cc-ico{stroke-width:3.4}
@media (pointer:coarse){#cc-panel .cc-qi[data-qi]{grid-template-columns:30px 36px minmax(0,1fr) auto}#cc-panel .cc-grip .cc-ico{width:20px;height:20px}#cc-panel .cc-help{width:30px;height:30px}#cc-panel .cc-stepseg .cc-stepin{width:26px;height:26px}#cc-panel .cc-link,#cc-panel .cc-foldbtn{position:relative}#cc-panel .cc-link::after{content:"";position:absolute;inset:-2px}#cc-panel .cc-foldbtn::after{content:"";position:absolute;inset:-7px -2px}}
#cc-panel .cc-sp{display:flex;align-items:center;justify-content:center}
#cc-panel .cc-sp>.cc-spark{width:18px;height:18px}
#cc-panel .cc-optlist{margin-top:10px}
#cc-panel .cc-label.cc-wrapl>span:first-child{white-space:normal}
#cc-panel .cc-sp img[data-spr],#cc-panel .cc-sug img,#cc-panel .cc-chip img{max-width:none;max-height:none;flex:none}
#cc-panel .cc-qn{min-width:0}
#cc-panel .cc-qn b{display:block;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-qn b.cc-oname{display:flex;align-items:baseline}
#cc-panel .cc-qn b.cc-oname>*{flex:none}
#cc-panel .cc-qn b.cc-oname>.cc-nm{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-qn b.cc-oname>.cc-dim{margin-left:4px}
#cc-panel .cc-sdx{display:inline-flex;align-items:center;height:16px;margin-right:6px;padding:0 5px;border:1px solid var(--line2);border-radius:8px;color:var(--dim);font-size:10.5px;font-weight:700;line-height:1;vertical-align:-3px}
#cc-panel .cc-sdx.cc-new{border-color:rgba(246,196,69,.55);background:rgba(246,196,69,.12);color:var(--acc)}
#cc-panel .cc-qn small{display:block;margin-top:1px;font-size:11.5px;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-qn small.cc-ok{color:var(--good)}
#cc-panel .cc-qn small.cc-hunt{color:var(--acc)}
#cc-panel .cc-qn small.cc-wrap{white-space:normal}
#cc-panel .cc-dexrow .cc-qn small:not(.cc-wrap){display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;white-space:normal}
#cc-panel .cc-qn small .cc-ico{width:11px;height:11px;vertical-align:-1px;margin-right:2px}
#cc-panel .cc-qn small .cc-px{vertical-align:-2px;margin-right:2px}
#cc-panel .cc-qn img.cc-phq{width:11px;height:11px;vertical-align:-1px;margin-right:3px}
#cc-panel .cc-no{margin-right:4px;font-weight:500;color:var(--faint)}
#cc-panel .cc-own{display:inline-flex;vertical-align:-2px;margin-left:5px;color:var(--good)}
#cc-panel .cc-own .cc-ico{width:14px;height:14px}
#cc-panel .cc-gemsp{position:relative}
#cc-panel .cc-gem{position:absolute;right:-9px;bottom:-9px;width:26px;height:26px;image-rendering:pixelated}
#cc-panel .cc-dexrow.cc-open .cc-qn small:not(.cc-wrap){display:none}
#cc-panel .cc-qx{display:grid;place-items:center;width:32px;height:32px;padding:0;border:0;border-radius:8px;background:none;color:var(--faint);cursor:pointer}
#cc-panel .cc-qx:hover{color:var(--bad);background:rgba(255,123,123,.1)}
#cc-panel .cc-radd{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:32px;padding:0 10px;border:1px solid var(--line2);border-radius:9px;background:var(--card);color:var(--text);font-size:12px;font-weight:600;white-space:nowrap;cursor:pointer;transition:border-color .15s,background .15s,color .15s,opacity .15s}
#cc-panel .cc-radd:active:not(:disabled){background:var(--card2)}
#cc-panel .cc-radd:hover:not(:disabled){border-color:var(--acc)}
#cc-panel .cc-radd .cc-ico{width:14px;height:14px}
#cc-panel .cc-radd.cc-in{border-color:rgba(246,196,69,.5);color:var(--acc)}
#cc-panel .cc-qadd{flex:none}
#cc-panel .cc-radd:disabled{opacity:.35;cursor:not-allowed}
#cc-panel .cc-radd.cc-pick{min-width:76px}
#cc-panel .cc-dexrow .cc-radd{min-width:80px}
#cc-panel .cc-dexrow{cursor:pointer}
#cc-panel .cc-dexrow:hover,#cc-panel .cc-dexrow.cc-open{border-color:var(--line2)}
#cc-panel .cc-dexmore{grid-column:1/-1;display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:4px 4px 8px;font-size:12px;color:var(--soft);overflow-wrap:anywhere;cursor:auto}
#cc-panel .cc-dexmore .cc-link{margin:2px 0 0 -6px}
#cc-panel .cc-pages{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:10px;font-size:12px;color:var(--dim)}
#cc-panel .cc-pages .cc-radd{width:36px;padding:0}
#cc-panel .cc-count{margin-left:8px;font:22px/1 "Jersey 10",system-ui;color:var(--text)}
#cc-panel .cc-count small{font-size:15px;color:var(--faint)}
#cc-panel .cc-dexsum .cc-label{margin-bottom:8px}
#cc-panel .cc-chips{display:flex;flex-wrap:wrap;gap:6px}
#cc-panel .cc-chip{display:inline-flex;align-items:center;gap:4px;height:32px;padding:0 8px 0 4px;border:1px solid var(--line2);border-radius:999px;background:var(--card2);color:var(--text);font-size:12px;cursor:pointer}
#cc-panel .cc-chip:hover{border-color:var(--acc)}
#cc-panel .cc-chip>.cc-ico{width:13px;height:13px;color:var(--faint)}
#cc-panel .cc-chip.cc-add{padding:0 12px 0 9px;border-style:dashed;color:var(--dim)}
#cc-panel .cc-chip.cc-add.cc-on{border-style:solid;border-color:var(--acc);color:var(--acc)}
#cc-panel .cc-chip-n{display:inline-grid;place-items:center;min-width:16px;height:16px;margin-left:3px;border-radius:8px;background:var(--line2);font-size:10.5px;font-weight:700}
#cc-panel .cc-rk{display:inline-flex;align-items:center;gap:2px;height:16px;margin-right:6px;padding:0 5px 0 3px;border:1px solid rgba(246,196,69,.45);border-radius:8px;color:var(--acc);font-size:10.5px;font-weight:700;line-height:1;vertical-align:-3px}
#cc-panel .cc-rk.cc-rare{padding:0 5px;border-color:rgba(168,85,247,.55);color:#c084fc}
#cc-panel .cc-rk.cc-scarce{padding:0 5px;border-color:rgba(244,114,182,.55);color:#f9a8d4}
#cc-panel .cc-rk.cc-form{padding:0 5px;border-color:rgba(56,189,248,.55);color:#7dd3fc}
#cc-panel .cc-qn small .cc-rk .cc-ico{width:11px;height:11px;margin:0;vertical-align:0}
#cc-panel .cc-bi{width:16px;height:16px;margin-right:5px;vertical-align:-4px}
#cc-panel .cc-bi.cc-need{opacity:.45;filter:grayscale(1)}
#cc-panel .cc-bi.cc-mega{image-rendering:pixelated}
#cc-panel .cc-shown{display:inline-flex;align-items:center;gap:2px;margin-right:5px;color:var(--good);font-weight:600}
#cc-panel .cc-shown .cc-spark{width:12px;height:12px;vertical-align:-2px}
#cc-panel .cc-nw{white-space:nowrap}
#cc-panel .cc-seg{display:inline-flex;gap:2px;padding:3px;border:1px solid var(--line);border-radius:10px;background:var(--card)}
#cc-panel .cc-seg button,#cc-panel .cc-seg .cc-stepseg{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:28px;padding:0 12px;border:0;border-radius:7px;background:none;color:var(--dim);font-size:12px;font-weight:600;white-space:nowrap;cursor:pointer;transition:background .12s,color .12s}
#cc-panel .cc-seg button:hover,#cc-panel .cc-seg .cc-stepseg:hover{color:var(--text)}
#cc-panel .cc-seg button.cc-sel,#cc-panel .cc-seg .cc-stepseg.cc-sel{background:var(--acc);color:var(--ink)}
#cc-panel .cc-seg.cc-wide{display:flex}
#cc-panel .cc-seg.cc-wide button{flex:1 1 0;min-width:0}
#cc-panel .cc-seg.cc-turns{flex-wrap:wrap}
#cc-panel .cc-seg.cc-turns button{flex:1 0 auto;padding:0 8px}
#cc-panel .cc-seg.cc-turns .cc-ico{width:13px;height:13px;stroke-width:3}
#cc-panel .cc-seg.cc-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
#cc-panel .cc-seg.cc-grid2 button{justify-content:flex-start;gap:3px;padding:0 8px}
#cc-panel .cc-turns .cc-tl{flex:1;min-width:0;overflow:hidden;text-align:left}
#cc-panel .cc-turns .cc-ts{flex:none;display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px}
#cc-panel .cc-turns .cc-ts img{width:14px;height:14px}
#cc-panel .cc-seg+.cc-seg{margin-top:6px}
#cc-panel .cc-views button{height:32px}
#cc-panel .cc-dexbar .cc-seg{flex:none;padding:2px}
#cc-panel .cc-dexbar .cc-seg button{height:28px;padding:0 10px}
#cc-panel .cc-seg button .cc-spark{width:12px;height:12px}
#cc-panel .cc-tog+.cc-poprow{margin-top:8px}
#cc-panel .cc-num.cc-pct{width:52px}
#cc-panel .cc-mode button{flex:1 1 0;min-width:max-content;padding:0 4px}
#cc-panel .cc-mode button[data-mode="off"].cc-sel{background:var(--card2);color:var(--text)}
#cc-panel .cc-mode.cc-paused .cc-sel{background:rgba(255,182,72,.12);color:var(--shiny);box-shadow:inset 0 0 0 1px var(--shiny)}
#cc-panel .cc-mode .cc-stepseg{flex:1 1 0;min-width:0;gap:4px;padding:0 4px}
#cc-panel .cc-stepseg span:empty{display:none}
#cc-panel .cc-stepin{flex:none;width:20px;height:20px;padding:0;text-align:center;background:rgba(0,0,0,.2);border:1px solid var(--line);border-radius:5px;color:inherit;font:16px/1 "Jersey 10",system-ui;-moz-appearance:textfield;cursor:text}
#cc-panel .cc-stepin::-webkit-outer-spin-button,#cc-panel .cc-stepin::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
#cc-panel .cc-stepin:focus{outline:none;border-color:var(--acc)}
#cc-panel .cc-stepseg.cc-sel .cc-stepin{border-color:currentColor}
#cc-panel .cc-num{width:40px;height:28px;padding:0 4px;text-align:center;background:var(--card);border:1px solid var(--line);border-radius:8px;color:var(--text);font:18px/1 "Jersey 10",system-ui;-moz-appearance:textfield}
#cc-panel .cc-num::-webkit-outer-spin-button,#cc-panel .cc-num::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
#cc-panel .cc-num:focus{outline:none;border-color:var(--acc)}
#cc-panel .cc-idle{display:grid;gap:6px;margin-top:8px}
#cc-panel .cc-idle>span{font-size:12.5px;color:var(--soft)}
#cc-panel .cc-idle>.cc-seg{margin:0}
#cc-panel .cc-stat{overflow:hidden;font-size:11.5px;color:var(--dim);white-space:nowrap;text-overflow:ellipsis}
#cc-panel .cc-tog{display:flex;align-items:center;gap:10px;width:100%;min-height:42px;padding:6px 10px 6px 12px;border:1px solid var(--line);border-radius:10px;background:var(--card2);text-align:left;cursor:pointer;transition:border-color .15s,background .15s}
#cc-panel .cc-tog>span:first-child{flex:1;min-width:0}
#cc-panel .cc-tog:hover{border-color:var(--line2)}
#cc-panel .cc-tog.cc-on{border-color:rgba(246,196,69,.55);background:rgba(246,196,69,.08)}
#cc-panel .cc-tog+.cc-tog,#cc-panel .cc-sub+.cc-tog{margin-top:6px}
#cc-panel .cc-ptogs{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
#cc-panel .cc-ptog{display:inline-flex;align-items:center;gap:5px;height:30px;padding:0 12px;border:1px solid var(--line2);border-radius:999px;background:var(--card2);color:var(--dim);font:inherit;font-size:12px;font-weight:600;white-space:nowrap;cursor:pointer;transition:border-color .15s,background .15s,color .15s}
#cc-panel .cc-ptog:hover{color:var(--text)}
#cc-panel .cc-ptog.cc-on{border-color:rgba(246,196,69,.55);background:rgba(246,196,69,.08);color:var(--acc)}
#cc-panel .cc-ptog:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
#cc-panel .cc-ptog .cc-ico{width:13px;height:13px;stroke-width:3}
#cc-panel .cc-ptog .cc-hb{width:18px;height:18px;margin-left:-4px;image-rendering:pixelated}
#cc-panel .cc-switch{position:relative;width:38px;height:22px;flex:none}
#cc-panel .cc-switch i{position:absolute;inset:0;border-radius:999px;background:var(--bg);box-shadow:inset 0 0 0 1px var(--line2);transition:background .15s,box-shadow .15s}
#cc-panel .cc-switch i::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:var(--dim);box-shadow:0 1px 3px rgba(0,0,0,.45);transition:transform .15s,background .15s}
#cc-panel .cc-on .cc-switch i{background:var(--acc);box-shadow:none}
#cc-panel .cc-on .cc-switch i::after{transform:translateX(16px);background:var(--ink)}
#cc-panel .cc-hero{display:flex;align-items:flex-end;flex-wrap:wrap;gap:4px 10px}
#cc-panel .cc-hero>span{padding-bottom:2px;font-size:12.5px;color:var(--soft)}
#cc-panel .cc-hero .cc-hb{width:18px;height:18px;margin-right:4px;vertical-align:-4px;image-rendering:pixelated}
#cc-panel .cc-tail{display:inline-flex;align-items:center;gap:6px}
#cc-panel .cc-tslot{display:inline-flex;align-items:center;justify-content:center;width:22px;min-height:22px}
#cc-panel .cc-tslot.cc-tpick{justify-content:flex-end;gap:4px;width:auto;min-width:100px}
#cc-panel .cc-nocatch{font-size:12px;color:var(--faint);white-space:nowrap}
#cc-panel .cc-label .cc-hb,#cc-panel .cc-meta .cc-hb,#cc-panel .cc-tslot .cc-hb{width:18px;height:18px;margin-right:4px;vertical-align:-4px;image-rendering:pixelated}
#cc-panel .cc-tslot .cc-hb{width:22px;height:22px;margin:0}
#cc-panel .cc-picked{display:grid;place-items:center;width:38px;height:34px;border:1px solid rgba(86,210,122,.45);border-radius:8px;background:rgba(86,210,122,.1)}
#cc-panel .cc-missline{margin-top:6px;font-size:11.5px;color:var(--faint)}
#cc-panel .cc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(38px,1fr));gap:5px}
#cc-panel .cc-cell{position:relative;height:38px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:var(--card2);border:1px solid transparent}
#cc-panel .cc-cell img{max-width:none;max-height:none;flex:none}
#cc-panel .cc-cell>small{position:absolute;left:4px;bottom:2px;font:11px/1 "Jersey 10",system-ui;color:var(--faint)}
#cc-panel .cc-cell.cc-top{border-color:rgba(246,196,69,.75);background:rgba(246,196,69,.1)}
#cc-panel .cc-cell.cc-top>small{color:var(--acc)}
#cc-panel .cc-cell.cc-stone{border-color:rgba(140,190,255,.5)}
#cc-panel .cc-cell.cc-have{border-color:var(--good)}
#cc-panel .cc-cell.cc-eggcell{height:auto;flex-direction:column;gap:2px;padding:4px 0 3px}
#cc-panel .cc-cell.cc-eggcell>small{position:static}
#cc-panel .cc-egggrid{grid-template-columns:repeat(8,minmax(0,1fr))}
#cc-panel .cc-cellgap{display:flex;align-items:center;justify-content:center;height:38px;font:15px/1 "Jersey 10",system-ui;color:var(--faint)}
#cc-panel .cc-pqty{height:28px;min-width:56px}
#cc-panel .cc-label .cc-podds{margin-left:auto;height:24px;padding:0 8px}
#cc-panel .cc-pkeeprow{margin-top:8px}
#cc-panel .cc-num.cc-pkeep{width:84px}
#cc-panel .cc-prow{display:flex;align-items:center;gap:8px;min-height:36px;padding:3px 0}
#cc-panel .cc-prow+.cc-prow{border-top:1px solid var(--line)}
#cc-panel .cc-prow>img{flex:none;width:24px;height:24px;object-fit:contain}
#cc-panel .cc-prow>.cc-radd{flex:none;height:26px;padding:0 8px}
#cc-panel .cc-prow small>.cc-pill{margin-top:3px}
#cc-panel .cc-prow.cc-top .cc-btname b{color:var(--acc)}
#cc-panel .cc-psub{margin:10px 0 2px;font-size:11.5px;font-weight:600;color:var(--soft)}
#cc-panel .cc-cell.cc-goal{border-color:var(--good);background:rgba(86,210,122,.1)}
#cc-panel .cc-kv img{vertical-align:middle}
#cc-panel .cc-bar{height:5px;margin-top:6px;border-radius:99px;background:var(--bg);overflow:hidden}
#cc-panel .cc-bar>i{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,#f6c445,#ffd978)}
#cc-panel .cc-eggno{display:flex;align-items:flex-end;gap:10px;margin-bottom:10px}
#cc-panel .cc-et0{background:#f4c430}
#cc-panel .cc-et1{background:#8b7be8}
#cc-panel .cc-et2{background:#45c4d9}
#cc-panel .cc-et3{background:linear-gradient(135deg,#8b7be8 50%,#45c4d9 50%)}
#cc-panel .cc-eggkey{display:grid;grid-template-columns:repeat(4,auto);justify-content:space-between;gap:6px;margin-top:10px}
#cc-panel .cc-eggkey span{display:flex;align-items:center;gap:4px;font-size:12px;color:var(--soft);white-space:nowrap}
#cc-panel .cc-eggkey i{width:9px;height:9px;border-radius:2px;flex:none}
#cc-panel .cc-eggkey b{display:block;font:24px/1.1 "Jersey 10",system-ui;margin-top:2px}
#cc-panel .cc-eggmark{position:absolute;top:3px;right:3px;width:7px;height:7px;border-radius:2px}
#cc-panel .cc-cell.cc-eggshiny{border-color:var(--shiny);background:rgba(255,182,72,.1)}
#cc-panel .cc-ugs{display:flex;flex-direction:column;gap:6px;padding:10px;border:1px solid transparent;border-radius:10px;background:var(--card2)}
#cc-panel .cc-ugs+.cc-ugs,#cc-panel .cc-kv+.cc-ugs,#cc-panel .cc-ugs+.cc-kv{margin-top:8px}
#cc-panel .cc-ugh{display:flex;align-items:baseline;gap:8px;min-width:0}
#cc-panel .cc-ugh b{flex:none;font-weight:600}
#cc-panel .cc-pic{position:relative;display:inline-flex;flex:none}
#cc-panel .cc-rn{position:absolute;right:-2px;bottom:-3px;min-width:13px;padding:0 2px;border-radius:4px;background:rgba(14,18,28,.9);box-shadow:inset 0 0 0 1px rgba(246,196,69,.5);color:var(--acc);font:700 9.5px/13px system-ui,sans-serif;font-style:normal;text-align:center;pointer-events:none}
#cc-panel .cc-shm{position:absolute;left:-3px;top:-3px;width:11px;height:11px;pointer-events:none;filter:drop-shadow(0 0 1px rgba(14,18,28,.95))}
#cc-panel .cc-ugsp{display:flex;flex:none;gap:5px}
#cc-panel .cc-ugmems{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
#cc-panel .cc-ugmem{display:flex;align-items:center;gap:4px;min-width:0}
#cc-panel .cc-ugmem>span:last-child{display:flex;flex-direction:column;min-width:0;line-height:1.3}
#cc-panel .cc-ugmem b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;font-weight:500}
#cc-panel .cc-ugmem small{display:flex;flex-wrap:wrap;gap:0 4px;font-size:11px;color:var(--faint);font-variant-numeric:tabular-nums}
#cc-panel .cc-ugmem em{font-style:normal;color:var(--acc)}
#cc-panel .cc-ugtm{display:grid;grid-template-columns:minmax(34px,auto) minmax(0,1fr) auto;align-items:center;gap:3px 8px;min-width:0}
#cc-panel .cc-ugtm+.cc-ugtm{margin-top:4px}
#cc-panel .cc-ugnm{min-width:0;font-size:12px;color:var(--soft)}
#cc-panel .cc-ugnm i{font-style:normal;white-space:nowrap}
#cc-panel .cc-ugst{justify-self:end;font-size:11px;color:var(--faint);white-space:nowrap}
#cc-panel .cc-ugd{flex:none;justify-self:end;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
#cc-panel .cc-ugout{opacity:.4}
#cc-panel .cc-uglog{grid-template-columns:minmax(0,1fr) auto}
#cc-panel .cc-uglog .cc-ugnm,#cc-panel .cc-uglog .cc-ugst{grid-column:1/-1;justify-self:start}
#cc-panel .cc-uglog+.cc-uglog{margin-top:8px;padding-top:8px;border-top:1px solid var(--line)}
#cc-panel .cc-uglog .cc-ugst:not(:last-child){grid-column:1}
#cc-panel .cc-uglog .cc-uglg{grid-column:2;justify-self:end;flex:none;gap:2px 8px}
#cc-panel .cc-uglg .cc-ugi img{width:18px;height:18px}
#cc-panel .cc-ugn{font-size:12px;color:var(--dim)}
#cc-panel .cc-ugy,#cc-panel .cc-ugn.cc-ugy{color:var(--acc)}
#cc-panel .cc-ugl{display:flex;flex:1;flex-wrap:wrap;align-items:center;gap:4px 10px;min-width:0}
#cc-panel .cc-ugi{display:inline-flex;align-items:center;gap:1px;font-size:11.5px;font-variant-numeric:tabular-nums}
#cc-panel .cc-ugi img{width:22px;height:22px;object-fit:contain;image-rendering:pixelated}
#cc-panel .cc-ugi small{font-size:11px;color:var(--soft)}
#cc-panel .cc-ugm{font-size:11.5px;color:var(--dim);font-variant-numeric:tabular-nums}
#cc-panel .cc-ugredo{margin-bottom:8px}
#cc-panel .cc-kv>span small{display:block;font-size:11px;color:var(--faint)}
#cc-panel .cc-uga{padding:8px 0;border-top:1px solid var(--line)}
#cc-panel .cc-label+.cc-uga,#cc-panel .cc-ugh+.cc-uga{border-top:0}
#cc-panel .cc-ugw{display:flex;flex-direction:column;gap:6px;min-width:0;font-size:12px}
#cc-panel .cc-ugsub{margin-top:-4px;font-size:11px;color:var(--faint)}
#cc-panel .cc-ughd{display:flex;align-items:center;gap:6px;min-width:0;min-height:20px}
#cc-panel .cc-ughd b{min-width:0;font-weight:600}
#cc-panel .cc-ughd .cc-pill{height:18px;padding:0 7px}
#cc-panel .cc-ughd .cc-ugd{margin-left:auto}
#cc-panel .cc-ugth{display:inline-flex;align-items:center;gap:4px;height:18px;padding:0 7px 0 5px;border:1px solid var(--th);border-radius:999px;background:rgba(14,18,28,.35);font-weight:600;line-height:1;white-space:nowrap;vertical-align:-1px}
#cc-panel .cc-ugth i{font-style:normal;font-size:12px}
#cc-panel .cc-ugnow .cc-ughd>b:first-child{color:var(--acc)}
#cc-panel .cc-ugfoot>.cc-ugn{flex:none}
#cc-panel .cc-ugleg{display:flex;align-items:center;gap:4px;color:var(--acc);font-weight:600;font-variant-numeric:tabular-nums}
#cc-panel .cc-ugleg img{width:20px;height:20px;object-fit:contain;image-rendering:pixelated}
#cc-panel .cc-ugfoot{display:flex;align-items:center;gap:8px;min-width:0}
#cc-panel .cc-ugfoot>.cc-radd,#cc-panel .cc-ugfoot>.cc-done{flex:none;margin-left:auto}
#cc-panel .cc-ugfoot>.cc-radd{height:28px}
#cc-panel .cc-ugdays{margin:0 0 8px}
#cc-panel .cc-done{display:inline-flex;align-items:center;gap:3px;font-size:12px;font-weight:600;color:var(--good);white-space:nowrap}
#cc-panel .cc-done .cc-ico{width:13px;height:13px}
#cc-panel .cc-bt{display:flex;flex-direction:column;gap:6px;padding:8px 10px;border-radius:10px;background:var(--card2)}
#cc-panel .cc-bt+.cc-bt{margin-top:8px}
#cc-panel .cc-bth{display:flex;align-items:center;gap:8px;min-width:0}
#cc-panel .cc-btname{display:flex;flex:1;flex-direction:column;min-width:0}
#cc-panel .cc-btname b,#cc-panel .cc-btname small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#cc-panel .cc-btname b{font-weight:600}
#cc-panel .cc-btname small{font-size:11.5px;color:var(--dim)}
#cc-panel .cc-btviews{display:flex;align-items:center;gap:8px;min-width:0}
#cc-panel .cc-btviews>.cc-seg{flex:1;min-width:0}
#cc-panel .cc-btviews>.cc-help{margin:0}
#cc-panel .cc-bttr{width:auto;height:18px;margin:-3px 0;vertical-align:middle;image-rendering:pixelated}
#cc-panel .cc-bttype .type{display:inline-block;min-width:0;margin:0;vertical-align:1px;line-height:15px}
#cc-panel .cc-btball{display:inline-flex;align-items:center;gap:2px;vertical-align:bottom}
#cc-panel .cc-btball img{image-rendering:pixelated}
#cc-panel .cc-btic{vertical-align:-3px;image-rendering:pixelated}
#cc-panel .cc-btbadge{display:grid;flex:none;place-items:center}
#cc-panel .cc-btnoday{margin-top:8px}
#cc-panel .cc-draw{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
#cc-panel .cc-draw>span{display:flex;align-items:center;gap:6px;min-width:0;padding:3px 6px 3px 2px;border:1px solid var(--line);border-radius:8px;background:var(--card)}
#cc-panel .cc-draw>span.cc-sel{border-color:var(--acc)}
#cc-panel .cc-draw>span>span{display:flex;flex-direction:column;min-width:0}
#cc-panel .cc-draw b,#cc-panel .cc-draw small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#cc-panel .cc-draw b{font-size:12.5px;font-weight:600}
#cc-panel .cc-draw small{font-size:11px;color:var(--dim)}
#cc-panel .cc-draw .cc-sel small{color:var(--acc)}
#cc-panel .cc-btg{display:grid;grid-template-columns:max-content minmax(0,1fr) minmax(56px,max-content);align-items:center;gap:4px 8px;min-width:0;font-size:12px}
#cc-panel .cc-btk{display:flex;flex-direction:column;justify-content:center;gap:2px;min-height:34px;line-height:1.15}
#cc-panel .cc-bthd{grid-column:1/-1;display:flex;align-items:center;gap:8px;margin-top:4px;font-size:11.5px;font-weight:600;color:var(--soft)}
#cc-panel .cc-bthd::after{content:"";flex:1;height:1px;background:var(--line)}
#cc-panel .cc-btl{font-size:11.5px;color:var(--dim)}
#cc-panel .cc-btp{font-size:14px;font-variant-numeric:tabular-nums}
#cc-panel .cc-btp.cc-btpct{font:20px/1 "Jersey 10",system-ui,sans-serif;letter-spacing:.5px}
#cc-panel .cc-btg .cc-ugsp{flex-wrap:wrap;gap:2px;min-width:0}
#cc-panel .cc-btout{opacity:.45}
#cc-panel .cc-btcut{opacity:.35;filter:grayscale(1)}
#cc-panel .cc-btsep{margin-left:8px}
#cc-panel .cc-bte{justify-self:end}
#cc-panel .cc-seg button[data-busy]::after{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
#cc-panel .cc-seg+.cc-bt{margin-top:8px}
#cc-panel .cc-btc{font-size:11.5px;color:var(--dim)}
#cc-panel .cc-btlo{color:var(--bad)}
#cc-panel .cc-btkeeps{display:flex;flex-wrap:wrap;align-items:center;gap:2px 10px;min-width:0}
#cc-panel .cc-btkeep{display:inline-flex;align-items:center;gap:4px;min-width:0}
#cc-panel .cc-btw{grid-column:2/-1;display:flex;align-items:center;gap:8px;min-width:0}
#cc-panel .cc-btw>.cc-bte{flex:none;margin-left:auto}
#cc-panel .cc-lvb{position:absolute;left:-2px;bottom:-3px;min-width:13px;padding:0 2px;border-radius:4px;background:rgba(14,18,28,.9);color:var(--dim);font:700 9.5px/13px system-ui,sans-serif;font-style:normal;text-align:center;pointer-events:none}
#cc-panel .cc-lvb.cc-lvup{color:var(--acc)}
#cc-panel .cc-btsec{display:flex;flex-direction:column;gap:6px;padding-top:8px;border-top:1px solid var(--line)}
#cc-panel .cc-btsh{font-size:12px;font-weight:600;color:var(--soft)}
#cc-panel .cc-btpk{display:grid;grid-template-columns:30px minmax(0,1fr) max-content;align-items:center;gap:6px 10px}
#cc-panel .cc-btpn{display:flex;flex-direction:column;gap:1px;min-width:0;line-height:1.25}
#cc-panel .cc-btpn b{display:flex;align-items:center;gap:6px;min-width:0;font-weight:600;white-space:nowrap}
#cc-panel .cc-btpn small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;color:var(--dim)}
#cc-panel .cc-pv+.cc-pv{margin-top:10px;padding-top:10px;border-top:1px solid var(--line)}
#cc-panel .cc-pvh{display:flex;flex-wrap:wrap;align-items:baseline;column-gap:8px;min-width:0;margin-bottom:2px}
#cc-panel .cc-pvh b{flex:none;font-weight:600}
#cc-panel .cc-pvh small{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11.5px;color:var(--dim)}
#cc-panel .cc-pvr{display:grid;grid-template-columns:64px minmax(0,1fr);align-items:center;gap:8px;margin-top:4px;font-size:12px}
#cc-panel .cc-pvs{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;min-width:0}
#cc-panel .cc-pvm{display:inline-flex;align-items:center;gap:3px}
#cc-panel .cc-pvm small{font-size:11px;color:var(--dim);white-space:nowrap}
#cc-panel .cc-bets{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
#cc-panel .cc-bet{display:flex;flex-direction:column;gap:6px;padding:10px;border:1px solid var(--line);border-radius:10px;background:var(--card2);font-variant-numeric:tabular-nums}
#cc-panel .cc-bet.cc-poor{opacity:.55}
#cc-panel .cc-bet.cc-top{border-color:rgba(246,196,69,.75);background:rgba(246,196,69,.1)}
#cc-panel .cc-bet-h{display:flex;align-items:baseline;justify-content:space-between;gap:6px;margin-bottom:2px}
#cc-panel .cc-bet-h b{font:24px/1 "Jersey 10",system-ui;color:var(--acc)}
#cc-panel .cc-bet-h span{min-width:0;overflow:hidden;text-overflow:ellipsis;font-size:11px;color:var(--dim);white-space:nowrap}
#cc-panel .cc-jack{display:flex;flex-wrap:wrap;align-items:center;gap:5px;white-space:nowrap}
#cc-panel .cc-jack b{margin-left:auto;font:20px/1 "Jersey 10",system-ui;color:var(--text)}
#cc-panel .cc-jack b.cc-okc{color:var(--good)}
#cc-panel .cc-jack b.cc-dim{color:var(--faint)}
#cc-panel .cc-jack small{font-size:10.5px;color:var(--faint)}
#cc-panel .cc-jack i{order:1;flex-basis:100%;margin-top:-3px;font-style:normal;font-size:11px;color:var(--acc)}
#cc-panel .cc-j7{font:18px/1 "Jersey 10",system-ui;color:#ff5d5d;letter-spacing:1px}
#cc-panel .cc-jbar{padding:2px 4px;border-radius:3px;background:#e8ecf8;color:#151a28;font:800 9.5px/1.1 system-ui,sans-serif;letter-spacing:.5px}
#cc-panel .cc-jsm{padding:1px 4px;border:1px solid var(--line2);border-radius:3px;color:var(--soft);font:700 10px/1.1 system-ui,sans-serif}
#cc-panel .cc-jsym{display:inline-flex;align-items:center;gap:1px}
#cc-panel .cc-jsym img{display:block}
#cc-panel .cc-btab .cc-jsym{margin-right:4px;vertical-align:-2px}
#cc-panel .cc-bet-f{margin-top:2px;padding-top:6px;border-top:1px solid var(--line);font-size:11px;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-btab,#cc-panel .cc-btab-cost{display:none}
#cc-panel .cc-btab{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
#cc-panel .cc-btab th,#cc-panel .cc-btab td{padding:6px 3px;text-align:right;white-space:nowrap;border-top:1px solid var(--line);font:18px/1 "Jersey 10",system-ui;color:var(--text)}
#cc-panel .cc-btab thead th{padding:0 3px 6px;border-top:0;font:600 11px/1.1 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;color:var(--dim)}
#cc-panel .cc-btab tbody th{text-align:left;color:var(--acc)}
#cc-panel .cc-btab td.cc-okc{color:var(--good)}
#cc-panel .cc-btab td.cc-dim{color:var(--faint)}
#cc-panel .cc-btab td i{margin-left:3px;font:normal 11px system-ui,sans-serif;color:var(--acc)}
#cc-panel .cc-btab td:nth-last-child(-n+2){font:12px/1 system-ui,sans-serif;color:var(--dim)}
#cc-panel .cc-btab tr.cc-poor{opacity:.55}
#cc-panel .cc-btab tr.cc-top>*{background:rgba(246,196,69,.1)}
#cc-panel .cc-btab tr.cc-top>th{box-shadow:inset 2px 0 0 rgba(246,196,69,.75)}
#cc-toast{position:fixed;left:50%;top:18px;z-index:100000;transform:translate(-50%,-12px);opacity:0;pointer-events:none;padding:9px 16px;border-radius:12px;background:#171c2b;border:1px solid #f6c445;color:#eef1f8;font:600 13px/1.4 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;box-shadow:0 10px 28px rgba(0,0,0,.5);transition:opacity .2s,transform .2s}
#cc-toast.cc-show{opacity:1;transform:translate(-50%,0)}
.dexcard .cc-dexadd{display:inline-flex;align-items:center;gap:4px;margin-right:6px;padding:4px 9px;border:1px solid #353e5d;border-radius:8px;background:#1f2538;color:#eef1f8;font:600 12px/1 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;cursor:pointer;white-space:nowrap}
.dexcard .cc-dexadd svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.dexcard .cc-dexadd:hover{border-color:#f6c445}
.dexcard .cc-dexadd.cc-in{border-color:#f6c445;color:#f6c445}
/* Phones: a sheet above the game's bottom bar, half the screen high or tall (.cc-full); tabs show only the open one's name */
@media ${PHONE}{
#cc-btn{right:12px;bottom:calc(86px + env(safe-area-inset-bottom,0px))}
#cc-panel{left:8px!important;right:8px!important;top:auto!important;bottom:calc(84px + env(safe-area-inset-bottom,0px))!important;width:auto;height:62vh;height:62dvh;max-height:calc(100vh - 100px);max-height:calc(100dvh - 100px - env(safe-area-inset-bottom,0px) - env(safe-area-inset-top,0px));border-radius:16px;transition:height .2s ease}
#cc-panel.cc-full{height:calc(100vh - 100px);height:calc(100dvh - 100px - env(safe-area-inset-bottom,0px) - env(safe-area-inset-top,0px))}
#cc-panel.cc-drag{transition:none}
#cc-panel .cc-grab{display:flex}
#cc-panel .cc-resize{display:none}
#cc-panel .cc-head{height:38px;cursor:default}
#cc-panel .cc-logo{width:22px;height:22px}
#cc-panel .cc-tabs{display:flex;gap:4px;padding:0 6px 6px}
#cc-panel .cc-tabs button{flex:1 1 0;flex-direction:row;gap:6px;height:44px}
#cc-panel .cc-tabs button>span:last-child{display:none}
#cc-panel .cc-tabs button.cc-sel{flex:2.5 1 0}
#cc-panel .cc-tabs button.cc-sel>span:last-child{display:block;font-size:12.5px}
#cc-panel .cc-qtop{padding:6px 6px 0}
#cc-panel .cc-sugs{left:6px;right:6px;top:44px}
#cc-panel .cc-body{padding:8px 2px 10px 8px;gap:8px}
#cc-panel .cc-sec{padding:10px}
#cc-panel .cc-status{padding:0 6px 6px}
#cc-panel .cc-statebar{gap:6px;padding:4px 4px 4px 6px}
#cc-panel .cc-statei{width:24px;height:24px}
#cc-panel .cc-statei .cc-px{transform:scale(.75)}
#cc-panel .cc-power{height:30px;padding:0 8px}
#cc-panel .cc-mode button,#cc-panel .cc-mode .cc-stepseg{height:34px}
#cc-panel .cc-pop{top:40px}
#cc-panel .cc-search,#cc-panel .cc-dextop select{font-size:16px}
#cc-panel .cc-bets{display:none}
#cc-panel .cc-btab{display:table}
#cc-panel .cc-btab-cost{display:inline}
#cc-toast{width:max-content;max-width:calc(100vw - 24px)}
.dexcard .dc-head:has(.cc-dexadd){flex-wrap:wrap;row-gap:6px}
}
@media (prefers-reduced-motion:reduce){#cc-panel,#cc-panel *,#cc-toast{transition:none!important}}
`;

  let btn, panel, body, statEl, qtop, sugEl, searchEl, formsEl;
  let shSearchOpen = false;   // the shiny tab's search, opened by its Add chip
  let searchForms = false;   // the search's Forms switch: other forms listed too, as in the Pokédex
  const els = {};
  const MODES = ['off', 'chapter', 'items', 'steps', 'queue'];
  // A newer release on GitHub: the latest release's tag, asked without cookies or referrer and kept in the store, at
  // most every UPDATE_EVERY (a failed ask waits as long); Check now asks at once. A newer version is told once in a
  // toast, the first time it is seen, and stays in the head's chip, which opens the install link where the userscript
  // manager offers the update.
  const REPO = 'SeaL773/pokecatch-tools', UPDATE_EVERY = 6 * 3600e3;
  const INSTALL_URL = `https://raw.githubusercontent.com/${REPO}/main/pokecatch-catch-compass.user.js`;
  const VER_TAG = /^v?\d{1,4}(\.\d{1,4}){0,3}$/;
  const verParts = (v) => String(v).replace(/^v/i, '').split('.').map(Number);
  function isNewer(tag, cur) {
    const a = verParts(tag), b = verParts(cur);
    for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
    return false;
  }
  const updateOf = (v) => (v && Number.isFinite(v.at) && (v.tag === null || (typeof v.tag === 'string' && VER_TAG.test(v.tag))) ? { at: v.at, tag: v.tag } : null);
  let update = updateOf(store.get('update', null)), updateAsking = false;
  let updateFailed = false;   // whether Check now's last ask failed
  const newVersion = () => (update?.tag && isNewer(update.tag, VERSION) ? update.tag.replace(/^v/i, '') : null);
  function checkUpdate(now = false) {
    if (updateAsking || (!now && update && Math.abs(Date.now() - update.at) < UPDATE_EVERY)) return;
    updateAsking = true;
    let ok = false;
    const keep = (tag) => { update = { at: Date.now(), tag }; store.set('update', update); };
    fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { ok = typeof j?.tag_name === 'string' && VER_TAG.test(j.tag_name); keep(ok ? j.tag_name : update?.tag ?? null); }, () => keep(update?.tag ?? null))
      .finally(() => {
        updateAsking = false;
        if (now) updateFailed = !ok;
        tellUpdate(now);
        render();
      });
  }
  // The toast: a newer version the first time it is seen; to Check now, its answer whatever it is
  function tellUpdate(now) {
    const t = T(), nv = newVersion();
    if (now && updateFailed) showToast(t.updFail);
    else if (nv && (now || store.get('updateTold', '') !== nv)) { store.set('updateTold', nv); showToast(t.updToast(nv)); }
    else if (now) showToast(t.updUpToDate(VERSION));
  }
  function mountUI(root) {
    if (btn) return;
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    btn = document.createElement('button');
    btn.id = 'cc-btn';
    btn.innerHTML = `<img src="${PX.emblem}" alt="">`;
    panel = document.createElement('div');
    panel.id = 'cc-panel';
    panel.innerHTML = `<button class="cc-grab" type="button" data-ta="aResize"><i></i></button>
<div class="cc-head"><img class="cc-logo" src="${PX.emblem}" alt=""><b class="cc-title" data-t="title"></b><span class="cc-gap"></span><button class="cc-updchip" type="button" data-upd hidden></button><button class="cc-iconbtn" type="button" data-set>${ico('sliders')}</button><button class="cc-iconbtn" type="button" data-x data-ta="aClose">${ico('x')}</button></div>
<div class="cc-status"><div class="cc-statebar" data-state="off"><button class="cc-state" type="button" data-run><span class="cc-statei"><span data-state-icon></span><i class="cc-dot"></i></span><span class="cc-statet"><b data-state-title></b><small class="cc-stat"></small></span></button><button class="cc-radd cc-power" type="button" data-power hidden></button></div></div>
<nav class="cc-tabs">${TABS.map(([k, label, src]) => `<button type="button" data-tab="${k}"><span class="cc-tabi">${pxi(src, 32)}${k === 'queue' ? '<small class="cc-qbadge" data-q-count hidden></small>' : ''}</span><span data-t="${label}"></span></button>`).join('')}</nav>
<div class="cc-risk" data-risk hidden><b data-t="riskTitle"></b><p data-t="riskText"></p><button type="button" class="cc-link" data-riskok data-t="riskOk"></button></div>
<div class="cc-qtop" hidden><div class="cc-dexbar"><input class="cc-search" type="search" autocomplete="off"><label class="cc-dexforms"><input type="checkbox" data-q-forms>${ico('check')}<span data-t="dexForms"></span></label></div><div class="cc-sugs" hidden></div></div>
<div class="cc-dextop" data-for="dex"><div class="cc-seg cc-wide cc-views"><button type="button" data-dexview="mons" data-t="dexMons"></button><button type="button" data-dexview="stones" data-t="dexStones"></button></div><div class="cc-dexbar" data-monbar><input class="cc-search" type="search" autocomplete="off" data-dex-q><label class="cc-dexforms"><input type="checkbox" data-dex-forms>${ico('check')}<span data-t="dexForms"></span></label><button class="cc-dexforms cc-filterbtn" type="button" data-dex-fold aria-expanded="false">${ico('sliders')}<span></span></button></div><div class="cc-dexbar" data-monbar data-dexfold><select data-dex-scope></select><select data-dex-filter></select></div><div class="cc-dexbar" data-stonebar><input class="cc-search" type="search" autocomplete="off" data-stone-q><button class="cc-dexforms cc-filterbtn" type="button" data-dex-fold aria-expanded="false">${ico('sliders')}<span></span></button></div><div class="cc-dexbar" data-stonebar data-dexfold><span class="cc-seg" role="group"><button type="button" data-stonekind="normal"><span></span></button><button type="button" data-stonekind="shiny">${spark()}<span></span></button></span><select data-stone-way></select></div><div class="cc-dexbar" data-stonebar data-dexfold><select data-stone-scope></select><select data-stone-filter></select></div></div>
<div class="cc-body"></div>
<div class="cc-pop" data-pop hidden><b data-t="setTitle"></b>
  <div class="cc-poprow"><span data-t="setLang"></span><span class="cc-seg"><button type="button" data-l="zh">中文</button><button type="button" data-l="en">English</button></span></div>
  <div class="cc-poprow"><span data-t="extra"></span><span><input class="cc-num" type="number" min="0" max="20" data-min><span class="cc-dim">–</span><input class="cc-num" type="number" min="0" max="20" data-max><span class="cc-dim" data-t="extraUnit"></span></span></div>
  <div class="cc-poprow"><span data-t="setVer"></span><span><span data-ver></span><button type="button" class="cc-link" data-updnow></button></span></div>
  <div class="cc-poprow" data-updrow hidden><span></span><span><a class="cc-link" href="${INSTALL_URL}" target="_blank" rel="noopener" data-t="updGo"></a><a class="cc-link" target="_blank" rel="noopener" data-updnotes data-t="updNotes"></a></span></div>
  <div class="cc-poprow"><span data-t="setRisk"></span><span><button type="button" class="cc-link" data-riskshow data-t="riskShow"></button></span></div>
  <div class="cc-poprow"><span data-t="setAuthor"></span><span><a class="cc-link" href="https://github.com/${REPO.split('/')[0]}" target="_blank" rel="noopener">${REPO.split('/')[0]}</a><a class="cc-link" href="https://github.com/${REPO}" target="_blank" rel="noopener" data-t="setStar"></a></span></div>
</div>
<div class="cc-tip" data-tip role="tooltip" hidden></div>
<div class="cc-resize" aria-hidden="true"></div>`;
    root.append(btn, panel);
    hydrate(panel.querySelector('.cc-tabs'));
    body = panel.querySelector('.cc-body');
    statEl = panel.querySelector('.cc-stat');
    qtop = panel.querySelector('.cc-qtop');
    sugEl = panel.querySelector('.cc-sugs');
    searchEl = panel.querySelector('.cc-search');
    formsEl = panel.querySelector('[data-q-forms]');
    els.run = panel.querySelector('[data-run]');
    els.power = panel.querySelector('[data-power]');
    els.stateIcon = panel.querySelector('[data-state-icon]');
    els.stateTitle = panel.querySelector('[data-state-title]');
    els.qCount = panel.querySelector('[data-q-count]');
    els.set = panel.querySelector('[data-set]');
    els.upd = panel.querySelector('[data-upd]');
    els.ver = panel.querySelector('[data-ver]');
    els.updRow = panel.querySelector('[data-updrow]');
    els.updNotes = panel.querySelector('[data-updnotes]');
    els.updNow = panel.querySelector('[data-updnow]');
    els.min = panel.querySelector('[data-min]');
    els.max = panel.querySelector('[data-max]');
    els.min.value = extraMin;
    els.max.value = extraMax;
    syncControls();

    // Pin a fixed element at x, y, kept whole inside the page's visible area (the window less its scrollbars) with a
    // margin, so neither edge nor the button's status dot runs past it
    const EDGE = 8;
    const place = (el, x, y) => {
      const vw = document.documentElement.clientWidth || innerWidth, vh = document.documentElement.clientHeight || innerHeight;
      const p = { x: Math.max(EDGE, Math.min(vw - el.offsetWidth - EDGE, x)), y: Math.max(EDGE, Math.min(vh - el.offsetHeight - EDGE, y)) };
      Object.assign(el.style, { left: p.x + 'px', top: p.y + 'px', right: 'auto', bottom: 'auto' });
      return p;
    };
    const keepOnScreen = () => {
      if (panel.style.left && panel.classList.contains('cc-open')) place(panel, parseFloat(panel.style.left) || 0, parseFloat(panel.style.top) || 0);
      if (btn.style.left) place(btn, parseFloat(btn.style.left) || 0, parseFloat(btn.style.top) || 0);
    };
    const toFront = () => { window.__pcZ = (window.__pcZ || 100000) + 1; panel.style.zIndex = window.__pcZ; };
    addEventListener('resize', keepOnScreen);
    panel.addEventListener('pointerdown', toFront);
    const setOpen = (on) => { panel.classList.toggle('cc-open', on); store.set('open', on); if (on) toFront(); render(true); keepOnScreen(); };
    // The button drags too: a press that moves 5px or more moves it instead of opening the panel
    let btnMoved = false;
    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const r = btn.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top, sx = e.clientX, sy = e.clientY;
      btnMoved = false;
      const move = (ev) => {
        if (!btnMoved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
        btnMoved = true;
        place(btn, ev.clientX - dx, ev.clientY - dy);
      };
      const up = () => {
        btn.removeEventListener('pointermove', move); btn.removeEventListener('pointerup', up); btn.removeEventListener('pointercancel', up);
        if (btnMoved) store.set('btnPos', { x: parseFloat(btn.style.left) || 0, y: parseFloat(btn.style.top) || 0 });
      };
      try { btn.setPointerCapture(e.pointerId); } catch {}
      btn.addEventListener('pointermove', move); btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up);
    });
    btn.onclick = () => { if (btnMoved) { btnMoved = false; return; } setOpen(!panel.classList.contains('cc-open')); };
    panel.querySelector('[data-x]').onclick = () => setOpen(false);
    // One popover at a time, the settings or a (?) text; a tap anywhere else or Esc closes it
    const pop = panel.querySelector('[data-pop]'), tip = panel.querySelector('[data-tip]');
    let tipKey = null;
    const closeTip = () => { tip.hidden = true; tipKey = null; panel.querySelectorAll('.cc-help.cc-on').forEach((x) => x.classList.remove('cc-on')); };
    const closePop = () => { pop.hidden = true; els.set.classList.remove('cc-on'); };
    const showTip = (el, key, text) => {
      const same = tipKey === key;
      closePop(); closeTip();
      if (same || !text) return;
      tip.textContent = text; tip.hidden = false; tipKey = key;
      if (el.matches('.cc-help')) el.classList.add('cc-on');
      // Under what was tapped, or above it when that would run past the panel's bottom
      const pr = panel.getBoundingClientRect(), r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, below = r.bottom - pr.top + 6;
      tip.style.left = Math.max(8, Math.min(pr.width - w - 8, r.left - pr.left + r.width / 2 - w / 2)) + 'px';
      tip.style.top = (below + h <= pr.height - 8 ? below : Math.max(8, r.top - pr.top - h - 6)) + 'px';
    };
    els.set.onclick = () => { closeTip(); pop.hidden = !pop.hidden; els.set.classList.toggle('cc-on', !pop.hidden); };
    // The game's rules on tools like this one: shown until read, and again from the settings
    panel.querySelector('[data-riskok]').onclick = acceptRules;
    panel.querySelector('[data-riskshow]').onclick = () => { showingRules = true; closePop(); render(true); };
    panel.addEventListener('click', (e) => {
      const h = e.target.closest('[data-help]');
      if (h) { showTip(h, 'h:' + h.dataset.help, h.dataset.text || T().help[h.dataset.help]); return; }
      const cell = e.target.closest('.cc-n[title]');
      if (cell) showTip(cell, 'n:' + cell.title, cell.title);
    });
    // Rows that open and route cells answer Enter and Space as a tap does
    panel.addEventListener('keydown', (e) => {
      if ((e.key !== 'Enter' && e.key !== ' ') || !(e.target instanceof Element) || !e.target.matches('.cc-dexrow, .cc-n, .cc-stepseg')) return;
      e.preventDefault();
      e.target.click();
    });
    const outside = (e) => {
      const el = e.target instanceof Element ? e.target : null;
      if (!tip.hidden && !el?.closest('[data-tip], [data-help], .cc-n, [data-run]')) closeTip();
      if (!pop.hidden && !el?.closest('[data-pop], [data-set]')) closePop();
    };
    const onKey = (e) => { if (e.key === 'Escape') { closeTip(); closePop(); } };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', onKey);
    // The game's Collect button takes an expedition out of its bay: the mining record reads the bays once more just
    // before the game's own handler (on the Underground screen's root) acts
    const onCollect = (e) => { if (e.target instanceof Element && e.target.closest('[data-ug-take]')) { try { ugRecord(); } catch {} } };
    document.addEventListener('click', onCollect, true);
    const goTab = (k) => { tab = k; store.set('tab', tab); shSearchOpen = false; closeTip(); body.scrollTop = 0; render(true); };
    panel.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => goTab(b.dataset.tab)));
    // The status bar's text opens the tab that owns what it says: steering's shiny tab, the chapter a replay runs in, or
    // the Hunt tab with its 自动 card; a warning shows whole in a tip too
    els.run.onclick = () => {
      const detail = statEl.textContent, notice = els.run.hasAttribute('data-notice'), same = tipKey === 'status';
      if (els.run.dataset.owner === 'shiny') { shinyView = 'wild'; store.set('shinyView', shinyView); }
      goTab(els.run.dataset.owner || 'queue');
      if (notice && detail && !same) showTip(els.run, 'status', detail);
    };
    els.power.onclick = () => {
      if (autoMode() || shinyAuto) pauseAll();
      else if (lastMode) resumeAll();
      else setMode('queue');
    };
    panel.querySelectorAll('[data-l]').forEach((b) => (b.onclick = () => {
      lang = b.dataset.l; store.set('lang', lang); render(true);
    }));
    els.upd.onclick = () => window.open(INSTALL_URL, '_blank', 'noopener');
    els.updNow.onclick = () => { checkUpdate(true); render(); };
    // The 自动 card's step box only sets the step; an emptied box keeps the step it had
    body.addEventListener('change', (e) => {
      if (!e.target.matches?.('[data-stepat]')) return;
      if (e.target.value !== '') setStepAt(e.target.value);
      e.target.value = stepAt;
    });
    // setExtra clamps; the inputs show what it kept
    const onExtra = () => { setExtra(els.min.value, els.max.value); els.min.value = extraMin; els.max.value = extraMax; };
    els.min.addEventListener('change', onExtra);
    els.max.addEventListener('change', onExtra);
    const dexInput = (sel, type, set) => panel.querySelector(sel).addEventListener(type, (e) => { set(e.target); dexPage = 0; dexOpen = null; body.scrollTop = 0; render(true); });
    dexInput('[data-dex-scope]', 'change', (el) => { dexScope = el.value; });
    dexInput('[data-dex-filter]', 'change', (el) => { dexFilter = el.value; });
    dexInput('[data-dex-forms]', 'change', (el) => { dexForms = el.checked; });
    dexInput('[data-dex-q]', 'input', (el) => { dexQuery = el.value; });
    const stoneInput = (sel, type, set) => panel.querySelector(sel).addEventListener(type, (e) => { set(e.target); stonePage = 0; stoneOpen = null; body.scrollTop = 0; render(true); });
    stoneInput('[data-stone-scope]', 'change', (el) => { stoneScope = el.value; });
    stoneInput('[data-stone-filter]', 'change', (el) => { stoneFilter = el.value; });
    stoneInput('[data-stone-way]', 'change', (el) => { stoneWay = el.value; });
    stoneInput('[data-stone-q]', 'input', (el) => { stoneQuery = el.value; });
    panel.querySelectorAll('[data-dexview]').forEach((b) => b.addEventListener('click', () => {
      dexView = oneOf(b.dataset.dexview, ['mons', 'stones'], 'mons'); store.set('dexView', dexView); stoneOpen = null; body.scrollTop = 0; render(true);
    }));
    // The filters fold under the search row, one open state for both views
    panel.querySelectorAll('[data-dex-fold]').forEach((b) => b.addEventListener('click', () => {
      store.set('dexFiltersOpen', store.get('dexFiltersOpen', false) !== true); render(true);
    }));
    panel.querySelectorAll('[data-stonekind]').forEach((b) => b.addEventListener('click', () => {
      stoneKind = oneOf(b.dataset.stonekind, ['normal', 'shiny'], 'normal'); store.set('stoneKind', stoneKind); stonePage = 0; stoneOpen = null; body.scrollTop = 0; render(true);
    }));
    // The Mega Raids' least share of wins; an emptied box keeps what it had
    body.addEventListener('change', (e) => {
      const min = e.target.closest?.('[data-raid-min]');
      if (!min) return;
      if (min.value !== '') setRaidMin(min.value);
      min.value = raidMin; tick(true);
    });

    // The coins the pusher's drops keep; an emptied box keeps what it had
    body.addEventListener('change', (e) => {
      const keep = e.target.closest?.('[data-push-keep]');
      if (!keep) return;
      if (keep.value !== '') setPushKeep(keep.value);
      keep.value = pushKeep; render(true);
    });
    // A click may open the pusher (its table's first frame is watched), and its ×N button changes how fast the launcher
    // sweeps: seen before the game's own handler
    document.addEventListener('click', pushClick, true);
    document.addEventListener('pointerdown', pushPointer, true);
    body.addEventListener('click', (e) => {
      const go = e.target.closest('[data-goto]');
      if (go) { if (go.dataset.goview) { dexView = oneOf(go.dataset.goview, ['mons', 'stones'], 'mons'); store.set('dexView', dexView); } goTab(go.dataset.goto); return; }
      // The 自动 card: 重玩本章 picks the replay condition last used; the paused choice resumes; 关 is a real off
      const mode = e.target.closest('[data-mode]');
      if (mode) {
        if (e.target.closest('[data-stepat]')) return;
        const paused = !autoMode() && lastMode?.mode;
        const m = mode.dataset.mode === 'replay' ? (replayModes.includes(paused) ? paused : replayMode) : mode.dataset.mode;
        if (paused && m === paused) resumeAll(); else setMode(m);
        return;
      }
      const add = e.target.closest('[data-queue-row]');
      if (add) { toggleQueueRow(+add.dataset.queueRow, +add.dataset.queueId); return; }
      const page = e.target.closest('[data-dex-page]');
      if (page) { dexPage = Math.max(0, dexPage + +page.dataset.dexPage); dexOpen = null; body.scrollTop = 0; render(true); return; }
      const card = e.target.closest('[data-dex-card]');
      // On a phone the sheet sits over the game's card, so it steps aside for it
      if (card) { if (matchMedia(PHONE).matches) setOpen(false); openDexCard(+card.dataset.dexCard); return; }
      const row = e.target.closest('.cc-dexrow[data-dex-id]');
      if (row && !e.target.closest('button, .cc-dexmore')) { const id = +row.dataset.dexId; dexOpen = dexOpen === id ? null : id; render(true); return; }
      const stoneAdd = e.target.closest('[data-stone-add]');
      if (stoneAdd) { toggleStone(stoneAdd.dataset.stoneAdd, stoneAdd.dataset.stoneShiny === '1'); tick(true); return; }
      const stoneCatch = e.target.closest('[data-stone-catch]');
      if (stoneCatch) { stoneCatchGo(stoneCatch.dataset.stoneCatch, stoneCatch.dataset.stoneShiny === '1'); return; }
      const stonePg = e.target.closest('[data-stone-page]');
      if (stonePg) { stonePage = Math.max(0, stonePage + +stonePg.dataset.stonePage); stoneOpen = null; body.scrollTop = 0; render(true); return; }
      const stone = e.target.closest('.cc-dexrow[data-stone]');
      if (stone && !e.target.closest('button, .cc-dexmore')) { stoneOpen = stoneOpen === stone.dataset.stone ? null : stone.dataset.stone; render(true); return; }
      const view = e.target.closest('[data-shview]');
      if (view) { shinyView = oneOf(view.dataset.shview, ['wild', 'eggs'], 'wild'); store.set('shinyView', shinyView); shSearchOpen = false; body.scrollTop = 0; render(true); return; }
      if (e.target.closest('[data-shadd]')) { shSearchOpen = !shSearchOpen; render(true); if (shSearchOpen) searchEl.focus(); return; }
      const shpick = e.target.closest('[data-shpick]');
      if (shpick) { toggleShinyPick(+shpick.dataset.shpick); return; }
      const choose = e.target.closest('[data-shchoose]');
      if (choose) { chooseShiny(+choose.dataset.shchoose, +choose.dataset.shn, (choose.dataset.shdraw || '').split(',').filter(Boolean)); return; }
      const optPage = e.target.closest('[data-shopt-page]');
      if (optPage) { shinyOptPage = Math.max(0, shinyOptPage + +optPage.dataset.shoptPage); render(true); return; }
      const optView = e.target.closest('[data-shopt-view]');
      if (optView) { shinyOptAll = optView.dataset.shoptView === 'all'; store.set('shinyOptAll', shinyOptAll); shinyOptPage = 0; render(true); return; }
      const optN = e.target.closest('[data-shopt-n]');
      if (optN) { shinyOptN = +optN.dataset.shoptN; shinyOptPage = 0; render(true); return; }
      // Where a held shiny passes battles (Stay put, or a region and then its chapter) and the League it waits in
      const idle = e.target.closest('[data-idle-reg],[data-idle-wild],[data-idle-league]');
      if (idle) {
        const d = idle.dataset;
        if (d.idleReg != null) setIdle('idleWild', d.idleReg === '' ? null : wildIn(d.idleReg));
        else if (d.idleWild != null) setIdle('idleWild', +d.idleWild);
        else setIdle('idleLeague', +d.idleLeague);
        return;
      }
      if (e.target.closest('[data-drops-toggle]')) { dropsOpen = !dropsOpen; store.set('dropsOpen', dropsOpen); render(true); return; }
      if (e.target.closest('[data-drops-reset]')) { try { resetDrops(); } catch {} render(true); return; }
      const uga = e.target.closest('[data-ug-apply]');
      if (uga) { ugApply(+uga.dataset.ugApply); render(true); return; }
      const ugp = e.target.closest('[data-uglog-page]');
      if (ugp) {
        // The latest day shown, unset, follows a new day as it comes
        const days = ugLogDays(trainerKey()), i = Math.max(0, days.findIndex((x) => x.d === ugLogAt)), j = Math.min(days.length - 1, Math.max(0, i + +ugp.dataset.uglogPage));
        ugLogAt = j > 0 ? days[j].d : null; render(true); return;
      }
      const ug = e.target.closest('[data-ug]');
      if (ug) { if (ug.dataset.ug === 'plan') ugFind(); else if (ugJob) ugJob.stop = true; render(true); return; }
      const cxAdd = e.target.closest('[data-cx-add]');
      if (cxAdd) { toggleCx(+cxAdd.dataset.cxAdd); tick(true); return; }
      const btx = e.target.closest('[data-bt-all]');
      if (btx) { btComputeAll(btx.dataset.btAll.split(' ').filter(Boolean)); render(true); return; }
      const btc = e.target.closest('[data-bt-calc]');
      if (btc) { btCompute(btc.dataset.btCalc); render(true); return; }
      if (e.target.closest('[data-bt-stop]')) { if (btJob) btJob.stop = true; render(true); return; }
      const bta = e.target.closest('[data-bt-apply]');
      if (bta) { btApply(bta.dataset.btApply, bta.dataset.btWhich || 'best', bta.dataset.btBans === '1'); render(true); return; }
      const btu = e.target.closest('[data-bt-unban]');
      if (btu) { banUndo(btu.dataset.btUnban.split(' ').filter(Boolean)); render(true); return; }
      const btv = e.target.closest('[data-bt-view]');
      if (btv) { btView = oneOf(btv.dataset.btView, BT_VIEWS, 'raid'); store.set('btView', btView); render(true); return; }
      const btr = e.target.closest('[data-bt-reg]');
      if (btr) { btReg = btr.dataset.btReg; store.set('btReg', btReg); render(true); return; }
      const casino = e.target.closest('[data-casino]');
      if (casino) { casinoView = oneOf(casino.dataset.casino, ['slots', 'pachi', 'push'], 'slots'); store.set('casinoView', casinoView); render(true); return; }
      if (e.target.closest('[data-push-qty]')) { cyclePushQty(); render(true); return; }
      if (e.target.closest('[data-push-odds]')) { pushOddsStart(); render(true); return; }
      const pgoal = e.target.closest('[data-push-goal]');
      if (pgoal) { pushGoalToggle(pgoal.dataset.pushGoal); render(true); return; }
      const rb = e.target.closest('[data-renew]');
      if (rb) { setRenew(rb.dataset.renew, !renewKeys.has(rb.dataset.renew)); return; }
      const act = e.target.closest('[data-act]');
      if (act) {
        if (act.dataset.act === 'shauto') setShinyAuto(!shinyAuto);
        else if (act.dataset.act === 'shberry') setBerryAuto(!berryAuto);
        else if (act.dataset.act === 'shautopick') setShinyAutoPick(!shinyAutoPick);
        else if (act.dataset.act === 'shhold') holdShiny(+act.dataset.shn);
        else if (act.dataset.act === 'qberry') setHuntBerry(!huntBerry);
        else if (act.dataset.act === 'pushauto') { setPushAuto(!pushAuto); render(true); }
        return;
      }
      const del = e.target.closest('[data-qdel]');
      if (del) { queue.splice(+del.dataset.qdel, 1); saveQueue(); tick(true); return; }
      if (e.target.closest('[data-qsort]')) { sortQueue(); tick(true); return; }
      const mon = e.target.closest('.cc-mon[data-id]');
      if (mon) {
        const id = +mon.dataset.id;
        picks.has(id) ? picks.delete(id) : picks.add(id);
        cancelQueued(); emptyRuns = 0; pausedByGuard = false;
        store.set('picks', [...picks]);
        tick(true);
      }
    });
    wireDrag();
    wireSearch();

    const pos = store.get('pos', null);
    if (pos) Object.assign(panel.style, { left: pos.x + 'px', top: pos.y + 'px', right: 'auto', bottom: 'auto' });
    const bpos = store.get('btnPos', null);
    if (bpos) place(btn, +bpos.x || 0, +bpos.y || 0);
    // The head drags the panel, by mouse or touch; on a phone it sizes the sheet instead (below)
    const head = panel.querySelector('.cc-head');
    head.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button') || matchMedia(PHONE).matches) return;
      const r = panel.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      const move = (ev) => place(panel, ev.clientX - dx, ev.clientY - dy);
      const up = () => {
        head.removeEventListener('pointermove', move); head.removeEventListener('pointerup', up); head.removeEventListener('pointercancel', up);
        const r2 = panel.getBoundingClientRect();
        store.set('pos', { x: r2.left, y: r2.top });
      };
      try { head.setPointerCapture(e.pointerId); } catch {}
      head.addEventListener('pointermove', move); head.addEventListener('pointerup', up); head.addEventListener('pointercancel', up);
      e.preventDefault();
    });
    // Heights you set: on a computer the panel's, by its bottom edge; on a phone the sheet's, by its grabber or head.
    // Without one the panel is 520px high and the sheet half the screen; a tap on the grabber switches the sheet to the
    // full height and back.
    const grab = panel.querySelector('.cc-grab'), sizer = panel.querySelector('.cc-resize'), phoneQ = matchMedia(PHONE);
    let sheetFull = !!store.get('sheetFull', false), sheetH = +store.get('sheetH', 0) || 0, panelH = +store.get('panelH', 0) || 0, sheetMoved = false;
    const applyHeight = () => {
      const phone = phoneQ.matches, h = phone ? (sheetFull ? 0 : sheetH) : panelH;
      panel.classList.toggle('cc-full', phone && sheetFull);
      panel.style.height = h ? h + 'px' : '';
    };
    applyHeight();
    phoneQ.addEventListener('change', applyHeight);
    sizer.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || phoneQ.matches) return;
      // Pinned by its top, so the bottom edge follows the pointer
      const r = panel.getBoundingClientRect(), y0 = e.clientY, vh = document.documentElement.clientHeight || innerHeight;
      place(panel, r.left, r.top);
      const move = (ev) => { panel.style.height = Math.max(240, Math.min(vh - r.top - EDGE, r.height + ev.clientY - y0)) + 'px'; };
      const up = () => {
        sizer.removeEventListener('pointermove', move); sizer.removeEventListener('pointerup', up); sizer.removeEventListener('pointercancel', up);
        const r2 = panel.getBoundingClientRect();
        panelH = Math.round(r2.height); store.set('panelH', panelH); store.set('pos', { x: r2.left, y: r2.top });
      };
      try { sizer.setPointerCapture(e.pointerId); } catch {}
      sizer.addEventListener('pointermove', move); sizer.addEventListener('pointerup', up); sizer.addEventListener('pointercancel', up);
      e.preventDefault();
    });
    grab.onclick = () => { if (sheetMoved) sheetMoved = false; else { sheetFull = !sheetFull; store.set('sheetFull', sheetFull); applyHeight(); } };
    // The sheet stays at the height it is let go at; let go under 150px it closes and keeps the height it had
    const sheetDrag = (e) => {
      const b = e.target.closest('button');
      if (e.button !== 0 || (b && b !== grab) || !phoneQ.matches) return;
      const el = e.currentTarget, y0 = e.clientY, h0 = panel.offsetHeight;
      sheetMoved = false;
      const move = (ev) => {
        if (!sheetMoved && Math.abs(ev.clientY - y0) < 6) return;
        sheetMoved = true;
        panel.classList.add('cc-drag');
        panel.classList.remove('cc-full');
        panel.style.height = Math.max(60, h0 - (ev.clientY - y0)) + 'px';
      };
      const up = () => {
        el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
        panel.classList.remove('cc-drag');
        if (!sheetMoved) return;
        const h = panel.offsetHeight;
        if (h < 150) { applyHeight(); setOpen(false); return; }
        sheetFull = false; sheetH = Math.max(180, Math.round(h));
        store.set('sheetFull', false); store.set('sheetH', sheetH);
        applyHeight();
      };
      try { el.setPointerCapture(e.pointerId); } catch {}
      el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
      e.preventDefault();
    };
    grab.addEventListener('pointerdown', sheetDrag);
    head.addEventListener('pointerdown', sheetDrag);
    if (store.get('open', false)) { panel.classList.add('cc-open'); requestAnimationFrame(keepOnScreen); }
    loadNames(lang);
    watchDex();
  }

  // The automatic mode: one at a time, so picking one turns the others off
  function setMode(m) {
    if (!MODES.includes(m)) return;
    if (lastMode) { lastMode = null; store.del('lastMode'); }
    if (replayModes.includes(m)) { replayMode = m; store.set('replayMode', m); }
    const next = { auto: m === 'chapter', itemAuto: m === 'items', stepAuto: m === 'steps', qauto: m === 'queue' };
    if (auto === next.auto && itemAuto === next.itemAuto && stepAuto === next.stepAuto && qauto === next.qauto) { render(true); return; }
    ({ auto, itemAuto, stepAuto, qauto } = next);
    for (const k in next) store.set(k, next[k]);
    cancelQueued(); notice = ''; emptyRuns = 0; pausedByGuard = false; itemEmpty = null; queueEmpty = null; zoneLost.clear(); raidSkip.clear(); raidGo = null; zoneGo = null; cxSkip.clear(); cxGo = null;
    syncControls();
    tick(true);
  }
  // Pause stops whatever runs, the hunt mode and shiny steering alike, through their own setters; Resume brings both
  // back. Merged with what an earlier pause remembers, so steering turned on in between keeps the paused hunt mode
  function pauseAll() {
    const mode = autoMode(), shiny = !!shinyAuto, prev = lastMode;
    if (!mode && !shiny) return;
    if (mode) setMode('off');
    if (shiny) setShinyAuto(false);
    lastMode = { mode: mode || prev?.mode || null, shiny: shiny || !!prev?.shiny };
    store.set('lastMode', lastMode); render(true);
  }
  function resumeAll() {
    const was = lastMode;
    if (!was) return;
    lastMode = null; store.del('lastMode');
    if (was.shiny) setShinyAuto(true);
    if (was.mode) setMode(was.mode); else render(true);
  }
  function syncControls() {
    if (btn) btn.classList.toggle('cc-on', rulesAccepted && !!(autoMode() || shinyAuto));
  }

  // ---------- Queue: drag to reorder ----------
  // By pointer, so a finger works as well as a mouse: a finger drags a row by its grip (the rest of a row scrolls the
  // list), a mouse anywhere on it but its button. The row follows the pointer, a line marks where it goes (by the row
  // nearest the pointer held inside the list, as a finger drifts off its edges), and the list scrolls while the pointer
  // is near its top or bottom.
  let dragging = null;
  function wireDrag() {
    let d = null;
    const unmark = () => body.querySelectorAll('.cc-before,.cc-after').forEach((x) => x.classList.remove('cc-before', 'cc-after'));
    const follow = () => {
      // Within the list: past it the row would stretch what the list scrolls over, and the edge scroll would chase it
      d.li.style.transform = `translateY(${Math.min(d.hi, Math.max(d.lo, d.y - d.y0 + body.scrollTop - d.top0))}px)`;
      unmark();
      const box = body.getBoundingClientRect(), y = Math.min(Math.max(d.y, box.top), box.bottom);
      let best = null, far = Infinity;
      for (const li of body.querySelectorAll('.cc-qi[data-qi]')) {
        if (li === d.li) continue;
        const r = li.getBoundingClientRect(), mid = (r.top + r.bottom) / 2;
        if (Math.abs(y - mid) < far) { far = Math.abs(y - mid); best = { li, before: y < mid }; }
      }
      d.over = best && { qi: +best.li.dataset.qi, before: best.before };
      if (best) best.li.classList.add(best.before ? 'cc-before' : 'cc-after');
    };
    const edge = () => {
      if (!d?.on) return;
      const r = body.getBoundingClientRect(), near = Math.min(40, r.height / 6);
      const v = d.y < r.top + near ? -Math.min(10, (r.top + near - d.y) / 3) : d.y > r.bottom - near ? Math.min(10, (d.y - r.bottom + near) / 3) : 0;
      const was = body.scrollTop;
      if (v) body.scrollTop += v;
      if (body.scrollTop !== was) follow();
      d.raf = requestAnimationFrame(edge);
    };
    body.addEventListener('pointerdown', (e) => {
      const li = e.target.closest('.cc-qi[data-qi]');
      if (d || !li || e.button !== 0 || e.target.closest('button') || (e.pointerType !== 'mouse' && !e.target.closest('.cc-grip'))) return;
      if (e.pointerType === 'mouse') e.preventDefault();   // no text selection
      d = { id: e.pointerId, qi: +li.dataset.qi, li, y: e.clientY, y0: e.clientY, top0: body.scrollTop, on: false, over: null, raf: 0 };
    });
    window.addEventListener('pointermove', (e) => {
      if (!d || e.pointerId !== d.id) return;
      d.y = e.clientY;
      if (!d.on) {
        if (Math.abs(d.y - d.y0) < 5) return;
        // A render since the press replaced the row
        d.li = body.querySelector(`.cc-qi[data-qi="${d.qi}"]`) || d.li;
        const ol = d.li.parentElement;
        d.lo = ol.offsetTop - d.li.offsetTop; d.hi = d.lo + ol.offsetHeight - d.li.offsetHeight;
        d.on = true; dragging = d.qi;
        d.li.classList.add('cc-dragging');
        d.raf = requestAnimationFrame(edge);
      }
      follow();
    });
    const drop = (e) => {
      if (!d || e.pointerId !== d.id) return;
      const { on, over, qi, li, raf } = d;
      d = null;
      cancelAnimationFrame(raf);
      if (!on) return;
      dragging = null;
      li.classList.remove('cc-dragging'); li.style.transform = ''; unmark();
      if (e.type === 'pointerup' && over && over.qi !== qi && queue[qi] && queue[over.qi]) {
        const moved = queue[qi], target = queue[over.qi], rest = queue.filter((_, i) => i !== qi);
        rest.splice(rest.indexOf(target) + (over.before ? 0 : 1), 0, moved);
        queue = rest;
        saveQueue();
        tick(true);
      } else render(true);
    };
    window.addEventListener('pointerup', drop);
    window.addEventListener('pointercancel', drop);
  }

  // ---------- Queue: search to add ----------
  function wireSearch() {
    const show = () => {
      const hits = searchHits(searchEl.value, searchForms ? formsByBase() : null);
      if (!hits.length) { sugEl.hidden = true; sugEl.innerHTML = ''; return; }
      // A shiny target is the species' best form; the row names it when that is a lower one. A form no wild battle gives
      // (noHunt) cannot be added, here as in the Pokédex, nor can a queue entry for one a form you hold evolves into,
      // never met itself (evolveHeld); a shiny target saved before stays removable.
      const label = (id) => {
        if (tab !== 'shiny') return inQueue(id) ? `${ico('check')}${T().dexIn}` : noHunt(id) ? T().qNoHunt : ownedIn(id, queueReg) ? T().dexHeld : evolveHeld(id) ? esc(T().qEvolveHeld(rawName(ownedLower(id, queueReg(id))))) : { apart: T().dexApart, form: T().dexOtherForm, lost: T().dexLost }[dexStatus(id)] || '';
        const form = shinyFormId(id);
        return (form !== id ? `→ ${esc(rawName(form))} ` : '') + (shinyPicks.has(form) ? ico('check') : noHunt(id) ? T().qNoHunt : shinyHeld(id) ? T().shOwned : '');
      };
      const can = (id) => (tab === 'shiny' ? !noHunt(id) || shinyPicks.has(id) : !noHunt(id) && !evolveHeld(id));
      sugEl.innerHTML = hits.map((id) => `<button class="cc-sug" type="button"${can(id) ? ` data-add="${id}"` : ' disabled'}><span class="cc-sp">${spr(id, 26, 22)}</span>${nameOf(id)}<small>${label(id)}</small></button>`).join('');
      sugEl.hidden = false;
      hydrate(sugEl);
    };
    searchEl.addEventListener('input', show);
    searchEl.addEventListener('focus', show);
    formsEl.addEventListener('change', () => { searchForms = formsEl.checked; searchEl.focus(); show(); });
    searchEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { searchEl.value = ''; show(); }
      if (e.key === 'Enter') { const first = sugEl.querySelector('[data-add]'); if (first) first.click(); }
    });
    sugEl.addEventListener('mousedown', (e) => e.preventDefault());
    sugEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-add]');
      if (!b) return;
      if (tab === 'shiny') { shSearchOpen = false; toggleShinyPick(shinyFormId(+b.dataset.add)); } else addToQueue(+b.dataset.add);
      searchEl.value = '';
      show();
    });
    document.addEventListener('mousedown', (e) => { if (!qtop.contains(e.target)) sugEl.hidden = true; });
  }
  function addToQueue(id) { enqueue([id]); tick(true); }
  // A found stone's Pokémon to catch (stoneUse): its queue entry, or its shiny target
  function stoneCatchGo(gem, shiny) {
    const u = stoneUse(gem, shiny);
    if (u?.k !== 'need') return;
    if (shiny) { if (u.pick != null && !u.picked) toggleShinyPick(u.pick); } else if (u.add != null && !u.queued) addToQueue(u.add);
  }
  // The game's Pokédex card adds or removes the form the queue hunts for its species; a Mega or a pattern only trades give
  // has nothing to hunt, nor has a species a form you hold evolves into, never met itself, unless it is queued already
  function toggleQueue(id) {
    if (noHunt(id)) return;
    const q = queueId(id);
    if (inQueue(q)) queue = queue.filter((e) => e.id !== q || e.gem || e.cx); else { addToQueue(id); return; }
    saveQueue();
    spotCache.stamp = '';
    tick(true);
  }
  // A row's queue button: the entry it shows, still the one its row would add (or that row itself, queued)
  function toggleQueueRow(row, id) {
    if ((row === id && inQueue(id)) || dexAddOk(row, id)) toggleQueue(id);
  }

  // ---------- Pokédex: "add to queue" button on the species card ----------
  function dexIdOf(card) {
    for (const img of card.querySelectorAll('.dc-hero img')) {
      const m = (img.getAttribute('src') || '').match(/assets\/pokemon\/(?:[\w-]+\/)*(\d+)\.(?:png|gif)/);
      if (m) return +m[1];
    }
    const n = parseInt((card.querySelector('.dc-sum b')?.textContent || '').replace(/\D/g, ''), 10);
    return n || null;
  }
  function paintDexBtn(b) {
    const id = +b.dataset.id, ready = !!NS && !!ADV(), inQ = ready && inQueue(queueId(id));
    const state = `${lang}:${inQ}`;
    if (b.dataset.state === state) return;   // identical writes would retrigger the page observer
    b.dataset.state = state;
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${SVG[inQ ? 'check' : 'plus']}</svg>${inQ ? T().cardIn : T().cardAdd}`;
    b.classList.toggle('cc-in', inQ);
  }
  let dexRaf = 0;
  function decorateDex() {
    dexRaf = 0;
    document.querySelectorAll('.dexcard-modal:not(.pl-modal):not(.mon-modal) .dexcard').forEach((card) => {
      const sum = card.querySelector('.dc-head .dc-sum');
      const id = dexIdOf(card);
      if (!sum || !id) return;
      if (noHunt(id) || (evolveHeld(id) && !inQueue(id))) { sum.querySelector('.cc-dexadd')?.remove(); return; }
      let b = sum.querySelector('.cc-dexadd');
      if (!b) {
        b = document.createElement('button');
        b.type = 'button';
        b.className = 'cc-dexadd';
        b.onclick = (e) => { e.stopPropagation(); toggleQueue(+b.dataset.id); paintDexBtn(b); };
        sum.insertBefore(b, sum.querySelector('.dc-x'));
      }
      if (b.dataset.id !== String(id)) b.dataset.id = id;
      paintDexBtn(b);
    });
  }
  function watchDex() {
    const observer = new MutationObserver(() => { if (!dexRaf) dexRaf = requestAnimationFrame(decorateDex); });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  // ---------- Rendering ----------
  // A spot's place: a fixed encounter's step, or the steps a stone drops at; a lone one named like the chapter is left out
  const spotWhere = (s) => {
    if (s.st) return `${placeName(s.ch)} · ${tr(s.st.name)} · ${T().types.static}`;
    const at = (s.at || []).map((n) => tr(n)), shown = at.length === 1 && at[0] === chapterName(s.ch) ? [] : at;
    return placeName(s.ch) + (shown.length ? ' · ' + shown.join(' / ') : '');
  };
  // What a fixed encounter still waits for: items, registrations or an earlier story event
  const reqText = (req) => req.map((q) => (q.item ? T().reqItem(itemName(q.item), q.have, q.need)
    : q.caught ? (q.caught.length === 1 ? T().reqFirst(rawName(q.caught[0])) : T().reqCaught(q.have, q.need)) : T().reqAfter)).join(' · ');
  // What a legend zone waits for, in the game's own words where it has them
  function zoneStateText(z, id) {
    const t = T();
    if (z.spent) return t.zoneSpent;
    if (z.lost) return t.zoneLost;
    if (z.drops?.length) {
      const names = [...new Set(z.drops.filter((m) => m.id != null).map((m) => rawName(m.id)))].join(lang === 'zh' ? '、' : ', ');
      return t.zoneDrops(names, z.drops.length) + (z.aside ? t.zoneDropsAside(t.raidWhy(z.aside.why, z.aside.p, raidMin)) : t.zoneDropsFix);
    }
    // With no team of its own, once the queue would go: what it does about it, or why it does not go this hour
    if (z.bare && (z.aside || (z.state === 'open' && z.itsWeek))) return t.zoneBare + (z.aside ? t.zoneDropsAside(t.raidWhy(z.aside.why, z.aside.p, raidMin)) : t.zoneDropsFix);
    try {
      if (z.state === 'open') return z.itsWeek ? t.zoneOpen : t.zoneForm(rawName(z.foe));
      if (z.state === 'closed') return LZ().whenText(z.zone);
      if (z.state === 'locked') { const p = zoneRead(() => LZ().progress(z.zone)); return p.need > 1 ? `${p.text} ${p.have}/${p.need}` : p.text; }
    } catch {}
    return z.state === 'sealed' ? t.zoneSealed : z.state === 'wait' ? t.zoneWait : t.dexWait;
  }
  // Each method has its own line of restrictions; one-time and starter choices are never presented as repeatable.
  function howText(list) {
    const t = T();
    if (!list.length) return t.dexNoRoute;
    return list.map((h) => {
      const notes = [];
      if (h.choices?.length > 1) notes.push(h.k === 'egg' ? t.howRandom(h.choices.length) : t.howChoice(h.choices.length));
      else if (h.once || h.trade) notes.push(t.howOnce);
      if (h.normalOnly) notes.push(t.howNormalOnly);
      if (h.starter?.length) notes.push(t.howStarter(h.starter.map(rawName).join(' / ')));
      if (h.badge && h.k !== 'drop') notes.push(t.howAfter(tr(h.badge)));
      if (h.gone) notes.push(t.howGone);
      else if (h.done) notes.push(t.howDone);
      else if (h.blocked) notes.push(t.howBlocked);
      else if (h.locked && h.k !== 'later') notes.push(t.howLocked);
      return [howMethodText(h), ...notes].join(' · ');
    }).join('； ');
  }
  function howMethodText(h) {
    const t = T(), at = () => `${placeName(h.ch)} · ${tr(h.s.name)}`;
    switch (h?.k) {
      case 'later': return t.howLater(at() + (h.s.kind === 'static' ? ` · ${t.types.static}` : ''));
      case 'gift': return t.howGift(at());
      case 'egg': return t.howEgg(at());
      case 'fossil': return t.howFossil(itemName(h.item), at());
      case 'drop': return t.howDrop(at(), [h.e.badge && t.howAfter(tr(h.e.badge)), h.e.eggs && t.howEggs(h.e.eggs), h.e.skies?.map((k) => cond(k).name).join(' / ')].filter(Boolean).join(' · '));
      case 'trade': return t.howTrade(tr(h.place), rawName(h.give));
      case 'casino': return t.howCasino(tr(h.name), h.price);
      case 'lays': return t.howLays(rawName(h.from));
      case 'family': return t.howFamily(rawName(h.from));
      case 'honey': return h.weather ? t.howHoneyIn(cond(h.weather).name) : t.howHoney;
      case 'daily': return t.howDaily;
      case 'hatch': return t.howHatch(rawName(h.base), h.weather.map((k) => cond(k).name).join(' / '));
      case 'plate': return t.howPlate(tr(NS.CONFIG?.UNDERGROUND?.LOOT?.PLATES?.[h.plate] || h.plate));
      case 'boss': return t.howBoss;
      case 'unique': return t.howUnique;
      case 'evolve': return t.dexEvolve(rawName(h.from)) + (h.detail ? ' · ' + h.detail : '');
      default: return dexMethodText(h) || t.dexNoRoute;
    }
  }
  // What a species or spot off now waits for: its conditions, and the end of a berry that rules it out (held)
  const offNeed = (s) => [...[...s.when].map((k) => cond(k).name), ...(s.held ? [T().dexBerryOff(itemName(s.held))] : [])].join(' / ');
  const monCell = (s, targets) => {
    const t = T(), tgt = targets.has(s.id), got = caughtHere(s.id);
    const w = !s.on && s.when.size ? condIcons(s.when) : '', need = s.on ? '' : offNeed(s);
    const ph = s.ph ? ` · ${t.phenom} · ${t.phKinds[s.ph] || s.ph} · ${t.rare}` : s.st ? ` · ${t.types.static}` : '';
    const tip = `${rawName(s.id)} · ${got ? t.caught : inDex(s.id) ? t.dexApart : t.uncaught}${ph}${need ? ' · ' + need : ''} · ${tgt ? t.monUnset : t.monSet}`;
    return `<button class="cc-mon${tgt ? ' cc-tgt' : ''}${got ? ' cc-got' : ' cc-new'}" type="button" data-id="${s.id}" title="${esc(tip)}">${spr(s.id, 34, 30)}${phIcon(s.ph, 'cc-ph')}${w ? `<span class="cc-w">${w}</span>` : ''}${tgt ? `<span class="cc-badge">${ico('check')}</span>` : ''}</button>`;
  };

  // What automation follows in the current chapter; with nothing running, the chapter's targets and the queue's hits
  // here alike. The run strip draws against these targets.
  function huntFocus() {
    const mode = autoMode();
    // Item replay marks item steps; step replay goes by its step, the chapter targets still marked
    if (mode === 'items') return { kind: 'items', targets: picks, active: true };
    if (mode === 'steps') return { kind: 'steps', targets: picks, active: true };
    if (mode === 'queue') {
      // The queue's targets here, its Pokémon and the stones dropped here alike, as its runs are played out for both;
      // the lead is the entry hunted now
      const pick = stoneDue() ? queuePlan(true).pick : queuePlan().pick;
      return { kind: 'queue', targets: queueTargetsHere(ADV().chapter), active: true, lead: pick && !pick.raid ? pick.id : null };
    }
    if (mode === 'chapter') return { kind: 'chapter', targets: picks, active: true };
    return { kind: 'chapter', targets: new Set([...picks, ...queueTargetsHere(ADV().chapter)]), active: false };
  }
  function roamAwayText(id) {
    const ch = roamChapter(id);
    return ch == null ? T().roamMoving : T().roamAway(rawName(id), placeName(ch));
  }
  // This chapter's drops so far (see trackDrops), with an hourly rate once ten minutes have passed
  function dropsHTML() {
    const t = T(), g = dropGains();
    if (!g) return '';
    const min = Math.floor(g.ms / 60000);
    const reset = dropsOpen ? `<button class="cc-help" type="button" data-drops-reset title="${esc(t.dropsReset)}" aria-label="${esc(t.dropsReset)}">${ico('reset')}</button>` : '';
    const head = `<div class="cc-label"><button class="cc-foldbtn" type="button" data-drops-toggle aria-expanded="${dropsOpen}">${ico('down')}<span>${t.drops}</span><span class="cc-meta" title="${esc(t.dropsTime)}">${t.shHM(Math.floor(min / 60), min % 60)}</span></button>${reset}${helpBtn('drops')}</div>`;
    if (!dropsOpen) return `<div class="cc-sec cc-drops">${head}</div>`;
    // Amounts from 10,000 shorten to K, M or B so a tile keeps its width; the exact number is the title
    const per = (n) => (g.ms >= 10 * 60000 && n > 0 ? Math.round(n / g.ms * HOUR) : 0);
    const tiles = [
      [pxi(PX.battle, 32), g.battles, t.dropsBattles, per(g.battles)],
      [pxi(PX.ball, 32), g.caught, t.dropsCaught, 0, '', g.shiny ? `<span class="cc-warn" title="${esc(t.dropsShiny(g.shiny))}">${spark()}${num(g.shiny)}</span>` : ''],
      g.hatched ? [pxi(GAME_PX.egg, 32), g.hatched, t.dropsHatched, 0] : null,
      [pxi(PX.xp, 32), g.xp, t.dropsXp, per(g.xp), '+'],
      [pxi(PX.money, 32), g.earned, t.dropsMoney, per(g.earned), '+'],
      g.coinIn ? [pxi(PX.slots, 32), g.coinIn, esc(itemName('coin')), 0, '+'] : null,
    ].filter(Boolean).map(([icon, n, label, r, sign = '', extra = '']) => `<div class="cc-tile"><span class="cc-tico">${icon}</span><span class="cc-tv"><b><span title="${sign}${num(n)}">${sign}${big(n)}</span>${extra}</b><small>${label}</small>${r ? `<small title="${esc(t.dropsRate(num(r)))}">${t.dropsRate(big(r))}</small>` : ''}</span></div>`).join('');
    // Mega Stones first, a shiny one with the shiny mark
    const megas = g.megas.map(([key, shiny, n]) => `<span title="${esc(`${itemName(key)}${shiny ? ` · ${t.shShiny}` : ''} ×${num(n)}`)}"><img src="${esc(itemSrc(key))}" width="20" height="20" alt="">${shiny ? spark() : ''}×${big(n)}</span>`).join('');
    const items = megas + g.items.map(([id, n]) => `<span title="${esc(`${itemName(id)} ×${num(n)}`)}"><img src="${esc(itemSrc(id))}" width="20" height="20" alt="">×${big(n)}</span>`).join('');
    return `<div class="cc-sec cc-drops">${head}<div class="cc-tiles">${tiles}</div><div class="cc-items" title="${esc(t.dropsItems)}">${pxi(PX.bag, 16)}${items || `<span class="cc-dim">${t.dropsNone}</span>`}</div></div>`;
  }

  // A step shows the game's own icon: the grass, or the phenomenon shaking it (faded on an item step), the Pokémon
  // Center, the gym's badge, and from the same icon set a static encounter's and an item's, or the item itself on a step
  // that finds a set one (a one-time or quest find); a trainer is a dot
  const stepIcon = (n, ph) => {
    if (ph) return phIcon(ph, n.type === 'wild' ? 'cc-si' : 'cc-si cc-phx');
    if (n.type === 'gym') { try { const b = NS.STORY.badgeHtml(n.gym?.badge, 1, 'cc-si'); if (b) return b; } catch {} }
    if (n.type === 'item' && n.find?.item) return `<img class="cc-si" src="${esc(itemSrc(n.find.item))}" alt="">`;
    return STEP_PX[n.type] ? `<img class="cc-si" src="${STEP_PX[n.type]}" alt="">` : '<i class="cc-dot"></i>';
  };

  // The run: where you are, its steps with the targets, the wild shiny and the replay point, and one line on the hunt
  function runCard(species, focus) {
    const t = T(), adv = ADV(), ch = adv.chapter;
    if (special(adv)) return `<div class="cc-sec cc-empty">${t.special}</div>`;
    const { kind, targets, active } = focus;
    const r = runInfo(targets);
    const items = kind === 'items' ? itemRun() : null;
    const roamHere = [...targets].some((id) => isRoamer(id) && roamChapter(id) === ch);
    const targetNow = r.last >= 0 || roamHere || species.some((s) => s.on && targets.has(s.id))
      || queue.some((e) => e.gem && targets.has(e.id) && entrySpots(e).some((s) => s.ch === ch && s.on));
    let conds = '';
    try { const p = NS.DAYTIME.phase(); conds += condIcon(p.key, condName(p.key, p.name), p.icon); } catch {}
    const wKey = weatherAt(r.nodes[r.cur], ch);
    let indoor = false;
    try { indoor = !!NS.DAYTIME.indoorNode(r.nodes[r.cur]); } catch {}
    if (wKey) { const w = weatherInfo(wKey); conds += condIcon(w.key, w.name, w.icon); } else if (indoor) conds += condIcon('indoor', t.indoor, '');
    const sh = shinyStep(adv), lg = leagueRooms(adv), off = lg ? lg.before.length : 0;
    // The replay point, counted as the strip counts its steps: across a League, as a set step is too
    const after = items ? (active && items.last >= 0 ? replayAt(items) : null) : active && targetNow ? replayAt(r) : null;
    const end = kind === 'steps' ? stepReplayAt(r.nodes) : after == null ? -2 : off + after;
    const cells = r.nodes.map((n, i) => {
      const catchable = CATCH_TYPES.has(n.type) && r.pools[i].some((e) => e.on);
      const hit = items ? items.wanted(n) : r.hits[i].length > 0;
      // A phenomenon shows from the start of the run: wild (bright icon) or an item (faded icon)
      const ph = typeof n.phenom === 'string' && n.phenom ? n.phenom : null;
      const cls = `cc-n${catchable ? ' cc-catch' : ''}${hit ? ' cc-hit' : ''}${i < r.cur ? ' cc-past' : ''}${i === r.cur ? ' cc-cur' : ''}${off + i === end ? ' cc-end' : ''}`;
      // A free roamer is the node's only encounter, so its label already names any hit
      const roam = n.roamer && roamFree(n.roamer) ? ` · ${t.roamHere} · ${rawName(n.roamer)}` : '';
      const shiny = sh?.i === i ? ` · ${t.shShiny} #${sh.n}` : '';
      // On an item step, the set item it finds, else the special items it may give, with their chances
      const loot = items && n.type === 'item' && !n.find ? items.wants.filter((w) => w.loot && w.step === n.name).flatMap((w) => w.loot) : [];
      const find = n.type === 'item' && n.find?.item ? ' · ' + findText(n.find) : loot.length ? ' · ' + t.lootMay(loot.map(lootText).join(' / ')) : '';
      const tip = `${off + i + 1} · ${lg && n.type === 'gym' ? chapterName(ch) : tr(n.name || '')} · ${t.types[n.type] || n.type}${find}${ph ? ' · ' + (t.phKinds[ph] || ph) : ''}${roam}${hit && !roam && !items ? ' · ' + r.hits[i].map(targetName).join(', ') : ''}${shiny}${off + i === end ? ' · ' + t.replayAt : ''}`;
      return `<span class="${cls}" tabindex="0" title="${esc(tip)}">${stepIcon(n, ph)}${shiny ? spark() : ''}</span>`;
    });
    // In a League, the other members' rooms either side of this one, the steps counted across the League; a member's
    // step named after the member, as each room's is the same
    if (lg) {
      const room = (n, at, cls) => `<span class="cc-n${cls}${at === end ? ' cc-end' : ''}" tabindex="0" title="${esc(`${at + 1} · ${n.ch != null ? chapterName(n.ch) : tr(n.name || '')} · ${t.types[n.type] || n.type}${at === end ? ' · ' + t.replayAt : ''}`)}">${stepIcon(n)}</span>`;
      cells.unshift(...lg.before.map((n, i) => room(n, i, ' cc-past')));
      cells.push(...lg.after.map((n, i) => room(n, off + r.nodes.length + i, '')));
    }
    // Name the species the hunt is about (the queue's current pick, or the only target), so the line reads
    // "Suicune at step 6" even when other targets share the run
    const solo = targets.size === 1 ? [...targets][0] : null;
    const lead = focus.lead ?? solo;
    const leadAt = lead == null ? -1 : r.hits.findIndex((h, i) => i >= r.cur && h.includes(lead));
    let sum;
    if (kind === 'steps') sum = t.willReplay(end + 1);
    else if (items) {
      const left = items.last - r.cur;
      sum = !itemRoutes(ch).length ? t.itemNoRoute : items.missing ? esc(t.itemWantNone(wantText(items.wants))) : items.last < 0 ? t.itemNone : left < 0 ? t.itemDone
        : `<b>${left === 0 ? t.itemHere : t.itemLast(off + items.last + 1, left)}</b>${end >= off + r.cur ? `<span class="cc-dim"> · ${t.replayAfter(Math.min(end, off + r.nodes.length - 1) + 1)}</span>` : ''}`;
    } else if (!targets.size) sum = '';
    else if (!targetNow) sum = solo != null && isRoamer(solo) ? esc(roamAwayText(solo)) : t.noneChapter;
    else if (r.last < 0) sum = solo != null && isRoamer(solo) ? t.roamNotRun(nameOf(solo)) : onlyPhenom(species, targets) ? t.noPhenom : t.noneAhead;
    else if (r.last < r.cur) sum = t.noneAhead;
    else {
      const named = leadAt >= r.cur, at = named ? leadAt : r.last, left = at - r.cur, name = named ? (queueGem(lead) ? esc(targetName(lead)) : nameOf(lead)) : null;
      // The queue's next hit is in the status bar already: only the replay point here
      if (kind === 'queue' && active && named) sum = end >= off + r.cur ? t.replayAfter(Math.min(end, off + r.nodes.length - 1) + 1) : '';
      else sum = `<b>${left === 0 ? (name ? t.hereName(name) : t.lastHere) : name ? t.atName(name, off + at + 1, left) : t.last(off + at + 1, left)}</b>`;
      if (end >= off + r.cur && !(kind === 'queue' && active && named)) sum += `<span class="cc-dim"> · ${t.replayAfter(Math.min(end, off + r.nodes.length - 1) + 1)}</span>`;
    }
    // Rows of at most 15 steps, a multiple of 5 each, so a long chapter wraps and every row starts on a labelled step
    const len = cells.length, per = len <= 15 ? Math.max(1, len) : Math.ceil(len / Math.ceil(len / 15) / 5) * 5;
    let route = '';
    for (let a = 0; a < len; a += per) {
      const ticks = cells.slice(a, a + per).map((_, j) => `<span>${j === 0 || (a + j + 1) % 5 === 0 ? a + j + 1 : ''}</span>`).join('');
      route += `<div class="cc-route">${cells.slice(a, a + per).join('')}</div><div class="cc-ticks" aria-hidden="true">${ticks}</div>`;
    }
    // A queued stone this chapter's Mega Raid gives: when the raid is up, marked while it is (it is entered from the map,
    // not met on a step)
    let raid = '';
    if (kind === 'queue') {
      const byGem = new Map();
      for (const e of pendingQueue()) {
        if (!e.gem || !regionOpen(e.reg) || raidLeft(e.gem, !!e.shiny) == null) continue;
        let at = null;
        try { at = MC().chapterOf(e.gem); } catch {}
        if (at === ch) byGem.set(e.gem, [...(byGem.get(e.gem) || []), qName(e)]);
      }
      for (const [gem, names] of byGem) {
        const st = raidState(gem), skip = raidSkipped(gem), when = esc(raidWhen(st, zoneRun?.raid === gem && ownZone(adv), skip));
        raid += `<div class="cc-sum">${t.raidHere(esc(names.join(t.listSep)), st.k === 'now' && !skip ? `<b>${when}</b>` : when)}</div>`;
      }
    }
    return `<div class="cc-sec cc-run"><div class="cc-where"><span class="cc-ch">${esc(chapterName(ch))}</span><span class="cc-conds">${conds}</span><span class="cc-stepn">${off + r.cur + 1}<small>/${len}</small></span>${helpBtn('route')}</div>
<div class="cc-routes" style="--n:${per}">${route}</div>${sum ? `<div class="cc-sum">${sum}</div>` : ''}${raid}</div>`;
  }
  const speciesHere = () => { const adv = ADV(); return special(adv) ? [] : chapterSpecies(adv.chapter); };

  function chapterHTML() {
    const t = T(), species = speciesHere();
    const card = runCard(species, huntFocus());
    if (special(ADV())) return card;
    if (!species.length) return card + previewHTML() + dropsHTML();
    const now = species.filter((s) => s.on), off = species.filter((s) => !s.on), n = species.filter((s) => picks.has(s.id)).length;
    return card + `<div class="cc-sec"><div class="cc-label"><span>${t.secMons}</span>${n ? `<span class="cc-meta">${t.nTargets(n)}</span>` : ''}${helpBtn('mons')}</div>
<div class="cc-mons">${now.map((s) => monCell(s, picks)).join('')}</div>${off.length ? `<div class="cc-offlabel">${t.other}</div><div class="cc-mons cc-off">${off.map((s) => monCell(s, picks)).join('')}</div>` : ''}</div>` + previewHTML() + dropsHTML();
  }
  // The chapters after the furthest reached (chapterPreview), a few lines each: the gym leader and level cap, the
  // leader's team, the species met there first (how often, as the Pokédex says it), gifts and their choices, fixed
  // encounters, trades, items found and eggs
  function previewHTML() {
    const t = T(), list = previewChapters();
    if (!list.length) return '';
    const pic = (id, tip, extra = '') => `<span class="cc-pic" title="${esc(tip)}">${spr(id, 30, 26)}${extra}</span>`;
    const img = (k) => `<img src="${esc(itemSrc(k))}" width="20" height="20" alt="" title="${esc(itemName(k))}">`;
    const row = (label, items) => (items.length ? `<div class="cc-pvr"><span class="cc-btl">${label}</span><span class="cc-pvs">${items.join('')}</span></div>` : '');
    const often = (id, s) => {
      const r = s ? shownRate(s) : 0, n = r > 0 ? Math.max(1, Math.round(1 / r)) : 0;
      return `<span class="cc-pvm">${pic(id, rawName(id) + (s ? rateText(s) : ''))}${n ? `<small>${esc(t.pvEvery(n))}</small>` : ''}</span>`;
    };
    const blocks = list.map((ch) => {
      let p;
      try { p = chapterPreview(ch); } catch { return ''; }
      const g = p.gym, head = `<div class="cc-pvh"><b>${esc(placeName(ch))}</b>${g ? `<small>${esc(`${tr(g.leader)} · ${t.btCapLv(g.cap)}`)}</small>` : ''}</div>`;
      return `<div class="cc-pv">${head}${row(t.pvGym, g ? g.team.map(([id, lv]) => pic(id, `${rawName(id)} Lv.${lv}`, `<i class="cc-lvb">${lv}</i>`)) : [])}`
        + row(t.pvNew, [...p.fresh.slice(0, PREVIEW_NEW).map((x) => often(x.id, x.spot)), ...(p.fresh.length > PREVIEW_NEW ? [`<span class="cc-pvm" title="${esc(p.fresh.slice(PREVIEW_NEW).map((x) => rawName(x.id)).join(lang === 'zh' ? '、' : ', '))}"><small>${esc(t.pvMore(p.fresh.length - PREVIEW_NEW))}</small></span>`] : [])])
        + row(t.pvGift, p.gifts.map((x) => { const k = x.choices.length + x.items.length; return `<span class="cc-pvm">${x.choices.map((id) => pic(id, rawName(id))).join('')}${x.items.map(img).join('')}${[k > 1 ? t.pvPick(k) : '', x.taken ? t.pvTaken : ''].filter(Boolean).map((s) => `<small>${esc(s)}</small>`).join('')}</span>`; }))
        + row(t.pvStatic, p.statics.map((x) => often(x.id, x.spot)))
        + row(t.pvTrade, p.trades.map((x) => `<span class="cc-pvm">${x.item ? img(x.item) : pic(x.give, rawName(x.give))}<small>→</small>${pic(x.id, rawName(x.id))}</span>`))
        + row(t.pvItems, p.items.map((k) => `<span class="cc-pvm">${img(k)}</span>`))
        + row(t.pvEggs, p.eggs.map((x) => `<span class="cc-pvm">${x.ids.map((id) => pic(id, rawName(id))).join('')}${x.ids.length > 1 ? `<small>${esc(t.pvRandom)}</small>` : ''}</span>`)) + '</div>';
    }).join('');
    return `<div class="cc-sec"><div class="cc-label"><span>${t.pvTitle}</span></div>${blocks}</div>`;
  }

  // The hunt tab: the auto card, the queue (its Pokémon and Mega Stones, top first), the berries, the least win rate
  // for raids and legend zones while the queue has one, and the roaming legendaries to add to it. The run is on 本章.
  function huntHTML() {
    normQueue();
    const fights = queue.some((e) => !isDone(e) && (e.gem || e.cx || zoneFor(e.id)));
    return `${autoCardHTML()}${queueCard()}${berryCard()}${fights ? `<div class="cc-sec">${raidMinHTML()}</div>` : ''}${roamCard()}`;
  }
  // The queue, top first, reordered by drag: a Pokémon where it can be caught, a Mega Stone where it drops and when its
  // chapter's Mega Raid comes up; the one being hunted marked
  function queueCard() {
    const t = T(), left = queue.filter((e) => !isDone(e)).length;
    const sort = left > 1 ? `<button type="button" class="cc-radd" data-qsort title="${esc(t.qSortTip)}">${t.qSort}</button>` : '';
    const head = `<div class="cc-label"><span>${t.secQueue}</span>${helpBtn('queue')}${sort}</div>`;
    // A caught entry stays in the queue unseen: for good once caught while queued (got), else pending again when that
    // Pokémon is lost
    if (!left) return `<div class="cc-sec">${head}<div class="cc-empty"><span>${queue.length ? t.qCaught : t.qEmpty}</span><button class="cc-link" type="button" data-goto="dex" data-goview="mons">${ico('plus')}${t.qToDex}</button></div></div>`;
    const plan = queuePlan(), stones = queuePlan(true), due = stoneDue();
    const pick = qauto && !due ? plan.pick : null, gemPick = due ? stones.pick : null;
    const rows = queue.map((e, qi) => (isDone(e) ? '' : e.gem ? stoneRow(e, qi, stones, gemPick) : e.cx ? cxRow(e, qi, pick) : queueRow(e, qi, plan, pick))).join('');
    return `<div class="cc-sec">${head}<ol class="cc-q">${rows}</ol></div>`;
  }
  // The queue's target berry switch, with what it does now under it
  function huntBerryHTML() {
    const t = T(), B = NS.CONFIG?.BUFF_BERRIES || {}, keys = Object.keys(B).filter((k) => B[k]?.family === 'rare');
    if (!keys.length) return '';
    const s = huntBerry ? huntState : null, b = s?.key ? esc(itemName(s.key)) : '';
    const rate = (n) => (n > 0 ? t.qRate(Math.max(1, Math.round(runCost(s.upto) / n)), false) : t.qEatNever);
    const say = { soon: () => t.qEatSoon(b, rate(s.from), rate(s.to)), renew: () => t.qEatRenew(b), on: () => t.qEatOn(b, s.m), out: () => t.qEatOut(b, s.m),
      none: () => t.qEatNone(b), nohelp: () => t.qEatNoHelp, failed: () => t.qEatFailed(b), nobag: () => t.shEatNoBag(), wait: () => t.qEatWait, skip: () => t.qEatSkip }[s?.k];
    const names = keys.map((k) => itemName(k)).join(lang === 'zh' ? '、' : ', ');
    return tog('qberry', huntBerry, t.qEat, t.qEatTip(names)) + (say ? `<div class="cc-sub">${say()}</div>` : '');
  }
  // The berries: the queue's target berry switch, then a button for each of the game's buff berries, lit while kept
  // working, the one working marked with its time left (its state on hover); under them what is due
  function berryCard() {
    const t = T(), B = NS.CONFIG?.BUFF_BERRIES || {}, keys = Object.keys(B).filter(keyLike);
    if (!keys.length) return '';
    const chips = keys.map((k) => {
      const on = renewKeys.has(k), left = berryKeyLeft(k), m = Math.ceil(left / 60000);
      const tip = [itemName(k), left > 0 ? t.renewLeft(m) : t.renewOff, t.renewHave(heldCount(k))].join(' · ');
      const cls = [on && 'cc-sel', left > 0 && 'cc-on'].filter(Boolean).join(' ');
      const badge = left > 0 ? `<i>${m < 60 ? `${m}m` : `${Math.floor(m / 60)}h`}</i>` : '';
      return `<button type="button" data-renew="${k}"${cls ? ` class="${cls}"` : ''} aria-pressed="${on}" title="${esc(tip)}"><img src="${esc(itemSrc(k))}" width="24" height="24" alt="${esc(itemName(k))}">${badge}</button>`;
    }).join('');
    const s = renewState, b = s ? esc(itemName(s.key)) : '';
    const note = !s ? '' : s.k === 'soon' ? (s.start ? t.keepStart(b) : t.renewSoon(b)) : s.k === 'none' ? t.renewNone(b) : s.k === 'nobag' ? t.renewNoBag(b) : t.renewFailed(b);
    return `<div class="cc-sec"><div class="cc-label"><span>${t.secBerries}</span>${helpBtn('berries')}</div>${huntBerryHTML()}<div class="cc-sub">${t.keepBerries}</div><div class="cc-renew">${chips}</div>${note ? `<div class="cc-sub">${note}</div>` : ''}</div>`;
  }
  function queueRow(e, qi, plan, pick) {
    const t = T(), id = e.id, mine = !!pick && pick.id === id && pick.reg === e.reg;
    let line, cls = '', tip = regionName(e.reg);
    if (!regionOpen(e.reg)) { line = `<small>${esc(regionName(e.reg))}</small>`; tip = t.qRegionLocked(regionName(e.reg)); }
    else if (zoneFor(id)) {
      // A legend zone: where it is and what the game says it waits for
      const z = zoneInfo(id), where = zoneName(z.zone);
      if (mine) {
        line = `<small class="cc-hunt">${ico('play')}${esc(where)}</small>`; cls = ' cc-active';
        tip = ownZone(ADV()) ? t.qZoneIn(rawName(id), where) : t.qZoneGo(rawName(id), where);
      } else {
        const state = zoneStateText(z, id);
        line = `<small${z.open ? ' class="cc-ok"' : ''}>${esc(where)} · ${esc(state)}</small>`; tip = `${t.dexZone(where)} · ${state}`;
      }
    } else {
      const spots = plan.idx.get(qKey(e)) || [];
      const on = spots.filter((r) => r.on).sort((a, b) => spotRate(b) - spotRate(a));
      if (mine) {
        const sp = spots.find((r) => r.ch === pick.ch), where = pick.ch == null ? t.roamMoving : sp ? spotWhere(sp) : placeName(pick.ch);
        line = `<small class="cc-hunt">${ico('play')}${phIcon(pick.ph)}${esc(where)}</small>`; cls = ' cc-active';
        tip = (pick.ph ? t.qPhenom(t.phKinds[pick.ph] || pick.ph, where) : pick.ch == null ? t.qRoamMoving(rawName(id)) : t.qActive(where)) + rateText(sp);
      } else if (on.length) {
        const where = spotWhere(on[0]);
        line = `<small class="cc-ok">${phIcon(on[0].ph)}${esc(where)}</small>`;
        tip = (on[0].ph ? t.qPhenom(t.phKinds[on[0].ph] || on[0].ph, where) : t.qNow(where)) + rateText(on[0]);
      } else if (spots.length) {
        // Not now: the spot where it comes first within 24 hours, and from when; else what a fixed encounter waits for
        const next = entryNext(e, spots), sp = next?.spot || spots.find((s) => !s.req) || spots[0], where = spotWhere(sp), at = next ? fmtAt(next.at) : '';
        if (!next && sp.req) { const need = reqText(sp.req); line = `<small>${esc(need)} · ${esc(where)}</small>`; tip = `${need} · ${where}`; }
        else {
          const need = offNeed(sp);
          line = `<small>${phIcon(sp.ph)}${condIcons(sp.when)}${esc(where)}${at ? ` · ${esc(at)}` : ''}</small>`;
          tip = next ? t.qNeedAt(need, where, at) : `${t.qNeed(need, where)} · ${t.qNotSoon}`;
        }
      } else if (isRoamer(id) && roamInfo(id).unlocked) { line = `<small>${t.roamMoving}</small>`; tip = t.roamMoving; }
      else { line = '<small>—</small>'; tip = t.qNowhere; }
    }
    return `<li class="cc-qi${cls}" data-qi="${qi}" title="${esc(tip)}"><span class="cc-grip">${ico('grip')}</span><span class="cc-sp">${spr(id, 32, 30)}</span>
<span class="cc-qn"><b>${nameOf(id)}</b>${line}</span><button class="cc-qx" type="button" data-qdel="${qi}" aria-label="${esc(t.aRemove)}">${ico('x')}</button></li>`;
  }
  // A ✦ step in the queue: its zone and stage, with the Balls thrown at stage 2; shut, when it opens; set aside, why
  function cxRow(e, qi, pick) {
    const t = T(), id = e.id, z = LZ()?.get(id), where = z ? zoneName(z) : '', name = qName(e);
    const here = !!zoneRun?.cx && zoneRun.zone === id && ownZone(ADV()), st = cxStage(id);
    const stage = st === 2 ? t.cxTries(cxPct(), num(cxTries(id))) : t.cxBeat;
    let line, cls = '', tip;
    if (!regionOpen(e.reg)) { line = `<small>${esc(regionName(e.reg))}</small>`; tip = t.qRegionLocked(regionName(e.reg)); }
    else if (here || (!!pick?.cx && pick.id === id)) {
      line = `<small class="cc-wrap cc-hunt">${ico('play')}${esc(`${where} · ${stage}`)}</small>`; cls = ' cc-active';
      tip = !here ? t.qZoneGo(name, where) : st === 2 ? t.cxIn(name, where, cxPct(), num(cxTries(id))) : t.cxBeatIn(name, where);
    } else {
      const skip = cxSkipped(id), open = cxOpen(id), next = open ? null : cxNext(id);
      const note = skip ? t.zoneDropsAside(t.raidWhy(skip.why, skip.p, raidMin)) : open ? '' : ` · ${next != null ? t.cxOpens(fmtAt(next)) : t.qNotSoon}`;
      line = `<small class="cc-wrap${open && !skip ? ' cc-ok' : ''}">${esc(`${where} · ${stage}${note}`)}</small>`;
      tip = `${t.dexZone(where)} · ${stage}${note}`;
    }
    return `<li class="cc-qi${cls}" data-qi="${qi}" title="${esc(tip)}"><span class="cc-grip">${ico('grip')}</span><span class="cc-sp">${spr(cxFoe(id), 32, 30, true)}</span>
<span class="cc-qn"><b>${esc(name)}</b>${line}</span><button class="cc-qx" type="button" data-qdel="${qi}" aria-label="${esc(t.aRemove)}">${ico('x')}</button></li>`;
  }
  // The least share of wins a chapter's Mega Raid's best team needs for the queue to go in
  function raidMinHTML() {
    const t = T();
    return `<div class="cc-poprow"><span title="${esc(t.raidMinTip)}">${t.raidMin}</span><span><input class="cc-num cc-pct" type="number" min="5" max="95" step="5" inputmode="numeric" data-raid-min value="${raidMin}" title="${esc(t.raidMinTip)}"><span class="cc-dim">%</span></span></div>`;
  }
  // A stone in the queue: where and when it drops, and when its chapter's Mega Raid comes up, each with the wins still
  // to go for it; the one being had marked
  function stoneRow(e, qi, plan, pick) {
    const t = T(), { id, gem } = e, shiny = !!e.shiny, mine = !!pick && pick.gem === gem && !!pick.shiny === shiny;
    const lines = [], tips = [];
    let active = false;
    const p = spotOf(gem);
    if (!regionOpen(e.reg)) { lines.push(`<small>${esc(regionName(e.reg))}</small>`); tips.push(t.qRegionLocked(regionName(e.reg))); }
    else if (!dropsOn()) { const x = p ? t.qSpotLocked : t.qDropLocked; lines.push(`<small>${esc(x)}</small>`); tips.push(x); }
    else {
      const d = dropOf(gem), spots = plan.idx.get(qKey(e)) || [];
      // The wins (a drop) or tries (a spot) still to go; at a spot, one found waits to be picked up
      const n = d ? dropLeft(gem, shiny) : p ? spotLeft(gem, shiny) : null;
      // Between two tries at a spot, the battles still to start before a run built there tries again
      const gap = p && n ? spotGap(gem) : 0;
      const left = n == null ? '' : d ? t.qDropLeft(num(n)) : n ? t.qTriesLeft(num(n)) : t.qSpotWaits;
      const wins = [left, gap ? t.qSpotGap(num(gap)) : ''].filter(Boolean).map((x) => ` · ${x}`).join('');
      const winsTip = n == null ? '' : ` · ${d ? t.qDropTip(num(n), d.fam.map((f) => rawName(f)).join(lang === 'zh' ? '或' : ' or ')) : n ? t.qTriesTip(num(n), num(+NS.Mega?.SPOT_GAP || 0)) : t.qSpotWaitsTip(tr(spotStep(p)))}`;
      const rate = (sp) => (d ? rateText(sp) : '');
      if (p && !spots.length && spotWaiting(gem) === undefined && !spotTeamOk(p)) {
        // No run there tries until the team holds what the spot lists
        const need = t.qSpotTeam(tr(spotStep(p)), p.team.map((x) => rawName(x)).join(lang === 'zh' ? '、' : ' and '));
        lines.push(`<small class="cc-wrap">${esc(need + wins)}</small>`); tips.push(need + winsTip);
      } else if ((d || p) && spots.length) {
        const on = spots.filter((r) => r.on).sort((a, b) => spotRate(b) - spotRate(a));
        if (mine && !pick.raid) {
          const sp = spots.find((r) => r.ch === pick.ch), where = sp ? spotWhere(sp) : placeName(pick.ch);
          lines.push(`<small class="cc-wrap cc-hunt">${ico('play')}${esc(where + wins)}</small>`); tips.push(t.qFarmActive(where) + rate(sp) + winsTip); active = true;
        } else if (on.length) {
          const where = spotWhere(on[0]);
          lines.push(`<small class="cc-wrap cc-ok">${esc(where + wins)}</small>`); tips.push((d ? t.qFarmNow : t.qTryNow)(where) + rate(on[0]) + winsTip);
        } else {
          const next = entryNext(e, spots), sp = next?.spot || spots[0], where = spotWhere(sp), at = next ? fmtAt(next.at) : '', need = offNeed(sp);
          lines.push(`<small class="cc-wrap">${condIcons(sp.when)}${esc(where)}${at ? ` · ${esc(at)}` : ''}${esc(wins)}</small>`);
          tips.push((next ? t.qNeedAt(need, where, at) : `${t.qNeed(need, where)} · ${t.qNotSoon}`) + winsTip);
        }
      }
      const r = raidOf(gem), st = r && raidGives(gem, shiny) ? raidState(gem) : null;
      if (st) {
        const n = raidLeft(gem, shiny), wins = n != null ? ` · ${t.qDropLeft(num(n))}` : '', skip = raidSkipped(gem);
        const here = (mine && !!pick.raid) || (zoneRun?.raid === gem && ownZone(ADV()));
        const text = `${t.raidShort} · ${raidWhen(st, here, skip)}${wins}`;
        lines.push(`<small class="cc-wrap${here ? ' cc-hunt' : st.k === 'now' && !skip ? ' cc-ok' : ''}">${here ? ico('play') : ''}${r.when ? condIcons([r.when]) : ''}${esc(text)}</small>`);
        tips.push(`${raidWhere(r, st)} · ${text}`);
        active ||= here;
      }
      if (!lines.length) { lines.push('<small>—</small>'); tips.push(t.qNowhere); }
    }
    return `<li class="cc-qi${active ? ' cc-active' : ''}" data-qi="${qi}" title="${esc(tips.join('\n'))}"><span class="cc-grip">${ico('grip')}</span><span class="cc-sp cc-gemsp">${spr(id, 32, 30, shiny)}<img class="cc-gem" src="${esc(itemSrc(gem))}" alt=""></span>
<span class="cc-qn"><b>${esc(qName(e))}</b>${lines.join('')}</span><button class="cc-qx" type="button" data-qdel="${qi}" aria-label="${esc(t.aRemove)}">${ico('x')}</button></li>`;
  }
  const raidWhere = (r, st) => [Number.isInteger(st.ch) && st.ch >= 0 ? placeName(st.ch) : '', tr(r.at?.[0] || r.chapter || ''), r.when ? cond(r.when).name : ''].filter(Boolean).join(' · ');
  // The roaming legendaries still free: where each is, and a button that adds it to the queue, which hunts it. When
  // every one is between places, the card says so once in its label instead of under each row
  function roamCard() {
    const t = T(), all = roamList(), list = all.filter((r) => !r.caught);
    const label = (meta = '') => `<div class="cc-label"><span>${t.secRoam}</span>${meta ? `<span class="cc-meta">${esc(meta)}</span>` : ''}${helpBtn('roam')}</div>`;
    if (!list.length) return `<div class="cc-sec">${label()}<div class="cc-empty">${all.length ? t.roamAllCaught : t.roamNone}</div></div>`;
    const now = gameNow();
    const hunting = qauto && !stoneDue() ? queuePlan().pick?.id : null;
    const lines = list.map((r) => (!r.at || r.at.until <= now || !Number.isInteger(r.at.ch) ? null
      : t.roamAt(placeName(r.at.ch), Math.max(1, Math.ceil((r.at.until - now) / 60000)))));
    const allMoving = lines.every((l) => l == null);
    const rows = list.map((r, i) => {
      const active = hunting === r.id, line = allMoving ? '' : lines[i] ?? t.roamMoving;
      const sub = line || active ? `<small${active ? ' class="cc-hunt"' : ''}>${active ? ico('play') : ''}${esc(line)}</small>` : '';
      return `<li class="cc-qi cc-ri${active ? ' cc-active' : ''}"><span class="cc-sp">${spr(r.id, 32, 30)}</span><span class="cc-qn"><b>${nameOf(r.id)}</b>${sub}</span>${queueBtn(r.id)}</li>`;
    }).join('');
    return `<div class="cc-sec">${label(allMoving ? t.roamMoving : '')}<ol class="cc-q">${rows}</ol></div>`;
  }

  function dexControls() {
    const t = T(), regions = (NS?.STORY?.REGIONS || []).filter((r) => Array.isArray(r.dex)), scopes = ['national', 'current', 'open', ...regions.map((r) => r.key)];
    if (!scopes.includes(dexScope)) dexScope = 'national';
    if (!scopes.includes(stoneScope)) stoneScope = 'national';
    const scopeList = [['national', t.dexNational], ['current', t.dexCurrent], ['open', t.dexOpen],
      ...regions.map((r) => [r.key, regionName(r.key) + (ADV() && regionOpen(r.key) ? '' : ` · ${t.dexLocked}`)])];
    setOptions(panel.querySelector('[data-dex-scope]'), scopeList, dexScope, t.dexScope);
    setOptions(panel.querySelector('[data-dex-filter]'), [['all', t.dexAll], ['missing', t.dexMissing], ['owned', t.dexHeld], ['lost', t.dexLost], ['never', t.dexNever]], dexFilter, t.dexFilter);
    const q = panel.querySelector('[data-dex-q]'), forms = panel.querySelector('[data-dex-forms]');
    q.placeholder = t.dexSearch;
    if (document.activeElement !== q && q.value !== dexQuery) q.value = dexQuery;
    forms.checked = dexForms;
    forms.parentElement.title = t.dexFormsTip;
    // The Mega Stones' bar, laid out as the Pokémon's: a search, then in the fold the kind of stone and the way, then
    // region and status (of that kind)
    setOptions(panel.querySelector('[data-stone-scope]'), scopeList, stoneScope, t.dexScope);
    stoneFilter = oneOf(stoneFilter, ['all', 'missing', 'got', 'use'], 'all');
    setOptions(panel.querySelector('[data-stone-filter]'), [['all', t.dexAll], ['missing', t.stoneMissing], ['got', t.stoneGot], ['use', t.stoneUnused]], stoneFilter, t.dexFilter);
    setOptions(panel.querySelector('[data-stone-way]'), [['all', t.stoneWays.all], ...STONE_CATS.map(([k]) => [k, t.stoneWays[k]])], stoneWay, t.stoneWay);
    const sq = panel.querySelector('[data-stone-q]');
    sq.placeholder = t.dexSearch;
    if (document.activeElement !== sq && sq.value !== stoneQuery) sq.value = stoneQuery;
    panel.querySelectorAll('[data-stonekind]').forEach((b) => {
      const on = b.dataset.stonekind === stoneKind;
      b.classList.toggle('cc-sel', on); b.setAttribute('aria-pressed', on);
      b.lastElementChild.textContent = t.stoneKind[b.dataset.stonekind];
    });
    panel.querySelectorAll('[data-dexview]').forEach((b) => b.classList.toggle('cc-sel', b.dataset.dexview === dexView));
    // One row each view: the search (and Forms), then Filter, which names how many filters are set and opens the rest
    // under the row
    const stones = dexView === 'stones', open = store.get('dexFiltersOpen', false) === true;
    const set = stones ? [stoneKind !== 'normal', stoneWay !== 'all', stoneScope !== 'national', stoneFilter !== 'all'] : [dexScope !== 'national', dexFilter !== 'all'];
    const count = set.filter(Boolean).length;
    panel.querySelectorAll('.cc-dextop .cc-dexbar').forEach((el) => {
      el.hidden = el.hasAttribute('data-stonebar') !== stones || (el.hasAttribute('data-dexfold') && !open);
    });
    panel.querySelectorAll('[data-dex-fold]').forEach((b) => {
      b.setAttribute('aria-expanded', open); b.classList.toggle('cc-on', count > 0);
      b.lastElementChild.textContent = count ? `${t.dexFilters} ${count}` : t.dexFilters;
    });
  }
  function setOptions(el, list, value, label) {
    const html = list.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
    if (el.innerHTML !== html) el.innerHTML = html;
    el.value = value;
    el.setAttribute('aria-label', label);
  }
  const spotText = (s) => spotWhere(s) + (s.on ? '' : ` · ${s.req ? reqText(s.req) : offNeed(s) || T().dexWait}`) + rateText(s);
  // A row's source in one line: the lower form to evolve, its roaming or legend zone state, its best spot or another method
  function dexSourceText(r) {
    const t = T();
    if (r.plan) return t.dexVia(rawName(r.plan.from), evolveHow(r.plan.steps), r.held != null ? rawName(r.held) : '');
    if (r.roamerCaught) return t.dexRoamDone;
    if (r.zone) return `${t.dexZone(zoneName(r.zone.zone))} · ${zoneStateText(r.zone, r.id)}`;
    if (r.spot) return spotText(r.spot);
    if (r.huntable) return t.roamMoving;
    return howText(howOf(r.id));
  }
  // Every source of an opened row: its lower form, roaming or zone line, each spot of every opened region by rate, then
  // each other method. A Mega or a pattern of another part of the world has no spot.
  function dexMore(r) {
    const lines = [], roam = isRoamer(r.id);
    if (r.plan || r.roamerCaught || r.zone || roam) lines.push(dexSourceText(r));
    if (!roam && !noHunt(r.id)) {
      const spots = [];
      for (const { key } of NS.STORY.REGIONS || []) if (key && regionOpen(key)) spots.push(...(spotIndex(key).get(r.id) || []));
      lines.push(...spots.sort((a, b) => spotRate(b) - spotRate(a) || shownRate(b) - shownRate(a)).map(spotText));
    }
    lines.push(...howOf(r.id).map((h) => howText([h])));
    return lines.length ? [...new Set(lines)] : [T().dexNoRoute];
  }
  // The game's own Pokédex card, stepping through the rows listed here; it only shows
  function openDexCard(id) {
    const list = dexList().map((r) => r.id);
    Promise.resolve().then(() => NS.Screens?.pokedex?.openCard?.(id, list.includes(id) ? list : [id])).catch(() => {});
  }
  const DEX_PAGE = 30;
  function dexRowHTML(r) {
    const t = T(), open = dexOpen === r.id;
    const add = queueBtn(r.id, r);
    const more = open ? `<div class="cc-dexmore">${dexMore(r).map((s) => `<span>${esc(s)}</span>`).join('')}<button class="cc-link" type="button" data-dex-card="${r.id}">${ico('open')}${t.dexCard}</button></div>` : '';
    const pill = { apart: t.dexApart, form: t.dexOtherForm, lost: t.dexLost }[r.status];
    const mark = r.owned ? `<span class="cc-own" title="${esc(t.dexHeld)}">${ico('ball')}</span>` : pill ? ` <span class="cc-pill">${pill}</span>` : '';
    return `<li class="cc-qi cc-ri cc-dexrow${open ? ' cc-open' : ''}" data-dex-id="${r.id}" tabindex="0" aria-expanded="${open}"><span class="cc-sp">${spr(r.id, 32, 30)}</span><span class="cc-qn"><b><span class="cc-no">#${dexBase(r.mon)}</span>${nameOf(r.mon.id)}${mark}</b><small>${esc(dexSourceText(r))}</small></span>${add}${more}</li>`;
  }
  function dexHTML() {
    const t = T(), rows = dexList(), pages = Math.max(1, Math.ceil(rows.length / DEX_PAGE));
    dexPage = Math.min(dexPage, pages - 1);
    const page = rows.slice(dexPage * DEX_PAGE, (dexPage + 1) * DEX_PAGE);
    // Sources take a lookup each, so only this page's rows get theirs
    for (const r of page) Object.assign(r, dexSource(r.id, r.owned));
    // As the game counts them, its species only, never a form on its own: registered in any form but a Mega, as its
    // sidebar does, and held now, as its Pokédex does
    const scope = dexSpecies(), species = dexForms ? scope.filter((m) => dexBase(m) === m.id) : scope;
    const reg = species.filter((m) => dexAnyOf(m.id)).length, held = species.filter((m) => dexStateOf(m.id) === 'caught').length;
    // Registered and held now are one figure when they match
    const same = held === reg, pct = species.length ? reg / species.length * 100 : 0;
    const meta = [!same && t.dexHeldN(num(held)), rows.length !== scope.length && t.dexListed(num(rows.length))].filter(Boolean).join(' · ');
    const pager = pagerHTML(dexPage, pages, 'data-dex-page');
    return `<div class="cc-sec cc-dexsum"><div class="cc-label"><span>${same ? t.dexRegHeld : t.dexReg}<b class="cc-count">${num(reg)}<small>/${num(species.length)}</small></b></span>${meta ? `<span class="cc-meta">${meta}</span>` : ''}${helpBtn('dex')}</div><div class="cc-prog"><i style="width:${pct.toFixed(1)}%"></i></div></div>
<div class="cc-sec"><ol class="cc-q">${page.map(dexRowHTML).join('')}</ol>${rows.length ? '' : `<div class="cc-empty">${t.dexNone}</div>`}${pager}</div>`;
  }
  // Back and forth through a list's pages, the buttons carrying the step in attr
  const pagerHTML = (at, pages, attr) => (pages > 1 ? `<div class="cc-pages"><button class="cc-radd" type="button" ${attr}="-1"${at ? '' : ' disabled'} aria-label="${T().dexPrev}">${ico('left')}</button><span>${T().dexPage(at + 1, pages)}</span><button class="cc-radd" type="button" ${attr}="1"${at < pages - 1 ? '' : ' disabled'} aria-label="${T().dexNext}">${ico('right')}</button></div>` : '');
  // Every Mega Stone the game has (MEGA_GEMS) of the scope's regions (its Pokémon's, by Pokédex number), in its Pokémon's
  // order, found or not (gemSum, the shiny one apart), with the ways kalosHow reads for its Mega: the one to go for first
  // under the name, all of them in an opened row. The normal stones or the shiny ones (stoneKind) are listed, each kind
  // with its own count, status, mark and button. As in the Pokédex, the count is the scope's and the status, the kind
  // of way (STONE_CATS) and the search narrow the list; a stone is under each kind it has a way of, with that way under
  // its name. STONE_PAGE at a time. A stone not found yet that the queue can go for (stoneCan) can be added to it. One
  // found and still in the bag (Unused) says who takes it (stoneUse), with a button for the Pokémon to catch.
  const STONE_CATS = [['drop', ['megaDrop']], ['spot', ['megaSpot']], ['raid', ['megaRaid']], ['story', ['megaStory']],
    ['under', ['megaUnder', 'megaRank']], ['tower', ['megaTower']], ['nurse', ['megaNurse', 'megaHatch']], ['push', ['megaPush']]];
  const STONE_WAYS = new Set(STONE_CATS.flatMap(([, ks]) => ks)), STONE_PAGE = 15;
  function stoneScopeList() {
    const rec = NS.Game.S?.mega || {}, kinds = stoneWay === 'all' ? STONE_WAYS : new Set(STONE_CATS.find(([k]) => k === stoneWay)?.[1] || []);
    const ranges = stoneScope === 'national' ? null : dexRegions(stoneScope).map((r) => r.dex);
    const no = (id) => { let b = id; try { b = NS.FORMS?.baseOf?.(id) ?? id; } catch {} return NS.Game.DEX?.[b]?.num ?? b; };
    return (NS.MEGA_GEMS || []).filter((g) => typeof g?.key === 'string' && Number.isInteger(g.mega))
      .map((g) => ({ key: g.key, mega: g.mega, no: no(g.mega) }))
      .filter((s) => !ranges || ranges.some(([a, b]) => s.no >= a && s.no <= b))
      .map((s) => { const all = howOf(s.mega), ways = all.filter((h) => STONE_WAYS.has(h.k)); return { ...s, got: gemSum(rec.g?.[s.key]) > 0, shiny: gemSum(rec.s?.[s.key]) > 0, ready: gemReady(rec.g?.[s.key]) > 0, readyS: gemReady(rec.s?.[s.key]) > 0, all, ways, first: ways.find((h) => kinds.has(h.k)) || null }; })
      .sort((a, b) => a.no - b.no || a.mega - b.mega);
  }
  // A number finds the stones of that Pokédex number; other text searches the stone's name and its Pokémon's in the
  // panel's language, the game's and the keys, as the Pokédex search does
  function stoneMatch(s) {
    const q = stoneQuery.trim().replace(/^#/, '');
    if (!q) return true;
    if (/^\d+$/.test(q)) return +q === s.no;
    const f = fold(q), names = [s.key, itemName(s.key), tr(itemName(s.key))];
    try { names.push(rawName(s.mega), rawName(NS.FORMS?.baseOf?.(s.mega) ?? s.mega)); } catch {}
    return names.some((x) => x && fold(x).includes(f));
  }
  const stoneHave = (s) => (stoneKind === 'shiny' ? s.shiny : s.got);
  const stoneKeep = (s) => (stoneWay === 'all' || !!s.first) && stoneMatch(s)
    && (stoneFilter === 'missing' ? !stoneHave(s) : stoneFilter === 'got' ? stoneHave(s) : stoneFilter === 'use' ? (stoneKind === 'shiny' ? s.readyS : s.ready) : true);
  const stoneList = () => stoneScopeList().filter(stoneKeep);
  function stoneRowHTML(s) {
    const t = T(), open = stoneOpen === s.key, name = tr(itemName(s.key)), shiny = stoneKind === 'shiny', have = stoneHave(s);
    // The row shows the stone's name, so a line does not start with it again. Story stones are only ever the normal ones.
    const text = (h) => {
      const x = howText([shiny && h.k === 'megaStory' ? { ...h, normalOnly: true } : h]);
      if (!x.startsWith(`${name} · `)) return x;
      const y = x.slice(name.length + 3);
      return y.charAt(0).toUpperCase() + y.slice(1);
    };
    const ways = s.ways.map(text), use = s.all.find((h) => h.k === 'mega');
    // Found, in either view, takes the ball the Pokédex marks a Pokémon held with: a spark reads as the stone's colour
    const mark = have ? `<span class="cc-own" title="${esc(shiny ? t.stoneShiny : t.stoneGot)}">${ico('ball')}</span>` : '';
    // Not found yet and one the queue can go for: in it, or a button that adds it
    const queued = !have && stoneQueued(s.key, shiny), can = queued || (!have && stoneCan(s.key, shiny));
    const add = can ? `<button type="button" class="cc-radd cc-qadd${queued ? ' cc-in' : ''}" data-stone-add="${esc(s.key)}" data-stone-shiny="${shiny ? 1 : 0}" aria-pressed="${queued}"${queued ? ` title="${esc(t.aRemove)}"` : ''}>${ico(queued ? 'check' : 'plus')}${queued ? t.dexIn : t.dexAdd}</button>` : '';
    // Not found yet: a line of its own with the wins or tries still to go for the kind shown, in its chapter's Mega Raid
    // (with when that comes up), where wild Pokémon drop it and at its item spot; it stays when the row is opened
    const raidN = have ? null : raidLeft(s.key, shiny), dropN = have ? null : dropLeft(s.key, shiny), spotN = have ? null : spotLeft(s.key, shiny), wins = [];
    if (raidN != null) wins.push(t.raidAt(t.winsLeftK(t.stoneWays.raid, num(raidN)), raidWhen(raidState(s.key), zoneRun?.raid === s.key && ownZone(ADV()), raidSkipped(s.key))));
    if (dropN != null) wins.push(t.winsLeftK(t.stoneWays.drop, num(dropN)));
    if (spotN) wins.push(t.triesLeftK(t.stoneWays.spot, num(spotN)));
    // Found and still in the bag: who takes it, and for the Pokémon to catch, the button that queues it or targets its
    // shiny
    const u = have ? stoneUse(s.key, shiny) : null;
    let usage = '', catchBtn = '';
    if (u?.k === 'ok') usage = t.stoneCan(rawName(u.mon.id), +u.mon.level || 1);
    else if (u?.k === 'held') usage = t.stoneHeldMega(rawName(u.mega));
    else if (u?.k === 'away') usage = t.stoneAway[u.where](rawName(u.mon.id));
    else if (u?.k === 'need') {
      usage = t.stoneNeed(rawName(u.base), shiny);
      // The Pokémon to catch for it: the queue button, or for a shiny stone the button that targets its shiny
      if (!shiny) catchBtn = queueBtn(u.base, u);
      else if (u.pick != null) catchBtn = `<button class="cc-radd${u.picked ? ' cc-in' : ''}" type="button" data-stone-catch="${esc(s.key)}" data-stone-shiny="1"${u.picked ? ' disabled' : ''}>${ico(u.picked ? 'check' : 'plus')}<span>${u.picked ? t.stonePicked : t.stonePick}</span></button>`;
    }
    const more = open ? `<div class="cc-dexmore">${[...(ways.length ? ways : [t.stoneNoWay]), ...(use ? [howText([use])] : [])].map((x) => `<span>${esc(x)}</span>`).join('')}</div>` : '';
    return `<li class="cc-qi cc-ri cc-dexrow${open ? ' cc-open' : ''}" data-stone="${esc(s.key)}" tabindex="0" aria-expanded="${open}"><span class="cc-sp cc-gemsp">${spr(s.mega, 32, 30, shiny)}<img class="cc-gem" src="${esc(itemSrc(s.key))}" alt=""></span><span class="cc-qn"><b>${esc(name)}${mark}</b><small>${esc(s.first ? text(s.first) : ways[0] || t.stoneNoWay)}</small>${wins.length ? `<small class="cc-wrap cc-wins">${esc(wins.join(' · '))}</small>` : ''}${usage ? `<small class="cc-wrap">${esc(usage)}</small>` : ''}</span>${add || catchBtn}${more}</li>`;
  }
  function stoneHTML() {
    const t = T();
    if (!(NS.MEGA_GEMS || []).length) return `<div class="cc-sec cc-empty">${t.unknown}</div>`;
    const scope = stoneScopeList(), list = scope.filter(stoneKeep), pages = Math.max(1, Math.ceil(list.length / STONE_PAGE));
    stonePage = Math.min(stonePage, pages - 1);
    const got = scope.filter(stoneHave).length, pct = scope.length ? got / scope.length * 100 : 0;
    const meta = list.length !== scope.length ? t.stoneListed(num(list.length)) : '';
    return `<div class="cc-sec cc-dexsum"><div class="cc-label"><span>${stoneKind === 'shiny' ? t.stoneShiny : t.stoneGot}<b class="cc-count">${num(got)}<small>/${num(scope.length)}</small></b></span>${meta ? `<span class="cc-meta">${meta}</span>` : ''}${helpBtn('stones')}</div><div class="cc-prog"><i style="width:${pct.toFixed(1)}%"></i></div></div>
<div class="cc-sec"><ol class="cc-q">${list.slice(stonePage * STONE_PAGE, (stonePage + 1) * STONE_PAGE).map(stoneRowHTML).join('')}</ol>${list.length ? '' : `<div class="cc-empty">${t.stoneNone}</div>`}${pagerHTML(stonePage, pages, 'data-stone-page')}</div>`;
  }

  // The shiny tab: wild shinies, or eggs
  function shinyTabHTML() {
    const t = T();
    const seg = `<div class="cc-seg cc-wide cc-views">${[['wild', t.shinyWild], ['eggs', t.shinyEggs]].map(([k, l]) => `<button type="button" data-shview="${k}"${k === shinyView ? ' class="cc-sel"' : ''}>${l}</button>`).join('')}</div>`;
    return seg + (shinyView === 'eggs' ? eggHTML() : shinyHTML());
  }

  // Whether battle n's shiny, at rate mult, can be caught anywhere in reach (berryCatches), for the shiny list's rows:
  // kept while the run, the clock's minute and the save stay the same, as each look asks again for every row
  let shCatchMemo = { key: '', map: new Map() };
  function shCatches(n, mult) {
    let key = '';
    try { const adv = ADV(); key = `${trainerKey()}|${adv?.chapter}|${adv?.node}|${wildAfterMove()}|${Math.floor(Date.now() / 60000)}`; } catch {}
    if (shCatchMemo.key !== key) shCatchMemo = { key, map: new Map() };
    const k = `${n}|${mult}`;
    if (!shCatchMemo.map.has(k)) {
      let ok = true;
      try { ok = berryCatches(n, mult); } catch {}
      shCatchMemo.map.set(k, ok);
    }
    return shCatchMemo.map.get(k);
  }
  // The next wild shiny: how far away and where on this run; steering and its berries; the targets; the shinies ahead;
  // and what the next one can be wherever steering can still put it. In an event, league, tower or legend zone its
  // battles take no number, and the rest still holds.
  function shinyHTML() {
    const t = T(), adv = ADV();
    try { normShinyPicks(); } catch {}
    let f = null;
    try { f = shinyForecast(); } catch {}
    if (!f || !(f.base > 0)) return `<div class="cc-sec cc-empty">${t.unknown}</div>`;
    const sub = (s, cls = '') => `<div class="cc-sub${cls}">${s}</div>`;
    const hm = (ms) => { const m = Math.max(1, Math.round(ms / 60000)); return t.shHM(Math.floor(m / 60), m % 60); };
    const pace = pacePerHour(), n = f.now;
    // The count names the shiny steering and the lists plan for: with a shiny berry eaten for it, the first battle only
    // the berry makes shiny when that comes first, with the next one that needs no berry under it
    let aim = null;
    try { aim = landNext(); } catch {}
    const bn = aim?.berry ? aim.n : null, hn = bn ?? n, bName = bn != null ? esc(itemName(aim.berry)) : '';
    let head = `<div class="cc-label"><span>${t.shNextLabel}</span>${helpBtn('shNext')}</div>`;
    if (f.live) head += sub(`<b class="cc-warn">${spark()} ${t.shOn} · ${nameOf(f.live.id)}</b>`);
    if (hn == null) head += sub(`<b>${t.shNone(num(SHINY_SCAN))}</b>`);
    else {
      // The figure is how far away (the battle's own number only in its tooltip), with one short line under it: when,
      // and where it falls on this run
      const k = hn - f.w, sh = adv && !special(adv) ? shinyStep(adv) : null;
      const bTip = bn != null ? esc(t.shOnlyBerry(itemName(aim.berry))) : '';
      const bi = bn != null ? `<img class="cc-hb" src="${esc(itemSrc(aim.berry))}" alt="${bTip}" title="${bTip}">` : '';
      head += `<div class="cc-hero"><b class="cc-big" title="${esc(t.shBattle(num(hn)))}">${num(k)}</b><span>${bi}${k ? t.shAhead : t.shNextUp}</span></div>`;
      const where = !sh ? '' : sh.away?.length ? esc(t.shOnlyIn(sh.away.map(regionName))) : sh.i < 0 ? t.shNotRun : t.shStepHere(sh.i + 1, sh.i - Math.max(0, adv.node | 0));
      const eta = pace ? `<span title="${esc(t.shPace(Math.round(pace)))}">${t.shEta(hm(k / pace * HOUR))}</span>` : '';
      const line = [eta, where].filter(Boolean).join(' · ');
      if (line) head += sub(line);
      if (bn != null && n != null) head += sub(t.shPlainNext(num(n - f.w), bName));
    }
    const away1 = f.away.find((x) => x.plain);
    if (away1 && (hn == null || away1.n < hn)) head += sub(esc(t.shAwayFirst(num(away1.n - f.w), away1.away.map(regionName))));
    let have = 0;
    try { have = f.top ? Math.max(0, +NS.Game.itemCount(f.top[0]) || 0) : 0; } catch {}
    const EAT = { lasts: t.shEatLasts, at: t.shEatAt, soon: t.shEatSoon, none: t.shEatNone, failed: t.shEatFailed, nobag: t.shEatNoBag, miss: t.shEatMiss };
    const berry = f.top ? esc(itemName(f.top[0])) : '';
    // The switches: steering as the one switch row; under it, while it is on, two small toggles: picking for you and the
    // shiny berry (which, once on, also runs without steering, so it stays in view while it is on)
    const steerTip = t.shAutoTip(LAND_AHEAD) + '\n' + t.shAutoPickTip(LAND_AHEAD) + (f.top ? '\n' + t.shEatTip(itemName(f.top[0])) : '');
    const steer = tog('shauto', shinyAuto, t.shAuto) + (shinyAuto && catchState ? sub(EAT[catchState.k](esc(itemName(catchState.key)), catchState.n)) : '')
      + (shinyAuto && drawState ? sub(EAT[drawState.k](esc(itemName(drawState.key)), drawState.n)) : '');
    const pill = (act, on, label, tip) => `<button type="button" class="cc-ptog${on ? ' cc-on' : ''}" data-act="${act}" aria-pressed="${on}" title="${esc(tip)}">${on ? ico('check') : ''}${label}</button>`;
    let pills = shinyAuto ? pill('shautopick', shinyAutoPick, t.shAutoPick, t.shAutoPickTip(LAND_AHEAD)) : '', pillSub = '';
    // The list for the region you are in, with the shinies only another opened region gives up to its last row: the first
    // SHINY_LIST of them
    const list = shinyList(f).slice(0, SHINY_LIST);
    let seq = '';
    if (list.length) {
      const tip = (h) => {
        if (!pace) return '';
        const b = berryWhen(h, f, pace);
        return b.covered ? t.shBerryLasts : !b.now ? t.shBerryAt(b.at) : berryMiss(h, f, pace) ? t.shBerryMiss : t.shBerryNow;
      };
      const bIco = (k, label) => `<img class="cc-hb" src="${esc(itemSrc(k))}" alt="${esc(label)}" title="${esc(label)}">`;
      // A row: how far away, with the Pokémon picked for it; the battle's own number in its tooltip. Its action column
      // keeps both slots on every row: the shiny berry it needs, then the pick or that nothing in reach would catch it
      const rows = list.map((h) => {
        const k = h.n - f.w, c = choiceAt(h.n), mult = h.plain || !f.top ? 1 : +f.top[1].mult || 1;
        const more = h.plain ? (pace ? t.shAbout(hm(k / pace * HOUR)) : '') : tip(h);
        const where = h.away?.length ? `<small class="cc-warn">${esc(t.shOnlyIn(h.away.map(regionName)))}</small>` : '';
        const pk = c?.id ? `<span class="cc-picked" title="${esc((c.auto ? t.shPickedAuto : t.shPicked)(rawName(c.id)))}">${spr(c.id, 30, 26, true)}</span>`
          : shCatches(h.n, mult) ? '' : `<span class="cc-nocatch" title="${esc(t.shNoCatchTip)}">${t.shNoCatch}</span>`;
        const bi = h.plain || !f.top ? '' : bIco(f.top[0], t.shOnlyBerry(itemName(f.top[0])));
        return `<li class="cc-qi cc-ri" title="${esc(t.shBattle(num(h.n)))}"><span class="cc-sp">${spark()}</span><span class="cc-qn"><b>${t.shToGo(num(k))}${c?.id ? ` · ${nameOf(c.id)}` : ''}</b>${more ? `<small>${more}</small>` : ''}${where}</span><span class="cc-tail"><span class="cc-tslot">${bi}</span><span class="cc-tslot cc-tpick">${pk}</span></span></li>`;
      }).join('');
      const state = f.active ? bIco(f.active, itemName(f.active)) + t.shBerryOn(esc(itemName(f.active)), Math.ceil(f.left / 60000)) : f.top ? bIco(f.top[0], itemName(f.top[0])) + t.shBerryHave(berry, num(have)) : '';
      // The berry's toggle: its icon and a short label, the full tip and how long the active one still covers as its title
      if (f.top && (shinyAuto || berryAuto)) {
        const lasts = berryAuto && berryState?.k === 'lasts', eatTip = t.shEatTip(itemName(f.top[0])) + (lasts ? '\n' + t.shEatLeft(itemName(f.top[0]), num(berryState.n - f.w)) : '');
        pills += pill('shberry', berryAuto, `<img class="cc-hb" src="${esc(itemSrc(f.top[0]))}" alt="">${t.shEatShort}`, eatTip);
        if (berryAuto && berryState && !lasts) pillSub = sub(EAT[berryState.k](berry, berryState.n));
      }
      seq = `<div class="cc-sec"><div class="cc-label"><span>${t.shSeqLabel}</span>${state ? `<span class="cc-meta">${state}</span>` : ''}${helpBtn('shList')}</div><ol class="cc-q">${rows}</ol></div>`;
    }
    const switches = `<div class="cc-sec"><div class="cc-label"><span>${t.autoLabel}</span>${helpBtn('shSteer', steerTip)}</div>${steer}${pills ? `<div class="cc-ptogs">${pills}</div>` : ''}${pillSub}</div>`;
    const ownedTip = (id) => { const held = shinyFamilyHeld(id); return held == null ? '' : held === id ? t.shOwned : t.shOwnedFam(rawName(held)); };
    const chips = [...shinyPicks].map((id, i) => `<button class="cc-chip" type="button" data-shpick="${id}" title="${esc([rawName(id), ownedTip(id)].filter(Boolean).join(' · '))}">${shinyPicks.size > 1 ? `<b class="cc-chip-n">${i + 1}</b>` : ''}<span class="cc-sp">${spr(id, 22, 20, true)}</span>${nameOf(id)}${ico('x')}</button>`).join('');
    const addChip = `<button class="cc-chip cc-add${shSearchOpen ? ' cc-on' : ''}" type="button" data-shadd aria-expanded="${shSearchOpen}">${ico('plus')}${t.shAdd}</button>`;
    const targets = `<div class="cc-sec"><div class="cc-label"><span>${t.shTargets}</span>${helpBtn('shTargets')}</div><div class="cc-chips">${chips}${addChip}</div></div>`;
    // What a shiny can be wherever steering can still put it, one row per evolution line, to pick from: steering goes
    // for a pick alone with that shiny, and for the targets otherwise. Lines worth catching by default, or all. Above
    // it, the shinies to pick for: the next one, then the others in the list ahead, those only a shiny berry makes shiny
    // while one is in the bag. A pick for one of those has steering eat a berry for it.
    let where = '', ln = null;
    try { normChoice(); ln = landNext(); } catch {}
    if (ln) {
      const bm = f.top ? +f.top[1].mult || 1 : 1, more = new Map();
      for (const h of [...f.ahead, ...f.away]) if (h.plain || have > 0) more.set(h.n, h.plain ? { n: h.n, mult: 1, berry: null } : { n: h.n, mult: bm, berry: f.top[0] });
      const turns = [ln, ...[...more.values()].filter((x) => x.n > ln.n).sort((a, b) => a.n - b.n)].slice(0, SHINY_LIST);
      const sel = turns.find((x) => x.n === shinyOptN) || turns[0];
      const wn = sel.n, chosen = choiceFor(wn), d = wn - wildAfterMove();
      let r = { rows: [], opts: [], ahead: [], worth: 0, all: 0, pick: null, failed: true };
      try { r = shinyRows(wn, sel.mult, shinyOptAll, true); } catch {}
      const pages = Math.ceil(r.rows.length / SHINY_REC);
      shinyOptPage = Math.max(0, Math.min(shinyOptPage, pages - 1));
      const pageRows = r.rows.slice(shinyOptPage * SHINY_REC, (shinyOptPage + 1) * SHINY_REC);
      // A row: the name and chance, then the region whose Shiny Pokédex it counts in, the guide rank, the draw berries it
      // needs, the capture berry and an owned shiny as marks before where and when; one this battle gives only later
      // starts with what differs then (time of day, weather, tide) and when. The full place, route included, is its title.
      // A draw berry steering does not eat says when to eat one for this battle.
      const cueName = (k) => (k === 'clear' ? t.shClear : cond(k).name), eatAt = eatSpan(pace);
      const eatWhen = wn - f.w <= eatAt ? t.shBerryNow : t.shBerryAt(wn - eatAt);
      // Each row's region tag (shinyDexOf): gold while that Shiny Pokédex lacks the species, its count and how many more
      // raise the bonus a step in the title; grey once it has it, and for one counting in none
      const sdx = shinyDexBy();
      const dexTag = (id) => {
        const x = shinyDexOf(id, sdx);
        if (!x) return '';
        const reg = regionName(x.key), tip = !x.d ? t.shDexNone(reg) : x.got ? t.shDexHave(reg, x.d.n, x.d.all) : t.shDexNew(reg, x.d.n, x.d.all, x.d.need);
        return `<span class="cc-sdx${x.d && !x.got ? ' cc-new' : ''}" title="${esc(tip)}">${esc(reg)}</span>`;
      };
      const rows = pageRows.map((o) => {
        const on = o.base === r.pick, label = on ? t.shUnchoose : t.shChoose;
        // Line two wraps only between its parts, never inside "battles 1–3"
        const nw = (s) => `<span class="cc-nw">${s}</span>`;
        const when = o.stay != null ? t.shThisRun(o.stay + 1) : t.shFresh(o.from + 1, o.to + 1);
        const span = o.at ? (o.until ? t.shLaterSpan(fmtAt(o.at), fmtAt(o.until, o.at)) : t.shLaterFrom(fmtAt(o.at))) : '';
        const cue = o.at ? `${o.keys.map((k) => (k === 'clear' ? condIcon(k, t.shClear, '🌤️') : condIcons([k]))).join('')}${nw(span)} · ` : '';
        const place = o.stay != null ? nw(when) : `${nw(esc(placeName(o.ch)))} · ${nw(when)}${!o.at && d >= o.from && d <= o.to ? ` · ${nw(`<span class="cc-okc">${t.shFreshNow}</span>`)}` : ''}`;
        const full = (o.at ? `${[...o.keys.map(cueName), span].join(' · ')} · ` : '') + (o.stay != null ? when : `${placeName(o.ch)} · ${tr(o.step.name || '')} · ${when}`);
        const to = o.rec && lineDepth(o.rec.target) > lineDepth(o.id) ? rawName(o.rec.target) : '';
        const rank = o.rec ? `<span class="cc-rk" title="${esc(t.shOptRec(o.rec.rank, to))}">${ico('medal')}${o.rec.rank}</span>`
          : o.rare ? `<span class="cc-rk cc-rare" title="${esc(t.shOptRareTip(!shinyHeld(o.id)))}">${t.shOptRare}</span>` : '';
        // One the wild rarely gives, with its best share on hover, and a special form, with the species it is a form of
        const scarce = o.scarce != null ? `<span class="cc-rk cc-scarce" title="${esc(t.shOptScarceTip(o.scarce > 0 ? pctText(o.scarce / 100) : ''))}">${t.shOptScarce}</span>` : '';
        const form = o.form != null ? `<span class="cc-rk cc-form" title="${esc(t.shOptFormTip(rawName(o.form)))}">${t.shOptForm}</span>` : '';
        // One that Mega Evolves, as it is or once evolved: the game's Mega symbol, which Megas in its title
        const mega = o.mega ? `<img class="cc-bi cc-mega" src="${esc(GAME_PX.mega)}" width="16" height="16" alt="" title="${esc(megaTip(o))}">` : '';
        const draws = (o.draws || []).map((k) => {
          const auto = shinyAuto && heldCount(k, o.ch != null ? regionOfCh(o.ch) : null) > 0, b = itemName(k);
          return `<img class="cc-bi${auto ? '' : ' cc-need'}" src="${esc(itemSrc(k))}" width="16" height="16" alt="" title="${esc(auto ? (on ? t.shCatchEat(b) : t.shDrawEat(b)) : `${t.shCatchBerry(b)} · ${eatWhen}`)}">`;
        }).join('');
        const bn = o.berry ? itemName(o.berry) : '', btip = o.eat ? (on ? t.shCatchEat(bn) : t.shDrawEat(bn)) : o.lack ? t.shCatchLack(bn) : t.shCatchBerry(bn);
        const berry = o.ok ? '' : `<img class="cc-bi${o.eat ? '' : ' cc-need'}" src="${esc(itemSrc(o.berry))}" width="16" height="16" alt="" title="${esc(btip)}">`;
        // A shiny held of it, or of its family (which evolves or breeds into it), marked plainly
        const ot = ownedTip(o.id), owned = ot ? `<span class="cc-shown" title="${esc(ot)}">${spark()}${t.shHave}</span>` : '';
        return `<li class="cc-qi cc-ri${on ? ' cc-chosen' : ''}"><span class="cc-sp">${spr(o.id, 32, 28, true)}</span><span class="cc-qn"><b class="cc-oname"><span class="cc-nm">${nameOf(o.id)}</span>${o.target != null ? `<span class="cc-chip-n">${o.target + 1}</span>` : ''}<span class="cc-dim" title="${esc(t.shOptShareTip(rawName(o.id)))}">${t.shOptShare(pctText(o.p))}</span></b><small class="cc-wrap" title="${esc(full)}">${dexTag(o.id)}${rank}${scarce}${form}${mega}${draws}${berry}${owned}${cue}${place}${o.places > 1 ? ` · ${nw(t.shMorePlaces(o.places - 1))}` : ''}</small></span><button class="cc-radd cc-pick${on ? ' cc-in' : ''}" type="button" data-shchoose="${on ? chosen : o.id}" data-shn="${wn}"${!on && o.draws ? ` data-shdraw="${esc(o.draws.join(','))}"` : ''} title="${label}">${ico(on ? 'x' : 'check')}<span>${label}</span></button></li>`;
      }).join('');
      const pager = pages > 1 ? `<div class="cc-pages"><button class="cc-radd" type="button" data-shopt-page="-1"${shinyOptPage ? '' : ' disabled'} aria-label="${t.dexPrev}">${ico('left')}</button><span>${t.dexPage(shinyOptPage + 1, pages)}</span><button class="cc-radd" type="button" data-shopt-page="1"${shinyOptPage < pages - 1 ? '' : ' disabled'} aria-label="${t.dexNext}">${ico('right')}</button></div>` : '';
      // Why this battle cannot land a species anywhere in reach: only at another time of day, weather or tide, a place
      // gives it too late or not to the one ball, or shinyMiss says why; null when it can
      const missOf = (id) => {
        const o = r.opts.find((x) => x.id === id);
        if (o?.reach && (o.ok || o.berry)) return null;
        if (r.ahead.some((x) => x.id === id)) return 'later';
        if (o) return o.reach ? 'ball' : 'late';
        try { return shinyMiss(id, wn, sel.mult); } catch { return 'none'; }
      };
      // A pick this battle cannot catch now is marked, with why. It is judged again on every look and counts again once
      // it can be caught; meanwhile steering goes for the targets.
      const dead = chosen != null ? missOf(chosen) : null;
      // Each target this battle cannot be anywhere in reach, by why, so steering cannot land it this time
      const why = new Map();
      if (chosen == null || dead) {
        for (const id of shinyPicks) {
          const k = missOf(id);
          if (k) why.set(k, [...(why.get(k) || []), rawName(id)]);
        }
      }
      const MISS = { draw: t.shMissDraw, rate: t.shMissRate, roam: t.shMissRoam, none: t.shMissNone, ball: t.shMissBall, late: t.shMissLate, later: t.shMissLater };
      const missLine = [...why].map(([k, names]) => `<div class="cc-missline">${esc(MISS[k](names))}</div>`).join('');
      // The pick shows as its row; a line names it, to cancel, while that row is on another page or not listed
      const offPage = chosen != null && !pageRows.some((o) => o.base === r.pick);
      // A pick of yours can be held (holdFor): its switch, and once on, where battles pass (Stay put, or a region and
      // then its chapter) and the League waited in, as the Battles page's region buttons
      const own = choiceAt(wn), leagues = own?.id && !own.auto ? leaguesOpen() : [], held = leagues.length > 0 && !!own.hold;
      const deadTip = held && dead === 'later' && pickLater(wn, sel.mult) ? t.shPickParkTip(LAND_AHEAD, leagueName(holdLeague()[0])) : t.shPickDeadTip;
      let holdUi = leagues.length ? tog('shhold', held, t.shHold, t.shHoldTip(LAND_AHEAD), ` data-shn="${wn}"`) : '';
      if (held) {
        const idleSeg = (attr, items, on) => `<div class="cc-seg cc-wide cc-turns">${items.map(([k, label]) => `<button type="button" ${attr}="${esc(String(k))}"${k === on ? ' class="cc-sel"' : ''}>${esc(label)}</button>`).join('')}</div>`;
        const wild = wildChapters(), wsel = holdWild(), wreg = wsel == null ? '' : regionOfCh(wsel), lsel = (leagues.find((L) => L[0] === idleLeague) || leagues[0])[0];
        holdUi += `<div class="cc-idle"><span>${t.shIdleWild}</span>${idleSeg('data-idle-reg', [['', t.shIdleStay], ...[...new Set(wild.map(regionOfCh))].map((k) => [k, regionName(k)])], wreg)}`
          + (wsel == null ? '' : idleSeg('data-idle-wild', wild.filter((ch) => regionOfCh(ch) === wreg).map((ch) => [ch, chapterName(ch)]), wsel))
          + `<span>${t.shIdleLeague}</span>${idleSeg('data-idle-league', leagues.map((L) => [L[0], regionName(regionOfCh(L[0]))]), lsel)}</div>`;
      }
      const pick = (offPage ? sub(`${esc((choiceAt(wn)?.auto ? t.shPickedAuto : t.shPicked)(rawName(chosen)))}${dead ? ` · <b class="cc-warn">${dead === 'later' ? t.shPickWait : t.shPickDead}</b>` : ''} <button class="cc-link" type="button" data-shchoose="${chosen}" data-shn="${wn}">${t.shUnchoose}</button>`) : '')
        + (dead ? `<div class="cc-missline">${esc(MISS[dead]([rawName(chosen)]))}</div>${sub(esc(deadTip))}` : '')
        + holdUi
        + (chosen != null && !shinyAuto ? sub(esc(t.shChoiceOff), ' cc-warn') : '');
      const awayAt = shinyElsewhere(wn, sel.mult);
      // The title in a few words: whether anything can be caught, the berry it needs as the game's icon, and where else
      const bTip = sel.berry ? esc(t.shOnlyBerry(itemName(sel.berry))) : '';
      const label = (r.all ? t.shCanBe : t.shCanBeNone) + (sel.berry ? ` <img class="cc-hb" src="${esc(itemSrc(sel.berry))}" alt="${bTip}" title="${bTip}">` : '') + (awayAt ? esc(t.shWhenAway(awayAt.map(regionName))) : '');
      // Each battle to choose by how far it is; its own number and its needs in its tooltip
      const turnTip = (x) => { const a = shinyElsewhere(x.n, x.mult); return [t.shBattle(num(x.n)), x.berry ? t.shOnlyBerry(itemName(x.berry)) : '', a ? t.shOnlyIn(a.map(regionName)) : ''].filter(Boolean).join(' · '); };
      // Two to a row, each the same: how far, left, then the berry it needs and a pick's check in slots kept when empty,
      // so each column lines up
      const turnSeg = turns.length > 1 ? `<div class="cc-seg cc-wide cc-turns cc-grid2">${turns.map((x) => `<button type="button" data-shopt-n="${x.n}"${x === sel ? ' class="cc-sel"' : ''} title="${esc(turnTip(x))}"><span class="cc-tl">${t.shToGo(num(x.n - f.w))}</span><span class="cc-ts">${x.berry ? `<img src="${esc(itemSrc(x.berry))}" width="14" height="14" alt="">` : ''}</span><span class="cc-ts">${choiceFor(x.n) ? ico('check') : ''}</span></button>`).join('')}</div>` : '';
      const seg = r.all ? `<div class="cc-seg cc-wide">${[[false, t.shOptWorth(r.worth)], [true, t.shOptAll(r.all)]].map(([v, l]) => `<button type="button" data-shopt-view="${v ? 'all' : 'worth'}"${v === shinyOptAll ? ' class="cc-sel"' : ''}>${l}</button>`).join('')}</div>` : '';
      // Nothing to list says why, pointing to the other battles above when there are any
      const none = r.all || r.failed ? '' : `<div class="cc-empty">${esc(t.shNoneWhy(shinyNoneWhy(r)))}</div>`;
      const opts = r.rows.length ? `<ol class="cc-q">${rows}</ol>${pager}` : r.all ? `<div class="cc-empty">${t.shOptNoWorth(r.all)}</div>` : none;
      where = `<div class="cc-sec"><div class="cc-label cc-wrapl"><span>${label}</span>${helpBtn('shOpts', t.help.shOpts + '\n' + t.shRecSrc)}</div>${turnSeg}${seg}${pick}${missLine}${opts ? `<div class="cc-optlist">${opts}</div>` : ''}</div>`;
    }
    return `<div class="cc-sec">${head}</div>` + switches + targets + seq + where;
  }

  // Game Corner. Slots: every bet's next 777 and BAR. Pachinko: the items the middle hole gives next. Neither spins nor
  // launches. Coin pusher: where to drop, and drops through the game's own table when you ask for them.
  const num = (n) => Math.round(n).toLocaleString('en-US');
  // An amount from 10,000 up in three significant digits, a rounded 1,000 moving up a unit: 12.3K, 4.56M or 1.2B, and
  // in Chinese 1.23 万 or 4.56 亿
  const big = (n) => {
    n = Math.round(n);
    if (Math.abs(n) < 1e4) return num(n);
    if (lang === 'zh') {
      const w = +(n / 1e4).toPrecision(3);
      return Math.abs(w) < 1e4 ? `${w} 万` : `${+(n / 1e8).toPrecision(3)} 亿`;
    }
    let i = 0, v = n;
    while (Math.abs(v) >= 1e3 && i < 3) { v /= 1e3; i++; }
    let s = +v.toPrecision(3);
    if (Math.abs(s) >= 1e3 && i < 3) { s = +(v / 1e3).toPrecision(3); i++; }
    return s + ' KMB'[i];
  };
  const itemSrc = (id) => { try { return NS.UI.itemSrc(id); } catch { return `assets/items/${id}.png`; } };
  function slotHTML() {
    const t = T(), bet = slotBet();
    let money = 0, coins = 0;
    try { money = Math.max(0, +NS.Game.S.money || 0); } catch {}
    try { coins = Math.max(0, +NS.Game.itemCount('coin') || 0); } catch {}
    const L7 = '<span class="cc-j7">777</span>', LBAR = '<span class="cc-jbar">BAR</span>', LSM = `<span class="cc-jsm">${t.slSmall}</span>`;
    const jack = (label, j, afford, extra = '') => `<div class="cc-jack">${label}${j ? `${extra}<b${j.at <= afford ? ' class="cc-okc"' : ''}>${num(j.at)}</b><small>${t.slSpins(j.at)}</small>` : '<b class="cc-dim">—</b>'}</div>`;
    const cell = (j, afford, extra = '', lead = '') => (j ? `<td${j.at <= afford ? ' class="cc-okc"' : ''}>${lead}${num(j.at)}${extra}</td>` : '<td class="cc-dim">—</td>');
    // A small win shows its three symbols as the game draws them
    const three = (kind, s) => {
      const x = SLOT_ICON[kind], mon = typeof x === 'number';
      const icon = mon ? spr(x, s, s) : `<img src="${esc(itemSrc(x))}" width="${s}" height="${s}" alt="">`;
      return `<span class="cc-jsym" title="${esc(`${mon ? rawName(x) : itemName(x)} ×3`)}">${icon.repeat(3)}</span>`;
    };
    // Cards, or on a phone one row a bet (the stylesheet shows one of the two); the bet that pays the most in gold
    const cards = [], rows = [], best = slotBest(money, bet);
    for (const m of SLOT_MULTS) {
      const f = slotForecast(slotKey(m)), afford = Math.floor(money / (bet * m)), won = f.small ? `<i>+${big(f.small.pay * m)}</i>` : '';
      // What the spins the money affords pay in all; past the scan, at least what the scanned ones pay, cut down to two
      // figures, so a bound is never rounded up and its card stays one line
      const cut = afford > SLOT_SCAN, x = afford ? (slotPaid(slotKey(m), Math.min(afford, SLOT_SCAN))?.[1] || 0) * m : 0;
      const lo = 10 ** Math.max(0, Math.floor(Math.log10(x || 1)) - 1);
      const pays = afford ? big(cut ? Math.floor(x / lo) * lo : x) : null;
      const out = pays == null ? null : `${cut ? '≥' : ''}${pays}`;
      const outTip = pays == null ? '' : ` title="${esc(t.slPaysTip(big(afford), pays, cut ? num(SLOT_SCAN) : null))}"`;
      const cls = [afford ? '' : 'cc-poor', best?.m === m ? 'cc-top' : ''].filter(Boolean).join(' ');
      const tip = best?.m === m ? ` title="${esc(t.slBest(num(best.k), big(best.cost * bet), big(best.coins)))}"` : '';
      cards.push(`<div class="cc-bet${cls ? ` ${cls}` : ''}"${tip}><div class="cc-bet-h"><b>×${m}</b><span>${t.slCost(big(bet * m))}</span></div>
${jack(L7, f.seven, afford)}${jack(LBAR, f.bar, afford)}${jack(f.small ? three(f.small.kind, 18) : LSM, f.small, afford, won)}<div class="cc-bet-f"${outTip}>${t.slAfford(big(afford), out)}</div></div>`);
      rows.push(`<tr${cls ? ` class="${cls}"` : ''}${tip}><th>×${m}</th>${cell(f.seven, afford)}${cell(f.bar, afford)}${cell(f.small, afford, won, f.small ? three(f.small.kind, 14) : '')}<td>${big(afford)}</td><td${outTip}>${out ?? '—'}</td></tr>`);
    }
    const table = `<table class="cc-btab"><thead><tr><th></th><th>${L7}</th><th>${LBAR}</th><th>${LSM}</th><th>${t.slAffordH}</th><th>${t.slPaysH}</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
    return `<div class="cc-sec"><div class="cc-label"><span>${t.slWallet(big(money), big(coins))}</span><span class="cc-meta cc-btab-cost">${t.slTabCost(num(bet))}</span>${helpBtn('slots')}</div><div class="cc-bets">${cards.join('')}</div>${table}</div>`;
  }
  // The prizes the pachinko gave, by the game's own count (only its prizes add to casino.n.items), the best tier
  // first; then one grid: the next kept balls, and after a gap the good prizes further on
  function pachiHTML() {
    const t = T(), f = pachiForecast();
    const name = (b) => (b.id ? itemName(b.id) : t.pcStone);
    const icon = (b) => (b.id ? `<img src="${esc(itemSrc(b.id))}" width="24" height="24" alt="">` : '');
    let won = {};
    try { won = NS.Game.S.casino?.n?.items || {}; } catch {}
    const tierOf = new Map(PACHI_BOX.flatMap((tier, i) => tier.map(([k]) => [k, i])));
    const tier = (id) => tierOf.get(id) ?? (/-stone$/.test(id) ? tierOf.get('stone') : /^exp-candy-/.test(id) ? 1 : -1);
    const haul = Object.entries(won).filter(([id, n]) => id && +n > 0).sort(([a, x], [b, y]) => tier(b) - tier(a) || y - x)
      .map(([id, n]) => `<span class="cc-ugi" title="${esc(itemName(id))}"><img src="${esc(itemSrc(id))}" alt="${esc(itemName(id))}"><small>×${num(n)}</small></span>`).join('');
    const cell = (b) => `<span class="cc-cell${b.top ? ' cc-top' : b.stone ? ' cc-stone' : ''}" title="${esc(`${t.pcAt(b.at)} · ${name(b)}`)}">${icon(b)}<small>${b.at}</small></span>`;
    const later = f.top.filter((b) => b.at > f.next.length);
    const cells = f.next.map(cell).join('') + (later.length ? `<span class="cc-cellgap" aria-hidden="true">…</span>${later.map(cell).join('')}` : '');
    return `<div class="cc-sec"><div class="cc-label"><span>${t.pcWon}</span><span class="cc-meta">${t.pcBalls(num(f.boxes))}</span></div>${haul ? `<div class="cc-ugl">${haul}</div>` : `<div class="cc-empty">${t.pcWonNone}</div>`}</div>
<div class="cc-sec"><div class="cc-label"><span>${t.pcNext}</span>${helpBtn('pachi')}</div><div class="cc-grid">${cells}</div></div>`;
  }
  // The coin pusher: whether the landing is exact, what the pusher paid back by the game's own count, the drops and the
  // goals, the prizes on the table (sure once past the fences), and the prizes to come with the medals until each, the
  // jackpots among them to set as the goal. A goal is named once: in the goals, not again on the table or the jackpots.
  function pushHTML() {
    const t = T();
    if (!pushOn()) return `<div class="cc-sec cc-empty">${t.puLocked}</div>`;
    const tb = pushTable(), st = pushStats(), f = pushForecast();
    const name = (p) => (p.id === 'gem' ? t.puGem(t.typeNames[p.type] || p.type, p.tier) : itemName(p.id));
    const icon = (p) => `<img src="${esc(itemSrc(p.id === 'gem' ? `gem-${p.type}` : p.id))}" width="24" height="24" alt="">`;
    const row = (p, sub, end) => `<div class="cc-prow${pushTop(p) ? ' cc-top' : ''}">${icon(p)}<span class="cc-btname"><b>${esc(name(p))}</b>${sub ? `<small>${sub}</small>` : ''}</span>${end}</div>`;
    const goalBtn = (key) => (pushGoals.includes(key) ? `<button type="button" class="cc-radd cc-in" data-push-goal="${esc(key)}">${t.puGoalClear}</button>`
      : `<button type="button" class="cc-radd" data-push-goal="${esc(key)}">${t.puGoalSet}</button>`);
    const fateOf = (o) => (o.fate || (o.pushed ? 'push' : 'open'));
    const pill = (o) => { const k = fateOf(o); return `<span class="cc-pill${k === 'win' ? ' cc-good' : k === 'lose' ? ' cc-bad' : k === 'push' ? ' cc-gold' : ''}">${t.puFate[k]}</span>`; };
    let body;
    if (!tb) body = `<div class="cc-empty">${t.puClosed}</div>`;
    else {
      const lost = pushClock?.tb === tb && pushClock.lost, s = pushExact(tb) ? pushRng : null;
      const recovering = !lost && !s && pushRng?.tb === tb && pushRng.recover;
      const state = lost ? t.puRough : s ? (s.fixed ? t.puExact : t.puCal) : recovering ? t.puRecover : t.puRough;
      body = `<div class="cc-kv"><span>${t.puLand}</span><b>${state}</b></div>
${lost ? `<div class="cc-sub cc-warn">${t.puSync}</div>` : s || recovering ? '' : `<div class="cc-sub">${t.puReload}</div>`}`;
    }
    const back = (k, s) => (s.drops > 0 ? `<div class="cc-kv"><span>${k}</span><b>${t.puBack(big(s.drops), big(s.won), s.paid > 0 ? Math.round((100 * s.won) / s.paid) : 0)}</b></div>` : '');
    const stats = st ? back(t.puAll, st.all) + back(t.puNow, st.now) : '';
    const why = pushNote && t.puWhy[pushNote.why], note = why ? `<div class="cc-sub">${pushNote.auto ? t.puStopped(why) : why}</div>` : '';
    const wait = pushAuto && pushOddsJob ? `<div class="cc-sub">${t.puAutoOdds}</div>` : '';
    const qty = pushQty();
    const round = `<div class="cc-poprow cc-pkeeprow"><span title="${esc(t.puQtyTip)}">${t.puQty}</span><span><button type="button" class="cc-radd cc-pqty" data-push-qty title="${esc(t.puQtyTip)}">×${qty}</button></span></div>`;
    const keep = `<div class="cc-poprow cc-pkeeprow"><span title="${esc(t.puKeepTip)}">${t.puKeep}</span><span><input class="cc-num cc-pkeep" type="number" min="0" step="10" inputmode="numeric" data-push-keep value="${pushKeep}" title="${esc(t.puKeepTip)}"></span></div>`;
    // Each prize's odds, once all the runs are in: for one no run pushed, its odds left alone; one every run pushed in
    // vain is left alone now (pushHopeless)
    const o = pushOdds, odds = o && !o.error && o.done && o.done === o.runs ? o : null, hopeless = tb && odds ? pushHopeless(tb) : null;
    const chance = (it) => {
      const p = odds?.track.find((x) => x.o === it);
      if (!p) return '';
      const pct = Math.round(100 * p.wins / odds.done);
      return ` · ${hopeless?.has(it) ? t.puHopeless : p.pushed ? t.puChance(pct) : t.puChanceIdle(pct)}`;
    };
    // The goals: each on the table, coming (the medals until it), or not among the prizes to come
    let goal = '';
    const goals = pushGoals.length ? (f ? f.goals : pushGoals.map((key) => ({ key, g: null }))) : [];
    if (goals.length) {
      const rows = goals.map(({ key, g }) => {
        const gem = /^gem-([a-z]+):(\d)$/.exec(key), p = gem ? { id: 'gem', type: gem[1], tier: +gem[2] } : { id: key };
        const where = !g ? t.puGoalNone : g.on ? t.puFate[fateOf(g)] : g.n ? t.puAt(g.n, big(g.at)) : t.puIn(big(g.at));
        return row(p, `${esc(where)}${g?.on && !g.fate ? chance(g.o) : ''}`, goalBtn(key));
      });
      const many = pushGoals.length > 1;
      goal = `<div class="cc-psub" title="${esc(many ? t.puGoalsStop : t.puGoalStop)}">${many ? t.puGoals : t.puGoal}</div>${rows.join('')}`;
    }
    const named = goals.map(({ g }) => g).filter(Boolean);
    let prizes = '';
    if (f) {
      const items = f.items.slice().sort((a, b) => b.y - a.y);
      const shown = items.filter((it) => !named.some((g) => g.on && g.o === it.o));
      // Each with where it stands under its name and its odds once worked out; one not settled yet can be made a goal
      const table = shown.length ? shown.map((it) => row(it, `${pill(it)}${it.fate ? '' : chance(it.o)}`, it.fate ? '' : goalBtn(pushKey(it)))).join('')
        : items.length ? '' : `<div class="cc-empty">${t.puNoPrize}</div>`;
      // Work out odds: for the prizes not settled yet, on the live table in sync
      const active = o && !o.error && o.done < o.runs, open = !!tb && items.some((it) => !it.fate), synced = open && pushOddsReady(tb, pushGameQty());
      const calc = open ? `<button type="button" class="cc-radd cc-podds" data-push-odds${active || !synced ? ' disabled' : ''}>${active ? t.puCalcing : t.puOdds}</button>` : '';
      let estimate = '';
      if (o?.error) estimate = t.puOddsSync;
      else if (active) estimate = o.waiting ? t.puOddsWait : '';
      else if (open && !synced && !o?.done) estimate = t.puOddsSync;
      if (o && !o.waiting && pushOddsStale()) estimate = [estimate, t.puStale].filter(Boolean).join(' · ');
      const cells = f.next.map((p) => `<span class="cc-cell${p.top ? ' cc-top' : ''}${pushGoals.includes(pushKey(p)) ? ' cc-goal' : ''}" title="${esc(`${t.puAt(p.n, big(p.at))} · ${name(p)}`)}">${icon(p)}<small>${p.n}</small></span>`).join('');
      const tops = f.top.filter((p) => !named.some((g) => !g.on && g.n === p.n)).map((p) => row(p, t.puAt(p.n, big(p.at)), goalBtn(pushKey(p))));
      if (f.mega && !pushGoals.includes(f.mega.id)) tops.unshift(row({ id: f.mega.id }, `${t.puIn(big(f.mega.at))}${f.mega.shiny ? ` · ${t.puShiny}` : ''}`, goalBtn(f.mega.id)));
      const anyTop = f.top.length || f.mega;
      prizes = `<div class="cc-sec"><div class="cc-label"><span>${t.puOnTable}</span>${calc}</div>${table}${estimate ? `<div class="cc-sub">${esc(estimate)}</div>` : ''}</div>
<div class="cc-sec"><div class="cc-label"><span>${t.puNext}</span><span class="cc-meta">${t.puNextIn(big(f.need - f.gauge))}</span></div><div class="cc-grid">${cells}</div>
${tops.length || !anyTop ? `<div class="cc-psub">${t.puTop}</div>${tops.length ? tops.join('') : `<div class="cc-empty">${t.puNoTop(PUSH_SCAN)}</div>`}` : ''}</div>`;
    }
    return `<div class="cc-sec">${body}${stats}</div>
<div class="cc-sec">${tog('pushauto', pushAuto, t.puAuto, t.puAutoTip)}${round}${keep}${goal}${wait}${note}</div>
${prizes}`;
  }
  function casinoHTML() {
    const t = T();
    const seg = `<div class="cc-seg cc-wide cc-views">${[['slots', t.csSlots], ['pachi', t.csPachi], ['push', t.csPush]].map(([k, l]) => `<button type="button" data-casino="${k}"${k === casinoView ? ' class="cc-sel"' : ''}>${l}</button>`).join('')}</div>`;
    let html;
    try { html = casinoView === 'pachi' ? pachiHTML() : casinoView === 'push' ? pushHTML() : slotHTML(); } catch { html = `<div class="cc-sec cc-empty">${t.unknown}</div>`; }
    // The pusher's card would only repeat the segment's name: its tip ends the segment row, as on Battles
    return (casinoView === 'push' ? `<div class="cc-btviews">${seg}${helpBtn('push')}</div>` : seg) + html;
  }

  // Underground, read only: nothing here sends, recalls or collects. Today's bays, each tunnel's teams and what each bay
  // sends (worked out on request), the expeditions out now, and the mining record.
  const ugGeodeSrc = (i) => `assets/ui/underground/geode-${UG_GEODES[i]}.png`;
  const ugGeodeName = (i) => tr(UGC().LOOT.GEODES?.[i] || '');
  const ugThemeName = (key) => { const x = ugTheme(key); return x ? tr(x.name) : ''; };
  // Each tunnel's icon and colour as the game's Underground screen shows them on its tunnel tags: a tag for headings,
  // the icon before the name in running text
  const UG_THEME_LOOK = { flooded: ['🌊', '#3b8fe0'], volcanic: ['🌋', '#ff7a3a'], crystal: ['💎', '#7fd4ff'], dark: ['🌑', '#8a6ad8'], ancient: ['🏛️', '#c9a24a'], galleries: ['⛏️', '#c08a4a'] };
  const ugThemeTag = (key) => { const look = UG_THEME_LOOK[key], name = esc(ugThemeName(key)); return look ? `<span class="cc-ugth" style="--th:${look[1]}"><i>${look[0]}</i>${name}</span>` : name; };
  const ugThemeText = (key) => { const look = UG_THEME_LOOK[key], name = esc(ugThemeName(key)); return look ? `${look[0]} ${name}` : name; };
  const ugHM = (ms) => { const m = Math.max(1, Math.ceil(ms / 60000)); return T().shHM(Math.floor(m / 60), m % 60); };
  // Loot as icons: geodes from the legendary down, plates, fossils and shards, then items by the game's price
  function ugChips(sum, max = 9) {
    const L = UGC().LOOT, chips = [];
    const add = (src, title, n) => chips.push(`<span class="cc-ugi" title="${esc(title)}"><img src="${esc(src)}" alt="">${n > 1 ? `<small>×${big(n)}</small>` : ''}</span>`);
    for (const i of [4, 3, 2, 1, 0]) if (sum.geodes[i]) add(ugGeodeSrc(i), ugGeodeName(i), sum.geodes[i]);
    for (const p of sum.plates) add(ugGeodeSrc(p.t), tr(L.PLATES?.[p.type] || ''), 1);
    const fossils = {};
    for (const id of sum.fossils) fossils[id] = (fossils[id] || 0) + 1;
    for (const [id, n] of Object.entries(fossils)) add(itemSrc(UG_FOSSIL_ITEM[id] || 'old-amber'), rawName(+id), n);
    if (sum.shards) add(itemSrc('event-shard'), itemName('event-shard'), sum.shards);
    for (const [id, n] of Object.entries(sum.items).sort((a, b) => ugItemPrice(b[0]) - ugItemPrice(a[0]))) add(itemSrc(id), itemName(id), n);
    const more = chips.length - max;
    return `<div class="cc-ugl">${chips.slice(0, max).join('')}${more > 0 ? `<span class="cc-ugi cc-dim">+${more}</span>` : ''}${sum.money ? `<span class="cc-ugm">${big(sum.money)} ₽</span>` : ''}</div>`;
  }
  // Several of one species among these: the shiny ones marked so, each with its level and stat total on hover
  function ugTwins(mons) {
    const G = NS.Game, t = T(), by = new Map(), out = new Map();
    const total = (m) => { try { return Object.values(G.statsOf(m)).reduce((s, v) => s + (+v || 0), 0); } catch { return 0; } };
    for (const m of mons) { if (!by.has(m.id)) by.set(m.id, new Map()); by.get(m.id).set(m.uid, m); }
    for (const set of by.values()) if (set.size > 1) for (const m of set.values()) out.set(m.uid, { mark: m.shiny ? t.ugShiny : '', tip: t.ugTwinTip(+m.level || 1, total(m)) });
    return out;
  }
  // Why one of the teams cannot go now, '' when it can: it left your PC, went today since, or is on a Candy Factory run
  // (the teams take it as it will go once the run ends)
  function ugOut(st, m, candy) {
    const t = T();
    return !NS.Game.getMon(m.uid) ? t.ugOutGone : st.used[m.uid] ? t.ugOutUsed : candy.has(m.uid) ? t.ugOutCandy : '';
  }
  // A team as tiles: each one's sprite with its rank, name and level, marking who leaves the party or the buddy spot (the
  // game takes them out when sent) or is on a Candy Factory run; faded, who cannot go now (why, as ugOut has it; else
  // who is on a Candy Factory run), all of it on hover
  function ugTeamHTML(mons, twins, why = null) {
    const t = T(), S = NS.Game.S, party = new Set(S.team || []), buddy = S.buddy?.uid, candy = ugCandy();
    return `<div class="cc-ugmems">${mons.map((m) => {
      const tag = candy.has(m.uid) ? t.ugInCandy : party.has(m.uid) ? t.ugInParty : buddy && m.uid === buddy ? t.ugBuddy : '', tw = twins?.get(m.uid), r = rankOf(m);
      const out = why ? why(m) : candy.has(m.uid) ? tag : '';
      const tip = [rawName(m.id) + (tw ? tw.mark : ''), tw ? tw.tip : `Lv.${+m.level || 1}`, m.shiny && !tw?.mark && t.monShiny, r && t.rankTip(RANKS[r] || r), out || tag].filter(Boolean).join(' · ');
      return `<span class="cc-ugmem${out ? ' cc-ugout' : ''}" title="${esc(tip)}"><span class="cc-pic">${spr(m.id, 30, 26, !!m.shiny)}${shinyBadge(m)}${rankBadge(r)}</span><span><b>${nameOf(m.id)}${tw ? tw.mark : ''}</b><small>Lv.${+m.level || 1}${tag ? `<em>${tag}</em>` : ''}</small></span></span>`;
    }).join('')}</div>`;
  }
  // Each bay once: a free one as a line, with what its team as it stands gets leaving next on known seeds (ugNextRun);
  // one out with its expedition (where it is, its team, what is still to come, all of it once back), as the game
  // settled it: the floors its result holds as collecting checks them (ugTop)
  function ugTodayHTML(st) {
    const t = T(), now = NS.Game.time(), name = (key) => (key ? ugThemeText(key) : t.ugUnknownTheme);
    // Times on the game's clock, which may run off the device's
    const rows = ugBays(st).map((b) => {
      const s = b.slot;
      if (!s) {
        const run = ugNextRun(st, b);
        return `<div class="cc-kv"><span>${t.ugBay(b.bay + 1)} · ${name(b.next)}</span><b class="cc-okc">${t.ugFree}</b></div>${run
          ? `<div class="cc-ugfoot"><span class="cc-ugn" title="${esc(t.ugIfNextTip)}">${t.ugIfNext(run.floors)}</span>${ugChips(run.sum)}</div>` : ''}`;
      }
      if (!s.res || !Array.isArray(s.mons)) {
        const state = b.prog?.done ? `<b class="cc-okc">${t.ugBack}</b>` : `<b>${t.ugIn(ugHM(s.end - now))}</b>`;
        return `<div class="cc-kv"><span>${t.ugBay(b.bay + 1)} · ${name(s.theme)}<small>${t.ugThen(name(b.next))}</small></span>${state}</div>`;
      }
      let p = null, floors = Math.max(0, Math.floor(+s.res.floors || 0));
      try { p = NS.Underground.progress(s); } catch {}
      try { const top = ugTop(s); if (Number.isInteger(top)) floors = top; } catch {}
      const at = p ? Math.min(p.floor, floors) : 0, loot = Array.isArray(s.res.loot) ? s.res.loot : [];
      const state = p?.done ? `<b class="cc-ugd cc-okc">${t.ugBack}</b>` : `<b class="cc-ugd">${t.ugFloor(at, floors)}</b>`;
      const legend = p?.done ? [] : loot.flatMap((list, i) => (i >= at && i < floors ? list.filter((x) => (x.k === 'geode' || x.k === 'plate') && x.t >= 3).map((x) => ({ f: i + 1, t: x.t })) : []));
      const sum = p?.done ? ugTally(loot, at) : ugTally(loot.map((list, i) => (i >= at ? list : [])), floors);
      const sub = [!p?.done && t.ugIn(ugHM(s.end - now)), t.ugThen(name(b.next))].filter(Boolean).join(' · ');
      return `<div class="cc-ugs"><div class="cc-ughd"><b>${t.ugBay(b.bay + 1)} · ${ugThemeTag(s.theme)}</b>${state}</div><small class="cc-ugsub">${sub}</small>${ugTeamHTML(s.mons)}${legend.length ? ugLegendHTML(legend) : ''}
<div class="cc-ugfoot"><span class="cc-ugn">${p?.done ? t.ugGot : t.ugStill}</span>${ugChips(sum)}</div></div>`;
    }).join('');
    return `<div class="cc-sec"><div class="cc-label"><span>${t.ugToday}</span><span class="cc-meta">${t.ugLeft(st.left, st.perDay)}</span>${helpBtn('ugToday')}</div>${rows}</div>`;
  }
  // What to send (ugPlanHTML): a team for each bay whose next tunnel is known. On known seeds its run is exact, else
  // depths are estimates: the average of the sample runs, each on hover. A Pokémon that cannot go now shows faded, why
  // on hover (ugOut). A bay that has drawn a tunnel since while runs are left today asks to work it out again, as does
  // an expedition leaving out of the plan's order on known seeds (the runs after it changed).
  function ugTeamsHTML(st) {
    const t = T();
    const btn = ugJob ? `<button type="button" class="cc-radd" data-ug="stop">${t.ugStop}</button>`
      : `<button type="button" class="cc-radd" data-ug="plan" title="${esc(t.ugTeamsNone)}"${st.left ? '' : ' disabled'}>${ugBest ? t.ugRecalc : t.ugCalc}</button>`;
    let body = '', bar = '';
    if (ugJob) {
      const p = (ugJob.shown = Math.max(ugJob.shown || 0, Math.min(99, Math.round((100 * ugJob.done) / Math.max(1, ugJob.total)))));
      bar = `<div class="cc-empty">${t.ugCalcing(p)}</div><div class="cc-bar"><i style="width:${p}%"></i></div>`;
    } else if (!ugBest) body = st.left ? '' : `<div class="cc-empty">${t.ugNoneLeft}</div>`;
    else if (ugBest.failed) body = `<div class="cc-empty">${t.ugPlanFail}</div>`;
    else if (!ugBest.plan) body = `<div class="cc-empty">${ugBest.pool < 3 ? t.ugNoTeam : t.ugNoBay}</div>`;
    else {
      const bays = ugBays(st), live = ugLive(st), go = ugGoNow(st, bays, live), candy = ugCandy(), why = (m) => ugOut(st, m, candy);
      const twins = ugTwins(ugBest.plan.steps.flatMap((x) => x.mons || [])), note = (s) => `<div class="cc-ugn cc-ugy cc-ugredo">${s}</div>`;
      body = (ugBest.day !== st.day ? note(t.ugTeamsStale) : live.moved && st.left ? note(t.ugMoved) : live.since && st.left ? note(t.ugReplan) : '')
        + (st.left ? ugPlanHTML(st, bays, live, go, twins, why) : `<div class="cc-empty">${t.ugNoneLeft}</div>`);
    }
    return `<div class="cc-sec"><div class="cc-label"><span>${t.ugPlan}</span>${helpBtn('ugPlan')}${btn}</div>${bar}${body}</div>`;
  }
  // What to send (ugLive): each planned bay with its team and start floor, marked to send now or once back, and how deep
  // that team gets and what it brings: on known seeds its own run (floors and loot), numbered in the order to send
  // them, gone once one leaves out of it; else on average in the game's simulate, with the geodes that brings on
  // average (estimates both). The runs left today beyond these go to tunnels the bays draw as they leave, so they are
  // worked out then.
  function ugPlanHTML(st, bays, live, go, twins, why) {
    const t = T(), { steps } = live;
    if (!steps.length) return '';
    const now = NS.Game.time(), exact = ugBest.n != null, sure = exact && !live.moved;
    const html = steps.map((x, i) => {
      const b = bays.find((y) => y.bay === x.bay), out = !!b?.slot && !b.prog?.done, bay = t.ugBay(x.bay + 1), first = go.includes(x);
      const tag = first ? `<span class="cc-pill cc-gold" title="${esc(t.ugSendTo(bay))}">${t.ugNowTag}</span>`
        : out ? `<span class="cc-pill" title="${esc(t.ugBackTo(bay))}">${t.ugBackTag}</span>` : '';
      const sub = [exact && t.ugNth(i + 1), x.k == null && (x.mons ? t.ugRest : t.ugAny), out && t.ugIn(ugHM(b.slot.end - now)), x.mons && x.start > 1 && t.ugStart(x.start)].filter(Boolean).join(' · ');
      const [apply, note] = x.mons ? ugApplyHTML(st, x, out) : ['', ''];
      const loot = !exact ? ugExpectHTML(x.start, x.floors) : sure && x.sum ? ugChips(x.sum) : '';
      const team = x.mons ? `${ugTeamHTML(x.mons, twins, why)}<div class="cc-ugfoot">${loot}${apply}</div>${note}` : '';
      const deep = !x.mons || (exact && !sure) ? '' : exact ? `<b class="cc-ugd" title="${esc(t.ugExactTip)}">${t.ugDeep(x.floors, true)}</b>`
        : `<b class="cc-ugd" title="${esc(t.ugDeepTip(x.at || []))}">${t.ugDeep(x.floors)}</b>`;
      return `<div class="cc-uga${first ? ' cc-ugnow' : ''}"><div class="cc-ugw"><div class="cc-ughd"><b>${bay} · ${ugThemeTag(x.th)}</b>${tag}${deep}</div>${sub ? `<small class="cc-ugsub">${sub}</small>` : ''}${team}</div></div>`;
    }).join('');
    return `<div class="cc-ugs"><div class="cc-ugh"><b>${t.ugOrder}</b></div>${exact ? `<div class="cc-ugn">${t.ugInOrder}</div>` : ''}${html}${live.more > 0 ? `<div class="cc-ugn">${t.ugMore(live.more)}</div>` : ''}</div>`;
  }
  // The floors of an expedition's legendary and Supreme geodes ({ f, t } each), by the game's icon for each tier
  const ugLegendHTML = (list) => [4, 3].map((i) => list.filter((x) => x.t === i).map((x) => x.f)).map((fs, j) => (fs.length
    ? `<div class="cc-ugleg" title="${esc(ugGeodeName(4 - j))}"><img src="${esc(ugGeodeSrc(4 - j))}" alt="">${esc(T().ugFloors(fs.join(lang === 'zh' ? '、' : ', '), fs.length))}</div>` : '')).join('');
  // The geodes a run from a start floor to a floor brings on average, as icons by tier, the dearest first (an estimate,
  // while the server seeds expeditions: it draws the loot as one leaves)
  function ugExpectHTML(start, floors) {
    const at = floors >= start ? ugExpect(start).tiers[floors - 1] || [] : [], t = T();
    const chips = [4, 3, 2, 1, 0].filter((i) => at[i] >= 0.05).map((i) => `<span class="cc-ugi" title="${esc(t.ugAvgTip(ugGeodeName(i)))}"><img src="${esc(ugGeodeSrc(i))}" alt=""><small>≈${at[i] < 10 ? at[i].toFixed(1) : Math.round(at[i])}</small></span>`);
    return chips.length ? `<div class="cc-ugl">${chips.join('')}</div>` : '';
  }
  // A bay's Apply and what to say under it: the button while the bay is free or back, its three can still go and it is
  // not set as planned (its team, and the start floor the game sends it from, or that floor still to pick once the
  // Underground screen shows: ugFromWant; else what to pick there when the team is in but that floor is not); a bay
  // out waits for it to be back, a three one of which is on a Candy Factory run waits for it to end (why on hover), and
  // a three one of which went or left the PC asks to work it out again
  function ugApplyHTML(st, x, away) {
    const t = T();
    if (away) return [`<button type="button" class="cc-radd" disabled title="${esc(t.ugApplyAway)}">${t.btApply}</button>`, ''];
    if (!ugStepOk(st, x)) {
      const wait = ugStepOk(st, x, true), why = wait ? t.ugOutCandy : t.ugApplyStale;
      return [`<button type="button" class="cc-radd" disabled title="${esc(why)}">${t.btApply}</button>`, wait ? '' : `<div class="cc-ugn cc-ugy">${esc(why)}</div>`];
    }
    const held = ugHolds(x), from = ugFromOf(st, x.bay) === x.start, soon = held && !from && ugFromWant.get(x.bay) === x.start;
    const note = held && !from ? `<div class="cc-ugn${soon ? '' : ' cc-ugy'}">${esc(soon ? t.ugFromSoon(x.start) : t.ugFromPick(x.start))}</div>` : '';
    return [held && (from || soon) ? doneHTML(t.btApplied) : `<button type="button" class="cc-radd" data-ug-apply="${x.bay}" title="${esc(t.ugApplyTip)}">${t.btApply}</button>`, note];
  }
  // A team's names, each kept whole when they wrap, marked when the teams hold several of its species
  const ugNames = (mons, twins) => mons.map((m) => { const tw = twins?.get(m.uid); return `<i${tw ? ` title="${esc(tw.tip)}"` : ''}>${nameOf(m.id)}${tw ? tw.mark : ''}</i>`; }).join(lang === 'zh' ? '、' : ', ');
  // This trainer's expeditions on one game day (ugLogDays), the deepest first: the day ugLogAt holds, else the latest.
  // Times are when each left.
  function ugLogHTML() {
    const t = T(), days = ugLogDays(trainerKey()), loc = lang === 'zh' ? 'zh-CN' : 'en-US';
    if (!days.length) return `<div class="cc-sec"><div class="cc-label"><span>${t.ugLog}</span></div><div class="cc-empty">${t.ugLogNone}</div></div>`;
    const i = Math.max(0, days.findIndex((x) => x.d === ugLogAt)), { d, runs } = days[i];
    let today = '';
    try { today = NS.Underground.dayKey(); } catch {}
    const [y, m, dd] = d.split('-').map(Number), year = y !== +today.slice(0, 4) ? 'numeric' : undefined;
    const date = Number.isInteger(dd) ? new Date(Date.UTC(y, m - 1, dd)).toLocaleDateString(loc, { year, month: 'short', day: 'numeric', timeZone: 'UTC' }) : d;
    const pager = `<div class="cc-pages cc-ugdays"><button class="cc-radd" type="button" data-uglog-page="1"${i < days.length - 1 ? '' : ' disabled'} aria-label="${t.ugLogPrev}">${ico('left')}</button><span>${t.ugLogDay(date, d === today)}</span><button class="cc-radd" type="button" data-uglog-page="-1"${i ? '' : ' disabled'} aria-label="${t.ugLogNext}">${ico('right')}</button></div>`;
    const time = (ms) => (ms > 0 ? new Date(ms).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '');
    const rows = runs.map((e) => {
      const meta = [e.th && ugThemeText(e.th), e.from > 1 && t.ugStart(e.from), time(e.at)].filter(Boolean).join(' · ');
      // The geodes it brought, the legendary first; nothing else of its loot
      const geodes = (e.g || []).map((n, i) => [i, n]).filter(([, n]) => n > 0).reverse().map(([i, n]) => `<span class="cc-ugi" title="${esc(ugGeodeName(i))}"><img src="${esc(ugGeodeSrc(i))}" alt="">${n > 1 ? `<small>×${big(n)}</small>` : ''}</span>`).join('');
      return `<div class="cc-ugtm cc-uglog"><span class="cc-ugsp">${e.mons.map((m) => `<span class="cc-pic">${spr(m.id, 30, 26, m.s)}${shinyBadge({ shiny: m.s })}${rankBadge(m.r)}</span>`).join('')}</span><b class="cc-ugd">${t.ugDeep(e.floors, true)}</b><span class="cc-ugnm">${ugNames(e.mons)}</span>${meta ? `<small class="cc-ugst">${meta}</small>` : ''}${geodes ? `<span class="cc-ugl cc-uglg">${geodes}</span>` : ''}</div>`;
    }).join('');
    return `<div class="cc-sec"><div class="cc-label"><span>${t.ugLog}</span><span class="cc-meta">${t.ugRuns(runs.length)}</span></div>${pager}${rows}</div>`;
  }
  // The fossils' next shiny (fossilShiny), the highest rate first, its regions named when the rates differ, and whether
  // the expeditions out bring it back
  function ugFossilHTML(st) {
    const f = fossilShiny(st);
    if (!f) return '';
    const t = T(), sep = lang === 'zh' ? '、' : ', ';
    const rows = f.groups.map((x) => {
      const sub = [f.groups.length > 1 && esc(x.regs.map(regionName).join(sep)), x.k <= f.out && t.ugFossilOut(f.out)].filter(Boolean).join(' · ');
      return `<div class="cc-kv"><span>${t.ugFossilNext}${sub ? `<small>${sub}</small>` : ''}</span><b${x.k <= f.out ? ' class="cc-okc"' : ''}>${t.ugFossilAt(x.k)}</b></div>`;
    }).join('');
    return `<div class="cc-sec"><div class="cc-label"><span>${t.ugFossil}</span><span class="cc-meta">${t.ugFossilN(f.n)}</span>${helpBtn('ugFossil')}</div>${rows}</div>`;
  }
  // The next UG_GEODE_SHOW gems of each geode the game has (ugGeodeNext; the Supreme one while Mega Evolution is open):
  // those the geodes you hold give now marked, as are a gem a tier above its geode and a Mega Stone besides (shown for
  // it); what each gives on hover
  const UG_GEODE_SHOW = 8;
  function ugGeodeHTML() {
    const t = T(), X = NS.Game.S.under, names = UGC()?.LOOT?.GEODES || [];
    const rows = UG_GEODES.map((_, i) => {
      if (!names[i] || (i === 4 && !ugMegaOpen())) return '';
      const next = ugGeodeNext(i, UG_GEODE_SHOW), held = Math.max(0, Math.floor(+X?.geodes?.[i] || 0));
      if (!next.length) return '';
      const cells = next.map((g, k) => {
        const type = g.key.split(':')[0], gem = t.puGem(t.typeNames[type] || type, g.tier);
        const tip = g.stone ? `${gem} · ${g.stone.shiny ? t.stoneShinyName(itemName(g.stone.key)) : itemName(g.stone.key)}` : gem;
        const cls = [k < held && 'cc-have', g.stone ? 'cc-stone' : g.tier > i && 'cc-top'].filter(Boolean).map((c) => ' ' + c).join('');
        return `<span class="cc-cell${cls}" title="${esc(tip)}"><img src="${esc(itemSrc(g.stone ? g.stone.key : `gem-${type}`))}" width="24" height="24" alt=""><small>${k + 1}</small></span>`;
      }).join('');
      return `<div class="cc-kv"><span>${esc(ugGeodeName(i))}</span>${held ? `<b>${t.ugGeodeHeld(held)}</b>` : ''}</div><div class="cc-grid">${cells}</div>`;
    }).join('');
    return rows ? `<div class="cc-sec"><div class="cc-label"><span>${t.ugGeodeNext}</span>${helpBtn('ugGeode')}</div>${rows}</div>` : '';
  }
  function mineHTML() {
    const t = T();
    if (!ugOpen()) {
      const b = UGC()?.OPEN_BADGE || '';
      let icon = '';
      try { icon = NS.STORY.badgeHtml(b, 1, 'cc-si') || ''; } catch {}
      return `<div class="cc-sec cc-empty">${icon}<span>${esc(t.ugLocked(tr('Badge ' + b)))}</span></div>`;
    }
    const st = ugState();
    if (!st) return `<div class="cc-sec cc-empty">${t.ugNoSave}</div>`;
    let html = '';
    for (const part of [ugTodayHTML, ugTeamsHTML, ugFossilHTML, ugGeodeHTML, ugLogHTML]) {
      try { html += part(st); } catch { html += `<div class="cc-sec cc-empty">${t.unknown}</div>`; }
    }
    return html;
  }

  // Battles: each fight with the chance of the team the game sends now and of the best team found, worked out on demand
  // Why the game leaves one of the team held out of the fight, next to those it sends: one of each kind, a pair it keeps
  // apart, one legendary in Elite, or the region's rule
  function btCutWhy(f, sent, u) {
    const G = NS.Game, t = T();
    try {
      const m = G.getMon(u), with_ = sent.map((k) => G.getMon(k)).filter(Boolean);
      if (m && btCan(f, m) && f.kind !== 'gym') {
        if (G.isMegaMon(m) && with_.some((k) => G.isMegaMon(k))) return t.btCutMega;
        if (with_.some((k) => G.speciesOf(k) === G.speciesOf(m))) return t.btCutKind;
        const pair = with_.find((k) => G.teamApart(m, k));
        if (pair) return t.btCutApart(rawName(pair.id));
        if ((f.kind === 'elite' || f.kind === 'mraid' || f.kind === 'league') && G.isLegend(m.id)) return t.btCutLegend;
      }
    } catch {}
    return t.btCutHere;
  }
  // A team's Pokémon; those the game leaves out of the fight (cut, each with why) faded, and why on hover; then any more
  // given (a raid's allies)
  function btTeamHTML(uids, cut = null, more = '') {
    const t = T();
    return `<span class="cc-ugsp">${uids.map((u) => [u, btMon(u)]).filter(([, m]) => m).map(([u, m]) => {
      const out = !NS.Game.getMon(u), why = cut?.get(u);
      return sprRank(m, why ? 'cc-btcut' : out ? 'cc-btout' : '', why ? t.btCutNote(rawName(m.id), why) : out ? t.btAwayTag : '');
    }).join('')}${more}</span>`;
  }
  // A raid's allies, after your two: each one's pair, set apart, with its rank as the game gives it (a friend's, the
  // higher of what the friend shares for raids and in their team) and whose it is on hover
  const btAllyName = (o) => (o.friend ? T().btRaidFriend(o.name) : o.name);
  const btAlliesHTML = (keys, info) => keys.map((k) => info?.[k]).filter(Boolean).map((o) => o.mons.map((m, i) => sprRank(m, i ? '' : 'cc-btsep', btAllyName(o))).join('')).join('');
  // A story step's trainer (a gym leader, a chapter boss, a challenger) as the game draws them, from its own assets
  const btTrainerSrc = (s) => (/^[\w-]+$/.test(s?.sprite || '') ? `assets/trainers/${s.sprite}.png` : '');
  // An Event page fight whose day the game has not loaded yet; the tab says once which page to open
  const btUnloaded = (f) => (btDaily(f) && !f.day) || (f.kind === 'raid' && !f.ready);
  // Of a team, those out on an expedition and when they are back: the last of their expeditions to end, or back already
  function btAwayNote(uids) {
    const t = T(), out = uids.filter((u) => !NS.Game.getMon(u) && btAwaySlot(u));
    if (!out.length) return '';
    const names = out.map((u) => rawName(btMon(u).id)).join(lang === 'zh' ? '、' : ', '), now = NS.Game.time();
    let ms = -1;
    for (const s of new Set(out.map(btAwaySlot))) {
      let p = null;
      try { p = NS.Underground.progress(s); } catch {}
      if (!p?.done) ms = Math.max(ms, (+s.end || 0) - now);
    }
    return ms < 0 ? t.btAwayBack(names) : t.btAwayIn(names, ugHM(ms));
  }
  // A team's result: its chance to win; for the Pokéblock boss the step the boss is raised to, for the Candy Factory the
  // floor reached on average, and for Arceus the damage. Hovering tells the rest: the runs won (and for a raid, the
  // turns the boss held), the boss's last bar and the Pokéblocks it brings, the furthest floor, Arceus's spread; and any
  // more given (what a catch adds).
  function btScoreHTML(f, x, more = '') {
    const t = T();
    if (f.kind === 'bloc') {
      const s = NS.BlocBoss.stepsOf(f.day.taste)?.[x.step] || {};
      const items = Object.entries(x.items || {}).filter(([, n]) => n > 0).map(([id, n]) => `${itemName(id)} ×${n}`);
      return `<b class="cc-btp cc-okc" title="${esc([t.btBar(Math.round(100 * (1 - x.pct))), ...items].join(' · '))}">${esc(t.btStep(s.lv, s.r ? BT_ROMAN[s.r - 1] || s.r : 0))}</b>`;
    }
    if (f.kind === 'candy') return `<b class="cc-btp cc-okc" title="${esc(t.btFloors(Math.round(x.floor), x.top))}">${esc(t.btFloor(Math.round(x.floor)))}</b>`;
    if (f.kind === 'wb') return `<b class="cc-btp cc-okc" title="${esc(t.btWbTip(num(x.lo), num(x.hi), x.s))}">${esc(t.btWbDmg(num(x.dmg)))}</b>`;
    const p = Math.round((100 * x.wins) / Math.max(1, x.n));
    const secs = x.wins && Number.isFinite(x.steps) ? Math.round(btRunSecs(x.steps)) : NaN;
    const won = f.kind === 'raid' && x.wins ? t.btRaidWon(x.wins, x.n, Math.round(10 * x.turns) / 10) : secs > 0 ? t.btWonSecs(x.wins, x.n, secs) : t.btWon(x.wins, x.n);
    const tip = [won, more].filter(Boolean).join(' · ');
    return `<b class="cc-btp cc-btpct ${p >= 90 ? 'cc-okc' : p >= 60 ? 'cc-ugy' : 'cc-btlo'}" title="${esc(tip)}">${p}%</b>`;
  }
  // A row of a fight's card: its label over its result, its Pokémon, then what can be done with it. Wide, those two
  // share one cell across the card, so a wider button there leaves the other rows' columns as they are.
  const btLineHTML = (label, score, mid, end = '', wide = false) => `<span class="cc-btk"><span class="cc-btl">${label}</span>${score}</span>${wide ? `<span class="cc-btw">${mid}<span class="cc-bte">${end}</span></span>` : `${mid}<span class="cc-bte">${end}</span>`}`;
  // A heading across a card's rows: a gym planned has its teams at their levels now, then trained to the cap
  const btHeadHTML = (s) => `<span class="cc-bthd">${esc(s)}</span>`;
  function btRowHTML(f) {
    const t = T(), LZ = NS.LegendZones, ST = NS.STORY, r = btRes[f.key], job = btJob?.key === f.key ? btJob : null;
    // An Elite tier; the ✦ step as the shiny to beat, or to catch with one Ball on each win at the game's rate; the
    // Legendary Mega Raid's capture step, caught that way too
    const tier = () => (f.tier === BT_CHROMA ? t.btChroma(f.chroma === 2, cxPct()) : f.tier === BT_MCAP ? t.btMcap(cxPct()) : t.btTier(BT_ROMAN[f.tier - 1] || f.tier));
    let icon = null, name = '', sub = '', img = '', imgTip = '', badge = '', shiny = false;
    if (f.kind === 'wbz') {
      // Arceus's capture fight: how long it can still be caught
      icon = 493; name = nameOf(493);
      sub = t.btWbCap(ugHM(f.st.captureEnd - gameNow()));
    } else if (btZone(f)) {
      const when = () => { try { return esc(LZ.whenText(LZ.get(f.id)) || ''); } catch { return ''; } };
      icon = f.foe; name = nameOf(f.foe); shiny = f.tier === BT_CHROMA || !!f.shiny;
      // A chapter's Mega Raid: its chapter, or the trainer whose challenge it is (Lucario at the Tower of Mastery) as the
      // game's own message names them; when it is up, and whether the queue is in it or has left it this hour
      const raidAt = () => esc(raidWhen({ k: f.up ? 'now' : f.at != null ? 'next' : 'none', until: f.until ?? gameNow(), at: f.at }, zoneRun?.raid === f.mch && ownZone(ADV()), raidSkipped(f.mch)));
      // The trainer shows as the game draws them, named on hover
      const who = () => { const s = (NS.STORY.CHAPTERS?.[f.ch]?.steps || []).find((x) => x.trainer === f.trainer || x.leader === f.trainer), src = btTrainerSrc(s), n = esc(tr(f.trainer)); return src ? `<img class="cc-bttr" src="${esc(src)}" alt="${n}" title="${n}">` : n; };
      sub = f.kind === 'mch' ? [f.trainer ? t.btMchTrainer(who(), esc(chapterName(f.ch))) : t.btMch(esc(chapterName(f.ch))), raidAt(), f.shiny ? t.btShinyBoss : ''].filter(Boolean).join(' · ')
        : f.kind === 'mraid' ? `${t.btMegaWeek} · ${tier()}`
        : f.kind === 'elite' ? tier() + (f.shut ? ` · ${when()}` : '') : f.state === 'open' ? t.btOpenNow : f.state === 'sealed' ? t.btSealed : when();
    } else if (f.kind === 'league') {
      // The champion's last Pokémon stands for the league
      const last = ST.chaptersOf(f.reg).filter((ch) => ST.CHAPTERS[ch]?.league).pop();
      icon = ST.CHAPTERS[last]?.steps?.find((s) => s.kind === 'gym')?.team?.at(-1)?.[0];
      name = esc(t.btLeagueName(regionName(f.reg))); sub = tier();
    } else if (f.kind === 'bloc') {
      icon = f.day?.boss; name = f.day ? nameOf(f.day.boss) : esc(t.btBloc);
      // The day's taste as the game's Pokéblock of it (its rainbow one for all tastes), the taste named on hover
      const taste = () => {
        const k = f.day.taste, n = esc(t.btTastes[k] || k), fl = NS.CONFIG.TASTES?.FLAVORS?.[k], id = k === 'all' ? 'mystery-candy' : fl ? `taste-${fl}` : '';
        return id ? `<img class="cc-btic" src="${esc(itemSrc(id))}" width="16" height="16" alt="${n}" title="${n}">` : n;
      };
      sub = f.day ? [t.btBloc, taste(), f.played ? t.btPlayed : f.runs ? t.btRunsToday(f.runs, f.per) : ''].filter(Boolean).join(' · ') : '';
    } else if (f.kind === 'candy') {
      img = itemSrc('rare-candy'); name = esc(t.btCandy);
      // The type of the day as the game's own type badge, named on hover; the word when the game gives no badge
      const type = () => { const n = esc(t.typeNames[f.day.type] || f.day.type); let b = ''; try { b = NS.UI.typeBadge(f.day.type, true) || ''; } catch {} return b ? `<span class="cc-bttype" title="${n}">${b}</span>` : n; };
      sub = [f.day ? t.btCandySub(type(), f.best) : '', f.played ? t.btPlayed : f.runs ? t.btRunsToday(f.runs, f.per) : ''].filter(Boolean).join(' · ');
    } else if (f.kind === 'tower') {
      img = 'assets/trainers/anabel.png'; name = esc(t.btTower);
      sub = [f.best ? t.btTowerBest(f.best) : t.btTowerNone, f.floor ? t.btTowerAt(f.floor) : ''].filter(Boolean).join(' · ');
    } else if (f.kind === 'raid') {
      // The boss, shiny as the game shows it; today's tries and the Master Ball gauge, full as the game's ready
      const C = NS.CONFIG.RAID, here = esc(t.btRaid(regionName(f.reg)));
      icon = f.form ?? f.boss; shiny = true; name = f.boss != null ? nameOf(f.form ?? f.boss) : here;
      // Before the day's boss is known, the raid's picture on the game's Event page
      if (icon == null) img = 'assets/ui/shiny-charm.png';
      const ball = () => { const n = esc(itemName('master-ball')); return `<span class="cc-btball"><img src="${esc(itemSrc('master-ball'))}" width="16" height="16" alt="${n}" title="${n}">${f.pity >= C.PITY - 1 ? t.btRaidPityReady : `${f.pity}/${C.PITY}`}</span>`; };
      sub = [f.boss != null ? here : '', f.done ? t.btRaidDone : f.tries ? t.btRaidTries(f.tries) : '', !f.done && f.pity ? ball() : ''].filter(Boolean).join(' · ');
    } else if (f.kind === 'wb') {
      // Arceus: the day of its shield, the day's boost and today's attacks left
      const st = f.st, C = NS.CONFIG.WORLDBOSS;
      icon = 493; name = nameOf(493);
      sub = [t.btWbDay(st.day + 1, C.SHIELD_DAYS), st.boost > 1 ? t.btWbBoost(st.boost) : '', t.btWbLeft(f.left)].filter(Boolean).join(' · ');
    } else {
      // A gym or a chapter with no gym: the chapter's name (a gym's named after its badge; with its region when another),
      // the chapter its way starts from when it is another, and whether you are at it; the leader or boss as the game
      // draws them (named on hover), else the boss's last Pokémon, as the opponent row shows the team
      const st = f.boss || f.gym;
      img = btTrainerSrc(st); imgTip = img ? tr(st.leader || st.trainer || st.name || '') : '';
      // A gym's badge as the game draws it, beside the name it gives the chapter
      if (st?.badge) try { const b = NS.STORY.badgeHtml(st.badge, 1, 'cc-si'); if (b) badge = `<span class="cc-btbadge" title="${esc(placeName(f.ch))}">${b}</span>`; } catch {}
      icon = btGymTeam(f).at(-1)?.[0];
      name = esc(placeName(f.ch));
      sub = [f.from < f.ch ? esc(t.btWayFrom(placeName(f.from))) : '', f.here ? t.btHere : ''].filter(Boolean).join(' · ');
    }
    // A fight waiting its turn in Work out all says so
    const busy = btBusy(f), off = btOff(f), queued = !job && !!btAll && btAll.keys.indexOf(f.key) > btAll.at;
    const btn = job ? `<button type="button" class="cc-radd" data-bt-stop>${t.btStop}</button>`
      : queued ? `<button type="button" class="cc-radd" disabled>${t.btQueued}</button>`
      : `<button type="button" class="cc-radd" data-bt-calc="${esc(f.key)}"${btJob || btAll || off ? ' disabled' : ''}>${r && !r.failed && !r.update ? t.btRecalc : t.btCalc}</button>`;
    // A ✦ step's queue button (toggleCx): the queue puts in its best team and fights it until the catch
    const cxOn = f.kind === 'elite' && f.tier === BT_CHROMA ? cxQueued(f.id) : null;
    const cxBtn = cxOn == null ? '' : `<button type="button" class="cc-radd cc-qadd${cxOn ? ' cc-in' : ''}" data-cx-add="${f.id}" aria-pressed="${cxOn}" title="${esc(cxOn ? t.aRemove : t.cxAdd)}">${ico(cxOn ? 'check' : 'plus')}${cxOn ? t.dexIn : t.dexAdd}</button>`;
    // The card's rows (a gym's opponents, then the teams), lined up as one grid, and what goes below them
    let body = '', rows = '';
    const quiet = (s) => `<span class="cc-btc">${s}</span>`;
    // How far it has got, by the runs it takes for the searches that reckon them, else by the time searches take; the
    // gym planner's by its three parts in turn; never going back when a search finds it has more to play
    if (job) {
      const frac = job.total ? Math.min(0.99, job.runs / job.total) : job.part ? 0 : Math.min(0.95, (Date.now() - job.t0) / (BT_MS + 5000));
      const p = (job.shown = Math.max(job.shown || 0, Math.min(99, Math.round(100 * (job.part ? (job.part[0] + frac) / job.part[1] : frac)))));
      body = `<div class="cc-btc">${t.btWorking(p)}</div><div class="cc-bar"><i style="width:${p}%"></i></div>`;
    }
    else if (btUnloaded(f)) body = '';
    else if (f.kind === 'raid' && !f.drawn && !f.done) body = `<div class="cc-btc">${t.btRaidNoAllies}</div>`;
    else if (f.kind === 'wb' && !f.left) body = `<div class="cc-btc">${t.btWbNoLeft}</div>`;
    else if (f.kind === 'candy' && busy && !r) body = `<div class="cc-btc">${t.btRunning}</div>`;
    else if (r?.update) body = `<div class="cc-btc cc-btlo">${t.btUpdWait}</div>`;
    else if (r?.failed) body = `<div class="cc-btc">${t.btFail}</div>`;
    else if (f.kind === 'tower' && r) {
      // The run under way, then a fresh one: the floors cleared on average; on hover the runs with the lowest and
      // highest, and where it starts from
      const line = (label, x) => `<span class="cc-btk"><span class="cc-btl">${label}</span><b class="cc-btp cc-okc" title="${esc(`${t.btTowerRuns(x.n, Math.round(x.floor), x.lo, x.hi)} · ${t.btTowerFrom(x.from, x.left)}`)}">${esc(t.btFloor(Math.round(x.floor)))}</b></span><span></span><span class="cc-bte"></span>`;
      body = r.closed ? `<div class="cc-btc">${t.btTowerNo}</div>` : `<div class="cc-btg">${r.cont ? line(t.btTowerCont, r.cont) : ''}${line(t.btTowerFresh, r.fresh)}</div>`;
    }
    else if (f.kind === 'wb' && r && !r.none && !r.failed) {
      // The team the game sends next, then the best and Apply, or that it is the best, the rows settled by the team when
      // worked out (r.was, kept by Apply); then the day's later attacks and the day's damage, with the game's own picks'
      // when they deal less
      const line = (label, x, end = '') => btLineHTML(label, btScoreHTML(f, x), btTeamHTML(x.uids), end);
      const label = r.now.game ? t.btWbGame : t.btNow, base = 'was' in r ? r.was : r.now, put = r.best.uids.join() === r.now.uids.join();
      const head = r.best.uids.join() === base.uids.join() ? line(label, r.now, put ? (r.applied ? doneHTML(t.btApplied) : quiet(t.btSame)) : '')
        : line(label, r.now) + line(t.btBest, r.best, put ? doneHTML(t.btApplied) : `<button type="button" class="cc-radd" data-bt-apply="${esc(f.key)}"${btJob ? ' disabled' : ''}>${t.btApply}</button>`);
      body = `<div class="cc-btg">${head}${r.later.map((x, i) => line(t.btWbNext(i + 2), x)).join('')}</div>`
        + (r.later.length ? `<div class="cc-btc"${r.total > r.gameTotal ? ` title="${esc(t.btWbGameTotal(num(r.gameTotal)))}"` : ''}>${esc(t.btWbTotal(r.later.length + 1, num(r.total)))}</div>` : '')
        + (r.stale ? `<div class="cc-btc cc-btlo">${t.btStale}</div>` : '');
    }
    else if (r?.none) body = `<div class="cc-btc">${t.btNoMons}</div>`;
    else if (r?.shut) body = `<div class="cc-btc">${t.btShut}</div>`;
    else if (r) {
      // The team in place with its chance; then, when another team does better, the best with Apply. With no team
      // winning there is no best to put in: the team in place says so. Which rows there are is settled by the team in
      // place when worked out (r.was, kept by Apply), so Apply changes what they hold and not the card's shape. The team
      // in place shows as the game holds it, those its rules leave out faded, who and why on hover; a fight shut now was
      // played as when it opens.
      // A best winning none of the runs but with moves set aside is offered as one winning some
      const sent = r.now?.uids || [], lost = !btDaily(f) && !r.best.wins && !r.best.ban, raid = f.kind === 'raid';
      const cut = new Map((r.now?.held || []).filter((u) => !sent.includes(u) && btMon(u)).map((u) => [u, btCutWhy(f, sent, u)]));
      // A raid's team is your two and its allies' pairs
      const team = (x) => (raid ? btTeamHTML(x.uids, null, btAlliesHTML(x.allies, r.allies)) : x === r.now ? btTeamHTML(x.held || x.uids, cut) : btTeamHTML(x.uids));
      const line = (label, x, end = '') => btLineHTML(label, btScoreHTML(f, x), team(x), end);
      const same = (x, y) => !!x && !!y && x.uids.join() === y.uids.join() && (!raid || x.allies.join() === y.allies.join());
      // The team the game sends changed since it was worked out, other than by Apply: the rows are of the team then
      let moved = false;
      try { moved = !!r.now && btTeamNow(f).join() !== r.now.uids.join(); } catch {}
      const base = 'was' in r ? r.was : r.now, split = !lost && !same(r.best, base), put = !moved && same(r.now, r.best);
      if (r.trained) rows += btHeadHTML(t.btLvNow);
      if (r.now) rows += line(t.btNow, r.now, split ? '' : lost ? quiet(t.btNoWin) : put ? (r.applied ? doneHTML(t.btApplied) : quiet(t.btSame)) : '');
      if (split || !r.now) rows += line(t.btBest, r.best, lost ? quiet(t.btNoWin) : put ? doneHTML(t.btApplied) : btApplyHTML(f, r.best.uids));
      if (r.trained) rows += btTrainedRowHTML(f, r, split);
      const notes = (r.when ? `<div class="cc-btc">${t.btAtOpen}</div>` : '') + (r.stale ? `<div class="cc-btc cc-btlo">${t.btStale}</div>` : '')
        + (moved ? `<div class="cc-btc cc-btlo">${t.btMoved}</div>` : '');
      rows += btBanHTML(f, r);
      body = notes + (r.plan ? btPlanHTML(f, r) : '');
    }
    // Not worked out (results go with the page): the bans Apply bans set on the team held, with Put back
    else if (btBanFight(f)) rows = btBanHTML(f, null);
    // A gym's leader's team, its levels on the sprites, under the level cap there, heading the rows
    if (f.kind === 'gym') rows = btLineHTML(t.btFoeTeam, `<span class="cc-btl">${esc(t.btCap(f.cap))}</span>`, `<span class="cc-ugsp">${btGymTeam(f).map(([id, lv]) => `<span class="cc-pic" title="${esc(`${rawName(id)} Lv.${lv}`)}">${spr(id, 30, 26)}<i class="cc-lvb">${lv}</i></span>`).join('')}</span>`) + rows;
    return `<div class="cc-bt"><div class="cc-bth"><span class="cc-sp">${img ? `<img src="${esc(img)}" width="28" height="28" alt=""${imgTip ? ` title="${esc(imgTip)}"` : ''}>` : icon != null ? spr(icon, 32, 28, shiny) : ''}</span>${badge}<span class="cc-btname"><b>${name}</b><small>${sub}</small></span>${cxBtn}${btn}</div>${rows ? `<div class="cc-btg">${rows}</div>` : ''}${body}</div>`;
  }
  // Apply for a team (which: the best, or a gym planner's trained one; with bans, Apply bans), waiting for the fight, run
  // or raid under way and for Pokémon out on an expedition, saying why on hover
  function btApplyHTML(f, uids, which = 'best', label = T().btApply, bans = false) {
    const t = T(), busy = btBusy(f), away = btAwayNote(uids), why = busy ? (f.kind === 'candy' ? t.btRunning : f.kind === 'raid' ? t.btRaidBusy : t.btFighting) : away;
    return `<button type="button" class="cc-radd" data-bt-apply="${esc(f.key)}"${which === 'best' ? '' : ` data-bt-which="${which}"`}${bans ? ' data-bt-bans="1"' : ''}${busy || away || btJob ? ' disabled' : ''}${why ? ` title="${esc(why)}"` : ''}>${label}</button>`;
  }
  // The moves the best team sets aside (btBanTry), as rows of the card under their own heading: its chance with them,
  // with each Pokémon cutting moves and the moves it keeps, then Apply bans (the team put in too) or, once they are set,
  // Put back; and its chance without, on the same runs (of their own, past those shown). Without, or with the fight not
  // worked out (r null), a row of the bans Apply bans set on the teams shown or held (banMine), with Put back. A move
  // named in the panel's language (its pack's moves), else as the game names it.
  const moveName = (k) => panelMoves()?.[k] || tr(NS.MOVES?.[k]?.name || k);
  function btBanHTML(f, r) {
    const t = T(), b = r?.best.ban, sep = lang === 'zh' ? '、' : ', ';
    const keeps = (list) => `<span class="cc-btkeeps">${list.map(([u, w]) => {
      const m = btMon(u), text = (w.k === 's' ? t.btBanKeepSt : t.btBanKeep)(w.keep.map(moveName).join(sep));
      return `<span class="cc-btkeep">${m ? sprRank(m) : ''}${esc(text)}</span>`;
    }).join('')}</span>`;
    const mine = banMine(r ? [...new Set([...(r.now?.held || r.now?.uids || []), ...r.best.uids])] : btHeld(f));
    const undo = mine.length ? `<button type="button" class="cc-radd" data-bt-unban="${esc(mine.join(' '))}">${t.btBanUndo}</button>` : '';
    if (!b) return mine.length ? btLineHTML(t.btBanMine, '', keeps(mine.map((u) => [u, banSet[u]])), undo, true) : '';
    const on = Object.entries(b.bans).every(([u, w]) => banSame(NS.Game.getMon(u)?.ban, w.ban));
    return btHeadHTML(t.btBanHead)
      + btLineHTML(t.btBanWith, btScoreHTML(f, { wins: b.wins, n: b.n }), keeps(Object.entries(b.bans)), on ? undo || doneHTML(t.btApplied) : btApplyHTML(f, r.best.uids, 'best', t.btBanSet, true), true)
      + btLineHTML(t.btBanWithout, btScoreHTML(f, { wins: b.was, n: b.n }), '<span></span>');
  }
  // A gym planner's teams trained to the level cap, under their own heading, as the card's rows at their levels now are:
  // the team in place's, when the team worked out with was not the best trained (kept through Apply, which makes the
  // best or the trained team the team in place, so the card keeps its rows), then the best trained; the team in place
  // alone when it is that team. Their Pokémon as they would be, each marked with the levels it still needs from where it
  // is now (its name and levels on hover); beside the best, Apply to put it in to be trained, or that it is the best;
  // the best team's own Apply serves when that row shows the same team
  function btTrainedRowHTML(f, r, bestShown) {
    const t = T(), cap = r.cap, x = r.trained, key = (y) => y?.uids.join();
    const pic = (m) => {
      const was = btMon(m.uid), from = Math.min(cap, +was?.level || cap), up = cap - from;
      const tip = `${was && was.id !== m.id ? t.btEvolved(rawName(was.id), rawName(m.id)) : rawName(m.id)} Lv.${from}${up ? ` → ${cap}` : ''}`;
      return `<span class="cc-pic" title="${esc(tip)}">${spr(m.id, 30, 26, !!m.shiny)}${shinyBadge(m)}${rankBadge(rankOf(m))}${up ? `<i class="cc-lvb cc-lvup">+${up}</i>` : ''}</span>`;
    };
    const row = (label, y, end = '') => btLineHTML(esc(label), btScoreHTML(f, y), `<span class="cc-ugsp">${y.mons.filter(Boolean).map(pic).join('')}</span>`, end);
    const base = 'was' in r ? r.was : r.now, inPlace = !!r.now && key(r.now) === key(x), dup = bestShown && key(r.best) === key(x);
    const end = inPlace ? (r.applied ? doneHTML(t.btApplied) : `<span class="cc-btc">${t.btSame}</span>`) : r.trainedNow && !dup ? btApplyHTML(f, x.uids, 'trained') : '';
    const held = base && key(base) !== key(x) ? (inPlace ? x : r.atCap?.[key(r.now)]) : null;
    return btHeadHTML(t.btTrained(cap)) + (held ? row(t.btNow, held) : '') + row(held || !inPlace ? t.btBest : t.btNow, x, end);
  }
  // Below a gym planner's teams: the catches recommended, each as met in the wild, with where and how often (as the
  // Pokédex says it) and the chance of the trained team with it in, what it adds on hover; each gift with a choice, its
  // options' chances, the best marked
  function btPlanHTML(f, r) {
    const t = T();
    if (!r.trained) return '';
    const how = (c) => (c.how.k === 'spot' ? spotText(c.how.s) : howMethodText(c.how)) + (c.chance ? ` · ${t.btCatchRate(Math.round(100 * c.chance))}` : '');
    const name = (x) => esc(x.mon.id === x.id ? rawName(x.id) : t.btEvolved(rawName(x.id), rawName(x.mon.id)));
    const item = (x, sub, tag = '', more = '') => `<span class="cc-pic">${spr(x.id, 30, 26)}</span><span class="cc-btpn"><b>${name(x)}${tag}</b>${sub ? `<small title="${esc(sub)}">${esc(sub)}</small>` : ''}</span>${btScoreHTML(f, x, more)}`;
    const sec = (head, items) => `<div class="cc-btsec"><div class="cc-btsh">${head}</div><div class="cc-btpk">${items}</div></div>`;
    let h = '';
    if (!r.full) h += r.catches?.length ? sec(t.btCatchHead, r.catches.map((c) => item(c, how(c), '', t.btGain(Math.round((100 * c.gain) / Math.max(1, c.n))))).join('')) : `<div class="cc-btc">${t.btCatchNone}</div>`;
    for (const g of r.gifts || []) h += sec(esc(t.btGiftHead(`${placeName(g.ch)} · ${tr(g.s.name)}`)), g.options.map((o) => item(o, '', o.id === g.best ? `<span class="cc-pill cc-good">${t.btBest}</span>` : '')).join(''));
    return h + (r.cut ? `<div class="cc-btc">${t.btPlanCut}</div>` : '');
  }
  // Today's draw on the game's Events page, heading its tab: the raids it can fall on, each region's boss today shiny
  // as the game shows it, the one drawn marked; whether a reroll is left, or was used
  function btDrawHTML(d) {
    const t = T();
    if (!d?.lane.length) return '';
    const tile = (x) => {
      const on = x.reg === d.drawn, where = t.btRaid(regionName(x.reg));
      return `<span${on ? ' class="cc-sel"' : ''} title="${esc(`${rawName(x.form)} · ${where}`)}">${spr(x.form, 30, 26, true)}<span><b>${nameOf(x.form)}</b><small>${esc(where)}${on ? ` · ${t.btDrawn}` : ''}</small></span></span>`;
    };
    const sub = [t.btDrawSub(d.lane.length), d.rerolled ? t.btDrawRerolled : d.reroll ? t.btDrawReroll : ''].filter(Boolean).join(' · ');
    return `<div class="cc-bt"><div class="cc-bth" title="${esc(t.btDrawTip)}"><span class="cc-sp"><img src="assets/ui/shiny-charm.png" width="28" height="28" alt=""></span><span class="cc-btname"><b>${t.btDraw}</b><small>${sub}</small></span></div><div class="cc-draw">${d.lane.map(tile).join('')}</div></div>`;
  }
  // Arceus with no fight to work out, as the game's Event page still shows it: caught this edition, the capture over
  // or the shield held, each with when the next edition starts, or the first edition to come once the game shows it;
  // the capture time left should its capture fight be missing. Nothing while the game knows of no edition.
  function btWbIdleHTML() {
    const t = T(), WB = NS.WorldBoss, S = NS.Game.S;
    let st, caught = false;
    try { if (!WB?.open?.()) return ''; st = WB.state(); caught = !!WB.caught(st); } catch { return ''; }
    if (!st || st.phase === 'soon' || st.phase === 'shield') return '';
    const loc = lang === 'zh' ? 'zh-CN' : 'en-US';
    const at = (ms) => { const d = new Date(ms); return `${d.toLocaleDateString(loc, { weekday: 'short' })} ${d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`; };
    let sub;
    if (st.phase === 'calm') {
      if (!st.next || !(S.wb?.live || S.seen?.[493] || S.dex?.[493])) return '';
      sub = t.btWbSoon(at(st.next));
    } else if (st.phase === 'capture' && !caught) sub = t.btWbCap(ugHM(st.captureEnd - gameNow()));
    else if (!st.next) return '';
    else sub = (caught ? t.btWbCaught : st.phase === 'gone' ? t.btWbGone : t.btWbOver)(at(st.next));
    return `<div class="cc-bt"><div class="cc-bth"><span class="cc-sp">${spr(493, 32, 28)}</span><span class="cc-btname"><b>${nameOf(493)}</b><small>${esc(sub)}</small></span></div></div>`;
  }
  // The Battles page: tabs for the kinds of fight (the game's Event page as one, the chapters' Mega Raids as one) and,
  // for legend zones and Elite legends, for the regions in the game's order, then the fights of the tab picked. A tab
  // holding the fight being worked out carries a dot, as the others wait. Today's draw heads the Events tab, there with
  // it alone before the game has drawn.
  function battleHTML() {
    const t = T(), fights = btFights(), kindOf = (f) => (btHub(f) ? 'raid' : f.kind === 'mch' ? 'mega' : f.kind);
    const draw = btRaidDraw(), views = BT_VIEWS.filter((v) => fights.some((f) => kindOf(f) === v) || (v === 'raid' && draw?.lane.length));
    if (!views.length) return `<div class="cc-sec cc-empty">${t.btNone}</div>`;
    const view = views.includes(btView) ? btView : views[0], job = btJob ? fights.find((f) => f.key === btJob.key) : null;
    const seg = (cls, attr, items, sel) => `<div class="cc-seg cc-wide cc-turns${cls}">${items.map(([k, label, busy]) => `<button type="button" ${attr}="${esc(k)}"${k === sel ? ' class="cc-sel"' : ''}${busy ? ' data-busy' : ''}>${label}</button>`).join('')}</div>`;
    let list = fights.filter((f) => kindOf(f) === view), regs = '';
    if (view === 'zone' || view === 'elite') {
      // The region picked last, else the one you are in, else the first
      const order = (NS.STORY.REGIONS || []).map((r) => r.key), rank = (k) => (order.includes(k) ? order.indexOf(k) : order.length);
      const keys = [...new Set(list.map((f) => f.reg))].sort((a, b) => rank(a) - rank(b));
      const reg = keys.includes(btReg) ? btReg : keys.includes(curRegion()) ? curRegion() : keys[0];
      if (keys.length > 1) regs = seg('', 'data-bt-reg', keys.map((k) => [k, esc(regionName(k)), job && kindOf(job) === view && job.reg === k]), reg);
      list = list.filter((f) => f.reg === reg);
    }
    // The selected tab names the card, so with tabs shown the card has no title: "?" sits beside the tabs and the card's
    // header holds only Work out all; with one kind of fight the card keeps its title
    const tabs = views.length > 1 ? `<div class="cc-btviews">${seg(' cc-views', 'data-bt-view', views.map((v) => [v, t.btTabs[v], job && kindOf(job) === v]), view)}${helpBtn('battle')}</div>` : '';
    const title = tabs ? '' : { raid: t.btRaids, zone: t.btLegends, elite: t.btElite, mega: t.btMega, league: t.btLeague, gym: t.btGyms }[view];
    // Work out all: the fights of this tab that can be worked out, in the list's order; while it runs, the one at and Stop
    const keys = list.filter((f) => !btOff(f)).map((f) => f.key);
    const all = btAll ? `<span class="cc-meta">${Math.min(btAll.at + 1, btAll.keys.length)}/${btAll.keys.length}</span><button type="button" class="cc-radd" data-bt-stop>${t.btStop}</button>`
      : keys.length > 1 ? `<button type="button" class="cc-radd" data-bt-all="${esc(keys.join(' '))}"${btJob ? ' disabled' : ''}>${t.btAll}</button>` : '';
    // The Mega and Legends tabs hold the least share of wins the queue goes into a chapter's Mega Raid with, or puts a
    // team in for a legend zone with (zoneTeamTick)
    const min = (view === 'mega' && list.some((f) => f.kind === 'mch')) || (view === 'zone' && list.length) ? raidMinHTML() : '';
    const head = tabs ? (all ? `<div class="cc-label"><span></span>${all}</div>` : '') : `<div class="cc-label"><span>${title}</span>${helpBtn('battle')}${all}</div>`;
    const unloaded = list.some(btUnloaded) ? `<div class="cc-btc cc-btnoday">${t.btNoDay}</div>` : '';
    // Arceus keeps its place after the draw when it has no fight to work out
    const wbIdle = view === 'raid' && !list.some((f) => f.kind === 'wb' || f.kind === 'wbz') ? btWbIdleHTML() : '';
    return `${tabs}<div class="cc-sec">${head}${min}${regs}${view === 'raid' ? btDrawHTML(draw) : ''}${wbIdle}${list.map(btRowHTML).join('')}${unloaded}</div>`;
  }

  // Eggs: the incubator, the next egg, and the next shiny egg of each tier
  function eggHTML() {
    const t = T(), v = eggView();
    if (!v) return `<div class="cc-sec cc-empty">${t.eggNoSave}</div>`;
    const hm = (ms) => { const m = Math.ceil(ms / 60000); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
    const card = (title, meta, body, tools = '') => `<div class="cc-sec"><div class="cc-label"><span>${title}</span>${meta ? `<span class="cc-meta">${meta}</span>` : ''}${tools}</div>${body}</div>`;
    const row = (sprite, name, line, tail = '') => `<li class="cc-qi cc-ri"><span class="cc-sp">${sprite}</span><span class="cc-qn"><b>${name}</b><small>${line}</small></span>${tail}</li>`;
    const shinyPill = `<span class="cc-pill cc-shiny">${t.eggShiny}</span>`;

    const inc = v.incubator.map((e) => {
      const pill = e.shiny === true ? shinyPill : e.shiny === false ? '' : `<span class="cc-pill">${t.eggPending}</span>`;
      const line = `${e.k === null ? '' : `#${e.k} · `}${e.ready ? `<span class="cc-okc">${t.eggReady}</span>` : hm(e.left)}`;
      return `<li class="cc-qi cc-ri"><span class="cc-sp">${spr(e.id, 32, 28, e.shiny === true)}</span><span class="cc-qn"><b>${nameOf(e.id)}</b><small>${line}</small>${
        e.ready ? '' : `<div class="cc-bar"><i style="width:${e.pct}%"></i></div>`}</span>${pill}</li>`;
    }).join('');
    let h = card(t.eggInc, v.hatched ? t.eggHatched(num(v.hatched)) : '', inc ? `<ol class="cc-q">${inc}</ol>` : `<div class="cc-empty">${t.eggIncEmpty}</div>`, helpBtn('eggs'));

    if (!v.nextEgg) h += card(t.eggNext, '', `<div class="cc-empty">${t.eggNoParent}</div>`);
    else {
      const e = v.nextEgg, meta = [v.gifts ? t.eggGifts(v.gifts) : '', v.charges ? t.eggBerry(v.charges) : ''].filter(Boolean).join(' · ');
      h += card(t.eggNext, meta, `<div class="cc-eggno"><b class="cc-big">#${e.k}</b></div><ol class="cc-q">${
        row(spr(e.species, 32, 28, !!e.shiny), nameOf(e.species), t.eggFrom(nameOf(e.parent)), e.shiny ? shinyPill : '')}</ol>`);
      // The next shiny egg of each tier, in its tier's colour, with what it takes in its tooltip
      if (!v.server) {
        const key = v.tiers.map((k, i) => `<div title="${esc(t.eggTierTips[i])}"><span><i class="cc-et${i}"></i>${t.eggTiers[i]}</span><b>${k == null ? '—' : `#${k}`}</b></div>`).join('');
        h += card(t.eggByTier, '', `<div class="cc-eggkey">${key}</div>`);
      }
    }
    // The eggs after the next one, who lays what, as the pachinko's grid draws its balls; rolled here, each with the
    // colour of what it takes to be shiny, and shiny when the parents and Belue charges in place make it so
    if (v.later.length) {
      const cells = v.later.map((e) => {
        const tip = `#${e.k} · ${rawName(e.species)} · ${t.eggFrom(rawName(e.parent))}${e.tier >= 0 ? ` · ${t.eggTierTips[e.tier]}` : ''}`;
        return `<span class="cc-cell cc-eggcell${e.shiny ? ' cc-eggshiny' : ''}" title="${esc(tip)}">${spr(e.species, 30, 26, !!e.shiny)}${
          e.tier >= 0 ? `<i class="cc-eggmark cc-et${e.tier}"></i>` : ''}<small>#${e.k}</small></span>`;
      }).join('');
      h += card(t.eggLater(v.later.length), '', `<div class="cc-grid cc-egggrid">${cells}</div>`);
    }
    // Battle Tower eggs: the shiny each hatches, those waiting in the order they open, then this week's still to win
    const tower = towerEggs();
    if (tower?.length) {
      const rows = tower.map((e) => row(spr(e.id, 32, 28, true), nameOf(e.id), e.won ? t.twEggWaiting : t.twEggAt(e.f), shinyPill)).join('');
      h += card(t.twEggs, '', `<ol class="cc-q">${rows}</ol>`, helpBtn('twEggs'));
    }
    return h;
  }

  // The page drawn anew goes into the panel in place: a node whose like is drawn at the same spot stays, taking the new
  // attributes and children (a sprite keeps its painted image), and only the rest is swapped, so the panel updates
  // without flashing and keeps what is under the pointer, focused or scrolled
  function morph(el, html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    patch(el, tpl.content);
  }
  function patch(to, from) {
    const olds = [...to.childNodes], news = [...from.childNodes];
    news.forEach((y, i) => {
      const x = olds[i];
      if (!x) to.appendChild(y);
      else if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName || (x.nodeType === 1 && ['spr', 'w', 'h'].some((k) => x.dataset[k] !== y.dataset[k]))) to.replaceChild(y, x);
      else if (x.nodeType !== 1) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; }
      else {
        // A sprite's image and size are its painting, not in the page drawn
        const painted = x.dataset.spr != null;
        for (const { name } of [...x.attributes]) if (!y.hasAttribute(name) && !(painted && (name === 'src' || name === 'style'))) x.removeAttribute(name);
        for (const { name, value } of [...y.attributes]) if (x.getAttribute(name) !== value) x.setAttribute(name, value);
        patch(x, y);
      }
    });
    for (let i = olds.length - 1; i >= news.length; i--) olds[i].remove();
  }
  // The queue's first entry still to get, for the status bar while nothing runs: its name, and where it is caught now
  function queueNext() {
    const e = queue.find((x) => !isDone(x));
    if (!e) return '';
    if (e.gem || e.cx) return qName(e);
    const on = (queuePlan().idx.get(qKey(e)) || []).filter((r) => r.on), here = ADV().chapter;
    return qName(e) + (on.some((r) => r.ch === here) ? ` ${T().offHere}` : on.length ? ` · ${spotWhere(on[0])}` : '');
  }
  // A replay's next move in the run under way, read as its tick reads it: the next target ahead (after targets), the
  // next item step that counts (after items), or the steps left to the set step (at step N); '' when nothing is ahead
  function replayAhead(t, mode, adv) {
    if (special(adv)) return '';
    if (mode === 'chapter') {
      const r = runInfo(picks), i = r.hits.findIndex((h, j) => j >= r.cur && h.length);
      return i < 0 ? '' : t.nextHit(rawName(r.hits[i][0]), i + 1, i - r.cur);
    }
    if (mode === 'items') {
      const r = itemRun(), i = r.nodes.findIndex((n, j) => j >= r.cur && r.wanted(n));
      return i < 0 ? '' : t.itemNext(i + 1, i - r.cur);
    }
    const nodes = Array.isArray(adv.nodes) ? adv.nodes : [], lg = leagueRooms(adv);
    const left = stepReplayAt(nodes) + 1 - (lg ? lg.before.length : 0) - Math.max(0, adv.node | 0);
    return left > 0 ? t.replayIn(left) : '';
  }
  // The status bar: what runs now and what comes next, led by its tab's icon with a state dot. Pause stops the hunt mode
  // and steering together and Resume brings them back; while nothing runs, its button starts the queue hunt
  function statusBar(t, mode) {
    const adv = NS && ADV(), fresh = !!notice && Date.now() - noticeAt < 20000;
    const running = !!(mode || shinyAuto), shiny = shinyAuto && (!!landing || !mode), replay = replayModes.includes(mode);
    const was = running ? null : lastMode, missing = !NS && document.readyState === 'complete', waiting = !NS || !adv || !NS.STORY?.CHAPTERS;
    let pending = 0;
    try { if (!waiting) pending = queue.filter((e) => !isDone(e)).length; } catch {}
    const title = shiny ? t.modeShiny : mode ? t.modes[replay ? 'replay' : mode] : was ? t.autoPaused : t.autoOff;
    const resumes = was && [was.mode && t.modes[replayModes.includes(was.mode) ? 'replay' : was.mode], was.shiny && t.modeShiny].filter(Boolean).join(' + ');
    let next = '', hunting = '';
    try { if (!running && !was && !waiting && pending) next = t.offNext(pending, queueNext()); } catch {}
    try { if (mode === 'queue' && !waiting) hunting = queueNext(); } catch {}
    const stopped = lockLost() ? t.tabLost : waiting ? '' : !rulesAccepted && running ? t.riskTitle
      : running && (adv.paused || document.hidden || catchUpOwed()) ? t.gamePaused : pausedByGuard ? t.paused : '';
    // With no live status, a replay says what comes next in this run (replayAhead) and the queue hunt its next entry;
    // failing that, a replay names its condition as the Auto card does. The mode buttons' tips keep the full sentences
    let ahead = '';
    try { if (replay && !status && !waiting) ahead = replayAhead(t, mode, adv); } catch {}
    const idle = shiny ? t.shinyWatch : ahead || (mode === 'steps' ? t.modeTips.steps(stepAt) : replay ? t.modes[mode]
      : mode ? hunting || t.modeTips[mode] : was ? t.lastRun(resumes) : next);
    const detail = stopped || (fresh && notice) || status || idle;
    const warn = !!stopped || fresh || (!shiny && mode === 'queue' && !queueEmpty && !zoneRun) || (mode === 'items' && !waiting && itemPaused(adv.chapter));
    els.run.parentElement.dataset.state = missing || lockLost() ? 'bad' : was ? 'paused' : warn ? 'warn' : running ? 'good' : 'off';
    els.run.dataset.owner = shiny || (was && !was.mode) ? 'shiny' : replay ? 'chapter' : 'queue';
    els.run.toggleAttribute('data-notice', !!stopped || fresh);
    const icon = shiny || (was && !was.mode) ? 'shiny' : replay || replayModes.includes(was?.mode) ? 'map' : 'ball';
    if (els.stateIcon.dataset.k !== icon) { els.stateIcon.dataset.k = icon; els.stateIcon.innerHTML = pxi(PX[icon], 28); hydrate(els.stateIcon); }
    const head = esc(title) + (running && shinyAuto && !shiny ? spark() : '');
    if (els.stateTitle.dataset.html !== head) { els.stateTitle.dataset.html = head; els.stateTitle.innerHTML = head; }
    statEl.textContent = detail;
    statEl.hidden = !detail;
    els.run.title = detail || title;
    const action = running ? t.pause : was ? t.resume : next ? t.modes.queue : '', label = `${running}:${action}`;
    els.power.hidden = !action;
    if (els.power.dataset.label !== label) { els.power.dataset.label = label; els.power.innerHTML = action ? ico(running ? 'pause' : 'play') + esc(action) : ''; }
    els.qCount.textContent = num(pending);
    els.qCount.hidden = !pending;
    els.qCount.parentElement.title = pending ? t.offNext(pending, '') : '';
  }
  let lastHtml = '', namesJob = null;
  function render(force) {
    if (!panel) return;
    const t = T(), mode = autoMode();
    panel.setAttribute('aria-label', t.title);
    panel.querySelectorAll('[data-l]').forEach((b) => b.classList.toggle('cc-sel', b.dataset.l === lang));
    for (const [k, label] of TABS) {
      const b = panel.querySelector(`[data-tab="${k}"]`);
      b.classList.toggle('cc-sel', k === tab);
      b.setAttribute('aria-label', t[label]);
    }
    panel.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t[el.dataset.t]; });
    panel.querySelectorAll('[data-ta]').forEach((el) => { const v = t[el.dataset.ta]; if (el.getAttribute('aria-label') !== v) el.setAttribute('aria-label', v); });
    panel.querySelectorAll('[data-for]').forEach((el) => { el.hidden = !el.dataset.for.split(' ').includes(tab); });
    panel.querySelector('[data-risk]').hidden = rulesAccepted && !showingRules;
    els.set.title = t.setTitle;
    els.set.setAttribute('aria-label', t.setTitle);
    // A newer version: the head's chip, and in the settings the version with links to update and to what's new; Check
    // now says so while it asks
    checkUpdate();
    const nv = newVersion();
    els.upd.hidden = !nv;
    if (nv) { els.upd.textContent = t.updChip(nv); els.upd.title = t.updTip(nv, VERSION); }
    els.ver.textContent = nv ? `${VERSION} → ${nv}` : `${VERSION}${update?.tag && !updateFailed ? ` · ${t.updLatest}` : ''}`;
    els.updNow.textContent = updateAsking ? t.updAsking : t.updNow;
    els.updNow.disabled = updateAsking;
    els.updRow.hidden = !nv;
    if (nv) els.updNotes.href = `https://github.com/${REPO}/releases/tag/${encodeURIComponent(update.tag)}`;
    qtop.hidden = !(tab === 'queue' || (tab === 'shiny' && shinyView === 'wild' && shSearchOpen));
    if (qtop.hidden) sugEl.hidden = true;
    if (tab === 'dex') dexControls();
    searchEl.placeholder = tab === 'shiny' ? t.shSearch : t.qSearch;
    formsEl.checked = searchForms;
    formsEl.parentElement.title = t.dexFormsTip;
    statusBar(t, mode);
    syncControls();
    if (!panel.classList.contains('cc-open') || dragging != null) return;
    // Names, then form labels for a language the game has not loaded: what is at hand is taken before drawing; a
    // download is waited on once and drawn when it brought something new
    const names = loadNames(lang);
    if (names !== namesJob) { namesJob = names; names.then((got) => { if (got) render(true); }); }

    let html;
    if (!NS) html = `<div class="cc-sec cc-empty">${document.readyState === 'complete' ? t.noHook : t.loading}</div>`;
    else if (!ADV() || !NS.STORY?.CHAPTERS) html = `<div class="cc-sec cc-empty">${t.loading}</div>`;
    else html = tab === 'queue' ? huntHTML() : tab === 'dex' ? (dexView === 'stones' ? stoneHTML() : dexHTML()) : tab === 'shiny' ? shinyTabHTML() : tab === 'slots' ? casinoHTML() : tab === 'mine' ? mineHTML() : tab === 'battle' ? battleHTML() : chapterHTML();
    if (force || html !== lastHtml) { morph(body, html); lastHtml = html; hydrate(body); }
  }

  function tick(force) {
    landing = holding = idling = runShiny = null;
    if (!ownsGameLock()) { cancelQueued(); if (pushAuto || pushPend) pushFail('lock'); if (lockLost()) status = T().tabLost; render(force === true); return; }
    status = '';
    if (NS && ADV() && NS.STORY?.CHAPTERS) {
      normQueue();
      try { trackPace(); } catch {}
      try { trackDrops(); } catch {}
      try { ugRecord(); } catch {}
      try { ugFromSync(); } catch {}
      try { pushTick(); } catch {}
      if (!document.hidden && !restoring && store.get(LOOP_KEY, null)) restoreLoops();
      // Waiting for the rules, nothing is steered: loops steering set to wait in go back all the same
      if (!rulesAccepted) { try { releaseLoops(); } catch {} }
      if (!rulesAccepted || restoring) { render(force === true); return; }
      if (document.hidden) { render(force === true); return; }   // the game is paused; onHide hands over to its own loop
      // The game plays the time away first, on the loops as they are while it runs: nothing is steered, switched or eaten meanwhile
      if (catchUpOwed()) { render(force === true); return; }
      // Shiny landing goes first: while it holds a run or moves for a shiny, the other modes wait, as they do while a
      // shiny is still due on this run
      if (shinyAuto) { try { landTick(); } catch { landing = null; } }
      if (shinyAuto && !landing) { try { runShiny = shinyOnRun(); } catch { runShiny = null; } }
      // On another screen at a gym yet to be beaten the game stops the adventure and plays the time away once you are
      // back, which nothing can steer: as for a hidden tab (onHide), a held shiny has the League looped meanwhile.
      // Otherwise steering holding no place puts your loops back.
      if (holding && advParked()) { try { idleLoops(holding.league); } catch {} }
      else if (!idling) { try { releaseLoops(); } catch {} }
      try { berryTick(); } catch { berryState = null; }
      let mode = null;
      try {
        normHome();
        mode = landing || runShiny ? null : stoneDue() ? 'stones' : homeDue() ? 'back' : autoMode();
        if (runShiny) { cancelQueued(); status = T().shDue(runShiny.live ? 0 : runShiny.i + 1); }
        else if (mode === 'stones') queueTick(true);
        else if (mode === 'back') homeTick();
        else if (mode === 'queue') queueTick();
        else if (mode === 'items') itemTick();
        else if (mode === 'steps') stepTick();
        else if (mode === 'chapter') {
          const adv = ADV();
          const species = special(adv) ? [] : chapterSpecies(adv.chapter);
          const r = runInfo(picks);
          chapterTick({ ...r, special: special(adv), targetNow: species.some((s) => s.on && picks.has(s.id)), phOnly: onlyPhenom(species, picks), chance: pickChance(species, picks) });
        }
      } catch (err) { /* keep the panel alive if the game changes shape */ }
      // The queue's target berry, then the berries kept going in the families it leaves
      try { huntTick(mode); } catch { huntState = null; }
      try { renewTick(huntState?.rules ? 'rare' : null); } catch { renewState = null; }
    }
    render(force === true);
  }

  const start = () => {
    const mount = () => {
      const root = document.getElementById('app');
      if (!root) return false;
      mountUI(root);
      setInterval(tick, 2000);
      setInterval(() => { if (NS) checkCatch(); }, 700);
      tick(true);
      return true;
    };
    if (!mount()) {
      const observer = new MutationObserver(() => { if (mount()) observer.disconnect(); });
      observer.observe(document.body, { childList: true });
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
});
