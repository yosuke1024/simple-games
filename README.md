# Simple Games by PixApps

**English** · [日本語](README.ja.md)

Play Sudoku on a flight, deal a hand of FreeCell on your commute, or challenge a friend to chess over Bluetooth.
**Simple Games: Offline Games** brings classic card, board, puzzle and arcade games to Android and iOS.
After installation, you can start your first solo game in airplane mode without signing in.

[App Store](https://apps.apple.com/app/id6802321137) · [Google Play](https://play.google.com/store/apps/details?id=com.pixapps.simplegames) · [Play in your browser](https://pixapps.ai/simple-games/play/) · [Official website](https://pixapps.ai/simple-games/en/)

<p>
  <img src="https://pixapps.ai/simple-games/screenshots/sudoku.png" width="30%" alt="Sudoku board and number pad">
  <img src="https://pixapps.ai/simple-games/screenshots/freecell.png" width="30%" alt="FreeCell card layout">
  <img src="https://pixapps.ai/simple-games/screenshots/water-sort.png" width="30%" alt="Water Sort puzzle with colored layers">
</p>

## Why Simple Games?

- One download includes the games. No extra packs to fetch before a trip.
- Play at your own pace. No streak to maintain or daily check-in to protect your progress.
- Where a game offers hints or undo, use them without paying or watching a video.
- The [source code](apps/simple-games/src/app/registry.ts) is public. You can check how the games work.

## Games included

This table describes the mobile builds in this repository. Store releases may roll out at different times.
**Bold titles** support Nearby Play. Texas Hold’em and Blackjack are available on Android and the web only.

| Platform | Games | With Nearby Play |
| --- | ---: | ---: |
| Android | 85 | 32 |
| iOS | 83 | 30 |

- Logic — Sudoku · Minesweeper · Nonogram · Takuzu · Futoshiki · Kakuro · Crown Grid · Number Path · Shape Regions · Hit & Blow · Binary Balance · Sudoku 6×6 · Box Regions · Loop Puzzle · Bridges · Pipe Link · Light Grid · Knight’s Tour · Maze Escape · River Cargo
- Cards — Solitaire · Spider Solitaire · FreeCell · **Hearts** · **Gin Rummy** · **Scopa** · Three Peaks · **Daifugo** · **Sevens** · **Old Maid** · **Crazy Eights** · **Durak** · **Spades** · **Texas Hold’em** · **Blackjack** · **Indian Rummy** · **Hanafuda Koi-Koi**
- Puzzles — Mahjong Solitaire · 2048 · Block Puzzle · Number Match · Water Sort · Sliding Puzzle · Unblock Puzzle · Peg Solitaire · Gem Swap · Make the Target · Tangram · Color Flood · Hanoi Towers · Frost Route · Shisen-Sho
- Board games — **Ludo** · **Checkers** · **Reversi** · **Connect Four** · **Gomoku** · **Yacht** · **Mancala** · **Dominoes** · **Dots and Boxes** · **Chess** · **Nested Tic-Tac-Toe** · **Nim** · **Backgammon** · **Fleet Search** · **Chain Territory** · **Go 9×9** · **Shogi**
- Arcade — Bubble Pop · Brick Breaker · Sky Fighter · Bunny Hop · Snake · Bounce Up · Road Weave · Formation Fire · Paddle Rally · **Ridge Cannons** · **Mini Golf**
- Practice — Quick Math · Schulte Table · Number Recall · Memory Match · Echo Pads

## Playing offline and with friends

| Mode | What you need |
| --- | --- |
| Solo or against the CPU | Once the app is installed, no internet connection is needed, even on first launch. |
| Nearby Play | Each player needs the app. Choose Bluetooth or the same local network, join the host and mark yourself ready. No internet required. |
| Club House | An internet connection for shared results and online matches. Some networks block direct connections between players. |
| Browser | A connection to load a game. You can keep playing a loaded game if the connection drops. Nearby Play is app-only. |

See the [offline policy](docs/OFFLINE_POLICY.md), [Nearby Play guide](docs/architecture/nearby-multiplayer.md) and [web version notes](docs/WEB_VERSION.md) for details.

## Privacy and data sharing

The app keeps solo progress on your device without cloud sync or gameplay analytics.
Online ads and purchases involve third-party services. The website and browser games use separate web analytics.

Joining Club House is optional. While you belong to a club, the app automatically sends completed results for supported games to the club server under your display name. Earlier games stay private. If a submission fails, it can be retried later.
In the Public Club House, PixApps publishes your display name and results on the web. Club members can also see your online rating.
Disconnecting stops future sharing but leaves submitted records in place. You can delete individual records from the club screen.

[Privacy policy](https://pixapps.ai/simple-games/privacy) · [Club House design](docs/architecture/club.md)

## Ads and purchases

Regular games are free to play. When online, the app may show a small banner outside the board. Forced full-screen ads never interrupt a game.
A one-time purchase removes banners permanently and raises the daily Club House match refill from three to five when your balance is below that level.

You can choose to watch a reward ad in Club House for extra online matches, even after removing banners. Offline and Nearby Play are unlimited.
Optional club owner passes, where offered, expire without automatic renewal. The browser version has its own [ad policy](docs/ADS_POLICY.md).

## Frequently asked questions

**Can I play Simple Games on a plane without Wi-Fi?**

Yes. Install the app before departure. You can open any included solo game for the first time in airplane mode.

**Can two people play without internet access?**

Yes. For example, open Chess on both phones, select Nearby Play and choose Bluetooth. The host approves the other player. Follow crew instructions about wireless devices on flights.

**Do I need an account or a paid plan?**

No. Open the app and pick a game. You can skip Club House entirely.

**Can I try a game without installing the app?**

Yes. Open the [browser collection](https://pixapps.ai/simple-games/play/) while online. For a trip without connectivity, use the installed app.

**Is Simple Games open source?**

Yes. You can inspect, modify and redistribute the code under the [Apache License 2.0](LICENSE).

## Design philosophy

**Honest by design. Simple games, built in the open.**

We call this [built by subtraction](docs/PRODUCT_PRINCIPLES.md). A quick game should take as little preparation as dealing a hand of cards. That guides decisions like keeping the games on the device and skipping the sign-up screen.

## Community

[Reddit community and updates](https://www.reddit.com/r/SimpleGamesApp/) · [GitHub Discussions](https://github.com/yosuke1024/simple-games/discussions) · [Report a bug](https://github.com/yosuke1024/simple-games/issues) · [Product Hunt](https://www.producthunt.com/posts/simple-games)

## Development

Use Node.js 22 and the pnpm version in [package.json](package.json). Run these commands from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm --filter simple-games dev
```

For a browser build, run `pnpm --filter simple-games build:web`. See [Contributing](CONTRIBUTING.md) for tests and [the app guide](apps/simple-games/README.md) for Android and iOS builds.

[Project context](docs/PROJECT_CONTEXT.md) · [Collection and development history in Japanese](docs/history/collection.ja.md)

## License

Copyright 2026 Yosuke Suzuki. [Apache License 2.0](LICENSE).

For a distributed fork, use your own app name, application ID, icons and store assets. Retain the license, copyright notices and change notices. See [trademark guidance](TRADEMARKS.md). Production credentials are excluded.
