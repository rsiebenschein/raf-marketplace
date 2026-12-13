import { McpServer } from '@modelcontextprotocol/server';
import { defaultServerDependencies, type ServerDependencies } from './serverDependencies.js';
import { SERVER_INSTRUCTIONS, SERVER_NAME, SERVER_VERSION } from './serverIdentity.js';
import { registerSiteDetectionTools } from './tools/siteDetectionTools.js';
import { registerSetupTools } from './tools/setupTools.js';
import { registerSiteHistoryTools } from './tools/siteHistoryTools.js';
import { registerSiteSummaryTools } from './tools/siteSummaryTools.js';

/** Builds the MCP server and registers its tools, prompts and resources. */
export function createServer(dependencies: ServerDependencies = defaultServerDependencies()): McpServer {
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    { instructions: SERVER_INSTRUCTIONS },
  );
  registerSiteDetectionTools(server, dependencies);
  registerSiteHistoryTools(server, dependencies);
  registerSiteSummaryTools(server, dependencies);
  registerSetupTools(server, dependencies);
  return server;
}
