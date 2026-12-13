import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { vi } from 'vitest';
import { runGit } from '../../src/history/git.js';
import { DEFAULT_SERVICE_ENDPOINTS, type ServerDependencies } from '../../src/serverDependencies.js';
import { fakeEnvText } from './fakeEnv.js';
import { fakeFetch, type FakeFetch, type FakeRoute } from './fakeFetch.js';
import { githubRoutes, healthyCloudflareRoutes } from './setupFixtures.js';
import { createLocalGitHub, testDependencies, writeFiles, writeManagedSite, type RecordingDependencies, type TempFolders } from './tempFolders.js';

export const SITE_REPO = 'jane/jane-doe-site';

export interface SetupSiteOptions {
  env?: Record<string, string | undefined> | 'none';
  gitRepository?: boolean;
  /** package.json + lockfile + installed marker + wrangler.jsonc with draft links on (default true). */
  siteFiles?: boolean;
  routes?: FakeRoute[];
  dependencies?: Partial<ServerDependencies>;
}

export interface SetupSiteFixture {
  folder: string;
  envPath: string;
  backupFolder: string;
  dependencies: RecordingDependencies & { fetch: FakeFetch };
}

/** A fully set-up managed site in temp folders: git repo with identity, .env, local "GitHub", fake Cloudflare. */
export async function createSetupSite(temp: TempFolders, options: SetupSiteOptions = {}): Promise<SetupSiteFixture> {
  const configHome = await temp.create('cfwc-config-');
  const homeDir = await temp.create('cfwc-home-');
  const folder = await temp.create('cfwc-site-');
  const backupFolder = await temp.create('cfwc-backup-');
  const githubRoot = await temp.create('cfwc-github-');
  await writeManagedSite(folder);
  if (options.siteFiles !== false) {
    await writeInstalledSiteFiles(folder);
  }
  if (options.gitRepository !== false) {
    await initRepositoryWithIdentity(folder);
  }
  const envPath = path.join(configHome, 'sites', 'jane-doe.env');
  if (options.env !== 'none') {
    await writeFiles(configHome, { [path.join('sites', 'jane-doe.env')]: fakeEnvText({ SITE_SOURCE_DIR: folder, BACKUP_DIR: backupFolder, GITHUB_REPO: SITE_REPO, ...options.env }) });
  }
  const githubWeb = await createLocalGitHub(githubRoot, SITE_REPO);
  const fetch = fakeFetch(options.routes ?? [...healthyCloudflareRoutes(), ...githubRoutes(SITE_REPO)]);
  const dependencies = testDependencies(configHome, homeDir, { fetch, endpoints: { ...DEFAULT_SERVICE_ENDPOINTS, githubWeb }, ...options.dependencies });
  return { folder, envPath, backupFolder, dependencies: dependencies as RecordingDependencies & { fetch: FakeFetch } };
}

async function initRepositoryWithIdentity(folder: string): Promise<void> {
  await runGit(['init', '--initial-branch=main'], { cwd: folder });
  await runGit(['config', '--local', 'user.name', 'Jane Doe'], { cwd: folder });
  await runGit(['config', '--local', 'user.email', 'jane@example.com'], { cwd: folder });
}

/** Hides the developer's global and system git config, so "identity not set" is testable. */
export async function isolateGlobalGitConfig(temp: TempFolders): Promise<void> {
  const emptyConfig = path.join(await temp.create('cfwc-gitconfig-'), 'config');
  await writeFile(emptyConfig, '');
  vi.stubEnv('GIT_CONFIG_GLOBAL', emptyConfig);
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
}

export const STARTER_WRANGLER_CONFIG = '{\n  // comment kept\n  "name": "jane-doe",\n  "workers_dev": true,\n  "preview_urls": true\n}\n';

/** What a built starter site has on disk once npm ci ran: package files, npm's marker, wrangler.jsonc. */
export async function writeInstalledSiteFiles(folder: string): Promise<void> {
  await writeFiles(folder, {
    'package.json': '{ "name": "jane-doe" }\n',
    'package-lock.json': '{ "name": "jane-doe", "lockfileVersion": 3 }\n',
    'wrangler.jsonc': STARTER_WRANGLER_CONFIG,
  });
  await writeFiles(folder, { [path.join('node_modules', '.package-lock.json')]: '{}\n' });
}
