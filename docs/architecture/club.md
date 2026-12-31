# Club House — クライアント側の契約

2026-12-19 の変更。Managed の無料枠はオーナー込み10名・1クラブ。30日・12か月のパスと期限後の猶予は [managed-clubs.md](managed-clubs.md) §9 を優先する。

**2026-12-02: バナー非表示の購入者は、既存購入者も全クラブ共通の日次最低回数を5回とする。**
通常は3回。回数追加用のリワード広告は購入の非表示対象外。以下の初期3回・同条件という
旧記述よりこの判断を優先し、詳細は[オンライン対戦](club-online-play.md) §3を正とする。

**2026-12-01: Club Houseをオンラインの起点にする実装を承認。** 記録に加え、会員同士の
直接対戦とクラブ別の対人レートを「記録 / 対戦 / 対戦順位」で扱う。回数は全クラブ共通、
日付変更で `max(残高, 3)`、本人が選んだ広告のSSV確認で5回追加。無料5名Trialを含め同条件。
トップとクラブ内に残高・追加ボタンを置き、募集はアプリ前景内の別ソロ/CPU画面でも続けられる。
正典は [club-online-play.md](club-online-play.md)。以下の過去の「結果だけ」「通算指標なし」
「対人戦なし」は記録・Challengeの境界として残し、新オンライン仕様には新正典を優先する。
**実装中であり、今回の公開・配布・実機検証を完了した記録ではない。**

**2026-10-23: Managed Club House の追加。** オーナー向けホスティング契約、Basic 50 名 × 3 クラブ、
公開範囲・参加承認・対象ゲーム、オーナー記録帳・アルバムの現在の契約は
[managed-clubs.md](managed-clubs.md) に定める。本文の「1 デプロイ = 1 クラブ」、Railway の
セットアップキー、origin だけの endpoint は従来の self-hosted 接続の契約として残る。
Managed は同じ per-club API を `/clubs/:id/api/v1/` に持ち、契約キーで複数クラブを作る。
新設定と承認の API は既存の Node / Workers にも共通実装する。
以下の旧仕様と公開範囲・承認・料金に関する説明が食い違う場合、この改定と上記の正典を優先する。
旧 `/public` の 5 分キャッシュは廃止し、公開範囲の変更を直後の応答に反映する。

**2026-11-14: Railway セルフホストの Host 導線は作らない(§14 判断 56)。** §8-1〜8-4(Host になる)と
§13-3(`Create your own Club`)は作らなかった設計の記録として、§14「外部確認」6〜9 は確かめなかった
項目として残す。§8-5(切断)は実装済みで、今の契約である。アプリで Club を作る入口は
Managed のオーナーの入口(UI の `Owner space`。managed-clubs.md §4「無料 Trial の開始」・§7)。
`PRIVATE_CLUBS_ENABLED` は `false` のまま。サーバの self-hosted API(§5)は変えない。

作成 2026-09-09、改題 2026-09-30。issue #161 の**設計**であり、
Epic #175 の段 2(原則の境界 #176 → **#161 の設計** → #164 の発見導線)に当たる。
境界の正本は [../PRODUCT_PRINCIPLES.md](../PRODUCT_PRINCIPLES.md)「Shared」で、この文書は
その境界の**内側で #161 と #164 をどう作るか**を固定する。索引と要約は
[../ARCHITECTURE.md](../ARCHITECTURE.md)。

**2026-09-30 の改定**: PixApps が運用する **Public Club House** を認め、同じ盤面での
成績の順位表を作ると決めた(`simple-games-club#1`、PRODUCT_PRINCIPLES「Club House」)。
**本文書は両デプロイの契約**である。§5 が共通部分で、Public はここに**足す**ことは
あっても**変えない**。Public 固有のもの(開かれた参加、デイリーの順位表、読み量、設定)は
**§15** に 2026-10-02 に追記した(段取りの PR C)。Cloudflare の構成と費用は
`simple-games-club` の docs/cloudflare.md に、LP への読み取り専用ビューは PR G で決める。
段取りは [../plans/2026-09-30-public-club-house.md](../plans/2026-09-30-public-club-house.md)。

**クライアント実装は 2026-10-02 の PR で入る**(`apps/simple-games/src/club/`。段取りは
[../plans/2026-10-02-club-client.md](../plans/2026-10-02-club-client.md) — 段取りの PR D と E)。
サーバは [yosuke1024/simple-games-club](https://github.com/yosuke1024/simple-games-club) にあり、
Node + SQLite と Cloudflare Workers + Durable Object の 2 実装が同じ契約テストを通す
(`simple-games-club#2`、2026-10-02)。
**2026-10-02 の改定(自動送信)**: 結果の送信を「結果画面のボタン」から「参加したあとは遊び終えた
結果が自動で送られる」へ改めた(製品オーナー確認、§14 判断 37〜41)。同意の場所は結果ごとの
ボタンから**参加の画面**(「参加の前に、参加中は結果が自動で送られると言う」)へ移る。§2-2・§4-2・
§6-3・§9・§10・§11・§12・§16・§18 はこの前提で書き換えた。
**2026-10-02 の改定(参加と削除)**: 参加(入る・切断する)と、自分の記録の削除を**別のもの**にし
(判断 42。削除は**記録 1 件ずつ**で、全部を一度に消すボタンは無い)、同じ端末で同じ Club に入り直すと**同じメンバー**に戻り、名前はいつでも変えられる(判断 43)。
招待リンクでの参加は v1.4.0 では**隠す**(判断 44)。§4-1・§5-3 / §5-4・§7・§8-5・§9・§10・§11・§14・§15-1・
§17-3 はこの前提で書き換えた。
**2026-10-10 の改定(結果ごとに 1 行)**: ランキングの表を「各メンバーの自己ベスト 1 行」から**結果ごとに
1 行**へ改め(判断 45)、Club の画面をゲーム単位の棚と「あなたの順位」の節にし(判断 46・47)、1〜3 位の印と
1 つ上との差を認め(判断 48)、通報の入口を行から名前のシートへ移した(判断 49)。§5-3 / §5-4・§9・§11・§14・
§16・§17-3・§18 はこの前提で書き換えた。段取りは
[../plans/2026-10-10-club-ranking-rows.md](../plans/2026-10-10-club-ranking-rows.md)。
**2026-10-22 の改定(メンバー一覧と Member 画面)**: メンバー一覧を Club の画面から別の画面へ移し(判断 52)、
50 人ずつ押して足す形にし(判断 53)、名前を押すと名前のシートの代わりに、その人が入っている表の一覧(Member 画面)を
開く(判断 54。同日に製品オーナーが確認)。§5-3・§9・§10・§14・§16-2・§17-2・§17-3 はこの前提で書き換えた。段取りは
[../plans/2026-10-22-club-member-view.md](../plans/2026-10-22-club-member-view.md)。
**2026-12-31 の内部テスト**。§6-1 に記録の契約 3 本を追加した。
対象は 52 本で、うち同じ日の同じ盤を比較するものは 29 本。配信前にサーバーを schema 9 に更新する。
対戦に対応する 4 本は [クラブの対人戦](club-online-play.md) に従う。

**2026-11-15 の改定(対応ゲーム 49 本)**: 契約を持つゲームを 35 本から 49 本へ、全員同じ盤面のデイリー
(`Today`)を 21 本から 27 本へ広げ、数字が出ても飽和する軸は入れないという物差しを足した(判断 57。同日に
製品オーナーが確認)。§2-2・§6-0・§6-1・§6-3・§6-4・§9・§11・§12・§14・§15-2・§16 はこの前提で書き足した。段取りは
[../plans/2026-11-14-club-coverage.md](../plans/2026-11-14-club-coverage.md)。
issue #161 / #164 の本文とコメントは提案・検討の記録であり、この文書と食い違う箇所は
この文書を正とする([../PROJECT_CONTEXT.md](../PROJECT_CONTEXT.md)「Authority」)。

## 0. この文書が決めること、決めないこと

決めること — Simple Games 側に置かれるすべて:

- Core(Shared を有効化していない状態)に現れる入口の**具体形**(§2)
- `src/club/` の置き場所・到達経路・チャンク・実行時ゲート(§3、§12)
- 端末側に保存する接続情報と未送信キュー(§4)
- サーバとの API 契約(§5)。サーバ実装は別リポジトリだが、**契約はこちらが持つ** —
  クライアントを出荷するのはこのリポジトリであり、サーバはこの契約に合わせて作る
- 挑戦(Challenge)と結果(Result)の型と、ゲームごとの契約・盤面の同一性(§6)
- 招待 URL の形と Web からの参加(§7)、Host になる導線(§8)、Club の画面(§9)
- 通信の条件と障害の境界(§10)、i18n(§11)、発見の導線(§13)

決めないこと:

- サーバの内部構造(SQLite のスキーマ、プロセス構成、ログ)。§5 の契約を満たす限り
  サーバ側の自由で、変更してもクライアントは変わらない
- ホスティング事業者の template の中身、実コスト、referral の条件(§14「外部確認」)
- v1 の後に足すもの(掲示板、投票、Club の書き出し。§9「後続」)

## 1. 用語

| 語               | 意味                                                                                                                                                                                                                                                                       |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Core**         | Shared を有効化していない状態のアプリと Web 版。PRODUCT_PRINCIPLES の全約束の主語                                                                                                                                                                                          |
| **Club House**   | 本人が明示的に参加したときだけ現れる任意の層。デプロイは 2 つ — **Public Club House**(PixApps が運用、誰でも参加)と **Private Club House**(利用者が建てる、招待制。2026-09-09 まで Private Game Club と呼んでいたもの)。実装側の語は `src/club/` のままで、`Shared` は旧称 |
| **サーバ**       | 利用者(または招待した知人)が建てた 1 台。**1 台 = 1 Club**(v1)。複数の Club に入る = 複数のサーバに接続する。API に Club の id を持たせるのはこの固定を将来ほどけるようにするためで、v1 のサーバは 1 つしか返さない                                                        |
| **Host / Owner** | サーバを建てた人。`role: 'owner'` の member。建てる・払う・消すのはこの人で、PixApps は関与しない。Owner の端末は複数持てる(Owner リンクで足す。§8-3)                                                                                                                      |
| **Member**       | 招待で参加した人。端末ごとに member token を持つ。同じ人が別の端末で入れば別の member(§4)                                                                                                                                                                                  |
| **Challenge**    | 「このゲームを、このモードで、この seed で」を Club に置いたもの。**終わった 1 局から作る**(§6)。締切は無い                                                                                                                                                                |
| **Result**       | 1 つの Challenge に対する member 1 人の結果。結果画面が表示した事実だけ(§6)。**1 人 1 回**                                                                                                                                                                                 |
| **Club 記録**    | そのゲーム・そのモードでの Club 内ベストとその持ち主。自己ベストと同じ意味の「記録」で、挑戦をまたいだ順位ではない(PRODUCT_PRINCIPLES「順位表」)                                                                                                                           |
| **接続**         | 端末が 1 つのサーバについて持つ endpoint + member token。`sg.club` の 1 要素(§4)                                                                                                                                                                                           |

## 2. Core に現れるもの — 入口 3 つの具体形

PRODUCT_PRINCIPLES「Core が Shared から受け取る変更は次の 3 つまで」を、画面と
コードの単位に落とす。**これ以外に Core の画面・文言・保存・通信は増えない。**

### 2-1. 設定 > Advanced の入口 1 つ(常に在る)

- 設定画面に **Advanced** の節を 1 つ足し(現状この節は無い。Backup & Restore の
  下、ローカルデータ削除の上)、行を 1 つ置く: `Club House`。副題は無し。
- 押すと `src/app/` が `club/` を動的 import し(§3)、Club の入口画面(§9「入口」)
  を開く。未参加なら参加案内、参加先が 1 件ならその Club の名前変更・切断の設定、
  複数なら Club を選んでからその設定を開く。
- Core が持つ文言はこの 2 キー(`advancedTitle` / `clubEntry`)だけ。
- 設定画面はコレクションホームからしか到達しないので、ゲームが起動中にこの行が
  描かれることはない(既存の `SettingsSection` と同じ性質)。

### 2-2. 接続済みの端末だけ — ホームの入口 1 つ + 結果画面の状態 1 行

**接続済み** = 起動時に `sg.club` の接続が 1 つ以上ある(§4)。判定は Core の
`src/app/` が保存の有無だけで行い、通信しない。

- **ホームの入口**: 「最近遊んだ」の下・カテゴリ節の上(`CollectionHomeScreen` の
  流れの中の 1 枚として、Web 版のアプリ案内カードと同じく「無ければ場所を取らない」
  形。あちらはヒーローの直後に置かれるので位置は重ならない —— 2026-09-11 の
  常設化で上へ移った。[WEB_VERSION.md](../WEB_VERSION.md)「アプリへの送客」)。
  内容は見出し `Club House` と、`sg.club` にキャッシュされた Club 名を
  「 · 」で連結した 1 行(`Suzuki Family · Pune Office`)。見出しの前に、文字と同じ色の
  線のアイコン(2 人の人)を置き、下の行は見出しの文字の位置にそろえる(判断 55)。
  **数字を出さない** — #161 の例にある「3 active challenges」は置かない。件数を出す
  にはホームを描くたびに通信する必要があり(PRODUCT_PRINCIPLES「通信は…本人の操作の
  直後にだけ」に反する)、出せたとしてもそれはバッジであり「まだ手に入れていないもの
  を見せて呼び戻す」仕掛けになる。押すと `club/` の Club 一覧(1 つなら直接その Club)。
- **結果画面の状態 1 行**(2026-10-02 まで在った `Send to Club` のボタンは無い): 契約(§6-1)を
  持つゲームの結果画面に、`ShareAction` と同じ位置に**操作ではない 1 行**。実体は Core の 1 コンポーネント
  `ui/components/ClubResultAction.tsx` で、`ShareAction` と同じくゲームが自分の結果カードに置く。
  結果画面が現れたときに結果を **1 回**、参加していて自動送信に同意している**すべての Club** へ送り(`ClubBridge.sendResult`)、
  何が起きたかを `role="status"` の 1 行で言う。押すものは無い — 同意はボタンではなく**参加の画面**
  にあり(§7-4、§15-1。「開示が先、送信が後」)、結果ごとにボタンを置くと、押さずに次の盤面へ進んだ
  良い記録が失われる。
  - **行き先は結果の種類で決まる**(1 回の判定、§6-3 / §16): デイリーの印(`daily`)と `boardDigest` が
    ある局(全員同じ盤面のデイリー)は、その日の挑戦(`Today`)へ。それ以外の `completed` は、
    そのゲーム × モードのランキングへ。`outcome: 'played'` は**どこへも送らない**
    (デイリーを黙って確定させてしまううえ、ランキングは見ないので)。`played` を渡すのは Minesweeper(地雷)・
    Number Match(行き止まり)・Dominoes(勝てなかった局)の 3 本だけ(2026-11-15 に Chain Territory の負けた局と
    Gem Swap の連鎖の段数の上限での終わりが加わって 5 本)。点数を競うほかのゲーム(2048・
    Block Puzzle・Bunny Hop・Sky Fighter・Number Recall と、対 CPU の Yacht・Hearts・Gin Rummy・Mancala・
    Reversi・Dots and Boxes)は、ゲームオーバーや負けの局も `completed` として点数を送る(判断 30)。
    2026-11-15 に加わった 14 本(判断 57)では、Snake・Gem Swap・Bounce Up・Formation Fire のゲームオーバーと
    Scopa の負けた試合も同じく `completed` で点数を送る。送らない局は、Chain Territory の負けた局(勝った局だけ
    送る)、Gem Swap の連鎖の段数の上限(`cap`)での終わり(ゲーム自身も記録に数えない。30 手での終わりと手詰まりは送る)、Light Grid / Color Flood で結果画面の
    Undo のあとに同じ盤をもう一度クリアした局(ゲームの統計が数える最初のクリアだけ送る)で、どれも各 RULES の
    Club House の節が持つ。
  - **1 つの Club のとき**: `Sent to Suzuki Family` / `Will send when you open the Club`(端末のキューに
    残った。§4-2、§10)/ `Could not send to Suzuki Family`(最終的に拒まれた)。
    **2 つ以上のとき**: 全部届けば `Sent to 2 Clubs`、一部だけなら `Sent to 1 of 2 Clubs. The rest will
send when you open them.`。サーバがその結果を既に持っていた Club(デイリーを 2 度目に送った)は
    数えず、全部がそうなら何も言わない — 先に送ったものが数える(§6-3)。
  - **自動送信に同意していない接続へは送らない**(§4-1 の `autoSend`)。自動送信の前に参加した接続
    (v1.3.2 から更新した端末)は、Club の画面の上の箱で開示を受け入れるまで、送らず・キューに積まず・
    状態の行にも出さない。接続が**すべて**そうなら、結果画面の行は空のまま(行の場所は残る)。受け入れる
    前に遊び終えた局は、受け入れたあとにも送られない(参加の前の局と同じ。§10、判断 39)。
  - **接続していない端末では描かない**(下)。結果画面の他の要素の位置は、接続の有無でも状態の
    文言の長さでも変わらない(行は常に 1 行で、`aria-live` の `status`)。
  - **何も送られない局**: 契約を持たないゲーム(2026-10-02 は 6 本 — Brick Breaker / Bubble Pop / Checkers /
    Connect Four / Gomoku / Ludo。2026-11-15 は公開中の 31 本で、一覧は §14 判断 57、理由は各 RULES の
    Club House の節。`in-development` の 2 本も持たない)は `ClubResultAction` が無く、何も送らず何も
    言わない。Water Sort は、ティアに一致しないレベルの局(デイリーでもフリープレイでもない)で
    `ClubResultAction` を描かず、送らない(§6-3、
    [../WATER_SORT_RULES.md](../WATER_SORT_RULES.md) §14)。結果画面はそれを理由つきで言わない
    (「送られなかった」の通知を、対象外のゲームの全プレイに出さないため。ランキングの画面に
    そのゲームの表が無いことで分かる)。
  - **既知の制限**: 結果カードは 0.9 秒の間(`useResultReveal`)のあとに現れ、送信はカードが現れたときに
    始まる。その間に盤面を離れる(Back / ↻)と何も送られない。§10。
- 接続していない端末では、このコンポーネントは **null を描き、何も知らない**。
  結果画面の他の要素(主要操作・共有・広告枠)の位置は接続の有無で変わらない。
- Core が Club から受け取る結果画面の変更は、この**状態 1 行だけ**(PRODUCT_PRINCIPLES「Core が Club House
  から受け取る変更」の 2 番目の「結果画面の副次操作」は、ボタンから状態表示へ読み替えた)。順位・件数・
  「新しい記録」は出さない。
- 機械的に足さない。置くのは §6-1 の契約を持つゲームだけで(2026-10-02 に 35 本へ、2026-11-15 に
  49 本へ広げた(判断 57)。勝ち負けしか無いゲーム、成績を比べる数字が結果画面に無いゲーム、数字はあるが
  比べる表にならないゲームには置かない)、`src/test/shareWiring.test.ts` と
  同型の静的テストが「契約のあるゲームにだけ在り、自分の id を名乗る」ことを見る。

### 2-3. 接続していない端末 — ホームの静かな入口 1 つ(#164)

2-2 のホームの入口と**同じ位置に 1 行**: 題名 `Club House`(`clubEntry`)と、副題 1 文
(`playTogetherBody`。英語は `Share your scores with everyone.`)。#164 の当初の文言
`Play together` / `Private challenges with people you know.` は、その後この 2 つのキーに
置き換わった。カードではなく低コントラストのテキスト行で、題名の前に文字と同じ色の線の
アイコン(2 人の人)を置く(判断 55)。タイル・カテゴリ・お気に入りより目立たない。
押すと `club/` の入口画面(参加する / 自分の Club を作る)。

- **バッジ・点滅・初回起動の案内・Coming Soon は無い**。押さなければ何も起きず、
  通信は 0。
- 接続済みと未接続で入口は**同じ 1 枠**を使う。ホームの他の要素の位置は Shared の
  有無で変わらない。
- Web 版(pixapps.ai)にも同じ行を置く。参加は招待リンクを開くことで成立するので、
  pixapps.ai から任意のサーバへ直接つなぐ経路(#161 が「必要性が確認された後」と
  した拡張)は要らない(§7-3)。

### 2-4. 結果画面の「Challenge a friend」を未接続の端末に置かない

#164 は未接続の端末の結果画面にも `Challenge a friend` を置き、参加 / 作成へ誘導する
案だった。#176 が結果画面の操作を**接続済みの端末に限った**ので、これは置かない。
未接続の人が Shared に出会う場所は 2-1 と 2-3 の 2 つだけである。理由は結果画面が
Core の「主要操作の場」であり、そこに Shared の宣伝を置いた時点で 30 本の結果画面が
成長施策の掲示板になるからで、#164 自身の「Result 画面の主要 action を圧迫しない」
とも同じ側にある。

## 3. `src/club/` — 置き場所・到達経路・チャンク・実行時ゲート

PRODUCT_PRINCIPLES「機械で示すこと」1〜4 を、ディレクトリと関数の名前に落とす。

```text
apps/simple-games/src/club/
├─ index.ts              エントリ。`ClubRoot` を named export(§9)。先頭で `import './i18n'`
├─ i18n/                 14 言語のカタログ(ゲームと同じ形。§11)
├─ api/
│   ├─ client.ts         fetch はここだけ(check-principles.sh §1 の例外はこのディレクトリ)
│   ├─ types.ts          §5 の request / response 型と validate
│   └─ errors.ts         §5 のエラーコード
├─ contract/
│   ├─ challenge.ts      §6 の Challenge / Result の envelope と、ゲームごとの契約の型
│   └─ digest.ts         boardDigest の照合(計算はゲーム側。§6-4)
├─ storage/
│   ├─ connections.ts    `sg.club` の読み書き(schema は Core の `storage/schemas.ts`。§4)
│   └─ outbox.ts         `sg.clubOutbox`(§10)
├─ invite.ts             招待 URL の解析と除去(§7)
└─ ui/                   画面(§9)
```

- **到達経路は 1 本**: `src/app/clubGate.ts` の動的 `import('../club')` だけ
  (`src/test/importBoundaries.test.ts` 規則 5)。ゲーム・`ui/`・`services/`・
  `storage/`・`i18n/`・`backup/` は `club/` を import しない。
- **Core が club/ に渡すもの、club/ から受け取るもの**は、`src/app/` が仲介する
  React context 1 つ(`ui/clubBridge.ts` の `ClubBridge` 型)にまとめる。型は Core に
  置く(import ではない)。`ClubResultAction` はこの context を読むだけで、`club/` を
  知らない。context の値(`{ connections, sendResult(payload) }`)は `club/` がロードされた後に
  `App.tsx` が差し込む。`sendResult` は投げず、接続ごとに `sent` / `queued` / `rejected` / `already`
  の報告を返す。`App.tsx` が覚えるのは、Today の `Play` から開いたゲームを離れたときに Club の
  その挑戦へ戻るための印(`ClubFocus`)だけである。
- **`club/` がゲームへ触るのはレジストリ経由だけ**: 対応ゲームは `GameDefinition` に
  `challenge` を宣言し(§6-2)、`club/` はそれしか読まない。
- **チャンク**: `vite.config.ts` の `codeSplitting` に `src/club/` → `club` の 1 グループ
  を足す(`game-<id>` と同じ形、`includeDependenciesRecursively: false`)。
- **実行時ゲート**(`src/app/clubGate.ts`): 動的 import を呼ぶ契機は次の 3 つだけ。
  1. 起動時に `sg.club` に接続が 1 つ以上ある(§4)。ホームの入口と結果画面の状態を
     描くのに `club/` が要るため、この場合だけ起動直後にロードする。ロードは
     ディスクからで、通信ではない。
  2. 招待リンクを開いた(§7)。
  3. 本人が設定 > Advanced の行(2-1)、またはホームの `Play together`(2-3)を押した。

  どれも無ければ呼ばれない。3 つ目は #176 の文言(接続と招待の 2 つ)に**この文書で
  足した**もので、理由は 2-1 / 2-3 の入口が押されたときに `club/` 以外に開く画面が
  無いから(Core が「参加する / 作る」の画面を持てば、Shared の文言と画面が Core へ
  入る)。3 つとも**本人の操作かその結果**であり、ホームを描いただけで呼ばれることは
  無い。§12 の実行時テストが固定する。

## 4. 端末側の保存 — `sg.club` と `sg.clubOutbox`

接続情報は **shell-owned の共有レコード**として `sg.` 接頭辞に置く。理由は 2 つ:
「ローカルデータ削除」が `STORAGE_KEYS` を走査するので自動的に消えること、
`src/backup/keys.test.ts` が「運ぶ / 運ばない」を決めるまで通らないこと。
どちらも新しい仕組みを足さずに既存の門を通る。

`SchemaDef` は Core の `storage/schemas.ts` に置く(`sg.iap` と同じ扱い — 中身は
Shared のものだが、起動時の判定(§3 の契機 1)と削除・バックアップの門が `club/` を
ロードせずに読めなければならない)。`club/` は読み書きにこの schema を使う。

### 4-1. `sg.club` — 接続

```ts
interface ClubConnections {
  schemaVersion: 1;
  connections: ClubConnection[]; // 0 件 = 未接続。順序は参加順
  departed?: ClubConnection[]; // 切断した Club の資格。最大 10 件。送らない・キューに積まない(下)
}

interface ClubConnection {
  endpoint: string; // origin だけ。`https://club.example.com`。末尾スラッシュ・パス・クエリ無し
  clubId: string; // サーバが発行。§5-2 `club.id`
  clubName: string; // 表示用キャッシュ。§5-2 `club.name` を最後に読んだ値
  memberId: string; // サーバが発行
  memberToken: string; // 秘密。本人が書き出すバックアップにも含む(下記)
  nickname: string; // この Club でのこの端末の名前
  role: 'owner' | 'member';
  joinedAt: string; // ISO 8601
  autoSend?: true; // この端末が自動送信の開示を見て参加した / Club の画面で受け入れた。無い = 何も送らない
}
```

- **`autoSend` は同意の記録である**(2026-10-02)。結果の自動送信への同意は参加の画面の開示
  (`clubAutoSendDisclosure`、§7-4)がすべてなので、**その開示を見ずに作られた接続は、結果を送らない**。
  ボタンの版(v1.3.2。手動の `Send to Club`)で参加した端末は、更新後も `sg.club` に接続を持つが、
  開示を一度も見ていない — 更新した途端に送り始めると「同意していない送信」になる。そこで接続に
  任意の `autoSend?: true` を足した: **参加の 3 経路(Public・貼った招待リンク・招待 URL)は
  `true` を付けて保存する**(開示が参加の前に出ているので)。付いていない接続は、`ClubBridge.sendResult`
  が**送らず、キューにも積まず、報告にも含めない**(§2-2、§10)。持ち主が Club の画面の上に出る
  1 つの箱で同じ開示を読んで `Send my results automatically`(`clubAutoSendAccept`)を押すと
  `acceptAutoSend` が `true` を書き、そこから送り始める。押さなくても Club は普通に使える
  (結果が送られないだけ)。**追加だけの変更**で、`schemaVersion` は 1 のまま・`autoSend` の無い
  レコードも有効(validate は `autoSend === true` のときだけ残し、それ以外の値は落とす =
  同意を推測しない)。`ClubConnectionSummary`(§3 の橋)には入れない — シェルが知るのは名前だけで、
  同意の判定は送る関数(`bridge.ts`)が持つ。
- **切断した Club の資格は `departed` に残す**(2026-10-02、判断 43)。`Disconnect this device`(§8-5)は
  `connections` から要素を外し、**同じ要素をそのまま `departed` へ移す**。目的は 1 つだけ — 同じ端末で同じ
  Club へ入り直したとき、**同じメンバー(同じ member id・同じ記録・Owner なら Owner のまま)に戻す**こと
  (§7-4。入り直すたびに別の人として登録されると、1 人が何行も記録を持てる)。**追加だけの変更**で、
  `schemaVersion` は 1 のまま・`departed` の無いレコードも有効。
  - **最大 10 件**。要素ごとの検査は `connections` と同じ(壊れた要素だけが落ちる)。
  - **`departed` の要素は何も起こさない**: **送らない・キューに積まない・起動時に `club` のチャンクを
    読まない**(§3 の契機は `connections` だけを見る。切断しただけの端末は §5.16 の「接続していない端末」と
    同じ — 通信 0)。ホームの入口(§2-2)の「接続済み」にも数えない。
  - **使われるのは入り直すときだけ**(§7-4): 参加の画面が、その endpoint の `departed` を見つけたら
    `GET /club` でトークンを確かめ、生きていれば `connections` へ戻し、`departed` から外す。
  - **`Reset Local Data` は `connections` と同じく消す**(同じレコード)。そのあとの参加は新しいメンバー。
  - 切断しても member token は端末に残る。`Reset Local Data` で端末から消せるが、
    既に書き出したファイルには残る。切断済みの資格も本人のバックアップに含む。
- **validate は要素ごと**。壊れた要素は落とし、正しい要素は残す。全体が読めなくても
  Core のゲーム・保存・設定には影響させない。Club House を開いたときは読み取りの
  失敗を表示し、再試行を選べる。端末にレコードがない場合だけ新規として扱う。
  サーバには member token の hash しかない。端末とバックアップの両方に token が
  残っていなければ、再参加は新しいメンバーになる。端末を識別する値は作らない。
- `endpoint` は **https のみ**。例外は `http://localhost` と `http://127.0.0.1`
  (開発用)だけで、private network(`10.`, `192.168.`, `.local`)への http は v1 では
  受け付けない(#161「arbitrary URL 接続時は localhost / private network 等の扱いを
  明示する」への答え: 明示的に**拒否**)。
