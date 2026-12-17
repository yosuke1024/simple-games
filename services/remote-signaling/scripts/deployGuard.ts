// Deployment guard for the remote-signaling Worker. A plain `wrangler deploy` replaces the
// running plain variables with wrangler.toml's [vars] and deletes the ones the file does not
// list, so this compares the file with the running version first and deploys only when they
// match or every difference was acknowledged with --allow-change. All side effects are
// injected (Deps) so the logic is unit-tested with fakes; scripts/deploy.ts wires the real ones.

export const WORKER_NAME = 'simple-games-remote-beta';
export const HEALTH_FIELDS = ['enabled', 'onlineEnabled', 'passVerificationEnabled'] as const;
export type HealthField = (typeof HEALTH_FIELDS)[number];
export type Health = Record<HealthField, boolean>;
// The plain variable behind a /health flag: the flag is on exactly when the variable is "1"
// (the /health route in src/index.ts; test/deployGuard.test.ts pins that). A flag may change in
// a deployment only when its own variable was acknowledged, and it must then show the state
// wrangler.toml asks for. passVerificationEnabled follows Worker Secrets, which a deployment
// keeps, so nothing excuses a change in it.
export const HEALTH_SWITCH: Partial<Record<HealthField, string>> = {
  enabled: 'SERVICE_ENABLED',
  onlineEnabled: 'ONLINE_ENABLED',
};

export interface Args {
  check: boolean;
  allow: string[];
}

export interface RunningVersion {
  vars: Record<string, string>;
  secretNames: string[];
}

export interface VarDiff {
  name: string;
  kind: 'changed' | 'only-running' | 'only-file';
  file?: string;
  running?: string;
}

export interface Deps {
  /** The resolved wrangler config of wrangler.toml (wrangler's unstable_readConfig). */
  readConfig(): unknown;
  /** Runs wrangler with these arguments and returns its parsed JSON output; throws on failure. */
  wranglerJson(args: string[]): unknown;
  /** Runs `wrangler deploy` and returns its exit status. */
  deploy(): number;
  /** The three flags of the running Worker's /health, or null when they cannot be read. */
  health(): Promise<Health | null>;
  sleep(ms: number): Promise<void>;
  out(line: string): void;
}

export class UsageError extends Error {}

const NAME = /^[A-Z][A-Z0-9_]*$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const USAGE = [
  'Usage:',
  '  npm run deploy:check                                  compare only, never deploy',
  '  npm run deploy:beta                                   deploy when nothing differs',
  '  npm run deploy:beta -- --allow-change NAME [...]      deploy acknowledging these changes',
].join('\n');

export function parseArgs(argv: string[]): Args {
  let check = false;
  const allow: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] as string;
    if (arg === '--check') {
      if (check) throw new UsageError('--check was given twice');
      check = true;
    } else if (arg === '--allow-change') {
      const name = argv[i + 1];
      if (name === undefined || name.startsWith('-'))
        throw new UsageError('--allow-change needs a variable NAME after it');
      if (!NAME.test(name))
        throw new UsageError(`--allow-change ${name}: a NAME is upper case, e.g. ONLINE_ENABLED`);
      if (allow.includes(name)) throw new UsageError(`--allow-change ${name} was given twice`);
      allow.push(name);
      i++;
    } else if (/^--(var|vars|keep-vars)(=|$)/.test(arg)) {
      throw new UsageError(
        `${arg} is not accepted: variables are changed in wrangler.toml [vars], not on the ` +
          'command line, so the file stays what production runs with',
      );
    } else if (arg.startsWith('-')) {
      throw new UsageError(
        `${arg} is not accepted: this script deploys exactly wrangler.toml as committed ` +
          '(no --env, --name, --config or --dry-run; use `npm run build` for a dry run)',
      );
    } else {
      throw new UsageError(`unexpected argument "${arg}"`);
    }
  }
  if (check && allow.length > 0)
    throw new UsageError('--check never deploys, so --allow-change cannot be used with it');
  return { check, allow };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function fileVars(config: unknown): Record<string, string> {
  if (!isRecord(config)) throw new Error('wrangler.toml did not resolve to a config object');
  if (config.name !== WORKER_NAME)
    throw new Error(`wrangler.toml names a different Worker (expected ${WORKER_NAME})`);
  if (config.keep_vars)
    throw new Error('wrangler.toml sets keep_vars, which changes what a deployment deletes');
  const env = config.env;
  if (env !== undefined && (!isRecord(env) || Object.keys(env).length > 0))
    throw new Error('wrangler.toml declares a named environment; this Worker has none');
  const vars = config.vars ?? {};
  if (!isRecord(vars)) throw new Error('wrangler.toml [vars] is not a table');
  const result: Record<string, string> = {};
  for (const [name, value] of Object.entries(vars)) {
    if (typeof value !== 'string')
      throw new Error(`wrangler.toml [vars] ${name} is a ${typeof value}; write it as a string`);
    result[name] = value;
  }
  return result;
}

