import type { Dirent } from 'node:fs';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { hasErrorCode } from '../errors/siteError.js';

export type WebsiteGenerator = 'astro' | 'eleventy' | 'hugo' | 'jekyll' | 'next' | 'gatsby' | 'html';

const GENERATOR_MARKER_FILES: readonly { generator: WebsiteGenerator; fileNames: readonly string[] }[] = [
  { generator: 'astro', fileNames: ['astro.config.mjs', 'astro.config.js', 'astro.config.ts', 'astro.config.mts', 'astro.config.cjs'] },
  { generator: 'eleventy', fileNames: ['eleventy.config.js', 'eleventy.config.mjs', 'eleventy.config.cjs', '.eleventy.js'] },
  { generator: 'hugo', fileNames: ['hugo.toml', 'hugo.yaml', 'hugo.json'] },
  { generator: 'jekyll', fileNames: ['_config.yml', '_config.yaml'] },
  { generator: 'next', fileNames: ['next.config.js', 'next.config.mjs', 'next.config.ts'] },
  { generator: 'gatsby', fileNames: ['gatsby-config.js', 'gatsby-config.ts'] },
];

/** Entries operating systems create on their own: they don't make a folder "not empty". */
const SYSTEM_ENTRY_NAMES = new Set(['.git', '.DS_Store', '.localized', 'Thumbs.db', 'desktop.ini']);
const SKIPPED_FOLDER_NAMES = new Set(['node_modules', '.git']);
const HTML_EXTENSIONS = new Set(['.html', '.htm']);
const HTML_SEARCH_DEPTH = 3;
export const HTML_COUNT_LIMIT = 1000;

export interface FolderContents {
  visibleEntryNames: string[];
  generator?: WebsiteGenerator;
  htmlPageCount: number;
}

export async function inspectFolderContents(folder: string): Promise<FolderContents> {
  const entries = await readdir(folder, { withFileTypes: true });
  const fileNames = new Set(entries.filter((entry) => entry.isFile()).map((entry) => entry.name));
  const htmlPageCount = await countHtmlPages(folder, entries, HTML_SEARCH_DEPTH);
  const marker = GENERATOR_MARKER_FILES.find(({ fileNames: markers }) => markers.some((name) => fileNames.has(name)));
  return {
    visibleEntryNames: visibleNames(entries),
    generator: marker?.generator ?? (htmlPageCount > 0 ? 'html' : undefined),
    htmlPageCount,
  };
}

/** Top-level entries only: used where a deep scan would be slow and pointless (home folder, drive root). */
export async function listVisibleEntryNames(folder: string): Promise<string[]> {
  return visibleNames(await readdir(folder, { withFileTypes: true }));
}

function visibleNames(entries: readonly Dirent[]): string[] {
  return entries.map((entry) => entry.name).filter((name) => !SYSTEM_ENTRY_NAMES.has(name));
}

/** Counts .html/.htm files a few levels deep. Never follows symbolic links; stops at HTML_COUNT_LIMIT. */
async function countHtmlPages(folder: string, entries: readonly Dirent[], depthLeft: number): Promise<number> {
  let count = entries.filter((entry) => entry.isFile() && HTML_EXTENSIONS.has(path.extname(entry.name).toLowerCase())).length;
  const subfolders = entries.filter((entry) => entry.isDirectory() && !SKIPPED_FOLDER_NAMES.has(entry.name));
  for (const subfolder of depthLeft > 1 ? subfolders : []) {
    if (count >= HTML_COUNT_LIMIT) {
      break;
    }
    const subfolderPath = path.join(folder, subfolder.name);
    count += await countHtmlPages(subfolderPath, await readSubfolderEntries(subfolderPath), depthLeft - 1);
  }
  return Math.min(count, HTML_COUNT_LIMIT);
}

/** A subfolder we may not read (EACCES/EPERM) counts as empty instead of failing the whole detection. */
async function readSubfolderEntries(subfolderPath: string): Promise<Dirent[]> {
  try {
    return await readdir(subfolderPath, { withFileTypes: true });
  } catch (error) {
    if (hasErrorCode(error, 'EACCES') || hasErrorCode(error, 'EPERM')) {
      return [];
    }
    throw error;
  }
}
