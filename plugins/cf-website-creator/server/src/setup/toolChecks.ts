import os from 'node:os';
import { GitCommandFailedError, GitNotInstalledError } from '../history/errors.js';
import { runGit } from '../history/git.js';
import { gitGuideFor, nodeGuideFor, type OsFamily } from './guideIds.js';
import { failedCheck, passedCheck, type SetupCheckItem } from './setupItems.js';

/** Node 20 reached end of life in April 2026 (09 §3). */
export const MINIMUM_NODE_MAJOR = 22;
/** GIT_CONFIG_COUNT, used to pass the GitHub header per command, arrived in git 2.31. */
export const MINIMUM_GIT_VERSION = { major: 2, minor: 31 } as const;

const NODE_INSTALL_FIX: Record<OsFamily, string> = {
  macos: 'In Terminal run `brew install node`, or download the macOS Installer (.pkg) from https://nodejs.org/en/download. Then quit Claude completely and open it again.',
  windows: 'In PowerShell run `winget install --id OpenJS.NodeJS.LTS -e --source winget`, or download the Windows Installer (.msi) from https://nodejs.org/en/download. Then quit Claude completely and open it again.',
};

const GIT_INSTALL_FIX: Record<OsFamily, string> = {
  macos: 'In Terminal run `xcode-select --install` and click Install (or `brew install git`). Then quit Claude completely and open it again.',
  windows: 'In PowerShell run `winget install --id Git.Git -e --source winget` (or use the installer from https://git-scm.com/install/windows). Then quit Claude completely and open it again.',
};

export function checkNodeVersion(nodeVersion: string, osFamily: OsFamily): SetupCheckItem {
  const major = Number.parseInt(nodeVersion, 10);
  if (major >= MINIMUM_NODE_MAJOR) {
    return passedCheck('node', `Node.js ${nodeVersion} is installed.`);
  }
  return failedCheck('node', 'broken', {
    explanation: `Node.js ${nodeVersion} is too old; the website tools need version ${String(MINIMUM_NODE_MAJOR)} or newer.`,
    fix: NODE_INSTALL_FIX[osFamily],
    humanMustAct: true,
    guide: nodeGuideFor(osFamily),
    wizardStep: 'detect-tools',
  });
}

/** Missing Node is reported by the bootstrap guide: without Node this server can't start at all. */
export async function checkGitInstalled(gitExecutable: string, osFamily: OsFamily): Promise<SetupCheckItem> {
  const version = await readGitVersion(gitExecutable);
  if (version === undefined) {
    return gitFailure('missing', "Git isn't installed. The website keeps its history and its backup on GitHub with Git.", osFamily);
  }
  if (!isGitRecentEnough(version)) {
    return gitFailure('broken', `Git ${version.text} is too old; version ${String(MINIMUM_GIT_VERSION.major)}.${String(MINIMUM_GIT_VERSION.minor)} or newer is needed.`, osFamily);
  }
  return passedCheck('git', `Git ${version.text} is installed.`);
}

interface GitVersion {
  major: number;
  minor: number;
  text: string;
}

async function readGitVersion(gitExecutable: string): Promise<GitVersion | undefined> {
  try {
    const { stdout } = await runGit(['--version'], { cwd: os.tmpdir(), gitExecutable });
    return parseGitVersion(stdout);
  } catch (error) {
    // On a Mac without developer tools, /usr/bin/git is a stub that exits with an error.
    if (error instanceof GitNotInstalledError || error instanceof GitCommandFailedError) {
      return undefined;
    }
    throw error;
  }
}

/** Parses "git version 2.54.0 (Apple Git-157)" or "git version 2.56.1.windows.1". */
export function parseGitVersion(output: string): GitVersion | undefined {
  const match = /git version (\d+)\.(\d+)(\S*)/.exec(output);
  if (!match?.[1] || !match[2]) {
    return undefined;
  }
  return { major: Number(match[1]), minor: Number(match[2]), text: `${match[1]}.${match[2]}${match[3] ?? ''}` };
}

function isGitRecentEnough(version: GitVersion): boolean {
  const { major, minor } = MINIMUM_GIT_VERSION;
  return version.major > major || (version.major === major && version.minor >= minor);
}

function gitFailure(status: 'missing' | 'broken', explanation: string, osFamily: OsFamily): SetupCheckItem {
  return failedCheck('git', status, {
    explanation,
    fix: GIT_INSTALL_FIX[osFamily],
    humanMustAct: true,
    guide: gitGuideFor(osFamily),
    wizardStep: 'detect-tools',
  });
}
