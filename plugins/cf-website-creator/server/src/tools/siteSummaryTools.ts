import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { writeSiteSummary } from '../config/siteSummary.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { runToolBody, successResult } from './toolResults.js';

const WriteSiteSummaryInput = z.object({
  folder: z.string().min(1).describe('Full path of the managed site folder.'),
});

export function registerSiteSummaryTools(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('write_site_summary', {
    title: 'Update the site summary',
    description: 'Rewrites spec/site-summary.md (identity, menu, look, status, recent changes, open items) so any later session understands the site. Returns the Markdown.',
    inputSchema: WriteSiteSummaryInput,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
  }, ({ folder }) => runToolBody(async () => {
    const summary = await writeSiteSummary(folder, dependencies.now());
    return successResult('Updated the site summary.', summary);
  }));
}
