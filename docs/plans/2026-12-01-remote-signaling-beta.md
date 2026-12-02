# 接続補助サーバーとインターネット対戦のベータ公開方針

2026-12-01 JST。オーナーが方式と実装を指示し、他の改善も含めて1.8.6をTestFlight／Android内部テストへ配布するよう依頼した。一般公開は1.9.x。Appleが承認済み1.8.6への追加を90186/90062で拒否したため、オーナーが両OSとも1.8.7へ変更するよう指示した。最終配布は1.8.7(10808)、既存1.8.6と不採用の10807のタグは動かさない。実装・検証・配布の完了は以下へ観測後に追記する。

## 採用方式

- 接続開始・復旧時だけサーバーで短命な接続情報を交換する。成立後はサーバーとの通信を閉じる。
- ゲーム進行と複数人チャットはWebRTCで端末同士を直接通信する。TURNとWebSocketによる対戦中継は使わない。
- 招待を開けば返事リンクを手動で返さず接続を試みられるようにする。復帰も前面で時間・回数を区切って試みる。
- 全ゲーム・チャットの機能を維持するが、直接接続できない回線の組み合わせでは利用できない。
  回線変更後に復帰できないこともある。背景停止やhostのプロセス終了を解決する方式ではない。
- 成立済みの直接対戦は補助サービスの停止だけでは止めない。新規接続・復帰は影響を受ける。
- WebRTC/STUN自身の接続維持通信は残る。「対戦中の通信ゼロ」ではなく、
  「対戦・チャットのデータを接続補助サーバーへ流さない」と説明する。

Workers＋Durable Objectsを接続準備に使う。待機にはHibernationを使い、試行が終われば閉じる。
対戦時間に比例してサービス接続を残さない。要求数・bytes・待機時間・再試行回数に上限を設ける。
ゲーム内容・履歴・生のSDP・秘密を解析へ送らず、サーバーの資源制限と集計には必要最小限のmetadataを使う。

## ベータ機能としての表示

機能の入口でベータ／検証中の範囲を説明し、利用を本人が選ぶ。ソロ／CPU戦と近隣対戦は通常どおり使える。
想定表示は「インターネット対戦（ベータ）」、短い説明は
「離れた相手と対戦できます。回線の組み合わせによっては接続・再接続できないことがあります。」。
アプリと招待ページにベータ表示を入れる。ストア審査通過を意味しない。

接続失敗では待ち続けず、再試行と戻る操作を出す。切断では盤面を保持し、操作の二重適用を防ぐ。
問題報告は本人の操作によるものとし、端末・OS・失敗段階などを本人が確認して共有できる形を候補にする。
チャット本文・手札・IP・招待秘密を含むログを自動送信しない。

ベータは接続可能な端末・回線の範囲を広げて調べる段階であり、認証、既存保存の保全、
正常な一局の完走、停止時の戻り道の確認を省く理由にはしない。

## 配布方法

正式アプリ内で特定機能にベータ表示を付けることと、アプリをテスト用トラックで配布することは別である。
まずiOSはTestFlight、Androidは内部／クローズドテストで端末と回線を増やして確かめる進め方を推奨する。
この順序は後続のオーナー指示で採用された。今回はTestFlightとAndroid内部テストまでを実施する。

