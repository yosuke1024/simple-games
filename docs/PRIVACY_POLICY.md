# Privacy Policy — Simple Games by PixApps

**この文書は正本ではなくなった(2026-08-02)。正本は公開ページ 1 枚である:**

- プライバシーポリシー: <https://pixapps.ai/simple-games/privacy>
- 利用規約: <https://pixapps.ai/simple-games/terms>

ソースは別リポジトリ `pixapps-landing` の `public/simple-games/privacy.html` /
`public/simple-games/terms.html`(日英)。**文面を変えるならそこを変える。**

## なぜ移したか

同じ事実が 3 箇所にあった — この文書、公開ページ、そしてアプリ内の要約
(`privacy1`〜`privacy5` を 14 言語ぶん)。Web 版に AdSense を入れた日に 3 箇所すべてを
手で同期する必要が生じ、さらに「プライバシー文言の機械翻訳は禁止だが、広告の説明を
省略することもできない」という板挟みのために `docs/I18N_POLICY.md` へ例外条項を
彫るところまで行った。1 枚を 1 回直すほうが、14 部のコピーを揃え続けるより正しい。

アプリ内の要約は廃止し、設定画面は上記ページへリンクする(`packages/brand` の
`PRIVACY_URL` / `TERMS_URL`)。高リスクキーの逆翻訳ゲートは 240 → 168 件に減った。

## 移したことで弱くなった点(認識した上での選択)

- **オフラインでは読めない。** 隣にある GitHub リンクと同じ振る舞いで、タップしても
  何も起きない。アプリが「完全オフライン」を約束していることとの緊張はここに残る。
  `docs/OFFLINE_POLICY.md` の「オフラインで利用可能であるべき機能」一覧には
  もともと入っていないため文書上の違反ではないが、体裁としては後退である。
  オフラインでも読めるのは、プレイヤーに直接影響する 2 点だけ:
  削除すると何が消えるか(`resetConfirmBody`)と、バナー 1 枠と任意の買い切りが
  あること(`adSupportBody`)。どちらも設定画面が別の理由で必要としている文言で、
  ポリシーの二重管理にはあたらない。
- **公開ページは日英のみ。** 残り 12 言語の読者には英語で表示される。ただし従来の
  12 言語版はネイティブが一人も読んでいない機械翻訳であり、`docs/I18N_POLICY.md` が
  「誤訳が守れない約束を配る」と名指しした領域そのものだった。ゲームガイドと同じ
  「訳せていない言語は英語へ倒す」既定に揃えたことになる。
- **`pixapps-landing` は非公開リポジトリである。** 配信されるページ自体は誰でも
  読めるが、**変更履歴は公開されない**。「公開ソースが約束を証明する」という
  この製品の建て付け(`docs/PRODUCT_PRINCIPLES.md`)から見ると、ポリシーの改訂履歴が
  公開監査の対象外になったという意味で弱化である。ここは意図的な選択として
  記録しておく。

## このリポジトリに残る責任

公開ページへ移したのは**文面**であって、**実装が文面どおりであること**の検証責任は
ここに残る。以下は引き続きこのリポジトリの担当:

- `.github/scripts/check-principles.sh` — 通常の Core における外部通信の制限、
  許可された Club・対戦通信と広告フォーマットの境界、トラッキング依存、
  Android 権限、本番広告 ID の不在、禁止表現。
- `docs/ADS_POLICY.md` / `docs/OFFLINE_POLICY.md` / `docs/PRODUCT_PRINCIPLES.md` —
  何を約束しているかの定義。公開ページはその要約にすぎない。
- `docs/WEB_VERSION.md`「計測」/ `docs/GROWTH_MEASUREMENT.md` — Web 版が何を
  送り、何を送らないか。公開ページの Google Analytics の記述はこの 2 つと
  一致していなければならない。
- `docs/RELEASE_CHECKLIST.md` — Play Console の「データセーフティ」欄を公開ページと
  一致させる確認(未了: 法的レビュー)。
- `docs/META_ANDROID_ACQUISITION.md` — Android の獲得計測(Meta)が送るもの・送らない
  ものの一覧(SDK 18.3.0 のソースから)。公開ページの Android の節は、2026-09-29 の変更
  (対象地域 — EEA/UK/CH 等を除く — では同意を求めず、広告 ID を含めて自動で一度だけ送る。
  アプリ内に opt-out は無い)に合わせて書き換え済み(2026-10-02 に pixapps-landing main で
  確認)。機械判定は `check-principles.sh` §3b / §8 と `check-android-artifact.sh`。

- `docs/architecture/club.md` — Club House の記録送信(§5-5)、Public の運用(§17)と
  LP の読み取り専用ビュー(§18)。2026-10-02 の自動送信への変更は過去の経緯であり、
  今回の参加・オンライン利用・記録の自動共有の境界は
  [club-online-play.md](architecture/club-online-play.md)と現行の加入画面を併せて確認する。
  「参加していない端末は一切通信しない」「加入すれば必ず全 Club に記録を送る」を
  新しい Club House の説明として流用しない。公開ページとストア申告の整合を確認する責任は
  [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) §6 に残る。

- `docs/PRODUCT_PRINCIPLES.md`、`docs/architecture/nearby-multiplayer.md`、
  `services/remote-signaling/API.md` — 近隣通信・直接接続と従来の接続補助の契約。
  新しい Club House の通信全体を「接続開始・復旧時だけ」と説明しない。
  従来の試験配布・版番号調整と公開説明の経緯は
  [実施記録](plans/2026-12-01-remote-signaling-beta.md)を参照し、今回の配布完了と混同しない。
- [club-online-play.md](architecture/club-online-play.md) と
  [ONLINE_API.md](../services/remote-signaling/ONLINE_API.md) — 今回承認された
  端末保存のオンラインキー、全クラブ共通残高、クラブ別レート、会員照合、
  開始・結果・広告確認の通信と保持期限の正典。
  [backup.md](architecture/backup.md)はキーを含む本人のバックアップと復元の境界、
  [ADS_POLICY.md](ADS_POLICY.md)は AdMob SSV に渡す不透明な識別子と署名検証、
  本番・テストの分離を定める。ゲーム中の操作・盤面・チャットの P2P 通信と、
  サーバーへ送る開始・終了結果の区別も公開説明へ反映する。

## 今回の変更の観測状態（2026-12-01）

Club House オンライン機能は実装・ローカル検証の段階であり、公開ページの改定、
ストア申告・審査、今回の TestFlight / Android 内部テスト配布、実広告の SSV 確認、
実機対戦を完了した記録ではない。リモートサービスの追跡設定は `ONLINE_ENABLED=0` のまま。
日英の公開ページの変更案は準備済みだが、この文書の更新で公開・適用したことにはならない。

オンライン残高・レート等を削除する運用者向け機能は現時点で未実装。
`DELETE /v2/online/membership` は資格の無効化であり、台帳・残高・レートの消去ではない。
削除依頼を受け付ける公開説明と、対象確認・実際の消去手順の運用を整合させてから公開する。
ローカル契約テストの成功を、この運用や外部サービス設定の確認済みという意味にしない。

**公開ページと実装が食い違ったら、直すのは実装か、公開ページか、その両方である。**
この文書を書き足して辻褄を合わせてはいけない — ここはもう文面を持っていない。
