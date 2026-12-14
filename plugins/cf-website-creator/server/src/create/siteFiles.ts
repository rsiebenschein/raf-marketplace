import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { CHANGELOG_RELATIVE_PATH, NAVIGATION_RELATIVE_PATH, SITE_BRIEF_RELATIVE_PATH } from '../config/siteLayout.js';
import { MANIFEST_FILE_NAME, type SiteManifest } from '../config/siteManifest.js';
import { renderPlaceholderPage, type PlaceholderContext } from '../site/placeholderPages.js';
import { SITE_DATA_RELATIVE_PATH, starterTextLanguage } from '../site/siteLanguage.js';
import { pageFileRelativePath, type SitePlan } from '../site/sitePlan.js';
import { THEMES_RELATIVE_PATH, themesFileFor } from '../site/themeLibrary.js';
import { setWranglerValue } from '../site/wranglerConfig.js';
import { renderBrief, renderChangelog, renderDecisions, type CreatedSiteFacts } from './siteDocuments.js';

export const DECISIONS_RELATIVE_PATH = path.join('spec', 'decisions.md');
const PACKAGE_FILES = ['package.json', 'package-lock.json'] as const;
const WRANGLER_FILE = 'wrangler.jsonc';

/** Files create_site writes that the template doesn't have: these must not exist yet (never overwritten). */
export const FILES_ONLY_CREATE_SITE_WRITES = [MANIFEST_FILE_NAME, SITE_BRIEF_RELATIVE_PATH, DECISIONS_RELATIVE_PATH, CHANGELOG_RELATIVE_PATH];

export interface SiteFileInputs {
  manifest: SiteManifest;
  facts: CreatedSiteFacts;
  plan: SitePlan;
  tagline: string;
  publicEmail?: string;
  /** BCP 47 tag, already checked (siteLanguageFrom). */
  language: string;
}

/** Every generated file as relative path → text (pure, so it is easy to test). */
export function renderGeneratedFiles(inputs: SiteFileInputs): Map<string, string> {
  const { manifest, facts, plan } = inputs;
  const files = new Map<string, string>([
    [MANIFEST_FILE_NAME, toJsonText(manifest)],
    [SITE_BRIEF_RELATIVE_PATH, renderBrief(facts)],
    [DECISIONS_RELATIVE_PATH, renderDecisions(facts)],
    [CHANGELOG_RELATIVE_PATH, renderChangelog(facts)],
    [NAVIGATION_RELATIVE_PATH, toJsonText(plan.navigation)],
    [THEMES_RELATIVE_PATH, toJsonText(themesFileFor(facts.themes, facts.activeTheme.id))],
    [SITE_DATA_RELATIVE_PATH, toJsonText(siteDataFor(inputs))],
  ]);
  const context = placeholderContextFor(inputs);
  for (const page of plan.pages) {
    files.set(pageFileRelativePath(page.path), renderPlaceholderPage(page, context));
  }
  return files;
}

function siteDataFor({ manifest, facts, tagline, publicEmail, language }: SiteFileInputs): object {
  const description = facts.request.purpose.replace(/\s+/g, ' ').trim();
  return { name: manifest.displayName, tagline, description, language, workerName: manifest.siteId, contact: { email: publicEmail ?? '', showEmail: publicEmail !== undefined } };
}

function placeholderContextFor({ manifest, facts, plan, publicEmail, language }: SiteFileInputs): PlaceholderContext {
  const firstOther = plan.pages.find((page) => page.inMenu && page.path !== '/');
  const { purpose, audience } = facts.request;
  const textLanguage = starterTextLanguage(language);
  return { siteName: manifest.displayName, purpose, audience, publicEmail, language: textLanguage, ...(firstOther ? { firstOtherPage: firstOther } : {}) };
}

export async function writeGeneratedFiles(folder: string, files: ReadonlyMap<string, string>): Promise<void> {
  for (const [relativePath, text] of files) {
    const target = path.join(folder, relativePath);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, text, 'utf8');
  }
}

/** Names the copied package files and the Worker after the site id (the Worker name in the .env too). */
export async function nameTemplateCopy(folder: string, siteId: string): Promise<void> {
  for (const fileName of PACKAGE_FILES) {
    const filePath = path.join(folder, fileName);
    const data = JSON.parse(await readFile(filePath, 'utf8')) as { name?: string; packages?: Record<string, { name?: string }> };
    data.name = siteId;
    const root = data.packages?.[''];
    if (root !== undefined) {
      root.name = siteId;
    }
    await writeFile(filePath, toJsonText(data), 'utf8');
  }
  const wranglerPath = path.join(folder, WRANGLER_FILE);
  await writeFile(wranglerPath, setWranglerValue(await readFile(wranglerPath, 'utf8'), 'name', siteId), 'utf8');
}

function toJsonText(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}
