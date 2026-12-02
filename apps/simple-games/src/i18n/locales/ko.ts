import type { Messages } from './en';

export const ko: Messages = {
  findNearbyOpponents: '주변 모집 찾기',
  findNearbyOpponentsNote: 'Bluetooth 또는 같은 Wi-Fi · 여러 게임에서 찾기',

  clubPlayShortcut: '대결',
  clubOverview: 'Club House 홈',

  onlinePlayEntry: '클럽 온라인 대전',
  onlinePlayNote: 'Club House 회원과 대전합니다.',
  onlineWaitingReturn: '대전 방으로 돌아가기',
  onlineArrivalReturn: '참가자가 왔습니다. 준비되면 돌아오세요.',
  playTogether: '가까운 사람과 대결',
  returnToTogether: '함께 플레이로 돌아가기',
  playTogetherNote: '가까운 사람과 연결해 대결하세요.',
  playTogetherAppOnlyNote: '앱에서만 사용할 수 있습니다.',
  tagline: '오프라인에서 실행. 계정 불필요. 유료 잠금 없음.',

  resume: '이어하기',
  dailyChallenge: '데일리 챌린지',
  dailyDoneBadge: '오늘 완료',
  howToPlay: '게임 방법',
  statistics: '통계',
  settings: '설정',

  modeLevel: '레벨 {n}',
  levelSelect: '레벨 선택',
  levelLocked: '레벨 {n}, 잠김',
  nextLevel: '다음 레벨',
  levelsTitle: '레벨',
  reachedLevel: '도달 레벨',

  score: '점수',
  modeDaily: '데일리',
  freePlay: '자유 플레이',
  freePlayNote: '원할 때 언제든 새 판을.',
  difficulty: '난이도',
  undo: '되돌리기',
  hint: '힌트',
  timeLabel: '시간',
  movesLabel: '이동 수',

  tryAgain: '같은 판 다시 하기',
  newGame: '새 게임',
  backHome: '홈',

  restartTitle: '다시 시작할까요?',
  confirmNewGameTitle: '새 게임을 시작할까요?',
  confirmNewGameBody: '진행 중인 게임이 사라집니다.',
  cancel: '취소',
  confirm: '시작',

  startPlaying: '게임 시작',
  next: '다음',
  back: '이전',
  close: '닫기',

  language: '언어',
  languageSystem: '시스템 설정',
  theme: '테마',
  themeSystem: '시스템 설정',
  themeLight: '밝게',
  themeDark: '어둡게',
  sound: '소리',
  vibration: '진동',
  reducedMotion: '동작 줄이기',
  privacyPolicy: '개인정보 처리방침',
  termsOfUse: '이용약관',
  adPrivacyOptions: '광고 개인정보 설정',
  // Backup & Restore (issue #160). One file the player moves themselves —
  // Simple Games has no account, no cloud save, and nothing that uploads it.
  backupTitle: '백업 및 복원',
  backupBody: '진행 상황을 다른 기기로 옮기거나, 사본을 보관할 수 있습니다.',
  backupPrivacyNote:
    '백업은 기기에 저장되는 암호화되지 않은 파일입니다. Simple Games는 이 파일을 업로드하지 않으며, 어디에 둘지는 사용자가 정합니다.',
  backupPurchaseNote: '광고 제거 구매는 백업에 포함되지 않습니다. 스토어에서 복원하세요.',
  backupClubNote:
    'Club House 소유자 키와 참여 중인 Club도 포함됩니다. 파일을 다른 사람에게 주지 마세요.',
  backupExport: '백업 내보내기',
  backupRestore: '백업에서 복원',
  backupExportFailed: '백업 파일을 만들지 못했습니다.',
  backupRestoreConfirmTitle: '이 기기의 데이터를 바꿀까요?',
  backupRestoreConfirmBody:
    '이 기기에 저장된 진행 중인 게임, 통계, 설정이 {date}의 백업으로 대체됩니다. 되돌릴 수 없습니다.',
  backupRestoreDone: '데이터를 복원했습니다.',
  backupRestoreFailed: '복원을 완료하지 못했습니다. 기존 데이터는 그대로 남아 있습니다.',
  backupFileUnreadable: '이 파일은 Simple Games 백업이 아닙니다.',
  backupFileDamaged: '이 백업 파일은 손상되었습니다. 아무것도 변경되지 않았습니다.',
  backupFileNewer:
    '이 백업은 더 새로운 버전의 Simple Games에서 만들었습니다. 앱을 업데이트한 뒤 다시 시도하세요.',
  resetData: '로컬 데이터 삭제',
  resetConfirmTitle: '모든 로컬 데이터를 삭제할까요?',
  resetConfirmBody: '이 기기에서 게임, 통계, 설정이 삭제됩니다. 되돌릴 수 없습니다.',
  delete: '삭제',
  version: '버전',

  played: '플레이한 게임',
  cleared: '클리어한 게임',
  totalTime: '총 플레이 시간',
  bestTime: '최단 클리어',

  // Collection shell
  gamesHeading: '게임',
  recentHeading: '최근 플레이',
  favoritesHeading: '즐겨찾기',
  addToFavorites: '즐겨찾기에 추가',
  removeFromFavorites: '즐겨찾기에서 제거',
  addToHomeScreen: '홈 화면에 추가',
  searchGames: '게임 검색',
  searchNoResults: '일치하는 게임이 없습니다.',
  expandAllCategories: '모두 펼치기',
  collapseAllCategories: '모두 접기',
  categoryNewGames: '신규',
  categoryLogic: '로직',
  categoryCards: '카드',
  categoryPuzzle: '퍼즐',
  categoryBoard: '보드게임',
  categoryArcade: '아케이드',
  categoryDrills: '연습',
  backToGames: '전체 게임',
  gameLoading: '불러오는 중…',
  gameLoadFailed: '게임을 불러오지 못했습니다.',
  gameLoadRetry: '다시 시도',
  learnMore: '자세히 보기',

  // About & open source
  aboutTitle: '앱 정보',
  viewSource: '소스 코드 보기',
  reportBug: '버그 신고',
  suggestGame: '게임 제안하기',
  viewLicenses: '라이선스 보기',

  // Ads & support
  removeAdsTitle: '배너 광고 제거',
  adSupportBody:
    '한 번 구매하면 배너 광고가 영구적으로 제거되며 Simple Games를 후원할 수 있습니다.',
  removeAdsAction: '배너 광고 제거',
  adRemovalClubBenefit:
    '구매 혜택: Club House에서 매일 남은 대전 횟수가 5회 미만이면 5회로 채워집니다. 대전 횟수 추가용 보상형 광고는 제거되지 않습니다.',
  restorePurchase: '구매 복원',
  purchaseThanks: '배너 광고가 제거되었습니다. Simple Games를 후원해 주셔서 감사합니다.',

  reviewPromptTitle: 'Simple Games, 즐겁게 하고 계신가요?',
  reviewYes: '네, 재미있어요',
  reviewNo: '별로예요',
  reviewLater: '나중에',
  reviewFeedbackTitle: '아쉬운 점을 알려주세요',
  reviewFeedbackBody:
    '이메일로 의견을 보내주세요. 모든 메시지를 읽고 있습니다. 메일 앱에서 보내기를 누르기 전까지는 아무것도 전송되지 않습니다.',
  reviewFeedbackAction: '메일 쓰기',

  // The browser version's one-time pointer at the app
  webAppPromptTitle: '더 조용하게, 처음 실행할 때부터 완전히 오프라인으로.',
  webAppPromptBody: '앱은 홈 화면에서 바로 실행되고, 진행 상황은 기기에 저장됩니다.',

  // PixApps' other apps, at the end of the collection home (issue #276)
  moreFromPixAppsTitle: 'PixApps의 다른 앱',
  moreFromPixAppsBody: '같은 개발자가 만든 별도의 앱입니다. 기능과 가격은 앱마다 다릅니다.',
  pixMealTagline: '식사를 바로 기록하세요. 실수는 몇 초 만에 고칠 수 있어요.',
  pixWorkTagline: '명함을 스캔하세요. 믿을 수 있는 연락처로 남겨 두세요.',
  pixTaleTagline: '일상의 물건을 스캔하세요. 전설의 RPG 아이템으로 바꿔 보세요.',

  // The optional share on a result screen. {game} is the registry title, a
  // proper noun that is not translated; `cleared` is only used for a real win.
  shareAction: '공유',
  shareCleared: 'Simple Games에서 {game}을(를) 클리어했습니다.',
  sharePlayed: 'Simple Games에서 {game}을(를) 플레이했습니다.',
  shareInvite: 'Simple Games 앱을 다운로드하세요.',
  shareChallenge: '직접 도전해 보세요. Simple Games 앱에서 즐길 수 있어요.',
  shareInviteBrowser: '브라우저에서 바로 즐길 수 있습니다.',
  shareChallengeBrowser: '직접 도전해 보세요. 브라우저에서 바로 즐길 수 있어요.',
  shareCardAction: '도전해 보세요',
  shareCardBoard: '이번 게임판',
  shareCardPreview: '게임 미리보기',
  shareCardCleared: '클리어!',
  shareCopied: '링크를 복사했습니다',

  // ---- Arcade (Brick Breaker / Sky Fighter) ----
  livesLeft: '라이프: {n}',
  levelsCleared: '클리어한 레벨',
  // ---- Club House: the Core's only words for it (docs/architecture/club.md §2, §11) ----
  advancedTitle: '고급',
  nearbyEntryBody: '가까운 사람들과 게임하고 대화해요.',
  localDataResetFailed: '기기 데이터를 삭제할 수 없습니다. 다시 시도하세요.',
  clubEntry: 'Club House',
  clubJoinNew: '새 Club House에 참여',
  playTogetherTitle: '함께 플레이',
  playTogetherBody: '모두와 점수를 공유해 보세요.',
  clubResultSent: '{club}에 보냈습니다',
  clubResultPending: 'Club을 열 때 보냅니다',
  clubResultNotSent: '{club}에 보내지 못했습니다',
  clubResultSentMany: '{count}개 Club에 보냈습니다',
  clubResultPartial: '{count}개 중 {sent}개 Club에 보냈습니다. 나머지는 열 때 보냅니다',
};
