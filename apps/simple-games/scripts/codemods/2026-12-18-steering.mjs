/** Share press identity and lifetime. The mappings and the distance for a
 * single tap still belong to the game. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

for (const id of ['invaders', 'paddle-rally']) {
  const file = new URL('../../src/games/' + id + '/ui/screens/GameScreen.tsx', import.meta.url);
  const source = readFileSync(file, 'utf8');
  if (source.includes('useHeldDirection')) continue;
  let next = "import { useHeldDirection } from '@/ui/boards/useHeldDirection';\n" + source;
  if (id === 'invaders') {
    next = next
      .replace("import { useEffect } from 'react';\n", '')
      .replace(
        / {2}const active = [\s\S]+?\n {2}useGameKeys\(/,
        "  const {hold, release} = useHeldDirection(session?.status === 'running', steer);\n  useGameKeys(",
      )
      .replace(
        "if (session?.status === 'running') steer(direction);",
        "if (session?.status === 'running') {\n          if (!event.repeat) hold(event.code || event.key.toLowerCase(), direction);\n        }",
      )
      .replace(
        'steer(direction);\n                if (!running) aim',
        'if (running) hold(event.pointerId,direction);\n                else aim',
      )
      .replaceAll('() => steer(0)', '(event) => release(event.pointerId)');
    assert(!next.includes('steer(') && next.includes('else aim('));
  } else {
    next = next
      .replace('import { useCallback, useEffect,', 'import { useEffect,')
      .replace(
        / {2}\/\/ The last direction still held [\s\S]*? {2}const pointerRef/,
        '  const pointerRef',
      )
      .replace(
        '  useGameKeys((event)',
        '  const {direction,hold,release,clear}=useHeldDirection(running);\n  useGameKeys((event)',
      )
      .replaceAll('hold(key, ', 'if (!event.repeat) hold(event.code || key, ')
      .replace(
        / {2}useEffect\(\(\) => \{\n {4}if \(!running\) return;\n {4}const active = held.current;[\s\S]*?\[running, release\]\);\n/,
        '',
      )
      .replace('    const inputs = held.current;\n', '')
      .replace('inputs[inputs.length - 1]?.direction ?? 0', 'direction.current')
      .replace('inputs.length = 0;', 'clear();')
      .replace(
        'session?.serving, advanceFrame]',
        'session?.serving, advanceFrame, direction, clear]',
      )
      .replace(/\n {18}onKeyDown=\{\(event\) => \{\n {20}if \(event.repeat[^\n]+\n {18}\}\}/, '')
      .replace(
        'event.currentTarget.setPointerCapture(event.pointerId);',
        'event.currentTarget.setPointerCapture?.(event.pointerId);',
      );
    assert(
      !next.includes('held.current') &&
        !next.includes('inputs') &&
        next.includes('direction.current'),
    );
  }
  assert(next.includes('hold(event.code') && next.includes('release(event.pointerId)'));
  if (!process.argv.includes('--check')) writeFileSync(file, next);
  console.log(id);
}
