// Stands in for the site's own wrangler (node_modules/wrangler/bin/wrangler.js) in tests.
// Records each run (FAKE_WRANGLER_RECORD) so the fake Cloudflare API learns about uploads, and writes
// the same output-file entries real wrangler writes to WRANGLER_OUTPUT_FILE_PATH.
// FAKE_WRANGLER_ERROR makes it fail with that text; FAKE_WRANGLER_NO_PREVIEW leaves out the draft link.
import { randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const option = (name) => {
  const index = args.indexOf(`--${name}`);
  return index === -1 ? undefined : args[index + 1];
};

if (process.env.FAKE_WRANGLER_ERROR) {
  console.error(process.env.FAKE_WRANGLER_ERROR);
  process.exit(1);
}

const command = args[0] === 'versions' ? `versions ${args[1]}` : args[0];
const configFile = path.join(process.cwd(), 'wrangler.json');
const workerName = option('name') ?? JSON.parse(readFileSync(configFile, 'utf8')).name;
const versionId = randomUUID();
const record = {
  command, args, cwd: process.cwd(), workerName, versionId, message: option('message'), tag: option('tag'),
  token: process.env.CLOUDFLARE_API_TOKEN, accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
  builtSite: existsSync(path.join(process.cwd(), 'dist', 'index.html')),
  placeholderPage: command === 'deploy' ? readFileSync(path.join(process.cwd(), 'public', 'index.html'), 'utf8') : undefined,
};
if (process.env.FAKE_WRANGLER_RECORD) {
  appendFileSync(process.env.FAKE_WRANGLER_RECORD, `${JSON.stringify(record)}\n`);
}
const subdomain = process.env.FAKE_WRANGLER_SUBDOMAIN ?? 'raf-test';
const previewUrl = process.env.FAKE_WRANGLER_NO_PREVIEW ? null : `https://${versionId.slice(0, 8)}-${workerName}.${subdomain}.workers.dev`;
const entry = command === 'versions upload'
  ? { type: 'version-upload', version: 1, worker_name: workerName, version_id: versionId, preview_url: previewUrl }
  : { type: 'deploy', version: 1, worker_name: workerName, version_id: versionId };
appendFileSync(process.env.WRANGLER_OUTPUT_FILE_PATH, `${JSON.stringify({ type: 'wrangler-session', version: 1 })}\n${JSON.stringify(entry)}\n`);
process.stdout.write(`Uploaded ${workerName}\nWorker Version ID: ${versionId}\n`);
