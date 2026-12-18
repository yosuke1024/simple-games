/**
 * Two square boards share a turn line and a single Undo action. Keep their
 * own floors and ceilings, replacing their duplicated 64px banner estimate.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

for (const [id, name, cap, wide] of [
  ['chess', 'ch', 420, 560],
  ['nested-tic-tac-toe', 'nt', 400, 520],
]) {
  const path = new URL('../../src/games/' + id + '/ui/' + id + '.css', import.meta.url);
  const before = readFileSync(path, 'utf8');
  if (before.includes('--sg-play-height')) continue;
  const floor = before.split('\n').find((line) => line.includes('--' + name + '-floor:'));
  const start = before.indexOf('   From the top: the turn line');
  const fixed = before.indexOf('/* Fixed height, whatever');
  const large = before.indexOf('/* ---------- wide viewports');
  const beta = before.indexOf('/* The early-release note');
  assert(floor && start > 0 && fixed > start && large > fixed && beta > large);
  const layout = `   The solo shell reserves safe areas and the largest banner. Keep the
   Nearby room's own 64px allowance. Both use the actual column width.
   Count the header, two lines of text, padding/gap, Undo and rounding:
   64 + 36 + 22 + 77 + 1, or 56 + 36 + 12 + 77 + 1 on short screens. */
.@-body {
  --@-chrome: 200px;
  --@-ceiling: ${cap}px;
${floor}
  --@-size: clamp(
    var(--@-floor),
    var(--sg-play-height, var(--sg-viewport) - 64px) - var(--@-chrome),
    var(--@-ceiling)
  );
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 4px 16px 12px;
}

@media (max-height: 700px) {
  .game-screen .@-body {
    --@-chrome: 182px;
    gap: 4px;
    padding-block: 2px 6px;
  }
}

@media (min-width: 600px) {
  .@-body {
    --@-ceiling: ${wide}px;
  }
}

/* Centre against the stable budget. The remaining flexible margin below
   the board absorbs a late banner resize without moving the squares. */
:root[data-sg-app-banner] .game-screen .@-turn-line {
  margin-top: max(0px, (var(--sg-play-height) - var(--@-chrome) - min(100%, var(--@-size))) / 2);
}

`
    .replaceAll('.@-', '.' + name + '-')
    .replaceAll('--@-', '--' + name + '-');
  const size = 'var(--' + name + '-size)';
  const content =
    before.slice(0, start) +
    layout +
    before
      .slice(fixed, large)
      .replace(
        'width: ' + size + ';\n  height: ' + size + ';',
        'width: min(100%, ' + size + ');\n  aspect-ratio: 1;',
      ) +
    before.slice(beta);
  assert(content.includes('width: min(100%, ' + size + ');'));
  if (!process.argv.includes('--check')) writeFileSync(path, content);
  console.log(id);
}
