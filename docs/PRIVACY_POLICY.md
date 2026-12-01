# Privacy Policy — Simple Games by PixApps

**この文書は正本ではなくなった(2026-08-02)。正本は公開ページ 1 枚である:**

- プライバシーポリシー: <https://pixapps.ai/simple-games/privacy>
- 利用規約: <https://pixapps.ai/simple-games/terms>

ソースは別リポジトリ `pixapps-landing` の `simple-games/privacy.html` /
`simple-games/terms.html`(日英)。**文面を変えるならそこを変える。**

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

- `.github/scripts/check-principles.sh` — 通信 API の不在、広告フォーマット、
  トラッキング依存、Android 権限、本番広告 ID の不在、禁止表現。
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

- `docs/architecture/club.md` — Club House(任意。参加した端末だけ)が送るもの・送らない
  もの(§5-5)、Public の運用(§17)と LP の読み取り専用ビュー(§18)。公開ページの
  「Club House(任意の機能)」の節(pixapps-landing PR #193、2026-10-02)はこれと一致して
  いなければならない。**2026-10-02 に結果の送信がボタンから自動(参加している間は遊び終えた結果が
  自動で送られる)へ変わった**ので、公開ページの「ボタンを押したときだけ」の文言は、この変更を載せた
  アプリが利用者に届く前に書き換える。Play Console のデータセーフティと App Store のプライバシー申告にも
  Club House の項が要る([RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) §6)。

- `docs/PRODUCT_PRINCIPLES.md`「遠隔対戦」、`docs/architecture/nearby-multiplayer.md`の2026-12-01節、
  `services/remote-signaling/API.md` — インターネット対戦ベータの通信・保持の契約。
  接続開始／復旧だけCloudflare上の補助サービスへ接続し、暗号化したSDPを交換する。
  サービスは送信元IPと制御metadataを処理するが、招待秘密やゲーム／チャット本文を受け取らない。
  公開IPはSTUN事業者と相手に伝わる。専用招待ページは解析・広告を持たない。
  公開ページの日英の対応と、1.8.6(10807)内部テスト配布の観測結果は
  [実施記録](plans/2026-12-01-remote-signaling-beta.md)へ記す。
  1.9.x一般公開前にはストア申告・実機検証・公開文言の確認を終える。

**公開ページと実装が食い違ったら、直すのは実装か、公開ページか、その両方である。**
この文書を書き足して辻褄を合わせてはいけない — ここはもう文面を持っていない。
