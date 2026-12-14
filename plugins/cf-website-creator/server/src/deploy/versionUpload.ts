import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { z } from 'zod';
import { hasErrorCode } from '../errors/siteError.js';
import { findWranglerConfigName } from '../setup/siteFileChecks.js';
import { readSiteLanguage, starterTextLanguage, type StarterTextLanguage } from '../site/siteLanguage.js';
import { readWranglerSettings } from '../site/wranglerConfig.js';
import type { CloudflareTarget } from './deploySettings.js';
import { PLACEHOLDER_MESSAGE } from './liveHistory.js';
import { DraftUploadFailedError } from './errors.js';
import { runWrangler, type WranglerOutputEntry } from './wrangler.js';

/** Cloudflare's limit for a version message is generous; the owner reads it in the dashboard, so keep it short. */
export const VERSION_MESSAGE_LIMIT = 100;
const FALLBACK_COMPATIBILITY_DATE = '2026-12-12';

const VersionUploadEntrySchema = z.object({ type: z.literal('version-upload'), version_id: z.string(), preview_url: z.string().nullish() });

export interface UploadedVersion {
  versionId: string;
  /** Wrangler's "Version Preview URL"; undefined when Cloudflare made none. */
  previewUrl?: string;
}

export interface VersionUploadRequest {
  siteFolder: string;
  /** Full commit id the files were built from: the version tag (03). */
  commit: string;
  message: string;
}

/** wrangler versions upload: a new version that never touches the live site (03, Mode A). */
export async function uploadVersion(request: VersionUploadRequest, target: CloudflareTarget, nodeExecutable: string): Promise<UploadedVersion> {
  const args = ['versions', 'upload', '--name', target.workerName, '--message', shortMessage(request.message), '--tag', request.commit];
  const entries = await runWrangler({ siteFolder: request.siteFolder, cwd: request.siteFolder, args }, target, nodeExecutable);
  const upload = findVersionUpload(entries);
  return upload.preview_url ? { versionId: upload.version_id, previewUrl: upload.preview_url } : { versionId: upload.version_id };
}

export function shortMessage(message: string): string {
  const oneLine = message.replace(/\s+/g, ' ').trim();
  return oneLine.length <= VERSION_MESSAGE_LIMIT ? oneLine : `${oneLine.slice(0, VERSION_MESSAGE_LIMIT - 1)}…`;
}

function findVersionUpload(entries: readonly WranglerOutputEntry[]): z.infer<typeof VersionUploadEntrySchema> {
  for (const entry of entries) {
    const upload = VersionUploadEntrySchema.safeParse(entry);
    if (upload.success) {
      return upload.data;
    }
  }
  throw new DraftUploadFailedError('wrangler exited 0 but wrote no version-upload entry to its output file');
}

/**
 * wrangler can only upload a version of a Worker that exists, so a site's very first upload first
 * creates the Worker with a one-page "being prepared" placeholder (D58). The site itself stays a draft.
 */
export async function createPlaceholderWorker(siteFolder: string, displayName: string, target: CloudflareTarget, nodeExecutable: string): Promise<void> {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'cfwc-placeholder-'));
  try {
    const page = placeholderPage(displayName, await readSiteLanguage(siteFolder));
    await writePlaceholderSite(folder, page, target.workerName, await readCompatibilityDate(siteFolder));
    await runWrangler({ siteFolder, cwd: folder, args: ['deploy', '--message', PLACEHOLDER_MESSAGE] }, target, nodeExecutable);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

async function writePlaceholderSite(folder: string, page: string, workerName: string, compatibilityDate: string): Promise<void> {
  const config = { name: workerName, compatibility_date: compatibilityDate, assets: { directory: './public' }, workers_dev: true, preview_urls: true };
  await mkdir(path.join(folder, 'public'));
  await writeFile(path.join(folder, 'wrangler.json'), JSON.stringify(config, null, 2), 'utf8');
  await writeFile(path.join(folder, 'public', 'index.html'), page, 'utf8');
}

const BEING_PREPARED: Record<StarterTextLanguage, string> = {
  en: 'This website is being prepared. Please check back soon.',
  de: 'Diese Website wird gerade vorbereitet. Bitte schauen Sie bald wieder vorbei.',
};

/** The one-page "being prepared" site, in the website's language (D75). */
export function placeholderPage(displayName: string, language = 'en'): string {
  const escape = (text: string): string => text.replace(/[&<>"']/g, (character) => `&#${String(character.charCodeAt(0))};`);
  const name = escape(displayName);
  const message = BEING_PREPARED[starterTextLanguage(language)];
  return `<!doctype html>\n<html lang="${escape(language)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${name}</title></head>\n<body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;text-align:center"><main><h1>${name}</h1><p>${message}</p></main></body></html>\n`;
}

/** The site's own compatibility_date, so the placeholder Worker matches the site. */
async function readCompatibilityDate(siteFolder: string): Promise<string> {
  const configName = findWranglerConfigName(siteFolder);
  try {
    const value = configName === undefined ? undefined : readWranglerSettings(await readFile(path.join(siteFolder, configName), 'utf8')).compatibility_date;
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : FALLBACK_COMPATIBILITY_DATE;
  } catch (error) {
    if (error instanceof SyntaxError || hasErrorCode(error, 'ENOENT')) {
      return FALLBACK_COMPATIBILITY_DATE;
    }
    throw error;
  }
}
