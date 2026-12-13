import { z } from 'astro/zod';

/** Only these embeds are allowed (no raw <script> or <iframe> in pages): YouTube, Vimeo, Google Maps. */
const youtubeId = z.string().regex(/^[A-Za-z0-9_-]{11}$/, 'a YouTube video id has 11 characters');
const vimeoId = z.string().regex(/^\d{5,12}$/, 'a Vimeo video id is a number');
const link = z.string().regex(/^(\/|https:\/\/|mailto:|tel:)/, 'links start with /, https://, mailto: or tel:');
const imagePath = z.string().regex(/^(\/|https:\/\/)/, 'pictures start with / (a file in public/) or https://');

const picture = z.object({ src: imagePath, alt: z.string(), caption: z.string().optional() });
const button = z.object({ label: z.string().min(1), url: link, style: z.enum(['primary', 'secondary']).default('primary') });

const imageBlock = picture.extend({ type: z.literal('image'), align: z.enum(['left', 'right', 'center', 'wide']).default('center') });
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
const cardsBlock = z.object({ type: z.literal('cards'), heading: z.string().optional(), columns: z.union([z.literal(2), z.literal(3)]).default(3), cards: z.array(card).min(1) });
const contactBlock = z.object({ type: z.literal('contact'), heading: z.string().optional(), text: z.string().optional() });

export const blockSchema = z.union([imageBlock, galleryBlock, buttonsBlock, quoteBlock, videoBlock, mapBlock, eventsBlock, cardsBlock, contactBlock]);

const hero = z.object({
  heading: z.string().min(1),
  text: z.string().optional(),
  image: imagePath.optional(),
  imageAlt: z.string().optional(),
  buttons: z.array(button).default([]),
});

export const pageSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  /** True while the page still holds the starter text. */
  placeholder: z.boolean().default(false),
  hero: hero.optional(),
  /** Shown after the page text, in this order. */
  blocks: z.array(blockSchema).default([]),
});

export type Block = z.infer<typeof blockSchema>;
export type Hero = z.infer<typeof hero>;
export type Button = z.infer<typeof button>;
