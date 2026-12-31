# Simple Games — アーキテクチャ

Managed Club House(2026-10-23)の契約・オーナー記録・追加保存項目は
[architecture/managed-clubs.md](architecture/managed-clubs.md)。既存 Club House の
動的 import とゲーム・バックアップからの分離を保ち、契約キーと承認待ちの資格も `sg.club` 内に置く。
Trial は無料の 5 名 × 1 クラブ、Basic は 50 名 × 3 クラブ(Basic は、いまは運用者の付与だけ。
12 か月パスによる購入は承認済みで、売り出すのはサーバー。規則は managed-clubs.md §9)。50 名のオーナー特典は
同じ保存先の期限内キャッシュを `monetization/` が読み、広告削除 IAP と独立に判定する。

この文書は索引である。見出し(`## `)は元の全文と同じ順序・同じ文言で残っており、コードやドキュメントが `docs/ARCHITECTURE.md「見出し」` で参照する先は必ずここに見つかる。長い節は要約だけをここに置き、全文は `architecture/` 配下の同名ファイルへ 2026-09-05 に分割した(各節末尾の全文リンクから読む)。たとえば `ShareAction` の結果画面の共有や `games/*/game/` のレイヤー規則は分割せずに「アプリ内レイヤー」節にそのまま残っている。

## モノレポ

```text
simple-games/
├── apps/
│   └── simple-games/      # 単一アプリ。複数ゲームを収録するゲーム集
├── packages/
│   ├── brand/             # ブランド定数のみ(Pure TS、フレームワーク非依存)
│   ├── eslint-config/     # 共有 ESLint flat config
│   └── typescript-config/ # 共有 tsconfig
├── docs/
└── .github/workflows/
```

- パッケージマネージャ: pnpm workspaces。タスクランナー: Turborepo。
- 依存方向は **apps → packages** のみ。packages から apps への依存、
  共通パッケージ同士の循環依存は禁止。
- PixApps モノレポへの実行時依存はない。このリポジトリ単独で
  clone / install / test / build できる。
- 出荷するアプリは 1 つ(appId `com.pixapps.simplegames` / appName
  `Simple Games: Offline Games`)。収録ゲームはワークスペースパッケージではなく
  **フォルダで分割**する。共通のゲームフレームワークは意図的に作らない。
- 収録ゲームの追加・更新はアプリのリリースとして一体で行う。ただしゲームの追加が
  既存ゲームの挙動・保存データを変えてはならない。共通パッケージの変更で
  アプリを自動リリースしない。

## アプリ内レイヤー(apps/simple-games)

```text
src/
├── app/                    # シェル: ルート App、ルーティング、ゲームレジストリ、起動手順
├── games/                  # 各ゲームは game/ state/ storage/ ui/ で自己完結
│   └── <game-id>/          # 収録ゲームの一覧は app/registry.ts が正。ここには列挙しない
├── nearby/                 # native限定の近隣接続・承認・chat・Yacht・端末内履歴（遅延読込）
│   └── remote/             # 遠隔対戦の WebRTC transport(issue #280、2026-12-01実装・実機未検証)
├── monetization/           # 広告削除 IAP: アダプタ契約 + ローカルキャッシュ
├── services/               # 共有: ads(バナーのみ) / network / sound / haptics
├── state/                  # 共有: SettingsContext
├── storage/                # 共有: kv / repo / SchemaDef 基盤 / 共有スキーマ
├── i18n/                   # 共有: 言語解決 + シェル所有キーの同梱カタログ + ゲームカタログの登録簿
└── ui/                     # 共有: コレクションホーム、設定 / About、共通コンポーネント
```

この配置への再編と収録ゲームの計画は
[plans/2026-07-30-collection-and-sudoku.md](plans/2026-07-30-collection-and-sudoku.md) を参照。
各ゲームのルールは `docs/<GAME>_RULES.md`(ゲームごとに 1 本、コードは `§n` で節を引用する)を
唯一のソースとする。

レイヤー規則:

- Nearby Play は対応ゲームtopの「誰かと遊ぶ」から、シェル所有のcallback経由で開く。
  native の対応28本(iOS アプリは26本 — 下の「ゲームレジストリの契約」の `unavailableOn`)にcallbackを渡す。ゲームからNearbyをimportせず、シェルの
  `app/nearbyGate.ts` からのdynamic importだけで `nearby/` を読み込む。
  コレクションの参加専用入口「近くの対戦相手を探す」は、Club House直下に同程度の控えめなテキスト行で置き、
  ゲーム未選択で同じgateを開く。近隣対戦はClub Houseの内部からは開始しない。
  Club Houseのオンライン対戦は同じP2P表示・controllerを再利用するが、会員認証・共通残高・
  クラブ別レートは `club/online/` が所有する。候補検索は `app/nearbyGate.ts` の
  `searchOnlineListings` から `nearby/remoteGate.ts` を明示的に遅延ロードする。
  募集時の任意通知選択は同gateのlazy `OnlineNotificationChoice`、保持中の対人セッションへの
  通知タップは同gateから `nearby/notifications` を遅延ロードする。いずれもnative限定で、
  通常起動で通知権限やトークンを要求しない。通知のゲーム判定は `nearbyGameIds` と
  `iosWithheldGames` の軽量データだけを使い、通常ゲームのregistryを読み込まない。
  両層で共有する型は副作用のない `ui/clubOnlineBridge.ts`、画面を開くcallbackは
  `ui/onlinePlayBridge.ts` に置き、ClubからNearby実装を直接importしない。例外として
  `nearby/games/<id>` のadapter/Viewが自身の純粋な規則と表示部品を共有できる。
  対象28本の境界は `src/test/importBoundaries.test.ts` と成果物のisolation検査で固定する。
  通常GameContext/storage/Clubへの到達、ゲームからNearbyへの参照は許容しない。
  製品nativeと隔離PoCは別所有・別service識別子とし、製品からPoCへimportしない。
  ゲーム別入口は選択済みゲームを渡し、全体探索は `NearbyBrowser` が候補のgameIdに一致するadapter/Viewだけを
  遅延読み込みする。探索controller/native peerの所有権を保って既存のゲームUIへ引き継ぎ、
  初回の重複ゲーム提案操作を省く。host承認と双方Readyは省かない。
  募集名と個人の表示名は別フィールドで扱う。discovery v2／wire v7では募集名だけを近隣一覧へ公開し、
  個人の表示名は接続後に交換する。一覧・待合・新履歴の見出しは募集名とし、参加者名は別に示す。
  募集の公開範囲を選ぶ2択は無く、近隣の参加はすべてhost承認制(遠隔対戦の招待は例外 — 下)・定員はゲームごとの2席または4席。新しい募集には両端末1.5.4を用いる。
  Nearby専用history v1に任意の `displayName` と各履歴の `roomName` を追加し、既存データも読む。
  次回入力用の表示名はこの端末だけで再利用し、Nearby全削除／ローカルデータ削除の対象に含める。
  個別の履歴削除では再利用用表示名を消さない。通常ゲームの保存・バックアップ・Clubの所有には移さない。

- シェルの `App` は接続を所有する `NearbyRoot` とcontrollerをマウントしたまま保持し、
  ゲームtopへ戻ると `visible=false` で非表示にする。通常ゲーム画面のアンマウントや会話を閉じる
  操作では接続を停止せず、同じ入口から継続中の対戦へ戻す。別の接続を重複開始しない。
  非表示中のNearby画面では入力・キーボード・戻る操作のリスナーやアニメーションを無効化する。
  明示退出／解散で接続を終了し、`NearbyRoot` 自体の最終アンマウントでも停止・資源解放する
  (エラー／reset／アプリ終了時のcleanup)。所有コンポーネントのアンマウント後まで接続を残す契約ではない。
  通常のCPU戦や他ゲームは従来どおりアンマウント時にタイマー・購読を片付ける。
  アプリ切替・一時切断からの継続条件は
  [architecture/nearby-multiplayer.md](architecture/nearby-multiplayer.md) の製品契約に従う。

