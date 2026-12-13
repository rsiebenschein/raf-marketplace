import path from 'node:path';
import { readEnvFile } from './envFile.js';
import { effectiveEnvValue, ENV_KEY_RULES, type DeployMode, type EnvKeyRule, type EnvValues, type GitAuthMode } from './envKeyRules.js';
import { SiteConfigInvalidError, type InvalidEnvKey } from './errors.js';
import type { PathFlavor } from './folderPaths.js';
import { siteEnvFilePath, type ConfigLocations } from './locations.js';
import { Secret } from './secret.js';

/** Key names only: a report never carries values. */
export interface EnvValidationReport {
  missingKeys: string[];
  invalidKeys: InvalidEnvKey[];
  unknownKeys: string[];
}

export interface SiteConfig {
  siteDisplayName: string;
  siteSourceDir: string;
  siteBuildCommand: string;
  siteOutputDir: string;
  contactEmail?: string;
  deployMode: DeployMode;
  cloudflare: { accountId: string; apiToken?: Secret; workerName: string; productionUrl?: string };
  backup: { dir?: string; keepDays: number };
  github: { repo: string; productionBranch: string; draftBranch: string; auth: GitAuthMode; token?: Secret };
  contactFormKey?: Secret;
}

export function validateSiteEnv(values: EnvValues, flavor: PathFlavor = path): EnvValidationReport {
  const report: EnvValidationReport = { missingKeys: [], invalidKeys: [], unknownKeys: findUnknownKeys(values) };
  for (const rule of ENV_KEY_RULES) {
    const value = effectiveEnvValue(values, rule);
    const problem = value === undefined ? undefined : rule.findProblem?.(value, flavor);
    if (value === undefined && rule.isRequired(values)) {
      report.missingKeys.push(rule.key);
    } else if (problem !== undefined) {
      report.invalidKeys.push({ key: rule.key, reason: problem });
    }
  }
  return report;
}

function findUnknownKeys(values: EnvValues): string[] {
  const known = new Set(ENV_KEY_RULES.map((rule) => rule.key));
  return [...values.keys()].filter((key) => !known.has(key));
}

export function isUsableReport(report: EnvValidationReport): boolean {
  return report.missingKeys.length === 0 && report.invalidKeys.length === 0;
}

/** Reads, validates and types a site's .env. Throws SiteConfigInvalidError naming keys, never values. */
export async function loadSiteConfig(locations: ConfigLocations, siteId: string, flavor: PathFlavor = path): Promise<SiteConfig> {
  const envPath = siteEnvFilePath(locations, siteId);
  const values = await readEnvFile(envPath);
  const report = validateSiteEnv(values, flavor);
  if (!isUsableReport(report)) {
    throw new SiteConfigInvalidError(envPath, report.missingKeys, report.invalidKeys);
  }
  return buildSiteConfig(values);
}

/** Only call with values that passed validateSiteEnv. */
export function buildSiteConfig(values: EnvValues): SiteConfig {
  const read = (key: string): string | undefined => effectiveEnvValue(values, ruleFor(key));
  const secret = (key: string): Secret | undefined => wrapSecret(read(key));
  return {
    siteDisplayName: read('SITE_DISPLAY_NAME') ?? '',
    siteSourceDir: read('SITE_SOURCE_DIR') ?? '',
    siteBuildCommand: read('SITE_BUILD_COMMAND') ?? '',
    siteOutputDir: read('SITE_OUTPUT_DIR') ?? '',
    contactEmail: read('CONTACT_EMAIL'),
    deployMode: read('DEPLOY_MODE') as DeployMode,
    cloudflare: { accountId: read('CLOUDFLARE_ACCOUNT_ID') ?? '', apiToken: secret('CLOUDFLARE_API_TOKEN'), workerName: read('CLOUDFLARE_WORKER_NAME') ?? '', productionUrl: read('SITE_PRODUCTION_URL') },
    backup: { dir: read('BACKUP_DIR'), keepDays: Number(read('BACKUP_KEEP_DAYS')) },
    github: { repo: read('GITHUB_REPO') ?? '', productionBranch: read('GITHUB_PRODUCTION_BRANCH') ?? '', draftBranch: read('GITHUB_DRAFT_BRANCH') ?? '', auth: read('GIT_AUTH') as GitAuthMode, token: secret('GITHUB_TOKEN') },
    contactFormKey: secret('CONTACT_FORM_KEY'),
  };
}

function ruleFor(key: string): EnvKeyRule {
  const rule = ENV_KEY_RULES.find((candidate) => candidate.key === key);
  if (!rule) {
    throw new RangeError(`No .env rule for ${key}`);
  }
  return rule;
}

function wrapSecret(value: string | undefined): Secret | undefined {
  return value === undefined ? undefined : new Secret(value);
}
