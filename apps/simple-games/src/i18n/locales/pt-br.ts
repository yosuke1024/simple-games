import type { Messages } from './en';

export const ptBR: Messages = {
  findNearbyOpponents: 'Encontrar adversários por perto',
  findNearbyOpponentsNote: 'Bluetooth ou o mesmo Wi-Fi · entre jogos',

  clubPlayShortcut: 'Jogar',
  clubOverview: 'Início do Club House',

  onlinePlayEntry: 'Jogar online no clube',
  onlinePlayNote: 'Jogue com membros do seu Club House.',
  onlineWaitingReturn: 'Voltar à sala de jogo',
  onlineArrivalReturn: 'Um jogador entrou. Volte quando estiver pronto.',
  playTogether: 'Jogar com pessoas próximas',
  returnToTogether: 'Voltar ao multijogador',
  playTogetherNote: 'Conecte-se com alguém por perto para uma partida.',
  playTogetherAppOnlyNote: 'Disponível apenas no aplicativo.',
  tagline: 'Funciona offline. Sem conta. Sem paywall.',

  resume: 'Continuar',
  dailyChallenge: 'Desafio diário',
  dailyDoneBadge: 'Concluído hoje',
  howToPlay: 'Como jogar',
  statistics: 'Estatísticas',
  settings: 'Configurações',

  modeLevel: 'Nível {n}',
  levelSelect: 'Escolher nível',
  levelLocked: 'Nível {n}, bloqueado',
  nextLevel: 'Próximo nível',
  levelsTitle: 'Níveis',
  reachedLevel: 'Nível alcançado',

  score: 'Pontos',
  modeDaily: 'Diário',
  freePlay: 'Jogo livre',
  freePlayNote: 'Um tabuleiro novo, quando você quiser.',
  difficulty: 'Dificuldade',
  undo: 'Desfazer',
  hint: 'Dica',
  timeLabel: 'Tempo',
  movesLabel: 'Jogadas',

  tryAgain: 'Repetir o tabuleiro',
  newGame: 'Novo jogo',
  backHome: 'Início',

  restartTitle: 'Recomeçar?',
  confirmNewGameTitle: 'Começar um novo jogo?',
  confirmNewGameBody: 'Seu jogo atual será perdido.',
  cancel: 'Cancelar',
  confirm: 'Começar',

  startPlaying: 'Jogar',
  next: 'Avançar',
  back: 'Voltar',
  close: 'Fechar',

  language: 'Idioma',
  languageSystem: 'Sistema',
  theme: 'Tema',
  themeSystem: 'Sistema',
  themeLight: 'Claro',
  themeDark: 'Escuro',
  sound: 'Som',
  vibration: 'Vibração',
  reducedMotion: 'Reduzir movimento',
  privacyPolicy: 'Política de Privacidade',
  termsOfUse: 'Termos de uso',
  adPrivacyOptions: 'Opções de privacidade de anúncios',
  // Backup & Restore (issue #160). One file the player moves themselves —
  // Simple Games has no account, no cloud save, and nothing that uploads it.
  settingsByGame: 'Ajustes por jogo',
  settingsSaveFailed: 'Não foi possível confirmar se a alteração foi salva.',
  settingsSectionLoadFailed: 'Não foi possível carregar estes ajustes.',
  operationPending: 'Processando…',
  localDataResetDone: 'Dados locais excluídos.',
  backupReadFailed: 'Não foi possível verificar este backup. Tente de novo.',
  backupRestoreUnverified:
    'Não foi possível verificar os dados deste dispositivo. Guarde o backup.',
  backupTitle: 'Backup e restauração',
  backupBody: 'Leve seu progresso para outro aparelho ou guarde uma cópia.',
  backupPrivacyNote:
    'O backup é um arquivo sem criptografia no seu aparelho. O Simple Games nunca faz upload dele, e só você decide onde guardá-lo.',
  backupPurchaseNote:
    'A compra para remover os anúncios não faz parte do backup. Restaure-a pela loja.',
  backupClubNote:
    'A chave de proprietário do Club House e os Clubs em que você entrou também são incluídos. Não entregue o arquivo a ninguém.',
  backupExport: 'Exportar backup',
  backupRestore: 'Restaurar backup',
  backupExportFailed: 'Não foi possível criar o arquivo de backup.',
  backupRestoreConfirmTitle: 'Substituir os dados deste aparelho?',
  backupRestoreConfirmBody:
    'Tudo o que está salvo aqui — jogos em andamento, estatísticas e configurações — é substituído pelo backup de {date}. Não dá para desfazer.',
  backupRestoreDone: 'Seus dados foram restaurados.',
  backupRestoreFailed: 'Não foi possível concluir a restauração. Seus dados atuais foram mantidos.',
  backupFileUnreadable: 'Esse arquivo não é um backup do Simple Games.',
  backupFileDamaged: 'Este arquivo de backup está danificado. Nada foi alterado.',
  backupFileNewer:
    'Este backup foi feito por uma versão mais nova do Simple Games. Atualize o aplicativo e tente de novo.',
  resetData: 'Apagar dados locais',
  resetConfirmTitle: 'Apagar todos os dados locais?',
  resetConfirmBody:
    'Isso remove seu jogo, suas estatísticas e suas configurações deste dispositivo. Não é possível desfazer.',
  delete: 'Apagar',
  version: 'Versão',

  played: 'Partidas jogadas',
  cleared: 'Partidas concluídas',
  totalTime: 'Tempo total de jogo',
  bestTime: 'Mais rápido',

  // Collection shell
  gamesHeading: 'Jogos',
  recentHeading: 'Jogados recentemente',
  favoritesHeading: 'Favoritos',
  addToFavorites: 'Adicionar aos favoritos',
  removeFromFavorites: 'Remover dos favoritos',
  addToHomeScreen: 'Adicionar à tela inicial',
  searchGames: 'Buscar jogos',
  clearSearch: 'Limpar pesquisa',
  searchNoResults: 'Nenhum jogo corresponde.',
  searchTags: 'Filtrar por tags',
  searchTagsReset: 'Limpar tags',
  searchTagsAll: 'Com todas as tags selecionadas',
  searchTagQuick: 'Cerca de 1 minuto',
  searchTagQuickNote: 'Tempo estimado para uma rodada curta ou um desafio inicial.',
  searchTagThinking: 'Pense com calma',
  searchTagOneHand: 'Com uma mão',
  searchTagTwo: '2 jogadores',
  searchTagTwoApp: '2 jogadores (só no app)',
  searchTagTwoNote:
    'Cada pessoa precisa de um dispositivo com o app. A CPU pode ocupar os lugares livres.',
  searchTagIntuitive: 'Sem decorar regras',
  expandAllCategories: 'Expandir tudo',
  openCategory: 'Abrir uma categoria',
  backToTop: 'Voltar ao topo',
  collapseAllCategories: 'Recolher tudo',
  categoryNewGames: 'Novo',
  categoryLogic: 'Lógica',
  categoryCards: 'Cartas',
  categoryPuzzle: 'Quebra-cabeça',
  categoryBoard: 'Jogos de tabuleiro',
  categoryArcade: 'Arcade',
  categoryDrills: 'Exercícios',
  backToGames: 'Todos os jogos',
  gameLoading: 'Carregando…',
  gameLoadFailed: 'Não foi possível carregar o jogo.',
  gameLoadRetry: 'Tentar novamente',
  learnMore: 'Saiba mais',

  // About & open source
  externalLinksNeedInternet: 'Os links precisam de internet',
  aboutTitle: 'Sobre',
  viewSource: 'Ver código-fonte',
  reportBug: 'Relatar um erro',
  suggestGame: 'Sugerir um jogo',
  viewLicenses: 'Ver licenças',

  // Ads & support
  removeAdsTitle: 'Benefícios da compra',
  adRemovalConfirm: 'Remova os anúncios em banner para sempre com um pagamento único de {price}.',
  adRemovalBuy: 'Comprar por {price}',
  adRemovalOwned:
    'Esta conta da loja já adquiriu a remoção dos banners. Restaure a compra para ocultá-los.',
  adRemovalUnavailable: 'Não foi possível verificar os dados de compra na loja.',
  adRemovalRestoreFailed: 'Não foi possível restaurar a compra. Confira sua conta da loja.',
  adSupportBody: 'Remove permanentemente os anúncios em banner.',
  removeAdsAction: 'Apoiar o SimpleGames',
  adRemovalClubBenefit: 'As partidas diárias no Club House aumentam de 3 para 5.',
  adRemovalRewardedExclusion:
    'Os anúncios com recompensa para obter partidas extras não são removidos.',
  restorePurchase: 'Restaurar compra',
  purchaseThanks: 'Os banners de anúncio foram removidos. Obrigado por apoiar o Simple Games.',

  reviewPromptTitle: 'Está gostando do Simple Games?',
  reviewYes: 'Sim, estou gostando',
  reviewNo: 'Nem tanto',
  reviewLater: 'Agora não',
  reviewFeedbackTitle: 'O que pode melhorar?',
  reviewFeedbackBody:
    'Conte para mim por e-mail — leio todas as mensagens. Nada é enviado até você tocar em enviar no app de e-mail.',
  reviewFeedbackAction: 'Escrever e-mail',

  // The browser version's one-time pointer at the app
  webAppPromptTitle: 'Um jeito mais tranquilo de jogar, offline desde o primeiro uso.',
  webAppPromptBody: 'O app abre direto da tela inicial e guarda seu progresso no seu dispositivo.',

  // PixApps' other apps, at the end of the collection home (issue #276)
  moreFromPixAppsTitle: 'Mais apps da PixApps',
  moreFromPixAppsBody:
    'Apps separados do mesmo desenvolvedor. Os recursos e os preços variam de app para app.',
  pixMealTagline: 'Registre refeições na hora. Corrija erros em segundos.',
  pixWorkTagline: 'Escaneie um cartão de visita. Guarde um contato confiável.',
  pixTaleTagline: 'Escaneie objetos do dia a dia. Transforme-os em itens lendários de RPG.',

  // The optional share on a result screen. {game} is the registry title, a
  // proper noun that is not translated; `cleared` is only used for a real win.
  shareAction: 'Compartilhar',
  shareCleared: 'Completei {game} no Simple Games.',
  sharePlayed: 'Joguei {game} no Simple Games.',
  shareInvite: 'Baixe o aplicativo Simple Games.',
  shareChallenge: 'Agora é sua vez. Jogue no aplicativo Simple Games.',
  shareInviteBrowser: 'Dá para jogar direto no navegador.',
  shareChallengeBrowser: 'Agora é sua vez. Experimente no navegador.',
  shareCardAction: 'Sua vez',
  shareCardBoard: 'Tabuleiro desta partida',
  shareCardPreview: 'Prévia do jogo',
  shareCardCleared: 'Concluído!',
  shareCopied: 'Link copiado',

  // ---- Arcade (Brick Breaker / Sky Fighter) ----
  livesLeft: 'Vidas: {n}',
  levelsCleared: 'Níveis concluídos',
  // ---- Club House: the Core's only words for it (docs/architecture/club.md §2, §11) ----
  advancedTitle: 'Avançado',
  nearbyEntryBody: 'Jogue e converse com pessoas próximas.',
  localDataResetFailed: 'Não foi possível excluir os dados locais. Tente novamente.',
  clubEntry: 'Club House',
  clubJoinNew: 'Entrar em um novo Club House',
  playTogetherTitle: 'Jogar juntos',
  playTogetherBody: 'Compartilhe suas pontuações com todo mundo.',
  clubResultSent: 'Enviado para {club}',
  clubResultPending: 'Será enviado ao abrir o Club',
  clubResultNotSent: 'Não foi possível enviar para {club}',
  clubResultSentMany: 'Enviado para {count} Clubs',
  clubResultPartial: 'Enviado para {sent} de {count} Clubs. O restante será enviado ao abri-los',
};
