import type { Messages } from './en';

export const th: Messages = {
  findNearbyOpponents: 'ค้นหาคู่แข่งใกล้ตัว',
  findNearbyOpponentsNote: 'Bluetooth หรือ Wi-Fi เดียวกัน · ค้นหาข้ามเกม',

  clubPlayShortcut: 'แข่งขัน',
  clubOverview: 'หน้าแรก Club House',

  onlinePlayEntry: 'เล่นออนไลน์ในคลับ',
  onlinePlayNote: 'เล่นกับสมาชิก Club House ของคุณ',
  onlineWaitingReturn: 'กลับไปยังห้องเกม',
  onlineArrivalReturn: 'มีผู้เล่นเข้าร่วมแล้ว กลับมาเมื่อพร้อม',
  playTogether: 'เล่นกับคนใกล้ๆ',
  returnToTogether: 'กลับไปเล่นด้วยกัน',
  playTogetherNote: 'เชื่อมต่อกับคนที่อยู่ใกล้เพื่อแข่งขัน',
  playTogetherAppOnlyNote: 'ใช้งานได้ในแอปเท่านั้น',
  tagline: 'เล่นออฟไลน์ได้ ไม่ต้องมีบัญชี ไม่มีกำแพงเก็บเงิน',

  resume: 'เล่นต่อ',
  dailyChallenge: 'ชาเลนจ์รายวัน',
  dailyDoneBadge: 'วันนี้สำเร็จแล้ว',
  howToPlay: 'วิธีเล่น',
  statistics: 'สถิติ',
  settings: 'การตั้งค่า',

  modeLevel: 'เลเวล {n}',
  levelSelect: 'เลือกเลเวล',
  levelLocked: 'เลเวล {n} (ล็อกอยู่)',
  nextLevel: 'เลเวลถัดไป',
  levelsTitle: 'เลเวล',
  reachedLevel: 'เลเวลที่ไปถึง',

  score: 'คะแนน',
  modeDaily: 'รายวัน',
  freePlay: 'เล่นอิสระ',
  freePlayNote: 'กระดานใหม่ เมื่อไหร่ก็ได้',
  difficulty: 'ระดับความยาก',
  undo: 'ย้อนกลับ',
  hint: 'คำใบ้',
  timeLabel: 'เวลา',
  movesLabel: 'จำนวนตา',

  tryAgain: 'ลองกระดานเดิมอีกครั้ง',
  newGame: 'เกมใหม่',
  backHome: 'หน้าแรก',

  restartTitle: 'เริ่มใหม่หรือไม่?',
  confirmNewGameTitle: 'เริ่มเกมใหม่หรือไม่?',
  confirmNewGameBody: 'เกมที่ค้างอยู่จะหายไป',
  cancel: 'ยกเลิก',
  confirm: 'เริ่มเลย',

  startPlaying: 'เริ่มเล่น',
  next: 'ถัดไป',
  back: 'ย้อนกลับ',
  close: 'ปิด',

  language: 'ภาษา',
  languageSystem: 'ตามการตั้งค่าเครื่อง',
  theme: 'ธีม',
  themeSystem: 'ระบบ',
  themeLight: 'สว่าง',
  themeDark: 'มืด',
  sound: 'เสียง',
  vibration: 'การสั่น',
  reducedMotion: 'ลดแอนิเมชัน',
  privacyPolicy: 'นโยบายความเป็นส่วนตัว',
  termsOfUse: 'ข้อกำหนดการใช้งาน',
  adPrivacyOptions: 'ตัวเลือกความเป็นส่วนตัวของโฆษณา',
  // Backup & Restore (issue #160). One file the player moves themselves —
  // Simple Games has no account, no cloud save, and nothing that uploads it.
  backupTitle: 'สำรองและกู้คืนข้อมูล',
  backupBody: 'ย้ายความคืบหน้าไปยังเครื่องอื่น หรือเก็บสำเนาไว้กับตัว',
  backupPrivacyNote:
    'ไฟล์สำรองเป็นไฟล์ที่ไม่ได้เข้ารหัสในเครื่องของคุณ Simple Games ไม่อัปโหลดไฟล์นี้ และคุณเป็นผู้ตัดสินใจว่าจะเก็บไว้ที่ไหน',
  backupPurchaseNote: 'การซื้อเพื่อลบโฆษณาไม่รวมอยู่ในไฟล์สำรอง ให้กู้คืนจากสโตร์แทน',
  backupClubNote:
    'รวมคีย์เจ้าของ Club House และรายชื่อ Club ที่คุณเข้าร่วมอยู่ด้วย อย่าให้ไฟล์นี้แก่ผู้อื่น',
  backupExport: 'ส่งออกไฟล์สำรอง',
  backupRestore: 'กู้คืนจากไฟล์สำรอง',
  backupExportFailed: 'สร้างไฟล์สำรองไม่สำเร็จ',
  backupRestoreConfirmTitle: 'แทนที่ข้อมูลในเครื่องนี้ไหม',
  backupRestoreConfirmBody:
    'ทุกอย่างที่บันทึกไว้ในเครื่องนี้ — เกมที่ค้างอยู่ สถิติ และการตั้งค่า — จะถูกแทนที่ด้วยไฟล์สำรองของ {date} และกู้คืนไม่ได้',
  backupRestoreDone: 'กู้คืนข้อมูลของคุณแล้ว',
  backupRestoreFailed: 'กู้คืนไม่สำเร็จ ข้อมูลเดิมของคุณยังอยู่ครบ',
  backupFileUnreadable: 'ไฟล์นี้ไม่ใช่ไฟล์สำรองของ Simple Games',
  backupFileDamaged: 'ไฟล์สำรองนี้เสียหาย จึงไม่มีการเปลี่ยนแปลงใด ๆ',
  backupFileNewer:
    'ไฟล์สำรองนี้สร้างจาก Simple Games เวอร์ชันที่ใหม่กว่า กรุณาอัปเดตแอปแล้วลองใหม่',
  resetData: 'ลบข้อมูลในเครื่อง',
  resetConfirmTitle: 'ลบข้อมูลทั้งหมดในเครื่อง?',
  resetConfirmBody: 'เกม สถิติ และการตั้งค่าในเครื่องนี้จะถูกลบ และกู้คืนไม่ได้',
  delete: 'ลบ',
  version: 'เวอร์ชัน',

  played: 'เกมที่เล่น',
  cleared: 'เคลียร์สำเร็จ',
  totalTime: 'เวลาเล่นรวม',
  bestTime: 'เคลียร์เร็วที่สุด',

  // Collection shell
  gamesHeading: 'เกม',
  recentHeading: 'เล่นล่าสุด',
  favoritesHeading: 'รายการโปรด',
  addToFavorites: 'เพิ่มในรายการโปรด',
  removeFromFavorites: 'นำออกจากรายการโปรด',
  addToHomeScreen: 'เพิ่มไปยังหน้าจอหลัก',
  searchGames: 'ค้นหาเกม',
  searchNoResults: 'ไม่พบเกมที่ตรงกัน',
  expandAllCategories: 'ขยายทั้งหมด',
  collapseAllCategories: 'ยุบทั้งหมด',
  categoryNewGames: 'ใหม่',
  categoryLogic: 'ตรรกะ',
  categoryCards: 'ไพ่',
  categoryPuzzle: 'ปริศนา',
  categoryBoard: 'เกมกระดาน',
  categoryArcade: 'อาร์เคด',
  categoryDrills: 'ฝึกฝน',
  backToGames: 'เกมทั้งหมด',
  gameLoading: 'กำลังโหลด…',
  gameLoadFailed: 'ไม่สามารถโหลดเกมได้',
  gameLoadRetry: 'ลองอีกครั้ง',
  learnMore: 'ดูเพิ่มเติม',

  // About & open source
  aboutTitle: 'เกี่ยวกับแอป',
  viewSource: 'ดูซอร์สโค้ด',
  reportBug: 'รายงานปัญหา',
  suggestGame: 'เสนอเกมใหม่',
  viewLicenses: 'ดูสัญญาอนุญาต',

  // Ads & support
  removeAdsTitle: 'ลบโฆษณาแบนเนอร์',
  adSupportBody: 'ซื้อครั้งเดียวเพื่อลบโฆษณาแบนเนอร์อย่างถาวรและสนับสนุน Simple Games',
  removeAdsAction: 'ลบโฆษณาแบนเนอร์',
  adRemovalClubBenefit:
    'สิทธิประโยชน์จากการซื้อ: ใน Club House แต่ละวัน หากจำนวนแมตช์ที่เหลือน้อยกว่า 5 จะเติมให้เป็น 5 โฆษณาเพื่อรับแมตช์เพิ่มจะไม่ถูกลบ',
  restorePurchase: 'กู้คืนการซื้อ',
  purchaseThanks: 'ลบแบนเนอร์โฆษณาแล้ว ขอบคุณที่สนับสนุน Simple Games',

  reviewPromptTitle: 'สนุกกับ Simple Games ไหม',
  reviewYes: 'สนุกดี',
  reviewNo: 'เฉย ๆ',
  reviewLater: 'ไว้ก่อน',
  reviewFeedbackTitle: 'อยากให้ปรับปรุงอะไร',
  reviewFeedbackBody:
    'บอกผมทางอีเมลได้เลย ผมอ่านทุกข้อความ จะไม่มีการส่งอะไรจนกว่าคุณจะกดส่งในแอปอีเมล',
  reviewFeedbackAction: 'เขียนอีเมล',

  // The browser version's one-time pointer at the app
  webAppPromptTitle: 'เล่นได้เงียบกว่าเดิม ออฟไลน์เต็มรูปแบบตั้งแต่เปิดครั้งแรก',
  webAppPromptBody: 'แอปเปิดจากหน้าจอโฮมได้ทันที และเก็บความคืบหน้าของคุณไว้ในเครื่อง',

  // PixApps' other apps, at the end of the collection home (issue #276)
  moreFromPixAppsTitle: 'แอปอื่นจาก PixApps',
  moreFromPixAppsBody: 'แอปแยกต่างหากจากผู้พัฒนารายเดียวกัน ฟีเจอร์และราคาแตกต่างกันในแต่ละแอป',
  pixMealTagline: 'บันทึกมื้ออาหารได้ทันที แก้ไขข้อผิดพลาดได้ในไม่กี่วินาที',
  pixWorkTagline: 'สแกนนามบัตร เก็บเป็นรายชื่อติดต่อที่เชื่อถือได้',
  pixTaleTagline: 'สแกนสิ่งของในชีวิตประจำวัน เปลี่ยนให้เป็นไอเทม RPG ในตำนาน',

  // The optional share on a result screen. {game} is the registry title, a
  // proper noun that is not translated; `cleared` is only used for a real win.
  shareAction: 'แชร์',
  shareCleared: 'ฉันเล่น {game} จบแล้วใน Simple Games',
  sharePlayed: 'ฉันเล่น {game} ใน Simple Games',
  shareInvite: 'ดาวน์โหลดแอป Simple Games',
  shareChallenge: 'ถึงตาคุณแล้ว เล่นในแอป Simple Games ได้เลย',
  shareInviteBrowser: 'เล่นได้ทันทีในเบราว์เซอร์',
  shareChallengeBrowser: 'ถึงตาคุณแล้ว ลองเล่นในเบราว์เซอร์ได้เลย',
  shareCardAction: 'ตาคุณแล้ว',
  shareCardBoard: 'กระดานของเกมนี้',
  shareCardPreview: 'ตัวอย่างเกม',
  shareCardCleared: 'ผ่านแล้ว!',
  shareCopied: 'คัดลอกลิงก์แล้ว',

  // ---- Arcade (Brick Breaker / Sky Fighter) ----
  livesLeft: 'ชีวิต: {n}',
  levelsCleared: 'ด่านที่ผ่านแล้ว',
  // ---- Club House: the Core's only words for it (docs/architecture/club.md §2, §11) ----
  advancedTitle: 'ขั้นสูง',
  nearbyEntryBody: 'เล่นเกมและแชตกับคนใกล้ตัว',
  localDataResetFailed: 'ลบข้อมูลในเครื่องไม่ได้ โปรดลองอีกครั้ง',
  clubEntry: 'Club House',
  clubJoinNew: 'เข้าร่วม Club House ใหม่',
  playTogetherTitle: 'เล่นด้วยกัน',
  playTogetherBody: 'แชร์คะแนนของคุณกับทุกคน',
  clubResultSent: 'ส่งไปยัง {club} แล้ว',
  clubResultPending: 'จะส่งเมื่อคุณเปิด Club',
  clubResultNotSent: 'ส่งไปยัง {club} ไม่ได้',
  clubResultSentMany: 'ส่งไปยัง {count} Club แล้ว',
  clubResultPartial: 'ส่งไปยัง {sent} จาก {count} Club แล้ว ที่เหลือจะส่งเมื่อคุณเปิด',
};
