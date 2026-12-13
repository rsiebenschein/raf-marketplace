import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { FolderNotFoundError, NotAFolderError, RelativeFolderError } from '../../src/config/errors.js';
import { assertExistingFolder, findUnsafeFolderReason, isSamePath } from '../../src/config/folderPaths.js';
import { TempFolders, writeFiles } from '../helpers/tempFolders.js';

describe('isSamePath', () => {
  it('ignores case, trailing separators and slash direction on Windows', () => {
    expect(isSamePath('C:\\Users\\Jane\\Site\\', 'c:/users/jane/site', path.win32)).toBe(true);
    expect(isSamePath('C:\\Users\\Jane\\Site', 'D:\\Users\\Jane\\Site', path.win32)).toBe(false);
  });

  it('is case-sensitive on POSIX', () => {
    expect(isSamePath('/Users/jane/Site/', '/Users/jane/Site', path.posix)).toBe(true);
    expect(isSamePath('/Users/jane/Site', '/users/jane/site', path.posix)).toBe(false);
  });
});

describe('findUnsafeFolderReason', () => {
  it('flags Windows drive roots and the home folder in any letter case', () => {
    expect(findUnsafeFolderReason('C:\\', 'C:\\Users\\Jane', path.win32)).toBe('drive-root');
    expect(findUnsafeFolderReason('G:\\', 'C:\\Users\\Jane', path.win32)).toBe('drive-root');
    expect(findUnsafeFolderReason('c:\\users\\jane\\', 'C:\\Users\\Jane', path.win32)).toBe('home-folder');
    expect(findUnsafeFolderReason('C:\\Users\\Jane\\Website', 'C:\\Users\\Jane', path.win32)).toBeUndefined();
  });

  it('flags / and the home folder on POSIX', () => {
    expect(findUnsafeFolderReason('/', '/Users/jane', path.posix)).toBe('drive-root');
    expect(findUnsafeFolderReason('/Users/jane/', '/Users/jane', path.posix)).toBe('home-folder');
    expect(findUnsafeFolderReason('/Users/jane/Website', '/Users/jane', path.posix)).toBeUndefined();
  });
});

describe('assertExistingFolder', () => {
  const temp = new TempFolders();
  afterEach(() => temp.removeAll());

  it('returns an existing absolute folder, resolved', async () => {
    const folder = await temp.create();
    expect(await assertExistingFolder(`${folder}${path.sep}`)).toBe(folder);
  });

  it('refuses relative paths, missing folders and files', async () => {
    const folder = await temp.create();
    await writeFiles(folder, { 'file.txt': 'x' });
    await expect(assertExistingFolder('relative/site')).rejects.toBeInstanceOf(RelativeFolderError);
    await expect(assertExistingFolder(path.join(folder, 'missing'))).rejects.toBeInstanceOf(FolderNotFoundError);
    await expect(assertExistingFolder(path.join(folder, 'file.txt'))).rejects.toBeInstanceOf(NotAFolderError);
  });
});
