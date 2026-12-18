/** Errors of the Club API client (docs/architecture/club.md §5-1, §10). */
export type ClubErrorCode =
  | 'invalid_request'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'already_submitted'
  | 'board_mismatch'
  | 'invite_expired'
  | 'setup_key_used'
  | 'last_owner'
  | 'too_many_owners'
  | 'too_many_members'
  | 'game_disabled'
  | 'too_many_requests'
  | 'request_decided'
  | 'too_many_clubs'
  | 'subscription_inactive'
  | 'plan_unavailable'
  | 'too_large'
  | 'rate_limited'
  | 'internal_error'
  | 'unsupported_version'
  /** The 12-month pass (managed-clubs.md chapter 9 「パスの API」). */
  | 'passes_disabled'
  | 'purchase_invalid'
  | 'pass_bound_elsewhere'
  | 'pass_unbound'
  | 'pass_revoked'
  | 'pass_proof_stale'
  | 'pass_not_found'
  | 'recover_limited'
  | 'pass_verification_unavailable'
  /**
   * Network failure or timeout: no response — or a response that is not the
   * Club server's (no `X-Club-Api`, e.g. a platform error page). Never final.
   */
  | 'unreachable'
  /** `X-Club-Api` present and not '1' (club.md §10). */
  | 'unsupported_server'
  /** JSON not in the §5-2 shape. */
  | 'malformed_response';

export const SERVER_ERROR_CODES: readonly ClubErrorCode[] = [
  'invalid_request',
  'unauthorized',
  'forbidden',
  'not_found',
  'already_submitted',
  'board_mismatch',
  'invite_expired',
  'setup_key_used',
  'last_owner',
  'too_many_owners',
  'too_many_members',
  'game_disabled',
  'too_many_requests',
  'request_decided',
  'too_many_clubs',
  'subscription_inactive',
  'plan_unavailable',
  'too_large',
  'rate_limited',
  'internal_error',
  'unsupported_version',
  // The 12-month pass (managed-clubs.md chapter 9 「パスの API」).
  'passes_disabled',
  'purchase_invalid',
  'pass_bound_elsewhere',
  'pass_unbound',
  'pass_revoked',
  'pass_proof_stale',
  'pass_not_found',
  'recover_limited',
  'pass_verification_unavailable',
];

/**
 * Codes a retry can never turn into success (club.md §10): a result answered
 * with one of these is dropped, not queued. The first four are §10's list;
 * the rest refuse the body itself, and a queued item answered that way would
 * sit at the head of its Club's queue and block everything behind it. A server
 * whose `X-Club-Api` this client does not know is final too: §10 says nothing
 * more is sent to it, and a queued result would be re-sent on every opening.
 * A response with no `X-Club-Api` at all is not that: it is a platform error
 * page, surfaced as `unreachable`, and waits. The pass codes are not here:
 * the outbox never sends to a pass route, so none of them can answer a queued item.
 */
export const FINAL_CODES: ReadonlySet<ClubErrorCode> = new Set<ClubErrorCode>([
  'already_submitted',
  'board_mismatch',
  'not_found',
  'unauthorized',
  'invalid_request',
  'forbidden',
  'game_disabled',
  'too_large',
  'unsupported_version',
  'unsupported_server',
]);

export const isFinalError = (error: unknown): boolean =>
  error instanceof ClubApiError && FINAL_CODES.has(error.code);

/**
 * What an error object carries beside `code` and `message`. The contract names
 * one such value: the boolean `appliedElsewhere` of `pass_bound_elsewhere`
 * (managed-clubs.md chapter 9 「パスの API」).
 */
export interface ClubErrorDetails {
  readonly appliedElsewhere?: boolean;
}

export class ClubApiError extends Error {
  readonly code: ClubErrorCode;
  readonly status: number | null;
  readonly details?: ClubErrorDetails;

  constructor(
    code: ClubErrorCode,
    status: number | null,
    message?: string,
    details?: ClubErrorDetails,
  ) {
    super(message ?? code);
    this.name = 'ClubApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}
