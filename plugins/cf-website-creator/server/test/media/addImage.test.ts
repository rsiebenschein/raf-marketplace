import { existsSync } from 'node:fs';
import { readFile, readdir, truncate, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { requireEditableSite, type EditableSite } from '../../src/history/siteChange.js';
import { addImage, MAX_INPUT_BYTES } from '../../src/media/addImage.js';
import { suggestAltText } from '../../src/media/altText.js';
import { HeicNotSupportedError, ImageSourceNotFoundError, ImageTooLargeError, ImageToolsMissingError, NotAnImageError, UnsafeSvgError } from '../../src/media/errors.js';
import { detectImageFormat } from '../../src/media/imageFormats.js';
import { loadImageLibraryFromSite } from '../../src/media/imageLibrary.js';
import { sanitizeSvg } from '../../src/media/svgSanitizer.js';
import { PageNotFoundError } from '../../src/site/errors.js';
import { createEditingSite, type EditingSiteFixture } from '../helpers/editingSite.js';
import { TempFolders } from '../helpers/tempFolders.js';

/**
 * The stored picture's bytes. sharp is given bytes, never a path: on Windows sharp keeps a file it
 * opened by path locked in its cache, and the temp folder then can't be removed (EBUSY).
 */
function readStoredImage(siteFolder: string, file: string): Promise<Buffer> {
  return readFile(path.join(siteFolder, ...file.split('/')));
}

/** A phone-style photo: 3000×2000 stored sideways (EXIF orientation 6) with EXIF data. */
function sidewaysPhoto(): Promise<Buffer> {
  return sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#c33' } }).jpeg({ quality: 90 })
    .withExif({ IFD0: { Copyright: 'Jane', Artist: 'Phone' } }).withMetadata({ orientation: 6 }).toBuffer();
}

function animatedGif(): Promise<Buffer> {
  const [width, height, frames] = [40, 20, 3];
  const raw = Buffer.alloc(width * height * frames * 4, 255);
  const frameBytes = width * height * 4;
  for (let index = 0; index < raw.length; index += 4) {
    raw[index + Math.floor(index / frameBytes)] = 0;
  }
  return sharp(raw, { raw: { width, height: height * frames, channels: 4, pageHeight: height } }).gif({ loop: 0 }).toBuffer();
}

describe('add_image (12)', () => {
  const temp = new TempFolders();
  let fixture: EditingSiteFixture;
  let site: EditableSite;
  let downloads: string;

  beforeEach(async () => {
    fixture = await createEditingSite(temp, { github: false });
    site = await requireEditableSite(fixture.folder);
    downloads = await temp.create('cfwc-downloads-');
  });
  afterEach(() => temp.removeAll());

  async function saveSource(name: string, bytes: Buffer | string): Promise<string> {
    const source = path.join(downloads, name);
    await writeFile(source, bytes);
    return source;
  }

  it('turns a big sideways phone photo into an upright WebP of at most 2400 px, without metadata, original kept in backups', async () => {
    const source = await saveSource('IMG_4821.JPG', await sidewaysPhoto());
    const added = await addImage(site, { source, page: '/about', name: 'Author at the desk' }, fixture.dependencies);
    expect(added).toMatchObject({ file: 'public/images/about/author-at-the-desk.webp', src: '/images/about/author-at-the-desk.webp', format: 'webp', width: 1600, height: 2400, originalWidth: 2000, originalHeight: 3000, resized: true, altSuggestion: 'Author at the desk' });
    const stored = await sharp(await readStoredImage(fixture.folder, added.file)).metadata();
    expect([stored.format, stored.width, stored.height, stored.exif, stored.orientation]).toEqual(['webp', 1600, 2400, undefined, undefined]);
    expect(added.originalSavedTo).toBe(path.join(fixture.backupFolder, 'originals', '2026-12-13-img-4821.jpg'));
    expect(existsSync(added.originalSavedTo ?? '')).toBe(true);
  });

  it('never upscales, avoids name clashes, and stores pages without a page under public/images', async () => {
    const source = await saveSource('logo.png', await sharp({ create: { width: 300, height: 100, channels: 4, background: '#123' } }).png().toBuffer());
    const first = await addImage(site, { source }, fixture.dependencies);
    const second = await addImage(site, { source, page: '/' }, fixture.dependencies);
    const third = await addImage(site, { source }, fixture.dependencies);
    expect([first.file, second.file, third.file]).toEqual(['public/images/logo.webp', 'public/images/home/logo.webp', 'public/images/logo-2.webp']);
    expect(first).toMatchObject({ width: 300, height: 100, resized: false });
  });

  it('keeps an animated GIF animated', async () => {
    const source = await saveSource('dance.gif', await animatedGif());
    const added = await addImage(site, { source }, fixture.dependencies);
    expect(['webp', 'gif']).toContain(added.format);
    expect((await sharp(await readStoredImage(fixture.folder, added.file), { animated: true }).metadata()).pages).toBe(3);
    expect([added.width, added.height]).toEqual([40, 20]);
  });

  it('cleans scripts and handlers out of an SVG, and refuses one that still runs code', async () => {
    const source = await saveSource('logo.svg', '<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><a href="javascript:alert(3)"><circle r="5"/></a></svg>');
    const added = await addImage(site, { source }, fixture.dependencies);
    expect(added.file).toBe('public/images/logo.svg');
    const tricky = await saveSource('tricky.svg', '<svg xmlns="http://www.w3.org/2000/svg"><set attributeName="href" to="javascript:alert(1)"/></svg>');
    await expect(addImage(site, { source: tricky }, fixture.dependencies)).rejects.toBeInstanceOf(UnsafeSvgError);
  });

  it('refuses files that are not pictures, missing files, unknown pages, and HEIC where it cannot be converted', async () => {
    const fake = await saveSource('holiday.jpg', 'this is text, not a photo');
    await expect(addImage(site, { source: fake }, fixture.dependencies)).rejects.toBeInstanceOf(NotAnImageError);
    await expect(addImage(site, { source: path.join(downloads, 'missing.jpg') }, fixture.dependencies)).rejects.toBeInstanceOf(ImageSourceNotFoundError);
    await expect(addImage(site, { source: 'relative/photo.jpg' }, fixture.dependencies)).rejects.toBeInstanceOf(ImageSourceNotFoundError);
    const png = await saveSource('a.png', await sharp({ create: { width: 10, height: 10, channels: 3, background: '#000' } }).png().toBuffer());
    await expect(addImage(site, { source: png, page: '/nope' }, fixture.dependencies)).rejects.toBeInstanceOf(PageNotFoundError);
    const heic = await saveSource('IMG_1.HEIC', Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic\0\0\0\0mif1heic', 'latin1')]));
    await expect(addImage(site, { source: heic }, { ...fixture.dependencies, platform: 'win32' })).rejects.toBeInstanceOf(HeicNotSupportedError);
    expect(await readdir(path.join(fixture.folder, 'public', 'images'))).not.toContain('a.webp');
  });

  it('asks before trying a file over 50 MB', async () => {
    const source = await saveSource('huge.jpg', await sidewaysPhoto());
    await truncate(source, MAX_INPUT_BYTES + 1);
    await expect(addImage(site, { source }, fixture.dependencies)).rejects.toBeInstanceOf(ImageTooLargeError);
  });

  it('explains when the picture tools are not installed in the site yet', async () => {
    await expect(loadImageLibraryFromSite(fixture.folder)).rejects.toBeInstanceOf(ImageToolsMissingError);
  });
});

describe('image helpers', () => {
  it('recognizes formats by their first bytes', async () => {
    const tiny = sharp({ create: { width: 4, height: 4, channels: 3, background: '#000' } });
    expect(detectImageFormat(await tiny.clone().jpeg().toBuffer())).toBe('jpeg');
    expect(detectImageFormat(await tiny.clone().png().toBuffer())).toBe('png');
    expect(detectImageFormat(await tiny.clone().webp().toBuffer())).toBe('webp');
    expect(detectImageFormat(await tiny.clone().avif().toBuffer())).toBe('avif');
    expect(detectImageFormat(await tiny.clone().tiff().toBuffer())).toBe('tiff');
    expect(detectImageFormat(await tiny.clone().gif().toBuffer())).toBe('gif');
    expect(detectImageFormat(Buffer.from('<!-- logo -->\n<svg viewBox="0 0 1 1"></svg>'))).toBe('svg');
    expect(detectImageFormat(Buffer.from('<html><svg></svg></html>'))).toBeUndefined();
    expect(detectImageFormat(Buffer.from('%PDF-1.7'))).toBeUndefined();
  });

  it('suggests alt text only from meaningful file names', () => {
    expect(suggestAltText('book-cover_final')).toBe('Book cover final');
    for (const name of ['IMG_4821', 'DSC01234', 'PXL_20261201_101010', 'Screenshot 2026-12-01 at 10.10.10', '20261201_101010', 'WhatsApp Image 2026-12-01']) {
      expect(suggestAltText(name), name).toBeUndefined();
    }
  });

  it('sanitizes SVG text', () => {
    expect(sanitizeSvg('<svg onclick="x()"><script type="x">y</script><foreignObject><p/></foreignObject><rect/></svg>')).toBe('<svg><rect/></svg>');
  });
});
