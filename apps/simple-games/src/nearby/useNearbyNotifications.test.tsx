import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const fixture = vi.hoisted(() => ({
  request: vi.fn(),
  status: vi.fn(),
  arm: vi.fn(),
  clear: vi.fn(),
  target: null as { sessionId: string } | null,
}));
vi.mock('./notifications', () => ({
  matchNotificationsAvailable: () => true,
  matchNotifications: { requestPermission: fixture.request, getStatus: fixture.status },
  armNearbyNotification: fixture.arm,
  clearNearbyNotification: fixture.clear,
  currentNearbyNotificationTarget: () => fixture.target,
}));
vi.mock('./i18n', () => ({ useNearbyText: () => (key: string) => key }));
import { useNearbyNotifications } from './useNearbyNotifications';
function Harness() {
  const alerts = useNearbyNotifications('reversi', 'Reversi');
  return (
    <>
      {alerts.control}
      <button disabled={alerts.busy} onClick={() => void alerts.arm()}>
        Host
      </button>
      <button onClick={() => void alerts.clear()}>Stop</button>
    </>
  );
}
beforeEach(() => {
  fixture.target = null;
  fixture.request.mockReset().mockResolvedValue({ permission: 'granted' });
  fixture.status.mockReset().mockResolvedValue({ permission: 'granted' });
  fixture.arm.mockReset().mockImplementation(async () => {
    fixture.target = { sessionId: 'current-room' };
    return fixture.target;
  });
  fixture.clear.mockReset().mockResolvedValue(undefined);
});
afterEach(cleanup);
describe('Nearby notification opt-in', () => {
  it('does not request permissions or arm alerts on ordinary hosting', async () => {
    render(<Harness />);
    await act(async () => fireEvent.click(screen.getByText('Host')));
    expect(fixture.request).not.toHaveBeenCalled();
    expect(fixture.status).not.toHaveBeenCalled();
    expect(fixture.arm).not.toHaveBeenCalled();
  });
  it('waits for explicit permission, then arms only when the host starts and clears on stop', async () => {
    let allow!: (value: { permission: string }) => void;
    fixture.request.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          allow = resolve;
        }),
    );
    render(<Harness />);
    fireEvent.click(screen.getByRole('checkbox'));
    expect(fixture.request).toHaveBeenCalledExactlyOnceWith({ online: false });
    expect(screen.getByText('Host')).toBeDisabled();
    expect(fixture.arm).not.toHaveBeenCalled();
    await act(async () => allow({ permission: 'granted' }));
    expect(screen.getByRole('checkbox')).toBeChecked();
    await act(async () => fireEvent.click(screen.getByText('Host')));
    expect(fixture.arm).toHaveBeenCalledExactlyOnceWith('reversi', {
      title: 'Reversi',
      body: 'matchNotifyBody',
    });
    await act(async () => fireEvent.click(screen.getByText('Stop')));
    expect(fixture.clear).toHaveBeenCalledWith('current-room');
  });
  it('leaves hosting available when permission is declined without arming notifications', async () => {
    fixture.request.mockResolvedValue({ permission: 'denied' });
    render(<Harness />);
    await act(async () => fireEvent.click(screen.getByRole('checkbox')));
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    expect(screen.getByRole('status')).toHaveTextContent('matchNotifyPermission');
    await act(async () => fireEvent.click(screen.getByText('Host')));
    expect(fixture.arm).not.toHaveBeenCalled();
  });
  it('does not re-prompt when permission was revoked before hosting', async () => {
    render(<Harness />);
    await act(async () => fireEvent.click(screen.getByRole('checkbox')));
    fixture.status.mockResolvedValue({ permission: 'denied' });
    await act(async () => fireEvent.click(screen.getByText('Host')));
    expect(fixture.request).toHaveBeenCalledTimes(1);
    expect(fixture.arm).not.toHaveBeenCalled();
    expect(screen.getByRole('checkbox')).not.toBeChecked();
  });
  it('clears the owned room if the view unmounts during native arming', async () => {
    let finish!: () => void;
    fixture.arm.mockImplementationOnce(() => {
      fixture.target = { sessionId: 'current-room' };
      return new Promise<void>((resolve) => {
        finish = resolve;
      });
    });
    const view = render(<Harness />);
    await act(async () => fireEvent.click(screen.getByRole('checkbox')));
    await act(async () => fireEvent.click(screen.getByText('Host')));
    view.unmount();
    expect(fixture.clear).toHaveBeenCalledWith('current-room');
    await act(async () => finish());
  });
});
