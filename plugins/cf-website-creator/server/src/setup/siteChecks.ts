import { isSamePath } from '../config/folderPaths.js';
import type { EnvValidationReport } from '../config/siteConfig.js';
import type { SiteConfigStatus } from '../config/siteConfigStatus.js';
import { hasGitRepository } from '../history/gitRepository.js';
import { readRepoGitIdentity } from './gitIdentity.js';
import { failedCheck, passedCheck, type SetupCheckItem } from './setupItems.js';
import { usableEnvValue, type SetupEnv } from './setupEnv.js';

/** The .env item, from M1's checkSiteConfig status. Names keys and line numbers, never values. */
export function checkEnvFile(status: SiteConfigStatus): SetupCheckItem {
  switch (status.status) {
    case 'ready':
      return passedCheck('env', `The settings file is complete (${status.envFile}).`);
    case 'missing':
      return failedCheck('env', 'missing', {
        explanation: `This website has no settings file yet (it belongs at ${status.envFile}).`,
        fix: 'Run setup_wizard step create-env: it creates the file with the secret lines left blank and opens it for the owner to fill in.',
        humanMustAct: true, guide: 'env-file', wizardStep: 'create-env',
      });
    case 'needs-attention':
      return envNeedsAttention(status);
    case 'unreadable':
      return envBroken(`The settings file couldn't be opened (${status.envFile}); it may be open or locked in another program.`);
    case 'syntax-error':
      return envBroken(`Some lines in the settings file aren't in the form NAME=value (line ${status.lineNumbers.join(', ')}).`);
  }
}

function envNeedsAttention(status: EnvValidationReport): SetupCheckItem {
  const empty = status.missingKeys.length > 0 ? `Still empty: ${status.missingKeys.join(', ')}.` : '';
  const wrong = status.invalidKeys.map(({ key, reason }) => `${key} ${reason}.`).join(' ');
  return envBroken(`The settings file needs a few values. ${empty} ${wrong}`.replace(/\s+/g, ' ').trim());
}

function envBroken(explanation: string): SetupCheckItem {
  return failedCheck('env', 'broken', {
    explanation,
    fix: 'Run setup_wizard step open-env to open the settings file; the owner fills in or corrects those lines and saves. The guide explains each value.',
    humanMustAct: true, guide: 'env-file', wizardStep: 'open-env',
  });
}

/** The .env's SITE_SOURCE_DIR must be the folder the site really lives in (left open in M1). */
export function checkEnvSiteFolder(env: SetupEnv, siteFolder: string): SetupCheckItem | undefined {
  const configured = usableEnvValue(env, 'SITE_SOURCE_DIR');
  if (configured === undefined) {
    return undefined;
  }
  if (isSamePath(configured, siteFolder)) {
    return passedCheck('env.site-folder', 'The settings file points to this website folder.');
  }
  return failedCheck('env.site-folder', 'broken', {
    explanation: `The settings file says the website is in ${configured}, but it is in ${siteFolder}. The folder was probably moved or renamed.`,
    fix: `Run setup_wizard step open-env and change the SITE_SOURCE_DIR line to ${siteFolder}, then save.`,
    humanMustAct: true, guide: 'env-file', wizardStep: 'open-env',
  });
}

export function checkSiteGitRepository(siteFolder: string): SetupCheckItem {
  if (hasGitRepository(siteFolder)) {
    return passedCheck('site.git', 'The website keeps a history of every change.');
  }
  return failedCheck('site.git', 'missing', {
    explanation: "The website folder doesn't keep a history of changes yet.",
    fix: 'Call init_site_git with the website folder.',
    humanMustAct: false,
  });
}

export async function checkGitIdentity(siteFolder: string, gitExecutable: string): Promise<SetupCheckItem> {
  const identity = await readRepoGitIdentity(siteFolder, gitExecutable);
  if (identity.name !== undefined && identity.email !== undefined) {
    return passedCheck('git.identity', `Changes are saved under the name ${identity.name}.`);
  }
  return failedCheck('git.identity', 'missing', {
    explanation: "This website's history has no name and email of its own yet, so changes would be saved under this computer's git settings, which may belong to someone else.",
    fix: "Run setup_wizard step git-identity. It uses the site's name with a private placeholder address, or a name and email the owner chooses (both are visible to anyone who can see the GitHub repository).",
    humanMustAct: false, guide: 'git-identity', wizardStep: 'git-identity',
  });
}
