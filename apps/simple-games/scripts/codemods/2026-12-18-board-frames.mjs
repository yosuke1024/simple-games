/**
 * The original canvas boards used identical frame plumbing. Move that
 * plumbing into createBoardFrames. What needs another frame is specific
 * to each simulation; input and clock details still belong to each game.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { URL, fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';

const games = {
  'bunny-hop': 'BunnyBoard',
  'brick-breaker': 'BrickBoard',
  'sky-fighter': 'SkyBoard',
  'bubble-pop': 'BubbleBoard',
  overtake: 'OvertakeStage',
};
for (const [game, component] of Object.entries(games)) {
  const path = new URL(
    '../../src/games/' + game + '/ui/components/' + component + '.tsx',
    import.meta.url,
  );
  const source = readFileSync(path, 'utf8');
  if (source.includes('useRunRef<')) continue;
  let next = source.replace(
    /useRef<(\w+)>\((create\w+)\(([^)]*)\)\)/,
    'useRunRef<$1>(() => $2($3))',
  );
  assert.notEqual(next, source);
  let imports = "import { useRunRef } from '@/ui/boards/useRunRef';\n";
  if (game !== 'overtake') {
    imports += "import { createBoardFrames } from '@/ui/boards/createBoardFrames';\n";
    next = next
      .replace(
        / {4}let rafId: number \| null = null;\n {4}let lastTime: number \| null = null;\n/,
        '',
      )
      .replace(
        / {4}const frame = \(now: number\) => \{\n {6}rafId = requestAnimationFrame\(frame\);\n {6}if \(lastTime === null\) lastTime = now;\n {6}const dt = Math.min\(now - lastTime, (\w+)\);\n {6}lastTime = now;/,
        '    const { start, stop, frame } = createBoardFrames($1, (dt) => {',
      )
      .replace(
        / {4}\};\n\n {4}const start = \(\) => \{\n {6}if \(rafId !== null[\s\S]+?\n {6}rafId = null;\n {4}\};/,
        '    });',
      )
      .replace(
        '        stop();\n        return;\n      }\n\n      // A settled',
        '        return false;\n      }\n\n      // A settled',
      );
    assert(!next.includes('rafId') && !next.includes('lastTime'));
    if (game !== 'sky-fighter') {
      next = next
        .replace(
          '  const endedRef = useRef(false);',
          '  const endedRef = useRef(false);\n  const wakeRef = useRef<(() => void) | null>(null);',
        )
        .replace(
          '    if (!document.hidden) start();',
          '    wakeRef.current = start;\n    if (!document.hidden) start();',
        )
        .replace(
          '    return () => {\n      stop();',
          '    return () => {\n      wakeRef.current = null;\n      stop();',
        );
    }
    if (game !== 'bubble-pop') {
      const work = {
        'sky-fighter': 'true',
        'bunny-hop': "current.status === 'running'",
        'brick-breaker':
          "breaking.length > 0 || current.balls.some((ball) => ball.status === 'launched') || (dir !== 0 && !draggingRef.current)",
      };
      next = next.replace(
        '        settle(current);\n        stop();\n      }\n    });',
        '        settle(current);\n        return false;\n      }\n      return ' +
          work[game] +
          ';\n    });',
      );
      assert(next.includes('return ' + work[game] + ';'));
    }
    if (game === 'bubble-pop') {
      next = next
        .replace('      runMsRef.current += dt;\n', '')
        .replace(
          / {10}\/\/ A settled run stops the loop[\s\S]*? {12}stop\(\);\n {10}\}/,
          "          if (sessionRef.current.status !== 'playing') settle(sessionRef.current);",
        )
        .replace(
          '      draw();\n    });\n    stopLoopRef.current = stop;',
          "      draw();\n      return phaseRef.current !== 'idle';\n    });\n    stopLoopRef.current = stop;",
        );
      assert(next.includes("return phaseRef.current !== 'idle';"));
    }
    assert.equal(next.match(/createBoardFrames\(/g)?.length, 1);
  }
  next = next.replace(/^import /m, imports + 'import ');
  if (!process.argv.includes('--check')) writeFileSync(path, next);
  console.log(game);
}

// Run once more after the input codemods. Refs from a custom hook have
// stable identities but are no longer direct useRef calls to the linter.
// Accept an exhaustive-deps suggestion only when it adds these refs alone.
const lint = new ESLint({ cwd: fileURLToPath(new URL('../../', import.meta.url)) });
const paths = Object.entries(games).map(
  ([id, name]) => 'src/games/' + id + '/ui/components/' + name + '.tsx',
);
for (const { filePath, source, messages } of await lint.lintFiles(paths)) {
  let text = source;
  for (const issue of messages.reverse()) {
    if (issue.ruleId !== 'react-hooks/exhaustive-deps') continue;
    const fix = issue.suggestions?.[0]?.fix;
    assert(fix && text, filePath);
    const [start, end] = fix.range;
    const dependencies = (list) =>
      list
        .slice(1, -1)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    const before = dependencies(text.slice(start, end));
    const after = dependencies(fix.text);
    const added = after.filter((name) => !before.includes(name));
    assert(
      before.every((name) => after.includes(name)) &&
        added.length > 0 &&
        added.every((name) => /^(state|session|race|keys)Ref$/.test(name)),
      filePath,
    );
    text = text.slice(0, start) + fix.text + text.slice(end);
  }
  if (text !== source) {
    console.log('Hook dependencies:', filePath);
    if (!process.argv.includes('--check')) writeFileSync(filePath, text);
  }
}
