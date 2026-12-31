# Simple Games — Web 版

## 2026-11-14: 遠隔対戦は Web に置かない(issue #280)

オーナー判断で、Nearby Play の対象ゲームを招待リンクでインターネット越しに遊ぶ遠隔対戦を
Core の任意モードとして採った([PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「遠隔対戦」)。
方針の採用であって、実装も出荷もしていない。遠隔対戦は Android / iOS アプリだけで、Web 版には
置かない(同節 2)。Web は近隣対戦と同じく、無効なボタンとアプリ専用の説明だけを持つ。
扱いは下の「役割分担」「先行公開」「実装上の約束」に書いた。

## 2026-11-07: Frost Route / River Cargoの正式収録

オーナーの指示で先行公開の残り2本を正式収録へ変更。正式収録は80本、Web先行は0本。
Web版でもBETA表示が外れる(landingの分類更新とWeb公開は別作業)。以下の古い日付の対象数よりこの節を優先する。

## 2026-11-06: トランプ6本とカード意匠の公開準備

オーナーがカードのデザインを承認し、Web公開と1.8.0の内部テスト/TestFlight配布を依頼した。
正式収録は78本、Web先行はFrost Route / River Cargoの2本。Nearbyは28本で、Webでは
アプリ専用の案内だけを表示する。新6本はCPU戦をWebでも提供する。
以下の古い日付の対象数よりこの節を優先する。公開完了は
[配布記録](plans/2026-11-06-card-release.md)のワークフロー・SHA・本番確認を証拠とする。

## 2026-11-04: Nearby Playを22本へ拡張

オーナーの「未対応で入れられるゲームに追加、Webベータも対象」と「対象ゲームをアプリにも収録する」の
指示により、Hearts / Backgammon / Ridge Cannons / Fleet Search / Chain Territory / Daifugo / Sevens / Old Maid の8本を追加。
2席は17本、4席はLudo / Hearts / Daifugo / Sevens / Old Maidの5本。
Backgammon / Ridge Cannons / Fleet Search / Chain Territory / Daifugo / Sevens / Old Maid の7本を正式収録へ変更し、正式72本・Webベータ2本
(Frost Route / River Cargo)・収録見送り2本の全76エントリとする。
Webには対応22本の無効な「誰かと遊ぶ」とアプリ専用の説明を表示し、通信runtimeを含めない。
通常のソロ／CPU戦と保存形式は維持し、Nearbyの履歴は専用保存に分離する。
これはオーナーの明示判断による収録で、2週間の安定稼働・計測の達成を意味しない。
実機でのBLE/LAN対戦、ストア掲載・配布、landing側の掲載変更はこの実装に含めて完了扱いにしない。
以下の日付つきの公開経緯は当時の記録で、本節の対象・本数が優先する。

**2026-10-23 の Club House 追加判断:** 本文の「無料」「静的配信のみ」は Core のゲームの
約束である。任意の Managed Club House は別のホスティング層として、オーナーの契約枠、
公開範囲・承認・対象ゲーム、記録帳を持つ。ゲームと通常メンバーは無料のまま。
無料枠はオーナー込み 10 名 × 1 クラブ。所有クラブの在籍メンバーが合計 50 名以上なら、
有効な契約キーを接続したオーナーの Web ゲームの広告を非表示にする。オーナー画面に
人数と資格を表示し、購入済みにはしない。人数・資格の確認は同画面の読み込み・更新時に行う。
広告 SDK 起動後に特典が有効化された場合は、資格を保存して 1 回再読み込みし、
オーナー画面へ戻る。適用範囲とオフラインキャッシュは [ADS_POLICY.md](ADS_POLICY.md) を参照。
`MANAGED_CLUBS_ENABLED` が false のビルドは従来どおりで、購入・決済 UI はない。
Web では招待リンクや公開一覧からクラブに参加できる。既存のオーナーはキーで接続し、クラブの管理や記録の確認ができる。
無料オーナー登録・クラブ新規作成・7 日・30 日・年間のパスの購入と復元は iOS / Android アプリに限る。
Web は販売状態を取得せず、購入案内も表示しない。契約の期限はオーナー情報から表示する。
契約と出荷前の条件は [architecture/managed-clubs.md](architecture/managed-clubs.md) を正とする。

`https://pixapps.ai/simple-games/play/` で配信するブラウザ版の方針。
ネイティブアプリの約束(バナー広告 1 枠のみ・買い切りで広告削除・初回起動から
オフライン)は**アプリのもの**であり、Web 版はここに書く別の約束を持つ。
その約束は Android と iOS で同じ — 2026-08-28 に iOS 版が出たあとも、この文書が
分けるのは Web とアプリの 2 つだけで、OS ごとの列は作らない。**収録タイトルの例外は 1 つだけ**: iOS アプリは
模擬ギャンブルのタイトル(いまは Texas Hold'em / Blackjack)を出さない(2026-11-11、iOS 1.8.5 から。
[PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「iOS で出さないタイトル」)。Android アプリと
Web 版(iPhone の Safari を含む)は 2 本を出す。下の表の「ゲーム内容」と、「先行公開」のガードの
説明に書く。

## 2026-10-29: 先行公開 20 本の正式収録(1.7.0)

製品オーナーの明示判断で、`channel: 'web-beta'` だった 20 本すべてを正式収録に変更した。registry は
正式 65 本・Web ベータ 0 本・実装中 1 本(Falling Blocks)・合計 66 本。基準 1・2 を満たさない収録で、
記録は下の「先行公開(ベータ)」節の冒頭。この節より下の本数は当時の値。

## 2026-10-25: 近隣対戦対応と4本の正式収録

オーナーの明示判断でChess / Nested Tic-Tac-Toe / Scopa / Nimを正式収録に変更する。
registryは正式45本・Webベータ21本・合計66本。以下の公開経緯は当時の記録であり、
この4本の現在の配信区分は本節が優先する。安定稼働2週間の条件を満たした扱いにはしない。
Nearbyの対人戦はnative限定で、Webは従来のCPU戦を引き続き提供する。
Webの対応13本（Yacht / Reversi / Connect Four / Gomoku / Checkers / Gin Rummy / Mancala /
Dominoes / Dots and Boxes / Chess / Nested Tic-Tac-Toe / Scopa / Nim）のトップには、無効な
「誰かと遊ぶ」ボタンと「アプリ専用の機能です」を表示する。英語は “Play with someone” と
“Available in the app only.”。この表示はアプリの機能を知らせるもので、接続画面への遷移や
ストアの自動起動は行わない。WebにはNearbyの実行コード・通信chunkを含めず、探索・権限要求・
接続・Nearby履歴読取を行わない。ネットワーク状態による表示・有効化の判定は無く、オフラインでも
説明を表示する。未対応ゲームにはこのボタンを出さない。
コレクションの参加専用入口「近くの対戦相手を探す」も、Club House直下の控えめなテキスト行として配置し、
Webでは無効なアプリ専用案内として表示する。
表示のためにNearby runtimeを読み込まず、探索・権限要求・接続・履歴読取は起動しない。
この変更時点ではlandingのカード・許容リスト、実機試験、ストア配布は未完了である。

## 役割分担

|            | Web 版                                                                                                                                                                                                                                                                       | アプリ版(Android・iOS)                                                                                                                                                                                                                                                                                   |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 位置づけ   | すぐ遊べる無料版。新作の先行公開。PixApps への入口                                                                                                                                                                                                                           | 静かに長く遊ぶための完成版                                                                                                                                                                                                                                                                               |
| 導入       | インストール・アカウント不要                                                                                                                                                                                                                                                 | ストアから導入、ホーム画面から起動                                                                                                                                                                                                                                                                       |
| 広告       | ディスプレイ広告ほか([ADS_POLICY.md](ADS_POLICY.md)「Web 版」。既定は無効)                                                                                                                                                                                                   | Anchored Adaptive Banner 1 枠のみ                                                                                                                                                                                                                                                                        |
| 課金       | なし(完全無料。Web では何も販売しない)                                                                                                                                                                                                                                       | $3.99 買い切りで広告永久削除。Club House のオーナー向け 12 か月パス(自動更新なし。承認済み・未販売で、1.10.0 で販売開始の予定)                                                                                                                                                                           |
| 計測       | サイト共通のページ解析(下の「計測」節。実装済み・既定は無効)                                                                                                                                                                                                                 | なし — Analytics を入れないことがアプリの約束([PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md))                                                                                                                                                                                                            |
| ゲーム内容 | 正式収録 80 本と Web 先行 5 本の計 85 本。registryにはほかに収録見送り2本 — 取り下げたFalling Blocks / Marble Weave。実際の配信版・開始日は下の「先行公開」節とリンク先の公開記録を参照。ソロ / CPU 戦は共通、近隣対戦はアプリ専用表示のみ | 正式収録の80本（registryで`channel`を持たないエントリ）。2026-11-04に7本、2026-11-05にトランプ6本、2026-11-07に2本をオーナーの明示判断で追加。Android は80本、iOS は `unavailableOn: 'ios'` の2本(Texas Hold'em / Blackjack)を除く78本(2026-11-11、iOS 1.8.5 から)。実際のストア配布はリリース記録を参照 |

**Play instantly on the web. Play quietly and offline in the app.**

通常のソロ / CPU 戦は両版で共通とする(iOS アプリで出さない 2 本を除く — 上の「OS ごとの列は作らない」の例外)。近隣対戦はOSの通信機能を使うアプリ限定の任意機能で、
Webでは上記の無効ボタンと説明を表示する。
遠隔対戦(未実装 — 上の 2026-11-14 節)もアプリ限定だが、使うのは OS の通信機能ではなく
WebView 標準の WebRTC なので、この理由は当てはまらない。Web に置かないのは
[PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「遠隔対戦」2 に記録したオーナー判断であり、
Web で出すにはその節の改定を要する。広告視聴でも課金でも解放される機能は、どちらの版にも
存在しない(`docs/PRODUCT_PRINCIPLES.md`)。新作の**収録タイミング**も版で
異なる(Web が先 — 下の「先行公開(ベータ)」)。これは無料の先行であって、
支払い・広告視聴・アカウントの対価ではない。

## 配信構成

- **Cloudflare Pages の静的アセット配信のみ**。Pages Functions / Workers / D1 / KV /
  Durable Objects / R2 / 独自 API / 認証 / クラウドセーブ / サーバー側生成 /
  定期実行ジョブを一切使わない。追加の固定インフラ費を発生させない。
- 成果物はこのリポジトリの `vite build --mode web`(`apps/simple-games/dist-web/`)。
  `base: './'` の相対パスなので、サブパス配下にそのまま置ける。native 用の `dist/`
  ではない — AdSense 統合は web ビルドにしか入らず、その分離は
  `check-dist-ads-separation.sh` が成果物で機械検証している。
- 配置先は別リポジトリ `pixapps-landing` の `public/simple-games/play/`
  (`pages_build_output_dir: "public"`。2026-08-08 にリポジトリ直下配信から
  `public/` 配下へ移った)。同期は landing 側の `npm run sync:simple-games`。
  **`public/simple-games/play/` は生成物**であり、手で編集しない。直すのは
  このリポジトリのソース。
- GitHub Pages でも配信できる純静的構成を維持する(ホスティング固有機能に依存しない)。

## URL(ゲーム別の入口)

**`?game=<game-id>` で対象ゲームを直接開ける**(2026-08-30 実装、issue #83)。
集客はゲーム単位・継続はコレクション単位、という役割分担を URL の側で成立させる
ためのもので、ゲーム別ガイドを読んだ人がゲームの一覧からもう一度そのゲームを
探さずに済む。

```text
https://pixapps.ai/simple-games/play/             → コレクションホーム
https://pixapps.ai/simple-games/play/?game=sudoku → Sudoku
```

- 受理するのは `app/registry.ts` の `GameId` だけ。不明値・空値・廃止済み ID は
  **エラー画面を出さず**コレクションホームを開き、パラメータだけを住所から落とす
  (画面と URL を食い違わせないため)。他のパラメータ(リンク元が付けた
  `utm_source` など)とフラグメントは残す — `URLSearchParams` を通すので
  パーセント符号化の見た目は変わりうるが、値は変えない。
- パス(`/play/sudoku/`)ではなくクエリなのは、配信が静的ファイルのコピーで
  あって `index.html` へ書き戻す rewrite が無いこと(上の「配信構成」)、および
  Capacitor WebView のための `base: './'` がパス配下で `./assets/…` を 1 階層
  深く解決してしまうため。hash でもないのは、**ガイドページからリンクとして
  指す**のが目的であり、hash はリンク先の区別として扱われないため。
- **URL は入口であって保存場所ではない。** レベル・デイリー・盤面・セーブは
  URL に出さない(共有された URL が他人の盤面を決めない)。コレクション
  ホームのゲーム名検索(issue #122)も同じ理由でここに乗らない —— 検索は
  一覧の見え方であって行き先ではないので、開いている最中の Back は設定画面と
  同じく従来どおりサイトを出る。
- 対象ゲーム以外の chunk を先読みしない。直接アクセスでもロードされるのは
  そのゲームの `game-<id>` 1 つだけ(`app/lazyRoots.ts`)。
- **この住所で開くのはそのゲームのホームであって、中断中の盤面ではない。**
  Android のホーム画面ショートカットと iOS の Quick Action は同じ `?game=` を
  運ぶが、進行中の 1 局が一意ならそちらは盤面へ直接入る(issue #113)。シェルは両者を `entry`
  (`'collection'` / `'shortcut'`)で区別し、ブラウザは常に前者を渡す ——
  ブラウザにはピン留めするホーム画面が無く、**誰かが渡したリンクは「始めた
  対局への帰り道」ではなくそのゲームの紹介**だからである。ショートカットは
  自分の端末に自分で留めた扉で、リンクは誰でも踏める住所であり、後者で
  盤面から始めるのは初めて来た人にとって説明の飛ばしでしかない
  ([ARCHITECTURE.md](ARCHITECTURE.md)「ホーム画面ショートカット」)。
- **結果画面の「共有」が配るのは、2026-11-08 からこの URL ではない。**
  Web 版・アプリ版のどちらからも `https://pixapps.ai/simple-games/share/<game-id>/`
  (`packages/brand` の `SHARE_BASE_URL`)を配る。アプリが入っていれば
  App Links / Universal Links でそのゲームが開き、入っていなければ共有専用 LP
  (ストアへの案内)が開く([共有リンク](architecture/share-links.md))。
  例外は Web 先行(registry の `channel: 'web-beta'`)のゲームで、アプリに無いので
  Web 版はいまもこの `?game=<id>` の住所と「ブラウザですぐ遊べます」の文を配る。
  issue #86 から 1.8.3 までは、全ゲームでこの `?game=<id>` の住所を配り、受け手はブラウザ版で
  そのまま遊べた。`?game=<id>` はブラウザ版の入口・ゲーム別ガイド・ホーム画面
  ショートカットの住所として残る。共有される URL に盤面・レベル・成績が乗らないのは
  上の「URL は入口であって保存場所ではない」そのままで、共有のために例外を作らない。
  結果(時間・スコア等)は共有**文と画像**に載るのであって URL には載らない。

**履歴の扱い —— 「外から来た」と「コレクションから入った」を区別する。**

シェルが表示されている間はブラウザのスクロール復元を手動にして、ゲームから戻るときは
[コレクションホーム](architecture/collection-home.md)が押したタイルの位置を復元する。
新しく「最近遊んだ」が入っても同じ棚へ戻す。履歴の中に検索語やタイルの位置は残さない。

- コレクションからゲームを開く → 履歴を 1 つ進める。ブラウザの戻るで
  コレクション、進むでゲームへ。
- ゲームからコレクションへ戻る操作 → 自分が積んだ履歴があるなら `history.back()`
  で**戻る**(進むが生きたまま、往復のたびに履歴が伸びない)。無いなら住所を
  書き換えるだけにする。ガイドページから直接来た人の「戻る 1 回でサイトの外」は
  そのまま残す —— ここを潰すと、サイト内の戻ると外への戻るが同じ操作になる。
- 何段目に居るかは `history.state` の `sgRouteDepth` に持つ。リロードしても
  「コレクションが 1 つ後ろに居るか」を忘れないため。
- **戻る / 進むでこの build に無い `?game=` の履歴に着地したときも、パラメータを
  落とす**(issue #172、`app/webRoute.ts` の `settleStaleRoute`)。上の「不明値・
  空値・廃止済み ID は……パラメータだけを住所から落とす」は起動時に限った話では
  ない —— 新しい build が作った URL や、一度開いた打ち間違いは履歴に残るので、
  そこへ戻ると画面はコレクション・住所は開けない id、という食い違いが起きる。
  その住所がブックマーク・共有されると、開けない URL がそのまま広がる。整え方は
  起動時と同じで、履歴を進めない `replaceState` 1 回、`sgRouteDepth` はその位置の
  ものとしてそのまま保つ。受理できる id を指す住所と、id を持たない住所には
  触らない —— 履歴は歩くものであって、通りすがりに書き換えるものではない。
- **URL に出るのはゲームだけ。設定画面は出さない。** したがってブラウザの戻るは
  設定を閉じず、サイトの外へ出る —— この機能を入れる前と同じ挙動で、増えても
  減ってもいない。設定に住所を与えるのは、この Issue が引いた契約の外側。
- 計測(`game_open` / `game_close`)は直接アクセス・戻る・進むでも、タイルの
  タップと同じく 1 回ずつ。二重送信しない。送るものは増えていない —— 下の
  「計測」節の範囲そのままで、測定 ID が無ければ 1 リクエストも出ない既定 OFF も
  変わらない。ただし**ドキュメントごと去るときは `game_close` が出ない**
  (タブを閉じたときと同じ。直接アクセスしたゲームからブラウザの戻るを押すと
  この経路になる)。これは以前からの計測の穴で、この変更で広がってはいない —
  以前は戻る操作が常にこの経路だった。
- **戻る / 進むでゲームを離れても、遊んだ秒は落とさない**(2026-10-18)。このとき
  シェルはゲームの Root をアンマウントするだけで、ゲーム自身の退出も
  visibilitychange も通らない。だから各ゲームの provider が自分のアンマウントで、
  退出とバックグラウンドと同じ同期を走らせる(盤面の時計を保存し、まだ計上して
  いない秒だけを `totalPlaySeconds` に足す)。契約は
  [GAME_LIFECYCLE.md](GAME_LIFECYCLE.md)「アンマウントで計上する」。タブを閉じる・
  サイトの外へ戻るときは、これまでどおり visibilitychange の同期が受け持つ。

**native では動かない。** 実装は `app/webRoute.ts` と `app/App.tsx` にあり、
`Capacitor.isNativePlatform()` の**実行時ガード**で切る(下の「実装上の約束」の
原則どおりで、この経路にビルド時ゲートは追加しない)。アプリには住所欄が
無く、同じ操作はハードウェア戻るボタンが既に持っている
([ARCHITECTURE.md](ARCHITECTURE.md)「ハードウェア戻るボタン」)。
ゲーム共有は `/simple-games/share/<game-id>/` の HTTPS を App Links / Universal Links
として受け取る(2026-11-08)。`/play/` と通常のLP・ガイドは対象にしない。
仕様・公開順序は [共有リンク](architecture/share-links.md) を参照。

Android アプリのホーム画面ショートカット(issue #110)は、この同じ住所を
Intent の中に運ぶ——`app/shortcutLaunch.ts` が `?game=<id>` を組み立て、
`nativeGameTarget` が既存ショートカットと共有URLの両方を検証する。iOS の Quick Action(issue #114)
も同じ住所を項目の `userInfo` に運び、`AppDelegate.swift` が Capacitor の URL open
に変換する。ショートカット・Quick Action のURL形式は維持する。上の「履歴の扱い」
(`history.back()` / `sgRouteDepth`)はそれでもアプリでは一度も動かない——
住所欄も `history` も無い native の世界であることは変わらず、画面の切り替えは
`app/App.tsx` の `appUrlOpen` リスナーが直接行う。

ガイド側の「ブラウザで遊ぶ」CTA は landing リポジトリの
`tools/build-game-guides.js` がガイドのある全ゲーム(2026-10-02 時点で 30 本。正式収録した 11 本はまだ無い)× 10 言語ぶんを生成する。手で 300 枚を
直さない。

## オフラインの扱い(アプリとの決定的な違い)

- **Web 版は初回アクセスにアセットのダウンロードが必要**であり、アプリの
  「初回起動から完全オフライン」とは**同一ではない**。この差を曖昧にした表現を
  Web 版・Landing Page・ストア文言のいずれでも使わない。
- 読み込み後のプレイ自体はブラウザ内で完結する(盤面生成・Daily・保存・統計・
  言語・テーマ)。通信が切れてもゲームは止まらない。
- 再訪時のオフライン動作(PWA / Service Worker)は M3 で導入予定。導入後、
  「2 回目以降はオフラインで動作」をここに追記する。**そのとき、下記のホーム画面の
  タグラインを Web 版で出すかどうかを併せて判断する。**
- オフライン時、広告は静かに出ないだけ。エラーを出さず、リトライループも作らない
  (`docs/OFFLINE_POLICY.md` と同じ原則)。

## 広告

**正式な方針は [ADS_POLICY.md](ADS_POLICY.md)「Web 版」節が定める**(この節が
唯一の記述だった期間は 2026-08-02 の Phase A 実装で終了)。要点だけ再掲する:
形式はディスプレイ / アンカー / Vignette を制限付きで、**広告視聴や課金でゲーム
機能を解放しないことだけが版をまたぐ絶対原則**。
[PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md) の「Banner ads only」と
ADS_POLICY.md の禁止フォーマットは**アプリのスコープ**であり、この方針は
それを上書きするのではなく別スコープを定めている。

実装状況(2026-08-02):

- **実装済み**: 2 モードビルド(`--mode web` → `dist-web/`。AdSense 統合は
  このビルドだけに同梱され、native 側は成果物検査で不在を保証)、
  **アンカー(Auto ads)の起動時ブートストラップ + 全画面の下端退避余白**
  (プレイ中も出てよい — 2026-08-02 決定。`services/ads/web/boot.ts` +
  `data-sg-web-ads`)、ホーム画面のディスプレイ 1 枠(`WebAdSlot`)、
  **リザルト画面のディスプレイ 1 枠 — 3 局に 1 回のみ**(`ResultAdSlot` +
  `resultCadence.ts`。セッション最初のリザルトには出さない)、テスト用
  プレースホルダ(AdSense に公式テスト ID がないため、通信ゼロのローカル表示)、
  GitHub Actions「Web build」での test / production / disabled 切り替え。
- **既定は広告なし**: `VITE_ADSENSE_CLIENT` が注入されるまで、本番ビルドでも
  何も出ない(枠も余白も確保しない)。**配信中の Web 版に広告はまだ 1 つも
  出ていない**(本番有効化の前提となる人間作業は ADS_POLICY.md「Web 版」の
  一覧どおり。プライバシー文言の追記と「Auto ads はアンカーのみ有効化」も
  そこに含まれる)。
- **未実装**: デスクトップサイドレール(保留)、About の支援文言、Vignette。
  「アプリへの送客ブロック」もここに並んでいたが、**2026-08-30 に実装した** —
  広告とは独立した導線として、下の「アプリへの送客」節が持つ(issue #85。
  2026-09-11 に常設カードへ、issue #192)。
  Vignette の前提として書いていた
  「hash ナビゲーション」は、上の「URL(ゲーム別の入口)」がクエリパラメータ +
  History API で満たした(hash ではない形で)。**Auto ads が SPA の History
  ナビゲーションを区切りとして拾うかは未検証**で、そこは
  [plans/2026-07-31-web-play.md](plans/2026-07-31-web-play.md) M4 のまま残る。

## 計測(アナリティクス)

**「Analytics なし」はアプリの約束であり、Web 版は対象外とする**(2026-08-03 決定。
[PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「適用範囲」の版差分に明記)。
pixapps.ai はトップ・ハブ・ゲームガイドの全ページでサイト共通の
Google Analytics(GA4)を使っており、Web 版もその対象に含める —
play だけをサイト計測の空白にしない。計測の第一の用途は、先行公開した新作を
正式収録するかの判断である(下の「先行公開(ベータ)」)。

版をまたいで変わらないのは**ゲームデータがローカルに留まること**。盤面・セーブ・
記録・個人のプレイ内容は、どちらの版でも送信しない。Web 版が送るのは利用の集計 —
ページビューと、どのゲームを開いた / 閉じたかのシェル層イベント — だけである。

実装の規律(広告と同じ。実装済みで、以後も守る):

- `--mode web` ビルドのみに同梱し、native 成果物には**不在**。分離は
  `.github/scripts/check-dist-ads-separation.sh` が計測マーカー
  (`googletagmanager` / `simple_games_play` / `game_open` / `game_close` /
  `G-...`)でビルド成果物から証明する(ソースの規約だけにしない)。
  同じスクリプトは web 側で**送信できる形**であることも見る — 下の
  実装状況の `push(arguments)` 検査。
- 測定 ID はソースに書かない。ビルド時に環境変数(`VITE_GA_MEASUREMENT_ID`)で
  注入し、未設定なら計測コードを 1 バイトも読み込まず、リクエストも送らない
  (`VITE_ADSENSE_CLIENT` と同じ既定 OFF)。
- オフライン時は読み込まない・リトライしない。計測のあらゆる失敗はゲームを
  止めない([ADS_POLICY.md](ADS_POLICY.md) / [OFFLINE_POLICY.md](OFFLINE_POLICY.md)
  と同じ原則)。
- イベントを送るのはシェル(起動時のページビューは `main.tsx`、ゲームの
  出入りは `app/App.tsx`)だけ。`games/*/game/` は Pure TypeScript のまま、
  ゲーム側コードに計測を書かない。
- 計測モジュールが持つリスナーは **`visibilitychange` の 1 本だけ**で、
  初期化が成功したときにページ寿命で 1 度だけ張る。音サービスと同じ
  「シェル常駐」の枠であり([GAME_LIFECYCLE.md](GAME_LIFECYCLE.md))、
  **ゲームごとの effect に畳み直さない** — 畳むと前面時間が二重に数えられる。

有効化の前提(人間作業 — AdSense 本番有効化と同じ束で行う):

1. 公開ページ <https://pixapps.ai/simple-games/privacy> の改定。旧文面は「ゲームのページは
   意図的に Google Analytics の対象外にしている」と明言しており(2026-08-02 公開)、この決定は
   その**撤回**にあたる。**開示が先、収集が後**の順序をとる(逆は許されない)。
   **この順序は守れなかった。** 2026-08-03 の改定は「今後対象になる予定・現時点では計測コードを
   一切読み込んでいない」という**将来形**で(landing cbffbb7)、計測入りのビルドは同じ日の
   17:32 UTC(landing 824c8c8)から配信された。ページはその後も将来形のまま、計測データが
   届き始めた 2026-08-30 を過ぎても直されず、**2026-10-19 の landing #202 で現在形に改めた**
   (GA4 を使っていること・送るもの・同意メッセージが無いこと・この経緯を日英で明記)。
   以後は landing の `tests/simple-games-play-analytics.test.js` が、公開ビルドが Google タグと
   サイトの測定 ID を持つのにページが「計測コードを読み込んでいない」と書いていれば落とす。
   (かつてここは「日英とも当該段落に『2026-08-03 の改定までは対象外にしていた』と残してある」と
   書いていたが、その文面は公開前に将来形へ差し替えられており、公開ページには無かった。)
2. GDPR 同意は AdSense と共通の CMP(Privacy & messaging / consent mode)で扱う。
   同意処理の失敗でゲームを止めない・遅らせない。
3. **landing 側のテストガードを同じ PR で更新する。** `pixapps-landing` の
   `tests/ui.test.js` は同期後の `simple-games/play/index.html` に
   `googletagmanager` / `gtag(` が含まれないことを検査しており
   (「the game build must ship none」)、計測を入れた web ビルドを同期した瞬間に
   **赤くなる**。これは事故ではなく、旧方針をそのまま機械化したものなので、
   ガードの意図を「native 成果物に不在」へ書き換える必要がある。
   このリポジトリ側の `check-dist-ads-separation.sh` 拡張と対になる作業。
4. **GA4 プロパティの「拡張計測機能 → 履歴イベントに基づくページの変更」を確認する**
   (2026-08-30 追加)。上の「URL(ゲーム別の入口)」でゲームの開閉が `pushState` /
   `popstate` を出すようになったため、この既定 ON の設定が生きていると、こちらが
   送っていない `page_view` が 1 開閉ごとに増える。送るイベントを増やさないという
   この節の約束はコードの側の話であり、プロパティ設定でそれを崩さないこと。

**運用 — 何をどう読み、次にどのゲームを直すかは
[GROWTH_MEASUREMENT.md](GROWTH_MEASUREMENT.md) が定める。**この節が持つのは
方針(何を送る / 送らない、どこに置く)であり、GA4 と Search Console の
読み方・判断手順・限界はあちらにある。

実装状況(2026-08-30): **実装済み・本番で受信を確認した。ただし 2026-08-30
に直すまで、本番へは 1 件も届いていなかった。** 実装は `services/analytics/web.ts` で、`--mode web`
ビルドから dynamic import される。イベントは `window.dataLayer` に積まれて
いたが、Google タグはキューの要素を **`arguments` オブジェクトのときだけ**
コマンドとして実行し、独自シムが積んでいた**通常の配列は黙って捨てられて
いた** — 成果物にはイベント名も測定 ID もあり、ユニットテストも緑で、
`collect` リクエストだけが 1 件も出ていない状態だった(issue #84)。公式
スニペットと同じ `dataLayer.push(arguments)` に直し、**中身ではなく形**を
テストと成果物検査(`check-dist-ads-separation.sh` の `push(arguments)`)で
固定した。修正版を公開したのち、本番ページでゲームを開閉して GA4 Realtime に
`game_open` / `game_close` / `page_view` が出ることを確認している
(2026-08-30。以後の運用と未実施の一覧は
[GROWTH_MEASUREMENT.md](GROWTH_MEASUREMENT.md)「実装状況」)。

2026-08-03 の「実装は AdSense 本番有効化と同じマイルストーンで行う」は
**撤回する**。実際には計測が先に入り、AdSense 本番はまだ来ていない
([ADS_POLICY.md](ADS_POLICY.md)「Web 版」)。黙って前提を落とさず、束が
崩れたことをここに記録する。上の「有効化の前提」2(GDPR 同意を AdSense と
共通の CMP で扱う)には**実施の記録がこのリポジトリに無い** — 同じ束の
ADS_POLICY.md 側の項目 3 にも 実施済み の印は付いていない。**ここは
「たぶん済んでいる」で通さない。**

3(landing 側のテストガード)は **実施済み**(2026-08-30 に実物を読んで確認)。
この節はかつて「計測を入れた web ビルドを同期した瞬間に赤くなる」と書いて
いたが、landing 側は既に作り直されていた — `tests/ui.test.js` が禁じるのは
`play/index.html` の**インライン**タグだけで、計測は lazy chunk に入るため
該当しない。別ファイル `tests/simple-games-play-analytics.test.js` が測定 ID と
イベント名の**存在を要求**し、公開ワークフローが
`EXPECT_SIMPLE_GAMES_ANALYTICS=1` でそれを回している。**ガードの意図は
「native 成果物に不在」へ書き換え済みである。**

## 先行公開(ベータ)

### 表示の変更

ゲーム一覧・ホーム・遊び方・対戦の入口と順位から BETA と β の表示を外す。読み上げにも含めない。
配布区分は維持し、Web 先行公開の保存データに関する注意は日英で引き続き表示する。以下の旧表示の記述に優先する。

### 2026-12-31 に追加した 5 本

オーナーが指定した次の 5 本を `web-beta` として登録。各行のリンクは Web 版で開く。
公式一覧とストアの掲載本数は変えない。Falling Blocks と Marble Weaveも引き続き非公開。

| No. | タイトル | 遊び方 | 仕様 |
| --- | --- | --- | --- |
| 83 | [Mini Golf](https://pixapps.ai/simple-games/play/?game=mini-golf) | 18 ホール × 3 コース、練習、今日の 1 ホール。タップで狙い、「打つ」を長押しして好きな強さで離す | [ミニゴルフ](MINI_GOLF_RULES.md) |
| 84 | [Shisen-Sho](https://pixapps.ai/simple-games/play/?game=shisen-sho) | 100 面と日替わり。ヒントと取り消しが使える | [四川省・二角取り](SHISEN_SHO_RULES.md) |
| 85 | [Go 9×9](https://pixapps.ai/simple-games/play/?game=go-9x9) | 交点を 2 回選んで着手。連続パス後に死に石を確認し面積法で集計 | [囲碁・九路盤](GO_9X9_RULES.md) |
| 86 | [Shogi](https://pixapps.ai/simple-games/play/?game=shogi) | 平手の CPU 戦。成り・持ち駒・千日手と入玉に対応 | [将棋](SHOGI_RULES.md) |
| 87 | [Hanafuda Koi-Koi](https://pixapps.ai/simple-games/play/?game=koi-koi) | 3、6、12 局の CPU 戦。両者の役と点数を表示し、対局中に取り札と 12 役の条件・配点を確認できる | [花札・こいこい](KOI_KOI_RULES.md) |

5 本とも日本語名とタグで探せる。将棋と囲碁では終局直後に対局を振り返れる。
同日の追加判断で、Android 内部テストと TestFlight に限りこの 5 本を開く。
`internal-release.json` が内部版を指定し、`app/internalGames.ts` が対象 ID を限定する。
Web 版の先行公開表示と正式収録本数は変えない。四川省を除く 4 本の対戦はアプリ専用。
通常のアプリ向けビルドでは、引き続き先行公開タイトルを表示しない。
公開は `pixapps-landing` の `WEB_BETA_GAME_IDS` と同じ 5 本を、対象のソースのコミットを指定して同期する。
正式収録の判断には、公開後の安定稼働と滞在時間の確認が必要。花札のアプリ収録を検討する場合は
[模擬ギャンブルに関する方針](PRODUCT_PRINCIPLES.md#ios-で出さないタイトル)も確認する。

### これまでの経緯

**2026-11-03 — 大富豪・七並べ・ババ抜き(No. 74〜76)をWeb先行公開へ追加。** オーナーが3本を指定し、既存と同等のUXと本番公開まで依頼。正式65本・Web先行公開9本・収録見送り2本の計76エントリ。各ゲームは4人CPU戦、途中再開、14言語、説明・統計・結果画面を持つ。配信検証の記録は [実装記録](plans/2026-11-03-classic-cards-74-76.md)。

**2026-11-03 — Marble Weave(No. 72、カラーライン)は収録見送り。** オーナーがゲーム性を評価して導入見送り・削除を指示したため、先行公開から取り下げる。既存の取り下げと同じ `in-development` で全入口を閉じ、予告や再公開予定は表示しない。保存の所有情報は保持する。この取り下げ時点では正式65本・Web先行公開6本・収録見送り2本。

**2026-11-03 — 追加の3本(No. 71〜73)を先行公開の対象に追加。** Chain Territory(連鎖陣取りCPU対戦)、
Marble Weave(同色の玉を並べる)、River Cargo(川渡り)。オーナーが3候補を承認し、Web公開まで依頼。
正式65本、Webベータ7本、実装中1本の計73本。
検証・配信記録は [実装記録](plans/2026-11-03-three-games-71-73.md)。

**2026-11-03 — 新作3本(No. 68〜70)を先行公開の対象に追加。** Ridge Cannons(砲撃CPU対戦)、
Fleet Search(艦隊探索CPU対戦)、Frost Route(氷床の経路パズル)。製品オーナーが3ジャンルを選択し、
Web公開まで依頼した。共通ホーム、Quick Rules、統計、結果シェア、途中保存、14言語を備える。
既存65本の正式収録・Club House・nativeの公開対象は変えない。現在のregistryは正式65本、
Webベータ4本、実装中1本の計70本。配信完了は `plans/2026-11-03-three-games-68-70.md` に記録する。

**2026-11-03 — Backgammon(No. 67)を先行公開の対象にした。** registry は `channel: 'web-beta'`(製品オーナーの判断
「web-beta にする」。実装は 2026-11-02、`docs/plans/2026-11-02-backgammon.md`)。landing の `WEB_BETA_GAME_IDS` への
同期 PR と Publish ワークフローはこれから(人の作業)で、配信開始日はその記録に書く。先行公開の対象は 1 本、
正式収録は 65 本、実装中は 1 本(Falling Blocks)。

No. 62〜66 (Invaders / Falling Blocks / Paddle Rally / Hanoi Towers / Maze Escape) を2026-10-23に追加。
Falling Blocks は 2026-10-29 に先行公開から取り下げた(製品オーナーの判断、権利上の理由 — `FALLING_BLOCKS_RULES.md` 冒頭)。

**2026-10-29 — 先行公開の 20 本すべてを正式収録した(v1.7.0)。** 製品オーナーの指示:「Web版のベータのゲームも
十分検証取れました。ベータを外して、次バージョンでリリースしましょう。1.7.0です。」 registry から 20 本の
`channel: 'web-beta'` を外し、先行公開の対象は 0 本、正式収録は 65 本、実装中(`'in-development'`)は
Falling Blocks の 1 本になった。対象は Unblock Puzzle / Snake / Loop Puzzle / Bridges / Peg Solitaire /
Gem Swap / Pipe Link / Bounce Up / Echo Pads / Overtake / Make the Target / Tangram / Light Grid / Color Flood /
Three Peaks / Knight’s Tour / Invaders / Paddle Rally / Hanoi Towers / Maze Escape。記録として正確に残す:

- **基準 1(直近 2 週間の安定稼働)は満たしていない。** Web 版での配信開始は 42〜46 が 2026-10-19、Make the Target /
  Tangram / Overtake が 2026-10-22、Gem Swap / Pipe Link / Bounce Up / Echo Pads と 57〜66 の 8 本が 2026-10-23
  (pixapps-landing #207・#208)で、2026-10-29 時点の経過は 10 / 7 / 6 日。製品オーナーが明示的に免除した。
  基準そのものは変えない(次の新作には今までどおりかかる)。
- **基準 2(滞在時間の確認)を人間が行った記録は無い。** 収録の根拠は上の判断。
- **保存への帰結**: この収録でスキーマは凍結された。各ゲームの `games/<id>/storage/releasedRecords.test.ts` が、
  公開中の Web ビルド(pixapps-landing `dcb9a887` — このリポジトリの `1fb236b` のビルド)で実際に遊んで
  保存された payload のリテラルを、今の読み込み経路へ通す。以後の変更は移行だけで行う
  ([RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) §0 と 2026-10-29 の節)。
- 各ルール文書が正式収録の前に求めていた確認(9 本の題の商標・両ストアの検索、Overtake と Tangram の Phase 0
  ほか)は未了のまま収録した。一覧は RELEASE_CHECKLIST.md の 2026-10-29 の節。
- アプリでの動作は、Android 17 エミュレータ(debug APK)で 20 本を cold start して最初の画面と盤面の表示を確かめた
  だけ(RELEASE_CHECKLIST.md の 2026-10-29 の節)。実機(Android / iPhone)・iOS・低スペック端末・終局までのプレイ・
  アーケード 5 本のネイティブ WebView での操作感は確認していない。
- landing の `LANDING_GAME_IDS` とカードへの移動は landing の PR で行う(下の「landing 側のガード」)。それまで
  landing の門は 20 本を `WEB_BETA_GAME_IDS` として扱い続けるが、次の同期のビルドでは BETA バッジと注意文は出ない
  (registry に `channel` が無いため)。

以下は先行公開の当時の記録である(「アプリには出ない」などは当時の状態)。

当時は Web先行公開25本と正式収録41本、合計66本。今回の実装と本番配信の証跡は
[追加と公開の記録](plans/2026-10-23-five-games-62-66.md)に残す。

**No. 57〜61 — Light Grid / Color Flood / Three Peaks / Nim / Knight’s Tour**
は2026-10-23に実装し、`web-beta`として登録した（本体[#257](https://github.com/yosuke1024/simple-games/pull/257)、
ヒント・盤面・駒の意匠見直し[#258](https://github.com/yosuke1024/simple-games/pull/258)）。
この5本を含めると先行公開対象は20本、正式収録41本と合わせて61本になる。
登録だけを本番公開の証拠にはしない。配信物のソースSHA、公開ワークフロー、Cloudflare反映と
本番URLの確認は、配信PR [pixapps-landing #207](https://github.com/yosuke1024/pixapps-landing/pull/207)
の公開記録で追跡する。選定理由とローカル検証は
[実装計画](plans/2026-10-23-five-games-57-61.md)、規則は各ゲームのルール文書が正本。
正式収録とClub Houseには加えず、2週間の安定稼働は実装日ではなく実際のWeb公開日から数える。

**Web 版は新作の先行公開チャンネルである**(2026-08-03 決定)。新しいゲームは
アプリ収録より先に Web 版に入り、実地の反応を見てから正式収録する。ベータなのは
**個々の新作ゲームだけ** — Web 版全体と正式収録済みのゲームはベータではない
(ストア版と同一コードの完成品であり、AdSense の審査もこの品質で受ける)。

- **「先行」であって「限定」ではない。** 先行公開ゲームは正式収録後も Web 版から
  消えない。期間限定はやらない(期間限定イベントは
  [PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md) の禁止パターン)。
  Coming Soon 表示の禁止もそのまま — 遊べないものを予告しない。先行公開はその逆で、
  **遊べるものだけを出す**。
- **無料の先行であって、対価ではない。** 支払い・広告視聴・アカウントで解放される
  先行アクセスを作らない(版をまたぐ絶対原則のまま)。
- 公開文言は目的の形で書く: 「先行公開で反応を見て正式収録を決めます。計測は
  そのためです」。データと引き換えという交換の形にしない
  ([BRAND.md](BRAND.md) の「静かに、正直に」)。

表示:

- 該当ゲームのタイトルカード等に言語非依存の「BETA」バッジを付ける。
- バッジとセーブが消える可能性の説明文は、ゲームの**ホームと Quick Rules の両方**に出す。
  初めて開いたときはホームより先に Quick Rules が開き、その最後のボタンが盤面を始めて
  最初の保存を書くので、ホームだけでは保存より先に告知できない(下の「保存データ」)。
  Quick Rules では見出しの下、全ステップの同じ位置に置く(ステップの配置を動かさない)。
- セーブが消える可能性の説明文は、削除に関わる高リスク文言なので **en / ja のみ**
  ([I18N_POLICY.md](I18N_POLICY.md))。他言語ではバッジのみ出す。
  (かつてここは「アプリへの送客ブロックと同じ扱い」と書いていた。送客のほうは
  2026-08-30 に 14 言語へ出す形になり、**もう同じ扱いではない** — 下の
  「アプリへの送客」を参照。あちらは文面から価格・購入・広告を落とせたので門を
  通す形にできたが、こちらの「セーブが消える」は落としようがない。)

保存データ(互換契約の唯一の例外):

- **ベータ中のゲームに限り**、スキーマ変更によるセーブのリセットを許容する。
  ただし黙って消さない — 上記の説明文で先に告知した上で。既収録ゲームの
  「移行する・再解釈しない」契約には一切触れない。
- **正式収録 = スキーマ凍結点。** そこから通常の互換契約(移行のみ・**保存スキーマの
  永続化ラウンドトリップテスト**の作成)が始まる。`game/compatibility.test.ts`(盤面/
  配札/ウェーブの golden テスト)は生成の決定性を守るものであり、これだけでは
  保存データの生存を検証できない — 要件は
  [RELEASE_CHECKLIST.md §0](RELEASE_CHECKLIST.md) が定める。Web のベータセーブも
  凍結点からは契約データであり、以後は移行する。下の基準 1 により、凍結される
  スキーマは直近 2 週間実地で生き延びたものになる。
- `storageKeys` は先行公開の時点で registry に登録する(「Reset Local Data」が
  Web でも嘘をつかないため)。

正式収録の基準(2026-08-03 決定。満たしても自動では収録しない — アプリ収録は
リリース作業であり、明示的な人間の判断で行う):

1. **直近 2 週間の安定稼働。** スキーマ変更(セーブを消す変更)・既知のクラッシュ・
   進行不能なしで 2 週間。壊す変更を入れたら時計は巻き戻る。
2. **計測で滞在時間が十分であること。** シェル層イベント(どのゲームを開いた /
   閉じたか+滞在時間)で確認する。しきい値の数字は決め打ちしない — 判断は人間が
   行い、既収録ゲームの滞在時間を参照点にする。この確認のために「計測」節の範囲を
   広げない(盤面・プレイ内容は送らない)。

実装状況(2026-10-19): **仕組みは実装済み。先行公開の新作 5 本 — Unblock Puzzle /
Snake / Loop Puzzle / Bridges / Peg Solitaire(No. 42〜46)— は 2026-10-17 にこのリポジトリに実装し、
2026-10-19 から Web 版で配信している**
(仕様の正は各ルール文書、経緯は
[plans/2026-10-17-unblock-snake-loop-bridges-peg.md](plans/2026-10-17-unblock-snake-loop-bridges-peg.md))。
registry に `channel: 'web-beta'` で登録してあり、アプリには出ない(下の実行時ガード)。
**Web 版で配信中(2026-10-19 から)**: pixapps-landing #201(2026-10-19 14:35 UTC にマージ)で
`a1c6a27`(#234 のマージ)の web ビルドを同期した。ビルドは landing の公開ワークフロー
(Publish Simple Games (web)、network=admax)が本番の ID を入れて作り、同じ PR で landing の
`tests/ui.test.js` の `WEB_BETA_GAME_IDS` に 5 本の id を足した — このテストは一覧に無い id の
チャンクも、チャンクの無い id(「the beta list is stale」)も落とすので、両方がそろって初めて通る
(下の「landing 側のガード」)。#201 では両方を同じ PR に入れた — 52〜56 では一覧を足した
landing の PR(#204、Overtake / Scopa は #205)が先で、チャンクは後の公開ワークフローのコミットで入った
(下の段落)。
テストが増えてワークフローの「Test Simple Games」が旧上限 20 分を超えたため、同じ PR で
ジョブ上限を 45 分にした。本番への反映は Cloudflare Pages の
Git 連携による(このリポジトリからは観測していない)。**正式収録の基準 1(2 週間の安定稼働)の
時計は 2026-10-19 から** — 保存を消す変更を入れたら巻き戻る。基準 2(滞在時間)の判断はその後。
5 本とも Club House には登録しない(registry の `challenge` を持たない)。

**次の新作 5 本 — Chess / Gem Swap / Pipe Link / Bounce Up / Echo Pads(No. 47〜51)— は
このリポジトリに実装した**(2026-10-19 に着手し、2026-10-22 に 5 本とも
遊べる形まで。計画は
[plans/2026-10-19-chess-gem-swap-pipe-link-bounce-up-echo-pads.md](plans/2026-10-19-chess-gem-swap-pipe-link-bounce-up-echo-pads.md)、
仕様の正は各ルール文書)。registry の `channel` は 2026-10-20 から `'in-development'`(下の「main の状態」)で、
**2026-10-22 に 5 本とも `'web-beta'` にした**(製品オーナーの依頼(2026-10-22)は「Web 公開まで」。計画の
判断 4 — Chess を別フェーズ・別 PR にして残り 4 本を Chess で待たせない — は、5 本が同時に仕上がったので
1 つの PR(#253)で満たした)。どれもアプリには出ない(下の実行時ガード)。14 言語のカタログは書いてある(`en` が原文、
`ja` と 12 言語は 2026-10-22 に AI が書き、誰も読んでいない — [I18N_POLICY.md](I18N_POLICY.md))。
**Web 版で配信中(2026-10-23 から — JST、UTC では 2026-10-22 17:33)**: pixapps-landing #206(2026-10-22
16:13 UTC にマージ、landing main `13e385a`)で landing の `tests/ui.test.js` の一覧の 5 本を
`IN_DEVELOPMENT_GAME_IDS` から `WEB_BETA_GAME_IDS` へ移し(いまは `WEB_BETA_GAME_IDS` 15 本 — 42〜46・
47〜51・52〜56 — と `IN_DEVELOPMENT_GAME_IDS` 0 本)、このリポジトリの #253 のマージ(2026-10-22 16:55 UTC、
main `7b95a94`)の後、製品オーナーの承認(2026-10-22)を得て landing の公開ワークフロー(Publish Simple
Games (web)、run 39818257752、ref: main、network=admax)が `7b95a94` の web ビルドを作って landing main に
`0415eb18` としてコミットした(2026-10-23 02:33 JST — UTC では 2026-10-22 17:33)。ジョブは 37 分 48 秒で、
うち「Test Simple Games」が 37 分 11 秒(上限 45 分)。同期後の「Check the synced build」(`npm run test:ui`)も
通った。`play/assets` の `game-*.js` は 56 本で、5 本のチャンクがすべて入っている。本番への反映は
Cloudflare Pages の Git 連携による(このリポジトリからは観測していない)。それまでの配信物(下の
「main の状態」の終わりに挙げた `693ac9f`・`960ed6f6` まで)に入っていた 5 本のチャンクは `'in-development'` のときのビルドのもので、どの扉からも
開けなかった。実機では 5 本とも何も確かめていない
(各ルール文書の検証の節)。題の商標・両ストアの検索は 5 本とも正式収録の前に行う — Bounce Up は、同名作が
ある題でよいかを [BOUNCE_UP_RULES.md](BOUNCE_UP_RULES.md) 冒頭と §12 が Web での公開の前に製品オーナーに求め、
2026-10-22 に「このまま出す」と判断された。5 本とも Club House には登録しない。正式収録の基準(上の 1・2)は変えず、
**基準 1 の時計は 2026-10-23 から**(JST、UTC では 2026-10-22 17:33 の同期から。保存を消す変更を入れたら
巻き戻る。基準 2 の判断はその後)。

**main の状態(2026-10-20)**: Phase 1 の接続点は #239 で 5 本とも main に入った(計画では Chess を
別に置くつもりだったが、オーナーがまとめてマージした — 計画の「フェーズ(判断 4)」の 2026-10-20 の
追記)。その時点の 5 本は `channel: 'web-beta'` の遊べないスキャフォールドで、同日オーナーが main を
公開する Publish Simple Games (web)(pixapps-landing run 39344906628、ref: main)を実行したところ、
そのチャンク(`play/assets/game-<id>-*.js`)が landing の `tests/ui.test.js` の `WEB_BETA_GAME_IDS` の門
(下の「landing 側のガード」)に当たって止まった — 門が無ければ、遊べない BETA のタイルが 5 枚出ていた。
**対処(2026-10-20)**: registry の `channel` に第 3 の値 **`'in-development'`**(どのビルドにも出さない)を
足し、5 本をそれにした。`app/gameChannel.ts` のガードは、アプリがベータに閉じるのと同じ扉を Web 版にも
閉じる。チャンクは「実装上の約束」(1 ビルド・分岐なし)どおり出るので、landing の門には同じ 5 本を
`IN_DEVELOPMENT_GAME_IDS`(チャンクはあるがカードも BETA も無い)として足した。「遊べるものだけを出す」は
保たれる — 公開物に入るのは到達できないコードだけで、ネイティブ版がベータのコードを運ぶのと同じ形。
採らなかった案: id を `WEB_BETA_GAME_IDS` に足して通す(遊べないものを BETA として出す)、チャンクを
配信物から除く(ビルドの分岐を増やす)。下の `9238415`(2026-10-22 — landing main `693ac9f`)の同期と、
その後の `9855421`(#251 のマージ — Club House のメンバー一覧の別画面と Member 画面)の同期(公開ワークフロー
run 39801435757、2026-10-22 15:04〜15:37 UTC、landing main `960ed6f6`。その前の 15:01 UTC の run 39800839546 は
失敗した)のビルドにも 47〜51 のチャンクは入っていたが、そのビルドでは `'in-development'` なのでどの扉からも
到達しなかった。この文書が知る最後の同期は `7b95a94`(#253 のマージ — landing main `0415eb18`、2026-10-22
17:33 UTC = 2026-10-23 02:33 JST)で、5 本はそこで初めて `'web-beta'` のビルドとして届いた(上の 47〜51 の段落)。

**さらに次の 5 本 — Overtake / Make the Target / Nested Tic-Tac-Toe / Scopa / Tangram(No. 52〜56)— は
このリポジトリに実装した**(2026-10-20 に着手し、2026-10-21 に 5 本とも遊べる形まで。計画は
[plans/2026-10-20-overtake-make-the-target-nested-tic-tac-toe-scopa-tangram.md](plans/2026-10-20-overtake-make-the-target-nested-tic-tac-toe-scopa-tangram.md)、
仕様の正は各ルール文書)。registry の `channel` はいま 5 本とも **`'web-beta'`**。Make the Target /
Nested Tic-Tac-Toe / Tangram の 3 本は 2026-10-21 から(遊べるようになる変更で `'in-development'` から
変えた)。**Overtake と Scopa の 2 本は 2026-10-22 に `'web-beta'` にした** — 製品オーナーの指示
(2026-10-22):「Overtake, Scopa は Web に出したいです。計画が間違ってる。このタイミングで、実機の確認は
できない。」それまでは各ルール文書が切り替えを止めていた(Overtake は Phase 0 の結果を
[OVERTAKE_RULES.md](OVERTAKE_RULES.md) §3 に記録するまで、Scopa は §4.2 の製品オーナーの判断と §14 の
出典の確認・商標と両ストアの検索まで)。Overtake は §3 が記録の前に上げるときの形として定めていたとおり、
操作の既定の定数 `DRAG_MAPPING` を `'B'`(横ドラッグ + ▼ 長押し)にして出す。モード A(2 軸 1 本指)の
コードと試験は、のちの試行のために定数の裏に残す(§3・§18)。Phase 0 は未実施のまま。Scopa は、
バックグラウンドからの復帰時に CPU の拍を 450ms から張り直す今の読み方を暫定の挙動として出す — 読み方は
確認待ちのまま(製品オーナーは 2 つの読み方のどちらも選んでいない。§4.2)。規則の出典の確認と商標・
両ストアの検索も未確認のままで、[SCOPA_RULES.md](SCOPA_RULES.md) §14 では「公開の前に」から
「正式収録の前に(できるだけ早く)」へ移した。題は Scopa(暫定)。
どちらもアプリには出ない(下の実行時ガード)。14 言語のカタログは書いてある
(`en` が原文、`ja` と 12 言語は 2026-10-21 に AI が書き、誰も読んでいない —
[I18N_POLICY.md](I18N_POLICY.md))。**Web 版で配信中(Make the Target / Nested Tic-Tac-Toe / Tangram の
3 本、2026-10-22 から)**: pixapps-landing #204(2026-10-21 17:04 UTC にマージ、landing main `3339b00`)で
landing の `tests/ui.test.js` の `WEB_BETA_GAME_IDS` に 3 本の id を、`IN_DEVELOPMENT_GAME_IDS` に
Overtake と Scopa の id を足し、続けて製品オーナーの指示で landing の公開ワークフロー(Publish Simple
Games (web)、run 39640771411、ref: main、network=admax)が `11a3036`(#246 のマージ)の web ビルドを
作って landing main に `af9dedc` としてコミットした(2026-10-22 02:38 JST — UTC では 2026-10-21 17:38)。
「Test Simple Games」は 30 分 38 秒(上限 45 分)、同期後の「Check the synced build」(`npm run test:ui`)も
通った。`play/assets` の `game-*.js` は 56 本で、5 本のチャンクがすべて入っている。landing の一覧は
この同期の時点で `WEB_BETA_GAME_IDS` が 8 本(42〜46 と、この 3 本)、`IN_DEVELOPMENT_GAME_IDS` が
7 本(Chess / Gem Swap / Pipe Link / Bounce Up / Echo Pads / Overtake / Scopa)。Overtake と Scopa を
`'web-beta'` にしたので、pixapps-landing #205(2026-10-22 02:07 UTC にマージ、landing main `77e6e23`)で
2 本を `IN_DEVELOPMENT_GAME_IDS` から `WEB_BETA_GAME_IDS` へ移した — その時点で `WEB_BETA_GAME_IDS` は
10 本(42〜46・52〜56)、`IN_DEVELOPMENT_GAME_IDS` は 5 本(47〜51)になった(下の「landing 側のガード」。pixapps-landing #206 で 47〜51 も移した時点では15本と0本 — 上の47〜51の段落。No.57〜61の追加は冒頭の#207を参照)。
**Web 版で配信中(Overtake / Scopa の 2 本、2026-10-22 から)**: そのビルド(`11a3036`)では 2 本は
チャンクが入っているだけで、`'in-development'` のためどの扉からも開けなかった。2026-10-22 に `'web-beta'`
にした(上)後、#205 のマージに続けて製品オーナーの指示(「Publish を起動して」)で landing の公開
ワークフロー(Publish Simple Games (web)、run 39709681126、ref: main、network=admax)が `3ed2b16`
(#247 のマージ)の web ビルドを作って landing main に `6204b78` としてコミットした(2026-10-22 11:32 JST
— UTC でも 2026-10-22 02:32)。「Test Simple Games」は 23 分 35 秒、同期後の「Check the synced build」
(`npm run test:ui`)も通った。`play/assets` の `game-*.js` は 56 本。これで 52〜56 の 5 本とも Web 版で
配信中になり、先行公開の配信は 10 本(42〜46 は 2026-10-19 から、52〜56 は 2026-10-22 から)。本番への反映は Cloudflare Pages の
Git 連携による(このリポジトリからは観測していない)。その後 main に入った Overtake の青いライバル・砂・三角コーン
(#249、`29f8417`、2026-10-22)は、製品オーナーの指示(「Publish を起動して」)で公開ワークフロー(Publish Simple
Games (web)、run 39737551690、ref: main、network=admax)が `9238415`(#248 のマージ)の web ビルドを作って
landing main に `693ac9f` としてコミットしたことで届いた(2026-10-22 16:25 JST — UTC でも 2026-10-22 07:25。
ジョブは約 25 分。本番への反映は同じく、このリポジトリからは観測していない)。続く 47〜51 の配信(`7b95a94` の
web ビルド、landing main `0415eb18`、2026-10-23 02:33 JST — UTC では 2026-10-22 17:33。上の 47〜51 の段落)で、
先行公開の配信は 15 本になった(42〜46 は 2026-10-19 から、52〜56 は 2026-10-22 から、47〜51 は 2026-10-23 から)。
Overtake と Tangram の実機での試作(Phase 0)は
まだ行っておらず、両者の操作の既定は暫定である(各ルール文書の操作の節。Overtake の Phase 0 は製品
オーナーが当面見送った(2026-10-22)ので、記録の前に上げるときの形のモード B で出す。Tangram はそれが
通らなければ Three Peaks に差し替える)。5 本とも Club House には登録しない。正式収録の
基準(上の 1・2)は変えず、**52〜56 の 5 本とも基準 1 の時計は 2026-10-22 から**(Make the Target /
Nested Tic-Tac-Toe / Tangram は UTC では 2026-10-21 17:38 の同期から、Overtake と Scopa は 2026-10-22 02:32 UTC
の同期から。保存を消す変更を入れたら巻き戻る。基準 2 の判断はその後)。

それ以前の先行公開は、2026-10-02 に 11 本すべてを正式収録して空になった — Crown Grid /
Number Path / Shape Regions(issue #194、計画は
[plans/2026-09-26-crown-grid-number-path-shape-regions.md](plans/2026-09-26-crown-grid-number-path-shape-regions.md))、
Yacht / Mancala / Dominoes / Hit & Blow / Dots and Boxes(issue #197、計画は
[plans/2026-09-27-yacht-mancala-dominoes-hit-and-blow-dots-and-boxes.md](plans/2026-09-27-yacht-mancala-dominoes-hit-and-blow-dots-and-boxes.md))、
Binary Balance / Sudoku 6×6 / Box Regions(issue #210、計画は
[plans/2026-09-29-linkedin-practice-set.md](plans/2026-09-29-linkedin-practice-set.md)。
Crown Grid / Number Path と合わせて 5 種類の練習セット — 下の「専用ベータ入口」)。
registry から 11 本の `channel: 'web-beta'` を外し、アプリのホーム・検索・お気に入り・
ショートカットはその 11 本を含む正式収録の全ゲームを出す。上の新作はこの仕組みを
そのまま使う(以下の宣言・ガード・表示の説明は、その仕組みの記述)。

**2026-10-02 の昇格は、上の基準を満たさずに行った。**記録として正確に残す。

- **基準 1(直近 2 週間の安定稼働)は満たしていない。** 公開日は Crown Grid / Number Path /
  Shape Regions が 2026-09-26、Yacht / Mancala / Dominoes / Hit & Blow / Dots and Boxes が
  2026-09-27、Binary Balance / Sudoku 6×6 / Box Regions が 2026-09-29 で、2026-10-02 時点の
  経過は 6 日 / 5 日 / 2 日。この間には保存の形や読み込みに触れる変更も入っている
  (Yacht の CPU 対戦化 `a558401`、2026-09-27。日付の過ぎた中断デイリーを読み込みで
  捨てる変更 `8a3a967`、2026-10-02 — 全ゲーム共通で、デイリーを持つ先行公開 6 本を
  含む。なお Binary Balance の記号の変更 `8c6f9ab`、2026-09-30 は名前と見た目だけで、
  保存される文字は '0' / '1' のままなので、ここには数えない)。基準 1 の定義に
  照らせば時計は巻き戻っている。
- **基準 2(滞在時間の確認)を人間が行った記録は無い。**
- 2026-10-02、**製品オーナーが 2 週間を待たずに 11 本すべてを収録すると明示的に決めた。**
  収録の根拠はこの判断であり、基準を満たしたことではない。基準そのものは変えない
  (次の新作には今までどおりかかる。[PUZZLE_PRACTICE_SET.md](PUZZLE_PRACTICE_SET.md) §6 も
  基準を緩めない)。
- **保存への帰結**: この収録でスキーマは凍結された。基準 1 が見るはずだった「2 週間
  生き延びた」という裏づけは無いので、代わりに各ゲームの
  `games/<id>/storage/releasedRecords.test.ts` が、公開済みの Web 版から採取した保存
  payload のリテラルを実際の読み込み経路へ通す。以後の変更は移行だけで行い、このテストの
  期待値を通すために書き換えない([RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) §0)。
- アプリでの実機動作(ネイティブ WebView・低スペック端末)は、この 11 本について
  まだ確認していない([RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) §1〜§5)。

- 宣言は registry のエントリ(`GameDefinition.channel: 'web-beta'`)、出し分けは
  `app/gameChannel.ts` の**実行時ガード**(`Capacitor.isNativePlatform()`)。第 3 の値
  `'in-development'`(2026-10-20 から)は「どのビルドにも出さない」— スキャフォールドの段階の
  宣言で(`scripts/new-game.mjs --channel in-development` が生成する)、ガードは下に挙げる扉を
  Web 版にも閉じる。遊べるようになる変更で `'web-beta'` にする(2026-10-22 に 47〜51 を切り替えたので、
  いまこの値のエントリは無い)。
  「実装上の約束」どおりビルドは分岐させず、native バンドルにもコードは入る
  (公開ソースで元々見える)。一般配布アプリではコレクションホームの棚と節・検索・
  お気に入りピッカー・お気に入り棚と最近の行(レコードに id が残っていても)・
  `?game=` の住所(ショートカットと同じパーサ)・lazy root・Club のチャレンジの Play
  (`findAvailableGame`)のどこからも到達しない。
  `storageKeys`(Reset Local Data)と `loadStorageSchemas`(Backup & Restore)は
  両ビルドで有効のまま — ブラウザで作ったバックアップをアプリに復元しても
  ベータの保存を失わない。
- **iOS アプリだけが出さないタイトル**(2026-11-11、iOS 1.8.5 から。
  [PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「iOS で出さないタイトル」): 宣言は `channel` とは別の
  任意のフィールド `unavailableOn: 'ios'`(いまは Texas Hold'em / Blackjack)。`channel` の値に
  しないのは、`channel` の値はアプリ全体(Android を含む)で扉を閉じてしまうためで、「`channel` を
  持たない = 正式収録」という読み方(テストと landing の同期)はそのまま保つ。同じ `app/gameChannel.ts` のガードが、iOS アプリ(`app/iosWithheldGames.ts` の
  `isIosApp()` — `Capacitor.isNativePlatform()` かつ `Capacitor.getPlatform() === 'ios'`)でだけ扉を
  閉じる。Android アプリと Web 版は出す(iPhone の Safari では `getPlatform()` が `'web'` なので Web 版の
  扱い)。閉じる扉は、コレクションホームの棚と節(節の本数も)・検索・設定のお気に入りピッカー・
  お気に入り棚と最近の行(Android から復元したレコードに id が残っていても)・iOS の Quick Actions
  (お気に入りから作る)・`?game=` とショートカットの住所・共有リンク(Universal Link の
  `https://pixapps.ai/simple-games/share/<id>/` とカスタムスキームの
  `com.pixapps.simplegames://share/<id>` — どちらもコレクションを開く。`app/nativeGameLink.ts`)・
  lazy root・Club のチャレンジの Play・Nearby の「対戦サポートゲーム」の一覧・Nearby の探索と参加
  (Android の host が開いた卓は一覧に出ず、参加できない — `nearby/discovery.ts` の `gameForLabel`)・
  Nearby の集まりの履歴(保存は残し、表示だけ外す)、遠隔対戦の招待(未実装 — issue #280。招待の
  gameId を同じ `app/iosWithheldGames.ts` に問い、2 本の招待は開かず、着席もしない。理由は表示しない)、
  そしてシェルがゲームを開く 1 点
  (`App.tsx` の `enterGame` は、扉がガードに問い忘れても開かず、最近にも記録しない)。Nearby の層は
  registry を import できないので `app/iosWithheldGames.ts` の一覧に直接問い、registry の印との一致は
  `gameChannel.test.ts` が固定する。`channel` と同じく、コードはバンドルに入ったまま、`storageKeys` と
  `loadStorageSchemas` は登録したまま(Android のバックアップを iPhone に復元しても 2 本の保存を
  失わない)。
- 表示は `ui/components/WebBetaNotice.tsx`: タイトルカードの `BETA` バッジ
  (アクセシブルネームに含める — 「Crown Grid BETA」)と、各ゲームのホームと
  Quick Rules のバッジ + 説明文。説明文は en / ja だけで、他 12 言語はバッジのみ。
  `web-beta` のタイトルの `ui/screens/HomeScreen.tsx` と `ui/screens/TutorialScreen.tsx`
  の**両方**が自分の id の `<WebBetaNotice>` を持つことは
  `src/test/webBetaNoticeWiring.test.ts` が強制する(上の「保存データ」の先の告知 —
  初回はホームより先に Quick Rules が開く)。`scripts/new-game.mjs --channel web-beta` は
  ホームと Quick Rules の両方の分を生成時に置く(`--channel in-development` も同じ — 描くのは
  `'web-beta'` になってから)。
- 先行公開中のタイトルは、ストア掲載文(`apps/simple-games/store/listing.md`)と
  landing のガイド(`ui/landing.ts` の `PUBLISHED_GAME_IDS`)には正式収録まで出さない。
  正式収録したタイトルはストア掲載文に載せる。ガイドはページが書けてから足す —
  2026-10-02 に収録した 11 本はガイドがまだ無く、「詳しく見る」を出さない。
- landing 側のガード: `pixapps-landing` の `tests/ui.test.js`
  (`testSimpleGamesLandingCollection`)は同期後の `play/assets/game-<id>-*.js` を
  `LANDING_GAME_IDS` と突き合わせ、一覧に無いチャンクがあれば落ちる。先行公開の
  ゲームはカードを出さないので、同期する PR では **`LANDING_GAME_IDS` に足すのでは
  なく**、ベータ id の許容(チャンクはあるがカードは無い)をそのテストに設ける。
  正式収録でカードを載せるときに、許容から `LANDING_GAME_IDS` へ移す。
  実装中(`channel: 'in-development'`、2026-10-20 から)のタイトルも同じく、チャンクはあるが
  カードは無い — 同テストの `IN_DEVELOPMENT_GAME_IDS` に置く。遊べるようになって `'web-beta'` に
  するとき `WEB_BETA_GAME_IDS` へ移す。どの一覧にも無いチャンクがあれば落ち、一覧に
  あってチャンクの無い id があっても落ちる(両側から挟む)ので、テストは一覧とチャンクが
  両方そろって初めて通る。42〜46(#201)は一覧の変更を同期の PR に入れたが、52〜56 と 47〜51 は
  一覧を先立つ landing の PR(#204、Overtake / Scopa は #205、47〜51 は #206)で変え、同期は公開ワークフローの
  コミット(`af9dedc`、Overtake / Scopa は `6204b78`、47〜51 は `0415eb18`)で入った。どちらの形でもよい。
- 正式収録の手順は [RELEASE_CHECKLIST.md §0](RELEASE_CHECKLIST.md): 上の基準 1・2 を
  満たしたら、registry の `channel` を外す(バッジと説明文はそれで消える)、
  永続化ラウンドトリップテストを作る、README / ストア掲載文 / landing に載せる。

### 専用ベータ入口(練習セット)

**2026-10-02 に 5 本とも正式収録した。**このページは残るが、各カードは「ベータ」ではなく
正式収録として出る(カードの `data-channel` と BETA 表示は landing PR で外す)。以下は
チャンネルに載っているタイトルを案内するときの規則として残す。

**公開済みの Web ベータは、専用のベータ紹介入口で案内してよい**(2026-09-29 決定、
issue #210)。上の「ストア掲載文と landing のガイドには正式収録まで出さない」は、
**通常 LP の正式収録一覧・ガイド・ストア掲載への昇格**の話であり、それとは別に、
「これはベータである」と明示した専用ページから、遊べる状態のベータへ直接送ることは
できる。先行公開はもともと「遊べるものだけを出す」チャンネルで、そこへ人を案内する
ことと、正式収録のゲートを迂回することは別である。

最初の入口は **5 種類のパズル練習セット**([PUZZLE_PRACTICE_SET.md](PUZZLE_PRACTICE_SET.md)):
`pixapps-landing` の静的ページ `https://pixapps.ai/simple-games/practice/`(テーマ
**More puzzles, at your own pace.**)。

- **カードは 5 枚**(Crown Grid / Number Path / Binary Balance / Sudoku 6×6 / Box Regions)。
  各カードは独自タイトル、比較対象(Queens / Zip / Tango / Mini Sudoku / Patches)との
  対応の一文、短いルール、プレイ CTA。CTA は既存の `?game=<id>` 契約でそのゲームの
  ホームを開く(上の「URL(ゲーム別の入口)」。variant も追加パラメータも無い)。
- **各ゲームの実際のチャンネルに従って表示する。**`web-beta` のゲームには BETA と、
  保存データが更新で消えることがある注意(en / ja)を出す。5 本すべてがベータの間は
  5 枚すべてに付いた。正式収録でチャンネルを外したら、そのカードの BETA も外す
  ([RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) §0)。5 本は 2026-10-02 に外した。
- **未実装カード・Coming Soon は出さない。**「5 種類が揃った」という公開文面は、5 本すべてが
  実際に配信されてから。
- **5 本分のチャンクを先読みしない。**ページは静的 HTML で、ゲームのコードはカードを
  押してから `play/` が 1 本ぶんだけ読む。
- **非提携表示**を置く([BRAND.md](BRAND.md)「自社タイトルと比較対象の名前」の英文)。OG の
  タイトル・説明・画像も独自ブランドで、第三者の公式ゲーム一覧と誤認させない。
- 通常 LP(`/simple-games/`)の正式収録カード・ガイド・ストア文面には、正式収録まで
  載せない(上のとおり)。専用ページから通常 LP と PixApps への導線は補助的に置く。
  新作が未収録のアプリに「この 5 本が遊べる」と誘導しない。
- landing 側のガード: `tests/ui.test.js` の `WEB_BETA_GAME_IDS` に 3 本を足した(チャンクは
  あるがカードは無い、はそのまま。2026-10-02 の収録で 11 本とも `LANDING_GAME_IDS` へ移す)。practice ページの 5 つの `?game=<id>` が実際に配信
  されているチャンク(`play/assets/game-<id>-*.js`)と一致することを同じテストが見る。
- 計測は「計測」節の範囲のまま(`page_view` と `game_open` / `game_close`)。投稿からの
  流入は URL の UTM で区別する。

## サイトクローム(グローバルヘッダー)

Web 版の位置づけ「PixApps への入口」(上の役割分担表)を実装するもの。
pixapps.ai の全ページが載せている共通ヘッダー(`/global-header.js` +
`/global-header.css`。landing リポジトリの持ち物)を、Web 版でも出す
(2026-08-04 決定。計画は [plans/2026-08-04-web-site-chrome.md](plans/2026-08-04-web-site-chrome.md))。

**出す画面 / 出さない画面 —— 判断軸は「スクロールする画面か、固定ビューポートの
盤面か」。**

- **出す**: コレクションホーム / 設定 / 全ゲームのホーム。
- **出さない**: 盤面(プレイ中)・リザルト・ゲームのロード画面。
- 盤面に 64px のヘッダーを足すと、下端のアンカー退避(116px + safe area)と
  合わせて**盤面そのものが縮む**。ホーム系はスクロール面なので、同じ 64px の
  コストが「スクロールが少し深くなる」に変わる — 普通の Web ページと同じ代償で、
  こちらは許容する。この軸だと設定 / About は自動的に「出す」側、リザルト
  (盤面上のダイアログ)は自動的に「出さない」側に落ちる。

**配置はインフロー(スクロールで流れて消える)。** landing の `position: fixed`
常時 64px 専有は SPA では採らない。専有コストが実質ゼロになり、遊び始めたら
視界から消えるほうがこの製品の「静けさ」に合うため。実装は landing の CSS を
SPA 側で中和する(`.sg-web-chrome` スコープで `position: relative`、
`html body` の詳細度で `padding-top: 64px !important` を打ち消す)。

2026-12-18。幅768px以下はヘッダーを48pxに収め、メニューのタップ領域も
48px四方にする。開いたメニュー内に「閉じる」を置き、リンクは下端の退避余白を
除いた領域でスクロールする。メニューを開いたまま履歴を移動したときも、
画面を離れるときに元のトグルで閉じて、スクロール制限とフォーカス制限を解除する。
ヘッダーが操作中に届いたら、その高さだけ表示位置を補正する。検索結果が
少ないときも、押しているボタンや入力欄を動かさず、上へ戻ればヘッダーを
表示できる。Web の起動時だけ最初のポインター操作を受け取り、指を離す前の
タップも対象にする。初期表示や読み込み失敗時は補正しない。

**ヘッダー DOM は 1 つをページ寿命で保持し、画面ごとに移し替える。**
ヘッダーのスクリプトは初期化時にリスナーを多数張るため、画面遷移のたびに
作り直すとリスナーが積み上がる。`WebChromeSlot` はマウント時にヘッダー要素を
自分の中へ取り込み、アンマウント時に body へ戻す(スクリプトは 1 回しか
実行しない)。スロット自身はリスナー・タイマー・RAF を持たない
([GAME_LIFECYCLE.md](GAME_LIFECYCLE.md))。

**言語。** ヘッダー文言はサイトの持ち物で **ja / en のみ**。アプリの 14 ロケールとは
独立しており、それ以外の言語の画面には英語のヘッダーが載る(割り切り)。
サイトのスクリプトがページの言語を上書きするので、メニューとヘッダーにだけ
その言語を指定し、文書にはアプリが現在使っている言語を戻す。
アプリが解決したロケールから**単一ロケール構成**を組み立てて渡すので、
ヘッダーの言語スイッチャーは構造的に出ない(アプリの言語設定と二重に
なることを防ぐ)。**この機能で i18n キーは 1 つも増やさない** —— 増やすと
14 言語ぶんの翻訳と高リスクキーの門が発生するため([I18N_POLICY.md](I18N_POLICY.md))。

**オフラインと失敗。** オフライン時はスクリプトも CSS も読み込まず、リトライも
しない(次のページロードで再試行 — [OFFLINE_POLICY.md](OFFLINE_POLICY.md) と同じ)。
読み込み失敗・実行失敗はすべて静かに握りつぶす。**ヘッダーが出ないだけで、
ゲームは一切影響を受けない。** インフロー配置なので、出ないときに空隙も残らない
(広告枠と違って場所を予約しない)。
**「出ない」を部分失敗でも守る**: ヘッダーを画面へ渡すのは、スクリプトが構築を
終え、**かつ**サイト側の CSS が読み終わった時だけ。こちら側の CSS は位置決めしか
持たない(見た目はサイト側の CSS が持つ)ので、スクリプトだけで渡すと、CSS の
取得失敗が「ヘッダーなし」ではなく**素のままのナビゲーションの塊**として出てしまう。

**ヘッダーの開いた面は、ヘッダーと一緒に画面を去る。** モバイルのドロワーは
`<body>` 直下に作られるためヘッダーを退避させても付いてこず、CSS でも隠せない。
開いたまま残ればサイトクロームを出さないはずの盤面を覆うので、退避時にドロワーと
ドロップダウンを閉じる。

**native には不在。** `--mode web` のビルド時ゲートに置き、native 成果物への
不在は `check-dist-ads-separation.sh` が広告・計測と同列に検査する。

**ヘッダーのクリックは play では計測されない。** landing の `trackClick` は
`window.PixAppsAnalytics`(`/analytics.js` が定義する)があるときだけ動き、
`/simple-games/play/` では `/analytics.js` を読み込まない(landing
`docs/current/analytics-spec.md`「Ownership」— GA4 の初期化はこちらのビルドが持つ)。
(かつてここは「`window.gtag` があるときだけ動くので `navigation_click` として送る」と
書いていたが、`global-header.js` の実装は `window.gtag` ではなく `PixAppsAnalytics` を見る。)

## 保存

- Capacitor Preferences の web 実装 = `localStorage`(`pixapps.ai` オリジン)。
  スキーマとマイグレーションはネイティブ版と同一コードが担当する。
- **端末間・アプリとの同期はしない。** アカウントがないため技術的にできない、
  ではなく、作らないという選択(`docs/PRODUCT_PRINCIPLES.md`)。
- ブラウザのサイトデータ削除で消える。これは Web の仕様であり、静かに長く遊ぶなら
  アプリを勧める理由のひとつ。**ただし、消える前に自分で退避できる** —— 設定画面の
  `Backup & Restore` はアプリと同じ形式のファイルを扱い、Web では書き出しが
  ブラウザのダウンロード、取り込みが `<input type="file">` になる(issue #160、
  docs/architecture/backup.md)。
- **バックアップは「同期しない」の例外ではない。** ファイルを運ぶのは利用者であり、
  Web ↔ アプリ ↔ 別端末の往復も、利用者がファイルを渡したときだけ成立する。
  保存スキーマが共通である範囲(= 全ゲームとシェルの `sg.settings` /
  `sg.favorites` / `sg.recent`)はそのまま行き来し、`sg.iap`(platform-owned な
  entitlement)や `sg.review`(このインストールでの導線の間隔)のように
  端末・インストール単位でしか意味を持たない状態は最初からファイルに入っていない。

## Web 版に存在しないもの

- **課金 UI**: Play Billing は web で `isBillingSupported` が false のままなので、
  購入・復元ボタンは表示されない(実行時ガード)。
- **AdMob**: `services/ads/banner.ts` は `Capacitor.isNativePlatform()` が false の
  とき何もしない。AdMob SDK はロードすらされない。バナー枠も確保しない。
- **「広告を削除して支援」セクション**: 設定画面から**丸ごと消える**。この版には
  バナーも買い切りも存在せず、説明が事実にならないため。実装は
  `ui/screens/SettingsScreen.tsx`、両プラットフォームの文言差は
  `SettingsScreen.test.tsx` が固定している。
  なお設定画面の「ローカルデータを削除」ボタン自体は Web でも動く。
  `Backup & Restore` 節も Web に存在する(ここに買い切りは無いので、
  「購入はバックアップに含まれない」の 1 行だけがアプリ側にしか出ない)。

  **Web 専用の文言は新造しない。** かつてここは「プライバシー要約 3 項目が
  Web では消える(privacy3 / privacy4 / privacy5 が事実にならないため)」と
  書いていたが、**2026-08-02 にプライバシー要約そのものを廃止した**ので、
  出し分ける対象がもう無い。ポリシーと規約は
  <https://pixapps.ai/simple-games/privacy> と `/terms` へのリンクになり、
  そのページが両版を 1 枚でカバーする(`docs/PRIVACY_POLICY.md` に経緯)。
  AdSense を入れる際に一度は Web 専用キー(`privacyWebAds`)を足したが、
  **同日中に撤回した** — 板挟みの原因は文面が 14 部あることだった。
  Web と native で文言を出し分けたくなったら、まずその文言がアプリの中に
  ある必要があるのかを疑うこと。

  **2026-08-30、この規則に例外を 1 つ作った。** 「アプリへの送客」の
  `webAppPromptTitle` / `webAppPromptBody` は Web にしか出ない 2 キーであり、
  14 言語ぶん存在する。上の疑い方(その文言はアプリの中に必要か)を通した結果が
  「必要ない、Web にしか要らない」だったので、**新造しないという規則そのものを
  ここで曲げている。** 黙って曲げないために書いておく — 通した条件は次の 2 つ:

  1. **文面から契約的な事実を落とした。** `privacyWebAds` が詰んだのは価格・
     広告・プライバシーという、14 言語で誤ると約束の反故になる内容を運んで
     いたからだった。今回の 2 キーはアプリの利点(初回起動から完全オフライン・
     ホーム画面からの起動)だけを言い、価格・購入・広告・同期に触れない。
  2. **それでも残る「完全オフライン」の保証は、門に載せた。** 高リスクキーに
     登録したので、14 部あることの代償はリリース前の逆翻訳で払う
     ([I18N_POLICY.md](I18N_POLICY.md))。`privacyWebAds` のときは
     この門がまだ無く、英語原文のまま置くしかなかった。

  つまり **「Web 専用キーを作るな」ではなく「作るなら、契約的な事実を落とし、
  残る約束を門に載せろ」** が現在の規則である。次に同じ判断をする人は、
  まず上の 1 を満たせるかを見ること — 満たせないなら、答えは以前と同じく
  「そのページは pixapps.ai に置く」である。

- **ホーム画面のタグライン**(`tagline` =「オフラインで遊べる。アカウント不要。
  機能課金なし。」): コレクションホームから**消える**。「オフラインで遊べる」は上記のとおり
  アプリの約束であって Web 版の約束ではなく、初回アクセスのダウンロードを曖昧にする
  表現にあたる。ここでも**書き換えではなくガード**にしている — Web 専用の
  タグラインは 14 言語の新規キーになり、しかも「無料・オフライン・paywall 不在の
  保証」は高リスクキーなので、設定画面と同じ理由(`docs/I18N_POLICY.md`)で
  今は出せない。**ただし「出せない」の中身は 2026-08-30 に変わった** — 上の
  「アプリへの送客」が、まさに高リスクの保証を運ぶ Web 専用キーを門に載せて
  出している。つまり残る障壁はコストであって不可能性ではない(14 言語 × 逆翻訳
  1 往復)。ここを再検討するのは、M3 の PWA で初回以降のオフラインが成立して
  「何を言えば本当か」が決まったときで十分である、というのが現在の判断。実装は `ui/screens/CollectionHomeScreen.tsx`、両プラットフォームの
  差は `CollectionHomeScreen.test.tsx` が固定している。M3 の PWA で初回以降の
  オフラインが成立したら、文言を含めて再検討する。
  (ここは以前コレクション専用の `collectionTagline` =「完全無課金。…」だった。
  広告削除の買い切りがある以上その主張は使えないため廃止し、ゲーム別ホームと同じ
  `tagline` を共有している。docs/BRAND.md「表現ルール」)
- **ストアレビュー導線**: `shouldPromptReview()` がネイティブ限定。評価する対象の
  インストールが存在しないため、質問自体を出さない(`docs/REVIEW_PROMPT_POLICY.md`)。
- **ハードウェアバックキー処理・スプラッシュ**: Capacitor プラグインが no-op。

## アプリへの送客

Web 版には「もっと静かに遊びたい人向けにアプリがある」という案内を置く
(**2026-08-30 実装、issue #85。2026-09-11 に常設化、issue #192**)。広告を
嫌がらせとして使わない — 「広告が嫌なら出ていけ」ではなく「より快適な選択肢が
ある」という案内にする。

**コレクションホームの常設カードである。** かつては「2 局遊んだあとに 1 度だけ」の
earned prompt だったが、Web 版を広告の着地先・主要な入口として使うようになった
時点で、その設計は**アプリ版の存在を最後まで知らせないまま終わる**形になっていた
(着地して 1 本遊んで帰る人がそもそも閾値に届かない)。Web を不便にせずに直せる
問題なので、常設に変えた。**静かさは頻度ではなく形で担保する** — インラインで、
小さく、遮らない。

- **Web 版のみ。** 実行時ガード(`Capacitor.isNativePlatform()`)で、上の
  「実装上の約束」どおり、このカードにビルド時ゲートは追加しない。
  native では表示も、保存も、追加の通信も**一切ない**。
- **初回訪問から、毎回出す。** 0 局でも出る。プレイ回数・訪問回数・入り方
  (`?game=<id>` の直着地かどうか)で出し分けない。**閾値も frequency cap も
  持たない。**
- コレクションホームの**インラインカード**として出す。位置は
  **ヘッダー / ヒーローの直後、「お気に入り」「最近遊んだ」より上**。
  棚は使うほど伸びるので、下に置くと「初めて来た人」ほど深く埋まる — 常設に
  するなら位置は固定でなければ意味がない。
  モーダル・全画面・toast・overlay・interstitial・自動遷移・カウントダウンは
  使わない。ゲームの開始・終了を遮らない。
- **主役はゲームなので Hero 化させない。** mobile でも高さを取らない compact な
  カードにする(見出しと本文の短い数行 + ストアボタン 1 行、周囲より 1 段小さい字、
  沈んだ面)。基準は **320 / 360px の 1 画面目からゲームのグリッドが見えていること**
  で、翻訳が伸びる言語(es / de / fr / id)を含めて成立させる。
  共通ヘッダーと最大高のアンカーが両方ある状態でも確かめる。
- **Close / dismiss を持たない。** 常設なので「閉じた」を覚える状態自体が無い。
  スクロールして通り過ぎることが「いいえ」の全部である。
- **オフラインでは出さない**(`isOnline()`)。ストアリンクが何も開けないため。
  出ないだけで、ゲームは通常どおり遊べる。エラー表示・無効化ボタン・リトライ
  ループ・再接続監視は作らない([OFFLINE_POLICY.md](OFFLINE_POLICY.md)) —
  ホームはゲームから戻るたびに描き直されるので、回線が戻れば次の普通の場面で
  自然に出る。
- ストアリンクは User-Agent で出し分ける: Android → `PLAY_STORE_URL`、
  iPhone / iPad → `APP_STORE_URL`、Desktop・判定不能 → 両方。iPadOS 13+ は
  自分を Macintosh と名乗るので `maxTouchPoints` で見分ける。**判定に使うだけで、
  送信も保存もしない。** URL は `packages/brand` の定数を再利用し、取得のための
  通信は増やさない。ストアリンクを押すまで**追加の通信は 1 件も発生しない**。
- **保存する状態を持たない。** 旧実装の `sg.webAppPrompt`(`gameExits` / `shown`)は
  削除した。既存ブラウザにレコードが残っていても**読まないし書かないし消さない** —
  表示可否に影響しないので、削除のためだけの migration は作らない
  (`STORAGE_KEYS` から外れたので「ローカルデータを削除」の対象でもなくなった。
  何も読まれない値が 1 つ残るだけである)。
- **計測は増やさない。** 表示もクリックもイベントを送らない(「計測」節の範囲は
  ページビューとゲームの開閉のままである)。Meta → Web の集客を始めたことで
  Web → Store の計測価値は上がっているが、それは計測ポリシーの改定であって
  この変更の範囲ではない([GROWTH_MEASUREMENT.md](GROWTH_MEASUREMENT.md))。

文面(`webAppPromptTitle` / `webAppPromptBody`。常設化で変えていない):

```text
A quieter way to play, offline from the first launch.
The app opens from your home screen and keeps your progress on your device.
```

```text
もっと静かに、最初から完全オフラインで。
アプリなら、ホーム画面からすぐ起動でき、進行状況を端末内に保存できます。
```

**書けるのは、アプリに本当に存在する差だけ。** 初回起動から完全オフライン
(上の「オフラインの扱い」)と、ホーム画面からの起動である。書かないもの:
Web 版に機能制限があるような表現、アプリ限定ゲーム・限定機能(存在しない)、
「今すぐ」「見逃す」「残り」等の緊急性、「広告なし」(買い切り前はバナーがある)、
アカウント同期・クラウド保存(どちらの版にも無い)。**常設になったぶん、緊急性の
禁止は前より重い** —— 毎回出るものが急かしてきたら、それは玄関に置いた広告である。

**掲出は 14 言語すべて。** かつてここは「en / ja のみ」と書いていた —— 理由は
価格・購入・削除・プライバシーに関わる文言の機械翻訳を [I18N_POLICY.md](I18N_POLICY.md)
が禁じていることだった。**その理由は、文面から価格と購入と広告を落としたことで
消えている。** 代わりに残る約束は「最初から完全オフライン」であり、これは
I18N_POLICY.md の高リスクキー 5 番(無料・オフライン・paywall 不在の保証)
そのものなので、2 キーを `highRiskKeys.ts` に登録して**リリース前の門の対象に
した**。門の未承認は 168 → 192 件になった(12 言語 × 16 キー)。**増えたぶんは
リリース前に読む。**

実装: `ui/components/WebAppStoreCard.tsx`(何を出すか + Web 限定 / オンライン限定の
判定)、`services/webStoreLinks.ts`(どのストアへ送るか)、
`ui/screens/CollectionHomeScreen.tsx`(どこに置くか)。シェル(`app/App.tsx`)は
**もう関与しない** —— 出す時機を決める役が消えたので、`recordWebGameExit()` /
`shouldShowWebAppPrompt()` / `markWebAppPromptShown()` / `noteWebArrivalOnGame()` と
`appPromptOpen` state ごと削除した。振る舞いは
`app/App.webAppStoreCard.test.tsx` が端から端まで固定する。

## 実装上の約束

- ゲームロジック(`games/*/game/`)は Pure TypeScript のまま。React / DOM /
  Capacitor / 広告 / 課金 / ストレージに依存させない。Web 版のために
  巨大なプラグイン基盤や過剰な抽象化を作らない。
- web と native の違いは**実行時ガード**で表現する。ビルドを不必要に分岐させない
  (公開ソースと配信物が対応していることが、この製品の証明手段そのもの)。
  **Web 広告・計測・サイトクロームの 3 つ**は例外で、いずれも
  `--mode web` のビルド時ゲートに置く。その分離は
  `.github/scripts/check-dist-ads-separation.sh` が**ビルド成果物**で機械検証する
  (native 側に不在・web 側に存在。ビルドが要るので grep だけの
  `check-principles.sh` とは別スクリプトになっており、CI の verify ジョブが呼ぶ)。
  2026-10-25、**native限定のNearby実行コードの除外と、そのアプリ専用案内**を追加の例外とする。
  `ui/components/PlayTogetherButton.tsx` の `import.meta.env.MODE === 'web'` は、
  共通ボタンを無効な案内表示へ変えるだけのビルド時分岐である。ゲームごとの分岐や追加props、
  Webの接続機能は増やさず、Yachtを含む対応13本で同じ部品を使う。接続の可否と起動は引き続き
  シェルが所有し、Web成果物にNearby runtimeが入らないことを確認する。オンライン判定は使わない。
  遠隔対戦(未実装 — issue #280)の実装は `src/nearby/remote/` に置き、この除外をそのまま受け継ぐ —
  Web 成果物とエントリの初期グラフから `src/nearby/` を締め出す既存の検査が、`src/nearby/remote/` も
  前方一致で見る。remote/ を別のチャンクに分け、入口を 1 ファイルの動的 import に限る検査は、
  実装時(#280 の Phase 3)に足す([architecture/nearby-multiplayer.md](architecture/nearby-multiplayer.md)
  冒頭の 2026-11-14 節「機械で示すこと」)。
  **URL ルーティングは例外に加えていない**(上の「URL(ゲーム別の入口)」)。
  外部の SDK もサイト側の資産も持ち込まず、native では 1 行も走らない実行時ガードで
  足りるものを、成果物の分離検査が要る側へ移す理由がないため。Android の
  ホーム画面ショートカット(issue #110)と iOS の Quick Actions(issue #114)も
  同じ理由でビルドゲートではなく実行時ガード側に置く
  (`Capacitor.getPlatform() === 'android'` / `=== 'ios'`)。iOS アプリで出さないタイトル(2026-11-11)も
  同じで、iOS 用の別ビルドを作らず、`app/iosWithheldGames.ts` の `Capacitor.getPlatform() === 'ios'` に
  `app/gameChannel.ts` と Nearby の扉が問って閉じる(上の「先行公開」)。
  **Club House(Public / Private、issue #161)もビルド時ゲートにしない**(2026-09-09 の issue #176、
  2026-09-30 の `simple-games-club#1`)。
  native にも Web にも同じコードが入り、有効化した端末でだけ動く実行時ゲート側である。
  ただしインターネット通信を持つ層なので、実行時ガードだけに頼らず、到達経路で不在を示す —
  `src/club/` へは `src/app/` からの動的 `import()` だけ、チャンクは独立、初期グラフに
  入らない([PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「Club House」の「機械で示すこと」)。
  Club House が Web ビルドを同梱して配るのは**そのデプロイ上**の話で、
  pixapps.ai の「配信構成」(静的配信のみ)は変わらない。そのサーバ上では同じ
  Web ビルドが `/join#invite=<token>` で招待を受け取る(`/join` は利用者のサーバだけが
  持つ住所で、`?game=` の契約は変わらない。[architecture/club.md](architecture/club.md) §7)。
- `index.html` は 1 枚のまま。Web 向けの meta / OGP / canonical はネイティブ側の
  WebView(Android WebView / iOS の WKWebView)が無視するので、分ける理由がない。
  **結果共有のリンクは共有専用LPへ送る**(2026-11-08)。LPはゲーム名・アイコンを
  使う共通テンプレートから静的生成し、ゲーム別のtitle / descriptionを初期HTMLに置く。
  OGP画像は共通で、盤面画像をLPのために増やさない。結果画面の共有画像カードは
  共有シートへ渡すファイルのままで、LPへアップロードしない。
  詳細は [共有リンク](architecture/share-links.md)。
