# Simple Games: Offline Games — ストア掲載ドラフト(Google Play / App Store)

## 2.0.5（20007）正式収録

内部版 20006 の動作確認を経て、5 本を正式収録。Android 85 本（近隣対戦 32 本）、iOS 83 本（近隣対戦 30 本）。両ストアとも承認後に自動公開する。

花札・こいこい、将棋、囲碁・九路盤、四川省・二角取り、ミニゴルフを追加しました。ミニゴルフは各 18 ホールの 3 コース。初級から順にクリアして、パーを基準に自己ベストを目指しましょう。

## 過去の記録

> 公開前に人間が確認: タイトル文字数制限(30字)と検索性、スクリーンショット、
> Data Safety フォーム、Privacy Policy のホスティング URL。
> あわせて Play Console でアプリ内商品(管理された商品)`remove_ads` を
> 基準価格 USD 3.99 で作成すること(国別価格は自動調整に任せる)。

> **Play Console / App Store Connect 未反映(2026-09-06 時点)。** Takuzu /
> Futoshiki / Kakuro に続いて Mahjong Solitaire / Bubble Pop / Ludo の 3 本を
> 加えたこのドラフトは**このリポジトリの中だけの更新**で、ストア側の掲載情報
> (説明文・スクリーンショット・キーワード)にはまだ反映していない。
> 反映は手動作業であり、**実行には人間の明示的な承認が必要**(タグ発行・
> versionCode・ストア公開と同じ扱い)。承認より先に Console を編集しないこと。
> Hearts / Gin Rummy も同じ状態である。2026-09-06 の「引き算」の改稿(issue #123、
> 冒頭の要約 6 行と短い説明の候補 4)も同じくリポジトリの中だけの更新で、
> Console 側には未反映。
> **2026-10-02 に Web 先行公開(ベータ)だった 11 本を加えて 41 本にした改稿
> (下の収録リスト・キーワード優先順位・INCLUDED GAMES)と、Club House の段落も
> リポジトリの中だけの更新である。Console にはまだ反映していない。** 反映は上と
> 同じく人間の明示的な承認の後に、手動で行う。**時期は、この 11 本と Public Club House を
> 載せた版(v1.4.0)が公開されるのと同時** — それより前に出すと、未収録のゲームと未出荷の
> Club House を掲載文に書くことになる(BRAND.md「表現ルール」)。
> **Club House の段落は 2026-10-02 に自動送信の設計へ直した**(参加している間は遊び終えた結果が自動で
> 送られる。「同じ盤面」の言い方も直した — ランキングは自己ベストの並びで盤面は人ごとに違い、
> 同じ盤面になるのはデイリーだけ)。**この段落もリリース時(v1.4.0)の文面**で、それまで
> Console には載せない。v1.3.2 と v1.3.3 は内部テストと
> TestFlight だけなので、掲載文は変えない。
> **2026-10-25 に Club House の段落へ「自分の Club を作り、リンクで招待できる」1 文を足した**
> (managed Club House、v1.5.0)。運営の主語は Public と同じく PixApps。料金・人数枠・
> 試用の言葉は書かない(Basic は未提供で、Trial の枠は運用で変わる)。**v1.5.0 の公開と同時に**、
> 人間の承認の後で Console に反映する。v1.4.2 / v1.4.3 はテスト版なので掲載文は変えていない。

