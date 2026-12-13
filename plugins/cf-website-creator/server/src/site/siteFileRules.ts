import { NAVIGATION_RELATIVE_PATH } from '../config/siteLayout.js';
import { MANIFEST_FILE_NAME } from '../config/siteManifest.js';
import path from 'node:path';
import { PageStillInMenuError, SiteFileContentInvalidError } from './errors.js';
import { parseJsonc } from './jsonc.js';
import { menuPlacementOf } from './menuEdits.js';
import { menuProblems, NavigationSchema } from './navigation.js';
import { parsePageDocument } from './pageFile.js';
import { pagePathOfFile } from './sitePages.js';
import { loadSiteStructure } from './siteStructure.js';
import { unsafeTokenNames } from './siteThemes.js';
import { THEMES_RELATIVE_PATH, ThemesFileSchema } from './themeLibrary.js';

type ContentRule = (relativePath: string, text: string) => void;

const portable = (relativePath: string): string => relativePath.split('\\').join('/');

/**
 * The general file tools keep the same guarantees as the structured ones: a page, the menu or the
 * looks file that the build would reject is refused before it is written.
 */
export function assertSiteFileContentAllowed(relativePath: string, text: string): void {
  const rule = contentRuleFor(portable(relativePath));
  rule?.(relativePath, text);
}

function contentRuleFor(relativePath: string): ContentRule | undefined {
  if (/^src\/content\/pages\/.+\.md$/.test(relativePath)) {
    return (file, text) => void parsePageDocument(file, text);
  }
  const rules: Record<string, ContentRule> = {
    [portable(NAVIGATION_RELATIVE_PATH)]: assertValidMenuText,
    [portable(THEMES_RELATIVE_PATH)]: assertValidThemesText,
    [MANIFEST_FILE_NAME]: (file, text) => void parseJsonOrRefuse(file, text),
    'wrangler.jsonc': assertValidJsoncText,
  };
  return rules[relativePath] ?? (relativePath.endsWith('.json') ? (file, text) => void parseJsonOrRefuse(file, text) : undefined);
}

function assertValidMenuText(relativePath: string, text: string): void {
  const parsed = NavigationSchema.safeParse(parseJsonOrRefuse(relativePath, text));
  const problems = parsed.success ? menuProblems(parsed.data) : ['items need a title and a type (page, external or section)'];
  if (problems.length > 0) {
    throw new SiteFileContentInvalidError(relativePath, problems.join('; '));
  }
}

function assertValidThemesText(relativePath: string, text: string): void {
  const parsed = ThemesFileSchema.safeParse(parseJsonOrRefuse(relativePath, text));
  if (!parsed.success) {
    throw new SiteFileContentInvalidError(relativePath, 'each look needs an id, name, description, fonts, tokens and layout');
  }
  if (!parsed.data.themes.some((theme) => theme.id === parsed.data.active)) {
    throw new SiteFileContentInvalidError(relativePath, `the active look "${parsed.data.active}" is not in the list`);
  }
  const unsafe = parsed.data.themes.flatMap((theme) => unsafeTokenNames(theme.tokens));
  if (unsafe.length > 0) {
    throw new SiteFileContentInvalidError(relativePath, `these look settings have values that aren't plain colors, sizes or fonts: ${unsafe.join(', ')}`);
  }
}

function assertValidJsoncText(relativePath: string, text: string): void {
  try {
    parseJsonc(text);
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new SiteFileContentInvalidError(relativePath, 'it is not valid JSON');
    }
    throw error;
  }
}

function parseJsonOrRefuse(relativePath: string, text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new SiteFileContentInvalidError(relativePath, 'it is not valid JSON');
    }
    throw error;
  }
}

/** delete_file may not remove a page the menu links to: the build would stop (D49). */
export async function assertDeletionKeepsMenu(folder: string, relativePath: string): Promise<void> {
  const match = /^src\/content\/pages\/(.+\.md)$/.exec(portable(relativePath));
  if (match?.[1] === undefined) {
    return;
  }
  const pagePath = pagePathOfFile(match[1].split('/').join(path.sep));
  const { navigation } = await loadSiteStructure(folder);
  if (menuPlacementOf(navigation, pagePath) !== undefined) {
    throw new PageStillInMenuError(pagePath);
  }
}
