# ストレージキーの規約

docs/ARCHITECTURE.md から 2026-09-05 に分割した全文。索引と要約は [../ARCHITECTURE.md](../ARCHITECTURE.md)。

Nearby Play は下表の KV / Preferences に保存しない。専用 native plugin のバックアップ対象外
ファイルに、インストール識別子・ローカルブロック・集まりのチャットと対局結果を保存する。
履歴の主キーは各端末で生成し、相手が送ったセッション ID を使わない。設定の「全データを削除」
ではこのファイルも消す。アプリのバックアップ／復元には含めない。
詳細: [nearby-multiplayer.md](nearby-multiplayer.md)、[backup.md](backup.md)。

| キー                    | 内容                                                                                                                                                                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `sg.settings`           | 共有設定(言語 / テーマ / 音 / 振動 / Reduced Motion)                                                                                                                                                                                 |
| `sg.iap`                | 広告削除購入状態のローカルキャッシュ                                                                                                                                                                                                 |
| `sg.review`             | ストアレビュー導線の状態(完了数 / 表示回数 / 解決済みフラグ)                                                                                                                                                                         |
| `sg.recent`             | 「最近遊んだ」のゲーム id(新しい順・最大 2 件)                                                                                                                                                                                       |
| `sg.categoryDisclosure` | 閉じたカテゴリのidと、閉じる時点のゲームid一覧(schemaVersion 1)。全開が既定。バックアップ・ローカルデータ削除の対象。                                                                                                                |
| `sg.favorites`          | 「お気に入り」に固定したゲーム id(**留めた順**・上限は実質なし)                                                                                                                                                                      |
| `sg.club`               | Club House の参加中・切断済みの接続、申請、契約キー、オンライン用の鍵など。**本人が書き出すバックアップに含む**。資格・同意などの除外は [backup.md](backup.md) を参照。ローカルデータ削除で消える。                                  |
| `sg.clubOutbox`         | Club House の未送信の結果(約 100 件・統合のあと古い順に捨てる。ランキング・デイリー・旧形式の 3 種の要素。**バックアップに運ばない**・ローカルデータ削除で消える。club.md §4-2)                                                      |
| `sd.*`                  | Sudoku(saveGame / saveDaily / saveFree / stats / progress / flags / prefs)                                                                                                                                                           |
| `so.*`                  | Solitaire(saveGame / saveDaily / stats / flags / prefs)                                                                                                                                                                              |
| `ms.*`                  | Minesweeper(saveGame / saveDaily / stats / flags / prefs)                                                                                                                                                                            |
| `ng.*`                  | Nonogram(saveGame / saveDaily / saveFree / stats / progress / flags / prefs)                                                                                                                                                         |
| `mj.*`                  | Mahjong Solitaire(saveGame / saveDaily / stats / progress / flags。**prefs なし**)                                                                                                                                                   |
| `tk.*`                  | Takuzu(saveGame / saveDaily / saveFree / stats / progress / flags / prefs — prefs はフリープレイのティアだけ)                                                                                                                        |
| `ft.*`                  | Futoshiki(saveGame / saveDaily / saveFree / stats / progress / flags / prefs)                                                                                                                                                        |
| `kk.*`                  | Kakuro(saveGame / saveDaily / saveFree / stats / progress / flags / prefs)                                                                                                                                                           |
| `nm.*`                  | Number Match(saveGame / saveDaily / saveFree / stats / progress / flags / prefs — prefs はフリープレイのティアだけ)                                                                                                                  |
| `ws.*`                  | Water Sort(saveGame / saveDaily / saveFree / stats / progress / flags / prefs — prefs はフリープレイのティアだけ)                                                                                                                    |
| `sp.*`                  | Sliding Puzzle(saveGame / saveDaily / stats / progress / flags)                                                                                                                                                                      |
| `mm.*`                  | Memory Match(saveGame / saveDaily / stats / flags)                                                                                                                                                                                   |
| `bb.*`                  | Brick Breaker(stats / progress / flags。**saveGame なし** — 下記)                                                                                                                                                                    |
| `sf.*`                  | Sky Fighter(stats / progress / flags。**saveGame なし** — 下記)                                                                                                                                                                      |
| `tm.*`                  | 2048(saveGame / stats / flags。デイリーもレベル進行もない)                                                                                                                                                                           |
| `bp.*`                  | Block Puzzle(saveGame / stats / flags。同上)                                                                                                                                                                                         |
| `ld.*`                  | Ludo(saveGame / stats / flags / prefs。統計は難易度別。デイリーが無いので 1 枠)                                                                                                                                                      |
| `cg.*`                  | Crown Grid(saveGame / saveDaily / stats / flags / prefs — prefs は最後に選んだ難易度だけ。issue #194)                                                                                                                                |
| `np.*`                  | Number Path(同上の 5 キー)                                                                                                                                                                                                           |
| `sr.*`                  | Shape Regions(同上の 5 キー)                                                                                                                                                                                                         |
| `yt.*`                  | Yacht(saveGame / stats / flags。難易度もデイリーもないので prefs なし。issue #197)                                                                                                                                                   |
| `mc.*`                  | Mancala(saveGame / stats / flags / prefs — prefs は先攻の選択だけ。統計は難易度別)                                                                                                                                                   |
| `dm.*`                  | Dominoes(saveGame / stats / flags。先攻は牌で決まるので prefs なし)                                                                                                                                                                  |
| `hb.*`                  | Hit & Blow(saveGame / stats / flags / prefs — prefs は最後に選んだ難易度だけ)                                                                                                                                                        |
| `db.*`                  | Dots and Boxes(saveGame / stats / flags / prefs — prefs は最後に選んだ盤サイズだけ。統計はサイズ別)                                                                                                                                  |
| `bn.*`                  | Binary Balance(saveGame / saveDaily / stats / flags / prefs — prefs は最後に選んだ難易度だけ。issue #210)                                                                                                                            |
| `s6.*`                  | Sudoku 6×6(saveGame / saveDaily / stats / flags / prefs — prefs は最後に選んだ難易度とミスの即時表示)                                                                                                                                |
| `br.*`                  | Box Regions(saveGame / saveDaily / stats / flags / prefs — prefs は最後に選んだ難易度だけ)                                                                                                                                           |
| `ub.*`                  | Unblock Puzzle(saveGame / saveDaily / stats / flags / prefs — prefs は最後に選んだ難易度だけ。Web 先行公開のベータのキー — 下記)                                                                                                     |
| `sn.*`                  | Snake(saveGame / stats / flags / prefs — prefs は最後に選んだ速度だけ。デイリーなし。同上)                                                                                                                                           |
| `lp.*`                  | Loop Puzzle(saveGame / saveDaily / stats / flags / prefs — prefs は最後に選んだ難易度だけ。同上)                                                                                                                                     |
| `bg.*`                  | Bridges(saveGame / saveDaily / stats / flags / prefs — prefs は最後に選んだ難易度だけ。同上)                                                                                                                                         |
| `pg.*`                  | Peg Solitaire(saveGame / stats / flags / prefs — prefs は最後に選んだ盤だけ。デイリーなし。同上)                                                                                                                                     |
| `ch.*`                  | Chess(saveGame / stats / flags / prefs — saveGame は着手リスト(1 スロット、`MAX_PLIES` 12,700)、prefs は先後だけ。統計は難易度別と合計時間。デイリーなし。Web 先行公開のベータのキー — 下記)                                         |
| `gs.*`                  | Gem Swap(saveGame / stats / flags / prefs — saveGame は seed・色数・成立した入れ替えの列(最大 30)で、盤面は保存せず再生する。prefs は色数だけ。デイリーなし。同上)                                                                   |
| `pn.*`                  | Pipe Link(saveGame / saveDaily / stats / flags / prefs — 中断は 2 スロット独立、prefs は最後に選んだ難易度だけ。同上)                                                                                                                |
| `bo.*`                  | Bounce Up(stats / flags / prefs — prefs は足場の幅だけ。**saveGame なし**(ランの途中保存を作らない)・デイリーなし。同上)                                                                                                             |
| `ep.*`                  | Echo Pads(saveGame / saveDaily / progress / stats / flags / prefs — 中断は 2 スロット独立で run の位置だけ(列は seed から作り直す)、progress はレベルごとのクリアと次の attempt・今日のデイリーの attempt、prefs は Pace だけ。同上) |
| `ot.*`                  | Road Weave(旧 Overtake。progress / stats / flags / prefs — progress は開放の最前線、prefs は操作の形(Drag / Buttons)だけ。途中保存なし・デイリーなし。Web 先行公開のベータのキー — 下記)                                             |
| `tg.*`                  | Make the Target(saveGame / saveDaily / stats / flags / prefs — 中断は 2 スロット独立、prefs は最後に選んだ難易度だけ。同上)                                                                                                          |
| `nt.*`                  | Nested Tic-Tac-Toe(saveGame / stats / flags / prefs — prefs は先後だけ。統計は難易度別。デイリーなし。同上)                                                                                                                          |
| `sc.*`                  | Scopa(saveGame / stats / flags。**prefs なし** — 難易度は 1 段階、配り手はシードと交代で決まり、覚える設定が無い。デイリーなし。同上)                                                                                                |
| `tn.*`                  | Tangram(saveGame / saveDaily / progress / stats / flags / prefs — 中断は 2 スロット独立、progress は図形ごとの最短秒と各ティアの最後の図形、prefs は最後のティアだけ。同上)                                                          |
| `ck.*`                  | Checkers(saveGame / stats / flags / prefs。統計は難易度別)                                                                                                                                                                           |
| `rv.*`                  | Reversi(saveGame / stats / flags / prefs。統計は難易度別)                                                                                                                                                                            |
| `c4.*`                  | Connect Four(saveGame / stats / flags / prefs。同上)                                                                                                                                                                                 |
| `gm.*`                  | Gomoku(saveGame / stats / flags / prefs。同上)                                                                                                                                                                                       |
| `ss.*`                  | Spider Solitaire(spiderette.saveGame / spiderette.saveDaily / spiderette.stats / flags / prefs、旧 saveGame / saveDaily / stats は保管・バックアップ専用)                                                                            |
| `fc.*`                  | FreeCell(saveGame / saveDaily / stats / flags。**prefs なし**)                                                                                                                                                                       |
| `ht.*`                  | Hearts(saveGame / stats / flags / prefs。統計は難易度別)                                                                                                                                                                             |
| `gr.*`                  | Gin Rummy(saveGame / stats / flags / prefs。同上)                                                                                                                                                                                    |
| `bh.*`                  | Bunny Hop(stats / flags。**saveGame なし** — 下記)                                                                                                                                                                                   |

`cg.*` から `br.*` までの 11 本は Web 版で先行公開していたタイトルで、**2026-10-02 に
正式収録してスキーマを凍結した**(`docs/WEB_VERSION.md`「先行公開」)。キーの一覧は
`src/app/gameKeys.test.ts` が固定し、保存 payload の形は各ゲームの
`storage/releasedRecords.test.ts` が固定する。以後は移行だけで変える。

**2026-10-29 に、Web 先行公開だった残る 20 本のキーもすべて凍結した**(v1.7.0 の正式収録 —
`docs/WEB_VERSION.md`「先行公開」、`docs/RELEASE_CHECKLIST.md` の 2026-10-29 の節): `ub.*` / `sn.*` / `lp.*` /
`bg.*` / `pg.*`、`gs.*` / `pn.*` / `bo.*` / `ep.*`、`ot.*` / `tg.*` / `tn.*`、`lg.*` / `cf.*` / `tp.*` / `kt.*`、
`iv.*` / `pr.*` / `hn.*` / `me.*`(`ch.*` / `nt.*` / `sc.*` / `ni.*` は 2026-10-25 に凍結済み)。キーの一覧は
`src/app/gameKeys.test.ts` が固定し、保存 payload の形は各ゲームの `storage/releasedRecords.test.ts`(公開中の
Web ビルドで実際に遊んで保存された payload のリテラル)が固定する。以後は移行だけで変える。**下の各段落の
「ベータのキーなので凍結しない」は当時の記録で、いまは当てはまらない。** 取り下げた Falling Blocks の `fb.*` だけは
`'in-development'` のキーで、凍結していない。

`ub.*` から `pg.*` までの 5 本は **Web 先行公開(ベータ)のキー**(2026-10-17 に実装し、
2026-10-19 から Web 版で配信中 — `docs/WEB_VERSION.md`「先行公開」)。表は各ゲームの `storage/keys.ts`
(import ゼロの葉)が宣言する実際のキーで、registry の `storageKeys` はその `Object.values`、
`src/app/gameKeys.test.ts` の行が同じ並びで固定する。中身は各ゲームのルール文書の保存の節が
定める。**ベータのキーなので、スキーマは正式収録まで凍結しない**(正式収録が凍結点。それまでの
変更も黙っては行わず、ホームの告知を先に出し、`gameKeys.test.ts` の行と理由を同じコミットで
直す)。保存 payload の形を固定する `storage/releasedRecords.test.ts` は、正式収録のときに
配信した Web ビルドから採取した payload で作る(`docs/RELEASE_CHECKLIST.md` §0)。

`ch.*` から `ep.*` までの 5 本(No. 47〜51)も **Web 先行公開(ベータ)のキー**(2026-10-22 に実装し、
registry を `'in-development'` から `channel: 'web-beta'` にした。計画は
`docs/plans/2026-10-19-chess-gem-swap-pipe-link-bounce-up-echo-pads.md`)。2026-10-23(JST、UTC では
2026-10-22 17:33)の同期(landing main `0415eb18` — `7b95a94` の web ビルド)から Web 版で配信中で、`ch.*`〜`ep.*` の
初版は配信したビルドに入っており、ここから利用者の端末に届きうる(本番への反映はこのリポジトリからは観測していない。
以後の変更も黙っては行わない — 上の `ub.*`〜`pg.*` の段落の条件)。それまでの配信物のビルドでは 5 本とも扉が閉じていて、
どの画面からも書かれなかった — `docs/WEB_VERSION.md`「先行公開」。表は上の `ub.*`〜`pg.*` と同じく各ゲームの
`storage/keys.ts` が宣言する実際のキーで、
`src/app/gameKeys.test.ts` の行が同じ並びで固定し、中身は各ゲームのルール文書の保存の節が定める
(Chess §7・Gem Swap §7・Pipe Link §7・Bounce Up §5・Echo Pads §9)。スキャフォールドの `stats` / `flags` に、
スキーマと同じコミットで残りのキーを足した — 計画の決定事項の「予定」のとおりで、変わったキーは無い。
デイリーを持つ Pipe Link と Echo Pads は下の 2 スロット規則に従う(`src/test/savedGameSlots.test.ts`)。
条件は `ub.*`〜`pg.*` と同じ(正式収録まで凍結しない)。

`ot.*` から `tn.*` までの 5 本(No. 52〜56)は **Web 先行公開(ベータ)のキー**(2026-10-21 に実装し、
registry は 5 本とも `channel: 'web-beta'` — Make the Target / Nested Tic-Tac-Toe / Tangram は 2026-10-21 から、Overtake と
Scopa は 2026-10-22 に製品オーナーの指示で。Make the Target / Nested Tic-Tac-Toe / Tangram の 3 本は
2026-10-22(JST、UTC では 2026-10-21 17:38)から Web 版で配信中で、`tg.*` / `nt.*` / `tn.*` の初版は
配信したビルドに入っており、ここから利用者の端末に届きうる(本番への反映はこのリポジトリからは観測していない。
以後の変更も黙っては行わない — 上の `ub.*`〜`pg.*` の段落の条件)。Overtake と Scopa は
そのビルドでは扉が閉じていたが、2026-10-22(JST、UTC でも 2026-10-22 02:32)の同期(landing main `6204b78` — `3ed2b16` の
web ビルド)から Web 版で配信中で、`ot.*` / `sc.*` の初版もここから利用者の端末に届きうる(条件は同じ)—
`docs/WEB_VERSION.md`「先行公開」。計画は
`docs/plans/2026-10-20-overtake-make-the-target-nested-tic-tac-toe-scopa-tangram.md`)。表は上の `ub.*`〜`pg.*` と
同じく各ゲームの `storage/keys.ts` が宣言する実際のキーで、`src/app/gameKeys.test.ts` の行が同じ並びで
固定し、中身は各ゲームのルール文書の保存の節が定める。計画の決定事項の「予定」からは Scopa だけが
変わった(`sc.prefs` を作らない — `SCOPA_RULES.md` §9)。デイリーを持つ Make the Target と Tangram は
下の 2 スロット規則に従う(`src/test/savedGameSlots.test.ts`)。条件は `ub.*`〜`pg.*` と同じ(正式収録まで
凍結しない)。

Sudoku の 6 キー: `sd.saveGame`(中断したレベル)/ `sd.saveDaily`(中断したデイリー。
2 スロット独立)/ `sd.stats`(難易度別)/ `sd.progress`(解放レベルとベストタイム)/
`sd.flags`(チュートリアル完了)/ `sd.prefs`(ゲーム固有設定)。
Minesweeper はレベル進行を持たないため `progress` がなく、代わりに旗モードの
`ms.prefs` を持つ。Nonogram は ×モードの `ng.prefs` を持つ。Takuzu は逆に 5 キーで、
タップ 1 種で操作が閉じ、違反表示は設定でなく規則なので `prefs` に入れるものがない
(`TAKUZU_RULES.md` §4 / §9)。Futoshiki は同じ 5 つに `ft.prefs` を加えた
6 キーで、盤面をまたいで覚える設定がミスの即時表示 1 つだけあるからである
(`FUTOSHIKI_RULES.md` §5 / §11)。**キーの数は揃えるものではなく、そのゲームが
覚えるものの数である。**Solitaire は
Draw 1/3 の `so.prefs` を持ち、Memory Match はレベル進行も個別設定も持たない
(デイリーの記録は両者とも stats 内)。デイリーを持つパズルはいずれも中断が
「通常モード用」と「デイリー用」の 2 スロットで独立する。2048 と Block Puzzle は
デイリーもレベル進行も持たないエンドレスなので、中断スロットは 1 つだけで
`progress` もない(自己ベストは stats 内 — `GAME_2048_RULES.md` §9 /
`BLOCK_PUZZLE_RULES.md` §9)。

2026-12-30 追加の [CPU 戦の振り返り](../ARCHITECTURE.md#cpu-戦の振り返り)には専用キーを設けない。
`rv.saveGame`・`c4.saveGame`・`gm.saveGame` の任意フィールド `review` に中断中の着手を持つ。
旧版の保存からも再開できる。`ch.saveGame` は既存の着手リストを使う。終局後に棋譜を保存しない。

[REVERSI_RULES.md](../REVERSI_RULES.md) /
[CONNECT_FOUR_RULES.md](../CONNECT_FOUR_RULES.md) /
[BUNNY_HOP_RULES.md](../BUNNY_HOP_RULES.md) を唯一のソースとする。

- 共有レコードは `sg.` 接頭辞。ゲーム固有レコードはゲームごとの接頭辞。
- ゲーム固有設定は共有 `sg.settings` に混ぜず、そのゲームの接頭辞に置く
  (`sd.prefs`)。シェルの設定レコードがゲーム追加ごとに膨らまない。
- `sg.adState` / `sg.rcCache` は廃止(インタースティシャル頻度制御と
  Remote Config キャッシュは存在しない)。`sg.webAppPrompt` も廃止した
  (2026-09-11、issue #192 — Web 版のアプリ案内カードが常設になり、
  「何局遊んだか / 表示済みか」を覚える必要が無くなった)。**既存ブラウザに
  残っている値は読まないし書かないし消さない。** 表示可否に影響しないので、
  削除のためだけの migration は作らない。
- `kv` / `repo` / `SchemaDef` と schemaVersion 運用は全ゲームで共有する。
- **`loadRecord` は throw しない。** 壊れた JSON も、ストア自体の失敗も、
  スキーマ既定値に倒す。ただし「保存が無い」と「読めなかった」を同一視できない
  呼び出し側のために、`loadRecordWithStatus` が `readable` を添えて返す
  (使うのは広告削除の entitlement だけ。issue #96)。
- **起動時の読み出しは 1 段ずつ独立して守る**(`app/boot.ts`)。5 つの `await` が
  1 つの `try` を共有していた頃は、最初の失敗が残り全部を巻き添えにしていた —
  無関係なレコード 1 件が読めないだけで、設定が既定値に戻り「最近遊んだ」が
  空になる(issue #96)。
- ゲームごとに保存領域を分離し、一方の破損が他方へ波及しない(validate で防御)。
  ゲームの追加が既存ゲームの保存データを失わせてはならない。
- **中断スロットを 2 つ持つゲームでは、どちらのモードのレコードかを決めるのは
  「キー」であってレコード内の `mode` ではない。**両スロットは同じ形のレコードを
  持つので、スロット schema には期待するモードを渡し、食い違うレコードは
  破損として `null` に落とす。これを怠ると、フリーのキーに `mode: 'daily'` の
  正当なレコードが入ったときにそれが読み込まれ、再開した瞬間にアプリがもう一方の
  スロットへ切り替わる — プレイヤーは頼んだのと別のゲームか、空白の画面を見る。
  規則の遵守は `src/test/savedGameSlots.test.ts` が構造的に、各ゲームの
  `storage/slots.test.ts` が実レコードで確かめる。
- **`repo.ts` はキーごとに操作を直列化する。** 書き込みは全レイヤーで fire-and-forget
  (ゲームを保存待ちで止めない)なので、1 つのキーに対して複数の操作が同時に飛びうる。
  順序を保証しないと、最後に着地したものが勝ってしまう。実害が見えるのは
  「ローカルデータ削除」で、削除の瞬間に飛んでいた保存が後から着地するとレコードが
  復活し、削除ボタンが嘘をつく。ゲームは 1 手ごとに保存するので、宙に浮いている
  可能性が最も高いのは盤面である。
  - 逆向きも同じくらい重要: **削除の後に行われた保存は残さなければならない**
    (削除してから設定を変えた、遊び直した)。「削除より前に始まった書き込みを
    後から取り消す」方式ではこれを巻き添えで消す。頼まれた順に実行するのが唯一の
    正しい規則。
  - 読み出しも同じ列に載る(自分の書き込みが読める)。キーどうしは独立なので、
    遅い 1 レコードが他を待たせることはない。
- 「ローカルデータ削除」は `sg.*` と全ゲームのキーを消す。
- `checkedRecord` はクラブの鍵や接続を書き換える前に、データがない場合と読み取り・形式の
  エラーを区別する。エラーなら既存の値を既定値で上書きしない。読み取り・更新・保存結果の
  確認までを削除と同じキー別の列で行う。通常のゲームの `loadRecord` の扱いは変えない。
- **バックアップで移すキー**は全ゲームのキーと `sg.settings` / `sg.favorites` /
  `sg.categoryDisclosure` / `sg.recent` / `sg.club`。古いファイルに `sg.club` が
  なければ今の端末の接続を残す。ストアの購入状態 `sg.iap`、端末のレビュー導線 `sg.review`、
  未送信の結果 `sg.clubOutbox` は移さない。詳しくは [backup.md](backup.md) を参照。
  **どちらかに載っていない共有キーがあると `src/backup/keys.test.ts` が落ちる** ——
  新しい `sg.*` を足すときは、運ぶかどうかを決めるまで通らない。
- **各レコードの持ち主が形式を検証する。** Club の検証には `backup/owners.ts` で
  オーナー特典・オンライン同意・確認中の広告受付を取り除く処理を含む。復元は各レコードの `SchemaDef`
  を通すので、古いバックアップはそのゲーム自身の migration を通って入る。
  生の文字列を読み書きする `loadRaw` / `saveRaw` も他の操作と同じ直列化キューに
  載るため、飛んでいた保存が復元の後から着地することはない。

## No. 62〜66 のWeb先行公開キー

`iv.*` (Formation Fire、旧 Invaders)、`fb.*` (Falling Blocks)、`pr.*` (Paddle Rally)、
`hn.*` (Hanoi Towers)、`me.*` (Maze Escape)を独立した領域として追加。
全ゲームがsaveGame / stats / flagsを持ち、Paddle Rally / Hanoi Towers / Maze Escapeはprefsも持つ。
既存のキー・payloadは変更しない。お気に入りの受入上限だけ64から128へ広げ、
66本すべてを登録できるようにした。旧レコードはそのまま読める。

## No. 74〜76 のWeb先行公開キー

`df.saveGame / df.stats / df.flags`、`sv.saveGame / sv.stats / sv.flags`、`om.saveGame / om.stats / om.flags`を各ゲームの所有キーとして追加。すべてschemaVersion 1。途中保存はカードの完全な分割、手番、順位、パス数などの不変条件を検証する。勝敗確定後は保存を消し、順位別の回数とプレイ秒数を統計に記録。既存のキーは変更しない。リセット・バックアップへregistry経由で登録する。

## No. 83〜87 の Web 先行公開キー

| ゲーム | キーの接頭辞 | 中断・設定 |
| --- | --- | --- |
| Mini Golf | `mg.` | `saveGame` は本番のコース・各打数・球の停止位置、`saveDaily` は今日のホール。`stats` にコース別ベストを保持 |
| Shisen-Sho | `sz.` | `saveGame` と `saveDaily`。問題から削除順を再現し、経路とヒント数を検証 |
| Go 9×9 | `g9.` | `saveGame` は着手、パス、終局確認、死に石。`prefs` は黒白・CPU の強さ・対局中の地の目安（`showTerritory`） |
| Shogi | `sh.` | `saveGame` は初形からの手順。`prefs` は先後と CPU の強さ |
| Hanafuda Koi-Koi | `ko.` | `saveGame` は配札を決めるシード、選択と進行。`prefs` は 3、6、12 局の選択・札の月の数字（`showMonthNumbers`） |

5 本とも `stats` に戦績またはクリア記録とプレイ時間、`flags` に初回説明の完了を持つ。
全 20 キーが `schemaVersion: 1`。既存のキーに変更はない。BETA として保存内容の変更を
告知し、バックアップ・復元・全データ削除の対象には Web とアプリの両方で登録する。
中断からの再開時に CPU の着手を再探索しない。日付の異なる中断は通常の進行に触れず破棄する。
