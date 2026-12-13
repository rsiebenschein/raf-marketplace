import { renderMarkdownPage, type FrontmatterValue } from './frontmatter.js';
import type { PageKind } from './presets.js';
import type { PlannedPage } from './sitePlan.js';

/** What the interview said about the site; drives the starter text of every page. */
export interface PlaceholderContext {
  siteName: string;
  purpose: string;
  audience: string;
  /** The first other page in the menu: the home page's button points there. */
  firstOtherPage?: Pick<PlannedPage, 'path' | 'title'>;
  publicEmail?: string;
}

interface PageContent {
  frontmatter: Record<string, FrontmatterValue | undefined>;
  body: string;
}

const NOTE = '_This is starter text: tell Claude what to say here and it will rewrite this page._';
const IMAGE = (n: number): string => `/images/placeholder-${String(n)}.svg`;

/** The Markdown file for one page: placeholder text based on the brief, marked placeholder: true. */
export function renderPlaceholderPage(page: PlannedPage, context: PlaceholderContext): string {
  const content = PAGE_CONTENT[page.kind](page, context);
  const description = page.kind === 'home' ? context.purpose : `${page.title} at ${context.siteName}`;
  const frontmatter = { title: page.title, description: oneLine(description), placeholder: true, ...content.frontmatter };
  return renderMarkdownPage(frontmatter, `${content.body}\n\n${NOTE}`);
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

type ContentWriter = (page: PlannedPage, context: PlaceholderContext) => PageContent;

const PAGE_CONTENT: Record<PageKind, ContentWriter> = {
  home: homeContent,
  about: (_page, { siteName, audience }) => ({
    frontmatter: { blocks: [{ type: 'image', src: IMAGE(2), alt: 'Placeholder picture', align: 'wide' }] },
    body: `## The story behind ${siteName}\n\nA few paragraphs about who is behind ${siteName}, how it started and why it matters to ${audience}.`,
  }),
  contact: (_page, { siteName }) => ({
    frontmatter: { blocks: [{ type: 'contact', heading: 'Get in touch', text: `Questions, invitations or just hello: ${siteName} would love to hear from you.` }] },
    body: 'How and when to get in touch, and how soon visitors can expect an answer.',
  }),
  services: (_page, { audience }) => ({
    frontmatter: { blocks: [cards('What we offer', ['First service', 'Second service', 'Third service'], 'A sentence or two about this.')] },
    body: `An overview of what is offered and who it is for: ${audience}.`,
  }),
  gallery: () => ({
    frontmatter: { blocks: [{ type: 'gallery', images: [1, 2, 3].map((n) => ({ src: IMAGE(n), alt: `Placeholder picture ${String(n)}` })) }] },
    body: 'A few words about these photos.',
  }),
  work: () => ({
    frontmatter: { blocks: [cards('Selected work', ['First project', 'Second project', 'Third project'], 'What it was and what came out of it.', true)] },
    body: 'A short introduction to the work shown here.',
  }),
  events: (page) => ({
    frontmatter: { blocks: [{ type: 'events', heading: `Upcoming ${page.title.toLowerCase()}`, events: [] }] },
    body: 'Dates, places and how to take part. New dates appear here as soon as they are announced.',
  }),
  venue: () => ({ frontmatter: {}, body: '## Getting there\n\nThe address, directions, parking and accessibility. Once the address is known, a map can be shown here.' }),
  register: registerContent,
  faq: (_page, { siteName }) => ({
    frontmatter: {},
    body: `### What is ${siteName}?\n\nA short answer.\n\n### Who is it for?\n\nA short answer.\n\n### How do I get in touch?\n\nA short answer.`,
  }),
  book: (page) => ({
    frontmatter: { blocks: [{ type: 'image', src: IMAGE(3), alt: 'Placeholder for the book cover', align: 'right' }, { type: 'quote', text: 'A line from a review or a reader goes here.', author: 'Reviewer name' }] },
    body: `What *${page.title}* is about, who it is for, and where to buy it.`,
  }),
  books: () => ({ frontmatter: {}, body: 'An overview of every book, newest first.' }),
  generic: (page, { siteName }) => ({ frontmatter: {}, body: `What visitors should know about ${page.title.toLowerCase()} at ${siteName}.` }),
};

function homeContent(_page: PlannedPage, context: PlaceholderContext): PageContent {
  const buttons = context.firstOtherPage === undefined ? [] : [{ label: context.firstOtherPage.title, url: context.firstOtherPage.path }];
  return {
    frontmatter: { hero: { heading: context.siteName, text: context.purpose, image: IMAGE(1), imageAlt: 'Placeholder picture', buttons } },
    body: `## Welcome\n\nA warm welcome, and a few sentences about what visitors will find here.\n\n**Who it's for:** ${context.audience}.`,
  };
}

function registerContent(_page: PlannedPage, context: PlaceholderContext): PageContent {
  const blocks = context.publicEmail === undefined ? [] : [{ type: 'buttons', buttons: [{ label: 'Register by email', url: `mailto:${context.publicEmail}` }] }];
  return { frontmatter: { blocks }, body: 'How to register, what it costs and the deadline.' };
}

function cards(heading: string, titles: readonly string[], text: string, withImages = false): FrontmatterValue {
  const items = titles.map((title, index) => ({ title, text, ...(withImages ? { image: IMAGE(index + 1), imageAlt: 'Placeholder picture' } : {}) }));
  return { type: 'cards', heading, columns: 3, cards: items };
}
