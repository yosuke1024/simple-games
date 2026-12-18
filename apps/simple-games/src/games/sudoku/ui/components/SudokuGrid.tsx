/**
 * The 9x9 grid (docs/SUDOKU_RULES.md §1, §3, §4).
 *
 * Highlighting carries all the guidance, so nothing needs a caption: the
 * selected cell's row, column and box are tinted, every copy of the selected
 * digit is tinted a step stronger, a rule violation turns warn-coloured, and a
 * hint rings the cells that justify it. Notes sit in a 3x3 shadow of the pad so
 * a digit is always in the same corner.
 */
import { memo, useMemo } from 'react';
import { sudokuCentre } from '@/ui/boards/sudokuCursor';
import { useSettings } from '@/state/SettingsContext';
import {
  boxOf,
  colOf,
  conflictingCells,
  hasBit,
  SIZE,
  digitsOf,
  mistakenCells,
  rowOf,
  valueAt,
  type Board,
  type Grid,
} from '../../game';
import type { Hint } from '../../game';

export interface SudokuGridProps {
  board: Board;
  solution: Grid;
  selected: number | null;
  hint: Hint | null;
  /** Cells of the units the last digit finished, while they glow (§3). */
  completed?: ReadonlySet<number> | null;
  /** Whether a wrong digit is shown as soon as it lands (§4, setting). */
  highlightMistakes: boolean;
  onCellFocus: (index: number) => void;
  onCellTap: (index: number) => void;
}

const NO_CELLS: ReadonlySet<number> = new Set();

export const SudokuGrid = memo(function SudokuGrid({
  board,
  solution,
  selected,
  hint,
  completed = null,
  highlightMistakes,
  onCellTap,
  onCellFocus,
}: SudokuGridProps) {
  const { t } = useSettings();
  const conflicts = useMemo(() => conflictingCells(board), [board]);
  const mistakes = useMemo(
    () => (highlightMistakes ? mistakenCells(board, solution) : NO_CELLS),
    [board, solution, highlightMistakes],
  );
  const selectedValue = selected === null ? 0 : valueAt(board, selected);
  const hintCells = hint ? new Set(hint.focus) : NO_CELLS;

  return (
    <div className="sudoku-grid" role="group" aria-label={t('sudokuGridLabel')}>
      {board.givens.map((_, index) => {
        const value = valueAt(board, index);
        const given = board.givens[index] !== 0;
        const notes = value === 0 ? board.notes[index]! : 0;

        const isSelected = selected === index;
        const isPeer =
          selected !== null &&
          !isSelected &&
          (rowOf(selected) === rowOf(index) ||
            colOf(selected) === colOf(index) ||
            boxOf(selected) === boxOf(index));
        const isSame = !isSelected && value !== 0 && value === selectedValue;
        const isWrong = conflicts.has(index) || mistakes.has(index);

        const classes = [
          'sudoku-cell',
          given ? 'sudoku-cell-given' : '',
          isSelected ? 'sudoku-cell-selected' : '',
          isSame ? 'sudoku-cell-same' : isPeer ? 'sudoku-cell-peer' : '',
          isWrong ? 'sudoku-cell-conflict' : '',
          hintCells.has(index) ? 'sudoku-cell-hint' : '',
          hint?.target === index ? 'sudoku-cell-hint-target' : '',
          completed?.has(index) ? 'sudoku-cell-complete' : '',
        ]
          .filter(Boolean)
          .join(' ');

        const row = rowOf(index) + 1;
        const col = colOf(index) + 1;
        const label =
          value === 0
            ? t('sudokuCellEmpty', { row, col })
            : given
              ? t('sudokuCellGiven', { value, row, col })
              : t('sudokuCellEntry', { value, row, col });

        return (
          <button
            key={index}
            type="button"
            className={classes}
            data-seam-right={col === 3 || col === 6}
            data-seam-bottom={row === 3 || row === 6}
            aria-label={
              notes ? [label, t('sudokuNotes'), digitsOf(notes).join(' ')].join(', ') : label
            }
            aria-invalid={isWrong || undefined}
            tabIndex={(selected ?? sudokuCentre(SIZE)) === index ? 0 : -1}
            onFocus={() => onCellFocus(index)}
            aria-pressed={isSelected}
            onClick={() => onCellTap(index)}
          >
            {value !== 0 ? (
              value
            ) : notes !== 0 ? (
              <span className="sudoku-notes" aria-hidden="true">
                {Array.from({ length: 9 }, (_, slot) => (
                  <span key={slot} className="sudoku-note">
                    {hasBit(notes, slot + 1) ? slot + 1 : ''}
                  </span>
                ))}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
});
