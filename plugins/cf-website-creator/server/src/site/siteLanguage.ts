import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { hasErrorCode } from '../errors/siteError.js';
import { InvalidSiteLanguageError } from './errors.js';

export const DEFAULT_SITE_LANGUAGE = 'en';
/** Where the website's language lives (the template reads it for <html lang> and its built-in text). */
export const SITE_DATA_RELATIVE_PATH = path.join('src', 'data', 'site.json');

/** The languages the starter text (menus, placeholder pages) comes in; any other language gets English starter text. */
export const STARTER_TEXT_LANGUAGES = ['en', 'de'] as const;
export type StarterTextLanguage = (typeof STARTER_TEXT_LANGUAGES)[number];

const LANGUAGE_TAG_PATTERN = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i;

/** A BCP 47 language tag such as en, de or de-CH (default en): language part lower case, the rest as given. */
export function siteLanguageFrom(input: string | undefined): string {
  const language = input?.trim() ?? DEFAULT_SITE_LANGUAGE;
  if (!LANGUAGE_TAG_PATTERN.test(language)) {
    throw new InvalidSiteLanguageError(language);
  }
  const [primary = DEFAULT_SITE_LANGUAGE, ...rest] = language.split('-');
  return [primary.toLowerCase(), ...rest].join('-');
}

/** de and de-CH get German starter text; everything else English. */
export function starterTextLanguage(language: string): StarterTextLanguage {
  const primary = language.split('-')[0]?.toLowerCase();
  return STARTER_TEXT_LANGUAGES.find((candidate) => candidate === primary) ?? DEFAULT_SITE_LANGUAGE;
}

/** The language in a site's src/data/site.json; English when the file or the value is missing or unusable. */
export async function readSiteLanguage(siteFolder: string): Promise<string> {
  try {
    const data = JSON.parse(await readFile(path.join(siteFolder, SITE_DATA_RELATIVE_PATH), 'utf8')) as { language?: unknown };
    return typeof data.language === 'string' ? siteLanguageFrom(data.language) : DEFAULT_SITE_LANGUAGE;
  } catch (error) {
    if (hasErrorCode(error, 'ENOENT') || error instanceof SyntaxError || error instanceof InvalidSiteLanguageError) {
      return DEFAULT_SITE_LANGUAGE;
    }
    throw error;
  }
}
