import { useLevelList } from '@/ui/useLevelList';
import { useSettings } from '@/state/SettingsContext';
import { GameSectionHeader } from '@/ui/components/GameSectionHeader';
import { IconCheck } from '@/ui/components/icons';
import { LEVEL_COUNT } from '../../game/levels';
import { useBrickBreaker } from '../../state/GameContext';

/**
 * Level select: replay any cleared wall or continue at the frontier
 * (docs/BRICK_BREAKER_RULES.md §7). No suspended game exists (§10), so
 * starting a level never costs the player anything and needs no confirmation.
 */
export function BrickLevelSelectScreen() {
  const { goHome, startLevel, progress } = useBrickBreaker();
  const { t } = useSettings();
  const { listRef, gridKeys } = useLevelList();
  // highestUnlocked can be LEVEL_COUNT + 1 once the run is fully cleared
  // (statsLogic.ts); the grid only ever has LEVEL_COUNT cells to address, so
  // the "current" marker stays on the last one. Cleared is read off the real
  // frontier, so the last level's tick appears once it is earned.
  const highest = Math.min(progress.highestUnlocked, LEVEL_COUNT);

  const cells = [];
  for (let level = 1; level <= LEVEL_COUNT; level++) {
    const unlocked = level <= highest;
    const clearedLevel = level < progress.highestUnlocked;
    cells.push(
      unlocked ? (
        <button
          key={level}
          type="button"
          className={`level-cell ${level === highest ? 'level-cell-current' : ''}`}
          tabIndex={level === highest ? 0 : -1}
          aria-current={level === highest ? 'step' : undefined}
          aria-label={t('modeLevel', { n: level })}
          onClick={() => startLevel(level)}
        >
          <span className="level-cell-number">{level}</span>
          {clearedLevel ? <IconCheck className="level-cell-check" aria-hidden="true" /> : null}
        </button>
      ) : (
        // Disabled buttons still expose their accessible name to TalkBack.
        <button
          key={level}
          type="button"
          disabled
          className="level-cell level-cell-locked"
          aria-label={t('levelLocked', { n: level })}
        >
          <span className="level-cell-number">{level}</span>
        </button>
      ),
    );
  }

  return (
    <div className="screen levels-screen">
      <GameSectionHeader onBack={goHome}>{t('levelSelect')}</GameSectionHeader>

      <div className="level-grid-scroll" ref={listRef}>
        <div className="level-grid" {...gridKeys}>
          {cells}
        </div>
      </div>
    </div>
  );
}
