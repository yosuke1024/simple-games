import { useEffect, useRef, useState } from 'react';
import type { ClubConnection, PendingClubJoin } from '@/storage/schemas';
import { useSettings } from '@/state/SettingsContext';
import { createClient } from '../api/client';
import { ClubApiError } from '../api/errors';
import { checkPendingJoin } from '../join';
import { forgetPendingJoin } from '../storage/connections';
import { ActionFeedback, dateLabel, errorText, ScreenFrame } from './common';

interface Reply {
  endpoint: string;
  clubName: string;
  index: number;
  text: string;
  error?: boolean;
}

/**
 * Requests are read on an explicit check here, and once when the Club House is opened
 * (ClubRoot `settlePending`). They never become sending memberships by a timer.
 */
export function PendingRequestsScreen({
  requests,
  onChanged,
  onJoined,
  onBack,
}: {
  requests: PendingClubJoin[];
  onChanged: (request: PendingClubJoin) => void;
  onJoined: (connection: ClubConnection, request: PendingClubJoin) => Promise<void>;
  onBack: () => void;
}) {
  const { t, locale } = useSettings();
  const [busy, setBusy] = useState<string | null>(null);
  const [reply, setReply] = useState<Reply | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const act = async (item: PendingClubJoin, index: number, cancel: boolean) => {
    if (busy) return;
    const { endpoint, clubName } = item;
    setBusy(endpoint);
    setReply(null);
    const tell = (text: string, error = false) => {
      if (alive.current) setReply({ endpoint, clubName, index, text, error });
    };
    try {
      let message: string;
      if (cancel) {
        try {
          await createClient(endpoint).cancelJoinRequest(item.requestToken);
          message = t('clubRequestCancelled');
        } catch (error) {
          // A bounded server ledger can forget an expired application.
          if (
            !(error instanceof ClubApiError) ||
            (error.code !== 'unauthorized' && error.code !== 'not_found')
          )
            throw error;
          message = t('clubRequestExpired');
        }
      } else {
        const outcome = await checkPendingJoin(item);
        if (!alive.current) return;
        if (outcome.kind === 'approved') {
          await onJoined(outcome.connection, item);
          return;
        }
        if (outcome.kind === 'pending') return tell(t('clubPendingTitle'));
        message = t(outcome.reason === 'rejected' ? 'clubRequestRejected' : 'clubRequestExpired');
      }
      if (!alive.current) return;
      await forgetPendingJoin(item);
      if (!alive.current) return;
      onChanged(item);
      tell(message);
    } catch (error) {
      if (error instanceof ClubApiError && error.code === 'request_decided')
        tell(t('clubCheckRequest'));
      else tell(errorText(error, t), true);
    } finally {
      if (alive.current) setBusy(null);
    }
  };

  const cards = requests.map((request, index) => {
    const title = 'club-request-' + index;
    const end = dateLabel(request.expiresAt, locale);
    const waiting = busy === request.endpoint;
    return (
      <section
        key={request.endpoint}
        className="club-managed-card club-pending-card"
        aria-labelledby={title}
      >
        <h2 id={title}>{request.clubName}</h2>
        <p>{request.nickname}</p>
        {end ? (
          <p className="club-quiet">
            <time dateTime={request.expiresAt}>{t('clubRequestUntil', { date: end })}</time>
          </p>
        ) : null}
        <div className="club-actions">
          <button
            type="button"
            className="btn btn-primary"
            aria-describedby={title}
            aria-disabled={busy !== null}
            onClick={() => void act(request, index, false)}
          >
            {t('clubCheckRequest')}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            aria-describedby={title}
            aria-disabled={busy !== null}
            onClick={() => void act(request, index, true)}
          >
            {t('clubCancelRequest')}
          </button>
        </div>
        {waiting ? (
          <p className="club-quiet" role="status">
            {t('clubLoading')}
          </p>
        ) : null}
        {reply?.endpoint === request.endpoint ? (
          <ActionFeedback success={!reply.error}>{reply.text}</ActionFeedback>
        ) : null}
      </section>
    );
  });
  // A closed request leaves one acknowledgement at the same position.
  // Keep only the display name here, never the receipt or its token.
  if (reply && !requests.some((item) => item.endpoint === reply.endpoint)) {
    cards.splice(
      reply.index,
      0,
      <section key="closed" className="club-managed-card">
        <h2>{reply.clubName}</h2>
        <ActionFeedback success={!reply.error}>{reply.text}</ActionFeedback>
      </section>,
    );
  }
  return (
    <ScreenFrame title={t('clubJoinRequests')} onBack={onBack} t={t}>
      <p className="club-disclosure">{t('clubPendingHelp')}</p>
      {cards.length === 0 ? <p className="club-quiet">{t('clubNothingYet')}</p> : cards}
    </ScreenFrame>
  );
}
