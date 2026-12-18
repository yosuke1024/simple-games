/**
 * The bootstrap's two promises: nothing is requested while offline, and the
 * header's placeholder exists before the script that looks for it.
 *
 * That second one is not a style point. Without the placeholder,
 * global-header.js falls back to `document.querySelector('nav')` and replaces
 * whatever it finds — on the collection home that is the "recently played"
 * nav, so getting the order wrong would delete part of the game list.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as network from '../../network';
import { initWebChrome } from './boot';
import { chromeElementForTesting, resetChromeHostForTesting } from './host';

beforeEach(() => {
  resetChromeHostForTesting();
  document.head.replaceChildren();
  document.body.replaceChildren();
});

afterEach(() => {
  vi.restoreAllMocks();
  resetChromeHostForTesting();
  document.documentElement.lang = 'en';
  document.head.replaceChildren();
  document.body.replaceChildren();
});

describe('initWebChrome', () => {
  it('requests nothing while offline, and does not retry', () => {
    vi.spyOn(network, 'isOnline').mockReturnValue(false);
    initWebChrome('en');
    expect(document.querySelector('script[src="/global-header.js"]')).toBeNull();
    expect(document.querySelector('link[href="/global-header.css"]')).toBeNull();
    expect(document.getElementById('global-header')).toBeNull();
  });

  it('creates the placeholder before appending the script', () => {
    vi.spyOn(network, 'isOnline').mockReturnValue(true);
    initWebChrome('en');

    const placeholder = document.getElementById('global-header');
    const script = document.querySelector('script[src="/global-header.js"]');
    expect(placeholder).not.toBeNull();
    expect(script).not.toBeNull();
    // Document order stands in for execution order: both are appended to
    // body, and the script cannot run before an element that precedes it.
    expect(placeholder!.compareDocumentPosition(script!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('does not hand over the header until the site stylesheet has loaded', () => {
    // A CSS request that fails while the script succeeds would otherwise put
    // raw unstyled navigation on screen — the local stylesheet positions the
    // header but does not style it. The promise is "no header at all".
    vi.spyOn(network, 'isOnline').mockReturnValue(true);
    initWebChrome('en');

    const header = document.createElement('header');
    header.setAttribute('data-global-header', 'true');
    document.body.appendChild(header);
    document.querySelector('script[src="/global-header.js"]')!.dispatchEvent(new Event('load'));

    // Script done, stylesheet still outstanding: the header stays parked.
    expect(header.parentElement).toBe(document.body);

    document.querySelector('link[href="/global-header.css"]')!.dispatchEvent(new Event('load'));
    // Still body, because no screen has claimed it — but now it is publishable.
    expect(header.parentElement).toBe(document.body);
    expect(chromeElementForTesting()).toBe(header);
  });

  it('never hands over the header when the stylesheet fails', () => {
    vi.spyOn(network, 'isOnline').mockReturnValue(true);
    initWebChrome('en');

    const header = document.createElement('header');
    header.setAttribute('data-global-header', 'true');
    document.body.appendChild(header);
    document.querySelector('link[href="/global-header.css"]')!.dispatchEvent(new Event('error'));
    document.querySelector('script[src="/global-header.js"]')!.dispatchEvent(new Event('load'));

    expect(chromeElementForTesting()).toBeNull();
  });

  it('declares exactly one locale so the header shows no language switcher', () => {
    vi.spyOn(network, 'isOnline').mockReturnValue(true);
    initWebChrome('ja');
    const config = document.getElementById('pixapps-page-config');
    expect(JSON.parse(config!.textContent!)).toMatchObject({
      supportedLocales: ['ja'],
      defaultLocale: 'ja',
    });
  });

  it('falls back to English for locales the site does not have', () => {
    vi.spyOn(network, 'isOnline').mockReturnValue(true);
    initWebChrome('de');
    const config = document.getElementById('pixapps-page-config');
    expect(JSON.parse(config!.textContent!).supportedLocales).toEqual(['en']);
  });

  it('keeps the latest app language and gives the full-screen drawer a touch exit', () => {
    vi.spyOn(network, 'isOnline').mockReturnValue(true);
    initWebChrome('de');
    const app = document.createElement('div');
    app.id = 'root';
    app.lang = 'fr'; // The player changed language while the script was loading.
    const header = document.createElement('header');
    header.dataset.globalHeader = 'true';
    const toggle = document.createElement('button');
    toggle.className = 'global-header-burger';
    header.appendChild(toggle);
    const drawer = document.createElement('div');
    drawer.className = 'global-header-drawer open';
    toggle.onclick = () => drawer.classList.remove('open');
    document.body.append(app, header, drawer);
    document.documentElement.lang = 'en'; // The site script assumes it owns the page.
    document.querySelector('script[src="/global-header.js"]')!.dispatchEvent(new Event('load'));
    expect(document.documentElement.lang).toBe('fr');
    expect(header.lang).toBe('en');
    expect(drawer.lang).toBe('en');
    const close = drawer.querySelector('button')!;
    expect(close).toHaveAccessibleName('Close');
    close.click();
    expect(drawer).not.toHaveClass('open');
  });

  it('is safe to call twice (nothing is injected a second time)', () => {
    vi.spyOn(network, 'isOnline').mockReturnValue(true);
    initWebChrome('en');
    initWebChrome('en');
    expect(document.querySelectorAll('script[src="/global-header.js"]')).toHaveLength(1);
    expect(document.querySelectorAll('link[href="/global-header.css"]')).toHaveLength(1);
    expect(document.querySelectorAll('#global-header')).toHaveLength(1);
    expect(document.querySelectorAll('#pixapps-page-config')).toHaveLength(1);
  });
});
