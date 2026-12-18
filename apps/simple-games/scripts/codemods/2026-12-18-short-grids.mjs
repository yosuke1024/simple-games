/**
 * Keep a separate scrollport for the playing surface. Status and hint text
 * can then stay with the actions in either orientation. The game's own
 * stylesheet still sets the minimum usable size, including any outer tracks.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

for (const [id, area] of [
  ['pipe-link', 'pn-board-area'],
  ['sliding-puzzle', 'slide-body'],
  ['loop-puzzle', 'lp-board-area'],
  ['minesweeper', 'mines-board-scroll'],
  ['kakuro', 'kakuro-board-scroll'],
  ['futoshiki', 'futoshiki-board-scroll'],
  ['peg-solitaire', 'pg-body'],
  ['number-match', 'board-scroll'],
]) {
  const port = id === 'pipe-link' || id === 'sliding-puzzle' ? 'sg-logic-area' : 'sg-logic-port';
  const screen = new URL('../../src/games/' + id + '/ui/screens/GameScreen.tsx', import.meta.url);
  let source = readFileSync(screen, 'utf8');
  if (!source.includes('sg-logic-screen')) {
    source = source
      .replace(
        /import \{ (isUndoKey, )?useGameKeys \}/,
        "import '@/ui/boards/logic-board.css';\nimport { $1preventRepeatActivation, useGameKeys }",
      )
      .replace(
        /className="screen game-screen([^"]*)"/,
        'className="screen game-screen$1 sg-logic-screen" onKeyDownCapture={preventRepeatActivation}',
      )
      .replace('className="' + area + '"', 'className="' + area + ' ' + port + '"');
    if (id === 'peg-solitaire') {
      source = source
        .replace(
          /( {10}\{\/\* One line, always there[\s\S]*?<\/p>)\n {8}<\/div>/,
          '        </div>\n$1',
        )
        .replace('className="pg-status"', 'className="pg-status sg-logic-note"');
    }
    if (id === 'loop-puzzle') {
      source = source
        .replace(/( {10}\{\/\* One quiet line[\s\S]*?<\/p>)\n {8}<\/div>/, '        </div>\n$1')
        .replace("'lp-feedback',", "'lp-feedback sg-logic-note',");
    }
    if (id === 'minesweeper') {
      source = source.replace(
        / {10}\{started \? null : <p className="mines-start-hint">([^\n]*)<\/p>\}\n {8}<\/div>/,
        '        </div>\n        {started ? null : <p className="mines-start-hint sg-logic-note">$1</p>}',
      );
    }
    if (id === 'kakuro' || id === 'futoshiki') {
      source = source
        .replace('sg-logic-screen"', 'sg-logic-screen sg-digit-screen"')
        .replace(id + '-body"', id + '-body sg-digit-body"');
      if (id === 'futoshiki') {
        source = source
          .replace(
            "import '@/ui/boards/logic-board.css';",
            "$&\nimport { useBoardReveal } from '@/ui/useBoardReveal';",
          )
          .replace(
            '  const [hint, setHint] = useState<Hint | null>(null);',
            "$&\n  const playArea = useBoardReveal(hint ?? selected, '.futoshiki-cell-selected');",
          )
          .replace('sg-logic-port">', 'sg-logic-port" ref={playArea}>');
      }
    }
    if (id === 'pipe-link') {
      source = source
        .replace(
          "import '@/ui/boards/logic-board.css';",
          "$&\nimport { useBoardReveal } from '@/ui/useBoardReveal';",
        )
        .replace(
          '  const [hint, setHint] = useState<Hint | null>(null);',
          "$&\n  const area = useBoardReveal(hint, '.pn-tile-hint');",
        )
        .replace('sg-logic-area">', 'sg-logic-area" ref={area}>')
        .replace(/( {10}\{\/\* The one line[\s\S]*?<\/p>)\n {8}<\/div>/, '        </div>\n$1')
        .replace('className="pn-note"', 'className="pn-note sg-logic-note"');
    }
    if (id === 'sliding-puzzle') {
      source = source.replace(
        '    const { size, tiles } = session;',
        '    if (event.repeat) return true;\n$&',
      );
    }
    if (!process.argv.includes('--check')) writeFileSync(screen, source);
  }
  assert(source.includes("import '@/ui/boards/logic-board.css';"));
  assert(source.includes('onKeyDownCapture={preventRepeatActivation}'));
  assert(source.includes(area + ' ' + port));
  if (id === 'kakuro' || id === 'futoshiki') {
    assert(source.includes('sg-digit-body'));
    assert(source.includes('ref={playArea}'));
    assert(source.includes('useBoardReveal(hint ?? selected,'));
  }
  if (id === 'loop-puzzle' || id === 'minesweeper' || id === 'peg-solitaire')
    assert.match(source, /sg-logic-port[\s\S]*?<\/div>[\s\S]*?sg-logic-note/);
  if (id === 'pipe-link') {
    assert(source.includes("useBoardReveal(hint, '.pn-tile-hint')"));
    assert.match(source, /ref=\{area\}[\s\S]*?<\/div>[\s\S]*?pn-note sg-logic-note/);
  }
  if (id === 'sliding-puzzle') assert(source.includes('if (event.repeat) return true;'));
}
