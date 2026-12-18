# ワイド画面のレイアウト

2026-12-01: 選択的なnative回転を追加した([platforms.md](platforms.md)「選択的な横画面対応」)。
Crazy Eights / Durak / Spades / Texas Hold’em / Blackjack / Indian Rummy は既存の
横画面配置を使う。CPU戦では幅 520px 以上・高さ 600px 以下の横画面でも左右に分け、
対戦ルームでは幅 600px 以上を使う。Maze Escapeは560px以上で盤面と操作を左右に置く。
以下の基本段階に対するゲーム固有の例外であり、未対応ゲームを一括で回転可能にはしない。

2026-12-18: 盤面の高さを計算する場合は `.game-screen` の `--sg-play-height` を使える。
上下のセーフエリアと広告の予約高を一度だけ差し引く。表示後にバナーの実寸が変わっても
盤の大きさが変わらないようにする。クラブの募集を残したときだけ、上の余白は
セーフエリア込みの復帰ボタンの高さ（`--sg-play-top`）になる。
Chess と Nested Tic-Tac-Toe は 1 人用の盤の位置も固定する。
上記の 6 卓は低い横画面で左にヘッダーと場、
右に手札と操作を置く。縦横の切り替えに応じたマウントや入力のリセットはしない。
Hearts と Gin Rummy はブラウザ等で幅560px以上・高さ600px以下の横画面になった場合に
CPU戦の場と操作を左、手札と案内を右に置く。nativeの回転許可は既存の7本のまま。
特に低い画面で Hearts のカードを出すときは、長い案内を左右全体の幅に広げる。
高さ680px以下では端末の上下の余白も見込み、6卓の縦並びで場のまわりの余白を詰める。
Spades は最初の1枚を出す前から場を確保し、直前のトリックの見出しと目標点を並べる。
Hit & Blow は幅560px以上・高さ540px以下では左にスクロールできる履歴、右に
入力と判定を置く。高さ320pxのブラウザでも48pxの操作行4段と間隔3か所が収まる。

Scopa の CPU 戦は幅 560px 以上・高さ 620px 以下で場と手札を左右に並べる。
大富豪・七並べ・ババ抜きの CPU 戦は幅 560px 以上・高さ 540px 以下で、
相手の席と場を左、手札と操作を右に置く。背の低い画面では席の名前と数字を優先する。
ババ抜きで相手の札を選ぶときは左列の高さ全体を使う。
縦の小さい画面では 3 卓とも対戦相手の名前・残り枚数・手番を残し、装飾の伏せ札を省く。
Solitaire、Spider Solitaire、FreeCell は幅 560px 以上・高さ 540px 以下で
卓を左、操作を右に配置する。FreeCell は動かせる末尾の札と、上段の 8 枠を同時に見せる。

アーケードでは幅 480px 以上、高さ 600px 以下で縦長・正方形の盤の左列に高さを配分し、
上部バーと操作を右に置く。横長の Bunny Hop は高さ 540px 以下で戻る・再挑戦を草原の
両側に置き、ジャンプは下に残す。盤の論理座標・スピード・当たり判定は各ゲームのまま。
入れ替えは CSS だけで行い、盤を作り直さない。広告枠はプレイ領域の外に置く。

