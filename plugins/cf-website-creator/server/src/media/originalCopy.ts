import { existsSync } from 'node:fs';
import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import type { ConfigLocations } from '../config/locations.js';
import { readSiteEnvValues, usableEnvValue } from '../config/siteEnvValues.js';
import { slugFromTitle } from '../site/slugs.js';

export const ORIGINALS_FOLDER_NAME = 'originals';

/**
 * The untouched original goes to BACKUP_DIR/originals, never into the site's history (12, step 9).
 * Returns where it went, or undefined when no backup folder is set up (it then stays where it was).
 */
export async function keepOriginalInBackups(source: string, siteId: string, locations: ConfigLocations, today: string): Promise<string | undefined> {
  const values = await readSiteEnvValues(locations, siteId);
  const backupDir = values === undefined ? undefined : usableEnvValue(values, 'BACKUP_DIR');
  if (backupDir === undefined || !existsSync(backupDir)) {
    return undefined;
  }
  const folder = path.join(backupDir, ORIGINALS_FOLDER_NAME);
  await mkdir(folder, { recursive: true });
  const target = freeFileName(folder, `${today}-${safeBaseName(source)}`, path.extname(source).toLowerCase());
  await copyFile(source, target);
  return target;
}

function safeBaseName(source: string): string {
  return slugFromTitle(path.basename(source, path.extname(source)));
}

function freeFileName(folder: string, stem: string, extension: string): string {
  let candidate = path.join(folder, `${stem}${extension}`);
  for (let suffix = 2; existsSync(candidate); suffix += 1) {
    candidate = path.join(folder, `${stem}-${String(suffix)}${extension}`);
  }
  return candidate;
}
