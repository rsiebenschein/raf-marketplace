import os from 'node:os';
import { GitCommandFailedError, GitNotInstalledError } from '../history/errors.js';
import { runGit } from '../history/git.js';
import { gitGuideFor, nodeGuideFor, type OsFamily } from './guideIds.js';
import { failedCheck, passedCheck, type SetupCheckItem } from './setupItems.js';

/** Node 20 reached end of life in April 2026 (09 §3); the starter's Astro 7 needs 22.23.4 or newer. */
export const MINIMUM_NODE_VERSION = { major: 22, minor: 23, patch: 4 } as const;
const MINIMUM_NODE_TEXT = `${String(MINIMUM_NODE_VERSION.major)}.${String(MINIMUM_NODE_VERSION.minor)}.${String(MINIMUM_NODE_VERSION.patch)}`;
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
  if (isNodeRecentEnough(nodeVersion)) {
    return passedCheck('node', `Node.js ${nodeVersion} is installed.`);
  }
  return failedCheck('node', 'broken', {
    explanation: `Node.js ${nodeVersion} is too old; the website tools need version ${MINIMUM_NODE_TEXT} or newer.`,
    fix: NODE_INSTALL_FIX[osFamily],
    humanMustAct: true,
    guide: nodeGuideFor(osFamily),
    wizardStep: 'detect-tools',
  });
}

/** Compares major, then minor, then patch; "v" prefixes and pre-release tags are ignored. */
export function isNodeRecentEnough(nodeVersion: string): boolean {
  const [major = 0, minor = 0, patch = 0] = nodeVersion.replace(/^v/, '').split(/[.-]/).map((part) => Number.parseInt(part, 10) || 0);
  const minimum = MINIMUM_NODE_VERSION;
  if (major !== minimum.major) {
    return major > minimum.major;
  }
  return minor !== minimum.minor ? minor > minimum.minor : patch >= minimum.patch;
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