幅 560px 以上、高さ 540px 以下の低いブラウザ画面では、Chess、Nested Tic-Tac-Toe、
Reversi、Gomoku、Connect Four、Dots and Boxes、Mancala、Checkers の CPU 戦の盤と操作を左右に置く。
各ゲームの最小寸法が必要な場合にも盤の列だけをスクロールできる。
Memory Match は行列と札の向きを維持して状態表示を横に置く。
Color Flood、Light Grid、Hanoi Towers、Knight's Tour も操作を横に置く。
Block Puzzle と Unblock Puzzle は幅 520px 以上、高さ 560px 以下で盤の右に操作を置く。
Block Puzzle では最終行を指で狙うための余白を盤の下に確保する。
Backgammon の 1 人用では幅 520px 以上、高さ 570px 以下でサイコロ・手番も盤の右に置く。
Nim、Ludo、Chain Territory、Frost Route、Ridge Cannons の 1 人用は幅 560px 以上、
高さ 620px 以下で盤と操作を左右に置く。Ludo は駒を小さくしすぎないように盤の列を
スクロール可能にし、出目に応じて最初に動かせる駒を見える範囲に入れる。
Dominoes と River Cargo もこの画面サイズで左右に分ける。前者は場と手札の
どちらが伸びても操作できるようにし、後者は渡河と重量の表示を岸の横に置く。
Make the Target は幅 560px 以上・高さ 540px 以下で式の履歴と Undo を右に置く。
Fleet Search の CPU 戦と Three Peaks は幅 560px 以上・高さ 620px 以下で盤を左に、
それぞれの配置・攻撃、山札・捨て札・Undo を右に置く。Three Peaks では場札の
10 枚の並びと縦横比を保つ。
ドリルは幅 480px 以上、高さ 600px 以下で左右に分ける。Quick Math は左に問題、
右にキーパッド。Schulte Table、Number Recall、Echo Pads は左に盤、右に進行状況。
失敗後も答えを隠さず、Number Recall のパネル、Echo Pads の再生・速度・やり直しを
同じ画面に出す。パネルが長い場合はその中で下の記録も読める。
数独 2 本は横画面で幅 900px 以上、または幅 560px 以上かつ高さ 610px 以下なら、
盤の右に数字パッドと操作を置く。高さ 490px 以下は数字を 1 列に並べ、それ以外は 3 列にする。
Number Path、Box Regions、Shape Regions、Binary Balance、Takuzu、Bridges、Crown Grid、
Nonogram、Pipe Link、Sliding Puzzle、Loop Puzzle、Minesweeper、Futoshiki、
Kakuro、Peg Solitaire、Number Match は幅 560px 以上、高さ 540px 以下で操作を右に置く。ヒントの対象が
見切れるときは盤の中だけをスクロールする。各ゲームのタップ／ドラッグに必要な
最小寸法を保ち、極端に低い画面でも左上から最終行まで移動できる。

ゲーム別ホームは末尾の操作より下にセーフエリアを取る。幅 520px 以上の横画面では
左にタイトルと絵、右にモードを並べる。画面が低い場合は戻る・お気に入りも左に置く。
統計とレベル選択では見出しを残し、一覧だけをスクロールする。統計は幅 680px 以上で
最大 2 列。100 面の一覧は 5 列、幅 680px 以上で 10 列にして、現在の面が見える位置で開く。
Tab でそのマスへ入り、矢印と Home / End で解放済みの面へ移動できる。Echo Pads の
2 つの区分は各 5 列のまま、それぞれに Tab で入れる。Escape は画面にある閉じる・戻るに
対応し、置換確認中は確認を閉じる。端末の回転許可やレベルの解放条件は変えない。
設定とゲーム別ホームは見出しから操作を始め、Tab で戻るボタンへ進む。
Escape は開いている確認、入力中のお気に入り一覧、サイトメニューを優先する。
これらを閉じた後にもう一度押すと一覧へ戻り、開いた場所にフォーカスを戻す。
統計・レベル・説明を閉じた場合は、ゲーム別ホームの元のボタンへ戻る。

docs/ARCHITECTURE.md から 2026-09-05 に分割した全文。索引と要約は [../ARCHITECTURE.md](../ARCHITECTURE.md)。

