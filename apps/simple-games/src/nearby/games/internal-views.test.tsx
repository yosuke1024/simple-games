import { act as reactAct, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SettingsProvider } from '@/state/SettingsContext';
import { settingsSchema } from '@/storage/schemas';
import { DRAW, matches } from '../../games/koi-koi/game/session';
import type { GameAdapter, NearbyBoardProps, Seat } from '../gameTypes';
import Go from './go-9x9View';
import { adapter as go } from './go-9x9';
import Koi from './koi-koiView';
import { adapter as koi, isKoiView } from './koi-koi';
import Golf from './mini-golfView';
import { adapter as golf } from './mini-golf';
import Shogi from './shogiView';
import { adapter as shogi } from './shogi';

function Settings({ children }: { children: ReactNode }) {
  return (
    <SettingsProvider
      initialSettings={{ ...settingsSchema.defaultValue(), language: 'en', reducedMotion: true }}
    >
      {children}
    </SettingsProvider>
  );
}
const options = { wrapper: Settings };
const random = () => 0.001;
function props(game: GameAdapter, full: unknown, seat: Seat, revision = 0) {
  const state = game.project(full, seat);
  return {
    match: { gameId: game.id, round: 1, revision, state },
    seat,
    names: ['East', 'West'],
    canAct: game.turn(state) === seat && !game.finished(state),
    act: vi.fn(),
  } satisfies NearbyBoardProps;
}
function tick(ms: number) {
  reactAct(() => {
    vi.advanceTimersByTime(ms);
  });
}
function element(selector: string) {
  const match = document.querySelector<HTMLElement>(selector);
  if (!match) throw new Error(selector);
  return match;
}
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('two-player boards', () => {
  it('Koi-Koi keeps both piles in the book, including for a guest waiting for the host', () => {
    const full = koi.create(random);
    const host = koi.project(full, 0);
    if (!isKoiView(host)) throw new Error('Koi-Koi opening');
    const card = host.hand.find((c) => matches(host.table, c).length === 1);
    if (card === undefined) throw new Error('Expected a matching pair');
    const after = koi.apply(full, 0, card, random);
    const p = props(koi, after, 1, 1);
    render(<Koi {...p} />, options);
    expect(document.querySelectorAll('.ko-hand button')).toHaveLength(8);
    expect(document.querySelectorAll('.ko-hand button:enabled')).toHaveLength(0);
    expect(document.querySelectorAll('.ko-pile .ko-print')).toHaveLength(0);
    expect(element('.ko-rival .ko-more')).toHaveTextContent('2');
    fireEvent.click(element('.ko-rival'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(document.querySelectorAll('.ko-collected .ko-print')).toHaveLength(2);
    fireEvent.click(element('.ko-book .segment'));
    expect(document.querySelectorAll('.ko-collected .ko-print')).toHaveLength(0);
    expect(p.act).not.toHaveBeenCalled();
  });

  it('Koi-Koi pauses an automatic draw in the book or background and draws exactly once on return', () => {
    vi.useFakeTimers();
    const full = koi.create(random);
    const view = koi.project(full, 0);
    if (!isKoiView(view)) throw new Error('Koi-Koi opening');
    const card = view.hand.find((c) => matches(view.table, c).length !== 2)!;
    const p = props(koi, koi.apply(full, 0, card, random), 0, 1);
    const mounted = render(<Koi {...p} />, options);
    tick(250);
    fireEvent.click(element('.ko-open'));
    tick(1000);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    mounted.rerender(<Koi {...p} visible={false} />);
    tick(1000);
    mounted.rerender(<Koi {...p} />);
    tick(300);
    const updated = vi.fn();
    mounted.rerender(<Koi {...p} act={updated} />);
    tick(180);
    expect(updated).toHaveBeenCalledWith(DRAW);
    tick(1500);
    expect(updated).toHaveBeenCalledTimes(1);
    expect(p.act).not.toHaveBeenCalled();
  });

  it('rotates Shogi for the guest and uses canonical squares, even after opening the piece guide', () => {
    const state = shogi.create(random);
    const before = props(shogi, state, 1);
    const mounted = render(<Shogi {...before} />, options);
    const cell = (at: number) => element('.sh-cell:nth-child(' + (81 - at) + ')');
    fireEvent.click(cell(24));
    expect(document.querySelector('.sh-target')).toBeNull();
    expect(element('.sh-resign')).toBeDisabled();
    const after = shogi.apply(state, 0, { from: 56, to: 47, promote: false }, random);
    const p = props(shogi, after, 1, 1);
    mounted.rerender(<Shogi {...p} />);
    fireEvent.click(cell(24));
    expect(cell(33)).toHaveClass('sh-target');
    fireEvent.click(element('.sh-guide-open'));
    expect(document.querySelectorAll('.sh-guide .sh-pattern')).toHaveLength(14);
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(cell(33));
    expect(p.act).toHaveBeenCalledWith({ from: 24, to: 33, promote: false });
    expect(before.act).not.toHaveBeenCalled();
  });

  it('requires two taps in Go and exposes a scoring proposal only to the reviewer', () => {
    let state = go.create(random);
    const p = props(go, state, 0);
    const mounted = render(<Go {...p} />, options);
    const square = () => document.querySelectorAll('.g9-point')[40]!;
    fireEvent.click(square());
    expect(p.act).not.toHaveBeenCalled();
    expect(square()).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(square());
    expect(p.act).toHaveBeenCalledWith(40);
    for (const action of [40, 39, -1, -1, 'confirm']) {
      state = go.apply(state, go.turn(go.project(state, 0)), action, random);
    }
    const waiting = props(go, state, 0, 5);
    mounted.rerender(<Go {...waiting} />);
    expect(element('.tt-tools .btn-primary')).toBeDisabled();
    fireEvent.click(square());
    expect(waiting.act).not.toHaveBeenCalled();
    const reviewer = props(go, state, 1, 5);
    mounted.rerender(<Go {...reviewer} />);
    fireEvent.click(square());
    expect(reviewer.act).toHaveBeenCalledWith(40);
    state = go.apply(state, 1, 40, random);
    const changed = props(go, state, 1, 6);
    mounted.rerender(<Go {...changed} />);
    expect(document.querySelectorAll('.g9-dead')).toHaveLength(1);
    fireEvent.click(element('.tt-tools .btn-primary'));
    expect(changed.act).toHaveBeenCalledWith('confirm');
  });

  it('cancels a Mini Golf hold when hidden and locks a submitted stroke even with reduced motion', () => {
    vi.useFakeTimers();
    const opening = golf.create(random);
    const p = props(golf, opening, 0);
    const mounted = render(<Golf {...p} />, options);
    const press = () => fireEvent.keyDown(element('.mg-hit'), { key: ' ' });
    const release = () => fireEvent.keyUp(element('.mg-hit'), { key: ' ' });
    press();
    tick(552);
    mounted.rerender(<Golf {...p} visible={false} />);
    release();
    expect(p.act).not.toHaveBeenCalled();
    mounted.rerender(<Golf {...p} />);
    press();
    tick(1458);
    release();
    const stroke = { angle: -90, power: 81 };
    expect(p.act).toHaveBeenCalledWith(stroke);
    const full = golf.apply(opening, 0, stroke, random);
    const watching = props(golf, full, 1, 1);
    mounted.rerender(<Golf {...watching} />);
    expect(element('.mg-hit')).toBeDisabled();
    expect(element('.mg-meter')).toHaveAttribute('aria-valuenow', '81');
    expect(document.querySelector('.mg-ball')).toBeNull(); // already in the cup
    tick(5000);
    expect(watching.act).not.toHaveBeenCalled();
    const rolling = props(golf, full, 0, 1);
    mounted.rerender(<Golf {...rolling} />);
    expect(element('.mg-hit')).toBeDisabled();
    tick(250);
    expect(rolling.act).not.toHaveBeenCalled();
    mounted.rerender(<Golf {...rolling} visible={false} />);
    tick(5000);
    expect(rolling.act).not.toHaveBeenCalled();
    mounted.rerender(<Golf {...rolling} />);
    tick(400);
    const updated = vi.fn();
    mounted.rerender(<Golf {...rolling} act={updated} />);
    tick(4000);
    expect(updated).toHaveBeenCalledExactlyOnceWith('settle');
    expect(rolling.act).not.toHaveBeenCalled();
    const second = golf.apply(full, 0, 'settle', random);
    mounted.rerender(<Golf {...props(golf, second, 1, 2)} />);
    expect(element('.mg-hit')).toBeEnabled();
    expect(element('.mg-meter')).toHaveAttribute('aria-valuenow', '0');
    const last = golf.apply(second, 1, stroke, random);
    const done = golf.apply(last, 1, 'settle', random);
    mounted.rerender(<Golf {...props(golf, done, 1, 4)} />);
    expect(document.querySelector('.mg-hit')).toBeNull();
    expect(document.querySelector('.mg-meter')).toBeNull();
  });
});
