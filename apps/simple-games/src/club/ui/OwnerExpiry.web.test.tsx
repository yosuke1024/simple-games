/**
 * The owner's expiry notice in the Web build (managed-clubs.md chapter 9
 * 「期限のお知らせ」): the same row as in the app, on the first Club House screen and
 * at the top of a Club this device owns. `MODE` is stubbed before any module loads,
 * so every module of this file sees the Web build from its first line.
 */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../i18n';
import { SettingsProvider } from '@/state/SettingsContext';
import { settingsSchema, type ClubConnection } from '@/storage/schemas';
import {
  addClubConnection,
  saveManagedOwner,
  saveVerifiedManagedOwner,
} from '../storage/connections';
import { formatEndDate } from '../pass/notice';
import { ClubRoot } from './ClubRoot';

vi.hoisted(() => vi.stubEnv('MODE', 'web'));
vi.mock('@/ui/clubFeatures', () => ({
  PRIVATE_CLUBS_ENABLED: false,
  MANAGED_CLUB_ORIGIN: 'https://managed.example.com',
}));
vi.mock('../online/api', async (original) => ({
  ...(await original<typeof import('../online/api')>()),
  onlineAvailable: () => false,
}));

const ORIGIN = 'https://managed.example.com';
const KEY = 'owner-token-is-secret';
const END = new Date(Date.now() + 10 * 86_400_000).toISOString();
const NOTICE = `Your plan’s term ends on ${formatEndDate(END, 'en')}.`;

function connection(name: string, role: 'owner' | 'member'): ClubConnection {
  return {
    endpoint: `${ORIGIN}/clubs/${name.toLowerCase()}`,
    clubId: name.toLowerCase(),
    clubName: name,
    memberId: `m_${name.toLowerCase()}`,
    memberToken: 'member-secret',
    nickname: 'Ken',
    role,
    joinedAt: '2026-10-23T00:00:00.000Z',
    autoSend: true,
  };
}

function renderRoot() {
  return render(
    <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language: 'en' }}>
      <ClubRoot
        entry="settings"
        onBack={vi.fn()}
        onPlayChallenge={vi.fn()}
        onConnectionsChanged={vi.fn()}
      />
    </SettingsProvider>,
  );
}

beforeEach(async () => {
  localStorage.clear();
  // No request answers: a row that shows cannot have waited for one.
  vi.stubGlobal(
    'fetch',
    vi.fn(() => new Promise<Response>(() => undefined)),
  );
  await saveManagedOwner({ origin: ORIGIN, ownerToken: KEY });
  await saveVerifiedManagedOwner(
    { origin: ORIGIN, ownerToken: KEY },
    { requiredMembers: 50, memberCount: 3, active: false, validUntil: END },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the Web build', () => {
  it('is the build these tests run', () => {
    expect(import.meta.env.MODE).toBe('web');
  });

  it('shows the notice row on the first screen', async () => {
    renderRoot();
    await screen.findByRole('heading', { name: 'Play together' });
    expect(screen.getByRole('button', { name: NOTICE })).toBeInTheDocument();
  });

  it('shows it at the top of an owned Club opened from All Clubs', async () => {
    await addClubConnection(connection('Owned', 'owner'));
    await addClubConnection(connection('Joined', 'member'));
    renderRoot();
    expect(await screen.findByRole('button', { name: NOTICE })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Owned' }));
    await screen.findByRole('heading', { name: 'Owned' });
    expect(screen.getByRole('button', { name: NOTICE })).toBeInTheDocument();
  });
});
