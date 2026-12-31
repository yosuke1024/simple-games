/**
 * The Club House screens release what they registered when they unmount
 * (docs/GAME_LIFECYCLE.md). src/test/lifecycle.test.tsx mounts the games only, so
 * this is the Club's check: the owner screen with its end-date timer pending, and
 * ClubRoot showing the owner's expiry notice (managed-clubs.md chapter 9 「期限のお知らせ」).
 * ClubRoot also follows the stored owner through a subscription in storage, which
 * the tracker cannot see: it is counted here through the storage module.
 *
 * Every stubbed request answers before the unmount. A Club request arms a deadline
 * timer that it clears only when the request settles (`createApiRequest` in
 * ../api/client.ts), so an in-flight read keeps its timeout after an unmount, as
 * every Club read does; the screens' `alive` guards only drop the reply.
 */
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../i18n';
import { SettingsProvider } from '@/state/SettingsContext';
import { settingsSchema } from '@/storage/schemas';
import { trackResources } from '@/test/lifecycle';
import { saveManagedOwner, saveVerifiedManagedOwner } from '../storage/connections';
import { formatEndDate } from '../pass/notice';
import { ClubRoot } from './ClubRoot';
import { ManagedScreen } from './ManagedScreen';

// The stored-owner subscriptions open right now: added on subscribe, removed by the
// function it returns.
const ownerSubscriptions = vi.hoisted(() => ({ open: 0 }));
vi.mock('../storage/connections', async (original) => {
  const actual = await original<typeof import('../storage/connections')>();
  return {
    ...actual,
    subscribeManagedOwner: (listener: () => void) => {
      const stop = actual.subscribeManagedOwner(listener);
      ownerSubscriptions.open += 1;
      let stopped = false;
      return () => {
        if (!stopped) ownerSubscriptions.open -= 1;
        stopped = true;
        stop();
      };
    },
  };
});

vi.mock('@/ui/clubFeatures', () => ({
  PRIVATE_CLUBS_ENABLED: false,
  MANAGED_CLUB_ORIGIN: 'https://managed.example.com',
}));

const ORIGIN = 'https://managed.example.com';
const KEY = 'owner-token-is-secret';
// Inside the notice window, so the owner card's end-date timer is pending.
const END = new Date(Date.now() + 10 * 86_400_000).toISOString();
const NOTICE = `Your plan’s term ends on ${formatEndDate(END, 'en')}.`;

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'X-Club-Api': '1', 'Content-Type': 'application/json' },
  });
const owner = {
  owner: { id: 'o_one', plan: 'basic', validUntil: END, status: 'active' },
  limits: { maxClubs: 3, maxMembersPerClub: 50 },
  clubs: [],
  benefits: {
    adRemoval: { requiredMembers: 50 as const, memberCount: 0, active: false, validUntil: END },
  },
};

// `GET /managed/passes` with sales open: the owner screen shows its Web guidance line
// (this test runs outside the native app build), so the pass read has landed.
const passes = {
  v: 1,
  enabled: true,
  sales: 'open',
  purchasable: true,
  products: { ios: 'pass_product', android: 'pass_product' },
  binding: '0F8D2C34-5A6B-4C7D-8E9F-0A1B2C3D4E5F',
  passes: [],
  owner: owner.owner,
};
const WEB_NOTE =
  'The pass can be bought in the latest iOS or Android app, with this owner space open.';

/** Routes on the URL and answers every request at once. */
function routeFetch() {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/managed/owner')) return Promise.resolve(reply(owner));
      if (url.endsWith('/managed/passes')) return Promise.resolve(reply(passes));
      return Promise.resolve(reply({ error: { code: 'not_found', message: 'missing' } }, 404));
    }),
  );
}

const withSettings = (child: React.ReactNode) => (
  <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language: 'en' }}>
    {child}
  </SettingsProvider>
);
const ownerScreen = () =>
  withSettings(
    <ManagedScreen
      origin={ORIGIN}
      onBack={vi.fn()}
      onOpen={vi.fn().mockResolvedValue(undefined)}
      onRecords={vi.fn()}
      onOwnerSaved={vi.fn()}
    />,
  );
const clubRoot = () =>
  withSettings(
    <ClubRoot
      entry="settings"
      onBack={vi.fn()}
      onPlayChallenge={vi.fn()}
      onConnectionsChanged={vi.fn()}
    />,
  );

// Lets queued storage work and jsdom's 0 ms timers land.
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));

beforeEach(async () => {
  localStorage.clear();
  await saveManagedOwner({ origin: ORIGIN, ownerToken: KEY });
  await saveVerifiedManagedOwner({ origin: ORIGIN, ownerToken: KEY }, owner.benefits.adRemoval);
  routeFetch();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the Club House screens release every timer and listener on unmount', () => {
  it('the owner screen, with the end-date timer pending and the pass state read', async () => {
    // Warm-up: React's once-per-document listeners and the storage shims belong to the page.
    const warm = render(ownerScreen());
    await screen.findByText(WEB_NOTE);
    warm.unmount();
    await settle();

    const tracker = trackResources();
    try {
      const view = render(ownerScreen());
      await screen.findByText(NOTICE);
      // Both requests answered: the owner read and the pass read after it.
      await screen.findByText(WEB_NOTE);
      await settle();
      // The remaining-days label refreshes at the next day boundary.
      // With 10 whole days at setup, the first refresh is just under 86,400,000 ms away.
      expect(() => tracker.assertReleased()).toThrow(/setTimeout 8\d{7}ms/);
      view.unmount();
      await settle();
      tracker.assertReleased();
    } finally {
      tracker.restore();
    }
  });

  it('ClubRoot on Discover, showing the expiry notice', async () => {
    const warm = render(clubRoot());
    await screen.findByRole('button', { name: NOTICE });
    warm.unmount();
    await settle();

    const tracker = trackResources();
    try {
      const view = render(clubRoot());
      await screen.findByRole('button', { name: NOTICE });
      await settle();
      // The notice itself registers nothing (it is read at render, with no timer); what
      // the tracker sees here is the Club House's own visibilitychange listener, so the
      // release below is of something that was there, and a new registration by the
      // notice would show up as a leak.
      expect(() => tracker.assertReleased()).toThrow(/document "visibilitychange"/);
      // The warm-up released its own; this one follows the stored owner while it is up.
      expect(ownerSubscriptions.open).toBe(1);
      view.unmount();
      await settle();
      tracker.assertReleased();
      expect(ownerSubscriptions.open).toBe(0);
    } finally {
      tracker.restore();
    }
  });
});
