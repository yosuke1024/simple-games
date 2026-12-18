/**
 * Where the shared PixApps header currently lives.
 *
 * The header is ONE element for the whole page load, moved between screens
 * rather than rebuilt: `global-header.js` attaches its listeners (nav
 * dropdowns, the mobile drawer, hover handlers) when it runs, and it only
 * runs once. Re-injecting the script per screen would stack those listeners
 * and orphan the previous drawer.
 *
 * So this module owns two facts — the element, and which screen is currently
 * showing it — and reconciles them whenever either changes. Both arrive
 * asynchronously and in either order: the first screen usually mounts before
 * the header script has finished loading, and later screens mount long after.
 *
 * Module state, not DOM listeners: a slot registers and unregisters, which
 * keeps the per-mount resource cost at zero (docs/GAME_LIFECYCLE.md).
 */

/** The built header, once `global-header.js` has replaced our placeholder. */
let headerElement: HTMLElement | null = null;
/** The slot currently claiming it, if a chrome-bearing screen is mounted. */
let currentHost: HTMLElement | null = null;

// A finger can be down before either :active or focus applies. Observe only
// the first press of the visit, even if the boot chunk itself is still in
// flight. No screen owns a listener or stores the target of a press.
let hasInteracted = false;

function firstPress(): void {
  hasInteracted = true;
}

export function watchForFirstPress(): void {
  document.addEventListener('pointerdown', firstPress, {
    capture: true,
    passive: true,
    once: true,
  });
}

/** The site's window listener owns Escape while one of its menus is open. */
export function chromeMenuOpen(): boolean {
  return !!document.querySelector(
    '.global-header-drawer.open, .global-header-dropdown.open, .global-header-lang-dropdown.open',
  );
}

/**
 * The header's overlays are NOT inside the header: `global-header.js`
 * appends the mobile drawer straight to <body>, so parking the header does
 * not take the drawer with it and the CSS that hides a parked header cannot
 * reach it either. Anything left open would sit over a board that is
 * supposed to show no site chrome, so the header's surfaces are closed when
 * it leaves a screen. Class names are the landing stylesheet's, which this
 * app already depends on for the same reason chrome.css does.
 */
function closeChromeOverlays(): void {
  const drawer = document.querySelector('.global-header-drawer');
  if (drawer?.classList.contains('open')) {
    // Let the site's toggle release its focus trap as well as the scroll
    // lock. Clean up the DOM too if the script only partially loaded.
    const toggle = headerElement?.querySelector<HTMLButtonElement>('.global-header-burger');
    toggle?.click();
    toggle?.classList.remove('open');
    toggle?.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('global-header-no-scroll');
    drawer.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
  }
  document
    .querySelectorAll('.global-header-dropdown.open, .global-header-lang-dropdown.open')
    .forEach((open) => {
      open.classList.remove('open');
      open.querySelector('[aria-expanded]')?.setAttribute('aria-expanded', 'false');
    });
}

function reconcile(): void {
  if (!headerElement) return;
  // Parked at body level when no screen wants it. It is hidden there by CSS
  // (`header[data-global-header]` is display:none outside `.sg-web-chrome`),
  // so there is no flash between the script landing and a slot claiming it.
  const target = currentHost ?? document.body;
  if (headerElement.parentElement !== target) target.appendChild(headerElement);
}

/** Called once by the boot module, after the header script has run. */
export function setChromeElement(element: HTMLElement): void {
  document.removeEventListener('pointerdown', firstPress, true);
  // A slow header can arrive between pointerdown and click. Keep a button,
  // a focused search field or a scrolled list where the player left it.
  // A first visit at rest still shows the full header at the top.
  const screen = currentHost?.closest<HTMLElement>('.screen');
  const scroll = window.scrollY;
  const active = document.activeElement;
  const keepPlace =
    screen &&
    (hasInteracted ||
      scroll > 0 ||
      (active instanceof HTMLElement && active.tabIndex >= 0 && screen.contains(active)));
  headerElement = element;
  reconcile();
  if (keepPlace && currentHost) {
    screen.dataset.sgChromeAnchored = '';
    // Use an absolute offset. Some engines already anchor a scrolled list.
    window.scrollTo(0, scroll + currentHost.offsetHeight);
  }
}

/** A chrome-bearing screen mounted: show the header inside it. */
export function claimChrome(host: HTMLElement): void {
  currentHost = host;
  reconcile();
}

/**
 * A chrome-bearing screen unmounted. Guarded by identity: during a screen
 * change React runs the old cleanup before the new effect, but a stale
 * cleanup arriving later must not steal the header from the live screen.
 */
export function releaseChrome(host: HTMLElement): void {
  if (currentHost !== host) return;
  host.closest('.screen')?.removeAttribute('data-sg-chrome-anchored');
  currentHost = null;
  // Only here, not on every park: the first park happens before the header
  // has ever been on screen, and a change between two chrome-bearing screens
  // never releases — an open menu there is the user's, not a leak.
  closeChromeOverlays();
  reconcile();
}

/** Test hook. Production never forgets the element it found. */
export function resetChromeHostForTesting(): void {
  document.removeEventListener('pointerdown', firstPress, true);
  hasInteracted = false;
  headerElement = null;
  currentHost = null;
}

/** Test hook: whether the header has been handed over yet, and which one. */
export function chromeElementForTesting(): HTMLElement | null {
  return headerElement;
}
