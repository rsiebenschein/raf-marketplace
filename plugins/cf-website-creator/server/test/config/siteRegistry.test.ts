import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { InvalidSiteIdError, RegistryCorruptError, SiteNotFoundError } from '../../src/config/errors.js';
import { registryFilePath } from '../../src/config/locations.js';
import { findRegisteredSite, isRegisteredAt, readSiteRegistry, registerSite } from '../../src/config/siteRegistry.js';
import { FIXED_NOW, TempFolders, testLocations, writeFiles } from '../helpers/tempFolders.js';

describe('site registry (sites.json)', () => {
  const temp = new TempFolders();
  afterEach(() => temp.removeAll());

  it('is empty when sites.json does not exist yet', async () => {
    expect(await readSiteRegistry(testLocations(await temp.create()))).toEqual({ version: 1, sites: [] });
  });

  it('registers a site, creating the config folder, and finds it again', async () => {
    const locations = testLocations(path.join(await temp.create(), 'nested', '.cf-website-creator'));
    await registerSite(locations, { siteId: 'jane-doe', displayName: 'Jane Doe', folder: '/Users/jane/Site' }, FIXED_NOW);
    expect(await findRegisteredSite(locations, 'jane-doe')).toEqual({
      siteId: 'jane-doe', displayName: 'Jane Doe', folder: '/Users/jane/Site', registeredAt: FIXED_NOW.toISOString(),
    });
  });

  it('updates an existing entry in place, keeping its first registration time', async () => {
    const locations = testLocations(await temp.create());
    await registerSite(locations, { siteId: 'jane-doe', displayName: 'Jane', folder: '/old' }, FIXED_NOW);
    await registerSite(locations, { siteId: 'jane-doe', displayName: 'Jane Doe', folder: '/new' }, new Date('2027-01-01T00:00:00Z'));
    const { sites } = await readSiteRegistry(locations);
    expect(sites).toEqual([{ siteId: 'jane-doe', displayName: 'Jane Doe', folder: '/new', registeredAt: FIXED_NOW.toISOString() }]);
  });

  it('stores Windows folders with drive letters unchanged', async () => {
    const locations = testLocations(await temp.create());
    await registerSite(locations, { siteId: 'mom', displayName: 'Mom', folder: 'C:\\Users\\jane\\Website' }, FIXED_NOW);
    const raw = JSON.parse(await readFile(registryFilePath(locations), 'utf8')) as { sites: { folder: string }[] };
    expect(raw.sites[0]?.folder).toBe('C:\\Users\\jane\\Website');
  });

  it('throws SiteNotFoundError for an unknown id and InvalidSiteIdError for a bad one', async () => {
    const locations = testLocations(await temp.create());
    await expect(findRegisteredSite(locations, 'nobody')).rejects.toBeInstanceOf(SiteNotFoundError);
    await expect(findRegisteredSite(locations, 'Bad Id')).rejects.toBeInstanceOf(InvalidSiteIdError);
  });

  it('throws RegistryCorruptError for invalid JSON or an unexpected shape, and leaves the file alone', async () => {
    const notJson = await temp.create();
    const wrongShape = await temp.create();
    await writeFiles(notJson, { 'sites.json': '{ not json' });
    await writeFiles(wrongShape, { 'sites.json': JSON.stringify({ version: 1, sites: [{ siteId: 'x' }] }) });
    await expect(readSiteRegistry(testLocations(notJson))).rejects.toBeInstanceOf(RegistryCorruptError);
    await expect(registerSite(testLocations(wrongShape), { siteId: 'a', displayName: 'A', folder: '/a' })).rejects.toBeInstanceOf(RegistryCorruptError);
    expect(await readFile(path.join(notJson, 'sites.json'), 'utf8')).toBe('{ not json');
  });

  it('recognizes an unchanged registration, comparing folders as paths', () => {
    const registry = { version: 1 as const, sites: [{ siteId: 'a', displayName: 'A', folder: '/sites/a/', registeredAt: FIXED_NOW.toISOString() }] };
    expect(isRegisteredAt(registry, { siteId: 'a', displayName: 'A', folder: '/sites/a' })).toBe(true);
    expect(isRegisteredAt(registry, { siteId: 'a', displayName: 'A', folder: '/sites/b' })).toBe(false);
  });
});
