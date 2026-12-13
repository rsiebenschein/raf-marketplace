import path from 'node:path';
import type { CreateSiteRequest } from '../../src/create/createSiteRequest.js';
import type { RecordingDependencies, TempFolders } from './tempFolders.js';
import { testDependencies } from './tempFolders.js';

export interface CreationFixture {
  dependencies: RecordingDependencies;
  parent: string;
  folder: string;
}

/** Temp config/home folders and a not-yet-existing site folder inside a temp parent. */
export async function creationFixture(temp: TempFolders): Promise<CreationFixture> {
  const dependencies = testDependencies(await temp.create('cfwc-config-'), await temp.create('cfwc-home-'));
  const parent = await temp.create('cfwc-sites-');
  return { dependencies, parent, folder: path.join(parent, 'sunrise-yoga') };
}

export function sampleCreateRequest(folder: string, overrides: Partial<CreateSiteRequest> = {}): CreateSiteRequest {
  return {
    folder,
    siteName: 'Sunrise Yoga',
    purpose: 'Yoga classes for every body in Leeds.',
    audience: 'Beginners and regulars looking for a class nearby',
    tone: 'warm',
    preset: 'small-business',
    gitName: 'Jane Doe',
    gitEmail: 'jane@example.com',
    ...overrides,
  };
}