export function versionIds(statusJson: unknown): string[] {
  if (!isRecord(statusJson) || !Array.isArray(statusJson.versions))
    throw new Error('the deployment status has no "versions" list');
  if (statusJson.versions.length === 0) throw new Error('the latest deployment lists no version');
  return statusJson.versions.map((version: unknown) => {
    if (!isRecord(version) || typeof version.version_id !== 'string')
      throw new Error('a version of the latest deployment has no version_id');
    if (!UUID.test(version.version_id))
      throw new Error('a version_id of the latest deployment is not a UUID');
    return version.version_id;
  });
}

export function runningVars(versionJson: unknown): RunningVersion {
  const resources = isRecord(versionJson) ? versionJson.resources : undefined;
  const bindings = isRecord(resources) ? resources.bindings : undefined;
  if (!Array.isArray(bindings)) throw new Error('the version has no resources.bindings list');
  const vars: Record<string, string> = {};
  const secretNames: string[] = [];
  for (const binding of bindings as unknown[]) {
    if (!isRecord(binding) || typeof binding.name !== 'string')
      throw new Error('a binding of the version has no name');
    const { name, type } = binding;
    if (type === 'plain_text') {
      if (typeof binding.text !== 'string')
        throw new Error(`the plain_text binding ${name} has no text`);
      vars[name] = binding.text;
    } else if (type === 'json') {
      const text = JSON.stringify(binding.json);
      if (typeof text !== 'string') throw new Error(`the json binding ${name} has no value`);
      vars[name] = text;
    } else if (type === 'secret_text' || type === 'secret_key') {
      secretNames.push(name);
    }
  }
  return { vars, secretNames: secretNames.sort() };
}

const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function diffVars(file: Record<string, string>, running: Record<string, string>) {
  const names = [...new Set([...Object.keys(file), ...Object.keys(running)])].sort(byName);
  const diffs: VarDiff[] = [];
  for (const name of names) {
    const inFile = Object.hasOwn(file, name);
    const inRunning = Object.hasOwn(running, name);
    if (inFile && inRunning) {
      if (file[name] !== running[name])
        diffs.push({ name, kind: 'changed', file: file[name], running: running[name] });
    } else if (inFile) diffs.push({ name, kind: 'only-file', file: file[name] });
    else diffs.push({ name, kind: 'only-running', running: running[name] });
  }
  return diffs;
}

const quote = (value: string | undefined) => JSON.stringify(value ?? '');

function consequence(diff: VarDiff): string {
  if (diff.kind === 'changed')
    return `${diff.name}: running ${quote(diff.running)}, wrangler.toml ${quote(diff.file)} - a deployment would change it`;
  if (diff.kind === 'only-running')
    return `${diff.name}: set in the running version, missing from wrangler.toml - a deployment would DELETE it`;
  return `${diff.name}: in wrangler.toml, not in the running version - a deployment would add it`;
}

