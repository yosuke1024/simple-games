# 1.8.13 — 別回線実機で確認した接続・戻り先の修正

ユーザーが接続したPixel 9 Pro（モバイル回線）とiPhone 11（Wi-Fi）を使い、
1.8.12 / 10897で調査した。修正版の配布先は既存のTestFlight内部グループと
Google Play内部テスト。一般公開は1.9.xの方針を維持する。

## 実機で確認したこと（修正前）

- 終了画面に残った古いオンライン起動情報で再開すると、5分の会員資格を更新する前に
  factoryが拒否し、「この端末ではインターネット対戦を利用できません」と表示した。
- Reversiの接続終了後、ヘッダの戻る／Android Backで、開始処理のない設定画面へ戻り
  「接続しています…」のまま残った。もう一度戻るとClubへ戻れた。
- iPhone募集→Android参加でReversiの接続、両端末の準備、双方向の着手反映を確認した。
- iPhoneを約20秒ホームへ出して復帰すると再接続し、続けた着手がAndroidへ反映された。
- Android募集→iPhone参加でHeartsの席情報が一致した。準備・退出もホストへ反映された。
  この試験は待機室までで、4人対戦やHeartsの完局確認ではない。
- Androidが募集を停止し、iPhoneの明示更新で一覧から消えることを確認した。
  停止と更新は約30秒間隔だったため、自動更新の不具合とは断定しない。
- Reversi開始で双方の残り回数は5→4。開始前に退出したHeartsでは4のままだった。
  完局していないため、レート更新や通知配信の確認とは扱わない。

証跡はworkspaceの`release-artifacts/device-connectivity-2026-12-02/`に保存する。
公開IP、SDP、資格、端末ログの本文をリポジトリへ転記しない。画面による成功判定と、
ログによるSDP交換の観測を区別する。

## 修正

1. 本人が明示的に開始・再試行するとき、期限切れまたは残り30秒以下の会員資格を更新し、
   同一クラブ・会員、有効期限、トークンを検証する。ゲーム・募集条件は維持する。
2. 更新失敗・背景化・一般的な通信失敗と、本当に非対応の端末の表示を分ける。
   更新中に退出・背景化した古い処理から接続を始めない。
3. 2人オンライン対戦の終了後に「戻る」を選ぶとClubへ戻る。
   明示的な再募集ボタンと、通常Nearbyの設定へ戻る動作は維持する。

対戦の直接通信、STUN、サーバーの要求上限・保存・通知・広告・プライバシーの扱いは変更しない。
すべての回線で接続できるようになったとは主張しない。

## 配布と修正後の検証

- [x] 1.8.13 / 10898のソース固定、同一SHAのCI・成果物監査。
- [x] TestFlight内部グループとPlay内部テストへ配布し、対象版を読み戻す。
- [x] 保存データを維持して両実機を更新し、終了後の戻り先を確認する。
- [x] 資格の5分経過後の明示再開と、別回線の接続・盤面同期を再確認する。

配布ソースは`8886502013151b484408ba28ccab5c855bf0bdb3`、タグは
`v1.8.13-internal.10898`。同じSHAの[main CI](https://github.com/yosuke1024/simple-games/actions/runs/46799954288)は
最終verifyを含む8/8ジョブ、[Android成果物監査](https://github.com/yosuke1024/simple-games/actions/runs/46799954346)は
on/offの2/2ジョブ、[Android署名ビルド](https://github.com/yosuke1024/simple-games/actions/runs/46799948307)は
1/1ジョブが初回で成功した。IPA・APK・AABの版、署名、本番広告・通知設定、同梱された
会員資格更新の修正を監査し、AppleのIPA検証も成功した。

TestFlightの対象ビルド`8505fe1e-c429-47dd-8986-7de2a631c384`は1.8.13 / 10898、
`VALID / IN_BETA_TESTING`、既存の`Dev Team`内部グループで利用可能な状態を読み戻した。
日英のテスト案内も準備原稿と一致した。Google Play内部テストはrelease 40、version code 10898が
対象trackの最新版となり、「内部テスターに公開」「12月2日12:17に公開」（Asia/Tokyo）を確認した。

配布証跡はworkspaceの`release-artifacts/1.8.13-10898/`にある`ci-verification.json`、
`ios-ipa-audit.json`、`android/artifact-source.json`、`android/artifact-audit.json`、
`testflight-status.json`、`play-internal-published.jpg`に保存した。

Pixelの既存アプリはPlay署名で、CIのupload署名APKとは異なる。
iPhoneの既存Development profileにはPush entitlementがないため、機能を削った
ローカル版へ置換せず、両OSとも既存の内部配布経路で更新した。

## 1.8.13 / 10898の実機確認（修正後）

2026-12-02、同じiPhone 11（Wi-Fi）とPixel 9 Pro（モバイル回線）で以下を確認した。
時刻はAsia/Tokyo。実機の画面で成功を判定し、修正前の試験とは区別する。

- TestFlightとGoogle Play内部テストから更新し、12:20 / 12:26に両端末の10898を確認。
  参加済みクラブと残り回数4回は維持された。
- iPhoneの終了画面を12:21:11から残し、5分以上後の12:26:19〜26に明示的に再開した。
  端末非対応の誤表示が出ず、新しいReversiの募集を開始できた。
- Androidは手動更新せず、12:26:48.934に新しい募集を自動で一覧へ表示した。
- 両端末が準備して開始し、12:27〜12:28に双方向の着手が反映された。
  両端末の盤面は黒3・白3で一致した。
- iPhoneを12:28:24.903から12:28:49.439まで約24秒ホームへ出して復帰すると再接続した。
  その後の着手も反映され、両端末の盤面が黒6・白1で一致した。
- 12:29にiPhoneから解散するとAndroidにも終了が反映された。iPhoneのヘッダの戻ると
  AndroidのネイティブBackでClubへ戻り、12:29:38.887に両方の残り回数3回・募集なしを確認。
  開始処理のない「接続しています…」画面へ戻る問題は再発しなかった。

画面証跡はworkspaceの`release-artifacts/device-connectivity-2026-12-02/`に保存した。
`ios-postfix-expired-retry.png`、`android-postfix-listing-auto.png`、
`ios-postfix-cross-network-moves.png`、`android-postfix-cross-network-moves.png`、
`android-postfix-after-ios-resume.png`、`ios-postfix-ended-back.png`、
`android-postfix-ended-back.png`が修正版の確認に対応する。

この試験は完局していないため、確定レートの表示・通知配送・4台の対戦・リワード広告の付与は
確認済みとしない。約24秒の背景復帰が成功したことを、全回線やすべての復旧条件の保証としない。

## 別に残す検討

復旧シグナリングが半完了のまま古いWebSocketを保持した場合、短い失敗が続くと
3回の試行を3・6・9秒で使い切る潜在ケースを一時テストで再現した。
修正前の約20秒と修正後の約24秒の実機背景復帰では発生しなかった。全復旧を遅くする変更や生きた相手の
無条件置換は行わない。明示的なbusy応答と期限内の再待機を検討する別課題として扱う。
