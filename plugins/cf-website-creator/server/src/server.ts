import { McpServer } from '@modelcontextprotocol/server';
import { defaultServerDependencies, type ServerDependencies } from './serverDependencies.js';
import { SERVER_INSTRUCTIONS, SERVER_NAME, SERVER_VERSION } from './serverIdentity.js';
import { registerNewSitePrompt } from './prompts/newSitePrompt.js';
import { registerDeployTools } from './tools/deployTools.js';
import { registerSiteBackupTools } from './tools/siteBackupTools.js';
import { registerSiteCreationTools } from './tools/siteCreationTools.js';
import { registerSiteDetectionTools } from './tools/siteDetectionTools.js';
import { registerSiteFileTools } from './tools/siteFileTools.js';
import { registerSiteImageTools } from './tools/siteImageTools.js';
import { registerSiteNavigationTools } from './tools/siteNavigationTools.js';
import { registerSiteThemeTools } from './tools/siteThemeTools.js';
import { registerSetupTools } from './tools/setupTools.js';
import { registerSiteHistoryTools } from './tools/siteHistoryTools.js';
import { registerSiteSummaryTools } from './tools/siteSummaryTools.js';

/** Builds the MCP server and registers its tools and prompts. */
export function createServer(dependencies: ServerDependencies = defaultServerDependencies()): McpServer {
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    { instructions: SERVER_INSTRUCTIONS },
  );
  registerSiteDetectionTools(server, dependencies);
  registerSiteHistoryTools(server, dependencies);
  registerSiteSummaryTools(server, dependencies);
  registerSetupTools(server, dependencies);
  registerSiteCreationTools(server, dependencies);
  registerSiteFileTools(server, dependencies);
  registerSiteNavigationTools(server, dependencies);
  registerSiteThemeTools(server, dependencies);
  registerSiteImageTools(server, dependencies);
  registerDeployTools(server, dependencies);
  registerSiteBackupTools(server, dependencies);
  registerNewSitePrompt(server);
  return server;
}
