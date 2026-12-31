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
import { useKoiKoi } from '../../state/GameContext';

export function HomeScreen(props: PlayTogetherProps) {
  const { t } = useSettings();
  const { session, preferred, begin, resumeGame, navigate, exitToCollection } = useKoiKoi();
  const saved = session?.status === 'playing' ? session : null;
  const [config, setConfig] = useState<Config>(preferred);
  const [pending, setPending] = useState(false);
  return (
    <div className="screen home-screen illustrated-game-home">
      <div className="ko-menu" inert={pending}>
        <GameHomeHeader gameId="koi-koi" onBack={exitToCollection} />
        <div className="home-hero">
          <span className="game-home-artwork" aria-hidden="true">
            <GameArtwork id="koi-koi" />
          </span>
          <h1 className="home-title">{t('koiKoiName')}</h1>
          <p className="home-tagline">{t('tagline')}</p>
          <WebBetaNotice gameId="koi-koi" />
        </div>
        <GameHomeMenu>
          {saved ? (
            <button type="button" className="btn btn-primary btn-big" onClick={resumeGame}>
              {t('resume')}
              <span className="btn-note">{t('koiKoiRounds', { n: saved.config.rounds })}</span>
            </button>
          ) : null}
          <div className="segmented tt-options" role="group" aria-label={t('koiKoiLength')}>
            {([3, 6, 12] as const).map((rounds) => (
              <button
                type="button"
                key={rounds}
                aria-pressed={config.rounds === rounds}
                className={config.rounds === rounds ? 'segment segment-active' : 'segment'}
                onClick={() => setConfig({ rounds })}
              >
                {t('koiKoiRounds', { n: rounds })}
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
