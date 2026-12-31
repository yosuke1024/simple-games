/**
 * The app's icon set: a handful of inline SVGs so every platform draws the
 * same glyphs (text arrows and dingbats render differently per OS webview).
 *
 * All icons share one voice: 24-unit grid, 1.75 stroke, round caps. They size
 * with the surrounding font-size (1em) so existing icon slots keep working.
 * Decorative by default (aria-hidden); a labelled parent button names them.
 *
 * App-local on purpose — promote to packages/brand only when a second title
 * actually needs them.
 */
import type { ReactNode, SVGProps } from 'react';

function Icon({ children, ...props }: { children: ReactNode } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

export function IconBack(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="M19 12H5" />
      <path d="m12 19-7-7 7-7" />
    </Icon>
  );
}

export function IconIndex() {
  return (
    <Icon>
      <path d="M8 5h13M8 12h13M8 19h13M3 5h.2M3 12h.2M3 19h.2" />
    </Icon>
  );
}

export function IconTop() {
  return (
    <Icon>
      <path d="M5 4h14M5 15l7-7 7 7M12 8v13" />
    </Icon>
  );
}

export function IconRetry(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="M23 4v6h-6" />
      <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
    </Icon>
  );
}

export function IconUndo(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="m9 14-5-5 5-5" />
      <path d="M20 20v-7a4 4 0 0 0-4-4H4" />
    </Icon>
  );
}

export function IconHint(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="M9 18h6" />
      <path d="M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.7 10.7c.6.5 1 1.2 1.2 2l.1.8h4.8l.1-.8c.2-.8.6-1.5 1.2-2A6 6 0 0 0 12 3z" />
    </Icon>
  );
}

export function IconAdd(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </Icon>
  );
}

export function IconGrid(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </Icon>
  );
}

export function IconCalendar(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4" />
      <path d="M8 3v4" />
      <path d="M3 11h18" />
    </Icon>
  );
}

export function IconChart(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="M18 20V10" />
      <path d="M12 20V4" />
      <path d="M6 20v-6" />
    </Icon>
  );
}

export function IconGear(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </Icon>
  );
}

export function IconSearch(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.6-3.6" />
    </Icon>
  );
}

export function IconChevronLeft(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="m15 18-6-6 6-6" />
    </Icon>
  );
}

export function IconChevronRight(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="m9 18 6-6-6-6" />
    </Icon>
  );
}

export function IconFirst(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="M5 5v14m13-13-6 6 6 6" />
    </Icon>
  );
}

export function IconLast(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="M19 5v14M6 6l6 6-6 6" />
    </Icon>
  );
}

/** Leaves the app: the arrow out of a box, never the chevron of in-app navigation. */
export function IconExternal(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="M14 4h6v6" />
      <path d="m20 4-9 9" />
      <path d="M19 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4" />
    </Icon>
  );
}

export function IconClose(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </Icon>
  );
}

export function IconCheck(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="M20 6 9 17l-5-5" />
    </Icon>
  );
}

export function IconLanguage() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="9.5" />
      <ellipse cx="12" cy="12" rx="4" ry="9.5" />
      <path d="M2.5 12h19" />
    </Icon>
  );
}

export function IconTheme() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 2.5a9.5 9.5 0 0 1 0 19Z" fill="currentColor" />
    </Icon>
  );
}

export function IconSound() {
  return (
    <Icon>
      <path d="M3 9h4l5-4v14l-5-4H3zM16 8.5a5 5 0 0 1 0 7M19 5.5a9.4 9.4 0 0 1 0 13" />
    </Icon>
  );
}

export function IconVibration() {
  return (
    <Icon>
      <rect x="7" y="3" width="10" height="18" rx="2" />
      <path d="M4 8v8M20 8v8M1 10.5v3M23 10.5v3" />
    </Icon>
  );
}

export function IconMotion() {
  return (
    <Icon>
      <circle cx="15" cy="12" r="6.5" />
      <path d="M3 7h3m-5 5h4m-2 5h3" />
    </Icon>
  );
}

export function IconAdjust() {
  return (
    <Icon>
      <path d="M3 7h4m5 0h9M3 17h9m5 0h4" />
      <circle cx="9.5" cy="7" r="2.5" />
      <circle cx="14.5" cy="17" r="2.5" />
    </Icon>
  );
}

export function IconBackup() {
  return (
    <Icon>
      <rect x="3" y="4" width="18" height="5" rx="1.5" />
      <path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4" />
    </Icon>
  );
}

