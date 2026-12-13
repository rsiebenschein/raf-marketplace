import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { hasErrorCode } from '../errors/siteError.js';
import { CHANGELOG_RELATIVE_PATH, NAVIGATION_RELATIVE_PATH, SITE_BRIEF_RELATIVE_PATH } from './siteLayout.js';
import { findPlaceholderPagePaths, readAvailableThemeNames } from './siteContentFacts.js';
import { NavigationSchema, type NavigationItem } from '../site/navigation.js';
import type { SiteManifest } from './siteManifest.js';

export const RECENT_CHANGE_COUNT = 10;
const BRIEF_SNIPPET_LENGTH = 300;
const BRIEF_FIELDS = ['purpose', 'audience', 'tone'] as const;

export type BriefFacts = Partial<Record<(typeof BRIEF_FIELDS)[number], string>>;

export type MenuFacts = { status: 'present'; items: NavigationItem[] } | { status: 'missing' | 'unreadable' };

export interface SiteSummaryFacts {
  manifest: SiteManifest;
  brief?: BriefFacts;
  menu: MenuFacts;
  recentChanges: string[];
  generatedOn: string;
  /** Names from src/data/themes.json, when the site has one. */
  availableThemes?: string[];
  /** Page addresses still holding starter text. */
  placeholderPages?: string[];
}

export async function collectSiteSummaryFacts(folder: string, manifest: SiteManifest, now: Date): Promise<SiteSummaryFacts> {
  const [briefText, navigationText, changelogText, availableThemes, placeholderPages] = await Promise.all([
    readSiteTextFile(folder, SITE_BRIEF_RELATIVE_PATH),
    readSiteTextFile(folder, NAVIGATION_RELATIVE_PATH),
    readSiteTextFile(folder, CHANGELOG_RELATIVE_PATH),
    readAvailableThemeNames(folder),
    findPlaceholderPagePaths(folder),
  ]);
  return {
    manifest,
    brief: briefText === undefined ? undefined : parseBriefFacts(briefText),
    menu: parseMenuFacts(navigationText),
    recentChanges: changelogText === undefined ? [] : parseRecentChanges(changelogText),
    generatedOn: now.toISOString().slice(0, 10),
    ...(availableThemes === undefined ? {} : { availableThemes }),
    placeholderPages,
  };
}

async function readSiteTextFile(folder: string, relativePath: string): Promise<string | undefined> {
  try {
    return await readFile(path.join(folder, relativePath), 'utf8');
  } catch (error) {
    if (hasErrorCode(error, 'ENOENT')) {
      return undefined;
    }
    throw error;
  }
}

/** Takes the text under "## Purpose", "## Audience" and "## Tone" headings (any level, any case). */
export function parseBriefFacts(briefText: string): BriefFacts {
  const facts: BriefFacts = {};
  for (const field of BRIEF_FIELDS) {
    const section = new RegExp(`^#{1,6}\\s*${field}\\s*$([\\s\\S]*?)(?=^#{1,6}\\s|(?![\\s\\S]))`, 'im').exec(briefText);
    const text = section?.[1]?.replace(/\s+/g, ' ').trim();
    if (text) {
      facts[field] = text.slice(0, BRIEF_SNIPPET_LENGTH);
    }
  }
  return facts;
}

export function parseMenuFacts(navigationText: string | undefined): MenuFacts {
  if (navigationText === undefined) {
    return { status: 'missing' };
  }
  const parsed = NavigationSchema.safeParse(parseJsonOrUndefined(navigationText));
  return parsed.success ? { status: 'present', items: parsed.data.items } : { status: 'unreadable' };
}

function parseJsonOrUndefined(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return undefined;
    }
    throw error;
  }
}

/** The CHANGELOG is written newest first; each change is one "- " bullet. */
export function parseRecentChanges(changelogText: string): string[] {
  return changelogText.split(/\r?\n/)
    .map((line) => /^\s*[-*]\s+(.*\S)\s*$/.exec(line)?.[1])
    .filter((entry): entry is string => entry !== undefined)
    .slice(0, RECENT_CHANGE_COUNT);
}
