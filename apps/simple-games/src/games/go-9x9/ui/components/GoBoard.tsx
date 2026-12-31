import { useSettings } from '@/state/SettingsContext';
import { useCellKeys } from '@/ui/boards/useCellKeys';
import { chains, type Board, type Chain, type Score, type Side } from '../../game/board';

export function GoBoard({
  position,
  side,
  last,
  pending,
  onPick,
  area,
  estimate,
  dead = [],
  inspect,
  taking = [],
}: {
  position: { board: Board };
  inspect?: Chain;
  taking?: number[];
  side: Side;
  last?: number;
  pending?: number | null;
  onPick?: (i: number) => void;
  area?: Score;
  estimate?: Board;
  dead?: number[];
}) {
  const { t } = useSettings();
  const keys = useCellKeys(9);
  const atari = new Set(
    area
      ? []
      : chains(position.board)
          .filter((g) => g.liberties.length === 1)
          .flatMap((g) => g.stones),
  );
  return (
    <div
      className="tt-board g9-board"
      role="group"
      aria-label={t('go9x9Name')}
      {...(onPick ? keys : {})}
    >
      <svg className="g9-lines" viewBox="0 0 360 360" aria-hidden="true">
        {Array.from({ length: 9 }, (_, i) => (
          <path
            d={'M20 ' + (20 + 40 * i) + 'h320M' + (20 + 40 * i) + ' 20v320'}
            key={i}
            stroke="#523b29"
            strokeWidth={i % 8 === 0 ? 1.9 : 1.1}
          />
        ))}
        {[
          [100, 100],
          [260, 100],
          [180, 180],
          [100, 260],
          [260, 260],
        ].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="3.9" fill="#513820" />
        ))}
      </svg>
      {position.board.map((stone, i) => {
        const preview = pending === i && !stone && !area;
        const color = preview ? side : stone;
        const removing = dead.includes(i);
        const liberty = inspect?.liberties.includes(i);
        const owner = color || liberty ? 0 : (area?.territory ?? estimate)?.[i];
        const pointLabel = t(
          preview
            ? 'go9x9PointPending'
            : stone === 0
              ? 'go9x9PointEmpty'
              : stone === side
                ? 'go9x9PointMine'
                : 'go9x9PointTheirs',
          { row: Math.floor(i / 9) + 1, col: (i % 9) + 1 },
        );
        const label = owner
          ? [
              pointLabel,
              t(area ? 'go9x9Territory' : 'go9x9Estimate'),
              t(owner === 1 ? 'go9x9SideBlack' : 'go9x9SideWhite'),
            ].join(' · ')
          : pointLabel;
        const body = (
          <>
            {color ? (
              <span
                className={
                  'g9-stone ' +
                  (color === 1 ? 'g9-black' : 'g9-white') +
                  (preview ? ' g9-ghost' : '') +
                  (removing ? ' g9-dead' : '') +
                  (inspect?.stones.includes(i) ? ' g9-selected' : '') +
                  (taking.includes(i) ? ' g9-taking' : '')
                }
              >
                {atari.has(i) ? <i className="g9-atari" /> : null}
                {last === i && !area ? <i className="g9-last" /> : null}
              </span>
            ) : liberty ? (
              <i className="g9-liberty" />
            ) : owner ? (
              <i
                className={
                  'g9-owner ' + (area ? '' : 'g9-live ') + (owner === 1 ? 'g9-black' : 'g9-white')
                }
              />
            ) : null}
          </>
        );
        return onPick ? (
          <button
            key={i}
            type="button"
            className="g9-point"
            tabIndex={i === (pending ?? 40) ? 0 : -1}
            aria-label={label}
            aria-pressed={area ? removing : preview || !!inspect?.stones.includes(i)}
            onClick={() => onPick(i)}
          >
            {body}
          </button>
        ) : (
          <span className="g9-point" role="img" aria-label={label} key={i}>
            {body}
          </span>
        );
      })}
    </div>
  );
}

export function ScoreTable({ area }: { area: Score }) {
  const { t } = useSettings();
  return (
    <table className="g9-score">
      <thead>
        <tr>
          <th />
          <th>{t('go9x9Stones')}</th>
          <th>{t('go9x9Territory')}</th>
          <th>{t('score')}</th>
        </tr>
      </thead>
      <tbody>
        {[area.black, area.white].map((side, i) => (
          <tr key={i}>
            <th scope="row">{i ? t('go9x9SideWhite') : t('go9x9SideBlack')}</th>
            <td>{side.stones}</td>
            <td>{side.territory}</td>
            <td>
              <strong>{side.points}</strong>
              {i ? <small> (+7.5)</small> : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
