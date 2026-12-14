import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readEnvFile } from '../../src/config/envFile.js';
import { createSite } from '../../src/create/createSite.js';
import { GitCommandFailedError } from '../../src/history/errors.js';
import { runGit } from '../../src/history/git.js';
import { readBackupRemote, type ConfiguredRemote } from '../../src/history/githubBackup.js';
import { createServer } from '../../src/server.js';
import { DEFAULT_SERVICE_ENDPOINTS, type ServerDependencies } from '../../src/serverDependencies.js';
import { setWranglerValue } from '../../src/site/wranglerConfig.js';
import { defaultNpmCommand } from '../../src/system/npmCommand.js';
import { creationFixture, sampleCreateRequest } from '../helpers/createSiteFixtures.js';
import { fakeEnvText } from '../helpers/fakeEnv.js';
import { TempFolders, writeFiles } from '../helpers/tempFolders.js';

/**
 * Opt-in (RUN_CF_TESTS=1, and cf-git-smoke.env present): the git-mode cycle (M6, D65) on the developer's
 * test account. cf-git-smoke.env names a throwaway GitHub repository and a Worker connected to it with
 * Workers Builds (guide workers-builds), plus a user token that can read builds. The test resets the
 * repository's main branch to a freshly created site first (a force push: test setup only, never product
 * behaviour). Credentials are never printed.
 */
const GIT_SMOKE_ENV = path.join(os.homedir(), '.cf-website-creator', 'sites', 'cf-git-smoke.env');
const SETTING_KEYS = ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_WORKER_NAME', 'GITHUB_REPO', 'GITHUB_TOKEN'] as const;
const CYCLE_TIMEOUT_MS = 30 * 60 * 1000;

interface ToolResult {
  isError?: boolean;
  content: { text?: string }[];
  structuredContent?: Record<string, unknown>;
}

