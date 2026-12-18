import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './components/ConfirmDialog';
import { useHardwareBackExit } from './useHardwareBackExit';

const { subscriptions } = vi.hoisted(() => ({
  subscriptions: [] as Array<{
    callback: () => void;
    complete: (handle: { remove: () => Promise<void> }) => void;
  }>,
}));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: (_name: string, callback: () => void) =>
      new Promise<{ remove: () => Promise<void> }>((complete) => {
        subscriptions.push({ callback, complete });
      }),
  },
}));
function Surface({ active, onExit }: { active: boolean; onExit: () => void }) {
  useHardwareBackExit(onExit, active);
  return null;
}
afterEach(() => {
  cleanup();
  subscriptions.length = 0;
});
it('ignores a hidden surface immediately, even while native registration or removal is pending', async () => {
  const exit = vi.fn();
  const view = render(<Surface active onExit={exit} />);
  const first = subscriptions[0]!;
  first.callback();
  expect(exit).toHaveBeenCalledTimes(1);
  view.rerender(<Surface active={false} onExit={exit} />);
  first.callback();
  expect(exit).toHaveBeenCalledTimes(1);
  const removed = vi.fn(async () => {});
  await act(async () => {
    first.complete({ remove: removed });
  });
  expect(removed).toHaveBeenCalledTimes(1);
  view.rerender(<Surface active onExit={exit} />);
  first.callback();
  subscriptions[1]!.callback();
  expect(exit).toHaveBeenCalledTimes(2);
});
it('does not claim back-button ownership while initially hidden', () => {
  render(<Surface active={false} onExit={vi.fn()} />);
  expect(subscriptions).toHaveLength(0);
});

it('cancels the top visible question with the current callback and the same listener', () => {
  const exit = vi.fn();
  const cancel = vi.fn();
  const latest = vi.fn();
  const hidden = vi.fn();
  const confirm = vi.fn();
  const question = (onCancel: () => void) => (
    <ConfirmDialog
      open
      title="Restart?"
      cancelLabel="Cancel"
      confirmLabel="Restart"
      onCancel={onCancel}
      onConfirm={confirm}
    />
  );
  const tree = (onCancel?: () => void) => (
    <>
      <Surface active onExit={exit} />
      {onCancel && question(onCancel)}
      <div hidden inert>
        {question(hidden)}
      </div>
    </>
  );
  const view = render(tree(cancel));
  view.rerender(tree(latest));
  expect(subscriptions).toHaveLength(1);
  act(subscriptions[0]!.callback);
  expect(latest).toHaveBeenCalledTimes(1);
  expect(exit).not.toHaveBeenCalled();
  view.rerender(tree());
  act(subscriptions[0]!.callback);
  expect(exit).toHaveBeenCalledTimes(1);
  expect(cancel).not.toHaveBeenCalled();
  expect(confirm).not.toHaveBeenCalled();
  expect(hidden).not.toHaveBeenCalled();
  expect(subscriptions).toHaveLength(1);
});
