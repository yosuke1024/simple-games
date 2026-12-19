/**
 * The strings where a mistranslation stops being "hard to read" and becomes
 * "a promise we cannot keep" (docs/I18N_POLICY.md, 「約束の反故になる文言」).
 *
 * These are the keys the release gate covers: before shipping, every `machine`
 * locale must have each of them back-translated by someone who was not shown
 * the source, and the author must have read that back-translation. The record
 * lives in `gateRecord.json` and `gate.test.ts` enforces it.
 *
 * Typed as `MessageKey`, so renaming a key in any catalog — the shell's or a
 * game's (issue #38 moved game-owned strings into the game chunks) — without
 * revisiting this list is a compile error rather than a key that quietly
 * stops being checked.
 *
 * The list is deliberately short. Every addition is another 12 short strings to
 * read per release, and a gate nobody can complete is the failure mode this
 * whole document was written to escape. Add a key when a wrong translation of
 * it would cost a player money, data, or a promise — not when it would merely
 * read badly.
 */
import type { MessageKey } from './index';

export const HIGH_RISK_KEYS: readonly MessageKey[] = [
  // 課金(広告削除)— 「一度だけの購入」がサブスクに読めないこと。12 か月パスは下の節
  'removeAdsTitle',
  'adRemovalConfirm',
  'adRemovalBuy',
  'adRemovalOwned',
  'adRemovalUnavailable',
  'adRemovalRestoreFailed',
  'adSupportBody',
  'adRemovalClubBenefit',
  'adRemovalRewardedExclusion',
  'removeAdsAction',
  'restorePurchase',
  'purchaseThanks',

  // 削除 — 「元に戻せない」が弱まっていないこと
  'resetData',
  'resetConfirmTitle',
  'resetConfirmBody',
  'delete',

  // プライバシーの本文はもうここに無い(2026-08-02)。`privacy1`〜`privacy5` と
  // `privacyWebAds` は 14 言語ぶんのカタログごと廃止し、設定画面は
  // pixapps.ai の公開ページへリンクするだけになった。訳を 12 言語ぶん抱えて
  // 門に積む代わりに、1 枚のページを 1 回直す形にしたということ
  // (packages/brand の PRIVACY_URL に理由、docs/I18N_POLICY.md に経緯)。
  // これで門の未承認は 240 → 168 件になった。

  // 破壊的操作の確認 — 誤訳がそのままデータ損失になる
  'confirmNewGameBody',
  // Club の持ち主が人を外して結果も消す — 「全部消える・元に戻せない」が弱まっていないこと
  'clubRemoveEraseBody',
  'minesConfirmSwitchBody',
  // Restore は「この端末のデータを置き換える」操作(issue #160)。誤訳で
  // 「取り込む」「統合する」に読めた時点で、実際に起きるのは全置換なので
  // 取り返しがつかない。日付プレースホルダ `{date}` の欠落も同じ重さで見る。
  'backupRestoreConfirmTitle',
  'backupRestoreConfirmBody',

  // バックアップが何であって何でないか — アップロードしない / 暗号化されて
  // いない / 課金は入っていない。どれも弱めても盛っても約束の反故になる
  // (docs/OFFLINE_POLICY.md, docs/ADS_POLICY.md)。
  'backupPrivacyNote',
  'backupPurchaseNote',

  // 無料・オフライン・paywall 不在の保証
  'tagline',
  'step3Body',
  'sudokuStep3Body',

  // アプリへの送客(Web 版のみ) — アプリの利点を盛らず、Web 版に機能制限が
  // あるようにも読ませないこと。「最初から完全オフライン」はアプリの約束
  // そのもので、弱めても盛っても約束の反故になる(docs/WEB_VERSION.md
  // 「アプリへの送客」/「オフラインの扱い」)。
  'webAppPromptTitle',
  'webAppPromptBody',

  // PixApps のほかのアプリ(コレクションホームの末尾、issue #276、2026-10-29 にオーナー判断で
  // 門に入れた)— 宣伝の文言はアプリ送客カードと同じく両方向に壊れる。本文の「別のアプリで、
  // 料金や機能はアプリごとに違う」を落とした訳は、Simple Games の約束(自動更新なし・
  // アカウントなし)がそのアプリにもあると読ませる。各アプリの 1 行はそのアプリのページの文言で、
  // 盛った訳は無い機能を宣伝する(docs/BRAND.md「未実装の機能を公開文面に書かない」)。
  // 見出しを「ゲーム」と読ませる訳は、Simple Games の収録ゲームでないものをゲームの一覧に並べる。
  // 2026-11-25 にオーナー判断で PixTale を足した(`pixTaleTagline`)。
  'moreFromPixAppsTitle',
  'moreFromPixAppsBody',
  'pixMealTagline',
  'pixWorkTagline',
  'pixTaleTagline',

  // Club House(docs/architecture/club.md §8-5, §11) — 切断は端末だけの操作で、
  // サーバは動き続け課金も続く。「止まる」と読める誤訳は費用の約束の反故になる。
  // 費用を止める手順の 1 文(HostingNote)は自分で建てた Club の Owner にだけ出す。
  // 最後の Owner の 1 文は、Club を引き取れなくなる可能性を伝える文。
  'clubDisconnectBody',
  'clubDisconnectHostingNote',
  'clubDisconnectLastOwner',

  // Public Club House — 参加の前に「ニックネームと結果が公開される」と言う
  // (docs/PRODUCT_PRINCIPLES.md「公開されることを、参加の前に言う」)。弱めた訳は
  // 公開の約束の反故になる。
  'clubPublicDisclosure',

  // Club の結果の自動送信への同意 — 参加するどの経路(Public・リンク貼り付け・
  // 招待 URL)でも、参加の前に「遊び終えた結果が自動で送られる」と言う
  // (docs/PRODUCT_PRINCIPLES.md「Club House」, docs/architecture/club.md §2-2)。
  // 「自動で」「参加している間」を落とした訳は同意の約束の反故になる。
  'clubAutoSendDisclosure',
  // 同じ開示を、自動送信より前に参加した接続の持ち主が Club の画面で受け入れるボタン
  // (docs/architecture/club.md §4-1)。押すことが同意のすべてなので、「結果を自動で送る」
  // を弱めた訳(「送ることができる」「送る準備」など)は、押していない送信を許してしまう。
  'clubAutoSendAccept',

  // Club の結果の自動送信 — 開示が先、送信が後(docs/architecture/club.md §2-2, §11)。
  // 「終わると結果が送られる」を落とした訳は同意の約束の反故になる。
  'clubDailyDisclosure',

  // 自分の記録を 1 件ずつ消す(docs/architecture/club.md §9, §14 判断 42) — ランキングの自分の行は
  // 「この結果だけが消え、ほかの結果は残る」(2026-10-10、club.md §11・判断 45・51。結果ごとに 1 行になり、
  // 1 人 1 行の文言 `clubDeleteRanking*` を置き換えた)、デイリーの自分の結果は「その挑戦にはもう
  // 結果を送れない」、どちらも元に戻せない。どれかを落とした訳は、消えるものと戻らないものを誤らせる
  // (「ほかの結果は残る」を落とした訳は、全部消えると思わせる)。
  'clubDeleteEntryTitle',
  'clubDeleteEntryBody',
  'clubDeleteResultTitle',
  'clubDeleteResultBody',
  'clubDeleteConfirm',
  // Managed Clubs: discovery, automatic sending and member-only album publication.
  // Approval provenance remains unapproved until the release gate is completed.
  'clubVisibilityHelp',
  'clubManagedJoinDisclosure',
  'clubAlbumDisclosure',
  'clubDeleteAlbumBody',
  // Free Trial, a conditional owner benefit, its counting rule, and a key absent from backups.
  // These promises need independent back-translation and author approval before release.
  'clubTrialHelp',
  'clubOpenJoinNotice',
  'clubOwnerAdRemovalHelp',
  'clubOwnerMemberCountHelp',
  // 2026-10-24: the backup now carries the Club House keys — the file must be kept
  // private — and the approval box is said the other way round (ticked = no approval).
  'backupClubNote',
  'clubAutoApprove',
  // Club online play: shared refill rules, an optional rewarded action, and disclosures.
  'clubOnlineDaily',
  'clubOnlineAdd',
  'clubOnlineAdSupport',
  'clubOnlineAdPending',
  'clubOnlineNoCredits',
  'clubOnlineDisclosure',
  'clubOnlineRankHelp',
  'clubOnlineJoinDisclosure',
  'clubOnlineShareRecords',
  // Issuing a support code is not deletion; scope, expiry and finality must stay explicit.
  'clubOnlineDeletionTitle',
  'clubOnlineDeletionHelp',
  'clubOnlineDeletionCreate',
  'clubOnlineDeletionExpiry',
  // 12-month pass (managed-clubs.md chapter 9): never readable as auto-renewing; 12 months and one
  // purchase stay exact; what stops and what stays after the end date are not swapped; a new key
  // stops the keys on other devices and in earlier backups, and the same store account can take the
  // owner space over; no refund conditions; no urgency. Unapproved until the release gate approves them.
  'clubTrialStart',
  'clubPassEntry',
  'clubPassCapacity',
  'clubPassExtend',
  'clubPassRemaining',
  'clubPassEstimate',
  'clubPassLater',
  'clubPassMissingPrice',
  'clubOwnerExpires',
  'clubOwnerLimit',
  'clubSubscriptionExpired',
  'clubGraceStack',
  'clubLateWeek',
  'clubWeekTitle',
  'clubWeekOnce',
  'clubWeekAdds',
  'clubWeekGrace',
  'clubShortTitle',
  'clubShortOnce',
  'clubShortAdds',
  'clubGraceInfo',
  'clubGraceUntil',
  'clubPassTitle',
  'clubPassAdds',
  'clubPassBuy',
  'clubPassWhat',
  'clubPassOnce',
  'clubPassMembers',
  'clubPassAfter',
  'clubPassTermsNote',
  'clubPassEndsSoon',
  'clubPassEnded',
  'clubPassRestoreNote',
  'clubPassRestoreConfirm',
  'clubPassRestoreReplace',
  'clubPassNotFound',
  'clubPassRevoked',
  'clubPassRecoverLimited',
  'clubPassProofStale',
  'clubPassRecoverUnavailable',
  'clubPassElsewhere',
  'clubPassElsewhereCheckNote',
  'clubPassElsewhereBuyNote',
  'clubPassPendingStore',
  'clubPassSaved',
  'clubPassNotApplied',
  'clubPassStoreUnavailable',
  'clubPassSalesEnded',
  'clubPassWebNote',
  'clubMatchPaused',
  'clubPassCheck',
  'clubPassRestoreAction',
  'clubPassBuyHere',
];