> 掲載は収録ゲーム 80 本(1.8.2。下の詳細説明の INCLUDED GAMES が registry の順の全一覧。App Store は 2026-11-11 から 78 本 — 下の「App Store (iOS)」)。以下の 65 本の列挙は 1.7.2 時点の記録:
> (Sudoku / Solitaire / Spider Solitaire / FreeCell /
> Mahjong Solitaire / Hearts / Gin Rummy / Minesweeper / Ludo / 2048 /
> Block Puzzle / Checkers / Reversi / Connect Four / Gomoku / Bubble Pop /
> Brick Breaker / Nonogram / Takuzu / Futoshiki /
> Kakuro / Number Match / Quick Math / Schulte Table / Number Recall /
> Water Sort / Sliding Puzzle / Memory Match / Sky Fighter / Bunny Hop /
> Crown Grid / Number Path / Shape Regions / Yacht / Mancala / Dominoes /
> Hit & Blow / Dots and Boxes / Binary Balance / Sudoku 6×6 / Box Regions / Chess / Nested Tic-Tac-Toe / Scopa / Nim /
> Unblock Puzzle / Snake / Loop Puzzle / Bridges / Peg Solitaire / Gem Swap / Pipe Link / Bounce Up /
> Echo Pads / Road Weave / Make the Target / Tangram / Light Grid / Color Flood / Three Peaks /
> Knight’s Tour / Formation Fire / Paddle Rally / Hanoi Towers / Maze Escape)の
> 状態で書いてある。`src/app/registry.ts` の収録数と食い違ったらこちらが古い。
>
> **ドリル 3 本(Quick Math / Schulte Table / Number Recall)の掲載文では、
> このジャンルの定番である効能の主張を一切しない。日本語のジャンル名そのものも
> 書かない**(名前の形をした主張であるため)。禁じている表現の一覧と理由は
> [docs/SCHULTE_TABLE_RULES.md](../../../docs/SCHULTE_TABLE_RULES.md) §14-2 にあり、
> **このファイルは `.github/scripts/check-principles.sh` §7 の検査対象なので、
> ここに一覧を書き写すことはできない**(規則を書くこと自体が違反になる)。
> 書けるのは「制限時間なし」「減点なし」「自己ベストだけを記録」といった、
> 実際にそうである事実だけである。
> 未収録のゲームは名前も含めて掲載文に出さず、**実際に収録できた時点で**
> 説明・スクリーンショットへ追加する(未収録のゲームを "Coming Soon" として
> 掲載しない)。Web 版だけで先行公開(ベータ)中のタイトルも未収録である — アプリには
> 出ないので、正式収録(registry から `channel` を外すリリース)まで名前を書かない
> (`docs/WEB_VERSION.md`「先行公開」)。2026-10-02 に 11 本が正式収録になり、
> 2026-10-17 に別の新作 5 本を先行公開向けに実装した(2026-10-19 から Web 版で配信中)。
> 2026-10-19 と 2026-10-20 からはさらに次の新作(5 本ずつ 2 組)に着手した。2026-10-20 からの組は
> 2026-10-21 に先行公開向けに実装した(registry では 5 本とも `channel: 'web-beta'`。
> 3 本は 2026-10-22 から Web 版で配信中、残る 2 本も 2026-10-22 に製品オーナーの指示で `'web-beta'` にし、
> 同日に Web 版で配信を始めた)。2026-10-19 からの組は 2026-10-22 に先行公開向けに実装した(registry では
> 5 本とも `channel: 'web-beta'`。2026-10-23(JST、UTC では 2026-10-22 17:33)から Web 版で配信中)。名前はどれも同じ理由でここに書かない
> (一覧は registry の `channel` と計画書)。この段落の当時の掲載は正式収録41本で、"46 本" とも
> "51 本" とも "56 本" とも書かない。
>
> **練習セット 5 本(Crown Grid / Number Path / Binary Balance / Sudoku 6×6 /
> Box Regions)と Yacht・Hit & Blow の掲載文は、他社の商品名を一切使わない**
> (名前の規則は下の「使用禁止表現」と [docs/BRAND.md](../../../docs/BRAND.md)
> 「自社タイトルと比較対象の名前」)。LP や専用入口では「どれに近いか」を説明に
> 必要な範囲で書いてよいが、ストアの掲載文はゲーム名の一覧と事実だけにとどめる。

> **2026-10-25:** オーナーの正式収録判断に従いChess / Nested Tic-Tac-Toe / Scopa / Nimを追加し45本に更新。
> これは次の収録版向けの掲載ドラフトであり、Console反映・ストア公開はまだ行っていない。

> **2026-10-29 / 1.7.0:** オーナーの指示(「ベータを外して、次バージョンでリリース」)で、Web 先行公開(ベータ)の
> 20 本を正式収録し 65 本に更新した(収録リスト・キーワード優先順位・INCLUDED GAMES)。リポジトリの中だけの更新で、
> **Console / App Store Connect への反映は 1.7.0 の公開と同時に、人間の承認の後で行う**。ただし 9 本(Unblock Puzzle / Gem Swap /
> Pipe Link / Bounce Up / Echo Pads / Overtake / Make the Target / Tangram / Invaders)は、各ルール文書が
> 正式収録の前に求めていた題の商標・両ストアの検索が未了のまま収録した(docs/RELEASE_CHECKLIST.md の
> 2026-10-29 の節)。**ストアに名前を書く前に、題をこのまま使うかを製品オーナーが判断する。** 新しい 20 本は
> 一般名の併記をしない(下の「一般名の併記は 3 つだけ」)。
> **2026-10-31 / 1.7.2:** 9 本の題を両ストアと商標で調べた結果、7 本はそのまま、Invaders は **Formation Fire**、Overtake は
> **Road Weave** に改名した(製品オーナーの判断。根拠は docs/RELEASE_CHECKLIST.md の 2026-10-31 の節と各ルール文書の冒頭)。
> この下の一覧はすでに新しい題。

> **2026-11-07 / 1.8.2:** オーナーの指示で本番リリース。15 本を加えて 80 本(Backgammon / Ridge Cannons / Fleet Search /
> Chain Territory / Frost Route / River Cargo / Daifugo / Sevens / Old Maid / Crazy Eights / Durak / Spades / Texas Hold’em /
> Blackjack / Indian Rummy)、Nearby Play は 28 本(4 席 10 本)。オーナーの「数値を変えるだけでなく訴求できるものに」「Codex に最高の
> 思考力で」の依頼で Codex(xhigh)が全面改稿し、照合のうえオーナーが確定した。オーナー判断: サブタイトルは数独・ソリティアを残して
> トランプを足す / Texas Hold’em は冒頭・宣伝文・サブタイトルに出さず、一覧と「チップ・ポイント」の開示文にだけ置く。
> 価格は書かない(地域で変わる。1.7.2 の掲載にも無い)。下の「詳細説明」は 1.8.2 で ASC と Play に載せた英語の正文で、
> 当時は App Store と Play で同じ文を使った(2026-11-11 からは Play だけの文 — 次の注記)。題名 5 本(Ridge Cannons ほか)の
> 商標DB・両ストア調査は 2026-11-07 に済み(各 RULES「名称」)。

