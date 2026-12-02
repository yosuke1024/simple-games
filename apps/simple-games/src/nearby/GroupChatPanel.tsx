import { useState, type ReactNode } from 'react';
import type { GroupChatMessage } from './groupChat';
import { useNearbyText } from './i18n';
import { isChatText } from './session';
import { filteredNearbyText } from './contentFilter';

export function GroupChatPanel({
  messages,
  ownSeat,
  canSend = false,
  pending = '',
  pendingStatus = 'sending',
  onSend,
  onReport,
  systemMessages,
}: {
  messages: readonly GroupChatMessage[];
  ownSeat?: number;
  canSend?: boolean;
  pending?: string;
  pendingStatus?: 'sending' | 'failed';
  onSend?: (text: string) => boolean;
  onReport: (content: string) => void;
  systemMessages?: ReactNode;
}) {
  const n = useNearbyText();
  const [text, setText] = useState('');
  const [hidden, setHidden] = useState(false);
  const safe = (value: string) => filteredNearbyText(value, n('contentHidden'));
  return (
    <details className="nearby-card group-chat">
      <summary>{n('chat')}</summary>
      <button type="button" className="btn btn-ghost" onClick={() => setHidden(!hidden)}>
        {n(hidden ? 'showChat' : 'hideChat')}
      </button>
      {hidden && <p className="nearby-note">{n('chatHidden')}</p>}
      <div className="group-chat-messages" role="log" aria-label={n('chat')} aria-live="polite">
        {messages
          .filter((message) => !hidden || message.seat === ownSeat)
          .map((message) => (
            <article key={message.id} className="nearby-card">
              <strong>{safe(message.name)}</strong>
              <p>{safe(message.text)}</p>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => onReport(`${message.name}\n${message.text}`)}
              >
                {n('report')}
              </button>
            </article>
          ))}
        {systemMessages}
      </div>
      {pending && (
        <p role="status">
          {safe(pending)} · {n(pendingStatus)}
        </p>
      )}
      {onSend && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (canSend && onSend(text.trim())) setText('');
          }}
        >
          <label className="nearby-field">
            {n('message')}
            <input value={text} maxLength={320} onChange={(event) => setText(event.target.value)} />
          </label>
          <p className="nearby-note">{n('chatHint')}</p>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!canSend || !isChatText(text.trim())}
          >
            {n('send')}
          </button>
        </form>
      )}
    </details>
  );
}
