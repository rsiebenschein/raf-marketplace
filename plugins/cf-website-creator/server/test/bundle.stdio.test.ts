import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { existsSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { readPluginVersion } from '../scripts/pluginVersion.mjs';
import { BUNDLED_SERVER } from './paths.js';

describe('bundled server (dist/server.mjs over stdio)', () => {
  const client = new Client({ name: 'bundle-test', version: '0.0.0' });

  afterEach(async () => {
    await client.close();
  });

  it('exists: run `npm run bundle` first', () => {
    expect(existsSync(BUNDLED_SERVER)).toBe(true);
  });

  it('starts with node and completes the MCP handshake', async () => {
    const transport = new StdioClientTransport({ command: process.execPath, args: [BUNDLED_SERVER], stderr: 'pipe' });
    await client.connect(transport);

    expect(client.getServerVersion()).toEqual({ name: 'cf-website-creator', version: readPluginVersion() });
  });
});
