import { deleteSiteFile } from '../sandbox/siteTextFiles.js';
import { HomePageFixedError } from './errors.js';
import { dropEmptySections, findSection, insertMenuItem, menuPlacementOf, removePageLinks, sectionAddressPrefix, updateMenuPage } from './menuEdits.js';
import type { Navigation } from './navigation.js';
import { lastSegmentOf, parentAddressOf, slugsTakenUnder } from './pageAddresses.js';
import type { PageDocument } from './pageFile.js';
import type { SitePageFile } from './sitePages.js';
import { pageFileRelativePath } from './sitePlan.js';
import { loadSiteStructure, readPage, requirePage, saveNavigation, savePage, updateRedirects, type SiteStructure } from './siteStructure.js';
import { slugFromTitle, uniqueSlug } from './slugs.js';

export interface MovePageRequest {
  page: string;
  /** Section title; leave out for the top level of the menu. */
  section?: string;
  position?: number;
}

export interface MovedPage {
  from: string;
  to: string;
  title: string;
  section?: string;
  removedSections: string[];
  redirected: boolean;
}

/** move_page (08): new place in the menu, and a new address under that section with a redirect from the old one. */
export async function movePage(folder: string, request: MovePageRequest): Promise<MovedPage> {
  const structure = await loadSiteStructure(folder);
  const page = requireMovablePage(structure, request.page, 'moved');
  const document = await readPage(folder, page);
  const withoutLink = removePageLinks(structure.navigation, page.path);
  const section = request.section === undefined ? undefined : findSection(withoutLink, request.section);
  const parent = section === undefined ? '' : sectionAddressPrefix(section);
  const to = parent === parentAddressOf(page.path) ? page.path : freeAddressUnder(structure.pages, parent, lastSegmentOf(page.path));
  const menuTitle = menuTitleOf(structure.navigation, page.path) ?? document.frontmatter.title;
  const inserted = insertMenuItem(withoutLink, { title: menuTitle, type: 'page', path: to }, { section: section?.title, position: request.position });
  const { navigation, removedSections } = dropEmptySections(inserted);
  await relocatePage(structure, { page, document, to, navigation });
  return { from: page.path, to, title: document.frontmatter.title, section: section?.title, removedSections, redirected: to !== page.path };
}

export interface RenamePageRequest {
  page: string;
  title: string;
  menuTitle?: string;
  changeAddress?: boolean;
}

export interface RenamedPage {
  from: string;
  to: string;
  oldTitle: string;
  title: string;
  redirected: boolean;
}

/** rename_page (08): new title in the page and the menu; by default a matching address with a redirect. */
export async function renamePage(folder: string, request: RenamePageRequest): Promise<RenamedPage> {
  const structure = await loadSiteStructure(folder);
  const page = requirePage(structure, request.page);
  const document = await readPage(folder, page);
  const oldTitle = document.frontmatter.title;
  retitleDocument(document, oldTitle, request.title);
  const keepsAddress = request.changeAddress === false || page.path === '/';
  const to = keepsAddress ? page.path : renamedAddress(structure.pages, page.path, request.title);
  const navigation = updateMenuPage(structure.navigation, page.path, { title: request.menuTitle ?? request.title, path: to });
  await relocatePage(structure, { page, document, to, navigation });
  return { from: page.path, to, oldTitle, title: request.title, redirected: to !== page.path };
}

function requireMovablePage(structure: SiteStructure, pageInput: string, action: string): SitePageFile {
  const page = requirePage(structure, pageInput);
  if (page.path === '/') {
    throw new HomePageFixedError(action);
  }
  return page;
}

function retitleDocument(document: PageDocument, oldTitle: string, title: string): void {
  document.frontmatter.title = title;
  const hero = document.frontmatter.hero;
  if (hero?.heading === oldTitle) {
    hero.heading = title;
  }
}

function renamedAddress(pages: readonly SitePageFile[], pagePath: string, title: string): string {
  const slug = slugFromTitle(title);
  return slug === lastSegmentOf(pagePath) ? pagePath : freeAddressUnder(pages, parentAddressOf(pagePath), slug);
}

function freeAddressUnder(pages: readonly SitePageFile[], parent: string, slug: string): string {
  return `${parent}/${uniqueSlug(slug, slugsTakenUnder(pages, parent))}`;
}

function menuTitleOf(navigation: Navigation, pagePath: string): string | undefined {
  const placement = menuPlacementOf(navigation, pagePath);
  if (placement?.position === undefined) {
    return undefined;
  }
  const level = placement.section === undefined ? navigation.items : navigation.items.find((item) => item.title === placement.section)?.children ?? [];
  return level[placement.position - 1]?.title;
}

interface Relocation {
  page: SitePageFile;
  document: PageDocument;
  to: string;
  navigation: Navigation;
}

/** Writes the page at its (possibly new) address, the menu, and the redirect from the old address (D49). */
async function relocatePage(structure: SiteStructure, { page, document, to, navigation }: Relocation): Promise<void> {
  const file = to === page.path ? page.file : pageFileRelativePath(to);
  await savePage(structure.folder, file, document);
  if (to !== page.path) {
    await deleteSiteFile(structure.folder, page.file);
  }
  const pagePaths = structure.pages.map((candidate) => (candidate.path === page.path ? to : candidate.path));
  await saveNavigation(structure.folder, navigation, pagePaths);
  if (to !== page.path) {
    await updateRedirects(structure.folder, [{ from: page.path, to }]);
  }
}
