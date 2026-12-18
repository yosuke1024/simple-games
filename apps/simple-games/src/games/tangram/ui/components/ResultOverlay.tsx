/**
 * The completion card (docs/TANGRAM_RULES.md §6, §7). The facts — which
 * figure, and how long it took — and nothing to chase: no score, no stars, no
 * title. The time appears only here, because a clock on the board would be
 * counting up at someone doing a puzzle. There is no losing card, because
 * there is no losing (§1).
 *
 * From the second completion of the same figure (or the same day's daily)
 * on, the difference from the record is added, signed (`BestDelta`); a first
 * completion sets the record and says nothing more.
 *
 * Free Play leads with the next figure of the tier and offers the same one
 * again second; the daily is one figure a day, so it offers only the retry
 * (§6, interim until the owner decides). The finished figure gets its beat
 * before the card covers it (`useResultReveal`, immediate under Reduced
 * Motion). A held key's repeats press nothing on the card.
 *
 * On a device that has joined a Club, the completion also goes to the Club
 * House (§14, docs/architecture/club.md §14 判断 57): the card's time, in the
 * tier's ranking table for Free Play; the daily — one figure for everyone
 * that day — goes to that day's Today challenge with its date and the
 * figure's digest instead.
 */
import { useMemo, type KeyboardEvent } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { BestDelta } from '@/ui/components/BestDelta';
import { ClubResultAction } from '@/ui/components/ClubResultAction';
import { ResultAdSlot } from '@/ui/components/ResultAdSlot';
import { ShareAction } from '@/ui/components/ShareAction';
import { formatDuration } from '@/ui/format';
import { useResultFocus } from '@/ui/useResultFocus';
import { useResultReveal } from '@/ui/useResultReveal';
import { boardDigestOf, type TangramSession } from '../../game';
import type { LastResult } from '../../state/GameContext';
import { figureTitle } from '../labels';

export interface TangramResultOverlayProps {
  session: TangramSession;
  lastResult: LastResult | null;
  onRetry: () => void;
  onNextFigure: () => void;
  onHome: () => void;
}

/** A held Enter or Space presses a button once, not once per repeat. */
function swallowRepeatedPress(event: KeyboardEvent<HTMLDivElement>) {
  if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
}

export function TangramResultOverlay({
  session,
  lastResult,
  onRetry,
  onNextFigure,
  onHome,
}: TangramResultOverlayProps) {
  const { t } = useSettings();
  const revealed = useResultReveal(session.status === 'complete');
  const resultCard = useResultFocus(revealed);
  // The Club's one figure (§14), from the same completion seconds the card's
  // time and the share's `details` read below — nothing recomputed (docs/
  // architecture/club.md §6-1). Built above every return, as a hook must be.
  const seconds = lastResult === null ? null : lastResult.seconds;
  const facts = useMemo(() => (seconds === null ? null : { elapsedSeconds: seconds }), [seconds]);
  if (!revealed || lastResult === null || facts === null) return null;

  const daily = lastResult.mode === 'daily';
  // The daily's date: the Today challenge it meets in (§14). The figure comes
  // back after a round of the Medium list, so the seed carries the date — the
  // digest alone would pair this day with the last time the figure was dealt.
  const dailyDate = daily ? lastResult.dailyDate : null;
  const time = formatDuration(lastResult.seconds);
  const title = figureTitle(
    t,
    lastResult.mode,
    lastResult.tier,
    lastResult.number,
    lastResult.dailyDate,
  );

  // What the card shows is what a share repeats (at most three): the figure's
  // tier and number — the daily's date — and the time.
  const details = daily
    ? [
        { label: t('modeDaily'), value: lastResult.dailyDate ?? '' },
        { label: t('timeLabel'), value: time },
      ]
    : [
        { label: t('tangramTierLabel'), value: t(`tangramTier_${lastResult.tier}`) },
        { label: t('tangramFigureLabel'), value: String(lastResult.number) },
        { label: t('timeLabel'), value: time },
      ];

  return (
    <div className="overlay overlay-result">
      <div
        className="dialog result result-clear tn-result"
        ref={resultCard}
        role="alertdialog"
        aria-modal="true"
        aria-label={t('tangramResultTitle')}
        onKeyDownCapture={swallowRepeatedPress}
      >
        <h2 className="dialog-title">{t('tangramResultTitle')}</h2>
        <p className="dialog-body">{title}</p>

        <dl className="result-facts">
          <div>
            <dt>{t('timeLabel')}</dt>
            <dd>
              {time}
              <BestDelta value={lastResult.seconds} previous={lastResult.previous} kind="time" />
            </dd>
          </div>
        </dl>

        <div className="result-actions">
          {daily ? (
            <button type="button" className="btn btn-primary" onClick={onRetry} data-result-focus>
              {t('tryAgain')}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-primary"
                onClick={onNextFigure}
                data-result-focus
              >
                {t('tangramNextFigure')}
              </button>
              <button type="button" className="btn btn-secondary" onClick={onRetry}>
                {t('tryAgain')}
              </button>
            </>
          )}
          <button type="button" className="btn btn-ghost" onClick={onHome}>
            {t('backHome')}
          </button>
        </div>
        <ShareAction gameId="tangram" outcome="completed" details={details} />
        <ClubResultAction
          gameId="tangram"
          outcome="completed"
          details={details}
          facts={facts}
          seed={dailyDate === null ? session.figure.id : `tangram-daily-${dailyDate}`}
          params={{ tier: lastResult.tier }}
          boardDigest={dailyDate === null ? null : boardDigestOf(session)}
          daily={dailyDate}
        />
      </div>
      <ResultAdSlot />
    </div>
  );
}
