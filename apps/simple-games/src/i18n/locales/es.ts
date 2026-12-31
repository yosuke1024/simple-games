import type { Messages } from './en';

export const es: Messages = {
  findNearbyOpponents: 'Buscar rivales cercanos',
  findNearbyOpponentsNote: 'Bluetooth o la misma Wi-Fi · entre juegos',

  clubPlayShortcut: 'Jugar',
  clubOverview: 'Inicio de Club House',

  onlinePlayEntry: 'Jugar en línea en el club',
  onlinePlayNote: 'Juega con miembros de tu Club House.',
  onlineWaitingReturn: 'Volver a la sala de juego',
  onlineArrivalReturn: 'Se unió un jugador. Vuelve cuando estés listo.',
  playTogether: 'Jugar con personas cercanas',
  returnToTogether: 'Volver al multijugador',
  playTogetherNote: 'Conecta con alguien cercano para jugar una partida.',
  playTogetherAppOnlyNote: 'Solo disponible en la app.',
  tagline: 'Funciona sin conexión. Sin cuenta. Sin muros de pago.',

  resume: 'Continuar',
  dailyChallenge: 'Reto diario',
  dailyDoneBadge: 'Completado hoy',
  howToPlay: 'Cómo jugar',
  statistics: 'Estadísticas',
  settings: 'Ajustes',

  modeLevel: 'Nivel {n}',
  levelSelect: 'Elegir nivel',
  levelLocked: 'Nivel {n}, bloqueado',
  nextLevel: 'Siguiente nivel',
  levelsTitle: 'Niveles',
  reachedLevel: 'Nivel alcanzado',

  score: 'Puntos',
  modeDaily: 'Diario',
  freePlay: 'Juego libre',
  freePlayNote: 'Un tablero nuevo, cuando quieras.',
  difficulty: 'Dificultad',
  undo: 'Deshacer',
  hint: 'Pista',
  timeLabel: 'Tiempo',
  movesLabel: 'Jugadas',

  tryAgain: 'Repetir el tablero',
  newGame: 'Partida nueva',
  backHome: 'Inicio',

  restartTitle: '¿Empezar de nuevo?',
  confirmNewGameTitle: '¿Empezar una partida nueva?',
  confirmNewGameBody: 'Se perderá la partida actual.',
  cancel: 'Cancelar',
  confirm: 'Empezar',

  startPlaying: 'Jugar',
  next: 'Siguiente',
  back: 'Atrás',
  close: 'Cerrar',

  language: 'Idioma',
  languageSystem: 'Sistema',
  theme: 'Tema',
  themeSystem: 'Sistema',
  themeLight: 'Claro',
  themeDark: 'Oscuro',
  sound: 'Sonido',
  vibration: 'Vibración',
  reducedMotion: 'Reducir movimiento',
  privacyPolicy: 'Política de privacidad',
  termsOfUse: 'Términos de uso',
  adPrivacyOptions: 'Opciones de privacidad de anuncios',
  // Backup & Restore (issue #160). One file the player moves themselves —
  // Simple Games has no account, no cloud save, and nothing that uploads it.
  settingsByGame: 'Ajustes por juego',
  settingsSaveFailed: 'No se pudo confirmar si se guardó el cambio.',
  settingsSectionLoadFailed: 'No se pudieron cargar estos ajustes.',
  operationPending: 'Procesando…',
  localDataResetDone: 'Se han eliminado los datos locales.',
  backupReadFailed: 'No se pudo comprobar esta copia de seguridad. Vuelve a intentarlo.',
  backupRestoreUnverified:
    'No se pudieron verificar los datos de este dispositivo. Conserva tu copia de seguridad.',
  backupTitle: 'Copia de seguridad y restauración',
  backupBody: 'Lleva tu progreso a otro dispositivo o guarda una copia.',
  backupPrivacyNote:
    'La copia es un archivo sin cifrar en tu dispositivo. Simple Games nunca la sube a ningún sitio y solo tú decides dónde guardarla.',
  backupPurchaseNote:
    'La compra para quitar los anuncios no forma parte de la copia. Restáurala desde la tienda.',
  backupClubNote:
    'También incluye la clave de propietario de Club House y los Clubs a los que te has unido. No compartas el archivo con nadie.',
  backupExport: 'Exportar copia',
  backupRestore: 'Restaurar copia',
  backupExportFailed: 'No se pudo crear el archivo de copia.',
  backupRestoreConfirmTitle: '¿Reemplazar los datos de este dispositivo?',
  backupRestoreConfirmBody:
    'Todo lo guardado aquí — partidas sin terminar, estadísticas y ajustes — se reemplaza por la copia del {date}. No se puede deshacer.',
  backupRestoreDone: 'Tus datos se han restaurado.',
  backupRestoreFailed:
    'No se pudo completar la restauración. Tus datos actuales se han conservado.',
  backupFileUnreadable: 'Ese archivo no es una copia de seguridad de Simple Games.',
  backupFileDamaged: 'Este archivo de copia está dañado. No se ha cambiado nada.',
  backupFileNewer:
    'Esta copia se hizo con una versión más reciente de Simple Games. Actualiza la aplicación y vuelve a intentarlo.',
  resetData: 'Borrar datos locales',
  resetConfirmTitle: '¿Borrar todos los datos locales?',
  resetConfirmBody:
    'Se eliminarán tu partida, tus estadísticas y tus ajustes de este dispositivo. No se puede deshacer.',
  delete: 'Borrar',
  version: 'Versión',

  played: 'Partidas jugadas',
  cleared: 'Partidas completadas',
  totalTime: 'Tiempo total de juego',
  bestTime: 'Más rápido',

  // Collection shell
  gamesHeading: 'Juegos',
  recentHeading: 'Jugados hace poco',
  favoritesHeading: 'Favoritos',
  addToFavorites: 'Agregar a favoritos',
  removeFromFavorites: 'Quitar de favoritos',
  addToHomeScreen: 'Agregar a la pantalla de inicio',
  searchGames: 'Buscar juegos',
  clearSearch: 'Borrar búsqueda',
  searchNoResults: 'Ningún juego coincide.',
  searchTags: 'Filtrar por etiquetas',
  searchTagsReset: 'Quitar etiquetas',
  searchTagsAll: 'Coincide con todas las etiquetas elegidas',
  searchTagQuick: 'Cerca de 1 minuto',
  searchTagQuickNote: 'Tiempo estimado de una ronda corta o un reto inicial.',
  searchTagThinking: 'Para pensar sin prisa',
  searchTagOneHand: 'Con una mano',
  searchTagTwo: '2 jugadores',
  searchTagTwoApp: '2 jugadores (solo en la app)',
  searchTagTwoNote:
    'Cada persona necesita un dispositivo con la app. La CPU puede ocupar los lugares libres.',
  searchTagIntuitive: 'Sin memorizar reglas',
  expandAllCategories: 'Expandir todo',
  openCategory: 'Abrir una categoría',
  backToTop: 'Volver arriba',
  collapseAllCategories: 'Contraer todo',
  categoryNewGames: 'Nuevo',
  categoryLogic: 'Lógica',
  categoryCards: 'Cartas',
  categoryPuzzle: 'Rompecabezas',
  categoryBoard: 'Juegos de mesa',
  categoryArcade: 'Arcade',
  categoryDrills: 'Ejercicios',
  backToGames: 'Todos los juegos',
  gameLoading: 'Cargando…',
  gameLoadFailed: 'No se pudo cargar el juego.',
  gameLoadRetry: 'Reintentar',
  learnMore: 'Más información',

  // About & open source
  externalLinksNeedInternet: 'Los enlaces requieren internet',
  aboutTitle: 'Acerca de',
  viewSource: 'Ver código fuente',
  reportBug: 'Reportar un error',
  suggestGame: 'Sugerir un juego',
  viewLicenses: 'Ver licencias',

  // Ads & support
  removeAdsTitle: 'Ventajas de la compra',
  adRemovalConfirm: 'Elimina los anuncios de banner para siempre con un pago único de {price}.',
  adRemovalBuy: 'Comprar por {price}',
  adRemovalOwned:
    'Esta cuenta de la tienda ya tiene la compra. Restáurala para ocultar los banners.',
  adRemovalUnavailable: 'No se pudieron verificar los datos de compra en la tienda.',
  adRemovalRestoreFailed: 'No se pudo restaurar la compra. Comprueba tu cuenta de la tienda.',
  adSupportBody: 'Elimina los anuncios de banner de forma permanente.',
  removeAdsAction: 'Apoyar a SimpleGames',
  adRemovalClubBenefit: 'Las partidas diarias en Club House aumentan de 3 a 5.',
  adRemovalRewardedExclusion:
    'No se eliminan los anuncios con recompensa para obtener partidas adicionales.',
  restorePurchase: 'Restaurar compra',
  purchaseThanks: 'Los anuncios de banner están quitados. Gracias por apoyar Simple Games.',

  reviewPromptTitle: '¿Disfrutas de Simple Games?',
  reviewYes: 'Sí, me gusta',
  reviewNo: 'No mucho',
  reviewLater: 'Ahora no',
  reviewFeedbackTitle: '¿Qué se puede mejorar?',
  reviewFeedbackBody:
    'Cuéntamelo en un correo: leo todos los mensajes. No se envía nada hasta que pulses enviar en tu app de correo.',
  reviewFeedbackAction: 'Escribir un correo',

  // The browser version's one-time pointer at the app
  webAppPromptTitle: 'Una forma más tranquila de jugar, sin conexión desde el primer momento.',
  webAppPromptBody:
    'La app se abre desde tu pantalla de inicio y guarda tu progreso en tu dispositivo.',

  // PixApps' other apps, at the end of the collection home (issue #276)
  moreFromPixAppsTitle: 'Más apps de PixApps',
  moreFromPixAppsBody:
    'Apps independientes del mismo desarrollador. Las funciones y los precios varían según la app.',
  pixMealTagline: 'Registra tus comidas al instante. Corrige errores en segundos.',
  pixWorkTagline: 'Escanea una tarjeta de visita. Guarda un contacto en el que puedes confiar.',
  pixTaleTagline: 'Escanea objetos cotidianos. Conviértelos en objetos legendarios de RPG.',

  // The optional share on a result screen. {game} is the registry title, a
  // proper noun that is not translated; `cleared` is only used for a real win.
  shareAction: 'Compartir',
  shareCleared: 'Completé {game} en Simple Games.',
  sharePlayed: 'Jugué a {game} en Simple Games.',
  shareInvite: 'Descarga la app Simple Games.',
  shareChallenge: 'Te toca. Juega en la app Simple Games.',
  shareInviteBrowser: 'Puedes jugarlo directamente en el navegador.',
  shareChallengeBrowser: 'Te toca. Pruébalo en tu navegador.',
  shareCardAction: 'Te toca',
  shareCardBoard: 'Tablero de esta partida',
  shareCardPreview: 'Vista previa del juego',
  shareCardCleared: '¡Completado!',
  shareCopied: 'Enlace copiado',

  // ---- Arcade (Brick Breaker / Sky Fighter) ----
  livesLeft: 'Vidas: {n}',
  levelsCleared: 'Niveles superados',
  // ---- Club House: the Core's only words for it (docs/architecture/club.md §2, §11) ----
  advancedTitle: 'Avanzado',
  nearbyEntryBody: 'Juega y chatea con personas cercanas.',
  localDataResetFailed: 'No se pudieron eliminar los datos locales. Inténtalo de nuevo.',
  clubEntry: 'Club House',
  clubJoinNew: 'Unirse a un nuevo Club House',
  playTogetherTitle: 'Jugar juntos',
  playTogetherBody: 'Comparte tus puntuaciones con todos.',
  clubResultSent: 'Enviado a {club}',
  clubResultPending: 'Se enviará al abrir el Club',
  clubResultNotSent: 'No se pudo enviar a {club}',
  clubResultSentMany: 'Enviado a {count} Clubes',
  clubResultPartial: 'Enviado a {sent} de {count} Clubes. El resto se enviará al abrirlos',
};
