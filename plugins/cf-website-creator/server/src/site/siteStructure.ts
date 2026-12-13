import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NAVIGATION_RELATIVE_PATH } from '../config/siteLayout.js';
import { hasErrorCode } from '../errors/siteError.js';
import { readSiteTextFile, writeSiteTextFile } from '../sandbox/siteTextFiles.js';
import { MenuFileInvalidError, MenuInvalidError, PageNotFoundError } from './errors.js';
import { assertValidMenu } from './menuEdits.js';
import { menuPagePaths, NavigationSchema, type Navigation } from './navigation.js';
import { parsePageDocument, renderPageDocument, type PageDocument } from './pageFile.js';
import { applyPathChanges, parseRedirects, renderRedirects, type PathChange } from './redirects.js';
import { listSitePages, type SitePageFile } from './sitePages.js';

export const REDIRECTS_RELATIVE_PATH = path.join('public', '_redirects');

/** The menu and every page file of a site, as the navigation tools see them. */
export interface SiteStructure {
  folder: string;
  navigation: Navigation;
  pages: SitePageFile[];
}

export async function loadSiteStructure(folder: string): Promise<SiteStructure> {
  const [navigation, pages] = await Promise.all([readNavigationFile(folder), listSitePages(folder)]);
  return { folder, navigation, pages };
}

async function readNavigationFile(folder: string): Promise<Navigation> {
  const { text } = await readSiteTextFile(folder, NAVIGATION_RELATIVE_PATH);
  const parsed = NavigationSchema.safeParse(parseJsonForMenu(text));
  if (!parsed.success) {
    throw new MenuFileInvalidError(NAVIGATION_RELATIVE_PATH, parsed.error.message);
  }
  return parsed.data;
}

function parseJsonForMenu(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new MenuFileInvalidError(NAVIGATION_RELATIVE_PATH, error.message);
    }
    throw error;
  }
}

/** "about", "/about/", "/About" → /about; "" → /. */
export function normalizePagePath(input: string): string {
  const trimmed = input.trim().replace(/^\/+|\/+$/g, '').toLowerCase();
  return `/${trimmed}`;
}

export function requirePage(structure: SiteStructure, pagePath: string): SitePageFile {
  const wanted = normalizePagePath(pagePath);
  const page = structure.pages.find((candidate) => candidate.path === wanted);
  if (page === undefined) {
    throw new PageNotFoundError(wanted, structure.pages.map((candidate) => candidate.path));
  }
  return page;
}

export async function readPage(folder: string, page: SitePageFile): Promise<PageDocument> {
  const { relative, text } = await readSiteTextFile(folder, page.file);
  return parsePageDocument(relative, text);
}

export async function savePage(folder: string, relativeFile: string, page: PageDocument): Promise<void> {
  await writeSiteTextFile(folder, relativeFile, renderPageDocument(relativeFile, page));
}

/** Writes the menu after the same checks the build makes: menu rules, and a page for every link. */
export async function saveNavigation(folder: string, navigation: Navigation, pagePaths: readonly string[]): Promise<void> {
  assertValidMenu(navigation);
  const known = new Set(pagePaths);
  const missing = menuPagePaths(navigation).filter((pagePath) => !known.has(pagePath));
  if (missing.length > 0) {
    throw new MenuInvalidError(missing.map((pagePath) => `the menu links to ${pagePath}, which has no page`));
  }
  await writeSiteTextFile(folder, NAVIGATION_RELATIVE_PATH, `${JSON.stringify(navigation, null, 2)}\n`);
}

/** Adds 301s for moved pages (D49) and drops rules that would hide a page now living at their old address. */
export async function updateRedirects(folder: string, changes: readonly PathChange[], newPagePaths: readonly string[] = []): Promise<void> {
  const current = parseRedirects(await readRedirectsText(folder));
  const updated = applyPathChanges(current, changes).filter((rule) => !newPagePaths.includes(rule.from));
  await writeSiteTextFile(folder, REDIRECTS_RELATIVE_PATH, renderRedirects(updated));
}

async function readRedirectsText(folder: string): Promise<string> {
  try {
    return await readFile(path.join(folder, REDIRECTS_RELATIVE_PATH), 'utf8');
  } catch (error) {
    if (hasErrorCode(error, 'ENOENT')) {
      return '';
    }
    throw error;
  }
}
