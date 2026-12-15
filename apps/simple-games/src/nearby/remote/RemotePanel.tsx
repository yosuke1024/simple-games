import { useEffect, useRef, useState } from 'react';
import { Share } from '@capacitor/share';
import { useSettings } from '@/state/SettingsContext';
import { useNearbyText } from '../i18n';
import type { RemotePanelProps } from '../remoteGate';

export function RemotePanel({
  plugin,
  host,
  launching = false,
  onJoin,
  onReconnect,
  reconnecting,
  seats = [1],
  publicSeats = seats,
  humans = 1,
  chatEnabled = false,
  language = 'en',
  onPublish,
  onHostRequested,
  incomingLink,
  onLinkConsumed,
}: RemotePanelProps) {
  const n = useNearbyText();
  const { locale } = useSettings();
  const [, render] = useState(0);
  const [input, setInput] = useState('');
  const consumed = useRef<string | null>(null);
  const searched = useRef<object | null>(null);
  const working = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'public' | 'private' | null>(null);
  const [copied, setCopied] = useState(false);
  const [privateOpen, setPrivateOpen] = useState(!!incomingLink);
  const [stoppedSeen, setStoppedSeen] = useState(false);
  useEffect(() => plugin.subscribe(() => render((value) => value + 1)), [plugin]);
  const run = async (action: () => unknown, kind: 'public' | 'private' = 'public') => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      await action();
    } catch {
      setError(kind);
    } finally {
      working.current = false;
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!incomingLink || launching || busy || consumed.current === incomingLink) return;
    consumed.current = incomingLink;
    searched.current = plugin;
    setPrivateOpen(true);
    void run(async () => {
      try {
        const result = await plugin.receiveLink(incomingLink);
        if (result.peerId) await onJoin(result.peerId);
      } finally {
        onLinkConsumed?.();
      }
    }, 'private');
    // Consume once even when controller callbacks change while joining.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingLink, plugin, busy, launching]);
  useEffect(() => {
    if (
      host ||
      launching ||
      incomingLink ||
      reconnecting ||
      searched.current === plugin ||
      plugin.authenticated()
    )
      return;
    searched.current = plugin;
    const selected = plugin.online?.initialListing;
    if (selected)
      void run(async () => {
        plugin.selectListing(selected);
        const result = await plugin.joinPublic(selected.id);
        if (result.peerId) await onJoin(result.peerId);
      });
    else void run(() => plugin.searchPublic({}));
    // The player already chose Search in setup. Later refreshes are explicit.
  }, [host, launching, incomingLink, reconnecting, plugin, onJoin]);

  const publicState = plugin.publicStatus;
  const publicSeatKey = publicSeats.join(',');
  useEffect(() => {
    // Online controllers keep provisional seats reserved until admission is acknowledged.
    // Raw UI snapshots can already show a human in that seat before the ACK arrives.
    if (plugin.online || !host || publicState !== 'waiting') return;
    plugin.updatePublicSeats(publicSeats, humans);
    // Seat values, not the array made during the parent render, determine updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plugin, host, publicState, publicSeatKey, humans]);
  const cooldown = Math.max(0, Math.ceil((plugin.publicSearchAvailableAt - Date.now()) / 1000));
  useEffect(() => {
    if (cooldown <= 0 || host || reconnecting) return;
    const timer = setTimeout(() => render((value) => value + 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown, host, reconnecting]);

  const outputs = plugin.outgoingLinks;
  const status = plugin.connectionStatus;
  const publicWaiting = publicState === 'waiting';
  const publicBusy =
    launching || busy || ['publishing', 'parked', 'searching', 'joining'].includes(publicState);
  const connected = plugin.authenticated();
  const failed = error || status === 'failed' || publicState === 'failed';
  // The alert a refusal raised stays up while the client only idles: a close is no new attempt,
  // and the client drops the reason when the next attempt starts, so a held reason is always
  // the latest attempt's. A panel instance that has not shown a club-stopped failure shows
  // nothing at idle, so the sentence is never a standing line.
  const online = plugin.online;
  const refused = !!online && plugin.publicRefusal === 'club-stopped';
  const stoppedFailed = refused && publicState === 'failed';
  if (stoppedFailed && !stoppedSeen) setStoppedSeen(true);
  const stoppedUp = stoppedFailed || (stoppedSeen && refused && publicState === 'idle');
  const stoppedText = stoppedUp && online ? online.clubStoppedText(locale) : null;
  if (
    !reconnecting &&
    !failed &&
    !stoppedUp &&
    connected &&
    !outputs.length &&
    !publicWaiting &&
    (!host || !seats.length)
  )
    return null;
  return (
    <section className="nearby-card nearby-stack" aria-label={n('remoteInternet')}>
      <h3>{n('remoteInternet')}</h3>
      {!plugin.online && <p className="nearby-note">{n('remoteBetaNotice')}</p>}
      {reconnecting ? (
        <>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={() => void run(onReconnect ?? (() => plugin.retryConnections()))}
          >
            {n('remoteRetry')}
          </button>
          {failed && <p role="alert">{n('remoteError')}</p>}
        </>
      ) : (
        <>
          {!incomingLink && (!connected || host) && (
            <div className="nearby-stack remote-public">
              {!plugin.online && <h4>{n('remotePublicTitle')}</h4>}
              {host ? (
                <>
                  {!plugin.online && <p className="nearby-note">{n('remotePublicNote')}</p>}
                  {seats.length > 1 && <p className="nearby-note">{n('remotePublicCpu')}</p>}
                  {publicWaiting ? (
                    <>
                      <p role="status">
                        {n(
                          plugin.publicPendingCount > 0
                            ? 'connecting'
                            : plugin.online
                              ? 'groupOpen'
                              : 'remotePublicWaiting',
                        )}
                      </p>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={publicBusy}
                        onClick={() => void run(() => plugin.closePublic())}
                      >
                        {n('remotePublicStop')}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={publicBusy || !seats.length || !!outputs.length}
                      onClick={() =>
                        void run(
                          onPublish ??
                            (() =>
                              plugin.publishPublic({
                                language,
                                chatEnabled,
                                seats: [...publicSeats],
                                humans,
                              })),
                        )
                      }
                    >
                      {n('remotePublicStart')}
                    </button>
                  )}
                </>
              ) : plugin.online?.initialListing ? (
                <>
                  {failed && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={publicBusy}
                      onClick={() =>
                        void run(async () => {
                          const selected = plugin.online!.initialListing!;
                          plugin.selectListing(selected);
                          const result = await plugin.joinPublic(selected.id);
                          if (result.peerId) await onJoin(result.peerId);
                        })
                      }
                    >
                      {n('remoteRetry')}
                    </button>
                  )}
                </>
              ) : (
                <>
                  {plugin.publicListings.slice(0, 3).map((listing, index) => (
                    <article className="remote-candidate" key={listing.id}>
                      <div className="remote-candidate-summary">
                        <strong>{n('remotePublicRoom', { number: index + 1 })}</strong>
                        <span>
                          {n('remotePublicPlayers', {
                            count: listing.humans,
                            capacity: listing.capacity,
                          })}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={publicBusy}
                        aria-label={`${n('remotePublicJoin')} · ${n('remotePublicRoom', { number: index + 1 })}`}
                        onClick={() =>
                          void run(async () => {
                            const result = await plugin.joinPublic(listing.id);
                            if (result.peerId) await onJoin(result.peerId);
                          })
                        }
                      >
                        {n('remotePublicJoin')}
                      </button>
                    </article>
                  ))}
                  {!publicBusy && !plugin.publicListings.length && <p>{n('remotePublicEmpty')}</p>}
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={publicBusy || cooldown > 0}
                    onClick={() => void run(() => plugin.searchPublic({}))}
                  >
                    {n('remotePublicRefresh')}
                  </button>
                  {cooldown > 0 && (
                    <p className="nearby-note">
                      {n('remotePublicCooldown', { seconds: cooldown })}
                    </p>
                  )}
                  {!publicBusy && !plugin.publicListings.length && onHostRequested && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => void run(onHostRequested)}
                    >
                      {n('remotePublicCreate')}
                    </button>
                  )}
                </>
              )}
              {publicBusy && (
                <p role="status" aria-busy="true">
                  {n('remotePublicBusy')}
                </p>
              )}
              {(error === 'public' ||
                publicState === 'failed' ||
                (!privateOpen && status === 'failed') ||
                stoppedUp) && (
                <p role="alert">
                  {stoppedText ?? n(host ? 'remotePublicHostError' : 'remotePublicError')}
                </p>
              )}
            </div>
          )}
          {!plugin.online && !publicWaiting && publicState !== 'joining' && (
            <details
              open={privateOpen || outputs.length > 0}
              onToggle={(event) => setPrivateOpen(event.currentTarget.open)}
            >
              <summary>{n('remotePrivate')}</summary>
              <div className="nearby-stack">
                {host &&
                  seats.map((seat) => (
                    <button
                      key={seat}
                      type="button"
                      className="btn btn-secondary"
                      disabled={publicBusy}
                      onClick={() => void run(() => plugin.createInvite(seat), 'private')}
                    >
                      {seats.length > 1
                        ? n('remoteCreateSeat', { seat: seat + 1 })
                        : n('remoteCreate')}
                    </button>
                  ))}
                {outputs.map((output) => (
                  <div className="nearby-stack" key={output.peerId}>
                    <p>{n('remoteInvite')}</p>
                    <textarea
                      readOnly
                      rows={3}
                      value={output.link}
                      aria-label={n('remoteShare')}
                      style={{ width: '100%', overflowWrap: 'anywhere' }}
                      onFocus={(event) => event.currentTarget.select()}
                    />
                    <div className="nearby-actions">
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={publicBusy}
                        onClick={() =>
                          void run(() => Share.share({ text: output.link }), 'private')
                        }
                      >
                        {n('remoteShare')}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        disabled={publicBusy}
                        onClick={() =>
                          void run(async () => {
                            await navigator.clipboard.writeText(output.link);
                            setCopied(true);
                          }, 'private')
                        }
                      >
                        {copied ? n('remoteCopied') : n('remoteCopy')}
                      </button>
                    </div>
                  </div>
                ))}
                {!host && status !== 'connecting' && status !== 'connected' && (
                  <form
                    className="nearby-stack"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void run(async () => {
                        const result = await plugin.receiveLink(input);
                        setInput('');
                        if (result.peerId) await onJoin(result.peerId);
                      }, 'private');
                    }}
                  >
                    <label>
                      {n('remoteInput')}
                      <textarea
                        rows={3}
                        value={input}
                        autoComplete="off"
                        autoCorrect="off"
                        spellCheck={false}
                        maxLength={18000}
                        onChange={(event) => setInput(event.target.value)}
                        style={{ width: '100%' }}
                      />
                    </label>
                    <button className="btn btn-primary" disabled={publicBusy || !input.trim()}>
                      {n('remoteOpen')}
                    </button>
                  </form>
                )}
                {(error === 'private' || (privateOpen && status === 'failed')) && (
                  <p role="alert">{n('remoteError')}</p>
                )}
                {(status === 'connecting' || outputs.length > 0) && (
                  <p role="status" aria-busy="true">
                    {n('remoteWaiting')}
                  </p>
                )}
              </div>
            </details>
          )}
        </>
      )}
    </section>
  );
}
