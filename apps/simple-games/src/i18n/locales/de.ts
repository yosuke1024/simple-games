import type { Messages } from './en';

export const de: Messages = {
  findNearbyOpponents: 'Mitspieler in der Nähe finden',
  findNearbyOpponentsNote: 'Bluetooth oder dasselbe WLAN · spielübergreifend',

  clubPlayShortcut: 'Spielen',
  clubOverview: 'Club-House-Startseite',

  onlinePlayEntry: 'Online im Club spielen',
  onlinePlayNote: 'Spiele mit Mitgliedern deines Club House.',
  onlineWaitingReturn: 'Zum Spielraum zurück',
  onlineArrivalReturn: 'Ein Spieler ist beigetreten. Kehre zurück, wenn du bereit bist.',
  playTogether: 'Mit Personen in der Nähe spielen',
  returnToTogether: 'Zurück zum Mehrspieler',
  playTogetherNote: 'Verbinde dich mit jemandem in der Nähe für eine Partie.',
  playTogetherAppOnlyNote: 'Nur in der App verfügbar.',
  tagline: 'Offline spielbar. Kein Konto. Keine Paywall.',

  resume: 'Weiter',
  dailyChallenge: 'Tagesrätsel',
  dailyDoneBadge: 'Heute geschafft',
  howToPlay: 'Anleitung',
  statistics: 'Statistik',
  settings: 'Einstellungen',

  modeLevel: 'Level {n}',
  levelSelect: 'Level wählen',
  levelLocked: 'Level {n}, gesperrt',
  nextLevel: 'Nächstes Level',
  levelsTitle: 'Level',
  reachedLevel: 'Erreichtes Level',

  score: 'Punkte',
  modeDaily: 'Täglich',
  freePlay: 'Freies Spiel',
  freePlayNote: 'Ein neues Brett, wann immer du willst.',
  difficulty: 'Schwierigkeit',
  undo: 'Rückgängig',
  hint: 'Tipp',
  timeLabel: 'Zeit',
  movesLabel: 'Züge',

  tryAgain: 'Feld wiederholen',
  newGame: 'Neues Spiel',
  backHome: 'Start',

  restartTitle: 'Neu anfangen?',
  confirmNewGameTitle: 'Neues Spiel starten?',
  confirmNewGameBody: 'Dein aktuelles Spiel geht verloren.',
  cancel: 'Abbrechen',
  confirm: 'Starten',

  startPlaying: 'Jetzt spielen',
  next: 'Weiter',
  back: 'Zurück',
  close: 'Schließen',

  language: 'Sprache',
  languageSystem: 'System',
  theme: 'Design',
  themeSystem: 'System',
  themeLight: 'Hell',
  themeDark: 'Dunkel',
  sound: 'Ton',
  vibration: 'Vibration',
  reducedMotion: 'Bewegung reduzieren',
  privacyPolicy: 'Datenschutz',
  termsOfUse: 'Nutzungsbedingungen',
  adPrivacyOptions: 'Datenschutzoptionen für Werbung',
  // Backup & Restore (issue #160). One file the player moves themselves —
  // Simple Games has no account, no cloud save, and nothing that uploads it.
  settingsByGame: 'Einstellungen pro Spiel',
  settingsSaveFailed: 'Es ließ sich nicht feststellen, ob die Änderung gespeichert wurde.',
  settingsSectionLoadFailed: 'Diese Einstellungen konnten nicht geladen werden.',
  operationPending: 'Wird bearbeitet…',
  localDataResetDone: 'Lokale Daten gelöscht.',
  backupReadFailed: 'Diese Sicherung konnte nicht geprüft werden. Bitte versuche es erneut.',
  backupRestoreUnverified:
    'Die Daten auf diesem Gerät konnten nicht geprüft werden. Bewahre deine Sicherung auf.',
  backupTitle: 'Sicherung & Wiederherstellung',
  backupBody: 'Nimm deinen Fortschritt auf ein anderes Gerät mit oder bewahre eine Kopie auf.',
  backupPrivacyNote:
    'Die Sicherung ist eine unverschlüsselte Datei auf deinem Gerät. Simple Games lädt sie nirgendwohin hoch, und nur du entscheidest, wo sie landet.',
  backupPurchaseNote:
    'Der Kauf zum Entfernen der Werbung gehört nicht zur Sicherung. Stelle ihn stattdessen über den Store wieder her.',
  backupClubNote:
    'Auch der Club House-Inhaberschlüssel und deine beigetretenen Clubs sind enthalten. Gib die Datei niemandem weiter.',
  backupExport: 'Sicherung exportieren',
  backupRestore: 'Sicherung wiederherstellen',
  backupExportFailed: 'Die Sicherungsdatei konnte nicht erstellt werden.',
  backupRestoreConfirmTitle: 'Daten auf diesem Gerät ersetzen?',
  backupRestoreConfirmBody:
    'Alles, was hier gespeichert ist — laufende Spiele, Statistiken und Einstellungen — wird durch die Sicherung vom {date} ersetzt. Das lässt sich nicht rückgängig machen.',
  backupRestoreDone: 'Deine Daten wurden wiederhergestellt.',
  backupRestoreFailed:
    'Die Wiederherstellung konnte nicht abgeschlossen werden. Deine vorhandenen Daten sind erhalten geblieben.',
  backupFileUnreadable: 'Diese Datei ist keine Simple-Games-Sicherung.',
  backupFileDamaged: 'Diese Sicherungsdatei ist beschädigt. Es wurde nichts geändert.',
  backupFileNewer:
    'Diese Sicherung stammt von einer neueren Version von Simple Games. Aktualisiere die App und versuche es erneut.',
  resetData: 'Lokale Daten löschen',
  resetConfirmTitle: 'Alle lokalen Daten löschen?',
  resetConfirmBody:
    'Spielstand, Statistik und Einstellungen werden von diesem Gerät entfernt. Das lässt sich nicht rückgängig machen.',
  delete: 'Löschen',
  version: 'Version',

  played: 'Gespielte Spiele',
  cleared: 'Geschaffte Spiele',
  totalTime: 'Gesamte Spielzeit',
  bestTime: 'Bestzeit',

  // Collection shell
  gamesHeading: 'Spiele',
  recentHeading: 'Zuletzt gespielt',
  favoritesHeading: 'Favoriten',
  addToFavorites: 'Zu Favoriten hinzufügen',
  removeFromFavorites: 'Aus Favoriten entfernen',
  addToHomeScreen: 'Zum Startbildschirm hinzufügen',
  searchGames: 'Spiele suchen',
  clearSearch: 'Suche löschen',
  searchNoResults: 'Keine passenden Spiele.',
  searchTags: 'Nach Tags filtern',
  searchTagsReset: 'Tags entfernen',
  searchTagsAll: 'Alle gewählten Tags treffen zu',
  searchTagQuick: 'Etwa 1 Minute',
  searchTagQuickNote: 'Richtwert für eine kurze Runde oder ein Einstiegsrätsel.',
  searchTagThinking: 'In Ruhe nachdenken',
  searchTagOneHand: 'Mit einer Hand',
  searchTagTwo: '2 Spieler',
  searchTagTwoApp: '2 Spieler (nur in der App)',
  searchTagTwoNote:
    'Jeder benötigt ein eigenes Gerät mit der App. Die CPU kann freie Plätze übernehmen.',
  searchTagIntuitive: 'Ohne Regeln zu lernen',
  expandAllCategories: 'Alle aufklappen',
  openCategory: 'Kategorie öffnen',
  backToTop: 'Nach oben',
  collapseAllCategories: 'Alle zuklappen',
  categoryNewGames: 'Neu',
  categoryLogic: 'Logik',
  categoryCards: 'Karten',
  categoryPuzzle: 'Puzzle',
  categoryBoard: 'Brettspiele',
  categoryArcade: 'Arcade',
  categoryDrills: 'Übungen',
  backToGames: 'Alle Spiele',
  gameLoading: 'Wird geladen…',
  gameLoadFailed: 'Das Spiel konnte nicht geladen werden.',
  gameLoadRetry: 'Erneut versuchen',
  learnMore: 'Mehr erfahren',

  // About & open source
  externalLinksNeedInternet: 'Links nur mit Internet',
  aboutTitle: 'Über die App',
  viewSource: 'Quellcode ansehen',
  reportBug: 'Fehler melden',
  suggestGame: 'Spiel vorschlagen',
  viewLicenses: 'Lizenzen ansehen',

  // Ads & support
  removeAdsTitle: 'Kaufvorteile',
  adRemovalConfirm: 'Entferne Bannerwerbung dauerhaft für einmalig {price}.',
  adRemovalBuy: 'Für {price} kaufen',
  adRemovalOwned:
    'Mit diesem Store-Konto wurde die Entfernung der Banner bereits gekauft. Stelle den Kauf wieder her, um Banner auszublenden.',
  adRemovalUnavailable: 'Die Kaufdaten im Store konnten nicht geprüft werden.',
  adRemovalRestoreFailed: 'Der Kauf konnte nicht wiederhergestellt werden. Prüfe dein Store-Konto.',
  adSupportBody: 'Entfernt Bannerwerbung dauerhaft.',
  removeAdsAction: 'SimpleGames unterstützen',
  adRemovalClubBenefit: 'Die täglichen Partien im Club House erhöhen sich von 3 auf 5.',
  adRemovalRewardedExclusion: 'Belohnungsanzeigen für zusätzliche Partien werden nicht entfernt.',
  restorePurchase: 'Kauf wiederherstellen',
  purchaseThanks: 'Bannerwerbung ist entfernt. Danke, dass du Simple Games unterstützt.',

  reviewPromptTitle: 'Gefällt dir Simple Games?',
  reviewYes: 'Ja, es gefällt mir',
  reviewNo: 'Nicht so richtig',
  reviewLater: 'Jetzt nicht',
  reviewFeedbackTitle: 'Was könnte besser sein?',
  reviewFeedbackBody:
    'Schreib mir eine E-Mail — ich lese jede Nachricht. Es wird nichts gesendet, bis du in deiner Mail-App auf Senden tippst.',
  reviewFeedbackAction: 'E-Mail schreiben',

  // The browser version's one-time pointer at the app
  webAppPromptTitle: 'Ruhiger spielen — schon beim ersten Start vollständig offline.',
  webAppPromptBody:
    'Du startest die App direkt vom Startbildschirm, und dein Fortschritt bleibt auf deinem Gerät.',

  // PixApps' other apps, at the end of the collection home (issue #276)
  moreFromPixAppsTitle: 'Weitere Apps von PixApps',
  moreFromPixAppsBody:
    'Eigenständige Apps desselben Entwicklers. Funktionen und Preise unterscheiden sich je nach App.',
  pixMealTagline: 'Mahlzeiten sofort erfassen. Fehler in Sekunden korrigieren.',
  pixWorkTagline: 'Visitenkarte scannen. Einen verlässlichen Kontakt behalten.',
  pixTaleTagline: 'Alltagsgegenstände scannen. In legendäre RPG-Gegenstände verwandeln.',

  // The optional share on a result screen. {game} is the registry title, a
  // proper noun that is not translated; `cleared` is only used for a real win.
  shareAction: 'Teilen',
  shareCleared: 'Ich habe {game} bei Simple Games geschafft.',
  sharePlayed: 'Ich habe {game} bei Simple Games gespielt.',
  shareInvite: 'Hol dir die Simple Games App.',
  shareChallenge: 'Jetzt bist du dran. Spiele in der Simple Games App.',
  shareInviteBrowser: 'Direkt im Browser spielbar.',
  shareChallengeBrowser: 'Jetzt bist du dran. Probiere es im Browser aus.',
  shareCardAction: 'Du bist dran',
  shareCardBoard: 'Spielbrett dieser Partie',
  shareCardPreview: 'Spielvorschau',
  shareCardCleared: 'Geschafft!',
  shareCopied: 'Link kopiert',

  // ---- Arcade (Brick Breaker / Sky Fighter) ----
  livesLeft: 'Leben: {n}',
  levelsCleared: 'Geschaffte Level',
  // ---- Club House: the Core's only words for it (docs/architecture/club.md §2, §11) ----
  advancedTitle: 'Erweitert',
  nearbyEntryBody: 'Spielen und chatten mit Menschen in der Nähe.',
  localDataResetFailed: 'Lokale Daten konnten nicht gelöscht werden. Bitte erneut versuchen.',
  clubEntry: 'Club House',
  clubJoinNew: 'Einem neuen Club House beitreten',
  playTogetherTitle: 'Zusammen spielen',
  playTogetherBody: 'Teile deine Ergebnisse mit allen.',
  clubResultSent: 'An {club} gesendet',
  clubResultPending: 'Wird gesendet, wenn du den Club öffnest',
  clubResultNotSent: 'Konnte nicht an {club} senden',
  clubResultSentMany: 'An {count} Clubs gesendet',
  clubResultPartial:
    'An {sent} von {count} Clubs gesendet. Der Rest wird gesendet, wenn du sie öffnest',
};
