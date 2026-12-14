import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createServer } from '../src/server.js';
import { commitMessages, createEditingSite, readMenu, readSiteFile, type EditingSiteFixture } from './helpers/editingSite.js';
import { expectNoSecretIn } from './helpers/fakeEnv.js';
import { TempFolders } from './helpers/tempFolders.js';

const EDITING_TOOLS = [
  'read_file', 'write_file', 'edit_file', 'delete_file', 'list_versions', 'restore_version', 'add_menu_section', 'add_page', 'move_page', 'rename_page',
  'reorder_menu', 'add_external_link', 'remove_page', 'remove_menu_item', 'edit_page_content', 'list_themes', 'set_theme', 'add_image',
];

interface ToolResult {
  isError?: boolean;
  content: { type: string; text?: string }[];
  structuredContent?: Record<string, unknown>;
}

describe('editing tools over MCP (M4)', () => {
  const temp = new TempFolders();
  let client: Client;
  let fixture: EditingSiteFixture;

  beforeEach(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fixture = await createEditingSite(temp);
    client = new Client({ name: 'editing-contract-test', version: '0.0.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await createServer(fixture.dependencies).connect(serverTransport);
    await client.connect(clientTransport);
  });

  afterEach(async () => {
    await client.close();
    await temp.removeAll();
    vi.restoreAllMocks();
  });

  async function callTool(name: string, args: Record<string, unknown>): Promise<ToolResult> {
    const result = await client.callTool({ name, arguments: { folder: fixture.folder, ...args } }) as ToolResult;
    expectNoSecretIn(JSON.stringify(result));
    return result;
  }

  const text = (result: ToolResult): string => result.content[0]?.text ?? '';

  it('every editing tool requires the site folder and says whether it changes anything', async () => {
    const { tools } = await client.listTools();
    for (const name of EDITING_TOOLS) {
      const tool = tools.find((candidate) => candidate.name === name);
      expect(tool?.inputSchema.required, name).toContain('folder');
      expect(tool?.annotations?.readOnlyHint, name).toBe(['read_file', 'list_versions', 'list_themes'].includes(name));
    }
    const removal = tools.filter((tool) => EDITING_TOOLS.includes(tool.name) && tool.annotations?.destructiveHint === true).map((tool) => tool.name).sort();
    expect(removal).toEqual(['delete_file', 'remove_menu_item', 'remove_page']);
  });

  it('add_page: plain-language success, saved as a version and backed up', async () => {
    const result = await callTool('add_page', { title: 'Timetable', text: 'Mondays and Thursdays.', position: 2 });
    expect(result.isError).toBeUndefined();
    expect(text(result)).toMatch(/^Added the page "Timetable" at \/timetable\. Saved, and backed up to GitHub\. Nothing is live yet/);
    expect(result.structuredContent).toMatchObject({ path: '/timetable', saved: { description: 'Added the page "Timetable" (/timetable)', backup: { status: 'pushed' } } });
    expect((await readMenu(fixture.folder)).items[1]?.title).toBe('Timetable');
  });

  it('refuses in plain language: unknown section, raw HTML, missing confirmation', async () => {
    const unknown = await callTool('add_page', { title: 'X', section: 'Workshops' });
    expect(unknown).toMatchObject({ isError: true, structuredContent: { errorCode: 'MENU_SECTION_NOT_FOUND' } });
    expect(text(unknown)).toMatch(/no menu section called "Workshops"/);
    const html = await callTool('edit_page_content', { page: '/about', text: '<script>alert(1)</script>' });
    expect(html.structuredContent).toEqual({ errorCode: 'PAGE_INVALID' });
    const unconfirmed = await callTool('remove_page', { page: '/gallery' });
    expect(unconfirmed.structuredContent).toEqual({ errorCode: 'CONFIRMATION_REQUIRED' });
    expect(existsSync(path.join(fixture.folder, 'src', 'content', 'pages', 'gallery.md'))).toBe(true);
    expect(await commitMessages(fixture.folder)).toEqual(['Created the website']);
  });

  it('file tools stay inside the site and keep the build rules', async () => {
    expect((await callTool('read_file', { path: '../outside.txt' })).structuredContent).toEqual({ errorCode: 'PATH_OUTSIDE_SITE' });
    expect((await callTool('read_file', { path: '.git/config' })).structuredContent).toEqual({ errorCode: 'PROTECTED_SITE_PATH' });
    expect((await callTool('write_file', { path: 'node_modules/x.js', content: '' })).structuredContent).toEqual({ errorCode: 'PROTECTED_SITE_PATH' });
    const read = await callTool('read_file', { path: 'src\\data\\site.json' });
    expect(text(read)).toContain('"name": "Sunrise Yoga"');
    expect((await callTool('write_file', { path: 'src/data/navigation.json', content: '{"items":[{"title":"S","type":"section"}]}' })).structuredContent).toEqual({ errorCode: 'SITE_FILE_CONTENT_INVALID' });
    expect((await callTool('delete_file', { path: 'src/content/pages/about.md', confirm: true })).structuredContent).toEqual({ errorCode: 'PAGE_STILL_IN_MENU' });
    const edited = await callTool('edit_file', { path: 'src/styles/global.css', oldText: '@import', newText: '/* look */\n@import' });
    expect(edited.isError).toBeUndefined();
    expect(await readSiteFile(fixture.folder, 'src', 'styles', 'global.css')).toContain('/* look */');
  });

  // Version dates come from git's real clock (not the injected one), so the date isn't fixed here.
  it('list_versions + restore_version: undo a change, and the undo is itself a version', async () => {
    await callTool('write_file', { path: 'src/styles/extra.css', content: 'h1 { color: teal; }\n' });
    const list = await callTool('list_versions', {});
    expect(text(list)).toMatch(/^Saved versions, newest first:\n- [A-Z][a-z]{2} \d{1,2}, \d{4} \d{2}:\d{2}: Changed src\/styles\/extra\.css \([0-9a-f]{7,}\)\n- .*Created the website/);
    const versions = list.structuredContent?.versions as { version: string }[];
    const restored = await callTool('restore_version', { version: versions[1]?.version });
    expect(text(restored)).toMatch(/back to how they were on [A-Z][a-z]{2} \d{1,2}, \d{4} .*\("Created the website"\)/);
    expect(existsSync(path.join(fixture.folder, 'src', 'styles', 'extra.css'))).toBe(false);
    expect((await callTool('restore_version', { version: 'mainline' })).structuredContent).toEqual({ errorCode: 'VERSION_NOT_FOUND' });
  });

  it('menu tools: section, move, rename, reorder, external link, remove item', async () => {
    expect((await callTool('add_menu_section', { title: 'Classes', pages: ['Beginners', 'Advanced'] })).isError).toBeUndefined();
    expect(text(await callTool('move_page', { page: '/classes/advanced' }))).toMatch(/Its address is now \/advanced; the old one \(\/classes\/advanced\) still leads there/);
    expect(text(await callTool('rename_page', { page: '/advanced', title: 'Advanced Yoga' }))).toMatch(/Renamed "Advanced" to "Advanced Yoga"/);
    expect((await callTool('reorder_menu', { section: 'Classes', order: ['Beginners'] })).isError).toBeUndefined();
    expect(text(await callTool('add_external_link', { title: 'Shop', url: 'https://shop.example' }))).toMatch(/Added "Shop" to the menu/);
    expect(text(await callTool('remove_menu_item', { title: 'Shop', confirm: true }))).toMatch(/Took "Shop" out of the menu/);
    expect(await readSiteFile(fixture.folder, 'public', '_redirects')).toContain('/classes/advanced /advanced-yoga 301');
  });

  it('themes and pictures', async () => {
    expect(text(await callTool('list_themes', {}))).toMatch(/Classic \(active\)/);
    expect(text(await callTool('set_theme', { theme: 'garden', pruneOthers: true }))).toMatch(/now uses the Garden look/);
    const photo = path.join(await temp.create('cfwc-downloads-'), 'studio.jpg');
    await writeFile(photo, await sharp({ create: { width: 800, height: 600, channels: 3, background: '#486' } }).jpeg().toBuffer());
    const added = await callTool('add_image', { source: photo, page: '/gallery' });
    expect(added.structuredContent).toMatchObject({ src: '/images/gallery/studio.webp', altSuggestion: 'Studio' });
    expect(text(added)).toMatch(/propose a short description \(alt text\)/);
  });
});
