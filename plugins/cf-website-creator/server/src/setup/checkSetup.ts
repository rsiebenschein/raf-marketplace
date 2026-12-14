import type { ServerDependencies } from '../serverDependencies.js';
import { checkBackupFolder } from './backupCheck.js';
import { runCloudflareChecks } from './cloudflareChecks.js';
import { runWorkersBuildsCheck } from './workersBuildsCheck.js';
import { runGitHubChecks } from './githubChecks.js';
import { osFamilyOf, type OsFamily } from './guideIds.js';
import { runSiteFileChecks } from './siteFileChecks.js';
import { checkEnvFile, checkEnvSiteFolder, checkGitIdentity, checkSiteGitRepository } from './siteChecks.js';
import { checkGroup, mergeCheckGroups, skipChecks, type CheckGroup, type SetupCheckItem, type SkippedCheck } from './setupItems.js';
import { deployModeOf, loadSetupEnv, type SetupEnv } from './setupEnv.js';
import { checkSiteSelection, resolveSetupTarget, type SetupSite, type SetupTarget, type SetupTargetRequest } from './setupTarget.js';
import { checkGitInstalled, checkNodeVersion } from './toolChecks.js';

/** The setup checklist (09 §3). Contains key names and statuses only, never secret values. */
export interface SetupReport {
  ready: boolean;
  os: OsFamily;
  site?: Pick<SetupSite, 'siteId' | 'displayName' | 'folder'>;
  items: SetupCheckItem[];
  skipped: SkippedCheck[];
  /** The first failing required item (else the first failing optional one): what to fix next. */
  nextItem?: SetupCheckItem;
}

export async function runSetupChecks(request: SetupTargetRequest, dependencies: ServerDependencies): Promise<SetupReport> {
  const osFamily = osFamilyOf(dependencies.platform);
  const gitItem = await checkGitInstalled(dependencies.gitExecutable, osFamily);
  const target = await resolveSetupTarget(request, dependencies.locations);
  const machineGroup = checkGroup([checkNodeVersion(dependencies.nodeVersion, osFamily), gitItem, checkSiteSelection(target)]);
  const siteGroup = target.kind === 'site' ? await runSiteChecks(target.site, dependencies, gitItem.status === 'ok') : checkGroup([]);
  return assembleSetupReport(osFamily, target, mergeCheckGroups([machineGroup, siteGroup]));
}

async function runSiteChecks(site: SetupSite, dependencies: ServerDependencies, gitReady: boolean): Promise<CheckGroup> {
  const env = await loadSetupEnv(dependencies.locations, site.siteId);
  const envGroup = envChecks(env, site);
  const folderGroup = await folderChecks(site, dependencies.gitExecutable, gitReady);
  if (env.status.status !== 'ready' && env.status.status !== 'needs-attention') {
    const waiting = skipChecks(['cloudflare.token', 'github.auth', 'backup.dir'], 'env');
    return mergeCheckGroups([envGroup, folderGroup, checkGroup([], waiting)]);
  }
  const serviceGroup = await serviceChecks(env, dependencies, gitReady);
  return mergeCheckGroups([envGroup, folderGroup, serviceGroup, checkGroup([await checkBackupFolder(env)])]);
}

function envChecks(env: SetupEnv, site: SetupSite): CheckGroup {
  const folderItem = checkEnvSiteFolder(env, site.folder);
  return checkGroup(folderItem === undefined ? [checkEnvFile(env.status)] : [checkEnvFile(env.status), folderItem]);
}

async function folderChecks(site: SetupSite, gitExecutable: string, gitReady: boolean): Promise<CheckGroup> {
  if (!site.folderIsManagedSite) {
    return checkGroup([], skipChecks(['site.git', 'git.identity', 'site.dependencies', 'site.preview-urls'], 'site'));
  }
  return mergeCheckGroups([await historyChecks(site, gitExecutable, gitReady), await runSiteFileChecks(site.folder)]);
}

async function historyChecks(site: SetupSite, gitExecutable: string, gitReady: boolean): Promise<CheckGroup> {
  const repositoryItem = checkSiteGitRepository(site.folder);
  if (!gitReady || repositoryItem.status !== 'ok') {
    return checkGroup([repositoryItem], skipChecks(['git.identity'], gitReady ? 'site.git' : 'git'));
  }
  return checkGroup([repositoryItem, await checkGitIdentity(site.folder, gitExecutable)]);
}

/** Both modes read Cloudflare with the token (D65); the Workers Builds check runs once Cloudflare access works. */
async function serviceChecks(env: SetupEnv, dependencies: ServerDependencies, gitReady: boolean): Promise<CheckGroup> {
  const { fetch, endpoints, gitExecutable, sshExecutable } = dependencies;
  const cloudflare = await cloudflareChecks(env, { fetch, baseUrl: endpoints.cloudflareApi });
  const github = gitReady
    ? await runGitHubChecks(env, { fetch, apiBaseUrl: endpoints.githubApi, webBaseUrl: endpoints.githubWeb, gitExecutable, sshExecutable })
    : checkGroup([], skipChecks(['github.auth', 'github.repo', 'github.push'], 'git'));
  return mergeCheckGroups([cloudflare, github]);
}

async function cloudflareChecks(env: SetupEnv, context: { fetch: typeof fetch; baseUrl: string }): Promise<CheckGroup> {
  const access = await runCloudflareChecks(env, context);
  if (access.items.some((item) => item.status !== 'ok') || access.skipped.length > 0) {
    return deployModeOf(env) === 'git' ? mergeCheckGroups([access, checkGroup([], skipChecks(['cloudflare.builds'], 'cloudflare.token'))]) : access;
  }
  return mergeCheckGroups([access, await runWorkersBuildsCheck(env, context)]);
}

function assembleSetupReport(osFamily: OsFamily, target: SetupTarget, group: CheckGroup): SetupReport {
  const failing = group.items.filter((item) => item.status !== 'ok');
  const failingRequired = failing.filter((item) => item.optional !== true);
  const report: SetupReport = { ready: failingRequired.length === 0, os: osFamily, items: group.items, skipped: group.skipped };
  const nextItem = failingRequired[0] ?? failing[0];
  const withNext = nextItem === undefined ? report : { ...report, nextItem };
  if (target.kind !== 'site') {
    return withNext;
  }
  const { siteId, displayName, folder } = target.site;
  return { ...withNext, site: { siteId, displayName, folder } };
}
