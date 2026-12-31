import { act, render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { expect, vi } from 'vitest';
import { settingsSchema } from '@/storage/schemas';
import { SettingsProvider } from '@/state/SettingsContext';
import { ClubBridgeContext, type ClubBridge } from '@/ui/clubBridge';

/** Exercise real result screens with a joined Club and no external writes. */
export async function renderWithClub(root: ReactElement) {
  const sendResult = vi.fn<ClubBridge['sendResult']>().mockResolvedValue([]);
  const connection = {
    endpoint: 'https://club.invalid',
    clubId: 'c',
    clubName: 'Kitchen',
    nickname: 'One',
    role: 'member' as const,
  };
  const view = render(
    <SettingsProvider
      initialSettings={{
        ...settingsSchema.defaultValue(),
        language: 'en',
        reducedMotion: true,
        sound: false,
        vibration: false,
      }}
    >
      <ClubBridgeContext.Provider value={{ connections: [connection], sendResult }}>
        {root}
      </ClubBridgeContext.Provider>
    </SettingsProvider>,
  );
  await act(async () => undefined);
  expect(view.container.querySelector('.game-screen')).toBeInTheDocument();
  expect(sendResult).not.toHaveBeenCalled();
  return { view, sendResult };
}
