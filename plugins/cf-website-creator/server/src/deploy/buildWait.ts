import type { WorkersBuild } from './buildsApi.js';
import { BuildNotStartedError, BuildTookTooLongError } from './errors.js';

/** A build normally starts within seconds and takes about a minute; the free plan builds one at a time. */
export const BUILD_POLL_MS = 10_000;
const START_LIMIT_MS = 5 * 60_000;
const FINISH_LIMIT_MS = 10 * 60_000;
const MINUTE_MS = 60_000;

export interface BuildSearch {
  branch: string;
  commit: string;
  /** The newest build of this commit on this branch, if Cloudflare has one yet. */
  find: () => Promise<WorkersBuild | undefined>;
  wait: (milliseconds: number) => Promise<void>;
}

export interface FinishedBuild {
  build: WorkersBuild;
  /** True when the build had already finished at the first look (nothing new to wait for). */
  wasReady: boolean;
}

/** Polls until the build of this commit has stopped; plain errors when it never starts or takes too long. */
export async function waitForFinishedBuild(search: BuildSearch): Promise<FinishedBuild> {
  let seen: WorkersBuild | undefined;
  for (let waited = 0; ; waited += BUILD_POLL_MS) {
    const build = await search.find();
    if (build?.status === 'stopped') {
      return { build, wasReady: waited === 0 };
    }
    seen = build ?? seen;
    if (seen === undefined && waited >= START_LIMIT_MS) {
      throw new BuildNotStartedError(search.branch, search.commit, START_LIMIT_MS / MINUTE_MS);
    }
    if (seen !== undefined && waited >= FINISH_LIMIT_MS) {
      throw new BuildTookTooLongError(seen.buildId, FINISH_LIMIT_MS / MINUTE_MS);
    }
    await search.wait(BUILD_POLL_MS);
  }
}

/** Commit ids from Workers Builds may be shortened; ours are full. */
export function isSameCommit(left: string, right: string): boolean {
  const [a, b] = [left.toLowerCase(), right.toLowerCase()];
  return a.length >= 7 && b.length >= 7 && (a.startsWith(b) || b.startsWith(a));
}
