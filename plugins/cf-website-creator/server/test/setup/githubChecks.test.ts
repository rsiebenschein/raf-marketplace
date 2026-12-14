import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import path from 'node:path';
import { Secret } from '../../src/config/secret.js';
import { basicAuthorization, gitHttpsAuthEnvironment } from '../../src/setup/githubGitAccess.js';
import { runGitHubChecks, type GitHubCheckContext } from '../../src/setup/githubChecks.js';
import { parseSshGreeting } from '../../src/setup/githubSsh.js';
import { expectNoSecretIn, FAKE_GITHUB_TOKEN } from '../helpers/fakeEnv.js';
import { fakeFetch, offlineFetch, untrustedCertificateFetch, type FakeRoute } from '../helpers/fakeFetch.js';
import { githubRoutes, setupEnvFrom } from '../helpers/setupFixtures.js';
import { createLocalGitHub, TempFolders } from '../helpers/tempFolders.js';

const REPO = 'jane/jane-doe-site';

describe('runGitHubChecks (HTTPS token)', () => {
  const temp = new TempFolders();
  let webBaseUrl: string;

  beforeEach(async () => {
    webBaseUrl = await createLocalGitHub(await temp.create('cfwc-github-'), REPO);
  });
  afterEach(() => temp.removeAll());

  function context(fetchImpl: typeof fetch): GitHubCheckContext {
    return { fetch: fetchImpl, apiBaseUrl: 'https://api.github.com', webBaseUrl, gitExecutable: 'git', sshExecutable: 'ssh' };
  }

  async function check(routes: FakeRoute[] | typeof fetch, overrides: Record<string, string | undefined> = {}) {
    const fetchImpl = Array.isArray(routes) ? fakeFetch(routes) : routes;
    const group = await runGitHubChecks(setupEnvFrom({ GITHUB_REPO: REPO, ...overrides }), context(fetchImpl));
    expectNoSecretIn(JSON.stringify(group));
    return group;
  }

  it('passes auth, repo (via a real git ls-remote) and push', async () => {
    const group = await check(githubRoutes(REPO));
    expect(group.items.map(({ id, status }) => [id, status])).toEqual([['github.auth', 'ok'], ['github.repo', 'ok'], ['github.push', 'ok']]);
    expect(group.skipped).toEqual([]);
  });

  it('mentions a public repository without failing', async () => {
    const group = await check(githubRoutes(REPO, { isPrivate: false }));
    expect(group.items[1]?.explanation).toContain('public');
  });

  it('reports a rejected token and skips the rest', async () => {
    const group = await check(githubRoutes(REPO, { apiStatus: 401 }));
    expect(group.items).toEqual([expect.objectContaining({ id: 'github.auth', status: 'broken', guide: 'github-auth-https' })]);
    expect(group.skipped.map(({ id }) => id)).toEqual(['github.repo', 'github.push']);
  });

  it('reports a repository the token cannot see', async () => {
    const group = await check(githubRoutes(REPO, { apiStatus: 404 }));
    expect(group.items[1]).toMatchObject({ id: 'github.repo', status: 'broken', guide: 'github-repo' });
  });

  it('reports a read-only token as unable to push', async () => {
    const group = await check(githubRoutes(REPO, { pushStatus: 403 }));
    expect(group.items[2]).toMatchObject({ id: 'github.push', status: 'broken', guide: 'github-auth-https' });
    expect(group.items[2]?.fix).toContain('Read and write');
  });

  it('reports a repo that git cannot read even though the API sees it', async () => {
    const group = await check(githubRoutes('jane/not-on-disk'), { GITHUB_REPO: 'jane/not-on-disk' });
    expect(group.items[1]).toMatchObject({ id: 'github.repo', status: 'broken' });
  });

  it('reports a blank token or repo without calling GitHub', async () => {
    const noToken = await check([], { GITHUB_TOKEN: '' });
    expect(noToken.items[0]).toMatchObject({ id: 'github.auth', status: 'missing', wizardStep: 'open-env' });
    const noRepo = await check([], { GITHUB_REPO: '' });
    expect(noRepo.items[0]).toMatchObject({ id: 'github.repo', status: 'missing', guide: 'github-repo' });
  });

  it('turns a network failure into a broken item', async () => {
    const group = await check(offlineFetch());
    expect(group.items[0]).toMatchObject({ id: 'github.auth', status: 'broken' });
    expect(group.items[0]?.explanation).toMatch(/couldn't reach GitHub/);
  });

  it('names an untrusted certificate instead of blaming the internet connection', async () => {
    const group = await check(untrustedCertificateFetch());
    expect(group.items[0]?.explanation).toMatch(/couldn't connect to GitHub: .*doesn't trust the secure connection/);
    expect(group.items[0]?.fix).toMatch(/HTTPS scanning/);
  });

  it('sends the token to the API as a Bearer header and to git as a Basic header', async () => {
    const fetchImpl = fakeFetch(githubRoutes(REPO));
    await check(fetchImpl);
    expect(fetchImpl.requests[0]?.headers.authorization).toBe(`Bearer ${FAKE_GITHUB_TOKEN}`);
    expect(fetchImpl.requests[1]?.headers.authorization).toBe(basicAuthorization(new Secret(FAKE_GITHUB_TOKEN)));
  });
});

describe('gitHttpsAuthEnvironment', () => {
  it('passes the header through per-command environment config, never arguments or git config', () => {
    const environment = gitHttpsAuthEnvironment('https://github.com', new Secret(FAKE_GITHUB_TOKEN));
    expect(environment).toMatchObject({
      GIT_CONFIG_COUNT: '2',
      GIT_CONFIG_KEY_0: 'http.https://github.com/.extraHeader',
      GIT_CONFIG_KEY_1: 'credential.helper',
      GIT_CONFIG_VALUE_1: '',
    });
    const header = environment.GIT_CONFIG_VALUE_0 ?? '';
    expect(header.startsWith('Authorization: Basic ')).toBe(true);
    expect(Buffer.from(header.slice('Authorization: Basic '.length), 'base64').toString()).toBe(`x-access-token:${FAKE_GITHUB_TOKEN}`);
  });
});

describe('runGitHubChecks (SSH key)', () => {
  const sshContext = (sshExecutable: string): GitHubCheckContext => ({ fetch: fakeFetch([]), apiBaseUrl: 'https://api.github.com', webBaseUrl: 'https://github.com', gitExecutable: 'git', sshExecutable });

  it('reports a key GitHub does not accept (no network call, no token needed)', async () => {
    // node rejects ssh's -T option: the same shape as a refused key (no greeting).
    const group = await runGitHubChecks(setupEnvFrom({ GIT_AUTH: 'ssh', GITHUB_TOKEN: '' }), sshContext(process.execPath));
    expect(group.items).toEqual([expect.objectContaining({ id: 'github.auth', status: 'broken', guide: 'github-auth-ssh' })]);
  });

  it('reports a missing ssh program', async () => {
    const group = await runGitHubChecks(setupEnvFrom({ GIT_AUTH: 'ssh' }), sshContext(path.join(process.cwd(), 'no-such-ssh')));
    expect(group.items[0]?.explanation).toContain("ssh program isn't installed");
  });
});

describe('parseSshGreeting', () => {
  it('reads the account from GitHub greeting, and an unknown host', () => {
    expect(parseSshGreeting("Hi jane-doe! You've successfully authenticated, but GitHub does not provide shell access.")).toEqual({ outcome: 'authenticated', account: 'jane-doe' });
    expect(parseSshGreeting('Host key verification failed.')).toEqual({ outcome: 'host-unknown' });
    expect(parseSshGreeting('git@github.com: Permission denied (publickey).')).toEqual({ outcome: 'denied' });
  });
});
