import { useRef, type ComponentPropsWithoutRef } from 'react';
import { isOnline } from '../../services/network';
import { openExternal } from '../openExternal';

type Props = Pick<
  ComponentPropsWithoutRef<'button'>,
  'children' | 'className' | 'aria-labelledby' | 'aria-describedby'
> & {
  destination: string | (() => string);
  /** Only for links that stay on screen offline. */
  available?: boolean;
};

/** A connection may return between touch and release. A fresh tap or
 * keyboard activation still works. openExternal checks again on exit. */
export function ExternalButton({ destination, available = true, ...props }: Props) {
  const pressedOffline = useRef(false);
  return (
    <button
      {...props}
      type="button"
      aria-disabled={!available || undefined}
      tabIndex={available ? undefined : -1}
      onPointerDown={() => {
        pressedOffline.current = !available || !isOnline();
      }}
      onClick={(event) => {
        if (!available || (event.detail && pressedOffline.current)) return;
        openExternal(typeof destination === 'string' ? destination : destination());
      }}
    />
  );
}
