import { describe, expect, it } from 'vitest';
import { Secret } from '../../src/config/secret.js';
import { registerWorkersSubdomain, verifyCloudflareToken } from '../../src/setup/cloudflareApi.js';
import { runCloudflareChecks } from '../../src/setup/cloudflareChecks.js';
import { CloudflareUnexpectedResponseError, SubdomainRejectedError } from '../../src/setup/errors.js';
import { expectNoSecretIn, FAKE_CLOUDFLARE_TOKEN } from '../helpers/fakeEnv.js';
import { cloudflareBody, fakeFetch, offlineFetch, untrustedCertificateFetch, type FakeRoute } from '../helpers/fakeFetch.js';
import {
  accountTokenRoutes, ACCOUNT_ID, CLOUDFLARE_API, healthyCloudflareRoutes, rejectedTokenRoutes, setupEnvFrom, wrongAccountRoutes,
} from '../helpers/setupFixtures.js';

async function check(routes: FakeRoute[] | typeof fetch, overrides: Record<string, string | undefined> = {}) {
  const fetchImpl = Array.isArray(routes) ? fakeFetch(routes) : routes;
  const group = await runCloudflareChecks(setupEnvFrom(overrides), { fetch: fetchImpl, baseUrl: CLOUDFLARE_API });
  expectNoSecretIn(JSON.stringify(group));
  return group;
}

function statuses(group: Awaited<ReturnType<typeof check>>): Record<string, string> {
  return Object.fromEntries(group.items.map((item) => [item.id, item.status]));
}