AppleのGuideline 2.2はベータ版アプリをTestFlightで配布するよう定め、2.1は本番提出に完成度を求める。
この文言だけで本番アプリ内のあらゆる「ベータ機能」表記が一律禁止とは断定しないが、ベータ表示を付ければ
未完成の機能を本番公開できるとは扱わない。公開時には実際の機能と制限をレビューへ明示する。
[Apple App Review Guidelines 2.1・2.2・2.3.1](https://developer.apple.com/app-store/review/guidelines/)

Androidは内部／クローズド／オープンのテスト配布がある。少人数の確認後に、必要ならオープンテストへ広げる。
[Google Playのテスト配布](https://support.google.com/googleplay/android-developer/answer/9845334?hl=ja)

## 最初の配布に向けた確認

1. AndroidとiPhoneの別回線2台で招待→接続→一局→再戦。Wi-Fiと携帯回線を含む。
2. 最大4台の参加・対局・任意チャット・一人の切断と復帰。初回着席と復帰の認証を混同しない。
3. 回線変更・前面復帰・補助サービス停止・期限切れで、止まり方と戻り方が正しい。
4. 正常対戦中の補助サービス通信が閉じ、ゲーム／チャットが直接経路を使っている。
5. 通信量・接続要求・試行期限・レート制限を確認し、未使用時と近隣だけの利用では接続補助へ通信しない。
6. 公開説明、プライバシー、対応版同士の互換性、ストア申告を実装に合わせる。

基本確認後のベータでは回線の成功／失敗と復帰の結果を増やす。少数台の結果から全利用者の接続成功率を約束しない。
実機での検証は今回のテスト配布後に行う。配布できても、上の実機項目を実施済みとは扱わない。

## 1.8.6(10807) 実装と配布前の観測

- 専用Worker: `simple-games-remote-beta`、固定URL `https://simple-games-remote-beta.snapmeal.workers.dev`。
  Cloudflareアカウントの既存workers.dev接尾辞を使うだけで、Snapmeal／Club／サイトのサービスを変更しない。
- v2はrole別資格、AES-GCM、host P-256署名pin、room/attempt/role/seat束縛を使用する。
  短命の初回招待と既存席の継続proofを区別し、ゲーム・chatはDataChannelで直接送る。
- サービス上限: 200 rooms/時、1000/日、12/IP/時、1roomあたり6 paired attempts/18 sockets、
  2 roles、1role1暗号bundle/attempt、24576文字/25000bytes、pair60秒、初回10分、復旧待機120秒、room2時間。
  クライアントの復旧は前面で120秒/3試行。リクエストの拒否にも基盤費用はあり、料金ゼロの保証ではない。
- 重点client最終41件、既存controller/UI回帰、全体型検査、変更範囲lint、native/webビルド、容量ゲート、
  isolation(5170 files)、広告/Webコード分離、製品原則ゲートを確認。
  遅延ECDH生成中の復旧競合と、復旧総期限の延長を回帰テストで修正した。
- 招待ページja/enを390×844で確認。はみ出し・JS例外なし、ページ以外の要求0、
  フラグメントがHTTP要求に含まれないことをPlaywrightで確認。無招待では操作ボタンを無効化する。
- 公開privacyの日英変更は[pixapps-landing PR #247](https://github.com/yosuke1024/pixapps-landing/pull/247)。
  オーナーの明示承認後にmerge済み（`f74aba670bb8e1a52c613ce523009cbe49afb3be`）。
  analytics・広告配置・UI検査とスマホ表示を確認。本番URLの応答で更新日と日英10807新節を確認済み。
- 内部テスト説明は通信方式・公開IP・保持期限・回線制約を含む。1.9.x一般公開ではない。
  全14言語の新規文言はAI翻訳で、独立逆翻訳・オーナー確認は一般公開前に残る。

サービス配備・成果物・ストア配布の完了は実際に観測後に記録する。実機検証済みとは扱わない。

## サービス配備と版番号の変更

- 専用Workerを配備済み。公開version `a385f3ea-1ce7-4fee-a78f-718b5799e333`（コード版
  `5f68862c-822d-4542-aca9-d6e54330d960`）。既存サービス・DNSの変更なし。
- 全15 service tests成功。公開先でAndroid/iOS Origin・role資格・2bundle交換・host done直後close・
  guest done・同room復旧、不正/binary/過大送信の拒否、6試行上限、host失効を確認。
  本番検査4roomは失効済み、全socketとローカル検査プロセスを閉じた。
- ソース`7209954e3bce1410daba49357c2fb99c39e7aac7`のPR CIは全10ジョブ成功。
  [CI](https://github.com/yosuke1024/simple-games/actions/runs/46575558155)、
  [Android監査](https://github.com/yosuke1024/simple-games/actions/runs/46575558171)。
- 1.8.6(10807)の署名済みiOS archive/exportは成功したが、Apple validationで
  90186（1.8.6 train closed）と90062（承認済み版より大きいshort version必須）。
  この版のアプリはアップロード・テスター配布していない。
- オーナーが両OSとも1.8.7で内部テストするよう選択した。機能コードは上記CIのものを維持し、
  version/buildと配布説明を変更して1.8.7(10808)を作成する。一般公開は引き続き1.9.x。

## 内部テスト配布の完了（2026-12-01 JST）

**1.8.7(10808)を両OSの内部テストへ配布済み。** 1.9.xの一般公開は行っていない。
配布ソースは`6b041c4c7c3b021006b473036d7919c46238ff57`、タグは`v1.8.7-internal.10808`。
この後の実施記録の追記は配布バイナリを変更しない。

- iOS: Apple validation/upload成功、build `dc60360d-621c-4750-b4be-80be2671bd02`は
  `VALID` / `IN_BETA_TESTING`。内部グループ`Dev Team`の所属とja/en-USのテスト説明をAPIで確認。
  `externalBuildState=NOT_APPLICABLE`、内部専用export。IPAの署名・版・本番AdMob・Web資産・回転bridgeを監査済み。
- Android: 署名済みAAB/APK、版・既存署名一致・回転bridgeを監査済み。
  Play release33の`10808 (1.8.7) internal beta`が13:51 JSTに「内部テスターに公開」と表示された。
  [内部テスト参加](https://play.google.com/apps/internaltest/4701157532508675336)。
  本番トラックへpromoteしていない。
- 新しい配布ソースのCI全10ジョブ成功:
  [CI 8ジョブ](https://github.com/yosuke1024/simple-games/actions/runs/46576473754)、
  [Android監査2ジョブ](https://github.com/yosuke1024/simple-games/actions/runs/46576473736)。
  [署名Androidビルド](https://github.com/yosuke1024/simple-games/actions/runs/46576552860)も成功。
- 公開privacyの番号を[PR #248](https://github.com/yosuke1024/pixapps-landing/pull/248)で1.8.7(10808)へ訂正。
  日英とも本番GET200で反映確認済み。配信commit `de48839a64a776b4757c17391252dbca0a4532ef`。
- 実際の配布記録・SHA256・ストア状態・画像は作業領域の
  `release-artifacts/1.8.7-10808/release-status.json`、`testflight-status.json`、
  `android-internal-published.jpg`に保存した。

実機の2台／4台・別回線・背景復帰・回線変更・横画面・既存保存の確認は、今回配布したテスト版で行う。
自動試験やストア配布完了を、これらの実機検証の実施済みと扱わない。
