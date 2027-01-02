# Simple Games — Project Context / Source of Truth

## 2.0.5（20007）正式収録

内部版 20006 の動作確認を経て、5 本を正式収録。Android 85 本（近隣対戦 32 本）、iOS 83 本（近隣対戦 30 本）。両ストアとも承認後に自動公開する。

花札・こいこい、将棋、囲碁・九路盤、四川省・二角取り、ミニゴルフを追加しました。ミニゴルフは各 18 ホールの 3 コース。初級から順にクリアして、パーを基準に自己ベストを目指しましょう。

## 過去の記録

2026-12-31 オーナー指定の 5 本を [Web 先行公開](WEB_VERSION.md#先行公開ベータ)の対象にした。
[花札・こいこい](KOI_KOI_RULES.md)、[将棋](SHOGI_RULES.md)、[ミニゴルフ](MINI_GOLF_RULES.md)、
[囲碁・九路盤](GO_9X9_RULES.md)、[四川省・二角取り](SHISEN_SHO_RULES.md)。
同日の追加判断で 5 本を [Android 内部テストと TestFlight](plans/2026-12-31-five-games-internal.md) の対象にした。正式収録は別途判断する。
こいこいは両者の現在の役と点数を盤に示し、取り札の絵は内訳を開いたときだけ表示する。
役の配点表、役成立時の効果音と振動も用意した。
内部版 20005 では「ゲームごとの設定」に、こいこいの月の数字と九路盤の対局中の地の目安を追加した。
ミニゴルフは「打つ」を長押しして離す操作に変更し、打つたびに球が転がる軌道を表示する。
内部版では四川省を除く 4 本を[近隣対戦](architecture/nearby-multiplayer.md)と
[クラブの対人戦](architecture/club-online-play.md)に追加した。
[Club House の記録](architecture/club.md)は、こいこいの CPU 戦、四川省、ミニゴルフのデイリーを追加。
配信先・確認済みの範囲と残作業は [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) を参照。

2026-12-30 版 2.0.0 公開後の変更。ホームの[ゲーム名とタグによる絞り込み](architecture/collection-home.md)と、
Connect Four・五目並べ・リバーシ・チェスの[CPU 戦の振り返り](ARCHITECTURE.md#cpu-戦の振り返り)を追加した。
日本語表示ではゲームを開いたときの見出しでも検索できる。[ババ抜き](OLD_MAID_RULES.md)の
横画面で、手番表示がホームと再挑戦のボタンを覆う不具合も修正した。

2026-12-19 オーナー決定。無料10名、7日・30日・12か月の非更新パスを内部配信する。事前通知・猶予は各1日・7日・30日。[Managed の改定](architecture/managed-clubs.md)が従前の5名・年間のみの記述に優先する。

2026-12-04 オーナー判断: (1) 12 か月パスの販売を終えるときは、販売を先に止め、売った最後のパスの期限まで、
パスで使える機能を動かす。やむを得ずそれより前に止めるときは、残りの期間の分を返す。(2) Club House と、
会員同士のオンライン対戦の接続には、PixApps が運営するサーバーが要る。正典にはそれだけを書き、費用の内訳
(料金の額・プランの名前・枠の数字)を書かない。これを受けて、2026-09-30 に Public Club House へ付けた
費用の条件(限りなくゼロに近いこと。崩れたら機能を削るかデプロイを畳むこと)を正典から外した。
ゲームが PixApps のサーバーを必要としないことと、Core の体験を費用回収のために変えないことは変わらない。
この判断の時点で、パスは**未実装・未販売**だった。
正本は [PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)「維持費の原則」「Club House のサーバー」と
[managed-clubs.md](architecture/managed-clubs.md) §9「販売を終えるとき」。

2026-12-03 オーナー判断: Club House のオーナー向け **12 か月パス**(自動更新なし)を、次の版
(1.10.0 の予定)で販売する。対戦ができるようになってクラブを持つ魅力が上がった、という判断による。
中身は既存の Basic(50 名 × 3 クラブ + 既存のオーナー特典)で、何も足さない。販売はストアのアプリ内課金だけ
(Web と外部決済は使わない)、入口はオーナー画面だけ、支払うのはオーナーだけ。短い約束は「サブスクなし」から
「自動更新なし」へ改める。2026-12-01 の「新しいオーナー課金は開始しない」と、2026-10-23 の「オーナーが自分で
有料の契約期間・枠を増やせる API を作らない」を、この判断で置き換える(後者は「支払いの確認なしに期間・枠が
増える API を作らない」へ)。パスの導入後は、期限が切れても無料 Trial でできた範囲(最も古いクラブ 1 つ・
5 名まで)は動き続け、それを超える分は新しい参加・記録・対戦などを止める。期限の 30 日前から、オーナーにだけ
Club House の中で知らせる(OS の通知は使わない)。パスを買ったオーナーは、鍵をなくしてもストアの購入証明で契約キーを再発行できる
(Trial だけの契約は対象外)。パスを売り出すまで、Basic は運用者の付与だけ。実装・ストア商品の作成・審査・公開は、実施した時点で区別して記録する。
正本は [managed-clubs.md](architecture/managed-clubs.md) §9 と [PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md)、
設計の経緯は [計画書](plans/2026-12-03-managed-club-pass.md)。

2026-12-03 オーナー指定: 購入特典を3項目（バナー永久非表示・Club House日次3回→5回・
追加リワード広告は対象外）に揃え、購入ボタンを「SimpleGamesを応援」＋価格の2行にする。
表示のみの修正として **1.9.1 (10903)** へ更新し、1.9.0に代えてリリースを進める。
回数の補充計算・購入検証・価格は変更しない。新文言の翻訳レビューとストア提出・公開は
実施した時点で区別して記録する。

2026-12-02 公開版の指示: オーナーが、インターネット対戦の自由入力チャットだけを削除し、**1.9.0**として本番リリースするよう承認した。募集のチャット設定・チャット有無の表示・送受信をインターネット対戦から外す。近隣対戦のチャットと、対戦後の本人の確定レート・増減表示は維持する。内部版で使用済みの10900/10901を避け、公開版1.9.0は10902とする。以下の公開下限1.9.2・チャット検討中の記述は本判断で更新する。実装と審査提出・ストア公開の完了は区別する。

2026-12-02 公開準備: 作者が204件の独立逆翻訳を確認・承認し、Appleの契約同意も完了。
専用接続サービスは公式購入証明の初期検証に必要な余裕を確保するためCPU上限を500msへ調整する。
購入照会の回数制限・24時間キャッシュ、直接P2Pは維持する。設定変更と初回購入検証の実測、
ストア審査提出・一般公開は、それぞれ別の確認項目として記録する。

2026-12-02 追加内部版の準備: **1.8.15 (10901)** に、購入済みユーザーの日次最低回数5回、
バナー非表示購入と任意リワードの対象説明、オンラインの入口・対戦順位タブの小さな「β」を含める。
公開版はビルド番号が重複しない **1.9.2以降**とする。購入確認専用のApple/Google資格情報の
発行・保存と、プライバシー説明PR #252の公開はオーナー承認済み。実購入確認・新ビルドの
配布はまだ完了していない。インターネットの自由入力を廃止する案は相談段階で、今回の実装に含めない。

2026-12-02 購入表示と日次補充の改定: オーナーが、買い切りの対象を**バナー広告の非表示**と
明示し、Club Houseの回数追加用リワード広告は対象外と短く表示するよう指示した。
購入者は既存購入者も含め、全クラブ共通の残高の日次最低回数を**3回から5回**へ変更する。
日付変更時は `max(残高, 日次最低回数)` で、毎日5回を加算しない。通常は3回を維持する。
Managedオーナーのバナー免除だけを購入と同一視せず、購入確認済みの値をサーバーから受け取る。
この変更は10900に含まれず、次の内部ビルド向けに実装中。購入確認・配布・実機検証は未完了で、
翻訳の作者承認や公開サイトの更新を完了扱いしない。正本は
[ADS_POLICY.md](ADS_POLICY.md) と [オンライン対戦](architecture/club-online-play.md) §3。

2026-12-02 追加修正の内部配布・限定実機確認完了: **1.8.14 (10900)** のソースは
`b0886a28115c9a6eadc8f9aacfcbd23d0fc766b1`。10899で再現した、招待待ちの参加側の背景化と、
不確定なホスト保持応答で予約・募集を削除する経路を修正した。切断通知が届かない場合も
元の有限期限内で保持し、OS由来の通信中断と本人の明示取消を区別する。
クライアント10ファイル・234テスト、版番号11テスト、サービス65テスト、対象Lint・型検査・整形と
同一SHAのCIが成功。本番サービス適用と、新旧組み合わせの通知なし保持・復帰・取消のAPI検査も成功。
TestFlightの`Dev Team`で`VALID / IN_BETA_TESTING`、Google Play内部テストrelease 42で
10900が2026-12-02 14:20 JSTに公開されたことを確認し、両実機を10900へ更新した。
Pixel 9 Pro（モバイル）のHeartsホストを138秒背景へ移し、招待待ちのiPhone 11（Wi-Fi）も
約25秒背景へ移した後、同じ部屋・参加者・席へ復帰した。開始前の解散では双方の残高1回を維持した。
逆向きのReversiではiPhoneホストが約120秒後に戻り、同じ部屋で双方が明示的に準備・開始し、
双方向の着手（盤面3対3）と、双方の残高が1回から0回へ一度だけ減ることを確認して明示終了した。
**完局後の確定レート、通知配送の直接観測・通知タップ、4台対戦、全回線での成功は未確認**。
購入者の日次5回補充は10900に含まれず、一般公開もしていない。内部ビルド10900を使用するため、
ビルド番号が重複しない一般公開版は**1.9.1以降**とする。証跡と範囲は
[募集中の離脱・復帰](plans/2026-12-02-recruitment-away-resume.md)。

2026-12-02 募集後の離脱・復帰の修正を内部配布: **1.8.14 (10899)** のソースは
`40b88a89aab3a65dd2ff142b345a1df0e1bf3764`、タグは `v1.8.14-internal.10899`。
参加者ゼロの画面離脱だけで120秒後に募集を止めず、応答期限は参加者の到着から数える。
通知の選択と募集保持を分離し、通知なしでも背景で最大5分・募集全体10分以内は保持する。
接続途中の離脱も同じ本人・部屋・席予約で有限に復旧する。直接P2Pと本人の準備・開始意思は維持する。
新版同士は復帰待ち120秒・予約150秒、旧版混在時は予約90秒を維持する。固定席は最初の
状態受信確認まで予約を保持し、未確認の席を確定参加として扱わない。
変更範囲98ファイル・2,822テストはタイムアウトを変えず1 workerで成功し、サービス61件、
型検査・対象Lint・原則ガード・対象43ファイルのPrettierも成功。同一SHAのCI・Android監査・
署名ビルド計11ジョブが成功した。
本番サービスへ同じSHAを適用し、通知登録なしの募集保持・復帰・取消と新旧混在のAPI検査が成功。
TestFlightの既存`Dev Team`で`VALID / IN_BETA_TESTING`、Google Play内部テストのrelease 41で
1.8.14 / 10899が2026-12-02 13:28 JSTに内部テスターへ公開されたことを確認した。
iPhone 11 / Wi-Fi / 10899で通知OFFの募集を107秒背景へ移しても、同じ募集が保持された。
続いて同じホストの背景中にPixel 9 Pro / モバイル / 10898が参加し、ホストの手動復帰後に
両端末が同じ部屋・参加者の準備画面へ進んだ。別の募集ではホストがFutoshikiの画面に移って
136秒以上後に参加が来て、状態表示から手動で同じ部屋へ戻れた。
Androidも10899へ更新後、iPhoneホストの背景中の参加と手動復帰で、新版同士も同じ部屋の
準備画面へ進んだ。いずれも自動開始はなく、開始前に解散した。通知はユーザーからPCへの
表示報告があるが、こちらでの配送の直接観測・通知タップは未確認。
**10899ではAndroidホストの固定席背景復帰が失敗した。10900での再検証結果は上記を正とする**。
各実機試験と、修正前の1.8.13の再現記録、API検査・配布成功を分けて扱う。
一般公開は引き続き1.9.x。正本は [Club Houseオンライン対戦](architecture/club-online-play.md) §2、
検証・配布・実機確認の記録は [募集中の離脱・復帰](plans/2026-12-02-recruitment-away-resume.md)。

2026-12-02 内部配布・限定実機確認完了: **1.8.13 (10898)** のソースは
`8886502013151b484408ba28ccab5c855bf0bdb3`、タグは `v1.8.13-internal.10898`。
TestFlightの`Dev Team`とGoogle Play内部テストへ配布し、iPhone 11（Wi-Fi）と
Pixel 9 Pro（モバイル回線）を更新して、参加済みクラブと残り回数の維持を確認した。
5分以上経過後の明示再開、募集の自動表示、Reversiの双方向同期、約24秒の背景復帰後の
再接続・着手反映、解散・終了後にClubへ戻る動作を修正版で確認済み。
**通知配送・完局後の確定レート・4台対戦・リワード広告付与は未確認**であり、全回線の接続を保証しない。
一般公開は1.9.x。下の1.8.12時点の未確認記録は履歴として残し、今回の確認範囲は
[実機接続の記録](plans/2026-12-02-device-connectivity-fixes.md)を正とする。

2026-12-02 内部配布完了: **1.8.12 (10897)** のソースは
`5da03387bac5c757cfc60065ebd92c854eb15d2e`、タグは `v1.8.12-internal.10897`。
main CIは最終verifyを含む8ジョブ、Android成果物監査はon/offの2ジョブがすべて成功。
署名済みIPA・APK・AABで版・署名・本番広告設定・通知設定・対象差分を確認した。
TestFlightは`Dev Team`で`VALID / IN_BETA_TESTING`を確認済み。Google Play内部テストも
release 39の1.8.12/10897が内部テスターに公開されたことを確認した。
通知対応のサービス適用・本番API検査と、
承認済みPR #251の日英プライバシー説明の公開・読み戻しは完了。
GoogleのData safety変更は審査へ送信済み。Appleの申告はDevice IDにApp Functionalityを
追加してユーザー関連付けありで公開を確認し、Trackingなしを維持した。
**実機での通知配送・背景/ロック・別回線の直接対戦は未確認**で、内部版で検証する。
一般公開は引き続き1.9.x。詳細と証跡は
[参加通知と確定レート](plans/2026-12-02-match-notifications.md)を参照。

2026-12-02 募集同期改善の実装承認: 実機で募集が相手の一覧に出ない・終了済みの募集が残る
との報告を受け、オーナーが一覧の鮮度管理・表示中に限る有限更新・同じ募集への参加再検証・
公開/参加通知の受信確認・接続準備の短い再試行を承認した。
正本は [Club Houseオンライン対戦](architecture/club-online-play.md) §2。
続いてオーナーが、任意の参加希望通知と、確定後の本人のレート差分表示も実装から
**1.8.12 (10897) のTestFlight・Android内部テスト配布まで**進めるよう承認した。
通知は本人が募集時に選び、オンラインではAPNs/FCM、通常Nearbyでは端末内通知を用いる。
オンライン募集は背景で最大5分、募集全体で最大10分。対戦・会話のサーバー中継は増やさない。
以下の旧「背景・ロックで募集停止」「通知なし」はこの任意機能の範囲で改める。
実装・検査・配布・実機確認の状態は [参加通知と確定レート](plans/2026-12-02-match-notifications.md)
に分けて記録する。この承認自体は配布や実機検証の完了を意味しない。

2026-12-02 対戦導線改善の承認: オーナーが短縮案を承認し、**1.8.11 (10894)**として
TestFlight・Android内部テストへ配るよう指示した。ホームのClub House欄から各参加クラブへ
直接入り、各行の対戦操作からそのクラブの対戦画面へ進む。欄はゲームカテゴリ同様に
折りたたみ・開閉状態を記憶する。オンラインの候補選択後の設定・検索や、募集開始の重複を
除き、説明は初回に統合する。固定席ホストの準備と開始、再戦の意思確認もまとめる。
本人の準備・画面離脱時の解除・共通回数の開始確定・直接P2Pは保つ。
スクロール修正はオーナーが実機で確認済み。今回の実装・配布の証跡は
[1.8.11対戦導線改善](plans/2026-12-02-shorter-online-flow.md)へ記録し、一般公開と区別する。

2026-12-02 実機フィードバックへの修正: トップ画面を下へスクロールできない報告を受け、
オンライン募集保持用シェルが一覧をクリップしていたCSSを修正する。一覧は従来どおり
document全体でスクロールし、長押し取消も維持する。オーナーの明示指示で
**1.8.10(10892)**をTestFlight内部グループとGoogle Play内部テストへ配る。
一般公開は行わない。正本は[コレクションホーム](architecture/collection-home.md)、
検証・配布は[スクロール修正](plans/2026-12-02-home-scroll-fix.md)へ記録する。

2026-12-01 実機フィードバックへの修正: 1.8.9(10890)で残高取得から失敗し、残高欄の長文が
操作を押し下げるとオーナーが報告した。ブラウザーの`fetch`をクラスのreceiverで呼ぶ不具合を
修正し、残高と追加操作を小さくまとめる。補充・費用・削除の詳細は開いたときに表示する。
同じ1.8.9の追加ビルド10891で内部検証を続ける。仕様は[オンライン対戦](architecture/club-online-play.md)、
検証記録は[接続・表示修正](plans/2026-12-01-club-online-connectivity-fix.md)。

2026-12-01 内部配布の追加指示: オーナーが「**1.8.9として、内部テスト版、テストフライトでリリースして確認しましょう。**」と指示した。Club Houseオンライン対戦・全クラブ共通回数・任意リワード・クラブ別対人レートを **1.8.9(10890)** としてGoogle Play内部テストとTestFlight内部グループへ配る。一般公開は引き続き1.9.x。iOSはローカル署名ビルド、Androidはタグ `v1.8.9-internal.10890` のCI成果物を使う。この指示は今回の内部検証を進めるものとして扱い、未読の逆翻訳を作者承認済みに変更しない。一般公開前の作者レビューとstrict翻訳gateは残す。準備・配布・実機確認の状態は [1.8.9内部配布](plans/2026-12-01-club-online-internal-release.md) に分けて記録する。

2026-12-01 Club Houseオンライン案の実装承認: **Club Houseをオンラインの起点**にし、PixAppsClubとPrivate/Managed/5名Trialの会員同士で、記録・対戦・クラブごとの対人レートを競う。対戦回数は**全クラブ共通の単一残高**で、初期3回、日付変更時は `max(残高, 3)`、本人が選んだリワード広告のSSV検証で5回追加する。トップと各クラブの残高の近くに追加ボタンを置く。購入者・オーナー・メンバーも同じ回数ルール、既存のバナー免除は維持する。アプリ前景内では募集を続けながら別のソロ/CPUゲームを遊べ、参加者到着は状態表示と手動復帰で扱う。強制切替・自動開始なし、画面離脱で準備解除、応答なし120秒で募集一時停止、背景・ロックで募集停止。対戦と会話は直接P2Pを保ち、会員確認・残高・開始・結果には短いサーバー通信を使う。旧「リワードは検討のみ」「遠隔はCore」「対人レート禁止」よりこの承認を優先する。**実装中であり、新仕様の配布・公開・実機確認済みとは扱わない。** 正本は [Club Houseオンライン対戦](architecture/club-online-play.md) と [ADS_POLICY.md](ADS_POLICY.md)。

2026-12-01 広告配置の追加指示: インターネット対戦の募集・待機画面にも既存バナーを表示し、1.8.7(10809)の内部テストへ含める。広告削除購入等を尊重し、操作・チャットに重ねず、広告待ちで接続を止めない。リワード広告の利用は相談・検討中であり、今回の実装対象には含めない。正文は `ADS_POLICY.md`。

2026-12-01 公開募集の実装依頼: オーナーは1.8.7(10808)の実機確認項目がすべて通ったと報告した。その後、URL交換を減らすため、対応ゲームのインターネット対戦で公開募集から最大3件の候補を選んで参加する方式を採用し、実装からTestFlight／Google Play内部テスト配布まで指示した。募集待ち・候補検索・参加・復旧には専用サービスを使い、対戦・チャットは引き続き端末間の直接通信とする。候補にIPアドレスや個人名を表示しない。固定席ではhostが空席をCPUへ切り替えて開始できる。下の「招待制のみ・公開募集を作らない」はこの判断で改める。今回の新機能の実機確認と内部配布完了は、観測後に別途記録する。一般公開は1.9.x。

2026-12-01 配布完了: **1.8.7(10808)**をTestFlight内部グループ`Dev Team`とGoogle Play内部テストへ配布済み。配布タグ`v1.8.7-internal.10808`のソースは`6b041c4c`、署名・Apple検証・CI全10ジョブ・専用接続補助サーバーの公開先検証が成功。実機の別回線／2・4台／背景復帰／横画面／保存はテスト版で検証する。一般公開は1.9.xで、今回本番ストアへの公開は行っていない。[配布実施記録](plans/2026-12-01-remote-signaling-beta.md)。

2026-12-01 テスト配布の依頼: オーナーが接続補助サーバー方式とインターネット対戦のベータ実装を指示し、横画面・複数人チャット・Road Weaveの相互反発・Maze Escapeの霧も含めて、まず**1.8.6のTestFlightとAndroid内部テスト**へ配布するよう依頼した。一般公開は**1.9.x**とし、今回は本番ストアへ公開しない。Appleが承認済み1.8.6への追加を90186/90062で拒否したため、オーナーが両OSとも**1.8.7(10808)**で内部テストするよう改めて指示した。既存v1.8.6タグを動かさず、内部配布manifestと専用タグで区別する。配布完了・実機確認は観測後に記録する。

2026-12-01 最終方式の選択: オーナーは**接続開始・復旧時だけサーバーを使う方式**を選択した。対戦・複数人チャットは端末間の直接通信で、接続成立後は接続補助サーバーへの通信を閉じる。TURNも対戦中のWebSocket中継も採らない。これをベータ機能として出したいという公開方針の相談があり、[ベータ公開方針](plans/2026-12-01-remote-signaling-beta.md)に提案を記録した。下の常時中継案は不採用、サーバーなし・手動往復の規則はこの採用方針で改める。接続補助の実装・実機検証・配布は未完了。ベータの具体的配布先、公開日、版番号は未確定。

2026-12-01 追記: オーナーは、利用者の体験が良くなるなら少量のサーバー利用・中継を許容し、大量のサーバー資源を使わない構成を再検討するよう依頼した。「サーバーなし・TURNなし」を検討の絶対条件にはしない。方式の最終採用、サービス契約、デプロイの指示ではない。現行の手動リンク交換実装と、今回の推奨する軽量な暗号化WebSocket中継は区別する。[比較・費用の検討](plans/2026-12-01-remote-relay-options.md)を参照。

2026-12-01: オーナーが次バージョンに、対応ゲームの横画面操作、インターネット経由の対戦、固定席の複数人チャット、Road WeaveのプレイヤーとCPU車の相互反発、Maze Escapeの探索に応じた霧の解除を依頼した。横画面は操作しやすい対象だけ採用する。遠隔対戦は2026-11-14のサーバーなし・Cloudflare STUNのみの方針を維持し、固定席11本も任意チャットの対象へ広げる。下の1.8.6時点の見送り判断より本行を優先する。実装と配布・実機検証は区別し、ストア公開やバージョン番号はこの依頼だけでは確定しない。実装記録は [次バージョンの操作・対戦改善](plans/2026-12-01-next-version-play-improvements.md)。

2026-11-25: オーナー判断で、次の版を**1.8.6**としてiOS・Androidの両方に出す。入れるのは4件: (1) コレクションホーム末尾の「PixApps のほかのアプリ」にPixTaleの行を足す(2026-10-29の「PixTaleは入れない」を改めた。PixTale 2.0.3が両ストアで公開されたため。`PRODUCT_PRINCIPLES.md`「PixApps の自社アプリの一覧は広告ではない」)、(2) Clubのテストの固定日付の修正、(3) 共有リンクの穴埋めとリリース門`share:check`(`architecture/share-links.md`「Release gate」)、(4) Club Houseの対応を35本から49本へ(`architecture/club.md` §14 判断57。サーバはschema 8)。ゲームの追加は無く、iOSアプリ78本・Android版とWeb版80本のまま。**出荷はまだしていない。**サーバのデプロイがクライアントより先という順番と手順は`RELEASE_CHECKLIST.md`の2026-11-25の節。遠隔対戦(#280)、Managed Clubの有償化、Androidタブレットの回転は見送り。

2026-11-14: オーナー判断(issue #280)で、Nearby Playの対象ゲーム(Androidアプリ28本・iOSアプリ26本)を招待リンクでインターネット越しに遊ぶ**遠隔対戦**を、Coreの任意モードとして採る方針にした。端末どうしがWebRTC DataChannelで直接つながり、PixAppsは対戦サーバー・シグナリングサーバー・アカウントを持たない(STUNはCloudflareの1社だけ、TURNは使わない。シグナリングの中継は#280のPhase 2で比べる候補として残す)。Android / iOSアプリだけで、Web版には置かない。**方針の採用であり、実装・実機検証・出荷はしていない。** §4の「遠隔対戦を作らない」はこの判断で改めた(フレンドは引き続き作らない)。概要は§3「遠隔対戦 — 採用した方向」、規則は`PRODUCT_PRINCIPLES.md`「遠隔対戦」、技術の契約は`architecture/nearby-multiplayer.md`冒頭の2026-11-14節。

2026-11-11: App Storeの審査が2026-11-10にiOS 1.8.4をリジェクト(Guideline 2.3.6: 模擬ギャンブルのアプリは組織アカウントからだけ受け付け、このアプリは個人アカウント)。オーナー判断で**iOSアプリだけがBlackjack / Texas Hold'emを出さない**(registryの`unavailableOn: 'ios'`と実行時ガードで全扉を閉じ、コードと保存キーは残す。Android版とWeb版は変えない)。iOSアプリは83本・Nearby 30本(4席8本)、Android版は80本・Nearby 28本、Web版は80本のまま。iOSは1.8.5で再提出し、Androidは1.8.4のまま。規則は`PRODUCT_PRINCIPLES.md`「iOS で出さないタイトル」、手順は`RELEASE_CHECKLIST.md`の2026-11-11の節。

2026-11-07: オーナーの指示でWeb先行の残り2本(Frost Route / River Cargo)を正式収録へ変更。コード上は正式80本・Web先行0本・収録見送り2本の全82エントリ。Nearbyは28本のまま。配布は1.8.1の内部テスト/TestFlightから。以下の古い日付の対象数より本行を優先する。

2026-11-05: オーナーがインディアンラミー・クレイジーエイト・スペード・デュラック・
テキサスホールデム・ブラックジャックをCPU戦と近隣対戦込みで追加し、既存トランプも
カードの意匠と横画面を改善するよう指示した。ポーカーの形式はテキサスホールデムと明示選択。
新6本のCPU戦・近隣対戦・14言語を実装し、コード上の正式収録を78本、Nearby対応を28本とする。
既存10本を含むトランプ16本へ共通のオリジナルカード意匠を適用。ストア配布は未実施。
仕様は各RULES、意匠は [CARD_DESIGN.md](CARD_DESIGN.md)、進捗と検証範囲は
[実装記録](plans/2026-11-05-six-card-games.md)。過去の計画でのポーカー／ブラックジャック
見送りより、このオーナー判断を優先する。チップの販売・換金・実際の賭けは導入しない。

2026-11-04: Nearby Playを8本追加して22本へ。対象のWebベータ7本もアプリに収録するというオーナーの承認により、正式72本。仕様は [近隣対戦の契約](architecture/nearby-multiplayer.md) と各RULES。ストア配布・実機検証は別途。

Updated: 2026-12-02

2026-11-04: オーナーの公開後フィードバックで大富豪・七並べ・ババ抜きの対戦卓、カード、手番表示、
手札操作と小画面での配置を改善。ゲーム規則・保存schemaは維持し、具体的な操作は各RULESに記録。

この文書は、Simple Games を変更・レビュー・説明するときの **共通の入口** である。
ここに全仕様を複製しない。実装上の事実はコード、恒久的な原則は各 canonical document を正とし、
この文書は「何が正か」「今どこを目指しているか」「どの文書を読むべきか」を固定する。

2026-11-03 オーナーの公開後フィードバック対応: Chain Territoryは盤面の青/コーラル配色、Marble Weaveは手数以内の全消し12問、River Cargoは定員・重さ・同乗条件の異なる12問へ更新。旧保存と記録の扱いは各RULESを参照。

2026-11-03、オーナーがカラーライン(Marble Weave)の導入見送り・削除を指示。先行公開から取り下げ、一覧・検索・お気に入り・再開・直接URLから開けなくする。既存の取り下げと同じ `in-development` チャンネルで非公開化し、保存の所有情報はバックアップとローカルデータ削除のため保持する。再公開予定は設けない。

## 1. Authority — 何を正とするか

情報が食い違う場合は、次の順で扱う。

1. **現在の実装事実** — 実際に何が出荷コードに存在するかは `main` のコード・設定・テストを正とする。
2. **恒久的なプロダクト判断** — 何を作るべきか / 作ってはいけないかは `docs/PRODUCT_PRINCIPLES.md` と各 policy 文書を正とする。
3. **ゲーム固有仕様** — 各 `docs/*_RULES.md` を正とする。
4. **現在の方向性・優先順位** — この文書の「Current direction」を正とする。
5. **Issue / `docs/plans/`** — 提案・検討・実装履歴であり、上記 canonical source と矛盾する場合は canonical source を優先する。

重要な判断を Issue や会話だけに残さない。採用された判断は、実装 PR と同時かそれ以前に適切な canonical document へ反映する。

## 2. Product definition

Simple Games by PixApps は、**静かに、無料で、オフラインで遊べるクラシックゲームのコレクション**である。
ゲームを大量に詰め込むこと自体が目的ではなく、複数のゲームを同じ誠実な原則の下で提供する。

Brand promise:

> **Honest by design. Simple games, built in the open.**

Design philosophy:

> **Built by subtraction.**
> We remove what gets between you and the game.

目指すのは「少ない機能」ではなく **少ない負担** である。
ユーザーの操作、判断、待ち時間、通信、中断、義務感を減らす変更を優先する。

詳細: `docs/PRODUCT_PRINCIPLES.md`, `docs/BRAND.md`

## 3. Current product snapshot

### Collection

- 1つの `Simple Games: Offline Games` として提供する。
- 現在の正式収録は **80 games**(`registry.ts` の `GAMES` のうち `channel` を持たないエントリ)。
  iOS アプリはこのうち `unavailableOn: 'ios'` の2本(Texas Hold'em / Blackjack)を出さず **78 games**
  (2026-11-11、`PRODUCT_PRINCIPLES.md`「iOS で出さないタイトル」)。
  `GAMES` は全 87 エントリ。Web は上記 80 本と先行公開の 5 本、計 85 本を表示する。収録見送り 2 本は非表示。
  2026-11-05、オーナーの「対戦込みで一気に導入」の指示により新トランプ6本をアプリへ収録した。
  2026-11-04、Nearbyの対象拡張とオーナーの明示承認により7本をアプリへ収録した。
  収録見送りは Falling Blocks(2026-10-29に取り下げ)とMarble Weave(No. 72、2026-11-03に取り下げ)。
  Backgammonの仕様は `docs/BACKGAMMON_RULES.md`。新作3本は製品オーナーの
  「3つくらいゲーム追加、UIを他のゲームに揃え、Web公開まで」という依頼と候補選択に基づく。
  Cannon Duel / Hidden Fleet / Ice Trailという仮題から、同名作との衝突を避ける公開名へ変更した。
  仕様の正は各 `docs/*_RULES.md`、検証・配信記録は `docs/plans/2026-11-03-three-games-68-70.md`。
- 2026-11-03、オーナーが選んだ「大富豪・七並べ・ババ抜き」をCPU3人との4人戦として追加。
  途中再開・14言語・説明・結果・統計は共通UXに揃え、Web先行公開にする。
  詳細は各RULESと `docs/plans/2026-11-03-classic-cards-74-76.md`。
- 2026-11-03、オーナーの「あと3つ、UXを揃えてWeb公開まで」と3ジャンルの承認により、
  Chain Territory(連鎖陣取りCPU対戦)、Marble Weave(同色の玉を並べる)、River Cargo(川渡り)を追加。
  3難易度、14言語、途中再開、取り消し、共通の説明・結果・統計を備える。
  検証・公開記録は `docs/plans/2026-11-03-three-games-71-73.md`。
- 2026-10-29、オーナーの「ベータを外して、次バージョンでリリース(1.7.0)」という明示判断で、Web 先行公開
  だった 20 本(No. 42〜66 のうち、2026-10-25 の 4 本と Falling Blocks を除く全タイトル)を正式収録へ変更した。
  2 週間の安定稼働と滞在時間の確認は満たしておらず、各ルール文書が収録前に求めていた題の商標・ストアの検索など
  も未了のまま(`docs/RELEASE_CHECKLIST.md` の 2026-10-29 の節)。保存スキーマはこの収録で凍結し、
  公開中の Web ビルドが書いた保存を各ゲームの `storage/releasedRecords.test.ts` が検証する。以下の各組の
  公開経緯は当時の記録で、「アプリには出ない」などは当時の状態。
- 2026-10-25、オーナーの「13本すべてをアプリに収録する」という明示判断で、Chess /
  Nested Tic-Tac-Toe / Scopa / Nim の4本を正式収録へ変更した。以下の各組の公開経緯は当時の記録で、
  この4本の現在のチャンネルは正式収録である。2週間の安定稼働の達成を意味しない。
  保存スキーマを凍結し、実機確認・掲載反映・ストア配布の完了は別に記録する。
- 2026-10-02 に、Web 版で先行公開していた新作 11 本(Crown Grid / Number Path /
  Shape Regions、2026-09-26、issue #194。Yacht / Mancala / Dominoes / Hit & Blow /
  Dots and Boxes、2026-09-27、issue #197。Binary Balance / Sudoku 6×6 / Box Regions、
  2026-09-29、issue #210 — Crown Grid / Number Path と合わせて 5 種類の練習セット、
  `docs/PUZZLE_PRACTICE_SET.md`)を正式収録した。2 週間の安定稼働という基準は
  満たしておらず、製品オーナーの明示的な判断による(経緯は `docs/WEB_VERSION.md`
  「先行公開」)。保存スキーマはこの収録で凍結。ゲーム別ガイドはまだ無い。
- Web 版は新作の先行公開チャンネルとして残る。2026-10-17 に **Web 先行公開(ベータ)の
  新作 5 本**(Unblock Puzzle / Snake / Loop Puzzle / Bridges / Peg Solitaire、No. 42〜46)を
  このリポジトリに実装し、registry に `channel: 'web-beta'` で登録した(仕様の正は各
  `docs/*_RULES.md`、経緯は `docs/plans/2026-10-17-unblock-snake-loop-bridges-peg.md`)。
  **Web 版では 2026-10-19 から先行公開している**(pixapps-landing #201 で同期し、同じ PR で
  landing の `tests/ui.test.js` の `WEB_BETA_GAME_IDS` に 5 本の id を足した。
  `docs/WEB_VERSION.md`「先行公開」)。正式収録の 41 本には数えず、アプリには出ない。
  正式収録の基準(Web での 2 週間の安定稼働と計測、`docs/RELEASE_CHECKLIST.md` §0)は
  変えず、2 週間の時計は 2026-10-19 から数える。
- 2026-10-19 から、さらに **Web 先行公開(ベータ)向けの新作 5 本**(Chess / Gem Swap /
  Pipe Link / Bounce Up / Echo Pads、No. 47〜51)に着手し、**2026-10-22 に 5 本とも遊べる形まで
  このリポジトリに実装した**(計画は
  `docs/plans/2026-10-19-chess-gem-swap-pipe-link-bounce-up-echo-pads.md`、仕様の正は各
  `docs/*_RULES.md`)。registry は 2026-10-20 から `channel: 'in-development'`(どのビルドの扉からも
  開けない — `app/gameChannel.ts`)で、**2026-10-22 に 5 本とも `'web-beta'` にした**(製品オーナーの依頼は
  「Web 公開まで」。計画の判断 4 — Chess を別 PR にして残り 4 本を待たせない — は、5 本が同時に仕上がったので
  1 つの PR で満たした)。**Web 版では 2026-10-23 から先行公開している**(JST、UTC では 2026-10-22 17:33。
  pixapps-landing #206(2026-10-22 16:13 UTC にマージ)で landing の門の一覧の 5 本を `IN_DEVELOPMENT_GAME_IDS` から
  `WEB_BETA_GAME_IDS` へ移し、#253(2026-10-22 16:55 UTC にマージ)の後、製品オーナーの承認を得て公開ワークフローが
  `7b95a94` の web ビルドを landing main に同期した — `0415eb18`、2026-10-22 17:33 UTC。それまでの配信物の
  5 本のチャンクは `'in-development'` のときのビルドのもので、開けなかった。本番への反映はこのリポジトリからは
  観測していない。`docs/WEB_VERSION.md`「先行公開」)。Bounce Up の題(同名作がある)は、製品オーナーが
  2026-10-22 に「このまま出す」と判断した(`docs/BOUNCE_UP_RULES.md` 冒頭と §12)。
  実機では何も確かめておらず、`ja` と 12 言語の文言は AI が書いて誰も読んでいない。題の商標・ストアの検索は
  5 本とも正式収録の前に。正式収録の 41 本には数えず、アプリには出ず、
  Club House にも登録しない。2 週間の時計(`docs/RELEASE_CHECKLIST.md` §0)は Web で公開した日から数える —
  5 本とも 2026-10-23 から(UTC では 2026-10-22 17:33 の同期から)。
  チャンネルの宣言は registry の `channel`、出し分けは `app/gameChannel.ts` の
  実行時ガード(`docs/WEB_VERSION.md`「先行公開」)。
- 2026-10-20 から、さらに **Web 先行公開(ベータ)向けの新作 5 本**(Overtake / Make the Target /
  Nested Tic-Tac-Toe / Scopa / Tangram、No. 52〜56)に着手し、**2026-10-21 に 5 本とも遊べる形まで
  このリポジトリに実装した**(計画は
  `docs/plans/2026-10-20-overtake-make-the-target-nested-tic-tac-toe-scopa-tangram.md`、仕様の正は各
  `docs/*_RULES.md`)。registry では Make the Target / Nested Tic-Tac-Toe / Tangram の 3 本が 2026-10-21 から
  `channel: 'web-beta'`(遊べるようになる変更で `'in-development'` から変えた)。**Overtake と Scopa も
  2026-10-22 に `'web-beta'` にした** — 製品オーナーの指示(2026-10-22):「Overtake, Scopa は Web に
  出したいです。計画が間違ってる。このタイミングで、実機の確認はできない。」それまでは各ルール文書が
  切り替えを止めていた。Overtake は Phase 0 を行わないまま、`docs/OVERTAKE_RULES.md` §3 が記録の前に
  上げるときの形として定めていたとおり `DRAG_MAPPING` を `'B'`(横ドラッグ + ▼ 長押し)にして出す
  (モード A のコードと試験は定数の裏に残す)。Scopa は復帰時に CPU の拍を 450ms から張り直す今の
  読み方を暫定の挙動として出し、読み方は確認待ちのまま(§4.2)。規則の出典と商標・ストアの検索も
  未確認のままで、`docs/SCOPA_RULES.md` §14 では「正式収録の前に(できるだけ早く)」に移した。
  **Make the Target / Nested Tic-Tac-Toe / Tangram の 3 本は Web 版で 2026-10-22 から先行公開している**
  (JST、UTC では 2026-10-21 17:38。pixapps-landing #204 で landing の `tests/ui.test.js` の
  `WEB_BETA_GAME_IDS` に 3 本の id を、`IN_DEVELOPMENT_GAME_IDS` に Overtake と Scopa の id を足し、
  続けて製品オーナーの指示で公開ワークフローが `11a3036` の web ビルドを landing main に同期した —
  `af9dedc`、2026-10-21 17:38 UTC。本番への反映はこのリポジトリからは観測していない。
  `docs/WEB_VERSION.md`「先行公開」)。そのビルドでは `'in-development'` のため開けなかった
  **Overtake と Scopa も Web 版で 2026-10-22 から先行公開している**(JST、UTC でも 2026-10-22 02:32。
  pixapps-landing #205 で landing の一覧の 2 本を `IN_DEVELOPMENT_GAME_IDS` から `WEB_BETA_GAME_IDS` へ移し、
  続けて製品オーナーの指示で公開ワークフローが `3ed2b16` の web ビルドを landing main に同期した —
  `6204b78`。本番への反映はこのリポジトリからは観測していない。`docs/WEB_VERSION.md`「先行公開」)。
  Overtake と Tangram の実機での試作(Phase 0)はまだ行っておらず、操作の既定は暫定(Overtake は製品
  オーナーが Phase 0 を当面見送ったのでモード B で出す。Tangram はそれが通らなければ Three Peaks に
  差し替える)。正式収録の 41 本には数えず、アプリには出ず、Club House にも登録しない。
  正式収録の基準(`docs/RELEASE_CHECKLIST.md` §0)の 2 週間の時計は Web で公開した日から数える —
  5 本とも 2026-10-22 から(Make the Target / Nested Tic-Tac-Toe / Tangram は UTC では 2026-10-21 17:38、
  Overtake と Scopa は 2026-10-22 02:32 UTC の同期から)。47〜51 の Phase 1(#239)が先に main に入ったので、
  この 5 本はその後ろに No. 順で並ぶ。
- 実装上のゲーム一覧・ID・並び順・カテゴリの正は `apps/simple-games/src/app/registry.ts` の `GAMES` / `GAME_CATEGORIES`。
- 人間向けの一覧は [英語版](../README.md)・[日本語版](../README.ja.md)。両方を同じ PR で更新する。
  アプリの正式収録タイトルをカテゴリ別に registry 順で並べ、近隣対戦対応を太字にする。
  両 OS の本数、対応タイトル、ファイルへの相対リンクは `src/test/readme.test.ts` で確認する。
  過去の収録経緯は[旧 README の記録](history/collection.ja.md)に残す。
- 各ゲームの実装は `apps/simple-games/src/games/<game-id>/` に分離する。
- 未実装タイトルを Coming Soon として表示しない。

- 2026-10-23 に No. 57〜61 (Light Grid / Color Flood / Three Peaks / Nim / Knight’s Tour)
  を追加。新作は従来どおり `web-beta` で、正式収録の 41 本と Club House は変更しない。
  仕様は各ルール文書、選定と検証・公開記録は
  `docs/plans/2026-10-23-five-games-57-61.md`。Web の公開完了は同文書の記録を参照する。

- 2026-10-23 に No. 62〜66 (Invaders / Falling Blocks / Paddle Rally / Hanoi Towers / Maze Escape) を追加。
  5本ともWeb先行公開で、正式収録41本とClub Houseは変更しない。規則は各ルール文書、
  検証・公開記録は `docs/plans/2026-10-23-five-games-62-66.md`。
  **Falling Blocks(No. 63)は 2026-10-29 に Web 先行公開から取り下げた**(製品オーナーの判断。
  registry は `channel: 'in-development'`)。テトロミノ + 井戸 + 次のピース + 着地点という
  組み合わせが Tetris Holding v. Xio Interactive(2012)の論点に重なり、2026-08-07 の計画で
  同じ理由からテトリス型を見送っていたため。経緯は `docs/FALLING_BLOCKS_RULES.md` 冒頭。
  Web 版の同期(landing の一覧を `IN_DEVELOPMENT_GAME_IDS` へ移す)は別途。

### Platforms

同一のゲーム実装を基盤として Android / iOS / Web を提供する。

- **Android / iOS app**: 静かに長く遊ぶための完成版。ゲーム機能は初回起動からオフラインで利用できる。
  遠隔対戦(2026-11-14 に方針を採用、未実装)はインターネットを要する任意モードで、どのゲームもそれが無くても遊べる。
- **Web**: インストールせず試せる入口、検索流入、PixApps / app への導線、非妨害型広告による収益化。
- Web を意図的に不便にして app へ誘導しない。
- Android と iOS で収録が分かれるのは1点だけ: iOS アプリは模擬ギャンブルのタイトル(いまは
  Blackjack / Texas Hold'em)を出さない(App Store のアカウントが個人である間。2026-11-11、
  `PRODUCT_PRINCIPLES.md`「iOS で出さないタイトル」)。iOS アプリは78本・Nearby 26本(4席8本)、
  Android アプリは85本・Nearby 32本(4席10本)。Web は85本。
  2.0.1 (20005) 内部版は Android 85本・Nearby 32本、iOS 83本・Nearby 30本。
- platform 差分の正は `docs/WEB_VERSION.md` と platform code / config。

### Nearby Play — 製品実装

2026-10-25、オーナーが製品実装を指示し、1.5.1 の実機フィードバック後に入口を改定。
native の対応ゲームのトップに **「誰かと遊ぶ」** を置き、近くの相手と Bluetooth／同一 Wi-Fi で
遊ぶことを短く補足する。対応は1対1ターン制の13本（Yacht / Reversi / Connect Four / Gomoku / Checkers / Gin Rummy / Mancala / Dominoes / Dots and Boxes / Chess / Nested Tic-Tac-Toe / Scopa / Nim）に、2席のBackgammon / Ridge Cannons / Fleet Search / Chain Territoryと4席のLudo / Hearts / Daifugo / Sevens / Old Maidを加えた22本。コレクションには参加専用の「近くの対戦相手を探す」を置き、ゲーム未選択のまま全22本の募集を横断して探せる。
入口はClub House直下に、Club Houseと同程度の控えめなテキスト行として配置する。
探索画面の下部には「対戦サポートゲーム」と全22本のリンクを置き、探索を停止して対応する通常のゲームトップへ移動する。
近隣の募集作成は各ゲームのトップから行う。オンラインの募集は2026-12-01の承認でClub Houseへ集約する。
他ゲームに未実装のボタンを置かない。

2026-10-26、オーナーが「ゲームごとの席数の上限を固定し、人とCPUの割合を変える」設計を採用した。
最初の混成対応はLudoで、2026-11-04にHearts / Daifugo / Sevens / Old Maidへ拡張した。
4人／3人＋1CPU／2人＋2CPU／1人＋3CPUを同じ4席で扱う。
hostは開始前と対局中に参加者の席を人間からCPUへ変更し、接続中の参加者へ操作を戻せる。
駒・手番・すでに振った出目は引き継ぐ。
2026-10-27、オーナーはこの席の扱いを、3席以上のNearby対戦すべてが従う共通の約束とした（現在は上記5本が使う）。
明示的な退出は即座にその席をCPUにし、通信が切れただけの離席では席を本人のものとして残して全員が待つ。
戻るときにhostの承認は要らず、CPUへ替えるかはhostが手動で決める。参加は対局と対局の間だけで、
対局中の部屋は探索一覧に出さない。**集まりを終えるのはhostの明示的な退出だけで、host移譲はしない。**
正本は `architecture/nearby-multiplayer.md`「2026-10-27: 3席以上の集まりの共通契約」。
通信はhostと最大3台の参加端末、CPUはhost内で進める。4席ゲームではチャットを提供せず、
対局履歴だけをNearby専用の端末内保存へ追加する。2席の17本は2人対戦で、
そのチャット・再接続・履歴の契約は次段落以降のとおり維持する。4台のBLE/LAN実機確認、
混在OS、電池・旧端末の検証は未実施であり、この実装を配布・実機検証済みとは扱わない。

以下は2席17本の2人対戦の契約である。4席ゲームとの差分は `architecture/nearby-multiplayer.md` と各ゲームのルール文書を正とする。
ゲーム選択済み → 募集／参加 → host承認 → 双方Ready → 各ゲームの既存CPU戦と共通の盤面・操作で対局。
全体探索は Bluetooth／同一Wi-Fi 選択 → 明示探索 → 募集名＋ゲーム名・人数の一覧 → 募集選択 →
自分の表示名で参加 → host承認 → 双方Ready → そのゲーム、の順。
1.5.4向けの変更で「仲間と／近くの人を募集」の2択を廃止し、すべてhost承認制の2人対戦に統一する
(近隣の参加。遠隔対戦の招待は承認なしで着席する例外 — 下の「遠隔対戦 — 採用した方向」)。
募集名はゲーム名＋短い番号を初期値として編集でき、近隣一覧へ公開される範囲を開始前に説明する。
個人の表示名とは別に扱い、一覧・待合・新しい履歴の見出しには募集名を使う。個人の表示名は
接続後の相手表示・対局・チャットに使い、この端末で次回も使えるよう保存する。探索metadataには含めない。
初回に同じゲームをもう一度提案する操作は求めない。接続を画面から分離し、ゲームトップへ
戻っても保持する。同じ入口から進行中の対戦へ戻れ、明示的な退出／解散で接続を終える。
終局後は結果と再戦を主にし、双方Readyで再戦する。募集時にhostがチャットの有無を選び、
初期値はOFF。設定は双方へ適用し、その集まりの終了まで固定する。OFFでは会話ボタンを出さず、
メッセージの送受信も認めない。ONの会話はボタンから任意に開き、
同格のタブにはしない。受信時に会話を自動表示しない。将来の別ゲーム継続は今回の対応に含めない。
1.5.1 の実機フィードバックを受け、アプリ切替で終了させず、一時切断では盤面を保持し
同じ相手との再接続で続ける方針へ改定。継続用の状態・鍵は現状メモリ内で、プロセス終了後の復元は未対応。
自由な参加コメントは無し。チャットと対局履歴は各参加端末だけに残し、退出で消さない。
履歴から再接続せず、Club・アプリバックアップ・OSバックアップへ運ばない。
募集名の無い旧履歴も参加者名の見出しで読める。履歴1件の削除では保存した表示名を消さず、
Nearby全削除・設定のローカルデータ削除では保存した表示名も消す。
新しい募集名の通信はwire v7／discovery v2で、両端末を1.5.4へ更新する。旧募集はどちらの探索入口にも表示しない。
製品は `src/nearby/`、PoC は引き続き `prototypes/nearby/` に分離。近隣対戦の実行は native 限定。
Web のコレクションには無効な「近くの対戦相手を探す」、4席5本を含む対応22本のトップには無効な「誰かと遊ぶ」ボタンと「アプリ専用の機能です」を表示する
（英語は “Play with someone” / “Available in the app only.”）。押して接続画面へ進む操作は無く、
Web に Nearby の実行コード・探索・権限要求・接続・履歴読取を追加しない。ソロ / CPU 戦は従来どおり提供する。
旧 wire v2 PoC では Pixel 9 Pro / iPhone 11 の BLE 両方向と通常 LAN の各1局を完走した。
これは新 admission/chat/暗号化/永続化 UI の実機証拠ではない。1.5.1 の製品版では Bluetooth
接続・承認・双方向チャットのユーザー報告があるが、今回採用したゲームトップの入口、画面から
独立した接続保持、共通ゲーム画面と再接続の実機検証とは分ける。3台以上・同OS・旧端末・
WAN切断LAN・電池なども未検証で、Epic の全完了や今回のストア公開承認を意味しない。
2026-10-26、オーナーが対応ゲーム一覧の追加と、Bluetooth関連の申告確認を含む本番公開を依頼した。
次の公開版を1.6.0／10600として準備する。公開済み・審査済みとは扱わず、進捗と残る検証は
`RELEASE_CHECKLIST.md` の1.6.0項目へ記録する。
正本: `PRODUCT_PRINCIPLES.md`「Nearby Play」、`architecture/nearby-multiplayer.md`。

### 遠隔対戦 — 採用した方向

2026-12-01の最終承認で、入口と会員・回数・レートはClub Houseの任意の層へ移す。
以下は接続補助・公開候補についての経緯であり、新しい動線・全クラブ共通残高・
クラブ別レート・別ゲーム中の募集継続は [club-online-play.md](architecture/club-online-play.md) を優先する。
Nearby Playと同じ対象ゲーム・席を使う。最大4席。2.0.1 内部版はAndroid 32本、iOS 30本。
1.8.7(10808)で招待リンク方式を内部配布済み。オーナーは実機確認を完了したと報告した。
2026-12-01の追加判断で、公開募集の最大3件の候補から選んで参加する方式を実装する。
候補はゲームと通信版が一致し、参加可能な席を持つ募集に限る。人数が揃いやすい募集を優先し、
同条件の候補をランダムに選ぶ。表示は勝手に入れ替えず、更新は本人の操作で行う。

募集・候補検索・参加準備・復旧にはCloudflareの専用サービスを使う。アプリ前景内で本人が続けている募集だけ
期限つきの生存確認を行い、開始・募集取消・背景化で掲載を止める。参加時に席を一時予約し、
失敗や期限切れで返す。固定席ではhostが足りない席をCPUにして開始できる。
対戦・チャットは端末間のWebRTC DataChannelだけを使い、TURNやサーバー中継を採らない。
招待リンクによる参加も補助導線として残し、旧テスト版の招待・復旧を壊さない。

IPは画面に表示しないが、直接接続した相手とCloudflareへ技術上伝わることは同意前に説明する。
一覧へ招待の秘密・接続資格・個人名を公開しない。フレンド、連絡先保存は追加しない。
対人レートによる順位は、選んだクラブ内の「対戦順位」に限って追加する。
ルール・hostによる確定・席と盤面の保持・CPU切替・任意チャット・端末内履歴は近隣と共通。
Android／iOSアプリだけで、Web版と通常のソロ／CPU戦・近隣だけの利用へ通信処理を混入させない。
実装・機械検証・実機確認・内部配布・1.9.xの一般公開を分けて記録する。

Canonical: `architecture/club-online-play.md`、`PRODUCT_PRINCIPLES.md`「遠隔対戦」、`architecture/nearby-multiplayer.md`。

## 4. Non-negotiable product constraints

以下は成長施策や一般的なゲームアプリ慣習より優先する。

以下は **Core** — Club House を使っていない状態のアプリと Web 版 — の約束である。
Club House(#161 / #164)は本人が明示的に参加したときだけ現れる任意の層で、Core の
約束の例外ではなく **Core の外** に置く(2026-09-09 の #176、2026-09-30 の
`simple-games-club#1`)。公式 **Public**、利用者が建てる **Self-hosted** に、
2026-10-23 にオーナー契約で PixApps が提供する **Managed** を加える判断をした。
Club House を一度も触らない利用者にとって、以下は 1 つも変わらない。
Club House の側の境界(通常のゲームは PixApps のサーバーを必要としない・記録の送信は
結果画面の事実・記録の順位はゲーム × モードごとの自己ベスト(同じ盤面で競うのはデイリーだけ)・Core の画面に現れる入口は 3 つまで・
Club House のサーバーの規則・CI での証明)は `docs/PRODUCT_PRINCIPLES.md`「Club House」が定める。
Nearby Play(2026-10-25、issue #268)の近隣通信はCoreの任意モードのまま。
オンラインはClub Houseに集約し、会員・共通残高・クラブ別対人レートを扱う。
端末どうしは直接つながり、対戦・チャットをサーバー中継しない。
この追加境界は `docs/architecture/club-online-play.md` を正とする。

- ゲーム機能を課金または広告視聴で解放しない。
- 自動で更新される課金を導入しない。期間を買う商品は、Club House のオーナー向け 12 か月パス
  (自動更新なし。2026-12-03 承認・未販売)だけ。
- アカウント登録を要求しない。
- ゲームデータを端末外へ保存しない。クラウドセーブを作らない。
  (ユーザー自身が設定画面から書き出す 1 つのバックアップファイルはこれに当たらない。
  端末外へ出すかどうかも、出す先を選ぶのもアプリではなく利用者であり、アプリは
  転送先を知らない。issue #160 / `docs/architecture/backup.md`。Club House が送る
  結果も同じ形 — 送るかどうかも送る先も利用者が(参加することで、参加の前の開示を受けて)選び、内容は結果画面が
  表示した事実だけ。参加している間は結果ごとの確認なしに自動で送られる(2026-10-02)。
  同「Club House」)
- フレンドを作らない。対人戦は、近隣端末間のオフライン対戦(上記Nearby)と、
  公開募集・招待リンクによる遠隔対戦(上記)をCoreの任意モードとして許容する。
  遠隔対戦は端末どうしが直接つながり、PixApps の対戦サーバーを使わない。シグナリングを中継する
  サーバーは公開募集の待機・検索・参加・復旧に限定して採る(2026-12-01)。対戦中は接続を閉じ、TURNは使わない
  (`docs/PRODUCT_PRINCIPLES.md`「遠隔対戦」13)。本人が開始した集まりの進行を
  参加端末へ渡すことは許容するが、クラウドセーブや統計の外部保存には広げない。
  **Core の画面に継続的な順位表を出さない**(Nearby の一局の勝敗はゲームの結果)。
  (順位表は Club House の層にあり、参加した人がその画面へ行ったときだけ見える。
  2026-09-30 に「オンラインランキングを採用しない」を Core だけの約束へ縮めた)。
- ストリーク、ログインボーナス、期間限定イベント、人工的な緊急性を作らない。
- Push / ローカル通知で再訪を促さない。
- ゲームプレイを中断する広告を app に導入しない。
- ソロ／CPU戦と近隣対戦が API サーバー、クラウド DB、認証基盤を必要とする構成にしない。
  本人が選んだ遠隔対戦だけは募集・参加・復旧に専用サービスを使い、ゲーム演算・保存は端末が持つ。
  Club House と対戦の接続には PixApps が運営するサーバーが要り、その費用のために Core の体験を
  変えない(同「Club House のサーバー」)。
  Managed が止まっても Core はすべてのゲームを動かせる(同「Managed Club House」)。
- AI API / 有料問題生成 API に依存しない。
- ローエンド端末、低通信、低消費電力を設計制約として扱う。
- 実施していない検証を成功扱いにしない。

詳細: `docs/PRODUCT_PRINCIPLES.md`, `docs/OFFLINE_POLICY.md`, `docs/ADS_POLICY.md`

2026-11-08: 結果共有を共有専用LP・Universal Links / App Linksへ変更する方針を採用。
既存利用者は対象ゲームへ、未導入者はストア導線へ進む。
仕様・2リポジトリの公開順序は [共有リンク](architecture/share-links.md)。

## 5. Current direction — Friction first

現時点のプロダクト改善の中心は **engagement mechanics を増やすことではなく、ゲーム内外のストレスを徹底的に減らすこと** である。

共有機能の整備後は、「中毒性を上げる」方向の追加施策をいったん止め、次を優先する。

1. 遊び始めるまでの手数を減らす。
2. プレイ中の誤操作、モード切替、探索、待ち時間を減らす。
3. タッチ / マウス / キーボード / タブレットそれぞれで自然に操作できるようにする。
4. 結果確認、再挑戦、次のゲーム開始までの不要な摩擦を減らす。
5. 多言語、アクセシビリティ、ローエンド端末での摩擦を減らす。
6. ゲームそのものの判断や挑戦まで自動化して、ゲーム性を空にしない。

判断基準:

> **新機能を足す前に、その問題を「手数を削る」「待ちを削る」「迷いを削る」ことで解決できないか確認する。**

これは `PRODUCT_PRINCIPLES.md` の Built by subtraction / Zero Friction を、現在の改善優先順位として明示したものである。

### Club House は Friction first の後

Club House(#161 / #164、`simple-games-club#1`)は任意の層であり、上の 1〜6 より
優先しない。順序は — 原則の境界(#176、2026-09-09。済)→ 設計
(`architecture/club.md`、2026-09-09。済)→ **Public を含む原則の再改定**
(`simple-games-club#1`、2026-09-30。済)→ 費用と構成の spike → 実装 → 発見導線 —
で、段取りは `docs/plans/2026-09-30-public-club-house.md`。着手しても判断基準は同じで、
Club House の UI も「手数を削る」で評価する(招待リンクから Join and Play までを 1 画面、
インストールを参加条件にしない)。Club House を理由に Core へ入口を足せるのは
「Club House」節が数える 3 つまで(具体形は `club.md` §2)で、Friction first の側に
Club House のための摩擦を持ち込まない。**Public ができても、この数は増えない。**

### Managed Club House — 採用した方向

2026-10-23 の製品オーナー判断。利用者に Railway などへの構築を求めず、PixApps が
Cloudflare 上にクラブごとの領域を提供する。**Trial: 無料・期限なしで 5 名 × 1 クラブ**を
本人が開始でき、**Basic: 50 名 / クラブ × 3 クラブ**へ同じ記録を保って移行する。
将来の Plus は 100 名 × 5 クラブ、MAX は人数上限なし × 100 クラブ。価格は未定。
Plus / MAX の契約はまだ受け付けない。

オーナーが公開範囲、参加承認、対象ゲームを管理し、現在の記録からクラブ横断の記録帳と
メンバー向け記録アルバムを作れる。保持データから分からない総プレイ回数や成功率は表示しない。
所有クラブの承認済み・在籍中メンバーが合計 50 名以上なら、有効なホスティング契約の
オーナーの広告を非表示にする。オーナーをクラブごとに含む延べ人数で、申請中は含めない。
オーナー画面に人数と有効状態を表示し、確認済みの資格を端末内に保存する。起動時の確認通信や
購入済み扱いは追加しない。今回の実装は無料 Trial と運用者による Basic の付与・移行までで、
決済・自動更新・本番公開は含まない。
2026-12-03 に、Basic を 12 か月ぶん買える 12 か月パスを承認した。
規則は `architecture/managed-clubs.md` §9。
サービスは Public Club House と同じ `https://club.pixapps.ai` に置き、クライアントは
`ui/clubFeatures.ts` の `MANAGED_CLUBS_ENABLED` で有効にする。

Canonical: `PRODUCT_PRINCIPLES.md`「Managed Club House」、
`architecture/managed-clubs.md`。既存 `architecture/club.md` の self-hosted API は維持する。
アプリから自前の Club を建てる Host 導線(`club.md` §8-1〜8-4)は作らない(2026-11-14 のオーナー判断、
`club.md` §14 判断 56)。

## 6. Monetization

### App

- 全ゲーム・全ゲーム機能を無料提供。
- Anchored Adaptive Banner 1枠のみ。オフラインでは広告取得しない。
- Rewarded / Interstitial / App Open / Native は採用しない。
- ストア商品は 2 つまで: バナー非表示の買い切りと、Club House のオーナー向け 12 か月パス
  (自動更新なし。2026-12-03 承認、販売開始までは前者の 1 つだけ)。既存購入者もClub Houseの日次最低回数を5回にする。
  回数追加のリワード広告は対象外。別のManagedオーナーのバナー免除を購入と同一視せず、
  通常のゲーム機能に差は作らない。

Canonical: `docs/ADS_POLICY.md`, `docs/PRODUCT_PRINCIPLES.md`

### Web

- 全ゲームを無料提供。
- ゲーム盤面・操作を妨害しない範囲で広告を掲載する。
- 広告視聴による機能解放を行わない。
- Core のゲームに課金機能は提供しない。Managed のオーナー向けホスティング契約は上記の別の層。
- Web では何も販売しない。12 か月パスの購入は iOS / Android アプリのオーナー画面だけ。
- Managed オーナーの広告非表示は Web のゲームにも適用する。通常メンバーや LP 全体の特典ではない。

Canonical: `docs/WEB_VERSION.md`

## 7. Measurement and North Star

North Star は **「通知・ストリーク等で強制せず、それでも繰り返し自発的に遊ばれていること」**。
滞在時間最大化だけを成功としない。

- App: 個人追跡のための Analytics を入れない。ストア / 広告プラットフォームが提供する集計値を使う。
  2026-12-19 に Meta 広告向けの Android 獲得計測の例外を終了。
- Web: サイト側の集計計測として GA4 を利用し、`page_view`, `game_open`, `game_close` 等を見る。
- 計測を理由にゲームデータを外部送信しない。
- 数字は「何を改善するか」を判断する材料であり、ブランド原則を破る理由にはしない。

Canonical: `docs/GROWTH_MEASUREMENT.md`, `docs/WEB_VERSION.md`, `docs/PRODUCT_PRINCIPLES.md`

## 8. Engineering invariants

- Game logic は Pure TypeScript。
- 依存方向は `apps → packages`。循環依存禁止。
- `games/A` から `games/B` への依存禁止。
- Shell は各ゲーム内部の state / rules に踏み込まない。
- 各ゲームの保存領域を分離し、保存データ破損を波及させない。
- 既存 save schema の後方互換性を壊さない。migration は失敗時もデータを破壊しない。
- ゲームは lazy chunk として app 内に同梱し、open 時にネットワーク取得しない。
- 実際の重複が確認される前に共通フレームワークを作らない。
- 新規ゲーム・共通 UI の変更で既存ゲームの挙動を変えない。
- Android / iOS / Web の差は明示的に設計し、意図しない差分を作らない。

Canonical: `docs/ARCHITECTURE.md`, 各 game rules, tests

## 9. Canonical documents map

| Topic                                                                                      | Canonical source                                    |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| Product philosophy / prohibitions / UX principles                                          | `docs/PRODUCT_PRINCIPLES.md`                        |
| Brand / public wording                                                                     | `docs/BRAND.md`                                     |
| GitHub repository metadata (description / homepage / topics)                               | `docs/BRAND.md`「GitHub リポジトリの公開 metadata」 |
| Architecture / dependency rules                                                            | `docs/ARCHITECTURE.md`                              |
| Offline behavior                                                                           | `docs/OFFLINE_POLICY.md`                            |
| App advertising / IAP                                                                      | `docs/ADS_POLICY.md`                                |
| Web role / differences / web measurement                                                   | `docs/WEB_VERSION.md`                               |
| Analytics interpretation                                                                   | `docs/GROWTH_MEASUREMENT.md`                        |
| Puzzle practice set (5 titles vs. their comparison games, dedicated web entry, promises)   | `docs/PUZZLE_PRACTICE_SET.md`                       |
| i18n                                                                                       | `docs/I18N_POLICY.md`                               |
| Release gates                                                                              | `docs/RELEASE_CHECKLIST.md`                         |
| Review prompt                                                                              | `docs/REVIEW_PROMPT_POLICY.md`                      |
| Backup / restore format and versioning                                                     | `docs/architecture/backup.md`                       |
| Nearby Multiplayer — 近隣通信の境界と遠隔対戦の技術の契約、隔離 PoC、検証と製品化の門      | `docs/architecture/nearby-multiplayer.md`           |
| Club Houseオンライン対戦 — 入口・クラブ会員・共通残高・任意広告・クラブ別対人レート        | `docs/architecture/club-online-play.md`             |
| Managed Club House — オーナーの契約・プラン・期限・12 か月パス(§9)                         | `docs/architecture/managed-clubs.md`                |
| Club House (Public / Private) — Core との境界、サーバーの規則、順位の線、CI での証明       | `docs/PRODUCT_PRINCIPLES.md`「Club House」          |
| Club House — クライアント側の契約(入口・保存・API・挑戦と結果・順位・招待・Host・発見導線) | `docs/architecture/club.md`                         |
| Game-specific behavior                                                                     | `docs/<GAME>_RULES.md`                              |
| Current game inventory                                                                     | `apps/simple-games/src/app/registry.ts`             |
| Human-readable game inventory                                                              | `README.md`, `README.ja.md`                         |
| Historical implementation plans                                                            | `docs/plans/` — not authoritative after completion  |

## 10. Decision rules for proposals

新しい施策は次の順で評価する。

1. ユーザー体験、特に friction を改善するか。
2. Honest by design / Built by subtraction と矛盾しないか。
3. オフライン、低通信、低消費電力を維持できるか。
4. ローエンド端末で成立するか。
5. 固定インフラ費を増やさないか。
6. 保存データや既存ゲームを危険にさらさないか。
7. 実装と保守が十分に単純か。
8. その上で、流入・継続利用・収益へ合理的につながるか。

**8 を理由に 1–7 を破らない。**

## 11. Required reading before changes

変更前に全部の docs を読む必要はない。最低限:

- 常にこの `PROJECT_CONTEXT.md`
- product / UX の変更: `PRODUCT_PRINCIPLES.md`
- game の変更: 対象 `*_RULES.md`
- storage / migration: `ARCHITECTURE.md` + 対象 game rules
- backup / restore: `architecture/backup.md`(保存領域の所有と復元の安全性)
- nearby(`src/nearby/`、隔離実験の `prototypes/nearby/`): `PRODUCT_PRINCIPLES.md`「Nearby Play」+ `OFFLINE_POLICY.md` + `architecture/nearby-multiplayer.md`。各ゲーム変更では対応する `*_RULES.md` も読む。遠隔対戦(置き場所は `src/nearby/remote/`。WebRTC の語を書けるのはそこだけ — `.github/scripts/check-principles.sh` §1c)では、これに加えて `architecture/club-online-play.md` と `PRODUCT_PRINCIPLES.md`「遠隔対戦」。
- club house(`src/club/`、Public / Private、対応ゲームの `challenge/`): `PRODUCT_PRINCIPLES.md`「Club House」+ `architecture/club.md` + `architecture/club-online-play.md`。オンライン回数・広告では `ADS_POLICY.md` と `services/remote-signaling/ONLINE_API.md` も読む。
- ads / purchase: `ADS_POLICY.md`
- Android の文字の倍率(`MainActivity` の `TEXT_ZOOM_CAP_PERCENT`、`.github/scripts/check-principles.sh` §9)と、盤を画面の高さから決めるゲームの上部バー・操作バーの見積もり(`--*-chrome` など): `PRODUCT_PRINCIPLES.md`「Android の文字の倍率」+ `ARCHITECTURE.md`「広告と課金」
- web only: `WEB_VERSION.md`
- 賭け・チップ・掛け金・倍賭けを持つゲームの追加や、registry の `unavailableOn`: `PRODUCT_PRINCIPLES.md`「iOS で出さないタイトル」
- 練習セットの 5 本(Crown Grid / Number Path / Binary Balance / Sudoku 6×6 / Box Regions)や専用入口: `PUZZLE_PRACTICE_SET.md` + `BRAND.md`「自社タイトルと比較対象の名前」
- public copy: `BRAND.md`
- i18n: `I18N_POLICY.md`

Issue や会話に新しい恒久判断が生まれた場合、実装だけで終わらせず、この map の適切な canonical source も更新する。
