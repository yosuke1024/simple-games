import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GroupChatPanel } from './GroupChatPanel';
import { en } from './i18n/en';
vi.mock('../state/SettingsContext', () => ({ useSettings: () => ({ locale: 'en' }) }));
afterEach(cleanup);
const messages = [
  { id: 1, seat: 0, name: 'Host', text: 'Welcome', at: 1 },
  { id: 2, seat: 2, name: 'Chika', text: 'Hello', at: 2 },
];
function openChat() {
  fireEvent.click(screen.getByText(en.chat, { selector: 'summary' }));
}
describe('group conversation panel', () => {
  it('stays collapsed initially and hides incoming messages without deleting them', () => {
    render(<GroupChatPanel messages={messages} ownSeat={2} onReport={() => {}} />);
    expect(screen.getByText('Welcome')).not.toBeVisible();
    openChat();
    fireEvent.click(screen.getByRole('button', { name: en.hideChat }));
    expect(screen.queryByText('Welcome')).not.toBeInTheDocument();
    expect(screen.getByText('Hello')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: en.showChat }));
    expect(screen.getByText('Welcome')).toBeVisible();
  });
  it('reports only the selected sender and message, and leaves history read-only', () => {
    const report = vi.fn();
    render(<GroupChatPanel messages={messages} onReport={report} />);
    openChat();
    fireEvent.click(screen.getAllByRole('button', { name: en.report })[1]!);
    expect(report).toHaveBeenCalledExactlyOnceWith('Chika\nHello');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
  it('retains rejected drafts and clears only an accepted send', () => {
    const send = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(<GroupChatPanel messages={[]} canSend onSend={send} onReport={() => {}} />);
    openChat();
    const input = screen.getByRole('textbox', { name: en.message });
    fireEvent.change(input, { target: { value: 'Hi 🦊' } });
    fireEvent.click(screen.getByRole('button', { name: en.send }));
    expect(input).toHaveValue('Hi 🦊');
    fireEvent.click(screen.getByRole('button', { name: en.send }));
    expect(input).toHaveValue('');
  });
});
