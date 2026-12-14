import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MenuInvalidError } from '../../src/site/errors.js';
import { guessPageKind } from '../../src/site/presets.js';
import { pageFileRelativePath, planSiteStructure } from '../../src/site/sitePlan.js';

describe('planSiteStructure', () => {
  it('author preset: Books section, hidden /book, Home at /', () => {
    const plan = planSiteStructure({ preset: 'author' });
    expect(plan.navigation.items).toEqual([
      { title: 'Home', type: 'page', path: '/' },
      { title: 'Books', type: 'section', children: [{ title: 'My First Book', type: 'page', path: '/books/my-first-book' }] },
      { title: 'About', type: 'page', path: '/about' },
      { title: 'Events', type: 'page', path: '/events' },
      { title: 'Contact', type: 'page', path: '/contact' },
    ]);
    expect(plan.pages.filter((page) => !page.inMenu)).toEqual([{ path: '/book', title: 'Book', kind: 'book', inMenu: false }]);
  });

  it.each([['small-business', 5], ['portfolio', 4], ['event', 5], ['blank', 1]] as const)('%s preset has %i pages', (preset, count) => {
    expect(planSiteStructure({ preset }).pages).toHaveLength(count);
  });

  it("uses the owner's menu, adds Home first, guesses page kinds and makes slugs unique", () => {
    const plan = planSiteStructure({
      preset: 'blank',
      menu: [{ title: 'Workshops', children: [{ title: 'Spring Retreat' }, { title: 'Spring Retreat' }, { title: 'Publisher', url: 'https://example.com' }] }, { title: 'About me' }, { title: 'Workshops' }],
      hiddenPages: ['Book'],
    });
    expect(plan.navigation.items[0]).toEqual({ title: 'Home', type: 'page', path: '/' });
    expect(plan.pages.map((page) => [page.path, page.kind])).toEqual([
      ['/', 'home'], ['/workshops/spring-retreat', 'generic'], ['/workshops/spring-retreat-2', 'generic'], ['/about-me', 'about'], ['/workshops-2', 'events'], ['/book', 'book'],
    ]);
  });

  it('a second "Home" item is an ordinary page, not a second /', () => {
    const plan = planSiteStructure({ preset: 'blank', menu: [{ title: 'Home' }, { title: 'Home' }] });
    expect(plan.pages.map((page) => page.path)).toEqual(['/', '/home']);
  });

  it('refuses a third menu level with an explanation', () => {
    const request = { preset: 'blank' as const, menu: [{ title: 'A', children: [{ title: 'B', children: [{ title: 'C' }] }] }] };
    expect(() => planSiteStructure(request)).toThrow(MenuInvalidError);
    expect(() => planSiteStructure(request)).toThrow(/nested too deep/);
  });

  it('refuses external links that are not https', () => {
    expect(() => planSiteStructure({ preset: 'blank', menu: [{ title: 'Shop', url: 'http://shop.example' }] })).toThrow(/https:\/\//);
  });
});

describe('pageFileRelativePath', () => {
  it('maps addresses to Markdown files on macOS/Linux and Windows', () => {
    expect(pageFileRelativePath('/', path.posix)).toBe('src/content/pages/index.md');
    expect(pageFileRelativePath('/workshops/spring-retreat', path.posix)).toBe('src/content/pages/workshops/spring-retreat.md');
    expect(pageFileRelativePath('/workshops/spring-retreat', path.win32)).toBe('src\\content\\pages\\workshops\\spring-retreat.md');
  });
});

describe('guessPageKind', () => {
  it.each([['Home', 'home'], ['Our Story', 'about'], ['Get in touch', 'contact'], ['Books', 'books'], ['The Book', 'book'], ['Recipes', 'generic'], ['Startseite', 'home'], ['Über mich', 'about'], ['Kontakt', 'contact'], ['Unsere Leistungen', 'services'], ['Termine', 'events'], ['Bücher', 'books'], ['Anfahrt', 'venue'], ['Rezepte', 'generic']])('%s → %s', (title, kind) => {
    expect(guessPageKind(title)).toBe(kind);
  });
});