> **2026-11-11 / iOS 1.8.5:** App Store の審査が 2026-11-10 に iOS 1.8.4 をリジェクトした(Guideline 2.3.6 — 模擬ギャンブルの
> アプリは組織アカウントからだけ受け付け、このアプリは個人アカウント)。オーナー判断で iOS アプリだけが Texas Hold’em と
> Blackjack を出さない([docs/PRODUCT_PRINCIPLES.md](../../../docs/PRODUCT_PRINCIPLES.md)「iOS で出さないタイトル」)。
> **そのため掲載文は App Store と Play で分かれる。** Play は下の「短い説明」「詳細説明」のまま(80 本・トランプ 16 本・
> Nearby 28 本・4 席 10 本、チップ・ポイントの開示文と 2 本の名前を含む。変えない)。App Store(14 言語の説明文・宣伝文・
> キーワード・サブタイトル・新機能・スクリーンショット)は下の「App Store (iOS)」の英語の正文から作る — 78 本・トランプ 14 本・
> Nearby 26 本(2 席 18 本・4 席 8 本)、チップ・ポイントの段落と 2 本の名前を書かない。Play の文を ASC に貼らない。
> iOS の利用者は 1.7.2 から直接上がるので、新機能の新しいゲームは 13 本(1.8.x の 15 本から 2 本を除く)。

> **2026-10-26 / 1.6.0:** オーナーが本番公開を依頼。Nearby Play の13本・host承認・任意チャット・端末内履歴を追加し、通常プレイのオフライン説明と区別した。App Store Connect の新1.6.0下書きは14言語で保存・GET一致を確認。Google Play反映・審査提出は別に記録する。

## タイトル候補(優先順)

1. `Simple Games: Offline Games`(appName として決定済み。27 字。
   アーケード 2 本の収録で "Puzzles" が正確でなくなったため 2026-08-03 に変更)
2. `Simple Games — Offline Games`
3. `Simple Games: Sudoku & More`

キーワード優先順位: Offline > Sudoku > Solitaire > Spider Solitaire > FreeCell >
Mahjong Solitaire > Hearts > Gin Rummy > Minesweeper > Ludo > Checkers > 2048 >
Block Puzzle > Reversi >
Connect Four > Dominoes > Mancala > Yacht > Gomoku > Dots and Boxes >
Hit & Blow > Bubble Pop > Brick Breaker > Nonogram > Kakuro >
Cross Sums > Futoshiki > Sudoku 6×6 > Puzzle >
Number Match > Quick Math > Schulte Table > Number Recall > Water Sort >
Sliding Puzzle > Memory Match > Binary Puzzle > Takuzu > Binary Balance >
Crown Grid > Number Path > Shape Regions > Box Regions > Sky Fighter >
Bunny Hop > Snake > Tangram > Peg Solitaire > Three Peaks > Hanoi Towers >
Knight’s Tour > Bridges > Maze Escape > Unblock Puzzle > Loop Puzzle > Pipe Link >
Gem Swap > Color Flood > Light Grid > Make the Target > Echo Pads > Formation Fire >
Paddle Rally > Bounce Up > Road Weave > Simple Games > PixApps
(ゲーム名は検索流入の中核。収録済みの名前だけを、検索需要の大きい順に置く。
**Checkers は英連邦圏では Draughts、Gomoku は英語圏では Five in a Row、
Kakuro は Cross Sums、Takuzu は Binary Puzzle とも呼ばれる**ので、掲載文の本文に
その一般名も一度ずつ置く — 別名の併記であってキーワードの詰め込みではない。
Takuzu だけは別名のほうが検索されるため、Binary Puzzle を先に置いた。
**2026-10-02 に加えた 11 本の置き場所**: Dominoes / Mancala / Yacht は一般名で
検索需要が大きい対局ゲームなので Connect Four の直後、Dots and Boxes と Hit & Blow は
需要が小さい古典なので Gomoku の後ろに置いた。Sudoku 6×6 は Sudoku の派生を探す
検索に当たるので Futoshiki の隣、Binary Balance は Takuzu / Binary Puzzle の隣。
Crown Grid / Number Path / Shape Regions / Box Regions は独自名で、名前そのものの
検索需要はまだ無いので、ゲーム名の最後尾(Sky Fighter の前)に置いた。
**一般名の併記は 3 つだけ**: **Mancala は Kalah**(アプリで遊ぶのは Kalah の規則で
あり、[MANCALA_RULES.md](../../../docs/MANCALA_RULES.md) 冒頭と §11 のとおり一般名)、
**Hit & Blow は Bulls and Cows**(同じ数当ての古典の呼び名。
[HIT_AND_BLOW_RULES.md](../../../docs/HIT_AND_BLOW_RULES.md))、
**Crown Grid は Star Battle**(メカニクスの古典的なジャンル名。
[CROWN_GRID_RULES.md](../../../docs/CROWN_GRID_RULES.md))。
それ以外の 8 本は併記しない — 他社の商品名や商標を別名として置かないための線引きで、
Yacht にも商標のある派生ゲームの名前を併記しない
([YACHT_RULES.md](../../../docs/YACHT_RULES.md) §11)。
**2026-10-29 に加えた 20 本の置き場所**(暫定 — 検索需要は測っていない): 既存のゲーム名の後ろ、
Simple Games の前に置いた。先頭は一般名そのものが題の古典(Snake / Tangram / Peg Solitaire / Three Peaks /
Hanoi Towers / Knight’s Tour / Bridges / Maze Escape)、続いて仕組みを名前にした独自名、最後に、同名作があると各ルール
文書に書かれた Bounce Up / Road Weave(旧 Overtake)。並べ替えは製品オーナーの判断で構わない。
日本語の掲載文でも Kakuro の併記に「カックロ」は使わない — ニコリの商標であり、
Sudoku の併記を「数独」でなく「ナンプレ」にしたのと同じ理由。一般名の
「クロスサム」を使う)

