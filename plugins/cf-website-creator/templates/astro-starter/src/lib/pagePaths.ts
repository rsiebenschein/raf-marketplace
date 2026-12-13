import type { MenuItem } from './navigation';

/** A page's address from its id: index → /, workshops/spring-retreat → /workshops/spring-retreat. */
export function pagePathOf(pageId: string): string {
  return pageId === 'index' ? '/' : `/${pageId}`;
}

/** Every menu link to a page must have a page file, or the build stops with a clear message. */
export function assertMenuPagesExist(menu: readonly MenuItem[], pagePaths: readonly string[]): void {
  const known = new Set(pagePaths);
  const linked = menu.flatMap((item) => (item.type === 'section' ? item.children : [item]));
  const missing = linked.filter((item) => item.type === 'page' && !known.has(item.path.replace(/\/+$/, '') || '/'));
  if (missing.length > 0) {
    const names = missing.map((item) => `"${item.title}" (${item.type === 'page' ? item.path : ''})`).join(', ');
    throw new Error(`The menu links to pages that don't exist: ${names}. Add a file in src/content/pages or fix src/data/navigation.json.`);
  }
}
