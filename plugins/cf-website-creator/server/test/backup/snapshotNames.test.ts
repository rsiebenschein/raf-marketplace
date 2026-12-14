import { describe, expect, it } from 'vitest';
import { daysBetween, localStamp, parseSnapshotFileName, snapshotFileName } from '../../src/backup/snapshotNames.js';

const AT = new Date(2026, 11, 6, 15, 12, 9);

describe('snapshot file names (D69)', () => {
  it('names a zip by site, local date and time, kind, version and description', () => {
    const name = snapshotFileName({ siteId: 'jane-doe', kind: 'published', commit: '3F2A9C1B44AA', description: 'Added the page "Events" (/events)', at: AT });

    expect(name).toBe('jane-doe_2026-12-06_151209_published_3f2a9c1b_added-the-page-events-events.zip');
  });

  it('keeps long descriptions short and never ends the slug with a dash', () => {
    const name = snapshotFileName({ siteId: 'a', kind: 'daily', commit: '0123456789', description: `${'word '.repeat(20)}end`, at: AT });

    expect(name).toMatch(/^a_2026-12-06_151209_daily_01234567_(word-){7}word\.zip$/);
  });

  it('parses what it writes', () => {
    const name = snapshotFileName({ siteId: 'sunrise-yoga', kind: 'manual', commit: 'abcdef0123', description: 'Changed the colours', at: AT });

    expect(parseSnapshotFileName(name)).toEqual({ fileName: name, siteId: 'sunrise-yoga', day: '2026-12-06', time: '151209', kind: 'manual', commit: 'abcdef01', slug: 'changed-the-colours' });
  });

  it('still reads names written by v0.8.0 (minutes, no seconds)', () => {
    expect(parseSnapshotFileName('jane_2026-12-06_1512_daily_3f2a9c1b_x.zip')?.time).toBe('1512');
  });

  it.each([
    'notes.txt',
    'jane_2026-12-06_15120_daily_3f2a9c1b_x.zip',
    'jane_2026-12-06_1512_published_3f2a9c1b.zip',
    'jane_2026-12-06_1512_weekly_3f2a9c1b_x.zip',
    'jane_2026-12-6_1512_daily_3f2a9c1b_x.zip',
    'jane_2026-12-06_1512_daily_3F2A9C1B_x.zip',
    'jane_2026-12-06_1512_daily_3f2a9c1b_x_y.zip',
    'jane_2026-12-06_1512_daily_3f2a9c1b_x.zip.partial',
  ])('ignores %s (not a snapshot this plugin wrote)', (name) => {
    expect(parseSnapshotFileName(name)).toBeUndefined();
  });

  it('uses the local date and time and counts calendar days', () => {
    expect(localStamp(new Date(2026, 0, 5, 7, 3, 4))).toEqual({ day: '2026-01-05', time: '070304' });
    expect(daysBetween('2026-09-14', '2026-12-13')).toBe(90);
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
  });
});
