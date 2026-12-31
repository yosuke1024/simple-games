/** Browser previews keep the reviewed English and Japanese save warning.
 * Synthetic entries cover all channel states even when the live catalogue changes.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { capacitorMock } = vi.hoisted(() => ({ capacitorMock: { native: false } }));

vi.mock('@capacitor/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@capacitor/core')>();
  return {
    ...actual,
    Capacitor: {
      ...actual.Capacitor,
      isNativePlatform: () => capacitorMock.native,
      getPlatform: () => (capacitorMock.native ? 'android' : 'web'),
    },
  };
});

// The registry plus one synthetic web-beta title, a released game's shape under
// an id and title of its own. Every importer in this file sees the same list.
vi.mock('../../app/registry', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../app/registry')>();
  const synthetic = {
    ...actual.GAMES.find((game) => game.id === 'sudoku')!,
    id: 'synthetic-beta',
    title: 'Synthetic Beta',
    channel: 'web-beta',
  } as unknown as (typeof actual.GAMES)[number];
  const syntheticInDevelopment = {
    ...actual.GAMES.find((game) => game.id === 'sudoku')!,
    id: 'synthetic-in-development',
    title: 'Synthetic In Development',
    channel: 'in-development',
  } as unknown as (typeof actual.GAMES)[number];
  return { ...actual, GAMES: [...actual.GAMES, synthetic, syntheticInDevelopment] };
});

import { GAMES, type GameId } from '../../app/registry';
import { SettingsProvider } from '../../state/SettingsContext';
import { settingsSchema, type Settings } from '../../storage/schemas';

import { WebBetaNotice } from './WebBetaNotice';

const beta = GAMES.find((game) => game.id === ('synthetic-beta' as GameId))!;
const realBeta = GAMES.filter((game) => game.channel === 'web-beta' && game !== beta);
const released = GAMES.find((game) => !game.channel)!;
const inDevelopment = GAMES.find((game) => game.id === ('synthetic-in-development' as GameId))!;
const realInDevelopment = GAMES.filter(
  (game) => game.channel === 'in-development' && game !== inDevelopment,
);

function renderNotice(gameId: GameId, language: Settings['language'] = 'en') {
  return render(
    <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language }}>
      <WebBetaNotice gameId={gameId} />
    </SettingsProvider>,
  );
}

beforeEach(() => {
  capacitorMock.native = false;
});

afterEach(cleanup);

describe('WebBetaNotice', () => {
  it('has a beta title to speak about — the synthetic one, whatever ships', () => {
    expect(beta).toBeDefined();
    expect(beta.id).toBe('synthetic-beta');
    expect(beta.channel).toBe('web-beta');
    expect(released).toBeDefined();
  });

  it('shows only the save caveat for every real beta title too', () => {
    for (const game of realBeta) {
      renderNotice(game.id, 'en');
      expect(screen.queryByText('BETA')).not.toBeInTheDocument();
      expect(screen.getByText(/may be reset/)).toBeInTheDocument();
      cleanup();
    }
  });

  it('shows only the save caveat in English', () => {
    renderNotice(beta.id, 'en');
    expect(screen.queryByText('BETA')).not.toBeInTheDocument();
    expect(screen.getByText(/may be reset/)).toBeInTheDocument();
  });

  it('shows only the save caveat in Japanese', () => {
    renderNotice(beta.id, 'ja');
    expect(screen.queryByText('BETA')).not.toBeInTheDocument();
    expect(screen.getByText(/消えることがあります/)).toBeInTheDocument();
  });

  it('renders nothing in every other locale — no machine-written promise about data', () => {
    for (const language of ['de', 'th', 'zh-hans', 'hi'] as const) {
      renderNotice(beta.id, language);
      expect(screen.queryByText('BETA')).not.toBeInTheDocument();
      expect(screen.queryByText(/may be reset/)).not.toBeInTheDocument();
      expect(screen.queryByText(/消えることがあります/)).not.toBeInTheDocument();
      expect(document.querySelector('.web-beta-notice')).toBeNull();
      cleanup();
    }
  });

  it('renders nothing for a released title, so promoting a game needs no edit here', () => {
    const { container } = renderNotice(released.id, 'en');
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing on the app build', () => {
    capacitorMock.native = true;
    const { container } = renderNotice(beta.id, 'en');
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing for a title in development, in the browser too — it is no beta yet', () => {
    // A title in development is offered on no build (app/gameChannel.ts); the mark it
    // carries from scripts/new-game.mjs waits for the channel to turn 'web-beta'.
    expect(inDevelopment.channel).toBe('in-development');
    for (const game of [inDevelopment, ...realInDevelopment]) {
      const { container } = renderNotice(game.id, 'en');
      expect(container, game.id).toBeEmptyDOMElement();
      cleanup();
    }
  });
});
