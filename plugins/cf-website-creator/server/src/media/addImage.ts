import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { hasErrorCode } from '../errors/siteError.js';
import type { EditableSite } from '../history/siteChange.js';
import { writeSiteBinaryFile } from '../sandbox/siteTextFiles.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { listSitePages } from '../site/sitePages.js';
import { PageNotFoundError } from '../site/errors.js';
import { normalizePagePath } from '../site/siteStructure.js';
import { slugFromTitle } from '../site/slugs.js';
import { ImageSourceNotFoundError, ImageTooLargeError, NotAnImageError, UnsafeSvgError } from './errors.js';
import { convertHeicToJpeg } from './heicConversion.js';
import { detectImageFormat, type ImageFormat } from './imageFormats.js';
import type { ImageLibrary } from './imageLibrary.js';
import { optimizeAnimatedGif, optimizeBitmap } from './imagePipeline.js';
import { keepOriginalInBackups } from './originalCopy.js';
import { sanitizeSvg, svgStillHasActiveContent } from './svgSanitizer.js';
import { suggestAltText } from './altText.js';

export const MAX_INPUT_BYTES = 50 * 1024 * 1024;
export const HARD_MAX_INPUT_BYTES = 200 * 1024 * 1024;
export const LARGE_IMAGE_WARNING_BYTES = 500 * 1024;
const IMAGES_FOLDER = ['public', 'images'];

export interface AddImageRequest {
  source: string;
  page?: string;
  name?: string;
  tryLargeFile?: boolean;
}

interface StoredImage {
  data: Buffer;
  extension: 'webp' | 'gif' | 'svg';
  width?: number;
  height?: number;
  originalWidth?: number;
  originalHeight?: number;
  resized: boolean;
}

export interface AddedImage {
  file: string;
  src: string;
  format: StoredImage['extension'];
  width?: number;
  height?: number;
  bytes: number;
  originalBytes: number;
  originalWidth?: number;
  originalHeight?: number;
  resized: boolean;
  convertedFrom?: ImageFormat;
  altSuggestion?: string;
  originalSavedTo?: string;
  warnings: string[];
}

/** add_image (12): check, convert, downscale to one WebP master in public/images/<page>/, keep the original in backups. */
export async function addImage(site: EditableSite, request: AddImageRequest, dependencies: ServerDependencies): Promise<AddedImage> {
  const input = await readImageSource(request.source, request.tryLargeFile === true);
  const detected = detectImageFormat(input);
  if (detected === undefined) {
    throw new NotAnImageError(request.source);
  }
  const bitmap = detected === 'heic' ? await convertHeicToJpeg(request.source, dependencies.platform) : input;
  const stored = await storeableImage(detected, bitmap, request.source, () => dependencies.loadImageLibrary(site.folder));
  const target = await imageTarget(site.folder, request, stored.extension);
  const written = await writeSiteBinaryFile(site.folder, target, stored.data);
  const today = dependencies.now().toISOString().slice(0, 10);
  const originalSavedTo = await keepOriginalInBackups(request.source, site.manifest.siteId, dependencies.locations, today);
  return describeAddedImage({ stored, relative: written.relative, input, detected, request, originalSavedTo });
}

async function readImageSource(source: string, tryLargeFile: boolean): Promise<Buffer> {
  const bytes = await sourceSize(source);
  const limit = tryLargeFile ? HARD_MAX_INPUT_BYTES : MAX_INPUT_BYTES;
  if (bytes > limit) {
    throw new ImageTooLargeError(source, bytes, limit, !tryLargeFile);
  }
  return readFile(source);
}

async function sourceSize(source: string): Promise<number> {
  try {
    const stats = path.isAbsolute(source) ? await stat(source) : undefined;
    if (stats?.isFile() !== true) {
      throw new ImageSourceNotFoundError(source);
    }
    return stats.size;
  } catch (error) {
    if (hasErrorCode(error, 'ENOENT') || hasErrorCode(error, 'ENOTDIR')) {
      throw new ImageSourceNotFoundError(source);
    }
    throw error;
  }
}

async function storeableImage(format: ImageFormat, input: Buffer, source: string, loadLibrary: () => Promise<ImageLibrary>): Promise<StoredImage> {
  if (format === 'svg') {
    return { data: Buffer.from(safeSvgText(input, source), 'utf8'), extension: 'svg', resized: false };
  }
  const library = await loadLibrary();
  const animated = (format === 'gif' || format === 'webp') && ((await library(input, { animated: true }).metadata()).pages ?? 1) > 1;
  return animated && format === 'gif' ? optimizeAnimatedGif(library, input, source) : optimizeBitmap(library, input, animated, source);
}

function safeSvgText(input: Buffer, source: string): string {
  const sanitized = sanitizeSvg(input.toString('utf8'));
  if (svgStillHasActiveContent(sanitized)) {
    throw new UnsafeSvgError(source);
  }
  return sanitized;
}

/** public/images/<page folder>/<name>.<ext>, never overwriting a picture already there. */
async function imageTarget(siteFolder: string, request: AddImageRequest, extension: string): Promise<string> {
  const folderSegments = [...IMAGES_FOLDER, ...(await pageImageFolder(siteFolder, request.page))];
  const stem = slugFromTitle(request.name ?? path.basename(request.source, path.extname(request.source)));
  return freeImageName(siteFolder, folderSegments, stem, extension);
}

async function pageImageFolder(siteFolder: string, page: string | undefined): Promise<string[]> {
  if (page === undefined) {
    return [];
  }
  const wanted = normalizePagePath(page);
  const pages = await listSitePages(siteFolder);
  if (!pages.some((candidate) => candidate.path === wanted)) {
    throw new PageNotFoundError(wanted, pages.map((candidate) => candidate.path));
  }
  return wanted === '/' ? ['home'] : wanted.slice(1).split('/');
}

function freeImageName(siteFolder: string, folderSegments: string[], stem: string, extension: string): string {
  const taken = (name: string): boolean => ['webp', 'gif', 'svg'].some((known) => existsSync(path.join(siteFolder, ...folderSegments, `${name}.${known}`)));
  let name = stem;
  for (let suffix = 2; taken(name); suffix += 1) {
    name = `${stem}-${String(suffix)}`;
  }
  return [...folderSegments, `${name}.${extension}`].join('/');
}

interface AddedImageParts {
  stored: StoredImage;
  relative: string;
  input: Buffer;
  detected: ImageFormat;
  request: AddImageRequest;
  originalSavedTo?: string;
}

function describeAddedImage({ stored, relative, input, detected, request, originalSavedTo }: AddedImageParts): AddedImage {
  const kilobytes = Math.round(stored.data.length / 1024);
  const warnings = stored.data.length > LARGE_IMAGE_WARNING_BYTES ? [`The picture is still ${String(kilobytes)} KB; pages load faster with pictures under 500 KB.`] : [];
  const altSuggestion = suggestAltText(request.name ?? path.basename(request.source, path.extname(request.source)));
  return {
    file: relative, src: `/${relative.split('/').slice(1).join('/')}`, format: stored.extension,
    width: stored.width, height: stored.height, originalWidth: stored.originalWidth, originalHeight: stored.originalHeight,
    resized: stored.resized, bytes: stored.data.length, originalBytes: input.length,
    convertedFrom: detected === 'heic' ? detected : undefined, altSuggestion, originalSavedTo, warnings,
  };
}
