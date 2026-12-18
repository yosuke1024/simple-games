import { useState } from 'react';
import { FREE_TIERS, localDateString, MAX_LEVEL } from '../../game';
import { useApp } from '../../state/GameContext';
import { solvedLevelCount } from '../../state/progressLogic';
import { useSettings } from '@/state/SettingsContext';
import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import { GameHomeMenu } from '@/ui/components/GameHomeMenu';
import { GameHomeHeader } from '@/ui/components/GameHomeHeader';
import { GameArtwork } from '@/ui/components/GameArtwork';
import { IconChart, IconCheck, IconGrid } from '@/ui/components/icons';
import { formatDuration } from '@/ui/format';

/**
 * Each mode has its own entry point and its own suspended game, so nothing
 * here can cost the player a game in progress — the one exception is asking
 * for a *new* free board while one is suspended, which asks first (§11).
 */
export function HomeScreen() {
  const {
    navigate,
    sessions,
    progress,
    dailyDoneToday,
    startLevel,
    startDaily,
    startFree,
    freeTier,
    setFreeTier,
    resumeGame,
    exitToCollection,
  } = useApp();
  const { t } = useSettings();
  const [confirmNewFree, setConfirmNewFree] = useState(false);

  const levelGame = sessions.level?.status === 'playing' ? sessions.level : null;
  const today = localDateString(new Date());
  // Today's board or nothing: a daily left from another day is not the one
  // this button names (docs/PRODUCT_PRINCIPLES.md「デイリーは今日の 1 問」).
  const dailyGame =
    sessions.daily?.status === 'playing' && sessions.daily.dailyDate === today
      ? sessions.daily
      : null;
  const freeGame = sessions.free?.status === 'playing' ? sessions.free : null;

  return (
    <div className="screen home-screen illustrated-game-home">
      <GameHomeHeader gameId="number-match" onBack={exitToCollection} />
      <div className="home-hero">
        <span className="game-home-artwork" aria-hidden="true">
          <GameArtwork id="number-match" />
        </span>
        <h1 className="home-title">{t('numberMatchName')}</h1>
        <p className="home-tagline">{t('tagline')}</p>
      </div>

      <GameHomeMenu>
        <button
          type="button"
          className="btn btn-primary btn-big"
          onClick={() => (levelGame ? resumeGame('level') : startLevel(progress.highestUnlocked))}
        >
          {t('modeLevel', { n: levelGame?.level ?? progress.highestUnlocked })}
          {levelGame ? (
            <span className="btn-note">
              {t('resume')} · {formatDuration(levelGame.elapsedSeconds)}
            </span>
          ) : progress.bestScores[String(progress.highestUnlocked)] !== undefined ? (
            <span className="btn-note">
              {t('best')} {progress.bestScores[String(progress.highestUnlocked)]}
            </span>
          ) : null}
        </button>

        <button
          type="button"
          className="btn btn-secondary btn-big"
          onClick={() => (dailyGame ? resumeGame('daily') : startDaily())}
        >
          {t('dailyChallenge')}
          {dailyGame ? (
            <span className="btn-note">
              {t('resume')}
              {' · '}
              {formatDuration(dailyGame.elapsedSeconds)}
            </span>
          ) : dailyDoneToday ? (
            <span className="btn-note">
              <IconCheck className="badge-icon" /> {t('dailyDoneBadge')}
            </span>
          ) : null}
        </button>

        {/* Free Play (§11「フリープレイ」): a fresh board at the tier below,
            beside the climb and the daily rather than instead of them. A
            suspended free board resumes from the same button; a new one while
            it is suspended is a separate, confirmed ask. */}
        <button
          type="button"
          className="btn btn-secondary btn-big"
          onClick={() => (freeGame ? resumeGame('free') : startFree())}
        >
          {t('freePlay')}
          <span className="btn-note">
            {freeGame
              ? `${t('resume')} · ${t(`nmTier_${freeGame.freeTier ?? freeTier}`)}`
              : t(`nmTier_${freeTier}`)}
          </span>
        </button>
        {freeGame ? (
          <button type="button" className="btn btn-ghost" onClick={() => setConfirmNewFree(true)}>
            {t('newGame')}
          </button>
        ) : null}
        <div className="segmented free-play-toggle" role="group" aria-label={t('difficulty')}>
          {FREE_TIERS.map((tier) => (
            <button
              key={tier}
              type="button"
              className={`segment ${tier === freeTier ? 'segment-active' : ''}`}
              aria-pressed={tier === freeTier}
              onClick={() => setFreeTier(tier)}
            >
              {t(`nmTier_${tier}`)}
            </button>
          ))}
        </div>
        <p className="free-play-note">{t('freePlayNote')}</p>

        <nav className="home-chips">
          <button type="button" className="home-chip" onClick={() => navigate('levels')}>
            <IconGrid className="home-chip-icon" />
            <span>{t('levelsTitle')}</span>
            {/* How far up the hundred: a fraction with an end, said once. */}
            <span className="home-chip-count">
              {solvedLevelCount(progress)}/{MAX_LEVEL}
            </span>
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

      <ConfirmDialog
        open={confirmNewFree}
        title={t('confirmNewGameTitle')}
        body={t('confirmNewGameBody')}
        cancelLabel={t('cancel')}
        confirmLabel={t('confirm')}
        onCancel={() => setConfirmNewFree(false)}
        onConfirm={() => {
          setConfirmNewFree(false);
          startFree();
        }}
      />
    </div>
  );
}
