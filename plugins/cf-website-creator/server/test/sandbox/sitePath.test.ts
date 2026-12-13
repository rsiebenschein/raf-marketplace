import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { InvalidSitePathError, PathOutsideSiteError, ProtectedSitePathError } from '../../src/sandbox/errors.js';
import { siteRelativeSegments } from '../../src/sandbox/sitePath.js';

const POSIX_ROOT = '/Users/jane/MyWebsite';
const WINDOWS_ROOT = 'C:\\Users\\jane\\MyWebsite';

describe('siteRelativeSegments (POSIX paths)', () => {
  const segments = (requested: string): string[] => siteRelativeSegments(POSIX_ROOT, requested, path.posix);

  it('accepts relative paths with either separator, and absolute paths inside the site', () => {
    expect(segments('src/content/pages/about.md')).toEqual(['src', 'content', 'pages', 'about.md']);
    expect(segments('src\\styles\\global.css')).toEqual(['src', 'styles', 'global.css']);
    expect(segments('./src//data/./site.json')).toEqual(['src', 'data', 'site.json']);
    expect(segments('/Users/jane/MyWebsite/public/_redirects')).toEqual(['public', '_redirects']);
  });

  it('refuses anything that leaves the site', () => {
    for (const requested of ['../secrets.txt', 'src/../../x', '..\\..\\x', '/etc/passwd', '/Users/jane/MyWebsite-other/a.md', '\\\\server\\share\\a.md', '//server/share/a.md']) {
      expect(() => segments(requested), requested).toThrow(PathOutsideSiteError);
    }
  });

  it('refuses names Windows cannot store: drive letters, streams, reserved names, trailing dots', () => {
    for (const requested of ['C:\\Windows\\win.ini', 'C:foo', 'about.md:hidden', 'con', 'src/NUL.txt', 'lpt1.md', 'notes.', 'page ', 'a*b.md', 'tab\there']) {
      expect(() => segments(requested), requested).toThrow(InvalidSitePathError);
    }
  });

  it('refuses the history, packages, build output, caches and secret files', () => {
    for (const requested of ['.git/config', 'src/.GIT/x', 'node_modules/a.js', 'src/node_modules/x', 'dist/index.html', 'DIST/x', '.astro/x', '.wrangler/state', '.env', 'src/.env.local', '.dev.vars']) {
      expect(() => segments(requested), requested).toThrow(ProtectedSitePathError);
    }
  });

  it('allows dist and similar names below the top level, and refuses empty or root paths', () => {
    expect(segments('src/content/pages/dist.md')).toEqual(['src', 'content', 'pages', 'dist.md']);
    expect(segments('src/dist/x.md')).toEqual(['src', 'dist', 'x.md']);
    expect(() => segments('')).toThrow(InvalidSitePathError);
    expect(() => segments('.')).toThrow(InvalidSitePathError);
    expect(() => segments(POSIX_ROOT)).toThrow(InvalidSitePathError);
  });
});

describe('siteRelativeSegments (Windows paths)', () => {
  const segments = (requested: string): string[] => siteRelativeSegments(WINDOWS_ROOT, requested, path.win32);

  it('accepts relative paths and absolute paths inside the site, in any case of the drive letter', () => {
    expect(segments('src\\content\\pages\\about.md')).toEqual(['src', 'content', 'pages', 'about.md']);
    expect(segments('C:\\Users\\jane\\MyWebsite\\src\\data\\site.json')).toEqual(['src', 'data', 'site.json']);
    expect(segments('c:/Users/jane/MyWebsite/public/_redirects')).toEqual(['public', '_redirects']);
  });

  it('refuses other drives, network shares, the drive root and traversal', () => {
    for (const requested of ['D:\\MyWebsite\\a.md', '\\\\server\\share\\a.md', '\\Windows\\win.ini', 'C:\\Users\\jane\\a.md', '..\\a.md', 'src\\..\\..\\a.md']) {
      expect(() => segments(requested), requested).toThrow(PathOutsideSiteError);
    }
  });

  it('refuses drive-relative paths, streams and reserved names', () => {
    for (const requested of ['C:a.md', 'about.md::$DATA', 'AUX.md', 'com1']) {
      expect(() => segments(requested), requested).toThrow(InvalidSitePathError);
    }
  });
});
