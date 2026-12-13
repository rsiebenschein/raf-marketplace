import path from 'node:path';

/** Where a managed site keeps the files the MCP reads and writes (09 §1, 08). */
export const SITE_SUMMARY_RELATIVE_PATH = path.join('spec', 'site-summary.md');
export const SITE_BRIEF_RELATIVE_PATH = path.join('spec', 'brief.md');
export const CHANGELOG_RELATIVE_PATH = 'CHANGELOG.md';
export const NAVIGATION_RELATIVE_PATH = path.join('src', 'data', 'navigation.json');
