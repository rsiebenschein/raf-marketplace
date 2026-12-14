import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { buildSite } from '../build/siteBuild.js';
import { listSiteLiveVersions, publishSiteDraft, rollbackSiteLive, uploadSiteDraft } from '../deploy/siteDeploy.js';
import { requireEditableSite } from '../history/siteChange.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { describeBuild, describeDraft, describeLiveVersions, describePublish, describeRollback } from './deployMessages.js';
import { ConfirmField, SiteFolderField } from './siteChangeResults.js';
import { runToolBody, successResult } from './toolResults.js';

const DEFAULT_LIVE_HISTORY_COUNT = 10;
const FolderInput = z.object({ folder: SiteFolderField });
const PublishInput = z.object({
  folder: SiteFolderField,
  confirm: ConfirmField,
  replaceLiveChange: z.boolean().optional().describe("Only when publish said the live website was changed outside Claude and the owner chose to replace that with this draft."),
});
const ListLiveVersionsInput = z.object({
  folder: SiteFolderField,
  count: z.number().int().min(1).max(100).optional().describe(`How many earlier live versions to show (default ${String(DEFAULT_LIVE_HISTORY_COUNT)}).`),
});
const RollbackInput = z.object({
  folder: SiteFolderField,
  version: z.string().min(1).describe('The version from list_live_versions: its 8-character id (e.g. 3f2a9c1b) or full id.'),
  confirm: ConfirmField,
});

export function registerDeployTools(server: McpServer, dependencies: ServerDependencies): void {
  registerBuildSiteTool(server, dependencies);
  registerUploadDraftTool(server, dependencies);
  registerPublishTool(server, dependencies);
  registerListLiveVersionsTool(server, dependencies);
  registerRollbackLiveTool(server, dependencies);
}

function registerBuildSiteTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('build_site', {
    title: 'Check the website builds',
    description: 'Builds the website on this computer to check it: build problems come back in plain words (with the file to fix), plus warnings about big pictures, pictures without a description (alt text) and picture-heavy pages. Uploads nothing; upload_draft builds by itself.',
    inputSchema: FolderInput,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, ({ folder }) => runToolBody(async () => {
    const build = await buildSite(await requireEditableSite(folder), dependencies);
    return successResult(describeBuild(build), build);
  }));
}

function registerUploadDraftTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('upload_draft', {
    title: 'Make a draft to look at',
    description: "Builds the latest saved version and uploads it to Cloudflare as a draft with its own link (Version URL), then checks the link opens. In git mode it pushes the draft branch to GitHub and waits for Cloudflare to build it (a few minutes). Never changes the live website. Changes made outside Claude are saved first. Share the link with the owner; publish only after they said yes. Takes about a minute; a brand-new address can take a few minutes more to open.",
    inputSchema: FolderInput,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }, ({ folder }) => runToolBody(async () => {
    const draft = await uploadSiteDraft(folder, dependencies);
    return successResult(describeDraft(draft), draft);
  }));
}

function registerPublishTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('publish', {
    title: 'Publish the draft',
    description: "Makes the draft of the current files live: only a draft uploaded from exactly the website's current saved version, which the owner has seen. Needs confirm: true after the owner's clear yes. To bring back something that was live before, use rollback_live instead.",
    inputSchema: PublishInput,
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
  }, ({ folder, confirm, replaceLiveChange }) => runToolBody(async () => {
    const outcome = await publishSiteDraft(folder, { confirm, replaceLiveChange }, dependencies);
    return successResult(describePublish(outcome), outcome);
  }));
}

function registerListLiveVersionsTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('list_live_versions', {
    title: 'What was live, and when',
    description: "Reads from Cloudflare what is live now, what was live before (when, and whether Claude, the dashboard or another tool did it) and drafts never published. Always current: the owner may have used the Cloudflare dashboard. Use a version's 8-character id with rollback_live.",
    inputSchema: ListLiveVersionsInput,
    annotations: { readOnlyHint: true, openWorldHint: true },
  }, ({ folder, count }) => runToolBody(async () => {
    const history = await listSiteLiveVersions(folder, count ?? DEFAULT_LIVE_HISTORY_COUNT, dependencies);
    return successResult(describeLiveVersions(history), history);
  }));
}

function registerRollbackLiveTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('rollback_live', {
    title: 'Bring back what was live before',
    description: "Makes a previously live version (from list_live_versions) live again, then brings the website's files back to match it, so the next change doesn't quietly undo the rollback. For the version that is live now, when it was made live outside Claude (e.g. a rollback in the Cloudflare dashboard), it only brings the files in line with it. The current files are saved first and the history keeps everything. A draft that was never live is refused: that's publish. Needs confirm: true after the owner's clear yes; if the request is ambiguous, ask which version they mean.",
    inputSchema: RollbackInput,
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
  }, ({ folder, version, confirm }) => runToolBody(async () => {
    const outcome = await rollbackSiteLive(folder, version, confirm, dependencies);
    return successResult(describeRollback(outcome), outcome);
  }));
}
