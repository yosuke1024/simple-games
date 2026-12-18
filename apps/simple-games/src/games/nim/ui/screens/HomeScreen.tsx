import { PlayTogetherButton, type PlayTogetherProps } from '@/ui/components/PlayTogetherButton';
import { useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import { GameHomeMenu } from '@/ui/components/GameHomeMenu';
import { GameHomeHeader } from '@/ui/components/GameHomeHeader';
import { GameArtwork } from '@/ui/components/GameArtwork';
import { WebBetaNotice } from '@/ui/components/WebBetaNotice';
import { MODES, type Mode } from '../../game';
import { useNim } from '../../state/GameContext';
export function HomeScreen(together: PlayTogetherProps = {}) {
  const { t } = useSettings();
  const { session, preferredMode, startNewGame, resumeGame, navigate, exitToCollection } = useNim();
  const [pending, setPending] = useState<Mode | null>(null);
  const current = session?.status === 'playing' ? session.mode : null;
  const choose = (mode: Mode) => {
    if (current === mode) resumeGame();
    else if (current !== null) setPending(mode);
    else startNewGame(mode);
  };
  return (
    <div className="screen home-screen nim-home illustrated-game-home">
      <div inert={pending !== null}>
        <GameHomeHeader gameId="nim" onBack={exitToCollection} />
        <div className="home-hero">
          <span className="game-home-artwork" aria-hidden="true">
            <GameArtwork id="nim" />
          </span>
          <h1 className="home-title">{t('nimName')}</h1>
          <p className="home-tagline">{t('tagline')}</p>
          <WebBetaNotice gameId="nim" />
        </div>
        <GameHomeMenu>
          {MODES.map((mode) => (
            <button
              type="button"
              key={mode}
              className={`btn btn-big ${(current ?? preferredMode) === mode ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => choose(mode)}
            >
              {t(`nimMode_${mode}`)}
              {current === mode ? <span className="btn-note">{t('resume')}</span> : null}
            </button>
          ))}
          <PlayTogetherButton {...together} />

          <nav className="home-chips">
            <button type="button" className="home-chip" onClick={() => navigate('stats')}>
              {t('statistics')}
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
        open={pending !== null}
        title={t('confirmNewGameTitle')}
        body={t('confirmNewGameBody')}
        cancelLabel={t('cancel')}
        confirmLabel={t('confirm')}
        onCancel={() => setPending(null)}
        onConfirm={() => {
          const mode = pending;
          setPending(null);
          if (mode !== null) startNewGame(mode);
        }}
      />
    </div>
  );
}
