/** Give the binary and region boards one Tab entry. Shift + arrows maps
 * to the exact same moves, preview and undo boundary as a region drag. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

for (const [id, name] of [
  ['binary-balance', 'BinaryBalanceBoard'],
  ['takuzu', 'TakuzuBoard'],
  ['shape-regions', 'ShapeRegionsBoard'],
  ['box-regions', 'BoxRegionsBoard'],
  ['crown-grid', 'CrownGridBoard'],
  ['nonogram', 'NonoBoard'],
]) {
  const base = new URL('../../src/games/' + id + '/ui/', import.meta.url);
  const board = new URL('components/' + name + '.tsx', base);
  const screen = new URL('screens/GameScreen.tsx', base);
  const binary = !id.endsWith('-regions');
  let b = readFileSync(board, 'utf8');
  if (b.includes('useCellKeys(')) continue;
  let s = readFileSync(screen, 'utf8');
  let setup = '  const keys = useCellKeys(size);\n  const entry = givens.indexOf(EMPTY);';
  const allOpen = id === 'crown-grid' || id === 'nonogram';
  if (allOpen) setup = '  const keys = useCellKeys(size);\n  const entry = 0;';
  if (id === 'shape-regions')
    setup = [
      '  const entry = clues[0]?.index ?? 0;',
      '  const keys = useCellKeys(width, {',
      '    move(from, to, extend) {',
      '      const region = assignment[from] ?? UNASSIGNED;',
      '      return region !== UNASSIGNED && onStroke(region, [to], extend);',
      '    },',
      '  });',
    ].join('\n');
  if (id === 'box-regions')
    setup = [
      '  const entry = clues[0]?.index ?? 0;',
      '  const keys = useCellKeys(width, {',
      '    move(from, to) {',
      '      setPreview({from, to});',
      '      return false;',
      '    },',
      '    end(from, to, commit) {',
      '      setPreview(null);',
      '      if (commit) onDraw(from, to);',
      '    },',
      '  });',
    ].join('\n');
  const marker = allOpen
    ? / {2}const \{ size, [^\n]+ = session;/
    : binary
      ? '  const violations = violationsOf(session);'
      : id === 'box-regions'
        ? '  const [preview, setPreview] = useState<Preview | null>(null);'
        : '  const handledRef = useRef<number | null>(null);';
  b = b
    .replace(
      'import { useSettings }',
      "import { useCellKeys } from '@/ui/boards/useCellKeys';\nimport { useSettings }",
    )
    .replace(marker, '$&\n' + setup)
    .replace('role="group"', 'role="group"\n      {...keys}')
    .replace(/^([ ]*)key=\{index\}$/m, '$&\n$1tabIndex={index === entry ? 0 : -1}');
  s = s.replace('<' + name, '<' + name + ' key={sessionEpoch}');
  assert(
    s.includes('key={sessionEpoch}') &&
      b.includes('const keys = useCellKeys') &&
      b.includes('tabIndex='),
  );
  if (!process.argv.includes('--check')) {
    writeFileSync(board, b);
    writeFileSync(screen, s);
  }
  console.log(id);
}
