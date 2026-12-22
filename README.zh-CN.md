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
<td width="33%" valign="top"><img src="docs/chapter-zh.png" width="100%" alt="本章页：路线上目标会出现的步加了金框，下面写着最后目标在第几步、还剩几步；本章宝可梦里两只设为目标"><p align="center"><b>本章</b><br>本章刷什么，目标在第几步</p></td>
<td width="33%" valign="top"><img src="docs/queue-zh.png" width="100%" alt="追捕页：自动卡片里的关、重玩本章、追捕队列三个模式，下面是四只宝可梦的队列"><p align="center"><b>追捕</b><br>自动重玩，按队列抓到为止</p></td>
<td width="33%" valign="top"><img src="docs/dex-zh.png" width="100%" alt="图鉴页：已拥有的数量，每只宝可梦写着在哪一章、什么时段、大约几场一遇，还没有的带加入按钮"><p align="center"><b>图鉴</b><br>每只宝可梦怎么拿</p></td>
</tr>
<tr>
<td valign="top"><img src="docs/stones-zh.png" width="100%" alt="超级石页：每块超级石的获取途径，以及野生掉落还要赢几场，带加入按钮"><p align="center"><b>超级石</b><br>每块超级石在哪拿</p></td>
<td valign="top"><img src="docs/shiny-zh.png" width="100%" alt="异色页：下一只野生异色可以是哪几只，按场次切换，每只写着出现概率，带选定按钮"><p align="center"><b>异色</b><br>下一只异色可以是谁</p></td>
<td valign="top"><img src="docs/eggs-zh.png" width="100%" alt="孵蛋：各档下一颗异色蛋的编号，接下来 16 颗蛋各是谁，以及对战塔的蛋各孵出哪只异色"><p align="center"><b>孵蛋</b><br>接下来的蛋，哪颗是异色</p></td>
</tr>
<tr>
<td valign="top"><img src="docs/casino-zh.png" width="100%" alt="老虎机：每个倍率一张卡片，写着 777、BAR 和三连宝可梦还要几转"><p align="center"><b>老虎机</b><br>出什么，按你的钱哪个倍率最划算</p></td>
<td valign="top"><img src="docs/pachinko-zh.png" width="100%" alt="弹珠台：已经拿到的奖品，以及接下来每次进中间洞给什么，稀有的加了框"><p align="center"><b>弹珠台</b><br>中间洞接下来给什么</p></td>
<td valign="top"><img src="docs/pusher-zh.png" width="100%" alt="推币机：台面上哪些奖品正在推、哪些拿不到了，接下来的奖品和大奖，带设为目标按钮"><p align="center"><b>推币机</b><br>接下来的奖品，自动投币</p></td>
</tr>
<tr>
<td valign="top"><img src="docs/mining-zh.png" width="100%" alt="地下页：今天还能派几次，每一次按编号顺序写着栏位、通道和队伍"><p align="center"><b>地下</b><br>每个栏位配好队伍，排好先后</p></td>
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
<td valign="top"><img src="docs/train-zh.png" width="100%" alt="自定义模拟里的找最值得练的：练哪几只、喂什么口味提高明显，各要多少方块，平均抓到能快多少，带试试按钮"><p align="center"><b>最值得练的</b><br>练哪只提高最多</p></td>
<td valign="top"><img src="docs/forecast-zh.png" width="100%" alt="游戏的标题画面：「继续」下面写着离线预测，几点后进去一定抓到火焰鸟的异色，还要等多久，几点以后不保证"><p align="center"><b>离线预测</b><br>几点后进去一定抓到</p></td>
</tr>
<tr>
<td valign="top"><img src="docs/shinydex-zh.png" width="100%" alt="图鉴页的异色图鉴：每个地区的加成、进度和再得几种会再涨，下面是选中的地区还缺的异色和补法"><p align="center"><b>异色图鉴</b><br>每个地区还缺哪些异色</p></td>
<td valign="top"><img src="docs/trade-zh.png" width="100%" alt="游戏的交换界面：顶上是接下来 24 小时的市场行情，每个报价下面写着几点会被接受，或者没人接、几点退回"><p align="center"><b>交换</b><br>报价的结果和 24 小时行情</p></td>
<td valign="top"><img src="docs/taste-zh.png" width="100%" alt="游戏的口味窗口：推荐的口味，接下来 5 颗彩虹方块各抽到什么，第几颗讨厌的口味对上、第几颗完全符合"><p align="center"><b>彩虹方块预测</b><br>接下来 5 颗抽到什么</p></td>
</tr>
</table>

