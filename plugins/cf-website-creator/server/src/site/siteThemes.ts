import { MANIFEST_FILE_NAME, readSiteManifest } from '../config/siteManifest.js';
import { readSiteTextFile, writeSiteTextFile } from '../sandbox/siteTextFiles.js';
import { ThemesFileInvalidError, UnknownThemeError, UnsafeThemeValueError } from './errors.js';
import { readThemeLibrary, THEMES_RELATIVE_PATH, ThemesFileSchema, type Theme, type ThemesFile } from './themeLibrary.js';

/**
 * Token values end up inside a <style> element (the template's themeCss): colors, sizes, font
 * lists and shadows only. No ; { } < > \ or url(), so a value can't escape its declaration.
 */
const SAFE_TOKEN_VALUE = /^(?!.*url\s*\()(?!.*expression\s*\()[#a-zA-Z0-9 .,%()'"/+-]{1,200}$/i;

export interface ThemeSummary {
  id: string;
  name: string;
  description: string;
  layout: Theme['layout'];
  active: boolean;
}

export interface ThemeOverview {
  active: string;
  /** The looks the draft theme picker offers. */
  siteThemes: ThemeSummary[];
  /** Looks from the plugin's library the site doesn't have yet. */
  moreThemes: Omit<ThemeSummary, 'active'>[];
}

export async function readSiteThemes(folder: string): Promise<ThemesFile> {
  const { text } = await readSiteTextFile(folder, THEMES_RELATIVE_PATH);
  const parsed = ThemesFileSchema.safeParse(parseThemesJson(text));
  if (!parsed.success) {
    throw new ThemesFileInvalidError(THEMES_RELATIVE_PATH, parsed.error.message);
  }
  return parsed.data;
}

function parseThemesJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new ThemesFileInvalidError(THEMES_RELATIVE_PATH, error.message);
    }
    throw error;
  }
}

/** list_themes (08): the site's looks (active marked) and the ones that could still be added. */
export async function listThemes(folder: string, pluginRoot: string): Promise<ThemeOverview> {
  const [site, library] = await Promise.all([readSiteThemes(folder), readThemeLibrary(pluginRoot)]);
  const summary = (theme: Theme): Omit<ThemeSummary, 'active'> => ({ id: theme.id, name: theme.name, description: theme.description, layout: theme.layout });
  return {
    active: site.active,
    siteThemes: site.themes.map((theme) => ({ ...summary(theme), active: theme.id === site.active })),
    moreThemes: library.filter((theme) => !site.themes.some((own) => own.id === theme.id)).map(summary),
  };
}

export interface SetThemeRequest {
  theme: string;
  layout?: Partial<Theme['layout']>;
  tokens?: Record<string, string>;
  pruneOthers?: boolean;
}

export interface ThemeChange {
  active: string;
  name: string;
  addedFromLibrary: boolean;
  changedSettings: string[];
  removedThemes: string[];
}

/** set_theme (08): makes a look active (adding it from the library if needed), applies overrides, syncs the manifest. */
export async function setTheme(folder: string, pluginRoot: string, request: SetThemeRequest): Promise<ThemeChange> {
  const site = await readSiteThemes(folder);
  const { theme, addedFromLibrary } = await findOrAddTheme(site, request.theme, pluginRoot);
  const changedSettings = applyThemeOverrides(theme, request);
  const kept = request.pruneOthers === true ? [theme] : site.themes;
  const removedThemes = site.themes.filter((other) => !kept.includes(other)).map((other) => other.name);
  await writeSiteTextFile(folder, THEMES_RELATIVE_PATH, `${JSON.stringify({ active: theme.id, themes: kept }, null, 2)}\n`);
  await syncManifestTheme(folder, theme.id);
  return { active: theme.id, name: theme.name, addedFromLibrary, changedSettings, removedThemes };
}

async function findOrAddTheme(site: ThemesFile, themeId: string, pluginRoot: string): Promise<{ theme: Theme; addedFromLibrary: boolean }> {
  const own = site.themes.find((theme) => theme.id === themeId);
  if (own !== undefined) {
    return { theme: own, addedFromLibrary: false };
  }
  const library = await readThemeLibrary(pluginRoot);
  const fromLibrary = library.find((theme) => theme.id === themeId);
  if (fromLibrary === undefined) {
    throw new UnknownThemeError([themeId], [...new Set([...site.themes, ...library].map((theme) => theme.id))]);
  }
  site.themes.push(fromLibrary);
  return { theme: fromLibrary, addedFromLibrary: true };
}

/** Names of tokens whose values could break out of the theme's CSS. */
export function unsafeTokenNames(tokens: Record<string, string>): string[] {
  return Object.entries(tokens).filter(([, value]) => !SAFE_TOKEN_VALUE.test(value)).map(([name]) => name);
}

function applyThemeOverrides(theme: Theme, request: SetThemeRequest): string[] {
  const tokens = request.tokens ?? {};
  const unknown = Object.keys(tokens).filter((name) => !(name in theme.tokens));
  const refused = [...unknown, ...unsafeTokenNames(tokens)];
  if (refused.length > 0) {
    throw new UnsafeThemeValueError(refused);
  }
  Object.assign(theme.tokens, tokens);
  const layout = request.layout ?? {};
  Object.assign(theme.layout, layout);
  return [...Object.keys(tokens), ...Object.keys(layout).map((part) => `layout.${part}`)];
}

/** The manifest's activeTheme mirrors themes.json (D45). */
async function syncManifestTheme(folder: string, themeId: string): Promise<void> {
  await readSiteManifest(folder);
  const { text } = await readSiteTextFile(folder, MANIFEST_FILE_NAME);
  const manifest = JSON.parse(text) as Record<string, unknown>;
  await writeSiteTextFile(folder, MANIFEST_FILE_NAME, `${JSON.stringify({ ...manifest, activeTheme: themeId }, null, 2)}\n`);
}