スマホ縦持ちを基準(Compact)に、広い画面では CSS media query だけで段階的に
広げる(issue #93)。端末名や User-Agent では判定しない — iPad の Split View で
幅が縮めば、幅だけを理由に Compact / Medium へ戻る。

**ただし iOS の出荷バイナリは iPhone 専用である**(`TARGETED_DEVICE_FAMILY = 1`)。
ここで書くワイド段階が実際に効くのは Web 版と大きめの端末幅であって、iPad
アプリとしては配信していない。理由は能力ではなく検証で、iPad 実機での回転 /
Split View / Stage Manager を一度も確認できておらず、Universal 化に App Store
Connect が要求する 13 インチのスクリーンショットも用意していないため
([RELEASE_CHECKLIST.md](../RELEASE_CHECKLIST.md) §4.7)。**CSS を消す話ではない** —
戻すときは `project.pbxproj` の 1 行と `Info.plist` の 1 ブロックだけで足りる。

| 段階    | 条件                                             | 方針                                                   |
| ------- | ------------------------------------------------ | ------------------------------------------------------ |
| Compact | 600px 未満(基準)                                 | 既存のスマホ縦積みを変えない                           |
| Medium  | `min-width: 600px`                               | 縦積みのまま盤面・コンテンツを拡大                     |
| Large   | `min-width: 900px`                               | 縦積みを保ち、リスト幅だけ広げる(過度に横へ伸ばさない) |
| Wide    | `min-width: 900px` かつ `orientation: landscape` | 対象ゲームは「盤面+操作領域」の横配置を許可            |

- 600px はスマホ横持ち(高さ側が 600 未満)と iPad Split View 半分(約 507〜559px)
  を Compact 側に残す線。900px は iPad 縦(768〜834px)を Medium に、iPad 横
  (1024px〜)と一般 PC を Wide に分ける線。ホームのみ `min-width: 1280px` で
  5 列に増やす(一覧の最大幅は約 1,160px で、本文を画面端まで伸ばさない)。
- 共通シェルが持つのは `--game-shell-max`(ゲームクローム = トップバーと
  アクションバーが揃う列幅、既定 560px)だけ。盤面の寸法・横配置の形は各ゲームの
  CSS が同じ media query で自分のぶんだけ持つ(`src/ui/styles.css`「wide
  viewports」の節を参照)。汎用レイアウトフレームワークは作らない。
- 盤面の拡大は幅だけでなく高さも見る(`min(100%, <上限>, calc(100vh - <クローム高>))`
  の形)。1366×768 のような「幅は広いが低い PC」で盤面や操作が縦に欠けないことを
  優先する。
- リサイズ・回転でゲーム Root を再マウントしない。レイアウトは CSS が追従し、
  進行中の盤面・Undo 履歴・選択状態は React の状態として生き続ける。
- **キーボードは入力アダプター**(issue #93)。共有は `ui/useGameKeys` の
  薄い登録シームだけ(handled のときだけ preventDefault / 入力要素は素通し /
  モーダル・リザルト中は enabled=false で解除)。キーの意味は各ゲームが
  自分のタップ handler の隣に持ち、**画面に無い機能をキーボード専用に
  しない**。全ゲーム共通の型は Undo = Ctrl/Cmd+Z、Hint = H(その画面に
  ボタンがある場合のみ・ボタンと同じ有効条件)。ゲーム固有のキーは各
  `docs/<GAME>_RULES.md` の「操作」に書く。
- Chromium 88 床はワイド段階の規則にも適用する(古い WebView の Android
  タブレットが 900px 幅で到達する)。container query / `:has()` / subgrid は
  使わず、`svh`/`dvh` は `vh` フォールバックの後にだけ書く。その宣言が `var()` / `env()` を
  含むとき(カスタムプロパティに `svh` を入れるときも)は `@supports (height: 100svh)` の
  中に置く — `var()` / `env()` を含む宣言は単位を知らない WebView でも構文解析を通って
  `vh` の行を上書きし、計算値の時点で無効になって初期値(`width: auto` など)に落ちる
  (2026-10-30 に 14 本の 28 か所を直した。`src/test/styles.test.ts` が全スタイルシートを検査する)。
