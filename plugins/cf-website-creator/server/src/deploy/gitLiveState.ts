import type { WorkersBuild } from './buildsApi.js';
import type { CloudflareState, DeployedBy } from './liveHistory.js';
import type { WorkerVersionRecord } from './workersApi.js';

/** Deployments Workers Builds made with wrangler from GitHub, as opposed to someone running wrangler by hand. */
const REPLACEABLE_SOURCES: ReadonlySet<DeployedBy> = new Set(['wrangler', 'api', 'other']);

/**
 * Versions Workers Builds uploaded carry no commit tag; the Builds API knows the commit (git mode, D65).
 * The commit becomes the tag and its first line the message, so lists and rollbacks work as in direct mode.
 */
export function withBuildCommits(versions: readonly WorkerVersionRecord[], builds: ReadonlyMap<string, WorkersBuild>): WorkerVersionRecord[] {
  return versions.map((version) => {
    const build = builds.get(version.id);
    if (build?.commit === undefined) {
      return version;
    }
    const uploaded = version.annotations?.['workers/message'] ?? '';
    const message = uploaded === '' ? firstLine(build.commitMessage) : uploaded;
    return { ...version, annotations: { ...version.annotations, 'workers/tag': build.commit, 'workers/message': message } };
  });
}

export function markWorkersBuildsDeployments(state: CloudflareState, builds: ReadonlyMap<string, WorkersBuild>): CloudflareState {
  const liveEntries = state.liveEntries.map((entry) => (builds.has(entry.versionId) && REPLACEABLE_SOURCES.has(entry.by) ? { ...entry, by: 'github' as const } : entry));
  return { ...state, liveEntries };
}

function firstLine(text: string | undefined): string {
  return (text ?? '').split('\n')[0]?.trim() ?? '';
}
