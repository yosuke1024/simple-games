import { useSettings } from '@/state/SettingsContext';
import { ResultAdSlot } from '@/ui/components/ResultAdSlot';
import { ShareAction } from '@/ui/components/ShareAction';
import { useResultFocus } from '@/ui/useResultFocus';
import { useResultReveal } from '@/ui/useResultReveal';
import { MatchReviewAction } from '@/ui/components/MatchReviewAction';
import { current, score, PASS, type Session } from '../../game';
import { useGo9x9 } from '../../state/GameContext';
import { GoBoard, ScoreTable } from './GoBoard';
export function ResultOverlay({ session }: { session: Session }) {
  const revealed = useResultReveal(session.status !== 'playing');
  return revealed ? <ResultCard s={session} /> : null;
}
function ResultCard({ s }: { s: Session }) {
  const { t } = useSettings();
  const { begin, goHome } = useGo9x9();
  const resultCard = useResultFocus(true, goHome);
  const won = s.status === 'won',
    title = won ? t('go9x9WinTitle') : t('go9x9LoseTitle');
  const area = s.reason === 'area' ? score(current(s).board, s.dead) : null;
  const details = [
    ...(area
      ? [
          { label: t('go9x9SideBlack'), value: String(area.black.points) },
          { label: t('go9x9SideWhite'), value: String(area.white.points) },
        ]
      : []),
    { label: t('movesLabel'), value: String(s.moves.length) },
  ];
  return (
    <div className="overlay overlay-result">
      <div
        className={'dialog result' + (won ? ' result-clear' : '')}
        ref={resultCard}
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
      >
        <h2 className="dialog-title">{title}</h2>
        {area ? <ScoreTable area={area} /> : <p>{t('go9x9Resigned')}</p>}
        <p className="tt-note">
          {t('movesLabel')} {s.moves.length}
        </p>
        <div className="result-actions">
          <button
            type="button"
            data-result-focus
            className="btn btn-primary"
            onClick={() => begin(s.config)}
          >
            {t('newGame')}
          </button>
          <MatchReviewAction
            total={s.moves.length}
            renderPosition={(ply) => {
              const f = s.frames[ply]!,
                last = s.moves[ply - 1];
              const side = f.turn === 1 ? t('go9x9SideWhite') : t('go9x9SideBlack');
              const final = ply === s.moves.length && !!area;
              return {
                board: (
                  <GoBoard
                    position={f}
                    side={s.config.side}
                    last={last}
                    area={final ? area : undefined}
                    dead={final ? s.dead : []}
                  />
                ),
                description:
                  last === undefined
                    ? t('matchReviewStart')
                    : last === PASS
                      ? t('go9x9ReviewPass', { side })
                      : side +
                        ' · ' +
                        t('matchReviewPoint', {
                          row: Math.floor(last / 9) + 1,
                          col: (last % 9) + 1,
                        }),
              };
            }}
          />
          <button type="button" className="btn btn-ghost" onClick={goHome}>
            {t('backHome')}
          </button>
        </div>
        <ShareAction gameId="go-9x9" outcome={won ? 'completed' : 'played'} details={details} />
      </div>
      <ResultAdSlot />
    </div>
  );
}
