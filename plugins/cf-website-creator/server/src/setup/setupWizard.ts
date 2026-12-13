import type { ServerDependencies } from '../serverDependencies.js';
import { runSetupChecks, type SetupReport } from './checkSetup.js';
import { assertNoSecretInInput } from './secretGuard.js';
import type { WizardStep } from './setupItems.js';
import { createEnvStep, openEnvStep, type WizardStepResult } from './wizardEnvSteps.js';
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

async function performWizardStep(request: WizardRequest, dependencies: ServerDependencies): Promise<WizardStepResult> {
  switch (request.step) {
    case 'create-env':
      return createEnvStep(request, dependencies);
    case 'open-env':
      return openEnvStep(request, dependencies);
    case 'git-identity':
      return gitIdentityStep(request, dependencies);
    case 'register-subdomain':
      return registerSubdomainStep(request, dependencies);
    case 'next':
    case 'detect-tools':
    case 'verify-cloudflare':
    case 'verify-github':
      return Promise.resolve({ changed: false });
  }
}
