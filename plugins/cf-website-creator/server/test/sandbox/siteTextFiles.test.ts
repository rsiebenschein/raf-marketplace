import { existsSync } from 'node:fs';
import { mkdir, readFile, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  EditTextAmbiguousError, EditTextNotFoundError, NotASiteFileError, NotATextFileError, SiteFileNotFoundError, SiteFileTooLargeError, SymlinkInSitePathError,
} from '../../src/sandbox/errors.js';
import { deleteSiteFile, MAX_TEXT_FILE_BYTES, readSiteTextFile, replaceExactlyOnce, writeSiteBinaryFile, writeSiteTextFile } from '../../src/sandbox/siteTextFiles.js';
import { TempFolders, writeFiles } from '../helpers/tempFolders.js';

/** Creates a symlink, or returns false where the OS doesn't allow it (Windows without developer mode). */
async function trySymlink(target: string, linkPath: string, type: 'dir' | 'file' | 'junction'): Promise<boolean> {
  try {
    await symlink(target, linkPath, type);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EPERM') {
      return false;
    }
    throw error;
  }
}

describe('site text files (sandboxed)', () => {
  const temp = new TempFolders();
  afterEach(() => temp.removeAll());

  it('reads, writes (creating folders), edits and deletes inside the site', async () => {
    const site = await temp.create();
    const written = await writeSiteTextFile(site, 'src\\styles\\extra.css', 'h1 { color: red; }\n');
    expect(written.relative).toBe('src/styles/extra.css');
    expect(await readSiteTextFile(site, 'src/styles/extra.css')).toEqual({ relative: 'src/styles/extra.css', text: 'h1 { color: red; }\n' });
    expect(await deleteSiteFile(site, path.join(site, 'src', 'styles', 'extra.css'))).toBe('src/styles/extra.css');
    expect(existsSync(path.join(site, 'src', 'styles', 'extra.css'))).toBe(false);
  });

  it('refuses missing files, folders, binary files and oversized text', async () => {
    const site = await temp.create();
    await writeFiles(site, { 'src/a.md': 'x' });
    await writeFile(path.join(site, 'photo.webp'), Buffer.from([0x52, 0x49, 0x46, 0x46, 0x00, 0x00]));
    await expect(readSiteTextFile(site, 'missing.md')).rejects.toBeInstanceOf(SiteFileNotFoundError);
    await expect(readSiteTextFile(site, 'src')).rejects.toBeInstanceOf(NotASiteFileError);
    await expect(writeSiteTextFile(site, 'src', 'x')).rejects.toBeInstanceOf(NotASiteFileError);
    await expect(readSiteTextFile(site, 'photo.webp')).rejects.toBeInstanceOf(NotATextFileError);
    await expect(writeSiteTextFile(site, 'big.md', 'x'.repeat(MAX_TEXT_FILE_BYTES + 1))).rejects.toBeInstanceOf(SiteFileTooLargeError);
    await expect(deleteSiteFile(site, 'src')).rejects.toBeInstanceOf(NotASiteFileError);
  });

  it('refuses a path through a linked folder, and a linked file, even when the target is inside the site', async () => {
    const site = await temp.create();
    const outside = await temp.create();
    await writeFiles(outside, { 'secret.txt': 'outside' });
    await writeFiles(site, { 'real/inside.txt': 'inside' });
    const linkedFolder = await trySymlink(outside, path.join(site, 'linked'), 'junction');
    const linkedFile = await trySymlink(path.join(site, 'real', 'inside.txt'), path.join(site, 'alias.txt'), 'file');
    if (linkedFolder) {
      await expect(readSiteTextFile(site, 'linked/secret.txt')).rejects.toBeInstanceOf(SymlinkInSitePathError);
      await expect(writeSiteTextFile(site, 'linked/new.txt', 'x')).rejects.toBeInstanceOf(SymlinkInSitePathError);
      expect(existsSync(path.join(outside, 'new.txt'))).toBe(false);
    }
    if (linkedFile) {
      await expect(writeSiteTextFile(site, 'alias.txt', 'changed')).rejects.toBeInstanceOf(SymlinkInSitePathError);
      expect(await readFile(path.join(site, 'real', 'inside.txt'), 'utf8')).toBe('inside');
    }
  });

  it('writes pictures as bytes inside the site only', async () => {
    const site = await temp.create();
    await mkdir(path.join(site, 'public'));
    const written = await writeSiteBinaryFile(site, 'public/images/a.webp', new Uint8Array([1, 2, 3]));
    expect(written.relative).toBe('public/images/a.webp');
    await expect(writeSiteBinaryFile(site, '../a.webp', new Uint8Array([1]))).rejects.toThrow();
  });
});

describe('replaceExactlyOnce', () => {
  it('replaces a unique piece of text and refuses missing or repeated text', () => {
    expect(replaceExactlyOnce('a.md', 'one two three', 'two', '2')).toBe('one 2 three');
    expect(replaceExactlyOnce('a.md', 'price $5', '$5', '$&')).toBe('price $&');
    expect(() => replaceExactlyOnce('a.md', 'one two', 'four', 'x')).toThrow(EditTextNotFoundError);
    expect(() => replaceExactlyOnce('a.md', 'one one', 'one', 'x')).toThrow(EditTextAmbiguousError);
    expect(() => replaceExactlyOnce('a.md', 'one', '', 'x')).toThrow(EditTextNotFoundError);
  });
});
