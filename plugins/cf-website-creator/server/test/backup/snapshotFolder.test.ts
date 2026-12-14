import { afterEach, describe, expect, it } from 'vitest';
import { listSiteSnapshots } from '../../src/backup/snapshotFolder.js';
import { TempFolders, writeFiles } from '../helpers/tempFolders.js';

describe('listing a site\'s snapshots (D69, M7 manual check)', () => {
  const temp = new TempFolders();

  afterEach(async () => {
    await temp.removeAll();
  });

  it('puts the later of two copies from the same minute first, whatever their kind', async () => {
    const folder = await temp.create();
    await writeFiles(folder, {
      'shop_2026-12-14_005116_published_1d885ee1_x.zip': 'x',
      'shop_2026-12-14_005122_manual_1d885ee1_x.zip': 'x',
      'shop_2026-12-14_005059_daily_1d885ee1_x.zip': 'x',
    });

    const kinds = (await listSiteSnapshots(folder, 'shop')).map((snapshot) => snapshot.kind);

    expect(kinds).toEqual(['manual', 'published', 'daily']);
  });

  it('sorts names from v0.8.0 (minutes only) as second 00 of that minute', async () => {
    const folder = await temp.create();
    await writeFiles(folder, {
      'shop_2026-12-14_0051_published_1d885ee1_x.zip': 'x',
      'shop_2026-12-14_005030_daily_1d885ee1_x.zip': 'x',
      'shop_2026-12-14_005105_manual_1d885ee1_x.zip': 'x',
    });

    const times = (await listSiteSnapshots(folder, 'shop')).map((snapshot) => snapshot.time);

    expect(times).toEqual(['005105', '0051', '005030']);
  });
});
