import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { afterEach, describe, expect, it } from 'vitest';
import { createServer } from '../src/server.js';
import { readPluginVersion } from '../scripts/pluginVersion.mjs';

describe('MCP server (in memory)', () => {
  const client = new Client({ name: 'contract-test', version: '0.0.0' });

  afterEach(async () => {
    await client.close();
  });

  it('identifies itself with the plugin version and gives instructions', async () => {
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await createServer().connect(serverTransport);
    await client.connect(clientTransport);

    expect(client.getServerVersion()).toEqual({ name: 'cf-website-creator', version: readPluginVersion() });
    expect(client.getInstructions()).toMatch(/draft/);
  });
});
