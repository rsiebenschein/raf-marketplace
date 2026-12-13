import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { STARTER_TEMPLATE_VERSION } from '../../src/create/siteDesign.js';
import { ThemeLibraryUnreadableError } from '../../src/site/errors.js';
import { menuProblems, NavigationSchema } from '../../src/site/navigation.js';
import { starterTemplatePath } from '../../src/site/templateLocation.js';
import { readThemeLibrary } from '../../src/site/themeLibrary.js';
import { readWranglerSettings } from '../../src/site/wranglerConfig.js';
import { PLUGIN_ROOT } from '../paths.js';

const TEMPLATE = starterTemplatePath(PLUGIN_ROOT);
const readTemplateFile = (relativePath: string): Promise<string> => readFile(path.join(TEMPLATE, relativePath), 'utf8');

interface TemplatePackage {
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  cfWebsiteCreator: { templateVersion: string };
}

describe('starter template (templates/astro-starter)', () => {
  it('pins exact versions, with wrangler at least 4.135 for Workers previews (G7)', async () => {
    const pkg = JSON.parse(await readTemplateFile('package.json')) as TemplatePackage;
    for (const version of Object.values({ ...pkg.dependencies, ...pkg.devDependencies })) {
      expect(version).toMatch(/^\d+\.\d+\.\d+$/);
    }
    const [major = 0, minor = 0] = (pkg.devDependencies.wrangler ?? '').split('.').map(Number);
    expect(major > 4 || (major === 4 && minor >= 135)).toBe(true);
    expect(pkg.dependencies.astro).toBeDefined();
  });

  it('records the template version create_site writes into each manifest', async () => {
    const pkg = JSON.parse(await readTemplateFile('package.json')) as TemplatePackage;
    expect(pkg.cfWebsiteCreator.templateVersion).toBe(STARTER_TEMPLATE_VERSION);
  });

  it('ships a lockfile matching package.json, so npm ci works', async () => {
    const pkg = JSON.parse(await readTemplateFile('package.json')) as TemplatePackage;
    const lock = JSON.parse(await readTemplateFile('package-lock.json')) as { packages: Record<string, { dependencies?: object; devDependencies?: object }> };
    expect(lock.packages['']?.dependencies).toEqual(pkg.dependencies);
    expect(lock.packages['']?.devDependencies).toEqual(pkg.devDependencies);
  });

  it('serves static assets with workers.dev and draft links (preview_urls) on', async () => {
    const settings = readWranglerSettings(await readTemplateFile('wrangler.jsonc')) as Record<string, unknown>;
    expect(settings).toMatchObject({ workers_dev: true, preview_urls: true, assets: { directory: './dist' } });
    expect(settings.main).toBeUndefined();
  });

  it('has a valid default menu and a _redirects file', async () => {
    const navigation = NavigationSchema.parse(JSON.parse(await readTemplateFile(path.join('src', 'data', 'navigation.json'))));
    expect(menuProblems(navigation)).toEqual([]);
    expect(await readTemplateFile(path.join('public', '_redirects'))).toMatch(/^# Old address/);
  });

  it('keeps build output, packages and .env files out of the history', async () => {
    const ignored = (await readTemplateFile('.gitignore')).split(/\r?\n/);
    expect(ignored).toEqual(expect.arrayContaining(['node_modules/', 'dist/', '.env', '.env.*']));
  });
});

describe('readThemeLibrary', () => {
  it('reads 2-3 themes with tokens and layout variants from the template', async () => {
    const themes = await readThemeLibrary(PLUGIN_ROOT);
    expect(themes.map((theme) => theme.id)).toEqual(['classic', 'garden', 'studio']);
    const layouts = new Set(themes.map((theme) => JSON.stringify(theme.layout)));
    expect(layouts.size).toBe(themes.length);
    for (const theme of themes) {
      expect(Object.keys(theme.tokens)).toEqual(expect.arrayContaining(['bg', 'ink', 'primary', 'font-heading', 'font-body']));
    }
  });

  it('explains an incomplete install', async () => {
    await expect(readThemeLibrary(path.join(PLUGIN_ROOT, 'missing'))).rejects.toBeInstanceOf(ThemeLibraryUnreadableError);
  });
});
