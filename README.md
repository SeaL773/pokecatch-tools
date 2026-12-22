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
<td width="33%" valign="top"><img src="docs/chapter-en.png" width="100%" alt="Chapter tab: the route with the steps where targets can appear framed in gold, the last target's step and the steps to go below it, and two of the chapter's Pokémon set as targets"><p align="center"><b>Chapter</b><br>What spawns, and on which step</p></td>
<td width="33%" valign="top"><img src="docs/queue-en.png" width="100%" alt="Hunt tab: the Auto card's three modes, Off, Replay chapter and Hunt queue, above a queue of four Pokémon"><p align="center"><b>Hunt</b><br>Auto replays through your queue</p></td>
<td width="33%" valign="top"><img src="docs/dex-en.png" width="100%" alt="Dex tab: how many you own, and for each Pokémon its chapter, time of day and how often it appears, with a Queue button on the ones you lack"><p align="center"><b>Dex</b><br>How to get each Pokémon</p></td>
</tr>
<tr>
<td valign="top"><img src="docs/stones-en.png" width="100%" alt="Mega Stones view: where each stone comes from and the wins its wild drop still needs, with a Queue button"><p align="center"><b>Mega Stones</b><br>Where each stone comes from</p></td>
<td valign="top"><img src="docs/shiny-en.png" width="100%" alt="Shiny tab: who the next wild shiny can be, by battles to go, each with its chance and a Pick button"><p align="center"><b>Shiny</b><br>Who the next shiny can be</p></td>
<td valign="top"><img src="docs/eggs-en.png" width="100%" alt="Eggs view: the number of the next shiny egg of each kind, the next 16 eggs and who lays them, and the shiny each Battle Tower egg hatches"><p align="center"><b>Eggs</b><br>The next eggs, and which come shiny</p></td>
</tr>
<tr>
<td valign="top"><img src="docs/casino-en.png" width="100%" alt="Slots: one card per bet, with the spins until 777, BAR and the Pokémon trio"><p align="center"><b>Slots</b><br>What they pay, and the best bet for your money</p></td>
<td valign="top"><img src="docs/pachinko-en.png" width="100%" alt="Pachinko: the prizes won so far, and what each of the next balls into the middle hole gives, the rarer ones framed"><p align="center"><b>Pachinko</b><br>What the middle hole gives next</p></td>
<td valign="top"><img src="docs/pusher-en.png" width="100%" alt="Coin Pusher: the prizes on the table being pushed or lost, the prizes to come and the jackpots, with Set as goal buttons"><p align="center"><b>Coin Pusher</b><br>Prizes ahead, and Auto drop</p></td>
</tr>
<tr>
<td valign="top"><img src="docs/mining-en.png" width="100%" alt="Mining tab: the sends left today, and each run numbered in the order to send, with its bay, its tunnel and the team"><p align="center"><b>Mining</b><br>A team for every bay, in the best order</p></td>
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
<td valign="top"><img src="docs/train-en.png" width="100%" alt="Find what to train, in the custom simulation: the Pokémon and tastes that clearly help, the Pokéblocks each takes and how much sooner the catch comes, with a Try button"><p align="center"><b>What to train</b><br>Which training helps most</p></td>
<td valign="top"><img src="docs/forecast-en.png" width="100%" alt="The game's title screen: under Continue, the offline forecast says from when on entering is a sure catch of the shiny Moltres, how long that is to go, and after when it is no longer sure"><p align="center"><b>Offline forecast</b><br>From when on a catch is sure</p></td>
</tr>
<tr>
<td valign="top"><img src="docs/shinydex-en.png" width="100%" alt="Dex tab, Shiny Pokédex: each region's bonus, its progress and how many more raise it, then the shinies the chosen region still lacks and how to get them"><p align="center"><b>Shiny Pokédex</b><br>What each region still lacks</p></td>
<td valign="top"><img src="docs/trade-en.png" width="100%" alt="The game's Trade screen: the market over the next 24 hours at the top, and under each offer when it is accepted, or when it comes back with no taker"><p align="center"><b>Trades</b><br>How offers end, the market ahead</p></td>
<td valign="top"><img src="docs/taste-en.png" width="100%" alt="The game's Tastes window: the tastes recommended, what each of the next 5 Rainbow Pokéblocks draws, and the first that gets the dislike right, then both"><p align="center"><b>Rainbow Pokéblocks</b><br>What the next five draw</p></td>
</tr>
</table>

**Mining** also shows each team's exact floors and loot. **Battles** also works out the roaming legendaries you have not caught yet (under **Legends**), and shows the moves worth banning in a fight, and those that take the Battle Tower higher, which **Apply bans** sets once and **Put back** undoes. Each chance shows the runs it comes from and, where it matters, the weather; a card tells you when to work it out again. For a gym or a roaming legendary, **Apply** replaces your main team, and **Put team back** returns it; the **Gyms** view is there while you have a gym or Champion left to beat. Each section's **?** explains it in full.

