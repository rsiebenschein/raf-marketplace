import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PageFileInvalidError } from '../../src/site/errors.js';
import { parsePageDocument, renderPageDocument } from '../../src/site/pageFile.js';
import { BLOCK_TYPES, pageProblems } from '../../src/site/pageSchema.js';
import { PLUGIN_ROOT } from '../paths.js';

const TEMPLATE_SCHEMA = path.join(PLUGIN_ROOT, 'templates', 'astro-starter', 'src', 'lib', 'pageSchema.ts');
const TEMPLATE_GUARD = path.join(PLUGIN_ROOT, 'templates', 'astro-starter', 'src', 'lib', 'rawHtmlGuard.ts');

describe('page rules (mirror of the template, D46)', () => {
  it('allows the same block types as the starter template', async () => {
    const template = await readFile(TEMPLATE_SCHEMA, 'utf8');
    const templateTypes = [...template.matchAll(/type: z\.literal\('([a-z]+)'\)/g)].map((match) => match[1]);
    expect([...new Set(templateTypes)].sort()).toEqual([...BLOCK_TYPES].sort());
  });

  it('refuses the same raw HTML as the template guard', async () => {
    const guard = await readFile(TEMPLATE_GUARD, 'utf8');
    expect(guard).toContain('script|iframe|object|embed|form');
    for (const body of ['<script>alert(1)</script>', '<iframe src="x">', '<img src=x onerror="y">', '<FORM action="/">']) {
      expect(pageProblems({ title: 'A' }, body), body).toHaveLength(1);
    }
    expect(pageProblems({ title: 'A' }, 'Plain **Markdown** with a [link](/about).')).toEqual([]);
  });

  it('explains broken blocks and unknown settings in plain words', () => {
    const problems = pageProblems({
      title: 'Events',
      extra: true,
      blocks: [{ type: 'video', provider: 'youtube', id: 'short', title: 'Talk' }, { type: 'iframe' }, { type: 'events', events: [{ title: 'Reading', date: 'March 3' }] }],
    }, '');
    expect(problems.join(' | ')).toMatch(/extra/);
    expect(pageProblems({ title: 'Events', blocks: [{ type: 'video', provider: 'youtube', id: 'short', title: 'Talk' }, { type: 'iframe' }, { type: 'events', events: [{ title: 'Reading', date: 'March 3' }] }] }, '')).toEqual([
      'block 1 (video) id: a YouTube video id has 11 characters',
      'block 2 has type "iframe"; allowed: image, gallery, buttons, quote, video, map, events, cards, contact',
      'block 3 (events) events.0.date: dates are written YYYY-MM-DD',
    ]);
  });
});

describe('page documents', () => {
  it('reads front matter written by create_site or by hand, and renders it back', () => {
    const text = '---\ntitle: About me\nhero:\n  heading: "Hello"\nblocks:\n  - type: quote\n    text: Lovely\n---\n\nSome text.\n';
    const page = parsePageDocument('src/content/pages/about.md', text);
    expect(page.frontmatter).toEqual({ title: 'About me', hero: { heading: 'Hello' }, blocks: [{ type: 'quote', text: 'Lovely' }] });
    expect(page.body).toBe('Some text.\n');
    const rendered = renderPageDocument('about.md', page);
    expect(parsePageDocument('about.md', rendered)).toEqual(page);
  });

  it('accepts Windows line endings and a byte order mark', () => {
    const page = parsePageDocument('a.md', '﻿---\r\ntitle: "A"\r\n---\r\n\r\nText\r\n');
    expect(page.frontmatter.title).toBe('A');
  });

  it('refuses a page without settings, with unreadable YAML or breaking the rules', () => {
    expect(() => parsePageDocument('a.md', 'Just text')).toThrow(PageFileInvalidError);
    expect(() => parsePageDocument('a.md', '---\ntitle: [unclosed\n---\n')).toThrow(PageFileInvalidError);
    expect(() => parsePageDocument('a.md', '---\ndescription: no title\n---\n')).toThrow(PageFileInvalidError);
    expect(() => renderPageDocument('a.md', { frontmatter: { title: 'A' }, body: '<script>x</script>' })).toThrow(PageFileInvalidError);
  });
});
