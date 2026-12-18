/** One controlling pointer per board; share capture, release and lost keyup
 * handling. Each game's mapping to its own coordinates stays in the board. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';
for (const [game, component] of [
  ['brick-breaker', 'BrickBoard'],
  ['sky-fighter', 'SkyBoard'],
  ['bubble-pop', 'BubbleBoard'],
]) {
  const path = new URL(
    '../../src/games/' + game + '/ui/components/' + component + '.tsx',
    import.meta.url,
  );
  const source = readFileSync(path, 'utf8');
  if (source.includes('useBoardDrag(')) continue;
  if (source.includes('useCanvasDrag(')) {
    if (!process.argv.includes('--check'))
      writeFileSync(path, source.replaceAll('useCanvasDrag', 'useBoardDrag'));
    continue;
  }
  const bubble = game === 'bubble-pop';
  let next = source
    .replace(
      /^import /m,
      "import { useBoardDrag } from '@/ui/boards/useBoardDrag';\n" +
        (bubble ? '' : "import { useSteeringKeys } from '@/ui/boards/useSteeringKeys';\n") +
        'import ',
    )
    .replace(
      / {6}(?:\/\/ Capture is an improvement[\s\S]*?)?try \{\n {8}event.currentTarget.setPointerCapture\(event.pointerId\);[\s\S]*?\n {6}\}\n/,
      '',
    )
    .replace(
      /onPointerDown=\{onPointerDown\}\s+onPointerMove=\{onPointerMove\}\s+onPointerUp=\{\w+\}\s+onPointerCancel=\{\w+\}/,
      '{...drag}',
    );
  if (!bubble) {
    const start = next.indexOf('  // Keyboard play');
    const end = next.indexOf('  useEffect(() => {\n    // The status row', start);
    assert(start > 0 && end > start);
    next =
      next.slice(0, start) +
      '  const drag = useBoardDrag(onPointerDown,onPointerMove,onPointerUp,onPointerUp);\n\n' +
      next.slice(end);
    next = next.replace(/ {2}const keysRef = useRef\(\{ left: false, right: false.*\n/, '');
    if (game === 'brick-breaker') {
      next = next.replace(
        '  const launch = useCallback',
        '  const wake = useCallback(() => { if (!endedRef.current) wakeRef.current?.(); }, []);\n  const keysRef = useSteeringKeys(false, wake);\n\n  const launch = useCallback',
      );
    } else
      next = next.replace(
        '  const resumeRef =',
        '  const keysRef = useSteeringKeys(true, undefined, rewardOptions === null);\n  const resumeRef =',
      );
  } else
    next = next.replace(
      '  const onSwap = useCallback',
      '  const drag = useBoardDrag(onPointerDown,onPointerMove,endDrag,cancelDrag);\n\n  const onSwap = useCallback',
    );
  assert(
    next.includes('const drag = useBoardDrag(') &&
      next.includes('{...drag}') &&
      !next.includes('.setPointerCapture('),
  );
  if (!process.argv.includes('--check')) writeFileSync(path, next);
  console.log(game);
}
