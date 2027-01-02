# Simple Games by PixApps

[App Store](https://apps.apple.com/app/id6802321137) · [Google Play](https://play.google.com/store/apps/details?id=com.pixapps.simplegames) · [Web 版(ブラウザで遊ぶ)](https://pixapps.ai/simple-games/play/)

[Official website](https://pixapps.ai/simple-games/en/) · [Community & updates on Reddit](https://www.reddit.com/r/SimpleGamesApp/) · [Product Hunt](https://www.producthunt.com/posts/simple-games) · [Report a bug](https://github.com/yosuke1024/simple-games/issues)

**Honest by design. Simple games, built in the open.**
**You don't have to take our word for it. The source code is public.**

「無料ゲームを、誠実に。シンプルなゲームを、オープンに。
私たちの説明を信じる必要はありません。ソースコードを公開しています。」

コンセプト: シンプル / 完全オフライン / 低消費電力 / 広告は控えめ / 急かさない /
自動更新なし / 機能課金なし / ログインなし / ソースコード公開

設計思想は **Built by subtraction** — 足すのではなく、削る。一般的な無料ゲームアプリが
機能を足すことで競争するのに対し、Simple Games はユーザーとゲームのあいだにある不要な
もの(手数・中断・義務・通信・サイズ・サーバー)を削ることで差別化します。目指すのは
少ない機能ではなく、少ない負担です
([docs/PRODUCT_PRINCIPLES.md](docs/PRODUCT_PRINCIPLES.md)「引き算の原則」)。

> We remove what gets between you and the game.

Simple Games は PixApps が提供するクラシックゲーム集のモノレポです。
複数のゲームを収録した 1 つのアプリ `Simple Games: Offline Games` として配布します。
すべての収録タイトルは以下を守ります。

- ゲーム機能の課金ロックなし / 自動で更新される課金なし
- 広告はオンライン時の小さなバナー 1 つだけ(買い切り $3.99 で永久に削除可能)
- アカウント登録・ログインなし
- 全ゲーム機能が初回起動からオフラインで利用可能
- ゲームデータは端末内にのみ保存(クラウド同期なし)。参加した人の表示名と成績だけを
  送る任意の Club House は別(下記)
- ストリークや人工的な緊急性なし
- アプリに Analytics なし。ゲームのデータを送る計測コードもなし(公開コードで確認可能。
  Web 版のページ解析は [docs/WEB_VERSION.md](docs/WEB_VERSION.md)「計測」、その読み方と
  限界は [docs/GROWTH_MEASUREMENT.md](docs/GROWTH_MEASUREMENT.md))。
- ゲーム本体は API サーバー・アプリ用 DB・コンテンツ配信サーバーを使わない

上の約束は **Core**(Club House に参加していない状態)の約束です。アプリには任意の
**Club House**(ゲームごとの自己ベストと、デイリーの成績を見せ合う場)があり、本人が参加を選んだときだけ、表示名と
結果をそのデプロイの持ち主のサーバーへ送ります。**参加している間は、Club に対応するゲームで遊び終えた
結果が自動で送られます**(結果ごとの確認はなく、参加する前に遊んだ局は送られません。参加の画面で先に
言い、切断すれば止まります。切断しても送った記録は消えませんが、自分の記録は Club の画面で 1 件ずつ(ランキングの自分の行、
デイリーの自分の結果)いつでも消せ、名前も Club の設定で変えられます。同じ端末で入り直すと同じメンバーに戻ります。届かなかった結果は端末に残り、次の結果を送るときか
Club を開いたときに送り直します)。
自己ベストの並びは盤面が人ごとに違い、同じ盤面で比べるのは全員が同じ盤面になるデイリー(Minesweeper と Number Recall を除く)だけです。
PixApps が運用する Public Club House は
参加が誰にでも開かれ、表示名と結果が参加者と pixapps.ai の公開ページに出ます(アカウント
登録はありません)。入口(設定の Advanced かホームの Play together)を押すまで Club House の
コードは読み込まれず、参加(Join)を押すまでどのサーバーにも通信しません
([docs/PRODUCT_PRINCIPLES.md](docs/PRODUCT_PRINCIPLES.md)「Club House」、
[docs/architecture/club.md](docs/architecture/club.md))。

詳細は [docs/PRODUCT_PRINCIPLES.md](docs/PRODUCT_PRINCIPLES.md) を参照してください。

## アプリと収録ゲーム

アプリは 1 つだけで、現在のコードは 80 本を正式収録し、28 本がNearby Playに対応しています(2026-11-07、追加分のストア配布は別途)。
ただし iOS アプリは Texas Hold’em と Blackjack を出さないので、**iOS アプリは 78 本、Nearby Play は 26 本(4 席は 8 本)**です
(2026-11-11、iOS 1.8.5 から。App Store の個人アカウントでは模擬ギャンブルのゲームを出せないため —
[docs/PRODUCT_PRINCIPLES.md](docs/PRODUCT_PRINCIPLES.md)「iOS で出さないタイトル」)。Android アプリは 80 本です。
Web 版は正式収録 80 本に[先行公開 5 本](docs/WEB_VERSION.md#先行公開ベータ)を加えた **85 本**です。
先行公開の 5 本は BETA 表示で、更新時に保存データがリセットされる場合があります。

- appId: `com.pixapps.simplegames`
- appName: `Simple Games: Offline Games`(ランチャー表示名: `Simple Games`)
- パス: [apps/simple-games](apps/simple-games)

2026-10-25のオーナー判断でChess / Nested Tic-Tac-Toe / Scopa / Nimを正式収録へ変更しました。
2026-10-29のオーナー判断で、Web先行公開(ベータ)だった残り20本もすべて正式収録へ変更しました(1.7.0)。
以下のWeb公開経緯は当時の記録です。現在のコードは正式80本(2026-11-07にFrost Route / River Cargoを正式収録)＋Web先行公開5本＋収録見送り2本(Falling Blocks、Marble Weave。後者は2026-11-03のオーナー判断で取り下げ)＝87エントリです。No. 74〜76の検証・配信記録は [実装記録](docs/plans/2026-11-03-classic-cards-74-76.md) を参照してください。
Androidでは28本、iOSでは26本のゲームトップから「誰かと遊ぶ」で近くの相手を募集・検索できます。
Bluetoothまたは同一Wi-Fiで、hostが参加を承認し、人間全員がReadyにして始めます。
17本の1対1通信に加え、固定席の11本は人間/CPUの混成対局に対応します(Durakは2席、他10本は4席。iOSアプリはTexas Hold’em / Blackjackを除く9本)。
Web版はCPU戦で、近隣対戦の実行コードを含めません。今回のストア配布と追加6本の実機通信は未確認です。

追加6本: Indian Rummy / Crazy Eights / Spades / Durak / Texas Hold'em / Blackjack(Texas Hold'em と Blackjack は Android アプリと Web 版だけ)。
すべてターン制。ホールデムのチップとブラックジャックの点数はゲーム内だけで、購入・換金はできません。
既存10本を含む16本のトランプにオリジナルSVGカードを採用しています。
[仕様・検証記録](docs/plans/2026-11-05-six-card-games.md)に各ゲームのルールと確認範囲を記載しています。

並び順はコレクションホームの表示順(`apps/simple-games/src/app/registry.ts`)です。
フォルダはすべて `apps/simple-games/src/games/` 以下にあります。

| ゲーム                               | フォルダ              | 進行                                     | 無料・無制限の助け                                 | ルール文書                                                         |
| ------------------------------------ | --------------------- | ---------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------ |
| Sudoku(ナンプレ)                     | `sudoku/`             | 100 レベル + デイリー + フリープレイ     | Undo / Hint                                        | [docs/SUDOKU_RULES.md](docs/SUDOKU_RULES.md)                       |
| Solitaire(クロンダイク)              | `solitaire/`          | フリー配札 + デイリー配札                | Undo / Hint(定石の合法手)                          | [docs/SOLITAIRE_RULES.md](docs/SOLITAIRE_RULES.md)                 |
| Spider Solitaire                     | `spider-solitaire/`   | フリー配札 + デイリー配札(スート数 3 種) | Undo / Hint(定石の合法手)                          | [docs/SPIDER_SOLITAIRE_RULES.md](docs/SPIDER_SOLITAIRE_RULES.md)   |
| FreeCell                             | `freecell/`           | フリー配札 + デイリー配札                | Undo(Hint なし)                                    | [docs/FREECELL_RULES.md](docs/FREECELL_RULES.md)                   |
| Hearts(ハーツ)                       | `hearts/`             | CPU 対局・難易度 3 種(デイリーなし)      | 出せる札の表示(Undo / Hint なし)                   | [docs/HEARTS_RULES.md](docs/HEARTS_RULES.md)                       |
| Gin Rummy(ジンラミー)                | `gin-rummy/`          | CPU 対局・難易度 3 種(デイリーなし)      | メルド整理とデッドウッド表示(Undo / Hint なし)     | [docs/GIN_RUMMY_RULES.md](docs/GIN_RUMMY_RULES.md)                 |
| Minesweeper                          | `minesweeper/`        | 難易度 3 種 + デイリー                   | Hint(Undo なし)                                    | [docs/MINESWEEPER_RULES.md](docs/MINESWEEPER_RULES.md)             |
| Mahjong Solitaire(麻雀ソリティア)    | `mahjong-solitaire/`  | 100 レベル + デイリー                    | Undo / Hint(取れる一致ペア)                        | [docs/MAHJONG_SOLITAIRE_RULES.md](docs/MAHJONG_SOLITAIRE_RULES.md) |
| 2048                                 | `2048/`               | エンドレス(レベルなし)                   | Undo(Hint なし)                                    | [docs/GAME_2048_RULES.md](docs/GAME_2048_RULES.md)                 |
| Block Puzzle                         | `block-puzzle/`       | エンドレス(レベルなし)                   | Undo(Hint なし)                                    | [docs/BLOCK_PUZZLE_RULES.md](docs/BLOCK_PUZZLE_RULES.md)           |
| Ludo(西洋すごろく)                   | `ludo/`               | CPU 対局・難易度 3 種(デイリーなし)      | 動かせるコマの常時表示(Undo / Hint なし)           | [docs/LUDO_RULES.md](docs/LUDO_RULES.md)                           |
| Checkers(チェッカー)                 | `checkers/`           | CPU 対局・難易度 3 種(デイリーなし)      | Undo + 動かせる駒と行き先の表示(Hint なし)         | [docs/CHECKERS_RULES.md](docs/CHECKERS_RULES.md)                   |
| Reversi                              | `reversi/`            | CPU 対局・難易度 3 種(デイリーなし)      | Undo(Hint なし)                                    | [docs/REVERSI_RULES.md](docs/REVERSI_RULES.md)                     |
| Connect Four                         | `connect-four/`       | CPU 対局・難易度 3 種(デイリーなし)      | Undo(Hint なし)                                    | [docs/CONNECT_FOUR_RULES.md](docs/CONNECT_FOUR_RULES.md)           |
| Gomoku(五目並べ)                     | `gomoku/`             | CPU 対局・難易度 3 種(デイリーなし)      | Undo(Hint なし)                                    | [docs/GOMOKU_RULES.md](docs/GOMOKU_RULES.md)                       |
| Bubble Pop                           | `bubble-pop/`         | 100 レベル(デイリーなし)                 | 常時フル軌道ガイド(Undo / Hint なし)               | [docs/BUBBLE_POP_RULES.md](docs/BUBBLE_POP_RULES.md)               |
| Brick Breaker                        | `brick-breaker/`      | 100 レベル(デイリーなし)                 | 同じ盤面への即時リトライ(Undo / Hint なし)         | [docs/BRICK_BREAKER_RULES.md](docs/BRICK_BREAKER_RULES.md)         |
| Nonogram                             | `nonogram/`           | 100 レベル + デイリー + フリープレイ     | Hint(Undo なし)                                    | [docs/NONOGRAM_RULES.md](docs/NONOGRAM_RULES.md)                   |
| Takuzu(バイナリーパズル)             | `takuzu/`             | 100 レベル + デイリー + フリープレイ     | Hint(Undo なし)                                    | [docs/TAKUZU_RULES.md](docs/TAKUZU_RULES.md)                       |
| Futoshiki(不等式)                    | `futoshiki/`          | 100 レベル + デイリー + フリープレイ     | Undo / Hint                                        | [docs/FUTOSHIKI_RULES.md](docs/FUTOSHIKI_RULES.md)                 |
| Kakuro(クロスサム)                   | `kakuro/`             | 100 レベル + デイリー + フリープレイ     | Undo / Hint                                        | [docs/KAKURO_RULES.md](docs/KAKURO_RULES.md)                       |
| Number Match                         | `number-match/`       | 100 レベル + デイリー + フリープレイ     | Undo / Hint                                        | [docs/NUMBER_MATCH_RULES.md](docs/NUMBER_MATCH_RULES.md)           |
| Quick Math(計算ドリル)               | `quick-math/`         | 100 レベル + デイリー                    | 無制限の解き直し + 途中保存(Undo / Hint なし)      | [docs/QUICK_MATH_RULES.md](docs/QUICK_MATH_RULES.md)               |
| Schulte Table(順番タッチ)            | `schulte-table/`      | 100 レベル + デイリー                    | 同じ面への即時リトライ(Undo / Hint なし)           | [docs/SCHULTE_TABLE_RULES.md](docs/SCHULTE_TABLE_RULES.md)         |
| Number Recall(位置記憶)              | `number-recall/`      | 100 レベル + デイリー                    | 同レベル・新配置への即時リトライ(Undo / Hint なし) | [docs/NUMBER_RECALL_RULES.md](docs/NUMBER_RECALL_RULES.md)         |
| Water Sort                           | `water-sort/`         | 100 レベル + デイリー + フリープレイ     | Undo / Hint(ソルバー証明付き)                      | [docs/WATER_SORT_RULES.md](docs/WATER_SORT_RULES.md)               |
| Sliding Puzzle                       | `sliding-puzzle/`     | 100 レベル + デイリー                    | Undo(Hint なし)                                    | [docs/SLIDING_PUZZLE_RULES.md](docs/SLIDING_PUZZLE_RULES.md)       |
| Memory Match(神経衰弱)               | `memory-match/`       | 難易度 3 種 + デイリー                   | 同じ盤面への再挑戦(Undo / Hint なし)               | [docs/MEMORY_MATCH_RULES.md](docs/MEMORY_MATCH_RULES.md)           |
| Sky Fighter                          | `sky-fighter/`        | 100 レベル(デイリーなし)                 | 同じレベルへの即時リトライ(Undo / Hint なし)       | [docs/SKY_FIGHTER_RULES.md](docs/SKY_FIGHTER_RULES.md)             |
| Bunny Hop                            | `bunny-hop/`          | エンドレス(レベルなし)                   | 次のランへの即時リトライ(Undo / Hint なし)         | [docs/BUNNY_HOP_RULES.md](docs/BUNNY_HOP_RULES.md)                 |
| Crown Grid(王冠配置パズル)           | `crown-grid/`         | 難易度 3 種 + デイリー                   | Hint(Undo なし)                                    | [docs/CROWN_GRID_RULES.md](docs/CROWN_GRID_RULES.md)               |
| Number Path(数字の一筆書き)          | `number-path/`        | 難易度 3 種 + デイリー                   | Undo / Hint(証明付きの次の 1 マス)                 | [docs/NUMBER_PATH_RULES.md](docs/NUMBER_PATH_RULES.md)             |
| Shape Regions(図形分割)              | `shape-regions/`      | 難易度 3 種 + デイリー                   | Undo / Hint                                        | [docs/SHAPE_REGIONS_RULES.md](docs/SHAPE_REGIONS_RULES.md)         |
| Yacht(サイコロ)                      | `yacht/`              | CPU 対戦(12 手番ずつ)                    | なし(3 回まで振り直せる)                           | [docs/YACHT_RULES.md](docs/YACHT_RULES.md)                         |
| Mancala(種まき・CPU 対戦)            | `mancala/`            | CPU 3 段階                               | Undo                                               | [docs/MANCALA_RULES.md](docs/MANCALA_RULES.md)                     |
| Dominoes(牌つなぎ・CPU 対戦)         | `dominoes/`           | CPU 1 段階                               | なし                                               | [docs/DOMINOES_RULES.md](docs/DOMINOES_RULES.md)                   |
| Hit & Blow(推理)                     | `hit-and-blow/`       | 難易度 3 種                              | なし(推測は無制限)                                 | [docs/HIT_AND_BLOW_RULES.md](docs/HIT_AND_BLOW_RULES.md)           |
| Dots and Boxes(陣取り・CPU)          | `dots-and-boxes/`     | 盤 3 サイズ                              | Undo                                               | [docs/DOTS_AND_BOXES_RULES.md](docs/DOTS_AND_BOXES_RULES.md)       |
| Binary Balance(二値配置・リンクつき) | `binary-balance/`     | 難易度 3 種 + デイリー                   | Hint(Undo なし)                                    | [docs/BINARY_BALANCE_RULES.md](docs/BINARY_BALANCE_RULES.md)       |
| Sudoku 6×6(小さな数独)               | `sudoku-6x6/`         | 難易度 3 種 + デイリー                   | Undo / Hint / メモ                                 | [docs/SUDOKU_6X6_RULES.md](docs/SUDOKU_6X6_RULES.md)               |
| Box Regions(長方形分割)              | `box-regions/`        | 難易度 3 種 + デイリー                   | Undo / Hint                                        | [docs/BOX_REGIONS_RULES.md](docs/BOX_REGIONS_RULES.md)             |
| Unblock Puzzle                       | `unblock-puzzle/`     | 難易度 3 種 + デイリー                   | Undo / Reset / Hint(最短解の次の一手)              | [ルール](docs/UNBLOCK_PUZZLE_RULES.md)                             |
| Snake                                | `snake/`              | エンドレス(速度 3 種、デイリーなし)      | なし(Pause と、同じ盤面での再挑戦)                 | [ルール](docs/SNAKE_RULES.md)                                      |
| Loop Puzzle                          | `loop-puzzle/`        | 盤 3 サイズ + デイリー                   | Undo / Hint                                        | [ルール](docs/LOOP_PUZZLE_RULES.md)                                |
| Bridges                              | `bridges/`            | 難易度 3 種 + デイリー                   | Undo / Hint                                        | [ルール](docs/BRIDGES_RULES.md)                                    |
| Peg Solitaire                        | `peg-solitaire/`      | 盤 2 種(English / Triangle 54 問)        | Undo / Restart(Hint なし)                          | [ルール](docs/PEG_SOLITAIRE_RULES.md)                              |
| Chess(チェス)                        | `chess/`              | CPU 3段階・先後選択 / 近隣対戦           | CPU戦Undo・合法手表示                              | [ルール](docs/CHESS_RULES.md)                                      |
| Gem Swap                             | `gem-swap/`           | Free Play(5 色 / 6 色)                   | Undo(ラウンドの中で無制限)                         | [ルール](docs/GEM_SWAP_RULES.md)                                   |
| Pipe Link                            | `pipe-link/`          | 難易度 3 種 + デイリー                   | Undo / Hint(盤面から証明できる 1 枚)               | [ルール](docs/PIPE_LINK_RULES.md)                                  |
| Bounce Up                            | `bounce-up/`          | エンドレス(足場 Normal / Wide)           | なし(即時リトライ・Wide)                           | [ルール](docs/BOUNCE_UP_RULES.md)                                  |
| Echo Pads                            | `echo-pads/`          | Levels 22 + デイリー                     | 聞き直し / Pace 3 段(Hint なし)                    | [ルール](docs/ECHO_PADS_RULES.md)                                  |
| Road Weave                           | `overtake/`           | Levels 100(1 位でクリア)                 | なし(同一コースの即時再走)                         | [ルール](docs/OVERTAKE_RULES.md)                                   |
| Make the Target                      | `make-the-target/`    | 難易度 3 種 + デイリー                   | Undo / Restart(Hint なし)                          | [ルール](docs/MAKE_THE_TARGET_RULES.md)                            |
| Nested Tic-Tac-Toe                   | `nested-tic-tac-toe/` | CPU 3段階・先後選択 / 近隣対戦           | CPU戦Undo・打てる小盤表示                          | [ルール](docs/NESTED_TIC_TAC_TOE_RULES.md)                         |
| Scopa                                | `scopa/`              | 11点先取・CPU / 近隣対戦                 | 取れる札の表示                                     | [ルール](docs/SCOPA_RULES.md)                                      |
| Tangram                              | `tangram/`            | 図形集 3 ティア + デイリー               | Undo / Easy の内側の線(Hint なし)                  | [ルール](docs/TANGRAM_RULES.md)                                    |
| Light Grid                           | `light-grid/`         | 盤 3 サイズ                              | Undo / 再挑戦 / Hint(解の 1 マス)                  | [ルール](docs/LIGHT_GRID_RULES.md)                                 |
| Color Flood                          | `color-flood/`        | 盤 3 サイズ(手数の上限なし)              | Undo / 同じ盤面に再挑戦                            | [ルール](docs/COLOR_FLOOD_RULES.md)                                |
| Three Peaks                          | `three-peaks/`        | フリー配札(デイリーなし)                 | Undo / 同じ配札に再挑戦                            | [ルール](docs/THREE_PEAKS_RULES.md)                                |
| Nim                                  | `nim/`                | CPU 3段階 / 近隣対戦                     | CPU戦Undo                                          | [ルール](docs/NIM_RULES.md)                                        |
| Knight’s Tour                        | `knight-tour/`        | 盤 3 サイズ(5×5 / 6×6 / 8×8)             | 合法手表示 / Undo / 再挑戦                         | [ルール](docs/KNIGHT_TOUR_RULES.md)                                |
| Formation Fire                       | `invaders/`           | 20 ステージ                              | なし(同じ開始条件での即時リトライ)                 | [ルール](docs/INVADERS_RULES.md)                                   |
| Paddle Rally                         | `paddle-rally/`       | CPU 対戦・難易度 3 種                    | なし(即時の再戦)                                   | [ルール](docs/PADDLE_RALLY_RULES.md)                               |
| Hanoi Towers                         | `hanoi-towers/`       | 円盤 3 / 4 / 5 枚                        | Undo(Hint なし)                                    | [ルール](docs/HANOI_TOWERS_RULES.md)                               |
| Maze Escape                          | `maze-escape/`        | 迷路 3 サイズ                            | Undo / Hint(次の 1 歩)                             | [ルール](docs/MAZE_ESCAPE_RULES.md)                                |
| Crazy Eights | `crazy-eights/` | 4席・CPU / Nearby | 出せる札とスート選択 | [ルール](docs/CRAZY_EIGHTS_RULES.md) |
| Durak | `durak/` | 2席・CPU / Nearby | 合法な攻撃・防御の表示 | [ルール](docs/DURAK_RULES.md) |
| Spades | `spades/` | 4席・チーム戦・CPU / Nearby | ビッドと出せる札の表示 | [ルール](docs/SPADES_RULES.md) |
| Texas Hold’em | `texas-holdem/` | 4席・CPU / Nearby | 選べるアクションとレイズ範囲 | [ルール](docs/TEXAS_HOLDEM_RULES.md) |
| Blackjack | `blackjack/` | 4席・共通ディーラー・CPU / Nearby | 合法なヒット・スタンド・ダブル・スプリット | [ルール](docs/BLACKJACK_RULES.md) |
| Indian Rummy | `indian-rummy/` | 4席・CPU / Nearby | グループ分け・宣言条件の確認 | [ルール](docs/INDIAN_RUMMY_RULES.md) |

「フリープレイ」は、レベルの坂とデイリーの隣にある**ティアを選んで新しい盤面を引く入口**です
(2026-09-03 追加)。ティアはレベル 10 / 50 / 95 と同じ生成条件で seed だけが違い、レベル進行にも
デイリーの記録にも触れません。Hard を遊ぶために 70 レベル登る必要はなく、100 を終えた人にも
1 日 1 問以上の盤面が残ります。どのゲームの手応えも「自分の記録との差(`+0:18` / `−0:05`)」
「完成した盤面を見せてから出る結果カード」「揃った・消した・できた大きさに応じて高くなる
効果音」までで、ストリーク・称号・タイマー・通知は作りません
([docs/PRODUCT_PRINCIPLES.md](docs/PRODUCT_PRINCIPLES.md)「UI / UX の原則」)。

助けの内容がゲームごとに違うのは意図したものです。**どのゲームにも無料・無制限の助けを
用意し、その形はそのゲームの中身を空にしないものを選びます**(Minesweeper は推測なしで
解ける保証があるため Undo を作らず、Nonogram は印がタップで自由に付け外しできるため
Undo を作らず、Takuzu も空 → 0 → 1 → 空 とタップで一巡できてどの手もそのまま戻せるため
Undo を作らず、Sliding Puzzle は盤面に隠れた情報がないため Hint を作らず、Memory Match は
記憶そのものが中身のため Undo も Hint も作らず、代わりに同じ盤面への再挑戦を無料にして
います。2048 と Block Puzzle は盤面に隠れた情報がないため Hint を作らず、そのぶん Undo を
無制限にしています。Bunny Hop はリアルタイムの反射が中身のため Undo も Hint も作らず、
代わりに次のランへの即時リトライを無料にしています。FreeCell は 52 枚すべてが最初から
表向きで隠れた情報が 1 つもないため Hint を作らず、Undo を無制限にしています。Spider は
伏せカードがあり見えていない情報が実在するため、Solitaire と同じく Hint を持ちます。
Reversi と Connect Four も盤面がすべて見えているため Hint を作らず、Undo だけを
持ちます。Gomoku も同じ理由で Undo だけです。Checkers は Undo に加えて「動かせる駒と
その行き先」を示します — 捕獲義務(取れるときは取る手しか打てない)が初心者の最初の壁で
あり、跳べる駒だけが選べる形にすると規則が説明ではなく操作として伝わるためで、これは
ルールの可視化であって最善手の提案ではありません。Bubble Pop は物理が決定的で盤面に
隠れた情報が無いため、着弾セルまでの軌道ガイドを常時無料で表示し(他社がコイン・広告視聴の
後ろに置く定番機能をそのまま全員に渡す形です)、ポップするか・何が落ちるかは示しません —
そこを読むのがこのゲームの中身であるため Undo も Hint も作らず、失敗したら同じ盤面への
即時リトライを無料にしています。Hearts と Gin Rummy は隠れた情報がある
対局なので、どちらにも Undo を作りません — CPU の応手を見てから戻せる Undo では戻せるのは
手だけで、知ってしまったことは戻らず、取り消せない情報の漏れになるためです(Minesweeper の
「取り消せるなら賭けが残らない」と同族の理由)。代わりに Hearts は「出せる札」を常時示し
(スートを追う義務・初トリックの点札禁止・ブレイク前の ♥ リード禁止の可視化で、Checkers の
「動かせる駒の表示」と同じ物差しです)、Gin Rummy はメルドを自動で整理してデッドウッドを
常時表示します — どちらもルールが定める制約と算術であって、何を渡し・何を引き・いつノックする
かの判断は残ります。Ludo にも Undo を作りません — 出目を維持したまま戻せば次の出目を知った
うえでの先読みになり、振り直せば Undo がリロールになって「同じシードなら同じ出目」という
決定性と両立しないためで、どちらへ倒しても成立しません([docs/LUDO_RULES.md](docs/LUDO_RULES.md)
§3 / §6)。助けは動かせるコマの常時表示だけで、これも Checkers の「動かせる駒の表示」と同じ
ルールの可視化です。Futoshiki と Kakuro は Sudoku と同じ側で、Undo と Hint の両方を持ちます —
メモを置いたマスに数字を入れると同じ行・列やひと続きのメモが自動で消えるため、1 手が非自明に
不可逆になり、戻す先のある Undo が実在するからです。出題が常に一意解であることは、論理だけで
正当化できる次の一手が必ずあるということでもあるので、Hint にも誠実に言えることが残ります。
ドリル 3 本は、Schulte Table と Quick Math が「探すこと・計算すること」
そのものを中身とするため次の一手を教えず、Number Recall はタップが記憶の主張そのもので
あるため Undo を作りません)。
理由は各ルール文書と
[docs/PRODUCT_PRINCIPLES.md](docs/PRODUCT_PRINCIPLES.md)。

**脳トレドリル 3 本(Quick Math / Schulte Table / Number Recall)は効能を謳いません。**
「脳年齢」「IQ」「認知機能の改善」はアプリ内文言にもストア文言にも書きません。
科学的裏付けが係争的な主張であり、Honest by design と両立しないためです。この不在は
`.github/scripts/check-principles.sh` §7 が CI で検査します(英語・日本語の範囲)。
同じ理由で、このジャンルの定番である**制限時間・タイムアタックも作りません** —
時間は記録するだけで、締切にはしません([docs/SCHULTE_TABLE_RULES.md](docs/SCHULTE_TABLE_RULES.md) §14)。

### 2026-10-02 に正式収録した 11 本

Web 版は新作の先行公開チャンネルです([docs/WEB_VERSION.md](docs/WEB_VERSION.md)
「先行公開(ベータ)」)。上の表の末尾 11 本(Crown Grid から Box Regions まで)は
2026-09-26 から 2026-09-29(UTC)に Web 版だけで先行公開し、**2026-10-02 にアプリへ正式収録**
しました(その後の新作 5 本は同じチャンネルで 2026-10-19 から Web 版に出ており、さらに次の
10 本も実装済みです — 52〜56 の 5 本は 2026-10-22 から、47〜51 の 5 本は 2026-10-23(JST、UTC では
2026-10-22 17:33)から Web 版に出ています(Bounce Up の題は 2026-10-22 に製品オーナーが「このまま」と判断済み)。下の「Web 先行公開(ベータ)」)。
2 週間の安定稼働という基準を満たす前に、作者の判断で収録しました
(経緯は WEB_VERSION.md に記録)。保存スキーマはこの収録で凍結し、以後は移行だけで変えます。
この 11 本はゲーム別ガイドページがまだ無いので、「詳しく見る」のリンクはありません。

Crown Grid はタップで 空 → × → 王冠 と一巡でき(なぞると × をまとめて置く)、どの手も
そのまま戻せるため Takuzu と同じく Undo を作りません。Number Path は道を引き直す
操作がストローク単位で不可逆なので Undo を持ち、Hint は「今の道が唯一の解の途中なら
次の 1 マス、外れていれば戻る地点」を示します(一意解なので誠実に言えることが
あります)。Shape Regions は領域の出し入れが非自明に不可逆なので Undo を持ちます。

issue #210 の 3 本は、Crown Grid / Number Path と合わせて **5 種類のパズル練習セット**
([docs/PUZZLE_PRACTICE_SET.md](docs/PUZZLE_PRACTICE_SET.md))です。Binary Balance は
Takuzu と同じ二値配置ですが「同じ並びの行禁止」を持たず、代わりに `=` / `×` のリンクを
持つ別のルール集合(Takuzu の改名ではありません)。Sudoku 6×6 は 2 行 × 3 列のボックスを
持つ小さな数独で、9×9 の Sudoku とは別のゲーム ID です。Box Regions は盤面を長方形の箱に
切り分けるパズルで、Shape Regions(5 種のポリオミノ)とは合法な形の集合が違います。
比較対象の他社ゲーム名は説明にだけ使い、正式ゲーム名にはしません
([docs/BRAND.md](docs/BRAND.md)「自社タイトルと比較対象の名前」)。

issue #197 の 5 本は、既存の得意分野(論理パズル)ではなく**遊びの語彙が違う**ものを
選んでいます — サイコロ(Yacht)、種まき(Mancala)、手札のタイル(Dominoes)、仮説と
答え合わせ(Hit & Blow)、線を引く陣取り(Dots and Boxes)。助けの形もそれぞれ違います:
Mancala と Dots and Boxes は完全情報の CPU 対戦なので Undo を持ち Hint は作りません
(Reversi と同じ判断)。Yacht は振った目が情報であり欄の選択が決断なので Undo も Hint も
置かず、3 回までの振り直しがこのゲームの助けです。Dominoes は引いた牌が情報なので
戻せば山を覗くことになり、Hit & Blow は推測そのものが情報なので消せば推理が壊れます —
どちらも Undo を持たず、Hit & Blow は推測回数に上限を置きません。

### 2026-10-29 に正式収録した 20 本(Web 先行公開の記録)

上の表の Unblock Puzzle から Maze Escape までのうち、2026-10-25 に収録した Chess / Nested Tic-Tac-Toe / Scopa / Nim を除く 20 本は Web 版だけで先行公開(ベータ)し、
**2026-10-29 に製品オーナーの判断でアプリへ正式収録**しました(1.7.0)。2 週間の安定稼働という基準を
満たす前の収録です(経緯は [docs/WEB_VERSION.md](docs/WEB_VERSION.md)「先行公開」と
[docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md) の 2026-10-29 の節)。保存スキーマはこの収録で
凍結し、以後は移行だけで変えます。20 本ともゲーム別ガイドページがまだ無いので、「詳しく見る」のリンクは
ありません。各ルール文書が正式収録の前に求めていた題の商標・ストアの検索などは未了のまま収録しました
(各文書の冒頭)。Falling Blocks は同日に先行公開から取り下げ、収録していません。**以下の段落と表は
先行公開の当時の記録で、「アプリには出ません」「ストア掲載文にも載せません」などは当時の状態です。**

**この組を追加した当時は正式収録41本＋Web先行公開20本＝61本。** No. 57〜61 は
2026-10-23 の追加です。公開と検証の記録は
[今回の追加記録](docs/plans/2026-10-23-five-games-57-61.md)を参照してください。

| 新作          | 内容                                         | 助け                         | 仕様                                |
| ------------- | -------------------------------------------- | ---------------------------- | ----------------------------------- |
| Light Grid    | 自分と上下左右の点灯を反転し、すべて消す     | Undo・再挑戦・解に基づくHint | [ルール](docs/LIGHT_GRID_RULES.md)  |
| Color Flood   | 左上から同じ色の領域を広げる。手数の上限なし | Undo・同じ盤面に再挑戦       | [ルール](docs/COLOR_FLOOD_RULES.md) |
| Three Peaks   | 1つ違いの札を重ね、3つの山を取り除く         | Undo・同じ配札に再挑戦       | [ルール](docs/THREE_PEAKS_RULES.md) |
| Knight’s Tour | ナイトの動きで全マスを1回ずつ訪れる          | 合法手表示・Undo・再挑戦     | [ルール](docs/KNIGHT_TOUR_RULES.md) |

42〜46 本目の新作 5 本は、**Web 版だけの先行公開(ベータ)**向けにこのリポジトリで実装しました
(2026-10-17。仕様の正は各ルール文書、経緯は
[docs/plans/2026-10-17-unblock-snake-loop-bridges-peg.md](docs/plans/2026-10-17-unblock-snake-loop-bridges-peg.md))。
registry に `channel: 'web-beta'` で登録してあり、**アプリには出ません**。上の 41 本には数えず、
ストア掲載文にも載せません。**Web 版では 2026-10-19 から先行公開しています**(Web 版を配信する
pixapps-landing の #201 で同期)。タイトルカードに「BETA」バッジが付き、ベータ中はスキーマ変更で保存データが
消えることがあります(en / ja ではその旨を表示)。正式収録は Web で公開してからの 2 週間の
安定稼働と計測を見て人間が判断します([docs/WEB_VERSION.md](docs/WEB_VERSION.md)「先行公開(ベータ)」)。
5 本とも Club House には登録しません。

| ゲーム         | カテゴリ   | 内容                                                                    | フォルダ          | 進行                                                         | 無料・無制限の助け                                | ルール文書                                                   |
| -------------- | ---------- | ----------------------------------------------------------------------- | ----------------- | ------------------------------------------------------------ | ------------------------------------------------- | ------------------------------------------------------------ |
| Unblock Puzzle | パズル     | 6×6 の盤でブロックを滑らせ、ターゲットを右の出口から出す空間推理        | `unblock-puzzle/` | 難易度 3 種 + デイリー                                       | Undo / Reset / Hint(最短解の次の一手。探索に上限) | [docs/UNBLOCK_PUZZLE_RULES.md](docs/UNBLOCK_PUZZLE_RULES.md) |
| Snake          | アーケード | 14×14 の盤でヘビを操り、食べて伸びる。壁か自分に当たれば終わり          | `snake/`          | エンドレス(速度 3 種、デイリーなし)                          | なし(Pause と、同じ盤面での再挑戦 / 新しいゲーム) | [docs/SNAKE_RULES.md](docs/SNAKE_RULES.md)                   |
| Loop Puzzle    | ロジック   | 数字を手がかりに点を結び、1 本の閉じたループを引く                      | `loop-puzzle/`    | 盤 3 サイズ(4×4 / 5×5 / 6×6)+ デイリー                       | Undo / Hint(唯一解と違う印か、次に決まる 1 辺)    | [docs/LOOP_PUZZLE_RULES.md](docs/LOOP_PUZZLE_RULES.md)       |
| Bridges        | ロジック   | 数字の島を縦横の橋(2 島の間は 2 本まで)で結び、全島を 1 つにつなぐ      | `bridges/`        | 難易度 3 種(7×7 / 9×9 / 10×10)+ デイリー                     | Undo / Hint(答えとの矛盾か、盤面から証明できる橋) | [docs/BRIDGES_RULES.md](docs/BRIDGES_RULES.md)               |
| Peg Solitaire  | パズル     | コマを縦横(Triangle は 6 方向)に跳び越えて取り除き、最後の 1 個を目指す | `peg-solitaire/`  | 盤 2 種(English 33 穴 / Triangle 15 穴・54 問、デイリーなし) | Undo / Restart(Hint なし)                         | [docs/PEG_SOLITAIRE_RULES.md](docs/PEG_SOLITAIRE_RULES.md)   |

47〜51 本目の新作 5 本(Chess / Gem Swap / Pipe Link / Bounce Up / Echo Pads)は、同じ
**Web 版だけの先行公開(ベータ)**向けにこのリポジトリで実装しました(2026-10-19 に着手、2026-10-22 に
5 本とも遊べる形まで。仕様の正は各ルール文書、経緯は
[docs/plans/2026-10-19-chess-gem-swap-pipe-link-bounce-up-echo-pads.md](docs/plans/2026-10-19-chess-gem-swap-pipe-link-bounce-up-echo-pads.md))。
registry では 2026-10-22 に 5 本とも `'in-development'` から `channel: 'web-beta'` に変えました(製品オーナーの
依頼は「Web 公開まで」。計画の判断 4 は Chess を別 PR にして残り 4 本を Chess で待たせないことでしたが、
5 本が同時に仕上がったので 1 つの PR で出しました)。5 本とも**アプリには出ません**。**Web 版では
2026-10-23(JST、UTC では 2026-10-22 17:33)から先行公開しています**(Web 版を配信する pixapps-landing の
#206 で landing の一覧を `IN_DEVELOPMENT_GAME_IDS` から `WEB_BETA_GAME_IDS` へ移し、このリポジトリの #253 の
マージ後に、製品オーナーの承認を得て「Publish Simple Games (web)」を実行して同期した。本番への反映は
Cloudflare Pages の Git 連携によるもので、このリポジトリからは観測していない)。それまでの配信物にも 5 本の
チャンクは入っていましたが、`'in-development'` のときのビルドだったので開けませんでした。
タイトルカードに「BETA」バッジが付き、ベータ中はスキーマ変更で保存データが消えることがあります
(en / ja ではその旨を表示)。正式収録の判断のための 2 週間の時計は、5 本とも 2026-10-23(JST)から
動いています。実機では 5 本とも何も確かめておらず、`ja` と残る 12 言語の文言は AI が書いて誰も読んで
いません。題の商標・ストアの検索は 5 本とも正式収録の前に行います。Bounce Up は同名作がありますが、製品オーナーが
2026-10-22 に「この題のまま Web 版へ出す」と判断しました([docs/BOUNCE_UP_RULES.md](docs/BOUNCE_UP_RULES.md)
冒頭と §12)。上の 41 本には数えず、
ストア掲載文にも載せず、Club House にも登録しません。

| ゲーム    | カテゴリ   | 内容                                                                                                             | フォルダ     | 進行                                                           | 無料・無制限の助け                                                        | ルール文書                                         |
| --------- | ---------- | ---------------------------------------------------------------------------------------------------------------- | ------------ | -------------------------------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------- |
| Gem Swap  | パズル     | 8×8 の盤で隣り合う 2 つの宝石を入れ替え、同じ種類を縦横に 3 つ以上並べて消す。1 ラウンドは成立した入れ替え 30 回 | `gem-swap/`  | Free Play(5 色 / 6 色、デイリーなし。途中保存)                 | Undo(ラウンドの中で無制限。同じ盤面でもう一度)                            | [docs/GEM_SWAP_RULES.md](docs/GEM_SWAP_RULES.md)   |
| Pipe Link | ロジック   | 格子のタイルを回してパイプをつなぎ、水源からすべてのタイルへ水を通す                                             | `pipe-link/` | 難易度 3 種(5×5 / 7×7 / 8×8)+ デイリー(途中保存)               | Undo / Hint(盤面から証明できる 1 枚)                                      | [docs/PIPE_LINK_RULES.md](docs/PIPE_LINK_RULES.md) |
| Bounce Up | アーケード | 足場に乗るたびに自動で跳ね、左右に動いて上の足場へ登っていく。記録は登った最大の高さ                             | `bounce-up/` | エンドレス(足場の幅 Normal / Wide、デイリーなし。途中保存なし) | なし(確認なしの即時リトライと、❚❚・Wide)                                  | [docs/BOUNCE_UP_RULES.md](docs/BOUNCE_UP_RULES.md) |
| Echo Pads | ドリル     | 光って鳴るパッドの順番を覚え、同じ順番にタップして返す                                                           | `echo-pads/` | Levels 22(4 / 6 パッド × 目標長 4〜14)+ デイリー(途中保存)     | 聞き直し(入力の前と失敗の後)/ Pace 3 段(Calm / Normal / Quick。Hint なし) | [docs/ECHO_PADS_RULES.md](docs/ECHO_PADS_RULES.md) |

52〜56 本目の新作 5 本(Overtake / Make the Target / Nested Tic-Tac-Toe / Scopa / Tangram)は、同じ
**Web 版だけの先行公開(ベータ)**向けにこのリポジトリで実装しました(2026-10-20 に着手、2026-10-21 に
5 本とも遊べる形まで。仕様の正は各ルール文書、経緯は
[docs/plans/2026-10-20-overtake-make-the-target-nested-tic-tac-toe-scopa-tangram.md](docs/plans/2026-10-20-overtake-make-the-target-nested-tic-tac-toe-scopa-tangram.md))。
registry では 5 本とも `channel: 'web-beta'` です。Make the Target / Nested Tic-Tac-Toe / Tangram の 3 本は
2026-10-21 に `'in-development'` から変え、Overtake と Scopa の 2 本は 2026-10-22 に製品オーナーの指示
(「Overtake, Scopa は Web に出したいです。計画が間違ってる。このタイミングで、実機の確認はできない。」)で
変えました。Overtake は実機での試作(Phase 0)を行わないまま、[docs/OVERTAKE_RULES.md](docs/OVERTAKE_RULES.md)
§3 の「記録の前に上げるなら」の道どおり操作の既定 `DRAG_MAPPING` を `'B'`(横ドラッグ + ▼ 長押し)にして
出します(2 軸 1 本指のモード A のコードは後の試行のために残す)。Scopa はバックグラウンドからの復帰時に
CPU の拍を張り直すいまの読み方を暫定の挙動として出し、読み方そのものは製品オーナーの確認待ちのままです
([docs/SCOPA_RULES.md](docs/SCOPA_RULES.md) §4.2)。規則の出典と商標・ストアの検索(同 §14)は未確認で、
正式収録の前に(できるだけ早く)行います。5 本とも**アプリには出ません**。**Web 版では Make the Target /
Nested Tic-Tac-Toe / Tangram の 3 本を 2026-10-22(JST、UTC では 2026-10-21 17:38)から先行公開
しています**(製品オーナーの指示で、Web 版を配信する pixapps-landing の #204 のマージ後に
「Publish Simple Games (web)」を実行して同期した。本番への反映は Cloudflare Pages の Git 連携による
もので、このリポジトリからは観測していない)。Overtake と Scopa のチャンクも同じビルドに入っていましたが、
そのビルドでは `'in-development'` だったので開けませんでした。2 本は #247 のマージ後、pixapps-landing の #205 で
`overtake` / `scopa` を `IN_DEVELOPMENT_GAME_IDS` から `WEB_BETA_GAME_IDS` へ移し、製品オーナーの指示で
「Publish Simple Games (web)」を実行して同期しました — **Overtake と Scopa も 2026-10-22(JST、UTC でも
2026-10-22 02:32)から Web 版で先行公開しています**(本番への反映は同じく、このリポジトリからは観測していない)。
タイトルカードに「BETA」バッジが付き、ベータ中はスキーマ変更で保存データが消えることがあります(en / ja ではその旨を表示)。
正式収録の判断のための 2 週間の時計は、5 本とも 2026-10-22(JST)から動いています(Overtake と Scopa は
2026-10-22 02:32 UTC の配信から)。Overtake と Tangram は実機での試作(Phase 0)を
まだ行っていません(Overtake は試行を待たずにモード B を既定にして出し、Tangram はそれが通らなければ
Three Peaks に差し替えます)。
上の 41 本には数えず、ストア掲載文にも載せず、Club House にも登録しません。

| ゲーム          | カテゴリ   | 内容                                                                                                                                              | フォルダ           | 進行                                                                     | 無料・無制限の助け                                        | ルール文書                                                     |
| --------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------ | --------------------------------------------------------- | -------------------------------------------------------------- |
| Overtake        | アーケード | 縦に流れる道路で車線を選び、混んだ所だけ速度をゆるめて、ペースの違う 3 台より先にゴールする。砂と三角コーンは当たっても止まらず、少し遅くなるだけ | `overtake/`        | Levels 100(1 位でクリア、デイリーなし。三角コーンは Lv6、砂は Lv16 から) | なし(確認なしの即時・同一コースの再走と、Buttons の形・▼) | [docs/OVERTAKE_RULES.md](docs/OVERTAKE_RULES.md)               |
| Make the Target | パズル     | 並んだ数字を 2 つずつ + − × ÷ でまとめ、最後の 1 つを目標の数にぴたりと合わせる                                                                   | `make-the-target/` | 難易度 3 種(4〜5 枚)+ デイリー                                           | Undo / Restart(Hint なし。放棄後に解を 1 つ見る — 暫定)   | [docs/MAKE_THE_TARGET_RULES.md](docs/MAKE_THE_TARGET_RULES.md) |
| Tangram         | パズル     | 7 枚の駒を回し・裏返して置き、影絵を隙間なく埋める                                                                                                | `tangram/`         | 図形集 3 ティア(v1 は 34 図形)+ デイリー                                 | Undo / Easy の内側の線・Medium の固定 2 枚(Hint なし)     | [docs/TANGRAM_RULES.md](docs/TANGRAM_RULES.md)                 |

後続候補は上の 15 本の正式収録判断まで**ありません**(以前は 42〜46 の 5 本の判断までと
書いていましたが、2026-10-19 と 2026-10-20 に作者の判断で、その判断の前に 47〜56 の 10 本に
着手しました)。
次を選ぶときは、ローカル生成で完結しコンテンツサーバーを必要としないものを優先します。
未収録のゲームをストアやアプリ内で "Coming Soon" として見せることはしません。

収録ゲームはワークスペースパッケージではなくフォルダで分割します。共通のゲームフレームワークは意図的に作りません。
コレクション化と収録ゲームの計画は [docs/plans/2026-07-30-collection-and-sudoku.md](docs/plans/2026-07-30-collection-and-sudoku.md) を参照してください。

## リポジトリ構成

```text
simple-games/
├── apps/
│   └── simple-games/    # 収録ゲームを含む単一アプリ
│       └── src/
│           ├── app/            # シェル: ルート App、ルーティング、ゲームレジストリ
│           ├── games/          # 各ゲームは game/ state/ storage/ ui/ で自己完結
│           │   ├── sudoku/
│           │   ├── solitaire/
│           │   ├── spider-solitaire/
│           │   ├── freecell/
│           │   ├── hearts/
│           │   ├── gin-rummy/
│           │   ├── ludo/
│           │   ├── checkers/
│           │   ├── reversi/
│           │   ├── connect-four/
│           │   ├── gomoku/
│           │   ├── minesweeper/
│           │   ├── 2048/
│           │   ├── block-puzzle/
│           │   ├── brick-breaker/
│           │   ├── nonogram/
│           │   ├── takuzu/
│           │   ├── futoshiki/
│           │   ├── kakuro/
│           │   ├── number-match/
│           │   ├── water-sort/
│           │   ├── sliding-puzzle/
│           │   ├── memory-match/
│           │   ├── sky-fighter/
│           │   ├── bunny-hop/
│           │   ├── quick-math/
│           │   ├── schulte-table/
│           │   ├── number-recall/
│           │   ├── crown-grid/
│           │   ├── number-path/
│           │   ├── shape-regions/
│           │   ├── yacht/
│           │   ├── mancala/
│           │   ├── dominoes/
│           │   ├── hit-and-blow/
│           │   ├── dots-and-boxes/
│           │   ├── binary-balance/
│           │   ├── sudoku-6x6/
│           │   ├── box-regions/
│           │   ├── unblock-puzzle/  # ここから 5 本は Web 先行公開を経て 2026-10-29 に正式収録
│           │   ├── snake/
│           │   ├── loop-puzzle/
│           │   ├── bridges/
│           │   ├── peg-solitaire/
│           │   ├── chess/       # ここから 5 本は Web 先行公開を経て正式収録(Chess は 2026-10-25、残り 4 本は 2026-10-29)
│           │   ├── gem-swap/
│           │   ├── pipe-link/
│           │   ├── bounce-up/
│           │   ├── echo-pads/
│           │   ├── overtake/    # ここから 5 本は Web 先行公開を経て正式収録(Nested Tic-Tac-Toe と Scopa は 2026-10-25、残り 3 本は 2026-10-29)
│           │   ├── make-the-target/
│           │   ├── nested-tic-tac-toe/
│           │   ├── scopa/
│           │   └── tangram/
│           ├── backup/        # 共有: ローカルバックアップの書き出しと復元
│           ├── club/           # 共有: 任意の Club House(参加した人だけが通信する唯一のディレクトリ)
│           ├── monetization/   # 広告削除 IAP: アダプタ契約 + ローカルキャッシュ
│           ├── services/       # 共有: ads(バナーのみ) / network / sound / haptics
│           ├── state/          # 共有: SettingsContext
│           ├── storage/        # 共有: kv / repo / SchemaDef 基盤 / 共有スキーマ
│           ├── i18n/           # 共有: 言語解決 + 言語ごとの同梱カタログ
│           └── ui/             # 共有: コレクションホーム、設定 / About、共通コンポーネント
├── packages/            # 必要最小限の共通パッケージ
│   ├── brand/           # Simple Games ブランド定数
│   ├── eslint-config/   # 共有 ESLint 設定
│   └── typescript-config/
├── docs/                # ブランド・プロダクト原則・ポリシー文書
└── .github/workflows/   # CI / Android リリースワークフロー
```

依存方向は `apps → packages` のみ。`packages` から `apps` へ依存してはいけません。
ゲームロジックは UI / 広告 / Capacitor に依存しない Pure TypeScript で実装します。
`games/A/` から `games/B/` への import は禁止。シェルは各ゲームの内部実装に触りません。

## 開発

```bash
pnpm install
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

アプリのワークスペースのみ対象にする場合:

```bash
pnpm --filter simple-games dev
pnpm --filter simple-games test
pnpm --filter simple-games build
```

Android / iOS のビルド手順は [apps/simple-games/README.md](apps/simple-games/README.md) を参照してください。

## 多言語

**One app. Many games. Many languages.** 2026-10-22時点の計測は14言語・2,207キー(シェル 125 + ゲーム別 2,082 — 正式収録 41 本の 1,393、Web 先行公開で 2026-10-19 から配信中の 42〜46 の 5 本の 230、47〜51 の 5 本の 229(2026-10-23(JST)から配信中)、52〜56 の 5 本の 230(2026-10-22 から配信中)。Club House の 122 キーは別カタログ。2026-10-22 に各 `en.ts` の最上位キーを数えた)
(en / ja / hi / th / id / vi / ko / zh-hans / zh-hant / es / pt-br / fr / de / tr)。
中国語は書記体系で解決し(zh-TW / zh-HK / zh-Hant → zh-hant、zh / zh-CN / zh-SG → zh-hans)、
pt / pt-PT は pt-br へ解決します。Arabic は RTL 検証の条件を満たすまで見送っています。
カタログは全言語同梱で、言語追加は「locale ファイル 1 つ + 登録」で完結します。
**en と ja 以外は来歴 `machine` です — AI の助けを借りて書いており、その言語の
ネイティブは一人も読んでいません。**Web 先行公開を経て 2026-10-25 と 2026-10-29 に収録した 24 本(No. 42〜66 のうち、取り下げた Falling Blocks を除く)の
ゲーム別の文言は、ja も AI が書いたもので、作者はまだ読んでいません(これらの文言に高リスクキーはありません)。
この製品は一人でつくっているため、14 言語の
ネイティブレビューは供給できません。代わりに、約束を背負う高リスクキーだけは
リリース前に逆翻訳を作者が読む門を通し、自然さは来歴の開示と読者からの報告に
委ねています。
方針は [docs/I18N_POLICY.md](docs/I18N_POLICY.md)、
翻訳への参加方法は [CONTRIBUTING.md](CONTRIBUTING.md) を参照してください。

## 説明の二層化と Web 版

アプリ内のゲーム説明は Quick Rules(最大 3 ステップ)のみとし、詳細ルール・攻略・FAQ は
ゲーム別 Landing Page(`https://pixapps.ai/simple-games/games/<game-id>/<locale>/`、
別リポジトリ)へ分離します。**ページは 10 言語**(`src/ui/landing.ts` の `PAGE_LOCALES`:
en / ja / es / pt-br / fr / id / de / th / vi / ko)で、残る 4 ロケール
(hi / tr / zh-hans / zh-hant)は en へフォールバックします
(長文のルール解説を 14 言語すべてへ機械翻訳で量産しないため)。
オフラインで外部リンクが開けなくてもゲームは止まりません。

ゲームロジックが Pure TypeScript なので、同じソースから **ブラウザ版**を配信します
(`https://pixapps.ai/simple-games/play/` で公開中)。
Cloudflare Pages の静的アセットのみで動き、サーバー機能は使いません。
ゲーム別 Landing Page からは `…/play/?game=<game-id>` でそのゲームを直接開けます
(不明な ID はコレクションホームにフォールバック。アプリ版では動きません)。
同じ URL は、結果画面の任意の「共有」がそのまま配るリンクでもあります —— 遊んだ
ゲームの名前、結果画面が表示した事実(時間・スコアなど、本人がその画面で見ている
数字だけ)、リンク、そして端末が対応していれば画像カードを送ります。勝敗が確定
した結果だけが「クリアしました」を名乗り、敗北・引き分け・エンドレスの終了は
「遊びました」になります。共有しても報酬・機能解放・再催促はなく、共有した
こと自体はどの版でも計測しません([docs/GROWTH_MEASUREMENT.md](docs/GROWTH_MEASUREMENT.md))。
アプリ版との役割の違い(広告・課金・オフラインの範囲・計測・保存)は
[docs/WEB_VERSION.md](docs/WEB_VERSION.md)、レイヤー構成は
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) を参照してください。

## 原則(抜粋)

- 新しい機能は、それによって増える複雑さと手数に見合う価値を示す。エンゲージメント
  機能を足すより、ユーザーの操作・判断・通信・待ち時間を減らすことを優先する
  ([docs/PRODUCT_PRINCIPLES.md](docs/PRODUCT_PRINCIPLES.md)「引き算の原則」)
- 広告は Anchored Adaptive Banner のみ。Interstitial / Rewarded / App Open / Native は
  使わない([docs/ADS_POLICY.md](docs/ADS_POLICY.md))
- アプリ内課金は「広告削除の買い切り(USD 3.99 基準)」と、Club House のオーナー向け
  12 か月パス(自動更新なし。2026-12-03 承認、販売開始は 1.10.0 の予定で、それまでは広告削除の
  1 商品のみ)の 2 つまで。ゲーム機能は無料ユーザーと完全に同一
- 助け(Undo / Hint)は常に無料・無制限。ただし全ゲームで同じ機能を並べず、
  そのゲームの中身を空にしない形の助けを用意する
- オフライン時は広告リクエストを行わない(低消費電力・[docs/OFFLINE_POLICY.md](docs/OFFLINE_POLICY.md))
- 進行データは端末内にだけ置く。クラウドセーブは作らない代わりに、**設定画面から
  1 つのファイルへ書き出して自分で運べる**(Backup & Restore)。アプリはファイルを
  OS へ渡すだけで、どこへ送られたかを知らない。広告削除の購入はファイルに入れない
  ([docs/architecture/backup.md](docs/architecture/backup.md))
- 計測は Web 版だけ。何を見て次のゲームを選ぶか、そのデータで何が言えないかを
  文書に残す([docs/GROWTH_MEASUREMENT.md](docs/GROWTH_MEASUREMENT.md))
- 共有は任意の二次アクション。共有報酬・招待ボーナス・紹介コード・熱心さの順位は
  作らない。Core に順位は無く、ゲーム × モードごとの自己ベストの順位表(デイリーは同じ盤面の順位)は
  参加した人だけが見る Club House の画面にだけある([docs/PRODUCT_PRINCIPLES.md](docs/PRODUCT_PRINCIPLES.md))
- 巨大な共通ゲームフレームワークを作らない
- 一度しか使われていないコードを共通化しない(重複が確認されてから抽出)
- 収録ゲームの追加・更新はアプリのリリースとして一体で行う。ただしゲーム追加が
  既存ゲームの挙動・保存データを変えてはならない
- 共通パッケージの変更だけでアプリを自動リリースしない(公開は手動実行またはタグ)
- ゲームのために、追加の固定インフラ費を発生させない(任意の Club House と、会員同士のオンライン対戦の
  接続には、PixApps が運営するサーバーが要る —
  [docs/PRODUCT_PRINCIPLES.md](docs/PRODUCT_PRINCIPLES.md)「維持費の原則」)
- ソースコード公開は「ユーザーがブランドプロミスを検証できる仕組み」である
  ([docs/BRAND.md](docs/BRAND.md))

## ライセンス

Copyright 2026 Yosuke Suzuki

このリポジトリのソースコードは [Apache License 2.0](LICENSE) の下で公開しています。
利用・改変・再配布・商用利用ができます。fork も歓迎します。

- 広告ユニット ID・署名鍵などの本番用シークレットはリポジトリに含まれません(ビルド時に環境変数で注入)
- Apache-2.0 は「Simple Games」「PixApps」の名称・アイコン・ストア掲載素材を
  **出所表示(商標)として**使う許諾は与えません(§6)。ソースからビルドすることは
  できますが、そのビルドを PixApps 公式版として提示することはできません
- fork を配布する場合は、独自のアプリ名・アプリケーション ID・アイコン・ストア
  掲載素材を使い、Apache-2.0 が求める LICENSE・著作権表示・変更通知を残して
  ください
- 境界の説明と fork の手順は [TRADEMARKS.md](TRADEMARKS.md)(独自ライセンスでは
  なく、Apache-2.0 が引いている線の説明です)

### Web先行公開 No. 62〜66 (2026-10-23)

Invaders / Falling Blocks / Paddle Rally / Hanoi Towers / Maze Escape を追加。
正式収録41本に加え、Web先行公開は25本になる(当時の記録)。2026-10-29 に Falling Blocks を取り下げ、
残る 4 本は同日に正式収録した。詳細と公開記録は
[追加と公開の記録](docs/plans/2026-10-23-five-games-62-66.md)。

| ゲーム         | 規則                                                    |
| -------------- | ------------------------------------------------------- |
| Invaders       | [INVADERS_RULES.md](docs/INVADERS_RULES.md)             |
| Falling Blocks | [FALLING_BLOCKS_RULES.md](docs/FALLING_BLOCKS_RULES.md) |
| Paddle Rally   | [PADDLE_RALLY_RULES.md](docs/PADDLE_RALLY_RULES.md)     |
| Hanoi Towers   | [HANOI_TOWERS_RULES.md](docs/HANOI_TOWERS_RULES.md)     |
| Maze Escape    | [MAZE_ESCAPE_RULES.md](docs/MAZE_ESCAPE_RULES.md)       |
