import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  HEALTH_SWITCH,
  diffVars,
  fileVars,
  parseArgs,
  run,
  runningVars,
  versionIds,
  type Deps,
  type Health,
} from '../scripts/deployGuard.ts';

const V1 = '11111111-2222-4333-8444-555555555555';
const V2 = '66666666-7777-4888-9999-aaaaaaaaaaaa';
const UP: Health = { enabled: true, onlineEnabled: true, passVerificationEnabled: true };

const status = (...ids: string[]) => ({
  id: 'deployment-id',
  source: 'wrangler',
  strategy: 'percentage',
  versions: ids.map((version_id) => ({ version_id, percentage: 100 / ids.length })),
});
function version(vars: Record<string, string>, secrets: string[] = []) {
  return {
    id: 'version',
    resources: {
      bindings: [
        { type: 'durable_object_namespace', name: 'ROOMS', class_name: 'SignalingRoom' },
        { type: 'ratelimit', name: 'EDGE_RATE', namespace_id: '1', simple: { limit: 1 } },
        ...Object.entries(vars).map(([name, text]) => ({ type: 'plain_text', name, text })),
        ...secrets.map((name) => ({ type: 'secret_text', name })),
      ],
    },
  };
}
const config = (vars: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  name: 'simple-games-remote-beta',
  account_id: 'acct-should-not-appear',
  vars,
  keep_vars: undefined,
  env: {},
  ...extra,
});

interface FakeOptions {
  file: Record<string, unknown>;
  running?: Array<Record<string, string>>;
  secrets?: string[];
  health?: Array<Health | null>;
  deployStatus?: number;
  wranglerJson?: (args: string[]) => unknown;
}
function fake(options: FakeOptions) {
  const running = options.running ?? [options.file as Record<string, string>];
  const ids = [V1, V2].slice(0, running.length);
  const healthReads = [...(options.health ?? [UP, UP, UP, UP])];
  const calls = { deploy: 0, health: 0, sleep: [] as number[], wrangler: [] as string[][] };
  const lines: string[] = [];
  const deps: Deps = {
    readConfig: () => config(options.file),
    wranglerJson(args) {
      calls.wrangler.push(args);
      if (options.wranglerJson) return options.wranglerJson(args);
      if (args[0] === 'deployments') return status(...ids);
      const index = ids.indexOf(args[2] as string);
      return version(running[index] as Record<string, string>, options.secrets);
    },
    deploy() {
      calls.deploy++;
      return options.deployStatus ?? 0;
    },
    async health() {
      calls.health++;
      return healthReads.length > 0 ? (healthReads.shift() as Health | null) : null;
    },
    async sleep(ms) {
      calls.sleep.push(ms);
    },
    out: (line) => lines.push(line),
  };
  return { deps, calls, text: () => lines.join('\n') };
}

const SAME = {
  SERVICE_ENABLED: '1',
  ONLINE_ENABLED: '1',
  PUSH_ENABLED: '1',
  ONLINE_ENVIRONMENT: 'production',
};
// The file of 2026-12-18 and what production ran at the time.
const INCIDENT_FILE = {
  SERVICE_ENABLED: '1',
  ONLINE_ENABLED: '0',
  PUSH_ENABLED: '0',
  ONLINE_ENVIRONMENT: 'production',
  ONLINE_CLUB_ORIGINS: 'https://club.pixapps.ai',
};
const INCIDENT_RUNNING = {
  ...INCIDENT_FILE,
  ONLINE_ENABLED: '1',
  PUSH_ENABLED: '1',
  ALLOW_TEST_PURCHASES: '0',
  APPLE_IAP_APP_ID: '1234567890',
};
const INCIDENT_NAMES = [
  'ALLOW_TEST_PURCHASES',
  'APPLE_IAP_APP_ID',
  'ONLINE_ENABLED',
  'PUSH_ENABLED',
];
const allowAll = (names: string[]) => names.flatMap((name) => ['--allow-change', name]);

