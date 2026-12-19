import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../i18n';
import { catalogs } from '../i18n';
import { SettingsProvider } from '@/state/SettingsContext';
import { settingsSchema, STORAGE_KEYS } from '@/storage/schemas';
import { clearLocalData, loadRaw } from '@/storage/repo';
import {
  addClubConnection,
  loadClubConnections,
  loadManagedOwner,
  loadPendingJoins,
  saveManagedOwner,
  savePendingJoin,
} from '../storage/connections';
import { ClubRoot } from './ClubRoot';

const flags = vi.hoisted(() => ({ origin: 'https://managed.example.com' as string | null }));
vi.mock('@/ui/clubFeatures', () => ({
  PRIVATE_CLUBS_ENABLED: false,
  get MANAGED_CLUB_ORIGIN() {
    return flags.origin;
  },
}));
const ORIGIN = 'https://managed.example.com',
  E = `${ORIGIN}/clubs/c_one`;
const CLUB = { id: 'c_one', name: 'Family', createdAt: '2026-10-23T00:00:00.000Z' };
const MEMBER = { id: 'm_one', nickname: 'Ken', role: 'member', joinedAt: CLUB.createdAt };
const SETTINGS = { visibility: 'public', approvalRequired: true, allowedGameIds: ['sudoku'] };
const metadata = {
  id: CLUB.id,
  name: CLUB.name,
  endpoint: E,
  createdAt: CLUB.createdAt,
  memberCount: 1,
  status: 'ready',
  ...SETTINGS,
};
const application = {
  id: 'jr_one',
  nickname: 'Ken',
  createdAt: CLUB.createdAt,
  expiresAt: '2026-10-30T00:00:00.000Z',
  status: 'pending',
};
const token = 'request-token-is-secret';
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'X-Club-Api': '1', 'Content-Type': 'application/json' },
  });
// The owner screen reads the pass state after each owner answer it accepts; a fresh
// Response each time, since a body can be read once.
const passesUnavailable = () => reply({ error: { code: 'not_found', message: 'missing' } }, 404);
/** Answers `/managed/passes` as missing and every other request with `rest`. */
const routed = (rest: (url: string) => Response | Promise<Response>): ReturnType<typeof vi.fn> =>
  vi.fn((url: string) =>
    url.endsWith('/managed/passes')
      ? Promise.resolve(passesUnavailable())
      : Promise.resolve().then(() => rest(url)),
  );
