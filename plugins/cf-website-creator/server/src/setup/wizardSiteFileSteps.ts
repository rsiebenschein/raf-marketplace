import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { ServerDependencies } from '../serverDependencies.js';
import { WranglerConfigUnreadableError } from '../site/errors.js';
import { starterTemplatePath } from '../site/templateLocation.js';
import { setWranglerValue } from '../site/wranglerConfig.js';
import { runProgram } from '../system/runProgram.js';
import { NpmInstallFailedError, NpmInstallTimedOutError, WizardStepNotReadyError } from './errors.js';
import { findWranglerConfigName, LOCKFILE_NAME } from './siteFileChecks.js';
import { requireSetupSite, type SetupSite, type SetupTargetRequest } from './setupTarget.js';
import type { WizardStepResult } from './wizardEnvSteps.js';

const NPM_TIMEOUT_MS = 10 * 60 * 1000;
const OUTPUT_TAIL_LENGTH = 2000;

/** Installs the site's packages exactly as locked (npm ci); without a lockfile, npm install writes one. */
export async function installDependenciesStep(request: SetupTargetRequest, dependencies: ServerDependencies): Promise<WizardStepResult> {
  const site = await requireManagedSite(request, dependencies);
  if (!existsSync(path.join(site.folder, 'package.json'))) {
    throw new WizardStepNotReadyError('This website needs no building tools, so there is nothing to install.', 'no package.json in the site folder');
  }
  const command = existsSync(path.join(site.folder, LOCKFILE_NAME)) ? 'ci' : 'install';
  const { executable, prefixArgs } = dependencies.npm;
  const args = [...prefixArgs, command, '--no-audit', '--no-fund', '--loglevel=error'];
  const result = await runProgram(executable, args, { cwd: site.folder, timeoutMs: NPM_TIMEOUT_MS });
  if (result === 'timed-out') {
    throw new NpmInstallTimedOutError(site.folder, NPM_TIMEOUT_MS);
  }
  if (result.exitCode !== 0) {
    throw new NpmInstallFailedError(site.folder, result.exitCode, `${result.stdout}\n${result.stderr}`.trim().slice(-OUTPUT_TAIL_LENGTH));
  }
  return { changed: true, done: "Installed the tools that build the website. They live in the website folder's node_modules and are never uploaded or saved in the history." };
}

/** Turns on "preview_urls" in wrangler.jsonc, keeping its comments; writes the starter's file when there is none. */
export async function enablePreviewUrlsStep(request: SetupTargetRequest, dependencies: ServerDependencies): Promise<WizardStepResult> {
  const site = await requireManagedSite(request, dependencies);
  const configName = findWranglerConfigName(site.folder);
  if (configName === undefined) {
    const starterConfig = await readFile(path.join(starterTemplatePath(dependencies.pluginRoot), 'wrangler.jsonc'), 'utf8');
    await writeFile(path.join(site.folder, 'wrangler.jsonc'), setWranglerValue(starterConfig, 'name', site.siteId), 'utf8');
    return { changed: true, done: `Created the website's Cloudflare settings file (wrangler.jsonc) for the Worker "${site.siteId}", with draft links turned on.` };
  }
  const configPath = path.join(site.folder, configName);
  await writeFile(configPath, turnOnPreviewUrls(await readFile(configPath, 'utf8'), configPath), 'utf8');
  return { changed: true, done: `Turned on draft links in ${configName}: every uploaded draft now gets its own link.` };
}

function turnOnPreviewUrls(text: string, configPath: string): string {
  try {
    return setWranglerValue(text, 'preview_urls', true);
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new WranglerConfigUnreadableError(configPath, error);
    }
    throw error;
  }
}

async function requireManagedSite(request: SetupTargetRequest, dependencies: ServerDependencies): Promise<SetupSite> {
  const site = await requireSetupSite(request, dependencies.locations);
  if (!site.folderIsManagedSite) {
    throw new WizardStepNotReadyError("I can't find this website's folder, so I can't change anything in it yet.", `site folder ${site.folder} is missing or has no manifest`);
  }
  return site;
}
