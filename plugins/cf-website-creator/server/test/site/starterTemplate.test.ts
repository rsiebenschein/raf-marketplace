import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { STARTER_TEMPLATE_VERSION } from '../../src/create/siteDesign.js';
import { ThemeLibraryUnreadableError } from '../../src/site/errors.js';
import { menuProblems, NavigationSchema } from '../../src/site/navigation.js';
import { starterTemplatePath } from '../../src/site/templateLocation.js';
import { readThemeLibrary } from '../../src/site/themeLibrary.js';
import { readWranglerSettings } from '../../src/site/wranglerConfig.js';
import { contrastRatio } from '../helpers/colorContrast.js';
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

const REQUIRED_TOKENS = ['bg', 'surface', 'ink', 'muted', 'primary', 'primary-ink', 'accent', 'line', 'font-heading', 'font-body', 'radius', 'shadow', 'heading-weight'];

/** Foreground token, background token, minimum ratio: page text, menus, links and buttons, event dates. */
const CONTRAST_PAIRS: [string, string, number][] = [
  ['ink', 'bg', 4.5], ['ink', 'surface', 4.5], ['muted', 'bg', 4.5], ['muted', 'surface', 4.5],
  ['primary', 'bg', 4.5], ['primary', 'surface', 4.5], ['primary-ink', 'primary', 4.5],
  ['accent', 'bg', 3], ['accent', 'surface', 3],
];

describe('readThemeLibrary', () => {
  it('reads the 10 themes (M8), each with every token and its own mix of layout variants', async () => {
    const themes = await readThemeLibrary(PLUGIN_ROOT);
    expect(themes.map((theme) => theme.id)).toEqual(['classic', 'garden', 'studio', 'coast', 'elegant', 'sunny', 'heritage', 'blossom', 'minimal', 'night']);
    const layouts = new Set(themes.map((theme) => JSON.stringify(theme.layout)));
    expect(layouts.size).toBe(themes.length);
    for (const theme of themes) {
      expect(Object.keys(theme.tokens), theme.id).toEqual(expect.arrayContaining(REQUIRED_TOKENS));
      expect(theme.description, theme.id).toMatch(/Good for .+\.$/);
    }
  });

  it('keeps text readable in every theme (WCAG AA: 4.5:1 for text, 3:1 for the accent)', async () => {
    for (const theme of await readThemeLibrary(PLUGIN_ROOT)) {
      for (const [foreground, background, minimum] of CONTRAST_PAIRS) {
        const ratio = contrastRatio(theme.tokens[foreground] ?? '', theme.tokens[background] ?? '');
        expect(ratio, `${theme.id}: ${foreground} on ${background}`).toBeGreaterThanOrEqual(minimum);
      }
    }
  });

  it('loads the heading weight each theme asks for', async () => {
    for (const theme of await readThemeLibrary(PLUGIN_ROOT)) {
      const weights = theme.fonts.flatMap((font) => font.split('wght@')[1]?.split(';') ?? []);
      expect(weights, theme.id).toContain(theme.tokens['heading-weight']);
    }
  });

  it('explains an incomplete install', async () => {
    await expect(readThemeLibrary(path.join(PLUGIN_ROOT, 'missing'))).rejects.toBeInstanceOf(ThemeLibraryUnreadableError);
  });

  it("keeps the template's own words in src/lib/uiText.ts, in English and German (D75)", async () => {
    const components = ['src/layouts/BaseLayout.astro', 'src/components/NavMenu.astro', 'src/components/ThemeSwitcher.astro', 'src/components/Hero.astro', 'src/components/blocks/CardsBlock.astro', 'src/components/blocks/EventsBlock.astro', 'src/components/blocks/ContactBlock.astro', 'src/pages/404.astro'];
    const english = ['Skip to content', 'Main menu', 'Try a look', 'Read more', 'No dates announced', 'Get in touch', 'Placeholder picture', 'Page not found', 'Go to the home page'];
    for (const file of components) {
      const text = await readTemplateFile(file);
      expect(english.filter((phrase) => text.includes(phrase)), file).toEqual([]);
      expect(text, file).toContain('uiText');
    }
    const uiText = await readTemplateFile('src/lib/uiText.ts');
    const keysOf = (name: string): string[] => [...(new RegExp(`const ${name}: UiText = \\{([^}]*)\\}`).exec(uiText)?.[1] ?? '').matchAll(/^\s+(\w+):/gm)].map((match) => match[1] ?? '');
    expect(keysOf('GERMAN')).toEqual(keysOf('ENGLISH'));
    expect(keysOf('ENGLISH').length).toBeGreaterThan(10);
  });
});

