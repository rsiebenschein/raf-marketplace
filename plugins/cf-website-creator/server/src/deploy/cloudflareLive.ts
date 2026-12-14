import type { CloudflareTarget } from './deploySettings.js';
import type { LiveVersions, RollbackPlan, WentLive } from './deployStrategy.js';
import { LiveVersionNotFoundError, RollbackSourceMissingError, VersionNeverLiveError } from './errors.js';
import { findVersionByReference, liveHistory, versionState, type CloudflareState, type CloudflareVersion } from './liveHistory.js';
import { readWorkerAddresses } from './workersApi.js';

/** What both deploy modes do the same way: list, rollback and the live address all use the REST API (D59, D65). */
export async function liveAddressOf(target: CloudflareTarget): Promise<WentLive> {
  const liveUrl = target.productionUrl ?? (await readWorkerAddresses(target))?.liveUrl;
  return liveUrl === undefined ? {} : { liveUrl };
}

export async function liveVersionsIn(state: CloudflareState, count: number, target: CloudflareTarget): Promise<LiveVersions> {
  return { ...liveHistory(state, count), ...await liveAddressOf(target) };
}

/** A previously live version with a commit tag (D61); what's live now is a no-op here. */
export function planRollbackIn(state: CloudflareState, reference: string): RollbackPlan {
  const version = findVersionByReference(state, reference);
  if (version === undefined) {
    throw new LiveVersionNotFoundError(reference);
  }
  return rollbackPlanFor(state, version);
}

function rollbackPlanFor(state: CloudflareState, version: CloudflareVersion): RollbackPlan {
  const status = versionState(state, version.versionId);
  if (status === 'live') {
    return { kind: 'already-live', version };
  }
  if (status === 'draft') {
    throw new VersionNeverLiveError(version.versionId);
  }
  if (version.commit === undefined) {
    throw new RollbackSourceMissingError(version.versionId, 'the version has no commit tag');
  }
  const liveSince = state.liveEntries.find((entry) => entry.versionId === version.versionId)?.since ?? version.uploadedAt;
  return { kind: 'ready', version: { ...version, commit: version.commit }, liveSince };
}
