# Sala Operativa

*[Versione italiana](README.md)*

[![Checks](https://github.com/Indr1d-C0ld/Sala-Operativa/actions/workflows/controlli.yml/badge.svg)](https://github.com/Indr1d-C0ld/Sala-Operativa/actions/workflows/controlli.yml)

**A pixel-art geopolitical simulation, from 1990 to 2026.** You lead the United States, China, Russia, the United Kingdom or Italy in a world of more than two hundred countries built on real data from the CIA World Factbook: diplomacy, covert operations, wars, the budget, elections and nuclear crises. Each game starts from the year you choose and can stay true to history or drift toward an alternate world.

The game is in **English and Italian** and is inspired by *Shadow President* (D.C. True, 1993), whose simulation model was reconstructed through reverse engineering for study purposes. The name, graphics, sounds and texts are original, and nothing from the original game is distributed.

![The political map of 1990](docs/immagini/mappa-1990.png)

> Playable prototype in the browser, a 960×540 (16:9), 256-color screen in the style of 1990s SVGA. Play online at https://timrouter.dns.army/sala-operativa/ (add `?lang=en` for English). License: [GPL-3.0](LICENSE).

## Screenshots

| | |
|---|---|
| ![Start screen](docs/immagini/en/titolo.png) | ![World map with the latest news](docs/immagini/en/mappa.png) |
| **New game**: country, starting year, world seed, difficulty, scripted history, drift, elections, disasters, agenda and war pace; L switches language | **The situation room**: political map by ideology and news from the world |
| ![Region view](docs/immagini/en/regione.png) | ![Cabinet meeting](docs/immagini/en/gabinetto.png) |
| **Region view**: the zoomed pixel-art relief of Europe, with Germany selected | **Cabinet meeting**: the advisors' opinions before offering Iraq closer economic ties |
| ![Year-end report](docs/immagini/en/rapporto-anno.png) | ![War room](docs/immagini/en/sala-guerra.png) |
| **Year-end report**: approval and its causes, GDP, world peace, wars, fallen regimes, friends and enemies | **War room**: the liberation of Kuwait, with troops, casualties, front line, aim and supplies; you can offer a truce or send reinforcements |
| ![Presidential agenda](docs/immagini/en/agenda.png) | ![An ally has been invaded](docs/immagini/en/alleato-invaso.png) |
| **Presidential agenda**: three goals per term, judged at the election, and a historical score | **Collective defense**: Russia invades Poland and the NATO pact calls; honor it, settle for an embargo, or betray it |
| ![Map of ties with us](docs/immagini/en/mappa-rapporti.png) | ![Report of the Secretary of State](docs/immagini/en/memoria.png) |
| **Ties with us**: friends in green, hostile countries in red | **A world that remembers**: the Secretary of State says what a country remembers about us |
| ![The Gulf crisis: Kuwait is occupied](docs/immagini/en/storia.png) | ![The world at the end of 1993](docs/immagini/en/mappa-1993.png) |
| **History asks for a choice**: September 1990, Kuwait is occupied; coalition, sanctions or a fait accompli | **A world that changes shape**: in 1993 the USSR and Yugoslavia are gone, and the map follows the new borders |
| ![Saved games](docs/immagini/en/partite.png) | ![Italy and the Gulf War](docs/immagini/en/italia.png) |
| **Saved games**: the current game and eight slots, to load, export to a file or import from one | **History as seen from Rome**: the coalition attacks in Kuwait and asks Italy to contribute |
| ![The Italian cabinet](docs/immagini/en/gabinetto-italia.png) | ![Calling an election in the United Kingdom](docs/immagini/en/elezioni-anticipate.png) |
| **The Italian cabinet**: the ministers and advisors of Palazzo Chigi, with their portraits | **Vote when it suits you**: in London the government picks the election date, and the campaign may go wrong |
| ![The party challenges the Prime Minister](docs/immagini/en/sfida-partito.png) | ![The Downing Street Chief of Staff](docs/immagini/en/capo-gabinetto-regno-unito.png) |
| **The party wants another leader**: when approval collapses, the challenge comes from your own side | **The Chief of Staff's report** in Downing Street, with the button to call an election |
| ![Protests in the streets of China](docs/immagini/en/piazza-cina.png) | ![The verdict of the Party congress](docs/immagini/en/congresso-cina.png) |
| **Those who cannot vote protest**: negotiate, wait, or send in the police, knowing that people will die | **A congress instead of a vote**: in Beijing approval, hold on the country and growth all count |
| ![Washington's trust in China](docs/immagini/en/washington-cina.png) | ![A neighbor of Russia looks west](docs/immagini/en/vicino-russia.png) |
| **Washington from the other side**: how far the United States trusts us, and the trade limits when it does not | **Russia's neighbors look west**: help them, let them go, or threaten them and lose them |
| ![Russian troops at the Ukrainian border](docs/immagini/en/confine-ucraina.png) | ![The Russian Foreign Minister's report](docs/immagini/en/esteri-russia.png) |
| **History from the other side**: in Moscow war is a choice, and the default answer is not to start it | **The Russian Foreign Minister** says who trusts us least and who has already left |

![A diplomatic proposal](docs/immagini/en/proposta.png)

*A diplomatic proposal from the Soviet Union: time stops until you accept or refuse.*

## What's in the game

- **The real world, year by year**: all 37 editions of the CIA World Factbook, 1990–2026, including the states that disappeared (USSR, Yugoslavia, Czechoslovakia, the two Germanys, the two Yemens).
- **Pixel art at 960×540, 16:9, 256 colors.** One palette of sixteen ramps for map, portraits and windows; the globe on the start screen turns to the country you pick, the full-screen map shows shaded relief under the political colors, and every country card has its own small map.
- **Five countries to lead**: the **United States**, which leads the alliances; **China**, the giant growing under Washington's eyes; **Russia** from 1992, a vast arsenal on a fragile economy; the **United Kingdom**, a nuclear power in Washington's shadow; and **Italy**, a middle power in NATO. Italy votes every five years, but below 38% approval Parliament can open a government crisis: ask for a confidence vote, spending political capital, or call an early election. When Washington goes to war you choose whether to send troops, lend only the bases or stay out. Ten historical events have Italian choices, from the Gulf in 1990 to the lira, the bond spread and Ukraine. The United Kingdom can call an election when it suits the government (P key), spending political capital and risking a bad campaign; below 35% the party challenges its own leader. It has twelve events of its own, from the poll tax to sterling, Northern Ireland, Scotland and Brexit. China does not vote: every five years the Party congress judges approval, hold on the country and growth, and if the verdict collapses earlier the leaders ask for an extraordinary congress. Those who cannot vote protest, and the answer is yours: force costs lives, approval and trust. The United States is the adversary, and limits trade when trust is low. Fourteen events, from the year after Tiananmen to Hong Kong, the pandemic and the housing crisis. In Russia the vote also weighs the government's hold on the country, and the neighbors of the former Soviet Union look west: you can help them, let them go or threaten them, but threats drive them away. Its sixteen events, from the free prices of 1992 to Chechnya, the Kursk, Crimea and Ukraine, put the wars in the player's hands: none starts by itself, the texts name the dead, and aggression does not pay. Offices, advisors, guide and budget follow the country you pick.
- **Generated at start-up**: what the Factbook does not say (ideology, ethics and ambition of governments, peace levels, nuclear arsenals, alliances, troops abroad) comes from rules and a seed; a "drift" setting moves history from faithful to alternate.
- **26 actions** with the success odds of the original model, from peace envoys to coups, embargoes, troop deployments and nuclear strikes.
- **Scripted history and crises**: start in 1990 and the Gulf crisis arrives on its original dates, while Somalia and Ethiopia are already at war; 2008 has Georgia, and in 2026 the war between Russia and Ukraine is under way. When the world stays quiet for too long, a hostile pair of countries slides into a crisis: condemnations, a CIA warning, troops at the border, perhaps an invasion. The threatened country may ask you for help.
- **Three difficulty levels** (calm, historical, turbulent) and an optional **presidential agenda**: three goals per term, a historical score and victory at the second election or at the end of 2026.
- **Readable choices**: every reaction shows its odds of stopping the aggressor, vetoes, cost and nuclear risk; every proposal its effect; minor proposals arrive together in the monthly diplomatic mail. News is split into crisis, world and noise, and a month stops at the first crisis.
- **Year-end report and final summary**: approval and its causes, GDP, world peace, wars, fallen regimes, friends and enemies, with ▲▼. On the map, icons for wars, troops at borders and CIA warnings, plus a world peace gauge.
- **Choices that carry weight**: every action spends **political capital**, which grows monthly with approval and LER; repeating the same move costs more and yields less. Threats are worth as much as they are credible, a bluff has a price, and abandoning a friend under attack costs approval.
- **Voters with short memories**: a war won or a great event moves approval, but the effect fades in a year or two; at the polls the economy, diplomacy and the friends you defended count. The growth they demand changes with the times: more in a boom, less after a crisis. When a friend is attacked the outcome matters: an empty protest costs as much as silence.
- **Real deterrence**: whoever is struck and still holds an arsenal answers in kind.
- **A world that remembers**: every country keeps trust or a grudge for what you do to it; both fade only over the years and guide the AI's choices.
- **Alliances with collective defense**, year by year: NATO, the Warsaw Pact, the CSTO, the Pacific treaties, China and North Korea. Whoever invades a member faces the others too; when it is our turn, betraying the pact costs approval and allies.
- **A connected economy**: embargoes and sanctions weigh on their targets and a little on those who impose them, wars among producers push oil prices up, and crises drive refugees into neighboring countries.
- **A world that acts on its own**: every week AI countries pick targets and actions, answer what is done to them, and prepare covert operations the CIA may warn you about. Before an aggression time stops and you choose how to react.
- **History, with your choices**: 34 events for everyone (plus 16 for Russia, 14 for China, 12 for the United Kingdom and 10 for Italy) from 1990 to 2023, from the end of the USSR to 9/11, the 2008 crisis, the Arab Spring and Ukraine. They happen only if the world is in the right state, and when they reach you, you can change the outcome.
- **Countries that are born, fall and rise again**: 27 new states redraw the map. A conquered country stays occupied: its resistance wears the occupier down and may set it free.
- **Wars with a front line** that moves both ways, an aim (territory, regime change, conquest, liberation), supply lines, reinforcements and truces.
- **Nuclear weapons, unrest and disasters**, the federal budget (spending tracks GDP, debt bears interest, a gutted defense drives allies away), approval, elections every four years (five in Italy and the United Kingdom; every six in Russia from 2012; in China the Party congress, every five), seven advisors and the cabinet meeting. Below 15% approval you risk removal, with a month's warning; foreign coups and assassination attempts against the president open a crisis instead of ending the game, and the CIA lets you foil them.
- **Saved games**: the current one saves itself every month; eight more can be kept in the browser, and each can be exported to a file, as a copy or to carry on with another device.
- **Installable and playable offline**: install it as an app from the browser menu, on a computer or a phone. On the first visit it downloads its files (about 30 MB, 5 compressed) and from then on it works without a connection.

## How to play

| key | action |
|---|---|
| click on the map, ↑ ↓ | select a country |
| **A** | actions against the selected country (Enter to execute, **G** for the cabinet meeting); covert operations, strikes, invasions and nuclear attacks ask for a second confirmation with odds and cost |
| **B** | federal budget (takes effect on January 1) |
| **1 – 7** | advisors' reports |
| **Space** / **Enter** | advance one day / one month |
| **N** | news archive (**F**: important only or all) |
| **W** | war room: sides, troops, strength, casualties; Enter advances to the next turning point |
| **O** | presidential agenda (when enabled) |
| **P** | call an election, where the government can (United Kingdom) |
| **H** or **?** | every command (tap one to run it) and the first-game guide |
| **Tab** | map or country list |
| **C** / **V** | map colors (ideology, teams, regions, ties with us) / political or physical view |
| **Z**, mouse wheel | zoom the map: world, region, country (drag to move) |
| **M** / **U** | music / sound effects |
| **F5** / **F9** | save / reload the saved game (with confirmation) |
| **S** | saved games: Enter loads, **S** keeps the game in the chosen slot, **E** exports, **I** imports, **Del** deletes |
| **Esc** | back to the start menu |
| **L** | English or Italian; also `?lang=en` or `?lang=it` in the address |

When an alert, a call for help, a proposal, the diplomatic mail or a surrender request arrives, time stops until you choose; for a moment the window ignores confirmations, so a held Enter key never chooses for you.

**On a phone** you play by touch: menus, choices, the budget and the help entries are tappable, the map is picked and dragged with a finger, and a command bar (Day, Month, Actions, Budget, Advisors, Wars, Agenda, Confirm, Back, Help, Full screen) replaces the keyboard. It plays best with the phone sideways. The screen fits the window: whole multiples from 2× up, free scaling below.

The first time, the game speaks Italian if your browser is set to Italian and English otherwise; the choice made with L is remembered, and a saved game continues in either language.

## Quick start

You need **Node.js 22** or later and **Python 3** (only to regenerate the scenarios).

```bash
git clone https://github.com/Indr1d-C0ld/Sala-Operativa.git
```

```bash
cd Sala-Operativa && npm install
```

```bash
npm run scenari
```

```bash
npm run dev
```

The game opens at http://localhost:5173. `npm run scenari` builds the starting packages for the 37 years (about 20 MB) from the Factbook database in the repository; `npm run build` produces the static version in `packages/app/dist/`; `npm test` and `npm run typecheck` check everything. GitHub runs scenarios, types, tests and build on every push to `main` and on every pull request ([controlli.yml](.github/workflows/controlli.yml)); the 75 tests that read the original game's files are skipped there, because those files are not in the repository.

## Documentation

The project is developed in Italian: code comments and documents ([the simulation model](docs/MODELLO.md), [engine and architecture](docs/MOTORE.md), [work log](docs/STATO.md), [reverse-engineering notes](re/FORMATS.md)) are in Italian. The game texts live in `packages/app/src/testi/` (`it.json`, `en.json`, plus the country names). You can lead the United States, China, Russia, the United Kingdom or Italy ([plan, in Italian](docs/PIANO-PAESI.md)).

## Data and credits

- **CIA World Factbook** 1990–2026 (public domain, a work of the US government), via [MilkMp/CIA-World-Factbooks-Archive-1990-2025](https://github.com/MilkMp/CIA-World-Factbooks-Archive-1990-2025) and [factbook/factbook.json](https://github.com/factbook/factbook.json).
- **Natural Earth** 1:50m country borders and the "Natural Earth I" shaded-relief raster (public domain).
- **Pixel art**: map relief and advisor portraits generated with [PixelLab](https://www.pixellab.ai/) and reduced to the game palette; the Italian, British, Chinese and Russian advisors come from other candidates of the same series, partly redrawn (`tools/build_portraits_it.py`, `tools/build_portraits_uk.py`, `tools/build_portraits_ch.py`, `tools/build_portraits_rs.py`).
- **Sounds and music**: composed and synthesized for the project.

## Reverse engineering and rights

The simulation model was reconstructed by studying the *Shadow President* executable with Ghidra and custom tools, for study and interoperability. The repository **does not contain** the original executable, assets, texts or manual. *Shadow President* is a trademark of its respective owners; this project is neither affiliated with nor endorsed by them.

## License

Distributed under the terms of the [GNU General Public License v3.0](LICENSE) or later (GPL-3.0-or-later).