- 同じ `endpoint` への接続は 1 つまで(同じ Club に 2 つの nickname で入らない)。
- 1 端末の接続は **10 件まで**(Owner として / Member として、を問わず合計)。11 件目は
  参加画面で断る。アカウントが無いので「1 人あたり」の上限はサーバにも端末にも
  置けず、置けるのはこの端末単位の上限だけである。
- **本人が書き出すバックアップに含める**(2026-10-24 のオーナー判断。判断 43 の
  バックアップに関する部分を更新)。参加中・切断済みの接続、承認待ちの受領証、
  契約キーと、2026-12-01 に追加したオンラインの `installationKey` も含む。
  書き出し前にファイルの扱いを説明する。オーナー特典、オンライン同意、広告の確認中の
  受付は移さない。除外の範囲と古いファイルの扱いは [backup.md](backup.md) に従う。
- **端末の保存を確認する**。入口では参加・申請・オーナーを一度に読み取る。鍵や参加状態を
  変更するときは `checkedRecord` で削除と同じ列に並べ、保存した値を読み直す。
  形式が読めないときは空の接続で置き換えない。オーナー特典の拒否は読み取り失敗時にも
  反映し、新たな付与は書き込みを確認してから反映する。

### 4-2. `sg.clubOutbox` — 未送信の結果

2026-10-02 の自動送信で、キューは「Challenge の結果だけ」から**すべての送信**を持つ形に広がった
(`schemaVersion` は 1 のまま、足すだけの変更)。

```ts
interface ClubOutbox {
  schemaVersion: 1;
  items: OutboxItem[]; // 古い順。上限は約 100 件(超えたら統合したうえで古いものから落とす。順は下の「上限」)
}

type OutboxItem =
  | { endpoint; challengeId; result: ResultSubmission; createdAt } // 旧形式。そのまま読め、送れる
  | { kind: 'daily'; endpoint; body; createdAt; attempts? } //   POST /challenges の本文(`daily` 付き)
  | { kind: 'ranking'; endpoint; body; createdAt; attempts?; clientId? }; // POST /rankings/results の本文。clientId は 2026-10-10 から(無い項目は旧版が残したもの)
```

- **本文は Core が再宣言する**(Core は `club/` を import しない。構造の検査は厳格で、壊れた要素だけが落ちる)。
- **書いてから送る**(write-ahead): 結果はまずキューへ入れ、その Club 宛てを古い順に送り、この結果の
  行き先を報告する。送れれば取り除く。アプリが落ちても失われない。
- **統合**: デイリーは `endpoint|gameId|seed|boardDigest` を鍵に**最初の 1 件**を残す(§6-3)。**ランキングは
  統合しない**(2026-10-10、判断 45): 遊び終えた結果の 1 件 1 件が表の行になるので、項目は結果ごとに 1 つで、
  鍵は `endpoint|clientId`。`clientId` はキューへ入れるときに端末が作る乱数(`^[A-Za-z0-9_-]{8,64}$`)で、
  サーバはこれで**再送の重複を弾く**(§5-4)。2026-10-10 より前の版が残した `clientId` の無い項目は、今までどおり
  `endpoint|gameId|paramsKey` を鍵に良いほうだけを残す。
- **上限は約 100 件。** 統合した**あとで**だけ古いものから落とす。落とす順は、契約の停止でサーバが送信を
  断った Managed のクラブの古いものが先で、いま入れた 1 件は落とさない(2026-12-14。
  [managed-clubs.md](managed-clubs.md) §9「配布済みのアプリとの互換」)。以前の 50 件は、すべてのゲーム × すべての
  Club を持つと良い記録を捨てうるので広げた。
- **キューの変更はすべて直列化する**(モジュールの Promise 連鎖。ネットワーク待ちの間は握らない)。
  並列に失敗した 2 つの結果が互いの書き込みを消さないため(lost update)。
- **捨てる条件**: §10 の「再送しても通らない」応答。ネットワークの失敗・429 は何回でも残る。それ以外の
  失敗(5xx、形の崩れた応答)は `attempts` を数え、**5 回で捨てる**(詰まった 1 件が後続を止め続けない)。
  各 Club の送信は、**最初の再送対象の失敗で止める**。
- 同じセッションでオーバーレイが描き直されても同じ結果を二度送らない(ブリッジのクロージャに指紋を持つ。
  メモリだけで、保存しない)。まだ送り終えていない結果が描き直されたときは**同じ `clientId` の同じ項目**を
  キューへ渡す(キューはそれを 1 つに保つ)— 新しい `clientId` を作れば 2 行になるため。
  指紋には**局の識別子 `playId`** が入る(2026-10-10。`ClubResultAction` がマウントごとに 1 つ作り、描き直しでは
  変わらない): 同じ seed(アーケードは空)に同じ facts で終えた 2 局目も別の結果として行になり、同じ局の
  描き直しや遅れて届いたブリッジは 1 回しか送らない。ゲーム側には何も渡させない(Core の 1 コンポーネントで閉じる)。
- **自分の記録の削除**(§9 の記録ごとの削除ボタン、判断 42): デイリーの結果を消すときは、削除の前に、その Club
  宛ての未送信のうち同じ挑戦(同じ endpoint + `gameId` + `seed` + `boardDigest`)のものを捨てる — 削除の直後に
  キューの結果が記録を作り直さないため。ほかの記録の未送信には触れない。**ランキングの行を消すときは何も
  捨てない**(2026-10-10): 未送信は別の局の結果で、消した行とは別の行になる。「送った」の記憶(上の指紋)も
  忘れない — 忘れると、描き直された結果画面が同じ結果をもう 1 行送ってしまう。

