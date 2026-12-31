import { useEffect, useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { preventRepeatActivation } from '@/ui/useGameKeys';
import { BannerSlot } from '@/ui/components/BannerSlot';
import { useKoiKoi } from '../../state/GameContext';
import { humanTurn, play } from '../../game/session';
import { tableFor } from '../../game/table';
import { FlowerTable } from '../components/Table';
import { Yaku, type BookPage } from '../components/Yaku';
import { ResultOverlay } from '../components/ResultOverlay';

export function GameScreen() {
  const { t } = useSettings();
  const { session, commit, goHome, setPaused } = useKoiKoi();
  const [book, showBook] = useState<BookPage | null>(null);
  const inspecting = book !== null;
  const settled = session?.phase === 'round';
  useEffect(() => {
    setPaused(inspecting || settled);
    return () => setPaused(false);
  }, [inspecting, settled, setPaused]);
  if (!session) return null;
  return (
    <div className="screen game-screen ko-screen" onKeyDownCapture={preventRepeatActivation}>
      <div className="game-content" inert={!!settled || inspecting}>
        <FlowerTable
          s={tableFor(session, 0)}
          opponent={t('matchReviewCpu')}
          canAct={humanTurn(session) && !settled && !inspecting}
          onBack={goHome}
          onChoose={(action) => commit(play(session, action))}
          showBook={showBook}
        />
      </div>
      <BannerSlot />
      {book !== null ? <Yaku s={session} initial={book} close={() => showBook(null)} /> : null}
      <ResultOverlay session={session} />
    </div>
  );
}
