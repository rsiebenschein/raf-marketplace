import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { hasErrorCode } from '../errors/siteError.js';
import { listSitePages } from '../site/sitePages.js';
import { THEMES_RELATIVE_PATH } from '../site/themeLibrary.js';

const PLACEHOLDER_FLAG = /^---\r?\n[\s\S]*?^placeholder:\s*true\s*$[\s\S]*?^---/m;

/** Names of the looks in src/data/themes.json; undefined when the site has none or it can't be read. */
export async function readAvailableThemeNames(folder: string): Promise<string[] | undefined> {
  const text = await readOptionalText(path.join(folder, THEMES_RELATIVE_PATH));
  try {
    const data = text === undefined ? undefined : JSON.parse(text) as { themes?: { name?: unknown }[] };
    const names = data?.themes?.map((theme) => theme.name).filter((name): name is string => typeof name === 'string');
    return names?.length ? names : undefined;
  } catch (error) {
    if (error instanceof SyntaxError) {
      return undefined;
    }
    throw error;
  }
}

/** Addresses of pages whose front matter still says placeholder: true (starter text). */
export async function findPlaceholderPagePaths(folder: string): Promise<string[]> {
  const pages = await listSitePages(folder);
  const flagged = await Promise.all(pages.map(async (page) => {
    const text = await readFile(path.join(folder, page.file), 'utf8');
    return PLACEHOLDER_FLAG.test(text) ? [page.path] : [];
  }));
  return flagged.flat().sort();
}

async function readOptionalText(filePath: string): Promise<string | undefined> {
  try {
    return await readFile(filePath, 'utf8');
  } catch (error) {
    if (hasErrorCode(error, 'ENOENT')) {
      return undefined;
    }
    throw error;
  }
}
