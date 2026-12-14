import { afterEach, describe, expect, it } from 'vitest';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { auditBuiltImages, listBuiltFiles } from '../../src/build/imageAudit.js';
import { TempFolders, writeFiles } from '../helpers/tempFolders.js';

describe('auditBuiltImages (12 → Audits)', () => {
  const temp = new TempFolders();
  afterEach(() => temp.removeAll());

  async function builtSite(pages: Record<string, string>, images: Record<string, number>): Promise<string> {
    const dist = await temp.create('cfwc-dist-');
    await writeFiles(dist, pages);
    for (const [image, kilobytes] of Object.entries(images)) {
      await writeFiles(dist, { [image]: '' });
      await writeFile(path.join(dist, image), Buffer.alloc(kilobytes * 1024));
    }
    return dist;
  }

  it('finds big pictures, missing descriptions and picture-heavy pages', async () => {
    const gallery = Array.from({ length: 12 }, (_, index) => `<img src="/images/g/${String(index)}.webp" alt="Photo ${String(index)}">`).join('');
    const images = Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`images/g/${String(index)}.webp`, 450]));
    const dist = await builtSite({
      'index.html': '<img src="/images/hero.jpg" alt="">\n<IMG SRC=\'/images/logo.svg\' ALT=\'Logo\'>',
      'about/index.html': '<img alt src="/images/hero.jpg?v=2"><img src="https://cdn.example/x.png">',
      'gallery/index.html': gallery,
      '404.html': '<p>Not found</p>',
    }, { 'images/hero.jpg': 800, 'images/logo.svg': 2, ...images });
    expect(await auditBuiltImages(dist)).toEqual({
      largeImages: [{ image: '/images/hero.jpg', kilobytes: 800 }],
      missingAlt: [{ page: '/', image: '/images/hero.jpg' }, { page: '/about', image: '/images/hero.jpg?v=2' }, { page: '/about', image: 'https://cdn.example/x.png' }],
      heavyPages: [{ page: '/gallery', megabytes: 5.3 }],
    });
  });

  it('a clean site has nothing to report; files are listed as web addresses', async () => {
    const dist = await builtSite({ 'index.html': '<img src="/a%20b.webp" alt="A">' }, { 'a b.webp': 10 });
    expect(await auditBuiltImages(dist)).toEqual({ largeImages: [], missingAlt: [], heavyPages: [] });
    expect((await listBuiltFiles(dist)).sort()).toEqual(['/a b.webp', '/index.html']);
  });
});