- 遠隔対戦(2026-11-14 に方針を採用、issue #280。**未実装**)は、Nearby Play のもう 1 つの transport として
  `src/nearby/remote/` に置く。`NearbyPlugin`(`native.ts`)と同じ口を持つ JS の実装で、WebView 標準の
  `RTCPeerConnection` / `RTCDataChannel` だけを使い、native の実装・WebRTC の SDK・第三者の通信 SDK を足さない。
  `Transport` に遠隔の種類を足す。`Session` / `GroupSession` / `Channel` / `Delivery`、各ゲームの adapter と View、
  host 確定・投影・CPU への切り替え、端末内履歴は近隣と共有し、遠隔のためにゲーム側を変えない。
  近隣と違うのは、承認(招待を持つ人は host の承認なしに着席する)、発見(探索一覧は無く、招待と返事の往復)、
  再接続(再接続のリンクと継続鍵の確認)、背景(下の「電池」)である。nearby/ の外から remote/ へ届かないことは
  `src/test/importBoundaries.test.ts` が、WebRTC の語を remote/ の外に書けないことは `check-principles.sh` §1c が見る。
  Web 成果物とエントリの初期グラフから `src/nearby/` を締め出す既存の検査は remote/ も受け継ぐ。remote/ の別チャンク、
  remote/ への入口を 1 ファイルの動的 import に限る規則、Web とエントリの初期グラフに無いことの検査は、
  実装時(#280 の Phase 3)に足す。技術の契約は
  [architecture/nearby-multiplayer.md](architecture/nearby-multiplayer.md) 冒頭の 2026-11-14 節、製品の約束は
  [PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「遠隔対戦」。

- `games/*/game/` は Pure TypeScript。他のどのレイヤーも import しない
  (テスト容易性と移植性のため)。
- `games/A/` から `games/B/` への import は禁止。ゲーム同士は互いを知らない。
- シェルはゲームの内部実装に触らない(ゲームは自身のルートコンポーネントだけを公開する)。
  ゲームレジストリ(`app/registry.ts`)は薄い契約のみ(下記)。
- これらの境界は文書だけの約束ではない: `src/test/importBoundaries.test.ts` が
  実際の import グラフを走査して機械的に禁止する(ESLint の
  no-restricted-imports はエディタ即時フィードバック用の写し)。
- ゲームのライフサイクル(アンマウント時のリソース解放契約)は
  [GAME_LIFECYCLE.md](GAME_LIFECYCLE.md) を正本とする。
- `services/` の失敗はゲーム進行に影響させない(OFFLINE_POLICY.md 参照)。
- ゲーム説明は二層化する: アプリ内はチュートリアル = Quick Rules(最大3ステップ)
  のみ。詳細ルール・FAQ・攻略はゲーム別 Landing Page
  (`LANDING_BASE_URL`(`packages/brand`)+ `/games/<game-id>/<locale>/`)へ分離する。
  チュートリアルの「Learn More / 詳しく見る」がそこへ遷移し、オフライン時は
  静かに何もしない(ゲームを止めない)。Landing Page 本体は別リポジトリで公開済み。
  書かれている言語は `ui/landing.ts` の `PAGE_LOCALES` のみ(それ以外は英語へ
  フォールバック)。存在しない言語を足すと 404 へ誘導することになる。
- 初回の Quick Rules は先頭からいつでも「さっそく遊ぶ」を押せる。最終ページまでは
  ヘッダーに控えめに置き、最後は従来の主ボタンだけにする。ゲームが渡す開始処理は
  同じ `finish`。説明を読み直す場合はヘッダーの閉じる操作に戻り、新しい局は始めない。
  図と文の更新は `aria-live="polite"` で伝える。画面を回せる 7 本の
  `tutorial-card-wide` は低い横画面で図と説明を並べる。
- 初回の説明を終えたときにも中断データを守る。`flags` と盤面の保存は別々なので、
  説明済みの記録だけが読めないことがある。再開できる局があれば、その局を再開する。
  1 枠の全ゲームで実際に記録を欠かせて再入場し、保存内容とプレイ回数を
  `src/test/tutorialResumeWiring.test.tsx` で確かめる。複数枠の選択は各ゲームの規則に従う。
- ゲームのホーム画面のサイトクローム `WebChromeSlot` は `GameHomeHeader` が置く(`ResultAdSlot` と同じ
  向き: ゲーム → `ui/components/`)。シェルは「ゲームの内部のどこがホームか」を
  知らないままでいられる — 知ろうとすると registry がゲーム内部のビューを
  列挙することになる([WEB_VERSION.md](WEB_VERSION.md)「サイトクローム」)。
- **ゲームホームのヘッダーは共有の `GameHomeHeader`**(`ui/components/GameHomeHeader.tsx`、
  2026-09-05)。中身は Web 版のサイトクローム(`WebChromeSlot`)、戻るボタン、その反対側の
  操作群 `GameHomeActions`(お気に入りの星 `FavoriteAction.tsx` issue #109 と、Android
  だけの「ホーム画面に追加」`HomeShortcutAction.tsx` issue #110。対応 Launcher でなければ
  描かない)。向きは `ShareAction` と同じ(ゲーム → `ui/components/`)で、ゲームが渡すのは
  `gameId` と戻る先だけ——どちらの操作がそのプラットフォームに存在するかはシェルの事情。
  30 ゲームが同じ 16 行を持っていた時代は、星も追加ボタンも 30 ファイルの掃討で載せて
  いた(#127・#132)。枠を 1 か所にしたのはそのためで、規則は「シェルの枠とゲームの中身」
  の節。操作群は 1 子要素にまとめてあるので、操作が 1 つでも 2 つでもヘッダーの形
  (2 子要素の space-between)は変わらない。**盤面と結果画面には置かない**: 固定は
  コレクションについての判断であって、勝った直後に求める種類のものではない
  ([PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md))。全ゲームのホームに 1 つずつ
  置かれていること・各タグが自分のゲーム id を名乗っていること・ホーム以外に無いこと・
  星や追加ボタンや操作群を単独で置いていないことは `src/test/homeActionsWiring.test.ts`
  が機械的に見る。
- **結果画面の任意の共有**は共有の `ShareAction`(`ui/components/ShareAction.tsx`,
  issue #86)。向きは `ResultAdSlot` と同じ(ゲーム → `ui/components/`)で、
  ゲームが渡すのは `gameId`・**嘘のない結果種別**(`completed` / `played`)・
  `details`(結果画面が表示しているのと同じ翻訳済みラベルと整形済み値、最大 3 件、
  見出しの数字を先頭に)の 3 つと、任意の `board`(可視のセルのみ)。文面は `services/share/message.ts`(Pure
  TypeScript)、画像カードは `services/share/card.ts`、share sheet と clipboard は
  `services/share/share.ts` が持つ。共有が言えるのは結果画面が言ったことだけ
  (ゲームが同じ文字列を渡す) —— 履歴(自己ベスト・通算成績)は渡さない。
  2026-11-07 に画像を 1200×900 の紙の下地・大きな主記録・補足 2 件・任意の誘いへ改定。
  実盤面はゲーム内の `ui/shareBoard.ts` がその局の可視セルだけへ投影し、共有の
  `services/share/board.ts` が同期で描く。共通側へ session・seed・hidden answer を渡さず、
  他ゲームの状態も読まない。初期対応は 2048 / Minesweeper / Reversi / Connect Four /
  Gomoku / Crown Grid。ゲーム内の色と配置を保つ。
  Minesweeper / Crown Grid はデイリーを渡さず、紹介用の絵へ戻す。
  紹介イラストは `ShareGameArtwork` を `services/gameArtworkImage.ts` の share variant で
  ローカルに画像化する。4 本の専用シーンと、それ以外の `GameArtwork` へのフォールバックで、
  ゲーム本体の import や別の PNG 素材は増やさない。実盤面がある場合は準備を省略する。
  紹介イラストは結果表示中に準備し、アンマウント・ゲーム変更で
  中断する。クリック中には非同期処理を挟まず、準備が間に合わなければ絵なしの
  記録カードを即座に共有する。画像自体が作れなければ従来どおり本文とリンクを渡す。
  クリック時に絵の描画が失敗したとき(WebKit が画像を壊れたもの・canvas を汚すものとみなす等)は、
  同じ同期呼び出しの中で絵を外した記録カードを描き直す(2026-11-07、`services/share/card.ts`)。
  一時 Blob URL は成功・失敗・中断・2 秒のデコード期限で解放し、永続画像キャッシュは持たない。
  ショートカットは引き続き collection variant を使い、棚と同じ図を維持する。
  実盤面と紹介イラストにはそれぞれ翻訳済みの判別ラベルを付ける。
  ゲーム固有の共有フォーマッタを 30 個作らないのは変わらない: 渡す文字列は
  結果画面が既に整形しているものそのままである。
  `completed` を使ってよいのは勝ち・クリアが確定した結果だけで、敗北・引き分け・
  エンドレスの終了はすべて `played`。全ゲーム(registry の全エントリ)に置かれていることと、各タグが
  自分のゲーム id を名乗っていることは `src/test/shareWiring.test.ts` が
  機械的に見る。**共有シートの開き方はネイティブとブラウザで別**(2026-09-04):
  アプリは `@capacitor/share` + `@capacitor/filesystem`(画像はキャッシュへ書いて
  URL を渡す)、ブラウザは Web Share API の `files`。分けたのは好みではなく計測結果で、
  **Android の WebView には `navigator.share` が存在しない**(WebView 148 /
  `https://localhost` で `undefined`)。それまでの Android は共有シートが一度も
  開かず、クリップボードへ落ちていた。プラグインが失敗した場合はブラウザ側の
  梯子(Web Share → clipboard)へそのまま落ちるので、退化はしない。
  **Android / iOS とも文面と URL を自前で 1 つの text にまとめ、`url` を渡さない**。
  画像付きの X 投稿で別項目の URL が失われるのを防ぐため、リンクを独立行に置く
  (`services/share/share.ts` の既存実装に合わせ、2026-11-07 に記述を訂正)。
  共有は報酬・機能解放・再催促を一切生まない
  ([PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「初期リリースで実装しないもの」)。
- Analytics / Remote Config / トラッキングのサービスは**アプリの成果物に
  存在しない**(初期リリースで削除済み)。Web 版のページ解析は実装済みで、
  ソースには居るが `--mode web` 限定であり、native 成果物には不在
  ([WEB_VERSION.md](WEB_VERSION.md)「計測」、運用は
  [GROWTH_MEASUREMENT.md](GROWTH_MEASUREMENT.md))。**証明はもう
  「公開コードに追跡コードが無いこと」ではなく、成果物にそれが無いことを
  CI が示すこと**である(`check-dist-ads-separation.sh`)。
- **Club House(Public / Private、issue #161)は `src/club/` 1 か所に置き、Core からは
  `src/app/` の動的 `import()` でしか届かない**(2026-09-09、issue #176。ディレクトリは
  まだ無い)。製品の TypeScript ソースで §1 の語彙の通信 API(`fetch(` など)を書けるのはこのディレクトリだけで(`check-principles.sh` §1 の
  唯一の除外。WebRTC はこの語彙に入らず、別の §1c が見る — 書けるのは遠隔対戦の `src/nearby/remote/` だけで、
  これは Club House の層ではない。`club/` に WebRTC は書けず、remote/ に fetch / WebSocket は書けない)、`club/` の外からの静的 import は `src/test/importBoundaries.test.ts` が
  禁じる。ゲーム・`ui/`・`services/`・`storage/` は `club/` を知らず、`club/` が
  ゲームへ触るのは registry 経由だけ(上の規則どおり)。チャンクは `game-<id>` と同じく
  独立させ、初期グラフに入らないことをサイズ Gate が見る(`club/` が生まれる PR の
  受け入れ条件)。**`backup/` とは切り離す** — 接続情報(member token)はバックアップに
  入れない(`sg.iap` と同じ理由)。境界の中身は
  [PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「Club House」、クライアント側の設計
  (入口・保存・API・挑戦と結果・受け入れ条件)は [architecture/club.md](architecture/club.md)。
  Managed オーナーの広告特典は shell-owned の保存スキーマからローカルで読む。
  `monetization/` から `club/` の静的 import や契約 API 呼び出しを追加せず、
  Club の明示的な操作で確認した資格だけを広告の共通判定へ渡す。

## Nearby Multiplayer の隔離 PoC

この節は製品採用前の検証用アプリの境界を記録する。現在の製品は上のレイヤー規則と
`architecture/nearby-multiplayer.md` の製品契約に従い、PoC の前面限定・保存なしを継承しない。

issue #268 の近隣端末間対戦を Core の任意モードとして検証した、2026-10-25 の PoC 実装は
`apps/simple-games/prototypes/nearby/` の独立した検証用アプリに置く。生成する Capacitor
プロジェクトの app ID は `com.pixapps.nearbypoc`。製品の registry、ホーム、ネイティブ
権限、SDK 依存には加えず、製品ソースから PoC への import を禁止する。PoC のブラウザ
開発画面は検証用であり、Web 版の Nearby 対応や公開導線を意味しない。

依存は PoC → 既存 Yacht の純粋な採点関数・型定義に限り、既存ゲームへ通信ロジックを入れない。
Android の標準 BLE / NSD + TCP、iOS の CoreBluetooth / Bonjour + Network.framework を
小さなネイティブ Plugin に閉じ込める。共通 TypeScript は transport を通して session と
Yacht の操作を扱い、ゲーム host と BLE central / peripheral のロールを分ける。
共有状態を確定する host は 1 台、参加者は 2 人から始める。切断・background で終了し、
保存、復帰、host 移譲、BLE / LAN 間移行、Club 送信は行わない。

当時の製品化条件は明示的な設計・検証であり、既存の
`check-principles.sh` の通信例外を広げるだけでは足りない。通常起動と Web で権限要求・
探索・接続がないこと、明示セッション終了時に全資源を閉じること、既存 lazy-load / size
gate を維持することを門にする。技術の正本と実機検証条件は
[architecture/nearby-multiplayer.md](architecture/nearby-multiplayer.md)。

## CPU 戦の振り返り

Connect Four・五目並べ・リバーシ・チェスの CPU 戦では、結果から `ui/components/MatchReviewAction.tsx`
を開ける。開いたときは終局。前後の 1 手、最初と最後、スライダーで任意の局面へ移動できる。
盤は操作を受け付けず、ゲームの手番・時計・記録に触れない。既存の結果と共有、Club、広告の
コンポーネントをマウントしたまま隠し、閉じる操作、Esc、Android の戻るで元のボタンに戻す。
再戦・退出でその対局の振り返りは終わる。対人戦や対局履歴、評価・推奨手は対象外。

チェスは既存の着手列と復元情報を使い、盤面のコピーから指定局面を得る。他の 3 本は
両側の着手を記録する。Undo は最後の自分の判断から後の手をすべて取り消す。中断中だけ
既存の schemaVersion 1 の保存に任意の `review.cells` を付ける。以前の保存から再開した
場合は `review.start` にその盤面と手番を持ち、記録のある範囲だけ表示する。
`storage/placementReview.ts` が手数とマス番号を検証し、各ゲームのルールで順に置いて
保存盤面と手番に一致することを確認する。欠損や不一致のときは、従来の検証を通った盤面から
再開する。CPU の再探索と Undo 履歴の復元は行わない。新しい保存キーは追加しない。

## 状態と ref

各ゲームの `GameContext.tsx` は状態を `useState` に持ち、render 本体で ref へ写す。**落とし穴は ref が進むのが render のときだけだという点**——同じタスクの中で 2 回ミューテーションが起きると、2 回目は 1 回目が置き換える前の値を読み、1 回目が消える(連続 pointer イベント、1 ハンドラが同じ状態を 2 回書く、の 2 パターンで実際に踏んだ)。規約は、セッション・統計・進捗は各コンテキストにつき 1 か所からしか書かないこと、その 1 か所で **setState より先に ref を進める**ことの 2 つで、`src/test/refLeading.test.ts` が機械的に見る。再生時間の `elapsedRef` / `bookedRef` は state の写しではない独立した ref なので**マウント時の種**が要り、**そのマウントが指しているスロット**(ショートカットが直接入った局か、ホームが最初に指す局)の `elapsedSeconds` を 2 本とも同じ値で積む——片方だけ直すと時計が 0 で上書きされるか統計へ二重計上される(issue #109・#113)。`src/test/playClockSeed.test.ts` が機械的に見る。時計の秒を確定させる同期(`syncActiveGame`)はゲーム自身の退出とバックグラウンドに加えて**アンマウントでも走る**(`useOnUnmount`)——ブラウザの戻ると別ゲームへのショートカットは goHome を通らずに Root を外すからで、二重計上は `bookedRef` が防ぐ([GAME_LIFECYCLE.md](GAME_LIFECYCLE.md)「アンマウントで計上する」、`src/test/unmountBookingWiring.test.ts`)。

→ 全文: [architecture/state-and-refs.md](architecture/state-and-refs.md)

## ゲームレジストリの契約

`app/registry.ts` のエントリは「タイトルカード + そのゲームが持つキー + ゲーム本体のローダー」だけのプラグイン機構ではない薄い契約で、ゲームの追加は keys の import 1 行と配列要素 1 つで済む。ゲーム本体は静的 import せず `codeSplitting` でゲーム単位のチャンクに分かれる——同期参照する import ゼロの葉 `storage/keys.ts` と `challenge/contract.ts` は全ゲーム分を 1 つの `registry-data` に束ね、起動時のファイル数を抑える。ここに import を足すとゲーム全体がホームの初期チャンクへ引き戻される。`storageKeys` は「ローカルデータ削除」とバックアップがゲームのチャンクを読まずに列挙するためのもので、released 済みキーの一覧は `gameKeys.test.ts` のゴールデンとして固定され、**テストを直して通すのは禁止**(プレイヤーのデータに対する削除行為になるため)。`loadStorageSchemas` は**必須**のローダーで、Backup & Restore がそのゲームのレコードを持ち主の `SchemaDef` で検証するための唯一の口 —— 任意にすると、書き出せるのに復元できないゲームが黙って増える(issue #160)。Root が受け取る `GameRootProps` は `onExit` と任意の `entry`(どの扉から入ったか、issue #113)を持つ。Nearby 対応ゲームにはシェル所有の任意の開始／対戦へ戻るcallbackも渡す(nativeの1対1ターン制13本。正確な対象は`app/nearbyGameIds.ts`)。ゲームは接続実装を参照せず、そのcallbackを呼ぶだけとする。通常ゲーム画面の `onExit` やアンマウントをNearbyの明示退出と同一視しない。`SettingsSection` は任意で、ゲーム固有の設定はゲームが所有しシェルは場所だけ貸す。`channel` も任意で、`'web-beta'` なら Web 版だけの先行公開(**いまこの値のエントリは無い** — 2026-10-25 に 4 本、2026-10-29 に残る 20 本をすべて正式収録した(v1.7.0)。以下は当時の記録: 2026-10-17 の計画の 5 本 — Unblock Puzzle / Snake / Loop Puzzle / Bridges / Peg Solitaire、Web 版で 2026-10-19 から公開中 — と、2026-10-20 の計画の 5 本 — Make the Target / Nested Tic-Tac-Toe / Tangram は 2026-10-21 に実装し、Web 版で 2026-10-22 から公開中、Overtake と Scopa は 2026-10-21 に実装し、製品オーナーの指示で 2026-10-22 に切り替え、Web 版で同日(UTC でも 2026-10-22 02:32)から公開中 — と、2026-10-19 の計画の 5 本 — Chess / Gem Swap / Pipe Link / Bounce Up / Echo Pads、2026-10-22 に実装して `'in-development'` から切り替え、Web 版で 2026-10-23(JST、UTC では 2026-10-22 17:33)から公開中 — がこのチャンネルにある。前の 11 本は 2026-10-02 に正式収録した)、`'in-development'`(2026-10-20 から)なら実装中でどのビルドにも出さない(スキャフォールドの段階の値で、遊べるようになる変更で `'web-beta'` にする。2026-10-22 の切り替えで一度空になり、いまは 2026-10-29 に先行公開から取り下げた Falling Blocks の 1 本) —— 出し分けはビルドではなく `app/gameChannel.ts` の実行時ガードで、ホーム・検索・お気に入り・最近・`?game=` の住所・共有リンク・lazy root・Club のチャレンジの Play(`findAvailableGame`)と、シェルがゲームを開く 1 点(`App.tsx` の `enterGame`)がそこに問う([WEB_VERSION.md](WEB_VERSION.md)「先行公開」、issue #194)。`unavailableOn?: 'ios'`(2026-11-11)は `channel` と直交する任意のフィールドで、iOS アプリだけがそのタイトルを出さない(いまは Texas Hold'em / Blackjack。[PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「iOS で出さないタイトル」)。同じガードが iOS アプリでだけ同じ扉(iOS の Quick Actions を含む)を閉じ、Nearby の扉(対応ゲームの一覧・探索と参加・集まりの履歴)は registry を import できないので葉の `app/iosWithheldGames.ts` に問う。`storageKeys` と `loadStorageSchemas` はどちらのフィールドでも登録したまま。

小見出し: 「ゲーム単位の lazy チャンク(issue #26)」

→ 全文: [architecture/registry.md](architecture/registry.md)

## コレクションホーム

収録数が増えても使えることが設計条件(`CollectionHomeScreen.tsx`)。カテゴリは見出しで開閉でき、状態を端末内に記憶する(初回は全開・一括開閉あり)。カテゴリが複数あるときは「カテゴリを開く」を独立した行に常設する。次の行の「すべて開く」「すべて閉じる」は、操作できない側も無効にして残す。一括開閉はカテゴリ索引の表示を変えない。**全ゲームはグリッド**(スマホ 2 列、広い画面で 3〜5 列)で、カテゴリ別セクションに分ける。**説明文はホームに置かない**——Quick Rules と Landing Page が担う。**「最近遊んだ」**(上限 2・0 件なら節ごと非表示・時刻や進捗を持たない)と**「お気に入り」**(留めた順・3 経路とも同じ `sg.favorites` を書く・お気に入りは最近遊んだから落とす)がグリッドの上に乗る。**「ホーム画面ショートカット」**(Android のみ。ショートカットからの起動だけは、中断中の局がちょうど 1 つのときに限りその盤面へ直接入る——判定はシェルではなく各ゲームが自分の保存領域だけを見て行い、`src/test/shortcutResumeWiring.test.ts` が機械的に見る。issue #113)、**「ホーム画面の Quick Actions」**(iOS のみ。お気に入りの先頭 4 本をアプリアイコン長押しのメニューに映す。項目は Android のショートカットと同じ `?game=<id>` の住所を運び、起動経路も同じ 1 本。issue #114)と**ゲーム名とタグの検索**(正式名または日本語表示時のゲーム内見出しへの部分一致と、選択したすべてのタグの共通部分)も同じ画面の機能で、いずれも状態表示ではなく近道であることを繰り返し原則にする。

→ 全文: [architecture/collection-home.md](architecture/collection-home.md)

## ワイド画面のレイアウト

スマホ縦持ち(Compact)を基準に、CSS media query だけで Medium → Large → Wide へ段階的に広げる(端末名や User-Agent では判定しない)。**iOS の出荷バイナリは iPhone 専用**(`TARGETED_DEVICE_FAMILY = 1`)なので、ここで書くワイド段階が実際に効くのは Web 版と大きめの端末幅だけ。共通シェルが持つのは `--game-shell-max` だけで、盤面の寸法や横配置の形は各ゲームの CSS が自分のぶんだけ持つ——汎用レイアウトフレームワークは作らない。リサイズ・回転でゲーム Root を再マウントしない。キーボードは `ui/useGameKeys` を介した入力アダプターに過ぎず、画面に無い機能をキーボード専用にしない。Chromium 88 床(container query / `:has()` / subgrid 不可)はここにも適用する。

→ 全文: [architecture/wide-layout.md](architecture/wide-layout.md)

## タイトルごとのアクセント色

アクセントは `packages/brand` の `titleAccents` に 1 タイトル 1 エントリ(表は全文参照)。シェルはゲームのマウント時にルート要素へ `data-game="<id>"` を付け、`:root[data-game='…']` がアクセントトークンだけを差し替える。コレクションホームは全タイトルを同時に出すため、同じ上書きを `.accent-<id>` としても持ち、要素 1 つとその中だけに効かせる。**値は 1 か所にしか書かない**ので、ホームとゲーム内で色が食い違うことはない。**シリーズの下地(`seriesColors`)は変えない**——ゲーム側は `var(--accent)` を使うだけで、自分がどのタイトルとして塗られるかを知らない。

→ 全文: [architecture/title-accent.md](architecture/title-accent.md)

## CSS の分割

**ゲームの CSS はそのゲームが持つ**——`games/<id>/ui/<id>.css` を同じフォルダの Root が import し、ゲームを増やしても共有スタイルシートは伸びない。`ui/styles.css` に置くのはデザイントークンと共通クロムだけで、`games/A/` の CSS を `games/B/` が読むことはない。ゲームの CSS は色を書かず、共有のカスタムプロパティだけを使う——**例外はゲームの中身そのものが色である場合だけ**(Minesweeper の数字、Water Sort の 9 色、Reversi の盤など)で、クロムは 1 タイトル 1 色・盤面はそのゲームのもの、という線は破っていない。

→ 全文: [architecture/css-split.md](architecture/css-split.md)

## 広告と課金

アプリ広告は `services/ads/` のバナーのみ(Anchored Adaptive Banner)。AdMob 初期化は起動後の fire-and-forget で、UMP 同意はゲーム初期化と切り離し、オフライン時・広告削除が有効なときはリクエストしない。`BannerSlot` は高さ確保方式で、広告が届いても盤の大きさは変わらない(プレイ画面は枠が 64px から 90px へ伸びた分を上の余白で吸収する。[ADS_POLICY.md](ADS_POLICY.md)「バナー広告の仕様」)。**広告側が問うのは「この起動で広告削除が効くか」**(`isAdRemovalActive()`、購入済み・有効な Managed オーナー特典・購入状態が読めなかった起動の fail-closed)であり、「購入したか」(`isAdRemovalPurchased()`)とは別の問いで設定画面だけが問う。`monetization/` は独立した購入資格とオーナー資格をまとめる。IAP の既定実装は「ストア未接続」。オーナー特典は Web 広告にも適用する([ADS_POLICY.md](ADS_POLICY.md))。

**課金の商品は 4 つまで**([PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)): `remove_ads` は `monetization/`。Club House のオーナー向けの 7 日・30 日・年間のパスの購入コードは Club House の層の `src/club/pass/` にあり、Core から静的 import しない。ネイティブ専用のコード(`src/club/pass/native/`: ストアの呼び出し・`activate`・`recover`・購入と「以前の購入を確認」の手順)へは `src/club/pass/loadNative.ts` の `loadPassNative()` の `import()` だけが入口で、club チャンクに入る。Web ビルドではビルド時の `MODE` でその `import()` ごと畳まれる。Web 版は既存クラブへの参加と既存キーの管理をサポートし、無料登録・クラブ新規作成・販売状態の取得を行わない。`.github/scripts/check-dist-ads-separation.sh` が両ビルドの API と商品 ID の有無を検査する。

**盤を画面の高さから決めるゲームへのバナーの知らせ**(2026-10-29、v1.7.0): `BannerSlot` は予約しているあいだ(Web でない・広告削除が効いていない)ルート要素に `data-sg-app-banner` を立て(layout effect なので最初の描画から。マウント数を数えるので画面の切り替えで 2 つが重なっても落ちない)、`ui/styles.css` がそのときだけ `--sg-app-banner-reserve` = 90px + 下の safe area を定義する。90px はスマホのアンカー型アダプティブバナーの最大(Google: 90dp か画面の高さの 15% まで、50dp 以上)で、枠は 64px から広告の高さへ伸びるだけなので、この最悪値に合わせた盤は広告が来ても大きさが変わらない——Web 版の最悪値の予約(`:root[data-sg-web-ads] .screen` の 116px)と同じ考え方。2026-12-18 から `.game-screen .banner-slot` は枠の高さ `--sg-slot-height` と 90px の差を上の余白に取り、枠が伸びたときに操作位置も安定させる。枠の下の safe area は従来どおり別に確保する。高さから盤を決めるときは、上下の safe area とその画面の広告予約を一度だけ引いた `--sg-play-height` を使える。大きさ・配置は [architecture/wide-layout.md](architecture/wide-layout.md)、従来の移動量と当時の例外は [plans/2026-10-29-app-banner-strip-audit.md](plans/2026-10-29-app-banner-strip-audit.md)。

**`BannerSlot` はスクロールする要素の中に置かない**。すべてのゲームで `.game-content` の直後に兄弟要素として 1 つだけ置く。遊ぶ領域が枠の上でスクロールしても枠は動かない。中に置くと枠が中身と一緒にスクロールし、端末に固定されたバナーが操作に重なる。クラブの募集表示や大きな文字で使える高さが減る場合も同じ。横並び用のグリッドにはバナーの行を作らない。`scripts/new-game.mjs` と各タイトルの配置を `src/test/fixedBannerWiring.test.ts` で検査する。

**枠も予約もないプレイ画面**(2026-10-31): 広告を削除したアプリでは `BannerSlot` が何も描かずルートに印を立てず、予約のない Web 版(広告を出さないビルド・オーナー特典・空振りで予約を解放した後)にも 2 つの属性が無い。そこでは画面下端の safe area を空けるものが無い — 枠の `margin-bottom` は枠と一緒に消え、`.game-screen .action-bar` は下の余白を 10px にして下端を枠に任せ、`.screen` は上と左右しか空けない。そのため `ui/styles.css` は、2 つの属性がどちらも無いときだけ `.game-screen` の下に `env(safe-area-inset-bottom)` の余白を置く(`:root:not([data-sg-app-banner]):not([data-sg-web-ads]) .game-screen`。枠のある状態と予約のある状態には効かない — `src/test/styles.test.ts`)。画面の高さから盤を決めるゲームは、この状態の見積もりが下端の safe area を数えていないと、その高さだけ列が溢れる: Brick Breaker・Sky Fighter は前から数えていて、canvas が持っていた同じ高さの下の余白を外した(盤の大きさと位置は変わらない)。Bounce Up・Overtake は数えていなかったので、`--bo-reserve` / `--ot-reserve` をこの状態で下端の safe area にした(枠のある状態は 0、予約のある状態は 116px のまま)。ほかのゲームは、測った 360×640 と 411×914 では盤の上下の空きが 24px を超えていて、盤は大きさを保ったまま上へ寄る(中央の盤は 12px、下寄せは 24px)か、スクロールする領域の見える高さが 24px 縮む(3 ボタンのナビゲーションに当たる 48px でも同じだが、360×640 の Sudoku は盤が 2px 縦につぶれ — 盤の上限は枠のある状態だけにあるため —、Futoshiki・Kakuro は盤の領域がスクロールする。そちらは PR #298 の auto margin で最上段から届く)。この状態でも盤の大きさが残りの高さで決まるもの(Echo Pads・Tangram・Bounce Up・Overtake)は、そのぶん小さくなる。計測は [plans/2026-10-29-app-banner-strip-audit.md](plans/2026-10-29-app-banner-strip-audit.md) の 2026-10-31 の節。

各 `GameScreen` の外枠で `onKeyDownCapture={preventRepeatActivation}` を使う。
Enter や Space を押したままフォーカスが移動しても、次の操作は新たに押すまで確定しない。
矢印キーの連続移動はゲームごとの規則に従う。入力欄と IME の変換は妨げない。
雛形は `scripts/new-game.mjs`、接続の確認は `src/test/gameActivationWiring.test.ts`。

**盤の高さの見積もりは文字 100% の px**(2026-10-31): 盤を画面の高さから決めるゲームが引く上部バーや操作バーの高さ(各ゲームの `--*-chrome` など)は、文字 100% で測った値である。Android の WebView は端末のフォントサイズで文字だけを大きくする(130% で 14 本、200% で盤がバナーの下へ出た — [plans/2026-10-30-android-os-text-size.md](plans/2026-10-30-android-os-text-size.md))ので、アプリは `MainActivity` で文字の倍率を 100% までに止めてこの前提を守る([PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「Android の文字の倍率」、[architecture/platforms.md](architecture/platforms.md))。上限を上げるまでは、新しいゲームも文字 100% で測ればよい。iOS の WKWebView は px の文字を大きくしない(端末では未確認)。Web 版はブラウザの文字の設定に従い、測っていない。

→ 全文: [architecture/ads-and-billing.md](architecture/ads-and-billing.md)

## ストレージキーの規約

共有レコードは `sg.` 接頭辞、ゲーム固有レコードはゲームごとの 2 文字接頭辞(表は全文参照)。**`loadRecord` は throw しない**——壊れた JSON もストア自体の失敗もスキーマ既定値に倒す。**起動時の読み出しは独立して守り、並行して始める。iOS のクイックアクションへの反映はお気に入りの読み込み後に行う**(`app/boot.ts`。1 つの `try` を共有すると無関係なレコード 1 件の失敗が残り全部を巻き添えにする)。**`repo.ts` はキーごとに操作を直列化する**——書き込みは全レイヤーで fire-and-forget なので、順序を保証しないと「ローカルデータ削除」の最中に飛んでいた保存が後から着地してレコードが復活しうる(バックアップの復元も同じキューに載る。`loadRaw` / `saveRaw`)。中断スロットを 2 つ持つゲームでは、どちらのモードかを決めるのはキーであってレコード内の `mode` ではない。

→ 全文: [architecture/storage-keys.md](architecture/storage-keys.md)

## バックアップと復元

アカウント・クラウドセーブ・バックエンドを持たない以上、機種変更で進行が全部消える摩擦は**ユーザーが自分で運べる 1 ファイル**で引き受ける(issue #160、実装は `src/backup/`)。ファイルは `formatVersion` / `createdAt` / `appVersion` / `platform` / `data`(ストレージキー → パース済み JSON)の JSON で、**`appVersion` と `platform` は参考情報にすぎず復元可否を決めない** —— Android ↔ iOS ↔ Web を同じファイルで往復できることが目的である。運ぶ対象はレジストリの `storageKeys` とシェルの `sg.settings` / `sg.favorites` / `sg.recent` / `sg.categoryDisclosure`。**`sg.iap` は絶対に入れない**(ファイルはコピーできるので、入れた時点で「コピーできる買い切り」になる。docs/ADS_POLICY.md)。**レコードの検証はバックアップ層ではなく各レコードの `SchemaDef` が行い**、到達経路は必須フィールド `GameDefinition.loadStorageSchemas` —— 入れ忘れがコンパイルエラーになる。復元は `readBackup`(何も書かない・全件検証)と `applyBackup`(検証済みのものしか受け取れない)に分かれ、snapshot → 書き込み → **読み直して照合** → 不一致なら rollback。ファイルに無いキーは消す(**merge は作らない**)。未知キーと新しい `formatVersion` は黙って捨てず拒否する。Export / Restore に通信は無い。

→ 全文: [architecture/backup.md](architecture/backup.md)

## i18n

カタログは全言語をアプリに同梱する(オフライン要件)。**キーの置き場所はキーの所有者で分かれる**——複数レイヤーやシェルだけが使うキーは `src/i18n/locales/*.ts`、1 本のゲームだけが使うキーはそのゲームの `src/games/<id>/i18n/*.ts` に移してゲームのチャンクへ同梱する。ゲーム側の解決は型とランタイムの二重の仕組み(`declare module` で `GameMessages` へマージしつつ `registerGameMessages` を呼ぶ)で、配線は `gameI18nWiring.test.ts` が静的に強制する。解決順は「シェルのそのロケール → シェルの英語 → ロード済みゲームのカタログ → キー自身」。地域バリアントは `matchLocale` で親言語へ落ちるが、書記体系で割れる言語(zh-TW/HK/Hant と zh/CN/SG、pt-PT → pt-br)は専用テーブルで先に解決する。

→ 全文: [architecture/i18n.md](architecture/i18n.md)

## 電池(低消費電力)

- 通常のゲームに定期ポーリング・バックグラウンド処理・常時接続を持たない。
  Nearby は本人が開始した集まりの間だけ接続を保ち、ゲームtopへ戻るだけでは切らない。一時中断では保持し、前面で同じ相手に
  再接続する。退出・解散で終了する。AndroidのconnectedDeviceサービスとiOSのBluetooth背景モードを
  この用途に限って許容する。プロセス終了後の復元は未対応。
  遠隔対戦(2026-11-14 に方針を採用、未実装)は前面で遊ぶ前提で、背景では OS がアプリを止め、接続は切れるものとして扱う(未計測)。
  遠隔のために foreground service・状態通知・背景モードを足さない(上の connectedDevice サービスと
  Bluetooth 背景モードは近隣の BLE / LAN のためのもの)。アプリ層の周期的な生存確認も足さない
  (WebRTC の下層は接続中に ICE の consent と SCTP の heartbeat を送る)。
- オフライン時は広告取得をリトライしない。
- 画面外のゲームはアンマウントする(描画しない)。**アンマウントされたゲームは
  タイマー・RAF・リスナー・音声を一切残さない** — 契約とテストは
  [GAME_LIFECYCLE.md](GAME_LIFECYCLE.md)。
  Nearby接続・継続状態は、シェルが `NearbyRoot` をマウントしたまま非表示にして保持する。
  `NearbyRoot` 自体の最終アンマウントでは接続も解放する。通常ゲームの描画処理を残す例外ではない。
- 保存はイベント駆動(可視性変化 / pause / 状態遷移時)。
- プレイ時計は ref 加算のみで、再レンダリングを起こさない。

## Web / Android / iOS

Vite で静的 Web アプリとしてビルドし、Capacitor で Android / iOS アプリ化する(SSR 不要のため Next.js は使用しない)。**プラットフォーム差分はシェルと専用アダプタに閉じ込める**: 広告 ID・ストアの可用性判定・ホーム画面ショートカット(Android の Pinned Shortcut と iOS の Quick Actions は同じ `services/homeShortcut/` に住む)、iOS アプリで出さないタイトルの扉(`app/gameChannel.ts` と葉の `app/iosWithheldGames.ts`、2026-11-11 — 上の「ゲームレジストリの契約」)、およびnative限定のNearby接続開始とBLE/LAN接続(遠隔対戦の WebRTC 接続も Android / iOS アプリだけで、Web には置かない。2026-11-14 に方針を採用、未実装 — [architecture/nearby-multiplayer.md](architecture/nearby-multiplayer.md) 冒頭の 2026-11-14 節)。プラットフォーム選択をゲーム・保存・i18n のコードへ持ち込まない。Nearbyの開始可否はシェルが決め、ゲームには既存のcallbackと進行中の状態を渡す。Webの対応13本では共通の `ui/components/PlayTogetherButton.tsx` が `import.meta.env.MODE === 'web'` で無効なボタンとアプリ専用の説明を表示する。Yachtも同じ部品を使い、ゲームごとの分岐や追加propsは持たない。この表示だけのビルド時分岐は [WEB_VERSION.md](WEB_VERSION.md)「実装上の約束」の限定した例外である。ネットワーク状態は使わず、オフラインでも説明を表示し、WebにNearbyの実行コードや開始callbackを追加しない。

**ハードウェア戻るボタン**は表示中の画面だけが受け取る。ゲーム内では
各ゲームの `GameContext` が `ui/useHardwareBackExit` を 1 回だけ呼ぶ。
確認中ならキャンセルし、次の操作はそのゲームの規則に従う。通常はゲーム画面から
ゲーム内ホーム、そこからコレクションへ戻る。一部のアクションゲームはプレイ中の
最初の 1 回で一時停止する。画面が変わっても最新の処理だけを呼び、登録解除を待つ間の
古いリスナーは操作を受け付けない。読み込み・失敗の画面、設定、Club House でも
同じフックを使う。コレクションではレビューの質問、タイルシート、検索の順に閉じてから
アプリを最小化する。レビューの質問はシェルがコレクションの上に描くが、持ち主を 2 つにはできないので、シェルは「閉じ方」だけをコレクションへ渡す——渡さないと Back が質問を残したままアプリを最小化する(issue #173、[REVIEW_PROMPT_POLICY.md](REVIEW_PROMPT_POLICY.md))。Capacitor の `backButton` は登録された全リスナーに届くので、2 つ目の持ち主は「閉じた画面の下でアプリが最小化する」事故になる。ゲーム側の配線(native ガード付きで 1 回だけ登録し、ホームでは `exitToCollection`)は `src/test/gameBackButtonWiring.test.ts` が、シェル側の受け渡しは `src/app/App.load.test.tsx` が固定する(issue #120)。初回チュートリアル(Quick Rules)から Back で抜けたときは `completeTutorial()` を呼んで「見た」扱いにする——呼ばないと `tutorialCompleted` が偽のまま残り、閉じるボタンは完了後にしか出ないので、そのゲームは開くたびにチュートリアルから始まる。「初回体験の原則」(`PRODUCT_PRINCIPLES.md`)が求めるのは 3 ステップ以内で説明してすぐ始めることであり、毎回出すことではない。全ゲームの挙動は `src/test/tutorialBackWiring.test.tsx` が固定する(issue #142)。`android:enableOnBackInvokedCallback="false"` は削除しない——targetSdk 36 の予測型戻るが既定で有効になると `@capacitor/app` の `backButton` イベントが一切発火しなくなる実機バグを回避するためで、外すとハードウェア戻るがアプリ全体で無反応になる。

→ 全文: [architecture/platforms.md](architecture/platforms.md)

## Club House(Public / Private)

2026-12-01: 以下の記録機能に加え、nativeのClub Houseをオンライン対戦の起点にする。
共通残高・任意リワード・クラブ別の対人レート・foreground募集の正本は
[Club Houseオンライン対戦](architecture/club-online-play.md)。記録の自動送信はオンライン加入と
別の明示選択にする。下記の「ゲームやモードをまたぐ順位なし」は従来の記録タブについての規則で、
対人レートは各クラブ内で対応ゲームをまたぐ。実装・内部配布・一般公開の状態は区別する。

Core の外にある任意の層(#176 の境界、#161 の設計、`simple-games-club#1` の Public 化。サーバは 2 実装が契約を通し、クライアントは 2026-10-02 に入った)。デプロイは 2 つ — PixApps が運用する **Public**(誰でも参加)と、利用者が建てる **Private**(招待制)。**ゲーム体験は同じもの**で、差は持ち主・入り方・宣伝枠・LP への露出だけ。「同じ」とは API 契約のことで、実装は 2 つあってよい(Public は Cloudflare、Private は Node + SQLite)。Core が受け取る変更は 3 つの入口だけ — 設定 > Advanced の行 1 つ、参加済みの端末に限るホームの入口 1 つと対応ゲームの結果画面の状態 1 行(結果は参加中に自動で送られ、ボタンは無い。2026-10-02)、未参加の端末のホームの静かな `Play together` 1 行 — で、どれも数字・バッジ・通信を持たず、**Public ができても増えない**。コードは `src/club/` 1 か所、到達経路は `src/app/clubGate.ts` の動的 `import()` だけ、チャンクは `club` として独立。接続は shell-owned の `sg.club`(2026-10-24以降は明示的なバックアップに鍵を含める。詳細は[バックアップの契約](architecture/backup.md))。送るのは結果画面が表示した事実だけ。**Challenge になるのは、全員同じ盤面のデイリーだけ**(2026-10-02 に 21 本、2026-11-15 に 27 本。club.md 判断 57。日付から seed を導くので世界中で同じ 1 盤面になり、`Today` に並ぶ。1 人 1 回、最初に完了した結果が数える。Minesweeper と Number Recall のデイリーは同じ盤面でないのでランキングへ)で、それ以外の局は**ゲーム × モードの表**に各メンバーの自己ベスト 1 行として入る(ランキング。盤面は揃わなくてよい)。挑戦や表をまたいで積み上げる順位は無い。対応ゲームはレジストリに `challenge`(import ゼロの葉 — params の検査・`paramsKey`・並べる軸と向き)を宣言する。ゲームは挑戦を受け取らない — `Today` の `Play` はゲームを普通の入口で開き、シェルは Club の挑戦へ戻る印だけを覚える(結果の送り先は結果画面が決める)(spike の club モードと 4 つ目の中断スロットは 2026-10-02、出荷前に取り除いた。club.md §16-3)。

→ 全文: [architecture/club.md](architecture/club.md)、段取り: [plans/2026-09-30-public-club-house.md](plans/2026-09-30-public-club-house.md)

## 静的 Web 版

**`https://pixapps.ai/simple-games/play/` で実装・公開済み。** 詳細・広告・計測・保存の版差分は [WEB_VERSION.md](WEB_VERSION.md) を正本とし、ここには変わらないレイヤー上の前提だけを残す。`games/*/game/` が Pure TypeScript で ESLint が依存ゼロを機械的に禁止していることが、Web 版を静的構成のまま出せる根拠。**住所はクエリパラメータ 1 本**(`?game=<game-id>`)で、`Capacitor.isNativePlatform()` のガードで native では動かない。ホスティングは Cloudflare Pages で、GitHub Pages でも配信できる**純静的構成**を維持する(Functions / Workers / D1 / 認証 / サーバー側生成は使わない)。**未実装(今後)**: 再訪時のオフライン動作(PWA / Service Worker)。

→ 全文: [architecture/static-web.md](architecture/static-web.md)

## シェルの枠とゲームの中身

「共通のゲームフレームワークは作らない」は変わらない。変わったのは、その規則が
**枠**まで禁じているわけではないと 2026-09-05 に線を引いたことである。

- **枠はシェルが持つ。** コレクションの都合で全ゲームに同じ形で存在するもの
  ——ホームのヘッダー(`GameHomeHeader`)、広告枠(`BannerSlot` / `ResultAdSlot`)、
  共有ボタン(`ShareAction`)、記録の読み込み(`ui/useLoadedRecords.ts`)——は
  `ui/` の 1 か所にあり、ゲームはそれを置いて自分の id を名乗るだけ。
- **中身はゲームが持つ。** ヒーロー(グリフ・タイトル・タグライン)、モードのボタン、
  盤面、結果画面の事実、統計の形。ここは同じ形にしない。2026-09 時点で 30 本のうち 11 本のヒーローが
  独自の描き方をしているのは意図で、タイトルごとの個性はここにある
  (「タイトルごとのアクセント色」)。
- **枠へ引き上げてよい条件は 3 つ。** (1) 全ゲームで id を除いて byte 単位で同一である
  ことを実測した(ハッシュで数える。「だいたい同じ」は不可)。(2) 引き上げた後の DOM が
  1 文字も変わらない(見た目・フォーカス順・既存テストが揺れない)。(3) children で
  合成する。設定オブジェクトや分岐 prop は取らない——例外が欲しいゲームは枠の後ろに
  自分で並べる。props が増え始めたら、それはフレームワークになりかけている合図。
- 実測の記録(2026-09-05): ホームのヘッダー 30/30 同一 → `GameHomeHeader`。ヒーローは
  12 本と 7 本の 2 群に残り 11 本が独自 → ゲームに残す。結果画面の外枠は 6/30 しか
  同一でない → 引き上げない。Root の読み込み effect 30/30 同一(読む記録の一覧だけ
  違う)→ `useLoadedRecords`。
- 2026-12-18。Quick Rules のヘッダーは 81 本が同一、Three Peaks だけが
  同じ真偽条件を `&&` で書いていた。条件式を揃えて 82 本の一致を確認し、
  同じ見出しと閉じるボタンを `TutorialHeader` と子要素に移した。初回の
  開始操作も子要素で置く。Android の戻る操作も 82 本で購読と解放が同じなので
  `useHardwareBackExit` を使い、画面ごとの行き先は各ゲームのままにした。
  適用・検査は `scripts/codemods/2026-12-18-quick-rules.mjs`、
  `scripts/codemods/2026-12-18-game-back.mjs` と `src/test/` の横断テストで行う。
- 2026-12-18。ゲーム別ホームの操作枠は 82 本で共通。元の `div.home-actions` を
  `GameHomeMenu` に移し、統計・レベル・遊び方から戻ったときに押したボタンへ戻す。
  保持するのは開いているゲームのリンク順と表示位置だけで、ゲームを離れたら破棄する。
  ゲーム固有のボタンの数や中身には依存しない。統計では Backgammon のクラス名と
  4 本の見出しの余白を揃え、81 本で同じ `StatsBody` に各ゲームの記録を渡す。
  戻るボタンと見出しは統計 81 本とレベル選択 17 本で共通の `GameSectionHeader` に置く。
  `scripts/codemods/2026-12-18-game-menu.mjs` は置換前の見出しをハッシュで確認する。
  `2026-12-18-level-list.mjs` とともに `src/test/gameMenuWiring.test.ts` で検査する。
- **一時的な案内は盤面や操作の上に重ねない。** ヒントや入力モードの説明を持つ
  17 本は `.game-notice-bar` の中央に `.toast` を置く。盤面と操作バーを空けたまま、
  戻る・再挑戦を使えるようにする。ヒントの印を消す操作で説明も消す。
  表示時間はゲームが持ち、`useTransientTimeout` で管理する。適用は
  `scripts/codemods/2026-12-18-game-notices.mjs`、検査は `src/test/gameNoticeWiring.test.ts`。
  小画面でヒントのマスが見切れる場合は `useBoardReveal` が盤の中だけを動かす。
- **結果は見出しと得点から読めるようにする。** 結果カードのマークアップ、
  押し間違いを防ぐガード、アクションはゲーム側が持つ。中間結果を含めて
  `ui/useResultFocus.ts` に表示状態を渡し、返った ref をダイアログに付ける。
  `data-result-focus` で指定したボタンが最初から見えていればそこへ、
  収まらないときや指定がないときは見出しへ、スクロールせずフォーカスする。
  Escape で閉じる仕様のゲームだけが閉じる処理を渡す。対戦の部屋内に埋め込んだ
  内訳はフォーカスを取らない。配線は `src/test/resultDialogWiring.test.ts` で検査する。
- **モーダルの間、盤面は inert。** 確認ダイアログ(`ConfirmDialog`)と結果オーバーレイが出ている間、
  `.game-content` は `inert` にする——`open` のフラグを inert 式に含める(`inert={finished ||
confirmRestart}`)。背景の `.overlay` はポインタを遮るがフォーカスは遮らず、`useGameKeys` の
  `enabled` も window のキーリスナーを外すだけなので、これが無いと自動フォーカスされた Cancel から
  Shift+Tab → Space で裏の手が進む。実測(2026-09-05): 確認ダイアログを持つ 25 本のうち inert 式に
  そのフラグを含めていたのは 7 本 → `scripts/codemods/2026-09-05-inert-during-confirm-dialog.mjs` で
  揃え、`src/test/modalIsolationWiring.test.ts` が新しいゲームにも同じ配線を要求する(issue #120)。
  Chromium 102 未満の WebView 向けフォールバックは `styles.css` の `.game-content[inert]`
  (`pointer-events: none`)。
- **Escape は Cancel、閉じたらフォーカスは開いた場所へ。** `ConfirmDialog` と `RestartDialog` は
  `ui/useDialogDismiss.ts` を通して、開いている間の Escape を Cancel(`onCancel` / `onClose`)と
  同じに扱い、window の capture 段で受けて先へ流さない——`blocked` の形で付いたままの `useGameKeys`
  (2048 の形)も、arcade 盤面の生の keydown リスナーも、ダイアログを閉じたその Escape には答えない。
  盤面でも Escape を使うゲーム(Bridges の島、Unblock Puzzle のブロック、ソリティアの
  カードの選択解除など)は、ダイアログを閉じたその Escape では選択を残す。
  閉じた後の次の Escape から盤面の操作に戻る。Tab と Shift+Tab は開いている
  ダイアログ内を巡回する。背後で保持している近くの対戦画面は対象外にする。
  閉じたらフォーカスは開いた操作(上部バーの ↻、設定の行)へ戻す。戻すのは
  フォーカスが失われるとき(body か、ダイアログと一緒に消えた要素)だけで、閉じた側が意図して置いた
  先は動かさず、もうページに無い opener は追わない。opener はダイアログが開いたときにフォーカスの
  あった要素なので、開いた押下が ↻ にフォーカスを置かなければ戻し先は無い——WebKit(macOS の
  Safari と iOS のすべてのブラウザ)のクリックやタップはボタンにフォーカスを置かず、そうして開いた
  問いを閉じるとフォーカスは body に残る(Web 先行公開の Snake だけは自分でも ↻ へ戻す。
  [SNAKE_RULES.md](SNAKE_RULES.md) §13)。戻しはダイアログのアンマウント(passive effect の
  cleanup)で走るので、確定の後にゲームが自分でフォーカスを置くなら **layout effect** で先に置く
  ——passive effect で後から置こうとすると、戻しが先に ↻ へ持っていき、ゲームの側は「フォーカスが
  ある」と見て何もしない(Peg Solitaire の新しい局 → 盤の輪の穴、Snake の新しい盤 → 十字の中央。
  Snake の Cancel / Escape の ↻ も同じ layout effect で、共通の戻しと同じ ↻ を選ぶ)。リスナーは
  閉じた時点とアンマウントで外す([GAME_LIFECYCLE.md](GAME_LIFECYCLE.md))。確定・取消で各ゲームがすることは
  変えない(2026-10-18。テストは `ui/components/ConfirmDialog.test.tsx` / `RestartDialog.test.tsx`)。
- **ヘッダの ↻ は結果カードと同じ 2 択。** プレイ中の ↻ は「同じ盤面で再挑戦」の確認
  (`ConfirmDialog`)だったので、盤面そのものを替えたい人は Home → モードのボタン → もう一度
  確認、と遠回りしていた(2026-10-02)。いまは `ui/components/RestartDialog.tsx` が 1 つの問い
  「やり直しますか？」に、同じ盤面での再挑戦と、**そのモードに別の盤面があるときだけ**
  「新しい盤面 / 新しい配札 / 新しいゲーム」を並べる(縦積み。キャンセルが自動フォーカス。
  本文は `confirmNewGameBody` のままなので i18n の門は動かない)。第二の選択肢を持つか・
  その名前・その動作はゲームの持ち物で、結果カードの第二ボタン(`onNewBoard` / `onNewDeal` /
  `onNewFree`)と**同じ条件・同じラベル・同じ結果(新しい seed の盤面)**を `newBoard` に渡す。
  デイリーと番号付きレベル(別の盤面とは Home で選ぶ別のレベルのこと)は渡さず、再挑戦だけの
  2 択になる。シェルはセッションを読まず、渡されたものを言うだけ。**関数まで同じとは
  限らない**: 難易度モードの 7 本の `startDifficulty` は同じ難易度で進行中の盤面を再開する
  (ホームの入口の都合。結果カードの時点では盤面は終わっているので新しくなる)ので、
  プレイ中の ↻ から呼ぶと何も起きない。この 7 本は進行中でも必ず新しい seed を引く
  `startNewBoard(difficulty)` を GameContext に持ち、↻ の第二の選択肢はそれを呼ぶ。横断変更は
  `scripts/codemods/2026-10-02-restart-dialog-new-board.mjs`、ゲートは
  `src/test/restartDialogWiring.test.ts`(tryAgain ヘッダの後ろに旧 ConfirmDialog を残さない・
  結果カードが新しい盤面を出すなら ↻ も出す・その逆も)。
- **指を取り上げられたときの契約。** `pointercancel` は「この指の `pointerup` はもう来ない」
  という OS からの通告(通知シェードが降りる・着信・パーム・ペンの離脱・ブラウザが自分の
  ものにしたスクロール)で、これを聞かない盤面は押下が確保したもの——持ち上げた札・仕掛けた
  タイマー・上げたガード——を持ち越す。規約は 2 つ。**離す(`onPointerUp`)を聞く要素は、
  同じ要素で `onPointerCancel` も聞く**こと(Block Puzzle のようにトレイで指を取り、
  本体で離す形があるので、ファイル単位ではなく要素単位)。**押下を聞く要素がクリックも聞く
  なら、ドラッグが残すクリックは使い切る**こと(ドラッグの後にも `click` は届く)。cancel が
  何を意味するか——札を戻す・撃たない・ピースをトレイへ返す——はゲームごとに違うので、
  共通のポインタ処理は作らない。`src/test/pointerContractWiring.test.ts` は配線と「各ゲームの
  自前テストが `pointercancel` と trailing click を流していること」だけを要求し、意味の証明は
  各ゲームのテストに残す(`modalIsolationWiring.test.ts` と同じ形)。押下が何も抱えない 1 本
  (Bunny Hop——ジャンプは押下そのもので起きるので、cancel が届くころには取り消すものが無い)は
  理由を書いてゲート内の一覧で除外し、それが指を追い始めたら(`onPointerMove`・
  `setPointerCapture`)除外が古くなったこと自体で赤になる(issue #169)。
- **押下の記録は誰のものか(pointerId)。** 開始点を置いて離したときに測る形
  (2048 / Sliding Puzzle のスワイプ)でも、**記録には `pointerId` を持たせ、
  離すときに同じ指かを確かめる**。持たない記録は、2 本目の指が上書きした点や
  cancel の後に残った点を、別の指の `pointerup` が自分の開始点として測ってしまい、
  していない手が 1 手入る(issue #187)。記録を持つ以上 `pointercancel` も聞く
  (上の契約に戻る)。同じ理由で、**ジェスチャーが残すクリックを食べる印は
  `event.detail > 0` のときだけ使う**——キーボードの活性化は押下を伴わない
  (`detail === 0`)ので、印の対象ではない(Solitaire / FreeCell / Spider と同じ形)。
- **全ゲームに同じ変更を入れるときは codemod で入れる**(`scripts/codemods/`)。手で
  30 ファイルを編集しない: 変換スクリプトを 1 本書き、掛け、触ったファイルだけ
  prettier を通し、`src/test/` の横断ゲートで受ける。スクリプトは PR に同梱する。
  レビューは 30 個の差分ではなく 1 本のスクリプトを読めばよい。
- **新しいゲームの接続点は `scripts/new-game.mjs` が生成する**(keys の葉、i18n の
  14 言語、registry の項目(`loadStorageSchemas` まで)、`gameKeys.test.ts` の項目、
  共有の枠を置いた Root・ホーム・Quick Rules・ゲーム画面の雛形と、戻るボタンの唯一の
  持ち主になる GameContext、RULES 文書の雛形)。生成物は手を入れずに `src/test/` の
  横断ゲートを全部通る——通らなければ直すのは生成物ではなくスクリプト。隣のゲームを
  丸ごと複製して名前を直す作業はもう始めない。
- 検証は `pnpm verify:changed`(差分に関係するテスト+fs を読む横断ゲート)で回し、
  CI がフルを回す(「CI / リリース」)。

## 将来の共通化

2026-11-05: `ui/cards/PlayingCardFace.tsx` にトランプの表と裏のSVG描画を置く。
大富豪・七並べ・ババ抜きの同一描画の重複から抽出した表示専用部品である。
ゲーム側がrank/suit/jokerへ変換し、ボタン・ラベル・選択・卓の配置はゲーム側が所有する。
裏面はカードIDを受け取らない。ルール・保存・CPU・ゲームIDを共有部品へ持ち込まない。
意匠の正本は [CARD_DESIGN.md](CARD_DESIGN.md)。16 本に適用している。
横画面に対応した 6 本は、同じ卓の CSS と、手札上のフォーカス移動も遅延読み込みで共有する。
各タイトルの手札の並び・札を選べるかどうか・配色・専用の操作はゲーム側が決める。

設定 / ストレージ基盤 / 広告 / i18n はアプリ内のシェルとして共有しており、
これ以上の共通化(`packages/` への抽出)は実際に重複が確認されてから行う。
ゲーム固有の概念(盤面・ルール・Hint 等)は共通パッケージへ入れない。
シェルの枠についての線引きは「シェルの枠とゲームの中身」の節。

`games/*/game/rng.ts` は**共通化しないと決めた**(2026-09-05。
[plans/2026-07-30-collection-and-sudoku.md](plans/2026-07-30-collection-and-sudoku.md) §6 の
未決事項を閉じる)。理由は実測で、ファイル頭のコメントは「同じ 20 行のコピー」と言うが、
コメントを剥がしてハッシュを取ると 30 本に 19 種類の実装があり、公開する関数も
`createRng` だけ / `shuffled` 付き / `hashSeed` 付き / `randomSeed` 付きの 4 系統に
分かれている。統一すれば乱数列が変わりうるし、乱数列はレベルの盤面とデイリーの盤面
——つまり既存プレイヤーの手元にある記録——そのものである。一度も編集されない
1,400 行のために負うリスクではない。コピーが正。新しいゲームも隣からコピーしてよい。

カードゲーム 3 本の Drag-to-move(issue #116 → #119)も**共通化しないと決めた**
(2026-09-05)。実測: コメントを剥がすと Solitaire / Spider / FreeCell の `*Table.tsx` は
563〜681 行のうち 403 行が 3 本で同一、ポインタ処理(`onCardPointerDown` から `onTap`
まで)は 150〜152 行のうち 142 行が同一で、重複は本物である。それでも引き上げないのは、
同一でない残りがそのゲームの型そのもの——何を持ち上げられるか(`DragSource`)、
どこへ置けるか(`DropTarget`)、盤面の実測(`readLayout`)——であり、共通化すると
「運ぶ札を集める関数・置き先を測る関数・当たり判定」を引数に取るフックになるからで、
それは「シェルの枠とゲームの中身」の条件 (3)(children で合成し、設定オブジェクトを
取らない)に反する。ポインタ処理の直しは Solitaire で直してから 2 本へ移植する。

## CI / リリース

- `ci.yml`: 3 つのジョブ。`checks` は install → lint → typecheck → build(全ワークスペース)
  のあと、両ビルドの広告分離(`check-dist-ads-separation.sh`)とサイズ Gate
  (`pnpm --filter simple-games size:check` — ゲーム別予算・エントリ成長・
  初期グラフへのゲームやプレイ専用部品の混入・静的依存込みの初期 JS 上限
  16 ファイルかつ gzip 170 KiB)を検証する。`test` は vitest を 4 シャードに分けて
  並列に走らせ、PR では差分に関係するテストだけ(import グラフで届くテスト + 触った
  ゲームのテスト全部 + 常時ゲート。規則は `apps/simple-games/scripts/test-scoped.mjs`
  冒頭)、main への push では全件を走らせる(2026-10-22、732 ファイルで 1 ジョブ 8 分半
  になっていた。スイートはゲーム数に比例して伸びる)。`verify` は ruleset が `Brand principles`
  と並べて要求するチェックで、他の全ジョブが緑のときだけ緑になる。
- **vitest は 2 つの project で走る**(`apps/simple-games/vite.config.ts` の `test.projects`、
  2026-10-23)。`game` は `src/games/*/game/**/*.test.ts`(2026-10-23 時点で 371 本)を node 環境・setupFiles なしで、
  `dom` は残り(同 439 本)を jsdom + `src/test/setup.ts` で走らせる。`games/*/game/` は純 TypeScript
  (「レイヤー」の節)なので DOM は要らない一方、jsdom の生成と setup の固定費はテストファイルごとに
  払うので、スイートの固定費はゲーム数に比例して伸びていた(2026-10-22 の集計で environment 30% +
  setup 18%)。分けた実測(2026-10-23、8 コア、同じ機械で続けて 1 回ずつ): 旧設定 585 秒・CPU 3,124 秒
  (tests 48% / environment 28% / setup 15% / import 6% / transform 3%)→ 新設定 551 秒・CPU 2,592 秒
  (tests 60% / environment 19% / setup 10% / import 7% / transform 4%)。新設定の run には他セッションの
  負荷が乗っていたので壁時計は比べず、CPU 時間の 17% 減と内訳を根拠にする(負荷が 30 倍の壁時計を
  生んだ run でも CPU 時間は 2,662 秒で、CPU 時間は負荷に対して頑健)。
  `vitest run <path>`・`--changed`・`--shard` はどれも両 project を横断する。`vitest list --filesOnly` は
  `[game] src/...` と project 名を前置する(名前は必須)。`extends: true` は `setupFiles` を連結するので、
  `environment` / `setupFiles` はルートに置かず各 project に書く。`game/` のテストが DOM を必要としたら、
  それは `ui/` のテストである(除外の一覧は作らない)。
  同じ日に `src/test/setup.ts` から全ゲームのカタログの eager glob も外した。テストが持つのはアプリが持つ
  ものと同じで、chunk の入口(`*Root.tsx`・設定セクション)が `import '../i18n'` で自分のカタログを登録し
  (門は `src/test/gameI18nWiring.test.ts`)、Root を通さず画面や部品を直接 render するテストは同じ 1 行で
  自分のゲームのカタログを自分で登録する(`scripts/codemods/2026-10-23-ui-tests-register-own-catalog.mjs`、
  56 本)。カタログが無ければ生のキーが描かれ、そのテスト自身の assertion が落ちる。シェルのテストは
  ゲームのカタログを前提にしない。
- **テストの門は壁時計で判定しない**(issue #158)。`pnpm test` は 700 本を超えるファイルを
  CPU 数ぶん並列に走らせるので、同じ仕事でも壁時計は run ごとに数倍〜数十倍ぶれる
  ([SUDOKU_RULES.md](SUDOKU_RULES.md) §7 の実測)。稀に落ちる門は信頼されない門であり、
  赤を「たぶん負荷」と読む運用が本物の退行を隠す。だから、
  - 生成・探索のコストは**仕事量**(探索した配置数・ノード数・試行回数)で門にし、
    ミリ秒は出力するだけで判定に使わない(Sudoku / Minesweeper / Nonogram /
    Kakuro / Futoshiki / Takuzu / Water Sort の生成、Checkers / Gomoku / Connect Four
    の CPU 探索)。
  - 製品コードの実タイマー(CPU の返し手 `CPU_DELAY_MS`、読み込み画面の 200ms 門)を
    待つテストは fake timers で時計を進める。`waitFor` / `findBy` の既定 1000ms を
    製品タイマーの待ちに使わない — 半分は待つ前に消えている。
  - Canvas ループは dev シーム(`__buFrame` 等)から手で回し、`stubAnimationFrames()`
    (`src/test/lifecycle.ts`)で jsdom の実 RAF を止めて、ループの時計を 1 本にする
    (実 RAF と手回しが同じ `lastTime` を共有すると dt が負になる)。
  - Suspense の reveal は `act` で settle して同期に読む。`findBy` は act 環境を切って
    ポーリングするので、react-dom の fallback throttle(実時間 300ms)をまるごと
    待つことになる。
  - vitest の per-test timeout(5 秒)は性能ゲートではない。timeout を上げるのは
    修正ではなく、1 秒級の決定的な仕事は `beforeAll` で 1 回だけ回して各 case に
    読ませるか、独立な seed ごとに `it.each` で分ける。
  - test globals は無効なので、`render` するファイルは自分で `cleanup()` を呼ぶ。

  実施記録(候補一覧・再現条件・原因)は
  [plans/2026-09-08-flaky-tests.md](plans/2026-09-08-flaky-tests.md)。

- `android-release.yml`: 手動実行(workflow_dispatch)または `v*` タグでのみ実行し、
  署名済み AAB(Play 用)と署名済み APK(実機確認用)をアーティファクトとして出す。
  `versionName` / `versionCode` はタグが決める。ストアへのアップロードは手動。
  タグに製品名を付けないのは、リリース対象がこのアプリ 1 つだけだから
  (収録ゲームはすべて 1 アプリ。`packages/` はリリース対象ではない)。
- Secrets は `ADMOB_ANDROID_APP_ID` / `ADMOB_ANDROID_BANNER_ID` のみ
  (インタースティシャル系は無い。プラットフォーム名を含むのは AdMob ID が
  OS ごとに別なため — iOS 版では `ADMOB_IOS_*` が並ぶ)。
  本番 ID・署名鍵はリポジトリにコミットしない。

### Nearby のゲーム共有境界（2026-10-25）

`nearby/games/<id>{,View}`だけが同じゲームの純粋ルール・画面部品・操作hook・i18n・CSSを参照する。
選択ゲームだけをlazy loadし、CPU・通常保存・provider・Clubを読み込まない。
シェルからゲームへは開始／対戦へ戻るcallbackだけを渡す。13本とwire v6の契約は
[nearby-multiplayer.md](architecture/nearby-multiplayer.md)を正とする。
