import { beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_LINK_SCHEME } from '@simple-games/brand';
import { REMOTE_INVITE_PREFIX, REMOTE_APP_PREFIX } from './remoteLinkFormat';
import { remoteGameTarget } from './remoteGameLink';

const platform = vi.hoisted(() => ({ value: 'android' }));
vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => true,
    getPlatform: () => platform.value,
  },
}));
const link = (kind: string, gameId = 'yacht', v = 2) =>
  `${APP_LINK_SCHEME}://remote#` +
  btoa(JSON.stringify({ v, kind, id: 'a'.repeat(32), listing: JSON.stringify({ gameId }) }))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
beforeEach(() => {
  platform.value = 'android';
});
describe('remote invitation routing', () => {
  it('routes offers to the selected game and replies back to the retained room', () => {
    expect(remoteGameTarget(link('offer'))).toEqual({ kind: 'offer', gameId: 'yacht' });
    expect(remoteGameTarget(link('answer', 'yacht', 1))).toEqual({ kind: 'answer', gameId: null });
  });
  it('accepts only the fixed HTTPS invite landing and rejects v2 answers or unknown versions', () => {
    const https = link('offer').replace(REMOTE_APP_PREFIX, REMOTE_INVITE_PREFIX);
    expect(remoteGameTarget(https)).toEqual({ kind: 'offer', gameId: 'yacht' });
    expect(remoteGameTarget(https.replace('snapmeal.workers.dev', 'evil.example'))).toBeNull();
    expect(remoteGameTarget(link('answer'))).toBeNull();
    expect(remoteGameTarget(link('offer', 'yacht', 3))).toBeNull();
  });
  it('does not confuse game share, Club, unknown games or malformed links with invitations', () => {
    expect(remoteGameTarget(`${APP_LINK_SCHEME}://share/yacht`)).toBeNull();
    expect(remoteGameTarget('https://club.pixapps.ai/join#hello')).toBeNull();
    expect(remoteGameTarget(link('offer', 'snake'))).toBeNull();
    expect(remoteGameTarget(link('offer') + '/bad')).toBeNull();
    expect(remoteGameTarget('x'.repeat(18001))).toBeNull();
  });
  it('keeps iOS-withheld titles closed through the invitation door', () => {
    platform.value = 'ios';
    expect(remoteGameTarget(link('offer', 'blackjack'))).toBeNull();
    expect(remoteGameTarget(link('offer', 'texas-holdem'))).toBeNull();
    expect(remoteGameTarget(link('offer', 'ludo'))?.gameId).toBe('ludo');
  });
});
