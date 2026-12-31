# Simple Games — ブランドガイド

## 名称

- シリーズ名: **Simple Games by PixApps**
- Simple Games は独立企業名ではなく、PixApps が提供するシンプルゲームシリーズのレーベル。

基本表記:

```text
Simple Games
by PixApps
```

アプリの画面下のフッターでは、この by-line の **PixApps がリンク**で、pixapps.ai の
トップを端末のブラウザで開く(2026-10-02、`ui/components/BrandFooter.tsx`)。見た目は
下線だけで、アイコンや色は足さない。オフラインでは何も起きない(`docs/OFFLINE_POLICY.md`)。

補助表記:

```text
A Simple Game by PixApps
```

## コンセプト(Honest by design)

中心思想:

> Honest by design. Simple games, built in the open.
> You don't have to take our word for it. The source code is public.

> 無料ゲームを、誠実に。シンプルなゲームを、オープンに。
> 私たちの説明を信じる必要はありません。ソースコードを公開しています。

コンセプト語: シンプル / 完全オフライン / 低消費電力 / 広告は控えめ / 急かさない /
自動更新なし / 機能課金なし / ログインなし / ソースコード公開

**短い表現の扱い**(2026-12-03 判断)。正とする短句は「自動更新なし / No automatic renewals」で、
旧表現「サブスクなし / No subscriptions」を置き換える。Club House のオーナー向け 12 か月パス
(自動更新なし。承認済み。[PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「広告と課金」)は
iOS の商品種別が「非更新サブスクリプション」で、「サブスクなし」を単独では言えなくなるためである。
公開中の面(ストア掲載文・LP・スクリーンショットの短句・GitHub リポジトリの説明)は、パスの販売開始
(次の版 1.10.0 の予定)と**同時に**置き換える。それまで旧表現は事実で、公開中の面に残っていてよい。
販売開始後は「サブスクなし」を単独で使わない。GitHub の説明の更新(`gh repo edit`)と公開中の面の
置き換えは、販売開始と同時にオーナーが行う(この文書の更新では実行しない)。
README と `docs/` の正典は、この文書の更新と同時に新しい短句へ改める(新しい短句は今日も事実)。
販売開始と同時に置き換えるのは、上の公開中の面。
`apps/simple-games/store/listing.md`・landing・規約・プライバシーはこの文書では変えない。
以下の候補文・規則はこの新しい短句で書く。

**OSS は誠実さの証明である。** ソースコード公開は開発者向けの訴求ではなく、
「広告はバナーだけ」「ゲームのデータを送らない」「オフラインで全機能」という**アプリの**
約束をユーザー自身(または誰か)が検証できる仕組みとして扱う。包括的な「トラッキングなし」は
**使わない** —— Android の Meta インストール計測(EEA/UK/CH 等の同意が要る地域を除く
新規インストールについて、利用者の操作なしにインストールと広告 ID を 1 回だけ Meta に
自動で知らせる、期限つきの例外。PRODUCT_PRINCIPLES.md「Android の獲得計測(Meta)」)を
有効化した版では実態と矛盾するため。「許可した場合だけ送る」という言い方もしない
(2026-09-29 に同意方式をやめたため、対象地域では利用者の同意なしに送る)。言えるのは
「ゲームのデータ・プレイの内容は送らない」と、iOS 版についての「トラッキングしない」
(ADS_POLICY.md「ATT を使わない」)である(版ごとの差分は
PRODUCT_PRINCIPLES.md「適用範囲」と WEB_VERSION.md、任意の Club House 層との境界は
同「Club House」— これらの約束は Core、つまり Club House を使っていない状態のもの)。
「送らない」の宛先は PixApps とサーバーである。近隣対戦は一緒に遊ぶ相手の端末へ対局の進行を
直接渡す。遠隔対戦(1.8.7の内部テスト版に導入 — issue #280。PRODUCT_PRINCIPLES.md「遠隔対戦」)も、
公開募集・招待で接続した相手の端末へ、PixAppsのサーバーを通さず直接渡す。「オフラインで全機能」と
コンセプト語の「完全オフライン」は Core 全体を主語にした言い方なので、遠隔対戦を出荷した版からは
ソロ / CPU 戦・近隣対戦を主語にした言い方へ改める(下の「表現ルール」、PRODUCT_PRINCIPLES.md「遠隔対戦」14)。
ストア文面では OSS を最後の訴求に置く(下の「訴求の順序」)。

### 設計思想(Built by subtraction)

Honest by design が「何を約束するか」なら、Built by subtraction は「その約束をどう
生むか」— 足すのではなく削る、という判断軸である(issue #123。原則の本文は
[PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「引き算の原則」)。一般的な無料ゲーム
アプリが機能を足すことで競争するのに対し、Simple Games はユーザーとゲームのあいだに
ある不要なものを削ることで差別化する。2 つのラベルは別々のスローガンではなく 1 つの
話で、削った結果が約束になり、その約束を公開ソースで検証できる。

設計思想として:

> Built by subtraction.

ユーザーへの体験価値として:

> Less between you and the game.

一文で言うなら:

> We remove what gets between you and the game.
> あなたとゲームのあいだにあるものを、削る。

内部の判断原則として(公開文面に出す必要はない):

> We add features only when they remove friction.
> Every new feature must justify the friction it adds.

**「少ない機能」ではなく「少ない負担」である。** コピーでも「機能が少ない」
「ミニマル」を売りにしない。削るのは手数・中断・義務・通信・サイズ・サーバーで
あって、ゲームや Hint / Undo のような助けではない。

**引き算は、書いてあることではなく無いもので示す。** 削っていることを長々と
アピールする文章は、それ自体がしつこさになり、削って作ったブランドを毀損する。
思想の説明は判断原則(この文書と PRODUCT_PRINCIPLES.md)に置き、公開文面では
短い一文までにとどめる。

置き場所の目安:

- **LP**: 「削っている」と説明する節は**置かない**(2026-09-06 に「削るもの /
  残すもの」の表と補足 3 段落を一度追加し、上の理由で取り下げた)。LP で引き算を
  語るのはヒーローの一文(「あなたの時間を奪うのは、ゲームだけ。」)と `#quiet` の
  4 項目までで、それ以上は足さない。
- **ストア掲載文**: 思想は 1 文まで。ユーザーの実利を優先する(思想 2 割・
  実利 8 割が目安。`apps/simple-games/store/listing.md`「構成の意図」)。
- **README / 原則**: 判断原則として置く。

## メッセージ候補

ブランドメッセージ(候補):

> Free games, honestly made. Play everything for free with one small banner.
> Remove it forever for $3.99. No automatic renewals, no paywalls—and the source
> code is public.

> 無料ゲームを、誠実に。すべてのゲームを、小さなバナー広告だけで無料提供。
> 広告は一度だけの購入で永久に削除できます。自動で更新される課金も機能制限も
> ありません。ソースコードも公開しています。

シリーズメッセージ:

> One app. Many games. Many languages.

ストア短文(候補):

- "Classic games in one quiet, offline app. No automatic renewals or paywalls."
- "Simple offline games with one small banner. Remove it forever with a single purchase."
- 引き算の行: "Less between you and the game. Offline, no account, no automatic renewals."
- OSS 行: "Built in public. The source code is available on GitHub."

スクリーンショット短句(この 5 句を基本とする):

- "Many games. One app."
- "Fully offline."
- "No automatic renewals."
- "Banner ads only."
- "Open source."

ストア文面では収録済みのゲーム名を具体的に挙げる。名前と並び順の正本は
`apps/simple-games/src/app/registry.ts` の `GAMES`、掲載文での一覧は
[`apps/simple-games/store/listing.md`](../apps/simple-games/store/listing.md)
「INCLUDED GAMES」にある(掲載名の禁止形 — `Mahjong` 単独・`Bubble Shooter` —
も同じファイルにある)。**ここに名前や本数を書き写さない。** 写しは収録のたびに
古くなり、本数を書いた段落は上の「表現ルール」の「数値は公開時点の実測値だけ」に
反する。未収録のゲーム名は、**実際に収録された時点で**初めて足す。
ゲーム名は検索流入の中核だが、不自然なキーワード詰め込みはしない。

## 訴求の順序(ストア文面)

1. 1 つのアプリで複数のクラシックゲーム
2. 完全オフライン
3. ログイン不要
4. 自動更新なし
5. 全ゲーム機能が無料
6. 広告は小さなバナー 1 つだけ
7. $3.99 の一度だけの購入で広告を永久に削除
8. ソースコード公開

OSS は常に最後段。第 1 訴求は「ゲーム集・オフライン」であり、
OSS を先頭に出さない。

## 表現ルール

- 広告・課金への言及は謝罪調・強制調にしない。静かに事実を述べる
  (説明文の正文は ADS_POLICY.md)。
- **使用禁止**(広告が存在するため誤認を招く): "Ad-free", "No ads",
  "Completely free of ads", "No popup ads", "No forced ads"。
- **使用禁止**(広告削除の買い切りが存在するため誤認を招く): "No purchases",
  "No in-app purchases", 「課金なし」の無条件表現。
  代わりに "No paywalls" / "No automatic renewals" /「機能課金なし」
  「ゲーム機能の課金ロックなし」を使う。
- **使用禁止**(同上): 何が無料かを言わず**無条件に「無料」だけを主張する**表現 —
  "Fully free", "Completely free",「完全無料」「完全無課金」。
  無料なのは**ゲーム機能**であって、広告の非表示ではない。代わりに
  「全ゲーム機能が無料」/ "All game features are free" のように対象を言う。
- **使用禁止**: "Lifetime Access"(無期限なのは広告削除権であって、
  アプリのサービス存続期間ではない)。
- **未実装の機能・未検証の性能を公開文面に書かない。** 「これから作る」ではなく
  「すでにそうなっている」だけをブランドの根拠にする(未収録のゲーム名を書かない
  規則と同じ)。Zero Friction の各機能(お気に入り・検索・ショートカット・直接復帰・
  入力経路)も、実装が終わった 2026-09 以降にだけ公開文面に載せている。
- **Club House(Public / Private)は出荷するまで公開文面に書かない** — 上の規則
  そのもの(2026-09-09 の issue #176、2026-09-30 の `simple-games-club#1`)。出荷後も、
  この文書とストア文面の約束は **Core**(Club House を使っていない状態)の主語で言い、
  Club House の説明ではデプロイの持ち主(PixApps か、あなたか、招待してくれた人)を
  主語にする。Club House について "offline" / "no server" を言わない。ストアの
  "The games never go online." も Core について真のまま(遠隔対戦を出荷するまで — 次項)だが、Club House を出荷する版では
  その隣に置く説明を同じ PR で書く。**"no account" は Public でも真である** — 表示名
  だけで、登録するものは無い。**Club House を公開文面に書くときは、参加している間は遊び終えた
  結果が自動で送られる(参加の前の局は送られない)ことを平易に言い**、結果ごとに選べるもの
  として書かない(2026-10-02 に送信をボタンから自動へ改めた。[PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)
  「Club House」)。対象は「Club に対応しているゲーム」で、全ゲームとは書かない。「同じ盤面」は
  デイリーについてだけ言う — 自己ベストの並びは盤面が人ごとに違う。
- **遠隔対戦は出荷するまで公開文面に書かない** — 上の未実装の機能を書かない規則そのもの
  (2026-11-14 に方針を採用、issue #280。[PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「遠隔対戦」14)。
  遠隔対戦は Club House と違って Core の任意モードなので、出荷した版からは
  "The games never go online." のように Core 全体を主語にした文が真でなくなる。その版で、
  ソロ / CPU 戦を主語にした文へ改める。遠隔対戦について "offline" / "no server" /
  「オフライン」「サーバーなし」を言わない(STUN 事業者を使うため)。遠隔対戦を説明するときは、
  公開募集・招待で接続する相手とCloudflareにIPアドレスが伝わることを言う。IPをアプリ画面に表示しないことと、技術上相手へ伝わることを区別する
  (同節 9)。"The host approves every join" /「host がすべての参加を承認する」とも言わない —
  招待を持つ人は承認なしで着席する(同節 4)。host 承認を言えるのは近隣対戦についてだけである。
- **"leaderboard" は Club House の画面でだけ使う**(2026-09-30 に "leaderboard" /
  "ranking" /「ランキング」の全面禁止を撤回)。Core の画面・ストア掲載文・アプリの
  スクリーンショットでは引き続き使わない — **Core に順位は無い**からで、"No online
  leaderboard" と書いた画面の隣に順位表が並ぶ状態を作らないためである。呼んでよいのは
  ゲーム × モードごとの自己ベスト(デイリーは同じ盤面)の**成績の**順位だけで、熱心さの順位は
  存在しないので名前も無い。
  境界の本体は [PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「Club House」。
- **数値は公開時点の実測値だけ。** アプリの配布サイズを「約 x MB」と書くときは、
  Play Console / App Store Connect が示すその時点の配布サイズを確認してから書く。
  未確認の数値を固定コピーにしない。数字なしで「軽い」と言うほうが、古い数字を
  残すより誠実である([PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「引き算の原則」)。

### 禁止表現はストア文面だけの規則ではない

上の禁止は**文言が置かれている場所を問わない**。ストア掲載文・スクリーンショットに
限らず、リポジトリ内の文字列にも同じ規則がかかる。タグライン類が置かれる場所は
2 つある:

- **アプリの画面に出る文言**: `apps/simple-games/src/i18n/locales/*.ts`。
  `tagline` は [`i18n/highRiskKeys.ts`](../apps/simple-games/src/i18n/highRiskKeys.ts) の
  「無料・オフライン・paywall 不在の保証」に属する高リスクキーなので、
  書き換えには [I18N_POLICY.md](I18N_POLICY.md) の「リリース前の門」がかかる。
  ここを直すのは文字列の置換ではなく、門を含む作業である。
  **タグラインのキーは 1 つに保つ。** コレクションホームとゲーム別ホームは同じ
  `tagline` を共有する。画面ごとに別キーを持つと、片方だけが規則の改定から
  取り残される — 実際、コレクション専用だった `collectionTagline` は
  「完全無課金」を 14 言語で主張したまま出荷されていた(現在は廃止)。

  **約束を運ぶキーは `tagline` だけではない**(2026-08-30 追加)。Web 版の
  アプリ案内カード(`webAppPromptTitle` / `webAppPromptBody`、issue #85、
  [WEB_VERSION.md](WEB_VERSION.md)「アプリへの送客」)が、Web 版のコレクション
  ホームだけに出る 2 つ目の promise-bearing なキー対である。オフラインの言い方を
  改定するときは **`tagline` と一緒にここも直す** —— `collectionTagline` が
  取り残されたのと同じ形の事故が、これで起こりうるため。`tagline` を 1 つに
  保つ規則を捨てたのではなく、**別の版に別の約束があるぶんだけ例外を置いた**
  ということ(条件は WEB_VERSION.md 側に書いてある)。この 2 キーも
  `highRiskKeys.ts` に登録済みなので、書き換えには同じ門がかかる。
  **2026-09-11(issue #192)にこのカードは常設になった。** 文面は変えていないが、
  読まれる回数は「そのブラウザで 1 度」から「訪問のたび」に変わっている ——
  緊急性・広告・価格の禁止(下の「使用禁止の表現」)は、毎回出るものだからこそ
  前より重く効く。

- **`packages/brand`**: 色・名称・URL・サポート窓口だけを置く。
  **マーケティング文言は置かない。** 14 言語に出す文言を英日 2 言語で持てないうえ、
  どこからも import されない文字列は規則の改定から静かに取り残される。

**未使用の定数も違反である。** 出荷されていないから安全なのではなく、
誰かが import した瞬間に違反が出荷される。実際 `packages/brand` には
「完全無課金」「No purchases」を含むタグライン定数が、
2026-07-30 の文言修正(`docs/plans/2026-07-30-collection-and-sudoku.md` §5)から
取り残されたまま残っていた — 未使用だったために、修正対象として誰の目にも入らなかった。

**この節は文書だけでなく CI が守る。** `.github/scripts/check-principles.sh` §6 が
`apps/*/src` と `packages/*/src` を走査し、上の禁止表現を落とす。
ただし**判定できるのは英語と日本語だけ**である — 「完全無料」は言語ごとに別の字面に
なるため、残り 12 言語で同じ主張がされていないことは grep では分からない。
そこは [I18N_POLICY.md](I18N_POLICY.md) の高リスクキーの門(独立逆翻訳 → 作者が読む)
と別モデル監査の担当で、**ここが緑でも 12 言語を見たことにはならない。**

## 自社タイトルと比較対象の名前

2026-09-29(issue #210)決定。他社のパズルに「近い」ことを説明する必要が出た
(5 種類のパズル練習セット — [PUZZLE_PRACTICE_SET.md](PUZZLE_PRACTICE_SET.md))ので、
名前の使い方をここで固定する。

- **自社タイトルと、比較対象として説明する他社のゲーム名を分ける。**Simple Games の正式
  ゲーム名は独自名(Crown Grid / Number Path / Binary Balance / Sudoku 6×6 / Box Regions)か
  説明的な一般名称(Sudoku / Takuzu / Reversi)だけ。他社の商品名(Queens / Zip / Tango /
  Mini Sudoku / Patches / Othello / Binairo …)を正式ゲーム名・ゲーム ID・i18n の
  タイトル・ストアのゲーム一覧に採らない。
- **説明では隠さない。**「どれに近いか」を言うことは誠実さの側にある。専用入口や README の
  説明文で比較対象の名前を書いてよい。ただし**説明に必要な範囲**にとどめ、タイトル・見出し・
  OG タイトル・ページ名・meta keywords の羅列には使わない。
- **提供主体を明示し、非提携を書く。**専用入口には Simple Games by PixApps を主語に置き、
  次の英文を載せる(正本。日本語版は「Simple Games は PixApps の個人プロジェクトで、
  LinkedIn とは提携も承認関係もありません。」):

  > Simple Games is an independent project by PixApps. It is not affiliated with or
  > endorsed by LinkedIn.

  免責表示だけで権利上の懸念が解消すると判断しない。個別の商標状況を調査済みとは扱わず、
  **名前・ロゴ・配色・画面構成・記号のデザイン・公式の問題と解答**を複製しないことを
  実体として守る(各ルール文書の §14「比較対象との対応」に、何を同じにし何を変えたかを
  出典と確認日つきで書く)。

- **公式・提携・公認と誤認させる形を作らない。**「LinkedIn Games」「公式」「認定」を
  名乗らない。「LinkedIn の全ゲーム」「全ゲームを収録」と言わない(今回選んだのは 5 種類)。
  「1 日 1 回しかできない」のように相手の仕様を断定して比較しない。
- **約束の範囲**: 独自問題・インストール不要・登録不要・自分のペースで繰り返し遊べる、の
  実装済みの事実だけ。公式の当日問題のネタバレ・難易度や記録の同等性・上達やタイム短縮・
  認知能力の向上は書かない(「表現ルール」の未検証の性能と同じ扱い)。
- 上の「表現ルール」はそのまま効く: Web に対して「初回から完全オフライン」と書かない、
  広告があるのに「広告なし」と書かない。

## PixApps のほかのアプリの書き方

2026-10-29(issue #276)決定。コレクションホームの最後尾に、同じ開発者の別アプリ
(PixMeal / PixWork。2026-11-25 から PixTale も)を並べる「PixApps のほかのアプリ(More from PixApps)」がある
(方針は [PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「PixApps の自社アプリの一覧は広告ではない」)。
その文言の規則。

- **名前は各アプリの正式名を英字のまま。** PixMeal / PixWork / PixTale / PixApps は固有名詞で、
  14 言語とも訳さない(名前は `packages/brand` の定数、文言はカタログ)。ストアの掲載名に
  付く副題(App Store の "PixMeal: AI Food Tracker" の "AI Food Tracker"、
  "PixTale - AI Camera RPG Game" の "AI Camera RPG Game" の類)は一覧に持ち込まない。
- **別のアプリであることを必ず言う。** 見出しの下に「同じ開発者の別のアプリで、料金や機能は
  アプリごとに異なる」の 1 文を置く。Simple Games のコンセプト語(自動更新なし・
  ログインなし・広告は控えめ・完全オフライン)は、ほかのアプリについては言わない ——
  各アプリのページによれば、PixMeal には Premium プランと XP・レベル・バッジ、PixWork には
  サブスクリプションの Plus と Google ログインがあり(2026-10-29 確認)、どちらも App Store の
  掲載名に「AI」を含む。PixTale には月額サブスクリプションの Premium、バナー広告、広告を見て
  エナジーを回復する機能、毎日のログインでのエナジー補充、サーバーが決めるレアリティの抽選、
  サーバーに置くプレイヤーのデータと利用状況の計測があり(pixapps.ai の PixTale の利用規約と
  プライバシーポリシー、2026-11-25 確認)、掲載名に「AI」を含む。「同じ開発者だから同じ約束」と
  読める言い方を作らない。
- **説明はそのアプリ自身の公開ページの 1 行だけ。** 現在は pixapps.ai のトップの各アプリの
  タグライン(PixMeal「食事を撮る。間違いは自分で直せる。」/ "Log meals instantly.
  Correct mistakes in seconds."、PixWork「名刺を撮る。信頼できる連絡先にする。」/ "Scan a
  card. Keep a contact you can trust."、PixTale「日常を撮る。RPGのアイテムになる。」/ "Scan
  daily objects. Turn them into legendary RPG items.")。新しい主張を書き起こさない(上の「未実装の機能・
  未検証の性能を公開文面に書かない」)。そのアプリのページの文言が変わったら、こちらを追従させる
  —— PixWork の公開文言は `pixapps-landing` 側の `tests/pixwork-public-copy.test.js` が守るが、
  アプリのカタログはその検査の外にある。
- **煽らない。** "Install now" / "FREE!" / 「今すぐ」「無料」/ 感嘆符 / 特典・限定の類を使わない。
  "Enjoying Simple Games?" のように遊んでいる人の気分を枕にした呼びかけもしない(この一覧は
  それを知りたい人が自分で読むもの)。見出しは "More from PixApps" /「PixApps のほかのアプリ」で、
  「ゲーム」「おすすめ」を名乗らない。PixTale はゲームだが、見出しは変えない —— 並んでいるのは
  Simple Games の収録ゲームではなく、3 本のうち 2 本はゲームですらない。
- **上の「表現ルール」はそのまま効く。** 広告があるのに「広告なし」と書かない、無料の対象を
  言わずに「無料」と書かない。

## GitHub リポジトリの公開 metadata

このリポジトリの GitHub 上の Description / Website(API と `gh` では homepage)/
Topics は、README を開く前に検索結果・リポジトリカード・リンクプレビューとして
目に入る。このリポジトリ自体が `SOURCE_REPO_URL`(`packages/brand/src/index.ts`)
としてアプリの設定画面の About(「View Source Code」)から直接リンクされ、
「OSS は誠実さの証明である」(上の「コンセプト」節)という約束を確かめに来た人が
最初に読む文面でもある。つまりこの 3 項目は開発上のメタデータではなく**公開文面**
であり、上の「表現ルール」と `apps/simple-games/store/listing.md`「表現の約束」が
同じ強さでかかる(issue #159)。

**この節がこの 3 項目の正本(source of truth)である。** GitHub の About 欄は
人が手で入力する UI で、CI はここを検査しない。値を変えるときは、まずこの節を
直す PR を作り、そのうえで同じ値を GitHub 側へ人手で反映する。現在の値は issue #159
として 2026-09-08 に決めた。

以前の Description は次のとおりだった:

> Fully free. Fully offline. Simply playable. — Monorepo for the Simple Games series
> by PixApps (first title: Number Match Offline).

これは 2 点で誤っていた。「Fully free」は対象を言わず無条件に無料を主張する、
上の「表現ルール」の禁止表現そのもの。「first title: Number Match Offline」は、
ゲームごとに独立アプリを出す当初案の名残で、その案は 2026-07-30 に廃止され
(`docs/plans/2026-07-30-collection-and-sudoku.md` §0)、現行の canonical 文書の
どれにも残っていない。

### Description

```text
A quiet, honest, offline collection of classic games by PixApps. No login and no automatic renewals. Banner ads only, never a full-screen or video ad. Built in the open.
```

この文字列は、12 か月パスの販売開始と同時に GitHub へ反映する(「コンセプト」の「短い表現の扱い」)。
それまで GitHub 上の値は、旧文の "No login and no subscriptions." のまま(2026-12-03 時点)。

- **ゲーム数は書かない。** GitHub の About 欄に人手で打ち込んだ数字は、収録が変わった
  瞬間に古くなる(この文書の「表現ルール」、および
  [PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「数値は公開時点の実測値だけ」)。
  収録数の正は `README.md` と `apps/simple-games/src/app/registry.ts` が持ち、
  収録が変わる PR と同じ PR で変わる。この Description はどちらの数とも独立させる。
- **各語は「すでにそうなっている」ことだけを根拠にする。** "quiet" は上の
  「メッセージ候補」のストア短文 "Classic games in one quiet, offline app." と
  [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) の製品定義(「静かに、無料で、オフラインで
  遊べる」)。"honest" は上の「コンセプト」節の Honest by design そのもの。
  "No login and no automatic renewals" は [PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)
  「必須原則」のアカウント登録なし・自動更新なし(版をまたいで例外なく成立する側)で、
  並びは「訴求の順序」の 3・4 番目に合わせている。
- **"offline" はアプリの約束の言い換えである。** 根拠はアプリ名
  `Simple Games: Offline Games` と [OFFLINE_POLICY.md](OFFLINE_POLICY.md)(適用範囲は
  アプリ)。Web 版は初回アクセスにダウンロードが必要で、再訪時のオフライン動作
  (Service Worker)は未実装([WEB_VERSION.md](WEB_VERSION.md)「オフラインの扱い」)。
  この Description は Web 版の再訪オフラインを主張していないし、Web 版を主語にした
  文面(Web 版・Landing Page)でこの語をこの形で使わない。
- **広告は「ある」と言ってから「ない形式」を言う。** 「中断しない」を無条件の否定で
  書かないのは `apps/simple-games/store/listing.md`「表現の約束」の「中断の書き方」
  で、短い説明は検索結果に単独で出て、打ち消す文脈がないからだ。
  "Banner ads only, never a full-screen or video ad." はストア掲載文の
  "Nothing interrupts play: one small banner while you're online, never a full-screen
  or video ad" と同じ形。根拠は [ADS_POLICY.md](ADS_POLICY.md): アプリは Anchored
  Adaptive Banner 1 枠のみで盤面・操作に重ねず、Interstitial / Rewarded / App Open /
  Native は不採用。Web 版(同「Web 版」節)はアンカー・ホームのリスト下・リザルト
  (3 局に 1 回)のバナー枠だけで、Vignette(スキップ可の全画面)は未実装。
  **Web 版に Vignette を入れる判断をするときは、この Description を同時に見直す** ——
  その時点で "never a full-screen ad" は事実でなくなる。
- 上の「表現ルール」の禁止表現は使わない — 旧 Description の "Fully free" が
  まさにその違反だった。未実装・未検証の主張も書かない。OSS への言及は最後に置く
  (「訴求の順序」8 番目)。"Built in the open." で締めているのはそのためで、
  これはブランドプロミスそのものの言い換えでもある。
- GitHub の Description は 350 字まで。この文字列は 169 字。

### Homepage

```text
https://pixapps.ai/simple-games/
```

`packages/brand/src/index.ts` の `LANDING_BASE_URL` に末尾スラッシュを足した値。
このページは別リポジトリ `pixapps-landing` の `public/simple-games/index.html`
(同ファイル `PLAY_STORE_URL` / `APP_STORE_URL` のコメントが指す、ストアリンクを
載せた Simple Games のランディング)で、ディレクトリの index として配信されるため
末尾スラッシュが正規の形になる(`WEB_PLAY_URL` と同じ理由。`PRIVACY_URL` /
`TERMS_URL` は単一ページなので付かない)。プレイ URL(`WEB_PLAY_URL`)ではなく
このページを指すのは、ブラウザ版(`/play/`)もゲーム別ガイド
(`/games/<game-id>/<locale>/`)もこの配下にあり、その根にあたる入口だからで、
プレイページはそのうちの 1 つでしかない。アプリの About 画面がリポジトリへ
リンクするのに対し、Homepage はリポジトリからプロダクトへ**逆方向に**リンクする。
この URL がリダイレクトなしで開くことはソースからは検証できないので、この節を
変えたときと [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) §6 で実際に開いて確かめる。

### Topics

```text
offline-games, classic-games, puzzle-games, card-games, board-games, arcade-games,
typescript, react, vite, capacitor, android, ios
```

**実装済みの事実だけを載せる。** ジャンル系トピックは
`apps/simple-games/src/app/registry.ts` の `GAME_CATEGORIES`(logic / cards /
puzzle / board / arcade / drills)に対応する(logic と puzzle → `puzzle-games`、
cards → `card-games`、board → `board-games`、arcade → `arcade-games`)。
**drills には対応するトピックを置かない** — Quick Math / Schulte Table /
Number Recall / Memory Match の分類だが、それを素直に表す語(`brain-training` など)
はプレイヤーへの効果を匂わせるので、下の理由で入れない。`classic-games` と
`offline-games` は個々のカテゴリではなくコレクション全体を指し、アプリ名
`Simple Games: Offline Games` の言い換えである。技術系トピックは
`apps/simple-games/package.json`(TypeScript / React / Vite / Capacitor)と、
`apps/simple-games/` 配下に実在する Android / iOS プロジェクトから採る。

あえて含めていないもの:

- `pwa` — Service Worker は [ARCHITECTURE.md](ARCHITECTURE.md) のとおり未実装。
  付けると出荷していない機能を主張することになる。
- `sudoku` のような個別ゲーム名 — 検索キーワードの詰め込みであり、issue #159 が
  明示的に非目標としている。ゲーム名の訴求は
  `apps/simple-games/store/listing.md`(ストア掲載文)の役割で、ここには置かない。
- `brain-training` のようなプレイヤーへの効果を匂わせるトピック — 脳トレドリル 3 本
  (Quick Math / Schulte Table / Number Recall)の掲載文が効能表現を避けているのと
  同じ理由([SCHULTE_TABLE_RULES.md](SCHULTE_TABLE_RULES.md) §14)。

トピックを足すのは、それが指すものが実際に出荷された時点だけ。成り立たなくなったら外す。

### 適用方法

リポジトリホーム(Code タブ)右側の About 欄の歯車から Description / Website /
Topics を直接編集する(Settings ページにこの 3 項目はない)。GitHub CLI でも
同じ変更ができる(下の Description は、12 か月パスの販売開始と同時に適用する文字列):

```sh
gh repo edit yosuke1024/simple-games \
  --description "A quiet, honest, offline collection of classic games by PixApps. No login and no automatic renewals. Banner ads only, never a full-screen or video ad. Built in the open." \
  --homepage "https://pixapps.ai/simple-games/" \
  --add-topic offline-games,classic-games,puzzle-games,card-games,board-games,arcade-games,typescript,react,vite,capacitor,android,ios
```

`--add-topic` は追加のみを行う。この節からトピックを外すときは、
`--remove-topic`(または UI 側の操作)で別途外すこと。

### 見直すタイミング

- この節の値を変えたとき(同じ PR で GitHub 側も反映する)。
- リリースのたび([RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) §6): 3 項目が
  一致していること、Homepage がリダイレクトなしで開くこと。
- Web 版に Vignette など全画面形式の広告を入れる判断をしたとき(上の Description の
  広告の行)。
- 収録ゲームやカテゴリが増減したとき。Description に数は無いので変わらないはずだが、
  Topics とカテゴリの対応が崩れていないかは見る。

## ストーリー

英語:

> I started Simple Games because I wanted something simple to play during long
> flights. Every game works offline, requires no account, and keeps your
> progress on your device.

日本語:

> 長時間のフライト中に、通信や課金を気にせず遊べるシンプルなゲームが欲しくて、
> このシリーズを作りました。

## ビジュアル

カラーパレットとブランド定数は [`packages/brand`](../packages/brand/src/index.ts) を
唯一の情報源とする。トーン: シンプル・静か・読みやすい・急かさない。
課金ゲーム的な煽り表現を使わない。

### 配色の設計: 共通の下地 + タイトルごとに1色

- **下地(`seriesColors`)は全タイトル共通。** 温かみのある紙色の背景に、
  一段明るいタイルを重ねる。機内や就寝前の暗所で長時間見ても疲れないことを優先し、
  青みがかった灰色は使わない。別々のゲームを「同じシリーズ」に見せているのはこの下地である。
- **アクセント(`titleAccents`)はタイトルごとに1色だけ。** 変わるのはここだけで、
  選択状態・主要ボタン・スコアなど「そのゲームの識別色」として実際に画面へ出す。
  アクセントが画面に出ていないと、スクリーンショットがただの白と灰色になる。

| ゲーム             | 色                       | ライト    | ダーク    | 理由                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------ | ------------------------ | --------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Number Match       | 藍                       | `#3f5b8f` | `#7d9ccf` | 暗所で目が疲れにくく、パズルアプリで飽和していない                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Sudoku             | くすんだティール         | `#2f6f62` | `#6fb3a3` | 藍から十分離れて一目で別ゲームと分かり、寒色・低彩度なので盤面いっぱいにアクセント色の数字が並んでも読み疲れない                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Solitaire          | くすんだフェルトグリーン | `#557a48` | `#97bd8a` | カード台が昔から持つ一色。カードの赤(ハート/ダイヤ)から遠く、白いカードが主役のまま騒がしくならない                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Minesweeper        | スレートブルー           | `#4a5a72` | `#93a4bd` | 盤面が数字用の色階調を自前で持つため、クロムはシリーズの文字色寄りに留め、注意を引くのは数字だけにする                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Nonogram           | くすんだプラム           | `#6d5192` | `#a893cf` | 盤面はインクの塗りが主役でアクセントを使わないため、クロム・ヒント・選択に置く。他タイトルの色相から十分離れている                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Water Sort         | くすんだアクア           | `#33708c` | `#7fb4c9` | 盤面が9色の水パレットを自前で持つため(Minesweeper と同型)、クロムは審判役の水色一色に留め、パレットに混ざらない                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Sliding Puzzle     | 陶土色                   | `#9c5b3c` | `#d1926f` | 盤面がタイルで埋まるためアクセントの占有面積が全タイトル中で最大。温かく彩度を抑えた色なら、その面積でも騒がしくならない                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Memory Match       | くすんだローズ           | `#9e5468` | `#cf8fa4` | カード面は15色の記号パレットが持つため、クロムはどの記号とも被らない暖色一色に留める                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 2048               | ジェイド                 | `#2b7d59` | `#79c39c` | 盤面がタイルで埋まる(Sliding Puzzle と同型)。本家のサンド系を借りないためにも寒色を採り、Solitaire の緑と Sudoku のティールの間に置く                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Block Puzzle       | オーキッド               | `#8b4f80` | `#c795bd` | 置いたブロックが一局を通して盤面に残るため占有面積が大きかった。2026-10-29 から置いたピースは 4 つの族の顔料色(ゲーム内容の色 — 下の例外、`BLOCK_PUZZLE_RULES.md` §12)で、アクセントは持っているピース・選択の枠・クロムに残る(値と距離は変えていない)。Nonogram のプラムと Memory Match のローズの間に残っていた色相                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Brick Breaker      | 黄土                     | `#8a6a2b` | `#c9a765` | ブロック自体をアクセントで描くため壁一面を支える必要がある。Sliding Puzzle の陶土より明確に黄色寄りの、シリーズに1つだけ空いていた暖色                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Sky Fighter        | 夕闇の青                 | `#5d5aa8` | `#9d9be0` | 敵機をアクセントで描く(自機はインク)ため、空の色は「相手側」の色。Number Match の藍と Nonogram のプラムの間、Water Sort のアクアから離す                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Bunny Hop          | 草原の緑                 | `#6e7a34` | `#b6c274` | 茂み・生垣・鳥をアクセントで描くため「邪魔物」の色として読まれる。Solitaire のフェルトと Brick Breaker の黄土の間の黄緑を採る                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Spider Solitaire   | 深い緑                   | `#31802f` | `#7fcc7d` | カード台の緑を Solitaire と分け合う。あちらより緑が強く冷たいので二本並んでも滲まない(ΔE 22。既存の最接近ペアは ΔE 11)。裏向きカードが全タイトル中で最も多く、その裏面は `--accent-ring-soft` で描くため、暖色だと裏面とハートが同じ一瞥に答えてしまう                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| FreeCell           | 深いインディゴ           | `#25256a` | `#6e6ecf` | コレクションホームで Solitaire の真下に来る唯一のタイトルなので、三色目のカード台の緑ではなくフェルトから最も遠い色相を採る。**当初の菫 `#853795` は同じ隙間を Reversi が取ってマージされたため失格になり(ライト ΔE 10.6・ダーク 2.3)**、Nonogram のプラムと Sky Fighter の夕闇の青からどちらも ΔE 23 離れたインディゴへ移した。シリーズで最も暗いアクセントで、52 枚すべてが最初から見えている唯一のソリティアに合う                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Reversi            | 菫                       | `#7f4a9c` | `#c48ad6` | 盤面はフェルトと白黒の石(すべてゲーム内容)なのでアクセントはクロムだけに置く。当初の苔色は Bunny Hop の草原の緑と一段違い(`#6e7a34` 対 `#6d7a3a`)で失格になり、Nonogram のプラムと Block Puzzle のオーキッドの間で最も広かった菫へ移した                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Connect Four       | くすんだ赤               | `#a8433d` | `#dd8f89` | アクセントがそのままプレイヤーのディスクなので、相手の固定ティールと腕一本の距離で見分かる必要がある。赤対青緑は色覚多様性で最も残るペア。Sliding Puzzle の陶土(橙)と Memory Match のローズ(桃)の中間で、警告色(`warn`)とは十分に離す                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Quick Math         | マスタード               | `#776e18` | `#c4ba6b` | 盤面は式一行で、アクセントが載るのは入力欄だけ。占有面積が最小なので彩度を上げられる。鉛筆とドリル帳の黄で、Brick Breaker の黄土と Bunny Hop の草の間                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Schulte Table      | ペトロール               | `#18787b` | `#6cbcc1` | 盤面は無彩色でなければならない(色を付けると探す作業が消える)ため、アクセントは「次に押す数字」だけに載る。Sudoku と Water Sort の間を彩度で分ける                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Number Recall      | 深いエメラルド           | `#1d6b33` | `#92dfa8` | 伏せ札は色ではなく面で区別する。アクセントは次の数字と、外したときの印だけ。**当初の `#2f7a3e` / `#76c37f` は #46 でマージされた Spider Solitaire に対してライト ΔE 11.0・ダーク 6.2 で、ダークがコレクション最接近ペア(7.9)を下回った** — 手順 5 のとおりマージ直前に測り直し、緑をさらに深く・彩度を上げて離した(Spider とはライト 14.5・ダーク 15.1、最接近は 2048 のライト 14.4・ダーク 12.4)                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Checkers           | ウォルナット             | `#5a4632` | `#cbb08a` | アクセントがそのままプレイヤーの駒 12 個で、コレクション有数の占有面積。まず「木の駒台」と読まれるべき色を採る(相手はゲーム側のスレート)。暖色の四半分は 30° 以内に 4 タイトルが並ぶので、隔てるのは色相ではなく明度 — L27% で 5 本中最も暗く彩度が低い(Sliding Puzzle の陶土からライト ΔE 26.8、Brick Breaker の黄土からダーク ΔE 15.8)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Gomoku             | 牡丹                     | `#a32d76` | `#e086bb` | 盤面は木地に白黒の石(すべてゲーム内容)なのでアクセントはクロムだけに置け、石の背後に回らないぶん彩度を上げられる。21 タイトル時点で最も広い空きは Reversi の菫・Block Puzzle のオーキッド・Memory Match のローズに挟まれたマゼンタ帯で、三者より深く彩度を上げて取る(Block Puzzle からライト ΔE 22.2・ダーク 16.2)。桃ではなくマゼンタなのは、くすんだ桃を Memory Match が既に持っているため                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Hearts             | スチールブルー           | `#2763c4` | `#96bde4` | **名前が指す色を採れない唯一のタイトル。**盤面はフェルトの上の赤い ♥ ♦ で、シリーズの赤(Connect Four)はカードの赤 `#b0483f` から ΔE 3.1 — 隣の色ではなく同じ色である。カード台の緑も三色目は塞がっている(FreeCell の判断)。アクセントは「出せる札」の印としてカード面の赤と黒の間に置かれるので、どちらでもない色でなければならない(赤から ΔE 86.9・Q♠ の黒から 58.4)。既存の青 4 本とは色相ではなく彩度で離す — S67% は青の中で突出し(Minesweeper のスレート 21%・Number Match の藍 39%・Water Sort のアクア 47%)、シリーズ最高の Schulte Table・Quick Math と同水準(Sky Fighter からライト ΔE 15.5・Water Sort からダーク 12.2)                                                                                                                                                                                                                              |
| Gin Rummy          | 深い菫                   | `#772b97` | `#b35dd5` | 盤面はフェルトの上のカード(すべてゲーム内容)なのでアクセントはクロムだけ — デッドウッドの数とノックボタン — に置け、彩度を上げられる(Gomoku と同型)。Reversi と色相を共有し(282° 対 285°)、色相ではなく深さと彩度で離れる: L38% S56% 対 Reversi の L45% S36% でライト ΔE 16.7・ダーク 27.9。Hearts と同じく赤(♢)もカード台の緑も採れない。ホームでは FreeCell の真下に来る(ΔE 30.8 / 28.8)                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Takuzu             | ワイン                   | `#88355e` | `#cb7ea4` | 盤面は 0 と 1 を自前の 2 つの静かな地色に置く(インクが主役)ため、アクセントはクロムと選択マスだけ — 面積が小さいので中明度で足りる。22 タイトルでは 1° 刻みの走査でもどの帯にも 30° 以内に既存色があり、隔てるのは色相ではなくマゼンタ四半分の中の深さと彩度(Block Puzzle からライト ΔE 14.6・Gomoku からダーク 9.8)。同じロジック節で 1 行違いに並ぶ Nonogram のプラムとはライト 29.4・ダーク 25.5                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Futoshiki          | パイン                   | `#29603a` | `#74c88d` | 盤面は数字と不等号のインクで、アクセントは選択マスとその行・列、そして数字パッドに乗る — Sudoku のティールと同じく「入力が盤面いっぱいに並んでも読み疲れない」ことが条件なので、緑帯で取れる最も明るい値ではなく深く彩度を抑えた値を採る。緑の四半分はコレクションで最も混んでおり(Solitaire / Spider / Number Recall / 2048 / Bunny Hop)、23 タイトルでは空き色相がないため隔てるのは深さ(Number Recall からライト ΔE 12.6・ダーク 9.4)                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Kakuro             | タバコ                   | `#794e2f` | `#cb9e7e` | 新聞の鉛筆パズルであることを色が言う。盤面は紙の上のインクで、アクセントは選択した白マスとそれが属する 2 つの run に乗るので、暖かい茶が「鉛筆」として読まれ、手がかりの一種には見えない。暖色帯は Checkers が 20 タイトル時点で「空き色相なし」を確認した場所で、24 タイトルでも同じ — Sliding Puzzle の陶土と Checkers のウォルナットの間を深さと彩度で取る(陶土からライト ΔE 12.6・ダーク 9.2)                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Mahjong Solitaire  | 深い青菫                 | `#3b3196` | `#7e77c0` | 牌面は紙の上に牌セット自身の赤と緑を持ち(カードと同じゲーム内容)、アクセントは選択とヒントの枠としてその面の上に載る — だから赤と緑は測る前に除外した(Hearts / FreeCell と同じ理屈)。3 本同時選定(Bubble Pop / Ludo と相互距離も床の対象)で、中央値帯(                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | S−44 | ≤ 10・ | L−37 | ≤ 7)に絞ったうえで全床への最弱余裕を最大化して選んだ値。登録時に main の全 27 色 + `--warn` + 並行予約 2 色へ再測定済み: 最接近はライトが Gin Rummy の ΔE 19.1、ダークが Sky Fighter の 13.9(床 10.9 / 7.9 の 1.15 倍を要求)。ダークの紙とは 4.52 — 出荷済み最小の FreeCell 4.10 より上で、明るくして稼ぐと L65% で Sky Fighter から ΔE 8.3 の床割れになるため、明るさではなく距離を採った |
| Bubble Pop         | オックスブラッド         | `#712d2f` | `#cd6a6d` | 軌道ガイドをアクセントで描き、泡そのものの上に重ねるため、他タイトルと逆向きの制約になる — アクセントを先に決め、泡のパレット(`docs/BUBBLE_POP_RULES.md` §12)をこの色相家族の外側で選ぶ。Mahjong Solitaire・Ludo との 3 本同時選定(`docs/plans/2026-08-08-mahjong-bubble-ludo.md` Phase 1)で、中央値帯(                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | S−44 | ≤ 10・ | L−37 | ≤ 7)に絞ったうえで全床への最弱余裕を最大化して選んだ値。登録時に main の全 28 色 + `--warn` + Ludo の予約色へ再測定済み: 最接近はライトが Memory Match の ΔE 20.5、ダークが Connect Four の 15.0(床 10.9 / 7.9 の 1.15 倍を要求)。ホーム隣接(arcade 節頭、右は Brick Breaker・下は Sky Fighter)は 39.8 / 43.9 で床(15 / 11)を大きく上回る。白インクは 9.91、ダークの紙とは 5.03            |
| Ludo               | マゼンタ紫               | `#ad34a7` | `#cd6ac8` | 4 人の席の赤・緑・黄・青は**ゲーム内容**(`ludo.css` が持つ)なので、その 4 帯は測る前に除外した — クロムがその帯を着ると 5 人目の席に見える(Hearts が赤を・FreeCell が 3 本目のカード台の緑を落としたのと同じ理屈を 4 回かけたもの)。Mahjong Solitaire・Bubble Pop との 3 本同時選定(`docs/plans/2026-08-08-mahjong-bubble-ludo.md` Phase 1)で、中央値帯に絞ったうえで全床への最弱余裕を最大化して選んだ値。登録時に出荷済み 29 色 + `--warn` へ再測定済みで、**床は動いていない**(ライトは Sudoku × Schulte Table の ΔE 10.88、ダークは Nonogram × Sky Fighter の 7.91)。最接近はライト・ダークとも Gin Rummy で 17.74 / 16.61(床の 1.15 倍 = 12.5 / 9.1 を満たす)。board 節の頭なのでホーム隣接は右が Checkers・下が Reversi で、近い Reversi とは 24.53 / 18.04(要求 15 / 11)。`--warn` とはライト 77.74・ダーク 67.88。白インクは 5.49、ダークの紙とは 5.55 |
| Crown Grid         | ブラス                   | `#7e673e` | `#cdb87e` | 盤面は 9 つの領域の地色を自前で持つ(`crown-grid.css` — ゲーム内容)ので、アクセントはクロムと Hint と選択リングだけ。Number Path・Shape Regions との 3 本同時選定(`docs/plans/2026-09-26-crown-grid-number-path-shape-regions.md` Phase 1)で、出荷済み 30 色 + `--warn` に対して床(ライト 12.5 / ダーク 9.1 = 最接近ペアの 1.15 倍)を満たす中央値帯の値。最接近は Brick Breaker でライト 13.0 / ダーク 9.5。白インク 5.39、紙の上でも 4.74                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Number Path        | ペトロール               | `#29606a` | `#7ecdc3` | 道そのものをアクセントで描くため 3 本で最も面積が大きく、最も深く彩度の低い値を採った — 線であって強調ではない。最接近はライトが Water Sort 12.9、ダークが Sudoku / Schulte Table 10.0。白インク 7.06、紙 6.20                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Shape Regions      | 深紫                     | `#57317d` | `#a37bcc` | Crown Grid と同じく領域の地色は盤面が持ち、アクセントはクロムと Hint だけ。最接近は Reversi でライト 13.0 / ダーク 10.1。3 色の相互距離はライト 42.5〜71.7・ダーク 43.5〜77.5。白インク 9.81、紙 8.62                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Yacht              | アズール                 | `#3879ae` | `#aebfcd` | サイコロと受け皿は無彩色の内容色なので、アクセントはクロムと自分の合計だけ。5 本同時選定(`docs/plans/2026-09-27-yacht-mancala-dominoes-hit-and-blow-dots-and-boxes.md` Phase 1)で最も余裕が薄い色: 最接近は Number Match でライト 13.9 / Minesweeper でダーク 11.5(床 12.5 / 9.1)。白インク 4.65、紙の上は 4.09 で 4.5 に届かない(3:1 の床は満たす — Bunny Hop 等と同じ扱い)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Mancala            | 苔色                     | `#55592f` | `#a6ac77` | 盤と石は木と象牙の内容色なので、アクセントはクロムと自分の店だけ。最接近は Crown Grid でライト 15.2 / Solitaire でダーク 13.1。棚の隣 Checkers とは 17.4 / 16.1。白インク 7.35、紙 6.46                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Dominoes           | モーブ                   | `#533653` | `#d55cd5` | 牌は象牙に黒い目の内容色。Hit & Blow と色相 3° のマゼンタ対の**くすんだ側**を意図して採る — 33 色の時点で 5 つの色相族を相互 ΔE 30 で離すことはできず(最大クリークで確認)、既存の青 6 色・菫 3 色と同じく族の中で深さと彩度で離した。Reversi とライト 33.3 / ダーク 30.5、Gomoku と 38.3 / 35.9(同色相の鮮やかな候補は Reversi と 16.7 / 11.9 しか離れない)。最接近は Block Puzzle 21.3 / Gin Rummy 12.4、棚の隣 Ludo とダーク 14.0。白インク 10.39、紙 9.13                                                                                                                                                                                                                                                                                                                                                                                                   |
| Hit & Blow         | フューシャ               | `#7c2177` | `#dd9eda` | 盤面は記号 8 色を自前で持つ(`hit-and-blow.css` — ゲーム内容)ので、アクセントはクロムだけ。シリーズで最も彩度の高い Hearts / Schulte Table(S67%)より下(S58%)に収める。最接近は Gin Rummy でライト 16.0 / Reversi でダーク 11.9、論理棚の隣 Shape Regions とは 18.0 / 20.9。白インク 8.97、紙 7.88                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Dots and Boxes     | 群青                     | `#3855ca` | `#6f84da` | アクセントが自分の線と箱を描くので、クロムではなく紙の上のインクとして読める深い青。CPU は第 2 色(ゲーム内容)。最接近は Hearts でライト 15.6 / Mahjong Solitaire でダーク 10.6。5 本の相互距離はライト 34.9〜95.7・ダーク 34.4〜100.3。白インク 6.32、紙 5.56                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Binary Balance     | 若草                     | `#5a8128` | `#9cce5a` | 盤面は Takuzu と同じ無彩色の 2 段の地色とインクの記号なので、アクセントはクロムと Hint だけ。3 本同時選定(`docs/plans/2026-09-29-linkedin-practice-set.md` Phase 1、CIE76)。最接近は Spider Solitaire でライト 14.1 / ダーク 20.2(床 12.5 / 9.1)、棚の上の Shape Regions とは 102.3 / 111.5。白インク 4.56、紙の上は 4.01 で 4.5 に届かない(3:1 の床は満たす — Yacht・Bunny Hop 等と同じ扱い)                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Sudoku 6×6         | 紺青                     | `#233c76` | `#6784c5` | 9×9 の Sudoku のティールを借りずに寒色に置く(Sudoku とライト 53.8 / ダーク 52.1)。最接近は Number Match でライト 14.2 / ダーク 12.5、棚の上の Hit & Blow とは 38.6 / 34.7。白インク 10.61、紙 9.32                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Box Regions        | 深い薔薇                 | `#ac3564` | `#ce5a88` | Shape Regions と同じく領域の地色は盤面が持ち、アクセントはクロムと Hint だけ。最接近は Gomoku でライト 14.8 / Takuzu でダーク 18.0。3 本の相互距離はライト 56.5〜91.3・ダーク 55.1〜103.7。白インク 6.09、紙 5.35                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Unblock Puzzle     | 紅                       | `#b5304d` | `#d6667e` | (Web 先行公開、2026-10-17)5 本同時選定(`docs/plans/2026-10-17-unblock-snake-loop-bridges-peg.md` Phase 1、出荷済み 41 色 + `--warn`、CIE76)。アクセントの面積が 5 本で最も小さい(クロムと、抜くべき 1 台 — ターゲット — と出口の印だけ。トレイと、ほかのブロックの木の面はゲーム内容の色 — 2026-10-29 から、下の例外、UNBLOCK_PUZZLE_RULES.md §14)ので、最も彩度の高い値(S58%、外れ値 S67% より下)を当てた。出荷した置き場所は Phase 1 の見込みと同じで、この対応はそのまま成り立つ。最接近は Box Regions でライト 15.4 / Bubble Pop でダーク 11.0(床 12.5 / 9.1)、棚の上の Water Sort とは 74.8 / 64.5。白インク 6.01、紙 5.28                                                                                                                                                                                                                                |
| Snake              | 小豆色                   | `#8f534d` | `#c69286` | (Web 先行公開)ヘビは盤面を埋めるまで伸びるので、アクセントで描くなら 5 本で最も面積が大きい — 中明度で最も彩度の低い値(S30%)を採る。Unblock Puzzle の紅と同じ赤の族を深さと彩度で分ける(ライト 30.3 / ダーク 30.1 — ライトでは 5 本の最接近ペア、ダークでは Peg Solitaire × Bridges の 24.7 に次ぐ。棚は別)。最接近は Bubble Pop でライト 15.0 / Kakuro でダーク 11.2、棚の上の Sky Fighter とは 56.1 / 48.8。白インク 5.98、紙 5.25                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Loop Puzzle        | 桔梗                     | `#704eb7` | `#9171da` | (Web 先行公開)ループそのもの — 紙の上の線 — を描く色(Dots and Boxes の群青と同型)。ライトは計画書の Phase 4 の見直しで `#6035b1` から下げた: 46 色で最も彩度が高く(C* 75.5)、主要ボタンと共有カードを塗る色だった。いまは C* 63.5(5 番目)で、最接近の余裕が丸めて 5 本の Phase 1 の水準(床の 1.19 倍)に並ぶ中で最も彩度の低い値(厳密には 1.187 で、それまでの最弱 Bridges のライトの 1.192 をわずかに下回る。C* 60 を切ると菫の帯に詰まり、58 で床に張り付く)。最接近は Mahjong Solitaire でライト 14.85 / FreeCell でダーク 10.9。論理の棚の上の Sudoku 6×6 とは 34.1 / 30.6、横の Box Regions とは 52.7 / 49.3。白インク 6.07、紙 5.33                                                                                                                                                                                                                       |
| Bridges            | 鉄紺                     | `#323b5d` | `#7d83b0` | (Web 先行公開)橋は島と島を結ぶ線なので、インクとして読める 5 本で最も深い値。数字を満たした島もこの色で塗るので、解き終えた盤では 5 本でも大きい面積になる — それでもライトは Minesweeper と同じくインクに近い深さに置いたまま(Phase 4 で見直し、変えない)。最接近は Minesweeper でライト 14.9 / Number Match でダーク 11.3。棚の上の Box Regions とは 52.9 / 47.6、3 列の幅でだけ上に来る Sudoku 6×6 とは 15.5 / 12.6。Peg Solitaire とはダーク 24.7(5 本で唯一 30 を下回る組。棚は別)。白インク 10.94、紙 9.61                                                                                                                                                                                                                                                                                                                                               |
| Peg Solitaire      | 葡萄色                   | `#68275f` | `#b77bb2` | (Web 先行公開)盤面にコマが最大 32 個並び、開始の盤からすべてがアクセントを着るので、コマが着ても騒がしくならない深い値。ダークは計画書の Phase 4 の見直しで `#d477c0`(C* 51.4、46 色中 7 番目)からダークの中央値(C* 37.7、24 番目)まで下げた。最接近は Takuzu でライト 15.6 / Block Puzzle でダーク 12.4(5 列の幅でだけ真上)、棚の上の Sliding Puzzle とは 53.5 / 49.7、横の Unblock Puzzle とは 41.6 / 31.0。Bridges とはダーク 24.7 で、5 本の相互 30 を下回る唯一の組 — 落ち着いた葡萄色は Bridges の灰がかった菫から 30 離れられず、パズルの棚と論理の棚でどの幅でも隣り合わないので受け入れた。白インク 10.27、紙 9.03、ダーク紙 5.55。2026-10-29 から盤は木の板(ゲーム内容の色 — 下の例外、`PEG_SOLITAIRE_RULES.md` §13)で、コマは葡萄色のまま                                                                                                           |
| Chess              | 茜色                     | `#b63030` | `#d55d5d` | (Web 先行公開)下の 4 本と同時に選定(選び方は Gem Swap の行)。駒は物理色(明 / 暗)で塗り、アクセントは選択の枠・合法手の点と輪・最後の手の印・王手の破線の輪とクロムだけに置く(`CHESS_RULES.md` §9。マス・駒・印の halo はゲーム内容の色 — 下の例外)ので面積が 5 本で最も小さい — 最も彩度の高い値(C* 62.4、51 色中 6 番目)を当てた。最接近は Connect Four でライト 14.3(同じボードの棚だが、上下・左右には来ない — 5 列で斜め)/ Bubble Pop でダーク 10.9(床 12.5 / 9.1)、棚の上の Dominoes とは 58.7 / 66.1。`--warn` とは 20.0 / 20.0 — 王手は `--warn` を使わず破線の輪の形で示す。キーボードのフォーカスの輪はアクセントではなくインク(`--ink`)の点線と halo の 2 色で描く(選択の枠と取り違えない)。白インク 6.08、紙 5.34、ダーク紙 4.75                                                                                                                    |
| Gem Swap           | 臙脂                     | `#67283f` | `#bf97a3` | (Web 先行公開)2026-10-19 に、計画の 5 本(Chess は自分のコミットで入る)を同時に選定(`docs/plans/2026-10-19-chess-gem-swap-pipe-link-bounce-up-echo-pads.md` Phase 1、出荷済み 46 色 + `--warn`、CIE76。床 12.5 / 9.1、5 本の相互 30 以上)。宝石は自前の形と色の組を持つ(ゲーム内容 — 下の例外)ので、アクセントはクロムと選択の輪だけ(`GEM_SWAP_RULES.md` §10)。宝石のどの色とも取り違えないよう、5 本で最も深く彩度の低い値(ライト C* 30.8 / ダーク 16.9)を採った。最接近は Takuzu でライト 14.3 / Memory Match でダーク 10.4、棚の上の Unblock Puzzle とは 32.5 / 32.0、3・5 列の幅で左に来る Peg Solitaire とは 20.1 / 25.5。白インク 10.76、紙 9.45、ダーク紙 6.99                                                                                                                                                                                           |
| Pipe Link          | 琥珀                     | `#a5672c` | `#dba775` | (Web 先行公開)水源につながったパイプをアクセントで光らせる(`PIPE_LINK_RULES.md` §10) — 解き終えた盤は全タイルが光り、5 本で最も大きい面になるので中程度の彩度(C* 46.7 / ダーク 35.7)。光っていないパイプ(`--ink-soft`)とはライト 54.6 / ダーク 45.3 離れる。最接近は Sliding Puzzle でライト 14.3 / ダーク 10.5、棚の上の Loop Puzzle とは 95.3 / 87.5、横の Bridges とは 69.4 / 60.1。白インク 4.59、紙 4.03(紙の上の文字には 4.5 に届かない — カード地では 4.51)、ダーク紙 8.38                                                                                                                                                                                                                                                                                                                                                                              |
| Bounce Up          | 菖蒲色                   | `#9e4892` | `#cf7dc2` | (Web 先行公開)足場(static の塗りと moving の縁)と主人公の頭の葉をアクセントで、体をインクで描く(`BOUNCE_UP_RULES.md` §7)。棚の上の Bunny Hop の草原の緑(86.3 / 84.8)と横の Snake の小豆色(44.4 / 43.8)のどちらとも族が違う。最接近は Hit & Blow でライト 14.1 / Scopa でダーク 9.3(2026-10-22 の統合で測り直した値。選定の時点ではダークの最接近は Gomoku の 10.4 で、後から入った 52〜56 の Scopa が近づいた — 余裕 1.024 で、47〜51 の 5 本の最弱)、3 列の幅で真上に来る Sky Fighter とは 29.4 / 28.6。白インク 5.53、紙 4.86、ダーク紙 6.30                                                                                                                                                                                                                                                                                                                 |
| Echo Pads          | 瑠璃色                   | `#306cb6` | `#709abd` | (Web 先行公開)光るパッドをアクセントで塗る(`ECHO_PADS_RULES.md` §11)。パッドは形と位置が主で色は補助、間違えても警告音・赤い明滅を出さない(計画書の仕様)ので、赤の族を避けて寒色に置いた。光った状態は彩度ではなく明度の差で読ませる(ダークは C* 23.2 と静か、ダーク面に 5.04)。最接近は Number Match でライト 14.4 / ダーク 10.3(余裕 1.127 — 選定の時点では 5 本の最弱。いまの最弱は Bounce Up の 1.024)、棚の上の Number Recall とは 81.8 / 55.8。白インク 5.32、紙 4.68、ダーク紙 6.03                                                                                                                                                                                                                                                                                                                                                                     |
| Road Weave(旧 Overtake) | 蘇芳                     | `#922643` | `#cd748a` | (Web 先行公開)2026-10-20 に、計画の 5 本を同時に選定(`docs/plans/2026-10-20-overtake-make-the-target-nested-tic-tac-toe-scopa-tangram.md` Phase 1、出荷済み 46 色 + PR #239 の 47〜51 の 5 色 + `--warn`、CIE76。床 12.5 / 9.1、5 本の相互 30 以上。**最弱余裕は 1.005 で、床の上にほぼ余裕が無い** — マージの直前に必ず測り直す)。交通の車とコーンをアクセント、自車をインク、ライバル 3 台を青(2026-10-22 から。ゲーム内容の色 — 下の例外)で描く(計画書 §13)。台数の多い交通だけでも Snake と同じく面が大きい — 中程度の彩度(C* 47.6、56 色中 20 番目)の深い紅。最接近は Unblock Puzzle でライト 12.8 / ダーク 10.1、棚の横の Snake の小豆色とは 24.4 / 22.9、5 列の幅で真上に来る Bubble Pop とは 17.9 / 13.3(5 本の棚の隣人で最小)。`--warn` とは 34.4 / 30.0。白インク 8.14、紙 7.15、ダーク紙 5.53                                                       |
| Make the Target    | 紺桔梗                   | `#393f93` | `#8785c1` | (Web 先行公開)2026-10-29 から目標の地にも淡い面 `--accent-soft` を敷く(押せない目標を札と地でも分けるため)ので、アクセントを着るのは目標の枠と地・選択中のタイル(とクロム)だけ(`MAKE_THE_TARGET_RULES.md` §12)。最接近は Sky Fighter でライト 12.8 / Bridges でダーク 9.2(余裕 1.015)。同じパズルの棚の Mahjong Solitaire とは 12.8 / 9.4 だが、どの幅でも上下・左右には来ない。棚の上は 2 列で Unblock Puzzle 70.3 / 50.2、5 列で Number Match 25.3 / 13.8、3・5 列で左に来る Peg Solitaire とは 30.6 / 21.1。白インク 9.11、紙 8.00、ダーク紙 5.27                                                                                                                                                                                                                                                                                                           |
| Nested Tic-Tac-Toe | 海老茶                   | `#633b36` | `#c3a59d` | (Web 先行公開)自分の印と「打てる小盤」の淡い表示をアクセント、相手の印をインクで描く(`NESTED_TIC_TAC_TOE_RULES.md` §10。Connect Four / Checkers の「自分 = アクセント」の側。Reversi / Gomoku は石が物理色)。5 本で最も深く彩度の低い値(C* 20.0 / ダーク 12.7、56 色中 53 / 55 番目)で、インクとはライト 27.8 / ダーク 23.8 離れる。最接近は Checkers でライト 12.6(同じボードの棚だが、どの幅でも上下・左右には来ない)/ Snake でダーク 11.3、棚の上の Dominoes とは 23.1 / 73.2、3 列で Mancala 29.8 / 27.6。白インク 9.50、紙 8.35、ダーク紙 7.86                                                                                                                                                                                                                                                                                                            |
| Scopa              | 紅紫                     | `#b53192` | `#da71c0` | (Web 先行公開)取れる札の強調とクロムだけに置くので面積が 5 本で最も小さい — 最も彩度の高い値(C* 66.1、56 色中 4 番目。Chess と同じ考え方)。カードの赤ともフェルトとも色相で分かれる見込み。最接近は Ludo でライト 12.6 / ダーク 9.3(Bounce Up も 9.3)、棚の横の Gin Rummy の菫とは 25.8 / 25.9、上の Hearts とは 55.6 / 56.4。白インク 5.50、紙 4.83、ダーク紙 6.08、ダーク面 5.08(テーマの面の値)。カード面とフェルトの上は Phase 4 の統合で WCAG の相対輝度の算術で測った(コマンドと表は `SCOPA_RULES.md` §11.2): ライトのカード面 `#fffdf8` 5.41・フェルト `#b88a72` **1.81**、ダークのカード面 `#e6e2d9` **2.29**・フェルト `#2c1f1b` 5.39。太字の 2 組は図形の目安 3:1 を下回り、**未決**(意味は形が運ぶ — リングと角の切り欠きの両方で示す。扱いは `SCOPA_RULES.md` 付記の表で確認待ち)                                                                  |
| Tangram            | 松葉色                   | `#426a25` | `#a7cd7e` | (Web 先行公開)2026-10-29 から駒・盤・トレイは木を着る(ゲーム内容の色 — 下の例外、`TANGRAM_RULES.md` §10)ので、アクセントはクロム(ボタン・文字)と完成の縁と盤の枠のにじみだけ。選んだ値と距離は面積に依らないので変えていない — 中程度の彩度(C* 43.1 / ダーク 43.9)。最接近は Binary Balance でライト 12.6(5 本の最弱余裕 1.005)/ Bunny Hop でダーク 10.5、棚の上の Peg Solitaire とは 84.0 / 82.3、横の Make the Target とは 96.2 / 80.4。白インク 6.33、紙 5.56、ダーク紙 9.99                                                                                                                                                                                                                                                                                                                                                                                |

**盤面が自前の色階調を持つ場合の例外。** Minesweeper の数字スケール、Water Sort の
9 色、Memory Match の 15 色記号、そして **2048 の値ごとのタイル色**は、クロムではなく
**ゲーム内容**であり、1 タイトル 1 アクセントの制約の外にある。2048 の場合、最初の実装は
アクセントの濃淡だけでランプを作り、その結果 **2 と 4 が空きマスと見分けられなかった** —
プレイ時間の大半を占める値が読めないのは、識別色を守った代償として大きすぎる。現在は
石 → ジェイド → ティール → 青 → 藍 → 菫 → プラム → ローズ → 金(2048)と色相を歩き、
各段で色相と明度の両方を動かして色覚特性やグレースケールでも順序が残るようにしてある。
**他社の配色を借りてよいという例外ではない**(§本家との差異): 彩度はシリーズの紙の上で
成立する範囲に収める。

同じ扱いの色は、ほかに **Ludo の 4 席の赤・緑・黄・青**(`ludo.css` の `--ld-seat-*` — 表の Ludo の行)と、
**Overtake のライバルの青**(2026-10-22、製品オーナーの判断)がある。ライバルの青は `ui/overtake.css` の
`--ot-rival`(ライト `#2453a8` / ダーク `#5b9cf0`)で、数字 1〜3 の `--ot-rival-ink` は両テーマとも
`var(--surface)`(比 7.18 / 5.34)。アクセントとの比は 1.12 / 1.15 で明るさでは分かれず、色相(ΔE 67.2 / 61.5)と
数字の有無で分かれる。タイトルのアクセントの距離の測定には入れない(最も近いタイトルの青はライトの Hearts
`#2763c4` の ΔE 8.8 とダークの Dots and Boxes `#6f84da` の 13.2。青は Overtake の盤の中にだけ出て、ほかの
タイトルのアクセントと同じ画面に並ばないので床は求めない)。値・コマンド・選んだ条件は `OVERTAKE_RULES.md` §11
「ライバルの青」。2026-10-29 に足した路外の `--ot-verge` は色の値ではなく `var(--line)`(ライト)/ `var(--paper)`(ダーク)を指す別名で、この例外には数えない(`OVERTAKE_RULES.md` §11「厚みと路外」)。

47〜51 では次の 2 本がゲーム内容の色を持つ(2026-10-22。値は各ルール文書の表と同じで、どちらも `ui/<id>.css` の
冒頭のライト / ダークの 2 つのブロックだけに書き、それ以外に色のリテラルが無いことと 3:1 を各ゲームの
`ui/contrast.test.ts` が確かめる。タイトルのアクセントの距離の測定には入れない):

| ゲーム   | トークン                                 | ライト                                                      | ダーク                                                      | 役目                                                                                                                                                                                                                                                                                                                                                                           |
| -------- | ---------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Gem Swap | `--gs-gem-0`〜`--gs-gem-5`               | `#2c64c8` `#1f8a55` `#b07d12` `#7a4fc0` `#d9682a` `#1d8fa2` | `#6f9cf0` `#4fc489` `#efc04e` `#a985ec` `#f0904f` `#56cde0` | 6 種の宝石(六角・八角・しずく・舟形・盾・ハート)。形が主で色は補助。アクセントの臙脂の色相族と赤・ばら色を避けた(`GEM_SWAP_RULES.md` §10)。2026-10-29: 同じ 2 ブロックに光の別名 `--gs-glint` / `--gs-shade`(色の値を持たず、ライトは `--surface` / `--ink`、ダークは `--ink` / `--paper` を指す — ダークで光が逆向きだったのを直す)と強さの数 4 本を置く。16 進は 12 個のまま |
| Chess    | `--ch-square-light` / `--ch-square-dark` | `#eadfc8` / `#a8865f`                                       | `#c9bda4` / `#8a6c4b`                                       | 明るいマス / 暗いマス(マスどうしは 3:1 を約束しない — 盤の慣例。ダークはマスだけを 1 段暗くする)                                                                                                                                                                                                                                                                               |
| Chess    | `--ch-piece-light` / `--ch-piece-dark`   | `#fbf7ee` / `#2a241e`                                       | `#fbf7ee` / `#2a241e`                                       | 白の駒 / 黒の駒の内側。もう一方の色を縁にする(`--ch-piece-*-edge`)。駒は物理色で、テーマで入れ替えない                                                                                                                                                                                                                                                                         |
| Chess    | `--ch-halo`                              | `#fffdf8`                                                   | `#17191d`                                                   | アクセントの印とインクのフォーカスの輪の周りの輪(2 色の組のどちらかがマスに 3:1 以上 — `CHESS_RULES.md` §9)                                                                                                                                                                                                                                                                    |

Gem Swap の 6 色の色相族(青・緑・黄・紫・橙・シアン)は Bubble Pop の泡と同じになる — 分けるのは形と値と棚で、
色そのものではない(`GEM_SWAP_RULES.md` §10・§12)。

**2026-10-29 の見た目の改訂(製品オーナーの判断)**で、材(木)と顔料の色をゲーム内容として持つ本が 4 本増え(Unblock Puzzle /
Tangram / Block Puzzle / Peg Solitaire)、以前から盤面の色を規則の中に直接書いていた 6 本(Light Grid・Color Flood・
Three Peaks・Knight's Tour・Hanoi Towers・Maze Escape)も同じ 2 ブロックの形に揃えて、この表に載せた。
いずれも `ui/<id>.css` の冒頭のライト / ダークの 2 つのブロックだけに書き、それ以外に色のリテラルが無いことと 3:1 を
各ゲームの `ui/contrast.test.ts` が確かめる。木の板の値は Hanoi Towers の盆(`#f2e8d7`〜`#e9ddc8`、縁 `#c2af91`、
ダーク `#39332c`〜`#302a24`、縁 `#695943`)を書き写したもので、ゲーム間の import はしない。アクセントの距離の測定には
入れず、印(選択・固定・フォーカス・Hint・ターゲット)はそれぞれのルール文書どおり共有のトークンのまま:

| ゲーム         | トークン                                                                                                                                                                                                                        | ライト                                                                                                                                                                              | ダーク                                                                                                 | 役目                                                                                                                                                                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Unblock Puzzle | `--ub-tray` / `--ub-tray-edge` / `--ub-floor` / `--ub-wood` / `--ub-wood-press` / `--ub-edge`(+ 半透明の `--ub-hi` / `--ub-lo` / `--ub-grain`)                                                                                  | `#f2e8d7` / `#8c6c49` / `#e0ceac` / `#f6e8c8` / `#ead7ae` / `#7a5a38`                                                                                                               | `#3a2e24` / `#8a6c4b` / `#241b14` / `#46362a` / `#392b1f` / `#a98a63`                                  | 木のトレイ・外縁・凹んだマス、木のブロックの面・押下面・縁と溝。ターゲットだけがアクセント(紅)の塗った 1 台。ダークは胡桃に明るい縁(`UNBLOCK_PUZZLE_RULES.md` §14「色」)                                                                                           |
| Tangram        | `--tn-plank-*` / `--tn-grain-*` / `--tn-hollow` / `--tn-groove` / `--tn-wood-a` / `--tn-wood-b` / `--tn-edge` / `--tn-wood-grain`(14 個)                                                                                        | 板 `#f2e8d7`→`#e9ddc8` 縁 `#c2af91`、溝 `#6e4f2c`、駒 `#765535` / `#86643f`、切り口 `#3a2615`                                                                                       | 板 `#39332c`→`#302a24` 縁 `#695943`、溝 `#c2a77d`、駒 `#b8925e` / `#cbaa7c`、切り口 `#2a1b0e`          | 盤とトレイは Hanoi の板、影絵は板に重ねた膜、駒は一つの木の 2 枚の板(ライトは胡桃、ダークは蜂蜜 — 今のアクセントの明暗の位置を引き継ぐ)。7 色は使わない(`TANGRAM_RULES.md` §10)                                                                                    |
| Block Puzzle   | `--bp-tone-2`〜`--bp-tone-5`(tone 1 は `var(--accent)`)                                                                                                                                                                         | 藍 `#35558a`・青磁 `#25797c`・黄土 `#8f6f2c`・弁柄 `#a05a4e`                                                                                                                        | `#7896cf`・`#5aaeb0`・`#bd9b55`・`#c3847a`                                                             | カタログの 4 つの族(大きい角 / 棒 / 小さい角 / 四角)に 1 色ずつ。置いた後も残る。持っているピース・選択・図・ホームの絵はアクセント(`BLOCK_PUZZLE_RULES.md` §12)                                                                                                   |
| Peg Solitaire  | `--pg-plate-face` / `--pg-plate-edge` / `--pg-hole-floor` / `--pg-rim`(+ alpha だけの影と光 6 つ)                                                                                                                               | `#e4ceaa` / `#a88a5c` / `#b9985f` / `#8c6c49`                                                                                                                                       | `#4a3d2c` / `#6e5a3e` / `#2f2619` / `#b89d77`                                                          | 木の板の面と縁、彫った穴の床、穴の縁と目標の輪。コマは葡萄色のアクセントのまま(`PEG_SOLITAIRE_RULES.md` §13)                                                                                                                                                       |
| Light Grid     | `--lg-*`(トレイ・ソケット・点灯・消灯・ラベル・ヒント・フォーカスの 15 個 + alpha だけの艶・影・光 9 つ。艶 `--lg-gloss` は `var(--surface)` / `var(--ink)` の別名)                                                             | トレイ `#1c282e`→`#22323a` 縁 `#647279`、点灯面 `#f0dfa6` 縁 `#f8edcd` 記号 `#544b30`、消灯面 `#2c3c43` 縁 `#6a7f88` 記号 `#a6b6bc`、ラベル `#c0cacc`、ヒント `#86344d` / `#ffffff` | トレイ同じ・縁 `#76868d`、点灯面 `#e4d29a` 縁 `#f0e6c7`、消灯・ラベル・ヒントは同じ                    | 暗い石盤のトレイに並ぶランプのレンズ。点灯は太陽、消灯はリングで色だけに頼らない。ダークの点灯面は 1 段暗い。「flat / no gradients, bevels」(2026-10-23)を覆した(`LIGHT_GRID_RULES.md`「Lamp lenses, tray and transitions」)                                       |
| Color Flood    | `--cf-0`〜`--cf-5`(タイル)/ `--cf-0-ink`〜`--cf-5-ink`(記号・輪郭)+ 質感の `--cf-seam` / `--cf-light` / `--cf-shade` / `--cf-drop`                                                                                              | `#ad394e` `#2564a5` `#edc446` `#327758` `#7954a5` `#d87d30`                                                                                                                         | `#c14a60` `#3b74b4` `#d1a838` `#3a8260` `#8a65b4` `#cc762f`                                            | 6 種のタイル(丸・菱・三角・四角・星・十字の記号でも区別する)。ダークは専用の値で対 `--surface` 3.11〜6.70、字色 4.56 以上。ライトの黄(1.64)と橙(2.996)だけ 3:1 に届かず、領域の輪郭(字色)と記号が縁を担う(`COLOR_FLOOD_RULES.md`「Visual follow-up (2026-10-29)」) |
| Three Peaks    | `--tp-face` / `--tp-ink` / `--tp-face-line` / `--tp-red`(+ rgba の影・ランプ・光沢 7 つ)                                                                                                                                        | `#fffdf8` / `#232a33` / `#ddd7ca` / `#9f2634`                                                                                                                                       | `#eae6dd` / `#1d232b` / `#bfb9ac` / `#9f2634`                                                          | 札の紙・字・縁・赤スート。**ダークでも札は紙**(旧ダークの面 `#212730`・赤 `#ef9ba1` は札が卓より暗く 1.26:1 だった)。取れる札のアクセントの縁 `#b07373` が紙に 3.04。赤は両テーマ同じ値(紙の上 7.38 / 6.02)(`THREE_PEAKS_RULES.md` §6)                             |
| Knight's Tour  | `--kt-square-light` / `--kt-square-dark` / `--kt-board-ink` / `--kt-piece` / `--kt-piece-edge`(+ alpha だけの `--kt-lit` / `--kt-shade` / `--kt-contact`、`--kt-number-lip`)                                                    | マス `#e4dfd3` / `#c5c0b1`、印 `#36433b`、駒 `#fbf7ee` / `#2a241e`                                                                                                                  | マス `#677368` / `#46564d`、印 `#f8f7ee`、駒は同じ                                                     | 市松と印のインク、駒の塗りと縁(物理色、テーマで入れ替えない)。数字・ドットの刻印の唇と影、ナイトの接地影は装飾(`KNIGHT_TOUR_RULES.md`「Visual refinement (2026-10-29)」)                                                                                           |
| Hanoi Towers   | `--hn-tray-top` / `--hn-tray-bottom` / `--hn-tray-edge` / `--hn-tray-face` / `--hn-grain` / `--hn-peg*` / `--hn-base*` / `--hn-disk-0`〜`4` / `--hn-disk-edge` / `--hn-disk-ink` / `--hn-cast*` / `--hn-peg-ink` / `--hn-valid` | トレー `#f2e8d7`→`#e9ddc8` 縁 `#c2af91` 前面 `#c8b490`、ペグ `#7d5f3f`、台座 `#b49368` / `#7a5d3d`、円盤 `#f0dfbf`〜`#cbaa7c` 輪郭 `#71573c` 数字 `#3f3021`、影 `#6b4d30`           | トレー `#39332c`→`#302a24` 縁 `#695943` 前面 `#241f1a`、ペグ `#b89d77`、円盤と輪郭は同じ、影 `#000000` | 木のトレー(2 層の木目 α ≤ 0.05)、丸棒のペグ、台座、円盤 5 枚(幅と数字が主で色は補助。物理色でテーマで変えない)、落ちる影(ダークは黒)。木の 3 本(Tangram・Unblock)の基準(`HANOI_TOWERS_RULES.md`「Visual presentation」)                                            |
| Maze Escape    | `--me-floor` / `--me-rim` / `--me-rim-lift` / `--me-wall-top` / `--me-wall-side` / `--me-start` / `--me-trail`(+ alpha の `--me-cast` / `--me-tray-shade` / `--me-drop`、別名の `--me-gloss`)                                   | 床 `#faf5e9`、枠 `#b7a486` / `#d7c7ad`、壁 `#706249` / `#4a3f2b`、開始と軌跡 `#8e7f64`                                                                                              | 床 `#302d26`、枠 `#786b53` / `#4c4232`、壁 `#c8bba1` / `#8f836c`、開始 `#8e7f64` 軌跡 `#84775e`        | 暖色の紙の床と枠、上面と側面を持つ壁(上面は床に 5.46 / 7.25)、開始リングと軌跡(床に 3.1〜3.6)。駒の光沢は `--surface` / `--ink` の別名(`MAZE_ESCAPE_RULES.md`「Visual presentation」)                                                                              |

- **1 タイトルにつき変わるのは 1 色だけで、下地は固定。** 実装はシェルが
  ゲームのマウント時にルート要素へ `data-game="<id>"` を付け、CSS が
  アクセントトークンだけを差し替える(下地トークンは触らない。
  [ARCHITECTURE.md](ARCHITECTURE.md) の「タイトルごとのアクセント色」)。
- 新タイトルを追加するときは `titleAccents` に1エントリ足すだけにする。
  **存在しないゲームのアクセントを先回りして定義しない。** エントリを持つのは
  収録済みのタイトルだけで、追加はそのゲームを収録するリリースと同じものに乗せる。
  Spider Solitaire と FreeCell の 2 色だけは**同時に選んだ** — 2 本は同じリリースで
  収録され、しかも隣り合うタイルになるため、互いの距離を測らずに片方だけ決めると
  もう片方の選択肢を先に潰してしまうからである。

### No. 57〜61 のアクセント (2026-10-23)

既存56色と警告色をCIELABで比較し、白インク・紙とのコントラストも測定した。
初期候補はHSLの既存範囲で絞り、彩度の強すぎる候補を避けるためC*をライト65・
ダーク55以下に制限。5本相互は両テーマでΔE24以上。色だけでゲームを識別させず、
題名と別々の記号を併記する。実機のフォントと表示は未確認。

| タイトル      | ライト    | ダーク    |
| ------------- | --------- | --------- |
| Light Grid    | `#784f5f` | `#bd659a` |
| Color Flood   | `#184e72` | `#77a4ac` |
| Three Peaks   | `#7a321a` | `#b07373` |
| Nim           | `#36533f` | `#aacbab` |
| Knight’s Tour | `#452b5e` | `#a69dc3` |

最接近色とのΔE(ライト / ダーク)は、Light Grid 15.37 / 11.53、Color Flood
12.61 / 9.34、Three Peaks 16.13 / 12.73、Nim 14.84 / 12.21、Knight’s Tour
14.94 / 11.91。既存の追加時の床12.5 / 9.1を超える。紙とのコントラストは
同順で5.99 / 4.70、7.78 / 6.58、8.03 / 4.74、7.48 / 10.13、10.48 / 7.04。
全て4.5:1以上。ライトの白インクも全て4.5:1以上。WCAG相対輝度とCIE76で計算。

Light Gridはクロムの低彩度のローズ(点灯面の黄は盤面色)、Color Floodは盤面の6色と分けるクロムの青、
Three Peaksはカードの赤黒から離した深い錆色、Nimは石の面に使う落ち着いた緑、
Knight’s Tourは経路と駒を示す深い紫。既存色は変更しない。

### アクセントを選ぶ手順

色相の空きは 13 タイトルの時点で既にほぼ埋まっており、「空いていそうな色相」を目で選ぶ
方法はもう通らない(Spider / FreeCell の選定では、当初案の**スチールシアンがこの方法で
失格になった** — シアン〜青の帯 135°〜225° はどの値を採っても既存色に近づきすぎる)。
新しいアクセントは次の順で決める。

1. 候補を機械的に絞る: 白文字 4.5:1 以上・紙に対して 3:1 以上・シリーズの彩度と明度の
   範囲内。**範囲は実測した収録済みの幅であって、固定の規則ではない** — 21 タイトル
   時点でライトは彩度 21〜67%・明度 27〜51%、ダークは彩度 24〜59%・明度 57〜74% に
   広がっている(この文書は長らく「彩度 20〜50%、明度 28〜48%」と書いていたが、
   Schulte Table の 67% / Quick Math の 66% / Number Recall の 57% が既にその外にある。
   狭い数字を書いたままにすると、実際には通っている候補を機械的に落としてしまう)。
2. 既存全色との**知覚距離(CIELAB ΔE)**を測る。色相角だけでは彩度と明度の差を
   見落とす。**基準は既存で最も近いペア** — ライトは ΔE 10.9 が 2 組
   (`#6d5192` × `#5d5aa8`、`#2f6f62` × `#18787b`)、ダークは `#a893cf` × `#9d9be0`
   の ΔE 7.9。ここより近い色は、コレクションで最も紛らわしい 2 枚を作ることになるので
   採らない。
3. コレクションホームでの**隣接**を見る。2 列グリッドなので、上下と左右のタイルとの
   距離が全体の平均より効く。
4. そのゲームの盤面がアクセントをどこに出すかを見る(カードの裏面・タイル・敵など)。
5. **並行しているブランチを疑う。**選定は、選んだ時点のパレットに対してしか正しくない。
   FreeCell の菫は Reversi が同じ枠を取ってマージされたことで失格になった(ライト
   ΔE 10.6・ダーク 2.3)。**Number Recall の緑も #46 のマージで同じ失格をした**
   (Spider Solitaire に対してダーク ΔE 6.2)。マージの直前にもう一度測り直すこと。
   Checkers と Gomoku は脳トレ 3 本がマージされた後の 20 色に対して測っている。

**20 タイトルを超えると、色相ではなく明度と彩度で離すことになる。**Checkers の選定では
色相を 3° 刻みで一周させたが、**どの帯にも 30° 以内に既存タイトルがいた** — 空いている
色相はもう存在しない。実際に効いたのは「暖色帯で最も暗く彩度の低い値を採る」という
明度方向の判断で、色相の隣人(Brick Breaker と 10°)とはライト ΔE 28.4 離れている。
Gomoku も同じで、マゼンタ帯の 3 タイトルとは色相ではなく彩度と深さで離れている。

### コントラスト

本文サイズの文字は背景に対して 4.5:1 以上、アクセント面は 3:1 以上を満たすこと

**この基準は `--paper`(ページ地)に対しても測る。** 先行して出た 4 色
(Bunny Hop 4.10 / Solitaire 4.33 / 2048 4.41 / Brick Breaker 4.42)は紙の上では
4.5:1 に届いておらず、`--surface`(カード地)の上でのみ満たしている。これらの
タイトルはアクセント文字をほぼカードの上にしか置かないため実害は出ていないが、
**基準を下回っていることは事実なので、満たしているように書かない。**
脳トレドリル 3 本は大きなアクセント数字を紙の上に直接置く(「次に押す数字」「入力欄」)
ため、3 本とも紙の上で 4.5:1 を満たす値に詰めてある(4.58 / 4.60 / 5.76)。
(ライト/ダーク両方)。配色を変えたら実測して確認する。

## アイコン

- インストールするアプリは**コレクション 1 つだけ**なので、アプリアイコンも
  コレクションのものを 1 つ作る。ゲーム別アプリや別々の画像アセットは作らない。
- 現在のアイコンは**シリーズの文字色の上に置いた 4 枚のタイル**(1 枚だけ沈めてある)。
  特定のゲームの絵ではないので、タイトルが増えても古びない。文字を入れないため
  ランチャーサイズでも潰れない。
- アプリ内でのゲームの識別は、コレクションホームの**小さな盤面イラスト + そのタイトルの
  アクセント色 + 題名**が担う(2026-10-23、製品オーナーの UI 改善依頼)。SVG は
  オリジナルの静止画で、共通の紙・インクとタイトルの 1 色を用いる。小さい行や
  Action Sheet にも同じ絵を使い、読み上げでは題名だけで識別する。
- Android で本人が作る**ゲームへのホーム画面ショートカットも、この同じイラストを使う**
  (2026-10-23、製品オーナーの依頼)。共有 SVG を必要な時だけ端末内で PNG に描画し、
  固定のライト配色と、ランチャーの丸・角丸マスクで図が欠けない余白を用いる。
  ゲーム別の画像ファイル・通信・永続画像キャッシュは増やさない。全ゲームの開始画面も
  同じ SVG を使い、一覧・開始画面・ショートカットで絵を揃える(2026-10-24)。
  アプリ自身の四枚タイルのアイコンは共通のまま。
- 結果の共有画像は、対応ゲームの可視の実盤面、または内容が伝わる紹介用の絵を使う
  (2026-11-07)。旧来の記号アイコンを別に描かない。固定のライト配色・紙の下地で、
  題名、今回の記録、盤面またはイラスト、短いお誘いの順に読める 1200×900 の画像にする。
  「今回の盤面」と「ゲームのイメージ」を各言語で表示し、例の絵を本人の盤面と誤認させない。
  Crown Grid / River Cargo / Sudoku / Number Path の紹介用の絵は、棚の小さなアイコンから
  盤面や遊びの場面が分かる共有専用 SVG へ置き換える。他のゲームの既存イラストも維持する。
  棚・開始画面・ショートカットの絵は変えない。勝っていない結果にはクリア表示を付けない。
- 小さく表示しても認識可能であること。長い文字を入れない。
- 既存ゲームのアイコン・色・盤面を模倣しない。
- ソースは `apps/simple-games/assets/*.svg`。色を変えたら Android リソースを再生成する。
  生成ツールは依存に持たず、`apps/simple-games` で必要なときだけ呼ぶ:

  ```sh
  pnpm dlx --allow-build=sharp @capacitor/assets@3.0.5 generate --android
  ```

  常設の依存にしないのは、このツールが古い `sharp` / `tar` / `minimatch` を引き込み、
  出荷物に一切入らないのに脆弱性警告だけを増やすため。`--allow-build=sharp` は
  pnpm 10 が既定で止めるビルドスクリプトを、このツールに限って許可する指定。

- 名称・アイコン・ストア掲載素材を**出所表示として**使う許諾は Apache-2.0 に
  含まれない(§6)。ファイル自体はツリー内の他のファイルと同じく Apache-2.0 だが、
  それを使って PixApps 公式を名乗ることは別の話である。境界の説明と、fork 側が
  差し替えるべき素材の一覧は [TRADEMARKS.md](../TRADEMARKS.md)。

## No. 62〜66 のアクセント (2026-10-23)

既存61色と警告色をCIE76で比較。新作同士は両テーマでΔE24以上、
既存色との最小距離はライト12.5・ダーク9.1以上。紙との文字コントラストは全て4.5:1以上。
低彩度と明度で距離を取り、題名と記号も併用する。既存色は変更しない。

| Title          | Light     | Dark      | nearest ΔE (light/dark) | paper contrast (light/dark) |
| -------------- | --------- | --------- | ----------------------- | --------------------------- |
| Formation Fire(旧 Invaders) | `#283b3f` | `#4ea7d0` | 17.6 / 11.39            | 10.41 / 6.64                |
| Falling Blocks | `#5b4a12` | `#dbdb99` | 14.74 / 12.92           | 7.65 / 12.49                |
| Paddle Rally   | `#552613` | `#c87255` | 14.63 / 11.44           | 11.13 / 5.13                |
| Hanoi Towers   | `#4f1940` | `#cbaac9` | 12.91 / 10.07           | 12.05 / 8.67                |
| Maze Escape    | `#2a4620` | `#8bbd64` | 13.08 / 9.92            | 9.33 / 8.18                 |

## No. 67 のアクセント (2026-11-02)

既存 66 色と警告色を CIE76 で比較し、「アクセントを選ぶ手順」の範囲(彩度・明度)と紙とのコントラスト
4.5:1 以上を満たす候補を色相 3° 刻みで機械的に列挙した。最も離れる候補は鮮やかな青(ライト ΔE 37)と
緑(ダーク ΔE 27)だが、シリーズの質感から外れるので採らず、バックギャモンの盤らしい暖色帯
(色相 0〜40°)の中で最も離れる値を採った。既存色は変更しない。

| Title      | Light     | Dark      | nearest ΔE (light/dark) | paper contrast (light/dark) |
| ---------- | --------- | --------- | ----------------------- | --------------------------- |
| Backgammon | `#81675a` | `#d28f4b` | 15.3 / 15.5             | 4.58 / 6.64                 |

最も近い既存色はライトが Checkers `#5a4632`、ダークが Pipe Link `#dba775`。算術の値であり、
ホームのタイルの隣接とダークテーマの実機は未確認。

## No. 68〜70 のアクセント (2026-11-03)

既存67色と警告色に対しCIE76で比較。紙上4.5:1以上、ライトの白文字4.5:1以上。
色に加えて固有の盤面SVGと題名で識別する。実機では未確認。

| Title | Theme | Color | nearest ΔE | paper contrast |
|---|---|---|---|---|
| ridge-cannons | light | #821c1c | 13.18 | 8.65 |
| fleet-search | light | #564875 | 12.83 | 7.15 |
| frost-route | light | #425e2c | 11.24 | 6.43 |
| ridge-cannons | dark | #d5d56c | 15.28 | 11.6 |
| fleet-search | dark | #96d2de | 11.66 | 10.75 |
| frost-route | dark | #54cfb6 | 13.61 | 9.39 |

## No. 71〜73 のアクセント (2026-11-03)

既存70色と新作の残り2色、警告色とのCIE76最小距離。紙はライト `#f3f0e9` / ダーク `#14171c`。
色だけでなく盤面SVGとタイトルで区別する。クロム以外ではChain Territoryの青い丸とコーラル系の菱形、Marble Weaveの玉7色と記号、River Cargoの動物と荷物の素材色を持つ。

| Title | Theme | Color | nearest ΔE | paper contrast |
| --- | --- | --- | --- | --- |
| chainTerritory | light | `#6a6325` | 11.26 | 5.39 |
| chainTerritory | dark | `#cdc9ad` | 13.53 | 10.74 |
| marbleWeave | light | `#5b31af` | 15.37 | 7.37 |
| marbleWeave | dark | `#d15c9e` | 11.10 | 4.91 |
| riverCargo | light | `#5c6460` | 16.43 | 5.35 |
| riverCargo | dark | `#5cd15c` | 21.74 | 9.18 |

River Cargo の `--rg-*` は塗りのあるオリジナルSVGの毛・葉・木材・顔を描く色。
オーナーの指摘で単色線画から丸い輪郭と大きな目のキャラクターへ改訂。両テーマで素材の意味を維持する。
ブラウザーの狭い画面で確認。Android/iOSの実機では未確認。

## No. 74–76: classic cards (2026-11-03)

色は既存73色に対してCIELAB CIE76で選定。3本相互も含めて逐次最短距離を測定。

| Game | Light | Dark | Minimum ΔE light / dark | Text contrast light / dark |
| --- | --- | --- | --- | --- |
| Daifugo | `#2525d0` | `#dcb038` | 26.49 / 24.30 | 9.32 / 8.82 |
| Sevens | `#a225d0` | `#d1dc38` | 26.30 / 23.69 | 5.66 / 11.98 |
| Old Maid | `#a94c1e` | `#38dc38` | 16.81 / 22.15 | 5.62 / 9.80 |

盤面のフェルト、白い札、赤黒のスートはカードの物理色。色以外に題名と異なるSVGを併記。
2026-11-04: 3本の札の裏面も物理色として固定する。大富豪は紺 `#434c8d`、七並べは紫 `#6b437e`、
ババ抜きは茶 `#7a4632`、線は紙色 `#fffdf7`。テーマ変更で札の裏が蛍光色に変わらないようにし、
手番・選択・主要操作は引き続きタイトルのアクセントを使う。数字札はスートの数、絵札は数字と王冠で示す。

## No. 83〜87 のアクセントと操作の目印（2026-12-31）

ゲームごとの明暗色は `ui/styles.css` の既存の値を使う。近隣対戦とクラブの対人戦も
同じ盤と操作部品を使う。色に加えて位置、形、文字で状態を伝える。

| タイトル | ライト | ダーク | 操作の目印 |
| --- | --- | --- | --- |
| Mini Golf | `#146448` | `#84deba` | 白球の回転、強さの目盛りと数値、相手の静止位置 |
| Shisen-Sho | `#21647a` | `#91d8ed` | 選んだ牌の拡大、経路と曲がり角 |
| Go 9×9 | `#385788` | `#a5cbff` | 仮置き、アタリの印、連の呼吸点 |
| Shogi | `#805023` | `#f5c78d` | 駒の向き、着手点、移動先と駒ごとの動きの図 |
| Hanafuda Koi-Koi | `#94374a` | `#ffb0bb` | 月と絵柄、役名と配点。取り札の絵は内訳で示す |
