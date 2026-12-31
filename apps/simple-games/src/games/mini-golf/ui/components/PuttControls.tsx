import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useSettings } from '@/state/SettingsContext';
import { IconChevronLeft, IconChevronRight } from '@/ui/components/icons';
import { useGameKeys } from '@/ui/useGameKeys';
import { powerForHold } from '../../game';

type Source = number | 'Enter' | ' ' | 'assistive';
interface Props {
  angle: number;
  playedPower?: number;
  disabled: boolean;
  charging: boolean;
  setCharging: (charging: boolean) => void;
  turn: (delta: number) => void;
  putt: (power: number) => void;
}

export function PuttControls({
  angle,
  playedPower,
  disabled,
  charging,
  setCharging,
  turn,
  putt,
}: Props) {
  const { t } = useSettings();
  const hold = useRef<{ source: Source; since: number } | null>(null);
  const [meter, setPower] = useState(0);
  const power = playedPower ?? meter;
  const degrees = ((Math.round(angle + 90) % 360) + 360) % 360;

  const cancel = useCallback(() => {
    if (!hold.current) return;
    hold.current = null;
    setCharging(false);
    setPower(0);
  }, [setCharging]);
  const press = (source: Source) => {
    if (disabled || hold.current || document.hidden) return false;
    hold.current = { source, since: performance.now() };
    setPower(powerForHold(0));
    setCharging(true);
    return true;
  };
  const release = (source: Source) => {
    const held = hold.current;
    if (!held || held.source !== source) return;
    if (disabled || document.hidden) return cancel();
    const strength = powerForHold(performance.now() - held.since);
    hold.current = null;
    setCharging(false);
    setPower(strength);
    putt(strength);
  };
  // Only the pointer that started this hold can end it. Capture loss also
  // follows a normal release, when the hold has already been cleared.
  function endPointer(e: ReactPointerEvent<HTMLButtonElement>) {
    if (hold.current?.source !== e.pointerId) return;
    if (e.type === 'pointerup') release(e.pointerId);
    else cancel();
  }

  useEffect(() => {
    if (!charging) return;
    if (disabled) {
      cancel();
      return;
    }
    let id: number;
    const tick = () => {
      if (!hold.current) return;
      setPower(powerForHold(performance.now() - hold.current.since));
      id = requestAnimationFrame(tick);
    };
    const visibility = () => {
      if (document.hidden) cancel();
    };
    id = requestAnimationFrame(tick);
    window.addEventListener('blur', cancel);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener('blur', cancel);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [charging, disabled, cancel]);

  useGameKeys((e) => {
    if (e.key !== 'Escape' || !hold.current) return false;
    cancel();
    return true;
  }, charging && !disabled);

  return (
    <>
      <div className="mg-strength">
        <span>{t('miniGolfPower')}</span>
        <div
          role="meter"
          aria-label={t('miniGolfPower')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={power}
          className="mg-meter"
        >
          <div className="mg-fill" style={{ transform: 'scaleX(' + power / 100 + ')' }} />
          <div className="mg-needle" style={{ left: power + '%' }} />
        </div>
        <b>{power}%</b>
      </div>
      <div className="mg-controls">
        <div role="group" aria-label={t('miniGolfAim')} className="mg-rotate">
          <button
            type="button"
            className="icon-btn"
            disabled={disabled || charging}
            aria-label={t('miniGolfAim') + ' −1°'}
            onClick={() => turn(-1)}
          >
            <IconChevronLeft />
          </button>
          <b>{degrees}°</b>
          <button
            type="button"
            className="icon-btn"
            disabled={disabled || charging}
            aria-label={t('miniGolfAim') + ' +1°'}
            onClick={() => turn(1)}
          >
            <IconChevronRight />
          </button>
        </div>
        <button
          type="button"
          className="btn btn-primary mg-hit"
          disabled={disabled}
          data-charging={charging}
          onPointerDown={(e) => {
            if (e.button !== 0 || !press(e.pointerId)) return;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // A very short press may already have ended.
              cancel();
            }
          }}
          onPointerUp={endPointer}
          onLostPointerCapture={endPointer}
          onPointerCancel={endPointer}
          onContextMenu={(e) => e.preventDefault()}
          onBlur={cancel}
          onKeyDown={(e) => {
            if (e.altKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return;
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              if (!e.repeat) press(e.key);
            }
          }}
          onKeyUp={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              release(e.key);
            }
          }}
          onClick={(e) => {
            // Screen readers and switch controls can emit a click alone.
            // A normal press has already been handled by pointerup or keyup.
            if (e.detail || ('pointerType' in e.nativeEvent && e.nativeEvent.pointerType)) return;
            if (hold.current) release('assistive');
            else press('assistive');
          }}
        >
          <span aria-hidden={charging}>{t('miniGolfHit')}</span>
          <span aria-hidden={!charging}>{t('miniGolfRelease')}</span>
        </button>
      </div>
    </>
  );
}
