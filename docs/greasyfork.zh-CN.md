**[Poke'Catch](https://pokecatch-online.app/) 的工具箱面板：自动重玩帮你抓，提前看到异色和游戏城的结果，每场对战前算好胜率。**

> **按游戏规则，本工具属于作弊工具。** 从 Poke'Catch v0.6.0 起，替你玩、提前读取抽取结果都算作弊，本工具两样都有。一旦确认作弊，存档清零（账号保留）；再犯，或清零的存档又回来，永久封号。作弊得来的宝可梦拿去交换也算作弊。使用风险自负，另见下面的须知。

源代码、更新说明和问题反馈：[github.com/SeaL773/pokecatch-tools](https://github.com/SeaL773/pokecatch-tools)。觉得好用的话，请到那里点个 Star，让更多玩家找到它。

## 功能一览

<table>
<tr>
<td width="33%"><img src="https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/docs/chapter-zh.png" width="100%" alt="本章页：路线上目标会出现的步加了金框，下面写着最后目标在第几步、还剩几步；再下面是可以折起来的本章宝可梦，两只设为目标"><br><b>本章</b><br>本章刷什么，目标在第几步</td>
<td width="33%"><img src="https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/docs/queue-zh.png" width="100%" alt="追捕页：最上面选关、重玩本章或追捕队列，下面是四只宝可梦的队列，每只写着去哪一章，右边是大约几场一遇"><br><b>追捕</b><br>自动重玩，按队列抓到为止</td>
<td width="33%"><img src="https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/docs/dex-zh.png" width="100%" alt="图鉴页：已收录的数量，每只宝可梦写着在哪一章、什么时段、大约几场一遇；最右边一列，已拥有的是绿色的球，还没有的是加入队列的 + 按钮"><br><b>图鉴</b><br>每只宝可梦怎么拿</td>
</tr>
<tr>
<td><img src="https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/docs/stones-zh.png" width="100%" alt="超级石页：每块超级石的获取途径，以及野生掉落还要赢几场，右边是加入队列的 + 按钮"><br><b>超级石</b><br>每块超级石在哪拿</td>
<td><img src="https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/docs/shiny-zh.png" width="100%" alt="异色页：下一只野生异色可以是哪几只，可以切换场次、按地区筛选，每只写着出现概率和在哪一章，带选定按钮"><br><b>异色</b><br>下一只异色可以是谁</td>
<td><img src="https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/docs/eggs-zh.png" width="100%" alt="孵蛋：各档下一颗异色蛋的编号，接下来 16 颗蛋各是谁，以及对战塔的蛋各孵出哪只异色"><br><b>孵蛋</b><br>接下来的蛋，哪颗是异色</td>
</tr>
<tr>
<td><img src="https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/docs/casino-zh.png" width="100%" alt="老虎机：每个倍率一张卡片，写着 777、BAR 和三连宝可梦还要几转"><br><b>老虎机</b><br>出什么，按你的钱哪个倍率最划算</td>
<td><img src="https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/docs/pachinko-zh.png" width="100%" alt="弹珠台：已经拿到的奖品，以及接下来每次进中间洞给什么，稀有的加了框"><br><b>弹珠台</b><br>中间洞接下来给什么</td>
<td><img src="https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/docs/pusher-zh.png" width="100%" alt="推币机：台面上每件奖品拿不拿得到，接下来的奖品和大奖，带设为目标按钮"><br><b>推币机</b><br>接下来的奖品，自动投币</td>
</tr>
<tr>
<td><img src="https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/docs/mining-zh.png" width="100%" alt="地下页：今天还能派几次，每一次按编号顺序写着栏位、通道、队伍、到第几层，以及会带回的晶洞、其他东西和钱，带应用按钮"><br><b>地下</b><br>每个栏位配好队伍，排好先后</td>
<td><img src="https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/docs/dayplan-zh.png" width="100%" alt="地下页的后面几轮：等所有栏位都回来再派，每一次写着栏位、可能去的通道图标（可能性大的在前，越小越暗）和队伍"><br><b>全天计划</b><br>今天每一次，一轮一轮排好</td>
<td><img src="https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/docs/geodes-zh.png" width="100%" alt="地下页的接下来的晶洞：今天剩下每一次从第几层出发、会出哪些晶洞，传说和至尊晶洞标出层数"><br><b>接下来的晶洞</b><br>今天剩下每一次会出什么</td>
</tr>
<tr>
<td><img src="https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/docs/gems-zh.png" width="100%" alt="地下页的晶洞接下来开出：每种晶洞接下来的宝石，比晶洞高一档或带超级石的加了框"><br><b>晶洞宝石</b><br>每种晶洞接下来开出什么</td>
<td><img src="https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/docs/battles-zh.png" width="100%" alt="对战页的开荒：下一个道馆的对手和等级上限，现在的等级和练到上限后的胜率，最佳队伍带应用按钮"><br><b>对战</b><br>胜率和最佳队伍</td>
<td><img src="https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/docs/elite-zh.png" width="100%" alt="对战页的精英：一个地区的传说和下一档精英，现在的队伍和最佳队伍的胜率，带应用按钮"><br><b>精英</b><br>每只传说下一档的胜率</td>
</tr>
<tr>
<td><img src="https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/docs/try-zh.png" width="100%" alt="对战卡片上的自定义模拟：改过一只的口味后，胜率、赢一场的时间和平均抓到的时间各是多少、原来是多少，下面是出战的队伍和这一只的等阶、口味"><br><b>自定义模拟</b><br>自己配队，看胜率变多少</td>
<td><img src="https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/docs/train-zh.png" width="100%" alt="自定义模拟里的找最值得练的：整个盒子里练哪几只提高最多，各换下谁、要多少材料，平均抓到能快多少，带试试按钮"><br><b>最值得练的</b><br>练哪只提高最多</td>
<td><img src="https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/docs/forecast-zh.png" width="100%" alt="游戏的标题画面：「继续」下面写着离线预测，几点后进去一定抓到火焰鸟的异色，还要等多久，几点以后不保证"><br><b>离线预测</b><br>几点后进去一定抓到</td>
</tr>
<tr>
<td><img src="https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/docs/shinydex-zh.png" width="100%" alt="图鉴页的异色图鉴：每个地区的加成、进度和再得几种会再涨，下面是选中的地区还缺的异色和补法"><br><b>异色图鉴</b><br>每个地区还缺哪些异色</td>
<td><img src="https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/docs/trade-zh.png" width="100%" alt="游戏的交换界面：顶上是接下来 24 小时的市场行情，每个报价下面写着几点会被接受，或者没人接、几点退回"><br><b>交换</b><br>报价的结果和 24 小时行情</td>
<td><img src="https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/docs/taste-zh.png" width="100%" alt="游戏的口味窗口：推荐的口味，接下来 5 颗彩虹方块各抽到什么，第几颗讨厌的口味对上、第几颗完全符合"><br><b>彩虹方块预测</b><br>接下来 5 颗抽到什么</td>
</tr>
</table>

有几个功能不太显眼：

| 功能 | 位置 | 作用 |
| --- | --- | --- |
| **自定义模拟** | 对战 · 算过的战斗 | 自己配一支队伍来打，没有的宝可梦也能试，写明每只的输出占比和命中率，存档不会变 |
| **找最值得练的** | 对战 · 自定义模拟 | 找出练得最少又能打赢的队伍，或者单独练哪一只提高最多；**只用手上的材料** 只找现有宝石和方块够用的 |
| **禁用招式** | 对战 · 算过的战斗 | 给出值得禁用的招式，**应用禁用** 设上，**还原禁用** 撤销 |
| **团体战重抽** | 对战 · 活动 | 每日异色团体战还没重抽时，就写出重抽会变成哪一只 |
| **离线预测** | 对战和标题画面 | 写出几点后点 **继续** 一定抓到，首领第几颗球抓到 |
| **交换** | 游戏的交换界面 | 写出每个报价几点成交或退回，挂异色前先看到接受率 |
| **彩虹方块预测** | 游戏的口味窗口 | 写出第几颗抽到 [PokeCatch Online 攻略站](https://eeeeeeeedison.github.io/pokecatch-online-guide/)推荐的口味 |
| **神奇糖果** | 游戏的糖果窗口，打开「也使用神奇糖果」 | 留给最费经验的等级用；拖动滑条，改从哪一级起用 |
| **挖矿记录** | 地下 · 最下面 | 每天派了哪些队伍、各走了哪几层、带回什么；点 **+N** 看全部 |

每个区块的 **?** 都有详细说明。

## 安装

1. 装一个油猴管理器：Chrome、Edge 这类浏览器用 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)；Firefox 和用它内核的浏览器用 Tampermonkey。安卓手机用 Edge 加 Tampermonkey；Firefox 和雨见（蓝、红两版）加 Tampermonkey 应该也能用。iPhone 和 iPad 用 Gear 浏览器，见下面的说明。
2. 点上方的 **安装此脚本**，在管理器里确认。
3. 打开或刷新 [Poke'Catch](https://pokecatch-online.app/)，点右下角的红色工具箱。

Chrome 或 Edge 装完没反应：打开扩展的详情页，开启 **允许用户脚本**（Allow User Scripts）。安卓版 Edge：在扩展列表里点管理器右边的 **⋮**，开启 **允许用户脚本**；没有这一项的话，点扩展页上方的设置按钮，开启开发者模式。然后重启浏览器。

在 Firefox 上，每次打开游戏，页面会加载两次：2026 年 12 月底起，游戏网站有了新的安全设置，Tampermonkey 只能在刚从网络加载的页面里启动插件，所以插件会让页面重新加载一次。红色工具箱偶尔没出现（多半在手机上），刷新一次就好。Violentmonkey 在 Firefox 上启动不了它；电脑上还可以用 [ScriptCat](https://addons.mozilla.org/firefox/addon/scriptcat/)（Firefox 要 154 或更新的版本；装好后点开 ScriptCat 的图标，点「请求权限」，再点「允许」，然后刷新游戏）。

iPhone 和 iPad：请用 [Gear](https://apps.apple.com/app/id1458962238)，它是自带脚本功能的浏览器，App Store 里免费。已经有玩家[反馈在 iPhone 上能正常使用](https://github.com/SeaL773/pokecatch-tools/issues/29)。先在原来的浏览器里登录游戏，让存档同步；再在 Gear 里打开本页，装好插件；最后在 Gear 里打开游戏，登录同一个账号。Safari 加 Userscripts 也[有玩家能用](https://github.com/SeaL773/pokecatch-tools/issues/26)。不过 2026 年 12 月底起，因为游戏网站新的安全设置，Safari 里的 Stay 和 Tampermonkey 没法再启动插件，Userscripts 也可能启动不了，那就改用 Gear。遇到问题请到 [Issues](https://github.com/SeaL773/pokecatch-tools/issues) 说一声。

管理器会从 Greasy Fork 自动更新；**设置** 里能看到版本，点 **检查更新** 马上检查，改动见[更新说明](https://github.com/SeaL773/pokecatch-tools/releases)。想更快拿到更新：在 Tampermonkey 的 **设置** → **脚本更新** 里，把 **检查间隔** 设为 **每6小时**（看不到时先把 **配置模式** 改为 **高级**）。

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
| **自动投币** | 游戏城 · 推币机 | 按落点投币，推你设为目标的奖品 |

每次操作随机间隔 1.5–4 秒，用的都是游戏自己的按钮。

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
- **网络。** 只访问游戏自己的文件，外加向 Greasy Fork 查最新版本和它核对过的游戏构建，自动检查最多一天一次。游戏网站只让页面访问它自己，所以由油猴管理器代查，不带 Cookie：插件的 `GM_xmlhttpRequest` 权限就是为此要的，只访问 `update.greasyfork.org` 这一个地址。Tampermonkey 和 ScriptCat 会先问你让不让插件访问这个地址，只在你点 **检查更新** 时才问；只临时允许的话，过期后会自己再问。选 **总是允许**（ScriptCat 选 **永久**，再点 **允许**），之后插件就按上面的间隔自己查；拒绝的话，下次点之前都不再查。Violentmonkey 不问，一开始就自己查。没有统计。
- **只在核对过的构建上运行。** 游戏更新后先停用，只在页面顶部显示一条提示，直到这次更新核对完。更新没影响到插件的话，检查新版本时查到这一点，再刷新游戏，装着的版本就能继续用；影响到了，就等适配的新版，提示里有更新链接。

## 常见问题

- **游戏更新后按钮不见了：** 一般半小时内就会核对好这次更新，照页面顶部的提示做：要么刷新游戏就能用，要么点 **更新插件**，装好后刷新。提示里有 **检查更新** 按钮的话，点一下，再允许插件访问管理器问的那个地址（见上面的网络）。它一天只自动查一次，过一会儿再点一次 **检查更新**。
- **哪里不对劲：** 点 **设置** 里的 **复制诊断信息**，贴到反馈里。里面是版本、打开的开关和出错的位置，不含存档。
- **游戏开着时才装的：** 刷新一下游戏。
- **提示说它比游戏晚启动了：** 按 Ctrl+F5 刷新游戏（Mac 按 Cmd+Shift+R）；手机上关掉这个标签页，再重新打开游戏。用 Violentmonkey 经常这样的话，在 **设置** → **高级** 里打开 **同步 page 模式**。
- **Firefox 上提示没有启动：** 请用 Tampermonkey，不要用 Violentmonkey，并让它「设置」里「安全」一栏的选项保持默认；见上面的安装。
- **没有按钮也没有提示：** 手机上，先看管理器里插件有没有开启，再看 **允许用户脚本** 有没有打开（见上面的安装）；X浏览器多半启动不了它（它限制脚本的大小），请改用 Edge 加 Tampermonkey。电脑上，按 F12 打开 **控制台**（Console），以 `[PokeCatch Tools` 开头的那一行写着停用的原因和装的版本。反馈问题时请附上。
- **游戏在另一个标签页打开了：** 只有拿到游戏的那个标签页能用，另一个标签页的面板不保存改动。
- **原来装的是按图索骥：** 不用管，更新时自动改名，设置、目标和队列都保留。
- **原来装的是孵蛋观星：** 卸载它，改用 **孵蛋**。
- 还有别的问题？请[提 issue](https://github.com/SeaL773/pokecatch-tools/issues)，或在本脚本的反馈区留言。

## 许可证

[MIT](https://github.com/SeaL773/pokecatch-tools/blob/main/LICENSE) © 2026-2027 [SeaL773](https://github.com/SeaL773)。可以使用、修改、转发或出售本脚本。任何副本和改版都必须保留版权和许可证声明，也请注明原作者并附上[原仓库](https://github.com/SeaL773/pokecatch-tools)链接。

作者 SeaL773。与 Poke'Catch、任天堂、Game Freak 及 The Pokémon Company 无关。
