import { NoSiteHistoryError, VersionNotFoundError } from '../history/errors.js';
import { requireEditableSite, saveSiteChange, snapshotOutsideChanges, type EditableSite, type SavedChange } from '../history/siteChange.js';
import { hasPendingChanges } from '../history/snapshot.js';
import { findSiteVersion, listSiteVersions, restoreFilesFrom, type SiteVersion } from '../history/versions.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { ConfirmationRequiredError } from '../sandbox/errors.js';
import { describeCloudflareTime } from './cloudflareTime.js';
import { readDirectDeployTarget } from './deploySettings.js';
import type { DeployStrategy, LiveVersions, RollbackVersion, UploadedDraft, WentLive } from './deployStrategy.js';
import { DirectDeployStrategy } from './directDeploy.js';
import { FilesChangedSinceDraftError, RollbackSourceMissingError } from './errors.js';
import { waitUntilReachable, type HealthCheck } from './healthCheck.js';
import type { CloudflareVersion } from './liveHistory.js';

export interface DraftOutcome extends UploadedDraft {
  /** The saved version (short id) the draft shows, and its description. */
  savedVersion: string;
  description: string;
  savedOutsideChanges: boolean;
  health: HealthCheck;
}

export type LiveChangeOutcome =
  | { alreadyLive: true; version: CloudflareVersion }
  | (WentLive & { alreadyLive: false; version: CloudflareVersion; health?: HealthCheck });

export type RollbackOutcome = LiveChangeOutcome & { liveSince?: string; saved?: SavedChange };

/** DEPLOY_MODE picks the strategy; git mode (M6) is refused with a plain message until then. */
export async function deployStrategyFor(site: EditableSite, dependencies: ServerDependencies): Promise<DeployStrategy> {
  const sources = { locations: dependencies.locations, fetch: dependencies.fetch, cloudflareApi: dependencies.endpoints.cloudflareApi };
  return new DirectDeployStrategy(await readDirectDeployTarget(site.manifest.siteId, sources), dependencies);
}

/** Saves outside changes first, so the draft is exactly a saved version, then uploads it and opens its link (G9). */
export async function uploadSiteDraft(folder: string, dependencies: ServerDependencies): Promise<DraftOutcome> {
  const site = await requireEditableSite(folder);
  const strategy = await deployStrategyFor(site, dependencies);
  const savedOutsideChanges = await snapshotOutsideChanges(site.folder, dependencies.gitExecutable);
  const head = await latestSavedVersion(site.folder, dependencies.gitExecutable);
  const draft = await strategy.uploadDraft({ site, commit: head.fullId, message: head.description });
  const health = await waitUntilReachable(draft.versionUrl, dependencies);
  return { ...draft, savedVersion: head.version, description: head.description, savedOutsideChanges, health };
}

/** Publishes only the draft made from exactly the current files (03), after the owner's yes. */
export async function publishSiteDraft(folder: string, confirm: boolean | undefined, dependencies: ServerDependencies): Promise<LiveChangeOutcome> {
  const site = await requireEditableSite(folder);
  const strategy = await deployStrategyFor(site, dependencies);
  if (await hasPendingChanges(site.folder, dependencies.gitExecutable)) {
    throw new FilesChangedSinceDraftError();
  }
  const head = await latestSavedVersion(site.folder, dependencies.gitExecutable);
  const plan = await strategy.planPublish(head.fullId);
  if (plan.kind === 'already-live') {
    return { alreadyLive: true, version: plan.version };
  }
  requireConfirmation(confirm, `Publishing the draft "${plan.version.message}"`);
  const live = await strategy.publish(plan.version);
  return { ...live, alreadyLive: false, version: plan.version, ...await checkLiveSite(live, dependencies) };
}

export async function listSiteLiveVersions(folder: string, count: number, dependencies: ServerDependencies): Promise<LiveVersions> {
  const site = await requireEditableSite(folder);
  return (await deployStrategyFor(site, dependencies)).listLiveVersions(count);
}

/**
 * Makes a previously live version live again, then brings the files back to its saved version (03):
 * all inside one saved change, so outside changes are snapshotted first and the sync is itself undoable.
 */
export async function rollbackSiteLive(folder: string, reference: string, confirm: boolean | undefined, dependencies: ServerDependencies): Promise<RollbackOutcome> {
  const site = await requireEditableSite(folder);
  const strategy = await deployStrategyFor(site, dependencies);
  const plan = await strategy.planRollback(reference);
  if (plan.kind === 'already-live') {
    return { alreadyLive: true, version: plan.version };
  }
  requireConfirmation(confirm, `Going back to the live version "${plan.version.message}"`);
  const { result: live, saved } = await saveSiteChange(site, {
    apply: () => rollbackAndSyncFiles(site, plan.version, strategy, dependencies.gitExecutable),
    describe: () => `Went back to the version that was live on ${describeCloudflareTime(plan.liveSince)} (${plan.version.message})`,
  }, dependencies);
  return { ...live, alreadyLive: false, version: plan.version, liveSince: plan.liveSince, saved, ...await checkLiveSite(live, dependencies) };
}

async function rollbackAndSyncFiles(site: EditableSite, version: RollbackVersion, strategy: DeployStrategy, gitExecutable: string): Promise<WentLive> {
  const savedVersion = await savedVersionOf(site.folder, version, gitExecutable);
  const live = await strategy.rollback(version);
  await restoreFilesFrom(site.folder, savedVersion, gitExecutable);
  return live;
}

/** Checked before anything goes live: without the saved files the rollback couldn't be synced. */
async function savedVersionOf(folder: string, version: RollbackVersion, gitExecutable: string): Promise<SiteVersion> {
  try {
    return await findSiteVersion(folder, version.commit, gitExecutable);
  } catch (error) {
    if (error instanceof VersionNotFoundError) {
      throw new RollbackSourceMissingError(version.versionId, `commit ${version.commit} is not in the site history`);
    }
    throw error;
  }
}

async function latestSavedVersion(folder: string, gitExecutable: string): Promise<SiteVersion> {
  const [head] = await listSiteVersions(folder, gitExecutable, 1);
  if (head === undefined) {
    throw new NoSiteHistoryError(folder);
  }
  return head;
}

async function checkLiveSite(live: WentLive, dependencies: ServerDependencies): Promise<{ health?: HealthCheck }> {
  return live.liveUrl === undefined ? {} : { health: await waitUntilReachable(live.liveUrl, dependencies) };
}

/** Going live is outward-facing: it needs the owner's explicit yes in the conversation (03). */
function requireConfirmation(confirm: boolean | undefined, action: string): void {
  if (confirm !== true) {
    throw new ConfirmationRequiredError(action);
  }
}
