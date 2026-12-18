/**
 * The Club House pass copy (docs/architecture/managed-clubs.md chapter 9;
 * docs/I18N_POLICY.md 「誤訳が「約束の反故」になる文言」 item 1). The general catalog
 * checks live in src/i18n/i18n.test.ts; this file pins what they cannot see:
 * button labels quoted inside sentences, the shell's Terms of Use label, the
 * owner's decided English and Japanese, forgotten translations, the 24 hours
 * of the key-issuing limit, and which keys the release gate covers. The online
 * catalog's `clubMatchPaused` reaches src/i18n/i18n.test.ts only through the
 * merge in ./index.ts; the check here reads the online catalog directly, so it
 * still holds if that merge changes.
 */
import { describe, expect, it } from 'vitest';
import { catalogs as shellCatalogs, type Locale } from '@/i18n';
import { HIGH_RISK_KEYS } from '@/i18n/highRiskKeys';
import { catalogs as clubCatalogs } from './index';
import { catalogs as onlineCatalogs } from '../online/i18n';

const LOCALES = Object.keys(shellCatalogs) as Locale[];
const MACHINE_LOCALES = LOCALES.filter((locale) => locale !== 'en' && locale !== 'ja');

/**
 * The owner's decided English and Japanese (2026-12-14), character for
 * character. An edit of the decided copy has to change this table too.
 */
