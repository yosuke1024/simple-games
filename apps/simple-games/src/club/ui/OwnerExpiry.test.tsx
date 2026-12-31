/**
 * The owner's expiry notice (managed-clubs.md chapter 9 「期限のお知らせ」): on the
 * owner card it takes the end-date line's place inside the window; outside the owner
 * screen it is one row on the first Club House screen and at the top of a Club this
 * device owns on the official Managed service, dated by the device copy of the
 * owner state and read again whenever a write of the stored owner is read back.
 */
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../i18n';
import { SettingsProvider } from '@/state/SettingsContext';
import { settingsSchema, type ClubConnection, type LanguageSetting } from '@/storage/schemas';
import type { ClubRootProps } from '@/ui/clubBridge';
import type { OnlineClient } from '../online/api';
import type { OnlineModel } from '../online/useOnline';
import type { OwnerSpace } from '../api/managed';
import {
  addClubConnection,
  loadManagedOwner,
  replaceManagedOwnerIfUnchanged,
  saveManagedOwner,
  saveVerifiedManagedOwner,
  snapshotManagedOwner,
} from '../storage/connections';
import { formatEndDate } from '../pass/notice';
import { ClubRoot } from './ClubRoot';
import { ManagedScreen } from './ManagedScreen';
import { OwnerExpiryLine } from './OwnerExpiryLine';

const flags = vi.hoisted(() => ({
  origin: 'https://managed.example.com' as string | null,
  online: false,
}));
vi.mock('@/ui/clubFeatures', () => ({
  PRIVATE_CLUBS_ENABLED: false,
  get MANAGED_CLUB_ORIGIN() {
    return flags.origin;
  },
}));
// Online play is switched per test; its screens are stand-ins that show where
// ClubRoot puts the notice. The real Play screen is rendered on its own below.
vi.mock('../online/api', async (original) => ({
  ...(await original<typeof import('../online/api')>()),
  onlineAvailable: () => flags.online,
}));
vi.mock('../online/useOnline', async (original) => ({
  ...(await original<typeof import('../online/useOnline')>()),
  useOnline: () => ({}),
}));
vi.mock('../online/OnlineScreens', async (original) => ({
  ...(await original<typeof import('../online/OnlineScreens')>()),
  OnlineBalance: () => <span>Shared balance</span>,
  OnlineTabs: () => <span>Tabs</span>,
  OnlineClubScreen: ({
    connection,
    expiryNotice,
  }: {
    connection: ClubConnection;
    expiryNotice?: React.ReactNode;
  }) => (
    <>
      <h2>Play: {connection.clubName}</h2>
      {expiryNotice}
    </>
  ),
}));

const ORIGIN = 'https://managed.example.com';
const KEY = 'owner-token-is-secret';
const DAY = 86_400_000;
const DATE = '2026-10-23T00:00:00.000Z';
const HOSTING_EXPIRED =
  'Hosting access has expired. Existing records can still be viewed or deleted.';
const PASS_AFTER =
  'Clubs and records stay after the grace period. Your oldest Club remains free if it has at most 10 members. New matches and results pause in all other Clubs.';

const at = (offset: number) => new Date(Date.now() + offset).toISOString();
const endsOn = (iso: string) => `Your plan’s term ends on ${formatEndDate(iso, 'en')}.`;
const endedOn = (iso: string) => `Your plan’s term ended on ${formatEndDate(iso, 'en')}.`;
const endDate = (iso: string) => `End date: ${formatEndDate(iso, 'en')}`;
const NOTICE = /^Your plan’s term (ends|ended) on /;

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'X-Club-Api': '1', 'Content-Type': 'application/json' },
  });
const passesUnavailable = () => reply({ error: { code: 'not_found', message: 'missing' } }, 404);
const unauthorized = () => reply({ error: { code: 'unauthorized', message: 'revoked' } }, 401);

