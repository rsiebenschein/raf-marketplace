import { readCloudflareTarget } from '../deploy/deploySettings.js';
import { createPlaceholderWorker } from '../deploy/versionUpload.js';
import { readWorkerTag } from '../deploy/workersApi.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { WizardStepNotReadyError } from './errors.js';
import { requireSetupSite, type SetupTargetRequest } from './setupTarget.js';
import type { WizardStepResult } from './wizardEnvSteps.js';

/**
 * Git mode (D65): Workers Builds connects to an existing Worker, so the wizard creates it first with the
 * same "being prepared" page as a direct-mode first upload (D58). The site itself goes live only by publishing.
 */
export async function createWorkerStep(request: SetupTargetRequest, dependencies: ServerDependencies): Promise<WizardStepResult> {
  const site = await requireSetupSite(request, dependencies.locations);
  if (!site.folderIsManagedSite) {
    throw new WizardStepNotReadyError("This folder isn't a website made with this plugin yet, so there's no Worker to create.", 'create-worker on an unmanaged folder');
  }
  const { locations, fetch, endpoints, nodeExecutable } = dependencies;
  const target = await readCloudflareTarget(site.siteId, { locations, fetch, cloudflareApi: endpoints.cloudflareApi });
  if (await readWorkerTag(target) !== undefined) {
    return { changed: false, done: `The Worker ${target.workerName} already exists on Cloudflare. Next: connect it to GitHub (guide workers-builds).` };
  }
  await createPlaceholderWorker(site.folder, site.displayName, target, nodeExecutable);
  return {
    changed: true,
    done: `Created the Worker ${target.workerName} on Cloudflare. Its live address shows a short "being prepared" page until the first publish. Next: connect it to the GitHub repository (guide workers-builds).`,
  };
}
