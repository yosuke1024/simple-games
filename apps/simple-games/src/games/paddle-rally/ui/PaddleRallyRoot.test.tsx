import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SettingsProvider } from '@/state/SettingsContext';
import { createMemoryKV } from '@/storage/kv';
import { settingsSchema } from '@/storage/schemas';
import { trackResources } from '@/test/lifecycle';
import { createSession, serve } from '../game';
import { PR_STORAGE_KEYS } from '../storage/keys';
import { loadSavedGame } from '../storage/gamePersistence';
import { PaddleRallyRoot } from './PaddleRallyRoot';
const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
  });
const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
function store() {
  return createMemoryKV({
    [PR_STORAGE_KEYS.saveGame]: JSON.stringify({
      ...serve(createSession('normal')),
      elapsedSeconds: 11,
    }),
    [PR_STORAGE_KEYS.flags]: JSON.stringify({ schemaVersion: 1, tutorialCompleted: true }),
  });
}
function mount(kv = store(), shortcut = true) {
  return {
    kv,
    ...render(
      <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
        {shortcut ? (
          <PaddleRallyRoot kv={kv} entry="shortcut" onExit={vi.fn()} />
        ) : (
          <PaddleRallyRoot kv={kv} onExit={vi.fn()} />
        )}
      </SettingsProvider>,
    ),
  };
}
afterEach(async () => {
  cleanup();
  await settle();
  vi.useRealTimers();
  Reflect.deleteProperty(document, 'visibilityState');
});
it('teaches three steps then opens the playable court', async () => {
  mount(createMemoryKV(), false);
  await settle();
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(screen.getByRole('button', { name: 'Start Playing' }));
  await settle();
  expect(screen.getByRole('button', { name: 'Serve' })).toBeInTheDocument();
});
it('restores a paused snapshot through a shortcut and pauses on hide without advancing', async () => {
  vi.useFakeTimers();
  const view = mount();
  await settle();
  expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument();
  await advance(1000);
  expect((await loadSavedGame(view.kv))?.elapsedSeconds).toBe(11);
  fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
  await advance(500);
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
  fireEvent(document, new Event('visibilitychange'));
  await settle();
  const saved = await loadSavedGame(view.kv);
  await advance(2000);
  expect(await loadSavedGame(view.kv)).toEqual(saved);
  expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument();
});
it('stops behind confirmation, books elapsed time once and releases resources', async () => {
  vi.useFakeTimers();
  const tracker = trackResources();
  try {
    const view = mount();
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    await advance(1100);
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }));
    await settle();
    const before = await loadSavedGame(view.kv);
    await advance(2000);
    expect(await loadSavedGame(view.kv)).toEqual(before);
    expect(document.querySelector('.game-content')).toHaveAttribute('inert');
    view.unmount();
    await settle();
    expect((await loadSavedGame(view.kv))?.elapsedSeconds).toBe(12);
    const stats = JSON.parse((await view.kv.get(PR_STORAGE_KEYS.stats))!);
    expect(stats.totalPlaySeconds).toBe(1);
    tracker.assertReleased();
  } finally {
    tracker.restore();
  }
});
it('releases held movement on pointercancel and spends its trailing click', async () => {
  vi.useFakeTimers();
  mount();
  await settle();
  fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
  const right = screen.getByRole('button', { name: 'Move right' });
  Object.defineProperty(right, 'setPointerCapture', { value: vi.fn(), configurable: true });
  fireEvent.pointerDown(right, { pointerId: 1 });
  fireEvent.pointerCancel(right, { pointerId: 1 });
  const x = document.querySelector('.pr-player')!.getAttribute('x');
  fireEvent.click(right, { detail: 1 });
  await advance(100);
  expect(document.querySelector('.pr-player')!.getAttribute('x')).toBe(x);
});

