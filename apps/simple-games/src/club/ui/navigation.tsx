import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { useHardwareBackExit } from '@/ui/useHardwareBackExit';
import { watchClubEditor } from './formViewport';

interface Place {
  page: string;
  scroll: number;
  label: string;
  /** Relative to the scrolling area, independent of header wrapping. */
  top: number;
}
interface History {
  places: Place[];
  depth: number;
  page: string;
  tab?: string;
  back?: () => void;
}
interface Visit {
  history: History;
  depth: number;
  page: string;
  tab?: string;
}

const VisitContext = createContext<Visit | null>(null);

/** One listener for the entire Club stack. Even a setup page nested inside
 * an online tab can go back exactly like its visible arrow. Nothing here
 * outlives this visit to Club House. */
export function ClubNavigation({
  depth,
  page,
  tab,
  onBack,
  children,
}: Omit<Visit, 'history'> & {
  onBack: () => void;
  children: ReactNode;
}) {
  const [history] = useState<History>(() => ({ places: [], depth: 0, page: '' }));
  useHardwareBackExit(() => (history.back ?? onBack)());
  return (
    <VisitContext.Provider value={{ history, depth, page, tab }}>{children}</VisitContext.Provider>
  );
}

function label(button: HTMLButtonElement) {
  return button.dataset.clubPlace ?? button.getAttribute('aria-label') ?? button.textContent ?? '';
}

/** Match a repeated name to the row nearest its old position. Only button
 * labels count, never input text, club credentials or a DOM subtree. */
function restore(root: HTMLElement, place: Place) {
  const body = root.querySelector<HTMLElement>('.club-body')!;
  body.scrollTop = place.scroll;
  const viewport = body.getBoundingClientRect();
  let distance = Infinity;
  let nearest: HTMLButtonElement | undefined;
  for (const button of root.querySelectorAll<HTMLButtonElement>('button:enabled')) {
    if (label(button) !== place.label) continue;
    const delta = Math.abs(button.getBoundingClientRect().top - viewport.top - place.top);
    if (delta < distance) {
      nearest = button;
      distance = delta;
    }
  }
  if (nearest && body.contains(nearest)) {
    const rect = nearest.getBoundingClientRect();
    const offset =
      place.top >= viewport.height ? Math.max(0, (viewport.height - rect.height) / 2) : place.top;
    body.scrollTop += rect.top - viewport.top - offset;
  }
  return nearest;
}

export function useClubFrame(onBack: () => void, subpage: string | undefined, waiting: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const pending = useRef<Place | undefined>(undefined);
  const visit = useContext(VisitContext);
  const depth = (visit?.depth ?? 0) + Number(!!subpage);
  const page = subpage ?? visit?.page;
  const history = visit?.history;
  const tab = visit?.tab;
  useLayoutEffect(() => {
    if (ref.current) return watchClubEditor(ref.current);
  }, [depth, page, tab]);

  useLayoutEffect(() => {
    if (!history) return;
    history.back = onBack;
    return () => {
      delete history.back;
    };
  }, [history, onBack]);

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || !history || !page) return;
    const back = depth < history.depth;
    const switchTab = page === history.page && depth === history.depth && tab !== history.tab;
    const place = history.places[depth];
    const origin = back && place?.page === page ? restore(root, place) : undefined;
    pending.current = back && !origin && place?.page === page ? place : undefined;
    history.places.length = depth;
    history.depth = depth;
    history.page = page;
    history.tab = tab;

    const activeTab =
      switchTab &&
      root.querySelector<HTMLButtonElement>('.club-online-tabs [aria-selected="true"]');
    if (!origin && !back) root.querySelector<HTMLElement>('.club-body')!.scrollTop = 0;
    const target = origin ?? (activeTab || root.querySelector('h1'));
    target?.focus({ preventScroll: true });
  }, [depth, page, tab, history]);

  // A member's tables arrive after its header. Restore the pressed row
  // once, only if the user hasn't moved away while waiting.
  useLayoutEffect(() => {
    if (waiting || !pending.current) return;
    const place = pending.current;
    pending.current = undefined;
    const root = ref.current;
    if (root && document.activeElement === root.querySelector('h1'))
      restore(root, place)?.focus({ preventScroll: true });
  }, [waiting, depth, page, tab]);

  return {
    ref,
    // WebKit doesn't focus tapped buttons. Capture the actual origin while
    // it is still on screen and avoid keeping a reference to the old page.
    onClickCapture(event: MouseEvent<HTMLDivElement>) {
      if (!history || !page || !(event.target instanceof Element)) return;
      const button = event.target.closest('button');
      if (!button || button.closest('[role="dialog"], [role="alertdialog"]')) return;
      const body = event.currentTarget.querySelector<HTMLElement>('.club-body')!;
      history.places[depth] = {
        page,
        label: label(button),
        scroll: body.scrollTop,
        top: button.getBoundingClientRect().top - body.getBoundingClientRect().top,
      };
    },
    onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
      if (
        event.key !== 'Escape' ||
        !plainKey(event) ||
        event.repeat ||
        !(event.target instanceof HTMLElement) ||
        event.target.closest(
          'input, select, textarea, [contenteditable], [role="dialog"], [role="alertdialog"]',
        )
      )
        return;
      event.preventDefault();
      onBack();
    },
  };
}

function plainKey(event: KeyboardEvent) {
  return (
    !event.defaultPrevented &&
    !event.nativeEvent.isComposing &&
    event.keyCode !== 229 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.shiftKey
  );
}

/** Only the chosen tab is mounted. All three tab controls point at
 * this same region so navigation doesn't keep offscreen requests alive. */
export function ClubTabPanel({
  tab,
  children,
}: {
  tab?: 'records' | 'play' | 'ranking';
  children: ReactNode;
}) {
  if (!tab) return children;
  return (
    <div
      className="club-panel"
      role="tabpanel"
      id="club-online-panel"
      aria-labelledby={'club-online-tab-' + tab}
    >
      {children}
    </div>
  );
}

/** Manual activation: exploring other tabs must never trigger extra requests. */
function moveClubTab(event: KeyboardEvent<HTMLDivElement>) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key) || !plainKey(event)) return;
  const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const i = tabs.findIndex((tab) => tab === event.target);
  if (i < 0) return;
  event.preventDefault();
  const next =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? tabs.length - 1
        : (i + (event.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length;
  for (const [index, tab] of tabs.entries()) tab.tabIndex = index === next ? 0 : -1;
  tabs[next]?.focus();
}

/** After exploring a different tab, Tab leaves the group and Shift+Tab
 * re-enters it on the selected view. Arrows still never activate a tab. */
export const clubTabKeys = {
  onKeyDown: moveClubTab,
  onBlur(event: FocusEvent<HTMLDivElement>) {
    const group = event.currentTarget;
    if (event.relatedTarget instanceof Node && group.contains(event.relatedTarget)) return;
    for (const tab of group.querySelectorAll<HTMLButtonElement>('[role="tab"]'))
      tab.tabIndex = tab.getAttribute('aria-selected') === 'true' ? 0 : -1;
  },
};
