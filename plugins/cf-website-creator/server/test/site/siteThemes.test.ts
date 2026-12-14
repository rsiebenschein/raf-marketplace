import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readSiteManifest } from '../../src/config/siteManifest.js';
import { PageStillInMenuError, SiteFileContentInvalidError, UnknownThemeError, UnsafeThemeValueError } from '../../src/site/errors.js';
import { assertDeletionKeepsMenu, assertSiteFileContentAllowed } from '../../src/site/siteFileRules.js';
import { listThemes, readSiteThemes, setTheme } from '../../src/site/siteThemes.js';
import { createEditingSite } from '../helpers/editingSite.js';
import { PLUGIN_ROOT } from '../paths.js';
import { TempFolders } from '../helpers/tempFolders.js';

describe('themes: list_themes / set_theme (08, D45, D47)', () => {
  const temp = new TempFolders();
  let folder: string;

  beforeEach(async () => {
    ({ folder } = await createEditingSite(temp, { github: false }));
  });
  afterEach(() => temp.removeAll());

  it('lists the site looks with the active one marked', async () => {
    const overview = await listThemes(folder, PLUGIN_ROOT);
    expect(overview.active).toBe('classic');
    expect(overview.siteThemes.map((theme) => [theme.id, theme.active])).toEqual([['classic', true], ['garden', false], ['studio', false]]);
    expect(overview.moreThemes.map((theme) => theme.id)).toEqual(['coast', 'elegant', 'sunny', 'heritage', 'blossom', 'minimal', 'night']);
  });

  it('switches the look with overrides, prunes the others and syncs the manifest', async () => {
    const change = await setTheme(folder, PLUGIN_ROOT, { theme: 'garden', layout: { header: 'centered' }, tokens: { primary: '#2f5a43' }, pruneOthers: true });
    expect(change).toEqual({ active: 'garden', name: 'Garden', addedFromLibrary: false, changedSettings: ['primary', 'layout.header'], removedThemes: ['Classic', 'Studio'] });
    const themes = await readSiteThemes(folder);
    expect(themes.active).toBe('garden');
    expect(themes.themes).toHaveLength(1);
    expect(themes.themes[0]?.tokens.primary).toBe('#2f5a43');
    expect(themes.themes[0]?.layout.header).toBe('centered');
    expect((await readSiteManifest(folder)).activeTheme).toBe('garden');
  });

  it('adds a library look the site no longer has', async () => {
    await setTheme(folder, PLUGIN_ROOT, { theme: 'garden', pruneOthers: true });
    const change = await setTheme(folder, PLUGIN_ROOT, { theme: 'studio' });
    expect(change.addedFromLibrary).toBe(true);
    expect((await readSiteThemes(folder)).themes.map((theme) => theme.id)).toEqual(['garden', 'studio']);
  });

  it('refuses unknown looks, unknown settings and values that could break out of the CSS', async () => {
    await expect(setTheme(folder, PLUGIN_ROOT, { theme: 'neon' })).rejects.toBeInstanceOf(UnknownThemeError);
    const unsafeTokenSets: Record<string, string>[] = [{ primary: 'red;} body{display:none' }, { primary: '</style><script>' }, { bg: 'url(https://evil.example/x.png)' }, { glow: '#fff' }];
    for (const tokens of unsafeTokenSets) {
      await expect(setTheme(folder, PLUGIN_ROOT, { theme: 'garden', tokens }), JSON.stringify(tokens)).rejects.toBeInstanceOf(UnsafeThemeValueError);
    }
    expect((await readSiteThemes(folder)).active).toBe('classic');
  });
});

describe('content rules for write_file / edit_file / delete_file', () => {
  const temp = new TempFolders();
  afterEach(() => temp.removeAll());

  it('checks pages, the menu, themes.json and JSON settings like the build would', () => {
    expect(() => { assertSiteFileContentAllowed('src/content/pages/a.md', '---\ntitle: A\n---\n\n<script>x</script>'); }).toThrow();
    expect(() => { assertSiteFileContentAllowed('src\\content\\pages\\a.md', '---\ntitle: A\n---\n\nFine'); }).not.toThrow();
    expect(() => { assertSiteFileContentAllowed('src/data/navigation.json', '{"items":[{"title":"S","type":"section","children":[]}]}'); }).toThrow(SiteFileContentInvalidError);
    expect(() => { assertSiteFileContentAllowed('src/data/themes.json', '{"active":"x","themes":[]}'); }).toThrow(SiteFileContentInvalidError);
    expect(() => { assertSiteFileContentAllowed('src/data/site.json', '{ nope'); }).toThrow(SiteFileContentInvalidError);
    expect(() => { assertSiteFileContentAllowed('wrangler.jsonc', '{ // comment\n "name": "x", }'); }).not.toThrow();
    expect(() => { assertSiteFileContentAllowed('src/styles/global.css', 'anything'); }).not.toThrow();
  });

  it('refuses deleting the file of a page the menu links to', async () => {
    const { folder } = await createEditingSite(temp, { github: false });
    await expect(assertDeletionKeepsMenu(folder, 'src/content/pages/about.md')).rejects.toBeInstanceOf(PageStillInMenuError);
    await expect(assertDeletionKeepsMenu(folder, 'public/images/placeholder-1.svg')).resolves.toBeUndefined();
  });
});
