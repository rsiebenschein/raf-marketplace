import type { Dirent } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { hasErrorCode } from '../errors/siteError.js';
import { THEMES_RELATIVE_PATH } from '../site/themeLibrary.js';

const PAGES_RELATIVE_PATH = path.join('src', 'content', 'pages');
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
  const files = await listMarkdownFiles(path.join(folder, PAGES_RELATIVE_PATH), '');
  const flagged = await Promise.all(files.map(async (file) => {
    const text = await readFile(path.join(folder, PAGES_RELATIVE_PATH, file), 'utf8');
    return PLACEHOLDER_FLAG.test(text) ? [pagePathOfFile(file)] : [];
  }));
  return flagged.flat().sort();
}

function pagePathOfFile(relativeFile: string): string {
  const withoutExtension = relativeFile.split(path.sep).join('/').replace(/\.md$/, '').replace(/(^|\/)index$/, '');
  return `/${withoutExtension}`;
}

async function listMarkdownFiles(root: string, relativeFolder: string): Promise<string[]> {
  const entries = await readEntriesIfPresent(path.join(root, relativeFolder));
  const nested = await Promise.all(entries.map((entry) => {
    const relativePath = path.join(relativeFolder, entry.name);
    if (entry.isDirectory()) {
      return listMarkdownFiles(root, relativePath);
    }
    return Promise.resolve(entry.isFile() && entry.name.endsWith('.md') ? [relativePath] : []);
  }));
  return nested.flat();
}

async function readEntriesIfPresent(folder: string): Promise<Dirent[]> {
  try {
    return await readdir(folder, { withFileTypes: true });
  } catch (error) {
    if (hasErrorCode(error, 'ENOENT')) {
      return [];
    }
    throw error;
  }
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
