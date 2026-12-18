/**
 * The Club server's HTTP client (docs/architecture/club.md §5, §10). One
 * operation is one request with a deadline (10 seconds unless the caller passes
 * its own for that request); no retry, no timer-driven anything. The member
 * token goes in the Authorization header and nowhere else.
 */
import {
  ClubApiError,
  SERVER_ERROR_CODES,
  type ClubErrorCode,
  type ClubErrorDetails,
} from './errors';
import {
  validateAdmission,
  validateApplicationDecision,
  validateApplications,
  validateClubSettings,
  validateJoinOrPending,
  validateJoinStatus,
  type Admission,
  type ClubSettings,
  type JoinApplication,
  type JoinStatus,
  type PendingJoinResponse,
} from './managementTypes';
import {
  validateChallenge,
  validateClub,
  validateClubRecord,
  validateClubResponse,
  validateHosting,
  validateInviteResponse,
  validateJoinResponse,
  validateList,
  validateMember,
  validateMemberView,
  validateMembersPage,
  validateRankingMine,
  validateRankingSubmitResponse,
  validateRankingSummary,
  validateRankingTable,
  validateReportedMember,
  validateResult,
  type Challenge,
  type ChallengeCreate,
  type Club,
  type ClubRecord,
  type ClubResponse,
  type Hosting,
  type InviteResponse,
  type JoinResponse,
  type Member,
  type MembersPage,
  type MemberView,
  type ReportedMember,
  type RankingMine,
  type RankingSubmit,
  type RankingSubmitResponse,
  type RankingSummary,
  type RankingTable,
  type Result,
  type ResultSubmission,
} from './types';

export interface ClubClient {
  readonly endpoint: string;
  /** `open`: the deployment accepts a join with a nickname alone (the Public Club House). */
  health(): Promise<{ ok: boolean; api: number; claimed: boolean; open: boolean }>;
  /** A null token joins an open server (the Public Club House). */
  join(inviteToken: string | null, nickname: string): Promise<JoinResponse>;
  requestJoin(
    inviteToken: string | null,
    nickname: string,
  ): Promise<JoinResponse | PendingJoinResponse>;
  admission(inviteToken?: string | null): Promise<Admission>;
  settings(): Promise<ClubSettings>;
  updateSettings(settings: Partial<ClubSettings>): Promise<ClubSettings>;
  joinRequests(): Promise<JoinApplication[]>;
  decideJoinRequest(id: string, decision: 'approve' | 'reject'): Promise<JoinApplication>;
  joinRequestStatus(requestToken: string): Promise<JoinStatus>;
  cancelJoinRequest(requestToken: string): Promise<void>;
  club(): Promise<ClubResponse>;
  challenges(options?: { after?: string; daily?: string }): Promise<Challenge[]>;
  challenge(id: string): Promise<Challenge>;
  createChallenge(body: ChallengeCreate): Promise<Challenge>;
  results(id: string): Promise<Result[]>;
  submitResult(id: string, body: ResultSubmission): Promise<Result>;
  records(): Promise<ClubRecord[]>;
  /** The caller's best result into a game × mode table (club.md §16). */
  submitRanking(body: RankingSubmit): Promise<RankingSubmitResponse>;
  /** Every table of the Club: its size and its leader. */
  rankings(): Promise<RankingSummary[]>;
  /** One table: the top rows and the caller's own row. */
  ranking(gameId: string, paramsKey: string, top?: number): Promise<RankingTable>;
  /** The tables the caller is in, each with their standing (club.md §16-1); a server without the route answers 404. */
  rankingsMine(): Promise<RankingMine[]>;
  /** One member and their standing in every table they are in, the same shape as `rankingsMine` (club.md §5-3); 404 for a removed or unknown id. */
  member(id: string): Promise<MemberView>;
  /** The members older than one member, `membersPage` of them, newest first, with the club's total (club.md §5-3, §17-2). */
  membersBefore(id: string): Promise<MembersPage>;
  hosting(): Promise<Hosting>;
  invite(): Promise<InviteResponse>;
  rotateInvite(): Promise<InviteResponse>;
  /** `purge` also erases the member's results and ranking rows (club.md §17-3). */
  removeMember(id: string, options?: { purge?: boolean }): Promise<void>;
  /** Tells the Club's owner this member's nickname was reported; once per reporter. */
  reportMember(id: string): Promise<void>;
  /** Owner only: reported members, most reported first. */
  reportedMembers(): Promise<ReportedMember[]>;
  /** Owner only: changes a member's nickname everywhere. */
  renameMember(id: string, nickname: string): Promise<Member>;
  /** The caller changes their own nickname; reports against them stay (club.md §5-3, §17-3). */
  renameSelf(nickname: string): Promise<Member>;
  /** Deletes one of the caller's own rows in a table by its id (club.md §5-4); 404 when it is not theirs or gone. */
  deleteMyEntry(gameId: string, paramsKey: string, id: string): Promise<void>;
  /** Compatibility (club.md §5-4): deletes every row of the caller's in one table; 404 when there is none. */
  deleteMyRanking(gameId: string, paramsKey: string): Promise<void>;
  /** Deletes the caller's own result in one challenge and withdraws them from it (club.md §5-3). */
  deleteMyResult(challengeId: string): Promise<void>;
  deleteChallenge(id: string): Promise<void>;
  renameClub(name: string): Promise<Club>;
}

