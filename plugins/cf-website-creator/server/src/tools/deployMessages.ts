import type { SiteBuild } from '../build/siteBuild.js';
import type { ImageAudit } from '../build/imageAudit.js';
import { describeCloudflareTime } from '../deploy/cloudflareTime.js';
import type { LiveVersions } from '../deploy/deployStrategy.js';
import type { HealthCheck } from '../deploy/healthCheck.js';
import type { CloudflareVersion, DeployedBy, LiveEntry } from '../deploy/liveHistory.js';
import type { DraftOutcome, LiveChangeOutcome, RollbackOutcome } from '../deploy/siteDeploy.js';

const DEPLOYED_BY: Record<DeployedBy, string> = {
  claude: 'by Claude',
  dashboard: 'in the Cloudflare dashboard',
  wrangler: 'with wrangler (command line)',
  api: 'through the Cloudflare API',
  other: 'by another tool',
};
const SLOW_ADDRESS = "The address didn't open yet: a brand-new address can take a few minutes to get its security certificate. Try it again in a few minutes.";

export function describeBuild(build: SiteBuild): string {
  return [`The website builds without problems (${String(build.pageCount)} pages).`, ...describeAudit(build.audit)].join('\n');
}

/** 12 → Audits, in words: one line per picture worth a look. */
export function describeAudit(audit: ImageAudit): string[] {
  return [
    ...audit.largeImages.map(({ image, kilobytes }) => `- The picture ${image} is ${String(kilobytes)} KB; pictures over 500 KB slow pages down (add it again with add_image to shrink it).`),
    ...audit.missingAlt.map(({ page, image }) => `- On ${page}, the picture ${image || '(no file)'} has no description (alt text) for people who can't see it.`),
    ...audit.heavyPages.map(({ page, megabytes }) => `- The page ${page} has ${String(megabytes)} MB of pictures; over about 5 MB it loads slowly on phones.`),
  ];
}

export function describeDraft(draft: DraftOutcome): string {
  const lines = [
    draftHeadline(draft),
    draft.savedOutsideChanges ? 'Changes made outside Claude were saved as their own version first, so the draft includes them.' : '',
    draft.createdWorker ? 'This was the website\'s first upload, so its live address now shows a short "being prepared" page until the first publish.' : '',
    draft.health.reachable ? '' : SLOW_ADDRESS,
    ...(draft.build === undefined ? [] : describeAudit(draft.build.audit)),
    draft.state === 'live' ? '' : 'Publish only after the owner has looked at the draft and said yes.',
  ];
  return lines.filter((line) => line !== '').join('\n');
}

function draftHeadline(draft: DraftOutcome): string {
  if (draft.state === 'live') {
    return `These exact files are already live, so there was nothing to upload. Their draft link: ${draft.versionUrl}`;
  }
  const again = draft.reused ? ' (Cloudflare already had a draft of exactly these files, so nothing was uploaded again)' : '';
  return `Here is the draft: ${draft.versionUrl}${again}. It shows the latest saved change ("${draft.description}"). The live website hasn't changed.`;
}

export function describePublish(outcome: LiveChangeOutcome): string {
  if (outcome.alreadyLive) {
    return `"${versionLabel(outcome.version)}" is already live; nothing changed.`;
  }
  const where = outcome.liveUrl === undefined ? '' : ` at ${outcome.liveUrl}`;
  return [`"${versionLabel(outcome.version)}" is now live${where}.`, healthNote(outcome.health), 'If anything looks wrong, rollback_live brings back what was live before.']
    .filter((line) => line !== '').join(' ');
}

export function describeRollback(outcome: RollbackOutcome): string {
  if (outcome.alreadyLive) {
    return `"${versionLabel(outcome.version)}" is already live; nothing changed.`;
  }
  const since = outcome.liveSince === undefined ? '' : ` (live on ${describeCloudflareTime(outcome.liveSince)})`;
  return [
    `The live website is back to "${versionLabel(outcome.version)}"${since}.`,
    "The website's files were brought back to match it, so the next change builds on this version. This is itself a saved version, so it can be undone.",
    outcome.saved?.backup.message ?? '', healthNote(outcome.health),
  ].filter((line) => line !== '').join(' ');
}

export function describeLiveVersions(history: LiveVersions): string {
  if (history.live === undefined) {
    return history.drafts.length === 0 ? 'Nothing has been uploaded to Cloudflare yet.' : ['Nothing is live yet.', ...describeDrafts(history.drafts)].join('\n');
  }
  const where = history.liveUrl === undefined ? '' : ` at ${history.liveUrl}`;
  const lines = [`Live now${where}: ${describeEntry(history.live)}`];
  if (history.earlier.length > 0) {
    lines.push('Before that:', ...history.earlier.map((entry) => `- ${describeEntry(entry)}`));
  }
  return [...lines, ...describeDrafts(history.drafts)].join('\n');
}

function describeEntry(entry: LiveEntry): string {
  const what = entry.version === undefined ? 'an older version Cloudflare no longer keeps' : `"${versionLabel(entry.version)}"`;
  const split = entry.splitWith === undefined ? '' : ', shared with other versions';
  return `${what} (since ${describeCloudflareTime(entry.since)}, ${DEPLOYED_BY[entry.by]}${split}) [version ${entry.versionId.slice(0, 8)}]`;
}

function describeDrafts(drafts: readonly CloudflareVersion[]): string[] {
  if (drafts.length === 0) {
    return [];
  }
  return ['Drafts never published:', ...drafts.map((draft) => `- "${versionLabel(draft)}" (uploaded ${describeCloudflareTime(draft.uploadedAt)}) [version ${draft.shortId}]`)];
}

function versionLabel(version: CloudflareVersion): string {
  return version.message === '' ? `version ${String(version.number)}` : version.message;
}

function healthNote(health: HealthCheck | undefined): string {
  return health === undefined || health.reachable ? '' : SLOW_ADDRESS;
}
