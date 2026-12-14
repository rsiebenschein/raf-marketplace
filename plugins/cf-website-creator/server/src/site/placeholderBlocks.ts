import type { FrontmatterValue } from './frontmatter.js';
import type { PageKind } from './presets.js';
import type { StarterTextLanguage } from './siteLanguage.js';
import type { PlannedPage } from './sitePlan.js';

/** What the interview said about the site; drives the starter text of every page. */
export interface PlaceholderContext {
  siteName: string;
  purpose: string;
  audience: string;
  /** The first other page in the menu: the home page's button points there. */
  firstOtherPage?: Pick<PlannedPage, 'path' | 'title'>;
  publicEmail?: string;
  language: StarterTextLanguage;
}

export interface PageContent {
  frontmatter: Record<string, FrontmatterValue | undefined>;
  body: string;
}

export type ContentWriter = (page: PlannedPage, context: PlaceholderContext) => PageContent;

/** Everything one language says on starter pages. */
export interface StarterPageText {
  note: string;
  pageDescription: (pageTitle: string, siteName: string) => string;
  pages: Record<PageKind, ContentWriter>;
}

export const placeholderImage = (n: number): string => `/images/placeholder-${String(n)}.svg`;

/** A cards block with three placeholder cards; with pictureAlt, each card gets a placeholder picture. */
export function cardsBlock(heading: string, titles: readonly string[], text: string, pictureAlt?: string): FrontmatterValue {
  const items = titles.map((title, index) => ({ title, text, ...(pictureAlt === undefined ? {} : { image: placeholderImage(index + 1), imageAlt: pictureAlt }) }));
  return { type: 'cards', heading, columns: 3, cards: items };
}

/** The home page's button to the first other page in the menu, if there is one. */
export function homeButtons(context: PlaceholderContext): FrontmatterValue[] {
  return context.firstOtherPage === undefined ? [] : [{ label: context.firstOtherPage.title, url: context.firstOtherPage.path }];
}

/** A "register by email" button when the site shows an email address. */
export function registerButtons(context: PlaceholderContext, label: string): FrontmatterValue[] {
  return context.publicEmail === undefined ? [] : [{ type: 'buttons', buttons: [{ label, url: `mailto:${context.publicEmail}` }] }];
}
