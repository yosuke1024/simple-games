import type { Messages } from './en';

export const id: Messages = {
  findNearbyOpponents: 'Cari lawan di sekitar',
  findNearbyOpponentsNote: 'Bluetooth atau Wi-Fi yang sama · lintas game',

  clubPlayShortcut: 'Main',
  clubOverview: 'Beranda Club House',

  onlinePlayEntry: 'Main online di klub',
  onlinePlayNote: 'Main bersama anggota Club House Anda.',
  onlineWaitingReturn: 'Kembali ke ruang permainan',
  onlineArrivalReturn: 'Seorang pemain bergabung. Kembali saat siap.',
  playTogether: 'Main dengan orang di sekitar',
  returnToTogether: 'Kembali bermain bersama',
  playTogetherNote: 'Terhubung dengan orang di dekat Anda untuk bertanding.',
  playTogetherAppOnlyNote: 'Hanya tersedia di aplikasi.',
  tagline: 'Bisa offline. Tanpa akun. Tanpa paywall.',

  resume: 'Lanjutkan',
  dailyChallenge: 'Tantangan Harian',
  dailyDoneBadge: 'Selesai hari ini',
  howToPlay: 'Cara Bermain',
  statistics: 'Statistik',
  settings: 'Pengaturan',

  modeLevel: 'Level {n}',
  levelSelect: 'Pilih Level',
  levelLocked: 'Level {n}, terkunci',
  nextLevel: 'Level Berikutnya',
  levelsTitle: 'Level',
  reachedLevel: 'Level tercapai',

  score: 'Skor',
  modeDaily: 'Harian',
  freePlay: 'Main Bebas',
  freePlayNote: 'Papan baru, kapan pun Anda mau.',
  difficulty: 'Tingkat kesulitan',
  undo: 'Urungkan',
  hint: 'Petunjuk',
  timeLabel: 'Waktu',
  movesLabel: 'Langkah',

  tryAgain: 'Ulangi papan yang sama',
  newGame: 'Permainan Baru',
  backHome: 'Beranda',

  restartTitle: 'Mulai ulang?',
  confirmNewGameTitle: 'Mulai permainan baru?',
  confirmNewGameBody: 'Permainan yang sedang berjalan akan hilang.',
  cancel: 'Batal',
  confirm: 'Mulai',

  startPlaying: 'Mulai Bermain',
  next: 'Lanjut',
  back: 'Kembali',
  close: 'Tutup',

  language: 'Bahasa',
  languageSystem: 'Ikuti perangkat',
  theme: 'Tema',
  themeSystem: 'Sistem',
  themeLight: 'Terang',
  themeDark: 'Gelap',
  sound: 'Suara',
  vibration: 'Getaran',
  reducedMotion: 'Kurangi animasi',
  privacyPolicy: 'Kebijakan Privasi',
  termsOfUse: 'Ketentuan Penggunaan',
  adPrivacyOptions: 'Opsi Privasi Iklan',
  // Backup & Restore (issue #160). One file the player moves themselves —
  // Simple Games has no account, no cloud save, and nothing that uploads it.
  settingsByGame: 'Pengaturan tiap game',
  settingsSaveFailed: 'Penyimpanan perubahan ini tidak dapat dipastikan.',
  settingsSectionLoadFailed: 'Pengaturan ini tidak dapat dimuat.',
  operationPending: 'Sedang memproses…',
  localDataResetDone: 'Data lokal dihapus.',
  backupReadFailed: 'Cadangan ini tidak dapat diperiksa. Coba lagi.',
  backupRestoreUnverified: 'Data di perangkat ini tidak dapat diverifikasi. Simpan cadangan Anda.',
  backupTitle: 'Cadangkan & Pulihkan',
  backupBody: 'Pindahkan progresmu ke perangkat lain, atau simpan salinannya.',
  backupPrivacyNote:
    'Cadangan adalah berkas tanpa enkripsi di perangkatmu. Simple Games tidak pernah mengunggahnya, dan hanya kamu yang menentukan ke mana berkas itu pergi.',
  backupPurchaseNote:
    'Pembelian penghapusan iklan tidak termasuk dalam cadangan. Pulihkan lewat toko aplikasi.',
  backupClubNote:
    'Juga berisi kunci pemilik Club House dan keanggotaan Club yang Anda ikuti. Jangan berikan file ini kepada orang lain.',
  backupExport: 'Ekspor Cadangan',
  backupRestore: 'Pulihkan Cadangan',
  backupExportFailed: 'Berkas cadangan tidak dapat dibuat.',
  backupRestoreConfirmTitle: 'Ganti data di perangkat ini?',
  backupRestoreConfirmBody:
    'Semua yang tersimpan di sini — permainan yang belum selesai, statistik, dan pengaturan — diganti dengan cadangan dari {date}. Tindakan ini tidak dapat dibatalkan.',
  backupRestoreDone: 'Datamu telah dipulihkan.',
  backupRestoreFailed: 'Pemulihan tidak dapat diselesaikan. Data yang ada tetap tersimpan.',
  backupFileUnreadable: 'Berkas itu bukan cadangan Simple Games.',
  backupFileDamaged: 'Berkas cadangan ini rusak. Tidak ada yang diubah.',
  backupFileNewer:
    'Cadangan ini dibuat oleh versi Simple Games yang lebih baru. Perbarui aplikasinya, lalu coba lagi.',
  resetData: 'Hapus Data Lokal',
  resetConfirmTitle: 'Hapus semua data lokal?',
  resetConfirmBody:
    'Permainan, statistik, dan pengaturan di perangkat ini akan dihapus. Tidak dapat diurungkan.',
  delete: 'Hapus',
  version: 'Versi',

  played: 'Permainan dimainkan',
  cleared: 'Berhasil dibersihkan',
  totalTime: 'Total waktu bermain',
  bestTime: 'Selesai tercepat',

  // Collection shell
  gamesHeading: 'Game',
  recentHeading: 'Baru dimainkan',
  favoritesHeading: 'Favorit',
  addToFavorites: 'Tambahkan ke Favorit',
  removeFromFavorites: 'Keluarkan dari Favorit',
  addToHomeScreen: 'Tambahkan ke Layar Utama',
  searchGames: 'Cari game',
  clearSearch: 'Hapus pencarian',
  searchNoResults: 'Tidak ada game yang cocok.',
  searchTags: 'Filter menurut tag',
  searchTagsReset: 'Hapus tag',
  searchTagsAll: 'Cocok dengan semua tag yang dipilih',
  searchTagQuick: 'Sekitar 1 menit',
  searchTagQuickNote: 'Perkiraan waktu untuk satu ronde singkat atau teka-teki pemula.',
  searchTagThinking: 'Pikirkan baik-baik',
  searchTagOneHand: 'Satu tangan',
  searchTagTwo: '2 pemain',
  searchTagTwoApp: '2 pemain (khusus aplikasi)',
  searchTagTwoNote:
    'Setiap pemain perlu perangkat sendiri dengan aplikasi terpasang. CPU bisa mengisi kursi kosong.',
  searchTagIntuitive: 'Tanpa menghafal aturan',
  expandAllCategories: 'Buka semua',
  openCategory: 'Buka kategori',
  backToTop: 'Kembali ke atas',
  collapseAllCategories: 'Tutup semua',
  categoryNewGames: 'Baru',
  categoryLogic: 'Logika',
  categoryCards: 'Kartu',
  categoryPuzzle: 'Puzzle',
  categoryBoard: 'Permainan papan',
  categoryArcade: 'Arkade',
  categoryDrills: 'Latihan',
  backToGames: 'Semua game',
  gameLoading: 'Memuat…',
  gameLoadFailed: 'Game tidak dapat dimuat.',
  gameLoadRetry: 'Coba lagi',
  learnMore: 'Pelajari Lebih Lanjut',

  // About & open source
  externalLinksNeedInternet: 'Tautan perlu internet',
  aboutTitle: 'Tentang aplikasi',
  viewSource: 'Lihat Kode Sumber',
  reportBug: 'Laporkan Masalah',
  suggestGame: 'Usulkan Game',
  viewLicenses: 'Lihat Lisensi',

  // Ads & support
  removeAdsTitle: 'Manfaat pembelian',
  adRemovalConfirm: 'Hapus iklan banner secara permanen dengan sekali bayar sebesar {price}.',
  adRemovalBuy: 'Beli seharga {price}',
  adRemovalOwned:
    'Akun toko ini sudah membeli penghapusan iklan banner. Pulihkan pembelian untuk menyembunyikan banner.',
  adRemovalUnavailable: 'Informasi pembelian di toko tidak dapat diperiksa.',
  adRemovalRestoreFailed: 'Pembelian sebelumnya tidak dapat dipulihkan. Periksa akun toko Anda.',
  adSupportBody: 'Menghapus iklan banner secara permanen.',
  removeAdsAction: 'Dukung SimpleGames',
  adRemovalClubBenefit: 'Jumlah pertandingan harian di Club House bertambah dari 3 menjadi 5.',
  adRemovalRewardedExclusion: 'Iklan berhadiah untuk menambah pertandingan tidak dihapus.',
  restorePurchase: 'Pulihkan Pembelian',
  purchaseThanks: 'Banner iklan sudah dihapus. Terima kasih telah mendukung Simple Games.',

  reviewPromptTitle: 'Menikmati Simple Games?',
  reviewYes: 'Ya, saya menikmatinya',
  reviewNo: 'Kurang',
  reviewLater: 'Nanti saja',
  reviewFeedbackTitle: 'Apa yang bisa lebih baik?',
  reviewFeedbackBody:
    'Beri tahu saya lewat email — saya membaca setiap pesan. Tidak ada yang terkirim sampai kamu menekan kirim di aplikasi email.',
  reviewFeedbackAction: 'Tulis email',

  // The browser version's one-time pointer at the app
  webAppPromptTitle: 'Main lebih tenang, offline sepenuhnya sejak pertama dibuka.',
  webAppPromptBody:
    'Aplikasi bisa dibuka langsung dari layar beranda dan menyimpan progres kamu di perangkat.',

  // PixApps' other apps, at the end of the collection home (issue #276)
  moreFromPixAppsTitle: 'Aplikasi lain dari PixApps',
  moreFromPixAppsBody:
    'Aplikasi terpisah dari pengembang yang sama. Fitur dan harga berbeda di setiap aplikasi.',
  pixMealTagline: 'Catat makanan seketika. Perbaiki kesalahan dalam hitungan detik.',
  pixWorkTagline: 'Pindai kartu nama. Simpan kontak yang bisa diandalkan.',
  pixTaleTagline: 'Pindai benda sehari-hari. Ubah menjadi item RPG legendaris.',

  // The optional share on a result screen. {game} is the registry title, a
  // proper noun that is not translated; `cleared` is only used for a real win.
  shareAction: 'Bagikan',
  shareCleared: 'Saya menyelesaikan {game} di Simple Games.',
  sharePlayed: 'Saya bermain {game} di Simple Games.',
  shareInvite: 'Unduh aplikasi Simple Games.',
  shareChallenge: 'Sekarang giliranmu. Main di aplikasi Simple Games.',
  shareInviteBrowser: 'Bisa langsung dimainkan di browser.',
  shareChallengeBrowser: 'Sekarang giliranmu. Coba main di browser.',
  shareCardAction: 'Giliranmu',
  shareCardBoard: 'Papan permainan ini',
  shareCardPreview: 'Pratinjau permainan',
  shareCardCleared: 'Selesai!',
  shareCopied: 'Tautan disalin',

  // ---- Arcade (Brick Breaker / Sky Fighter) ----
  livesLeft: 'Nyawa: {n}',
  levelsCleared: 'Level selesai',
  // ---- Club House: the Core's only words for it (docs/architecture/club.md §2, §11) ----
  advancedTitle: 'Lanjutan',
  nearbyEntryBody: 'Bermain dan mengobrol dengan orang di sekitar.',
  localDataResetFailed: 'Data lokal tidak dapat dihapus. Coba lagi.',
  clubEntry: 'Club House',
  clubJoinNew: 'Gabung ke Club House baru',
  playTogetherTitle: 'Main bersama',
  playTogetherBody: 'Bagikan skormu dengan semua orang.',
  clubResultSent: 'Terkirim ke {club}',
  clubResultPending: 'Akan dikirim saat Anda membuka Club',
  clubResultNotSent: 'Tidak dapat mengirim ke {club}',
  clubResultSentMany: 'Terkirim ke {count} Club',
  clubResultPartial:
    'Terkirim ke {sent} dari {count} Club. Sisanya akan dikirim saat Anda membukanya',
};
