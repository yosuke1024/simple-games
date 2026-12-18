/**
 * The two Sudoku boards share the same row-major cursor and numeric input.
 * Keep each board's givens, box boundaries, solver and session untouched.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

for (const six of [false, true]) {
  const id = six ? 'sudoku-6x6' : 'sudoku';
  const prefix = six ? 's6' : 'sudoku';
  const grid = six ? 'Sudoku6x6Grid' : 'SudokuGrid';
  const base = new URL('../../src/games/' + id + '/ui/', import.meta.url);
  const files = [
    'screens/GameScreen.tsx',
    'components/' + grid + '.tsx',
    'components/DigitPad.tsx',
    id + '.css',
  ];
  const [a, b, c, d] = files.map((file) => readFileSync(new URL(file, base), 'utf8'));
  if (a.includes('sg-sudoku-stage')) continue;
  const start = a.indexOf('          <' + grid);
  const end = a.indexOf('          <DigitPad', start);
  assert(start > 0 && end > start);
  const initial =
    a.slice(0, start) +
    '          <div className="sg-sudoku-stage" ref={viewport}>\n' +
    a.slice(start, end).replace(/^ +/gm, (spaces) => '  ' + spaces) +
    '          </div>\n' +
    a.slice(end);
  const screen = initial
    .replace(
      'IconBack, IconHint, IconRetry, IconUndo',
      'IconBack, IconErase, IconHint, IconPencil, IconRetry, IconUndo',
    )
    .replace(
      'import { isUndoKey, useGameKeys }',
      "import '@/ui/boards/sudoku.css';\nimport { useBoardReveal } from '@/ui/useBoardReveal';\nimport { focusSudokuCell, sudokuArrow } from '@/ui/boards/sudokuCursor';\nimport { isUndoKey, preventRepeatActivation, useGameKeys }",
    )
    .replace('  colOf,\n  indexOf,\n  isGiven,\n  rowOf,', '  digitCount,\n  isGiven,')
    .replace(
      '  const [toast,',
      '  const viewport = useBoardReveal(hint ?? selected, \'button[aria-pressed="true"]\');\n  const [toast,',
    )
    .replace(
      'if (isGiven(session.board, selected)) return;',
      'if (isGiven(session.board, selected) || (!notesMode && digitCount(session.board, digit) >= SIZE)) return;',
    )
    .replace(
      '    setSelected(next.target ?? next.focus[0] ?? null);',
      '    const cell = next.target ?? next.focus[0] ?? null;\n    setSelected(cell);\n    if (cell !== null && viewport.current?.contains(document.activeElement)) focusSudokuCell(viewport.current, cell);',
    )
    .replace('[showToast, t, takeHint]', '[showToast, t, takeHint, viewport]')
    .replace(
      /setSelected\(\(current\) => \{[\s\S]+?\n {6}\}\);/,
      (six ? 'if (event.repeat) return true;\n      ' : '') +
        'const next = sudokuArrow(SIZE, selected, key);\n      setSelected(next);\n      focusSudokuCell(viewport.current, next);',
    )
    .replace("key === 'Delete')", "key === 'Delete' || key === '0')")
    .replace(
      /className="screen game-screen[^"]*"/,
      'className="screen game-screen sg-sudoku' +
        (six ? '' : ' sudoku-game-screen') +
        '" onKeyDownCapture={preventRepeatActivation}',
    )
    .replace('className="' + prefix + '-body"', 'className="' + prefix + '-body sg-sudoku-body"')
    .replace(
      'onCellTap={onCellTap}',
      'onCellTap={onCellTap}\n              onCellFocus={setSelected}',
    )
    .replace(
      '<DigitPad board={session.board}',
      '<DigitPad board={session.board} selected={selected}',
    )
    .replace(/<svg\s+viewBox="0 0 24 24"[\s\S]*?<\/svg>|⌫/, '<IconErase />')
    .replace(/<svg\s+viewBox="0 0 24 24"[\s\S]*?<\/svg>|✎/, '<IconPencil />');
  const cells = b
    .replace('import { memo }', 'import { memo, useMemo }')
    .replace(
      'import { useSettings }',
      "import { sudokuCentre } from '@/ui/boards/sudokuCursor';\nimport { useSettings }",
    )
    .replace(
      '  conflictingCells,',
      '  conflictingCells,\n' + (six ? '  digitsOf,' : '  hasBit,\n  SIZE,'),
    )
    .replace(
      '  onCellTap: (index: number)',
      '  onCellFocus: (index: number) => void;\n  onCellTap: (index: number)',
    )
    .replace('  onCellTap,\n', '  onCellTap,\n  onCellFocus,\n')
    .replace(
      'const conflicts = conflictingCells(board);',
      'const conflicts = useMemo(() => conflictingCells(board), [board]);',
    )
    .replace(
      'const mistakes = highlightMistakes ? mistakenCells(board, solution) : NO_CELLS;',
      'const mistakes = useMemo(() => highlightMistakes ? mistakenCells(board, solution) : NO_CELLS, [board, solution, highlightMistakes]);',
    )
    .replace(
      'aria-label={label}',
      "aria-label={notes ? [label, t('" +
        (six ? 'sudoku6x6Notes' : 'sudokuNotes') +
        "'), digitsOf(notes).join(' ')].join(', ') : label}\n            aria-invalid={isWrong || undefined}\n            tabIndex={(selected ?? sudokuCentre(SIZE)) === index ? 0 : -1}\n            onFocus={() => onCellFocus(index)}",
    )
    .replace('digitsOf(notes).includes((slot + 1) as never)', 'hasBit(notes, slot + 1)');
  const pad = c
    .replace('import { digitCount, SIZE', 'import { digitCount, hasBit, SIZE')
    .replace('  notesMode: boolean;', '  selected: number | null;\n  notesMode: boolean;')
    .replace('{ board, notesMode, onDigit }', '{ board, selected, notesMode, onDigit }')
    .replace(
      'const left = SIZE - digitCount(board, digit);',
      'const left = Math.max(0, SIZE - digitCount(board, digit));',
    )
    .replace('n: Math.max(0, left)', 'n: left')
    .replace(
      'disabled={disabled}',
      'disabled={disabled}\n            aria-pressed={notesMode && selected !== null ? hasBit(board.notes[selected]!, digit) : undefined}',
    );
  const intro = d.indexOf('/* Centred in the space');
  const original = d.indexOf(six ? '/* Six cells a side' : '/* The grid is one');
  const tail = d.indexOf('/* ---------- wide viewports');
  assert(intro > 0 && original > intro && tail > original);
  const css =
    d.slice(0, intro) +
    '.' +
    prefix +
    '-body {\n  --sd-limit: ' +
    (six ? 'calc(6 * clamp(40px, 13vw, 56px))' : '400px') +
    ';\n  --sd-minimum: ' +
    (six ? '222px' : '243px') +
    ';\n}\n\n' +
    d
      .slice(original, tail)
      .replace(
        'In the app a short screen can cap the grid below that (the\n   banner strip section at the end of this file).',
        'A short screen can cap the grid below that (ui/boards/sudoku.css).',
      )
      .replace('  --s6-cell: clamp(40px, 13vw, 56px);\n', '')
      .replace(
        six ? 'width: calc(6 * var(--s6-cell));' : 'width: min(100%, 400px);',
        'width: min(100%, var(--sd-side));',
      )
      .replace(
        'grid-template-columns: repeat(' + (six ? 6 : 9) + ', 1fr);',
        'grid-template-columns: repeat(' + (six ? 6 : 9) + ', minmax(0, 1fr));',
      )
      .replace('width: calc(6 * clamp(40px, 13vw, 56px));', 'width: min(100%, 336px);')
      .trimEnd() +
    '\n';
  assert(
    screen.includes('focusSudokuCell(viewport.current, next)') &&
      screen.includes('onCellFocus={setSelected}'),
  );
  assert(cells.includes('tabIndex=') && pad.includes('aria-pressed=') && css.includes('--sd-side'));
  const result = [screen, cells, pad, css];
  if (!process.argv.includes('--check'))
    files.forEach((file, i) => writeFileSync(new URL(file, base), result[i]));
  console.log(id);
}
