import type { Dirent } from 'node:fs';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { hasErrorCode } from '../errors/siteError.js';

export const PAGES_RELATIVE_PATH = path.join('src', 'content', 'pages');

/** One page of the site: its address and its Markdown file (relative to the site folder). */
export interface SitePageFile {
  path: string;
  file: string;
}

/** Every page file under src/content/pages, sorted by address. */
export async function listSitePages(folder: string): Promise<SitePageFile[]> {
  const files = await listMarkdownFiles(path.join(folder, PAGES_RELATIVE_PATH), '');
  return files
    .map((file) => ({ path: pagePathOfFile(file), file: path.join(PAGES_RELATIVE_PATH, file) }))
    .sort((first, second) => first.path.localeCompare(second.path));
}

/** workshops/spring-retreat.md → /workshops/spring-retreat; index.md → / (like the template's loader). */
export function pagePathOfFile(relativeFile: string): string {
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
