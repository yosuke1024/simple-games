import { useSettings } from '@/state/SettingsContext';
import { courses, signed, total } from '../../game/round';

export function Scorecard({ index, scores }: { index: number; scores: number[] }) {
  const { t } = useSettings();
  const course = courses[index]!;
  return (
    <div className="mg-card">
      {[0, 9].map((start) => {
        const pars = course.pars.slice(start, start + 9);
        const shots = scores.slice(start, start + 9);
        return (
          <table key={start} aria-label={t(course.name) + ' ' + (start + 1) + '–' + (start + 9)}>
            <thead>
              <tr>
                <th scope="col">#</th>
                {pars.map((_, i) => (
                  <th scope="col" key={i}>
                    {start + i + 1}
                  </th>
                ))}
                <th scope="col">Σ</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">{t('miniGolfEven')}</th>
                {pars.map((p, i) => (
                  <td key={i}>{p}</td>
                ))}
                <td>{total(pars)}</td>
              </tr>
              <tr>
                <th scope="row">{t('score')}</th>
                {shots.map((v, i) => (
                  <td key={i} data-score={Math.sign(v - pars[i]!)}>
                    {v}
                  </td>
                ))}
                <td>{total(shots)}</td>
              </tr>
              <tr>
                <th scope="row">±</th>
                {shots.map((v, i) => (
                  <td key={i}>{signed(v - pars[i]!)}</td>
                ))}
                <td>{signed(total(shots) - total(pars))}</td>
              </tr>
            </tbody>
          </table>
        );
      })}
    </div>
  );
}
