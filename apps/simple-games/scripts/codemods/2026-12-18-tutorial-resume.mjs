/**
 * For the games sharing the exact startBoard branch, resume the valid save
 * first. The flags and the game are two independent records. Other games
 * have different entry points and already make the choice themselves.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

const games = [
  'blackjack',
  'chain-territory',
  'crazy-eights',
  'daifugo',
  'durak',
  'fleet-search',
  'frost-route',
  'indian-rummy',
  'marble-weave',
  'old-maid',
  'ridge-cannons',
  'river-cargo',
  'sevens',
  'spades',
  'texas-holdem',
];
const changes = new Map();
for (const id of games) {
  const path = new URL('../../src/games/' + id + '/ui/screens/TutorialScreen.tsx', import.meta.url);
  const source = readFileSync(path, 'utf8');
  if (source.includes('if (canResume) resumeGame();')) continue;
  const context = readFileSync(new URL('../../state/GameContext.tsx', path), 'utf8');
  assert(
    context.includes('canResume: boolean;') && context.includes('resumeGame: () => void;'),
    id,
  );
  const props = 'tutorialCompleted, completeTutorial, startBoard, goHome';
  const start = /( {6}completeTutorial\(\);\n) {6}(startBoard\((?:'easy')?\);)/;
  assert(source.includes(props) && start.test(source), id);
  changes.set(
    path,
    source
      .replace(
        props,
        'tutorialCompleted, completeTutorial, canResume, resumeGame, startBoard, goHome',
      )
      .replace(start, '$1      if (canResume) resumeGame();\n      else $2'),
  );
}
const check = process.argv.includes('--check');
if (!check) for (const [path, content] of changes) writeFileSync(path, content);
console.log(check ? 'Files to update:' : 'Files updated:', changes.size);
