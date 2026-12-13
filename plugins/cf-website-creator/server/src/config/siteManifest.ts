import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { ManifestInvalidError, ManifestUnreadableError } from './errors.js';
import { SITE_ID_PATTERN } from './siteId.js';

export const MANIFEST_FILE_NAME = 'site.manifest.json';

/** Marks a folder as a managed site (09 §1). Holds no secrets. */
const SiteManifestSchema = z.object({
  siteId: z.string().regex(SITE_ID_PATTERN),
  displayName: z.string().min(1),
  templateVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  createdAt: z.iso.date(),
  deployMode: z.enum(['direct', 'git']),
  activeTheme: z.string().min(1),
});

export type SiteManifest = z.infer<typeof SiteManifestSchema>;

export function manifestPath(siteFolder: string): string {
  return path.join(siteFolder, MANIFEST_FILE_NAME);
}

export function hasSiteManifest(siteFolder: string): boolean {
  return existsSync(manifestPath(siteFolder));
}

export async function readSiteManifest(siteFolder: string): Promise<SiteManifest> {
  const filePath = manifestPath(siteFolder);
  const result = SiteManifestSchema.safeParse(parseManifestJson(await readManifestText(filePath), filePath));
  if (!result.success) {
    const fields = result.error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`);
    throw new ManifestInvalidError(filePath, fields);
  }
  return result.data;
}

async function readManifestText(filePath: string): Promise<string> {
  try {
    return await readFile(filePath, 'utf8');
  } catch (error) {
    throw new ManifestUnreadableError(filePath, error);
  }
}

function parseManifestJson(text: string, filePath: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new ManifestInvalidError(filePath, ['not valid JSON']);
    }
    throw error;
  }
}
