import { describe, expect, it } from 'vitest';
import { isPagePath, menuPagePaths, menuProblems, type Navigation } from '../../src/site/navigation.js';

const VALID: Navigation = {
  items: [
    { title: 'Home', type: 'page', path: '/' },
    { title: 'Workshops', type: 'section', children: [{ title: 'Spring Retreat', type: 'page', path: '/workshops/spring-retreat' }, { title: 'Publisher', type: 'external', url: 'https://example.com' }] },
    { title: 'Amazon', type: 'external', url: 'https://amazon.com/dp/1' },
  ],
};

describe('menuProblems (08 rules)', () => {
  it('accepts a two-level menu with pages, sections and external links', () => {
    expect(menuProblems(VALID)).toEqual([]);
    expect(menuPagePaths(VALID)).toEqual(['/', '/workshops/spring-retreat']);
  });

  it('refuses a third level, in plain language', () => {
    const deep: Navigation = { items: [{ title: 'A', type: 'section', children: [{ title: 'B', type: 'section', children: [{ title: 'C', type: 'page', path: '/c' }] }] }] };
    expect(menuProblems(deep)).toEqual(['"B" is nested too deep: menus have at most 2 levels']);
  });

  it('refuses duplicate pages, bad paths, http links and empty sections', () => {
    const broken: Navigation = {
      items: [
        { title: 'Home', type: 'page', path: '/' },
        { title: 'Again', type: 'page', path: '/' },
        { title: 'Bad', type: 'page', path: 'about' },
        { title: 'Insecure', type: 'external', url: 'http://example.com' },
        { title: 'Empty', type: 'section', children: [] },
      ],
    };
    expect(menuProblems(broken)).toEqual([
      '"Again" links to /, which is already in the menu',
      '"Bad" needs a page address like /about',
      '"Insecure" needs a web address starting with https://',
      '"Empty" is a menu section without any pages',
    ]);
  });

  it.each([['/', true], ['/about', true], ['/workshops/spring-retreat', true], ['/a/b/c', false], ['/About', false], ['/a//b', false], ['/a-', false], ['\\about', false]])('isPagePath(%j) is %s', (value, expected) => {
    expect(isPagePath(value)).toBe(expected);
  });
});