describe('deploy guard: parseArgs', () => {
  it('accepts nothing, --check, and repeated --allow-change NAME', () => {
    assert.deepEqual(parseArgs([]), { check: false, allow: [] });
    assert.deepEqual(parseArgs(['--check']), { check: true, allow: [] });
    assert.deepEqual(parseArgs(['--allow-change', 'A_1', '--allow-change', 'B']), {
      check: false,
      allow: ['A_1', 'B'],
    });
  });
  it('says --var and --keep-vars belong in wrangler.toml', () => {
    for (const argv of [['--var', 'A:1'], ['--var=A:1'], ['--keep-vars']])
      assert.throws(() => parseArgs(argv), /wrangler\.toml/, argv.join(' '));
  });
  it('refuses every other form', () => {
    for (const argv of [
      ['--env', 'production'],
      ['--name', 'other'],
      ['--config', 'other.toml'],
      ['--dry-run'],
      ['deploy'],
      ['--allow-change'],
      ['--allow-change', '--check'],
      ['--allow-change', 'lower_case'],
      ['--allow-change', 'A', '--allow-change', 'A'],
      ['--check', '--allow-change', 'A'],
      ['--check', '--check'],
    ])
      assert.throws(() => parseArgs(argv), Error, argv.join(' '));
  });
});

describe('deploy guard: reading the running version', () => {
  it('reads the version ids and the plain and json variables, and names the secrets', () => {
    assert.deepEqual(versionIds(status(V1, V2)), [V1, V2]);
    const json = version({ A: 'x' }, ['SIGNING_SECRET']);
    json.resources.bindings.push({ type: 'json', name: 'J', json: { on: true } } as never);
    json.resources.bindings.push({ type: 'secret_key', name: 'K' } as never);
    assert.deepEqual(runningVars(json), {
      vars: { A: 'x', J: '{"on":true}' },
      secretNames: ['K', 'SIGNING_SECRET'],
    });
  });
  it('throws on every shape it cannot read', () => {
    for (const bad of [
      null,
      {},
      { versions: [] },
      { versions: [{}] },
      { versions: [{ version_id: '--x' }] },
    ])
      assert.throws(() => versionIds(bad), Error, JSON.stringify(bad));
    for (const bad of [
      null,
      {},
      { resources: {} },
      { resources: { bindings: {} } },
      { resources: { bindings: [{ type: 'plain_text', name: 'A' }] } },
      { resources: { bindings: [{ type: 'plain_text', text: 'x' }] } },
      { resources: { bindings: [{ type: 'json', name: 'A' }] } },
    ])
      assert.throws(() => runningVars(bad), Error, JSON.stringify(bad));
  });
});

describe('deploy guard: fileVars', () => {
  it('accepts the committed wrangler.toml as wrangler resolves it', () => {
    const wrangler = createRequire(import.meta.url)('wrangler') as {
      unstable_readConfig(args: { config: string }): unknown;
    };
    const path = fileURLToPath(new URL('../wrangler.toml', import.meta.url));
    const vars = fileVars(wrangler.unstable_readConfig({ config: path }));
    assert.equal(vars.SERVICE_ENABLED, '1');
  });
  it('refuses a wrong name, keep_vars, a named environment and a non-string value', () => {
    assert.throws(() => fileVars(config({}, { name: 'other' })), /different Worker/);
    assert.throws(() => fileVars(config({}, { keep_vars: true })), /keep_vars/);
    assert.throws(() => fileVars(config({}, { env: { staging: {} } })), /environment/);
    assert.throws(() => fileVars(config({ A: 1 })), /string/);
    assert.deepEqual(fileVars(config({ A: '1' })), { A: '1' });
  });
});