it('keeps the last held direction through unrelated releases and restores the previous key', async () => {
  vi.useFakeTimers();
  mount();
  await settle();
  fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
  const paddle = () => Number(document.querySelector('.pr-player')!.getAttribute('x'));
  const start = paddle();
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  fireEvent.keyUp(window, { key: ' ' });
  fireEvent.pointerUp(window, { pointerId: 7 });
  await advance(80);
  const right = paddle();
  expect(right).toBeGreaterThan(start);
  fireEvent.keyDown(window, { key: 'a' });
  await advance(80);
  expect(paddle()).toBeLessThan(right);
  const left = paddle();
  fireEvent.keyUp(window, { key: 'A' });
  await advance(80);
  expect(paddle()).toBeGreaterThan(left);
  fireEvent.keyUp(window, { key: 'ArrowRight' });
  const stopped = paddle();
  await advance(80);
  expect(paddle()).toBe(stopped);
});

it('preserves an existing pause on Cancel, ignores repeats and resumes only on request', async () => {
  vi.useFakeTimers();
  mount();
  await settle();
  fireEvent.click(screen.getByRole('button', { name: 'New Game' }));
  fireEvent.keyDown(window, { key: 'p' });
  expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument();
  fireEvent.keyDown(window, { key: 'P', repeat: true });
  expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument();
  fireEvent.keyDown(window, { key: 'p' });
  expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
  fireEvent.keyDown(window, { key: 'p' });
  expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument();
  fireEvent.keyDown(window, { key: 'p' });
  fireEvent.click(screen.getByRole('button', { name: 'New Game' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
});

it('does not count serve-waiting time and allows keyboard aiming before serving', async () => {
  vi.useFakeTimers();
  const kv = createMemoryKV({
    [PR_STORAGE_KEYS.saveGame]: JSON.stringify(createSession('normal')),
    [PR_STORAGE_KEYS.flags]: JSON.stringify({ schemaVersion: 1, tutorialCompleted: true }),
  });
  const view = mount(kv);
  await settle();
  fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
  const before = document.querySelector('.pr-player')!.getAttribute('x');
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  fireEvent.keyUp(window, { key: 'ArrowRight' });
  expect(document.querySelector('.pr-player')!.getAttribute('x')).not.toBe(before);
  await advance(5000);
  view.unmount();
  await settle();
  expect((await loadSavedGame(kv))?.elapsedSeconds).toBe(0);
  const stats = await kv.get(PR_STORAGE_KEYS.stats);
  expect(stats === null ? 0 : JSON.parse(stats).totalPlaySeconds).toBe(0);
});

it('draws the keys with shell icons and the ball as a lit object at an unchanged radius', async () => {
  mount();
  await settle();
  for (const name of ['Move left', 'Move right']) {
    const key = screen.getByRole('button', { name });
    // Text arrows differ per OS webview; the key carries an svg and no glyph.
    expect(key.querySelector('svg')).not.toBeNull();
    expect(key.textContent).toBe('');
  }
  expect(screen.getByRole('button', { name: 'Move right' }).querySelector('svg')).toHaveClass(
    'pr-key-arrow-right',
  );
  expect(screen.getByRole('button', { name: 'Move left' }).querySelector('svg')).not.toHaveClass(
    'pr-key-arrow-right',
  );
  const ball = document.querySelector('.pr-ball')!;
  expect(ball.getAttribute('r')).toBe('6');
  const [, x, y] = /^translate\(([-\d.]+) ([-\d.]+)\)$/.exec(
    ball.parentElement!.getAttribute('transform') ?? '',
  )!;
  const shade = document.querySelector('.pr-ball-shade')!;
  expect(Number(shade.getAttribute('cx'))).toBeCloseTo(Number(x) + 0.7, 5);
  expect(Number(shade.getAttribute('cy'))).toBeCloseTo(Number(y) + 2, 5);
  expect(ball.parentElement!.querySelector('.pr-ball-glint')).not.toBeNull();
  // The shadow is drawn before both paddles, so a ball slipping past one goes under it.
  const order = [...document.querySelectorAll('.pr-board > *')];
  expect(order.indexOf(shade)).toBeLessThan(order.indexOf(document.querySelector('.pr-cpu')!));
  expect(order.indexOf(shade)).toBeLessThan(order.indexOf(document.querySelector('.pr-player')!));
  expect(order.indexOf(ball.parentElement!)).toBeGreaterThan(
    order.indexOf(document.querySelector('.pr-player')!),
  );
});

it('centers the serve control and serves only a ready, unpaused court on double click', async () => {
  const kv = createMemoryKV({
    [PR_STORAGE_KEYS.saveGame]: JSON.stringify(createSession('normal')),
    [PR_STORAGE_KEYS.flags]: JSON.stringify({ schemaVersion: 1, tutorialCompleted: true }),
  });
  mount(kv);
  await settle();
  const board = screen.getByRole('img', { name: /court/i });
  fireEvent.doubleClick(board);
  expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
  const buttons = [...document.querySelectorAll('.pr-controls button')];
  expect(buttons).toEqual([
    screen.getByRole('button', { name: 'Move left' }),
    screen.getByRole('button', { name: 'Serve' }),
    screen.getByRole('button', { name: 'Move right' }),
  ]);
  fireEvent.doubleClick(board);
  expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
  fireEvent.doubleClick(board);
  expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'New Game' }));
  fireEvent.doubleClick(board);
  expect(screen.getByRole('alertdialog')).toBeInTheDocument();
});

