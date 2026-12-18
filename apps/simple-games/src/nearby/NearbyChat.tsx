import { useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { filteredNearbyText } from './contentFilter';
import { useNearbyText } from './i18n';
import { isChatText, MAX_CHAT_CHARACTERS } from './session';

export function ChatComposer({
  draft,
  change,
  canSend,
  onSend,
  full,
  suspended = false,
}: {
  draft: string;
  change: (draft: string) => void;
  canSend: boolean;
  onSend: (text: string) => boolean;
  full: boolean;
  suspended?: boolean;
}) {
  const n = useNearbyText();
  const id = useId();
  const composing = useRef(false);
  const [rejected, setRejected] = useState(false);
  const text = draft.trim();
  const count = Array.from(text).length;
  const valid = isChatText(text);
  const invalid = text !== '' && !valid;
  const sendable = valid && canSend && !full && !suspended;
  const error =
    invalid && count <= MAX_CHAT_CHARACTERS ? 'contentBlocked' : rejected ? 'chatUnsent' : null;

  return (
    <form
      className="nearby-compose"
      onSubmit={(event) => {
        event.preventDefault();
        // Keyboard and assistive submissions can bypass a disabled button.
        if (!sendable || composing.current || event.currentTarget.closest('details:not([open])'))
          return;
        const sent = onSend(text);
        setRejected(!sent);
        if (sent) change('');
      }}
    >
      <div className="nearby-field">
        <span>
          <label htmlFor={id}>{n('message')}</label>
          {draft !== '' && (
            <span className="nearby-count" data-invalid={invalid} id={id + '-count'}>
              {count} / {MAX_CHAT_CHARACTERS}
            </span>
          )}
        </span>
        <input
          id={id}
          value={draft}
          disabled={suspended}
          autoComplete="off"
          enterKeyHint="send"
          aria-invalid={invalid || undefined}
          aria-describedby={[id + '-hint', draft !== '' && id + '-count', error && id + '-error']
            .filter(Boolean)
            .join(' ')}
          onChange={(event) => {
            setRejected(false);
            change(event.target.value);
          }}
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={() => {
            composing.current = false;
          }}
          onBlur={() => {
            composing.current = false;
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            // Some software keyboards deliver the confirming Enter after compositionend.
            if (event.repeat || event.nativeEvent.keyCode === 229 || event.nativeEvent.isComposing)
              event.preventDefault();
          }}
        />
      </div>
      <button type="submit" className="btn btn-primary" disabled={!sendable}>
        {n('send')}
      </button>
      {error && (
        <p className="nearby-warning" id={id + '-error'} role="alert">
          {n(error)}
        </p>
      )}
      <p className="nearby-note" id={id + '-hint'} role={full ? 'status' : undefined}>
        {n(full ? 'chatFull' : 'chatHint')}
      </p>
    </form>
  );
}

export function ChatBubble({
  name,
  text,
  status,
  report,
}: {
  name: string;
  text: string;
  status?: string;
  report?: () => void;
}) {
  const n = useNearbyText();
  const id = useId();
  const hidden = n('contentHidden');
  const author = useMemo(() => filteredNearbyText(name, hidden), [name, hidden]);
  const content = useMemo(() => filteredNearbyText(text, hidden), [text, hidden]);
  return (
    <article className={`nearby-message nearby-message-${report ? 'peer' : 'self'}`}>
      <div className="nearby-message-byline">
        <strong id={id + '-author'} dir="auto">
          {author}
        </strong>
        {report && (
          <button
            type="button"
            className="btn btn-ghost nearby-message-report"
            aria-describedby={id + '-author ' + id}
            onClick={report}
          >
            {n('report')}
          </button>
        )}
      </div>
      <p dir="auto" id={id}>
        {content}
      </p>
      {status && <small>{status}</small>}
    </article>
  );
}

const CHUNK = 20;

type Line = { id: string | number };

/** Render the recent part of an open conversation. Only move this log's own
 * scroll position. The page, keyboard and focus stay with the reader. */
export function LiveMessages<T extends Line>({
  messages,
  own,
  hidden,
  active,
  read,
  children,
  systemMessages,
}: {
  messages: readonly T[];
  own: (entry: T) => boolean;
  hidden: boolean;
  active: boolean;
  read: (received: number) => void;
  children: (entry: T, self: boolean) => ReactNode;
  systemMessages?: ReactNode;
}) {
  const n = useNearbyText();
  const log = useRef<HTMLDivElement>(null);
  const tail = useRef(true);
  const revealing = useRef(false);
  const [latest, setLatest] = useState(false);
  const rows = hidden ? messages.filter(own) : messages;
  const [first, setFirst] = useState(() => Math.max(0, rows.length - CHUNK));
  const received = rows.reduce((total, message) => total + (own(message) ? 0 : 1), 0);
  const last = rows.at(-1);
  const self = !!last && own(last);
  const previous = useRef<Line['id'] | undefined>(undefined);
  const newest = last?.id;

  useLayoutEffect(() => {
    const element = log.current;
    if (!element || !active) return;
    if (revealing.current) {
      revealing.current = false;
      element.scrollTop = 0;
      tail.current = element.scrollHeight <= element.clientHeight;
      element.focus({ preventScroll: true });
      setLatest(!tail.current);
      return;
    }
    const sent = newest !== previous.current && self;
    previous.current = newest;
    if (!tail.current && !sent) {
      setLatest(true);
      return;
    }
    // Keep long-running conversations light without removing the row
    // someone has focused or is reading further back in the log.
    if (rows.length - first > 2 * CHUNK && !element.contains(document.activeElement))
      setFirst(rows.length - CHUNK);
    element.scrollTop = element.scrollHeight;
    tail.current = true;
    setLatest(false);
    if (!hidden) read(received);
  }, [newest, self, received, first, active, hidden, read, rows.length]);
  return (
    <>
      {hidden && <p className="nearby-note">{n('chatHidden')}</p>}
      <div
        ref={log}
        className="nearby-messages"
        role="log"
        tabIndex={0}
        aria-label={n('chat')}
        aria-live={active ? 'polite' : 'off'}
        aria-relevant="additions"
        onScroll={(event) => {
          const element = event.currentTarget;
          if (!active || !element.clientHeight) return;
          tail.current = element.scrollHeight - element.clientHeight - element.scrollTop < 24;
          if (tail.current) {
            setLatest(false);
            if (!hidden) read(received);
          }
        }}
      >
        {first > 0 && (
          <button
            type="button"
            className="btn btn-ghost nearby-earlier"
            onClick={() => {
              revealing.current = true;
              setFirst((value) => Math.max(0, value - CHUNK));
            }}
          >
            {n('historyEarlierMessages')}
          </button>
        )}
        {rows.slice(first).map((message) => children(message, own(message)))}
        {systemMessages}
      </div>
      {latest && (
        <button
          type="button"
          className="btn btn-secondary nearby-latest"
          onClick={() => {
            const element = log.current;
            if (!element || !active) return;
            tail.current = true;
            element.scrollTop = element.scrollHeight;
            element.focus({ preventScroll: true });
            setLatest(false);
            if (!hidden) read(received);
          }}
        >
          {n('chatLatest')}
        </button>
      )}
    </>
  );
}
