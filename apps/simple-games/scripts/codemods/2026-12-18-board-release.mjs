/**
 * A short swipe can end before another pointermove reaches the page.
 * Reuse only the grid maths. Each game still decides how to finish or
 * cancel its own gesture (docs/ARCHITECTURE.md, pointer contract).
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

for (const [id, name] of [
  ['bridges', 'BridgesBoard'],
  ['box-regions', 'BoxRegionsBoard'],
  ['number-path', 'NumberPathBoard'],
  ['shape-regions', 'ShapeRegionsBoard'],
  ['crown-grid', 'CrownGridBoard'],
  ['nonogram', 'NonoBoard'],
]) {
  const file = new URL(
    '../../src/games/' + id + '/ui/components/' + name + '.tsx',
    import.meta.url,
  );
  let s = readFileSync(file, 'utf8');
  if (s.includes('onLostPointerCapture=')) continue;
  const active = id === 'bridges' ? 'dragRef' : 'strokeRef';
  s = s
    .replace(
      /(onPointerDown = useCallback\(\s*\(event: PointerEvent<HTMLButtonElement>, \w+: number\) => \{\n)( +)/,
      (_, start, space) =>
        start +
        space +
        '// A second touch must not take over the first stroke.\n' +
        space +
        'if (!event.isPrimary && ' +
        active +
        '.current && ' +
        active +
        '.current.pointerId !== event.pointerId) return;\n' +
        space,
    )
    .replace(
      /^(\s*)onPointerCancel=\{(on\w+)\}/m,
      '$1onPointerCancel={$2}\n$1onLostPointerCapture={$2}',
    );
  if (id === 'bridges') {
    s = s.replace(
      '        if (!drag.started) return;\n        const over = islandAt(drag.rect, event.clientX, event.clientY);',
      '        const over = islandAt(drag.rect, event.clientX, event.clientY);\n' +
        '        if (!drag.started && (over === drag.origin || over === null)) return;\n' +
        '        handledRef.current = drag.origin;',
    );
  } else if (id === 'box-regions') {
    s = s
      .replace('  readonly pointerId: number;', '$&\n  readonly x: number;\n  readonly y: number;')
      .replace(
        '      pointerId: event.pointerId,',
        '$&\n      x: event.clientX,\n      y: event.clientY,',
      )
      .replace(
        '      if (!stroke.started) return;\n      const to =',
        '      // A stationary tap near a boundary belongs to the button that received it.\n      if (!stroke.started && Math.hypot(stroke.x - event.clientX, stroke.y - event.clientY) < 4) return;\n      const to =',
      )
      .replace(
        '      onDraw(stroke.origin, to);',
        '      if (!stroke.started && to === stroke.origin) return;\n      handledRef.current = stroke.origin;\n      onDraw(stroke.origin, to);',
      );
  } else {
    const square = id === 'nonogram' || id === 'crown-grid';
    s = s
      .replace(/\/\*\*\n \* How finely one pointer[^]*?const STROKE_SAMPLES_PER_CELL = 2;\n\n/, '')
      .replace(
        / {2}\/\*\*\n {3}\* Every cell the straight line[^]*?\n {2}const cellsBetween = useCallback\([^]*?\n {2}\);\n\n/,
        '',
      )
      .replace(
        'import { useSettings }',
        "import { cellsBetween } from '@/ui/boards/cellsBetween';\nimport { useSettings }",
      )
      .replace(
        'cellsBetween(stroke.rect,',
        'cellsBetween(' + (square ? 'size, size, ' : 'width, height, ') + 'stroke.rect,',
      )
      .replace('[cellsBetween, ', square ? '[size, ' : '[width, height, ');
    const start = s.indexOf('  const onCellsPointerEnd = useCallback(');
    const end = s.indexOf('  }, []);', start);
    assert(start > 0 && end > start);
    const endBody = s
      .slice(start, end)
      .replace(
        '    strokeRef.current = null;',
        '    // Only an actual release carries one last sample. Never draw on cancel.\n' +
          "    if (event.type === 'pointerup' && (stroke.x !== event.clientX || stroke.y !== event.clientY)) {\n      onCellsPointerMove(event);\n    }\n    strokeRef.current = null;",
      )
      .replace(
        "if (event.type === 'pointercancel') swallowMenuRef.current = false;",
        "if (event.type !== 'pointerup') {\n      clearTimer();\n      swallowMenuRef.current = false;\n    }",
      );
    s =
      s.slice(0, start) +
      endBody +
      '  }, [' +
      (id === 'nonogram' ? 'clearTimer, ' : '') +
      'onCellsPointerMove]);' +
      s.slice(end + '  }, []);'.length);
    assert(s.includes('import { cellsBetween }') && !s.includes('STROKE_SAMPLES'));
  }
  assert(s.includes('if (!event.isPrimary') && s.includes('onLostPointerCapture='));
  if (!process.argv.includes('--check')) writeFileSync(file, s);
  console.log(id);
}
