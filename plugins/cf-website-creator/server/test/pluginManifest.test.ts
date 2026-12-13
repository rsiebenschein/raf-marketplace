import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLUGIN_ROOT, REPO_ROOT } from './paths.js';

interface McpServerEntry { command: string; args: string[] }
interface PluginManifest { name: string; version: string; mcpServers: Record<string, McpServerEntry> }
interface MarketplaceManifest { plugins: { name: string; source: string }[] }

function readJson(filePath: string): unknown {
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

const plugin = readJson(path.join(PLUGIN_ROOT, '.claude-plugin', 'plugin.json')) as PluginManifest;
const marketplace = readJson(path.join(REPO_ROOT, '.claude-plugin', 'marketplace.json')) as MarketplaceManifest;

describe('plugin manifest', () => {
  it('is listed in the marketplace under the same name, sourced from its own folder', () => {
    const entry = marketplace.plugins.find((candidate) => candidate.name === plugin.name);
    expect(entry?.source).toBe(`./plugins/${plugin.name}`);
  });

  it('has a semver version', () => {
    expect(plugin.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('starts the MCP server from a file that exists in the plugin', () => {
    const server = plugin.mcpServers['cf-website-creator'];
    const scriptPath = server?.args[0]?.replace('${CLAUDE_PLUGIN_ROOT}', PLUGIN_ROOT) ?? '';
    expect(server?.command).toBe('node');
    expect(existsSync(scriptPath)).toBe(true);
  });
});
