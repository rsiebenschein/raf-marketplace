import themeData from '../data/themes.json';

export const HEADER_VARIANTS = ['centered', 'left', 'banner'] as const;
export const HERO_VARIANTS = ['split', 'full', 'cover'] as const;
export const FOOTER_VARIANTS = ['simple', 'columns'] as const;

export interface ThemeLayout {
  header: (typeof HEADER_VARIANTS)[number];
  hero: (typeof HERO_VARIANTS)[number];
  footer: (typeof FOOTER_VARIANTS)[number];
}

export interface Theme {
  id: string;
  name: string;
  description: string;
  /** Google Fonts families, e.g. "Lora:wght@400;700". */
  fonts: string[];
  /** Design tokens: each becomes the CSS custom property --t-<name>. */
  tokens: Record<string, string>;
  layout: ThemeLayout;
}

export interface ThemeSet {
  active: Theme;
  themes: Theme[];
}

/** The themes in src/data/themes.json; the active one is baked into every page. */
export function loadThemes(): ThemeSet {
  const { active, themes } = themeData as { active: string; themes: Theme[] };
  const activeTheme = themes.find((theme) => theme.id === active);
  if (activeTheme === undefined) {
    throw new Error(`src/data/themes.json: the active theme "${active}" is not in the themes list`);
  }
  return { active: activeTheme, themes };
}

export function themeCss(themes: readonly Theme[]): string {
  return themes.map((theme) => {
    const properties = Object.entries(theme.tokens).map(([name, value]) => `--t-${name}:${value};`).join('');
    return `:root[data-theme="${theme.id}"]{${properties}}`;
  }).join('\n');
}

export function fontsHref(theme: Theme): string | undefined {
  if (theme.fonts.length === 0) {
    return undefined;
  }
  const families = theme.fonts.map((family) => `family=${family.replace(/ /g, '+')}`).join('&');
  return `https://fonts.googleapis.com/css2?${families}&display=swap`;
}

/** The layout variants any enabled theme uses: only those are rendered. */
export function usedVariants<K extends keyof ThemeLayout>(themes: readonly Theme[], part: K): Set<ThemeLayout[K]> {
  return new Set(themes.map((theme) => theme.layout[part]));
}