ゲームの保存とは混ぜない(#161「Shared 専用の小さな local queue」)。送るのは §10 の契機のときだけで、
タイマーもバックグラウンドも無い。**起動時には送らない。** 未送信の結果はバックアップに入れず、
`Reset Local Data` で消す。

## 5. サーバとの契約 — API v1

サーバは別リポジトリだが、**契約はこちらが持つ**(§0)。サーバ側のリポジトリにはこの
節を満たす契約テスト(この節の JSON をそのまま fixture にしたもの)を置く。

### 5-1. 共通

- ベース: `<endpoint>/api/v1/`。JSON(`Content-Type: application/json; charset=utf-8`)。
- 認証: `Authorization: Bearer <memberToken>`。`/join`・`/claim`・`/health` だけは不要。
  token は URL・クエリ・ログに出さない。
- サーバはレスポンスに `X-Club-Api: 1` を付ける(4xx / 5xx にも)。クライアントは
  **この値を見て**、知らない版なら「このサーバは新しすぎます」を出して何も送らない(§10)。
- 一覧を返すエンドポイント(`GET /challenges` / `GET /challenges/:id/results` /
  `GET /records`)は JSON **配列**をそのまま返す。他はオブジェクト。
- エラーは `{ "error": { "code": "<snake_case>", "message": "<英語 1 文>" } }`。
  `message` は開発者向けで、画面には出さない(画面の文言は `code` から
  クライアントのカタログで引く。§11)。

| HTTP | code                  | いつ                                                                                             |
| ---- | --------------------- | ------------------------------------------------------------------------------------------------ |
| 400  | `invalid_request`     | body が契約に合わない                                                                            |
| 401  | `unauthorized`        | token が無い / 不正 / **revoke 済み**(Member 削除)                                               |
| 403  | `forbidden`           | Owner 専用の操作を Member が呼んだ                                                               |
| 404  | `not_found`           | Challenge / Member が無い                                                                        |
| 409  | `already_submitted`   | その Challenge にこの member の Result が既にある、または**本人が取り下げた**(§6-3「1 人 1 回」) |
| 409  | `board_mismatch`      | Result の `boardDigest` が Challenge のものと違う(§6-4)                                          |
| 409  | `invite_expired`      | 招待 token が無効(再発行済み)                                                                    |
| 409  | `setup_key_used`      | Setup Key が既に使われた / 一致しない(§8)                                                        |
| 409  | `last_owner`          | 最後の Owner を外そうとした(§8-3)                                                                |
| 409  | `too_many_owners`     | Club の Owner が上限(5)に達している(§8-3)                                                        |
| 409  | `too_many_members`    | Club の member が上限(100)に達している                                                           |
| 413  | `too_large`           | body が 16KB を超えた(`params` / `facts` が 1KB を超えたときは 400)                              |
| 429  | `rate_limited`        | 下記の上限                                                                                       |
| 500  | `internal_error`      | サーバの不具合。クライアントは他の未知の code と同じく汎用の 1 行で扱う                          |
| 501  | `unsupported_version` | `contractVersion` をサーバが知らない                                                             |

- rate limit は最小限: `/join` と `/claim` は IP あたり 10 回 / 分、それ以外は
  member あたり 60 回 / 分。超えたら 429 で、クライアントは再試行しない(次の操作まで)。
- CORS: サーバは自分の origin、`https://localhost`(Android の Capacitor)、
  `capacitor://localhost`(iOS)を許可する。pixapps.ai は v1 では許可しない(§7-3)。
- token の生成と保存: invite token と Owner リンクは 128 bit、member token と Setup Key
  は 256 bit の乱数を base64url で。サーバ DB には **SHA-256 の hash** だけを置く
  (server secret を pepper として連結。secret は環境変数 `CLUB_SECRET`、無ければ
  volume 上に生成して保つ)。例外は **Member 招待 token だけ**で、これは平文で保存する —
  Owner が何度でも取り出して配るものであり(`GET /invite`)、作り直せば無効になる
  入場券であって、既存の誰かを名乗れる鍵ではない。member token・Owner リンク・
  Setup Key の平文は発行時のレスポンスにしか存在しない。

### 5-2. 型

```ts
interface Club {
  id: string;
  name: string; // 1..40 文字
  createdAt: string;
}
interface Member {
  id: string;
  nickname: string; // 1..24 文字。Club 内で一意でなくてよい(同名は id で区別)
  role: 'owner' | 'member';
  joinedAt: string;
}
interface Challenge {
  id: string;
  gameId: string; // レジストリの GameId。クライアントが知らない id は一覧に出さない
  contractVersion: 1; // §6 の envelope の版
  params: unknown; // ゲームごと(§6-1)。サーバは中身を解釈しない(サイズ上限 1KB)
  seed: string; // 1..80 文字
  boardDigest: string; // §6-4
  title: string | null; // 0..60 文字。無ければクライアントが「Sudoku · Hard」を組む
  daily: string | null; // その局がデイリーだった日(YYYY-MM-DD)。全員同じ盤面のデイリーだけ(§6-3)。無ければ null
  createdBy: Pick<Member, 'id' | 'nickname'>;
  createdAt: string;
  resultCount: number; // 一覧の「誰かが遊んだか」のため。順位ではない
  mine: boolean; // 自分の Result があるか(一覧を「まだ / もう」で分けるため)
}
interface Result {
  memberId: string;
  nickname: string; // 提出時点の名前
  submittedAt: string;
  outcome: 'completed' | 'played'; // 結果の共有と同じ意味(services/share/message.ts)
  facts: unknown; // ゲームごと(§6-1)。サーバは解釈しない(サイズ上限 1KB)
}
interface RankingEntry {
  memberId: string;
  nickname: string; // 提出時点の名前
  submittedAt: string; // この自己ベストを出した時刻
  facts: unknown; // §6-1。axis の値はここから読む
  seed: string; // その局の seed(由来。表示しない。アーケードは空)
  boardDigest: string | null; // §6-4 を持つゲームだけ
}
interface Hosting {
  provider: string | null; // 'railway' 等。サーバの環境変数から
  manageUrl: string | null; // 事業者側の管理画面
  referralUrl: string | null; // Owner が置いた、自分の referral リンク(§8-4)。無ければ null
  lastActivityAt: string | null; // 最後の書き込み(join / challenge / result)
}
```

### 5-3. エンドポイント

| Method / Path                                     | 認証   | 目的                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`                                     | 不要   | `{ ok: true, api: 1, claimed, open }`。接続画面の疎通確認とテンプレートの healthcheck。`claimed` は Create 導線が「deploy 済み・claim 待ち」を知るため。`open` は nickname だけで `POST /join` できるデプロイか(Public。§15-1)                                                                                                                                                                                                                                                                                                                                                                                |
| `POST /join`                                      | invite | `{ nickname, inviteToken? }` → member token。`inviteToken` は `open` でないサーバでは必須(無ければ `400 invalid_request`)。`open` なサーバでは nickname だけで member として参加でき、招待 token / Owner リンクも今までどおり効く(§15-1)                                                                                                                                                                                                                                                                                                                                                                      |
| `POST /claim`                                     | setup  | `{ setupKey, nickname, clubName? }` → **owner** の member token(§8-3)。`clubName` 省略時は `<nickname>'s Club`。Setup Key が再設定されていればもう 1 回                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `GET /club`                                       | member | `{ club, me, members[] }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `GET /challenges`                                 | member | 新しい順。`?after=<id>` で続き。最大 50 件。`?daily=YYYY-MM-DD` でその日の印が付いた挑戦だけ(§6-3、§9 の `Today`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `POST /challenges`                                | member | 作成 + 作成者の Result を同時に(§6-3)。任意の `daily`。**同じ盤面(gameId + seed + boardDigest)の挑戦が生きていれば作らず、送った人の Result をそこへ足して `200`**(§6-3「盤面ごとに 1 つ」)。既に自分の Result があれば `409 already_submitted`                                                                                                                                                                                                                                                                                                                                                               |
| `DELETE /challenges/:id`                          | member | 作成者本人か Owner だけ。Result ごと消える                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `GET /challenges/:id`                             | member | 1 件                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `GET /challenges/:id/results`                     | member | **ゲームの軸で上位 N 件**(§6-1 の `order`。完了が先、同値は到着順)。要求した本人の行は常に含める(§15-2)。応答の形は変わらない                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `POST /challenges/:id/results`                    | member | 自分の Result を 1 回だけ                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `GET /records`                                    | member | `{ gameId, paramsKey, facts, memberId, nickname, challengeId }[]`。導出値。サーバは結果が届いたときに更新した行を読むだけで、一覧のたびに導出しない(§15-3)                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `POST /rankings/results`                          | member | `{ gameId, contractVersion, paramsKey, params, seed, boardDigest, outcome, facts }` → その結果を**ゲーム × モードのランキング**へ(§16)。`completed` は**必ず 1 行として入り** `201`(2026-10-10。`played` は何も変えず `200`)。`{ gameId, paramsKey, improved, entry, entryCount }` — `improved` はこの行がその表での自分の最良か、`entry` は入った行。1 人が 1 つの表に持てる行は `rankingRowsPerMember`(50)まで(§16-1)。任意の `clientId`(結果ごとの乱数。同じメンバーの同じ `clientId` は 2 回目以降挿入せず最初の行を `200` で返す。§16-1)サーバが知らないゲーム / 軸の無い facts は `400 invalid_request` |
| `GET /rankings`                                   | member | 表の一覧 `{ gameId, paramsKey, entryCount, leader: Entry }[]`(サーバは `gameId` / `paramsKey` の文字列順で返し、表示順はクライアントが決める。§16-2)。`entryCount` は結果の行数(2026-10-10)。`GET /records` はこの `leader` を旧い形で返すだけになった(2026-10-02)                                                                                                                                                                                                                                                                                                                                            |
| `GET /rankings/:gameId/:paramsKey`                | member | 1 つの表 `{ gameId, paramsKey, entryCount, entries: Entry[], me }`。`?top=` で上位 N(既定 50、最大 100)。`me` は `{ rank, entry, nextValue }` — 自分の**最良の**行とその順位(表に無ければ null。順位は数える上限より下なら null)と、それより厳密に良い最も近い値 `nextValue`(無ければ null。2026-10-10)                                                                                                                                                                                                                                                                                                       |
| `GET /club`(改定)                                 | member | `{ club, me, memberCount, members }`。`members` は新しい順に最大 `membersPage`(50)件。Public の 1 万人を毎回は読まない(§17-2)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `PATCH /members/:id`                              | owner  | `{ nickname }` — 表示名を変える(通報への対処)。Result とランキングの行の名前も変わる(§17-3)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `DELETE /members/:id?purge=1`                     | owner  | 外すと同時に、その人の Result とランキングの行を消す(`purge` 無しは今までどおり名前つきで残す)(§17-3)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `POST /members/:id/report`                        | member | 表示名を Club の持ち主に通報する。1 人 1 回。本文なし(§17-3)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `GET /members/reported`                           | owner  | 通報された人 `[{ member, reportCount }]`、多い順(§17-3)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `GET /members/:id`                                | member | `{ member: Member, rankings: [{ gameId, paramsKey, entryCount, leader, best: { rank, entry, nextValue } }] }`。ある 1 人の名前・参加日と、その人が入っている表(§9「Member」。2026-10-22)。`rankings` は `GET /rankings/mine` と同じ形・同じ読み量(`rankingsMine(id, rankingMineScan)`。§5-4)で、Club の大きさにも表の人数にも比例しない。外された人・知らない id は `404 not_found`(無いサーバも `404`)。`GET /members/reported` より**後に**登録する(同じ GET で `reported` が `:id` に食われないため)                                                                                                       |
| `GET /members?before=<id>`                        | member | `{ members: Member[], memberCount }`。`before` の人より**前に**参加した(seq が小さい)有効なメンバーを新しい順に `membersPage`(50)件(Members 画面の `これより前のメンバーを見る`。§9、§17-2。2026-10-22)。`before` 無しは `GET /club` と同じ先頭ページ。`before` が知らない id なら `400 invalid_request`。外された人は cursor としては有効(ページの途中で外されても続きが読める)。無いサーバは `404`                                                                                                                                                                                                          |
| `GET /public`                                     | 不要   | LP 向けの読み取り専用ビュー(§18)。`open` なデプロイだけ。`?date=YYYY-MM-DD`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `GET /hosting`                                    | member | `Hosting`。`manageUrl` は **Owner にだけ**返す(Member には null)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `PATCH /hosting`                                  | owner  | `{ referralUrl }` の設定 / 解除(`null`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `GET /invite`                                     | owner  | 現在の Member 招待 `{ token, url }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `POST /invite`                                    | owner  | `{ role: 'member' }` は Member 招待を**作り直す**(前のものは即無効)。`{ role: 'owner' }` は **Owner リンク** `{ token, url, expiresAt }` を 1 本発行(1 回限り・24 時間。§8-3)                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `DELETE /members/:id`                             | owner  | member を外す(Owner も外せる)。その token は即 401。Result は残る(nickname 付き)。最後の Owner は外せない(`409 last_owner`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `PATCH /club`                                     | owner  | `{ name }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `PATCH /me`                                       | member | `{ nickname }` — **自分の**表示名を変える(§5-4。Owner も使える)。Result とランキングの行の名前も変わる。**通報は消えない**(§17-3)                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `DELETE /rankings/:gameId/:paramsKey/me`          | member | **互換**(2026-10-10): その表の**自分の全部の行**を消す(v1.4.0 のクライアントの「自分の記録を消す」)。新しいクライアントは `entries/:id` を使う。行が無ければ `404`。`204`                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `DELETE /rankings/:gameId/:paramsKey/entries/:id` | member | **自分の**結果を **1 件**消す(§5-4。Owner も使える。2026-10-10)。自分の行でなければ / 無ければ `404`。`204`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `GET /rankings/mine`                              | member | 自分が入っている表だけ `[{ gameId, paramsKey, entryCount, leader, best: { rank, entry, nextValue } }]`(§5-4、§16-1。2026-10-10)。無いサーバは `404`                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `DELETE /challenges/:id/results/me`               | member | **自分の** Result を 1 つ消し、**その挑戦への以後の送信を断る**(`409 already_submitted`。§5-4)。Result が無ければ `404`。`204`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

### 5-4. 主な request / response

`POST /join`

```json
{ "inviteToken": "…", "nickname": "Ken" }
```

`open` なサーバ(`GET /health` の `open: true`。Public、§15-1)では `{ "nickname": "Ken" }` だけで
よい。そうでないサーバで `inviteToken` を省くと `400 invalid_request`。

```json
{
  "club": { "id": "c_1", "name": "Suzuki Family", "createdAt": "2026-09-09T00:00:00.000Z" },
  "member": { "id": "m_7", "nickname": "Ken", "role": "member", "joinedAt": "…" },
  "memberToken": "…"
}
```

`POST /challenges`(作成者の Result を同時に。§6-3)

```json
{
  "gameId": "sudoku",
  "contractVersion": 1,
  "params": { "difficulty": "hard" },
  "seed": "sudoku-free-mf8k2a-1x9q",
  "boardDigest": "sd1:9f3a1c07",
  "title": null,
  "result": {
    "outcome": "completed",
    "facts": { "elapsedSeconds": 271, "mistakes": 0, "hints": 1 }
  }
}
```

→ `201` with `Challenge`(`mine: true`, `resultCount: 1`)。

任意の `"daily": "2026-10-02"` を付けると、その局がその日のデイリーだったという印になる
(§6-3。全員同じ盤面のデイリーだけ)。**同じ盤面(gameId + seed + boardDigest)の挑戦が
生きていれば**、サーバは新しく作らず、送った人の Result をそこへ足して `200` with その
`Challenge`(`mine: true`)を返す。既に自分の Result があれば、または**自分が取り下げた**挑戦なら `409 already_submitted`
(何も保存しない)。最初に送った人の `daily` と `title` が残る。

`POST /challenges/:id/results`

```json
{
  "contractVersion": 1,
  "boardDigest": "sd1:9f3a1c07",
  "outcome": "completed",
  "facts": { "elapsedSeconds": 305, "mistakes": 2, "hints": 0 }
}
```

→ `201` with `Result`。2 回目と、**取り下げたあと**(下の `DELETE /challenges/:id/results/me`)は
`409 already_submitted`。digest が違えば
`409 board_mismatch`(何も保存しない)。

`PATCH /me`(自分の表示名。Owner も使える)

```json
{ "nickname": "Ken K." }
```

→ `200` with `Member`(`POST /join` の `member` と同じ形)。表示名の規則は §17-1 のとおり(`POST /join` と
同じ検査で、守らなければ `400 invalid_request`。表示名の重複は許す)。**Result とランキングの行の
`nickname` も変わる**(持ち主の `PATCH /members/:id` と同じ)が、**自分で変えたときは通報を消さない**
(消せば、通報された人が名前を変えるだけで数を戻せる。持ち主が変えたときは消える。§17-3)。

`DELETE /rankings/:gameId/:paramsKey/entries/:id`(自分の結果を 1 件消す。Owner も使える。2026-10-10)

本文なし → `204`。**その行だけ**を消し、表の件数と 1 位も直す(表が空になったら集計行も消す)。ほかの自分の行は
残る。**メンバーのまま Club に残り、token も生きている**。**以後の局はまたその表へ入る**(§16-1)。その行が
無いか自分のものでなければ `404 not_found`。ほかの表・Result・通報には触れない。

`DELETE /rankings/:gameId/:paramsKey/me`(互換。その表の自分の全部の行を消す)

本文なし → `204`。v1.4.0 のクライアントの「自分の記録を消す」がこれを押す — 1 人 1 行だった頃の意味
(その表の自分の記録が消える)を、行が複数になっても保つ。新しいクライアントは使わない。行が無ければ
`404 not_found`。

`GET /rankings/mine`(自分が入っている表だけ。2026-10-10)

→ `200` with `[{ gameId, paramsKey, entryCount, leader: Entry, best: { rank, entry, nextValue } }]`。`best` は
その表での自分の最良の行(`GET /rankings/:gameId/:paramsKey` の `me` と同じ形)。`rank` を数える上限は
`rankingMineScan`(50)で、それより下は `null`。読みは自分の行の索引 1 回と、表ごとに 1 位 1 行・順位の数え・
1 つ上 1 行で、Club の人数にも表の人数にも比例しない(§16-1)。`X-Club-Api: 1` のまま足した任意の
ルートで、無いサーバは `404` → クライアントは節を出さない。

`DELETE /challenges/:id/results/me`(デイリーの自分の Result を 1 つ消す。Owner も使える)

本文なし → `204`。**その挑戦の自分の Result だけ**を消し(`resultCount` を直す)、**取り下げた印**
(`withdrawn_results`: 挑戦 id + member id)を残す。**この挑戦への以後の送信はすべて `409
already_submitted`**(`POST /challenges/:id/results` と、同じ盤面のデイリーを `POST /challenges` で足す
経路の両方)。デイリーの Result を消すことは**その日の挑戦から抜ける**ことで、「最初に完了した結果が数える」
(§6-3)は変わらない — 消して取っておき、良い結果で送り直すことはできない。その挑戦に自分の Result が
無ければ `404 not_found`。**自分が作った挑戦は消さない**(他の人の Result がぶら下がっている)。
**通報は残る**。取り下げた挑戦は、その人に対して **`mine: true`** を返す(アプリが「終わると送られます」
と言い直さず、`Play again` と出すため。もう送れないことは自分の Result がある挑戦と同じ)。

**全部の記録を一度に消すエンドポイントは無い**(`DELETE /me/records` は作らない。判断 42)。持ち主が
メンバーを外して結果ごと消す `DELETE /members/:id?purge=1`(§17-3)は別で、同じ消し方の実装を使う。

`GET /records` の `paramsKey` は §6-1 のゲームごとの規則で作る文字列(`hard` /
`medium` / `easy` など)。**Club 記録は Result から導出する値であり、記録APIは
Result 以外の集計(通算・ポイント・回数の順位)を持たない**。順位が付くのは 1 つの
挑戦の中だけで、積み上げた順位は作らない(PRODUCT_PRINCIPLES「順位表」)。この導出のためだけに、
サーバは §6-1 の表の `order`(比較軸)と `paramsKey`(モードを決める params の項目)を
ゲーム id ごとに知る(`simple-games-club` の `src/contracts/games.ts`)。それ以外の場所で
`params` / `facts` を読まない。表に無いゲームの Challenge と Result は普通に扱い、
記録だけが(サーバがそのゲームを知るまで)導出されない。

### 5-5. 送らないもの(再掲、機械で見るもの)

Result の body に入るのは `contractVersion` / `boardDigest` / `outcome` / `facts` だけ。ランキングの本文の
`clientId`(2026-10-10)は結果 1 件を識別する乱数で、端末・人・時刻を表さない。
`facts` の各ゲームの型は §6-1 が閉じており、**結果画面が表示する事実以外の
フィールドを持たない**(アプリ版、端末名、OS、locale、統計、自己ベスト、進行、
時刻以外のメタデータは無い)。クライアント側の `api/types.ts` の型と、それを固定する
ユニットテスト(§12)がこれを守る。

## 6. 挑戦と結果の契約

### 6-0. 何が「挑戦が自然に成立する」か

条件は 3 つ。(1) 盤面が seed から決定的に生まれる、(2) その決定性を golden テストが
既に固定している(挑戦の同一性は、既存プレイヤーの自己ベストの土台と同じものに
乗る)、(3) 結果画面が比較軸になる事実を表示している。
Phase 0 で Sudoku / Minesweeper / Water Sort の 3 本を実装事実で確かめた(2026-09-09、`main` のコード):

| ゲーム      | seed → 盤面                                                                                                          | golden                                        | 結果画面の事実(= 共有の `details`) | 比較軸 |
| ----------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ---------------------------------- | ------ |
| Sudoku      | `createFreeSession(difficulty, seed)` — `generatePuzzle(seed, difficulty)`。派生 seed の再生成も生成器の内側で決定的 | `game/compatibility.test.ts`                  | 時間 / ミス / Hint                 | 時間   |
| Minesweeper | `createDifficultySession(difficulty, seed)` + `tapCell(session, firstIndex)` — **地雷は初手で決まる**(§4 の規則)     | `game/compatibility.test.ts`(seed + 初手の組) | 勝ち: 時間 / Hint。負け: 無し      | 時間   |
| Water Sort  | `createFreeSession(tier, seed)` — `generatePuzzle(seed, colors, mix)`。リトライ番号も seed の乱数列に含まれる        | `game/compatibility.test.ts`                  | 手数 / 時間 / Hint                 | 手数   |

3 本で事実の形が 3 通り(時間だけ / 時間と敗北 / 手数と時間)揃うので、envelope が
この 3 通りを表せれば残りのゲームは同じ形に収まる。**2026-10-02 に「同じ盤面」の条件を
デイリーに限った**(PRODUCT_PRINCIPLES「順位表」、§16)ので、ランキングには「結果画面に
数字(時間・手数・スコア)が出る」ことだけが要る — 35 本(§6-1 の表の 4 群。2026-11-15 に 49 本、
判断 57)。2026-10-02 に入れなかったのは、勝ち負けしか無い対 CPU のボードゲーム(Checkers / Connect Four /
Gomoku / Ludo)と、結果画面に数字を出さない Brick Breaker / Bubble Pop(出すようになれば入る、としていた)。
**数字が出ても、飽和する軸は入れない**(2026-11-15、判断 57): ほぼ全員が同じ値に揃う軸は、同値を提出順で
並べる表 — 早く送った順の表 — になり、勝った回数と同じく成績を比べない。2026-11-15 に入れないと決めたのは
公開中の 31 本(勝ち負けしか無い 13 本、成績を比べる数字が結果画面に無い 8 本、数字はあるが比べる表にならない 10 本。
Brick Breaker / Bubble Pop は最後の群に入った)で、一覧は判断 57、理由は各 RULES の Club House の節が持つ。

**Minesweeper の初手は盤面の一部である**(Phase 0 の発見 1)。同じ seed でも初手が
違えば地雷が違う(`generateField(seed, difficulty, firstIndex)`)。そのためデイリーは
全員同じ盤面にならず、Today の挑戦にならない(§6-3「`daily` の印」)。結果は `params.firstIndex`
(最初に開いたマス)と `boardDigest` を添えてランキングへ送る(§16)。局を「その初手を
開いた状態で始める」ことはしない — 挑戦の盤面を別の端末で作り直す経路(下記)は 2026-10-02 に
出荷前に取り除いた。

**seed は生成器の版に依存する**(Phase 0 の発見 2)。golden が守っている限り版が変わって
も同じ盤面だが、golden を意図して更新した版(自己ベストの土台を変える判断をした版)と
古い版の間では同じ seed が違う盤面になる。Challenge は `boardDigest`(§6-4)を持ち、
比較の同一性は文書ではなく digest で守る。現在の挙動は次のとおり(`ui/components/ClubResultAction.tsx`、
`club/bridge.ts`):

- Today の `Play` はそのゲームを**普通の入口で開く**だけで(プレイヤーがデイリーを遊ぶ)、挑戦の盤面は渡さない(§16-3)。
  シェルが覚えるのは、離れたときに Club の挑戦へ戻るための印(`ClubFocus`)だけで、**結果の送り先は決めない**。
- 結果画面の `ClubResultAction` は、デイリーの局なら**自分の局の** `daily` と `boardDigest` を添えて送る
  (§2-2)。サーバは同じ `gameId` + `seed` + `boardDigest` の挑戦に結果を足すので、別の端末の同じ日の局が
  同じ挑戦に集まる。生成器が変わった版の端末のように digest が違えば、その端末の局は**別の挑戦**になる
  (元の挑戦の結果にはならない。§6-3「盤面ごとに挑戦は 1 つ」)。以前の `ActiveChallenge` /
  `isChallengeBoard`(Today から開いた局の digest だけを照合して自動送信し、それ以外は押すボタンに戻す
  分岐)は、ボタンと一緒に 2026-10-02 に無くなった。
- **局を拒む画面は無い。** 以前(spike)は、ゲームが挑戦の盤面を受け取って digest を照合し、
  不一致なら遊ばせず `This challenge was made with a different version of the game` を出していた。
  この経路(`challenge` prop・per-game の club モード・4 つ目の保存枠)は 2026-10-02 に
  出荷前に取り除いた(§16-3)。この約束はゲームの側のもので、2026-11-07 以降も変わらない — ゲームは
  どの局も普通に遊ばせ、デイリーはホームからいつでも遊べる。
- **別の版の盤面の挑戦には `Play` を出さない(2026-11-07)。** ゲームの契約の `validateParams` が
  挑戦の `params` を受け付けない挑戦は、生成器(配り方)を変える前の版の端末が作った盤面である
  (最初の例は 1.8.2 の 104 枚 Spider のデイリー。`{ suitCount }` だけで `layout` が無い)。その挑戦の
  `Play` を押しても開くのは**この端末の**デイリー(別の盤面・別の digest)で、結果は上のとおり別の挑戦へ
  行き、戻ってきた元の挑戦には `Play` が残ったままになる。だから Club の画面だけが次のように振る舞う
  (`club/contract/challenge.ts` の `isCurrentBoard`): `Today` はその挑戦を並べない(契約の葉の約束「形の合わない
  挑戦は Club が並べない」と同じ)。**ただし自分の結果がある挑戦(`mine: true`)は並べる** —
  PRODUCT_PRINCIPLES「自分の記録は、本人が自分で、1 件ずつ消せる」(デイリーの自分の結果を、いつでも、その 1 件だけ)
  を守るためで、Challenge 画面の自分の結果の横の削除がその道になる。`mine` は取り下げた挑戦でも `true`(§5-4)
  なので、消したあともその日のうちは並ぶ(`Play` は無いまま、他の人の結果を読めるだけ)。`Today` の要約で
  「自分の結果があるか」を言うのは `mine` だけで、要求を足さずに分かるいちばん安い印である。Challenge 画面は、
  `Today` から開いても別の道(ゲームから戻る `ClubFocus`)で開いても、`Play` と開示の 1 文を出さず、
  `clubDifferentVersion`(`This challenge was made with a different version of the game.`)を出す。結果はそのまま
  読め、自分の結果は消せる。古い挑戦はサーバに残り、古い版の端末はそこへ送り続ける(サーバは変えない)。

### 6-1. ゲームごとの契約(v1)

```ts
// contract/challenge.ts(club/)と、各ゲームの challenge/contract.ts(§6-2)が共有する形
interface GameChallengeContract<P, F> {
  contractVersion: 1;
  /** サーバから来た params を受け入れるか。壊れていれば null(throw しない) */
  validateParams(raw: unknown): P | null;
  validateFacts(raw: unknown): F | null;
  /** Club 記録の単位(§5-4 の paramsKey)。同じ文字列 = 同じ「モード」 */
  paramsKey(params: P): string;
  /**
   * 任意。表がレベルの帯のゲームだけが持つ(Mahjong Solitaire のレイアウト 10 種):
   * その `paramsKey` が受け持つレベル `[from, to]`、知らない鍵なら null。
   * タイトルが id でなく「Levels 90–100」と呼ぶために使う(下記「タイトルのモード語」)。
   */
  levelRange?(paramsKey: string): readonly [number, number] | null;
  /** 並べ替え: 比較軸 1 つ。`played` は末尾に提出順 */
  order: keyof F;
  /** `asc` = 小さいほど上(時間・手数)、`desc` = 大きいほど上(スコア)。2026-10-02 */
  direction: 'asc' | 'desc';
}
```

**4 群 35 本(2026-10-02)、49 本(2026-11-15、判断 57)**。契約の葉はゲームごとに
`challenge/contract.ts`(§6-2)で、params(表を分けるモード)と facts(結果画面の数字)はそのゲームの
結果画面がすでに出しているものだけを使う。

| 群             | `direction` | ゲーム                                                                                                                                                                                                                                                                                                |
| -------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 時間           | `asc`       | Sudoku / Sudoku 6×6 / Minesweeper / Nonogram / Takuzu / Kakuro / Futoshiki / Crown Grid / Number Path / Shape Regions / Schulte Table / Binary Balance / Box Regions / Quick Math / Memory Match / Mahjong Solitaire / Unblock Puzzle / Loop Puzzle / Bridges / Pipe Link / Make the Target / Tangram |
| 手数           | `asc`       | Water Sort / Sliding Puzzle / Solitaire / Spider Solitaire / FreeCell / Number Match / Hit and Blow(試行回数)/ Light Grid / Color Flood / Chain Territory(勝った局だけ)                                                                                                                               |
| スコア         | `desc`      | 2048 / Block Puzzle / Bunny Hop / Sky Fighter / Number Recall / Yacht / Gin Rummy / Dominoes / Mancala / Reversi(石数)/ Dots and Boxes(箱数)/ Snake / Gem Swap / Bounce Up / Formation Fire / Scopa(自分の得点)                                                                                       |
| 低いほど良い点 | `asc`       | Hearts                                                                                                                                                                                                                                                                                                |

| ゲーム      | `params`                                                        | `facts`(`completed`)                                 | `facts`(`played`) | `order`          | `paramsKey`  |
| ----------- | --------------------------------------------------------------- | ---------------------------------------------------- | ----------------- | ---------------- | ------------ |
| sudoku      | `{ difficulty: 'easy' \| 'medium' \| 'hard' }`                  | `{ elapsedSeconds: int, mistakes: int, hints: int }` | (起きない)        | `elapsedSeconds` | `difficulty` |
| minesweeper | `{ difficulty: 'easy' \| 'medium' \| 'hard', firstIndex: int }` | `{ elapsedSeconds: int, hints: int }`                | `{}`              | `elapsedSeconds` | `difficulty` |
| water-sort  | `{ tier: 'easy' \| 'medium' \| 'hard' \| 'daily' }`             | `{ moves: int, elapsedSeconds: int, hints: int }`    | (起きない)        | `moves`          | `tier`       |

- `int` は 0 以上の整数。`elapsedSeconds` は 0..86400、`moves` / `mistakes` / `hints` は
  0..100000。範囲外は validate が落とす。
- **`facts` は結果画面の `details` と同じ事実**である。ゲームは `ClubResultAction` に
  `details`(共有と同じ、整形済み文字列)と `facts`(構造化)の両方を渡し、
  `facts` の値は `details` の値と同じ変数から作る(`session.elapsedSeconds` /
  `session.mistakeCount` / `session.hintCount` / `session.moveCount`)。ここで数字を
  計算しない。
- `order` は 1 軸だけ。同値は提出順のまま。**順位の数字を付けてよい**(2026-09-30 に
  「付けない」を撤回。PRODUCT_PRINCIPLES「順位表」)。付くのは 1 つの盤面の中の順位だけで、
  挑戦をまたいだ通算・ポイント・称号は無い。2 軸目(Sudoku のミス、Water Sort の時間)は
  表示するが並べ替えに使わない — 「時間は速いがミスが多い」をどう順位付けるかを製品が
  決めた時点で、それは成績の比較ではなく採点になる。
- **タイトルのモード語**(2026-10-02。`Sudoku · Hard` の `Hard`)。`paramsKey` は表を分ける鍵であって
  画面の言葉ではないので、そのまま見せない。ランキングの表(§16-2)・Today の挑戦(§9)・
  Challenge の題は、`club/ui/common.tsx` の `modeLabel(gameId, key, t, daily)` が**ゲームごとに**
  読む。返り値 `null` は「モード語なし」(題はゲーム名だけ)。規則は上から:
  (a) `standard` / `daily` → `null`。
  (b) 契約が `levelRange` を持つゲーム(Mahjong Solitaire)→ デイリーなら `null`(帯はデイリーの盤面に
  ついて何も言わず、題の `Daily` が呼ぶ)、そうでなければ `Levels 90–100`(`clubTier_levels`)。
  (c) CPU 対戦の Gin Rummy / Hearts / Mancala / Reversi の `easy` / `normal` / `hard` → そのゲームの
  難易度の語(`clubTier_cpuEasy` / `clubTier_cpuNormal` / `clubTier_cpuHard`)。
  (d) Dots and Boxes の `small` / `medium` / `large` → `3×3` / `4×4` / `5×5`(盤の大きさで、難易度ではない)。
  (e) Quick Math のトラック → ゲームの帯の語(`clubTier_qm*`)。同じ形で(2026-11-15、判断 57)、Snake の速さ
  `slow` / `normal` / `fast` → `clubTier_snakeSlow` / `clubTier_snakeNormal` / `clubTier_snakeFast`、Bounce Up の
  足場の幅 `normal` / `wide` → `clubTier_bounceUpNormal` / `clubTier_bounceUpWide`、Chain Territory の CPU の強さ
  `easy` / `normal` / `hard` → `clubTier_chainEasy` / `clubTier_chainNormal` / `clubTier_chainHard`(どれもゲーム
  自身の語の写し。§11。Chain Territory は CPU 対戦だが、(c) の語ではなく自分の語を使う)。
  (f) Schulte Table の `5x5-odd-then-even` → `5×5 · Odds, then evens`(大きさ + 順序、`clubTier_ascending` /
  `clubTier_descending` / `clubTier_oddThenEven`)。
  (g) それ以外: `easy` / `medium` / `hard`、Hit and Blow の `normal`(`clubTier_normal`)、Solitaire の draw、
  Spider の suit 数、`NxN` → `N×N`。どれにも当たらない値は**書かれたまま**出る(未完成が見える)。
  Gem Swap の `easy` / `normal`(宝石 5 種 / 6 種。ホームの切り替えが添える Easy / Normal)もここで読む
  (汎用の語で、ゲームの語の写しではない。2026-11-15、判断 57)。
  契約に値を足したら語も足す: `titles.test.ts` は全契約(2026-10-02 に 35 本、2026-11-15 に 49 本)の
  全値の表を持ち、素の語が残る値と、契約の葉にある値の数と合わない表を落とす。
  **LP(pixapps-landing の `public/simple-games/index.html`)も同じ語で表の見出しを出す**(日英。
  `club-mode-labels:begin` / `end` の区間がこの規則と `clubTier_*` の ja / en を写して持つ)。別のリポジトリなので
  テストではつながらない: `clubTier_*` の語・この規則・契約の値を変えたら、LP のその区間と `tests/ui.test.js` も直す。

#### 5 本の先行版で加える記録（2026-12-31）

記録の契約を 49 本から 52 本へ、同じ盤面のデイリーを 27 本から 29 本へ広げる。
API v1 の本文、同意、再送、削除、同値の扱いは共通仕様のまま。一般配布版で
先行タイトルを開くことはできない。

| ゲーム | `params` | 結果画面の `facts` | 比較軸 | 記録の単位 |
| --- | --- | --- | --- | --- |
| `koi-koi` | `{ rounds: 3 / 6 / 12 }` | `{ score, cpuScore }` | `score` 降順 | CPU 戦の全局終了時だけ。`rounds-3`、`rounds-6`、`rounds-12` を各言語の局数で表示 |
| `shisen-sho` | `{ size }` | `{ elapsedSeconds, hints }` | `elapsedSeconds` 昇順 | 通常は横×縦の大きさ別。デイリーは Today |
| `mini-golf` | `{}` | `{ score }` | `score` 昇順（罰打込みの打数） | デイリーの Today のみ。`daily` は題に重ねて出さない |

- こいこいは途中の「勝負」、流局や各局の確認では送らない。対局全体の自分と CPU の合計点を
  結果画面のとおり扱う。勝敗で送信を分けない。札、手順、途中の役は送らない。
- 四川省の `size` は `4x4`、`4x5`、`4x6`、`5x6`、`6x6`、`6x7`、`6x8`、`7x8`、`8x8`。
  表示は既存の「4×5」等。所要時間は結果画面と同じく最低 1 秒。ヒント回数は順位に使わない。
- ミニゴルフは通常のホールをまとめると短いホールの 1 打に値が集中するため、通常の自己ベストは端末に残す。
  日替わりだけ、同じ日の同じホールで少ない打数を比べる。四川省とともに端末の日付を使い、
  初期配置（四川省は寸法と行順の牌、ゴルフはティー、カップ、壁、地形、パー）から §6-4 の
  `sz1:`、`mg1:` を作る。プレイ中の配置や成績からは作らない。
- 将棋は勝敗を競い、九路盤は終局時の死に石の確認で地が変わる。どちらも対 CPU の順位表を作らない。
  こいこい、将棋、九路盤、ミニゴルフのクラブ対人戦は
  [オンライン対戦の契約](club-online-play.md)で扱い、上の個人記録を兼ねない。

### 6-2. ゲーム側の対応 — レジストリの `challenge` と、シェルが覚える挑戦

対応ゲームが持つのは 1 つだけ。**そのゲームの中**に置き、シェルはレジストリ経由でしか触らない。
ゲームは挑戦を受け取らない(`GameRootProps` は `onExit` と `entry` のまま。2026-10-02、§16-3)。

1. **`games/<id>/challenge/contract.ts`** — §6-1 の `GameChallengeContract` の実装。
   `storage/keys.ts` と同じ **import ゼロの葉**で、レジストリが同期 import して
   `GameDefinition.challenge?: GameChallengeContract<unknown, unknown>` として公開する。
   葉にする理由も同じ — `club/` が Challenge 一覧を描くときに params の妥当性と
   `paramsKey` が要り、そのためにゲームのチャンクをロードしたくない。
   `src/test/importBoundaries.test.ts` 規則 3 と同じ「import ゼロ」の検査を足す。
2. **シェルが覚える挑戦への戻り道** — Today の `Play` を押すと、シェルはどの Club のどの挑戦かを
   `ClubFocus` として持ち、ゲームはふつうの入口で開かれ、プレイヤーがそのデイリーを遊ぶ。ゲームは
   Club の id を知らない。`ClubFocus` は、そのゲームを離れたときに Club のその挑戦の画面へ戻るためだけにある
   (結果の送り先には関わらない。§2-2)。
3. **結果画面**: どの局の結果画面でも、`ClubResultAction` は結果を自動で送り、状態 1 行を出す(§2-2)。
   Today から開いた局も、ホームから開いたデイリーも同じ扱いである。局はそのゲームの普通の局なので、統計・
   自己ベスト・レベル進行・レビュー計数は普通の局と同じに扱われる(Challenge 用の別扱いは無い)。

### 6-3. Challenge は終わった 1 局から作る — 2026-10-02 以降はデイリーだけ、自動で

#161 の「誰かが Challenge を作る」を、**フォームでもボタンでもなく、終わった 1 局の自動送信**に置く。
**2026-10-02 に、全員同じ盤面のデイリー以外の局は Challenge にせずランキング(§16)へ送ることにし、
同じ日に送信を自動にした**(判断 37〜41)。

- 結果が現れると、`ClubBridge.sendResult` が行き先を **1 回だけ**決める(§2-2): `daily` が文字列で
  `boardDigest` が null でなければ **デイリー**(`POST /challenges` に `daily` を付けて 1 回)、そうでなければ
  `outcome: 'completed'` を**ランキング**へ(`POST /rankings/results`、§16)。`played` はどこへも送らない。
  作成者の結果が最初の Result になる。
- 理由: (a) 盤面を生成せずに Challenge を作る経路(seed だけ決めて digest を計算するためにゲームの
  ロジックを `club/` から呼ぶ)が要らなくなる — digest は遊んだ局が既に持っている。(b) 「自分がまだ
  遊んでいない盤面を人に出す」形が無くなり、Challenge は常に「私はこうだった、あなたは?」になる。
- (2026-10-02 まで Club の画面に在った `New Challenge` は無くなった — §9。フリープレイの局は
  ランキングへ送る。)
- **1 人 1 回、最初に完了した結果が数える**: 1 つの Challenge に対する Result は member あたり 1 つで、
  最初に**完了した**(`completed`)結果が数える。解答を見たあとに同じ盤面を遊び直しても同じ挑戦ではない。
  `played`(負け・行き止まり)は**送らない**ので、失敗した 1 回が挑戦を黙って確定させることは無い
  (リードの設計注記。§14 末尾)。2 回目の完了はクライアントが送っても(キューは書いてから送る。§4-2)サーバが
  `409 already_submitted` を返し、クライアントはこれを**届いたのと同じ**(`already`)に数える。同じセッションの
  再描画では指紋で二度送らない。デイリーは今日の 1 問だけ(2026-10-02)で、`Today` も端末の今日の挑戦だけを並べる。
  - **自分の Result を消すと、その挑戦には二度と送れない**(2026-10-02、判断 42。`DELETE /challenges/:id/results/me`)。
    サーバは取り下げた印を残し、以後の送信を `409 already_submitted` で断る。クライアントはこれを**届いたのと
    同じ**(`already`)に数える(消した記録が戻ってこない)。**「最初に完了した結果が数える」は変わらない**:
    消すことは「その日の挑戦から抜ける」ことで、取っておいて送り直す手段ではない。ランキングの行は別で、
    消しても次の局がまた入る(§16-1)。
  - 帰結: 参加している間は、**最初に遊び終えたデイリーの結果がそのまま確定する**。良い結果になるまで
    取っておいて送り直すことはできない。**この点は、参加の画面ではまだ言っていない**(§7-4。参加の
    画面の文言 `clubAutoSendDisclosure` は「遊び終えた結果が自動で送られる」までで、デイリーの確定には
    触れない)。言うなら新しい(または広げた)高リスクの文言になり、オーナーの文言確認と門が要る
    (§14 末尾の「未決」)。
- **全員同じ盤面のデイリーは、すべて Today へ**(2026-10-02、判断 40)。次の **21 本**: Sudoku / Nonogram /
  Takuzu / Futoshiki / Kakuro / Crown Grid / Number Path / Shape Regions / Binary Balance / Sudoku 6×6 /
  Box Regions / Solitaire / Spider Solitaire / FreeCell / Mahjong Solitaire / Memory Match / Sliding Puzzle /
  Number Match / Quick Math / Schulte Table / Water Sort。**2026-11-15 に次の 6 本を足して 27 本**(判断 57):
  Unblock Puzzle / Loop Puzzle / Bridges / Pipe Link / Make the Target / Tangram。この 6 本はデイリーを `Today` へ、
  フリープレイを難易度別の表へ送る(Crown Grid / Box Regions と同じ)。Tangram のデイリーは Medium の 12 図形の
  1 つでフリープレイでも遊べ、12 日ごとに決まった順で戻るが、その日の盤面は全員同じなので入る(判断 57)。
  2026-12-31 に四川省とミニゴルフのデイリーを追加し、内部版の対象は 29 本になった。
  各ゲームは `game/challenge.ts` に
  `boardDigest` / `boardDigestOf(session)`(接頭辞 + 契約版 + `:` + 8 桁 hex。§6-4)を持ち、結果画面が
  `daily` と `boardDigest` を渡す。Solitaire(1 枚 / 3 枚めくり)と Spider(1 / 2 / 4 スート)は
  **版が digest に入る**ので、版ごとに別の挑戦になる。Water Sort のデイリー(6 色・均等な混ぜ)はティアに
  一致しないので、契約の `validateParams` が `{ tier: 'daily' }` を受け入れ、Today へ送る。ティアの門
  (`challengeTierOf`)はランキングのためだけに残る。
- **例外 — Minesweeper と Number Recall のデイリーはランキングの表に残る**(リードの設計注記。§14 末尾。
  オーナーの確認はまだ無い。判断 29「デイリーの結果はランキングに入れない」への**例外**)。この 2 本の「デイリー」は全員同じ盤面ではない: Minesweeper は初手で
  地雷が変わり(§6-0)、Number Recall はやり直すたびに別の配置が配られる。同じ盤面でないものを `Today` の
  「同じ盤面の順位」に載せると、その約束が嘘になる。だから `daily` を付けず、その難易度の通常の局として
  ランキングへ送る(§16)。
- **盤面ごとに挑戦は 1 つ**(2026-10-02、§15-2)。同じ `gameId` + `seed` + `boardDigest` の
  挑戦が生きていれば、`POST /challenges` は新しく作らず、送った人の結果をそこへ足す
  (`200`。§5-4)。理由: デイリーは日付から seed を導くので世界中で同じ 1 盤面になり、
  送った人全員が 1 つの挑戦に集まる — それが Public の順位表である
  (PRODUCT_PRINCIPLES「順位表」)。新しいモードも、サーバ側の盤面生成も要らない。Private でも同じ(友人 2 人が同じデイリーを送れば 1 つ)。
- **`daily` の印**は、結果画面が、その局がデイリーで、かつ**そのゲームのデイリーが全員同じ盤面**のとき
  だけ付ける(`ClubResultAction` の `daily`、`POST /challenges` の `daily`)。上の 29 本(2026-10-02 は
  21 本)が付け、Minesweeper と Number Recall は付けない。Club の画面は端末のローカル日付で
  `GET /challenges?daily=` を引き、`Today` に並べる(§9)。

### 6-4. `boardDigest`

- 形: `<ゲーム接頭辞><契約版>:<8 桁 hex>`(`sd1:9f3a1c07` / `ms1:…` / `ws1:…`)。
- 計算はゲームの **Pure TypeScript**(`game/`)で、盤面の正規化文字列(Sudoku: givens
  の行優先 81 文字。Minesweeper: 初手適用後の地雷 bit 列。Water Sort: 初期チューブの
  文字列形 — いずれも golden テストが既に使っている文字列形)を、そのゲームの
  `game/rng.ts` にある xmur3(32 bit。Sudoku / Minesweeper は `hashSeed` として export
  済み、Water Sort は同じ 1 行の export を足す。2026-10-02 に `Today` へ加わった他の 19 本も
  同じ 1 行を足した。2026-11-15 に加わった 6 本(判断 57)も同じ `hashSeed` を使い、無ければ同じ
  1 行を足す。export は列を変えない)に通す。新しい依存も共通ユーティリティも要らず、`games/*/game/` の
  import ゼロの規則を破らない。
- 32 bit で足りる — これは改竄対策ではなく**版ずれの検出**であり、偶然の一致は
  比較の意味を損なわない。
- サーバは文字列として保存・照合するだけで、計算しない(§0「決めないこと」)。

## 7. 招待 — URL / QR / Web からの参加

### 7-1. URL

```text
https://<endpoint>/join#invite=<inviteToken>
```

- token は **fragment** に置く。fragment はブラウザがサーバへ送らないので、HTTP の
  ログとリファラに残らない。
- サーバは `/join`(末尾スラッシュ無し)で Web ビルドの `index.html` を返す。
  `/join/` は `/join` へ redirect する — Web ビルドは `base: './'` なので、
  `/join/` で開くと `./assets/` が `/join/assets/` に解決して壊れる。
- Web ビルド側(`app/clubGate.ts` の `takeInviteFromLocation`)は `location.pathname` が `/join` で終わり、hash に
  `invite=` があれば招待と読む。読んだら `history.replaceState` で fragment を
  **即座に消す**(参加の前でも)。token が住所欄・履歴・ブックマークに残らないため。
- pixapps.ai の Web 版(`/simple-games/play/`)にはこの経路は存在しない
  (`/join` が無い)。`app/webRoute.ts` の `?game=` の契約は変わらない。
- アプリが入っている端末では、PixApps の `https://club.pixapps.ai/join` はアプリで開く
  (Android App Links / iOS Universal Links、2026-10-24)。アプリは起動 URL と `appUrlOpen` から
  同じ規則で招待を読む(`app/clubGate.ts` の `inviteFromAppLink`)。詳細は
  [managed-clubs.md](managed-clubs.md) §7。
- 招待 URL の解析は pure function(`inviteFromHref(href): { endpoint, token } | null`)
  で、endpoint は URL の origin。§4-1 の https 規則をここでも適用する。

### 7-2. QR と共有

- Owner / Member が招待を渡すのは Club の画面の `Invite`(§9)。共有シート(
  `services/share/share.ts` と同じ梯子)で URL を渡すか、**QR を画面に描く**。
- QR は**読まない**。カメラ権限を足さない(`check-principles.sh` §4 の許可リストは
  INTERNET / BILLING のまま)。相手は OS のカメラで読み、ブラウザで開く。描画は
  依存ゼロの Canvas 2D(`services/share/card.ts` と同じ道具立て)で、`club/` の中に置く。
- 招待 URL は Owner が `POST /invite` で作り直せる。作り直すと前の URL は無効
  (`409 invite_expired`)。Owner リンク(§8-3)も同じ形の URL だが、**1 回使えば
  無効**で、24 時間で期限が切れる。開いた端末は `role: 'owner'` で参加する。

### 7-3. どこで参加できるか

**v1.4.0 では、招待リンクでの参加は隠す**(判断 44)。Private Club House の入口(`Create my Club` を含む)は
次の版で、招待リンクはその Private のためのものだから。次の表のうち**招待 URL をブラウザで開く行と、
設定から招待 URL を貼る行は、v1.4.0 には無い**(下の「v1.4.0 で隠すもの」)。Public への参加の 2 行だけが
ある。コードは残し、**1 つの定数 `PRIVATE_CLUBS_ENABLED`(v1.4.0 は `false`)**で切る — 次の版で `true` に
するだけで戻る。

**2026-11-14(判断 56):** Private の Host 導線を作らないと決めたので、「次の版で `true`」の予定は取り消した。
`PRIVATE_CLUBS_ENABLED` は `false` のまま据え置く。Managed の招待は、この定数とは別に開いている
(managed-clubs.md §7)。

| 経路                                                             | できること                                                                                                                                                             |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 招待 URL をブラウザで開く(SharedHost の Web)                     | nickname → `Join and Play`。**インストール不要**。同じ origin なので CORS の問題が無い                                                                                 |
| アプリの設定 > Advanced > `Club House` > 参加                    | 招待 URL を**貼り付ける**(`inviteFromHref` で endpoint と token を読む)→ nickname → 参加                                                                               |
| アプリ / Web 版の `Play together` > `Join the Public Club House` | 開示(ニックネームと結果が公開される)→ nickname → `POST /join { nickname }`。endpoint はアプリが名前で知る唯一のもの(`club/public.ts` の `PUBLIC_CLUB_ENDPOINT`。§15-1) |
| pixapps.ai の Web 版の `Play together`                           | Public への参加(上の行)と、「招待リンクを開いてください」の説明、Host になる導線(§8。判断 56 で作らない)。任意 endpoint への直接接続は無い                             |

**v1.4.0 で隠すもの**(`PRIVATE_CLUBS_ENABLED === false` のとき。`Coming Soon` の予告も**置かない** —
PRODUCT_PRINCIPLES が Coming Soon を採らないのは Club House の中でも同じ。判断 44):

- Discover 画面(接続 0 件)の `Join with an invite link`(貼って参加)と、All Clubs の `Join another Club`
  のうち招待リンクの経路。
- 持ち主の Club の画面の `Invite`(招待 URL・QR・作り直し。§7-2、§9)。
- **Web 版の招待 URL**(`/join#invite=…`): `app/clubGate.ts` の `takeInviteFromLocation` が**読まない**
  (fragment を消す処理は残す — token を住所欄・履歴に残さない。参加画面は出ない)。
- 残るのは Public への参加と、すでに参加している Club の使用(Settings の改名と、自分の記録の横の削除ボタンを含む)。サーバの
  `POST /join { inviteToken }` と契約(§5)は変わらない。

テストは `PRIVATE_CLUBS_ENABLED` の**両方の値**を通し、隠れている経路にも網羅を残す。

アプリが招待 URL を直接受け取る経路(App Links / Universal Links)は作らない
([../WEB_VERSION.md](../WEB_VERSION.md)「URL」の判断のまま)。招待された人の最短経路は
ブラウザで、アプリは後から同じ URL を貼れば同じ Club に入れる(別の member として。
§4-1。v1.4.0 では招待リンクの経路そのものを隠す)。

### 7-4. Join の画面(SharedHost の Web)

```text
Join Suzuki Family

While you're in this Club, every game you finish sends its result
(time, moves, score) here automatically.          ← 開示が先(下)

Nickname
[ Ken ]

[ Join and Play ]

Simple Games by PixApps
```

- **開示は参加の 3 経路すべてに出す**(Public、貼った招待リンク、招待 URL を開いた参加)。文言は
  `clubAutoSendDisclosure`(高リスクキー。§11): 「参加している間は、遊び終えた結果(時間・手数・スコア
  など)がこの Club に自動で送られます」。ボタンを無くした(§2-2)ので、**結果が送られることへの同意は
  この画面だけにある** — Private の招待参加にも置く(以前は Public の `clubPublicDisclosure` だけだった)。
  Public はこれに加えて `clubPublicDisclosure`(ニックネームと結果が公開される)を出す。
- **この開示を見ずに作られた接続は、送らない**(自動送信より前に参加した端末。§4-1 の `autoSend`)。
  その接続の Club の画面の上に同じ文言と 1 つのボタン(`clubAutoSendAccept`)の箱が出て、押すと
  開示に同意したことになり、そこから送り始める。
- 約束の範囲: 送られるのは**参加したあとに遊び終えた**結果だけ(参加前の局は決して送られない)、
  対応するゲームのものだけ(§6-1)、結果画面が表示した事実だけ(§5-5)。`Disconnect this device`(§8-5)で以後の送信が止まる。

- **同じ端末で同じ Club へ入り直すと、同じメンバーに戻る**(判断 43)。参加の画面は `POST /join` の前に、
  その endpoint の `departed`(§4-1)を見る:
  1. 見つかったら、その member token で `GET /club` を呼ぶ。**生きていれば**(200)、`connections` へ戻し
     (`autoSend: true` — 開示はこの画面が出している)、`departed` から外す。同じ member id・同じ記録・
     Owner なら Owner のまま。入力した表示名がサーバのものと違えば `PATCH /me` で変える(**名前は入り直す
     ときに変えてよい**)。
  2. **401 / 404**(持ち主に外された、Club が作り直された)なら、その `departed` を捨てて、普通の
     `POST /join`(新しいメンバー)に進む。
  3. **ネットワークの失敗**は、今までの参加の失敗と同じ 1 行を出し、何も変えない(`departed` も残す)。
  - 見つからなければ今までどおり `POST /join`。
  - **できないこと**(device id もアカウントも無いので): アンインストール・`Reset Local Data`・別の端末
    では、端末が「同じ人」だと分からず、**入り直しは新しいメンバー**になる。古いメンバーの記録はサーバに
    残るので、本人が避けたいなら**切断の前に自分の記録を 1 件ずつ消す**(§9。ランキングの行・デイリーの結果それぞれの
    削除ボタン)。
- Club 名は `GET /health` では返さない(招待 token の妥当性を確かめる前に名前を
  出さない)。`POST /join` の応答で初めて表示する。画面は最初「Join a Club」と出し、
  参加後に名前が入る。
- 参加後はそのまま Club の画面(§9)。Web 版の Core(全ゲーム)は同じページに
  全部入っているので、Challenge を押せばそのまま遊べる。
- brand の一行(`Simple Games by PixApps`)は残し、インストールの壁は作らない
  (#164「install wall にしない」)。アプリの案内は Web 版の既存のカード
  (`ui/components/WebAppStoreCard.tsx`、コレクションホームの常設カード)のままで、
  Shared のために増やさない。

## 8. Host になる — 説明画面・Setup Key・claim・Hosting

**2026-11-14(判断 56): 8-1〜8-4 の Host 導線(入口・説明画面・Setup Key と claim・Owner リンク・
Hosting)はアプリに作らない。** 作らなかった設計の記録として残す。8-5 の切断は実装済みで、今の契約である。
サーバ側の `POST /claim` と `GET` / `PATCH /hosting`(§5-3)は、self-hosted の契約として変えない。

### 8-1. 入口

設定 > Advanced > `Club House` > `Create my Club`(2-1)、`Play together` >
`Create a Club`(2-3)、Club の画面の末尾の `Create your own Club`(§13-3)。
3 つとも同じ説明画面へ来る。

### 8-2. 説明画面(お金の informed consent。削らない)

英語原文(§11 の高リスクキー):

```text
Create your own Club

Your Club runs on a server in your own hosting account.

• A hosting account is required.
• Hosting may cost money while the server exists.
• You manage and delete the server yourself, in the hosting provider's dashboard.
• Disconnecting Simple Games from the Club does not delete the server.

[ Continue ]
```

- 事業者名(Railway)は文言に**書かず**、`Continue` の先の URL(`club/` の定数
  `HOSTING_TEMPLATE_URL`)だけが事業者を知る。事業者が変わっても 14 言語の文言を
  直さない。
- `Continue` はこの説明の下にだけある。金額は書かない(未計測の数字を約束にしない。
  PRODUCT_PRINCIPLES「Railway 実コストを未計測のまま固定額として宣伝していない」)。
- `Continue` が開く URL は 1 つ: いま居る Club の Owner が referral リンクを置いて
  いれば(§8-4)**それ**、無ければ PixApps の template リンク `HOSTING_TEMPLATE_URL`。
  前者のとき `Continue` の**下**に 1 行:
  `Opens the provider through <nickname>'s link.` — 金銭の文言はこれ以上出さない
  (「稼げる」を言わない)。URL は加工せずそのまま開く(§8-4)。

### 8-3. Setup Key と claim

```text
Simple Games                                  SharedHost(事業者上)
  Create my Club
  → Setup Key を生成(256 bit)、sg.club とは別に一時保存
  → Continue(template URL を開く。Setup Key はクリップボードへ)
                                              template deploy: 環境変数 CLUB_SETUP_KEY に貼る
                                              deploy → 公開 URL
  ← 「デプロイが終わったらサーバの URL を貼る」
  endpoint 入力 → GET /health(疎通)
  → POST /claim { setupKey, nickname, clubName? }
                                              hash 照合 → owner member 作成 → Setup Key 失効
  ← memberToken(role: 'owner')→ sg.club へ
```

- Setup Key は **claim 1 回専用**。claim が成功した瞬間にサーバは hash を使用済みに
  し、端末も一時保存を消す。同じ Key の 2 回目は `409 setup_key_used`。
  **再設定はできる**: 事業者のダッシュボードで環境変数 `CLUB_SETUP_KEY` に新しい値を
  置けば、サーバはもう 1 回だけ claim を受け付ける(使用済みの値は hash で覚えていて
  再利用を断る)。これが「Owner の端末をすべて失った」ときの復旧経路で、ダッシュボード
  に入れる人 = サーバの持ち主、という事実だけを根拠にする。
- Setup Key を Simple Games が発行する理由は、利用者が「秘密を作って貼る」以外の
  技術操作をしないで済ませるためで(#161「Setup / Claim flow」)、Simple Games が
  そのサーバに対して持つ権限はこの 1 回の claim だけである。**事業者の API token を
  Simple Games に保存しない**。事業者側の project を Simple Games から操作する経路は
  一切作らない。
- claim の前に `GET /health` で `X-Club-Api` を見る。知らない版なら止める(§10)。
- **Owner の端末は複数持てる**(2026-09-09、製品オーナーの判断)。足し方は
  **Owner リンク**: Owner の端末で `POST /invite { role: 'owner' }` → 1 回限り・
  24 時間の URL(§7-2)を、自分の別の端末で開くか、共同で管理したい人に渡す。開いた
  端末は `role: 'owner'` の member として参加し、以後は Setup Key も元の端末も要らない。
  Owner の token 自体は配らない — 配るのは「Owner になれる 1 回の入口」である。
  サーバにとって「同じ人の 2 台目」と「別の人」は区別できず、区別しない(アカウントが
  無い)。
- 上限は 2 つ: 1 つの Club の Owner は **5 人(端末)まで**(`409 too_many_owners`)、
  1 端末の接続は 10 件まで(§4-1)。Owner が増えるほど「誰が消せるか」が広がるので
  少なく保つが、1 台に縛らない。
- Owner は Owner を外せる(`DELETE /members/:id`)が、**最後の 1 人は外せない**
  (`409 last_owner`)。最後の Owner が端末を失ったときの復旧は上の Setup Key の再設定。

### 8-4. Hosting(Owner の画面)

```text
Hosting

Server: Online            ← 直前の GET /hosting が通ったかどうか。常時監視ではない
Last activity: Sep 7, 2026

[ Manage server ]          ← hosting.manageUrl を外部ブラウザで開く(openExternal)
[ Add an Owner device ]    ← POST /invite { role: 'owner' } → Owner リンクを共有シート / QR で(§8-3)
Referral link  [ none ]    ← PATCH /hosting。任意。無くても同じ UX

To stop future hosting usage, delete the server in your hosting provider's dashboard.
Hosting costs are paid to the provider and depend on usage.
```

**Referral link は Host 自身のもの。** 事業者が利用者ごとに発行する referral リンクを、
Host が自分の事業者アカウントで取得し、ここに貼る。使われるのは 1 か所 — この Club の
Member が `Create your own Club`(§13-3)を選んだときの説明画面の `Continue` である
(§8-2)。つまり **子の Host は親の Host のリンクで事業者へ行き**、子の Host が自分の
Club に自分のリンクを置けば、孫は子のリンクで行く。親のいない最上位の Host だけが
PixApps の template リンク(`HOSTING_TEMPLATE_URL`。事業者の制度上 PixApps 自身の
referral を含み得る)で行く。Simple Games が持つのはこの「1 段上のリンクを 1 回開く」
だけで、リンクの中身を加工しない・親子関係を保存しない・段数を数えない・報酬を
表示しない(PRODUCT_PRINCIPLES「紹介」)。referral の制度が無い事業者でも同じ画面が
同じに動く — 行が空のままになるだけである。

- `Server: Online` は画面を開いたときの 1 回の結果で、定期確認は無い。
- **通知しない**。使われていないサーバについて、Push・催促・バッジ・定期削除の案内を
  出さない。Owner が Club の画面を開いたとき `Last activity` を見られるだけ。
- Simple Games からサーバ / project を削除する API は実装しない(理由は #161 と同じ:
  事業者の credential を持たない。削除は低頻度の管理操作で、事業者の UI が安全)。

### 8-5. Disconnect と Delete を分ける

Club の設定(§9)に `Disconnect this device`。文言(高リスクキー):

```text
Disconnect this device
Stops this device from connecting to Suzuki Family. The server keeps running,
and the others can still play. To stop hosting usage, delete the server in your
hosting provider's dashboard.
```

最後の 1 文(`clubDisconnectHostingNote`)は、**自分で建てた Club の Owner にだけ**出す
(2026-10-02)。メンバーにも、Public Club House の参加者にも、削除するサーバも費用も無い —
以前は 1 つのキーで全員に出しており、Public のメンバーに「ホスティング事業者の管理画面で
サーバを削除」と言っていた。

切断は**以後の自動送信を止める**(`connections` から外すので、次の結果は送られない)。その Club 宛ての未送信の結果は
捨てる(§4-2、§10)。**すでに送られた記録はサーバに残り、メンバーとしての登録も残る**(判断 42 — 切断と記録の
削除は別のもの)。**切断した Club の資格は端末の `departed`(§4-1)に残り、同じ Club へ入り直すと同じメンバーに
戻る**(§7-4。名前は入り直すときに変えてよい)。記録を消したい人は、**切断の前に、自分の記録の横の削除ボタン**
(ランキングの行・デイリーの結果。§9)を使う。**全部を一度に消すボタンは無い**。**アプリは今、「記録が残る」「入り直すと戻る」を切断の文言では言っていない**
(`clubDisconnectBody` は「この端末の接続を止める。サーバは動き続け、他の人は遊べる」までで、
送った結果が残ることには触れない)。言うなら `clubDisconnectBody`(高リスクキー)の原文を直すことになり、
14 言語の承認が失効して門を通し直す — 公開の説明(プライバシーページ、§13-6)が先にそれを言う。

Owner が Disconnect しても、サーバは動き続ける。切断は端末側だけの操作で(`sg.club`
から接続を消す)、サーバの member は残る — Members の一覧に居続け、他の Owner が
外せる。Owner の端末が切断するときは、直前に `GET /club` で他の Owner が居るかを見て、
**自分が最後の Owner なら** 1 文を足す: `This is the only Owner device. Add another
Owner device first, or reset the setup key in your hosting provider's dashboard to
claim the Club again.`(§8-3)。確認すれば切断できる — 端末を手放す人を止めない。

## 9. Club の画面 — 情報設計

`club/ui/`。すべて `club/` の中で、Core の画面は §2 の 3 つ以外変わらない。

### 一覧を移動するときの扱い(2026-12-18)

見出しと戻る操作を残し、`.club-body` の中だけをスクロールする。画面を進めると
見出しに、戻ると元のボタンにフォーカスを移す。折り返しで見出しの高さが変わっても
本文の上端からの位置を合わせる。戻り先が後から届く場合は、既に別の場所に
移った人のフォーカスを奪わない。履歴は画面を開いている間だけ保持し、入力内容や鍵を
保存しない。Android の戻る、Escape、見出しの戻るで、同じ編集確認を通る。
確認中は `ScreenFrame` の見出しと本文を `inert` にする。ダイアログはその両方の外に置き、
キャンセル後は操作したボタンに戻す。

文字の入力中は本文だけをスクロールし、入力欄がキーボードや保存ボタンに隠れないようにする。
キーボードが画面の上に重なる場合は本文との重なりだけを差し引き、
画面自体が縮む場合は同じ高さをもう一度引かない。Web 版で下端の広告の上に
1 行ほどしか残らない場合は、見出しと本文を左右に並べる。ピンチ拡大には介入しない。

- 公開クラブは取得済みの一覧から名前で絞り込める。入力は送信しない。続きの取得に
  失敗してもそれまでの結果を残し、同じ続きから再試行する。参加画面から戻っても
  絞り込みと読んだ位置が残る。
- 招待リンクの手入力中は照会しない。確定したリンクを変えたら以前の確認は引き継がない。
  オーナーがリンクを更新した後に応答が途切れた場合は古いリンクを隠し、現在のリンクを
  取り直す。コピーは本人の操作で行い、使えない環境ではリンクを選択できる。
- メンバーは明示的に続きを開いた時だけ追加で取得する。名前検索は設けない。
  同じ名前が並んでも、編集・削除・失敗の案内を操作した行に表示する。ランキングの
  再読み込みやタブ移動では、前の画面の応答で今の一覧を置き換えない。

### 入口(`ClubRoot`)

`entry: 'settings' | 'home' | 'discover' | 'invite'` で最初の画面が決まる。

- 接続 0 件: `Join the Public Club House`(§15-1)/ `Join with an invite link`(招待 URL を
  貼る)/ `Create my Club`(§8)。
  `entry: 'invite'` なら §7-4 の Join 画面。
- 設定の入口で参加済みの場合は、ランキングを読み込まずに「あなたの名前を変える」と
  「この端末を切断」の画面を開く。複数の Club に参加していれば、先に一覧から選ぶ。
  戻ると、一覧から来た場合は選んだ行へ、直接来た場合はアプリ設定の Club House 行へ戻る。
  ホームのクラブ名からは従来どおりその Club のランキングを開く。
- ほかの入口で接続 1 件: その Club。
- 接続 2 件以上: **All Clubs** — Club 名の一覧だけ(件数・未読・バッジ無し)、末尾に
  `Join the Public Club House`(Public に未接続のときだけ)、`Join another Club`、
  `Create your own Club`(§13-3)。
- **v1.4.0 では招待リンクの経路を出さない**(`PRIVATE_CLUBS_ENABLED === false`。§7-3、判断 44):
  `Join with an invite link` / `Join another Club` の招待リンクの経路 / `entry: 'invite'` / 持ち主の
  `Invite` は無い。Private の入口(`Create my Club`、`Create your own Club`)は §14 判断 19 のとおり
  次の版。予告(`Coming Soon`)も置かない。
  **2026-11-14(判断 56)で、Private の入口は作らないと決めた。** Club を作る入口は
  Managed のオーナーの入口(UI の `Owner space`。managed-clubs.md §4「無料 Trial の開始」・§7)。
  招待リンクの経路(`Join with an invite link`・`Join another Club`・`entry: 'invite'`・持ち主の `Invite`)は、
  Managed の Club については在る。閉じているのは自前の Club のものだけ。

### Club

```text
Suzuki Family                                  [Invite] [Settings]

Your rankings                                  ← 自分が入っている表だけ(§16-1 `GET /rankings/mine`)。無ければ節ごと出ない
  [▦] Sudoku · Hard      #3 · 24 entries  4:31   0:33 to the next rank
Today                                          ← その日のデイリー(§6-3、内部版 29 本。2026-10-02 は 21 本)。無い日は節ごと出ない
  Sudoku · Hard · Daily                        12 played
Rankings                                       ← ゲーム単位の棚(§16。2026-10-10)。ホームと同じカテゴリ見出しとタイル
  Logic
  [▦ Sudoku] [▦ Crown Grid]                    ← 押すとそのゲームの表(全モード、§16-2)
  Cards
  [♠ Solitaire] [♠ FreeCell]
Members                           18 人  ›   ← 1 行。押すと Members 画面(§9「Members」)
Hosting                                        ← Owner だけ(§8-4。判断 56 で作らない)
```

(2026-10-02 まで在った `Challenges` / `Played` / `New Challenge` / `Records` は、デイリー以外の
局が Challenge にならなくなったので消えた。`Records` は各表の 1 位として `Rankings` に居る。)

- **Today** はその日(端末のローカル日付)の `daily` の印が付いた挑戦(`GET /challenges?daily=`、
  §6-3)。順位は Challenge の中にある。この端末で遊べないゲームの挑戦（先行版のみの収録など）と、
  そのゲームの契約が `params` を受け付けない挑戦(別の版の盤面)は、
  自分の結果がある(`mine`)ときだけ並べ、`Play` は出さない(§6-0、2026-11-07)。
- **Your rankings**(`clubMyRankings`。2026-10-10、判断 47)は `GET /rankings/mine`: 自分が入っている表だけ、
  1 行 = 1 表(タイル・ゲーム · モード・`{m} 位 · {n} 件`・自分の最良の値・`1 つ上まで {gap}`)。並びは Rankings の
  棚と同じで固定(順位順・最近順にしない)。1 件も無ければ節ごと出ない。「N 表に参加」の数は出さない。押すと
  その表の画面(そのモードを選んだ状態)。古いサーバ(`404`)では節が出ないだけ。
- **Rankings** は `GET /rankings` の一覧を**ゲーム単位にたたんだ棚**(2026-10-10、判断 46): ホームと同じ
  `GAME_CATEGORIES` の見出しの下に、表が実在するゲームのタイル(`game-cell`。タイル + 題だけで、1 位の名前や
  件数は載せない)。棚の中は registry の順。空のカテゴリは出さない。この端末で遊べないゲーム(アプリでの
  web-beta)は出さない。押すと §16-2 の画面(そのゲームの全モード)。ゲームの契約がもう作らない表
  (104 枚 Spider の `1-suit` / `2-suits` / `4-suits`。末尾「Spiderette への切り替え」)は、棚・チップ・
  タイルが開く既定のモード・Member 画面のどれにも出さない(2026-11-07)。Your rankings だけが、自分が入っている
  旧表を今の表の後ろに `104 cards` の名で並べる(自分の行を消す道。同じ節)。
- 一覧は開いたときと明示の再読み込みで取る(§10)。件数・未読・「新着」を Core へ
  持ち出さない。表やデイリーを見て戻ったときは読み直さない(`ClubRoot` が最後の一覧を保つ。2026-10-10)。
  **Member 画面を開いて戻ったときも同じ**(2026-10-22): 戻り先の Members 画面・表・デイリーは、読んだ中身と
  スクロールの位置を `ClubRoot` のステップが保つので、読み直さず、同じ行に戻る(表を 40 行目まで見て名前を
  押し、戻っても 1 行目に戻らない)。読み直すのは、Member 画面が中身を変えたときだけ — 持ち主の `Remove`
  (`purge`: 結果も消す)と `Rename`(表・デイリーの名前が古くなる)のあと、戻り先の表・デイリーは、保った中身を
  見せながら 1 回読み直す。表の自分の行の削除は今までどおり。
- Members(2026-10-22 から別の画面。判断 52): Club の画面に残るのは `Members` と人数(`{n} 人`)の **1 行**
  だけで、押すと Members 画面(下の「Members」)。一覧が長くなっても Club の画面は伸びない(Club の画面は
  「遊び」、Members の画面は「人」)。**名前を押すと Member 画面**(下の「Member」。§17-3)。
  プロフィール・アバター・通算は無い。
- 記録(ゲーム・モードの 1 位)は `Rankings` の各行に居る。別の節は持たない。
- **自動送信を受け入れていない接続**(自動送信より前に参加した端末。§4-1)では、画面の一番上に
  小さな箱が 1 つ出る: 参加の画面と同じ開示(`clubAutoSendDisclosure`)と、ボタン 1 つ
  (`clubAutoSendAccept`、`Send my results automatically`)。押すと `autoSend` が保存され、箱が消える。
  押さなくても Club は普通に使える(結果が送られないだけ)。`Disconnect this device` は今までの
  場所(Settings)のまま。箱は Club の画面にだけ置き、Invite / Settings の面と他の画面には出さない。

### Challenge

```text
Sudoku · Hard
by Yoh · Sep 7

When you finish, your result is sent to Suzuki Family.   ← 開示が先(§7-4。ここでも繰り返す)

[ Play ]

Results
  Ken    4:31   Mistakes 0   Hints 1
  Yoh    5:05   Mistakes 2   Hints 0
```

(自動送信を受け入れていない接続(§4-1)では「When you finish, ...」の 1 文を出さない — その接続は送らないので、
約束にならない。)

(`played`(負け・行き止まり)は 2026-10-02 から送られないので、Results に `played` の行は新しくは並ばない。
それ以前にサーバへ届いた行は、今までどおり末尾に提出順で出る。)

- `Play`(2026-10-02 以降、Today のデイリーの挑戦)→ `App.tsx` の `enterGame(gameId,
'collection')` でそのゲームを開き、シェルが戻り道(`ClubFocus`)を覚える。プレイヤーが
  そのゲームのデイリーを遊んで終えると、結果画面の `ClubResultAction` が結果を自動で送る
  (ホームから開いたデイリーも同じ。§2-2、§6-3)。開く前の 1 行は `Open Sudoku and play today's Daily. When
you finish, your result is sent to Suzuki Family.`。ゲームへ挑戦の盤面は渡さない(§6-2、§16-3)。
- Results は §6-1 の `order` で並び、**順位の数字が付く**(2026-09-30)。1〜3 位の行には表と同じ印
  (§16-2。2026-10-10)。称号・挑戦をまたいだ差分は無い。自分の行は `You` で示す。
- 自分が遊んだ後にだけ他の人の結果を見せる、という隠し方は**しない**(隠すのは
  「遊ばせるための仕掛け」であり、Solo by default に反する)。見たい人は見る。
- **自分の行にだけ削除ボタン**(`clubDeleteRecord`、`Delete my record`。アクセシブルな名前。2026-10-02、判断 42):
  押すと確認(ConfirmDialog、danger。題・本文は高リスクキー `clubDeleteResultTitle` / `clubDeleteResultBody`。
  確認ボタンは `clubDeleteConfirm`)。本文が言うのは「この挑戦から自分の結果が消える / この挑戦へはもう
  結果を送れない / 元に戻せない」。確認したら、この端末の同じ挑戦(同じ endpoint + `gameId` + `seed` +
  `boardDigest`)の未送信を捨て、`DELETE /challenges/:id/results/me`(§5-4)→ この画面を読み直す。
  **ほかの人の行にボタンは無い** — 名前を押すと Member 画面(§9、§17-3。2026-10-22。それまではシート)。
  Owner のメンバー削除(§17-3)は別。
- 自分の結果がある Challenge の `Play` は `Play again`(ローカルで同じ盤面を遊べる。2 度目の
  結果は送っても先のものが残り、画面は何も言わない。§6-3「1 人 1 回」)。

### Members

2026-10-22 から、メンバーの一覧は Club の画面の外の**別の画面**に在る(判断 52)。

```text
← Members
Reported                                       ← 持ち主だけ。Club の画面に在った節をそのまま移した(§17-3)
  Mika                        2 reports  [Rename] [Remove]
18 人
  Harry                       Oct 21 に参加    ← 名前を押すと Member 画面(下)。持ち主には [Rename] [Remove] が今までどおり
  Zengetsu17                  Oct 21 に参加
  …(新しい順 50 人)
[ これより前のメンバーを見る ]                  ← 残りがあるときだけ。押すと 50 人を足す
```

- **並べるもの**: nickname と参加日(`clubJoinedOn`)。新しい順。総数(`{n} 人`)は `GET /club` の `memberCount`。
  最初の 50 人と `Reported` は Club の画面が読んだものをそのまま使い、**この画面を開いても要求しない**(§10)。
- **`これより前のメンバーを見る`**(`clubOlderMembers`): 残りがあるとき(読んだ数が `memberCount` に届いていない
  とき)だけ出る。押すと `GET /members?before=<末尾の id>`(§5-3)で次の 50 人を一覧の末尾に**足す**。足すのは
  押した分だけで、自動では続きを読まず、無限スクロールにもしない(判断 53。§17-2)。古いサーバ(`404`)では
  ボタンを黙って消す — エラーの文は出さない。**終わりの判定**: 1 ページの大きさは運用者が決められる
  (`membersPage`)ので、クライアントは「50 件に満たない」を終わりにしない。**足した人が居なかったページ**
  (空、または全員が既に一覧に居る)を終わりとし、それまでは `memberCount` に届かない間ボタンが残る
  (人数は参加・削除で動くので、届かないまま終わることがある — そのときは次の 1 回が空で返って消える)。
  消えたことは一覧と一緒に Club の step が持つ(`ClubData.olderExhausted`)ので、Member 画面を開いて戻って
  も、Club に戻って入り直しても、同じ要求を繰り返さない。Club を読み直す(`Reload`)と新しい一覧になり、
  もう一度聞く。
- **押せるもの**: 他人の名前 → Member 画面。**自分の名前は押せない**(`You` のまま)。持ち主の端末でも他人の
  名前は押せる(それまでは素の文字だった)。
- **持ち主**: 各行に `Rename` / `Remove`(今までどおり。§17-3)。結果は Club の画面が持つ一覧にも反映し、
  戻っても食い違わない。持ち主以外の行にボタンは無い。
- 名前の検索欄は置かない(判断 52)。
- **名前を押して戻ったとき**はスクロールの位置も戻る(上の「Club」。読み直しはしない)。

### Member

名前を押して開く、その人の画面(2026-10-22、判断 54)。入口は 3 つ — Members 画面の行、ランキングの表の行
(§16-2)、`Today` の挑戦の結果の行(上の「Challenge」)。

```text
← Harry
Oct 21 に参加                                  ← 参加日(`clubJoinedOn`)
Rankings                                       ← `clubRankings`。入っている表が無ければ `clubNothingYet`
  [▦] Sudoku · Hard     ① · 24 件 · 4:31 · 1 つ上まで 0:33   ← 「Your rankings」と同じ行。押すとその表(そのモード)
  [♠] FreeCell          #5 · 12 件 · 手数 98
Report                                         ← メンバーの端末。確認 → POST /members/:id/report → `role="status"` の 1 行
[Rename] [Remove]                              ← 持ち主の端末(Report の代わり)
```

- 開くと `GET /members/:id`(§5-3)を **1 回**。題はその人の名前、その下に参加日、次にその人が入っている表の行。
- **載せるのは、表に既に出ているものだけ**: 行は「Your rankings」(上の「Club」)と同じ — タイル・ゲーム · モード・
  順位・件数・その人の最良の値・1 つ上との差 — で、並びも同じ(棚の順: カテゴリ → registry の順 → モードの順)。
  この端末で遊べないゲーム(アプリでの web-beta)の表は出さない。押すとその表の画面(そのモードを選んだ状態。
  §16-2)。そのときのモードのチップは、Club の画面が読んだ表の一覧から作る(無ければ押したモードだけ)。
- **載せないもの**: 通算・局数・最終プレイの日時・デイリーの結果・アバター・自由文、「N 表に参加」の数。
  表の寄せ集めまでが線で、その先 — 局の履歴や「最近の結果」の画面 — は作らない(判断 45・54)。公開プロフィールに
  しない(§17-3、PRODUCT_PRINCIPLES「順位表」)。
- **Report**: メンバーの端末では、末尾に静かなボタンが 1 つ。押すと確認 → `POST /members/:id/report` → ボタンの上に
  `role="status"` の 1 行(§17-3)。確認の文も結果の 1 行も、名前のシートのときと同じ。シートは廃止した。
- **持ち主の端末**: `Report` の代わりに `Rename` / `Remove`(Members 画面と同じ。§17-3)。ランキングの行から
  開いた、一覧に居ない古い参加者にも対処できる。`Remove` で外したら画面を 1 つ戻る。
- **`Reload` は置かない**(§10): 通信は開いたときの 1 回だけ。読み直すには戻って開き直す。この画面から表を
  開いて戻ったときは、この画面は読み直す(表を保つのは Ranking / Challenge / Members のほう。上の「Club」)。
- **古いサーバ**(`GET /members/:id` が `404`): 題は押した名前のまま、本文に `clubErr_not_found` の 1 行。
  `Report` は出る(通報の経路は PR F 以降のすべてのサーバに在る)。
- **自分の名前は開かない**(`You` のまま)。

### Settings(Club ごと)

- **`Change your name`**(2026-10-02、判断 43): 入力欄 + `Save`。参加と同じ表示名の検査(§17-1 を
  クライアントでも見る)を通ったら `PATCH /me`(§5-4)で変え、成功したら端末の表示名のキャッシュ
  (`sg.club` の `nickname`)を直す。**いつでも変えられる**(入り直しを要しない)。自分で変えても通報は
  消えない(§17-3)。
- **記録の削除は Settings に置かない**(2026-10-02、判断 42): 消すのは**記録 1 件ずつ**で、ボタンは自分の
  記録の横にある(ランキングの行は §16-2、デイリーの結果は上の Challenge)。**全部の記録を一度に消す
  ボタンは無い**。Owner も同じ(自分の記録だけ)。メンバーを辞めるのではない — 辞めたい人は先に消して
  から `Disconnect this device` を使う。
- `Disconnect this device`(§8-5。記録は残る。同じ端末なら入り直して同じメンバーに戻る)。
- Owner: Club 名の変更、招待の作り直し(**v1.4.0 は隠す**。§7-3)、Owner 端末の追加(§8-3)。
  Owner 端末の追加(Owner リンク)は判断 56 で作らない。

nickname を**持ち主が**通報への対処として変える `PATCH /members/:id` は別(§17-3)。

### 後続(v1 では作らない)

#161 comment の Private Game Club 拡張のうち、v1 の契約に**入れない**もの:
掲示板 / スレッド / リアクション / pin、投票、Club の書き出し、Group identity
(アイコン・色)、Member プロフィール(2026-10-22 の Member 画面(§9)は、その人が入っている表の一覧だけで、
ここでいうプロフィールではない)。入れるときは §5 の版を上げる(`X-Club-Api: 2`)。
DM / クラブ全体の常設リアルタイムチャット / フォロー / アルゴリズムフィード / 無限フィード /
再訪を促すPush は後続でも作らない(PRODUCT_PRINCIPLES「Club House」)。2026-12-02承認の
本人の募集への参加希望通知だけは [club-online-play.md](club-online-play.md) §2の例外とする。
**公開の Club House は
2026-09-30 に「作らない」から外れた** — ただし作るのは PixApps が運用する 1 デプロイ
だけで、利用者の Private を公開に切り替える機能は作らない。

## 10. 通信・オフライン・障害

この節は既存の記録とChallengeの通信。オンライン対戦の会員確認・共通残高・SSV・
開始確定・合意結果、前景内の期限つき募集は [club-online-play.md](club-online-play.md) の
契機を加える。通常起動・近隣通信だけの利用でオンライン本人資格を作らない。
2026-12-02の同期改善により、対戦一覧を前景で表示している間に限る30秒間隔・最大10分の
有限更新も同正本§2に従う。以下の記録・Challenge・順位表の手動更新規則は維持する。
同日追加承認の任意参加希望通知はAPNs/FCM Messagingで送る。登録は7日・最大4端末、
背景募集は最大5分・募集全体10分以内。通常起動や記録の同期・順位変化には使わない。

- **通信が起きる契機**(すべて本人の操作の直後):
  Club / Challenge / Ranking / Member の画面を開く・明示の再読み込み(GET。Club の画面は club /
  challenges?daily=今日 / rankings の 3 本、Member の画面は members/:id の 1 本)、Members 画面の
  `これより前のメンバーを見る`(`GET /members?before=`。2026-10-22)、参加 / claim(POST)、
  **遊び終えた結果が現れたとき**(自動送信の POST。参加している Club ごとに 1 リクエスト、§2-2)、
  **Settings の `Change your name`**(`PATCH /me`)と**自分の記録の横の削除ボタン**
  (`DELETE /rankings/:gameId/:paramsKey/me` / `DELETE /challenges/:id/results/me`)(どれも本人が押した
  とき 1 回)、**同じ Club へ入り直すとき**(`GET /club`、必要なら `PATCH /me`。§7-4)、
  Owner の操作、そして**未送信キューの再送**(下)。
  ホームを描く・ゲームを開く・盤面を遊ぶ・設定を開く・**アプリを起動する**、では**通信しない**。
  Member 画面を閉じて元の Members / 表 / デイリーへ戻るのも要求を起こさない(§9「Club」)。例外は、その画面で
  持ち主が `Remove`(`purge`)・`Rename` をしたあとの 1 回の読み直し。
- **ポーリング・バックグラウンド同期・常時接続・Push は無い**。`setInterval` /
  `WebSocket` / `EventSource` は `club/` にも書かない(`check-principles.sh` §1 は
  `club/` を除外しているので、これは文書とレビューの約束。§12 で `WebSocket` /
  `EventSource` / `sendBeacon` については `club/` を含めた不在検査を足す)。
  自動送信は「本人が遊び終えた」という本人の行為の直後にだけ起き、タイマーでは起きない。
- **参加の前は何も送らない**: 接続は送る瞬間に読む。参加前に遊んだ局は、あとで参加しても送られない
  (判断 39。「入る前の局の記録は要らない」判断 14 のまま)。
- **同意の前も何も送らない**: 自動送信の開示を見ていない接続(`autoSend` が無い。§4-1。自動送信より前に
  参加した端末)へは、送らず・キューに積まない。持ち主が Club の画面で開示を受け入れた瞬間から
  送り始め、**それ以前に遊び終えた局は送られない**(参加の前の局と同じ線)。送らないことで、その
  接続宛てのキューが増えることも無い。
- **同じ結果の二重送信の抑止は、メンバーごと**: セッション内の「送った」の記憶は
  (endpoint, memberId, 結果の指紋)で持つ。**別のメンバーとして入り直した**(`departed` が無い・
  サーバが外していた)ときは、同じ盤面の結果も新しいメンバーとして送られる。**同じメンバーに戻った**
  ときは、同じ memberId なので、先に送った結果を送り直さない。
- **自分の記録を削除すると、その記録を作り直す未送信と「送った」の記憶は先に捨てる**(§4-2、判断 42)。
  削除の直後にキューの結果が記録を作り直さない。ランキングの行を消したあとに遊び終えた局は、また送られて
  表へ入る。**デイリーの Result を消したあとは、その挑戦へは送れない**(サーバが `409 already_submitted`。
  クライアントは `already` に数える)。
- タイムアウト 10 秒。失敗は結果画面の 1 行(`Will send when you open the Club`)と、Club の画面の 1 行
  (`Could not reach Suzuki Family`)で、ダイアログ・トースト・再試行ループは無い。**ゲームは止まらない**
  — 送信は結果画面が現れたあとの非同期で、サーバが落ちていても・機内モードでも遊べる。
  オフラインを知らせる表示を毎回出さない([../OFFLINE_POLICY.md](../OFFLINE_POLICY.md))。
  - **10 秒は 1 回の通信の全体**(応答の頭と本文まで)で、プラットフォームが中断を無視しても必ず終わる
    (`api/client.ts` の締め切り。2026-10-02、iOS 1.3.3 の実機で、オフラインの Club の画面が「読み込み中…」のまま
    再起動まで戻らなかった — WKWebView の `fetch` が中断のあとも終わらず、その Club の未送信の列と、それを待つ
    画面を止めていたと推定。Android では起きなかった)。端末が自分でオフラインだと知っているとき
    (`navigator.onLine === false`)は、通信せずにすぐ「接続できない」とする。毎回確かめるので、誤って
    オフラインと出ても次の再読み込みで直る。
  - **Club の画面が文言を出すまでの最長**: 画面は最初に自分の再送(下)を待つが、待つのは**通信 1 回ぶんと少し**
    (11 秒)まで。再送が「届かなかった」で止まったら一覧は読みに行かず、その場で 1 行を出す(最長およそ 10 秒)。
    再送が他の送信の後ろで詰まっていたら、待つのをやめて一覧を読む(最長およそ 21 秒)。再送は裏で続き、
    あとから届いた結果は次の再読み込みで一覧に出る。
- **未送信キュー**(§4-2)— 結果の POST が失敗したら(オフライン、応答なし)`sg.clubOutbox` に残る
  (結果はまずキューに書いてから送る)。**再送は本人の行為の直後だけ**(判断 38):
  (1) **次の結果を送るとき**(その Club 宛てを古い順に、そのあとで今回の結果)、
  (2) **その Club の画面を開いたとき、とその画面で再読み込みを押したとき**(どちらも本人の行為。2026-10-02 —
  オフラインで開いて 1 行が出たあと、つながってから再読み込みすれば積んだ結果も送られる)。**起動時には再送しない**し、タイマー・`online` イベント・
  フォアグラウンド復帰でも再送しない。古い順に送り、**最初の再送対象の失敗で止める**。
  `already_submitted` / `board_mismatch` / `not_found` /
  `unauthorized` が返ったら**捨てる**(再送しても通らない。`already_submitted` は届いたのと同じ扱い)。
  body そのものが拒まれた
  `invalid_request` / `forbidden` / `too_large` / `unsupported_version` も同じ(先頭で
  詰まると、その Club の後続が一つも送れないため)。`X-Club-Api` が**知らない版を名乗る**サーバも
  同じ(次項: その Club へは何も送らない。残せば開くたびに送ってしまう)。応答が無い・
  429・形の崩れた応答・5xx は再送の対象だが、ネットワークの失敗と 429 以外は 5 回で捨てる(§4-2)。
  - **Cloudflare 自体のエラーは非最終**(リードの設計注記。§14 末尾): 応答に `X-Club-Api` が無い(プラットフォームの障害や制限など、
    プラットフォームが返したページ)は、`unsupported_server` として**捨てず**、キューに残す。最終扱いに
    するのは、`X-Club-Api` が**ある**のに知らない版のときだけ。
    結果画面の 1 行は §2-2 のとおり(送れたら `Sent to <club>`、キューに入ったら
    `Will send when you open the Club`、最終的に拒まれたら `Could not send to <club>`)。Club との接続を
    切ったら、その Club 宛てのキューも捨てる(§4-2)。
- **既知の制限 — 結果カードの 0.9 秒**(リードの設計注記。§14 末尾): 結果カードは、局が終わってから約 0.9 秒の「間」
  (`useResultReveal`)のあとに現れ、送信はそのカードが現れたときに始まる。**その間に盤面を離れる**
  (Back / ↻)と、その結果は**何も送られず、キューにも入らない**。気づきにくい失敗だが、塞ぐには
  ゲームごとの変更(局が終わった時点で送る)が要り、全ゲームに触れるので今回は入れない。既知のまま出す
  (§14 末尾の設計注記)。
- **Club ごとに独立**: 1 つのサーバの障害・401 は、その接続の画面にだけ現れる。
  All Clubs の一覧は `sg.club` のキャッシュから描くので、落ちているサーバの名前も出る。
- **`X-Club-Api` が知らない版**: 画面に 1 行出して、その Club へは何も送らない。
  クライアントが古いときにサーバが受け付けてくれる限り(サーバは `contractVersion` を
  見る)、古いクライアントは古い契約のまま動く。
- 位置情報・端末識別子・広告 ID・contacts は Shared でも触らない。

## 11. i18n

- `club/` の文言は **`club/i18n/`** の 14 言語カタログに置き、`club` チャンクに同梱する。
  ゲームと同じ仕組み — `declare module '@/i18n/registry'` で `GameMessages` へマージし、
  `registerGameMessages('club', catalogs)` を `club/index.ts` の先頭の
  `import './i18n'` で呼ぶ(`registerGameMessages` は id で登録するだけなので
  ゲーム以外にも使える)。`src/test/gameI18nWiring.test.ts` の対象に `club/index.ts` を
  足す。Shared を触らない人は、この文言を一度もパースしない。
- **モード語のキー**(`clubTier_*`。§6-1「タイトルのモード語」)は 2 種類。ゲーム自身のカタログの語を
  **そのまま写した**もの — `clubTier_cpuEasy` / `clubTier_cpuNormal` / `clubTier_cpuHard`(CPU 対戦 4 本は
  14 言語とも同じ語。Gin Rummy の `ginDifficulty_*` から)、`clubTier_normal`(`hitAndBlowDifficulty_normal`)、
  `clubTier_qmAddSub` / `clubTier_qmMultiply` / `clubTier_qmDivide` / `clubTier_qmMissing` / `clubTier_qmMixed`
  (Quick Math の `qmathBand*`)、`clubTier_snakeSlow` / `clubTier_snakeNormal` / `clubTier_snakeFast`(Snake の
  `snakeSpeed_*`)、`clubTier_bounceUpNormal` / `clubTier_bounceUpWide`(Bounce Up の `bounceUpWidth_*`)、
  `clubTier_chainEasy` / `clubTier_chainNormal` / `clubTier_chainHard`(Chain Territory の `chainTerritoryMode_*`。
  この 3 組は 2026-11-15、判断 57)— と、ゲームの語を持たない新しい語(`clubTier_levels`(`{from}` `{to}`。
  レベルの語は Core の `levelsTitle` / `modeLevel` に揃える)・`clubTier_ascending` / `clubTier_descending` /
  `clubTier_oddThenEven`)。写すのは、プレイヤーがゲームの画面で見た語と Club の題が食い違わないため
  (言い直した訳を新しく作らない)。写しが元の語からずれたら `src/i18n/i18n.test.ts` が 14 言語で落とす
  (Dots and Boxes の盤の大きさは `titles.test.ts` がゲームのカタログと突き合わせる)。どれも高リスクキーではない
  (題の語で、お金・同意・公開の約束ではない)。既知: 汎用の `clubTier_easy` / `clubTier_medium` は、ゲーム自身の
  語と 11 か所で違う(th の `medium` が Sudoku・Sudoku 6x6・Water Sort では `ปกติ`、vi の `medium` が Box Regions と、
  2026-11-15 に加わった Unblock Puzzle・Loop Puzzle・Bridges・Pipe Link・Make the Target・Tangram(判断 57)では
  `Trung bình`、ja の Sudoku 6x6 の `easy` が `やさしい`)。同じ意味の言い換えで、ゲーム側の語の揃え方は別の判断。
- Core に入るキーは §2 の 4 つ(`advancedTitle` / `clubEntry` / `playTogetherTitle` /
  `playTogetherBody`)と、`ClubResultAction` の**状態の 5 つ**(`clubResultSent`(`{club}`)/
  `clubResultPending` / `clubResultNotSent`(`{club}`)/ `clubResultSentMany`(`{count}`)/
  `clubResultPartial`(`{sent}` `{count}`))だけ。ボタンの `clubSendResult` は 2026-10-02 に 14 言語から
  削除した(§2-2)。状態の 5 つは高リスクキーではない(Core の短い状態表示で、同意の場所ではない)。
- **高リスクキー**(`src/i18n/highRiskKeys.ts` に足す。門は `gateRecord.json`):
  §8-2 の説明画面の 4 箇条、§8-5 の Disconnect の本文、§9 Challenge の
  「終えたら結果を {club} へ送る」の 1 文、§8-4 の「削除は事業者側で」の 2 文、§15-1 の
  Public の開示(`clubPublicDisclosure`: ニックネームと結果が公開される)、そして 2026-10-02 に足した
  **`clubAutoSendDisclosure`**(§7-4: 参加している間は遊び終えた結果が自動で送られる。**参加の全経路に
  出る、結果ごとのボタンに代わる同意の文言**で、誤訳すると「同意していない送信」になる最も重いキー)と、
  その開示を**自動送信より前に参加した接続の持ち主が Club の画面で受け入れるボタン**
  **`clubAutoSendAccept`**(§4-1。押すことが同意のすべてなので、「結果を自動で送る」を弱めた訳は、
  押していない送信を許してしまう)。この 2 つは新しい高リスクキーで、12 言語ぶんの承認は未承認
  (24 件。[../RELEASE_CHECKLIST.md](../RELEASE_CHECKLIST.md) §3)。
  2026-10-02(判断 42)にもう 5 つの高リスクキーを足す: **ランキングの行を消す確認の題・本文**
  (`clubDeleteRankingTitle` / `clubDeleteRankingBody`。「この表の自分の記録が消える・次に終えた局はまた入る・
  元に戻せない」)、**デイリーの結果を消す確認の題・本文**(`clubDeleteResultTitle` / `clubDeleteResultBody`。
  「この挑戦から自分の結果が消える・この挑戦へはもう結果を送れない・元に戻せない」。**2 つ目の文を弱めた訳は、
  消したあとに送り直せると思わせる**)、**確認ボタン**(`clubDeleteConfirm`。§9)。誤訳は**取り消せない
  削除**を、意図せず押させる。12 言語ぶんの承認は未承認で、門を通し直すまで機械翻訳のまま配らない扱いは他の
  高リスクキーと同じ(承認はこの変更では記録しない)。行のボタンの名前(`clubDeleteRecord`、
  `Delete my record`)は高リスクキーにしない — 押しても確認が挟まり、お金・同意・公開の約束ではない。
  (全部の記録を消すキー `clubEraseRecords` / `clubEraseTitle` / `clubEraseBody` / `clubEraseConfirm` /
  `clubErased` は作らない。判断 42。)
  `Change your name`(欄・ボタン・エラー)と、`departed` の入り直しの文言は高リスクキーにしない
  (取り消せる操作で、お金・同意・公開の約束ではない)。
  2026-10-10(判断 45・51)に**行ごとの削除の確認**を高リスクキーとして足す: `clubDeleteEntryTitle` /
  `clubDeleteEntryBody`(「この結果だけが消える・ほかの結果は残る・元に戻せない」。**2 文目を落とした訳は、
  全部消えると思わせる**)。`clubDeleteRankingTitle` / `clubDeleteRankingBody`(1 人 1 行の文言)は削除する。
  普通のキーとして `clubMyRankings`(あなたの順位)・`clubToNext`(`{gap}`。1 つ上まで)・`clubRowsNote`
  (結果ごとに 1 行)を足す。`clubReport` 系は **ja の値だけ**「報告」に変える(en は 12 言語の原文なので触らない)。
  英語の原文を変えた高リスクキーは、`gateRecord.json` の承認が古くなるので**門を通し直す**
  (盲検の逆翻訳と著者の読み。[../RELEASE_CHECKLIST.md](../RELEASE_CHECKLIST.md) §3)。
  どれも誤訳が「お金の約束の反故」か「同意していない送信・公開」になる。機械翻訳で配らない
  とは「門を通さずに配らない」の意味で、来歴は他のキーと同じ `machine` のまま
  ページと設定が開示する([../I18N_POLICY.md](../I18N_POLICY.md))。
- **`leaderboard` は `club/` のカタログでだけ使ってよい**(2026-09-30 に全面禁止を撤回。
  [../BRAND.md](../BRAND.md))。Core のカタログ(`src/i18n/locales/`)には引き続き
  入れない — Core に順位は無いからで、`check-principles.sh` §6 の禁止語は
  **Core のカタログに対してだけ**残す。

## 12. 機械で示すこと — `club/` が生まれる PR の受け入れ条件

PRODUCT_PRINCIPLES「機械で示すこと」の 3 と 4 を、実装の名前で書く。1 と 2 は #176 で
入っている。

1. **チャンク** — `vite.config.ts` に `club` グループ。`scripts/bundle-size.mjs` に:
   - `src/club/index.ts` が存在するなら `club-*.js` チャンクが**存在する**こと
     (静的 import へ戻ると消える。ゲームの「全ゲームにチャンクがあるか」と同型)。
   - エントリの静的 import グラフから `club-*` へ**届かない**こと
     (`staticallyReachableGameChunks` の走査対象に club を足す)。
   - 予算: gzip **200KB**(ゲームの 500KB より小さい。画面数は多いが盤面ロジックは
     無い。超えるときは理由を PR に)。
   - ベースライン(`size-baseline.json`)に `club` を載せ、エントリの成長比率の検査は
     そのまま — §2 の Core 側の追加(1 コンポーネント + 7 キー)がエントリを
     1.1 倍させることは無い。
2. **実行時** — `src/app/clubGate.test.ts`: ローダーを注入した `clubGate` に対して、
   (a) 接続 0・招待無し・操作無し → ローダーは**呼ばれない**、(b) 接続 1 以上 →
   起動時に 1 回、(c) 招待 URL → 1 回、(d) Advanced / Play together の操作 → 1 回、
   (e) ロード失敗はゲームにもホームにも波及しない(`bootStep` と同じ握りつぶし)。
3. **送るもの** — `club/api/types.test.ts`: Result の body の型を `Object.keys` で固定し、
   §5-5 の 4 フィールド以外を持てないこと。`facts` の各ゲームの validate が範囲外・
   余分なフィールドを落とすこと。
4. **到達経路の網羅** — `src/test/importBoundaries.test.ts` 規則 5 が、実在する
   `club/` に対して緑であること(合成 import の自己検査は既にある)。
   `games/<id>/challenge/contract.ts` の import ゼロ検査(規則 3 と同型)。
5. **結果画面の配線** — `src/test/clubResultWiring.test.ts`(`shareWiring.test.ts` と
   同型): `ClubResultAction` が §6-1 の対応ゲームの結果画面に**だけ**あり、自分の id を
   名乗り、`facts` と `details` を両方渡していること。レジストリで `challenge` を
   宣言したゲームの集合と一致すること。
   **自動送信の受け入れ**(2026-10-02): (a) `ClubResultAction.test.tsx` — 結果が現れたとき 1 回だけ送る
   (StrictMode でも 1 回)、遅れて届いたブリッジでも送る、アンマウントしても送信は取り消されない、
   状態の行(1 Club の 3 状態 / 2 Club の全部 / 一部 / 全部 `already` は無言)、`played` は何も送らない、
   接続が無ければ何も描かない。(b) ブリッジ — 行き先は 1 回の判定(`daily` + `boardDigest` なら
   デイリー、`completed` ならランキング)、接続は送るとき読む(参加前の局は送られない)、書いてから送る、
   409 `already_submitted` は `already`。(c) キュー — 統合(ランキングは良いほう、デイリーは最初)、
   上限、並列に失敗した結果が互いを消さない(lost update)、`attempts` の上限、旧形式の要素も読めて送れる。
   (d) 参加 — 3 経路(Public / 貼った招待リンク / 招待 URL)すべてで `clubAutoSendDisclosure` が出る。
   (e) 各ゲームの `challenge.test.ts` が `boardDigest` を新しい golden として固定し、結果画面が
   デイリーのときだけ `daily` / `boardDigest` を渡す(§6-3 の 21 本。2026-11-15 に 27 本、判断 57)。
   (f) `X-Club-Api` の無い応答が非最終であること(§10)。
6. **保存の門** — `src/backup/keys.test.ts`(`sg.club` / `sg.clubOutbox` が
   `SHELL_KEYS_LEFT_BEHIND` に理由付きで在る)、`src/test/resetLocalDataWiring.test.tsx`
   (削除で消える。この test の `SHELL_SCHEMAS` はシェルの schema を名指しで列挙して
   いるので、2 つの schema を**足す**まで「遊んだ端末」に新キーが置かれず、削除の
   検査が空振りする)、`storage.test.ts`(壊れた要素だけが落ちる)。
7. **原則ガード** — `check-principles.sh` §1 は変えない。§6 に §11 の禁止語を足す。
   `WebSocket` / `EventSource` / `sendBeacon` / `setInterval` の `club/` を含めた不在
   検査を **§1 とは別の項**として足す(§1 の除外は `fetch` / `XMLHttpRequest` のため
   にだけ要る)。
   2026-11-14: 遠隔対戦(issue #280、未実装)の WebRTC は別の項 §1c が見て、書けるのは
   `src/nearby/remote/` だけである。`club/` の §1 の除外は広がらない — `club/` に WebRTC は書けず、
   remote/ に fetch は書けない([../PRODUCT_PRINCIPLES.md](../PRODUCT_PRINCIPLES.md)「遠隔対戦」)。
8. **実機**([../RELEASE_CHECKLIST.md](../RELEASE_CHECKLIST.md) に節を足す): 未接続の
   端末で機内モード → ホーム・設定・結果画面に変化が無く、リクエストが 0 件
   (Android Studio の Network Inspector / Safari の Web Inspector で見る)。
   Shared を出荷するリリースの前に、**未確認は未確認として**書く。

## 13. 発見の導線(#164)— #176 の枠で決めたこと

#164 の 4 段(Solo → Play together → Member → Create your own Club)を、§2 の 3 つの
入口に写す。実装は #161 の Club が動いた後(段取りの PR F)。

### 13-1. 常設の静かな入口 — `Play together`(§2-3)

決めたとおり。1 行、バッジ無し、押すまで通信 0。押した先の文言は `club/` にあり、
`Self-host a server` / `Railway` / `SharedHost` は出ない(`Join a Club` /
`Create a Club`)。

### 13-2. 文脈上の入口 — 結果画面(§2-2、§2-4)

接続済みの端末の対応ゲームだけ。結果が自動で送られたことを言う状態 1 行(§2-2)が置かれる
(2026-10-02 まではここに `Send to Club` のボタンがあり、#164 の `Challenge a friend` の位置だった。
自動送信で、操作ではなく状態になった)。未接続の端末には**置かない**(#176)。毎回強調しない・
点滅しない・バッジを付けない。

### 13-3. Club を体験した後 — `Create your own Club`

**2026-11-14(判断 56): 作らない。** §8 の Host 導線と一緒に見送った。#164 は発見の導線が入ったとして
同日に閉じ、この項は見送りと記録した。Club を作る入口は Managed のオーナーの入口
(UI の `Owner space`。managed-clubs.md §4「無料 Trial の開始」・§7)。以下は作らなかった設計の記録。

- 置く場所: All Clubs の末尾(§9)、Club の Settings の末尾。Core には置かない。
- 文言: `Create your own Club` / `Start a private game space for another group of
friends or family.`。押した先が §8-2 の説明画面で、**お金の話はそこで初めて**出る。
- `Continue` は、いま居る Club の Owner が置いた referral リンク(§8-4)があればそれを、
  無ければ PixApps の template リンクを開く。前者のときだけ `Continue` の下に 1 行。
  `Invite friends and earn money` の類の CTA は作らない。紹介人数・報酬・ランキング・
  進捗バーは Simple Games のどこにも無い(PRODUCT_PRINCIPLES「紹介」)。

### 13-4. Viral の入口 — 招待 URL(§7)

招待された人は Shared を探さない。URL を開く → nickname → `Join and Play`。
インストールを条件にしない。ページの brand 表示は 1 行。**v1.4.0 ではこの入口を隠す**(Private は次の
版。§7-3、判断 44)。Private の招待は、判断 56(2026-11-14)で Host 導線を作らないと決めたので
隠したまま。Managed の招待は managed-clubs.md §7。

### 13-5. やらないこと(#164 の禁止一覧をそのまま)

初回起動の Shared モーダル / timed popup / 「試そう」バッジ / Push・ローカル通知 /
ゲーム開始前の interstitial / ホームの大きなバナー / streak・期間限定 Challenge /
未接続端末の background request / referral 収益のホームでの訴求 / `Coming Soon`。

### 13-6. 公開文面と LP

出荷するまで README・ストア・LP・GitHub metadata に書かない([../BRAND.md](../BRAND.md))。
出荷時にプライバシーページへ Shared の節を足す(何を、どこへ、誰の管理下で)。

## 14. 決めたこと(製品オーナー確認済み)/ 外部確認

この文書で決めた判断は、この文書を直す PR で変えられる。

**2026-09-09 に製品オーナーが確認した判断**:

1. 最初の 3 本は Sudoku / Minesweeper / Water Sort(§6-0)。
2. Result は「1 人 1 回、最初に終わった局が数える」(§6-3)。「自己ベストを送れる」は
   採らない — 同じ盤面を繰り返す圧力になる。
3. **Owner の端末は複数**(§8-3)。当初の「Owner 端末は 1 台」は却下され、Owner リンクで
   端末を足す形に改めた。上限は端末あたりの接続数(10)と Club あたりの Owner 数(5)で
   置き、台数では縛らない。
4. Minesweeper の Challenge は初手を固定して始まる(§6-0)。参加者は最初のひと開きを
   選べないが、それが「同じ盤面」の定義である。
5. ホームの入口は「最近遊んだ」の下(§2-2 / §2-3)。

**2026-09-30 に製品オーナーが確認した判断**(`simple-games-club#1`):

10. **PixApps が Public Club House を 1 デプロイ運用する。** 2026-09-09 の「PixApps は
    サーバーを 1 台も運用しない」を、この 1 台に限って撤回した。
11. **Cloudflare を使い、固定費が限りなくゼロに近いことが前提。** 前提が崩れたら機能を
    削るかデプロイを畳む。利用者への課金・サブスク・広告の強化で埋めない
    (PRODUCT_PRINCIPLES「費用の上限」)。**未計測なので金額を書かない。**
    (2026-12-04: この前提は判断 58 で外した。「費用の上限」の節は、いまの PRODUCT_PRINCIPLES
    「Club House のサーバー」。)
12. **順位表を作る。** 同じ盤面・同じモードの中でだけ順位の数字を付ける。挑戦をまたいだ
    通算・シーズン・ラダーと、熱心さの順位は作らない(同「順位表」)。
13. **Public と Private は同じ体験。** Public にあって Private に無いゲーム体験を作らない。
    「同じ」とは API 契約のことで、実装は 2 つあってよい(Public は Cloudflare、Private は
    Node + SQLite)。同一性は共有コードではなく §5 の契約テストが示す。

**2026-10-02 に製品オーナーが確認した判断**:

14. **入る前の局の記録は要らない。** 参加する前に遊んだ局を、参加したあとに送る仕組み(デイリーの
    後送り、直近の局の保持)は作らない。(当初は「結果画面で `Send to Club` を押し忘れた局」を
    後から送る仕組みを指していた。ボタンは 2026-10-02 に判断 37 で無くなり、参加後の結果は
    すべて自動で送られる。「参加前の局は送らない」は判断 39 として残る。)
15. **Public の Durable Object は作られた場所(EU)のまま。** 法的に動かす理由は無く、
    EU 内に置くのは GDPR 上むしろ保守的。利用者の分布を見て作り直すかは出荷前(PR F)に
    決める(`simple-games-club` の docs/cloudflare.md §1)。
16. **本番 `club.pixapps.ai` のクラブ名は「PixApps Club」。** claim 時は既定の
    「Yoh's Club」で、2026-10-02 に `PATCH /club` で変えた。クラブ名は claim の `clubName`
    で付け、Owner が `PATCH /club` で変える(§5-3)。Private の Owner 画面(名前の入力と
    変更)は段取りの PR H。→ PR H は判断 56(2026-11-14)で作らないことにした。
17. **本番の計測用データは Public 公開前に消す。** 費用の spike(`simple-games-club#2`)
    が作ったメンバー 10 人と挑戦は、PR F で Durable Object を作り直してから公開する。
18. **紹介は §8-4 の形で確定。** Simple Games が招待コードを発行する形にはしない。Host が
    自分の事業者 referral リンクを置き、メンバーが `Create your own Club` を選んだときに
    そのリンクで事業者を 1 回開くだけ。親の Club を使うだけの子は事業者アカウントを
    持たないので還元は起きず、子が自分の Club を建てたときに限る。
    → 判断 56(2026-11-14)で Host 導線を作らないので、この紹介の形もアプリには入らない。
19. **Public を先に届け、Private は次の版。** 次のアプリの版に Public Club House と、
    いまベータのアプリの公開リリースを同梱する。Private の Owner 導線(段取りの PR H:
    `Create my Club` / Hosting / クラブ名 / Railway での実証)はその次の版。
    → 「その次の版」は判断 56(2026-11-14)で取り消した。Private の Owner 導線は作らない。

**2026-10-02 に製品オーナーが確認した判断(段取りの PR C)**:

20. **Public への参加はニックネームだけ。** 招待 token の代わりにサーバの設定
    (`CLUB_OPEN_JOIN`)で `POST /join` を開く。アプリは Public の endpoint を定数で 1 つだけ
    知り、参加の前に「ニックネームと結果が公開される」を開示する(§15-1)。
21. **盤面ごとに挑戦は 1 つ。** 同じ gameId + seed + boardDigest の挑戦が生きていれば
    `POST /challenges` はそこへ結果を足す(`200`)。デイリーはこれで世界中が 1 つの挑戦に
    集まり、新しいモードもサーバ側の盤面生成も要らない(§6-3、§15-2)。Private でも同じ。
22. **`daily` の印は、全員同じ盤面のデイリーだけに付ける。** Sudoku は付く。Minesweeper は
    初手で盤面が変わるので付けない(送れるが普通の挑戦)。Water Sort のデイリーはティアに
    無く送れない(§6-3)。
23. **読み量は行で持つ。** `result_count` と `records` を結果の到着時に更新し、一覧と記録は
    読むだけ(§15-3)。契約は変えない。
24. **LP 向けの読み取り専用ビューは PR G へ**(§15-4)。
25. **Web 版(pixapps.ai)からも Public に参加できる。** Public のサーバの CORS に
    `https://pixapps.ai` を足す(§15-1)。
26. **Public の `maxMembers` は 10,000。** `wrangler.toml` の `CLUB_LIMITS` で上げる。超えたら
    `This Club is full`(濫用の上限)。
27. **対応ゲームは 3 本に留めない。** Sudoku / Minesweeper / Water Sort は配線を通すための
    最初の 3 本(§6-0)。§6-0 の 3 条件を満たすゲームは順次 `challenge` を宣言する
    (段取りの PR E2。盤面が揃わないゲームの扱いは別の判断)。

**2026-10-02 に製品オーナーが確認した判断(ランキング。段取りの PR R)**:

28. **デイリー以外は盤面が揃っていなくてよい。** ゲーム × モードごとのランキングに、各メンバーの
    自己ベスト 1 行(§16、PRODUCT_PRINCIPLES「順位表」の改定)。ランダム性はゲームの一部で、
    何度も遊んで自己ベストを更新するのが競い方。Private も同じ。
29. **デイリーの結果はランキングに入れない。** デイリーは `Today` の挑戦の中で順位(同じ盤面)。
    (**例外**: 全員同じ盤面にならない Minesweeper と Number Recall のデイリーはランキングの表へ送る。
    リードの設計注記・オーナー確認待ち。§14 末尾。)
30. **対 CPU のスコア系も入れる**(Yacht / Hearts / Gin Rummy / Dominoes / Mancala / Reversi /
    Dots and Boxes)。勝ち負けしか無い 4 本(Checkers / Connect Four / Gomoku / Ludo)は入れない。
31. **表は上位 50 + 自分の行**。

**2026-10-02 に製品オーナーが確認した判断(段取りの PR F / G)**:

32. **表示名の規則**(§17-1): NFC 正規化、前後の空白を落とし、連続する空白は 1 つに。制御・書式・
    私用・未割り当ての文字は拒否。文字か数字を 1 つ以上含む。1〜24 文字。14 言語を一人で見る
    前提なので、語の禁止表は持たない — 代わりに通報と持ち主の対処(§17-3)。
33. **通報と対処**(§17-3): メンバーは表示名を通報できる(1 人 1 回、本文なし)。持ち主は名前を
    変える(`PATCH /members/:id`)か、結果ごと消す(`DELETE …?purge=1`)。Public の持ち主は PixApps。
34. **本番の作り直し**(§17-4): Durable Object の名前を設定(`CLUB_OBJECT_NAME`)で変えて新しい
    object から始める。古い object は消さずに残る(保存量は僅か)。claim は同じ setup key で
    できる(使用済みの記録は古い object の中)。
35. **LP に出すのは今日のデイリーの上位 3 人と表の 1 位、メンバー数**(§18)。認証なしの
    `GET /public` を 5 分キャッシュ。Private にも同じコードがあり、`open` でないデプロイでは 404。
36. **`GET /club` のメンバー一覧は新しい順に 50 件 + 総数**(§17-2)。Public の 1 万人を毎回読まない。

**2026-10-02 に製品オーナーが確認した判断(自動送信)**:

37. **参加している Club すべてへ、結果は自動で送る。ボタンは無い。** 一度 Club に参加した端末は、
    遊び終えた結果(対応ゲームの `completed`)を、参加している**すべての Club** へ自動で送る。
    `Send to Club` は無くなる(§2-2)。理由: 良い記録が、ボタンを押さずに次の盤面へ進んだだけで
    失われてはならない。同意は参加の画面で取る(§7-4。PRODUCT_PRINCIPLES「Club House」の
    「開示が先、送信が後」を参加の時点に置く)。
38. **未送信の結果は端末に残し、本人の行為のあとにだけ送る。** オフラインや失敗の結果はキュー
    (`sg.clubOutbox`、§4-2)に残る。再送は**次の結果を送るとき**と**Club の画面を開いたとき**だけで、
    **起動時には送らない**。ポーリング・バックグラウンド同期・常時接続は引き続き無い(§10)。
39. **参加の前の局は送らない。** 接続は送る瞬間に読む(§10)。
40. **全員同じ盤面のデイリーは、すべて `Today` へ。** 21 本(Sudoku、Water Sort を含む。一覧は §6-3。
    2026-11-15 に 27 本、判断 57)。
    デイリーは `Today` の挑戦の中だけで順位が付く(判断 29)。
41. **LP は各表の上位 3 人を出す**(最大 8 表、プレイの多い順)。今日のデイリーの上位 3 人とメンバー数に
    加えて(§18。判断 35 を広げる)。

**2026-10-02 に製品オーナーが確認した判断(参加と削除)**:

42. **参加(入る・切断する)と、自分の記録の削除は別のもの。削除は記録 1 件ずつで、全部を一度に消す
    ボタンは無い。** 自分の記録の横に削除ボタンがあり(ランキングの行・デイリーの結果)、押す(確認の
    あと)とその 1 件だけが消える。メンバーは記録を消して Club に残れる(ランキングの行は次の局でまた
    入る)。切断して記録をサーバに残すこともできる。**デイリーの結果を消すことは、その日の挑戦から
    抜けること**で、その挑戦へはもう結果を送れない(「最初に完了した結果が数える」はそのまま)。どちらも
    本人がいつでもできる(Owner も)。**記録を消したい人が切断だけで済ませて記録が残る**ことは、公開の説明
    (プライバシーページ、§13-6)が言う。
43. **同じ端末で同じ Club へ入り直すと、同じメンバーに戻る。** 同じ member id・同じ記録・Owner なら
    Owner のまま(新しいメンバーを作らない)。**名前は入り直すときと、そのあといつでも変えられる**。
    理由: 入り直すたびに別の人として登録されると、1 人が何行も記録を持ててしまい、「自己ベスト 1 行」の
    表(判断 28)が成り立たない。
44. **招待リンクでの参加は v1.4.0 では隠す。** Private Club House は次の版で、招待リンクはそのため
    のもの(判断 19)。参加の入口・Web の招待 URL・持ち主の招待パネルを出さない。**Coming Soon の予告は
    置かない**(PRODUCT_PRINCIPLES が採らない)。コードは残し、次の版で戻す(§7-3)。
    判断 42〜44 はすべて **v1.4.0 に入る**。
    → 「Private Club House は次の版」は判断 56(2026-11-14)で取り消した。`PRIVATE_CLUBS_ENABLED` は
    `false` のまま。

**2026-10-10 の判断**(製品オーナー確認。段取りは
[../plans/2026-10-10-club-ranking-rows.md](../plans/2026-10-10-club-ranking-rows.md)):

45. **順位表は結果ごとに 1 行。** 「各メンバーの自己ベスト 1 行」を撤回し、遊び終えた結果の 1 件 1 件が表に入る
    (同じ人が何度も並ぶ)。履歴の別画面は作らない。1 人が 1 つの表に持てる行は `rankingRowsPerMember`(50)
    までで、超えたらその人の最も悪い行から落ちる(リードの設計注記: 保存量と荒らしの上限。到着順で落とさない
    のは、上位に居る行を残すため)。デイリーは 1 人 1 結果のまま(§6-3)。LP の上位 3 行は同じ人が占めてよい
    (人で重複を除く表示は作らない — 2 つ目の順位の定義を持たない)。退けた案: 自己ベスト 1 行 + 本人だけの
    履歴 / 別節「最近の結果」。
46. **Club 画面のランキングはゲーム単位の棚。** ホームと同じカテゴリ見出しとタイル。表の画面でモードをチップで
    切り替える。モードは難易度順(クライアントで並べる)。表やデイリーから戻ったときは読み直さない
    (2026-10-22: Member 画面から戻ったときも。スクロールの位置も戻す。持ち主の `Remove`(`purge`)・`Rename`
    のあとだけ読み直す)。
47. **「あなたの順位」の節。** Club 画面の先頭に、自分が入っている表だけ(順位・件数・自分の値・1 つ上との差)。
    `GET /rankings/mine`。並びは棚と同じで固定。
48. **1〜3 位の印と、1 つ上との差を出す。** 「このぐらいなら原則に触れない」(製品オーナー)。印はその表の中の
    色分け・メダルで、持ち越す称号ではない。差は自分の最良の行にだけ、期限・通知・後ろとの差は無い。
    PRODUCT_PRINCIPLES「順位表」に同日追記。
49. **通報は行から消し、名前のシートの中に 1 つ。** 他人の行には何も置かない。日本語は「通報」→「報告」。
    持ち主の端末には出さない。完全に外す案は、PRODUCT_PRINCIPLES「通報と削除の手段を持つ」とストア規約
    (Apple 1.2「報告の仕組み」、Google Play UGC「アプリ内の報告システム」)と、1.4.0 の App Review メモ
    (Report を UGC の対応として書いた)に反するので退けた。
50. **Web 版のアンカー広告は Club 画面でもそのまま。** 「順位や結果の行に広告を混ぜない」は行の中の話で、Web 版の
    シェルの広告枠(ADS_POLICY「Web 版」)には及ばない。**ブロック機能は今は作らない**(Google Play は公開 UGC に
    ブロックも求めるが、1.4.0 は通った。審査で名指しされたときの予備案は下の未決)。
51. **自分の記録の削除は結果 1 件ずつ**(`DELETE /rankings/:gameId/:paramsKey/entries/:id`)。互換の
    `DELETE …/me` はその表の自分の全部の行を消す(v1.4.0 のクライアントのため)。

同日に、判断 42〜44 の実装についてリードが決めた設計上の注記(オーナー確認ではなく、実装の都合で決めた
こと。変えるときはこの文書を直す):

- **端末を識別する値は作らない**(判断 43 の限界。PRODUCT_PRINCIPLES「アカウントを作らない」と、
  端末識別子を触らない本書 §10 の約束)。「同じ端末」は、`sg.club` の `departed` に**秘密(member token)が残っている**ことで
  決まる。アンインストール・`Reset Local Data`・別の端末では復元できず、そこでの参加は新しいメンバーになる。
  だから、重複を残したくない人の手段は**切断の前に自分の記録を 1 件ずつ消す**こと(判断 42)であり、サーバは
  「同じ人」を推測しない。
- **自分で名前を変えても、通報は消えない**(`PATCH /me`。持ち主が変えるとき(`PATCH /members/:id`)は
  消える。§17-3)。消せば、通報された人が名前を変えるだけで数を戻せる。名前の規則は参加と同じ(§17-1)。
- **記録の削除は、先にその記録を作り直す未送信と「送った」の記憶を捨てる**(§4-2、§10)。削除の直後に
  キューの結果が記録を作り直さないため。
- **自分が作った挑戦は消さない**(`DELETE /challenges/:id/results/me`)。他の人の Result がぶら下がっている —
  消すのは自分の Result 1 件(と、ランキングでは自分の行 1 件)だけ。
- **取り下げた印は挑戦ごとに残る**(`withdrawn_results`)。デイリーの Result を消したあとの送信を
  `409 already_submitted` で断るためで、「最初に完了した結果が数える」(§6-3)を、消すことで迂回させない。
  ランキングの行には印を作らない(次の局がまた入るのが、自己ベストの表の通常の動き。§16-1)。
- **`departed` は最大 10 件で、バックアップに入れず、Reset が消す**(§4-1)。切断しても token が端末に
  残る点は §4-1 に書いた。
- **招待リンクの切り替えは 1 つの定数**(`PRIVATE_CLUBS_ENABLED`。v1.4.0 は `false`)。シェル(`app/clubGate.ts`)と
  `club/` の両方が読める場所に置く(§7-3)。

同日に、判断 37〜40 の実装についてリードが決めた設計上の注記(オーナー確認ではなく、実装の都合で
決めたこと。変えるときはこの文書を直す):

- **例外 — Minesweeper と Number Recall のデイリーは `Today` に載せず、ランキングの表へ送る**
  (判断 29 への例外。**オーナーはまだ確認していない**)。前者は初手で地雷が変わり、後者はやり直すたびに
  別の配置が配られるので、「全員同じ盤面」ではない。同じ盤面でないものを `Today` に載せると、その約束が
  嘘になる(§6-3)。オーナーが「この 2 本も `Today` へ」と決めるなら、判断 40 の一覧に足す。
- **自動送信より前に参加した接続は、同じ開示を Club の画面で受け入れるまで送らない**(§4-1 の `autoSend`、
  §10。**オーナーはまだ確認していない**)。v1.3.2 の手動ボタンで参加した端末は参加の画面で開示を
  見ていないので、更新した途端に送り始めると判断 37 の「同意は参加の画面で取る」が成り立たない。
  Club の画面の上の箱(開示 + `clubAutoSendAccept`)で同意を取り、取るまでは送らない。
- **デイリーは最初に完了した結果が数える**(§6-3)。失敗(`outcome: 'played'`)は**どこへも送らない** —
  送ればデイリーを黙って確定させてしまい、ランキングは `played` を見ない。数えるのは `completed` だけ。
- **未決 — デイリーの確定を参加の画面で言うか**: 参加している間は最初に完了したデイリーの結果が確定する
  (上)。参加の画面の `clubAutoSendDisclosure` はそれを言わない。言うなら新しい(または広げた)高リスクの
  文言で、オーナーの文言確認と 14 言語の門が要る。決まるまでは「言っていない」が現状(§6-3、§7-4)。
- **未決 — ブロック**(Apple 1.2「abusive users をブロックする手段」、Google Play UGC): 今は無い(判断 50)。
  審査で求められたら、端末内だけで「この名前を隠す」(サーバに送らず、`club` の保存キーが 1 つ増える)を予備案と
  する。
- **既知の制限 — 結果カードの 0.9 秒**: `useResultReveal` の「間」の間に盤面を離れると何も送られない
  (§10)。塞ぐにはゲームごとの変更が要り、v1.4.0 には入れない。
- **Cloudflare のプラットフォームエラーは非最終**: `X-Club-Api` の無い応答(プラットフォームの障害や制限など)は
  キューに残し、`X-Club-Api` が有って版が違うときだけ最終(§10)。
- Solitaire / Spider は版(めくり枚数・スート数)が digest に入るので、版ごとに別の `Today` の挑戦。
  Water Sort のデイリーは `{ tier: 'daily' }`(§6-3)。

**2026-10-22 に製品オーナーが確認した判断**(同日のマージの後、「これでいい」と確認。段取りは
[../plans/2026-10-22-club-member-view.md](../plans/2026-10-22-club-member-view.md)):

52. **メンバー一覧は Club の画面から別画面へ。** Club の画面には `Members` と人数の 1 行だけを残し、押すと
    Members 画面(§9「Members」)。持ち主の `Reported` の節も Members 画面の先頭へ移す(Club の画面は「遊び」、
    Members の画面は「人」)。理由: 一覧は Public で今後長くなり、棚・あなたの順位・`Today` の下で Club の画面を
    伸ばし続けるため。退けた案: 一覧をその場で畳む(先頭 5 人 + 「すべて見る」。畳んでも 50 行は 50 行のまま) /
    名前の検索欄(探す機能は公開プロフィール化への一歩で、今は要らない)/ 一覧を無くして人数だけにする(「誰が
    居るか」が消える)。
53. **Members 画面は新しい順 50 人 + `これより前のメンバーを見る` で 50 人ずつ。** `GET /members?before=<id>`
    (§5-3、§17-2)。無限スクロールではなく、押した分だけ読む(PRODUCT_PRINCIPLES が禁じる無限フィードの線の内側)。
    退けた案: 50 人で打ち切る(Private の 51〜100 人目が一覧から永遠に消える)。
54. **名前を押すとプレイヤー別ビュー(Member 画面)。** 名前・参加日・その人が入っている表(「あなたの順位」と同じ
    行: ゲーム · モード、順位、件数、最良の値、1 つ上との差)を見せる。載せるのは**表に既に出ているものだけ**で、
    通算・局数・最終プレイ日時・デイリーの結果・アバター・自由文は無い。判断 49 で引いた「公開プロフィールに寄せない」の線
    (§17-3)は、ここで引き直す: 表の寄せ集めまでは可、それ以外は不可。報告はビューの末尾の 1 つになり、
    名前のシート(判断 49)は廃止する。持ち主の端末でも名前は押せ、ビューの末尾に `Rename` / `Remove` が出る
    (一覧に居ない人にも対処できる)。退けた案: 名前のシートに表を足す(シートが伸びて画面になるだけ)/ ビューに
    「N 局」や「最近の結果」を置く(履歴の別画面は判断 45 で退けた)。
    PRODUCT_PRINCIPLES「順位表」に同日追記。

**2026-10-29 に製品オーナーが確認した判断**(エミュレータの画面を見て「1.6.3 に入れる」と判断。1.6.3 は採番されず、
同日に決まった 1.7.0 で出る — `docs/RELEASE_CHECKLIST.md` の 2026-10-29 の節):

55. **ホームの 2 つの入口の題名の前に、線のアイコンを置く。** Club House(§2-2 の見出し、§2-3 の題名)は
    2 人の人(`IconPeople`)、すぐ下の `近くの対戦相手を探す` / `対戦に戻る`
    ([nearby-multiplayer.md](nearby-multiplayer.md))は中心から両側へ広がる電波(`IconNearby`)。
    色は文字と同じ薄いインクで、文字の色・大きさ・太さは変えない。題名の下の行(Club 名・
    `Join a new Club House`・副題)は題名の文字の位置にそろえる。理由: 2026-10-23 にゲームのタイルへ
    盤面の絵が入り、文字だけの 2 行が棚の見出しと見分けにくくなった(オーナーの指摘「あまりに目立たないかも」)。
    アイコンは状態も件数も持たないので、§2-2 の「数字を出さない」と §2-3 の「バッジ・点滅…は無い」の内側に
    あり、「タイル・カテゴリ・お気に入りより目立たない」も保つ — 見分けるためのもので、呼び込むためのもの
    ではない。2 行は同じ扱いにする(近くの対戦の行は「Club House と同程度の控えめなテキスト行」と
    決まっているため)。退けた案: アクセント色の角丸の地にアイコンを置く(「最近遊んだ」の行と同じ形になり、
    ゲームへの近道に見える。タイルより目立たないという線も崩れる)/ 文字を濃くするだけ(棚の見出しと
    見分けにくいまま)/ Bluetooth・Wi-Fi のマーク(機能はどちらでもつながり、どちらも他社のロゴ)/
    家の形(「ホームへ戻る」に読める)。

**2026-11-14 に製品オーナーが確認した判断**(Issue の整理で #161・#164 を閉じたとき):

56. **Railway セルフホストの Host 導線は作らない。** §8-1〜8-4 の `Create my Club`・説明画面・
    Setup Key・claim・Owner リンク・Hosting(referral リンクを含む)と、§13-3 の `Create your own Club`、
    Railway の one-click template は作らない。事業者上での確認(下の「外部確認」6〜9)は確かめない。
    判断 16 の Private の Owner 画面、判断 19 の「その次の版」、判断 44 の「Private は次の版」は、これで
    取り消す。判断 18 の紹介の形は、置き場所(§8-2・§8-4・§13-3)が無くなるのでアプリに入らない。
    Simple Games が招待コードを発行しない線は変わらない。アプリで Club を作る入口は Managed Club House の
    オーナーの入口(UI の `Owner space`。2026-10-23 の判断、managed-clubs.md §4・§7)。
    `PRIVATE_CLUBS_ENABLED` は `false` のまま。判断 44 の「次の版で戻す」が無くなったので、`true` にする
    予定は無い。この定数が閉じているのは、自前の Club の招待リンクでの参加と、自前の Club の持ち主の
    `Invite` で、Managed の招待は別に開いている(managed-clubs.md §7)。サーバの self-hosted API
    (`POST /claim`・`/hosting` を含む §5)と契約テストは変えない(PROJECT_CONTEXT「Managed Club House」)。
    §8-1〜8-4 と §13-3 は作らなかった設計の記録として残し、§8-5 の切断は今の契約のまま。

**2026-11-15 に製品オーナーが確認した判断**(対応ゲームの見直し。計画は
`docs/plans/2026-11-14-club-coverage.md`):

57. **契約を持つゲームを 35 → 49 本に広げる(2026-11-15、製品オーナー確認)。** 2026-10-17 以降の新作が
    「結果と比較軸が固まるまで登録しない」としていた保留を解き、結果画面の数字をそのまま使える 14 本に契約を足す:
    時間群に Unblock Puzzle / Loop Puzzle / Bridges / Pipe Link / Make the Target / Tangram、手数群に Light Grid /
    Color Flood / Chain Territory、スコア群に Snake / Gem Swap / Bounce Up / Formation Fire / Scopa。時間群の 6 本は
    デイリーが全員同じ盤面なので `Today` へ(判断 40 の 21 本 → 27 本)。Tangram のデイリーは Medium の 12 図形の
    1 つでフリープレイでも遊べ、12 日ごとに決まった順で戻るが、その日の盤面が全員同じという `Today` の約束は守れるので入れる。
    **入れない 31 本**: (a) 勝ち負けしか無い 13 本(判断 30 の 4 本と、同じ理由の Chess / Nested Tic-Tac-Toe / Nim /
    Backgammon / Daifugo / Sevens / Old Maid / Durak / Texas Hold’em)。(b) 結果画面に成績を比べる数字が無いか、
    勝てば全員同じ値になる 8 本(Peg Solitaire / Knight’s Tour / Three Peaks / Hanoi Towers / River Cargo /
    Road Weave / Crazy Eights / Indian Rummy)— 入れるには結果画面に時間や得点を足すことになり、各 RULES の
    「時計を出さない」などの判断を覆すので、足さない。(c) 数字はあるが比べる表にならない 10 本(Brick Breaker /
    Bubble Pop / Echo Pads / Maze Escape / Frost Route / Ridge Cannons / Paddle Rally / Fleet Search / Spades /
    Blackjack)— 表が同じ値で埋まる、抜け道がある、自分の成績だけを表さない、レベルや端末で比べられない、のどれか。
    (c) で新しく置いた物差しは**飽和**: ほぼ全員が同じ値に揃う軸は、同値を提出順で並べる表になり、勝った回数と
    同じく成績を比べない(判断 30 の理由と同じ)。理由はゲームごとに各 RULES の Club House の節が持つ。
    Light Grid / Color Flood は結果画面の Undo で同じ盤をもう一度クリアしても 2 行目を送らない(ゲームの統計が
    数える最初のクリアだけ)。Scopa は負けた試合も自分の得点で送る(Gin Rummy / Yacht と同じ)。Chain Territory は
    勝った局だけ送る。Falling Blocks / Marble Weave(`in-development`)は対象外。

**2026-12-04 に製品オーナーが確認した判断**(12 か月パスの計画
`docs/plans/2026-12-03-managed-club-pass.md` の中で):

58. **判断 11 の費用の前提を外す。** Club House と、会員同士のオンライン対戦の接続には、PixApps が
    運営するサーバーが要る。正典にはそれだけを書き、費用の内訳(料金の額・プランの名前・枠の数字)を
    書かない(ここまでがオーナーの判断)。これを受けて、判断 11 の「固定費が限りなくゼロに近いこと」
    「前提が崩れたら機能を削るかデプロイを畳む」を取り消す。Core の無料・無制限・通常バナーだけの
    体験を費用回収のために変えないことは変わらない(PRODUCT_PRINCIPLES「Club House のサーバー」)。
    同じ日に決めた、12 か月パスの販売を終えるときの扱いは managed-clubs.md §9「販売を終えるとき」。

    (整理。オーナーの新しい判断ではなく、すでにある判断との突き合わせ: 判断 11 の「利用者への課金・
    サブスク・広告の強化で埋めない」のうち、回数追加リワードは 2026-12-01 にサーバー維持費の補填として
    認めた(PRODUCT_PRINCIPLES「Club House のサーバー」)。オーナー向け 12 か月パスは、オーナー向けの
    サービスとして 2026-12-03 に承認した(同「広告と課金」「Managed Club House」)。公式 Public の
    メンバーを課金必須にしないこと、自動で更新される課金を作らないことは変わらない。)

59. **契約全体を削除しても、12 か月パスの行は残す(2026-12-05、製品オーナー確認)。** 残すのは、購入を
    一方向に変換した識別子・プラットフォーム・テストか本番か・商品・時刻・期間・状態と、パスに付いた印。
    消すのは、契約との結び付き・暗号化したストアの参照・注文 ID の鍵付きハッシュ・再確認の予定・契約の
    結び付けの値・契約に付いた印。行ごと消す案と、ストアの参照と注文 ID の鍵付きハッシュまで残す案は
    採らなかった。
    行を残すのは、販売と返金の件数と履歴が削除で変わらないようにするためと、同じ購入がほかの契約から
    送られたときに、反映済みの購入として答えるため。残る行に、どの契約のものだったかは残らない。正本は
    managed-clubs.md §9「パスの API」の「サービスが購入について持つもの」。

**外部の事実確認**(#161 Phase 0 と `simple-games-club#1` の未完了項目。確認できるまで
文言と数字を出さない。**6〜9 は判断 56 で Host 導線を作らないと決めたので、確かめない**):

6. 事業者は **Railway を第一候補**とする(#161 のとおり)。one-click template で
   persistent volume / healthcheck / 環境変数 `CLUB_SETUP_KEY` の入力と再設定 /
   serverless 既定 OFF が揃う見込みで、段取りの PR B の deploy で実際に確かめる。
7. 少人数(5〜10 人、週数回)での実コスト。**計測値が出るまで金額を書かない**。
8. referral commission と template kickback の併用は**前提にしない**(製品オーナー
   判断)。両立すれば副次収益が 2 つになる、というだけで、どちらも Shared の採用条件
   ではない。未確認のまま収益に数えない。
9. 事業者が利用者ごとに referral リンクを発行していること(Host が自分のリンクを
   §8-4 に置ける前提。Railway には referral program がある見込みで、PR E で確かめる)。
   リンクを template の導線へ「引き継ぐ」仕組みは**要らない** — Host のリンクを
   そのまま開くだけで、加工も追跡もしない(§8-4)。
10. **Public を Cloudflare の無料枠で運用できるか**(判断 11 の前提そのもの)。
    **2026-10-02 に前半が確かめられた**: Workers + SQLite-backed Durable Object の実装が
    Node 版と同じ契約テスト 56 本を通し、本番 `club.pixapps.ai` への往復 114 リクエストが
    すべて契約どおりに返った(サーバエラー 0、中央値 184 ms。`simple-games-club#2`、
    同リポジトリの docs/cloudflare.md §7)。費用の driver は同 §2〜§5 に一次資料付きで
    書いた — 無料枠の上限は「止まる」であって課金ではなく、1 日 10 万リクエストが天井。
    **後半 — ダッシュボードの実測値(rows read / written、duration、保存量、請求 0)— は
    未読で、金額は書いていない。** 一覧(`GET /challenges`)と記録(`GET /records`)の
    読み量が Club の大きさに比例することが分かり、PR C で件数と記録を行で持つ形に直した
    (§15-3)。本番での再計測は PR F。
    **2026-12-04: 判断 58 で前提を外したので、この確認は閉じる。** 上の「無料枠の上限は…天井」は
    2026-10-02 の時点の記録で、いまの条件ではない。ダッシュボードの実測値は未読のまま。
11. **表示名の安全策がどこまで要るか。** 表示名が pixapps.ai の公開ページに出る以上、
    長さ・文字種の制約と通報・削除の手段が要る。14 言語を一人で見る前提で、どこまでが
    現実的かを決める。 **2026-10-02 に判断 32・33 で決めた**(§17-1、§17-3)。

**このリポジトリの外**: サーバの実装(Node + SQLite + 1 volume)と template は
[yosuke1024/simple-games-club](https://github.com/yosuke1024/simple-games-club)
(2026-09-09 作成)。§5 の契約テストをそちらに置き、`X-Club-Api: 1` を返す最初の版が
デプロイできた時点で、こちらの段取りの PR C に入る。名前は製品語の Club に合わせた
(§1 — Shared / SharedHost / Server は実装側の語)。**最初の版は同日に置いた**: §5 の
全エンドポイント、§5-4 の JSON をそのまま fixture にした契約テスト、Dockerfile、
`railway.toml`(healthcheck・app sleeping OFF)。残りは事業者の template、Web ビルドの
同梱、事業者上での往復確認(段取りの PR B の「受け入れ」)。→ template と事業者上での確認は、
判断 56(2026-11-14)で行わない。

## 15. Public Club House 固有のもの(2026-10-02、段取りの PR C)

Public は PixApps が運用する 1 デプロイ(§14 判断 10)で、`simple-games-club` の `wrangler.toml`
がその設定である。契約(§5)は Private と同じで、違いは**サーバの設定と、アプリが名前で知る
endpoint 1 つ**だけ。Public にあって Private に無いエンドポイントは作らない
(PRODUCT_PRINCIPLES「2 つのデプロイ」)。

### 15-1. 開かれた参加

- サーバ: 環境変数 `CLUB_OPEN_JOIN=1` で `POST /join` が `{ nickname }` だけを受け付ける
  (role は member)。`GET /health` が `open: true` を返す。招待 token と Owner リンクは
  今までどおり効く。Private は未設定(= 招待制)。
- アプリ: `club/public.ts` の `PUBLIC_CLUB_ENDPOINT`(`https://club.pixapps.ai`)が、アプリが
  名前で知る唯一のサーバ。入口は Discover 画面(接続 0 件)の `Join the Public Club House` と、
  All Clubs の末尾(Public に未接続のとき)。参加画面は**開示が先**: 「ニックネームと結果は
  Public Club House のみんなと pixapps.ai の公開ページに表示されます」
  (`clubPublicDisclosure`、高リスクキー §11)と、「参加している間は、遊び終えた結果が自動で送られます」
  (`clubAutoSendDisclosure`、§7-4。Public でも Private でも同じ)→ nickname → `Join and Play`。
- Web 版(pixapps.ai)からも同じ画面で参加できる。そのために Public のサーバは
  `CLUB_CORS_ORIGINS` に `https://pixapps.ai` を持つ(アプリの origin 2 つは常に許可。
  `src/http/cors.ts`)。
- 1 端末 1 ニックネームで、アカウントは無い(PRODUCT_PRINCIPLES)。**同じ端末で入り直すと同じメンバーに
  戻る**(§7-4、判断 43。端末を識別する値は作らず、`departed` の秘密で決まる)。表示名の制約・通報・
  削除は PR F(§14 外部確認 11)。**自分の名前の変更と記録の削除は、本人が Settings からできる**(§9、§17-3)。

### 15-2. デイリーの順位表 — 盤面ごとに 1 つの挑戦

§6-3 のとおり。新しいモードもサーバ側の盤面生成も無く、`POST /challenges` が同じ盤面を
1 つにまとめ、`daily` の印で Club 画面の `Today` に集まる(§9)。`daily` が付くのは、全員同じ盤面の
デイリーを持つ **21 本**(§6-3、判断 40。2026-11-15 に 27 本、判断 57)。Minesweeper(初手で盤面が
変わる)と Number Recall(やり直すたびに配置が変わる)のデイリーは、全員同じ盤面ではないので付かず、
ランキングへ行く(リードの設計注記)。サーバは結果を**ゲームの軸で上位 N 人**に並べて返し
(`GET /challenges/:id/results`)、要求した本人の行は常に含める — 1 日に多くの人が集まる `Today` で、
到着順の先頭 200 件だけでは良い記録が見えなくなるため。

### 15-3. 読み量

`GET /challenges` の `resultCount` と `GET /records` は、結果が届いたときにサーバが行として
持つ(`challenges.result_count`、`records` テーブル。schema v2、v1 からは起動時に移行)。
一覧と記録の読み量が Club の大きさに比例しなくなる(§14 外部確認 10)。応答の形は変わらない
— 実装の選択であって契約ではない(§0)。

### 15-4. PR C に入れなかったもの

- **LP 向けの読み取り専用ビュー** → PR G。LP に何を出すか(BRAND「表現ルール」)が決まって
  から形を決める。認証無し・キャッシュ付きの公開 API になる見込みで、Public の設定で
  有効化する(Private にも同じコードがあり、設定で閉じている)。
- **表示名の安全策、通報と削除、本番の計測データの作り直し** → PR F(§14 判断 17、外部確認 11)。
- **Public の `maxMembers`** は 10,000(§14 判断 26。`wrangler.toml` の `CLUB_LIMITS`)。
- **ランキング**(§16)は PR C の後の PR R で入る。

## 16. ランキング — ゲーム × モードの自己ベスト表(2026-10-02、段取りの PR R)

§14 判断 28〜31。「同じ盤面でだけ比べる」はデイリー(§6-3、`Today`)に限り、それ以外の局は
**ゲーム × モードの表**に各メンバーの自己ベスト 1 行として入る。Public も Private も同じ。
**表は、遊び終えた結果が自動で送られて育つ**(§2-2。2026-10-02 まではボタンを押した結果だけだった)。
表に並ぶのは**遊び終えた結果の 1 件 1 件**(2026-10-10、判断 45。それまでは各人の自己ベスト 1 行)で、
盤面は人ごとに違う — 運も含めて比べる(判断 28)。Minesweeper と
Number Recall のデイリーもここに入る(リードの設計注記。§14 末尾)。

### 16-1. 契約

- 表の鍵は `gameId` + `paramsKey`(§6-1。難易度・ティア・設定。1 つしか無いゲームは
  `standard`)。`paramsKey` は**クライアントの契約が計算して送る**(`^[a-z0-9-]{1,40}$`)。
  サーバは形だけ検査し、`params` も形(小さな JSON)だけ見て保存しない。並べる軸は `order`、
  向きは `direction`(§6-1 の表)。同値は先に出した人が上。
- 送るのは結果画面が表示した事実だけ(§5-5)。`outcome: 'played'`(負け・ギブアップ)は表に
  入らない。サーバは `played` を受けても何も変えずに現状の行を返すが、2026-10-02 からクライアントは
  `played` を**そもそも送らない**(§6-3)。
- `POST /rankings/results` の本文は `POST /challenges` と同じ形(§5-4)から `title` と
  `daily` を除いたもの。加えて任意の **`clientId`**(2026-10-10。`^[A-Za-z0-9_-]{8,64}$`。端末がキューへ入れる
  ときに作る乱数で、人や端末を識別しない。§4-2)。サーバは同じメンバーの同じ `clientId` を 2 回目以降は
  **挿入せず**、最初の行を `200` で返す(`improved: false`)— 応答が失われて再送されても行が重複しないため。
  無ければ(v1.4.0 のクライアント)重複は防げない。`boardDigest` は §6-4 を持つゲームだけ(無ければ null)。`seed` は
  **空でもよい**(アーケードは盤面を名乗らない)。応答は `{ gameId, paramsKey, improved, entry,
entryCount }` — `entry` は入った行、`improved` はこの行がその表での自分の最良か。上限(下)で今入れた行自身が
  落ちたときだけ `entry: null`・`improved: false` で、件数は変わらない。順位は返さない(結果画面は数字を
  **出さない**、§2-2)。
- サーバは `src/contracts/games.ts` に 52 本(先行版 3 本を含む。2026-11-15、判断 57 で 49 本)の `{ order, direction }` を
  持ち、ここでだけ `facts` を読む(§5-4)。知らないゲーム、形の悪い `paramsKey`、軸の無い `completed` の
  facts は `400`。軸の名前は群ごとに固定: 時間は `elapsedSeconds`、手数は `moves`、
  Hit and Blow は `attempts`、スコアは `score`(2026-11-15 の 14 本は `elapsedSeconds` / `moves` /
  `score` のどれか)。
  **14 本はサーバの schema v8 と一緒に出る**(2026-11-15、判断 57): テーブルは変えず、`upgradeToV8` が
  `rerankResults` を呼んで、契約の無かったころに軸なしの `completed` として保存されたそのゲームの挑戦の結果を
  並べ直す(順位の変わった行だけ書き直すので、2 度走っても何も変わらない)。ランキングの行は直す必要が無い —
  契約の無いゲームの `POST /rankings/results` は `400` で断られていたので、表は空から始まる。出す順は
  サーバが先: 新しいクライアントが先に出ると、新しいゲームのランキング送信は `400 invalid_request` で
  捨てられ、再送されない(§10)。
- 保存(2026-10-10、schema v6): `ranking_entries` は **1 結果 1 行**で、主キーは到着順の `seq`(`Entry.id`)。
  `completed` は必ず入る。**1 人が 1 つの表に持てる行は `rankingRowsPerMember`(50)まで**で、超えた分はその人の
  最も悪い行から落とす(保存量と荒らしの上限。挿入のたびに自分の行数を member 索引で数える — 普段は上限 + 1 行。
  上限を下げたあとの最初の書き込みでは超えた分をまとめて落とし、設定した上限が次の書き込みから保たれる)。`rank` は
  「自分の最良より良い行 + 同値で先の行」の数 + 1(範囲検索 2 本。OR では索引の範囲が効かず全走査になる)。
  表の読みは上位 N 行 + 自分の最良の 1 行 + 順位を数える走査(上限 `rankingRankScan`、既定 1,000 行。
  それより下なら `rank: null`)+ 1 つ上の値 1 行で、Club の大きさに比例しない(§15-3 と同じ考え)。表の一覧
  (`GET /rankings`)は書き込み時に維持する集計行(結果の件数 `entry_count` と 1 位の行 `leader_seq`)を
  読むだけ。`GET /rankings/mine` は自分の行の索引 `(member_id, game_id, params_key, value)` から表ごとの最良を
  取り、表ごとに 1 位・順位(上限 `rankingMineScan`、50)・1 つ上を読む。
  `GET /records` は各表の 1 位を旧い形で返すだけ(PR C の `records` テーブルは v3 で捨てる)。
- **自分の結果は 1 件ずつ消せる**(2026-10-02 判断 42、2026-10-10 判断 51): `DELETE /rankings/:gameId/:paramsKey/entries/:id`
  (§5-4)がその行を消し、件数と 1 位を直す(表が空なら集計行も消す)。ほかの自分の行は残り、消したあとの局も
  また表へ入る(取り下げた印は作らない)。互換の `DELETE …/me` はその表の自分の全部の行を消す。

### 16-2. 画面

```text
← [▦] Sudoku                                    ← 表の画面(club/ui/RankingScreen)。ゲーム単位
[Easy] [Medium] [Hard]                          ← モードのチップ。一覧に在るモードだけ、難易度順
#3 · 24 entries · 4:31 · 0:33 to the next rank  ← 自分の最良の行(あるときだけ)
  ①  Ken     3:58   Mistakes 0  Hints 1        ← ①②③ は金・銀・銅の印
  ②  Ken     4:10   Mistakes 1  Hints 0        ← 同じ人が何度も並ぶ
  ③  You     4:31   Mistakes 2  Hints 0  [Delete]  ← 自分の行は You。削除は行ごと
  4  Mika    5:05   …
  …(上位 50)
  —
  87 You     …                                  ← 自分の最良が 50 位より下なら末尾に
24 entries · One row per result
```

- Club の画面(§9)の棚のタイルを開くとこの画面(そのゲームの全モード。2026-10-10)。モードは画面上部の
  チップ(`role="tablist"`)で切り替え、押すたびに `GET /rankings/:gameId/:paramsKey` を 1 回(本人の操作の
  直後だけ。`ClubRoot` の stack は最上段を置き換え、戻るは常に一覧へ)。既定は自分の行がある最初のモード、
  無ければ先頭。チップに並ぶのは一覧に在るモードだけ(誰も入っていない表は存在しない)。1 表のゲームは
  チップ無し。`Reload` 以外に通信は無い(§10)。
- 表の題は `Sudoku · Hard` の形で、モード語は `modeLabel` が読む(§6-1「タイトルのモード語」)。
  `paramsKey` を素のまま見せない(`Hearts · normal` や `Mahjong Solitaire · turtle` は出ない)。
  モードの並びは `modeOrder`(`club/ui/common.tsx`。2026-10-10): easy < medium = normal < hard、N×N は N の
  昇順、Mahjong は `levelRange` の下限、Solitaire は draw-1 < draw-3、Spider は 1 < 2 < 4 suits、Schulte は大きさ →
  ascending < descending < odd-then-even、Dots and Boxes は small < medium < large、Quick Math は addsub <
  multiply < divide < missing < mixed、Snake は slow < normal < fast、Bounce Up は normal < wide(この 2 つは
  2026-11-15、判断 57。Chain Territory の easy < normal < hard、Gem Swap の easy < normal、Light Grid /
  Color Flood の N×N は上の規則のまま)、知らないキーは最後に文字順。サーバの `gameId` / `paramsKey` の文字列順は
  そのままで、並べるのはクライアント(`titles.test.ts` が全キーの順序を固定)。
- 数字は結果画面の `facts` を `club/ui/common.tsx` の `axisText` / `factsLine` で描く(§11)。
- 件数(`entryCount`。結果の行数)は自分の 1 行と末尾に出す。Core の画面には出ない(§2-2「数字を出さない」)。
- **1〜3 位の行の印**(2026-10-10、判断 48): 順位の数字を金・銀・銅の丸地に置く(CSS のトークン。絵文字・画像は
  使わない)。その表の中の印であって、持ち越す称号ではない。
- **自分の最良の行の 1 行**(表の先頭。2026-10-10、判断 48): `{m} 位 · {n} 件 · 値 · 1 つ上まで {gap}`。`gap` は
  `me.nextValue` との差(時間は `formatDuration`、ほかは `{label} {n}`)。1 位(`nextValue: null`)なら差は出ない。
  `rank: null` なら番号を出さず値だけ。
- **自分の行にだけ削除ボタン**(2026-10-02 判断 42、2026-10-10 判断 51。自分の行は何本あってもそれぞれに。
  上位の行にも、末尾に足した自分の行にも。表示語は既存の `clubDeleteConfirm`(「削除」)、アクセシブルな名前は
  `clubDeleteRecord`。静かな文字ボタンで危険色ではない): 押すと確認(ConfirmDialog、danger。
  `clubDeleteEntryTitle` / `clubDeleteEntryBody` / `clubDeleteConfirm`。「この結果だけが消える・ほかの結果は残る・
  元に戻せない」)。確認したら `DELETE /rankings/:gameId/:paramsKey/entries/:id` → この画面を読み直す(この端末の
  未送信は捨てない — 未送信は別の局の結果で、消した行とは別の行になる)。ほかの人の行にボタンは無く、**名前を
  押すと Member 画面**(§9、§17-3。2026-10-22 までは名前のシート)。

### 16-3. 3 本の club モードの撤去と `Today` の `Play`

Sudoku / Minesweeper / Water Sort の 3 本が持っていた `mode: 'club'` と 4 つ目の保存枠
(`sd.saveClub` / `ms.saveClub` / `ws.saveClub`)は、デイリー以外の局を Challenge にしていた v1
の名残である。`Today` の `Play` はゲームを普通の入口で開き、プレイヤーがデイリーを遊ぶ
(§9「Challenge」)ので、**2026-10-02 に出荷前に取り除いた**。`saveClub` は一度も出荷されていない(v1.3.1 に無い)ので、
`gameKeys.test.ts` の golden から外した — 出荷後なら外せなかった。

取り除いたもの: `GameMode` の `'club'`、`createClubSession`、4 つ目の保存スロット(キー・スキーマ・
読み書き)、Root の `challenge` prop(`ChallengeStart`・`GameRootProps.challenge`・`openChallenge`・
digest 不一致の 1 行画面と、その `*ChallengeMismatch` の 14 言語)、`seedPrefix`。
残したもの: 各ゲームの `challenge/contract.ts`、`boardDigest`(Today の digest 照合とランキングの
`boardDigest`)、結果画面の `ClubResultAction`(2026-10-02 からは状態 1 行)、Water Sort のランキングの
ティア(`challengeTierOf`)。

**既知の制限(2026-10-02、未解決)**: `Today` の `Play` が渡すのは「Club から開いた」という印だけで、
「デイリーを開け」という意図はゲームへ渡らない。Quick Rules を終えていない人が `Play` から
ゲームを開くと、チュートリアルを終えた時点でそのゲームの普通の最初の局(Sudoku なら現在の
レベル)が始まり、デイリーではないので挑戦には入らない(結果は自動送信でランキングへ送られる)。
ホームへ戻って Daily を選べば挑戦になる。
spike には「挑戦から開いた局はチュートリアルの後にその盤面へ進む」分岐があったが、挑戦の盤面が
渡されたときにしか働かず、今の流れでは一度も通っていなかった。直すなら、シェルが「デイリーを
開く」入口(`GameEntry` の 1 値)を渡し、対応する 35 本(2026-11-15 に 49 本、判断 57)がそれを受ける
形になる(全ゲームに触れる変更なので codemod)。v1.4.0 までに直すかは製品オーナーの判断。

## 17. Public の運用 — 表示名・通報・削除・作り直し(2026-10-02、段取りの PR F)

§14 判断 32〜34・36。PRODUCT_PRINCIPLES「Public Club House だけの規則」の「表示名には長さと文字種の
制約を置き、通報と削除の手段を持つ。汎用のモデレーション基盤は作らない」を実装する。

### 17-1. 表示名の規則(サーバ、両デプロイ)

`POST /join` / `POST /claim` / `PATCH /members/:id` の `nickname`: NFC 正規化 → 前後の空白を落とす →
連続する空白を 1 つに → 制御(Cc)・書式(Cf)・私用(Co)・サロゲート(Cs)・未割り当て(Cn)を含めば
`400` → 文字(L)か数字(N)を 1 つ以上含む → 1〜24 文字。語の禁止表は持たない(14 言語を一人で
保てないし、回避もされる)。

### 17-2. メンバー一覧は読み切らない

`GET /club` の `members` は新しい順に `membersPage`(50)件、`memberCount` に総数。Private
(≤ 100 人)では実質いままでどおり。Club の画面の `Members` は総数だけの 1 行で、その 50 件は Members 画面(§9)
が出す(2026-10-22)。Members 画面は、さらに前のメンバーを**その人が押したときだけ** 50 人ずつ
`GET /members?before=<id>`(§5-3)で足す — Private の 51〜100 人目も一覧から消えない。それでも**読み切る
ことは無い**: 読むのは押した分だけで、自動で続きを取らず、全員を一度に読む経路も無い(読み量は Club の大きさに
比例しない。§15-3)。

### 17-3. 通報と持ち主の対処

- メンバーは、他のメンバーの**名前を押して開く Member 画面**(§9「Member」。入口は Members・ランキングの表・
  デイリーの結果。**2026-10-22、判断 54 でシートから置き換えた**。シートは 2026-10-10、判断 49 から。それまでは
  各行に `Report` ボタンがあった)の末尾の `Report` → 確認 → `POST /members/:id/report`。1 人 1 回(2 回目は
  `204` で何も変えない)。本文は無い — 名前そのものが通報の対象で、自由入力をもう 1 つ作らない。`Report` は
  静かなボタン 1 つで、確認(`clubReportTitle` / `clubReportBody`)も、終わったあとの `role="status"`
  の 1 行(`clubReported`。Member 画面ではボタンの上)も、シートのときと同じ。Member 画面に載せるのは名前・参加日・その人が入っている表の
  行だけ(通算・局数・最終プレイ・自由文は載せない — 公開プロフィールに寄せない。判断 54)。行の印は変えない。
  **持ち主の端末でも名前を押して開く**(2026-10-22。それまでは開かなかった)— そこでは `Report`(自分への
  報告は意味が無く、持ち主の対処は下の 2 つ)の代わりに、同じ `Rename` / `Remove` が末尾に出る。一覧に居ない人
  (ランキングの行から開いた古い参加者)にも対処できる。**自分の名前は引き続き何も開かない**。日本語の語は
  「報告」(`clubReport` 系の ja だけ。en と 12 言語は不変)。ストア規約(Apple 1.2、Google Play UGC。2026-10-10 に
  原文確認)は「報告の仕組みがアプリ内に在る」ことを求め、行ごとのボタンも置き場所も指定しない。
- 持ち主は `GET /members/reported` で通報の多い順に見る(Members 画面の先頭に `Reported`。2026-10-22 までは
  Club の画面の Members の上)。
  対処は 2 つ: `PATCH /members/:id { nickname }` で名前を変える(Result とランキングの行の名前も
  変わる。本人の端末は次に Club を開いたとき `me.nickname` から新しい名前を知る)、
  `DELETE /members/:id?purge=1` で外して結果ごと消す(ランキングの集計行と挑戦の `resultCount`
  も直す)。`purge` 無しの `DELETE` は今までどおり(名前つきで Result が残る)。
- **本人の側にも 2 つの手段がある**(2026-10-02、判断 42・43。§9 の Settings): `PATCH /me { nickname }`(自分の
  名前を変える。Result とランキングの行の名前も変わる。**通報は消えない** — 消えると、通報された人が
  名前を変えるだけで数を戻せるので。持ち主が `PATCH /members/:id` で変えたときだけ消える)と、
  `DELETE /rankings/:gameId/:paramsKey/me` / `DELETE /challenges/:id/results/me`(自分のランキングの行・
  デイリーの Result を **1 件ずつ**消す。メンバーのまま残る。通報は残る。作った挑戦は残る。デイリーの
  Result を消すと、その挑戦へは送れない)。Owner も使える。`purge` の持ち主の削除と、本人の削除は、
  同じ消し方(1 つの実装)を使う。
  Public では、自分でできない場合(端末を失った・別の端末だった)は、持ち主 = PixApps への連絡
  (プライバシーページ)でも消せる。
- 通知・自動判定・凍結は無い。持ち主が Club を開いたときに見る、だけ。

### 17-4. 本番の作り直し(判断 17)

計測用データの入った Durable Object は消さず、`wrangler.toml` の `CLUB_OBJECT_NAME` を新しい値に
して新しい object から始める(`idFromName`)。デプロイ後、持ち主が `scripts/claim-public.mjs` で
claim し(同じ setup key でよい。使用済みの記録は古い object の中)、クラブ名を `PixApps Club` に。
古い object は参照されないまま残る(保存量は僅か。消すには class の削除 migration が要るので、
別の判断)。

## 18. LP の読み取り専用ビュー(2026-10-02、段取りの PR G)

§14 判断 35。PRODUCT_PRINCIPLES「LP へ出すのは読み取り専用の抜粋だけ…2 つ目の順位表データベースを
持たない…リアルタイム更新は要らない」。

- `GET /api/v1/public?date=YYYY-MM-DD`(認証なし。`open` でないデプロイは `404`):
  `{ club: { name }, memberCount, today: [{ gameId, daily, resultCount, top: [{ nickname, facts }] }],
rankings: [{ gameId, paramsKey, entryCount, leader: { nickname, facts } }] }`。`today` はその日付の
  `daily` 付き挑戦ごとに完了結果の上位 3 人(サーバが §6-1 の軸で並べる。サーバが Result を
  順位付けする場所の 1 つ)。`date` 省略時は UTC の今日。
  **2026-10-02 の改定(判断 41)**: `rankings` は**最大 8 表**(件数の多い順、同数なら `gameId` / `paramsKey`)で、
  各表に `entryCount` と `top: [{ nickname, facts }]`(その表の軸で上位 3 人、同値は到着順)を持つ。
  `leader` は互換のため残す。読みは境界つきで(全走査しない)、5 分キャッシュはそのまま。
  **2026-10-10(判断 45)**: 表が結果ごとに 1 行になったので、`top` の 3 行を同じ人が占めることがある。人で
  重複を除かない(2 つ目の順位の定義を持たない)。`entryCount` は結果の行数。
- Worker は `caches.default` で 5 分キャッシュし(`Cache-Control: public, max-age=300`)、Node は
  ヘッダだけ。CORS は `CLUB_CORS_ORIGINS`(pixapps.ai)。
- pixapps.ai の Simple Games ページは、この JSON を取り、今日のデイリーの上位 3 人(名前と記録)と、
  **各ランキング表の上位 3 人**(最大 8 表。ゲーム名 + モード + 行)と、メンバー数を小さな 1 節に出す。
  `top` が無い応答は `[leader]` で描く。取れなければ節ごと出さない。Club House の UI は複製しない。
  文面は、ランキングが**遊び終えた結果の並び(2026-10-10 から結果ごとに 1 行。盤面は人ごとに違う)**であり、デイリーだけが全員同じ盤面で
  あることを正しく言う(「同じ盤面」を一般の約束として書かない)。
- プライバシーページに Club House の節(何を、どこへ、誰の管理下で、消し方)を足す(§13-6)。

### Spiderette への切り替え (2026-11-07)

Spider Solitaire は 7 列・52 枚に統一する。新しい結果の params は
`{ layout: 'spiderette', suitCount: 1 | 2 | 4 }` とし、paramsKey は
`spiderette-1-suit` / `spiderette-2-suits` / `spiderette-4-suits`。旧 104 枚版の
順位と比較しない。新しい配札は `ss2:` の digest を使い、旧版の params は新しい
ゲームの契約で受け付けない。表示上のモード語は既存のスート数の訳を使う。

サーバは変えない。旧 104 枚の表(`1-suit` / `2-suits` / `4-suits`)と `ss1:` のデイリーの挑戦は
サーバに残り、1.8.2 の端末はそこへ送り続ける。比べないことはクライアントだけで守る(1.8.3〜):

- **表**: `club/contract/challenge.ts` の `isCurrentTable` が、契約がもう作らない表を答える(Spider は
  `spiderette-` で始まらない鍵すべて。表を入れ替えたゲームだけがここに載る)。`GET /rankings` は Club の画面が
  読んだところで落とすので、棚のタイル・表の画面のチップに旧表は出ない。`GET /rankings/mine` の旧表は、タイルが
  開く既定のモードを決めない(`sortByShelf` が落とす)。Member 画面の行(`sortByShelf`)、オーナーの記録帳と
  アルバムの発行の選択肢も同じ。`titles.test.ts` は全契約の全キーがこの判定を通ることを見る。
- **自分の旧表の行は消せる**(1.8.3 の出荷前、2026-11-07): PRODUCT_PRINCIPLES「自分の記録は、本人が自分で、
  1 件ずつ消せる」は、ランキングの自分の行を**いつでも**消せると約束し、切断しても消えない。旧表の行はサーバに
  残るので、表の画面へ行く道を全部閉じると、その約束が 1.8.3 の端末では守れない(削除のボタンは表の画面にしかない)。
  だから **Your rankings だけ**が、自分が入っている旧表を今の表の後ろに並べる(`retiredByShelf`。並びは同じ棚の順)。
  題は `rankingTitle` が `clubLegacySpider` を挟んで `Spider Solitaire · 104 cards · 1 suit`(ja `104枚`)とし、
  Spiderette の `Spider Solitaire · 1 suit` と同じ名にならない。押すとその旧表を**単独で**開く — チップを出さず
  (今の表のチップと同じ語が並ばない)、題が旧表の名になり、自分の行の横に通常の削除(`deleteMyEntry`、id の無い
  古いサーバでは `deleteMyRanking`)がある。表の画面にはもともと `Play` もゲームを開く操作も無い。他の人の行は
  消せないので、Member 画面(他のメンバーの行)は旧表を出さないままにする。
- **デイリー**: §6-0「別の版の盤面の挑戦には `Play` を出さない」。`isCurrentBoard`(契約の `validateParams`)が
  受け付けない挑戦は、自分の結果がある(`mine`)ときだけ `Today` に並べ、Challenge 画面は `Play` の代わりに
  `clubDifferentVersion` を出す(自分の結果の削除はそのまま。同じ約束)。記録帳とアルバムの発行の選択肢の
  デイリーの行は同じ判定で落とす。
- 発行済みのアルバムが旧表・旧デイリーを含むときは、その行を描かず、「{n} 件の記録が利用できなくなって
  います」(`clubAlbumUnavailable`)の数に足す(新しい文言は作らない)。
- LP(pixapps-landing の読み取り専用ビュー、§18)はサーバの表をそのまま出す。別のリポジトリなので、
  同じ扱いにするならそちらで直す。
