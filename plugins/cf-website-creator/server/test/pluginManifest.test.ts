import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLUGIN_ROOT, REPO_ROOT } from './paths.js';

interface McpServerEntry { command: string; args: string[] }
interface PluginManifest { name: string; version: string; mcpServers: Record<string, McpServerEntry>; userConfig?: unknown }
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

  it('asks for no plugin settings: Cowork never prompts for them, so secrets stay in the per-site .env (G11, D70)', () => {
    expect(plugin.userConfig).toBeUndefined();
    expect(JSON.stringify(plugin.mcpServers)).not.toContain('user_config');
  });

  it('stays within the claude.ai plugin limits (5,000 files, 200 MB)', () => {
    const files = execFileSync('git', ['ls-files', '-z', '--', '.'], { cwd: PLUGIN_ROOT, encoding: 'utf8' }).split('\0').filter((file) => file !== '');
    const bytes = files.reduce((total, file) => total + (existsSync(path.join(PLUGIN_ROOT, file)) ? statSync(path.join(PLUGIN_ROOT, file)).size : 0), 0);
    expect(files.length).toBeLessThan(5_000);
    expect(bytes).toBeLessThan(200 * 1024 * 1024);
  });
});
