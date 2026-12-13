import { z } from 'zod';

/** Menus have at most two levels: a section's children are pages or external links (08). */
export const MAX_MENU_DEPTH = 2;

/** src/data/navigation.json: items[] of title/type/path/url/children (D36). */
export interface NavigationItem {
  title: string;
  type: 'page' | 'external' | 'section';
  path?: string;
  url?: string;
  children?: NavigationItem[];
}

export interface Navigation {
  items: NavigationItem[];
}

const NavigationItemSchema: z.ZodType<NavigationItem> = z.lazy(() => z.object({
  title: z.string().min(1),
  type: z.enum(['page', 'external', 'section']),
  path: z.string().optional(),
  url: z.string().optional(),
  children: z.array(NavigationItemSchema).optional(),
}));

/** The shape only; menuProblems adds the rules (depth, paths, links). */
export const NavigationSchema: z.ZodType<Navigation> = z.object({ items: z.array(NavigationItemSchema) });

/** Every rule the menu breaks, in plain language; empty when the menu is valid. */
export function menuProblems(navigation: Navigation): string[] {
  const seenPaths = new Set<string>();
  return navigation.items.flatMap((item) => itemProblems(item, 1, seenPaths));
}

function itemProblems(item: NavigationItem, depth: number, seenPaths: Set<string>): string[] {
  const label = `"${item.title}"`;
  switch (item.type) {
    case 'page':
      return pageLinkProblems(item, label, seenPaths);
    case 'external':
      return isHttpsUrl(item.url) ? [] : [`${label} needs a web address starting with https://`];
    case 'section':
      return sectionProblems(item, label, depth, seenPaths);
  }
}

function pageLinkProblems(item: NavigationItem, label: string, seenPaths: Set<string>): string[] {
  if (item.path === undefined || !isPagePath(item.path)) {
    return [`${label} needs a page address like /about`];
  }
  if (seenPaths.has(item.path)) {
    return [`${label} links to ${item.path}, which is already in the menu`];
  }
  seenPaths.add(item.path);
  return [];
}

function sectionProblems(item: NavigationItem, label: string, depth: number, seenPaths: Set<string>): string[] {
  if (depth >= MAX_MENU_DEPTH) {
    return [`${label} is nested too deep: menus have at most ${String(MAX_MENU_DEPTH)} levels`];
  }
  const children = item.children ?? [];
  const empty = children.length === 0 ? [`${label} is a menu section without any pages`] : [];
  return [...empty, ...children.flatMap((child) => itemProblems(child, depth + 1, seenPaths))];
}

/** "/" or lowercase slug segments: /about, /workshops/spring-retreat. */
export function isPagePath(value: string): boolean {
  return value === '/' || /^(?:\/[a-z0-9]+(?:-[a-z0-9]+)*){1,2}$/.test(value);
}

function isHttpsUrl(value: string | undefined): boolean {
  return value !== undefined && URL.canParse(value) && new URL(value).protocol === 'https:';
}

/** Every page address the menu links to, in menu order. */
export function menuPagePaths(navigation: Navigation): string[] {
  return navigation.items.flatMap((item) => [item, ...(item.children ?? [])])
    .flatMap((item) => (item.type === 'page' && item.path !== undefined ? [item.path] : []));
}
