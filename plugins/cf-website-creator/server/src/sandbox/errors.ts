import { SiteError } from '../errors/siteError.js';

export class PathOutsideSiteError extends SiteError {
  readonly code = 'PATH_OUTSIDE_SITE';
  constructor(requested: string, siteRoot: string) {
    super(
      "That file isn't inside the website folder, so I won't touch it. I can only read and change the website's own files.",
      `Path ${JSON.stringify(requested)} resolves outside the site root ${siteRoot}`,
    );
  }
}

export class InvalidSitePathError extends SiteError {
  readonly code = 'INVALID_SITE_PATH';
  constructor(requested: string, reason: string) {
    super(
      `"${requested}" isn't a file name I can use in the website folder (${reason}). Use a path inside the site like src/content/pages/about.md.`,
      `Rejected site path ${JSON.stringify(requested)}: ${reason}`,
    );
  }
}

export class ProtectedSitePathError extends SiteError {
  readonly code = 'PROTECTED_SITE_PATH';
  constructor(requested: string, protectedPart: string) {
    super(
      `"${requested}" belongs to the website's machinery (${protectedPart}), not its content, so I leave it alone.`,
      `Path ${JSON.stringify(requested)} touches the protected entry ${protectedPart}`,
    );
  }
}

export class SymlinkInSitePathError extends SiteError {
  readonly code = 'SYMLINK_IN_SITE_PATH';
  constructor(requested: string, linkPath: string) {
    super(
      `"${requested}" goes through a shortcut (link) to somewhere else, so I won't follow it. Only real files inside the website folder can be changed.`,
      `Path ${JSON.stringify(requested)} passes through the symbolic link ${linkPath}`,
    );
  }
}

export class SiteFileNotFoundError extends SiteError {
  readonly code = 'SITE_FILE_NOT_FOUND';
  constructor(relativePath: string) {
    super(`There's no file called ${relativePath} in the website folder.`, `File not found in site: ${relativePath}`);
  }
}

export class NotASiteFileError extends SiteError {
  readonly code = 'NOT_A_SITE_FILE';
  constructor(relativePath: string) {
    super(`${relativePath} is a folder, not a file. Name one file inside it.`, `Not a regular file: ${relativePath}`);
  }
}

export class SiteFileTooLargeError extends SiteError {
  readonly code = 'SITE_FILE_TOO_LARGE';
  constructor(relativePath: string, bytes: number, limitBytes: number) {
    super(
      `${relativePath} is too big to handle as text (${String(Math.round(bytes / 1024))} KB). Pictures go in with add_image instead.`,
      `${relativePath} is ${String(bytes)} bytes; text file limit is ${String(limitBytes)}`,
    );
  }
}

export class NotATextFileError extends SiteError {
  readonly code = 'NOT_A_TEXT_FILE';
  constructor(relativePath: string) {
    super(
      `${relativePath} isn't a text file (it looks like a picture or another binary file), so I can't show or edit it as text.`,
      `${relativePath} contains NUL bytes or is not valid UTF-8`,
    );
  }
}

export class EditTextNotFoundError extends SiteError {
  readonly code = 'EDIT_TEXT_NOT_FOUND';
  constructor(relativePath: string) {
    super(
      `I couldn't find the text to replace in ${relativePath}, so nothing changed. Read the file again and copy the exact text.`,
      `old_text not found in ${relativePath}`,
    );
  }
}

export class EditTextAmbiguousError extends SiteError {
  readonly code = 'EDIT_TEXT_AMBIGUOUS';
  constructor(relativePath: string, occurrences: number) {
    super(
      `The text to replace appears ${String(occurrences)} times in ${relativePath}, so I didn't guess which one. Include a little more of the surrounding text.`,
      `old_text occurs ${String(occurrences)} times in ${relativePath}`,
    );
  }
}

export class ConfirmationRequiredError extends SiteError {
  readonly code = 'CONFIRMATION_REQUIRED';
  constructor(action: string) {
    super(
      `${action} needs the owner's clear yes first. Ask them, and only if they agree, call again with confirm: true.`,
      `${action} called without confirm: true`,
    );
  }
}
