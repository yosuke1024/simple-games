# Simple Games — リリースチェックリスト

## 2026-12-02: 1.9.0 (10902) 本番リリース準備

オーナーが本番リリースを承認。最後の機能変更はインターネットの自由入力チャット削除のみ。近隣のチャットとオンラインの確定レート結果・増減を維持する。使用済みの10901を超える10902を両OSで用い、表示版は1.9.0とする。以下の旧公開下限は更新する。審査提出・ストア公開の完了は観測後に記録する。

作者は2026-12-02に204件の独立逆翻訳を確認し、翻訳を明示承認した。
承認レコードだけを更新し、固定済みアプリタグと署名成果物は変更しない。

## 2026-12-02: 1.8.15 (10901) 購入者の対戦回数とβ表示

配布先は既存TestFlight内部グループとGoogle Play内部テストのみ。公開下限は1.9.2。
購入者は日付変更時に `max(残高, 5)`、通常は `max(残高, 3)` とする。
買い切りはバナー非表示が対象で、Club Houseの任意リワードは対象外と短く表示する。
ホーム・クラブ一覧の対戦操作と、クラブ内の対戦・対戦順位タブに小さなβを付ける。
実施証跡はworkspaceの`release-artifacts/1.8.15-10901/`と`purchase-benefit-2026-12-02/`に分ける。

- [x] サービス86テスト、型検査・ビルド、クライアント購入確認の90テストが成功。
- [x] 購入・復元・返金・重複付与防止を検査し、SDKの購入証明・トークンのログ出力を除去。
- [x] PR #252の日英プライバシー説明を承認後に公開し、本番の変更20行を読み戻した。
- [ ] 専用資格情報とアプリ限定権限を確認し、同一ソースのサービスと内部ビルドを配布する。
- [ ] Apple/Googleの本物の購入証明による成功、既存購入復元、再確認での重複補充なしを実機検証する。
      テスト購入は内部ベータ専用。一般公開前に`ALLOW_TEST_PURCHASES`を外す。
- [ ] 初回Apple証明検証がWorkerの500ms CPU上限内で完了することを実環境で確認する。
      旧25ms上限は公式証明検証の初期処理に余裕が不足するため変更。購入確認の
      6回/アカウント/時・3,000回/サービス/日と、検証済み結果の24時間キャッシュは維持する。
      キャッシュ済み照会の計測だけで初回検証を完了扱いしない。
- [ ] 両ストアの購入履歴データ申告を実装と合わせる。
- [ ] 10901の版・署名・購入証明経路・β・本番広告設定を成果物で確認し、配布状態を読み戻す。

## 2026-12-02: 1.8.14 (10900) 両端末の背景移動に対する追加修正

10899の内部配布後、AndroidホストのHearts募集と、招待待ちのiPhone参加側がともに背景へ
移った経路で失敗を再現した。参加側を前景に保ち、ホストだけ75秒背景へ移した別試験も失敗した。
10899の配布・部分的な成功は下に残し、10900の検査とは区別する。
配布先は既存TestFlight内部グループとGoogle Play内部テストのみ。内部ビルド10900と重複しないよう、
一般公開版は1.9.1以降とし、manifestのビルド番号検査でも再利用を拒否する。
[検証記録](plans/2026-12-02-recruitment-away-resume.md)へ追加結果を記録する。

- [x] 初回招待待ちのゲスト背景化、保持要求の応答欠落、復帰競合、切断通知欠落、明示取消、元の期限切れを回帰検査。
      クライアント234件・サービス65件・版番号11件と型検査・Lint・整形が成功。
- [x] ソース`b0886a28115c9a6eadc8f9aacfcbd23d0fc766b1`、タグ`v1.8.14-internal.10900`を固定。
      同一SHAのCI全11ジョブと署名済み成果物・Apple検証が成功。
- [x] サービスを本番設定を維持して適用し、有限の保持・復帰と取消を再検査。
- [x] TestFlight `Dev Team`の`VALID / IN_BETA_TESTING`とPlay内部テストrelease 42の公開を確認。
- [x] 両実機を10900へ更新。HeartsでAndroidホスト138秒・参加側iPhone約25秒の背景移動後に同じ募集へ復帰。
      開始前の解散で消費なし。逆向きのReversiはiPhoneホスト約120秒後の復帰、明示準備・開始、
      双方向着手（3対3）と1回だけの消費を確認。通知タップ・完局後レート・4台対戦は未確認。

## 2026-12-02: 1.8.14 (10899) 募集中の離脱・復帰

募集後に別ゲーム・別アプリへ移る経路を修正し、既存の内部検証を継続する。
TestFlight内部グループとGoogle Play内部テストのみ。一般公開は1.9.x。
[検証記録](plans/2026-12-02-recruitment-away-resume.md)と
workspaceの`release-artifacts/1.8.14-10899/`へ実施状態を記録する。

- [x] ソース`40b88a89aab3a65dd2ff142b345a1df0e1bf3764`、タグ`v1.8.14-internal.10899`を固定。
      変更範囲98ファイル・2,822テストを1 worker・既定タイムアウトのまま成功させ、
      サービス61件、app/node型検査、対象Lint、原則ガード、対象43ファイルのPrettierも成功。
- [x] 同じSHAを`simple-games-remote-beta`へ適用。deploymentは`12a06c22cb89455f9ac17d0a4adcd240`。
      本番のbindings・設定・通知設定を維持し、通知登録なしの保持・同一予約での復帰・取消を
      実サービスで確認。新版同士150秒、新旧混在90秒の予約上限を確認し、試験データを削除した。
      このAPI検査は実機の通知配送・実P2P対戦を含まない。
- [x] 同一SHAのCI 8/8、Android成果物監査2/2、Android署名ビルド1/1が成功。
      IPA・APK・AABの版・署名・本番広告・通知設定・同梱差分を監査し、AppleのIPA検証も成功。
- [x] TestFlight 1.8.14 / 10899の`VALID / IN_BETA_TESTING`と既存`Dev Team`への配布を読み戻した。
      Google Play内部テストのrelease 41、version code 10899が「内部テスターに公開」、
      2026-12-02 13:28 JSTの公開であることを確認した。一般公開は行っていない。
- [x] iPhone 11 / Wi-Fi / 10899で通知OFFのReversi募集を13:34:13–13:36:00 JSTの107秒間
      背景へ移し、同じ「Reversi 9785」が保持されたことを確認。
- [x] 同じホストを13:37:09 JSTに背景へ移し、Pixel 9 Pro / モバイル / 10898が13:37:21に参加。
      13:37:34のホスト手動復帰後、約13:37:45に双方が同じ部屋・Su / Yohの準備画面へ進んだ。
      自動開始はなく、開始前に解散して回数消費0を確認。これは新旧混在の実機検証である。
- [x] 両実機を1.8.14 / 10899へ更新。Androidは13:49 JSTに更新し、新版同士の「Reversi 8840」で
      通知ONのiPhoneホストを13:49:20に背景へ移動、Androidが13:50:30に参加。
      13:50:59に手動復帰し、13:51:10に双方が同じ部屋の準備画面へ進んだ。
      自動開始はなく、13:52に開始前解散して消費0。通知タップによる復帰は未実施。
- [ ] 更新前後の既存クラブ・残り回数の維持を記録する。
- [x] 10899のiPhoneホストが「Reversi 6291」を残して13:41:10 JSTにFutoshikiへ移動し、
      チュートリアルとレベル1の入力を操作。136秒以上後の13:43:26に10898のAndroidが参加し、
      ソロ画面の参加到着表示から13:43:39に手動復帰して双方が同じ部屋の準備画面へ進んだ。
      強制切替・自動開始はなく、開始前に解散。これは新旧混在の実機検証である。
- [ ] 新版同士で通知OFFの背景中の参加希望を受け付け、手動復帰で同じ募集・相手へ接続できることを確認する。
- [ ] 通知ONで配送の直接観測と通知タップ後の同じ募集への復帰を確認する。
      ユーザーからPCに通知が表示されたとの報告あり。こちらのミラーリング画面では直接観測しておらず、
      手動復帰の成功を通知タップの成功とは扱わない。
- [ ] Androidホストの固定席背景復帰を修正し再検証する。両端末10899の「Hearts 2186」で失敗を再現。
      ホストHome 13:53:19 → iPhone参加13:54:17 → iPhone Home13:54:23 → iPhone復帰13:54:47で参加失敗、
      ホスト復帰13:54:53で募集更新失敗。10900の追加修正・実機再検証へ引き継ぐ。
      参加側を前景に保った再試験も、ホストHome13:56:24 → 参加13:57:24 → ホスト復帰13:57:39の
      75秒で失敗し、13:59時点でもホストの募集更新エラーと参加側の再接続表示が残った。
- [ ] 初回接続途中の離脱・復帰、取消の反映、双方の手動準備・着手同期・開始時だけの1回消費を確認する。

## 2026-12-02: 1.8.13 (10898) 実機で確認した接続・戻り先の修正

配布先はTestFlight内部グループとGoogle Play内部テスト。一般公開は1.9.x。
実機で再現した会員資格の期限切れと、2人オンライン終了後の戻り先を修正する。
調査・検証・配布の状態は [実機接続の記録](plans/2026-12-02-device-connectivity-fixes.md) と
workspaceの`release-artifacts/1.8.13-10898/`へ記録する。修正前の実機成功と
修正版の確認を混同せず、通知・4台接続・全回線の成功を完了扱いにしない。

- [x] ソース`8886502013151b484408ba28ccab5c855bf0bdb3`、タグ`v1.8.13-internal.10898`を固定。
      同一SHAのmain CIは最終verifyを含む8/8、Android成果物監査on/offは2/2、
      Android署名ビルドは1/1成功。IPA・APK・AABの版・署名・本番広告・通知設定・
      同梱された会員資格更新を監査し、AppleのIPA検証も成功。
- [x] TestFlight 1.8.13 / 10898のビルド`8505fe1e-c429-47dd-8986-7de2a631c384`が
      `VALID / IN_BETA_TESTING`で既存`Dev Team`に利用可能な状態と、日英の案内一致を確認。
      Google Play内部テストのrelease 40、version code 10898について、対象trackの最新版と
      「内部テスターに公開」「12月2日12:17に公開」（Asia/Tokyo）を読み戻した。
- [x] TestFlightとPlay内部テストから両実機を10898へ更新し、参加済みクラブと残り回数4回の維持を確認。
      終了後のiPhoneヘッダの戻る・AndroidネイティブBackがClubへ戻り、接続中表示に残らないことを確認。
- [x] 終了画面から5分以上経過後の明示再開が成功し、Androidへ手動更新なしで募集が表示された。
      Wi-FiのiPhoneとモバイル回線のPixelで開始・双方向の着手反映、約24秒のiPhone背景復帰後の
      再接続・追加着手の一致、解散の反映を確認。終了後の両端末は残り回数3回・募集なし。

完局後のレート表示・通知配送・4台の対戦・リワード広告の付与は、この実機試験の確認範囲に含めない。
直接P2Pの回線制約と、別に記録した復旧シグナリングの潜在ケースは残る。

## 2026-12-02: 1.8.12 (10897) 募集同期・参加希望通知・確定レートの内部検証

配布ソースは`5da03387bac5c757cfc60065ebd92c854eb15d2e`、タグは
`v1.8.12-internal.10897`。配布先はTestFlight内部グループとGoogle Play内部テストのみ。
一般公開は1.9.x。10896は配布前CIで依存境界の問題を検出したため未配布で、旧タグは動かさない。
状態と証跡は [参加通知と確定レート](plans/2026-12-02-match-notifications.md) と
workspaceの`release-artifacts/1.8.12-10897/`へ記録する。

- [x] 同じSHAのmain CI 8/8ジョブが成功し、最終verifyと修正対象のimport boundaryを通過。
- [x] Android成果物監査on/off 2/2成功。署名APK/AABとローカル署名IPAの版・署名・
      本番広告・通知設定・同梱差分を検証し、AppleのIPA検証も成功。
- [x] 専用サービスを配備し、ready/presence、候補保持、期限内park/resume、予約重複排除、
      明示停止を検証。試験用本人資格・ゲスト・募集を削除。
- [x] APNs本番のダミー端末無効判定と登録削除、FCM OAuth/無配信検証を確認。
      これは実機配送の確認ではない。
- [x] 承認済みPR #251の日英プライバシー説明を公開し、実ページを読み戻し。
- [x] Google Playの通知用Device or other IDs/App functionalityを保存し、Data safetyの変更だけを
      審査へ送信。広告用途・共有の回答は維持。審査通過とは扱わない。
- [x] AppleのDevice ID/App Functionalityを公開し、「数秒前に公開済み」と目的の追加を
      読み戻した。ユーザー関連付けありで公開し、既存の広告・アナリティクス用途とTrackingなしは維持。
- [x] TestFlight 1.8.12/10897が`VALID`・`IN_BETA_TESTING`で`Dev Team`に利用可能。
      日英のテスト案内も一致。
- [x] Google Play内部テストのrelease 39へ1.8.12/10897を配布し、対象trackの最新版と
      「内部テスターに公開」「12月2日11:21に公開」（Asia/Tokyo）を読み戻した。
- [ ] 実機で任意許可、背景/ロック、4人の空席、明示停止/期限切れ、古い通知、Nearbyの端末内通知、
      別回線P2P、チャットOFF時の本人レート、再送/再戦、広告視聴と残高を確認する。

翻訳の作者承認・一般公開gateは未完了。CI・成果物・provider検査と、実機確認を混同しない。

## 2026-12-02: 1.8.11 (10894) 対戦導線の内部検証

オーナーが導線短縮案とホームのクラブ別直行・折りたたみを承認し、TestFlight内部グループと
Google Play内部テストへ配るよう明示した。採番は既存10892より大きく、1.9.0より小さい10894。
検証・配布の状態は [1.8.11の記録](plans/2026-12-02-shorter-online-flow.md) と
workspaceの`release-artifacts/1.8.11-10894/`へ保存する。
今回も翻訳の作者承認を付けず、一般公開と内部検証を区別する。

## 2026-12-01: 1.8.9(10890) Club Houseオンラインの内部検証

オーナーの明示指示で、今回の配布先はGoogle Play内部テストとTestFlight内部グループのみ。
一般公開は1.9.x。旧10809の配布作業・成果物・タグは再利用しない。
以下は今回の検証用チェックリストで、過去の節の未確認事項を完了扱いにしない。

- [x] 1.8.9 / 10890の採番、ASCの版・ビルド番号の空きと有効な署名設定を確認。
- [ ] 会員API・オンライン台帳を配備し、公開Web資産を維持して実サービスを検証。
- [ ] Android / iOSのAdMob報酬 `5 matches`・SSVを設定し、Google署名の疎通通知と付与の契約テストを検証。実広告の視聴から5回追加までは配布後の実機確認に残す。
- [ ] オンライン情報の削除依頼コード・本人確認・実行手順を検証。
- [ ] 実際の保存・削除・広告処理に一致した日英プライバシーページを公開し読み戻す。
- [ ] 配布ソースを固定し、そのcommitでCI・成果物監査を成功させる。
- [ ] Android署名AABを内部テストへ配布し、版・ビルド・対象trackを読み戻す。
- [ ] ローカルiOS署名IPAをApple検証後にアップロードし、Dev Teamで利用可能な状態を確認。
- [ ] 配布後に実機で広告・別回線対戦・回数・クラブ別レート・募集継続・復旧を確認する。

翻訳の作者レビューは未完了。今回の「内部テスト版、テストフライトでリリースして確認」
という指示を内部検証に限って適用し、作者承認記録は変更しない。strict翻訳gateの成功や
一般公開の承認と読み替えない。検証証跡は [配布記録](plans/2026-12-01-club-online-internal-release.md)。

## 2026-11-25: 1.8.6(PixTale の行、Club House 対応 35 → 49 本、共有リンクのリリース門)

オーナー判断(2026-11-25): 次の版を 1.8.6 として iOS と Android の両方に出す。入れるのは次の 4 件で、
ほかは見送る(遠隔対戦 #280 は PoC 段階、Managed Club の有償化は計画のみ、Android タブレットの回転は
横画面で収まらないゲームが残る)。

1. **「PixApps のほかのアプリ」に PixTale の行**(§5.18、[PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)
   「PixApps の自社アプリの一覧は広告ではない」)。新しい文言 `pixTaleTagline` の 12 言語は同日に門を通した。
2. **Club のテストの固定日付の修正**(テストだけ。`ManagedFlow.test.tsx` の `validUntil` が 2026-11-23 で
   切れ、全ブランチで 1 件落ちていた)。
