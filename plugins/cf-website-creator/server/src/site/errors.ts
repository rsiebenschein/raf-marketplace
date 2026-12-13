import { SiteError } from '../errors/siteError.js';

export class ThemeLibraryUnreadableError extends SiteError {
  readonly code = 'THEME_LIBRARY_UNREADABLE';
  constructor(libraryPath: string, cause: unknown) {
    super(
      "The collection of looks (themes) that comes with the plugin couldn't be read, so it may not be fully installed. Reinstalling or updating the plugin should fix this.",
      `Cannot read or parse the theme library ${libraryPath}`,
      { cause },
    );
  }
}

export class UnknownThemeError extends SiteError {
  readonly code = 'UNKNOWN_THEME';
  constructor(themeIds: readonly string[], available: readonly string[]) {
    super(
      `I don't have a look called ${themeIds.map((id) => `"${id}"`).join(', ')}. The looks available are: ${available.join(', ')}.`,
      `Unknown theme id(s) ${themeIds.join(', ')}; library has ${available.join(', ')}`,
    );
  }
}

export class MenuInvalidError extends SiteError {
  readonly code = 'MENU_INVALID';
  constructor(problems: readonly string[]) {
    super(
      `The menu can't be built like that: ${problems.join('; ')}.`,
      `Menu rules broken: ${problems.join('; ')}`,
    );
  }
}

export class WranglerConfigUnreadableError extends SiteError {
  readonly code = 'WRANGLER_CONFIG_UNREADABLE';
  constructor(configPath: string, cause: unknown) {
    super(
      "The website's Cloudflare settings file (wrangler.jsonc) is damaged, so I didn't change it. I can restore it from the site's history.",
      `Cannot parse ${configPath}`,
      { cause },
    );
  }
}
