import { describe, expect, it } from 'vitest';
import type { ManagedClubOwner } from '@/storage/schemas';
import {
  expiryNotice,
  formatEndDate,
  noticeDateFromCopy,
  noticeKey,
  NOTICE_WINDOW_MS,
} from './notice';

const END_ISO = '2027-03-01T00:00:00.000Z';
const END = Date.parse(END_ISO);
const DAY = 86_400_000;
const ORIGIN = 'https://managed.example.com';

describe('the expiry notice window (managed-clubs.md chapter 9 「期限のお知らせ」)', () => {
  it('limits weekly notices to one day on either side of the end', () => {
    const until = new Date(END + DAY).toISOString();
    expect(expiryNotice(END_ISO, END - DAY - 1, until)).toBeNull();
    expect(expiryNotice(END_ISO, END - DAY, until)?.kind).toBe('endsOn');
    expect(expiryNotice(END_ISO, END + DAY - 1, until)?.kind).toBe('endedOn');
    expect(expiryNotice(END_ISO, END + DAY, until)).toBeNull();
  });
  it('uses seven days on both sides of a short pass, ending at the grace cutoff', () => {
    const until = new Date(END + 7 * DAY).toISOString();
    expect(expiryNotice(END_ISO, END - 7 * DAY - 1, until)).toBeNull();
    expect(expiryNotice(END_ISO, END - 7 * DAY, until)?.kind).toBe('endsOn');
    expect(expiryNotice(END_ISO, END + 7 * DAY - 1, until)?.kind).toBe('endedOn');
    expect(expiryNotice(END_ISO, END + 7 * DAY, until)).toBeNull();
  });
  it('is 30 days on either side of the end date', () => {
    expect(NOTICE_WINDOW_MS).toBe(30 * DAY);
  });

  it.each<[string, number, 'endsOn' | 'endedOn' | null]>([
    ['one millisecond before 30 days before the end', END - 30 * DAY - 1, null],
    ['exactly 30 days before the end', END - 30 * DAY, 'endsOn'],
    ['one millisecond before the end', END - 1, 'endsOn'],
    ['exactly at the end', END, 'endedOn'],
    ['one millisecond before 30 days after the end', END + 30 * DAY - 1, 'endedOn'],
    ['exactly 30 days after the end', END + 30 * DAY, null],
    ['a year before the end', END - 365 * DAY, null],
    ['a year after the end', END + 365 * DAY, null],
  ])('%s: %s', (_case, now, kind) => {
    const notice = expiryNotice(END_ISO, now);
    expect(notice).toEqual(kind === null ? null : { kind, validUntil: END_ISO });
  });

  it.each([null, undefined, 'nope', ''])('has no window for the date %j', (value) => {
    expect(expiryNotice(value, END)).toBeNull();
  });

  it('names the key of each side', () => {
    expect(noticeKey({ kind: 'endsOn', validUntil: END_ISO })).toBe('clubPassEndsSoon');
    expect(noticeKey({ kind: 'endedOn', validUntil: END_ISO })).toBe('clubPassEnded');
  });
});

describe('the end date the device copy carries', () => {
  const copy = (extra: Partial<ManagedClubOwner> = {}): ManagedClubOwner => ({
    origin: ORIGIN,
    ownerToken: 'owner-token-is-secret',
    adRemoval: { requiredMembers: 50, memberCount: 3, active: false, validUntil: END_ISO },
    ...extra,
  });

  it('is the benefit date of the official Managed origin', () => {
    expect(noticeDateFromCopy(copy(), ORIGIN)).toBe(END_ISO);
  });

  it.each<[string, ManagedClubOwner | null, string | null]>([
    ['no copy', null, ORIGIN],
    ['a copy from another origin', copy({ origin: 'https://other.example.com' }), ORIGIN],
    ['no Managed service configured', copy(), null],
    ['a Trial whose signup was not answered', copy({ pendingTrial: true }), ORIGIN],
    ['a copy without a benefit', copy({ adRemoval: undefined }), ORIGIN],
    [
      'a Trial without an end date',
      copy({ adRemoval: { requiredMembers: 50, memberCount: 0, active: false, validUntil: null } }),
      ORIGIN,
    ],
  ])('is null for %s', (_case, value, origin) => {
    expect(noticeDateFromCopy(value, origin)).toBeNull();
  });
});

describe('the one end-date format', () => {
  it('is the locale date of the card line', () => {
    for (const locale of ['en', 'ja', 'de'])
      expect(formatEndDate(END_ISO, locale)).toBe(new Date(END_ISO).toLocaleDateString(locale));
  });

  it('is empty for an unreadable date', () => {
    expect(formatEndDate('nope', 'en')).toBe('');
  });

  it('falls back to the plain date when the runtime refuses the locale', () => {
    expect(formatEndDate(END_ISO, 'not a locale!')).toBe(new Date(END_ISO).toDateString());
  });
});
