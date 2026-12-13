import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { STARTER_TEMPLATE_FOLDER } from './templateLocation.js';
import { ThemeLibraryUnreadableError } from './errors.js';

/** The theme library ships as the starter template's own src/data/themes.json (one source). */
export const THEMES_RELATIVE_PATH = path.join('src', 'data', 'themes.json');

export const ThemeSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  description: z.string().min(1),
  fonts: z.array(z.string()),
  tokens: z.record(z.string(), z.string()),
  layout: z.object({
    header: z.enum(['centered', 'left', 'banner']),
    hero: z.enum(['split', 'full', 'cover']),
    footer: z.enum(['simple', 'columns']),
  }),
});

export const ThemesFileSchema = z.object({ active: z.string(), themes: z.array(ThemeSchema).min(1) });

export type Theme = z.infer<typeof ThemeSchema>;
export type ThemesFile = z.infer<typeof ThemesFileSchema>;

export async function readThemeLibrary(pluginRoot: string): Promise<Theme[]> {
  const libraryPath = path.join(pluginRoot, STARTER_TEMPLATE_FOLDER, THEMES_RELATIVE_PATH);
  try {
    return ThemesFileSchema.parse(JSON.parse(await readFile(libraryPath, 'utf8'))).themes;
  } catch (error) {
    throw new ThemeLibraryUnreadableError(libraryPath, error);
  }
}

/** The site's src/data/themes.json: only the themes the owner wants to try, the first one active. */
export function themesFileFor(selected: readonly Theme[], activeThemeId: string): ThemesFile {
  return { active: activeThemeId, themes: [...selected] };
}
