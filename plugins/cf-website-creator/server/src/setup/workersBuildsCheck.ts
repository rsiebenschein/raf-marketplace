import type { DeployMode } from '../config/envKeyRules.js';
import { readBuildConnection, type BuildConnection } from '../deploy/buildsApi.js';
import type { CloudflareTarget } from '../deploy/deploySettings.js';
import { BuildsAccessDeniedError, CloudflareAccessDeniedError } from '../deploy/errors.js';
import { readWorkerTag } from '../deploy/workersApi.js';
import { logTechnicalDetail } from '../logging/technicalLog.js';
import { CloudflareUnexpectedResponseError, CloudflareUnreachableError } from './errors.js';
import { CONNECTION_FIXES } from './networkFailure.js';
import { checkGroup, failedCheck, passedCheck, type CheckGroup, type SetupCheckItem } from './setupItems.js';
import { deployModeOf, usableEnvSecret, usableEnvValue, type SetupEnv } from './setupEnv.js';

export interface BuildsCheckContext {
  fetch: typeof fetch;
  baseUrl: string;
}

/** What the settings file expects Workers Builds to do. */
interface ExpectedBuilds {
  workerName: string;
  repo: string | undefined;
  productionBranch: string;
  draftBranch: string;
}

/**
 * Git mode (D65): the Worker exists and Workers Builds builds it from the right repository, branch and
 * previews. Direct mode: the Worker must NOT be connected, or every push would go live without a draft (G3).
 */
export async function runWorkersBuildsCheck(env: SetupEnv, context: BuildsCheckContext): Promise<CheckGroup> {
  const target = cloudflareTargetOf(env, context);
  if (target === undefined) {
    return checkGroup([]);
  }
  const mode = deployModeOf(env);
  const item = await guardBuildsCall(mode, () => buildsItemFor(mode, target, expectedBuildsOf(env, target.workerName)));
  return checkGroup(item === undefined ? [] : [item]);
}

async function buildsItemFor(mode: DeployMode, target: CloudflareTarget, expected: ExpectedBuilds): Promise<SetupCheckItem | undefined> {
  const workerTag = await readWorkerTag(target);
  if (workerTag === undefined) {
    return mode === 'git' ? workerMissingItem(expected.workerName) : undefined;
  }
  const connection = await readBuildConnection(target, workerTag);
  if (mode === 'direct') {
    return connection === undefined ? undefined : connectedInDirectModeItem(connection);
  }
  return connection === undefined ? notConnectedItem(expected) : connectionItem(connection, expected);
}

/** Direct-mode tokens usually can't read builds: then there's nothing to warn about. Git mode reports it. */
async function guardBuildsCall(mode: DeployMode, check: () => Promise<SetupCheckItem | undefined>): Promise<SetupCheckItem | undefined> {
  try {
    return await check();
  } catch (error) {
    if (error instanceof BuildsAccessDeniedError || error instanceof CloudflareUnreachableError || error instanceof CloudflareUnexpectedResponseError) {
      logTechnicalDetail(error);
      return mode === 'git' ? buildsUnreadableItem(error) : undefined;
    }
    if (error instanceof CloudflareAccessDeniedError) {
      return undefined;
    }
    throw error;
  }
}

function buildsUnreadableItem(error: BuildsAccessDeniedError | CloudflareUnreachableError | CloudflareUnexpectedResponseError): SetupCheckItem {
  if (error instanceof BuildsAccessDeniedError) {
    return failedCheck('cloudflare.builds', 'broken', {
      explanation: error.ownerMessage,
      fix: 'Make a user API token with Workers Scripts: Edit and Workers Builds Configuration: Read (guide cloudflare-token, git mode), put it on the CLOUDFLARE_API_TOKEN line of the settings file (setup_wizard step open-env), then run check_setup again.',
      humanMustAct: true, guide: 'cloudflare-token', wizardStep: 'open-env',
    });
  }
  const fix = CONNECTION_FIXES[error instanceof CloudflareUnreachableError ? error.problem : 'offline'];
  return failedCheck('cloudflare.builds', 'broken', { explanation: error.ownerMessage, fix, humanMustAct: true });
}

