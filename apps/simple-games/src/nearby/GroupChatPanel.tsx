import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { RecentEntries } from './HistoryList';
import { ChatBubble, ChatComposer, LiveMessages } from './NearbyChat';
import type { GroupChatMessage } from './groupChat';
import { useNearbyText } from './i18n';
import { MAX_CHAT_MESSAGES } from './session';
import { filteredNearbyText } from './contentFilter';

export function GroupChatPanel({
  messages,
  ownSeat,
  canSend = false,
  active = true,
  pending = '',
  pendingStatus = 'sending',
  onSend,
  onReport,
  systemMessages,
}: {
  messages: readonly GroupChatMessage[];
  ownSeat?: number;
  canSend?: boolean;
  active?: boolean;
  pending?: string;
  pendingStatus?: 'sending' | 'failed';
  onSend?: (text: string) => boolean;
  onReport: (content: string) => void;
  systemMessages?: ReactNode;
}) {
  const n = useNearbyText();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [seen, setSeen] = useState(0);
  const panel = useRef<HTMLDetailsElement>(null);
  const live = !!onSend;
  useLayoutEffect(() => {
    if (live && open && !panel.current?.closest('[hidden], [inert]'))
      panel.current?.scrollIntoView?.({ block: 'start' });
  }, [live, open]);
  const safe = (value: string) => filteredNearbyText(value, n('contentHidden'));
  const own = (message: GroupChatMessage) => message.seat === ownSeat;
  const unread =
    !!onSend &&
    !open &&
    !hidden &&
    messages.reduce((count, m) => count + (own(m) ? 0 : 1), 0) > seen;
  const report = (message: GroupChatMessage) => onReport(`${message.name}\n${message.text}`);
  const row = (message: GroupChatMessage) => (
    <article key={message.id} className="nearby-card">
      <strong dir="auto">{safe(message.name)}</strong>
      <p dir="auto">{safe(message.text)}</p>
      <button
        type="button"
        className="btn btn-ghost nearby-message-report"
        onClick={() => report(message)}
      >
        {n('report')}
      </button>
    </article>
  );
  return (
    <details
      ref={panel}
      className="nearby-card group-chat"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary aria-label={unread ? n('unreadChat') : undefined}>
        {n('chat')}
        {unread && <span className="nearby-unread" aria-hidden="true" />}
      </summary>
      <button type="button" className="btn btn-ghost" onClick={() => setHidden(!hidden)}>
        {n(hidden ? 'showChat' : 'hideChat')}
      </button>
      {onSend ? (
        <>
          {open && (
            <LiveMessages
              key={hidden ? 'mine' : 'all'}
              messages={messages}
              own={own}
              hidden={hidden}
              active={active}
              read={setSeen}
              systemMessages={systemMessages}
            >
              {(message, self) => (
                <ChatBubble
                  key={message.id}
                  name={message.name}
                  text={message.text}
                  report={self ? undefined : () => report(message)}
                />
              )}
            </LiveMessages>
          )}
          {pending && (
            <p role="status">
              {safe(pending)} · {n(pendingStatus)}
            </p>
          )}
          <ChatComposer
            draft={text}
            change={setText}
            canSend={active && canSend && !pending}
            full={(messages.at(-1)?.id ?? 0) >= MAX_CHAT_MESSAGES}
            onSend={onSend}
          />
        </>
      ) : (
        <>
          {hidden && <p className="nearby-note">{n('chatHidden')}</p>}
          <div className="group-chat-messages" role="log" aria-label={n('chat')} aria-live="polite">
            <RecentEntries items={hidden ? messages.filter(own) : messages} messages>
              {row}
            </RecentEntries>
            {systemMessages}
          </div>
        </>
      )}
    </details>
  );
}