it('accepts two nearby touch taps but never turns a drag or cancel into a serve', async () => {
  const kv = createMemoryKV({
    [PR_STORAGE_KEYS.saveGame]: JSON.stringify(createSession('normal')),
    [PR_STORAGE_KEYS.flags]: JSON.stringify({ schemaVersion: 1, tutorialCompleted: true }),
  });
  mount(kv);
  await settle();
  fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
  const board = screen.getByRole('img', { name: /court/i });
  Object.defineProperties(board, {
    setPointerCapture: { value: vi.fn(), configurable: true },
    hasPointerCapture: { value: () => false, configurable: true },
    getBoundingClientRect: { value: () => ({ left: 0, width: 320 }), configurable: true },
  });
  const pointer = (type: string, x: number, time: number) => {
    const event = new Event(type, { bubbles: true });
    Object.defineProperties(event, {
      pointerId: { value: 1 },
      pointerType: { value: 'touch' },
      button: { value: 0 },
      clientX: { value: x },
      clientY: { value: 200 },
      timeStamp: { value: time },
    });
    fireEvent(board, event);
  };
  pointer('pointerdown', 100, 0);
  pointer('pointermove', 170, 50);
  pointer('pointerup', 170, 100);
  pointer('pointerdown', 170, 150);
  pointer('pointerup', 170, 200);
  expect(screen.getByRole('button', { name: 'Serve' })).toBeInTheDocument();
  pointer('pointerdown', 170, 250);
  pointer('pointercancel', 170, 275);
  pointer('pointerdown', 170, 300);
  pointer('pointerup', 170, 330);
  expect(screen.getByRole('button', { name: 'Serve' })).toBeInTheDocument();
  // A browser can coalesce the last move into pointerup.
  pointer('pointerdown', 80, 420);
  const initialX = Number(document.querySelector('.pr-player')!.getAttribute('x'));
  pointer('pointerup', 172, 450);
  expect(Number(document.querySelector('.pr-player')!.getAttribute('x'))).toBe(initialX + 92);
  expect(screen.getByRole('button', { name: 'Serve' })).toBeInTheDocument();
  pointer('pointerdown', 172, 520);
  pointer('pointerup', 172, 550);
  expect(screen.getByRole('button', { name: 'Serve' })).toBeInTheDocument();
  pointer('pointerdown', 172, 620);
  pointer('pointerup', 172, 650);
  expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
});
