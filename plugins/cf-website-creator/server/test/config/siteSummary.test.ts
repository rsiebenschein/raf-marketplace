import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { NotAManagedSiteError } from '../../src/config/errors.js';
import { writeSiteSummary } from '../../src/config/siteSummary.js';
import { parseBriefFacts, parseMenuFacts, parseRecentChanges, RECENT_CHANGE_COUNT } from '../../src/config/siteSummaryFacts.js';
import { escapeTableCell, renderSiteSummary } from '../../src/config/siteSummaryMarkdown.js';
import { FIXED_NOW, sampleManifest, TempFolders, writeFiles, writeManagedSite } from '../helpers/tempFolders.js';

const BRIEF = '# Brief\n\n## Purpose\nShow my books\nand events.\n\n## Audience\nReaders\n\n## Tone\nWarm\n';
const NAVIGATION = JSON.stringify({
  items: [
    { title: 'Home', type: 'page', path: '/' },
    { title: 'Workshops', type: 'section', children: [{ title: 'Spring Retreat', type: 'page', path: '/workshops/spring-retreat' }] },
    { title: 'Buy on Amazon', type: 'external', url: 'https://amazon.example/book' },
  ],
});

describe('summary facts', () => {
  it('reads purpose, audience and tone from the brief headings', () => {
    expect(parseBriefFacts(BRIEF)).toEqual({ purpose: 'Show my books and events.', audience: 'Readers', tone: 'Warm' });
    expect(parseBriefFacts('## purpose\r\nCRLF text\r\n')).toEqual({ purpose: 'CRLF text' });
  });

  it('distinguishes a missing, unreadable and present menu', () => {
    expect(parseMenuFacts(undefined)).toEqual({ status: 'missing' });
    expect(parseMenuFacts('{ broken')).toEqual({ status: 'unreadable' });
    expect(parseMenuFacts(JSON.stringify({ items: [{ title: 'X' }] }))).toEqual({ status: 'unreadable' });
    expect(parseMenuFacts(NAVIGATION)).toMatchObject({ status: 'present' });
  });

  it('takes the newest bullets from the changelog, at most ten', () => {
    const changelog = ['# Changelog', '', '## 2026-12-13', ...Array.from({ length: 12 }, (_, index) => `- Change ${String(index + 1)}`)].join('\r\n');
    const changes = parseRecentChanges(changelog);
    expect(changes).toHaveLength(RECENT_CHANGE_COUNT);
    expect(changes[0]).toBe('Change 1');
  });
});

describe('renderSiteSummary', () => {
  it('renders every section of 09 §2 from complete facts', () => {
    const markdown = renderSiteSummary({
      manifest: sampleManifest(),
      brief: parseBriefFacts(BRIEF),
      menu: parseMenuFacts(NAVIGATION),
      recentChanges: ['Added Events page'],
      generatedOn: '2026-12-13',
    });
    for (const heading of ['# Site summary: Jane Doe', '## Identity', '## Structure', '## Look', '## Status', '## Recent changes', '## Open items']) {
      expect(markdown).toContain(heading);
    }
    expect(markdown).toContain('| Purpose | Show my books and events. |');
    expect(markdown).toContain('- Workshops\n  - Spring Retreat: `/workshops/spring-retreat`');
    expect(markdown).toContain('- Buy on Amazon (external link: https://amazon.example/book)');
    expect(markdown).toContain('- Added Events page');
    expect(markdown).toContain('Nothing open.');
  });

  it('says what is missing when the brief, menu and changelog do not exist yet', () => {
    const markdown = renderSiteSummary({ manifest: sampleManifest(), menu: { status: 'missing' }, recentChanges: [], generatedOn: '2026-12-13' });
    expect(markdown).toContain('| Purpose | Not written yet (spec/brief.md) |');
    expect(markdown).toContain('No menu yet');
    expect(markdown).toContain('No changes recorded yet.');
    expect(markdown).toContain("- Describe the site's tone in spec/brief.md");
    expect(markdown).toContain('- Set up the menu');
  });

  it('escapes pipes and line breaks in table cells', () => {
    expect(escapeTableCell('a | b\r\nc')).toBe('a \\| b c');
  });
});

describe('writeSiteSummary', () => {
  const temp = new TempFolders();
  afterEach(() => temp.removeAll());

  it('writes spec/site-summary.md from the files in the site folder', async () => {
    const folder = await temp.create();
    await writeManagedSite(folder);
    await writeFiles(folder, {
      [path.join('spec', 'brief.md')]: BRIEF,
      [path.join('src', 'data', 'navigation.json')]: NAVIGATION,
      'CHANGELOG.md': '# Changelog\n\n- First version\n',
    });
    const { summaryPath, markdown } = await writeSiteSummary(folder, FIXED_NOW);
    expect(summaryPath).toBe(path.join(folder, 'spec', 'site-summary.md'));
    expect(await readFile(summaryPath, 'utf8')).toBe(markdown);
    expect(markdown).toContain('on 2026-12-13');
    expect(markdown).toContain('- First version');
  });

  it('refuses a folder that is not a managed site', async () => {
    await expect(writeSiteSummary(await temp.create(), FIXED_NOW)).rejects.toBeInstanceOf(NotAManagedSiteError);
  });
});
