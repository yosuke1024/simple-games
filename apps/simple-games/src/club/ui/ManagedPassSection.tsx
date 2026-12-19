/**
 * Pass selection and confirmation on the owner screen
 * (docs/architecture/managed-clubs.md §9 「売るもの」). It draws the state
 * useManagedPass decides and nothing else: no purchased line, no remaining days,
 * no key. The confirmation is a card inside the section, not a dialog.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ManagedPassOptions, type PassChoice } from './ManagedPassOptions';
import { TERMS_URL, PRIVACY_URL } from '@simple-games/brand';
import { openExternal } from '@/ui/openExternal';
import { ClubApiError } from '../api/errors';
import { BASIC_CAPACITY, TRIAL_CAPACITY } from '../api/managed';
import { errorText, type T } from './common';
import { RecoverConfirm, RecoverEntry, RecoverLineRow } from './ManagedPassRecover';
import type { ManagedPass, PassLine, PassSectionState } from './useManagedPass';

/** The pass's term (§9 「売るもの」). */
const PASS_MONTHS = 12;
/** The Terms page; it carries the pass's refund and cancellation conditions before sale. */
const PASS_TERMS_URL = TERMS_URL;

type Focus = 'heading' | 'buy' | 'root' | 'recoverCard' | 'check' | null;

