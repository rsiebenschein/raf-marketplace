import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createServer } from '../src/server.js';
import type { ServerDependencies } from '../src/serverDependencies.js';
import { readPluginVersion } from '../scripts/pluginVersion.mjs';
import { expectNoSecretIn, fakeEnvText } from './helpers/fakeEnv.js';
import { TempFolders, testDependencies, writeFiles, writeManagedSite } from './helpers/tempFolders.js';

const M1_TOOLS = ['detect_site', 'init_site_git', 'list_sites', 'write_site_summary'];

interface ToolResult {
  isError?: boolean;
  content: { type: string; text?: string }[];
  structuredContent?: Record<string, unknown>;
}

describe('MCP server (in memory)', () => {
  const temp = new TempFolders();
  let client: Client;
  let dependencies: ServerDependencies;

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
  });

  it('lists the M1 tools with object input schemas', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual(M1_TOOLS);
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

  it('rejects a call without a required argument', async () => {
    const result = await callTool('init_site_git');
    expect(result.isError).toBe(true);
  });
});