3. **共有リンクの穴埋めとリリース門**(§7 の `share:check`、[共有リンク](architecture/share-links.md)
   「Release gate」。landing 側は pixapps-landing#239)。利用者に見える変化は無い(Web 先行公開は 0 本)。
4. **Club House の対応を 35 → 49 本**([architecture/club.md](architecture/club.md) §14 判断 57、
   計画は [plans/2026-11-14-club-coverage.md](plans/2026-11-14-club-coverage.md)。サーバは
   simple-games-club#16 の schema 8、landing は pixapps-landing#244)。

版: iOS は 1.8.5 (10805) から、Android は 1.8.4 (10804) から 1.8.6 (10806) へ。Android は 1.8.5 を飛ばす
(10805 は Play に出していない。1.8.5 の中身は iOS だけの扉で、Android の利用者に見える変化は無い)。
iOS アプリは 78 本・Android アプリと Web 版は 80 本のまま(ゲームの追加は無い)。

**順番が門**: (1) サーバの PR を main へ → (2) アプリのリリース PR を main へ → (3) オーナーが
simple-games-club で `pnpm build:web ../simple-games` と `pnpm deploy:production`(サーバと club.pixapps.ai の
Web 版を同時に。**schema 8 への移行は戻せない**)→ (4) landing の 2 本と Web 版の Publish →
(5) タグ `v1.8.6` と `share:check` → (6) 端末に入れる(内部テスト / TestFlight)→ (7) ストア。
**(3) より前に 1.8.6 をどの端末にも入れない** — サーバが新しい 14 本を知る前に送られたランキングの結果は
`400 invalid_request` で捨てられ、再送されない。

- [x] simple-games-club#16 をマージ(2026-11-25、`71c721b`。schema 8。node:sqlite でだけ試した移行で、workerd では
      走らせていない)
- [x] アプリのリリース PR をマージ(2026-11-25、#332 を merge commit で。main は `ed52cb52`、CI 緑。#331 と #324 も
      merged になった)
- [x] オーナー: サーバと club.pixapps.ai の Web 版をデプロイ(2026-11-25 01:19Z、Worker の版 `80249d65` が 100%)。
      デプロイ後に確かめたこと: `wrangler deployments list` の最新がこの版、club.pixapps.ai が配る `index-*.js` が
      `ed52cb52` から組んだ `web/` と同じファイル名、`/api/v1/health` と `/api/v1/public` が 200
- [x] デプロイ後、新しい 14 本のうち 1 本の結果が本番の順位表に載ること。2026-11-25 にオーナーが iPhone の
      TestFlight 1.8.6 (10806) で確認できたと報告した(頼んだのは「Club House に参加した状態で Snake か Light Grid を
      1 局終えると、そのゲームの順位表に結果が載る」。どちらのゲームで見たかは聞いていない)
- [x] pixapps-landing#245(#244 の Club House の節・#239 の共有ページ・Web 版 `v1.8.6` のビルド・LP のカードの絵を
      1 本にまとめたもの)をマージ(2026-11-25 01:29Z、`64fcc664`。#244 と #239 も merged になった)。Publish の
      ビルドのコミットは `568bb66a`。マージ後に本番で確かめたこと: `/simple-games/` のカード 80 枚が
      ゲームごとの絵(`share/<id>/artwork.svg`)を指して表示されること、`/simple-games/play/` の `index-*.js` が
      Publish のビルドと同じファイル名でホーム末尾に PixMeal・PixWork・PixTale の 3 行が出ること(PC のブラウザ)、
      `share:check --ref v1.8.6` が 80 件とも 200、存在しない共有 id が 404 を返すこと
- [x] タグ `v1.8.6`(2026-11-25、`ed52cb52`)。`share:check --ref v1.8.6` は「All 80 share landings answer 200.」
- [x] `i18n:gate` は「Gate complete」(2026-11-25、12 言語とも 47 / 47)
- [x] Android の AAB 10806(CI の run 45523483232。APK で versionCode 10806 / versionName 1.8.6 を確認)。
      iOS のビルド 10806 を 2026-11-25 にアップロード(Delivery UUID `d5293ca1-b705-4f08-943f-1a299092c12a`、
      サーバのデプロイ後。`altool --validate-app` はエラーなし・警告は「2027 年 4 月から iOS 27 SDK が必要」の 1 件)。
      App Store Connect の版 1.8.6 に紐づけ済み
- [x] リリースノート: App Store Connect に 14 言語で書き込み、読み戻して一致(2026-11-25)。Google Play 用の
      17 言語タグ(最長 394 字)はオーナーへ渡した。Club House で比べられるゲームが 35 本から 49 本に増えたことだけを
      書き、PixTale の行は書いていない(送客の文言を増やさない)。審査メモも 1.8.6 用に書き換えた
- [x] PixTale の行が両方の実機でストアの掲載ページを開くこと(§5.18)。iPhone は 2026-11-25 にオーナーが TestFlight
      10806 で確認できたと報告した(頼んだのは「ホーム最下部に 3 行が並ぶ・PixTale の行が App Store の掲載ページを開いて
      アプリに戻れる・機内モードでは一覧ごと出ない」)。Android は同日、オーナーが Google Play の内部テスト版 10806 で
      確認できたと報告した(頼んだのは「PixTale の行が Google Play の掲載ページを開き、戻るとホームに戻れる」)。
      §5.18 のほかの項目(検索に出ない・14 言語 × 狭い画面・Web 版の広告との間隔など)は、この版では実機で通し直していない
- [x] Android の更新と変わっていないこと: 同じ内部テスト版で、1.8.4 からの更新でホームが開き途中の局や記録が残ること、
      Blackjack と Texas Hold'em が今までどおり出ること(80 本)を、オーナーが確認できたと報告した
- [ ] 実機: 新しい 14 本のうち、時間・手数・スコアの各群から 1 本ずつ結果を Club に送り、順位表に載ること。
      Today に Unblock Puzzle / Loop Puzzle / Bridges / Pipe Link / Make the Target / Tangram のデイリーが出ること。
      1.8.5 以前の端末が同じ Club を開いても壊れないこと(自分の契約に無いゲームの表は出ないだけ)。
      確かめたのは iPhone で 1 本、Android で 1 本(どちらもオーナーの報告。どのゲームかは聞いていない)で、
      3 群すべて・Today・古い版の端末は未確認
- [x] App Store: 2026-11-25 01:33Z に 1.8.6 (10806) を審査へ提出(reviewSubmission `44d7d076`、WAITING_FOR_REVIEW、
      承認後に自動公開)。オーナーの TestFlight での確認のあとに出した
- [x] Google Play: 内部テスト版に 10806 を上げ、オーナーが実機で確認した(2026-11-25)。同日、オーナーが製品版へ出し、
      公開されたと報告した。Play Console の製品版トラックは「有効・最新リリース: 10806 (1.8.6)・178 か国 / 地域」
      (オーナーのスクリーンショット)。リリースノートは Console の 17 言語タグの並びに合わせてオーナーへ渡した。
      登録された文面・公開の割合・Google Play の掲載ページに 1.8.6 が出ていることは、私は見ていない
- [ ] Play Console のリリース ダッシュボードが 10806 (1.8.6) に「推奨」を 3 件出している(要修正ではない。2026-11-25、
      同じスクリーンショット): 「一部のユーザーでエッジ ツー エッジ表示が有効にならないことがあります」
      「エッジ ツー エッジで非推奨の API またはパラメータを使用しています」「R8 の最適化でアプリのメモリと
      パフォーマンスを改善する」。各項目の中身は開いておらず、1.8.6 で増えたものかどうかも分からない。
      リリースビルドは `minifyEnabled` / `shrinkResources` と `proguard-android-optimize.txt` をすでに使っているので、
      R8 の項目が何を指しているかは Console の詳細を読まないと言えない
- [ ] App Store: 審査の結果(2026-11-25 の Play 公開の時点で WAITING_FOR_REVIEW のまま。承認されれば自動で公開される)

**未確認は未確認として書く。** 2026-11-25 の時点で、実機の確認はすべてオーナーの報告による(iPhone は TestFlight、Android は
内部テスト版)。Google Play の製品版の公開も、オーナーの報告と Console のスクリーンショットによる。私は実機でも
エミュレータでも動かしていない。本番サーバについて私が確かめたのは「デプロイ後に確かめたこと」と landing のマージ後の
項目までである。

## 2026-11-11: iOS 1.8.5(Blackjack / Texas Hold'em を iOS から外して再提出。Android は 1.8.4 のまま)

2026-11-10、App Store の審査が iOS「Simple Games: Offline Games」(`com.pixapps.simplegames`)の 1.8.4 (10804) を
リジェクトした(提出 `a93bf340`、Guideline 2.3.6、審査端末 iPad Air 11-inch (M3))。模擬ギャンブルのアプリは
組織(法人)の開発者アカウントからしか受け付けず、このアプリは個人のアカウントで出している。1.8.2 から年齢区分で
「Simulated Gambling: Infrequent/Mild」を申告していたのは、1.8.0 で加えた Blackjack と Texas Hold'em のため
(下の 1.8.2 の節)。いま公開中の iOS は 1.7.2 で、この 2 本は一度も入っていない。ほかに模擬ギャンブルに当たる
タイトルは無い(Indian Rummy は賭けを持たない)。

オーナー判断(2026-11-11):

1. iOS アプリからは Blackjack(`blackjack`)と Texas Hold'em(`texas-holdem`)だけを外す。Android アプリと
   Web 版(iPhone の Safari を含む)は残す。規則の正本は [PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)
   「iOS で出さないタイトル」。
2. 実行時ガードでビルドは 1 つ。コードはバンドルに残し、iOS ではすべての扉を閉じる(`web-beta` と同じ形 —
   [WEB_VERSION.md](WEB_VERSION.md)「先行公開」)。
3. iOS は 1.8.5 (10805) で出す。Android は 1.8.4 のまま — タグ `v1.8.5` で CI が Android の AAB 10805 を
   作るが、公開しない。
4. landing の 2 本の共有ページは、iPhone・iPad の訪問者に「Android 版アプリとブラウザ版にあり、iPhone・iPad 版
   アプリには無い」と伝え、ブラウザ版で遊ぶリンクを出す。この 2 本は iOS で Smart App Banner と「アプリで開く」を
   出さず、AASA はこの 2 本の共有パスを主張しない(アプリが入った iPhone でもアプリではなくページが開く)。
   [共有リンク](architecture/share-links.md)「Titles the iOS app does not offer」。

本数(iOS アプリ): 78 本(80 − 2)、トランプ 14 本(16 − 2)、Nearby 26 本(2 席 18 本・4 席 8 本(10 − 2))。
1.8.x で増えたタイトルは iOS では 13 本(2 本を含めると 15 本)— iPhone の利用者は 1.7.2 から直接上がるので、
新機能の本数はこれ。Android は 80 本 / トランプ 16 本 / Nearby 28 本(18 + 10)、Web は 80 本 / トランプ 16 本のまま。

順番が門: (1) アプリの PR を main へ → (2) landing の PR ブランチで共有カタログをその main から同期し直し、
Publish(ボットのビルド commit)→ main へマージ → (3) Apple の CDN で AASA を確かめる → (4) iOS を審査へ。
landing の AASA のテストは共有カタログから除外パスを組み立てるので、(1) より前の app の ref から Publish すると
テストで止まる(古い ref が 2 本を iOS に戻してしまうのを止める門)。

- [ ] アプリの PR をマージ(registry の `unavailableOn: 'ios'`、`app/gameChannel.ts`、`app/iosWithheldGames.ts`、
      Nearby の扉、`App.tsx` の `enterGame`、iOS の版 1.8.5 / 10805)
- [ ] landing の PR ブランチで共有カタログをマージ後の app main から同期し直し(`sourceCommit` がその commit になる)、
      Publish → main へマージ。iPhone の UA で注記とブラウザ版へのリンクが出て、Smart App Banner・「アプリで開く」・
      ストアのバッジが無いこと。Android の UA では Google Play と「アプリで開く」が今までどおり
- [ ] landing の製品ページ(`/simple-games/`)が「アプリ版(Android・iOS)はブラウザ版と同じ 80 ゲーム」と言わないこと
      (iOS アプリから「by PixApps」のフッターや Learn More で辿れる)。同じ landing の PR で直す
- [ ] 既知の残り(オーナー判断): Web 版の Blackjack / Hold'em のゲームトップの「誰かと遊ぶ」の注記「アプリ専用の機能です」は、
      iPhone の Safari では iOS アプリにもあるように読める。直すなら新しい i18n の文(14 言語)が要る
- [ ] Apple の CDN(`https://app-site-association.cdn-apple.com/a/v1/pixapps.ai`)がこの 2 本の共有パスを主張して
      いないこと(Apple は数時間キャッシュする。確かめてから審査に出す)。ほかの共有パスと Club の `/join` は残っていること
- [ ] タグ `v1.8.5`(Android の AAB 10805 はビルドされるが、Play には出さない)
- [ ] iOS のビルド 10805 をアップロード
- [ ] ASC: 年齢区分の `gamblingSimulated` を NONE に戻す(iOS アプリには模擬ギャンブルのタイトルが無い。2026-11-11 にオーナーへ
      この手順を示したうえで「iOS だけ外す」と決まった)
- [ ] ASC: 14 言語の説明文・宣伝文・キーワード・新機能(What's New)を、`apps/simple-games/store/listing.md` の
      「App Store (iOS)」の正文から書き直す — 78 本 / トランプ 14 本 / Nearby 26 本 / 4 席 8 本、2 本の名前を書かない、
      チップ・ポイントの段落を書かない。新機能の新しいゲームは 13 本。サブタイトルにも 2 本の名前と Android の本数が無いこと。
      書き込み後に読み戻して一致を確かめる
- [ ] ASC: スクリーンショット(全サイズ・全言語)にこの 2 本が写っていないこと
- [ ] ASC: 審査メモに「Blackjack と Texas Hold'em は iOS 版ではもう提供しない(アプリのどこからも開けない)」と書く
      (下の 2026-11-05 の節の審査向け説明案は使わない)
- [ ] TestFlight の実機で全部の扉を確かめる: ホーム(トランプの節に 2 本が無く、本数が 14)、検索(「Blackjack」
      「Texas」「Hold」で出ない)、お気に入り(設定のピッカーにも棚にも出ない)、Quick Action、アプリが入った iPhone で
      2 本の共有リンクを開く(ページが開き、アプリは開かない)、カスタムスキーム
      `com.pixapps.simplegames://share/blackjack`(コレクションが開く)、Nearby の「対戦サポートゲーム」(26 本)、
      Android の host が開いた Blackjack / Hold'em の卓が iPhone の探索に出ないこと、4 席の集まりの履歴に 2 本が出ないこと
- [ ] 審査に再提出

## 2026-11-08: 1.8.4(1.8.3 の内容 + 共有リンクのアプリ対応。1.8.3 は配らない)

**2026-11-11 追記: iOS の 1.8.4 (10804) は 2026-11-10 にリジェクトされ(Guideline 2.3.6)、iOS は 1.8.5 (10805) で
置き換える(上の 2026-11-11 の節)。Android は 1.8.4 のまま。** あわせて、模擬ギャンブルの申告と 2 本の説明は
これから先は Android(Google Play)だけのものになる — 下の 1.8.2 の節の Apple の年齢区分の行(`gamblingSimulated` を
INFREQUENT_OR_MILD)は iOS 1.8.5 で NONE に戻して置き換え、2026-11-05 の節の審査向け説明案は Google Play 向けにだけ
使う(App Store の審査メモには 2 本を iOS 版で提供しないと書く)。

1.8.3 を出し切る前に、オーナーが共有リンクのアプリ対応(simple-games#322、サイト側 pixapps-landing#237)を
足したので、1.8.3 は配らずに 1.8.4 として出す(オーナー判断)。タグ `v1.8.3`(d78c55bd)は残るが、
Play の製品版には 10803 を出さず、App Store は 1.8.3 (10803) の審査を取り下げて同じ枠を 1.8.4 (10804) にし、
承認後に自動で公開する(オーナー判断)。1.8.3 の Web 版の PR(pixapps-landing#236)は使わない。

共有リンク: 結果の共有は `https://pixapps.ai/simple-games/share/<game-id>/` を配り、アプリが入っていれば
App Links / Universal Links でそのゲームが開き、入っていなければ共有専用 LP が開く
([共有リンク](architecture/share-links.md))。出す前のレビュー(6 観点・指摘ごとに反証確認)で、次を
オーナーの指示で直した:

- 公開の順番を門にする: landing #237 が本番に出て関連付けファイルを確かめるまで、1.8.4 をどの端末にも
  入れない(内部テストも)。Android 7〜11 は宣言した全ホストの検証が揃わないと Club の `/join` の
  App Links も外れ、次のアプリ更新まで戻らない
- pixapps.ai の assetlinks に、club.pixapps.ai と同じくアップロード鍵の指紋も載せる(CI の APK でも検証が通る)
- iPhone の 1.8.3 以前では LP の「アプリで開く」が Safari のエラーになる → 開かないときはアプリを
  更新するよう LP に書く
- 設定・Club・近くの対戦の画面で、コレクション行きや収録外のゲームのリンクが何もしなかった
  (1.8.3 からの穴)→ コレクションへ戻る
- ja の「Simple Games アプリ」の空白、ko の二人称「당신」
- 古い共有先(`/play/?game=`)を前提にした文書(WEB_VERSION.md・PRODUCT_PRINCIPLES.md・本書 §5.7)

1.8.3 として用意していた内容(以下)は、そのまま 1.8.4 に入る。

オーナーが 1.8.2 の後に main へ入れた 3 件(#318 Spider Solitaire の Spiderette 化と FreeCell の
見やすさ、#319 結果共有の盤面・場面の絵、#320 ホームのカテゴリの開閉)を 1.8.3 として出す。
iOS は 1.8.2 が審査待ちのままなので、オーナーの判断で審査を取り下げ、同じ版の枠を 1.8.3 (10803)
にして出し直す(iPhone の利用者は 1.7.2 から直接上がるので、新機能には 1.8.2 の内容も残す)。
出す前のレビュー(3 領域・指摘ごとに反証確認)で blocker はなく、次の 7 件をオーナーの指示で直した:

- Club: 104 枚の Spider の古い表を、Spiderette の表と同じ名前で並べて先に開いていた → 契約がもう作らない表を
  棚・チップ・既定のモード・メンバー画面・アルバム・記録帳から外す。1.8.2 の 104 枚のデイリーが「今日」に
  遊べる形で出ていた → 別の版の盤面の挑戦は「今日」に出さず、挑戦画面は「別の版で作られた挑戦」と出して
  Play を出さない。Codex のレビューで、外したことで自分の古い記録を消す道まで消えていた(PRODUCT_PRINCIPLES
  「自分の記録は、本人が自分で、1 件ずつ消せる」)→ 自分の行がある古い表は「自分の順位」の最後に
  「104 cards」と名前を付けて残し、開くとその表だけを Play なしで出して削除できる。自分の結果がある
  別の版のデイリーも「今日」に残す([club.md](architecture/club.md)「Spiderette への切り替え」・§6-0)
- ホーム: カテゴリを閉じたまま棚からピン留めを外すとフォーカスが先頭へ飛んでいた → 見出しのボタンへ
- 共有: クリック時に絵の描画が失敗したら、絵を外したカードを同じ呼び出しで描き直す(iOS 26.4 の
  シミュレーターの Safari では、解放済みの blob URL から読んだ SVG を後で描いても失敗しないことを確認。
  iOS 15 は未確認なので保険として残す)。Chain Territory の絵で駒の色が抜けていた(ショートカットの
  アイコンも)→ 色のトークンを解決。英語ほか 9 言語の盤面の見出し「Your board」→「This game’s board」
- FreeCell: 横向きで幅 900px 以上では帯をカード幅の 36%(32px 以上)にし、配った直後の盤が収まる
  幅を高さから決める(オーナーが案 2 を選択。[FREECELL_RULES.md](FREECELL_RULES.md) §12)

- [x] `pnpm verify:changed --base origin/main`(lint・型・関係するテスト)
- [x] FreeCell の配った直後の盤を Web 版のビルドで計測(17 サイズ × 4 状態)
- [ ] 内部テスト / TestFlight の 1.8.4 で、1.8.2 の Spider の途中の局がある端末を更新して、起動・
      Spider のホーム(続きからが出ない・統計は 0)・新しい配札を確認
- [ ] iPhone で結果の共有に絵が付くこと(盤面のゲーム 1 本と場面のゲーム 1 本)
- [x] リリースノート: Spider の古い途中の局と統計は端末に残るが引き継がれないことを書く(オーナー判断)。
      1.8.4 は共有リンクの 1 行を足す(オーナー判断。Play は 500 字に収めるため「見出しにアイコン」を落とす)
- [x] App Store: 1.8.2 の審査を取り下げ、版を 1.8.3 / 10803 にして再提出(2026-11-08。1.8.4 で置き換える)
- [x] landing #237 を本番へ出し、`/.well-known/assetlinks.json` と `/.well-known/apple-app-site-association` が
      200・リダイレクトなし・`application/json` で新しい項目を含むこと、ネイティブで遊べる全ゲーム ID の
      `/simple-games/share/<id>/` が 200 であることを確かめる(2026-11-08。80 本すべて 200。Google の
      `assetlinks:check` も pixapps.ai・club.pixapps.ai とも `linked: true`)
- [x] Apple の CDN(`https://app-site-association.cdn-apple.com/a/v1/pixapps.ai`)が
      `8XR3LLAS54.com.pixapps.simplegames` を返してから iOS 1.8.4 を審査に出す(承認後に自動公開のため)
- [x] App Store: 1.8.3 (10803) の審査を取り下げ、同じ枠を 1.8.4 / 10804 にして再提出(2026-11-08、審査待ち・
      承認後に自動公開。→ 2026-11-10 にリジェクト、iOS は 1.8.5 で出し直す — 上の 2026-11-11 の節)。Play: 製品版へ 10804(オーナーが公開。リリースノート 17 言語を API で読み戻して一致)
      (10803 は出さない)
- [x] 1.8.4 の Web 版を Publish してマージ(pixapps-landing#238。最初の Publish は共有ページの生成後に React の
      後片付けが `window` の消えた後に走って落ちた → 同じ PR で直した。#236 は閉じた)
- [x] 実機(Android): Play から入れた 1.8.4 で、メッセージアプリから開いた共有リンクがそのゲームを開く
      (2026-11-08、オーナーが確認。端末の機種・OS の版と、アプリが起動中だったかは記録していない)
- [ ] 実機(Android): 残り — メール・Chrome から開いた共有リンク、起動中・未起動の両方、
      `adb shell pm get-app-links com.pixapps.simplegames`(Android 12 以上)/
      `adb shell dumpsys package d`(11 以下)で pixapps.ai と club.pixapps.ai が verified。Club の招待リンクも開く
      (2026-11-08、エミュレータ(Android 17)に CI のリリース APK を入れて確認済み: 両ホスト verified、
      共有リンクの未起動・起動中とも Sudoku / Minesweeper が開く、`/join` はアプリ、`/play/?game=` は Chrome)
- [ ] 実機(iPhone): 1.8.4 で共有リンクがそのゲームを開く。LP の「アプリで開く」。Club の招待リンクも開く
      (iOS の 1.8.4 は出ないので、1.8.5 で確かめる)

## 2026-11-07: 1.8.2(新しい Nearby 14 本の接続修正)

1.8.1 の実機確認で、Hearts〜Indian Rummy の 14 本が Bluetooth / Wi-Fi とも接続できないとオーナーが報告。
native 側の発見 label の受理範囲が Ludo(0x8E)で止まっていたのを 0x9C へ上げた
([近隣対戦の契約](architecture/nearby-multiplayer.md) 冒頭の 2026-11-07 節)。1.8.1 の内容はそのまま含む。

- [x] Pixel 9 Pro / iPhone 11(修正版 debug ビルド同士)で Bluetooth・Wi-Fi、両方向の host、2 席・4 席の開始
- [ ] 1.8.2 の内部テスト / TestFlight ビルドで、14 本のうち数本を両端末で再確認
- [x] リリースノート: 新しい 14 本を Bluetooth で遊ぶには両方の端末を 1.8.2 以降へ更新(新機能・説明文に記載)
- [x] オーナーの動作確認(1.8.2 の内部テスト / TestFlight、2026-11-07)→ 本番リリースの指示
- [x] ストア文面: オーナーの依頼で Codex(xhigh)が改稿し、照合後にオーナーが確定(サブタイトルは数独・ソリティアを残しトランプを足す、
      Texas Hold'em は冒頭に出さない)。英語の正文は store/listing.md。en / ja と 12 言語を ASC の 1.8.2 下書きへ書き込み、読み戻しで一致を確認
- [x] 題名 5 本(Ridge Cannons / Fleet Search / Chain Territory / Frost Route / River Cargo)の商標DB・両ストア調査: すべてそのまま(各 RULES「名称」)
- [x] 年齢区分(Apple): オーナー判断「正直に申告」。`gamblingSimulated` を NONE → INFREQUENT_OR_MILD(ASC 上の区分は 12+ のまま。
      新方式では 13+、オーストラリアは R 18+)。現金の賭け・景品・ルートボックスは「なし」のまま
      (2026-11-11 追記: iOS 1.8.4 はこの 2 本を理由に Guideline 2.3.6 でリジェクトされた。iOS は 1.8.5 で 2 本を外し、
      NONE に戻す — 冒頭の 2026-11-11 の節。模擬ギャンブルの申告が残るのは Google Play だけ)
- [ ] 年齢区分(Google Play): IARC 質問票を再回答し、模擬ギャンブル「はい」(現金・景品「いいえ」)。PEGI 18 見込み・オーストラリア R 18+。
      EEA・英国・オーストラリア・ブラジルなどで未成年に届かなくなる可能性をオーナーは承知の上で採った。算出結果で対象年齢と広告設定を確認(オーナー)
- [ ] AdMob: Gambling & betting の広告カテゴリを除外していることを管理画面で確認(Play のポリシー上、模擬ギャンブルを含むアプリには出せない。オーナー)
- [ ] App Store の審査提出、Play 製品版への公開(オーナー)、landing の Publish とマージ(ストア公開と同時)

## 2026-11-07: 1.8.1(Frost Route / River Cargo の正式収録)

オーナーが次のリリースの実機確認のため、Android内部テストとiOS TestFlightの準備を依頼し、
Web先行のFrost Route / River Cargoを正式収録へ変更するよう指示した。コード上は正式80本・Nearby28本。
1.8.0以降のmainの変更(Formation Fireの面ごとの変化・Indian Rummyの手札ドラッグ)も含む。

- [ ] 2本の題名の商標DB・両ストア調査(各RULES「名称」。正式収録時点で未実施)
- [ ] 内部テスト/TestFlightの実機で2本の開始・再開・完了・統計、BETA表示が出ないこと
- [ ] 公開Webの保存(2本とも採取済み)を持つ端末相当で更新後も記録が残ること
- [ ] ストア提出時に掲載を80本へ更新

## 2026-11-05: トランプ6本とカード意匠

コード上は正式78本・Nearby28本。実装・検証の記録は
[作業記録](plans/2026-11-05-six-card-games.md)、規則は新6本のRULES、意匠は
[CARD_DESIGN](CARD_DESIGN.md)。オーナーは人物画なしのシンプルなカードを選択した。
実装後にオーナーがデザインを承認し、Web公開・Android内部テスト・iOS TestFlightへの
リリースを明示依頼した。配布版は1.8.0 / 10800。ストア本番公開は今回の対象外。
進行と実際の配信証跡は [配布記録](plans/2026-11-06-card-release.md)に残す。

- [ ] 追加6本をiOS/Androidの実機でBLEおよび同一LANで開始・完了・切断復帰
- [ ] 最新成果物で4席/2席、人間/CPU交代、非公開手札、画面回転と広告予約を確認
- [ ] ストア提出時に掲載を78本/Nearby28本へ更新し、下記年齢質問票を実際の内容で再回答
- [ ] 実機での表示・音声読み上げ・翻訳の未確認範囲を各RULESに沿って確認

### 年齢区分の準備(公式情報を2026-11-05に確認、設定の送信は未実施)

この実装には現金、購入チップ、換金、賞品がないが、ポーカーとブラックジャックの
模擬ギャンブル要素は存在する。無料という理由で「なし」と回答しない。
Appleは質問票から区分を算出し、模擬ギャンブルの頻度と地域によって区分・要件が変わる。
豪州では模擬ギャンブルにR18+、韓国ではFrequent/Intenseの場合RCNが必要とされている。
このコレクションへの最終適用は提出時の質問票と審査で確認する。
[Appleの区分と定義](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/)、
[質問票の設定方法](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating/)。

Google Playは質問票の回答に影響する内容・機能変更時に再回答を求める。各地域の区分は
質問票から各評価機関が決める。模擬ギャンブル、既存の任意チャット、広告の事実を反映し、
算出結果に合わせて対象年齢と広告設定を確認する。特定の年齢区分の維持は約束しない。
[Google Playのコンテンツレーティング要件](https://support.google.com/googleplay/android-developer/answer/9859655)。

審査向け説明案:「Texas Hold'emは開始時1000チップ、Blackjackは1ハンド10点の独立した
ラウンドです。点数・チップはゲーム内のみで、購入、換金、現実の賞品への交換はできません。
CPU戦はオフライン、対人戦は近隣Bluetooth/同一Wi-Fiのみで、新6本にチャットはありません。」

2026-11-11 追記: iOS アプリは 1.8.5 からこの 2 本を出さない(冒頭の 2026-11-11 の節、
[PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「iOS で出さないタイトル」)。この節の年齢区分と審査向け説明案は、
これから先は Google Play にだけ当てる。App Store は模擬ギャンブルを NONE にし、審査メモには 2 本を提供しないと書く。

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

- [x] 公開済みWebビルドの保存24件を7本の `storage/releasedRecords.json` に採取。
      pixapps-landing `acbab6da` (Simple Games `64b934c`)の成果物をlocalhostでUI操作し、外部通信はCSPで停止。
      現行コードでfixtureを作っていない。3カードゲームの既存readerは再開時のeventだけを初期化し、盤面・手札・進行は維持する。
- [x] 型検査・変更ファイルのLint、Native/Webビルド、容量・原則・Nearby隔離・Web専用コード分離チェック。
- [x] スコープ検証は280ファイル・5193件を実行。保存readerと配色テストの期待値を修正し、
      失敗ケース28件を単独再実行して成功。保存互換・配色の23件も全件成功。
      時間制限超過の再確認ではCLIの待ち時間を広げ、製品コードとリポジトリの時間制限は変えていない。
- [ ] iOS↔Android、BLEと同一LANで追加8本の開始・終了・切断復帰を確認
- [ ] 4席カードゲームで他人の手札が表示されず、人間↔CPU交代後も同じ席を継続
- [ ] 7本の既存Web保存の読込・再開を実機で確認。保存schemaの変更は移行を必須とする
- [ ] 既存の名称確認・翻訳レビューの未実施項目を各RULESに沿って確認
- [ ] リリース時に72本／Nearby22本のストア掲載、landingのベータ分類を更新

Google Play への公開前に、この順で確認する。
**チェックが通らない項目を「たぶん大丈夫」で飛ばさない。**
実施していない検証を成功扱いにしないこと([PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md))。

## 2026-10-31: 題名 2 本の改名とストア申請(1.7.1 → 1.7.2)

製品オーナーが 1.7.1 の実機確認を終え、ストアへの申請を指示した(2026-10-31)。2026-10-29 の節に残っていた「題の商標・
両ストアの検索 — 9 本」を、申請の前に調べた(オーナーの選択「先に Claude が検索」)。両ストアの検索(iTunes Search API の
US・JP、Google Play)と商標(米国 USPTO、日本 J-PlatPat、WIPO。EUIPO / TMview はつながらなかった)で、Unblock Puzzle /
Gem Swap / Pipe Link / Bounce Up / Echo Pads / Make the Target / Tangram の 7 本は低リスクでそのまま使う。2 本は高リスクだった:

- **Invaders**(日本語「インベーダー」): タイトーの標準文字商標「ＩＮＶＡＤＥＲＳ」(登録 5059572、区分 9・28・41、2027-07-06 まで)を
  J-PlatPat で直接確かめた
- **Overtake**: Kwalee の同名・同ジャンルのレースゲーム「OverTake」(両ストア、Play 500 万以上)、IGS の米国登録(区分 9 のゲーム
  ソフト、図案化)、EU・フランスのゲームを含む登録、日本の KADOKAWA「オーバーテイク！」(区分 9・28・41)

どちらも別の検証役 2 体ずつに反証させ、事実は覆らなかった(法的な判断ではない)。製品オーナーの判断で 2 本とも改名し、候補を同じ方法で
調べて **Formation Fire**(旧 Invaders)と **Road Weave**(旧 Overtake)に決めた。どちらも両ストア・USPTO・J-PlatPat・WIPO で
同じ名前は見つからなかった。

- [x] 変えたのはプレイヤーに見える題(14 言語の `invadersName` / `overtakeName`、registry の `title`)と、題を含む盤の読み上げラベル
      (`overtakeBoardLabel` の 14 言語、`invadersBoard` の en・ja)だけ。ほかの 12 言語の `invadersBoard` はその言語の普通名詞
      (「Angreifer」「invasores」など)なので変えていない。id・保存キー(`iv.*` / `ot.*`)・CSS の起点・ファイル名は変えていないので、
      保存データは移行なしで読める。ルール文書の冒頭に改名の注記、README・BRAND・title-accent・storage-keys の表と掲載文の正本を新しい題にした
- [x] iOS は 1.7.2 / 10702。1.7.1 の Bluetooth の修正と i18n の門はそのまま入っている
- [ ] 1.7.2 の題が両 OS の実機のホーム・ゲームのホーム・結果画面・共有で新しい名前になっていること
- [x] ストア: App Store の 1.7.2 に de / es-ES / fr-FR / id / pt-BR / tr / vi の iPhone 6.9"・6.5" のスクリーンショット各 8 枚
      (pixapps_strategy `tools/simple-games-screenshots` のデッキ。en / ja はすでに同じデッキ)、14 ロケールの説明文・プロモーション文を
      65 本と近くの対戦 14 本に、新機能を 1 行(「新しいゲームを20本追加し、全65本になりました。」の各言語)。Play は 17 言語の
      説明文に 20 本を足して 65 本に(4000 字を超える言語は約束でない文を削った)、fr / id / pt-BR / pt-PT / tr / vi に電話の
      スクリーンショット各 8 枚。英日以外の書き換えた行は、原文を見せない逆翻訳で数字と意味を確かめた
- [ ] Play の掲載文とスクリーンショットの反映は、製品版 1.7.2 のリリースを審査に出すのと同時(先に出すと未公開の 20 本を書くことになる)

## 2026-10-31: Bluetooth の近くの対戦で落ちる(1.7.0 → 1.7.1)

1.7.0(10700、タグ `v1.7.0` = e6297715)の内部テスト版で、製品オーナーが報告した: Android で「近くの対戦」の
接続方法を Bluetooth にすると、募集しても集まりを探してもアプリが落ちる。同じ Wi-Fi なら両方動く。iOS は両方動く。
原因は #292 で入れた R8 の最適化(`proguard-android-optimize.txt`)。Capacitor の consumer rules は注釈の付いた
クラスとメンバーを残すが、注釈の型そのものは残さない。最適化は、注釈の型の実体がプログラムのどこにも作られない
(実行時にリフレクションで作られる)ので、その型の値を常に null とみなし、`Bridge.getPermissionStates` の中の
`annotation.permissions()` を `throw null` にした。権限を確かめる処理はすべて落ちる。Bluetooth は
BLUETOOTH_SCAN / ADVERTISE / CONNECT を確かめるので落ち、Wi-Fi は権限を確かめないので落ちなかった。
1.6.x は `-dontoptimize` だったので起きていない。1.7.0 のバイナリではアプリが使う経路のうち Bluetooth だけが
該当する(JS から `checkPermissions` / `requestPermissions` は呼ばない。Filesystem は Cache ディレクトリでは権限を確かめない)。

- [x] 再現: CI の 1.7.0 の release APK を Android 17 エミュレータ(Pixel 7、Bluetooth / BLE あり)に入れ、
      「近くの対戦相手を探す」で Bluetooth のまま「集まりを探す」を押すと `NullPointerException` で落ちた。
      AAB に入っている mapping で `com.getcapacitor.Plugin.getPermissionStates` の 19 行目 = `Bridge.java:1223`
      (`for (Permission perm : annotation.permissions())`)。dexdump で、出荷した dex のこのメソッドが
      `getPluginHandle()` のあと `const/4 v0, 0; throw v0` だけになっていることを確かめた
- [x] 修正: `android/app/proguard-rules.pro` で Capacitor の注釈の型 6 つ(`CapacitorPlugin` / `Permission` /
      `PermissionCallback` / `ActivityCallback` / `PluginMethod` / `NativePlugin`)を `-keep @interface` で残す。
      `.github/scripts/check-android-artifact.sh` が R8 の mapping でその 6 つが名前を変えられていないことを見る
      (1.7.0 の mapping では `CapacitorPlugin -> n3.b` などに変わっていて、この検査は落ちる)
- [x] 修正後のビルド(手元の `assembleRelease`、R8 最適化あり、debug 鍵で署名。APK の sha256 `35227846…`)を
      同じエミュレータに入れた。dex の `getPermissionStates` は元の処理(166 命令。`permissions()` / `strings()` /
      `alias()` を呼ぶ)に戻った。Bluetooth で「集まりを探す」を押すと「付近のデバイス」の許可ダイアログが出て、
      許可すると探索が始まった(`@PermissionCallback` の経路も動く)。Gin Rummy の「誰かと遊ぶ」から Bluetooth で
      募集すると「参加申請を待っています…」になった。どちらも落ちず、crash バッファは空。成果物検査
      (`check-android-artifact.sh off`)も通った
- [ ] 2 台での Bluetooth の接続と対局(エミュレータ 1 台では相手がいない)。実機(Pixel・Samsung)で、
      内部テストに出す 1.7.1 の署名済みビルドを使う
- [ ] Android 11 以前(BLE に位置情報の権限を使う経路、`legacyLocation`)。同じ `getPermissionStates` を通るので
      直っているはずだが、端末では見ていない
- [x] 1.7.1(10701)を出す(製品オーナーの指示「記録して1.7.1へ」、2026-10-31)。1.7.0 との差は、この修正・
      [PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md) のオーナーキーの記述・高リスクキーの門の 48 件(§5.18)だけ。
      10700 は Play の内部テストに上がったので同じ versionCode は使えない。iOS はコードの変更が無いが、タグと
      同じ版にするため 1.7.1 / 10701 にした(`ios-version.mjs check --tag v1.7.1`)。1.7.0 の各節の未了の項目は、
      1.7.1 の候補で確かめる

## 2026-10-31: Android の文字の倍率の上限(1.7.0)

2026-10-31 のオーナー判断。`MainActivity` が WebView の文字の倍率を `min(端末の倍率 × 100, 100)` にする
([PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「Android の文字の倍率」。計測は
[plans/2026-10-30-android-os-text-size.md](plans/2026-10-30-android-os-text-size.md))。同じ日のオーナー判断で
1.7.0 に入れる。ネイティブの変更なので、1.7.0 の候補でここを確かめ直す。

下の `[x]` は 2026-10-31 に、debug ビルドを Pixel_7 のエミュレータ 1 台(Android 17・WebView 148・日本語)に入れ、
フォントサイズを `adb shell settings put system font_scale` で変えて確かめた結果。ビルドは 2 つで、同じ手順を
流して同じ結果だった: 上限を入れた最初のビルド(PR #297 に統合する前の別ブランチ。APK の sha256 `988837bf…`)と、
PR #297 に統合した 379ec29e のビルド(`e99ee465…`)。release ビルド(R8 で縮小)・実機・設定アプリからの操作・
WebView の下限(Chromium 88)では見ていない。端末での確認は、出す版ごとに §4 で行う。生データと写真は
リポジトリに入れていない。

- [x] `assembleDebug`(JDK 21)が通る。`check-principles.sh` §9 が緑。
- [x] エミュレータの debug ビルドで、フォントサイズ 100%・130%・200% のとき
      `getComputedStyle(document.documentElement).fontSize` が 16px(倍率込みの値。上限のない 10/30 の計測では
      130% で 20.8px だった)、85% のとき 13.6px。起動し直した 4 回(100%・130%・200%・85%)、開いたまま変えた
      4 回(130%・200%・85%・100%)、ホームに出て 200% にして戻った 1 回の計 9 回(ビルドごと)で、100% 以上の 7 回は 16px、
      85% の 2 回は 13.6px。最初の 100% と比べて、100% 以上のほかの 6 回は、測った 99 項目(うち文字の倍率で
      変わりうるのは 61)が時刻を除いて同じ
- [x] アプリを開いたままフォントサイズを変えても上の値になる(アクティビティが作り直される)。開いたまま変えた 4 回と
      ホームに出て変えた 1 回は、どれも同じ pid のまま新しいページが読み込まれていた(作り直しは pid とページから
      読んだもので、dumpsys や logcat は見ていない)。130% のまま画面の大きさを 360×640 に変えたときは、同じページの
      まま 16px だった。これは倍率が元に戻らないことを示すだけで、`onConfigurationChanged` での当て直しが効くことは
      示さない(この変更で fontScale は変わらないので、呼ばれなくても同じ結果になる)
- [x] 130% の 360×640 で、Sudoku の 9 行が見え、FreeCell の Q が O に見えない(計測で崩れた例)。Sudoku・FreeCell・
      Number Match のホームにあるモードのボタン 9 つ(各 3 つ)のプレイ画面を、100%・130%・200% で撮って測った。
      画面写真は、ステータスバー(y < 111px。時刻とアイコンが端末のフォントサイズで変わる)より下が、7 モードで
      ピクセル単位まで 100% と同じ。残る FreeCell の 2 モードは回ごとに配り直した札の並びだけが違い、同じ配りどうし
      (前の回の「新しい配札」と次の回の「続きから」)はピクセル単位まで同じ。重なり・はみ出し・上部バーの高さなどの
      計測値も 100% と同じ(盤の中の切れは見ない値なので、決め手は写真)。統合後のビルドでは Sudoku の盤が正方形
      (0ade02e2)で、130%・200% とも 9 行が見える。上限のない 10/30 の 130% では、Sudoku の
      8・9 行目が見えず(8 行目は上端がわずかに出るだけ)、重なった札の Q が O に見えていた。ただし 10/30 は別の
      APK(`bc4ca653`)で、同じビルドから上限だけ外した対照は取っていない。ほかの 62 本(130% で崩れた 14 本のうち
      11 本を含む)と、411×914 のゲーム画面は撮っていない
- [ ] 実機(Pixel と Samsung)のいちばん大きいフォントサイズで、上と同じ。設定アプリから変えたときも見る。
- [ ] 1.7.0 の候補(署名済みの release ビルド、R8 で縮小)で、上の 3 項目を確かめ直す。

## 2026-10-29: 1.7.0／10700 — Web 先行公開 20 本の正式収録

製品オーナーの指示(2026-10-29):「Web版のベータのゲームも十分検証取れました。ベータを外して、次バージョンで
リリースしましょう。1.7.0です。」 対象は registry で `channel: 'web-beta'` だった 20 本すべて —
Unblock Puzzle / Snake / Loop Puzzle / Bridges / Peg Solitaire(No. 42〜46)、Gem Swap / Pipe Link /
Bounce Up / Echo Pads(No. 48〜51)、Overtake / Make the Target / Tangram(No. 52・53・56)、Light Grid /
Color Flood / Three Peaks / Knight's Tour(No. 57〜59・61)、Invaders / Paddle Rally / Hanoi Towers /
Maze Escape(No. 62・64〜66)。Falling Blocks(No. 63)は 2026-10-29 に先行公開から取り下げており
(`'in-development'`)、対象外。registry は正式収録 65 本・先行公開 0 本・実装中 1 本になる。
1.7.0 には main の #291(4 席 Ludo)・#292(R8)・#293(ホームのアイコン)・#294(More from PixApps)・
#295・#296 も入る。2026-10-28 に本番版として予定した 1.6.3 は採番されていない(`v1.6.3` のタグは無い)ので、
これらは 1.7.0 が最初の本番版になる(各節の未了項目はそのまま)。2026-10-31 のオーナー判断で、Android の
文字の倍率の上限(上の 2026-10-31 の節)も 1.7.0 に入る。

- [ ] 基準 1(直近 2 週間の安定稼働)。**未達 — 製品オーナーが明示的に免除した**(上の指示)。Web 版での
      配信開始は 42〜46 が 2026-10-19、Make the Target / Tangram / Overtake が 2026-10-22、47〜51 の 4 本と
      57〜66 の 8 本が 2026-10-23 で、2026-10-29 時点の経過は 10 / 7 / 6 日([WEB_VERSION.md](WEB_VERSION.md)
      「先行公開」)。基準そのものは変えない
- [ ] 基準 2(滞在時間)。**確認した記録は無い。** 収録の根拠は上のオーナーの判断
- [x] スキーマ凍結。20 本の `games/<id>/storage/releasedRecords.test.ts` を作成した(121 テスト)。payload は、公開中の
      Web ビルド(pixapps-landing `dcb9a887` の `public/simple-games/play` — このリポジトリの `1fb236b` のビルド)を
      127.0.0.1 で配信し、外部への通信をすべて止めたヘッドレス Chromium で**実際の入力だけ**(クリック・キー・ポインタ)で遊んで
      保存されたもの。ストレージへの書き込み・時計の差し替え・アプリ内部の呼び出しは無い。各ファイルの冒頭に操作の手順と、
      採れたキー・採れなかった状態(例: Snake の盤面全消し、Invaders の 20 面クリア、Overtake の 4 面以降)を書いた。
      20 本とも今の読み込み経路は公開版の保存を 1 件も拒まなかった。作成とは別のエージェントが、(1) リテラルが採取した値と
      バイト単位で一致すること、(2) 採取スクリプトに書き込みや内部呼び出しが無いこと、(3) payload を 1 か所壊すとテストが
      落ちること(計 200 件以上の突然変異。落ちなかった Snake の 2 件は値の検査を足して塞いだ)を確かめた。
      `ls apps/simple-games/src/games/*/storage/releasedRecords.test.ts` は 39 本
- [x] registry の 20 本から `channel: 'web-beta'` を外した。`app/gameChannel.test.ts` の golden は
      先行公開 0 本・正式収録 65 本。`gameKeys.test.ts` は注釈だけを「凍結」に直し、キーの値は変えていない。
      実在のベータ作品を前提にしていたテスト 3 件(CollectionHomeScreen / WebBetaNotice / webRoute)は
      合成のベータ作品で仕組みを検査し続ける形にした。`WebBetaNotice` の要素は 2026-10-02 の 11 本と同じく
      画面に残す(`channel` が無ければ何も描かない — `src/test/webBetaNoticeWiring.test.ts` 冒頭)
- [x] README の収録表へ 20 本を移し、ストア掲載文(`apps/simple-games/store/listing.md`)を 65 本に更新した。
      **Console / App Store Connect への反映は 1.7.0 の公開と同時で、人間の作業**。ガイドは 20 本とも無いので
      `PUBLISHED_GAME_IDS` は変えない(「詳しく見る」は出さない)
- [ ] landing(`pixapps-landing`)の `tests/ui.test.js` で 20 本を `WEB_BETA_GAME_IDS` から `LANDING_GAME_IDS` へ
      移し、`public/simple-games/index.html` にカードを足す。landing の PR で対応する(マージまでチェックしない)。
      練習セット([PUZZLE_PRACTICE_SET.md](PUZZLE_PRACTICE_SET.md))の 5 本は含まないので、practice ページは対象外
- [ ] 各ルール文書が「正式収録の前に」と書いていた確認と、製品オーナーの確認待ちの暫定は、**未了のまま収録した**
      (各文書の冒頭の注記。製品オーナーの判断で収録 — 上の指示)。主なもの: - (2026-10-31 に実施。7 本はそのまま、Invaders と Overtake は改名 — 上の 2026-10-31 の「題名 2 本の改名」の節)
      題の商標データベースと両ストアの検索 — **9 本**: Unblock Puzzle(「Unblock」は既存作と共有する語 —
      冒頭「題の確認」)/ Gem Swap / Pipe Link / Bounce Up / Echo Pads / Overtake / Make the Target / Tangram /
      Invaders(名称・商標の確認)。**題の確認はストアに名前を書く前の事項なので、掲載文を Console / App Store
      Connect に反映する前に製品オーナーの判断が要る** - 規則・比較対象の出典の確認: Make the Target(§14 — 出典と閲覧日、ストア掲載の前)、Gem Swap(特殊宝石・
      レベルマップ・時間制のモードの記述) - スキーマ凍結の前にそろえるはずだった数え方: Pipe Link の `pn.stats` でデイリーを `medium` に混ぜない規則
      (§8、暫定)と、Tangram のデイリーを Medium の行に数えるか(§12 のまとめ 3)。**凍結したので、
      変えるなら移行になる** - Tangram の確認待ち(§12 のまとめ): 影絵の名前(v1 は番号だけ)・結果カードの第一ボタン・伝統図形・
      木目の改訂で残った問い。Echo Pads の「直前と同じ列を避けるか」。Unblock Puzzle の木目の見た目の選択 - Overtake と Tangram の Phase 0(実機試作)、Bounce Up と Overtake の横向きの実機での見直し、Gem Swap の
      360×524 の窓での実測と実機の 1 局 - [GAME_LIFECYCLE.md](GAME_LIFECYCLE.md) の暫定の例外(製品オーナーの確認待ち): Bridges / Loop Puzzle /
      Unblock Puzzle の読み込み時の再証明と、Overtake のループの中の `planLane`(30 Hz)
- [x] iOS の `MARKETING_VERSION` 1.7.0 / `CURRENT_PROJECT_VERSION` 10700。Android の versionName / versionCode は
      タグ `v1.7.0` から決まる(10700)
- [x] 2026-10-29、このブランチの debug APK(versionName 1.7.0-debug / versionCode 10700)を Android 17 エミュレータ
      (Pixel 7、日本語)に入れ、20 本それぞれをホーム画面ショートカットと同じ Intent(`?game=<id>`)で cold start した。
      20 本ともコレクションに戻されず、そのゲームの画面が開いた(Quick Rules が 19 本、Snake はホーム)。Quick Rules を
      進めて盤面まで確かめたのは 10 本。logcat の JS エラー(Uncaught / TypeError / ChunkLoadError / 動的 import の失敗)は
      0 件。画面は巡回とは別のエージェントがスクリーンショットで独立に確認した。BETA 表示が出ないことは Snake のホームと
      コード(`WebBetaNotice` は native かつ `channel` 無しで何も描かない)で確認しただけで、19 本のホーム画面では見ていない。
      **実機・iOS・低スペック端末・終局までのプレイは未確認**
- [x] その巡回で見つかった崩れを直した: 57〜66 の組(Color Flood / Light Grid / Invaders / Hanoi Towers / Maze Escape、
      Falling Blocks も同じ)の Quick Rules は主ボタンが幅いっぱい(`btn-big`)で、「戻る」が 1 文字ずつ縦に折れ、主ボタンと
      接していた(Web 版でも同じ)。`ui/styles.css` の `.tutorial-actions > .btn-big` だけを変え(残りの幅を取る・左に 12px)、
      Web ビルドの 320 / 390 / 412px × ja / de / id / vi / th で「戻る」が 1 行・はみ出し無し、`btn-big` を使わない
      ゲーム(Sudoku で計測)は寸法が変わらないことを確かめた。修正後のエミュレータでの再確認はしていない
- [x] アプリのバナー枠と重ならないこと(ADS_POLICY「ゲーム盤・操作ボタンに重ねない」)。同じ debug APK で 20 本の
      プレイ画面を 2 サイズ(Pixel 7 の 411×914 と、`wm size` で作った 360×640)で測ると、盤の高さを画面の高さから
      計算する 4 本が Web の広告予約(116px)しか引いておらずアプリのバナー枠に潜っていた — Overtake の ▼(360×640 で
      全体が枠の下、Pixel 7 でも 7px)、Bounce Up の ◀ ▶(44px)、Snake の下ボタン(16px)、Color Flood の戻す(39px)。
      うち 3 本は盤が上のヘッダーのアイコンにも重なっていた。Three Peaks はゲーム画面に `BannerSlot` が無かった
      (アプリで広告枠が出ない)。各ルール文書が「正式収録のときに式へ足す」と先送りしていた作業。**直した**:
      `BannerSlot` が確保中だけルートに `data-sg-app-banner` を立て、`ui/styles.css` がそのとき
      `--sg-app-banner-reserve`(最悪ケース 90px + 下端のセーフエリア — Web の 116px と同じ考え方で、広告の読み込みで
      盤の大きさが変わらない)を出す。4 本の式がそれを引き、Three Peaks に `BannerSlot` を足した。再測定で 20 本 × 2 サイズとも
      重なり 0・ヘッダーへの重なり無し。Web ビルドは 360 / 390 幅の各高さで公開ビルドと寸法が同じ。実際の広告(90px まで
      伸びる場合)は描かれていないので、伸びた状態は計算でしか確かめていない。**残り(この版では変えない)**: Hanoi Towers /
      Invaders / Light Grid / Maze Escape / Paddle Rally は `BannerSlot` がスクロールする `.game-content` の中にある
      (測った 2 サイズでは収まった)。2026-10-25 以前に収録したゲームの一部は 64px の枠を定数に含めており、広告が 90px まで
      伸びると最大 26px 足りない可能性がある(未測定)。中央寄せの列は枠が伸びると最大 13px 上へ動く(全ゲーム共通の既存の挙動)
- [x] **2026-10-29 追記: 正式収録 65 本すべてを測った**(上の「残り」の 2 つ)。この版の debug APK を Android 17 エミュレータ
      (Pixel 7、日本語)で、各ゲームのホームのモードのボタンを 1 つずつ押してプレイ画面を開き(「誰かと遊ぶ」は 2 台が要るので除く)、
      411×914(ノッチ 52px)と `wm size` の 360×640(ノッチ 37px)で、枠を 64px と、手で伸ばした 90px の 2 通りにして WebView の
      DOM を CDP で測った。見たのは (1) 枠の上端より下にある盤・ボタン・文字、(2) 上部バーの下端より上へ出た盤、(3) 上部バー・
      盤の領域・操作バーのどれかから隣へはみ出した中身(スクロールする領域の中は除く)。**修正前**(全 65 本・2 サイズ):
      枠の下に潜っていたのは Bubble Pop(411×914 でも 28 / 54px、360×640 で発射台ごと 88 / 114px)・Water Sort(360×640 の
      チューブ 7 本以上で 43 / 56px、上部バーにも 101px)・Memory Match(360×640 で 2〜6 / 15〜19px)・Yacht(360×640 の 90px で
      7px)・Light Grid(360×640 で 3 / 29px — 枠がスクロールする中身の中にあった)。上部バーに食い込んでいたのは Block Puzzle
      (12 / 25px)・Gomoku(6 / 19px)・Dots and Boxes(0 / 13px)・Reversi(0 / 11px)・Unblock Puzzle(0 / 4px)、いずれも
      360×640。Water Sort はチューブの幅の式が列間 10px で、実際の 12px より狭く見積もるため、幅の足りない棚が 3 段に折れていた
      (Web 版でも同じ)。**直した**(どれも各ゲームの CSS、`:root[data-sg-app-banner]` の下だけ): 盤の上限にノッチと
      `--sg-app-banner-reserve` を引く(Bubble Pop・Water Sort・Yacht・Reversi・Gomoku・Dots and Boxes)、64px の枠を数えていた
      見積もりを 90px で数え直す(Memory Match・Block Puzzle・Unblock Puzzle)、Water Sort の列間を 12px で数える。`BannerSlot` は
      スクロールする `.game-content` の外へ移した(Light Grid・Hanoi Towers・Invaders・Maze Escape・Paddle Rally — Color Flood と
      同じ形。Light Grid は文書どおり盤を縮めず、360×640 では遊ぶ領域が 64px の枠で 3px、90px の枠で 29px スクロールする)。**修正後の再計測**: 65 本・2 サイズ・
      64 / 90px のすべてで、枠の下・上部バーの上・隣へのはみ出しが 0px。Web ビルドは触った 21 画面を 360×640 / 390×844 / 412×915 ×
      広告予約あり / なしで変更前のビルドと突き合わせ、寸法が同じ(違いは乱数の盤のアイコンと文字幅だけ)。ゲームごとの表と方法は
      [plans/2026-10-29-app-banner-strip-audit.md](plans/2026-10-29-app-banner-strip-audit.md)。**確かめていないこと**: 実際の広告(エミュレータは描かない — 90px は手で伸ばした枠)、実機・iOS・
      他の画面サイズ・各ゲームの途中の局面(手札が増えた後など)、Nearby の画面。**Web 版に残る重なり**(この時点では変えなかった): 公開版の
      Bubble Pop は 360×640 で盤の下半分とトレイが、390×844 でもトレイが 116px の広告予約の下にあり、Water Sort は 360 / 390 幅で
      デイリーの棚が 3 段に折れて戻す・ヒントが画面の外に出る。→ 2026-10-31 のオーナー判断で 1.7.0 に入れて直した(下の
      2026-10-31 の「Bubble Pop と Water Sort」の項)
- [x] ADS_POLICY「盤面は決して動かない」と、枠が 64px より伸びたときに盤が上へ動くこと。**製品オーナーの判断(2026-10-30): 文言を
      直す。** 枠はゲーム画面に入るたびに 64px から作り直され、プラグインが `resumeBanner` のたびに高さを知らせるので、広告が 64px より
      高い端末では入るたびに動く。盤そのもの(触れる要素の範囲)で測り直すと、下の大きさの修正の後の 411×914 で、65 本・全モードとも枠が
      64 → 90px に伸びると 51 本が 13px、4 本(Quick Math・Hit and Blow・Gem Swap・Dominoes)が 26px 上がり、9 本は動かず、Scopa は
      場が動かずに手札が 26px 上がる(最初の測り方 — 操作バーを盤と数えたもの — では 45 本が 13px、8 本が 26px、1 本が 7px 上がり、
      11 本が動かなかった。Hanoi Towers は全本を 1 つの
      起動で回した計測では Hearts の CSS が混ざって動かなかったが、下の項の改名の後は Hearts を先に開いても 13px 上がる)。ADS_POLICY を「盤面の大きさと形は変わらない。
      位置は、実広告が 64px より高くて枠が伸びたときだけ動く(枠のすぐ上の操作ボタンと下寄せの盤は最大 26px、中央の盤は最大 13px、
      上寄せの盤は動かない)」に改め、ARCHITECTURE・`BannerSlot` とそのテストの名前・コメントの「決して動かない」も同じに直した。
      **大きさが変わる盤が 13 本あったので、文言を確定する前に直した**(オーナーの判断「先に直す」): 411×914 で Invaders(枠が伸びると
      盤が 12px 縮む)、360×640 で 12 本 — Brick Breaker・Sky Fighter は 64px の枠でも canvas が縦に約 27%・31% つぶれて描かれ(336×435・
      336×415、9:16 なら 336×597)、Sudoku はマスが 37×32 の長方形、Checkers・Gem Swap・Echo Pads も 64px の枠から縦に縮み、Sudoku 6×6・
      Crown Grid・Number Path・Shape Regions・Box Regions(大きい盤)・Tangram は枠が 90px のとき縮む。どれもアプリだけの上限で、
      盤を枠の最悪値の高さから決めた(各ゲームの CSS 末尾と各ルール文書の 2026-10-30 の項。Brick Breaker・Sky Fighter は同じ日に
      全文脈へ広げ、式は canvas の規則に移した — 下の項)。直した後、13 本 × 全モードで、360×640・
      411×914・411×700 のどれでも枠 64px と 90px で盤の大きさと形が同じ。枠の下・上部バーの上・隣へのはみ出しは 360×640 と 411×914 で
      0。Web ビルドは 13 本 × 3 サイズ × 広告予約あり / なしで公開版と同じ箱(この時点。Brick Breaker・Sky Fighter の Web 版は下の項で変えた)。代わりに小さい画面では盤が小さくなる(360×640 で Sudoku
      336×294 → 265×265、Brick Breaker 336×435 → 228×405。Invaders は 411×914 でも 379×506 → 366×488)。上限は枠のある
      アプリだけなので、広告を削除したアプリと Web 版の Brick Breaker・Sky Fighter は高さの足りない画面で縦に潰れたまま残った
      (360×640 の広告なしを模して 336×523・336×503)— 同じ日に直した(下の「Brick Breaker・Sky Fighter の盤」の項)。確かめていないこと: 実際の広告、実機・iOS、他の言語、Echo Pads のミスの
      後の画面(パネルに場所を譲る盤は、その間に枠が伸びれば従来どおり縮む)
- [x] **2026-10-30 追記: 上の計測の修正をレビューして直した**(Codex レビューと独立レビュー)。(1) **`svh` の式が Chromium 88 で
      `vh` に戻らなかった**: `var()` / `env()` を含む宣言は単位を知らない WebView でも構文解析を通るので、`vh` の行を上書きしたうえで
      計算時に無効になり、盤の幅が `auto`(Water Sort は `max-height: none`、Yacht は行の高さなし)に落ちる。上の修正の 14 か所に加え、
      以前からの 14 か所(Overtake・Snake・Bounce Up・Peg Solitaire・Color Flood — 1.7.0 で初めてアプリに入る —、Block Puzzle と
      Memory Match の幅の広い段、収録していない Falling Blocks)も同じ形だった。28 か所すべてを `@supports (height: 100svh)` の中へ
      移し(`svh` を知る環境では同じ宣言が同じ順で効く)、`src/test/styles.test.ts` に全スタイルシートの検査を足した。挙動は
      ヘッドレス Chromium で、知らない単位に置き換えて確かめた(`var()` 入りは `auto` に落ち、`@supports` の中なら `vh` の値)。
      (2) **幅の広い段(600px 以上・900px 以上の横向き)は計算だけで変えていて、誤っていた**: Reversi・Gomoku・Dots and Boxes の
      900px 以上と Bubble Pop の 600px 以上・900px 以上は、Web の定数(300 / 290 / 230 / 210px — 盤と縦に並ぶ列より 72〜114px
      大きく、Web の予約のぶんを含む)からさらに枠を引いていた(1280×800 の Reversi で 500 → 410px、収まるのは 524px)。Web の式を上限に残し、アプリの予算を
      別の項で足す形に直した(小さい段と同じ)。Unblock Puzzle の 900px 以上の横向きは逆に、枠を数えていない 120px に 26px しか
      足していなかった(146px → 210px)。Yacht は幅が広くて低い窓(600px 以上かつ高さ 680px 以下)で大きい賽の 8px が抜けていた
      (246px → 254px)。**計測**: ネイティブ向けのビルドをヘッドレス Chromium で Android として開き(`BannerSlot` が枠を確保し
      `data-sg-app-banner` が立つ)、Reversi・Gomoku・Dots and Boxes・Bubble Pop・Unblock Puzzle・Yacht・Block Puzzle・Memory Match・
      Water Sort の最初のモードを 360×640 / 411×914 / 600×960 / 800×1280 / 1024×600 / 1280×800 / 1366×768、枠 64 / 90px、
      セーフエリア 0 で、この修正の前後のビルドで測った。修正後はすべてで枠の下・上部バーの上が 0px。修正前は Unblock Puzzle の
      1024×600 が枠の下に 5 / 18px、Yacht の 1024×600 が 90px の枠で上部バーに 2px かかっていた。広い段の盤は Reversi の 1280×800 で
      410 → 500px(Web と同じ)など 26〜90px 戻った。スマホの 2 サイズの寸法は修正前と同じ。**タブレットの幅はエミュレータでも実機
      でも、ノッチや下端の帯のある画面でも測っていない**
- [x] **Hearts と Hanoi Towers のクラス名の衝突**(2026-10-30 に計測の記録から判明・同日修正): どちらも接頭辞 `ht-` を使い、
      `.ht-body` と `.ht-actions` を両方のスタイルシートが定義していた。ゲームの CSS は遅延チャンクで、一度開くとアプリを閉じるまで残るので、
      Hearts を開いた後の Hanoi Towers は Hearts の `.ht-body`(`flex: 1; overflow-y: auto` など)を受け、360×640 の 90px の枠で
      遊ぶ領域が `.ht-body` の中で 17px スクロールした(Hanoi だけなら 3px)。Hanoi Towers は 1.7.0 で初めてアプリに入り、Web 版では
      先行公開のあいだから同じだった。Hanoi Towers のクラス・カスタムプロパティ・`@keyframes` を保存キーと同じ `hn-` に改め(Hearts は
      変えない)、`src/test/styles.test.ts` に門を足した: あるゲームがセレクタの起点(シェルが定義しないクラスのうち最初のもの)に
      するクラスがほかのゲームのスタイルシートに出てこないこと、`@keyframes` の名前が重ならないこと(改名前の Hanoi の CSS に戻すと
      `ht-actions` / `ht-body` を名指しして落ち、Hearts に `.hn-body` を起点とする規則を 1 行足しても落ちる)。走査で見つかった
      ゲームをまたぐ衝突はこの組だけ(Knight Tour と Nim の `.game-title` は各自の画面のクラスの下にあり、衝突しない)。**確かめたこと**:
      ネイティブ向けのビルドをヘッドレス Chromium で Android として開き(360×640)、同じページの中で Hearts → Hanoi Towers と開くと、
      改名前は Hanoi の本体が Hearts の規則を受けて `overflow-y: auto`・`flex: 1 0 0%`・`justify-content: flex-start` になり、改名後は
      Hanoi だけを開いたときと同じ(`visible`・`0 0 auto`・`normal`)。逆の順でも、改名前は Hanoi の規則が Hearts に漏れて Hearts の
      本体のスクロール量が 84 → 74px に変わり、改名後は 84px のまま。エミュレータ・実機では確かめていない
- [x] **Brick Breaker・Sky Fighter の盤を、広告を削除したアプリと Web 版でも 9:16 に保つ**(2026-10-30、オーナーの判断
      「直す」): 上の大きさの修正はアプリで枠を確保しているあいだだけ効くので、この 2 本は広告を削除したアプリと Web 版の高さの
      足りない画面で、canvas の箱が高さだけ切り詰められて描画が縦につぶれたまま残っていた。測り直すと、公開中の Web 版は広告の予約が
      あるとページが伸びて盤が全高になり、盤の下が 116px の予約の上端より下に出ていた — 360×640 で 145px / 165px(Brick Breaker /
      Sky Fighter)、スマホのブラウザのようにバーのぶん縦が短い大きさでは背の高い端末でも(390×664 で 164px / 184px、412×780 で
      48px / 68px。Sky Fighter は 390×844 でも盤の縁が 4px)。パドルは盤の下から 36/640、自機の出発点は 62/640 の位置にある。予約が
      ないと箱が切り詰められてつぶれる(390×664 で 360×584 / 360×564)。2 本とも、盤の幅を「(画面の高さ − 盤以外の縦の並び − ノッチ −
      画面の下が確保する高さ)× 0.5625」で抑える式を全文脈に広げ、画面の下が確保する高さだけを文脈で替えた(アプリは枠の最悪値、Web 版
      の広告ありは予約 116px、どちらも下端の safe area を足す。広告を削除したアプリと予約のない Web 版は下端の safe area だけで、そこでは
      盤の周りの何も safe area を空けないので canvas が同じ高さの下の余白を持ち(2026-10-31 にプレイ画面の下の余白へ移した — 下の項)、`max-height` もそのぶんを引く — 上部バーが定数より
      高くなったとき、盤は上へはみ出さず、従来どおり超えたぶん縦に縮む)。アプリの寸法は上の修正のまま。幅 600px 以上の段も
      Web の高さの項を上限に残して同じ予算を 1 項足し、Web の既存の不足を 3 つ塞いだ: Sky Fighter の 900px 以上の横向きで広告ありの
      ページが画面より 6px 長かった(210px の項が予約に 6px 足りない)こと、下端の safe area がある iPad の横向き(Brick Breaker は
      ページが 6px 長く、ホーム画面の Web アプリでは盤が予約に 22px。Sky Fighter は 18px / 42px)、Sky Fighter の iPhone の横向き
      (下端 21px でページが 7px 長い)。
      **計測**: エミュレータの 360×640・411×914・411×700 で、アプリ(枠 64 / 90px)の盤は 2 本とも上の修正と同じ大きさ、広告を削除した
      アプリ(属性を外し枠を隠して模した)は 360×640 で 278.4×495 / 267.2×475、盤の下端は下端の safe area の 10px 上(直す前の
      336×523 / 336×503 は 16px かかっていた — 寸法からの計算で、ヘッドレス Chromium で再現)。Web ビルドはヘッドレス Chromium で、スマホ 7 大きさ・iPhone のホーム画面(safe area
      47/34)と横向き(下端 21)・幅 600px 以上 11 大きさ・iPad(safe area あり)7 大きさ × 予約あり / なしを公開版(pixapps-landing `dcb9a887`)と比べ、
      新しいビルドはどれも 9:16 で予約(なければ下端の safe area)の 10px 以上上に収まり、ページはスクロールしない。公開版と変わるのは、
      盤が切り詰められていたか予約に入っていたかページが長かった大きさと、safe area のある予約なしの画面(大きさは同じで、盤が safe
      area の半分上がる)だけで、背の低い画面では盤が小さくなる(390×664 の予約ありで 360×640 → 261×464 / 249.8×444、375×553 の予約
      ありで 351×624 → 198.6×353 / 187.3×333)。表は [plans/2026-10-29-app-banner-strip-audit.md](plans/2026-10-29-app-banner-strip-audit.md)
      の最後の節。最終レビュー(3 体)の指摘で `max-height` を足し、記述の誤りを直した(足した後もエミュレータと Web の 108 通りの
      寸法は変わらない)。**限界**: 上部バーが定数より高くなると(Sky Fighter は幅 320〜360px の終盤に点数の桁と残機が増えると折り
      返して 77〜101px。両方とも OS の大きい文字)、アプリと予約のない画面では盤が超えたぶん縦に縮み(アプリでは枠が伸びるとさらに)、
      Web 版の広告ありではページが伸びて盤が予約にかかる(Sky Fighter の 320×640・上部バー 101px で 25px、公開版は 203px)。
      上部バーはランの始めには 14 言語とも 64px。**確かめていないこと**: 実機のブラウザ(バーの高さは端末とブラウザで違う)、iOS、
      実際の広告、実機での他の言語と OS の文字サイズ、svh を持たない古いブラウザ(`vh` がバーを含む高さになるので、予約ありで盤が
      予約にかかりうる — 公開版よりは小さい)
- [x] **2026-10-30 追記: 上の 2 つ(盤の大きさの修正と Brick Breaker・Sky Fighter)を PR に入れる前にレビューして直した**(Codex
      レビューと独立レビュー 5 方向・反証つき)。(1) **電話より低い窓で盤が消えていた**: 盤の上限に下限が無く、Android の画面分割
      (411×430・360×300 など)では Invaders の盤が 60×80px から 0 に、Echo Pads の盤が 78px から 0 になり(パッドが盤の外へはみ出す)、
      Tangram はトレイが前より多く切れていた。上限を足す前は、Invaders は遊ぶ領域の下限で盤を保って列が枠の上でスクロールし、
      Echo Pads は盤の領域の下限 112px を保っていた。3 本の上限に下限を足した(Invaders 160px — 低い画面の遊ぶ領域の下限 170px が保つ
      高さ —、Echo Pads 112px、Tangram 246px — 盤が `ui/layout.ts` の下限 160px に届いてもトレイが入る遊ぶ領域)。ヘッドレス
      Chromium(アプリとして起動し、枠 64 / 90px)で、低い窓 5 つ(411×430・411×380・360×350・360×300・600×400)では 3 本とも
      上限を足す前と同じ盤に戻り(Invaders は 120×160px で、列が枠の上でスクロールする)、それより高い 360×480・600×560・1024×500 では
      Echo Pads・Tangram は下限に届かず上限どおり、Invaders は枠 64 / 90px のどちらでも 120×160px(上限を足す前は枠で大きさが
      変わっていた)。縦長の電話 7 つ(320×568〜411×914)の箱は下限を足す前と同じ。Web 版は変えていない(規則は `:root[data-sg-app-banner]` の下だけ)。
      Sudoku・Sudoku 6×6・Checkers・Brick Breaker・Sky Fighter・Gem Swap とマスの 4 本は、下限を足すと上限を足す前の縦の潰れに戻る
      ので足していない(列がスクロールしないため。下の未決の項)。(2) **文書**: ADS_POLICY が Echo Pads の失敗のパネルと Brick
      Breaker・Sky Fighter の上部バーの例外を書いていなかったので書き、「盤の大きさを画面の高さから決めるゲームは 90px を引く」を
      直した 13 本に限った(ほかのゲームは見積もりのまま — 次の項)。Web の広告枠のコメント(`ui/styles.css`・`WebAdSlot.tsx`)が
      「高さは決して変わらない」と書いていたが、埋まらない枠は AdUnit がレイアウトから外すので、そう直した。消えた数字を指す
      「上の『45 本 / 8 本』」には数字を書いた
- [x] **2026-10-31 追記: 広告を削除した画面で、操作を下端の safe area の上に保つ**(ブランチ `claude/great-neumann-88a86c`、
      2026-10-31 のオーナー判断で 1.7.0 に入れた。この節のブランチの e4d8d84e の次): 枠を取り除くと下端の safe area を空けるものが
      無くなり、操作バーが画面の下端まで来ていた(`.game-screen .action-bar` は下の余白を 10px にして下端を枠の `margin-bottom` に
      任せ、`.screen` は下を空けない)。2026-10-30 の文字サイズの計測で見つかった別件で、エミュレータでは 182 モードのうち
      148(411×914)・152(360×640)でボタンが 24px のジェスチャー領域に入っていた。`ui/styles.css` に、枠も Web の予約も
      ないときだけ `.game-screen` の下に下端の safe area の余白を置く規則を足し(予約のない Web 版も同じ)、Brick Breaker・
      Sky Fighter は canvas が持っていた同じ高さの下の余白を外し、その状態の盤の予算が下端を数えていなかった Bounce Up・
      Overtake を直した。**計測**(ヘッドレス Chromium でネイティブのバンドルを Android として開き、safe area をエミュレータと
      同じにした — エミュレータはホストの負荷で落ちた。[plans/2026-10-29-app-banner-strip-audit.md](plans/2026-10-29-app-banner-strip-audit.md)
      の 2026-10-31 の節): 下端に入るモードは 411×914 で 152 → 0、360×640 で 158 → 3(残りは Bubble Pop と Water Sort で、
      次の項で直した — 直した後は 0)。枠 64 / 90px と Web の予約の配置は、
      2 サイズ × 182 モードで変更前と同じ(違いは 2 回の起動で盤の中身が違った行だけで、同じ頁の A/B では同じ)。Bubble Pop の
      盤の列は、この規則と別に下端の余白を持たない(持つと二重になり、411×914 で盤が 12px 上がる。BUBBLE_POP_RULES.md §14)。下端 48px(3 ボタンのナビゲーション相当)でも同じ結果で、360×640 の Sudoku だけ
      盤が 2px 縦につぶれる(上限が枠のある状態だけにあるため。上限を広げると Web 版の背の低い窓も変わるので、直していない)。Futoshiki・Kakuro の盤は領域を超えてスクロール
      するが、PR #298 の auto margin で最上段から届く。エミュレータでは変更後のビルドを 6 本 ×
      2 サイズで短く確かめ、下端に入る量はどれも 0。**確かめていないこと**: 実機・iOS のホームインジケータ・エミュレータでの
      全件と 3 ボタン
- [x] **2026-10-31 追記: Bubble Pop と Water Sort を、枠・Web の予約・広告なしのどれでも画面に収める**(2026-10-31 の
      オーナー判断で 1.7.0 に入れた。この節のブランチの 1a69b967 の次の、4 つのコードのコミットと文書のコミット。別の
      ローカルブランチにあった Bubble Pop・Water Sort の直しは、合わせずに PR の上で作り直した — そのブランチの `svh` の
      書き換えは 78e93974 が置き換えたので入れていない): 1a69b967 の実ビルドをヘッドレス Chromium で開き(CDP の safe area、アプリは
      本物の `.banner-slot` 64 / 90px)、2 本が次の状態で崩れていた。**Bubble Pop**(電話 4 サイズ × 4 状態 × 英語・インドネシア語の
      32 例のうち 17 例): 盤の上限が枠のある状態にしかなく、広告を削除したアプリでは 320 × 672px の盤の下を `.game-screen` の
      `overflow: hidden` が切っていた(360×640・320×568 では発射台が画面の外、390×844 でトレイが 52px 切れる)。Web 版で予約が
      あるあいだは、トレイが予約の下に 79〜370px 入っていた。枠 90px でも、上部バーのレベルの下の残り発数の行が折れる
      320×568・360×640 で、トレイが枠に 5〜23px かかっていた。**Water Sort**(Web と広告なしの 24 例のうち 19 例): 列の間を
      12px で数える幅の式が枠のある状態にしかなく、8 本の棚は幅 404px 未満で 3 段に折れていた(広告を削除したアプリの
      360×640 でデイリーの棚が上部バーに 94px、戻す・ヒントに 88px かかる)。Web 版で予約があるあいだは 2 段の棚でも戻す・
      ヒントが予約の下に入っていた。**直したこと**: Water Sort の幅の式はどの画面でも 12px(WATER_SORT_RULES.md §12)。
      Bubble Pop の残り発数を点の列だけにした(BUBBLE_POP_RULES.md §3 と 2026-10-30 のオーナー判断。強制カラーで点が
      消えないよう CanvasText で描く — Brick Breaker・Sky Fighter のライフも同じ)。Bubble Pop の盤はどの画面でも残りの高さで
      抑え、下に確保するものを状態で替える(枠の最悪値・予約・下端の safe area。§14)。Water Sort の 1 本の高さの上限を Web の
      予約のあいだにも置いた(§12)。Web 版には盤の下限がある(Bubble Pop 126px・Water Sort 1 本 64px — 横向きや低い窓では
      ページがスクロールする)。**直した後**: 同じ 32 例・24 例とも 0。枠のある状態の Water Sort の箱は変わらず、Bubble Pop の盤は
      上部バーの見積もりが 156px から 138px になったぶん 8px ほど広い。Web 版では背の低い画面の盤が小さくなる(safe area の
      無いブラウザの 360×640 で、Bubble Pop の盤が幅 184px、Water Sort の 1 本が 190 → 167px。上 37・下 24px の safe area が
      あれば 155px・136px)。この節の上の「**Web 版に残る重なり**」と、2026-10-31 の safe area の
      項の「残りは Bubble Pop と Water Sort」は、これで直った。**確かめていないこと**: エミュレータ・実機・iOS・Chromium 88(svh を
      未知の単位にした模擬だけ)・実際の広告・端末の文字サイズ。
- [ ] 1.7.0 の候補で、Bubble Pop と Water Sort(デイリー)を枠 64 / 90px と広告削除の状態で 1 局ずつ(360×640 と 411×914。
      トレイ・戻す・ヒントが枠や下端にかからないこと、Bubble Pop の上部バーに残り発数の文が無いこと)。
- [ ] **電話より低い窓(Android の画面分割)での盤**: Sudoku・Sudoku 6×6・Checkers は列がスクロールしないので、窓が低いと盤が
      使えないほど小さくなる(360×300 で Sudoku 4×4px、Checkers 10×10px。上限を足す前は幅いっぱいのまま縦に潰れていた — 336×15px
      など)。Echo Pads・Tangram も 360×300 では盤や操作の一部が枠の下に入る(上限を足す前と同じ)。Bubble Pop と Water Sort も
      窓が低いと盤が小さくなる(2026-10-31、ヘッドレス Chromium: 枠 90px の 360×300 で Bubble Pop の盤 34 × 72px、Water Sort の
      1 本 12px で水が見えない。どちらも直す前と同じか少し大きい)。枠も予約も無い Water Sort の 360×300 と、予約のない Web 版の
      横向き 568×320・640×360 では、棚が上部バーに 1〜11px かかる(直す前から)。直すなら列をスクロールさせる
      レイアウトの変更で、この版では変えていない。製品オーナーの判断待ち
- [ ] Web 版の Bubble Pop と Water Sort を、実際のアンカー広告で iOS Safari と Android の Chrome で開く(360×640・390×844 の
      縦と、横向き。遊んでいる途中で予約が外れたときも)。トレイ・戻す・ヒントがアンカーにかからないこと。ここまでの計測は
      ヘッドレス Chromium の 116px の置き換えだけ
- [ ] Windows のハイコントラストテーマ(強制カラー)で、Bubble Pop・Brick Breaker・Sky Fighter の上部バーの点が見えること
      (残りが塗り、使った分が輪)。強制カラーはヘッドレス Chromium で模しただけ
- [ ] 20 本の実機(Android / iPhone)と低スペック端末(§4)での 1 局、アーケード 5 本(Snake / Bounce Up / Overtake /
      Invaders / Paddle Rally)のネイティブ WebView での操作感。確かめるまで「実機で確認済み」と書かない
- [ ] タグ `v1.7.0`・AAB / IPA の作成・内部テスト / TestFlight・本番審査への提出(人間の明示的な承認が要る)

## 2026-10-28: Android リリースビルドの R8 最適化(次の版)

Play Console の推奨(1.6.0 の「R8 の最適化が有効になっていない」「最適化されたリソース削除が
有効になっていない」)への対応。`proguard-android.txt`(`-dontoptimize` を含む)を
`proguard-android-optimize.txt` に替え、`android.r8.optimizedResourceShrinking=true` を足した。
AGP は 8.13.0 のまま。推奨の 3 つ目「AGP 9.0 以上」は見送る —— Capacitor 8 は AGP 9 を
公式にサポートしておらず(公式ガイドは AGP 8.13.0)、Capacitor 9 は minSdk 26 を求めるので、
minSdk 24 の方針の判断が先になる。最適化されたリソース削除は、Cordova が名前で引く
`res/xml/config.xml` を消した(起動ログ `config.xml is missing!`)ため、`res/raw/keep_resources.xml` で残す。

- [x] リリースビルドの `configuration.txt` に `-dontoptimize` が無い。AAB に
      `com.android.tools/r8.json` と mapping(`proguard.map`)が入る。`check-android-artifact.sh off` 通過。
- [x] debug 鍵で署名したリリース APK を Android 17 エミュレータ(Pixel 7)で起動。起動ログに
      ClassNotFound / NoSuchMethod / `config.xml is missing` 等が無い。ゲーム(Reversi の一手と CPU の応手)、
      設定の保存(テーマ)、バックアップの書き出しと共有シート、ホーム画面ショートカットの追加画面、
      Nearby の Wi-Fi 募集でフォアグラウンドサービスが起動し解散で止まる、UMP の初期化、
      テスト広告のバナー表示を確認。
- [ ] 課金(購入・復元)、アプリ内レビュー、Club 招待の App Links(本番の署名鍵が要る)、
      Nearby の 2 台での接続と対局を、内部テストの配布版で確認。

## 2026-10-27: Ludoの4席・人間／CPU混成対局（未配布）

2026-10-26のオーナー指示による追加実装。下の1.6.0公開準備とは別の変更で、
離席・退出・復帰・参加の受付・探索への出し方は3席以上の集まり共通の約束
（[architecture/nearby-multiplayer.md](architecture/nearby-multiplayer.md)「2026-10-27: 3席以上の集まりの共通契約」）に従う。
ホスト移譲は行わず、集まりを終えるのはホストの明示的な退出だけ。既存13本は2人対戦のまま。

- [x] 空席の初期値はCPU。4人、3人＋1CPU、1人＋3CPUでの開始、途中交代、出目・盤面の引き継ぎ、
      旧操作の拒否に加え、次をセッション／暗号化通信の結合／実際の画面部品で自動検査。
      離席（ACK超過・切断）しても席を保持して全員が待ち、自動ではCPUにならない。
      CPUに替えるのはホストだけで、替えても振り直さない。離席した本人は継続鍵のproofで
      承認なしに同じ席へ戻り、proofが合わなければ断られる。明示的な退出は即座にCPUになり、
      その対局へ戻れない。対局中の参加申請は断られ、人間の席（離席中を含む）には承認できない。
      対局中とゲスト席がすべて人間の間は探索一覧に出さない。ホストの無線エラー後に起動し直しても
      全席を保持する。プロトコル違反と受信の詰まりはその参加者だけを追い出す。再接続中は継続鍵の証明の無い
      終了通知を受け付けず、席を外された人には証明付きの断りが届く。最後の通知は送出時間を取ってから無線を止める。
- [x] 2026-10-27の変更とCodexレビューによる修正の後、差分に関係する894ファイル／17,509テスト
      （8件はskip）が成功。Nearbyの25ファイル／548テストも成功。
      その後の最後の修正（受信待ちの全体上限）の後、Nearbyの25ファイル／549テストが成功。
- [x] TypeScript、ESLint、アプリ用／Web用ビルド、サイズ、NearbyのWeb非同梱、
      ソロ保存処理の分離を確認。320px幅の日本語画面でCPU配置と対局開始を目視確認。
      2026-10-27の変更後もビルド・サイズ・Web非同梱は確認済み。追加した文言の画面の目視は未実施。
- [x] 2026-10-27の変更後、Androidの製品Javaコンパイル・63 JVMテスト、iOSシミュレータ向けビルドと
      runtime 111／discovery 162／history 16の検査が成功。端末での通信成功を意味しない。
- [x] 2026-10-28、オーナーが検証版1.6.2（`v1.6.2`、このPRの先頭＋版数のみ）で3台での動作を確認したと報告し、
      本番公開を指示した。下の未チェック項目は、報告に個別の内訳が無いため未チェックのまま残す。
- [ ] 3〜4台でBLE／LAN、Android／iOS混在、離席・CPU交代・復帰・退出・ホストの明示的な退出を確認。
- [ ] 画面ロック／アプリ切替の後、ゲストが前面で自動的に同じ席へ戻る（承認なし）。
- [ ] ホストが離席しても全員が待ち、前面へ戻ると再開する。ホストの無線がエラーで落ちた後、
      同じlabelで起動し直し、各ゲストが戻る。iOSのLAN listenerの`.waiting`でも同様に戻る。
- [ ] ゲストの明示的な退出でその席がCPUになり、その対局へ戻れない。対局と対局の間は新しい申請で入れる。
- [ ] 対局中、およびゲスト席がすべて人間の間、部屋が探索一覧に出ない（BLE／LAN、Android／iOS）。
      対局が終わる、または席が空くと再び出る。BLEの非表示が探索側に届くまでの時間を記録する。
- [ ] Android LANの切り替えでlabelが広告されない時間（想定は約1秒）と、その間のゲストの動作を確認。
- [ ] 背景移行、低速端末、電池、large text、VoiceOver／TalkBackを実機確認。
- [x] ゲストの退出確認（`groupLeaveSeat`）の独立逆翻訳。2026-10-28、原文を見せないAI実行者が13言語を戻し、
      意味差なし（`I18N_POLICY.md`）。
- [ ] 追加文言の母語話者確認・作者承認。来歴は `I18N_POLICY.md` に記録。
- [ ] 配布版を採番し、内部テスト／TestFlightで実機確認後に公開を判断する。

## 2026-10-26: 1.6.0／10600 本番公開の準備

オーナーは対応ゲームリンクの追加、Bluetooth関連の申告確認、本番公開を明示依頼した。
1.5.4の内部テスト／TestFlight公開と、本番1.6.0の公開は分けて記録する。

- [x] 探索画面の対応13ゲームのリンクと、探索を止めて通常トップへ移動する処理。
      Browser/i18n 51件、App routing 10件、日英独320/390px表示を確認。
- [x] iOS PrivacyInfoの実使用理由3件とResources登録。署名なしiOS buildと同梱確認。
- [x] Android背景scan停止／復帰と両OSのIPv6対応コード。Android native 36件、
      iOS native compileと探索／runtime checksが成功。IPv6-only実機は未検証。
- [ ] 通報の対象確認・任意外部送信、承認前／退出後block、限定的内容filterの最終統合確認。
- [ ] Nearbyの高リスク文言・OS用途文の全出荷言語の独立逆翻訳と作者確認。
- [ ] 最終差分のreview、CI、WebのNearby runtime非同梱確認。
- [ ] 実機の接続／ゲーム／背景復帰とGoogle Play FGS用動画。
- [ ] 公開privacy/termsおよび45本の掲載情報をpixapps-landing #214で同期。
- [ ] Play connectedDevice FGS申告、Data safety、IARC内容交換、App access手順。
- [ ] ASCチャット／UGC年齢項目、App Privacy、2台審査手順、1.6.0 metadata。
- [ ] 最終sourceと一致するAAB／IPAの10600と署名・広告・含有データ確認。
- [ ] 本番審査へ提出。審査承認やストアでの一般公開は、提出成功と区別する。

現在のストア設定の確認（2026-10-26）: iOS公開版1.5.0、年齢質問のMessaging and Chat／
UGCがfalseのまま。Playは13–15／16–17／18歳以上を対象とし、12歳以下は未選択。
FGSは未申告。Data safetyの「すべて転送時暗号化」はYesなので、平文の公開募集情報を
含めた再評価が必要。各変更は実際に保存・提出されたことを確認してから完了扱いにする。

## 2026-10-25: 13本の近隣対戦を含む次のテスト配布

オーナーの「13本すべてをアプリに収録する」に従い、Chess / Nested Tic-Tac-Toe / Scopa / Nimも正式収録へ変更。
2週間の安定稼働・計測の達成を理由とする昇格ではない。以下の古い版の記録とは区別する。

- [x] registryを45正式・21ベータへ更新。既存ストレージキーを保ち、4本のスキーマを凍結。
- [x] 各ゲームtop→募集／参加→承認→双方Ready→元の盤面・操作。募集時のチャットON/OFF。
- [x] 4本の公開Web由来payload（15レコード）による保存ラウンドトリップ12テスト。
      pixapps-landing `5f6d89a` / source `364d526` を隔離localhostでUI操作して採取。
      チュートリアル・途中保存・設定・統計の初期更新を確認。終局payloadは未採取。
- [ ] Android / iPhoneで13本の一局、チャットON/OFF、背景移行、切断→復帰、終局→再戦を確認。
- [ ] 320px幅・large text・VoiceOver/TalkBack・低速端末・翻訳の人間レビュー。
- [ ] landingの正式一覧・ガイド導線・ストア説明の反映。
- [ ] Webの対応13本のtopに無効な「誰かと遊ぶ」と「アプリ専用の機能です」を表示し、
      接続画面へ遷移しない。英語は “Play with someone” / “Available in the app only.”。
      Web成果物にNearbyの実行コード・通信chunkが無く、探索・権限要求・接続・履歴読取が発生しない。
- [ ] version/build採番、内部テスト/TestFlight配布、配布後の上記再確認。

旧PoC・1.5.1の成功を今回13本の実機成功としない。プロセス終了からの復元は未対応。

- [ ] 全体探索で複数ゲームの募集者名・ゲーム名を確認。Bluetooth／同一Wi-Fiの両方式で選択したゲームへ進み、承認・双方Readyから対局できる。
- [ ] 探索を閉じると無線停止、参加後はホームへ戻っても対戦保持。募集終了・満席・期限切れ・権限拒否・旧版・再接続用広告を誤って参加可能にしない。
- [ ] Webの全体探索入口は無効＋アプリ専用案内で、runtimeを含めない。

## 0. 先行公開からの正式収録(該当リリースのみ)

Web 版で先行公開(ベータ)していたゲームをこのリリースで正式収録する場合
([WEB_VERSION.md](WEB_VERSION.md)「先行公開」):

> **2026-10-02 の実施記録(v1.3.2 を Play の内部テストと TestFlight に出して確かめ、問題が
> なければ v1.4.0 として公開する — 製品オーナーの段取り。その後に入った Club House の作り直し(自動送信・記録の
> 1 件ずつの削除・同じメンバーへの復帰・題の語)は **v1.3.3** で同じように内部テストと TestFlight に出して確かめる)。** Crown Grid / Number Path /
> Shape Regions / Yacht / Mancala / Dominoes / Hit & Blow / Dots and Boxes /
> Binary Balance / Sudoku 6×6 / Box Regions の 11 本を一度に正式収録する。各項目の
> 「この版」の行が、その項目をどうしたかの記録。チェックを入れるのは実際に終えた
> ものだけで、未了は未了と書く。

- [ ] 直近 2 週間、スキーマ変更(セーブを消す変更)・既知のクラッシュ・進行不能がない
      (壊す変更を入れたら 2 週間を数え直す)
      **この版: 未達 — 2026-10-02 に製品オーナーが明示的に免除した。** 公開は
      2026-09-26(3 本)/ 09-27(5 本)/ 09-29(3 本)で、経過は 6 / 5 / 2 日。
      基準を満たしたのではなく、オーナーの判断で収録する(経緯は
      [WEB_VERSION.md](WEB_VERSION.md)「先行公開」)
- [ ] 計測の滞在時間が十分(シェル層イベントで確認。既収録ゲームを参照点に
      人間が判断する。読み方と限界は
      [GROWTH_MEASUREMENT.md](GROWTH_MEASUREMENT.md))
      **この版: 確認した記録は無い。** 収録の根拠は上のオーナーの判断であり、
      滞在時間の確認ではない
- [x] 正式収録 = スキーマ凍結。**`game/compatibility.test.ts`(盤面/配札/ウェーブの
      golden テスト)だけでは足りない** — これは生成の決定性を守るもので、保存データが
      生き残ることは検証しない(Minesweeper / Nonogram にはこのテスト自体が無い)。
      このゲームの保存スキーマに対して、`games/<id>/storage/releasedRecords.test.ts` の形の
      **永続化ラウンドトリップテスト**(公開済みのビルドで実際に保存された payload の
      **リテラル**を、実際の読み込み経路へ通し、想定どおり扱われることを検証する。
      見本は `games/2048/storage/releasedRecords.test.ts`)を
      このリリースで作成し、以後の変更はこのテストに対する移行のみとする。
      現行コードでレコードを組み立てる形のテスト(`storage.test.ts` /
      `gamePersistence.test.ts` / `slots.test.ts` が作るペイロード)は、スキーマを
      変えるとテストも一緒に変わるので、これの代わりにならない
      **この版: 11 本ぶん(`games/<id>/storage/releasedRecords.test.ts`)を作成した。
      ペイロードは Web 版で実際に遊んで採取したもの。
      `ls apps/simple-games/src/games/*/storage/releasedRecords.test.ts` で 15 本
      (既存 4 本 + この 11 本)あることと、15 ファイルが通ること(303 テスト)を
      2026-10-02 に確認した**
- [x] registry のエントリから `channel: 'web-beta'` を外す(Web 版の BETA バッジと
      セーブ注意文(en/ja)はそれで消え、アプリのホーム・検索・住所にも現れる —
      `app/gameChannel.ts`)。README の「Web 先行公開」節から正式収録の表へ移し、
      ストア掲載文(`apps/simple-games/store/listing.md`)はゲームの収録と同時に足す。
      landing のガイド(`ui/landing.ts` の `PUBLISHED_GAME_IDS`)だけはガイドが出てから足す
      **この版: 11 本とも `channel` を外した(registry は 41 エントリ)。README は
      正式収録の表へ移した。ストア掲載文(store/listing.md)も 41 本ぶんに更新した —
      Console / App Store Connect への反映は v1.4.0 の公開と同時で、人間の作業。
      ガイドはまだ無いので `PUBLISHED_GAME_IDS` は 30 のまま — この 11 本は
      「詳しく見る」を出さない**
- [ ] landing(`pixapps-landing`)の `tests/ui.test.js` で、そのゲームの id をベータ
      許容リストから `LANDING_GAME_IDS` へ移し、`public/simple-games/index.html` に
      カードを足す(先行公開中はチャンクだけが配信され、カードは無い —
      [WEB_VERSION.md](WEB_VERSION.md)「先行公開」)
      **この版: landing の PR で対応する(このリポジトリの外)。マージされるまで
      チェックを入れない**
- [ ] そのゲームが練習セットの 5 本([PUZZLE_PRACTICE_SET.md](PUZZLE_PRACTICE_SET.md))なら、
      landing の `public/simple-games/practice/index.html` のカードから BETA 表示と
      セーブ注意文を外す(専用入口は各ゲームの実際のチャンネルを表示する —
      [WEB_VERSION.md](WEB_VERSION.md)「専用ベータ入口」)。カード自体は残る
      **この版: 5 本(Crown Grid / Number Path / Binary Balance / Sudoku 6×6 /
      Box Regions)とも対象。landing の PR で対応する**
- [ ] この版の 11 本は**アプリでまだ一度も実機・エミュレータで動かしていない**
      (jsdom と Web ビルドでしか動いていない)。§2 の「全ゲームを 1 本ずつ開ける」と
      生成・探索の待ち、§4 の低スペック端末での 1 局を、この 11 本を含めて通すまで
      「アプリで確認済み」と書かない

> **2026-10-29 追記: 以下の候補は、2026-10-25 に収録した Chess / Nested Tic-Tac-Toe / Scopa と合わせて、
> 残る全タイトルを正式収録した(Falling Blocks は取り下げ)。記録は冒頭の「2026-10-29: 1.7.0」の節。以下は当時の記録。**
>
> **次の候補(記録のみ — まだどの項目にも着手していない。チェックは入れない)。** Web 先行公開の
> 5 本(Unblock Puzzle / Snake / Loop Puzzle / Bridges / Peg Solitaire、No. 42〜46。2026-10-17 に
> このリポジトリで実装)。**2026-10-19 に Web 版で配信を始めた**(pixapps-landing #201 —
> [WEB_VERSION.md](WEB_VERSION.md)「先行公開」)ので、上の 2 週間の安定稼働はこの日から数える
> (保存を消す変更を入れたら巻き戻る)。滞在時間の確認はその後。収録するときは、その版で 5 本の保存スキーマを凍結し、
> `games/<id>/storage/releasedRecords.test.ts` を**配信した Web ビルドで実際に保存された payload**
> から作る(現行コードで組み立てた payload では代わりにならない — 上の「スキーマ凍結」の項目)。
> 上のほかの項目(registry の `channel` を外す・README とストア掲載文・landing の許容リストから
> `LANDING_GAME_IDS` へ・アプリでの実機確認)も、この 5 本についてはすべて未了。
>
> その次の 5 本(Chess / Gem Swap / Pipe Link / Bounce Up / Echo Pads、No. 47〜51。2026-10-19 に
> 着手 — [plans/2026-10-19-chess-gem-swap-pipe-link-bounce-up-echo-pads.md](plans/2026-10-19-chess-gem-swap-pipe-link-bounce-up-echo-pads.md))は
> 2026-10-22 に遊べる形まで実装し、registry を `'in-development'` から `channel: 'web-beta'` にした(製品オーナーの依頼は
> 「Web 公開まで」)。**2026-10-23(JST、UTC では 2026-10-22 17:33)に Web 版で配信を始めた**(pixapps-landing #206 で
> 一覧を `WEB_BETA_GAME_IDS` へ移し、製品オーナーの承認を得て Publish Simple Games (web)(run 39818257752)が
> `7b95a94` の web ビルドを landing main に `0415eb18` として同期した — [WEB_VERSION.md](WEB_VERSION.md)「先行公開」。
> Bounce Up の題は同名作があるが、製品オーナーが 2026-10-22 に「このまま出す」と判断した —
> [BOUNCE_UP_RULES.md](BOUNCE_UP_RULES.md) 冒頭と §12)ので、この 5 本の上の 2 週間の安定稼働はこの配信から数える
> (保存を消す変更を入れたら巻き戻る)。滞在時間の確認はその後。この節の項目はすべて未着手
> (実機での確認も、5 本ともまだ何もしていない)。
>
> さらにその次の 5 本(Overtake / Make the Target / Nested Tic-Tac-Toe / Scopa / Tangram、No. 52〜56。2026-10-20 に
> 着手 — [plans/2026-10-20-overtake-make-the-target-nested-tic-tac-toe-scopa-tangram.md](plans/2026-10-20-overtake-make-the-target-nested-tic-tac-toe-scopa-tangram.md))は
> 2026-10-21 に遊べる形まで実装し、Make the Target / Nested Tic-Tac-Toe / Tangram の registry を `channel: 'web-beta'` にした。
> Overtake と Scopa も、製品オーナーの指示(2026-10-22、「Overtake, Scopa は Web に出したいです。計画が間違ってる。
> このタイミングで、実機の確認はできない。」)で 2026-10-22 に `'web-beta'` にした — 各ルール文書の条件(Overtake は
> Phase 0 の結果の §3 への記録、Scopa は §4.2 の製品オーナーの判断と §14 の出典・検索)は満たされないまま残り、
> 切り替えを止めるものではなくなった(Overtake は §3 のとおり `DRAG_MAPPING` を `'B'` にして出す。Scopa の §4.2 の
> 読み方は確認待ちのまま暫定、§14 は正式収録の前に)。**Make the Target / Nested Tic-Tac-Toe /
> Tangram の 3 本は 2026-10-22(JST、UTC では 2026-10-21 17:38)に Web 版で配信を始めた**(landing main `af9dedc` —
> `11a3036` の web ビルドの同期。[WEB_VERSION.md](WEB_VERSION.md)「先行公開」)ので、この 3 本の上の 2 週間の
> 安定稼働はこの日から数える(保存を消す変更を入れたら巻き戻る)。滞在時間の確認はその後。**Overtake と Scopa は
> 2026-10-22(JST、UTC でも 2026-10-22 02:32)に Web 版で配信を始めた**(landing main `6204b78` — `3ed2b16` の web ビルドの
> 同期)ので、この 2 本の上の 2 週間の安定稼働もこの日から数える(保存を消す変更を入れたら巻き戻る)。
> 滞在時間の確認はその後。Overtake と Tangram は実機での試作(Phase 0)をまだ行っておらず、操作の既定は暫定
> (Overtake は Phase 0 を当面見送ってモード B で出した)。
> この節の項目はすべて未着手。

## 1. コードの検証(機械が判定できるもの)

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

- [ ] 4 つすべて緑
- [ ] `git status` がクリーン(生成物の取りこぼしがない)
- [ ] golden テスト(`compatibility.test.ts`)が通っている
      = 既存プレイヤーの盤面と自己ベストの土台が変わっていない
- [ ] 生成コスト・探索コストのテストが通っている(生成: Sudoku / Minesweeper /
      Nonogram / Kakuro / Futoshiki / Takuzu / Water Sort / Crown Grid / Number Path /
      Shape Regions / Binary Balance / Sudoku 6×6 / Box Regions(後ろの 6 本は
      `game/guarantee.test.ts`)、CPU 探索: Checkers / Gomoku / Connect Four /
      Mancala / Dots and Boxes / Yacht(後ろの 3 本は `game/cpu.test.ts` の仕事量の
      予算。Dominoes の `cpu.test.ts` は CPU が見える情報と選び方を固めるもので、
      探索の仕事量は数えない))
      = 生成・探索の仕事量(探索した配置数・ノード数・試行回数。Sudoku は配置数と
      技法走査数の 2 つ)が上限内。これは決定的な指標なので、落ちたら再実行せずに
      原因を読むこと。**壁時計は判定していない**
      ([SUDOKU_RULES.md](SUDOKU_RULES.md) §7、[ARCHITECTURE.md](ARCHITECTURE.md)
      「CI / リリース」)。これはスイート全体の約束でもある: `pnpm test` の赤は
      まず退行を疑う。単独再実行で通ることは「無関係」の証拠にならない
      (issue #158)
- [ ] サイズ Gate が緑(`pnpm build && pnpm --filter simple-games build:web`
      のあと `pnpm --filter simple-games size:check`)。`size-baseline.json` を
      更新した場合は、増加の理由が PR に書かれている(黙って上げない —
      [ARCHITECTURE.md](ARCHITECTURE.md)「ゲーム単位の lazy チャンク」)
- [ ] ライフサイクル掃引(`src/test/lifecycle.test.tsx`)が緑
      = ゲーム終了後にタイマー・RAF・リスナーが残らない
      ([GAME_LIFECYCLE.md](GAME_LIFECYCLE.md))

## 2. ブランド原則の実地確認(人が見るもの)

grep で確定判定できる分は CI(`Brand principles` ジョブ)が毎 PR で見ている。
手元では次で同じ判定を回せる:

```bash
bash .github/scripts/check-principles.sh
```

- [ ] 原則ガードが緑(Core に通信 API なし — 例外は `src/club/` のみ /
      WebRTC の語は遠隔対戦(未実装、§5.19)の `src/nearby/remote/` だけで、STUN / TURN の URL は
      `stun.cloudflare.com` の 1 つだけ、WebRTC の依存なし — §1c /
      バナー以外の広告なし / トラッキング依存なし —
      例外は Android release 限定の `facebook-core` 1 行のみ / Android 権限は INTERNET・BILLING のみ /
      本番広告 ID がソースにない / Meta 計測の形)

ガードが見ていない分は、コードを grep して**存在しないこと**を確認する:

- [ ] `interstitial` / `rewarded` / `appOpen` の広告実装が存在しない
- [ ] analytics / トラッキング / Remote Config の実装が native ビルドに存在しない
      (Web 版のページ解析は `--mode web` 限定 — [WEB_VERSION.md](WEB_VERSION.md)「計測」。
      Android の Meta インストール計測は、このリリースで有効化した場合だけ §5.15 を見る)
- [ ] ストリーク(連続日数)の計算・表示が存在しない
- [ ] Hint / Undo / 再挑戦が広告視聴や購入の後ろに置かれていない
- [ ] ゲーム機能の課金ロックが存在しない(商品は広告削除と、Club House のオーナー向け 12 か月パスの 2 つまで。パスの販売開始前は広告削除だけ)

実機で確認する:

- [ ] 機内モードで初回起動 → チュートリアル → 全ゲームが最後まで遊べる
      (ゲームはゲーム単位のチャンクから開く — 初回起動直後・機内モードのまま
      **全ゲームを 1 本ずつ開けること**。チャンクは全て同梱で、ネットワークからは
      何も取得しない)
- [ ] ゲームのロード中にハードウェア戻るを押すとコレクションへ戻る
      (アプリが背面化しない)
- [ ] 機内モードで広告リクエストが発生しない(ログで確認)
- [ ] 外部リンク(About のソースコード等)がオフラインでもアプリを止めない
- [ ] プレイ中に時計が表示されない(各ゲームのルール文書の規定どおり)
- [ ] 初回起動で言語選択・ログイン・通知許可・課金ダイアログが出ない
- [ ] **生成の待ちが体感されない** —— 性能予算は端末の予算で、開発機の
      テストでは測れない(そちらは仕事量を見ている)。最も重い盤面で確認する:
      Sudoku の level 53 / 57 / 72(53 が仕事量で、57 が壁時計で最も重く、
      72 は従来から名指ししているレベル。開発環境では全レベルが 100ms 予算に
      収まっているが、端末の予算を満たしたと言えるのはここで確かめたときだけ。
      [SUDOKU_RULES.md](SUDOKU_RULES.md) §7)、Minesweeper Hard の初手、
      Nonogram の level 100、そして 2026-10-02 に収録した 6 本の生成(Crown Grid /
      Number Path / Shape Regions / Binary Balance / Sudoku 6×6 / Box Regions)の
      最も大きい盤・最も難しい難度とデイリー(各ルール文書は「低スペック実機での
      測定はまだ」と書いている)。押してから盤面が出るまでに間があってはいけない
- [ ] **CPU の手番の待ちが体感されない** — Mancala(強い方)/ Dots and Boxes(最大盤)/
      Yacht / Dominoes の CPU 対戦で、CPU の手が返るまでの「間」が意図した長さに
      収まっていること(探索の仕事量は §1 のテストが見る。端末での待ちはここでしか
      分からない)
- [ ] **7×7 盤の 320px 幅でのなぞり・ドラッグの精度** — Number Path(なぞり)/
      Shape Regions / Box Regions(ドラッグ)の Hard を実機で確かめる。通らなければ
      Hard を 6×6 に落とすが、スキーマは凍結済みなので保存の移行を伴う
      ([NUMBER_PATH_RULES.md](NUMBER_PATH_RULES.md) /
      [SHAPE_REGIONS_RULES.md](SHAPE_REGIONS_RULES.md) §13 /
      [BOX_REGIONS_RULES.md](BOX_REGIONS_RULES.md))

## 3. 多言語

- [ ] 全 locale が全キーを持つ(テストで担保)
- [ ] 主要 5 画面を各言語でレンダリングして崩れがない
      (特にドイツ語の長さ、CJK の折り返し、Devanagari / Thai の行高)
- [ ] **高リスクキーの門を通している**([I18N_POLICY.md](I18N_POLICY.md)「リリース前の門」)

  ```bash
  pnpm --filter simple-games i18n:gate status        # 残りを見る
  pnpm --filter simple-games i18n:gate pending <lang> # 逆翻訳する文字列(英語は出ない)
  pnpm --filter simple-games i18n:gate:check          # 未承認があれば落ちる
  ```

  逆翻訳は**訳を書いた実行者以外**にやらせる。承認は
  `src/i18n/gateRecord.json` に、読んだ英語と訳文のハッシュ付きで記録される。
  どちらかを後から編集すると失効し、通常の `pnpm test` が落ちる。
  **「ネイティブレビュー済み」は要求しない** — 一人開発では供給できず、
  供給できない条件をチェックリストに置くと形骸化するため
  (自然さは `machine` 来歴の開示と読者からの報告で担保する)。

- [ ] 端末言語を切り替えてもゲーム進行が失われない
- [x] Backup & Restore の 4 キー(`backupRestoreConfirmTitle` /
      `backupRestoreConfirmBody` / `backupPrivacyNote` / `backupPurchaseNote`)と
      Club House の 13 キー(`clubRemoveEraseBody` / `clubDisconnectBody` /
      `clubDisconnectHostingNote` / `clubDisconnectLastOwner` / `clubPublicDisclosure` /
      `clubDailyDisclosure` / `clubAutoSendDisclosure` / `clubAutoSendAccept` /
      `clubDeleteResultTitle` / `clubDeleteResultBody` / `clubDeleteConfirm` / `clubDeleteEntryTitle` /
      `clubDeleteEntryBody`)が門を通っていること。12 言語 × 17 キー = 204 件。
      **2026-10-10 に `clubDeleteRankingTitle` / `clubDeleteRankingBody`(1 人 1 行の文言)を削除し、行ごとの
      削除の確認 `clubDeleteEntryTitle` / `clubDeleteEntryBody` に替えた。この 2 キー × 12 言語 = 24 件は同日に
      門を通した**(手順 1 は原文を見せない実行者 1 言語 1 体、ツールなし。手順 2 は作者が逆翻訳の表を読み、
      12 言語とも 3 文が保たれていた)。`i18n:gate status` は Gate complete、strict の check は緑。2026-10-02 に足した高リスクキー:
      `clubAutoSendDisclosure`(参加の画面の「参加している間は、遊び終えた結果が自動で送られます」。
      結果ごとのボタンに代わる同意の文言で、誤訳は同意していない送信になる。
      [architecture/club.md](architecture/club.md) §7-4)、`clubAutoSendAccept`(自動送信より前に参加した
      接続の持ち主が Club の画面で同じ開示を受け入れるボタン。§4-1)、`clubDeleteRankingTitle` /
      `clubDeleteRankingBody` / `clubDeleteResultTitle` / `clubDeleteResultBody` /
      `clubDeleteConfirm`(自分の記録を **1 件ずつ**消す確認。ランキングの行は「次の局でまた入る」、
      デイリーの結果は「その挑戦へはもう結果を送れない」。どちらも取り消せないこと。§9。全部を消す
      キーは無い)。
      **2026-10-02 にすべて通した**(`clubAutoSendDisclosure` の 12 件、続いて `clubAutoSendAccept` と
      削除の 5 キーの 72 件。盲検の逆翻訳 + 作者の読み)。`i18n:gate status` は Gate complete、
      `I18N_GATE_STRICT=1` の `i18n:gate:check` は緑。リリースまでに既存の高リスクキーの英語の
      原文か訳文を直したら、そのキーの承認は失効するので通し直す。
      切断の文を全員向けの本文と、自分で建てた Club の Owner にだけ出す費用の 1 文に
      分けたので 9 → 10 キー(issue #160 / #161)。**以前の 120 件は 2026-10-02 に
      通した**(自動送信の前。結果は下に残す): 手順 1 の
      独立逆翻訳は原文を見せない別の実行者(1 言語 1 体)、手順 2 は作者が逆翻訳の表を
      読んだ(es / tr の `clubRemoveEraseBody` は主語が省略されているが、題名に相手の名前が
      出るので、そのまま承認)。`i18n:gate status` は Gate complete、`i18n:gate:check` は緑

## 4. Android

- [ ] `pnpm --filter simple-games build` → `cd apps/simple-games && pnpm exec cap sync android`
- [ ] `./gradlew bundleRelease assembleRelease`(JDK 21)が通る
- [ ] アップロード鍵を作成し、GitHub Secrets に登録済み
      (`ANDROID_KEYSTORE_BASE64` / `ANDROID_KEYSTORE_PASSWORD` / `ANDROID_KEY_ALIAS` /
      `ANDROID_KEY_PASSWORD`。手順は [apps/simple-games/README.md](../apps/simple-games/README.md))
- [ ] keystore をリポジトリ外に保管した(**失うとアプリを更新できなくなる**)
- [ ] 署名済み AAB はタグから作る(`versionCode` / `versionName` はタグが決めるので
      `build.gradle` を手で上げる必要はない)
- [ ] 低スペック端末またはエミュレータで、起動 → 各ゲーム 1 局 → 中断 → 再開
      (**リリース要件**。WebView をサポート下限の Chromium 88 相当に近い状態でも
      確認する — 例: API 24〜26 のエミュレータイメージを WebView 未更新のまま使う。
      動かないなら配信しない)
- [ ] ホームボタン / 戻るボタンでゲームが失われない
- [ ] ダークモードで全画面を確認
- [ ] フォントサイズを最大にしても、アプリの文字が 100% の大きさのまま(上限。
      [PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「Android の文字の倍率」)。アプリを開いたまま
      変えても同じ。最小にすると小さくなる

## 4.5 R8 スモークテスト(リリースビルドの実機確認)

リリースビルドは R8 でコード縮小される(`android/app/build.gradle` の
`minifyEnabled true`。keep ルールは `android/app/proguard-rules.pro`)。
**R8 の問題は JS テストでは絶対に出ない** — 縮小はネイティブ側だけで起き、
壊れるのはプラグイン呼び出しの実行時。だから release ビルド
(`assembleRelease` した APK、debug ビルドは不可)を実機に入れて、
ネイティブプラグインを使う導線を 1 つずつ通す:

- [ ] バナー広告が表示される(オンラインで確認 — @capacitor-community/admob)
- [ ] 広告削除の購入と「購入を復元」が動く(@capgo/native-purchases。
      Play 配布ビルドが必要 — §5 の経路で確認)
- [ ] ストアレビュー導線が動く(@capacitor-community/in-app-review)
- [ ] ハプティクス(振動)が動く(@capacitor/haptics)
- [ ] 機内モードでオフライン検出が働く(@capacitor/network)
- [ ] 設定がアプリ再起動後も残る(@capacitor/preferences)
- [ ] スプラッシュ画面が正常に表示・消灯する(@capacitor/splash-screen)
- [ ] フォアグラウンド/バックグラウンド遷移が正常
      (バックグラウンド滞在時間の計上を含む — @capacitor/app)

## 5. 広告と課金(本番接続)

- [ ] AdMob に本番バナーユニットを作成し、GitHub Secrets に設定
      (`ADMOB_ANDROID_APP_ID` / `ADMOB_ANDROID_BANNER_ID`。
      interstitial 用は存在しない)
- [ ] テスト広告ではなく本番 ID でビルドされていることを確認
      (`VITE_ADMOB_USE_TEST_ADS` が未設定)
- [ ] Play Console にアプリ内商品 `remove_ads` を作成(USD 3.99、国別自動価格)
- [ ] Play Console の「ライセンス テスト」にテスト用 Google アカウントを登録し、
      **内部テストトラック経由でインストールした**ビルドで購入フローを確認
      (課金は Play 配布ビルドでしか動かない。サイドロード APK では
      `isBillingSupported` が false になり購入 UI が出ない — それは正常)
- [ ] 購入 → バナーが消える → アプリ再起動後も消えたまま
- [ ] 購入後のプレイ画面で、操作バーと盤の下端が画面下端の OS の領域(ジェスチャーのバー・3 ボタンの
      ナビゲーションバー・iPhone のホームインジケータ)に入っていない(枠が消えた画面はプレイ画面自身が
      下端の safe area を空ける — [ADS_POLICY.md](ADS_POLICY.md)「広告削除の買い切りとの関係」、2026-10-31)
- [ ] 購入キャンセル → 何も変わらない・エラー表示が出ない
- [ ] 別端末で「購入を復元」が機能する
- [ ] 購入前の画面で購入を繰り返し促していない

## 4.7 iOS(issue #72。App Store 提出まで)

ビルド:

- [ ] **iOS の版をこのリリースのタグに合わせた**こと
      (`pnpm --filter simple-games ios:version set <major>.<minor>.<patch>` →
      `MARKETING_VERSION` / `CURRENT_PROJECT_VERSION` の 2 つが変わる)。
      Android と違い iOS の版はタグから導出できない —— Archive は Mac の上で
      人間が回し、`ios/ExportOptions.plist` は
      `manageAppVersionAndBuildNumber` を false にしているので、Xcode
      プロジェクトに書かれた値がそのまま出荷される。**手で持つ値は腐る**:
      実際 v1.0.1 から v1.1.2 までの 4 つのタグの間、ここは 1.0 / 1 のまま
      だった。整合は CI が毎 PR で、タグとの一致は `android-release.yml` が
      タグ push で見る(`pnpm --filter simple-games ios:version check`)
- [ ] `pnpm --filter simple-games build` → `cd apps/simple-games && pnpm exec cap sync ios`
- [ ] `xcodebuild -project ios/App/App.xcodeproj -scheme App` が通る(署名は
      Automatic + 開発チーム。配布用の署名・Archive は App Store Connect 側の
      作業と合わせて行う)
- [ ] **`TARGETED_DEVICE_FAMILY = 1`(iPhone 専用)のままであること。**
      `"1,2"` にした版を出すには、その前に (a) iPad 実機での回転・Split View・
      Stage Manager の確認と、(b) 13 インチ iPad のスクリーンショット
      (シミュレータ `iPad Pro 13-inch` の `xcrun simctl io … screenshot` が
      2064×2752 = 要求サイズそのまま。**テスト広告が写らないビルドで撮る**)が要る。
      Universal は 2026-08-30 に一度コードへ入ったが、この 2 つが揃うまで
      バイナリとしては出さない([ARCHITECTURE.md](ARCHITECTURE.md)
      「ワイド画面のレイアウト」)
- [ ] iOS 実機でゲーム起動・全ゲームプレイが可能(iOS で出さないタイトルを除く)/初回起動からオフラインで
      ゲーム可能/機内モードで広告・consent の通信リトライが発生しない
- [ ] **iOS で出さないタイトル**(registry の `unavailableOn: 'ios'`。いまは Texas Hold'em / Blackjack)に
      どの扉からも届かない: ホームの棚と節の本数・検索・お気に入り(ピッカーと棚)・Quick Actions・
      共有リンク(Universal Link とカスタムスキーム)・Nearby の「対戦サポートゲーム」・Android の host が
      開いた卓・4 席の集まりの履歴。遠隔対戦を出荷する版からは、Android の host が作った 2 本の招待も
      iPhone で開かず着席しない(遠隔対戦は未実装 — §5.19)。年齢区分の模擬ギャンブルの申告が iOS の中身と一致している
      ([PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「iOS で出さないタイトル」、2026-11-11)
- [ ] 「さらに大きな文字」を最大にしても、アプリの文字が大きくならない(WKWebView は px の文字を
      大きくしない前提で、端末では未確認 —— [PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)
      「Android の文字の倍率」の境界 2。大きくなるなら、iOS にも同じ判断が要る)

広告(AdMob iOS):

- [ ] AdMob コンソールに iOS アプリを登録し、iOS 用バナーユニットを作成
      (`ADMOB_IOS_APP_ID` / `ADMOB_IOS_BANNER_ID`。Android の ID は使い回さない)
- [ ] リリースビルドで `ADMOB_IOS_APP_ID`(Xcode ビルド設定)と
      `VITE_ADMOB_IOS_BANNER_ID`(web ビルド)を注入し、テスト ID の
      フォールバックが残っていないことを確認
- [ ] オンライン時のみ anchored adaptive banner 1 枠が表示される/
      広告ロード失敗・consent 失敗がゲームを中断しない
- [ ] UMP: EEA 相当のテスト地域設定で同意フォームが出る・拒否してもゲームが
      動く・Privacy Options required のとき設定に「Ad Privacy Options」行が出る
- [ ] ATT を使っていないことの再確認: `NSUserTrackingUsageDescription` が
      Info.plist に**無い**こと(入れるなら ADS_POLICY.md の節に従い申告ごと変える)

課金(StoreKit):

- [ ] App Store Connect に非消費型 `remove_ads` を作成(USD 3.99 基準)
- [ ] Sandbox テスターで購入 → バナーが消える → 再起動後も消えたまま
- [ ] 購入キャンセル・「承認と購入のリクエスト」(Ask to Buy)保留で
      エラー表示が出ない・entitlement が付与されない
- [ ] 再インストール後に「購入を復元」が機能する(Sandbox)
- [ ] Play 側の既存挙動が壊れていない(§4.5 のスモークを iOS 追加後にも 1 周)

App Store Privacy:

- [ ] App Store Connect のプライバシー申告(おおよその場所・デバイス ID・
      製品の操作・広告データ・クラッシュ・パフォーマンス)と、実際の iOS
      ビルドの SDK / 通信が一致している(トラッキング=「しない」。ATT 不使用と
      SKAdNetwork の関係は [ADS_POLICY.md](ADS_POLICY.md)「ATT を使わない」)。
      遠隔対戦を出荷する版からは、招待と返事で相手と STUN 事業者(Cloudflare)に IP アドレスが
      伝わることの扱いも含める。扱いは未決で、オーナーか専門家が出荷前に決める(§5.19)

## 5.5 レビュー導線([REVIEW_PROMPT_POLICY.md](REVIEW_PROMPT_POLICY.md))

- [ ] 合計 5 勝するまで質問が出ない/5 勝後、ゲームから戻った時だけ出る
- [ ] 「楽しい」→ In-App Review カードが表示される(内部テストトラックで確認。
      Play のクォータ・iOS の年あたり上限により出ないことがある — その場合は
      ストア掲載ページが開く)
- [ ] カードが出なかったとき、開くのが**その端末のストア**であること。
      iOS は App Store、Android は Google Play(`services/review.ts` の
      `storeListingUrl`。iPhone を Play へ送ると入手できないページに着く)
- [ ] 「いまいち」→ メールドラフトが開き、宛先が brand の `SUPPORT_EMAIL`
- [ ] Play Console と App Store Connect のサポートメールアドレスを
      `SUPPORT_EMAIL` と一致させる
- [ ] 回答後は二度と出ない/「あとで」は 20 勝後に一度だけ再表示

## 5.6 Web 版のアプリ案内カード([WEB_VERSION.md](WEB_VERSION.md)「アプリへの送客」)

Web 版だけの導線なので、アプリのリリースではなく **Web の公開(同期)前**に見る。
5.5 と同じ危険(オフライン・端末ごとのストア)を、別の画面で繰り返している。
**頻度の危険は 2026-09-11 の常設化(issue #192)で無くなった** — 代わりに増えたのは
「毎回出るものが大きすぎないか」で、下の高さの項目がそれを見る。

- [ ] 初回訪問のコレクションホームに、0 局の状態で出る
- [ ] 何局遊んでもコレクションホームに戻れば出ている。再読み込み後も、
      `?game=<id>` で直接着地して戻ってきた場合も同じ
- [ ] Close / dismiss の操作が**無い**こと
- [ ] 位置が**ヒーローの直後・「お気に入り」「最近遊んだ」より上**であること
- [ ] 実機で開くのが**そのブラウザの端末のストア**であること。Android は
      Google Play、iPhone / iPad は App Store、Desktop は両方
      (`services/webStoreLinks.ts` の `storeTargets`)
- [ ] **両方のリンクが実在する掲載ページに着く**こと。5.5 と同じ事故
      (入手できないページに着いて壊れたボタンに見える)を、Web では
      iOS 未掲載の期間に起こしうる
- [ ] 機内モードで出ないこと。出ないだけでゲームは止まらないこと
- [ ] インストール済みアプリでは**一度も出ない**(Android / iOS 実機で確認)
- [ ] 14 言語 × 狭い画面(320 / 360px)でカードが崩れず、横スクロールが出ず、
      **1 画面目からゲームのグリッドが見えている**こと(カードが第一画面を
      占領していないこと)
- [ ] ストアリンクを押すまで追加のネットワークリクエストが出ないこと
      (DevTools の Network で確認)

## 5.7 結果画面の共有([ARCHITECTURE.md](ARCHITECTURE.md)「レイヤー規則」, issue #86)

自動テストは文面・リンク・全ゲーム(registry の全エントリ)への設置までしか見られない。**共有シートが
実際に開くかは実機でしか分からない。**

2026-09-04 に決着した: **Android の WebView に `navigator.share` は無い**(WebView 148
でも `undefined`)。それまで Android は共有シートが一度も開かず、静かに
クリップボードへ落ちていた —— ユーザーが実機で気づくまで誰も知らなかった。
いまはネイティブ 2 プラットフォームとも `@capacitor/share` +
`@capacitor/filesystem` を通す(権限は増えない。どちらも Android マニフェストが空)。
ブラウザは従来どおり Web Share API。

- [ ] Android 実機で「共有」を押すと OS の共有シートが開き、**画像が添付されている**
      こと(シートの見出しが「画像を共有」相当になる)
- [ ] iOS 実機で同じこと(シートに「1個の画像、1個のリンク」相当が出る)
- [ ] どちらかでシートが開かない場合は**リンクがコピーされ、「リンクをコピー
      しました」が出る**こと(プラグインが失敗してもブラウザ側の梯子へ落ちる)
- [ ] ブラウザ(Android Chrome / iOS Safari / Desktop)で、共有シートまたは
      コピーのどちらかが必ず起きる
- [ ] 共有シートを**取り消して**もゲームが止まらず、エラーも「コピーしました」も
      出ないこと
- [ ] 機内モードで押しても、シートが開く / コピーできること。エラー画面が出ないこと
- [ ] 送られた文の 2 行目が結果画面に表示されている数字と一致すること(ラベル・値
      とも)、自己ベストや通算成績が入っていないこと、勝った結果だけが
      「クリアしました」を名乗ること
- [ ] **リンクが実際に相手先へ残ること**(とくに X)。共有の目的はリンクなので、
      画像だけ届いてリンクが消える状態は不合格。Android は URL を独立行として
      text に入れており、消える受け口が見つかったらここに書き足す
- [ ] iOS Safari / Android Chrome のブラウザ版で共有シートに**画像カード**が付く
      こと(1080×1080、ゲームのアクセント色、タイトル・結果・
      `pixapps.ai/simple-games`)
- [ ] Android / iOS の**アプリ**で画像付きの共有シートが開くこと(2026-09-04 に
      エミュレータ / シミュレータで確認済み。実機でも 1 度は見ること)
- [ ] 画像に広告が写っていないこと(描画カードなので写らないはず、確認のみ)
- [ ] 14 言語で画像の文字が枠からはみ出さないこと(長いタイトル: Mahjong
      Solitaire / Spider Solitaire、長いラベル: ドイツ語)
- [ ] 受け取ったリンクを別端末で開くと、アプリが入っていればそのゲームが直接開き、入っていなければ
      共有専用 LP(ストアへの案内)が開くこと([共有リンク](architecture/share-links.md)。
      Android は Play から入れたビルドか CI のリリース APK、iOS は TestFlight / App Store 版で見る ——
      デバッグ署名のビルドではドメインの検証が通らない)
- [ ] 共有しても、しなくても、ゲーム・進行・広告表示・解放されるものが変わらないこと
- [ ] 14 言語 × 狭い画面(360px 以下)で、共有ボタンが「もう一度 / 次へ / ホーム」を
      押し出さず、結果カードからはみ出さないこと

## 5.8 お気に入りの固定([ARCHITECTURE.md](ARCHITECTURE.md)「コレクションホーム」, issue #109)

自動テストが見られるのは合成イベントまでで、**長押しが実機でどう終わるかは
エンジンごとに違う**。Android Chrome は自前の長押しメニューを出したあと click を
出さないことがあり、iOS の WKWebView は選択キャレットを出しうる。シートが
開いた瞬間に指を離す動作は、実機でしか確かめられない。

- [ ] 全ゲーム(registry の全エントリ)のホームのヘッダー右に星があり、押すと塗りつぶしと
      読み上げ文言(追加 ⇄ 削除)が入れ替わること。コレクションへ戻ると
      その節に載っていること
- [ ] 星がヘッダーの形を変えていないこと(戻るボタンと左右で釣り合う)
- [ ] Android / iOS 実機で、タイルの長押しでシートが開き、**指を離しても
      シートが閉じず、そのゲームも開かない**こと
- [ ] シートを閉じたあと、同じタイルの**普通のタップでゲームが開く**こと
      (押し込みの click を飲むガードが 1 回で解けていること)
- [ ] 長押しの途中でスクロールするとシートが**開かない**こと
- [ ] 長押し中に選択ハイライト・コピー吹き出し(iOS のキャレット)が出ないこと
- [ ] ブラウザ版で右クリック、およびキーボードのメニューキー(Shift+F10)で
      同じシートが開くこと
- [ ] 3 つの経路(ゲームホームの星 / タイルの長押し / 設定の一覧)が同じ状態を
      指していること。片方で固定してもう片方で解除して一周する
- [ ] TalkBack / VoiceOver で設定の星が**押した状態として読み上げられる**こと
- [ ] 固定したゲームが「最近遊んだ」から消えること、固定を外すと戻ること
- [ ] 「ローカルデータを削除」のあと、お気に入りの節ごと消えていること
- [ ] 14 言語 × 狭い画面(360px 以下)で、シートのボタン文言と設定の一覧が
      崩れないこと(長い言語: ドイツ語 `Zu Favoriten hinzufügen`)

## 5.9 ホーム画面ショートカット(issue #110)

JS 側は自動テストが見ている(`src/app/App.shortcut.test.tsx` /
`src/app/shortcutLaunch.test.ts` /
`src/services/homeShortcut/homeShortcut.test.ts`)。ここに残るのは
**Launcher・OS の確認ダイアログ・ホーム画面そのものが絡み、実機でしか
確かめられないもの**だけ。

- [ ] 対応 Launcher でタイルのシートに「ホーム画面に追加」が出ること
- [ ] 対応 Launcher で各ゲームホームのヘッダー右、星の隣に「ホーム画面に追加」の
      ボタンが出て、そのゲームの名前で OS の確認ダイアログが開くこと
- [ ] 未対応 Launcher(または iOS・Web)ではシートの行もヘッダーのボタンも
      出ず、ヘッダーは星だけの従来の形であること
- [ ] 押すと OS の確認ダイアログが出て、そこで拒否してもアプリ側は何も言わず
      静かに終わること
- [ ] ホーム画面に追加されたアイコンが、一覧と同じ盤面イラストとアクセント色で
      描かれ、ラベルがゲームタイトルであること。丸・角丸のランチャーマスクでも
      図柄が欠けず、アプリのライト/ダーク設定に左右されないこと
- [ ] cold start(アプリを完全終了した状態からショートカットを起動)で
      コレクションを経由せず、対象ゲームのホームが最初に出ること
- [ ] warm start(別のゲームを開いた状態でショートカットを起動)で対象ゲームへ
      切り替わること。**同じゲームを開いている最中**にそのショートカットを
      踏んだ場合は何も変わらないこと
- [ ] 通常のアプリアイコンからの起動は、これまでどおりコレクションが開くこと
- [ ] ショートカット起動後のハードウェア戻るが、ゲーム → コレクション →
      アプリ最小化の順のままであること
- [ ] 同じゲームをもう一度「ホーム画面に追加」すると、OS の確認ダイアログが
      **もう一度**出ること。id が同じなので OS 側のレコードは 1 つのまま更新される
      が、Pixel Launcher はそこで「追加」を選ぶと **2 つ目のアイコンを置く**
      (2026-09-05 エミュレータで実測)。それは Launcher の判断であり、アプリが
      迂回しない。アプリ側で確かめるのは「ダイアログが出る」ことまで
- [ ] 旧版で作ったショートカットに対して同じゲームを明示的に再追加すると、
      既存アイコンも新しいイラストへ更新されること。画像生成が失敗した場合は
      既存アイコンを維持し、新規追加にはアプリアイコンを使えること
- [ ] お気に入りに登録しただけではショートカットが作られないこと
- [ ] 長い言語でラベルが崩れないこと(ドイツ語
      `Zum Startbildschirm hinzufügen`)

## 5.10 ゲーム名の検索([ARCHITECTURE.md](ARCHITECTURE.md)「コレクションホーム」, issue #122)

絞り込みそのものは自動テストが見ている(`src/app/gameSearch.test.ts` /
`src/ui/screens/CollectionHomeScreen.test.tsx`)。ここに残るのは
**実機のソフトキーボードと IME が絡むもの**——アプリで初めての入力欄なので、
「テキストフィールドが実機でどう振る舞うか」は一度も確かめていない。

- [ ] Android / iOS 実機で検索アクションを押すとキーボードが自動で上がり、
      そのまま打てること
- [ ] iOS でフィールドにフォーカスしても**ページが拡大されない**こと
      (16px 未満だと Safari が勝手にズームし、戻す手段が無い)
- [ ] 日本語・中国語・韓国語の IME で変換中(未確定)の文字が入力欄に見えること。
      ラテン文字のタイトルしか当たらないのは仕様
- [ ] 入力欄の文字を長押しで選択・コピーできること(`user-select: none` が
      body に効いている)
- [ ] キーボードが出ている状態で結果をスクロールでき、タップでそのゲームが
      開くこと
- [ ] Android のハードウェア戻るが**検索を閉じるだけ**で、アプリが最小化
      されないこと。ホームでもう一度押すと従来どおり最小化されること
- [ ] 検索を閉じて開き直すと入力欄が空であること(検索履歴を持たない)
- [ ] 14 言語 × 狭い画面(360px 以下)で、プレースホルダーが戻る矢印を
      押し出さず途中で切れないこと(長い言語: フランス語
      `Rechercher un jeu`)
- [ ] ダークテーマで入力欄の枠・文字・プレースホルダーが読めること

## 5.11 iOS のホーム画面 Quick Actions([ARCHITECTURE.md](ARCHITECTURE.md)「コレクションホーム」, issue #114)

JS 側は自動テストが見ている(`src/services/homeShortcut/quickActions.test.ts` /
`src/app/favoriteGames.test.ts` / `src/app/shortcutLaunch.test.ts` /
`src/app/App.shortcut.test.tsx`)。ネイティブ側(`AppDelegate.swift` /
`QuickActionsPlugin.swift` / `MainViewController.swift`)はこのリポジトリの CI では
ビルドされないので、**Xcode でのビルドと実機確認がここに残る**。

- [ ] §4.7 の `xcodebuild … build` が通ること。`Main.storyboard` の初期 VC が
      `MainViewController` になっていること(`cap sync ios` は戻さない)
- [ ] お気に入り 0 件でアプリアイコンを長押しすると、ゲームの項目が 1 つも
      無いこと(OS 自身の「アプリを削除」「アプリを共有」だけ)
- [ ] お気に入りを 1 本留めると、**再起動せずに**アイコン長押しにその 1 本が
      出ること。外すと消えること
- [ ] 5 本以上留めても項目は 4 本で、棚の**先頭 4 本(留めた順)**であること。
      先頭の 1 本を外すと 5 本目が繰り上がること
- [ ] 項目をタップして cold start(完全終了状態から)しても、コレクションを
      経由せず対象ゲームのホームが最初に出ること。中断中の局がちょうど 1 つの
      ゲームでは盤面へ直接入ること(#113)
- [ ] 別のゲームを開いた状態でのタップ(warm start)で対象ゲームへ切り替わり、
      レビューの質問が出ないこと。**同じゲームを開いている最中**のタップでは
      何も変わらないこと
- [ ] 通常のアプリアイコンからの起動は従来どおりコレクションが開くこと
- [ ] 「ローカルデータを削除」のあと項目が全部消えていること
- [ ] 3 経路(ゲームホームの星 / タイルの長押し / 設定の一覧)のどれで留めても
      同じように反映されること
- [ ] 長いタイトル(`Mahjong Solitaire` / `Spider Solitaire`)がメニューで
      切れないこと。項目のアイコンは全部同じ再生記号であること(仕様)
- [ ] Android / Web は変わっていないこと(Android の §5.9 が通り、お気に入り
      登録でショートカットが作られないこと)

## 5.12 ドラッグでの移動(issue #116 / #119 / #144)

Solitaire / Spider / FreeCell は**タップ操作を残したまま**ドラッグを足した
(`SolitaireTable.tsx` / `SpiderTable.tsx` / `FreeCellTable.tsx`)。自動テストは
合成した pointer イベントまでしか見られず、**指とスクロールの取り合いは実機に
しか無い**。カードには `touch-action: none` が掛かっているので、カードの上から
始めた縦スワイプはページを流さない —— 盤が画面に収まらない端末で最初に出る。

- [ ] Android / iOS 実機で、札をつまんで運び、置ける場所で離すと動くこと。
      置けない場所で離すと**元の位置へ戻る**こと(そこに落ちたままにならない)
- [ ] **タップ→タップの 2 手が従来どおり動く**こと。8px 未満の押し込みは
      ドラッグにならずタップとして扱われること(指はまっすぐ止まらない)
- [ ] 盤が縦に収まらない端末で、**カードの上から始めた縦スワイプで盤が
      スクロールしない**こと。逆に、余白から始めたスワイプでは従来どおり
      スクロールすること
- [ ] ドラッグの最中に盤がスクロールしたら、その運びが**取り消されて札が元へ
      戻る**こと(測った座標と実際の位置がずれるため。宙に浮いた札が残らない)
- [ ] 指が画面の外(ステータスバー・ホームバー・画面端)へ出て戻ってきても
      札を取りこぼさないこと
- [ ] ドラッグ中に通知シェード・着信・アプリ切り替えが割り込んでも、戻ったとき
      札が宙に浮いていないこと(`pointercancel` は解放ではなく取り消し)
- [ ] マウス(Chromebook / iPad + トラックパッド)で、ボタンを離した場所が
      表の外でも札が戻ること
- [ ] Bubble Pop: 狙っている最中に通知シェード・着信・パーム拒否が割り込んだとき
      **発射しない**こと。弾は装填したまま残り、天井も降りないこと(#144)
- [ ] Nonogram / Minesweeper のドラッグ(連続の塗り・× ・旗)が、盤の
      スクロールと取り合いにならないこと
- [ ] コレクションホームのタイルの長押し(§5.8)とドラッグが干渉しないこと ——
      スクロールしようとして長押しシートが開かないこと
- [ ] 運んでいる札が広告バナーの上を通っても、バナーが札を隠さないこと

## 5.14 バックアップと復元(issue #160、[architecture/backup.md](architecture/backup.md))

形式・検証・ロールバックは自動テストが持っている(`src/backup/`)。**実機にしか
無いのはファイルそのものの行き来**である —— OS の共有シート、ドキュメント
ピッカー、そして「別の端末で開けるか」。ここで失敗すると、失うのは機能ではなく
**その人の全ゲームぶんの進行**なので、1 台で完結させずに必ず 2 台で確かめる。

確認用に、**中断中の局・レベル進行・デイリー履歴・お気に入り・ゲーム固有設定が
実際に入った端末**を用意すること(まっさらな端末での往復は何も証明しない)。

- [ ] Android 実機: Export → 共有シートが開き、ドライブ / メール / ファイルへ
      保存できること。ファイル名が `simple-games-backup-YYYY-MM-DD.json` であること
- [ ] Android 実機: 別の端末(または削除後の同じ端末)で Restore →
      **中断中の局がそのまま再開でき**、レベル進行・統計・デイリー履歴・
      お気に入り・言語 / テーマ / 音 / 振動が戻ること
- [ ] iOS 実機: Export → 共有シート、Restore → ファイルアプリのピッカー。
      どちらも Android と同じファイルで動くこと
- [ ] **Android で書き出したファイルを iPhone で復元できること**、および
      **その逆**(この 2 つが目的そのもの。片方だけ確かめて済ませない)
- [ ] Web: Export がブラウザのダウンロードになり、Restore がファイル選択に
      なること。**アプリ ↔ Web の往復**もできること
- [ ] **機内モードで Export と Restore が最後まで完了すること**
      ([OFFLINE_POLICY.md](OFFLINE_POLICY.md))
- [ ] 共有シート / ピッカーを**閉じた**とき、画面が固まらず、何も壊れないこと
      (ボタンが押せる状態に戻る)
- [ ] 関係ないファイル(写真など)を選んだとき、**この端末のデータが変わらず**、
      「Simple Games のバックアップではありません」と出ること
- [ ] 確認ダイアログに**バックアップの日付**が出ること。Cancel を押したら
      何も変わっていないこと
- [ ] **広告削除を購入済みの端末で Export → 未購入の端末で Restore → 広告が
      消えないこと**([ADS_POLICY.md](ADS_POLICY.md))。書き出したファイルを
      テキストエディタで開き、`sg.iap` / `adRemovalPurchased` が
      **1 文字も入っていない**ことも目で見る
- [ ] **Club House に参加した端末で Export したファイルに、メンバートークンが
      入っていないこと。**書き出したファイルをテキストエディタで開き、
      `sg.club` / `sg.clubOutbox` のキーも、参加時に発行された値も
      **1 文字も入っていない**ことを目で見る(この 2 つは端末の鍵と、その接続に紐づく
      未送信の結果なので、書き出さず端末に残す — `src/backup/keys.ts`)。復元は
      この接続を足しも消しもしない。参加済みの端末で復元しても参加したまま残ること、
      未参加の端末で復元しても参加状態にならないことを確かめる
- [ ] 復元した端末で、購入済みだった側の「購入を復元」がこれまでどおり効くこと
- [ ] 14 言語 × 狭い画面(360px 以下)で、説明文とボタンが崩れないこと
      (長い言語: ドイツ語 `Sicherung wiederherstellen`)

## 5.13 物理キーボード(issue #93 / #115 / #143)

キーボードは「タップと同じ処理を呼ぶ入力アダプター」として入っている
(`src/ui/useGameKeys.ts`)。**キーで届くものは画面にも必ずある**という約束なので、
ここで見るのは新しい機能ではなく、**キーが余計なものを壊していないか**である。
自動テストは合成キーイベントまで。実機に残るのは IME とソフトキーボードとの
同居で、確認には Bluetooth キーボード(Android)か Magic Keyboard 等(iPad)が要る。

- [ ] 矢印 / 数字 / Undo(Ctrl+Z・Cmd+Z)/ Hint が、対応するボタンを押したときと
      同じ結果になること。**ボタンが無い操作がキーだけで起きないこと**
- [ ] Minesweeper の `F`、Nonogram の `X` で入力モードが入れ替わること(#115)
- [ ] Futoshiki / Kakuro / Quick Math が数字キーで入力でき、Backspace / Delete で
      消せること(#143)
- [ ] 日本語・中国語・韓国語の IME を**オンにした状態**で、変換のためのキーが
      盤面を動かさないこと
- [ ] 検索欄(§5.10)にフォーカスがある間、打った文字が盤面へ届かないこと
      (入力欄の中のキーはゲームへ渡さない)
- [ ] 結果オーバーレイ・確認ダイアログが出ている間、その裏の盤面がキーで
      動かないこと(盤面を inert にしたのと同じ約束 — issue #120)
- [ ] ゲームを離れたあとキーが効き続けないこと(リスナーが残らない ——
      [GAME_LIFECYCLE.md](GAME_LIFECYCLE.md))
- [ ] キーボードを使わない端末で、これまでと何も変わっていないこと

## 5.15 Android の獲得計測(Meta)([META_ANDROID_ACQUISITION.md](META_ANDROID_ACQUISITION.md), issue #204)

**このリリースで Meta を有効化するか**を最初に決める(リポジトリ変数
`SG_META_ANDROID_ENABLED`)。有効化しないリリースで見るのは 1 項目目だけ。
**2026-09-29、オーナー判断で仕様を変更した ―― 同意を尋ねる質問ダイアログと設定の
スイッチは廃止し、対象地域の新規インストールでは起動時に自動で送る。以下はその
前提で確認する(v1.3.0 は旧・同意ベースの仕様のままなので本番配信しない ――
新仕様は v1.3.1 以降)。**

- [ ] ワークフローのサマリーの「Meta インストール計測」が意図どおり(無効 / 有効)で、
      「Audit the Android artifact」が緑(無効なら dex に `com/facebook` が 0 件、
      有効なら SDK が入り自動動作が false、どちらも権限は許可リスト内)

有効化するリリースだけ:

- [ ] runbook §8 の前提がすべて済んでいる(対象年齢 / データ セーフティ / 公開
      プライバシーポリシーの Android の節 / Meta 側の自動ログ・AAM・Codeless の無効化 /
      Secrets)。**1 つでも欠けたら変数を入れない**
- [ ] 質問ダイアログも設定の「Ad measurement (Meta)」の行も存在しない
      (ソースで確認 —— `services/acquisition` 一式が無い、Settings 画面に
      該当行が無い。実機でも Settings を開いて確かめる)
- [ ] 対象地域(EEA・英国・スイス等の外 —— 例: US / JP)相当の SIM・ネットワーク・
      端末の地域設定で新規インストールし、初回のオンライン起動で**タップなしに**
      Meta へ報告が送られる。Events Manager の Test Events(届かないことがある —
      runbook §9)またはデータセットの概要(Overview)で `MOBILE_APP_INSTALL` が
      1 件、**`fb_mobile_activate_app` など他のイベントは 0 件**(Meta 側の自動ログが
      オフである証拠 — runbook §4 の注意)
- [ ] EEA・英国・スイス相当の地域設定(SIM・ネットワーク・端末のいずれか)にした
      新規インストールでは、初回起動から `graph.facebook.com` への通信が 0 件
      (通信を観測して確かめる。「イベントを呼んでいない」で代えない)
- [ ] 既存ユーザー相当(前の版からの更新)では `firstInstallTime` が更新前のまま
      残るため報告されない ―― 更新後の初回起動で `MOBILE_APP_INSTALL` が送られない
      こと。保存データと広告削除の権利は残っている
- [ ] 報告が 1 件受理された後、アプリを再起動しても通信が 0 件のままで、SDK が
      端末に残したデータが削除されること
- [ ] 機内モードの初回起動で全ゲームが動き、オンライン復帰で報告が 1 回だけ
      試みられる
- [ ] Meta 入り / なしの release ビルドで、配布サイズ・起動時間・メモリの差を実測し
      runbook §9 に書いた(低価格実機での結果は、測ったときだけ書く。**runbook §9 の
      起動時間・メモリは 2026-09-29 に同意ベースの旧仕様・同意前の起動で測ったもので、
      自動送信の新仕様では未実測。流用せず、このリリースで Meta 入り / なしを測り直して
      §9 の「新しい流れ」の表に書く**)
- [ ] 広告マネージャで Android アプリのインストール最適化が選べる
- [ ] データ セーフティ欄と公開プライバシーポリシーが、この自動送信の仕様と
      一致している ――「任意」ではなく自動収集であること、Device or other IDs に
      広告 ID(Meta と共有)が含まれること(詳細は下の §6)

## 5.16 Club House は未接続の端末では存在しない([architecture/club.md](architecture/club.md) §12-8, issue #161)

**2026-10-02 にエミュレータで実施**(Pixel_7、Android 17 相当のシステムイメージ、ブランチ
`claude/club-public-f` のデバッグビルド)。新規インストール → 起動 → ホームをスクロール → ゲームを
1 つ開いて操作 → 戻る → ヘッダのメニュー、の 70 秒間、WebView の DevTools プロトコル
(`Network.requestWillBeSent`)で記録した通信は **0 件**。対照として同じ接続から `fetch` を 1 本
打つと記録に出るので、監視は機能している。バナー広告はネイティブ SDK の通信で WebView には
出ないため、この 0 件は「Club House のコードが 1 件も通信していない」の実測である。実機
(端末)での再確認は出荷前のリリース作業で行う。

- [x] 未参加の端末で、Club House 宛ての通信が 0 件(2026-10-02、エミュレータ)
- [ ] 実機で同じ手順(リリース作業で)

元の文: Club House を出荷するリリースの前に、ここを実機で通す。
「接続していない端末は club/ を 1 バイトも読まず、1 件も通信しない」は、
`importBoundaries.test.ts` 規則 5・サイズゲート・`check-principles.sh` §1 / §1b が
**到達できない**ことを示しているだけで、実際に**起きない**ことは実機でしか見えない。

確認用の端末は、**Club に一度も参加しておらず、招待リンクも開いていない**もの
(アプリを入れ直す。または「ローカルデータ削除」を押した直後)。接続済みの端末での
確認は何も証明しない。

- [ ] **未接続の端末で機内モードにして**、ホーム → 設定 → Sudoku / Minesweeper /
      Water Sort の結果画面まで一通り遊ぶ。ホーム・設定・結果画面に
      **Club に関する変化がなく**(「一緒に遊ぶ」の入口が余計な場所に出ない、
      待ち表示も失敗表示も出ない)、遊び心地がこれまでと同じであること
- [ ] **その間のリクエストが 0 件**であること。見方:
      Android は Android Studio の Network Inspector(`com.pixapps.simplegames` を
      選び、操作の間ずっと録る)、iOS は Safari の Web Inspector の Network タブ
      (端末を Mac に繋いで開く)、Web は DevTools の Network タブ。
      広告の SDK のリクエストはここでは無関係なので、機内モードにして切り分ける
      (機内モードでは広告も出ないので、**残るのは Core 自身の通信だけ**)。
      0 件でなければ、そのリクエストの宛先を書き残してから止める
- [ ] 機内モードを**解除**して同じ操作を繰り返しても、未接続の端末は
      Club の宛先へ**何も送らない**こと(解除した瞬間に送られるものがない)
- [ ] ホームの表示から `club-*.js` が読まれていないこと(Web なら Network タブで
      `club-` を検索して 0 件。設定の Club House を**押す前**に見る)
- [ ] 設定 › Advanced › Club House を押して初めて `club-*.js` が読まれること、
      そして**ここで初めて**接続の画面が出ること

**未確認は未確認として書く。** 機内モードの確認を端末の一部でしかしなかったとき、
Network Inspector が使えなかったとき、通信の宛先を特定できなかったときは、
チェックを入れずに「何を確認できなかったか」をこの節の下に残す。「たぶん出ていない」は
確認ではない。

## 5.17 Club House の接続後の経路([architecture/club.md](architecture/club.md), issue #161)

§5.16 は「参加していない端末は何も送らない」を見た。ここは**参加した端末**で、
実際に通ることを実機で確かめる。エミュレータと jsdom では通らない部分
(ネイティブの WebView からの通信、オリジン、機内モード)が目的。**実機の Android と
実機の iPhone の両方**で行う。

前提: サーバ(<https://club.pixapps.ai>)が、出荷するビルドと同じ契約でデプロイ済みで
あること(通報・持ち主の対処・`GET /public` を含む)。サーバの CORS は、ネイティブの
オリジン `https://localhost`(Android)と `capacitor://localhost`(iOS)を許している
(サーバ側 `src/http/cors.ts` の `APP_ORIGINS`)。**これが効いているかは、実機から
実際に通信して初めて分かる**ので、下の最初の項目がその確認を兼ねる。

自動送信でサーバへの書き込みは「ボタンを押した数」から「参加している Club の数 × 遊び終えた局の数」に
変わった。**サーバの上限(1 メンバー 1 分 60 リクエスト。
[PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「Club House のサーバー」、[club.md](architecture/club.md) §15-3)が
この量で足りることを、v1.4.0 を出す前に Public のデプロイで再確認する**(未実施)。
(2026-12-04: ここに挙げていた 1 日あたりのリクエスト数の天井は、費用の条件を外したのに合わせて外した。
PRODUCT_PRINCIPLES 同節。)

**結果の送信は自動である**(2026-10-02。結果画面にボタンは無く、状態 1 行だけが出る。
[club.md](architecture/club.md) §2-2)ので、この節は「ボタンを押す」ではなく
**「参加 → 開示を読む → 遊び終える → 状態の行 → Rankings に載る」**を実機で通す。

- [ ] 設定 › Advanced › Club House(またはホームの Play together)から **Public Club
      House に参加**できること。表示名を入れて参加し、**参加前に「参加している間は、遊び終えた
      結果(時間・手数・スコアなど)が自動で送られる」旨(`clubAutoSendDisclosure`)と
      「表示名と結果が参加者と pixapps.ai に公開される」旨(`clubPublicDisclosure`)の
      説明が出ている**こと。Android・iPhone それぞれで。(招待リンクを貼って参加する画面と招待 URL を
      開いて参加する画面にも同じ説明があるが、v1.4.0 ではその入口を隠す — 下の「招待リンクの入口が
      無い」。次の版で入口を戻すときに、そこの説明をこの項目で確かめ直す)
- [ ] **1.3.2 から更新した端末は、受け入れるまで送らない**こと(自動送信より前に参加した接続。
      [architecture/club.md](architecture/club.md) §4-1)。1.3.2 でどれかの Club に参加した
      端末を、この版へ**上書き更新**する(Android は `adb install -r`、iPhone は TestFlight の更新)。
      Club を開くと、画面の一番上に開示(「参加している間は…自動で送られます」)と
      `Send my results automatically` のボタンの箱が出る。**ボタンを押す前に 1 局遊び終えても、結果画面の
      状態の行は空のままで、Rankings に載らない**(通信も出ない)。ボタンを押すと箱が消え、
      次に遊び終えた局から `Sent to <Club>` が出て Rankings に載る(押す前に遊んだ局は載らない)。
      押さずに Club を使い続けても、一覧・Reload・Disconnect は普通に動く。Android・iPhone それぞれで
- [ ] **参加する前に遊んだ局が送られない**こと: 参加の前に 1 局遊んでおき、参加したあとに
      Rankings を開いても、その局の成績が無い
- [ ] **ボタンを押さずに、遊び終えた結果が自動で送られ、Rankings に自分の成績が載る**こと。
      **ホームのゲームのデイリー / レベル / フリーを、Today や Club の画面を開かずに遊ぶ**
      (Today からでなく、ゲームの普通の入口から)。結果画面に **`Sent to <Club>` の状態 1 行**が
      出て、ボタンが無いこと。Club を開くと、全員同じ盤面のデイリーは `Today` に、それ以外は
      そのゲーム × モードの `Rankings` に自分の成績が載る。対象ゲームは複数(Sudoku /
      Minesweeper / Water Sort に加え、この版で収録した 11 本のうちデイリーのあるゲームを少なくとも
      1 つ)。**Minesweeper(または Number Recall)のデイリーは `Today` ではなくランキングの表に載る**
      こと。ランキングは各人の自己ベストの並びで、盤面は人ごとに違ってよい。熱心さの順位・
      ストリーク・カウントダウンが出ていないこと
- [ ] **Minesweeper で地雷を踏んだ局・Number Match の行き止まり・Dominoes で勝てなかった局は何も送られない**
      こと。点数を競うゲーム(2048、対 CPU の Reversi など)は、ゲームオーバーや負けの局も点数がランキングへ
      送られる(判断 30。これは正しい動き)。
      そのデイリーをあとで完了すると、その結果が `Today` / ランキングに載る(失敗が挑戦を確定させない)
- [ ] 送信の失敗が遊びを止めない: **機内モードのまま**局を最後まで遊べ、結果画面が普通に出ること。
      状態の行は `Will send when you open the Club`。**未送信の結果は端末に残り、機内モードを解除して
      Club を開き直す(または次の局を遊び終える)と送られる**こと。**アプリを起動しただけでは
      送られない**こと(起動時の再送は無い)。失敗表示で操作がふさがれない
- [ ] **2 つの Club に参加した端末**で、結果が**両方**へ送られ、状態の行が
      `Sent to 2 Clubs`(片方に届かなければ `Sent to 1 of 2 Clubs. …`)になること。
      同じデイリーの 2 度目の完了は何も言わず、先に送った結果が残ること
- [ ] **対象外のゲームは何も送らない**こと: Brick Breaker / Bubble Pop / Checkers /
      Connect Four / Gomoku / Ludo と、ティアに一致しない Water Sort のレベルの結果画面に、
      Club の状態の行が出ず、リクエストも出ない
- [ ] **Report**: Rankings / Today(挑戦の結果の行)/ Members の他人の**名前を押す**と Member 画面が開き、
      報告はその**末尾**の `Report` から行う(行にボタンは無い。**自分の名前は押せない**)。確認ダイアログ
      (`Report this nickname?`)を通り、確認すると `role="status"` の 1 行 `Reported` が出て、画面が壊れない
      こと。**ボタンは残り、もう一度押しても無害**(サーバは 204 で何も変えない。「1 人 1 回」ではない)。
      **持ち主の端末でも他人の名前は押せて** Member 画面が開くが、末尾には `Report` ではなく `Rename` /
      `Remove`(`Remove` の確認は終わり方が 2 つ — 結果は残す / 結果も消す)が出て、`Report` は無い。
      持ち主の側で、通報された名前を**変更**(`PATCH /members/:id`)・
      **結果ごと削除**(`DELETE /members/:id?purge=1`)でき、ランキングの行に反映される
      こと(Public の持ち主は PixApps。[club.md](architecture/club.md) §17-3)
- [ ] **Members**: Club の画面に、人数つきの 1 行 `Members`(`{n} members`)があり、押すと Members 画面が
      開く(一覧は Club の画面に出ていない)。持ち主の端末では、通報された人の `Reported` 節が Members 画面の
      先頭にある。新しい順に 50 人が並び、**残りがあるときだけ** `Show older members` が出て、押すと
      `GET /members?before=<id>` で次の 50 人が足される(押した分だけ。自動では読み込まれない)。
      `GET /members?before=` に 404 を返す古いサーバでは、ボタンが黙って消えて画面は壊れない
- [ ] **Member 画面**: 名前・参加日と、その人が入っている表が「Your rankings」と同じ行の形(ゲーム ·
      モード、順位、件数、最良の値、1 つ上との差)で並び、**行を押すとその表(そのモード)が開く**こと。
      通算・局数・最終プレイ日時などは載らない。`GET /members/:id` に 404 を返す古いサーバでは、題は押した
      名前のまま `That no longer exists.` の 1 行が出て、`Report` は出る(画面が壊れない)
- [ ] **Disconnect**: 接続を切ると、端末が Club の宛先へ以後 1 件も通信しないこと
      (§5.16 と同じ見方で確認。切断のあとに遊び終えた結果も送られない)。切断後もゲームの進行・
      統計は何も変わらないこと。**切断では記録が消えない**こと(Public の Rankings に自分の行が
      残っている — 別の端末か Web 版から見る)。切断した端末は、起動しても Club を開かなくても
      通信しないこと(切断した Club の資格 `departed` は何も起こさない。
      [club.md](architecture/club.md) §4-1)
- [ ] **同じ端末で入り直すと同じメンバーに戻る**こと(判断 43。[club.md](architecture/club.md) §7-4):
      Public に参加して 1 局遊び、`Disconnect this device` → もう一度 `Join the Public Club House`。
      表示名を**変えて**入り直すと、新しい行が増えずに**同じ行が新しい名前になり**、前の記録が残って
      いる(Rankings の件数が増えない)。切断前に Owner だった端末は Owner のまま。**同じ名前で入り
      直しても同じ行**であること。Android・iPhone それぞれで。**`Reset Local Data` のあとに入り直すと
      新しいメンバーになる**こと(古い行は残る)。これは仕様であり、不具合として扱わない
- [ ] **自分の名前を変えられる**こと(Club の Settings › `Change your name`): 変えた名前が Rankings と
      Today の自分の行・Members に反映される。参加と同じ表示名の規則(空・25 文字以上・制御文字など)が
      はたらき、拒まれても画面が壊れない。**通報された名前を自分で変えても、持ち主の `Reported` の
      数は消えない**こと(持ち主が変えたときだけ消える。[club.md](architecture/club.md) §17-3)
- [ ] **自分のランキングの行を 1 件消せる**こと(Rankings › 表の画面の自分の行の横の削除ボタン。
      [club.md](architecture/club.md) §9・§16-2): 確認(危険色のダイアログ。この表の自分の記録が消える・
      次に終えた局はまた入る・元に戻せない)→ 確認するとその行だけが消え、件数と 1 位が直る(ほかの表・
      ほかの人の行・Today は変わらない)。**メンバーのまま Club に居る**こと(Members に残る)。**消したあとに
      その表のゲームを 1 局遊び終えると、また送られて表へ入る**こと。50 位より下で末尾に足された自分の行
      にもボタンがあり、**ほかの人の行にボタンが無い**こと。**機内モードで遊んだ未送信(同じ表)があるとき
      に消すと、そのあと Club を開いても消したはずの行が復活しない**こと(同じ表の未送信は先に捨てられる)。
      Owner の端末でもできること
- [ ] **自分のデイリーの結果を消すと、その挑戦へは送れない**こと(Today › 挑戦の画面の自分の行の横の
      削除ボタン。[club.md](architecture/club.md) §9・§5-4): 確認(この挑戦から自分の結果が消える・
      この挑戦へはもう結果を送れない・元に戻せない)→ 確認すると自分の結果が消え、挑戦の人数が減る。
      **同じ日のデイリーをもう一度遊び終えても結果は載らない**こと(サーバが `409 already_submitted` で
      断り、アプリは何も言わずに「届いた」と同じに扱う。エラーも再試行も出ない)。**ランキングの行は
      デイリーの結果とは別で、消していなければそのまま残る**こと。全部の記録を一度に消すボタンが
      **どこにも無い**こと(Settings にも)。ダイアログの 3 つの文は、en と ja で内容が合っていること
- [ ] **招待リンクの入口が無い**こと(v1.4.0 は隠す。判断 44。[club.md](architecture/club.md) §7-3):
      設定 › Advanced › Club House(接続 0 件・1 件・2 件以上のそれぞれ)に `Join with an invite link` が
      無く、`Coming Soon` の予告も無いこと。持ち主の Club の画面に `Invite`(招待 URL・QR)が無いこと。
      **招待 URL(`https://<endpoint>/join#invite=…`)をブラウザで開いても参加画面が出ない**こと
      (fragment は住所欄から消える)。Public への参加は今までどおりできること
- [ ] §5.14 のバックアップに、メンバートークン(`sg.club` / `sg.clubOutbox`)が
      入らないこと

**未確認は未確認として書く。**実機が片方しか無い、サーバが未デプロイ、通報や持ち主の
対処をまだ通せていない、といったときは、チェックを入れずに「何を確認できなかったか」を
この節の下に残す。この節はまだ誰も実機で通していない。

## 5.18 PixApps のほかのアプリ([architecture/collection-home.md](architecture/collection-home.md)「PixApps のほかのアプリ」, issue #276)

5.6 と同じ危険(端末ごとのストア・オフライン・広告との近さ)を、アプリと Web の両方の
コレクションホームの最後尾で繰り返している。加えて、**別アプリの説明を Simple Games の
画面に置く**ので、文言が相手のアプリの公開ページと食い違っていないかを見る。

- [ ] 位置が**最後のカテゴリの後**であること。ヒーロー・お気に入り・最近遊んだ・
      Club House の行・カテゴリの途中には出ない。Web 版では広告枠より上、フッターより上
- [ ] 検索中(未入力・一致あり・0 件のどれでも)出ない。「PixMeal」「PixTale」で検索しても何も出ない
- [ ] ゲームの数・カテゴリ・お気に入り・最近遊んだ・Action Sheet・統計に混ざらない
      (PixTale はゲームだが、Simple Games の収録ゲームではない。2026-11-25 から一覧の 3 行目)
- [ ] **Android 実機**で各行が Google Play の掲載ページを開き、戻る操作でコレクション
      ホームに戻ること(スクロール位置が飛んでも、ゲーム一覧に戻れればよい)
- [ ] **iPhone 実機**で各行が App Store の掲載ページを開き、アプリに戻れること
- [ ] Web 版で、Android のブラウザは Google Play、iPhone / iPad は App Store、
      PC は pixapps.ai の各アプリのページを開く(`services/pixAppsLinks.ts`)
- [ ] **6 つのストアの掲載ページと 3 つのページが実在する**こと。開発者が
      Simple Games と同じであること(PixMeal / PixWork は 2026-10-29、PixTale は 2026-11-25 に
      HTTP で確認済み —— PixTale は両ストアとも 2.0.3。リリースごとに見る)
- [ ] 3 本の 1 行の説明が、その時点の pixapps.ai の各アプリのタグラインと一致していること
      ([BRAND.md](BRAND.md)「PixApps のほかのアプリの書き方」)
- [ ] 幅 600px 以上で 3 行が崩れないこと(600〜899px は 2 列で 3 行目が下に回り、900px 以上は 3 列)
- [ ] 機内モードで出ないこと。出ないだけでゲームは止まらないこと
- [ ] 行を押すまで追加のネットワークリクエストが出ないこと(DevTools の Network で確認)
- [ ] 14 言語 × 狭い画面(320 / 360px)× ライト / ダークで崩れず、横スクロールが出ないこと。
      カテゴリの棚・Web の広告枠と見間違えないこと
- [ ] Web 版で、行の当たり判定と広告ユニットの間が 16px 以上あること
- [x] **高リスクキーの門**(§3)に `moreFromPixAppsTitle` / `moreFromPixAppsBody` /
      `pixMealTagline` / `pixWorkTagline` の 12 言語 × 4 キー = 48 件が入っていること。
      2026-10-31 に 48 件とも門を通した(`i18n:gate status` は「Gate complete」、`i18n:gate:check` が緑。
      手順は [I18N_POLICY.md](I18N_POLICY.md)「リリース前の門」)
- [x] 2026-11-25 に足した `pixTaleTagline` の 12 言語 = 12 件が門を通っていること。
      同日に 12 件とも通した(独立逆翻訳 → オーナーの読み。`i18n:gate status` は「Gate complete」、
      `i18n:gate:check` が緑)

## 5.19 遠隔対戦([PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「遠隔対戦」, issue #280)

2026-12-01更新: 接続開始・復旧時だけの補助サービスを実装し、1.8.7(10808)の
TestFlight／Android内部テスト配布を準備する。一般公開は1.9.x。
[ベータ実施記録](plans/2026-12-01-remote-signaling-beta.md)と
[現行API契約](../services/remote-signaling/API.md)を正本とする。

- [ ] 正常対戦中の補助接続が閉じ、ゲーム／チャットが直接通信することを実機で確認する。
- [ ] 招待1回共有、2台／4台の一局、前面復帰、回線変更、待機期限と再試行を実機で確認する。
- [ ] 補助サービス停止時に既存の直接対戦が継続し、新規・復帰は案内して終了する。
- [ ] 未利用時は接続補助・STUN通信ゼロ、利用時は期限／サイズ／回数／部屋数の上限を守る。
- [x] 1.8.7(10808)のTestFlight内部グループDev Team（VALID/IN_BETA_TESTING、日英説明）とPlay内部テストrelease33（13:51 JST公開）を画面/APIで確認。詳細はベータ実施記録。
- [ ] 1.9.x一般公開前に、実機結果、翻訳の独立逆翻訳・オーナー確認、ストア申告を確認する。

以下は2026-11-14の旧方式の履歴であり、現行版の合否にはそのまま使わない。
返事リンク、再接続リンク、補助サーバーなし、グループチャットなしの記述は廃止した。
認証・保存・IP開示・実機確認という目的は現行方式でも維持する。

### 旧方式チェックの履歴（現行の出荷チェックではない）

前提: この方式で出すかの判断(Go / No-Go)が issue #280 で Go になっていること。Phase 1 の実測で決める値
(候補の収集を打ち切る秒数、招待の期限など)は、その結果で上の 2 文書を改めてから、ここで確かめる。
実機の Android と iPhone の両方で、同じ LAN にいない 2 台(セルラーを含む)で通す。

- [ ] **触っていない端末は WebRTC / STUN の通信を 1 件も出さない。** 招待を作っても開いてもいない端末で、
      起動 → ホーム → 対象ゲームのトップ → 近隣対戦(BLE / LAN)の画面 → 戻る、の間に STUN の問い合わせも
      UDP の通信も出ない。近隣の画面を開いただけでは remote/ のチャンク(`nearby-` で始まる名前)を読まない。
      招待を作る画面・招待を開いた画面でも、開示に同意するまでは STUN へ問い合わせない。同意した後の宛先は
      `stun.cloudflare.com` の UDP 3478 だけで、TURN と relay 候補が無い。
      **測り方に注意**: §5.16 の見方(WebView の DevTools の `Network.requestWillBeSent`)は HTTP の要求を
      見るもので、WebRTC の UDP(STUN を含む)は映らない。ここで 0 件と言えるのは、端末の外での
      パケットキャプチャか、WebRTC の内部状態を見る道具(`chrome://webrtc-internals` など)で見たときだけ。
      後者が端末の WebView で使えるかは確かめていないので、使う道具は出荷前に端末で決める
- [ ] **招待を作る前と、招待を開いて参加する前に、開示と同意の画面が出る。** 招待と返事に入る IP アドレスが
      相手(転送された人を含む)と STUN 事業者(Cloudflare)に伝わること、IP からおおよその地域が推定され
      うること、PixApps は招待・返事の中身(そこに入った IP を含む)を受け取らず保存しないことを伝える。
      招待を受ける `pixapps.ai` のページを開いた場合のページ取得の扱いは、下の判断の記録に合わせて書く。
      同意しなければ招待は作られず、
      参加もしない。en と ja で内容が合っていること
- [ ] **招待は 1 席に 1 つで、1 回だけ使え、期限がある。** 招待を持つ人は host の承認なしに着席する。
      同じ招待を 2 台目で開くと断られ、席は動かない。期限の切れた招待も断られる。招待を作れるのは対局と
      対局の間だけで、対局が始まった時点で使われていない招待は無効になる。招待を渡す画面に、転送された
      招待は先に開いた人が座ることが出る。host は着席した人を近隣と同じ手段で外せる(固定席の 11 本では
      ブロックか CPU への切り替え、1 対 1 の 17 本ではブロックで、その集まりは終わる)
- [ ] **招待と返事に端末の LAN 内アドレスが無い。** 招待と返事の中身を実際に取り出して読む。候補は srflx だけで、
      srflx の raddr も無い。host 候補(私設 IPv4・IPv6 の LAN 内アドレス、iOS の `UUID.local`)が無い。
      Wi-Fi とセルラーの両方で、Android と iPhone のそれぞれが作った招待と返事を見る。中身は契約の項目
      (招待は形式の版・gameId・label・募集名・protocol・席・期限・最小化した SDP・招待秘密、返事は
      形式の版・招待の識別子・最小化した SDP)だけで、報酬・紹介コード・送信者を追う識別子が無い
- [ ] **iOS で出さない 2 本(Texas Hold'em / Blackjack)**: Android の host が作った 2 本の招待を iPhone で
      開いても、アプリで開かず着席しない。理由は表示しない(近隣の前例どおり。§4.7 の扉の一覧)
- [ ] **再接続は再接続のリンクと継続鍵の確認で、承認なしに同じ席へ戻る。** 切れると近隣と同じく席と
      盤面を保持して待つ(離席)。自動で相手を探し直さない。host が出す再接続のリンクに返事を返すと、
      承認なしで同じ席へ戻り、盤面が続く。再接続のリンクを別の端末で開いても断られ、席は取られない。
      host 自身が切れると全員が離席になり、host が席ごとに作り直した再接続のリンクで戻れる
- [ ] **直接つながらないときに案内が出る。** TURN を使わないので、つながらないネットワークの組み合わせが
      ある。失敗すると案内が出て(近くにいるなら近隣対戦を勧める)、画面が固まらない。開始の最後の段階では
      2 人ともアプリを前面に出す必要があることを、画面が伝えている。iPhone のロックダウンモードでは
      「この端末では使えない」と出る。iOS の下限(15)の実機で `RTCPeerConnection` が使えること
      (資料ごとに版が食い違うので、実機で確かめる)
- [ ] **前面だけで遊ぶ。** 遠隔のための接続維持の通知・背景処理・背景モードが無い。遠隔のために Android の
      権限(INTERNET のまま)と iOS の Info.plist が増えていない
- [ ] **WebRTC の SDK・native の実装を足していない。** remote/ が使うのは WebView 標準の `RTCPeerConnection`
      だけで、npm・Gradle・SPM / CocoaPods の依存に WebRTC 系のライブラリが無い(`check-principles.sh` §1c が
      緑であることに加え、依存の差分を人が読む)
- [ ] **チャット・記録は近隣と同じ。** 1 対 1 ターン制の 17 本は host がチャットの有無を選び、初期値は OFF。
      固定席の 11 本(2 席の Durak を含む)はチャットなし。
      表現チェック・通報・ブロックが近隣と同じに働く。遠隔の対局は Nearby 専用の端末内履歴に入り、ソロの
      保存・統計・Club に混ざらない。招待・返事・接続の情報が履歴・バックアップ(§5.14)・ログに残らない
- [ ] **Web 版に遠隔対戦が無い。** 無効なボタンとアプリ専用の説明だけで、Web 成果物とエントリの初期グラフに
      `src/nearby/remote/` が無い。招待を `pixapps.ai` のリンクで渡す場合(パスは未定)、受けるページは
      フラグメントの中身を読まず、送らず、計測しない(そのページの Network で確かめる)
- [ ] **オーナーか専門家の判断を記録した**(PRODUCT_PRINCIPLES「遠隔対戦」15。2026-11-14 時点ですべて未決):
      相手と STUN 事業者が IP を受け取ることを Google Play のデータセーフティと App Store の App Privacy で
      どう扱うか(§4.7・§6)。STUN の問い合わせが暗号化されないことと、データセーフティの「転送時の暗号化」の
      回答。招待が転送されうることと、年齢区分(IARC)・App Store のユーザー間交流・UGC の回答。招待を受ける
      `pixapps.ai` のページにサイト共通の計測(GA4)を載せるか。公開プライバシーページ(pixapps-landing)の
      遠隔対戦の節。日本の電気通信事業法の外部送信規律に当たるか。決めた申告とページは、この版が利用者に
      届く前に公開する
- [ ] **遠隔対戦の開示の文言が高リスクキーの門を通っている**(§3、[I18N_POLICY.md](I18N_POLICY.md)
      「リリース前の門」)。I18N_POLICY のとおり、IP が相手と STUN 事業者に伝わることの開示と、招待の性質
      (承認なしで座れる・転送された招待は先に開いた人が座る・1 回だけ・期限がある)を伝えるキーのすべて。
      実装で決めるのはキーの件数だけである
- [ ] **公開文面をこの版に合わせて改めた**([BRAND.md](BRAND.md)「表現ルール」、PRODUCT_PRINCIPLES
      「遠隔対戦」14)。出荷するまでは書かないので、改めるのはこの版からである。「The games never go online」の
      ように Core 全体を主語にした文を、ソロ / CPU 戦を主語にした文へ改める。遠隔対戦について「オフライン」
      「サーバーなし」と言わず、「host がすべての参加を承認する」とも言わない(掲載の「The host approves every
      join.」のような文が遠隔を含めて読めないかを見る)。上の 2026-11-05 の節の審査向け説明案(「対人戦は
      近隣Bluetooth/同一Wi-Fiのみ」)は、遠隔対戦を出す版の Google Play の提出では使わず、書き直す

**未確認は未確認として書く。** 実機が片方しか無い、パケットキャプチャを取れなかった、つながらない
組み合わせしか試せなかった、といったときは、チェックを入れずに「何を確認できなかったか」をこの節の下に
残す。この節はまだ誰も通していない。

## 5.20 12 か月パスを含む版だけ(1.10.0 の予定。[architecture/managed-clubs.md](architecture/managed-clubs.md) §9)

2026-12-03 に承認した Club House のオーナー向け 12 か月パス(自動更新なし)の購入の画面は iOS / Android の
アプリに入り、サーバーがパスを売り出したときだけ出る。この節は、その画面を含む版を出すときに通す。
含まない版では対象外。下の項目はどれも実ストア・実機で
確かめる項目で、まだ確かめていない。

- [ ] ストア商品 `club_pass_12m` が両ストアにあり、自動更新の商品でない(iOS は非更新サブスクリプション、
      Android は 1 回限りの商品)。
- [ ] サンドボックス・テスト購入が本番サーバで反映され、`test` として区別される。広告削除
      (`remove_ads`)の公開版でのテスト購入は、今までどおり受け付けられない。
- [ ] 購入の入口がオーナー画面だけにある(ホーム・ゲーム画面・Settings・メンバーの画面・Web に無い)。
- [ ] アプリを入れ直して「以前の購入を確認」で契約キーを戻せる。復元の前の確認文に、ほかの端末と
      バックアップの古い鍵が使えなくなることが出る。
- [ ] 期限切れ: 下限のクラブ(最も古い 1 つ・5 名まで)は動き、それ以外は新しい参加・記録・対戦が止まり、
      閲覧と削除は通る。進行中の対戦は切れない。
- [ ] 期限切れで止まったクラブで、ホストの募集・メンバーの着席・つながったままの次の一局が断られ、
      断られた操作の画面にだけ「このクラブは、今は新しい対戦を受け付けていません。対戦順位と記録は
      残ります。」が出る(対戦タブ・ほかの席の端末・ほかの画面には出ない)。アプリを一度裏へ回して
      戻っても、別の失敗の行に変わらない(募集・着席で断られた画面では、同じ行が出たまま残る)。
      残り回数は減らない。オーナーが買い直したあと、断られた人が同じ画面で再試行すると通る。
      次の一局では、ほかの席がもう一度「準備できました」を押すと始められる。
- [ ] グループで、ほかの席が全員「準備できました」を押したあと、ホストが「このメンバーで開始」を押す前に
      クラブを止める。押すと開始の確定が断られ、ホストに同じ 1 行が出る。残り回数は減らない。空いていた
      席は CPU のまま残る(2 人の対戦では、2 人目が準備した時点でホストの端末が自動で確定を送るので、
      その間に止められない)。
- [ ] 期限のお知らせが、決めた 3 か所に、期限の 30 日前から期限の 30 日後まで、日付だけの 1 行で出る
      (期限のあとは「終わりました」の行)。それ以外の期間・OS の通知・カウントダウン・ダイアログ・
      閉じるボタン・色や動きでの強調・Core の画面・メンバーの端末には出ない。
- [ ] 配布済みの 1.9.1 が、パスで延びた契約と期限切れの契約を今までどおり読める。
- [ ] 残りが 12 か月を超える間は購入ボタンが出ず、12 か月以下で買うと期限が 12 か月延びる。
- [ ] 返金したパスが、サーバの再確認で取り消され、まだ来ていない分だけ期限が短くなる。
- [ ] 期限切れでクラブが 1 つも無ければ、1 つ目を作れる(新しいアプリ)。下限のクラブは 5 名で参加を止める。
- [ ] Trial だけの契約では、「以前の購入を確認」で鍵が戻らない。
- [ ] 期限のお知らせが、運用者が付与した Basic にも出て、通常の Trial には出ない。
- [ ] 公開中の面(ストア掲載文・LP・スクリーンショットの短句・GitHub リポジトリの説明)の短句を、
      販売開始と同じ日に「自動更新なし」へ置き換えた([BRAND.md](BRAND.md))。
- [ ] 規約・プライバシーに、12 か月パスの購入・期限・返金と、ストアへ渡す結び付けの値の扱いを、
      販売開始までに書き足した(返金と購入の取り消しの条件は、次の項目のとおり、サーバーが購入を出す前に)。
- [ ] サーバーがパスの購入を出す前(ストアの審査のために出すときを含む)に、規約に 12 か月パスの返金と
      購入の取り消しの条件が載っている(購入の確認の画面の 1 行「購入の取り消しと返金の条件は、利用規約に
      書かれています。」は、それまで偽。この画面は、サーバーが購入を出している間だけ開ける)。確認の画面の
      「利用規約」を押すと、その条件が書かれた規約が開く。

## 6. ストア掲載

- [ ] `apps/simple-games/store/listing.md` の文言を各言語へ反映
- [ ] スクリーンショットを撮影(盤面中心・文字は最小限)
- [ ] プライバシーポリシーをホスティングし、URL を Play Console に登録
- [ ] データセーフティ欄を公開ページ <https://pixapps.ai/simple-games/privacy> と
      一致させる(そこが正本。[PRIVACY_POLICY.md](PRIVACY_POLICY.md) はポインタ)。
      Meta を有効化するリリースでは SDK 経由の収集・共有も含める(§5.15)。
      **2026-09-29 の自動送信への変更以降、この収集は「任意」ではなく自動 ―― 対象
      地域の新規インストールでは利用者の選択なしに発生するため、そう申告する。**
      Device or other IDs に広告 ID(Advertising ID、Meta と共有)を追加する。
      公開プライバシーポリシーも同じ内容へ更新し、**v1.3.1(新仕様)が利用者に
      届く前に公開**する
- [ ] **Club House(Public)の分も、データセーフティ欄と App Store のプライバシー
      ラベルに入れる。** 参加した人についてだけ発生する収集で、内容は表示名、結果の
      数値(時間・手数・スコア)、シード / 盤面の識別子、端末に結びつくメンバー
      トークン、そしてレート制限のために処理される IP アドレス。**参加している間は、遊び終えた
      結果が自動で送られる**(結果ごとの選択ではない。参加が選択で、参加の前に開示する。
      [club.md](architecture/club.md) §7-4)ので、「利用者が送信を選ぶ」ではなく、参加した人については
      自動の収集として申告する。Public では表示名と
      結果が参加者に見え、pixapps.ai の公開ページにも出る。参加しない端末では
      一切発生しない(§5.16)。公開ページのプライバシーポリシーの Club House 節と
      同じ内容にそろえ、**この版が利用者に届く前に公開**する。Meta を有効化する
      リリースでは、その分も別に足す(上と §5.15)
- [ ] **遠隔対戦を出荷する版では**(2026-11-14 時点で未実装)、招待と返事で相手(転送された人を含む)と
      STUN 事業者(Cloudflare)に IP アドレスが伝わることを、データセーフティ欄と App Store の
      プライバシーラベルでどう扱うかを先に決めてから申告する。扱いは未決で、オーナーか専門家が決める。
      PixApps は招待・返事・IP を受け取らない。門は §5.19
- [ ] **ユーザー生成コンテンツの審査の期待を確認する**(Apple Guideline 1.2 /
      Google Play の UGC ポリシー)。Public には他人の表示名が並ぶので、報告
      (Report)と持ち主による名前の変更・削除の仕組みが、審査が求める水準に
      足りているかを人が読んで判断する。このアプリにブロックの機能は無い。
      **足りているとは書かない — 審査の結果が出るまで未確認**
- [ ] 設定画面の「プライバシーポリシー」「利用規約」が実機で開くことを確認
      (アプリは文面を同梱せずリンクするだけになった)
- [ ] 「Coming Soon」表記や未実装ゲームの名前が掲載文に含まれていない
- [ ] App Store の掲載(14 言語の説明文・宣伝文・キーワード・サブタイトル・新機能・スクリーンショット)が
      `apps/simple-games/store/listing.md` の「App Store (iOS)」の正文に従い、iOS で出さないタイトルの名前・
      チップ・ポイントの開示文・Android の本数(80 / 16 / 28 / 4 席 10)を含まない。Play の文を ASC に貼らない
      ([PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「iOS で出さないタイトル」、2026-11-11)
- [ ] GitHub リポジトリの description / homepage / topics が [BRAND.md](BRAND.md)
      「GitHub リポジトリの公開 metadata」の値と一致し、homepage がリダイレクトなしで
      開く(ゲーム数は書かない)

## 7. 公開

- [ ] **タグを打つ前に** iOS の版をそのタグに合わせて main へ入れておく
      (§4.7 の 1 項目目。`pnpm --filter simple-games ios:version set <version>`。
      合っていなければ `android-release.yml` が AAB を作る前に落ちる)
- [ ] タグ `v<major>.<minor>.<patch>` を打って push する
      (`android-release.yml` が署名済み AAB + 確認用 APK を出す)
- [ ] ワークフローが緑(署名 secret が無ければ失敗する)
- [ ] **どの端末にも入れる前に**(内部テスト・TestFlight も)、そのタグで正式収録(registry に `channel` が
      無い)の全ゲームの共有 LP が本番で 200 であることを確かめる:
      `pnpm --filter simple-games share:check --ref v<major>.<minor>.<patch>`
      (`scripts/share-landing-check.mjs`。リダイレクトなしの 200 で、そのゲームの LP であり、
      「アプリには入っていません」の LP でないこと)。落ちたら、そのタグから Web 版を Publish してマージし、
      本番に出てからやり直す。Web 先行から正式収録へ移すゲームがある版では、この順でないと必ず落ちる
      ([共有リンク](architecture/share-links.md)「Release gate」)
- [ ] AAB を Play Console の**内部テスト**トラックにアップロード(手動)
- [ ] 内部テストトラック経由でインストールして動作確認
      (課金とレビュー導線はこの経路でしか確認できない)
- [ ] iOS は同じタグの内容から Archive し、TestFlight へ上げる(Mac 上の手作業。
      `ios/ExportOptions.plist` + App Store Connect API キー。§4.7)
- [ ] 段階的公開で開始する

作り直すときは `build.gradle` ではなく**新しいタグ**を打つ。`versionCode` はタグから
導出され、Play は同じ `versionCode` を二度受け付けない。iOS のビルド番号も同じ式で
導く(`ios:version set`)ので、作り直しは**新しいタグ + iOS の版の更新**が対になる。

## 8. 公開後

- [ ] クラッシュ報告を確認(Play Console)
- [ ] 翻訳の指摘を Issue で受け付ける([CONTRIBUTING.md](../CONTRIBUTING.md))
- [ ] 次のゲームを追加しても既存ゲームのデータが失われないことを、
      アップデート前後で確認する

## 人間にしかできない作業(コードでは代替不可)

1. Play Console のアプリ作成・掲載・公開
2. AdMob のアプリ登録とバナーユニット作成
3. アプリ内商品 `remove_ads` の登録
4. 署名鍵の作成・保管
5. スクリーンショット等のストア素材
6. プライバシーポリシーのホスティング
7. 高リスクキーの逆翻訳を**作者が読んで承認する**(§3 の門。
   `i18n:gate approve <locale> <key> --by <who>`)。逆翻訳を作らせるところまでは
   別セッションや Codex に出せるが、「約束が壊れていないか」の判定は作者が読む
   ほかない([I18N_POLICY.md](I18N_POLICY.md)「リリース前の門」)
8. ゲーム別 Landing Page(pixapps.ai)の作成
9. GitHub リポジトリの Description / Website / Topics の反映
   ([BRAND.md](BRAND.md)「GitHub リポジトリの公開 metadata」が正本。About 欄は
   手入力で、CI は検査しない)