// A plan that is still running whenever the suite runs. This was the fixed
// date 2026-11-23, and from that day the owner space read the plan as expired
// (ManagedScreen compares `validUntil` with the real clock) and hid the
// create form, so the create-a-Club test below failed on every branch.
// 90 days, not 30: 30 days sits on the edge of the expiry notice's window
// (managed-clubs.md chapter 9 「期限のお知らせ」), and these tests are not about it.
const VALID_UNTIL = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
const owner = {
  owner: { id: 'o_one', plan: 'basic', validUntil: VALID_UNTIL, status: 'active' },
  limits: { maxClubs: 3, maxMembersPerClub: 50 },
  clubs: [] as unknown[],
  benefits: {
    adRemoval: {
      requiredMembers: 50,
      memberCount: 0,
      active: false,
      validUntil: VALID_UNTIL,
    },
  },
};
function renderRoot(entry: 'home' | 'managed' = 'home') {
  const handlers = { onBack: vi.fn(), onPlayChallenge: vi.fn(), onConnectionsChanged: vi.fn() };
  render(
    <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language: 'en' }}>
      <ClubRoot entry={entry} {...handlers} />
    </SettingsProvider>,
  );
  return handlers;
}
beforeEach(() => {
  localStorage.clear();
  flags.origin = ORIGIN;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('managed Club flows', () => {
  it('filters only loaded clubs, keeps the next page reachable and restores the search after preview', async () => {
    const nextClub = {
      ...metadata,
      id: 'c_two',
      endpoint: ORIGIN + '/clubs/c_two',
      name: 'Thursday',
    };
    const fetcher = routed((url) => {
      if (url.endsWith('/managed/directory'))
        return reply({ clubs: [metadata], nextCursor: 'next' });
      if (url.endsWith('/directory?after=next'))
        return reply({ clubs: [metadata, nextClub], nextCursor: null });
      if (url.endsWith('/admission'))
        return reply({
          ...SETTINGS,
          club: { id: nextClub.id, name: nextClub.name },
          memberCount: 1,
        });
      throw new Error('unexpected request');
    });
    vi.stubGlobal('fetch', fetcher);
    const user = userEvent.setup();
    renderRoot();
    await user.click(await screen.findByRole('button', { name: 'Find a Club' }));
    const field = await screen.findByRole('searchbox', { name: 'Filter by club name' });
    fireEvent.change(field, { target: { value: '  ＴＨＵ ' } });
    expect(screen.getByText(catalogs.en.clubNoClubMatch)).toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Show more clubs' }));
    const preview = await screen.findByRole('button', { name: 'Request to join' });
    expect(screen.queryByText('Family')).toBeNull();
    expect(preview).toHaveAccessibleDescription('Thursday');
    expect(fetcher).toHaveBeenCalledTimes(2);
    await user.click(field);
    await user.keyboard('{Enter}');
    expect(preview).toHaveFocus();
    expect(fetcher).toHaveBeenCalledTimes(2);
    const body = () => document.querySelector<HTMLElement>('.club-body')!;
    body().scrollTop = 87;
    await user.click(preview);
    await screen.findByRole('textbox', { name: 'Nickname' });
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('searchbox')).toHaveValue('  ＴＨＵ ');
    expect(body().scrollTop).toBe(87);
    expect(screen.getByRole('button', { name: 'Request to join' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByRole('searchbox')).toHaveFocus();
    expect(screen.getAllByRole('button', { name: 'Request to join' })).toHaveLength(2);
    expect(fetcher).toHaveBeenCalledTimes(3);
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    await screen.findByRole('button', { name: 'Show more clubs' });
    expect(screen.queryByText('Thursday')).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it('keeps the page and allows retrying the same cursor after a failed append', async () => {
    let n = 0;
    const fetcher = routed((url) => {
      if (url.endsWith('/directory')) return reply({ clubs: [metadata], nextCursor: 'cursor' });
      if (url.endsWith('/directory?after=cursor') && ++n === 2)
        return reply({ clubs: [], nextCursor: null });
      throw new Error('offline');
    });
    vi.stubGlobal('fetch', fetcher);
    const user = userEvent.setup();
    renderRoot();
    await user.click(await screen.findByRole('button', { name: 'Find a Club' }));
    const more = await screen.findByRole('button', { name: 'Show more clubs' });
    await user.click(more);
    await screen.findByRole('alert');
    expect(screen.getByText('Family')).toBeInTheDocument();
    await user.click(more);
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(n).toBe(2);
    expect(screen.getByText('Family')).toBeInTheDocument();
  });

  it('resumes the owner screen through the managed return entry', async () => {
    await saveManagedOwner({ origin: ORIGIN, ownerToken: 'owner-token-is-secret' });
    const fetcher = routed(() => reply(owner));
    vi.stubGlobal('fetch', fetcher);
    renderRoot('managed');
    await screen.findByText('0 of 3 Clubs · 50 members per Club');
    // One owner read, then the one pass read its answer starts, and nothing else, also
    // once the replies have landed.
    const expected = [`${ORIGIN}/api/v1/managed/owner`, `${ORIGIN}/api/v1/managed/passes`];
    await waitFor(() => expect(fetcher.mock.calls.map(([url]) => url)).toEqual(expected));
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual(expected);
  });

  it('ignores a managed return entry when no service is configured', async () => {
    flags.origin = null;
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    renderRoot('managed');
    await screen.findByRole('button', { name: 'Join the Public Club House' });
    expect(screen.queryByRole('heading', { name: 'Owner space' })).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('does not restore an owner key from a delayed reply after leaving the screen and resetting data', async () => {
    await saveManagedOwner({ origin: ORIGIN, ownerToken: 'owner-token-is-secret' });
    let resolve!: (response: Response) => void;
    const response = new Promise<Response>((done) => {
      resolve = done;
    });
    const fetcher = routed(() => response);
    vi.stubGlobal('fetch', fetcher);
    renderRoot();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Owner space' }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await clearLocalData([STORAGE_KEYS.club]);
    await act(async () => {
      resolve(reply(owner));
      await response;
    });
    expect(await loadRaw(STORAGE_KEYS.club)).toBeNull();
    expect(await loadManagedOwner()).toBeNull();
  });

  it('does not restore a membership from delayed approval after leaving and resetting data', async () => {
    await savePendingJoin({
      endpoint: E,
      requestId: application.id,
      requestToken: token,
      clubName: CLUB.name,
      nickname: MEMBER.nickname,
      createdAt: application.createdAt,
      expiresAt: application.expiresAt,
    });
    let resolve!: (response: Response) => void;
    const response = new Promise<Response>((done) => {
      resolve = done;
    });
    const fetcher = vi.fn().mockReturnValue(response);
    vi.stubGlobal('fetch', fetcher);
    renderRoot();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Join requests' }));
    await user.click(screen.getByRole('button', { name: 'Check request' }));
    // Once as the Club House opened (settlePending), once for the press.
    expect(fetcher).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await clearLocalData([STORAGE_KEYS.club]);
    await act(async () => {
      resolve(reply({ status: 'approved', club: CLUB, member: MEMBER, memberToken: token }));
      await response;
    });
    expect(await loadRaw(STORAGE_KEYS.club)).toBeNull();
    expect(await loadClubConnections()).toEqual([]);
  });

  it('opens an already joined directory Club with the same credentials and no second join', async () => {
    await addClubConnection({
      endpoint: E,
      clubId: CLUB.id,
      clubName: CLUB.name,
      memberId: MEMBER.id,
      memberToken: token,
      nickname: MEMBER.nickname,
      role: 'member',
      joinedAt: CLUB.createdAt,
      autoSend: true,
    });
    const fetcher = vi.fn().mockImplementation(async (url: string) => {
      if (url.endsWith('/managed/directory')) return reply({ clubs: [metadata], nextCursor: null });
      if (url.endsWith('/club'))
        return reply({ club: CLUB, me: MEMBER, members: [MEMBER], memberCount: 1 });
      if (url.endsWith('/settings')) return reply(SETTINGS);
      return reply([]);
    });
    vi.stubGlobal('fetch', fetcher);
    renderRoot();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'All Clubs' }));
    await user.click(screen.getByRole('button', { name: 'Find a Club' }));
    await user.click(await screen.findByRole('button', { name: 'Play' }));
    await screen.findByRole('heading', { name: CLUB.name });
    expect(await loadClubConnections()).toHaveLength(1);
    expect((await loadClubConnections())[0]?.memberToken).toBe(token);
    expect(fetcher.mock.calls.some(([url]) => String(url).endsWith('/join'))).toBe(false);
  });
  it('keeps managed discovery and owner entry hidden with no service configured, with zero requests', async () => {
    flags.origin = null;
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    renderRoot();
    await screen.findByRole('button', { name: 'Join the Public Club House' });
    expect(screen.queryByRole('button', { name: 'Owner space' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Find a Club' })).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('shows disclosure before a listed approval request, persists it without membership, then joins only after an explicit check', async () => {
    const fetcher = vi.fn().mockImplementation(async (url: string, options: RequestInit) => {
      if (url.endsWith('/managed/directory')) return reply({ clubs: [metadata], nextCursor: null });
      if (url.endsWith('/admission'))
        return reply({ ...SETTINGS, club: { id: CLUB.id, name: CLUB.name }, memberCount: 1 });
      if (url.endsWith('/join'))
        return reply(
          { status: 'pending', club: CLUB, request: application, requestToken: token },
          202,
        );
      if (url.endsWith('/join-requests/status'))
        return reply({ status: 'approved', club: CLUB, member: MEMBER, memberToken: token });
      if (url.endsWith('/club'))
        return reply({ club: CLUB, me: MEMBER, members: [MEMBER], memberCount: 2 });
      if (url.endsWith('/settings')) return reply(SETTINGS);
      if (options.method === 'GET') return reply([]);
      return reply({ error: { code: 'not_found', message: 'missing' } }, 404);
    });
    vi.stubGlobal('fetch', fetcher);
    renderRoot();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Find a Club' }));
    await user.click(await screen.findByRole('button', { name: 'Request to join' }));
    expect(await screen.findByText(catalogs.en.clubManagedJoinDisclosure)).toBeInTheDocument();
    const join = await screen.findByRole('button', { name: 'Request to join' });
    expect(join).toBeDisabled();
    await user.type(screen.getByRole('textbox', { name: 'Nickname' }), 'Ken');
    await user.click(join);
    await screen.findByRole('button', { name: 'Check request' });
    expect(await loadClubConnections()).toEqual([]);
    expect((await loadPendingJoins())[0]?.requestToken).toBe(token);
    expect(fetcher.mock.calls.some(([url]) => String(url).includes('/join-requests/status'))).toBe(
      false,
    );
    await user.click(screen.getByRole('button', { name: 'Check request' }));
    await waitFor(async () =>
      expect((await loadClubConnections())[0]).toMatchObject({
        endpoint: E,
        memberToken: token,
        autoSend: true,
      }),
    );
    expect(await loadPendingJoins()).toEqual([]);
    expect(
      fetcher.mock.calls.filter(([url]) => String(url).includes('/join-requests/status')),
    ).toHaveLength(1);
  });

  it.each(['Check request', 'Cancel request'])(
    'forgets a pruned pending receipt on an explicit %s',
    async (action) => {
      await savePendingJoin({
        endpoint: E,
        requestId: application.id,
        requestToken: token,
        clubName: CLUB.name,
        nickname: MEMBER.nickname,
        createdAt: application.createdAt,
        expiresAt: application.expiresAt,
      });
      // Still waiting as the Club House opens; pruned by the time the person presses.
      let opened = false;
      const fetcher = vi.fn().mockImplementation(async () => {
        if (!opened) {
          opened = true;
          return reply({ status: 'pending', club: CLUB, request: application });
        }
        return reply({ error: { code: 'unauthorized', message: 'request expired' } }, 401);
      });
      vi.stubGlobal('fetch', fetcher);
      renderRoot();
      const user = userEvent.setup();
      await user.click(await screen.findByRole('button', { name: 'Join requests' }));
      await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
      await user.click(await screen.findByRole('button', { name: action }));
      await screen.findByText('This request has expired.');
      expect(await loadPendingJoins()).toEqual([]);
      expect(await loadClubConnections()).toEqual([]);
      expect(fetcher).toHaveBeenCalledTimes(2);
    },
  );

  it('joins an approved request as the Club House opens, without Check request', async () => {
    await savePendingJoin({
      endpoint: E,
      requestId: application.id,
      requestToken: token,
      clubName: CLUB.name,
      nickname: MEMBER.nickname,
      createdAt: application.createdAt,
      expiresAt: application.expiresAt,
    });
    const fetcher = vi.fn().mockImplementation(async (url: string, options: RequestInit) => {
      if (url.endsWith('/join-requests/status'))
        return reply({ status: 'approved', club: CLUB, member: MEMBER, memberToken: token });
      if (url.endsWith('/club'))
        return reply({ club: CLUB, me: MEMBER, members: [MEMBER], memberCount: 2 });
      if (url.endsWith('/settings')) return reply(SETTINGS);
      if (options.method === 'GET') return reply([]);
      return reply({ error: { code: 'not_found', message: 'missing' } }, 404);
    });
    vi.stubGlobal('fetch', fetcher);
    const handlers = renderRoot();
    await screen.findByRole('heading', { name: CLUB.name });
    expect((await loadClubConnections())[0]).toMatchObject({
      endpoint: E,
      memberToken: token,
      autoSend: true,
    });
    expect(await loadPendingJoins()).toEqual([]);
    expect(handlers.onConnectionsChanged).toHaveBeenCalled();
  });

  it('shows the owner the waiting join requests on the Club screen, read with the lists', async () => {
    await addClubConnection({
      endpoint: E,
      clubId: CLUB.id,
      clubName: CLUB.name,
      memberId: 'm_owner',
      memberToken: 'owner-member-token',
      nickname: 'Yoh',
      role: 'owner',
      joinedAt: CLUB.createdAt,
      autoSend: true,
    });
    const owner = { id: 'm_owner', nickname: 'Yoh', role: 'owner', joinedAt: CLUB.createdAt };
    const fetcher = vi.fn().mockImplementation(async (url: string, options: RequestInit) => {
      if (url.endsWith('/join-requests')) return reply([application]);
      if (url.endsWith('/club'))
        return reply({ club: CLUB, me: owner, members: [owner], memberCount: 1 });
      if (url.endsWith('/settings')) return reply(SETTINGS);
      if (options.method === 'GET') return reply([]);
      return reply({ error: { code: 'not_found', message: 'missing' } }, 404);
    });
    vi.stubGlobal('fetch', fetcher);
    renderRoot();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Join requests waiting: 1' }));
    // The settings screen puts the waiting request before the form.
    const approve = await screen.findByRole('button', { name: 'Approve' });
    const save = screen.getByRole('button', { name: 'Save' });
    expect(approve.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('stores an approved request without leaving the Join screen of another invite', async () => {
    await savePendingJoin({
      endpoint: E,
      requestId: application.id,
      requestToken: token,
      clubName: CLUB.name,
      nickname: MEMBER.nickname,
      createdAt: application.createdAt,
      expiresAt: application.expiresAt,
    });
    const other = `${ORIGIN}/clubs/c_two`;
    const fetcher = vi.fn().mockImplementation(async (url: string) => {
      if (url.endsWith('/join-requests/status'))
        return reply({ status: 'approved', club: CLUB, member: MEMBER, memberToken: token });
      if (url.endsWith('/admission'))
        return reply({ ...SETTINGS, club: { id: 'c_two', name: 'Other' }, memberCount: 1 });
      return reply({ error: { code: 'not_found', message: 'missing' } }, 404);
    });
    vi.stubGlobal('fetch', fetcher);
    const handlers = { onBack: vi.fn(), onPlayChallenge: vi.fn(), onConnectionsChanged: vi.fn() };
    render(
      <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language: 'en' }}>
        <ClubRoot
          entry="invite"
          invite={{ endpoint: other, token: 'invite-token-0123456789' }}
          {...handlers}
        />
      </SettingsProvider>,
    );
    await waitFor(async () => expect((await loadClubConnections())[0]?.endpoint).toBe(E), {
      timeout: 5000,
    });
    expect(await screen.findByRole('heading', { name: 'Other' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Nickname' })).toBeInTheDocument();
  });

  it('keeps a pending receipt after a failed connection', async () => {
    await savePendingJoin({
      endpoint: E,
      requestId: application.id,
      requestToken: token,
      clubName: CLUB.name,
      nickname: MEMBER.nickname,
      createdAt: application.createdAt,
      expiresAt: application.expiresAt,
    });
    const fetcher = vi.fn().mockRejectedValue(new TypeError('offline'));
    vi.stubGlobal('fetch', fetcher);
    renderRoot();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Join requests' }));
    await user.click(await screen.findByRole('button', { name: 'Check request' }));
    await screen.findByText('Could not reach the Club');
    expect(await loadPendingJoins()).toHaveLength(1);
  });

  it('distinguishes pending requests and shows feedback next to the one checked', async () => {
    for (let n = 1; n <= 3; n++) {
      await savePendingJoin({
        endpoint: E + n,
        requestId: application.id + n,
        requestToken: token + n,
        clubName: 'Friday ' + n,
        nickname: MEMBER.nickname,
        createdAt: application.createdAt,
        expiresAt: application.expiresAt,
      });
    }
    const fetcher = vi.fn().mockRejectedValue(new TypeError('offline'));
    vi.stubGlobal('fetch', fetcher);
    renderRoot();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Join requests' }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(3));
    const button = screen.getAllByRole('button', { name: 'Check request' })[1]!;
    expect(button).toHaveAccessibleDescription('Friday 2');
    await user.click(button);
    const alert = await screen.findByRole('alert');
    expect(button.closest('section')).toContainElement(alert);
    expect(alert).toHaveTextContent('Could not reach the Club');
    expect(await loadPendingJoins()).toHaveLength(3);
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it('opens signup without an owner key field or an automatic request', async () => {
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    renderRoot();
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Owner space' }));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Club name' })).toBeEnabled());
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    expect(document.querySelector('input[type="password"]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open owner space' })).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
    expect(await loadManagedOwner()).toBeNull();
  });

  it.each(['home', 'managed'] as const)(
    'Web %s keeps joining available without an empty owner screen',
    async (entry) => {
      vi.stubEnv('MODE', 'web');
      const fetcher = vi.fn();
      vi.stubGlobal('fetch', fetcher);
      renderRoot(entry);
      await screen.findByRole('button', { name: 'Find a Club' });
      expect(screen.queryByRole('button', { name: 'Owner space' })).toBeNull();
      expect(screen.queryByRole('heading', { name: 'Owner space' })).toBeNull();
      expect(fetcher).not.toHaveBeenCalled();
    },
  );

  it('Web still opens an existing space with the saved key, only in the authorization header', async () => {
    vi.stubEnv('MODE', 'web');
    await saveManagedOwner({ origin: ORIGIN, ownerToken: 'owner-token-is-secret' });
    const fetcher = routed(() => reply(owner));
    vi.stubGlobal('fetch', fetcher);
    renderRoot();
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Owner space' }));
    await screen.findByText('0 of 3 Clubs · 50 members per Club');
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[0]![0]).not.toContain('owner-token-is-secret');
    expect(fetcher.mock.calls[0]![1].headers.Authorization).toBe('Bearer owner-token-is-secret');
  });

  it('creates a Basic Club with an idempotency key and asks separately for automatic-send consent', async () => {
    await saveManagedOwner({ origin: ORIGIN, ownerToken: 'owner-token-is-secret' });
    let created = false;
    const fetcher = vi.fn().mockImplementation(async (url: string, options: RequestInit) => {
      if (url.endsWith('/managed/passes')) return passesUnavailable();
      if (url.endsWith('/managed/owner'))
        return reply({
          ...owner,
          clubs: created ? [metadata] : [],
          benefits: {
            adRemoval: { ...owner.benefits.adRemoval, memberCount: created ? 1 : 0 },
          },
        });
      if (url.endsWith('/managed/clubs')) {
        created = true;
        return reply(
          {
            club: CLUB,
            member: { ...MEMBER, role: 'owner' },
            memberToken: 'owner-member-token',
            endpoint: E,
          },
          201,
        );
      }
      if (url.endsWith('/club'))
        return reply({
          club: CLUB,
          me: { ...MEMBER, role: 'owner' },
          members: [{ ...MEMBER, role: 'owner' }],
          memberCount: 1,
        });
      if (url.endsWith('/settings')) return reply({ ...SETTINGS, visibility: 'private' });
      if (options.method === 'GET') return reply([]);
      return reply({ error: { code: 'not_found', message: 'missing' } }, 404);
    });
    vi.stubGlobal('fetch', fetcher);
    renderRoot();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Owner space' }));
    await screen.findByText('0 of 3 Clubs · 50 members per Club');
    fireEvent.change(screen.getByRole('textbox', { name: 'Club name' }), {
      target: { value: 'Family' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Nickname' }), {
      target: { value: 'Ken' },
    });
    await user.click(screen.getByRole('button', { name: 'Create a Club' }));
    await screen.findByRole('button', { name: 'Send my results automatically' });
    expect((await loadClubConnections())[0]?.autoSend).toBeUndefined();
    const creation = fetcher.mock.calls.find(([url]) => String(url).endsWith('/managed/clubs'));
    expect(JSON.parse(creation![1].body)).toMatchObject({
      name: 'Family',
      nickname: 'Ken',
      clientId: expect.stringMatching(/^[A-Za-z0-9_-]{8,64}$/),
    });
    await user.click(screen.getByRole('button', { name: 'Send my results automatically' }));
    await waitFor(async () => expect((await loadClubConnections())[0]?.autoSend).toBe(true));
  });
});
