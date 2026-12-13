import { SiteError } from '../errors/siteError.js';

export class InvalidSiteIdError extends SiteError {
  readonly code = 'INVALID_SITE_ID';
  constructor(siteId: string) {
    super(
      'That site name can only use lowercase letters, numbers and dashes (for example "jane-doe").',
      `Site id ${JSON.stringify(siteId)} does not match the site id pattern`,
    );
  }
}

export class SiteNotFoundError extends SiteError {
  readonly code = 'SITE_NOT_FOUND';
  constructor(siteId: string) {
    super(
      `I don't know a website called "${siteId}" on this computer yet.`,
      `Site id ${siteId} is not in the registry`,
    );
  }
}

export class RegistryUnreadableError extends SiteError {
  readonly code = 'REGISTRY_UNREADABLE';
  constructor(registryPath: string, cause: unknown) {
    super(
      "I couldn't open the list of your websites on this computer. It may be locked by another program.",
      `Cannot read ${registryPath}`,
      { cause },
    );
  }
}

export class RegistryCorruptError extends SiteError {
  readonly code = 'REGISTRY_CORRUPT';
  constructor(registryPath: string, reason: string) {
    super(
      'The list of your websites on this computer is damaged, so I left it untouched. Your websites themselves are fine.',
      `${registryPath} is invalid: ${reason}`,
    );
  }
}

export class RegistryWriteError extends SiteError {
  readonly code = 'REGISTRY_WRITE_FAILED';
  constructor(registryPath: string, cause: unknown) {
    super(
      "I couldn't update the list of your websites on this computer. Please check the disk isn't full and try again.",
      `Cannot write ${registryPath}`,
      { cause },
    );
  }
}

export class EnvFileNotFoundError extends SiteError {
  readonly code = 'ENV_FILE_NOT_FOUND';
  constructor(envPath: string) {
    super(
      "This website's settings file doesn't exist yet. The setup check can create it for you.",
      `Settings file not found: ${envPath}`,
    );
  }
}

export class EnvFileUnreadableError extends SiteError {
  readonly code = 'ENV_FILE_UNREADABLE';
  constructor(envPath: string, cause: unknown) {
    super(
      "I couldn't open this website's settings file. It may be open or locked in another program.",
      `Cannot read settings file ${envPath}`,
      { cause },
    );
  }
}

export class EnvSyntaxError extends SiteError {
  readonly code = 'ENV_SYNTAX_ERROR';
  readonly lineNumbers: readonly number[];
  constructor(envPath: string, lineNumbers: readonly number[]) {
    super(
      `Some lines in this website's settings file aren't in the form NAME=value (line ${lineNumbers.join(', ')}). Please open the file and fix those lines.`,
      `Unparseable lines in ${envPath}: ${lineNumbers.join(', ')}`,
    );
    this.lineNumbers = lineNumbers;
  }
}

export interface InvalidEnvKey {
  key: string;
  reason: string;
}

export class SiteConfigInvalidError extends SiteError {
  readonly code = 'SITE_CONFIG_INVALID';
  constructor(envPath: string, missingKeys: readonly string[], invalidKeys: readonly InvalidEnvKey[]) {
    const problems = [...missingKeys.map((key) => `${key} is empty`), ...invalidKeys.map(({ key, reason }) => `${key} ${reason}`)];
    super(
      `This website's settings file needs attention: ${problems.join('; ')}.`,
      `Invalid settings in ${envPath}: ${problems.join('; ')}`,
    );
  }
}

export class ManifestUnreadableError extends SiteError {
  readonly code = 'MANIFEST_UNREADABLE';
  constructor(manifestPath: string, cause: unknown) {
    super(
      "I couldn't open this website's description file (site.manifest.json). It may be locked by another program.",
      `Cannot read ${manifestPath}`,
      { cause },
    );
  }
}

export class ManifestInvalidError extends SiteError {
  readonly code = 'MANIFEST_INVALID';
  constructor(manifestPath: string, problems: readonly string[]) {
    super(
      "This website's description file (site.manifest.json) is damaged, so I won't change anything until it's fixed. I can restore it from the site's history.",
      `${manifestPath} is invalid: ${problems.join('; ')}`,
    );
  }
}

export class RelativeFolderError extends SiteError {
  readonly code = 'FOLDER_NOT_ABSOLUTE';
  constructor(folder: string) {
    super(
      'I need the full location of the website folder (for example C:\\Users\\jane\\MyWebsite or /Users/jane/MyWebsite).',
      `Folder path is not absolute: ${folder}`,
    );
  }
}

export class FolderNotFoundError extends SiteError {
  readonly code = 'FOLDER_NOT_FOUND';
  constructor(folder: string) {
    super(`I can't find the folder ${folder}. It may have been moved or renamed.`, `Folder does not exist: ${folder}`);
  }
}

export class NotAFolderError extends SiteError {
  readonly code = 'NOT_A_FOLDER';
  constructor(folder: string) {
    super(`${folder} is a file, not a folder. Please pick the folder the website lives in.`, `Not a directory: ${folder}`);
  }
}

export class NotAManagedSiteError extends SiteError {
  readonly code = 'NOT_A_MANAGED_SITE';
  constructor(folder: string) {
    super(
      "This folder isn't one of the websites I look after yet, so there's nothing to summarize.",
      `No site.manifest.json in ${folder}`,
    );
  }
}

export class SummaryWriteError extends SiteError {
  readonly code = 'SUMMARY_WRITE_FAILED';
  constructor(summaryPath: string, cause: unknown) {
    super(
      "I couldn't save the website's summary file. Please check the folder isn't read-only and try again.",
      `Cannot write ${summaryPath}`,
      { cause },
    );
  }
}