function space(
  plan: 'trial' | 'basic',
  validUntil: string | null,
  status: 'active' | 'expired' = 'active',
  clubs = 0,
): OwnerSpace {
  return {
    owner: { id: 'o_one', plan, validUntil, status },
    limits: { maxClubs: plan === 'trial' ? 1 : 3, maxMembersPerClub: plan === 'trial' ? 10 : 50 },
    clubs: Array.from({ length: clubs }, (_, index) => ({
      id: `c_${index}`,
      name: `Club ${index}`,
      endpoint: `${ORIGIN}/clubs/c_${index}`,
      createdAt: DATE,
      memberCount: 3,
      status: 'ready' as const,
      visibility: 'private' as const,
      approvalRequired: false,
      allowedGameIds: null,
    })),
    benefits: {
      adRemoval: { requiredMembers: 50, memberCount: 3 * clubs, active: false, validUntil },
    },
  };
}

/** The device copy as the owner screen leaves it after reading the owner. */
async function saveCopy(validUntil: string | null) {
  await saveManagedOwner({ origin: ORIGIN, ownerToken: KEY });
  const saved = await saveVerifiedManagedOwner(
    { origin: ORIGIN, ownerToken: KEY },
    { requiredMembers: 50, memberCount: 3, active: false, validUntil },
  );
  expect(saved).toBe(true);
}

function connection(
  name: string,
  role: 'owner' | 'member',
  endpoint = `${ORIGIN}/clubs/${name.toLowerCase()}`,
): ClubConnection {
  return {
    endpoint,
    clubId: name.toLowerCase(),
    clubName: name,
    memberId: `m_${name.toLowerCase()}`,
    memberToken: 'member-secret',
    nickname: 'Ken',
    role,
    joinedAt: DATE,
    autoSend: true,
  };
}

/**
 * Routes on the URL. The owner screen's reads answer from `owner` / `connect`;
 * `/managed/passes` is answered as missing; a Club's own reads never answer, so a
 * notice that shows cannot have waited for them.
 */
function routeFetch(
  routes: {
    owner?: () => Response | Promise<Response>;
    connect?: () => Response | Promise<Response>;
  } = {},
): ReturnType<typeof vi.fn> {
  const fetcher = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/managed/passes')) return Promise.resolve(passesUnavailable());
    if (url.endsWith('/managed/owner') && routes.owner) return Promise.resolve(routes.owner());
    if (url.endsWith('/connect') && routes.connect) return Promise.resolve(routes.connect());
    return new Promise<Response>(() => undefined);
  });
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}

