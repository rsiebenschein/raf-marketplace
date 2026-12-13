import navigationData from '../data/navigation.json';

export interface PageLink { title: string; type: 'page'; path: string }
export interface ExternalLink { title: string; type: 'external'; url: string }
export interface MenuSection { title: string; type: 'section'; children: (PageLink | ExternalLink)[] }
export type MenuItem = PageLink | ExternalLink | MenuSection;

const MAX_DEPTH = 2;

/** The menu from src/data/navigation.json, checked before every build: a broken menu stops the build. */
export function loadMenu(): MenuItem[] {
  const items: unknown = (navigationData as { items?: unknown }).items;
  if (!Array.isArray(items)) {
    throw new Error('src/data/navigation.json needs an "items" list');
  }
  return items.map((item, index) => checkMenuItem(item, `items[${String(index)}]`, 1));
}

function checkMenuItem(item: unknown, where: string, depth: number): MenuItem {
  const candidate = item as Partial<MenuSection & PageLink & ExternalLink>;
  if (typeof candidate.title !== 'string' || candidate.title.trim() === '') {
    throw new Error(`Menu ${where} needs a title`);
  }
  if (candidate.type === 'page' && typeof candidate.path === 'string' && candidate.path.startsWith('/')) {
    return { title: candidate.title, type: 'page', path: candidate.path };
  }
  if (candidate.type === 'external' && typeof candidate.url === 'string' && candidate.url.startsWith('https://')) {
    return { title: candidate.title, type: 'external', url: candidate.url };
  }
  if (candidate.type === 'section' && Array.isArray(candidate.children)) {
    return checkSection(candidate.title, candidate.children, where, depth);
  }
  throw new Error(`Menu ${where} ("${candidate.title}") must be a page with a path, an external link with an https:// url, or a section with children`);
}

function checkSection(title: string, children: unknown[], where: string, depth: number): MenuSection {
  if (depth >= MAX_DEPTH) {
    throw new Error(`Menu ${where} ("${title}") is nested too deep: menus have at most ${String(MAX_DEPTH)} levels`);
  }
  const checked = children.map((child, index) => checkMenuItem(child, `${where}.children[${String(index)}]`, depth + 1));
  return { title, type: 'section', children: checked as (PageLink | ExternalLink)[] };
}

export function isCurrentPath(linkPath: string, currentPath: string): boolean {
  const normalize = (value: string): string => value.replace(/\/+$/, '') || '/';
  return normalize(linkPath) === normalize(currentPath);
}

export function sectionContainsPath(section: MenuSection, currentPath: string): boolean {
  return section.children.some((child) => child.type === 'page' && isCurrentPath(child.path, currentPath));
}
