import { McpServer } from '@modelcontextprotocol/server';
import { SERVER_INSTRUCTIONS, SERVER_NAME, SERVER_VERSION } from './serverIdentity.js';

/** Builds the MCP server and registers its tools, prompts and resources. */
export function createServer(): McpServer {
  return new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    { instructions: SERVER_INSTRUCTIONS },
  );
}
