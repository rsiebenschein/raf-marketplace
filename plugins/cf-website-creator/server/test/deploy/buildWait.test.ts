import { describe, expect, it } from 'vitest';
import type { WorkersBuild } from '../../src/deploy/buildsApi.js';
import { BUILD_POLL_MS, isSameCommit, waitForFinishedBuild } from '../../src/deploy/buildWait.js';
import { BuildNotStartedError, BuildTookTooLongError } from '../../src/deploy/errors.js';

const COMMIT = 'a'.repeat(40);
const build = (status: string, outcome?: string): WorkersBuild => ({ buildId: 'b-1', status, createdOn: '2026-12-13T10:00:00Z', ...(outcome === undefined ? {} : { outcome }) });

/** A build search that answers from a script, one entry per look; waits are counted, not slept. */
function scripted(answers: (WorkersBuild | undefined)[]) {
  const waits: number[] = [];
  let look = 0;
  const find = (): Promise<WorkersBuild | undefined> => Promise.resolve(answers[Math.min(look++, answers.length - 1)]);
  return { search: { branch: 'draft', commit: COMMIT, find, wait: (ms: number) => { waits.push(ms); return Promise.resolve(); } }, waits };
}

describe('waitForFinishedBuild', () => {
  it('returns at once when the build of this commit already finished', async () => {
    const { search, waits } = scripted([build('stopped', 'success')]);
    expect(await waitForFinishedBuild(search)).toMatchObject({ wasReady: true, build: { outcome: 'success' } });
    expect(waits).toEqual([]);
  });

  it('waits through queued and running until the build stopped', async () => {
    const { search, waits } = scripted([undefined, build('queued'), build('running'), build('stopped', 'fail')]);
    expect(await waitForFinishedBuild(search)).toMatchObject({ wasReady: false, build: { outcome: 'fail' } });
    expect(waits).toEqual([BUILD_POLL_MS, BUILD_POLL_MS, BUILD_POLL_MS]);
  });

  it('gives up in plain language when no build starts, or one never finishes', async () => {
    await expect(waitForFinishedBuild(scripted([undefined]).search)).rejects.toBeInstanceOf(BuildNotStartedError);
    await expect(waitForFinishedBuild(scripted([build('running')]).search)).rejects.toBeInstanceOf(BuildTookTooLongError);
  });
});

describe('isSameCommit', () => {
  it('accepts a shortened commit id from Workers Builds, in any case', () => {
    expect(isSameCommit(COMMIT, 'AAAAAAA')).toBe(true);
    expect(isSameCommit(COMMIT, 'b'.repeat(40))).toBe(false);
    expect(isSameCommit(COMMIT, 'aaaa')).toBe(false);
  });
});
