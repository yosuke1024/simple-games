/**
 * The Owner's two ways to deal with a member (club.md §17-3), shared by the
 * Members screen's rows and the Member screen: a new nickname saved in place,
 * and Remove with its two ends. Both only draw and report what was pressed;
 * the screen that opened them sends the request and says how it went.
 */
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { useDialogDismiss } from '@/ui/useDialogDismiss';
import type { Member } from '../api/types';
import { NICKNAME_MAX, type T } from './common';

/**
 * Remove has two ends (club.md §17-3), so it is its own dialog on the shell's
 * dialog classes: keep their results, or erase them with them.
 */
export function RemoveDialog({
  member,
  t,
  onCancel,
  onRemove,
}: {
  member: Pick<Member, 'nickname'>;
  t: T;
  onCancel: () => void;
  onRemove: (purge: boolean) => void;
}) {
  // Mounted only while open, so the opener is read on the render that opens it: Escape is
  // Cancel, and closing hands the focus back to the Remove that was pressed (ARCHITECTURE.md
  // 「Escape は Cancel、閉じたらフォーカスは開いた場所へ」).
  const card = useDialogDismiss(onCancel);
  const keeping = useId();
  const erasing = useId();
  const title = t('clubRemoveTitle', { name: member.nickname });
  return (
    <div className="overlay" onClick={onCancel}>
      <div
        ref={card}
        className="dialog club-remove-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        aria-describedby={`${keeping} ${erasing}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="club-remove-heading">
          <h2 className="dialog-title">{title}</h2>
          <button type="button" className="btn btn-ghost" onClick={onCancel} autoFocus>
            {t('cancel')}
          </button>
        </div>
        <div className="club-dialog-actions">
          <div className="club-remove-choice">
            <p className="dialog-body" id={keeping}>
              {t('clubRemoveBody')}
            </p>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => onRemove(false)}
              aria-describedby={keeping}
            >
              {t('clubRemove')}
            </button>
          </div>
          <div className="club-remove-choice">
            <p className="dialog-body" id={erasing}>
              {t('clubRemoveEraseBody')}
            </p>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => onRemove(true)}
              aria-describedby={erasing}
            >
              {t('clubRemoveErase')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The owner's two actions stay with the name, even when the same person
 * appears twice (in the regular list and among reported members). */
export function MemberTools({
  member,
  t,
  editing,
  onEdit,
  onRemove,
  onSave,
  describedBy,
  pending,
  removalLocked = false,
}: {
  member: Pick<Member, 'nickname'>;
  t: T;
  editing: boolean;
  onEdit: (active: boolean) => void;
  onRemove: () => void;
  onSave: (nickname: string) => Promise<void>;
  describedBy?: string;
  pending: boolean;
  removalLocked?: boolean;
}) {
  const rename = useRef<HTMLButtonElement>(null);
  const previous = useRef(false);
  useLayoutEffect(() => {
    if (
      previous.current &&
      !editing &&
      (document.activeElement === document.body ||
        document.activeElement?.matches('.club-screen .screen-header button'))
    )
      rename.current?.focus();
    previous.current = editing;
  }, [editing]);
  return editing ? (
    <RenamePanel member={member} t={t} onCancel={() => onEdit(false)} onSave={onSave} />
  ) : (
    <div className="club-member-actions">
      <button
        type="button"
        ref={rename}
        className="club-text-btn"
        aria-describedby={describedBy}
        disabled={pending}
        onClick={() => onEdit(true)}
      >
        {t('clubRename')}
      </button>
      <button
        type="button"
        className="club-text-btn club-danger"
        aria-describedby={describedBy}
        disabled={pending || removalLocked}
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          onRemove();
        }}
      >
        {pending ? t('clubLoading') : t('clubRemove')}
      </button>
    </div>
  );
}

/** Owner only: a new nickname for a member, saved in place (club.md §17-3). */
function RenamePanel({
  member,
  t,
  onCancel,
  onSave,
}: {
  member: Pick<Member, 'nickname'>;
  t: T;
  onCancel: () => void;
  onSave: (nickname: string) => Promise<void>;
}) {
  const [text, setText] = useState(member.nickname);
  const [busy, setBusy] = useState(false);
  const trimmed = text.trim();
  const blocked = busy || !trimmed || trimmed === member.nickname;
  const save = async () => {
    if (blocked) return;
    setBusy(true);
    try {
      await onSave(trimmed);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="club-rename"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      onKeyDown={(event) => {
        if (
          event.key !== 'Escape' ||
          event.defaultPrevented ||
          event.repeat ||
          event.nativeEvent.isComposing ||
          event.keyCode === 229 ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          event.metaKey
        )
          return;
        event.preventDefault();
        if (!busy) onCancel();
      }}
    >
      <input
        autoFocus
        autoComplete="off"
        readOnly={busy}
        className="club-input"
        type="text"
        maxLength={NICKNAME_MAX}
        value={text}
        aria-label={t('clubRenameTitle')}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="club-actions">
        <button type="submit" className="btn btn-primary" disabled={blocked}>
          {t('clubSave')}
        </button>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={onCancel}>
          {t('cancel')}
        </button>
      </div>
    </form>
  );
}
