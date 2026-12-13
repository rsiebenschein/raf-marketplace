import { SiteError } from '../errors/siteError.js';

export class SiteAlreadyManagedError extends SiteError {
  readonly code = 'SITE_ALREADY_MANAGED';
  constructor(folder: string) {
    super(
      'This folder already holds a website I look after, so I left it untouched. Ask me to change that website instead, or pick an empty folder for a new one.',
      `site.manifest.json already exists in ${folder}`,
    );
  }
}

export class FolderNotEmptyError extends SiteError {
  readonly code = 'FOLDER_NOT_EMPTY';
  constructor(folder: string, entryCount: number) {
    super(
      `This folder already has ${String(entryCount)} other files or folders. To keep things tidy a new website goes into an empty folder. Pick or make an empty one, or confirm that the website should be added next to the existing files (nothing is overwritten).`,
      `${folder} has ${String(entryCount)} visible entries and adopt was not set`,
    );
  }
}

export class TemplateConflictError extends SiteError {
  readonly code = 'TEMPLATE_CONFLICT';
  constructor(folder: string, conflicts: readonly string[]) {
    const shown = conflicts.slice(0, 5).join(', ');
    super(
      `Some files the new website needs already exist in this folder (${shown}${conflicts.length > 5 ? ', …' : ''}), and I never overwrite files. Please use an empty folder.`,
      `${String(conflicts.length)} template files already exist in ${folder}: ${conflicts.join(', ')}`,
    );
  }
}

export class StarterTemplateMissingError extends SiteError {
  readonly code = 'STARTER_TEMPLATE_MISSING';
  constructor(templatePath: string, cause: unknown) {
    super(
      'The website starter that comes with the plugin is missing, so it may not be fully installed. Reinstalling or updating the plugin should fix this.',
      `Cannot read the starter template at ${templatePath}`,
      { cause },
    );
  }
}

export class ParentFolderNotFoundError extends SiteError {
  readonly code = 'PARENT_FOLDER_NOT_FOUND';
  constructor(folder: string) {
    super(
      `I can't create ${folder} because the folder it should go in doesn't exist. Please pick an existing place for the new website's folder.`,
      `Parent of ${folder} does not exist`,
    );
  }
}

export class SiteIdTakenError extends SiteError {
  readonly code = 'SITE_ID_TAKEN';
  constructor(siteId: string, otherFolder: string) {
    super(
      `There is already a website called "${siteId}" on this computer (in ${otherFolder}). Please choose a slightly different name for the new one.`,
      `Site id ${siteId} is registered for ${otherFolder}`,
    );
  }
}

export class GitIdentityNeededError extends SiteError {
  readonly code = 'GIT_IDENTITY_NEEDED';
  constructor() {
    super(
      'Before I create the website: which name and email should be saved with each change? The email is visible on GitHub; a GitHub "noreply" address keeps the real one private. Then I will try again with gitName and gitEmail.',
      'No git identity: none in the request, no global git config, no contact email',
    );
  }
}

export class SiteFilesWriteError extends SiteError {
  readonly code = 'SITE_FILES_WRITE_FAILED';
  constructor(folder: string, cause: unknown) {
    super(
      "I couldn't write the new website's files, so I removed what I had started. Please check the disk isn't full and that the folder isn't read-only, then try again.",
      `Writing the site into ${folder} failed`,
      { cause },
    );
  }
}
