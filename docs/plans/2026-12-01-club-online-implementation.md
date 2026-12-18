# Club Houseオンライン対戦の実装・配布準備

2026-12-01。製品判断の正本は [club-online-play.md](../architecture/club-online-play.md)。本書は検証記録で、配布・公開・実機確認の完了記録ではない。

## 実装

- Club Houseトップとクラブ内に同じ残高・広告追加ボタン。初期3、日付変更は `max(balance, 3)`、署名検証済み広告1回につき5追加。
- 会員限定の最大3件の募集候補、既存5名Trialも対応。ゲーム別入口からClubとゲームを選べる。記録自動共有は加入と別の選択。
- 各人の残高を対戦開始時に一括で消費。レートはクラブ別でゲームを共用。CPU混成、Blackjack、Spadesはベータではレート対象外。
- 対戦・チャットは直接P2P。会員・残高・広告・開始・結果は短いサーバー通信。通常Core/Webの起動だけでオンライン台帳やリワードSDKを起動しない。
- 募集中に前景内でソロ/CPUを遊べる。到着は状態表示し手動復帰、非表示ではReady解除、120秒応答なしで募集停止、背景でも停止。
- バックアップはオンラインキーを引き継ぎ、同じ台帳へ戻る。残高・レートの数値や利用同意・広告の一時状態は復元しない。

## ローカルビルドの広告設定

AndroidはGitHub Actions Secretsの `ADMOB_ANDROID_REWARDED_ID`、iOSはGit管理外の `apps/simple-games/.env.local` の `ADMOB_IOS_REWARDED_ID` を用いる。iOSの既存ローカル配布用設定にも同じ値を保存した。値そのものはこの記録に載せない。

新しい `pnpm build:native ios --ads=production` がiOSの設定を明示的にViteへ渡す。
実際にこのコマンドを実行し、生成物にiOSのリワードIDと既存バナーIDが入り、Androidの本番リワードIDが入らないことを確認した。通常のVite/Webビルドは非VITE名のローカル設定を自動公開しない。`--ads=test` と `--ads=disabled` を別に持つ。このコマンドはWeb assetsまでで、署名・Capacitor同期・App Store uploadは別工程。

## 確認できたこと

- アプリ全体の型チェック・lint、ブランド原則の静的ガードが成功。
- Club/API/残高/広告/バックアップ/設定/入口/翻訳・import境界を含む40ファイル841テストが成功。
- P2Pの変更は開始確認ACK、4人/CPU/再戦、結果再送、期限とサーバー時計、非表示・背景の個別回帰テストで確認。
- iOS用test広告ビルドとWebビルド、広告成果物の分離、サイズgateが成功。実際の署名済みiOS/Android配布物の検査ではない。
- 接続サーバーとClubのNode/Workers API契約テスト・型チェック・ビルドを確認。Club全体のWorker起動タイムアウト1件は同じファイルを単独再実行して12件成功。実サービスの確認とは区別する。
- 高リスク9キー×12言語の独立逆翻訳を準備し、ハッシュとともに [確認資料](2026-12-01-club-online-backtranslation-review.md) に記録。作者承認は未取得でstrict release gateは108件が未承認。

## レビュー用PRと画面確認

- [アプリ・台帳 PR #336](https://github.com/yosuke1024/simple-games/pull/336): 先行PR #335の上に積むdraft。
- [Club会員API PR #17](https://github.com/yosuke1024/simple-games-club/pull/17): CIのverify/imageが成功。
- [日英プライバシー説明 PR #250](https://github.com/yosuke1024/pixapps-landing/pull/250): 1ページだけのdraft。公開していない。

ClubRootトップ・OnlineClubScreen・OnlineBalanceの実TSXを用いたローカル描画で、ja/en/de/hi、320/390px縦・844px横、残高0/3/8を計28ケース確認した。広告追加ボタンの表示と押下、横はみ出し・重なり・描画例外なしを確認。本番通信・実広告はモックし、外部リクエスト試行は0。実機WebView、Safe Area、OSの文字拡大、広告SDKの実表示は未確認。

初回CIでは新しい候補検索gateがWeb成果物へNearby実装を残す問題を検出した。dynamic importの直前に明示的なWebビルド判定を置き、Web内のNearbyチャンク0、nativeの接続実装維持、既存 `nearby:isolation` と関連27テストの成功を確認した。検査ルールは緩めていない。
また、既存6×6数独テストがランダム盤面の無効化キーを誤答検証に使う不安定さを固定seedで再現し、無効キー・非重複誤答・重複誤答を明示するテストへ直した。ゲーム規則・実装は変えていない。対象20テストが成功。

## 配布前に残ること

- 独立逆翻訳の作者レビューと、その後のstrict翻訳gate。
- 会員確認APIの配備、両サービスの共有secret、オンライン台帳のmigrationと有効化。ソース既定値は `ONLINE_ENABLED=0`。
- AdMob両ユニットの報酬 `5 / matches` とSSV callback設定、実機での視聴・サーバー署名確認・一度だけ加算の確認。
- 日英プライバシー説明の改定案の確認・公開と、ストア申告との整合。オンライン台帳削除依頼の本人確認と実行手順は未整備。
- 新しい内部テストのbuild番号、正確なcommitを固定したCI、署名・アップロード・配布、および別回線の実機テスト。旧10809配布作業は再開していない。

オンラインAPIは既存beta originを参照する。`ONLINE_ENABLED=0` のままではv2とSSVは503で新機能の実機E2Eはできない。有効化時は旧匿名v1の新規募集が426になるため、内部テスト版の切替順を合わせる。

## ベータの制限

開始commit後は盤面表示前の強制終了でも1回消費済みとなり、自動返金・再起動復旧はない。結果の送信失敗は同じ部屋を開いている間に手動再送できるが、未送信結果はメモリ保持のため強制終了で失われる。直接P2Pが成立しない回線をTURNで救済しない。
