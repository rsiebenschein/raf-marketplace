import type { SitePageFile } from './sitePages.js';
import { slugFromTitle, uniqueSlug } from './slugs.js';

/** Addresses the site itself uses: a page can't take them. */
const RESERVED_SLUGS = ['404'];

/** "/workshops/spring" → "/workshops"; "/about" → "". */
export function parentAddressOf(pagePath: string): string {
  return pagePath.slice(0, pagePath.lastIndexOf('/'));
}

export function lastSegmentOf(pagePath: string): string {
  return pagePath.slice(pagePath.lastIndexOf('/') + 1);
}

/** Slugs already used by pages directly under a parent address. */
export function slugsTakenUnder(pages: readonly SitePageFile[], parent: string): Set<string> {
  const taken = pages.filter((page) => page.path !== '/' && parentAddressOf(page.path) === parent).map((page) => lastSegmentOf(page.path));
  return new Set([...taken, ...RESERVED_SLUGS]);
}

/** A free address for a new page with this title under the parent ("" = top level). */
export function newPageAddress(pages: readonly SitePageFile[], parent: string, title: string): string {
  return `${parent}/${uniqueSlug(slugFromTitle(title), slugsTakenUnder(pages, parent))}`;
}

/** A free folder for a new menu section: not the folder of any existing pages. */
export function newSectionAddress(pages: readonly SitePageFile[], title: string): string {
  const folders = new Set(pages.map((page) => page.path.split('/')).filter((segments) => segments.length > 2).map((segments) => segments[1] ?? ''));
  return `/${uniqueSlug(slugFromTitle(title), new Set([...folders, ...RESERVED_SLUGS]))}`;
}
