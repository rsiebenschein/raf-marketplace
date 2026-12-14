import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createSite } from '../../src/create/createSite.js';
import { runGit } from '../../src/history/git.js';
import { DEFAULT_SERVICE_ENDPOINTS } from '../../src/serverDependencies.js';
import { creationFixture, sampleCreateRequest } from './createSiteFixtures.js';
import { fakeEnvText } from './fakeEnv.js';
import { SITE_REPO } from './setupSite.js';
import { createLocalGitHub, writeFiles, type RecordingDependencies, type TempFolders } from './tempFolders.js';

export interface EditingSiteFixture {
  folder: string;
  dependencies: RecordingDependencies;
  /** The bare repository standing in for the site's GitHub repo. */
  githubRepository: string;
  backupFolder: string;
}

export interface EditingSiteOptions {
  /** false: no GitHub settings in the .env (backup "not configured"). */
  github?: boolean;
  deployMode?: 'direct' | 'git';
}

/**
 * A site made by create_site (small-business preset: /, /services, /about, /gallery, /contact),
 * with a .env pointing at a local bare repository as its GitHub backup and a temp backup folder.
 */
export async function createEditingSite(temp: TempFolders, options: EditingSiteOptions = {}): Promise<EditingSiteFixture> {
  const fixture = await creationFixture(temp);
  await createSite(sampleCreateRequest(fixture.folder), fixture.dependencies);
  const githubRoot = await temp.create('cfwc-github-');
  const backupFolder = await temp.create('cfwc-backup-');
  const githubWeb = await createLocalGitHub(githubRoot, SITE_REPO);
  const envOverrides = { SITE_SOURCE_DIR: fixture.folder, BACKUP_DIR: backupFolder, CLOUDFLARE_WORKER_NAME: 'sunrise-yoga', GITHUB_REPO: options.github === false ? undefined : SITE_REPO, DEPLOY_MODE: options.deployMode ?? 'direct' };
  await writeFiles(fixture.dependencies.locations.configHome, { [path.join('sites', 'sunrise-yoga.env')]: fakeEnvText(envOverrides) });
  const dependencies = { ...fixture.dependencies, endpoints: { ...DEFAULT_SERVICE_ENDPOINTS, githubWeb } };
  return { folder: fixture.folder, dependencies, githubRepository: path.join(githubRoot, ...`${SITE_REPO}.git`.split('/')), backupFolder };
}

export function readSiteFile(folder: string, ...parts: string[]): Promise<string> {
  return readFile(path.join(folder, ...parts), 'utf8');
}

export async function readMenu(folder: string): Promise<{ items: { title: string; type: string; path?: string; url?: string; children?: { title: string; path?: string }[] }[] }> {
  return JSON.parse(await readSiteFile(folder, 'src', 'data', 'navigation.json')) as Awaited<ReturnType<typeof readMenu>>;
}

/** Commit subjects, newest first. */
export async function commitMessages(folder: string): Promise<string[]> {
  const { stdout } = await runGit(['log', '--format=%s'], { cwd: folder });
  return stdout.trim().split('\n');
}

export async function isWorkingTreeClean(folder: string): Promise<boolean> {
  const { stdout } = await runGit(['status', '--porcelain'], { cwd: folder });
  return stdout.trim() === '';
}