## 訴求の順序(BRAND.md と同一。この順で書く)

1. 1 つのアプリで複数のクラシックゲーム
2. 完全オフライン
3. ログイン不要
4. サブスクリプションなし
5. 全ゲーム機能が無料
6. 広告は小さなバナー 1 つだけ
7. $3.99 の一度だけの購入で広告を永久に削除
8. ソースコード公開(常に最後段)

## 短い説明(80字以内)— 候補

**1.8.2 で採用**: `80 offline games. 16 card games. Nearby tables for up to 4; CPUs fill seats.`(76字。Play。App Store の宣伝文は下の「App Store (iOS)」)。以下は以前の候補。

1. `No rush, no connection needed. Classic games gathered into one simple app.`(74字)
2. `Classic games in one quiet, offline app. No subscriptions or paywalls.`(70字)
3. OSS 行(補助): `Built in public. The source code is available on GitHub.`(56字)
4. 引き算の行: `Less between you and the game. Offline classics, no account, no subscription.`(77字)

## 詳細説明

```text
80 games in one app, including 16 card games. All are playable offline from the first launch. Enjoy a game on your own, or gather 2–4 people for 10 Nearby games, with CPUs filling empty seats.

Solo play and games against the computer need no connection. No account to create. No subscription. Every game feature is free, including hints and undo wherever a game has them.

While you're online, the app shows one small banner ad. There are no full-screen, rewarded or app-open ads. An optional one-time Remove Ads purchase removes ads permanently.

16 CARD GAMES, ONE SIMPLE DESIGN
The card collection includes Solitaire, Hearts, Daifugo, Sevens, Crazy Eights and Spades. All 16 card games share one original, simple card design.

A TABLE FOR THE PEOPLE WITH YOU
Nearby Play supports 28 games over Bluetooth or the same Wi-Fi, without internet, an account or Club House. Eighteen games have two seats; ten have four. In the four-seat games, 2–4 people can play together and CPUs fill the empty seats.

The host approves every join. Where chat is available, it is optional and off by default; four-seat card games have no chat. Nearby history stays on each device. Nearby Play is not available on the web. For newer games over Bluetooth, use 1.8.2 or later on every device.

CARD-GAME POINTS
Texas Hold’em uses free table chips that reset each game. Blackjack uses round points. Neither involves real money, prizes or cash-out.

AT YOUR PACE
No streaks, login bonuses, push notifications or limited-time events. No clock on screen while you play.

CLUB HOUSE IS OPTIONAL
Join with just a nickname. While you're a member, results of finished games are sent automatically to the Clubs you've joined, only in games that support Clubs. Games played before joining are not sent. PixApps runs the Public Club House and your own Clubs.

INCLUDED GAMES
Sudoku
Solitaire
Spider Solitaire
FreeCell
Hearts
Gin Rummy
Minesweeper
Mahjong Solitaire
2048
Block Puzzle
Ludo
Checkers (Draughts)
Reversi
Connect Four
Gomoku (Five in a Row)
Bubble Pop
Brick Breaker
Nonogram
Takuzu (Binary Puzzle)
Futoshiki
Kakuro (Cross Sums)
Number Match
Quick Math
Schulte Table
Number Recall
Water Sort
Sliding Puzzle
Memory Match
Sky Fighter
Bunny Hop
Crown Grid (Star Battle)
Number Path
Shape Regions
Yacht
Mancala (Kalah)
Dominoes
Hit & Blow (Bulls and Cows)
Dots and Boxes
Binary Balance
Sudoku 6×6
Box Regions
Unblock Puzzle
Snake
Loop Puzzle
Bridges
Peg Solitaire
Chess
Gem Swap
Pipe Link
Bounce Up
Echo Pads
Road Weave
Make the Target
Nested Tic-Tac-Toe
Scopa
Tangram
Light Grid
Color Flood
Three Peaks
Nim
Knight’s Tour
Formation Fire
Paddle Rally
Hanoi Towers
Maze Escape
Backgammon
Ridge Cannons
Fleet Search
Frost Route
Chain Territory
River Cargo
Daifugo
Sevens
Old Maid
Crazy Eights
Durak
Spades
Texas Hold’em
Blackjack
Indian Rummy

Simple Games by PixApps
The source code is public on GitHub.
```

