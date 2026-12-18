/**
 * Joining a managed Club when something has gone wrong, and the owner's benefit when the
 * owner key is refused (Codex review of PR #256): a failed admission read can be retried
 * on the screen, a departed member returns with their saved credential even after the
 * invite was replaced, a new request never pushes out a stored receipt, and a refused key
 * clears the ad benefit from the record book as it does from the owner screen.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../i18n';
import { translate } from '../../i18n';
import { SettingsProvider } from '@/state/SettingsContext';
import { preferencesKVWithReadStatus } from '@/storage/kv';
import {
  settingsSchema,
  type ClubConnection,
  type ManagedAdRemovalBenefit,
} from '@/storage/schemas';
import {
  addClubConnection,
  departClubConnection,
  loadClubConnections,
  loadManagedOwner,
  loadPendingJoins,
  saveManagedOwner,
  savePendingJoin,
  saveVerifiedManagedOwner,
} from '../storage/connections';
import { JoinScreen } from './JoinScreen';
import { RecordBookScreen } from './RecordBookScreen';

const ORIGIN = 'https://managed.example.com';
vi.mock('@/ui/clubFeatures', () => ({
  PRIVATE_CLUBS_ENABLED: false,
  MANAGED_CLUB_ORIGIN: 'https://managed.example.com',
}));

const E = `${ORIGIN}/clubs/c_one`;
const DATE = '2026-10-23T00:00:00.000Z';
const CLUB = { id: 'c_one', name: 'Family', createdAt: DATE };
const MEMBER = { id: 'm_one', nickname: 'Ken', role: 'member' as const, joinedAt: DATE };
const ADMISSION = {
  visibility: 'private',
  approvalRequired: true,
  allowedGameIds: null,
  club: { id: CLUB.id, name: CLUB.name },
  memberCount: 1,
};
const INVITE = { endpoint: E, token: 'invite-token-0123456789' };
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'X-Club-Api': '1', 'Content-Type': 'application/json' },
  });
const t = (key: Parameters<typeof translate>[1], vars?: Parameters<typeof translate>[2]) =>
  translate('en', key, vars);

function renderJoin(connectionCount = 0) {
  const onJoined = vi.fn(async (connection: ClubConnection) => {
    await addClubConnection(connection);
  });
  const onPending = vi.fn(async () => undefined);
  render(
    <JoinScreen
      invite={INVITE}
      connectionCount={connectionCount}
      t={t}
      onBack={vi.fn()}
      onJoined={onJoined}
      onPending={onPending}
    />,
  );
  return { onJoined, onPending };
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('joining a managed Club after a failure', () => {
  it('retries a refused device write with the same answer, never a second membership', async () => {
    const fetcher = vi.fn().mockImplementation(async (url: string) => {
      if (url.endsWith('/admission')) return reply({ ...ADMISSION, approvalRequired: false });
      if (url.endsWith('/join'))
        return reply({ club: CLUB, member: MEMBER, memberToken: 'kept-only-on-device' }, 201);
      throw new Error('unexpected call');
    });
    vi.stubGlobal('fetch', fetcher);
    const user = userEvent.setup();
    const { onJoined } = renderJoin();
    const nickname = screen.getByRole('textbox', { name: 'Nickname' });
    await user.type(nickname, 'Ken');
    const blocked = vi.spyOn(preferencesKVWithReadStatus, 'set').mockResolvedValueOnce(undefined);
    await user.click(await screen.findByRole('button', { name: 'Join and Play' }));
    blocked.mockRestore();
    const retry = await screen.findByRole('button', { name: 'Retry saving' });
    expect(nickname).toHaveAttribute('readonly');
    expect(document.body.textContent).not.toContain('kept-only-on-device');
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Retry saving before');
    await user.keyboard('{Escape}');
    await user.click(retry);
    await waitFor(() => expect(onJoined).toHaveBeenCalledTimes(2));
    expect((await loadClubConnections())[0]?.memberToken).toBe('kept-only-on-device');
    expect(fetcher.mock.calls.filter(([url]) => String(url).endsWith('/join'))).toHaveLength(1);
  });

  function joinWithLink() {
    render(
      <JoinScreen
        online
        invite={null}
        connectionCount={0}
        t={t}
        onBack={vi.fn()}
        onJoined={vi.fn()}
      />,
    );
    return screen.getByRole('textbox', { name: 'Invite link' });
  }
  const link = ORIGIN + '/join#club=c_one&invite=' + INVITE.token;

  it('keeps the nickname in view when the club details arrive after focus', async () => {
    let respond!: (result: Response) => void;
    const response = new Promise<Response>((done) => {
      respond = done;
    });
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(response));
    const linkField = joinWithLink();
    const name = screen.getByRole('textbox', { name: 'Nickname' });
    const body = name.closest<HTMLElement>('.club-body')!;
    vi.spyOn(linkField, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 94, 300, 48));
    vi.spyOn(body, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 56, 350, 220));
    vi.spyOn(name, 'getBoundingClientRect').mockImplementation(
      () =>
        new DOMRect(
          0,
          (screen.queryByRole('heading', { name: 'Family' }) ? 300 : 160) - body.scrollTop,
          300,
          48,
        ),
    );
    const user = userEvent.setup();
    await user.type(linkField, link + '{Enter}');
    expect(name).toHaveFocus();
    await new Promise<void>((done) => requestAnimationFrame(() => done()));
    expect(body.scrollTop).toBe(0);
    respond(reply(ADMISSION));
    await screen.findByRole('heading', { name: 'Family' });
    expect(name).toHaveFocus();
    expect(name.getBoundingClientRect().bottom).toBeLessThanOrEqual(276);
  });

  it('checks a typed link only after entry, moves to the nickname and never joins on link Enter', async () => {
    const fetcher = vi.fn().mockImplementation(() => reply(ADMISSION));
    vi.stubGlobal('fetch', fetcher);
    const field = joinWithLink();
    expect(field).toHaveAttribute('autocomplete', 'off');
    const name = screen.getByRole('textbox', { name: 'Nickname' });
    const user = userEvent.setup();
    await user.type(name, 'Aki');
    await user.type(field, link);
    expect(fetcher).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.keyDown(field, { key: 'Enter', isComposing: true });
    expect(field).toHaveFocus();
    await user.keyboard('{Enter}');
    await screen.findByRole('button', { name: 'Request to join' });
    expect(name).toHaveFocus();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[0]).toMatch(/\/admission$/);
    await user.click(field);
    await user.keyboard('{Enter}');
    expect(name).toHaveFocus();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('rejects a pasted link outside this build before any preview, then accepts a corrected paste', async () => {
    const fetcher = vi.fn().mockImplementation(() => reply(ADMISSION));
    vi.stubGlobal('fetch', fetcher);
    const field = joinWithLink();
    fireEvent.change(field, { target: { value: link.replace(ORIGIN, 'https://other.example') } });
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription(t('clubErr_not_invite'));
    expect(fetcher).not.toHaveBeenCalled();
    fireEvent.change(field, { target: { value: link } });
    await screen.findByRole('button', { name: 'Request to join' });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('keeps a preview separate from joining and forgets the prior club choice on replacement', async () => {
    const fetcher = vi.fn().mockImplementation(() => new Promise(() => {}));
    vi.stubGlobal('fetch', fetcher);
    const field = joinWithLink();
    fireEvent.change(field, { target: { value: link } });
    expect(screen.getByRole('button', { name: 'Loading…' })).toBeDisabled();
    const check = screen.getByRole('checkbox');
    fireEvent.click(check);
    expect(check).toBeChecked();
    fireEvent.change(field, { target: { value: '' } });
    expect(check).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Join and Play' })).toBeDisabled();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('retries a failed admission read from the same screen', async () => {
    let online = false;
    const fetcher = vi.fn().mockImplementation(async (url: string) => {
      if (url.endsWith('/admission')) {
        if (!online) throw new TypeError('offline');
        return reply(ADMISSION);
      }
      return reply({ error: { code: 'not_found', message: 'missing' } }, 404);
    });
    vi.stubGlobal('fetch', fetcher);
    renderJoin();
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox', { name: 'Nickname' }), 'Ken');
    const retry = await screen.findByRole('button', { name: 'Reload' });
    expect(screen.getByRole('button', { name: 'Join and Play' })).toBeDisabled();
    online = true;
    await user.click(retry);
    expect(await screen.findByRole('button', { name: 'Request to join' })).toBeEnabled();
    expect(fetcher.mock.calls.filter(([url]) => String(url).endsWith('/admission'))).toHaveLength(
      2,
    );
  });

  it('restores a departed member with their saved credential after the invite was replaced', async () => {
    await addClubConnection({
      endpoint: E,
      clubId: CLUB.id,
      clubName: CLUB.name,
      memberId: MEMBER.id,
      memberToken: 'member-token-secret',
      nickname: MEMBER.nickname,
      role: 'member',
      joinedAt: DATE,
    });
    await departClubConnection(E);
    const fetcher = vi.fn().mockImplementation(async (url: string) => {
      if (url.endsWith('/admission'))
        return reply({ error: { code: 'invite_expired', message: 'expired' } }, 409);
      if (url.endsWith('/club'))
        return reply({ club: CLUB, me: MEMBER, members: [MEMBER], memberCount: 2 });
      return reply({ error: { code: 'not_found', message: 'missing' } }, 404);
    });
    vi.stubGlobal('fetch', fetcher);
    const { onJoined } = renderJoin();
    const user = userEvent.setup();
    await screen.findByText(t('clubRejoinNote'));
    await user.type(screen.getByRole('textbox', { name: 'Nickname' }), 'Ken');
    await user.click(screen.getByRole('button', { name: 'Join and Play' }));
    await waitFor(() => expect(onJoined).toHaveBeenCalledOnce());
    expect((await loadClubConnections())[0]?.memberToken).toBe('member-token-secret');
    expect(fetcher.mock.calls.some(([url]) => String(url).endsWith('/join'))).toBe(false);
  });

  it('sends one request for two quick taps', async () => {
    const fetcher = vi.fn().mockImplementation(async (url: string) => {
      if (url.endsWith('/admission')) return reply(ADMISSION);
      if (url.endsWith('/join'))
        return reply(
          {
            status: 'pending',
            club: CLUB,
            request: {
              id: 'jr_one',
              nickname: 'Ken',
              createdAt: DATE,
              expiresAt: '2026-10-30T00:00:00.000Z',
              status: 'pending',
            },
            requestToken: 'request-token-is-secret',
          },
          202,
        );
      return reply({ error: { code: 'not_found', message: 'missing' } }, 404);
    });
    vi.stubGlobal('fetch', fetcher);
    const { onPending } = renderJoin();
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox', { name: 'Nickname' }), 'Ken');
    const button = await screen.findByRole('button', { name: 'Request to join' });
    // Both before React re-renders, as a double tap on a slow device lands.
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(onPending).toHaveBeenCalled());
    expect(fetcher.mock.calls.filter(([url]) => String(url).endsWith('/join'))).toHaveLength(1);
  });

  it('refuses another request rather than dropping a stored receipt', async () => {
    for (let i = 0; i < 10; i++) {
      await savePendingJoin({
        endpoint: `${ORIGIN}/clubs/c_other${i}`,
        requestId: `jr_${i}`,
        requestToken: `request-token-${i}`,
        clubName: `Club ${i}`,
        nickname: 'Ken',
        createdAt: DATE,
        expiresAt: '2026-10-30T00:00:00.000Z',
      });
    }
    const fetcher = vi.fn().mockImplementation(async (url: string) => {
      if (url.endsWith('/admission')) return reply(ADMISSION);
      return reply({ error: { code: 'not_found', message: 'missing' } }, 404);
    });
    vi.stubGlobal('fetch', fetcher);
    const { onPending } = renderJoin();
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox', { name: 'Nickname' }), 'Ken');
    await user.click(await screen.findByRole('button', { name: 'Request to join' }));
    expect(await screen.findByText(t('clubErr_too_many_connections'))).toBeInTheDocument();
    expect(onPending).not.toHaveBeenCalled();
    expect(fetcher.mock.calls.some(([url]) => String(url).endsWith('/join'))).toBe(false);
    expect((await loadPendingJoins()).map((p) => p.requestToken)).toEqual(
      Array.from({ length: 10 }, (_, i) => `request-token-${i}`),
    );
  });
});

describe('the record book with a refused owner key', () => {
  it('clears the cached owner ad benefit', async () => {
    const credential = { origin: ORIGIN, ownerToken: 'owner-secret-0123456789' };
    await saveManagedOwner(credential);
    const benefit: ManagedAdRemovalBenefit = {
      requiredMembers: 50,
      memberCount: 50,
      active: true,
      validUntil: '2099-11-23T00:00:00.000Z',
    };
    expect(await saveVerifiedManagedOwner(credential, benefit)).toBe(true);
    expect((await loadManagedOwner())?.adRemoval?.active).toBe(true);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(reply({ error: { code: 'unauthorized', message: 'no' } }, 401)),
    );
    render(
      <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language: 'en' }}>
        <RecordBookScreen
          managed={{
            origin: ORIGIN,
            token: 'owner-secret-0123456789',
            owner: {
              owner: {
                id: 'o_one',
                plan: 'basic',
                validUntil: benefit.validUntil,
                status: 'active',
              },
              limits: { maxClubs: 3, maxMembersPerClub: 50 },
              clubs: [
                {
                  id: CLUB.id,
                  name: CLUB.name,
                  endpoint: E,
                  createdAt: DATE,
                  memberCount: 50,
                  status: 'ready',
                  visibility: 'private',
                  approvalRequired: true,
                  allowedGameIds: null,
                },
              ],
              benefits: { adRemoval: benefit },
            },
          }}
          onAlbums={vi.fn()}
          onBack={vi.fn()}
        />
      </SettingsProvider>,
    );
    await waitFor(async () => expect((await loadManagedOwner())?.adRemoval).toBeUndefined());
    expect((await loadManagedOwner())?.ownerToken).toBe('owner-secret-0123456789');
  });
});
