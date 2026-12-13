import { deleteSiteFile, readSiteTextFile } from '../sandbox/siteTextFiles.js';
import { HomePageFixedError, NothingToChangeError } from './errors.js';
import { findSection, insertMenuItem, removePageFromMenu, sectionAddressPrefix } from './menuEdits.js';
import type { NavigationItem } from './navigation.js';
import { newPageAddress } from './pageAddresses.js';
import type { PageDocument } from './pageFile.js';
import type { PageFrontmatter } from './pageSchema.js';
import { pageFileRelativePath } from './sitePlan.js';
import { loadSiteStructure, readPage, requirePage, saveNavigation, savePage, updateRedirects, type SiteStructure } from './siteStructure.js';

export const STARTER_TEXT_NOTE = '_This is starter text: tell Claude what to say here and it will rewrite this page._';

/** Page content as the tools receive it; hero and blocks are checked against the page rules (D46). */
export interface PageContentInput {
  description?: string;
  text?: string;
  hero?: unknown;
  blocks?: unknown[];
}

export interface AddPageRequest extends PageContentInput {
  title: string;
  section?: string;
  inMenu?: boolean;
  menuTitle?: string;
  position?: number;
}

export interface AddedPage {
  path: string;
  file: string;
  title: string;
  inMenu: boolean;
  section?: string;
  placeholder: boolean;
}

/** add_page (08): a new page file (starter text unless text is given), linked from the menu unless inMenu is false. */
export async function addPage(folder: string, request: AddPageRequest): Promise<AddedPage> {
  const structure = await loadSiteStructure(folder);
  const section = request.section === undefined ? undefined : findSection(structure.navigation, request.section);
  const pagePath = newPageAddress(structure.pages, section === undefined ? '' : sectionAddressPrefix(section), request.title);
  const file = pageFileRelativePath(pagePath).split('\\').join('/');
  const inMenu = request.inMenu !== false;
  const link: NavigationItem = { title: request.menuTitle ?? request.title, type: 'page', path: pagePath };
  const navigation = inMenu ? insertMenuItem(structure.navigation, link, { section: section?.title, position: request.position }) : structure.navigation;
  await savePage(folder, file, newPageDocument(request.title, request));
  await saveNavigation(folder, navigation, [...structure.pages.map((page) => page.path), pagePath]);
  await updateRedirects(folder, [], [pagePath]);
  return { path: pagePath, file, title: request.title, inMenu, section: section?.title, placeholder: request.text === undefined };
}

/** A page document from the tool input; without text it holds starter text and is marked placeholder. */
export function newPageDocument(title: string, content: PageContentInput): PageDocument {
  const placeholder = content.text === undefined;
  const body = content.text ?? `What visitors should know about ${title.toLowerCase()}.\n\n${STARTER_TEXT_NOTE}`;
  const frontmatter = { title, description: content.description, placeholder: placeholder ? true : undefined, hero: content.hero, blocks: content.blocks };
  return { frontmatter: frontmatter as PageDocument['frontmatter'], body };
}

export interface PageContentEdit extends PageContentInput {
  page: string;
  appendText?: string;
  addBlocks?: unknown[];
  removeHero?: boolean;
}

export interface EditedPage {
  path: string;
  title: string;
  changed: string[];
}

/** edit_page_content (08): change text, description, hero or blocks; the page rules are checked before saving. */
export async function editPageContent(folder: string, edit: PageContentEdit): Promise<EditedPage> {
  const structure = await loadSiteStructure(folder);
  const page = requirePage(structure, edit.page);
  const document = await readPage(folder, page);
  const changed = applyContentEdit(document, edit);
  if (changed.length === 0) {
    throw new NothingToChangeError(page.path);
  }
  await savePage(folder, page.file, document);
  return { path: page.path, title: document.frontmatter.title, changed };
}

function applyContentEdit(document: PageDocument, edit: PageContentEdit): string[] {
  const frontmatter: Record<string, unknown> = document.frontmatter;
  const changed: string[] = [];
  const set = (field: keyof PageFrontmatter, value: unknown): void => {
    frontmatter[field] = value;
    changed.push(field);
  };
  if (edit.description !== undefined) set('description', edit.description);
  if (edit.hero !== undefined) set('hero', edit.hero);
  if (edit.removeHero === true) set('hero', undefined);
  if (edit.blocks !== undefined) set('blocks', edit.blocks);
  if (edit.addBlocks !== undefined) set('blocks', [...(document.frontmatter.blocks ?? []), ...edit.addBlocks]);
  changed.push(...applyTextEdit(document, edit));
  return changed;
}

/** New text replaces the starter text and clears the placeholder flag; appended text keeps what is there. */
function applyTextEdit(document: PageDocument, edit: PageContentEdit): string[] {
  if (edit.text !== undefined) {
    document.body = edit.text;
    delete (document.frontmatter as Record<string, unknown>).placeholder;
    return ['text'];
  }
  if (edit.appendText !== undefined) {
    document.body = `${document.body.replace(STARTER_TEXT_NOTE, '').trimEnd()}\n\n${edit.appendText.trim()}`;
    return ['text'];
  }
  return [];
}

export interface RemovedPage {
  path: string;
  title: string;
  wasInMenu: boolean;
  removedSections: string[];
  linkedFrom: string[];
}

/** remove_page (08): deletes the page file and every menu link to it; reports pages that still link to it. */
export async function removePage(folder: string, pageInput: string): Promise<RemovedPage> {
  const structure = await loadSiteStructure(folder);
  const page = requirePage(structure, pageInput);
  if (page.path === '/') {
    throw new HomePageFixedError('removed');
  }
  const { title } = (await readPage(folder, page)).frontmatter;
  const menu = removePageFromMenu(structure.navigation, page.path);
  await deleteSiteFile(folder, page.file);
  const remaining = structure.pages.filter((candidate) => candidate.path !== page.path);
  await saveNavigation(folder, menu.navigation, remaining.map((candidate) => candidate.path));
  const linkedFrom = await pagesLinkingTo({ ...structure, pages: remaining }, page.path);
  return { path: page.path, title, wasInMenu: menu.wasInMenu, removedSections: menu.removedSections, linkedFrom };
}

/** Pages whose text or buttons link to the address ("/about", "(/about)", "/about#team"). */
export async function pagesLinkingTo(structure: SiteStructure, pagePath: string): Promise<string[]> {
  const escaped = pagePath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`["'(\\s]${escaped}(?=["')\\s#?]|$)`, 'm');
  const linking = await Promise.all(structure.pages.map(async (page) => {
    const { text } = await readSiteTextFile(structure.folder, page.file);
    return pattern.test(text) ? [page.path] : [];
  }));
  return linking.flat();
}
