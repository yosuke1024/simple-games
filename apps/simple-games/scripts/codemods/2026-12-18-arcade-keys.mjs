/** A canvas keeps its last frame under a result; its keyboard should detach
 * at exactly the point where the screen is made inert. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

for (const [id, board] of Object.entries({
  'brick-breaker': 'BrickBoard',
  'bubble-pop': 'BubbleBoard',
  'bunny-hop': 'BunnyBoard',
  'sky-fighter': 'SkyBoard',
})) {
  const dir = new URL('../../src/games/' + id + '/ui/', import.meta.url);
  const game = new URL('screens/GameScreen.tsx', dir);
  const view = new URL('components/' + board + '.tsx', dir);
  const screen = readFileSync(game, 'utf8');
  if (screen.includes('enabled={!settled}')) continue;
  const main = screen.replace(
    '<' + board + '\n',
    '<' + board + '\n            enabled={!settled}\n',
  );
  let source = readFileSync(view, 'utf8')
    .replace(
      'interface ' + board + 'Props {',
      'interface ' + board + 'Props {\n  enabled: boolean;',
    )
    .replace('function ' + board + '({', 'function ' + board + '({\n  enabled,')
    .replace(/( {2}useGameKeys\([\s\S]+?\n {2}\})\);/, '$1, enabled);')
    .replace('useSteeringKeys(false, wake)', 'useSteeringKeys(canvasRef, false, enabled, wake)')
    .replace(
      'useSteeringKeys(true, undefined, rewardOptions === null)',
      'useSteeringKeys(canvasRef, true, enabled && rewardOptions === null)',
    );
  if (id !== 'bunny-hop') {
    const keys =
      id === 'sky-fighter'
        ? 'ArrowLeft ArrowRight ArrowUp ArrowDown'
        : 'ArrowLeft ArrowRight Space';
    source = source.replace(
      /(\s+)ref=\{canvasRef\}/,
      '$1ref={canvasRef}$1tabIndex={0}$1aria-keyshortcuts="' + keys + '"',
    );
    assert(source.includes('aria-keyshortcuts='));
  }
  assert(
    main.includes('enabled={!settled}') &&
      source.includes('enabled: boolean;') &&
      /(?:}, enabled\);|enabled && rewardOptions)/.test(source),
  );
  if (!process.argv.includes('--check')) {
    writeFileSync(game, main);
    writeFileSync(view, source);
  }
  console.log(id);
}