const DECIDED = {
  clubBasicPlan: { en: 'Basic', ja: 'Basic' },
  clubOwnerExpires: { en: 'End date: {date}', ja: '期限：{date}' },
  clubOwnerLimit: {
    en: 'Your plan’s Club limit has been reached.',
    ja: 'プランのクラブ数の上限に達しています。',
  },
  clubSubscriptionExpired: {
    en: 'Hosting access has expired. Existing records can still be viewed or deleted.',
    ja: 'ホスティングの利用期限が切れています。既存の記録は引き続き閲覧・削除できます。',
  },
  clubPassTitle: { en: '{months}-month pass', ja: '{months}か月パス' },
  clubPassAdds: {
    en: 'The {months} months are added after your current end date.',
    ja: '{months}か月は、今の期限のあとに足されます。',
  },
  clubPassBuy: { en: 'Buy for {price}', ja: '{price}で購入' },
  clubPassWhat: {
    en: 'Up to {clubs} Clubs, each for up to {members} members, including you.',
    ja: 'オーナーを含む{members}名までのクラブを{clubs}つまで持てます。',
  },
  clubPassOnce: {
    en: 'One purchase covers {months} months. There is no automatic renewal and no automatic charge.',
    ja: '1回の購入で{months}か月使えます。自動で更新・請求されることはありません。',
  },
  clubPassMembers: {
    en: 'Members do not need a pass. Their daily number of matches and their ads do not depend on a pass.',
    ja: 'メンバーにパスは要りません。メンバーの1日の対戦回数と広告は、パスの有無で変わりません。',
  },
  clubGraceStack: {
    en: 'Before expiry, purchases add time and keep the longer grace period. After expiry, the new pass sets the grace period.',
    ja: '期限内の買い足しは利用期間を足し、長い方の猶予を引き継ぎます。期限が切れたら、新しいパスの猶予に切り替わります。',
  },
  clubLateWeek: {
    en: 'If at least 7 days have passed since expiry, a 7-day pass starts when the purchase is verified.',
    ja: '期限から7日以上経過している場合、7日パスは購入確認時から始まります。',
  },
  clubWeekTitle: { en: '7-day pass', ja: '7日パス' },
  clubWeekOnce: {
    en: 'One purchase covers 7 days. No automatic renewal or recurring charges.',
    ja: '7日間使えます。自動更新・自動請求はありません。',
  },
  clubWeekAdds: {
    en: 'Adds 7 days to the current end date.',
    ja: '今の期限から7日間延長されます。',
  },
  clubWeekGrace: {
    en: 'Existing members can play and post results for 24 hours after expiry. New members and Clubs must fit the free limits. Renewals during this period start from the original end date.',
    ja: '期限後も24時間は既存メンバーが対戦・記録できます。無料枠を超える新規参加やクラブ作成はできません。猶予中の購入は元の期限から延長されます。',
  },
  clubShortTitle: { en: '30-day pass', ja: '30日パス' },
  clubShortOnce: {
    en: 'One purchase covers 30 days. No automatic renewal or recurring charges.',
    ja: '30日間使えます。自動更新・自動請求はありません。',
  },
  clubShortAdds: {
    en: 'Adds 30 days to the current end date.',
    ja: '今の期限から30日間延長されます。',
  },
  clubGraceInfo: {
    en: 'Existing members can play and post results for {days} days after expiry. New members and Clubs must fit the free limits. Renewals during this period start from the original end date.',
    ja: '期限後も{days}日間は既存メンバーが対戦・記録できます。無料枠を超える新規参加やクラブ作成はできません。猶予中の購入は元の期限から延長されます。',
  },
  clubGraceUntil: {
    en: 'Grace period until {date}. Existing members can play and post results. Renewal starts from the original end date.',
    ja: '{date}まで猶予期間です。既存メンバーは対戦・記録できます。更新は元の期限からです。',
  },
  clubPassAfter: {
    en: 'Clubs and records stay after the grace period. Your oldest Club remains free if it has at most {members} members. New matches and results pause in all other Clubs.',
    ja: '猶予期間の終了後も、クラブと記録は残ります。最も古いクラブが{members}名以下なら無料で使えます。それ以外のクラブでは新しい対戦や記録が止まります。',
  },
  clubPassTermsNote: {
    en: 'The Terms of Use explain refunds and cancelling a purchase.',
    ja: '購入の取り消しと返金の条件は、利用規約に書かれています。',
  },
  clubPassEndsSoon: {
    en: 'Your plan’s term ends on {date}.',
    ja: 'プランの期間は {date} に終わります。',
  },
  clubPassEnded: {
    en: 'Your plan’s term ended on {date}.',
    ja: 'プランの期間は {date} に終わりました。',
  },
  clubPassRestoreNote: {
    en: 'If you bought a pass, “Check earlier purchases” may bring your owner space back with the same store account.',
    ja: 'パスを購入していた場合は、同じストアアカウントで「以前の購入を確認」を押すと、オーナースペースに戻れることがあります。',
  },
  clubPassRestoreConfirm: {
    en: 'A new owner key will be issued. Keys on other devices and in earlier backup files will stop working. Anyone who can use the same store account can also take over the owner space this way.',
    ja: '新しいオーナーキーが発行されます。ほかの端末や以前のバックアップファイルのキーは使えなくなります。同じストアアカウントを使える人も、この操作でオーナースペースを引き取れます。',
  },
  clubPassRestoreReplace: {
    en: 'The owner key now on this device will be replaced.',
    ja: 'この端末に今あるオーナーキーは置き換えられます。',
  },
  clubPassNotFound: {
    en: 'Earlier purchases could not bring back an owner space here.',
    ja: 'ここでは、以前の購入からオーナースペースを戻せませんでした。',
  },
  clubPassRevoked: {
    en: 'A refunded or reversed purchase cannot bring back an owner space.',
    ja: '返金または取り消し済みの購入では、オーナースペースを戻せません。',
  },
  clubPassRecoverLimited: {
    en: 'The daily limit for issuing a new key has been reached. Try again in 24 hours.',
    ja: '新しいキーを発行できる1日の回数に達しました。24時間たってからもう一度お試しください。',
  },
  clubPassProofStale: {
    en: 'The store did not provide a recent proof of purchase. Try again later.',
    ja: 'ストアから新しい購入の証明を受け取れませんでした。時間をおいてもう一度お試しください。',
  },
  clubPassRecoverUnavailable: {
    en: 'Earlier purchases cannot bring back an owner space on this server.',
    ja: 'このサーバーでは、以前の購入からオーナースペースを戻せません。',
  },
  clubPassElsewhere: {
    en: 'An earlier pass purchase was already applied to a different owner space.',
    ja: '以前のパスの購入が、すでに別のオーナースペースに反映されています。',
  },
  clubPassElsewhereCheckNote: {
    en: '“Check earlier purchases” may return you to that owner space.',
    ja: '「以前の購入を確認」で、そのオーナースペースに戻れることがあります。',
  },
  clubPassElsewhereBuyNote: {
    en: 'You can also buy a pass for this space. The earlier purchase will then not be able to bring back the other space.',
    ja: 'このスペース用に購入することもできます。その場合、以前の購入で元のスペースに戻ることはできません。',
  },
  clubPassPendingStore: {
    en: 'Waiting for the store to finish the payment or approval.',
    ja: 'ストアでの支払いまたは承認の完了を待っています。',
  },
  clubPassSaved: {
    en: 'Your pass purchase is complete in the store. It has not been confirmed as applied yet.',
    ja: 'パスの購入はストアで済んでいます。反映はまだ確かめられていません。',
  },
  clubPassNotApplied: {
    en: 'This purchase was not applied to this owner space. The store still has it for now.',
    ja: 'この購入は、このオーナースペースに反映されませんでした。購入は、今はストアに残っています。',
  },
  clubPassStoreUnavailable: {
    en: 'The store is not available right now, so the pass cannot be bought here.',
    ja: '今はストアを使えないため、ここではパスを購入できません。',
  },
  clubPassSalesEnded: {
    en: 'The pass is no longer on sale. A pass you already bought works until its end date.',
    ja: 'パスの販売は終了しました。購入済みのパスは、期限まで使えます。',
  },
  clubPassWebNote: {
    en: 'The pass can be bought in the latest iOS or Android app, with this owner space open.',
    ja: 'パスは、最新版の iOS / Android アプリでこのオーナースペースを開くと購入できます。',
  },
  clubMatchPaused: {
    en: 'This Club is not taking new matches right now. Its match rankings and records stay.',
    ja: 'このクラブは、今は新しい対戦を受け付けていません。対戦順位と記録は残ります。',
  },
  clubPassCheck: { en: 'Check earlier purchases', ja: '以前の購入を確認' },
  clubPassRestoreAction: { en: 'Issue a new key', ja: '新しいキーを発行' },
  clubPassBuyHere: { en: 'Buy for this space', ja: 'このスペース用に購入' },
  clubPassRetry: { en: 'Try again', ja: 'もう一度試す' },
} as const;

