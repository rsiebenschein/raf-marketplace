import { MenuSectionExistsError } from './errors.js';
import { dropEmptySections, insertMenuItem, removeMenuItem, reorderMenuLevel, sameTitle } from './menuEdits.js';
import type { NavigationItem } from './navigation.js';
import { newPageAddress, newSectionAddress } from './pageAddresses.js';
import { newPageDocument } from './pageOperations.js';
import type { SitePageFile } from './sitePages.js';
import { pageFileRelativePath } from './sitePlan.js';
import { loadSiteStructure, saveNavigation, savePage, updateRedirects } from './siteStructure.js';

export interface AddMenuSectionRequest {
  title: string;
  pages: string[];
  position?: number;
}

export interface AddedMenuSection {
  title: string;
  pages: { title: string; path: string }[];
}

/** add_menu_section (08): a section needs at least one page, so its pages are created with starter text. */
export async function addMenuSection(folder: string, request: AddMenuSectionRequest): Promise<AddedMenuSection> {
  const structure = await loadSiteStructure(folder);
  if (structure.navigation.items.some((item) => sameTitle(item.title, request.title))) {
    throw new MenuSectionExistsError(request.title);
  }
  const prefix = newSectionAddress(structure.pages, request.title);
  const created: SitePageFile[] = [];
  const pages = request.pages.map((title) => {
    const pagePath = newPageAddress([...structure.pages, ...created], prefix, title);
    created.push({ path: pagePath, file: pageFileRelativePath(pagePath) });
    return { title, path: pagePath };
  });
  const section: NavigationItem = { title: request.title, type: 'section', children: pages.map(({ title, path }) => ({ title, type: 'page', path })) };
  const navigation = insertMenuItem(structure.navigation, section, { position: request.position });
  await Promise.all(created.map((page, index) => savePage(folder, page.file, newPageDocument(pages[index]?.title ?? '', {}))));
  await saveNavigation(folder, navigation, [...structure.pages, ...created].map((page) => page.path));
  await updateRedirects(folder, [], created.map((page) => page.path));
  return { title: request.title, pages };
}

export interface AddExternalLinkRequest {
  title: string;
  url: string;
  section?: string;
  position?: number;
}

/** add_external_link (08): a menu link to another website (https only, checked with the menu rules). */
export async function addExternalLink(folder: string, request: AddExternalLinkRequest): Promise<AddExternalLinkRequest> {
  const structure = await loadSiteStructure(folder);
  const link: NavigationItem = { title: request.title, type: 'external', url: request.url.trim() };
  const navigation = insertMenuItem(structure.navigation, link, { section: request.section, position: request.position });
  await saveNavigation(folder, navigation, structure.pages.map((page) => page.path));
  return { ...request, url: request.url.trim() };
}

/** reorder_menu (08): every item of the level, in the new order. Returns the new order. */
export async function reorderMenu(folder: string, order: readonly string[], section?: string): Promise<string[]> {
  const structure = await loadSiteStructure(folder);
  const navigation = reorderMenuLevel(structure.navigation, order, section);
  await saveNavigation(folder, navigation, structure.pages.map((page) => page.path));
  return order.map((title) => title.trim());
}

export interface RemovedMenuItem {
  title: string;
  type: NavigationItem['type'];
  /** Pages that still exist at these addresses, now without a menu link. */
  pagesKept: string[];
  /** A section left without items is removed too. */
  removedSections: string[];
}

/** remove_menu_item (08): takes the item out of the menu; pages stay, reachable by their address. */
export async function removeMenuItemFromMenu(folder: string, title: string, section?: string): Promise<RemovedMenuItem> {
  const structure = await loadSiteStructure(folder);
  const { navigation: withoutItem, removed } = removeMenuItem(structure.navigation, title, section);
  const { navigation, removedSections } = dropEmptySections(withoutItem);
  await saveNavigation(folder, navigation, structure.pages.map((page) => page.path));
  const linked = [removed, ...(removed.children ?? [])].flatMap((item) => (item.type === 'page' && item.path !== undefined ? [item.path] : []));
  return { title: removed.title, type: removed.type, pagesKept: linked, removedSections };
}
