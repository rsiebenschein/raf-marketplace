import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { pageSchema } from './lib/pageSchema';

/**
 * Every page is one Markdown file in src/content/pages. The folder path is the address:
 * workshops/spring-retreat.md → /workshops/spring-retreat, index.md → /.
 */
const pages = defineCollection({
  loader: glob({
    pattern: '**/*.md',
    base: './src/content/pages',
    generateId: ({ entry }) => entry.replace(/\.md$/, '').replace(/(^|\/)index$/, '') || 'index',
  }),
  schema: pageSchema,
});

export const collections = { pages };
