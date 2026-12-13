import type { NavigationItem } from '../site/navigation.js';
import type { BriefFacts, MenuFacts, SiteSummaryFacts } from './siteSummaryFacts.js';

const NOT_WRITTEN_YET = 'Not written yet (spec/brief.md)';
const DEPLOY_MODE_DESCRIPTIONS = {
  direct: 'direct: drafts are uploaded from this computer',
  git: 'git: GitHub receives the changes and Cloudflare builds them',
} as const;

/** Renders spec/site-summary.md (09 §2): what any new session or other AI needs to know about the site. */
export function renderSiteSummary(facts: SiteSummaryFacts): string {
  return [
    `# Site summary: ${facts.manifest.displayName}`,
    `_Written by cf-website-creator on ${facts.generatedOn}. It is rewritten after every change, so edits made here are lost._`,
    renderIdentitySection(facts),
    renderStructureSection(facts.menu),
    renderLookSection(facts),
    renderStatusSection(facts),
    renderRecentChangesSection(facts.recentChanges),
    renderOpenItemsSection(facts),
  ].join('\n\n') + '\n';
}

function renderIdentitySection({ manifest, brief }: SiteSummaryFacts): string {
  return renderTableSection('Identity', [
    ['Name', manifest.displayName],
    ['Site id', manifest.siteId],
    ['Purpose', brief?.purpose ?? NOT_WRITTEN_YET],
    ['Audience', brief?.audience ?? NOT_WRITTEN_YET],
    ['Tone', brief?.tone ?? NOT_WRITTEN_YET],
    ['Created', manifest.createdAt],
    ['Template version', manifest.templateVersion],
  ]);
}

function renderStructureSection(menu: MenuFacts): string {
  const body = {
    present: () => (menu.status === 'present' && menu.items.length > 0 ? renderMenuLines(menu.items, 0).join('\n') : 'The menu is empty.'),
    missing: () => 'No menu yet (src/data/navigation.json).',
    unreadable: () => 'The menu file (src/data/navigation.json) could not be read.',
  }[menu.status]();
  return `## Structure\n\n${body}`;
}

function renderMenuLines(items: readonly NavigationItem[], depth: number): string[] {
  return items.flatMap((item) => [`${'  '.repeat(depth)}- ${describeMenuItem(item)}`, ...renderMenuLines(item.children ?? [], depth + 1)]);
}

function describeMenuItem(item: NavigationItem): string {
  if (item.type === 'external') {
    return `${item.title} (external link${item.url ? `: ${item.url}` : ''})`;
  }
  return item.type === 'page' && item.path ? `${item.title}: \`${item.path}\`` : item.title;
}

function renderLookSection(facts: SiteSummaryFacts): string {
  const { manifest } = facts;
  return renderTableSection('Look', [
    ['Active theme', manifest.activeTheme],
    ['Available themes', facts.availableThemes?.join(', ') ?? 'Not listed yet'],
  ]);
}

function renderStatusSection({ manifest }: SiteSummaryFacts): string {
  return renderTableSection('Status', [
    ['Deploy mode', DEPLOY_MODE_DESCRIPTIONS[manifest.deployMode]],
    ['Live version', 'Not checked: the live state is always read from Cloudflare'],
    ['Pending draft', 'None recorded'],
  ]);
}

function renderRecentChangesSection(recentChanges: readonly string[]): string {
  const body = recentChanges.length === 0 ? 'No changes recorded yet.' : recentChanges.map((change) => `- ${change}`).join('\n');
  return `## Recent changes\n\n${body}`;
}

function renderOpenItemsSection(facts: SiteSummaryFacts): string {
  const placeholders = (facts.placeholderPages ?? []).map((pagePath) => `Replace the starter text on ${pagePath}`);
  const items = [...missingBriefItems(facts.brief), ...(facts.menu.status === 'present' ? [] : ['Set up the menu']), ...placeholders];
  const body = items.length === 0 ? 'Nothing open.' : items.map((item) => `- ${item}`).join('\n');
  return `## Open items\n\n${body}`;
}

function missingBriefItems(brief: BriefFacts | undefined): string[] {
  const fields = ['purpose', 'audience', 'tone'] as const;
  return fields.filter((field) => brief?.[field] === undefined).map((field) => `Describe the site's ${field} in spec/brief.md`);
}

function renderTableSection(heading: string, rows: readonly (readonly [string, string])[]): string {
  const lines = rows.map(([label, value]) => `| ${escapeTableCell(label)} | ${escapeTableCell(value)} |`);
  return [`## ${heading}`, '', '| | |', '|-|-|', ...lines].join('\n');
}

export function escapeTableCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}
