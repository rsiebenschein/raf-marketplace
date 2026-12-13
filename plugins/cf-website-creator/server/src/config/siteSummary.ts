import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { NotAManagedSiteError, SummaryWriteError } from './errors.js';
import { assertExistingFolder } from './folderPaths.js';
import { SITE_SUMMARY_RELATIVE_PATH } from './siteLayout.js';
import { hasSiteManifest, readSiteManifest } from './siteManifest.js';
import { collectSiteSummaryFacts } from './siteSummaryFacts.js';
import { renderSiteSummary } from './siteSummaryMarkdown.js';

export interface WrittenSiteSummary {
  summaryPath: string;
  markdown: string;
}

/** Regenerates spec/site-summary.md for a managed site from its manifest, brief, menu and changelog. */
export async function writeSiteSummary(folder: string, now: Date = new Date()): Promise<WrittenSiteSummary> {
  const resolved = await assertExistingFolder(folder);
  if (!hasSiteManifest(resolved)) {
    throw new NotAManagedSiteError(resolved);
  }
  const facts = await collectSiteSummaryFacts(resolved, await readSiteManifest(resolved), now);
  const summaryPath = path.join(resolved, SITE_SUMMARY_RELATIVE_PATH);
  const markdown = renderSiteSummary(facts);
  await saveSummaryFile(summaryPath, markdown);
  return { summaryPath, markdown };
}

async function saveSummaryFile(summaryPath: string, markdown: string): Promise<void> {
  try {
    await mkdir(path.dirname(summaryPath), { recursive: true });
    await writeFile(summaryPath, markdown, 'utf8');
  } catch (error) {
    throw new SummaryWriteError(summaryPath, error);
  }
}