export function ManagedPassSection({
  pass,
  preview,
  firstSelection,
  plan,
  lapsedBasic,
  inGrace = false,
  priorGraceDays = 0,
  lateWeek = false,
  t,
}: {
  pass: ManagedPass;
  preview?: string;
  firstSelection?: PassChoice;
  plan: 'trial' | 'basic';
  lapsedBasic: boolean;
  inGrace?: boolean;
  priorGraceDays?: number;
  lateWeek?: boolean;
  t: T;
}) {
  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const buyButton = useRef<HTMLButtonElement>(null);
  const recoverCard = useRef<HTMLElement>(null);
  const checkButton = useRef<HTMLButtonElement>(null);
  const focusNext = useRef<Focus>(null);
  const headingId = useId();
  const { state, busy, recover } = pass;
  const activeBasic = plan === 'basic' && (!lapsedBasic || inGrace);
  const retainedDays = plan === 'basic' && !lapsedBasic ? priorGraceDays : 0;
  const confirmationGrace = (term?: 'week' | 'short') => {
    const days = Math.max(retainedDays, term === 'week' ? 1 : term === 'short' ? 7 : 30);
    return days === 1 ? t('clubWeekGrace') : t('clubGraceInfo', { days });
  };
  const [expanded, setExpanded] = useState(!!firstSelection);
  const [selected, setSelected] = useState<PassChoice | undefined>(firstSelection);
  const initial = useRef(firstSelection);
  const openDetails = (term: PassChoice) => {
    focusNext.current = 'heading';
    if (term === 'annual') pass.openConfirm();
    else pass.openConfirm(term);
  };
  // A term chosen before signup is a request for details only. Never open a
  // store sheet here. The owner-specific server view and fresh price decide.
  useEffect(() => {
    const term = initial.current;
    if (
      !term ||
      state.kind === 'loading' ||
      state.kind === 'syncing' ||
      state.kind === 'refreshing'
    )
      return;
    if (state.kind === 'ready' && !state.salesEnded && !state.topUpLater) {
      if (!state.price && !state.shortPrice && !state.weekPrice) return;
      const price =
        term === 'week' ? state.weekPrice : term === 'short' ? state.shortPrice : state.price;
      if (price && recover.kind !== 'confirming' && recover.kind !== 'recovering') {
        openDetails(term);
      }
    }
    initial.current = undefined;
  });
  // "Check earlier purchases" is drawn in one place only: inside the choice or the
  // notApplied row when one is shown, else under its result line, else after the body
  // (below Buy).
  const entryShown = recover.kind === 'entry' || (recover.kind === 'line' && recover.entry);
  const inRow = state.kind === 'choice' || state.kind === 'notApplied';
  const checkInRow = entryShown && inRow;

  // Moves focus after the row it targets is drawn (not modal: no trap, no Escape).
  useEffect(() => {
    const pending = focusNext.current;
    const target =
      pending === 'heading'
        ? heading.current
        : pending === 'buy'
          ? buyButton.current
          : pending === 'root'
            ? root.current
            : pending === 'recoverCard'
              ? recoverCard.current
              : pending === 'check'
                ? checkButton.current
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

  const retryButton = (
    <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => pass.retry()}>
      {t('clubPassRetry')}
    </button>
  );
  const retry = <div className="club-actions">{retryButton}</div>;
  const toRecoverCard = () => {
    focusNext.current = 'recoverCard';
  };
  const checkButtonInRow = (
    <button
      ref={checkButton}
      type="button"
      className="btn btn-ghost"
      disabled={pass.recoverBusy}
      onClick={() => {
        toRecoverCard();
        pass.openRecover();
      }}
    >
      {t('clubPassCheck')}
    </button>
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
            {checkInRow ? (
              <div className="club-actions">
                {checkButtonInRow}
                {retryButton}
              </div>
            ) : (
              retry
            )}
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

  const body = (s: PassSectionState) => {
    switch (s.kind) {
      case 'hidden':
        // The store may list products that the Club server has disabled.
        return firstSelection && recover.kind !== 'line' ? (
          <p className="club-quiet" role="status">
            {t('clubPassStoreUnavailable')}
          </p>
        ) : null;
      case 'loading':
        return firstSelection ? (
          <p role="status" className="club-quiet">
            {t('clubLoading')}
          </p>
        ) : null;
      case 'web':
        return s.line ? <p className="club-quiet">{t(s.line)}</p> : null;
      case 'syncing':
      case 'refreshing':
      case 'checking':
      case 'consuming':
      case 'applying':
      case 'recovering':
      case 'purchasing':
        return (
          <p className="club-quiet" role="status">
            {t('clubLoading')}
          </p>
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
        if (s.topUpLater) return <p className="club-quiet">{t('clubPassLater')}</p>;
        if (!s.weekPrice && !s.shortPrice && !s.price) return null;
        return (
          <ManagedPassOptions
            t={t}
            disabled={busy}
            prices={s}
            extending={plan === 'basic' && !lapsedBasic}
            expanded={expanded}
            onToggle={() => setExpanded((v) => !v)}
            onChoose={(term) => {
              setSelected(term);
              openDetails(term);
            }}
            selection={selected}
            selectionRef={buyButton}
            onRetry={() => pass.retry()}
          />
        );
      case 'purchaseUnknown':
        return lineRow(s.line);
      case 'choice':
        return (
          <>
            <p className="club-note">{t('clubPassElsewhere')}</p>
            {checkInRow ? <p className="club-note">{t('clubPassElsewhereCheckNote')}</p> : null}
            {s.canBuyHere ? <p className="club-note">{t('clubPassElsewhereBuyNote')}</p> : null}
            <div className="club-actions">
              {checkInRow ? checkButtonInRow : null}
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
              {s.term === 'week'
                ? t('clubWeekTitle')
                : s.term === 'short'
                  ? t('clubShortTitle')
                  : t('clubPassTitle', { months: PASS_MONTHS })}
            </h2>
            <p>
              {t('clubPassWhat', {
                clubs: BASIC_CAPACITY.clubs,
                members: BASIC_CAPACITY.members,
              })}
            </p>
            <p>
              {s.term === 'week'
                ? t('clubWeekOnce')
                : s.term === 'short'
                  ? t('clubShortOnce')
                  : t('clubPassOnce', { months: PASS_MONTHS })}
            </p>
            {activeBasic && !(lateWeek && s.term === 'week') ? (
              <p>
                {s.term === 'week'
                  ? t('clubWeekAdds')
                  : s.term === 'short'
                    ? t('clubShortAdds')
                    : t('clubPassAdds', { months: PASS_MONTHS })}
              </p>
            ) : null}
            {preview ? (
              <p>
                <strong>{preview}</strong>
              </p>
            ) : null}
            {retainedDays > 0 ? <p>{t('clubGraceStack')}</p> : null}
            {lateWeek && s.term === 'week' ? <p>{t('clubLateWeek')}</p> : null}
            <p>{confirmationGrace(s.term)}</p>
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

  let content: ReactNode;
  if (recover.kind === 'confirming') {
    // The confirmation takes the body's place until it is answered.
    content = (
      <RecoverConfirm
        pass={pass}
        replace={recover.replace}
        t={t}
        cardRef={recoverCard}
        onAction={() => {
          focusNext.current = 'root';
        }}
        onCancel={() => {
          focusNext.current = 'check';
        }}
      />
    );
  } else {
    const line =
      recover.kind === 'line' ? (
        <RecoverLineRow
          pass={pass}
          view={inRow ? { ...recover, entry: false } : recover}
          t={t}
          checkRef={checkButton}
          onCheck={toRecoverCard}
          onRetry={toRecoverCard}
        />
      ) : null;
    const main = body(state);
    const entry =
      !inRow && state.kind !== 'confirming' && recover.kind === 'entry' ? (
        <RecoverEntry
          pass={pass}
          t={t}
          note={false}
          checkRef={checkButton}
          onCheck={toRecoverCard}
        />
      ) : null;
    if (line === null && main === null && entry === null) return null;
    content = (
      <>
        {line}
        {main}
        {entry}
      </>
    );
  }
  return (
    <div ref={root} tabIndex={-1}>
      {content}
    </div>
  );
}
