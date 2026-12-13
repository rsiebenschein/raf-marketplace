import type { ImageLibrary } from './imageLibrary.js';
import { ImageUnreadableError } from './errors.js';

/** Longest edge after downscaling: 2× retina at a 1200 px layout (12). Never upscaled. */
export const MAX_IMAGE_EDGE = 2400;
export const WEBP_QUALITY = 80;

export interface OptimizedImage {
  data: Buffer;
  extension: 'webp' | 'gif';
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  resized: boolean;
}

/**
 * Turns a photo or bitmap into one WebP master: rotated upright from its EXIF, at most 2400 px,
 * metadata (including GPS) removed, colors in sRGB (sharp's defaults strip metadata and output sRGB).
 */
export async function optimizeBitmap(library: ImageLibrary, input: Buffer, animated: boolean, source: string): Promise<OptimizedImage> {
  try {
    const metadata = await library(input, { animated }).metadata();
    const original = animated ? { width: metadata.width, height: metadata.pageHeight ?? metadata.height } : metadata.autoOrient;
    const { data, info } = await library(input, { animated })
      .autoOrient()
      .resize({ width: MAX_IMAGE_EDGE, height: MAX_IMAGE_EDGE, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer({ resolveWithObject: true });
    const resized = Math.max(original.width, original.height) > MAX_IMAGE_EDGE;
    const pageHeight = info.pageHeight ?? info.height;
    return { data, extension: 'webp', width: info.width, height: pageHeight, originalWidth: original.width, originalHeight: original.height, resized };
  } catch (error) {
    if (error instanceof Error) {
      throw new ImageUnreadableError(source, error);
    }
    throw error;
  }
}

/** An animated GIF becomes an animated WebP only when that is smaller (12); otherwise the GIF stays. */
export async function optimizeAnimatedGif(library: ImageLibrary, input: Buffer, source: string): Promise<OptimizedImage> {
  const webp = await optimizeBitmap(library, input, true, source);
  return webp.data.length < input.length || webp.resized ? webp : { ...webp, data: input, extension: 'gif', width: webp.originalWidth, height: webp.originalHeight };
}
