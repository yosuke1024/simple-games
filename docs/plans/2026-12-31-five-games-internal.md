# 5 本の内部配布 2.0.1（20005）

Google Play は内部テスト、TestFlight は既存の内部グループ `Dev Team` のみ。
両 OS とも同じタグ `v2.0.1-internal.20005` から作る。対象は Android 85 本、iOS 83 本。
通常のアプリは 80 本と 78 本。Web は先行公開のまま。配布結果は [リリースチェックリスト](../RELEASE_CHECKLIST.md) で管理する。

| タイトル | 近くの人と対戦・Club House オンライン | Club House の記録 | 検索タグ |
| --- | --- | --- | --- |
| 花札・こいこい | 3 局、対人レート | CPU 戦を全局終えた自分の合計点。3・6・12 局別 | じっくり考える、2 人 |
| 将棋 | 平手、対人レート | 対人戦の勝敗を使用 | じっくり考える、2 人 |
| ミニゴルフ | 同じ 1 ホールで交互に打つ。対人レート | デイリーの打数 | 1 分、片手、直感、デイリー、2 人 |
| 囲碁・九路盤 | 連続パス後は両者の合意で確定。対人レート | 対人戦の勝敗を使用 | じっくり考える、2 人 |
| 四川省・二角取り | 1 人用 | 盤の大きさ別とデイリーのクリア時間・ヒント回数 | 1 分、じっくり考える、デイリー |

20004 の署名済みファイルとタグはそのまま残す。今回の 20005 はこいこいの月の数字と
九路盤の地の目安を追加。旧版から更新した場合も初期状態では両方オンになる。
局数、難易度、手番、対局記録は引き継ぐ。どちらも端末ごとに選べる。

## 1. コミットを固定する

