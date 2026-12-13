import { existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { WRANGLER_CONFIG_FILE_NAMES, readWranglerSettings } from '../site/wranglerConfig.js';
import { checkGroup, failedCheck, passedCheck, type CheckGroup, type SetupCheckItem } from './setupItems.js';

export const LOCKFILE_NAME = 'package-lock.json';
/** npm writes this into node_modules after every install: proof the packages were installed by npm. */
const INSTALLED_MARKER = path.join('node_modules', '.package-lock.json');

/** The checks M2 deferred to the starter template (M3): installed packages and draft links. */
export async function runSiteFileChecks(siteFolder: string): Promise<CheckGroup> {
  const dependencies = checkSiteDependencies(siteFolder);
  const previewUrls = await checkPreviewUrls(siteFolder);
  return checkGroup(dependencies === undefined ? [previewUrls] : [dependencies, previewUrls]);
}

/** Undefined when the site has no package.json (a plain HTML site needs no packages). */
export function checkSiteDependencies(siteFolder: string): SetupCheckItem | undefined {
  if (!existsSync(path.join(siteFolder, 'package.json'))) {
    return undefined;
  }
  const lockfile = path.join(siteFolder, LOCKFILE_NAME);
  const marker = path.join(siteFolder, INSTALLED_MARKER);
  if (!existsSync(lockfile)) {
    return dependenciesFailure('broken', "The list of exact package versions (package-lock.json) is missing, so the website can't be built the same way every time.");
  }
  if (!existsSync(marker)) {
    return dependenciesFailure('missing', "The tools that build the website aren't installed in its folder yet.");
  }
  if (statSync(lockfile).mtimeMs > statSync(marker).mtimeMs) {
    return dependenciesFailure('broken', 'The package list changed since the tools were installed, so they need updating.');
  }
  return passedCheck('site.dependencies', 'The tools that build the website are installed.');
}

function dependenciesFailure(status: 'missing' | 'broken', explanation: string): SetupCheckItem {
  return failedCheck('site.dependencies', status, {
    explanation,
    fix: 'Run setup_wizard step install-dependencies: it runs npm ci in the website folder (about a minute, needs the internet).',
    humanMustAct: false, wizardStep: 'install-dependencies',
  });
}

/** Draft links need "preview_urls": true in wrangler.jsonc (02, 10). */
export async function checkPreviewUrls(siteFolder: string): Promise<SetupCheckItem> {
  const configName = findWranglerConfigName(siteFolder);
  if (configName === undefined) {
    return previewUrlsFailure('missing', "The website's Cloudflare settings file (wrangler.jsonc) is missing.");
  }
  const settings = await readSettingsOrUndefined(path.join(siteFolder, configName));
  if (settings === undefined) {
    return failedCheck('site.preview-urls', 'broken', {
      explanation: `The website's Cloudflare settings file (${configName}) is damaged.`,
      fix: `Restore ${configName} from the site's history, or correct the file so it is valid JSON with comments.`,
      humanMustAct: false,
    });
  }
  if (settings.preview_urls !== true) {
    return previewUrlsFailure('broken', `Draft links are turned off in ${configName}, so a draft would have no link to look at.`);
  }
  return passedCheck('site.preview-urls', `Every uploaded draft gets its own link (${configName}).`);
}

function previewUrlsFailure(status: 'missing' | 'broken', explanation: string): SetupCheckItem {
  return failedCheck('site.preview-urls', status, {
    explanation,
    fix: 'Run setup_wizard step enable-preview-urls: it turns on draft links in the Cloudflare settings file.',
    humanMustAct: false, wizardStep: 'enable-preview-urls',
  });
}

export function findWranglerConfigName(siteFolder: string): string | undefined {
  return WRANGLER_CONFIG_FILE_NAMES.find((name) => existsSync(path.join(siteFolder, name)));
}

async function readSettingsOrUndefined(configPath: string): Promise<ReturnType<typeof readWranglerSettings> | undefined> {
  try {
    return readWranglerSettings(await readFile(configPath, 'utf8'));
  } catch (error) {
    if (error instanceof SyntaxError) {
      return undefined;
    }
    throw error;
  }
}
