import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { vi } from 'vitest';
import { FAKE_WRANGLER_SCRIPT } from '../paths.js';
import { createEditingSite, type EditingSiteFixture } from './editingSite.js';
import { FakeCloudflare, type FakeCloudflareOptions } from './fakeCloudflare.js';
import { FakeWorkersBuilds } from './fakeWorkersBuilds.js';
import type { TempFolders } from './tempFolders.js';

export interface DeploySiteFixture extends EditingSiteFixture {
  cloudflare: FakeCloudflare;
}

export interface DeploySiteOptions extends FakeCloudflareOptions {
  /** git: DEPLOY_MODE=git, and Workers Builds watches the local "GitHub" repository (M6). */
  mode?: 'direct' | 'git';
}

/**
 * An editing site whose building tools count as installed, with the fake wrangler in its
 * node_modules and a fake Cloudflare behind dependencies.fetch. Stubs FAKE_WRANGLER_RECORD:
 * call vi.unstubAllEnvs() after each test.
 */
export async function createDeploySite(temp: TempFolders, options: DeploySiteOptions = {}): Promise<DeploySiteFixture> {
  const fixture = await createEditingSite(temp, { deployMode: options.mode ?? 'direct' });
  await installFakeWrangler(fixture.folder);
  const recordFile = path.join(await temp.create('cfwc-wrangler-record-'), 'runs.ndjson');
  vi.stubEnv('FAKE_WRANGLER_RECORD', recordFile);
  const cloudflare = new FakeCloudflare(recordFile, options);
  if (options.mode === 'git') {
    cloudflare.workersBuilds = workersBuildsFor(cloudflare, fixture.githubRepository);
  }
  return { ...fixture, cloudflare, dependencies: { ...fixture.dependencies, fetch: cloudflare.fetch } };
}

function workersBuildsFor(cloudflare: FakeCloudflare, githubRepository: string): FakeWorkersBuilds {
  const deployVersion = (message: string) => cloudflare.addVersion(message, { liveBy: 'wrangler', deploymentMessage: message });
  return new FakeWorkersBuilds({ githubRepository, workerName: cloudflare.workerName, subdomain: cloudflare.subdomain, deployVersion });
}

async function installFakeWrangler(siteFolder: string): Promise<void> {
  const wranglerFolder = path.join(siteFolder, 'node_modules', 'wrangler');
  await mkdir(path.join(wranglerFolder, 'bin'), { recursive: true });
  await writeFile(path.join(wranglerFolder, 'package.json'), '{ "name": "wrangler", "type": "module" }\n', 'utf8');
  await copyFile(FAKE_WRANGLER_SCRIPT, path.join(wranglerFolder, 'bin', 'wrangler.js'));
  await writeFile(path.join(siteFolder, 'node_modules', '.package-lock.json'), '{}\n', 'utf8');
}
