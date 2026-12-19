import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../i18n';
import { SettingsProvider } from '@/state/SettingsContext';
import { settingsSchema, STORAGE_KEYS } from '@/storage/schemas';
import { clearLocalData, loadRaw } from '@/storage/repo';
import { loadManagedOwner, saveManagedOwner } from '../storage/connections';
import type { OwnerSpace } from '../api/managed';
import { ManagedScreen } from './ManagedScreen';

vi.mock('@/ui/clubFeatures', () => ({
  MANAGED_CLUB_ORIGIN: 'https://managed.example.com',
  PRIVATE_CLUBS_ENABLED: false,
}));

const ORIGIN = 'https://managed.example.com';
const EXPIRY = '2099-11-23T00:00:00.000Z';
const KEY = 'owner-token-is-secret';
const DATE = '2026-10-23T00:00:00.000Z';
const PAST = '2000-01-01T00:00:00.000Z';
const HOSTING_EXPIRED =
  'Hosting access has expired. Existing records can still be viewed or deleted.';
// clubPassAfter with {members} = TRIAL_CAPACITY.members (the free floor).
const PASS_AFTER =
  'Clubs and records stay after the grace period. Your oldest Club remains free if it has at most 10 members. New matches and results pause in all other Clubs.';
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'X-Club-Api': '1', 'Content-Type': 'application/json' },
  });
const passesUnavailable = () => reply({ error: { code: 'not_found', message: 'missing' } }, 404);
type Answer = (url: string, options: RequestInit) => Response | Promise<Response>;
/**
 * The owner screen reads the pass state after each owner answer it accepts: that read
 * is answered as missing, with a fresh Response each time, and every other request
 * goes to `rest`.
 */
function routed(rest: Answer): ReturnType<typeof vi.fn> {
  return vi.fn((url: string, options: RequestInit) =>
    url.endsWith('/managed/passes')
      ? Promise.resolve(passesUnavailable())
      : Promise.resolve().then(() => rest(url, options)),
  );
}
/** Answers every request but the pass read with the next of `answers`, in order. */
function queued(...answers: Answer[]): ReturnType<typeof vi.fn> {
  let next = 0;
  return routed((url, options) => {
    const answer = answers[next++];
    if (!answer) throw new Error(`unexpected request ${url}`);
    return answer(url, options);
  });
}
/** Lets the replies already given, their bodies and the storage writes land. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));
const callsTo = (fetcher: ReturnType<typeof vi.fn>, path: string) =>
  fetcher.mock.calls.filter(([url]) => String(url).endsWith(path)).length;

function ownerSpace(plan: 'trial' | 'basic', counts: number[] = []): OwnerSpace {
  const validUntil = plan === 'trial' ? null : EXPIRY;
  const memberCount = counts.reduce((sum, count) => sum + count, 0);
  return {
    owner: { id: 'o_one', plan, validUntil, status: 'active' },
    limits: { maxClubs: plan === 'trial' ? 1 : 3, maxMembersPerClub: plan === 'trial' ? 10 : 50 },
    clubs: counts.map((count, index) => ({
      id: `c_${index}`,
      name: `Club ${index}`,
      endpoint: `${ORIGIN}/clubs/c_${index}`,
      createdAt: DATE,
      memberCount: count,
      status: 'ready',
      visibility: 'private',
      approvalRequired: false,
      allowedGameIds: null,
    })),
    benefits: {
      adRemoval: { requiredMembers: 50, memberCount, active: memberCount >= 50, validUntil },
    },
  };
}

/** The same space with another end date and status; an expired owner never has the benefit. */
function withTerm(
  space: OwnerSpace,
  validUntil: string | null,
  status: 'active' | 'expired',
): OwnerSpace {
  space.owner.validUntil = validUntil;
  space.owner.status = status;
  space.benefits.adRemoval.validUntil = validUntil;
  if (status === 'expired') space.benefits.adRemoval.active = false;
  return space;
}

const createdMember = (id: string) => ({
  endpoint: `${ORIGIN}/clubs/${id}`,
  club: { id, name: 'Family', createdAt: DATE },
  member: { id: 'm_one', nickname: 'Ken', role: 'owner', joinedAt: DATE },
  memberToken: 'member-secret',
});

