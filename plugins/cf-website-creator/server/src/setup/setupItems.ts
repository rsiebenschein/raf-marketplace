import type { SetupGuideId } from './guideIds.js';

export type SetupCheckStatus = 'ok' | 'missing' | 'broken';
export type FailedStatus = Exclude<SetupCheckStatus, 'ok'>;

/**
 * Stable check ids. Doc 13's `node.missing` / `node.outdated` are id `node` with status
 * missing / broken; `env.missing` / `env.incomplete` are id `env` with status missing / broken.
 */
export const SETUP_CHECK_TITLES = {
  'node': 'Node.js',
  'git': 'Git',
  'site': 'Which website',
  'env': 'Settings file',
  'env.site-folder': 'Website folder in the settings file',
  'site.git': 'Website history',
  'git.identity': 'Name and email in the history',
  'site.dependencies': 'Website building tools (npm packages)',
  'site.preview-urls': 'Draft links (preview URLs)',
  'cloudflare.token': 'Cloudflare access key (API token)',
  'cloudflare.account': 'Cloudflare account',
  'cloudflare.subdomain': 'workers.dev address',
  'cloudflare.builds': 'Cloudflare builds from GitHub (Workers Builds)',
  'github.auth': 'GitHub access',
  'github.repo': 'GitHub repository',
  'github.push': 'Saving to GitHub',
  'backup.dir': 'Backup folder',
} as const;

export type SetupCheckId = keyof typeof SETUP_CHECK_TITLES;

export const WIZARD_STEPS = [
  'next',
  'detect-tools',
  'create-env',
  'open-env',
  'git-identity',
  'install-dependencies',
  'enable-preview-urls',
  'verify-cloudflare',
  'register-subdomain',
  'create-worker',
  'verify-workers-builds',
  'verify-github',
] as const;

export type WizardStep = (typeof WIZARD_STEPS)[number];

/** One line of the setup checklist (09 §3). Never contains a secret value. */
export interface SetupCheckItem {
  id: SetupCheckId;
  status: SetupCheckStatus;
  title: string;
  explanation: string;
  fix: string;
  humanMustAct: boolean;
  /** Set on failing items that have a guide: load only that guide. */
  guide?: SetupGuideId;
  /** The setup_wizard step that fixes or helps fix this item. */
  wizardStep?: WizardStep;
  /** Recommended but not required for drafts and publishing. */
  optional?: boolean;
}

/** A check that couldn't run yet because another one failed first. */
export interface SkippedCheck {
  id: SetupCheckId;
  waitingFor: SetupCheckId;
}

export interface CheckGroup {
  items: SetupCheckItem[];
  skipped: SkippedCheck[];
}

export type FailedCheckDetails = Pick<SetupCheckItem, 'explanation' | 'fix' | 'humanMustAct'>
  & Partial<Pick<SetupCheckItem, 'guide' | 'wizardStep' | 'optional'>>;

export function passedCheck(id: SetupCheckId, explanation: string): SetupCheckItem {
  return { id, status: 'ok', title: SETUP_CHECK_TITLES[id], explanation, fix: 'Nothing to do.', humanMustAct: false };
}

export function failedCheck(id: SetupCheckId, status: FailedStatus, details: FailedCheckDetails): SetupCheckItem {
  return { id, status, title: SETUP_CHECK_TITLES[id], ...details };
}

export function skipChecks(ids: readonly SetupCheckId[], waitingFor: SetupCheckId): SkippedCheck[] {
  return ids.map((id) => ({ id, waitingFor }));
}

export function checkGroup(items: SetupCheckItem[], skipped: SkippedCheck[] = []): CheckGroup {
  return { items, skipped };
}

export function mergeCheckGroups(groups: readonly CheckGroup[]): CheckGroup {
  return { items: groups.flatMap((group) => group.items), skipped: groups.flatMap((group) => group.skipped) };
}
