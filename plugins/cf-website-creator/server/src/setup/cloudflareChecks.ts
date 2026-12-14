import {
  checkWorkersAccountAccess,
  readWorkersSubdomain,
  verifyCloudflareToken,
  type CloudflareClient,
  type TokenVerification,
} from './cloudflareApi.js';
import { logTechnicalDetail } from '../logging/technicalLog.js';
import { CloudflareUnexpectedResponseError, CloudflareUnreachableError } from './errors.js';
import { CONNECTION_FIXES } from './networkFailure.js';
import { checkGroup, failedCheck, passedCheck, skipChecks, type CheckGroup, type SetupCheckId, type SetupCheckItem } from './setupItems.js';
import { hasEnvValue, usableEnvSecret, usableEnvValue, type SetupEnv } from './setupEnv.js';

export interface CloudflareCheckContext {
  fetch: typeof fetch;
  baseUrl: string;
}

/** Token → account → workers.dev subdomain; a later check runs only when the earlier one passed. */
export async function runCloudflareChecks(env: SetupEnv, context: CloudflareCheckContext): Promise<CheckGroup> {
  const token = usableEnvSecret(env, 'CLOUDFLARE_API_TOKEN');
  const accountId = usableEnvValue(env, 'CLOUDFLARE_ACCOUNT_ID');
  if (token === undefined) {
    return checkGroup([tokenNotSet(env), accountIdItem(env, accountId)], skipChecks(['cloudflare.subdomain'], 'cloudflare.token'));
  }
  const client: CloudflareClient = { fetch: context.fetch, baseUrl: context.baseUrl, token };
  const tokenItem = await guardCloudflareCall('cloudflare.token', async () => tokenItemFor(await verifyCloudflareToken(client, accountId)));
  if (tokenItem.status !== 'ok') {
    return checkGroup([tokenItem], skipChecks(['cloudflare.account', 'cloudflare.subdomain'], 'cloudflare.token'));
  }
  if (accountId === undefined) {
    return checkGroup([tokenItem, accountIdItem(env, accountId)], skipChecks(['cloudflare.subdomain'], 'cloudflare.account'));
  }
  return checkGroup([tokenItem, ...await checkAccountAndSubdomain(client, accountId)]);
}

async function checkAccountAndSubdomain(client: CloudflareClient, accountId: string): Promise<SetupCheckItem[]> {
  const accountItem = await guardCloudflareCall('cloudflare.account', async () => accountItemFor(await checkWorkersAccountAccess(client, accountId)));
  if (accountItem.status !== 'ok') {
    return [accountItem];
  }
  const subdomainItem = await guardCloudflareCall('cloudflare.subdomain', async () => subdomainItemFor(await readWorkersSubdomain(client, accountId)));
  return [accountItem, subdomainItem];
}

/** Network trouble and odd answers become a broken item instead of failing the whole checklist. */
export async function guardCloudflareCall(id: SetupCheckId, check: () => Promise<SetupCheckItem>): Promise<SetupCheckItem> {
  try {
    return await check();
  } catch (error) {
    if (error instanceof CloudflareUnreachableError || error instanceof CloudflareUnexpectedResponseError) {
      logTechnicalDetail(error);
      const fix = CONNECTION_FIXES[error instanceof CloudflareUnreachableError ? error.problem : 'offline'];
      return failedCheck(id, 'broken', { explanation: error.ownerMessage, fix, humanMustAct: true });
    }
    throw error;
  }
}

function tokenNotSet(env: SetupEnv): SetupCheckItem {
  const wrong = hasEnvValue(env, 'CLOUDFLARE_API_TOKEN');
  return failedCheck('cloudflare.token', wrong ? 'broken' : 'missing', {
    explanation: wrong ? 'The Cloudflare access key in the settings file has spaces or line breaks in it, so it was probably not copied completely.' : 'The settings file has no Cloudflare access key yet. It lets this computer upload drafts of the website.',
    fix: 'Create a Cloudflare API token with only the "Workers Scripts: Edit" permission and paste it on the CLOUDFLARE_API_TOKEN line of the settings file (setup_wizard step open-env). Never paste it into the chat.',
    humanMustAct: true, guide: 'cloudflare-token', wizardStep: 'open-env',
  });
}

function tokenItemFor(verification: TokenVerification): SetupCheckItem {
  if (verification.outcome === 'valid') {
    return passedCheck('cloudflare.token', `The Cloudflare access key works (${verification.kind === 'account' ? 'account' : 'user'} token).`);
  }
  const explanation = verification.outcome === 'inactive'
    ? `Cloudflare says this access key is ${verification.tokenStatus} (for example, it expired or was turned off).`
    : "Cloudflare doesn't accept the access key in the settings file. It may have been deleted, mistyped, or only partly copied.";
  return failedCheck('cloudflare.token', 'broken', {
    explanation,
    fix: 'Create a new Cloudflare API token ("Workers Scripts: Edit" only) and replace the CLOUDFLARE_API_TOKEN line in the settings file (setup_wizard step open-env).',
    humanMustAct: true, guide: 'cloudflare-token', wizardStep: 'open-env',
  });
}

function accountIdItem(env: SetupEnv, accountId: string | undefined): SetupCheckItem {
  if (accountId !== undefined) {
    return passedCheck('cloudflare.account', 'The Cloudflare Account ID is filled in; it is checked once the access key works.');
  }
  return failedCheck('cloudflare.account', hasEnvValue(env, 'CLOUDFLARE_ACCOUNT_ID') ? 'broken' : 'missing', {
    explanation: 'The settings file needs the 32-character Cloudflare Account ID.',
    fix: 'Copy the Account ID from the Cloudflare dashboard (search for "Copy account ID") onto the CLOUDFLARE_ACCOUNT_ID line of the settings file (setup_wizard step open-env).',
    humanMustAct: true, guide: 'cloudflare-account', wizardStep: 'open-env',
  });
}

function accountItemFor(access: Awaited<ReturnType<typeof checkWorkersAccountAccess>>): SetupCheckItem {
  if (access === 'ok') {
    return passedCheck('cloudflare.account', 'The access key can manage websites in this Cloudflare account.');
  }
  const missingPermission = access === 'missing-workers-permission';
  return failedCheck('cloudflare.account', 'broken', {
    explanation: missingPermission
      ? 'The access key reaches the Cloudflare account but lacks the "Workers Scripts: Edit" permission.'
      : "The access key can't reach the Cloudflare account in the settings file: the Account ID may be wrong, or the key was made for another account.",
    fix: missingPermission
      ? 'Create a new token with "Workers Scripts: Edit" and replace the CLOUDFLARE_API_TOKEN line.'
      : 'Check the CLOUDFLARE_ACCOUNT_ID line against the dashboard, and that the token was created in that account.',
    humanMustAct: true, guide: missingPermission ? 'cloudflare-token' : 'cloudflare-account', wizardStep: 'open-env',
  });
}

function subdomainItemFor(subdomain: string | undefined): SetupCheckItem {
  if (subdomain !== undefined) {
    return passedCheck('cloudflare.subdomain', `Websites in this account appear at <name>.${subdomain}.workers.dev.`);
  }
  return failedCheck('cloudflare.subdomain', 'missing', {
    explanation: 'This Cloudflare account has no workers.dev address yet, so drafts have nowhere to appear.',
    fix: 'Ask the owner for a short name (lowercase letters, numbers, dashes), then run setup_wizard step register-subdomain with it.',
    humanMustAct: false, guide: 'cloudflare-account', wizardStep: 'register-subdomain',
  });
}
