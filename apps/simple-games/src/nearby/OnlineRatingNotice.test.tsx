import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OnlineRatingNotice } from './OnlineRatingNotice';
import { GroupChatPanel } from './GroupChatPanel';
import type { OnlineRound } from './onlineRound';
vi.mock('../state/SettingsContext', () => ({ useSettings: () => ({ locale: 'en' }) }));
afterEach(cleanup);
const online = (state = 'settled') =>
  ({
    context: { clubName: 'PixApps Club' },
    ratingUpdates: [
      {
        matchId: 'one',
        round: 1,
        state,
        change: state === 'settled' ? { before: 1000, after: 1016 } : undefined,
        checking: false,
        canCheck: state === 'pending',
      },
    ],
    retryRating: vi.fn(),
  }) as unknown as OnlineRound;
describe('verified rating notices', () => {
  it('shows a compact own result without requiring chat and is absent for Nearby play', () => {
    const view = render(<OnlineRatingNotice online={online()} round={1} />);
    expect(screen.getByRole('status')).toHaveTextContent(
      'PixApps Club · Your rating: 1000 → 1016 (+16)',
    );
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    view.rerender(<OnlineRatingNotice />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
  it('keeps the system result visible when peer chat is hidden, without a report/send action', () => {
    render(
      <GroupChatPanel
        messages={[{ id: 1, seat: 1, name: 'Peer', text: 'Hello', at: 1 }]}
        ownSeat={0}
        onReport={vi.fn()}
        systemMessages={<OnlineRatingNotice online={online()} chat />}
      />,
    );
    fireEvent.click(screen.getByText('Chat', { selector: 'summary' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hide incoming chat' }));
    expect(screen.queryByText('Hello')).not.toBeInTheDocument();
    expect(screen.getByText('Match result')).toBeVisible();
    expect(screen.getByText(/1000 → 1016/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Report content' })).not.toBeInTheDocument();
  });
  it('offers an explicit check for a pending result without showing a claimed numeric change', () => {
    const round = online('pending');
    render(<OnlineRatingNotice online={round} round={1} />);
    expect(screen.getByText('Checking rating…')).toBeInTheDocument();
    expect(screen.queryByText(/1000/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Check rating' }));
    expect(round.retryRating).toHaveBeenCalledExactlyOnceWith('one');
  });
});
