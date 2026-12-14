import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { existsSync, readdirSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runGit } from '../src/history/git.js';
import { createServer } from '../src/server.js';
import { createDeploySite, type DeploySiteFixture } from './helpers/deploySite.js';
import { commitMessages, isWorkingTreeClean } from './helpers/editingSite.js';
import { expectNoSecretIn, FAKE_CLOUDFLARE_TOKEN } from './helpers/fakeEnv.js';
import type { FakeCloudflareOptions } from './helpers/fakeCloudflare.js';
import { TempFolders } from './helpers/tempFolders.js';

const DEPLOY_TOOLS = ['build_site', 'list_live_versions', 'publish', 'rollback_live', 'upload_draft'];
const MENU_GUARD_OUTPUT = `20:02:41 [build] Rearranging server assets...\n generating static routes \nThe menu links to pages that don't exist: "Ghost" (/ghost). Add a file in src/content/pages or fix src/data/navigation.json.\n  Stack trace:\n    at assertMenuPagesExist (file:///x/dist/.prerender/chunks/a.mjs:973:9)`;

interface ToolResult {
  isError?: boolean;
  content: { type: string; text?: string }[];
  structuredContent?: Record<string, unknown>;
}

describe('deploy tools over MCP (M5, direct mode)', () => {
  const temp = new TempFolders();
  let client: Client;
  let site: DeploySiteFixture;

  async function connect(options: FakeCloudflareOptions = {}): Promise<void> {
    site = await createDeploySite(temp, options);
    client = new Client({ name: 'deploy-contract-test', version: '0.0.0' });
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

  async function setEnvLine(key: string, value: string): Promise<void> {
    const envPath = path.join(site.dependencies.locations.configHome, 'sites', 'sunrise-yoga.env');
    const current = await readFile(envPath, 'utf8');
    await writeFile(envPath, current.replace(new RegExp(`^${key}=.*$`, 'm'), `${key}=${value}`), 'utf8');
  }

  async function draftAndPublish(): Promise<ToolResult> {
    expect((await callTool('upload_draft')).isError).toBeUndefined();
    return callTool('publish', { confirm: true });
  }

  it('registers the five deploy tools; going live is marked destructive, the history read-only', async () => {
    await connect();
    const { tools } = await client.listTools();
    for (const name of DEPLOY_TOOLS) {
      const tool = tools.find((candidate) => candidate.name === name);
      expect(tool?.inputSchema.required, name).toContain('folder');
      expect(tool?.annotations?.destructiveHint === true, name).toBe(['publish', 'rollback_live'].includes(name));
      expect(tool?.annotations?.readOnlyHint === true, name).toBe(name === 'list_live_versions');
    }
    expect(tools.find((tool) => tool.name === 'rollback_live')?.inputSchema.required).toEqual(['folder', 'version']);
  });

  it('build_site: builds and audits pictures (12) without uploading anything', async () => {
    await connect();
    const result = await callTool('build_site');
    expect(result.isError).toBeUndefined();
    expect(text(result)).toMatch(/^The website builds without problems \(2 pages\)\./);
    expect(text(result)).toContain('The picture /images/home/big.webp is 600 KB');
    expect(text(result)).toContain('On /, the picture /images/home/big.webp has no description (alt text)');
    expect(result.structuredContent).toMatchObject({ pageCount: 2, audit: { missingAlt: [{ page: '/', image: '/images/home/big.webp' }] } });
    expect(site.cloudflare.wranglerRuns()).toEqual([]);
  });

  it('build_site: a failed build names the problem in plain words', async () => {
    await connect();
    vi.stubEnv('FAKE_NPM_BUILD_ERROR', MENU_GUARD_OUTPUT);
    const result = await callTool('build_site');
    expect(result.structuredContent).toEqual({ errorCode: 'BUILD_FAILED', problem: expect.stringMatching(/^The menu links to pages that don't exist: "Ghost"/) as unknown });
    expect(text(result)).toMatch(/^The website couldn't be built, so nothing was uploaded/);
  });

  it('upload_draft: a first upload creates the Worker with a placeholder, then uploads the draft tagged with the commit', async () => {
    await connect({ workerExists: false });
    site.cloudflare.unreachableAnswers = 2;
    const result = await callTool('upload_draft');
    expect(result.isError).toBeUndefined();
    const [placeholder, upload] = site.cloudflare.wranglerRuns();
    expect(placeholder).toMatchObject({ command: 'deploy', workerName: 'sunrise-yoga', placeholderPage: expect.stringContaining('Sunrise Yoga') as unknown });
    expect(upload).toMatchObject({ command: 'versions upload', builtSite: true, tag: await head(), message: 'Created the website', cwd: site.folder, token: FAKE_CLOUDFLARE_TOKEN });
    expect(JSON.stringify(upload?.args)).not.toContain(FAKE_CLOUDFLARE_TOKEN);
    const versionUrl = `https://${upload?.versionId.slice(0, 8) ?? ''}-sunrise-yoga.raf-test.workers.dev`;
    expect(text(result)).toMatch(new RegExp(`^Here is the draft: ${versionUrl}\\. It shows the latest saved change \\("Created the website"\\)\\. The live website hasn't changed\\.`));
    expect(text(result)).toContain('"being prepared" page');
    expect(result.structuredContent).toMatchObject({ versionUrl, state: 'draft', reused: false, createdWorker: true, health: { reachable: true, attempts: 3 } });
  });

  it('upload_draft: the same files again reuse the draft; outside changes are saved first', async () => {
    await connect();
    await callTool('upload_draft');
    const again = await callTool('upload_draft');
    expect(again.structuredContent).toMatchObject({ reused: true, state: 'draft' });
    expect(site.cloudflare.wranglerRuns()).toHaveLength(1);
    await writeFile(path.join(site.folder, 'src', 'styles', 'extra.css'), 'h1 { color: teal; }\n', 'utf8');
    const outside = await callTool('upload_draft');
    expect(outside.structuredContent).toMatchObject({ reused: false, savedOutsideChanges: true, description: 'Saved changes made outside Claude' });
    expect(site.cloudflare.wranglerRuns()[1]?.tag).toBe(await head());
    expect(await isWorkingTreeClean(site.folder)).toBe(true);
  });

  it('upload_draft: turns draft links back on when the dashboard switched them off', async () => {
    await connect();
    site.cloudflare.previewsEnabled = false;
    expect((await callTool('upload_draft')).isError).toBeUndefined();
    expect(site.cloudflare.previewsEnabled).toBe(true);
    const enable = site.cloudflare.requests.find((request) => request.method === 'POST' && request.url.endsWith('/subdomain'));
    expect(JSON.parse(enable?.body ?? '{}')).toEqual({ enabled: true, previews_enabled: true });
  });

  it('publish: only the draft of the current files, only with confirm, and only once', async () => {
    await connect();
    expect((await callTool('publish', { confirm: true })).structuredContent).toEqual({ errorCode: 'NO_DRAFT_FOR_CURRENT_FILES' });
    const draft = await callTool('upload_draft');
    const unconfirmed = await callTool('publish');
    expect(unconfirmed.structuredContent).toEqual({ errorCode: 'CONFIRMATION_REQUIRED' });
    expect(text(unconfirmed)).toMatch(/^Publishing the draft "Created the website" needs the owner's clear yes/);
    const published = await callTool('publish', { confirm: true });
    expect(text(published)).toMatch(/^"Created the website" is now live at https:\/\/sunrise-yoga\.raf-test\.workers\.dev\./);
    expect(site.cloudflare.liveVersionId()).toBe(draft.structuredContent?.versionId);
    expect(site.cloudflare.deployments.at(-1)?.annotations?.['workers/message']).toBe('Published: Created the website');
    expect(text(published)).toContain('A copy of this version was saved in the backup folder.');
    expect(readdirSync(path.join(site.backupFolder, 'snapshots')).filter((name) => name.includes('_published_'))).toHaveLength(1);
    expect(text(await callTool('publish', { confirm: true }))).toBe('"Created the website" is already live; nothing changed.');
  });

  it('publish: refuses when files changed after the draft, or a newer change has no draft yet', async () => {
    await connect();
    await callTool('upload_draft');
    await writeFile(path.join(site.folder, 'src', 'styles', 'extra.css'), 'h1 { color: teal; }\n', 'utf8');
    expect((await callTool('publish', { confirm: true })).structuredContent).toEqual({ errorCode: 'FILES_CHANGED_SINCE_DRAFT' });
    await callTool('add_page', { title: 'Timetable', text: 'Mondays.' });
    expect((await callTool('publish', { confirm: true })).structuredContent).toEqual({ errorCode: 'NO_DRAFT_FOR_CURRENT_FILES' });
    expect(site.cloudflare.deployments).toEqual([]);
  });

  it('list_live_versions: live now, before that (who did it), and drafts never published', async () => {
    await connect();
    site.cloudflare.addVersion('Hand-made first version', { liveBy: 'dash' });
    await draftAndPublish();
    await callTool('add_page', { title: 'Timetable', text: 'Mondays.' });
    await callTool('upload_draft');
    const list = await callTool('list_live_versions');
    expect(text(list)).toMatch(/^Live now at https:\/\/sunrise-yoga\.raf-test\.workers\.dev: "Created the website" \(since .+, by Claude\) \[version [0-9a-f]{8}\]\nBefore that:\n- "Hand-made first version" \(since .+, in the Cloudflare dashboard\)/);
    expect(text(list)).toMatch(/Drafts never published:\n- "Added the page "Timetable" \(\/timetable\)" \(uploaded .+\) \[version [0-9a-f]{8}\]$/);
  });

  it('rollback_live: brings back what was live and syncs the files; a draft or an untracked version is refused', async () => {
    await connect();
    const first = await draftAndPublish();
    await callTool('add_page', { title: 'Timetable', text: 'Mondays.' });
    await draftAndPublish();
    const firstId = (first.structuredContent?.version as { shortId: string }).shortId;
    expect((await callTool('rollback_live', { version: firstId })).structuredContent).toEqual({ errorCode: 'CONFIRMATION_REQUIRED' });
    const rolledBack = await callTool('rollback_live', { version: firstId, confirm: true });
    expect(text(rolledBack)).toMatch(/^The live website is back to "Created the website" \(live on .+\)\. The website's files were brought back to match it/);
    expect(site.cloudflare.liveVersionId()?.startsWith(firstId)).toBe(true);
    expect(existsSync(path.join(site.folder, 'src', 'content', 'pages', 'timetable.md'))).toBe(false);
    expect((await commitMessages(site.folder))[0]).toMatch(/^Went back to the version that was live on .+ \(Created the website\)$/);
    expect(text(await callTool('rollback_live', { version: firstId, confirm: true }))).toBe('"Created the website" is already live; nothing changed.');
    const draft = site.cloudflare.addVersion('Never shown', { tag: await head() });
    expect((await callTool('rollback_live', { version: draft.id, confirm: true })).structuredContent).toEqual({ errorCode: 'VERSION_NEVER_LIVE' });
    const dashboard = site.cloudflare.addVersion('Made in the dashboard', { liveBy: 'dash' });
    await callTool('rollback_live', { version: firstId, confirm: true });
    expect((await callTool('rollback_live', { version: dashboard.id.slice(0, 8), confirm: true })).structuredContent).toEqual({ errorCode: 'ROLLBACK_SOURCE_MISSING' });
    expect((await callTool('rollback_live', { version: 'ffffffff', confirm: true })).structuredContent).toEqual({ errorCode: 'LIVE_VERSION_NOT_FOUND' });
  });

  it('a rollback in the dashboard: noted in the list and the draft, publish refuses, rollback_live brings the files in line', async () => {
    await connect();
    await draftAndPublish();
    await callTool('add_page', { title: 'Timetable', text: 'Mondays.' });
    const timetable = await draftAndPublish();
    const timetableId = (timetable.structuredContent?.version as { versionId: string; shortId: string });
    await callTool('rollback_live', { version: '#1', confirm: true });
    site.cloudflare.promoteInDashboard(timetableId.versionId);
    const deploymentsBefore = site.cloudflare.deployments.length;

    const list = await callTool('list_live_versions');
    expect(text(list)).toMatch(new RegExp(`Note: the live website was changed in the Cloudflare dashboard on .+ to "Added the page "Timetable" \\(/timetable\\)", which the website's files here don't include\\. .+rollback_live with version ${timetableId.shortId}`));
    expect(list.structuredContent?.outsideLiveChange).toMatchObject({ entry: { by: 'dashboard' }, version: { shortId: timetableId.shortId } });
    await callTool('add_page', { title: 'Prices', text: 'Ten pounds.' });
    expect(text(await callTool('upload_draft'))).toMatch(/Note: the live website was changed in the Cloudflare dashboard/);
    const refused = await callTool('publish', { confirm: true });
    expect(refused.structuredContent).toMatchObject({ errorCode: 'LIVE_CHANGED_OUTSIDE_CLAUDE', shortId: timetableId.shortId, by: 'dashboard' });
    expect(text(refused)).toMatch(/publishing would replace it\. Nothing was changed\./);

    expect((await callTool('rollback_live', { version: timetableId.shortId })).structuredContent).toEqual({ errorCode: 'CONFIRMATION_REQUIRED' });
    const inLine = await callTool('rollback_live', { version: timetableId.shortId, confirm: true });
    expect(text(inLine)).toMatch(/^"Added the page "Timetable" \(\/timetable\)" was already live \(made live in the Cloudflare dashboard on .+\), so nothing changed on the live website\. The website's files now match it/);
    expect(site.cloudflare.deployments).toHaveLength(deploymentsBefore);
    expect(existsSync(path.join(site.folder, 'src', 'content', 'pages', 'timetable.md'))).toBe(true);
    expect(existsSync(path.join(site.folder, 'src', 'content', 'pages', 'prices.md'))).toBe(false);
    const message = (await runGit(['log', '-1', '--format=%B'], { cwd: site.folder })).stdout;
    expect(message).toMatch(/^Brought the files in line with the live website: Added the page "Timetable" \(\/timetable\) \(live since .+\)\n\nCloudflare-Deployment: [0-9a-f-]{36}\n/);

    await callTool('add_page', { title: 'Prices', text: 'Ten pounds.' });
    expect(text(await callTool('list_live_versions'))).not.toMatch(/Note:/);
    expect(text(await draftAndPublish())).toMatch(/^"Added the page "Prices" \(\/prices\)" is now live/);
  });

  it('a draft published in the dashboard is in line; replaceLiveChange publishes over an outside rollback', async () => {
    await connect();
    await draftAndPublish();
    await callTool('add_page', { title: 'Timetable', text: 'Mondays.' });
    const draft = await callTool('upload_draft');
    site.cloudflare.promoteInDashboard(draft.structuredContent?.versionId as string);
    await callTool('add_page', { title: 'Prices', text: 'Ten pounds.' });
    expect(text(await callTool('list_live_versions'))).not.toMatch(/Note:/);
    expect((await draftAndPublish()).isError).toBeUndefined();

    site.cloudflare.promoteInDashboard(draft.structuredContent?.versionId as string);
    await callTool('add_page', { title: 'Contact us', text: 'Call.' });
    await callTool('upload_draft');
    expect((await callTool('publish', { confirm: true })).structuredContent).toMatchObject({ errorCode: 'LIVE_CHANGED_OUTSIDE_CLAUDE' });
    expect(text(await callTool('publish', { confirm: true, replaceLiveChange: true }))).toMatch(/^"Added the page "Contact us" .+ is now live/);
  });

  it('refuses in plain language: missing token, rejected token, no draft link', async () => {
    await connect();
    await setEnvLine('CLOUDFLARE_API_TOKEN', '');
    expect((await callTool('list_live_versions')).structuredContent).toEqual({ errorCode: 'DEPLOY_SETTINGS_MISSING', missingKeys: ['CLOUDFLARE_API_TOKEN'] });
    await setEnvLine('CLOUDFLARE_API_TOKEN', 'a-revoked-token');
    expect((await callTool('list_live_versions')).structuredContent).toEqual({ errorCode: 'CLOUDFLARE_ACCESS_DENIED' });
    await setEnvLine('CLOUDFLARE_API_TOKEN', FAKE_CLOUDFLARE_TOKEN);
    vi.stubEnv('FAKE_WRANGLER_ERROR', `✘ [ERROR] A request to the Cloudflare API failed. Authentication error [code: 10000] token ${FAKE_CLOUDFLARE_TOKEN}`);
    const rejected = await callTool('upload_draft');
    expect(rejected.structuredContent).toEqual({ errorCode: 'CLOUDFLARE_ACCESS_DENIED' });
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(FAKE_CLOUDFLARE_TOKEN);
    vi.stubEnv('FAKE_WRANGLER_ERROR', '');
    vi.stubEnv('FAKE_WRANGLER_NO_PREVIEW', '1');
    expect((await callTool('upload_draft')).structuredContent).toEqual({ errorCode: 'DRAFT_LINK_MISSING' });
  });
});
