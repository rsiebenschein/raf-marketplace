import { existsSync } from 'node:fs';
import path from 'node:path';
import { siteEnvFilePath } from '../config/locations.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { editorCommandFor, editorNameFor } from './editor.js';
import { createSiteEnvFile, ENV_TEMPLATE_FILE_NAME } from './envFileCreation.js';
import { requireSetupSite, type SetupSite, type SetupTargetRequest } from './setupTarget.js';

export interface WizardStepResult {
  changed: boolean;
  /** What the step did, in plain language; absent for check-only steps. */
  done?: string;
}

const SAVE_SHORTCUT: Partial<Record<NodeJS.Platform, string>> = { darwin: 'Command+S', win32: 'Ctrl+S' };

/** Creates the .env from .env.example (secrets blank) and opens it in the OS editor for the owner. */
export async function createEnvStep(request: SetupTargetRequest, dependencies: ServerDependencies): Promise<WizardStepResult> {
  const site = await requireSetupSite(request, dependencies.locations);
  const envPath = siteEnvFilePath(dependencies.locations, site.siteId);
  const templatePath = path.join(dependencies.pluginRoot, ENV_TEMPLATE_FILE_NAME);
  const created = await createSiteEnvFile({ envPath, templatePath, prefill: envPrefillFor(site) });
  await dependencies.launchProcess(editorCommandFor(dependencies.platform, envPath));
  const opened = openedMessage(dependencies.platform);
  const done = created
    ? `Created the website's settings file, with the name, folder and Worker name filled in and the access keys left blank. ${opened}`
    : `The settings file already existed, so I left it as it was. ${opened}`;
  return { changed: created, done };
}

/** Opens the existing .env (creating it first if it doesn't exist yet). */
export async function openEnvStep(request: SetupTargetRequest, dependencies: ServerDependencies): Promise<WizardStepResult> {
  const site = await requireSetupSite(request, dependencies.locations);
  const envPath = siteEnvFilePath(dependencies.locations, site.siteId);
  if (!existsSync(envPath)) {
    return createEnvStep(request, dependencies);
  }
  await dependencies.launchProcess(editorCommandFor(dependencies.platform, envPath));
  return { changed: false, done: openedMessage(dependencies.platform) };
}

function openedMessage(platform: NodeJS.Platform): string {
  const save = SAVE_SHORTCUT[platform] ?? 'the Save command';
  return `It is open in ${editorNameFor(platform)}: paste each value after the = on its line, save with ${save}, and tell me when it's done. Access keys go only into that file, never into the chat.`;
}

/** Only non-secret values the site already knows. SITE_SOURCE_DIR only when the folder is really there. */
export function envPrefillFor(site: SetupSite): Record<string, string> {
  const prefill: Record<string, string> = { SITE_DISPLAY_NAME: site.displayName, CLOUDFLARE_WORKER_NAME: site.siteId };
  if (site.folderIsManagedSite) {
    prefill.SITE_SOURCE_DIR = site.folder;
  }
  if (site.deployMode !== undefined) {
    prefill.DEPLOY_MODE = site.deployMode;
  }
  return prefill;
}
