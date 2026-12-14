import { describe, expect, it } from 'vitest';
import { applyPathChanges, parseRedirects, renderRedirects } from '../../src/site/redirects.js';
import { slugFromTitle, uniqueSlug } from '../../src/site/slugs.js';

describe('slugFromTitle', () => {
  it.each([
    ['Spring Retreat 2027!', 'spring-retreat-2027'],
    ['Café & Bücher', 'cafe-and-buecher'],
    ['Über uns · Größe', 'ueber-uns-groesse'],
    ['  --Hello--  ', 'hello'],
    ['FAQ', 'faq'],
    ['日本', 'page'],
  ])('%j → %j', (title, slug) => {
    expect(slugFromTitle(title)).toBe(slug);
  });

  it('keeps slugs short and never ends on a dash', () => {
    const slug = slugFromTitle(`${'word '.repeat(30)}end`);
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(slug).not.toMatch(/-$/);
  });

  it('adds -2, -3 to taken slugs', () => {
    expect(uniqueSlug('about', new Set(['about', 'about-2']))).toBe('about-3');
    expect(uniqueSlug('about', new Set())).toBe('about');
  });
});

describe('_redirects', () => {
  it('parses rules, skipping comments and blank lines, defaulting to 301', () => {
    expect(parseRedirects('# old → new\n\n/a /b\r\n/c /d 302\n')).toEqual([{ from: '/a', to: '/b', status: 301 }, { from: '/c', to: '/d', status: 302 }]);
  });

  it('round-trips through render with the explanatory header', () => {
    const text = renderRedirects([{ from: '/a', to: '/b', status: 301 }]);
    expect(text.startsWith('# Old address')).toBe(true);
    expect(parseRedirects(text)).toEqual([{ from: '/a', to: '/b', status: 301 }]);
  });

  it('a rename adds a permanent redirect', () => {
    expect(applyPathChanges([], [{ from: '/appearances', to: '/events' }])).toEqual([{ from: '/appearances', to: '/events', status: 301 }]);
  });

  it('a second move repoints older rules instead of chaining', () => {
    const rules = applyPathChanges([], [{ from: '/a', to: '/b' }, { from: '/b', to: '/c' }]);
    expect(rules).toEqual([{ from: '/a', to: '/c', status: 301 }, { from: '/b', to: '/c', status: 301 }]);
  });

  it('moving a page back drops the rule that would loop', () => {
    const rules = applyPathChanges([], [{ from: '/a', to: '/b' }, { from: '/b', to: '/a' }]);
    expect(rules).toEqual([{ from: '/b', to: '/a', status: 301 }]);
  });

  it('ignores a change that keeps the same address', () => {
    expect(applyPathChanges([{ from: '/x', to: '/y', status: 301 }], [{ from: '/a', to: '/a' }])).toEqual([{ from: '/x', to: '/y', status: 301 }]);
  });
});
