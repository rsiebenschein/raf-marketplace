import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { detectSite } from '../config/siteDetection.js';
import { readSiteRegistry } from '../config/siteRegistry.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { describeDetection } from './detectionMessages.js';
import { runToolBody, successResult } from './toolResults.js';

const FOLDER_DESCRIPTION = "Full path of the session's working folder (e.g. C:\\Users\\jane\\MyWebsite or /Users/jane/MyWebsite). Leave out in plain chat or when there is no folder.";

const DetectSiteInput = z.object({
  folder: z.string().min(1).optional().describe(FOLDER_DESCRIPTION),
});

export function registerSiteDetectionTools(server: McpServer, dependencies: ServerDependencies): void {
  registerDetectSiteTool(server, dependencies);
  registerListSitesTool(server, dependencies);
}

function registerDetectSiteTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('detect_site', {
    title: 'Detect the website',
    description: 'Call first in every session. Classifies the working folder as a managed site, an existing website not managed yet, or a new/unrelated folder; without a folder, lists the known sites. Read-only, except that a managed site is added to the list of known sites.',
    inputSchema: DetectSiteInput,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
  }, ({ folder }) => runToolBody(async () => {
    const detection = await detectSite(folder, dependencies);
    return successResult(describeDetection(detection), detection);
  }));
}

function registerListSitesTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('list_sites', {
    title: 'List known websites',
    description: 'Lists the websites known on this computer (name, id, folder). Contains no secrets.',
    annotations: { readOnlyHint: true },
  }, () => runToolBody(async () => {
    const { sites } = await readSiteRegistry(dependencies.locations);
    const message = sites.length === 0 ? 'No websites on this computer yet.' : `Known websites: ${sites.map((site) => site.displayName).join(', ')}.`;
    return successResult(message, { sites });
  }));
}
