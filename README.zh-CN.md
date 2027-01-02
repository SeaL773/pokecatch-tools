<div align="center">

<img src="https://pokecatch-online.app/assets/items/poke-ball.png" width="72" alt="精灵球">

# PokeCatch 工具箱

**[Poke'Catch](https://pokecatch-online.app/) 的工具箱面板：自动重玩帮你抓，提前看到异色和游戏城的结果，每场对战前算好胜率。**

[English](README.md) · **简体中文**

<br>

[![安装 PokeCatch 工具箱](https://img.shields.io/badge/%E5%AE%89%E8%A3%85-PokeCatch%20%E5%B7%A5%E5%85%B7%E7%AE%B1-f4c430?style=for-the-badge&logo=tampermonkey&logoColor=f4c430&labelColor=1c2030)](https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/pokecatch-catch-compass.user.js)

![Tampermonkey](https://img.shields.io/badge/Tampermonkey-%E6%94%AF%E6%8C%81-45c4d9?style=flat-square)
![Violentmonkey](https://img.shields.io/badge/Violentmonkey-%E6%94%AF%E6%8C%81-45c4d9?style=flat-square)
![自动操作需手动开启](https://img.shields.io/badge/%E8%87%AA%E5%8A%A8%E6%93%8D%E4%BD%9C-%E9%9C%80%E6%89%8B%E5%8A%A8%E5%BC%80%E5%90%AF-8b7be8?style=flat-square)
[![版本](https://img.shields.io/github/v/release/SeaL773/pokecatch-tools?style=flat-square&color=4cc96a&label=%E7%89%88%E6%9C%AC)](https://github.com/SeaL773/pokecatch-tools/releases)
[![Stars](https://img.shields.io/github/stars/SeaL773/pokecatch-tools?style=flat-square&logo=github&color=f4c430)](https://github.com/SeaL773/pokecatch-tools/stargazers)
[![License](https://img.shields.io/github/license/SeaL773/pokecatch-tools?style=flat-square&color=6b7594)](LICENSE)

觉得好用的话，请到 [GitHub 点个 Star](https://github.com/SeaL773/pokecatch-tools)，让更多玩家找到它。

</div>

> [!WARNING]
> **按游戏规则，本工具属于作弊工具。** 从 Poke'Catch v0.6.0 起，替你玩、提前读取抽取结果都算作弊，本工具两样都有。一旦确认作弊，存档清零（账号保留）；再犯，或清零的存档又回来，永久封号。作弊得来的宝可梦拿去交换也算作弊。使用风险自负，另见[须知](#须知)。

## 功能一览

<table>
<tr>
<td width="33%" valign="top"><img src="docs/chapter-zh.png" width="100%" alt="本章页：路线上目标会出现的步加了金框，下面写着最后目标在第几步、还剩几步；再下面是可以折起来的本章宝可梦，两只设为目标"><p align="center"><b>本章</b><br>本章刷什么，目标在第几步</p></td>
<td width="33%" valign="top"><img src="docs/queue-zh.png" width="100%" alt="追捕页：最上面选关、重玩本章或追捕队列，下面是四只宝可梦的队列，每只写着去哪一章，右边是大约几场一遇"><p align="center"><b>追捕</b><br>自动重玩，按队列抓到为止</p></td>
<td width="33%" valign="top"><img src="docs/dex-zh.png" width="100%" alt="图鉴页：已收录的数量，每只宝可梦写着在哪一章、什么时段、大约几场一遇；最右边一列，已拥有的是绿色的球，还没有的是加入队列的 + 按钮"><p align="center"><b>图鉴</b><br>每只宝可梦怎么拿</p></td>
</tr>
<tr>
<td valign="top"><img src="docs/stones-zh.png" width="100%" alt="超级石页：每块超级石的获取途径，以及野生掉落还要赢几场，右边是加入队列的 + 按钮"><p align="center"><b>超级石</b><br>每块超级石在哪拿</p></td>
<td valign="top"><img src="docs/shiny-zh.png" width="100%" alt="异色页：下一只野生异色可以是哪几只，可以切换场次、按地区筛选，每只写着出现概率和在哪一章，带选定按钮"><p align="center"><b>异色</b><br>下一只异色可以是谁</p></td>
<td valign="top"><img src="docs/eggs-zh.png" width="100%" alt="孵蛋：各档下一颗异色蛋的编号，接下来 16 颗蛋各是谁，以及对战塔的蛋各孵出哪只异色"><p align="center"><b>孵蛋</b><br>接下来的蛋，哪颗是异色</p></td>
</tr>
<tr>
<td valign="top"><img src="docs/casino-zh.png" width="100%" alt="老虎机：每个倍率一张卡片，写着 777、BAR 和三连宝可梦还要几转"><p align="center"><b>老虎机</b><br>出什么，按你的钱哪个倍率最划算</p></td>
<td valign="top"><img src="docs/pachinko-zh.png" width="100%" alt="弹珠台：已经拿到的奖品，以及接下来每次进中间洞给什么，稀有的加了框"><p align="center"><b>弹珠台</b><br>中间洞接下来给什么</p></td>
<td valign="top"><img src="docs/pusher-zh.png" width="100%" alt="推币机：台面上每件奖品拿不拿得到，接下来的奖品和大奖，带设为目标按钮"><p align="center"><b>推币机</b><br>接下来的奖品，自动投币</p></td>
</tr>
<tr>
<td valign="top"><img src="docs/mining-zh.png" width="100%" alt="地下页：今天还能派几次，每一次按编号顺序写着栏位、通道、队伍、到第几层，以及会带回的晶洞、其他东西和钱，带应用按钮"><p align="center"><b>地下</b><br>每个栏位配好队伍，排好先后</p></td>
<td valign="top"><img src="docs/dayplan-zh.png" width="100%" alt="地下页的后面几轮：等所有栏位都回来再派，每一次写着栏位、可能去的通道图标（可能性大的在前，越小越暗）和队伍"><p align="center"><b>全天计划</b><br>今天每一次，一轮一轮排好</p></td>
<td valign="top"><img src="docs/geodes-zh.png" width="100%" alt="地下页的接下来的晶洞：今天剩下每一次从第几层出发、会出哪些晶洞，传说和至尊晶洞标出层数"><p align="center"><b>接下来的晶洞</b><br>今天剩下每一次会出什么</p></td>
</tr>
<tr>
<td valign="top"><img src="docs/gems-zh.png" width="100%" alt="地下页的晶洞接下来开出：每种晶洞接下来的宝石，比晶洞高一档或带超级石的加了框"><p align="center"><b>晶洞宝石</b><br>每种晶洞接下来开出什么</p></td>
<td valign="top"><img src="docs/battles-zh.png" width="100%" alt="对战页的开荒：下一个道馆的对手和等级上限，现在的等级和练到上限后的胜率，最佳队伍带应用按钮"><p align="center"><b>对战</b><br>胜率和最佳队伍</p></td>
<td valign="top"><img src="docs/elite-zh.png" width="100%" alt="对战页的精英：一个地区的传说和下一档精英，现在的队伍和最佳队伍的胜率，带应用按钮"><p align="center"><b>精英</b><br>每只传说下一档的胜率</p></td>
</tr>
<tr>
<td valign="top"><img src="docs/try-zh.png" width="100%" alt="对战卡片上的自定义模拟：改过一只的口味后，胜率、赢一场的时间和平均抓到的时间各是多少、原来是多少，下面是出战的队伍和这一只的等阶、口味"><p align="center"><b>自定义模拟</b><br>自己配队，看胜率变多少</p></td>
<td valign="top"><img src="docs/train-zh.png" width="100%" alt="自定义模拟里的找最值得练的：整个盒子里练哪几只提高最多，各换下谁、要多少材料，平均抓到能快多少，带试试按钮"><p align="center"><b>最值得练的</b><br>练哪只提高最多</p></td>
<td valign="top"><img src="docs/forecast-zh.png" width="100%" alt="游戏的标题画面：「继续」下面写着离线预测，几点后进去一定抓到火焰鸟的异色，还要等多久，几点以后不保证"><p align="center"><b>离线预测</b><br>几点后进去一定抓到</p></td>
</tr>
<tr>
<td valign="top"><img src="docs/shinydex-zh.png" width="100%" alt="图鉴页的异色图鉴：每个地区的加成、进度和再得几种会再涨，下面是选中的地区还缺的异色和补法"><p align="center"><b>异色图鉴</b><br>每个地区还缺哪些异色</p></td>
<td valign="top"><img src="docs/trade-zh.png" width="100%" alt="游戏的交换界面：顶上是接下来 24 小时的市场行情，每个报价下面写着几点会被接受，或者没人接、几点退回"><p align="center"><b>交换</b><br>报价的结果和 24 小时行情</p></td>
<td valign="top"><img src="docs/taste-zh.png" width="100%" alt="游戏的口味窗口：推荐的口味，接下来 5 颗彩虹方块各抽到什么，第几颗讨厌的口味对上、第几颗完全符合"><p align="center"><b>彩虹方块预测</b><br>接下来 5 颗抽到什么</p></td>
</tr>
</table>

有几个功能不太显眼：

| 功能 | 位置 | 作用 |
| --- | --- | --- |
| **自定义模拟** | 对战 · 算过的战斗 | 自己配一支队伍来打，没有的宝可梦也能试，写明每只的输出占比和命中率，存档不会变 |
| **找最值得练的** | 对战 · 自定义模拟 | 找出练得最少又能打赢的队伍，或者单独练哪一只提高最多；**只用手上的材料** 只找现有宝石和方块够用的 |
| **禁用招式** | 对战 · 算过的战斗 | 给出每只宝可梦该禁用或解禁的招式，**应用禁用** 设上，**还原禁用** 撤销 |
| **团体战重抽** | 对战 · 活动 | 每日异色团体战还没重抽时，就写出重抽会变成哪一只 |
| **离线预测** | 对战和标题画面 | 写出几点后点 **继续** 一定抓到，首领第几颗球抓到 |
| **交换** | 游戏的交换界面 | 写出每个报价几点成交或退回，挂异色前先看到接受率 |
| **彩虹方块预测** | 游戏的口味窗口 | 写出第几颗抽到 [PokeCatch Online 攻略站](https://eeeeeeeedison.github.io/pokecatch-online-guide/)推荐的口味 |
| **神奇糖果** | 游戏的糖果窗口，打开「也使用神奇糖果」 | 留给最费经验的等级用；拖动滑条，改从哪一级起用 |
| **挖矿记录** | 地下 · 最下面 | 每天派了哪些队伍、各走了哪几层、带回什么；点 **+N** 看全部 |

每个区块的 **?** 都有详细说明。

## 安装

1. 装一个油猴管理器：Chrome、Edge 这类浏览器用 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)；Firefox 和用它内核的浏览器用 Tampermonkey。安卓手机用 Edge 加 Tampermonkey；Firefox 和雨见（蓝、红两版）加 Tampermonkey 应该也能用。iPhone 和 iPad 用 Gear 浏览器，见下面的说明。
2. 点击 **[安装 PokeCatch 工具箱](https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/pokecatch-catch-compass.user.js)**，在管理器里确认；也可以从 [Greasy Fork](https://greasyfork.org/zh-CN/scripts/611549-pokecatch-tools) 安装。
3. 打开或刷新 [Poke'Catch](https://pokecatch-online.app/)，点右下角的红色工具箱。

> [!TIP]
> Chrome 或 Edge 装完没反应：打开扩展的详情页，开启 **允许用户脚本**（Allow User Scripts）。安卓版 Edge：在扩展列表里点管理器右边的 **⋮**，开启 **允许用户脚本**；没有这一项的话，点扩展页上方的设置按钮，开启开发者模式。然后重启浏览器。

> [!IMPORTANT]
> 在 Firefox 上，每次打开游戏，页面会加载两次：2026 年 12 月底起，游戏网站有了新的安全设置，Tampermonkey 只能在刚从网络加载的页面里启动插件，所以插件会让页面重新加载一次。红色工具箱偶尔没出现（多半在手机上），刷新一次就好。Violentmonkey 在 Firefox 上启动不了它；电脑上还可以用 [ScriptCat](https://addons.mozilla.org/firefox/addon/scriptcat/)（Firefox 要 154 或更新的版本；装好后点开 ScriptCat 的图标，点「请求权限」，再点「允许」，然后刷新游戏）。

> [!NOTE]
> **iPhone 和 iPad**：请用 [Gear](https://apps.apple.com/app/id1458962238)，它是自带脚本功能的浏览器，App Store 里免费。已经有玩家[反馈在 iPhone 上能正常使用](https://github.com/SeaL773/pokecatch-tools/issues/29)。先在原来的浏览器里登录游戏，让存档同步；再在 Gear 里打开上面的安装链接，装好插件；最后在 Gear 里打开游戏，登录同一个账号。Safari 加 Userscripts 也[有玩家能用](https://github.com/SeaL773/pokecatch-tools/issues/26)。不过 2026 年 12 月底起，因为游戏网站新的安全设置，Safari 里的 Stay 和 Tampermonkey 没法再启动插件，Userscripts 也可能启动不了，那就改用 Gear。遇到问题请到 [Issues](https://github.com/SeaL773/pokecatch-tools/issues) 说一声。

管理器会自动更新；**设置** 里能看到版本，点 **检查更新** 马上检查，改动见 [Releases](https://github.com/SeaL773/pokecatch-tools/releases)。想更快拿到更新：在 Tampermonkey 的 **设置** → **脚本更新** 里，把 **检查间隔** 设为 **每6小时**（看不到时先把 **配置模式** 改为 **高级**）。

## 自动操作

在 **追捕** 页最上面选模式：**关**、**重玩本章** 或 **追捕队列**。顶部状态条显示正在做什么；**暂停** 一次停住全部自动操作，吃果子和自动投币也停，点 **继续** 恢复。第一次使用前，先点面板里的 **我知道了**。

| 功能 | 位置 | 作用 |
| --- | --- | --- |
| **重玩本章** | 追捕 | 抓到目标、拿到道具或走过第 N 步后重玩；目标有几只时，抓到一只就接着追剩下的 |
| **追捕队列** | 追捕 | 去最合适的章节，按顺序拿完队列 |
| **精英 ✦** | 对战 · 精英 | 把精英 V 之后的异色传说、盖诺赛克各卡带的异色团体战，或传说超级团体战和阿尔宙斯的捕获战与 ✦ 加入队列；追捕队列换上最佳队伍反复打，直到抓到 |
| **抓传说前先刷球** | 追捕 | 先去扔得更快的地方（比如当天的团体战、传说超级团体战，或章节里固定出现、还没抓到的宝可梦）扔球，剩 3 颗左右再回来抓传说。默认关；页面要开着并放在前台 |
| **异色定位** | 异色 | 让下一只野生异色落在你选的那只上；这一轮还有异色要打时，其他模式等这一场打完 |
| **吃果子** | 追捕 · 果子 | 按目标吃稀有度果子；捕获果子能让传说提前抓到时，到时自动吃一颗；让增益果子保持生效，可以一直留够 7 小时；这里用不上的先不吃 |
| **自动喂靛莓果** | 异色 · 孵蛋 | 下一颗蛋只差靛莓果就是异色时，马上喂一颗 |
| **自动投币** | 游戏城 · 推币机 | 按落点投币，推你设为目标的奖品 |

除了喂靛莓果，每次操作随机间隔 1.5–4 秒，用的都是游戏自己的按钮。

## 须知

- **会留下记录。** 游戏同步的存档里记着每一轮、每件道具和每只捕获。
- **撤回也有记录。** 存档里留着最近几次交换，撤回也在其中：只撤回没人接的报价，在那里看得出来。
- **可能显眼。** 重玩比手动快得多，随机等待也掩盖不了；异色定位会反复重开章节。
- **看得到。** 脚本的钩子、面板和它的字体、加进游戏窗口的内容（图鉴卡片上的按钮、口味窗口里的预测、糖果窗口里的滑条、交换界面里的市场行情和报价结果、标题画面上的离线预测）和存储键，页面上的任何代码都看得到。
- **不作保证。** 服务器检查什么，客户端看不到；不保证不会被检测或处罚。
- **服务器警告。** 游戏显示带封号倒计时的红色横幅时，脚本不会自行停用，是否继续由你决定。

## 隐私

- **不自己改存档。** 变化都走游戏自己的功能；**应用** 按钮像游戏的选队界面一样设队伍，**应用禁用** 像游戏的招式界面一样设禁用。
- **只给建议的地方只给建议。** 老虎机和弹珠台从不转动；推币机只在 **自动投币** 打开时投币；地下从不派遣；对战在沙盒里的存档副本上计算，副本不存档也不上传。
- **只用自己的键。** 设置和队列存在 `cc-*` 下，另有几个和孵蛋观星共用的键。
- **网络。** 只访问游戏自己的文件，外加检查新版本。检查时只读插件文件开头的说明（最新版本号，和核对过的游戏构建），不下载运行任何代码：从 GitHub 装的向 GitHub 查，自动检查最多每 6 小时一次，因游戏更新停用时每 5 分钟一次；从 Greasy Fork 装的只向 Greasy Fork 查，自动检查最多一天一次。游戏网站只让页面访问它自己，所以由油猴管理器代查，不带 Cookie：插件的 `GM_xmlhttpRequest` 权限就是为此要的，只访问 `raw.githubusercontent.com`（GitHub）和 `update.greasyfork.org`（Greasy Fork）这两个地址。Tampermonkey 和 ScriptCat 会先问你让不让插件访问这个地址，只在你点 **检查更新** 时才问；只临时允许的话，过期后会自己再问。选 **总是允许**（ScriptCat 选 **永久**，再点 **允许**），之后插件就按上面的间隔自己查；拒绝的话，下次点之前都不再查。Violentmonkey 不问，一开始就自己查。没有统计。
- **只在核对过的构建上运行。** 游戏更新后先停用，只在页面顶部显示一条提示，直到这次更新核对完。更新没影响到插件的话，检查新版本时查到这一点，再刷新游戏，装着的版本就能继续用；影响到了，就等适配的新版，提示里有更新链接。

## 常见问题

- **游戏更新后按钮不见了：** 一般半小时内就会核对好这次更新，照页面顶部的提示做：要么刷新游戏就能用，要么点 **更新插件**，装好后刷新。提示里有 **检查更新** 按钮的话，点一下，再允许插件访问管理器问的那个地址（见 [隐私](#隐私) 里的 **网络**）。之后，从 GitHub 装的，提示每 5 分钟查一次，有结果就告诉你；从 Greasy Fork 装的一天只自动查一次，过一会儿再点一次 **检查更新**。
- **游戏开着时才装的：** 刷新一下游戏。
- **提示说它比游戏晚启动了：** 按 Ctrl+F5 刷新游戏（Mac 按 Cmd+Shift+R）；手机上关掉这个标签页，再重新打开游戏。用 Violentmonkey 经常这样的话，在 **设置** → **高级** 里打开 **同步 page 模式**。
- **Firefox 上提示没有启动：** 请用 Tampermonkey，不要用 Violentmonkey，并让它「设置」里「安全」一栏的选项保持默认；见 [安装](#安装)。
- **没有按钮也没有提示：** 手机上，先看管理器里插件有没有开启，再看 **允许用户脚本** 有没有打开（见 [安装](#安装)）；X浏览器多半启动不了它（它限制脚本的大小），请改用 Edge 加 Tampermonkey。电脑上，按 F12 打开 **控制台**（Console），以 `[PokeCatch Tools` 开头的那一行写着停用的原因和装的版本。反馈问题时请附上。
- **哪里不对劲：** 点 **设置** 里的 **复制诊断信息**，贴到反馈里。里面是版本、打开的开关和出错的位置，不含存档。
- **游戏在另一个标签页打开了：** 只有拿到游戏的那个标签页能用，另一个标签页的面板不保存改动。
- **原来装的是按图索骥：** 不用管，更新时自动改名，设置、目标和队列都保留。
- **原来装的是孵蛋观星：** 卸载它，改用 **孵蛋**。
- 还有别的问题？请[提 issue](https://github.com/SeaL773/pokecatch-tools/issues)。

## 开发

源码在 `src/`，`node build.mjs` 把它们按文件名顺序拼成 `pokecatch-catch-compass.user.js`，并去掉许可证以外的整行注释：脚本越小，越能赶在游戏之前启动。看代码、改代码都在 `src/` 里，不要直接改这个文件。需要 Node 24，不用装别的依赖。

| 命令 | 作用 |
| --- | --- |
| `node build.mjs` | 重新生成脚本；`--check` 只检查它和源码是否一致 |
| `node build.mjs --version X.Y.Z --build <构建>` | 改版本号，写上核对过的游戏构建 |
| `node --test tests/*.test.mjs` | 单元测试 |
| `python3 tools/fonts.py && node build.mjs` | 重新生成面板字体 `src/285-fonts.js` 并构建脚本；测试报缺字时运行。第一次运行会自动下载原始字体。需要 Python 3 和 `fonttools`、`brotli` |
| `node tests/parity.mjs` | 在无头 Chrome 里打开游戏，用新存档和随机队伍把同一场对战在游戏和本脚本里各打一遍，结果必须一致。只发 GET 请求 |

## 许可证

[MIT](LICENSE) © 2026-2027 [SeaL773](https://github.com/SeaL773)

可以使用、修改、转发或出售本脚本。任何副本和改版都必须保留版权和许可证声明，也请注明原作者并附上本仓库链接。

面板字体取自 [Fusion Pixel（缝合像素字体）](https://github.com/TakWolf/fusion-pixel-font)和 [Jersey 10、Jersey 15](https://github.com/scfried/soft-type-jersey)，按 SIL Open Font License 1.1 授权，全文见 [`licenses/fonts`](licenses/fonts)。

---

<div align="center">
<sub>作者 <a href="https://github.com/SeaL773">SeaL773</a>。与 Poke'Catch、任天堂、Game Freak 及 The Pokémon Company 无关。</sub>
</div>