/** Lets the replies already given, their bodies and the storage writes land. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

function renderRoot(props: Partial<ClubRootProps> = {}, language: LanguageSetting = 'en') {
  return render(
    <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language }}>
      <ClubRoot
        entry="home"
        onBack={vi.fn()}
        onPlayChallenge={vi.fn()}
        onConnectionsChanged={vi.fn()}
        {...props}
      />
    </SettingsProvider>,
  );
}

function renderOwner(language: LanguageSetting = 'en') {
  return render(
    <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language }}>
      <ManagedScreen
        origin={ORIGIN}
        onBack={vi.fn()}
        onOpen={vi.fn().mockResolvedValue(undefined)}
        onRecords={vi.fn()}
      />
    </SettingsProvider>,
  );
}

const noticeRows = () => screen.queryAllByRole('button', { name: NOTICE });

beforeEach(() => {
  localStorage.clear();
  flags.origin = ORIGIN;
  flags.online = false;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('the owner card (place 3)', () => {
  const showOwner = async (owner: OwnerSpace) => {
    await saveManagedOwner({ origin: ORIGIN, ownerToken: KEY });
    routeFetch({ owner: () => reply(owner) });
    renderOwner();
    await screen.findByText(/^End date: |^No time limit$|^Your plan’s term /);
  };

  // [case, space, the date line, the note line or null]
  it.each<[string, () => OwnerSpace, () => string, string | null]>([
    [
      'a Basic ending in 10 days',
      () => space('basic', at(10 * DAY)),
      () => endsOn(at(10 * DAY)),
      null,
    ],
    [
      'a Basic that ended 10 days ago',
      () => space('basic', at(-10 * DAY), 'expired'),
      () => endedOn(at(-10 * DAY)),
      PASS_AFTER,
    ],
    [
      'a Basic ending in 40 days',
      () => space('basic', at(40 * DAY)),
      () => endDate(at(40 * DAY)),
      null,
    ],
    [
      'a Basic that ended 40 days ago',
      () => space('basic', at(-40 * DAY), 'expired'),
      () => endDate(at(-40 * DAY)),
      PASS_AFTER,
    ],
    [
      'a dated active Trial ending in 10 days',
      () => space('trial', at(10 * DAY)),
      () => endsOn(at(10 * DAY)),
      null,
    ],
    [
      'a Trial the operator stopped 10 days ago',
      () => space('trial', at(-10 * DAY), 'expired'),
      () => endedOn(at(-10 * DAY)),
      HOSTING_EXPIRED,
    ],
    ['a Trial without an end', () => space('trial', null), () => 'No time limit', null],
  ])('shows %s with the right date line', async (_case, owner, line, note) => {
    // Pinned so the dates the fixture and the expectation compute are the same day.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-06-15T12:00:00.000Z'));
    await showOwner(owner());
    expect(screen.getByText(line())).toBeInTheDocument();
    const inWindow = NOTICE.test(line());
    // One date line, said one way: the notice replaces "End date:" inside the window.
    expect(screen.queryByText(/^End date: /) !== null).toBe(line().startsWith('End date: '));
    expect(screen.queryAllByText(NOTICE)).toHaveLength(inWindow ? 1 : 0);
    // Already on the owner screen: plain text, no entry.
    expect(noticeRows()).toHaveLength(0);
    for (const text of [PASS_AFTER, HOSTING_EXPIRED])
      expect(screen.queryByText(text) !== null).toBe(text === note);
  });

  const END = Date.parse('2027-03-01T00:00:00.000Z');
  const END_ISO = new Date(END).toISOString();
  it.each<[string, number, string]>([
    ['exactly 30 days before the end', END - 30 * DAY, endsOn(END_ISO)],
    ['one millisecond earlier', END - 30 * DAY - 1, endDate(END_ISO)],
    ['one millisecond before 30 days after the end', END + 30 * DAY - 1, endedOn(END_ISO)],
    ['exactly 30 days after the end', END + 30 * DAY, endDate(END_ISO)],
  ])('at %s shows "%s"', async (_case, now, line) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now);
    await showOwner(space('basic', END_ISO, now >= END ? 'expired' : 'active'));
    expect(screen.getByText(line)).toBeInTheDocument();
  });

  it('writes the date in the app’s language, not in US English', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-06-15T12:00:00.000Z'));
    const end = at(40 * DAY);
    // The check is only worth having where the two formats differ.
    expect(formatEndDate(end, 'ja')).not.toBe(formatEndDate(end, 'en-US'));
    await saveManagedOwner({ origin: ORIGIN, ownerToken: KEY });
    routeFetch({ owner: () => reply(space('basic', end)) });
    renderOwner('ja');
    expect(await screen.findByText(`期限：${formatEndDate(end, 'ja')}`)).toBeInTheDocument();
  });
});

describe('the owner card when the server and the device clock disagree', () => {
  it('says the term ended when the server stopped the plan before the device clock reached the end', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-06-15T12:00:00.000Z'));
    const end = at(10 * DAY);
    await saveManagedOwner({ origin: ORIGIN, ownerToken: KEY });
    routeFetch({ owner: () => reply(space('trial', end, 'expired')) });
    renderOwner();
    expect(await screen.findByText(endedOn(end))).toBeInTheDocument();
    expect(screen.queryByText(endsOn(end))).toBeNull();
    expect(screen.getByText(HOSTING_EXPIRED)).toBeInTheDocument();
  });
});

describe('the row itself', () => {
  it('is one row button whose label is the sentence: no close button, no colour', async () => {
    const onOpen = vi.fn();
    const { container } = render(<OwnerExpiryLine text="The sentence." onOpen={onOpen} />);
    // The whole shape the canon names: one element, one button, the sentence and a chevron.
    expect(container.children).toHaveLength(1);
    const row = container.firstElementChild as HTMLElement;
    expect(row.tagName).toBe('BUTTON');
    expect(row.className).toBe('settings-row club-line');
    expect(container.querySelectorAll('button')).toHaveLength(1);
    expect(container.querySelectorAll('[aria-label]')).toHaveLength(0);
    expect(row.textContent).toBe('The sentence.');
    expect(screen.getByRole('button', { name: 'The sentence.' })).toBe(row);
    // The chevron is decoration: hidden from assistive technology, so the row reads
    // as the sentence alone.
    const parts = [...row.children];
    expect(parts).toHaveLength(2);
    expect(parts[0]!.textContent).toBe('The sentence.');
    expect(parts[0]!.getAttribute('aria-hidden')).toBeNull();
    expect(parts[1]!.getAttribute('aria-hidden')).toBe('true');
    await userEvent.setup().click(row);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});

describe('the notice outside the owner screen (places 1 and 2)', () => {
  const END = at(10 * DAY);

  it('shows on Discover with no Club, and the row opens the owner screen', async () => {
    await saveCopy(END);
    const fetcher = routeFetch({ owner: () => reply(space('basic', END)) });
    renderRoot();
    const row = await screen.findByRole('button', { name: endsOn(END) });
    expect(screen.getByRole('heading', { name: 'Play together' })).toBeInTheDocument();
    // The plain row, with no urgency class and no button of its own beside it.
    expect(row.className).toBe('settings-row club-line');
    expect(row.nextElementSibling?.tagName).not.toBe('BUTTON');
    // One entry: the row itself. No second "Owner space" button, no dialog.
    expect(screen.getAllByRole('button', { name: 'Owner space' })).toHaveLength(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    // Read from the device copy: the first screen asks the server nothing, even once
    // pending effects have run.
    await settle();
    expect(fetcher).not.toHaveBeenCalled();
    await userEvent.setup().click(row);
    expect(await screen.findByRole('heading', { name: 'Owner space' })).toBeInTheDocument();
  });

  it('writes the date in the app’s language, not in US English', async () => {
    expect(formatEndDate(END, 'ja')).not.toBe(formatEndDate(END, 'en-US'));
    await saveCopy(END);
    routeFetch();
    renderRoot({}, 'ja');
    expect(
      await screen.findByRole('button', {
        name: `プランの期間は ${formatEndDate(END, 'ja')} に終わります。`,
      }),
    ).toBeInTheDocument();
  });

  it('says the term ended once the end date has passed', async () => {
    const ended = at(-10 * DAY);
    await saveCopy(ended);
    routeFetch();
    renderRoot();
    expect(await screen.findByRole('button', { name: endedOn(ended) })).toBeInTheDocument();
  });

  it('shows on All Clubs', async () => {
    await saveCopy(END);
    await addClubConnection(connection('Family', 'member'));
    await addClubConnection(connection('Friends', 'member'));
    routeFetch();
    renderRoot();
    await screen.findByRole('button', { name: 'Family' });
    expect(screen.getByRole('button', { name: endsOn(END) })).toBeInTheDocument();
  });

  // The first screen is the device's, not the Club's: the only Club shows the owner's
  // Managed notice whatever its role and whatever server it is on.
  it.each<[string, () => ClubConnection]>([
    ['a member-role Managed Club', () => connection('Family', 'member')],
    ['a self-hosted Club', () => connection('Family', 'member', 'https://club.example.com')],
  ])('shows on the only Club when it is %s, before its lists answer', async (_case, only) => {
    await saveCopy(END);
    await addClubConnection(only());
    routeFetch();
    renderRoot();
    await screen.findByRole('heading', { name: 'Family' });
    expect(screen.getByRole('button', { name: endsOn(END) })).toBeInTheDocument();
  });

  it('an invite to a Club already joined shows it only where the first screen would', async () => {
    await saveCopy(END);
    await addClubConnection(connection('Owned', 'owner'));
    await addClubConnection(connection('Joined', 'member'));
    await addClubConnection(connection('Other', 'member'));
    routeFetch();
    const invite = (name: string) => ({
      endpoint: `${ORIGIN}/clubs/${name}`,
      token: 'a'.repeat(22),
    });
    // The door opens that Club alone, but with three Clubs it is not the first screen.
    const joined = renderRoot({ entry: 'invite', invite: invite('joined') });
    await screen.findByRole('heading', { name: 'Joined' });
    expect(noticeRows()).toHaveLength(0);
    joined.unmount();
    // A Club this device owns shows it at any depth, by any door.
    renderRoot({ entry: 'invite', invite: invite('owned') });
    await screen.findByRole('heading', { name: 'Owned' });
    expect(noticeRows()).toHaveLength(1);
  });

  it('an invite to the only Club, already joined, opens the first screen', async () => {
    await saveCopy(END);
    await addClubConnection(connection('Joined', 'member'));
    routeFetch();
    renderRoot({
      entry: 'invite',
      invite: { endpoint: `${ORIGIN}/clubs/joined`, token: 'a'.repeat(22) },
    });
    await screen.findByRole('heading', { name: 'Joined' });
    expect(noticeRows()).toHaveLength(1);
  });

  it('shows at the top of an owned Managed Club opened from All Clubs, and only there', async () => {
    await saveCopy(END);
    await addClubConnection(connection('Owned', 'owner'));
    await addClubConnection(connection('Joined', 'member'));
    await addClubConnection(connection('Elsewhere', 'owner', 'https://other.example.com/clubs/x'));
    // A host that only starts with the Managed origin, and the origin itself outside /clubs/.
    await addClubConnection(
      connection('Lookalike', 'owner', 'https://managed.example.com.evil/clubs/x'),
    );
    await addClubConnection(connection('Outside', 'owner', ORIGIN));
    routeFetch();
    renderRoot();
    const user = userEvent.setup();
    const back = () => user.click(screen.getByRole('button', { name: 'Back' }));

    await user.click(await screen.findByRole('button', { name: 'Owned' }));
    await screen.findByRole('heading', { name: 'Owned' });
    // The Club's lists never answered: the row does not wait for them.
    expect(screen.queryByRole('button', { name: /^Members/ })).toBeNull();
    expect(screen.getByRole('button', { name: endsOn(END) })).toBeInTheDocument();

    await back();
    await user.click(await screen.findByRole('button', { name: 'Joined' }));
    await screen.findByRole('heading', { name: 'Joined' });
    expect(noticeRows()).toHaveLength(0);

    for (const name of ['Elsewhere', 'Lookalike', 'Outside']) {
      await back();
      await user.click(await screen.findByRole('button', { name }));
      await screen.findByRole('heading', { name });
      expect(noticeRows()).toHaveLength(0);
    }
  });

  it('shows nowhere when no Managed service is configured', async () => {
    await saveCopy(END);
    flags.origin = null;
    routeFetch();
    renderRoot();
    await screen.findByRole('heading', { name: 'Play together' });
    expect(noticeRows()).toHaveLength(0);
  });

  it.each<[string, () => Promise<void>]>([
    ['no copy', async () => undefined],
    ['a Trial without an end', () => saveCopy(null)],
    // The stored shape of an unanswered Trial signup carries no date (the schema drops
    // it); the pendingTrial guard itself is pinned in notice.test.ts.
    [
      'the stored copy of an unanswered Trial signup (no date)',
      () => saveManagedOwner({ origin: ORIGIN, ownerToken: KEY, pendingTrial: true }),
    ],
    ['an end 40 days away', () => saveCopy(at(40 * DAY))],
    ['an end 40 days ago', () => saveCopy(at(-40 * DAY))],
  ])('shows nothing for %s', async (_case, seed) => {
    await seed();
    routeFetch();
    renderRoot();
    await screen.findByRole('heading', { name: 'Play together' });
    expect(noticeRows()).toHaveLength(0);
  });

  it('shows nothing on a Discover pushed over a Club by a door', async () => {
    await saveCopy(END);
    await addClubConnection(connection('Family', 'member'));
    routeFetch();
    renderRoot({ entry: 'join' });
    await screen.findByRole('heading', { name: 'Play together' });
    expect(noticeRows()).toHaveLength(0);
  });

  // Back from a door's pushed step leaves the first screen as the only step of the
  // stack, so the notice shows there (the canon's place 1).
  it('shows on the first screen after Back from a door’s pushed step', async () => {
    await saveCopy(END);
    await addClubConnection(connection('Family', 'member'));
    routeFetch();
    const join = renderRoot({ entry: 'join' });
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Play together' });
    expect(noticeRows()).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await screen.findByRole('heading', { name: 'Family' });
    expect(noticeRows()).toHaveLength(1);
    join.unmount();

    await addClubConnection(connection('Friends', 'member'));
    renderRoot({ clubEndpoint: `${ORIGIN}/clubs/family` });
    await screen.findByRole('heading', { name: 'Family' });
    expect(noticeRows()).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await screen.findByRole('button', { name: 'Friends' });
    expect(noticeRows()).toHaveLength(1);
  });

  it('shows nothing on All Clubs pushed over the only Club', async () => {
    await saveCopy(END);
    await addClubConnection(connection('Family', 'member'));
    routeFetch();
    renderRoot();
    await screen.findByRole('heading', { name: 'Family' });
    expect(noticeRows()).toHaveLength(1);
    await userEvent.setup().click(screen.getByRole('button', { name: 'All Clubs' }));
    await screen.findByRole('heading', { name: 'All Clubs' });
    expect(noticeRows()).toHaveLength(0);
  });

  it('a Club door shows it on a pushed Club only when this device owns it', async () => {
    await saveCopy(END);
    await addClubConnection(connection('Owned', 'owner'));
    await addClubConnection(connection('Joined', 'member'));
    routeFetch();
    const joined = renderRoot({ clubEndpoint: `${ORIGIN}/clubs/joined` });
    await screen.findByRole('heading', { name: 'Joined' });
    expect(noticeRows()).toHaveLength(0);
    joined.unmount();
    renderRoot({ clubEndpoint: `${ORIGIN}/clubs/owned` });
    await screen.findByRole('heading', { name: 'Owned' });
    expect(noticeRows()).toHaveLength(1);
  });

  it('shows on the Play tab of an owned Managed Club and not on one this device does not own', async () => {
    flags.online = true;
    await saveCopy(END);
    await addClubConnection(connection('Owned', 'owner'));
    await addClubConnection(connection('Joined', 'member'));
    routeFetch();
    // Online resume: the stack is [All Clubs, the Club's Play tab].
    const owned = renderRoot({ onlineEndpoint: `${ORIGIN}/clubs/owned`, onPlayOnline: vi.fn() });
    await screen.findByRole('heading', { name: 'Play: Owned' });
    expect(noticeRows()).toHaveLength(1);
    owned.unmount();
    renderRoot({ onlineEndpoint: `${ORIGIN}/clubs/joined`, onPlayOnline: vi.fn() });
    await screen.findByRole('heading', { name: 'Play: Joined' });
    expect(noticeRows()).toHaveLength(0);
  });
});

describe('reading the device copy again (onOwnerSaved)', () => {
  const END = at(10 * DAY);

  it('drops the notice once the owner screen saved a later end date', async () => {
    await saveCopy(END);
    const later = at(300 * DAY);
    routeFetch({ owner: () => reply(space('basic', later)) });
    renderRoot();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: endsOn(END) }));
    await screen.findByText(endDate(later));
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await screen.findByRole('heading', { name: 'Play together' });
    expect(noticeRows()).toHaveLength(0);
  });

  it('drops the notice once the owner key was refused on the owner screen', async () => {
    await saveCopy(END);
    routeFetch({ owner: unauthorized });
    renderRoot();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: endsOn(END) }));
    await screen.findByRole('alert');
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    await waitFor(async () => expect((await loadManagedOwner())?.adRemoval).toBeUndefined());
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await screen.findByRole('heading', { name: 'Play together' });
    expect(noticeRows()).toHaveLength(0);
  });

  it('drops the notice once the owner key was refused on the Record Book', async () => {
    await saveCopy(END);
    // After the refusal the owner screen's own read on the way back never answers, so
    // only the Record Book's report can take the notice away.
    let refused = false;
    routeFetch({
      owner: () =>
        refused ? new Promise<Response>(() => undefined) : reply(space('basic', END, 'active', 1)),
      connect: () => {
        refused = true;
        return unauthorized();
      },
    });
    renderRoot();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: endsOn(END) }));
    await user.click(await screen.findByRole('button', { name: 'Record book' }));
    await screen.findByRole('alert');
    await waitFor(async () => expect((await loadManagedOwner())?.adRemoval).toBeUndefined());
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await screen.findByRole('heading', { name: 'Owner space' });
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await screen.findByRole('heading', { name: 'Play together' });
    expect(noticeRows()).toHaveLength(0);
  });
});

describe('reading the device copy again after the screen has gone', () => {
  it('drops the notice when a Record Book refusal lands after Back was pressed twice', async () => {
    const END = at(10 * DAY);
    await saveCopy(END);
    let ownerReads = 0;
    let refuse: (() => void) | undefined;
    routeFetch({
      // The owner screen's read on the way back never answers.
      owner: () => {
        ownerReads += 1;
        return ownerReads === 1
          ? reply(space('basic', END, 'active', 1))
          : new Promise<Response>(() => undefined);
      },
      connect: () =>
        new Promise<Response>((resolve) => {
          refuse = () => resolve(unauthorized());
        }),
    });
    renderRoot();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: endsOn(END) }));
    await user.click(await screen.findByRole('button', { name: 'Record book' }));
    await waitFor(() => expect(refuse).toBeDefined());
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await screen.findByRole('heading', { name: 'Owner space' });
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await screen.findByRole('heading', { name: 'Play together' });
    expect(noticeRows()).toHaveLength(1);
    refuse!();
    await waitFor(async () => expect((await loadManagedOwner())?.adRemoval).toBeUndefined());
    await waitFor(() => expect(noticeRows()).toHaveLength(0));
  });
});

describe('following the stored owner while no owner screen is open', () => {
  const END = at(10 * DAY);
  const RECOVERED = { origin: ORIGIN, ownerToken: 'recovered-owner-key-0123' };

  /** The stored owner replaced the way a check of earlier purchases does it. */
  const replaceAsRecovery = async (snapshot: Awaited<ReturnType<typeof snapshotManagedOwner>>) => {
    expect(snapshot?.owner?.ownerToken).toBe(KEY);
    let written: string | undefined;
    await act(async () => {
      written = await replaceManagedOwnerIfUnchanged(
        snapshot!.owner,
        snapshot!.removalVersion,
        RECOVERED,
      );
    });
    expect(written).toBe('written');
  };

  it('drops the notice of the replaced key with no further action', async () => {
    await saveCopy(END);
    const fetcher = routeFetch();
    renderRoot();
    await screen.findByRole('button', { name: endsOn(END) });
    const snapshot = await snapshotManagedOwner();
    await replaceAsRecovery(snapshot);
    await waitFor(() => expect(noticeRows()).toHaveLength(0));
    expect(screen.getByRole('heading', { name: 'Play together' })).toBeInTheDocument();
    // A local read only: the server was asked nothing.
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('drops it on a Club House opened again after the first one was closed', async () => {
    await saveCopy(END);
    const fetcher = routeFetch();
    const first = renderRoot();
    await screen.findByRole('button', { name: endsOn(END) });
    // Taken while the first Club House was open, as a check started there does.
    const snapshot = await snapshotManagedOwner();
    first.unmount();
    renderRoot();
    // The new Club House read the old key's copy before the replacement was written.
    await screen.findByRole('button', { name: endsOn(END) });
    await replaceAsRecovery(snapshot);
    await waitFor(() => expect(noticeRows()).toHaveLength(0));
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe('the real Play screen', () => {
  it('renders the notice it is given', async () => {
    const { OnlineClubScreen } =
      await vi.importActual<typeof import('../online/OnlineScreens')>('../online/OnlineScreens');
    const model = {
      client: { serverNow: () => Date.now() } as unknown as OnlineClient,
      account: null,
      consent: false,
      busy: false,
      rewardBusy: false,
      activeSession: false,
      notice: null,
      refresh: vi.fn(async () => {}),
      accept: vi.fn(async () => {}),
      watch: vi.fn(async () => {}),
    } as unknown as OnlineModel;
    const props = {
      connection: connection('Owned', 'owner'),
      model,
      tab: 'play' as const,
      onTab: vi.fn(),
      onBack: vi.fn(),
      onPublic: vi.fn(),
      onSwitch: vi.fn(),
      onLaunch: vi.fn(),
    };
    const view = render(
      <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language: 'en' }}>
        <OnlineClubScreen {...props} expiryNotice={<button type="button">Notice row</button>} />
      </SettingsProvider>,
    );
    expect(await screen.findByRole('button', { name: 'Notice row' })).toBeInTheDocument();
    view.unmount();
    render(
      <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language: 'en' }}>
        <OnlineClubScreen {...props} />
      </SettingsProvider>,
    );
    await screen.findByRole('heading', { name: 'Owned' });
    expect(screen.queryByRole('button', { name: 'Notice row' })).toBeNull();
  });
});