## App Store (iOS)

2026-11-11 から、App Store(14 言語)の掲載文はこの英語の正文から作る。上の Play の文との違いは、iOS アプリが
Texas Hold’em と Blackjack を出さないこと([docs/PRODUCT_PRINCIPLES.md](../../../docs/PRODUCT_PRINCIPLES.md)
「iOS で出さないタイトル」)から来るものだけ — 本数(78 本・トランプ 14 本・Nearby 26 本・4 席 8 本)、
「CARD-GAME POINTS」の段落を置かない、INCLUDED GAMES に 2 本を置かない。ほかの文は Play と同じで、上の
「表現の約束」もそのまま当てる。2 本の名前・チップの開示文・Android の本数(80 / 16 / 28 / 4 席 10)を、
説明文・宣伝文・キーワード・サブタイトル・新機能・スクリーンショットのどこにも書かない。

**宣伝文(170 字以内)の候補**: `78 offline games. 14 card games. Nearby tables for up to 4; CPUs fill seats.`(76 字。
Play の短い説明から作った。1.8.2 で ASC に載せた宣伝文そのものはこのリポジトリに記録が無いので、書き直す前に
ASC の現在の文を読み、2 本の名前と Android の本数が無いことを確かめる)。

### 詳細説明(App Store)

```text
78 games in one app, including 14 card games. All are playable offline from the first launch. Enjoy a game on your own, or gather 2–4 people for 8 Nearby games, with CPUs filling empty seats.

Solo play and games against the computer need no connection. No account to create. No subscription. Every game feature is free, including hints and undo wherever a game has them.

While you're online, the app shows one small banner ad. There are no full-screen, rewarded or app-open ads. An optional one-time Remove Ads purchase removes ads permanently.

14 CARD GAMES, ONE SIMPLE DESIGN
The card collection includes Solitaire, Hearts, Daifugo, Sevens, Crazy Eights and Spades. All 14 card games share one original, simple card design.

A TABLE FOR THE PEOPLE WITH YOU
Nearby Play supports 26 games over Bluetooth or the same Wi-Fi, without internet, an account or Club House. Eighteen games have two seats; eight have four. In the four-seat games, 2–4 people can play together and CPUs fill the empty seats.

The host approves every join. Where chat is available, it is optional and off by default; four-seat card games have no chat. Nearby history stays on each device. Nearby Play is not available on the web. For newer games over Bluetooth, use 1.8.2 or later on every device.

AT YOUR PACE
No streaks, login bonuses, push notifications or limited-time events. No clock on screen while you play.

CLUB HOUSE IS OPTIONAL
Join with just a nickname. While you're a member, results of finished games are sent automatically to the Clubs you've joined, only in games that support Clubs. Games played before joining are not sent. PixApps runs the Public Club House and your own Clubs.

INCLUDED GAMES
Sudoku
Solitaire
Spider Solitaire
FreeCell
Hearts
Gin Rummy
Minesweeper
Mahjong Solitaire
2048
Block Puzzle
Ludo
Checkers (Draughts)
Reversi
Connect Four
Gomoku (Five in a Row)
Bubble Pop
Brick Breaker
Nonogram
Takuzu (Binary Puzzle)
Futoshiki
Kakuro (Cross Sums)
Number Match
Quick Math
Schulte Table
Number Recall
Water Sort
Sliding Puzzle
Memory Match
Sky Fighter
Bunny Hop
Crown Grid (Star Battle)
Number Path
Shape Regions
Yacht
Mancala (Kalah)
Dominoes
Hit & Blow (Bulls and Cows)
Dots and Boxes
Binary Balance
Sudoku 6×6
Box Regions
Unblock Puzzle
Snake
Loop Puzzle
Bridges
Peg Solitaire
Chess
Gem Swap
Pipe Link
Bounce Up
Echo Pads
Road Weave
Make the Target
Nested Tic-Tac-Toe
Scopa
Tangram
Light Grid
Color Flood
Three Peaks
Nim
Knight’s Tour
Formation Fire
Paddle Rally
Hanoi Towers
Maze Escape
Backgammon
Ridge Cannons
Fleet Search
Frost Route
Chain Territory
River Cargo
Daifugo
Sevens
Old Maid
Crazy Eights
Durak
Spades
Indian Rummy

Simple Games by PixApps
The source code is public on GitHub.
```

## 構成の意図(短くしたのは意図である)

