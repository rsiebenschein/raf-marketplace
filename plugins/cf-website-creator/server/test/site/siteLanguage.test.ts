import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { placeholderPage } from '../../src/deploy/versionUpload.js';
import { InvalidSiteLanguageError } from '../../src/site/errors.js';
import { readSiteLanguage, siteLanguageFrom, starterTextLanguage } from '../../src/site/siteLanguage.js';
import { TempFolders, writeFiles } from '../helpers/tempFolders.js';

describe('site language (D75)', () => {
  const temp = new TempFolders();
  afterEach(() => temp.removeAll());

  it.each([[undefined, 'en'], [' de ', 'de'], ['DE-CH', 'de-CH'], ['pt-BR', 'pt-BR'], ['gsw', 'gsw']])('%s → %s', (input, language) => {
    expect(siteLanguageFrom(input)).toBe(language);
  });

  it.each(['German', 'd', 'de_CH', 'de-', ''])('refuses %j', (input) => {
    expect(() => siteLanguageFrom(input)).toThrow(InvalidSiteLanguageError);
  });

  it('German starter text for every German variant, English for the rest', () => {
    expect(['de', 'de-AT', 'de-CH', 'fr', 'en-GB'].map(starterTextLanguage)).toEqual(['de', 'de', 'de', 'en', 'en']);
  });

  it("reads site.json's language, English when the file or value is missing or broken", async () => {
    const folder = await temp.create();
    expect(await readSiteLanguage(folder)).toBe('en');
    await writeFiles(folder, { [path.join('src', 'data', 'site.json')]: '{ "language": "de-CH" }' });
    expect(await readSiteLanguage(folder)).toBe('de-CH');
    await writeFiles(folder, { [path.join('src', 'data', 'site.json')]: '{ "language": "Deutsch" }' });
    expect(await readSiteLanguage(folder)).toBe('en');
    await writeFiles(folder, { [path.join('src', 'data', 'site.json')]: '{ broken' });
    expect(await readSiteLanguage(folder)).toBe('en');
  });

  it('the "being prepared" page speaks the site\'s language and escapes the name', () => {
    expect(placeholderPage('Mama <3', 'de-CH')).toContain('<html lang="de-CH">');
    expect(placeholderPage('Mama <3', 'de-CH')).toContain('Diese Website wird gerade vorbereitet.');
    expect(placeholderPage('Mama <3', 'de-CH')).toContain('Mama &#60;3');
    expect(placeholderPage('Sunrise Yoga')).toContain('This website is being prepared.');
  });
});
