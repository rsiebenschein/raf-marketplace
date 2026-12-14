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

export class PageFileInvalidError extends SiteError {
  readonly code = 'PAGE_INVALID';
  constructor(relativePath: string, problems: readonly string[]) {
    super(
      `That page can't be saved like this: ${problems.join('; ')}.`,
      `Page ${relativePath} breaks the page rules: ${problems.join('; ')}`,
    );
  }
}

export class MenuFileInvalidError extends SiteError {
  readonly code = 'MENU_FILE_INVALID';
  constructor(relativePath: string, reason: string) {
    super(
      "The website's menu file (src/data/navigation.json) is damaged, so I didn't change the menu. I can restore it from the site's history.",
      `Cannot use ${relativePath}: ${reason}`,
    );
  }
}

export class PageNotFoundError extends SiteError {
  readonly code = 'PAGE_NOT_FOUND';
  constructor(pagePath: string, knownPaths: readonly string[]) {
    super(
      `There's no page at ${pagePath}. The pages are: ${knownPaths.join(', ')}.`,
      `No page file for ${pagePath}`,
    );
  }
}

export class PageAddressTakenError extends SiteError {
  readonly code = 'PAGE_ADDRESS_TAKEN';
  constructor(pagePath: string) {
    super(`There's already a page at ${pagePath}. Pick another title, or change that page instead.`, `Page file for ${pagePath} already exists`);
  }
}

export class HomePageFixedError extends SiteError {
  readonly code = 'HOME_PAGE_FIXED';
  constructor(action: string) {
    super(
      `The home page always stays at the main address (/), so it can't be ${action}. You can change its text and title instead.`,
      `Refused to ${action} the home page`,
    );
  }
}

export class MenuSectionNotFoundError extends SiteError {
  readonly code = 'MENU_SECTION_NOT_FOUND';
  constructor(title: string, sections: readonly string[]) {
    const known = sections.length > 0 ? `The menu sections are: ${sections.join(', ')}.` : 'The menu has no sections yet; add_menu_section creates one.';
    super(`There's no menu section called "${title}". ${known}`, `No menu section titled ${JSON.stringify(title)}`);
  }
}

export class MenuItemNotFoundError extends SiteError {
  readonly code = 'MENU_ITEM_NOT_FOUND';
  constructor(title: string, titles: readonly string[]) {
    super(`There's no menu item called "${title}". The menu has: ${titles.join(', ')}.`, `No menu item titled ${JSON.stringify(title)}`);
  }
}

export class MenuSectionExistsError extends SiteError {
  readonly code = 'MENU_SECTION_EXISTS';
  constructor(title: string) {
    super(`The menu already has an item called "${title}". Pick another name, or add pages to that one.`, `Top-level menu item ${JSON.stringify(title)} already exists`);
  }
}

export class MenuOrderMismatchError extends SiteError {
  readonly code = 'MENU_ORDER_MISMATCH';
  constructor(expected: readonly string[]) {
    super(
      `To reorder, list every item at that level exactly once. They are: ${expected.join(', ')}.`,
      `Order does not match the items ${expected.join(', ')}`,
    );
  }
}

export class ThemesFileInvalidError extends SiteError {
  readonly code = 'THEMES_FILE_INVALID';
  constructor(relativePath: string, reason: string) {
    super(
      "The website's looks file (src/data/themes.json) is damaged, so I didn't change the look. I can restore it from the site's history.",
      `Cannot use ${relativePath}: ${reason}`,
    );
  }
}

export class UnsafeThemeValueError extends SiteError {
  readonly code = 'UNSAFE_THEME_VALUE';
  constructor(names: readonly string[]) {
    super(
      `These look settings have values I can't use: ${names.join(', ')}. Use plain colors (#3d6b4f), sizes (1.25rem) or font names.`,
      `Rejected theme token values for ${names.join(', ')}`,
    );
  }
}

export class SiteFileContentInvalidError extends SiteError {
  readonly code = 'SITE_FILE_CONTENT_INVALID';
  constructor(relativePath: string, reason: string) {
    super(
      `I didn't save ${relativePath}: the website couldn't be built with it (${reason}).`,
      `Refused content for ${relativePath}: ${reason}`,
    );
  }
}

export class PageStillInMenuError extends SiteError {
  readonly code = 'PAGE_STILL_IN_MENU';
  constructor(pagePath: string) {
    super(
      `The menu still links to ${pagePath}, so deleting just its file would break the website. remove_page takes the page down and fixes the menu in one go.`,
      `delete_file refused: ${pagePath} is linked from navigation.json`,
    );
  }
}

export class NothingToChangeError extends SiteError {
  readonly code = 'NOTHING_TO_CHANGE';
  constructor(pagePath: string) {
    super(`No change was given for ${pagePath}: say what the text, description, banner or blocks should be.`, `edit_page_content for ${pagePath} without any field`);
  }
}

export class InvalidSiteLanguageError extends SiteError {
  readonly code = 'INVALID_SITE_LANGUAGE';
  constructor(language: string) {
    super(
      `"${language}" isn't a language code I can use for the website. Please use a short code such as en (English), de (German), fr (French) or de-CH (Swiss German).`,
      `Site language ${JSON.stringify(language)} is not a BCP 47 language tag`,
    );
  }
}
