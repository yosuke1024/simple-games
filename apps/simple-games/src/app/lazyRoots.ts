/**
 * One stable wrapper per available game. A React.lazy boundary that shows
 * its fallback can hold back even a local, already loaded game for ~300 ms.
 * Render on import completion instead. The cache keeps only code, never
 * a mounted game, its props or a player's records.
 */
import { createElement, useEffect, useRef, useState, type ComponentType } from 'react';
import { GameLoadingFallback } from '../ui/components/GameLoadingFallback';
import { GameMenuPlaceContext, type GameMenuPlace } from '../ui/gameMenuPlace';
import { findAvailableGame } from './gameChannel';
import type { GameDefinition, GameId, GameRootProps } from './registry';

type Root = ComponentType<GameRootProps>;
type Loaded = { default: Root };
const cache = new Map<GameId, Root>();

function deferredRoot(load: GameDefinition['loadRoot']): Root {
  let pending: Promise<Loaded> | undefined;
  let ready: Loaded | undefined;

  return function GameRoot(props: GameRootProps) {
    const menuPlace = useRef<GameMenuPlace | null>(null);
    const [result, setResult] = useState<Loaded | { error: unknown } | undefined>(() => ready);

    useEffect(() => {
      if (result) return;
      let active = true;
      // Reopening while a load is in flight (including StrictMode's second
      // mount) joins it. A failure may be retried on the next visit.
      pending ??= load();
      void pending.then(
        (module) => {
          ready = module;
          if (active) setResult(module);
        },
        (error: unknown) => {
          pending = undefined;
          if (active) setResult({ error });
        },
      );
      return () => {
        active = false;
      };
    }, [result]);

    if (!result) return createElement(GameLoadingFallback, { onExit: props.onExit });
    if ('error' in result) throw result.error;
    return createElement(
      GameMenuPlaceContext.Provider,
      { value: menuPlace },
      createElement(result.default, props),
    );
  };
}

export function getLazyRoot(id: GameId): Root | null {
  const game = findAvailableGame(id);
  if (!game) return null;
  const cached = cache.get(id);
  if (cached) return cached;
  const created = deferredRoot(game.loadRoot);
  cache.set(id, created);
  return created;
}

/** A retry gets a fresh loader even if the previous root failed to render. */
export function resetLazyRoot(id: GameId): void {
  cache.delete(id);
}
