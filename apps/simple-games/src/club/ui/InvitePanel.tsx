import { useEffect, useRef, useState } from 'react';
import { shareGame } from '@/services/share/share';
import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import type { ClubClient } from '../api/client';
import { ActionFeedback, errorText, ScreenFrame, type T } from './common';

/** Owner only. The invitation never goes into navigation history or storage.
 * Replacing it takes a separate confirmation, even after a network failure. */
export function InvitePanel({
  clubName,
  approvalRequired,
  client,
  t,
  onBack,
}: {
  clubName: string;
  approvalRequired: boolean;
  client: ClubClient;
  t: T;
  onBack: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<'clubCopied' | 'clubManualCopy' | 'clubLinkUpdated' | null>(
    null,
  );
  const [sharing, setSharing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const alive = useRef(true);

  const read = async (rotate = false) => {
    // A lost response doesn't mean the old link still works. Drop it on
    // confirmation and only ever retry the GET, never the POST.
    setConfirm(false);
    setError(null);
    setNotice(null);
    setUrl(null);
    try {
      const link = await (rotate ? client.rotateInvite() : client.invite());
      if (!alive.current) return;
      setUrl(link.url);
      if (rotate) setNotice('clubLinkUpdated');
    } catch (e) {
      if (alive.current) setError(errorText(e, t, clubName));
    }
  };

  useEffect(() => {
    alive.current = true;
    void read();
    return () => {
      alive.current = false;
    };
    // Read once on entry. A subsequent request requires an explicit action.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client]);

  const send = async (copy: boolean) => {
    if (!url || sharing) return;
    setSharing(true);
    setNotice(null);
    try {
      if (copy) {
        // Explicit Copy uses just the URL, without the share sheet's greeting.
        await navigator.clipboard.writeText(url);
        if (alive.current) setNotice('clubCopied');
      } else {
        const result = await shareGame({ text: t('clubShareText', { club: clubName }), url });
        if (!alive.current) return;
        if (result === 'copied') setNotice('clubCopied');
        if (result === 'unavailable') manualCopy();
      }
    } catch {
      if (alive.current) manualCopy();
    } finally {
      if (alive.current) setSharing(false);
    }
  };

  function manualCopy() {
    field.current?.focus();
    field.current?.select();
    setNotice('clubManualCopy');
  }

  return (
    <ScreenFrame
      title={t('clubInvite')}
      onBack={onBack}
      t={t}
      dialog={
        confirm && (
          <ConfirmDialog
            open
            readFromStart
            title={t('clubNewLinkTitle')}
            body={t('clubNewLinkBody')}
            cancelLabel={t('cancel')}
            confirmLabel={t('clubNewLink')}
            onCancel={() => setConfirm(false)}
            onConfirm={() => void read(true)}
          />
        )
      }
    >
      <p className="club-quiet">
        {t(approvalRequired ? 'clubInviteApprovalBody' : 'clubInviteBody', { club: clubName })}
      </p>
      {error ? (
        <>
          <ActionFeedback>{error}</ActionFeedback>
          <button type="button" className="btn btn-primary" onClick={() => void read()}>
            {t('clubReload')}
          </button>
        </>
      ) : url === null ? (
        <p className="club-quiet" role="status">
          {t('clubLoading')}
        </p>
      ) : (
        <div className="club-invitation">
          <label className="club-field">
            <span className="club-field-label">{t('clubInviteLink')}</span>
            <input
              ref={field}
              className="club-input"
              type="text"
              readOnly
              value={url}
              onFocus={(event) => event.currentTarget.select()}
            />
          </label>
          <div className="club-share-actions">
            <button
              type="button"
              className="btn btn-primary"
              aria-disabled={sharing}
              onClick={() => void send(false)}
            >
              {t('clubShare')}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              aria-disabled={sharing}
              onClick={() => void send(true)}
            >
              {t('clubCopyLink')}
            </button>
          </div>
          {notice ? <ActionFeedback success>{t(notice)}</ActionFeedback> : null}
          <button
            type="button"
            className="club-text-btn club-replace-link"
            disabled={sharing}
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              setConfirm(true);
            }}
          >
            {t('clubNewLink')}
          </button>
        </div>
      )}
    </ScreenFrame>
  );
}
