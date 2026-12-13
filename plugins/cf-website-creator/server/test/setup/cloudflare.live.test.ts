import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { readEnvFile } from '../../src/config/envFile.js';
import { Secret } from '../../src/config/secret.js';
import { checkWorkersAccountAccess, readWorkersSubdomain, verifyCloudflareToken, type CloudflareClient } from '../../src/setup/cloudflareApi.js';
import { DEFAULT_SERVICE_ENDPOINTS } from '../../src/serverDependencies.js';

/**
 * Opt-in (RUN_CF_TESTS=1): real calls to the developer's test account (doc 10).
 * Reads ~/.cf-website-creator/sites/cf-smoke.env; its values are never printed or asserted on.
 */
const SMOKE_ENV = path.join(os.homedir(), '.cf-website-creator', 'sites', 'cf-smoke.env');
const EXPECTED_SUBDOMAIN = 'raf-test';

describe.skipIf(process.env.RUN_CF_TESTS !== '1')('Cloudflare test account (live)', () => {
  async function liveClient(): Promise<{ client: CloudflareClient; accountId: string }> {
    const values = await readEnvFile(SMOKE_ENV);
    const token = new Secret(values.get('CLOUDFLARE_API_TOKEN') ?? '');
    const accountId = values.get('CLOUDFLARE_ACCOUNT_ID') ?? '';
    return { client: { fetch: globalThis.fetch, baseUrl: DEFAULT_SERVICE_ENDPOINTS.cloudflareApi, token }, accountId };
  }

  it('verifies the token, the account and the workers.dev subdomain', async () => {
    const { client, accountId } = await liveClient();
    expect(await verifyCloudflareToken(client, accountId)).toMatchObject({ outcome: 'valid' });
    expect(await checkWorkersAccountAccess(client, accountId)).toBe('ok');
    expect(await readWorkersSubdomain(client, accountId)).toBe(EXPECTED_SUBDOMAIN);
  });

  it('rejects a well-formed but wrong token on both verify endpoints', async () => {
    const { client, accountId } = await liveClient();
    const wrong = { ...client, token: new Secret('A'.repeat(40)) };
    expect(await verifyCloudflareToken(wrong, accountId)).toEqual({ outcome: 'rejected' });
  });
});