const formatHealth = (health: Health) =>
  HEALTH_FIELDS.map((field) => `${field}=${health[field]}`).join(' ');

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export async function run(argv: string[], deps: Deps): Promise<number> {
  const { out } = deps;
  let args: Args;
  try {
    args = parseArgs(argv);
  } catch (error) {
    out(`Usage error: ${message(error)}`);
    out(USAGE);
    return 2;
  }

  let file: Record<string, string>;
  try {
    file = fileVars(deps.readConfig());
  } catch (error) {
    out('wrangler.toml could not be used. Nothing was deployed.');
    out(`Reason: ${message(error)}`);
    return 1;
  }

  const versions: Array<RunningVersion & { id: string }> = [];
  try {
    const ids = versionIds(deps.wranglerJson(['deployments', 'status', '--json']));
    for (const id of ids)
      versions.push({ id, ...runningVars(deps.wranglerJson(['versions', 'view', id, '--json'])) });
  } catch (error) {
    out('The running variables could not be read, so they cannot be compared with');
    out('wrangler.toml. Nothing was deployed.');
    out(`Reason: ${message(error)}`);
    return 1;
  }

  const several = versions.length > 1;
  const differing = new Set<string>();
  const collisions: string[] = [];
  out(`Worker ${WORKER_NAME}: the latest deployment runs ${versions.length} version(s).`);
  for (const version of versions) {
    const where = several ? `[version ${version.id}] ` : '';
    const diffs = diffVars(file, version.vars);
    const byNameDiff = new Map(diffs.map((diff) => [diff.name, diff]));
    out('');
    out(`wrangler.toml [vars] compared with the running version ${version.id}:`);
    for (const name of Object.keys(file).sort(byName)) {
      const diff = byNameDiff.get(name);
      const status = version.secretNames.includes(name)
        ? 'a SECRET in the running version'
        : !diff
          ? 'same as running'
          : diff.kind === 'changed'
            ? 'DIFFERENT value'
            : 'not in the running version';
      out(`  ${name} = ${quote(file[name])}: ${status}`);
    }
    for (const name of Object.keys(file).sort(byName)) {
      if (!version.secretNames.includes(name)) continue;
      collisions.push(name);
      out(
        `${where}${name}: a Worker Secret in the running version and a variable in wrangler.toml` +
          ' - a deployment would REPLACE the secret. Remove it from [vars]; this cannot be allowed.',
      );
    }
    if (diffs.length === 0) out(`${where}No difference: a deployment keeps every variable.`);
    else out(`${where}Differences (${diffs.length}):`);
    for (const diff of diffs) {
      differing.add(diff.name);
      out(`  ${where}${consequence(diff)}`);
    }
  }
  out('');

  if (args.check) {
    const health = await deps.health();
    out(health ? `/health now: ${formatHealth(health)}` : '/health could not be read.');
    const clean = differing.size === 0 && collisions.length === 0;
    out(
      clean
        ? 'Check passed: wrangler.toml matches the running version. Nothing was deployed.'
        : 'Check FAILED: wrangler.toml does not match the running version. Nothing was deployed.',
    );
    return clean ? 0 : 1;
  }

  if (collisions.length > 0) {
    out('Refused: wrangler.toml would replace a running secret. Nothing was deployed.');
    return 1;
  }
  const allow = new Set(args.allow);
  const unacknowledged = [...differing].filter((name) => !allow.has(name)).sort(byName);
  const unused = args.allow.filter((name) => !differing.has(name)).sort(byName);
  if (unacknowledged.length > 0 || unused.length > 0) {
    out('Refused. Nothing was deployed.');
    for (const name of unacknowledged)
      out(`  ${name}: differs from the running version and was not acknowledged`);
    for (const name of unused)
      out(`  --allow-change ${name}: ${name} does not differ - nothing to allow`);
    if (differing.size > 0) {
      out('');
      out('Run this only if every change listed above is intended; otherwise make wrangler.toml');
      out('match what is running:');
      const flags = [...differing].sort(byName).map((name) => `--allow-change ${name}`);
      out(`  npm run deploy:beta -- ${flags.join(' ')}`);
    }
    return 1;
  }

  const before = await deps.health();
  if (before) out(`/health before: ${formatHealth(before)}`);
  else out('WARNING: /health could not be read before deploying; no before/after check.');

  out('Deploying wrangler.toml with `wrangler deploy` ...');
  const status = deps.deploy();
  if (status !== 0) {
    out(`The deployment FAILED (wrangler exited with status ${status}).`);
    return Number.isInteger(status) && status > 0 ? status : 1;
  }

  const acknowledged = args.allow.length > 0;
  // The flags whose own variable was acknowledged, with the state wrangler.toml asks for.
  const requested = new Map<HealthField, boolean>();
  for (const field of HEALTH_FIELDS) {
    const name = HEALTH_SWITCH[field];
    if (name !== undefined && allow.has(name)) requested.set(field, file[name] === '1');
  }
  let after: Health | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    await deps.sleep(attempt === 0 ? 3000 : 5000);
    const read = await deps.health();
    if (!read) continue;
    after = read;
    if (!before) {
      // Nothing to compare with: stop as soon as every requested state shows.
      if ([...requested].every(([field, state]) => read[field] === state)) break;
      continue;
    }
    const changed = HEALTH_FIELDS.filter(
      (field) => !requested.has(field) && read[field] !== before[field],
    );
    if (changed.length > 0) {
      out('/health CHANGED after the deployment:');
      for (const field of changed) out(`  ${field}: ${before[field]} -> ${read[field]}`);
      out('No acknowledged change explains this: a /health flag may change only when its own');
      out('variable (SERVICE_ENABLED, ONLINE_ENABLED) was acknowledged.');
      out('Restore the previous version with `npx wrangler rollback`, or correct wrangler.toml');
      out('and deploy again.');
      out('Result: deployed, but the service changed - investigate now.');
      return 1;
    }
  }
  if (!after) {
    out('/health could not be read after the deployment. Check the service by hand now.');
    out('Result: deployed, but not confirmed.');
    return 1;
  }
  // An early reading may still be the previous version, so the last one decides.
  const missed = [...requested].filter(([field, state]) => after[field] !== state);
  if (missed.length > 0) {
    out('/health does not show the acknowledged change:');
    for (const [field, state] of missed) {
      const name = HEALTH_SWITCH[field] as string;
      out(
        `  ${field}: wrangler.toml ${name} = ${quote(file[name])} asks for ${state}, read ${after[field]}`,
      );
    }
    out('Read /health again by hand. If it stays like this, the deployment did not take effect.');
    out('Result: deployed, but the requested state was not observed.');
    return 1;
  }
  if (acknowledged) {
    out(`/health before: ${before ? formatHealth(before) : 'not read'}`);
    out(`/health after:  ${formatHealth(after)}`);
    out(
      `Result: deployed with the acknowledged change(s): ${args.allow.join(', ')}.` +
        (before ? ' No other /health flag changed.' : ' /health could not be compared.'),
    );
  } else if (!before) {
    out(`/health after: ${formatHealth(after)}`);
    out('Result: deployed; the variables matched, /health could not be compared.');
  } else {
    out(`/health after: ${formatHealth(after)}`);
    out('Result: deployed; the variables matched and /health is unchanged.');
  }
  return 0;
}
