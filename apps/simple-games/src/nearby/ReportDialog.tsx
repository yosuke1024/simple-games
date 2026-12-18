import { SUPPORT_EMAIL } from '@simple-games/brand';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useDialogDismiss } from '../ui/useDialogDismiss';
import { useNearbyText } from './i18n';
import { reportDraft, reportEmail, type ReportTarget } from './report';

export function ReportDialog({ target, onClose }: { target: ReportTarget; onClose: () => void }) {
  const n = useNearbyText();
  const card = useDialogDismiss(onClose);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    // A long phone-sized report must open at the explanation, not scroll down
    // to its final action before the user has reviewed the selected evidence.
    title.current?.focus({ preventScroll: true });
  }, []);
  const [reason, setReason] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [copyStatus, setCopyStatus] = useState<'reportCopied' | 'reportCopyFailed' | null>(null);
  const [copying, setCopying] = useState(false);
  const revision = useRef(0);
  const preview = useRef<HTMLTextAreaElement>(null);
  const feedback = useRef<HTMLParagraphElement>(null);
  const evidence = useRef<HTMLDivElement>(null);
  const copyOrigin = useRef<Element | null>(null);
  const body = reportDraft(target, reason);
  const ready = accepted && reason !== '';
  const review = (checked: boolean) => {
    revision.current++;
    setAccepted(checked);
    setCopyStatus(null);
  };
  useLayoutEffect(() => {
    if (!copyStatus) return;
    const active = document.activeElement;
    if (active !== copyOrigin.current && active !== document.body) return;
    if (copyStatus === 'reportCopied') {
      if (active === document.body && copyOrigin.current instanceof HTMLButtonElement)
        copyOrigin.current.focus({ preventScroll: true });
      feedback.current?.scrollIntoView?.({ block: 'nearest' });
    } else {
      // Keep the explanation beside the selected text. A WebView can
      // otherwise scroll just the caret into a corner of a long dialog.
      preview.current?.focus({ preventScroll: true });
      preview.current?.select();
      evidence.current?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [copyStatus]);
  const copy = async () => {
    if (!ready || copying) return;
    const request = revision.current;
    copyOrigin.current = document.activeElement;
    setCopyStatus(null);
    setCopying(true);
    try {
      await navigator.clipboard.writeText(`${SUPPORT_EMAIL}\n\n${body}`);
      if (request === revision.current) setCopyStatus('reportCopied');
    } catch {
      if (request !== revision.current) return;
      setCopyStatus('reportCopyFailed');
    } finally {
      setCopying(false);
    }
  };
  return (
    <div className="overlay" onClick={onClose}>
      <section
        ref={card}
        className="dialog nearby-report"
        role="dialog"
        aria-modal="true"
        aria-labelledby="nearby-report-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="nearby-report-title" className="dialog-title" ref={title} tabIndex={-1}>
          {n('report')}
        </h2>
        <p className="nearby-note">{n('reportHint')}</p>
        <p className="nearby-note">{SUPPORT_EMAIL}</p>
        <label className="nearby-field">
          {n('reportReason')}
          <select
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              review(false);
            }}
          >
            <option value="">—</option>
            {(['reportHarassment', 'reportSexual', 'reportOther'] as const).map((key) => (
              <option key={key} value={n(key)}>
                {n(key)}
              </option>
            ))}
          </select>
        </label>
        <div className="nearby-evidence" ref={evidence}>
          <label className="nearby-field">
            {n('reportContent')}
            <textarea
              ref={preview}
              onFocus={(event) => event.currentTarget.scrollIntoView?.({ block: 'nearest' })}
              readOnly
              rows={6}
              value={body}
              autoComplete="off"
              spellCheck={false}
              aria-describedby={
                copyStatus === 'reportCopyFailed' ? 'nearby-report-feedback' : undefined
              }
            />
          </label>
          {copyStatus === 'reportCopyFailed' && (
            <p id="nearby-report-feedback" role="status">
              {n(copyStatus)}
            </p>
          )}
        </div>
        <label className="nearby-check">
          <input
            type="checkbox"
            checked={accepted}
            disabled={!reason}
            onChange={(e) => review(e.target.checked)}
          />
          {n('reportConsent')}
        </label>
        <div className="nearby-actions">
          <a
            className="btn btn-primary"
            href={ready ? reportEmail(body) : undefined}
            aria-disabled={!ready}
            tabIndex={ready ? 0 : -1}
            onClick={(e) => {
              if (!ready) e.preventDefault();
            }}
          >
            {n('reportEmail')}
          </a>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!ready || copying}
            aria-busy={copying}
            onClick={() => void copy()}
          >
            {n('reportCopy')}
          </button>
        </div>
        {copyStatus === 'reportCopied' && (
          <p ref={feedback} role="status">
            {n(copyStatus)}
          </p>
        )}
        <button className="btn btn-ghost" onClick={onClose}>
          {n('cancel')}
        </button>
      </section>
    </div>
  );
}
