import path from 'node:path';
import { siteEnvFilePath } from '../config/locations.js';
import { registerSite } from '../config/siteRegistry.js';
import { writeSiteSummary } from '../config/siteSummary.js';
import { initSiteRepository } from '../history/gitRepository.js';
import { snapshotAllChanges, type Snapshot } from '../history/snapshot.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { runSetupChecks, type SetupReport } from '../setup/checkSetup.js';
import { createSiteEnvFile, ENV_TEMPLATE_FILE_NAME } from '../setup/envFileCreation.js';
import { setRepoGitIdentity } from '../setup/gitIdentity.js';
import { assertNoSecretInInput } from '../setup/secretGuard.js';
import { envPrefillFor } from '../setup/wizardEnvSteps.js';
import { starterTemplatePath } from '../site/templateLocation.js';
import { readThemeLibrary } from '../site/themeLibrary.js';
import { freeTextFieldsOf, type CreateSiteRequest } from './createSiteRequest.js';
import { writeSiteOrUndo } from './unfinishedSite.js';
import { chooseFirstCommitIdentity, type GitIdentityChoice } from './gitIdentityChoice.js';
import { assertSiteIdFree, designSite, type SiteDesign } from './siteDesign.js';
import { prepareSiteFolder, type PreparedSiteFolder } from './siteFolder.js';
import { FILES_ONLY_CREATE_SITE_WRITES, nameTemplateCopy, renderGeneratedFiles, writeGeneratedFiles } from './siteFiles.js';
import { assertNoExistingFiles, copyTemplateFiles, listTemplateFiles } from './templateCopy.js';

export const FIRST_SNAPSHOT_MESSAGE = 'Created the website';

export interface CreatedSite {
  folder: string;
  manifest: SiteDesign['manifest'];
  pages: { path: string; title: string; inMenu: boolean }[];
  themes: string[];
  envFile: { path: string; created: boolean };
  snapshot: Snapshot;
  gitIdentitySource: GitIdentityChoice['source'];
  setup: SetupReport;
}

/** create_site (09 §4): checks everything first, writes the site (undone on failure), then registers and checks setup. */
export async function createSite(request: CreateSiteRequest, dependencies: ServerDependencies): Promise<CreatedSite> {
  assertNoSecretInInput(freeTextFieldsOf(request));
  const today = dependencies.now().toISOString().slice(0, 10);
  const design = designSite(request, await readThemeLibrary(dependencies.pluginRoot), today);
  const identity = await chooseFirstCommitIdentity(request, dependencies.homeDir, dependencies.gitExecutable);
  await assertSiteIdFree(dependencies.locations, design.manifest.siteId, path.resolve(request.folder));
  const prepared = await prepareSiteFolder(request.folder, dependencies.homeDir, request.adopt === true);
  const snapshot = await writeSiteOrUndo(prepared, () => buildSiteFiles(request, design, prepared, identity, dependencies));
  await registerSite(dependencies.locations, { siteId: design.manifest.siteId, displayName: design.manifest.displayName, folder: prepared.folder }, dependencies.now());
  const envFile = await createEnvFileFor(request, design, prepared.folder, dependencies);
  const setup = await runSetupChecks({ folder: prepared.folder }, dependencies);
  return describeCreatedSite({ prepared, design, envFile, snapshot, identity, setup });
}

async function buildSiteFiles(request: CreateSiteRequest, design: SiteDesign, prepared: PreparedSiteFolder, identity: GitIdentityChoice, dependencies: ServerDependencies): Promise<Snapshot> {
  const { folder } = prepared;
  const templatePath = starterTemplatePath(dependencies.pluginRoot);
  const templateFiles = await listTemplateFiles(templatePath);
  assertNoExistingFiles(folder, [...templateFiles, ...FILES_ONLY_CREATE_SITE_WRITES]);
  await copyTemplateFiles(templatePath, folder, templateFiles);
  await nameTemplateCopy(folder, design.manifest.siteId);
  await writeGeneratedFiles(folder, renderGeneratedFiles(siteFileInputs(request, design)));
  await writeSiteSummary(folder, dependencies.now());
  await initSiteRepository(folder, { homeDir: dependencies.homeDir, gitExecutable: dependencies.gitExecutable });
  if (identity.source !== 'global') {
    await setRepoGitIdentity(folder, identity.identity, dependencies.gitExecutable);
  }
  return snapshotAllChanges(folder, FIRST_SNAPSHOT_MESSAGE, dependencies.gitExecutable);
}

function siteFileInputs(request: CreateSiteRequest, design: SiteDesign): Parameters<typeof renderGeneratedFiles>[0] {
  const { manifest, plan, themes, activeTheme } = design;
  const hiddenPaths = plan.pages.filter((page) => !page.inMenu).map((page) => page.path);
  const facts = { request, navigation: plan.navigation, hiddenPaths, themes, activeTheme, deployMode: manifest.deployMode, pageCount: plan.pages.length, today: manifest.createdAt };
  const publicEmail = request.showEmail === true ? request.contactEmail : undefined;
  return { manifest, facts, plan, tagline: request.tagline?.trim() ?? '', ...(publicEmail === undefined ? {} : { publicEmail }) };
}

/** The settings file with only non-secret values prefilled (D42); never overwritten. */
async function createEnvFileFor(request: CreateSiteRequest, design: SiteDesign, folder: string, dependencies: ServerDependencies): Promise<CreatedSite['envFile']> {
  const { siteId, displayName, deployMode } = design.manifest;
  const prefill = envPrefillFor({ siteId, displayName, folder, folderIsManagedSite: true, deployMode });
  if (request.contactEmail !== undefined) {
    prefill.CONTACT_EMAIL = request.contactEmail.trim();
  }
  const envPath = siteEnvFilePath(dependencies.locations, siteId);
  const created = await createSiteEnvFile({ envPath, templatePath: path.join(dependencies.pluginRoot, ENV_TEMPLATE_FILE_NAME), prefill });
  return { path: envPath, created };
}

interface CreatedSiteParts {
  prepared: PreparedSiteFolder;
  design: SiteDesign;
  envFile: CreatedSite['envFile'];
  snapshot: Snapshot;
  identity: GitIdentityChoice;
  setup: SetupReport;
}

function describeCreatedSite({ prepared, design, envFile, snapshot, identity, setup }: CreatedSiteParts): CreatedSite {
  return {
    folder: prepared.folder,
    manifest: design.manifest,
    pages: design.plan.pages.map(({ path: pagePath, title, inMenu }) => ({ path: pagePath, title, inMenu })),
    themes: design.themes.map((theme) => theme.id),
    envFile, snapshot, gitIdentitySource: identity.source, setup,
  };
}
