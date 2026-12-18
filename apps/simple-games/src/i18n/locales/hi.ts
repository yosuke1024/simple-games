import type { Messages } from './en';

export const hi: Messages = {
  findNearbyOpponents: 'आसपास के प्रतिद्वंद्वी खोजें',
  findNearbyOpponentsNote: 'Bluetooth या एक ही Wi-Fi · सभी समर्थित गेम',

  clubPlayShortcut: 'खेलें',
  clubOverview: 'Club House होम',

  onlinePlayEntry: 'क्लब में ऑनलाइन खेलें',
  onlinePlayNote: 'अपने Club House के सदस्यों के साथ खेलें।',
  onlineWaitingReturn: 'मैच रूम में लौटें',
  onlineArrivalReturn: 'एक खिलाड़ी जुड़ गया है। तैयार होने पर लौटें।',
  playTogether: 'आस-पास के लोगों के साथ खेलें',
  returnToTogether: 'मल्टीप्लेयर पर लौटें',
  playTogetherNote: 'पास मौजूद किसी व्यक्ति से जुड़कर मुकाबला करें।',
  playTogetherAppOnlyNote: 'केवल ऐप में उपलब्ध है।',
  tagline: 'ऑफ़लाइन खेलें। कोई खाता नहीं। कोई पेवॉल नहीं।',

  resume: 'जारी रखें',
  dailyChallenge: 'डेली चैलेंज',
  dailyDoneBadge: 'आज पूरा हुआ',
  howToPlay: 'कैसे खेलें',
  statistics: 'आंकड़े',
  settings: 'सेटिंग्स',

  modeLevel: 'लेवल {n}',
  levelSelect: 'लेवल चुनें',
  levelLocked: 'लेवल {n}, लॉक है',
  nextLevel: 'अगला लेवल',
  levelsTitle: 'लेवल',
  reachedLevel: 'पहुँचा लेवल',

  score: 'स्कोर',
  modeDaily: 'डेली',
  // 'फ़्री' reads first as "free of charge" in Hindi, which this mode is not
  // about — every game feature is free with or without it. मुक्त खेल is the
  // unrestricted-play sense the mode actually has (docs/BRAND.md「表現ルール」:
  // never let a word claim the app is free without saying what is free).
  freePlay: 'मुक्त खेल',
  freePlayNote: 'जब चाहें, एक नया बोर्ड।',
  difficulty: 'कठिनाई',
  undo: 'अनडू',
  hint: 'संकेत',
  timeLabel: 'समय',
  movesLabel: 'चालें',

  tryAgain: 'वही बोर्ड फिर से',
  newGame: 'नया गेम',
  backHome: 'होम',

  restartTitle: 'फिर से शुरू करें?',
  confirmNewGameTitle: 'नया गेम शुरू करें?',
  confirmNewGameBody: 'अभी चल रहा गेम खो जाएगा।',
  cancel: 'रद्द करें',
  confirm: 'शुरू करें',

  startPlaying: 'खेलना शुरू करें',
  next: 'आगे',
  back: 'पीछे',
  close: 'बंद करें',

  language: 'भाषा',
  languageSystem: 'डिवाइस सेटिंग',
  theme: 'थीम',
  themeSystem: 'सिस्टम',
  themeLight: 'लाइट',
  themeDark: 'डार्क',
  sound: 'ध्वनि',
  vibration: 'कंपन',
  reducedMotion: 'कम एनिमेशन',
  privacyPolicy: 'गोपनीयता नीति',
  termsOfUse: 'उपयोग की शर्तें',
  adPrivacyOptions: 'विज्ञापन गोपनीयता विकल्प',
  // Backup & Restore (issue #160). One file the player moves themselves —
  // Simple Games has no account, no cloud save, and nothing that uploads it.
  settingsByGame: 'हर गेम की सेटिंग',
  settingsSaveFailed: 'बदलाव सेव हुआ या नहीं, इसकी पुष्टि नहीं हो सकी।',
  settingsSectionLoadFailed: 'ये सेटिंग लोड नहीं हो सकीं।',
  operationPending: 'प्रक्रिया जारी है…',
  localDataResetDone: 'इस डिवाइस का स्थानीय डेटा मिटा दिया गया है।',
  backupReadFailed: 'इस बैकअप की जाँच नहीं हो सकी। फिर से कोशिश करें।',
  backupRestoreUnverified: 'इस डिवाइस के डेटा की पुष्टि नहीं हो सकी। अपना बैकअप संभालकर रखें।',
  backupTitle: 'बैकअप और रीस्टोर',
  backupBody: 'अपनी प्रगति दूसरे डिवाइस पर ले जाएँ, या उसकी एक कॉपी अपने पास रखें।',
  backupPrivacyNote:
    'बैकअप आपके डिवाइस पर एक बिना एन्क्रिप्शन वाली फ़ाइल है। Simple Games इसे कभी अपलोड नहीं करता, और यह कहाँ जाएगी यह सिर्फ़ आप तय करते हैं।',
  backupPurchaseNote: 'विज्ञापन हटाने की खरीद बैकअप का हिस्सा नहीं है। उसे स्टोर से रीस्टोर करें।',
  backupClubNote:
    'Club House की मालिक कुंजी और आपके जुड़े हुए Club भी शामिल हैं। यह फ़ाइल किसी और को न दें।',
  backupExport: 'बैकअप एक्सपोर्ट करें',
  backupRestore: 'बैकअप से रीस्टोर करें',
  backupExportFailed: 'बैकअप फ़ाइल नहीं बनाई जा सकी।',
  backupRestoreConfirmTitle: 'इस डिवाइस का डेटा बदलें?',
  backupRestoreConfirmBody:
    'यहाँ सहेजा गया सब कुछ — चल रहे गेम, आंकड़े और सेटिंग्स — {date} के बैकअप से बदल जाएगा। इसे वापस नहीं किया जा सकता।',
  backupRestoreDone: 'आपका डेटा रीस्टोर हो गया।',
  backupRestoreFailed: 'रीस्टोर पूरा नहीं हो सका। आपका मौजूदा डेटा सुरक्षित रखा गया है।',
  backupFileUnreadable: 'यह फ़ाइल Simple Games का बैकअप नहीं है।',
  backupFileDamaged: 'यह बैकअप फ़ाइल खराब है। कुछ भी नहीं बदला गया।',
  backupFileNewer: 'यह बैकअप Simple Games के नए वर्शन से बना है। ऐप अपडेट करके फिर कोशिश करें।',
  resetData: 'लोकल डेटा हटाएँ',
  resetConfirmTitle: 'सभी लोकल डेटा हटाएँ?',
  resetConfirmBody: 'इस डिवाइस से गेम, आंकड़े और सेटिंग्स हट जाएँगी। इसे वापस नहीं किया जा सकता।',
  delete: 'हटाएँ',
  version: 'संस्करण',

  played: 'खेले गए गेम',
  cleared: 'जीते गए गेम',
  totalTime: 'कुल खेल समय',
  bestTime: 'सबसे तेज़ जीत',

  // Collection shell
  gamesHeading: 'गेम',
  recentHeading: 'हाल में खेले गए',
  favoritesHeading: 'पसंदीदा',
  addToFavorites: 'पसंदीदा में जोड़ें',
  removeFromFavorites: 'पसंदीदा से निकालें',
  addToHomeScreen: 'होम स्क्रीन पर जोड़ें',
  searchGames: 'गेम खोजें',
  clearSearch: 'खोज साफ़ करें',
  searchNoResults: 'कोई गेम मेल नहीं खाता।',
  expandAllCategories: 'सभी खोलें',
  openCategory: 'श्रेणी खोलें',
  backToTop: 'सबसे ऊपर जाएँ',
  collapseAllCategories: 'सभी समेटें',
  categoryNewGames: 'नया',
  categoryLogic: 'लॉजिक',
  categoryCards: 'ताश',
  categoryPuzzle: 'पहेली',
  categoryBoard: 'बोर्ड गेम',
  categoryArcade: 'आर्केड',
  categoryDrills: 'अभ्यास',
  backToGames: 'सभी गेम',
  gameLoading: 'लोड हो रहा है…',
  gameLoadFailed: 'गेम लोड नहीं हो सका।',
  gameLoadRetry: 'फिर से कोशिश करें',
  learnMore: 'और जानें',

  // About & open source
  externalLinksNeedInternet: 'लिंक खोलने के लिए इंटरनेट चाहिए',
  aboutTitle: 'ऐप के बारे में',
  viewSource: 'सोर्स कोड देखें',
  reportBug: 'समस्या रिपोर्ट करें',
  suggestGame: 'गेम सुझाएँ',
  viewLicenses: 'लाइसेंस देखें',

  // Ads & support
  removeAdsTitle: 'खरीद के लाभ',
  adRemovalConfirm: '{price} का एक बार भुगतान करके बैनर विज्ञापन हमेशा के लिए हटाएँ।',
  adRemovalBuy: '{price} में खरीदें',
  adRemovalOwned:
    'इस स्टोर खाते से यह खरीदारी पहले ही हो चुकी है। बैनर छिपाने के लिए खरीदारी बहाल करें।',
  adRemovalUnavailable: 'स्टोर से खरीदारी की जानकारी की पुष्टि नहीं हो सकी।',
  adRemovalRestoreFailed: 'पिछली खरीदारी बहाल नहीं हो सकी। अपना स्टोर खाता जाँचें।',
  adSupportBody: 'बैनर विज्ञापन हमेशा के लिए हट जाते हैं।',
  removeAdsAction: 'SimpleGames को समर्थन दें',
  adRemovalClubBenefit:
    'Club House में रोज़ खेले जा सकने वाले मैचों की संख्या 3 से बढ़कर 5 हो जाती है।',
  adRemovalRewardedExclusion: 'अतिरिक्त मैच पाने के लिए देखे जाने वाले रिवॉर्ड विज्ञापन नहीं हटते।',
  restorePurchase: 'खरीद पुनर्स्थापित करें',
  purchaseThanks: 'बैनर विज्ञापन हटा दिए गए हैं। Simple Games का समर्थन करने के लिए धन्यवाद।',

  reviewPromptTitle: 'क्या आपको Simple Games पसंद आ रहा है?',
  reviewYes: 'हाँ, मज़ा आ रहा है',
  reviewNo: 'कुछ ख़ास नहीं',
  reviewLater: 'अभी नहीं',
  reviewFeedbackTitle: 'क्या बेहतर हो सकता है?',
  reviewFeedbackBody:
    'मुझे ईमेल से बताएँ — मैं हर संदेश पढ़ता हूँ। जब तक आप मेल ऐप में भेजें नहीं दबाते, कुछ भी नहीं भेजा जाता।',
  reviewFeedbackAction: 'ईमेल लिखें',

  // The browser version's one-time pointer at the app
  webAppPromptTitle: 'और भी शांति से खेलें — पहली बार खोलने से ही पूरी तरह ऑफ़लाइन।',
  webAppPromptBody: 'ऐप आपकी होम स्क्रीन से खुलता है और आपकी प्रगति आपके डिवाइस में सहेजता है।',

  // PixApps' other apps, at the end of the collection home (issue #276)
  moreFromPixAppsTitle: 'PixApps के और ऐप्स',
  moreFromPixAppsBody: 'एक ही डेवलपर के अलग ऐप्स। सुविधाएँ और कीमतें हर ऐप में अलग हैं।',
  pixMealTagline: 'भोजन तुरंत दर्ज करें। गलतियाँ पलों में ठीक करें।',
  pixWorkTagline: 'विज़िटिंग कार्ड स्कैन करें। भरोसेमंद संपर्क सहेजें।',
  pixTaleTagline: 'रोज़मर्रा की चीज़ें स्कैन करें। उन्हें लेजेंडरी RPG आइटम में बदलें।',

  // The optional share on a result screen. {game} is the registry title, a
  // proper noun that is not translated; `cleared` is only used for a real win.
  shareAction: 'साझा करें',
  shareCleared: 'मैंने Simple Games पर {game} पूरा किया।',
  sharePlayed: 'मैंने Simple Games पर {game} खेला।',
  shareInvite: 'Simple Games ऐप डाउनलोड करें।',
  shareChallenge: 'अब आपकी बारी। Simple Games ऐप में खेलें।',
  shareInviteBrowser: 'इसे सीधे ब्राउज़र में खेला जा सकता है।',
  shareChallengeBrowser: 'अब आपकी बारी। अपने ब्राउज़र में खेलकर देखें।',
  shareCardAction: 'अब आपकी बारी',
  shareCardBoard: 'इस गेम का बोर्ड',
  shareCardPreview: 'खेल की झलक',
  shareCardCleared: 'पूरा हुआ!',
  shareCopied: 'लिंक कॉपी हो गया',

  // ---- Arcade (Brick Breaker / Sky Fighter) ----
  livesLeft: 'जीवन: {n}',
  levelsCleared: 'पूरे किए स्तर',
  // ---- Club House: the Core's only words for it (docs/architecture/club.md §2, §11) ----
  advancedTitle: 'उन्नत',
  nearbyEntryBody: 'आस-पास के लोगों के साथ खेलें और चैट करें।',
  localDataResetFailed: 'स्थानीय डेटा मिटाया नहीं जा सका। फिर से कोशिश करें।',
  clubEntry: 'Club House',
  clubJoinNew: 'नए Club House से जुड़ें',
  playTogetherTitle: 'साथ खेलें',
  playTogetherBody: 'अपने स्कोर सबके साथ साझा करें।',
  clubResultSent: '{club} को भेजा गया',
  clubResultPending: 'Club खोलने पर भेजा जाएगा',
  clubResultNotSent: '{club} को नहीं भेजा जा सका',
  clubResultSentMany: '{count} Club को भेजा गया',
  clubResultPartial: '{count} में से {sent} Club को भेजा गया। बाकी खोलने पर भेजे जाएँगे',
};
