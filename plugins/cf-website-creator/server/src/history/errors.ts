import type { UnsafeFolderReason } from '../config/folderPaths.js';
import { SiteError } from '../errors/siteError.js';

export class GitNotInstalledError extends SiteError {
  readonly code = 'GIT_NOT_INSTALLED';
  constructor(gitExecutable: string, cause: unknown) {
    super(
      "Git isn't installed on this computer yet. The website keeps its history with Git, so it needs to be installed once. The setup check explains how.",
      `Cannot start ${gitExecutable}: not found on PATH`,
      { cause },
    );
  }
}

export class GitCommandFailedError extends SiteError {
  readonly code = 'GIT_COMMAND_FAILED';
  readonly exitCode: number | undefined;
  constructor(args: readonly string[], exitCode: number | undefined, stderr: string) {
    super(
      "Something went wrong while saving the website's history. Nothing was lost. I'll look at the details.",
      `git ${args.join(' ')} exited with ${String(exitCode)}: ${stderr.trim()}`,
    );
    this.exitCode = exitCode;
  }
}

export class GitTimedOutError extends SiteError {
  readonly code = 'GIT_TIMED_OUT';
  constructor(args: readonly string[], timeoutMs: number) {
    super(
      "Saving the website's history took too long and was stopped. Nothing was lost. Please try again.",
      `git ${args.join(' ')} did not finish within ${String(timeoutMs)} ms`,
    );
  }
}

const UNSAFE_FOLDER_MESSAGES: Record<UnsafeFolderReason, string> = {
  'home-folder': "This is your whole personal folder, so I won't turn it into a website. Let's make a new folder for the site inside it instead.",
  'drive-root': "This is the top of a whole drive, so I won't turn it into a website. Let's make a new folder for the site instead.",
};

export class UnsafeSiteFolderError extends SiteError {
  readonly code = 'UNSAFE_SITE_FOLDER';
  constructor(folder: string, reason: UnsafeFolderReason) {
    super(UNSAFE_FOLDER_MESSAGES[reason], `Refusing to use ${folder} as a site folder: ${reason}`);
  }
}
