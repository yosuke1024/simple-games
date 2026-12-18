import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OnlineNotificationChoice,
  type OnlineNotificationChoiceProps,
} from './OnlineNotificationChoice';
const native = vi.hoisted(() => ({ request: vi.fn(), available: true }));
vi.mock('./notifications', () => ({
  matchNotifications: { requestPermission: native.request },
  matchNotificationsAvailable: () => native.available,
}));
vi.mock('@/state/SettingsContext', () => ({ useSettings: () => ({ locale: 'en' }) }));
const granted = {
  permission: 'granted',
  pushAvailable: true,
  token: { provider: 'apns', value: 'a'.repeat(64), environment: 'production' },
};
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
function props(): OnlineNotificationChoiceProps {
  return {
    disabled: false,
    prepare: vi.fn(async () => true),
    register: vi.fn(async () => 'b'.repeat(32)),
    onBusy: vi.fn(),
    onChange: vi.fn(),
  };
}
beforeEach(() => {
  native.available = true;
  native.request.mockReset().mockResolvedValue(granted);
});
afterEach(cleanup);
describe('online notification opt-in', () => {
  it('does no permission or registration work until chosen and prevents duplicate attempts', async () => {
    const value = props();
    const preparing = deferred<boolean>();
    vi.mocked(value.prepare).mockReturnValue(preparing.promise);
    render(<OnlineNotificationChoice {...value} />);
    expect(value.prepare).not.toHaveBeenCalled();
    expect(native.request).not.toHaveBeenCalled();
    const choice = screen.getByRole('checkbox');
    fireEvent.click(choice);
    fireEvent.click(choice);
    expect(value.prepare).toHaveBeenCalledOnce();
    expect(value.onBusy).toHaveBeenCalledExactlyOnceWith(true);
    await act(async () => preparing.resolve(true));
    await waitFor(() => expect(value.onChange).toHaveBeenCalledOnce());
    expect(value.register).toHaveBeenCalledWith(granted.token, 'en');
    expect(value.onBusy).toHaveBeenLastCalledWith(false);
  });
  it('does not ask permission when the platform service is unavailable', async () => {
    const value = props();
    vi.mocked(value.prepare).mockResolvedValue(false);
    render(<OnlineNotificationChoice {...value} />);
    fireEvent.click(screen.getByRole('checkbox'));
    await screen.findByRole('status');
    expect(native.request).not.toHaveBeenCalled();
    expect(value.register).not.toHaveBeenCalled();
    expect(value.onBusy).toHaveBeenLastCalledWith(false);
  });
  it('keeps denied permission optional and does not register a destination', async () => {
    native.request.mockResolvedValue({ permission: 'denied', pushAvailable: true });
    const value = props();
    render(<OnlineNotificationChoice {...value} />);
    fireEvent.click(screen.getByRole('checkbox'));
    expect(await screen.findByRole('status')).toHaveTextContent('Allow notifications in Settings');
    expect(value.register).not.toHaveBeenCalled();
    expect(value.onChange).not.toHaveBeenCalled();
  });
  it.each(['prepare', 'register'] as const)(
    'releases parent busy and ignores a late %s after leaving',
    async (step) => {
      const value = props();
      const preparation = deferred<boolean>();
      const registration = deferred<string>();
      if (step === 'prepare') vi.mocked(value.prepare).mockReturnValue(preparation.promise);
      else vi.mocked(value.register).mockReturnValue(registration.promise);
      const view = render(<OnlineNotificationChoice {...value} />);
      fireEvent.click(screen.getByRole('checkbox'));
      if (step === 'register') await waitFor(() => expect(value.register).toHaveBeenCalledOnce());
      view.unmount();
      expect(value.onBusy).toHaveBeenLastCalledWith(false);
      await act(async () => {
        preparation.resolve(true);
        registration.resolve('b'.repeat(32));
      });
      expect(value.onChange).not.toHaveBeenCalled();
      expect(value.onBusy).toHaveBeenCalledTimes(2);
      if (step === 'prepare') expect(native.request).not.toHaveBeenCalled();
    },
  );
  it('turns off this recruitment without asking permission again', () => {
    const value = props();
    render(
      <OnlineNotificationChoice
        {...value}
        value={{
          deviceId: 'b'.repeat(32),
          locale: 'en',
          title: 'Simple Games',
          body: 'Join request',
        }}
      />,
    );
    fireEvent.click(screen.getByRole('checkbox'));
    expect(value.onChange).toHaveBeenCalledExactlyOnceWith(undefined);
    expect(native.request).not.toHaveBeenCalled();
  });
});