以前ここには収録ゲームごとの `INCLUDED GAME:` ブロックがあり、ルール・レベル数・
Hint / Undo の詳細を 5 本ぶん並べていた。**それをやめた。**

- 掲載文が長いほど読まれない。読まれない段落に書かれた約束は、守っていても届かない
- ルールの詳細はゲーム別 Landing Page の役割であり、掲載文で二重に持たない
  (二重に持つと、ルール変更のたびに 2 か所が食い違う)
- 空いた場所には、機能一覧では出てこない**コンセプト**を置く。「急かさない」
  (ログインボーナス・連続日数・期間限定イベント・プレイ中のタイマーがない)と
  「通信しない」(初回起動からオフライン・端末内生成・端末内保存)がそれで、
  どちらも PRODUCT_PRINCIPLES.md の必須原則をそのまま文にしたものである

収録ゲームは**名前だけ**を並べる。ゲームを追加したらこのリストに 1 行足す。
並び順は `src/app/registry.ts` と同じ(検索需要の大きい順)。
未収録のゲームは名前も置かない。リストは Play と App Store (iOS) の 2 つあり、ゲームを足すときは両方に足す。
iOS で出さないタイトル(registry の `unavailableOn: 'ios'`)は Play のリストにだけ置き、App Store (iOS) の
本文・本数・リストには書かない([docs/PRODUCT_PRINCIPLES.md](../../../docs/PRODUCT_PRINCIPLES.md)「iOS で出さないタイトル」)。

