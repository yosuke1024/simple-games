import { ClubResultAction } from '@/ui/components/ClubResultAction';
import { useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { useResultFocus } from '@/ui/useResultFocus';
import { useResultReveal } from '@/ui/useResultReveal';
import { ResultAdSlot } from '@/ui/components/ResultAdSlot';
import { ShareAction } from '@/ui/components/ShareAction';
import { NEXT, play, type Session } from '../../game';
import { useKoiKoi } from '../../state/GameContext';
import { Made, Yaku, type BookPage } from './Yaku';
export function ResultOverlay({ session }: { session: Session }) {
  const revealed = useResultReveal(session.phase === 'round');
  return revealed ? <ResultCard s={session} /> : null;
}
function ResultCard({ s }: { s: Session }) {
  const { t } = useSettings();
  const { commit, begin, goHome } = useKoiKoi();
  const [book, showBook] = useState<BookPage | null>(null);
  const resultCard = useResultFocus(book === null, goHome);
  const final = s.status !== 'playing',
    round = s.results[s.results.length - 1]!;
  const outcome = final
    ? s.status
    : round.winner === null
      ? 'draw'
      : round.winner === 0
        ? 'won'
        : 'lost';
  const title =
    outcome === 'won'
      ? t('koiKoiWinTitle')
      : outcome === 'draw'
        ? t('koiKoiDrawTitle')
        : t('koiKoiLoseTitle');
  const details = [
    { label: t('matchReviewYou'), value: t('koiKoiValue', { n: s.scores[0] }) },
    { label: t('matchReviewCpu'), value: t('koiKoiValue', { n: s.scores[1] }) },
  ];
  return (
    <>
      <div className="overlay overlay-result" inert={book !== null}>
        <div
          className={'dialog result' + (outcome === 'won' ? ' result-clear' : '')}
          ref={resultCard}
          role="alertdialog"
          aria-modal="true"
          aria-label={title}
        >
          <p className="tt-note">{t('koiKoiRound', { n: s.round, total: s.config.rounds })}</p>
          <h2 className="dialog-title">{title}</h2>
          {round.winner !== null ? (
            <>
              <p className="tt-note">
                {t('koiKoiDealPoints')} ·{' '}
                {round.winner === 0 ? t('matchReviewYou') : t('matchReviewCpu')} +{round.score}
              </p>
              <Made cards={s.taken[round.winner]} />
            </>
          ) : null}
          <dl className="result-facts">
            {details.map((d) => (
              <div key={d.label}>
                <dt>{d.label}</dt>
                <dd>{d.value}</dd>
              </div>
            ))}
          </dl>
          <div className="result-actions">
            <button
              className="btn btn-primary"
              type="button"
              data-result-focus
              onClick={() => (final ? begin(s.config) : commit(play(s, NEXT)))}
            >
              {final ? t('newGame') : t('koiKoiNextDeal')}
            </button>
            <button
              type="button"
              className="btn btn-secondary ko-review"
              aria-haspopup="dialog"
              onClick={() => showBook(round.winner ?? 0)}
            >
              {t('koiKoiView')}
            </button>
            <button type="button" className="btn btn-ghost" onClick={goHome}>
              {t('backHome')}
            </button>
          </div>
          {final && (
            <ClubResultAction
              gameId="koi-koi"
              outcome="completed"
              details={details}
              facts={{ score: s.scores[0], cpuScore: s.scores[1] }}
              seed={String(s.seed)}
              params={{ rounds: s.config.rounds }}
              boardDigest={null}
            />
          )}
          {final ? (
            <ShareAction
              gameId="koi-koi"
              outcome={outcome === 'won' ? 'completed' : 'played'}
              details={details}
            />
          ) : null}
        </div>
        {final ? <ResultAdSlot /> : null}
      </div>
      {book !== null ? <Yaku s={s} initial={book} close={() => showBook(null)} /> : null}
    </>
  );
}
