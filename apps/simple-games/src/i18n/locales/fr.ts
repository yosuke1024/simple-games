import type { Messages } from './en';

export const fr: Messages = {
  findNearbyOpponents: 'Trouver des adversaires à proximité',
  findNearbyOpponentsNote: 'Bluetooth ou même Wi-Fi · tous les jeux compatibles',

  clubPlayShortcut: 'Jouer',
  clubOverview: 'Accueil Club House',

  onlinePlayEntry: 'Jouer en ligne au club',
  onlinePlayNote: 'Jouez avec les membres de votre Club House.',
  onlineWaitingReturn: 'Revenir au salon de jeu',
  onlineArrivalReturn: 'Un joueur a rejoint. Revenez quand vous êtes prêt.',
  playTogether: 'Jouer avec des personnes à proximité',
  returnToTogether: 'Retour au multijoueur',
  playTogetherNote: 'Connectez-vous à une personne à proximité pour une partie.',
  playTogetherAppOnlyNote: 'Disponible uniquement dans l’application.',
  tagline: 'Fonctionne hors ligne. Sans compte. Sans paywall.',

  resume: 'Reprendre',
  dailyChallenge: 'Défi du jour',
  dailyDoneBadge: "Terminé aujourd'hui",
  howToPlay: 'Comment jouer',
  statistics: 'Statistiques',
  settings: 'Paramètres',

  modeLevel: 'Niveau {n}',
  levelSelect: 'Choisir un niveau',
  levelLocked: 'Niveau {n}, verrouillé',
  nextLevel: 'Niveau suivant',
  levelsTitle: 'Niveaux',
  reachedLevel: 'Niveau atteint',

  score: 'Score',
  modeDaily: 'Quotidien',
  freePlay: 'Partie libre',
  freePlayNote: 'Une nouvelle grille, quand vous voulez.',
  difficulty: 'Difficulté',
  undo: 'Annuler',
  hint: 'Indice',
  timeLabel: 'Temps',
  movesLabel: 'Coups',

  tryAgain: 'Rejouer cette grille',
  newGame: 'Nouvelle partie',
  backHome: 'Accueil',

  restartTitle: 'Recommencer ?',
  confirmNewGameTitle: 'Commencer une nouvelle partie ?',
  confirmNewGameBody: 'La partie en cours sera perdue.',
  cancel: 'Annuler',
  confirm: 'Commencer',

  startPlaying: 'Jouer',
  next: 'Suivant',
  back: 'Retour',
  close: 'Fermer',

  language: 'Langue',
  languageSystem: 'Système',
  theme: 'Thème',
  themeSystem: 'Système',
  themeLight: 'Clair',
  themeDark: 'Sombre',
  sound: 'Son',
  vibration: 'Vibration',
  reducedMotion: 'Réduire les animations',
  privacyPolicy: 'Politique de confidentialité',
  termsOfUse: "Conditions d'utilisation",
  adPrivacyOptions: 'Options de confidentialité des annonces',
  // Backup & Restore (issue #160). One file the player moves themselves —
  // Simple Games has no account, no cloud save, and nothing that uploads it.
  settingsByGame: 'Réglages par jeu',
  settingsSaveFailed: 'Impossible de confirmer l’enregistrement de cette modification.',
  settingsSectionLoadFailed: 'Impossible de charger ces réglages.',
  operationPending: 'Traitement en cours…',
  localDataResetDone: 'Données locales supprimées.',
  backupReadFailed: 'Impossible de vérifier cette sauvegarde. Réessayez.',
  backupRestoreUnverified:
    'Impossible de vérifier les données sur cet appareil. Conservez votre sauvegarde.',
  backupTitle: 'Sauvegarde et restauration',
  backupBody: 'Emportez votre progression sur un autre appareil, ou gardez-en une copie.',
  backupPrivacyNote:
    'La sauvegarde est un fichier non chiffré sur votre appareil. Simple Games ne l’envoie jamais nulle part, et vous seul décidez où le ranger.',
  backupPurchaseNote:
    'L’achat qui retire la publicité ne fait pas partie de la sauvegarde. Restaurez-le depuis la boutique.',
  backupClubNote:
    'La clé de propriétaire Club House et les Clubs rejoints sont aussi inclus. Ne donnez ce fichier à personne.',
  backupExport: 'Exporter la sauvegarde',
  backupRestore: 'Restaurer une sauvegarde',
  backupExportFailed: 'Le fichier de sauvegarde n’a pas pu être créé.',
  backupRestoreConfirmTitle: 'Remplacer les données de cet appareil ?',
  backupRestoreConfirmBody:
    'Tout ce qui est enregistré ici — parties en cours, statistiques et réglages — est remplacé par la sauvegarde du {date}. C’est irréversible.',
  backupRestoreDone: 'Vos données ont été restaurées.',
  backupRestoreFailed:
    'La restauration n’a pas pu être menée à bout. Vos données actuelles ont été conservées.',
  backupFileUnreadable: 'Ce fichier n’est pas une sauvegarde Simple Games.',
  backupFileDamaged: 'Ce fichier de sauvegarde est endommagé. Rien n’a été modifié.',
  backupFileNewer:
    'Cette sauvegarde a été créée par une version plus récente de Simple Games. Mettez l’application à jour, puis réessayez.',
  resetData: 'Effacer les données locales',
  resetConfirmTitle: 'Effacer toutes les données locales ?',
  resetConfirmBody:
    'Cela supprime votre partie, vos statistiques et vos paramètres de cet appareil. Cette action est irréversible.',
  delete: 'Effacer',
  version: 'Version',

  played: 'Parties jouées',
  cleared: 'Parties terminées',
  totalTime: 'Temps de jeu total',
  bestTime: 'Meilleur temps',

  // Collection shell
  gamesHeading: 'Jeux',
  recentHeading: 'Joués récemment',
  favoritesHeading: 'Favoris',
  addToFavorites: 'Ajouter aux favoris',
  removeFromFavorites: 'Retirer des favoris',
  addToHomeScreen: 'Ajouter à l’écran d’accueil',
  searchGames: 'Rechercher un jeu',
  clearSearch: 'Effacer la recherche',
  searchNoResults: 'Aucun jeu ne correspond.',
  matchReview: 'Revoir la partie',
  matchReviewStart: 'Position de départ',
  matchReviewResumed: 'Position à la reprise',
  matchReviewFirst: 'Aller au début',
  matchReviewPrevious: 'Coup précédent',
  matchReviewNext: 'Coup suivant',
  matchReviewLast: 'Aller à la fin',
  matchReviewAt: 'Coup {n} sur {total}',
  matchReviewReturn: 'Revenir au résultat',
  matchReviewPoint: 'Ligne {row}, colonne {col}',
  matchReviewYou: 'Vous',
  matchReviewCpu: 'Ordinateur',
  searchTags: 'Filtrer par tags',
  searchTagsReset: 'Retirer les tags',
  searchTagsAll: 'Tous les tags choisis',
  searchTagQuick: 'Environ 1 minute',
  searchTagQuickNote: 'Durée indicative pour une manche courte ou une première énigme.',
  searchTagThinking: 'Prendre le temps de réfléchir',
  searchTagOneHand: 'À une main',
  searchTagTwo: '2 joueurs',
  searchTagTwoApp: '2 joueurs (appli seulement)',
  searchTagTwoNote:
    'Chaque joueur doit avoir son propre appareil avec l’appli. L’ordinateur peut occuper les places libres.',
  searchTagIntuitive: 'Sans règles à retenir',
  expandAllCategories: 'Tout déplier',
  openCategory: 'Ouvrir une catégorie',
  backToTop: 'Haut de page',
  collapseAllCategories: 'Tout replier',
  categoryNewGames: 'Nouveau',
  categoryLogic: 'Logique',
  categoryCards: 'Cartes',
  categoryPuzzle: 'Puzzle',
  categoryBoard: 'Jeux de plateau',
  categoryArcade: 'Arcade',
  categoryDrills: 'Exercices',
  backToGames: 'Tous les jeux',
  gameLoading: 'Chargement…',
  gameLoadFailed: 'Impossible de charger le jeu.',
  gameLoadRetry: 'Réessayer',
  learnMore: 'En savoir plus',

  // About & open source
  externalLinksNeedInternet: 'Liens accessibles en ligne',
  aboutTitle: 'À propos',
  redditCommunity: 'Communauté et actualités (Reddit)',
  viewSource: 'Voir le code source',
  reportBug: 'Signaler un bug',
  suggestGame: 'Proposer un jeu',
  viewLicenses: 'Voir les licences',

  // Ads & support
  removeAdsTitle: 'Avantages de l’achat',
  adRemovalConfirm:
    'Supprimez définitivement les bannières publicitaires avec un paiement unique de {price}.',
  adRemovalBuy: 'Acheter pour {price}',
  adRemovalOwned:
    'Cet achat est déjà associé à votre compte sur la boutique. Restaurez-le pour masquer les bannières.',
  adRemovalUnavailable: 'Impossible de vérifier les informations d’achat auprès de la boutique.',
  adRemovalRestoreFailed: 'Impossible de restaurer l’achat. Vérifiez votre compte sur la boutique.',
  adSupportBody: 'Supprime définitivement les bannières publicitaires.',
  removeAdsAction: 'Soutenir SimpleGames',
  adRemovalClubBenefit: 'Le nombre de parties quotidiennes dans Club House passe de 3 à 5.',
  adRemovalRewardedExclusion:
    'Les publicités récompensées pour obtenir des parties supplémentaires ne sont pas supprimées.',
  restorePurchase: "Restaurer l'achat",
  purchaseThanks: 'Les bannières publicitaires sont retirées. Merci de soutenir Simple Games.',

  reviewPromptTitle: 'Simple Games vous plaît ?',
  reviewYes: 'Oui, ça me plaît',
  reviewNo: 'Pas vraiment',
  reviewLater: 'Pas maintenant',
  reviewFeedbackTitle: 'Que pourrait-on améliorer ?',
  reviewFeedbackBody:
    "Dites-le-moi par e-mail — je lis chaque message. Rien n'est envoyé tant que vous n'appuyez pas sur envoyer dans votre app de messagerie.",
  reviewFeedbackAction: 'Écrire un e-mail',

  // The browser version's one-time pointer at the app
  webAppPromptTitle: 'Une façon plus calme de jouer, hors ligne dès le premier lancement.',
  webAppPromptBody:
    'L’application s’ouvre depuis votre écran d’accueil et conserve votre progression sur votre appareil.',

  // PixApps' other apps, at the end of the collection home (issue #276)
  moreFromPixAppsTitle: 'Autres apps de PixApps',
  moreFromPixAppsBody:
    'Des apps distinctes du même développeur. Les fonctionnalités et les tarifs varient selon l’app.',
  pixMealTagline: 'Enregistrez vos repas en un instant. Corrigez les erreurs en quelques secondes.',
  pixWorkTagline: 'Scannez une carte de visite. Gardez un contact fiable.',
  pixTaleTagline: 'Scannez des objets du quotidien. Transformez-les en objets de RPG légendaires.',

  // The optional share on a result screen. {game} is the registry title, a
  // proper noun that is not translated; `cleared` is only used for a real win.
  shareAction: 'Partager',
  shareCleared: 'J’ai terminé {game} sur Simple Games.',
  sharePlayed: 'J’ai joué à {game} sur Simple Games.',
  shareInvite: 'Téléchargez l’application Simple Games.',
  shareChallenge: 'À vous de jouer dans l’application Simple Games.',
  shareInviteBrowser: 'Vous pouvez y jouer directement dans le navigateur.',
  shareChallengeBrowser: 'À vous de jouer. Essayez dans votre navigateur.',
  shareCardAction: 'À vous de jouer',
  shareCardBoard: 'Plateau de cette partie',
  shareCardPreview: 'Aperçu du jeu',
  shareCardCleared: 'Terminé !',
  shareCopied: 'Lien copié',

  // ---- Arcade (Brick Breaker / Sky Fighter) ----
  livesLeft: 'Vies : {n}',
  levelsCleared: 'Niveaux terminés',
  // ---- Club House: the Core's only words for it (docs/architecture/club.md §2, §11) ----
  advancedTitle: 'Avancé',
  nearbyEntryBody: 'Jouez et discutez avec les personnes à proximité.',
  localDataResetFailed: 'Impossible de supprimer les données locales. Réessayez.',
  clubEntry: 'Club House',
  clubJoinNew: 'Rejoindre un nouveau Club House',
  playTogetherTitle: 'Jouer ensemble',
  playTogetherBody: 'Partagez vos scores avec tout le monde.',
  clubResultSent: 'Envoyé à {club}',
  clubResultPending: 'Sera envoyé à l’ouverture du Club',
  clubResultNotSent: 'Impossible d’envoyer à {club}',
  clubResultSentMany: 'Envoyé à {count} Clubs',
  clubResultPartial: 'Envoyé à {sent} Clubs sur {count}. Le reste sera envoyé à leur ouverture',
};
