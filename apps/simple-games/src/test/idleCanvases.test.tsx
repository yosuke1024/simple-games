import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { GAMES, type GameId } from '@/app/registry';
import { SettingsProvider } from '@/state/SettingsContext';
import { settingsSchema } from '@/storage/schemas';
import { stubCanvas2d, stubMatchMedia } from './lifecycle';

const store = vi.hoisted(() => new Map<string, string>());
vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => ({ value: store.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => {
      store.set(key, value);
    },
    remove: async ({ key }: { key: string }) => {
      store.delete(key);
    },
  },
}));

beforeAll(() => {
  const canvas = stubCanvas2d();
  const media = stubMatchMedia();
  return () => {
    media();
    canvas();
  };
});
const settle = () => act(async () => undefined);
afterEach(async () => {
  cleanup();
  await settle();
  store.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// Drive the actual requested frames. An idle board must have no pending
// callback, even though the simulation is still mounted.
async function play(id: GameId) {
  const game = GAMES.find((g) => g.id === id)!;
  const { default: Root } = await game.loadRoot();
  const pending = new Map<number, FrameRequestCallback>();
  let handle = 0,
    now = 0;
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => {
    pending.set(++handle, f);
    return handle;
  });
  vi.stubGlobal('cancelAnimationFrame', (n: number) => {
    pending.delete(n);
  });
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  const tick = (ms = 16) => {
    now += ms;
    const frames = [...pending.values()];
    pending.clear();
    act(() => {
      for (const frame of frames) frame(now);
    });
  };
  const setHidden = (value: boolean) => {
    hidden.mockReturnValue(value);
    fireEvent(document, new Event('visibilitychange'));
  };
  const view = render(
    <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
      <Root onExit={vi.fn()} />
    </SettingsProvider>,
  );
  await settle();
  fireEvent.click(view.container.querySelector('.tutorial-start')!);
  await settle();
  const canvas = view.container.querySelector('canvas')!;
  expect(canvas).toBeInTheDocument();
  tick();
  tick();
  return { pending, tick, canvas, setHidden, view };
}

it.each(['bunny-hop', 'brick-breaker', 'bubble-pop'] as const)(
  '%s wakes only for input or animation',
  async (id) => {
    const { pending, tick, setHidden, view } = await play(id);
    expect(pending.size).toBe(0);
    tick(8000);
    expect(pending.size).toBe(0);
    fireEvent.keyDown(window, { key: ' ', repeat: true });
    expect(pending.size).toBe(0);
    fireEvent.keyDown(window, { key: ' ' });
    expect(pending.size).toBe(1);
    tick();
    tick();
    expect(pending.size).toBe(1);
    setHidden(true);
    expect(pending.size).toBe(0);
    tick(12_000);
    setHidden(false);
    tick();
    expect(pending.size).toBe(1);
    if (id === 'bubble-pop') {
      for (let i = 0; i < 20; i++) tick(150);
      expect(pending.size).toBe(0);
    }
    view.unmount();
    expect(pending.size).toBe(0);
  },
);

it.each(['brick-breaker', 'bubble-pop', 'sky-fighter'] as const)(
  'returns %s keyboard control from an action when steering',
  async (id) => {
    const { canvas, view } = await play(id);
    const action = view.container.querySelector<HTMLButtonElement>(
      id === 'bubble-pop' ? '.bu-swap-btn' : '.game-topbar button:last-child',
    )!;
    action.focus();
    expect(fireEvent.keyDown(action, { key: ' ', code: 'Space' })).toBe(true);
    expect(fireEvent.keyDown(action, { key: 'ArrowRight' })).toBe(false);
    expect(canvas).toHaveFocus();
    fireEvent.keyUp(canvas, { key: 'ArrowRight' });
    if (id !== 'sky-fighter')
      expect(fireEvent.keyDown(canvas, { key: ' ', code: 'Space' })).toBe(false);
  },
);

it('keeps the paddle responsive before launch, including a lost keyup', async () => {
  const { pending, tick } = await play('brick-breaker');
  const paddle = () =>
    (window as unknown as { __bbState: () => { paddleX: number } }).__bbState().paddleX;
  const x = paddle();
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  fireEvent.keyDown(window, { code: 'KeyA', key: 'a' });
  tick();
  fireEvent.keyUp(window, { key: 'ArrowLeft' });
  tick();
  expect(paddle()).toBeLessThan(x);
  const after = paddle();
  fireEvent.blur(window);
  tick();
  expect(pending.size).toBe(0);
  expect(paddle()).toBe(after);
});

it('clears a cancelled guide without spending a shot and saves visible thinking time only', async () => {
  const { pending, tick, canvas, setHidden, view } = await play('bubble-pop');
  const session = () => (window as unknown as { __buState: () => object }).__buState();
  const initial = session();
  tick(1240);
  fireEvent.pointerDown(canvas, { pointerId: 1 });
  tick();
  expect(pending.size).toBe(0);
  fireEvent.pointerDown(canvas, { pointerId: 2 });
  fireEvent.pointerUp(canvas, { pointerId: 2 });
  expect(pending.size).toBe(0);
  fireEvent.lostPointerCapture(canvas, { pointerId: 1 });
  expect(pending.size).toBe(1);
  tick();
  fireEvent.pointerUp(canvas, { pointerId: 1 });
  expect(pending.size).toBe(0);
  expect(session()).toBe(initial);
  setHidden(true);
  tick(30_000);
  setHidden(false);
  tick(1100);
  view.unmount();
  await settle();
  expect(JSON.parse(store.get('bu.stats')!).totalPlaySeconds).toBe(2);
});

it('finishes the boss animation after backgrounding and parks at the choice', async () => {
  const { pending, tick, setHidden, view } = await play('sky-fighter');
  const game = window as unknown as { __sfState: () => object; __sfSetState: (s: object) => void };
  const initial = game.__sfState();
  game.__sfSetState({
    ...initial,
    boss: { kind: 'fighter', x: 160, y: 100, radius: 22, hp: 1, maxHp: 2 },
  });
  tick(0);
  game.__sfSetState({ ...initial, status: 'reward', rewardOptions: ['life', 'spread'] });
  tick();
  expect(pending.size).toBe(1);
  setHidden(true);
  tick(10_000);
  setHidden(false);
  for (let i = 0; i < 50; i++) tick(50);
  expect(pending.size).toBe(0);
  const choices = view.container.querySelectorAll('.sf-reward-btn');
  expect(choices).toHaveLength(2);
  expect(choices[0]).toHaveFocus();
  fireEvent.keyDown(choices[0]!, { key: 'Tab', shiftKey: true });
  expect(choices[1]).toHaveFocus();
  setHidden(true);
  setHidden(false);
  expect(pending.size).toBe(0);
  fireEvent.click(choices[0]!);
  expect(pending.size).toBe(1);
});
