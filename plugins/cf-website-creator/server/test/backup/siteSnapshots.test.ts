import { existsSync } from 'node:fs';
import { readdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackupFolderNotSetError, BackupFolderUnavailableError } from '../../src/backup/errors.js';
import { removeExpiredDailySnapshots } from '../../src/backup/snapshotFolder.js';
import { localStamp } from '../../src/backup/snapshotNames.js';
import { dailySnapshotIfDue, snapshotQuietly, takeSnapshot, type SnapshotSite } from '../../src/backup/siteSnapshots.js';
import { requireEditableSite, saveSiteChange } from '../../src/history/siteChange.js';
import { addPage } from '../../src/site/pageOperations.js';
import { createEditingSite, type EditingSiteFixture } from '../helpers/editingSite.js';
import { FIXED_NOW, TempFolders, writeFiles } from '../helpers/tempFolders.js';
import { zipEntryNames } from '../helpers/zipEntries.js';

const TODAY = localStamp(FIXED_NOW).day;

function daysBefore(days: number): string {
  return localStamp(new Date(FIXED_NOW.getTime() - days * 86_400_000)).day;
}

async function snapshotFiles(fixture: EditingSiteFixture): Promise<string[]> {
  const folder = path.join(fixture.backupFolder, 'snapshots');
  return existsSync(folder) ? (await readdir(folder)).sort() : [];
}

async function setBackupDir(fixture: EditingSiteFixture, value: string): Promise<void> {
  const envPath = path.join(fixture.dependencies.locations.configHome, 'sites', 'sunrise-yoga.env');
  await writeFile(envPath, (await readFile(envPath, 'utf8')).replace(/^BACKUP_DIR=.*$/m, `BACKUP_DIR=${value}`), 'utf8');
}

describe('zip snapshots in the backup folder (04, D69)', () => {
  const temp = new TempFolders();
  let fixture: EditingSiteFixture;
  let site: SnapshotSite;

  beforeEach(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fixture = await createEditingSite(temp);
    site = { folder: fixture.folder, siteId: 'sunrise-yoga' };
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await temp.removeAll();
  });

  it('zips exactly the latest saved version under the site id, written in one piece', async () => {
    const snapshot = await takeSnapshot(site, 'manual', fixture.dependencies);

    expect(path.basename(snapshot.file)).toMatch(new RegExp(`^sunrise-yoga_${TODAY}_\\d{4}_manual_[0-9a-f]{8}_created-the-website\\.zip$`));
    expect(snapshot).toMatchObject({ description: 'Created the website', alreadyThere: false, removedOld: [], keepDays: 90 });
    const entries = await zipEntryNames(snapshot.file);
    expect(entries).toContain('sunrise-yoga/package.json');
    expect(entries).toContain('sunrise-yoga/src/content/pages/about.md');
    expect(entries.every((entry) => entry.startsWith('sunrise-yoga/') && !/(^|\/)(\.git|node_modules|dist)\//.test(entry))).toBe(true);
    expect(await snapshotFiles(fixture)).toEqual([path.basename(snapshot.file)]);
  });

  it('writes nothing new for the same version in the same minute', async () => {
    await takeSnapshot(site, 'manual', fixture.dependencies);
    const again = await takeSnapshot(site, 'manual', fixture.dependencies);

    expect(again.alreadyThere).toBe(true);
    expect(await snapshotFiles(fixture)).toHaveLength(1);
  });

  it('removes only daily copies older than BACKUP_KEEP_DAYS, never live or requested ones or other sites\' copies', async () => {
    const old = daysBefore(120);
    const kept = [`sunrise-yoga_${old}_0900_published_11111111_went-live.zip`, `sunrise-yoga_${old}_0900_manual_22222222_on-request.zip`, `sunrise-yoga_${daysBefore(30)}_0900_daily_33333333_recent.zip`, `other-site_${old}_0900_daily_44444444_not-ours.zip`, 'notes.txt'];
    const expired = `sunrise-yoga_${old}_0800_daily_55555555_old.zip`;
    await writeFiles(path.join(fixture.backupFolder, 'snapshots'), Object.fromEntries([...kept, expired].map((name) => [name, 'x'])));

    const snapshot = await takeSnapshot(site, 'published', fixture.dependencies);

    expect(snapshot.removedOld).toEqual([expired]);
    expect(await snapshotFiles(fixture)).toEqual([...kept, path.basename(snapshot.file)].sort());
  });

  it('never removes the newest copy, however old', async () => {
    const snapshots = path.join(fixture.backupFolder, 'snapshots');
    await writeFiles(snapshots, { [`sunrise-yoga_${daysBefore(400)}_0900_daily_55555555_old.zip`]: 'x' });

    expect(await removeExpiredDailySnapshots(snapshots, 'sunrise-yoga', { today: TODAY, keepDays: 90 })).toEqual([]);
  });

  it('makes a daily copy only when today has none and the newest holds another version', async () => {
    const first = await dailySnapshotIfDue(site, fixture.dependencies);
    const second = await dailySnapshotIfDue(site, fixture.dependencies);

    expect(first).toMatchObject({ status: 'saved', snapshot: { description: 'Created the website' } });
    expect(second).toEqual({ status: 'not-due' });
  });

  it('skips the daily copy when an older copy already holds the same version', async () => {
    const manual = await takeSnapshot(site, 'manual', fixture.dependencies);
    await rename(manual.file, path.join(path.dirname(manual.file), path.basename(manual.file).replace(TODAY, daysBefore(1))));

    expect(await dailySnapshotIfDue(site, fixture.dependencies)).toEqual({ status: 'not-due' });
  });

  it('reports a missing BACKUP_DIR as not configured, and throws for backup_now', async () => {
    await setBackupDir(fixture, '');

    expect(await dailySnapshotIfDue(site, fixture.dependencies)).toEqual({ status: 'not-configured' });
    await expect(takeSnapshot(site, 'manual', fixture.dependencies)).rejects.toBeInstanceOf(BackupFolderNotSetError);
  });

  it('never recreates a backup folder that is gone (Drive not running): a plain failure note instead', async () => {
    const gone = path.join(fixture.backupFolder, 'Google Drive not mounted');
    await setBackupDir(fixture, gone);

    await expect(takeSnapshot(site, 'manual', fixture.dependencies)).rejects.toBeInstanceOf(BackupFolderUnavailableError);
    const outcome = await snapshotQuietly(site, 'published', fixture.dependencies);
    expect(outcome).toMatchObject({ status: 'failed', message: expect.stringContaining('Google Drive for desktop') as string });
    expect(existsSync(gone)).toBe(false);
  });

  it('saveSiteChange makes the day\'s first daily copy after the change', async () => {
    const editable = await requireEditableSite(fixture.folder);
    const change = () => saveSiteChange(editable, { apply: () => addPage(editable.folder, { title: `Events ${String(Math.random())}` }), describe: () => 'Added a page' }, fixture.dependencies);

    const { saved: first } = await change();
    const { saved: second } = await change();

    expect(first.snapshot).toMatchObject({ status: 'saved', snapshot: { description: 'Added a page' } });
    expect(first.snapshot.status === 'saved' && first.version.startsWith(first.snapshot.snapshot.version)).toBe(true);
    expect(second.snapshot).toEqual({ status: 'not-due' });
  });
});
