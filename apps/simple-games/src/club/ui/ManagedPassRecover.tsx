/**
 * "Check earlier purchases" on the owner screen (docs/architecture/managed-clubs.md §9
 * 「鍵をなくしたとき」): the entry, the confirmation card and the result line. It draws
 * `pass.recover` and nothing else, so a build whose native code cannot recover never
 * shows any of it. The pass section places these parts inside itself; a screen with no
 * owner space shown renders them with ManagedPassRecover.
 */
import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { ClubApiError } from '../api/errors';
import { errorText, type T } from './common';
import type { ManagedPass, RecoverLine, RecoverView } from './useManagedPass';

/** The entry: the note (left out where the row it sits in says it instead) and Check. */
export function RecoverEntry({
  pass,
  t,
  note,
  checkRef,
  onCheck,
}: {
  pass: ManagedPass;
  t: T;
  note: boolean;
  checkRef: RefObject<HTMLButtonElement | null>;
  /** Called before the confirmation opens, so the parent can move focus to it. */
  onCheck: () => void;
}) {
  return (
    <>
      {note ? <p className="club-note">{t('clubPassRestoreNote')}</p> : null}
      <div className="club-actions">
        <button
          ref={checkRef}
          type="button"
          className="btn btn-ghost"
          disabled={pass.recoverBusy}
          onClick={() => {
            onCheck();
            pass.openRecover();
          }}
        >
          {t('clubPassCheck')}
        </button>
      </div>
    </>
  );
}

/**
 * The confirmation: what a new key does, the replaced key when one is stored, then
 * Issue a new key and Cancel. There is no heading for it, so the card itself takes focus.
 */
export function RecoverConfirm({
  pass,
  replace,
  t,
  cardRef,
  onAction,
  onCancel,
}: {
  pass: ManagedPass;
  replace: boolean;
  t: T;
  cardRef: RefObject<HTMLElement | null>;
  /** Called before the recover starts. */
  onAction: () => void;
  /** Called before the confirmation closes. */
  onCancel: () => void;
}) {
  const textId = useId();
  return (
    <section className="club-managed-card" tabIndex={-1} aria-labelledby={textId} ref={cardRef}>
      <p id={textId}>{t('clubPassRestoreConfirm')}</p>
      {replace ? <p>{t('clubPassRestoreReplace')}</p> : null}
      <div className="club-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={pass.recoverBusy}
          onClick={() => {
            onAction();
            pass.startRecover();
          }}
        >
          {t('clubPassRestoreAction')}
        </button>
        {/* Cancel sends nothing, so it never waits. */}
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            onCancel();
            pass.cancelRecover();
          }}
        >
          {t('cancel')}
        </button>
      </div>
    </section>
  );
}

function lineText(line: RecoverLine, t: T) {
  switch (line.kind) {
    case 'notFound':
      return <p className="club-note">{t('clubPassNotFound')}</p>;
    case 'revoked':
      return <p className="club-note">{t('clubPassRevoked')}</p>;
    case 'limited':
      return <p className="club-note">{t('clubPassRecoverLimited')}</p>;
    case 'proofStale':
      return <p className="club-note">{t('clubPassProofStale')}</p>;
    case 'unavailable':
      return <p className="club-note">{t('clubPassRecoverUnavailable')}</p>;
    case 'unsupported':
      return (
        <p className="club-note club-note-error" role="alert">
          {errorText(new ClubApiError('unsupported_server', null), t)}
        </p>
      );
    case 'pendingStore':
      return (
        <p className="club-quiet" role="status">
          {t('clubPassPendingStore')}
        </p>
      );
    case 'temporary':
      return (
        <p className="club-note club-note-error" role="alert">
          {errorText(new ClubApiError(line.code, null), t)}
        </p>
      );
  }
}

/**
 * One result line. A line that offers Try again has no entry under it, so two buttons
 * that both start a recover are never side by side.
 */
export function RecoverLineRow({
  pass,
  view,
  t,
  checkRef,
  onCheck,
  onRetry,
}: {
  pass: ManagedPass;
  view: Extract<RecoverView, { kind: 'line' }>;
  t: T;
  checkRef: RefObject<HTMLButtonElement | null>;
  onCheck: () => void;
  /**
   * Called before Try again: for a recover this screen only saw, it opens the
   * confirmation, so the parent can move focus to it.
   */
  onRetry: () => void;
}) {
  return (
    <>
      {lineText(view.line, t)}
      {view.retry ? (
        <div className="club-actions">
          {/* When it starts the recover at once, no card is drawn and focus stays put. */}
          <button
            type="button"
            className="btn btn-ghost"
            disabled={pass.recoverBusy}
            onClick={() => {
              onRetry();
              pass.retryRecover();
            }}
          >
            {t('clubPassRetry')}
          </button>
        </div>
      ) : null}
      {view.entry ? (
        <RecoverEntry pass={pass} t={t} note checkRef={checkRef} onCheck={onCheck} />
      ) : null}
    </>
  );
}

type Focus = 'recoverCard' | 'check' | 'root' | null;

/**
 * The screen with no owner space shown (no key, or a refused one): the entry, the
 * confirmation, a loading line while a recover runs, or the line it left. It keeps its
 * own focus target, since there is no pass section on such a screen.
 */
export function ManagedPassRecover({ pass, t }: { pass: ManagedPass; t: T }) {
  const root = useRef<HTMLDivElement>(null);
  const checkButton = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLElement>(null);
  const focusNext = useRef<Focus>(null);

  // Moves focus after the part it targets is drawn (not modal: no trap, no Escape).
  useEffect(() => {
    const pending = focusNext.current;
    const target =
      pending === 'recoverCard'
        ? card.current
        : pending === 'check'
          ? checkButton.current
          : pending === 'root'
            ? root.current
            : null;
    if (target) {
      focusNext.current = null;
      target.focus();
    } else if (pending === 'recoverCard' || pending === 'check') {
      // The press changed nothing that draws it (the screen was busy, say): a card or a
      // Check drawn later for another reason must not take focus from where it is then.
      focusNext.current = null;
    }
  });

  const toCard = () => {
    focusNext.current = 'recoverCard';
  };
  const { recover } = pass;
  let content: ReactNode = null;
  switch (recover.kind) {
    case 'entry':
      content = (
        <RecoverEntry pass={pass} t={t} note={false} checkRef={checkButton} onCheck={toCard} />
      );
      break;
    case 'confirming':
      content = (
        <RecoverConfirm
          pass={pass}
          replace={recover.replace}
          t={t}
          cardRef={card}
          onAction={() => {
            focusNext.current = 'root';
          }}
          onCancel={() => {
            focusNext.current = 'check';
          }}
        />
      );
      break;
    case 'recovering':
      content = (
        <p className="club-quiet" role="status">
          {t('clubLoading')}
        </p>
      );
      break;
    case 'line':
      content = (
        <RecoverLineRow
          pass={pass}
          view={recover}
          t={t}
          checkRef={checkButton}
          onCheck={toCard}
          onRetry={toCard}
        />
      );
      break;
    case 'none':
      break;
  }
  if (content === null) return null;
  return (
    <div ref={root} tabIndex={-1}>
      {content}
    </div>
  );
}
