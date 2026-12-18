/**
 * Share the byte-identical native subscription in all GameContexts and the
 * generator. Leave each game's answer to Back exactly where it is, including
 * the distinct, running-state pause rules in Bounce Up and Overtake.
 *
 * --check validates without writing. Run Prettier on the touched files.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

const root = new URL('../../src/games/', import.meta.url);
const contexts = readdirSync(root, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map(({ name }) => new URL(name + '/state/GameContext.tsx', root));
const files = [...contexts, new URL('../new-game.mjs', import.meta.url)];
const start = `  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const backHandle = CapacitorApp.addListener('backButton', () => {
`;
const finish = `    });
    return () => {
      void backHandle.then((handle) => handle.remove()).catch(() => undefined);
    };
  }, [`;
const hook = "import { useHardwareBackExit } from '../../../ui/useHardwareBackExit';";
const appImport = "import { App as CapacitorApp } from '@capacitor/app';";
const coreImport = "import { Capacitor } from '@capacitor/core';";
const changes = new Map();

for (const path of files) {
  const source = readFileSync(path, 'utf8');
  if (source.includes(hook)) {
    assert(!source.includes(start), path.pathname);
    continue;
  }
  assert.equal(source.split(start).length, 2, path.pathname);
  assert.equal(source.split(finish).length, 2, path.pathname);
  const from = source.indexOf(start);
  const to = source.indexOf(finish);
  const end = source.indexOf(']);', to);
  assert(from < to && to < end && source.includes(appImport));
  const answer = source.slice(from + start.length, to).replace(/^ {2}/gm, '');
  assert(answer.includes("if (screen === 'home') {"));
  let next =
    source.slice(0, from) +
    '  useHardwareBackExit(() => {\n' +
    answer +
    '  });' +
    source.slice(end + 3);
  next = next.replace(appImport, hook + '\n' + appImport);
  if (!next.includes('CapacitorApp.')) next = next.replace(appImport + '\n', '');
  if (!next.includes('Capacitor.')) next = next.replace(coreImport + '\n', '');
  if (!next.includes('useEffect(')) next = next.replace('  useEffect,\n', '');
  changes.set(path, next);
}

const check = process.argv.includes('--check');
if (!check) for (const [file, contents] of changes) writeFileSync(file, contents);
console.log(check ? 'Files to update:' : 'Files updated:', changes.size);