/** The default deadline of one request. */
export const REQUEST_TIMEOUT_MS = 10_000;

export interface ApiRequestOptions {
  /**
   * This request's deadline in milliseconds, in place of
   * {@link REQUEST_TIMEOUT_MS}: a positive number within a timer's range (below
   * 2^31). Callers pass a constant.
   */
  timeoutMs?: number;
}

export type ApiRequest = (
  method: string,
  path: string,
  body?: unknown,
  options?: ApiRequestOptions,
) => Promise<unknown>;

const malformed = (status: number): ClubApiError =>
  new ClubApiError('malformed_response', status, 'Unexpected response shape');

function errorCodeOf(body: unknown): ClubErrorCode {
  if (typeof body === 'object' && body !== null) {
    const error = (body as { error?: unknown }).error;
    if (typeof error === 'object' && error !== null) {
      const code = (error as { code?: unknown }).code;
      if (typeof code === 'string' && (SERVER_ERROR_CODES as readonly string[]).includes(code)) {
        return code as ClubErrorCode;
      }
    }
  }
  return 'internal_error';
}

/**
 * The one extra value of an error object the contract names: the boolean
 * `appliedElsewhere`, sent with `pass_bound_elsewhere` (managed-clubs.md
 * chapter 9 「パスの API」). It is carried whatever the code; nothing else in
 * `error` is carried, and a value that is not a real boolean is dropped rather
 * than guessed at.
 */
function errorDetailsOf(body: unknown): ClubErrorDetails | undefined {
  if (typeof body === 'object' && body !== null) {
    const error = (body as { error?: unknown }).error;
    if (typeof error === 'object' && error !== null) {
      const appliedElsewhere = (error as { appliedElsewhere?: unknown }).appliedElsewhere;
      if (typeof appliedElsewhere === 'boolean') return { appliedElsewhere };
    }
  }
  return undefined;
}

