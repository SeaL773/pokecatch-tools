<div align="center">

<img src="https://pokecatch-online.app/assets/items/poke-ball.png" width="72" alt="Poké Ball">

# PokeCatch Tools

**A toolbox panel for [Poke'Catch](https://pokecatch-online.app/): replays that hunt for you, shinies and Game Corner results ahead of time, and your odds in every fight.**

**English** · [简体中文](README.zh-CN.md)

<br>

[![Install PokeCatch Tools](https://img.shields.io/badge/Install-PokeCatch%20Tools-f4c430?style=for-the-badge&logo=tampermonkey&logoColor=f4c430&labelColor=1c2030)](https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/pokecatch-catch-compass.user.js)

![Tampermonkey](https://img.shields.io/badge/Tampermonkey-supported-45c4d9?style=flat-square)
![Violentmonkey](https://img.shields.io/badge/Violentmonkey-supported-45c4d9?style=flat-square)
![Automation](https://img.shields.io/badge/automation-opt--in-8b7be8?style=flat-square)
[![Release](https://img.shields.io/github/v/release/SeaL773/pokecatch-tools?style=flat-square&color=4cc96a)](https://github.com/SeaL773/pokecatch-tools/releases)
[![Stars](https://img.shields.io/github/stars/SeaL773/pokecatch-tools?style=flat-square&logo=github&color=f4c430)](https://github.com/SeaL773/pokecatch-tools/stargazers)
[![License](https://img.shields.io/github/license/SeaL773/pokecatch-tools?style=flat-square&color=6b7594)](LICENSE)

If PokeCatch Tools helps you, please [give it a star on GitHub](https://github.com/SeaL773/pokecatch-tools). It helps other players find it.

</div>

> [!WARNING]
> **The game's rules count this tool as cheating.** Since Poke'Catch v0.6.0, a tool that plays for you or reads draws in advance counts as cheating, and this tool does both. A certain cheat resets your game to zero (your account stays); the second time, or if an erased game comes back, it's a permanent ban. Offering a rigged Pokémon in a trade counts as cheating too. Use it at your own risk; see also [Good to know](#good-to-know).

## What's inside

<table>
<tr>
<td width="33%" valign="top"><img src="docs/chapter-en.png" width="100%" alt="Chapter tab: the route with the steps where targets can appear framed in gold, the last target's step and the steps to go below it, and the chapter's Pokémon, which fold away, two of them set as targets"><p align="center"><b>Chapter</b><br>What spawns, and on which step</p></td>
<td width="33%" valign="top"><img src="docs/queue-en.png" width="100%" alt="Hunt tab: Off, Replay chapter or Hunt queue at the top, above a queue of four Pokémon, each with its place and, at the right, how many battles it takes to meet one"><p align="center"><b>Hunt</b><br>Auto replays through your queue</p></td>
<td width="33%" valign="top"><img src="docs/dex-en.png" width="100%" alt="Dex tab: how many you have registered, and for each Pokémon its chapter, time of day and how often it appears; at the right end a green ball for those you own, or a + button that queues the ones you lack"><p align="center"><b>Dex</b><br>How to get each Pokémon</p></td>
</tr>
<tr>
<td valign="top"><img src="docs/stones-en.png" width="100%" alt="Mega Stones view: where each stone comes from and the wins its wild drop still needs, with a + button at the right that queues it"><p align="center"><b>Mega Stones</b><br>Where each stone comes from</p></td>
<td valign="top"><img src="docs/shiny-en.png" width="100%" alt="Shiny tab: who the next wild shiny can be, by battles to go and by region, each with its chance, where it appears and a Pick button"><p align="center"><b>Shiny</b><br>Who the next shiny can be</p></td>
<td valign="top"><img src="docs/eggs-en.png" width="100%" alt="Eggs view: the number of the next shiny egg of each kind, the next 16 eggs and who lays them, and the shiny each Battle Tower egg hatches"><p align="center"><b>Eggs</b><br>The next eggs, and which come shiny</p></td>
</tr>
<tr>
<td valign="top"><img src="docs/casino-en.png" width="100%" alt="Slots: one card per bet, with the spins until 777, BAR and the Pokémon trio"><p align="center"><b>Slots</b><br>What they pay, and the best bet for your money</p></td>
<td valign="top"><img src="docs/pachinko-en.png" width="100%" alt="Pachinko: the prizes won so far, and what each of the next balls into the middle hole gives, the rarer ones framed"><p align="center"><b>Pachinko</b><br>What the middle hole gives next</p></td>
<td valign="top"><img src="docs/pusher-en.png" width="100%" alt="Coin Pusher: how each prize on the table stands, the prizes to come and the jackpots, with Set as goal buttons"><p align="center"><b>Coin Pusher</b><br>Prizes ahead, and Auto drop</p></td>
</tr>
<tr>
<td valign="top"><img src="docs/mining-en.png" width="100%" alt="Mining tab: the sends left today, and each run numbered in the order to send, with its bay, tunnel, team and floors, and the geodes, items and money it brings, with an Apply button"><p align="center"><b>Mining</b><br>A team for every bay, in the best order</p></td>
<td valign="top"><img src="docs/dayplan-en.png" width="100%" alt="Mining, the rounds after the first, sent once every bay is back: each run with its bay, the tunnels it may go to as icons (likeliest first, fainter the less likely) and the team"><p align="center"><b>Day plan</b><br>Every run today, round by round</p></td>
<td valign="top"><img src="docs/geodes-en.png" width="100%" alt="Mining, Geodes ahead: each run left today with the floor it starts from and the geodes it brings, legendary and Supreme ones by floor"><p align="center"><b>Geodes ahead</b><br>What each run left today brings</p></td>
</tr>
<tr>
<td valign="top"><img src="docs/gems-en.png" width="100%" alt="Mining, the next gems: for each geode, the gems it opens into next, the ones a tier above or with a Mega Stone framed"><p align="center"><b>Geode gems</b><br>What each geode opens into next</p></td>
<td valign="top"><img src="docs/battles-en.png" width="100%" alt="Battles tab, Gyms: the next gym's opponents and level cap, your odds at today's levels and trained to the cap, and the best team with an Apply button"><p align="center"><b>Battles</b><br>Your odds and the best team</p></td>
<td valign="top"><img src="docs/elite-en.png" width="100%" alt="Battles, Elite: a region's legends at their next Elite tier, the odds of your current team and of the best one, with an Apply button"><p align="center"><b>Elite</b><br>Your odds at each legend's next tier</p></td>
</tr>
<tr>
<td valign="top"><img src="docs/try-en.png" width="100%" alt="Custom simulation on a fight's card: with one Pokémon's tastes changed, the chance, the time a win takes and the average time to a catch, each over what it was, then the team and that Pokémon's rank and tastes"><p align="center"><b>Custom simulation</b><br>Your own team, and what it changes</p></td>
<td valign="top"><img src="docs/train-en.png" width="100%" alt="Find what to train, in the custom simulation: the Pokémon of the box whose training helps most, the one each goes in for, what the training takes and how much sooner the catch comes, with a Try button"><p align="center"><b>What to train</b><br>Which training helps most</p></td>
<td valign="top"><img src="docs/forecast-en.png" width="100%" alt="The game's title screen: under Continue, the offline forecast says from when on entering is a sure catch of the shiny Moltres, how long that is to go, and after when it is no longer sure"><p align="center"><b>Offline forecast</b><br>From when on a catch is sure</p></td>
</tr>
<tr>
<td valign="top"><img src="docs/shinydex-en.png" width="100%" alt="Dex tab, Shiny Pokédex: each region's bonus, its progress and how many more raise it, then the shinies the chosen region still lacks and how to get them"><p align="center"><b>Shiny Pokédex</b><br>What each region still lacks</p></td>
<td valign="top"><img src="docs/trade-en.png" width="100%" alt="The game's Trade screen: the market over the next 24 hours at the top, and under each offer when it is accepted, or when it comes back with no taker"><p align="center"><b>Trades</b><br>How offers end, the market ahead</p></td>
<td valign="top"><img src="docs/taste-en.png" width="100%" alt="The game's Tastes window: the tastes recommended, what each of the next 5 Rainbow Pokéblocks draws, and the first that gets the dislike right, then both"><p align="center"><b>Rainbow Pokéblocks</b><br>What the next five draw</p></td>
</tr>
</table>

A few features are easy to miss:

| Feature | Where | What it does |
| --- | --- | --- |
| **Custom simulation** | Battles · a fight worked out | Tries any team on it, even Pokémon you don't have, with each one's share of the damage and hit rate; your save stays as it is |
| **Find what to train** | Battles · Custom simulation | Finds the least training that wins the fight, or the one Pokémon whose training helps most; **Stock only** keeps to the gems and Pokéblocks you have |
| **Move bans** | Battles · a fight worked out | Names the moves each Pokémon should have banned or allowed again; **Apply bans** sets them, **Put back** undoes it |
| **Raid reroll** | Battles · Events | Says which shiny raid a reroll of today's draw would give, before you use it |
| **Offline forecast** | Battles and the title screen | Says when to press **Continue** for a sure catch, and which Ball catches a boss |
| **Trades** | The game's Trade screen | Says how and when each offer ends, and a shiny's chance before you post it |
| **Rainbow Pokéblocks** | The game's Tastes window | Says which one draws the tastes the [PokeCatch Online guide](https://eeeeeeeedison.github.io/pokecatch-online-guide/) recommends |
| **Rare Candies** | The game's Candy window, with Rare Candies on | Keeps them for the levels that take the most experience; drag the bar to set from which level |
| **Mining record** | Mining, at the bottom | Each day's runs: the teams, the floors they went and what they brought; **+N** shows all of it |

Each section's **?** explains it in full.

## Install

1. Install a userscript manager: [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/) in Chrome, Edge or another browser of their kind; Tampermonkey in Firefox and browsers built on it. On an Android phone, use Edge with Tampermonkey; Firefox and Yujian (the blue or the red app) with Tampermonkey should work too. On an iPhone or iPad, use the Gear browser: see the note below.
2. Click **[Install PokeCatch Tools](https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/pokecatch-catch-compass.user.js)** and confirm, or install it from [Greasy Fork](https://greasyfork.org/scripts/611549-pokecatch-tools).
3. Open or refresh [Poke'Catch](https://pokecatch-online.app/) and click the red toolbox in the bottom-right corner.

> [!TIP]
> On Chrome or Edge, if nothing appears after installing, open the extension's details page and turn on **Allow User Scripts**. In Edge on Android, tap **⋮** next to the manager in the list of extensions and turn it on there; if it isn't there, turn on developer mode with the settings button at the top of that page. Then restart the browser.

> [!IMPORTANT]
> On Firefox the game's page loads twice each time you open it: since late December 2026 the site has a security policy, and Tampermonkey can only start the script in a page fresh from the network, so the script asks for one. If the red toolbox now and then doesn't appear, mostly on a phone, reload the page once. Violentmonkey can't start it there at all; on a computer, [ScriptCat](https://addons.mozilla.org/firefox/addon/scriptcat/) can (Firefox 154 or later; after installing, click ScriptCat's icon, then Request Permission, then Allow, and reload the game).

> [!NOTE]
> **iPhone and iPad**: use [Gear](https://apps.apple.com/app/id1458962238), a browser that runs userscripts itself (free in the App Store). A player [reports that it works on an iPhone](https://github.com/SeaL773/pokecatch-tools/issues/29). Sign in to the game in your old browser first, so that your save is synced; then open the install link above in Gear and install the script; last, open the game in Gear and sign in with the same account. Safari with Userscripts [works for some players](https://github.com/SeaL773/pokecatch-tools/issues/26) too. Since late December 2026, though, the security policy of the game's site keeps Stay and Tampermonkey in Safari from starting the script, and it may stop Userscripts as well; use Gear then. If something doesn't work, please tell us in the [Issues](https://github.com/SeaL773/pokecatch-tools/issues).

Your manager keeps the script up to date; **Settings** shows the version, **Check now** looks for a newer one at once, and the [Releases](https://github.com/SeaL773/pokecatch-tools/releases) page lists the changes. For quicker updates, in Tampermonkey's **Settings** under **Script Update**, set **Check Interval** to **Every 6 Hours** (set **Config mode** to **Advanced** if it isn't there).

## Automation

Choose a mode at the top of the **Hunt** tab: **Off**, **Replay chapter** or **Hunt queue**. The status bar at the top shows what is running; **Pause** holds everything automatic at once, berries and coin drops too, until **Resume**. Before the first use, select **Got it** in the panel.

| Feature | Where | What it does |
| --- | --- | --- |
| **Replay chapter** | Hunt | Replays after your targets, after the items or after step N; with several targets, a catch leaves it on the rest |
| **Hunt queue** | Hunt | Goes to the best chapter and works through your queue in order |
| **Elite ✦** | Battles · Elite | Queues a legend's shiny past Elite V, a Genesect Drive's shiny raid, or the capture and ✦ of the Legendary Mega Raid and Arceus; the hunt queue puts in the best team and fights until the catch |
| **Balls elsewhere first** | Hunt | Before a legend, throws the queue's Balls where that goes faster, such as today's raid, the Legendary Mega Raid or a chapter's fixed Pokémon not caught yet, and comes back with about 3 to go. Off by default; needs the page open and in front |
| **Steer to shinies** | Shiny | Lands the next wild shiny on the one you picked; while a shiny is still due on the run, the other modes wait for its battle |
| **Berries** | Hunt · Berries | Eats rarity berries for the target, a capture berry for a legend when it brings the catch forward, and keeps buff berries on, up to 7 hours ahead; one of no use where you are waits |
| **Feed Belue Berries** | Shiny · Eggs | Feeds the daycare one as soon as the next egg lacks only that to be shiny |
| **Auto drop** | Casino · Coin Pusher | Drops coins on the landing, for the prize set as your goal |

Every move waits a random 1.5–4 seconds, but for feeding the daycare, and uses the game's own controls.

## Good to know

- **Automation leaves a trail.** The save the game syncs records every run, item and catch.
- **So do withdrawals.** The save keeps your last trades, withdrawals among them: withdrawing just the offers nobody will take shows there.
- **It can stand out.** Replaying much faster than by hand shows, and random waits do not hide it; steering restarts chapters many times.
- **It can be seen.** The script's hook, its panel and fonts, what it adds to the game's windows (the button on Pokédex cards, the forecast in the Tastes window, the bar in the Candy window, the market's next 24 hours and the lines under your offers in Trade, the forecast on the title screen) and its storage keys are visible to any code on the page.
- **No guarantees.** What the server checks is not visible from the client; nothing here guarantees against detection or penalties.
- **Server warnings.** When the game shows a red banner counting down to a ban, the script does not stop on its own; whether to go on is your call.

## Privacy

- **No save edits of its own.** Changes go through the game's own controls; **Apply** sets a team the way the game's team pickers do, and **Apply bans** sets bans the way the game's moves screen does.
- **Advice only where it says so.** Slots and pachinko never spin; the Coin Pusher drops only while **Auto drop** is on; Mining never sends; fights are worked out on a copy of your save in the game's sandbox, and the copy is never saved or sent.
- **Own storage.** Settings and the queue live under `cc-*` keys, plus a few shared with Egg Stargazing.
- **Network.** Only the game's own files, and checks for a newer version. A check reads the lines at the top of the script's own file (the newest version, and the game builds it is checked on) and runs nothing from there: a copy from GitHub asks GitHub, by itself at most every 6 hours, or every 5 minutes while a game update keeps it off; a copy from Greasy Fork asks only Greasy Fork, by itself at most once a day. The game's site lets its page reach nothing but the game, so your userscript manager makes the check, without cookies: that is what the script's permission `GM_xmlhttpRequest` is for, and the only addresses it asks for are `raw.githubusercontent.com` (GitHub) and `update.greasyfork.org` (Greasy Fork). Tampermonkey and ScriptCat ask you first whether the script may reach that address. That question comes up only when you click **Check now**, or, if you allow it only for a while, by itself once that is over: choose **Always allow** (in ScriptCat, **Permanent**, then **Allow**), and from then on the script checks by itself as often as said above; refuse, and it leaves it until you click again. Violentmonkey doesn't ask, so there it checks by itself from the start. No analytics.
- **Checked builds only.** After a game update it stays off, with only a notice at the top of the page, until that update has been checked. If the update changes nothing for the script, your version starts again once a check for a newer version has found that and you have reloaded the game; if it does, a new version follows, and the notice links to it.

## Troubleshooting

- **No button after a game update:** the update is usually checked within half an hour. Do what the notice at the top of the page says: either reload the game, or click **Update the userscript** and reload. If the notice has a **Check now** button, click it and let the script reach the address your manager names (see **Network** under [Privacy](#privacy)). From then on, installed from GitHub, the notice looks every 5 minutes and tells you once there is an answer; from Greasy Fork it looks by itself only once a day, so click **Check now** again after a while.
- **Installed while the game was open:** refresh the game.
- **A notice says it started after the game:** press Ctrl+F5 to reload the game (Cmd+Shift+R on a Mac); on a phone, close the tab and open the game again. If it happens often in Violentmonkey, turn on **Synchronous page mode** under **Settings** → **Advanced**.
- **On Firefox a notice says it did not start:** use Tampermonkey, not Violentmonkey, with the options under Security in its Settings at their defaults; see [Install](#install).
- **No button and no notice:** on a phone, check that the script is on in your manager and that **Allow User Scripts** is on (see [Install](#install)); XBrowser most likely can't start it, as it limits how big a script may be: use Edge with Tampermonkey instead. On a computer, press F12 and open the **Console**: the line starting with `[PokeCatch Tools` says why it stopped and which version is installed. Include it when you report a problem.
- **Something looks wrong:** click **Copy details** in **Settings** and paste it into your report: the version, what is switched on and where errors happened, nothing of your save.
- **The game is open in another tab:** only the tab that has the game runs the tools; the panel in the other tab saves no changes.
- **Coming from Catch Compass:** nothing to do; the update renames it and keeps your settings, targets and queue.
- **Coming from Egg Stargazing:** uninstall it and use **Eggs** instead.
- Something else? [Open an issue](https://github.com/SeaL773/pokecatch-tools/issues).

## Development

The source is in `src/`; `node build.mjs` puts the files together, in the order of their names, into `pokecatch-catch-compass.user.js`. It leaves out the comments that have lines of their own, all but the licenses, as a smaller script starts in time more often. Read and change the source, not that file. It takes Node 24 and no packages.

| Command | What it does |
| --- | --- |
| `node build.mjs` | Builds the script; with `--check`, only tells whether it matches the source |
| `node build.mjs --version X.Y.Z --build <build>` | Sets the version and the game build it was checked on |
| `node --test tests/*.test.mjs` | Unit tests |
| `python3 tools/fonts.py && node build.mjs` | Writes the panel's fonts, `src/285-fonts.js`, anew and builds the script; when a test finds a character missing. Downloads the original fonts the first time. Takes Python 3 with `fonttools` and `brotli` |
| `node tests/parity.mjs` | Opens the game in headless Chrome and plays the same fights in the game and in this script's port of its battle code, on a new save with random teams: both must end alike. Sends only GET requests |

## License

[MIT](LICENSE) © 2026-2027 [SeaL773](https://github.com/SeaL773)

You may use, modify, share or sell PokeCatch Tools. Every copy and every modified version must keep the copyright and license notice; please also credit the original author with a link to this repository.

The panel's fonts are parts of [Fusion Pixel](https://github.com/TakWolf/fusion-pixel-font), [Jersey 10 and Jersey 15](https://github.com/scfried/soft-type-jersey), under the SIL Open Font License 1.1: see [`licenses/fonts`](licenses/fonts).

---

<div align="center">
<sub>Made by <a href="https://github.com/SeaL773">SeaL773</a>. Not affiliated with Poke'Catch, Nintendo, Game Freak, or The Pokémon Company.</sub>
</div>