On the card of a fight worked out, **Custom simulation** plays it with a team you put together: who goes, even ones not in your box, and each one's rank, tastes, level and shininess. A place is filled from a box in pages, with the shiny, favorite or missing ones, a type, a search, and the orders the game's boxes have. It shows the chance, how long a win takes and, for a legend's shiny, the average time to a catch, next to what the team gives now. **Find what to train** tries the single changes for you and lists those that clearly help in that fight, with the gems and Pokéblocks each takes. Nothing changes in your save.

**Dex** also holds the **Shiny Pokédex**: each region's bonus, how many more species raise it and, for the region you pick, the shinies still to get: first those you have that still evolve, then the wild ones, those that fill the most species first, each with a button that targets it, then eggs and the rest.

The search on **Hunt** and **Shiny** takes a Pokémon's English or Chinese name. After you remove a queue entry, sort the queue or reset the drops, a message offers **Undo** for 8 seconds.

The game's own **Tastes** window also gets a **Rainbow Pokéblock forecast**: the tastes the [PokeCatch Online guide](https://eeeeeeeedison.github.io/pokecatch-online-guide/) recommends, what each of the next 5 Rainbow Pokéblocks draws, and the first block that gets the dislike right, then both.

The game's own **Trade** screen shows under each of your offers how it ends and when, which the game settles as you post it. A shiny offer nobody will take comes back with its fee as it expires, holding one of the day's shiny trades until then; withdrawing it frees that, but its fee is not paid back. Posting a shiny for a given species also shows its exact chance of being accepted, which follows the demand and how busy the market is while it is up, and the hour of the next day to post it when one is clearly better. At the top, a strip shows how busy the market will be over the next 24 hours, the same for every player.

Leave in a legend's zone (its ✦ and the Legendary Mega Raid's capture included), at Arceus's capture, a daily raid, a chapter's Mega Raid or in a run of the Battle Tower or the Candy Factory, and the game plays the time away once you are back, 8 hours of it at most. That fight's card on **Battles** has an **Offline forecast**, with the chance of a catch in 8 hours away, or before it closes when that is sooner, where there is one to be had. Press the button there, which reloads the page (or close or reload it yourself), and the game's **title screen** says under Continue from when on entering is a sure catch, or a sure stone at a chapter's Mega Raid, and by when: entering earlier loses it, and so may more than 8 hours away or the fight closing. Of a run it says when it is over and on which floor. With three or more Pokémon equally fast, who goes first is random and there is no telling: it then names them, so you can swap one out. Nor is there where a roaming legendary you have yet to catch may come and change the weather. Elite tiers I to V, the leagues and a chapter's own fights have none: the game does not play the first two while you are away, and only once you are back does it draw whether a chapter's wild ones come as a horde and where the roaming legends go.

