import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runGit } from '../src/history/git.js';
import { createServer } from '../src/server.js';
import { createDeploySite, type DeploySiteFixture } from './helpers/deploySite.js';
import { commitMessages } from './helpers/editingSite.js';
import { expectNoSecretIn } from './helpers/fakeEnv.js';
import type { FakeWorkersBuilds } from './helpers/fakeWorkersBuilds.js';
import { TempFolders } from './helpers/tempFolders.js';

const FAILED_BUILD_LOG = `Cloning repository...\n> astro build\nThe menu links to pages that don't exist: "Ghost" (/ghost). Add a file in src/content/pages or fix src/data/navigation.json.\nnpm error code 1\nFailed: error occurred while running build command`;

interface ToolResult {
  isError?: boolean;
  content: { type: string; text?: string }[];
  structuredContent?: Record<string, unknown>;
}

describe('deploy tools over MCP (M6, git mode)', () => {
  const temp = new TempFolders();
  let client: Client;
  let site: DeploySiteFixture;
  let builds: FakeWorkersBuilds;

  async function connect(): Promise<void> {
    site = await createDeploySite(temp, { mode: 'git' });
    if (site.cloudflare.workersBuilds === undefined) {
      throw new Error('git-mode fixture without Workers Builds');
    }
    builds = site.cloudflare.workersBuilds;
    client = new Client({ name: 'git-deploy-contract-test', version: '0.0.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await createServer(site.dependencies).connect(serverTransport);
    await client.connect(clientTransport);
  }

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    await client.close();
    await temp.removeAll();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  async function callTool(name: string, args: Record<string, unknown> = {}): Promise<ToolResult> {
    const result = await client.callTool({ name, arguments: { folder: site.folder, ...args } }) as ToolResult;
    expectNoSecretIn(JSON.stringify(result));
    return result;
  }

  const text = (result: ToolResult): string => result.content[0]?.text ?? '';
  const head = async (): Promise<string> => (await runGit(['rev-parse', 'HEAD'], { cwd: site.folder })).stdout.trim();
  const githubTip = async (branch: string): Promise<string | undefined> => {
    const { stdout } = await runGit(['--git-dir', site.githubRepository, 'for-each-ref', '--format=%(objectname)', `refs/heads/${branch}`], { cwd: site.folder });
    return stdout.trim() === '' ? undefined : stdout.trim();
  };

  async function setEnvLine(key: string, value: string): Promise<void> {
    const envPath = path.join(site.dependencies.locations.configHome, 'sites', 'sunrise-yoga.env');
    const current = await readFile(envPath, 'utf8');
    await writeFile(envPath, current.replace(new RegExp(`^${key}=.*$`, 'm'), `${key}=${value}`), 'utf8');
  }

  async function draftAndPublish(): Promise<ToolResult> {
    expect((await callTool('upload_draft')).isError).toBeUndefined();
    return callTool('publish', { confirm: true });
  }

  it('upload_draft pushes the draft branch and gives the Preview link of that build; main stays untouched', async () => {
    await connect();
    builds.pollsPerBuild = 3;
    const result = await callTool('upload_draft');
    const draftBuild = builds.builds.at(-1);
    expect(result.isError).toBeUndefined();
    expect(await githubTip('draft')).toBe(await head());
    expect(await githubTip('main')).toBeUndefined();
    expect(draftBuild?.build_trigger_metadata.branch).toBe('draft');
    expect(result.structuredContent).toMatchObject({ versionId: draftBuild?.build_uuid, versionUrl: draftBuild?.preview_url, state: 'draft', reused: false, createdWorker: false });
    expect(text(result)).toMatch(/^Here is the draft: https:\/\/[0-9a-f]{8}-sunrise-yoga\.raf-test\.workers\.dev\. It shows the latest saved change \("Created the website"\)/);
    expect(site.cloudflare.deployments).toEqual([]);
    expect((await callTool('upload_draft')).structuredContent).toMatchObject({ versionId: draftBuild?.build_uuid, reused: true });
  });

  it('without a Preview URL on the build, the draft link is the draft branch\'s Preview address', async () => {
    await connect();
    builds.givesPreviewUrl = false;
    expect((await callTool('upload_draft')).structuredContent).toMatchObject({ versionUrl: 'https://draft-sunrise-yoga.raf-test.workers.dev' });
  });

  it('publish fast-forwards main; Cloudflare builds and deploys it; the history shows it came from GitHub', async () => {
    await connect();
    expect((await callTool('publish', { confirm: true })).structuredContent).toEqual({ errorCode: 'NO_DRAFT_FOR_CURRENT_FILES' });
    await callTool('upload_draft');
    expect((await callTool('publish')).structuredContent).toEqual({ errorCode: 'CONFIRMATION_REQUIRED' });
    expect(await githubTip('main')).toBeUndefined();
    const published = await callTool('publish', { confirm: true });
    expect(text(published)).toMatch(/^"Created the website" is now live at https:\/\/sunrise-yoga\.raf-test\.workers\.dev\./);
    expect(await githubTip('main')).toBe(await head());
    expect(site.cloudflare.deployments).toHaveLength(1);
    expect(text(await callTool('publish', { confirm: true }))).toBe('"Created the website" is already live; nothing changed.');
    const list = await callTool('list_live_versions');
    expect(text(list)).toMatch(/^Live now at https:\/\/sunrise-yoga\.raf-test\.workers\.dev: "Created the website" \(since .+, from GitHub \(built by Cloudflare\)\)/);
    expect(list.structuredContent?.outsideLiveChange).toBeUndefined();
  });

  it('a failed build explains the problem in plain words; nothing goes live', async () => {
    await connect();
    builds.failNextBuildWith = FAILED_BUILD_LOG;
    const failed = await callTool('upload_draft');
    expect(failed.structuredContent).toMatchObject({ errorCode: 'DRAFT_BUILD_FAILED' });
    expect(text(failed)).toContain("The menu links to pages that don't exist");
    expect(text(failed)).not.toContain('npm error');
    await callTool('add_page', { title: 'Timetable', text: 'Mondays.' });
    await callTool('upload_draft');
    builds.failNextBuildWith = FAILED_BUILD_LOG;
    expect((await callTool('publish', { confirm: true })).structuredContent).toMatchObject({ errorCode: 'PUBLISH_BUILD_FAILED' });
    expect(site.cloudflare.deployments).toEqual([]);
  });

  it('refuses before pushing when the Worker is not connected, or the token cannot read builds', async () => {
    await connect();
    builds.connected = false;
    expect((await callTool('upload_draft')).structuredContent).toEqual({ errorCode: 'WORKERS_BUILDS_NOT_CONNECTED' });
    expect(await githubTip('draft')).toBeUndefined();
    site.cloudflare.workersBuilds = undefined;
    const denied = await callTool('upload_draft');
    expect(denied.structuredContent).toEqual({ errorCode: 'CLOUDFLARE_BUILDS_ACCESS_DENIED' });
    expect(text(denied)).toContain('Workers Builds Configuration');
  });

  it('names the missing settings: git mode needs the GitHub repository and the Cloudflare token', async () => {
    await connect();
    await setEnvLine('GITHUB_REPO', '');
    expect((await callTool('upload_draft')).structuredContent).toEqual({ errorCode: 'DEPLOY_SETTINGS_MISSING', missingKeys: ['GITHUB_REPO'] });
    await setEnvLine('GITHUB_REPO', 'jane/jane-doe-site');
    await setEnvLine('CLOUDFLARE_API_TOKEN', '');
    expect((await callTool('list_live_versions')).structuredContent).toEqual({ errorCode: 'DEPLOY_SETTINGS_MISSING', missingKeys: ['CLOUDFLARE_API_TOKEN'] });
  });

  it('a build that runs too long is reported, not waited for forever', async () => {
    await connect();
    builds.pollsPerBuild = 1000;
    expect((await callTool('upload_draft')).structuredContent).toEqual({ errorCode: 'BUILD_TOOK_TOO_LONG' });
  });

  it('an edit made on GitHub goes live by itself: publish reports it, and never overwrites main (G3)', async () => {
    await connect();
    await draftAndPublish();
    await callTool('add_page', { title: 'Timetable', text: 'Mondays.' });
    const outsideTip = await pushOutsideCommitToMain();
    await callTool('add_page', { title: 'Prices', text: 'Ten euros.' });
    expect((await callTool('upload_draft')).isError).toBeUndefined();
    expect((await callTool('publish', { confirm: true })).structuredContent).toMatchObject({ errorCode: 'LIVE_CHANGED_OUTSIDE_CLAUDE', by: 'github' });
    const refused = await callTool('publish', { confirm: true, replaceLiveChange: true });
    expect(refused.structuredContent).toMatchObject({ errorCode: 'SITE_HISTORY_DIVERGED' });
    expect(await githubTip('main')).toBe(outsideTip);
  });

  it('rollback_live makes an earlier build live again through the REST API and syncs the files', async () => {
    await connect();
    await draftAndPublish();
    const firstVersion = site.cloudflare.liveVersionId() ?? '';
    await callTool('add_page', { title: 'Timetable', text: 'Mondays.' });
    await draftAndPublish();
    const rolledBack = await callTool('rollback_live', { version: firstVersion.slice(0, 8), confirm: true });
    expect(text(rolledBack)).toMatch(/^The live website is back to "Created the website"/);
    expect(site.cloudflare.liveVersionId()).toBe(firstVersion);
    expect(site.cloudflare.deployments.at(-1)?.source).toBe('api');
    expect(existsSync(path.join(site.folder, 'src', 'content', 'pages', 'timetable.md'))).toBe(false);
    expect((await commitMessages(site.folder))[0]).toMatch(/^Went back to the version that was live on /);
    expect(await githubTip('draft')).toBe(await head());
  });

  /** Someone changed the website on GitHub's own pages: a commit on main this computer never saw. */
  async function pushOutsideCommitToMain(): Promise<string> {
    const parent = await temp.create('cfwc-outside-clone-');
    const clone = path.join(parent, 'clone');
    await runGit(['clone', '--quiet', '--no-local', '--branch', 'main', site.githubRepository, clone], { cwd: parent });
    await runGit(['-c', 'user.name=Someone', '-c', 'user.email=someone@example.com', 'commit', '--allow-empty', '--quiet', '-m', 'Edited on GitHub'], { cwd: clone });
    await runGit(['push', '--quiet', 'origin', 'main'], { cwd: clone });
    return (await runGit(['rev-parse', 'HEAD'], { cwd: clone })).stdout.trim();
  }
});
