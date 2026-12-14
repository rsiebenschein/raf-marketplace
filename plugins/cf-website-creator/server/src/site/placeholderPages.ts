import { renderMarkdownPage } from './frontmatter.js';
import type { PlaceholderContext, StarterPageText } from './placeholderBlocks.js';
import type { StarterTextLanguage } from './siteLanguage.js';
import type { PlannedPage } from './sitePlan.js';
import { ENGLISH_STARTER_TEXT } from './starterTextEnglish.js';
import { GERMAN_STARTER_TEXT } from './starterTextGerman.js';

export type { PlaceholderContext } from './placeholderBlocks.js';

const STARTER_TEXT: Record<StarterTextLanguage, StarterPageText> = { en: ENGLISH_STARTER_TEXT, de: GERMAN_STARTER_TEXT };

/** The Markdown file for one page: placeholder text based on the brief, in the site's language, marked placeholder: true. */
export function renderPlaceholderPage(page: PlannedPage, context: PlaceholderContext): string {
  const text = STARTER_TEXT[context.language];
  const content = text.pages[page.kind](page, context);
  const description = page.kind === 'home' ? context.purpose : text.pageDescription(page.title, context.siteName);
  const frontmatter = { title: page.title, description: oneLine(description), placeholder: true, ...content.frontmatter };
  return renderMarkdownPage(frontmatter, `${content.body}\n\n${text.note}`);
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}
