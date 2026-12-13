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

export class SiteHistoryDivergedError extends SiteError {
  readonly code = 'SITE_HISTORY_DIVERGED';
  constructor(branch: string) {
    super(
      "The copy of the website on GitHub has changes that this computer doesn't have, and this computer has changes GitHub doesn't have. I stopped before changing anything so nothing gets lost. Please ask the person who looks after the website's technical side to bring the two together.",
      `Local HEAD and GitHub ${branch} have diverged; fast-forward impossible`,
    );
  }
}

export class NoSiteHistoryError extends SiteError {
  readonly code = 'NO_SITE_HISTORY';
  constructor(folder: string) {
    super(
      "This website doesn't keep a history yet, so I can't save changes safely. Starting the history (init_site_git) fixes that.",
      `No git repository in ${folder}`,
    );
  }
}

export class VersionNotFoundError extends SiteError {
  readonly code = 'VERSION_NOT_FOUND';
  constructor(version: string) {
    super(
      "I can't find that saved version. list_versions shows the ones I can go back to.",
      `No commit ${JSON.stringify(version)} in the site history`,
    );
  }
}
