import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { ConfigLocations } from '../../src/config/locations.js';
import type { SiteManifest } from '../../src/config/siteManifest.js';
import type { ServerDependencies } from '../../src/serverDependencies.js';

/** Temp folders for one test file; never touches ~/.cf-website-creator. */
export class TempFolders {
  readonly #created: string[] = [];

  async create(prefix = 'cfwc-'): Promise<string> {
    const folder = await realpath(await mkdtemp(path.join(os.tmpdir(), prefix)));
    this.#created.push(folder);
    return folder;
  }

  async removeAll(): Promise<void> {
    await Promise.all(this.#created.splice(0).map((folder) => rm(folder, { recursive: true, force: true })));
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

export function testDependencies(configHome: string, homeDir: string): ServerDependencies {
  return { locations: { configHome }, homeDir, gitExecutable: 'git', now: () => FIXED_NOW };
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
