import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readBuildSettings } from '../../src/build/buildSettings.js';
import { BuildCommandUnsupportedError } from '../../src/build/errors.js';
import { fakeEnvText } from '../helpers/fakeEnv.js';
import { sampleManifest, TempFolders, writeFiles } from '../helpers/tempFolders.js';

describe('readBuildSettings', () => {
  const temp = new TempFolders();
  afterEach(() => temp.removeAll());

  async function settingsWith(env: Record<string, string> | undefined): Promise<Awaited<ReturnType<typeof readBuildSettings>>> {
    const configHome = await temp.create('cfwc-config-');
    if (env !== undefined) {
      await writeFiles(configHome, { [path.join('sites', 'jane-doe.env')]: fakeEnvText(env) });
    }
    return readBuildSettings({ folder: '/sites/jane', manifest: sampleManifest() }, { configHome });
  }

  it('defaults to npm run build into dist, also without a settings file', async () => {
    expect(await settingsWith(undefined)).toEqual({ script: 'build', outputDir: path.join('/sites/jane', 'dist') });
    expect(await settingsWith({ SITE_BUILD_COMMAND: '', SITE_OUTPUT_DIR: '' })).toEqual({ script: 'build', outputDir: path.join('/sites/jane', 'dist') });
  });

  it('uses another npm script and output folder from the settings file', async () => {
    expect(await settingsWith({ SITE_BUILD_COMMAND: '"npm run build:site"', SITE_OUTPUT_DIR: 'public-out' })).toEqual({ script: 'build:site', outputDir: path.join('/sites/jane', 'public-out') });
  });

  it('refuses anything that would need a shell', async () => {
    await expect(settingsWith({ SITE_BUILD_COMMAND: '"npm run build && rm -rf /"' })).rejects.toThrow(BuildCommandUnsupportedError);
    await expect(settingsWith({ SITE_BUILD_COMMAND: '"make site"' })).rejects.toThrow(BuildCommandUnsupportedError);
  });
});
