import { PlayTogetherButton, type PlayTogetherProps } from '@/ui/components/PlayTogetherButton';
import { useState } from 'react';
import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import type { Config } from '../../game';
import { useSettings } from '@/state/SettingsContext';
import { GameHomeHeader } from '@/ui/components/GameHomeHeader';
import { GameHomeMenu } from '@/ui/components/GameHomeMenu';
import { GameArtwork } from '@/ui/components/GameArtwork';
import { WebBetaNotice } from '@/ui/components/WebBetaNotice';
import { IconChart } from '@/ui/components/icons';
import { useGo9x9 } from '../../state/GameContext';

export function HomeScreen(props: PlayTogetherProps) {
  const { t } = useSettings();
  const { session, preferred, begin, resumeGame, navigate, exitToCollection } = useGo9x9();
  const saved = session?.status === 'playing' ? session : null;
  const [config, setConfig] = useState<Config>(preferred);
  const [pending, setPending] = useState(false);
  return (
    <div className="screen home-screen illustrated-game-home">
      <div className="g9-menu" inert={pending}>
        <GameHomeHeader gameId="go-9x9" onBack={exitToCollection} />
        <div className="home-hero">
          <span className="game-home-artwork" aria-hidden="true">
            <GameArtwork id="go-9x9" />
          </span>
          <h1 className="home-title">{t('go9x9Name')}</h1>
          <p className="home-tagline">{t('tagline')}</p>
          <WebBetaNotice gameId="go-9x9" />
        </div>
        <GameHomeMenu>
          {saved ? (
            <button type="button" className="btn btn-primary btn-big" onClick={resumeGame}>
              {t('resume')}
              <span className="btn-note">{t(`go9x9Difficulty_${saved.config.difficulty}`)}</span>
            </button>
          ) : null}
          <div className="segmented tt-options" role="group" aria-label={t('difficulty')}>
            {(['easy', 'normal', 'hard'] as const).map((difficulty) => (
              <button
                type="button"
                key={difficulty}
                aria-pressed={config.difficulty === difficulty}
                className={config.difficulty === difficulty ? 'segment segment-active' : 'segment'}
                onClick={() => setConfig({ ...config, difficulty })}
              >
                {t(`go9x9Difficulty_${difficulty}`)}
              </button>
            ))}
          </div>
          <div className="segmented tt-options" role="group" aria-label={t('go9x9ResultSide')}>
            {([1, -1] as const).map((side) => (
              <button
                type="button"
                key={side}
                aria-pressed={config.side === side}
                className={config.side === side ? 'segment segment-active' : 'segment'}
                onClick={() => setConfig({ ...config, side })}
              >
                {side === 1 ? t('go9x9First') : t('go9x9Second')}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={saved ? 'btn btn-secondary btn-big' : 'btn btn-primary btn-big'}
            onClick={() => (saved ? setPending(true) : begin(config))}
          >
            {t('newGame')}
          </button>
          <PlayTogetherButton {...props} />
          <nav className="home-chips">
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
      <ConfirmDialog
        open={pending}
        title={t('confirmNewGameTitle')}
        body={t('confirmNewGameBody')}
        cancelLabel={t('cancel')}
        confirmLabel={t('confirm')}
        onCancel={() => setPending(false)}
        onConfirm={() => {
          setPending(false);
          begin(config);
        }}
      />
    </div>
  );
}
