import { constants, existsSync } from 'node:fs';
import { copyFile, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { StarterTemplateMissingError, TemplateConflictError } from './errors.js';

/** Never copied: installed packages and build output, should they exist in a developer's checkout. */
const SKIPPED_TEMPLATE_ENTRIES = new Set(['node_modules', 'dist', '.astro', '.wrangler', '.DS_Store']);

/** Every file of the starter template, as paths relative to the template folder. */
export async function listTemplateFiles(templatePath: string): Promise<string[]> {
  try {
    return await listFilesBelow(templatePath, '');
  } catch (error) {
    throw new StarterTemplateMissingError(templatePath, error);
  }
}

async function listFilesBelow(root: string, relativeFolder: string): Promise<string[]> {
  const entries = await readdir(path.join(root, relativeFolder), { withFileTypes: true });
  const kept = entries.filter((entry) => !SKIPPED_TEMPLATE_ENTRIES.has(entry.name));
  const nested = await Promise.all(kept.map((entry) => {
    const relativePath = path.join(relativeFolder, entry.name);
    return entry.isDirectory() ? listFilesBelow(root, relativePath) : Promise.resolve(entry.isFile() ? [relativePath] : []);
  }));
  return nested.flat().sort();
}

/** Refuses before copying anything when any of these files already exists in the site folder. */
export function assertNoExistingFiles(folder: string, relativePaths: readonly string[]): void {
  const conflicts = relativePaths.filter((relativePath) => existsSync(path.join(folder, relativePath)));
  if (conflicts.length > 0) {
    throw new TemplateConflictError(folder, conflicts);
  }
}

/** Copies the files one by one; COPYFILE_EXCL makes sure nothing that appeared meanwhile is overwritten. */
export async function copyTemplateFiles(templatePath: string, folder: string, relativePaths: readonly string[]): Promise<void> {
  for (const relativePath of relativePaths) {
    const target = path.join(folder, relativePath);
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(path.join(templatePath, relativePath), target, constants.COPYFILE_EXCL);
  }
}
