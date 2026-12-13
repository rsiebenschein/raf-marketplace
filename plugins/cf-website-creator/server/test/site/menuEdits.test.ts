import { describe, expect, it } from 'vitest';
import { MenuInvalidError, MenuItemNotFoundError, MenuOrderMismatchError, MenuSectionNotFoundError } from '../../src/site/errors.js';
import {
  assertValidMenu, insertMenuItem, menuPlacementOf, removeMenuItem, removePageFromMenu, reorderMenuLevel, sectionAddressPrefix, updateMenuPage,
} from '../../src/site/menuEdits.js';
import type { Navigation } from '../../src/site/navigation.js';

const MENU: Navigation = {
  items: [
    { title: 'Home', type: 'page', path: '/' },
    { title: 'Workshops', type: 'section', children: [{ title: 'Spring Retreat', type: 'page', path: '/workshops/spring-retreat' }, { title: 'Online', type: 'page', path: '/workshops/online' }] },
    { title: 'Shop', type: 'external', url: 'https://example.com' },
    { title: 'Contact', type: 'page', path: '/contact' },
  ],
};

describe('menu edits', () => {
  it('inserts at a position (counting from 1), last by default, inside a section by title in any case', () => {
    const link = { title: 'About', type: 'page' as const, path: '/about' };
    expect(insertMenuItem(MENU, link, { position: 2 }).items.map((item) => item.title)).toEqual(['Home', 'About', 'Workshops', 'Shop', 'Contact']);
    expect(insertMenuItem(MENU, link, {}).items.at(-1)?.title).toBe('About');
    expect(insertMenuItem(MENU, link, { position: 99 }).items.at(-1)?.title).toBe('About');
    const inSection = insertMenuItem(MENU, { title: 'Summer', type: 'page', path: '/workshops/summer' }, { section: 'workshops', position: 1 });
    expect(inSection.items[1]?.children?.map((child) => child.title)).toEqual(['Summer', 'Spring Retreat', 'Online']);
    expect(MENU.items[1]?.children).toHaveLength(2);
    expect(() => insertMenuItem(MENU, link, { section: 'Events' })).toThrow(MenuSectionNotFoundError);
  });

  it('finds where a page is and removes its links, dropping a section left empty', () => {
    expect(menuPlacementOf(MENU, '/workshops/online')).toEqual({ section: 'Workshops', position: 2 });
    expect(menuPlacementOf(MENU, '/contact')).toEqual({ position: 4 });
    expect(menuPlacementOf(MENU, '/book')).toBeUndefined();
    const once = removePageFromMenu(MENU, '/workshops/online');
    expect(once).toMatchObject({ wasInMenu: true, removedSections: [] });
    const twice = removePageFromMenu(once.navigation, '/workshops/spring-retreat');
    expect(twice.removedSections).toEqual(['Workshops']);
    expect(twice.navigation.items.map((item) => item.title)).toEqual(['Home', 'Shop', 'Contact']);
  });

  it('updates a page link, reorders a level and removes items by title', () => {
    expect(updateMenuPage(MENU, '/workshops/online', { title: 'Online Classes', path: '/workshops/online-classes' }).items[1]?.children?.[1])
      .toEqual({ title: 'Online Classes', type: 'page', path: '/workshops/online-classes' });
    expect(reorderMenuLevel(MENU, ['home', 'Contact', 'Workshops', 'Shop']).items.map((item) => item.title)).toEqual(['Home', 'Contact', 'Workshops', 'Shop']);
    expect(reorderMenuLevel(MENU, ['Online', 'Spring Retreat'], 'Workshops').items[1]?.children?.map((child) => child.title)).toEqual(['Online', 'Spring Retreat']);
    expect(() => reorderMenuLevel(MENU, ['Home', 'Contact'])).toThrow(MenuOrderMismatchError);
    expect(() => reorderMenuLevel(MENU, ['Home', 'Home', 'Shop', 'Contact'])).toThrow(MenuOrderMismatchError);
    expect(removeMenuItem(MENU, 'shop').navigation.items).toHaveLength(3);
    expect(() => removeMenuItem(MENU, 'Blog')).toThrow(MenuItemNotFoundError);
  });

  it("derives a section's folder from its pages, else from its title", () => {
    expect(sectionAddressPrefix(MENU.items[1] ?? { title: '', type: 'section' })).toBe('/workshops');
    expect(sectionAddressPrefix({ title: 'Our Books', type: 'section', children: [{ title: 'Shop', type: 'external', url: 'https://x.example' }] })).toBe('/our-books');
    expect(sectionAddressPrefix({ title: 'Renamed', type: 'section', children: [{ title: 'A', type: 'page', path: '/old-name/a' }] })).toBe('/old-name');
  });

  it('validates with the menu rules', () => {
    expect(() => { assertValidMenu(MENU); }).not.toThrow();
    expect(() => { assertValidMenu({ items: [{ title: 'Empty', type: 'section', children: [] }] }); }).toThrow(MenuInvalidError);
  });
});
