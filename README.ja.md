# Simple Games by PixApps

[English](README.md) · **日本語**

飛行機でナンプレ、通勤中にフリーセル、友達と Bluetooth でチェス。
**Simple Games: Offline Games** は、トランプ、ボードゲーム、パズル、アーケードゲームを一つにまとめた Android・iOS 向けのゲーム集です。
アプリをインストールしておけば、初回起動から機内モードで遊べます。ログインもいりません。

[App Store](https://apps.apple.com/app/id6802321137) · [Google Play](https://play.google.com/store/apps/details?id=com.pixapps.simplegames) · [ブラウザで遊ぶ](https://pixapps.ai/simple-games/play/) · [日本語の公式サイト](https://pixapps.ai/simple-games/)

<p>
  <img src="https://pixapps.ai/simple-games/screenshots/sudoku.png" width="30%" alt="ナンプレの盤面と数字キー（英語画面）">
  <img src="https://pixapps.ai/simple-games/screenshots/freecell.png" width="30%" alt="フリーセルのカード配置（英語画面）">
  <img src="https://pixapps.ai/simple-games/screenshots/water-sort.png" width="30%" alt="ウォーターソートで色の層を並べ替える画面（英語表示）">
</p>

## Simple Games の特徴

- ゲームはアプリに同梱。旅行の前に追加データをダウンロードする手間がありません。
- 連続プレイ日数を競う仕組みはなく、好きなときに再開できます。
- ヒントや「元に戻す」に対応したゲームでは、広告視聴や課金をせずに使えます。
- [ソースコード](apps/simple-games/src/app/registry.ts)を公開しているので、仕組みを確認できます。

## アプリと収録ゲーム

このリポジトリからビルドするアプリの収録本数です。ストアでの配信時期は異なる場合があります。
**太字**は近隣対戦（Nearby Play）対応です。テキサスホールデムとブラックジャックは Android と Web 版で遊べます。

将棋、囲碁（九路盤）、花札・こいこい、四川省・二角取り、ミニゴルフも収録しています。以下は英語表示でのタイトルです。

| 対応機種 | 収録本数 | うち近隣対戦対応 |
| --- | ---: | ---: |
| Android | 85 | 32 |
| iOS | 83 | 30 |

- ロジック — Sudoku · Minesweeper · Nonogram · Takuzu · Futoshiki · Kakuro · Crown Grid · Number Path · Shape Regions · Hit & Blow · Binary Balance · Sudoku 6×6 · Box Regions · Loop Puzzle · Bridges · Pipe Link · Light Grid · Knight’s Tour · Maze Escape · River Cargo
- カード — Solitaire · Spider Solitaire · FreeCell · **Hearts** · **Gin Rummy** · **Scopa** · Three Peaks · **Daifugo** · **Sevens** · **Old Maid** · **Crazy Eights** · **Durak** · **Spades** · **Texas Hold’em** · **Blackjack** · **Indian Rummy** · **Hanafuda Koi-Koi**
- パズル — Mahjong Solitaire · 2048 · Block Puzzle · Number Match · Water Sort · Sliding Puzzle · Unblock Puzzle · Peg Solitaire · Gem Swap · Make the Target · Tangram · Color Flood · Hanoi Towers · Frost Route · Shisen-Sho
- ボードゲーム — **Ludo** · **Checkers** · **Reversi** · **Connect Four** · **Gomoku** · **Yacht** · **Mancala** · **Dominoes** · **Dots and Boxes** · **Chess** · **Nested Tic-Tac-Toe** · **Nim** · **Backgammon** · **Fleet Search** · **Chain Territory** · **Go 9×9** · **Shogi**
- アーケード — Bubble Pop · Brick Breaker · Sky Fighter · Bunny Hop · Snake · Bounce Up · Road Weave · Formation Fire · Paddle Rally · **Ridge Cannons** · **Mini Golf**
- 練習 — Quick Math · Schulte Table · Number Recall · Memory Match · Echo Pads

## オフラインで遊ぶ・友達と対戦する

| 遊び方 | 必要なもの |
| --- | --- |
| ひとり遊び・CPU 戦 | インストール後は初回起動からインターネット接続不要です。 |
| 近隣対戦 | 全員の端末にアプリを入れ、Bluetooth または同じローカルネットワークで接続します。ホストが参加を承認し、全員が準備完了にすると始まります。インターネットは不要です。 |
| Club House | 成績の共有やオンライン対戦にインターネット接続が必要です。回線によっては端末同士を直接接続できません。 |
| ブラウザ版 | ゲームを読み込むときに通信が必要です。読み込み後に接続が切れてもそのまま遊べます。近隣対戦はアプリ専用です。 |

[オフラインの仕様](docs/OFFLINE_POLICY.md) · [近隣対戦の仕組み](docs/architecture/nearby-multiplayer.md) · [Web 版の仕様](docs/WEB_VERSION.md)

## プライバシーと成績の共有

アプリのひとり遊びの進捗は端末内に保存します。クラウド同期やプレイ行動の解析は行いません。
オンライン時の広告表示や購入には外部サービスを利用します。公式サイトとブラウザ版では別途アクセス解析を行います。

Club House への参加は任意です。参加中は対応ゲームを遊び終えると、表示名と成績がクラブのサーバーへ自動送信されます。参加前の結果は送られません。送信に失敗した結果は端末に残り、後で再送されます。
Public Club House では、PixApps が表示名と成績を Web 上で公開します。オンライン対戦のレートはクラブのメンバーにも表示されます。
切断すると以後の共有は止まります。送信済みの記録は残りますが、クラブ画面で個別に削除できます。

[プライバシーポリシー](https://pixapps.ai/simple-games/privacy) · [Club House の設計](docs/architecture/club.md)

## 広告と課金

通常のゲームは無料で遊べます。アプリではオンライン時に盤面の外に小さなバナー広告が出ることがあります。プレイを中断する強制全画面広告はありません。
一度の購入でバナーを永久に非表示にできます。Club House の対戦回数を毎日補充する基準も 3 回から 5 回に上がります。残り回数が基準を下回る場合に、その回数まで補充されます。

Club House では、希望する場合に限り広告を視聴してオンライン対戦の回数を追加できます。バナー非表示の購入後もこの選択肢は残ります。オフラインと近隣対戦に回数制限はありません。
提供対象のクラブオーナー向けパスは任意で、自動更新されません。ブラウザ版には別の[広告ポリシー](docs/ADS_POLICY.md)があります。

## よくある質問

**飛行機で Wi-Fi がなくても遊べますか？**

はい。搭乗前にアプリをインストールすれば、一度も開いたことのないひとり用ゲームも機内モードで始められます。

**インターネットなしで 2 人対戦できますか？**

はい。例えば、両方の端末でチェスを開き、近隣対戦で Bluetooth を選びます。ホストが相手の参加を承認してください。機内での無線通信は航空会社や乗務員の案内に従ってください。

**アカウント登録や有料プランは必要ですか？**

必要ありません。アプリを開いてすぐにゲームを選べます。Club House に参加せずに遊べます。

**インストールせずに試せますか？**

はい。オンラインで[ブラウザ版](https://pixapps.ai/simple-games/play/)を開いてください。通信ができない場所に行くときはアプリがおすすめです。

**ソースコードは公開されていますか？**

はい。[Apache License 2.0](LICENSE) の条件に従い、閲覧・改変・再配布ができます。

## 設計思想

**無料ゲームを、誠実に。シンプルなゲームを、オープンに。**

トランプを配るように、思い立ったらすぐに遊べることを大切にしています。ゲームを端末に収めることも、登録画面を設けないことも、この[引き算の原則](docs/PRODUCT_PRINCIPLES.md)から決めています。

## コミュニティ

[Reddit で交流・最新情報をチェック](https://www.reddit.com/r/SimpleGamesApp/) · [GitHub Discussions](https://github.com/yosuke1024/simple-games/discussions) · [不具合の報告](https://github.com/yosuke1024/simple-games/issues) · [Product Hunt](https://www.producthunt.com/posts/simple-games)

## 開発

Node.js 22 と [package.json](package.json) 指定の pnpm を使い、リポジトリのルートで実行します。

```sh
pnpm install --frozen-lockfile
pnpm --filter simple-games dev
```

ブラウザ版のビルドは `pnpm --filter simple-games build:web` です。[開発への参加方法](CONTRIBUTING.md)にテストの手順、[アプリの開発ガイド](apps/simple-games/README.md)に Android・iOS のビルド手順があります。

[プロジェクト概要](docs/PROJECT_CONTEXT.md) · [収録・開発の記録](docs/history/collection.ja.md)

## ライセンス

Copyright 2026 Yosuke Suzuki. [Apache License 2.0](LICENSE)。

フォークを配布する際は、独自のアプリ名、アプリケーション ID、アイコン、ストア掲載素材を使い、ライセンス、著作権表示、変更通知を残してください。詳しくは[商標の扱い](TRADEMARKS.md)を参照してください。本番用の認証情報は含みません。
