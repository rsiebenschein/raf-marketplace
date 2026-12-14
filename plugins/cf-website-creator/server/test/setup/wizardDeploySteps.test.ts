import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWorkerStep } from '../../src/setup/wizardDeploySteps.js';
import { createDeploySite } from '../helpers/deploySite.js';
import { TempFolders } from '../helpers/tempFolders.js';

describe('setup_wizard step create-worker (git mode, D65)', () => {
  const temp = new TempFolders();
  afterEach(async () => {
    vi.unstubAllEnvs();
    await temp.removeAll();
  });

  it('creates the Worker with the "being prepared" page, once', async () => {
    const site = await createDeploySite(temp, { mode: 'git', workerExists: false });
    const created = await createWorkerStep({ folder: site.folder }, site.dependencies);
    expect(created).toMatchObject({ changed: true, done: expect.stringContaining('guide workers-builds') as unknown });
    expect(site.cloudflare.wranglerRuns()).toMatchObject([{ command: 'deploy', workerName: 'sunrise-yoga', placeholderPage: expect.stringContaining('Sunrise Yoga') as unknown }]);
    const again = await createWorkerStep({ folder: site.folder }, site.dependencies);
    expect(again.changed).toBe(false);
    expect(site.cloudflare.wranglerRuns()).toHaveLength(1);
  });
});
