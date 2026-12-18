/**
 * Keep each game's result markup and guards intact. Hand the former autoFocus
 * preference to the focus hook so a long result starts at the score.
 * Apply after checking with --check. Update the new-game template separately.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

const games = fileURLToPath(new URL('../../src/games/', import.meta.url));
const output = new Map();
let dialogs = 0;
for (const game of readdirSync(games, { withFileTypes: true })) {
  if (!game.isDirectory()) continue;
  const components = join(games, game.name, 'ui/components');
  for (const name of readdirSync(components).filter((name) => name.endsWith('ResultOverlay.tsx'))) {
    const file = join(components, name);
    const text = readFileSync(file, 'utf8');
    if (!text.includes('overlay-result') || text.includes('useResultFocus')) continue;
    let after = text.replace(
      'import { useResultReveal }',
      "import { useResultFocus } from '@/ui/useResultFocus';\nimport { useResultReveal }",
    );
    if (text.includes('function ResultCard(')) {
      // These components mount only once revealed. Start the hook in the
      // mounted card, preserving the existing Escape and arming policies.
      if (text.includes('useDialogDismiss(onHome)')) {
        after = after
          .replace("import { useDialogDismiss } from '@/ui/useDialogDismiss';\n", '')
          .replace('useDialogDismiss(onHome);', 'const resultCard = useResultFocus(true, onHome);');
      } else {
        assert(['pipe-link', 'bridges'].includes(game.name));
        after = after.replace(
          /(function ResultCard\([\s\S]+?const \{ t \} = useSettings\(\);)/,
          '$1\n  const resultCard = useResultFocus(true);',
        );
      }
    } else {
      let condition = '$2';
      if (text.includes("role={inline ? 'region' : 'alertdialog'}")) condition += ' && !inline';
      // Showing a solution opens a separate card immediately, without the beat.
      if (game.name === 'make-the-target') condition += " || session.status === 'revealed'";
      after = after.replace(
        /(const (reveal(?:ed)?) = useResultReveal\(.+\);)/,
        '$1\n  const resultCard = useResultFocus(' + condition + ');',
      );
    }
    if (after.includes('const heading = useRef<HTMLHeadingElement>')) {
      after = after
        .replace("import { useLayoutEffect, useRef } from 'react';\n", '')
        .replace(
          '  const heading = useRef<HTMLHeadingElement>(null);\n  useLayoutEffect(() => {\n    heading.current?.focus({ preventScroll: true });\n  }, []);\n',
          '',
        )
        .replace(' ref={heading}', '');
      assert(!after.includes('heading.current'));
    }
    after = after
      .replace(/(\s+)autoFocus(?=[\s=>])/g, '$1data-result-focus')
      .replace(
        /(\n +| )(role=(?:"alertdialog"|\{inline \? 'region' : 'alertdialog'\}))/g,
        '$1ref={resultCard}$1$2',
      );
    if (name === 'HandResultOverlay.tsx' && game.name === 'hearts') {
      after = after.replace(
        'className="dialog result"',
        'className="dialog result sg-fan-summary"',
      );
    }
    if (name === 'HandResultOverlay.tsx' && game.name === 'gin-rummy') {
      after = after.replace(
        'className="dialog result"',
        "className={dead || inline ? 'dialog result' : 'dialog result sg-fan-summary'}",
      );
    }
    assert(after.includes('import { useResultFocus }'), file);
    assert.equal(after.split('const resultCard = useResultFocus(').length, 2, file);
    assert(!after.includes('useDialogDismiss('), file);
    assert(!after.includes('autoFocus'), file);
    const count = after.split('ref={resultCard}').length - 1;
    assert.equal(count, text.split('overlay-result').length - 1, file);
    dialogs += count;
    output.set(file, after);
  }
}
if (!process.argv.includes('--check')) {
  for (const [path, content] of output) writeFileSync(path, content);
}
console.log(dialogs + ' dialogs in ' + output.size + ' files.');
