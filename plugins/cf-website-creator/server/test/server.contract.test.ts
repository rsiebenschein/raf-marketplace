import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createServer } from '../src/server.js';
import { SETUP_GUIDE_IDS } from '../src/setup/guideIds.js';
import { readPluginVersion } from '../scripts/pluginVersion.mjs';
import { sampleCreateRequest } from './helpers/createSiteFixtures.js';
import { expectNoSecretIn, fakeEnvText } from './helpers/fakeEnv.js';
import { TempFolders, testDependencies, writeFiles, writeManagedSite, type RecordingDependencies } from './helpers/tempFolders.js';

const TOOLS = [
  'add_external_link', 'add_image', 'add_menu_section', 'add_page', 'backup_now', 'build_site', 'check_setup', 'create_site', 'delete_file', 'detect_site', 'edit_file',
  'edit_page_content', 'get_setup_guide', 'init_site_git', 'list_backups', 'list_live_versions', 'list_sites', 'list_themes', 'list_versions', 'move_page', 'publish',
  'read_file', 'remove_menu_item', 'remove_page', 'rename_page', 'reorder_menu', 'restore_version', 'rollback_live', 'set_theme', 'setup_wizard',
  'start_site_interview', 'upload_draft', 'write_file', 'write_site_summary',
];

interface ToolResult {
  isError?: boolean;
  content: { type: string; text?: string }[];
  structuredContent?: Record<string, unknown>;
}

