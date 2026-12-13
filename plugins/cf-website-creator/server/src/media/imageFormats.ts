/** Formats add_image accepts (12), recognized by their first bytes, never by the file name. */
export type ImageFormat = 'jpeg' | 'png' | 'webp' | 'avif' | 'gif' | 'tiff' | 'svg' | 'heic';

const HEIC_BRANDS = ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'];
const SVG_START = /^\uFEFF?\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*(?:<!DOCTYPE[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/i;
const SVG_SNIFF_BYTES = 4096;

export function detectImageFormat(bytes: Uint8Array): ImageFormat | undefined {
  return detectBitmapFormat(bytes) ?? detectIsoMediaFormat(bytes) ?? (looksLikeSvg(bytes) ? 'svg' : undefined);
}

function detectBitmapFormat(bytes: Uint8Array): ImageFormat | undefined {
  const ascii = (start: number, end: number): string => Buffer.from(bytes.subarray(start, end)).toString('latin1');
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }
  if (ascii(0, 8) === '\x89PNG\r\n\x1a\n') {
    return 'png';
  }
  if (ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a') {
    return 'gif';
  }
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') {
    return 'webp';
  }
  return ascii(0, 4) === 'II*\x00' || ascii(0, 4) === 'MM\x00*' ? 'tiff' : undefined;
}

/** AVIF and HEIC are both ISO media files: an "ftyp" box naming brands. */
function detectIsoMediaFormat(bytes: Uint8Array): ImageFormat | undefined {
  const header = Buffer.from(bytes.subarray(0, 64));
  if (header.toString('latin1', 4, 8) !== 'ftyp') {
    return undefined;
  }
  const boxSize = Math.min(header.readUInt32BE(0), header.length);
  const brands = header.toString('latin1', 8, boxSize);
  if (brands.includes('avif') || brands.includes('avis')) {
    return 'avif';
  }
  return HEIC_BRANDS.some((brand) => brands.includes(brand)) ? 'heic' : undefined;
}

function looksLikeSvg(bytes: Uint8Array): boolean {
  return SVG_START.test(Buffer.from(bytes.subarray(0, SVG_SNIFF_BYTES)).toString('utf8'));
}
