import type { GitAuthMode } from '../config/envKeyRules.js';

/** Every guide in skills/website-setup/guides/ (13). A guide id is also its file name without .md. */
export const SETUP_GUIDE_IDS = [
  'bootstrap',
  'node-macos',
  'node-windows',
  'git-macos',
  'git-windows',
  'git-identity',
  'github-auth-https',
  'github-auth-ssh',
  'github-repo',
  'env-file',
  'cloudflare-account',
  'cloudflare-token',
  'workers-builds',
  'backup-folder',
] as const;

export type SetupGuideId = (typeof SETUP_GUIDE_IDS)[number];

/** Guides exist for macOS and Windows; any other platform gets the macOS ones. */
export type OsFamily = 'macos' | 'windows';

export function osFamilyOf(platform: NodeJS.Platform): OsFamily {
  return platform === 'win32' ? 'windows' : 'macos';
}

export function isSetupGuideId(value: string): value is SetupGuideId {
  return (SETUP_GUIDE_IDS as readonly string[]).includes(value);
}

export function nodeGuideFor(os: OsFamily): SetupGuideId {
  return os === 'windows' ? 'node-windows' : 'node-macos';
}

export function gitGuideFor(os: OsFamily): SetupGuideId {
  return os === 'windows' ? 'git-windows' : 'git-macos';
}

export function githubAuthGuideFor(mode: GitAuthMode): SetupGuideId {
  return mode === 'ssh' ? 'github-auth-ssh' : 'github-auth-https';
}
