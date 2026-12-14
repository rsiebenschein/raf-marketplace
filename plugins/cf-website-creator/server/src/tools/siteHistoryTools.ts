import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { initSiteRepository } from '../history/gitRepository.js';
import { requireEditableSite } from '../history/siteChange.js';
import { DEFAULT_VERSION_COUNT, describeSavedAt, findSiteVersion, listSiteVersions, restoreFilesFrom, type SiteVersion } from '../history/versions.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { changeSiteAndReport, SiteFolderField } from './siteChangeResults.js';
import { runToolBody, successResult } from './toolResults.js';

const InitSiteGitInput = z.object({
  folder: z.string().min(1).describe('Full path of the site folder, as detect_site returned it.'),
});

const ListVersionsInput = z.object({
  folder: SiteFolderField,
  count: z.number().int().min(1).max(200).optional().describe(`How many recent versions, newest first (default ${String(DEFAULT_VERSION_COUNT)}).`),
});

const RestoreVersionInput = z.object({
  folder: SiteFolderField,
  version: z.string().min(7).describe('The version id from list_versions, e.g. 3f2a9c1.'),
});

export function registerSiteHistoryTools(server: McpServer, dependencies: ServerDependencies): void {
  registerInitSiteGitTool(server, dependencies);
  registerListVersionsTool(server, dependencies);
  registerRestoreVersionTool(server, dependencies);
}

function registerInitSiteGitTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('init_site_git', {
    title: 'Start the website history',
    description: "Starts the hidden history (git) in a site folder. Call only after the owner agreed to create or adopt a website there. Does nothing if history already exists. Refuses the home folder and drive roots.",
    inputSchema: InitSiteGitInput,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
  }, ({ folder }) => runToolBody(async () => {
    const result = await initSiteRepository(folder, { homeDir: dependencies.homeDir, gitExecutable: dependencies.gitExecutable });
    const message = result.created ? 'Started keeping a history of every change to this website.' : 'This folder already keeps a history; nothing changed.';
    return successResult(message, result);
  }));
}

function registerListVersionsTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('list_versions', {
    title: 'List saved versions',
    description: 'Lists the saved versions of the website (every change is one), newest first, with when and what changed. Use the version id with restore_version. What is or was live on the website: list_live_versions.',
    inputSchema: ListVersionsInput,
    annotations: { readOnlyHint: true },
  }, ({ folder, count }) => runToolBody(async () => {
    const site = await requireEditableSite(folder);
    const versions = await listSiteVersions(site.folder, dependencies.gitExecutable, count);
    return successResult(describeVersionList(versions), { versions });
  }));
}

function describeVersionList(versions: readonly SiteVersion[]): string {
  if (versions.length === 0) {
    return 'No versions have been saved yet.';
  }
  const lines = versions.map((version) => `- ${describeSavedAt(version.savedAt)}: ${version.description} (${version.version})`);
  return `Saved versions, newest first:\n${lines.join('\n')}`;
}

function registerRestoreVersionTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('restore_version', {
    title: 'Go back to a saved version',
    description: "Makes the website's files match a saved version from list_versions. The current state is saved first and nothing is deleted from the history, so this can itself be undone. The change log keeps every entry. Nothing goes live until a new draft is published.",
    inputSchema: RestoreVersionInput,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  }, ({ folder, version }) => runToolBody(() => changeSiteAndReport(folder, {
    apply: async (site) => {
      const restored = await findSiteVersion(site.folder, version, dependencies.gitExecutable);
      await restoreFilesFrom(site.folder, restored, dependencies.gitExecutable);
      return { restored };
    },
    describe: ({ restored }) => `Went back to the version of ${describeSavedAt(restored.savedAt)} (${restored.description})`,
    tell: ({ restored }) => `The website's files are back to how they were on ${describeSavedAt(restored.savedAt)} ("${restored.description}").`,
  }, dependencies)));
}
