# 広告と課金

docs/ARCHITECTURE.md から 2026-09-05 に分割した全文。索引と要約は [../ARCHITECTURE.md](../ARCHITECTURE.md)。

- 自動で表示する広告は `services/ads/` のバナー 1 枠(Anchored Adaptive Banner)。
  AdMob 初期化は起動後の fire-and-forget。UMP 同意はゲーム初期化と切り離す。
  オフライン時・広告削除が有効なときはリクエストしない。仕様は ADS_POLICY.md。
- `banner.ts` は要求ごとの一時的な ID とプラグインが判定した在庫切れを照合する。
  iOS は Google Mobile Ads の noFill、Android は同 SDK のエラードメインと ERROR_CODE_NO_FILL が必要。
  `houseBanner.ts` は `houseCatalog.json` の OS 別のストア URL から候補を選ぶ。
  `BannerSlot` は通常の広告と同じ表示条件・高さを維持し、14 言語のラベルと
  `ExternalButton` をその枠にだけ置く。プラグイン差分の更新は [patches の手順](../../patches/README.md)に従う。
- インターネット対戦の募集・待機画面も`BannerSlot`を再利用する(2026-12-01)。
  画面が見える間だけ枠を置き、候補・操作・チャットのスクロール領域の外へ確保する。
  待機終了や画面移動がSDKの非同期表示中に起きても、完了後に最新の表示希望を反映する。
  同じ希望のままのSDK失敗を自動再試行せず、広告削除・同意・オフラインの判定も維持する。
- `ui/` の `BannerSlot` は高さ確保方式(広告が届いても盤面の大きさは変わらない。プレイ画面では 64px から 90px への拡大を上の余白で吸収する。詳細は [ADS_POLICY.md](../ADS_POLICY.md)「バナー広告の仕様」)。
  広告が出うる起動でだけ枠を確保し、出ない起動ではスロットごと消す。
  消したときは、枠の下の余白が空けていた画面下端の safe area を、プレイ画面
  (`.game-screen`)が自分の下の余白として空ける(2026-10-31。`ui/styles.css` の
  `:root:not([data-sg-app-banner]):not([data-sg-web-ads]) .game-screen` — 予約のない
  Web 版も同じ)。画面の高さから盤を決めるゲームで盤の上下に余裕のないものは、その高さも予算から引く
  ([../ARCHITECTURE.md](../ARCHITECTURE.md)「広告と課金」の「枠も予約もないプレイ画面」)。
- **広告側が問うのは「この起動で広告削除が効くか」**(`isAdRemovalActive()`)。
  購入済み、有効な Managed オーナー特典、または購入状態が読めなかった起動がこれに当たる(fail-closed、
  issue #96 — 読めなかったを未購入と読むと、購入者にバナーが出る)。SDK の初期化
  (`app/boot.ts`)もスロットの確保もこの 1 つの判定に従うので、埋まりうるときだけ
  枠が出る。「購入したか」(`isAdRemovalPurchased()`)は別の問いで、設定画面
  だけが問う — 買っていない人を購入済みと表示しないため。
- `monetization/` は広告削除 IAP の基盤: `AdRemovalStore` 契約
  (`isAvailable` / `getPrice` / `purchase` / `restore`)と実装差し替え点。
  既定実装は「ストア未接続」(購入 UI は非表示、購入済みキャッシュだけ尊重)。
  ストア接続は Play Console での商品作成など人間作業を要する(計画書 §5)。
- **課金の商品は 2 つまで**([../PRODUCT_PRINCIPLES.md](../PRODUCT_PRINCIPLES.md)「広告と課金」)。
  2 つ目は Club House のオーナー向け 12 か月パス(2026-12-03 承認。規則は
  [managed-clubs.md](managed-clubs.md) §9)で、以下はその置き場所の決まりである。パスの購入コードは
  Club House の層(`src/club/pass/`。ネイティブ専用の部分は `src/club/pass/native/` で、入口は
  `src/club/pass/loadNative.ts` だけ)に置き、Core から静的 import しない。課金プラグイン
  (`@capgo/native-purchases`)は Android で呼び出しのたびに課金クライアントを作り直すので、広告削除と
  パスのプラグイン呼び出し(購入・復元・一覧・商品情報・承認・消費)は、すべて 1 本の直列キューを通す
  (キューは `monetization/` に置ける — `club/` から `monetization/` への import は既にあり、
  `src/test/importBoundaries.test.ts` の規則 5 が禁じるのは `club/` の外から `club/` への import で、
  逆向きは禁じない)。
  パスは `sg.iap` と `isAdRemovalPurchased()` に書かない。Web の成果物にパスのストアの呼び出しと、反映・鍵の再発行の送信を入れない
  (成果物の検査は、`src/club/pass/native/` だけが含む 4 つの語が Web の成果物に無いことで、そのコードが
  入っていないことを確かめる。Web のパスの欄が出すのは案内か販売終了の 1 行だけで、購入の行と「以前の購入を確認」の行は描画されない。
  どちらも [../ARCHITECTURE.md](../ARCHITECTURE.md)「広告と課金」)。
- Managed オーナー特典は `sg.club.managedOwner` に保存した資格をローカルで判定する。
  `sg.iap` や購入済み表示へ混ぜず、設定したサービスの origin・現在の契約キー・期限を検査する。
  起動時の契約照会や Core から Club コードへの静的 import は加えない。Web の広告も同じ
  有効判定に従う。条件・更新・SDK 停止は [../ADS_POLICY.md](../ADS_POLICY.md) が定める。
