import { useContext, useLayoutEffect, useRef, type MouseEvent, type ReactNode } from 'react';
import { GameMenuPlaceContext } from '../gameMenuPlace';
import { returnPosition } from '../returnPosition';

// Only levels, statistics and rules. A saved game can add or remove play
// buttons while away, so never index into those or restore focus to one.
const links = (menu: HTMLElement) =>
  Array.from(menu.querySelectorAll<HTMLButtonElement>('.home-chip, .home-links button'));

export function GameHomeMenu({ children }: { children: ReactNode }) {
  const origin = useContext(GameMenuPlaceContext);
  const menu = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!menu.current || !origin) return;
    const place = origin.current;
    if (place) {
      origin.current = null;
      const button = links(menu.current)[place.link];
      if (button) {
        const y = returnPosition(button, place);
        button.focus({ preventScroll: true });
        if (window.scrollY !== y) window.scrollTo(0, y);
      }
    } else if (window.scrollY > 0) {
      window.scrollTo(0, 0);
    }
  }, [origin]);

  function remember(event: MouseEvent<HTMLDivElement>) {
    if (!origin || !(event.target instanceof Element)) return;
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    const link = links(event.currentTarget).indexOf(button);
    if (link < 0) return;
    origin.current = {
      link,
      top: button.getBoundingClientRect().top,
      atStart: window.scrollY <= 0,
    };
  }

  return (
    <div className="home-actions" ref={menu} onClickCapture={remember}>
      {children}
    </div>
  );
}
