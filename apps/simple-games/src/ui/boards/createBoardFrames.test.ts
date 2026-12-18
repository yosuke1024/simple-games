import { afterEach, expect, it, vi } from 'vitest';
import { createBoardFrames } from './createBoardFrames';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('coalesces input, parks on the last paint and excludes time spent parked or hidden', () => {
  let pending: FrameRequestCallback | undefined;
  const request = vi.fn((f: FrameRequestCallback) => {
    expect(pending).toBeUndefined();
    pending = f;
    return 0;
  });
  vi.stubGlobal('requestAnimationFrame', request);
  vi.stubGlobal('cancelAnimationFrame', () => {
    pending = undefined;
  });
  const tick = (t: number) => {
    const frame = pending;
    pending = undefined;
    expect(frame).toBeDefined();
    frame!(t);
  };
  const steps: number[] = [];
  let playing = false;
  const loop = createBoardFrames(250, (dt) => {
    steps.push(dt);
    return playing;
  });
  loop.start();
  loop.start();
  tick(100);
  expect(pending).toBeUndefined();
  expect(request).toHaveBeenCalledTimes(1);
  playing = true;
  loop.start();
  tick(10_000);
  loop.start();
  tick(10_016);
  tick(10_980);
  loop.stop();
  expect(pending).toBeUndefined();
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  loop.start();
  expect(pending).toBeUndefined();
  hidden.mockReturnValue(false);
  loop.start();
  tick(20_000);
  playing = false;
  tick(20_015);
  expect(pending).toBeUndefined();
  expect(steps).toEqual([0, 0, 16, 250, 0, 15]);
});
