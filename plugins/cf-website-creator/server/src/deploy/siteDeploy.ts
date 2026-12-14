import { snapshotQuietly, type SnapshotOutcome } from '../backup/siteSnapshots.js';
import { NoSiteHistoryError, VersionNotFoundError } from '../history/errors.js';
import { requireEditableSite, saveSiteChange, snapshotOutsideChanges, type EditableSite, type SavedChange } from '../history/siteChange.js';
import { hasPendingChanges } from '../history/snapshot.js';
import { findSiteVersion, listSiteVersions, restoreFilesFrom, type SiteVersion } from '../history/versions.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { ConfirmationRequiredError } from '../sandbox/errors.js';
import { describeCloudflareTime } from './cloudflareTime.js';
import { readDeployTarget } from './deploySettings.js';
import type { DeployStrategy, LiveVersions, PublishableDraft, RollbackVersion, UploadedDraft, WentLive } from './deployStrategy.js';
import { DirectDeployStrategy } from './directDeploy.js';
import { GitDeployStrategy } from './gitDeploy.js';
import { FilesChangedSinceDraftError, LiveChangedOutsideClaudeError, RollbackSourceMissingError } from './errors.js';
import { waitUntilReachable, type HealthCheck } from './healthCheck.js';
import { findOutsideLiveChange, liveDeploymentLine, type OutsideLiveChange } from './liveFiles.js';
import type { CloudflareVersion, LiveEntry } from './liveHistory.js';

export interface DraftOutcome extends UploadedDraft {
  /** The saved version (short id) the draft shows, and its description. */
  savedVersion: string;
  description: string;
  savedOutsideChanges: boolean;
  health: HealthCheck;
  /** Set when what's live was made live outside Claude and these files don't include it. */
  outsideLiveChange?: OutsideLiveChange;
}

export interface PublishRequest {
  confirm?: boolean;
  /** The owner chose to replace a version made live outside Claude that these files don't include. */
  replaceLiveChange?: boolean;
}

export interface LiveVersionsOutcome extends LiveVersions {
  outsideLiveChange?: OutsideLiveChange;
}

export type LiveChangeOutcome =
  | { alreadyLive: true; version: PublishableDraft }
  | (WentLive & { alreadyLive: false; version: PublishableDraft; health?: HealthCheck; snapshot: SnapshotOutcome });

/** broughtFilesInLine: the version was already live (set outside Claude), so only the files were brought in line. */
export type RollbackOutcome = LiveChangeOutcome & { liveSince?: string; saved?: SavedChange; broughtFilesInLine?: LiveEntry };

/** DEPLOY_MODE picks the strategy (D15): direct uploads from this computer, git lets Workers Builds do it. */
export async function deployStrategyFor(site: EditableSite, dependencies: ServerDependencies): Promise<DeployStrategy> {
  const { locations, fetch, endpoints } = dependencies;
  const target = await readDeployTarget(site.manifest.siteId, { locations, fetch, cloudflareApi: endpoints.cloudflareApi, githubWeb: endpoints.githubWeb });
  return target.mode === 'git'
    ? new GitDeployStrategy({ site, cloudflare: target.cloudflare, github: target.github }, dependencies)
    : new DirectDeployStrategy(target.cloudflare, dependencies);
}

/** Saves outside changes first, so the draft is exactly a saved version, then uploads it and opens its link (G9). */
export async function uploadSiteDraft(folder: string, dependencies: ServerDependencies): Promise<DraftOutcome> {
  const site = await requireEditableSite(folder);
  const strategy = await deployStrategyFor(site, dependencies);
  const savedOutsideChanges = await snapshotOutsideChanges(site.folder, dependencies.gitExecutable);
  const head = await latestSavedVersion(site.folder, dependencies.gitExecutable);
  const draft = await strategy.uploadDraft({ site, commit: head.fullId, message: head.description });
  const health = await waitUntilReachable(draft.versionUrl, dependencies);
  const outsideLiveChange = await findOutsideLiveChange(await strategy.readState(), site.folder, dependencies.gitExecutable);
  const outcome = { ...draft, savedVersion: head.version, description: head.description, savedOutsideChanges, health };
  return outsideLiveChange === undefined ? outcome : { ...outcome, outsideLiveChange };
}