/** `clubOwnerExpires` before 2026-12-14 ("access until"): each machine locale must have been rewritten. */
const OWNER_EXPIRES_BEFORE: Record<string, string> = {
  de: 'Zugang bis {date}',
  fr: 'Accès jusqu’au {date}',
  es: 'Acceso hasta {date}',
  'pt-br': 'Acesso até {date}',
  vi: 'Sử dụng đến {date}',
  id: 'Akses hingga {date}',
  hi: '{date} तक पहुँच',
  ko: '이용 기간: {date}까지',
  tr: 'Erişim bitişi: {date}',
  th: 'ใช้งานได้ถึง {date}',
  'zh-hans': '使用期限至{date}',
  'zh-hant': '使用期限至{date}',
};

/**
 * The keys the release gate must cover for the pass (docs/I18N_POLICY.md
 * 「誤訳が「約束の反故」になる文言」 item 1), written out here rather than
 * derived from DECIDED: 30 new club keys, the online catalog's
 * `clubMatchPaused`, and three existing keys raised to the gate.
 */
const PASS_GATED_KEYS = [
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
] as const;

/** Pass keys that stay outside the gate: a plan name and a retry button. */
const PASS_UNGATED_KEYS = ['clubBasicPlan', 'clubPassRetry'] as const;