**地下** 页还给出每支队伍确切的层数和战利品。**对战** 页还能算还没抓到的游荡神兽（在 **传说** 里），并给出值得禁用的招式（打一场战斗用的，以及让对战塔打得更高的），点 **应用禁用** 设一次，**还原禁用** 撤销。每个胜率旁边写着模拟的局数，受天气影响的还写着按什么天气算；情况变了，卡片会提示重新计算。道馆和游荡神兽的 **应用** 换的是主队伍，点 **还原原来的队伍** 就换回来；**开荒** 只在还有道馆或冠军没打时显示。每个区块的 **?** 都有详细说明。

算过的战斗，卡片上有 **自定义模拟**：自己配一支队伍来打这一场，可以换人（盒子里没有的也行），也可以改每只的等阶、口味、等级和是否异色。换人的盒子可以翻页，能只看异色、收藏、没有的或某个属性，也能搜索，排序跟游戏盒子一样。改完马上看到胜率、赢一场要多久，打异色传说时还有平均多久抓到，下面写着改之前是多少。**找最值得练的** 会逐项替你试，列出在这一场里提高明显的，以及各要多少宝石和方块。存档不会变。

**图鉴** 里还有 **异色图鉴**：每个地区的加成、再得几种会再涨，以及选中的地区还缺哪些异色：先是手上的异色进化就能补的，再是野外能抓的（一只能补的种数多的在前，点按钮设为异色目标），最后是孵蛋和其他途径。

**追捕** 和 **异色** 的搜索框，中文名和英文名都能搜。移除队列里的一项、排序队列或清零掉落统计后，8 秒内可以在弹出的提示里点 **撤销**。