/** Publishes only the draft made from exactly the current files (03), after the owner's yes. */
export async function publishSiteDraft(folder: string, request: PublishRequest, dependencies: ServerDependencies): Promise<LiveChangeOutcome> {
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
  if (request.replaceLiveChange !== true) {
    await refuseToReplaceOutsideChange(site.folder, strategy, dependencies.gitExecutable);
  }
  requireConfirmation(request.confirm, `Publishing the draft "${plan.version.message}"`);
  const live = await strategy.publish(plan.version);
  const snapshot = await snapshotQuietly(snapshotSiteOf(site), 'published', dependencies);
  return { ...live, alreadyLive: false, version: plan.version, snapshot, ...await checkLiveSite(live, dependencies) };
}

export async function listSiteLiveVersions(folder: string, count: number, dependencies: ServerDependencies): Promise<LiveVersionsOutcome> {
  const site = await requireEditableSite(folder);
  const strategy = await deployStrategyFor(site, dependencies);
  const [history, state] = await Promise.all([strategy.listLiveVersions(count), strategy.readState()]);
  const outsideLiveChange = await findOutsideLiveChange(state, site.folder, dependencies.gitExecutable);
  return outsideLiveChange === undefined ? history : { ...history, outsideLiveChange };
}

/** The live website was changed outside Claude and this draft doesn't include it: the owner decides first. */
async function refuseToReplaceOutsideChange(folder: string, strategy: DeployStrategy, gitExecutable: string): Promise<void> {
  const change = await findOutsideLiveChange(await strategy.readState(), folder, gitExecutable);
  if (change !== undefined) {
    throw new LiveChangedOutsideClaudeError(change);
  }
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
    return bringFilesInLineIfNeeded(site, { version: plan.version, confirm }, strategy, dependencies);
  }
  requireConfirmation(confirm, `Going back to the live version "${plan.version.message}"`);
  const { result: live, saved } = await saveSiteChange(site, {
    apply: () => rollbackAndSyncFiles(site, plan.version, strategy, dependencies.gitExecutable),
    describe: () => `Went back to the version that was live on ${describeCloudflareTime(plan.liveSince)} (${plan.version.message})`,
  }, dependencies);
  const snapshot = await snapshotQuietly(snapshotSiteOf(site), 'published', dependencies);
  return { ...live, alreadyLive: false, version: plan.version, liveSince: plan.liveSince, saved, snapshot, ...await checkLiveSite(live, dependencies) };
}

/**
 * Rolling back to what's already live changes nothing at Cloudflare; but when it was made live outside
 * Claude (a dashboard rollback), the files are brought in line with it, recording that deployment.
 */
async function bringFilesInLineIfNeeded(site: EditableSite, request: { version: CloudflareVersion; confirm: boolean | undefined }, strategy: DeployStrategy, dependencies: ServerDependencies): Promise<RollbackOutcome> {
  const { gitExecutable } = dependencies;
  const change = await findOutsideLiveChange(await strategy.readState(), site.folder, gitExecutable);
  if (change?.version.versionId !== request.version.versionId) {
    return { alreadyLive: true, version: request.version };
  }
  const source = await savedVersionOf(site.folder, change.version, gitExecutable);
  requireConfirmation(request.confirm, `Bringing the website's files in line with the live version "${change.version.message}"`);
  const { saved } = await saveSiteChange(site, {
    apply: () => restoreFilesFrom(site.folder, source, gitExecutable),
    describe: () => `Brought the files in line with the live website: ${change.version.message} (live since ${describeCloudflareTime(change.entry.since)})`,
    trailer: () => liveDeploymentLine(change.entry),
  }, dependencies);
  return { alreadyLive: true, version: request.version, saved, broughtFilesInLine: change.entry };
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

function snapshotSiteOf(site: EditableSite): { folder: string; siteId: string } {
  return { folder: site.folder, siteId: site.manifest.siteId };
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
