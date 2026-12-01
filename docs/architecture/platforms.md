# Web / Android / iOS

## 選択的な横画面対応 (2026-12-01)

オーナーの次バージョンの指示により、アプリの縦画面固定をゲームごとに解除する。
対象の正は `app/gameOrientation.ts`。初期対象は Crazy Eights / Durak / Spades /
Texas Hold’em / Blackjack / Indian Rummy / Maze Escape。iOSで出さない2本の扱いは
変わらない。対応ゲームのホーム・プレイ画面・そのゲームの近隣対戦で端末の回転を許し、
コレクション・設定・未対応ゲームへ戻ると縦画面に戻す。Webの回転は制限しない。

Androidは既存のportrait起動を保ち、登録したローカル `GameOrientationPlugin` が
`SCREEN_ORIENTATION_USER` / `PORTRAIT` を切り替える。端末の自動回転設定に従う。
manifestの既存 `configChanges` により回転でWebViewを再作成しない。
iOSはInfo.plistで左右の横画面を許し、`MainViewController` が初期値portraitの
supported orientation maskを同名のローカルプラグイン経由で切り替える。
iOS 16以降の縦画面への復帰にはsceneのgeometry updateを使う。
iPad配布の `TARGETED_DEVICE_FAMILY` は今回変えない。

ゲームの進行・保存・操作は回転に依存させない。native bridgeが失敗してもゲームは続く。
実機の回転、広告SDKの横向き再計測、OSの回転ロックの組合せは公開前の確認対象で、
ブラウザのviewport検証だけを実機検証済みとは扱わない。

docs/ARCHITECTURE.md から 2026-09-05 に分割した全文。索引と要約は [../ARCHITECTURE.md](../ARCHITECTURE.md)。

- Vite で静的 Web アプリとしてビルドし、Capacitor で Android / iOS アプリ化する。
  SSR / API Routes は不要のため Next.js は使用しない。
- `apps/simple-games/android/` / `apps/simple-games/ios/` は Capacitor が生成した
  ネイティブプロジェクトをコミットする(ビルド成果物・local.properties・
  `ios/App/App/public/`(web 資産のコピー)は除外)。
- **プラットフォーム差分は次の場所に限定する**: 広告 ID・ストアの可用性判定・
  ホーム画面ショートカット・iOS アプリで出さないタイトル。いずれも実行時に `Capacitor.getPlatform()` で選ぶ
  (`services/ads/banner.ts` / `monetization/nativeStore.ts` の `PlatformRules` /
  `services/homeShortcut/` —— `homeShortcut.ts` が `'android'`(Pinned Shortcut、
  issue #110)、`quickActions.ts` が `'ios'`(Quick Actions、issue #114)を見る。
  起動側の `app/shortcutLaunch.ts` は両 OS が同じ住所を同じプラグインで運ぶので
  `isNativePlatform()` で足りる)。iOS アプリで出さないタイトル(2026-11-11、PRODUCT_PRINCIPLES.md「iOS で出さないタイトル」)は
  シェルだけに置く: registry の `unavailableOn: 'ios'` を `app/gameChannel.ts` が読み、同じ id の一覧を
  葉の `app/iosWithheldGames.ts` が持つ。`'ios'` を見るのはその葉の `isIosApp()` だけで、Nearby の層
  (`src/nearby/`)はその葉に問うだけ、自分では OS を見ない。
  ゲーム・保存・i18n のコードに `if (ios)` を書かない。
- iOS のネイティブ側で書いたのは `AppDelegate.swift`(Quick Action を Capacitor の
  URL open に変換)、`QuickActionsPlugin.swift`(ローカルプラグイン)、それを登録する
  `MainViewController.swift`(`CAPBridgeViewController` のサブクラス。
  `Main.storyboard` の初期 VC)の 3 ファイルだけ。`cap sync ios` はこれらに触らない。
- iOS 側の AdMob アプリ ID は Xcode ビルド設定 `ADMOB_IOS_APP_ID` →
  `Info.plist` の `GADApplicationIdentifier`(Android の manifestPlaceholder と
  同型。未設定はテスト用 app ID)。ATT は使わない(ADS_POLICY.md)。
- ハードウェア戻るボタン: ゲーム内ホーム→コレクションへ、コレクション→アプリ最小化。
  `AndroidManifest.xml` の `android:enableOnBackInvokedCallback="false"` は削除しない
  ——targetSdk 36(Android 16)から予測型戻る(predictive back)が既定で有効になり、
  `@capacitor/app` の `backButton` イベントが一切発火しなくなる実機バグを回避している
  (キーイベントもジェスチャーも同様に無反応になる。@capacitor/app 8.4.2 で確認、
  Capacitor 側にも既知の相互作用: ionic-team/capacitor-plugins#2418)。全ゲームの
  ナビゲーションがこのイベントに依存しているため、外すとハードウェア戻るが
  アプリ全体で無反応になる。予測型戻るのプレビューアニメーションと引き換えの選択。
- 文字の倍率: `MainActivity` は WebView の文字の倍率を `min(端末の倍率 × 100, 100)` にする
  (`TEXT_ZOOM_CAP_PERCENT`。2026-10-31、PRODUCT_PRINCIPLES.md「Android の文字の倍率」)。
  WebView は、アプリが決めない限り、作られたときの端末の `fontScale × 100` で文字だけを大きくする
  (Chromium の `AwSettings`)。盤の高さの見積もりは文字 100% の px なので、外すと文字を大きくした
  端末で盤がバナーの下へ出る。フォントサイズを変えるとアクティビティが作り直される(manifest の
  `configChanges` に `fontScale` が無い)ので `onCreate` で当て、`fontScale` が `configChanges` に
  入った場合に備えて `onConfigurationChanged` でも当て直す。値とこのファイルの形、ほかに倍率を決める
  経路が無いことは `check-principles.sh` §9 が固定する。iOS 側には同じ設定を持たない(WKWebView は
  「さらに大きな文字」で px の文字を大きくしない。WebKit の挙動で、端末では未確認)。
