import { boardDigestOf as golfDigest } from '../game/challenge';
import { renderWithClub } from '@/test/renderWithClub';
import { act, cleanup, fireEvent, render, within } from '@testing-library/react';
import { expect, it, vi, afterEach } from 'vitest';
import { SettingsProvider } from '@/state/SettingsContext';
import { settingsSchema } from '@/storage/schemas';
import { createMemoryKV } from '@/storage/kv';
import { saveRecord } from '@/storage/repo';
import { courses, roundHole } from '../game/round';
import { course } from '../game';
import { loadRecord } from '@/storage/repo';
import { flagsSchema, statsSchema } from '../storage/schemas';
import { saveGame, loadSavedGames } from '../storage/gamePersistence';
import { shoot, start, dailyLevel, type Session } from '../game';
import { sounds } from '@/services/sound';
import { playbackTime } from './components/GolfBall';
import { MiniGolfRoot } from './MiniGolfRoot';
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
async function launch(session: Session, motion = false, courseBest: Record<number, number> = {}) {
  if (motion)
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
  const kv = createMemoryKV();
  await saveRecord(flagsSchema, { schemaVersion: 1, tutorialCompleted: true }, kv);
  await saveGame(session, kv);
  await saveRecord(statsSchema, { ...statsSchema.defaultValue(), courseBest }, kv);
  vi.useFakeTimers();
  const view = render(
    <SettingsProvider
      initialSettings={{
        ...settingsSchema.defaultValue(),
        language: 'en',
        reducedMotion: !motion,
        sound: false,
        vibration: false,
      }}
    >
      <MiniGolfRoot onExit={vi.fn()} entry="shortcut" kv={kv} />
    </SettingsProvider>,
  );
  await act(async () => undefined);
  expect(view.container.querySelector('.game-screen')).toBeInTheDocument();
  const button = puttButton(view.container);
  const meter = view.getByRole('meter');
  return { view, kv, button, meter };
}

it('takes the shortcut straight into play without losing or double-booking time', async () => {
  const session = { ...start(1), elapsedSeconds: 47 };
  const { view, kv } = await launch(session);
  act(() => {
    vi.advanceTimersByTime(2100);
  });
  view.unmount();
  const after = (await loadSavedGames(kv)).sessions.level;
  expect(after?.elapsedSeconds).toBe(49);
});

function puttButton(container: HTMLElement) {
  const button = container.querySelector<HTMLButtonElement>('.mg-hit')!;
  Object.defineProperty(button, 'setPointerCapture', { value: vi.fn(), configurable: true });
  return button;
}

const pointer = { button: 0, pointerId: 5, pointerType: 'touch' };
function wait(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}
function hold(button: HTMLButtonElement, ms: number) {
  fireEvent.pointerDown(button, pointer);
  wait(ms);
  fireEvent.pointerUp(button, pointer);
  fireEvent.click(button, { detail: 1 });
}

it('aims without firing and commits exactly one timed putt on release', async () => {
  const { view, kv, button, meter } = await launch(start(1));
  expect(view.queryByRole('slider')).not.toBeInTheDocument();
  const green = view.container.querySelector('.mg-course')!;
  vi.spyOn(green, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 400));
  fireEvent.pointerDown(green, { ...pointer, clientX: 140, clientY: 320 });
  fireEvent.pointerUp(green, { ...pointer, clientX: 240, clientY: 355 });
  expect(view.container.querySelector('.mg-rotate b')).toHaveTextContent('90°');
  fireEvent.pointerDown(button, pointer);
  wait(900);
  expect(Number(meter.getAttribute('aria-valuenow'))).toBeCloseTo(50, 0);
  expect((await loadSavedGames(kv)).sessions.level?.strokes).toBe(0);
  fireEvent.pointerCancel(button, { ...pointer, pointerId: 6 });
  fireEvent.lostPointerCapture(button, { ...pointer, pointerId: 6 });
  fireEvent.pointerUp(button, { ...pointer, pointerId: 6 });
  expect((await loadSavedGames(kv)).sessions.level?.strokes).toBe(0);
  fireEvent.pointerUp(button, pointer);
  fireEvent.lostPointerCapture(button, pointer);
  fireEvent.click(button, { detail: 1 });
  const after = (await loadSavedGames(kv)).sessions.level;
  expect(after?.strokes).toBe(1);
  expect(after?.ball).toEqual(shoot(start(1), { angle: 0, power: 50 }).session.ball);
  expect(meter).toHaveAttribute('aria-valuenow', '50');
});

it('can retry and finish a single hole saved before rounds were introduced', async () => {
  const { view, kv, button } = await launch(start(1));
  hold(button, 900);
  fireEvent.click(view.container.querySelector('.game-topbar button:last-child')!);
  fireEvent.click(view.container.querySelector('.dialog .btn-primary')!);
  expect((await loadSavedGames(kv)).sessions.level?.strokes).toBe(0);
  hold(puttButton(view.container), 1458);
  expect(view.getByRole('alertdialog')).toBeInTheDocument();
  expect((await loadSavedGames(kv)).sessions.level).toBeNull();
  fireEvent.click(view.container.querySelector('[data-result-focus]')!);
  expect((await loadRecord(statsSchema, kv)).courseBest).toEqual({});
});