本体と [Club House #23](https://github.com/yosuke1024/simple-games-club/pull/23) の CI を確認。
Play Console と App Store Connect でビルド番号の重複を確認する。
タグを作り直さない。既に使用済みの場合は新しいビルド番号で両 OS の検査をやり直す。
手元の作業を保つため、タグから新しい作業ツリーを作る。以下は本体のルートから実行する。

```sh
tag=v2.0.1-internal.20005
git fetch origin "refs/tags/$tag:refs/tags/$tag"
git worktree add --detach ../simple-games-20005 "$tag"
cd ../simple-games-20005
git rev-parse HEAD
pnpm install --frozen-lockfile
pnpm --dir apps/simple-games ios:version check --tag "$tag"
pnpm --dir apps/simple-games share:check --ref "$tag"
curl -sS -o /dev/null -w '%{http_code}\n' https://pixapps.ai/simple-games/share/unknown-not-a-game/
```

- Actions のタグの SHA と一致すること。共有用ページの本番 80 件は直接 200、未知の ID は 404。
  先行公開中の 5 本を共有するときは通常の共有ページがまだ無いので、公開済みの Web 版 `play/?game=` に案内する。
- 通常版に戻す際は `ios:version set` で内部配布用の manifest を外す。20005 を使った後は現行式で
  2.0.4（20006）以降を使う。次の公開版や正式収録は別の判断。花札の審査とサイトの表記もその時点で確認。

## 2. 新しいクライアントより先にサービスを更新する

1. 管理者が対象アカウントを確認し、Club House の復旧地点と現行 Worker 版を記録する。
   [schema 9 の移行手順](https://github.com/yosuke1024/simple-games-club/blob/03168d137b32b1af2afc10d6298bcff38cc65388/docs/cloudflare.md#2026-12-31-schema-9-internal-game-preview)を読む。
   schema 8 のサーバーは追加タイトルの記録を 400 で拒否する。拒否された記録は再送されない。
   移行後に古い Worker へ単純に戻すと、更新済みクラブを開けなくなる。
2. `simple-games-club` は #23 の変更を含む検証済みのクリーンな版を用意する。
   同リポジトリで `pnpm install --frozen-lockfile`、`pnpm test`、`pnpm build:web ../simple-games-20005` を実行。
   `node scripts/build-web.mjs --check https://club.pixapps.ai` で対象と本体の SHA を照合する。
   管理者が `pnpm deploy:production` を実行する。club.pixapps.ai の Web 資産も更新される。
3. 本体の [services/remote-signaling](../../services/remote-signaling/README.md) で
   `npm ci`、`npm run typecheck`、`npm test`、`npm run build` と `npx wrangler whoami`。
   対象が `simple-games-remote-beta` であることを確認する。`npm run deploy:check` で稼働中の設定と
   差がなければ、管理者が `npm run deploy:beta` で更新し、ヘルスチェックと README の疎通確認を行う。
   直接の `wrangler deploy` で設定を上書きしない。
4. 非公開の確認用クラブを使う。旧版の「すべて」には従来のゲームだけ、新版には OS とクラブで
   許されたものだけが並ぶことを確認する。旧版の募集への参加も確認する。
   新版からの記録は、送信を選んだ場合だけ反映され、本人が個別に削除できることを確認する。

## 3. Android と iOS

### Android

タグの Actions `Android release` で versionName 2.0.1、versionCode 20005、channel internal と
署名の成功を確認し、成果物 `simple-games-2.0.1-20005-internal` を保存する（Actions 保持 14 日）。
AAB と APK のハッシュ、署名、対象のアプリ ID、広告設定を確認する。Play Console には AAB だけを
内部テストへアップロードする。APK は手元の検査用。Play 経由でインストールし、課金・復元も確認する。

### iOS

Mac で Xcode と iOS SDK、チームの署名を用意する。[広告設定](../ADS_POLICY.md) の通り、
作業ツリー側の `apps/simple-games/.env.local` または既存の安全な環境に OS 別の
`ADMOB_IOS_APP_ID`、`ADMOB_IOS_BANNER_ID`、`ADMOB_IOS_REWARDED_ID` を設定する。
値や秘密鍵を本体やログに残さない。次のコマンドは `apps/simple-games` から実行する。

```sh
set -e
checks=$(mktemp -d)
for name in NearbyPlayDiscovery NearbyPlayRuntimeState MatchNotificationPolicy NearbyPlayHistoryStore; do
  sourcefile="$name"
  if [ "$name" = NearbyPlayDiscovery ]; then sourcefile=NearbyPlayRuntimeState; fi
  xcrun --sdk macosx swiftc "ios/App/App/$sourcefile.swift" "ios/tests/${name}Tests.swift" -o "$checks/$name"
  "$checks/$name"
done
pnpm build:native:check
pnpm build:native ios --ads=production
pnpm exec cap sync ios
pnpm ios:version check --tag v2.0.1-internal.20005
```

上記と同じ iOS 用アプリ ID を設定した追跡外の xcconfig を使って Archive する。
以下の `IOS_RELEASE_XCCONFIG` はそのファイルへの絶対パス。新しい保存先を使う。

```sh
set -e
umask 077
out=$(mktemp -d "$HOME/SimpleGames-20005.XXXXXX")
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$out/App.xcarchive" \
  -xcconfig "${IOS_RELEASE_XCCONFIG:?}" -allowProvisioningUpdates archive >"$out/archive.log" 2>&1
xcodebuild -exportArchive -archivePath "$out/App.xcarchive" -exportOptionsPlist ios/ExportOptions.plist \
  -exportPath "$out/export" -allowProvisioningUpdates >"$out/export.log" 2>&1
shasum -a 256 "$out"/export/*.ipa
```

書き出しの後で IPA を展開し、署名、`com.pixapps.simplegames`、2.0.1（20005）、iPhone 専用、
通知の production 設定、関連ドメイン、iOS 用の広告設定を照合する。Transporter などで
App Store Connect に送信し、処理完了後に TestFlight の内部グループ `Dev Team` でビルドを確認する。
配布済みの判定は、両ストアのテスターが対象ビルドをインストールできてから行う。

## 4. 端末上で確認すること

- 2.0.0 から更新した端末と新規端末で、日本語検索とタグの組み合わせ、保存・中断・復元、
  オフライン起動、縦横回転を確認。iOS には引き続き Blackjack と Texas Hold’em を出さない。
- 「設定 → ゲームごとの設定」で花札の数字と九路盤の地の目安を片方ずつオフにしてから
  再起動。花札では絵柄による遊び方、両者の取り札、役一覧を確認。囲碁では地を隠しても
  終局確認で採点できることを確認。対人戦では端末ごとに違う設定を使い、対戦に戻る操作も試す。
- 花札は双方の点数と現在の役を盤上に表示。取り札は各リンクで開き、成立役、役一覧、局結果を確認。
  効果音と振動のオン・オフ、他方の手札が見えないこと、次局に進む前の双方の確認を試す。
- 将棋は先手・後手、持ち駒、成り、投了、駒の図、CPU 戦の振り返り。
  九路盤はアタリ、呼吸点、取り、コウ、連続パス、双方の死に石変更、再開、合意、振り返り。
- ミニゴルフは長押し・離す・キャンセル・水・再開。片側だけ動きを減らした対戦で
  ホールアウト前後の操作と打数を確認。四川省は外周、拡大、ヒント、戻す、日替わりの記録。
- Android と iPhone 間の実際の近隣探索と対戦、別回線の Club House 対戦、背景移動、
  復帰、切断、再戦、レートと回数の一度だけの反映を確認する。低速端末も含める。