Battles and Mining play their fights in a port of the game's own battle code, checked against the game's as they go (a port that runs apart is turned off and the game's is used), so teams are worked out several times faster. Under each chance is how long a win takes at your game speed. Of two teams that do as well, the one with shinies is picked. In a fight the queue plays again and again, a team with fewer Pokémon, down to one, is picked when it wins as often and faster: a legend zone's boss takes on the whole team at once and has the same health however many come, so one far weaker than the rest only slows it down.

## Install

1. Install a userscript manager: [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/). On a phone, use a browser that runs one, such as Firefox for Android.
2. Click **[Install PokeCatch Tools](https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/pokecatch-catch-compass.user.js)** and confirm, or install it from [Greasy Fork](https://greasyfork.org/scripts/611549-pokecatch-tools).
3. Open or refresh [Poke'Catch](https://pokecatch-online.app/) and click the red toolbox in the bottom-right corner.

> [!TIP]
> On Chrome or Edge, if nothing appears after installing, open the extension's details page and turn on **Allow User Scripts**.

Your manager keeps the script up to date; **Settings** shows the version, **Check now** looks at once, and the [Releases](https://github.com/SeaL773/pokecatch-tools/releases) page lists the changes. For quicker updates, in Tampermonkey's **Settings** under **Script Update**, set **Check Interval** to **Every 6 Hours** (set **Config mode** to **Advanced** if it isn't there).

## Automation

Choose a mode on the **Hunt** tab's **Auto** card. The status bar at the top shows what is running; **Pause** holds everything automatic at once, berries and coin drops too, until **Resume**. Before the first use, select **Got it** in the panel.

| Feature | Where | What it does |
| --- | --- | --- |
| **Replay chapter** | Hunt · Auto | Replays after your targets, after the items or after step N; with several targets, a catch leaves it on the rest |
| **Hunt queue** | Hunt · Auto | Goes to the best chapter and works through your queue in order |
| **Elite ✦** | Battles · Elite | Queues a legend's shiny past Elite V, or a Genesect Drive's shiny raid; the hunt queue puts in the best team and fights until the catch |
| **Steer to shinies** | Shiny | Lands the next wild shiny on the one you picked; while a shiny is still due on the run, the other modes wait for its battle |
| **Berries** | Hunt · Berries | Eats rarity berries for the target and keeps buff berries on; one of no use where you are waits |
| **Auto drop** | Casino · Coin Pusher | Drops coins on the landing, for the prize set as your goal |

Every move waits a random 1.5–4 seconds and uses the game's own controls.

## Good to know

- **Automation leaves a trail.** The save the game syncs records every run, item and catch.
- **So do withdrawals.** The save keeps your last trades, withdrawals among them: withdrawing just the offers nobody will take shows there.
- **It can stand out.** Replaying much faster than by hand shows, and random waits do not hide it; steering restarts chapters many times.
- **It can be seen.** The script's hook, its panel, what it adds to the game's windows (the button on Pokédex cards, the forecast in the Tastes window, the market's next 24 hours and the lines under your offers in Trade, the forecast on the title screen) and its storage keys are visible to any code on the page.
- **No guarantees.** What the server checks is not visible from the client; nothing here guarantees against detection or penalties.
- **Server warnings.** When the game shows a red banner counting down to a ban, the script does not stop on its own; whether to go on is your call.

## Privacy

- **No save edits of its own.** Changes go through the game's own controls; **Apply** sets a team the way the game's team pickers do, and **Apply bans** sets bans the way the game's moves screen does.
- **Advice only where it says so.** Slots and pachinko never spin; the Coin Pusher drops only while **Auto drop** is on; Mining never sends; fights are worked out on a copy of your save in the game's sandbox, and the copy is never saved or sent.
- **Own storage.** Settings and the queue live under `cc-*` keys, plus a few shared with Egg Stargazing.
- **Network.** Only the game's own files, and checks for a newer version. A check reads the lines at the top of the script's own file (the newest version, and the game builds it is checked on) and runs nothing from there: a copy from GitHub asks GitHub, at most every 6 hours, or every 5 minutes while a game update keeps it off; a copy from Greasy Fork asks only Greasy Fork, at most once a day. No analytics; `@grant none`.
- **Checked builds only.** After a game update it stays off, with only a notice at the top of the page, until that update has been checked. If the update changes nothing for the script, your version stays as it is and starts again once you reload the game; if it does, a new version follows, and the notice links to it.

## Troubleshooting

- **No button after a game update:** the update is usually checked within half an hour. Do what the notice at the top of the page says: either reload the game, or click **Update the userscript** and reload. Installed from GitHub, the notice looks every 5 minutes and tells you once there is an answer; from Greasy Fork it looks once a day, so try **Update the userscript** yourself after a while.
- **Installed while the game was open:** refresh the game.
- **A notice says it started after the game:** refresh the game. If the notice comes back: in Tampermonkey on Firefox, open **Settings**, set **Config mode** to **Advanced**, then under **Security** set **Content Script API** to **UserScripts API**, the default (**UserScripts API Dynamic** starts it only after the game has loaded), and click **Save**; in Violentmonkey, turn on **Synchronous page mode** under **Settings** → **Advanced**.
- **No button and no notice:** press F12 and open the **Console**: the line starting with `[PokeCatch Tools` says why it stopped and which version is installed. Include it when you report a problem.
- **Something looks wrong:** click **Copy details** in **Settings** and paste it into your report: the version, what is switched on and where errors happened, nothing of your save.
- **The game is open in another tab:** only the tab that has the game runs the tools; the panel in the other tab saves no changes.
- **Coming from Catch Compass:** nothing to do; the update renames it and keeps your settings, targets and queue.
- **Coming from Egg Stargazing:** uninstall it and use **Eggs** instead.
- Something else? [Open an issue](https://github.com/SeaL773/pokecatch-tools/issues).

## Development

The source is in `src/`; `node build.mjs` puts the files together, in the order of their names, into `pokecatch-catch-compass.user.js`. Change the source, not that file. It takes Node 24 and no packages.

| Command | What it does |
| --- | --- |
| `node build.mjs` | Builds the script; with `--check`, only tells whether it matches the source |
| `node build.mjs --version X.Y.Z --build <build>` | Sets the version and the game build it was checked on |
| `node --test tests/runtime.test.mjs` | Unit tests |
| `node tests/parity.mjs` | Opens the game in headless Chrome and plays the same fights in the game and in this script's port, on a new save with random teams: both must end alike. Sends only GET requests |

## License

[MIT](LICENSE) © 2026 [SeaL773](https://github.com/SeaL773)

You may use, modify, share or sell PokeCatch Tools. Every copy and every modified version must keep the copyright and license notice; please also credit the original author with a link to this repository.

---

<div align="center">
<sub>Made by <a href="https://github.com/SeaL773">SeaL773</a>. Not affiliated with Poke'Catch, Nintendo, Game Freak, or The Pokémon Company.</sub>
</div>
