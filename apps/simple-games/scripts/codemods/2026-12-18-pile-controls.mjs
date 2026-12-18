/**
 * Keep the same keyboard adapter and win feedback on the three pile tables.
 * Only face-up buttons gain a pressed state. Run with --check to preview.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

const root = fileURLToPath(new URL('../../src/games/', import.meta.url));
const output = new Map();
const read = (path) => readFileSync(path, 'utf8');

for (const [id, prefix, table] of [
  ['solitaire', 'sol', 'Solitaire'],
  ['spider-solitaire', 'sp', 'Spider'],
  ['freecell', 'fc', 'FreeCell'],
]) {
  const dir = join(root, id, 'ui');
  const game = join(dir, 'screens/GameScreen.tsx');
  const component = join(dir, 'components', table + 'Table.tsx');
  const styles = join(dir, id + '.css');
  const spider = prefix === 'sp';
  let screen = read(game);
  let cards = read(component);
  let css = read(styles);
  if (cards.includes('usePileKeys(tableRef, board)')) {
    assert(
      screen.includes("event.key === 'Escape'") &&
        css.includes('button.' + prefix + '-card:focus-visible'),
    );
    continue;
  }

  cards =
    "import { usePileKeys } from '@/ui/cards/usePileKeys';\n" +
    cards
      .replace(
        'const tableRef = useRef<HTMLDivElement>(null);',
        '$&\n  const onPileKey = usePileKeys(tableRef, board);',
      )
      .replace('ref={tableRef}', '$&\n      onKeyDown={onPileKey}')
      .replace(
        /(\s+)onPointerDown=\{\(event\) => onCardPointerDown\(event, source\)\}/,
        '$1aria-pressed={' + (spider ? 'held' : 'isSelected(source)') + '}$&',
      );
  if (prefix === 'sol')
    cards = cards.replace(
      'data-card={top}',
      "$&\n              aria-pressed={isSelected({ type: 'foundation', suit })}",
    );
  assert(
    cards.includes('onKeyDown={onPileKey}') &&
      cards.includes('aria-pressed={' + (spider ? 'held' : 'isSelected(source)') + '}'),
  );

  screen = screen.replace(
    '    if (isUndoKey(event)) {',
    "    if (event.key === 'Escape' && selection && !drag && !event.ctrlKey && !event.metaKey && !event.altKey) {\n      setSelection(null);\n      return true;\n    }\n$&",
  );
  // The last automatic run and a manual last card both reach the win effect.
  if (spider) {
    screen = screen
      .replace(
        '  const completed = board?.completed.length ?? 0;',
        "  const won = session?.status === 'won';\n$&",
      )
      .replace(
        'if (completed > completedRef.current)',
        'if (!won && completed > completedRef.current)',
      )
      .replace('}, [completed]);', '}, [completed, won]);')
      .replace("  const won = session?.status === 'won';\n  const wonRef", '  const wonRef');
  } else {
    screen = screen.replace(
      'if (finishGame()) {\n      sounds.clear();\n      void haptics.clear();\n      replay();\n    }',
      'if (finishGame()) replay();',
    );
  }
  assert(
    screen.includes("event.key === 'Escape'") &&
      (spider
        ? screen.includes('!won && completed >')
        : screen.includes('if (finishGame()) replay();')),
  );

  // PlayingCardFace owns the corner artwork. Only Spider still draws a
  // separate middle suit, in its finished-run row.
  const first = css.indexOf(spider ? '/* Keep the larger rank' : '/* The index:');
  const last = css.indexOf(
    spider ? '.sp-card-middle {' : prefix === 'fc' ? '/* Empty slots:' : '/* The back:',
    first,
  );
  assert(first > 0 && last > first);
  css = css.slice(0, first) + css.slice(last);
  css = css.replace(/\n {2}\.\w+-card-(?:rank|index)(?: \.\w+-suit)? \{\n[^}]+\}\n/g, '');
  // In dark mode the more specific base shadow used to cover selection,
  // drag and hint rings. Only the default shadow should change with theme.
  const shadow = '--' + prefix + '-card-shadow';
  css = css.replace(
    / {2}box-shadow:\n {4}(0 1px 2px [^;]+);\n}\n\n:root\[data-theme='dark'\] \.\w+-card \{\n {2}box-shadow: ([^;]+);\n\}/,
    '  box-shadow: var(' +
      shadow +
      ", $1);\n}\n\n:root[data-theme='dark'] ." +
      prefix +
      '-card {\n  ' +
      shadow +
      ': $2;\n}\n\nbutton.' +
      prefix +
      '-card:focus-visible {\n  outline: 2px solid var(--accent);\n  outline-offset: 1px;\n}',
  );
  assert(css.includes(shadow) && !css.includes('-card-index'));
  output.set(game, screen);
  output.set(component, cards);
  output.set(styles, css);
}
for (const [file, content] of output) {
  if (!process.argv.includes('--check')) writeFileSync(file, content);
}
console.log(
  output.size +
    ' pile control files' +
    (process.argv.includes('--check') ? ' would change.' : ' changed.'),
);