it('cancels a charge on loss of focus, interrupted pointers and Escape', async () => {
  const { kv, button, meter } = await launch(start(1));
  for (const stop of [
    () => fireEvent.pointerCancel(button, pointer),
    () => fireEvent.lostPointerCapture(button, pointer),
    () => fireEvent.blur(window),
    () => fireEvent.keyDown(window, { key: 'Escape' }),
    () => fireEvent.blur(button),
  ]) {
    fireEvent.pointerDown(button, pointer);
    wait(448);
    expect(meter).toHaveAttribute('aria-valuenow', '25');
    stop();
    fireEvent.pointerUp(button, pointer);
    expect(meter).toHaveAttribute('aria-valuenow', '0');
    expect((await loadSavedGames(kv)).sessions.level?.strokes).toBe(0);
  }
});

it('cancels a pending shot and blocks the board keys until the restart dialog closes', async () => {
  const { view, button, kv, meter } = await launch(start(1));
  const angle = view.container.querySelector('.mg-rotate b')!;
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  expect(angle).toHaveTextContent('1°');
  fireEvent.pointerDown(button, pointer);
  wait(448);
  fireEvent.click(view.container.querySelector('.game-topbar button:last-child')!);
  expect(button).toBeDisabled();
  expect(meter).toHaveAttribute('aria-valuenow', '0');
  fireEvent.pointerUp(button, pointer);
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  expect(angle).toHaveTextContent('1°');
  expect((await loadSavedGames(kv)).sessions.level?.strokes).toBe(0);
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(button).toBeEnabled();
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  expect(angle).toHaveTextContent('0°');
});

it('supports holding Space, ignores repeats and admits click-only assistive devices', async () => {
  const { button, kv, meter } = await launch(start(1));
  fireEvent.keyDown(button, { key: ' ' });
  wait(1800);
  fireEvent.keyDown(button, { key: ' ', repeat: true });
  expect(meter).toHaveAttribute('aria-valuenow', '100');
  wait(1040);
  fireEvent.keyUp(button, { key: ' ' });
  expect(meter).toHaveAttribute('aria-valuenow', '50');
  expect((await loadSavedGames(kv)).sessions.level?.strokes).toBe(1);
  fireEvent.click(button);
  wait(180);
  fireEvent.click(button);
  expect(meter).toHaveAttribute('aria-valuenow', '10');
  expect((await loadSavedGames(kv)).sessions.level?.strokes).toBe(2);
});

it('starts the roll on release even on an old course, queues the cup sound and result after it', async () => {
  const { view, button, kv } = await launch(start(1), true);
  const cue = vi.spyOn(sounds, 'clear');
  wait(5000);
  hold(button, 1458);
  const duration = playbackTime(shoot(start(1), { angle: -90, power: 81 }).shot);
  const position = () => view.container.querySelector('.mg-ball')?.getAttribute('transform');
  const origin = position();
  expect(origin).toContain('150 355');
  expect(button).toBeDisabled();
  expect((await loadSavedGames(kv)).sessions.level).toBeNull();
  expect(view.queryByRole('alertdialog')).toBeNull();
  wait(320);
  const middle = position();
  expect(middle).not.toBe(origin);
  wait(320);
  expect(position()).not.toBe(middle);
  expect(cue).not.toHaveBeenCalled();
  wait(duration - 640);
  expect(cue).toHaveBeenCalledTimes(1);
  expect(view.queryByRole('alertdialog')).toBeNull();
  wait(910);
  expect(view.getByRole('alertdialog')).toBeInTheDocument();
});

it('books water once, finishes a roll in the background, and drops a held shot on hide', async () => {
  const { button, kv, meter, view } = await launch(start(5), true);
  const hide = vi.spyOn(document, 'hidden', 'get');
  const state = vi.spyOn(document, 'visibilityState', 'get');
  const setHidden = (hidden: boolean) => {
    hide.mockReturnValue(hidden);
    state.mockReturnValue(hidden ? 'hidden' : 'visible');
    fireEvent(document, new Event('visibilitychange'));
  };
  fireEvent.pointerDown(button, pointer);
  wait(360);
  setHidden(true);
  expect(meter).toHaveAttribute('aria-valuenow', '0');
  setHidden(false);
  fireEvent.pointerUp(button, pointer);
  expect((await loadSavedGames(kv)).sessions.level?.strokes).toBe(0);
  hold(button, 1440);
  expect(button).toBeDisabled();
  fireEvent.pointerDown(button, pointer);
  fireEvent.pointerUp(button, pointer);
  const saved = (await loadSavedGames(kv)).sessions.level;
  expect(saved?.strokes).toBe(2);
  expect(saved?.ball).toEqual(start(5).ball);
  setHidden(true);
  setHidden(false);
  expect(button).toBeEnabled();
  expect(view.container.querySelector('.mg-water')).toBeInTheDocument();
});

