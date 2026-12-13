import { parseEnvText } from '../../src/config/envFile.js';
import { validateSiteEnv } from '../../src/config/siteConfig.js';
import type { SetupEnv } from '../../src/setup/setupEnv.js';
import { cloudflareBody, type FakeRoute } from './fakeFetch.js';
import { fakeEnvText } from './fakeEnv.js';

export const ACCOUNT_ID = '0123456789abcdef0123456789abcdef';
export const CLOUDFLARE_API = 'https://api.cloudflare.com/client/v4';

/** A SetupEnv straight from fake .env text, as loadSetupEnv would build it. */
export function setupEnvFrom(overrides: Record<string, string | undefined> = {}): SetupEnv {
  const values = parseEnvText(fakeEnvText(overrides)).values;
  const report = validateSiteEnv(values);
  const status = report.missingKeys.length === 0 && report.invalidKeys.length === 0 ? 'ready' : 'needs-attention';
  return { status: { status, envFile: '/fake/jane-doe.env', ...report }, values };
}

const ACTIVE_USER_TOKEN: FakeRoute = { url: '/user/tokens/verify', status: 200, body: cloudflareBody({ id: 'x', status: 'active' }) };
const INVALID_TOKEN = cloudflareBody(null, [{ code: 1000, message: 'Invalid API Token' }]);
const AUTH_ERROR = cloudflareBody(null, [{ code: 10000, message: 'Authentication error' }]);

/** Cloudflare as the test account answered (2026-12-13): a user token with Workers Scripts Edit. */
export function healthyCloudflareRoutes(subdomain: string | null = 'raf-test'): FakeRoute[] {
  return [
    ACTIVE_USER_TOKEN,
    { url: `/accounts/${ACCOUNT_ID}/workers/scripts`, status: 200, body: cloudflareBody([]) },
    subdomain === null
      ? { url: `/accounts/${ACCOUNT_ID}/workers/subdomain`, status: 404, body: cloudflareBody(null, [{ code: 10007, message: 'not found' }]) }
      : { url: `/accounts/${ACCOUNT_ID}/workers/subdomain`, status: 200, body: cloudflareBody({ subdomain }) },
  ];
}

export function accountTokenRoutes(): FakeRoute[] {
  return [
    { url: '/user/tokens/verify', status: 401, body: INVALID_TOKEN },
    { url: `/accounts/${ACCOUNT_ID}/tokens/verify`, status: 200, body: cloudflareBody({ id: 'x', status: 'active' }) },
    ...healthyCloudflareRoutes().slice(1),
  ];
}

export function rejectedTokenRoutes(): FakeRoute[] {
  return [
    { url: '/user/tokens/verify', status: 401, body: INVALID_TOKEN },
    { url: `/accounts/${ACCOUNT_ID}/tokens/verify`, status: 401, body: INVALID_TOKEN },
  ];
}

export function wrongAccountRoutes(accountReachable: boolean): FakeRoute[] {
  return [
    ACTIVE_USER_TOKEN,
    { url: `/accounts/${ACCOUNT_ID}/workers/scripts`, status: 403, body: AUTH_ERROR },
    accountReachable
      ? { url: new RegExp(`/accounts/${ACCOUNT_ID}$`), status: 200, body: cloudflareBody({ id: ACCOUNT_ID }) }
      : { url: new RegExp(`/accounts/${ACCOUNT_ID}$`), status: 403, body: AUTH_ERROR },
  ];
}

/** GitHub API + the push probe for one repository. */
export function githubRoutes(repo: string, options: { apiStatus?: number; pushStatus?: number; isPrivate?: boolean } = {}): FakeRoute[] {
  return [
    { url: `https://api.github.com/repos/${repo}`, status: options.apiStatus ?? 200, body: { full_name: repo, private: options.isPrivate ?? true } },
    { url: `/${repo}.git/info/refs?service=git-receive-pack`, status: options.pushStatus ?? 200 },
  ];
}
