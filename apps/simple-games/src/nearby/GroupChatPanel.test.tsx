import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
  it('does not submit invalid text even if the keyboard submits the form while sending is disabled', () => {
    const send = vi.fn();
    render(<GroupChatPanel messages={[]} canSend onSend={send} onReport={() => {}} />);
    openChat();
    const input = screen.getByRole('textbox', { name: en.message });
    const form = input.closest('form')!;
    fireEvent.change(input, { target: { value: '🍵'.repeat(161) } });
    fireEvent.submit(form);
    expect(send).not.toHaveBeenCalled();
    expect(screen.getByText('161 / 160')).toBeVisible();
    fireEvent.change(input, { target: { value: ' 🍵 ' } });
    fireEvent.compositionStart(input);
    fireEvent.submit(form);
    fireEvent.compositionEnd(input);
    expect(send).not.toHaveBeenCalled();
    expect(input).toHaveValue(' 🍵 ');
  });

  it('keeps live rows closed until requested, follows the tail and retains the draft across closing', async () => {
    const transcript = Array.from({ length: 75 }, (_, i) => ({
      id: i + 1,
      seat: 0,
      name: 'Tori',
      at: 1,
      text: 'Test ' + i,
    }));
    render(
      <GroupChatPanel
        messages={transcript}
        ownSeat={1}
        canSend
        onSend={vi.fn()}
        onReport={() => {}}
      />,
    );
    const summary = screen.getByText(en.chat, { selector: 'summary' });
    expect(summary).toHaveAccessibleName(en.unreadChat);
    expect(screen.queryByText('Test 74')).toBeNull();
    openChat();
    expect(await screen.findByText('Test 74')).toBeVisible();
    expect(screen.queryByText('Test 0')).toBeNull();
    expect(screen.getAllByRole('article')).toHaveLength(20);
    fireEvent.change(screen.getByRole('textbox', { name: en.message }), {
      target: { value: 'Unsent' },
    });
    openChat();
    await waitFor(() => expect(screen.queryByText('Test 74')).toBeNull());
    expect(summary).toHaveAccessibleName(en.chat);
    openChat();
    expect(await screen.findByText('Test 74')).toBeVisible();
    expect(screen.getByRole('textbox', { name: en.message })).toHaveValue('Unsent');
  });

  it('retains rejected drafts and clears only an accepted send', () => {
    const send = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(<GroupChatPanel messages={[]} canSend onSend={send} onReport={() => {}} />);
    openChat();
    const input = screen.getByRole('textbox', { name: en.message });
    fireEvent.change(input, { target: { value: 'Hi 🦊' } });
    fireEvent.click(screen.getByRole('button', { name: en.send }));
    expect(input).toHaveValue('Hi 🦊');
    expect(screen.getByText(en.chatUnsent)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: en.send }));
    expect(input).toHaveValue('');
  });
});