it.each([null, '2026-01-31'])('only submits a finished daily Mini Golf hole (%s)', async (date) => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 0, 31, 12));
  const kv = createMemoryKV();
  await saveRecord(flagsSchema, { schemaVersion: 1, tutorialCompleted: true }, kv);
  const s = start(date ? dailyLevel(date) : 1, date);
  await saveGame(s, kv);
  const { view, sendResult } = await renderWithClub(
    <MiniGolfRoot onExit={vi.fn()} entry="shortcut" kv={kv} />,
  );
  const putt = view.container.querySelector('.mg-hit')!;
  fireEvent.keyDown(putt, { key: ' ' });
  act(() => {
    vi.advanceTimersByTime((date ? 80 : 81) * 18);
  });
  expect(sendResult).not.toHaveBeenCalled();
  fireEvent.keyUp(putt, { key: ' ' });
  await act(async () => undefined);
  expect(view.getByRole('alertdialog')).toBeInTheDocument();
  if (!date) expect(sendResult).not.toHaveBeenCalled();
  else
    expect(sendResult).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        gameId: 'mini-golf',
        outcome: 'completed',
        params: {},
        daily: date,
        facts: { score: 1 },
        boardDigest: golfDigest(s),
        seed: 'mini-golf-daily-' + date,
      }),
    );
});

it('banks the next tee at cup-in and protects the round through practice', async () => {
  const { view, kv, button } = await launch(roundHole(0));
  expect(view.container.querySelectorAll('.game-topbar button')).toHaveLength(1);
  hold(button, 1458);
  const saved = roundHole(0, [1]);
  expect((await loadSavedGames(kv)).sessions.level).toEqual(saved);
  expect(view.getByRole('alertdialog')).toHaveTextContent('(-1)');
  fireEvent.click(within(view.getByRole('alertdialog')).getByRole('button', { name: 'Home' }));
  fireEvent.click(view.getByRole('button', { name: /Courses & practice/ }));
  expect(view.getAllByText('Practice')).toHaveLength(1);
  expect(view.getByText('Finish Green Hills to unlock')).toBeVisible();
  fireEvent.click(view.getByText('Practice'));
  expect(view.container.querySelectorAll('.mg-practice-grid button')).toHaveLength(18);
  fireEvent.click(view.container.querySelector('.mg-practice-grid button')!);
  hold(puttButton(view.container), 1458);
  expect((await loadSavedGames(kv)).sessions.level).toEqual(saved);
  expect((await loadRecord(statsSchema, kv)).courseBest).toEqual({});
  fireEvent.click(within(view.getByRole('alertdialog')).getByRole('button', { name: 'Home' }));
  fireEvent.click(view.getByRole('button', { name: /Resume/ }));
  expect(view.getByText('Hole 2 / 18')).toBeVisible();
  expect(view.getByText('Total -1')).toBeVisible();
});

it.each([0, 1, 2])(
  'finishes course %i above par with a full card and unlocks only the next course',
  async (index) => {
    const best = Object.fromEntries(courses.slice(0, index).map((_, i) => [i, 50]));
    const s = roundHole(index, Array(17).fill(6));
    const cup = course(s.level).cup;
    const { view, kv, button } = await launch(
      { ...s, ball: { x: cup.x, y: cup.y + 16 }, strokes: 2 },
      false,
      best,
    );
    hold(button, 324);
    expect(view.getAllByRole('table')).toHaveLength(2);
    expect((await loadRecord(statsSchema, kv)).courseBest).toEqual({ ...best, [index]: 105 });
    expect((await loadSavedGames(kv)).sessions.level).toBeNull();
    fireEvent.click(within(view.getByRole('alertdialog')).getByRole('button', { name: 'Home' }));
    fireEvent.click(view.getByRole('button', { name: /Courses & practice/ }));
    expect(view.getAllByText('Practice')).toHaveLength(Math.min(3, index + 2));
  },
);

it('retains a better course record when finishing again', async () => {
  const s = roundHole(0, Array(17).fill(4));
  const cup = course(s.level).cup;
  const { button, kv } = await launch(
    { ...s, ball: { x: cup.x, y: cup.y + 16 }, strokes: 2 },
    false,
    { 0: 54 },
  );
  hold(button, 324);
  expect((await loadRecord(statsSchema, kv)).courseBest).toEqual({ 0: 54 });
});
it('cannot start a locked course from an incomplete backup', async () => {
  const kv = createMemoryKV();
  await saveRecord(flagsSchema, { schemaVersion: 1, tutorialCompleted: true }, kv);
  await saveGame(roundHole(2), kv);
  const view = render(
    <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language: 'en' }}>
      <MiniGolfRoot entry="shortcut" kv={kv} onExit={vi.fn()} />
    </SettingsProvider>,
  );
  await act(async () => undefined);
  expect(view.container.querySelector('.game-screen')).toBeNull();
  fireEvent.click(view.getByRole('button', { name: /Green Hills/ }));
  expect((await loadSavedGames(kv)).sessions.level?.round?.index).toBe(0);
});
