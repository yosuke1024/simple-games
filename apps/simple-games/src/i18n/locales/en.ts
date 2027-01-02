/**
 * English catalog — the source of truth for message keys.
 * All other locales must provide every key (enforced by the Messages type).
 */
export const en = {
  findNearbyOpponents: 'Find nearby opponents',
  findNearbyOpponentsNote: 'Bluetooth or the same Wi-Fi · across games',

  clubPlayShortcut: 'Play',
  clubOverview: 'Club House home',

  onlinePlayEntry: 'Club online play',
  onlinePlayNote: 'Play with members of your Club House.',
  onlineWaitingReturn: 'Return to the game room',
  onlineArrivalReturn: 'A player joined. Return when ready.',
  playTogether: 'Play nearby',
  returnToTogether: 'Back to multiplayer',
  playTogetherNote: 'Connect with someone nearby for a match.',
  playTogetherAppOnlyNote: 'Available in the app only.',
  tagline: 'Works offline. No account. No paywalls.',

  // Home
  resume: 'Resume',
  dailyChallenge: 'Daily Challenge',
  dailyDoneBadge: 'Completed today',
  howToPlay: 'How to Play',
  statistics: 'Statistics',
  settings: 'Settings',

  // Levels
  modeLevel: 'Level {n}',
  levelSelect: 'Select Level',
  levelLocked: 'Level {n}, locked',
  nextLevel: 'Next Level',
  levelsTitle: 'Levels',
  reachedLevel: 'Reached level',

  // Score
  score: 'Score',

  // Game
  modeDaily: 'Daily',
  // Free Play — a fresh board on demand, beside the level list and the
  // daily (docs/SUDOKU_RULES.md §9「フリープレイ」). Shared by every
  // puzzle that has it; `difficulty` labels its picker.
  freePlay: 'Free Play',
  freePlayNote: 'A new board, whenever you like.',
  difficulty: 'Difficulty',
  undo: 'Undo',
  hint: 'Hint',
  timeLabel: 'Time',
  movesLabel: 'Moves',

  tryAgain: 'Retry same board',
  newGame: 'New Game',
  backHome: 'Home',

  // Confirmations
  // The ↻ in a game's top bar (ui/components/RestartDialog.tsx): the title of the
  // question whose answers are `tryAgain`, the game's own fresh-board label, and
  // `cancel`. The body stays `confirmNewGameBody`.
  restartTitle: 'Start over?',
  confirmNewGameTitle: 'Start a new game?',
  confirmNewGameBody: 'Your current game will be lost.',
  cancel: 'Cancel',
  confirm: 'Start',

  startPlaying: 'Start Playing',
  next: 'Next',
  back: 'Back',
  close: 'Close',

  // Settings
  language: 'Language',
  languageSystem: 'System',
  theme: 'Theme',
  themeSystem: 'System',
  themeLight: 'Light',
  themeDark: 'Dark',
  sound: 'Sound',
  vibration: 'Vibration',
  reducedMotion: 'Reduce motion',
  privacyPolicy: 'Privacy Policy',
  termsOfUse: 'Terms of Use',
  adPrivacyOptions: 'Ad Privacy Options',
  // Backup & Restore (issue #160). One file the player moves themselves —
  // Simple Games has no account, no cloud save, and nothing that uploads it.
  settingsByGame: 'Game settings',
  settingsSaveFailed: 'Could not confirm this change was saved.',
  settingsSectionLoadFailed: 'Could not load these settings.',
  operationPending: 'Working…',
  localDataResetDone: 'Local data deleted.',
  backupReadFailed: 'Could not check this backup. Please try again.',
  backupRestoreUnverified: 'Could not verify the data on this device. Keep your backup.',
  backupTitle: 'Backup & Restore',
  backupBody: 'Move your progress to another device, or keep a copy of it.',
  backupPrivacyNote:
    'The backup is an unencrypted file on your device. Simple Games never uploads it, and only you decide where it goes.',
  backupPurchaseNote:
    'Your ad-removal purchase is not part of the backup. Restore it from the store instead.',
  backupClubNote:
    'The Club House owner key and the Clubs you have joined are included too. Do not give the file to anyone else.',
  backupExport: 'Export Backup',
  backupRestore: 'Restore Backup',
  backupExportFailed: 'The backup file could not be created.',
  backupRestoreConfirmTitle: 'Replace this device’s data?',
  backupRestoreConfirmBody:
    'Everything saved here — games in progress, statistics and settings — is replaced by the backup from {date}. It cannot be undone.',
  backupRestoreDone: 'Your data was restored.',
  backupRestoreFailed: 'The restore could not be completed. Your existing data was kept.',
  backupFileUnreadable: 'That file is not a Simple Games backup.',
  backupFileDamaged: 'This backup file is damaged. Nothing was changed.',
  backupFileNewer:
    'This backup was made by a newer version of Simple Games. Update the app, then try again.',
  resetData: 'Reset Local Data',
  resetConfirmTitle: 'Delete all local data?',
  resetConfirmBody:
    'This removes your game, statistics, and settings from this device. It cannot be undone.',
  delete: 'Delete',
  version: 'Version',

  // Statistics
  played: 'Games played',
  cleared: 'Games cleared',
  totalTime: 'Total play time',
  bestTime: 'Fastest clear',

  // Collection shell
  gamesHeading: 'Games',
  recentHeading: 'Recently played',
  // Pinned games (issue #109). The heading names the shelf on the collection
  // home and the picker in Settings; the two actions are what the sheet a long
  // press opens offers. Nothing here says how a game was played.
  favoritesHeading: 'Favorites',
  addToFavorites: 'Add to Favorites',
  removeFromFavorites: 'Remove from Favorites',
  // The Android-only second action in the same sheet (issue #110): an OS
  // pinned shortcut to one game, requested only when this is pressed and
  // never created by favouriting.
  addToHomeScreen: 'Add to Home Screen',
  // Searching the collection by name (issue #122). One label does three jobs
  // — the action that opens the search, the field's accessible name, and its
  // placeholder — because all three are asking the same question. The empty
  // state says only that nothing matched: no suggestions, no alternatives.
  searchGames: 'Search games',
  clearSearch: 'Clear search',
  searchNoResults: 'No games match.',
  matchReview: 'Review game',
  matchReviewStart: 'Starting position',
  matchReviewResumed: 'Position at resume',
  matchReviewFirst: 'First position',
  matchReviewPrevious: 'Previous move',
  matchReviewNext: 'Next move',
  matchReviewLast: 'Final position',
  matchReviewAt: 'Move {n} of {total}',
  matchReviewReturn: 'Back to result',
  matchReviewPoint: 'Row {row}, column {col}',
  matchReviewYou: 'You',
  matchReviewCpu: 'CPU',
  searchTags: 'Filter by tags',
  searchTagsReset: 'Clear tags',
  searchTagsAll: 'Matches all selected tags',
  searchTagQuick: 'About 1 minute',
  searchTagQuickNote: 'Estimated time for a short round or a starter puzzle.',
  searchTagThinking: 'Take your time',
  searchTagOneHand: 'One-handed',
  searchTagTwo: '2 players',
  searchTagTwoApp: '2 players (app only)',
  searchTagTwoNote: 'Each player needs a device with the app. The CPU can fill empty seats.',
  searchTagIntuitive: 'No rules to learn',
  // Section headings on the collection home, one per GameCategoryId
  // (app/registry.ts GAME_CATEGORIES)
  expandAllCategories: 'Expand all',
  openCategory: 'Open a category',
  backToTop: 'Back to top',
  collapseAllCategories: 'Collapse all',
  categoryNewGames: 'New',
  categoryLogic: 'Logic',
  categoryCards: 'Cards',
  categoryPuzzle: 'Puzzle',
  categoryBoard: 'Board Games',
  categoryArcade: 'Arcade',
  categoryDrills: 'Drills',
  backToGames: 'All games',
  gameLoading: 'Loading…',
  gameLoadFailed: 'The game could not be loaded.',
  gameLoadRetry: 'Try again',
  learnMore: 'Learn More',

  // About & open source
  externalLinksNeedInternet: 'Links need internet access',
  aboutTitle: 'About',
  redditCommunity: 'Community & updates (Reddit)',
  viewSource: 'View Source Code',
  reportBug: 'Report a Bug',
  suggestGame: 'Suggest a Game',
  viewLicenses: 'View Licenses',

  // Ads & support (quiet, never a popup)
  removeAdsTitle: 'Purchase benefits',
  adRemovalConfirm: 'Permanently remove banner ads for a one-time payment of {price}.',
  adRemovalBuy: 'Buy for {price}',
  adRemovalOwned:
    'This store account already owns banner removal. Restore your purchase to hide banners.',
  adRemovalUnavailable: 'Could not check the purchase details with the store.',
  adRemovalRestoreFailed: 'Could not restore a previous purchase. Check your store account.',
  adSupportBody: 'Permanently removes banner ads.',
  removeAdsAction: 'Support SimpleGames',
  adRemovalClubBenefit: 'Daily matches in Club House increase from 3 to 5.',
  adRemovalRewardedExclusion: 'Reward ads for extra matches are not removed.',
  restorePurchase: 'Restore Purchase',
  purchaseThanks: 'Banner ads are removed. Thank you for supporting Simple Games.',

  // Store review (one quiet question, asked at most twice —
  // docs/REVIEW_PROMPT_POLICY.md)
  reviewPromptTitle: 'Enjoying Simple Games?',
  reviewYes: 'Yes, I’m enjoying it',
  reviewNo: 'Not really',
  reviewLater: 'Not now',
  reviewFeedbackTitle: 'What could be better?',
  reviewFeedbackBody:
    'Tell me in an email — I read every message. Nothing is sent until you press send in your mail app.',
  reviewFeedbackAction: 'Write an email',

  // The browser version's one-time pointer at the app (docs/WEB_VERSION.md
  // 「アプリへの送客」). Says only what the app actually adds; it never implies
  // the web build is missing a game or a feature, because it is not.
  webAppPromptTitle: 'A quieter way to play, offline from the first launch.',
  webAppPromptBody: 'The app opens from your home screen and keeps your progress on your device.',

  // PixApps' other apps, at the very end of the collection home (issue #276,
  // ui/components/MoreFromPixApps.tsx). The body is what keeps the list from
  // reading as if these apps shared Simple Games' promises: they are separate
  // apps with their own features and prices. The taglines are each app's own
  // line from the PixApps site, not new claims (docs/BRAND.md「PixApps の
  // ほかのアプリの書き方」). App names are proper nouns and are not translated.
  moreFromPixAppsTitle: 'More from PixApps',
  moreFromPixAppsBody: 'Separate apps from the same developer. Features and pricing differ by app.',
  pixMealTagline: 'Log meals instantly. Correct mistakes in seconds.',
  pixWorkTagline: 'Scan a card. Keep a contact you can trust.',
  pixTaleTagline: 'Scan daily objects. Turn them into legendary RPG items.',

  // The optional share on a result screen (issue #86). The message and the
  // picture card carry the facts the result screen showed — the game passes
  // them in as already-formatted strings (services/share/message.ts
  // ShareDetail), never a number computed here. `cleared` is only ever used
  // where the player actually won — every other ending, loss and draw and
  // endless run alike, says `played`. {game} is the registry title, a proper
  // noun that is not translated. shareCardCleared is the short word drawn on
  // the picture card, and only appears there for a real win. The invitation
  // asks the reader to play; it does not claim they will get the same board
  // or that results from different runs can be compared. The *Browser pair is
  // the same invitation for a Web-only (web-beta) game: its link opens the
  // browser version, because the app does not have it. shareCardBoard
  // captions the board of the sender's finished game, shareCardPreview a fixed
  // example scene: neither says "your", so the reader of the card takes
  // neither picture for their own (docs/BRAND.md, 今回の盤面 / ゲームのイメージ).
  shareAction: 'Share',
  shareCleared: 'I cleared {game} on Simple Games.',
  sharePlayed: 'I played {game} on Simple Games.',
  shareInvite: 'Get the Simple Games app.',
  shareChallenge: 'Your turn. Play in the Simple Games app.',
  shareInviteBrowser: 'You can play it right in your browser.',
  shareChallengeBrowser: 'Your turn. Try it in your browser.',
  shareCardAction: 'Your turn',
  shareCardBoard: 'This game’s board',
  shareCardPreview: 'Game preview',
  shareCardCleared: 'Cleared!',
  shareCopied: 'Link copied',

  // ---- Arcade (shared by Brick Breaker and Sky Fighter) ----
  livesLeft: 'Lives: {n}',
  levelsCleared: 'Levels cleared',
  // ---- Club House: the Core's only words for it (docs/architecture/club.md §2, §11) ----
  advancedTitle: 'Advanced',
  nearbyEntryBody: 'Games and chat with people nearby.',
  localDataResetFailed: 'Could not delete local data. Please try again.',
  clubEntry: 'Club House',
  // The home's second line under the joined Clubs: the ways in to another one.
  clubJoinNew: 'Join a new Club House',
  playTogetherTitle: 'Play together',
  playTogetherBody: 'Share your scores with everyone.',
  clubResultSent: 'Sent to {club}',
  clubResultPending: 'Will send when you open the Club',
  clubResultNotSent: 'Could not send to {club}',
  clubResultSentMany: 'Sent to {count} Clubs',
  clubResultPartial: 'Sent to {sent} of {count} Clubs. The rest will send when you open them.',
} as const;

export type Messages = Record<keyof typeof en, string>;
