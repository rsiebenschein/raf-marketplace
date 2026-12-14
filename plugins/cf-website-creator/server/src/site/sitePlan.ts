import path from 'node:path';
import { MenuInvalidError } from './errors.js';
import { menuProblems, type Navigation, type NavigationItem } from './navigation.js';
import { guessPageKind, homePageTitle, presetDefinitionsFor, type PageKind, type PlannedMenuItem, type SitePreset } from './presets.js';
import type { StarterTextLanguage } from './siteLanguage.js';
import { slugFromTitle, uniqueSlug } from './slugs.js';

/** One page file to create. */
export interface PlannedPage {
  path: string;
  title: string;
  kind: PageKind;
  inMenu: boolean;
}

export interface SitePlan {
  navigation: Navigation;
  pages: PlannedPage[];
}

export interface StructureRequest {
  preset: SitePreset;
  /** The owner's own menu; replaces the preset's. */
  menu?: PlannedMenuItem[];
  /** Titles of pages that exist without a menu entry; replaces the preset's. */
  hiddenPages?: string[];
  /** Language of the preset menus and of the Home page added when missing (default en). */
  language?: StarterTextLanguage;
}

/** Turns the interview's structure answers into navigation.json and the list of pages (08, 09 §4). */
export function planSiteStructure(request: StructureRequest): SitePlan {
  const language = request.language ?? 'en';
  const preset = presetDefinitionsFor(language)[request.preset];
  const menu = withHomePage(request.menu ?? preset.menu, language);
  const hidden = request.hiddenPages?.map((title) => ({ title })) ?? preset.hiddenPages;
  assertMenuDepth(menu);
  const builder = new SitePlanBuilder();
  const items = menu.map((item) => builder.addMenuItem(item));
  hidden.forEach((item) => builder.addPage(item, '', false));
  const navigation = { items };
  const problems = menuProblems(navigation);
  if (problems.length > 0) {
    throw new MenuInvalidError(problems);
  }
  return { navigation, pages: builder.pages };
}

function withHomePage(menu: readonly PlannedMenuItem[], language: StarterTextLanguage): PlannedMenuItem[] {
  const hasHome = menu.some((item) => item.children === undefined && item.url === undefined && kindOf(item) === 'home');
  return hasHome ? [...menu] : [{ title: homePageTitle(language), kind: 'home' }, ...menu];
}

function assertMenuDepth(menu: readonly PlannedMenuItem[]): void {
  const tooDeep = menu.flatMap((item) => item.children ?? []).filter((child) => (child.children?.length ?? 0) > 0);
  if (tooDeep.length > 0) {
    throw new MenuInvalidError(tooDeep.map((item) => `"${item.title}" is nested too deep: menus have at most 2 levels`));
  }
}

function kindOf(item: PlannedMenuItem): PageKind {
  return item.kind ?? guessPageKind(item.title);
}

/** Assigns unique slugs and paths while walking the menu in order. */
class SitePlanBuilder {
  readonly pages: PlannedPage[] = [];
  readonly #topLevelSlugs = new Set<string>();
  #hasHome = false;

  addMenuItem(item: PlannedMenuItem): NavigationItem {
    if (item.url !== undefined) {
      return { title: item.title, type: 'external', url: item.url };
    }
    if (item.children !== undefined && item.children.length > 0) {
      return this.#addSection(item, item.children);
    }
    return { title: item.title, type: 'page', path: this.addPage(item, '', true) };
  }

  /** Creates the page and returns its path; the first home page becomes "/". */
  addPage(item: PlannedMenuItem, parentPath: string, inMenu: boolean): string {
    const kind = kindOf(item);
    const isHome = kind === 'home' && parentPath === '' && !this.#hasHome;
    this.#hasHome ||= isHome;
    const path = isHome ? '/' : `${parentPath}/${this.#claimSlug(item.title, parentPath)}`;
    this.pages.push({ path, title: item.title, kind: isHome || kind !== 'home' ? kind : 'generic', inMenu });
    return path;
  }

  #addSection(item: PlannedMenuItem, children: readonly PlannedMenuItem[]): NavigationItem {
    const sectionPath = `/${this.#claimSlug(item.title, '')}`;
    const childItems = children.map((child) => (child.url === undefined
      ? { title: child.title, type: 'page' as const, path: this.addPage(child, sectionPath, true) }
      : { title: child.title, type: 'external' as const, url: child.url }));
    return { title: item.title, type: 'section', children: childItems };
  }

  #sectionSlugs = new Map<string, Set<string>>();

  #claimSlug(title: string, parentPath: string): string {
    const taken = parentPath === '' ? this.#topLevelSlugs : this.#slugsUnder(parentPath);
    const slug = uniqueSlug(slugFromTitle(title), taken);
    taken.add(slug);
    return slug;
  }

  #slugsUnder(parentPath: string): Set<string> {
    const existing = this.#sectionSlugs.get(parentPath) ?? new Set<string>();
    this.#sectionSlugs.set(parentPath, existing);
    return existing;
  }
}

/** Where a page's Markdown lives, relative to the site folder (any OS). */
export function pageFileRelativePath(pagePath: string, flavor: path.PlatformPath = path): string {
  const segments = pagePath === '/' ? ['index'] : pagePath.split('/').filter((segment) => segment !== '');
  const fileName = `${segments.pop() ?? 'index'}.md`;
  return flavor.join('src', 'content', 'pages', ...segments, fileName);
}
