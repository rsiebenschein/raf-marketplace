import type { PathFlavor } from './folderPaths.js';

export type EnvValues = ReadonlyMap<string, string>;
type ProblemFinder = (value: string, flavor: PathFlavor) => string | undefined;

/** How one .env key (from .env.example) is checked. Problems describe the rule, never the value. */
export interface EnvKeyRule {
  key: string;
  secret: boolean;
  defaultValue?: string;
  isRequired: (values: EnvValues) => boolean;
  findProblem?: ProblemFinder;
}

const DEPLOY_MODES = ['direct', 'git'] as const;
const GIT_AUTH_MODES = ['https', 'ssh'] as const;
const DEFAULT_DEPLOY_MODE = 'direct';
const DEFAULT_GIT_AUTH = 'https';

export function effectiveEnvValue(values: EnvValues, rule: Pick<EnvKeyRule, 'key' | 'defaultValue'>): string | undefined {
  const value = values.get(rule.key)?.trim();
  return value === undefined || value === '' ? rule.defaultValue : value;
}

const always = (): boolean => true;
const optional = (): boolean => false;
const whenDirectDeploy = (values: EnvValues): boolean =>
  effectiveEnvValue(values, { key: 'DEPLOY_MODE', defaultValue: DEFAULT_DEPLOY_MODE }) === 'direct';
const whenHttpsGitAuth = (values: EnvValues): boolean =>
  effectiveEnvValue(values, { key: 'GIT_AUTH', defaultValue: DEFAULT_GIT_AUTH }) === 'https';

const matches = (pattern: RegExp, problem: string): ProblemFinder => (value) => (pattern.test(value) ? undefined : problem);
const oneOf = (choices: readonly string[]): ProblemFinder => matches(new RegExp(`^(?:${choices.join('|')})$`), `must be one of: ${choices.join(', ')}`);
const absoluteFolder: ProblemFinder = (value, flavor) => (flavor.isAbsolute(value) ? undefined : 'must be a full folder location, not a relative one');
const noWhitespace = matches(/^\S+$/, 'must not contain spaces or line breaks (check the copy and paste)');

const subfolderInsideSite: ProblemFinder = (value, flavor) => {
  const escapes = flavor.isAbsolute(value) || value.split(/[\\/]/).includes('..');
  return escapes ? 'must be a folder inside the site folder, like dist' : undefined;
};

const httpsUrl: ProblemFinder = (value) => {
  const isHttps = URL.canParse(value) && new URL(value).protocol === 'https:';
  return isHttps ? undefined : 'must be a web address starting with https://';
};

/** Every key in .env.example, in file order. */
export const ENV_KEY_RULES: readonly EnvKeyRule[] = [
  { key: 'SITE_DISPLAY_NAME', secret: false, isRequired: always },
  { key: 'SITE_SOURCE_DIR', secret: false, isRequired: always, findProblem: absoluteFolder },
  { key: 'SITE_BUILD_COMMAND', secret: false, defaultValue: 'npm run build', isRequired: optional },
  { key: 'SITE_OUTPUT_DIR', secret: false, defaultValue: 'dist', isRequired: optional, findProblem: subfolderInsideSite },
  { key: 'CONTACT_EMAIL', secret: false, isRequired: optional, findProblem: matches(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'must be an email address') },
  { key: 'DEPLOY_MODE', secret: false, defaultValue: DEFAULT_DEPLOY_MODE, isRequired: optional, findProblem: oneOf(DEPLOY_MODES) },
  { key: 'CLOUDFLARE_ACCOUNT_ID', secret: false, isRequired: always, findProblem: matches(/^[0-9a-f]{32}$/i, 'must be the 32-character Account ID from the Cloudflare dashboard') },
  { key: 'CLOUDFLARE_API_TOKEN', secret: true, isRequired: whenDirectDeploy, findProblem: noWhitespace },
  { key: 'CLOUDFLARE_WORKER_NAME', secret: false, isRequired: always, findProblem: matches(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/, 'must use only lowercase letters, numbers and dashes (63 at most)') },
  { key: 'SITE_PRODUCTION_URL', secret: false, isRequired: optional, findProblem: httpsUrl },
  { key: 'BACKUP_DIR', secret: false, isRequired: optional, findProblem: absoluteFolder },
  { key: 'BACKUP_KEEP_DAYS', secret: false, defaultValue: '90', isRequired: optional, findProblem: matches(/^[1-9]\d{0,4}$/, 'must be a whole number of days, like 90') },
  { key: 'GITHUB_REPO', secret: false, isRequired: always, findProblem: matches(/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/, 'must look like owner/repository') },
  { key: 'GITHUB_PRODUCTION_BRANCH', secret: false, defaultValue: 'main', isRequired: optional, findProblem: matches(/^(?!.*\.\.)[A-Za-z0-9][A-Za-z0-9._/-]*$/, 'must be a branch name, like main') },
  { key: 'GITHUB_DRAFT_BRANCH', secret: false, defaultValue: 'draft', isRequired: optional, findProblem: matches(/^(?!.*\.\.)[A-Za-z0-9][A-Za-z0-9._/-]*$/, 'must be a branch name, like draft') },
  { key: 'GIT_AUTH', secret: false, defaultValue: DEFAULT_GIT_AUTH, isRequired: optional, findProblem: oneOf(GIT_AUTH_MODES) },
  { key: 'GITHUB_TOKEN', secret: true, isRequired: whenHttpsGitAuth, findProblem: noWhitespace },
  { key: 'CONTACT_FORM_KEY', secret: true, isRequired: optional, findProblem: noWhitespace },
];

export type DeployMode = (typeof DEPLOY_MODES)[number];
export type GitAuthMode = (typeof GIT_AUTH_MODES)[number];
export const SECRET_ENV_KEYS: readonly string[] = ENV_KEY_RULES.filter((rule) => rule.secret).map((rule) => rule.key);
