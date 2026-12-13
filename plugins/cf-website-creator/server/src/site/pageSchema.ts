import { z } from 'zod';

/**
 * The same rules as the starter template's src/lib/pageSchema.ts (D46), so the MCP refuses a page
 * before writing it instead of the build failing later. A test keeps the block types in step.
 */
const youtubeId = z.string().regex(/^[A-Za-z0-9_-]{11}$/, 'a YouTube video id has 11 characters');
const vimeoId = z.string().regex(/^\d{5,12}$/, 'a Vimeo video id is a number');
const link = z.string().regex(/^(\/|https:\/\/|mailto:|tel:)/, 'links start with /, https://, mailto: or tel:');
const imagePath = z.string().regex(/^(\/|https:\/\/)/, 'pictures start with / (a file in public/) or https://');

const picture = z.object({ src: imagePath, alt: z.string(), caption: z.string().optional() });
const button = z.object({ label: z.string().min(1), url: link, style: z.enum(['primary', 'secondary']).optional() });

const imageBlock = picture.extend({ type: z.literal('image'), align: z.enum(['left', 'right', 'center', 'wide']).optional() });
const galleryBlock = z.object({ type: z.literal('gallery'), heading: z.string().optional(), images: z.array(picture).min(1) });
const buttonsBlock = z.object({ type: z.literal('buttons'), buttons: z.array(button).min(1) });
const quoteBlock = z.object({ type: z.literal('quote'), text: z.string().min(1), author: z.string().optional(), source: z.string().optional() });
const videoBlock = z.discriminatedUnion('provider', [
  z.object({ type: z.literal('video'), provider: z.literal('youtube'), id: youtubeId, title: z.string().min(1) }),
  z.object({ type: z.literal('video'), provider: z.literal('vimeo'), id: vimeoId, title: z.string().min(1) }),
]);
const mapBlock = z.object({ type: z.literal('map'), query: z.string().min(1), title: z.string().min(1) });
const event = z.object({
  title: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'dates are written YYYY-MM-DD'),
  time: z.string().optional(),
  place: z.string().optional(),
  url: link.optional(),
  description: z.string().optional(),
});
const eventsBlock = z.object({ type: z.literal('events'), heading: z.string().optional(), events: z.array(event) });
const card = z.object({ title: z.string().min(1), text: z.string().optional(), image: imagePath.optional(), imageAlt: z.string().optional(), url: link.optional(), linkLabel: z.string().optional() });
const cardsBlock = z.object({ type: z.literal('cards'), heading: z.string().optional(), columns: z.union([z.literal(2), z.literal(3)]).optional(), cards: z.array(card).min(1) });
const contactBlock = z.object({ type: z.literal('contact'), heading: z.string().optional(), text: z.string().optional() });

export const BLOCK_TYPES = ['image', 'gallery', 'buttons', 'quote', 'video', 'map', 'events', 'cards', 'contact'] as const;

const BLOCK_SCHEMAS: Record<(typeof BLOCK_TYPES)[number], z.ZodType> = {
  image: imageBlock, gallery: galleryBlock, buttons: buttonsBlock, quote: quoteBlock, video: videoBlock,
  map: mapBlock, events: eventsBlock, cards: cardsBlock, contact: contactBlock,
};

export const HeroSchema = z.object({
  heading: z.string().min(1),
  text: z.string().optional(),
  image: imagePath.optional(),
  imageAlt: z.string().optional(),
  buttons: z.array(button).optional(),
});

/** Front matter of a page: unknown keys are refused, like a typo the build would ignore. */
export const PageFrontmatterSchema = z.strictObject({
  title: z.string().min(1),
  description: z.string().optional(),
  placeholder: z.boolean().optional(),
  hero: HeroSchema.optional(),
  blocks: z.array(z.unknown()).optional(),
});

export type PageFrontmatter = z.infer<typeof PageFrontmatterSchema>;

/** Raw scripts, frames, forms and inline handlers stop the build (D46): refuse them up front. */
const FORBIDDEN_HTML = /<\s*(script|iframe|object|embed|form)\b|<[a-z][^>]*\son[a-z]+\s*=/i;

/** Every rule the page breaks, in plain language; empty when the page can be built. */
export function pageProblems(frontmatter: unknown, body: string): string[] {
  const parsed = PageFrontmatterSchema.safeParse(frontmatter);
  if (!parsed.success) {
    return parsed.error.issues.map((issue) => describeIssue('page settings', issue));
  }
  const blocks = (parsed.data.blocks ?? []).flatMap((block, index) => blockProblems(block, index + 1));
  return [...blocks, ...rawHtmlProblems(body)];
}

function blockProblems(block: unknown, position: number): string[] {
  const type = typeof block === 'object' && block !== null ? (block as { type?: unknown }).type : undefined;
  const schema = BLOCK_TYPES.find((known) => known === type);
  if (schema === undefined) {
    return [`block ${String(position)} has type ${JSON.stringify(type)}; allowed: ${BLOCK_TYPES.join(', ')}`];
  }
  const parsed = BLOCK_SCHEMAS[schema].safeParse(block);
  return parsed.success ? [] : parsed.error.issues.map((issue) => describeIssue(`block ${String(position)} (${schema})`, issue));
}

function rawHtmlProblems(body: string): string[] {
  const match = FORBIDDEN_HTML.exec(body);
  return match === null ? [] : [`the page text contains raw HTML that isn't allowed (${match[0].trim()}); use a block instead (video, map, buttons, gallery, quote, events, cards, contact)`];
}

function describeIssue(where: string, issue: z.core.$ZodIssue): string {
  const field = issue.path.length > 0 ? ` ${issue.path.join('.')}` : '';
  return `${where}${field}: ${issue.message}`;
}
