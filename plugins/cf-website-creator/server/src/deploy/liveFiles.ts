import { filesMatchVersion, hasCommitWithLine, isInHistory } from '../history/historyQueries.js';
import type { RollbackVersion } from './deployStrategy.js';
import type { CloudflareState, LiveEntry } from './liveHistory.js';

/**
 * What's live was made live outside Claude (the dashboard, wrangler, another tool) and the website's
 * files don't have it: the next publish would quietly replace it (found in the M5 manual check).
 */
export interface OutsideLiveChange {
  entry: LiveEntry;
  version: RollbackVersion;
}

/** The trailer line of the saved version that brought the files in line with that deployment. */
export function liveDeploymentLine(entry: Pick<LiveEntry, 'deploymentId'>): string {
  return `Cloudflare-Deployment: ${entry.deploymentId}`;
}

export async function findOutsideLiveChange(state: CloudflareState, folder: string, gitExecutable: string): Promise<OutsideLiveChange | undefined> {
  const change = outsideLiveChangeIn(state);
  if (change === undefined || await filesHaveLiveVersion(state, change, folder, gitExecutable)) {
    return undefined;
  }
  return change;
}

/** Only a live version with a commit tag can be checked (and brought in line); Claude's own deployments always are. */
function outsideLiveChangeIn(state: CloudflareState): OutsideLiveChange | undefined {
  const entry = state.liveEntries[0];
  const commit = entry?.version?.commit;
  if (entry === undefined || entry.by === 'claude' || entry.version === undefined || commit === undefined) {
    return undefined;
  }
  return { entry, version: { ...entry.version, commit } };
}

/** In line: already brought in line, a dashboard publish of the newest draft we have, or the same files. */
async function filesHaveLiveVersion(state: CloudflareState, change: OutsideLiveChange, folder: string, gitExecutable: string): Promise<boolean> {
  if (await hasCommitWithLine(folder, liveDeploymentLine(change.entry), gitExecutable)) {
    return true;
  }
  if (publishedNewestDraft(state, change) && await isInHistory(folder, change.version.commit, gitExecutable)) {
    return true;
  }
  return filesMatchVersion(folder, change.version.commit, gitExecutable);
}

/** Never live before, and no newer upload existed when it went live: a publish, not a rollback. */
function publishedNewestDraft(state: CloudflareState, change: OutsideLiveChange): boolean {
  const { versionId, uploadedAt } = change.version;
  const wasLiveBefore = state.liveEntries.slice(1).some((entry) => entry.versionId === versionId || (entry.splitWith ?? []).includes(versionId));
  const uploaded = Date.parse(uploadedAt);
  const wentLive = Date.parse(change.entry.since);
  const newerUpload = state.versions.some((version) => Date.parse(version.uploadedAt) > uploaded && Date.parse(version.uploadedAt) <= wentLive);
  return !wasLiveBefore && !newerUpload;
}
