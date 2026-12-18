import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SUPPORT_EMAIL } from '@simple-games/brand';
import { ReportDialog } from './ReportDialog';
import { en } from './i18n/en';

vi.mock('../state/SettingsContext', () => ({ useSettings: () => ({ locale: 'en' }) }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('selected-content report', () => {
  it('requires a reason and explicit review before an email draft or copy, with only selected content', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    render(
      <ReportDialog
        target={{ title: 'Yacht · Pixel', content: 'Selected message & only this' }}
        onClose={() => {}}
      />,
    );
    expect(screen.getByRole('heading', { name: en.report })).toHaveFocus();
    const copy = screen.getByRole('button', { name: en.reportCopy });
    expect(copy).toBeDisabled();
    expect(screen.getByText(en.reportEmail)).not.toHaveAttribute('href');
    expect(writeText).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(copy).toBeDisabled();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: en.reportHarassment } });
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    fireEvent.click(screen.getByRole('checkbox'));
    const preview = (screen.getByRole('textbox') as HTMLTextAreaElement).value;
    const link = new URL(screen.getByRole('link', { name: en.reportEmail }).getAttribute('href')!);
    expect(link.pathname).toBe(SUPPORT_EMAIL);
    expect(link.searchParams.get('body')).toBe(preview);
    expect(preview).toBe(
      'Simple Games — Yacht · Pixel\n\nHarassment or threats\n\nSelected message & only this',
    );
    fireEvent.click(copy);
    expect(await screen.findByRole('status')).toHaveTextContent(en.reportCopied);
    expect(writeText).toHaveBeenCalledExactlyOnceWith(`${SUPPORT_EMAIL}\n\n${preview}`);
  });

  it('ignores a pending copy when the reason or the review changes', async () => {
    let finish!: () => void;
    const writeText = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    render(
      <ReportDialog target={{ title: 'Table', content: 'The one message' }} onClose={() => {}} />,
    );
    const reason = screen.getByRole('combobox');
    const accept = screen.getByRole('checkbox');
    const copy = screen.getByRole('button', { name: en.reportCopy });
    expect(accept).toBeDisabled();
    fireEvent.change(reason, { target: { value: en.reportOther } });
    fireEvent.click(accept);
    fireEvent.click(copy);
    expect(copy).toBeDisabled();
    fireEvent.change(reason, { target: { value: en.reportHarassment } });
    expect(accept).not.toBeChecked();
    expect(screen.queryByRole('link')).toBeNull();
    await act(async () => finish());
    expect(screen.queryByRole('status')).toBeNull();
    expect(writeText).toHaveBeenCalledOnce();
    fireEvent.click(accept);
    fireEvent.click(copy);
    fireEvent.click(accept);
    await act(async () => finish());
    expect(screen.queryByRole('status')).toBeNull();
    expect(writeText).toHaveBeenCalledTimes(2);
  });

  it('keeps the next control focused when a delayed clipboard request fails', async () => {
    let fail!: () => void;
    const request = new Promise<void>((_, reject) => {
      fail = () => reject(new Error('unavailable'));
    });
    vi.stubGlobal('navigator', { clipboard: { writeText: () => request } });
    render(
      <ReportDialog target={{ title: 'History', content: 'One message' }} onClose={() => {}} />,
    );
    const control = screen.getByRole('button', { name: en.reportCopy });
    const reason = screen.getByRole('combobox');
    fireEvent.change(reason, { target: { value: en.reportOther } });
    fireEvent.click(screen.getByRole('checkbox'));
    control.focus();
    fireEvent.click(control);
    reason.focus();
    await act(async () => fail());
    expect(screen.getByRole('status')).toHaveTextContent(en.reportCopyFailed);
    expect(reason).toHaveFocus();
  });

  it('keeps selectable evidence on clipboard failure and closes without sending on Escape', async () => {
    const writeText = vi.fn(async () => {
      throw new Error('clipboard unavailable');
    });
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const close = vi.fn();
    render(
      <ReportDialog
        target={{ title: 'History', content: 'Unfiltered selected evidence' }}
        onClose={close}
      />,
    );
    fireEvent.change(screen.getByRole('combobox'), { target: { value: en.reportOther } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: en.reportCopy }));
    expect(await screen.findByRole('status')).toHaveTextContent(en.reportCopyFailed);
    const field = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect(field.value).toContain('Unfiltered selected evidence');
    expect(field).toHaveFocus();
    expect(field).toHaveAccessibleDescription(en.reportCopyFailed);
    const reason = screen.getByRole('status');
    expect(field.closest('label')?.nextElementSibling).toBe(reason);
    expect(field.selectionStart).toBe(0);
    expect(field.selectionEnd).toBe(field.value.length);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(close).toHaveBeenCalledOnce();
  });
});