async function fillDraft() {
  const field = await screen.findByRole('textbox', { name: 'Club name' });
  await waitFor(() => expect(field).toBeEnabled());
  fireEvent.change(field, { target: { value: 'Family' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Nickname' }), { target: { value: 'Ken' } });
  return screen.getByRole('button', { name: 'Create a free Club' });
}

function renderOwner() {
  const handlers = {
    onBack: vi.fn(),
    onOpen: vi.fn().mockResolvedValue(undefined),
    onRecords: vi.fn(),
  };
  const view = render(
    <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language: 'en' }}>
      <ManagedScreen origin={ORIGIN} {...handlers} />
    </SettingsProvider>,
  );
  return { ...view, ...handlers };
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('free Trial and owner benefit screen', () => {
  it('Web offers neither free signup nor creation, even to an existing owner with open capacity', async () => {
    vi.stubEnv('MODE', 'web');
    const fetcher = queued(() => reply(ownerSpace('trial')));
    vi.stubGlobal('fetch', fetcher);
    const fresh = renderOwner();
    await settle();
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Create a free Club' })).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
    fresh.unmount();
    await saveManagedOwner({ origin: ORIGIN, ownerToken: KEY });
    renderOwner();
    await screen.findByText('No time limit');
    await settle();
    expect(screen.queryByRole('button', { name: 'Create a Club' })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Club name' })).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(callsTo(fetcher, '/managed/owner')).toBe(1);
  });
  it('does not create a server owner when the device cannot retain its recovery key', async () => {
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage unavailable');
    });
    renderOwner();
    const user = userEvent.setup();
    await user.click(await fillDraft());
    await screen.findByRole('alert');
    expect(write).toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
    expect(await loadManagedOwner()).toBeNull();
  });

  it('starts without an operator key, saves the recovery credential before signup, and creates only one Trial Club', async () => {
    let bootstrapKey = '';
    const fetcher = routed(async (url, options) => {
      if (url.endsWith('/managed/trial')) {
        const saved = await loadManagedOwner();
        expect(saved).toMatchObject({ origin: ORIGIN, pendingTrial: true });
        bootstrapKey = saved!.ownerToken;
        expect(bootstrapKey).toMatch(/^[a-f0-9]{64}$/);
        expect(options.headers).toMatchObject({ Authorization: `Bearer ${bootstrapKey}` });
        return reply(ownerSpace('trial'), 201);
      }
      if (url.endsWith('/managed/clubs'))
        return reply(
          {
            endpoint: `${ORIGIN}/clubs/c_0`,
            club: { id: 'c_0', name: 'Family', createdAt: DATE },
            member: { id: 'm_one', nickname: 'Ken', role: 'owner', joinedAt: DATE },
            memberToken: 'member-secret',
          },
          201,
        );
      if (url.endsWith('/managed/owner')) return reply(ownerSpace('trial', [1]));
      throw new Error('unexpected request');
    });
    vi.stubGlobal('fetch', fetcher);
    const view = renderOwner();
    const user = userEvent.setup();
    const start = await fillDraft();
    expect(fetcher).not.toHaveBeenCalled();
    expect(screen.queryByText('Owner ad removal')).toBeNull();
    await user.click(start);
    await waitFor(() => expect(view.onOpen).toHaveBeenCalledOnce());
    expect(screen.getByText('No time limit')).toBeInTheDocument();
    expect(await loadManagedOwner()).toMatchObject({ ownerToken: bootstrapKey });
    expect((await loadManagedOwner())?.pendingTrial).toBeUndefined();
    // The key travels in the device backup; the screen never shows it (2026-10-25).
    expect(screen.queryByDisplayValue(bootstrapKey)).toBeNull();
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    expect(callsTo(fetcher, '/managed/passes')).toBe(0);
    expect(view.onOpen.mock.calls[0]?.[0]).toMatchObject({
      role: 'owner',
      memberToken: 'member-secret',
    });
    expect(view.onOpen.mock.calls[0]?.[0].autoSend).toBeUndefined();
    expect(screen.getByText('1 of 1 Clubs · 10 members per Club')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create a Club' })).toBeNull();
    expect(fetcher.mock.calls.every(([url]) => !String(url).includes(bootstrapKey))).toBe(true);
  });

  it('uses a single member-authenticated update for the second Club, leaving the first untouched', async () => {
    await saveManagedOwner({ origin: ORIGIN, ownerToken: KEY });
    const basic = ownerSpace('basic', [8]);
    basic.clubs[0]!.visibility = 'public';
    basic.clubs[0]!.allowedGameIds = ['minesweeper'];
    const selected = { visibility: 'public', approvalRequired: true, allowedGameIds: ['sudoku'] };
    const fetcher = queued(
      () => reply(basic),
      () => reply(createdMember('c_1'), 201),
      () => reply(selected),
      () => reply(ownerSpace('basic', [8, 1])),
    );
    vi.stubGlobal('fetch', fetcher);
    const view = renderOwner();
    const user = userEvent.setup();
    const add = await screen.findByRole('button', { name: 'Create Club 2' });
    expect(screen.queryByRole('textbox', { name: 'Club name' })).toBeNull();
    await user.click(add);
    expect(screen.getByRole('heading', { name: 'Create Club 2' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Record book' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Private' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'All supported games' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Public' }));
    expect(screen.getByText(/Anyone can find this Club/)).toBeVisible();
    await user.click(screen.getByRole('checkbox', { name: 'Approve new members automatically' }));
    expect(screen.queryByText(/Anyone can find this Club/)).toBeNull();
    await user.click(screen.getByRole('radio', { name: 'Selected games' }));
    const game = screen.getByRole('checkbox', { name: 'Sudoku' });
    expect(game).not.toBeChecked();
    await user.click(game);
    await user.click(screen.getByRole('radio', { name: 'All supported games' }));
    await user.click(screen.getByRole('radio', { name: 'Selected games' }));
    expect(screen.getByRole('checkbox', { name: 'Sudoku' })).toBeChecked();
    await user.type(screen.getByRole('textbox', { name: 'Club name' }), 'Family');
    await user.type(screen.getByRole('textbox', { name: 'Nickname' }), 'Ken');
    await user.click(screen.getByRole('button', { name: 'Create a Club' }));
    await waitFor(() => expect(view.onOpen).toHaveBeenCalledOnce());
    const updates = fetcher.mock.calls.filter(([, opts]) => opts.method === 'PATCH');
    expect(updates).toHaveLength(1);
    expect(updates[0]![0]).toBe(ORIGIN + '/clubs/c_1/api/v1/settings');
    expect(updates[0]![1].headers.Authorization).toBe('Bearer member-secret');
    expect(JSON.parse(updates[0]![1].body)).toEqual(selected);
    expect(callsTo(fetcher, '/managed/trial')).toBe(0);
    expect(callsTo(fetcher, '/managed/clubs')).toBe(1);
    expect(view.onOpen.mock.calls[0]?.[0]).toMatchObject({
      clubId: 'c_1',
      allowedGameIds: ['sudoku'],
    });
  });

  it('cancelling a new Club does not reuse its public setting or start creation', async () => {
    await saveManagedOwner({ origin: ORIGIN, ownerToken: KEY });
    const fetcher = queued(() => reply(ownerSpace('basic', [2])));
    vi.stubGlobal('fetch', fetcher);
    renderOwner();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Create Club 2' }));
    await user.click(screen.getByRole('radio', { name: 'Public' }));
    await user.type(screen.getByRole('textbox', { name: 'Club name' }), 'Test');
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await user.click(screen.getByRole('button', { name: 'Create Club 2' }));
    expect(screen.getByRole('radio', { name: 'Private' })).toBeChecked();
    expect(screen.getByRole('textbox', { name: 'Club name' })).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Create Club 2' })).toBeEnabled();
    expect(callsTo(fetcher, '/managed/clubs')).toBe(0);
  });

  it('keeps the new Club on a lost settings response and retries only unfinished steps', async () => {
    const fetcher = queued(
      () => reply(ownerSpace('trial'), 201),
      () => reply(createdMember('c_0'), 201),
      () => {
        throw new TypeError('lost');
      },
      () => reply({ visibility: 'private', approvalRequired: true, allowedGameIds: null }),
      () => {
        throw new TypeError('lost');
      },
      () => reply(ownerSpace('trial', [1])),
    );
    vi.stubGlobal('fetch', fetcher);
    const view = renderOwner();
    const user = userEvent.setup();
    const createButton = await fillDraft();
    expect(
      screen.getByRole('checkbox', { name: 'Approve new members automatically' }),
    ).toBeChecked();
    await user.click(screen.getByRole('checkbox', { name: 'Approve new members automatically' }));
    await user.click(createButton);
    await screen.findByText(/The Club has been created/);
    expect(view.onOpen).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Create a free Club' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(callsTo(fetcher, '/managed/owner')).toBe(1));
    expect(view.onOpen).not.toHaveBeenCalled();
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(view.onOpen).toHaveBeenCalledOnce());
    expect(callsTo(fetcher, '/managed/trial')).toBe(1);
    expect(callsTo(fetcher, '/managed/clubs')).toBe(1);
    expect(callsTo(fetcher, '/managed/owner')).toBe(2);
    const patches = fetcher.mock.calls
      .filter(([, opts]) => opts.method === 'PATCH')
      .map(([, opts]) => JSON.parse(opts.body));
    expect(patches).toEqual([{ approvalRequired: true }, { approvalRequired: true }]);
  });

  it('keeps the draft and retries a lost first Club response with the same operation and owner', async () => {
    const fetcher = queued(
      () => reply(ownerSpace('trial'), 201),
      () => {
        throw new TypeError('lost response');
      },
      () =>
        reply(
          {
            endpoint: `${ORIGIN}/clubs/c_0`,
            club: { id: 'c_0', name: 'Family', createdAt: DATE },
            member: { id: 'm_one', nickname: 'Ken', role: 'owner', joinedAt: DATE },
            memberToken: 'member-secret',
          },
          201,
        ),
      () => reply(ownerSpace('trial', [1])),
    );
    vi.stubGlobal('fetch', fetcher);
    const view = renderOwner();
    const user = userEvent.setup();
    const button = await fillDraft();
    await user.click(button);
    await screen.findByText('Could not reach the Club');
    expect(screen.getByRole('textbox', { name: 'Club name' })).toHaveValue('Family');
    expect(screen.getByRole('textbox', { name: 'Nickname' })).toHaveValue('Ken');
    await user.click(screen.getByRole('button', { name: 'Create a Club' }));
    await waitFor(() => expect(view.onOpen).toHaveBeenCalledOnce());
    expect(callsTo(fetcher, '/managed/trial')).toBe(1);
    const creations = fetcher.mock.calls.filter(([url]) => String(url).endsWith('/managed/clubs'));
    expect(creations).toHaveLength(2);
    const [first, second] = creations.map(([, options]) => options);
    expect(first.body).toEqual(second.body);
    expect(JSON.parse(first.body).clientId).toBeTruthy();
    expect(first.headers.Authorization).toBe(second.headers.Authorization);
  });

  it('resumes a lost Trial reply with exactly the saved key, including after reopening the screen', async () => {
    const fetcher = queued(
      () => {
        throw new TypeError('lost response');
      },
      () => reply(ownerSpace('trial')),
      () => reply({ error: { code: 'internal_error' } }, 500),
    );
    vi.stubGlobal('fetch', fetcher);
    const first = renderOwner();
    const user = userEvent.setup();
    await user.click(await fillDraft());
    await screen.findByText('Could not reach the Club');
    const pending = await loadManagedOwner();
    expect(pending?.pendingTrial).toBe(true);
    expect(pending?.adRemoval).toBeUndefined();
    first.unmount();
    renderOwner();
    const resume = await fillDraft();
    expect(fetcher).toHaveBeenCalledOnce();
    await user.click(resume);
    await screen.findByText('0 of 1 Clubs · 10 members per Club');
    // Two Trial signups with the same key, then a failed create and one pass read.
    await waitFor(() =>
      expect(fetcher.mock.calls.map(([url]) => String(url).slice(ORIGIN.length))).toEqual([
        '/api/v1/managed/trial',
        '/api/v1/managed/trial',
        '/api/v1/managed/clubs',
        '/api/v1/managed/passes',
      ]),
    );
    for (const [, options] of fetcher.mock.calls)
      expect(options.headers.Authorization).toBe(`Bearer ${pending!.ownerToken}`);
    expect((await loadManagedOwner())?.pendingTrial).toBeUndefined();
  });

  it('never recreates a Trial key or benefit from a reply after leaving and resetting local data', async () => {
    let resolve!: (response: Response) => void;
    const response = new Promise<Response>((done) => {
      resolve = done;
    });
    const fetcher = routed(() => response);
    vi.stubGlobal('fetch', fetcher);
    const view = renderOwner();
    const user = userEvent.setup();
    await user.click(await fillDraft());
    await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
    expect((await loadManagedOwner())?.pendingTrial).toBe(true);
    view.unmount();
    await clearLocalData([STORAGE_KEYS.club]);
    await act(async () => {
      resolve(reply(ownerSpace('trial')));
      await response;
    });
    expect(await loadRaw(STORAGE_KEYS.club)).toBeNull();
    expect(await loadManagedOwner()).toBeNull();
  });

  it('shows combined progress across Clubs and applies 49 → 50 → 49 only when explicitly reloaded', async () => {
    await saveManagedOwner({ origin: ORIGIN, ownerToken: KEY });
    const fetcher = queued(
      () => reply(ownerSpace('basic', [25, 24])),
      () => reply(ownerSpace('basic', [25, 25])),
      () => reply(ownerSpace('basic', [24, 25])),
    );
    vi.stubGlobal('fetch', fetcher);
    renderOwner();
    const user = userEvent.setup();
    const summary = await screen.findByText('Owner ad removal');
    expect(summary.closest('details')).not.toHaveAttribute('open');
    await user.click(summary);
    expect(summary.closest('details')).toHaveAttribute('open');
    await screen.findByText('49 / 50 members');
    expect(screen.getByText('2 of 3 Clubs · 50 members per Club')).toBeInTheDocument();
    expect(screen.getByText('This benefit is not active.')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Owner ad removal' })).toHaveAttribute(
      'value',
      '49',
    );
    expect(callsTo(fetcher, '/managed/owner')).toBe(1);
    expect(fetcher.mock.calls.length - callsTo(fetcher, '/managed/passes')).toBe(1);
    // One pass read per owner read, once the replies have landed.
    await settle();
    expect(callsTo(fetcher, '/managed/passes')).toBe(1);
    expect((await loadManagedOwner())?.adRemoval).toMatchObject({ memberCount: 49, active: false });
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    await screen.findByText('50 / 50 members');
    expect(screen.getByText('Ads are hidden on this device.')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '50 / 50 members');
    expect((await loadManagedOwner())?.adRemoval).toMatchObject({ memberCount: 50, active: true });
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    await screen.findByText('49 / 50 members');
    expect(screen.getByText('This benefit is not active.')).toBeInTheDocument();
    expect((await loadManagedOwner())?.adRemoval).toMatchObject({ memberCount: 49, active: false });
    expect(callsTo(fetcher, '/managed/owner')).toBe(3);
    expect(fetcher.mock.calls.length - callsTo(fetcher, '/managed/passes')).toBe(3);
    await settle();
    expect(callsTo(fetcher, '/managed/passes')).toBe(3);
  });

  it('keeps 50-member progress visible when a Basic expires, with the benefit inactive and the floor explained', async () => {
    const expired = ownerSpace('basic', [25, 25]);
    expired.owner.status = 'expired';
    expired.benefits.adRemoval.active = false;
    await saveManagedOwner({ origin: ORIGIN, ownerToken: KEY });
    vi.stubGlobal(
      'fetch',
      routed(() => reply(expired)),
    );
    renderOwner();
    await screen.findByText('50 / 50 members');
    expect(screen.getByText('This benefit is not active.')).toBeInTheDocument();
    // chapter 9 「期限が過ぎたあと」: the floor is told, not the 3 × 50 the wire still carries.
    expect(screen.getByText(PASS_AFTER)).toBeInTheDocument();
    expect(screen.queryByText('2 of 3 Clubs · 50 members per Club')).toBeNull();
    expect(screen.queryByText(HOSTING_EXPIRED)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Create a Club' })).toBeNull();
    expect((await loadManagedOwner())?.adRemoval?.active).toBe(false);
  });

  it('does not display an active benefit after its verified expiry has passed locally', async () => {
    const expired = ownerSpace('basic', [50]);
    expired.owner.validUntil = '2000-01-01T00:00:00.000Z';
    expired.benefits.adRemoval.validUntil = expired.owner.validUntil;
    await saveManagedOwner({ origin: ORIGIN, ownerToken: KEY });
    vi.stubGlobal(
      'fetch',
      routed(() => reply(expired)),
    );
    renderOwner();
    await screen.findByText('50 / 50 members');
    expect(screen.getByText('This benefit is not active.')).toBeInTheDocument();
    expect(screen.queryByText('Ads are hidden on this device.')).toBeNull();
    // The device clock alone ends a Basic too: the same card as the server's 'expired'.
    expect(screen.getByText(PASS_AFTER)).toBeInTheDocument();
    expect(screen.queryByText('1 of 3 Clubs · 50 members per Club')).toBeNull();
    expect(screen.queryByText(HOSTING_EXPIRED)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Create a Club' })).toBeNull();
  });

  it('clears the matching benefit when opening an owned Club returns unauthorized', async () => {
    await saveManagedOwner({ origin: ORIGIN, ownerToken: KEY });
    const fetcher = queued(
      () => reply(ownerSpace('basic', [50])),
      () => reply({ error: { code: 'unauthorized', message: 'revoked' } }, 401),
    );
    vi.stubGlobal('fetch', fetcher);
    renderOwner();
    const user = userEvent.setup();
    await screen.findByText('Ads are hidden on this device.');
    await user.click(screen.getByRole('button', { name: /Club 0/ }));
    await screen.findByText('This owner key is not valid.');
    expect((await loadManagedOwner())?.adRemoval).toBeUndefined();
    expect(screen.queryByText('Ads are hidden on this device.')).toBeNull();
  });

  it('keeps the verified benefit on a temporary network failure but clears it after an explicit unauthorized response', async () => {
    await saveManagedOwner({ origin: ORIGIN, ownerToken: KEY });
    const fetcher = queued(
      () => reply(ownerSpace('basic', [50])),
      () => {
        throw new TypeError('offline');
      },
      () => reply({ error: { code: 'unauthorized', message: 'revoked' } }, 401),
    );
    vi.stubGlobal('fetch', fetcher);
    renderOwner();
    const user = userEvent.setup();
    await screen.findByText('Ads are hidden on this device.');
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    await screen.findByText('Could not reach the Club');
    expect((await loadManagedOwner())?.adRemoval?.active).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    await screen.findByText('This owner key is not valid.');
    expect((await loadManagedOwner())?.adRemoval).toBeUndefined();
    expect(screen.queryByText('Ads are hidden on this device.')).toBeNull();
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    expect((await loadManagedOwner())?.ownerToken).toBe(KEY);
  });

  it('uses the restored credential on reopening without ever asking for a key', async () => {
    const reissued = 'c'.repeat(64);
    await saveManagedOwner({ origin: ORIGIN, ownerToken: KEY });
    const fetcher = routed((_url, options) => {
      const auth = (options.headers as Record<string, string>).Authorization;
      return auth === `Bearer ${reissued}`
        ? reply(ownerSpace('basic', [1]))
        : reply({ error: { code: 'unauthorized', message: 'rotated' } }, 401);
    });
    vi.stubGlobal('fetch', fetcher);
    const view = renderOwner();
    await screen.findByText('This owner key is not valid.');
    expect(screen.queryByRole('button', { name: 'Reload' })).toBeNull();
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    view.unmount();
    await saveManagedOwner({ origin: ORIGIN, ownerToken: reissued });
    renderOwner();
    await screen.findByText('1 of 3 Clubs · 50 members per Club');
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    expect((await loadManagedOwner())?.ownerToken).toBe(reissued);
  });

  it('keeps a rejected Trial bootstrap credential for recovery instead of silently creating another owner', async () => {
    const key = 'b'.repeat(64);
    await saveManagedOwner({ origin: ORIGIN, ownerToken: key, pendingTrial: true });
    const fetcher = routed(() =>
      reply({ error: { code: 'unauthorized', message: 'revoked' } }, 401),
    );
    vi.stubGlobal('fetch', fetcher);
    renderOwner();
    const user = userEvent.setup();
    const resume = await fillDraft();
    await user.click(resume);
    await screen.findByText('This owner key is not valid.');
    expect((await loadManagedOwner())?.ownerToken).toBe(key);
    expect(screen.queryByRole('button', { name: 'Create a free Club' })).toBeNull();
    expect(fetcher).toHaveBeenCalledOnce();
  });
});

describe('the owner card: plan name, an ended term and the free floor (managed-clubs.md chapter 9)', () => {
  const endDate = (validUntil: string) =>
    `End date: ${new Date(validUntil).toLocaleDateString('en')}`;
  const showOwner = async (space: OwnerSpace) => {
    await saveManagedOwner({ origin: ORIGIN, ownerToken: KEY });
    const fetcher = routed(() => reply(space));
    vi.stubGlobal('fetch', fetcher);
    const view = renderOwner();
    // Only the loaded card has a date line; a Reload button also shows while the read is in flight.
    await screen.findByText(/^End date: |^No time limit$/);
    return { ...view, fetcher };
  };

  it('names a Basic plan with its own key', async () => {
    await showOwner(ownerSpace('basic', [1]));
    expect(screen.getByRole('heading', { name: 'Basic' })).toBeInTheDocument();
  });

  it('takes the Basic heading from the catalog, not a literal', () => {
    // en and ja both say "Basic", so a render cannot tell t() from a literal: read the source.
    const source = readFileSync(
      resolve(dirname(fileURLToPath(import.meta.url)), 'ManagedScreen.tsx'),
      'utf8',
    );
    expect(source).toContain("t('clubBasicPlan')");
    expect(source).not.toMatch(/['"`]Basic['"`]|>\s*Basic\s*</);
  });

  // [case, space, capacity line or null, note line or null, date line]
  it.each<[string, () => OwnerSpace, string | null, string | null, string]>([
    [
      'a Trial without an end',
      () => ownerSpace('trial'),
      '0 of 1 Clubs · 10 members per Club',
      null,
      'No time limit',
    ],
    [
      'a dated active Trial',
      () => withTerm(ownerSpace('trial'), EXPIRY, 'active'),
      '0 of 1 Clubs · 10 members per Club',
      null,
      endDate(EXPIRY),
    ],
    [
      'a dated Trial stopped by the operator',
      () => withTerm(ownerSpace('trial'), PAST, 'expired'),
      '0 of 1 Clubs · 10 members per Club',
      HOSTING_EXPIRED,
      endDate(PAST),
    ],
    [
      'an active Basic',
      () => ownerSpace('basic', [1]),
      '1 of 3 Clubs · 50 members per Club',
      null,
      endDate(EXPIRY),
    ],
    [
      'a Basic the server reports expired',
      () => withTerm(ownerSpace('basic', [1]), EXPIRY, 'expired'),
      null,
      PASS_AFTER,
      endDate(EXPIRY),
    ],
    [
      'a Basic past its end on the device clock',
      () => withTerm(ownerSpace('basic', [1]), PAST, 'active'),
      null,
      PASS_AFTER,
      endDate(PAST),
    ],
  ])('shows %s as the R2 table says', async (_case, space, capacity, note, date) => {
    await showOwner(space());
    for (const line of ['0 of 1 Clubs · 10 members per Club', '1 of 3 Clubs · 50 members per Club'])
      expect(screen.queryByText(line) !== null).toBe(line === capacity);
    for (const line of [HOSTING_EXPIRED, PASS_AFTER])
      expect(screen.queryByText(line) !== null).toBe(line === note);
    expect(screen.getByText(date)).toBeInTheDocument();
  });

  // [case, create form offered, space]; R3: active below the limit, or an ended Basic with no Club.
  it.each<[string, boolean, () => OwnerSpace]>([
    // The server's status counts even when the device clock still says active.
    [
      'an expired Basic with no Club, device clock behind',
      true,
      () => withTerm(ownerSpace('basic'), EXPIRY, 'expired'),
    ],
    [
      'a Basic past its end on the device clock, with no Club',
      true,
      () => withTerm(ownerSpace('basic'), PAST, 'active'),
    ],
    [
      'an expired Basic that has one Club',
      false,
      () => withTerm(ownerSpace('basic', [1]), EXPIRY, 'expired'),
    ],
    [
      'a Basic past its end on the device clock, with one Club',
      false,
      () => withTerm(ownerSpace('basic', [1]), PAST, 'active'),
    ],
    ['a stopped Trial with no Club', false, () => withTerm(ownerSpace('trial'), PAST, 'expired')],
    ['an active Basic below its limit', true, () => ownerSpace('basic', [1, 2])],
    ['an active Basic at its limit', false, () => ownerSpace('basic', [1, 2, 3])],
  ])('for %s, the create form is offered: %s', async (_case, offered, space) => {
    const owner = space();
    await showOwner(owner);
    if (offered && owner.clubs.length) {
      await userEvent
        .setup()
        .click(screen.getByRole('button', { name: `Create Club ${owner.clubs.length + 1}` }));
    }
    expect(screen.queryByRole('button', { name: 'Create a Club' }) !== null).toBe(offered);
    if (!offered) expect(screen.queryByRole('button', { name: /^Create Club [234]/ })).toBeNull();
  });

  it('creates the floor Club of an expired Basic through POST /managed/clubs', async () => {
    await saveManagedOwner({ origin: ORIGIN, ownerToken: KEY });
    let created = false;
    const fetcher = routed((url, options) => {
      if (url.endsWith('/managed/clubs') && options.method === 'POST') {
        created = true;
        return reply(
          {
            endpoint: `${ORIGIN}/clubs/c_0`,
            club: { id: 'c_0', name: 'Family', createdAt: DATE },
            member: { id: 'm_one', nickname: 'Ken', role: 'owner', joinedAt: DATE },
            memberToken: 'member-secret',
          },
          201,
        );
      }
      if (url.endsWith('/managed/owner'))
        return reply(withTerm(ownerSpace('basic', created ? [1] : []), EXPIRY, 'expired'));
      throw new Error('unexpected request');
    });
    vi.stubGlobal('fetch', fetcher);
    const view = renderOwner();
    const user = userEvent.setup();
    await screen.findByText(PASS_AFTER);
    fireEvent.change(screen.getByRole('textbox', { name: 'Club name' }), {
      target: { value: 'Family' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Nickname' }), {
      target: { value: 'Ken' },
    });
    await user.click(screen.getByRole('button', { name: 'Create a Club' }));
    await waitFor(() => expect(view.onOpen).toHaveBeenCalledOnce());
    expect(
      fetcher.mock.calls.some(
        ([url, options]) =>
          String(url) === `${ORIGIN}/api/v1/managed/clubs` &&
          (options as RequestInit).method === 'POST',
      ),
    ).toBe(true);
    // The floor holds one Club: once it exists, the form is gone.
    expect(screen.queryByRole('button', { name: 'Create a Club' })).toBeNull();
  });

  it('shows a server refusal of the floor create as the hosting-expired error', async () => {
    // A server without the floor answers subscription_inactive (spec R3 and §0).
    await saveManagedOwner({ origin: ORIGIN, ownerToken: KEY });
    const fetcher = routed((url, options) => {
      if (url.endsWith('/managed/clubs') && options.method === 'POST')
        return reply({ error: { code: 'subscription_inactive', message: 'renewable' } }, 403);
      if (url.endsWith('/managed/owner'))
        return reply(withTerm(ownerSpace('basic'), EXPIRY, 'expired'));
      throw new Error('unexpected request');
    });
    vi.stubGlobal('fetch', fetcher);
    const view = renderOwner();
    const user = userEvent.setup();
    await screen.findByText(PASS_AFTER);
    fireEvent.change(screen.getByRole('textbox', { name: 'Club name' }), {
      target: { value: 'Family' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Nickname' }), {
      target: { value: 'Ken' },
    });
    await user.click(screen.getByRole('button', { name: 'Create a Club' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(HOSTING_EXPIRED);
    expect(view.onOpen).not.toHaveBeenCalled();
  });
});
