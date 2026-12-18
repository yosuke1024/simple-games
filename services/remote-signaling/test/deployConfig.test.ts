import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const serviceFile = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const wrangler = createRequire(import.meta.url)('wrangler') as {
  unstable_readConfig(args: { config: string }): unknown;
};
const config = wrangler.unstable_readConfig({ config: serviceFile('wrangler.toml') }) as {
  vars?: Record<string, unknown>;
  keep_vars?: unknown;
  env?: Record<string, unknown>;
};

// These are the values production runs with. A deployment uploads the file as it is, so
// changing a value here is changing production on the next deployment: it belongs in the same
// reviewed commit as the wrangler.toml change, and is deployed with
// `npm run deploy:beta -- --allow-change NAME`.
const PRODUCTION_VARS = {
  SERVICE_ENABLED: '1',
  ONLINE_ENABLED: '1',
  PUSH_ENABLED: '1',
  ONLINE_ENVIRONMENT: 'production',
  ONLINE_CLUB_ORIGINS: 'https://club.pixapps.ai',
  ALLOW_TEST_PURCHASES: '0',
  APPLE_IAP_APP_ID: '6802321137',
};
// Provisioned with `wrangler secret put`; a deployment keeps them. Never put one in [vars].
const SECRETS = [
  'SIGNING_SECRET',
  'APNS_KEY_ID',
  'APNS_TEAM_ID',
  'APNS_PRIVATE_KEY',
  'APNS_TOPIC',
  'FCM_SERVICE_ACCOUNT_JSON',
  'APPLE_IAP_KEY_ID',
  'APPLE_IAP_ISSUER_ID',
  'APPLE_IAP_PRIVATE_KEY',
  'PLAY_BILLING_SERVICE_ACCOUNT_JSON',
  'CLUB_VERIFICATION_SECRET',
  'ONLINE_ERASURE_SECRET',
  'PASS_VERIFICATION_ENABLED',
  'PASS_VERIFICATION_SECRET',
  'ADMOB_ANDROID_REWARDED_UNIT',
  'ADMOB_IOS_REWARDED_UNIT',
  'ADMOB_TEST_ANDROID_REWARDED_UNIT',
  'ADMOB_TEST_IOS_REWARDED_UNIT',
];
const BINDING_TYPES = ['DurableObjectNamespace', 'RateLimit'];

function envMembers(): Map<string, string> {
  const source = readFileSync(serviceFile('src/env.ts'), 'utf8');
  const body = /export interface Env \{\n([\s\S]*?)\n\}/.exec(source)?.[1] ?? '';
  const members = new Map<string, string>();
  for (const line of body.split('\n')) {
    // Comment lines and blank lines aside, every line must be one whole member, so a member
    // written in a form this parser does not know cannot slip through unclassified.
    if (/^\s*(\/\*\*|\*|\/\/|$)/.test(line)) continue;
    const match = /^ {2}([A-Za-z_][A-Za-z0-9_]*)\??: ([^;]+);$/.exec(line);
    assert.ok(match, `cannot parse this line of Env in src/env.ts: ${line.trim()}`);
    members.set(match[1] as string, (match[2] as string).trim());
  }
  return members;
}

describe('deployment config (wrangler.toml)', () => {
  it('[vars] holds exactly the values production runs with', () => {
    assert.deepEqual(
      { ...config.vars },
      PRODUCTION_VARS,
      'wrangler.toml [vars] differs from the pinned production values. A deployment uploads the ' +
        'file as it is. If production really should change, update the pin in this test in the ' +
        'same commit and deploy with `npm run deploy:beta -- --allow-change NAME`.',
    );
  });
  it('sets no keep_vars and no named environment', () => {
    assert.equal(config.keep_vars, undefined, 'remove keep_vars: it changes what a deploy deletes');
    assert.deepEqual(
      Object.keys(config.env ?? {}),
      [],
      'remove the named environment: deploy:beta deploys the top-level Worker only',
    );
  });
  it('classifies every variable the code reads as [vars] or a secret', () => {
    const members = envMembers();
    assert.ok(members.has('SIGNING_SECRET') && members.size >= 25, 'the Env parser found nothing');
    const vars = Object.keys(PRODUCTION_VARS);
    assert.deepEqual(
      vars.filter((name) => SECRETS.includes(name)),
      [],
      'a name is both a [vars] key and a secret',
    );
    for (const [name, type] of members) {
      if (BINDING_TYPES.includes(type)) continue;
      assert.equal(type, 'string', `Env.${name} has type ${type}: classify it in this test`);
      assert.equal(
        Number(vars.includes(name)) + Number(SECRETS.includes(name)),
        1,
        `Env.${name}: a variable the code reads must be declared either in wrangler.toml [vars] ` +
          "with production's value or in the secret list of this test, because a deployment " +
          'deletes plain variables that are not in the file',
      );
    }
    for (const name of [...vars, ...SECRETS])
      assert.ok(members.has(name), `${name} is not a member of Env in src/env.ts: remove it`);
  });
});

describe('deployment scripts (package.json)', () => {
  const scripts = (
    JSON.parse(readFileSync(serviceFile('package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    }
  ).scripts;
  it('deploys only through the guard', () => {
    assert.match(
      scripts['deploy:beta'] ?? '',
      /scripts\/deploy\.ts$/,
      'deploy:beta runs the guard',
    );
    assert.match(
      scripts['deploy:check'] ?? '',
      /scripts\/deploy\.ts --check$/,
      'deploy:check runs the guard with --check',
    );
    for (const [name, command] of Object.entries(scripts))
      assert.ok(
        !/wrangler deploy/.test(command) || /--dry-run/.test(command),
        `npm script ${name} runs \`wrangler deploy\` directly; deploy through scripts/deploy.ts`,
      );
  });
});
