import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { hasErrorCode } from '../errors/siteError.js';
import { CHANGELOG_RELATIVE_PATH, NAVIGATION_RELATIVE_PATH, SITE_BRIEF_RELATIVE_PATH } from './siteLayout.js';
import type { SiteManifest } from './siteManifest.js';

export const RECENT_CHANGE_COUNT = 10;
const BRIEF_SNIPPET_LENGTH = 300;
const BRIEF_FIELDS = ['purpose', 'audience', 'tone'] as const;

export type BriefFacts = Partial<Record<(typeof BRIEF_FIELDS)[number], string>>;

/** Provisional menu shape; the full navigation schema arrives with the starter template (M3, doc 08). */
export interface NavigationItem {
  title: string;
  type: 'page' | 'external' | 'section';
  path?: string;
  url?: string;
  children?: NavigationItem[];
}

const NavigationItemSchema: z.ZodType<NavigationItem> = z.lazy(() => z.object({
  title: z.string().min(1),
  type: z.enum(['page', 'external', 'section']),
  path: z.string().optional(),
  url: z.string().optional(),
  children: z.array(NavigationItemSchema).optional(),
}));
const NavigationSchema = z.object({ items: z.array(NavigationItemSchema) });

export type MenuFacts = { status: 'present'; items: NavigationItem[] } | { status: 'missing' | 'unreadable' };

export interface SiteSummaryFacts {
  manifest: SiteManifest;
  brief?: BriefFacts;
  menu: MenuFacts;
  recentChanges: string[];
  generatedOn: string;
}

export async function collectSiteSummaryFacts(folder: string, manifest: SiteManifest, now: Date): Promise<SiteSummaryFacts> {
  const [briefText, navigationText, changelogText] = await Promise.all([
    readSiteTextFile(folder, SITE_BRIEF_RELATIVE_PATH),
    readSiteTextFile(folder, NAVIGATION_RELATIVE_PATH),
    readSiteTextFile(folder, CHANGELOG_RELATIVE_PATH),
  ]);
  return {
    manifest,
    brief: briefText === undefined ? undefined : parseBriefFacts(briefText),
    menu: parseMenuFacts(navigationText),
    recentChanges: changelogText === undefined ? [] : parseRecentChanges(changelogText),
    generatedOn: now.toISOString().slice(0, 10),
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