function workerMissingItem(workerName: string): SetupCheckItem {
  return failedCheck('cloudflare.builds', 'missing', {
    explanation: `The website's Worker (${workerName}) doesn't exist on Cloudflare yet, so there's nothing to connect to GitHub.`,
    fix: 'Run setup_wizard step create-worker: it puts a short "being prepared" page online so the Worker exists. Then connect it to GitHub (guide workers-builds).',
    humanMustAct: false, guide: 'workers-builds', wizardStep: 'create-worker',
  });
}

function notConnectedItem(expected: ExpectedBuilds): SetupCheckItem {
  return failedCheck('cloudflare.builds', 'missing', {
    explanation: `Cloudflare doesn't build the website from GitHub yet: the Worker ${expected.workerName} isn't connected to the repository ${expected.repo ?? '(GITHUB_REPO)'}.`,
    fix: 'Connect the Worker to the repository in the Cloudflare dashboard (guide workers-builds), then run setup_wizard step verify-workers-builds.',
    humanMustAct: true, guide: 'workers-builds', wizardStep: 'verify-workers-builds',
  });
}

function connectionItem(connection: BuildConnection, expected: ExpectedBuilds): SetupCheckItem {
  const problem = connectionProblem(connection, expected);
  if (problem !== undefined) {
    return failedCheck('cloudflare.builds', 'broken', {
      explanation: problem,
      fix: 'Change it in the Worker\'s build settings in the Cloudflare dashboard (guide workers-builds), or correct the settings file (setup_wizard step open-env); then run setup_wizard step verify-workers-builds.',
      humanMustAct: true, guide: 'workers-builds', wizardStep: 'verify-workers-builds',
    });
  }
  return passedCheck('cloudflare.builds', `Cloudflare builds the website from ${connection.repo ?? 'GitHub'}: the ${expected.productionBranch} branch goes live, the ${expected.draftBranch} branch makes drafts.`);
}

function connectionProblem(connection: BuildConnection, expected: ExpectedBuilds): string | undefined {
  if (expected.repo !== undefined && connection.repo?.toLowerCase() !== expected.repo.toLowerCase()) {
    return `The Worker is connected to the repository ${connection.repo ?? '(unknown)'}, but the settings file names ${expected.repo}.`;
  }
  if (connection.productionBranch !== undefined && connection.productionBranch !== expected.productionBranch) {
    return `Cloudflare puts the branch ${connection.productionBranch} live, but the settings file says ${expected.productionBranch} (GITHUB_PRODUCTION_BRANCH).`;
  }
  if (!connection.previewsEnabled) {
    return `Cloudflare's preview builds are switched off for this Worker, so pushing the ${expected.draftBranch} branch makes no draft.`;
  }
  return undefined;
}

function connectedInDirectModeItem(connection: BuildConnection): SetupCheckItem {
  return failedCheck('cloudflare.builds', 'broken', {
    explanation: `The Worker is connected to GitHub (${connection.repo ?? 'a repository'}) in Workers Builds while this website uploads drafts from this computer (DEPLOY_MODE=direct). Every change saved to GitHub would then go live at once, without a draft.`,
    fix: 'Disconnect the repository from the Worker in the Cloudflare dashboard (guide workers-builds, "Disconnect"), or switch the website to git mode (DEPLOY_MODE=git in the settings file).',
    humanMustAct: true, guide: 'workers-builds',
  });
}

function cloudflareTargetOf(env: SetupEnv, context: BuildsCheckContext): CloudflareTarget | undefined {
  const token = usableEnvSecret(env, 'CLOUDFLARE_API_TOKEN');
  const accountId = usableEnvValue(env, 'CLOUDFLARE_ACCOUNT_ID');
  const workerName = usableEnvValue(env, 'CLOUDFLARE_WORKER_NAME');
  if (token === undefined || accountId === undefined || workerName === undefined) {
    return undefined;
  }
  return { client: { fetch: context.fetch, baseUrl: context.baseUrl, token }, accountId, workerName };
}

function expectedBuildsOf(env: SetupEnv, workerName: string): ExpectedBuilds {
  return {
    workerName,
    repo: usableEnvValue(env, 'GITHUB_REPO'),
    productionBranch: usableEnvValue(env, 'GITHUB_PRODUCTION_BRANCH') ?? 'main',
    draftBranch: usableEnvValue(env, 'GITHUB_DRAFT_BRANCH') ?? 'draft',
  };
}
