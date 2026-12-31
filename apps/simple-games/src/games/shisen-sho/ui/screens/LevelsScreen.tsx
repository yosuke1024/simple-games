import { useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { GameSectionHeader } from '@/ui/components/GameSectionHeader';
import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import { useLevelList } from '@/ui/useLevelList';
import { formatDuration } from '@/ui/format';
import { useShisenSho } from '../../state/GameContext';
import { unlocked } from '../../storage/schemas';
import { LEVELS } from '../../game';

export function LevelsScreen() {
  const { t } = useSettings();
  const { goHome, sessions, stats, begin, resumeGame } = useShisenSho();
  const { listRef, gridKeys } = useLevelList();
  const highest = unlocked(stats);
  const [pending, setPending] = useState<number | null>(null);
  function pick(level: number) {
    if (sessions.level?.status === 'playing') {
      if (sessions.level.level === level) resumeGame('level');
      else setPending(level);
    } else begin(level);
  }
  return (
    <div className="screen levels-screen">
      <GameSectionHeader onBack={goHome}>{t('levelSelect')}</GameSectionHeader>
      <div className="level-grid-scroll" ref={listRef} inert={pending !== null}>
        <div className="level-grid" {...gridKeys}>
          {Array.from({ length: LEVELS }, (_, i) => {
            const level = i + 1;
            const best = stats.best[level];
            const record = best === undefined ? '' : formatDuration(best);
            return level > highest ? (
              <button
                type="button"
                key={level}
                disabled
                className="level-cell level-cell-locked"
                aria-label={t('levelLocked', { n: level })}
              >
                <span className="level-cell-number">{level}</span>
              </button>
            ) : (
              <button
                type="button"
                key={level}
                className={'level-cell ' + (level === highest ? 'level-cell-current' : '')}
                tabIndex={level === highest ? 0 : -1}
                aria-current={level === highest ? 'step' : undefined}
                aria-label={[t('modeLevel', { n: level }), record].filter(Boolean).join(', ')}
                onClick={() => pick(level)}
              >
                <span className="level-cell-number">{level}</span>
                {best !== undefined ? <small className="tt-best">{record}</small> : null}
              </button>
            );
          })}
        </div>
      </div>
      <ConfirmDialog
        open={pending !== null}
        title={t('confirmNewGameTitle')}
        body={t('confirmNewGameBody')}
        cancelLabel={t('cancel')}
        confirmLabel={t('confirm')}
        onCancel={() => setPending(null)}
        onConfirm={() => {
          if (pending !== null) begin(pending);
        }}
      />
    </div>
  );
}
