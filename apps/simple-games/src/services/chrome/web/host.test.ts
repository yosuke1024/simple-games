/**
 * The header is one element for the whole page load, moved between screens.
 * These are the moves that have to hold: it never appears twice, it survives
 * a screen change, and a stale cleanup cannot steal it from the live screen.
 *
 * Why that last one matters: React runs the previous screen's cleanup before
 * the next screen's effect only within one commit. Nothing guarantees the
 * order across a StrictMode double-invoke, so `releaseChrome` is guarded by
 * identity rather than trusting the sequence.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  claimChrome,
  chromeMenuOpen,
  releaseChrome,
  resetChromeHostForTesting,
  setChromeElement,
  watchForFirstPress,
} from './host';

function makeHeader(): HTMLElement {
  const header = document.createElement('header');
  header.setAttribute('data-global-header', 'true');
  return header;
}

function makeHost(): HTMLDivElement {
  const host = document.createElement('div');
  host.className = 'sg-web-chrome';
  document.body.appendChild(host);
  return host;
}

beforeEach(() => {
  resetChromeHostForTesting();
  document.body.replaceChildren();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetChromeHostForTesting();
  document.body.replaceChildren();
  document.body.classList.remove('global-header-no-scroll');
});

describe('chrome host', () => {
  it('parks the header at body level until a screen claims it', () => {
    const header = makeHeader();
    setChromeElement(header);
    // Parked, not hidden by an attribute: styles.css hides
    // `header[data-global-header]` outside `.sg-web-chrome`, so there is no
    // flash between the script landing and the first claim.
    expect(header.parentElement).toBe(document.body);
  });

  it('moves the header into a screen that claims it', () => {
    const header = makeHeader();
    const host = makeHost();
    setChromeElement(header);
    claimChrome(host);
    expect(header.parentElement).toBe(host);
  });

  it('adopts the header when it arrives after the screen mounted', () => {
    // The common case on a first visit: the home screen renders long before
    // the header script has finished loading.
    const host = makeHost();
    claimChrome(host);
    const header = makeHeader();
    setChromeElement(header);
    expect(header.parentElement).toBe(host);
  });

  it('inserts a late header above an active search without moving the field', () => {
    const screen = document.createElement('div');
    screen.className = 'screen';
    const host = makeHost();
    const field = document.createElement('input');
    screen.append(host, field);
    document.body.append(screen);
    Object.defineProperty(host, 'offsetHeight', { value: 48 });
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    claimChrome(host);
    field.focus();
    setChromeElement(makeHeader());
    expect(field).toHaveFocus();
    expect(screen).toHaveAttribute('data-sg-chrome-anchored');
    expect(scroll).toHaveBeenCalledWith(0, 48);
    releaseChrome(host);
    expect(screen).not.toHaveAttribute('data-sg-chrome-anchored');
    claimChrome(host);
    expect(scroll).toHaveBeenCalledTimes(1);
  });

  it('keeps a touch target still before it has focus or active styling', () => {
    const screen = document.createElement('div');
    screen.className = 'screen';
    const host = makeHost();
    const button = document.createElement('button');
    screen.append(host, button);
    document.body.append(screen);
    Object.defineProperty(host, 'offsetHeight', { value: 48 });
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    watchForFirstPress();
    claimChrome(host);
    button.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(button).not.toHaveFocus();
    setChromeElement(makeHeader());
    expect(scroll).toHaveBeenCalledWith(0, 48);
    expect(screen).toHaveAttribute('data-sg-chrome-anchored');
  });

  it('keeps a scrolled list at the same reading position and leaves the first visit alone', () => {
    const screen = document.createElement('div');
    screen.className = 'screen';
    const host = makeHost();
    screen.append(host);
    document.body.append(screen);
    const title = document.createElement('header');
    title.tabIndex = -1;
    screen.append(title);
    title.focus();
    Object.defineProperty(host, 'offsetHeight', { value: 64 });
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    claimChrome(host);
    setChromeElement(makeHeader());
    expect(scroll).not.toHaveBeenCalled();
    releaseChrome(host);
    resetChromeHostForTesting();
    vi.stubGlobal('scrollY', 145);
    claimChrome(host);
    setChromeElement(makeHeader());
    expect(scroll).toHaveBeenCalledWith(0, 209);
  });

  it('hands the header to the next screen without duplicating it', () => {
    const header = makeHeader();
    const first = makeHost();
    const second = makeHost();
    setChromeElement(header);

    claimChrome(first);
    // A screen change: the outgoing screen releases, the incoming one claims.
    releaseChrome(first);
    claimChrome(second);

    expect(header.parentElement).toBe(second);
    expect(document.querySelectorAll('header[data-global-header]')).toHaveLength(1);
  });

  it('ignores a release from a screen that no longer holds the header', () => {
    const header = makeHeader();
    const first = makeHost();
    const second = makeHost();
    setChromeElement(header);

    claimChrome(first);
    claimChrome(second);
    // Late cleanup from the screen that already handed it over.
    releaseChrome(first);

    expect(header.parentElement).toBe(second);
  });

  it('parks the header again when the last screen releases it', () => {
    const header = makeHeader();
    const host = makeHost();
    setChromeElement(header);
    claimChrome(host);
    releaseChrome(host);
    expect(header.parentElement).toBe(document.body);
  });

  it('closes the header’s overlays when it leaves the screen', () => {
    // The drawer is appended to <body> by global-header.js, so parking the
    // header neither moves nor hides it. Left open it would cover a board.
    const header = makeHeader();
    const host = makeHost();
    const drawer = document.createElement('div');
    drawer.className = 'global-header-drawer open';
    const toggle = document.createElement('button');
    toggle.className = 'global-header-burger open';
    toggle.setAttribute('aria-expanded', 'true');
    header.appendChild(toggle);
    document.body.classList.add('global-header-no-scroll');
    document.body.appendChild(drawer);
    const dropdown = document.createElement('div');
    dropdown.className = 'global-header-dropdown open';
    header.appendChild(dropdown);

    setChromeElement(header);
    claimChrome(host);
    releaseChrome(host);

    expect(drawer.classList.contains('open')).toBe(false);
    expect(drawer.getAttribute('aria-hidden')).toBe('true');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).not.toHaveClass('open');
    expect(document.body).not.toHaveClass('global-header-no-scroll');
    expect(dropdown.classList.contains('open')).toBe(false);
  });

  it('leaves the overlays alone while a screen still shows the header', () => {
    const header = makeHeader();
    const first = makeHost();
    const second = makeHost();
    const drawer = document.createElement('div');
    drawer.className = 'global-header-drawer open';
    document.body.appendChild(drawer);

    setChromeElement(header);
    claimChrome(first);
    // Screen change between two chrome-bearing screens: the header never
    // parks, so an open menu is the user's, not a leak.
    claimChrome(second);

    expect(drawer.classList.contains('open')).toBe(true);
    expect(chromeMenuOpen()).toBe(true);
    releaseChrome(second);
    expect(chromeMenuOpen()).toBe(false);
  });
});
