import { afterEach, describe, expect, it, vi } from 'vitest';
import { placeAtDoor, restoreCollectionPlace, tilePlace } from './collectionPlace';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  document.documentElement.style.removeProperty('scroll-padding-top');
  document.documentElement.style.removeProperty('scroll-padding-bottom');
});

describe('returning to a game in the collection', () => {
  function visit(start: number, end: number, scroll = 0) {
    const root = document.documentElement;
    root.style.scrollPaddingTop = '24px';
    root.style.scrollPaddingBottom = '116px';
    vi.stubGlobal('innerHeight', 640);
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    vi.stubGlobal('scrollY', scroll);
    const section = document.createElement('nav');
    section.className = 'game-sections';
    const tile = document.createElement('button');
    tile.dataset.gameId = 'sudoku';
    section.appendChild(tile);
    document.body.appendChild(section);
    vi.spyOn(tile, 'getBoundingClientRect')
      .mockReturnValueOnce(new DOMRect(10, start, 120, 140))
      .mockReturnValue(new DOMRect(10, end, 120, 140));
    const place = tilePlace('sudoku', tile);
    const recent = section.cloneNode(true) as HTMLElement;
    recent.className = 'game-recent';
    section.before(recent);
    vi.stubGlobal('scrollY', 0);
    restoreCollectionPlace(place, null, null);
    expect(tile).toHaveFocus();
    return scrollTo;
  }

  it('keeps the top visible when the same tile still fits', () => {
    expect(visit(200, 300)).not.toHaveBeenCalled();
  });

  it('clears the anchor when a new recent row would put a tile underneath it', () => {
    expect(visit(400, 500)).toHaveBeenCalledWith(0, 116);
  });

  it('keeps a scrolled tile in place', () => {
    expect(visit(200, 800, 500)).toHaveBeenCalledWith(0, 600);
  });

  it('keeps the top edge clear of the notch', () => {
    expect(visit(-50, 800, 750)).toHaveBeenCalledWith(0, 776);
  });
});

it('restores a Club action after membership changes, falling back to its heading', () => {
  const a = { endpoint: 'https://a.example' };
  const b = { endpoint: 'https://b.example' };
  const heading = document.createElement('button');
  heading.setAttribute('aria-controls', 'home-club-doors');
  const first = document.createElement('button');
  first.dataset.homeDoor = 'play';
  const second = first.cloneNode() as HTMLElement;
  const rows = document.createElement('div');
  rows.append(first, second);
  document.body.append(heading, rows);
  const place = placeAtDoor('play', [a, b], b.endpoint)!;
  expect(place).not.toBeNull();
  restoreCollectionPlace(place, null, null, [b, a]);
  expect(first).toHaveFocus();
  restoreCollectionPlace(place, null, null, [a]);
  expect(heading).toHaveFocus();
  rows.hidden = true;
  first.focus();
  restoreCollectionPlace(place, null, null, [a, b]);
  expect(heading).toHaveFocus();
});
