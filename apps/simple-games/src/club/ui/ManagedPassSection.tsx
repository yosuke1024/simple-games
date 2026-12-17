/**
 * The owner screen's pass section, between the owner card and the benefit card
 * (docs/architecture/managed-clubs.md §9 「売るもの」). It draws the state
 * useManagedPass decides and nothing else: no purchased line, no remaining days,
 * no key. The confirmation is a card inside the section, not a dialog.
 */
import { useEffect, useId, useRef } from 'react';
import { TERMS_URL, PRIVACY_URL } from '@simple-games/brand';
import { openExternal } from '@/ui/openExternal';
import { ClubApiError } from '../api/errors';
import { BASIC_CAPACITY, TRIAL_CAPACITY } from '../api/managed';
import { errorText, type T } from './common';
import type { ManagedPass, PassLine, PassSectionState } from './useManagedPass';

/** The pass's term (§9 「売るもの」). */
const PASS_MONTHS = 12;
/** The Terms page; it carries the pass's refund and cancellation conditions before sale. */
const PASS_TERMS_URL = TERMS_URL;

type Focus = 'heading' | 'buy' | 'root' | null;

export function ManagedPassSection({
  pass,
  plan,
  lapsedBasic,
  t,
}: {
  pass: ManagedPass;
  plan: 'trial' | 'basic';
  lapsedBasic: boolean;
  t: T;
}) {
  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const buyButton = useRef<HTMLButtonElement>(null);
  const focusNext = useRef<Focus>(null);
  const headingId = useId();
  const { state, busy } = pass;
  const activeBasic = plan === 'basic' && !lapsedBasic;

  // Moves focus after the row it targets is drawn (not modal: no trap, no Escape).
  useEffect(() => {
    const target =
      focusNext.current === 'heading'
        ? heading.current
        : focusNext.current === 'buy'
          ? buyButton.current
          : focusNext.current === 'root'
            ? root.current
            : null;
    if (target) {
      focusNext.current = null;
      target.focus();
    }
  });

  const retry = (
    <div className="club-actions">
      <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => pass.retry()}>
        {t('clubPassRetry')}
      </button>
    </div>
  );

  const lineRow = (line: PassLine) => {
    switch (line.kind) {
      case 'applyFailed':
        return (
          <>
            <p className="club-note club-note-error" role="alert">
              {errorText(new ClubApiError(line.code, null), t)}
            </p>
            {line.unapplied ? <p className="club-note">{t('clubPassSaved')}</p> : null}
            {retry}
          </>
        );
      case 'unsupported':
        return (
          <>
            <p className="club-note club-note-error" role="alert">
              {errorText(new ClubApiError('unsupported_server', null), t)}
            </p>
            {line.saved ? <p className="club-note">{t('clubPassSaved')}</p> : null}
          </>
        );
      case 'pendingStore':
        return (
          <>
            <p className="club-quiet" role="status">
              {t('clubPassPendingStore')}
            </p>
            {retry}
          </>
        );
      case 'notApplied':
        return (
          <>
            <p className="club-note">{t('clubPassNotApplied')}</p>
            {retry}
          </>
        );
      case 'storeUnavailable':
        // Try again reads the store once more; nothing reads it on its own.
        return (
          <>
            <p className="club-quiet">{t('clubPassStoreUnavailable')}</p>
            {retry}
          </>
        );
    }
  };

  const buyRow = (price: string, disabled: boolean) => (
    <>
      {plan === 'trial' ? (
        <p>{t('clubPassTitle', { months: PASS_MONTHS })}</p>
      ) : activeBasic ? (
        <p>{t('clubPassAdds', { months: PASS_MONTHS })}</p>
      ) : null}
      <button
        ref={buyButton}
        type="button"
        className="btn btn-primary"
        disabled={busy || disabled}
        onClick={() => {
          focusNext.current = 'heading';
          pass.openConfirm();
        }}
      >
        {t('clubPassBuy', { price })}
      </button>
    </>
  );

  const body = (s: PassSectionState) => {
    switch (s.kind) {
      case 'hidden':
      case 'loading':
        return null;
      case 'web':
        return s.line ? <p className="club-quiet">{t(s.line)}</p> : null;
      case 'syncing':
      case 'refreshing':
      case 'checking':
      case 'consuming':
      case 'applying':
      case 'recovering':
        return (
          <p className="club-quiet" role="status">
            {t('clubLoading')}
          </p>
        );
      case 'purchasing':
        return s.price === null ? (
          <p className="club-quiet" role="status">
            {t('clubLoading')}
          </p>
        ) : (
          buyRow(s.price, true)
        );
      case 'loadFailed':
        return (
          <>
            <p className="club-note club-note-error" role="alert">
              {errorText(new ClubApiError(s.code, null), t)}
            </p>
            {retry}
          </>
        );
      case 'ready':
        if (s.salesEnded) return <p className="club-quiet">{t('clubPassSalesEnded')}</p>;
        return s.price === null ? null : buyRow(s.price, false);
      case 'purchaseUnknown':
        return lineRow(s.line);
      case 'choice':
        return (
          <>
            <p className="club-note">{t('clubPassElsewhere')}</p>
            {s.canBuyHere ? <p className="club-note">{t('clubPassElsewhereBuyNote')}</p> : null}
            <div className="club-actions">
              {s.canBuyHere ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() => {
                    focusNext.current = 'root';
                    pass.buyHere();
                  }}
                >
                  {t('clubPassBuyHere')}
                </button>
              ) : null}
              <button
                type="button"
                className="btn btn-ghost"
                disabled={busy}
                onClick={() => pass.cancelChoice()}
              >
                {t('cancel')}
              </button>
            </div>
          </>
        );
      case 'confirming':
        return (
          <section className="club-managed-card" aria-labelledby={headingId}>
            <h2 id={headingId} tabIndex={-1} ref={heading}>
              {t('clubPassTitle', { months: PASS_MONTHS })}
            </h2>
            <p>
              {t('clubPassWhat', {
                clubs: BASIC_CAPACITY.clubs,
                members: BASIC_CAPACITY.members,
              })}
            </p>
            <p>{t('clubPassOnce', { months: PASS_MONTHS })}</p>
            {activeBasic ? <p>{t('clubPassAdds', { months: PASS_MONTHS })}</p> : null}
            <p>{t('clubPassMembers')}</p>
            <p>{t('clubPassAfter', { members: TRIAL_CAPACITY.members })}</p>
            {/* This card opens only while the server offers the pass, and the server
                offers it only once the Terms carry these conditions
                (docs/RELEASE_CHECKLIST.md). */}
            <p className="club-quiet">{t('clubPassTermsNote')}</p>
            <div className="club-actions">
              <button
                type="button"
                className="btn btn-ghost"
                disabled={busy}
                onClick={() => openExternal(PASS_TERMS_URL)}
              >
                {t('termsOfUse')}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={busy}
                onClick={() => openExternal(PRIVACY_URL)}
              >
                {t('privacyPolicy')}
              </button>
            </div>
            <div className="club-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => {
                  focusNext.current = 'root';
                  pass.buy();
                }}
              >
                {t('clubPassBuy', { price: s.price })}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={busy}
                onClick={() => {
                  focusNext.current = 'buy';
                  pass.cancelConfirm();
                }}
              >
                {t('cancel')}
              </button>
            </div>
          </section>
        );
      default:
        return lineRow(s);
    }
  };

  const content = body(state);
  if (content === null) return null;
  return (
    <div ref={root} tabIndex={-1}>
      {content}
    </div>
  );
}