**冒頭の要約 6 行(2026-09-06、issue #123)。** 掲載文は上から読まれ、下まで読まれない。
そこで 2 段落目の直後に、ユーザーが受け取るものを 1 行ずつ置いた —— オフライン /
サブスクとアカウントの不在 / 中断しない広告 / 全ゲーム機能と無料の助け / 小さな
ダウンロード / お気に入りと検索。ブランドの思想(「足すのではなく、削る」)は 2 段落目の
1 文だけで、残りは実利である。**思想 2 割・実利 8 割**が目安で、ストアで思想の説明を
長くしない([docs/BRAND.md](../../../docs/BRAND.md)「設計思想」)。要約と下の段落が
同じ事実を二度言うのは意図で、要約は読まれる場所に置いた見出し、段落はその限定語
(`wherever a game has them` / `while you're online`)を運ぶ本文である。要約の行を
増やすときは、下の段落に対応する事実があること —— つまり**すでに実装されている**こと —— を
先に確かめる。

**トレードオフ**: ゲーム名の本文中の出現回数が減るため、Play の検索流入は理論上
下がりうる。名前自体は残しているので消えはしない。もし取り戻す必要が出たら、
ブロックを復活させるのではなく、名前の横にアプリ内 Quick Rules 相当の一行説明を
足すこと(5 行増で済む)。

## 表現の約束(誤訳・改稿で壊してはいけない点)

- **助けの書き方**: Hint / Undo は全ゲームに同じ形では存在しない(Minesweeper と
  Nonogram に Undo はなく、Sliding Puzzle に Hint はない)。したがって
  「Undo も Hint も全ゲームにある」と読める書き方をしない。
  英語は `wherever a game has them` のような限定句を必ず伴わせる。
  各言語版も同じ限定を持つこと。
- **通信の書き方**: オンライン時はバナー広告のために通信する。したがって
  「通信しない」を**アプリ全体の無条件の主張として書かない**。主語をゲームに
  寄せる(`The games never go online.`)か、「通信を必要としない」と書く。
  とくに短い説明は検索結果に単独で出るため、打ち消す文脈がないことに注意。
- **Club House の書き方**(2026-10-02、[BRAND.md](../../../docs/BRAND.md)「表現ルール」):
  `The games never go online.` は Core(Club House を使っていない状態)について真のまま
  残し、その直後の段落で Club House を**任意・選んだときだけ**と言い、主語をデプロイの
  持ち主(PixApps か、あなた)にする。Club House について `offline` / `no server` を
  言わない。`no account` は Public でも真(ニックネームだけ)。"leaderboard" / "ranking"
  はストア文面では使わず、「自己ベストが並ぶ」「デイリーは全員同じ盤面で、他の人がどうだったかが
  見える」と書く。**参加している間は結果が自動で送られる**ことを書き(結果ごとの任意の操作として書か
  ない)、対象は「Club に対応しているゲーム」で、参加の前の局は送られない、と限定する。
  **「同じ盤面」は、デイリーについてだけ言う**(自己ベストの並びは盤面が人ごとに違う。Minesweeper と
  Number Recall のデイリーは全員同じ盤面ではないので「ほとんどのゲームで」と書く)。「参加しない端末は接続しない」は実機で確かめた事実としてだけ書く
  ([RELEASE_CHECKLIST.md](../../../docs/RELEASE_CHECKLIST.md) 5.16)。
- **遠隔対戦の書き方**(2026-11-14、issue #280、[BRAND.md](../../../docs/BRAND.md)「表現ルール」):
  方針を採用しただけで未実装なので、出荷するまで掲載文に書かない。出荷する版では、上の 2 つの規則が
  拠る `The games never go online.` が Core 全体について真でなくなるので、両方を見直し、ソロ / CPU 戦を
  主語にした文へ改める([docs/PRODUCT_PRINCIPLES.md](../../../docs/PRODUCT_PRINCIPLES.md)「遠隔対戦」14)。
  Nearby Play の段落の `The host approves every join.` も同じ版で見直す(招待を持つ人は承認なしで
  着席する — 同節 4)。
- **広告視聴の書き方**: 「広告を見る必要がない」はヒント・Undo の利用に限定して
  書く。アプリにバナー広告は存在するため、無条件の否定にしない。
- **文字数を削るときに限定語を落とさない**。短い説明は 80 字上限があり、削る圧力が
  常にかかる。このとき真っ先に落ちるのが「必要とされない」「〜がなくても」に当たる
  限定語で、落とすと無条件の断定に変わる。実際にフランス語で
  `aucune connexion requise`(接続は**必要とされない**)を 80 字に収めるため
  `aucune connexion`(接続はいっさいなし)に縮め、オンライン時の広告表示と矛盾させた。
  **削るなら限定語ではなく名詞側を削る。**
- **中断の書き方**: 「中断しない」はバナーの存在を認めた形で書く —— 要約の 3 行目が
  その形で、バナーが 1 枠あると言ってから、全画面・動画の広告は無いと言う。
  `No ads` に縮めない —— それは使用禁止表現であり、事実でもない。
- **サイズの書き方**: 配布サイズは `A small download` のように数字なしで書く。
  「約 x MB」と数字を書くのは、公開時点の Play Console / App Store Connect の配布
  サイズを確認したときだけで、確認していない数値を固定コピーにしない
  ([docs/PRODUCT_PRINCIPLES.md](../../../docs/PRODUCT_PRINCIPLES.md)「引き算の原則」)。
- **お気に入り・検索の書き方**: 実装済み(issue #109 / #122、2026-09)だから書いている。
  同じ理由で、未実装の機能は要約にも本文にも書かない。

## アプリ内購入の開示

- 掲載には広告とアプリ内購入の存在を正しく申告する:
  広告あり(バナーのみ)/ アプリ内購入あり(広告削除の買い切り 1 商品のみ)。
- 商品名: `Remove Ads & Support Simple Games` / 「広告を削除して Simple Games を支援」
- 商品説明文(候補):
  - EN: `A one-time purchase removes banner ads permanently and supports future games and improvements.`
  - JA: 「一度だけの購入でバナー広告を永久に削除し、今後のゲーム追加と改善を支援できます。」
- サブスクリプションではない。ゲーム機能は購入の有無で変わらない。

## ルール文書との関係

掲載文はルールを説明しないが、書いた事実がルール文書と矛盾してはいけない。
矛盾したらルール文書を正とする:
[SUDOKU](../../../docs/SUDOKU_RULES.md) /
[SOLITAIRE](../../../docs/SOLITAIRE_RULES.md) /
[MINESWEEPER](../../../docs/MINESWEEPER_RULES.md) /
[NONOGRAM](../../../docs/NONOGRAM_RULES.md) /
[NUMBER MATCH](../../../docs/NUMBER_MATCH_RULES.md) /
[WATER SORT](../../../docs/WATER_SORT_RULES.md) /
[SLIDING PUZZLE](../../../docs/SLIDING_PUZZLE_RULES.md) /
[MEMORY MATCH](../../../docs/MEMORY_MATCH_RULES.md) /
[CROWN GRID](../../../docs/CROWN_GRID_RULES.md) /
[NUMBER PATH](../../../docs/NUMBER_PATH_RULES.md) /
[SHAPE REGIONS](../../../docs/SHAPE_REGIONS_RULES.md) /
[YACHT](../../../docs/YACHT_RULES.md) /
[MANCALA](../../../docs/MANCALA_RULES.md) /
[DOMINOES](../../../docs/DOMINOES_RULES.md) /
[HIT & BLOW](../../../docs/HIT_AND_BLOW_RULES.md) /
[DOTS AND BOXES](../../../docs/DOTS_AND_BOXES_RULES.md) /
[BINARY BALANCE](../../../docs/BINARY_BALANCE_RULES.md) /
[SUDOKU 6×6](../../../docs/SUDOKU_6X6_RULES.md) /
[BOX REGIONS](../../../docs/BOX_REGIONS_RULES.md)。

## ローカライズ管理

**言語別の掲載文はこのリポジトリでは管理しない**(ストア運用側で管理する)。
ここに置くのは英語の正文と、上の「表現の約束」だけ。理由は、掲載文が
Play Console の掲載言語スロット単位で必要になり、その単位が**アプリのロケールとは
一致しない**ため。アプリは言語ごとにカタログ 1 つで地域バリアントを親言語へ解決する
(`pt-PT` → `pt-br`)が、Play は地域ごとに別スロットを持ち、埋めないスロットの
利用者にはデフォルト言語のページが出る。対応は 1 対 多になる。

言語別ファイルを書くときの規則:

- **ゲーム名・IAP 商品名は、その端末が実際に解決するアプリのカタログ
  (`src/i18n/locales/*.ts`)に合わせる。** 地域スロット専用の掲載文でも、
  ゲーム名だけは親カタログのまま据え置く。ここを地域語に直すと、ストアで見た名前と
  アプリ内で出る名前が食い違う
- 広告・課金の文言はカタログの `adSupportBody` / `removeAdsTitle` と割れないようにする
- スクリーンショットの訴求文は短句に限る:
  "Many games. One app." / "Fully offline." / "No subscriptions." /
  "Banner ads only." / "Open source."
- 不自然なキーワード詰め込みをしない。方針は
  [docs/I18N_POLICY.md](../../../docs/I18N_POLICY.md)
- en / ja 以外は来歴 `machine`。リリース前に高リスクキーの門
  ([I18N_POLICY.md](../../../docs/I18N_POLICY.md)「リリース前の門」)を通すこと

## 使用禁止表現

- 広告が存在するため:
  "Ad-free" / "No ads" / "Completely free of ads" / "No popup ads" / "No forced ads"
- 広告削除の買い切りが存在するため:
  "No purchases" / "No in-app purchases" / 「課金なし」の無条件表現
  (代わりに "No paywalls" / "No subscriptions" を使う)
- "Lifetime Access"(無期限なのは広告削除権であって、アプリのサービス存続期間ではない)
- **`Mahjong` 単独**(ja / zh / ko で「麻雀 / 麻将」は 4 人対局を指すため、
  単独名は誤誘導になる。掲載名は `Mahjong Solitaire`。日本語の併記に「上海」も
  使わない —— サン電子の商品名。[MAHJONG_SOLITAIRE_RULES.md](../../../docs/MAHJONG_SOLITAIRE_RULES.md))
- **`Bubble Shooter`**(Ilyon Dynamics が米国で出願・行使している商標。
  遊び自体は自由でも実名・ソース公開のプロダクトで権利グレーは名乗らない。
  掲載名は `Bubble Pop`。[BUBBLE_POP_RULES.md](../../../docs/BUBBLE_POP_RULES.md))
- **`Ludo King` 等の他社タイトル名**(`Ludo` は 1896 年の英国のゲームに由来する
  一般名なので単独では使える。[LUDO_RULES.md](../../../docs/LUDO_RULES.md))
- **練習セットの比較対象の他社商品名**(Queens / Zip / Tango / Patches /
  Mini Sudoku。ほかに Othello / Binairo。いずれも他社の商品名で、Simple Games の
  正式名にも、ストア掲載文の本文・キーワードにも使わない。説明に必要な範囲で書いてよいのは
  LP と専用入口だけ。[BRAND.md](../../../docs/BRAND.md)「自社タイトルと比較対象の名前」、
  [PUZZLE_PRACTICE_SET.md](../../../docs/PUZZLE_PRACTICE_SET.md) §2)。
  あわせて、そのサービスの運営会社の公式・提携・公認と読める書き方、
  「〜の全ゲームを収録」と読める書き方をしない
- **`Mastermind`**(他社の商品名。掲載名は `Hit & Blow`。一般名として併記してよいのは
  `Bulls and Cows` だけ。[HIT_AND_BLOW_RULES.md](../../../docs/HIT_AND_BLOW_RULES.md))
- **Yacht の商標のある派生ゲームの名前と、その欄名・点数の呼び名**(書かない。
  どの名前かは [YACHT_RULES.md](../../../docs/YACHT_RULES.md) §11 の規則に従って
  ここにも写さない。掲載名は `Yacht`)
- **2026-10-20 の計画の先行公開タイトルの比較対象の名前(他社の商品名・番組名・形式の通称)**(Road Fighter /
  Spy Hunter / OutRun / `24 Game` / Countdown / Ultimate Tic-Tac-Toe。Simple Games の正式名にも、ストア掲載文の
  本文・キーワードにも使わない。どのタイトルの比較対象かは各ルール文書の「比較対象との対応」と
  2026-10-20 の計画書(`docs/plans/` の同日付のもの)の「選定の経緯」にあり、先行公開中のタイトルの名前は上の注記のとおりここにも書かない。
  [BRAND.md](../../../docs/BRAND.md)「自社タイトルと比較対象の名前」)
- **2026-10-19 の計画の先行公開タイトルの比較対象の名前(他社の商品名・サービス名)**(Doodle Jump /
  Bejeweled / Candy Crush Saga / Pipe Mania / Simon / chess.com / lichess / Simon Tatham 氏のパズル集
  (Portable Puzzle Collection)の Net。Simple Games の正式名にも、ストア掲載文の本文・キーワードにも使わない。
  どのタイトルの比較対象かは各ルール文書の「比較対象との対応」にあり、先行公開中のタイトルの名前は上の注記の
  とおりここにも書かない。[BRAND.md](../../../docs/BRAND.md)「自社タイトルと比較対象の名前」)
