import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { EditTextAmbiguousError, EditTextNotFoundError, NotATextFileError, SiteFileTooLargeError } from './errors.js';
import { assertExistingSiteFile, assertWritableSiteFile, resolveSitePath, type SitePath } from './siteSandbox.js';

/** Pages, settings and styles are small; anything bigger is not something to edit as text. */
export const MAX_TEXT_FILE_BYTES = 1024 * 1024;

export interface SiteTextFile {
  relative: string;
  text: string;
}

export async function readSiteTextFile(siteRoot: string, requested: string): Promise<SiteTextFile> {
  const sitePath = await resolveSitePath(siteRoot, requested);
  const stats = await assertExistingSiteFile(sitePath);
  assertTextSize(sitePath.relative, stats.size);
  return { relative: sitePath.relative, text: decodeText(sitePath.relative, await readFile(sitePath.absolute)) };
}

/** Writes (or replaces) a text file inside the site, creating its folders. Returns the checked path. */
export async function writeSiteTextFile(siteRoot: string, requested: string, text: string): Promise<SitePath> {
  const sitePath = await resolveSitePath(siteRoot, requested);
  assertTextSize(sitePath.relative, Buffer.byteLength(text, 'utf8'));
  await assertWritableSiteFile(sitePath);
  await mkdir(path.dirname(sitePath.absolute), { recursive: true });
  await writeFile(sitePath.absolute, text, 'utf8');
  return sitePath;
}

/** Writes bytes (a picture) inside the site, creating its folders. */
export async function writeSiteBinaryFile(siteRoot: string, requested: string, bytes: Uint8Array): Promise<SitePath> {
  const sitePath = await resolveSitePath(siteRoot, requested);
  await assertWritableSiteFile(sitePath);
  await mkdir(path.dirname(sitePath.absolute), { recursive: true });
  await writeFile(sitePath.absolute, bytes);
  return sitePath;
}

export async function deleteSiteFile(siteRoot: string, requested: string): Promise<string> {
  const sitePath = await resolveSitePath(siteRoot, requested);
  await assertExistingSiteFile(sitePath);
  await rm(sitePath.absolute);
  return sitePath.relative;
}

/** The text with exactly one occurrence of oldText replaced; zero or several occurrences are refused. */
export function replaceExactlyOnce(relative: string, text: string, oldText: string, newText: string): string {
  const occurrences = oldText === '' ? 0 : text.split(oldText).length - 1;
  if (occurrences === 0) {
    throw new EditTextNotFoundError(relative);
  }
  if (occurrences > 1) {
    throw new EditTextAmbiguousError(relative, occurrences);
  }
  const index = text.indexOf(oldText);
  return text.slice(0, index) + newText + text.slice(index + oldText.length);
}

function assertTextSize(relative: string, bytes: number): void {
  if (bytes > MAX_TEXT_FILE_BYTES) {
    throw new SiteFileTooLargeError(relative, bytes, MAX_TEXT_FILE_BYTES);
  }
}

function decodeText(relative: string, bytes: Buffer): string {
  if (bytes.includes(0)) {
    throw new NotATextFileError(relative);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch (error) {
    if (error instanceof TypeError) {
      throw new NotATextFileError(relative);
    }
    throw error;
  }
}
