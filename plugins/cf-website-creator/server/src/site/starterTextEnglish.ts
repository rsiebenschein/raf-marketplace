import { cardsBlock, homeButtons, placeholderImage, registerButtons, type StarterPageText } from './placeholderBlocks.js';

const PICTURE = 'Placeholder picture';

/** English starter pages (the default for every language without its own starter text). */
export const ENGLISH_STARTER_TEXT: StarterPageText = {
  note: '_This is starter text: tell Claude what to say here and it will rewrite this page._',
  pageDescription: (pageTitle, siteName) => `${pageTitle} at ${siteName}`,
  pages: {
    home: (_page, context) => ({
      frontmatter: { hero: { heading: context.siteName, text: context.purpose, image: placeholderImage(1), imageAlt: PICTURE, buttons: homeButtons(context) } },
      body: `## Welcome\n\nA warm welcome, and a few sentences about what visitors will find here.\n\n**Who it's for:** ${context.audience}.`,
    }),
    about: (_page, { siteName, audience }) => ({
      frontmatter: { blocks: [{ type: 'image', src: placeholderImage(2), alt: PICTURE, align: 'wide' }] },
      body: `## The story behind ${siteName}\n\nA few paragraphs about who is behind ${siteName}, how it started and why it matters to ${audience}.`,
    }),
    contact: (_page, { siteName }) => ({
      frontmatter: { blocks: [{ type: 'contact', heading: 'Get in touch', text: `Questions, invitations or just hello: ${siteName} would love to hear from you.` }] },
      body: 'How and when to get in touch, and how soon visitors can expect an answer.',
    }),
    services: (_page, { audience }) => ({
      frontmatter: { blocks: [cardsBlock('What we offer', ['First service', 'Second service', 'Third service'], 'A sentence or two about this.')] },
      body: `An overview of what is offered and who it is for: ${audience}.`,
    }),
    gallery: () => ({
      frontmatter: { blocks: [{ type: 'gallery', images: [1, 2, 3].map((n) => ({ src: placeholderImage(n), alt: `${PICTURE} ${String(n)}` })) }] },
      body: 'A few words about these photos.',
    }),
    work: () => ({
      frontmatter: { blocks: [cardsBlock('Selected work', ['First project', 'Second project', 'Third project'], 'What it was and what came out of it.', PICTURE)] },
      body: 'A short introduction to the work shown here.',
    }),
    events: (page) => ({
      frontmatter: { blocks: [{ type: 'events', heading: `Upcoming ${page.title.toLowerCase()}`, events: [] }] },
      body: 'Dates, places and how to take part. New dates appear here as soon as they are announced.',
    }),
    venue: () => ({ frontmatter: {}, body: '## Getting there\n\nThe address, directions, parking and accessibility. Once the address is known, a map can be shown here.' }),
    register: (_page, context) => ({ frontmatter: { blocks: registerButtons(context, 'Register by email') }, body: 'How to register, what it costs and the deadline.' }),
    faq: (_page, { siteName }) => ({
      frontmatter: {},
      body: `### What is ${siteName}?\n\nA short answer.\n\n### Who is it for?\n\nA short answer.\n\n### How do I get in touch?\n\nA short answer.`,
    }),
    book: (page) => ({
      frontmatter: { blocks: [{ type: 'image', src: placeholderImage(3), alt: 'Placeholder for the book cover', align: 'right' }, { type: 'quote', text: 'A line from a review or a reader goes here.', author: 'Reviewer name' }] },
      body: `What *${page.title}* is about, who it is for, and where to buy it.`,
    }),
    books: () => ({ frontmatter: {}, body: 'An overview of every book, newest first.' }),
    generic: (page, { siteName }) => ({ frontmatter: {}, body: `What visitors should know about ${page.title.toLowerCase()} at ${siteName}.` }),
  },
};
