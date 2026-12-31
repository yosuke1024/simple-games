import type { Messages } from './en';

export const vi: Messages = {
  findNearbyOpponents: 'Tìm đối thủ ở gần',
  findNearbyOpponentsNote: 'Bluetooth hoặc cùng Wi-Fi · tìm qua các trò chơi',

  clubPlayShortcut: 'Thi đấu',
  clubOverview: 'Trang chủ Club House',

  onlinePlayEntry: 'Chơi trực tuyến trong câu lạc bộ',
  onlinePlayNote: 'Chơi với thành viên Club House của bạn.',
  onlineWaitingReturn: 'Trở lại phòng chơi',
  onlineArrivalReturn: 'Một người chơi đã tham gia. Hãy trở lại khi sẵn sàng.',
  playTogether: 'Chơi với người ở gần',
  returnToTogether: 'Trở lại chơi cùng nhau',
  playTogetherNote: 'Kết nối với người ở gần để thi đấu.',
  playTogetherAppOnlyNote: 'Chỉ có trong ứng dụng.',
  tagline: 'Chơi được ngoại tuyến. Không tài khoản. Không khóa trả phí.',

  resume: 'Chơi tiếp',
  dailyChallenge: 'Thử thách hằng ngày',
  dailyDoneBadge: 'Đã xong hôm nay',
  howToPlay: 'Cách chơi',
  statistics: 'Thống kê',
  settings: 'Cài đặt',

  modeLevel: 'Cấp {n}',
  levelSelect: 'Chọn cấp',
  levelLocked: 'Cấp {n}, đã khóa',
  nextLevel: 'Cấp tiếp theo',
  levelsTitle: 'Các cấp',
  reachedLevel: 'Cấp đã đạt',

  score: 'Điểm',
  modeDaily: 'Hằng ngày',
  freePlay: 'Chơi tự do',
  freePlayNote: 'Một bàn mới, bất cứ lúc nào bạn muốn.',
  difficulty: 'Độ khó',
  undo: 'Hoàn tác',
  hint: 'Gợi ý',
  timeLabel: 'Thời gian',
  movesLabel: 'Nước đi',

  tryAgain: 'Chơi lại bảng này',
  newGame: 'Ván mới',
  backHome: 'Trang chính',

  restartTitle: 'Bắt đầu lại?',
  confirmNewGameTitle: 'Bắt đầu ván mới?',
  confirmNewGameBody: 'Ván đang chơi sẽ mất.',
  cancel: 'Hủy',
  confirm: 'Bắt đầu',

  startPlaying: 'Bắt đầu chơi',
  next: 'Tiếp',
  back: 'Quay lại',
  close: 'Đóng',

  language: 'Ngôn ngữ',
  languageSystem: 'Hệ thống',
  theme: 'Giao diện',
  themeSystem: 'Hệ thống',
  themeLight: 'Sáng',
  themeDark: 'Tối',
  sound: 'Âm thanh',
  vibration: 'Rung',
  reducedMotion: 'Giảm chuyển động',
  privacyPolicy: 'Chính sách bảo mật',
  termsOfUse: 'Điều khoản sử dụng',
  adPrivacyOptions: 'Tùy chọn quyền riêng tư quảng cáo',
  // Backup & Restore (issue #160). One file the player moves themselves —
  // Simple Games has no account, no cloud save, and nothing that uploads it.
  settingsByGame: 'Cài đặt từng trò chơi',
  settingsSaveFailed: 'Không thể xác nhận thay đổi đã được lưu.',
  settingsSectionLoadFailed: 'Không tải được các cài đặt này.',
  operationPending: 'Đang xử lý…',
  localDataResetDone: 'Đã xóa dữ liệu trên thiết bị.',
  backupReadFailed: 'Không thể kiểm tra bản sao lưu này. Vui lòng thử lại.',
  backupRestoreUnverified: 'Không thể xác minh dữ liệu trên thiết bị này. Hãy giữ lại bản sao lưu.',
  backupTitle: 'Sao lưu & Khôi phục',
  backupBody: 'Chuyển tiến trình của bạn sang máy khác, hoặc giữ một bản sao.',
  backupPrivacyNote:
    'Bản sao lưu là một tệp không mã hóa nằm trên máy bạn. Simple Games không bao giờ tải nó lên, và chỉ bạn quyết định cất nó ở đâu.',
  backupPurchaseNote:
    'Giao dịch mua gỡ quảng cáo không nằm trong bản sao lưu. Hãy khôi phục nó từ cửa hàng ứng dụng.',
  backupClubNote:
    'Bao gồm cả khóa chủ sở hữu Club House và các Club bạn đã tham gia. Đừng đưa tệp này cho người khác.',
  backupExport: 'Xuất bản sao lưu',
  backupRestore: 'Khôi phục từ bản sao lưu',
  backupExportFailed: 'Không thể tạo tệp sao lưu.',
  backupRestoreConfirmTitle: 'Thay dữ liệu trên máy này?',
  backupRestoreConfirmBody:
    'Mọi thứ đã lưu ở đây — ván đang dở, thống kê và cài đặt — sẽ được thay bằng bản sao lưu ngày {date}. Không thể hoàn tác.',
  backupRestoreDone: 'Đã khôi phục dữ liệu của bạn.',
  backupRestoreFailed:
    'Không thể hoàn tất việc khôi phục. Dữ liệu hiện có của bạn vẫn được giữ nguyên.',
  backupFileUnreadable: 'Tệp đó không phải là bản sao lưu của Simple Games.',
  backupFileDamaged: 'Tệp sao lưu này bị hỏng. Không có gì bị thay đổi.',
  backupFileNewer:
    'Bản sao lưu này được tạo bởi phiên bản Simple Games mới hơn. Hãy cập nhật ứng dụng rồi thử lại.',
  resetData: 'Xóa dữ liệu trên máy',
  resetConfirmTitle: 'Xóa toàn bộ dữ liệu trên máy?',
  resetConfirmBody:
    'Thao tác này xóa ván chơi, thống kê và cài đặt khỏi thiết bị này. Không thể hoàn tác.',
  delete: 'Xóa',
  version: 'Phiên bản',

  played: 'Ván đã chơi',
  cleared: 'Ván đã dọn sạch',
  totalTime: 'Tổng thời gian chơi',
  bestTime: 'Dọn nhanh nhất',

  // Collection shell
  gamesHeading: 'Trò chơi',
  recentHeading: 'Chơi gần đây',
  favoritesHeading: 'Yêu thích',
  addToFavorites: 'Thêm vào yêu thích',
  removeFromFavorites: 'Bỏ khỏi yêu thích',
  addToHomeScreen: 'Thêm vào màn hình chính',
  searchGames: 'Tìm trò chơi',
  clearSearch: 'Xóa nội dung tìm kiếm',
  searchNoResults: 'Không có trò chơi nào khớp.',
  expandAllCategories: 'Mở rộng tất cả',
  openCategory: 'Mở danh mục',
  backToTop: 'Về đầu trang',
  collapseAllCategories: 'Thu gọn tất cả',
  categoryNewGames: 'Mới',
  categoryLogic: 'Logic',
  categoryCards: 'Bài',
  categoryPuzzle: 'Giải đố',
  categoryBoard: 'Cờ',
  categoryArcade: 'Arcade',
  categoryDrills: 'Luyện tập',
  backToGames: 'Tất cả trò chơi',
  gameLoading: 'Đang tải…',
  gameLoadFailed: 'Không thể tải trò chơi.',
  gameLoadRetry: 'Thử lại',
  learnMore: 'Tìm hiểu thêm',

  // About & open source
  externalLinksNeedInternet: 'Cần Internet để mở liên kết',
  aboutTitle: 'Giới thiệu',
  viewSource: 'Xem mã nguồn',
  reportBug: 'Báo lỗi',
  suggestGame: 'Đề xuất trò chơi',
  viewLicenses: 'Xem giấy phép',

  // Ads & support
  removeAdsTitle: 'Quyền lợi khi mua',
  adRemovalConfirm: 'Trả một lần {price} để xóa vĩnh viễn quảng cáo biểu ngữ.',
  adRemovalBuy: 'Mua với giá {price}',
  adRemovalOwned:
    'Tài khoản cửa hàng này đã mua tính năng xóa quảng cáo biểu ngữ. Hãy khôi phục giao dịch để ẩn biểu ngữ.',
  adRemovalUnavailable: 'Không thể kiểm tra thông tin mua hàng từ cửa hàng.',
  adRemovalRestoreFailed:
    'Không thể khôi phục giao dịch trước đây. Hãy kiểm tra tài khoản cửa hàng.',
  adSupportBody: 'Xóa vĩnh viễn quảng cáo banner.',
  removeAdsAction: 'Ủng hộ SimpleGames',
  adRemovalClubBenefit: 'Số trận có thể chơi mỗi ngày trong Club House tăng từ 3 lên 5.',
  adRemovalRewardedExclusion: 'Quảng cáo có thưởng để thêm lượt đấu không được xóa.',
  restorePurchase: 'Khôi phục giao dịch',
  purchaseThanks: 'Banner quảng cáo đã được gỡ. Cảm ơn bạn đã ủng hộ Simple Games.',

  reviewPromptTitle: 'Bạn có thích Simple Games không?',
  reviewYes: 'Có, tôi thích',
  reviewNo: 'Không hẳn',
  reviewLater: 'Để sau',
  reviewFeedbackTitle: 'Điều gì có thể tốt hơn?',
  reviewFeedbackBody:
    'Hãy cho tôi biết qua email — tôi đọc mọi tin nhắn. Sẽ không có gì được gửi cho đến khi bạn nhấn gửi trong ứng dụng thư.',
  reviewFeedbackAction: 'Viết email',

  // The browser version's one-time pointer at the app
  webAppPromptTitle: 'Chơi yên tĩnh hơn, hoàn toàn ngoại tuyến ngay từ lần mở đầu tiên.',
  webAppPromptBody: 'Ứng dụng mở ngay từ màn hình chính và lưu tiến độ của bạn trên thiết bị.',

  // PixApps' other apps, at the end of the collection home (issue #276)
  moreFromPixAppsTitle: 'Ứng dụng khác của PixApps',
  moreFromPixAppsBody:
    'Các ứng dụng riêng biệt của cùng nhà phát triển. Tính năng và giá khác nhau tùy ứng dụng.',
  pixMealTagline: 'Ghi lại bữa ăn ngay lập tức. Sửa lỗi chỉ trong vài giây.',
  pixWorkTagline: 'Quét danh thiếp. Lưu liên hệ đáng tin cậy.',
  pixTaleTagline: 'Quét đồ vật thường ngày. Biến chúng thành vật phẩm RPG huyền thoại.',

  // The optional share on a result screen. {game} is the registry title, a
  // proper noun that is not translated; `cleared` is only used for a real win.
  shareAction: 'Chia sẻ',
  shareCleared: 'Tôi đã hoàn thành {game} trên Simple Games.',
  sharePlayed: 'Tôi đã chơi {game} trên Simple Games.',
  shareInvite: 'Tải ứng dụng Simple Games.',
  shareChallenge: 'Đến lượt bạn. Chơi trong ứng dụng Simple Games.',
  shareInviteBrowser: 'Bạn có thể chơi ngay trong trình duyệt.',
  shareChallengeBrowser: 'Đến lượt bạn. Chơi thử ngay trong trình duyệt.',
  shareCardAction: 'Đến lượt bạn',
  shareCardBoard: 'Bàn chơi của ván này',
  shareCardPreview: 'Hình minh họa trò chơi',
  shareCardCleared: 'Hoàn thành!',
  shareCopied: 'Đã sao chép liên kết',

  // ---- Arcade (Brick Breaker / Sky Fighter) ----
  livesLeft: 'Mạng: {n}',
  levelsCleared: 'Màn đã qua',
  // ---- Club House: the Core's only words for it (docs/architecture/club.md §2, §11) ----
  advancedTitle: 'Nâng cao',
  nearbyEntryBody: 'Chơi và trò chuyện với người ở gần.',
  localDataResetFailed: 'Không thể xóa dữ liệu trên máy. Vui lòng thử lại.',
  clubEntry: 'Club House',
  clubJoinNew: 'Tham gia Club House mới',
  playTogetherTitle: 'Chơi cùng nhau',
  playTogetherBody: 'Chia sẻ điểm số của bạn với mọi người.',
  clubResultSent: 'Đã gửi đến {club}',
  clubResultPending: 'Sẽ gửi khi bạn mở Club',
  clubResultNotSent: 'Không thể gửi đến {club}',
  clubResultSentMany: 'Đã gửi đến {count} Club',
  clubResultPartial: 'Đã gửi đến {sent} trong số {count} Club. Phần còn lại sẽ gửi khi bạn mở',
};
