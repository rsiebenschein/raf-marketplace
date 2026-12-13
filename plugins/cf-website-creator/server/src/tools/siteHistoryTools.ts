import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { initSiteRepository } from '../history/gitRepository.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { runToolBody, successResult } from './toolResults.js';

const InitSiteGitInput = z.object({
  folder: z.string().min(1).describe('Full path of the site folder, as detect_site returned it.'),
});

export function registerSiteHistoryTools(server: McpServer, dependencies: ServerDependencies): void {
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
