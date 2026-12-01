import { useEffect, useRef, useState } from 'react';
import { Share } from '@capacitor/share';
import { useNearbyText } from '../i18n';
import type { RemotePanelProps } from '../remoteGate';

export function RemotePanel({
  plugin,
  host,
  onJoin,
  onReconnect,
  reconnecting,
  seats = [1],
  incomingLink,
  onLinkConsumed,
}: RemotePanelProps) {
  const n = useNearbyText();
  const [, render] = useState(0);
  const [input, setInput] = useState('');
  const consumed = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => plugin.subscribe(() => render((n) => n + 1)), [plugin]);
  const run = async (action: () => unknown) => {
    if (busy) return;
    setBusy(true);
    setError(false);
    setCopied(false);
    try {
      await action();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!incomingLink || busy || consumed.current === incomingLink) return;
    consumed.current = incomingLink;
    void run(async () => {
      try {
        const result = await plugin.receiveLink(incomingLink);
        if (result.peerId) await onJoin(result.peerId);
      } finally {
        onLinkConsumed?.();
      }
    });
    // Callbacks change as the controller renders; the link is consumed once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingLink, plugin, busy]);
  const outputs = plugin.outgoingLinks;
  const status = plugin.connectionStatus;
  const failed = error || status === 'failed';
  const waiting = !failed && (busy || status === 'connecting' || outputs.length > 0);
  if (!reconnecting && plugin.authenticated() && !outputs.length && (!host || seats.length === 0))
    return null;
  return (
    <section className="nearby-card nearby-stack" aria-label={n('remoteInternet')}>
      <h3>{n('remoteInternet')}</h3>
      <p className="nearby-note">{n('remoteBetaNotice')}</p>
      {(reconnecting || status === 'failed') && (
        <button
          type="button"
          className="btn btn-secondary"
          disabled={busy}
          onClick={() => void run(onReconnect ?? (() => plugin.retryConnections()))}
        >
          {n('remoteRetry')}
        </button>
      )}
      {host &&
        !reconnecting &&
        seats.map((seat) => (
          <button
            key={seat}
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={() => void run(() => plugin.createInvite(seat))}
          >
            {seats.length > 1 ? n('remoteCreateSeat', { seat: seat + 1 }) : n('remoteCreate')}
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
              disabled={busy}
              onClick={() => void run(() => Share.share({ text: output.link }))}
            >
              {n('remoteShare')}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await navigator.clipboard.writeText(output.link);
                  setCopied(true);
                })
              }
            >
              {copied ? n('remoteCopied') : n('remoteCopy')}
            </button>
          </div>
        </div>
      ))}
      {!host && !reconnecting && status !== 'connecting' && status !== 'connected' && (
        <form
          className="nearby-stack"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              const result = await plugin.receiveLink(input);
              setInput('');
              if (result.peerId) await onJoin(result.peerId);
            });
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
          <button className="btn btn-primary" disabled={busy || !input.trim()}>
            {n('remoteOpen')}
          </button>
        </form>
      )}
      {failed && <p role="alert">{n('remoteError')}</p>}
      {waiting && (
        <p role="status" aria-busy="true">
          {n('remoteWaiting')}
        </p>
      )}
      {status === 'connected' && !waiting && <p role="status">{n('remoteConnected')}</p>}
    </section>
  );
}
