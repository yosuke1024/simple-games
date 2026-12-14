/**
 * The owner's expiry notice (managed-clubs.md chapter 9 「期限のお知らせ」): one line
 * from 30 days before a dated plan's end date, and for 30 days after it. Pure and
 * meant for both builds: no timer, no request, no storage of its own. The Club
 * House screens read the end date from the device copy of the owner state; the
 * owner screen reads it from the owner answer it has just fetched.
 */
import type { ManagedClubOwner } from '@/storage/schemas';

/** 30 days, the length of the window on either side of the end date. */
export const NOTICE_WINDOW_MS = 30 * 86_400_000;

export type ExpiryNotice = { kind: 'endsOn' | 'endedOn'; validUntil: string };

/**
 * [end − 30 d, end) → endsOn, [end, end + 30 d) → endedOn, anything else → null.
 * A missing or unreadable date has no window: a Trial without an end never shows it.
 */
export function expiryNotice(
  validUntil: string | null | undefined,
  now: number,
): ExpiryNotice | null {
  if (typeof validUntil !== 'string') return null;
  const end = Date.parse(validUntil);
  if (Number.isNaN(end)) return null;
  if (now < end - NOTICE_WINDOW_MS || now >= end + NOTICE_WINDOW_MS) return null;
  return { kind: now < end ? 'endsOn' : 'endedOn', validUntil };
}

/**
 * The end date the device copy carries for the notice, or null. Only the official
 * Managed service's copy counts, and not a Trial whose signup has not been answered.
 * The copy holds no plan type, so a bought pass, an operator-granted Basic and a
 * Trial with an operator stop date all show the same line (chapter 9 「期限のお知らせ」).
 */
export function noticeDateFromCopy(
  copy: ManagedClubOwner | null,
  managedOrigin: string | null,
): string | null {
  if (managedOrigin === null || copy?.origin !== managedOrigin) return null;
  if (copy.pendingTrial === true) return null;
  const validUntil = copy.adRemoval?.validUntil;
  return typeof validUntil === 'string' ? validUntil : null;
}

export function noticeKey(notice: ExpiryNotice): 'clubPassEndsSoon' | 'clubPassEnded' {
  return notice.kind === 'endsOn' ? 'clubPassEndsSoon' : 'clubPassEnded';
}

/**
 * The one date format of the owner card's end-date line and of every notice, so the
 * same date never reads two ways. '' when the date cannot be read; a locale the
 * runtime refuses falls back to the plain date string.
 */
export function formatEndDate(validUntil: string, locale: string): string {
  const time = Date.parse(validUntil);
  if (Number.isNaN(time)) return '';
  try {
    return new Date(time).toLocaleDateString(locale);
  } catch {
    return new Date(time).toDateString();
  }
}
