import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ScreenFrame } from './common';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function editor() {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
  const viewport = Object.assign(new EventTarget(), { height: 640, offsetTop: 0, scale: 1 });
  vi.stubGlobal('visualViewport', viewport);
  const view = render(
    <ScreenFrame title="Join" t={() => 'Back'} onBack={() => {}}>
      <input aria-label="Name" />
      <input type="checkbox" />
    </ScreenFrame>,
  );
  const field = screen.getByRole('textbox');
  const body = field.closest<HTMLElement>('.club-body')!;
  const root = body.parentElement!;
  const rect = (top: number, bottom: number) => new DOMRect(0, top, 320, bottom - top);
  const size = { height: 640 };
  vi.spyOn(root, 'getBoundingClientRect').mockImplementation(() => rect(0, size.height));
  vi.spyOn(body, 'getBoundingClientRect').mockImplementation(() =>
    rect(
      72,
      size.height -
        (parseFloat(root.style.paddingBottom) || 0) -
        (parseFloat(body.style.marginBottom) || 0),
    ),
  );
  vi.spyOn(field, 'getBoundingClientRect').mockImplementation(() =>
    rect(438 - body.scrollTop, 486 - body.scrollTop),
  );
  function resize(height: number, scale = 1, offset = 0) {
    viewport.height = height;
    viewport.scale = scale;
    viewport.offsetTop = offset;
    viewport.dispatchEvent(new Event('resize'));
    vi.advanceTimersToNextFrame();
  }
  return { view, root, body, field, size, viewport, resize };
}

it('keeps the focused name above an overlaid keyboard, counting the web reservation once', () => {
  const { root, body, field, resize } = editor();
  root.style.paddingBottom = '116px';
  field.focus();
  resize(320);
  expect(body.getBoundingClientRect().bottom).toBe(320);
  expect(field.getBoundingClientRect().bottom).toBeLessThanOrEqual(316);
  expect(field).toHaveFocus();
  const scroll = body.scrollTop;
  resize(320, 1, 24);
  expect(body.getBoundingClientRect().bottom).toBe(344);
  expect(body.scrollTop).toBe(scroll);
  field.blur();
  resize(640);
  expect(body.style.marginBottom).toBe('');
  expect(root.style.paddingBottom).toBe('116px');
});

it('scrolls only the list when the keyboard has already resized the layout', () => {
  const { body, field, resize, size } = editor();
  field.focus();
  resize(640);
  expect(body.scrollTop).toBe(0);
  size.height = 286;
  resize(286);
  expect(body.style.marginBottom).toBe('');
  expect(field.getBoundingClientRect().bottom).toBeLessThanOrEqual(282);
  expect(window.scrollY).toBe(0);
});

it('sacrifices the inset before clipping a field when only one row fits', () => {
  const { body, field, resize, size } = editor();
  field.focus();
  size.height = 72 + 48;
  resize(size.height);
  expect(field.getBoundingClientRect().top).toBe(body.getBoundingClientRect().top);
  expect(field.getBoundingClientRect().bottom).toBe(body.getBoundingClientRect().bottom);
});

it('leaves zoom and non-text controls alone and releases the pending work on Back', () => {
  const { view, body, field, viewport, resize } = editor();
  screen.getByRole('checkbox').focus();
  resize(320);
  expect(body.scrollTop).toBe(0);
  field.focus();
  resize(240, 1.5);
  expect(body.scrollTop).toBe(0);
  expect(body.style.marginBottom).toBe('');
  viewport.scale = 1;
  viewport.dispatchEvent(new Event('resize'));
  view.unmount();
  vi.advanceTimersToNextFrame();
  expect(body.style.marginBottom).toBe('');
  expect(body.scrollTop).toBe(0);
});