describe.skipIf(process.env.RUN_CF_TESTS !== '1' || !existsSync(GIT_SMOKE_ENV))('git deploy with Workers Builds (live)', () => {
  const temp = new TempFolders();
  let settings: Record<(typeof SETTING_KEYS)[number], string>;
  let client: Client | undefined;
  let folder: string;

  beforeAll(async () => {
    const values = await readEnvFile(GIT_SMOKE_ENV);
    settings = Object.fromEntries(SETTING_KEYS.map((key) => [key, values.get(key) ?? ''])) as typeof settings;
  });

  afterAll(async () => {
    await client?.close();
    await temp.removeAll();
  }, CYCLE_TIMEOUT_MS);

  async function connectToFreshSite(): Promise<void> {
    const fixture = await creationFixture(temp);
    folder = fixture.folder;
    const dependencies: ServerDependencies = {
      ...fixture.dependencies, endpoints: DEFAULT_SERVICE_ENDPOINTS, npm: defaultNpmCommand(process.execPath, process.platform), fetch: globalThis.fetch, wait: (milliseconds) => sleep(milliseconds),
    };
    await createSite(sampleCreateRequest(folder), dependencies);
    await writeFiles(dependencies.locations.configHome, { [path.join('sites', 'sunrise-yoga.env')]: fakeEnvText({ ...settings, SITE_SOURCE_DIR: folder, DEPLOY_MODE: 'git' }) });
    await renameWorkerInSite(settings.CLOUDFLARE_WORKER_NAME);
    await resetGitHubToThisSite(dependencies);
    client = new Client({ name: 'live-git-deploy-test', version: '0.0.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await createServer(dependencies).connect(serverTransport);
    await client.connect(clientTransport);
  }

  /** Workers Builds deploys the Worker named in wrangler.jsonc, which must be the connected one. */
  async function renameWorkerInSite(workerName: string): Promise<void> {
    const wranglerPath = path.join(folder, 'wrangler.jsonc');
    await writeFile(wranglerPath, setWranglerValue(await readFile(wranglerPath, 'utf8'), 'name', workerName), 'utf8');
    await runGit(['-c', 'user.name=Live test', '-c', 'user.email=live-test@example.com', 'commit', '--quiet', '--all', '-m', 'Created the website'], { cwd: folder });
  }

  async function resetGitHubToThisSite(dependencies: ServerDependencies): Promise<void> {
    const remote = await readBackupRemote('sunrise-yoga', { locations: dependencies.locations, githubWeb: DEFAULT_SERVICE_ENDPOINTS.githubWeb });
    if (remote.kind !== 'configured') {
      throw new Error(`cf-git-smoke.env: ${remote.reason}`);
    }
    await pushWithToken(remote, ['push', '--quiet', '--force', remote.url, 'HEAD:refs/heads/main']);
    await pushWithToken(remote, ['push', '--quiet', remote.url, ':refs/heads/draft']).catch((error: unknown) => {
      if (!(error instanceof GitCommandFailedError)) {
        throw error;
      }
    });
  }

  function pushWithToken(remote: ConfiguredRemote, args: string[]): ReturnType<typeof runGit> {
    return runGit(args, { cwd: folder, extraEnv: remote.extraEnv, timeoutMs: 120_000 });
  }

  async function callTool(name: string, args: Record<string, unknown> = {}): Promise<ToolResult> {
    if (client === undefined) {
      throw new Error('connectToFreshSite first');
    }
    const result = await client.callTool({ name, arguments: { folder, ...args } }) as ToolResult;
    const serialized = JSON.stringify(result);
    expect(serialized.includes(settings.CLOUDFLARE_API_TOKEN) || serialized.includes(settings.GITHUB_TOKEN)).toBe(false);
    expect(result.isError, `${name}: ${result.content[0]?.text ?? ''}`).toBeUndefined();
    return result;
  }

  /** Edge caches can lag a few seconds behind a new deployment. */
  async function waitForPage(url: string, expected: (status: number, body: string) => boolean): Promise<boolean> {
    for (let attempt = 0; attempt < 45; attempt += 1) {
      const response = await fetch(url, { headers: { 'Cache-Control': 'no-cache' } });
      if (expected(response.status, await response.text())) {
        return true;
      }
      await sleep(4_000);
    }
    return false;
  }

  it('checks the setup, drafts on the draft branch, publishes through main, lists and rolls back', async () => {
    await connectToFreshSite();
    const builds = await callTool('setup_wizard', { step: 'verify-workers-builds' });
    expect(JSON.stringify(builds.structuredContent)).toContain('"cloudflare.builds"');

    await callTool('add_page', { title: 'Timetable', text: 'Mondays at six.' });
    const draft = await callTool('upload_draft');
    const draftUrl = draft.structuredContent?.versionUrl as string;
    expect(draftUrl).toMatch(/^https:\/\/.+\.workers\.dev$/);
    expect(await waitForPage(`${draftUrl}/timetable`, (status, body) => status === 200 && body.includes('Mondays at six'))).toBe(true);

    const published = await callTool('publish', { confirm: true });
    const liveUrl = published.structuredContent?.liveUrl as string;
    expect(published.content[0]?.text).toMatch(/^"Added the page "Timetable" \(\/timetable\)" is now live at /);
    expect(await waitForPage(`${liveUrl}/timetable`, (status, body) => status === 200 && body.includes('Mondays at six'))).toBe(true);

    const list = await callTool('list_live_versions');
    expect(list.content[0]?.text).toMatch(/^Live now at .+: "Added the page "Timetable" \(\/timetable\)" .+from GitHub/);
    const earlier = list.structuredContent?.earlier as { version?: { shortId: string; message: string } }[];
    const created = earlier.find((entry) => entry.version?.message === 'Created the website');
    expect(created).toBeDefined();

    const rollback = await callTool('rollback_live', { version: created?.version?.shortId, confirm: true });
    expect(rollback.content[0]?.text).toMatch(/^The live website is back to "Created the website"/);
    expect(existsSync(path.join(folder, 'src', 'content', 'pages', 'timetable.md'))).toBe(false);
    expect(await waitForPage(`${liveUrl}/timetable`, (status) => status === 404)).toBe(true);
  }, CYCLE_TIMEOUT_MS);
});
