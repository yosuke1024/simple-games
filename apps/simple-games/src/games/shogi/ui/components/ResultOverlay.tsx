import { useSettings } from '@/state/SettingsContext';
import { ResultAdSlot } from '@/ui/components/ResultAdSlot';
import { ShareAction } from '@/ui/components/ShareAction';
import { useResultFocus } from '@/ui/useResultFocus';
import { useResultReveal } from '@/ui/useResultReveal';
import { MatchReviewAction } from '@/ui/components/MatchReviewAction';
import type { Session } from '../../game';
import { useShogi } from '../../state/GameContext';
import { ShogiBoard, usePieceName } from './ShogiBoard';
const reasons = {
  mate: 'shogiMate',
  resign: 'shogiResigned',
  repetition: 'shogiRepetition',
  perpetual: 'shogiPerpetual',
  enter: 'shogiEnter',
  limit: 'shogiLimit',
} as const;
export function ResultOverlay({ session }: { session: Session }) {
  const revealed = useResultReveal(session.status !== 'playing');
  return revealed ? <ResultCard s={session} /> : null;
}
function ResultCard({ s }: { s: Session }) {
  const { t } = useSettings();
  const name = usePieceName();
  const { begin, goHome } = useShogi();
  const resultCard = useResultFocus(true, goHome);
  const won = s.status === 'won',
    title = won
      ? t('shogiWinTitle')
      : s.status === 'draw'
        ? t('shogiDrawTitle')
        : t('shogiLoseTitle');
  const details = [
    { label: t('movesLabel'), value: String(s.moves.length) },
    { label: t('difficulty'), value: t(`shogiDifficulty_${s.config.difficulty}`) },
    { label: t('shogiResultSide'), value: t(s.config.side === 1 ? 'shogiFirst' : 'shogiSecond') },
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
        {s.reason ? <p className="tt-note">{t(reasons[s.reason])}</p> : null}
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
              const side = f.position.turn === 1 ? t('shogiSecond') : t('shogiFirst');
              return {
                board: <ShogiBoard frame={f} side={s.config.side} last={last} />,
                description: last
                  ? [
                      side,
                      name(f.position.board[last.to]!),
                      String(9 - (last.to % 9)) + String(1 + Math.floor(last.to / 9)),
                    ].join(' · ')
                  : t('matchReviewStart'),
              };
            }}
          />
          <button type="button" className="btn btn-ghost" onClick={goHome}>
            {t('backHome')}
          </button>
        </div>
        <ShareAction gameId="shogi" outcome={won ? 'completed' : 'played'} details={details} />
      </div>
      <ResultAdSlot />
    </div>
  );
}