describe('runCloudflareChecks', () => {
  it('passes token, account and subdomain for a working user token', async () => {
    const group = await check(healthyCloudflareRoutes());
    expect(statuses(group)).toEqual({ 'cloudflare.token': 'ok', 'cloudflare.account': 'ok', 'cloudflare.subdomain': 'ok' });
    expect(group.items[0]?.explanation).toContain('user token');
    expect(group.items[2]?.explanation).toContain('raf-test.workers.dev');
  });

  it('accepts an account token that the user endpoint rejects', async () => {
    const group = await check(accountTokenRoutes());
    expect(statuses(group)).toEqual({ 'cloudflare.token': 'ok', 'cloudflare.account': 'ok', 'cloudflare.subdomain': 'ok' });
    expect(group.items[0]?.explanation).toContain('account token');
  });

  it('reports a token both endpoints reject as broken and skips the rest', async () => {
    const group = await check(rejectedTokenRoutes());
    expect(group.items).toEqual([expect.objectContaining({ id: 'cloudflare.token', status: 'broken', guide: 'cloudflare-token', humanMustAct: true })]);
    expect(group.skipped).toEqual([{ id: 'cloudflare.account', waitingFor: 'cloudflare.token' }, { id: 'cloudflare.subdomain', waitingFor: 'cloudflare.token' }]);
  });

  it('reports an expired token', async () => {
    const group = await check([{ url: '/user/tokens/verify', status: 200, body: cloudflareBody({ id: 'x', status: 'expired' }) }]);
    expect(group.items[0]).toMatchObject({ status: 'broken' });
    expect(group.items[0]?.explanation).toContain('expired');
  });

  it('reports a blank token as missing without calling Cloudflare', async () => {
    const fetchImpl = fakeFetch([]);
    const group = await check(fetchImpl, { CLOUDFLARE_API_TOKEN: '' });
    expect(group.items[0]).toMatchObject({ id: 'cloudflare.token', status: 'missing', wizardStep: 'open-env' });
    expect(group.items[1]).toMatchObject({ id: 'cloudflare.account', status: 'ok' });
    expect(fetchImpl.requests).toEqual([]);
  });

  it('tells a missing Workers permission from a wrong Account ID', async () => {
    const permission = await check(wrongAccountRoutes(true));
    expect(permission.items[1]).toMatchObject({ id: 'cloudflare.account', status: 'broken', guide: 'cloudflare-token' });
    const account = await check(wrongAccountRoutes(false));
    expect(account.items[1]).toMatchObject({ id: 'cloudflare.account', status: 'broken', guide: 'cloudflare-account' });
  });

  it('reports a missing Account ID after verifying the token', async () => {
    const group = await check(healthyCloudflareRoutes(), { CLOUDFLARE_ACCOUNT_ID: '' });
    expect(group.items[1]).toMatchObject({ id: 'cloudflare.account', status: 'missing', guide: 'cloudflare-account' });
    expect(group.skipped).toEqual([{ id: 'cloudflare.subdomain', waitingFor: 'cloudflare.account' }]);
  });

  it('offers to register a missing workers.dev subdomain', async () => {
    const group = await check(healthyCloudflareRoutes(null));
    expect(group.items[2]).toMatchObject({ id: 'cloudflare.subdomain', status: 'missing', wizardStep: 'register-subdomain', humanMustAct: false });
  });

  it('turns a network failure into a broken item instead of failing the checklist', async () => {
    const group = await check(offlineFetch());
    expect(group.items[0]).toMatchObject({ id: 'cloudflare.token', status: 'broken' });
    expect(group.items[0]?.explanation).toMatch(/couldn't reach Cloudflare/);
    expect(group.items[0]?.fix).toMatch(/internet connection/);
  });

  it('tells an untrusted certificate (antivirus HTTPS scanning, company proxy) from being offline', async () => {
    const group = await check(untrustedCertificateFetch());
    expect(group.items[0]).toMatchObject({ id: 'cloudflare.token', status: 'broken' });
    expect(group.items[0]?.explanation).toMatch(/doesn't trust the secure connection/);
    expect(group.items[0]?.fix).toMatch(/HTTPS scanning/);
  });

  it('sends the token only in the Authorization header', async () => {
    const fetchImpl = fakeFetch(healthyCloudflareRoutes());
    await check(fetchImpl);
    expect(fetchImpl.requests[0]?.headers.authorization).toBe(`Bearer ${FAKE_CLOUDFLARE_TOKEN}`);
    expect(fetchImpl.requests.some((request) => request.url.includes(FAKE_CLOUDFLARE_TOKEN))).toBe(false);
  });
});

describe('Cloudflare API calls', () => {
  const client = (routes: FakeRoute[]) => ({ fetch: fakeFetch(routes), baseUrl: CLOUDFLARE_API, token: new Secret(FAKE_CLOUDFLARE_TOKEN) });

  it('verifyCloudflareToken without an Account ID tries only the user endpoint', async () => {
    const cf = client(rejectedTokenRoutes());
    expect(await verifyCloudflareToken(cf, undefined)).toEqual({ outcome: 'rejected' });
    expect(cf.fetch.requests).toHaveLength(1);
  });

  it('treats a Cloudflare server error as unexpected, not as a bad token', async () => {
    await expect(verifyCloudflareToken(client([{ url: '/user/tokens/verify', status: 503, body: {} }]), ACCOUNT_ID)).rejects.toBeInstanceOf(CloudflareUnexpectedResponseError);
  });

  it('registerWorkersSubdomain sends the chosen name', async () => {
    const cf = client([{ method: 'PUT', url: '/workers/subdomain', status: 200, body: cloudflareBody({ subdomain: 'jane-doe' }) }]);
    expect(await registerWorkersSubdomain(cf, ACCOUNT_ID, 'jane-doe')).toBe('jane-doe');
    expect(cf.fetch.requests[0]).toMatchObject({ method: 'PUT', body: JSON.stringify({ subdomain: 'jane-doe' }) });
  });

  it('registerWorkersSubdomain explains a taken name', async () => {
    const cf = client([{ method: 'PUT', url: '/workers/subdomain', status: 409, body: cloudflareBody(null, [{ code: 10036, message: 'subdomain unavailable' }]) }]);
    await expect(registerWorkersSubdomain(cf, ACCOUNT_ID, 'taken')).rejects.toBeInstanceOf(SubdomainRejectedError);
  });
});
