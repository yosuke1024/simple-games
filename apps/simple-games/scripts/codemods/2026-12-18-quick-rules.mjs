/**
 * Share the existing Quick Rules heading and close button. Three Peaks uses
 * && instead of a ternary for exactly the same boolean condition. Check the
 * entire old header after that normalization and preserve the rendered DOM.
 *
 * The only new action calls each game's existing finish function before
 * reaching the last slide. The normal Next/Back sequence and the final action
 * stay in their own game. --check validates without writing.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

const root = new URL('../../src/games/', import.meta.url);
const screens = readdirSync(root, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map(({ name }) => new URL(name + '/ui/screens/TutorialScreen.tsx', root));
const files = [...screens, new URL('../new-game.mjs', import.meta.url)];
const orientation = readFileSync(new URL('../app/gameOrientation.ts', root), 'utf8');
const old = `      <header className="screen-header">
        <h1>{t('howToPlay')}</h1>
        {tutorialCompleted ? (
          <button type="button" className="icon-btn" aria-label={t('close')} onClick={goHome}>
            <IconClose />
          </button>
        ) : null}
      </header>`;
const imports =
  "import { TutorialHeader, TutorialClose, TutorialStart } from '@/ui/components/TutorialHeader';";
const changes = new Map();
for (const file of files) {
  const source = readFileSync(file, 'utf8');
  const id = file.pathname.split('/').at(-4);
  const wide = orientation.includes("'" + id + "'");
  const card =
    '<div className="tutorial-card' +
    (wide ? ' tutorial-card-wide' : '') +
    '" aria-live="polite" aria-atomic="true">';
  if (source.includes('<TutorialHeader>')) {
    const update = source.replace(
      '<div className="tutorial-card" aria-live="polite" aria-atomic="true">',
      card,
    );
    if (source !== update) changes.set(file, update);
    continue;
  }
  const normalized = source.replace(
    old.replace('tutorialCompleted ? (', 'tutorialCompleted && (').replace(') : null}', ')}'),
    old,
  );
  const index = source.includes('const [page, setPage]') ? 'page' : 'step';
  const hasEnd = source.includes('const lastStep = step === steps.length - 1;');
  const beforeLast = hasEnd ? '!lastStep' : index + ' < 2';
  assert(hasEnd || source.includes(beforeLast) || source.includes(index + ' === 2'), file.pathname);
  assert(source.includes('const finish = () => {'), file.pathname);
  assert.equal(normalized.split(old).length, 2, file.pathname);
  assert.equal(source.split('<div className="tutorial-card">').length, 2, file.pathname);
  const header = `      <TutorialHeader>
        {tutorialCompleted ? (
          <TutorialClose onClick={goHome} />
        ) : ${beforeLast} ? (
          <TutorialStart onClick={finish} />
        ) : null}
      </TutorialHeader>`;
  const next = normalized
    .replace(old, header)
    .replace("import { IconClose } from '@/ui/components/icons';", imports)
    .replace(
      "import { IconChevronRight, IconClose } from '@/ui/components/icons';",
      "import { IconChevronRight } from '@/ui/components/icons';\n" + imports,
    )
    .replace('<div className="tutorial-card">', card);
  assert(next.includes(imports), file.pathname);
  changes.set(file, next);
}
const check = process.argv.includes('--check');
if (!check) for (const [file, contents] of changes) writeFileSync(file, contents);
console.log(check ? 'Files to update:' : 'Files updated:', changes.size);