/** How each locale writes "24 hours" in `clubPassRecoverLimited` (never "tomorrow"). */
const RECOVER_HOURS: Record<Locale, string> = {
  en: '24 hours',
  ja: '24時間',
  de: '24 Stunden',
  es: '24 horas',
  fr: '24 heures',
  'pt-br': '24 horas',
  id: '24 jam',
  hi: '24 घंटे',
  vi: '24 giờ',
  ko: '24시간',
  tr: '24 saat',
  th: '24 ชั่วโมง',
  'zh-hans': '24 小时',
  'zh-hant': '24小時',
};

function value(locale: Locale, key: keyof typeof DECIDED): string {
  if (key === 'clubMatchPaused') return onlineCatalogs[locale].clubMatchPaused;
  return clubCatalogs[locale][key];
}

describe('Club House pass copy', () => {
  it('covers 47 keys and every machine locale', () => {
    expect(Object.keys(DECIDED)).toHaveLength(47);
    expect(LOCALES).toHaveLength(14);
    expect(Object.keys(OWNER_EXPIRES_BEFORE).sort()).toEqual([...MACHINE_LOCALES].sort());
    expect(Object.keys(RECOVER_HOURS).sort()).toEqual([...LOCALES].sort());
    expect(new Set(PASS_GATED_KEYS).size).toBe(45);
    expect([...PASS_GATED_KEYS, ...PASS_UNGATED_KEYS].sort()).toEqual(Object.keys(DECIDED).sort());
  });

  it.each(PASS_GATED_KEYS)('%s is in the release gate', (key) => {
    expect(HIGH_RISK_KEYS).toContain(key);
  });

  it.each(PASS_UNGATED_KEYS)('%s stays outside the release gate', (key) => {
    expect(HIGH_RISK_KEYS).not.toContain(key);
  });

  it.each(LOCALES)('%s contains its own Check earlier purchases label', (locale) => {
    const label = clubCatalogs[locale].clubPassCheck;
    expect(label.length).toBeGreaterThan(0);
    expect(clubCatalogs[locale].clubPassRestoreNote).toContain(label);
    expect(clubCatalogs[locale].clubPassElsewhereCheckNote).toContain(label);
  });

  it.each(LOCALES)('%s contains the shell Terms of Use label', (locale) => {
    expect(clubCatalogs[locale].clubPassTermsNote).toContain(shellCatalogs[locale].termsOfUse);
  });

  it.each(Object.keys(DECIDED) as (keyof typeof DECIDED)[])(
    '%s keeps the decided English and Japanese',
    (key) => {
      expect(value('en', key)).toBe(DECIDED[key].en);
      expect(value('ja', key)).toBe(DECIDED[key].ja);
    },
  );

  it.each(LOCALES)('%s keeps the plan name Basic untranslated', (locale) => {
    expect(clubCatalogs[locale].clubBasicPlan).toBe('Basic');
  });

  it.each(LOCALES)('%s clubPassRecoverLimited is translated and says 24 hours', (locale) => {
    const text = clubCatalogs[locale].clubPassRecoverLimited;
    if (locale !== 'en') expect(text).not.toBe(clubCatalogs.en.clubPassRecoverLimited);
    expect(text).toContain(RECOVER_HOURS[locale]);
  });

  it.each(MACHINE_LOCALES)('%s changed clubOwnerExpires from its earlier value', (locale) => {
    const before = OWNER_EXPIRES_BEFORE[locale];
    expect(before).toBeDefined();
    expect(clubCatalogs[locale].clubOwnerExpires).not.toBe(before);
  });

  it.each(LOCALES)(
    '%s clubMatchPaused has no placeholder, markup or control character',
    (locale) => {
      const text = onlineCatalogs[locale].clubMatchPaused;
      expect(text.trim().length).toBeGreaterThan(0);
      expect(text).not.toMatch(/\{[^}]*\}/);
      expect(text).not.toMatch(/[<>]/);
      // eslint-disable-next-line no-control-regex -- the point is to find control characters
      expect(text).not.toMatch(/[\u0000-\u001f\u007f]/);
    },
  );
});
