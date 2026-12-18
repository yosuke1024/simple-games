/**
 * The owner's expiry notice (managed-clubs.md chapter 9 「期限のお知らせ」): one line
 * from 7 or 30 days before a dated plan's end date, and for the same duration after it. Pure and
 * meant for both builds: no timer, no request, no storage of its own. The Club
 * House screens read the end date from the device copy of the owner state; the
 * owner screen reads it from the owner answer it has just fetched.
 */
import type { ManagedClubOwner } from '@/storage/schemas';

/** Default for annual and legacy contracts. Short and weekly passes use seven days and one day respectively. */
export const NOTICE_WINDOW_MS = 30 * 86_400_000;

export type ExpiryNotice = { kind: 'endsOn' | 'endedOn'; validUntil: string };

/**
 * [end − window, end) → endsOn, [end, end + window) → endedOn, anything else → null.
 * A missing or unreadable date has no window: a Trial without an end never shows it.
 */
export function expiryNotice(
  validUntil: string | null | undefined,
  now: number,
  graceUntil?: string,
): ExpiryNotice | null {
  if (typeof validUntil !== 'string') return null;
  const end = Date.parse(validUntil);
  if (Number.isNaN(end)) return null;
  const day = 86400000;
  const graceMs = graceUntil ? Date.parse(graceUntil) - end : 0;
  const windowMs = graceMs === day || graceMs === 7 * day ? graceMs : NOTICE_WINDOW_MS;
  if (now < end - windowMs || now >= end + windowMs) return null;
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

export const DAY_MS = 86_400_000;

/** Whole periods started, excluding grace. Switch to hours for the final day. */
export function remainingTerm(end: number, now: number, locale: string) {
  const left = end - now;
  if (!Number.isFinite(left) || left <= 0) return null;
  const [unit, step] =
    left >= DAY_MS
      ? (['day', DAY_MS] as const)
      : left >= 3600000
        ? (['hour', 3600000] as const)
        : (['minute', 60000] as const);
  return new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' }).format(
    Math.ceil(left / step),
  );
}

/** Preview only. The server grants the actual end after verification. A year
 * is twelve UTC calendar months, with Feb 29 clamped to the last day of February. */
export function estimatedEnd(term: 'short' | 'week' | undefined, base: number): number {
  if (term) return base + (term === 'week' ? 7 : 30) * DAY_MS;
  const next = new Date(base);
  const month = next.getUTCMonth();
  next.setUTCFullYear(next.getUTCFullYear() + 1);
  if (next.getUTCMonth() !== month) next.setUTCDate(0);
  return next.getTime();
}