/** The shared bounded transport for club and managed-owner APIs. */
export function createApiRequest(
  endpoint: string,
  memberToken?: string | null,
  fetchImpl?: typeof fetch,
): ApiRequest {
  const base = `${endpoint}/api/v1`;
  /**
   * One request, settled within its deadline ({@link REQUEST_TIMEOUT_MS}, or the
   * caller's `timeoutMs` for this one request) whatever the platform does with
   * an abort. Aborting is not enough on its own: a WebView can keep a
   * fetch pending while the device has no network, and a request that never
   * settles holds everything queued behind it — the Club's outbox, and a Club
   * screen that waits for that outbox — until the app restarts. The deadline
   * covers the body as well as the headers.
   */
  async function request(
    method: string,
    path: string,
    body?: unknown,
    options?: ApiRequestOptions,
  ): Promise<unknown> {
    // A device that knows it is offline is answered at once: no request, and the
    // screen says it could not reach the Club (club.md §10), instead of waiting
    // out the deadline.
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new ClubApiError('unreachable', null, 'Offline');
    }
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new ClubApiError('unreachable', null, 'Timed out'));
      }, options?.timeoutMs ?? REQUEST_TIMEOUT_MS);
    });
    try {
      return await Promise.race([exchange(method, path, body, controller.signal), deadline]);
    } finally {
      clearTimeout(timer);
    }
  }

  async function exchange(
    method: string,
    path: string,
    body: unknown,
    signal: AbortSignal,
  ): Promise<unknown> {
    const doFetch = fetchImpl ?? globalThis.fetch.bind(globalThis);
    const headers: Record<string, string> = {};
    if (path.startsWith('/managed/')) headers.Accept = 'application/json; sg=2';
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (memberToken) headers.Authorization = `Bearer ${memberToken}`;
    let response: Response;
    try {
      response = await doFetch(`${base}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
      });
    } catch {
      throw new ClubApiError('unreachable', null, 'No response');
    }
    const api = response.headers.get('X-Club-Api');
    if (api === null) {
      // Not the Club server at all — a platform error page (a free quota used
      // up, a gateway down) answers without the header. That is the network's
      // trouble, not a verdict on the server: a queued result must wait it out.
      throw new ClubApiError('unreachable', response.status, 'No Club response');
    }
    if (api !== '1') {
      throw new ClubApiError('unsupported_server', response.status, 'Unsupported server');
    }
    if (response.status === 204) return undefined;
    let json: unknown;
    try {
      json = await response.json();
    } catch {
      json = undefined;
    }
    if (!response.ok) {
      throw new ClubApiError(errorCodeOf(json), response.status, undefined, errorDetailsOf(json));
    }
    if (json === undefined) throw malformed(response.status);
    return json;
  }

  return request;
}

export function createClient(
  endpoint: string,
  memberToken?: string | null,
  fetchImpl?: typeof fetch,
): ClubClient {
  const request = createApiRequest(endpoint, memberToken, fetchImpl);

  function check<T>(value: T | null): T {
    if (value === null) throw malformed(0);
    return value;
  }

  return {
    endpoint,
    async health() {
      const raw = await request('GET', '/health');
      if (typeof raw !== 'object' || raw === null) throw malformed(0);
      const r = raw as Record<string, unknown>;
      if (typeof r.ok !== 'boolean' || typeof r.api !== 'number') throw malformed(0);
      return { ok: r.ok, api: r.api, claimed: r.claimed === true, open: r.open === true };
    },
    async join(inviteToken, nickname) {
      return check(
        validateJoinResponse(
          await request(
            'POST',
            '/join',
            inviteToken === null ? { nickname } : { inviteToken, nickname },
          ),
        ),
      );
    },
    async club() {
      return check(validateClubResponse(await request('GET', '/club')));
    },
    async requestJoin(inviteToken, nickname) {
      return check(
        validateJoinOrPending(
          await request(
            'POST',
            '/join',
            inviteToken === null ? { nickname } : { inviteToken, nickname },
          ),
        ),
      );
    },
    async admission(inviteToken) {
      return check(
        validateAdmission(
          inviteToken
            ? await request('POST', '/admission', { inviteToken })
            : await request('GET', '/admission'),
        ),
      );
    },
    async settings() {
      return check(validateClubSettings(await request('GET', '/settings')));
    },
    async updateSettings(settings) {
      return check(validateClubSettings(await request('PATCH', '/settings', settings)));
    },
    async joinRequests() {
      return check(validateApplications(await request('GET', '/join-requests')));
    },
    async decideJoinRequest(id, decision) {
      return check(
        validateApplicationDecision(
          await request('POST', `/join-requests/${encodeURIComponent(id)}/${decision}`, {}),
        ),
      );
    },
    async joinRequestStatus(requestToken) {
      return check(
        validateJoinStatus(await request('POST', '/join-requests/status', { requestToken })),
      );
    },
    async cancelJoinRequest(requestToken) {
      await request('POST', '/join-requests/cancel', { requestToken });
    },
    async challenges(options) {
      const parts: string[] = [];
      if (options?.after !== undefined) parts.push(`after=${encodeURIComponent(options.after)}`);
      if (options?.daily !== undefined) parts.push(`daily=${encodeURIComponent(options.daily)}`);
      const query = parts.length === 0 ? '' : `?${parts.join('&')}`;
      return check(validateList(await request('GET', `/challenges${query}`), validateChallenge));
    },
    async challenge(id) {
      return check(
        validateChallenge(await request('GET', `/challenges/${encodeURIComponent(id)}`)),
      );
    },
    async createChallenge(body) {
      return check(validateChallenge(await request('POST', '/challenges', body)));
    },
    async results(id) {
      return check(
        validateList(
          await request('GET', `/challenges/${encodeURIComponent(id)}/results`),
          validateResult,
        ),
      );
    },
    async submitResult(id, body) {
      return check(
        validateResult(
          await request('POST', `/challenges/${encodeURIComponent(id)}/results`, body),
        ),
      );
    },
    async records() {
      return check(validateList(await request('GET', '/records'), validateClubRecord));
    },
    async submitRanking(body) {
      return check(validateRankingSubmitResponse(await request('POST', '/rankings/results', body)));
    },
    async rankings() {
      return check(validateList(await request('GET', '/rankings'), validateRankingSummary));
    },
    async ranking(gameId, paramsKey, top) {
      const query = top === undefined ? '' : `?top=${encodeURIComponent(String(top))}`;
      return check(
        validateRankingTable(
          await request(
            'GET',
            `/rankings/${encodeURIComponent(gameId)}/${encodeURIComponent(paramsKey)}${query}`,
          ),
        ),
      );
    },
    async rankingsMine() {
      return check(validateList(await request('GET', '/rankings/mine'), validateRankingMine));
    },
    async member(id) {
      return check(validateMemberView(await request('GET', `/members/${encodeURIComponent(id)}`)));
    },
    async membersBefore(id) {
      return check(
        validateMembersPage(await request('GET', `/members?before=${encodeURIComponent(id)}`)),
      );
    },
    async hosting() {
      return check(validateHosting(await request('GET', '/hosting')));
    },
    async invite() {
      return check(validateInviteResponse(await request('GET', '/invite')));
    },
    async rotateInvite() {
      return check(validateInviteResponse(await request('POST', '/invite', { role: 'member' })));
    },
    async removeMember(id, options) {
      const query = options?.purge === true ? '?purge=1' : '';
      await request('DELETE', `/members/${encodeURIComponent(id)}${query}`);
    },
    async reportMember(id) {
      await request('POST', `/members/${encodeURIComponent(id)}/report`);
    },
    async reportedMembers() {
      return check(validateList(await request('GET', '/members/reported'), validateReportedMember));
    },
    async renameMember(id, nickname) {
      return check(
        validateMember(await request('PATCH', `/members/${encodeURIComponent(id)}`, { nickname })),
      );
    },
    async renameSelf(nickname) {
      return check(validateMember(await request('PATCH', '/me', { nickname })));
    },
    async deleteMyEntry(gameId, paramsKey, id) {
      await request(
        'DELETE',
        `/rankings/${encodeURIComponent(gameId)}/${encodeURIComponent(paramsKey)}/entries/${encodeURIComponent(id)}`,
      );
    },
    async deleteMyRanking(gameId, paramsKey) {
      await request(
        'DELETE',
        `/rankings/${encodeURIComponent(gameId)}/${encodeURIComponent(paramsKey)}/me`,
      );
    },
    async deleteMyResult(challengeId) {
      await request('DELETE', `/challenges/${encodeURIComponent(challengeId)}/results/me`);
    },
    async deleteChallenge(id) {
      await request('DELETE', `/challenges/${encodeURIComponent(id)}`);
    },
    async renameClub(name) {
      return check(validateClub(await request('PATCH', '/club', { name })));
    },
  };
}
