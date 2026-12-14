import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import type { ConfigLocations } from '../../src/config/locations.js';
import type { SiteManifest } from '../../src/config/siteManifest.js';
import { EditingSessions } from '../../src/history/editingSessions.js';
import { runGit } from '../../src/history/git.js';
import { DEFAULT_SERVICE_ENDPOINTS, type ServerDependencies } from '../../src/serverDependencies.js';
import type { LaunchCommand } from '../../src/setup/editor.js';
import { FAKE_NPM_SCRIPT, PLUGIN_ROOT } from '../paths.js';
import { fakeFetch } from './fakeFetch.js';

/** Temp folders for one test file; never touches ~/.cf-website-creator. */
export class TempFolders {
  readonly #created: string[] = [];

  async create(prefix = 'cfwc-'): Promise<string> {
    const folder = await realpath(await mkdtemp(path.join(os.tmpdir(), prefix)));
    this.#created.push(folder);
    return folder;
  }

  async removeAll(): Promise<void> {
    await Promise.all(this.#created.splice(0).map((folder) => rm(folder, { recursive: true, force: true, maxRetries: 3 })));
  }
}

/** Writes files given as relative path → content, creating parent folders. */
export async function writeFiles(root: string, files: Record<string, string>): Promise<void> {
  for (const [relativePath, content] of Object.entries(files)) {
    const filePath = path.join(root, relativePath);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, content, 'utf8');
  }
}

export const FIXED_NOW = new Date('2026-12-13T10:00:00.000Z');

/** Records programs the code under test would launch (text editors), instead of starting them. */
export interface RecordingDependencies extends ServerDependencies {
  launched: LaunchCommand[];
}

/**
 * Safe defaults: temp config folders, macOS, Node 24, a fetch that fails on any request
 * (tests that need the network pass their own fake), launches that are only recorded, and the
 * test run's own sharp for pictures.
 */
export function testDependencies(configHome: string, homeDir: string, overrides: Partial<ServerDependencies> = {}): RecordingDependencies {
  const launched: LaunchCommand[] = [];
  return {
    locations: { configHome }, homeDir, gitExecutable: 'git', sshExecutable: 'ssh', now: () => FIXED_NOW,
    pluginRoot: PLUGIN_ROOT, platform: 'darwin', nodeVersion: '24.21.0', fetch: fakeFetch([]),
    endpoints: DEFAULT_SERVICE_ENDPOINTS, npm: { executable: process.execPath, prefixArgs: [FAKE_NPM_SCRIPT] },
    loadImageLibrary: () => Promise.resolve(sharp), sessions: new EditingSessions(),
    nodeExecutable: process.execPath, wait: () => Promise.resolve(),
    launchProcess: (command) => {
      launched.push(command);
      return Promise.resolve();
    },
    ...overrides,
    launched,
  };
}

export function testLocations(configHome: string, envFileOverride?: string): ConfigLocations {
  return envFileOverride === undefined ? { configHome } : { configHome, envFileOverride };
}

export function sampleManifest(overrides: Partial<SiteManifest> = {}): SiteManifest {
  return {
    siteId: 'jane-doe',
    displayName: 'Jane Doe',
    templateVersion: '1.0.0',
    createdAt: '2026-12-12',
    deployMode: 'direct',
    activeTheme: 'garden',
    ...overrides,
  };
}

export async function writeManagedSite(folder: string, manifest: SiteManifest = sampleManifest()): Promise<void> {
  await writeFiles(folder, { 'site.manifest.json': JSON.stringify(manifest, null, 2) });
}

/**
 * A folder of bare repositories laid out like github.com (<root>/<owner>/<name>.git), so
 * `git ls-remote` really runs. Returns the root as a file:// URL to use as the GitHub web base.
 */
export async function createLocalGitHub(root: string, repo: string): Promise<string> {
  const repositoryPath = path.join(root, ...`${repo}.git`.split('/'));
  await mkdir(repositoryPath, { recursive: true });
  await runGit(['init', '--bare', '--initial-branch=main'], { cwd: repositoryPath });
  return pathToFileURL(root).href.replace(/\/$/, '');
}
