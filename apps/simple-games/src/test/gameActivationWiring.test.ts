import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { GAMES } from '@/app/registry';

// Put the guard outside the content and dialogs. A single key can cause
// a focus transfer to a different button or open a confirmation.
it.each(GAMES)('$id treats holding an activation key as one press', ({ id }) => {
  const source = readFileSync(resolve('src/games', id, 'ui/screens/GameScreen.tsx'), 'utf8');
  expect(source).toMatch(
    /import \{ [^}]*preventRepeatActivation[^}]* \} from '@\/ui\/useGameKeys'/,
  );
  expect(source).toMatch(
    /className=(?:"screen game-screen[^"]*"|\{[^}]*screen game-screen[^}]*\})[^>]*onKeyDownCapture=\{preventRepeatActivation\}/,
  );
});
