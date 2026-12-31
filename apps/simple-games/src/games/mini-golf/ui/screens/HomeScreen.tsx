import { courses, HOLES } from '../../game/round';
import { PlayTogetherButton, type PlayTogetherProps } from '@/ui/components/PlayTogetherButton';
import { todayKey } from '../../storage/gamePersistence';
import { unlocked } from '../../storage/schemas';
import { useSettings } from '@/state/SettingsContext';
import { GameHomeHeader } from '@/ui/components/GameHomeHeader';
import { GameHomeMenu } from '@/ui/components/GameHomeMenu';
import { GameArtwork } from '@/ui/components/GameArtwork';
import { WebBetaNotice } from '@/ui/components/WebBetaNotice';
import { IconChart, IconCheck } from '@/ui/components/icons';
import { useMiniGolf } from '../../state/GameContext';

export function HomeScreen(props: PlayTogetherProps) {
  const { t } = useSettings();
  const { sessions, stats, startDaily, startRound, resumeGame, navigate, exitToCollection } =
    useMiniGolf();
  const saved = sessions.level?.status === 'playing' ? sessions.level : null;
  const today = todayKey();
  const daily = sessions.daily?.status === 'playing' && sessions.daily.dailyDate === today;
  const index = saved?.round?.index ?? unlocked(stats);
  const course = courses[index]!;
  return (
    <div className="screen home-screen illustrated-game-home">
      <div className="mg-menu">
        <GameHomeHeader gameId="mini-golf" onBack={exitToCollection} />
        <div className="home-hero">
          <span className="game-home-artwork" aria-hidden="true">
            <GameArtwork id="mini-golf" />
          </span>
          <h1 className="home-title">{t('miniGolfName')}</h1>
          <p className="home-tagline">{t('tagline')}</p>
          <WebBetaNotice gameId="mini-golf" />
        </div>
        <GameHomeMenu>
          <button
            type="button"
            className="btn btn-primary btn-big"
            onClick={() => (saved ? resumeGame('level') : startRound(index))}
          >
            {saved ? t('resume') : t(course.name)}
            <span className="btn-note">
              {saved && !saved.round
                ? t('miniGolfHole', { n: saved.level })
                : saved?.round
                  ? t(course.name) +
                    ' · ' +
                    t('miniGolfHole', { n: saved.round.scores.length + 1 }) +
                    ' / ' +
                    HOLES
                  : t(course.difficulty) + ' · ' + t('miniGolfRound')}
            </span>
          </button>
          <button type="button" className="btn btn-secondary btn-big" onClick={startDaily}>
            {t('dailyChallenge')}
            {daily ? (
              <span className="btn-note">{t('resume')}</span>
            ) : stats.daily[today] ? (
              <span className="btn-note">
                <IconCheck className="badge-icon" /> {t('dailyDoneBadge')}
              </span>
            ) : null}
          </button>
          <PlayTogetherButton {...props} />
          <nav className="home-chips">
            <button type="button" className="home-chip" onClick={() => navigate('levels')}>
              <span>{t('miniGolfCourses')}</span>
              <small>{Object.keys(stats.courseBest).length} / 3</small>
            </button>
            <button type="button" className="home-chip" onClick={() => navigate('stats')}>
              <IconChart className="home-chip-icon" />
              <span>{t('statistics')}</span>
            </button>
          </nav>
          <div className="home-links">
            <button type="button" className="btn btn-ghost" onClick={() => navigate('tutorial')}>
              {t('howToPlay')}
            </button>
          </div>
        </GameHomeMenu>
      </div>
    </div>
  );
}
