import type { Messages } from './en';

export const ja: Messages = {
  findNearbyOpponents: '近くの対戦相手を探す',
  findNearbyOpponentsNote: 'Bluetooth・同じWi-Fiで対戦',

  clubPlayShortcut: '対戦',
  clubOverview: 'Club Houseトップ',

  onlinePlayEntry: 'クラブでネット対戦',
  onlinePlayNote: 'Club House のメンバーと対戦します。',
  onlineWaitingReturn: '対戦ルームに戻る',
  onlineArrivalReturn: '参加者が来ました。準備ができたら戻ってください。',
  playTogether: '近くの人と対戦',
  returnToTogether: '対戦に戻る',
  playTogetherNote: '近くの人と接続して対戦',
  playTogetherAppOnlyNote: 'アプリ専用の機能です',
  tagline: 'オフラインで遊べる。アカウント不要。機能課金なし。',

  resume: '続きから',
  dailyChallenge: 'デイリーチャレンジ',
  dailyDoneBadge: '今日はクリア済み',
  howToPlay: '遊び方',
  statistics: '統計',
  settings: '設定',

  modeLevel: 'レベル {n}',
  levelSelect: 'レベル選択',
  levelLocked: 'レベル {n}(未解放)',
  nextLevel: '次のレベルへ',
  levelsTitle: 'レベル',
  reachedLevel: '到達レベル',

  score: 'スコア',
  modeDaily: 'デイリー',
  freePlay: 'フリープレイ',
  freePlayNote: '好きなときに、新しい盤面を。',
  difficulty: '難易度',
  undo: '戻す',
  hint: 'ヒント',
  timeLabel: '時間',
  movesLabel: '手数',

  tryAgain: '同じ盤面で再挑戦',
  newGame: '新しいゲーム',
  backHome: 'ホームへ',

  restartTitle: 'やり直しますか？',
  confirmNewGameTitle: '新しいゲームを始めますか？',
  confirmNewGameBody: '進行中のゲームは失われます。',
  cancel: 'キャンセル',
  confirm: 'はじめる',

  startPlaying: 'さっそく遊ぶ',
  next: '次へ',
  back: '戻る',
  close: '閉じる',

  language: '言語',
  languageSystem: '端末の設定に従う',
  theme: 'テーマ',
  themeSystem: 'システム',
  themeLight: 'ライト',
  themeDark: 'ダーク',
  sound: '効果音',
  vibration: '振動',
  reducedMotion: 'アニメーションを減らす',
  privacyPolicy: 'プライバシーポリシー',
  termsOfUse: '利用規約',
  adPrivacyOptions: '広告のプライバシー設定',
  // Backup & Restore (issue #160). One file the player moves themselves —
  // Simple Games has no account, no cloud save, and nothing that uploads it.
  settingsByGame: 'ゲームごとの設定',
  settingsSaveFailed: '変更を保存できたか確認できませんでした。',
  settingsSectionLoadFailed: '設定を読み込めませんでした。',
  operationPending: '処理中…',
  localDataResetDone: 'この端末のデータを削除しました。',
  backupReadFailed: 'バックアップを確認できませんでした。もう一度お試しください。',
  backupRestoreUnverified:
    'この端末のデータを確認できませんでした。バックアップは保管しておいてください。',
  backupTitle: 'バックアップと復元',
  backupBody: '進行データを別の端末へ移したり、手元に控えを残したりできます。',
  backupPrivacyNote:
    'バックアップは端末上の暗号化されていないファイルです。Simple Games がアップロードすることはなく、どこへ置くかはあなたが決めます。',
  backupPurchaseNote: '広告削除の購入はバックアップに含まれません。ストアから復元してください。',
  backupClubNote:
    'Club House のオーナーキーと参加中の Club も含まれます。ファイルを他の人に渡さないでください。',
  backupExport: 'バックアップを書き出す',
  backupRestore: 'バックアップから復元',
  backupExportFailed: 'バックアップファイルを作成できませんでした。',
  backupRestoreConfirmTitle: 'この端末のデータを置き換えますか？',
  backupRestoreConfirmBody:
    'この端末に保存された中断中のゲーム・統計・設定は、{date} のバックアップに置き換わります。元に戻せません。',
  backupRestoreDone: 'データを復元しました。',
  backupRestoreFailed: '復元を完了できませんでした。既存のデータはそのまま残っています。',
  backupFileUnreadable: 'このファイルは Simple Games のバックアップではありません。',
  backupFileDamaged: 'このバックアップファイルは壊れています。何も変更していません。',
  backupFileNewer:
    'このバックアップは新しいバージョンの Simple Games で作成されています。アプリを更新してからやり直してください。',
  resetData: 'ローカルデータを削除',
  resetConfirmTitle: 'すべてのローカルデータを削除しますか？',
  resetConfirmBody: 'この端末のゲーム・統計・設定が削除されます。元に戻せません。',
  delete: '削除',
  version: 'バージョン',

  played: 'プレイ回数',
  cleared: 'クリア回数',
  totalTime: '合計プレイ時間',
  bestTime: '最短クリア',

  // Collection shell
  gamesHeading: 'ゲーム',
  recentHeading: '最近遊んだ',
  favoritesHeading: 'お気に入り',
  addToFavorites: 'お気に入りに追加',
  removeFromFavorites: 'お気に入りから外す',
  addToHomeScreen: 'ホーム画面に追加',
  searchGames: 'ゲームを検索',
  clearSearch: '検索欄をクリア',
  searchNoResults: '一致するゲームはありません。',
  expandAllCategories: 'すべて開く',
  openCategory: 'カテゴリを開く',
  backToTop: '先頭へ戻る',
  collapseAllCategories: 'すべて閉じる',
  categoryNewGames: '新着',
  categoryLogic: 'ロジック',
  categoryCards: 'カード',
  categoryPuzzle: 'パズル',
  categoryBoard: 'ボードゲーム',
  categoryArcade: 'アーケード',
  categoryDrills: 'ドリル',
  backToGames: 'ゲーム一覧へ',
  gameLoading: '読み込み中…',
  gameLoadFailed: 'ゲームを読み込めませんでした。',
  gameLoadRetry: 'もう一度試す',
  learnMore: '詳しく見る',

  // About & open source
  externalLinksNeedInternet: 'リンクは接続時のみ',
  aboutTitle: 'このアプリについて',
  viewSource: 'ソースコードを見る',
  reportBug: '不具合を報告',
  suggestGame: 'ゲームをリクエスト',
  viewLicenses: 'ライセンスを見る',

  // Ads & support
  removeAdsTitle: '購入特典',
  adRemovalConfirm: '{price}でバナー広告を永久に非表示にします。お支払いは今回限りです。',
  adRemovalBuy: '{price}で購入',
  adRemovalOwned:
    'このストアアカウントで購入済みです。購入を復元すると、バナー広告を非表示にできます。',
  adRemovalUnavailable: 'ストアの購入情報を確認できませんでした。',
  adRemovalRestoreFailed: '以前の購入を確認できませんでした。ストアのアカウントをご確認ください。',
  adSupportBody: 'バナー広告を永久に非表示にします。',
  removeAdsAction: 'SimpleGamesを応援',
  adRemovalClubBenefit: 'Club Houseで日次対戦可能数が3回から5回になります。',
  adRemovalRewardedExclusion: '回数追加のリワード広告は非表示の対象外です。',
  restorePurchase: '購入を復元',
  purchaseThanks: 'バナー広告は削除されています。Simple Games を支援いただきありがとうございます。',

  // Store review
  reviewPromptTitle: 'Simple Games を楽しめていますか?',
  reviewYes: 'はい、楽しいです',
  reviewNo: 'いまいち',
  reviewLater: 'あとで',
  reviewFeedbackTitle: '気になる点を教えてください',
  reviewFeedbackBody:
    'メールでご意見をお聞かせください。すべて目を通しています。メールアプリで送信するまで、何も送信されません。',
  reviewFeedbackAction: 'メールを書く',

  // The browser version's one-time pointer at the app
  webAppPromptTitle: 'もっと静かに、最初から完全オフラインで。',
  webAppPromptBody: 'アプリなら、ホーム画面からすぐ起動でき、進行状況を端末内に保存できます。',

  // PixApps' other apps, at the end of the collection home (issue #276)
  moreFromPixAppsTitle: 'PixApps のほかのアプリ',
  moreFromPixAppsBody: '同じ開発者の別のアプリです。料金や機能はアプリごとに異なります。',
  pixMealTagline: '食事を撮る。間違いは自分で直せる。',
  pixWorkTagline: '名刺を撮る。信頼できる連絡先にする。',
  pixTaleTagline: '日常を撮る。RPGのアイテムになる。',

  // The optional share on a result screen. The message and the picture card
  // carry the facts the result screen showed, passed in by the game as
  // already-formatted strings. {game} is the registry title, a proper noun
  // that is not translated; `cleared` is only used for a real win.
  shareAction: '共有',
  shareCleared: 'Simple Games で {game} をクリアしました。',
  sharePlayed: 'Simple Games で {game} を遊びました。',
  shareInvite: 'Simple Games アプリはこちら。',
  shareChallenge: '次はあなたも。Simple Games アプリで遊べます。',
  shareInviteBrowser: 'ブラウザですぐ遊べます。',
  shareChallengeBrowser: '次はあなたも。ブラウザですぐ遊べます。',
  shareCardAction: 'あなたも挑戦',
  shareCardBoard: '今回の盤面',
  shareCardPreview: 'ゲームのイメージ',
  shareCardCleared: 'クリア!',
  shareCopied: 'リンクをコピーしました',

  // ---- Arcade (shared by Brick Breaker and Sky Fighter) ----
  livesLeft: 'ライフ: {n}',
  levelsCleared: 'クリアしたレベル',
  // ---- Club House: the Core's only words for it (docs/architecture/club.md §2, §11) ----
  advancedTitle: '詳細設定',
  nearbyEntryBody: '近くの人と、対戦・チャット。',
  localDataResetFailed: 'ローカルデータを削除できませんでした。もう一度お試しください。',
  clubEntry: 'Club House',
  clubJoinNew: '新しい Club House に参加',
  playTogetherTitle: 'みんなで遊ぶ',
  playTogetherBody: 'みんなとスコアを共有しよう。',
  clubResultSent: '{club} に送りました',
  clubResultPending: 'Club を開いたときに送ります',
  clubResultNotSent: '{club} に送れませんでした',
  clubResultSentMany: '{count} 件の Club に送りました',
  clubResultPartial: '{count} 件中 {sent} 件の Club に送りました。残りは開いたときに送ります',
};