describe('MCP server (in memory)', () => {
  const temp = new TempFolders();
  let client: Client;
  let dependencies: RecordingDependencies;

  beforeEach(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    dependencies = testDependencies(await temp.create('cfwc-config-'), await temp.create('cfwc-home-'));
    client = new Client({ name: 'contract-test', version: '0.0.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await createServer(dependencies).connect(serverTransport);
    await client.connect(clientTransport);
  });

  afterEach(async () => {
    await client.close();
    await temp.removeAll();
    vi.restoreAllMocks();
  });

  async function callTool(name: string, args: Record<string, unknown> = {}): Promise<ToolResult> {
    return await client.callTool({ name, arguments: args }) as ToolResult;
  }

  function firstText(result: ToolResult): string {
    return result.content[0]?.text ?? '';
  }

  it('identifies itself with the plugin version and gives instructions', () => {
    expect(client.getServerVersion()).toEqual({ name: 'cf-website-creator', version: readPluginVersion() });
    expect(client.getInstructions()).toMatch(/draft/);
    expect(client.getInstructions()).toMatch(/detect_site/);
    expect(client.getInstructions()).toMatch(/check_setup/);
  });

  it('lists the M1–M5 tools with object input schemas', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual(TOOLS);
    const detect = tools.find((tool) => tool.name === 'detect_site');
    expect(detect?.inputSchema).toMatchObject({ type: 'object', properties: { folder: { type: 'string' } } });
    expect(detect?.inputSchema.required ?? []).toEqual([]);
    const init = tools.find((tool) => tool.name === 'init_site_git');
    expect(init?.inputSchema.required).toEqual(['folder']);
  });

  it('detect_site: no folder and no sites asks where to create one', async () => {
    const result = await callTool('detect_site');
    expect(result.structuredContent).toMatchObject({ state: 'no-folder', nextStep: 'ask-where-to-create' });
    expect(firstText(result)).toMatch(/no websites/);
  });

  it('detect_site: an empty folder offers a new site', async () => {
    const folder = await temp.create();
    const result = await callTool('detect_site', { folder });
    expect(result.structuredContent).toMatchObject({ state: 'new-folder', isEmpty: true });
    expect(firstText(result)).toMatch(/empty/);
  });

  it('detect_site: an existing website offers to take it over', async () => {
    const folder = await temp.create();
    await writeFiles(folder, { 'index.html': '', 'about.html': '' });
    const result = await callTool('detect_site', { folder });
    expect(result.structuredContent).toMatchObject({ state: 'existing-website', generator: 'html', htmlPageCount: 2 });
    expect(firstText(result)).toMatch(/2 HTML pages/);
  });

  it('detect_site: a managed site is found and registered; its .env secrets never appear', async () => {
    const folder = await temp.create();
    await writeManagedSite(folder);
    await writeFiles(dependencies.locations.configHome, { [path.join('sites', 'jane-doe.env')]: fakeEnvText({ SITE_SOURCE_DIR: folder }) });
    const result = await callTool('detect_site', { folder });
    expect(result.structuredContent).toMatchObject({ state: 'managed-site', registryUpdated: true, config: { status: 'ready' } });
    expect(firstText(result)).toMatch(/Found the website "Jane Doe"/);
    expectNoSecretIn(JSON.stringify(result));
    const listed = await callTool('list_sites');
    expect(listed.structuredContent).toMatchObject({ sites: [{ siteId: 'jane-doe', folder }] });
  });

  it('detect_site: a missing folder is a plain-language error, not a crash', async () => {
    const result = await callTool('detect_site', { folder: path.join(await temp.create(), 'gone') });
    expect(result.isError).toBe(true);
    expect(firstText(result)).toMatch(/can't find the folder/);
    expect(result.structuredContent).toEqual({ errorCode: 'FOLDER_NOT_FOUND' });
  });

  it('detect_site: a relative folder asks for the full location', async () => {
    const result = await callTool('detect_site', { folder: 'MyWebsite' });
    expect(result.structuredContent).toEqual({ errorCode: 'FOLDER_NOT_ABSOLUTE' });
  });

  it('init_site_git: starts history once, then reports nothing changed', async () => {
    const folder = await temp.create();
    const first = await callTool('init_site_git', { folder });
    expect(first.structuredContent).toEqual({ folder, created: true });
    expect(existsSync(path.join(folder, '.git'))).toBe(true);
    const second = await callTool('init_site_git', { folder });
    expect(second.structuredContent).toEqual({ folder, created: false });
  });

  it('init_site_git: refuses the home folder in plain language', async () => {
    const result = await callTool('init_site_git', { folder: dependencies.homeDir });
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toEqual({ errorCode: 'UNSAFE_SITE_FOLDER' });
    expect(firstText(result)).toMatch(/personal folder/);
  });

  it('write_site_summary: writes spec/site-summary.md for a managed site', async () => {
    const folder = await temp.create();
    await writeManagedSite(folder);
    const result = await callTool('write_site_summary', { folder });
    const summaryPath = path.join(folder, 'spec', 'site-summary.md');
    expect(result.structuredContent).toMatchObject({ summaryPath });
    expect(await readFile(summaryPath, 'utf8')).toContain('# Site summary: Jane Doe');
    expect((await callTool('detect_site', { folder })).structuredContent).toMatchObject({ summary: expect.stringContaining('## Identity') as unknown });
  });

  it('write_site_summary: refuses a folder that is not a managed site', async () => {
    const result = await callTool('write_site_summary', { folder: await temp.create() });
    expect(result.structuredContent).toEqual({ errorCode: 'NOT_A_MANAGED_SITE' });
  });

  it('get_setup_guide: lists every guide id in its schema and returns the guide text', async () => {
    const { tools } = await client.listTools();
    const guideTool = tools.find((tool) => tool.name === 'get_setup_guide');
    expect(guideTool?.inputSchema).toMatchObject({ properties: { id: { enum: [...SETUP_GUIDE_IDS] } }, required: ['id'] });
    const result = await callTool('get_setup_guide', { id: 'node-windows' });
    expect(firstText(result)).toContain('# Install Node.js on Windows');
    expect(result.structuredContent).toEqual({ id: 'node-windows' });
  });

  it('get_setup_guide: rejects an unknown id or a path', async () => {
    for (const id of ['nope', '../SKILL']) {
      expect((await callTool('get_setup_guide', { id })).isError).toBe(true);
    }
  });

  it('check_setup: without any site reports the machine checks and asks for a site', async () => {
    const result = await callTool('check_setup');
    expect(result.structuredContent).toMatchObject({ ready: false, os: 'macos' });
    const ids = (result.structuredContent?.items as { id: string }[]).map((item) => item.id);
    expect(ids).toEqual(['node', 'git', 'site']);
    expect(firstText(result)).toMatch(/needs attention/);
  });

  it('check_setup: a managed site without .env points to the env-file guide; no secrets anywhere', async () => {
    const folder = await temp.create();
    await writeManagedSite(folder);
    const result = await callTool('check_setup', { folder });
    const env = (result.structuredContent?.items as { id: string }[]).find((item) => item.id === 'env');
    expect(env).toMatchObject({ status: 'missing', guide: 'env-file', wizardStep: 'create-env', humanMustAct: true });
    expect(firstText(result)).toContain('get_setup_guide');
  });

  it('setup_wizard: create-env writes the .env, opens the editor and re-checks; secrets stay blank', async () => {
    const folder = await temp.create();
    await writeManagedSite(folder);
    const result = await callTool('setup_wizard', { step: 'create-env', folder });
    const envPath = path.join(dependencies.locations.configHome, 'sites', 'jane-doe.env');
    expect(existsSync(envPath)).toBe(true);
    expect(dependencies.launched).toEqual([{ command: 'open', args: ['-e', envPath] }]);
    expect(result.structuredContent).toMatchObject({ step: 'create-env', changed: true, report: { ready: false } });
    expect(firstText(result)).toMatch(/never into the chat/);
  });

  it('setup_wizard: defaults to the "next" step', async () => {
    const result = await callTool('setup_wizard');
    expect(result.structuredContent).toMatchObject({ step: 'next', changed: false });
  });

  it('setup_wizard: refuses a token pasted into a field, in plain language, without echoing it', async () => {
    const folder = await temp.create();
    await writeManagedSite(folder);
    const token = `github_pat_${'A1b2'.repeat(10)}`;
    const result = await callTool('setup_wizard', { step: 'git-identity', folder, gitName: token });
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toEqual({ errorCode: 'SECRET_IN_CHAT' });
    expect(JSON.stringify(result)).not.toContain(token);
    expect(firstText(result)).toMatch(/settings file/);
  });

  it('setup_wizard: rejects an unknown step', async () => {
    expect((await callTool('setup_wizard', { step: 'format-disk' })).isError).toBe(true);
  });

  it('offers the new-site prompt, which walks through the interview and create_site', async () => {
    const { prompts } = await client.listPrompts();
    expect(prompts.map((prompt) => prompt.name)).toEqual(['new-site']);
    expect(prompts[0]?.arguments?.map((argument) => argument.name).sort()).toEqual(['folder', 'request']);
    const prompt = await client.getPrompt({ name: 'new-site', arguments: { request: 'my yoga studio', folder: '/Users/jane/Yoga' } });
    const text = prompt.messages[0]?.content.type === 'text' ? prompt.messages[0].content.text : '';
    expect(text).toContain('"my yoga studio"');
    expect(text).toContain('Folder: /Users/jane/Yoga.');
    expect(text).toMatch(/start_site_interview[\s\S]*create_site/);
    const bare = await client.getPrompt({ name: 'new-site', arguments: {} });
    expect(bare.messages[0]?.content).toMatchObject({ type: 'text', text: expect.stringContaining('working folder') as unknown });
  });

  it('start_site_interview: returns the questions minus what is known, presets and themes', async () => {
    const result = await callTool('start_site_interview', { request: 'a website for my yoga studio', known: { siteName: 'Sunrise Yoga' } });
    expect(result.structuredContent).toMatchObject({ suggestedPreset: 'small-business', known: { siteName: { value: 'Sunrise Yoga', source: 'request' } }, readyToCreate: false });
    expect((result.structuredContent?.askNext as { id: string }[]).map((question) => question.id)).toEqual(['purpose', 'audience', 'tone']);
    expect(firstText(result)).toMatch(/a few questions at a time/);
  });

  it('create_site: lists its inputs, creates the site and reports the next setup step', async () => {
    const { tools } = await client.listTools();
    const create = tools.find((tool) => tool.name === 'create_site');
    expect(create?.inputSchema.required).toEqual(['folder', 'siteName', 'purpose', 'audience', 'tone', 'preset']);
    const folder = path.join(await temp.create(), 'yoga');
    const result = await callTool('create_site', { ...sampleCreateRequest(folder), preset: 'portfolio' });
    expect(result.isError).toBeUndefined();
    expect(result.structuredContent).toMatchObject({ folder, manifest: { siteId: 'sunrise-yoga' }, themes: ['classic', 'garden', 'studio'], setup: { ready: false } });
    expect(firstText(result)).toMatch(/^Created the website "Sunrise Yoga" with 4 pages of starter text and 3 looks to try/);
    expect(existsSync(path.join(folder, 'site.manifest.json'))).toBe(true);
    expect((await callTool('detect_site', { folder })).structuredContent).toMatchObject({ state: 'managed-site', registryUpdated: false });
  });

  it('create_site: a folder with other files is a plain-language refusal', async () => {
    const folder = await temp.create();
    await writeFiles(folder, { 'notes.txt': '' });
    const result = await callTool('create_site', { ...sampleCreateRequest(folder) });
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toEqual({ errorCode: 'FOLDER_NOT_EMPTY' });
    expect(firstText(result)).toMatch(/empty folder/);
  });

  it('create_site: rejects an unknown preset at the schema', async () => {
    const result = await callTool('create_site', { ...sampleCreateRequest(await temp.create()), preset: 'spaceship' });
    expect(result.isError).toBe(true);
  });

  it('rejects a call without a required argument', async () => {
    const result = await callTool('init_site_git');
    expect(result.isError).toBe(true);
  });
});
