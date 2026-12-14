import { describe, expect, it } from 'vitest';
import { cloudflareState, findVersionByReference, liveHistory, newestVersionForCommit, versionState } from '../../src/deploy/liveHistory.js';
import type { DeploymentRecord, WorkerVersionRecord } from '../../src/deploy/workersApi.js';

const COMMIT_A = 'a'.repeat(40);
const COMMIT_B = 'b'.repeat(40);

function version(number: number, message: string, tag?: string): WorkerVersionRecord {
  const annotations = { 'workers/message': message, ...(tag === undefined ? {} : { 'workers/tag': tag }) };
  return { id: `${String(number).padStart(8, '0')}-0000-4000-8000-000000000000`, number, metadata: { created_on: `2026-12-1${String(number)}T10:00:00Z` }, annotations };
}

function deployment(day: number, versionId: string, source: string, message: string, splitWith?: string): DeploymentRecord {
  const versions = splitWith === undefined ? [{ version_id: versionId, percentage: 100 }] : [{ version_id: splitWith, percentage: 10 }, { version_id: versionId, percentage: 90 }];
  return { id: `d${String(day)}`, created_on: `2026-12-1${String(day)}T12:00:00Z`, source, annotations: { 'workers/message': message }, versions };
}

const v1 = version(1, 'First version', COMMIT_A);
const v2 = version(2, 'Added Events page', COMMIT_B);
const v3 = version(3, 'Draft never shown', 'c'.repeat(40));
const v4 = version(4, 'Not from git', 'release-candidate');
const state = cloudflareState([v4, v3, v2, v1], [
  deployment(5, v1.id, 'api', 'Went back to: First version'),
  deployment(4, v2.id, 'api', 'Published: Added Events page'),
  deployment(3, v2.id, 'dash', 'Promote version to 100%'),
  deployment(2, v1.id, 'wrangler', 'Deployed', v4.id),
]);

describe('live history (03: publish vs rollback)', () => {
  it('tells live, previously live and never-live versions apart, collapsing repeats', () => {
    expect(state.liveEntries.map((entry) => [entry.versionId.slice(0, 8), entry.by])).toEqual([['00000001', 'claude'], ['00000002', 'claude'], ['00000001', 'wrangler']]);
    expect(versionState(state, v1.id)).toBe('live');
    expect(versionState(state, v2.id)).toBe('was-live');
    expect(versionState(state, v3.id)).toBe('draft');
    expect(versionState(state, v4.id)).toBe('was-live');
  });

  it("counts the first upload's placeholder (D58) as Claude's, and keeps each deployment's id", () => {
    const placeholder = cloudflareState([v1], [deployment(1, v1.id, 'wrangler', 'Placeholder page until the first publish')]);
    expect(placeholder.liveEntries[0]).toMatchObject({ by: 'claude', deploymentId: 'd1' });
    expect(cloudflareState([v1], [deployment(1, v1.id, 'wrangler', 'Deployed')]).liveEntries[0]?.by).toBe('wrangler');
  });

  it('keeps only real commit ids as tags and finds a version by commit (full or short)', () => {
    expect(state.versions.find((candidate) => candidate.number === 4)?.commit).toBeUndefined();
    expect(newestVersionForCommit(state, COMMIT_B)?.number).toBe(2);
    expect(newestVersionForCommit(state, COMMIT_B.slice(0, 7))?.number).toBe(2);
    expect(newestVersionForCommit(state, 'd'.repeat(40))).toBeUndefined();
  });

  it('finds a version by its 8-character id, full id or number; shorter ids are refused', () => {
    expect(findVersionByReference(state, '00000002')?.number).toBe(2);
    expect(findVersionByReference(state, v3.id.toUpperCase())?.number).toBe(3);
    expect(findVersionByReference(state, '#4')?.number).toBe(4);
    expect(findVersionByReference(state, '4')?.number).toBe(4);
    expect(findVersionByReference(state, 'abcd')).toBeUndefined();
  });

  it('summarises live now, earlier entries and drafts; a split deployment marks its other version as live', () => {
    const history = liveHistory(state, 1);
    expect(history.live?.version?.message).toBe('First version');
    expect(history.earlier.map((entry) => entry.version?.message)).toEqual(['Added Events page']);
    expect(history.drafts.map((draft) => draft.message)).toEqual(['Draft never shown']);
    expect(liveHistory(cloudflareState([v1], []), 10)).toEqual({ earlier: [], drafts: [expect.objectContaining({ message: 'First version' }) as unknown] });
  });
});