游戏自己的 **口味** 窗口里还多一块 **彩虹方块预测**：[PokeCatch Online 攻略站](https://eeeeeeeedison.github.io/pokecatch-online-guide/)推荐的口味，接下来 5 颗彩虹方块各抽到什么，以及第几颗讨厌的口味对上、第几颗完全符合。

游戏自己的 **交换** 界面里，每个报价下面写着它的结果和时间：挂出的那一刻游戏就定好了。没人接的异色报价到期连同手续费退回，在那之前一直占着当天的一次异色交换；撤回能空出来，但手续费不退。挂异色换指定的宝可梦时，还会写出具体的接受率，它取决于需求和挂着期间的市场热度；接下来一天里有明显更好的时间，也会写出来。界面顶上还有接下来 24 小时的市场行情，所有玩家都一样。

停在传说区域（包括 ✦ 和传说超级团体战的捕获）、阿尔宙斯的捕获、每日团体战、章节的超级团体战，或者对战塔、糖果工厂的一局里离开，回来时游戏会补打离开的时间，最多 8 小时。**对战** 里这一场的卡片上有 **离线预测**，能抓的还写着离线 8 小时抓到的机会（8 小时内就关门的，写关门前的机会）；点那里的按钮（或者自己关掉、刷新页面），游戏的 **标题画面** 会在「继续」下面写出几点后进去一定抓到、最晚几点，章节的超级团体战写的是一定拿到石头：提前进就作废，离开超过 8 小时或者关了门就不保证。塔和工厂写的是这一局几点打完、到第几层。有三只以上宝可梦速度一样时，谁先出手是随机的，算不准，那里会写明是哪几只，换掉一只就行。还没抓到的游荡神兽可能来改变天气的地方，也算不准。精英 I–V、联盟和章节本身没有预测：前两种游戏离线时不打；章节里会不会遇到成群的宝可梦、游荡神兽去了哪里，要等你回来才随机。

**对战** 和 **地下** 页的战斗用照搬游戏对战代码的模拟来算，边算边和游戏本身的结果核对（对不上就停用，改用游戏的），算队伍快了几倍。每个胜率下面写着按现在的游戏速度赢一场要多久。两支队伍打得一样好时，优先用有异色的那支。队列反复刷的战斗里，少几只（甚至只剩一只）的队伍只要赢得一样多、打得更快，就推荐它：传说区域的 Boss 同时对付全队，带几只它的血量都一样，明显弱于其他成员的那只只会拖慢速度。

## 安装

1. 装一个油猴管理器：[Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)。手机上用能装它的浏览器，比如安卓上的 Firefox。
2. 点击 **[安装 PokeCatch 工具箱](https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/pokecatch-catch-compass.user.js)**，在管理器里确认；也可以从 [Greasy Fork](https://greasyfork.org/zh-CN/scripts/611549-pokecatch-tools) 安装。
3. 打开或刷新 [Poke'Catch](https://pokecatch-online.app/)，点右下角的红色工具箱。

> [!TIP]
> Chrome 或 Edge 装完没反应：打开扩展的详情页，开启 **允许用户脚本**（Allow User Scripts）。

管理器会自动更新；**设置** 里能看到版本，点 **检查更新** 马上检查，改动见 [Releases](https://github.com/SeaL773/pokecatch-tools/releases)。想更快拿到更新：在 Tampermonkey 的 **设置** → **脚本更新** 里，把 **检查间隔** 设为 **每6小时**（看不到时先把 **配置模式** 改为 **高级**）。

## 自动操作

在 **追捕** 页的 **自动** 卡片里选模式。顶部状态条显示正在做什么；**暂停** 一次停住全部自动操作，吃果子和自动投币也停，点 **继续** 恢复。第一次使用前，先点面板里的 **我知道了**。

| 功能 | 位置 | 作用 |
| --- | --- | --- |
| **重玩本章** | 追捕 · 自动 | 抓到目标、拿到道具或走过第 N 步后重玩；目标有几只时，抓到一只就接着追剩下的 |
| **追捕队列** | 追捕 · 自动 | 去最合适的章节，按顺序拿完队列 |
| **精英 ✦** | 对战 · 精英 | 把精英 V 之后的异色传说，或盖诺赛克各卡带的异色团体战加入队列；追捕队列换上最佳队伍反复打，直到抓到 |
| **异色定位** | 异色 | 让下一只野生异色落在你选的那只上；这一轮还有异色要打时，其他模式等这一场打完 |
| **吃果子** | 追捕 · 果子 | 按目标吃稀有度果子，让增益果子保持生效；这里用不上的先不吃 |
| **自动投币** | 游戏城 · 推币机 | 按落点投币，推你设为目标的奖品 |

每次操作随机间隔 1.5–4 秒，用的都是游戏自己的按钮。

## 须知

- **会留下记录。** 游戏同步的存档里记着每一轮、每件道具和每只捕获。
- **撤回也有记录。** 存档里留着最近几次交换，撤回也在其中：只撤回没人接的报价，在那里看得出来。
- **可能显眼。** 重玩比手动快得多，随机等待也掩盖不了；异色定位会反复重开章节。
- **看得到。** 脚本的钩子、面板、加进游戏窗口的内容（图鉴卡片上的按钮、口味窗口里的预测、交换界面里的市场行情和报价结果、标题画面上的离线预测）和存储键，页面上的任何代码都看得到。
- **不作保证。** 服务器检查什么，客户端看不到；不保证不会被检测或处罚。
- **服务器警告。** 游戏显示带封号倒计时的红色横幅时，脚本不会自行停用，是否继续由你决定。

## 隐私

- **不自己改存档。** 变化都走游戏自己的功能；**应用** 按钮像游戏的选队界面一样设队伍，**应用禁用** 像游戏的招式界面一样设禁用。
- **只给建议的地方只给建议。** 老虎机和弹珠台从不转动；推币机只在 **自动投币** 打开时投币；地下从不派遣；对战在沙盒里的存档副本上计算，副本不存档也不上传。
- **只用自己的键。** 设置和队列存在 `cc-*` 下，另有几个和孵蛋观星共用的键。
- **网络。** 只访问游戏自己的文件，外加检查新版本。检查时只读插件文件开头的说明（最新版本号，和核对过的游戏构建），不下载运行任何代码：从 GitHub 装的向 GitHub 查，最多每 6 小时一次，因游戏更新停用时每 5 分钟一次；从 Greasy Fork 装的只向 Greasy Fork 查，最多一天一次。没有统计；`@grant none`。
- **只在核对过的构建上运行。** 游戏更新后先停用，只在页面顶部显示一条提示，直到这次更新核对完。更新没影响到插件的话，装着的版本不用动，刷新游戏就能继续用；影响到了，就等适配的新版，提示里有更新链接。

## 常见问题

- **游戏更新后按钮不见了：** 一般半小时内就会核对好这次更新，照页面顶部的提示做：要么刷新游戏就能用，要么点 **更新插件**，装好后刷新。从 GitHub 装的，提示每 5 分钟查一次，有结果就告诉你；从 Greasy Fork 装的一天只查一次，过一会儿自己点 **更新插件** 看看。
- **游戏开着时才装的：** 刷新一下游戏。
- **提示说它比游戏晚启动了：** 刷新游戏。提示还在的话：Firefox 上的 Tampermonkey，打开 **设置**，把 **配置模式** 改为 **高级**，再在 **安全** 里把 **Content Script API** 设为默认的 **UserScripts API**（设成 **UserScripts API Dynamic** 的话，它要等游戏加载完才启动），点 **保存**；Violentmonkey 在 **设置** → **高级** 里打开 **同步 page 模式**。
- **没有按钮也没有提示：** 按 F12 打开 **控制台**（Console），以 `[PokeCatch Tools` 开头的那一行写着停用的原因和装的版本。反馈问题时请附上。
- **哪里不对劲：** 点 **设置** 里的 **复制诊断信息**，贴到反馈里。里面是版本、打开的开关和出错的位置，不含存档。
- **游戏在另一个标签页打开了：** 只有拿到游戏的那个标签页能用，另一个标签页的面板不保存改动。
- **原来装的是按图索骥：** 不用管，更新时自动改名，设置、目标和队列都保留。
- **原来装的是孵蛋观星：** 卸载它，改用 **孵蛋**。
- 还有别的问题？请[提 issue](https://github.com/SeaL773/pokecatch-tools/issues)。

## 开发

源码在 `src/`，`node build.mjs` 把它们按文件名顺序拼成 `pokecatch-catch-compass.user.js`，改源码，不要直接改这个文件。需要 Node 24，不用装别的依赖。

| 命令 | 作用 |
| --- | --- |
| `node build.mjs` | 重新生成脚本；`--check` 只检查它和源码是否一致 |
| `node build.mjs --version X.Y.Z --build <构建>` | 改版本号，写上核对过的游戏构建 |
| `node --test tests/runtime.test.mjs` | 单元测试 |
| `node tests/parity.mjs` | 在无头 Chrome 里打开游戏，用新存档和随机队伍把同一场对战在游戏和本脚本里各打一遍，结果必须一致。只发 GET 请求 |

## 许可证

[MIT](LICENSE) © 2026 [SeaL773](https://github.com/SeaL773)

可以使用、修改、转发或出售本脚本。任何副本和改版都必须保留版权和许可证声明，也请注明原作者并附上本仓库链接。

---

<div align="center">
<sub>作者 <a href="https://github.com/SeaL773">SeaL773</a>。与 Poke'Catch、任天堂、Game Freak 及 The Pokémon Company 无关。</sub>
</div>
