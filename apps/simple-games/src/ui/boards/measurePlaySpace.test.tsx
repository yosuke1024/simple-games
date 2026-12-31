import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { measurePlaySpace } from './measurePlaySpace';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('updates only the board content box after layout changes and disconnects on exit', () => {
  let resized: ResizeObserverCallback;
  let observer: ResizeObserver;
  const observe = vi.fn();
  const disconnect = vi.fn();
  class Observer {
    constructor(callback: ResizeObserverCallback) {
      resized = callback;
      observer = this;
    }
    observe = observe;
    unobserve = vi.fn();
    disconnect = disconnect;
  }
  vi.stubGlobal('ResizeObserver', Observer);
  const view = render(<div ref={measurePlaySpace} data-testid="board" />);
  const slot = view.getByTestId('board');
  expect(observe).toHaveBeenCalledWith(slot);
  for (const [width, height] of [
    [390, 520],
    [345.5, 236],
    [350, 174],
  ] as const) {
    const entry: ResizeObserverEntry = {
      target: slot,
      contentRect: new DOMRect(0, 0, width, height),
      borderBoxSize: [],
      contentBoxSize: [],
      devicePixelContentBoxSize: [],
    };
    resized!([entry], observer!);
    expect(slot.style.getPropertyValue('--tt-box-width')).toBe(width + 'px');
    expect(slot.style.getPropertyValue('--tt-box-height')).toBe(height + 'px');
  }
  expect(observe).toHaveBeenCalledTimes(1);
  view.unmount();
  expect(disconnect).toHaveBeenCalledTimes(1);
});

it('leaves the CSS defaults in effect if no observer is available', () => {
  vi.stubGlobal('ResizeObserver', undefined);
  const view = render(<div ref={measurePlaySpace} data-testid="board" />);
  expect(view.getByTestId('board').style.getPropertyValue('--tt-box-height')).toBe('');
});
