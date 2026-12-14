import type { ServerDependencies } from '../serverDependencies.js';
import { runSetupChecks, type SetupReport } from './checkSetup.js';
import { assertNoSecretInInput } from './secretGuard.js';
import type { WizardStep } from './setupItems.js';
import { createEnvStep, openEnvStep, type WizardStepResult } from './wizardEnvSteps.js';
import { createWorkerStep } from './wizardDeploySteps.js';
import { enablePreviewUrlsStep, installDependenciesStep } from './wizardSiteFileSteps.js';
import { gitIdentityStep, registerSubdomainStep, type GitIdentityRequest, type SubdomainRequest } from './wizardSiteSteps.js';

export interface WizardRequest extends GitIdentityRequest, SubdomainRequest {
  step: WizardStep;
}

export interface WizardOutcome extends WizardStepResult {
  step: WizardStep;
  /** Every check, re-run after the step. */
  report: SetupReport;
}

/** Guided setup (09 §3): does one step, then re-runs every check so the next step is always current. */
export async function runSetupWizard(request: WizardRequest, dependencies: ServerDependencies): Promise<WizardOutcome> {
  const { folder, siteId, gitName, gitEmail, subdomain } = request;
  assertNoSecretInInput({ folder, siteId, gitName, gitEmail, subdomain });
  const result = await performWizardStep(request, dependencies);
  const report = await runSetupChecks({ folder, siteId }, dependencies);
  return { step: request.step, ...result, report };
}

type StepHandler = (request: WizardRequest, dependencies: ServerDependencies) => Promise<WizardStepResult>;

const reportOnly: StepHandler = () => Promise.resolve({ changed: false });

/** next and the verify/detect steps only re-check; the others change something first. */
const STEP_HANDLERS: Record<WizardStep, StepHandler> = {
  'next': reportOnly,
  'detect-tools': reportOnly,
  'create-env': createEnvStep,
  'open-env': openEnvStep,
  'git-identity': gitIdentityStep,
  'install-dependencies': installDependenciesStep,
  'enable-preview-urls': enablePreviewUrlsStep,
  'verify-cloudflare': reportOnly,
  'register-subdomain': registerSubdomainStep,
  'create-worker': createWorkerStep,
  'verify-workers-builds': reportOnly,
  'verify-github': reportOnly,
};

function performWizardStep(request: WizardRequest, dependencies: ServerDependencies): Promise<WizardStepResult> {
  return STEP_HANDLERS[request.step](request, dependencies);
}
