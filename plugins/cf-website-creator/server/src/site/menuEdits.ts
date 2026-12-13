import { MenuInvalidError, MenuItemNotFoundError, MenuOrderMismatchError, MenuSectionNotFoundError } from './errors.js';
import { menuProblems, type Navigation, type NavigationItem } from './navigation.js';
import { slugFromTitle } from './slugs.js';

/** Where an item goes: inside a section (by title) or at the top level; position counts from 1, default last. */
export interface MenuPlacement {
  section?: string;
  position?: number;
}

export interface MenuWithoutPage {
  navigation: Navigation;
  wasInMenu: boolean;
  /** Sections that became empty and were removed with the page. */
  removedSections: string[];
}

export function sameTitle(first: string, second: string): boolean {
  return first.trim().toLowerCase() === second.trim().toLowerCase();
}

export function sectionTitles(navigation: Navigation): string[] {
  return navigation.items.filter((item) => item.type === 'section').map((item) => item.title);
}

export function findSection(navigation: Navigation, title: string): NavigationItem {
  const section = navigation.items.find((item) => item.type === 'section' && sameTitle(item.title, title));
  if (section === undefined) {
    throw new MenuSectionNotFoundError(title, sectionTitles(navigation));
  }
  return section;
}

/** A section's pages live under one folder: the first segment its pages share, else its title's slug. */
export function sectionAddressPrefix(section: NavigationItem): string {
  const childPath = section.children?.find((child) => child.type === 'page' && child.path?.split('/').length === 3)?.path;
  return childPath === undefined ? `/${slugFromTitle(section.title)}` : childPath.slice(0, childPath.lastIndexOf('/'));
}

export function insertMenuItem(navigation: Navigation, item: NavigationItem, placement: MenuPlacement): Navigation {
  const copy = structuredClone(navigation);
  const level = placement.section === undefined ? copy.items : childrenOf(findSection(copy, placement.section));
  level.splice(insertionIndex(level.length, placement.position), 0, item);
  return copy;
}

function childrenOf(section: NavigationItem): NavigationItem[] {
  section.children ??= [];
  return section.children;
}

function insertionIndex(length: number, position: number | undefined): number {
  return position === undefined ? length : Math.min(Math.max(Math.trunc(position), 1), length + 1) - 1;
}

/** Where a page is in the menu, if it is. */
export function menuPlacementOf(navigation: Navigation, pagePath: string): MenuPlacement | undefined {
  const top = navigation.items.findIndex((item) => item.type === 'page' && item.path === pagePath);
  if (top !== -1) {
    return { position: top + 1 };
  }
  for (const section of navigation.items.filter((item) => item.type === 'section')) {
    const index = (section.children ?? []).findIndex((child) => child.type === 'page' && child.path === pagePath);
    if (index !== -1) {
      return { section: section.title, position: index + 1 };
    }
  }
  return undefined;
}

/** Takes every link to the page out of the menu; a section left empty goes too. */
export function removePageFromMenu(navigation: Navigation, pagePath: string): MenuWithoutPage {
  const wasInMenu = menuPlacementOf(navigation, pagePath) !== undefined;
  return { ...dropEmptySections(removePageLinks(navigation, pagePath)), wasInMenu };
}

/** Removes the links to a page but keeps sections, even empty ones (for moves within the menu). */
export function removePageLinks(navigation: Navigation, pagePath: string): Navigation {
  const isLink = (item: NavigationItem): boolean => item.type === 'page' && item.path === pagePath;
  const items = navigation.items.filter((item) => !isLink(item))
    .map((item) => (item.type === 'section' ? { ...item, children: (item.children ?? []).filter((child) => !isLink(child)) } : item));
  return { items };
}

export function dropEmptySections(navigation: Navigation): { navigation: Navigation; removedSections: string[] } {
  const isEmptySection = (item: NavigationItem): boolean => item.type === 'section' && (item.children?.length ?? 0) === 0;
  const removedSections = navigation.items.filter(isEmptySection).map((item) => item.title);
  return { navigation: { items: navigation.items.filter((item) => !isEmptySection(item)) }, removedSections };
}

/** Points every menu link to the page at its new address and/or title. */
export function updateMenuPage(navigation: Navigation, pagePath: string, change: { path?: string; title?: string }): Navigation {
  const update = (item: NavigationItem): NavigationItem => {
    if (item.type === 'section') {
      return { ...item, children: (item.children ?? []).map(update) };
    }
    return item.type === 'page' && item.path === pagePath ? { ...item, ...change } : item;
  };
  return { items: navigation.items.map(update) };
}

/** Puts the items of one level (top level, or a section) in the given order of titles. */
export function reorderMenuLevel(navigation: Navigation, order: readonly string[], section?: string): Navigation {
  const copy = structuredClone(navigation);
  const level = section === undefined ? copy.items : childrenOf(findSection(copy, section));
  const titles = level.map((item) => item.title);
  const reordered = order.map((title) => level.find((item) => sameTitle(item.title, title)));
  const isPermutation = order.length === level.length && new Set(reordered).size === level.length && !reordered.includes(undefined);
  if (!isPermutation) {
    throw new MenuOrderMismatchError(titles);
  }
  level.splice(0, level.length, ...(reordered as NavigationItem[]));
  return copy;
}

/** Removes one menu item by title (from a section when given); a section goes with all its links. */
export function removeMenuItem(navigation: Navigation, title: string, section?: string): { navigation: Navigation; removed: NavigationItem } {
  const copy = structuredClone(navigation);
  const level = section === undefined ? copy.items : childrenOf(findSection(copy, section));
  const index = level.findIndex((item) => sameTitle(item.title, title));
  const removed = level[index];
  if (removed === undefined) {
    throw new MenuItemNotFoundError(title, level.map((item) => item.title));
  }
  level.splice(index, 1);
  return { navigation: copy, removed };
}

export function assertValidMenu(navigation: Navigation): void {
  const problems = menuProblems(navigation);
  if (problems.length > 0) {
    throw new MenuInvalidError(problems);
  }
}
