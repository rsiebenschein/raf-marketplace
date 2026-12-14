import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { vi } from 'vitest';
import { FAKE_WRANGLER_SCRIPT } from '../paths.js';
import { createEditingSite, type EditingSiteFixture } from './editingSite.js';
import { FakeCloudflare, type FakeCloudflareOptions } from './fakeCloudflare.js';
import type { TempFolders } from './tempFolders.js';

export interface DeploySiteFixture extends EditingSiteFixture {
  cloudflare: FakeCloudflare;
}

/**
 * An editing site whose building tools count as installed, with the fake wrangler in its
 * node_modules and a fake Cloudflare behind dependencies.fetch. Stubs FAKE_WRANGLER_RECORD:
 * call vi.unstubAllEnvs() after each test.
 */
export async function createDeploySite(temp: TempFolders, options: FakeCloudflareOptions = {}): Promise<DeploySiteFixture> {
  const fixture = await createEditingSite(temp);
  await installFakeWrangler(fixture.folder);
  const recordFile = path.join(await temp.create('cfwc-wrangler-record-'), 'runs.ndjson');
  vi.stubEnv('FAKE_WRANGLER_RECORD', recordFile);
  const cloudflare = new FakeCloudflare(recordFile, options);
  return { ...fixture, cloudflare, dependencies: { ...fixture.dependencies, fetch: cloudflare.fetch } };
}

async function installFakeWrangler(siteFolder: string): Promise<void> {
  const wranglerFolder = path.join(siteFolder, 'node_modules', 'wrangler');
  await mkdir(path.join(wranglerFolder, 'bin'), { recursive: true });
  await writeFile(path.join(wranglerFolder, 'package.json'), '{ "name": "wrangler", "type": "module" }\n', 'utf8');
  await copyFile(FAKE_WRANGLER_SCRIPT, path.join(wranglerFolder, 'bin', 'wrangler.js'));
  await writeFile(path.join(siteFolder, 'node_modules', '.package-lock.json'), '{}\n', 'utf8');
}
