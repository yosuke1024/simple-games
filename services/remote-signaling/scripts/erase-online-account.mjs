// Support-only, narrowly scoped erasure. Codes and credentials never go in command arguments.
import fs from 'node:fs';

const [action, ...args] = process.argv.slice(2);
const options = Object.fromEntries(
  args.reduce((out, value, index) => {
    if (index % 2 === 0) out.push([value, args[index + 1]]);
    return out;
  }, []),
);
const allowed = new Set(['--code-file', '--secret-file', '--out', '--preview-file', '--account']);
if (
  !['preview', 'confirm'].includes(action) ||
  args.length % 2 ||
  Object.keys(options).some((key) => !allowed.has(key))
) {
  throw new Error(
    'Usage: preview --code-file PATH --secret-file PATH --out PATH; confirm --code-file PATH --secret-file PATH --preview-file PATH --account PREVIEW_ACCOUNT_ID',
  );
}
function privateText(path) {
  if (!path || !fs.statSync(path).isFile() || fs.statSync(path).mode & 0o077)
    throw new Error('Input files must be private (mode 0600)');
  return fs.readFileSync(path, 'utf8').trim();
}
const requestCode = privateText(options['--code-file']);
const secret = privateText(options['--secret-file']);
if (!/^[a-f0-9]{64}$/.test(requestCode) || !/^[A-Za-z0-9_.-]{32,2048}$/.test(secret))
  throw new Error('Invalid private input');
let body = { requestCode };
if (action === 'confirm') {
  const preview = JSON.parse(privateText(options['--preview-file']));
  if (
    !/^[a-f0-9]{32}$/.test(options['--account'] ?? '') ||
    options['--account'] !== preview.accountId ||
    !Number.isFinite(preview.expires) ||
    preview.expires <= Date.now()
  )
    throw new Error('Confirm the unexpired preview account ID explicitly');
  body = { ...body, confirmationToken: preview.confirmationToken };
} else if (!options['--out']) throw new Error('A private preview output file is required');
const response = await fetch(
  `https://simple-games-remote-beta.snapmeal.workers.dev/v2/online/support/${action === 'preview' ? 'erasure-preview' : 'erase'}`,
  {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: {
      Origin: 'https://localhost',
      Authorization: `Bearer ${secret}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  },
);
if (!response.ok)
  throw new Error(
    `Support request failed: HTTP ${response.status}. No credentials or response body logged.`,
  );
const result = await response.json();
if (action === 'preview') {
  fs.writeFileSync(options['--out'], JSON.stringify(result, null, 2), { mode: 0o600, flag: 'wx' });
  console.log(
    JSON.stringify({ accountId: result.accountId, counts: result.counts, expires: result.expires }),
  );
} else console.log(JSON.stringify({ deleted: result.deleted, counts: result.counts }));