export function IconTrash() {
  return (
    <Icon>
      <path d="M3 6h18M9 6V3h6v3M5.5 6l1 15h11l1-15M10 10v7m4-7v7" />
    </Icon>
  );
}

/**
 * Favourite: the one mark a pinned item wears in every app anyone has used,
 * which is why it is a star and not a nicer idea of our own. Outlined means
 * "not pinned" and filled means "pinned", so the same glyph says both — but
 * it never says it alone: every control that uses it carries a text label or
 * `aria-pressed` beside it (issue #109).
 */
export function IconStar({
  filled = false,
  ...props
}: { filled?: boolean } & SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path
        d="M12 3 14.12 9.09 20.56 9.22 15.42 13.11 17.29 19.28 12 15.6 6.71 19.28 8.58 13.11 3.44 9.22 9.88 9.09Z"
        fill={filled ? 'currentColor' : 'none'}
      />
    </Icon>
  );
}

/**
 * Share: a link leaving the device. The arrow out of an open box is the one
 * share mark both platforms' users read the same way — Android's three-node
 * graph means nothing on iOS, and iOS's own glyph is a system asset we may
 * not draw.
 */
export function IconShare(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="M12 15V3" />
      <path d="m8 7 4-4 4 4" />
      <path d="M20 14v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-5" />
    </Icon>
  );
}

/**
 * Club House: two people, one behind the other — the people you play with,
 * not a building (a house reads as "go home") and not a count of anyone.
 */
export function IconPeople(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M15.5 4.8a3.5 3.5 0 0 1 0 6.4" />
      <path d="M18 14.3a6.5 6.5 0 0 1 3.5 5.7" />
    </Icon>
  );
}

/**
 * Find nearby opponents: a point sending out to either side — "someone close
 * by", whichever radio carries it. Not the Bluetooth or Wi-Fi marks: the
 * feature is either one, and both are somebody else's logos.
 */
export function IconNearby(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="1.75" />
      <path d="M8.46 8.46a5 5 0 0 0 0 7.08" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.08" />
      <path d="M5.64 5.64a9 9 0 0 0 0 12.72" />
      <path d="M18.36 5.64a9 9 0 0 1 0 12.72" />
    </Icon>
  );
}

/**
 * Add to Home Screen (issue #110): a rounded tile standing in for an app
 * icon, with a plus inside it. Every launcher's own "add to home screen"
 * reaches for this exact picture, so it is the one glyph that reads as
 * itself without a caption.
 */
export function IconAddToHome(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M12 9v6" />
      <path d="M9 12h6" />
    </Icon>
  );
}

/** Collection headings use the same quiet line weight as the app controls. */
export function IconLogic(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M12 3v18M3 12h18M6.5 6l1-.5V9M15 15.5c0-1 3-1 3 .5 0 1-3 1.5-3 3h3" />
    </Icon>
  );
}

export function IconCards(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="m7 17-2 .5a2 2 0 0 1-2.4-1.4L.8 7.5a2 2 0 0 1 1.5-2.4L7 4" />
      <rect x="7" y="3" width="14" height="18" rx="2" />
      <path d="m14 7 3 5-3 5-3-5z" />
    </Icon>
  );
}

export function IconPuzzle(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="M4 4h5a3 3 0 1 1 6 0h5v5a3 3 0 1 0 0 6v5h-5a3 3 0 1 0-6 0H4v-5a3 3 0 1 1 0-6z" />
    </Icon>
  );
}

export function IconBoard(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="M4 10H3v11h18v-5M3 15h7M8 10v11M3 10h7" />
      <circle cx="16" cy="5" r="3" />
      <path d="M14 8v3l-2 4h8l-2-4V8" />
    </Icon>
  );
}

export function IconGamepad(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="M7 6h10c2 0 3 2 3.5 4l1 7c.3 2-2 3-3.5 1l-2-3H8l-2 3c-1.5 2-3.8 1-3.5-1l1-7C4 8 5 6 7 6Z" />
      <path d="M7 9v4M5 11h4M16 10h.01M18 12h.01" />
    </Icon>
  );
}

export function IconPencil(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="m4 15-1 6 6-1L21 8a2 2 0 0 0 0-3l-2-2a2 2 0 0 0-3 0ZM14 5l5 5M4 15l5 5" />
    </Icon>
  );
}

export function IconErase(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="m3 12 6-7h11v14H9Z" />
      <path d="m11 9 6 6m0-6-6 6" />
    </Icon>
  );
}

export function IconHistory(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="M3 4v5h5M3.5 9a9 9 0 1 1 .5 7M12 7v5l3 2" />
    </Icon>
  );
}
