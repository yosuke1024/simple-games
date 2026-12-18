import { useId, type ReactNode } from 'react';
import { useDialogDismiss } from '../useDialogDismiss';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  body?: ReactNode;
  cancelLabel: string;
  confirmLabel: string;
  danger?: boolean;
  /** In long settings and Club reviews, let the reader see the whole warning. */
  readFromStart?: boolean;
  /** Also what Escape does. */
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog(props: ConfirmDialogProps) {
  // The card mounts and unmounts with `open`, so it reads the opener on the
  // render that opens it (useDialogDismiss).
  return props.open ? <ConfirmDialogCard {...props} /> : null;
}

// A focused Cancel below a long explanation scrolls its beginning away
// before the first frame. Keep the existing safe default when it fits.
// The stable ref runs only when the button mounts, never on a text update.
function focusReview(cancel: HTMLButtonElement | null) {
  const dialog = cancel?.closest('.dialog');
  if (!cancel || !dialog) return;
  const heading =
    dialog.scrollHeight > dialog.clientHeight + 1
      ? dialog.querySelector<HTMLElement>('.dialog-title')
      : null;
  (heading ?? cancel).focus({ preventScroll: true });
}

function ConfirmDialogCard({
  title,
  body,
  cancelLabel,
  confirmLabel,
  danger = false,
  readFromStart = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const card = useDialogDismiss(onCancel);
  const description = useId();
  const message = (
    <>
      <h2 className="dialog-title" tabIndex={readFromStart ? -1 : undefined}>
        {title}
      </h2>
      {body ? (
        <p className="dialog-body" id={description}>
          {body}
        </p>
      ) : null}
    </>
  );
  return (
    <div className={readFromStart ? 'overlay overlay-review' : 'overlay'} onClick={onCancel}>
      <div
        ref={card}
        className={readFromStart && body ? 'dialog dialog-review' : 'dialog'}
        role="alertdialog"
        aria-modal="true"
        aria-describedby={body ? description : undefined}
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        {readFromStart && body ? <div className="dialog-message">{message}</div> : message}
        <div className="dialog-actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onCancel}
            ref={readFromStart ? focusReview : undefined}
            autoFocus={!readFromStart}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
