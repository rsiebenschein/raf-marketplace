import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readEnvFile } from '../../src/config/envFile.js';
import { createSite } from '../../src/create/createSite.js';
import { runGit } from '../../src/history/git.js';
import { createServer } from '../../src/server.js';
import type { ServerDependencies } from '../../src/serverDependencies.js';
import { runSetupWizard } from '../../src/setup/setupWizard.js';
import { defaultNpmCommand } from '../../src/system/npmCommand.js';
import { creationFixture, sampleCreateRequest } from '../helpers/createSiteFixtures.js';
import { isWorkingTreeClean } from '../helpers/editingSite.js';
import { fakeEnvText } from '../helpers/fakeEnv.js';
import { TempFolders, writeFiles } from '../helpers/tempFolders.js';

/**
 * Opt-in (RUN_CF_TESTS=1): the whole direct-deploy cycle on a throwaway Worker in the developer's
 * test account (doc 10): first upload (placeholder), publish, second draft, publish, list, rollback.
 * Needs the internet (npm ci). Credentials come from cf-smoke.env and are never printed.
 */
const SMOKE_ENV = path.join(os.homedir(), '.cf-website-creator', 'sites', 'cf-smoke.env');
const WORKER = 'cfwc-live-test';
const CYCLE_TIMEOUT_MS = 15 * 60 * 1000;

interface ToolResult {
  isError?: boolean;
  content: { text?: string }[];
  structuredContent?: Record<string, unknown>;
}

describe.skipIf(process.env.RUN_CF_TESTS !== '1')('direct deploy on Cloudflare (live)', () => {
  const temp = new TempFolders();
  let credentials: { token: string; accountId: string };
  let client: Client | undefined;
  let folder: string;

  beforeAll(async () => {
    const values = await readEnvFile(SMOKE_ENV);
    credentials = { token: values.get('CLOUDFLARE_API_TOKEN') ?? '', accountId: values.get('CLOUDFLARE_ACCOUNT_ID') ?? '' };
    await deleteThrowawayWorker();
  }, CYCLE_TIMEOUT_MS);

  afterAll(async () => {
    await client?.close();
    await deleteThrowawayWorker();
    await temp.removeAll();
  }, CYCLE_TIMEOUT_MS);

  async function deleteThrowawayWorker(): Promise<void> {
    const url = `https://api.cloudflare.com/client/v4/accounts/${credentials.accountId}/workers/scripts/${WORKER}?force=true`;
    const response = await fetch(url, { method: 'DELETE', headers: { Authorization: `Bearer ${credentials.token}` } });
    expect([200, 404]).toContain(response.status);
  }

  async function connectToNewSite(): Promise<void> {
    const fixture = await creationFixture(temp);
    folder = fixture.folder;
    const dependencies: ServerDependencies = { ...fixture.dependencies, npm: defaultNpmCommand(process.execPath, process.platform), fetch: globalThis.fetch, wait: (milliseconds) => sleep(milliseconds) };
    await createSite(sampleCreateRequest(folder), dependencies);
    const env = { SITE_SOURCE_DIR: folder, CLOUDFLARE_WORKER_NAME: WORKER, CLOUDFLARE_API_TOKEN: credentials.token, CLOUDFLARE_ACCOUNT_ID: credentials.accountId, GITHUB_REPO: undefined };
    await writeFiles(dependencies.locations.configHome, { [path.join('sites', 'sunrise-yoga.env')]: fakeEnvText(env) });
    await runSetupWizard({ step: 'install-dependencies', folder }, dependencies);
    client = new Client({ name: 'live-deploy-test', version: '0.0.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await createServer(dependencies).connect(serverTransport);
    await client.connect(clientTransport);
  }

  async function callTool(name: string, args: Record<string, unknown> = {}): Promise<ToolResult> {
    if (client === undefined) {
      throw new Error('connectToNewSite first');
    }
    const result = await client.callTool({ name, arguments: { folder, ...args } }) as ToolResult;
    expect(JSON.stringify(result).includes(credentials.token)).toBe(false);
    expect(result.isError, `${name}: ${result.content[0]?.text ?? ''}`).toBeUndefined();
    return result;
  }

  /** Edge caches can lag a few seconds behind a new deployment. */
  async function waitForPage(url: string, expected: (status: number, body: string) => boolean): Promise<boolean> {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const response = await fetch(url, { headers: { 'Cache-Control': 'no-cache' } });
      if (expected(response.status, await response.text())) {
        return true;
      }
      await sleep(4_000);
    }
    return false;
  }

  it('drafts, publishes, lists and rolls back, keeping the files in line', async () => {
    await connectToNewSite();
    const liveUrl = `https://${WORKER}.raf-test.workers.dev`;

    const first = await callTool('upload_draft');
    expect(first.structuredContent).toMatchObject({ createdWorker: true, state: 'draft', health: { reachable: true } });
    const firstUrl = first.structuredContent?.versionUrl as string;
    expect(firstUrl).toMatch(new RegExp(`^https://[0-9a-f]{8}-${WORKER}\\.raf-test\\.workers\\.dev$`));
    expect(await waitForPage(firstUrl, (status, body) => status === 200 && body.includes('Sunrise Yoga'))).toBe(true);
    expect(await waitForPage(liveUrl, (_status, body) => body.includes('being prepared'))).toBe(true);
    expect(await isWorkingTreeClean(folder)).toBe(true);
    const firstCommit = (await runGit(['rev-parse', 'HEAD'], { cwd: folder })).stdout.trim();

    expect((await callTool('publish', { confirm: true })).content[0]?.text).toMatch(/^"Created the website" is now live at /);
    expect(await waitForPage(liveUrl, (status, body) => status === 200 && body.includes('Sunrise Yoga') && !body.includes('being prepared'))).toBe(true);

    await callTool('add_page', { title: 'Timetable', text: 'Mondays at six.' });
    await callTool('upload_draft');
    await callTool('publish', { confirm: true });
    expect(await waitForPage(`${liveUrl}/timetable`, (status, body) => status === 200 && body.includes('Mondays at six'))).toBe(true);

    const list = await callTool('list_live_versions');
    expect(list.content[0]?.text).toMatch(/^Live now at .+: "Added the page "Timetable" \(\/timetable\)" .+by Claude/);
    const earlier = list.structuredContent?.earlier as { version?: { shortId: string; commit?: string; message: string } }[];
    expect(earlier.map((entry) => entry.version?.message)).toEqual(['Created the website', 'Placeholder page until the first publish']);
    expect(earlier[0]?.version?.commit).toBe(firstCommit);

    const rollback = await callTool('rollback_live', { version: earlier[0]?.version?.shortId, confirm: true });
    expect(rollback.content[0]?.text).toMatch(/^The live website is back to "Created the website"/);
    expect(existsSync(path.join(folder, 'src', 'content', 'pages', 'timetable.md'))).toBe(false);
    expect(await waitForPage(`${liveUrl}/timetable`, (status) => status === 404)).toBe(true);
  }, CYCLE_TIMEOUT_MS);
});
