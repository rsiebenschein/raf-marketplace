import { describe, expect, it } from 'vitest';
import { runWorkersBuildsCheck } from '../../src/setup/workersBuildsCheck.js';
import { expectNoSecretIn } from '../helpers/fakeEnv.js';
import { fakeFetch, offlineFetch, type FakeRoute } from '../helpers/fakeFetch.js';
import { CLOUDFLARE_API, setupEnvFrom, workersBuildsRoutes, type BuildsConnectionOptions } from '../helpers/setupFixtures.js';

async function check(routes: FakeRoute[] | typeof fetch, overrides: Record<string, string | undefined> = { DEPLOY_MODE: 'git' }) {
  const fetchImpl = Array.isArray(routes) ? fakeFetch(routes) : routes;
  const group = await runWorkersBuildsCheck(setupEnvFrom(overrides), { fetch: fetchImpl, baseUrl: CLOUDFLARE_API });
  expectNoSecretIn(JSON.stringify(group));
  return group.items[0];
}

async function checkGit(options: BuildsConnectionOptions) {
  return check(workersBuildsRoutes(options));
}

describe('runWorkersBuildsCheck (D65)', () => {
  it('passes in git mode when the Worker builds from the right repository with previews', async () => {
    expect(await checkGit({})).toMatchObject({ id: 'cloudflare.builds', status: 'ok' });
  });

  it('asks the owner to connect a Worker that is not connected yet', async () => {
    expect(await checkGit({ connected: false })).toMatchObject({ status: 'missing', guide: 'workers-builds', wizardStep: 'verify-workers-builds', humanMustAct: true });
  });

  it('names the wrong repository, production branch or switched-off previews', async () => {
    expect((await checkGit({ repo: 'jane/other-site' }))?.explanation).toContain('jane/other-site');
    expect((await checkGit({ productionBranch: 'live' }))?.explanation).toContain('live');
    expect((await checkGit({ previewsEnabled: false }))?.explanation).toContain('preview builds are switched off');
  });

  it('sends a token without the Builds permission to the token guide', async () => {
    expect(await checkGit({ buildsStatus: 403 })).toMatchObject({ status: 'broken', guide: 'cloudflare-token', wizardStep: 'open-env' });
  });

  it('reports an unreachable Cloudflare in git mode', async () => {
    expect(await check(offlineFetch())).toMatchObject({ status: 'broken', humanMustAct: true });
  });

  it('in direct mode warns only when the Worker is connected to GitHub (pushes would go live)', async () => {
    const direct = { DEPLOY_MODE: 'direct' };
    expect((await check(workersBuildsRoutes({}), direct))?.explanation).toContain('without a draft');
    expect(await check(workersBuildsRoutes({ connected: false }), direct)).toBeUndefined();
    expect(await check(workersBuildsRoutes({ buildsStatus: 403 }), direct)).toBeUndefined();
    expect(await check(workersBuildsRoutes({ worker: false }), direct)).toBeUndefined();
  });
});
