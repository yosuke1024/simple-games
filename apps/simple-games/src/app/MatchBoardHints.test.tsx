import { useContext, useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { BoardHints } from '@/ui/BoardHints';
import { GAMES } from './registry';
import { MatchBoardHints } from './MatchBoardHints';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function Board() {
  const hints = useContext(BoardHints);
  const [ply, setPly] = useState(0);
  return (
    <button onClick={() => setPly(ply + 1)}>
      {hints ? 'shown' : 'hidden'} · {ply}
    </button>
  );
}

it('reads the device choice again when returning from Settings without resetting the match', async () => {
  const game = GAMES.find(({ id }) => id === 'go-9x9')!;
  const load = vi
    .spyOn(game, 'loadBoardHints')
    .mockResolvedValueOnce(false)
    .mockResolvedValueOnce(true);
  const tree = (visible: boolean) => (
    <MatchBoardHints gameId="go-9x9" visible={visible}>
      <Board />
    </MatchBoardHints>
  );
  const view = render(tree(true));
  await act(async () => undefined);
  fireEvent.click(screen.getByRole('button', { name: 'hidden · 0' }));
  view.rerender(tree(false));
  expect(load).toHaveBeenCalledOnce();
  view.rerender(tree(true));
  expect(await screen.findByText('shown · 1')).toBeVisible();
  expect(load).toHaveBeenCalledTimes(2);
});

it('ignores a delayed preference from a different game', async () => {
  let finish!: (value: boolean) => void;
  const pending = new Promise<boolean>((resolve) => {
    finish = resolve;
  });
  vi.spyOn(
    GAMES.find(({ id }) => id === 'go-9x9')!,
    'loadBoardHints',
  ).mockReturnValue(pending);
  vi.spyOn(
    GAMES.find(({ id }) => id === 'koi-koi')!,
    'loadBoardHints',
  ).mockResolvedValue(false);
  const tree = (gameId: 'go-9x9' | 'koi-koi') => (
    <MatchBoardHints gameId={gameId} visible>
      <Board />
    </MatchBoardHints>
  );
  const view = render(tree('go-9x9'));
  view.rerender(tree('koi-koi'));
  await act(async () => undefined);
  await act(async () => finish(true));
  expect(screen.getByText('hidden · 0')).toBeVisible();
});
