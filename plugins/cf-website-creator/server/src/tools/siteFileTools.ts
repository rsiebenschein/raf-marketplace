import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { requireEditableSite } from '../history/siteChange.js';
import { resolveSitePath } from '../sandbox/siteSandbox.js';
import { deleteSiteFile, readSiteTextFile, replaceExactlyOnce, writeSiteTextFile } from '../sandbox/siteTextFiles.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { assertDeletionKeepsMenu, assertSiteFileContentAllowed } from '../site/siteFileRules.js';
import { assertConfirmed, changeSiteAndReport, ConfirmField, SiteFolderField } from './siteChangeResults.js';
import { runToolBody } from './toolResults.js';

const PATH_DESCRIPTION = 'Path inside the website folder, e.g. src/content/pages/about.md or src/styles/global.css. Never .git, node_modules, dist, .astro, .wrangler or .env files.';
const ReadFileInput = z.object({ folder: SiteFolderField, path: z.string().min(1).describe(PATH_DESCRIPTION) });
const WriteFileInput = ReadFileInput.extend({ content: z.string().describe('The complete new text of the file.') });
const EditFileInput = ReadFileInput.extend({
  oldText: z.string().min(1).describe('Exact text to replace; must appear exactly once in the file.'),
  newText: z.string().describe('The replacement text (empty to delete oldText).'),
});
const DeleteFileInput = ReadFileInput.extend({ confirm: ConfirmField });
const WRITE_ANNOTATIONS = { readOnlyHint: false, destructiveHint: false, idempotentHint: false } as const;

export function registerSiteFileTools(server: McpServer, dependencies: ServerDependencies): void {
  registerReadFileTool(server);
  registerWriteFileTool(server, dependencies);
  registerEditFileTool(server, dependencies);
  registerDeleteFileTool(server, dependencies);
}

function registerReadFileTool(server: McpServer): void {
  server.registerTool('read_file', {
    title: 'Read a website file',
    description: 'Reads one text file inside the website folder (pages, menu, settings, styles). Refuses anything outside the folder, links, and the protected folders.',
    inputSchema: ReadFileInput,
    annotations: { readOnlyHint: true },
  }, ({ folder, path }) => runToolBody(async () => {
    const site = await requireEditableSite(folder);
    const file = await readSiteTextFile(site.folder, path);
    return { content: [{ type: 'text', text: file.text }], structuredContent: { path: file.relative } };
  }));
}

function registerWriteFileTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('write_file', {
    title: 'Write a website file',
    description: 'Creates or replaces one text file inside the website folder, saved as a version first. Prefer the page, menu and theme tools; use this for styles and anything unusual. Pages, the menu and themes.json are checked against the same rules as the build.',
    inputSchema: WriteFileInput,
    annotations: WRITE_ANNOTATIONS,
  }, ({ folder, path, content }) => runToolBody(() => changeSiteAndReport(folder, {
    apply: async (site) => {
      assertSiteFileContentAllowed(path, content);
      return { path: (await writeSiteTextFile(site.folder, path, content)).relative };
    },
    describe: (result) => `Changed ${result.path}`,
    tell: (result) => `Saved ${result.path}.`,
  }, dependencies)));
}

function registerEditFileTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('edit_file', {
    title: 'Edit a website file',
    description: 'Replaces one exact piece of text in a file inside the website folder (it must appear exactly once), saved as a version first. The result is checked like write_file.',
    inputSchema: EditFileInput,
    annotations: WRITE_ANNOTATIONS,
  }, ({ folder, path, oldText, newText }) => runToolBody(() => changeSiteAndReport(folder, {
    apply: async (site) => {
      const file = await readSiteTextFile(site.folder, path);
      const edited = replaceExactlyOnce(file.relative, file.text, oldText, newText);
      assertSiteFileContentAllowed(file.relative, edited);
      return { path: (await writeSiteTextFile(site.folder, file.relative, edited)).relative };
    },
    describe: (result) => `Edited ${result.path}`,
    tell: (result) => `Changed ${result.path}.`,
  }, dependencies)));
}

function registerDeleteFileTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('delete_file', {
    title: 'Delete a website file',
    description: "Deletes one file inside the website folder after the owner confirmed (confirm: true). It stays in the history, so restore_version can bring it back. To take down a page, use remove_page instead (it also fixes the menu).",
    inputSchema: DeleteFileInput,
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false },
  }, ({ folder, path, confirm }) => runToolBody(() => {
    assertConfirmed(confirm, `Deleting ${path}`);
    return changeSiteAndReport(folder, {
      apply: async (site) => {
        await assertDeletionKeepsMenu(site.folder, (await resolveSitePath(site.folder, path)).relative);
        return { path: await deleteSiteFile(site.folder, path) };
      },
      describe: (result) => `Deleted ${result.path}`,
      tell: (result) => `Deleted ${result.path} (it can be brought back from the history).`,
    }, dependencies);
  }));
}
