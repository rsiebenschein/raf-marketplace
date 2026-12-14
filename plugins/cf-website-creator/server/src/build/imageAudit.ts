import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

/** 12 → Audits: thresholds for the warnings build_site gives. */
export const LARGE_IMAGE_BYTES = 500 * 1024;
export const HEAVY_PAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_EXTENSIONS = new Set(['.webp', '.jpg', '.jpeg', '.png', '.gif', '.avif', '.svg']);
const IMG_TAG = /<img\b[^>]*>/gi;
const ATTRIBUTE = /\s([a-z-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/gi;

export interface ImageAudit {
  largeImages: { image: string; kilobytes: number }[];
  missingAlt: { page: string; image: string }[];
  heavyPages: { page: string; megabytes: number }[];
}

interface BuiltSite {
  /** Web address (/images/a.webp) → size in bytes, for every image in the output. */
  imageSizes: Map<string, number>;
  /** Web address of the page (/about) → its HTML. */
  pages: Map<string, string>;
}

/** Images over 500 KB, pictures without a description, and pages with more than ~5 MB of pictures (12). */
export async function auditBuiltImages(outputDir: string): Promise<ImageAudit> {
  const site = await readBuiltSite(outputDir);
  const audit: ImageAudit = { largeImages: largeImages(site.imageSizes), missingAlt: [], heavyPages: [] };
  for (const [page, html] of site.pages) {
    const images = imageTags(html);
    audit.missingAlt.push(...images.filter((image) => (image.alt ?? '').trim() === '').map((image) => ({ page, image: image.src })));
    const bytes = pageImageBytes(images, site.imageSizes);
    if (bytes > HEAVY_PAGE_BYTES) {
      audit.heavyPages.push({ page, megabytes: Math.round(bytes / 104_857.6) / 10 });
    }
  }
  return audit;
}

/** Every file below the folder, as web addresses (/about/index.html). */
export async function listBuiltFiles(outputDir: string): Promise<string[]> {
  const entries = await readdir(outputDir, { recursive: true, withFileTypes: true });
  return entries.filter((entry) => entry.isFile())
    .map((entry) => `/${path.relative(outputDir, path.join(entry.parentPath, entry.name)).split(path.sep).join('/')}`);
}

async function readBuiltSite(outputDir: string): Promise<BuiltSite> {
  const site: BuiltSite = { imageSizes: new Map(), pages: new Map() };
  for (const address of await listBuiltFiles(outputDir)) {
    const filePath = path.join(outputDir, ...address.split('/'));
    if (IMAGE_EXTENSIONS.has(path.extname(address).toLowerCase())) {
      site.imageSizes.set(address, (await stat(filePath)).size);
    } else if (address.endsWith('.html')) {
      site.pages.set(pageAddress(address), await readFile(filePath, 'utf8'));
    }
  }
  return site;
}

/** /about/index.html → /about, /index.html → /, /404.html → /404. */
function pageAddress(file: string): string {
  const withoutIndex = file.replace(/\/index\.html$/, '').replace(/\.html$/, '');
  return withoutIndex === '' ? '/' : withoutIndex;
}

function largeImages(imageSizes: ReadonlyMap<string, number>): ImageAudit['largeImages'] {
  return [...imageSizes].filter(([, bytes]) => bytes > LARGE_IMAGE_BYTES).map(([image, bytes]) => ({ image, kilobytes: Math.round(bytes / 1024) }));
}

function imageTags(html: string): { src: string; alt?: string }[] {
  return [...html.matchAll(IMG_TAG)].map((match) => {
    const attributes = new Map([...match[0].matchAll(ATTRIBUTE)].map((attribute) => [attribute[1]?.toLowerCase() ?? '', attribute[2] ?? attribute[3] ?? attribute[4] ?? '']));
    const alt = attributes.get('alt');
    return alt === undefined ? { src: attributes.get('src') ?? '' } : { src: attributes.get('src') ?? '', alt };
  });
}

/** Each distinct local picture on the page counts once; pictures from other websites aren't measured. */
function pageImageBytes(images: readonly { src: string }[], imageSizes: ReadonlyMap<string, number>): number {
  const local = new Set(images.map((image) => image.src.split(/[?#]/)[0] ?? '').filter((src) => src.startsWith('/') && !src.startsWith('//')));
  return [...local].reduce((total, src) => total + (imageSizes.get(decodeAddress(src)) ?? 0), 0);
}

function decodeAddress(src: string): string {
  try {
    return decodeURI(src);
  } catch (error) {
    if (error instanceof URIError) {
      return src;
    }
    throw error;
  }
}