describe('deploy guard: diffVars', () => {
  it('finds nothing in identical tables', () => {
    assert.deepEqual(diffVars({ A: '1' }, { A: '1' }), []);
  });
  it('names changed, running-only and file-only variables in a fixed order', () => {
    const expected = [
      { name: 'A', kind: 'only-running', running: '1' },
      { name: 'B', kind: 'changed', file: '0', running: '1' },
      { name: 'C', kind: 'only-file', file: 'x' },
    ];
    assert.deepEqual(diffVars({ C: 'x', B: '0' }, { B: '1', A: '1' }), expected);
    assert.deepEqual(diffVars({ B: '0', C: 'x' }, { A: '1', B: '1' }), expected);
  });
});

describe('deploy guard: run', () => {
  it('a. deploys identical variables once and reads /health before and after', async () => {
    const { deps, calls, text } = fake({ file: SAME });
    assert.equal(await run([], deps), 0);
    assert.equal(calls.deploy, 1);
    assert.equal(calls.health, 4);
    assert.match(text(), /unchanged/);
  });
  it('b. refuses the file of the 2026-12-18 incident and deploys nothing', async () => {
    const { deps, calls, text } = fake({ file: INCIDENT_FILE, running: [INCIDENT_RUNNING] });
    assert.equal(await run([], deps), 1);
    assert.equal(calls.deploy, 0);
    const output = text();
    for (const name of INCIDENT_NAMES) assert.match(output, new RegExp(`\\b${name}\\b`));
    assert.match(output, /ALLOW_TEST_PURCHASES: set in the running version.*DELETE/);
    assert.match(output, /APPLE_IAP_APP_ID: set in the running version.*DELETE/);
    assert.match(output, /ONLINE_ENABLED: running "1", wrangler.toml "0"/);
    assert.ok(!output.includes('1234567890'), 'a running-only value must not be printed');
    assert.ok(output.includes(`npm run deploy:beta -- ${allowAll(INCIDENT_NAMES).join(' ')}`));
  });
  it('c. deploys the incident file when exactly its four differences are acknowledged', async () => {
    // ONLINE_ENABLED "0" is among them, so /health has to show online off afterwards.
    const off = { ...UP, onlineEnabled: false };
    const { deps, calls } = fake({
      file: INCIDENT_FILE,
      running: [INCIDENT_RUNNING],
      health: [UP, off, off, off],
    });
    assert.equal(await run(allowAll(INCIDENT_NAMES), deps), 0);
    assert.equal(calls.deploy, 1);
  });
  it('d. refuses a partial acknowledgement and one that matches no difference', async () => {
    const partial = fake({ file: INCIDENT_FILE, running: [INCIDENT_RUNNING] });
    assert.equal(await run(allowAll(['ONLINE_ENABLED', 'PUSH_ENABLED']), partial.deps), 1);
    assert.equal(partial.calls.deploy, 0);
    assert.match(partial.text(), /APPLE_IAP_APP_ID: differs .* not acknowledged/);
    const unused = fake({ file: SAME });
    assert.equal(await run(allowAll(['ONLINE_ENABLED']), unused.deps), 1);
    assert.equal(unused.calls.deploy, 0);
    assert.match(unused.text(), /nothing to allow/);
    assert.doesNotMatch(unused.text(), /npm run deploy:beta --/);
  });
  it('e. --check compares and never deploys', async () => {
    const same = fake({ file: SAME });
    assert.equal(await run(['--check'], same.deps), 0);
    assert.equal(same.calls.deploy, 0);
    assert.match(same.text(), /\/health now: enabled=true/);
    const differs = fake({ file: INCIDENT_FILE, running: [INCIDENT_RUNNING] });
    assert.equal(await run(['--check'], differs.deps), 1);
    assert.equal(differs.calls.deploy, 0);
  });
  it('f. deploys nothing when the running variables cannot be read', async () => {
    for (const wranglerJson of [
      () => {
        throw new Error('wrangler deployments status exited with status 1');
      },
      () => 'garbage',
      (args: string[]) => (args[0] === 'deployments' ? status(V1) : { resources: {} }),
    ]) {
      const { deps, calls, text } = fake({ file: SAME, wranglerJson });
      assert.equal(await run([], deps), 1);
      assert.equal(calls.deploy, 0);
      assert.match(text(), /could not be read/);
      assert.match(text(), /Nothing was deployed/);
    }
  });
  it('g. fails when /health changes after a deployment without acknowledged changes', async () => {
    const { deps, calls, text } = fake({
      file: SAME,
      health: [UP, { ...UP, onlineEnabled: false }],
    });
    assert.equal(await run([], deps), 1);
    assert.equal(calls.deploy, 1);
    assert.match(text(), /onlineEnabled: true -> false/);
    assert.match(text(), /wrangler rollback/);
  });
  it('g2. keeps the /health check when a change was acknowledged', async () => {
    const file = { ...SAME, APPLE_IAP_APP_ID: '1' };
    const running = [{ ...SAME, APPLE_IAP_APP_ID: '2' }];
    // An acknowledged variable that is not a /health switch excuses nothing.
    const unrelated = fake({ file, running, health: [UP, { ...UP, onlineEnabled: false }] });
    assert.equal(await run(allowAll(['APPLE_IAP_APP_ID']), unrelated.deps), 1);
    assert.equal(unrelated.calls.deploy, 1);
    assert.match(unrelated.text(), /onlineEnabled: true -> false/);
    // A late change is still caught: every read after the deployment is compared.
    const late = fake({ file, running, health: [UP, UP, UP, { ...UP, enabled: false }] });
    assert.equal(await run(allowAll(['APPLE_IAP_APP_ID']), late.deps), 1);
    assert.match(late.text(), /enabled: true -> false/);
    // Acknowledging a switch excuses its own flag and no other.
    const off = { ...SAME, ONLINE_ENABLED: '0' };
    const down = { ...UP, onlineEnabled: false };
    const own = fake({ file: off, running: [SAME], health: [UP, down, down, down] });
    assert.equal(await run(allowAll(['ONLINE_ENABLED']), own.deps), 0);
    assert.match(own.text(), /No other \/health flag changed/);
    const other = fake({
      file: off,
      running: [SAME],
      health: [UP, { ...down, passVerificationEnabled: false }],
    });
    assert.equal(await run(allowAll(['ONLINE_ENABLED']), other.deps), 1);
    assert.match(other.text(), /passVerificationEnabled: true -> false/);
    assert.doesNotMatch(other.text(), /onlineEnabled: true -> false/);
  });
  it('g3. an acknowledged switch has to reach the state wrangler.toml asks for', async () => {
    const file = { ...SAME, SERVICE_ENABLED: '0' };
    const stopped = { ...UP, enabled: false };
    // The kill switch: a first reading that is still the previous version is tolerated.
    const done = fake({ file, running: [SAME], health: [UP, UP, stopped, stopped] });
    assert.equal(await run(allowAll(['SERVICE_ENABLED']), done.deps), 0);
    assert.match(done.text(), /enabled=false/);
    // Never observed: the deployment is not reported as a success.
    const stale = fake({ file, running: [SAME], health: [UP, UP, UP, UP] });
    assert.equal(await run(allowAll(['SERVICE_ENABLED']), stale.deps), 1);
    assert.equal(stale.calls.deploy, 1);
    assert.match(
      stale.text(),
      /enabled: wrangler.toml SERVICE_ENABLED = "0" asks for false, read true/,
    );
    assert.doesNotMatch(stale.text(), /Result: deployed with the acknowledged/);
    // Without a reading before, the requested state is still required.
    const blind = fake({ file, running: [SAME], health: [null, UP, UP, UP] });
    assert.equal(await run(allowAll(['SERVICE_ENABLED']), blind.deps), 1);
    const blindDone = fake({ file, running: [SAME], health: [null, UP, stopped] });
    assert.equal(await run(allowAll(['SERVICE_ENABLED']), blindDone.deps), 0);
    assert.equal(blindDone.calls.health, 3);
  });
  it('the Worker implements the /health switches the guard assumes', () => {
    const read = (path: string) =>
      readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8');
    assert.deepEqual(HEALTH_SWITCH, {
      enabled: 'SERVICE_ENABLED',
      onlineEnabled: 'ONLINE_ENABLED',
    });
    const hint = 'the /health route changed: update HEALTH_SWITCH in scripts/deployGuard.ts';
    assert.ok(read('src/index.ts').includes("enabled: env.SERVICE_ENABLED === '1',"), hint);
    assert.ok(read('src/index.ts').includes('onlineEnabled: onlineEnabled(env),'), hint);
    assert.ok(
      read('src/onlineRoutes.ts').includes("return env.ONLINE_ENABLED === '1' && !!env.ONLINE;"),
      hint,
    );
  });
  it('h. deploys without a before reading, but fails when /health never answers after', async () => {
    const noBefore = fake({ file: SAME, health: [null, UP] });
    assert.equal(await run([], noBefore.deps), 0);
    assert.equal(noBefore.calls.deploy, 1);
    assert.match(noBefore.text(), /WARNING/);
    const noAfter = fake({ file: SAME, health: [UP, null, null, null] });
    assert.equal(await run([], noAfter.deps), 1);
    assert.equal(noAfter.calls.deploy, 1);
    assert.equal(noAfter.calls.health, 4);
    assert.match(noAfter.text(), /could not be read after the deployment/);
  });
  it('i. reports a failed deployment and does not read /health after it', async () => {
    const { deps, calls, text } = fake({ file: SAME, deployStatus: 3 });
    assert.equal(await run([], deps), 3);
    assert.equal(calls.health, 1);
    assert.match(text(), /FAILED/);
    assert.doesNotMatch(text(), /Result: deployed/);
  });
  it('j. compares every version of the latest deployment and names the one that differs', async () => {
    const { deps, calls, text } = fake({
      file: SAME,
      running: [SAME, { ...SAME, PUSH_ENABLED: '0' }],
    });
    assert.equal(await run([], deps), 1);
    assert.equal(calls.deploy, 0);
    assert.deepEqual(calls.wrangler.slice(1), [
      ['versions', 'view', V1, '--json'],
      ['versions', 'view', V2, '--json'],
    ]);
    assert.ok(text().includes(`[version ${V2}] PUSH_ENABLED: running "0"`));
    assert.ok(!text().includes(`[version ${V1}] PUSH_ENABLED`));
  });
  it('k. refuses a variable that would replace a running secret, even when allowed', async () => {
    const file = { ...SAME, PASS_VERIFICATION_ENABLED: '1' };
    const { deps, calls, text } = fake({
      file,
      running: [SAME],
      secrets: ['PASS_VERIFICATION_ENABLED'],
    });
    assert.equal(await run(allowAll(['PASS_VERIFICATION_ENABLED']), deps), 1);
    assert.equal(calls.deploy, 0);
    assert.match(text(), /REPLACE the secret/);
  });
  it('l. never prints the account_id', async () => {
    for (const [file, argv] of [
      [SAME, []],
      [SAME, ['--check']],
      [INCIDENT_FILE, []],
    ] as const) {
      const { deps, text } = fake({ file, running: [INCIDENT_RUNNING] });
      await run([...argv], deps);
      assert.ok(!text().includes('acct-should-not-appear'));
    }
  });
  it('m. waits through deps.sleep only', async () => {
    const { deps, calls } = fake({ file: SAME });
    const started = Date.now();
    assert.equal(await run([], deps), 0);
    assert.deepEqual(calls.sleep, [3000, 5000, 5000]);
    assert.ok(Date.now() - started < 1000);
  });
  it('prints the usage and calls nothing on a usage error', async () => {
    const { deps, calls, text } = fake({ file: SAME });
    assert.equal(await run(['--var', 'ONLINE_ENABLED:0'], deps), 2);
    assert.equal(calls.wrangler.length + calls.deploy + calls.health, 0);
    assert.match(text(), /Usage:/);
  });
});
